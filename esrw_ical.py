#!/usr/bin/env python3
"""
Baut aus den Einteilungen auf esrw.de fuer *jeden* dort genannten
Schiedsrichter einen eigenen iCalendar-Feed, den man auf dem Handy
abonnieren kann - mit Hallenadresse, Koordinaten und Treffpunkt vor
Spielbeginn.

Erzeugt wird ein rein statischer Ordner (docs/), der z.B. ueber GitHub Pages
ausgeliefert werden kann. Kein Server, keine Datenbank, keine Anmeldung.

Nebenbei waechst in historie.json ein dauerhaftes Archiv aller je gesehenen
Spiele - esrw.de selbst zeigt nur wenige Tage rueckwaerts.

Nur Standardbibliothek, keine Installation noetig.

    python esrw_ical.py            # alles bauen
    python esrw_ical.py --wer      # gefundene Personen auflisten
    python esrw_ical.py --dry      # nur anzeigen, nichts schreiben
"""

import argparse
import hashlib
import tresor
import html
import json
import os
import difflib
import re
import sys
import time
import urllib.error
import urllib.request
try:
    from zoneinfo import ZoneInfo
    BERLIN = ZoneInfo("Europe/Berlin")
except Exception:  # pragma: no cover
    # Ohne Zeitzone rechnet _zeit() in UTC weiter: Spiele aus
    # spiele_manuell stehen dann mit falscher Stunde in daten.json.
    # Die Spiele von esrw.de behalten ihren Versatz, sind also heil.
    BERLIN = None
    sys.stderr.write("Warnung: zoneinfo fehlt (unter Windows 'pip install tzdata'). "
                     "Von Hand eingetragene Spiele bekommen UTC-Zeiten.\n")
from collections import Counter
from datetime import date, datetime, timedelta, timezone

BASIS = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (kompatibel; esrw-ical/2.1; privater Kalender-Export)"

ROLLEN = {"SR": "Schiedsrichter", "HSR": "Hauptschiedsrichter", "LSR": "Linienrichter"}
# Ab so vielen Offiziellen gibt es die Aufteilung in Haupt- und Linienrichter;
# darunter sind alle gleichberechtigte Schiedsrichter.
DREIER_SYSTEM_AB = 3
# Schreibweisen, die zur selben Person gehoeren (aus config.json, siehe
# aliase_laden). Schluessel und Werte sind normalisierte Namensmengen.
ALIASE = {}
# Mannschafts-Zusaetze, die nicht zum Vereinsnamen gehoeren
SUFFIXE = re.compile(r"^(1b|1c|1d|2|3|ii|iii|u\d+|damen|frauen)$", re.I)
# So lange bleibt eine Aenderung im Termin sichtbar markiert
MARKIERUNG_TAGE = 7


# ---------------------------------------------------------------- Hilfsmittel

# Daten mit Namen und Einteilungen liegen verschluesselt; ohne Schluessel
# (Umgebungsvariable DATEN_SCHLUESSEL) laeuft alles wie frueher im Klartext.
SCHLUESSEL = tresor.schluessel()
# Zweiter Schluessel fuer das Archiv aller Kollegen (Fassung 322). Ist er
# gesetzt, liegen archiv.json und docs/archiv/*.json damit verschluesselt;
# die App bekommt ihn nur mit dem Recht "Alle Spiele sehen", alle anderen
# lesen ihre eigenen Spiele aus der Datenbank. Fehlt er, bleibt alles beim
# DATEN_SCHLUESSEL - wie bisher.
ARCHIV_SCHLUESSEL = tresor.schluessel("ARCHIV_SCHLUESSEL")


def _archiv_pfad(voll):
    p = os.path.abspath(voll)
    ordner = os.path.abspath(os.path.join(BASIS, "docs", "archiv"))
    return p == os.path.abspath(os.path.join(BASIS, "docs", "archiv.json")) or p.startswith(ordner + os.sep)


def schluessel_fuer(voll):
    return ARCHIV_SCHLUESSEL if (ARCHIV_SCHLUESSEL and _archiv_pfad(voll)) else SCHLUESSEL


def geheim_lesen(voll, standard=None):
    """Wie tresor.json_lesen, mit dem richtigen Schluessel. Eine Archivdatei,
    die noch mit dem alten Schluessel liegt, wird damit gelesen - beim
    naechsten Schreiben (oder in archiv_umschluesseln) zieht sie um."""
    k = schluessel_fuer(voll)
    try:
        return tresor.json_lesen(voll, k, standard)
    except Exception:
        if k is SCHLUESSEL:
            raise
        return tresor.json_lesen(voll, SCHLUESSEL, standard)


def archiv_umschluesseln():
    """Saisondateien, die noch mit DATEN_SCHLUESSEL liegen, auf den
    Archivschluessel umstellen. Sie werden sonst nie wieder geschrieben und
    blieben fuer jeden Freigeschalteten lesbar. Der Klartext bleibt Byte
    fuer Byte derselbe - es wechselt nur das Schloss."""
    if not ARCHIV_SCHLUESSEL or not SCHLUESSEL:
        return 0
    ordner = os.path.join(BASIS, "docs", "archiv")
    if not os.path.isdir(ordner):
        return 0
    n = 0
    for name in sorted(os.listdir(ordner)):
        if not name.endswith(".json.bin"):
            continue
        pfad = os.path.join(ordner, name)
        with open(pfad, "rb") as f:
            roh = f.read()
        try:
            tresor.entschluesseln(roh, ARCHIV_SCHLUESSEL)
            continue                                  # schon umgezogen
        except Exception:
            pass
        klar = tresor.entschluesseln(roh, SCHLUESSEL)   # scheitert laut, wenn beides nicht passt
        with open(pfad, "wb") as f:
            f.write(tresor.verschluesseln(klar, ARCHIV_SCHLUESSEL))
        n += 1
    return n
# Diese Dateien sind persoenlich - sie gehen in den Tresor.
GEHEIM = {"state.json", "historie.json", "aenderungen.json",
          os.path.join("docs", "protokoll.json"), os.path.join("docs", "daten.json"),
          os.path.join("docs", "archiv.json")}


def _geheim(pfad):
    p = pfad.replace("/", os.sep)
    return p in GEHEIM or (p.startswith(os.path.join("docs", "archiv") + os.sep) and p.endswith(".json")
                           and not p.endswith("index.json"))


def lade(pfad, standard=None):
    voll = os.path.join(BASIS, pfad)
    if _geheim(pfad):
        wert = geheim_lesen(voll, None)
        if wert is not None:
            return wert
        if standard is not None:
            return standard
        raise FileNotFoundError(pfad)
    if standard is not None and not os.path.exists(voll):
        return standard
    with open(voll, encoding="utf-8") as f:
        return json.load(f)


def schreibe(pfad, inhalt, **json_args):
    voll = os.path.join(BASIS, pfad)
    if not json_args:
        json_args = {"indent": 1, "sort_keys": True}
    if _geheim(pfad):
        tresor.json_schreiben(voll, inhalt, schluessel_fuer(voll), **json_args)
        return
    with open(voll, "w", encoding="utf-8") as f:
        json.dump(inhalt, f, ensure_ascii=False, **json_args)


def hole(url, versuche=5):
    """Laedt eine Seite. Bei Netzproblemen wird wiederholt - ein einzelner
    Aussetzer soll nicht dazu fuehren, dass alle Feeds leer werden. Fuenf
    Versuche ueber gut eine Minute: esrw.de ist nachts manchmal kurz weg,
    mit dreien in neun Sekunden brach dann der ganze Lauf ab (bis 1.98)."""
    letzter = None
    for versuch in range(versuche):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except (urllib.error.URLError, OSError) as e:
            letzter = e
            if versuch < versuche - 1:
                time.sleep((3, 8, 20, 40)[min(versuch, 3)])
    raise SystemExit("FEHLER: %s nicht erreichbar (%s)" % (url, letzter))


def nkey(text):
    """Normalisiert Namen/Orte fuer den Vergleich: klein, ohne Umlaute und
    Satzzeichen. 'Kölner Junghaie' und 'koelner  junghaie!' werden gleich."""
    t = html.unescape(text or "").lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss"),
                 ("é", "e"), ("è", "e"), ("á", "a"), ("à", "a"), ("ç", "c")):
        t = t.replace(a, b)
    t = re.sub(r"[^a-z0-9 ]+", " ", t)
    return " ".join(t.split())


def _roh_schluessel(name):
    return frozenset(nkey(re.sub(r"\([^)]*\)", " ", name)).split())


def personen_schluessel(name):
    """Personen-Vergleich ueber die Wortmenge, damit 'Kellerbrook, Alexander',
    'Kellerbrook Alexander' und 'Alexander Kellerbrook' dieselbe Person sind.
    Zusaetze in Klammern wie '(N)' fallen weg. Schreibweisen, die laut
    config.json zusammengehoeren ('Filip' / 'Filipp'), werden auf eine
    gemeinsame Kennung abgebildet."""
    k = _roh_schluessel(name)
    return ALIASE.get(k, k)


def aliase_laden(cfg):
    """Liest 'gleiche_personen' aus der Konfiguration: Listen von
    Schreibweisen, die derselbe Mensch sind. Die erste Schreibweise jeder
    Gruppe gilt als die richtige."""
    ALIASE.clear()
    for gruppe in cfg.get("gleiche_personen", []):
        if not gruppe:
            continue
        ziel = _roh_schluessel(gruppe[0])
        for name in gruppe:
            ALIASE[_roh_schluessel(name)] = ziel
    return {gruppe[0] for gruppe in cfg.get("gleiche_personen", []) if gruppe}


def rollen_fuer(besetzung):
    """Ordnet jedem Namen eines Spiels seine Rolle zu.

    esrw.de fuehrt zwei Spalten, 'HSR' und '(L)SR'. Im Zwei-Mann-System
    stehen beide in der zweiten Spalte und sind gleichberechtigte
    Schiedsrichter. Erst ab drei Offiziellen gibt es einen
    Hauptschiedsrichter und Linienrichter."""
    hsr = besetzung.get("HSR", [])
    lsr = besetzung.get("(L)SR", [])
    if len(hsr) + len(lsr) < DREIER_SYSTEM_AB:
        return [(n, "SR") for n in hsr + lsr]
    return [(n, "HSR") for n in hsr] + [(n, "LSR") for n in lsr]


def text_aus(fragment):
    """HTML-Schnipsel zu sauberem Text."""
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def verein_sauber(name):
    """esrw.de laesst hin und wieder einen Trennstrich stehen
    ("Herner EV 1b -"). In Suche, Filtern und Statistik stuende derselbe
    Verein dann zweimal."""
    return re.sub(r"^[\s\-\u2013\u2014/]+|[\s\-\u2013\u2014/]+$", "", name or "")


def slug_aus(name):
    return nkey(re.sub(r"\([^)]*\)", " ", name)).replace(" ", "-") or "unbekannt"


def spiel_id(beginn_iso, begegnung):
    return hashlib.sha1(("%s|%s" % (beginn_iso, begegnung)).encode("utf-8")).hexdigest()


WOCHENTAGE = ("Mo", "Di", "Mi", "Do", "Fr", "Sa", "So")


def kurz_datum(zeitpunkt):
    """'Mi 16.09. 19:30' - strftime wuerde je nach Locale 'Wed' liefern."""
    return "%s %s" % (WOCHENTAGE[zeitpunkt.weekday()],
                      zeitpunkt.strftime("%d.%m. %H:%M"))


def saison_von(zeitpunkt):
    """Eishockey-Saison laeuft ueber den Jahreswechsel."""
    j = zeitpunkt.year
    return "%d/%s" % (j, str(j + 1)[2:]) if zeitpunkt.month >= 7 \
        else "%d/%s" % (j - 1, str(j)[2:])


def saison_davor(saison):
    """'2026/27' -> '2025/26'."""
    j = int(saison[:4]) - 1
    return "%d/%s" % (j, str(j + 1)[2:])


def saison_grenzen(saison):
    """'2026/27' -> ('2026-07-01', '2027-06-30') fuer die Tabelle saisons."""
    j = int(saison[:4])
    return "%d-07-01" % j, "%d-06-30" % (j + 1)


# ------------------------------------------------------------------- Parsing

def parse_seite(roh):
    """Liest die Tabellenzeilen der Contao-Einteilungsseite."""
    spiele = []
    zeilen = re.findall(r'<tr class="einteilung_spiel.*?</tr>', roh, re.S)
    for zeile in zeilen:
        zeit = re.search(r'<time datetime="([^"]+)"', zeile)
        begegnung = re.search(r'data-title="Begegnung">(.*?)</td>', zeile, re.S)
        if not zeit or not begegnung:
            continue
        try:
            start = datetime.fromisoformat(zeit.group(1))
        except ValueError:
            continue
        if start.tzinfo is None:
            continue

        besetzung = {}
        for spalte, schluessel in ((r"HSR", "HSR"), (r"\(L\)SR", "(L)SR")):
            m = re.search(r'data-title="%s">(.*?)</td>' % spalte, zeile, re.S)
            roh_namen = text_aus(m.group(1)) if m else ""
            besetzung[schluessel] = [n.strip() for n in roh_namen.split("/") if n.strip()]

        spiele.append({
            "start": start,
            "begegnung": text_aus(begegnung.group(1)),
            "besetzung": besetzung,
        })

    # "Keine Spiele" faellt auf, "ein Teil der Spiele" nicht: wird eine
    # Spalte umbenannt, fallen die Zeilen hier still durch das continue und
    # der Lauf veroeffentlicht den Rest als die ganze Wahrheit.
    if zeilen and len(spiele) < len(zeilen) * 0.8:
        sys.exit("FEHLER: von %d Zeilen kamen nur %d Spiele durch - hat sich der "
                 "Seitenaufbau geaendert?" % (len(zeilen), len(spiele)))
    return spiele


# ------------------------------------------------------------- Hallen-Findung

def _ohne_suffixe(worte):
    while worte and SUFFIXE.match(worte[-1]):
        worte = worte[:-1]
    return worte


def _rest_nach_verein(gast, vereine):
    """Schneidet vom Gastnamen den bekannten Verein ab. Was uebrig bleibt, ist
    in dieser Tabelle regelmaessig ein Spielort-Hinweis:
    'Eisadler Dortmund Herford' -> 'Herford'."""
    worte = gast.split()
    laenge = 0
    for verein in vereine:
        vw = verein.split()
        if len(vw) <= len(worte) and nkey(" ".join(worte[:len(vw)])) == nkey(verein):
            laenge = max(laenge, len(vw))
    if laenge:
        rest = worte[laenge:]
        while rest and SUFFIXE.match(rest[0]):
            rest = rest[1:]
        return " ".join(rest)
    # Kein bekannter Verein - dann ist der ganze Ausdruck der Hinweis
    # ('Kölnarena 2', 'Brehmstraße'). Passt er auf keinen Ort, wird er ignoriert.
    return gast


def _ort_ausdruecklich(hinweis, orte, hallen):
    """Ort aus einem ausdruecklichen Hinweis ("in Duesseldorf-Benrath",
    "in Dusseldorf"): erst genau, dann jedes Teilstueck (laengstes zuerst),
    zuletzt mit Tippfehlern. Nur fuer ausdrueckliche Hinweise - beim
    Gastnamen waere "ESV Bergisch Gladbach" sonst ein Spielort."""
    namen = dict(orte)
    for slug, h in hallen.items():
        namen.setdefault(nkey(h.get("name", "")), slug)
    worte = nkey(hinweis).split()
    for n in range(len(worte), 0, -1):
        for i in range(len(worte) - n + 1):
            s = namen.get(" ".join(worte[i:i + n]))
            if s:
                return s
    for n in range(len(worte), 0, -1):
        for i in range(len(worte) - n + 1):
            stueck = " ".join(worte[i:i + n])
            if len(stueck) < 5:
                continue
            nah = difflib.get_close_matches(stueck, list(namen), n=1, cutoff=0.85)
            if nah:
                return namen[nah[0]]
    return None


def ort_hinweis_von(begegnung):
    """Fassung 345: das "in Soest" am Ende der Begegnung, sonst "".

    paarung_aus() laesst es weg - die App sah von "SpG Kristall Lippstadt /
    Soester EG - GSC Moers in Soest !!!" nur den Heimverein, ordnete das
    Spiel dem Eisschuppen Lippstadt zu, und die Pflegeseite meldete
    "alle Hallen erkannt", waehrend der Push (zu Recht) eine Halle
    vermisste. Steht der Ort mit in daten.json, ordnen App und Pflegeseite
    nach ihm zu, wie finde_halle()."""
    rest = begegnung.split(":", 1)[1] if ":" in begegnung else begegnung
    m = re.search(r"\bin\s+((?:(?!\s[-\u2013]\s).)+?)\s*!*\s*$", rest.strip())
    return m.group(1).strip() if m else ""


def finde_halle_quelle(begegnung, venues):
    """Ermittelt Halle und Adresse. Reihenfolge: ausdrueckliches 'in <Ort>',
    dann Ortshinweis hinter dem Gastnamen, sonst der Heimverein.

    Der letzte Wert sagt, woher sie kommt (2.04): "ort" steht so auf esrw.de,
    "verein" ist nur die Halle des Heimvereins - die kann im Einzelfall falsch
    sein, und die Spielseite sagt es dazu."""
    hallen = venues["hallen"]
    vereine = {nkey(k): v for k, v in venues["vereine"].items()}
    orte = {nkey(k): v for k, v in venues["orte"].items()}
    original_vereine = list(venues["vereine"].keys())

    rest = begegnung.split(":", 1)[1] if ":" in begegnung else begegnung
    rest = rest.strip()

    # "... in Essen !!!"
    ort_hinweis = ""
    # Bindestriche im Ort ("Duesseldorf-Benrath") gehoeren dazu, nur
    # " - " trennt Heim und Gast.
    m = re.search(r"\bin\s+((?:(?!\s[-\u2013]\s).)+?)\s*!*\s*$", rest)
    ausdruecklich = bool(m)
    if m:
        ort_hinweis = m.group(1).strip()
        rest = rest[:m.start()].strip()

    teile = rest.split(" - ", 1)
    # Turniere stehen als "EHC Troisdorf -" ohne Gast auf der Seite
    heim = teile[0].strip().rstrip("-").strip()
    gast = teile[1].strip() if len(teile) > 1 else ""

    if not ort_hinweis and gast:
        ort_hinweis = _rest_nach_verein(gast, original_vereine)

    # 1) Ortshinweis
    if ort_hinweis:
        schluessel = orte.get(nkey(ort_hinweis))
        if not schluessel and gast and "!" in gast and nkey(ort_hinweis) == nkey(gast):
            # Unbekannter Gastverein mit Ausrufezeichen (so markiert esrw.de
            # einen abweichenden Spielort): der Ort steht hinten dran
            # ('Chiefs Leuwen Düsseldorf !!!' -> 'Düsseldorf'). Ohne '!'
            # bleibt es beim Heimverein - 'ESV Bergisch Gladbach' spielt
            # auswaerts, nicht in Bergisch Gladbach.
            worte_h = ort_hinweis.replace("!", "").split()
            for n in range(len(worte_h) - 1, 0, -1):
                schluessel = orte.get(nkey(" ".join(worte_h[-n:])))
                if schluessel:
                    break
        if not schluessel and ausdruecklich:
            schluessel = _ort_ausdruecklich(ort_hinweis, orte, hallen)
        if schluessel and schluessel in hallen:
            return hallen[schluessel], heim, gast, True, "ort"
        if ausdruecklich:
            # Steht "in X" da, spielt man in X. Die Halle des Heimvereins
            # gilt nur, wenn X dort auch vorkommt - sonst lieber keine
            # Halle als die falsche (Kassel statt Duesseldorf).
            heim_halle = _heim_halle(heim, vereine, hallen)
            if heim_halle and all(w in nkey(heim_halle.get("name", "") + " " + heim_halle.get("adresse", ""))
                                  for w in nkey(ort_hinweis).split()):
                return heim_halle, heim, gast, True, "ort"
            return None, heim, gast, False, ""

    # 2) Heimverein, notfalls ohne Mannschafts-Zusatz, zuletzt mit Tippfehler
    spg = _spg_halle(heim, vereine, orte, hallen)
    if spg:
        return spg, heim, gast, True, "verein"
    nah = _heim_halle_nah(heim, vereine, hallen)
    if nah and not _heim_halle(heim, vereine, hallen):
        return nah, heim, gast, True, "verein"
    worte = heim.split()
    while worte:
        schluessel = vereine.get(nkey(" ".join(worte)))
        if schluessel and schluessel in hallen:
            return hallen[schluessel], heim, gast, True, "verein"
        neu = _ohne_suffixe(worte)
        worte = neu[:-1] if neu == worte else neu

    return None, heim, gast, False, ""


def finde_halle(begegnung, venues):
    """Wie finde_halle_quelle(), ohne die Herkunft."""
    return finde_halle_quelle(begegnung, venues)[:4]


def _kuerzel(text):
    return " ".join(re.findall(r"\b(E[A-Z]{0,3}|SC|SG|SPG|TUS|TSV)\b", (text or "").upper()))


def _heim_halle_nah(heim, vereine, hallen):
    """Offensichtlicher Tippfehler im Heimverein ("Krefelderr EV"): der
    naechste bekannte Verein, wenn er eindeutig ist und das Kuerzel (EV,
    EC, EHC ...) stimmt - "Krefelder EC" ist ein anderer Verein."""
    worte = _ohne_suffixe(heim.split())
    k = nkey(" ".join(worte))
    if len(k) < 6:
        return None
    nah = difflib.get_close_matches(k, list(vereine), n=2, cutoff=0.88)
    if not nah:
        return None
    if len(nah) > 1 and vereine[nah[0]] != vereine[nah[1]] and \
            difflib.SequenceMatcher(None, k, nah[0]).ratio() == difflib.SequenceMatcher(None, k, nah[1]).ratio():
        return None
    if _kuerzel(" ".join(worte)) and _kuerzel(nah[0]) and _kuerzel(" ".join(worte)) != _kuerzel(nah[0]):
        return None
    return hallen.get(vereine[nah[0]])


def _spg_halle(heim, vereine, orte, hallen):
    """Fassung 343: "SpG Kristall Lippstadt / Soester EG" blieb ohne Halle -
    das Wortkuerzen von hinten trifft weder "Kristall Lippstadt" (steht nur
    als Ort) noch "Soester EG" (steht hinter dem "/"). Gastgeber ist der
    erste Verein: zuerst er als Verein, dann sein Ort (letztes Wort), erst
    danach die anderen der Spielgemeinschaft. Nur mit "SpG" davor - "NEV/BW"
    ist eine Auswahl ohne eigene Halle."""
    spg = re.match(r"(SpG|Spielgemeinschaft)\.?\s+", heim, re.I)
    if not spg:
        return None
    teile = [t.strip() for t in re.split(r"\s*/\s*", heim[spg.end():]) if t.strip()]
    for t in teile:
        halle = _heim_halle(t, vereine, hallen)
        if halle:
            return halle
        worte = _ohne_suffixe(t.split())
        if len(worte) > 1:
            schluessel = orte.get(nkey(worte[-1]))
            if schluessel and schluessel in hallen:
                return hallen[schluessel]
    return None


