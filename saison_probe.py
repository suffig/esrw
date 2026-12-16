#!/usr/bin/env python3
"""Trockenlauf fuer den Saisonwechsel (Version 1.55).

Der Wechsel kommt einmal im Jahr, mitten im Sommer, und was dabei schief
geht, faellt erst im Herbst auf. Deshalb spielt dieses Skript ihn mit den
echten Spielen vorab durch: 30. Juni, 1. Juli, erstes Testspiel, Einfrieren,
Saisonstart, Januar. Nach jedem Schritt muss jeder Schiedsrichter noch genau
so viele Spiele der alten Saison haben wie vorher.

Veraendert wird nichts. Gerechnet wird mit Kopien in einem Wegwerf-Ordner
und in der leeren Postgres, die sicherung_probe.py nur fuer ihren Lauf
startet; das Skript kennt keine Adresse von Supabase. Es laeuft sonntags am
Ende der Sicherungsprobe mit, das Ergebnis steht im Adminbereich unter
Datenbank. Die neuen Spiele sind die der laufenden Saison, 52 Wochen spaeter.

Befunde nennen nie einen Namen: sie landen in einem oeffentlichen Issue.
"""
import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone

import esrw_ical as E
import spielbericht as S

JAHR = timedelta(days=364)         # derselbe Wochentag
HIER = os.path.dirname(os.path.abspath(__file__))


class Lauf:
    def __init__(self):
        self.schritte, self.befunde = [], []

    def pruefe(self, ok, was, mehr=""):
        self.schritte.append(was)
        if not ok:
            self.befunde.append(was + (" - %s" % mehr if mehr != "" else ""))
        print("  %s %s%s" % ("ok  " if ok else "FEHL", was, " - %s" % mehr if not ok and mehr != "" else ""))
        return ok


def am(jahr, monat, tag):
    return datetime(jahr, monat, tag, 10, 0, tzinfo=timezone.utc)


def _zeit(iso):
    try:
        d = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def verschoben(eintrag, um):
    e = copy.deepcopy(eintrag)
    e["beginn"] = (_zeit(e["beginn"]) + um).isoformat()
    e.pop("kennung", None)
    return E.spiel_id(e["beginn"], e.get("begegnung", "")), e


def je_person(historie, stand, reg):
    """{Person: {Saison: Spiele}}, so wie die App zaehlt."""
    werte, _ = E.statistik_aus_historie(dict(E.saisonarchiv_laden(), **historie), stand, reg)
    return {k: dict(w["je_saison"]) for k, w in werte.items()}


def einteilungen(l, historie, personen, jetzt, archiv=None, reg=None):
    alt = E.saison_von(jetzt)
    j = int(alt[:4]) + 1                       # der Juli, um den es geht
    neu = E.saison_von(am(j, 7, 1))
    meine = {k: e for k, e in historie.items() if _zeit(e.get("beginn")) and E.saison_von(_zeit(e["beginn"])) == alt}
    if not l.pruefe(bool(meine), "Spiele der Saison %s sind da" % alt):
        return
    muster = next(iter(meine.values()))
    # Ein spaetes altes Spiel und ein fruehes neues: daran haengt die Schonfrist
    k_alt, e_alt = verschoben(muster, am(j, 6, 20) - _zeit(muster["beginn"]))
    k_test, e_test = verschoben(muster, am(j, 8, 21) - _zeit(muster["beginn"]))
    neue = dict(verschoben(e, JAHR) for e in meine.values())
    neue[k_test] = e_test

    echt = E.BASIS
    with tempfile.TemporaryDirectory() as tmp:
        for zweig in ("spiel", "stille"):
            E.BASIS = os.path.join(tmp, zweig)
            try:
                ziel = os.path.join(E.BASIS, "docs", "archiv")
                if archiv and os.path.isdir(archiv):
                    shutil.copytree(archiv, ziel)
                else:
                    os.makedirs(ziel)
                h = copy.deepcopy(historie)
                h[k_alt] = copy.deepcopy(e_alt)
                (_mit_testspiel if zweig == "spiel" else _ohne_neues)(l, h, personen, reg, alt, neu, j, neue, (k_alt, e_alt), k_test)
            finally:
                E.BASIS = echt


