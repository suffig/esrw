#!/usr/bin/env python3
"""
Schickt Push-Nachrichten an alle Mitglieder, die in der App Push
eingeschaltet haben:

  * neue, geaenderte und abgesetzte Einteilungen (aus aenderungen.json,
    das esrw_ical.py im selben Lauf schreibt)
  * eine Erinnerung je Spiel (Uhrzeit, Treffpunkt, Halle, Abfahrt wenn die
    Strecke im Profil bekannt ist). Wann sie kommt, stellt jeder selbst ein:
    am Spieltag ab 07:00 Uhr, eine Zahl Stunden vor dem Treffpunkt oder am
    Abend davor (Einstellungen -> Push)
  * kurz vor der Abfahrt "In ~30 Minuten losfahren" - nur, wenn die Person
    ihre Heimatadresse hinterlegt und die Strecke berechnet hat

Damit der halbstuendliche Lauf nichts doppelt schickt, merkt sich die
Tabelle push_gesendet, was schon raus ist.

Die Push-Abos und Profile kommen aus Supabase - mit dem
service_role-Schluessel, weil die Zugriffsregeln sonst nur die eigenen
Zeilen zeigen. Deshalb gehoert dieser Schluessel ausschliesslich in ein
GitHub-Secret.

Umgebung:
    SUPABASE_URL          Project URL
    SUPABASE_SERVICE_KEY  service_role-Schluessel (nie im Browser!)
    VAPID_PRIVATE         privater VAPID-Schluessel aus push_schluessel.py
    VAPID_KONTAKT         mailto:-Adresse des Betreibers (Pflicht laut Spezifikation)

Fehlt etwas davon, tut das Skript nichts und meldet das - der Workflow
laeuft weiter.

    pip install pywebpush
"""

import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, time, timedelta, timezone

import tresor

try:
    from zoneinfo import ZoneInfo
    BERLIN = ZoneInfo("Europe/Berlin")
except Exception:  # pragma: no cover - sehr alte Python-Version
    # Fester Sommerzeit-Versatz: im Winter liegen damit alle Erinnerungen
    # eine Stunde falsch. In der CI (Linux) kommt das nicht vor, auf einem
    # Rechner ohne tzdata schon - deshalb laut sagen, nicht stillschweigen.
    BERLIN = timezone(timedelta(hours=2))
    print("Push: zoneinfo fehlt (unter Windows hilft 'pip install tzdata'). "
          "Fester Versatz +02:00 - im Winter eine Stunde daneben.", file=sys.stderr)

BASIS = os.path.dirname(os.path.abspath(__file__))
ERINNERUNG_AB_STUNDE = 7      # Spieltag-Erinnerung fruehestens um 07:00
ABFAHRT_FENSTER_MIN = 45      # "losfahren" wenn die Abfahrt in <= 45 Minuten liegt


# Primaerschluessel zum Blaettern, wie PRIMAER in esrw_ical.py (der Lauf
# hier importiert esrw_ical nicht, dessen Abhaengigkeiten braucht er nicht)
PRIMAER = {
    "angebote": "id", "ankuendigungen": "id", "einsaetze": "id", "funktionen": "schluessel", "gesuche": "id",
    "profile": "id", "push_abos": "id", "push_gesendet": "id", "push_neuladen": "id", "push_test": "id",
    "rechnungen": "id", "rueckmeldungen": "id", "saisons": "saison", "spiel_korrekturen": "kennung",
    "spiel_marken": "user_id,kennung", "spiel_status": "kennung,user_id", "vereine_adressen": "verein",
    "vereine_ignoriert": "verein", "mitfahrten": "id", "mitfahrt_zusagen": "id", "spielkommentare": "id", "spiel_dokumente": "id",
    "wohnorte": "user_id", "hallen_notizen": "id", "portal_spiele": "id", "portal_aenderungen": "spiel,art,am", "namen_geprueft": "art,name",
}


def api(url, schluessel, pfad, methode="GET", daten=None, prefer="return=minimal"):
    # Lesen ohne eigene Grenze geht ueber alle(): PostgREST kappt still bei
    # 1000 Zeilen, und push_gesendet oder einsaetze kommen darueber
    tabelle = pfad.split("?")[0]
    if (methode == "GET" and "select=" in pfad and not re.search(r"[?&](limit|order)=", pfad)
            and tabelle in PRIMAER):
        return alle(url, schluessel, pfad, PRIMAER[tabelle])
    req = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/" + pfad, method=methode,
        data=json.dumps(daten).encode("utf-8") if daten is not None else None,
        headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                 "Content-Type": "application/json", "Prefer": prefer})
    with urllib.request.urlopen(req, timeout=30) as r:
        roh = r.read().decode("utf-8")
        return json.loads(roh) if roh else None


def alle(url, schluessel, pfad, ordnung):
    """Eine Tabelle vollstaendig - PostgREST gibt hoechstens 1000 Zeilen.

    Ohne das fehlten ab etwa 1000 Zeilen stillschweigend Eintraege, und
    zwar an der schlimmsten Stelle: steht eine Erinnerung nicht in
    push_gesendet, gilt sie als nicht verschickt und kommt ein zweites
    Mal. Dieselbe Rechnung wie in sicherung.hole, mit fester Reihenfolge -
    ohne order= wandern Zeilen zwischen den Seiten.
    """
    alles, schritt, von = [], 1000, 0
    trenner = "&" if "?" in pfad else "?"
    while True:
        req = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/" + pfad + trenner + "order=" + ordnung,
            headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                     "Range-Unit": "items", "Range": "%d-%d" % (von, von + schritt - 1)})
        with urllib.request.urlopen(req, timeout=30) as r:
            roh = r.read().decode("utf-8")
            teil = json.loads(roh) if roh else []
        alles.extend(teil)
        if len(teil) < schritt:
            return alles
        von += schritt


def lade_json(name, standard):
    """Liest eine Datei - verschluesselt (.bin) oder im Klartext. Den
    Schluessel liefert die Umgebung (DATEN_SCHLUESSEL), siehe tresor.py."""
    pfad = os.path.join(BASIS, name)
    try:
        wert = tresor.json_lesen(pfad, tresor.schluessel(), None)
    except FileNotFoundError:
        wert = None
    except Exception as e:
        # Ein falscher Schluessel oder eine angefasste Datei sahen bisher aus
        # wie "nichts zu melden": der Lauf endete mit 0 und alle Pushes der
        # Stunde waren weg, denn aenderungen.json wird neu gebaut. Lieber
        # laut daneben.
        raise SystemExit("Push: %s nicht lesbar (%s). DATEN_SCHLUESSEL pruefen."
                         % (name, str(e)[:120]))
    return standard if wert is None else wert


def push_grund(e):
    """Warum ein Push nicht ging - ohne die Adresse des Geraets. Ein Netzfehler
    nennt sie im Text, und das Protokoll des Laufs ist oeffentlich (1.78)."""
    status = getattr(getattr(e, "response", None), "status_code", None)
    return type(e).__name__ + (" %s" % status if status else "")


def push_adresse_ok(adresse):
    """Die Adresse traegt die App selbst ein: nur zu Push-Diensten im Netz,
    nie an eine IP-Adresse oder einen Namen ohne Punkt."""
    try:
        teile = urllib.parse.urlsplit(adresse or "")
        wirt = (teile.hostname or "").lower()
        return (teile.scheme == "https" and teile.port in (None, 443) and not teile.username
                and "." in wirt and ":" not in wirt and wirt.split(".")[-1].isalpha()
                and not wirt.endswith((".local", ".internal", ".localhost")))
    except ValueError:
        return False


def uhr(iso):
    return datetime.fromisoformat(iso).astimezone(BERLIN).strftime("%H:%M")


# Fassung 348: dieselben Saetze wie die Aenderungsseite (aendUeberschrift
# in app.js) - "Spiel verlegt" statt "Einteilung: 1 geaendert"
FELD_TITEL = {"Halle": "Andere Halle", "Treffpunkt": "Neuer Treffpunkt", "Rolle": "Andere Rolle",
              "Gespann": "Gespann geändert", "Ansetzung": "Paarung geändert"}


def version_zahl(v):
    """"1.10" -> 1.1, "v1.20" -> 1.2. Die Nummern haben immer zwei Stellen
    hinter dem Punkt, als Zahl verglichen liegt 1.20 also hinter 1.14."""
    m = re.search(r"(\d+)\.(\d+)", str(v or ""))
    return float("%s.%s" % (m.group(1), m.group(2))) if m else 0.0


def veraltet(version, mindest):
    """Ohne Meldung zaehlt als alt: vor Version 1.10 kannte die App das Feld nicht."""
    return version_zahl(version) < version_zahl(mindest)


def neuladen_nachricht(mindest):
    return {"titel": "Neue Version der ESRW App",
            "text": "Öffne die App einmal kurz, dann lädt sie Version %s." % str(mindest).lstrip("v"),
            "url": "./", "tag": "neuladen"}


def feld_kurz(f):
    """{"feld": "Bully", "vorher": "17:00 Uhr", "nachher": "18:30 Uhr"}
    -> "Bully 17:00 → 18:30 Uhr". Bis Fassung 374 hiess das Feld "Anstoß"."""
    feld, v, n = f.get("feld", ""), str(f.get("vorher") or ""), str(f.get("nachher") or "")
    if feld == "Anstoß":
        feld = "Bully"
    if v.endswith(" Uhr") and n.endswith(" Uhr"):
        v = v[:-4]
    return ("%s %s → %s" % (feld, v, n) if v else "%s %s" % (feld, n)).strip()


def aenderungs_titel(felder, korrektur=False):
    namen = [f.get("feld") for f in felder or []]
    if "Datum" in namen or "Bully" in namen or "Anstoß" in namen:
        t = "Spiel verlegt"
    elif namen:
        t = FELD_TITEL.get(namen[0], "%s geändert" % namen[0])
    else:
        t = "Spiel geändert"
    return t + (" (Betreiber)" if korrektur else "")


def aenderungs_nachricht(slug, a, mit_gespann=True):
    """Eine Aenderung: Titel sagt, was passiert ist, Tipp oeffnet das
    Spiel. Mehrere: Titel zaehlt, Tipp oeffnet die Aenderungsseite - die
    Person zu oeffnen (bis Fassung 347) zeigte die Spiele, aber nicht, was
    sich an ihnen geaendert hatte."""
    det = a.get("details") or {}

    def liste(art):
        roh = a.get(art) or []
        d = det.get(art) or []
        if d and len(d) == len(roh):
            return d
        return [{"text": t} for t in roh]

    # Fassung 374: wer sich selbst wieder eintraegt ("Doch selbst pfeifen"),
    # weiss es schon.
    neu = [d for d in liste("neu") if not d.get("selbst")]
    geaendert = liste("geaendert")
    # Fassung 372: "weiter" heisst, das Spiel findet statt, nur ohne diese
    # Person (abgegeben, umbesetzt). Wer es selbst abgegeben hat, weiss es.
    weg = [d for d in liste("entfallen") if not d.get("selbst")]
    entfallen = [d for d in weg if not d.get("weiter")]
    raus = [d for d in weg if d.get("weiter")]
    gespann = (det.get("gespann") or []) if mit_gespann else []
    gesamt = len(neu) + len(geaendert) + len(entfallen) + len(raus) + len(gespann)
    if not gesamt:
        return None

    def spiel_url(d):
        k = d.get("kennung")
        return ("./#spiel/" + urllib.parse.quote(k, safe="")) if k else "./#" + slug

    def gespann_was(d):
        was = d.get("was") or ""
        return was if not was or was.startswith("Gespann") else "Gespann: " + was

    if gesamt == 1:
        if neu:
            d = neu[0]
            return {"titel": "Neues Spiel für dich",
                    "text": (d.get("text", "") + ("\nHalle: " + d["halle"] if d.get("halle") else ""))[:900], "url": spiel_url(d)}
        if entfallen:
            d = entfallen[0]
            return {"titel": "Spiel abgesetzt", "text": (d.get("text", "") + "\nDu bist dort nicht mehr eingeteilt.")[:900],
                    "url": "./#aenderungen"}
        if raus:
            d = raus[0]
            return {"titel": "Nicht mehr eingeteilt", "text": (d.get("text", "") + "\nDas Spiel findet statt, nur ohne dich.")[:900],
                    "url": "./#aenderungen"}
        if geaendert:
            d = geaendert[0]
            felder = d.get("felder") or []
            zeilen = [feld_kurz(f) for f in felder] or ([d["was"]] if d.get("was") else [])
            return {"titel": aenderungs_titel(felder, d.get("korrektur")),
                    "text": "\n".join([d.get("text", "")] + zeilen)[:900], "url": spiel_url(d)}
        d = gespann[0]
        return {"titel": "Gespann geändert", "text": "\n".join(x for x in (d.get("text", ""), gespann_was(d)) if x)[:900],
                "url": spiel_url(d)}

    def geaendert_zeile(d):
        was = ", ".join(feld_kurz(f) for f in d.get("felder") or []) or d.get("was", "")
        if not was:
            return "Geändert: " + d.get("text", "")
        return "Geändert: %s\n   %s%s" % (d.get("text", ""), "Betreiber: " if d.get("korrektur") else "", was)

    zeilen = (["Neu: " + d.get("text", "") for d in neu]
              + [geaendert_zeile(d) for d in geaendert]
              + ["Abgesetzt: " + d.get("text", "") for d in entfallen]
              + ["Nicht mehr dabei: " + d.get("text", "") for d in raus]
              + ["Gespann: %s%s" % (d.get("text", ""), ("\n   " + d["was"]) if d.get("was") else "") for d in gespann])
    teile = [t for t, n in (("%d neu" % len(neu), neu), ("%d geändert" % len(geaendert), geaendert),
                            ("%d abgesetzt" % len(entfallen), entfallen), ("%d nicht mehr dabei" % len(raus), raus),
                            ("%d im Gespann" % len(gespann), gespann)) if n]
    return {"titel": "%d Änderungen: %s" % (gesamt, ", ".join(teile)), "text": "\n".join(zeilen)[:900], "url": "./#aenderungen"}


