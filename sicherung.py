#!/usr/bin/env python3
"""Taegliche Sicherung der Supabase-Datenbank.

Warum: der Free Plan von Supabase sichert nichts. Geht dort etwas kaputt,
oder loescht jemand aus Versehen eine Tabelle, waere alles weg - Einsaetze,
Abrechnungen, Notizen, Kontakte. Also zieht der Workflow einmal am Tag
jede Tabelle und legt sie verschluesselt in sicherungen/ ab. Damit liegt
die Sicherung versioniert bei GitHub und ist nur mit SICHERUNG_SCHLUESSEL
lesbar (bis 1.70 DATEN_SCHLUESSEL) - GitHub selbst sieht Geheimtext.

Dateien im Storage (Belege, Scans, Fotos) sichert dateien_sichern.py
einmal die Woche, getrennt davon.

Die Spielberichte liegen je Saison in sicherungen/saisons/ (Version 1.50).
Fuer den vollen Stand erst die taegliche Datei zurueckspielen, dann jede
Saisondatei - derselbe Befehl, dasselbe Format.

Welche Tabellen es gibt, liest das Skript aus supabase/schema.sql - so
faellt eine neue Tabelle nicht durchs Raster, nur weil hier niemand daran
gedacht hat.

Aufruf:

    python sicherung.py                    Sicherung des Tages schreiben
    python sicherung.py --zeigen DATEI     eine Sicherung lesbar machen
    python sicherung.py --zurueck DATEI    Probelauf: was waere anders?
    python sicherung.py --zurueck DATEI --wirklich [tabelle ...]
                                           zurueckspielen, wirklich

Zum Zurueckspielen gehoert der Kopf dazu, nicht nur der Befehl: es
schreibt in die laufende Datenbank. Darum zeigt der Probelauf erst, was
sich aendern wuerde, und erst "--wirklich" tut es. Ohne Tabellennamen
sind alle gemeint; mit Namen nur die genannten - um eine Zeile zu retten,
muss man nicht alles anfassen.
"""
import datetime
import glob
import io
import json
import os
import re
import sys
import urllib.error
import urllib.request

import tresor

ORDNER = "sicherungen"
SCHEMA = os.path.join("supabase", "schema.sql")
# Der Workflow legt daraus ein Issue an - sonst faellt ein Ausfall erst
# auf, wenn man ihn braucht.
ALARM = os.environ.get("ALARM_DATEI") or "sicherung_alarm.txt"
ALARM_TAGE = 2

# Wie lange welche Sicherung liegen bleibt. Taeglich fuer den letzten Monat,
# danach nur noch die vom Monatsersten - sonst waechst das Repository ewig.
TAGE_TAEGLICH = 35
MONATE_MONATLICH = 24


def tabellen():
    """Alle Tabellen aus dem Schema, in der Reihenfolge ihrer Entstehung."""
    with io.open(SCHEMA, encoding="utf-8") as f:
        text = f.read()
    namen = []
    for n in re.findall(r"create table if not exists public\.([a-z_]+)", text):
        if n not in namen:
            namen.append(n)
    return namen


# Version 1.50: die Spielberichte sind gross und aendern sich nach ein paar
# Tagen nie wieder. Taeglich mitgesichert laege jeder von ihnen nach einem
# Jahr 365-mal in der Geschichte des Repositorys, und mit jeder Saison mehr.
# Deshalb je Saison eine eigene Datei, montags und nur, wenn sich etwas
# geaendert hat; die taegliche Sicherung behaelt Spiel und Endstand. Geht
# die Woche dazwischen verloren, holt der Abruf die Berichte neu: ohne
# bericht_am gelten sie als nie geholt.
# Ein Unterordner, weil hier und in der Probe die alphabetisch letzte Datei
# in sicherungen/ als die neueste gilt.
SAISONS = os.path.join(ORDNER, "saisons")
BERICHTE = "spiel_berichte"


def saison_von(iso):
    """'2026-10-03T18:00:00+00:00' -> '2026-27', zugleich der Dateiname."""
    j = int(iso[:4]) - (0 if int(iso[5:7]) >= 7 else 1)
    return "%d-%02d" % (j, (j + 1) % 100)