def _heim_halle(heim, vereine, hallen):
    worte = heim.split()
    while worte:
        schluessel = vereine.get(nkey(" ".join(worte)))
        if schluessel and schluessel in hallen:
            return hallen[schluessel]
        neu = _ohne_suffixe(worte)
        worte = neu[:-1] if neu == worte else neu
    return None


# ----------------------------------------------------------------- iCalendar

def escape(text):
    return (str(text).replace("\\", "\\\\").replace(";", r"\;")
            .replace(",", r"\,").replace("\n", r"\n"))


def falte(zeile):
    """RFC 5545: hoechstens 75 Oktette pro Zeile."""
    roh = zeile.encode("utf-8")
    if len(roh) <= 75:
        return zeile
    stuecke, start = [], 0
    while start < len(roh):
        ende = min(start + (75 if not stuecke else 74), len(roh))
        # Nicht mitten in ein Multibyte-Zeichen schneiden: an einer gueltigen
        # Grenze ist das *naechste* Byte kein Folgebyte (10xxxxxx).
        while ende > start and ende < len(roh) and (roh[ende] & 0xC0) == 0x80:
            ende -= 1
        stuecke.append(roh[start:ende].decode("utf-8"))
        start = ende
    return "\r\n ".join(stuecke)


def alarm_text(wann, einst=None):
    """"-PT1H" -> "In einer Stunde an der Halle". Was nicht erkannt wird,
    bekommt einen neutralen Text - ein Alarm ohne Text ist schlechter als
    einer mit.

    Wer den Termin zum Anpfiff legt, ist dann laengst in der Halle - fuer den
    zaehlt die Zeit bis zum Anpfiff, nicht bis zur Ankunft."""
    anpfiff = (einst or {}).get("beginn") == "anstoss"
    # Zwei Faelle noetig: "Noch eine Stunde", aber "In einer Stunde".
    spanne = {
        "-PT30M": ("eine halbe Stunde", "einer halben Stunde"),
        "-PT1H": ("eine Stunde", "einer Stunde"),
        "-PT2H": ("zwei Stunden", "zwei Stunden"),
        "-PT3H": ("drei Stunden", "drei Stunden"),
    }
    if wann in spanne:
        return ("Noch %s bis zum Bully" % spanne[wann][0]) if anpfiff \
            else ("In %s an der Halle" % spanne[wann][1])
    # Zwoelf Stunden koennen auf denselben oder den Vortag fallen - also
    # keine Behauptung ueber den Tag aufstellen.
    if wann == "-PT12H":
        return "In zwölf Stunden Spiel"
    if wann == "-P1D":
        return "Morgen Spiel"
    return "Bald ist Bully" if anpfiff else "Bald an der Halle"


def utc(zeitpunkt):
    return zeitpunkt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def baue_ics(termine, kalendername, cfg, stand, einst=None):
    einst = einst or KALENDER_STANDARD
    zeilen = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//esrw-ical//Schiedsrichter-Einteilungen//DE",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:" + escape(kalendername),
        "X-WR-TIMEZONE:Europe/Berlin",
        "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
        "X-PUBLISHED-TTL:PT1H",
    ]
    for t in termine:
        eigen = ics_titel(t, einst) if t.get("paarung") else t["titel"]
        titel = ("⚠ " + eigen) if t.get("aenderung") else eigen
        beschreibung = t["beschreibung"]
        if t.get("aenderung"):
            beschreibung = "Geändert: %s\n\n%s" % (t["aenderung"], beschreibung)

        # Zeitstempel des letzten *inhaltlichen* Wechsels, nicht des Laufs.
        # Sonst waeren alle Feeds nach jedem Lauf "geaendert" und der Workflow
        # wuerde alle 30 Minuten 60 Dateien committen, ohne dass sich etwas
        # getan hat.
        stempel = t.get("stempel") or stand

        zeilen += [
            "BEGIN:VEVENT",
            "UID:" + t["uid"],
            "SEQUENCE:%d" % t.get("sequence", 0),
            "DTSTAMP:" + utc(stempel),
            "LAST-MODIFIED:" + utc(stempel),
            "DTSTART:" + utc(t["anstoss"] if einst.get("beginn") == "anstoss" and t.get("anstoss") else t["treffpunkt"]),
            "DTEND:" + utc(t["ende"]),
            "SUMMARY:" + escape(titel),
            "DESCRIPTION:" + escape(beschreibung),
            "URL:" + cfg["quelle"],
            "CATEGORIES:Eishockey,Schiedsrichter",
            "TRANSP:OPAQUE",
        ]
        if t["ort"]:
            zeilen.append("LOCATION:" + escape(t["ort"]))
        # Mit Koordinaten erkennt iOS die Halle als echten Ort und kann
        # "Zeit zum Losfahren" verkehrsabhaengig berechnen.
        if t.get("koordinaten"):
            breite, laenge = t["koordinaten"]
            zeilen.append("GEO:%s;%s" % (breite, laenge))
            zeilen.append(
                'X-APPLE-STRUCTURED-LOCATION;VALUE=URI;'
                'X-ADDRESS="%s";X-APPLE-RADIUS=100;X-TITLE="%s":geo:%s,%s'
                % (t["ort"].replace('"', ""), t["halle_name"].replace('"', ""),
                   breite, laenge))
        # Erinnerungen nur fuer kuenftige Spiele - fuer die Vergangenheit
        # wuerde iOS beim Abonnieren einen Schwall Alarme nachfeuern.
        if not t["vergangen"]:
            for wann in einst.get("alarme", []):
                zeilen += [
                    "BEGIN:VALARM",
                    "ACTION:DISPLAY",
                    "TRIGGER:" + wann,
                    "DESCRIPTION:" + escape(alarm_text(wann, einst) + " - " + titel),
                    "END:VALARM",
                ]
        zeilen.append("END:VEVENT")
    zeilen.append("END:VCALENDAR")
    return "\r\n".join(falte(z) for z in zeilen) + "\r\n"


# --------------------------------------------------------------------- Archiv

def paarung_aus(heim, gast):
    heim, gast = verein_sauber(heim), verein_sauber(gast)
    return "%s – %s" % (heim, gast) if gast else heim


def ergaenze_historie(historie, spiele, venues, stand, kennungen=None):
    """Traegt neu gesehene Spiele dauerhaft ein. esrw.de zeigt nur wenige Tage
    rueckwaerts - hier bleibt die ganze Saison erhalten."""
    heute = stand.date().isoformat()

    # Erst zaehlen, dann schreiben: ein einzelnes Spiel kann der Betreiber
    # ausgetragen haben, aber verlieren die Haelfte aller bekannten Spiele
    # ihr Gespann, steht die Spalte auf esrw.de anders als erwartet. Dann
    # waere das Archiv dauerhaft leer, denn ein vergangenes Spiel wird nie
    # wieder frisch gelesen - und zwar leer, bevor es jemand merkt.
    verloren = 0
    for s in spiele:
        alt = historie.get(quelle_fuer(kennungen, s["start"].isoformat(), s["begegnung"]))
        if alt and any((alt.get("besetzung") or {}).values()) and not any(s["besetzung"].values()):
            verloren += 1
    if verloren >= max(3, int(len(spiele) * 0.5)):
        sys.exit("FEHLER: %d von %d Spielen haben ihr Gespann verloren - stehen die "
                 "Spalten HSR und (L)SR noch so in der Seite?" % (verloren, len(spiele)))

    neu = 0
    for s in spiele:
        # Ueber quelle_fuer(): ein verlegtes Spiel schreibt seinen
        # vorhandenen Eintrag fort, statt daneben einen zweiten anzulegen -
        # sonst stuende es im Archiv und in der Statistik doppelt.
        kennung = quelle_fuer(kennungen, s["start"].isoformat(), s["begegnung"])
        halle, heim, gast, erkannt = finde_halle(s["begegnung"], venues)
        eintrag = historie.get(kennung)
        daten = {
            "beginn": s["start"].isoformat(),
            "begegnung": s["begegnung"],
            "liga": s["begegnung"].split(":", 1)[0].strip() if ":" in s["begegnung"] else "",
            "paarung": paarung_aus(heim, gast),
            "halle": halle["name"] if halle else "",
            "besetzung": s["besetzung"],
            "zuletzt_gesehen": heute,
        }
        if eintrag is None:
            daten["zuerst_gesehen"] = heute
            historie[kennung] = daten
            neu += 1
        else:
            daten["zuerst_gesehen"] = eintrag.get("zuerst_gesehen", heute)
            historie[kennung] = daten
    return neu


# Zuordnungen in venues.json, die sich als falsch herausgestellt haben:
# (Heimverein, falsche Halle, ab wann). Version 2.03: "Herner EV 1b" stand
# auf Gelsenkirchen, der Verband fuehrt alle Heimspiele 2026/27 in Herne.
HALLE_BERICHTIGT = (("Herner EV 1b", "Emscher-Lippe-Halle Gelsenkirchen", "2026-07-01"),)


def hallen_berichtigen(historie, venues):
    """Setzt an schon gespielten Spielen die richtige Halle ein.

    Ein Spiel, das esrw.de nicht mehr zeigt, wird nie wieder frisch gelesen:
    die falsche Halle bliebe in Archiv, Statistik und Kilometern stehen.
    Nur die Vereine aus der Liste, sonst schriebe jede spaetere Aenderung
    an den Vereinen die Vergangenheit um. Beim zweiten Mal ein Nullschritt."""
    n = 0
    for e in historie.values():
        for verein, falsch, ab in HALLE_BERICHTIGT:
            if e.get("halle") != falsch or e.get("beginn", "") < ab:
                continue
            halle, heim, _gast, sicher = finde_halle(e.get("begegnung", ""), venues)
            if heim == verein and sicher and halle and halle["name"] != falsch:
                e["halle"] = halle["name"]
                n += 1
    return n