WETTER_CODES = {0: "klar", 1: "meist klar", 2: "wolkig", 3: "bedeckt", 45: "Nebel", 48: "Nebel (Reif)",
                51: "Nieselregen", 53: "Nieselregen", 55: "Nieselregen", 56: "gefrierender Niesel", 57: "gefrierender Niesel",
                61: "Regen", 63: "Regen", 65: "starker Regen", 66: "gefrierender Regen", 67: "gefrierender Regen",
                71: "Schnee", 73: "Schnee", 75: "starker Schnee", 77: "Schneegriesel", 80: "Schauer", 81: "Schauer",
                82: "starke Schauer", 85: "Schneeschauer", 86: "Schneeschauer", 95: "Gewitter", 96: "Gewitter", 99: "Gewitter"}
_wetter_cache = {}


def wetter_werte(koordinaten, zeitpunkt):
    """(temp, regen, schnee, code) an der Halle zur gegebenen Stunde
    (Open-Meteo, ohne Schluessel) - oder None. Fehler brechen nichts ab."""
    if not koordinaten:
        return None
    key = (round(koordinaten[0], 2), round(koordinaten[1], 2))
    try:
        if key not in _wetter_cache:
            url = ("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
                   "&hourly=temperature_2m,precipitation,snowfall,weather_code&timezone=Europe%%2FBerlin&forecast_days=2"
                   % key)
            with urllib.request.urlopen(url, timeout=15) as r:
                _wetter_cache[key] = json.loads(r.read().decode("utf-8")).get("hourly") or {}
        h = _wetter_cache[key]
        stunde = zeitpunkt.astimezone(BERLIN).strftime("%Y-%m-%dT%H:00")
        if stunde not in h.get("time", []):
            return None
        i = h["time"].index(stunde)
        return (h["temperature_2m"][i], h["precipitation"][i] or 0, h["snowfall"][i] or 0, h["weather_code"][i])
    except Exception:
        return None


def wetter_puffer(koordinaten, zeitpunkt):
    """(Minuten, Grund), um die man bei diesem Wetter frueher losfaehrt -
    oder (0, None). Dieselben Stufen wie wetterPuffer() in app.js; der
    Routendienst kennt weder Wetter noch Stau, also rechnet die App das
    selbst drauf statt nur zu warnen."""
    w = wetter_werte(koordinaten, zeitpunkt)
    if not w:
        return 0, None
    temp, regen, schnee, code = w
    if schnee > 0:
        return 20, "Schnee"
    if code in (56, 57, 66, 67):
        return 20, "gefrierendem Regen"
    if temp <= 2 and regen > 0:
        return 15, "Glättegefahr"
    if code in (95, 96, 99):
        return 10, "Gewitter"
    if code in (65, 82) or regen >= 4:
        return 10, "Starkregen"
    if code in (45, 48):
        return 10, "Nebel"
    return 0, None


def wetter(koordinaten, zeitpunkt):
    """Wetter an der Halle zur gegebenen Stunde als kurzer Text, oder None."""
    w = wetter_werte(koordinaten, zeitpunkt)
    if not w:
        return None
    try:
        temp, regen, schnee, code = w
        text = "%d °C, %s" % (round(temp), WETTER_CODES.get(code, "wechselhaft"))
        if schnee and schnee > 0:
            text += ". Schnee, mehr Zeit einplanen"
        elif temp <= 2 and (regen or 0) > 0:
            text += ". Glättegefahr"
        elif code in (56, 57, 66, 67):
            text += ". Gefrierender Regen, Glättegefahr"
        return text
    except Exception:
        return None


WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]

# Terminkalender im ESRW-Portal. Dort traegt jeder ein, wann er
# eingeteilt werden kann; eine Schnittstelle gibt es nicht, die App
# erinnert nur und fuehrt mit einem Tipp hin.
FREISCHALTUNG_URL = "https://www.esrw.de/portal/index.php?path=content&ccid=12"


def freischaltung_erinnerung(profil, jetzt, schon):
    """Mittwochs ab 18 Uhr: Freischaltung fuer die kommenden Wochen
    eintragen. Mitte der Woche, damit vor dem Wochenende noch Zeit ist;
    abschaltbar ("pushfreischaltung" = "0"). Gibt (schluessel, nutzlast)
    oder None."""
    if jetzt.weekday() != 2 or jetzt.hour < 18:
        return None
    if str(((profil or {}).get("einstellungen") or {}).get("pushfreischaltung") or "") == "0":
        return None
    k = "freischaltung|" + jetzt.date().isoformat()
    if k in schon:
        return None
    kw = (jetzt + timedelta(days=7)).isocalendar()[1]
    return (k, {"titel": "Freischaltung bei esrw.de",
                "text": "Sind deine Zeiten ab KW %d eingetragen? Ein Tipp öffnet den Terminkalender im ESRW-Portal." % kw,
                "url": FREISCHALTUNG_URL, "tag": "freischaltung"})
def marken_erinnerungen(marken, profile, jetzt, schon):
    """Eine Woche nach einem markierten Spiel (Stern in der Spielmappe,
    v70 spiel_marken): "Noch etwas zu erledigen?". Das Fenster ist zwei
    Tage breit - so lange merkt sich der Lauf, was raus ist, also kommt
    nichts doppelt, und ein Spiel um 21 Uhr wird am Morgen darauf
    erinnert statt nachts. Nur 9 bis 20 Uhr; abschaltbar ("pushmarken"
    = "0"). Liefert {user_id: [(schluessel, nutzlast)]}."""
    raus = {}
    if not 9 <= jetzt.hour < 20:
        return raus
    for m in marken or []:
        uid, kennung = m.get("user_id"), m.get("kennung")
        if not uid or not kennung or not m.get("beginn"):
            continue
        einst = ((profile or {}).get(uid) or {}).get("einstellungen") or {}
        if str(einst.get("pushmarken") or "") == "0":
            continue
        try:
            beginn = datetime.fromisoformat(str(m["beginn"]).replace("Z", "+00:00"))
        except ValueError:
            continue
        if beginn.tzinfo is None:
            beginn = beginn.replace(tzinfo=BERLIN)
        alter = jetzt - beginn
        if not timedelta(days=7) <= alter < timedelta(days=9):
            continue
        schluessel = "marke:" + kennung
        if schluessel in (schon or {}).get(uid, set()):
            continue
        paarung = m.get("paarung") or "ein Spiel"
        raus.setdefault(uid, []).append((schluessel, {
            "titel": "Markiertes Spiel",
            "text": "Du hattest %s markiert. Noch etwas zu erledigen?" % paarung,
            "url": "./#mitglieder/notizen/" + urllib.parse.quote(kennung, safe=""),
            "tag": "marke-" + kennung[:40]}))
    return raus


MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]


def vorlauf_zeit(profil, treff):
    """Wann die Spieltag-Erinnerung frueestens raus darf. Jeder stellt das
    selbst ein (Einstellungen -> Push): zur festen Stunde am Spieltag, eine
    Zahl Stunden vor dem Treffpunkt, oder am Abend davor."""
    wahl = str(((profil or {}).get("einstellungen") or {}).get("pushvorlauf") or "").strip()
    if wahl == "abend":
        davor = treff.date() - timedelta(days=1)
        return datetime.combine(davor, time(18, 0), tzinfo=BERLIN)
    if wahl.isdigit() and 0 < int(wahl) <= 48:
        return treff - timedelta(hours=int(wahl))
    return datetime.combine(treff.date(), time(ERINNERUNG_AB_STUNDE, 0), tzinfo=BERLIN)


def _ganzzahl(profil, schluessel, hoechstens):
    try:
        p = int(((profil or {}).get("einstellungen") or {}).get(schluessel) or 0)
    except (TypeError, ValueError):
        return 0
    return p if 0 <= p <= hoechstens else 0


def verkehr_puffer(profil):
    """Derselbe Aufschlag in Prozent, den die App auf die Fahrzeit rechnet -
    der Routendienst kennt keinen Stau (Einstellungen -> Puffer fuer
    Verkehr). Grenzen wie PUFFER_MAX in app.js."""
    return _ganzzahl(profil, "verkehr", 100)


def verkehr_reserve(profil):
    """Feste Minuten obendrauf (Parkplatz, Ortseingang) - RESERVE_MAX in app.js."""
    return _ganzzahl(profil, "verkehrmin", 60)


def mit_puffer(minuten, prozent, reserve):
    """Wie pufferRechnen() in app.js - beide muessen dieselbe Abfahrt nennen."""
    return round(minuten * (1 + prozent / 100.0)) + reserve


def puffer_text(prozent, reserve):
    if not prozent and not reserve:
        return "Stau nicht eingerechnet"
    teile = (["%d %%" % prozent] if prozent else []) + (["%d Min." % reserve] if reserve else [])
    return "inkl. " + " + ".join(teile) + " Puffer"


# Fassung 346: Was nicht eilt, kommt in einem Lauf gebuendelt. Spieltag,
# Abfahrt und Einteilungsaenderungen (ohne tag) bleiben einzeln - die
# braucht man sofort und mit eigenem Sprung bzw. Route-Knopf.
BUENDELBAR = ("woche", "abrechnen", "freischaltung", "mitfahrt", "pflege", "status", "steuer")


def buendelbar(n):
    t = (n or {}).get("tag") or ""
    return t in BUENDELBAR or t.startswith("marke-")


def buendeln(liste):
    """[(schluessel, nutzlast)] -> [([schluessel...], nutzlast)].

    Zwei oder mehr buendelbare Nachrichten werden eine: "3 Mitteilungen",
    je Zeile ein Titel, Tipp oeffnet den Verlauf. Unter "teile" stehen die
    einzelnen Nachrichten - der Service Worker legt sie einzeln in den
    Verlauf des Geraets. Web Push traegt rund 4 kB; die Teile werden
    gekuerzt, bis es passt."""
    einzeln = [([k], n) for k, n in liste if not buendelbar(n)]
    rest = [(k, n) for k, n in liste if buendelbar(n)]
    if len(rest) < 2:
        return einzeln + [([k], n) for k, n in rest]
    teile = [{"titel": n.get("titel") or "Mitteilung", "text": (n.get("text") or "")[:400], "url": n.get("url")}
             for _, n in rest]
    sammel = {"titel": "%d Mitteilungen" % len(rest),
              "text": "\n".join("• " + t["titel"] for t in teile)[:900],
              "url": "./#mitteilungen", "tag": "sammel", "teile": teile}
    laenge = 400
    while len(json.dumps(sammel, ensure_ascii=False).encode("utf-8")) > 3000 and laenge > 0:
        laenge -= 100
        for t in teile:
            t["text"] = t["text"][:laenge]
    return einzeln + [([k for k, _ in rest], sammel)]


