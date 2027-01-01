#!/usr/bin/env python3
"""
Regressionstest. Laeuft ohne Netz gegen eine eingefrorene Beispielseite und
faellt auf, wenn der Umbau von esrw.de oder eine Aenderung am Skript das
Auslesen kaputt macht.

    python tests/test_esrw.py

Kein pytest noetig. Rueckgabewert ungleich 0, wenn etwas nicht stimmt.
"""

import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HIER))

import esrw_ical as E  # noqa: E402

FEHLER = []


def pruefe(bedingung, beschreibung, zusatz=""):
    if bedingung:
        print("  ok   %s" % beschreibung)
    else:
        print("  FEHL %s %s" % (beschreibung, zusatz))
        FEHLER.append(beschreibung)


def beispielseite():
    with open(os.path.join(HIER, "beispielseite.html"), encoding="utf-8") as f:
        return f.read()


# ------------------------------------------------------------------- Parsing

def test_parsen():
    print("\nSeite auslesen")
    spiele = E.parse_seite(beispielseite())
    pruefe(len(spiele) == 7, "sieben Zeilen gefunden", "(%d)" % len(spiele))
    if not spiele:
        return

    erstes = spiele[0]
    pruefe(erstes["start"].tzinfo is not None, "Zeitzone am Datum vorhanden")
    pruefe(erstes["start"].hour == 18, "Uhrzeit richtig gelesen",
           "(%s)" % erstes["start"])
    pruefe("EV Duisburg" in erstes["begegnung"], "Begegnung gelesen")
    pruefe("Markwald, Marcel" in erstes["besetzung"]["(L)SR"],
           "Spalte (L)SR gelesen", "(%s)" % erstes["besetzung"])
    pruefe(all("<" not in n for s in spiele
               for liste in s["besetzung"].values() for n in liste),
           "keine HTML-Reste in den Namen")
    # &quot; im Quelltext muss als " ankommen
    kec = [s for s in spiele if "Haie" in s["begegnung"]]
    pruefe(kec and '"' in kec[0]["begegnung"], "HTML-Entities aufgeloest")


# ------------------------------------------------------------ Hallen-Findung

def test_hallen():
    print("\nHalle bestimmen")
    venues = E.lade("venues.json")
    erwartet = [
        ("U13 RLB: EV Duisburg - Düsseldorfer EG 1b",
         "PreZero Rheinlandhalle Duisburg", "Heimverein"),
        ("RL FS: Ratinger Ice Aliens - Herner EV in Essen !!!",
         "Eissporthalle Essen-West", "'in Essen' schlaegt Heimverein"),
        ("U17 RL: Herforder EV - Lippe Hockey Hamm Herford",
         "Eishalle Im Kleinen Felde", "Ortshinweis hinter dem Gast"),
        ("U17 FS: Herner EV - Eisadler Dortmund",
         "Gysenberghalle Herne", "'Dortmund' ist hier Vereinsname, kein Ort"),
        ("BL FS: Herner EV 1b - EHC Essen Ruhr",
         "Gysenberghalle Herne", "1b spielt in Herne (bis 2.02 Gelsenkirchen)"),
        ("Senioren BZL: Herner EV 1b - ESV Bergisch Gladbach 1b",
         "Gysenberghalle Herne", "Herner EV 1b, 23.12.2026"),
        ("U15 LL: SpG EHC Gelsenkirchen / Herner EV 1b - Eisadler Dortmund",
         "Emscher-Lippe-Halle Gelsenkirchen", "die SpG mit Gelsenkirchen vorn bleibt dort"),
        ("BL FS: Herner EV 1b - EHC Essen Ruhr in Gelsenkirchen !!!",
         "Emscher-Lippe-Halle Gelsenkirchen", "steht es dabei, gilt es"),
        ("U11 RL: Kölner Junghaie - Kölnarena 2",
         "Kölnarena 2", "Halle steht an Gaststelle"),
        ("U9 RL: Düsseldorfer EG - Brehmstraße",
         "Eishalle Brehmstraße", "Hallenname an Gaststelle"),
        ("U15 RLB: Iserlohner EC 1b - Düsseldorfer EG 1b",
         "Eissporthalle am Seilersee", "Mannschafts-Zusatz wird ignoriert"),
        ("RL FS: Ratinger Ice Aliens - Chiefs Leuwen Düsseldorf !!!",
         "Eishalle Brehmstraße", "unbekannter Gast: Ort steht hinten dran"),
        ("RL FS: Ratinger Ice Aliens - Chiefs Leuwen",
         "Eissporthalle Ratingen", "unbekannter Gast ohne Ort: Heimverein"),
        ("RL FS: Neusser EV - ESV Bergisch Gladbach",
         "Eissporthalle Neuss", "unbekannter Gast mit Ortsnamen, ohne '!': Heimverein"),
        ("RL FS: Dinslakener Kobras - ESV Grizzlys Bergkamen",
         "Eissporthalle Dinslaken", "Ortsname im Gastverein ist kein Spielort"),
        # 22.11.: "in Duesseldorf" nahm die Halle des Heimvereins
        ("U17 FS: Herner EV - Krefelder EV in Düsseldorf-Brehmstraße",
         "Eishalle Brehmstraße", "'in Ort-Teil' mit Bindestrich"),
        ("U17 FS: Herner EV - Krefelder EV in Dusseldorf",
         "Eishalle Brehmstraße", "'in Ort' mit Tippfehler"),
        ("U17 FS: Herner EV - Krefelder EV in Düsseldorf Brehmstr",
         "Eishalle Brehmstraße", "'in Ort Zusatz'"),
        # Fassung 343: echter Name aus dem Pflege-Push vom 04.12.
        ("U13 LL: SpG Kristall Lippstadt / Soester EG - GSC Moers",
         "Der Eisschuppen Lippstadt", "SpG: Ort des ersten Vereins"),
        ("U15 LL: SpG Soester EG / Kristall Lippstadt - GSC Moers",
         "Eissportzentrum Möhnesee", "SpG: erster Verein ist Gastgeber"),
    ]
    for begegnung, halle_soll, warum in erwartet:
        halle, heim, gast, erkannt = E.finde_halle(begegnung, venues)
        ist = halle["name"] if halle else "(keine)"
        pruefe(ist == halle_soll, "%s: %s" % (warum, halle_soll), "-> %s" % ist)

    # Schon gespielte Spiele bekommen die richtige Halle nach (2.03)
    G, H = "Emscher-Lippe-Halle Gelsenkirchen", "Gysenberghalle Herne"
    hi = {"a": {"beginn": "2026-11-13T20:00:00+01:00", "begegnung": "Senioren BZL: Herner EV 1b - EHC Troisdorf 1b", "halle": G},
          "alt": {"beginn": "2026-01-10T20:00:00+01:00", "begegnung": "BL: Herner EV 1b - EHC Troisdorf 1b", "halle": G},
          "dort": {"beginn": "2026-11-14T20:00:00+01:00", "begegnung": "BL: Herner EV 1b - EHC Troisdorf 1b in Gelsenkirchen !!!", "halle": G},
          "geh": {"beginn": "2026-11-28T16:45:00+01:00", "begegnung": "BZL: EHC Gelsenkirchen - Herner EV 1b", "halle": G},
          "leer": {}}
    pruefe(E.hallen_berichtigen(hi, venues) == 1 and hi["a"]["halle"] == H, "gespieltes Spiel berichtigt", hi["a"])
    pruefe([hi[k]["halle"] for k in ("alt", "dort", "geh")] == [G] * 3, "alles andere bleibt", hi)
    pruefe(E.hallen_berichtigen(hi, venues) == 0, "beim zweiten Mal nichts mehr")

    # Tippfehler im Heimverein: der naechste bekannte Verein
    for text, soll in (("Senioren BZL: Herner EV 1b - ESV Probe", "verein"), ("U17 FS: Ratingerr Ice Aliens - Herner EV", "verein"),
                       ("U15 LL: Herner EV - ESV Probe in Moers !!!", "ort"), ("U17 FS: Herner EV - Krefelder EV in Timbuktu", "")):
        ist = E.finde_halle_quelle(text, venues)[4]
        pruefe(ist == soll, "Woher die Halle kommt: %s" % text, ist)
    halle, _, _, _ = E.finde_halle("U17 FS: Ratingerr Ice Aliens - Herner EV", venues)
    pruefe(halle and halle["name"] == "Eissporthalle Ratingen", "Heimverein mit Tippfehler",
           halle["name"] if halle else "(keine)")

    # DEB-Saetze auf der Spielseite (wie in der App)
    geb = E.lade(os.path.join("docs", "gebuehren.json"))
    pruefe(E.grundgebuehr(geb, "DNL III", "HSR", 3) == 160, "DNL III HSR 3er 160")
    pruefe(E.grundgebuehr(geb, "U17 I", "SR", 2) == 125, "U17 I 2er 125")
    pruefe(E.grundgebuehr(geb, "DFEL2 Nord", "SR", 2) == 95, "DFEL2 bleibt beim ESRW")
    pruefe(E.grundgebuehr(geb, "U17 RL", "SR", 2) == 85, "U17 RL bleibt beim ESRW")
    pruefe(E.grundgebuehr(geb, "DNL", "SR", 2) is None, "DNL ohne Division: kein Satz")
    # Jeder Ligenname aus den Echtdaten - wie im Abrechnungstest. Bis
    # Fassung 290 standen in liga_einordnen() Backspace-Zeichen statt \b,
    # und fast alle diese Zeilen kamen als None heraus.
    for liga, rolle, system, soll in (
            ("Senioren RLW", "HSR", 3, 160), ("Senioren RLW", "SR", 2, 180), ("RL FS", "LSR", 3, 110),
            ("Senioren LL", "SR", 2, 120), ("LL FS", "SR", 2, 120), ("Senioren BZL", "SR", 2, 100),
            ("BZ FS", "SR", 2, 100), ("BL FS", "SR", 2, 100), ("Frauen LL", "SR", 2, 95),
            ("Frauen Pokal Gr.A", "SR", 2, 95), ("DEFL 2 FS", "SR", 2, 95),
            ("U20 RL", "HSR", 3, 100), ("U20 LL", "SR", 2, 90), ("U17 LL", "SR", 2, 85),
            ("U15 RLA", "SR", 2, 80), ("U13 RLB", "SR", 2, 80), ("U11 LL Rot", "SR", 2, 85),
            ("U9 RL", "SR", 2, 85), ("U7 Blau", "SR", 2, 85), ("DA FS", "SR", 2, None)):
        ist = E.grundgebuehr(geb, liga, rolle, system)
        pruefe(ist == soll, "Spielseite: %s als %s" % (liga, rolle), "-> %r" % (ist,))

    # Unbekannter ausdruecklicher Ort: keine Halle statt der des Heimvereins
    halle, _, _, erkannt = E.finde_halle("U17 FS: Herner EV - Krefelder EV in Timbuktu", venues)
    pruefe(halle is None and not erkannt, "'in <unbekannt>' raet nicht die Heimhalle")

    # Ohne Ortsangabe darf nichts erfunden werden
    halle, _, _, erkannt = E.finde_halle("DA FS: NEV/BW - Sachsen/Berlin", venues)
    pruefe(halle is None and not erkannt, "ohne Ort wird keine Halle geraten")

    # Jede Halle braucht Adresse und Koordinaten
    ohne_adresse = [s for s, h in venues["hallen"].items() if not h.get("adresse")]
    ohne_geo = [s for s, h in venues["hallen"].items() if not h.get("koordinaten")]
    pruefe(not ohne_adresse, "alle Hallen haben eine Adresse", str(ohne_adresse))
    pruefe(not ohne_geo, "alle Hallen haben Koordinaten", str(ohne_geo))

    # Jeder Verein muss auf eine existierende Halle zeigen
    fehlend = sorted({z for z in list(venues["vereine"].values())
                      + list(venues["orte"].values())
                      if z not in venues["hallen"]})
    pruefe(not fehlend, "alle Verweise zeigen auf bekannte Hallen", str(fehlend))


# --------------------------------------------------------------------- Namen

def test_namen():
    print("\nNamen zusammenfassen")
    gleich = [
        ("Kellerbrook, Alexander", "Kellerbrook Alexander", "Komma egal"),
        ("Kellerbrook, Alexander", "Alexander Kellerbrook", "Reihenfolge egal"),
        ("Heyerbrook, Christoph (N)", "Heyerbrook, Christoph", "Klammerzusatz egal"),
        ("Müllerhagen, Lars ", "müllerhagen, lars", "Gross/klein und Leerzeichen egal"),
        ("Lindquast, René", "Lindquast, Rene", "Akzent egal"),
    ]
    for a, b, warum in gleich:
        pruefe(E.personen_schluessel(a) == E.personen_schluessel(b),
               "%s (%s = %s)" % (warum, a, b))

    verschieden = [("Hefflinger, Filipp", "Hefflinger, Zsolt"),
                   ("Zyndahl, Jayden", "Zyndahl, Nick"),
                   ("Rienholt, Julian", "Rienholt, Maximilian")]
    for a, b in verschieden:
        pruefe(E.personen_schluessel(a) != E.personen_schluessel(b),
               "bleiben getrennt: %s / %s" % (a, b))

    pruefe(E.slug_aus("Schölling, Gian-Carlo") == "schoelling-gian-carlo",
           "Slug mit Umlaut und Bindestrich",
           "(%s)" % E.slug_aus("Schölling, Gian-Carlo"))
    pruefe(E.waehle_schreibweise({"Kellerbrook Alexander": 1, "Kellerbrook, Alexander": 1})
           == "Kellerbrook, Alexander", "Schreibweise mit Komma wird bevorzugt")
    # Bis Fassung 318 gewann hier die Schreibweise ohne Klammer und ohne Komma
    pruefe(E.waehle_schreibweise({"Kaltenbrook Christian": 3, "Kaltenbrook, Christian (N)": 1})
           == "Kaltenbrook, Christian (N)", "Komma schlägt fehlende Klammer")
    pruefe(E.waehle_schreibweise({"Kaltenbrook Christian": 2}) == "Kaltenbrook, Christian",
           "fehlendes Komma wird ergänzt")
    pruefe(E.komma_ergaenzen("Kaltenbrook Christian (N)") == "Kaltenbrook, Christian (N)",
           "Klammerzusatz bleibt hinten")
    pruefe(E.komma_ergaenzen("Müller-Lüdenscheidt Hans Peter") == "Müller-Lüdenscheidt, Hans Peter",
           "zwei Vornamen bleiben zusammen")
    pruefe(E.komma_ergaenzen("Schmidt") == "Schmidt", "ein Wort bleibt unverändert")
    pruefe(E.slug_aus("Kaltenbrook, Christian") == E.slug_aus("Kaltenbrook Christian"),
           "Slug ändert sich durch das Komma nicht")


# ----------------------------------------------------------------- iCalendar

def test_statistik_neu():
    print("\nStatistik: Saisontag und Vorsaison")
    from datetime import datetime, date
    pruefe(E.saison_tag(date(2026, 7, 1)) == 0, "1. Juli ist Tag 0")
    pruefe(E.saison_tag(datetime(2027, 1, 1, 12)) == E.saison_tag(date(2026, 12, 31)) + 1,
           "ueber den Jahreswechsel weitergezaehlt")
    pruefe(E.vorsaison("2026/27") == "2025/26", "Vorsaison")
    hist = {
        "a": {"beginn": "2025-10-04T19:00:00", "paarung": "A - B", "liga": "LL",
              "besetzung": {"HSR": ["Muster, Max"], "(L)SR": ["Probe, Paul", "Test, Tim"]}},
        "b": {"beginn": "2025-10-04T15:00:00", "paarung": "C - D", "liga": "LL",
              "besetzung": {"(L)SR": ["Muster, Max", "Probe, Paul"]}},
        "c": {"beginn": "2026-02-01T11:00:00", "paarung": "E - F", "liga": "BL",
              "besetzung": {"(L)SR": ["Muster, Max", "Test, Tim"]}},
    }
    werte, _ = E.statistik_aus_historie(hist, datetime(2026, 11, 1, 12))
    s = werte[E.personen_schluessel("Muster, Max")]
    pruefe(sum(1 for n in s["tage"].values() if n >= 2) == 1, "ein Tag mit zwei Spielen")
    pruefe(s["vorsaison_bis_heute"] == 2, "Vorsaison bis zum selben Saisontag: 2 (Februar zaehlt nicht)",
           "(%s)" % s["vorsaison_bis_heute"])
    pruefe(s["systeme"][3] == 1 and s["systeme"][2] == 2, "Spielsysteme 3er und 2er gezaehlt")
    pruefe(s["monate"][10] == 2 and s["monate"][2] == 1, "Monate gezaehlt")
    pruefe(s["monate_vor"][10] == 2 and s["monate_vor"][2] == 1 and not s["monate_jetzt"],
           "Monate der Vorsaison getrennt von der laufenden")
    # Nach dem Saisonwechsel: bis Fassung 364 waren Rollen, Ligen, Hallen
    # und "seit" mit der neuen Saison leer
    hist["d"] = {"beginn": "2026-10-10T19:00:00", "paarung": "G - H", "liga": "RL", "halle": "Halle Z",
                 "besetzung": {"HSR": ["Muster, Max"], "(L)SR": ["Test, Tim", "Probe, Paul"]}}
    hist["a"]["halle"] = hist["b"]["halle"] = "Halle Y"
    s = E.statistik_aus_historie(hist, datetime(2026, 11, 1, 12))[0][E.personen_schluessel("Muster, Max")]
    pruefe(sum(s["rollen"].values()) == s["gesamt"] == 4 and s["rollen"]["HSR"] == 2,
           "Rollen zaehlen ueber den Saisonwechsel", str(dict(s["rollen"])))
    pruefe(s["hallen"]["Halle Y"] == 2 and s["ligen"]["LL"] == 2, "Hallen und Ligen der Vorsaison bleiben")
    pruefe(s["erste"] == "2025-10-04" and s["letzte"] == "2026-10-10", "erstes und letztes Spiel ueber alle Saisons",
           "%s %s" % (s["erste"], s["letzte"]))
    je = s["saisons"]
    pruefe(sorted(je) == ["2025/26", "2026/27"] and dict(je["2026/27"]["rollen"]) == {"HSR": 1}
           and je["2025/26"]["monate"][10] == 2 and list(je["2026/27"]["hallen"]) == ["Halle Z"],
           "und jede Saison steht fuer sich")
    pruefe(max(s["wochen_alle"].values()) == 2 and max(s["wochen"].values()) == 1, "vollste Woche aus allen Saisons")


def test_spiel_nr():
    print("\nSpiel-ID")
    # Dieselben Werte in tests/test_spielplan.js fuer spielNr()
    pruefe(E.spiel_nr("2026-10-03T19:00:00+02:00|Düsseldorfer EG - ESC Dresden") == "ZTB9W-X6YFN",
           "Kennung mit Umlaut wie in JavaScript")
    pruefe(E.spiel_nr("2025-09-14T17:00:00+02:00|Herner EV 1b - Kölner EC") == "X9F7V-2J95S", "zweite Kennung")
    pruefe(E.spiel_nr("x") == "C9NWC-21HQN", "kurze Kennung")
    pruefe(E.spiel_nr_doppelt(["a|b", "a|b", "c|d"]) == [], "gleiche Kennung zaehlt nicht als doppelt")
    import random
    r = random.Random(7)
    viele = ["2026-%02d-%02dT%02d:00:00+02:00|Verein %d - Verein %d" % (r.randint(1, 12), r.randint(1, 28),
             r.randint(8, 21), r.randint(1, 400), r.randint(1, 400)) for _ in range(20000)]
    pruefe(E.spiel_nr_doppelt(viele) == [], "20000 Kennungen, keine ID doppelt")


def test_wetter_puffer():
    print("\nPush: Wetter zieht die Abfahrt vor")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime
    t = datetime(2026, 12, 5, 16, 0, tzinfo=P.BERLIN)
    stunde = t.strftime("%Y-%m-%dT%H:00")

    def mit(temp, regen, schnee, code):
        P._wetter_cache.clear()
        P._wetter_cache[(51.0, 7.0)] = {"time": [stunde], "temperature_2m": [temp], "precipitation": [regen],
                                        "snowfall": [schnee], "weather_code": [code]}
        return P.wetter_puffer((51.0, 7.0), t)
    pruefe(mit(-1, 0.5, 0.4, 71) == (20, "Schnee"), "Schnee: 20 Minuten")
    pruefe(mit(1, 0.3, 0, 61) == (15, "Glättegefahr"), "Regen bei 1 Grad: 15 Minuten")
    pruefe(mit(12, 5, 0, 65) == (10, "Starkregen"), "Starkregen: 10 Minuten")
    pruefe(mit(8, 0, 0, 45) == (10, "Nebel"), "Nebel: 10 Minuten")
    pruefe(mit(15, 0, 0, 1) == (0, None), "klar: nichts")
    P._wetter_cache.clear()
    pruefe(P.wetter_puffer(None, t) == (0, None), "ohne Halle: nichts")


def test_buendeln():
    """Fassung 346: Sammelnachricht."""
    print("\nPush: Buendeln")
    import push_senden as P
    l = [("abfahrt|x", {"titel": "In ~10 Min. losfahren", "tag": "abfahrt"}),
         (None, {"titel": "Einteilung: 1 neu", "text": "Neu: A"}),
         ("woche|1", {"titel": "Deine Woche: 2 Spiele", "text": "x", "tag": "woche"}),
         ("pflege|a", {"titel": "Pflege: 1 Punkt offen", "text": "y" * 2000, "tag": "pflege"}),
         (None, {"titel": "Max bietet Mitfahrt", "text": "z", "tag": "mitfahrt"})]
    b = P.buendeln(l)
    pruefe(len(b) == 3, "Abfahrt und Einteilung einzeln, drei Buendelbare als eine", str([x[1].get("titel") for x in b]))
    s = [x for x in b if x[1].get("tag") == "sammel"]
    pruefe(s and s[0][1]["titel"] == "3 Mitteilungen" and s[0][0] == ["woche|1", "pflege|a", None], "Sammelnachricht traegt alle Schluessel")
    pruefe(s and len(__import__("json").dumps(s[0][1], ensure_ascii=False).encode("utf-8")) <= 3000, "passt in einen Web-Push")
    pruefe(s and s[0][1]["url"] == "./#mitteilungen", "Tipp oeffnet den Verlauf")
    eins = P.buendeln([("woche|1", {"titel": "W", "tag": "woche"})])
    pruefe(len(eins) == 1 and eins[0][1]["titel"] == "W", "eine allein bleibt, wie sie ist")


def test_push_tage():
    """Fassung 347: Push-Arten nur an bestimmten Wochentagen."""
    print("\nPush-Arten je Wochentag")
    import push_senden as P
    from datetime import datetime
    mo = datetime(2026, 12, 7, 18, 0)      # Montag
    so = datetime(2026, 12, 13, 18, 0)     # Sonntag
    ab = {"tag": "abrechnen"}
    pruefe(P.am_tag_erlaubt(ab, {}, mo), "ohne Wahl jeden Tag")
    pruefe(P.am_tag_erlaubt(ab, {"pushtage": '{"abrechnen": "12345"}'}, mo), "werktags: Montag ja")
    pruefe(not P.am_tag_erlaubt(ab, {"pushtage": '{"abrechnen": "12345"}'}, so), "werktags: Sonntag nein")
    pruefe(not P.am_tag_erlaubt(ab, {"pushtage": '{"abrechnen": ""}'}, mo), "leer = gar nicht")
    pruefe(P.am_tag_erlaubt({"tag": "rechnung-7"}, {"pushtage": {"rechnung": "1"}}, mo), "Rechnung als dict, Montag")
    pruefe(not P.am_tag_erlaubt({"tag": "steuer"}, {"pushtage": {"rechnung": "1"}}, so), "Steuer zaehlt zu Rechnung")
    pruefe(P.am_tag_erlaubt({"titel": "Abfahrt"}, {"pushtage": '{"abrechnen": ""}'}, so), "Abfahrt immer")
    pruefe(P.am_tag_erlaubt({"tag": "mitfahrt"}, {"pushtage": '{"mitfahrt": ""}'}, so), "Mitfahrt immer (eigener Haken)")
    pruefe(P.am_tag_erlaubt(ab, {"pushtage": "kaputt"}, so), "kaputtes JSON: jeden Tag")


def test_ort_hinweis():
    """Fassung 345: der Ort von esrw.de geht mit in daten.json."""
    print("\nOrtshinweis aus der Begegnung")
    import esrw_ical as E
    pruefe(E.ort_hinweis_von("U13 BZL Gr.A: SpG Kristall Lippstadt / Soester EG - GSC Moers in Soest !!!") == "Soest",
           "in Soest !!!")
    pruefe(E.ort_hinweis_von("LL: A - B") == "", "ohne Ort leer")
    pruefe(E.ort_hinweis_von("LL: A - B in Duesseldorf-Benrath") == "Duesseldorf-Benrath", "Bindestrich im Ort")


def test_pflege_hinweis():
    print("\nPush: Pflege-Hinweis an den Betreiber")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime, timedelta
    jetzt = datetime(2026, 12, 2, 10, 0, tzinfo=P.BERLIN)

    def spiel(tage, paarung, erkannt=True, liga="LL"):
        return {"beginn": (jetzt + timedelta(days=tage)).isoformat(), "paarung": paarung,
                "halle_erkannt": erkannt, "liga": liga}
    daten = {"spiele": [spiel(2, "EV Bekannt 1b - SC Gast"), spiel(3, "Neuer EC - EV Bekannt", erkannt=False),
                        spiel(4, "Auswahl NRW - Team", liga="DA FS"), spiel(30, "Ferner EC - X")]}
    n = P.pflege_hinweis(daten, ["EV Bekannt"], {}, 1, jetzt)
    pruefe(n is not None and n[0].startswith("pflege|"), "Hinweis entsteht")
    text = n[1]["text"] if n else ""
    pruefe("Neuer EC" in text and "EV Bekannt" not in text.split("Anschrift:")[-1], "1b zaehlt zum bekannten Verein", text)
    pruefe("Ferner EC" not in text, "nur die naechsten zwei Wochen")
    pruefe("Auswahl" not in text, "Auswahlspiele haben keinen Verein")
    pruefe("1 Konto" in text, "wartende Konten gezaehlt")
    pruefe(P.pflege_hinweis({"spiele": [spiel(2, "EV Bekannt - X")]}, ["EV Bekannt"], {}, 0, jetzt) is None,
           "nichts offen: keine Nachricht")
    m = P.pflege_hinweis(daten, ["EV Bekannt"], {}, 1, jetzt)
    pruefe(m[0] == n[0], "gleiche Lage, gleicher Schluessel - keine zweite Nachricht")
    # Fassung 330: nur der Betreiber (erstes Admin-Konto), andere nur auf Wunsch
    adm = [{"id": "b", "einstellungen": {}}, {"id": "x", "einstellungen": None}, {"id": "y", "einstellungen": {"pushpflege": "1"}}]
    pruefe(P.pflege_empfaenger(adm) == ["b", "y"], "Betreiber und wer es einschaltet, sonst kein Admin",
           str(P.pflege_empfaenger(adm)))
    pruefe(P.pflege_empfaenger([{"id": "b", "einstellungen": {"pushpflege": "0"}}]) == [], "Betreiber kann abschalten")
    pruefe(P.pflege_empfaenger([]) == [], "ohne Admins niemand")
    # Fassung 343: die echten Namen aus dem Push vom 04.12. - die
    # Pflegeseite zeigte sie mit Anschrift, Python kannte SpG, "/", "1c"
    # und die Aliase nicht
    vorschlag = {"vereine": [{"verein": "Düsseldorfer EG"}, {"verein": "ESV Grizzlys Bergkamen"},
                             {"verein": "EHC Gelsenkirchen"}, {"verein": "GSC Moers"}],
                 "aliase": {"ESV Bergkamen": "ESV Grizzlys Bergkamen", "Moerser SC": "GSC Moers"}}
    echt = {"spiele": [spiel(2, "Düsseldorfer EG 1c – Neuer EC"), spiel(2, "ESV Grizzlys Bergkamen 1c – X"),
                       spiel(3, "SpG EHC Gelsenkirchen / Herner EV 1b – X"), spiel(4, "SpG GSC Moers 1b – X"),
                       spiel(4, "ESV Bergkamen U15 – X"), spiel(5, "Dusseldorfer EG – X"), spiel(5, "Finale – X")]}
    adr = ["Düsseldorfer EG", "ESV Grizzlys Bergkamen", "EHC Gelsenkirchen", "GSC Moers"]
    pruefe(P.pflege_hinweis(echt, adr, vorschlag, 0, jetzt) is None, "Teamnamen, SpG, Alias, Tippfehler: alles bekannt",
           str(P.pflege_hinweis(echt, adr, vorschlag, 0, jetzt)))
    o = P.pflege_hinweis(echt, adr[1:], vorschlag, 0, jetzt)
    pruefe(o and "1 Heimverein(e) ohne Anschrift: Düsseldorfer EG" in o[1]["text"],
           "fehlt eine: einmal, unter dem Vereinsnamen", o and o[1]["text"])
    pruefe(P._verein_haupt("SpG EHC Gelsenkirchen / Herner EV 1b") == "EHC Gelsenkirchen", "SpG: erster Verein")
    pruefe(o and o[1]["url"] == "./#mitglieder/admin/adressen", "Tipp oeffnet die Anschriften", o and o[1]["url"])
    pruefe(P.pflege_hinweis(echt, adr[1:], dict(vorschlag, keine_vereine=["Düsseldorfer EG"]), 0, jetzt) is None,
           "ignorierter Verein (v76) faellt auch mit Teamzusatz und Tippfehler heraus")
    pruefe(P.pflege_hinweis(daten, ["EV Bekannt"], {}, 1, jetzt)[1]["url"] == "./#mitglieder/admin/hallen",
           "Halle fehlt: Tipp oeffnet Hallen und Zuordnung")
    # Fassung 345: in der App ausgeblendete Spiele zaehlen nicht mit
    aus = spiel(3, "Neuer EC - EV Bekannt", erkannt=False)
    aus["id"] = "k-aus"
    d2 = {"spiele": [spiel(2, "EV Bekannt - X"), aus],
          "personen": [{"slug": "a", "spiele": [dict(aus), spiel(2, "EV Bekannt - X")]}]}
    P.ohne_ausgeblendete(d2, {"k-aus"})
    pruefe(P.pflege_hinweis(d2, ["EV Bekannt"], {}, 0, jetzt) is None, "ausgeblendetes Spiel: weder Halle noch Verein gemeldet")
    pruefe(len(d2["personen"][0]["spiele"]) == 1, "ausgeblendet auch aus den Spielen der Person")
    # Version 2.05: Abweichungen vom Verband
    leer = {"spiele": []}
    pruefe(P.pflege_hinweis(leer, [], {}, 0, jetzt, verband={"zeiten": [], "hallen": []}) is None, "Verband stimmt: keine Nachricht")
    v = P.pflege_hinweis(leer, [], {}, 0, jetzt, verband={"zeiten": ["A - B am 09.01. 18:00"], "hallen": []})
    pruefe(v and v[1]["url"].endswith("/verband") and "eine andere Zeit: A - B am 09.01. 18:00" in v[1]["text"], "Verband nennt andere Zeit", v)
    v2 = P.pflege_hinweis(leer, [], {}, 0, jetzt, verband={"zeiten": ["A - B am 10.01. 18:00"], "hallen": []})
    pruefe(v[0] != v2[0], "wieder andere Zeit: neue Nachricht")
    pruefe(P.pflege_hinweis(daten, ["EV Bekannt"], {}, 1, jetzt, verband=None)[0] == n[0], "ohne Verband bleibt der Schluessel wie bisher")

    ohne_id = spiel(2, "Y - Z")
    pruefe(P.kennung_von(ohne_id) == ohne_id["beginn"] + "|Y - Z", "Kennung ohne id wie in der App")
    # Tippfehler gegen einen Namen, der nur in der Tabelle steht
    pruefe(P.pflege_hinweis({"spiele": [spiel(2, "Neuser EV - X")]}, ["Neusser EV"],
                            {"vereine": [{"verein": "Neusser EV"}]}, 0, jetzt) is None,
           "Tippfehler eines Vereins aus der Anschriftentabelle")
    # Abgesagt: kein Spieltag, keine Abfahrt
    sp = {"beginn": (jetzt + timedelta(hours=5)).isoformat(), "treffpunkt": (jetzt + timedelta(hours=4)).isoformat(),
          "paarung": "A - B", "halle": "H", "korrektur": {"abgesagt": True}}
    pruefe(P.erinnerungen({"slug": "a", "spiele": [sp]}, {"strecken": {"H": {"minuten": 60, "km": 50}}}, jetzt, set()) == [],
           "abgesagtes Spiel: keine Erinnerung")
    sp2 = dict(sp, korrektur=None)
    pruefe(len(P.erinnerungen({"slug": "a", "spiele": [sp2]}, {"strecken": {"H": {"minuten": 60, "km": 50}}}, jetzt, set())) >= 1,
           "dasselbe Spiel nicht abgesagt: Erinnerung kommt")


