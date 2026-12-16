#!/usr/bin/env python3
"""Die Daten im geschuetzten Speicher von Supabase statt im Repository
(Version 1.73). Das Repository ist oeffentlich: auch verschluesselt soll dort
nichts mehr liegen (Vorgabe des Betreibers vom 15.12.2026).

Zwei Ablagen, beide nicht oeffentlich (schema.sql v97):
  daten         was die App liest, dazu gedaechtnis/ fuer den naechsten Lauf
  sicherungen   die taeglichen Sicherungen; ohne jede Zugriffsregel

Die Skripte selbst arbeiten weiter mit Dateien im Ordner. Davor holt der
Workflow sie hierher, danach legt er sie wieder ab:

    python ablage.py holen                  vor esrw_ical.py
    python ablage.py ablegen                danach
    python ablage.py feeds-holen            vor dem Ausliefern der Seite
    python ablage.py sicherungen-holen      vor sicherung.py (--immer: Probe)
    python ablage.py sicherungen-ablegen    danach

Solange die Dateien noch im Repository liegen, gilt das Repository: geholt
wird dann nichts, nur abgelegt. Im Protokoll stehen nur Zahlen, es ist
oeffentlich.
"""
import datetime
import glob
import hashlib
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

import sicherung

BASIS = os.path.dirname(os.path.abspath(__file__))
DATEN, SICHERUNGEN = "daten", "sicherungen"
# config_privat.json: welche Schreibweisen dieselbe Person sind
GEDAECHTNIS = ("state.json.bin", "historie.json.bin", "config_privat.json")
# Die Uebergangskalender fuer alte Abos (bis 27.12.2026) in einer Datei: der
# Workflow seite.yml legt sie beim Ausliefern dazu
FEEDS = "gedaechtnis/feeds.zip"
# Ohne diese hielte sich der Lauf fuer den ersten ueberhaupt und meldete
# jedes Spiel als neue Einteilung - dann lieber gar kein Lauf.
PFLICHT = ("docs/daten.json.bin",) + GEDAECHTNIS


def sagen(text):
    """Am Lauf sichtbar, auch ohne das Protokoll zu oeffnen. Nur Zahlen."""
    print(("::notice title=Ablage::" if os.environ.get("GITHUB_ACTIONS") else "") + text)


def frage(methode, pfad, daten=None, kopf=None):
    dienst = os.environ["SUPABASE_SERVICE_KEY"].strip()
    kopf = dict({"apikey": dienst, "Authorization": "Bearer " + dienst}, **(kopf or {}))
    if isinstance(daten, dict):
        daten = json.dumps(daten).encode("utf-8")
        kopf["Content-Type"] = "application/json"
    letzter = None
    for versuch in range(4):
        if versuch:
            time.sleep(3 * versuch)
        try:
            r = urllib.request.Request(os.environ["SUPABASE_URL"].strip().rstrip("/") + "/storage/v1/" + pfad,
                                       method=methode, data=daten, headers=kopf)
            with urllib.request.urlopen(r, timeout=60) as a:
                return a.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429:
                raise
            letzter = e
        except OSError as e:
            letzter = e
    raise letzter


def _pfad(ablage, name):
    return "object/%s/%s" % (ablage, urllib.parse.quote(name, safe="/"))


def pruefen(ablage, fragen=frage):
    """Gibt es die Ablage, und ist sie wirklich nicht oeffentlich?"""
    try:
        b = json.loads(fragen("GET", "bucket/" + ablage))
    except urllib.error.HTTPError as e:
        if e.code not in (400, 404):
            raise
        fragen("POST", "bucket", {"id": ablage, "name": ablage, "public": False})
        return
    if b.get("public"):
        raise SystemExit("Die Ablage %s ist oeffentlich - Abbruch, es wird nichts abgelegt." % ablage)


def auflisten(ablage, ordner="", fragen=frage):
    """{Name: MD5}. Ein Ordner hat in der Antwort keine id."""
    raus, ab = {}, 0
    while True:
        seite = json.loads(fragen("POST", "object/list/" + ablage, {
            "prefix": ordner, "limit": 1000, "offset": ab, "sortBy": {"column": "name", "order": "asc"}}) or b"[]")
        for z in seite:
            name = (ordner + "/" if ordner else "") + z["name"]
            if z.get("id") is None:
                raus.update(auflisten(ablage, name, fragen))
            elif not z["name"].startswith(".empty"):
                raus[name] = str((z.get("metadata") or {}).get("eTag") or "").strip('"')
        if len(seite) < 1000:
            return raus
        ab += 1000


def hochladen(ablage, name, roh, fragen=frage):
    fragen("POST", _pfad(ablage, name), roh, {
        "Content-Type": "application/json" if name.endswith(".json") else "application/octet-stream",
        "Cache-Control": "no-cache", "x-upsert": "true"})


