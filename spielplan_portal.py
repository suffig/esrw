#!/usr/bin/env python3
"""Spielplaene von EHV und DEB fuer das Portal (Fassung 359/360, schema.sql v83/v84).

Aufruf (Workflow spielplan.yml):
    python spielplan_portal.py --pruefen <schedule|workflow_dispatch>
    python spielplan_portal.py portal_roh.json

Der erste Aufruf sieht nach, ob die Tabellen da sind - sonst waere jeder
Lauf nach Zeitplan rot, bis schema.sql eingespielt ist. Seit Fassung 360
laeuft der Abruf auch bei abgeschaltetem Portal: der Betreiber soll sehen,
wie es sich im Alltag macht.

Der zweite deutet die rohen Zeilen aus spielplan_holen.mjs, schreibt sie
nach portal_spiele und, was sich seit dem letzten Mal getan hat, nach
portal_aenderungen. Nichts wird geloescht, nur weil es einmal fehlt:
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
LAUF_NR = {"ehv": 1, "deb": 2}
ROEMISCH = {"1": "I", "2": "II", "3": "III"}
# Hallenorte bei uns. Aus den Orten des EHV laesst es sich nicht ablesen,
# dessen Ligen spielen auch in Berlin und Dresden. Neuwied liegt nicht in
# NRW, der Verein spielt aber beim EHV.
REGION = {"aachen", "bergisch", "bergkamen", "bielefeld", "bochum", "bonn", "dinslaken", "dorsten", "dortmund", "duisburg",
          "düsseldorf", "essen", "gelsenkirchen", "grefrath", "hamm", "herford", "herne", "iserlohn", "köln", "krefeld",
          "leverkusen", "lippstadt", "moers", "möhnesee", "münster", "netphen", "neuss", "neuwied", "oberhausen", "paderborn",
          "ratingen", "rheine", "siegen", "soest", "solingen", "troisdorf", "unna", "wesel", "wiehl", "winterberg", "wuppertal"}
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


def deb_pfad(titel, name, nr):
    """Die Seite des DEB kennt seit dem 24.12.2026 keine Pfade mehr, nur noch
    Nummern. Gespeicherte Spiele haengen aber an ihrer Liste, und deb_liga()
    liest die Liga daraus - also bekommt jede Runde weiter ihren alten Pfad."""
    if "Nationalteam" in titel:
        seite = "liga/nat"
    elif "Oberliga" in titel:
        seite = "liga/herren/oberliga-" + ("nord" if "Nord" in name else "sued" if "Süd" in name else "playoffs" if re.search("play", name, re.I) else "runde")
    elif "DFEL" in titel:
        seite = "liga/damen/bundesliga"
    elif "DNL" in titel:
        seite = "liga/herren/u20-dnl"
    elif re.match(r"DEB\s*-\s*U1[57]\b", titel):
        seite = "liga/herren/u" + re.search(r"U(\d+)", titel).group(1)
    else:
        seite = "turniere"
    return "/%s/?divisionId=%s" % (seite, nr)


def deb_liga(pfad, name, titel):
    """Dasselbe fuer deb-online.live. esrw.de schreibt "DNL III" und "U17 I",
    also faengt der Name so an; dahinter die Runde. Darauf verlassen sich
    debStufe() in mitglieder.js und die Altersklasse in portal.js."""
    seite, name, titel = pfad.split("?")[0].strip("/").split("/")[-1], glatt(name), glatt(titel)
    # "Meisterrunde 2627" traegt die Saison im Namen
    runde = re.sub(r"\s+\d{4}$", "", re.sub(r"\s*-\s*", " ", name))
    for alt, neu in ((r"Qualifikation(srunde)?", "Quali"), (r"Gruppe ", ""), (r"(?i)TOP Division", "Top"), (r"Hauptrunde", "")):
        runde = re.sub(alt, neu, runde)
    stufe = re.search(r"\bDIV(?:ISION)?\s*([123])\b", runde, re.I)
    runde = glatt(re.sub(r"\bDIV(?:ISION)?\s*[123]\b", "", runde, flags=re.I))
    if "testspiele" in seite or "Testspiele" in name:
        runde = "Testspiele"
    if "/nat/" in pfad or "nationalteam" in seite:
        return glatt(re.sub(r"^DEB\s+", "", name if "Nationalteam" in name else titel), 40)
    if seite.startswith("oberliga"):
        teil = {"nord": "Nord", "sued": "Süd"}.get(seite.split("-")[1] if "-" in seite else "", "")
        runde = re.sub(r"\b(Oberliga|OL%s)\b" % ("|Nord|Süd" if teil else ""), "", runde, flags=re.I)
        return glatt("Oberliga %s %s" % (teil, runde.replace("PLAYOFFS", "Playoffs")))
    if seite.startswith("u20-dnl"):
        # Top-Division, Findung und Qualifikation gehoeren zur Division I
        return glatt("DNL %s %s" % ("" if runde == "Testspiele" else ROEMISCH[stufe.group(1)] if stufe else "I", runde))
    if seite.startswith("u17"):
        # Die Meisterrunde spielt nur die Division I aus
        return glatt("U17 %s %s" % (ROEMISCH[stufe.group(1)] if stufe else "I" if runde.startswith("Meisterrunde") else "DEB", runde))
    if seite == "u15":
        return "U15 Endturnier"
    if seite == "bundesliga":
        return glatt("DFEL " + runde)
    if "pokal-frauen" in seite:
        return "DEB-Pokal Frauen"
    if seite == "sichtungsturniere" or "Sichtung" in titel:
        return "U15 Sichtung" if "U15" in name + titel else "DEB Sichtung"
    return glatt(re.sub(r"^DEB\s*[–-]?\s*", "", titel) or name, 40) or "DEB"


def in_region(ort):
    """Liegt die Halle bei uns? ort beginnt mit der Stadt: "Essen-West"."""
    m = re.match(r"[^\W\d_]+", (ort or "").strip())
    return bool(m) and m.group(0).lower() in REGION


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


def liga_von(liste, quelle):
    if quelle == "deb":
        return deb_liga(liste["pfad"], liste.get("name"), liste.get("titel"))
    return liga_kurz(liste["pfad"], liste.get("name"))


def zeilen_aus(liste, quelle="ehv"):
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
        ort = ort_text(s.get("ort"))
        raus.append({
            "quelle": quelle, "region": quelle == "ehv" or in_region(ort),
            "id": kennung, "liste": pfad, "liga": liga_von(liste, quelle),
            "liga_lang": glatt(liste.get("titel")), "art": "turnier" if turnier else "spiel",
            "beginn": beginn, "zeit_offen": offen, "heim": heim,
            "gast": "" if turnier else glatt(s.get("gast")),
            "teams": glatt(", ".join(s.get("teams") or []), 400) if turnier else "",
            "ort": ort,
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


def verwaist(alt, pfade, jetzt):
    """Ist eine Runde vorbei, verschwindet ihre Seite ganz - dann fragt
    niemand mehr nach ihren Spielen. Drei Tage Geduld, falls nur die
    Uebersicht einmal unvollstaendig ankam."""
    grenze = jetzt - datetime.timedelta(days=3)
    return [z for z in alt if z["liste"] not in pfade and not z.get("weg") and z.get("gesehen")
            and ical._zeit(z["gesehen"]) < grenze and (not z.get("beginn") or ical._zeit(z["beginn"]) >= jetzt)]


def ergaenzt(plan, bestand, jetzt):
    """Sobald ein Spiel laeuft oder vorbei ist, laesst der DEB Uhrzeit und
    Halle weg. Das ist keine Verlegung: was wir wussten, gilt weiter."""
    kennt, morgen = {z["id"]: z for z in bestand}, (jetzt + datetime.timedelta(days=1)).strftime("%Y-%m-%d")
    for z in plan:
        a = kennt.get(z["id"])
        if not a or not z["beginn"] or z["beginn"][:10] >= morgen:
            continue
        if z["zeit_offen"] and a.get("beginn") and not a.get("zeit_offen") and ical._zeit(a["beginn"]).strftime("%Y-%m-%d") == z["beginn"][:10]:
            z["beginn"], z["zeit_offen"] = ical._zeit(a["beginn"]).isoformat(), False
        if not z["ort"]:
            z["ort"], z["region"] = a.get("ort") or "", bool(a.get("region"))


def aenderungen(alt, plan, fort, quelle, jetzt, am):
    """Was sich seit dem letzten Lauf getan hat -> Zeilen fuer portal_aenderungen.

    alt: was die Datenbank kannte. War sie fuer diese Quelle leer, ist es
    der erste Lauf: dann waere alles neu, und das sagt niemandem etwas."""
    if not alt:
        return []
    heute, raus = jetzt.replace(hour=0, minute=0, second=0, microsecond=0), []
    kennt = {z["id"]: z for z in alt}

    def wann(z):
        return ical._zeit(z["beginn"]) if z.get("beginn") else None

    def kommt_noch(*zeiten):
        return any(t is None or t >= heute for t in zeiten)

    def merke(z, art, a=None):
        raus.append({"spiel": z["id"], "art": art, "am": am, "quelle": quelle,
                     "vorher_beginn": (a or {}).get("beginn"), "vorher_offen": bool((a or {}).get("zeit_offen")),
                     "vorher_ort": (a or {}).get("ort") or ""})

    for z in plan:
        a = kennt.get(z["id"])
        if a is None:
            if kommt_noch(wann(z)) and not z["abgesagt"]:
                merke(z, "neu")
            continue
        if not kommt_noch(wann(a), wann(z)):
            continue
        if z["abgesagt"]:
            if not a.get("abgesagt"):
                merke(z, "abgesagt", a)
            continue
        if a.get("abgesagt") or a.get("weg"):
            merke(z, "wieder", a)
        if wann(a) != wann(z) or bool(a.get("zeit_offen")) != z["zeit_offen"]:
            merke(z, "angesetzt" if not a.get("beginn") or a.get("zeit_offen") else "verlegt", a)
        if a.get("ort") and z["ort"] and a["ort"] != z["ort"]:
            merke(z, "halle", a)
    for z in fort:
        merke(z, "weg", z)
    return raus


def alle_laden(quelle):
    """Alle Spiele einer Quelle - PostgREST gibt hoechstens 1000 Zeilen je Anfrage."""
    raus, ab = [], 0
    while True:
        teil = ical.tabelle_laden({"ausgabe_verzeichnis": "docs"},
                                  "portal_spiele?select=*&quelle=eq.%s&order=id&limit=1000&offset=%d" % (quelle, ab))
        raus += teil
        if len(teil) < 1000:
            return raus
        ab += 1000


def pruefen(anlass):
    """Fuer den Workflow: laufen=ja oder laufen=nein."""
    if not ical.spalte_da("portal_aenderungen", "spiel"):
        print("Die Tabellen fuer das Portal gibt es noch nicht: erst supabase/schema.sql (v84) ganz einspielen.",
              file=sys.stderr)
        return None
    return True


def speichern(pfad):
    with io.open(pfad, encoding="utf-8") as f:
        roh = json.load(f)
    jetzt, quelle = datetime.datetime.now(BERLIN), roh.get("quelle") or "ehv"
    for liste in roh["listen"]:
        if quelle == "deb" and liste.get("nr"):
            liste["pfad"] = deb_pfad(liste.get("titel") or "", liste.get("name") or "", liste["nr"])
    bestand, alt = alle_laden(quelle), {}
    for z in bestand:
        alt.setdefault(z["liste"], []).append(z)
    # Nach Kennung, denn jede darf in einem Schub nur einmal vorkommen: ein
    # Spiel, das die Liste wechselt, fehlt in der alten und steht in der neuen.
    plan, fort, leer = {}, {}, []
    for liste in roh["listen"]:
        neu = zeilen_aus(liste, quelle)
        if not neu:
            # Auffaellig ist nur, wo es schon Spiele gab: viele Seiten des DEB
            # sind vor oder nach ihrer Runde einfach leer
            if liste.get("plan", True) and (not bestand or alt.get(liste["pfad"])):
                leer.append(liga_von(liste, quelle))
            continue
        fort.update((z["id"], dict(z, weg=True)) for z in verschwunden(alt.get(liste["pfad"], []), neu, jetzt))
        # Laengst gespielte Spiele braucht das Portal nicht
        grenze = (jetzt - datetime.timedelta(days=2)).isoformat()
        plan.update((z["id"], dict(z, gesehen=roh["geholt"])) for z in neu if not z["beginn"] or z["beginn"] >= grenze)
    if not plan:
        print("FEHLER: keine einzige Liste kam an - nichts geschrieben.", file=sys.stderr)
        return 1
    fort.update((z["id"], dict(z, weg=True)) for z in verwaist(bestand, {x["pfad"] for x in roh["listen"]}, jetzt))
    fort = {k: z for k, z in fort.items() if k not in plan}
    ergaenzt(plan.values(), bestand, jetzt)
    anders = aenderungen(bestand, list(plan.values()), list(fort.values()), quelle, jetzt, roh["geholt"])
    # Getrennt, weil PostgREST in einem Schub ueberall dieselben Spalten will
    ical.tabelle_schreiben("portal_spiele", list(plan.values()))
    ical.tabelle_schreiben("portal_spiele", list(fort.values()))
    # Nach den Spielen: jede Aenderung haengt an ihrem Spiel
    ical.tabelle_schreiben("portal_aenderungen", anders)
    ical.tabelle_schreiben("portal_lauf", [{"id": LAUF_NR[quelle], "geholt": roh["geholt"], "spiele": len(plan),
                                            "listen": len(roh["listen"]), "leer": sorted(set(leer))}])
    # Freigaben sagen, wann jemand Zeit hatte. Das geht spaeter niemanden
    # mehr etwas an; mit dem Spiel verschwindet auch die Freigabe dazu.
    alt_tag = (jetzt - datetime.timedelta(days=30)).strftime("%Y-%m-%d")
    ical.tabelle_loeschen("portal_tage?datum=lt." + alt_tag)
    ical.tabelle_loeschen("portal_aenderungen?am=lt." + alt_tag)
    ical.tabelle_loeschen("portal_spiele?beginn=lt." + alt_tag)
    ical.tabelle_loeschen("portal_spiele?weg=is.true&beginn=is.null&gesehen=lt." + alt_tag)
    je_art = {}
    for a in anders:
        je_art[a["art"]] = je_art.get(a["art"], 0) + 1
    print("%s: %d Spiele gespeichert, %d nicht mehr im Plan, leer: %s" % (quelle.upper(), len(plan), len(fort), ", ".join(sorted(set(leer))) or "keine"))
    print("Geaendert: %s" % (", ".join("%d %s" % (n, a) for a, n in sorted(je_art.items())) or "nichts" if bestand else "erster Lauf"))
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
