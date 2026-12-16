#!/usr/bin/env python3
"""Sicherung der hochgeladenen Dateien: Belege, Scans, Fotos (Version 1.55).

sicherung.py sichert die Tabellen, also auch die Eintraege zu jedem Beleg -
aber nicht die Bilder selbst. Die lagen bis 1.54 nur bei Supabase.

Einmal die Woche laedt dieses Skript jede Datei aus jeder Ablage (ausser den
Kalendern, die baut der Lauf ohnehin neu) und packt sie verschluesselt in
Teile. Der Workflow legt sie als Artefakt bei GitHub ab, nicht im
Repository: dort bliebe jede Datei fuer immer in der Geschichte, auch eine,
die ihr Besitzer geloescht hat. Artefakte verschwinden nach 90 Tagen.

Das Repository ist oeffentlich. Deshalb stehen Dateinamen nur im
verschluesselten Teil, und das Protokoll nennt nur Zahlen.

Aufruf:
    python dateien_sichern.py ORDNER              sichern
    python dateien_sichern.py --zurueck ORDNER    Probelauf: was fehlt?
    python dateien_sichern.py --zurueck ORDNER --wirklich
                                                  Fehlendes wieder hochladen

Zurueck: das Artefakt "dateien" aus dem Lauf "Dateien sichern" laden,
entpacken, SICHERUNG_SCHLUESSEL, SUPABASE_URL und SUPABASE_SERVICE_KEY setzen.
Was es bei Supabase noch gibt, wird nie ueberschrieben.
"""
import glob
import io
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile

import sicherung
import tresor

# Kalender sind oeffentlich und entstehen bei jedem Lauf neu, die beiden
# anderen (ablage.py) sind selbst schon Sicherung oder werden neu gerechnet
OHNE = ("kalender", "daten", "sicherungen")
TEIL_BYTES = 40 * 1024 * 1024


def frage(methode, pfad, daten=None, art=None):
    """Roher Aufruf der Ablage bei Supabase, gibt Bytes zurueck."""
    dienst = os.environ["SUPABASE_SERVICE_KEY"].strip()
    kopf = {"apikey": dienst, "Authorization": "Bearer " + dienst}
    if isinstance(daten, dict):
        daten, art = json.dumps(daten).encode("utf-8"), "application/json"
    if art:
        kopf["Content-Type"] = art
    r = urllib.request.Request(os.environ["SUPABASE_URL"].strip().rstrip("/") + "/storage/v1/" + pfad,
                               method=methode, data=daten, headers=kopf)
    with urllib.request.urlopen(r, timeout=120) as a:
        return a.read()


def pfad_url(ablage, name):
    return "object/%s/%s" % (urllib.parse.quote(ablage, safe=""), urllib.parse.quote(name, safe="/"))


def auflisten(ablage, ordner="", holen=frage):
    """Alle Dateien einer Ablage, auch in Unterordnern. Ein Ordner hat in
    der Antwort keine id."""
    raus, ab = [], 0
    while True:
        seite = json.loads(holen("POST", "object/list/" + urllib.parse.quote(ablage, safe=""), {
            "prefix": ordner, "limit": 1000, "offset": ab, "sortBy": {"column": "name", "order": "asc"}}) or b"[]")
        for z in seite:
            name = (ordner + "/" if ordner else "") + z["name"]
            if z.get("id") is None:
                raus += auflisten(ablage, name, holen)
            elif not z["name"].startswith(".empty"):
                raus.append(name)
        if len(seite) < 1000:
            return raus
        ab += 1000


def bestand(holen=frage):
    ablagen = [b["id"] for b in json.loads(holen("GET", "bucket") or b"[]")]
    return [(a, n) for a in sorted(ablagen) if a not in OHNE for n in auflisten(a, "", holen)]


def _packen(teil):
    puffer = io.BytesIO()
    # Ohne Kompression: Bilder und PDF sind es schon, und der Tresor packt
    with zipfile.ZipFile(puffer, "w", zipfile.ZIP_STORED) as z:
        for name, inhalt in teil:
            z.writestr(name, inhalt)
    return puffer.getvalue()


def lesen(pfad, k):
    with open(pfad, "rb") as f:
        roh = tresor.entschluesseln(f.read(), k)
    with zipfile.ZipFile(io.BytesIO(roh)) as z:
        return [(n, z.read(n)) for n in z.namelist()]


def schreiben(ordner, nr, teil, k):
    """Einen Teil schreiben und sofort zuruecklesen: eine Sicherung, die
    sich nicht oeffnen laesst, ist keine."""
    pfad = os.path.join(ordner, "dateien-%03d.bin" % nr)
    with open(pfad, "wb") as f:
        f.write(tresor.verschluesseln(_packen(teil), k))
    if dict(lesen(pfad, k)) != dict(teil):
        raise RuntimeError("Teil %d liest sich anders zurueck" % nr)