def abgesetzte_entfernen(historie, gesehen=None, von=None, bis=None):
    """Nimmt Spiele aus der Historie, die esrw.de abgesetzt hat.

    Die Historie behaelt jedes Spiel, das je gesehen wurde - auch eines,
    das spaeter von der Seite verschwindet. archiv_in_db() schreibt sie
    bei jedem Lauf in spiele_archiv, und die App zeigte das abgesetzte
    Spiel in Abrechnung und Archiv ("Essen gegen Maedchen", 14.11.).

    Abgesetzt heisst: zuletzt am Spieltag oder davor gesehen, und andere
    Spiele desselben Tages wurden spaeter noch gesehen. esrw.de zeigt die
    Spiele eines Tages noch einige Tage lang; die gespielten tragen dann
    ein spaeteres zuletzt_gesehen. Faellt der Workflow aus, haben alle
    Spiele des Tages dasselbe Datum - dann bleibt alles. Ein Tag mit nur
    einem Spiel bleibt ebenfalls: ohne Vergleich kein Urteil.

    Nebenbei faellt die alte Fassung eines verlegten Spiels heraus, das
    nicht gepaart werden konnte - sie steht am alten Tag und wurde
    zuletzt davor gesehen.

    Seit Fassung 283 zusaetzlich sofort: gesehen sind die Kennungen
    dieses Laufs, von/bis der Zeitraum ab JETZT bis zum letzten Spiel der
    Liste. Was darin liegt und nicht dabei war, steht nicht mehr auf der
    Seite - abgesetzt oder verlegt. Bisher blieb es bis nach seinem
    Spieltag stehen und tauchte in Abrechnung und Pflege doppelt auf.
    Verschwaende dabei mehr als ein Viertel der Spiele des Zeitraums,
    stimmt eher die Seite nicht - dann nur der alte Weg.

    Was gespielt wurde, bleibt immer (Wunsch des Betreibers, 19.11.:
    "alle Spiele im Archiv erhalten"): ein Spiel, das nach seinem
    Spieltag noch auf esrw.de stand, nimmt keine der beiden Regeln weg.
    """
    def spieltag(e):
        try:
            return datetime.fromisoformat(e["beginn"]).date().isoformat()
        except (KeyError, ValueError, TypeError):
            return None
    spaetestens = {}
    for e in historie.values():
        t, z = spieltag(e), e.get("zuletzt_gesehen")
        if t and z and z > spaetestens.get(t, ""):
            spaetestens[t] = z
    weg = []
    if gesehen is not None and von and bis:
        im_fenster, fehlt = 0, []
        for k, e in historie.items():
            try:
                b = datetime.fromisoformat(e["beginn"])
            except (KeyError, ValueError, TypeError):
                continue
            if von <= b <= bis:
                im_fenster += 1
                if k not in gesehen and not gespielt(e):
                    fehlt.append(k)
        if fehlt and len(fehlt) <= max(3, im_fenster // 4):
            for k in fehlt:
                weg.append((k, historie.pop(k)))
        elif fehlt:
            print("  ! %d von %d Spielen im Zeitraum fehlen auf esrw.de - zu viele, nichts entfernt."
                  % (len(fehlt), im_fenster), file=sys.stderr)
    for k, e in list(historie.items()):
        t, z = spieltag(e), e.get("zuletzt_gesehen")
        if not t or not z or gespielt(e):
            continue
        if z <= t and z < spaetestens.get(t, ""):
            weg.append((k, historie.pop(k)))
    return weg


# Ein Spiel, das nach seinem Spieltag noch auf esrw.de stand, hat
# stattgefunden. Es bleibt im Archiv, was auch immer sonst geschieht.
def gespielt(e):
    try:
        tag = datetime.fromisoformat(e["beginn"]).date().isoformat()
    except (KeyError, ValueError, TypeError):
        return False
    z = e.get("zuletzt_gesehen")
    return bool(z and z > tag)


# Was an einer Kennung Eigenes haengt. Von der App selbst eingetragene
# Werte (herkunft) zaehlen nicht - die stehen seit Fassung 281 auch an
# jedem kommenden Spiel und gingen nicht verloren, sondern kaemen am
# richtigen Spiel neu.
def eintrag_eigen(e):
    her = e.get("herkunft") or {}
    return bool(e.get("bezahlt") or (e.get("notiz") or "").strip() or e.get("belege")
                or e.get("auslagen") is not None or e.get("ausgefallen") or e.get("uebergreifend")
                or e.get("privat")
                or (e.get("verguetung") is not None and not her.get("verguetung"))
                or (e.get("km") is not None and not her.get("km")))


def _tag_paarung(beginn, paarung):
    """Tag (Berliner Zeit) und Paarung ohne Leerzeichen und Striche - so
    erkennt man dasselbe Spiel unter zwei Kennungen."""
    try:
        tag = datetime.fromisoformat(str(beginn).replace("Z", "+00:00")).astimezone(BERLIN).date().isoformat()
    except (ValueError, TypeError):
        return None
    return tag + "|" + re.sub(r"[\s\-\u2013\u2014]+", "", (paarung or "").lower())


def waisen_waehlen(zeilen, geschrieben, eigen, jetzt=None):
    """Archivzeilen, die weg duerfen. Gibt (loeschen, behalten) zurueck.

    geschrieben: Kennung -> (beginn, paarung) dieses Laufs. Weg darf nur,
    was nicht von Hand angelegt ist, in diesem Lauf nicht geschrieben
    wurde, nichts Eigenes traegt (eigen) UND entweder noch kommt oder
    unter neuer Kennung am selben Tag mit derselben Paarung steht. Eine
    vergangene Zeile ohne Nachfolger kann das einzige Zeugnis eines
    gepfiffenen Spiels sein - sie bleibt."""
    nachfolger = set()
    for b, p in (geschrieben.values() if isinstance(geschrieben, dict) else []):
        tp = _tag_paarung(b, p)
        if tp:
            nachfolger.add(tp)
    loeschen, behalten = [], []
    for z in zeilen:
        k = z.get("kennung")
        if not k or z.get("manuell") or k in geschrieben:
            continue
        if k in eigen:
            behalten.append(k)
            continue
        try:
            kommt = jetzt is not None and datetime.fromisoformat(str(z.get("beginn")).replace("Z", "+00:00")) > jetzt
        except (ValueError, TypeError):
            kommt = False
        if kommt or _tag_paarung(z.get("beginn"), z.get("paarung")) in nachfolger:
            loeschen.append(k)
    return loeschen, behalten


def archiv_waisen(cfg, geschrieben, saison):
    """Loescht Waisen der laufenden Saison aus spiele_archiv (siehe
    waisen_waehlen). Fragt vorher jede Tabelle, in der Kollegen etwas zu
    einem Spiel speichern - geloescht wird nur, wo nichts haengt."""
    import urllib.parse
    if not os.environ.get("SUPABASE_SERVICE_KEY", "").strip() or not geschrieben:
        return 0, 0
    q = urllib.parse.quote
    zeilen, ab = [], 0
    while True:
        teil = tabelle_laden(cfg, "spiele_archiv?select=kennung,manuell,beginn,paarung&saison=eq.%s&order=kennung&limit=1000&offset=%d"
                             % (q(saison, safe=""), ab))
        zeilen += teil
        if len(teil) < 1000:
            break
        ab += 1000
    kandidaten = [z["kennung"] for z in zeilen
                  if z.get("kennung") and not z.get("manuell") and z["kennung"] not in geschrieben]
    if not kandidaten:
        return 0, 0
    # Zu viele Waisen auf einmal hiesse: der Lauf hat weniger geschrieben
    # als sonst. Dann lieber nichts loeschen.
    if len(kandidaten) > max(20, len(zeilen) // 3):
        print("  ! %d Waisen im Archiv - zu viele, nichts geloescht." % len(kandidaten), file=sys.stderr)
        return 0, 0
    eigen = set()
    for i in range(0, len(kandidaten), 40):
        stueck = kandidaten[i:i + 40]
        liste = q("(" + ",".join('"' + k.replace('"', '') + '"' for k in stueck) + ")", safe="")
        for e in tabelle_laden(cfg, "einsaetze?select=kennung,km,verguetung,auslagen,belege,notiz,bezahlt,"
                                    "herkunft,ausgefallen,uebergreifend,privat&kennung=in." + liste):
            if eintrag_eigen(e):
                eigen.add(e["kennung"])
        for tab in ("spielnotizen", "mitfahrten", "gesuche", "spielkommentare", "spiel_dokumente"):
            for z in tabelle_laden(cfg, tab + "?select=kennung&kennung=in." + liste):
                eigen.add(z["kennung"])
        for r in tabelle_laden(cfg, "rechnungen?select=kennungen&kennungen=ov." + q("{" + ",".join(
                '"' + k.replace('"', '') + '"' for k in stueck) + "}", safe="")):
            eigen.update(r.get("kennungen") or [])
    loeschen, behalten = waisen_waehlen(zeilen, geschrieben, eigen, datetime.now(timezone.utc))
    n = 0
    for k in loeschen:
        if tabelle_loeschen("spiele_archiv?manuell=eq.false&kennung=eq." + q(k, safe="")):
            n += 1
    return n, len(behalten)


def abgesetzte_aus_db(abgesetzt, kennungen=None):
    """Loescht die Zeilen abgesetzter Spiele aus spiele_archiv.

    Die Tabelle wird nur per Upsert beschrieben und loescht nie - ohne das
    hier bliebe die Zeile stehen, auch wenn die Historie das Spiel nicht
    mehr kennt. Von Hand angelegte Spiele (manuell) werden nie geloescht:
    hat der Betreiber ein Spiel selbst eingetragen, gilt das.
    """
    import urllib.parse
    def q(w):
        return urllib.parse.quote(str(w), safe="")
    n = 0
    for _quelle, e in abgesetzt:
        k = kennung_lesen(kennungen, e["beginn"], e.get("begegnung", ""),
                          e["beginn"] + "|" + e.get("paarung", ""))
        if tabelle_loeschen("spiele_archiv?manuell=eq.false&kennung=eq." + q(k)):
            n += 1
        # Dieselbe Begegnung zur selben Zeit, falls die Zeile einmal unter
        # einer anderen Kennung geschrieben wurde - aus dem Datenfenster
        # kommt sie mit der Kennung von dort.
        tabelle_loeschen("spiele_archiv?manuell=eq.false&beginn=eq." + q(e["beginn"])
                         + "&paarung=eq." + q(e.get("paarung", "")))
    return n


def saison_datei(saison):
    return os.path.join("docs", "archiv", saison.replace("/", "-") + ".json")


def saisonarchiv_laden():
    """Eingefrorene Saisons (docs/archiv/<saison>.json) wieder als
    Historie-Eintraege - fuer Statistik und Datenbank-Archiv."""
    ordner = os.path.join(BASIS, "docs", "archiv")
    alt = {}
    if not os.path.isdir(ordner):
        return alt
    for name in sorted(os.listdir(ordner)):
        if name == "index.json" or not (name.endswith(".json") or name.endswith(".json.bin")):
            continue
        try:
            inhalt = geheim_lesen(os.path.join(ordner, name[:-4] if name.endswith(".bin") else name), None) or {}
        except (OSError, ValueError) as e:
            # Ohne diese Datei fehlt jedem eine ganze Saison in der Statistik
            print("::warning::Saisondatei %s nicht lesbar (%s) - die Statistik zaehlt sie nicht mit" % (name, str(e)[:80]))
            continue
        for z in inhalt.get("spiele", []):
            # [beginn, liga, paarung, halle, [[name, slug, rolle], ...], kennung]
            # Die Kennung (sechste Spalte, ab Fassung 316) ist die aus der
            # Registratur. Bei einem verlegten Spiel ist sie NICHT
            # beginn|paarung - dort steht die erste Zeit, unter der
            # Abrechnung, Notizen und Mitfahrten liegen.
            besetzung = {"HSR": [], "(L)SR": []}
            for b in z[4]:
                (besetzung["HSR"] if b[2] == "HSR" else besetzung["(L)SR"]).append(b[0])
            kennung = saison_zeile_kennung(z)
            alt[kennung] = {"beginn": z[0], "liga": z[1], "paarung": z[2], "halle": z[3],
                            "besetzung": besetzung, "begegnung": (z[1] + ": " if z[1] else "") + z[2],
                            "eingefroren": True, "kennung": kennung}
    return alt


def saison_zeile_kennung(z):
    """Die Kennung einer Zeile aus docs/archiv/<saison>.json."""
    return (z[5] if len(z) > 5 and z[5] else None) or (z[0] + "|" + z[2])


# Fassung 339: Die direkte Vorsaison bleibt nach dem 1. Juli noch in der
# Arbeitsdatei, bis die neue Saison wirklich angefangen hat (ein Spiel von
# ihr ist zu sehen) und das letzte Spiel der alten so lange her ist.
# Vorher wanderte am 1. Juli alles in die Saisondatei, und jede spaete
# Korrektur schrieb die ganze verschluesselte Datei neu.
SCHONFRIST_TAGE = 30


def einfrieren_faellig(saison, jetzt_saison, stand, letztes_alt, neu_erkannt):
    """Darf <saison> heute in docs/archiv/ wandern?

    Aeltere Saisons sofort. Die direkte Vorsaison erst, wenn die neue
    erkannt ist und ihr letztes Spiel SCHONFRIST_TAGE zurueckliegt - und
    spaetestens am 1. Oktober, damit sie nicht ewig in der Arbeitsdatei
    bleibt, falls die neue Saison nie ein Spiel zeigt (Pause, kein Zugang)."""
    if saison >= jetzt_saison:
        return False
    if saison < saison_davor(jetzt_saison):
        return True
    if neu_erkannt and letztes_alt is not None and stand - letztes_alt >= timedelta(days=SCHONFRIST_TAGE):
        return True
    notfrist = datetime(int(jetzt_saison[:4]), 10, 1, tzinfo=stand.tzinfo)
    return stand >= notfrist


def saisonarchiv_einfrieren(historie, personen, stand, kennungen=None, eingefroren=None):
    """Abgeschlossene Saisons aus historie.json in kompakte Dateien
    docs/archiv/<saison>.json schreiben und aus der Arbeitsdatei nehmen.
    Datensparend: je Spiel eine Zeile, Namen mit Slug, kein Ballast.
    Wann eine Saison abgeschlossen ist, sagt einfrieren_faellig(); die
    eingefrorenen Saisons kommen in die Liste "eingefroren", falls eine
    uebergeben ist (fuer die Tabelle saisons)."""
    jetzt = saison_von(stand)
    schluessel_slug = {p["schluessel"]: p["slug"] for p in personen}
    je_saison, letztes, neu_erkannt = {}, {}, False
    for kennung, e in list(historie.items()):
        try:
            b = datetime.fromisoformat(e["beginn"])
            saison = saison_von(b)
        except (KeyError, ValueError):
            continue
        if saison >= jetzt:
            neu_erkannt = True
            continue
        je_saison.setdefault(saison, []).append((kennung, e))
        if saison not in letztes or b > letztes[saison]:
            letztes[saison] = b
    for saison in list(je_saison):
        if not einfrieren_faellig(saison, jetzt, stand, letztes.get(saison), neu_erkannt):
            del je_saison[saison]
    if eingefroren is not None:
        eingefroren.extend(sorted(je_saison))
    ordner = os.path.join(BASIS, "docs", "archiv")
    os.makedirs(ordner, exist_ok=True)
    for saison, eintraege in je_saison.items():
        pfad = os.path.join(BASIS, saison_datei(saison))
        vorhanden = {}
        if os.path.exists(pfad + ".bin") or os.path.exists(pfad):
            # Kein except hier: wer eine kaputte Saisondatei ueberschreibt,
            # verliert jedes Spiel darin - und zwar fuer immer, denn
            # historie.json gibt die eingefrorenen Saisons nicht zurueck.
            # Lieber ein roter Lauf, dann holt man die Datei aus der
            # Git-Historie.
            inhalt = geheim_lesen(pfad, None) or {}
            # Was der Betreiber seither zusammengefuehrt hat, gilt auch fuer
            # schon eingefrorene Zeilen - sonst bliebe die alte daneben stehen.
            vorhanden = {}
            for z in inhalt.get("spiele", []):
                k = zusammen_fuer(kennungen, saison_zeile_kennung(z))
                vorhanden[k] = list(z[:5]) + [k]
        for quelle, e in eintraege:
            bes = [[n, schluessel_slug.get(personen_schluessel(n)) or slug_aus(n), r]
                   for n, r in rollen_fuer(e.get("besetzung") or {})]
            # Die Kennung aus der Registratur mitschreiben. Ohne sie baute
            # jeder Leser sie aus beginn|paarung nach - bei einem verlegten
            # Spiel die neue Zeit, waehrend Abrechnung, Notizen und
            # Mitfahrten unter der alten liegen. Die Folge: im Archiv eine
            # zweite Zeile, und die Eintraege der Kollegen haengen an
            # keinem Spiel mehr.
            vorschlag = e["beginn"] + "|" + e.get("paarung", "")
            kennung = zusammen_fuer(kennungen, (kennungen or {}).get("bekannt", {}).get(quelle) or vorschlag)
            vorhanden[kennung] = [e["beginn"], e.get("liga", ""), e.get("paarung", ""), e.get("halle", ""), bes, kennung]
            del historie[quelle]
        zeilen = sorted(vorhanden.values(), key=lambda z: z[0])
        tresor.json_schreiben(pfad, {"saison": saison, "stand": stand.isoformat(), "spiele": zeilen},
                              schluessel_fuer(pfad), separators=(",", ":"))
        print("Saison %s eingefroren: %d Spiele -> %s" % (saison, len(zeilen), saison_datei(saison)))
    # Index aller Saison-Dateien fuer die Webseite
    index = []
    for name in sorted(os.listdir(ordner), reverse=True):
        if name == "index.json" or not (name.endswith(".json") or name.endswith(".json.bin")):
            continue
        roh = os.path.join(ordner, name[:-4] if name.endswith(".bin") else name)
        try:
            inhalt = geheim_lesen(roh, None) or {}
            index.append({"saison": inhalt.get("saison"),
                          "datei": "archiv/" + os.path.basename(roh),
                          "spiele": len(inhalt.get("spiele", []))})
        except (OSError, ValueError):
            continue
    # Falls aus einer Umstellung noch beide Fassungen herumliegen: je Saison
    # nur ein Eintrag, die erste gewinnt.
    gesehen, sauber = set(), []
    for i in index:
        if i["saison"] in gesehen:
            continue
        gesehen.add(i["saison"]); sauber.append(i)
    index = sauber
    with open(os.path.join(ordner, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False)
    return index


def namen_alias_laden(cfg):
    """slug -> Anzeigename, vom Betreiber in der App gesetzt (v59).

    esrw.de schreibt Namen so, wie sie dort stehen. Geaendert wird nur,
    was angezeigt wird - der Slug und die Schreibweisen bleiben, sonst
    fiele die Zuordnung zu esrw.de auseinander und jeder Link mit ihr."""
    heraus = {}
    for z in tabelle_laden(cfg, "namen_alias?select=slug,name"):
        slug, name = (z.get("slug") or "").strip(), (z.get("name") or "").strip()
        if slug and name:
            heraus[slug] = name
    return heraus


def namen_ersetzen(personen, uebersicht, alias):
    """Setzt die Anzeigenamen ueberall ein, wo ein Name steht.

    Vier Stellen, und keine darf fehlen - sonst heisst dieselbe Person
    im Spielplan anders als im Gespann darunter: die Personenliste, das
    Gespann in jedem Termin, die Gesamtuebersicht und die Sortierung,
    die dem Namen folgt.

    "schluessel" und "varianten" bleiben unangetastet. An ihnen erkennt
    der naechste Lauf die Person auf esrw.de wieder."""
    if not alias:
        return 0
    n = 0
    for p in personen:
        neu = alias.get(p["slug"])
        if neu and neu != p["name"]:
            p["name"] = neu
            n += 1
        for t in p.get("termine", []):
            for g in t.get("gespann", []):
                g_neu = alias.get(g.get("slug"))
                if g_neu:
                    g["name"] = g_neu
    for s in uebersicht or []:
        for b in s.get("besetzung", []):
            b_neu = alias.get(b.get("slug"))
            if b_neu:
                b["name"] = b_neu
    # Die Liste war nach dem alten Namen sortiert.
    personen.sort(key=lambda p: nkey(p["name"]))
    return n


def ergaenze_ehemalige(personen, stats, bevorzugt=frozenset()):
    """Traegt Kollegen nach, die gerade kein Spiel haben, aber schon eines
    hatten. esrw.de zeigt nur die naechsten Tage - ohne diesen Schritt
    faellt jeder aus der Namensliste, sobald seine Spiele durch sind, und
    sein Kalender-Abo wird beim naechsten Lauf geloescht. Ueber die Saison
    waechst die Liste so auf alle zusammen."""
    da = {p["schluessel"] for p in personen}
    vergeben = {p["slug"] for p in personen}
    dazu = []
    for schluessel, s in stats.items():
        if schluessel in da or not s.get("schreibweisen"):
            continue
        name = waehle_schreibweise(s["schreibweisen"], bevorzugt)
        slug = slug_aus(name)
        # Gleicher Slug, andere Person: lieber weglassen als falsch verlinken
        if not slug or slug in vergeben:
            continue
        vergeben.add(slug)
        dazu.append({
            "slug": slug,
            "name": name,
            "schluessel": schluessel,
            "varianten": sorted(s["schreibweisen"]),
            "termine": [],
            "ehemals": True,
        })
    personen.extend(dazu)
    personen.sort(key=lambda p: nkey(p["name"]))
    return len(dazu)


def saison_tag(zeitpunkt):
    """Der wievielte Tag der Saison (ab 1. Juli). Damit laesst sich die
    laufende Saison mit der vorigen "bis zum selben Tag" vergleichen."""
    d = zeitpunkt.date() if hasattr(zeitpunkt, "date") else zeitpunkt
    j = d.year if d.month >= 7 else d.year - 1
    return (d - d.replace(year=j, month=7, day=1)).days


def vorsaison(saison):
    """'2026/27' -> '2025/26'."""
    try:
        j = int(saison[:4]) - 1
    except (TypeError, ValueError):
        return ""
    return "%d/%s" % (j, str(j + 1)[2:])


def statistik_aus_historie(historie, stand, kennungen=None):
    """Zaehlt je Person die Einsaetze im gesamten Archiv.

    "kennungen" ist die Registratur. Ohne sie bekommen die Saisonlisten
    keine Kennung, und der Mitgliederbereich baut sie sich aus Beginn und
    Paarung zusammen - bei einem verlegten Spiel also aus der alten Zeit.
    Dann steht dasselbe Spiel in der Abrechnung zweimal, und kein
    Zusammenfuehren in der Datenbank hilft dagegen, weil diese Datei
    davon nichts weiss. Genau das ist passiert.
    """
    jetzt_saison = saison_von(stand)
    vor_saison, heute_tag = vorsaison(jetzt_saison), saison_tag(stand)
    werte = {}
    # .items(), nicht .values(): der Schluessel IST die Quelle, und ohne
    # die laesst sich die gueltige Kennung nicht nachschlagen.
    for quelle, eintrag in historie.items():
        try:
            beginn = datetime.fromisoformat(eintrag["beginn"])
        except (ValueError, KeyError):
            continue
        saison = saison_von(beginn)
        paare = rollen_fuer(eintrag.get("besetzung") or {})
        # Welches Spiel das ist - nicht, welcher Eintrag. Die Historie
        # ist nach Quelle geschluesselt, und zwei Quellen koennen
        # dasselbe Spiel meinen: nach einer Verlegung, oder weil der
        # Betreiber sie zusammengelegt hat. Ohne das zaehlt die Kachel
        # 13, waehrend die Liste darunter 12 zeigt.
        kennung = (zusammen_fuer(kennungen, eintrag["beginn"] + "|" + eintrag.get("paarung", ""))
                   if eintrag.get("eingefroren")
                   else kennung_lesen(kennungen, eintrag["beginn"], eintrag.get("begegnung", ""),
                                      eintrag["beginn"] + "|" + eintrag.get("paarung", "")))
        for name, rolle in paare:
            schluessel = personen_schluessel(name)
            if not schluessel:
                continue
            s = werte.setdefault(schluessel, {
                "gesamt": 0, "saison": 0, "rollen": Counter(),
                "ligen": Counter(), "hallen": Counter(),
                "partner": Counter(), "partner_namen": {}, "je_saison": Counter(),
                "erste": None, "letzte": None, "spiele_saison": [],
                "schreibweisen": Counter(), "wochentage": Counter(),
                "monate": Counter(), "stunden": Counter(), "tage": Counter(),
                "systeme": Counter(), "vorsaison_bis_heute": 0, "wochen": Counter(),
                "monate_jetzt": Counter(), "monate_vor": Counter(),
                "wochen_alle": Counter(), "saisons": {},
                "_gesehen": set()})
            # Dieselben Zaehler noch einmal je Saison (Fassung 365): der
            # Saison-Rueckblick erzaehlt von einer Saison, die Abzeichen
            # von allen.
            js = s["saisons"].setdefault(saison, {
                "rollen": Counter(), "ligen": Counter(), "hallen": Counter(),
                "partner": Counter(), "monate": Counter()})
            # Dasselbe Spiel aus zwei Quellen zaehlt einmal. Die Liste
            # unten bekommt trotzdem beide Zeilen: welche davon gilt,
            # entscheidet die App beim Zusammenfuehren ueber die
            # Kennung - sie hat die vollstaendigeren Angaben.
            doppelt = kennung in s["_gesehen"]
            s["_gesehen"].add(kennung)
            if not doppelt:
                s["gesamt"] += 1
                # Ueber alle Saisons, nicht nur die laufende: an welchen Tagen
                # jemand pfeift, sieht man erst nach ein paar Jahren
                s["wochentage"][beginn.weekday()] += 1
                s["schreibweisen"][name] += 1
                s["je_saison"][saison] += 1
                if saison == jetzt_saison:
                    s["saison"] += 1
                    # Spiele je Woche der laufenden Saison (Montag als
                    # Schluessel) - fuer die Waermekarte (Fassung 325)
                    s["wochen"][(beginn.date() - timedelta(days=beginn.weekday())).isoformat()] += 1
                    # Saisonverlauf gegen die Vorsaison (Fassung 329)
                    s["monate_jetzt"][beginn.month] += 1
                if saison == vor_saison:
                    s["monate_vor"][beginn.month] += 1
                # Fuer die Statistikseite (Fassung 320): Saisonverlauf,
                # Anstosszeiten, Tage mit zwei Spielen, Spielsystem und
                # der Vergleich mit der Vorsaison am selben Saisontag.
                s["monate"][beginn.month] += 1
                js["monate"][beginn.month] += 1
                s["wochen_alle"][beginn.date() - timedelta(days=beginn.weekday())] += 1
                s["stunden"][beginn.hour] += 1
                s["tage"][beginn.date().isoformat()] += 1
                s["systeme"][len(paare)] += 1
                if saison == vor_saison and saison_tag(beginn) <= heute_tag:
                    s["vorsaison_bis_heute"] += 1
                # Mit wem man am haeufigsten im Gespann stand
                for anderer, _ in paare:
                    k2 = personen_schluessel(anderer)
                    if k2 and k2 != schluessel:
                        s["partner"][k2] += 1
                        js["partner"][k2] += 1
                        s["partner_namen"].setdefault(k2, anderer)
                # Ueber alle Saisons. Bis Fassung 364 stand das unter der
                # Abfrage auf die laufende Saison: am 1. Juli waeren
                # "Stammgast" und "Dirigent" wieder weg gewesen, und hundert
                # Spiele als HSR haette es in einer Saison gebraucht.
                for z in (s, js):
                    z["rollen"][rolle] += 1
                    if eintrag.get("liga"):
                        z["ligen"][eintrag["liga"]] += 1
                    if eintrag.get("halle"):
                        z["hallen"][eintrag["halle"]] += 1
                tag = beginn.date().isoformat()
                if s["erste"] is None or tag < s["erste"]:
                    s["erste"] = tag
                if s["letzte"] is None or tag > s["letzte"]:
                    s["letzte"] = tag
            # Fuer die Saisonlisten auf der Webseite - esrw.de zeigt nur
            # wenige Tage zurueck, das Archiv alle Saisons.
            if saison != jetzt_saison:
                continue
            s["spiele_saison"].append({
                "saison": saison,
                "beginn": eintrag["beginn"],
                "liga": eintrag.get("liga", ""),
                "paarung": eintrag.get("paarung", ""),
                "halle": eintrag.get("halle", ""),
                "rolle": rolle,
                "system": len(rollen_fuer(eintrag.get("besetzung") or {})),
                # Dieselbe Kennung, nach der oben gezaehlt wird - sonst
                # laufen Zahl und Liste wieder auseinander.
                "id": kennung,
            })
    return werte, jetzt_saison


# ------------------------------------------------------------ Verguetung
#
# Gleiche Zuordnung wie in docs/mitglieder.js, damit Kalender und
# Abrechnung dieselben Zahlen zeigen. Quelle: docs/gebuehren.json.

def deb_stufe(L):
    """Wie debStufe() in mitglieder.js: None = keine DEB-Liga, "" = DEB,
    aber die Stufe ist nicht zu erkennen."""
    if re.search(r"\bU\s?17\b", L):
        ausserhalb = re.search(r"\bRL|\bLL\b|\bBZ?L\b|LANDES|REGIONAL|BEZIRK", L)
        if re.search(r"\bU\s?17\s+(I|II|III)\b|DNL|JUGEND|\bDEB\b", L) or (not ausserhalb and "MEISTER" in L):
            return "u17_meisterrunde" if re.search(r"MEISTER|PLAYOFF|HALBFINAL|\bHF\b|FINALE", L) else "u17"
        return None
    m = re.search(r"\bDNL\s*(?:DIV(?:ISION)?\.?\s*)?(III|II|I|[123])?\b", L)
    if m:
        return {"I": "dnl1", "II": "dnl2", "III": "dnl3", "1": "dnl1", "2": "dnl2", "3": "dnl3"}.get(m.group(1) or "", "")
    if re.search(r"\bU\s?15\b", L) and re.search(r"ENDTURNIER|ENDRUNDE|\bDM\b|DEUTSCHE MEISTER", L):
        return "u15_endturnier"
    if re.search(r"OBERLIGA|\bOL[NS]?\b", L):
        return "oberliga_playoffs" if re.search(r"PLAYOFF|\bPO\b", L) else "oberliga"
    if re.search(r"\bDFEL\b|\bDEFL\b|FRAUEN.?BUNDESLIGA", L) and not re.search(r"(DFEL|DEFL)\s*2|\b2\.?\s*(LIGA|BL)", L):
        return "dfel"
    return None


def deb_satz(gebuehren, stufe, system, rolle):
    """Wie debSatz() in mitglieder.js (ohne die Regel fuer mehrere Spiele
    am Tag - die kennt nur die Abrechnung, sie sieht alle eigenen Spiele)."""
    d = (gebuehren or {}).get("deb") or {}
    tab = d.get(stufe)
    if not tab:
        return None
    n = min(system or 2, 4)
    if n <= 1:
        zwei = tab.get("2er") or {}
        return round(zwei["HSR"] * d.get("allein_faktor", 1.5), 2) if zwei.get("HSR") is not None else None
    satz = tab.get("%der" % n)
    if not satz:
        return None
    r = "LSR" if rolle == "LSR" else "HSR" if (rolle == "HSR" or n <= 2) else None
    return satz.get(r) if r else None


def liga_einordnen(liga):
    L = (liga or "").upper()
    deb = deb_stufe(L)
    if deb is not None:
        return ("deb", deb) if deb else None
    alter = re.search(r"\bU(7|9|11|13|15|17|20)\b", L)
    if alter:
        stufe = ("RL" if re.search(r"\bRL[A-Z]?\b|REGIONAL", L) else
                 "LL" if re.search(r"\bLL\b|LANDES", L) else
                 "BL" if re.search(r"\bBL\b|\bBZL?\b|BEZIRK", L) else "")
        return ("U" + alter.group(1), stufe)
    if re.search(r"\bDA\b|AUSWAHL", L):
        return None
    # "DFEL2 Nord": die 2 klebt am Kuerzel, deshalb ohne \b am Ende
    if re.search(r"FRAUEN|DAMEN|DEFL|DFEL", L):
        return ("frauen", "2LIGA" if re.search(r"\b2\b|DEFL|DFEL", L) else "")
    # "Senioren RLW" ist die Regionalliga, nicht ueber SENIOREN die Bezirksliga
    if re.search(r"\bRL[A-Z]?\b|REGIONAL", L):
        return ("senioren", "RL")
    if re.search(r"\bLL\b|LANDES", L):
        return ("senioren", "LL")
    if re.search(r"\bBL\b|\bBZL?\b|BEZIRK|SENIOREN", L):
        return ("senioren", "BL")
    return None


# Was sich aus der App einstellen laesst. Bewusst eine kurze Liste und
# bewusst nur Zahlen: eine vertippte Quell-Adresse legt den ganzen Lauf
# lahm, und Namenslisten sind keine Betriebseinstellung.
BETRIEB_ERLAUBT = ("vorlauf_minuten", "spieldauer_minuten", "vergangene_tage")


def betrieb_ueberschreiben(cfg):
    """Abweichungen aus der Tabelle betrieb_einstellungen in cfg einsetzen.

    config.json bleibt die Vorgabe - eine leere Tabelle heisst "es gilt
    die Datei". Angenommen wird nur, was in BETRIEB_ERLAUBT steht; alles
    andere wird gemeldet und uebersprungen, damit eine Zeile in der
    Datenbank nicht die Quell-Adresse verbiegen kann.
    """
    try:
        zeilen = tabelle_laden(cfg, "betrieb_einstellungen?select=schluessel,wert")
    except Exception as e:
        print("  ! Betriebseinstellungen nicht geladen (%s) - es gilt config.json."
              % str(e)[:80], file=sys.stderr)
        return 0
    gesetzt = []
    for z in zeilen:
        k = (z.get("schluessel") or "").strip()
        if z.get("wert") is None:
            continue
        if k not in BETRIEB_ERLAUBT:
            print("  ! Betriebseinstellung '%s' ist nicht einstellbar - uebersprungen." % k,
                  file=sys.stderr)
            continue
        try:
            wert = int(round(float(z["wert"])))
        except (TypeError, ValueError):
            print("  ! Betriebseinstellung '%s' ist keine Zahl - uebersprungen." % k,
                  file=sys.stderr)
            continue
        if wert < 0:
            print("  ! Betriebseinstellung '%s' ist negativ - uebersprungen." % k,
                  file=sys.stderr)
            continue
        if cfg.get(k) == wert:
            continue
        gesetzt.append("%s %s statt %s" % (k, wert, cfg.get(k)))
        cfg[k] = wert
    if gesetzt:
        print("Betrieb: %s (aus der Tabelle)." % ", ".join(gesetzt))
    return len(gesetzt)


def gebuehren_ueberschreiben(cfg, gebuehren):
    """Abweichungen aus der Tabelle gebuehren_saetze in die Ordnung
    einsetzen.

    Je Zeile ein Pfad in gebuehren.json ("senioren.RL.HSR") und der neue
    Wert. Die Datei bleibt die Vorgabe - eine leere Tabelle heisst "es
    gilt die Ordnung". Dieselbe Rechnung macht die App in
    gebuehrenAnwenden(); liefe nur eine der beiden Seiten darueber, zeigte
    die Spielseite einen anderen Betrag als die Rechnung.

    Angelegt werden keine neuen Zweige: ein Pfad, den die Datei nicht
    kennt, ist ein Tippfehler und wird gemeldet, nicht stillschweigend
    erfunden.
    """
    if not gebuehren:
        return 0
    try:
        # Seit v74 gehoert jede Zeile zu einer Saison. Fehlt die Spalte
        # noch, kommt die Abfrage leer zurueck - dann wie bisher ohne.
        zeilen = tabelle_laden(cfg, "gebuehren_saetze?select=pfad,wert,saison") \
            or tabelle_laden(cfg, "gebuehren_saetze?select=pfad,wert")
    except Exception as e:
        print("  ! Gebuehrensaetze nicht geladen (%s) - es gilt die Datei."
              % str(e)[:80], file=sys.stderr)
        return 0
    gesetzt = gebuehren_einsetzen(gebuehren, zeilen)
    if gesetzt:
        print("Gebuehren: %d Satz/Saetze aus der Tabelle statt aus der Datei." % gesetzt)
    return gesetzt


def _satz_setzen(ordnung, pfad, wert):
    teile = pfad.split(".")
    ziel = ordnung
    for t in teile[:-1]:
        if not isinstance(ziel, dict) or t not in ziel:
            ziel = None
            break
        ziel = ziel[t]
    if not isinstance(ziel, dict) or teile[-1] not in ziel:
        print("  ! Gebuehrensatz '%s' gibt es in gebuehren.json nicht - uebersprungen."
              % pfad, file=sys.stderr)
        return False
    try:
        ziel[teile[-1]] = float(wert)
    except (TypeError, ValueError):
        print("  ! Gebuehrensatz '%s' ist keine Zahl - uebersprungen." % pfad, file=sys.stderr)
        return False
    return True


def gebuehren_einsetzen(gebuehren, zeilen):
    """Zeilen ohne Saison (vor v74) gelten fuer jedes Spiel und kommen in
    die Ordnung selbst. Zeilen mit Saison kommen in eine eigene Kopie
    unter gebuehren["_saisons"][saison] - gebuehren_fuer() holt sie fuer
    die Spiele dieser Saison. Eine Saison ohne Zeilen rechnet nach der
    Datei: das macht die App in ordnungFuer() genauso."""
    gesetzt = 0
    je = {}
    for z in zeilen or []:
        pfad = (z.get("pfad") or "").strip()
        if not pfad or z.get("wert") is None:
            continue
        if z.get("saison"):
            je.setdefault(z["saison"], []).append((pfad, z["wert"]))
        elif _satz_setzen(gebuehren, pfad, z["wert"]):
            gesetzt += 1
    if je:
        basis = json.dumps({k: v for k, v in gebuehren.items() if k != "_saisons"})
        gebuehren["_saisons"] = {}
        for saison, paare in je.items():
            ordnung = json.loads(basis)
            for pfad, wert in paare:
                if _satz_setzen(ordnung, pfad, wert):
                    gesetzt += 1
            gebuehren["_saisons"][saison] = ordnung
    return gesetzt


def gebuehren_fuer(gebuehren, saison):
    """Die Ordnung, nach der ein Spiel dieser Saison gerechnet wird."""
    return ((gebuehren or {}).get("_saisons") or {}).get(saison) or gebuehren


def grundgebuehr(gebuehren, liga, rolle, system):
    """Spielleitungsgebuehr laut Ordnung oder None, wenn nicht zuzuordnen."""
    if not gebuehren:
        return None
    e = liga_einordnen(liga)
    if not e:
        return None
    klasse, stufe = e
    if klasse == "deb":
        return deb_satz(gebuehren, stufe, system, rolle)
    if klasse == "senioren":
        satz = gebuehren.get("senioren", {}).get(stufe)
    elif klasse == "frauen":
        satz = gebuehren.get("frauen")
    else:
        n = gebuehren.get("nachwuchs", {}).get(klasse)
        if not n:
            return None
        satz = (n.get("RL") if stufe == "RL" else n.get("sonst")) if klasse == "U20" else n
    if not satz:
        return None
    if satz.get("SR_allein") is not None and system <= 1:
        return satz["SR_allein"]
    betrag = satz.get(rolle)
    return betrag if betrag is not None else satz.get("SR")


def zeitzuschlag(gebuehren, anstoss):
    z = (gebuehren or {}).get("zuschlag_zeit")
    if not z:
        return 0
    hm = anstoss.strftime("%H:%M")
    if hm <= z.get("bis_einschliesslich", "00:00") or hm >= z.get("ab_einschliesslich", "99:99"):
        return z.get("prozent", 0)
    return 0


# ------------------------------------------------------------ Personen bilden

def waehle_schreibweise(kandidaten, bevorzugt=frozenset()):
    """Aus mehreren Schreibweisen derselben Person die beste aussuchen:
    eine in der Konfiguration als richtig markierte, sonst mit Komma,
    sonst ohne Klammerzusatz, sonst die haeufigste.

    Bis Fassung 318 kam "ohne Klammer" vor "mit Komma": neben
    "Kaltenbrook, Christian (N)" gewann "Kaltenbrook Christian", und die App
    hielt den Nachnamen fuer den Vornamen. Fehlt das Komma in jeder
    Schreibweise, setzt komma_ergaenzen() es ein - der Slug bleibt
    derselbe, nkey() wirft Satzzeichen ohnehin weg."""
    def rang(paar):
        name, anzahl = paar
        return (name not in bevorzugt, "," not in name, "(" in name, -anzahl, name)
    name = sorted(kandidaten.items(), key=rang)[0][0]
    return name if name in bevorzugt else komma_ergaenzen(name)


def komma_ergaenzen(name):
    """'Kaltenbrook Christian' -> 'Kaltenbrook, Christian'.

    esrw.de schreibt "Nachname, Vorname" und laesst das Komma ab und zu
    weg. Ein Zusatz in Klammern bleibt hinten stehen; ein einzelnes Wort
    bleibt, wie es ist."""
    if "," in name:
        return name
    m = re.match(r"^(.*?)(\s*\([^)]*\))?\s*$", name)
    kern, zusatz = m.group(1).split(), m.group(2) or ""
    if len(kern) < 2:
        return name
    return kern[0] + ", " + " ".join(kern[1:]) + zusatz


def pruefe_konflikte(termine, cfg):
    """Markiert Termine derselben Person, die sich nicht vereinbaren lassen:
    zwei Spiele zur gleichen Zeit, oder zwei Spiele in verschiedenen Hallen,
    bei denen das zweite anfaengt, bevor das erste vorbei sein kann.
    Zwei Spiele hintereinander in derselben Halle sind normal und bekommen
    keinen Hinweis."""
    termine = sorted(termine, key=lambda t: t["anstoss"])
    for a, b in zip(termine, termine[1:]):
        beide_bekannt = bool(a["halle_name"]) and bool(b["halle_name"])
        gleiche_halle = beide_bekannt and a["halle_name"] == b["halle_name"]
        if b["anstoss"] == a["anstoss"]:
            a["hinweis"] = "Gleichzeitig angesetzt: %s" % b["paarung"]
            b["hinweis"] = "Gleichzeitig angesetzt: %s" % a["paarung"]
        # Ist eine der Hallen unbekannt, laesst sich nicht sagen, ob die
        # Anschlusszeit reicht - lieber schweigen als falsch warnen.
        elif beide_bekannt and not gleiche_halle and b["treffpunkt"] < a["ende"]:
            luecke = int((b["anstoss"] - a["anstoss"]).total_seconds() // 60)
            a["hinweis"] = ("Danach %s in %s, nur %d Min bis zum nächsten Bully"
                            % (b["paarung"], b["halle_name"] or "anderer Halle", luecke))
            b["hinweis"] = ("Davor %s in %s, nur %d Min nach dem vorigen Bully"
                            % (a["paarung"], a["halle_name"] or "anderer Halle", luecke))


def _tabelle_fehlt(pfad, e):
    """Eine leere Liste sah aus wie "da ist nichts eingetragen".

    Ein einziger Aussetzer genuegte: manuelle Spiele verschwanden aus
    daten.json und den Feeds, die Korrekturen des Betreibers fielen weg -
    und verarbeite_aenderungen schickte dafuer ein falsches "Abgesetzt"
    oder "Korrektur zurueckgenommen" an die Betroffenen. Danach stand das
    Zerrbild in state.json, und beim naechsten Lauf kippte alles zurueck:
    dieselben Meldungen nochmal, nur umgekehrt. Ein roter Lauf dagegen
    meldet sich von selbst, und der naechste holt es in 15 Minuten nach.
    """
    raise SystemExit("Tabelle %s nicht lesbar (%s) - Abbruch, damit keine halben "
                     "Daten veroeffentlicht werden." % (pfad.split("?")[0], str(e)[:120]))


# Primaerschluessel der Tabellen, die der Lauf liest: zum Blaettern braucht
# es eine eindeutige Reihenfolge, sonst wandern Zeilen zwischen den Seiten
PRIMAER = {
    "angebote": "id", "ankuendigungen": "id", "betrieb_einstellungen": "schluessel", "einsaetze": "id",
    "funktionen": "schluessel", "gebuehren_saetze": "pfad", "gesuche": "id", "hallen_extra": "name",
    "hallen_notizen": "id", "mitfahrt_zusagen": "id", "mitfahrten": "id", "namen_alias": "slug",
    "profile": "id", "push_abos": "id", "push_gesendet": "id", "push_neuladen": "id", "push_test": "id",
    "rechnungen": "id", "rueckmeldungen": "id", "saisons": "saison", "spiel_kennungen": "quelle",
    "spiel_korrekturen": "kennung", "spiel_marken": "user_id,kennung", "spiel_status": "kennung,user_id",
    "spiel_zusammen": "alt", "spiele_archiv": "kennung", "spiele_manuell": "id", "spielkommentare": "id",
    "vereine_adressen": "verein", "vereine_extra": "verein", "vereine_ignoriert": "verein", "wohnorte": "user_id",
    "spiel_berichte": "id", "portal_spiele": "id", "liga_tabellen": "quelle,liga,team", "saison_zahlen": "saison,quelle,liga",
}


def blaetter_pfad(pfad):
    """Der Pfad mit fester Reihenfolge zum Blaettern, oder None, wenn er
    schon selbst eine Grenze setzt (limit=) und so bleiben soll."""
    if re.search(r"[?&]limit=", pfad):
        return None
    if re.search(r"[?&]order=", pfad):
        return pfad
    ordnung = PRIMAER.get(pfad.split("?")[0])
    if not ordnung:
        return pfad
    return pfad + ("&" if "?" in pfad else "?") + "order=" + ordnung


def tabelle_laden(cfg, pfad):
    """Liest eine Supabase-Tabelle - mit dem Service-Schluessel aus dem
    Workflow, sonst mit dem oeffentlichen anon-Schluessel aus
    docs/supabase.json (die Zugriffsregeln erlauben das Lesen).

    Ohne Zugang: leere Liste - so laeuft es beim Arbeiten ohne Supabase.
    Gibt es die Tabelle noch nicht (400/404, ein Schema-Abschnitt fehlt):
    auch leere Liste, mit Hinweis. Bei allem anderen Abbruch; warum, steht
    unten am except."""
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not schluessel:
        sb = lade(os.path.join(cfg["ausgabe_verzeichnis"], "supabase.json"), {}) or {}
        url, schluessel = sb.get("url", ""), sb.get("anon_key", "")
        if sb.get("mock") or not url or not schluessel:
            return []
    # PostgREST gibt je Abfrage hoechstens 1000 Zeilen und kappt still. Bis
    # 1.31 lasen so die Registratur (spiel_kennungen), die Korrekturen und
    # die manuellen Spiele nur die ersten 1000 - ab da haette ein Spiel
    # seine Kennung verlieren koennen.
    seiten = blaetter_pfad(pfad)
    if seiten is None:
        return _tabelle_seite(url, schluessel, pfad)
    alles, ab = [], 0
    while True:
        teil = _tabelle_seite(url, schluessel, seiten + ("&" if "?" in seiten else "?") + "limit=1000&offset=%d" % ab)
        alles.extend(teil)
        if len(teil) < 1000:
            return alles
        ab += 1000


def _tabelle_seite(url, schluessel, pfad):
    try:
        anfrage = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/" + pfad,
            headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel})
        with urllib.request.urlopen(anfrage, timeout=20) as antwort:
            return json.loads(antwort.read().decode("utf-8")) or []
    except urllib.error.HTTPError as e:
        # 400/404: Tabelle oder Spalte fehlt, weil ein Abschnitt aus
        # schema.sql noch nicht eingespielt ist. Das ist ein bekannter
        # Zwischenzustand und keine kaputte Verbindung.
        if e.code in (400, 404):
            print("  ! Tabelle %s gibt es (noch) nicht (%s) - schema.sql schon eingespielt?"
                  % (pfad.split("?")[0], e.code), file=sys.stderr)
            return []
        _tabelle_fehlt(pfad, e)
    except Exception as e:
        _tabelle_fehlt(pfad, e)


# Was jeder fuer seinen Kalender eingestellt hat. Die Feeds werden hier
# gebaut, nicht im Browser - also muss der Workflow die Wuensche kennen.
# Fehlt etwas oder ist die Tabelle nicht lesbar, gilt die Voreinstellung.
KALENDER_STANDARD = {
    "rolle": True,        # "SR · " vor dem Titel
    "binde": True,        # die Rolle als Zeichen (BINDE) statt als Text
    "liga": True,         # "U13 RLB: " vor der Paarung
    "halle": False,       # Halle hinten an den Titel
    "gespann": False,     # Namen der Kollegen hinten an den Titel
    "beginn": "treffpunkt",   # oder "anstoss"
    "alarme": ["-PT1H"],  # Vorlaufzeiten, leer = keine Erinnerung
}

# Eine Dauer nach ISO 8601, nicht mehr: "-PT1H", "-PT90M", "-P1DT2H".
# Das P darf nicht allein stehen, und hinter der Dauer darf nichts kommen.
ALARM_DAUER = re.compile(r"-?P(?=[0-9T])(?:[0-9]+[WD])*(?:T(?:[0-9]+[HMS])+)?")


def kalender_einstellungen(cfg):
    """slug -> Wuensche fuer den eigenen Kalender."""
    # Nicht freigeschaltet: der Name ist selbst gewaehlt und ungeprueft
    zeilen = [z for z in tabelle_laden(cfg, "profile?select=slug,einstellungen,freigeschaltet,admin")
              if z.get("freigeschaltet") or z.get("admin")]
    heraus = {}
    for z in zeilen:
        slug = z.get("slug")
        if not slug:
            continue
        roh = ((z.get("einstellungen") or {}).get("kalender")) or {}
        # Die App legt alle Einstellungen als Text ab (localStorage kennt
        # nur Zeichenketten) - hier kommt also ein JSON-String an.
        if isinstance(roh, str):
            try:
                roh = json.loads(roh)
            except ValueError:
                continue
        if not isinstance(roh, dict):
            continue
        werte = dict(KALENDER_STANDARD)
        for k, v in roh.items():
            if k in werte:
                werte[k] = v
        if not isinstance(werte.get("alarme"), list):
            werte["alarme"] = list(KALENDER_STANDARD["alarme"])
        # Die Vorlaufzeit steht als TRIGGER: unveraendert im Kalender - und
        # sie kommt aus dem Konto, also von aussen. "^-?P" liess alles
        # dahinter durch: mit "-P\r\nATTACH:..." haengt sich jeder beliebige
        # Zeilen in seinen eigenen Feed. Darum die ganze Angabe pruefen und
        # nur Ziffern und die Dauer-Buchstaben zulassen.
        werte["alarme"] = [a for a in werte["alarme"][:4]
                           if isinstance(a, str) and ALARM_DAUER.fullmatch(a)]
        heraus[slug] = werte
    return heraus


# Fassung 352: die Rolle als Binde, wie an den Gespann-Chips der App -
# rot fuer den Hauptschiedsrichter, gestreift fuer alle anderen. Dieselbe
# Tafel steht als KAL_BINDE in docs/app.js (Kalenderdatei mit Abfahrtsalarm).
BINDE = {"HSR": "🟥", "SR": "▦", "LSR": "▦", "(L)SR": "▦"}


def ics_titel(t, einst):
    """Der Titel eines Termins, so wie dieser Kollege ihn haben will."""
    teile = []
    zeichen = ""
    if einst.get("rolle") and t.get("rolle"):
        if einst.get("binde") and t["rolle"] in BINDE:
            zeichen = BINDE[t["rolle"]] + " "
        else:
            teile.append(t["rolle"])
    mitte = t["paarung"]
    if einst.get("liga") and t.get("liga"):
        mitte = "%s: %s" % (t["liga"], mitte)
    teile.append(mitte)
    if einst.get("halle") and t.get("halle_name"):
        teile.append(t["halle_name"])
    if einst.get("gespann") and t.get("gespann_roh"):
        namen = [n.split(",")[0].strip() for n, _r, _s in t["gespann_roh"]]
        if namen:
            teile.append("mit " + ", ".join(namen))
    titel = zeichen + " · ".join(x for x in teile if x)
    k = t.get("korrektur")
    if k and k.get("abgesagt"):
        titel = "ABGESAGT · " + titel
    return titel


def korrekturen_laden(cfg):
    """Korrekturen des Betreibers je Spiel (Tabelle spiel_korrekturen)."""
    zeilen = tabelle_laden(cfg, "spiel_korrekturen?select=kennung,halle,beginn,treffpunkt,hinweis,abgesagt,besetzung,von")
    return {z["kennung"]: z for z in zeilen if z.get("kennung")}


def _zeit(iso):
    """ISO-Zeit aus Supabase (UTC) als Berliner Zeit."""
    d = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return d.astimezone(BERLIN) if BERLIN else d


def tabelle_loeschen(pfad):
    """DELETE in einer Supabase-Tabelle - wie tabelle_schreiben() nur mit
    dem Service-Schluessel aus dem Workflow. pfad traegt den Filter in
    PostgREST-Form; ohne Filter wird nichts geschickt, sonst waere die
    ganze Tabelle weg."""
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if "?" not in pfad or "=" not in pfad.split("?", 1)[1]:
        return False
    if not url or not schluessel:
        return False
    anfrage = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/" + pfad, method="DELETE",
        headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                 "Prefer": "return=minimal"})
    with urllib.request.urlopen(anfrage, timeout=60):
        pass
    return True