def test_verband_abgleich():
    """Version 2.05 - dieselben Faelle wie in test_spielplan.js."""
    print("\nAbgleich mit dem Verband")
    import verband_abgleich as V
    jetzt = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)
    with open(os.path.join(os.path.dirname(HIER), "venues.json"), encoding="utf-8") as f:
        adr = {h["name"]: h["adresse"] for h in json.load(f)["hallen"].values()}

    def e(paarung, halle, **mehr):
        return dict({"id": paarung, "beginn": "2026-12-23T19:00:00+01:00", "liga": "Senioren BZL", "paarung": paarung, "halle": halle}, **mehr)

    def v(nr, heim="GSC Moers", gast="Neusser EV", ort="Moers, Eissporthalle", **mehr):
        return dict({"id": nr, "beginn": "2026-12-23T18:00:00Z", "liga": "Senioren BZL", "heim": heim, "gast": gast, "ort": ort}, **mehr)
    moers = e("GSC Moers - Neusser EV", "Eissporthalle Moers")

    def r(portal, verlegt=(), spiele=None, geprueft=None):
        return V.abweichungen(spiele or [moers], portal, verlegt, adr, geprueft or {"halle": set(), "zeit": set()}, jetzt, lambda s: s["id"])
    for ort, soll in (("Herne, Hannibal-Arena", "Gysenberghalle Herne"), ("Köln, Kölnarena 2", "Kölnarena 2"),
                      ("Düsseldorf, Eisstadion an der Brehmstrasse Trainingshalle", "Eishalle Brehmstraße"), ("Unbekannt, Eishalle", "")):
        ist = ",".join(V.halle_laut_verband(ort, adr))
        pruefe(ist == soll, "Halle laut Verband: %s" % ort, ist)
    spaet, tag = v("1", beginn="2026-12-23T19:30:00Z"), v("1", beginn="2027-01-09T18:00:00Z")
    pruefe(r([v("1")]) == {"zeiten": [], "hallen": []}, "gleiche Zeit und Halle: nichts", r([v("1")]))
    pruefe(r([spaet])["zeiten"] == ["GSC Moers - Neusser EV am 23.12. 20:30"], "andere Uhrzeit", r([spaet]))
    pruefe(r([v("1", beginn="2026-12-22T23:00:00Z", zeit_offen=True)])["zeiten"] == [], "Uhrzeit offen am selben Tag: nichts")
    pruefe(r([v("1", abgesagt=True)])["zeiten"] == ["GSC Moers - Neusser EV abgesagt"], "Absage")
    pruefe(r([v("1", abgesagt=True), v("2")])["zeiten"] == [], "abgesagt und neu angelegt: das neue zaehlt")
    pruefe(r([tag])["zeiten"] == [], "anderer Tag ohne Verlegung: ein anderes Spiel")
    verlegt = [{"spiel": "1", "vorher_beginn": "2026-12-23T18:00:00Z"}]
    pruefe(r([tag], verlegt)["zeiten"] == ["GSC Moers - Neusser EV am 09.01. 19:00"], "auf einen anderen Tag verlegt", r([tag], verlegt))
    pruefe(r([v("1", gast="Grefrather EG", beginn="2026-12-23T19:30:00Z")])["zeiten"] == [], "nur ein Verein passt: keine Aussage zur Zeit")
    pruefe(r([spaet], geprueft={"halle": set(), "zeit": {E.spiel_nr(moers["id"]) + "|2026-12-23T19:30"}})["zeiten"] == [], "Stimmt so gilt auch fuer den Push")
    falsch = e("Herner EV 1b - ESV Bergisch Gladbach 1b", "Emscher-Lippe-Halle Gelsenkirchen")
    herne = v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena")
    pruefe(r([herne], spiele=[falsch])["hallen"] == ["Herner EV 1b in Herne, Hannibal-Arena"], "Herner EV 1b faellt auf", r([herne], spiele=[falsch]))
    pruefe(r([herne], spiele=[falsch], geprueft={"halle": {"Herner EV 1b|Herne, Hannibal-Arena"}, "zeit": set()})["hallen"] == [], "Halle: Stimmt so gilt auch fuer den Push")


def test_archivschluessel():
    """Fassung 322: Archivdateien mit eigenem Schluessel. Eine Saisondatei,
    die noch mit DATEN_SCHLUESSEL liegt, muss lesbar bleiben und beim
    Umschluesseln umziehen - Byte fuer Byte derselbe Klartext."""
    print("\nArchivschluessel")
    import tempfile, shutil
    import tresor
    try:
        tresor.verschluesseln(b"x", b"0" * 32)
    except ImportError:
        print("  --   Paket 'cryptography' fehlt, Test uebersprungen")
        return
    alt = (E.BASIS, E.SCHLUESSEL, E.ARCHIV_SCHLUESSEL)
    ordner = tempfile.mkdtemp()
    try:
        k1, k2 = b"1" * 32, b"2" * 32
        os.makedirs(os.path.join(ordner, "docs", "archiv"))
        pfad = os.path.join(ordner, "docs", "archiv", "2025-26.json")
        klar = json.dumps({"saison": "2025/26", "spiele": [["2025-10-04T19:00:00", "LL", "A - B", "Halle", [], "k1"]]}).encode("utf-8")
        with open(pfad + ".bin", "wb") as f:
            f.write(tresor.verschluesseln(klar, k1))
        E.BASIS, E.SCHLUESSEL, E.ARCHIV_SCHLUESSEL = ordner, k1, k2
        pruefe(E.schluessel_fuer(pfad) == k2, "Saisondatei bekommt den Archivschluessel")
        pruefe(E.schluessel_fuer(os.path.join(ordner, "docs", "daten.json")) == k1, "daten.json bleibt beim Datenschluessel")
        pruefe((E.geheim_lesen(pfad) or {}).get("saison") == "2025/26", "alte Datei bleibt lesbar")
        pruefe(E.archiv_umschluesseln() == 1, "eine Datei umgezogen")
        with open(pfad + ".bin", "rb") as f:
            neu = f.read()
        pruefe(tresor.entschluesseln(neu, k2) == klar, "danach mit dem Archivschluessel, gleicher Klartext")
        try:
            tresor.entschluesseln(neu, k1)
            pruefe(False, "der Datenschluessel oeffnet sie nicht mehr")
        except Exception:
            pruefe(True, "der Datenschluessel oeffnet sie nicht mehr")
        pruefe(E.archiv_umschluesseln() == 0, "zweiter Lauf: nichts mehr zu tun")
        E.ARCHIV_SCHLUESSEL = None
        pruefe(E.schluessel_fuer(pfad) == k1, "ohne Archivschluessel alles wie bisher")
    finally:
        E.BASIS, E.SCHLUESSEL, E.ARCHIV_SCHLUESSEL = alt
        shutil.rmtree(ordner, ignore_errors=True)


def test_faltung():
    print("\nZeilen falten (RFC 5545)")
    schlecht = 0
    for n in range(1, 300):
        for fuell in ("ü", "äöü", "xüx", "Straße", "😀"):
            text = "DESCRIPTION:" + (fuell * n)[:n]
            gefaltet = E.falte(text)
            if gefaltet.replace("\r\n ", "") != text:
                schlecht += 1
            if any(len(z.encode("utf-8")) > 75 for z in gefaltet.split("\r\n")):
                schlecht += 1
    pruefe(schlecht == 0, "Falten ist verlustfrei und haelt 75 Oktette ein",
           "(%d Faelle)" % schlecht)


def test_escape():
    print("\nSonderzeichen maskieren")
    pruefe(E.escape("a,b") == r"a\,b", "Komma maskiert")
    pruefe(E.escape("a;b") == r"a\;b", "Semikolon maskiert")
    pruefe(E.escape("a\nb") == r"a\nb", "Zeilenumbruch maskiert")
    pruefe(E.escape("a\\b") == r"a\\b", "Backslash maskiert")


def test_ics():
    print("\niCalendar bauen")
    cfg = E.lade("config.json")
    venues = E.lade("venues.json")
    jetzt = datetime.now(timezone.utc)
    spiele = E.parse_seite(beispielseite())
    personen, uebersicht = E.sammle_personen(spiele, cfg, venues, jetzt)
    pruefe(len(uebersicht) == len(spiele), "Gesamtuebersicht enthaelt jedes Spiel einmal")
    pruefe(len(personen) > 0, "Personen aus der Beispielseite gebildet")

    person = personen[0]
    for t in person["termine"]:
        t["sequence"] = 0
    ics = E.baue_ics(person["termine"], "Test", cfg, jetzt)

    entfaltet = [z for z in ics.replace("\r\n ", "").split("\r\n") if z]
    pruefe(entfaltet[0] == "BEGIN:VCALENDAR" and entfaltet[-1] == "END:VCALENDAR",
           "Rahmen stimmt")
    pruefe(sum(z.startswith("BEGIN:") for z in entfaltet)
           == sum(z.startswith("END:") for z in entfaltet),
           "BEGIN und END sind ausgeglichen")
    pruefe(all(len(z.encode("utf-8")) <= 75 for z in ics.split("\r\n")),
           "keine Zeile laenger als 75 Oktette")
    pruefe(ics.endswith("\r\n") and "\r\n" in ics, "Zeilenenden sind CRLF")
    pruefe(any(z.startswith("GEO:") for z in entfaltet), "Koordinaten enthalten")
    pruefe(any(z.startswith("X-APPLE-STRUCTURED-LOCATION") for z in entfaltet),
           "Apple-Ortsangabe enthalten")

    # Treffpunkt liegt vor dem Anstoss, Ende dahinter
    termin = person["termine"][0]
    pruefe(termin["anstoss"] - termin["treffpunkt"]
           == timedelta(minutes=cfg["vorlauf_minuten"]),
           "Treffpunkt liegt %d Minuten vor Anstoss" % cfg["vorlauf_minuten"])
    pruefe(termin["ende"] > termin["anstoss"], "Ende liegt hinter dem Anstoss")

    # Vergangene Termine bekommen keine Erinnerung
    alt = dict(termin)
    alt.update(vergangen=True, sequence=0)
    pruefe("BEGIN:VALARM" not in E.baue_ics([alt], "Test", cfg, jetzt),
           "vergangene Termine ohne Erinnerung")
    neu = dict(termin)
    neu.update(vergangen=False, sequence=0)
    pruefe("BEGIN:VALARM" in E.baue_ics([neu], "Test", cfg, jetzt),
           "kuenftige Termine mit Erinnerung")

    # Aenderungen werden markiert
    markiert = dict(neu)
    markiert["aenderung"] = "Zeit (vorher 18:00 Uhr)"
    text = E.baue_ics([markiert], "Test", cfg, jetzt)
    pruefe("⚠" in text and "Geändert" in text, "Aenderung wird markiert")

    # Ohne inhaltliche Aenderung muss die Datei Byte fuer Byte gleich bleiben,
    # sonst committet der Workflow alle 30 Minuten saemtliche Feeds.
    fest = dict(neu)
    fest["stempel"] = datetime(2026, 9, 1, 12, 0, tzinfo=timezone.utc)
    spaeter = jetzt + timedelta(hours=5)
    pruefe(E.baue_ics([fest], "Test", cfg, jetzt)
           == E.baue_ics([fest], "Test", cfg, spaeter),
           "gleicher Inhalt ergibt gleiche Datei, egal wann gebaut wird")
    pruefe("DTSTAMP:20260901T120000Z" in E.baue_ics([fest], "Test", cfg, jetzt),
           "DTSTAMP kommt vom letzten Wechsel, nicht vom Lauf")


# ------------------------------------------------------------------ Sonstiges


def test_rollen():
    print("\nRollen bestimmen")
    zwei = {"HSR": [], "(L)SR": ["A, B", "C, D"]}
    drei = {"HSR": ["H, H"], "(L)SR": ["A, B", "C, D"]}
    vier = {"HSR": ["H, H", "I, I"], "(L)SR": ["A, B", "C, D"]}
    pruefe([r for _, r in E.rollen_fuer(zwei)] == ["SR", "SR"],
           "Zwei-Mann-System: beide Schiedsrichter")
    pruefe([r for _, r in E.rollen_fuer(drei)] == ["HSR", "LSR", "LSR"],
           "Drei-Mann-System: Haupt- und Linienrichter")
    pruefe([r for _, r in E.rollen_fuer(vier)] == ["HSR", "HSR", "LSR", "LSR"],
           "Vier-Mann-System: zwei Haupt-, zwei Linienrichter")
    pruefe(all(r in E.ROLLEN for r in ("SR", "HSR", "LSR")), "alle Rollen haben Klartext")


def test_aliase():
    print("\nGleiche Personen zusammenfuehren")
    E.aliase_laden({"gleiche_personen": [["Mustermann, Filip", "Mustermann, Filipp"]]})
    try:
        pruefe(E.personen_schluessel("Mustermann, Filipp") == E.personen_schluessel("Mustermann, Filip"),
               "Filip und Filipp sind eine Person")
        pruefe(E.personen_schluessel("Mustermann, Filipp") == E.personen_schluessel("Filip Mustermann"),
               "auch in anderer Reihenfolge")
        pruefe(E.personen_schluessel("Hefflinger, Filipp") != E.personen_schluessel("Mustermann, Filip"),
               "andere Nachnamen bleiben getrennt")
        gewaehlt = E.waehle_schreibweise({"Mustermann, Filipp": 5, "Mustermann, Filip": 1},
                                         bevorzugt={"Mustermann, Filip"})
        pruefe(gewaehlt == "Mustermann, Filip",
               "die konfigurierte Schreibweise gewinnt, auch wenn sie seltener ist")
    finally:
        E.aliase_laden({})


def test_konflikte():
    print("\nKonflikte erkennen")
    from datetime import datetime, timedelta, timezone
    cfg = E.lade("config.json")
    t0 = datetime(2026, 9, 20, 18, 0, tzinfo=timezone.utc)
    dauer = timedelta(minutes=cfg["spieldauer_minuten"])
    vorlauf = timedelta(minutes=cfg["vorlauf_minuten"])

    def termin(anstoss, halle, paarung):
        return {"anstoss": anstoss, "treffpunkt": anstoss - vorlauf, "ende": anstoss + dauer,
                "halle_name": halle, "paarung": paarung}

    # Zwei Spiele hintereinander in derselben Halle: normal, kein Hinweis
    a, b = termin(t0, "Halle X", "A – B"), termin(t0 + timedelta(hours=2), "Halle X", "C – D")
    E.pruefe_konflikte([a, b], cfg)
    pruefe("hinweis" not in a and "hinweis" not in b, "gleiche Halle nacheinander: kein Hinweis")

    # Zwei Spiele in verschiedenen Hallen, das zweite beginnt zu frueh
    a, b = termin(t0, "Halle X", "A – B"), termin(t0 + timedelta(minutes=90), "Halle Y", "C – D")
    E.pruefe_konflikte([a, b], cfg)
    pruefe("hinweis" in a and "90 Min" in a["hinweis"], "andere Halle, zu knapp: Hinweis mit Minuten")

    # Verschiedene Hallen mit genug Abstand
    a, b = termin(t0, "Halle X", "A – B"), termin(t0 + timedelta(hours=5), "Halle Y", "C – D")
    E.pruefe_konflikte([a, b], cfg)
    pruefe("hinweis" not in a, "andere Halle, genug Zeit: kein Hinweis")

    # Gleichzeitig
    a, b = termin(t0, "Halle X", "A – B"), termin(t0, "Halle Y", "C – D")
    E.pruefe_konflikte([a, b], cfg)
    pruefe("Gleichzeitig" in a.get("hinweis", ""), "gleiche Anstosszeit: Hinweis")


def test_hash_migration():
    print("\nAenderungserkennung bei Umbenennung der Rollen")
    alt = E.inhalt_hash("(L)SR · U13 · A – B", "Halle", "2026-09-20T17:00:00+02:00", "")
    neu_ohne = E.inhalt_hash("SR · U13 · A – B", "Halle", "2026-09-20T17:00:00+02:00", "")
    pruefe(alt == neu_ohne, "alte Bezeichnung (L)SR und neue SR ergeben denselben Fingerabdruck")
    zeit = E.inhalt_hash("SR · U13 · A – B", "Halle", "2026-09-20T18:00:00+02:00", "SR")
    basis = E.inhalt_hash("SR · U13 · A – B", "Halle", "2026-09-20T17:00:00+02:00", "SR")
    pruefe(zeit != basis, "eine echte Zeitaenderung wird weiterhin erkannt")
    rolle = E.inhalt_hash("HSR · U13 · A – B", "Halle", "2026-09-20T17:00:00+02:00", "HSR")
    pruefe(rolle != basis, "ein echter Rollenwechsel SR -> HSR wird erkannt")


def test_saison():
    print("\nSaison bestimmen")
    faelle = [(datetime(2026, 9, 10), "2026/27"), (datetime(2026, 12, 31), "2026/27"),
              (datetime(2027, 1, 2), "2026/27"), (datetime(2027, 3, 30), "2026/27"),
              (datetime(2027, 7, 1), "2027/28")]
    for zeitpunkt, soll in faelle:
        ist = E.saison_von(zeitpunkt)
        pruefe(ist == soll, "%s -> %s" % (zeitpunkt.date(), soll), "(%s)" % ist)


def test_abgeben_aenderungen():
    """Fassung 372: ein Spiel abgeben (Gespann-Korrektur in der App) meldete
    dem Abgebenden "Spiel abgesetzt" und dem uebrigen Gespann "Spiel
    geaendert (Betreiber)"."""
    print("\nSpiel abgeben: was der Lauf daraus macht")
    import tempfile, json
    alt_basis = E.BASIS
    with tempfile.TemporaryDirectory() as tmp:
        E.BASIS = tmp
        os.makedirs(os.path.join(tmp, "docs"))
        try:
            tz = timezone.utc
            stand = datetime(2026, 12, 11, 22, 0, tzinfo=tz)
            anstoss = datetime(2026, 12, 12, 11, 30, tzinfo=tz)
            leer = {"halle": None, "beginn": None, "treffpunkt": None, "hinweis": None, "abgesagt": False}

            def termin(slug, rolle, gespann, korrektur):
                return {"uid": "k1|" + slug, "id": "k1", "titel": rolle + " · U15 LL · A – B", "ort": "Halle, Weg 1",
                        "treffpunkt": anstoss, "anstoss": anstoss, "rolle": rolle, "vergangen": False,
                        "gespann": gespann, "korrektur": korrektur, "halle_name": "Halle"}
            vorher = [{"slug": "ich", "name": "Ich", "termine": [termin("ich", "SR", [{"rolle": "SR", "name": "Kollege, Rest"}], None)]},
                      {"slug": "rest", "name": "Rest", "termine": [termin("rest", "SR", [{"rolle": "SR", "name": "Ich, Selbst"}], None)]}]
            state, _n, _g, _e = E.verarbeite_aenderungen(vorher, {}, stand, set())
            nachher = [{"slug": "rest", "name": "Rest", "termine": [termin("rest", "SR", [{"rolle": "SR", "name": "Neu, Kraft"}], dict(leer))]},
                       {"slug": "neu", "name": "Neu", "termine": [termin("neu", "SR", [{"rolle": "SR", "name": "Kollege, Rest"}], dict(leer))]}]
            E.verarbeite_aenderungen(nachher, state, stand, set(), {"k1": "ich"})
            push = E.lade("aenderungen.json", {}).get("personen", {})
            pruefe(not push.get("rest", {}).get("geaendert"), "uebriges Gespann: keine Aenderung vom Betreiber", push.get("rest"))
            pruefe(len(push.get("rest", {}).get("details", {}).get("gespann", [])) == 1, "uebriges Gespann: Wechsel im Gespann", push.get("rest"))
            e = (push.get("ich", {}).get("details", {}).get("entfallen") or [{}])[0]
            pruefe(e.get("weiter") and e.get("selbst"), "Abgebender: findet weiter statt, selbst abgegeben", e)
            pruefe(push.get("neu", {}).get("neu"), "Uebernehmender: neues Spiel", push.get("neu"))
            # Zweiter Lauf mit derselben Korrektur: nichts mehr zu melden
            state2, _n, _g, _e = E.verarbeite_aenderungen(nachher, state, stand, set(), {"k1": "ich"})
            E.verarbeite_aenderungen(nachher, state2, stand, set(), {"k1": "ich"})
            pruefe(not E.lade("aenderungen.json", {}).get("personen"), "zweiter Lauf: still", E.lade("aenderungen.json", {}))
            # Alter Stand mit leerer Korrektur im Gedaechtnis, jetzt ohne: auch still
            state3 = json.loads(json.dumps(state2))
            ohne = [{"slug": "rest", "name": "Rest", "termine": [termin("rest", "SR", [{"rolle": "SR", "name": "Neu, Kraft"}], None)]},
                    {"slug": "neu", "name": "Neu", "termine": [termin("neu", "SR", [{"rolle": "SR", "name": "Kollege, Rest"}], None)]}]
            E.verarbeite_aenderungen(ohne, state3, stand, set())
            pruefe(not E.lade("aenderungen.json", {}).get("personen"), "leere Korrektur und keine sind dasselbe", E.lade("aenderungen.json", {}))
            # Ohne Korrektur verschwunden (wirklich abgesetzt): bleibt "abgesetzt"
            E.verarbeite_aenderungen([], state2, stand, set())
            e2 = (E.lade("aenderungen.json", {}).get("personen", {}).get("rest", {}).get("details", {}).get("entfallen") or [{}])[0]
            pruefe(e2.get("text") and not e2.get("weiter"), "ganz verschwunden: weiter abgesetzt", e2)
            # Fassung 374: "Doch selbst pfeifen" - die Korrektur stammt wieder
            # vom Abgebenden. Er bekommt keinen Push, wer uebernommen hatte, schon.
            import push_senden as P
            zurueck = [{"slug": "ich", "name": "Ich", "termine": [termin("ich", "SR", [{"rolle": "SR", "name": "Kollege, Rest"}], dict(leer))]},
                       {"slug": "rest", "name": "Rest", "termine": [termin("rest", "SR", [{"rolle": "SR", "name": "Ich, Selbst"}], dict(leer))]}]
            E.verarbeite_aenderungen(zurueck, state2, stand, set(), {"k1": "ich"})
            push4 = E.lade("aenderungen.json", {}).get("personen", {})
            d4 = (push4.get("ich", {}).get("details", {}).get("neu") or [{}])[0]
            pruefe(d4.get("selbst"), "zurueckgeholt: als selbst markiert", push4.get("ich"))
            pruefe(P.aenderungs_nachricht("ich", push4.get("ich", {})) is None, "zurueckgeholt: kein Push an sich selbst", push4.get("ich"))
            n4 = P.aenderungs_nachricht("neu", push4.get("neu", {})) or {}
            pruefe(n4.get("titel") == "Nicht mehr eingeteilt", "wer uebernommen hatte: nicht mehr eingeteilt", n4)
        finally:
            E.BASIS = alt_basis


def test_aenderungstext():
    print("\nAenderung beschreiben")
    jetzt = {"treffpunkt": datetime(2026, 9, 10, 17, 0, tzinfo=timezone.utc),
             "ort": "Halle A, Weg 1", "titel": "HSR · Spiel"}
    vorher = {"treffpunkt": "2026-09-10T16:00:00+00:00",
              "ort": "Halle A, Weg 1", "titel": "HSR · Spiel"}
    pruefe("Zeit" in E.beschreibe_aenderung(vorher, jetzt), "Zeitaenderung erkannt")
    vorher2 = dict(vorher, treffpunkt="2026-09-10T17:00:00+00:00", ort="Halle B, Weg 2")
    pruefe("Halle" in E.beschreibe_aenderung(vorher2, jetzt), "Hallenwechsel erkannt")



def test_ausgaben():
    print("\nAusgelieferte Dateien")
    import glob, json
    wurzel = os.path.dirname(HIER)
    marker = ("<<<<<<< ", "=======", ">>>>>>> ")
    dateien = (glob.glob(os.path.join(wurzel, "docs", "*.json"))
               + glob.glob(os.path.join(wurzel, "docs", "feeds", "*.ics"))
               + [os.path.join(wurzel, n) for n in ("state.json", "historie.json")
                  if os.path.exists(os.path.join(wurzel, n))])
    kaputt = []
    for pfad in dateien:
        with open(pfad, encoding="utf-8", newline="") as f:
            inhalt = f.read()
        if any(zeile.startswith(marker) for zeile in inhalt.split(chr(10))):
            kaputt.append(os.path.relpath(pfad, wurzel) + " (Konfliktmarker)")
            continue
        if pfad.endswith(".json"):
            try:
                json.loads(inhalt)
            except ValueError as e:
                kaputt.append("%s (%s)" % (os.path.relpath(pfad, wurzel), e))
    pruefe(len(dateien) > 0, "Ausgaben vorhanden (%d Dateien)" % len(dateien))
    pruefe(not kaputt, "keine Konfliktmarker, alle JSON-Dateien gueltig",
           str(kaputt[:3]))

def test_saisonarchiv_kennung():
    """Fassung 316: ein verlegtes Spiel behaelt beim Einfrieren seine
    Kennung aus der Registratur - sonst stuende es im Archiv unter der
    neuen Zeit, und Abrechnung, Notizen und Mitfahrten hingen an nichts."""
    print("\nSaison-Archiv: Kennung verlegter Spiele")
    import tempfile
    alt_basis = E.BASIS
    with tempfile.TemporaryDirectory() as tmp:
        E.BASIS = tmp
        try:
            def neu():
                # Quelle "q1" wurde am 04.10. um 18:00 erstmals gesehen, dann auf 19:30 verlegt
                return {"q1": {"beginn": "2025-10-04T19:30:00+02:00", "begegnung": "U15: A - B", "liga": "U15", "paarung": "A – B",
                               "halle": "Halle X", "besetzung": {"HSR": [], "(L)SR": ["Muster, Max"]}}}
            alt_k = "2025-10-04T18:00:00+02:00|A – B"
            reg = {"bekannt": {"q1": alt_k}, "neu": [], "zusammen": {}, "fortsetzung": {}}
            personen = [{"schluessel": E.personen_schluessel("Muster, Max"), "slug": "muster-max"}]
            # Oktober: seit Fassung 339 bleibt die Vorsaison bis zur
            # Schonfrist in der Arbeitsdatei, spaetestens bis 1. Oktober
            stand = datetime(2026, 10, 19, 12, 0, tzinfo=timezone.utc)
            E.saisonarchiv_einfrieren(neu(), personen, stand, reg)
            zurueck = E.saisonarchiv_laden()
            pruefe(list(zurueck.keys()) == [alt_k], "Schluessel ist die alte Kennung", str(list(zurueck.keys())))
            e = list(zurueck.values())[0]
            pruefe(e["beginn"] == "2025-10-04T19:30:00+02:00", "Anstoss ist die neue Zeit", e["beginn"])
            pruefe(e["kennung"] == alt_k, "Kennung kommt mit zurueck", e["kennung"])
            E.saisonarchiv_einfrieren(neu(), personen, stand, reg)
            pruefe(len(E.saisonarchiv_laden()) == 1, "zweiter Lauf: weiter eine Zeile")
            reg2 = dict(reg, zusammen={alt_k: "ziel"})
            E.saisonarchiv_einfrieren(neu(), personen, stand, reg2)
            pruefe(list(E.saisonarchiv_laden().keys()) == ["ziel"], "Zusammenfuehrung gilt im Archiv, alte Zeile verschwindet", str(list(E.saisonarchiv_laden().keys())))
        finally:
            E.BASIS = alt_basis


def test_saisonarchiv():
    """Abgeschlossene Saisons wandern in docs/archiv/<saison>.json und
    kommen fuer die Statistik unveraendert zurueck."""
    print("\nSaison-Archiv")
    import tempfile
    alt_basis = E.BASIS
    with tempfile.TemporaryDirectory() as tmp:
        E.BASIS = tmp
        try:
            historie = {
                "a": {"beginn": "2025-10-04T18:00:00+02:00", "begegnung": "U15: A - B", "liga": "U15", "paarung": "A – B",
                      "halle": "Halle X", "besetzung": {"HSR": [], "(L)SR": ["Muster, Max", "Beispiel, Bea"]}},
                "b": {"beginn": "2026-09-10T18:00:00+02:00", "begegnung": "U17: C - D", "liga": "U17", "paarung": "C – D",
                      "halle": "Halle Y", "besetzung": {"HSR": ["Muster, Max"], "(L)SR": ["Beispiel, Bea", "Dritte, Dora"]}},
            }
            personen = [{"schluessel": E.personen_schluessel("Muster, Max"), "slug": "muster-max"}]
            stand = datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc)
            index = E.saisonarchiv_einfrieren(historie, personen, stand)
            pruefe(list(historie.keys()) == ["b"], "laufende Saison bleibt in historie.json", str(list(historie.keys())))
            pruefe(index and index[0]["saison"] == "2025/26" and index[0]["spiele"] == 1, "Index nennt die eingefrorene Saison", str(index))
            zurueck = E.saisonarchiv_laden()
            e = zurueck.get("2025-10-04T18:00:00+02:00|A – B")
            pruefe(e is not None and e["besetzung"]["(L)SR"] == ["Muster, Max", "Beispiel, Bea"], "eingefrorene Saison kommt vollstaendig zurueck", str(e))
            # Zweiter Lauf: nichts geht verloren, nichts doppelt
            E.saisonarchiv_einfrieren(historie, personen, stand)
            pruefe(len(E.saisonarchiv_laden()) == 1, "zweiter Lauf aendert nichts")
            pruefe(e.get("kennung") == "2025-10-04T18:00:00+02:00|A – B", "ohne Registratur: Kennung wie bisher", e.get("kennung"))
            stats, _ = E.statistik_aus_historie(dict(E.saisonarchiv_laden(), **historie), stand)
            st = stats[E.personen_schluessel("Muster, Max")]
            pruefe(st["gesamt"] == 2 and st["saison"] == 1 and len(st["spiele_saison"]) == 1, "Statistik zaehlt alle Saisons, Liste nur die laufende", str((st["gesamt"], st["saison"], len(st["spiele_saison"]))))
            # Wochentage zaehlen ueber alle Saisons, sonst saehe man nach
            # einem Jahr nichts
            tage = [st["wochentage"].get(i, 0) for i in range(7)]
            pruefe(sum(tage) == 2, "Wochentage zaehlen jedes Spiel", str(tage))
        finally:
            E.BASIS = alt_basis


def test_ehemalige():
    """Wer gerade kein Spiel hat, faellt trotzdem nicht aus der Liste -
    sonst waere er in der App weg und sein Kalender-Abo gleich mit."""
    print("\nKollegen ohne aktuelles Spiel")
    E = esrw_ical_modul()
    personen = [{"slug": "muster-max", "name": "Muster, Max",
                 "schluessel": E.personen_schluessel("Muster, Max"),
                 "varianten": ["Muster, Max"], "termine": [{}]}]
    stats = {
        E.personen_schluessel("Muster, Max"): {"schreibweisen": {"Muster, Max": 3}},
        E.personen_schluessel("Alt, Anna"): {"schreibweisen": {"Alt, Anna": 2, "Alt, A.": 1}},
    }
    dazu = E.ergaenze_ehemalige(personen, stats)
    slugs = [x["slug"] for x in personen]
    pruefe(dazu == 1, "genau ein Kollege kommt dazu", str(dazu))
    pruefe(slugs == ["alt-anna", "muster-max"], "alphabetisch einsortiert", str(slugs))
    anna = [x for x in personen if x["slug"] == "alt-anna"][0]
    pruefe(anna["termine"] == [] and anna["ehemals"] is True, "ohne Termine und als ehemalig gekennzeichnet")
    pruefe(anna["name"] == "Alt, Anna", "haeufigste Schreibweise gewinnt", anna["name"])
    # Zweiter Lauf traegt nichts doppelt ein
    pruefe(E.ergaenze_ehemalige(personen, stats) == 0, "zweiter Lauf aendert nichts")
    # Der Kalender bleibt bestehen, nur eben leer - sonst reisst das Abo ab
    cfg = {"erinnerung_minuten": 60, "kalender_refresh": "PT1H"}
    ics = E.baue_ics([], "Einteilungen - Alt, Anna", cfg,
                     datetime(2026, 9, 27, 18, 0, tzinfo=timezone.utc))
    pruefe(ics.startswith("BEGIN:VCALENDAR") and "VEVENT" not in ics,
           "leerer Kalender bleibt ein gueltiger Kalender")


