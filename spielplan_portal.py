#!/usr/bin/env python3
"""Spielplan des Verbands fuer das Portal (Fassung 359, schema.sql v83).

Aufruf (Workflow spielplan.yml):
    python spielplan_portal.py --pruefen <schedule|workflow_dispatch>
    python spielplan_portal.py portal_roh.json

Der erste Aufruf entscheidet, ob ueberhaupt geholt wird: von allein nur,
wenn das Portal unter Admin -> Funktionen eingeschaltet ist. Solange es
abgeschaltet ist, laeuft nichts ohne einen Knopfdruck.

Der zweite deutet die rohen Zeilen aus spielplan_holen.mjs und schreibt
sie nach portal_spiele. Nichts wird geloescht, nur weil es einmal fehlt:
eine Liste, die leer oder halb ankommt, laesst ihre Spiele stehen.
"""
import datetime
import io
import json
import os
import re
import sys

import esrw_ical as ical

BERLIN = ical.BERLIN
KLASSEN = {"sen": "Senioren", "dam": "Frauen"}
STUFEN = {"rla": "RLA", "rlb": "RLB", "lln": "LL", "bzl": "BZL", "pok": "Pokal",
          "fr": "Freundschaft", "tr": "Turnier", "lv": "Ländervergleich"}


def glatt(text, laenge=120):
    return re.sub(r"\s+", " ", str(text or "").replace("_", " ")).strip()[:laenge]


def liga_kurz(pfad, name):
    """Der Ligename, wie ihn esrw.de schreibt: "U15 RLB", "Senioren RLW",
    "U13 BZL Gr.A", "U11 LL Lila". Nur so gehoeren beide Plaene sichtbar
    zusammen, und nur so greift der Ligafilter der App."""
    teile = [t for t in pfad.split("/") if t]
    if len(teile) < 4:
        return glatt(name)
    klasse, stufe, name = teile[2], teile[3], glatt(name)
    if stufe == "dfe":
        return "DFEL2 Nord"
    alter = KLASSEN.get(klasse) or (klasse.upper() if re.fullmatch(r"u\d+", klasse) else "")
    if not alter:
        # "nw" traegt die Altersklasse im Namen: "U15 DEG Foerderverein ..."
        m = re.match(r"U\d+(?![-\d])", name)
        alter = m.group(0) if m else "Nachwuchs"
    if stufe == "rlw":
        kurz = "RLW" if klasse == "sen" else "RL"
    else:
        kurz = STUFEN.get(stufe, stufe.upper())
    zusatz = ""
    m = re.fullmatch(r"Gruppe (\S+)", name)
    if m:
        zusatz = "Gr." + m.group(1) if len(m.group(1)) == 1 else m.group(1)
    elif "Mädchen" in name:
        zusatz = "Mädchen"
    elif "Verzahnung" in name:
        zusatz = "Verzahnung"
    return " ".join(t for t in (alter, kurz, zusatz) if t)


def zeitpunkt(datum, zeit=""):
    """(ISO-Zeit oder None, steht die Uhrzeit noch aus?)

    Der Verband schreibt "n.n." fuer "noch nicht angesetzt", bei Turnieren
    "Nicht terminiert" oder 00:00 Uhr - um Mitternacht spielt niemand."""
    m = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", datum or "")
    if not m:
        return None, True
    z = re.search(r"(\d{1,2}):(\d{2})", zeit or (datum or "")[m.end():])
    stunde, minute = (int(z.group(1)), int(z.group(2))) if z else (0, 0)
    try:
        d = datetime.datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)), stunde, minute, tzinfo=BERLIN)
    except ValueError:
        return None, True
    return d.isoformat(), not (stunde or minute)


def ort_text(ort):
    """"Dortmund - Eissportzentrum Westfalen" und "Iserlohn, Eissporthalle"
    kommen aus zwei Seiten; in der App sollen sie gleich aussehen."""
    return glatt(re.sub(r"\s+-\s+", ", ", glatt(ort), count=1))


def zeilen_aus(liste):
    """Rohe Zeilen einer Liste -> Zeilen fuer portal_spiele."""
    pfad, raus, gesehen = liste["pfad"], [], set()
    turnier = pfad.startswith("/tournaments/")
    # Klasse und Stufe gehoeren dazu: U9 und U11 haben beide eine Liste 8
    nr = "-".join([t for t in pfad.split("/") if t][-3:])
    for s in liste.get("spiele") or []:
        heim = glatt(s.get("heim"))
        if not heim:
            continue
        beginn, offen = zeitpunkt(s.get("datum"), s.get("zeit"))
        if turnier:
            kern = re.sub(r"[^a-z0-9]+", "-", ical.slug_aus(heim).lower()).strip("-")
            kennung = grund = "t-%s-%s-%s" % (nr, beginn[:10] if beginn else "offen", kern)
            zaehler = 2
            while kennung in gesehen:   # derselbe Verein richtet zwei aus
                kennung, zaehler = "%s-%d" % (grund, zaehler), zaehler + 1
        else:
            kennung = str(s.get("id") or "").lower()
            if not re.fullmatch(r"[0-9a-f-]{36}", kennung):
                continue
        if kennung in gesehen:
            continue
        gesehen.add(kennung)
        raus.append({
            "id": kennung, "liste": pfad, "liga": liga_kurz(pfad, liste.get("name")),
            "liga_lang": glatt(liste.get("titel")), "art": "turnier" if turnier else "spiel",
            "beginn": beginn, "zeit_offen": offen, "heim": heim,
            "gast": "" if turnier else glatt(s.get("gast")),
            "teams": glatt(", ".join(s.get("teams") or []), 400) if turnier else "",
            "ort": ort_text(s.get("ort")),
            "abgesagt": str(s.get("stand") or "").upper() in ("CANCELED", "CANCELLED"), "weg": False})
    return raus


