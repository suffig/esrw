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
    # v105: Obmann mit dem Recht "stammdaten"
    "Pflege": ("00000000-0000-0000-0000-000000000010", False, True, ["stammdaten"]),
    "Wartleitung": ("00000000-0000-0000-0000-000000000009", False, False, ["archiv"]),
}
TABELLEN = ("portal_spiele", "portal_lauf", "portal_tage", "portal_meldungen", "portal_aenderungen",
            "portal_ligen", "portal_liga_sr")


def pruefe(ok, was, mehr=""):
    print("  %s %s%s" % ("ok  " if ok else "FEHL", was, "" if ok or not mehr else " - " + str(mehr)))
    if not ok:
        # Als Anmerkung am Lauf, damit der Grund ohne das Protokoll zu sehen
        # ist. Hier stehen nur erfundene Daten.
        if os.environ.get("GITHUB_ACTIONS"):
            print("::error title=Zugriffsregeln::" + " ".join(("%s - %s" % (was, mehr)).split())[:900])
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
        # Wie bei Supabase: jede neue Tabelle und Funktion gehoert von Haus
        # aus auch anon. Erst das Schema nimmt es wieder weg (v95).
        for a in ("alter default privileges in schema public grant all on tables to anon, authenticated",
                  "alter default privileges in schema public grant all on sequences to anon, authenticated",
                  "alter default privileges in schema public grant execute on functions to anon, authenticated, service_role"):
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
                  "grant select, insert, update, delete on all tables in schema public to authenticated",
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
        db.execute("insert into public.push_abos (user_id, endpoint, p256dh, auth, geraet, app_version) values "
                   "(%s, 'https://push.example.test/1', 'p', 'a', 'iPhone', '1.01'), "
                   "(%s, 'https://push.example.test/2', 'p', 'a', 'Android', null)", (KONTEN["Mitglied"][0], kollege))
        db.execute("insert into public.spiel_berichte (id, quelle, kennung, beginn, tore_heim, tore_gast) values "
                   "('b1', 'ehv', 'k1', now() - interval '1 day', 2, 3)")
        db.execute("insert into public.liga_tabellen (liga, team, platz, pkt) values ('Senioren RLW', 'Team', 1, 3)")
        # Dieselbe Liga und dasselbe Team in zwei Saisons (v92)
        db.execute("insert into public.liga_tabellen (saison, liga, team, platz, pkt) values ('2027/28', 'Senioren RLW', 'Team', 4, 1)")
        db.execute("update public.spiel_berichte set liga = 'Senioren RLW', bericht = "
                   "'{\"strafen\": [{\"min\": 2}, {\"min\": 10}, {\"min\": null}]}'::jsonb where id = 'b1'")
        db.execute("insert into public.spiel_berichte (id, beginn, liga, tore_heim, tore_gast) values ('b9', '2020-02-01T18:00:00Z', 'Alt', 1, 0)")
        db.execute("select public.saison_zahlen_rechnen()")
        db.execute("select public.saison_zahlen_rechnen()")
        db.execute("delete from public.spiel_berichte where id = 'b9'")
        db.execute("insert into public.hallen_notizen (user_id, slug, name, halle, text, gilt_bis) values "
                   "(%s, 'mitglied', 'Mitglied', 'Halle', 'Parkplatz zu', current_date + 7)", (KONTEN["Mitglied"][0],))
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

        print("\nOhne Anmeldung nichts (v95)")
        alle = [r[0] for r in db.execute("select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace "
                                         "and c.relkind in ('r', 'v', 'm', 'p') order by 1").fetchall()]
        pruefe(len(alle) > 70, "alle Tabellen gefunden", len(alle))
        offen = [t for t in alle if not als(None, 'select * from public."%s" limit 1' % t)[1]]
        pruefe(not offen, "keine Tabelle ohne Konto lesbar", offen)
        db.execute("insert into public.personen_liste (slug, name, vergeben) values ('frei', 'Frei, Name', false), "
                   "('belegt', 'Belegt, Name', true) on conflict do nothing")
        r, f = als(None, "select slug, name, vergeben from public.personen_liste where slug in ('frei', 'belegt')")
        pruefe(not f and [z[0] for z in r] == ["frei"], "Registrierung: nur freie Namen (v96)", (r, f))
        for x in ("update public.personen_liste set name = 'x'", "insert into public.personen_liste (slug, name) values ('x', 'x')"):
            pruefe(bool(als(None, x)[1]), "die Liste aendert niemand ohne Konto")
        offen = [r[0] for r in db.execute("select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace "
                                          "and c.relkind in ('r', 'v', 'm', 'p') and has_table_privilege('anon', c.oid, "
                                          "'select, insert, update, delete')").fetchall()]
        pruefe(not offen, "anon hat an keiner Tabelle ein Recht", offen)
        offen = [r[0] for r in db.execute("select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace "
                                          "and has_function_privilege('anon', p.oid, 'execute')").fetchall()]
        pruefe(not offen, "anon darf keine Funktion aufrufen", offen)
        offen = [r[0] for r in db.execute("select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace "
                                          "and c.relkind = 'r' and not c.relrowsecurity").fetchall()]
        pruefe(not offen, "jede Tabelle hat Zugriffsregeln", offen)
        offen = [r[0] + ": " + r[1] for r in db.execute(
            "select tablename, policyname from pg_policies where 'anon' = any(roles)").fetchall()]
        pruefe(offen == ["personen_liste: freie Namen zur Registrierung"], "nur die Namensliste nennt anon", offen)
        offen = [r[0] + "." + r[1] + ": " + r[2] for r in db.execute(
            "select schemaname, tablename, policyname from pg_policies where roles = '{public}' "
            "and (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects'))").fetchall()]
        pruefe(not offen, "keine Regel gilt fuer public (v104)", offen)
        db.execute("insert into public.personen_liste (slug, name) values ('probe', 'Probe, Person') on conflict do nothing")
        for wer, n in (("Wartend", True), ("Mitglied", True)):
            r, f = als(wer, "select name from public.personen_liste")
            pruefe(not f and bool(r) == n, "%s waehlt den Namen aus der Liste" % wer, (r, f))
        db.execute("insert into public.namen_alias (slug, name) values ('probe', 'Probe, Person') on conflict do nothing")
        for wer, n in (("Wartend", False), ("Mitglied", True)):
            r, f = als(wer, "select name from public.namen_alias")
            pruefe(not f and bool(r) == n, "%s sieht Anzeigenamen: %s" % (wer, n), (r, f))
        print("\nVor der Freischaltung ist nichts zu sehen (v98)")
        # Das frische Konto hat sich seinen Namen schon ausgesucht
        db.execute("insert into public.statistik_person (slug, daten) values ('wartend', '{}') on conflict do nothing")
        db.execute("insert into public.spiele_archiv (kennung, beginn, slugs) values "
                   "('v98', now(), array['wartend', 'mitglied']) on conflict do nothing")
        db.execute("insert into public.personen_liste (slug, name, vergeben) values ('v98-konto', 'Konto, Hat', true) on conflict do nothing")
        for sql, was in (("select kennung from public.spiele_archiv where kennung = 'v98'", "das Spiel"),
                         ("select slug from public.statistik_person where slug in ('wartend', 'mitglied')", "die eigene Statistik"),
                         ("select name from public.personen_liste where slug = 'v98-konto'", "wer schon ein Konto hat")):
            for wer, n in (("Wartend", 0), ("Mitglied", 1)):
                r, f = als(wer, sql)
                pruefe(not f and len(r) == n, "%s sieht %s%s" % (wer, was, "" if n else " nicht"), (r, f))
        r, f = als("Wartend", "select public.mein_slug()")
        pruefe(r == [(None,)], "der gewaehlte Name zaehlt erst nach der Freischaltung", (r, f))
        for wer, n in (("Betreiber", True), ("Mitglied", False), ("Wartend", False)):
            r, f = als(wer, "select public.spiel_anhang('v98')")
            pruefe(not f and bool(r[0][0]) == n, "%s zaehlt, was an einem Spiel haengt: %s" % (wer, n), (r, f))
        # Eine Regel "jeder Angemeldete" gilt auch fuer frische Konten: neue
        # nur mit Absicht. Diese drei sagen nichts ueber Personen und Spiele.
        offen = sorted(r[0] for r in db.execute(
            "select tablename from pg_policies where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual = 'true'").fetchall())
        pruefe(offen == ["abo_einstellungen", "funktionen", "schema_stand"], "nur Schalter und Schemastand sieht jedes Konto", offen)
        # Zurueck auf Anfang: spaetere Faelle zaehlen diese Tabellen
        for a in ("statistik_person where slug = 'wartend'", "spiele_archiv where kennung = 'v98'", "personen_liste where slug = 'v98-konto'"):
            db.execute("delete from public." + a)
        print("\nEchter Absender, keine Admins ueber Einladungen (v99)")
        db.execute("update public.profile set rechte = array['archiv', 'freischalten'] where slug = 'leitung'")
        for wer, admin, darf in (("Leitung", True, False), ("Leitung", False, True), ("Betreiber", True, True),
                                 ("Mitglied", False, False), ("Wartend", False, False)):
            r, f = als(wer, "insert into public.einladungen (email, admin) values ('v99@example.test', %s)", (admin,))
            pruefe((r == 1) if darf else bool(f), "%s laedt %s ein: %s" % (wer, "einen Admin" if admin else "ein Mitglied", darf), (r, f))
        db.execute("insert into public.einladungen (email, admin) values ('v99c@example.test', false)")
        r, f = als("Leitung", "update public.einladungen set admin = true where email = 'v99c@example.test'")
        pruefe(bool(f), "auch nicht nachtraeglich", (r, f))
        db.execute("delete from public.einladungen where email = 'v99c@example.test'")
        # Ausloeser liefen hier bisher nie: "replica" schaltet sie ab
        db.execute("set session_replication_role = origin")
        mitglied, kollege_id = KONTEN["Mitglied"][0], KONTEN["Kollege"][0]
        r, f = als("Mitglied", "insert into public.kontakte (user_id, slug, name, telefon) values (%s, 'kollege', 'Kollege', '1') returning slug, name", (mitglied,))
        pruefe(r == [("mitglied", "Mitglied")], "kein Kontakt unter fremdem Namen", (r, f))
        r, f = als("Mitglied", "insert into public.spielkommentare (user_id, slug, name, kennung, beginn, paarung, text) values (%s, 'kollege', 'Kollege', 'k1', now(), 'A – B', 'x') returning slug, name", (mitglied,))
        pruefe(r == [("mitglied", "Mitglied")], "keine Nachricht unter fremdem Namen", (r, f))
        r, f = als("Mitglied", "insert into public.wohnorte (user_id, slug, ort, lat, lon) values (%s, 'kollege', 'Ort', 51, 7) returning slug", (mitglied,))
        pruefe(r == [("mitglied",)], "kein Wohnort unter fremdem Namen", (r, f))
        r, f = als("Mitglied", "insert into public.kontakte (user_id, slug, name) values (%s, 'kollege', 'Kollege')", (kollege_id,))
        pruefe(bool(f), "kein Kontakt auf ein fremdes Konto", (r, f))
        r, f = als("Wartend", "insert into public.wohnorte (user_id, slug, ort, lat, lon) values (%s, 'wartend', 'Ort', 51, 7)", (KONTEN["Wartend"][0],))
        pruefe(bool(f), "Wohnort teilen erst nach der Freischaltung", (r, f))
        db.execute("insert into public.hallen_notizen (user_id, slug, name, halle, text) values (%s, 'kollege', 'Kollege', 'H', 'v99')", (kollege_id,))
        r, f = als("Betreiber", "update public.hallen_notizen set offiziell = true, slug = 'betreiber' where text = 'v99' returning slug, name, offiziell")
        pruefe(r == [("kollege", "Kollege", True)], "Pflege laesst den Absender stehen", (r, f))
        db.execute("delete from public.hallen_notizen where text = 'v99'")
        # v105: Hallenhinweise pflegen
        neu = "insert into public.hallen_notizen (user_id, slug, name, halle, text) values (%s, 'kollege', 'Kollege', 'H', 'v105')"
        db.execute(neu, (kollege_id,))
        for wer, n in (("Mitglied", 0), ("Leitung", 0), ("Wartend", 0), ("Pflege", 1)):
            r, f = als(wer, "update public.hallen_notizen set offiziell = true where text = 'v105'")
            pruefe(r == n, "%s markiert %sals offiziell" % (wer, "" if n else "nicht "), (r, f))
            r, f = als(wer, "delete from public.hallen_notizen where text = 'v105'")
            pruefe(r == n, "%s loescht einen fremden Hinweis%s" % (wer, "" if n else " nicht"), (r, f))
        r, f = als("Kollege", "update public.hallen_notizen set text = 'v105 neu', gilt_bis = current_date where text = 'v105' returning text, offiziell")
        pruefe(r == [("v105 neu", False)], "den eigenen Hinweis bearbeiten", (r, f))
        r, f = als("Kollege", "delete from public.hallen_notizen where text = 'v105'")
        pruefe(r == 1, "den eigenen Hinweis loeschen", (r, f))
        r, f = als("Kollege", "insert into public.papierkorb (user_id, art, titel, zeile) values (%s, 'hinweis', 'Hinweis, H', '{}')", (kollege_id,))
        pruefe(r == 1, "ein Hinweis passt in den Papierkorb", (r, f))
        db.execute("delete from public.hallen_notizen where text = 'v105'")
        # v109: eigenen Vorschlag zurueckziehen, solange ihn niemand geprueft hat
        for geraet, erledigt, antwort in (("Hallenhinweis", None, None), ("Zeithinweis", "now", "Danke"), ("iPhone", None, None)):
            db.execute("insert into public.rueckmeldungen (user_id, slug, geraet, text, erledigt, antwort) values (%s, 'kollege', %s, 'v109', %s, %s)",
                       (kollege_id, geraet, erledigt, antwort))
        zurueck = "delete from public.rueckmeldungen where text = 'v109' returning geraet"
        for wer in ("Mitglied", "Obmann", "Wartend"):
            r, f = als(wer, zurueck)
            pruefe(r == [], "%s zieht keinen fremden Vorschlag zurueck" % wer, (r, f))
        r, f = als("Kollege", zurueck)
        pruefe(r == [("Hallenhinweis",)], "den eigenen offenen Vorschlag zurueckziehen, sonst nichts", (r, f))
        r, f = als(None, zurueck)
        pruefe(bool(f), "ohne Konto nicht", (r, f))
        db.execute("delete from public.rueckmeldungen where text = 'v109'")
        # v106: "Stimmt noch" - erst nur Admins, nach der Freigabe alle Freigeschalteten
        hinweis = db.execute("insert into public.hallen_notizen (user_id, slug, name, halle, text) values (%s, 'kollege', 'Kollege', 'H', 'v106') returning id",
                             (kollege_id,)).fetchone()[0]
        stimmt = "insert into public.hallen_bestaetigt (hinweis, user_id, am) values (%s, %s, '2020-01-01') returning am > now() - interval '1 day'"
        db.execute("delete from public.funktionen where schluessel = 'hinweis_stimmt'")
        r, f = als("Mitglied", stimmt, (hinweis, mitglied))
        pruefe(bool(f), "Beta: ein Mitglied bestaetigt noch nichts", (r, f))
        r, f = als("Betreiber", stimmt, (hinweis, KONTEN["Betreiber"][0]))
        pruefe(r == [(True,)], "Beta: der Admin schon, die Zeit setzt die Datenbank", (r, f))
        db.execute("insert into public.hallen_bestaetigt (hinweis, user_id) values (%s, %s)", (hinweis, kollege_id))
        r, f = als("Mitglied", "select * from public.hallen_bestaetigt")
        pruefe(r == [], "Beta: ein Mitglied sieht keine Bestaetigung", (r, f))
        db.execute("insert into public.funktionen (schluessel, aktiv) values ('hinweis_stimmt', true)")
        r, f = als("Mitglied", stimmt, (hinweis, mitglied))
        pruefe(r == [(True,)], "frei: jedes Mitglied bestaetigt", (r, f))
        r, f = als("Mitglied", stimmt, (hinweis, KONTEN["Leitung"][0]))
        pruefe(bool(f), "nicht fuer andere", (r, f))
        r, f = als("Wartend", stimmt, (hinweis, KONTEN["Wartend"][0]))
        pruefe(bool(f), "nicht vor der Freischaltung", (r, f))
        for wer, n in (("Mitglied", 1), ("Wartend", 0)):
            r, f = als(wer, "select * from public.hallen_bestaetigt")
            pruefe(r is not None and len(r) == n, "%s sieht %d Bestaetigung(en)" % (wer, n), (r, f))
        r, f = als("Mitglied", "delete from public.hallen_bestaetigt")
        pruefe(r == 0, "fremde Bestaetigung bleibt", (r, f))
        r, f = als("Kollege", "delete from public.hallen_bestaetigt")
        pruefe(r == 1, "eigene laesst sich zuruecknehmen", (r, f))
        db.execute("update public.hallen_notizen set offiziell = true where id = %s", (hinweis,))
        pruefe(db.execute("select count(*) from public.hallen_bestaetigt").fetchone()[0] == 1, "offiziell machen laesst sie stehen")
        db.execute("update public.hallen_notizen set text = 'v106 neu' where id = %s", (hinweis,))
        pruefe(db.execute("select count(*) from public.hallen_bestaetigt").fetchone()[0] == 0, "ein neuer Wortlaut braucht neue Bestaetigungen")
        db.execute("delete from public.funktionen where schluessel = 'hinweis_stimmt'")
        db.execute("delete from public.hallen_notizen where id = %s", (hinweis,))
        # Sich selbst mehr geben: der Ausloeser auf profile setzt es zurueck
        for wer in ("Mitglied", "Leitung", "Wartend"):
            r, f = als(wer, "update public.profile set admin = true, freigeschaltet = true, obmann = true, slug = 'anders', rechte = array['archiv', 'spiele'] "
                            "where id = %s returning admin, freigeschaltet, slug, 'spiele' = any(rechte)", (KONTEN[wer][0],))
            pruefe(r == [(False, KONTEN[wer][2], wer.lower(), False)], "%s gibt sich selbst keine Rechte" % wer, (r, f))
        db.execute("set session_replication_role = replica")
        db.execute("update public.profile set rechte = array['archiv'] where slug = 'leitung'")
        for fn in ("ist_freigeschaltet", "ist_admin"):
            r, f = als("Mitglied", "select public.%s()" % fn)
            pruefe(not f, "%s() bleibt fuer Mitglieder aufrufbar" % fn, f)

        print("\nVersion je Geraet (v89)")
        for wer, n in (("Betreiber", 2), ("Obmann", 0), ("Mitglied", 0), ("Wartend", 0)):
            r, f = als(wer, "select uid, geraet, app_version from public.push_versionen()")
            pruefe((0 if f else len(r)) == n, "%s sieht %d Geraete" % (wer, n), (r, f))
        r, f = als(None, "select * from public.push_versionen()")
        pruefe(bool(f) or r == [], "ohne Konto nichts", (r, f))
        r, f = als("Betreiber", "select * from public.push_versionen()")
        pruefe(not f and bool(r) and len(r[0]) == 5, "nur Konto, Geraet, Version und Zeiten, kein Endpunkt", (r, f))
        r, f = als("Mitglied", "select endpoint from public.push_abos")
        pruefe(r is not None and len(r) == 1, "push_abos liest jeder nur fuer sich", (r, f))
        r, f = als("Mitglied", "update public.push_abos set app_version = '1.10', zuletzt = now()")
        pruefe(r == 1, "die eigene Version eintragen", (r, f))
        r, f = als("Mitglied", "update public.push_abos set app_version = '1.10' where user_id <> auth.uid()")
        pruefe(r == 0, "fremde Abos bleiben, wie sie sind", (r, f))
        r, f = als("Mitglied", "update public.push_abos set app_version = repeat('x', 30)")
        pruefe(f == "CheckViolation", "eine Version ist kurz", (r, f))

        print("\nLiganamen, Dateisicherung, Konto loeschen (v93)")
        db.execute("insert into public.liga_namen (alt, neu) values ('Alt', 'Neu')")
        db.execute("insert into public.datei_sicherung (dateien, bytes) values (3, 100)")
        for wer, n in (("Betreiber", 1), ("Leitung", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            for t in ("liga_namen", "datei_sicherung"):
                r, f = als(wer, "select * from public." + t)
                pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d aus %s" % (wer or "Ohne Konto", n, t), (r, f))
        db.execute("insert into public.funktionen (schluessel, aktiv) values ('liganamen', true) "
                   "on conflict (schluessel) do update set aktiv = true")
        for wer, n in (("Mitglied", 1), ("Wartend", 0)):
            r, f = als(wer, "select * from public.liga_namen")
            pruefe((0 if f else len(r)) == n, "freigegeben: %s liest %d Liganamen" % (wer, n), (r, f))
        for wer in ("Leitung", "Mitglied"):
            r, f = als(wer, "insert into public.liga_namen (alt, neu) values ('X', 'Y')")
            pruefe(bool(f), "%s verbindet keine Ligen" % wer, (r, f))
            r, f = als(wer, "delete from public.liga_namen")
            pruefe(bool(f) or r == 0, "%s loest keine Ligen" % wer, (r, f))
        r, f = als("Betreiber", "insert into public.liga_namen (alt, neu) values ('X', 'Y')")
        pruefe(r == 1, "der Betreiber verbindet", (r, f))
        r, f = als("Mitglied", "insert into public.datei_sicherung (dateien) values (1)")
        pruefe(bool(f), "die Dateisicherung meldet nur der Workflow", (r, f))
        db.execute("delete from public.funktionen where schluessel = 'liganamen'")
        ich, er = KONTEN["Mitglied"][0], KONTEN["Kollege"][0]
        with db.transaction(force_rollback=True):
            for b in ("belege", "dokumente", "rueckmeldungen", "kalender"):
                for uid in (ich, er):
                    db.execute("insert into storage.objects (bucket_id, name) values (%s, %s)", (b, uid + "/datei"))
            db.execute("select set_config('probe.uid', %s, true)", (ich,))
            db.execute("set local role authenticated")
            db.execute("select public.konto_loeschen()")
            db.execute("reset role")
            r = db.execute("select bucket_id, name like %s from storage.objects order by 1, 2", (ich + "%",)).fetchall()
            pruefe(r == [("belege", False), ("dokumente", False), ("kalender", False), ("kalender", True), ("rueckmeldungen", False)],
                   "Konto loeschen: die eigenen Dateien gehen mit, fremde bleiben", r)
            n = db.execute("select count(*) from auth.users where id = %s", (ich,)).fetchone()[0]
            pruefe(n == 0, "Konto loeschen: das Konto ist weg", n)

        print("\nEntzogene Freischaltung: alte Eintraege lassen sich nicht mehr aendern")
        # Die Regeln "eigene ... aendern" nennen die Freischaltung nicht. Es
        # haelt trotzdem: aendern kann man nur, was man auch lesen darf.
        db.execute("insert into public.kontakte (user_id, slug, name, telefon) values ('%s', 'mitglied', 'Mitglied', '0') on conflict do nothing" % KONTEN["Mitglied"][0])
        with db.transaction(force_rollback=True):
            aendern = "update public.kontakte set name = 'Neu' where user_id = '%s'" % KONTEN["Mitglied"][0]
            r, f = als("Mitglied", aendern)
            pruefe(r == 1, "freigeschaltet geht es", (r, f))
            db.execute("update public.profile set freigeschaltet = false where id = %s", (KONTEN["Mitglied"][0],))
            r, f = als("Mitglied", aendern)
            pruefe(bool(f) or r == 0, "danach nicht mehr", (r, f))

        print("\nWer wartet, fuellt den Speicher nicht (v100)")
        db.execute("set session_replication_role = origin")   # sonst laufen die Trigger nicht
        viel = "insert into public.app_fehler (user_id, meldung) select '%s', 'x' from generate_series(1, %d)"
        lang = "insert into public.rechnungen (user_id, nummer, verein, felder) values ('%s', 'P-1', 'V', jsonb_build_object('x', repeat('x', 30000)))"
        wart, mit = KONTEN["Wartend"][0], KONTEN["Mitglied"][0]
        r, f = als("Wartend", viel % (wart, 20))
        pruefe(r == 20, "zwanzig Eintraege gehen beim Warten", (r, f))
        r, f = als("Wartend", viel % (wart, 21))
        pruefe(f == "RaiseException", "der einundzwanzigste nicht, auch nicht auf einmal", (r, f))
        r, f = als("Mitglied", viel % (mit, 60))
        pruefe(r == 60, "ein Mitglied hat keine Grenze", (r, f))
        r, f = als("Wartend", "update public.profile set einstellungen = jsonb_build_object('x', repeat('x', 500000)) where id = auth.uid()")
        pruefe(f == "RaiseException", "das Profil waechst beim Warten nicht beliebig", (r, f))
        r, f = als("Wartend", "update public.profile set einstellungen = '{\"thema\": \"1\"}' where id = auth.uid()")
        pruefe(r == 1, "normal speichern geht", (r, f))
        r, f = als("Wartend", lang % wart)
        pruefe(f == "RaiseException", "eine uebergrosse Zeile auch nicht", (r, f))
        with db.transaction(force_rollback=True):
            for i in range(10):
                db.execute("insert into storage.objects (bucket_id, name) values ('belege', %s)", ("%s/%d" % (wart, i),))
                db.execute("insert into storage.objects (bucket_id, name) values ('belege', %s)", ("%s/%d" % (mit, i),))
            for wer, soll in (("Wartend", False), ("Mitglied", True)):
                r, f = als(wer, "select public.datei_platz()")
                pruefe(r == [(soll,)], "%s nach zehn Dateien: Platz %s" % (wer, "ja" if soll else "nein"), (r, f))
        r, f = als("Wartend", "select public.datei_platz()")
        pruefe(r == [(True,)], "ohne Dateien ist Platz", (r, f))

        print("\nNutzung ohne Namen (v101)")
        zaehle = "select public.nutzung_zaehlen('%s'::jsonb)"
        zahl = lambda: db.execute("select schluessel, besuche, aufrufe from public.nutzung order by schluessel").fetchall()

        def zaehlt(wer, p):
            """Wie als(), aber was gezaehlt wurde, bleibt bis zum Ende des Blocks"""
            db.execute("select set_config('probe.uid', %s, true)", (KONTEN[wer][0],))
            db.execute("set local role authenticated")
            try:
                with db.transaction():
                    db.execute(zaehle % p)
                return ""
            except psycopg.Error as e:
                return type(e).__name__
            finally:
                db.execute("reset role")

        with db.transaction(force_rollback=True):
            zaehlt("Mitglied", '{"besuch": [1, 1]}')
            pruefe(zahl() == [], "vor der Freigabe zaehlt nichts", zahl())
            db.execute("insert into public.funktionen (schluessel, aktiv) values ('nutzung', true) on conflict (schluessel) do update set aktiv = true")
            for wer in ("Betreiber", "Wartend"):
                zaehlt(wer, '{"besuch": [1, 1]}')
            r, f = als(None, zaehle % '{"besuch": [1, 1]}')
            pruefe(bool(f), "ohne Konto laesst sich nichts aufrufen", r)
            pruefe(zahl() == [], "Admins und Wartende zaehlen nicht", zahl())
            f = zaehlt("Mitglied", '{"besuch": [1, 1], "plan": [1, 3]}')
            pruefe(not f, "ein Mitglied zaehlt", f)
            zaehlt("Kollege", '{"plan": [99, 99999], "portal_x": [1, 1], "Klar Name": [1, 1], "x": 5, "regeln": ["a", -4]}')
            soll = [("besuch", 1, 1), ("plan", 6, 203), ("regeln", 0, 0)]
            pruefe(zahl() == soll, "Unsinn faellt weg, Zahlen haben eine Grenze", zahl())
            for p in ("[1, 2]", "null", '"x"', '{"lang": "%s"}' % ("x" * 7000)):
                f = zaehlt("Mitglied", p)
                pruefe(not f, "kaputte Eingabe stoert nicht", f)
            zaehlt("Mitglied", ("{%s}" % ", ".join('"erfunden_%s%s": [1, 1]' % (chr(97 + i // 26), chr(97 + i % 26)) for i in range(120))))
            zaehlt("Mitglied", ("{%s}" % ", ".join('"weiter_%s%s": [1, 1]' % (chr(97 + i // 26), chr(97 + i % 26)) for i in range(120))))
            zaehlt("Mitglied", ("{%s}" % ", ".join('"mehr_%s%s": [1, 1]' % (chr(97 + i // 26), chr(97 + i % 26)) for i in range(120))))
            pruefe(len(zahl()) < 180, "niemand fuellt die Tabelle", len(zahl()))
            for wer, darf in (("Betreiber", True), ("Obmann", False), ("Leitung", False), ("Mitglied", False), ("Wartend", False), (None, False)):
                r, f = als(wer, "select * from public.nutzung")
                pruefe(bool(not f and r) == darf, "%s liest die Nutzung%s" % (wer or "Ohne Konto", "" if darf else " nicht"), (r and len(r), f))
            for wer in ("Mitglied", "Betreiber"):
                r, f = als(wer, "insert into public.nutzung (woche, schluessel, besuche) values (current_date, 'direkt', 5)")
                pruefe(bool(f), "%s schreibt nicht an der Funktion vorbei" % wer, (r, f))
                r, f = als(wer, "update public.nutzung set besuche = 0")
                pruefe(bool(f) or r == 0, "%s aendert keine Zahlen" % wer, (r, f))

        print("\nRegistrierung: Einladung und Name erst nach Bestaetigung (v103)")
        db.execute("set session_replication_role = origin")
        db.execute("insert into public.einladungen (email, admin, freischalten, slug, name) "
                   "values ('eingeladen@example.test', true, true, 'eingeladen', 'Eingeladen, Probe')")
        neu = "00000000-0000-0000-0000-0000000000a1"
        db.execute("insert into auth.users (id, email, raw_user_meta_data) values (%s, 'Eingeladen@example.test', %s::jsonb)",
                   (neu, '{"slug": "frei-gewaehlt", "obmann": true}'))
        z = db.execute("select admin, freigeschaltet, slug, obmann from public.profile where id = %s", (neu,)).fetchone()
        pruefe(z == (False, False, None, False), "unbestaetigt: kein Admin, keine Freischaltung, kein Name", z)
        z = db.execute("select eingeloest_am from public.einladungen where email = 'eingeladen@example.test'").fetchone()
        pruefe(z[0] is None, "unbestaetigt: die Einladung bleibt offen", z)
        fremd = "00000000-0000-0000-0000-0000000000a2"
        db.execute("insert into auth.users (id, email, raw_user_meta_data) values (%s, 'sperre@example.test', %s::jsonb)",
                   (fremd, '{"slug": "begehrt"}'))
        z = db.execute("select slug from public.profile where id = %s", (fremd,)).fetchone()
        pruefe(z[0] is None, "unbestaetigt belegt niemand einen Namen", z)
        db.execute("update auth.users set email_confirmed_at = now() where id = %s", (neu,))
        z = db.execute("select admin, freigeschaltet, slug, obmann from public.profile where id = %s", (neu,)).fetchone()
        pruefe(z == (True, True, "eingeladen", True), "bestaetigt: Einladung gilt", z)
        z = db.execute("select eingeloest_am from public.einladungen where email = 'eingeladen@example.test'").fetchone()
        pruefe(z[0] is not None, "bestaetigt: Einladung eingeloest", z)
        sofort = "00000000-0000-0000-0000-0000000000a3"
        db.execute("insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values (%s, 'sofort@example.test', %s::jsonb, now())",
                   (sofort, '{"slug": "sofort-name", "name": "Sofort, Name"}'))
        z = db.execute("select slug, admin, freigeschaltet from public.profile where id = %s", (sofort,)).fetchone()
        pruefe(z == ("sofort-name", False, False), "gleich bestaetigt: eigener Name, sonst nichts", z)
        db.execute("set session_replication_role = replica")
        for u in (neu, fremd, sofort):
            db.execute("delete from public.profile where id = %s", (u,))
            db.execute("delete from auth.users where id = %s", (u,))
        db.execute("delete from public.einladungen where email = 'eingeladen@example.test'")

        print("\nKurzregeln und Stellen zum Klaeren (v102)")
        db.execute("insert into public.kurzregeln (nr, abschnitt, titel, seite, inhalt) values (1, 'A', 'Probe', 17, %s::jsonb)", ('{"z": []}',))
        db.execute("insert into public.kurzregeln_offen (nr, punkte) values (1, %s::jsonb)", ('["Probe"]',))
        for wer, n in (("Betreiber", 1), ("Leitung", 0), ("Obmann", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select * from public.kurzregeln")
            pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d Kurzregeln" % (wer or "Ohne Konto", n), (r, f))
        db.execute("insert into public.funktionen (schluessel, aktiv) values ('kurzregeln', true) "
                   "on conflict (schluessel) do update set aktiv = true")
        for wer, n in (("Mitglied", 1), ("Leitung", 1), ("Wartend", 0), ("Wartleitung", 0), (None, 0)):
            r, f = als(wer, "select * from public.kurzregeln")
            pruefe((0 if f else len(r)) == n, "freigegeben: %s liest %d Kurzregeln" % (wer or "Ohne Konto", n), (r, f))
        for wer, n in (("Betreiber", 1), ("Leitung", 1), ("Selbsternannt", 0), ("Archivar", 0), ("Obmann", 0),
                       ("Mitglied", 0), ("Wartend", 0), ("Wartleitung", 0), (None, 0)):
            r, f = als(wer, "select * from public.kurzregeln_offen")
            pruefe((0 if f else len(r)) == n, "offene Stellen: %s liest %d" % (wer or "Ohne Konto", n), (r, f))
        for wer in ("Betreiber", "Leitung", "Mitglied"):
            for t in ("kurzregeln", "kurzregeln_offen"):
                r, f = als(wer, "delete from public." + t)
                pruefe(bool(f) or r == 0, "%s loescht nichts aus %s" % (wer, t), (r, f))
            r, f = als(wer, "insert into public.kurzregeln (nr, abschnitt, titel, seite, inhalt) values (2, 'A', 'B', 1, '{}')")
            pruefe(bool(f), "%s schreibt keine Kurzregel" % wer, (r, f))
            r, f = als(wer, "update public.kurzregeln set titel = 'X'")
            pruefe(bool(f) or r == 0, "%s aendert keine Kurzregel" % wer, (r, f))
        db.execute("delete from public.funktionen where schluessel = 'kurzregeln'")

        db.execute("set session_replication_role = replica")
        print("\nPapierkorb, Vereinsnamen, gepruefte Namen (v94)")
        legen = "insert into public.papierkorb (user_id, art, titel, zeile) values ('%s', 'notiz', 'Probe', '{}')"
        r, f = als("Mitglied", legen % ich)
        pruefe(r == 1, "in den eigenen Papierkorb legen", (r, f))
        r, f = als("Mitglied", legen % er)
        pruefe(bool(f), "nicht in einen fremden", (r, f))
        db.execute(legen % er)
        for wer, n in (("Kollege", 1), ("Mitglied", 0), ("Betreiber", 0), ("Leitung", 0), (None, 0)):
            r, f = als(wer, "select * from public.papierkorb where user_id = '%s'" % er)
            pruefe((0 if f else len(r)) == n, "%s sieht %d fremde oder eigene Zeilen" % (wer or "Ohne Konto", n), (r, f))
        r, f = als("Betreiber", "delete from public.papierkorb")
        pruefe(bool(f) or r == 0, "auch der Betreiber leert keinen fremden Papierkorb", (r, f))
        r, f = als("Kollege", "delete from public.papierkorb")
        pruefe(r == 1, "den eigenen leert man selbst", (r, f))
        with db.transaction(force_rollback=True):
            # Bei Supabase ist das so voreingestellt, in der Wegwerf-Datenbank nicht
            for x in ("grant usage on schema storage to authenticated", "grant select on storage.objects to authenticated",
                      "alter table storage.objects enable row level security"):
                db.execute(x)
            for uid in (ich, er):
                db.execute("insert into storage.objects (bucket_id, name) values ('dokumente', %s)", (uid + "/lose",))
            r, f = als("Mitglied", "select name from storage.objects where bucket_id = 'dokumente' and right(name, 5) = '/lose'")
            pruefe(not f and len(r) == 1, "ein Scan ohne Zeile: nur der eigene ist zu sehen", (r, f))
        print("\nGeschuetzter Speicher (v97)")
        with db.transaction(force_rollback=True):
            for x in ("grant usage on schema storage to authenticated, anon", "grant select, insert, update, delete on storage.objects to authenticated, anon",
                      "alter table storage.objects enable row level security"):
                db.execute(x)
            alle = ["daten.json.bin", "protokoll.json.bin", "stand.json", "archiv.json.bin", "archiv/2025-26.json.bin", "gedaechtnis/state.json.bin"]
            for n in alle:
                db.execute("insert into storage.objects (bucket_id, name) values ('daten', %s)", (n,))
            db.execute("insert into storage.objects (bucket_id, name) values ('sicherungen', '2026-12-16.json.bin')")
            frage = "select name from storage.objects where bucket_id in ('daten', 'sicherungen')"
            for wer, soll in (("Betreiber", alle[:5]), ("Archivar", alle[:5]), ("Wartleitung", []), ("Mitglied", alle[:3]), ("Wartend", []), (None, [])):
                r, f = als(wer, frage)
                namen = [] if f else sorted(z[0] if isinstance(z, (tuple, list)) else z["name"] for z in r)
                pruefe(namen == sorted(soll), "%s liest %d Dateien, Gedaechtnis und Sicherungen nie" % (wer or "Ohne Konto", len(soll)), (namen, f))
            for wer in ("Betreiber", "Mitglied", None):
                r, f = als(wer, "insert into storage.objects (bucket_id, name) values ('daten', 'stand2.json')")
                pruefe(bool(f), "%s legt nichts ab" % (wer or "Ohne Konto"), (r, f))
                r, f = als(wer, "delete from storage.objects where bucket_id in ('daten', 'sicherungen')")
                pruefe(bool(f) or r == 0, "%s loescht nichts" % (wer or "Ohne Konto"), (r, f))
        db.execute("insert into public.verein_namen (alt, neu) values ('Alt', 'Neu')")
        db.execute("insert into public.namen_geprueft (art, name) values ('liga', 'Neu')")
        for wer, n in (("Betreiber", 1), ("Leitung", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            for t in ("verein_namen", "namen_geprueft"):
                r, f = als(wer, "select * from public." + t)
                pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d aus %s" % (wer or "Ohne Konto", n, t), (r, f))
        db.execute("insert into public.funktionen (schluessel, aktiv) values ('vereinnamen', true) "
                   "on conflict (schluessel) do update set aktiv = true")
        r, f = als("Mitglied", "select * from public.verein_namen")
        pruefe(not f and len(r) == 1, "freigegeben: Mitglied liest Vereinsnamen", (r, f))
        for t, w in (("verein_namen (alt, neu)", "('X', 'Y')"), ("namen_geprueft (art, name)", "('liga', 'X')")):
            r, f = als("Mitglied", "insert into public.%s values %s" % (t, w))
            pruefe(bool(f), "Mitglied schreibt nicht in " + t, (r, f))
            r, f = als("Betreiber", "insert into public.%s values %s" % (t, w))
            pruefe(r == 1, "Betreiber schreibt in " + t, (r, f))
        for wer, darf in (("Betreiber", True), ("Leitung", False), ("Mitglied", False)):
            r, f = als(wer, "insert into public.namen_geprueft (art, name) values ('halle', 'EC Probe|Musterstadt, Eishalle')")
            pruefe((r == 1) if darf else bool(f), "Hallenabgleich merken: %s %s (v107)" % (wer, "ja" if darf else "nein"), (r, f))
        r, f = als("Betreiber", "insert into public.namen_geprueft (art, name) values ('zeit', 'AAAAA-BBBBB|2027-01-09T18:00')")
        pruefe(r == 1, "abweichende Zeit merken (v108)", (r, f))
        r, f = als("Betreiber", "insert into public.namen_geprueft (art, name) values ('sonst', 'X')")
        pruefe(bool(f), "andere Arten weist die Tabelle ab", (r, f))
        db.execute("delete from public.funktionen where schluessel = 'vereinnamen'")

        print("\nBeta, Spielbericht, alte Geraete (v90)")
        # Solange "spielbericht" nicht freigegeben ist, liest nur der Betreiber
        for wer, n in (("Betreiber", 1), ("Leitung", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select id from public.spiel_berichte")
            pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d Berichte" % (wer or "Ohne Konto", n), (r, f))
        db.execute("insert into public.funktionen (schluessel, aktiv) values ('spielbericht', true) "
                   "on conflict (schluessel) do update set aktiv = true")
        for wer, n in (("Betreiber", 1), ("Leitung", 1), ("Mitglied", 1), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select id from public.spiel_berichte")
            pruefe((0 if f else len(r)) == n, "freigegeben: %s liest %d Berichte" % (wer or "Ohne Konto", n), (r, f))
        for wer, n in (("Betreiber", 2), ("Leitung", 2), ("Mitglied", 2), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select team from public.liga_tabellen")
            pruefe((0 if f else len(r)) == n, "freigegeben: %s liest %d Tabellenzeilen (v91)" % (wer or "Ohne Konto", n), (r, f))
        db.execute("delete from public.funktionen where schluessel = 'spielbericht'")
        for wer, n in (("Betreiber", 2), ("Leitung", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select saison from public.saison_zahlen")
            pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d Saisonzahlen (v92)" % (wer or "Ohne Konto", n), (r, f))
        r, f = als("Betreiber", "select spiele, tore, berichte, strafen, minuten, lang from public.saison_zahlen where liga = 'Senioren RLW'")
        pruefe(r == [(1, 5, 1, 3, 12, 1)], "Saisonzahlen richtig gerechnet, zweimal rechnen zaehlt nicht doppelt", (r, f))
        r, f = als("Betreiber", "select saison, strafen from public.saison_zahlen where liga = 'Alt'")
        pruefe(r == [("2019/20", 0)], "fehlende alte Saison wird ergaenzt und bleibt stehen", (r, f))
        r, f = als("Betreiber", "select public.saison_zahlen_rechnen()")
        pruefe(bool(f), "rechnen darf nur der Workflow", (r, f))
        r, f = als("Betreiber", "select public.saison_von('2027-06-30T21:59:00Z'), public.saison_von('2027-06-30T22:01:00Z'), public.saison_von('2099-12-01T00:00:00Z')")
        pruefe(r == [("2026/27", "2027/28", "2099/00")], "Saisonwechsel am 1. Juli deutscher Zeit", (r, f))
        for wer, n in (("Betreiber", 2), ("Leitung", 0), ("Mitglied", 0), ("Wartend", 0), (None, 0)):
            r, f = als(wer, "select team from public.liga_tabellen")
            pruefe((0 if f else len(r)) == n, "in Beta: %s liest %d Tabellenzeilen (v91)" % (wer or "Ohne Konto", n), (r, f))
        r, f = als("Mitglied", "insert into public.liga_tabellen (liga, team, platz) values ('L', 'T', 1)")
        pruefe(bool(f), "Tabellen schreibt nur der Workflow (v91)", (r, f))
        r, f = als("Mitglied", "insert into public.spiel_berichte (id, beginn) values ('x', now())")
        pruefe(bool(f), "Berichte schreibt nur der Workflow", (r, f))
        r, f = als("Mitglied", "select public.funktion_an('spielbericht')")
        pruefe(r == [(False,)], "funktion_an: ohne Zeile aus", (r, f))
        r, f = als(None, "select public.funktion_an('spielbericht')")
        pruefe(bool(f), "funktion_an: ohne Konto nicht aufrufbar", (r, f))
        r, f = als("Mitglied", "select gilt_bis from public.hallen_notizen")
        pruefe(not f and len(r) == 1, "Hallenhinweis traegt gilt_bis", (r, f))
        r, f = als("Betreiber", "insert into public.push_neuladen (mindest) values ('1.20')")
        pruefe(r == 1, "Betreiber merkt alte Geraete vor", (r, f))
        for wer in ("Leitung", "Mitglied", None):
            r, f = als(wer, "insert into public.push_neuladen (mindest) values ('1.20')")
            pruefe(bool(f) or r == 0, "%s darf es nicht" % (wer or "Ohne Konto"), (r, f))
        r, f = als("Betreiber", "insert into public.push_neuladen (mindest, von) values ('1.20', %s)", (KONTEN["Mitglied"][0],))
        pruefe(bool(f) or r == 0, "nicht im Namen eines anderen", (r, f))
        r, f = als("Mitglied", "select * from public.push_neuladen")
        pruefe(bool(f) or r == [], "Mitglied liest keine Auftraege", (r, f))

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
                pruefe(r == (1 if darf else 0 if wer else None), wie + " (oeffnen)", (r, f))
                r, f = als(wer, "delete from public.portal_liga_sr")
                pruefe(r == (2 if darf else 0 if wer else None), wie + " (streichen)", (r, f))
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