def test_gespannwechsel():
    """Wechselt ein Kollege, steht das als vorher/nachher im Protokoll -
    aber nur, wenn das Gedaechtnis das alte Gespann schon kannte."""
    print("\nGespannwechsel")
    jetzt = {"treffpunkt": datetime(2026, 9, 10, 17, 0, tzinfo=timezone.utc),
             "anstoss": datetime(2026, 9, 10, 18, 0, tzinfo=timezone.utc),
             "ort": "Halle A, Weg 1", "titel": "HSR \u00b7 Spiel",
             "gespann": [{"name": "Neu, Nina", "slug": "neu-nina", "rolle": "SR"}]}
    basis = {"treffpunkt": "2026-09-10T17:00:00+00:00", "beginn": "2026-09-10T18:00:00+00:00",
             "ort": "Halle A, Weg 1", "titel": "HSR \u00b7 Spiel"}
    ohne = dict(basis)
    pruefe(E.gespann_wechsel(ohne, jetzt) == ("", ""), "ohne Gedaechtnis kein Wechsel")
    alt = dict(basis, gespann="SR:Alt, Anton")
    raus, rein = E.gespann_wechsel(alt, jetzt)
    pruefe(raus == "Alt, Anton (SR)" and rein == "Neu, Nina (SR)", "Wechsel mit vorher/nachher", str((raus, rein)))
    gleich = dict(basis, gespann=E.gespann_kurz(jetzt))
    pruefe(E.gespann_wechsel(gleich, jetzt) == ("", ""), "gleiches Gespann meldet nichts")
    dazu = dict(basis, gespann="")
    pruefe(E.gespann_wechsel(dazu, jetzt) == ("", "Neu, Nina (SR)"), "Kollege kommt dazu")
    felder = E.aenderungs_details(alt, jetzt)
    pruefe(any(f["feld"] == "Gespann" and f["vorher"] == "Alt, Anton (SR)" for f in felder),
           "Gespann steht in den Details", str(felder))
    pruefe("Gespann" in E.beschreibe_aenderung(alt, jetzt), "Kurztext nennt das Gespann")


def test_korrektur_uid():
    """Eine Korrektur verschiebt Anstoss und Halle - Kennung und UID bleiben,
    damit im Kalender kein zweiter Termin entsteht."""
    print("\nKorrektur: Kennung bleibt")
    cfg = {"vorlauf_minuten": 60, "spieldauer_minuten": 150, "quelle": "http://x", "ausgabe_verzeichnis": "docs"}
    venues = E.lade("venues.json")
    start = datetime(2026, 11, 7, 18, 30, tzinfo=timezone(timedelta(hours=1)))
    spiel = {"start": start, "begegnung": "U15 FS: EHC Essen Ruhr - Herner EV",
             "besetzung": {"HSR": [], "(L)SR": ["Muster, Max"]}}
    jetzt = datetime(2026, 11, 1, tzinfo=timezone.utc)
    ohne, u1 = E.sammle_personen([dict(spiel)], cfg, venues, jetzt)
    app_id = u1[0]["id"]
    korr = {app_id: {"beginn": "2026-11-07T20:00:00+01:00", "halle": "Eissporthalle Dinslaken"}}
    mit, u2 = E.sammle_personen([dict(spiel)], cfg, venues, jetzt, korrekturen=korr)
    pruefe(u1[0]["kennung"] == u2[0]["kennung"], "Kennung bleibt trotz Korrektur gleich")
    pruefe(u2[0]["id"] == app_id, "App-Kennung bleibt gleich")
    pruefe(u2[0]["anstoss"].hour == 20 and u2[0]["halle_name"] == "Eissporthalle Dinslaken", "Korrektur greift",
           str((u2[0]["anstoss"], u2[0]["halle_name"])))
    t1 = ohne[0]["termine"][0]
    t2 = mit[0]["termine"][0]
    pruefe(t1["kennung"] == t2["kennung"], "Termin-Kennung (Basis der UID) bleibt gleich")


def test_besetzung_korrektur():
    """Aendert der Betreiber das Gespann, gewinnt das gegen esrw.de -
    sonst waere die Korrektur beim naechsten Lauf wieder weg."""
    print("\nGespann vom Betreiber")
    E = esrw_ical_modul()
    venues = json.load(open(os.path.join(os.path.dirname(HIER), "venues.json"), encoding="utf-8"))
    beginn = datetime(2026, 10, 4, 18, 0, tzinfo=timezone.utc)
    spiel = {"start": beginn, "begegnung": "U15 LL: EHC Essen Ruhr - Herforder EV",
             "besetzung": {"HSR": [], "(L)SR": ["Alt, Anton", "Alt, Berta"]}}
    halle, heim, gast, _ = E.finde_halle(spiel["begegnung"], venues)
    paarung = "%s – %s" % (heim, gast) if gast else heim
    kennung = beginn.isoformat() + "|" + paarung
    korr = {kennung: {"besetzung": [{"name": "Neu, Nina", "rolle": "SR"}, {"name": "Neu, Nils", "rolle": "SR"}]}}
    n = E.besetzung_korrigieren([spiel], korr, venues)
    pruefe(n == 1, "ein Spiel umbesetzt", str(n))
    pruefe(E.rollen_fuer(spiel["besetzung"]) == [("Neu, Nina", "SR"), ("Neu, Nils", "SR")],
           "das neue Gespann steht drin", str(spiel["besetzung"]))
    # Ohne Korrektur bleibt alles, wie es von esrw.de kommt
    spiel2 = {"start": beginn, "begegnung": spiel["begegnung"], "besetzung": {"HSR": [], "(L)SR": ["Alt, Anton"]}}
    pruefe(E.besetzung_korrigieren([spiel2], {}, venues) == 0, "ohne Korrektur aendert sich nichts")
    # Rueckwirkend: das Archiv weiss nichts von esrw.de, also muss die
    # Korrektur auch dort greifen - sonst steht das Spiel bei dem, der
    # gar nicht mehr eingeteilt ist, weiter in Abrechnung und Statistik.
    historie = {"x": {"beginn": beginn.isoformat(), "paarung": paarung,
                      "besetzung": {"HSR": [], "(L)SR": ["Alt, Anton", "Alt, Berta"]}}}
    n2 = E.historie_umbesetzen(historie, korr)
    pruefe(n2 == 1, "ein Archiveintrag umbesetzt", str(n2))
    pruefe(historie["x"]["besetzung"]["(L)SR"] == ["Neu, Nina", "Neu, Nils"],
           "das Archiv kennt das neue Gespann", str(historie["x"]["besetzung"]))
    pruefe(E.historie_umbesetzen(historie, korr) == 0, "zweiter Lauf aendert nichts mehr")
    # Drei Offizielle: HSR bleibt HSR
    korr3 = {kennung: {"besetzung": [{"name": "Chef, Carla", "rolle": "HSR"},
                                     {"name": "Linie, Lea", "rolle": "LSR"},
                                     {"name": "Linie, Leo", "rolle": "LSR"}]}}
    spiel3 = {"start": beginn, "begegnung": spiel["begegnung"], "besetzung": {"HSR": [], "(L)SR": []}}
    E.besetzung_korrigieren([spiel3], korr3, venues)
    pruefe(E.rollen_fuer(spiel3["besetzung"])[0] == ("Chef, Carla", "HSR"), "HSR bleibt HSR", str(E.rollen_fuer(spiel3["besetzung"])))
    # Fassung 374: meldet esrw.de dasselbe Gespann, ist die Korrektur erledigt
    gleich = {kennung: {"kennung": kennung, "besetzung": [{"name": "Alt, Anton", "rolle": "SR", "statt": {"slug": "x"}},
                                                          {"name": "Alt, Berta", "rolle": "SR"}]}}
    spiel4 = {"start": beginn, "begegnung": spiel["begegnung"], "besetzung": {"(L)SR": ["Alt, Anton", "Alt, Berta"]}}
    erl = []
    E.besetzung_korrigieren([spiel4], gleich, venues, None, erl)
    pruefe(erl == [kennung], "gleiches Gespann wie esrw.de: Korrektur erledigt", str(erl))
    erl2 = []
    E.besetzung_korrigieren([dict(spiel4, besetzung={"HSR": [], "(L)SR": ["Alt, Anton", "Ganz, Anders"]})], gleich, venues, None, erl2)
    pruefe(erl2 == [], "anderes Gespann auf esrw.de: Korrektur bleibt", str(erl2))
    erl3 = []
    mit_halle = {kennung: dict(gleich[kennung], halle="Andere Halle")}
    E.besetzung_korrigieren([dict(spiel4)], mit_halle, venues, None, erl3)
    pruefe(erl3 == [], "Korrektur mit Halle: bleibt, auch bei gleichem Gespann", str(erl3))


def test_versionsnummer():
    """Seit Version 1.01 traegt die App eine Versionsnummer statt der
    Fassung. app.js?v= in index.html und VERSION in sw.js sind dieselbe
    Zahl - zaehlt nur eine hoch, behaelt der Service Worker alte Dateien
    oder die Anzeige unter Mehr luegt."""
    print("\nVersionsnummer")
    wurzel = os.path.dirname(HIER)
    with open(os.path.join(wurzel, "docs", "index.html"), encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(wurzel, "docs", "sw.js"), encoding="utf-8") as f:
        worker = f.read()
    with open(os.path.join(wurzel, "docs", "app.js"), encoding="utf-8") as f:
        code = f.read()
    seite = re.search(r'app\.js\?v=([0-9.]+)"', html)
    sw = re.search(r'const VERSION = "v([0-9.]+)"', worker)
    pruefe(bool(seite) and re.match(r"^\d+\.\d{2}$", seite.group(1)) is not None,
           "app.js?v= traegt eine Versionsnummer wie 1.01", seite.group(1) if seite else "fehlt")
    pruefe(bool(seite and sw) and seite.group(1) == sw.group(1),
           "index.html und sw.js nennen dieselbe Version",
           "%s / %s" % (seite.group(1) if seite else "?", sw.group(1) if sw else "?"))
    # Die Anzeige liest die Zahl aus dem Script-Tag: ohne Punkt im Muster
    # stuende unter Mehr "Version 1".
    pruefe("v=(\\d+(?:\\.\\d+)*)" in code, "APP_VERSION liest die Nummer mit Punkt")
    # Seit 1.10: jede Freigabe steht unter Mehr -> Was ist neu, die neueste vorn
    erste = re.search(r'var VERSIONEN = \[\s*\{ version: "([^"]+)"', code)
    pruefe(bool(erste and seite) and erste.group(1) == seite.group(1),
           "Was ist neu beginnt mit der laufenden Version",
           "%s / %s" % (erste.group(1) if erste else "?", seite.group(1) if seite else "?"))


def test_csp():
    """Die Seite erlaubt nur Skripte aus Dateien (Content-Security-Policy).
    Ein Skript direkt in index.html wird vom Browser stillschweigend
    verworfen - das faellt sonst erst auf, wenn etwas nicht funktioniert.
    Ebenso muss jede Skriptdatei im Offline-Vorrat stehen."""
    print("\nSeite und Sicherheitsregel")
    wurzel = os.path.dirname(HIER)
    seite = os.path.join(wurzel, "docs", "index.html")
    sw = os.path.join(wurzel, "docs", "sw.js")
    if not (os.path.exists(seite) and os.path.exists(sw)):
        pruefe(False, "index.html und sw.js vorhanden")
        return
    with open(seite, encoding="utf-8") as f:
        html = f.read()
    with open(sw, encoding="utf-8") as f:
        worker = f.read()
    regel = re.search(r'Content-Security-Policy"[^>]*content="([^"]+)"', html)
    pruefe(regel is not None, "Sicherheitsregel steht in der Seite")
    erlaubt_inline = bool(regel) and "unsafe-inline" in (regel.group(1).split("script-src")[1].split(";")[0] if "script-src" in regel.group(1) else "")
    inline = [m for m in re.findall(r"<script([^>]*)>", html) if "src=" not in m]
    pruefe(erlaubt_inline or not inline, "kein Skript in der Seite selbst", str(inline))
    dateien = re.findall(r'<script[^>]*src="([^"?]+)', html)
    pruefe(bool(dateien), "Skripte kommen aus Dateien", str(dateien))
    for d in dateien:
        name = d.lstrip("./")
        pruefe(os.path.exists(os.path.join(wurzel, "docs", name)), "%s liegt in docs/" % name)
        # Seit Fassung 363 holt seiteAblegen() die Skripte der Seite, die
        # uebrigen Dateien stehen mit "./" in GRUNDGERUEST
        ablegen = worker.split("function seiteAblegen")[1].split("self.addEventListener")[0]
        pruefe('"./%s"' % name in worker or '"%s"' % name in ablegen, "%s steht im Offline-Vorrat" % name)


def test_rechnungsvorlage():
    """Die Vorlage fuer die Gebuehrenabrechnung muss zur App passen:
    klassische xref-Tabelle (sonst kann der Browser nichts anhaengen) und
    die Feldnamen, die docs/rechnung.js ausfuellt."""
    print("\nVorlage Gebuehrenabrechnung")
    wurzel = os.path.dirname(HIER)
    pdf = os.path.join(wurzel, "docs", "abrechnung", "blanko.pdf")
    plan = os.path.join(wurzel, "docs", "abrechnung", "vorlage.json")
    if not (os.path.exists(pdf) and os.path.exists(plan)):
        pruefe(False, "Vorlage vorhanden", "(docs/abrechnung fehlt)")
        return
    with open(plan, encoding="utf-8") as f:
        p = json.load(f)
    with open(pdf, "rb") as f:
        roh = f.read()
    pruefe(roh.startswith(b"%PDF"), "blanko.pdf ist ein PDF")
    pruefe(b"\nxref" in roh, "klassische xref-Tabelle (der Browser haengt an)")
    pruefe(b"/AcroForm" not in roh, "keine Formularfelder mehr drin")
    pruefe(p.get("startxref") and roh[p["startxref"]:p["startxref"] + 4] == b"xref",
           "startxref zeigt auf die Tabelle", str(p.get("startxref")))
    gebraucht = ["undefined", "Rechnungssteller Schiedsrichter", "Rechnungsempf\u00e4nger Verein",
                 "Stra\u00dfe und Nr", "Stra\u00dfe und Nr_2", "PLZ und Ort", "PLZ und Ort 1",
                 "PLZ und Ort 2", "Steuernummer", "1", "2", "3", "4", "undefined_2",
                 "undefined_3", "undefined_4", "Spielort", "Dropdown3",
                 "\u20ac", "\u20ac_2", "\u20ac_3", "\u20ac_4", "Kleinunternehmer nach  19 UStG"]
    fehlt = [f for f in gebraucht if f not in (p.get("felder") or {})]
    pruefe(not fehlt, "alle Felder, die die App ausfuellt, sind bekannt", str(fehlt))
    pruefe(p.get("seite") and p.get("root") and p.get("maxObj"), "Objektnummern notiert")


def test_anzeigenamen():
    """v59: Der Betreiber aendert den angezeigten Namen - mehr nicht.

    Gewuenscht war: "Namen von Kollegen sollen in der App aenderbar
    sein (Admin), aber weiterhin von der esrw webseite unter dem alten
    Namen geholt werden." Die letzten drei Pruefungen sind der Kern:
    Slug, Schluessel und Schreibweisen bleiben, wie sie waren - sonst
    findet der naechste Lauf die Person auf esrw.de nicht wieder, und
    jeder Link auf ihr Profil bricht mit.
    """
    alt = "Mueller, Hans-Peter"
    personen = [
        {"slug": "mueller-hans", "name": alt,
         "schluessel": E.personen_schluessel(alt),
         "varianten": [alt, "Müller, Hans-Peter"],
         "termine": [{"gespann": [{"name": "Schmidt, Anna", "slug": "schmidt-anna", "rolle": "2. SR"}]}]},
        {"slug": "schmidt-anna", "name": "Schmidt, Anna",
         "schluessel": E.personen_schluessel("Schmidt, Anna"),
         "varianten": ["Schmidt, Anna"], "termine": []},
    ]
    uebersicht = [{"besetzung": [{"name": alt, "slug": "mueller-hans", "rolle": "SR"}]}]

    n = E.namen_ersetzen(personen, uebersicht, {"mueller-hans": "Müller, Hans"})
    pruefe(n == 1, "ein Anzeigename geaendert", repr(n))

    hans = [p for p in personen if p["slug"] == "mueller-hans"][0]
    anna = [p for p in personen if p["slug"] == "schmidt-anna"][0]
    pruefe(hans["name"] == "Müller, Hans", "die Personenliste zeigt den neuen Namen", repr(hans["name"]))
    pruefe(uebersicht[0]["besetzung"][0]["name"] == "Müller, Hans",
           "die Gesamtuebersicht auch", repr(uebersicht[0]["besetzung"][0]["name"]))
    pruefe(anna["name"] == "Schmidt, Anna", "andere Namen bleiben unberuehrt", repr(anna["name"]))

    pruefe(hans["slug"] == "mueller-hans", "der Slug aendert sich nie", repr(hans["slug"]))
    pruefe(hans["schluessel"] == E.personen_schluessel(alt),
           "der Schluessel bleibt der alte Name", repr(hans["schluessel"]))
    pruefe(hans["varianten"] == [alt, "Müller, Hans-Peter"],
           "die Schreibweisen von esrw.de bleiben stehen", repr(hans["varianten"]))

    # Im Gespann des Kollegen steht er ebenfalls - sonst hiesse dieselbe
    # Person im Spielplan anders als im Gespann darunter.
    personen2 = [{"slug": "a", "name": "A", "schluessel": "a", "varianten": [],
                  "termine": [{"gespann": [{"name": "Alt", "slug": "b", "rolle": "SR"}]}]}]
    E.namen_ersetzen(personen2, [], {"b": "Neu"})
    g = personen2[0]["termine"][0]["gespann"][0]["name"]
    pruefe(g == "Neu", "das Gespann traegt den neuen Namen des Kollegen", repr(g))

    pruefe(E.namen_ersetzen(personen, uebersicht, {}) == 0, "ohne Alias passiert nichts")


def test_tresor():
    """Verschluesselt geschrieben, verschluesselt gelesen - und ohne
    Schluessel bleibt es Klartext. Geprueft an einer Wegwerfdatei unter
    docs/archiv, weil dort dieselbe Regel gilt wie fuer daten.json."""
    print("\nTresor")
    import base64, importlib
    try:
        import tresor
    except ImportError:
        pruefe(False, "tresor.py vorhanden")
        return
    try:
        tresor.verschluesseln(b"x", b"0" * 32)
    except ImportError:
        print("  --   Paket 'cryptography' fehlt, Test uebersprungen")
        return
    wurzel = os.path.dirname(HIER)
    probe = os.path.join(wurzel, "docs", "archiv", "0000-00.json")
    os.makedirs(os.path.dirname(probe), exist_ok=True)      # im Repository gibt es den Ordner nicht
    alt = os.environ.get("DATEN_SCHLUESSEL")
    try:
        os.environ["DATEN_SCHLUESSEL"] = base64.b64encode(b"T" * 32).decode()
        importlib.reload(esrw_ical_modul())
        E2 = esrw_ical_modul()
        inhalt = {"saison": "0000/00", "spiele": [["2000-01-01T00:00:00+01:00", "L", "A - B", "H", []]]}
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)
        pruefe(os.path.exists(probe + ".bin"), "verschluesselte Datei entsteht")
        pruefe(not os.path.exists(probe), "Klartext bleibt nicht liegen")
        roh = open(probe + ".bin", "rb").read()
        pruefe(roh.startswith(b"ESRW2"), "Kennung stimmt (gepackt)")
        pruefe(b"A - B" not in roh, "die Paarung steht nicht lesbar drin")
        zurueck = E2.lade(os.path.join("docs", "archiv", "0000-00.json"), None)
        pruefe(zurueck == inhalt, "gelesen wie geschrieben")

        # Gleicher Inhalt darf die Datei nicht anfassen - sonst committet der
        # Workflow viermal die Stunde Dateien, in denen nichts neu ist.
        vorher = open(probe + ".bin", "rb").read()
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)
        pruefe(open(probe + ".bin", "rb").read() == vorher,
               "gleicher Inhalt wird nicht neu verschluesselt")
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), dict(inhalt, saison="0000/01"))
        pruefe(open(probe + ".bin", "rb").read() != vorher, "neuer Inhalt wird geschrieben")
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)

        # Fassung 311: gepackt vor dem Verschluesseln. Eine alte,
        # ungepackte Datei bleibt lesbar und wird beim naechsten
        # Schreiben ersetzt, auch wenn sich der Inhalt nicht aendert.
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        k = base64.b64decode(os.environ["DATEN_SCHLUESSEL"])
        n = os.urandom(12)
        text = json.dumps(inhalt, ensure_ascii=False).encode("utf-8")
        open(probe + ".bin", "wb").write(b"ESRW1" + n + AESGCM(k).encrypt(n, text, None))
        pruefe(E2.lade(os.path.join("docs", "archiv", "0000-00.json"), None) == inhalt,
               "alte ESRW1-Datei bleibt lesbar")
        pruefe(tresor.ist_alt(probe), "ist_alt erkennt ESRW1")
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)
        pruefe(open(probe + ".bin", "rb").read().startswith(b"ESRW2"),
               "eine alte Datei wird gepackt neu geschrieben")
        pruefe(not tresor.ist_alt(probe), "danach nicht mehr alt")
        pruefe(not tresor.ist_alt(os.path.join(wurzel, "docs", "gibtesnicht.json")), "ohne Datei nicht alt")
        gross = [{"liga": "U17 Oberliga", "paarung": "EV A - EV B", "halle": "Halle %d" % i} for i in range(3000)]
        roh_gross = json.dumps(gross).encode("utf-8")
        pruefe(len(tresor.verschluesseln(roh_gross, k)) < len(roh_gross) / 8,
               "gepackt ist die Datei deutlich kleiner", len(tresor.verschluesseln(roh_gross, k)))
        m1 = tresor.datei_marke(probe)
        pruefe(m1 and len(m1) == 12, "datei_marke liefert einen kurzen Abdruck", m1)
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)
        pruefe(tresor.datei_marke(probe) == m1, "gleicher Inhalt, gleiche Marke")
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), dict(inhalt, saison="0000/02"))
        pruefe(tresor.datei_marke(probe) != m1, "neuer Inhalt, neue Marke")
        pruefe(tresor.datei_marke(os.path.join(wurzel, "docs", "gibtesnicht.json")) is None,
               "ohne Datei keine Marke")
        E2.schreibe(os.path.join("docs", "archiv", "0000-00.json"), inhalt)

        # Ohne Schluessel, aber mit vorhandener .bin: abbrechen. Sonst liest
        # der Lauf nichts, haelt sich fuer den ersten und schreibt alles im
        # Klartext daneben - der Workflow committet das dann.
        try:
            tresor.json_lesen(probe, None)
            pruefe(False, "ohne Schluessel bricht das Lesen ab")
        except SystemExit:
            pruefe(True, "ohne Schluessel bricht das Lesen ab")
        try:
            tresor.json_schreiben(probe, {"x": 1}, None)
            pruefe(False, "ohne Schluessel entsteht kein Klartext")
        except SystemExit:
            pruefe(True, "ohne Schluessel entsteht kein Klartext")
        pruefe(os.path.exists(probe + ".bin"), "die verschluesselte Fassung bleibt liegen")
        pruefe(not os.path.exists(probe), "kein Klartext daneben")
    finally:
        for p in (probe, probe + ".bin"):
            if os.path.exists(p):
                os.remove(p)
        if alt is None:
            os.environ.pop("DATEN_SCHLUESSEL", None)
        else:
            os.environ["DATEN_SCHLUESSEL"] = alt
        importlib.reload(esrw_ical_modul())


def test_funktionstexte():
    """Was der Betreiber abschalten kann, darf nirgends fest im Text
    stehen - sonst verspricht die App eine Tauschboerse, die es gar
    nicht gibt. Die Aufzaehlungen laufen ueber funktionsText()."""
    print("\nTexte folgen den Schaltern")
    wurzel = os.path.dirname(HIER)
    with open(os.path.join(wurzel, "docs", "app.js"), encoding="utf-8") as f:
        quelle = f.read()
    pruefe("function funktionsText(" in quelle, "es gibt einen Helfer fuer solche Aufzaehlungen")

    # Stellen, die frueher gelogen haben. Sie duerfen nicht zurueckkommen.
    frueher = [
        '"Details, Route, Tausch ',
        '"Tipp f\u00fcr Route, Tausch, Notiz"',
        "Braucht Netz: Push, Wetter, Tausch, Karte",
        "Danach siehst du Einteilungen, Kollegen und Tausch",
        '"Route, Gespann, Checkliste und Notizen"',
    ]
    for f2 in frueher:
        pruefe(f2 not in quelle, "fest verdrahtet ist weg: %s" % f2[:46])

    # Die Anleitung entsteht beim Oeffnen, damit Schritte wegfallen koennen
    pruefe("function tourBauen(" in quelle, "die Anleitung wird gebaut, nicht fest hingeschrieben")
    pruefe("return roh.filter(" in quelle, "Schritte zu abgeschalteten Funktionen fallen raus")
    for nr in ("1 \u00b7 Deinen", "2 \u00b7 Kalender", "3 \u00b7 Als App"):
        pruefe(nr not in quelle, "keine feste Nummer im Titel (%s)" % nr)


def test_vereinsnamen():
    """Ein Trennstrich am Ende machte aus einem Verein zwei."""
    print("\nVereinsnamen")
    E = esrw_ical_modul()
    pruefe(E.verein_sauber("Herner EV 1b -") == "Herner EV 1b", "Strich hinten faellt weg",
           E.verein_sauber("Herner EV 1b -"))
    pruefe(E.verein_sauber("– EV Duisburg") == "EV Duisburg", "auch vorne")
    pruefe(E.verein_sauber("EHC Essen-West") == "EHC Essen-West", "Bindestrich im Namen bleibt",
           E.verein_sauber("EHC Essen-West"))
    pruefe(E.paarung_aus("Herner EV", "Iserlohner EC 1b") == "Herner EV – Iserlohner EC 1b",
           "normale Paarung unveraendert")
    pruefe(E.paarung_aus("SpG EHC Gelsenkirchen", "Herner EV 1b -") == "SpG EHC Gelsenkirchen – Herner EV 1b",
           "und die kaputte wird sauber", E.paarung_aus("SpG EHC Gelsenkirchen", "Herner EV 1b -"))
    pruefe(E.paarung_aus("Turnier Herford", "-") == "Turnier Herford",
           "ein Strich allein ist kein Gast", E.paarung_aus("Turnier Herford", "-"))


def test_seitenumbau():
    """Wird eine Spalte auf esrw.de umbenannt, fallen die Zeilen still durch
    und der Lauf veroeffentlicht den Rest als die Wahrheit: halbe Daten,
    falsche "Abgesetzt"-Meldungen und am Ende ein Archiv ohne Gespanne.
    Lieber ein roter Lauf - der naechste holt es in 15 Minuten nach."""
    print("\nSeitenumbau faellt auf")
    E = esrw_ical_modul()
    roh = beispielseite()
    spiele = E.parse_seite(roh)
    pruefe(len(spiele) == 7, "die Beispielseite wird ganz gelesen", len(spiele))
    pruefe(all(any(s["besetzung"].values()) for s in spiele), "und zwar mit Gespann")

    # Spalte umbenannt: keine Zeile kommt mehr durch
    try:
        E.parse_seite(roh.replace('data-title="Begegnung"', 'data-title="Partie"'))
        pruefe(False, "umbenannte Spalte bricht den Lauf ab")
    except SystemExit:
        pruefe(True, "umbenannte Spalte bricht den Lauf ab")

    # Nur die Gespann-Spalten umbenannt: die Spiele kommen durch, aber leer.
    # Das faengt erst ergaenze_historie - bevor das Archiv Schaden nimmt.
    leer = E.parse_seite(roh.replace('data-title="HSR"', 'data-title="Hauptschiri"')
                            .replace('data-title="(L)SR"', 'data-title="Linie"'))
    pruefe(len(leer) == 7 and not any(any(s["besetzung"].values()) for s in leer),
           "Gespann-Spalte umbenannt: Spiele ohne Besetzung")
    venues = {"hallen": {}, "orte": {}, "vereine": {}}
    stand = spiele[0]["start"]
    historie = {}
    E.ergaenze_historie(historie, spiele, venues, stand)
    pruefe(len(historie) == 7, "erst stehen sie mit Gespann im Archiv", len(historie))
    try:
        E.ergaenze_historie(historie, leer, venues, stand)
        pruefe(False, "Gespannverlust bricht den Lauf ab")
    except SystemExit:
        pruefe(True, "Gespannverlust bricht den Lauf ab")
    pruefe(all(any((e.get("besetzung") or {}).values()) for e in historie.values()),
           "und das Archiv behaelt seine Gespanne")


def test_kalenderwuensche():
    """Jeder stellt seinen Kalender selbst ein. Die Wuensche liegen im
    Konto und kommen als JSON-Text an - die App kennt nur Zeichenketten."""
    print("\nKalenderwuensche")
    E = esrw_ical_modul()
    t = {"paarung": "Herforder EV – Krefelder EV", "rolle": "(L)SR", "liga": "U13 RLB",
         "halle_name": "Eishalle Herford", "korrektur": None,
         "gespann_roh": [("Menzel, Tim", "SR", "menzel-tim"), ("Hofer, Lena", "SR", "hofer-lena")]}

    pruefe(E.ics_titel(t, E.KALENDER_STANDARD) == "▦ U13 RLB: Herforder EV – Krefelder EV",
           "Voreinstellung: Rolle als Binde und Liga, kein Gespann", E.ics_titel(t, E.KALENDER_STANDARD))
    pruefe(E.ics_titel(dict(t, rolle="HSR"), E.KALENDER_STANDARD).startswith("🟥 U13 RLB: "),
           "Hauptschiedsrichter: rote Binde")
    als_text = dict(E.KALENDER_STANDARD, binde=False)
    pruefe(E.ics_titel(t, als_text) == "(L)SR · U13 RLB: Herforder EV – Krefelder EV",
           "Binde aus: die Rolle als Text wie bisher", E.ics_titel(t, als_text))
    pruefe(E.ics_titel(dict(t, rolle="Beobachter"), E.KALENDER_STANDARD).startswith("Beobachter · "),
           "unbekannte Rolle bleibt Text")
    mit = dict(E.KALENDER_STANDARD, gespann=True)
    pruefe(E.ics_titel(t, mit).endswith("· mit Menzel, Hofer"), "mit Gespann stehen die Nachnamen hinten")
    ohne = dict(E.KALENDER_STANDARD, rolle=False, liga=False, halle=True)
    pruefe(E.ics_titel(t, ohne) == "Herforder EV – Krefelder EV · Eishalle Herford",
           "ohne Rolle und Liga, dafuer die Halle", E.ics_titel(t, ohne))
    abgesagt = dict(t, korrektur={"abgesagt": True})
    pruefe(E.ics_titel(abgesagt, E.KALENDER_STANDARD).startswith("ABGESAGT · "),
           "eine Absage steht immer vorne")

    pruefe("Stunde" in E.alarm_text("-PT1H"), "bekannte Vorlaufzeit hat einen Text")
    pruefe(E.alarm_text("-PT7M") != "", "unbekannte Vorlaufzeit bleibt nicht stumm")

    # Die Vorlaufzeit landet unveraendert als TRIGGER: im Feed. Sie kommt
    # aus dem Konto - wer hier Zeilen einschmuggeln darf, schreibt sich
    # eigene Kalendereintraege.
    for gut in ("-PT1H", "-PT90M", "-P1D", "-P1DT2H", "PT0S", "-P2W"):
        pruefe(E.ALARM_DAUER.fullmatch(gut) is not None, "Dauer bleibt erlaubt: %s" % gut)
    for schlecht in ("-P\r\nATTACH:http://x/y", "-P;X-BOESE=1", "-P", "P",
                     "-PT1H ", "morgen", "-PT1Humpf", "<script>"):
        pruefe(E.ALARM_DAUER.fullmatch(schlecht) is None,
               "faellt raus: %s" % schlecht.replace("\r", "\\r").replace("\n", "\\n"))
    # Wer zum Anpfiff beginnt, ist dann laengst da - "an der Halle" waere falsch
    anpf = {"beginn": "anstoss"}
    pruefe("an der Halle" not in E.alarm_text("-PT1H", anpf), "zum Anpfiff nicht 'an der Halle'",
           E.alarm_text("-PT1H", anpf))
    pruefe(E.alarm_text("-PT1H", anpf) == "Noch eine Stunde bis zum Bully", "und der Fall stimmt",
           E.alarm_text("-PT1H", anpf))
    pruefe(E.alarm_text("-PT30M") == "In einer halben Stunde an der Halle", "Dativ beim Treffpunkt",
           E.alarm_text("-PT30M"))

    # Der Weg aus dem Konto: localStorage kennt nur Zeichenketten, also
    # kommt ein JSON-Text an - frueher fiel der durchs Raster.
    import json as _json
    for roh in (_json.dumps({"gespann": True, "alarme": ["-PT2H"]}),
                {"gespann": True, "alarme": ["-PT2H"]}):
        art = "Text" if isinstance(roh, str) else "Objekt"
        if isinstance(roh, str):
            roh = _json.loads(roh)
        w = dict(E.KALENDER_STANDARD)
        for k, v in roh.items():
            if k in w:
                w[k] = v
        pruefe(w["gespann"] is True and w["alarme"] == ["-PT2H"],
               "Wuensche kommen als %s an" % art)