def tages_art(n):
    """Fassung 347: die Art einer Nachricht fuer "pushtage" - oder None,
    wenn sie an jedem Tag kommt (Spieltag, Abfahrt, Aenderungen, alles
    mit eigenem Haken wie Mitfahrten: die waeren sonst verloren)."""
    t = (n or {}).get("tag") or ""
    if t.startswith("rechnung-") or t == "steuer":
        return "rechnung"
    if t.startswith("marke-"):
        return "marken"
    if t in ("abrechnen", "pflege"):
        return t
    return None


def am_tag_erlaubt(n, einstellungen, jetzt):
    """pushtage = {"abrechnen": "12345", ...} (1 = Montag), als JSON-Text
    aus den Einstellungen der App oder schon als dict. Fehlt die Art,
    kommt sie jeden Tag; ein leerer Text heisst: gar nicht."""
    art = tages_art(n)
    if not art:
        return True
    roh = (einstellungen or {}).get("pushtage")
    if isinstance(roh, str):
        try:
            roh = json.loads(roh) if roh.strip() else {}
        except ValueError:
            roh = {}
    if not isinstance(roh, dict) or roh.get(art) is None:
        return True
    return str(jetzt.isoweekday()) in str(roh[art])


def kennung_von(s):
    """Wie kennungVon() in app.js: die Registraturkennung, sonst Anstoss|Paarung."""
    return s.get("id") or "%s|%s" % (s.get("beginn", ""), s.get("paarung", ""))


def abgesagt(s):
    return bool((s.get("korrektur") or {}).get("abgesagt"))


def ohne_ausgeblendete(daten, raus):
    """Fassung 345: Spiele, die der Betreiber in der App ausgeblendet hat
    (spiel_korrekturen.geloescht), fallen hier heraus - wie in
    korrekturenAnwenden() der App. Die Pipeline liest das Feld nicht; in
    daten.json stehen sie also weiter. Bis 344 meldete der Pflege-Push
    deshalb Heimvereine und Hallen ausgeblendeter Spiele, die auf der
    Pflegeseite nicht vorkamen, und Spieltag, Abfahrt und Woche kamen
    auch fuer ein Spiel, das es in der App nicht mehr gab."""
    if not raus:
        return daten
    daten["spiele"] = [s for s in daten.get("spiele", []) if kennung_von(s) not in raus]
    for p in daten.get("personen", []):
        p["spiele"] = [s for s in p.get("spiele", []) if kennung_von(s) not in raus]
    return daten


def spiel_davor(spiele, beginn):
    """Das letzte eigene Spiel am selben Tag vor diesem (Fassung 368) - von
    dort faehrt man weiter, nicht von zuhause. Wie spielAmTag() in app.js."""
    davor = None
    for s in spiele:
        try:
            b = datetime.fromisoformat(s["beginn"]).astimezone(BERLIN)
        except (KeyError, ValueError):
            continue
        if b < beginn and b.date() == beginn.date() and not abgesagt(s) and (davor is None or b > davor[0]):
            davor = (b, s)
    return davor[1] if davor else None


def erinnerungen(person, profil, jetzt, schon):
    """Spieltag- und Abfahrt-Erinnerungen fuer eine Person. Liefert
    (schluessel, nutzlast)-Paare, die noch nicht verschickt wurden."""
    heraus = []
    strecken = (profil or {}).get("strecken") or {}
    puffer = verkehr_puffer(profil)
    reserve = verkehr_reserve(profil)
    for s in person.get("spiele", []):
        try:
            beginn = datetime.fromisoformat(s["beginn"]).astimezone(BERLIN)
            treff = datetime.fromisoformat(s["treffpunkt"]).astimezone(BERLIN)
        except (KeyError, ValueError):
            continue
        # Fassung 345: abgesagt heisst nicht hinfahren - kein Spieltag,
        # keine Abfahrt (die Aenderungsnachricht sagt die Absage selbst)
        if beginn < jetzt or abgesagt(s):
            continue
        ab_wann = vorlauf_zeit(profil, treff)
        # Mehr als der Vorlauf im Voraus interessiert niemanden - und die
        # Abfahrt-Erinnerung betrifft ohnehin nur den Spieltag selbst
        if beginn.date() != jetzt.date() and jetzt < ab_wann:
            continue
        kennung = s["beginn"] + "|" + s["paarung"]
        # Den Weg von Halle zu Halle legt die App unter "A → B" ab. Fehlt er,
        # steht lieber keine Abfahrt da als die von zuhause.
        davor = spiel_davor(person.get("spiele", []), beginn)
        strecke = strecken.get("%s → %s" % (davor.get("halle"), s.get("halle")) if davor else s.get("halle") or "") or {}
        if davor and davor.get("halle") == s.get("halle"):
            strecke = {}
        minuten = strecke.get("minuten")
        fort = "Weiterfahrt" if davor else "Losfahren"
        if minuten:
            minuten = mit_puffer(minuten, puffer, reserve)
        abfahrt = treff - timedelta(minutes=minuten) if minuten else None
        # Bei Schnee, Glaette, Starkregen frueher los (Fassung 322) - die
        # App zeigt dieselbe Zeit, sonst stuenden zwei Abfahrten im Raum.
        extra, grund = wetter_puffer(s.get("koordinaten"), abfahrt or treff) if abfahrt else (0, None)
        if extra:
            abfahrt -= timedelta(minutes=extra)

        k = "spieltag|" + kennung
        if jetzt >= ab_wann and k not in schon:
            text = "%s Uhr %s%s\nTreffpunkt %s Uhr · %s" % (
                beginn.strftime("%H:%M"), (s.get("liga") + ": ") if s.get("liga") else "",
                s.get("paarung", ""), treff.strftime("%H:%M"), s.get("halle") or "Halle unbekannt")
            if abfahrt:
                text += "\n%s ca. %s Uhr (%s km, %s%s)" % (
                    "Weiterfahrt" if davor else "Abfahrt", abfahrt.strftime("%H:%M"), strecke.get("km", "?"),
                    puffer_text(puffer, reserve),
                    (", %d Min. früher wegen %s" % (extra, grund)) if extra else "")
            w = wetter(s.get("koordinaten"), abfahrt or treff)
            if w:
                text += "\nWetter: " + w
            wann = "Heute" if beginn.date() == jetzt.date() else "Morgen" if beginn.date() == jetzt.date() + timedelta(days=1) else beginn.strftime("%d.%m.")
            # Am Spieltag zaehlt die Uhrzeit: "Heute 18:00 · Losfahren 16:20"
            # steht schon auf dem Sperrbildschirm, ohne die App zu oeffnen.
            if wann == "Heute" and abfahrt:
                titel = "Heute %s Uhr · %s %s" % (beginn.strftime("%H:%M"), fort, abfahrt.strftime("%H:%M"))
            else:
                titel = "%s: %s als %s" % (wann, s.get("paarung", "Spiel"), s.get("rolle", "SR"))
            heraus.append((k, {"titel": titel,
                               "text": text[:900],
                               "url": ("./#spiel/" + urllib.parse.quote(s["id"], safe="")) if s.get("id") else "./#" + person["slug"],
                               "ort": s.get("ort") or None, "tag": "spieltag"}))

        k = "abfahrt|" + kennung
        if abfahrt and beginn.date() == jetzt.date() and k not in schon:
            rest = (abfahrt - jetzt).total_seconds() / 60
            if 0 < rest <= ABFAHRT_FENSTER_MIN:
                heraus.append((k, {"titel": ("In ~%d Min. weiterfahren" if davor else "In ~%d Min. losfahren") % round(rest),
                                   "text": "%s, Treffpunkt %s Uhr. %s km bis %s.%s" % (
                                       s.get("paarung", ""), treff.strftime("%H:%M"),
                                       strecke.get("km", "?"), s.get("halle") or "zur Halle",
                                       (" %d Min. früher wegen %s." % (extra, grund)) if extra else ""),
                                   # Fassung 345: aufs Spiel wie die Spieltag-Nachricht -
                                   # unterwegs braucht man Halle und Route, nicht die Liste
                                   "url": ("./#spiel/" + urllib.parse.quote(s["id"], safe="")) if s.get("id") else "./#" + person["slug"],
                                   "ort": s.get("ort") or None, "tag": "abfahrt"}))
    return heraus


# Fassung 343: Die Vereinsfrage rechnet jetzt wie die Pflegeseite
# (vereinHaupt, vereinSchluessel, vereinNaechster, vereinKanon in
# mitglieder.js). Bis dahin kannte Python weder "SpG", noch "/", noch
# "1c", noch Aliase auf Teamnamen - die Seite sagte "alles ok", der Push
# meldete "Duesseldorfer EG 1c" und "SpG GSC Moers 1b" ohne Anschrift.
def _verein_haupt(name):
    n = re.sub(r"\s*!+\s*$", "", re.sub(r"\s+", " ", name or "")).strip()
    n = re.sub(r"\s+[-–]$", "", n).strip()
    # Spielgemeinschaft: die Rechnung geht an den ersten, gastgebenden
    # Verein. Nur "SpG" - "SG" steht oft fest im Vereinsnamen.
    n = re.sub(r"^(SpG|Spielgemeinschaft)\.?\s+", "", n, flags=re.I)
    if n.find("/") > 0:
        n = re.split(r"\s*/\s*", n)[0]
    while True:
        neu = re.sub(r"\s+(1[a-e]|U\s?\d{1,2}|II|III|IV|Damen|Frauen)$", "", n, flags=re.I).strip()
        if neu == n:
            return n
        n = neu


def _verein_schluessel(name):
    t = (name or "").lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        t = t.replace(a, b)
    t = re.sub(r"e\.\s?v\.?$", "", t)
    return re.sub(r"[^a-z0-9]", "", t)


def _abstand(a, b):
    vor = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        jetzt = [i]
        for j in range(1, len(b) + 1):
            jetzt.append(min(vor[j] + 1, jetzt[j - 1] + 1, vor[j - 1] + (a[i - 1] != b[j - 1])))
        vor = jetzt
    return vor[len(b)]


def _verein_kuerzel(name):
    return " ".join(re.findall(r"\b(E[A-Z]{0,3}|SC|SG|SPG|TUS|TSV)\b", (name or "").upper()))


def verein_kanon_rechner(vorschlag):
    """Gibt kanon(name) zurueck: der Name, unter dem die Anschrift steht.
    Alias, sonst ein offensichtlicher Tippfehler eines bekannten Vereins
    (ein Zeichen, ab zwoelf Zeichen zwei, eindeutig, gleiches Kuerzel)."""
    vorschlag = vorschlag or {}
    aliase = vorschlag.get("aliase") or {}
    bekannt = {}
    for n in [v.get("verein") for v in vorschlag.get("vereine") or []] + list(aliase.values()):
        h = _verein_haupt(n)
        k = _verein_schluessel(h)
        if k and k not in bekannt:
            bekannt[k] = h
    alias = {_verein_schluessel(_verein_haupt(a)): b for a, b in aliase.items()}

    def naechster(name):
        k = _verein_schluessel(name)
        if k in bekannt:
            return bekannt[k]
        if len(k) < 6:
            return None
        grenze = 2 if len(k) >= 12 else 1
        nah = sorted((_abstand(k, b), b) for b in bekannt if abs(len(b) - len(k)) <= grenze)
        if not nah or nah[0][0] > grenze or (len(nah) > 1 and nah[1][0] == nah[0][0]):
            return None
        a, b2 = _verein_kuerzel(name), _verein_kuerzel(bekannt[nah[0][1]])
        if a and b2 and a != b2:
            return None
        return bekannt[nah[0][1]]

    def kanon(name):
        h = _verein_haupt(name)
        a = alias.get(_verein_schluessel(h))
        if a:
            return a
        nah = naechster(h)
        return (alias.get(_verein_schluessel(nah)) or nah) if nah else h
    return kanon


