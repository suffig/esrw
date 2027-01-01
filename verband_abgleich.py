"""Vergleicht die Einteilungen mit dem Spielplan des Verbands (Version 2.05).

Fuer den Push an die Admins: weicht eine kommende Zeit oder Halle ab, soll
das niemand erst beim Nachsehen merken. Rechnet wie hallenAbgleich() in
docs/app.js - wer dort etwas aendert, aendert es hier mit, die Faelle
stehen in beiden Tests. Gibt nie etwas aus: das Protokoll ist oeffentlich.
"""
import re

import esrw_ical as ical
import spielbericht as sb

FUELL = set("eis halle sport sporthalle eishalle eissporthalle eisstadion stadion arena eissportzentrum eissportarena eisbahn "
            "trainingshalle center centre die der das und von vom am an im in bei".split())


def woerter(t):
    t = str(t or "").lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")
    return [w for w in re.split(r"[^a-z0-9]+", sb.klein(t)) if len(w) >= 3 and not w.isdigit() and w not in FUELL]


def halle_laut_verband(ort, adressen):
    """Alle Hallen, die gleich gut zur Ortsangabe des Verbands passen."""
    w, best, raus = woerter(ort), 0, []
    for name, adresse in (adressen or {}).items():
        da = woerter(name + " " + str(adresse or "").split(",")[-1])
        p = len([x for x in w if x in da])
        if not p or p < best:
            continue
        if p > best:
            best, raus = p, []
        raus.append(name)
    return raus


def heim_schluessel(s):
    """Wie luekenSchluessel() in mitglieder.js."""
    if s.get("ort_hinweis"):
        return str(s["ort_hinweis"]).strip()
    paarung = str(s.get("paarung") or "")
    m = re.search(r"\bin\s+((?:(?!\s[-–]\s).)+?)\s*!*\s*$", paarung)
    if m:
        return m.group(1).strip()
    return re.sub(r"\s+in\s+.*$", "", re.split(r"\s+[-–]\s+", paarung)[0].strip()).strip()


def beide(p, s):
    """Passen Heim und Gast? Fuer eine Uhrzeit reicht ein Verein nicht: er kann am selben Tag zweimal spielen."""
    seiten = re.split(r"\s+-\s*", str(s.get("paarung") or ""))
    eh, eg = sb.vereinswoerter(seiten[0]), sb.vereinswoerter(" ".join(seiten[1:]))
    ph, pg = sb.vereinswoerter(p.get("heim")), sb.vereinswoerter(p.get("gast"))
    return bool((sb.gemeinsam(ph, eh) and sb.gemeinsam(pg, eg)) or (sb.gemeinsam(ph, eg) and sb.gemeinsam(pg, eh)))


def frisch(verband, jetzt):
    """Nur Verbaende, deren Spielplan in den letzten zwei Tagen ankam (2.15).

    Wie verbandFrisch() in app.js: ein alter Plan macht aus jeder
    Verlegung danach eine falsche Warnung."""
    from datetime import datetime, timedelta
    def zeit(p):
        try:
            return datetime.fromisoformat(str(p.get("gesehen")).replace("Z", "+00:00"))
        except ValueError:
            return None
    neu = {}
    for p in verband:
        t = zeit(p)
        if t and (p.get("quelle") not in neu or t > neu[p.get("quelle")]):
            neu[p.get("quelle")] = t
    return [p for p in verband if p.get("quelle") in neu and jetzt - neu[p.get("quelle")] < timedelta(days=2)]


def abweichungen(spiele, verband, verlegt, adressen, geprueft, jetzt, kennung):
    """{"zeiten": [...], "hallen": [...]} fuer kommende Spiele, als fertige Zeilen."""
    spiele = [s for s in spiele if not s.get("manuell")]
    verband = [p for p in verband if p.get("beginn") and not p.get("weg")]
    zu = {}

    def runde(liste):
        schon = {id(s) for s in zu.values()}
        zu.update(sb.zuordnen(liste, [s for s in spiele if id(s) not in schon]))
    runde([p for p in verband if not p.get("abgesagt")])
    runde([p for p in verband if p.get("abgesagt")])
    # Auf einen anderen Tag verlegt: gesucht wird am alten Termin
    je = {p["id"]: p for p in verband}
    alt = [dict(je[v["spiel"]], id="%s|%d" % (v["spiel"], i), beginn=v["vorher_beginn"], neu=je[v["spiel"]]) for i, v in enumerate(verlegt)
           if v.get("vorher_beginn") and v.get("spiel") in je and v["spiel"] not in zu]
    runde(alt)
    alle = je
    alle.update({p["id"]: p for p in alt})

    zeiten, hallen = [], set()
    for pid, s in zu.items():
        p, unser = alle[pid], sb.zeit(s.get("beginn"))
        ziel = p.get("neu") or p
        dort = sb.zeit(ziel["beginn"])
        if max(unser, dort) >= jetzt and p.get("art") != "turnier" and beide(p, s):
            nr = ical.spiel_nr(kennung(s))
            if ziel.get("abgesagt"):
                if nr + "|abgesagt" not in geprueft["zeit"]:
                    zeiten.append((unser, "%s abgesagt" % s.get("paarung", "?")))
                continue
            anders = dort.date() != unser.date() if ziel.get("zeit_offen") else dort != unser
            merk = "%s|%s" % (nr, dort.astimezone(sb.datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M"))
            if anders and merk not in geprueft["zeit"]:
                zeiten.append((unser, "%s am %s" % (s.get("paarung", "?"), dort.strftime("%d.%m." if ziel.get("zeit_offen") else "%d.%m. %H:%M"))))
        if p.get("neu") or p.get("abgesagt") or unser < jetzt or not p.get("ort") or not s.get("halle"):
            continue
        passend = halle_laut_verband(p["ort"], adressen)
        heim = heim_schluessel(s)
        if passend and s["halle"] not in passend and ("%s|%s" % (heim, p["ort"]))[:120] not in geprueft["halle"]:
            hallen.add("%s in %s" % (heim, p["ort"]))
    return {"zeiten": [t for _, t in sorted(zeiten)], "hallen": sorted(hallen)}