def test_obmann_rechte():
    """Rechte gehoeren zum Konto. Wichtig ist beides: dass sie wirken -
    und dass die Handvoll Dinge, die wirklich dem Betreiber gehoeren,
    nicht mit vergeben werden koennen."""
    print("\nRechte je Konto")
    wurzel = os.path.dirname(HIER)
    with open(os.path.join(wurzel, "supabase", "schema.sql"), encoding="utf-8") as f:
        schema = f.read()
    mg = ""
    for name in ("mitglieder.js", "admin.js"):
        with open(os.path.join(wurzel, "docs", name), encoding="utf-8") as f:
            mg += f.read()
    with open(os.path.join(wurzel, "docs", "app.js"), encoding="utf-8") as f:
        app = f.read()

    pruefe("add column if not exists rechte text[]" in schema, "die Spalte rechte steht im Schema")
    pruefe("function public.darf_recht(recht text)" in schema, "es gibt den Helfer darf_recht()")
    pruefe("function public.obmann_darf(recht text)" in schema, "der alte Name aus v39 leitet weiter")

    # Der Trigger ist die eigentliche Sperre: Rechte setzt nur der Betreiber,
    # und an einer fremden Zeile bewegt sich sonst nur die Freischaltung.
    schutz = schema[schema.rindex("create or replace function public.profil_schutz()"):]
    schutz = schutz[:schutz.index("$$;")]
    pruefe("new.rechte := old.rechte;" in schutz, "der Trigger haelt die Rechte fest")
    pruefe("new.rechte := '{}';" in schutz, "ein neues Konto startet ohne Rechte")
    pruefe("auth.uid() <> new.id" in schutz and "new := old;" in schutz,
           "an einer fremden Zeile wird alles zurueckgesetzt")
    pruefe("darf_recht('freischalten')" in schutz, "nur die Freischaltung darf sich dort bewegen")

    for recht in ("korrekturen", "spiele", "ankuendigungen", "stammdaten", "freischalten", "funktionen"):
        pruefe(("darf_recht('%s')" % recht) in schema or ("obmann_darf('%s')" % recht) in schema,
               "es gibt Regeln zum Recht %s" % recht)

    # Was der Betreiber nicht abgeben kann
    for tab in ("push_lauf", "sicherung_lauf", "tresor"):
        stelle = schema.index("create table if not exists public.%s" % tab)
        teil = schema[stelle:stelle + 2500]
        pruefe("darf_recht" not in teil and "obmann_darf" not in teil, "%s bleibt beim Betreiber" % tab)
    pruefe("new.admin := old.admin;" in schutz, "Adminrechte vergibt weiterhin nur der Betreiber")

    # Die App fragt nach dem Recht
    pruefe("function darf(recht)" in mg, "die App kennt darf()")
    pruefe('if (!session || !darf("korrekturen"))' in mg, "Korrekturen pruefen das Recht")
    pruefe('if (!session || !darf("spiele"))' in mg, "manuelle Spiele pruefen das Recht")
    pruefe('darf("archiv")' in mg, "das ganze Archiv haengt am Recht archiv")
    pruefe("darfKorrigieren" in app, "die Spielseite fragt, ob korrigiert werden darf")
    pruefe("obmann_rechte" not in mg, "in der App heisst es nicht mehr obmann_rechte")

    # Testmodus
    pruefe("function testRolle()" in mg, "es gibt den Testmodus")
    pruefe("function istAdminAn() { return !!(profil && profil.admin && adminModus() && !testAn()); }" in mg,
           "im Testmodus zaehlt das Adminrecht nicht")
    pruefe("function testBalken()" in app, "waehrend des Tests steht oben ein Balken")

    # Uebersicht
    pruefe("function uebersichtRendern(" in mg, "es gibt eine Uebersicht der eigenen Freigaben")


def test_zurueckspielen():
    """Der Weg zurueck muss im Ernstfall funktionieren - und vorher nichts
    anfassen. Geprueft wird beides: der Probelauf schreibt nicht, und der
    Ernstfall schickt genau die Zeilen aus der Sicherung."""
    print("\nSicherung zurueckspielen")
    import base64, datetime, shutil, tempfile
    try:
        import sicherung, tresor
    except ImportError:
        pruefe(False, "sicherung.py vorhanden")
        return
    try:
        tresor.verschluesseln(b"x", b"0" * 32)
    except ImportError:
        print("  --   Paket 'cryptography' fehlt, Test uebersprungen")
        return

    alt_key = os.environ.get("DATEN_SCHLUESSEL")
    alt_url = os.environ.get("SUPABASE_URL")
    alt_dienst = os.environ.get("SUPABASE_SERVICE_KEY")
    alt_ordner, alt_alarm = sicherung.ORDNER, sicherung.ALARM
    alt_hole, alt_upsert = sicherung.hole, sicherung._upsert
    ordner = tempfile.mkdtemp()
    try:
        os.environ["DATEN_SCHLUESSEL"] = base64.b64encode(b"Z" * 32).decode()
        os.environ["SUPABASE_URL"] = "https://beispiel.test"
        os.environ["SUPABASE_SERVICE_KEY"] = "probe"
        sicherung.ORDNER = ordner
        sicherung.ALARM = os.path.join(ordner, "alarm.txt")
        k = tresor.schluessel()

        inhalt = {"stand": "2026-01-01T00:00:00+00:00",
                  "tabellen": {"profile": [{"id": "a", "slug": "muster-max"}],
                               "einsaetze": [{"id": 1}, {"id": 2}]},
                  "fehler": {}}
        pfad = os.path.join(ordner, "2026-01-01.json")
        tresor.json_schreiben(pfad, inhalt, k, separators=(",", ":"))

        geschrieben = []
        sicherung.hole = lambda url, d, t: []                      # Datenbank ist leer
        sicherung._upsert = lambda url, d, t, z, schritt=500: (geschrieben.append((t, len(z))) or len(z))

        pruefe(sicherung.zurueck(pfad + ".bin", False, []) == 0, "Probelauf laeuft durch")
        pruefe(geschrieben == [], "Probelauf schreibt nichts")

        pruefe(sicherung.zurueck(pfad + ".bin", True, []) == 0, "Ernstfall laeuft durch")
        pruefe(sorted(geschrieben) == [("einsaetze", 2), ("profile", 1)],
               "genau die Zeilen aus der Sicherung", str(sorted(geschrieben)))

        geschrieben[:] = []
        sicherung.zurueck(pfad + ".bin", True, ["profile"])
        pruefe(geschrieben == [("profile", 1)], "einzelne Tabelle laesst den Rest in Ruhe", str(geschrieben))

        # Eine Tabelle, die es in der Sicherung nicht gibt, darf nicht
        # stillschweigend nichts tun
        try:
            sicherung.zurueck(pfad + ".bin", True, ["gibtsnicht"])
            pruefe(False, "unbekannte Tabelle bricht ab")
        except SystemExit:
            pruefe(True, "unbekannte Tabelle bricht ab")

        # Schluesselwechsel bemerken
        pruefe(sicherung.schluessel_passt(k)[0], "eigener Schluessel passt")
        fremd = base64.b64decode(base64.b64encode(b"Y" * 32))
        passt, wer = sicherung.schluessel_passt(fremd)
        pruefe(not passt and wer == "2026-01-01.json.bin", "fremder Schluessel faellt auf", str((passt, wer)))

        # Alarm, wenn lange nichts mehr kam
        sicherung.alarm_pruefen(datetime.date(2026, 1, 1), "Probe")
        pruefe(not os.path.exists(sicherung.ALARM), "frische Sicherung loest keinen Alarm aus")
        sicherung.alarm_pruefen(datetime.date(2026, 1, 9), "Probe")
        pruefe(os.path.exists(sicherung.ALARM), "acht Tage Stillstand loesen Alarm aus")
        with open(sicherung.ALARM, encoding="utf-8") as f:
            text = f.read()
        pruefe(text.splitlines()[0].startswith("Sicherung haengt"), "Alarm hat eine Titelzeile", text[:60])
    finally:
        sicherung.ORDNER, sicherung.ALARM = alt_ordner, alt_alarm
        sicherung.hole, sicherung._upsert = alt_hole, alt_upsert
        for name, wert in (("DATEN_SCHLUESSEL", alt_key), ("SUPABASE_URL", alt_url),
                           ("SUPABASE_SERVICE_KEY", alt_dienst)):
            if wert is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = wert
        shutil.rmtree(ordner, ignore_errors=True)


def test_erinnerungszeit():
    """Wann die Spieltag-Erinnerung raus darf. Falsch gerechnet hiesse:
    sie kommt mitten in der Nacht oder erst nach dem Spiel."""
    print("\nErinnerungszeit")
    import datetime
    try:
        import push_senden as P
    except ImportError as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    treff = datetime.datetime(2026, 9, 12, 12, 30, tzinfo=P.BERLIN)
    pruefe(P.vorlauf_zeit({}, treff).hour == 7, "ohne Einstellung bleibt es bei 07:00")
    pruefe(P.vorlauf_zeit({}, treff).date() == treff.date(), "und zwar am Spieltag")
    drei = P.vorlauf_zeit({"einstellungen": {"pushvorlauf": "3"}}, treff)
    pruefe(drei == treff - datetime.timedelta(hours=3), "3 Stunden vor dem Treffpunkt")
    abend = P.vorlauf_zeit({"einstellungen": {"pushvorlauf": "abend"}}, treff)
    pruefe(abend.date() == treff.date() - datetime.timedelta(days=1) and abend.hour == 18,
           "Abend davor ist der Vortag um 18 Uhr")
    for kaputt in ("0", "99", "", "morgen", None):
        pruefe(P.vorlauf_zeit({"einstellungen": {"pushvorlauf": kaputt}}, treff).hour == 7,
               "unsinnige Angabe %r faellt auf 07:00 zurueck" % (kaputt,))
    pruefe(P.verkehr_puffer({"einstellungen": {"verkehr": "20"}}) == 20, "Verkehrspuffer wird uebernommen")
    pruefe(P.verkehr_puffer({"einstellungen": {"verkehr": "999"}}) == 0, "unsinniger Puffer zaehlt nicht")
    pruefe(P.verkehr_puffer({}) == 0, "ohne Einstellung kein Puffer")
    # Fassung 289: bis 100 % und feste Minuten - wie pufferRechnen() in app.js
    pruefe(P.verkehr_puffer({"einstellungen": {"verkehr": "75"}}) == 75, "Puffer ueber 60 % gilt jetzt")
    pruefe(P.verkehr_reserve({"einstellungen": {"verkehrmin": "15"}}) == 15, "Reserve wird uebernommen")
    pruefe(P.verkehr_reserve({"einstellungen": {"verkehrmin": "500"}}) == 0, "unsinnige Reserve zaehlt nicht")
    pruefe(P.mit_puffer(40, 20, 10) == 58, "40 Min. + 20 % + 10 Min. = 58 wie in der App")
    pruefe(P.puffer_text(20, 10) == "inkl. 20 % + 10 Min. Puffer", "Puffertext wie in der App")
    pruefe(P.puffer_text(0, 0) == "Stau nicht eingerechnet", "ohne Puffer wie in der App")


def test_sicherung():
    """Die Sicherung muss jede Tabelle des Schemas erfassen und sich
    hinterher wieder lesen lassen - sonst waere sie im Ernstfall wertlos."""
    print("\nSicherung")
    import base64, json, tempfile
    try:
        import sicherung, tresor
    except ImportError:
        pruefe(False, "sicherung.py vorhanden")
        return
    namen = sicherung.tabellen()
    pruefe(len(namen) > 25, "alle Tabellen aus dem Schema gelesen (%d)" % len(namen))
    for muss in ("profile", "einsaetze", "spielnotizen", "kontakte", "rechnungen"):
        pruefe(muss in namen, "%s ist dabei" % muss)
    pruefe("tresor" in namen, "auch die Tresor-Tabelle - ohne sie kaeme niemand mehr an die Daten")
    try:
        tresor.verschluesseln(b"x", b"0" * 32)
    except ImportError:
        print("  --   Paket 'cryptography' fehlt, Rueckweg uebersprungen")
        return
    alt = os.environ.get("DATEN_SCHLUESSEL")
    ordner = tempfile.mkdtemp()
    try:
        os.environ["DATEN_SCHLUESSEL"] = base64.b64encode(b"S" * 32).decode()
        k = tresor.schluessel()
        inhalt = {"stand": "2026-01-01T00:00:00+00:00", "tabellen": {"profile": [{"slug": "aeoeuess"}]}, "fehler": {}}
        ziel = os.path.join(ordner, "2026-01-01.json")
        tresor.json_schreiben(ziel, inhalt, k, separators=(",", ":"))
        with open(ziel + ".bin", "rb") as f:
            roh = f.read()
        pruefe(b"aeoeuess" not in roh, "die Sicherung liegt nicht im Klartext")
        zurueck = json.loads(tresor.entschluesseln(roh, k).decode("utf-8"))
        pruefe(zurueck == inhalt, "gelesen wie geschrieben")
        # 1.50: Spielberichte je Saison
        import datetime as dt
        pruefe([sicherung.saison_von(x) for x in ("2026-07-01T00:00:00+00:00", "2027-06-30T10:00:00+00:00", "2099-09-01T00:00:00+00:00")]
               == ["2026-27", "2026-27", "2099-00"], "Saisondatei nach dem Spieltag")
        voll = [{"id": "b", "beginn": "2026-10-01T18:00:00+00:00", "tore_heim": 1, "bericht": {"x": 1}, "bericht_am": "2026-10-02"},
                {"id": "a", "beginn": "2027-10-01T18:00:00+00:00", "tore_heim": 2, "bericht": {"x": 2}, "bericht_am": "2027-10-02"},
                {"id": "c", "beginn": "2027-10-01T18:00:00+00:00", "tore_heim": 3, "bericht": None, "bericht_am": "2027-10-02"}]
        schlank, je = sicherung.berichte_teilen(voll)
        pruefe(sorted(je) == ["2026-27", "2027-28"] and not any("bericht" in z or "bericht_am" in z for z in schlank) and len(schlank) == 3,
               "taeglich nur Spiel und Endstand, Berichte je Saison")
        so = os.path.join(ordner, "saisons")
        di, mo = dt.date(2027, 10, 5), dt.date(2027, 10, 11)
        pruefe(sicherung.saisons_sichern(je, di, k, so) == ["2026-27", "2027-28"], "was fehlt, wird sofort geschrieben")
        pruefe(sicherung.saisons_sichern(je, mo, k, so) == [], "unveraendert wird nicht neu geschrieben")
        mehr = dict(je, **{"2027-28": [{"id": "d", "beginn": "2027-10-02T18:00:00+00:00", "bericht": {"x": 4}}]})
        pruefe(sicherung.saisons_sichern(mehr, di, k, so) == [] and sicherung.saisons_sichern(mehr, mo, k, so) == ["2027-28"], "Neues kommt montags dazu")
        ids = [z["id"] for z in tresor.json_lesen(os.path.join(so, "2027-28.json"), k, None)["tabellen"]["spiel_berichte"]]
        pruefe(ids == ["a", "d"], "was in der Datenbank fehlt, bleibt in der Saisondatei", ids)
        ganz = sicherung.berichte_zusammen(schlank, [z for l in je.values() for z in l])
        pruefe(len(ganz) == 3 and [z for z in ganz if z["id"] == "b"][0] == voll[0] and "bericht_am" not in [z for z in ganz if z["id"] == "c"][0],
               "zusammen wieder vollstaendig, ein leerer Bericht gilt als nie geholt")
        pruefe(sicherung._ordnung({"saison": 1, "liga": 1, "team": 1, "quelle": 1}) == "&order=saison,quelle,liga,team", "Tabellen blaettern mit eindeutiger Reihenfolge")
    finally:
        if alt is None:
            os.environ.pop("DATEN_SCHLUESSEL", None)
        else:
            os.environ["DATEN_SCHLUESSEL"] = alt
        import shutil
        shutil.rmtree(ordner, ignore_errors=True)


def esrw_ical_modul():
    return sys.modules["esrw_ical"]


def test_dunkles_thema():
    """Das dunkle Thema steht zweimal in der Seite: einmal fuer den
    Schalter in den Einstellungen (:root[data-theme="dark"]) und einmal
    fuer die Systemeinstellung (@media prefers-color-scheme). CSS kann
    das ohne Bauschritt nicht teilen - also muss ein Test dafuer sorgen,
    dass die beiden nicht auseinanderlaufen. Sonst sieht die App je
    nachdem, wie man ins Dunkle kam, unterschiedlich aus.

    light-dark() waere der elegante Weg, kommt aber erst mit Safari 17.5;
    aeltere iPhones bekaemen dann gar kein dunkles Thema mehr."""
    print("\nDunkles Thema")
    wurzel = os.path.dirname(HIER)
    seite = os.path.join(wurzel, "docs", "index.html")
    if not os.path.exists(seite):
        pruefe(False, "index.html vorhanden")
        return
    with open(seite, encoding="utf-8") as f:
        html = f.read()

    def block(start):
        i = html.find(start)
        if i < 0:
            return None
        return dict(re.findall(r"(--[a-z0-9-]+)\s*:\s*([^;]+);", html[i:html.index("}", i)]))

    schalter = block(':root[data-theme="dark"] {')
    system = block(':root:not([data-theme="light"]) {')
    pruefe(bool(schalter), "Schalter-Block gefunden")
    pruefe(bool(system), "Block fuer die Systemeinstellung gefunden")
    if not (schalter and system):
        return
    pruefe(len(schalter) >= 15, "der Block setzt die Farben (%d Variablen)" % len(schalter))
    fehlt = sorted(set(schalter) - set(system))
    zuviel = sorted(set(system) - set(schalter))
    anders = sorted(k for k in set(schalter) & set(system)
                    if schalter[k].strip() != system[k].strip())
    pruefe(not fehlt, "jede Variable des Schalters steht auch im Systemblock", str(fehlt))
    pruefe(not zuviel, "und umgekehrt", str(zuviel))
    pruefe(not anders, "beide Bloecke setzen dieselben Werte",
           str([(k, schalter[k], system[k]) for k in anders]))

    # Dasselbe fuer die drei waehlbaren Akzentfarben
    for farbe in ("gruen", "rot", "orange"):
        s2 = block(':root[data-theme="dark"][data-akzent="%s"] {' % farbe)
        m2 = block(':root:not([data-theme="light"])[data-akzent="%s"] {' % farbe)
        pruefe(bool(s2) and s2 == m2, "Akzent %s stimmt in beiden Bloecken ueberein" % farbe,
               str((s2, m2)))


def test_kennungen():
    """Die Spielkennung haelt still, auch wenn wir die Zerlegung aendern.

    "paarung" ist unsere Auslegung des Begegnungstexts (finde_halle,
    verein_sauber), nicht die Rohangabe. Ohne Registratur bekommt ein
    Spiel nach einer Aenderung daran eine neue Kennung - und Einsaetze,
    Rechnungen, Notizen und Korrekturen zeigen ins Leere. So ist der
    Reststrich-Vorfall entstanden.
    """
    print("\nKennungen halten still")
    E = esrw_ical_modul()
    beginn = "2026-09-16T19:30:00+02:00"
    begegnung = "U15 RLA: Iserlohner EC - Krefelder EV"
    alt = beginn + "|Iserlohner EC – Krefelder EV"
    neu = beginn + "|Iserlohner EC – Krefelder EV –"       # mit Reststrich, wie vor dem Fix

    # Ohne Registratur bleibt alles wie vorher - der Parameter ist optional,
    # ein Lauf ohne Tabelle rechnet weiter.
    pruefe(E.kennung_fuer(None, beginn, begegnung, alt) == alt,
           "ohne Registratur gilt der Vorschlag")

    # Leere Registratur: der erste Vorschlag wird festgehalten ...
    reg = {"bekannt": {}, "neu": []}
    pruefe(E.kennung_fuer(reg, beginn, begegnung, alt) == alt,
           "erste Sichtung haelt den Vorschlag fest")
    pruefe(len(reg["neu"]) == 1 and reg["neu"][0]["kennung"] == alt,
           "und merkt ihn zum Schreiben vor", str(reg["neu"]))
    # ... und gilt danach, auch wenn die Paarung heute anders aussieht.
    pruefe(E.kennung_fuer(reg, beginn, begegnung, neu) == alt,
           "loest die Paarung sich anders auf, bleibt die alte Kennung")
    pruefe(len(reg["neu"]) == 1, "nichts doppelt vorgemerkt", str(len(reg["neu"])))

    # Doppelansetzung: dieselbe Begegnung, derselbe Tag, zwei Anstosszeiten.
    # Am 03.10.2026 stand "U17 I: Duesseldorfer EG - ESC Dresden" zweimal
    # auf der Seite. Tagesgenau zu schluesseln wuerde daraus ein Spiel
    # machen - und aus zwei Abrechnungen eine.
    reg2 = {"bekannt": {}, "neu": []}
    b1, b2 = "2026-10-03T11:00:00+02:00", "2026-10-03T16:30:00+02:00"
    doppelt = "U17 I: Duesseldorfer EG - ESC Dresden"
    k1 = E.kennung_fuer(reg2, b1, doppelt, b1 + "|x")
    k2 = E.kennung_fuer(reg2, b2, doppelt, b2 + "|x")
    pruefe(k1 != k2, "Doppelansetzung behaelt zwei Kennungen", "%s / %s" % (k1, k2))

    # Die Registratur aus der fortgeschriebenen Historie fuellen: deren
    # "paarung" ist die vom letzten Lauf. Genau deshalb wechselt beim
    # ersten Lauf keine Kennung.
    historie = {
        "a": {"beginn": beginn, "begegnung": begegnung, "paarung": "Iserlohner EC – Krefelder EV"},
        # Eingefrorene Saisons bleiben aussen vor: ihre "begegnung" ist nur
        # aus liga und paarung nachgebaut, ein Eintrag daraus waere falsch.
        "b": {"beginn": "2025-01-05T18:00:00+01:00", "begegnung": "U15: A – B",
              "paarung": "A – B", "eingefroren": True},
        # Ohne Begegnung laesst sich kein Schluessel bilden.
        "c": {"beginn": "2026-02-02T18:00:00+01:00", "paarung": "C – D"},
    }
    echt = E.tabelle_laden
    E.tabelle_laden = lambda cfg, pfad: []          # der Test laeuft ohne Netz
    try:
        reg3 = E.kennungen_laden({"ausgabe_verzeichnis": "docs"}, historie)
    finally:
        E.tabelle_laden = echt
    pruefe(len(reg3["bekannt"]) == 1, "nur der lebende Eintrag kommt in die Registratur",
           str(sorted(reg3["bekannt"].values())))
    pruefe(E.kennung_fuer(reg3, beginn, begegnung, neu) == alt,
           "aus der Historie uebernommen heisst: die Kennung von damals gilt")

    # Und die Gespann-Korrektur des Betreibers findet ihr Spiel wieder,
    # obwohl die Paarung heute anders aussieht als bei ihrer Eintragung.
    from datetime import datetime as _dt
    venues = json.load(open(os.path.join(os.path.dirname(HIER), "venues.json"), encoding="utf-8"))
    spiel = {"start": _dt.fromisoformat(beginn), "begegnung": begegnung,
             "besetzung": {"HSR": [], "(L)SR": ["Alt, Anton"]}}
    gestern = spiel["start"].isoformat() + "|Ganz Anderer Name"
    reg4 = {"bekannt": {E.spiel_id(beginn, begegnung): gestern}, "neu": []}
    korr = {gestern: {"besetzung": [{"name": "Neu, Nina", "rolle": "SR"}]}}
    pruefe(E.besetzung_korrigieren([spiel], korr, venues) == 0,
           "ohne Registratur greift die alte Korrektur nicht (das war der Fehler)")
    spiel["besetzung"] = {"HSR": [], "(L)SR": ["Alt, Anton"]}
    pruefe(E.besetzung_korrigieren([spiel], korr, venues, reg4) == 1,
           "mit Registratur greift sie wieder")


def test_netzstand():
    """Der Offline-Balken haengt an beiden Quellen.

    navigator.onLine meldet nur, ob eine Netzwerkschnittstelle aktiv
    ist. Gemessen mit abgeschaltetem Server bei aktivem WLAN: es sagte
    "online", waehrend die App vollstaendig aus dem Zwischenspeicher
    lief - 49 Spielkarten, kein Hinweis, oben "Stand vor 4 Std.".

    Wissen kann es nur der Service Worker, denn er faellt auf den
    Zwischenspeicher zurueck. Hier steht, dass er es meldet und dass
    das Fenster zuhoert.
    """
    print("\nNetzzustand aus beiden Quellen")
    wurzel = os.path.dirname(HIER)
    sw = os.path.join(wurzel, "docs", "sw.js")
    js = os.path.join(wurzel, "docs", "app.js")
    if not (os.path.exists(sw) and os.path.exists(js)):
        pruefe(False, "sw.js und app.js sind da")
        return

    with open(sw, encoding="utf-8") as f:
        worker = f.read()
    with open(js, encoding="utf-8") as f:
        code = f.read()

    pruefe("netzMelden(true)" in worker,
           "der Service Worker meldet, wenn der Server antwortet")
    pruefe("netzMelden(false)" in worker,
           "und wenn er auf den Zwischenspeicher zurueckfaellt")
    pruefe('postMessage({ art: "netz"' in worker,
           "die Meldung geht an die offenen Fenster")

    pruefe('ev.data.art !== "netz"' in code,
           "das Fenster hoert auf die Meldung")
    # Die Anzeige darf nicht wieder allein an navigator.onLine haengen.
    # Seit Fassung 310 ist es die Stand-Pille statt eines Balkens.
    pruefe('s.className = "stand alt offline"' in code and "if (!netzDa()) {" in code,
           "die Offline-Pille fragt netzDa(), nicht navigator.onLine")
    pruefe('if (!netzDa()) { toast(el("offline-text")' in code,
           "und der Tipp darauf auch")
    pruefe("return navigator.onLine && netzErreichbar" in code,
           "netzDa() fuehrt beide Quellen zusammen")


def test_push_nachrichten():
    """Was eine Push-Nachricht sagt.

    Sie geht an alle Kollegen und laesst sich nicht zurueckholen.
    Geprueft war an push_senden.py bisher nur vorlauf_zeit().
    """
    print("\nPush: Text der Aenderungsmeldung")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return

    leer = P.aenderungs_nachricht("ich", {})
    pruefe(leer is None, "ohne Aenderung keine Nachricht")

    nur_neu = P.aenderungs_nachricht("ich", {"neu": ["Sa. 25.10. 17:00 A - B"]})
    pruefe(nur_neu is not None, "ein neues Spiel ergibt eine Nachricht")
    if nur_neu:
        pruefe(nur_neu["titel"] == "Neues Spiel für dich", "eine Aenderung: der Titel sagt, was los ist", nur_neu["titel"])
        pruefe(nur_neu["text"].startswith("Sa. 25.10."), "der Text nennt das Spiel", nur_neu["text"][:40])
        pruefe(nur_neu["url"] == "./#ich", "ohne Kennung fuehrt die Adresse zur Person", nur_neu["url"])

    # Fassung 348: eine Verlegung sagt "Spiel verlegt" und oeffnet das Spiel
    verlegt = P.aenderungs_nachricht("ich", {"geaendert": ["x"], "details": {"geaendert": [
        {"kennung": "2026-12-12T17:00|A – B", "text": "Sa 12.12. 18:30 Uhr – HSR · LL · A – B",
         "felder": [{"feld": "Anstoß", "vorher": "17:00 Uhr", "nachher": "18:30 Uhr"}]}]}})
    pruefe(verlegt["titel"] == "Spiel verlegt", "Anstoss geaendert: verlegt", verlegt["titel"])
    pruefe("Bully 17:00 → 18:30 Uhr" in verlegt["text"], "Vorher und Nachher im Text, altes Feld heisst jetzt Bully", verlegt["text"])
    pruefe("Anstoß" not in verlegt["text"], "kein Anstoss im Push", verlegt["text"])
    pruefe(verlegt["url"].startswith("./#spiel/2026-12-12T17%3A00"), "Tipp oeffnet das Spiel", verlegt["url"])
    halle = P.aenderungs_nachricht("ich", {"geaendert": ["x"], "details": {"geaendert": [
        {"text": "t", "korrektur": True, "felder": [{"feld": "Halle", "vorher": "Alt", "nachher": "Neu"}]}]}})
    pruefe(halle["titel"] == "Andere Halle (Betreiber)", "Halle vom Betreiber", halle["titel"])
    weg = P.aenderungs_nachricht("ich", {"entfallen": ["Sa 12.12. A – B"]})
    pruefe(weg["titel"] == "Spiel abgesetzt" and weg["url"] == "./#aenderungen", "Absetzung fuehrt zur Aenderungsseite", weg)
    # Fassung 372: abgegeben ist nicht abgesetzt, und wer selbst abgibt, bekommt nichts
    raus = P.aenderungs_nachricht("ich", {"entfallen": ["x"], "details": {"entfallen": [
        {"text": "Sa 12.12. A – B", "weiter": True}]}})
    pruefe(raus["titel"] == "Nicht mehr eingeteilt" and "findet statt" in raus["text"], "Spiel findet ohne mich statt: nicht abgesetzt", raus)
    selbst = P.aenderungs_nachricht("ich", {"entfallen": ["x"], "details": {"entfallen": [
        {"text": "Sa 12.12. A – B", "weiter": True, "selbst": True}]}})
    pruefe(selbst is None, "selbst abgegeben: kein Push", selbst)

    gemischt = P.aenderungs_nachricht("ich", {
        "neu": ["eins", "zwei"],
        "geaendert": ["drei"],
        "entfallen": ["vier"],
    })
    pruefe("2 neu" in gemischt["titel"] and "1 geändert" in gemischt["titel"]
           and "1 abgesetzt" in gemischt["titel"],
           "der Titel zaehlt jede Art einzeln", gemischt["titel"])
    for stueck in ("Neu: eins", "Neu: zwei", "Geändert: drei", "Abgesetzt: vier"):
        pruefe(stueck in gemischt["text"], "der Text enthaelt " + stueck)
    pruefe(gemischt["url"] == "./#aenderungen", "mehrere: Tipp oeffnet die Aenderungsseite", gemischt["url"])
    pruefe(gemischt["titel"].startswith("4 Änderungen"), "mehrere: der Titel zaehlt alle", gemischt["titel"])

    # Wechselt jemand im Gespann, ist das eine eigene Zeile - und laesst
    # sich abschalten, weil nicht jeder es wissen will.
    mit_gespann = {"details": {"gespann": [{"text": "Sa. 25.10. A - B", "was": "Meier statt Schmidt"}]}}
    mit = P.aenderungs_nachricht("ich", mit_gespann)
    pruefe(mit is not None and "Gespann:" in mit["text"], "Gespannwechsel steht drin")
    ohne = P.aenderungs_nachricht("ich", mit_gespann, mit_gespann=False)
    pruefe(ohne is None, "abgeschaltet bleibt nur der Gespannwechsel weg")

    # Push-Dienste nehmen keine beliebig langen Texte an.
    viele = P.aenderungs_nachricht("ich", {"neu": ["Spiel %d" % i for i in range(200)]})
    pruefe(len(viele["text"]) <= 900, "der Text ist auf 900 Zeichen gekuerzt",
           str(len(viele["text"])))