def berichte_teilen(zeilen):
    """(Zeilen ohne Bericht, {saison: Zeilen mit Bericht})."""
    schlank, je = [], {}
    for z in zeilen:
        schlank.append({k: v for k, v in z.items() if k not in ("bericht", "bericht_am")})
        if z.get("bericht") is not None:
            je.setdefault(saison_von(z["beginn"]), []).append(z)
    return schlank, {s: sorted(l, key=lambda z: z["id"]) for s, l in je.items()}


def berichte_zusammen(schlank, voll):
    """Gegenstueck zu berichte_teilen(): so liest es die Probe zurueck."""
    je = {z["id"]: z for z in schlank}
    for z in voll:
        je[z["id"]] = dict(je.get(z["id"], {}), **z)
    return list(je.values())


def saisons_sichern(je, heute, k, ordner=None):
    """Schreibt, was fehlt, und montags, was sich geaendert hat."""
    ordner = ordner or SAISONS
    geschrieben = []
    for saison, zeilen in sorted(je.items()):
        pfad = os.path.join(ordner, saison + ".json")
        if os.path.exists(pfad + ".bin"):
            if heute.weekday() != 0:
                continue
            alt = ((tresor.json_lesen(pfad, k, None) or {}).get("tabellen") or {}).get(BERICHTE) or []
            # Was frueher da war und jetzt fehlt, bleibt in der Datei: eine
            # versehentlich geleerte Tabelle darf die Sicherung nicht leeren
            zeilen = sorted(berichte_zusammen(alt, zeilen), key=lambda z: z["id"])
            if zeilen == alt:
                continue
        if not os.path.isdir(ordner):
            os.makedirs(ordner)
        tresor.json_schreiben(pfad, {"stand": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                                     "tabellen": {BERICHTE: zeilen}, "fehler": {}}, k, separators=(",", ":"))
        geschrieben.append(saison)
    return geschrieben


ORDNUNG_VORZUG = ("id", "kennung", "schluessel", "slug", "user_id", "angelegt")


def _ordnung(zeile):
    """Die erste Spalte aus der Vorzugsliste, die es hier wirklich gibt."""
    # Tabellen je Saison und Liga haben keine einzelne eindeutige Spalte
    if "liga" in zeile and "quelle" in zeile and "id" not in zeile:
        return "&order=" + ",".join(s for s in ("saison", "quelle", "liga", "team") if s in zeile)
    for s in ORDNUNG_VORZUG:
        if s in zeile:
            return "&order=" + s
    return ""


def hole(url, schluessel, tabelle):
    """Eine Tabelle vollstaendig, seitenweise - PostgREST liefert hoechstens
    1000 Zeilen auf einmal.

    Mit Range allein liegt die Reihenfolge nicht fest. Aendert sich die
    Tabelle waehrend des Lesens, kommen Zeilen zweimal oder gar nicht - und
    niemand merkt es. Darum: eine Seite blind holen, und erst wenn es mehr
    gibt, von vorn mit einer Sortierspalte, die diese Tabelle hat.
    """
    schritt = 1000

    def seite(von, ordnung):
        req = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/" + tabelle + "?select=*" + ordnung,
            headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                     "Range-Unit": "items", "Range": "%d-%d" % (von, von + schritt - 1)})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8") or "[]")

    erste = seite(0, "")
    if len(erste) < schritt:
        return erste
    ordnung = _ordnung(erste[0])
    if not ordnung:
        print("  ! %s: keine Spalte zum Sortieren gefunden - die Reihenfolge "
              "ueber die Seiten ist nicht gesichert." % tabelle, file=sys.stderr)
    alles, von = [], 0
    while True:
        teil = seite(von, ordnung)
        alles.extend(teil)
        if len(teil) < schritt:
            return alles
        von += schritt


def melden(url, dienst, zeilen):
    """Eine Zeile in sicherung_lauf (Schema v37) - nur Zahlen. Damit steht
    im Adminbereich, ob die Sicherung laeuft, ohne dass jemand ins
    Repository schauen muss. Schlaegt das fehl, ist die Sicherung
    trotzdem geschrieben; also nur melden, nicht abbrechen."""
    daten = json.dumps(zeilen).encode("utf-8")
    req = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/sicherung_lauf", data=daten, method="POST",
        headers={"apikey": dienst, "Authorization": "Bearer " + dienst,
                 "Content-Type": "application/json", "Prefer": "return=minimal"})
    try:
        with urllib.request.urlopen(req, timeout=30):
            return True
    except Exception as e:
        print("Sicherung nicht protokolliert (%s) - Tabelle sicherung_lauf fehlt? schema.sql v37." % str(e)[:120])
        return False


