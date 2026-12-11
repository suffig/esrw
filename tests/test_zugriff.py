#!/usr/bin/env python3
"""Wer darf im Portal was? Gefragt wird eine echte Postgres.

Aufruf (Workflow zugriffsregeln.yml):
    PROBE_DB=postgresql://... python tests/test_zugriff.py

Nur gegen eine leere Wegwerf-Datenbank: hier werden Konten angelegt und
Regeln umgangen. Der Textvergleich in test_esrw.py sieht, dass es Regeln
gibt; ob sie greifen, weiss nur die Datenbank.
"""
import io
import os
import sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HIER))
import sicherung_probe as sp  # noqa: E402

FEHLER = []
KONTEN = {  # Name -> (Kennung, admin, freigeschaltet, Rechte)
    "Betreiber": ("00000000-0000-0000-0000-000000000001", True, True, []),
    "Obmann": ("00000000-0000-0000-0000-000000000002", False, True, ["portal", "funktionen"]),
    "Mitglied": ("00000000-0000-0000-0000-000000000003", False, True, []),
    "Kollege": ("00000000-0000-0000-0000-000000000004", False, True, []),
    "Wartend": ("00000000-0000-0000-0000-000000000005", False, False, ["portal"]),
    # v87: nur fuer die Statistik - mit Recht und Kennzeichen, nur mit einem davon
    "Leitung": ("00000000-0000-0000-0000-000000000006", False, True, ["archiv"]),
    "Archivar": ("00000000-0000-0000-0000-000000000007", False, True, ["archiv"]),
    "Selbsternannt": ("00000000-0000-0000-0000-000000000008", False, True, []),
    "Wartleitung": ("00000000-0000-0000-0000-000000000009", False, False, ["archiv"]),
}
TABELLEN = ("portal_spiele", "portal_lauf", "portal_tage", "portal_meldungen", "portal_aenderungen",
            "portal_ligen", "portal_liga_sr")


def pruefe(ok, was, mehr=""):
    print("  %s %s%s" % ("ok  " if ok else "FEHL", was, "" if ok or not mehr else " - " + str(mehr)))
    if not ok:
        FEHLER.append(was)