def test_push_rechnungen():
    """Erinnerung an offene Rechnungen (Fassung 305)."""
    print("\nPush: offene Rechnungen")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime
    jetzt = datetime(2026, 11, 26, 12, 0, tzinfo=P.BERLIN)
    r = [
        {"id": 1, "user_id": "u", "nummer": "A", "verein": "EV", "betrag": 85, "datum": "2026-10-01", "kennungen": ["k1"]},
        {"id": 2, "user_id": "u", "nummer": "B", "verein": "EC", "betrag": 90, "datum": "2026-11-20", "kennungen": []},
        {"id": 3, "user_id": "u", "nummer": "C", "verein": "SC", "betrag": 95, "datum": "2026-09-01", "kennungen": ["k3"]},
        {"id": 4, "user_id": "u", "nummer": "D", "verein": "HC", "betrag": 99, "datum": "2026-08-01", "kennungen": [], "gezahlt_am": "2026-09-01"},
    ]
    raus = P.rechnung_erinnerungen(r, {("u", "k3")}, jetzt, {})
    schl = [k for k, _ in raus.get("u", [])]
    pruefe(schl == ["rechnung|1|1"], "nur die seit 30 Tagen offene, nicht abgehakte", str(schl))
    pruefe("56 Tagen" in raus["u"][0][1]["titel"], "Titel nennt das Alter", raus["u"][0][1]["titel"])
    pruefe("85,00 €" in raus["u"][0][1]["text"], "Betrag im Text", raus["u"][0][1]["text"])
    pruefe(not P.rechnung_erinnerungen(r, {("u", "k3")}, jetzt, {"u": {"rechnung|1|1"}}),
           "schon erinnert: nicht noch einmal in derselben Stufe")
    spaeter = datetime(2026, 12, 5, 12, 0, tzinfo=P.BERLIN)
    pruefe([k for k, _ in P.rechnung_erinnerungen(r, {("u", "k3")}, spaeter, {"u": {"rechnung|1|1"}}).get("u", [])] == ["rechnung|1|2"],
           "nach 60 Tagen die naechste Stufe")
    # Fassung 352: wer "nach dem Spiel bezahlt" an hat, wird nur an
    # zurueckgestellte Rechnungen erinnert.
    pruefe(not P.rechnung_erinnerungen(r, {("u", "k3")}, jetzt, {}, auto={"u"}),
           "nach dem Spiel bezahlt: keine Mahnung fuer gewoehnliche Rechnungen")
    gehalten = [dict(r[0], felder={"offen_gehalten": True})]
    pruefe([k for k, _ in P.rechnung_erinnerungen(gehalten, set(), jetzt, {}, auto={"u"}).get("u", [])] == ["rechnung|1|1"],
           "zurueckgestellt: die Erinnerung kommt")
    # Fassung 358: entfallen heisst, es kommt kein Geld - auch nicht mahnen
    weg = [dict(r[0], felder={"entfallen": "2026-10-20", "offen_gehalten": True})]
    pruefe(not P.rechnung_erinnerungen(weg, set(), jetzt, {}, auto={"u"}) and not P.rechnung_erinnerungen(weg, set(), jetzt, {}),
           "entfallene Rechnung: keine Erinnerung")


def test_push_meldungen():
    """Antwort auf "Problem melden" an den Meldenden (Fassung 338)."""
    print("\nPush: Antwort auf gemeldete Probleme")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime
    jetzt = datetime(2026, 12, 5, 12, 0, tzinfo=P.BERLIN)
    z = [{"id": 7, "user_id": "u", "text": "Knopf tut nichts", "antwort": "Behoben in Fassung 338",
          "antwort_am": "2026-12-05T09:00:00+00:00", "erledigt": "2026-12-05T09:00:00+00:00"},
         {"id": 8, "user_id": "v", "text": "x" * 80, "erledigt": "2026-12-04T20:00:00+00:00"},
         {"id": 9, "user_id": "w", "text": "alt", "erledigt": "2026-11-20T20:00:00+00:00"},
         {"id": 10, "user_id": "w", "text": "offen"}]
    raus = P.meldung_nachrichten(z, jetzt, {})
    pruefe(sorted(raus) == ["u", "v"], "nur frische Antworten und Erledigte", sorted(raus))
    k, n = raus["u"][0]
    pruefe(len(raus["u"]) == 1 and n["titel"] == "Antwort auf deine Meldung" and n["text"] == "Behoben in Fassung 338",
           "Antwort statt doppelt erledigt", raus["u"])
    pruefe(n["url"] == "./#mitglieder/melden", "fuehrt zu den eigenen Meldungen")
    pruefe(raus["v"][0][1]["titel"].endswith("erledigt") and "…" in raus["v"][0][1]["text"], "erledigt mit gekuerztem Text")
    pruefe(not P.meldung_nachrichten(z[:1], jetzt, {"u": {k}}), "nur einmal je Antwort")
    z2 = dict(z[0], antwort="Doch noch etwas", antwort_am="2026-12-05T10:00:00+00:00")
    pruefe(len(P.meldung_nachrichten([z2], jetzt, {"u": {k}}).get("u", [])) == 1, "neue Antwort kommt wieder")
    z3 = dict(z[0], geraet="Zeithinweis", seite="#spiel/2026-12-09T18:00:00+01:00|EC A - EV B")
    n3 = P.meldung_nachrichten([z3], jetzt, {})["u"][0][1]
    pruefe(n3["titel"] == "Antwort auf deinen Vorschlag" and n3["url"] == "./#spiel/2026-12-09T18%3A00%3A00%2B01%3A00%7CEC%20A%20-%20EV%20B",
           "Vorschlag fuehrt zum Spiel", n3)
    import verband_abgleich
    vf = [{"quelle": "ehv", "gesehen": "2026-12-05T04:00:00+00:00", "id": 1}, {"quelle": "ehv", "gesehen": "2026-11-01T04:00:00+00:00", "id": 2},
          {"quelle": "deb", "gesehen": "2026-12-02T04:00:00+00:00", "id": 3}, {"quelle": "x", "gesehen": None, "id": 4}]
    pruefe([p["id"] for p in verband_abgleich.frisch(vf, jetzt)] == [1, 2], "alter Spielplan eines Verbands zaehlt nicht")
    p = P.pflege_hinweis({"spiele": []}, [], {}, 0, jetzt, 2)
    pruefe(p and "2 gemeldete(s) Problem(e) offen" in p[1]["text"], "offene Meldungen im Pflege-Push", p)
    pruefe(P.pflege_hinweis({"spiele": []}, [], {}, 1, jetzt)[0] == P.pflege_hinweis({"spiele": []}, [], {}, 1, jetzt, 0)[0],
           "Abdruck ohne Meldungen wie vorher")
    # Fassung 339: neue Saison, noch nicht vorbereitet
    s = P.pflege_hinweis({"spiele": []}, [], {}, 0, jetzt, 0, "2027/28")
    pruefe(s and "Neue Saison 2027/28 erkannt" in s[1]["text"], "neue Saison im Pflege-Push", s)
    pruefe(P.pflege_hinweis({"spiele": []}, [], {}, 1, jetzt, 0, None)[0] == P.pflege_hinweis({"spiele": []}, [], {}, 1, jetzt)[0],
           "Abdruck ohne Saison wie vorher")
    def api_mit(zeilen):
        return lambda url, service, pfad: zeilen
    pruefe(P.saison_offen(api_mit([{"saison": "2027/28", "vorbereitet": None}]), "", "") == "2027/28", "offen erkannt")
    pruefe(P.saison_offen(api_mit([{"saison": "2027/28", "vorbereitet": "2027-07-03T10:00:00+00:00"}]), "", "") is None, "vorbereitet: still")
    def kaputt(url, service, pfad):
        raise RuntimeError("400")
    pruefe(P.saison_offen(kaputt, "", "") is None, "ohne Tabelle: still")


def test_saisonwechsel():
    """Fassung 339: Schonfrist beim Einfrieren, Saisons fuer die Tabelle,
    Gebuehren je Saison."""
    print("\nSaisonwechsel")
    tz = timezone.utc
    alt = datetime(2027, 5, 2, 18, 0, tzinfo=tz)
    f = E.einfrieren_faellig
    pruefe(not f("2026/27", "2027/28", datetime(2027, 7, 20, tzinfo=tz), alt, False), "Juli ohne neues Spiel: bleibt")
    pruefe(f("2026/27", "2027/28", datetime(2027, 7, 20, tzinfo=tz), alt, True), "neue Saison erkannt, 79 Tage her: einfrieren")
    spaet = datetime(2027, 6, 25, 18, 0, tzinfo=tz)
    pruefe(not f("2026/27", "2027/28", datetime(2027, 7, 10, tzinfo=tz), spaet, True), "letztes Spiel 15 Tage her: Schonfrist")
    pruefe(f("2026/27", "2027/28", datetime(2027, 10, 1, tzinfo=tz), spaet, False), "1. Oktober: spaetestens jetzt")
    pruefe(f("2025/26", "2027/28", datetime(2027, 7, 2, tzinfo=tz), None, False), "aeltere Saison sofort")
    pruefe(not f("2027/28", "2027/28", datetime(2027, 12, 2, tzinfo=tz), None, True), "laufende nie")
    pruefe(E.saison_davor("2027/28") == "2026/27" and E.saison_davor("2000/01") == "1999/00", "Saison davor")
    pruefe(E.saison_grenzen("2027/28") == ("2027-07-01", "2028-06-30"), "Grenzen")
    # Grenze 30.06./01.07. in Berliner Zeit
    # Ohne tzdata (Windows) ein festes +02:00 - im Sommer ist das Berlin
    b = E.BERLIN or timezone(timedelta(hours=2))
    pruefe(E.saison_von(datetime(2027, 6, 30, 23, 59, tzinfo=b)) == "2026/27"
           and E.saison_von(datetime(2027, 7, 1, 0, 0, tzinfo=b)) == "2027/28", "Grenze 1. Juli")
    hist = {"a": {"beginn": "2027-05-02T18:00:00+02:00"}, "b": {"beginn": "2027-08-21T17:00:00+02:00"},
            "c": {"beginn": "2027-09-04T19:30:00+02:00"}, "d": {"beginn": "2024-10-01T19:30:00+02:00"}, "e": {}}
    z = E.saisons_zeilen(hist, datetime(2027, 9, 10, tzinfo=tz))
    pruefe([x["saison"] for x in z] == ["2026/27", "2027/28"], "nur Vorsaison und neuere", z)
    pruefe(z[1]["spiele"] == 2 and z[1]["erstes_spiel"].startswith("2027-08-21") and z[1]["beginn"] == "2027-07-01",
           "erstes Spiel und Zahl", z[1])
    pruefe("vorbereitet" not in z[0], "vorbereitet bleibt dem Betreiber")
    # Gebuehren je Saison
    g = {"stand": "Saison 2026/27", "senioren": {"RL": {"HSR": 160, "LSR": 80}}, "frauen": {"SR": 60}}
    n = E.gebuehren_einsetzen(g, [{"pfad": "senioren.RL.HSR", "wert": 170, "saison": "2027/28"},
                                  {"pfad": "frauen.SR", "wert": 65, "saison": "2026/27"},
                                  {"pfad": "senioren.RL.LSR", "wert": 85}])
    pruefe(n == 3, "drei Saetze gesetzt", n)
    pruefe(E.gebuehren_fuer(g, "2027/28")["senioren"]["RL"]["HSR"] == 170, "2027/28 nach eigener Zeile")
    pruefe(E.gebuehren_fuer(g, "2027/28")["frauen"]["SR"] == 60, "Zeile von 2026/27 gilt nicht in 2027/28")
    pruefe(E.gebuehren_fuer(g, "2026/27")["frauen"]["SR"] == 65 and E.gebuehren_fuer(g, "2026/27")["senioren"]["RL"]["HSR"] == 160,
           "2026/27 nach seiner Zeile, sonst Datei")
    pruefe(E.gebuehren_fuer(g, "2025/26") is g and g["senioren"]["RL"]["LSR"] == 85, "ohne Zeilen: Datei plus Zeilen ohne Saison")
    pruefe(E.gebuehren_fuer(g, "2027/28")["senioren"]["RL"]["LSR"] == 85, "Zeile ohne Saison gilt ueberall")
    pruefe("_saisons" not in E.gebuehren_fuer(g, "2027/28"), "keine Verschachtelung")


def test_nichts_oeffentlich():
    """Vorgabe des Betreibers (Version 1.71): im oeffentlichen Repository
    steht nichts ueber Personen oder Einteilungen im Klartext."""
    print("\nNichts ohne Anmeldung")
    import re
    import subprocess
    wurzel = os.path.dirname(HIER)
    try:
        liste = subprocess.run(["git", "-C", wurzel, "ls-files"], capture_output=True, check=True).stdout.decode("utf-8").split("\n")
    except Exception as e:
        print("  --   git nicht da (%s), Test uebersprungen" % type(e).__name__)
        return
    # Was im Klartext liegen darf: Regeln, Saetze und Adressen von Hallen und
    # Vereinen. Eine neue Datei gehoert nur hierher, wenn nichts von Personen
    # oder Einteilungen darin steht.
    erlaubt = {"docs/gebuehren.json", "docs/spielzeiten.json", "docs/strafen.json", "docs/bestimmungen.json",
               "docs/vereine-vorschlag.json", "docs/push.json", "docs/supabase.json", "docs/manifest.json",
               "docs/manifest.webmanifest", "docs/abrechnung/vorlage.json", "config.json", "venues.json",
               "docs/fonts/OFL.txt", "docs/fremd/LIZENZEN.txt"}
    daten = [f for f in liste if f.endswith((".bin", ".ics")) or f.startswith(("docs/feeds/", "docs/archiv/", "sicherungen/"))
             or f in ("config_privat.json", "docs/stand.json")]
    pruefe(not daten, "keine Daten im Repository, auch nicht verschluesselt", daten)
    fremd = [f for f in liste if re.search(r"\.(json|csv|txt|xlsx?|sql|db)$", f) and f not in erlaubt
             and not f.startswith((".claude/", ".github/", "supabase/", "tests/")) and f != "requirements.txt"]
    pruefe(not fremd, "keine neue Datei im Klartext", fremd)
    bilder = [f for f in liste if f.lower().endswith((".jpg", ".jpeg", ".heic", ".webp"))]
    pruefe(not bilder, "keine Bildschirmfotos", bilder)
    with open(os.path.join(wurzel, ".github", "workflows", "einteilungen.yml"), encoding="utf-8") as f:
        ablauf = f.read()
    pruefe("meldung.txt" not in ablauf and "wochenbericht" not in ablauf, "Einteilungen und Zahlen kommen nicht in ein Issue")
    with open(os.path.join(wurzel, "supabase", "schema.sql"), encoding="utf-8") as f:
        ab = f.read().split("-- v95:")[1]
    gibt = [z for z in re.findall(r"^\s*(?:grant|create policy)[^;]*\bto\b[^;]*\banon\b[^;]*;", ab, re.M | re.I)
            if "public.personen_liste" not in z]
    pruefe(not gibt, "seit v95 bekommt anon nur die Namensliste (v96)", gibt)


def test_ablage():
    """Version 1.73: die Daten wandern in den geschuetzten Speicher. Der
    naechste Lauf muss genau das vorfinden, was der letzte abgelegt hat."""
    print("\nGeschuetzter Speicher")
    import hashlib
    import io as _io
    import tempfile
    import urllib.error
    import urllib.parse
    import ablage as A
    A.sagen = print                  # sonst stuenden die Proben als Meldung am Lauf
    lager, offen = {}, set()

    def server(methode, pfad, daten=None, kopf=None):
        teile = pfad.split("?")[0].split("/")
        if teile[0] == "bucket":
            if methode == "POST":
                lager[daten["id"]] = {}
                return b"{}"
            if teile[1] not in lager:
                raise urllib.error.HTTPError(pfad, 404, "fehlt", None, _io.BytesIO())
            return json.dumps({"public": teile[1] in offen}).encode()
        if teile[:2] == ["object", "list"]:
            vor, raus = daten["prefix"], {}
            for n, r in lager[teile[2]].items():
                if vor and not n.startswith(vor + "/"):
                    continue
                rest = n[len(vor) + 1:] if vor else n
                if "/" in rest:
                    raus[rest.split("/")[0]] = None
                else:
                    raus[rest] = hashlib.md5(r).hexdigest()
            return json.dumps([{"name": n, "id": m, "metadata": {"eTag": '"%s"' % m}} for n, m in sorted(raus.items())]).encode()
        if methode == "DELETE":
            for n in daten["prefixes"]:
                del lager[teile[1]][n]
            return b"[]"
        name = urllib.parse.unquote("/".join(teile[2:]))
        if methode == "POST":
            lager[teile[1]][name] = daten
            return b"{}"
        return lager[teile[1]][name]

    def legen(basis, pfad, inhalt):
        voll = os.path.join(basis, pfad)
        os.makedirs(os.path.dirname(voll), exist_ok=True)
        with open(voll, "wb") as f:
            f.write(inhalt)

    def scheitert(f):
        try:
            f()
        except SystemExit:
            return True
        return False

    alle = ["state.json.bin", "historie.json.bin", "config_privat.json", "docs/daten.json.bin", "docs/archiv.json.bin", "docs/protokoll.json.bin",
            "docs/archiv/2025-26.json.bin", "docs/archiv/index.json", "docs/stand.json"]
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        lager["daten"] = {}
        pruefe(scheitert(lambda: A.holen(b, server)), "leere Ablage: kein Lauf, der alles als neu meldet")
        del lager["daten"]
        for p in alle:
            legen(a, p, p.encode())
        pruefe(A.holen(a, server) == 0, "liegen die Daten im Repository, wird nichts geholt")
        pruefe(A.ablegen(a, server) == len(alle) and A.ablegen(a, server) == 0, "abgelegt wird nur, was sich geaendert hat")
        pruefe(list(lager["daten"])[-1] == "stand.json", "stand.json zuletzt")
        pruefe("gedaechtnis/state.json.bin" in lager["daten"] and "state.json.bin" not in lager["daten"], "das Gedaechtnis liegt fuer sich")
        A.holen(b, server)
        pruefe(not os.path.exists(os.path.join(b, "docs", "feeds")), "ohne Kalender geht es auch")
        legen(a, "docs/feeds/x.ics", b"BEGIN")
        pruefe(A.feeds_ablegen(a, server) and not A.feeds_ablegen(a, server), "Kalender nur bei Aenderung neu")
        with tempfile.TemporaryDirectory() as d:
            A.holen(d, server)
            pruefe(not os.path.exists(os.path.join(d, "feeds.zip")) and A.feeds_holen(d, server) == 1
                   and os.path.exists(os.path.join(d, "docs", "feeds", "x.ics")), "beim Ausliefern kommen sie dazu")
        gleich = all(open(os.path.join(b, p), "rb").read() == p.encode() for p in alle)
        pruefe(gleich, "der naechste Lauf findet jede Datei am gewohnten Ort")
        os.remove(os.path.join(b, "historie.json.bin"))
        pruefe(scheitert(lambda: A.holen(b, server)) and scheitert(lambda: A.ablegen(b, server)), "halber Stand: Abbruch")
        offen.add("daten")
        pruefe(scheitert(lambda: A.ablegen(a, server)), "eine oeffentliche Ablage bekommt nichts")
    heute = datetime(2026, 12, 16).date()
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b, tempfile.TemporaryDirectory() as c:
        for n in ("2026-10-01", "2026-11-05", "2026-12-15", "saisons/2026-27"):
            legen(a, "sicherungen/%s.json.bin" % n, n.encode())
        n, weg = A.sicherungen_ablegen(a, server, heute)
        pruefe((n, weg) == (4, 0), "Sicherungen abgelegt", (n, weg))
        pruefe(A.sicherungen_ablegen(a, server, heute)[1] == 1 and "2026-10-01.json.bin" in lager["sicherungen"]
               and "2026-11-05.json.bin" not in lager["sicherungen"], "Abgelaufenes geht, der Monatserste bleibt")
        pruefe(A.sicherungen_holen(b, server, heute=heute) is True and sorted(os.listdir(os.path.join(b, "sicherungen"))) == ["2026-12-15.json.bin", "saisons"],
               "geholt wird nur die neueste und die Saisons")
        legen(b, "sicherungen/2026-12-16.json.bin", b"halb")
        A.sicherungen_ablegen(b, server, heute, unvollstaendig=True)
        pruefe(A.sicherungen_holen(c, server, heute=heute) is True, "eine halbe Sicherung belegt den Tag nicht")
        A.sicherungen_ablegen(b, server, heute)
        pruefe(A.sicherungen_holen(c + "/x", server, heute=heute) is False, "einmal am Tag reicht")


def test_sicherung_schluessel():
    """Mitglieder haben DATEN_SCHLUESSEL - die Sicherung braucht einen eigenen."""
    print("\nSicherung mit eigenem Schluessel")
    import base64
    import tempfile
    try:
        import cryptography  # noqa: F401
        import sicherung
        import tresor
    except Exception as e:
        print("  --   nicht ladbar (%s), Test uebersprungen" % e)
        return
    alt, neu = b"a" * 32, b"n" * 32
    merk = {n: os.environ.get(n) for n in ("DATEN_SCHLUESSEL", "SICHERUNG_SCHLUESSEL")}
    try:
        os.environ["DATEN_SCHLUESSEL"] = base64.b64encode(alt).decode()
        os.environ.pop("SICHERUNG_SCHLUESSEL", None)
        pruefe(tresor.schluessel_sicherung() == [alt], "ohne eigenen Schluessel bleibt es beim alten")
        os.environ["SICHERUNG_SCHLUESSEL"] = base64.b64encode(neu).decode()
        k = tresor.schluessel_sicherung()
        pruefe(k == [neu, alt], "der eigene zuerst")
        with tempfile.TemporaryDirectory() as ordner:
            pfad = os.path.join(ordner, "2026-12-15.json")
            tresor.json_schreiben(pfad, {"a": 1}, alt)
            pruefe(tresor.json_lesen(pfad, k) == {"a": 1}, "alte Sicherung bleibt lesbar")
            pruefe(sicherung.umschluesseln(k, ordner) == 1 and sicherung.umschluesseln(k, ordner) == 0, "umgezogen wird einmal")
            pruefe(tresor.json_lesen(pfad, neu) == {"a": 1}, "danach passt der eigene")
            try:
                tresor.json_lesen(pfad, alt)
                offen = True
            except Exception:
                offen = False
            pruefe(not offen, "und der Schluessel der Mitglieder nicht mehr")
    finally:
        for n, w in merk.items():
            if w is None:
                os.environ.pop(n, None)
            else:
                os.environ[n] = w


def test_push_marken():
    """Eine Woche nach einem markierten Spiel (Fassung 337)."""
    print("\nPush: markierte Spiele")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime
    jetzt = datetime(2026, 12, 11, 10, 0, tzinfo=P.BERLIN)
    m = [{"user_id": "u", "kennung": "2026-12-03T19:30|A - B", "beginn": "2026-12-03T18:30:00+00:00", "paarung": "A - B"}]
    raus = P.marken_erinnerungen(m, {}, jetzt, {})
    pruefe(len(raus.get("u", [])) == 1, "eine Woche danach kommt sie", raus)
    k, n = raus["u"][0]
    pruefe(k == "marke:2026-12-03T19:30|A - B", "Schluessel je Kennung", k)
    pruefe("A - B markiert" in n["text"], "nennt die Paarung", n["text"])
    pruefe(n["url"].startswith("./#mitglieder/notizen/2026-12-03T19%3A30%7CA%20-%20B"), "fuehrt in die Mappe", n["url"])
    pruefe(not P.marken_erinnerungen(m, {}, jetzt, {"u": {k}}), "nur einmal")
    pruefe(not P.marken_erinnerungen(m, {}, datetime(2026, 12, 10, 10, 0, tzinfo=P.BERLIN), {}), "nicht vor sieben Tagen")
    pruefe(not P.marken_erinnerungen(m, {}, datetime(2026, 12, 13, 10, 0, tzinfo=P.BERLIN), {}), "nicht nach neun Tagen")
    pruefe(not P.marken_erinnerungen(m, {}, datetime(2026, 12, 11, 21, 0, tzinfo=P.BERLIN), {}), "nicht abends")
    pruefe(not P.marken_erinnerungen(m, {"u": {"einstellungen": {"pushmarken": "0"}}}, jetzt, {}), "abschaltbar")


def test_schrift_lokal():
    """Beim Oeffnen der App erfuhr Google bis 1.75 die IP-Adresse."""
    print("\nSchrift kommt von uns")
    for pfad in ("docs/index.html", "docs/tutorial/index.html"):
        with open(pfad, encoding="utf-8") as f:
            t = f.read()
        pruefe("fonts.g" not in t, pfad + " laedt nichts von Google Fonts")
        for d in sorted(set(re.findall(r"fonts/[\w.-]+\.woff2", t))):
            pruefe(os.path.getsize("docs/" + d) > 10000, pfad + ": " + d + " ist da")


def test_nichts_von_fremden():
    """Seit 1.77 laedt die App jedes Skript von sich selbst. Ein fremder
    Server in script-src waere ausserdem ein Weg fuer eingeschleusten Code."""
    print("\nSkripte kommen von uns")
    import base64
    import hashlib
    with open("docs/index.html", encoding="utf-8") as f:
        regel = re.search(r'Content-Security-Policy" content="([^"]+)"', f.read()).group(1)
    pruefe("script-src 'self';" in regel, "die Seite fuehrt nur eigene Skripte aus", regel[:120])
    # Mit *.supabase.co haette jedes fremde Projekt dort Daten annehmen koennen
    import json
    with open("docs/supabase.json", encoding="utf-8") as f:
        eigene = json.load(f)["url"]
    ziele = regel.split("connect-src")[1].split(";")[0].split()
    pruefe(eigene in ziele and not any("*" in z for z in ziele), "Daten gehen nur an die eigene Datenbank", ziele)
    n = 0
    for quelle in ("docs/app.js", "docs/mitglieder.js"):
        with open(quelle, encoding="utf-8") as f:
            t = f.read()
        pruefe("cdn.jsdelivr" not in t, quelle + " holt nichts von jsDelivr")
        # Die Pruefsumme steht jeweils kurz hinter dem Dateinamen
        for m in re.finditer(r'"(fremd/[\w.-]+)"[\s\S]{0,200}?"sha384-([^"]+)"', t):
            with open("docs/" + m.group(1), "rb") as f:
                ist = base64.b64encode(hashlib.sha384(f.read()).digest()).decode()
            pruefe(ist == m.group(2), m.group(1) + " passt zur Pruefsumme")
            n += 1
    pruefe(n == 3, "alle drei Dateien geprueft", n)


def test_push_freischaltung():
    """Erinnerung an die Freischaltung im ESRW-Portal (Fassung 314)."""
    print("\nPush: Freischaltung bei esrw.de")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return
    from datetime import datetime
    r = P.nur_freigeschaltete([{"id": 1, "freigeschaltet": False, "admin": False}, {"id": 2, "freigeschaltet": True},
                               {"id": 3, "freigeschaltet": False, "admin": True}, {"id": 4}])
    pruefe([p["id"] for p in r] == [2, 3], "kein Push vor der Freischaltung", r)
    mi = datetime(2026, 12, 2, 18, 30, tzinfo=P.BERLIN)          # Mittwoch
    n = P.freischaltung_erinnerung({}, mi, set())
    pruefe(n and n[0] == "freischaltung|2026-12-02", "mittwochs ab 18 Uhr", n and n[0])
    pruefe(n and "KW 50" in n[1]["text"], "nennt die Woche danach", n and n[1]["text"])
    pruefe(n and n[1]["url"].startswith("https://www.esrw.de/portal/"), "fuehrt ins Portal")
    pruefe(P.freischaltung_erinnerung({}, datetime(2026, 12, 2, 17, 0, tzinfo=P.BERLIN), set()) is None, "nicht vor 18 Uhr")
    pruefe(P.freischaltung_erinnerung({}, datetime(2026, 12, 3, 19, 0, tzinfo=P.BERLIN), set()) is None, "nicht donnerstags")
    pruefe(P.freischaltung_erinnerung({}, mi, {"freischaltung|2026-12-02"}) is None, "einmal je Mittwoch")
    pruefe(P.freischaltung_erinnerung({"einstellungen": {"pushfreischaltung": "0"}}, mi, set()) is None, "abschaltbar")


def test_push_erinnerungen():
    """Wann eine Erinnerung faellig ist.

    Zweimal dieselbe Erinnerung ist schlimmer als keine - deshalb
    merkt sich der Lauf, was schon heraus ist, und diese Funktion
    muss sich daran halten.
    """
    print("\nPush: Faelligkeit der Erinnerungen")
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Test uebersprungen" % e)
        return

    from datetime import datetime, timedelta

    jetzt = datetime(2026, 10, 24, 9, 0, tzinfo=P.BERLIN)

    def spiel(stunde, tage=0, halle="Eishalle"):
        beginn = datetime(2026, 10, 24, stunde, 0, tzinfo=P.BERLIN) + timedelta(days=tage)
        treff = beginn - timedelta(hours=1)
        return {"beginn": beginn.isoformat(), "treffpunkt": treff.isoformat(),
                "paarung": "A - B", "liga": "BL", "halle": halle, "rolle": "SR"}

    # Ohne Strecke gibt es keine Abfahrt-Erinnerung, aber eine zum Spieltag.
    person = {"slug": "ich", "spiele": [spiel(18)]}
    profil = {"einstellungen": {"pushvorlauf": "0"}}
    raus = P.erinnerungen(person, profil, jetzt, {})
    arten = [k.split("|")[0] for k, _ in raus]
    pruefe("spieltag" in arten, "Spiel heute abend: Erinnerung zum Spieltag", str(arten))
    pruefe("abfahrt" not in arten, "ohne Strecke keine Abfahrt-Erinnerung")

    # Was schon heraus ist, geht nicht noch einmal heraus.
    schon = dict((k, 1) for k, _ in raus)
    pruefe(not P.erinnerungen(person, profil, jetzt, schon),
           "eine verschickte Erinnerung kommt nicht wieder")

    # Ein vergangenes Spiel erinnert an nichts mehr.
    vorbei = {"slug": "ich", "spiele": [spiel(7)]}
    pruefe(not P.erinnerungen(vorbei, profil, jetzt, {}),
           "ein Spiel von heute frueh erinnert nicht mehr")

    # Mit Strecke und passendem Abstand kommt die Abfahrt dazu. Treffpunkt
    # ist 17:00, 30 Minuten Fahrt, also Abfahrt 16:30 - um 16:00 sind das
    # 30 Minuten, das Fenster sind 45.
    mitStrecke = {"einstellungen": {"pushvorlauf": "0"},
                  "strecken": {"Eishalle": {"minuten": 30, "km": 25}}}
    kurzDavor = datetime(2026, 10, 24, 16, 0, tzinfo=P.BERLIN)
    raus2 = P.erinnerungen(person, mitStrecke, kurzDavor, {})
    arten2 = [k.split("|")[0] for k, _ in raus2]
    pruefe("abfahrt" in arten2, "kurz vor der Abfahrt wird erinnert", str(arten2))
    abf = [n for k, n in raus2 if k.startswith("abfahrt")][0]
    pruefe("30 Min" in abf["titel"], "und sagt, wie lange es noch hin ist", abf["titel"])
    pruefe(abf["tag"] == "abfahrt", "die Marke trennt sie von der Spieltag-Meldung")

    # Fassung 368: zweites Spiel am selben Tag. Bis 367 stand auch dort die
    # Abfahrt von zuhause, waehrend man noch in der ersten Halle war.
    def zwei(erste, strecken, uhr=(16, 0)):
        p = {"slug": "ich", "spiele": [spiel(12, halle=erste), spiel(18)]}
        r = P.erinnerungen(p, {"einstellungen": {"pushvorlauf": "0"}, "strecken": strecken},
                           datetime(2026, 10, 24, *uhr, tzinfo=P.BERLIN), {})
        return dict((k.split("|")[0], n) for k, n in r)
    heim = {"Eishalle": {"minuten": 30, "km": 25}}
    z = zwei("Halle A", dict(heim, **{"Halle A → Eishalle": {"minuten": 40, "km": 33}}))
    pruefe(z.get("abfahrt", {}).get("titel") == "In ~20 Min. weiterfahren", "zweites Spiel: weiter ab der ersten Halle", z.get("abfahrt"))
    pruefe("Weiterfahrt 16:20" in z["spieltag"]["titel"] and "33 km" in z["spieltag"]["text"], "auch im Titel zum Spieltag", z["spieltag"])
    z = zwei("Eishalle", heim)
    pruefe("abfahrt" not in z and "bfahrt" not in z["spieltag"]["text"], "zwei Spiele in derselben Halle: keine Abfahrt", z)
    z = zwei("Halle A", heim)
    pruefe("abfahrt" not in z and "bfahrt" not in z["spieltag"]["text"], "Weg zwischen den Hallen unbekannt: keine falsche Zeit", z)
    ab = dict(spiel(12, halle="Halle A"), korrektur={"abgesagt": True})
    z = P.erinnerungen({"slug": "ich", "spiele": [ab, spiel(18)]}, mitStrecke, kurzDavor, {})
    pruefe(any(n["titel"] == "In ~30 Min. losfahren" for _, n in z), "das erste ist abgesagt: wieder von zuhause", z)

    # Zu frueh ist zu frueh: um 12:00 liegt die Abfahrt viereinhalb
    # Stunden weg, das Fenster sind 45 Minuten.
    frueh = datetime(2026, 10, 24, 12, 0, tzinfo=P.BERLIN)
    arten3 = [k.split("|")[0] for k, _ in P.erinnerungen(person, mitStrecke, frueh, {})]
    pruefe("abfahrt" not in arten3, "viereinhalb Stunden vorher noch nicht", str(arten3))

    # Und zu spaet ist zu spaet. Um 17:00 ist die Abfahrt (16:30) eine
    # halbe Stunde vorbei; ohne die untere Grenze stuende da "In ~-30
    # Min. losfahren" - gemessen, der Fall fiel bei der Mutationsprobe
    # durch.
    zuSpaet = datetime(2026, 10, 24, 17, 0, tzinfo=P.BERLIN)
    arten3b = [k.split("|")[0] for k, _ in P.erinnerungen(person, mitStrecke, zuSpaet, {})]
    pruefe("abfahrt" not in arten3b,
           "nach der Abfahrt wird nicht mehr zur Abfahrt erinnert", str(arten3b))

    # Der Verkehrspuffer verlaengert die Fahrt und zieht die Abfahrt vor.
    mitPuffer = {"einstellungen": {"pushvorlauf": "0", "verkehr": "20"},
                 "strecken": {"Eishalle": {"minuten": 30, "km": 25}}}
    raus4 = P.erinnerungen(person, mitPuffer, kurzDavor, {})
    abf4 = [n for k, n in raus4 if k.startswith("abfahrt")]
    if abf4:
        pruefe("30 Min" not in abf4[0]["titel"],
               "mit Puffer faellt die Abfahrt frueher", abf4[0]["titel"])
    # Fassung 310: am Spieltag steht die Abfahrt im Titel, der Link fuehrt zum Spiel
    tag4 = [n for k, n in raus4 if k.startswith("spieltag")]
    if tag4:
        pruefe(tag4[0]["titel"].startswith("Heute ") and "Losfahren" in tag4[0]["titel"],
               "Spieltag-Titel nennt die Abfahrt", tag4[0]["titel"])

    # Die Spieltag-Meldung sagt, wann: heute, morgen oder mit Datum.
    #
    # "Morgen" bekommt nur, wer den Vorlauf auf den Abend davor gestellt
    # hat - mit der Voreinstellung erinnert der Lauf erst am Spieltag um
    # sieben. Das ist Absicht und keine Luecke: ein Spiel von morgen ist
    # heute um neun noch keine Nachricht wert.
    abends = {"einstellungen": {"pushvorlauf": "abend"}}
    abendZeit = datetime(2026, 10, 24, 19, 0, tzinfo=P.BERLIN)
    morgen = {"slug": "ich", "spiele": [spiel(18, tage=1)]}
    weit = {"slug": "ich", "spiele": [spiel(18, tage=9)]}
    pruefe(not P.erinnerungen(morgen, profil, jetzt, {}),
           "mit Vorgabe erinnert ein Spiel von morgen heute frueh noch nicht")
    heute_n = [n for k, n in P.erinnerungen(person, profil, jetzt, {}) if k.startswith("spieltag")]
    morgen_n = [n for k, n in P.erinnerungen(morgen, abends, abendZeit, {}) if k.startswith("spieltag")]
    pruefe(heute_n and heute_n[0]["titel"].startswith("Heute"),
           "heute heisst Heute", heute_n[0]["titel"] if heute_n else "")
    pruefe(morgen_n and morgen_n[0]["titel"].startswith("Morgen"),
           "morgen heisst Morgen", morgen_n[0]["titel"] if morgen_n else "")
    # Ein Spiel in neun Tagen liegt weiter weg als jeder Vorlauf.
    pruefe(not P.erinnerungen(weit, profil, jetzt, {}),
           "ein Spiel in neun Tagen erinnert noch nicht")

    # Ein Spiel ohne verwertbare Zeiten darf den ganzen Lauf nicht kippen.
    kaputt = {"slug": "ich", "spiele": [{"paarung": "X - Y"},
                                        {"beginn": "kein Datum", "treffpunkt": "auch nicht",
                                         "paarung": "X - Y"}]}
    try:
        P.erinnerungen(kaputt, profil, jetzt, {})
        pruefe(True, "ein kaputter Eintrag wird uebersprungen")
    except Exception as e:
        pruefe(False, "ein kaputter Eintrag wird uebersprungen", str(e))