def _frieren(h, personen, stand, reg):
    raus = []
    E.saisonarchiv_einfrieren(h, personen, stand, reg, raus)
    return raus


def _gleich(l, was, vorher, h, stand, reg, bis):
    """Hat noch jeder seine Spiele aus allen Saisons bis <bis>?"""
    jetzt = je_person(h, stand, reg)
    anders = [p for p, s in vorher.items()
              if any(jetzt.get(p, {}).get(x, 0) != n for x, n in s.items() if x <= bis)]
    l.pruefe(not anders, was, "%d von %d Personen mit anderer Zahl" % (len(anders), len(vorher)))


def _zusammengelegt(h, reg, alt):
    """Was nach dem Einfrieren uebrig bleibt: je Kennung eine Zeile."""
    je, rest = {}, {}
    for q, e in h.items():
        if _zeit(e.get("beginn")) and E.saison_von(_zeit(e["beginn"])) == alt:
            je[E.zusammen_fuer(reg, (reg or {}).get("bekannt", {}).get(q) or e["beginn"] + "|" + e.get("paarung", ""))] = (q, e)
        else:
            rest[q] = e
    rest.update(dict(je.values()))
    return rest, len(je)


def _mit_testspiel(l, h, personen, reg, alt, neu, j, neue, spaet, k_test):
    vor = je_person(h, am(j, 6, 30), reg)
    l.pruefe(not _frieren(h, personen, am(j, 6, 30), reg), "30. Juni: nichts wird eingefroren")
    l.pruefe(not _frieren(h, personen, am(j, 7, 1), reg), "1. Juli: die alte Saison bleibt in Arbeit")
    _gleich(l, "1. Juli: jeder hat noch alle Spiele aus %s" % alt, vor, h, am(j, 7, 1), reg, alt)
    h[k_test] = copy.deepcopy(neue[k_test])
    l.pruefe(not _frieren(h, personen, am(j, 7, 10), reg), "10. Juli: Testspiel zu sehen, letztes Spiel erst 20 Tage her, weiter offen")
    z = {x["saison"]: x["spiele"] for x in E.saisons_zeilen(h, am(j, 7, 10))}
    l.pruefe(z.get(neu) == 1, "10. Juli: die neue Saison %s wird erkannt" % neu, z.get(neu))

    je_kennung, erwartet = _zusammengelegt(h, reg, alt)
    soll = je_person(je_kennung, am(j, 7, 25), reg)
    l.pruefe(alt in _frieren(h, personen, am(j, 7, 25), reg), "25. Juli: %s wird eingefroren" % alt)
    l.pruefe(not [e for e in h.values() if _zeit(e.get("beginn")) and E.saison_von(_zeit(e["beginn"])) == alt],
             "25. Juli: die Arbeitsdatei traegt nur noch Neues")
    datei = E.geheim_lesen(os.path.join(E.BASIS, E.saison_datei(alt)), None) or {}
    l.pruefe(len(datei.get("spiele", [])) == erwartet, "25. Juli: jedes Spiel steht in der Saisondatei",
             "%d statt %d" % (len(datei.get("spiele", [])), erwartet))
    _gleich(l, "25. Juli: jeder hat noch alle Spiele aus %s" % alt, soll, h, am(j, 7, 25), reg, alt)

    # Eine spaete Korrektur bringt ein altes Spiel noch einmal
    h[spaet[0]] = copy.deepcopy(spaet[1])
    for stand in (am(j, 9, 15), am(j, 10, 20), am(j + 1, 1, 5)):
        for k, e in neue.items():
            if _zeit(e["beginn"]) <= stand + timedelta(days=21):
                h.setdefault(k, copy.deepcopy(e))
        _frieren(h, personen, stand, reg)
        _gleich(l, "%s: %s unveraendert" % (stand.strftime("%d.%m.%Y"), alt), soll, h, stand, reg, alt)
    gesehen = sum(1 for e in neue.values() if _zeit(e["beginn"]) <= am(j + 1, 1, 26) and E.saison_von(_zeit(e["beginn"])) == neu)
    da = sum(1 for e in h.values() if E.saison_von(_zeit(e["beginn"])) == neu)
    l.pruefe(da == gesehen, "Januar: alle Spiele aus %s sind da" % neu, "%d statt %d" % (da, gesehen))