def alarm(titel, text):
    """Eine Zeile Titel, darunter der Rumpf - dasselbe Format wie
    meldung.txt bei neuen Einteilungen."""
    try:
        with io.open(ALARM, "w", encoding="utf-8") as f:
            f.write(titel + "\n" + text + "\n")
    except Exception:
        pass
    print(titel)


def letzter_stand():
    """Datum der neuesten vorhandenen Sicherung, oder None."""
    tage = []
    for pfad in glob.glob(os.path.join(ORDNER, "*.json.bin")):
        try:
            tage.append(datetime.date.fromisoformat(os.path.basename(pfad).split(".")[0]))
        except ValueError:
            continue
    return max(tage) if tage else None


def alarm_pruefen(heute, grund):
    """Schlaegt an, wenn seit ALARM_TAGE keine Sicherung mehr entstanden
    ist. Ein einzelner missglueckter Lauf ist normal (Netz, Wartung bei
    Supabase) - zwei Tage am Stueck sind es nicht."""
    letzte = letzter_stand()
    if letzte is None:
        alarm("Sicherung: noch keine einzige vorhanden",
              "Die Datenbank wurde noch nie gesichert.\nGrund des letzten Versuchs: %s\n\n"
              "Siehe sicherung.py und den Schritt \"Datenbank sichern\" im Workflow." % grund)
        return
    alter = (heute - letzte).days
    if alter >= ALARM_TAGE:
        alarm("Sicherung haengt seit %d Tagen" % alter,
              "Die neueste Sicherung ist vom %s.\nGrund des letzten Versuchs: %s\n\n"
              "Solange das so bleibt, gibt es keinen Stand, auf den man zurueck koennte."
              % (letzte.isoformat(), grund))


def schluessel_passt(k):
    """Laesst sich die neueste vorhandene Sicherung noch entschluesseln?

    Wenn nicht, ist DATEN_SCHLUESSEL gewechselt worden. Dann waere alles
    Aeltere unlesbar - und niemand merkte es, weil die neuen Dateien ja
    weiter entstehen. Lieber einmal laut sagen."""
    vorhanden = sorted(glob.glob(os.path.join(ORDNER, "*.json.bin")))
    if not vorhanden:
        return True, None
    neueste = vorhanden[-1]
    try:
        with open(neueste, "rb") as f:
            tresor.entschluesseln(f.read(), k)
        return True, None
    except Exception:
        return False, os.path.basename(neueste)


def abgelaufen(name, heute):
    """Darf die Sicherung vom Tag <name> weg? Auch ablage.py fragt das."""
    try:
        tag = datetime.date.fromisoformat(name)
    except ValueError:
        return False                        # nichts anfassen, was nicht so heisst
    alter = (heute - tag).days
    return alter > TAGE_TAEGLICH and not (tag.day == 1 and alter <= MONATE_MONATLICH * 31)


def aufraeumen(heute):
    """Alte Sicherungen wegwerfen - taegliche nach 35 Tagen, Monatserste
    nach zwei Jahren."""
    weg = []
    for pfad in sorted(glob.glob(os.path.join(ORDNER, "*.json.bin"))):
        name = os.path.basename(pfad).split(".")[0]
        if not abgelaufen(name, heute):
            continue
        os.remove(pfad)
        weg.append(name)
    return weg


def umschluesseln(k, ordner=None):
    """Alte Sicherungen auf den eigenen Schluessel umziehen (Version 1.71).
    Laeuft bei jedem Lauf mit und tut nach dem ersten Mal nichts mehr."""
    if not isinstance(k, list) or len(k) < 2:
        return 0
    ordner, n = ordner or ORDNER, 0
    for pfad in sorted(glob.glob(os.path.join(ordner, "*.bin")) + glob.glob(os.path.join(ordner, "saisons", "*.bin"))):
        with open(pfad, "rb") as f:
            roh = f.read()
        try:
            tresor.entschluesseln(roh, k[0])
            continue
        except Exception:
            pass
        try:
            klar = tresor.entschluesseln(roh, k[1])
        except Exception:
            continue                     # passt keiner, meldet es schluessel_passt
        neu = tresor.verschluesseln(klar, k[0])
        if tresor.entschluesseln(neu, k[0]) != klar:
            raise RuntimeError("Sicherung liest sich nach dem Umschluesseln anders")
        with open(pfad, "wb") as f:
            f.write(neu)
        n += 1
    return n