def test_blattfokus():
    """Jedes modale Blatt nimmt den Fokus mit.

    Ein Blatt, das ueber der Seite liegt, verdeckt sie - aber die
    Tastatur merkt davon nichts. Gemessen am Filterblatt: vom
    Filterknopf bis zur ersten Einstellung im offenen Blatt waren es
    64-mal Tab, quer durch die Spielliste darunter. Die Anleitung trug
    dabei schon role="dialog" und aria-modal="true"; das Versprechen
    im Markup hat der Code nie gehalten.

    Darum hier: wer aria-modal="true" sagt, geht in app.js durch
    blattFokus() - beim Oeffnen hinein, beim Schliessen zurueck.
    """
    print("\nFokus in den modalen Blaettern")
    wurzel = os.path.dirname(HIER)
    html = os.path.join(wurzel, "docs", "index.html")
    js = os.path.join(wurzel, "docs", "app.js")
    if not (os.path.exists(html) and os.path.exists(js)):
        pruefe(False, "index.html und app.js sind da")
        return

    with open(html, encoding="utf-8") as f:
        markup = f.read()
    with open(js, encoding="utf-8") as f:
        code = f.read()

    # Die Kennung des Elements, das aria-modal="true" traegt
    modale = []
    for treffer in re.finditer(r'<div[^>]*aria-modal="true"[^>]*>', markup):
        kennung = re.search(r'id="([^"]+)"', treffer.group(0))
        if kennung:
            modale.append(kennung.group(1))

    pruefe(len(modale) >= 2, "die modalen Blaetter werden gefunden",
           "%d gefunden: %s" % (len(modale), ", ".join(modale)))

    # Beide Richtungen, getrennt gezaehlt: hinein ohne zurueck laesst
    # den Fokus im verschwundenen Blatt stehen, zurueck ohne hinein
    # ist genau der Zustand von vorher. Das Blatt wird entweder direkt
    # ueber el("...") angesprochen oder ueber eine Variable, die
    # vorher genau dieses Element geholt hat.
    uebrig = []
    for k in modale:
        namen = ['el("%s")' % k]
        kurz = re.search(r'var (\w+) = el\("%s"\)' % re.escape(k), code)
        if kurz:
            namen.append(kurz.group(1))
        auf = any(("blattFokus(%s, true)" % n) in code for n in namen)
        zu = any(("blattFokus(%s, false)" % n) in code for n in namen)
        if auf and zu:
            continue
        fehlt = "beides" if not (auf or zu) else ("Oeffnen" if not auf else "Schliessen")
        uebrig.append("%s (%s fehlt)" % (k, fehlt))

    pruefe(not uebrig, "jedes modale Blatt geht beim Oeffnen und Schliessen durch blattFokus()",
           ", ".join(uebrig) if uebrig else "")

    # Und der Helfer selbst muss beides koennen: hinein und zurueck
    pruefe('document.addEventListener("keydown", blattTaste, true)' in code,
           "Tab bleibt im offenen Blatt")
    pruefe("blattZurueck.focus()" in code,
           "nach dem Schliessen geht der Fokus zurueck")


def test_spielschluessel():
    """Der Schluessel eines Spiels entsteht ueberall gleich.

    Ein Spiel wird ueber "beginn|paarung" angesprochen - aber nur, wenn
    es keine Kennung mitbringt. Bei einem verlegten Spiel haelt die
    Registratur die alte Kennung fest, waehrend "beginn" schon die neue
    Zeit traegt. Wer sich den Schluessel selbst zusammenbaut, bekommt
    dann einen anderen als der Rest der App - und dasselbe Spiel steht
    zweimal da.

    Genau das ist dreimal passiert: im Archiv (Fassung 200), in
    archiv.json (191) und im Doppelt-Finder (189). Deshalb steht hier,
    was gilt.
    """
    print("\nSpielschluessel einheitlich")
    wurzel = os.path.dirname(HIER)

    # Was sich den Schluessel bauen DARF, und warum:
    erlaubt = (
        ("kennungVon", "kennungVon() ist die Quelle der Wahrheit"),
        ("if (!s.id)", "legt die Kennung an, wenn sie fehlt"),
        ("schluesselVon", "Schluessel einer Aenderung, nicht eines Spiels"),
        ('z[0] + "|" + z[2]', "eingefrorene Saison - dort gibt es keine Kennung"),
    )

    gefunden, verdaechtig = 0, []
    for name in ("app.js", "mitglieder.js", "admin.js"):
        pfad = os.path.join(wurzel, "docs", name)
        if not os.path.exists(pfad):
            continue
        with open(pfad, encoding="utf-8") as f:
            zeilen = f.read().splitlines()
        for nr, zeile in enumerate(zeilen, 1):
            if not re.search(r'beginn\s*\+\s*"\|"', zeile) and 'z[0] + "|" + z[2]' not in zeile:
                continue
            gefunden += 1
            if re.search(r'id\s*\|\|', zeile):
                continue
            if any(marke in zeile for marke, _ in erlaubt):
                continue
            verdaechtig.append("%s:%d %s" % (name, nr, zeile.strip()[:70]))

    pruefe(gefunden >= 5, "die Stellen werden gefunden", "%d gefunden" % gefunden)
    pruefe(not verdaechtig,
           "jeder Spielschluessel nimmt erst die Kennung",
           "; ".join(verdaechtig) if verdaechtig else "")


def test_statistik_zaehlt_einmal():
    """Die Statistik zaehlt Spiele, nicht Historien-Eintraege.

    Gemeldet: im Archiv stehen 13 Spiele, die Liste darunter zeigt 12.
    Die Historie ist nach Quelle geschluesselt, und zwei Quellen
    koennen dasselbe Spiel meinen - nach einer Verlegung, oder weil
    der Betreiber sie ueber "Doppelte Spiele" zusammengelegt hat. Die
    Kachelzahl zaehlte beide, die Liste fuehrte sie ueber die Kennung
    zu einer Zeile zusammen.

    Dieselbe Verwechslung wie in den Fassungen 189, 191 und 200.
    """
    print("\nStatistik zaehlt Spiele, nicht Eintraege")
    from datetime import datetime

    B = "U17 I: Heim - Gast"
    PAARUNG = "Heim \u2013 Gast"
    STAND = datetime.fromisoformat("2026-10-29T12:00:00+01:00")
    WER = E.personen_schluessel("Mustermann, Filip")

    def eintrag(iso):
        return {"beginn": iso, "begegnung": B, "liga": "U17 I",
                "paarung": PAARUNG, "halle": "Eishalle",
                "besetzung": {"(L)SR": ["Mustermann, Filip"]}}

    frueh = "2026-10-25T08:30:00+02:00"
    spaet = "2026-10-25T09:30:00+02:00"
    historie = {frueh + "|" + B: eintrag(frueh), spaet + "|" + B: eintrag(spaet)}

    # Der Betreiber hat die spaetere Fassung auf die fruehere gelegt.
    reg = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {},
           "zusammen": {spaet + "|" + PAARUNG: frueh + "|" + PAARUNG}}

    werte, _ = E.statistik_aus_historie(historie, STAND, reg)
    s = werte[WER]
    ids = [z["id"] for z in s["spiele_saison"]]

    pruefe(s["gesamt"] == 1, "zusammengelegte Eintraege zaehlen einmal",
           "gesamt ist %r" % s["gesamt"])
    pruefe(len(set(ids)) == 1, "und tragen dieselbe Kennung",
           "ids sind %r" % sorted(set(ids)))
    # Die Liste behaelt beide Zeilen - welche gilt, entscheidet die App
    # beim Zusammenfuehren, sie hat die vollstaendigeren Angaben.
    pruefe(len(ids) == 2, "die Liste fuehrt beide Zeilen", "sind %d" % len(ids))

    # Was mitzaehlt, muss auch mitzaehlen: Rollen, Ligen, Hallen,
    # Wochentage und die Saisonzahl haengen an derselben Schleife.
    pruefe(sum(s["rollen"].values()) == 1, "die Rollen zaehlen einmal",
           repr(dict(s["rollen"])))
    pruefe(sum(s["ligen"].values()) == 1, "die Ligen auch", repr(dict(s["ligen"])))
    pruefe(sum(s["hallen"].values()) == 1, "die Hallen auch", repr(dict(s["hallen"])))
    pruefe(sum(s["wochentage"].values()) == 1, "die Wochentage auch",
           repr(dict(s["wochentage"])))
    pruefe(s["saison"] == 1, "und die Saisonzahl", "ist %r" % s["saison"])

    # Zwei wirklich verschiedene Spiele bleiben zwei - sonst waere die
    # Pruefung oben auch gruen, wenn alles zu einem zusammenfiele.
    anderes = "2026-10-26T18:00:00+02:00"
    h2 = dict(historie)
    h2[anderes + "|BL: A - B"] = {"beginn": anderes, "begegnung": "BL: A - B",
                                  "liga": "BL", "paarung": "A \u2013 B",
                                  "halle": "Andere Halle",
                                  "besetzung": {"(L)SR": ["Mustermann, Filip"]}}
    werte2, _ = E.statistik_aus_historie(h2, STAND, reg)
    pruefe(werte2[WER]["gesamt"] == 2, "zwei verschiedene Spiele bleiben zwei",
           "gesamt ist %r" % werte2[WER]["gesamt"])

    # Ohne Registratur gibt es nichts zusammenzufuehren - dann zaehlen
    # zwei Eintraege auch zwei.
    werte3, _ = E.statistik_aus_historie(historie, STAND, None)
    pruefe(werte3[WER]["gesamt"] == 2,
           "ohne Registratur bleibt es bei zwei Eintraegen",
           "gesamt ist %r" % werte3[WER]["gesamt"])

    # Die Zaehlung darf die Registratur nicht veraendern: beim Zaehlen
    # laufen auch alte Saisons durch, und die gehoeren nicht als neue
    # Kennungen in die Datenbank.
    reg2 = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {}, "zusammen": {}}
    E.statistik_aus_historie(historie, STAND, reg2)
    pruefe(not reg2["neu"], "die Zaehlung traegt nichts in die Registratur ein",
           "%d Eintraege" % len(reg2["neu"]))


def test_archivkennung():
    """Die Saisonlisten in archiv.json tragen die Kennung.

    Ohne sie faellt der Mitgliederbereich auf "beginn|paarung" zurueck -
    bei einem verlegten Spiel also auf die alte Zeit. Dann steht dasselbe
    Spiel in der Abrechnung zweimal, und weder das Zusammenfuehren in der
    Datenbank noch der Doppelt-Finder kommen dagegen an: beide kennen
    diese Datei nicht. Genau so ist das U17-Spiel mit 08:30 und 09:30
    dreimal zurueckgekommen.
    """
    print("\nKennung in archiv.json")
    E = esrw_ical_modul()
    from datetime import datetime as _dt, timedelta as _td, timezone as _tz
    STAND = _dt(2026, 10, 21, 12, 0, tzinfo=_tz.utc)

    B = "U17 I: ESC Dresden - Eisloewen U17"
    PAARUNG = "ESC Dresden - Eisloewen U17"
    alt = "2026-10-20T08:30:00+02:00"
    neu = "2026-10-20T09:30:00+02:00"
    app_alt = alt + "|" + PAARUNG
    app_neu = neu + "|" + PAARUNG

    def eintrag(beginn):
        return {"beginn": beginn, "begegnung": B, "paarung": PAARUNG,
                "liga": "U17 I", "halle": "Arena",
                "besetzung": {"(L)SR": ["Mustermann, Filip"]}}

    def listen(historie, reg):
        stats, _ = E.statistik_aus_historie(historie, STAND, reg)
        schluessel = E.personen_schluessel("Mustermann, Filip")
        return stats[schluessel]["spiele_saison"]

    # Ohne Registratur bleibt es bei beginn|paarung - aber das Feld muss da sein.
    zeilen = listen({E.spiel_id(neu, B): eintrag(neu)}, None)
    pruefe(len(zeilen) == 1 and zeilen[0].get("id") == app_neu,
           "jede Zeile traegt eine Kennung",
           "ist %r" % (zeilen[0].get("id") if zeilen else None))

    # Mit Registratur gilt die festgehaltene Kennung, auch wenn der
    # Eintrag auf einer anderen Zeit steht - das ist der verlegte Fall.
    reg = {"bekannt": {E.spiel_id(neu, B): app_alt}, "neu": [], "merkmal": {},
           "fortsetzung": {}, "zusammen": {}}
    zeilen = listen({E.spiel_id(neu, B): eintrag(neu)}, reg)
    pruefe(zeilen[0].get("id") == app_alt,
           "die Registratur schlaegt beginn|paarung",
           "ist %r" % zeilen[0].get("id"))

    # Und was der Betreiber zusammengelegt hat, zaehlt: beide Eintraege
    # muessen dieselbe Kennung bekommen, sonst steht das Spiel zweimal da.
    reg = {"bekannt": {E.spiel_id(alt, B): app_alt, E.spiel_id(neu, B): app_neu},
           "neu": [], "merkmal": {}, "fortsetzung": {},
           "zusammen": {app_alt: app_neu}}
    zeilen = listen({E.spiel_id(alt, B): eintrag(alt),
                     E.spiel_id(neu, B): eintrag(neu)}, reg)
    kennungen = {z["id"] for z in zeilen}
    pruefe(len(zeilen) == 2 and kennungen == {app_neu},
           "zusammengefuehrte Eintraege bekommen dieselbe Kennung",
           "sind %r" % sorted(kennungen))

    # Eingefrorene Saisons tragen ihre Paarung auf der Platte; die
    # Registratur kennt sie nicht mehr, spiel_zusammen muss trotzdem gelten.
    alt_eintrag = eintrag(alt)
    alt_eintrag["eingefroren"] = True
    reg = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {},
           "zusammen": {app_alt: app_neu}}
    zeilen = listen({"egal": alt_eintrag}, reg)
    pruefe(zeilen[0].get("id") == app_neu,
           "auch eine eingefrorene Saison folgt dem Zusammenfuehren",
           "ist %r" % zeilen[0].get("id"))


def test_verlegt():
    """Ein verlegtes Spiel ist geaendert, nicht entfallen und neu.

    spiel_id() haengt am rohen Anstoss und am Begegnungstext. Rutscht ein
    Spiel auf eine andere Zeit oder in eine andere Halle, kommt es als
    neue Quelle an und die alte verschwindet - ohne Paarung galt es als
    entfallen plus neu. Im Kalender verschwand der Termin und ein anderer
    kam, in "Aenderungen" stand es zweimal, und die Abrechnung verlor
    ihren Eintrag.
    """
    print("\nVerlegte Spiele")
    E = esrw_ical_modul()
    venues = json.load(open(os.path.join(os.path.dirname(HIER), "venues.json"), encoding="utf-8"))
    from datetime import datetime as _dt, timedelta as _td, timezone as _tz
    MEZ = _tz(_td(hours=2))

    B = "U15 RLA: Iserlohner EC - Krefelder EV"
    alt_zeit = _dt(2026, 11, 4, 18, 30, tzinfo=MEZ)

    # Der Lauf von heute; "gesehen" ist, wann ein Spiel zuletzt auf der
    # Seite stand. Kandidat fuer eine Verlegung ist nur, was seit dem
    # letzten Lauf verschwunden ist - deshalb gehoert beides dazu.
    STAND = _dt(2026, 11, 2, 12, 0, tzinfo=_tz.utc)
    GESTERN = "2026-11-01"
    LANGE_HER = "2026-09-20"

    def reg_mit(*eintraege):
        """Registratur und Historie mit bekannten Spielen.

        Jeder Eintrag ist (beginn, begegnung) oder (beginn, begegnung,
        zuletzt_gesehen).
        """
        r = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {}}
        hist = {}
        for e in eintraege:
            beginn, begegnung = e[0], e[1]
            gesehen = e[2] if len(e) > 2 else GESTERN
            q = E.spiel_id(beginn.isoformat(), begegnung)
            r["bekannt"][q] = beginn.isoformat() + "|app"
            r["merkmal"][q] = {"begegnung": begegnung, "beginn": beginn.isoformat()}
            hist[q] = {"beginn": beginn.isoformat(), "begegnung": begegnung,
                       "zuletzt_gesehen": gesehen}
        return r, hist

    def paare(r, hist, spiele):
        return E.kennungen_paaren(r, spiele, venues, hist, STAND)

    def spiel(beginn, begegnung=B):
        return {"start": beginn, "begegnung": begegnung,
                "besetzung": {"HSR": [], "(L)SR": ["Alt, Anton"]}}

    alt_quelle = E.spiel_id(alt_zeit.isoformat(), B)

    # --- andere Uhrzeit --------------------------------------------------
    neu_zeit = alt_zeit.replace(hour=19, minute=0)
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(neu_zeit)])
    pruefe(len(f) == 1, "andere Uhrzeit: als Fortsetzung erkannt", str(f))
    pruefe(E.quelle_fuer(r, neu_zeit.isoformat(), B) == alt_quelle,
           "und behaelt die Kennung von vorher")
    pruefe(E.kennung_fuer(r, neu_zeit.isoformat(), B, "neuer-vorschlag")
           == alt_zeit.isoformat() + "|app",
           "also auch die App-Kennung - Abrechnung und Notizen bleiben dran")

    # --- anderer Tag -----------------------------------------------------
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(alt_zeit + _td(days=2))])
    pruefe(len(f) == 1, "anderer Tag: als Fortsetzung erkannt", str(f))

    # --- andere Halle: der Ort steht im Begegnungstext -------------------
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(alt_zeit, B + " in Essen !!!")])
    pruefe(len(f) == 1, "andere Halle: als Fortsetzung erkannt", str(f))

    # --- ZWEIMAL verlegt: der gemeldete Fehler ---------------------------
    # "U17 RL: Herner EV - Herforder EV" am 25.10. lief 07:30 -> 08:30 ->
    # 09:30. Beim zweiten Mal zaehlte die laengst erledigte 07:30 als
    # zweiter Kandidat mit, die Eindeutigkeit scheiterte, und es entstand
    # ein zweites Spiel - in der Abrechnung zweimal dasselbe, unter
    # Aenderungen "NEU" plus "ABGESETZT".
    # Jetzt ist Kandidat nur, was seit dem letzten Lauf verschwunden ist.
    vorvorige = alt_zeit.replace(hour=17, minute=30)
    r, hi = reg_mit((vorvorige, B, LANGE_HER), (alt_zeit, B, GESTERN))
    f = paare(r, hi, [spiel(neu_zeit)])
    pruefe(len(f) == 1, "zweimal verlegt: trotzdem erkannt", str(f))
    pruefe(f.get(E.spiel_id(neu_zeit.isoformat(), B)) == alt_quelle,
           "und zwar auf die zuletzt gesehene Zeit, nicht auf die alte")

    # --- das alte Spiel steht noch auf der Seite -------------------------
    # Dann ist das neue ein zweites Spiel, keine Verlegung.
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(alt_zeit), spiel(neu_zeit)])
    pruefe(not f, "altes Spiel noch da: nicht gepaart", str(f))

    # --- nicht eindeutig: zwei Verschwundene, einer kommt zurueck --------
    # Doppelansetzung wie am 03.10.2026, beide seit gestern weg. Welches
    # der beiden es ist, laesst sich nicht entscheiden - dann lieber neu
    # als falsch zugeordnet.
    zweit = alt_zeit.replace(hour=11)
    r, hi = reg_mit((alt_zeit, B), (zweit, B))
    f = paare(r, hi, [spiel(neu_zeit)])
    pruefe(not f, "zwei frische Kandidaten: nicht geraten", str(f))

    # --- zu weit weg: Rueckrunde, nicht Verlegung ------------------------
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(alt_zeit + _td(days=90))])
    pruefe(not f, "drei Monate spaeter: nicht gepaart", str(f))

    # --- andere Paarung: einfach ein neues Spiel -------------------------
    r, hi = reg_mit((alt_zeit, B))
    f = paare(r, hi, [spiel(neu_zeit, "U15 RLA: Herner EV - EV Duisburg")])
    pruefe(not f, "andere Paarung: nicht gepaart", str(f))

    # --- der Aenderungstext nennt den alten Termin ----------------------
    # Frueher verglich beschreibe_aenderung() nur die Uhrzeit; ein Spiel,
    # das den Tag wechselt und zur selben Zeit anfaengt, hiess damit nur
    # "Angaben angepasst".
    vorher = {"titel": "SR · Iserlohner EC – Krefelder EV",
              "ort": "Eissporthalle am Seilersee, Seilersee 1",
              "treffpunkt": alt_zeit.isoformat()}
    jetzt = {"titel": "SR · Iserlohner EC – Krefelder EV",
             "ort": "Eissporthalle am Seilersee, Seilersee 1",
             "treffpunkt": alt_zeit + _td(days=2), "rolle": "SR"}
    text = E.beschreibe_aenderung(vorher, jetzt)
    pruefe("Termin" in text and "angepasst" not in text,
           "anderer Tag steht im Aenderungstext", text)
    jetzt2 = dict(jetzt, treffpunkt=alt_zeit.replace(hour=19))
    text2 = E.beschreibe_aenderung(vorher, jetzt2)
    pruefe("18:30" in text2, "andere Uhrzeit steht im Aenderungstext", text2)


def test_abgesetzt():
    """Von esrw.de abgesetzte Spiele fallen aus der Historie.

    "Essen gegen Maedchen" am Sa. 14.11. stand nach Fassung 279 weiter in
    Abrechnung und Archiv: die Historie behielt es, und archiv_in_db()
    stempelte die Zeile stuendlich neu."""
    print("\nAbgesetzte Spiele")
    def e(beginn, zuletzt, paarung):
        return {"beginn": beginn, "begegnung": "Liga: " + paarung, "liga": "Liga",
                "paarung": paarung, "halle": "", "besetzung": {}, "zuletzt_gesehen": zuletzt}
    h = {
        "gespielt1": e("2026-11-14T11:00:00+01:00", "2026-11-17", "X - Y"),
        "gespielt2": e("2026-11-14T18:00:00+01:00", "2026-11-17", "Z - W"),
        "vorher": e("2026-11-14T13:00:00+01:00", "2026-11-12", "Essen - Maedchen"),
        "amTag": e("2026-11-14T15:00:00+01:00", "2026-11-14", "Q - R"),
        "kommt": e("2026-11-21T11:00:00+01:00", "2026-11-17", "K - L"),
        # Workflow-Ausfall: alle Spiele vom 07.11. zuletzt am 06.11. gesehen
        "ausfall1": e("2026-11-07T11:00:00+01:00", "2026-11-06", "M - N"),
        "ausfall2": e("2026-11-07T18:00:00+01:00", "2026-11-06", "O - P"),
        "einzeln": e("2026-11-10T19:00:00+01:00", "2026-11-09", "Einzel - Spiel"),
        "ohneDatum": {"beginn": "2026-11-14T12:00:00+01:00", "paarung": "Alt - Eintrag"},
    }
    weg = dict(E.abgesetzte_entfernen(h))
    pruefe("vorher" in weg, "vor dem Spieltag zuletzt gesehen, Geschwister spaeter: abgesetzt")
    pruefe("amTag" in weg, "am Spieltag zuletzt gesehen, Geschwister spaeter: abgesetzt")
    pruefe("gespielt1" in h and "gespielt2" in h, "gespielte Spiele bleiben")
    pruefe("kommt" in h, "kommendes Spiel bleibt")
    pruefe("ausfall1" in h and "ausfall2" in h,
           "Workflow-Ausfall: alle Spiele des Tages gleich alt - nichts entfernt")
    pruefe("einzeln" in h, "einziges Spiel des Tages: ohne Vergleich kein Urteil")
    pruefe("ohneDatum" in h, "alter Eintrag ohne zuletzt_gesehen bleibt")
    pruefe(len(weg) == 2, "genau die zwei abgesetzten", str(sorted(weg)))

    # Sofort: im Zeitraum der heutigen Liste, aber nicht dabei.
    von = datetime(2026, 11, 1, tzinfo=timezone.utc)
    bis = datetime(2026, 11, 30, tzinfo=timezone.utc)
    h2 = {"da%d" % i: e("2026-11-%02dT18:00:00+01:00" % (10 + i), "2026-11-18", "A%d - B" % i) for i in range(8)}
    h2["verlegt"] = e("2026-11-25T18:00:00+01:00", "2026-11-17", "Alt - Zeit")
    h2["frueher"] = e("2026-10-01T18:00:00+02:00", "2026-10-03", "Vor - Zeitraum")
    gesehen = {"da%d" % i for i in range(8)}
    weg2 = dict(E.abgesetzte_entfernen(h2, gesehen, von, bis))
    pruefe("verlegt" in weg2, "im Zeitraum, nicht auf der Liste: sofort weg")
    pruefe("frueher" in h2, "vor dem Zeitraum: bleibt (esrw.de zeigt es nicht mehr)")
    pruefe(all(("da%d" % i) in h2 for i in range(8)), "alles auf der Liste bleibt")
    # Fehlt zu viel, stimmt eher die Seite nicht.
    h3 = {"da%d" % i: e("2026-11-%02dT18:00:00+01:00" % (10 + i), "2026-11-18", "A%d - B" % i) for i in range(8)}
    weg3 = dict(E.abgesetzte_entfernen(h3, {"da0", "da1"}, von, bis))
    pruefe(not weg3 and len(h3) == 8, "6 von 8 fehlen: Seite verdaechtig, nichts entfernt")

    # Waisen im Archiv: nur ohne Eigenes, nie von Hand angelegte.
    pruefe(not E.eintrag_eigen({"km": 52.3, "verguetung": 85, "herkunft": {"km": "route", "verguetung": "ordnung"}}),
           "nur von der App eingetragen: nichts Eigenes")
    pruefe(E.eintrag_eigen({"km": 52.3, "verguetung": 85, "herkunft": {"km": "route"}}),
           "Verguetung von Hand: Eigenes")
    pruefe(E.eintrag_eigen({"bezahlt": "2026-11-01"}), "bezahlt: Eigenes")
    pruefe(E.eintrag_eigen({"notiz": "Halle zu"}), "Notiz: Eigenes")
    pruefe(not E.eintrag_eigen({"notiz": "  ", "belege": []}), "leere Notiz, keine Belege: nichts")
    # "Alle Spiele im Archiv erhalten" (19.11.): was nach seinem Spieltag
    # noch gesehen wurde, nimmt keine Regel weg - auch wenn es heute fehlt.
    h4 = {"da%d" % i: e("2026-11-%02dT18:00:00+01:00" % (10 + i), "2026-11-18", "A%d - B" % i) for i in range(8)}
    h4["gespielt"] = e("2026-11-12T18:00:00+01:00", "2026-11-14", "Wurde - Gespielt")
    weg4 = dict(E.abgesetzte_entfernen(h4, {"da%d" % i for i in range(8)}, von, bis))
    pruefe("gespielt" in h4 and not weg4, "gespielt und heute nicht in der Liste: bleibt")
    pruefe(E.gespielt(e("2026-11-12T18:00:00+01:00", "2026-11-13", "X")), "am Tag danach gesehen: gespielt")
    pruefe(not E.gespielt(e("2026-11-12T18:00:00+01:00", "2026-11-12", "X")), "nur am Spieltag gesehen: nicht bestaetigt")

    jetzt = datetime(2026, 11, 19, 12, 0, tzinfo=timezone.utc)
    geschrieben = {"neu": ("2026-11-14T18:00:00+01:00", "Essen – Iserlohn")}
    zeilen = [{"kennung": "neu", "beginn": "2026-11-14T17:00:00+00:00", "paarung": "Essen – Iserlohn"},
              # alte Kennung desselben Spiels: Nachfolger da, darf weg
              {"kennung": "alt", "beginn": "2026-11-14T17:30:00+00:00", "paarung": "Essen - Iserlohn"},
              {"kennung": "altMitGeld", "beginn": "2026-11-14T17:30:00+00:00", "paarung": "Essen - Iserlohn"},
              # vergangen, ohne Nachfolger: koennte das einzige Zeugnis sein
              {"kennung": "einzig", "beginn": "2026-10-03T16:00:00+00:00", "paarung": "Nur - Hier"},
              # kommend und nicht mehr geschrieben: weg
              {"kennung": "kommt", "beginn": "2026-11-28T17:00:00+00:00", "paarung": "Spaeter - Spiel"},
              {"kennung": "hand", "manuell": True, "beginn": "2026-11-28T17:00:00+00:00", "paarung": "X - Y"}]
    loe, beh = E.waisen_waehlen(zeilen, geschrieben, {"altMitGeld"}, jetzt)
    pruefe(sorted(loe) == ["alt", "kommt"], "geloescht: alte Kennung mit Nachfolger, kommende Waise", str(loe))
    pruefe(beh == ["altMitGeld"], "Waise mit Eigenem bleibt fuer die Pflege", str(beh))
    pruefe("einzig" not in loe, "vergangene Waise ohne Nachfolger bleibt im Archiv")
    pruefe("hand" not in loe, "von Hand angelegt: nie geloescht")
    # Ohne Filter schickt tabelle_loeschen nie ein DELETE
    pruefe(E.tabelle_loeschen("spiele_archiv") is False, "ohne Filter kein DELETE")
    # Ohne Zugang zur Datenbank gilt eine neue Spalte als nicht da - der
    # Upsert schickt sie dann nicht mit.
    alt = (os.environ.pop("SUPABASE_URL", None), os.environ.pop("SUPABASE_SERVICE_KEY", None))
    try:
        pruefe(E.spalte_da("spiele_archiv", "gesehen_bis") is False, "ohne Zugang: Spalte gilt als fehlend")
    finally:
        if alt[0] is not None: os.environ["SUPABASE_URL"] = alt[0]
        if alt[1] is not None: os.environ["SUPABASE_SERVICE_KEY"] = alt[1]