def _ohne_neues(l, h, personen, reg, alt, neu, j, neue, spaet, k_test):
    l.pruefe(not _frieren(h, personen, am(j, 9, 30), reg), "Ohne ein neues Spiel: am 30. September noch offen")
    l.pruefe(alt in _frieren(h, personen, am(j, 10, 1), reg), "Ohne ein neues Spiel: am 1. Oktober eingefroren")


def tabellen(l, zeilen, berichte, jetzt):
    """Landet die Abschlusstabelle je in der neuen Saison?"""
    alt = E.saison_von(jetzt)
    j = int(alt[:4]) + 1
    neu = E.saison_von(am(j, 7, 1))
    fertig = [z for z in berichte if z.get("tore_heim") is not None and _zeit(z.get("beginn"))
              and E.saison_von(_zeit(z["beginn"])) == alt]
    ligen = {z["liga"] for z in fertig}
    alte = [{"liga": z["liga"], "team": z["team"], "sp": z.get("sp") or 0} for z in zeilen
            if z.get("saison", alt) == alt and z["liga"] in ligen]
    if not alte:
        l.schritte.append("Tabellen: keine vom Verband da, nicht gespielt")
        return

    def saisons(gespielt, stand, tab=alte):
        return {x["saison"] for x in S.tabellen_saison(tab, gespielt, stand, fertig)}

    l.pruefe(saisons(fertig, am(j, 7, 5)) <= {alt}, "5. Juli: die alte Tabelle bleibt bei %s" % alt)
    fremd = [{"liga": "Testspiele", "beginn": am(j, 8, 21).isoformat(), "tore_heim": 3}]
    l.pruefe(neu not in saisons(fremd, am(j, 8, 22)), "22. August: ein Testspiel macht aus der alten Tabelle keine neue")
    erste = [{"liga": x, "beginn": am(j, 9, 18).isoformat(), "tore_heim": 2} for x in sorted(ligen)]
    # Unter sieben Spielen laesst sich alt und neu nicht auseinanderhalten -
    # das trifft nur, solange die laufende Saison selbst noch jung ist
    summe = {}
    for z in alte:
        summe[z["liga"]] = summe.get(z["liga"], 0) + z["sp"]
    voll = [z for z in alte if summe[z["liga"]] / 2 > 7]
    l.pruefe(not voll or neu not in saisons(erste, am(j, 9, 20), voll), "20. September: erstes Ergebnis, aber noch die alte Tabelle - nicht speichern")
    frisch = [dict(z, sp=1) for z in alte]
    l.pruefe(saisons(erste, am(j, 9, 20), frisch) == {neu}, "20. September: die neue Tabelle landet in %s" % neu)


def datenbank(l, db, jetzt):
    """In der Wegwerf-Postgres: bleiben Tabellen und Summen der alten Saison
    stehen, wenn die neue dazukommt? Am Ende wird alles zurueckgerollt."""
    alt = E.saison_von(jetzt)
    neu = E.saison_von(am(int(alt[:4]) + 1, 7, 1))

    def bild(t):
        return db.execute("select coalesce(md5(string_agg(x::text, '|' order by x::text)), ''), count(*) "
                          "from public.%s x where saison <> %%s" % t, (neu,)).fetchone()
    with db.transaction(force_rollback=True):
        db.execute("select public.saison_zahlen_rechnen()")
        vor = {t: bild(t) for t in ("saison_zahlen", "liga_tabellen")}
        db.execute("insert into public.spiel_berichte (id, quelle, beginn, liga, heim, gast, tore_heim, tore_gast, bericht) "
                   "select 'probe-' || id, quelle, beginn + interval '364 days', liga, heim, gast, tore_heim, tore_gast, bericht "
                   "from public.spiel_berichte where public.saison_von(beginn) = %s", (alt,))
        db.execute("insert into public.liga_tabellen (quelle, saison, liga, team, gruppe, platz, sp) "
                   "select quelle, %s, liga, team, gruppe, platz, 0 from public.liga_tabellen where saison = %s", (neu, alt))
        db.execute("select public.saison_zahlen_rechnen()")
        l.pruefe(bild("saison_zahlen") == vor["saison_zahlen"], "Datenbank: die Summen von %s bleiben stehen" % alt)
        l.pruefe(bild("liga_tabellen") == vor["liga_tabellen"], "Datenbank: die Tabellen von %s bleiben stehen" % alt)
        n = db.execute("select count(*) from public.saison_zahlen where saison = %s", (neu,)).fetchone()[0]
        l.pruefe(n > 0 or not vor["saison_zahlen"][1], "Datenbank: %s bekommt eigene Summen" % neu)