def spalte_da(tabelle, spalte):
    """Gibt es die Spalte schon? Nur mit dem Service-Schluessel gefragt.

    Neue Spalten kommen mit schema.sql, das der Betreiber von Hand
    einspielt. Bis dahin wuerde ein Upsert mit dem neuen Feld als Ganzes
    abgelehnt - und mit ihm das ganze Archiv. Also vorher fragen."""
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not schluessel:
        return False
    try:
        anfrage = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/%s?select=%s&limit=1" % (tabelle, spalte),
            headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel})
        with urllib.request.urlopen(anfrage, timeout=20):
            return True
    except urllib.error.HTTPError:
        return False


def tabelle_schreiben(pfad, zeilen):
    """Upsert in eine Supabase-Tabelle - nur mit dem Service-Schluessel aus
    dem Workflow (Secrets). Ohne ihn passiert nichts."""
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not schluessel or not zeilen:
        return False
    for i in range(0, len(zeilen), 200):
        anfrage = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/" + pfad, method="POST",
            data=json.dumps(zeilen[i:i + 200], ensure_ascii=False).encode("utf-8"),
            headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                     "Content-Type": "application/json",
                     "Prefer": "resolution=merge-duplicates,return=minimal"})
        with urllib.request.urlopen(anfrage, timeout=60):
            pass
    return True


# ------------------------------------------------------ Kalender-Ablage
#
# Ein Kalenderabo kann sich nicht anmelden: die Datei liegt offen und ist nur
# durch ihren unratbaren Namen geschuetzt. Bis Fassung 362 lag sie in
# docs/feeds/ - in einem oeffentlichen Repository steht aber jeder Dateiname
# in der Liste, und im Kalender der Name des Kollegen. Der Speicher von
# Supabase gibt eine Datei nur heraus, wenn man ihren Namen kennt: eine Liste
# bekaeme man erst mit einer Regel auf storage.objects, und fuer diesen
# Bucket gibt es keine. Nie eine anlegen, und hier keine Namen ausgeben - das
# Protokoll der Laeufe ist oeffentlich.
KALENDER_ABLAGE = "kalender"


def kalender_datei(zweck):
    """Name der Kalenderdatei. Dieselbe Rechnung steht als feedMarke() in
    docs/app.js; die Pruefwerte stehen in beiden Tests."""
    return tresor.marke(SCHLUESSEL, "kalender:" + zweck) + ".ics"


def _ablage(methode, pfad, daten=None, kopf=None):
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    kopf = dict({"apikey": schluessel, "Authorization": "Bearer " + schluessel}, **(kopf or {}))
    if isinstance(daten, dict):
        daten = json.dumps(daten).encode("utf-8")
        kopf["Content-Type"] = "application/json"
    letzter = None
    for versuch in range(3):
        if versuch:
            time.sleep(2 * versuch)
        try:
            anfrage = urllib.request.Request(url.rstrip("/") + "/storage/v1/" + pfad,
                                             method=methode, data=daten, headers=kopf)
            with urllib.request.urlopen(anfrage, timeout=30) as antwort:
                return json.loads(antwort.read().decode("utf-8") or "null")
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429:
                raise
            letzter = e
        except OSError as e:
            letzter = e
    raise letzter


def kalender_ablegen(dateien):
    """Legt die Kalender ab, {Dateiname: Inhalt}. Hochgeladen wird nur, was
    sich geaendert hat, und was nicht mehr dazugehoert, verschwindet.

    Den Ablageort legt der erste Lauf selbst an. Gibt (geaendert, entfernt)
    zurueck, None ohne Zugang."""
    if not os.environ.get("SUPABASE_URL", "").strip() or not os.environ.get("SUPABASE_SERVICE_KEY", "").strip():
        return None
    try:
        _ablage("GET", "bucket/" + KALENDER_ABLAGE)
    except urllib.error.HTTPError as e:
        if e.code not in (400, 404):
            raise
        _ablage("POST", "bucket", {"id": KALENDER_ABLAGE, "name": KALENDER_ABLAGE, "public": True})
    da = {}
    while True:
        seite = _ablage("POST", "object/list/" + KALENDER_ABLAGE, {
            "prefix": "", "limit": 1000, "offset": len(da), "sortBy": {"column": "name", "order": "asc"}}) or []
        for z in seite:
            da[z["name"]] = str((z.get("metadata") or {}).get("eTag") or "").strip('"')
        if len(seite) < 1000:
            break
    geaendert = 0
    for name, inhalt in sorted(dateien.items()):
        roh = inhalt.encode("utf-8")
        if da.get(name) == hashlib.md5(roh).hexdigest():
            continue
        _ablage("POST", "object/%s/%s" % (KALENDER_ABLAGE, name), roh, {
            "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=300", "x-upsert": "true"})
        geaendert += 1
    weg = sorted(n for n in da if n not in dateien)
    if weg:
        _ablage("DELETE", "object/" + KALENDER_ABLAGE, {"prefixes": weg})
    return geaendert, len(weg)


