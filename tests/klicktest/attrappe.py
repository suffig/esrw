#!/usr/bin/env python3
"""Testdaten fuer den Klicktest - in eine KOPIE von docs/.

Aufruf (Workflow klicktest.yml):  python tests/klicktest/attrappe.py <ziel>

<ziel> ist ein kopierter docs-Ordner, nie docs/ selbst: hier wird
supabase.json auf "mock" gestellt und daten.json, archiv.json,
protokoll.json und eine Saisondatei im Klartext abgelegt - so, wie
esrw_ical.py sie erzeugt, mit erfundenen Namen. Die App laeuft dann ganz
ohne Supabase gegen docs/attrappe.js.
"""
import datetime
import io
import json
import os
import sys


def schreibe(p, d):
    with io.open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(d, ensure_ascii=False, indent=1))


def main(ziel):
    if os.path.abspath(ziel) == os.path.abspath("docs"):
        raise SystemExit("Nur in eine Kopie von docs/ schreiben, nie in docs/ selbst.")
    jetzt = datetime.datetime.now().replace(minute=0, second=0, microsecond=0)
    leute = [("Person, Probe", "probe-person"), ("Kollege, Zwei", "kollege-zwei"),
             ("Person, Dritte", "dritte-person"), ("Kraft, Vierte", "vierte-kraft")]
    ligen = ["Landesliga Herren", "DNL Division 1", "U17 Oberliga"]
    hallen = ["Sporthalle Nord", "Halle am Wald", "Halle Ost", "Eisstadion West"]
    paare = ["TuS Probe - SV Muster", "HSG Beispiel - TV Vorlage", "VfL Eins - SC Zwei", "SG Alt - TSV Neu",
             "TSG Nord - SV Sued", "HC Ost - SC West", "EV Probestadt - ESC Musterdorf", "SC Nord - EC Sued",
             "ESV Beispiel - EHC Vorlage", "REV Probe - ERC Muster", "EC Alt - EV Neu", "SV Ost - TuS West", "ERV Morgen - EHC Abend"]

    spiele = []
    # Zehn vergangene, eines heute in drei Stunden (Spieltag, "Bin
    # unterwegs"), eines in neun Tagen und eines heute danach (Tageskette, 2.09)
    for i, stunden in enumerate([-24, -72, -192, -336, -504, -672, -840, -1080, -1344, -1680, 3, 216, 7]):
        beginn = jetzt + datetime.timedelta(hours=stunden)
        b = leute[1 + i % 3]
        meine = ["SR", "HSR", "LSR", "SR"][i % 4]
        spiele.append({
            "beginn": beginn.isoformat() + "+01:00",
            "treffpunkt": (beginn - datetime.timedelta(minutes=60)).isoformat() + "+01:00",
            "liga": ligen[i % 3], "paarung": paare[i], "halle": hallen[i % 4], "ort": "Probestadt",
            "halle_erkannt": True, "halle_quelle": "verein" if i % 2 else "ort", "system": 3 if i % 4 in (1, 2) else 2,
            "besetzung": [{"name": leute[0][0], "slug": leute[0][1], "rolle": meine},
                          {"name": b[0], "slug": b[1], "rolle": "SR"}],
            "vergangen": stunden < 0, "id": "s%d" % i, "korrektur": None, "manuell": False,
        })

    # Kommende der Reihe nach, wie aus esrw_ical.py
    spiele.insert(11, spiele.pop())

    def person(name, slug, i):
        meine = [s for s in spiele if any(x["slug"] == slug for x in s["besetzung"])]
        # Spiele je Woche (Montag), wie esrw_ical.py sie fuer die Waermekarte zaehlt
        wochen = {}
        for s in meine:
            if s["vergangen"]:
                tag = datetime.date.fromisoformat(s["beginn"][:10])
                m = (tag - datetime.timedelta(days=tag.weekday())).isoformat()
                wochen[m] = wochen.get(m, 0) + 1
        stat = {"gesamt": 20 + i * 30, "saison": len(meine), "rollen": {"SR": 12, "HSR": 5 + i, "LSR": 8},
                "ligen": [["U17 Oberliga", 7]], "ligen_alle": [["U17 Oberliga", 7], ["DNL Division 1", 2]],
                "hallen": [["Sporthalle Nord", 6]], "hallen_alle": [["Sporthalle Nord", 6], ["Halle Ost", 2]],
                "partner": [["Kollege, Zwei", 5, "kollege-zwei"]], "je_saison": [["2025/26", 9], ["2026/27", len(meine)]],
                "wochentage": [0, 1, 0, 1, 0, 6, 2], "monate": [2, 3, 1, 0, 0, 0, 0, 1, 3, 4, 5, 3],
                "stunden": [1, 4, 6, 9], "doppel": 1, "systeme": {"2": 12, "3": 13},
                "anzahl": {"ligen": 2, "hallen": 2, "partner": 3}, "vorsaison_bis_heute": 4,
                "erste": "2025-09-14", "letzte": spiele[0]["beginn"][:10],
                "wochen": sorted(wochen.items()), "woche_max": max(list(wochen.values()) or [0]),
                "saisons": {"2026/27": {"rollen": {"SR": 4, "HSR": 3, "LSR": 4}, "ligen": [["U17 Oberliga", 5]],
                                        "hallen": [["Sporthalle Nord", 4]], "partner": [["Kollege, Zwei", 3, "kollege-zwei"]],
                                        "anzahl": {"ligen": 2, "hallen": 2, "partner": 3},
                                        "monate": [1, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 1]}},
                "monate_saison": [1, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 1],
                "monate_vorsaison": [3, 2, 1, 1, 0, 0, 0, 1, 3, 4, 5, 3]}
        return {"slug": slug, "name": name, "varianten": [name], "ehemals": False, "statistik": stat,
                "spiele": [{"beginn": s["beginn"], "treffpunkt": s["treffpunkt"],
                            "rolle": [x["rolle"] for x in s["besetzung"] if x["slug"] == slug][0],
                            "system": s["system"], "liga": s["liga"], "paarung": s["paarung"], "ort": s["ort"],
                            "halle": s["halle"], "koordinaten": [51.0 + 0.05 * i, 7.0 + 0.05 * i],
                            "gespann": s["besetzung"], "halle_erkannt": True, "halle_quelle": s["halle_quelle"], "vergangen": s["vergangen"],
                            "aenderung": None, "hinweis": None, "id": s["id"], "korrektur": None,
                            "manuell": False} for s in meine]}

    daten = {"titel": "ESRW App", "quelle": "https://www.esrw.de/", "vorlauf_minuten": 60, "vergangene_tage": 90,
             "spiele_gesamt": len(spiele), "saison": "2026/27", "archiv_spiele": 60,
             "stand": jetzt.isoformat() + "+01:00",
             "rollen": {"SR": "Schiedsrichter", "HSR": "Hauptschiedsrichter", "LSR": "Linienrichter"},
             "spieldauer_minuten": 90,
             "adressen": {h: "Beispielweg %d, 1234%d Probestadt" % (i + 1, i) for i, h in enumerate(hallen)},
             "hallen": {h: [51.0 + 0.05 * i, 7.0 + 0.05 * i] for i, h in enumerate(hallen)},
             "personen": [person(n, s, i) for i, (n, s) in enumerate(leute)],
             "spiele": spiele, "hallen_hinweise": {}}
    schreibe(os.path.join(ziel, "daten.json"), daten)
    laufend = {s: [{"id": "a%d-%d" % (i, j), "saison": "2026/27",
                    "beginn": (jetzt - datetime.timedelta(days=80 + j * 10)).isoformat() + "+01:00",
                    "liga": ligen[j % 3], "paarung": paare[j], "halle": hallen[j % 4],
                    "rolle": "SR", "system": 2} for j in range(3)] for i, (n, s) in enumerate(leute)}
    schreibe(os.path.join(ziel, "archiv.json"), {"saison": "2026/27", "saisons": ["2026/27", "2025/26"],
                                                 "personen": laufend, "dateien": {"2025/26": "archiv/2025-26.json"}})
    os.makedirs(os.path.join(ziel, "archiv"), exist_ok=True)
    schreibe(os.path.join(ziel, "archiv", "2025-26.json"), {"saison": "2025/26", "spiele": [
        ["2026-02-10T18:00:00+01:00", "U17 Oberliga", "SG Alt - TSV Neu", "Halle Sued",
         [["Person, Probe", "probe-person", "SR"], ["Kollege, Zwei", "kollege-zwei", "SR"]], "alt1"]]})
    with io.open(os.path.join(ziel, "protokoll.json"), "w", encoding="utf-8") as f:
        f.write("[]\n")
    # Verschluesselte Fassungen weg - sonst versucht die App den Tresor
    for name in ("daten.json.bin", "archiv.json.bin", "protokoll.json.bin"):
        p = os.path.join(ziel, name)
        if os.path.exists(p):
            os.remove(p)
    cfg_pfad = os.path.join(ziel, "supabase.json")
    cfg = json.load(io.open(cfg_pfad, encoding="utf-8"))
    cfg["mock"] = True
    schreibe(cfg_pfad, cfg)
    print("Attrappe in %s: %d Spiele, %d Personen." % (ziel, len(spiele), len(leute)))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