def sichern(ordner, k, holen=frage):
    """(Anzahl, Bytes, nicht lesbar)"""
    os.makedirs(ordner, exist_ok=True)
    teil, groesse, nr, anzahl, summe, kaputt = [], 0, 1, 0, 0, 0
    for ablage, name in bestand(holen):
        try:
            inhalt = holen("GET", pfad_url(ablage, name))
        except OSError:            # auch HTTPError: gerade geloescht oder nicht lesbar
            kaputt += 1
            continue
        if teil and groesse + len(inhalt) > TEIL_BYTES:
            schreiben(ordner, nr, teil, k)
            teil, groesse, nr = [], 0, nr + 1
        teil.append((ablage + "/" + name, inhalt))
        groesse += len(inhalt)
        summe += len(inhalt)
        anzahl += 1
    if teil:
        schreiben(ordner, nr, teil, k)
    return anzahl, summe, kaputt


def zurueck(ordner, k, wirklich, holen=frage):
    da = {a + "/" + n for a, n in bestand(holen)}
    teile = sorted(glob.glob(os.path.join(ordner, "dateien-*.bin")))
    if not teile:
        raise SystemExit("In %s liegt keine dateien-*.bin." % ordner)
    gesamt = fehlt = 0
    for pfad in teile:
        for name, inhalt in lesen(pfad, k):
            gesamt += 1
            if name in da:
                continue
            fehlt += 1
            if wirklich:
                ablage, rest = name.split("/", 1)
                holen("POST", pfad_url(ablage, rest), inhalt, mimetypes.guess_type(name)[0] or "application/octet-stream")
    print("%d Dateien in der Sicherung, %d davon fehlten%s." % (
        gesamt, fehlt, " und sind wieder da" if wirklich else ". Probelauf, nichts geschrieben"))
    return fehlt


def melden(zeile):
    """Eine Zeile in datei_sicherung (v93). Fehlt die Tabelle noch, ist die
    Sicherung trotzdem gemacht."""
    dienst = os.environ["SUPABASE_SERVICE_KEY"].strip()
    r = urllib.request.Request(
        os.environ["SUPABASE_URL"].strip().rstrip("/") + "/rest/v1/datei_sicherung", method="POST",
        data=json.dumps(zeile).encode("utf-8"),
        headers={"apikey": dienst, "Authorization": "Bearer " + dienst,
                 "Content-Type": "application/json", "Prefer": "return=minimal"})
    try:
        with urllib.request.urlopen(r, timeout=30):
            return True
    except Exception as e:
        print("Nicht gemeldet (%s) - schema.sql v93 eingespielt?" % str(e)[:100])
        return False


def main(args):
    k = tresor.schluessel_sicherung()
    if not k or not (os.environ.get("SUPABASE_URL") or "").strip() or not (os.environ.get("SUPABASE_SERVICE_KEY") or "").strip():
        print("DATEN_SCHLUESSEL, SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt - nichts getan.")
        return 1
    ordner = [a for a in args if not a.startswith("--")]
    if not ordner:
        raise SystemExit(__doc__)
    if "--zurueck" in args:
        zurueck(ordner[0], k, "--wirklich" in args)
        return 0
    try:
        anzahl, summe, kaputt = sichern(ordner[0], k)
    except Exception as e:
        # Nur die Art des Fehlers: Protokoll und Issue sind oeffentlich, und
        # eine Adresse darin nennt einen Dateinamen
        grund = type(e).__name__ + (" %s" % e.code if isinstance(e, urllib.error.HTTPError) else "")
        melden({"fehler": grund})
        sicherung.alarm("Dateien nicht gesichert",
                        "Belege, Scans und Fotos kamen diese Woche nicht in die Sicherung: %s.\n\nDer naechste Versuch kommt "
                        "in einer Woche, sofort geht es mit Actions -> \"Dateien sichern\" -> Run workflow." % grund)
        return 1
    melden({"dateien": anzahl, "bytes": summe, "fehler": "%d nicht lesbar" % kaputt if kaputt else None})
    print("Gesichert: %d Dateien, %d KB%s." % (anzahl, summe // 1024, ", %d nicht lesbar" % kaputt if kaputt else ""))
    if kaputt:
        sicherung.alarm("Dateien: %d nicht gesichert" % kaputt,
                        "%d Dateien sind gesichert, %d liessen sich nicht lesen." % (anzahl, kaputt))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
