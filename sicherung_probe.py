#!/usr/bin/env python3
"""Probe: die neueste Sicherung wirklich zurueckspielen.

Warum: sicherung.py legt jeden Tag eine Sicherung ab, aber ob sie sich im
Ernstfall wieder einspielen laesst, hat nie jemand ausprobiert. Eine
Sicherung, die nur entsteht, ist eine Hoffnung.

Was passiert - nie in der laufenden Datenbank, sondern in einer leeren
Postgres, die der Workflow nur fuer diesen Lauf startet und danach
wegwirft:

  1. Platzhalter fuer das, was Supabase mitbringt (Rollen, auth.users,
     auth.uid(), storage.objects) - ohne sie laesst sich schema.sql
     ausserhalb von Supabase nicht einspielen.
  2. supabase/schema.sql, Anweisung fuer Anweisung.
  3. Die neueste Sicherung, Tabelle fuer Tabelle - mit ausgeschalteten
     Fremdschluesseln und Triggern, wie beim echten Zurueckspielen in
     eine leere Datenbank.
  4. Je Tabelle: stehen so viele Zeilen drin wie in der Sicherung?
  5. Schema-Waechter (Fassung 352): schema.sql noch zweimal ueber die
     Daten. Das erste Mal ist das naechste echte Einspielen und darf
     etwas tun (eine Reparatur wie v79). Das zweite Mal muss ein
     Nullschritt sein - bis Fassung 351 loeschte jedes Einspielen alle
     Haken (v18: drop column bezahlt), und niemand sah es am Schema.
  6. Saisonwechsel (Version 1.55): saison_probe.py spielt den naechsten
     Sommer mit Kopien der echten Spiele durch.

Schlaegt etwas fehl, schreibt das Skript sicherung_alarm.txt; der
Workflow macht daraus ein Issue (GitHub schickt dafuer eine E-Mail).
Besteht die Probe, schreibt es probe_bestanden.txt, und der Workflow
schliesst offene Issues der Probe (Fassung 353). Das Ergebnis geht
ausserdem in die Tabelle probe_lauf (v81) - der Adminbereich zeigt es.

Nicht geprueft: die Dateien im Storage (Belege, Dokumente) - die sichert
dateien_sichern.py und liest sie selbst zurueck - und die Konten in
auth.users, die Supabase selbst verwaltet.

Aufruf:  PROBE_DB=postgresql://... DATEN_SCHLUESSEL=... python sicherung_probe.py
"""
import glob
import io
import json
import os
import re
import sys

import saison_probe
import sicherung
import tresor

ORDNER = "sicherungen"
SCHEMA = os.path.join("supabase", "schema.sql")
ALARM = os.environ.get("ALARM_DATEI") or "sicherung_alarm.txt"
BESTANDEN = os.environ.get("BESTANDEN_DATEI") or "probe_bestanden.txt"

PLATZHALTER = """
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb,
  created_at timestamptz default now(), last_sign_in_at timestamptz, email_confirmed_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select '{}'::jsonb $f$;
create or replace function auth.role() returns text language sql stable as $f$ select 'service_role'::text $f$;
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[], owner uuid,
  created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text,
  name text, owner uuid, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
create or replace function storage.foldername(name text) returns text[] language sql immutable
  as $f$ select string_to_array(name, '/') $f$;
"""


