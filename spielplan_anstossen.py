"""Stoesst Workflows an, die faellig sind: "Spielplan holen" (Version 1.45) und
die beiden woechentlichen (1.55).

GitHub laesst geplante Laeufe oft still aus: am 15.12.2026 kam von den ersten
vier Terminen einer. Der Viertelstundenlauf "Einteilungen aktualisieren" wird
von aussen angestossen (cron-job.org) und kommt puenktlich - also sieht er
nach, ob seit dem letzten Termin ein Lauf da war, und holt ihn sonst nach.

Aufruf (Workflow einteilungen.yml):  python spielplan_anstossen.py
"""
import datetime
import json
import os
import sys
import urllib.request

UTC = datetime.timezone.utc
# Dieselben Termine wie der Zeitplan in spielplan.yml, in UTC. Mehr als vier
# am Tag muss das der Verband nicht aushalten.
TERMINE = ("04:23", "09:23", "14:23", "19:23")
# Einzelne Tage mit mehr Laeufen, um einen Rueckstand an Spielberichten
# nachzuholen. Vergangene Tage schaden nicht und koennen weg.
EXTRA = {"2026-12-15": ("15:40", "17:00", "18:15", "20:40", "22:00")}
# Einmal die Woche, sonntags in UTC, wie in ihrem Zeitplan. "ab" holt einen
# Lauf ausser der Reihe nach, wenn es vorher keinen gab.
WOECHENTLICH = {
    "sicherung-probe.yml": {"um": "04:41", "ab": "2026-12-15T18:00:00+00:00"},
    "dateien-sichern.yml": {"um": "05:11"},
}


def letzter_termin(jetzt):
    """Der juengste Termin, der schon war."""
    raus = []
    for zurueck in (0, 1):
        tag = (jetzt - datetime.timedelta(days=zurueck)).date()
        for t in TERMINE + tuple(EXTRA.get(tag.isoformat(), ())):
            h, m = t.split(":")
            raus.append(datetime.datetime(tag.year, tag.month, tag.day, int(h), int(m), tzinfo=UTC))
    return max(x for x in raus if x <= jetzt)


def letzter_sonntag(jetzt, termin):
    h, m = termin["um"].split(":")
    tag = jetzt - datetime.timedelta(days=(jetzt.weekday() + 1) % 7)
    s = tag.replace(hour=int(h), minute=int(m), second=0, microsecond=0)
    if s > jetzt:
        s -= datetime.timedelta(days=7)
    ab = datetime.datetime.fromisoformat(termin["ab"]) if termin.get("ab") else None
    return max(s, ab) if ab and ab <= jetzt else s


def faellig(jetzt, lauf, termin=None):
    """lauf: der neueste Lauf laut GitHub (created_at, status) oder None."""
    if not lauf:
        return True
    if lauf.get("status") != "completed":
        return False
    am = datetime.datetime.fromisoformat(lauf["created_at"].replace("Z", "+00:00"))
    return am < (letzter_sonntag(jetzt, termin) if termin else letzter_termin(jetzt))


def frage(pfad, daten=None, workflow="spielplan.yml"):
    r = urllib.request.Request(
        "https://api.github.com/repos/%s/actions/workflows/%s/%s" % (os.environ["GITHUB_REPOSITORY"], workflow, pfad),
        data=json.dumps(daten).encode() if daten else None,
        headers={"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(r, timeout=20) as a:
        return json.loads(a.read() or b"null")


def wach_halten(jetzt):
    """GitHub schaltet geplante Laeufe ab, wenn 60 Tage nichts committet wird.
    Seit die Daten nicht mehr im Repository liegen, committet kein Lauf mehr.
    Wer einen Workflow einschaltet, der schon an ist, stellt die Uhr zurueck."""
    if jetzt.hour != 3:
        return []
    an = []
    for name in sorted(os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".github", "workflows"))):
        r = urllib.request.Request(
            "https://api.github.com/repos/%s/actions/workflows/%s/enable" % (os.environ["GITHUB_REPOSITORY"], name), method="PUT",
            headers={"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json"})
        try:
            urllib.request.urlopen(r, timeout=20).close()
            an.append(name)
        except Exception as e:
            print("::warning::%s nicht wach gehalten: %s" % (name, str(e)[:200]))
    return an


def main():
    wach_halten(datetime.datetime.now(UTC))
    # Scheitert das hier, bleibt der Viertelstundenlauf gruen: sonst kaeme
    # alle 15 Minuten eine E-Mail. Der naechste versucht es wieder.
    for workflow, termin in [("spielplan.yml", None)] + sorted(WOECHENTLICH.items()):
        try:
            laeufe = frage("runs?per_page=1", workflow=workflow).get("workflow_runs") or []
            if not faellig(datetime.datetime.now(UTC), laeufe[0] if laeufe else None, termin):
                print("%s: nicht faellig" % workflow)
                continue
            frage("dispatches", {"ref": "main"}, workflow)
            print("%s: angestossen" % workflow)
        except Exception as e:
            print("::warning::%s nicht angestossen: %s" % (workflow, str(e)[:200]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