def kalender_lesbar(name):
    """Holt einen Kalender so, wie ihn ein Handy holt: ohne Anmeldung. Steht
    die Ablage versehentlich auf privat, merkt es sonst nur, wer wartet."""
    url = os.environ["SUPABASE_URL"].strip().rstrip("/")
    with urllib.request.urlopen("%s/storage/v1/object/public/%s/%s" % (url, KALENDER_ABLAGE, name), timeout=30) as a:
        if not a.read(40).startswith(b"BEGIN:VCALENDAR"):
            raise ValueError("Stichprobe ist kein Kalender")


def kalender_veroeffentlichen(dateien):
    """Wie kalender_ablegen(), aber ohne den Lauf abzubrechen: App und Push
    sollen weiterlaufen. Ein Kalender, der still stehenbleibt, schickt
    jemanden zur falschen Zeit in die Halle - deshalb entsteht eine
    kalender_alarm.txt, aus der der Workflow ein Issue macht."""
    try:
        ergebnis = kalender_ablegen(dateien)
        if ergebnis is not None:
            kalender_lesbar(sorted(dateien)[0])
    except Exception as e:
        grund = str(e)[:160]
        if isinstance(e, urllib.error.HTTPError):
            try:
                grund += " " + e.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
        grund = re.sub(r"[0-9a-f]{32}", "<Name>", grund)
        print("  ! Kalender nicht abgelegt: %s" % grund, file=sys.stderr)
        with open(os.path.join(BASIS, "kalender_alarm.txt"), "w", encoding="utf-8") as f:
            f.write("Kalender lassen sich nicht ablegen\n\nDie abonnierten Kalender bleiben auf dem alten Stand, "
                    "bis es wieder geht. Die App selbst ist nicht betroffen.\n\nGrund: %s\n" % grund)
        return False
    if ergebnis is None:
        return False
    text = "%d Kalender in der Ablage, %d geaendert, %d entfernt" % (len(dateien), ergebnis[0], ergebnis[1])
    print(("::notice title=Kalender::" if os.environ.get("GITHUB_ACTIONS") else "") + text)
    return True


# Wer vor Fassung 363 abonniert hat, haengt noch an docs/feeds/. Ein Abo laesst
# sich nicht umleiten, und einfach stehenbleiben darf es nicht: dann faehrt
# jemand zur alten Zeit. Also bis UMZUG_BIS weiter mit aktuellen Spielen, aber
# ohne Namen, danach nur noch mit dem Hinweis, nach UMZUG_AUS sind die Dateien
# weg. Der Hinweis ist eine feste Serie - waere er jeden Tag ein neuer Termin,
# gaebe es jeden Tag 248 geaenderte Dateien. Nach UMZUG_AUS kann das alles weg.
UMZUG_BIS = date(2026, 12, 27)
UMZUG_AUS = date(2027, 3, 31)


def umzugs_kalender(termine, familie, cfg, stand, einst=None):
    noch = []
    if stand.date() <= UMZUG_BIS:
        for t in termine:
            k = dict(t)
            if not familie:
                k["gespann_roh"] = None
                # Der Text nennt, wer dazukam und wer wegfiel
                k["aenderung"] = "Näheres in der App" if t.get("aenderung") else None
                k["beschreibung"] = "Treffpunkt %s Uhr, Bully %s Uhr. Das Gespann steht in der App: www.esrw.app" % (
                    t["treffpunkt"].strftime("%H:%M"), t["anstoss"].strftime("%H:%M"))
            noch.append(k)
    text = ("Dieser Kalender ist umgezogen. " + (
        "Lass dir den neuen Link schicken und lösche dieses Abo." if familie else
        "Öffne www.esrw.app, abonniere dort neu und lösche dieses Abo.")
        + " Spiele stehen hier nur noch bis zum %s." % UMZUG_BIS.strftime("%d.%m.%Y"))
    hinweis = ["BEGIN:VEVENT", "UID:kalender-umzug%s@esrw.app" % ("-familie" if familie else ""),
               "DTSTAMP:20261211T000000Z", "DTSTART;VALUE=DATE:20261211", "DTEND;VALUE=DATE:20261212",
               "RRULE:FREQ=DAILY;UNTIL=%s" % UMZUG_AUS.strftime("%Y%m%d"),
               "SUMMARY:" + escape("Kalender umgezogen: " + ("neuen Link holen" if familie else "in der ESRW App neu abonnieren")),
               "DESCRIPTION:" + escape(text), "URL:https://www.esrw.app/", "TRANSP:TRANSPARENT", "END:VEVENT"]
    ende = "END:VCALENDAR\r\n"
    roh = baue_ics(noch, "Einteilungen (umgezogen)", cfg, stand, einst)
    return roh[:-len(ende)] + "\r\n".join(falte(z) for z in hinweis) + "\r\n" + ende


# --------------------------------------------------- Kennungs-Registratur

def kennungen_laden(cfg, historie):
    """Zu jedem Spiel die Kennung, die es bei der ersten Sichtung bekam.

    Geschluesselt ueber spiel_id() - Zeitstempel und ROHE Begegnung von
    esrw.de, so wie sie auf der Seite steht. Die "paarung" dagegen ist
    unsere Auslegung davon: finde_halle() zerlegt den Text in heim und
    gast, verein_sauber() raeumt auf. Aendern wir daran etwas, aendert
    sich die Paarung - und damit die Kennung jedes betroffenen Spiels.
    Nachgestellt: "U17 I: Herner EV 1b -" (mit Gedankenstrich) ergab vor
    dem Reststrich-Fix "Herner EV 1b -", danach "Herner EV 1b". Das war
    der Reststrich-Vorfall, und er hing an unserem Code, nicht an
    venues.json - das bestimmt nur die Halle, nicht die Paarung.

    Abgedeckt ist damit genau dieser Fall: unsere eigenen Aenderungen an
    Zerlegung und Bereinigung koennen keine Kennung mehr verschieben.
    Nicht abgedeckt ist der andere - schreibt esrw.de den Text selbst
    anders, ist es eine neue Quelle. Das laesst sich nicht trennen: woran
    sollte man ein Spiel sonst wiedererkennen.

    Der volle Zeitstempel, nicht der Tag: am 03.10.2026 steht "U17 I:
    Duesseldorfer EG - ESC Dresden" zweimal auf der Seite. Tagesgenau
    wuerden aus zwei Spielen eines, und aus zwei Abrechnungen eine. Dass
    deshalb eine Verlegung von 18:30 auf 19:00 weiter eine neue Kennung
    gibt, ist der Preis - die ist seltener und faellt auf, eine
    verschmolzene Doppelansetzung nicht.

    Zwei Quellen. Erst die Tabelle: was dort steht, gilt. Dann die
    fortgeschriebene historie.json - ihre "paarung" ist die vom letzten
    Lauf, also genau die Kennung, unter der die Eintraege der Kollegen
    jetzt liegen. Damit wechselt beim ersten Lauf mit dieser Registratur
    kein einziges Spiel die Kennung, und von da an kann es keine
    Aenderung an venues.json mehr.

    Eingefrorene Saisons bleiben aussen vor. Ihre Paarung liegt in
    docs/archiv/ auf der Platte und wird nicht neu gerechnet, ihre
    Kennung ist also schon stabil. Ihre "begegnung" ist ausserdem nur aus
    liga und paarung nachgebaut, nicht die echte - ein Eintrag daraus
    waere schlicht falsch.
    """
    # "merkmal" haelt zu jeder Quelle, woran das Spiel wiederzuerkennen
    # ist - daraus paart kennungen_paaren() Verlegungen.
    reg = {"bekannt": {}, "neu": [], "merkmal": {}, "fortsetzung": {}, "zusammen": {}}
    # Was der Betreiber zusammengefuehrt hat (Schema v55). Ohne das legt
    # der naechste Lauf das Phantom wieder an, und sein Aufraeumen waere
    # umsonst gewesen.
    try:
        for z in tabelle_laden(cfg, "spiel_zusammen?select=alt,neu"):
            if z.get("alt") and z.get("neu"):
                reg["zusammen"][z["alt"]] = z["neu"]
        if reg["zusammen"]:
            print("Zusammengefuehrt: %d Kennung(en) zeigen auf eine andere."
                  % len(reg["zusammen"]))
    except Exception as e:
        print("  ! Zusammenfuehrungen nicht geladen (%s)." % str(e)[:80], file=sys.stderr)
    try:
        zeilen = tabelle_laden(cfg, "spiel_kennungen?select=quelle,kennung,begegnung,beginn")
    except Exception as e:
        # Ohne Registratur rechnet alles weiter wie vorher. Lieber das als
        # ein roter Lauf, der die Kalender nicht erneuert.
        print("  ! Kennungen nicht geladen (%s) - dieser Lauf rechnet ohne."
              % str(e)[:80], file=sys.stderr)
        return None
    for z in zeilen:
        if z.get("quelle") and z.get("kennung"):
            reg["bekannt"][z["quelle"]] = z["kennung"]
            reg["merkmal"][z["quelle"]] = {"begegnung": z.get("begegnung"), "beginn": z.get("beginn")}
    vorher = len(reg["bekannt"])
    for e in (historie or {}).values():
        if e.get("eingefroren") or not e.get("begegnung") or not e.get("beginn"):
            continue
        quelle = spiel_id(e["beginn"], e["begegnung"])
        if quelle in reg["bekannt"]:
            continue
        kennung = e["beginn"] + "|" + e.get("paarung", "")
        reg["bekannt"][quelle] = kennung
        reg["merkmal"][quelle] = {"begegnung": e["begegnung"], "beginn": e["beginn"]}
        reg["neu"].append({"quelle": quelle, "kennung": kennung,
                           "begegnung": e["begegnung"], "beginn": e["beginn"]})
    print("Kennungen: %d aus der Tabelle, %d aus dem Archiv uebernommen."
          % (vorher, len(reg["bekannt"]) - vorher))
    return reg


def _paarungsmerkmal(begegnung, venues):
    """Woran ein Spiel ueber eine Verlegung hinweg zu erkennen ist: Liga
    und Paarung.

    Die Ortsangabe bleibt bewusst draussen. esrw.de schreibt einen
    abweichenden Spielort in den Begegnungstext ("... in Essen !!!");
    finde_halle() trennt ihn ab, bevor Heim und Gast genommen werden. Nur
    deshalb erkennt die Paarung ein Spiel auch dann wieder, wenn allein
    die Halle gewechselt hat - und genau das ist einer der beiden Faelle,
    um die es hier geht.
    """
    _halle, heim, gast, _sicher = finde_halle(begegnung, venues)
    liga = begegnung.split(":", 1)[0].strip() if ":" in begegnung else ""
    return "%s|%s" % (liga, paarung_aus(heim, gast))


def kennungen_paaren(reg, spiele, venues, historie=None, stand=None,
                     fenster_tage=21, frisch_tage=4):
    """Verlegte Spiele wiedererkennen und als Fortsetzung eintragen.

    Ein Spiel, das auf einen anderen Anstoss oder in eine andere Halle
    rutscht, kommt als neue Quelle an (spiel_id haengt am rohen Anstoss
    und am Begegnungstext). Gleichzeitig verschwindet die alte. Diese
    beiden gehoeren zusammen.

    **Kandidat ist nur, was seit dem letzten Lauf verschwunden ist.**
    Das war der Fehler der ersten Fassung: sie nahm jede jemals erfasste
    Quelle. Wird ein Spiel zweimal verlegt (07:30 -> 08:30 -> 09:30),
    stehen beim zweiten Mal zwei alte Zeiten mit demselben Merkmal in der
    Registratur, die Eindeutigkeit scheitert, und es entsteht ein zweites
    Spiel - genau das ist passiert. Eine Zeit, die vor drei Wochen
    zuletzt gesehen wurde, ist kein Kandidat; die ist abgehandelt.
    "zuletzt_gesehen" fuehrt historie.json ohnehin mit.

    Gepaart wird weiter nur bei Eindeutigkeit in beide Richtungen: genau
    ein verschwundenes Spiel zu genau einem neuen, bei gleichem Merkmal
    und hoechstens fenster_tage Abstand. Sonst muesste geraten werden,
    und geraten wird hier nicht - die Folge waere eine Abrechnung am
    falschen Spiel.

    Das Fenster ist nicht beliebig: dieselbe Paarung kann in einer Saison
    ein zweites Mal angesetzt sein. Drei Wochen decken eine Verlegung,
    treffen aber kein Rueckrundenspiel drei Monate spaeter.
    """
    if reg is None:
        return {}
    fenster = timedelta(days=fenster_tage)
    # Was in diesem Lauf wirklich auf der Seite steht. Von Hand angelegte
    # Spiele bleiben draussen, ihre Kennung ist ohnehin stabil ("m:...").
    vorhanden = set()
    for s in spiele:
        if not s.get("manuell"):
            vorhanden.add(spiel_id(s["start"].isoformat(), s["begegnung"]))

    # Kandidaten: zuletzt kuerzlich gesehen, jetzt nicht mehr da.
    # Der Schluessel der Historie IST die Quelle - bei einem schon einmal
    # verlegten Spiel die von damals, waehrend "beginn" die neue Zeit
    # traegt. Beides wird gebraucht: der Schluessel als Kennung, "beginn"
    # fuer das Zeitfenster.
    grenze = (stand.date() - timedelta(days=frisch_tage)).isoformat() if stand else None
    weg = {}
    for quelle, e in (historie or {}).items():
        if quelle in vorhanden or e.get("eingefroren"):
            continue
        if not e.get("begegnung") or not e.get("beginn"):
            continue
        if grenze and (e.get("zuletzt_gesehen") or "") < grenze:
            continue
        try:
            wann = datetime.fromisoformat(e["beginn"])
        except ValueError:
            continue
        weg.setdefault(_paarungsmerkmal(e["begegnung"], venues), []).append((quelle, wann))

    # Heute da, aber unbekannt - die Suchenden.
    paare = []
    for s in spiele:
        if s.get("manuell"):
            continue
        quelle = spiel_id(s["start"].isoformat(), s["begegnung"])
        if quelle in reg["bekannt"]:
            continue
        for alt_quelle, wann in weg.get(_paarungsmerkmal(s["begegnung"], venues), []):
            if abs(wann - s["start"]) <= fenster:
                paare.append((quelle, alt_quelle))

    # Eindeutig in beide Richtungen, sonst nicht. Erst zaehlen, dann
    # entscheiden - so haengt das Ergebnis nicht an der Reihenfolge.
    neu_zahl, alt_zahl = {}, {}
    for neu, alt in paare:
        neu_zahl[neu] = neu_zahl.get(neu, 0) + 1
        alt_zahl[alt] = alt_zahl.get(alt, 0) + 1
    fortsetzung = {}
    for neu, alt in paare:
        if neu_zahl[neu] == 1 and alt_zahl[alt] == 1:
            fortsetzung[neu] = alt
    # Nicht nur zaehlen: der Betreiber soll sehen, worum es geht.
    zweifel = {}
    for neu, alt in paare:
        if neu_zahl[neu] > 1 or alt_zahl[alt] > 1:
            zweifel.setdefault(neu, []).append(alt)
    unklar = len(zweifel)
    reg["zweifel"] = zweifel
    reg["fortsetzung"] = fortsetzung
    if fortsetzung:
        print("%d verlegte(s) Spiel(e) wiedererkannt - gilt als geaendert, nicht als neu."
              % len(fortsetzung))
    if unklar:
        print("  ! %d Spiel(e) koennten verlegt sein, aber nicht eindeutig - bleiben neu "
              "und stehen im Pflege-Bereich." % unklar, file=sys.stderr)
    return fortsetzung


def zweifel_schreiben(reg, uebersicht, historie):
    """Die unklaren Faelle aus der Paarung in die Datenbank.

    Der Pflege-Bereich zeigt sie; der Betreiber entscheidet, ob es
    dasselbe Spiel ist oder zwei. Vorher standen sie nur auf stderr -
    und wurden Wochen spaeter als doppeltes Spiel in der Abrechnung
    sichtbar.
    """
    offen = (reg or {}).get("zweifel") or {}
    if not offen:
        return
    # Beginn, Liga und Paarung des neuen Spiels stehen in der Uebersicht.
    nach_id = {s["id"]: s for s in uebersicht}
    bekannt = (reg.get("bekannt") or {})
    zeilen = []
    for quelle, kandidaten in offen.items():
        kennung = zusammen_fuer(reg, bekannt.get(quelle) or "")
        s = nach_id.get(kennung)
        if not s:
            continue
        liste = []
        for alt in kandidaten:
            alt_kennung = zusammen_fuer(reg, bekannt.get(alt) or "")
            e = (historie or {}).get(alt) or {}
            if alt_kennung and alt_kennung != kennung:
                liste.append({"kennung": alt_kennung, "beginn": e.get("beginn") or ""})
        if not liste:
            continue
        # "erledigt" steht hier bewusst nicht: der Upsert laeuft mit
        # merge-duplicates, und mitgeschickt wuerde es das Haekchen des
        # Betreibers bei jedem Lauf wieder entfernen. Beim Einfuegen
        # greift der Default der Spalte.
        zeilen.append({"kennung": kennung, "beginn": s["anstoss"].isoformat(),
                       "liga": s["liga"] or None, "paarung": s["paarung"],
                       "kandidaten": liste,
                       "geaendert": datetime.now(timezone.utc).isoformat()})
    if zeilen and tabelle_schreiben("spiel_zweifel?on_conflict=kennung", zeilen):
        print("%d Zweifelsfall/-faelle an den Pflege-Bereich gemeldet." % len(zeilen))


_NR_ZEICHEN = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"   # Crockford: ohne I, L, O, U


def spiel_nr(kennung):
    """Die Spiel-ID: zehn Zeichen, 'XXXXX-XXXXX', fest an die Kennung gebunden.

    Die Kennung ist seit der Registratur (v51) eingefroren und eindeutig,
    sieht aber aus wie "Anstoss|Paarung" - zum Nennen, Suchen und
    Weitergeben taugt sie nicht. Die ID ist eine kurze Schreibweise
    derselben Sache: cyrb53 ueber die Kennung, die unteren 50 Bit in
    Crockford-Base32. Gerechnet statt gespeichert - so hat jedes Spiel
    sie sofort, auch jedes archivierte, und docs/app.js (spielNr) kommt
    Zeichen fuer Zeichen auf dasselbe Ergebnis. Doppelte meldet main().

    Ueber UTF-16-Einheiten wie charCodeAt() in JavaScript, sonst wichen
    Kennungen mit Umlauten ab."""
    m = 0xFFFFFFFF
    h1, h2 = 0xDEADBEEF, 0x41C6CE57
    roh = (kennung or "").encode("utf-16-le")
    for i in range(0, len(roh), 2):
        c = roh[i] | (roh[i + 1] << 8)
        h1 = ((h1 ^ c) * 2654435761) & m
        h2 = ((h2 ^ c) * 1597334677) & m
    h1 = ((h1 ^ (h1 >> 16)) * 2246822507) & m
    h1 ^= ((h2 ^ (h2 >> 13)) * 3266489909) & m
    h2 = ((h2 ^ (h2 >> 16)) * 2246822507) & m
    h2 ^= ((h1 ^ (h1 >> 13)) * 3266489909) & m
    wert = ((h2 & 0x1FFFFF) << 32 | h1) & ((1 << 50) - 1)
    z = ""
    for _ in range(10):
        z = _NR_ZEICHEN[wert & 31] + z
        wert >>= 5
    return z[:5] + "-" + z[5:]


def spiel_nr_doppelt(kennungen):
    """Kennungen, deren ID schon eine andere Kennung traegt. Bei 50 Bit
    ist das auf Jahrzehnte nicht zu erwarten - aber pruefen kostet nichts."""
    gesehen, doppelt = {}, []
    for k in sorted(set(kennungen)):
        nr = spiel_nr(k)
        if nr in gesehen and gesehen[nr] != k:
            doppelt.append((nr, gesehen[nr], k))
        gesehen.setdefault(nr, k)
    return doppelt


def zusammen_fuer(reg, kennung):
    """Die Kennung, auf die der Betreiber dieses Spiel gelegt hat.

    Steht sie in spiel_zusammen, ist sie in Wahrheit eine andere - dann
    gilt die andere. Ketten zieht die Funktion in v55 schon beim
    Eintragen gerade, hier reicht ein Schritt.
    """
    if not reg:
        return kennung
    return (reg.get("zusammen") or {}).get(kennung, kennung)


def quelle_fuer(reg, beginn_iso, begegnung):
    """Die Quelle eines Spiels, ueber eine Verlegung hinweg.

    Ist dieses Spiel die Fortsetzung eines verlegten, zaehlt die Quelle
    von damals. Daran haengen Kalender-UID, Aenderungserkennung und
    Historie - sie bleiben damit dieselben, und der Termin wird im Handy
    verschoben statt geloescht und neu angelegt.
    """
    quelle = spiel_id(beginn_iso, begegnung)
    if not reg:
        return quelle
    return (reg.get("fortsetzung") or {}).get(quelle, quelle)


def kennung_lesen(reg, beginn_iso, begegnung, vorschlag):
    """Dieselbe Antwort wie kennung_fuer(), ohne Nebenwirkung.

    kennung_fuer() traegt eine unbekannte Quelle in die Registratur
    ein - richtig beim Bauen der Einteilungen, falsch beim blossen
    Zaehlen: dort laufen auch alte Saisons durch, und die sollen nicht
    als neue Kennungen in der Datenbank landen.
    """
    if not reg:
        return zusammen_fuer(reg, vorschlag)
    quelle = quelle_fuer(reg, beginn_iso, begegnung)
    if quelle in reg["bekannt"]:
        return zusammen_fuer(reg, reg["bekannt"][quelle])
    return zusammen_fuer(reg, vorschlag)