def anweisungen(text):
    """SQL in einzelne Anweisungen zerlegen - mit Ruecksicht auf
    Funktionsruempfe ($$ ... $$, auch $tag$), Zeichenketten und
    Kommentare. Ein schlichtes split(';') zerschnitte jede Funktion."""
    aus, aktuell, i, n = [], [], 0, len(text)
    dollar = None
    while i < n:
        c = text[i]
        if dollar:
            if text.startswith(dollar, i):
                aktuell.append(dollar)
                i += len(dollar)
                dollar = None
            else:
                aktuell.append(c)
                i += 1
            continue
        if text.startswith("--", i):
            ende = text.find("\n", i)
            i = n if ende < 0 else ende + 1
            continue
        if text.startswith("/*", i):
            ende = text.find("*/", i + 2)
            i = n if ende < 0 else ende + 2
            continue
        if c == "'":
            j = i + 1
            while j < n:
                if text[j] == "'" and j + 1 < n and text[j + 1] == "'":
                    j += 2
                    continue
                if text[j] == "'":
                    break
                j += 1
            aktuell.append(text[i:j + 1])
            i = j + 1
            continue
        if c == "$":
            j = text.find("$", i + 1)
            marke = text[i:j + 1] if j > i else ""
            if marke and (marke == "$$" or marke[1:-1].replace("_", "").isalnum()):
                dollar = marke
                aktuell.append(marke)
                i = j + 1
                continue
        if c == ";":
            satz = "".join(aktuell).strip()
            if satz:
                aus.append(satz)
            aktuell = []
            i += 1
            continue
        aktuell.append(c)
        i += 1
    rest = "".join(aktuell).strip()
    if rest:
        aus.append(rest)
    return aus


def kopf(anweisung):
    return " ".join(anweisung.split())[:90]


def einspielen(db, schema):
    """Jede Anweisung fuer sich; was scheitert, kommt als (Kopf, Fehler)
    zurueck. Autocommit: eine gescheiterte haelt die naechste nicht auf."""
    fehler = []
    for a in anweisungen(schema):
        try:
            db.execute(a)
        except Exception as e:
            fehler.append((kopf(a), str(e).splitlines()[0][:140]))
    return fehler


def fingerabdruck(db, name):
    """Spalten (Name und Typ in Reihenfolge), Zeilenzahl und eine Pruefsumme
    ueber alle Zeilen. Die Zeilen werden nach ihrer eigenen Pruefsumme
    sortiert - die Reihenfolge auf der Platte ist kein Inhalt. Eine
    Spalte, die verschwindet und leer wiederkommt (v18/v41), aendert
    beides: die Spaltenfolge und jede Zeile."""
    spalten = db.execute(
        "select coalesce(string_agg(column_name || ':' || data_type, ',' order by ordinal_position), '') "
        "from information_schema.columns where table_schema = 'public' and table_name = %s", (name,)).fetchone()[0]
    n, summe = db.execute(
        'select count(*), coalesce(md5(string_agg(md5(t::text), \'\' order by md5(t::text))), \'\') '
        'from public."%s" t' % name).fetchone()
    return (spalten, n, summe)


def fingerabdruecke(db):
    namen = [r[0] for r in db.execute(
        "select table_name from information_schema.tables "
        "where table_schema = 'public' and table_type = 'BASE TABLE' order by 1").fetchall()]
    return {n: fingerabdruck(db, n) for n in namen}


def unterschiede(vorher, nachher):
    aus = []
    for n in sorted(set(vorher) | set(nachher)):
        a, b = vorher.get(n), nachher.get(n)
        if a == b:
            continue
        if a is None:
            aus.append("%s: neu angelegt" % n)
        elif b is None:
            aus.append("%s: verschwunden" % n)
        elif a[0] != b[0]:
            aus.append("%s: Spalten geaendert" % n)
        elif a[1] != b[1]:
            aus.append("%s: %d statt %d Zeilen" % (n, b[1], a[1]))
        else:
            aus.append("%s: Inhalt geaendert (%d Zeilen)" % (n, b[1]))
    return aus