def pflege_empfaenger(admins):
    """Wer den Pflege-Hinweis bekommt (Fassung 330).

    admins: Profile mit id und einstellungen, aeltestes Konto zuerst.
    Bis Fassung 329 ging er an jeden Admin - auch an die, die der Betreiber
    nur zum Freischalten ernannt hat. Jetzt bekommt ihn der Betreiber (das
    erste Admin-Konto), ausser er schaltet ihn ab ("pushpflege" = "0");
    andere Admins nur, wenn sie ihn selbst einschalten ("1")."""
    aus = []
    for i, p in enumerate(admins or []):
        wahl = str(((p or {}).get("einstellungen") or {}).get("pushpflege") or "")
        if wahl == "1" or (wahl == "" and i == 0):
            aus.append(p["id"])
    return aus


def verband_vergleich(url, service, daten, jetzt):
    """Zeiten und Hallen, bei denen der Verband etwas anderes nennt (2.05).

    Nur fuer den Pflege-Hinweis: vom Portal darf sonst niemand etwas merken."""
    import verband_abgleich
    q = urllib.parse.quote
    seit = lambda tage: q((jetzt - timedelta(days=tage)).astimezone(timezone.utc).isoformat())
    verband = api(url, service, "portal_spiele?select=id,quelle,gesehen,beginn,zeit_offen,liga,heim,gast,ort,art,weg,abgesagt&beginn=gte." + seit(1)) or []
    verband = verband_abgleich.frisch(verband, jetzt)
    if not verband:
        return None
    verlegt = api(url, service, "portal_aenderungen?select=spiel,vorher_beginn&art=eq.verlegt&am=gte." + seit(60)) or []
    geprueft = {"halle": set(), "zeit": set()}
    for z in api(url, service, "namen_geprueft?select=art,name&art=in.(halle,zeit)") or []:
        geprueft[z["art"]].add(z["name"])
    spiele = [s for s in daten.get("spiele", []) if not abgesagt(s)]
    return verband_abgleich.abweichungen(spiele, verband, verlegt, daten.get("adressen"), geprueft, jetzt, kennung_von)


def pflege_hinweis(daten, adressen, vorschlag, wartend, jetzt, meldungen=0, saison_neu=None, verband=None):
    """Was der Betreiber nachpflegen sollte, gesammelt in einer Nachricht:
    Hallen, die die Pipeline nicht erkennt, Heimvereine der naechsten zwei
    Wochen ohne Anschrift, Konten, die auf die Freischaltung warten.

    Bis Fassung 321 stand das nur in der Lage der Pflegeseite - man musste
    nachsehen. Die Nachricht kommt nur, wenn sich die Liste geaendert hat
    (der Schluessel ist ihr Abdruck), damit sie nicht jede Stunde dasselbe
    sagt. Gibt (schluessel, nutzlast) oder None."""
    bis = jetzt + timedelta(days=14)
    hallen, vereine = set(), set()
    kanon = verein_kanon_rechner(vorschlag)
    bekannt = set()
    for v in adressen:
        bekannt |= {_verein_schluessel(v), _verein_schluessel(_verein_haupt(v)), _verein_schluessel(kanon(v))}
    keine = {_verein_schluessel(v) for v in (vorschlag or {}).get("keine_vereine") or []}
    for s in daten.get("spiele", []):
        try:
            b = datetime.fromisoformat(s["beginn"]).astimezone(BERLIN)
        except (KeyError, ValueError):
            continue
        if not (jetzt <= b <= bis):
            continue
        if s.get("halle_erkannt") is False:
            # Fassung 345: mit dem Ort, der esrw.de angibt - zuordnen
            # muss man den, nicht den Heimverein
            hallen.add(s.get("paarung", "?") + (" (in %s)" % s["ort_hinweis"] if s.get("ort_hinweis") else ""))
        liga = (s.get("liga") or "").upper()
        if re.search(r"\bDA\b|AUSWAHL", liga):
            continue
        heim = re.split(r"\s+[-–]\s+", s.get("paarung") or "")[0].strip()
        # Wie keinVerein() in mitglieder.js: Turnierspiele haben keinen Verein
        if re.match(r"(Finale|Halbfinale|Spiel um|Platz \d)", heim, re.I):
            continue
        v = kanon(heim)
        if {_verein_schluessel(heim), _verein_schluessel(_verein_haupt(heim)), _verein_schluessel(v)} & keine:
            continue
        k = _verein_schluessel(v)
        if len(v) > 2 and k not in bekannt and _verein_schluessel(_verein_haupt(v)) not in bekannt:
            vereine.add(v)
    teile = []
    # Version 2.05: steht vorn, weil es ein Spiel in den naechsten Tagen
    # treffen kann
    zeiten, orte = (verband or {}).get("zeiten") or [], (verband or {}).get("hallen") or []
    if zeiten:
        teile.append("Verband nennt %s: %s" % ("eine andere Zeit" if len(zeiten) == 1 else "%d andere Zeiten" % len(zeiten), ", ".join(zeiten[:3])))
    if orte:
        teile.append("Verband nennt %s: %s" % ("eine andere Halle" if len(orte) == 1 else "%d andere Hallen" % len(orte), ", ".join(orte[:3])))
    if hallen:
        teile.append("%d Spiel(e) ohne erkannte Halle: %s" % (len(hallen), ", ".join(sorted(hallen)[:3])))
    if vereine:
        teile.append("%d Heimverein(e) ohne Anschrift: %s" % (len(vereine), ", ".join(sorted(vereine)[:4])))
    if wartend:
        teile.append("%d Konto/Konten warten auf die Freischaltung" % wartend)
    # Fassung 338: gemeldete Probleme (v71) sofort, nicht erst im Wochenbericht
    if meldungen:
        teile.append("%d gemeldete(s) Problem(e) offen" % meldungen)
    # Fassung 339: eine neue Saison hat angefangen (Tabelle saisons, v73),
    # und Gebuehren, Spielzeiten und Co. sind noch nicht uebernommen
    if saison_neu:
        teile.append("Neue Saison %s erkannt - Admin, Saisonwechsel" % saison_neu)
    if not teile:
        return None
    # Fassung 343: der Tipp oeffnet den Bereich des ersten Punkts, nicht
    # die Admin-Startseite (#mitglieder/admin/<bereich>, app.js)
    ziel = ("verband" if zeiten or orte else "hallen" if hallen else "adressen" if vereine else "freischaltung" if wartend
            else "probleme" if meldungen else "saison")
    abdruck = hashlib.sha1(json.dumps([sorted(hallen), sorted(vereine), wartend] + ([meldungen] if meldungen else [])
                                      + ([saison_neu] if saison_neu else []) + ([zeiten, orte] if zeiten or orte else []))
                           .encode("utf-8")).hexdigest()[:12]
    return ("pflege|" + abdruck, {"titel": "Pflege: %d Punkt%s offen" % (len(teile), "" if len(teile) == 1 else "e"),
                                  "text": "\n".join(teile)[:900], "url": "./#mitglieder/admin/" + ziel, "tag": "pflege"})


def saison_offen(api, url, service):
    """Die neueste Saison mit Spielen, wenn der Betreiber sie noch nicht
    vorbereitet hat (v73), sonst None. Fehlt die Tabelle: None."""
    try:
        z = api(url, service, "saisons?select=saison,vorbereitet&erstes_spiel=not.is.null&order=saison.desc&limit=1") or []
    except Exception:
        return None
    return z[0]["saison"] if z and not z[0].get("vorbereitet") else None


def meldung_nachrichten(zeilen, jetzt, schon):
    """Antwort oder "erledigt" auf eine Meldung unter "Problem melden"
    (v71/v72) an den, der sie geschickt hat. Je Antwort einmal (der
    Schluessel traegt ihre Zeit - eine zweite Antwort kommt wieder), ein
    "erledigt" ohne Antwort einmal je Meldung. Nur was in den letzten zwei
    Tagen geschah: so lange merkt sich der Lauf, was raus ist.
    Liefert {user_id: [(schluessel, nutzlast)]}."""
    raus = {}
    seit = jetzt - timedelta(days=2)
    for z in zeilen or []:
        uid = z.get("user_id")
        if not uid:
            continue
        def frisch(feld):
            try:
                t = datetime.fromisoformat(str(z.get(feld) or "").replace("Z", "+00:00"))
            except ValueError:
                return None
            return t if t >= seit else None
        text = (z.get("text") or "").strip()
        # 2.15: ein Vorschlag zu Halle oder Uhrzeit fuehrt zum Spiel. Bei 120
        # Zeichen ist die Adresse gekappt und trifft keins mehr.
        vorschlag = z.get("geraet") in ("Hallenhinweis", "Zeithinweis")
        seite = str(z.get("seite") or "")
        zum_spiel = vorschlag and seite.startswith("#spiel/") and len(seite) < 120
        kurz = text if len(text) <= 60 else text[:58].rstrip() + "…"
        if z.get("antwort") and frisch("antwort_am"):
            k = "meldung:%s:%s" % (z.get("id"), str(z.get("antwort_am"))[:19])
            titel = "Antwort auf deinen Vorschlag" if vorschlag else "Antwort auf deine Meldung"
            # Ein Grund ("Bleibt so") steht hinten und fiele bei 180 weg
            rumpf = z["antwort"].strip()[:280 if vorschlag else 180]
        elif z.get("erledigt") and frisch("erledigt"):
            k = "meldung:%s:erledigt" % z.get("id")
            titel = "Dein Vorschlag wurde geprüft" if vorschlag else "Dein gemeldetes Problem ist erledigt"
            rumpf = "„%s“. Danke fürs Melden!" % kurz
        else:
            continue
        if k in (schon or {}).get(uid, set()):
            continue
        raus.setdefault(uid, []).append((k, {"titel": titel, "text": rumpf,
                                            "url": "./#spiel/" + urllib.parse.quote(seite[7:], safe="") if zum_spiel else "./#mitglieder/melden",
                                            "tag": "meldung-%s" % z.get("id")}))
    return raus


def euro_text(betrag):
    return ("%.2f" % float(betrag or 0)).replace(".", ",") + " €"