def kennung_fuer(reg, beginn_iso, begegnung, vorschlag):
    """Die gueltige Kennung eines Spiels.

    Steht sie in der Registratur, gilt sie - auch wenn aus beginn|paarung
    heute etwas anderes wuerde. Sonst wird der Vorschlag eingetragen und
    von jetzt an festgehalten.
    """
    if reg is None:
        return vorschlag
    quelle = quelle_fuer(reg, beginn_iso, begegnung)
    if quelle in reg["bekannt"]:
        return zusammen_fuer(reg, reg["bekannt"][quelle])
    reg["bekannt"][quelle] = vorschlag
    reg["neu"].append({"quelle": quelle, "kennung": vorschlag,
                       "begegnung": begegnung, "beginn": beginn_iso})
    return zusammen_fuer(reg, vorschlag)


def kennungen_schreiben(reg):
    if not reg or not reg["neu"]:
        return
    if tabelle_schreiben("spiel_kennungen?on_conflict=quelle", reg["neu"]):
        print("%d Kennung(en) neu festgehalten." % len(reg["neu"]))


def saisons_zeilen(historie, stand):
    """Je Saison ab der Vorsaison: erstes und letztes Spiel und wie viele.
    Fuer die Tabelle saisons (v73) - die App fragt dort, ob eine neue
    Saison angefangen hat und ob der Betreiber sie vorbereitet hat."""
    ab = saison_davor(saison_von(stand))
    je = {}
    for e in historie.values():
        try:
            b = datetime.fromisoformat(e["beginn"])
        except (KeyError, ValueError, TypeError):
            continue
        s = saison_von(b)
        if s < ab:
            continue
        z = je.setdefault(s, {"erstes": b, "letztes": b, "n": 0})
        z["erstes"] = min(z["erstes"], b)
        z["letztes"] = max(z["letztes"], b)
        z["n"] += 1
    zeilen = []
    for s in sorted(je):
        beginn, ende = saison_grenzen(s)
        zeilen.append({"saison": s, "beginn": beginn, "ende": ende,
                       "erstes_spiel": je[s]["erstes"].isoformat(), "letztes_spiel": je[s]["letztes"].isoformat(),
                       "spiele": je[s]["n"], "geaendert": stand.isoformat()})
    return zeilen


def saisons_melden(zeilen):
    """Upsert in saisons. Nur Spalten, die mitkommen, werden ueberschrieben
    - "vorbereitet" vom Betreiber bleibt also stehen."""
    if not zeilen:
        return False
    try:
        return tabelle_schreiben("saisons?on_conflict=saison", zeilen)
    except Exception as e:
        print("  ! Saisons nicht in die Datenbank (%s) - schema.sql v73?" % str(e)[:80], file=sys.stderr)
        return False


def statistik_in_db(stat_je, stand):
    """Die Statistik je Person nach statistik_person (v64). True, wenn es
    geklappt hat - nur dann darf sie aus daten.json heraus."""
    zeilen = [{"slug": slug, "daten": st, "stand": stand.isoformat()}
              for slug, st in stat_je.items() if st]
    if not zeilen:
        return False
    try:
        ok = tabelle_schreiben("statistik_person?on_conflict=slug", zeilen)
    except Exception as e:
        print("  ! Statistik nicht in die Datenbank (%s) - bleibt in daten.json. schema.sql v64?"
              % str(e)[:80], file=sys.stderr)
        return False
    if ok:
        print("Statistik in der Datenbank: %d Personen." % len(zeilen))
    return bool(ok)


def archiv_in_db(historie, uebersicht, personen, stand, kennungen=None):
    """Alle Spiele aller Personen dauerhaft in der Datenbank (spiele_archiv):
    das komplette Archiv plus das aktuelle Datenfenster, je Lauf per Upsert."""
    schluessel_slug = {p["schluessel"]: p["slug"] for p in personen}
    def slug_fuer(name):
        return schluessel_slug.get(personen_schluessel(name)) or slug_aus(name)
    # Bis wann esrw.de das Spiel zeigte (v60). Daran sieht die Pflege, ob
    # es gespielt wurde - siehe paarVerdaechtig() in mitglieder.js.
    mit_gesehen = spalte_da("spiele_archiv", "gesehen_bis")
    zeilen = {}
    for e in historie.values():
        try:
            beginn = datetime.fromisoformat(e["beginn"])
        except (KeyError, ValueError):
            continue
        besetzung = [{"name": n, "rolle": r, "slug": slug_fuer(n)} for n, r in rollen_fuer(e.get("besetzung") or {})]
        # Diese Zeile war die gefaehrlichste: die Archivkennung wurde bei
        # JEDEM Lauf neu aus der Paarung gebaut, und die entsteht jedes Mal
        # frisch aus dem Rohtext (ergaenze_historie). Eine Aenderung an
        # unserer Zerlegung schrieb damit stillschweigend neue Zeilen und
        # liess die alten als Waisen stehen - samt allem, was die Kollegen
        # daran haengen haben. Eingefrorene Saisons tragen ihre Paarung
        # auf der Platte und brauchen das nicht.
        kennung = zusammen_fuer(kennungen, e.get("kennung") or (e["beginn"] + "|" + e.get("paarung", ""))) \
            if e.get("eingefroren") \
            else kennung_fuer(kennungen, e["beginn"], e.get("begegnung", ""),
                              e["beginn"] + "|" + e.get("paarung", ""))
        zeilen[kennung] = {
            "kennung": kennung, "beginn": e["beginn"], "liga": e.get("liga") or None, "paarung": e.get("paarung") or None,
            "halle": e.get("halle") or None, "system": len(besetzung), "besetzung": besetzung,
            "slugs": [b["slug"] for b in besetzung if b["slug"]], "saison": saison_von(beginn), "manuell": False,
            "stand": stand.isoformat()}
        if mit_gesehen:
            zeilen[kennung]["gesehen_bis"] = e.get("zuletzt_gesehen") or None
    for s in uebersicht:
        besetzung = [{"name": b["name"], "rolle": b["rolle"], "slug": b.get("slug") or slug_aus(b["name"])} for b in s["besetzung"]]
        zeilen[s["id"]] = {
            "kennung": s["id"], "beginn": s["anstoss"].isoformat(), "liga": s["liga"] or None, "paarung": s["paarung"],
            "halle": s["halle_name"] or None, "system": s["system"], "besetzung": besetzung,
            "slugs": [b["slug"] for b in besetzung if b["slug"]], "saison": saison_von(s["anstoss"]),
            "manuell": bool(s.get("manuell")), "stand": stand.isoformat()}
        if mit_gesehen:
            # Steht im Datenfenster, also heute auf esrw.de.
            zeilen[s["id"]]["gesehen_bis"] = stand.date().isoformat()
    if tabelle_schreiben("spiele_archiv?on_conflict=kennung", list(zeilen.values())):
        print("Archiv in der Datenbank: %d Spiele." % len(zeilen))
        # Kennung -> (beginn, paarung): archiv_waisen erkennt daran den
        # Nachfolger einer alten Zeile.
        return {k: (z["beginn"], z.get("paarung")) for k, z in zeilen.items()}
    return {}


def betreiber_daten(cfg, venues):
    """Hallen, Vereine, manuelle Spiele und offizielle Hallen-Hinweise aus
    Supabase in venues bzw. die Spielliste einarbeiten."""
    n_hallen = 0
    for z in tabelle_laden(cfg, "hallen_extra?select=name,adresse,lat,lon"):
        if not z.get("name"):
            continue
        slug = "extra-" + slug_aus(z["name"])
        eintrag = {"name": z["name"], "adresse": z.get("adresse") or ""}
        if z.get("lat") is not None and z.get("lon") is not None:
            eintrag["koordinaten"] = [z["lat"], z["lon"]]
        venues["hallen"][slug] = eintrag
        venues["orte"].setdefault(z["name"], slug)
        n_hallen += 1
    nach_name = {h["name"]: s for s, h in venues["hallen"].items()}
    n_vereine = 0
    for z in tabelle_laden(cfg, "vereine_extra?select=verein,halle"):
        slug = nach_name.get(z.get("halle") or "")
        if not slug or not z.get("verein"):
            continue
        venues["vereine"][z["verein"]] = slug
        venues["orte"][z["verein"]] = slug
        n_vereine += 1
    manuell = []
    for z in tabelle_laden(cfg, "spiele_manuell?select=id,beginn,treffpunkt,liga,paarung,halle,hinweis,besetzung"):
        try:
            start = _zeit(z["beginn"])
        except (KeyError, ValueError, TypeError):
            continue
        besetzung = {"HSR": [], "(L)SR": []}
        for b in z.get("besetzung") or []:
            if not b.get("name"):
                continue
            (besetzung["HSR"] if b.get("rolle") == "HSR" else besetzung["(L)SR"]).append(b["name"])
        manuell.append({
            "start": start,
            "begegnung": ("%s: %s" % (z["liga"], z["paarung"])) if z.get("liga") else z.get("paarung", ""),
            "besetzung": besetzung,
            "manuell": {"id": z["id"], "halle": z.get("halle"), "hinweis": z.get("hinweis"),
                        "treffpunkt": z.get("treffpunkt")},
        })
    hinweise = {}
    # "gilt bis" (v90): der Tag selbst zaehlt noch mit. Ohne diese Pruefung
    # stand ein abgelaufener Hinweis weiter in den Kalendern.
    heute = datetime.now(BERLIN).strftime("%Y-%m-%d")
    for z in tabelle_laden(cfg, "hallen_notizen?select=halle,text,gilt_bis&offiziell=eq.true&order=angelegt"):
        if z.get("halle") and z.get("text") and not (z.get("gilt_bis") and str(z["gilt_bis"])[:10] < heute):
            hinweise.setdefault(z["halle"], []).append(z["text"])
    if n_hallen or n_vereine or manuell or hinweise:
        print("Vom Betreiber: %d Hallen, %d Vereine, %d Spiele, %d Hallen-Hinweise."
              % (n_hallen, n_vereine, len(manuell), sum(len(v) for v in hinweise.values())))
    return manuell, hinweise


def _besetzung_form(neu):
    """Aus [{"name":…, "rolle":…}] die Form von esrw.de machen."""
    hsr, lsr = [], []
    for b in neu or []:
        name = (b or {}).get("name")
        if not name:
            continue
        (hsr if (b.get("rolle") == "HSR") else lsr).append(name)
    if not hsr and not lsr:
        return None
    return {"HSR": hsr, "(L)SR": lsr}


def historie_umbesetzen(historie, korrekturen):
    """Eine Gespann-Korrektur gilt auch rueckwirkend.

    esrw.de zeigt nur die naechsten Tage: ein Spiel von gestern wird nie
    wieder frisch gelesen. Ohne diesen Schritt bliebe im Archiv, in der
    Statistik und in der Abrechnung fuer immer das alte Gespann stehen -
    auch bei dem, der gar nicht mehr eingeteilt ist."""
    if not korrekturen:
        return 0
    geaendert = 0
    for eintrag in historie.values():
        k = korrekturen.get(str(eintrag.get("beginn", "")) + "|" + str(eintrag.get("paarung", "")))
        neu = _besetzung_form((k or {}).get("besetzung"))
        if not neu or eintrag.get("besetzung") == neu:
            continue
        eintrag["besetzung"] = neu
        geaendert += 1
    return geaendert


def _besetzung_gleich(a, b):
    """Zwei Besetzungen in der Form von esrw.de; eine fehlende Spalte
    ist eine leere."""
    def form(x):
        x = x or {}
        return (list(x.get("HSR") or []), list(x.get("(L)SR") or []))
    return form(a) == form(b)


def besetzung_korrigieren(spiele, korrekturen, venues, kennungen=None, erledigt=None):
    """Der Betreiber kann das Gespann in der App aendern. Diese Aenderung
    gewinnt gegen esrw.de - in den Feeds, im Push, im Archiv und in der
    Statistik. Sie bleibt, bis er sie auf der Spielseite wieder freigibt
    oder esrw.de dasselbe meldet.

    erledigt (Liste, Fassung 374): sammelt die Kennungen der Korrekturen,
    die nur das Gespann setzen und genau das sagen, was esrw.de ohnehin
    meldet. Die braucht niemand mehr - blieben sie stehen, gewaennen sie
    gegen jede spaetere Aenderung auf esrw.de. So loest sich auch
    "Doch selbst pfeifen" auf, sobald der Lauf es gesehen hat.

    Wird hier gemacht und nicht erst in sammle_personen, damit auch das
    Archiv (historie.json) das richtige Gespann bekommt."""
    if not korrekturen:
        return 0
    geaendert = 0
    for s in spiele:
        if s.get("manuell"):
            continue
        _halle, heim, gast, _sicher = finde_halle(s["begegnung"], venues)
        paarung = paarung_aus(heim, gast)
        # Ueber die Registratur: eine Gespann-Korrektur zeigt auf die
        # Kennung von damals. Die wuerde sonst nicht mehr gefunden, sobald
        # sich die Paarung anders aufloest als bei ihrer Eintragung.
        k = korrekturen.get(kennung_fuer(kennungen, s["start"].isoformat(), s["begegnung"],
                                         s["start"].isoformat() + "|" + paarung))
        neu = (k or {}).get("besetzung")
        if not neu:
            continue
        form = _besetzung_form(neu)
        if not form:
            continue
        if erledigt is not None and k.get("kennung") and not _korrektur_kern(k) \
                and _besetzung_gleich(form, s.get("besetzung")):
            erledigt.append(k["kennung"])
        s["besetzung"] = form
        geaendert += 1
    return geaendert


def sammle_personen(spiele, cfg, venues, jetzt, bevorzugt=frozenset(), gebuehren=None, korrekturen=None, hallen_hinweise=None, kennungen=None):
    vorlauf = timedelta(minutes=cfg["vorlauf_minuten"])
    dauer = timedelta(minutes=cfg["spieldauer_minuten"])
    personen = {}
    uebersicht = []
    hallen_nach_name = {h["name"]: h for h in venues["hallen"].values()}
    hallen_hinweise = hallen_hinweise or {}

    for spiel in spiele:
        halle, heim, gast, sicher, halle_quelle = finde_halle_quelle(spiel["begegnung"], venues)
        liga = spiel["begegnung"].split(":", 1)[0].strip() if ":" in spiel["begegnung"] else ""
        anstoss = spiel["start"]
        paarung = paarung_aus(heim, gast)
        besetzung = rollen_fuer(spiel["besetzung"])
        # quelle_fuer() statt spiel_id(): ist das Spiel die Fortsetzung
        # eines verlegten, behaelt es die Kennung von damals. Daran haengt
        # ueber t["uid"] der Kalendertermin - er wird dann verschoben und
        # nicht geloescht und neu angelegt.
        kennung = quelle_fuer(kennungen, anstoss.isoformat(), spiel["begegnung"])
        # Kennung der App - darauf zeigen Korrekturen und alles, was die
        # Kollegen zu einem Spiel gespeichert haben. Frueher stand hier
        # einfach Beginn|Paarung; damit wanderte die Kennung mit, sobald
        # wir an der Zerlegung des Begegnungstexts etwas aenderten. Die
        # Registratur haelt sie fest.
        app_id = kennung_fuer(kennungen, anstoss.isoformat(), spiel["begegnung"],
                              anstoss.isoformat() + "|" + paarung)
        manuell = spiel.get("manuell")
        if manuell:
            app_id = "m:" + manuell["id"]
            if manuell.get("halle") in hallen_nach_name:
                halle, sicher, halle_quelle = hallen_nach_name[manuell["halle"]], True, "hand"
        korr = (korrekturen or {}).get(app_id)
        if manuell and manuell.get("hinweis") and not korr:
            korr = {"hinweis": manuell["hinweis"]}
        korrektur = None
        if korr:
            korrektur = {"halle": korr.get("halle") or None, "beginn": korr.get("beginn") or None,
                         "treffpunkt": korr.get("treffpunkt") or None, "hinweis": korr.get("hinweis") or None,
                         "abgesagt": bool(korr.get("abgesagt"))}
            if korrektur["halle"] and korrektur["halle"] in hallen_nach_name:
                halle, sicher, halle_quelle = hallen_nach_name[korrektur["halle"]], True, "hand"
            if korrektur["beginn"]:
                try:
                    anstoss = datetime.fromisoformat(korrektur["beginn"].replace("Z", "+00:00")).astimezone(spiel["start"].tzinfo)
                except ValueError:
                    pass
        treffpunkt = anstoss - vorlauf
        if manuell and manuell.get("treffpunkt"):
            try:
                treffpunkt = _zeit(manuell["treffpunkt"]).astimezone(anstoss.tzinfo)
            except ValueError:
                pass
        if korrektur and korrektur["treffpunkt"]:
            try:
                treffpunkt = datetime.fromisoformat(korrektur["treffpunkt"].replace("Z", "+00:00")).astimezone(spiel["start"].tzinfo)
            except ValueError:
                pass
        hinweise_halle = hallen_hinweise.get(halle["name"], []) if halle else []
        ort_hinweis = None if sicher else (ort_hinweis_von(spiel["begegnung"]) or None)

        uebersicht.append({
            "kennung": kennung,
            "id": app_id,
            "manuell": bool(manuell),
            "korrektur": korrektur,
            "anstoss": anstoss,
            "treffpunkt": treffpunkt,
            "liga": liga,
            "paarung": paarung,
            "halle_name": halle["name"] if halle else "",
            "ort": "%s, %s" % (halle["name"], halle["adresse"]) if halle else "",
            "halle_erkannt": sicher,
            "halle_quelle": halle_quelle,
            "ort_hinweis": ort_hinweis,
            "system": len(besetzung),
            "besetzung": [{"name": n, "rolle": r, "schluessel": personen_schluessel(n)}
                          for n, r in besetzung],
            "vergangen": anstoss < jetzt,
        })

        for name, rolle in besetzung:
            schluessel = personen_schluessel(name)
            if not schluessel:
                continue
            eintrag = personen.setdefault(schluessel, {
                "schreibweisen": Counter(), "termine": [], "schluessel": schluessel})
            eintrag["schreibweisen"][name] += 1

            kollegen = [(n, r, personen_schluessel(n)) for n, r in besetzung
                        if personen_schluessel(n) != schluessel]
            zeilen = []
            if korrektur:
                if korrektur["abgesagt"]:
                    zeilen.append("!! ABGESAGT - laut Betreiber findet das Spiel nicht statt !!")
                teile = [t for t in (
                    ("Halle: " + korrektur["halle"]) if korrektur["halle"] else "",
                    ("Bully " + anstoss.strftime("%H:%M") + " Uhr") if korrektur["beginn"] else "",
                    ("Treffpunkt " + treffpunkt.strftime("%H:%M") + " Uhr") if korrektur["treffpunkt"] else "",
                    korrektur["hinweis"] or "") if t]
                if teile:
                    zeilen.append("Korrektur vom Betreiber: " + " · ".join(teile))
                zeilen.append("")
            zeilen += [
                "Rolle: %s (%s)" % (ROLLEN.get(rolle, rolle), rolle),
                "Bully: %s Uhr" % anstoss.strftime("%H:%M"),
                "Treffpunkt: %s Uhr (%d Min vor dem Bully)" % (
                    treffpunkt.strftime("%H:%M"), cfg["vorlauf_minuten"]),
            ]
            if liga:
                zeilen.append("Liga: %s" % liga)
            if halle:
                zeilen += ["Halle: %s" % halle["name"],
                           "Adresse: %s" % halle["adresse"]]
                zeilen += ["Hinweis zur Halle: %s" % hw for hw in hinweise_halle]
            else:
                zeilen.append("!! Halle nicht automatisch erkannt "
                              "- bitte selbst pruefen !!")
            if kollegen:
                zeilen.append("Gespann: %s" % " / ".join(
                    "%s (%s)" % (n, r) if len(besetzung) >= DREIER_SYSTEM_AB else n
                    for n, r, _ in kollegen))
            ordnung = gebuehren_fuer(gebuehren, saison_von(anstoss))
            gebuehr = grundgebuehr(ordnung, liga, rolle, len(besetzung))
            if gebuehr is not None:
                deb = (liga_einordnen(liga) or ("",))[0] == "deb"
                prozent = 0 if deb else zeitzuschlag(ordnung, anstoss)
                if prozent:
                    zeilen.append("Vergütung lt. Ordnung: %d € + %d %% Uhrzeit = %d €"
                                  % (gebuehr, prozent, round(gebuehr * (1 + prozent / 100.0))))
                else:
                    zeilen.append("Vergütung lt. %s: %s €" % ("DEB-Ordnung" if deb else "Ordnung",
                                                              ("%.2f" % gebuehr).replace(".", ",").replace(",00", "")))
            zeilen += ["", "Quelle: %s" % cfg["quelle"]]

            titel = "%s · %s · %s" % (rolle, liga, paarung) if liga \
                else "%s · %s" % (rolle, paarung)
            if korrektur and korrektur["abgesagt"]:
                titel = "ABGESAGT · " + titel

            if manuell:
                zeilen.append("Vom Betreiber angelegt (nicht auf esrw.de)")

            eintrag["termine"].append({
                "kennung": kennung,
                "id": app_id,
                "manuell": bool(manuell),
                "korrektur": korrektur,
                "titel": titel,
                "beschreibung": "\n".join(zeilen),
                "ort": "%s, %s" % (halle["name"], halle["adresse"]) if halle else "",
                "halle_name": halle["name"] if halle else "",
                "koordinaten": halle.get("koordinaten") if halle else None,
                "treffpunkt": treffpunkt,
                "anstoss": anstoss,
                "ende": anstoss + dauer,
                "rolle": rolle,
                "system": len(besetzung),
                "liga": liga,
                "paarung": paarung,
                "halle_erkannt": sicher,
                "halle_quelle": halle_quelle,
                "ort_hinweis": ort_hinweis,
                "gespann_roh": kollegen,
                "vergangen": anstoss < jetzt,
            })

    # Schreibweise, Slug und Kennung je Person festlegen
    slug_von = {}
    for schluessel, eintrag in personen.items():
        eintrag["name"] = waehle_schreibweise(eintrag["schreibweisen"], bevorzugt)
        eintrag["slug"] = slug_aus(eintrag["name"])
        slug_von[schluessel] = (eintrag["name"], eintrag["slug"])

    fertig = []
    for eintrag in personen.values():
        eintrag["termine"].sort(key=lambda t: t["treffpunkt"])
        pruefe_konflikte(eintrag["termine"], cfg)
        for t in eintrag["termine"]:
            t["uid"] = hashlib.sha1(
                ("%s|%s" % (t["kennung"], eintrag["slug"])).encode("utf-8")
            ).hexdigest() + "@esrw.de"
            # Gespann mit der endgueltigen Schreibweise und dem Slug des
            # Kollegen, damit die Webseite darauf verlinken kann
            t["gespann"] = [
                {"name": slug_von.get(k, (n, None))[0], "slug": slug_von.get(k, (n, None))[1],
                 "rolle": r}
                for n, r, k in t.pop("gespann_roh")]
            if t.get("hinweis"):
                t["beschreibung"] = "!! %s !!\n\n%s" % (t["hinweis"], t["beschreibung"])
        fertig.append({
            "slug": eintrag["slug"],
            "name": eintrag["name"],
            "schluessel": eintrag["schluessel"],
            "varianten": sorted(eintrag["schreibweisen"]),
            "termine": eintrag["termine"],
        })
    fertig.sort(key=lambda p: nkey(p["name"]))

    # Gesamtuebersicht mit aufgeloesten Namen
    for s in uebersicht:
        for b in s["besetzung"]:
            name, slug = slug_von.get(b.pop("schluessel"), (b["name"], None))
            b["name"], b["slug"] = name, slug
    uebersicht.sort(key=lambda s: s["anstoss"])
    return fertig, uebersicht