def herunterladen(ablage, name, md5, fragen=frage):
    """Mit Gegenprobe: ein Zwischenspeicher unterwegs koennte den Stand vom
    vorigen Lauf liefern, und der Lauf meldete alles seitdem noch einmal."""
    for versuch in range(3):
        roh = fragen("GET", _pfad(ablage, name) + "?t=%d" % int(time.time() * 1000))
        if not md5 or hashlib.md5(roh).hexdigest() == md5:
            return roh
        time.sleep(2)
    raise RuntimeError("Eine Datei kam anders an, als sie in der Ablage liegt")


def ort(name):
    """Name in der Ablage -> Pfad im Ordner"""
    if name.startswith("gedaechtnis/"):
        return name[len("gedaechtnis/"):]
    return "docs/" + name


def oertlich(basis=BASIS):
    """{Name in der Ablage: Pfad}, stand.json zuletzt: sie nennt der App die
    Marken der anderen und darf ihnen nicht vorauseilen."""
    namen = {"gedaechtnis/" + n: n for n in GEDAECHTNIS}
    for n in ("daten.json.bin", "archiv.json.bin", "protokoll.json.bin"):
        namen[n] = "docs/" + n
    for p in sorted(glob.glob(os.path.join(basis, "docs", "archiv", "*.json.bin"))
                    + glob.glob(os.path.join(basis, "docs", "archiv", "index.json"))):
        namen["archiv/" + os.path.basename(p)] = "docs/archiv/" + os.path.basename(p)
    namen["stand.json"] = "docs/stand.json"
    return {n: p for n, p in namen.items() if os.path.exists(os.path.join(basis, p))}


def _schreiben(basis, pfad, roh):
    voll = os.path.join(basis, pfad)
    os.makedirs(os.path.dirname(voll), exist_ok=True)
    with open(voll, "wb") as f:
        f.write(roh)


def holen(basis=BASIS, fragen=frage):
    if any(os.path.exists(os.path.join(basis, p)) for p in PFLICHT):
        fehlt = [p for p in PFLICHT if not os.path.exists(os.path.join(basis, p))]
        if fehlt:
            raise SystemExit("Nur ein Teil der Daten liegt im Ordner - Abbruch.")
        print("Die Daten liegen noch im Repository, es gilt dieser Stand.")
        return 0
    pruefen(DATEN, fragen)
    da = auflisten(DATEN, "", fragen)
    da.pop(FEEDS, None)                 # entsteht in jedem Lauf neu
    fehlt = [p for p in PFLICHT if p not in {ort(n) for n in da}]
    if fehlt:
        raise SystemExit("In der Ablage fehlen %d Dateien, ohne die der Lauf alles neu melden wuerde - Abbruch." % len(fehlt))
    for name, md5 in sorted(da.items()):
        _schreiben(basis, ort(name), herunterladen(DATEN, name, md5, fragen))
    print("%d Dateien geholt." % len(da))
    return len(da)


def feeds_packen(basis=BASIS):
    """Gleicher Inhalt ergibt gleiche Bytes, sonst waere jeder Lauf neu."""
    puffer = io.BytesIO()
    with zipfile.ZipFile(puffer, "w") as z:
        for p in sorted(glob.glob(os.path.join(basis, "docs", "feeds", "*.ics"))):
            eintrag = zipfile.ZipInfo(os.path.basename(p), (2026, 1, 1, 0, 0, 0))
            eintrag.create_system = 3
            with open(p, "rb") as f:
                z.writestr(eintrag, f.read())
    return puffer.getvalue()


def feeds_ablegen(basis=BASIS, fragen=frage):
    roh = feeds_packen(basis)
    if auflisten(DATEN, "gedaechtnis", fragen).get(FEEDS) == hashlib.md5(roh).hexdigest():
        return False
    hochladen(DATEN, FEEDS, roh, fragen)
    return True


def feeds_holen(basis=BASIS, fragen=frage):
    md5 = auflisten(DATEN, "gedaechtnis", fragen).get(FEEDS)
    if md5 is None:
        raise SystemExit("Die Uebergangskalender fehlen in der Ablage - nicht ausliefern.")
    ordner, n = os.path.join(basis, "docs", "feeds"), 0
    os.makedirs(ordner, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(herunterladen(DATEN, FEEDS, md5, fragen))) as z:
        for name in z.namelist():
            if os.path.basename(name) != name or not name.endswith(".ics"):
                raise SystemExit("Unerwarteter Inhalt bei den Kalendern - nicht ausliefern.")
            with open(os.path.join(ordner, name), "wb") as f:
                f.write(z.read(name))
            n += 1
    print("%d Uebergangskalender geholt." % n)
    return n