def test_kalender_ablage():
    """Fassung 363: die Kalender liegen bei Supabase, nicht mehr lesbar im
    Repository. Gespielt gegen einen nachgestellten Speicher."""
    print("\nKalender-Ablage")
    import base64
    import hashlib
    import urllib.error
    alt_schluessel, alt_ablage = E.SCHLUESSEL, E._ablage
    alt_umgebung = {k: os.environ.get(k) for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY")}
    try:
        E.SCHLUESSEL = base64.b64decode("UFJPQkUtU0NITFVFU1NFTC0zMi1CWVRFUy1MQU5HISE=")
        # Dieselben Werte stehen in test_spielplan.js - rechnen beide Seiten
        # verschieden, zeigt die App auf einen Kalender, den es nicht gibt.
        pruefe(E.kalender_datei("probe-person") == "24e510a1c0cc0f35f5ed4f31e4afce22.ics", "Name der Kalenderdatei")
        pruefe(E.kalender_datei("familie:probe-person") == "26e65bd417960b8cbdea2b45e7a1642f.ics", "Name des Familienkalenders")

        for k in alt_umgebung:
            os.environ.pop(k, None)
        pruefe(E.kalender_ablegen({"a.ics": "x"}) is None, "ohne Zugang passiert nichts")
        os.environ["SUPABASE_URL"] = "https://beispiel.invalid"
        os.environ["SUPABASE_SERVICE_KEY"] = "x"
        speicher, stand = {}, {"bucket": False}

        def nachgestellt(methode, pfad, daten=None, kopf=None):
            if pfad == "bucket/kalender" and not stand["bucket"]:
                raise urllib.error.HTTPError(pfad, 404, "fehlt", {}, None)
            if pfad == "bucket":
                stand["bucket"] = daten["public"] is True
            elif pfad.startswith("object/list/"):
                namen = sorted(speicher)[daten["offset"]:daten["offset"] + daten["limit"]]
                return [{"name": n, "metadata": {"eTag": '"%s"' % hashlib.md5(speicher[n]).hexdigest()}} for n in namen]
            elif methode == "POST":
                speicher[pfad.split("/")[-1]] = daten
            elif methode == "DELETE":
                for n in daten["prefixes"]:
                    speicher.pop(n)
            return None

        E._ablage = nachgestellt
        pruefe(E.kalender_ablegen({"a.ics": "eins", "b.ics": "zwei"}) == (2, 0) and stand["bucket"],
               "der erste Lauf legt den Ort an und laedt alles hoch")
        pruefe(E.kalender_ablegen({"a.ics": "eins", "b.ics": "zwei"}) == (0, 0), "unveraendert wird nichts hochgeladen")
        pruefe(E.kalender_ablegen({"a.ics": "neu", "c.ics": "drei"}) == (2, 1) and sorted(speicher) == ["a.ics", "c.ics"],
               "Geaendertes kommt, Ueberzaehliges geht")
        viele = {"%04d.ics" % i: str(i) for i in range(1203)}
        pruefe(E.kalender_ablegen(viele) == (1203, 2) and E.kalender_ablegen(viele) == (0, 0),
               "mehr als tausend Dateien: die Liste kommt in Seiten")
    finally:
        E.SCHLUESSEL, E._ablage = alt_schluessel, alt_ablage
        for k, w in alt_umgebung.items():
            os.environ.pop(k, None)
            if w is not None:
                os.environ[k] = w

    # Der Uebergang: bis zum Stichtag Spiele ohne Namen, danach nur der Hinweis
    an = datetime(2026, 12, 19, 18, 0, tzinfo=timezone.utc)
    termin = {"uid": "a@esrw.de", "kennung": "x", "titel": "x", "paarung": "Köln – Essen", "liga": "U13", "rolle": "HSR",
              "gespann_roh": [["Geheim, Gerda", "HSR", ""]], "aenderung": "Geheim neu dabei", "beschreibung": "Gespann: Geheim, Gerda",
              "treffpunkt": an, "anstoss": an, "ende": an + timedelta(hours=2), "ort": "Köln", "halle_name": "Köln", "vergangen": False}
    cfg, alles = {"quelle": "https://www.esrw.de/"}, dict(E.KALENDER_STANDARD, gespann=True)

    def alt(*tag):
        return E.umzugs_kalender([termin], False, cfg, datetime(*tag, tzinfo=timezone.utc), dict(alles, gespann=False))
    frueh, spaet = alt(2026, 12, 27, 20), alt(2026, 12, 28, 6)
    pruefe("Geheim" in E.baue_ics([termin], "x", cfg, an, alles), "die Probe nennt im neuen Kalender das Gespann")
    pruefe("Geheim" not in frueh and "Essen" in frueh, "alte Adresse: Spiele bis zum Stichtag, aber ohne Namen")
    pruefe("Essen" not in spaet and spaet.count("BEGIN:VEVENT") == 1 and "umgezogen" in spaet, "alte Adresse: danach nur noch der Hinweis")
    pruefe(spaet == alt(2027, 2, 1), "der Hinweis aendert sich nicht von Tag zu Tag")
    pruefe(all(len(z.encode("utf-8")) <= 75 for z in frueh.split("\r\n")) and frueh.endswith("END:VEVENT\r\nEND:VCALENDAR\r\n"),
           "alte Adresse: gueltige Kalenderdatei")

    wurzel = os.path.dirname(HIER)
    with open(os.path.join(wurzel, "docs", "app.js"), encoding="utf-8") as f:
        app = f.read()
    pruefe(E.UMZUG_BIS.isoformat() == "2026-12-27" and "new Date(2026, 11, 28)" in app and "27. Dezember" in app, "die App nennt denselben Stichtag")
    with open(os.path.join(wurzel, "supabase", "schema.sql"), encoding="utf-8") as f:
        regeln = re.findall(r"create policy [^;]*on storage\.objects[^;]*;", f.read())
    pruefe(len(regeln) >= 9 and all(re.search(r"bucket_id = '(belege|dokumente|rueckmeldungen|daten)'", r) for r in regeln),
           "keine Regel, mit der sich die Kalender auflisten lassen", "(%d Regeln)" % len(regeln))
    with open(os.path.join(wurzel, "esrw_ical.py"), encoding="utf-8") as f:
        quelle = f.read()
    pruefe('feed_name("alle"' not in quelle and "Alle Spiele (ESRW)" not in quelle, "kein Kalender mit den Spielen aller")


def test_nichts_still():
    """Ein Knopf, der etwas loescht oder sperrt, fragt nach dem Fehler. Bis
    2.06 zeichneten vierzehn Stellen einfach neu: lehnte der Server ab, stand
    die Zeile kommentarlos wieder da ("sperren" war eine davon)."""
    print("\nLoeschen und Aendern melden Fehler")
    import io
    ordner = os.path.join(os.path.dirname(HIER), "docs")
    # Aufraeumen im Hintergrund: hier hat niemand etwas angetippt
    leise = ("push_abos", "papierkorb", '"einsaetze").update({ bezahlt', "mitfahrt_zusagen")
    still = []
    for datei in ("mitglieder.js", "admin.js", "portal.js"):
        with io.open(os.path.join(ordner, datei), encoding="utf-8") as f:
            for nr, zeile in enumerate(f, 1):
                if re.search(r"\.(delete|update)\((?:(?!\.then\().)*\)\.then\(function \(\) \{", zeile) and not any(x in zeile for x in leise) \
                        and ".then(ok)" not in zeile:
                    still.append("%s:%d" % (datei, nr))
    pruefe(not still, "keine Stelle verschluckt den Fehler", ", ".join(still))


def test_doppelte_namen():
    """Zwei Funktionen oder Variablen gleichen Namens auf der obersten Ebene
    einer Datei: die zweite gewinnt ueberall, node --check sagt nichts.
    Schon zweimal passiert: offeneRechnungen (bis 284, zwei Funktionen) und
    nachreichenLaeuft (bis 364, zwei Merker fuer zwei Ablaeufe)."""
    print("\nDoppelte Namen in docs/*.js")
    import io
    ordner = os.path.join(os.path.dirname(HIER), "docs")
    for datei in sorted(os.listdir(ordner)):
        if not datei.endswith(".js"):
            continue
        with io.open(os.path.join(ordner, datei), encoding="utf-8") as f:
            text = f.read()
        # Genau zwei Leerzeichen: die Ebene direkt in der Huelle der Datei
        namen = re.findall(r"^  (?:async )?function ([A-Za-z_$][\w$]*)", text, re.M)
        namen += re.findall(r"^  var ([A-Za-z_$][\w$]*)", text, re.M)
        doppelt = sorted({n for n in namen if namen.count(n) > 1})
        pruefe(not doppelt, datei + ": jeder Name einmal", ", ".join(doppelt))


def test_feste_stufen():
    """Fassung 369: Schrift in sieben, Ecken in vier Stufen. Davor lagen acht
    Namen und rund dreissig freie Werte dazwischen. Wer hier anschlaegt,
    nimmt --s-... oder --radius-... statt einer Zahl; die Ausnahmen unten
    haben je einen Grund."""
    print("\nFeste Stufen fuer Schrift und Ecken")
    import io
    with io.open(os.path.join(os.path.dirname(HIER), "docs", "index.html"), encoding="utf-8") as f:
        css = f.read()
    css = re.sub(r"/\*.*?\*/", "", css[css.index("<style"):css.index("</style>")], flags=re.S)
    # Grosse Zahlen, Zeichen in Extras, Druck, grosse Handyschrift, und
    # .wk-spiel: "17:00" muss bei 320 px in ein Siebtel der Breite
    frei = re.compile(r"\.(held|frage|rb-|tafel|scanner|abz-(zeichen|vorschau)|steckbrief-zahl|saison-zu|kal-blatt"
                      r"|bogen|wk-spiel|mg-weitere-zeile|zahl b)|als-tickets|data-grosstext|data-schrift|^body$|^html$")
    schrift, ecken = [], []
    for sel, regel in re.findall(r"([^{}]*)\{([^{}]*)\}", css):
        sel = sel.strip()
        for w in re.findall(r"font-size:\s*([\d.]+(?:rem|px|em))", regel):
            # 16 px in Feldern: darunter zoomt das iPhone beim Antippen
            if w != "16px" and not frei.search(sel):
                schrift.append(sel[-60:] + " " + w)
        for w in re.findall(r"border-radius:\s*([\d.]+)px\s*[;!]", regel + ";"):
            # Bis 3 px sind es duenne Balken, darueber ist es eine Ecke
            if float(w) > 3 and not re.search(r"eisbahn|tafel|tuer|schiefer|klebeband|bogen|stempel|saison-eis|als-tickets|sk-", sel):
                ecken.append(sel[-60:] + " " + w + "px")
    pruefe(not schrift, "Schriftgroessen nur aus --s-...", "; ".join(schrift[:5]))
    pruefe(not ecken, "Ecken nur aus --radius-...", "; ".join(ecken[:5]))
    fehlt = sorted({v for v in re.findall(r"var\((--(?:s|radius)-[\w-]+)", css)
                    if not re.search(re.escape(v) + r"\s*:", css)})
    pruefe(not fehlt, "jede benutzte Stufe gibt es", ", ".join(fehlt))


def test_schema_stand():
    """Fassung 353: Datenbank, schema.sql und App muessen denselben Stand
    nennen - sonst meldet der Adminbereich einen Rueckstand, den es nicht
    gibt, oder verschweigt einen echten."""
    print("\nSchema-Stand")
    import io
    with io.open(os.path.join(os.path.dirname(HIER), "supabase", "schema.sql"), encoding="utf-8") as f:
        schema = f.read()
    with io.open(os.path.join(os.path.dirname(HIER), "docs", "mitglieder.js"), encoding="utf-8") as f:
        mg = f.read()
    abschnitte = [int(n) for n in re.findall(r"^-- v(\d+):", schema, re.M)]
    gesetzt = re.findall(r"^select public\.schema_stand_setzen\((\d+)\);", schema, re.M)
    soll = re.search(r"var SCHEMA_SOLL = (\d+);", mg)
    pruefe(bool(abschnitte) and bool(gesetzt) and bool(soll), "Abschnitte, Stand und SCHEMA_SOLL gefunden")
    if not (abschnitte and gesetzt and soll):
        return
    hoechster = max(abschnitte)
    pruefe(int(gesetzt[-1]) == hoechster, "letzter Abschnitt setzt seinen Stand",
           "v%d, gesetzt %s" % (hoechster, gesetzt[-1]))
    pruefe(int(soll.group(1)) == hoechster, "SCHEMA_SOLL = hoechster Abschnitt",
           "v%d, SCHEMA_SOLL %s" % (hoechster, soll.group(1)))
    pruefe(schema.rstrip().endswith("select public.schema_stand_setzen(%d);" % hoechster),
           "die Datei endet mit dem Setzen des Standes")
    pruefe(sorted(int(g) for g in gesetzt) == [int(g) for g in gesetzt], "Staende steigen nur")


def test_probe_zeile():
    """Fassung 353: was die Probe nach probe_lauf meldet."""
    print("\nProbe meldet ihr Ergebnis")
    import sicherung_probe as sp
    z = sp.probe_zeile(True, "2026-12-06.json.bin", 38, 12345, [])
    pruefe(z == {"ok": True, "sicherung": "2026-12-06.json.bin", "tabellen": 38, "zeilen": 12345, "befunde": []},
           "gruene Zeile", str(z))
    viele = ["x" * 400] + ["b%d" % i for i in range(40)]
    z = sp.probe_zeile(False, None, 0, 0, viele)
    pruefe(len(z["befunde"]) == 31 and z["befunde"][-1].startswith("... und 11 weitere"), "Befunde gekappt",
           str(len(z["befunde"])))
    pruefe(len(z["befunde"][0]) == 302, "ein Befund hoechstens 300 Zeichen", str(len(z["befunde"][0])))
    alt = {k: os.environ.pop(k, None) for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY")}
    try:
        pruefe(sp.melden(z) is False, "ohne Zugang wird nichts gemeldet")
    finally:
        for k, v in alt.items():
            if v is not None:
                os.environ[k] = v


def test_saison_probe():
    """Version 1.55: der Trockenlauf findet einen kaputten Wechsel und laesst
    den echten Ordner in Ruhe."""
    print("\nSaisonwechsel: Trockenlauf")
    import contextlib
    import io as _io
    import saison_probe as P
    jetzt = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)
    historie, berichte, tab = {}, [], []
    namen = ["Person%s, Probe" % c for c in "ABCDEFGH"]
    for i in range(60):
        b = (datetime(2026, 9, 5, 18, 0, tzinfo=timezone.utc) + timedelta(days=2 * i)).isoformat()
        e = {"beginn": b, "begegnung": "U15 RLB: EC Nord %d - EV Sued" % i, "liga": "U15 RLB", "paarung": "EC Nord %d - EV Sued" % i,
             "halle": "Halle", "besetzung": {"HSR": [], "(L)SR": [namen[i % 8], namen[(i + 1) % 8]]}}
        historie[E.spiel_id(b, e["begegnung"])] = e
        berichte.append({"liga": "U15 RLB", "beginn": b, "tore_heim": 2, "tore_gast": 1})
    for t in range(6):
        tab.append({"saison": "2026/27", "liga": "U15 RLB", "team": "T%d" % t, "sp": 20})
    personen = [{"schluessel": E.personen_schluessel(n), "slug": E.slug_aus(n)} for n in namen]
    daten = {"liga_tabellen": tab, "spiel_berichte": berichte, "antrittsstaerken": [{"saison": "2026/27", "liga": "U15"}],
             "einsatz_klassen": [], "spielzeiten": [], "gebuehren_saetze": []}
    vorher, basis = json.dumps(historie, sort_keys=True), E.BASIS

    def spiele():
        with contextlib.redirect_stdout(_io.StringIO()):
            return P.durchspielen(daten, historie, personen, jetzt)
    r = spiele()
    pruefe(not r["befunde"] and r["schritte"] > 25 and r["saison"] == "2027/28", "ohne Befund durchgespielt", r)
    pruefe(json.dumps(historie, sort_keys=True) == vorher and E.BASIS == basis, "nichts veraendert")
    echt = E.einfrieren_faellig
    try:
        E.einfrieren_faellig = lambda s, j, *rest: s < j
        pruefe(any("1. Juli" in b for b in spiele()["befunde"]), "zu frueh eingefroren: faellt auf")
    finally:
        E.einfrieren_faellig = echt
    echt = E.saisonarchiv_laden
    try:
        E.saisonarchiv_laden = lambda: {}
        b = spiele()["befunde"]
        pruefe(any("Personen mit anderer Zahl" in x for x in b) and not any("Person" in x and "Probe" in x for x in b),
               "Saisondatei unlesbar: faellt auf, ohne Namen", b)
    finally:
        E.saisonarchiv_laden = echt


def test_dateien_sichern():
    """Version 1.55: Belege und Fotos, mit einer nachgestellten Ablage."""
    print("\nDateien sichern")
    import tempfile
    import dateien_sichern as D
    try:
        import cryptography  # noqa: F401
    except ImportError:
        print("  --   cryptography fehlt hier, Test laeuft im Workflow")
        return
    ablage = {"belege/u1/s 1/a.jpg": b"bild" * 50, "belege/u2/b.pdf": b"pdf", "dokumente/u1/\u00e4.pdf": b"scan", "kalender/geheim.ics": b"x"}
    rufe = []

    def holen(methode, pfad, daten=None, art=None):
        from urllib.parse import unquote
        rufe.append((methode, pfad))
        if pfad == "bucket":
            return json.dumps([{"id": i} for i in ("belege", "dokumente", "kalender")]).encode()
        if pfad.startswith("object/list/"):
            vorn = pfad[len("object/list/"):] + "/" + (daten["prefix"] + "/" if daten["prefix"] else "")
            namen = {}
            for k in ablage:
                if k.startswith(vorn):
                    rest = k[len(vorn):].split("/")
                    namen[rest[0]] = None if len(rest) > 1 else "id"
            return json.dumps([{"name": n, "id": i} for n, i in sorted(namen.items())]).encode()
        name = unquote(pfad[len("object/"):])
        if methode == "POST":
            ablage[name] = daten
            return b"{}"
        if name not in ablage:
            raise OSError("weg")
        return ablage[name]
    k, gross = os.urandom(32), D.TEIL_BYTES
    with tempfile.TemporaryDirectory() as tmp:
        try:
            D.TEIL_BYTES = 150
            pruefe(D.sichern(tmp, k, holen) == (3, 207, 0), "drei Dateien, keine Kalender")
            pruefe(len(os.listdir(tmp)) == 2, "in Teilen", os.listdir(tmp))
            pruefe(not any("kalender/" in p for _m, p in rufe) and all(m != "POST" or "list" in p for m, p in rufe), "nur gelesen, Kalender nie angefasst")
            roh = b"".join(open(os.path.join(tmp, n), "rb").read() for n in os.listdir(tmp))
            pruefe(b"a.jpg" not in roh and b"bild" not in roh, "kein Name und kein Inhalt lesbar")
            alt = ablage.pop("belege/u1/s 1/a.jpg")
            ablage["belege/u2/b.pdf"] = b"neuer"
            pruefe(D.zurueck(tmp, k, False, holen) == 1 and "belege/u1/s 1/a.jpg" not in ablage, "Probelauf schreibt nichts")
            pruefe(D.zurueck(tmp, k, True, holen) == 1 and ablage["belege/u1/s 1/a.jpg"] == alt and ablage["belege/u2/b.pdf"] == b"neuer",
                   "Fehlendes kommt zurueck, Vorhandenes bleibt")
        finally:
            D.TEIL_BYTES = gross


def test_push_dokumente():
    """Version 2.22: neues Dokument am Spiel ans uebrige Gespann."""
    print("\nPush: Dokument am Spiel")
    import push_senden as P
    prof = {"a": {"slug": "eins", "admin": True}, "b": {"slug": "zwei"}, "c": {"slug": "drei", "einstellungen": {"pushdokument": "0"}}, "d": {"slug": "vier", "admin": True}}
    z = {"user_id": "a", "slug": "eins", "name": "Muster, Eins", "kennung": "k|A - B", "paarung": "A - B", "art": "spielbericht",
         "angelegt": "2027-01-01T20:00:00+00:00", "gespann": ["eins", "zwei", "drei", "vier", "fremd"]}
    r = P.dokument_nachrichten([z], prof, {}, True)
    pruefe(sorted(r) == ["b", "d"], "alle im Gespann, nicht der Absender, nicht wer es abgeschaltet hat", str(sorted(r)))
    pruefe(r["b"][0][1]["titel"] == "Eins hat den Spielbericht angehängt", "Titel", r["b"][0][1]["titel"])
    pruefe(sorted(P.dokument_nachrichten([z], prof, {}, False)) == ["d"], "in der Beta nur Admins")
    zwei = P.dokument_nachrichten([z, dict(z, angelegt="2027-01-01T20:01:00+00:00", art="sonstiges")], prof, {}, True)
    pruefe(len(zwei["b"]) == 1 and len(zwei["b"][0][0]) == 2 and "2 Dokumente" in zwei["b"][0][1]["titel"], "zwei Dokumente, eine Nachricht")
    pruefe("b" not in P.dokument_nachrichten([dict(z, id="neu")], prof, {"b": set(r["b"][0][0])}, True), "nachgereichte Seite meldet sich nicht noch einmal")
    pruefe(P.dokument_nachrichten(None, prof, {}, True) == {}, "keine Antwort, keine Nachricht")


def test_papierkorb():
    """Version 1.60: nach 30 Tagen weg, aber nie eine fremde Datei."""
    print("\nPapierkorb leeren")
    import push_senden as ps
    zeilen = [
        {"id": "1", "user_id": "u1", "dateien": ["belege/u1/s/a.jpg", "belege/u2/s/fremd.jpg", "kalender/u1/x.ics", "belege/u1/../u2/b.jpg"]},
        {"id": "2", "user_id": "u1", "dateien": ["dokumente/u1/s/da.pdf"]},
        {"id": "3", "user_id": "u2", "dateien": []}]
    rufe, weg = [], []

    def ruf(pfad, methode="GET"):
        rufe.append((methode, pfad))
        if pfad.startswith("papierkorb?select"):
            return zeilen
        return [{"id": "d"}] if pfad.startswith("spiel_dokumente") else []
    n = ps.papierkorb_leeren("", "", datetime(2027, 1, 31, tzinfo=timezone.utc), ruf, lambda a, p: weg.append(a + "/" + p))
    pruefe(n == 3 and [p for m, p in rufe if m == "DELETE"] == ["papierkorb?id=eq.%d" % i for i in (1, 2, 3)], "drei Zeilen geleert", rufe)
    pruefe(weg == ["belege/u1/s/a.jpg"], "nur die eigene Datei, an der nichts mehr haengt", weg)
    pruefe("geloescht_am=lt.2027-01-01" in rufe[0][1], "Grenze 30 Tage", rufe[0])


def test_meine_daten():
    """Jede Tabelle mit user_id steht in der Uebersicht und im Export."""
    print("\nMeine Daten")
    with open("supabase/schema.sql", encoding="utf-8") as f:
        schema = f.read()
    with open("docs/mitglieder.js", encoding="utf-8") as f:
        js = f.read()
    tabellen = {m.group(1) for m in re.finditer(r"create table if not exists public\.(\w+) \((.*?)\n\);", schema, re.S)
                if re.search(r"user_id\s.*references auth\.users", m.group(2))}
    liste = set(re.findall(r'^    \["(\w+)", "', js.split("var MEINE_DATEN = [")[1].split("\n  ];")[0], re.M))
    # Nicht in der Liste, mit Grund
    ohne = {"app_fehler",        # steht als Satz in der Uebersicht
            "ankuendigungen",    # schreibt der Betreiber fuer alle
            "push_gesendet", "push_test",              # Merkzettel des Versands
            "portal_tage", "portal_meldungen"}         # nur mit Portal, portalTabellen()
    pruefe(len(liste) > 20 and not tabellen - liste - ohne, "keine Tabelle vergessen", tabellen - liste - ohne)
    pruefe(not liste - tabellen, "keine Tabelle, die es nicht gibt", liste - tabellen)


def test_portal():
    """Fassung 359: der Spielplan des Verbands wird zu portal_spiele."""
    print("\nPortal: Spielplan des Verbands")
    import shutil
    import tempfile
    import spielplan_portal as sp
    for pfad, name, soll in (
            ("/leagues/league/sen/rlw/81/", "Hauptrunde", "Senioren RLW"),
            ("/leagues/league/dam/dfe/51/", "Hauptrunde", "DFEL2 Nord"),
            ("/leagues/league/dam/pok/161/", "Gruppe A", "Frauen Pokal Gr.A"),
            ("/leagues/league/u17/rlw/60/", "Hauptrunde", "U17 RL"),
            ("/leagues/league/u15/rlb/77/", "Hauptrunde", "U15 RLB"),
            ("/leagues/league/u13/bzl/105/", "Gruppe B", "U13 BZL Gr.B"),
            ("/leagues/league/nw/fr/96/", "U13-U20 Freundschaftsspiele", "Nachwuchs Freundschaft"),
            ("/leagues/league/nw/tr/151/", "U15 DEG Förderverein SommerCup", "U15 Turnier"),
            ("/tournaments/list/u11/lln/14/", "Gruppe Lila", "U11 LL Lila")):
        pruefe(sp.liga_kurz(pfad, name) == soll, "Liga %s" % soll, sp.liga_kurz(pfad, name))

    pruefe(sp.zeitpunkt("19.12.2026", "14:30") == ("2026-12-19T14:30:00+01:00", False), "Anstoss im Winter", str(sp.zeitpunkt("19.12.2026", "14:30")))
    pruefe(sp.zeitpunkt("Sonntag, 20.09.2026, 08:00") == ("2026-09-20T08:00:00+02:00", False), "Turniertermin im Sommer")
    pruefe(sp.zeitpunkt("n.n.", "n.n.") == (None, True), "n.n. ist kein Termin")
    pruefe(sp.zeitpunkt("31.05.2027", "00:00")[1] is True, "00:00 heisst: Uhrzeit offen")
    pruefe(sp.ort_text("Dortmund - Eissportzentrum Westfalen") == "Dortmund, Eissportzentrum Westfalen", "Ort der Ligaseiten")

    uuid = "f8c66b9b-975b-48d6-b7d4-10fb6bee5796"
    spiel = {"id": uuid, "datum": "19.12.2026", "zeit": "14:30", "heim": "EC Probe", "gast": "EV Muster", "ort": "", "stand": "CANCELED"}
    z = sp.zeilen_aus({"pfad": "/leagues/league/u15/rlb/77/", "name": "Hauptrunde", "titel": "", "spiele": [spiel, dict(spiel), dict(spiel, id="kopf")]})
    pruefe(len(z) == 1 and z[0]["abgesagt"] and z[0]["id"] == uuid, "ein Spiel, doppelte und fremde Zeilen fallen weg", str(len(z)))
    # U9 und U11 haben beide eine Liste 8: bis zum ersten Probelauf bekamen
    # zwei Turniere dieselbe Kennung, und Postgres lehnt dann alles ab
    turnier = {"datum": "Nicht terminiert", "ort": "Iserlohn, Eissporthalle", "heim": "Iserlohner EC", "teams": ["EC Probe", "EV Muster"]}
    ids = [t["id"] for k in ("u11", "u9") for t in sp.zeilen_aus(
        {"pfad": "/tournaments/list/%s/lln/8/" % k, "name": "Gruppe Rot", "titel": "", "spiele": [turnier, dict(turnier)]})]
    pruefe(len(set(ids)) == 4, "vier Turniere, vier Kennungen", str(ids))

    jetzt = datetime(2026, 12, 10, 12, 0, tzinfo=E.BERLIN)
    alt = [{"id": str(i), "weg": False, "beginn": "2026-12-%02dT12:00:00+00:00" % (11 + i)} for i in range(6)]
    pruefe([x["id"] for x in sp.verschwunden(alt, alt[1:], jetzt)] == ["0"], "ein gestrichenes Spiel faellt auf")
    pruefe(sp.verschwunden(alt, [], jetzt) == [], "leere Liste streicht nichts")
    pruefe(sp.verschwunden(alt, alt[4:], jetzt) == [], "halb geladene Liste streicht nichts")
    pruefe(sp.verschwunden([dict(alt[0], beginn="2026-12-01T12:00:00+00:00")] + alt[1:], alt[1:], jetzt) == [], "Gespieltes gilt nicht als gestrichen")

    # Was beim Server ankommt: jede Kennung je Schub einmal, und ein Spiel,
    # das die Liste wechselt, ist nicht verschwunden
    geschrieben, alte = [], {n: getattr(E, n) for n in ("tabelle_schreiben", "tabelle_loeschen", "tabelle_laden")}
    morgen = (datetime.now(E.BERLIN) + timedelta(days=3)).strftime("%d.%m.%Y")
    a = [dict(spiel, id="%08d-975b-48d6-b7d4-10fb6bee5796" % i, datum=morgen, stand="") for i in range(5)]
    def liste(pfad, spiele):
        return {"pfad": pfad, "name": "Hauptrunde", "titel": "", "spiele": spiele}
    vorher = sp.zeilen_aus(liste("/leagues/league/u15/rlb/77/", a))
    ordner = tempfile.mkdtemp()
    roh = os.path.join(ordner, "roh.json")
    try:
        E.tabelle_schreiben = lambda pfad, zeilen: geschrieben.append((pfad, zeilen)) or True
        E.tabelle_loeschen = lambda pfad: True
        E.tabelle_laden = lambda cfg, pfad: vorher
        with open(roh, "w", encoding="utf-8") as f:
            json.dump({"geholt": "2026-12-10T12:00:00Z", "listen": [
                liste("/leagues/league/u15/rlb/77/", a[:3]), liste("/leagues/league/u15/rla/63/", a[3:4])]}, f)
        pruefe(sp.speichern(roh) == 0, "Speichern laeuft durch")
        plan, fort = geschrieben[0][1], geschrieben[1][1]
        pruefe(len(plan) == 4 and not any(x["weg"] for x in plan), "vier Spiele im Plan", str(len(plan)))
        pruefe([x["id"] for x in fort] == [a[4]["id"]] and fort[0]["weg"], "nur das gestrichene gilt als weg", str(len(fort)))
        geschrieben.clear()
        with open(roh, "w", encoding="utf-8") as f:
            json.dump({"geholt": "2026-12-10T12:00:00Z", "listen": [liste("/leagues/league/u15/rlb/77/", [])]}, f)
        pruefe(sp.speichern(roh) == 1 and not geschrieben, "kommt nichts an, wird nichts geschrieben")
    finally:
        for n, f in alte.items():
            setattr(E, n, f)
        shutil.rmtree(ordner, ignore_errors=True)

    # Fassung 360: der DEB. Links der Pfad, dann der Name der Auswahl ueber
    # dem Spielplan, rechts wie esrw.de die Liga nennt (dahinter die Runde)
    for pfad, name, titel, soll, stufe in (
            ("/liga/herren/oberliga-nord/?divisionId=21610", "Oberliga Nord", "Oberliga Nord", "Oberliga Nord", "oberliga"),
            ("/liga/herren/oberliga-playoffs/?divisionId=20582", "Playoffs", "", "Oberliga Playoffs", "oberliga_playoffs"),
            ("/liga/herren/u20-dnl/?divisionId=22653", "TOP Division", "DEB U20 DNL", "DNL I Top", "dnl1"),
            ("/liga/herren/u20-dnl/?divisionId=22654", "Qualifikationsrunde 1", "DEB U20 DNL", "DNL I Quali 1", "dnl1"),
            ("/liga/herren/u20-dnl/?divisionId=21358", "Division 2", "DEB U20 DNL", "DNL II", "dnl2"),
            ("/liga/herren/u20-dnl/?divisionId=21359", "Division 3 Nord", "DEB U20 DNL", "DNL III Nord", "dnl3"),
            ("/liga/herren/u17/?divisionId=22655", "DIV1 Meisterrunde", "DEB U17", "U17 I Meisterrunde", "u17_meisterrunde"),
            ("/liga/herren/u17/?divisionId=21351", "DIV1 Süd Gruppe A", "DEB U17", "U17 I Süd A", "u17"),
            ("/liga/herren/u17/?divisionId=22667", "Qualifikation DIV2 Nord", "DEB U17", "U17 II Quali Nord", "u17"),
            ("/liga/herren/u15/?divisionId=20971", "U15 Endturnier", "DEB U15", "U15 Endturnier", "u15_endturnier"),
            ("/liga/damen/bundesliga/?divisionId=21621", "Hauptrunde", "", "DFEL", "dfel"),
            ("/liga/herren/nat/u17/", "Nationalteam U17", "", "Nationalteam U17", None)):
        ist = sp.deb_liga(pfad, name, titel)
        pruefe(ist == soll, "DEB %s" % soll, ist)
        pruefe(E.deb_stufe(ist.upper()) == stufe, "  rechnet als %s" % stufe, str(E.deb_stufe(ist.upper())))
    # Seit 24.12.2026 nennt der DEB nur noch Titel, Runde und Nummer
    for titel, name, nr, pfad, soll in (
            ("DEB - Oberliga", "Nord", "21610", "/liga/herren/oberliga-nord/?divisionId=21610", "Oberliga Nord"),
            ("DEB - Oberliga", "Süd", "21614", "/liga/herren/oberliga-sued/?divisionId=21614", "Oberliga Süd"),
            ("DEB - U20 (DNL)", "Top Division", "22653", "/liga/herren/u20-dnl/?divisionId=22653", "DNL I Top"),
            ("DEB - U20 (DNL)", "Division 3 Nord", "21359", "/liga/herren/u20-dnl/?divisionId=21359", "DNL III Nord"),
            ("DEB - U20 (DNL)", "Qualifikationsrunde 1", "22654", "/liga/herren/u20-dnl/?divisionId=22654", "DNL I Quali 1"),
            ("DEB - U17", "Div1 - Süd - Gruppe A", "21351", "/liga/herren/u17/?divisionId=21351", "U17 I Süd A"),
            ("DEB - U17", "Meisterrunde 2627", "22655", "/liga/herren/u17/?divisionId=22655", "U17 I Meisterrunde"),
            ("DEB - U17", "DIV2 - Gruppe Nord", "22667", "/liga/herren/u17/?divisionId=22667", "U17 II Nord"),
            ("blossom:ic DFEL", "", "21621", "/liga/damen/bundesliga/?divisionId=21621", "DFEL"),
            ("DEB Nationalteam Frauen U18", "", "22593", "/liga/nat/?divisionId=22593", "Nationalteam Frauen U18"),
            ("DEB/LEV Sichtung U15", "", "22077", "/turniere/?divisionId=22077", "U15 Sichtung"),
            ("Robert Müller Turnier U17", "", "1900000003", "/turniere/?divisionId=1900000003", "Robert Müller Turnier U17")):
        ist = sp.deb_pfad(titel, name, nr)
        pruefe(ist == pfad, "DEB neu: %s %s behaelt seine Liste" % (titel, name), ist)
        pruefe(sp.deb_liga(ist, name, titel) == soll, "  heisst %s" % soll, sp.deb_liga(ist, name, titel))
    pruefe(all(sp.in_region(o) for o in ("Duisburg, Alleato Arena", "Essen-West, Halle", "Bergisch-Gladbach", "Köln, Kölnarena 2", "Neuwied, IceHouse")), "Hallen bei uns")
    pruefe(not any(sp.in_region(o) for o in ("Hamburg, Eisland Farmsen", "Berlin, Wellblechpalast", "Halle, Sparkassen-Eisdom", "")), "Hamburg ist nicht Hamm")

    # Was hat sich getan? Datenbank antwortet in UTC, der Plan rechnet Berlin
    def zeile(nr, beginn, **mehr):
        return dict({"id": nr, "beginn": beginn, "zeit_offen": False, "ort": "Köln, A", "abgesagt": False, "weg": False, "liste": "/l/", "region": True}, **mehr)
    vorher = [zeile("gleich", "2026-12-12T17:00:00+00:00"), zeile("verlegt", "2026-12-12T17:00:00+00:00"), zeile("halle", "2026-12-12T17:00:00+00:00"),
              zeile("ohne", None, zeit_offen=True), zeile("uhrzeit", "2026-12-12T23:00:00+00:00", zeit_offen=True), zeile("ab", "2026-12-12T17:00:00+00:00"),
              zeile("doch", "2026-12-12T17:00:00+00:00", abgesagt=True), zeile("alt", "2026-12-05T17:00:00+00:00"), zeile("heute", "2026-12-10T09:00:00+00:00"), zeile("raus", "2026-12-13T09:00:00+00:00")]
    nachher = [zeile("gleich", "2026-12-12T18:00:00+01:00"), zeile("verlegt", "2026-12-16T20:00:00+01:00"), zeile("halle", "2026-12-12T18:00:00+01:00", ort="Köln, B"),
               zeile("ohne", "2026-12-20T18:00:00+01:00"), zeile("uhrzeit", "2026-12-13T18:00:00+01:00"), zeile("ab", "2026-12-12T18:00:00+01:00", abgesagt=True),
               zeile("doch", "2026-12-12T18:00:00+01:00"), zeile("alt", "2026-12-05T19:00:00+01:00"), zeile("heute", "2026-12-10T00:00:00+01:00", zeit_offen=True, ort="", region=False),
               zeile("frisch", "2026-12-19T18:00:00+01:00")]
    sp.ergaenzt(nachher, vorher, jetzt)
    pruefe(nachher[8] == zeile("heute", "2026-12-10T10:00:00+01:00"), "abgepfiffen: Uhrzeit und Halle bleiben stehen", str(nachher[8]))
    was = sp.aenderungen(vorher, nachher, [dict(vorher[-1], weg=True)], "deb", jetzt, "2026-12-10T11:00:00Z")
    pruefe([(x["spiel"], x["art"]) for x in was] == [("verlegt", "verlegt"), ("halle", "halle"), ("ohne", "angesetzt"), ("uhrzeit", "angesetzt"),
                                                    ("ab", "abgesagt"), ("doch", "wieder"), ("frisch", "neu"), ("raus", "weg")], "jede Aenderung einmal, sonst nichts", str([(x["spiel"], x["art"]) for x in was]))
    pruefe(was[0]["vorher_beginn"] == "2026-12-12T17:00:00+00:00" and was[1]["vorher_ort"] == "Köln, A", "der alte Stand steht dabei")
    pruefe(sp.aenderungen([], nachher, [], "deb", jetzt, "x") == [], "beim ersten Lauf ist nicht alles neu")
    weg = [dict(z, gesehen="2026-12-01T12:00:00+00:00") for z in (zeile("a", "2026-12-12T17:00:00+00:00"), zeile("b", "2026-12-05T17:00:00+00:00"))]
    pruefe([z["id"] for z in sp.verwaist(weg, {"/andere/"}, jetzt)] == ["a"] and not sp.verwaist(weg, {"/l/"}, jetzt)
           and not sp.verwaist([dict(weg[0], gesehen="2026-12-09T12:00:00+00:00")], {"/andere/"}, jetzt), "eine Liste, die es nicht mehr gibt, streicht erst nach drei Tagen")

    # Abgeschaltet heisst: niemand ausser dem Betreiber - in der Datenbank
    with open(os.path.join(os.path.dirname(HIER), "supabase", "schema.sql"), encoding="utf-8") as f:
        v83, v84 = f.read().split("-- v83:")[1].split("-- v84:")
    v84, v85 = v84.split("-- v85:")
    v85, v86 = v85.split("-- v86:")
    v86, v87 = v86.split("-- v87:")
    v87, v88 = v87.split("-- v88:")
    v88 = v88.split("-- v89:")[0]
    pruefe("darf_recht('archiv')" in v87 and "select obmann from" in v87 and v87.count('create policy "Statistik lesen"') == 1,
           "fremde Statistik: Betreiber, oder Recht und Kennzeichen zusammen")
    pruefe("create policy" not in v88 and "add column if not exists von" in v88, "Bullyzeiten aendern nicht, wer etwas sieht")
    pruefe(all('drop policy if exists "%s"' % n in v86 for n in ("Portal Ligen lesen", "Portal Auswahl lesen")) and "create policy" not in v86,
           "fuer welche Liga jemand infrage kommt, liest nur der Obmann")
    pruefe("to anon" not in v85 and "using (true)" not in v85 and v85.count("enable row level security") == 2, "die Auswahl je Liga hat RLS")
    pruefe("values ('portal_deb', false)" in v84, "die DEB-Spiele starten abgeschaltet")
    pruefe("to anon" not in v84 and "using (true)" not in v84 and v84.count("enable row level security") == 1, "auch die Aenderungen haben RLS")
    pruefe("values ('portal', false)" in v83, "das Portal startet abgeschaltet")
    pruefe(v83.count("enable row level security") == 4, "alle vier Tabellen haben RLS", str(v83.count("enable row level security")))
    pruefe("to anon" not in v83 and "using (true)" not in v83, "ohne Konto gibt es nichts zu sehen")
    for name in ("portal_sichtbar", "portal_fuehren"):
        teil = v83[v83.index("function public.%s()" % name):]
        pruefe("ist_admin() or (public.portal_an() and" in teil[:teil.index("$$;")], "%s haengt am Schalter" % name)


def test_blaettern():
    """Version 1.31: PostgREST kappt still bei 1000 Zeilen. Die
    Registratur las bis dahin nur die ersten 1000 Kennungen."""
    print("Blaettern ueber 1000 Zeilen")
    wurzel = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    pruefe(E.blaetter_pfad("spiel_kennungen?select=quelle,kennung") == "spiel_kennungen?select=quelle,kennung&order=quelle",
           "Registratur blaettert nach ihrem Schluessel")
    pruefe(E.blaetter_pfad("spiele_archiv?select=kennung&order=beginn&limit=1000&offset=0") is None, "eigene Grenze bleibt")
    pruefe(E.blaetter_pfad("hallen_notizen?select=halle&order=angelegt") == "hallen_notizen?select=halle&order=angelegt", "eigene Reihenfolge bleibt")
    # Jede gelesene Tabelle braucht einen Schluessel, sonst blaettert sie ohne feste Reihenfolge
    text = open(os.path.join(wurzel, "esrw_ical.py"), encoding="utf-8").read()
    fehlt = sorted(set(re.findall(r'tabelle_laden\(cfg, "([a-z_]+)\?', text)) - set(E.PRIMAER))
    pruefe(not fehlt, "esrw_ical: jede gelesene Tabelle hat einen Schluessel in PRIMAER", fehlt)
    # tabelle_laden holt Seite um Seite, bis eine kuerzer als 1000 ist
    alt_seite, alt_env = E._tabelle_seite, dict(os.environ)
    abrufe = []
    def seite(url, schluessel, pfad):
        abrufe.append(pfad)
        ab = int(re.search(r"offset=(\d+)", pfad).group(1))
        return [{"quelle": "q%d" % i} for i in range(ab, min(ab + 1000, 2345))]
    try:
        os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"] = "https://x.invalid", "k"
        E._tabelle_seite = seite
        z = E.tabelle_laden({"ausgabe_verzeichnis": "docs"}, "spiel_kennungen?select=quelle")
        pruefe(len(z) == 2345 and len({x["quelle"] for x in z}) == 2345, "2345 Kennungen in drei Seiten, keine doppelt", len(z))
        pruefe(len(abrufe) == 3 and all("order=quelle" in a for a in abrufe), "drei Abrufe mit fester Reihenfolge", abrufe)
    finally:
        E._tabelle_seite = alt_seite
        os.environ.clear()
        os.environ.update(alt_env)
    try:
        import push_senden as P
    except Exception as e:
        print("  --   push_senden nicht ladbar (%s), Teil uebersprungen" % e)
        return
    gerufen = []
    alt_alle = P.alle
    P.alle = lambda url, s, pfad, ordnung: gerufen.append((pfad, ordnung)) or []
    try:
        P.api("https://x.invalid", "k", "push_gesendet?select=user_id&schluessel=eq.a")
        pruefe(gerufen == [("push_gesendet?select=user_id&schluessel=eq.a", "id")], "push_senden liest push_gesendet vollstaendig", gerufen)
    finally:
        P.alle = alt_alle
    text = open(os.path.join(wurzel, "push_senden.py"), encoding="utf-8").read()
    fehlt = sorted(set(re.findall(r'api\(url, service, "([a-z_]+)\?select', text)) - set(P.PRIMAER))
    pruefe(not fehlt, "push_senden: jede gelesene Tabelle hat einen Schluessel in PRIMAER", fehlt)


def main():
    print("Regressionstest esrw_ical")
    for test in (test_blaettern, test_parsen, test_hallen, test_namen, test_rollen, test_aliase,
                 test_konflikte, test_hash_migration, test_ausgaben, test_faltung,
                 test_escape, test_ics, test_saison, test_aenderungstext, test_abgeben_aenderungen, test_saisonarchiv,
                 test_korrektur_uid, test_gespannwechsel, test_ehemalige,
                 test_besetzung_korrektur, test_versionsnummer, test_csp,
                 test_rechnungsvorlage, test_sicherung, test_erinnerungszeit, test_zurueckspielen, test_obmann_rechte,
                 test_kalenderwuensche, test_vereinsnamen, test_seitenumbau,
                 test_funktionstexte, test_dunkles_thema, test_kennungen, test_verlegt,
                 test_archivkennung, test_statistik_zaehlt_einmal, test_spielschluessel, test_blattfokus, test_netzstand,
                 test_push_nachrichten, test_push_erinnerungen, test_push_rechnungen,
                 test_anzeigenamen, test_abgesetzt,
                 test_tresor, test_push_meldungen, test_push_dokumente, test_nichts_oeffentlich, test_sicherung_schluessel, test_ablage, test_push_marken, test_schrift_lokal, test_nichts_von_fremden, test_push_freischaltung, test_saisonarchiv_kennung, test_statistik_neu, test_spiel_nr, test_wetter_puffer, test_buendeln, test_push_tage, test_ort_hinweis, test_pflege_hinweis, test_archivschluessel, test_saisonwechsel,
                 test_nichts_still, test_doppelte_namen, test_feste_stufen, test_schema_stand, test_probe_zeile, test_saison_probe, test_dateien_sichern, test_papierkorb, test_meine_daten, test_portal, test_kalender_ablage, test_spielbericht, test_verband_abgleich):
        test()
    print("\n" + "-" * 58)
    if FEHLER:
        print("%d Pruefung(en) fehlgeschlagen:" % len(FEHLER))
        for f in FEHLER:
            print("  - %s" % f)
        return 1
    print("Alle Pruefungen bestanden.")
    return 0

def test_spielbericht():
    """Version 1.20: Endstand und Spielbericht vom EHV (spielbericht.py)."""
    print("\nSpielbericht vom EHV")
    import spielbericht as sb
    import push_senden as ps
    # Ergebnis aus dem Spielplan: Zusatz kommt als HTML
    pruefe(sb.zusatz_von("<span class='-hd-los-schedule-shootout'>SO</span>") == "SO", "Penaltyschiessen erkannt")
    pruefe(sb.zusatz_von("<span class='-hd-los-schedule-overtime'>OT</span>") == "OT", "Verlaengerung erkannt")
    pruefe(sb.zusatz_von("&nbsp;") == "", "leerer Zusatz bleibt leer")
    # Zuordnung zu esrw.de - echte Ligennamen, wie esrw.de sie liefert
    p = {"id": "a", "beginn": "2026-10-04T19:00:00+02:00", "liga": "Senioren RLW", "heim": "Dinslakener Kobras", "gast": "Ratinger Ice Aliens"}
    e = {"kennung": "k1", "beginn": "2026-10-04T17:00:00+00:00", "liga": "Senioren RLW", "paarung": "Dinslakener Kobras - Ratinger Ice Aliens"}
    pruefe(sb.passung(p, e) >= 5, "gleiches Spiel, gleiche Uhrzeit in anderer Zone", sb.passung(p, e))
    anders = dict(e, beginn="2026-10-05T17:00:00+00:00")
    pruefe(sb.passung(p, anders) == 0, "anderer Tag passt nie")
    u17 = dict(e, liga="U17 Landesliga")
    pruefe(sb.passung(p, u17) == 0, "andere Altersklasse passt nie")
    zwei = sb.zuordnen([p, dict(p, id="b", heim="Ratinger Ice Aliens", gast="Dinslakener Kobras")], [e])
    pruefe(list(zwei) == ["a"], "jedes esrw-Spiel hoechstens einmal, das bessere Paar gewinnt", zwei)
    # Bericht deuten
    roh = {"stand": "ENDSTAND", "kurz": ["DIN", "EGDL"], "tore": ["2", "3"],
           "kopf": ["", "1", "2", "3", "OT"], "stand_drittel": ["Spielstand", "1 : 1", "1 : 1", "0 : 0", "0 : 1"],
           "sog": ["SOG", "8 : 19", "4 : 21", "7 : 14", "1 : 3"],
           "fakten": [["Geplantes Datum", "04.10.26"], ["Ort", "Dinslaken"], ["Besucher", "210"], ["1. Linienrichter", ""], ["1. Schiedsrichter", "KÜPER Sascha"]],
           "container": {
               "team-stats": [{"kopf": ["", "DIN", "EGDL"], "zeilen": [["PIM", "6", "2"]]}],
               "goals": [{"kopf": ["Per", "Zeit", "Spielstand", "", "GS", "Team", "Erzielt von", "Vorlage von", "Vorlage 2 von"],
                          "zeilen": [["OT", "61:20", "2:3", "GWG", "PP1", "EGDL", "SCHUSTER T. (6)", "CONNOLLY A. (23)", ""]]}],
               "penalties": [{"kopf": ["Per", "Zeit", "Team", "Spieler", "Abgesessen von", "PIM", "Vergehen"],
                              "zeilen": [["1", "11:29", "DIN", "Orth T. (98)", "", "02:00", "HOLD"]]}],
               "field-players": [{"kopf": ["#", "Spieler", "Pos", "T", "A", "P"], "zeilen": [["9", "KIELBASA D.", "F", "1", "0", "1"]]},
                                 {"kopf": ["#", "Spieler", "Pos", "T", "A", "P"], "zeilen": []}],
               "goal-keepers": [{"kopf": ["#", "Spieler", "SA", "T-", "GAA", "Save %"], "zeilen": [["30", "MUSTER M.", "57", "3", "", "94,7"]]}]}}
    b = sb.deuten(roh)
    pruefe(b["tore"] == [2, 3] and b["kurz"] == ["DIN", "EGDL"], "Endstand und Kuerzel")
    pruefe([d["name"] for d in b["drittel"]] == ["1", "2", "3", "OT"] and b["drittel"][3]["tore"] == [0, 1], "Verlaengerung steht da, wenn dort etwas war")
    pruefe([f[0] for f in b["fakten"]] == ["Besucher", "1. Schiedsrichter"], "Fakten ohne Geplant, Ort und leere Felder", b["fakten"])
    t = b["torfolge"][0]
    pruefe(t["seite"] == "g" and t["marke"] == "GWG" and t["art"] == "PP1" and t["vorlagen"] == ["CONNOLLY A. (23)"], "Tor mit Seite, Marke, Art und Vorlage", t)
    pruefe(b["strafen"][0]["min"] == 2 and b["strafen"][0]["seite"] == "h", "Strafe: 02:00 sind zwei Minuten")
    pruefe(len(b["spieler"][0]) == 1 and b["spieler"][1] == [] and b["goalies"][0][0]["schuesse"] == 57, "Aufstellung und Goalies je Seite")
    pruefe(sb.deuten({"tore": ["", ""]}) is None and sb.deuten(None) is None, "ohne Endstand kein Bericht")
    # Wunschliste
    jetzt = datetime(2026, 12, 14, 18, 0, tzinfo=timezone.utc)
    z = [{"id": "neu", "kennung": "k1", "url": "u1", "beginn": "2026-12-14T17:00:00+00:00"},
         {"id": "alt", "kennung": "k2", "url": "u2", "beginn": "2026-12-10T17:00:00+00:00"},
         {"id": "ohne", "kennung": "k3", "url": "", "beginn": "2026-12-10T17:00:00+00:00"},
         {"id": "fremd", "url": "u5", "beginn": "2026-12-09T17:00:00+00:00"},
         {"id": "frisch", "kennung": "k4", "url": "u3", "beginn": "2026-12-13T12:00:00+00:00", "bericht_am": "2026-12-13T16:00:00+00:00"},
         {"id": "fertig", "kennung": "k5", "url": "u4", "beginn": "2026-12-11T12:00:00+00:00", "bericht_am": "2026-12-13T16:00:00+00:00"}]
    pruefe([w["id"] for w in sb.wunsch(z, jetzt)] == ["alt", "frisch"], "erst nie geholte, dann einmal am Tag danach; laufende Spiele noch nicht",
           [w["id"] for w in sb.wunsch(z, jetzt)])
    # 1.42: einmal alles nachgeholt, danach nur noch Neues. Ein altes Spiel
    # mit Stempel kommt nie wieder, ein frisches genau einmal am Tag danach
    spaeter = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)
    geholt = [dict(x, bericht_am="2026-12-14T18:30:00+00:00") for x in z if x.get("kennung") and x.get("url")]
    pruefe(sb.wunsch(geholt, spaeter) == [], "nach dem Nachholen holt der Lauf nichts doppelt", sb.wunsch(geholt, spaeter))
    viele = [{"id": "v%03d" % i, "kennung": "k", "url": "u", "beginn": "2026-10-01T17:00:00+00:00"} for i in range(400)]
    pruefe(len(sb.wunsch(viele, jetzt)) == sb.JE_LAUF, "je Lauf hoechstens JE_LAUF Berichte")
    # 1.45: leer geholt heisst nicht fuer immer verloren
    def leer(am, hat=None, beginn="2026-12-01T17:00:00+00:00"):
        return [w["id"] for w in sb.wunsch([{"id": "l", "kennung": "k", "url": "u", "beginn": beginn, "bericht_am": am, "hat": hat}], jetzt)]
    pruefe(leer("2026-12-06T17:00:00+00:00") == ["l"], "leerer Bericht: nach einer Woche noch einmal")
    pruefe(leer("2026-12-10T17:00:00+00:00") == [], "leerer Bericht: nicht bei jedem Lauf")
    pruefe(leer("2026-12-06T17:00:00+00:00", "") == [], "voller Bericht bleibt, auch mit leerem Stand")
    pruefe(leer("2026-12-06T17:00:00+00:00", None, "2026-07-20T17:00:00+00:00") == [], "nach 120 Tagen ist Schluss")
    import spielplan_anstossen as sa
    def lauf(am, status="completed"):
        return {"created_at": am, "status": status}
    um = datetime(2026, 12, 20, 14, 30, tzinfo=timezone.utc)
    pruefe(sa.faellig(um, lauf("2026-12-20T09:40:00Z")), "Spielplan: der Termin 14:23 fehlt")
    pruefe(not sa.faellig(um, lauf("2026-12-20T14:25:00Z")), "Spielplan: Termin schon gelaufen")
    pruefe(not sa.faellig(um, lauf("2026-12-20T09:40:00Z", "in_progress")), "Spielplan: ein laufender wird abgewartet")
    pruefe(sa.letzter_termin(datetime(2026, 12, 20, 2, 0, tzinfo=timezone.utc)).isoformat() == "2026-12-19T19:23:00+00:00", "Spielplan: nachts zaehlt der Termin vom Abend")
    with open(os.path.join(os.path.dirname(os.path.abspath(sa.__file__)), ".github", "workflows", "spielplan.yml"), encoding="utf-8") as f:
        pruefe('cron: "23 %s * * *"' % ",".join(str(int(t[:2])) for t in sa.TERMINE) in f.read(), "Spielplan: Termine wie im Workflow")
    # 1.55: woechentliche Laeufe, sonntags
    so = {"um": "05:11"}
    di = datetime(2026, 12, 22, 12, 0, tzinfo=timezone.utc)
    pruefe(sa.faellig(di, None, so) and sa.faellig(di, lauf("2026-12-20T05:00:00Z"), so) and not sa.faellig(di, lauf("2026-12-20T05:20:00Z"), so),
           "woechentlich: seit Sonntag 05:11 einmal")
    pruefe(sa.letzter_sonntag(datetime(2026, 12, 20, 5, 0, tzinfo=timezone.utc), so).isoformat() == "2026-12-13T05:11:00+00:00", "sonntags vor der Uhrzeit zaehlt der vorige")
    pruefe(sa.letzter_sonntag(datetime(2026, 12, 15, 18, 5, tzinfo=timezone.utc), dict(so, ab="2026-12-15T18:00:00+00:00")).day == 15
           and sa.letzter_sonntag(di, dict(so, ab="2026-12-15T18:00:00+00:00")).day == 20, "ausser der Reihe genau einmal")
    for datei, termin in sa.WOECHENTLICH.items():
        with open(os.path.join(os.path.dirname(os.path.abspath(sa.__file__)), ".github", "workflows", datei), encoding="utf-8") as f:
            h, m = termin["um"].split(":")
            pruefe('cron: "%d %d * * 0"' % (int(m), int(h)) in f.read(), "Termin wie im Workflow: " + datei)
    # 1.22: kommende Spiele, nur Ligen, nur ungespielte im Fenster
    roh_k = {"listen": [{"pfad": "/leagues/1/2/3/", "titel": "Senioren RLW", "spiele": [
        {"id": "aaaaaaaa-bbbb-cccc-dddd-000000000001", "heim": "Herner EV", "gast": "EG Diez", "datum": "20.12.2026", "zeit": "19:30", "stand": "SCHEDULED"},
        {"id": "aaaaaaaa-bbbb-cccc-dddd-000000000002", "heim": "Herner EV", "gast": "EG Diez", "datum": "01.12.2026", "zeit": "19:30", "stand": "FINISHED"}]},
        {"pfad": "/tournaments/9/", "spiele": [{"id": "x", "heim": "Turnier", "datum": "20.12.2026"}]}]}
    try:
        k = sb.kommende(roh_k, jetzt)
        pruefe(len(k) == 1 and k[0]["tore_heim"] is None and k[0]["heim"] == "Herner EV", "kommende: nur das ungespielte Ligaspiel", k)
    except Exception as e:
        pruefe(False, "kommende() wirft", repr(e))
    # 1.31: Tabellen des Verbands
    roh_t = {"listen": [{"pfad": "/leagues/league/sen/rlw/81/", "name": "Hauptrunde", "spiele": [], "tabelle": [
        {"gruppe": 0, "platz": "1", "team": "Eisadler Dortmund", "sp": "13", "s": "11", "n": "1", "sOt": "1", "nOt": "0", "tore": "101", "gegen": "25", "pkt": "35"},
        {"gruppe": 1, "platz": "1", "team": "Eisadler Dortmund", "sp": "13", "s": "11", "n": "1", "sOt": "1", "nOt": "0", "tore": "101", "gegen": "25", "pkt": "35"},
        {"gruppe": 0, "platz": "", "team": "Ohne Platz"}]},
        {"pfad": "/tournaments/9/", "tabelle": [{"platz": "1", "team": "Turnier"}]}]}
    t = sb.tabellen(roh_t)
    pruefe(len(t) == 1 and t[0]["pkt"] == 35 and t[0]["s_ot"] == 1 and t[0]["liga"] == sb.portal.liga_von(roh_t["listen"][0], "ehv"),
           "Tabelle: ein Team je Liga, Zahlen ganz, Liga wie bei den Spielen", t)
    zwei = {"listen": [dict(roh_t["listen"][0]), dict(roh_t["listen"][0], pfad="/leagues/league/sen/rlw/99/")]}
    t2 = sb.tabellen(zwei)
    pruefe(len(t2) == 1, "zwei Listen mit demselben Ligennamen: jedes Team nur einmal im Upsert (sonst 500)", t2)
    # 1.50: die Tabelle gehoert zur Saison des neuesten Ergebnisses
    tz = [{"liga": "L", "team": "A", "sp": 20}, {"liga": "N", "team": "B", "sp": 0}, {"liga": "O", "team": "C", "sp": 3}]
    august = datetime(2027, 8, 20, 12, 0, tzinfo=timezone.utc)
    ts = sb.tabellen_saison(tz, [{"liga": "L", "beginn": "2027-03-01T18:00:00+00:00"}], august)
    pruefe([(x["liga"], x["saison"]) for x in ts] == [("L", "2026/27")],
           "alte Tabelle im August bleibt in der alten Saison, eine ohne Spiele oder Ergebnis wird nicht gespeichert", ts)
    pruefe(sb.tabellen_saison(tz[:1], [], august) == [], "ganz ohne Ergebnis wird nicht geraten")
    # 1.54: der Sommer 2027, Schritt fuer Schritt
    maerz, test = {"liga": "L", "beginn": "2027-03-01T18:00:00+00:00", "tore_heim": 3}, {"liga": "Test", "beginn": "2027-08-15T18:00:00+00:00", "tore_heim": 3}
    pruefe(sb.tabellen_saison(tz[:1], [test], august, [maerz, test]) == [], "Testspiel einer anderen Liga: die Abschlusstabelle wird nicht zur neuen")
    start = [{"liga": "L", "beginn": "2027-09-04T18:00:00+00:00", "tore_heim": 2}]
    sept = datetime(2027, 9, 5, 12, 0, tzinfo=timezone.utc)
    voll = [{"liga": "L", "team": t, "sp": 20} for t in "ABCD"]
    pruefe(sb.tabellen_saison(voll, start, sept, [maerz]) == [], "erstes neues Ergebnis, aber noch die volle alte Tabelle: nicht speichern")
    frisch = [{"liga": "L", "team": "A", "sp": 1}, {"liga": "L", "team": "B", "sp": 1}]
    pruefe([x["saison"] for x in sb.tabellen_saison(frisch, start, sept, [maerz])] == ["2027/28"] * 2, "neue Tabelle: neue Saison")
    pruefe(sb.tabellen_saison(frisch, [], sept, [maerz]) == [], "neue Tabelle, Ergebnisse kamen nicht an: die alte bleibt unberuehrt")
    pruefe([x["saison"] for x in sb.tabellen_saison(frisch, [], sept, start)] == ["2027/28"] * 2, "Ergebnis nur in der Datenbank: reicht fuer die laufende Saison")
    # Alte Geraete erinnern (push_senden.py)
    pruefe(ps.version_zahl("1.20") > ps.version_zahl("1.14") and ps.version_zahl("v1.09") < ps.version_zahl("1.10"), "1.20 liegt hinter 1.14")
    pruefe(ps.veraltet("1.10", "1.20") and ps.veraltet(None, "1.20") and not ps.veraltet("1.20", "1.20"), "ohne Meldung zaehlt als alt")
    pruefe("Version 1.20" in ps.neuladen_nachricht("v1.20")["text"], "Push nennt die Version ohne v")
    # 1.78: das Protokoll des Laufs ist oeffentlich
    geheim = OSError("Max retries exceeded with url: /fcm/send/geheime-adresse")
    pruefe("geheim" not in ps.push_grund(geheim) and ps.push_grund(geheim) == "OSError", "Fehler beim Push nennt die Adresse des Geraets nicht")
    gut = ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x",
           "https://db5p.notify.windows.com/w/?token=x"]
    schlecht = ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://10.0.0.5:8080/x", "https://a.internal/x", "", None]
    pruefe(all(map(ps.push_adresse_ok, gut)) and not any(map(ps.push_adresse_ok, schlecht)), "Push geht nur an Dienste im Netz")
    with open(os.path.join(os.path.dirname(HIER), "push_senden.py"), encoding="utf-8") as f:
        pruefe("user_id\"][:8]" not in f.read(), "Push-Protokoll ohne Kennung der Person")


if __name__ == "__main__":
    sys.exit(main())