def app(l, daten, jetzt):
    """Was die App selbst rechnet (saison_probe.js): Saetze uebernehmen,
    vorgewaehlte Saison im Sommer."""
    alt = E.saison_von(jetzt)
    neu = E.saison_von(am(int(alt[:4]) + 1, 7, 1))
    namen = ("gebuehren_saetze", "antrittsstaerken", "einsatz_klassen", "spielzeiten")
    try:
        r = subprocess.run(["node", os.path.join(HIER, "tests", "saison_probe.js")], capture_output=True, timeout=60,
                           input=json.dumps({"von": alt, "nach": neu, "tabellen": {n: daten.get(n) or [] for n in namen}}).encode("utf-8"))
        zeilen = json.loads(r.stdout.decode("utf-8").strip().splitlines()[-1])
    except (OSError, ValueError, IndexError, subprocess.SubprocessError) as e:
        l.pruefe(False, "App: laesst sich nicht rechnen", type(e).__name__)
        return
    for z in zeilen:
        l.pruefe(z["ok"], "App: " + z["was"], z.get("mehr") or "")


def registratur(daten):
    reg = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {}, "zusammen": {}}
    for z in daten.get("spiel_kennungen") or []:
        reg["bekannt"][z["quelle"]] = z["kennung"]
    for z in daten.get("spiel_zusammen") or []:
        reg["zusammen"][z["alt"]] = z["neu"]
    return reg


def durchspielen(daten, historie, personen, jetzt, archiv=None, db=None):
    """Alles zusammen. Gibt {saison, schritte, befunde} zurueck."""
    l = Lauf()
    neu = E.saison_von(am(int(E.saison_von(jetzt)[:4]) + 1, 7, 1))
    print("\nSaisonwechsel auf %s, Trockenlauf:" % neu)
    teile = [("Einteilungen", lambda: einteilungen(l, historie, personen, jetzt, archiv, registratur(daten))),
             ("Tabellen", lambda: tabellen(l, daten.get("liga_tabellen") or [], daten.get("spiel_berichte") or [], jetzt)),
             ("App", lambda: app(l, daten, jetzt))]
    if db is not None:
        teile.append(("Datenbank", lambda: datenbank(l, db, jetzt)))
    for name, teil in teile:
        try:
            teil()
        except (Exception, SystemExit) as e:
            # Nur die Art: im Text stehen womoeglich Namen
            l.pruefe(False, "%s: abgebrochen" % name, type(e).__name__)
    return {"saison": neu, "schritte": len(l.schritte), "befunde": l.befunde}


def mit_sicherung(daten, db, jetzt=None):
    """Aufruf aus sicherung_probe.py: echte Spiele aus dem Repository,
    Tabellen aus der Sicherung."""
    historie = E.geheim_lesen(os.path.join(E.BASIS, "historie.json"), {}) or {}
    personen = {}
    for e in historie.values():
        for name, _rolle in E.rollen_fuer(e.get("besetzung") or {}):
            personen.setdefault(E.personen_schluessel(name), E.slug_aus(name))
    return durchspielen(daten, historie, [{"schluessel": k, "slug": s} for k, s in personen.items() if k],
                        jetzt or datetime.now(timezone.utc), os.path.join(E.BASIS, "docs", "archiv"), db)


if __name__ == "__main__":
    sys.exit("Laeuft in sicherung_probe.py mit (Workflow \"Sicherung probeweise zurueckspielen\").")