def ausgabe(name, wert):
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write("%s=%s\n" % (name, "ja" if wert else "nein"))


def ablegen(basis=BASIS, fragen=frage):
    namen = oertlich(basis)
    if any(p not in namen.values() for p in PFLICHT):
        raise SystemExit("Es fehlen Dateien - nichts abgelegt.")
    pruefen(DATEN, fragen)
    da, n = auflisten(DATEN, "", fragen), 0
    for name, pfad in namen.items():
        with open(os.path.join(basis, pfad), "rb") as f:
            roh = f.read()
        if da.get(name) != hashlib.md5(roh).hexdigest():
            hochladen(DATEN, name, roh, fragen)
            n += 1
    sagen("%d Dateien in der Ablage, %d geaendert." % (len(namen), n))
    return n


def sicherungen_holen(basis=BASIS, fragen=frage, immer=False, heute=None):
    """Nur die neueste und die Saisondateien: mehr braucht weder die
    Sicherung noch die Probe. Gibt False zurueck, wenn es die von heute
    schon gibt - dann ist nichts zu tun."""
    heute = heute or datetime.date.today()
    if glob.glob(os.path.join(basis, "sicherungen", "*.json.bin")):
        print("Die Sicherungen liegen noch im Repository.")
        return True
    pruefen(SICHERUNGEN, fragen)
    da = auflisten(SICHERUNGEN, "", fragen)
    if heute.isoformat() + ".json.bin" in da and not immer:
        print("Heute ist schon gesichert.")
        return False
    tage = sorted(n for n in da if "/" not in n)
    wunsch = tage[-1:] + sorted(n for n in da if n.startswith("saisons/"))
    for name in wunsch:
        _schreiben(basis, "sicherungen/" + name, herunterladen(SICHERUNGEN, name, da[name], fragen))
    print("%d Sicherungen geholt." % len(wunsch))
    return True


def sicherungen_ablegen(basis=BASIS, fragen=frage, heute=None, unvollstaendig=False):
    """Fehlen einer Sicherung Tabellen, kommt sie in einen eigenen Ordner:
    sonst gaelte der Tag als gesichert, und niemand versuchte es noch einmal."""
    heute = heute or datetime.date.today()
    ordner = os.path.join(basis, "sicherungen")
    pfade = sorted(glob.glob(os.path.join(ordner, "*.json.bin")) + glob.glob(os.path.join(ordner, "saisons", "*.json.bin")))
    if not pfade:
        print("Keine neue Sicherung.")
        return 0, 0
    pruefen(SICHERUNGEN, fragen)
    da, n = auflisten(SICHERUNGEN, "", fragen), 0
    for p in pfade:
        name = os.path.relpath(p, ordner).replace(os.sep, "/")
        if unvollstaendig and name == heute.isoformat() + ".json.bin":
            name = "unvollstaendig/" + name
        with open(p, "rb") as f:
            roh = f.read()
        if da.get(name) != hashlib.md5(roh).hexdigest():
            hochladen(SICHERUNGEN, name, roh, fragen)
            n += 1
    weg = [x for x in da if not x.startswith("saisons/") and sicherung.abgelaufen(x.split("/")[-1].split(".")[0], heute)]
    if weg:
        fragen("DELETE", "object/" + SICHERUNGEN, {"prefixes": weg})
    sagen("%d Sicherungen abgelegt, %d abgelaufene entfernt." % (n, len(weg)))
    return n, len(weg)


def main():
    was = sys.argv[1] if len(sys.argv) > 1 else ""
    if was not in ("holen", "ablegen", "feeds-holen", "sicherungen-holen", "sicherungen-ablegen"):
        raise SystemExit(__doc__)
    if not (os.environ.get("SUPABASE_URL") or "").strip() or not (os.environ.get("SUPABASE_SERVICE_KEY") or "").strip():
        if was == "feeds-holen" or was == "holen" and not os.path.exists(os.path.join(BASIS, GEDAECHTNIS[0])):
            raise SystemExit("SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt - ohne Daten kein Lauf.")
        print("SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt - keine Ablage.")
        return
    if was == "holen":
        holen()
    elif was == "ablegen":
        ablegen()
        neu = feeds_ablegen()
        sagen("Uebergangskalender %s." % ("geaendert" if neu else "unveraendert"))
        ausgabe("feeds", neu)
    elif was == "feeds-holen":
        feeds_holen()
    elif was == "sicherungen-holen":
        ausgabe("noetig", sicherungen_holen(immer="--immer" in sys.argv))
    else:
        sicherungen_ablegen(unvollstaendig="--unvollstaendig" in sys.argv)


if __name__ == "__main__":
    main()