def sichern():
    url = (os.environ.get("SUPABASE_URL") or "").strip()
    dienst = (os.environ.get("SUPABASE_SERVICE_KEY") or "").strip()
    if not url or not dienst:
        alarm_pruefen(datetime.date.today(), "SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt")
        print("SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt - keine Sicherung.")
        return 0
    k = tresor.schluessel_sicherung()
    if not k:
        # Ohne Schluessel laege die halbe Kartei im Klartext im Repository.
        alarm_pruefen(datetime.date.today(), "DATEN_SCHLUESSEL fehlt")
        print("DATEN_SCHLUESSEL fehlt - eine Sicherung im Klartext waere schlimmer als keine.")
        return 0

    n = umschluesseln(k)
    if n:
        print("%d Sicherungen auf den eigenen Schluessel umgezogen." % n)
    if len(k) < 2:
        print("SICHERUNG_SCHLUESSEL fehlt - die Sicherung liegt mit dem Schluessel der Mitglieder.")
    passt, wer = schluessel_passt(k)
    if not passt:
        # Nur ins Protokoll zu schreiben hiess: niemand erfaehrt es. Der
        # Schritt traegt continue-on-error, und auffallen wuerde es erst,
        # wenn man eine alte Sicherung wirklich braucht - dann ist sie weg.
        alarm("Sicherung: alte Dateien nicht mehr lesbar",
              "%s laesst sich mit dem jetzigen DATEN_SCHLUESSEL nicht mehr oeffnen.\n\n"
              "Wurde der Schluessel gewechselt? Dann sind alle aelteren Sicherungen "
              "wertlos - bitte den alten Schluessel aufheben, sonst kommt niemand mehr "
              "an sie heran." % wer)

    heute = datetime.date.today()
    pfad = os.path.join(ORDNER, heute.isoformat() + ".json")
    if os.path.exists(pfad + ".bin") and "--erzwingen" not in sys.argv:
        # Der Workflow laeuft stuendlich, gesichert wird einmal am Tag. Eine
        # halbe Sicherung darf den Tag aber nicht belegen: sonst bleibt die
        # Luecke bis morgen stehen, und der Alarm kommt einen Tag zu spaet.
        try:
            alt = tresor.json_lesen(pfad, k, None) or {}
        except Exception:
            alt = {}
        if not alt.get("fehler"):
            return 0
        print("Sicherung von heute war unvollstaendig (%s) - neuer Versuch."
              % ", ".join(sorted(alt["fehler"])))

    daten, fehler, zeilen = {}, {}, 0
    for t in tabellen():
        try:
            daten[t] = hole(url, dienst, t)
            zeilen += len(daten[t])
        except urllib.error.HTTPError as e:
            fehler[t] = "%s %s" % (e.code, e.reason)
        except Exception as e:                       # Netz, Zeitueberschreitung
            fehler[t] = str(e)

    if daten.get(BERICHTE):
        # Erst wenn die Saisondateien liegen, wird die taegliche schlank
        try:
            schlank, je = berichte_teilen(daten[BERICHTE])
            neu = saisons_sichern(je, heute, k)
            daten[BERICHTE] = schlank
            if neu:
                print("Spielberichte gesichert: Saison %s" % ", ".join(neu))
        except Exception as e:
            print("::warning::Saisondatei nicht geschrieben (%s) - Berichte bleiben in der taeglichen Sicherung" % str(e)[:120])

    if not daten:
        alarm_pruefen(heute, "keine einzige Tabelle lesbar")
        print("Keine einzige Tabelle gelesen - Sicherung abgebrochen.")
        return 1

    inhalt = {
        "stand": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "tabellen": daten,
        "fehler": fehler,
    }
    if not os.path.isdir(ORDNER):
        os.makedirs(ORDNER)
    tresor.json_schreiben(pfad, inhalt, k, separators=(",", ":"))
    groesse = os.path.getsize(pfad + ".bin")

    melden(url, dienst, {"tabellen": len(daten), "zeilen": zeilen, "bytes": groesse,
                         "fehler": ", ".join(sorted(fehler)) or None})
    if fehler:
        alarm("Sicherung unvollstaendig: %d Tabelle(n) fehlen" % len(fehler),
              "Gesichert am %s, aber diese Tabellen kamen nicht mit:\n\n%s\n\n"
              "Meist fehlt eine Tabelle im Schema oder eine Zugriffsregel sperrt den "
              "service_role-Schluessel aus." % (
                  heute.isoformat(),
                  "\n".join("  * %s - %s" % (t, fehler[t]) for t in sorted(fehler))))
    weg = aufraeumen(heute)
    print("Sicherung %s: %d Tabellen, %d Zeilen, %d KB%s%s" % (
        heute.isoformat(), len(daten), zeilen, groesse // 1024,
        (", %d nicht lesbar: %s" % (len(fehler), ", ".join(sorted(fehler)))) if fehler else "",
        (", %d alte entfernt" % len(weg)) if weg else ""))
    if not fehler:
        speicher_pruefen(url, dienst)
    return 0