def main():
    dsn = os.environ.get("PROBE_DB", "")
    if "localhost" not in dsn and "127.0.0.1" not in dsn:
        raise SystemExit("PROBE_DB muss auf eine Wegwerf-Datenbank auf diesem Rechner zeigen.")
    import psycopg
    with io.open(sp.SCHEMA, encoding="utf-8") as f:
        schema = f.read()
    with psycopg.connect(dsn, autocommit=True) as db:
        for a in sp.anweisungen(sp.PLATZHALTER):
            db.execute(a)
        sp.einspielen(db, schema)
        print("Schema ab v83 laeuft fehlerfrei, auch beim zweiten Mal")
        v83 = schema[schema.index("-- v83:"):]
        for lauf in ("erneut", "noch einmal"):
            fehler = sp.einspielen(db, v83)
            pruefe(not fehler, lauf, fehler)

        # Wie bei Supabase: die Rollen duerfen an die Tabellen, den Rest
        # regelt RLS. Wer fragt, steht in probe.uid.
        for a in ("grant usage on schema public, auth to anon, authenticated",
                  "grant select, insert, update, delete on all tables in schema public to anon, authenticated",
                  "create or replace function auth.uid() returns uuid language sql stable as "
                  "$f$ select nullif(current_setting('probe.uid', true), '')::uuid $f$",
                  "grant execute on function auth.uid() to anon, authenticated",
                  "set session_replication_role = replica"):
            db.execute(a)
        for name, (uid, admin, frei, rechte) in KONTEN.items():
            db.execute("insert into auth.users (id, email) values (%s, %s)", (uid, name.lower() + "@example.test"))
            db.execute("insert into public.profile (id, slug, name, admin, freigeschaltet, rechte) values (%s,%s,%s,%s,%s,%s)",
                       (uid, name.lower(), name, admin, frei, rechte))
        db.execute("insert into public.portal_spiele (id, liste, liga, beginn, heim) values "
                   "('s1', '/l/', 'U15 RLB', now() + interval '3 days', 'EC Probe'), ('s2', '/l/', 'U15 RLB', now() + interval '4 days', 'EV Muster')")
        db.execute("insert into public.portal_spiele (id, liste, liga, beginn, heim, quelle) values ('d1', '/d/', 'DNL III Nord', now() + interval '4 days', 'EV Probe', 'deb')")
        db.execute("insert into public.portal_lauf (id, spiele) values (1, 2), (2, 1)")
        db.execute("insert into public.portal_aenderungen (spiel, art, am, quelle) values ('s1', 'neu', now(), 'ehv'), ('d1', 'neu', now(), 'deb')")
        db.execute("insert into public.portal_ligen (liga, begrenzt) values ('U15 RLB', true)")
        db.execute("insert into public.portal_liga_sr (liga, slug) values ('U15 RLB', 'kollege'), ('U15 RLB', 'ohne-konto')")
        kollege = KONTEN["Kollege"][0]
        db.execute("insert into public.portal_tage (user_id, datum, slug, status) values (%s, current_date + 3, 'kollege', 'kann')", (kollege,))
        db.execute("insert into public.portal_meldungen (user_id, spiel, slug, status) values (%s, 's1', 'kollege', 'kann')", (kollege,))
        db.execute("update public.profile set obmann = true where slug in ('leitung','selbsternannt','wartleitung')")
        db.execute("insert into public.statistik_person (slug, daten) values ('mitglied', '{}'), ('kollege', '{}')")
        db.execute("set session_replication_role = origin")

        def als(wer, sql, werte=()):
            """(Zeilen oder Anzahl, Fehlerklasse) - danach ist alles wie vorher"""
            with db.transaction(force_rollback=True):
                db.execute("select set_config('probe.uid', %s, true)", (KONTEN[wer][0] if wer else "",))
                db.execute("set local role " + ("authenticated" if wer else "anon"))
                try:
                    with db.transaction():
                        c = db.execute(sql, werte)
                        return (c.fetchall() if c.description else c.rowcount), ""
                except psycopg.Error as e:
                    return None, type(e).__name__

        def sieht(wer):
            aus = []
            for t in TABELLEN:
                r, f = als(wer, "select * from public." + t)
                aus.append(0 if f else len(r))
            return aus

        print("\nStatistik anderer (v87)")
        for wer, n in (("Betreiber", 2), ("Leitung", 2), ("Archivar", 0), ("Selbsternannt", 0), ("Wartleitung", 0),
                       ("Mitglied", 1), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select slug from public.statistik_person")
            pruefe((0 if f else len(r)) == n, "%s liest %d von 2" % (wer or "Ohne Konto", n), (r, f))
        r, f = als("Mitglied", "select slug from public.statistik_person")
        pruefe(r == [("mitglied",)], "und zwar die eigene", (r, f))

        melden = "insert into public.portal_meldungen (user_id, spiel, slug, status) values (%s, 's2', %s, 'kann')"
        for an, deb in ((False, False), (False, True), (True, False), (True, True)):
            db.execute("update public.funktionen set aktiv = %s where schluessel = 'portal'", (an,))
            db.execute("update public.funktionen set aktiv = %s where schluessel = 'portal_deb'", (deb,))
            print("\nPortal %s, DEB-Spiele %s" % tuple("an" if x else "aus" for x in (an, deb)))
            # Spiele, Laeufe, Aenderungen: je eins mehr, wer auch den DEB sieht
            sp_, lf, ae = ((3, 2, 2) if deb else (2, 1, 1)) if an else (0, 0, 0)
            # Die Auswahl je Liga sieht nur der Obmann, auch nicht jeder seine
            # eigene Zeile (v86)
            ja = 1 if an else 0
            soll = {"Betreiber": [3, 2, 1, 1, 2, 1, 2], "Obmann": [sp_, lf, ja, ja, ae, ja, 2 * ja],
                    "Mitglied": [sp_, lf, 0, 0, ae, 0, 0],
                    # Eigene Antworten bleiben lesbar, sonst liessen sie sich nicht zuruecknehmen
                    "Kollege": [sp_, lf, 1, 1, ae, 0, 0],
                    "Wartend": [0] * 7, None: [0] * 7}
            for wer, zahlen in soll.items():
                pruefe(sieht(wer) == zahlen, "%s sieht %s" % (wer or "Ohne Konto", zahlen), sieht(wer))
            uid = KONTEN["Mitglied"][0]
            r, f = als("Mitglied", melden, (uid, "mitglied"))
            pruefe((r == 1) if an else bool(f), "ein Mitglied meldet sich " + ("frei" if an else "nicht"), (r, f))
            r, f = als("Betreiber", melden, (KONTEN["Betreiber"][0], "betreiber"))
            pruefe(r == 1, "der Betreiber probiert es aus", (r, f))
            r, f = als("Mitglied", melden.replace("'s2'", "'d1'"), (uid, "mitglied"))
            pruefe((r == 1) if an and deb else bool(f), "fuer ein DEB-Spiel " + ("auch" if an and deb else "nicht"), (r, f))
            r, f = als("Betreiber", melden.replace("'s2'", "'d1'"), (KONTEN["Betreiber"][0], "betreiber"))
            pruefe(r == 1, "der Betreiber auch dort", (r, f))
            r, f = als("Wartend", melden, (KONTEN["Wartend"][0], "wartend"))
            pruefe(bool(f), "ein nicht freigeschaltetes Konto kann nichts melden", r)
            r, f = als("Mitglied", melden, (kollege, "kollege"))
            pruefe(bool(f), "niemand meldet einen anderen", r)
            r, f = als("Mitglied", melden, (uid, "kollege"))
            pruefe(bool(f), "niemand meldet sich unter fremdem Namen", r)
            r, f = als("Kollege", "delete from public.portal_meldungen")
            pruefe(r == 1, "zuruecknehmen geht immer", (r, f))
            # v88: Tag mit Bullyzeiten
            zeit = "insert into public.portal_tage (user_id, datum, slug, status, von, bis) values (%s, current_date + 5, %s, 'kann', %s, %s)"
            r, f = als("Betreiber", zeit, (KONTEN["Betreiber"][0], "betreiber", "19:00", None))
            pruefe(r == 1, "der Betreiber traegt Bullyzeiten ein", (r, f))
            r, f = als("Mitglied", zeit, (uid, "mitglied", "10:00", "20:00"))
            pruefe((r == 1) if an else bool(f), "ein Mitglied " + ("auch" if an else "nicht"), (r, f))
            r, f = als("Betreiber", zeit, (KONTEN["Betreiber"][0], "betreiber", "20:00", "10:00"))
            pruefe(f == "CheckViolation", "das Ende liegt nicht vor dem Anfang", (r, f))
            for sql in ("delete from public.portal_meldungen", "update public.portal_tage set status = 'nicht'"):
                r, f = als("Mitglied", sql)
                pruefe(r == 0, "fremde Antworten bleiben stehen", (r, f))
            for wer in ("Mitglied", "Obmann", "Betreiber"):
                r, f = als(wer, "insert into public.portal_spiele (id, liste, liga, heim) values ('x', '/', 'U9', 'X')")
                pruefe(bool(f), "%s schreibt nicht in den Spielplan" % wer, r)
                r, f = als(wer, "insert into public.portal_aenderungen (spiel, art, am, quelle) values ('s2', 'neu', now(), 'ehv')")
                pruefe(bool(f), "%s erfindet keine Aenderung" % wer, r)
            for wer, darf in (("Betreiber", True), ("Obmann", an), ("Mitglied", False), ("Kollege", False), ("Wartend", False), (None, False)):
                wie = "%s waehlt%s aus" % (wer or "Ohne Konto", "" if darf else " nicht")
                r, f = als(wer, "insert into public.portal_liga_sr (liga, slug) values ('U15 RLB', 'mitglied') on conflict (liga, slug) do update set slug = excluded.slug")
                pruefe((r == 1) if darf else bool(f), wie, (r, f))
                r, f = als(wer, "insert into public.portal_ligen (liga, begrenzt) values ('U9 LL', true)")
                pruefe((r == 1) if darf else bool(f), wie + " (neue Liga)", (r, f))
                r, f = als(wer, "update public.portal_ligen set begrenzt = false")
                pruefe(r == (1 if darf else 0), wie + " (oeffnen)", (r, f))
                r, f = als(wer, "delete from public.portal_liga_sr")
                pruefe(r == (2 if darf else 0), wie + " (streichen)", (r, f))
            for schalter in ("portal", "portal_deb"):
                r, f = als("Obmann", "update public.funktionen set aktiv = not aktiv where schluessel = '%s'" % schalter)
                pruefe(r == 0, "%s schaltet nur der Betreiber" % schalter, (r, f))
            r, f = als("Obmann", "update public.funktionen set aktiv = aktiv where schluessel = 'tausch'")
            pruefe(r == 1, "andere Funktionen schaltet auch, wer das Recht hat", (r, f))
            r, f = als("Betreiber", "update public.funktionen set aktiv = aktiv where schluessel = 'portal'")
            pruefe(r == 1, "der Betreiber schaltet es", (r, f))

    print("\n%s" % ("%d Pruefung(en) fehlgeschlagen." % len(FEHLER) if FEHLER else "Alle Zugriffsregeln greifen."))
    return 1 if FEHLER else 0


if __name__ == "__main__":
    sys.exit(main())