# ---------------------------------------------------------- Aenderungen

def _ohne_rolle(titel):
    """'SR · U13 · A – B' -> 'U13 · A – B'. Die Rolle steht immer vorn."""
    return titel.split(" · ", 1)[1] if " · " in titel else titel


def _rolle_aus(titel):
    return titel.split(" · ", 1)[0] if " · " in titel else ""


def inhalt_hash(titel, ort, treffpunkt_iso, rolle):
    """Fingerabdruck fuer die Aenderungserkennung. Die Rollenbezeichnung
    geht bewusst *nicht* ueber den Titel ein, sondern separat und nur, wenn
    sie eine der heutigen Kennungen ist. Sonst haette die Umstellung von
    '(L)SR' auf 'SR' jedem Kollegen an jeden Termin ein Warnzeichen
    gehaengt, obwohl der ESRW nichts geaendert hat."""
    rolle = rolle if rolle in ROLLEN else ""
    return hashlib.sha1(("%s|%s|%s|%s" % (
        _ohne_rolle(titel), ort, treffpunkt_iso, rolle)).encode("utf-8")).hexdigest()


def gespann_kurz(termin):
    """Das Gespann als kurze Zeile fuers Gedaechtnis: 'HSR:Muster, Max|SR:...'.
    Sortiert, damit eine andere Reihenfolge auf esrw.de nicht als Wechsel
    zaehlt. Der eigene Name steht nicht drin - nur die Kollegen."""
    return "|".join(sorted(
        "%s:%s" % (g.get("rolle") or "?", g.get("name") or "")
        for g in (termin.get("gespann") or []) if g.get("name")))


def _gespann_namen(teile):
    """'HSR:Muster, Max' -> 'Muster, Max (HSR)' - so liest es sich in der App."""
    aus = []
    for t in teile:
        rolle, _, name = t.partition(":")
        aus.append("%s (%s)" % (name, rolle) if rolle and rolle != "?" else name)
    return ", ".join(aus)


def gespann_wechsel(vorher, jetzt):
    """Wer ist raus, wer ist neu dabei? Gibt (raus, rein) als Klartext zurueck.
    Kennt das Gedaechtnis das Gespann noch nicht (erster Lauf nach dem
    Update), wird nichts gemeldet - sonst waere jedes Spiel einmal geaendert."""
    alt = vorher.get("gespann")
    if alt is None:
        return "", ""
    neu = gespann_kurz(jetzt)
    if alt == neu:
        return "", ""
    alte = [t for t in alt.split("|") if t]
    neue = [t for t in neu.split("|") if t]
    raus = [t for t in alte if t not in neue]
    rein = [t for t in neue if t not in alte]
    return _gespann_namen(raus), _gespann_namen(rein)


def aenderungs_details(vorher, jetzt):
    """Was genau sich geaendert hat: Feld, vorher, nachher - fuers Protokoll."""
    details = []
    alt_zeit = (vorher.get("treffpunkt") or "")[11:16]
    neu_zeit = jetzt["treffpunkt"].isoformat()[11:16]
    if alt_zeit and alt_zeit != neu_zeit:
        details.append({"feld": "Treffpunkt", "vorher": alt_zeit + " Uhr", "nachher": neu_zeit + " Uhr"})
    alt_beginn = (vorher.get("beginn") or "")[11:16]
    neu_beginn = jetzt["anstoss"].isoformat()[11:16]
    if alt_beginn and alt_beginn != neu_beginn:
        details.append({"feld": "Bully", "vorher": alt_beginn + " Uhr", "nachher": neu_beginn + " Uhr"})
    alt_tag = (vorher.get("beginn") or "")[:10]
    if alt_tag and alt_tag != jetzt["anstoss"].isoformat()[:10]:
        details.append({"feld": "Datum", "vorher": ".".join(reversed(alt_tag.split("-"))), "nachher": jetzt["anstoss"].strftime("%d.%m.%Y")})
    if vorher.get("ort") and vorher["ort"] != jetzt["ort"]:
        details.append({"feld": "Halle", "vorher": vorher["ort"].split(",")[0], "nachher": (jetzt["ort"] or "unbekannt").split(",")[0]})
    alte_rolle = _rolle_aus(vorher.get("titel", ""))
    neue_rolle = jetzt.get("rolle") or _rolle_aus(jetzt.get("titel", ""))
    if alte_rolle in ROLLEN and neue_rolle in ROLLEN and alte_rolle != neue_rolle:
        details.append({"feld": "Rolle", "vorher": alte_rolle, "nachher": neue_rolle})
    if vorher.get("titel") and _ohne_rolle(vorher["titel"]) != _ohne_rolle(jetzt["titel"]):
        details.append({"feld": "Ansetzung", "vorher": _ohne_rolle(vorher["titel"]), "nachher": _ohne_rolle(jetzt["titel"])})
    raus, rein = gespann_wechsel(vorher, jetzt)
    if raus or rein:
        details.append({"feld": "Gespann", "vorher": raus or "noch offen", "nachher": rein or "niemand mehr"})
    return details


def beschreibe_aenderung(vorher, jetzt):
    """Kurztext, was sich seit dem letzten Lauf geaendert hat."""
    teile = []
    # Verglichen wurde nur die Uhrzeit. Ein Spiel, das von Mittwoch auf
    # Freitag rutscht, aber zur selben Uhrzeit anfaengt, galt damit als
    # "Angaben angepasst" - und das ist die Aenderung, die am meisten
    # zaehlt. Steht ein anderer Tag an, wird er genannt.
    alt_voll = vorher.get("treffpunkt") or ""
    alt_zeit, alt_tag = alt_voll[11:16], alt_voll[:10]
    neu_voll = jetzt["treffpunkt"].isoformat()
    neu_zeit, neu_tag = neu_voll[11:16], neu_voll[:10]
    if alt_tag and alt_tag != neu_tag:
        try:
            teile.append("Termin (vorher %s)" % kurz_datum(datetime.fromisoformat(alt_voll)))
        except ValueError:
            teile.append("Termin (vorher %s %s Uhr)" % (alt_tag, alt_zeit))
    elif alt_zeit and alt_zeit != neu_zeit:
        teile.append("Zeit (vorher %s Uhr)" % alt_zeit)
    if vorher.get("ort") and vorher["ort"] != jetzt["ort"]:
        alte_halle = vorher["ort"].split(",")[0]
        teile.append("Halle (vorher %s)" % alte_halle)
    alte_rolle = _rolle_aus(vorher.get("titel", ""))
    neue_rolle = jetzt.get("rolle") or _rolle_aus(jetzt.get("titel", ""))
    if alte_rolle in ROLLEN and neue_rolle in ROLLEN and alte_rolle != neue_rolle:
        teile.append("Rolle (vorher %s)" % alte_rolle)
    if vorher.get("titel") and _ohne_rolle(vorher["titel"]) != _ohne_rolle(jetzt["titel"]):
        teile.append("Ansetzung")
    raus, rein = gespann_wechsel(vorher, jetzt)
    if raus or rein:
        teile.append("Gespann (vorher %s)" % raus if raus else "Gespann (jetzt mit %s)" % rein)
    return ", ".join(teile) or "Angaben angepasst"


def _alte_markierung(vorher, jetzt, heute):
    """Eine frische Aenderung bleibt MARKIERUNG_TAGE lang sichtbar, auch wenn
    sich in diesem Lauf nichts mehr getan hat. Gibt das Datum zurueck - oder
    None, wenn die Markierung abgelaufen ist."""
    geaendert_am = vorher.get("geaendert_am")
    if not geaendert_am:
        return None
    try:
        alter = (heute - datetime.fromisoformat(geaendert_am).date()).days
    except ValueError:
        return None
    if alter > MARKIERUNG_TAGE:
        return None
    jetzt["aenderung"] = vorher.get("aenderung", "Angaben angepasst")
    return geaendert_am


def _wechsel_text(termin):
    """Kurztext fuer einen reinen Gespannwechsel."""
    raus, rein = termin.get("gespann_wechsel") or ("", "")
    if raus and rein:
        return "Gespann: %s statt %s" % (rein, raus)
    if rein:
        return "Gespann: %s dazu" % rein
    return "Gespann: %s nicht mehr dabei" % raus


def _korrektur_kern(k):
    """Nur was die Korrektur am Termin selbst aendert. Eine reine
    Gespann-Korrektur (Spiel abgeben, Fassung 371) traegt hier lauter leere
    Felder - als Korrektur gezaehlt, meldete sie jedem im Gespann
    "Spiel geaendert (Betreiber)", obwohl sich fuer ihn nur ein Kollege
    geaendert hatte."""
    if not k:
        return None
    kern = {f: k.get(f) for f in ("halle", "beginn", "treffpunkt", "hinweis", "abgesagt") if k.get(f)}
    return kern or None


def verarbeite_aenderungen(personen, alt, stand, eigene_slugs, abgegeben=None):
    """Vergibt SEQUENCE, markiert frische Aenderungen und meldet, was fuer
    die eigenen Namen neu, geaendert oder entfallen ist.

    abgegeben: Kennung -> Slug dessen, der das Gespann in der App geaendert
    hat. Wer sich selbst herausnimmt, braucht dazu keinen Push."""
    abgegeben = abgegeben or {}
    neu_state, neue, geaendert, entfallen = {}, [], [], []
    alle_neu, alle_geaendert, alle_entfallen, alle_gespann = {}, {}, {}, {}
    heute = stand.date()

    for p in personen:
        ist_eigen = p["slug"] in eigene_slugs
        for t in p["termine"]:
            inhalt = inhalt_hash(t["titel"], t["ort"], t["treffpunkt"].isoformat(), t["rolle"])
            vorher = alt.get(t["uid"])
            geaendert_am = None
            t["stempel"] = stand

            # Den alten Fingerabdruck aus den gespeicherten Feldern neu rechnen
            # statt den gespeicherten Wert zu nehmen - so ueberlebt eine
            # Aenderung an der Hash-Formel, ohne dass alles als geaendert gilt.
            # Die Rolle zaehlt nur mit, wenn sie auf beiden Seiten eine der
            # heutigen Kennungen ist; alte Eintraege mit '(L)SR' vergleichen
            # sich sonst nie gleich.
            vorher_inhalt, vergleich = None, inhalt
            if vorher is not None:
                alte_rolle = _rolle_aus(vorher.get("titel", ""))
                if alte_rolle not in ROLLEN:
                    alte_rolle = ""
                    vergleich = inhalt_hash(t["titel"], t["ort"],
                                            t["treffpunkt"].isoformat(), "")
                vorher_inhalt = inhalt_hash(vorher.get("titel", ""), vorher.get("ort", ""),
                                            vorher.get("treffpunkt", ""), alte_rolle)

            korrektur_neu = _korrektur_kern(t.get("korrektur")) != _korrektur_kern(vorher.get("korrektur")) if vorher else False
            raus, rein = gespann_wechsel(vorher, t) if vorher is not None else ("", "")
            t["gespann_wechsel"] = (raus, rein)
            if vorher is None:
                t["sequence"] = 0
                if not t["vergangen"] and alt:
                    alle_neu.setdefault(p["slug"], []).append(t)
                    if ist_eigen:
                        neue.append(t)
            elif vorher_inhalt != vergleich or korrektur_neu:
                t["sequence"] = vorher.get("sequence", 0) + 1
                geaendert_am = heute.isoformat()
                t["aenderung"] = beschreibe_aenderung(vorher, t)
                t["aenderung_details"] = aenderungs_details(vorher, t)
                if korrektur_neu:
                    k = _korrektur_kern(t.get("korrektur")) or {}
                    if k.get("abgesagt"):
                        t["aenderung"] = "Vom Betreiber abgesagt"
                    elif k:
                        t["aenderung"] = "Korrektur vom Betreiber: " + t["aenderung"] + ((" – " + k["hinweis"]) if k.get("hinweis") else "")
                    else:
                        t["aenderung"] = "Korrektur vom Betreiber zurückgenommen: " + t["aenderung"]
                if not t["vergangen"]:
                    alle_geaendert.setdefault(p["slug"], []).append(t)
                    if ist_eigen:
                        geaendert.append(t)
            elif raus or rein:
                # Nur das Gespann hat gewechselt: der Kalender bekommt die neue
                # Beschreibung (SEQUENCE hoch), die App zeigt es unter
                # Aenderungen - aber es gibt keinen Push. Sonst meldet sich das
                # Handy, sobald esrw.de einen Kollegen nachtraegt.
                t["sequence"] = vorher.get("sequence", 0) + 1
                geaendert_am = _alte_markierung(vorher, t, heute)
                if not t["vergangen"]:
                    alle_gespann.setdefault(p["slug"], []).append(t)
            else:
                t["sequence"] = vorher.get("sequence", 0)
                geaendert_am = vorher.get("geaendert_am")
                # Unveraendert: alten Zeitstempel behalten, damit die Datei
                # Byte fuer Byte gleich bleibt.
                try:
                    t["stempel"] = datetime.fromisoformat(vorher["stempel"])
                except (KeyError, TypeError, ValueError):
                    pass
                # Aenderung eine Woche lang sichtbar lassen
                geaendert_am = _alte_markierung(vorher, t, heute)

            neu_state[t["uid"]] = {
                "inhalt": inhalt,
                "sequence": t["sequence"],
                "slug": p["slug"],
                "titel": t["titel"],
                "ort": t["ort"],
                "treffpunkt": t["treffpunkt"].isoformat(),
                "beginn": t["anstoss"].isoformat(),
                "geaendert_am": geaendert_am,
                "aenderung": t.get("aenderung"),
                "stempel": t["stempel"].isoformat(),
                "korrektur": t.get("korrektur") or None,
                "gespann": gespann_kurz(t),
                "id": t.get("id"),
            }

    # Was aus den Daten verschwunden ist und noch in der Zukunft lag, ist eine
    # Absetzung. Aeltere Eintraege fallen nur aus dem Rueckschau-Fenster.
    # Steht das Spiel aber noch bei jemand anderem, findet es statt - nur
    # ohne diese Person (abgegeben, umbesetzt). "Spiel abgesetzt" war dann
    # falsch (Fassung 372).
    noch_da = {e["id"] for e in neu_state.values() if e.get("id")}
    for uid, eintrag in alt.items():
        if uid in neu_state:
            continue
        try:
            beginn = datetime.fromisoformat(eintrag.get("beginn", ""))
        except ValueError:
            continue
        if beginn > stand:
            if eintrag.get("id") and eintrag["id"] in noch_da:
                eintrag = dict(eintrag, weiter=True,
                               selbst=abgegeben.get(eintrag["id"]) == eintrag.get("slug"))
            alle_entfallen.setdefault(eintrag.get("slug", ""), []).append(eintrag)
            if eintrag.get("slug") in eigene_slugs:
                entfallen.append(eintrag)

    # Fuer den Push-Versand (push_senden.py, laeuft im Workflow danach):
    # je Person, was sich getan hat. Liegt nicht in docs/, wird nicht committet.
    push = {}
    for slug in set(alle_neu) | set(alle_geaendert) | set(alle_entfallen) | set(alle_gespann):
        push[slug] = {
            "neu": ["%s Uhr – %s" % (kurz_datum(t["anstoss"]), t["titel"]) for t in alle_neu.get(slug, [])],
            "geaendert": ["%s Uhr – %s (%s)" % (kurz_datum(t["anstoss"]), t["titel"], t.get("aenderung", ""))
                          for t in alle_geaendert.get(slug, [])],
            "entfallen": ["%s Uhr – %s" % (kurz_datum(datetime.fromisoformat(e["beginn"])), e.get("titel", ""))
                          for e in alle_entfallen.get(slug, [])],
            # Strukturiert fuers Protokoll: Kennung und was genau sich geaendert hat
            "details": {
                # selbst (Fassung 374): wer sich mit "Doch selbst pfeifen"
                # wieder eintraegt, braucht dazu keinen Push.
                "neu": [{"kennung": t.get("id"), "text": "%s Uhr – %s" % (kurz_datum(t["anstoss"]), t["titel"]), "halle": t.get("halle_name") or "",
                         "selbst": abgegeben.get(t.get("id")) == slug} for t in alle_neu.get(slug, [])],
                "geaendert": [{"kennung": t.get("id"), "text": "%s Uhr – %s" % (kurz_datum(t["anstoss"]), t["titel"]), "was": t.get("aenderung", ""),
                               "felder": t.get("aenderung_details") or [], "korrektur": bool(_korrektur_kern(t.get("korrektur")))} for t in alle_geaendert.get(slug, [])],
                "entfallen": [{"kennung": e.get("id") or (e.get("beginn", "") + "|" + _ohne_rolle(e.get("titel", "")).split(" · ", 1)[-1]), "text": "%s Uhr – %s" % (kurz_datum(datetime.fromisoformat(e["beginn"])), e.get("titel", "")), "halle": (e.get("ort") or "").split(",")[0],
                               "weiter": bool(e.get("weiter")), "selbst": bool(e.get("selbst"))} for e in alle_entfallen.get(slug, [])],
                # Gespannwechsel stehen nur im Protokoll (App), nicht im Push.
                "gespann": [{"kennung": t.get("id"), "text": "%s Uhr \u2013 %s" % (kurz_datum(t["anstoss"]), t["titel"]),
                             "was": _wechsel_text(t),
                             "felder": [{"feld": "Gespann", "vorher": t["gespann_wechsel"][0] or "noch offen",
                                         "nachher": t["gespann_wechsel"][1] or "niemand mehr"}]}
                            for t in alle_gespann.get(slug, [])],
            },
        }
    schreibe("aenderungen.json", {"stand": stand.isoformat(), "personen": push})

    # Aenderungsprotokoll fuer die Webseite: die letzten 14 Tage, alle Personen
    protokoll_pfad = os.path.join("docs", "protokoll.json")
    protokoll = lade(protokoll_pfad, []) or []
    namen = {p["slug"]: p["name"] for p in personen}
    for slug, a in push.items():
        for art in ("neu", "geaendert", "entfallen"):
            for d in (a.get("details") or {}).get(art, []):
                eintrag = {"stand": stand.isoformat(), "slug": slug, "name": namen.get(slug, slug), "art": art, "text": d["text"], "kennung": d.get("kennung")}
                if art == "geaendert":
                    eintrag["was"] = d.get("was", "")
                    eintrag["felder"] = d.get("felder", [])
                    if d.get("korrektur"):
                        eintrag["quelle"] = "Betreiber"
                elif d.get("halle"):
                    eintrag["halle"] = d["halle"]
                if art == "entfallen" and d.get("weiter"):
                    eintrag["weiter"] = True
                protokoll.append(eintrag)
    grenze = (stand - timedelta(days=14)).isoformat()
    protokoll = [e for e in protokoll if e.get("stand", "") >= grenze][-2000:]
    voll = os.path.join(BASIS, protokoll_pfad)
    # Auch schreiben, wenn nur die Klartextfassung dasteht: so wandert sie
    # beim ersten Lauf mit Schluessel in den Tresor, auch ohne Aenderungen.
    umzug = bool(SCHLUESSEL) and (os.path.exists(voll) or tresor.ist_alt(voll))
    if push or umzug or not (os.path.exists(voll) or os.path.exists(voll + ".bin")):
        schreibe(protokoll_pfad, protokoll)

    return neu_state, neue, geaendert, entfallen


# --------------------------------------------------------------------- Ablauf

