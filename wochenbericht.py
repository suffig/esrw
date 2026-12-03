"""Wochenbericht an den Betreiber (Fassung 337).

Montags ab 6 Uhr schreibt dieser Lauf wochenbericht.txt: erste Zeile der
Titel, darunter der Rumpf - dasselbe Format wie sicherung_alarm.txt. Der
Workflow legt daraus ein Issue an, und GitHub schickt dafuer von sich aus
eine E-Mail. So sieht der Betreiber einmal die Woche, ob etwas liegen
geblieben ist, ohne die App zu oeffnen.

Nur Zahlen, keine Namen und keine Texte aus Meldungen: Issues sind so
oeffentlich wie das Repository. Wer was gemeldet hat, steht in der App
unter Admin.

Umgebung: SUPABASE_URL, SUPABASE_SERVICE_KEY. Fehlt eines, bleibt es
still - der Bericht ist Beiwerk, kein Grund fuer einen roten Lauf.
"""

import io
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    BERLIN = ZoneInfo("Europe/Berlin")
except Exception:                                  # pragma: no cover
    BERLIN = timezone(timedelta(hours=1))

DATEI = os.environ.get("WOCHENBERICHT_DATEI") or "wochenbericht.txt"
FREI_DB = 500 * 1024 * 1024
FREI_DATEIEN = 1024 * 1024 * 1024


def faellig(jetzt):
    """Montags ab 6 Uhr. Dass er nur einmal kommt, prueft der Workflow am
    Titel - der traegt die Kalenderwoche."""
    return jetzt.weekday() == 0 and jetzt.hour >= 6


def titel(jetzt):
    jahr, kw, _ = jetzt.isocalendar()
    return "Wochenbericht KW %d/%d" % (kw, jahr)


def _zeit(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


def mb(n):
    return "%d MB" % round((n or 0) / 2 ** 20)


def bericht(jetzt, profile, fehler, meldungen, speicher, laeufe):
    """Rumpf des Berichts. Eingaben sind die rohen Zeilen der Tabellen;
    None heisst "nicht lesbar" (Tabelle fehlt), [] heisst "leer"."""
    seit = jetzt - timedelta(days=7)
    z = []

    if profile is None:
        z.append("Konten: nicht lesbar.")
    else:
        neu = [p for p in profile if (_zeit(p.get("angelegt")) or jetzt) >= seit]
        offen = [p for p in profile if not p.get("freigeschaltet")]
        z.append("Neue Konten in der Woche: %d" % len(neu))
        z.append("Warten auf Freischaltung: %d%s" % (len(offen), " (Admin -> Freischaltung)" if offen else ""))
        z.append("Konten insgesamt: %d" % len(profile))
    z.append("")

    if fehler is None:
        z.append("App-Fehler: nicht lesbar (v65 eingespielt?).")
    else:
        woche = [f for f in fehler if (_zeit(f.get("zeit")) or jetzt) >= seit]
        arten = {}
        for f in woche:
            arten[f.get("meldung") or "?"] = arten.get(f.get("meldung") or "?", 0) + 1
        z.append("App-Fehler in der Woche: %d, davon %d verschiedene" % (len(woche), len(arten)))
        for m, n in sorted(arten.items(), key=lambda x: -x[1])[:5]:
            z.append("  %dx %s" % (n, m[:120]))
    if meldungen is None:
        z.append("Gemeldete Probleme: nicht lesbar (v71 eingespielt?).")
    else:
        neu = [m for m in meldungen if (_zeit(m.get("zeit")) or jetzt) >= seit]
        offen = [m for m in meldungen if not m.get("erledigt")]
        z.append("Gemeldete Probleme: %d neu, %d offen%s" % (len(neu), len(offen),
                 " (Admin -> Gemeldete Probleme)" if offen else ""))
    z.append("")

    if not speicher:
        z.append("Speicher: nicht abfragbar (v64 eingespielt?).")
    else:
        db, dat = int(speicher.get("datenbank") or 0), int(speicher.get("dateien") or 0)
        z.append("Speicher: Datenbank %s von %s (%d %%), Dateien %s von %s (%d %%)" % (
            mb(db), mb(FREI_DB), round(db * 100 / FREI_DB), mb(dat), mb(FREI_DATEIEN), round(dat * 100 / FREI_DATEIEN)))

    if laeufe is None:
        z.append("Sicherung: Protokoll nicht lesbar (v37 eingespielt?).")
    elif not laeufe:
        z.append("Sicherung: KEIN Lauf protokolliert.")
    else:
        zeiten = [t for t in (_zeit(l.get("zeitpunkt")) for l in laeufe) if t]
        letzte = max(zeiten) if zeiten else None
        woche = [t for t in zeiten if t >= seit]
        mit_fehler = [l for l in laeufe if l.get("fehler") and (_zeit(l.get("zeitpunkt")) or jetzt) >= seit]
        if letzte is None:
            z.append("Sicherung: Zeitpunkt unbekannt.")
        else:
            alter = (jetzt - letzte).days
            z.append("Sicherung: %d Laeufe in der Woche, der letzte am %s%s%s" % (
                len(woche), letzte.astimezone(BERLIN).strftime("%d.%m. %H:%M"),
                "" if alter < 2 else " - SEIT %d TAGEN KEINE" % alter,
                (", %d mit nicht lesbaren Tabellen" % len(mit_fehler)) if mit_fehler else ""))
    return "\n".join(z).rstrip() + "\n"


def _holen(url, dienst, pfad, methode="GET", daten=None):
    req = urllib.request.Request(
        url.rstrip("/") + "/rest/v1/" + pfad, data=daten, method=methode,
        headers={"apikey": dienst, "Authorization": "Bearer " + dienst, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8") or "null")


def _oder_none(f):
    try:
        return f()
    except Exception as e:
        print("Wochenbericht: %s" % str(e)[:120], file=sys.stderr)
        return None


def main():
    jetzt = datetime.now(BERLIN)
    if not faellig(jetzt) and "--jetzt" not in sys.argv:
        return 0
    url, dienst = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not dienst:
        print("Wochenbericht: SUPABASE_URL oder SUPABASE_SERVICE_KEY fehlt.")
        return 0
    seit = urllib.parse.quote((jetzt - timedelta(days=7)).astimezone(timezone.utc).isoformat())
    profile = _oder_none(lambda: _holen(url, dienst, "profile?select=angelegt,freigeschaltet"))
    fehler = _oder_none(lambda: _holen(url, dienst, "app_fehler?select=zeit,meldung&zeit=gte." + seit))
    meldungen = _oder_none(lambda: _holen(url, dienst, "rueckmeldungen?select=zeit,erledigt&or=(erledigt.is.null,zeit.gte." + seit + ")"))
    speicher = _oder_none(lambda: _holen(url, dienst, "rpc/speicher_stand", "POST", b"{}"))
    laeufe = _oder_none(lambda: _holen(url, dienst, "sicherung_lauf?select=zeitpunkt,fehler&order=zeitpunkt.desc&limit=60"))
    with io.open(DATEI, "w", encoding="utf-8") as f:
        f.write(titel(jetzt) + "\n" + bericht(jetzt, profile, fehler, meldungen, speicher, laeufe))
    print(titel(jetzt))
    return 0


if __name__ == "__main__":
    sys.exit(main())
