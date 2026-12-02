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

Schlaegt etwas fehl, schreibt das Skript sicherung_alarm.txt; der
Workflow macht daraus ein Issue (GitHub schickt dafuer eine E-Mail).

Nicht geprueft: die Dateien im Storage (Belege, Dokumente) - die sichert
sicherung.py nicht - und die Konten in auth.users, die Supabase selbst
verwaltet.

Aufruf:  PROBE_DB=postgresql://... DATEN_SCHLUESSEL=... python sicherung_probe.py
"""
import glob
import io
import json
import os
import sys

import tresor

ORDNER = "sicherungen"
SCHEMA = os.path.join("supabase", "schema.sql")
ALARM = os.environ.get("ALARM_DATEI") or "sicherung_alarm.txt"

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


def alarm(titel, text):
    try:
        with io.open(ALARM, "w", encoding="utf-8") as f:
            f.write(titel + "\n" + text + "\n")
    except Exception:
        pass
    print(titel)


def main():
    dsn = (os.environ.get("PROBE_DB") or "").strip()
    k = tresor.schluessel()
    if not dsn or not k:
        print("PROBE_DB oder DATEN_SCHLUESSEL fehlt - keine Probe.")
        return 0
    vorhanden = sorted(glob.glob(os.path.join(ORDNER, "*.json.bin")))
    if not vorhanden:
        alarm("Sicherungsprobe: keine Sicherung gefunden", "Im Ordner sicherungen/ liegt keine einzige Sicherung.")
        return 1
    neueste = vorhanden[-1]
    with open(neueste, "rb") as f:
        inhalt = json.loads(tresor.entschluesseln(f.read(), k).decode("utf-8"))
    tabellen = inhalt.get("tabellen") or {}
    print("Probe mit %s (Stand %s, %d Tabellen)" % (os.path.basename(neueste), inhalt.get("stand"), len(tabellen)))

    import psycopg
    with io.open(SCHEMA, encoding="utf-8") as f:
        schema = f.read()
    schema_fehler, probleme = [], []
    with psycopg.connect(dsn, autocommit=True) as db:
        for a in anweisungen(PLATZHALTER):
            db.execute(a)
        for a in anweisungen(schema):
            try:
                db.execute(a)
            except Exception as e:
                schema_fehler.append("%s ... -> %s" % (" ".join(a.split())[:90], str(e).splitlines()[0][:140]))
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
                db.execute('insert into public."%s" select * from jsonb_populate_recordset(null::public."%s", %%s::jsonb)'
                           % (name, name), (json.dumps(zeilen, ensure_ascii=False),))
                n = db.execute('select count(*) from public."%s"' % name).fetchone()[0]
            except Exception as e:
                probleme.append("%s: %s" % (name, str(e).splitlines()[0][:160]))
                continue
            ok = n == len(zeilen)
            print("  %-24s %6d in der Sicherung, %6d eingespielt%s" % (name, len(zeilen), n, "" if ok else "  <- ABWEICHUNG"))
            if not ok:
                probleme.append("%s: %d in der Sicherung, %d eingespielt" % (name, len(zeilen), n))

    if schema_fehler:
        print("\n%d Anweisung(en) aus schema.sql liefen hier nicht (meist Supabase-Eigenes):" % len(schema_fehler))
        for z in schema_fehler[:40]:
            print("  - " + z)
    if probleme:
        alarm("Sicherungsprobe: %d Tabelle(n) liessen sich nicht zurueckspielen" % len(probleme),
              "Probe mit %s.\n\n%s\n\nSiehe den Lauf \"Sicherung probeweise zurueckspielen\" in GitHub Actions."
              % (os.path.basename(neueste), "\n".join("  * " + p for p in probleme)))
        return 1
    print("\nProbe bestanden: alle %d Tabellen mit allen Zeilen zurueckgespielt." % len(tabellen))
    return 0


if __name__ == "__main__":
    sys.exit(main())