def melde(text, titel):
    """Push aufs Handy ueber ntfy.sh - nur wenn NTFY_TOPIC gesetzt ist."""
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic:
        return
    req = urllib.request.Request(
        "https://ntfy.sh/" + topic,
        data=text.encode("utf-8"),
        headers={"Title": titel.encode("utf-8").decode("latin-1", "replace"),
                 "Tags": "ice_hockey", "User-Agent": UA},
    )
    try:
        urllib.request.urlopen(req, timeout=15).read()
    except Exception as e:
        print("Hinweis: ntfy-Benachrichtigung fehlgeschlagen: %s" % e, file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(description="ESRW-Einteilungen als iCalendar-Feeds")
    ap.add_argument("--wer", action="store_true", help="gefundene Personen auflisten")
    ap.add_argument("--dry", action="store_true", help="nichts schreiben, nur anzeigen")
    args = ap.parse_args()

    cfg = lade("config.json")
    cfg.update(lade("config_privat.json", {}))
    betrieb_ueberschreiben(cfg)
    venues = lade("venues.json")
    stand = datetime.now(timezone.utc)

    spiele = parse_seite(hole(cfg["quelle"]))
    if not spiele:
        # Schutz: lieber abbrechen als leere Kalender zu veroeffentlichen und
        # damit allen Kollegen die Termine vom Handy zu loeschen.
        sys.exit("FEHLER: keine Spiele gefunden - hat sich der Seitenaufbau geaendert?")
    aktuell = len(spiele)

    tage = int(cfg.get("vergangene_tage", 0))
    if tage > 0 and cfg.get("quelle_vergangene"):
        grenze = stand - timedelta(days=tage)
        vergangene = [s for s in parse_seite(hole(cfg["quelle_vergangene"]))
                      if s["start"] >= grenze]
        bekannt = {(s["start"], s["begegnung"]) for s in spiele}
        spiele += [s for s in vergangene if (s["start"], s["begegnung"]) not in bekannt]

    print("%d Spiele gefunden (%d aktuell, %d aus den letzten %d Tagen)."
          % (len(spiele), aktuell, len(spiele) - aktuell, tage))

    bevorzugt = aliase_laden(cfg)
    gebuehren = lade(os.path.join(cfg["ausgabe_verzeichnis"], "gebuehren.json"), {})
    gebuehren_ueberschreiben(cfg, gebuehren)
    korrekturen = korrekturen_laden(cfg)
    if korrekturen:
        print("%d Korrektur(en) vom Betreiber." % len(korrekturen))
    manuell, hallen_hinweise = betreiber_daten(cfg, venues)
    spiele += manuell
    # Die Historie wird hier schon gebraucht: aus ihr kommt die
    # Registratur der Kennungen, und die muss stehen, bevor die erste
    # Kennung gebildet wird. Fortgeschrieben wird sie weiter unten.
    historie = lade("historie.json", {})
    kennungen = kennungen_laden(cfg, historie)
    # Erst jetzt, mit der vollstaendigen Spielliste: welche der neuen
    # Spiele sind verlegte alte. Muss vor der ersten Kennung stehen -
    # und vor ergaenze_historie(), denn die Kandidaten kommen aus dem
    # Stand des LETZTEN Laufs ("zuletzt_gesehen").
    kennungen_paaren(kennungen, spiele, venues, historie, stand)
    if kennungen:
        # Das Protokoll dieses Laufs ist oeffentlich: nur Zahlen, keine Spiele
        # und keine Namen (Version 1.71)
        for nr, _a, _b in spiel_nr_doppelt(kennungen["bekannt"].values()):
            print("  ! Spiel-ID %s doppelt" % nr, file=sys.stderr)
    korrektur_erledigt = []
    umbesetzt = besetzung_korrigieren(spiele, korrekturen, venues, kennungen, korrektur_erledigt)
    if umbesetzt:
        print("%d Spiel(e) mit Gespann vom Betreiber." % umbesetzt)
    personen, uebersicht = sammle_personen(spiele, cfg, venues, stand, bevorzugt, gebuehren, korrekturen, hallen_hinweise, kennungen)
    print("%d Personen." % len(personen))
    # Anzeigenamen des Betreibers (v59). Direkt hier, damit jede
    # folgende Datei - Feeds, daten.json, Archiv, Protokoll - denselben
    # Namen traegt.
    geaendert_namen = namen_ersetzen(personen, uebersicht, namen_alias_laden(cfg))
    if geaendert_namen:
        print("%d Anzeigename(n) aus der App gesetzt." % geaendert_namen)

    unklar = sorted({t["paarung"] for p in personen for t in p["termine"]
                     if not t["halle_erkannt"]})
    konflikte = [(p["name"], t["hinweis"]) for p in personen for t in p["termine"]
                 if t.get("hinweis") and not t["vergangen"]]
    if konflikte:
        print("  ! %d Termin(e) mit Hinweis auf eine Ueberschneidung." % len(konflikte), file=sys.stderr)

    if args.wer:
        print()
        for p in personen:
            extra = ""
            if len(p["varianten"]) > 1:
                extra = "   [zusammengefasst: %s]" % ", ".join(p["varianten"])
            print("  %-30s %-28s %2d Spiele%s"
                  % (p["name"], p["slug"], len(p["termine"]), extra))
        return

    # Archiv fortschreiben und daraus die Statistik rechnen
    # (historie ist oben geladen - die Registratur brauchte sie zuerst)
    frisch = ergaenze_historie(historie, spiele, venues, stand, kennungen)
    berichtigt = hallen_berichtigen(historie, venues)
    if berichtigt:
        print("%d Spiel(e) im Archiv mit berichtigter Halle." % berichtigt)
    # Von esrw.de abgesetzte Spiele raus, bevor Statistik, Archiv und
    # Datenbank daraus entstehen (Begruendung bei abgesetzte_entfernen).
    # Der Zeitraum, den esrw.de heute vollstaendig zeigt: vom Anfang der
    # Rueckschau (nur, wenn die Seite der vergangenen Einteilungen gelesen
    # wurde) bis zum letzten Spiel der Liste. Von Hand angelegte Spiele
    # zaehlen nicht mit - sie stehen nie auf esrw.de.
    # Nur kommende Spiele: was schon war, nimmt diese Regel nie weg.
    von_esrw = [s for s in spiele if not s.get("manuell")]
    gesehen_lauf = {quelle_fuer(kennungen, s["start"].isoformat(), s["begegnung"]) for s in spiele}
    fenster_von = stand
    fenster_bis = max((s["start"] for s in von_esrw), default=None)
    abgesetzt = abgesetzte_entfernen(historie, gesehen_lauf, fenster_von, fenster_bis)
    if abgesetzt:
        print("%d abgesetzte(s) Spiel(e) aus dem Archiv genommen." % len(abgesetzt))
    # Die Saisons, die der Lauf sieht, in die Tabelle saisons (v73) - vor
    # dem Einfrieren, solange die alte noch in der Arbeitsdatei steht
    saisons_melden(saisons_zeilen(historie, stand))
    # Abgeschlossene Saisons einfrieren (docs/archiv/), Arbeitsdatei bleibt klein
    eingefroren = []
    saison_index = saisonarchiv_einfrieren(historie, personen, stand, kennungen, eingefroren)
    if eingefroren:
        saisons_melden([dict(zip(("saison", "beginn", "ende"), (s,) + saison_grenzen(s)),
                             eingefroren=stand.isoformat()) for s in eingefroren])
    umgezogen = archiv_umschluesseln()
    if umgezogen:
        print("%d Saisondatei(en) auf den Archivschluessel umgestellt." % umgezogen)
    rueck = historie_umbesetzen(historie, korrekturen)
    historie_alle = dict(saisonarchiv_laden())
    historie_alle.update(historie)
    rueck += historie_umbesetzen(historie_alle, korrekturen)
    if rueck:
        print("%d Archiveintrag/-eintraege mit dem Gespann vom Betreiber." % rueck)
    stats, saison = statistik_aus_historie(historie_alle, stand, kennungen)
    nachgetragen = ergaenze_ehemalige(personen, stats, bevorzugt)
    if nachgetragen:
        print("%d Kollege(n) ohne aktuelles Spiel aus dem Archiv nachgetragen." % nachgetragen)
    print("Archiv: %d Spiele insgesamt (%d neu, %d in Saison-Dateien), Saison %s."
          % (len(historie_alle), frisch, len(historie_alle) - len(historie), saison))

    geschrieben = {}
    try:
        geschrieben = archiv_in_db(historie_alle, uebersicht, personen, stand, kennungen) or {}
    except Exception as e:
        print("  ! Archiv nicht in die Datenbank geschrieben: %s" % str(e)[:120], file=sys.stderr)
    # Waisen im Archiv: Zeilen, die dieser Lauf nicht mehr schreibt. Ein
    # Fehler hier darf den Lauf nicht abbrechen - tabelle_laden bricht
    # mit SystemExit ab, deshalb auch das.
    try:
        weg, bleiben = archiv_waisen(cfg, geschrieben, saison_von(stand))
        if weg or bleiben:
            print("Archiv aufgeraeumt: %d alte Zeile(n) geloescht, %d mit Eintraegen fuer die Pflege behalten."
                  % (weg, bleiben))
    except (Exception, SystemExit) as e:
        print("  ! Archiv nicht aufgeraeumt: %s" % str(e)[:120], file=sys.stderr)
    if abgesetzt:
        try:
            print("Abgesetzte Spiele in der Datenbank geloescht: %d." % abgesetzte_aus_db(abgesetzt, kennungen))
        except Exception as e:
            print("  ! Abgesetzte Spiele nicht aus der Datenbank geloescht: %s" % str(e)[:120], file=sys.stderr)

    try:
        zweifel_schreiben(kennungen, uebersicht, historie_alle)
    except Exception as e:
        print("  ! Zweifelsfaelle nicht gemeldet: %s" % str(e)[:120], file=sys.stderr)

    eigene_slugs = {slug_aus(n) for n in cfg.get("eigene_namen", [])}
    eigene_slugs |= {p["slug"] for p in personen
                     if p["schluessel"] in {personen_schluessel(n)
                                            for n in cfg.get("eigene_namen", [])}}
    alt = lade("state.json", {})
    abgegeben = {k: slug_aus(z["von"]) for k, z in (korrekturen or {}).items()
                 if z.get("besetzung") and z.get("von")}
    neu_state, neue, geaendert, entfallen = verarbeite_aenderungen(
        personen, alt, stand, eigene_slugs, abgegeben)

    markiert = sum(1 for p in personen for t in p["termine"] if t.get("aenderung"))
    if markiert:
        print("%d Termin(e) als geaendert markiert." % markiert)

    if args.dry:
        print("\n--dry: nichts geschrieben. Feeds waeren: %d" % (len(personen) + 1))
        return

    # Erst hinter --dry: ein Probelauf soll keine Kennung festschreiben,
    # die hinterher gilt.
    try:
        kennungen_schreiben(kennungen)
    except Exception as e:
        # Nicht festgehalten heisst nur: beim naechsten Lauf noch einmal
        # versucht. Die Kennungen dieses Laufs stimmen trotzdem, sie kamen
        # aus derselben Historie.
        print("  ! Kennungen nicht festgehalten: %s" % str(e)[:120], file=sys.stderr)

    # Gespann-Korrekturen, die esrw.de eingeholt hat (besetzung_korrigieren).
    # Erst hinter --dry; scheitert es, bleibt die Korrektur einfach stehen.
    import urllib.parse
    for k in korrektur_erledigt:
        try:
            if tabelle_loeschen("spiel_korrekturen?kennung=eq." + urllib.parse.quote(str(k), safe="")):
                print("Eine Gespann-Korrektur erledigt, esrw.de meldet dasselbe.")
        except Exception as e:
            print("  ! Korrektur nicht aufgeloest: %s" % str(e)[:120], file=sys.stderr)

    ziel = os.path.join(BASIS, cfg["ausgabe_verzeichnis"])
    feeds = os.path.join(ziel, "feeds")
    os.makedirs(feeds, exist_ok=True)

    # Ein Kalender kann nicht entschluesseln - deshalb bekommen die
    # Kalenderdateien mit Schluessel unratbare Namen (wie die privaten
    # Adressen bei Google Kalender). Die App rechnet denselben Namen aus.
    def feed_name(zweck, slug):
        return (tresor.marke(SCHLUESSEL, "feed:" + zweck) if SCHLUESSEL else slug) + ".ics"

    # Feeds, die es nicht mehr gibt, entfernen - sonst bleiben veraltete
    # Kalender fuer Leute stehen, die gar nicht mehr eingeteilt werden.
    gewollt = ({feed_name(p["slug"], p["slug"]) for p in personen}
               | {feed_name("familie:" + p["slug"], p["slug"] + "-familie") for p in personen})
    # Mit Schluessel stehen hier nur noch die Uebergangskalender
    if SCHLUESSEL and stand.date() > UMZUG_AUS:
        gewollt = set()

    def feed_schreiben(zweck, slug, inhalt):
        name = feed_name(zweck, slug)
        if name in gewollt:
            with open(os.path.join(feeds, name), "w", encoding="utf-8", newline="") as f:
                f.write(inhalt)

    for datei in os.listdir(feeds):
        if datei.endswith(".ics") and datei not in gewollt:
            os.remove(os.path.join(feeds, datei))

    muster = cfg.get("kalender_name_muster", "ESRW – {name}")
    wuensche = kalender_einstellungen(cfg)
    ablage = {}
    for p in personen:
        eigener = baue_ics(p["termine"], muster.format(name=p["name"]), cfg, stand, wuensche.get(p["slug"]))
        feed_schreiben(p["slug"], p["slug"], eigener if not SCHLUESSEL else
                       umzugs_kalender(p["termine"], False, cfg, stand,
                                       dict(wuensche.get(p["slug"]) or KALENDER_STANDARD, gespann=False)))
        # Fuer die Familie (Fassung 324): nur wann und wo - keine Liga,
        # keine Paarung, kein Gespann, keine Aenderungstexte (die nennen
        # Namen), keine Erinnerungen. Eigene UIDs, damit ein Kalender, der
        # beide abonniert, sie nicht fuer dieselben Termine haelt.
        familie = []
        for t in p["termine"]:
            k = dict(t)
            k["uid"] = hashlib.sha1(("familie|" + t["uid"]).encode("utf-8")).hexdigest() + "@esrw.de"
            k["paarung"] = ""
            k["titel"] = "Eishockey: Schiedsrichter-Einsatz"
            k["aenderung"] = None
            k["beschreibung"] = "Treffpunkt %s Uhr, Bully %s Uhr%s." % (
                t["treffpunkt"].strftime("%H:%M"), t["anstoss"].strftime("%H:%M"),
                (" in " + t["halle_name"]) if t.get("halle_name") else "")
            familie.append(k)
        vorname = (p["name"].split(",")[1] if "," in p["name"] else p["name"]).strip().split(" ")[0]
        ohne_wecker = dict(KALENDER_STANDARD, alarme=[], beginn="treffpunkt")
        fuer_familie = baue_ics(familie, "Eishockey-Termine von %s" % vorname, cfg, stand, ohne_wecker)
        feed_schreiben("familie:" + p["slug"], p["slug"] + "-familie", fuer_familie if not SCHLUESSEL else
                       umzugs_kalender(familie, True, cfg, stand, ohne_wecker))
        if SCHLUESSEL:
            ablage[kalender_datei(p["slug"])] = eigener
            ablage[kalender_datei("familie:" + p["slug"])] = fuer_familie
    # Einen Kalender mit den Spielen aller Kollegen gibt es seit Fassung 363
    # nicht mehr, auch nicht unter unratbarem Namen (Vorgabe des Betreibers).
    if ablage:
        kalender_veroeffentlichen(ablage)
    gesehen = {t["kennung"] for p in personen for t in p["termine"]}

    name_von = {p["schluessel"]: p["name"] for p in personen}
    slug_von_schl = {p["schluessel"]: p["slug"] for p in personen}

    def stat_fuer(p):
        s = stats.get(p["schluessel"])
        if not s:
            return None
        return {
            "gesamt": s["gesamt"], "saison": s["saison"],
            "rollen": dict(s["rollen"]),
            "ligen": s["ligen"].most_common(6),
            "hallen": s["hallen"].most_common(6),
            # Fassung 320: mehr fuer die Statistikseite
            "anzahl": {"ligen": len(s["ligen"]), "hallen": len(s["hallen"]),
                       "partner": len(s["partner"])},
            "monate": [s["monate"].get(m, 0) for m in range(1, 13)],
            # Anstoss: vor 12, 12-16, 16-19, ab 19 Uhr
            "stunden": [sum(n for h, n in s["stunden"].items() if a <= h < b)
                        for a, b in ((0, 12), (12, 16), (16, 19), (19, 24))],
            "doppel": sum(1 for n in s["tage"].values() if n >= 2),
            "systeme": {str(k): v for k, v in s["systeme"].items()},
            "vorsaison_bis_heute": s["vorsaison_bis_heute"],
            # Fassung 329: Saeulen dieser Saison, Linie der Vorsaison
            "monate_saison": [s["monate_jetzt"].get(m, 0) for m in range(1, 13)],
            "monate_vorsaison": [s["monate_vor"].get(m, 0) for m in range(1, 13)],
            "wochen": sorted(s["wochen"].items()),
            # Mit Slug (Fassung 320): die Zeile fuehrt zur Seite des Kollegen
            "partner": [(name_von.get(k, s["partner_namen"].get(k, k)), n, slug_von_schl.get(k))
                        for k, n in s["partner"].most_common(5)],
            "je_saison": sorted(s["je_saison"].items()),
            "wochentage": [s["wochentage"].get(i, 0) for i in range(7)],
            "erste": s["erste"], "letzte": s["letzte"],
            # Alle Hallen mit Zahl, fuer die Hallenkarte (Fassung 322)
            "hallen_alle": s["hallen"].most_common(),
            # Alle Ligen, fuer die Abzeichen (Fassung 323)
            "ligen_alle": s["ligen"].most_common(),
            # Fassung 365: die vollste Woche ueberhaupt - "wochen" kennt nur
            # die laufende Saison - und jede Saison fuer sich
            "woche_max": max(s["wochen_alle"].values(), default=0),
            "saisons": {k: {
                "rollen": dict(j["rollen"]),
                "ligen": j["ligen"].most_common(3), "hallen": j["hallen"].most_common(3),
                "partner": [(name_von.get(x, s["partner_namen"].get(x, x)), n) for x, n in j["partner"].most_common(3)],
                "anzahl": {"ligen": len(j["ligen"]), "hallen": len(j["hallen"]), "partner": len(j["partner"])},
                "monate": [j["monate"].get(m, 0) for m in range(1, 13)],
            } for k, j in sorted(s["saisons"].items())},
        }

    # Die Statistik je Person liegt seit Fassung 322 in der Datenbank
    # (statistik_person, v64): dort sieht jeder nur seine eigene, der
    # Betreiber alle. In daten.json - die jeder Freigeschaltete
    # entschluesseln kann - stand sie fuer alle offen. Klappt das
    # Schreiben nicht (Schema noch nicht eingespielt), bleibt sie wie
    # bisher in daten.json, sonst waere die Statistikseite leer.
    stat_je = {p["slug"]: stat_fuer(p) for p in personen}
    stat_in_db = statistik_in_db(stat_je, stand)

    daten = {
        "titel": cfg.get("titel", "Einteilungen"),
        "quelle": cfg["quelle"],
        "vorlauf_minuten": cfg["vorlauf_minuten"],
        # Damit die Pflegeseite den geltenden Wert zeigen kann - config.json
        # liegt nicht unter docs/ und ist fuer die App nicht erreichbar.
        "vergangene_tage": int(cfg.get("vergangene_tage", 0)),
        "spiele_gesamt": len(gesehen),
        "saison": saison,
        "archiv_spiele": len(historie),
        "rollen": ROLLEN,
        "spieldauer_minuten": cfg["spieldauer_minuten"],
        # Koordinaten je Halle - die Webseite schaetzt daraus, wer in der
        # Naehe eines Spiels zu Hause ist (Tauschvorschlaege)
        "adressen": {h["name"]: h.get("adresse", "") for h in venues["hallen"].values()},
        "hallen": {h["name"]: h["koordinaten"] for h in venues["hallen"].values()
                   if h.get("koordinaten")},
        "personen": [{
            "slug": p["slug"],
            "name": p["name"],
            "varianten": p["varianten"],
            "ehemals": p.get("ehemals", False),
            "statistik": None if stat_in_db else stat_je[p["slug"]],
            "spiele": [{
                "beginn": t["anstoss"].isoformat(),
                "treffpunkt": t["treffpunkt"].isoformat(),
                "rolle": t["rolle"],
                "system": t["system"],
                "liga": t["liga"],
                "paarung": t["paarung"],
                "ort": t["ort"],
                "halle": t["halle_name"],
                "koordinaten": t["koordinaten"],
                "gespann": t["gespann"],
                "halle_erkannt": t["halle_erkannt"],
                "halle_quelle": t.get("halle_quelle", ""),
                "ort_hinweis": t.get("ort_hinweis"),
                "vergangen": t["vergangen"],
                "aenderung": t.get("aenderung"),
                "hinweis": t.get("hinweis"),
                "id": t["id"],
                "korrektur": t.get("korrektur"),
                "manuell": t.get("manuell", False),
            } for t in p["termine"]],
        } for p in personen],
        # Gesamtuebersicht: jedes Spiel einmal, fuer den Spielplan nach Tagen
        "spiele": [{
            "beginn": s["anstoss"].isoformat(),
            "treffpunkt": s["treffpunkt"].isoformat(),
            "liga": s["liga"],
            "paarung": s["paarung"],
            "halle": s["halle_name"],
            "ort": s["ort"],
            "halle_erkannt": s["halle_erkannt"],
            "halle_quelle": s.get("halle_quelle", ""),
            "ort_hinweis": s.get("ort_hinweis"),
            "system": s["system"],
            "besetzung": s["besetzung"],
            "vergangen": s["vergangen"],
            "id": s["id"],
            "korrektur": s.get("korrektur"),
            "manuell": s.get("manuell", False),
        } for s in uebersicht],
        "hallen_hinweise": hallen_hinweise,
    }
    schreibe(os.path.join(cfg["ausgabe_verzeichnis"], "daten.json"), daten, indent=1)

    # Saisonliste je Person aus dem Archiv - getrennt von daten.json, weil sie
    # ueber die Saison waechst und nur beim Aufklappen gebraucht wird.
    archiv = {}
    for p in personen:
        s = stats.get(p["schluessel"])
        if s and s["spiele_saison"]:
            archiv[p["slug"]] = sorted(s["spiele_saison"],
                                       key=lambda x: x["beginn"], reverse=True)
    saisons = sorted({e["saison"] for liste in archiv.values() for e in liste} | {i["saison"] for i in saison_index if i.get("saison")}, reverse=True)
    schreibe(os.path.join(cfg["ausgabe_verzeichnis"], "archiv.json"),
             {"saison": saison, "saisons": saisons, "personen": archiv,
              "dateien": {i["saison"]: i["datei"] for i in saison_index if i.get("saison")}},
             separators=(",", ":"))

    # Der Zeitpunkt des Laufs steht bewusst in einer eigenen, winzigen Datei.
    # Sonst gaebe es allein deswegen bei jedem Lauf eine Aenderung an der
    # grossen daten.json - und damit alle 30 Minuten einen Commit.
    # "marken": Fingerabdruecke der grossen Dateien. Die App laedt sie nur
    # neu, wenn sich der Abdruck aendert - stand.json selbst ist winzig.
    marken = {}
    for name in ("daten.json", "archiv.json", "protokoll.json"):
        m = tresor.datei_marke(os.path.join(ziel, name))
        if m:
            marken[name] = m
    # Die eingefrorenen Saisons aendern sich fast nie - mit Marke holt die
    # App sie einmal und dann aus dem Zwischenspeicher, statt bei jedem
    # Blick ins Archiv alle Jahre neu zu laden. Name wie in archiv.json
    # ("dateien"): archiv/2025-26.json.
    for i in (saison_index or []):
        name = i.get("datei")
        if name:
            m = tresor.datei_marke(os.path.join(ziel, *name.split("/")))
            if m:
                marken[name] = m
    with open(os.path.join(ziel, "stand.json"), "w", encoding="utf-8") as f:
        json.dump({"stand": stand.isoformat(), "personen": len(personen),
                   "spiele": len(gesehen), "archiv": len(historie),
                   "marken": marken},
                  f, ensure_ascii=False)

    schreibe("historie.json", historie)
    schreibe("state.json", neu_state)

    print("\n%d Feeds geschrieben nach %s/feeds/."
          % (len(personen) + 1, cfg["ausgabe_verzeichnis"]))
    if unklar:
        print("%d Begegnung(en) ohne erkannte Halle." % len(unklar))

    if neue or geaendert or entfallen:
        teile = []
        if neue:
            teile.append("%d neu" % len(neue))
        if geaendert:
            teile.append("%d geändert" % len(geaendert))
        if entfallen:
            teile.append("%d abgesetzt" % len(entfallen))
        titel = "Einteilung: " + ", ".join(teile)

        # ntfy liest jeder mit, der das Thema kennt: nur die Anzahl
        melde("Einzelheiten in der App: www.esrw.app", titel)
        print("Benachrichtigung: %s." % ", ".join(teile))


if __name__ == "__main__":
    main()