def schema_waechter(db, schema, leer_fehler):
    """Schritt 5. Gibt die Befunde zurueck - leer heisst bestanden."""
    # Wie beim echten Einspielen: mit Triggern (die Sicherung kam ohne).
    db.execute("set session_replication_role = origin")
    leer_koepfe = set(k for k, _f in leer_fehler)
    befunde = []

    vor = fingerabdruecke(db)
    erste = einspielen(db, schema)
    mitte = fingerabdruecke(db)
    naechstes = unterschiede(vor, mitte)
    print("\nSchema-Waechter: das naechste Einspielen aendert %s"
          % ("nichts." if not naechstes else "%d Tabelle(n):" % len(naechstes)))
    for u in naechstes:
        print("  - " + u)
    for k, f in erste:
        if k not in leer_koepfe:
            befunde.append("scheitert auf den echten Daten: %s -> %s" % (k, f))

    zweite = einspielen(db, schema)
    nach = fingerabdruecke(db)
    erste_koepfe = set(k for k, _f in erste)
    for k, f in zweite:
        if k not in erste_koepfe:
            befunde.append("scheitert beim Wiederholen: %s -> %s" % (k, f))
    geaendert = [n for n in sorted(set(mitte) | set(nach)) if mitte.get(n) != nach.get(n)]
    for u in unterschiede(mitte, nach):
        befunde.append("zweites Einspielen veraendert " + u)

    # Wer war es? Ein drittes Mal, und nach jeder Anweisung, die eine der
    # Tabellen nennt, deren Abdruck neu gerechnet. Was nur beim ersten Mal
    # wirkt (ein Recht, das schon wieder da ist), findet das nicht mehr -
    # dann steht nur die Tabelle im Befund.
    if geaendert:
        stand = {n: fingerabdruck(db, n) for n in geaendert if n in nach}
        muster = {n: re.compile(r"\b%s\b" % re.escape(n)) for n in stand}
        for a in anweisungen(schema):
            betrifft = [n for n in stand if muster[n].search(a)]
            try:
                db.execute(a)
            except Exception:
                continue
            for n in betrifft:
                neu = fingerabdruck(db, n)
                if neu != stand[n]:
                    befunde.append("  %s <- %s" % (n, kopf(a)))
                    stand[n] = neu

    if befunde:
        print("\nSchema-Waechter: %d Befund(e):" % len(befunde))
        for b in befunde:
            print("  - " + b)
    else:
        print("Schema-Waechter: zweites Einspielen ist ein Nullschritt.")
    return befunde


def alarm(titel, text):
    try:
        with io.open(ALARM, "w", encoding="utf-8") as f:
            f.write(titel + "\n" + text + "\n")
    except Exception:
        pass
    print(titel)


def probe_zeile(ok, sicherung, tabellen, zeilen, befunde, saisonwechsel=None):
    """Was in probe_lauf steht. Befunde gekuerzt: ein Lauf mit kaputtem
    Schema kann hunderte liefern, und die Zeile soll im Adminbereich
    lesbar bleiben - die ganze Liste steht im Protokoll des Laufs."""
    kurz = [(b if len(b) <= 300 else b[:299] + "...") for b in (befunde or [])[:30]]
    if befunde and len(befunde) > 30:
        kurz.append("... und %d weitere (siehe GitHub Actions)" % (len(befunde) - 30))
    zeile = {"ok": bool(ok), "sicherung": sicherung, "tabellen": int(tabellen or 0),
             "zeilen": int(zeilen or 0), "befunde": kurz}
    if saisonwechsel:
        zeile["saisonwechsel"] = dict(saisonwechsel, befunde=len(saisonwechsel["befunde"]))
    return zeile


def melden(zeile):
    """Eine Zeile in probe_lauf (Schema v81), damit der Adminbereich
    gruen oder rot zeigt, ohne dass jemand in GitHub nachsieht. Scheitert
    das, bleibt es beim Issue - nur melden, nicht abbrechen."""
    url = (os.environ.get("SUPABASE_URL") or "").strip()
    dienst = (os.environ.get("SUPABASE_SERVICE_KEY") or "").strip()
    if not url or not dienst:
        print("Ergebnis nicht gemeldet: SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt.")
        return False
    import urllib.request
    req = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/probe_lauf", data=json.dumps(zeile).encode("utf-8"), method="POST",
        headers={"apikey": dienst, "Authorization": "Bearer " + dienst,
                 "Content-Type": "application/json", "Prefer": "return=minimal"})
    try:
        with urllib.request.urlopen(req, timeout=30):
            print("Ergebnis in probe_lauf gemeldet.")
            return True
    except Exception as e:
        if "saisonwechsel" in zeile:      # Spalte kommt erst mit v93
            return melden({k: v for k, v in zeile.items() if k != "saisonwechsel"})
        print("Ergebnis nicht gemeldet (%s) - Tabelle probe_lauf fehlt? schema.sql v81." % str(e)[:120])
        return False