def verschwunden(alt, neu, jetzt):
    """Spiele, die nicht mehr im Plan stehen. alt: was die Datenbank von
    dieser Liste kennt, neu: was gerade ankam.

    Kam weniger als die Haelfte an, war die Seite halb geladen - dann gilt
    nichts als verschwunden."""
    da = {z["id"] for z in neu}
    kuenftig = [z for z in alt if not z.get("weg") and (not z.get("beginn") or ical._zeit(z["beginn"]) >= jetzt)]
    fehlt = [z for z in kuenftig if z["id"] not in da]
    if not neu or len(fehlt) * 2 > len(kuenftig):
        return []
    return fehlt


def alle_laden():
    """portal_spiele ganz - PostgREST gibt hoechstens 1000 Zeilen je Anfrage."""
    raus, ab = [], 0
    while True:
        teil = ical.tabelle_laden({"ausgabe_verzeichnis": "docs"},
                                  "portal_spiele?select=*&order=id&limit=1000&offset=%d" % ab)
        raus += teil
        if len(teil) < 1000:
            return raus
        ab += 1000


def pruefen(anlass):
    """Fuer den Workflow: laufen=ja oder laufen=nein."""
    if not ical.spalte_da("portal_spiele", "id"):
        print("Die Tabelle portal_spiele gibt es noch nicht: erst supabase/schema.sql (v83) einspielen.",
              file=sys.stderr)
        return None
    if anlass != "schedule":
        return True
    z = ical.tabelle_laden({"ausgabe_verzeichnis": "docs"}, "funktionen?select=aktiv&schluessel=eq.portal")
    return bool(z and z[0].get("aktiv"))


def speichern(pfad):
    with io.open(pfad, encoding="utf-8") as f:
        roh = json.load(f)
    jetzt = datetime.datetime.now(BERLIN)
    alt = {}
    for z in alle_laden():
        alt.setdefault(z["liste"], []).append(z)
    # Nach Kennung, denn jede darf in einem Schub nur einmal vorkommen: ein
    # Spiel, das die Liste wechselt, fehlt in der alten und steht in der neuen.
    plan, fort, leer = {}, {}, []
    for liste in roh["listen"]:
        neu = zeilen_aus(liste)
        if not neu:
            leer.append(liga_kurz(liste["pfad"], liste.get("name")))
            continue
        fort.update((z["id"], dict(z, weg=True)) for z in verschwunden(alt.get(liste["pfad"], []), neu, jetzt))
        # Laengst gespielte Spiele braucht das Portal nicht
        grenze = (jetzt - datetime.timedelta(days=2)).isoformat()
        plan.update((z["id"], dict(z, gesehen=roh["geholt"])) for z in neu if not z["beginn"] or z["beginn"] >= grenze)
    if not plan:
        print("FEHLER: keine einzige Liste kam an - nichts geschrieben.", file=sys.stderr)
        return 1
    fort = {k: z for k, z in fort.items() if k not in plan}
    # Getrennt, weil PostgREST in einem Schub ueberall dieselben Spalten will
    ical.tabelle_schreiben("portal_spiele", list(plan.values()))
    ical.tabelle_schreiben("portal_spiele", list(fort.values()))
    ical.tabelle_schreiben("portal_lauf", [{"id": 1, "geholt": roh["geholt"], "spiele": len(plan),
                                            "listen": len(roh["listen"]), "leer": sorted(set(leer))}])
    # Freigaben sagen, wann jemand Zeit hatte. Das geht spaeter niemanden
    # mehr etwas an; mit dem Spiel verschwindet auch die Freigabe dazu.
    alt_tag = (jetzt - datetime.timedelta(days=30)).strftime("%Y-%m-%d")
    ical.tabelle_loeschen("portal_tage?datum=lt." + alt_tag)
    ical.tabelle_loeschen("portal_spiele?beginn=lt." + alt_tag)
    ical.tabelle_loeschen("portal_spiele?weg=is.true&beginn=is.null&gesehen=lt." + alt_tag)
    print("%d Spiele gespeichert, %d nicht mehr im Plan, leer: %s" % (len(plan), len(fort), ", ".join(sorted(set(leer))) or "keine"))
    return 0


def main(argv):
    if len(argv) == 2 and argv[0] == "--pruefen":
        ja = pruefen(argv[1])
        ziel = os.environ.get("GITHUB_OUTPUT")
        if ziel:
            with io.open(ziel, "a", encoding="utf-8") as f:
                f.write("laufen=%s\n" % ("ja" if ja else "nein"))
        print("Holen: %s" % ("ja" if ja else "nein"))
        # Wer selbst auf den Knopf drueckt, soll sehen, dass nichts passiert ist
        return 1 if ja is None and argv[1] != "schedule" else 0
    if len(argv) == 1:
        return speichern(argv[0])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