# Was der Free Plan von Supabase hergibt - dieselben Zahlen wie FREI_DB und
# FREI_BUCKET in mitglieder.js.
FREI_DB = 500 * 1024 * 1024
FREI_DATEIEN = 1024 * 1024 * 1024
WARNEN_AB = 0.8


def speicher_pruefen(url, dienst):
    """Einmal am Tag: wie voll sind Datenbank und Dateispeicher? Ab 80 %
    ein Issue - vorher merkte man es erst, wenn ein Upload scheiterte.
    Braucht speicher_stand() aus schema.sql v64; fehlt sie, nur ein Satz
    im Protokoll."""
    req = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/rpc/speicher_stand", data=b"{}", method="POST",
        headers={"apikey": dienst, "Authorization": "Bearer " + dienst, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            stand = json.loads(r.read().decode("utf-8") or "{}")
    except Exception as e:
        print("Speicherstand nicht abfragbar (%s) - schema.sql v64 eingespielt?" % str(e)[:100])
        return None
    db, dateien = int(stand.get("datenbank") or 0), int(stand.get("dateien") or 0)
    print("Speicher: Datenbank %d MB von %d MB, Dateien %d MB von %d MB." % (
        db // 2 ** 20, FREI_DB // 2 ** 20, dateien // 2 ** 20, FREI_DATEIEN // 2 ** 20))
    voll = [(name, wert / grenze) for name, wert, grenze in
            (("Datenbank", db, FREI_DB), ("Dateispeicher", dateien, FREI_DATEIEN)) if wert >= grenze * WARNEN_AB]
    if voll:
        alarm("Speicher: %s zu %d %% voll" % (voll[0][0], round(voll[0][1] * 100)),
              "\n".join("%s: %d %% der Grenze des Free Plans." % (n, round(a * 100)) for n, a in voll)
              + "\n\nWege: alte Belege und Dokumente aufraeumen, Dateien zu Cloudflare R2 "
                "auslagern, oder Supabase Pro. Den Stand zeigt die App unter Admin -> Speicher.")
    return stand


def zeigen(pfad):
    """Eine Sicherung wieder lesbar machen - fuer den Ernstfall."""
    k = tresor.schluessel_sicherung()
    if not k:
        raise SystemExit("SICHERUNG_SCHLUESSEL setzen (aeltere Dateien: DATEN_SCHLUESSEL), sonst laesst sich nichts lesen.")
    with open(pfad, "rb") as f:
        inhalt = json.loads(tresor.entschluesseln(f.read(), k).decode("utf-8"))
    print("Stand: %s" % inhalt.get("stand"))
    for t, zeilen in sorted(inhalt.get("tabellen", {}).items()):
        print("  %-20s %d Zeilen" % (t, len(zeilen)))
    if inhalt.get("fehler"):
        print("Nicht gelesen:", ", ".join(sorted(inhalt["fehler"])))
    ziel = os.path.splitext(pfad)[0]                 # ...json.bin -> ...json
    with io.open(ziel, "w", encoding="utf-8") as f:
        json.dump(inhalt, f, ensure_ascii=False, indent=1)
    print("Klartext liegt in %s - nach dem Blick bitte loeschen." % ziel)


def _lesen(pfad):
    k = tresor.schluessel_sicherung()
    if not k:
        raise SystemExit("SICHERUNG_SCHLUESSEL setzen (aeltere Dateien: DATEN_SCHLUESSEL), sonst laesst sich nichts lesen.")
    with open(pfad, "rb") as f:
        return json.loads(tresor.entschluesseln(f.read(), k).decode("utf-8"))


def zurueck(pfad, wirklich, nur):
    """Eine Sicherung wieder einspielen.

    Standard ist der Probelauf: er sagt Tabelle fuer Tabelle, wie viele
    Zeilen in der Sicherung stehen, wie viele jetzt da sind und was das
    Einspielen aendern wuerde. Erst mit --wirklich passiert etwas, und
    auch dann wird nur geschrieben, nie geloescht: die Zeilen gehen als
    upsert rein (gleicher Primaerschluessel = ueberschrieben, neuer =
    angelegt). Was seit der Sicherung dazukam, bleibt also stehen.
    Wer wirklich einen Stand von damals will, leert die Tabelle vorher
    von Hand im SQL-Editor - das ist Absicht, so etwas soll niemand
    versehentlich tun."""
    url = (os.environ.get("SUPABASE_URL") or "").strip()
    dienst = (os.environ.get("SUPABASE_SERVICE_KEY") or "").strip()
    if not url or not dienst:
        raise SystemExit("SUPABASE_URL und SUPABASE_SERVICE_KEY setzen - ohne sie geht kein Schreiben.")

    inhalt = _lesen(pfad)
    tab = inhalt.get("tabellen", {})
    print("Sicherung vom %s\n" % inhalt.get("stand"))
    if nur:
        fehlt = [t for t in nur if t not in tab]
        if fehlt:
            raise SystemExit("Nicht in dieser Sicherung: %s" % ", ".join(fehlt))
        tab = {t: tab[t] for t in nur}

    fehler = 0
    for name in sorted(tab):
        zeilen = tab[name] or []
        try:
            jetzt = len(hole(url, dienst, name))
        except Exception as e:
            print("  %-22s ? (jetzt nicht lesbar: %s)" % (name, str(e)[:60]))
            jetzt = None
        wie = "%d in der Sicherung, %s jetzt" % (len(zeilen), jetzt if jetzt is not None else "?")
        if not wirklich:
            print("  %-22s %s" % (name, wie))
            continue
        if not zeilen:
            print("  %-22s %s - nichts einzuspielen" % (name, wie))
            continue
        try:
            geschrieben = _upsert(url, dienst, name, zeilen)
            print("  %-22s %s -> %d geschrieben" % (name, wie, geschrieben))
        except Exception as e:
            fehler += 1
            print("  %-22s %s -> FEHLER: %s" % (name, wie, str(e)[:160]))

    if not wirklich:
        print("\nProbelauf, es wurde nichts geaendert. Wenn das so stimmt:")
        print("  python sicherung.py --zurueck %s --wirklich%s"
              % (pfad, (" " + " ".join(nur)) if nur else ""))
        return 0
    print("\nFertig%s." % (" - %d Tabelle(n) mit Fehlern, siehe oben" % fehler if fehler else ""))
    return 1 if fehler else 0


def _upsert(url, dienst, tabelle, zeilen, schritt=500):
    """Zeilen in Haeppchen zurueckschreiben. merge-duplicates heisst:
    vorhandene Primaerschluessel werden ueberschrieben, neue angelegt."""
    geschrieben = 0
    for i in range(0, len(zeilen), schritt):
        teil = zeilen[i:i + schritt]
        req = urllib.request.Request(
            url.rstrip("/") + "/rest/v1/" + tabelle,
            data=json.dumps(teil).encode("utf-8"), method="POST",
            headers={"apikey": dienst, "Authorization": "Bearer " + dienst,
                     "Content-Type": "application/json",
                     "Prefer": "resolution=merge-duplicates,return=minimal"})
        with urllib.request.urlopen(req, timeout=120):
            geschrieben += len(teil)
    return geschrieben


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) > 1 and args[0] == "--zeigen":
        zeigen(args[1])
    elif len(args) > 1 and args[0] == "--zurueck":
        rest = args[2:]
        sys.exit(zurueck(args[1], "--wirklich" in rest,
                         [a for a in rest if not a.startswith("--")]))
    else:
        sys.exit(sichern())