def rechnung_erinnerungen(rechnungen, bezahlt, jetzt, schon, ab_tagen=30, auto=None):
    """Offene Rechnungen ohne Zahlungseingang seit ab_tagen Tagen: je Rechnung
    eine Nachricht, hoechstens einmal je ab_tagen (der Schluessel enthaelt
    die Stufe: 30, 60, 90 Tage). bezahlt ist eine Menge (user_id, kennung)
    der abgehakten Spiele - sind alle Spiele einer Rechnung abgehakt, ist
    sie bezahlt, auch wenn gezahlt_am noch fehlt (das traegt erst die App
    beim naechsten Oeffnen nach). Liefert {user_id: [(schluessel, nutzlast)]}.

    auto (Fassung 352): die user_ids, bei denen eine Rechnung nach dem
    Spiel als bezahlt gilt. Die App vermerkt das erst beim Oeffnen - wer
    einen Monat nicht hineinsah, bekaeme sonst eine Mahnung fuer eine
    Rechnung, die er selbst als bezahlt fuehrt. Bei ihnen zaehlt nur, was
    von Hand zurueckgestellt ist (felder.offen_gehalten)."""
    raus = {}
    for r in rechnungen or []:
        # Entfallen (Fassung 358): das Spiel fiel aus, es kommt kein Geld
        if r.get("gezahlt_am") or not r.get("user_id") or (r.get("felder") or {}).get("entfallen"):
            continue
        if auto and r["user_id"] in auto and not ((r.get("felder") or {}).get("offen_gehalten")):
            continue
        try:
            datum = datetime.fromisoformat(str(r.get("datum"))[:10]).date()
        except ValueError:
            continue
        alter = (jetzt.date() - datum).days
        if alter < ab_tagen:
            continue
        k = r.get("kennungen") or []
        if k and all((r["user_id"], x) in bezahlt for x in k):
            continue
        schluessel = "rechnung|%s|%d" % (r.get("id"), alter // ab_tagen)
        if schluessel in schon.get(r["user_id"], set()):
            continue
        raus.setdefault(r["user_id"], []).append((schluessel, {
            "titel": "Rechnung %s seit %d Tagen offen" % (r.get("nummer") or "", alter),
            "text": "%s · %s: noch kein Zahlungseingang vermerkt. In der App kannst du eine Erinnerung teilen." % (
                r.get("verein") or "Verein", euro_text(r.get("betrag"))),
            "url": "./#mitglieder/abrechnung", "tag": "rechnung-%s" % r.get("id")}))
    return raus


def gesuche_pflegen(url, service, daten, jetzt, nachrichten, nachtragen):
    """Offene Gesuche schliessen, sobald esrw.de den Suchenden nicht mehr im
    Spiel fuehrt; Helfer erledigter Gesuche benachrichtigen."""
    spiele_von = {s["beginn"] + "|" + s["paarung"]: s for s in daten.get("spiele", [])}
    offen = api(url, service, "gesuche?select=id,slug,kennung&status=in.(offen,vereinbart)") or []
    for g in offen:
        s = spiele_von.get(g["kennung"])
        if not s or not s.get("besetzung"):
            continue
        if all(b.get("slug") != g["slug"] for b in s["besetzung"]):
            api(url, service, "gesuche?id=eq." + urllib.parse.quote(g["id"]), "PATCH",
                {"status": "erledigt", "erledigt_am": jetzt.astimezone(timezone.utc).isoformat()})
    # Angebot angenommen: der Helfer bekommt Bescheid
    vereinbart = api(url, service, "gesuche?select=id,name,paarung,beginn,vereinbart_mit&status=eq.vereinbart&vereinbart_gemeldet=eq.false") or []
    for g in vereinbart:
        if g.get("vereinbart_mit"):
            nachrichten.setdefault(g["vereinbart_mit"], []).append((None, {
                "titel": "Tausch vereinbart",
                "text": "%s nimmt dein Angebot für %s (%s Uhr) an. Der Obmann wird informiert. Warte auf die Umteilung auf esrw.de." % (
                    g.get("name", "?"), g.get("paarung", ""), uhr(g["beginn"]) if g.get("beginn") else "?"),
                "url": "./#mitglieder/tausch"}))
        nachtragen.append(("gesuche?id=eq." + urllib.parse.quote(g["id"]), {"vereinbart_gemeldet": True}))
    zu_melden = api(url, service, "gesuche?select=id,name,paarung,beginn&status=eq.erledigt&gemeldet=eq.false") or []
    for g in zu_melden:
        helfer = api(url, service, "angebote?select=user_id&gesuch_id=eq." + urllib.parse.quote(g["id"])) or []
        for a in helfer:
            nachrichten.setdefault(a["user_id"], []).append((None, {
                "titel": "Gesuch erledigt",
                "text": "%s hat für %s (%s Uhr) Ersatz gefunden. Danke fürs Anbieten." % (
                    g.get("name", "?"), g.get("paarung", ""), uhr(g["beginn"]) if g.get("beginn") else "?"),
                "url": "./#mitglieder/tausch"}))
        nachtragen.append(("gesuche?id=eq." + urllib.parse.quote(g["id"]), {"gemeldet": True}))


PAPIERKORB_TAGE = 30


def papierkorb_leeren(url, service, jetzt, rufe=None, weg=None):
    """Papierkorb (v94): nach 30 Tagen gehen Zeile und Dateien endgueltig.

    Die Zeile schreibt das Mitglied selbst. Deshalb zaehlt nur eine Datei im
    eigenen Ordner - sonst liesse sich hier eine fremde eintragen und
    loeschen. Und nur eine, an der nichts mehr haengt: wurde zurueckgeholt
    und die Zeile blieb stehen, waere sonst der Beleg weg."""
    def q(t):
        return urllib.parse.quote(t, safe="")
    if rufe is None:
        def rufe(pfad, methode="GET"):
            return api(url, service, pfad, methode)
    if weg is None:
        import dateien_sichern

        def weg(ablage, pfad):
            dateien_sichern.frage("DELETE", "object/" + ablage, {"prefixes": [pfad]})
    grenze = (jetzt - timedelta(days=PAPIERKORB_TAGE)).astimezone(timezone.utc).isoformat()
    n = 0
    for z in rufe("papierkorb?select=id,user_id,dateien&geloescht_am=lt.%s&order=id&limit=200" % q(grenze)) or []:
        for d in z.get("dateien") or []:
            ablage, _, pfad = d.partition("/")
            if ablage not in ("belege", "dokumente") or not pfad.startswith(z["user_id"] + "/") or ".." in pfad:
                continue
            if ablage == "belege":
                menge = '{"%s"}' % pfad.replace("\\", "\\\\").replace('"', '\\"')
                haengt = rufe("einsaetze?select=id&user_id=eq.%s&belege=cs.%s&limit=1" % (z["user_id"], q(menge)))
            else:
                haengt = rufe("spiel_dokumente?select=id&pfad=eq.%s&limit=1" % q(pfad))
            if not haengt:
                weg(ablage, pfad)
        rufe("papierkorb?id=eq.%s" % z["id"], "DELETE")
        n += 1
    return n


def dokument_nachrichten(zeilen, profil_von, schon, frei):
    """Neues Dokument am Spiel (2.22): das uebrige Gespann bekommt Bescheid.

    Gemerkt in push_gesendet mit Spiel und Zeitpunkt, nicht mit der id der
    Zeile: wer Seiten nachreicht, bekommt eine neue Zeile mit altem "angelegt".
    frei: fuer alle, sonst nur Admins (Beta). -> {user_id: [(schluessel, nutzlast)]}"""
    uid_von = {p.get("slug"): uid for uid, p in profil_von.items() if p.get("slug")}
    raus = {}
    for z in zeilen or []:
        for slug in set(g for g in (z.get("gespann") or []) if isinstance(g, str)):
            uid = uid_von.get(slug)
            if not uid or uid == z.get("user_id") or slug == z.get("slug"):
                continue
            p = profil_von[uid]
            if not frei and not p.get("admin"):
                continue
            if str((p.get("einstellungen") or {}).get("pushdokument") or "") == "0":
                continue
            k = "dokument|%s|%s" % (z.get("kennung") or "", z.get("angelegt") or "")
            if k not in schon.get(uid, set()):
                raus.setdefault(uid, {}).setdefault((z.get("kennung") or "", z.get("user_id")), []).append((k, z))
    fertig = {}
    for uid, gruppen in raus.items():
        for (kennung, _), liste in gruppen.items():
            z = liste[0][1]
            wer = (z.get("name") or "").split(",")[-1].strip() or "Jemand aus dem Gespann"
            was = {"spielbericht": "den Spielbericht", "zusatzmeldung": "eine Zusatzmeldung"}.get(z.get("art"), "ein Dokument")
            if len(liste) > 1:
                was = "%d Dokumente" % len(liste)
            n = {"titel": "%s hat %s angehängt" % (wer, was), "text": (z.get("paarung") or "Dein Spiel")[:120],
                 "url": "./#spiel/" + urllib.parse.quote(kennung, safe=""), "tag": "dokument-" + kennung}
            # Jeder Schluessel braucht eine Nachricht; mehrere Dokumente sind eine
            fertig.setdefault(uid, []).append(([k for k, _ in liste], n))
    return fertig


def nur_freigeschaltete(profile):
    """Den Namen waehlt man bei der Registrierung selbst: bis zur
    Freischaltung bekaeme sonst ein Fremder die Spiele dieses Namens per Push."""
    return [p for p in profile if p.get("freigeschaltet") or p.get("admin")]


def main():
    url = os.environ.get("SUPABASE_URL", "").strip()
    service = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    vapid = os.environ.get("VAPID_PRIVATE", "").strip()
    # Apple lehnt einen VAPID-Absender ab, den es nicht erreichen kann. Mit
    # einem Platzhalter schlugen alle Pushes fehl, waehrend der Lauf gruen
    # blieb - deshalb hier Schluss, wenn die Adresse fehlt.
    kontakt = os.environ.get("VAPID_KONTAKT", "").strip()
    if not (url and service and vapid):
        print("Push: SUPABASE_URL, SUPABASE_SERVICE_KEY oder VAPID_PRIVATE fehlt - nichts zu tun.")
        return 0
    # Vor allem anderen: weiter unten endet der Lauf, wenn niemand Push anhat
    try:
        geleert = papierkorb_leeren(url, service, datetime.now(timezone.utc))
        if geleert:
            print("Papierkorb: %d Eintraege nach %d Tagen geleert." % (geleert, PAPIERKORB_TAGE))
    except Exception as e:
        # Nur die Art: in der Meldung koennte ein Dateiname stehen
        print("Papierkorb: nicht geleert (v94?): %s %s" % (type(e).__name__, getattr(e, "code", "")), file=sys.stderr)
    if not kontakt:
        print("Push: VAPID_KONTAKT fehlt (mailto:... oder https://...) - ohne "
              "erreichbaren Absender lehnen Apple und andere die Pushes ab.", file=sys.stderr)
        return 0

    try:
        from pywebpush import webpush, WebPushException
    except ImportError:
        print("Push: pywebpush fehlt (pip install pywebpush).")
        return 0

    aenderungen = lade_json("aenderungen.json", {}).get("personen", {})
    daten = lade_json(os.path.join("docs", "daten.json"), {})
    try:
        raus = {z.get("kennung") for z in (api(url, service, "spiel_korrekturen?select=kennung&geloescht=eq.true") or [])
                if z.get("kennung")}
    except Exception as e:
        raus = set()
        print("Push: ausgeblendete Spiele nicht lesbar: %s" % str(e)[:120], file=sys.stderr)
    ohne_ausgeblendete(daten, raus)
    personen = {p["slug"]: p for p in daten.get("personen", [])}
    jetzt = datetime.now(BERLIN)

    # Alle Profile mit Push-Abo - ohne Abo gibt es nichts zu schicken
    abos = alle(url, service, "push_abos?select=id,user_id,endpoint,p256dh,auth", "id")
    if not abos:
        print("Push: niemand hat Push an.")
        return 0
    ids = sorted({a["user_id"] for a in abos})
    profile = nur_freigeschaltete(api(
        url, service, "profile?select=id,slug,strecken,einstellungen,freigeschaltet,admin&id=in.(%s)" % ",".join(ids)) or [])
    profil_von = {p["id"]: p for p in profile}
    # Auch fuer alles, was weiter unten ueber den Namen gesucht wird
    abos = [a for a in abos if a["user_id"] in profil_von and push_adresse_ok(a["endpoint"])]

    # Abgeschaltete Funktionen (Admin -> Funktionen) bekommen keinen Push
    funktionen = {}
    buch_fehler = []
    try:
        for z in api(url, service, "funktionen?select=schluessel,aktiv") or []:
            funktionen[z["schluessel"]] = bool(z["aktiv"])
    except Exception as e:
        # Ohne die Tabelle gilt alles als eingeschaltet. Abgeschaltete
        # Funktionen schicken dann trotzdem Push - das Verhalten lassen wir
        # (sonst kaeme bei einem Aussetzer gar nichts mehr), aber still darf
        # es nicht sein.
        buch_fehler.append("funktionen nicht lesbar: %s" % str(e)[:90])
        print("Push: Funktionstabelle nicht lesbar (%s) - es gilt alles als "
              "eingeschaltet." % str(e)[:90], file=sys.stderr)
    def an(schluessel, standard=True):
        return funktionen.get(schluessel, standard)

    # Was heute schon rausging (Erinnerungen), damit nichts doppelt kommt
    seit = (jetzt - timedelta(days=2)).astimezone(timezone.utc).isoformat()
    gesendet = alle(url, service, "push_gesendet?select=user_id,schluessel&gesendet=gte."
                    + urllib.parse.quote(seit), "id")
    schon = {}
    for g in gesendet:
        schon.setdefault(g["user_id"], set()).add(g["schluessel"])

    # Nachrichten je Nutzer einsammeln
    nachrichten = {}   # user_id -> [(schluessel oder None, nutzlast)]
    # "Erledigt"-Haken erst setzen, wenn verschickt wurde. Standen sie vor
    # dem Senden, war eine Benachrichtigung bei jedem Abbruch dazwischen
    # endgueltig weg: die Zeile gilt als gemeldet, gesehen hat sie niemand.
    nachtragen = []    # [(pfad, nutzlast)] - nach der Sendeschleife
    for uid, profil in profil_von.items():
        slug = profil.get("slug")
        if not slug:
            continue
        liste = []
        mit_gespann = str(((profil or {}).get("einstellungen") or {}).get("pushgespann") or "") != "0"
        n = aenderungs_nachricht(slug, aenderungen.get(slug) or {}, mit_gespann)
        if n:
            liste.append((None, n))
        if slug in personen:
            liste.extend(erinnerungen(personen[slug], profil, jetzt, schon.get(uid, set())))
        if liste:
            nachrichten[uid] = liste
    # Sonntags ab 18 Uhr: Vorschau auf die Woche (abschaltbar in den Einstellungen)
    if jetzt.weekday() == 6 and jetzt.hour >= 18:
        k = "woche|" + jetzt.date().isoformat()
        for uid, profil in profil_von.items():
            slug = profil.get("slug")
            if not slug or slug not in personen or k in schon.get(uid, set()):
                continue
            if ((profil.get("einstellungen") or {}).get("pushwoche")) == "0":
                continue
            bis = jetzt + timedelta(days=7)
            zeilen = []
            for s in personen[slug].get("spiele", []):
                try:
                    b = datetime.fromisoformat(s["beginn"]).astimezone(BERLIN)
                except (KeyError, ValueError):
                    continue
                if jetzt < b <= bis and not abgesagt(s):
                    zeilen.append((b, "%s %s %s%s · %s" % (WOCHENTAGE[b.weekday()], b.strftime("%H:%M"),
                                  (s.get("liga") + " ") if s.get("liga") else "", s.get("paarung", ""), s.get("halle") or "?")))
            if not zeilen:
                continue
            # Nach Anstoss: eine verlegte Partie steht in der Liste noch am alten Platz
            zeilen = [z for _, z in sorted(zeilen, key=lambda x: x[0])]
            nachrichten.setdefault(uid, []).append((k, {
                "titel": "Deine Woche: %d %s" % (len(zeilen), "Spiel" if len(zeilen) == 1 else "Spiele"),
                "text": "\n".join(zeilen)[:900], "url": "./#plan", "tag": "woche"}))

    # Betreiber: was nachzupflegen ist (Fassung 322). Nur zwischen 8 und
    # 21 Uhr, und nur, wenn sich die Liste seit der letzten Nachricht
    # geaendert hat - das "schon" reicht zwei Tage zurueck, laenger fragen
    # wir die Tabelle eigens.
    if 8 <= jetzt.hour < 21:
        try:
            admins = [uid for uid in pflege_empfaenger(
                api(url, service, "profile?select=id,einstellungen&admin=eq.true&order=angelegt.asc") or [])
                if uid in profil_von]
            if admins:
                # Fassung 343: wie die Pflegeseite zaehlt nur eine Anschrift
                # mit Strasse - ohne die laesst sich keine Rechnung schreiben
                anschriften = api(url, service, "vereine_adressen?select=verein,strasse") or []
                adressen = [z.get("verein") for z in anschriften
                            if z.get("verein") and str(z.get("strasse") or "").strip()]
                wartend = len(api(url, service, "profile?select=id&freigeschaltet=eq.false&admin=eq.false") or [])
                try:
                    offen = len(api(url, service, "rueckmeldungen?select=id&erledigt=is.null") or [])
                except Exception:
                    offen = 0          # v71 fehlt - dann eben ohne
                # Fassung 343 (v76): in der App ignorierte Vereine zaehlen
                # wie keine_vereine der Vorschlagsdatei
                vorschlag = lade_json(os.path.join("docs", "vereine-vorschlag.json"), {}) or {}
                try:
                    ign = [z.get("verein") for z in (api(url, service, "vereine_ignoriert?select=verein") or []) if z.get("verein")]
                except Exception:
                    ign = []
                vorschlag["keine_vereine"] = list(vorschlag.get("keine_vereine") or []) + ign
                # Fassung 345: wie vereinAdressenLaden() kennt die
                # Tippfehler-Suche auch jeden Namen aus der Tabelle, nicht
                # nur die der Vorschlagsdatei - "Neuser EV" fand die Seite
                # bei "Neusser EV", der Push nicht
                vorschlag["vereine"] = list(vorschlag.get("vereine") or []) + [
                    {"verein": z["verein"]} for z in anschriften if z.get("verein")]
                try:
                    verband = verband_vergleich(url, service, daten, jetzt)
                except Exception as e:
                    verband = None         # der Rest der Pflege haengt nicht daran
                    print("Push: Vergleich mit dem Verband nicht moeglich: %s" % type(e).__name__, file=sys.stderr)
                n = pflege_hinweis(daten, adressen, vorschlag, wartend, jetzt, offen, saison_offen(api, url, service), verband)
                if n:
                    frueher = {g["user_id"] for g in (api(url, service, "push_gesendet?select=user_id&schluessel=eq."
                                                           + urllib.parse.quote(n[0])) or [])}
                    for uid in admins:
                        if uid not in frueher:
                            nachrichten.setdefault(uid, []).append(n)
        except Exception as e:
            print("Push: Pflege-Hinweis nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Mittwochs: an die Freischaltung im ESRW-Portal erinnern
    for uid, profil in profil_von.items():
        if not profil.get("slug"):
            continue
        n = freischaltung_erinnerung(profil, jetzt, schon.get(uid, set()))
        if n:
            nachrichten.setdefault(uid, []).append(n)

    # Anfang Januar: Jahresblatt fuers Finanzamt erinnern (einmal je Jahr)
    if an("abrechnung") and jetzt.month == 1 and 2 <= jetzt.day <= 14 and jetzt.hour >= 17:
        jahr = jetzt.year - 1
        k = "steuer|%d" % jahr
        try:
            laenger = (jetzt - timedelta(days=40)).astimezone(timezone.utc).isoformat()
            schon_jahr = {g["user_id"] for g in (api(url, service, "push_gesendet?select=user_id,schluessel&schluessel=eq." + urllib.parse.quote(k) + "&gesendet=gte." + urllib.parse.quote(laenger)) or [])}
            mit_eintraegen = api(url, service, "einsaetze?select=user_id&beginn=gte.%d-01-01&beginn=lt.%d-01-01&user_id=in.(%s)" % (jahr, jahr + 1, ",".join(ids))) or []
            for uid in sorted({e["user_id"] for e in mit_eintraegen}):
                if uid in schon_jahr:
                    continue
                nachrichten.setdefault(uid, []).append((k, {
                    "titel": "Steuerjahr %d: Jahresblatt bereit" % jahr,
                    "text": "In der Abrechnung unter „Steuerjahre“: Jahresblatt drucken oder CSV, mit Vergütung, Fahrtkosten, Verpflegung und Auslagen.",
                    "url": "./#mitglieder/abrechnung", "tag": "steuer"}))
        except Exception as e:
            print("Push: Steuer-Erinnerung nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Antworten auf "Problem melden" (Fassung 338). Ohne v72 (antwort)
    # wenigstens das "erledigt".
    try:
        seit2 = urllib.parse.quote((jetzt - timedelta(days=2)).astimezone(timezone.utc).isoformat())
        try:
            zeilen = api(url, service, "rueckmeldungen?select=id,user_id,text,seite,geraet,erledigt,antwort,antwort_am"
                         "&or=(erledigt.gte.%s,antwort_am.gte.%s)" % (seit2, seit2)) or []
        except Exception:
            zeilen = api(url, service, "rueckmeldungen?select=id,user_id,text,erledigt&erledigt=gte." + seit2) or []
        for uid, liste in meldung_nachrichten(zeilen, jetzt, schon).items():
            nachrichten.setdefault(uid, []).extend(liste)
    except Exception as e:
        print("Push: Meldungen nicht gelesen: %s" % str(e)[:120], file=sys.stderr)

    # Markierte Spiele eine Woche danach (Fassung 337). Fehlt v70, bleibt
    # es still bei einer Zeile im Protokoll.
    if an("notizen"):
        try:
            von = (jetzt - timedelta(days=9)).astimezone(timezone.utc).isoformat()
            bis = (jetzt - timedelta(days=7)).astimezone(timezone.utc).isoformat()
            marken = api(url, service, "spiel_marken?select=user_id,kennung,beginn,paarung&beginn=gt."
                         + urllib.parse.quote(von) + "&beginn=lte." + urllib.parse.quote(bis)) or []
            for uid, liste in marken_erinnerungen(marken, profil_von, jetzt, schon).items():
                nachrichten.setdefault(uid, []).extend(liste)
        except Exception as e:
            print("Push: markierte Spiele nicht gelesen: %s" % str(e)[:120], file=sys.stderr)

    # Ankuendigungen vom Admin, die als Push markiert sind - an alle
    ank = []
    try:
        ank = api(url, service, "ankuendigungen?select=id,titel,text,an_slugs&push=eq.true&push_gesendet=is.null") or []
    except Exception as e:
        print("Push: Ankuendigungen nicht lesbar: %s" % str(e)[:120], file=sys.stderr)
    for a in ank:
        # Nicht "an" nennen: so hiess die Funktion, die weiter unten fragt,
        # ob eine Funktion eingeschaltet ist. Eine wartende Ankuendigung hat
        # sie ueberschrieben, und ab da stand in an("gespann") ein TypeError.
        # Der Lauf starb vor dem Senden, die Ankuendigung blieb unmarkiert -
        # also jede Stunde aufs Neue, und keine einzige Nachricht ging raus.
        ziel_slugs = a.get("an_slugs") or None
        for uid in ids:
            if ziel_slugs and (profil_von.get(uid) or {}).get("slug") not in ziel_slugs:
                continue
            nachrichten.setdefault(uid, []).append((None, {
                "titel": ("Nachricht: " if ziel_slugs else "Ankündigung: ") + a["titel"], "text": (a.get("text") or "")[:900], "url": "./#mitglieder/info"}))

    # Termine vom Betreiber: am Vortag (ab 17 Uhr) an alle erinnern
    if jetzt.hour >= 17:
        morgen = (jetzt + timedelta(days=1)).date().isoformat()
        try:
            termine = api(url, service, "ankuendigungen?select=id,titel,text,an_slugs&termin=eq.%s&erinnert=is.null" % morgen) or []
        except Exception as e:
            termine = []
            print("Push: Termine nicht lesbar: %s" % str(e)[:120], file=sys.stderr)
        for t in termine:
            for uid in ids:
                nachrichten.setdefault(uid, []).append((None, {
                    "titel": "Morgen: " + t["titel"], "text": (t.get("text") or "")[:400], "url": "./#mitglieder/info"}))
            try:
                nachtragen.append(("ankuendigungen?id=eq." + urllib.parse.quote(t["id"]),
                                   {"erinnert": jetzt.astimezone(timezone.utc).isoformat()}))
            except Exception:
                pass

    # Gespann-Notizen: die anderen im Gespann bekommen Bescheid
    try:
        neu = api(url, service, "spielkommentare?select=id,name,slug,paarung,beginn,gespann,text&gemeldet=eq.false") if an("gespann") else []
        neu = neu or []
        if neu:
            slug_zu_uid = {}
            # Die Slugs stehen so im Kommentar, wie ihn ein Mitglied
            # geschrieben hat. Unkodiert haengt ein "&" einen Parameter an
            # die Abfrage mit dem Service-Schluessel, und ein Zeichen, das
            # urllib nicht mag, liess den ganzen Block auffliegen - dann
            # blieben die Gespann-Notizen fuer alle liegen.
            slugs = sorted({g for k in neu for g in (k.get("gespann") or [])
                            if isinstance(g, str) and re.fullmatch(r"[a-z0-9-]{1,80}", g)})
            for p in (api(url, service, "profile?select=id,slug&slug=in.(%s)" % ",".join(
                    '"%s"' % g for g in slugs)) if slugs else []) or []:
                slug_zu_uid[p["slug"]] = p["id"]
            for k in neu:
                for g in k.get("gespann") or []:
                    uid = slug_zu_uid.get(g)
                    if not uid or g == k.get("slug"):
                        continue
                    nachrichten.setdefault(uid, []).append((None, {
                        "titel": "%s zum Spiel %s" % (k.get("name", "?").split(",")[-1].strip(), uhr(k["beginn"]) + " Uhr" if k.get("beginn") else ""),
                        "text": (k.get("paarung", "") + ": " + (k.get("text") or ""))[:400],
                        "url": "./#spiel/" + urllib.parse.quote(k.get("kennung") or "", safe="")}))
                nachtragen.append(("spielkommentare?id=eq." + urllib.parse.quote(k["id"]), {"gemeldet": True}))
    except Exception as e:
        print("Push: Gespann-Notizen nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    dokumente = {}
    if not funktionen.get("aus:dokument_push") or an("dokument_push", False):
        try:
            seit_dok = (jetzt - timedelta(hours=24)).astimezone(timezone.utc).isoformat()
            dokumente = dokument_nachrichten(
                api(url, service, "spiel_dokumente?select=user_id,slug,name,kennung,paarung,gespann,art,angelegt&order=angelegt,id&angelegt=gte."
                    + urllib.parse.quote(seit_dok)) or [], profil_von, schon, an("dokument_push", False))
        except Exception as e:
            print("Push: Dokumente nicht verarbeitet: %s %s" % (type(e).__name__, getattr(e, "code", "")), file=sys.stderr)

    # "Bin unterwegs" / "Bin da" (v65): das Gespann bekommt Bescheid. Nur
    # Meldungen der letzten 90 Minuten - der Workflow laeuft nicht jede
    # Stunde, und "ist unterwegs" von heute Mittag hilft abends niemandem.
    if an("gespann"):
        try:
            frisch = (jetzt - timedelta(minutes=90)).astimezone(timezone.utc).isoformat()
            st_neu = api(url, service, "spiel_status?select=kennung,user_id,slug,name,status,gespann&gemeldet=eq.false&zeit=gte."
                         + urllib.parse.quote(frisch)) or []
            if st_neu:
                gslugs = sorted({g for z in st_neu for g in (z.get("gespann") or [])
                                 if isinstance(g, str) and re.fullmatch(r"[a-z0-9-]{1,80}", g)})
                zu_uid = {p["slug"]: p["id"] for p in (api(url, service, "profile?select=id,slug&slug=in.(%s)" % ",".join(
                    '"%s"' % g for g in gslugs)) if gslugs else []) or []}
                for z in st_neu:
                    wer = (z.get("name") or z.get("slug") or "?").split(",")[-1].strip()
                    titel = "%s ist unterwegs" % wer if z.get("status") == "unterwegs" else "%s ist an der Halle" % wer
                    for g in z.get("gespann") or []:
                        uid = zu_uid.get(g)
                        if not uid or uid == z.get("user_id"):
                            continue
                        nachrichten.setdefault(uid, []).append((None, {
                            "titel": titel, "text": "Gerade eben, für euer Spiel heute.",
                            "url": "./#spiel/" + urllib.parse.quote(z.get("kennung") or "", safe=""), "tag": "status"}))
                    nachtragen.append(("spiel_status?kennung=eq.%s&user_id=eq.%s" % (
                        urllib.parse.quote(z.get("kennung") or "", safe=""), urllib.parse.quote(z.get("user_id") or "")),
                        {"gemeldet": True}))
        except Exception as e:
            print("Push: Status nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Zusage an einer Mitfahrt (v61): wer anbietet, erfaehrt, wer
    # mitfaehrt - wer sucht, wer ihn mitnimmt. Gemerkt in push_gesendet
    # als "zusage:<id>"; eine eigene Spalte braeuchte einen weiteren
    # Schema-Abschnitt. Zwei Tage zurueck reichen: so lange haelt auch der
    # Merker, und der Workflow laeuft stuendlich.
    if an("mitfahren"):
        try:
            seit_z = (jetzt - timedelta(days=2)).astimezone(timezone.utc).isoformat()
            zusagen = api(url, service, "mitfahrt_zusagen?select=id,mitfahrt,user_id,name&angelegt=gte."
                          + urllib.parse.quote(seit_z)) or []
            ids = sorted({z["mitfahrt"] for z in zusagen if re.fullmatch(r"[0-9a-f-]{36}", str(z.get("mitfahrt") or ""))})
            eintraege = {m["id"]: m for m in (api(url, service, "mitfahrten?select=id,user_id,kennung,beginn,art&id=in.(%s)"
                                                  % ",".join(ids)) if ids else []) or []}
            paarung_von = {(s.get("id") or ""): s.get("paarung", "") for s in daten.get("spiele", [])}
            for z in zusagen:
                m = eintraege.get(z["mitfahrt"])
                if not m or m["user_id"] == z["user_id"]:
                    continue
                schluessel = "zusage:" + z["id"]
                if schluessel in schon.get(m["user_id"], set()):
                    continue
                wer = (z.get("name") or "Ein Kollege").split(",")[-1].strip() or "Ein Kollege"
                try:
                    tag = datetime.fromisoformat(m["beginn"]).astimezone(BERLIN).strftime("%d.%m.")
                except (KeyError, ValueError, TypeError):
                    tag = ""
                nachrichten.setdefault(m["user_id"], []).append((schluessel, {
                    "titel": ("%s nimmt dich mit" if m.get("art") == "suche" else "%s fährt mit dir") % wer,
                    "text": ("Zum Spiel am %s %s" % (tag, paarung_von.get(m.get("kennung"), ""))).strip(),
                    "url": "./#spiel/" + urllib.parse.quote(m.get("kennung") or "", safe=""),
                    "tag": "mitfahrt"}))
        except Exception as e:
            print("Push: Zusagen zu Mitfahrten nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Test-Push an ein einzelnes Geraet
    try:
        tests = api(url, service, "push_test?select=id,user_id,abo_id") or []
        for t in tests:
            abo = api(url, service, "push_abos?select=id,user_id,endpoint,p256dh,auth&id=eq." + urllib.parse.quote(t["abo_id"]))
            if abo and push_adresse_ok(abo[0]["endpoint"]):
                a = abo[0]
                try:
                    webpush(subscription_info={"endpoint": a["endpoint"], "keys": {"p256dh": a["p256dh"], "auth": a["auth"]}},
                            data=json.dumps({"titel": "Einteilungen: Test vom Server", "text": "Dieses Gerät bekommt Push-Nachrichten. Alles gut.", "url": "./#mitglieder/konto"}, ensure_ascii=False),
                            vapid_private_key=vapid, vapid_claims={"sub": kontakt}, ttl=600,
                            timeout=15)
                except Exception as e:
                    print("Push-Test fehlgeschlagen: %s" % push_grund(e), file=sys.stderr)
            api(url, service, "push_test?id=eq." + urllib.parse.quote(t["id"]), "DELETE")
    except Exception as e:
        print("Push: Tests nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Version 1.20 (v90): der Betreiber erinnert alle Geraete mit alter
    # Version. Ohne Tabelle push_neuladen faellt das hier still weg.
    try:
        auftraege = api(url, service, "push_neuladen?select=id,mindest") or []
        if auftraege:
            mindest = max((a["mindest"] for a in auftraege), key=version_zahl)
            alte = alle(url, service, "push_abos?select=id,user_id,endpoint,p256dh,auth,app_version", "id")
            n = 0
            for a in alte:
                if not veraltet(a.get("app_version"), mindest) or not push_adresse_ok(a["endpoint"]):
                    continue
                try:
                    webpush(subscription_info={"endpoint": a["endpoint"], "keys": {"p256dh": a["p256dh"], "auth": a["auth"]}},
                            data=json.dumps(neuladen_nachricht(mindest), ensure_ascii=False),
                            vapid_private_key=vapid, vapid_claims={"sub": kontakt}, ttl=86400, timeout=15)
                    n += 1
                except Exception as e:
                    print("Erinnerung an alte Version fehlgeschlagen: %s" % push_grund(e), file=sys.stderr)
            for a in auftraege:
                api(url, service, "push_neuladen?id=eq." + urllib.parse.quote(a["id"]), "DELETE")
            print("Push: %d Geraete an Version %s erinnert" % (n, mindest))
    except Exception as e:
        print("Push: Erinnerung an alte Versionen nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Abends nach dem Spiel: "Spiel abrechnen?" - wenn noch keine Zeile da ist
    if an("abrechnung") and jetzt.hour >= 17:
        try:
            heute_kennungen = {}
            for uid, profil in profil_von.items():
                slug = profil.get("slug")
                if not slug or slug not in personen or ((profil.get("einstellungen") or {}).get("pushabrechnung")) == "0":
                    continue
                for s in personen[slug].get("spiele", []):
                    try:
                        beginn = datetime.fromisoformat(s["beginn"]).astimezone(BERLIN)
                    except (KeyError, ValueError):
                        continue
                    ende = beginn + timedelta(minutes=int(daten.get("spieldauer_minuten") or 150) + 30)
                    if beginn.date() != jetzt.date() or ende > jetzt:
                        continue
                    k = "abrechnen|" + (s.get("id") or (s["beginn"] + "|" + s.get("paarung", "")))
                    if k in schon.get(uid, set()):
                        continue
                    heute_kennungen.setdefault(uid, []).append((k, s))
            if heute_kennungen:
                kennungen = sorted({k[10:] for liste in heute_kennungen.values() for k, _ in liste})
                vorhanden = api(url, service, "einsaetze?select=user_id,kennung&kennung=in.(%s)&user_id=in.(%s)" % (
                    ",".join('"%s"' % urllib.parse.quote(k, safe="") for k in kennungen), ",".join(heute_kennungen.keys()))) or []
                schon_da = {(e["user_id"], e["kennung"]) for e in vorhanden}
                for uid, liste in heute_kennungen.items():
                    for k, s in liste:
                        if (uid, k[10:]) in schon_da:
                            continue
                        nachrichten.setdefault(uid, []).append((k, {
                            "titel": "Spiel abrechnen? %s" % s.get("paarung", ""),
                            "text": "km und Vergütung sind vorbelegt. Es fehlen nur noch Auslagen oder Beleg ergänzen.",
                            "url": "./#abrechnen/" + urllib.parse.quote(k[10:], safe=""), "tag": "abrechnen"}))
        except Exception as e:
            print("Push: Schnellabrechnung nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Offene Rechnungen: nach 30 Tagen ohne Eingang eine Erinnerung, danach
    # alle 30 Tage wieder. Tagsueber, und nur wer Abrechnungs-Push will.
    # Die Schluessel kommen ohne die Zwei-Tage-Grenze von "schon" - sonst
    # kaeme dieselbe Erinnerung jeden dritten Tag.
    if an("abrechnung") and 9 <= jetzt.hour < 20:
        try:
            grenze = (jetzt - timedelta(days=30)).date().isoformat()
            offen = api(url, service, "rechnungen?select=id,user_id,nummer,verein,betrag,datum,kennungen,gezahlt_am,felder"
                        "&gezahlt_am=is.null&datum=lte." + grenze) or []
            offen = [r for r in offen if r.get("user_id") in profil_von and
                     ((profil_von[r["user_id"]].get("einstellungen") or {}).get("pushabrechnung")) != "0"]
            if offen:
                uids = sorted({r["user_id"] for r in offen})
                abgehakt = api(url, service, "einsaetze?select=user_id,kennung&bezahlt=not.is.null&user_id=in.(%s)" % ",".join(uids)) or []
                bezahlt = {(e["user_id"], e["kennung"]) for e in abgehakt}
                frueher = api(url, service, "push_gesendet?select=user_id,schluessel&schluessel=like.rechnung*&user_id=in.(%s)" % ",".join(uids)) or []
                schon_r = {}
                for g in frueher:
                    schon_r.setdefault(g["user_id"], set()).add(g["schluessel"])
                auto = {u for u in uids
                        if (profil_von[u].get("einstellungen") or {}).get("rechnung_auto") is not False}
                for uid, liste in rechnung_erinnerungen(offen, bezahlt, jetzt, schon_r, auto=auto).items():
                    nachrichten.setdefault(uid, []).extend(liste)
        except Exception as e:
            print("Push: Rechnungserinnerung nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Mitfahrt gesucht/geboten: Kollegen im selben Spiel oder am selben Tag in
    # derselben Halle, die laut geteiltem Wohnort auf dem Weg liegen
    if an("gespann"):
        try:
            neue = api(url, service, "mitfahrten?select=id,user_id,slug,name,kennung,beginn,text,art&gemeldet=eq.false") or []
            if neue:
                wohnorte = {w["slug"]: w for w in (api(url, service, "wohnorte?select=slug,lat,lon,ort") or [])}
                heimat = {p["id"]: (p.get("heimat_lat"), p.get("heimat_lon")) for p in (api(url, service, "profile?select=id,heimat_lat,heimat_lon&heimat_lat=not.is.null") or [])}
                slug_uid = {p.get("slug"): uid for uid, p in profil_von.items() if p.get("slug")}
                spiele_alle = daten.get("spiele", [])
                hallen = daten.get("hallen", {})
                def km(a, b):
                    import math
                    p1, p2 = math.radians(a[0]), math.radians(b[0])
                    dp, dl = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
                    x = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
                    return 2 * 6371 * math.asin(math.sqrt(x))
                for m in neue:
                    spiel = next((s for s in spiele_alle if (s.get("id") or (s["beginn"] + "|" + s.get("paarung", ""))) == m["kennung"]), None)
                    nachtragen.append(("mitfahrten?id=eq." + urllib.parse.quote(m["id"]), {"gemeldet": True}))
                    if not spiel:
                        continue
                    try:
                        tag = datetime.fromisoformat(spiel["beginn"]).astimezone(BERLIN).date()
                    except ValueError:
                        continue
                    halle = hallen.get(spiel.get("halle") or "")
                    kandidaten = {}
                    for s in spiele_alle:
                        try:
                            if datetime.fromisoformat(s["beginn"]).astimezone(BERLIN).date() != tag or s.get("halle") != spiel.get("halle"):
                                continue
                        except ValueError:
                            continue
                        for b in s.get("besetzung", []):
                            if b.get("slug") and b["slug"] != m["slug"]:
                                kandidaten[b["slug"]] = (s is spiel)
                    poster = wohnorte.get(m["slug"]) or (heimat.get(m["user_id"]) and {"lat": heimat[m["user_id"]][0], "lon": heimat[m["user_id"]][1]})
                    for slug, im_gespann in kandidaten.items():
                        uid = slug_uid.get(slug)
                        if not uid:
                            continue
                        w = wohnorte.get(slug) or (heimat.get(uid) and {"lat": heimat[uid][0], "lon": heimat[uid][1]})
                        auf_dem_weg = None
                        if poster and w and halle:
                            a, b_, h_ = (poster["lat"], poster["lon"]), (w["lat"], w["lon"]), (halle[0], halle[1])
                            direkt_p, direkt_k = km(a, h_), km(b_, h_)
                            umweg_p = (km(a, b_) + km(b_, h_) - direkt_p) * 1.3
                            umweg_k = (km(b_, a) + km(a, h_) - direkt_k) * 1.3
                            if umweg_p <= max(8, direkt_p * 1.3 * 0.3) or umweg_k <= max(8, direkt_k * 1.3 * 0.3):
                                auf_dem_weg = round(min(umweg_p, umweg_k))
                        if auf_dem_weg is None and not im_gespann:
                            continue
                        wann = datetime.fromisoformat(spiel["beginn"]).astimezone(BERLIN)
                        vorname = (m.get("name") or "").split(",")[-1].strip() or "Ein Kollege"
                        nachrichten.setdefault(uid, []).append((None, {
                            "titel": "%s %s Mitfahrt · %s" % (vorname, "sucht" if m.get("art") == "suche" else "bietet", spiel.get("halle") or "Halle"),
                            "text": "%s %s Uhr, %s%s%s" % (WOCHENTAGE[wann.weekday()], wann.strftime("%H:%M"), spiel.get("paarung", ""),
                                                        (" – " + m["text"]) if m.get("text") else "",
                                                        (" · liegt auf deinem Weg (Umweg ca. %d km)" % auf_dem_weg) if auf_dem_weg is not None else " · im Gespann"),
                            "url": "./#mitfahren", "tag": "mitfahrt"}))
        except Exception as e:
            print("Push: Mitfahrten nicht verarbeitet: %s" % str(e)[:120], file=sys.stderr)

    # Tauschboerse: Gesuch von selbst erledigt, wenn esrw.de jemand anderen
    # im Spiel fuehrt; Helfer bekommen Bescheid
    try:
        if an("tausch", False):
            gesuche_pflegen(url, service, daten, jetzt, nachrichten, nachtragen)
    except Exception as e:
        print("Push: Tauschboerse nicht gepflegt: %s" % str(e)[:120], file=sys.stderr)

    def haken_setzen():
        for pfad, nutzlast in nachtragen:
            try:
                api(url, service, pfad, "PATCH", nutzlast)
            except Exception as e:
                buch_fehler.append("Haken %s: %s" % (pfad[:48], str(e)[:60]))
                print("Push: Haken nicht gesetzt (%s): %s" % (pfad.split("?")[0], str(e)[:90]),
                      file=sys.stderr)
        del nachtragen[:]

    # Fassung 347: Arten, die jemand nur an bestimmten Tagen will. Was
    # heute nicht darf, wird nicht gemerkt und kommt - solange es noch
    # ansteht - am naechsten erlaubten Tag.
    for uid in list(nachrichten):
        einst = (profil_von.get(uid) or {}).get("einstellungen") or {}
        nachrichten[uid] = [(k, n) for k, n in nachrichten[uid] if am_tag_erlaubt(n, einst, jetzt)]
        if not nachrichten[uid]:
            del nachrichten[uid]

    if not nachrichten and not dokumente:
        # Auch ohne Empfaenger die Haken setzen - sonst meldet sich dieselbe
        # Notiz jede Stunde neu.
        haken_setzen()
        print("Push: nichts zu melden.")
        return 0

    gesendet_n, tot, fehler_n, neu_gemerkt = 0, 0, 0, []
    versand = {uid: buendeln(liste) for uid, liste in nachrichten.items()}
    for uid, liste in dokumente.items():
        versand.setdefault(uid, []).extend(liste)
    erreicht = set()
    for abo in abos:
        for schluessel_liste, nutzlast in versand.get(abo["user_id"], []):
            schluessel = next((k for k in schluessel_liste if k), None)
            try:
                webpush(
                    subscription_info={"endpoint": abo["endpoint"],
                                       "keys": {"p256dh": abo["p256dh"], "auth": abo["auth"]}},
                    data=json.dumps(nutzlast, ensure_ascii=False), vapid_private_key=vapid,
                    vapid_claims={"sub": kontakt}, # Ein Dokument ist auch morgen noch da
                    ttl=3600 if schluessel and not schluessel.startswith("dokument|") else 86400,
                    # Ohne Zeitgrenze haengt ein stummer Push-Dienst den
                    # ganzen Lauf, und die naechsten Stunden stauen sich.
                    timeout=15)
                gesendet_n += 1
                erreicht.add(abo["user_id"])
                for k in schluessel_liste:
                    if k:
                        neu_gemerkt.append({"user_id": abo["user_id"], "schluessel": k})
            except WebPushException as e:
                status = getattr(e.response, "status_code", None)
                if status in (404, 410):
                    # Abo ist tot (App deinstalliert, Berechtigung entzogen) - aufraeumen
                    try:
                        api(url, service, "push_abos?id=eq." + urllib.parse.quote(abo["id"]), "DELETE")
                    except Exception:
                        pass
                    tot += 1
                    break
                fehler_n += 1
                print("Push fehlgeschlagen: %s" % push_grund(e), file=sys.stderr)
            except Exception as e:
                # Netzfehler o.ae. - ein einzelnes Abo darf den Lauf nicht abbrechen
                fehler_n += 1
                print("Push nicht moeglich: %s" % push_grund(e), file=sys.stderr)

    # Nur haken, wenn auch etwas rausging. Ging alles schief (VAPID, Netz,
    # ein Dienst lehnt ab), bleiben die Zeilen offen und der naechste Lauf
    # versucht es wieder - sonst waere die Nachricht endgueltig weg, obwohl
    # sie nie jemand gesehen hat. Ohne jeden Fehler haken wir auch, wenn
    # nichts gesendet wurde: dann hat der Empfaenger einfach kein Geraet.
    if gesendet_n or not fehler_n:
        haken_setzen()
    else:
        print("Push: %d Fehler und nichts gesendet - die Haken bleiben offen, "
              "der naechste Lauf versucht es erneut." % fehler_n, file=sys.stderr)

    # Nur vermerken, wenn wirklich etwas rausging - sonst gilt eine
    # Ankuendigung als verschickt, die kein Geraet erreicht hat.
    if ank and gesendet_n:
        try:
            api(url, service, "ankuendigungen?id=in.(%s)" % ",".join(a["id"] for a in ank), "PATCH",
                {"push_gesendet": jetzt.astimezone(timezone.utc).isoformat()})
        except Exception as e:
            buch_fehler.append("Ankuendigung nicht markiert: %s" % str(e)[:60])
            print("Push: Ankuendigung nicht als gesendet markiert: %s" % str(e)[:120], file=sys.stderr)

    # Erinnerungen als verschickt merken; alte Eintraege wegraeumen
    if neu_gemerkt:
        # gleiche (user, schluessel) nur einmal, auch bei mehreren Geraeten
        einmal = {(m["user_id"], m["schluessel"]): m for m in neu_gemerkt}
        try:
            api(url, service, "push_gesendet?on_conflict=user_id,schluessel", "POST",
                list(einmal.values()), prefer="resolution=ignore-duplicates,return=minimal")
        except Exception as e:
            buch_fehler.append("Historie nicht gespeichert: %s" % str(e)[:60])
            print("Push: Historie nicht gespeichert: %s" % str(e)[:120], file=sys.stderr)
    try:
        alt = (jetzt - timedelta(days=7)).astimezone(timezone.utc).isoformat()
        # Monats-Schluessel bleiben laenger, damit die Erinnerung nur einmal kommt
        api(url, service, "push_gesendet?gesendet=lt." + urllib.parse.quote(alt) + "&schluessel=not.like.steuer*", "DELETE")
    except Exception:
        pass
    # Fassung 346 (v77): jede Nachricht einzeln in den Verlauf - auch die
    # gebuendelten. Nur fuer wen mindestens ein Geraet sie bekommen hat.
    zeilen = [{"user_id": uid, "titel": (n.get("titel") or "Mitteilung")[:200], "text": (n.get("text") or "")[:900],
               "url": n.get("url"), "tag": n.get("tag")}
              for uid in sorted(erreicht) for _, n in nachrichten.get(uid, [])]
    if zeilen:
        try:
            api(url, service, "push_verlauf", "POST", zeilen, prefer="return=minimal")
            weg14 = (jetzt - timedelta(days=14)).astimezone(timezone.utc).isoformat()
            api(url, service, "push_verlauf?gesendet=lt." + urllib.parse.quote(weg14), "DELETE")
        except Exception as e:
            print("Push: Verlauf nicht gespeichert (v77?): %s" % str(e)[:120], file=sys.stderr)

    # Eine Zeile je Lauf, damit der Betreiber in der App sieht, ob etwas
    # ankommt. Nur Zahlen, keine Namen. Aeltere Zeilen raeumt der Lauf weg.
    try:
        api(url, service, "push_lauf", "POST",
            {"geraete": len(abos), "gesendet": gesendet_n, "tot": tot, "fehler": fehler_n,
             "hinweis": None if gesendet_n or not nachrichten else "nichts zu senden"},
            prefer="return=minimal")
        weg = (jetzt - timedelta(days=30)).astimezone(timezone.utc).isoformat()
        api(url, service, "push_lauf?zeitpunkt=lt." + urllib.parse.quote(weg), "DELETE")
    except Exception as e:
        print("Push: Lauf nicht protokolliert: %s" % str(e)[:120], file=sys.stderr)
    # "Gesehen"-Vermerke (v82): das Protokoll reicht 14 Tage zurueck,
    # danach fragt niemand mehr danach. Vor v82 gibt es die Tabelle nicht.
    try:
        weg = (jetzt - timedelta(days=30)).astimezone(timezone.utc).isoformat()
        api(url, service, "spiel_gesehen?gesehen_am=lt." + urllib.parse.quote(weg), "DELETE")
    except Exception:
        pass
    print("Push: %d gesendet, %d tote Abos entfernt, %d Fehler." % (gesendet_n, tot, fehler_n))
    # Scheitert die Buchfuehrung, kommt beim naechsten Lauf alles noch
    # einmal: push_gesendet kennt die Erinnerung nicht, der Haken fehlt.
    # Der Rueckgabewert ist das einzige Signal, das der Workflow noch
    # auswerten kann - der Schritt traegt continue-on-error.
    if buch_fehler:
        print("Push: Buchfuehrung unvollstaendig, naechster Lauf wiederholt "
              "moeglicherweise:\n- " + "\n- ".join(buch_fehler), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