def main():
    dsn = (os.environ.get("PROBE_DB") or "").strip()
    k = tresor.schluessel_sicherung()
    if not dsn or not k:
        print("PROBE_DB oder DATEN_SCHLUESSEL fehlt - keine Probe.")
        return 0
    vorhanden = sorted(glob.glob(os.path.join(ORDNER, "*.json.bin")))
    if not vorhanden:
        alarm("Sicherungsprobe: keine Sicherung gefunden", "Im Ordner sicherungen/ liegt keine einzige Sicherung.")
        melden(probe_zeile(False, None, 0, 0, ["keine Sicherung im Ordner sicherungen/"]))
        return 1
    neueste = vorhanden[-1]
    with open(neueste, "rb") as f:
        inhalt = json.loads(tresor.entschluesseln(f.read(), k).decode("utf-8"))
    tabellen = inhalt.get("tabellen") or {}
    # Version 1.50: die Spielberichte liegen je Saison daneben
    for pfad in sorted(glob.glob(os.path.join(ORDNER, "saisons", "*.json.bin"))):
        with open(pfad, "rb") as f:
            teil = json.loads(tresor.entschluesseln(f.read(), k).decode("utf-8")).get("tabellen") or {}
        for name, zeilen in teil.items():
            tabellen[name] = sicherung.berichte_zusammen(tabellen.get(name) or [], zeilen)
        print("Dazu %s" % os.path.basename(pfad))
    gesamt = sum(len(z or []) for z in tabellen.values())
    print("Probe mit %s (Stand %s, %d Tabellen)" % (os.path.basename(neueste), inhalt.get("stand"), len(tabellen)))

    import psycopg
    with io.open(SCHEMA, encoding="utf-8") as f:
        schema = f.read()
    schema_fehler, probleme, waechter, wechsel = [], [], [], None
    with psycopg.connect(dsn, autocommit=True) as db:
        for a in anweisungen(PLATZHALTER):
            db.execute(a)
        leer_fehler = einspielen(db, schema)
        schema_fehler = ["%s ... -> %s" % (k, f) for k, f in leer_fehler]
        # Wie beim echten Zurueckspielen in eine leere Datenbank: erst
        # alles hinein, Fremdschluessel und Trigger schweigen dabei.
        db.execute("set session_replication_role = replica")
        for name in sorted(tabellen):
            zeilen = tabellen[name] or []
            da = db.execute("select 1 from information_schema.tables where table_schema = 'public' and table_name = %s",
                            (name,)).fetchone()
            if not da:
                probleme.append("%s: Tabelle fehlt nach dem Schema" % name)
                continue
            if not zeilen:
                print("  %-24s leer" % name)
                continue
            try:
                # Was das Schema selbst anlegt (Funktionen, Saisons,
                # Antrittsstaerken ...), steht schon drin - und die
                # Sicherung hat dieselben Zeilen. Bis Fassung 353
                # scheiterte die Probe daran mit "duplicate key" (Issue
                # #21). Beim echten Zurueckspielen gilt auch die Sicherung.
                db.execute('delete from public."%s"' % name)
                # overriding system value: push_verlauf hat eine Spalte
                # "generated always as identity" und nahm die gesicherten
                # Nummern bis 1.21 nicht an (Probe vom 13.12.2026).
                # Nur die gesicherten Spalten: eine neue Pflichtspalte fehlt
                # in aelteren Sicherungen, dort gilt ihr Standardwert - so
                # macht es beim echten Zurueckspielen auch PostgREST.
                hat = {r[0] for r in db.execute("select column_name from information_schema.columns "
                                                "where table_schema = 'public' and table_name = %s", (name,)).fetchall()}
                spalten = ", ".join('"%s"' % s for s in sorted(hat & set().union(*zeilen)))
                db.execute('insert into public."%s" (%s) overriding system value '
                           'select %s from jsonb_populate_recordset(null::public."%s", %%s::jsonb)'
                           % (name, spalten, spalten, name), (json.dumps(zeilen, ensure_ascii=False),))
                n = db.execute('select count(*) from public."%s"' % name).fetchone()[0]
            except Exception as e:
                # Ohne das Zitat: Postgres nennt darin den Wert aus der Zeile,
                # Issue und Protokoll sind oeffentlich (1.78)
                grund = "%s: %s" % (type(e).__name__, str(e).splitlines()[0].split('"')[0][:80])
                probleme.append("%s: %s" % (name, grund))
                # Bis 1.21 stand das nur im Issue, nicht im Protokoll.
                print("  %-24s <- FEHLER: %s" % (name, grund))
                continue
            ok = n == len(zeilen)
            print("  %-24s %6d in der Sicherung, %6d eingespielt%s" % (name, len(zeilen), n, "" if ok else "  <- ABWEICHUNG"))
            if not ok:
                probleme.append("%s: %d in der Sicherung, %d eingespielt" % (name, len(zeilen), n))
        try:
            waechter = schema_waechter(db, schema, leer_fehler)
        except Exception as e:
            waechter = ["Waechter selbst gescheitert: %s" % str(e).splitlines()[0][:160]]
        try:
            wechsel = saison_probe.mit_sicherung(tabellen, db)
        except (Exception, SystemExit) as e:
            wechsel = {"saison": "?", "schritte": 0, "befunde": ["Trockenlauf gescheitert: %s" % type(e).__name__]}
    saison = wechsel["befunde"]

    if schema_fehler:
        print("\n%d Anweisung(en) aus schema.sql liefen hier nicht (meist Supabase-Eigenes):" % len(schema_fehler))
        for z in schema_fehler[:40]:
            print("  - " + z)
    if probleme or waechter or saison:
        teile = []
        if probleme:
            teile.append("Zurueckspielen:\n" + "\n".join("  * " + p for p in probleme))
        if waechter:
            teile.append("Schema-Waechter - schema.sql ist beim Wiederholen kein Nullschritt "
                         "(siehe CLAUDE.md, Abschnitt Schema):\n" + "\n".join("  * " + w for w in waechter))
        if saison:
            teile.append("Saisonwechsel auf %s, Trockenlauf - nichts wurde veraendert, aber so ginge im Sommer "
                         "etwas schief (saison_probe.py):\n" % wechsel["saison"] + "\n".join("  * " + b for b in saison))
        titel = ("Sicherungsprobe: %d Tabelle(n) liessen sich nicht zurueckspielen" % len(probleme)) if probleme \
            else "Schema-Waechter: Einspielen von schema.sql veraendert beim Wiederholen Daten" if waechter \
            else "Sicherungsprobe: Trockenlauf des Saisonwechsels mit %d Befund(en)" % len(saison)
        alarm(titel, "Probe mit %s.\n\n%s\n\nSiehe den Lauf \"Sicherung probeweise zurueckspielen\" in GitHub Actions."
              % (os.path.basename(neueste), "\n\n".join(teile)))
        melden(probe_zeile(False, os.path.basename(neueste), len(tabellen), gesamt,
                           ["Zurueckspielen: " + p for p in probleme] + ["Schema-Waechter: " + w for w in waechter]
                           + ["Saisonwechsel: " + b for b in saison], wechsel))
        return 1
    print("\nProbe bestanden: alle %d Tabellen mit allen Zeilen zurueckgespielt, Schema wiederholbar." % len(tabellen))
    melden(probe_zeile(True, os.path.basename(neueste), len(tabellen), gesamt, [], wechsel))
    try:
        with io.open(BESTANDEN, "w", encoding="utf-8") as f:
            f.write(os.path.basename(neueste) + "\n")
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
