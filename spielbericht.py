#!/usr/bin/env python3
"""Endstand und Spielbericht der eigenen Spiele vom EHV (Version 1.20, schema.sql v90).

Aufruf (Workflow spielplan.yml, nur bei der Quelle ehv):
    python spielbericht.py --pruefen
    python spielbericht.py --ergebnisse portal_roh.json berichte_wunsch.json
    python spielbericht.py --speichern berichte_roh.json

Die Ergebnisse stehen schon in den Zeilen des Spielplans, den
spielplan_holen.mjs ohnehin liest. Hier werden die gespielten Spiele den
Spielen von esrw.de zugeordnet (spiele_archiv) - nur die landen in
spiel_berichte, fremde Spiele braucht niemand. Danach schreibt der Lauf
auf, welche Spielberichte noch fehlen; die holt spielbericht_holen.mjs
(wie ein Besucher, ohne Schluessel), und --speichern deutet sie.

Der EHV und esrw.de haben keine gemeinsame Nummer. Die Zuordnung rechnet
wie zuordnen() in docs/portal.js: Tag, Altersklasse, Vereinswoerter.
"""
import datetime
import io
import json
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request

import esrw_ical as ical
import spielplan_portal as portal

BERLIN = ical.BERLIN
CFG = {"ausgabe_verzeichnis": "docs"}
BASIS = "https://ehv-nrw.de"
# Je Lauf hoechstens so viele Berichte: die Seiten oeffnen sich wie fuer
# einen Besucher, und am ersten Tag stehen alle Spiele der Saison an
# Bis 1.41 waren es 40: mit 640 offenen Berichten (alle Spiele seit
# Saisonbeginn) haette das Nachholen vier Tage gedauert, und das eigene
# Strafprofil blieb so lange leer. Die Zeit begrenzt spielbericht_holen.mjs.
JE_LAUF = 160
FERTIG = {"FINISHED"}

# Was an einem Vereinsnamen nichts unterscheidet - wie FUELLWORT in portal.js
FUELLWORT = set(("ev ec ehc esc eg erc esv sv evn tus hc spg sg der die das und von frauen senioren damen ice club junioren "
                 "gelb rot gruen blau").split())


def klein(t):
    t = str(t or "").lower().replace("ß", "ss")
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")


def vereinswoerter(name):
    return [w for w in re.findall(r"[a-z0-9]+", klein(name))
            if len(w) > 2 and w not in FUELLWORT and not re.fullmatch(r"u?\d+[a-z]?", w)]


def gleiches_wort(a, b):
    """"Hamm" und "Hammer", "Ratingen" und "Ratinger" sind derselbe Ort."""
    n, kurz = 0, min(len(a), len(b))
    while n < kurz and a[n] == b[n]:
        n += 1
    return a == b or n >= max(4, kurz - 1)


def gemeinsam(a, b):
    return len([x for x in a if any(gleiches_wort(x, y) for y in b)])


def altersklasse(liga):
    t = klein(liga)
    u = re.search(r"\bu\s?(\d+)", t)
    if u:
        return "u" + u.group(1)
    if re.search(r"frauen|damen|dfel", t):
        return "frauen"
    if re.search(r"\bdnl\b", t):
        return "u20"
    return "senioren" if re.search(r"senioren|\brlw\b|oberliga", t) else ""


def zeit(iso):
    try:
        return datetime.datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(BERLIN)
    except (TypeError, ValueError):
        return None


def passung(p, e):
    """Wie sicher ist es dasselbe Spiel? 0 heisst: ist es nicht. Rechnet wie
    passung() in portal.js - wer dort etwas aendert, aendert es hier mit."""
    a, b = zeit(p.get("beginn")), zeit(e.get("beginn"))
    if not a or not b or a.date() != b.date():
        return 0
    ka, kb = altersklasse(p.get("liga")), altersklasse(e.get("liga"))
    if ka and kb and ka != kb:
        return 0
    seiten = re.split(r"\s+-\s*", str(e.get("paarung") or ""))
    eh, eg = vereinswoerter(seiten[0]), vereinswoerter(" ".join(seiten[1:]))
    heim, gast = gemeinsam(vereinswoerter(p.get("heim")), eh), gemeinsam(vereinswoerter(p.get("gast")), eg)
    if not heim and not gast:
        return 5 if gemeinsam(vereinswoerter(p.get("heim")), eg) and gemeinsam(vereinswoerter(p.get("gast")), eh) else 0
    punkte = (3 if heim else 0) + (3 if gast else 0)
    if klein(p.get("liga")) == klein(e.get("liga")):
        punkte += 2
    if a == b:
        punkte += 2
    if bool(re.search(r"\b1b\b", p.get("heim") or "", re.I)) == bool(re.search(r"\b1b\b", seiten[0], re.I)):
        punkte += 0.5
    return punkte + min(heim + gast, 5) / 10.0 if punkte >= 5 else 0


def zuordnen(verband, esrw):
    """{id des Verbands: Zeile von esrw.de} - das beste Paar zuerst, jedes Spiel hoechstens einmal."""
    je_tag = {}
    for p in verband:
        t = zeit(p.get("beginn"))
        if t:
            je_tag.setdefault(t.date(), []).append(p)
    paare = []
    for i, e in enumerate(esrw):
        t = zeit(e.get("beginn"))
        for p in je_tag.get(t.date() if t else None, []):
            n = passung(p, e)
            if n:
                paare.append((n, p["id"], i))
    paare.sort(key=lambda x: -x[0])
    raus, vergeben = {}, set()
    for _, pid, i in paare:
        if pid in raus or i in vergeben:
            continue
        raus[pid] = esrw[i]
        vergeben.add(i)
    return raus


def zusatz_von(text):
    t = klein(re.sub(r"<[^>]+>", " ", str(text or ""))).replace("&nbsp;", "").strip()
    if not t:
        return ""
    if re.search(r"\bso\b|penalty|n\.?\s?p", t):
        return "SO"
    if re.search(r"\bot\b|verl|n\.?\s?v", t):
        return "OT"
    return t.upper()[:12]


def ganz(t):
    m = re.search(r"-?\d+", str(t or ""))
    return int(m.group(0)) if m else None


def ergebnisse(roh):
    """Gespielte Spiele aus den rohen Zeilen des Spielplans (nur Ligen, keine Turniere)."""
    raus = []
    for liste in roh.get("listen") or []:
        if liste["pfad"].startswith("/tournaments/"):
            continue
        roh_je = {str(x.get("id") or "").lower(): x for x in liste.get("spiele") or []}
        for z in portal.zeilen_aus(liste, "ehv"):
            s = roh_je.get(z["id"])
            if not s or str(s.get("stand") or "").upper() not in FERTIG:
                continue
            th, tg = ganz(s.get("toreHeim")), ganz(s.get("toreGast"))
            if th is None or tg is None or not z["beginn"]:
                continue
            div = str(s.get("division") or "")
            raus.append({"id": z["id"], "quelle": "ehv", "beginn": z["beginn"], "liga": z["liga"],
                         "heim": z["heim"], "gast": z["gast"], "tore_heim": th, "tore_gast": tg,
                         "zusatz": zusatz_von(s.get("zusatz")),
                         "url": "%s/leagues/game_report/%s/%s/" % (BASIS, z["id"], div) if div.isdigit() else ""})
    return raus


def tabellen(roh):
    """Die Tabellen des Verbands (Version 1.31), je Liga so benannt wie in
    spiel_berichte. Bis dahin rechnete die App sie aus den Ergebnissen nach -
    ohne Punktabzuege und Wertungen am gruenen Tisch."""
    # Verschiedene Listen koennen denselben Ligennamen bekommen (Runden,
    # Freundschaftsspiele). Ein Team zweimal in einem Upsert lehnt Postgres
    # ab ("cannot affect row a second time", bei PostgREST ein 500) - so
    # scheiterte der erste Lauf von 1.31. Es zaehlt die erste Liste.
    raus, gesehen, von = [], set(), {}
    for liste in roh.get("listen") or []:
        if liste["pfad"].startswith("/tournaments/"):
            continue
        liga = portal.liga_von(liste, "ehv")
        for z in liste.get("tabelle") or []:
            team, platz = str(z.get("team") or "").strip(), ganz(z.get("platz"))
            if not team or platz is None:
                continue
            if (liga, team) in gesehen:
                if von.get(liga) != liste["pfad"]:
                    print("  Tabelle: %s steht in %s und %s, es zaehlt die erste" % (liga, von.get(liga), liste["pfad"]))
                    von[liga] = liste["pfad"]
                continue
            gesehen.add((liga, team))
            von.setdefault(liga, liste["pfad"])
            zeile = {"quelle": "ehv", "liga": liga, "team": team, "gruppe": ganz(z.get("gruppe")) or 0, "platz": platz}
            for k, q in (("sp", "sp"), ("s", "s"), ("n", "n"), ("s_ot", "sOt"), ("n_ot", "nOt"), ("tore", "tore"), ("gegen", "gegen"), ("pkt", "pkt")):
                zeile[k] = ganz(z.get(q)) or 0
            raus.append(zeile)
    return raus


def tabellen_saison(zeilen, gespielt, jetzt, bekannt=()):
    """Zu welcher Saison gehoert die Tabelle? Der Verband schreibt es nicht
    dazu. Es zaehlt das neueste Ergebnis der Liga: im August steht dort oft
    noch die alte Tabelle, und nach dem Kalender laege sie in der neuen
    Saison. Tabellen ohne ein gespieltes Spiel sagen nichts und bleiben weg.

    Seit 1.54 wird nicht mehr geraten, wo kein Ergebnis dieser Liga ankam:
    ein Testspiel einer anderen Liga im August haette sonst gereicht, um die
    Abschlusstabelle als Tabelle der neuen Saison abzulegen. Dann hilft nur
    noch, was die Datenbank kennt (bekannt), und nur fuer die laufende
    Saison: eine abgeschlossene Tabelle ueberschreibt niemand auf Verdacht."""
    def neueste(spiele):
        je = {}
        for z in spiele:
            b = zeit(z.get("beginn"))
            if b and z.get("tore_heim", 0) is not None:
                je.setdefault(z["liga"], []).append(b)
        return je
    hier, dort, je_sp = neueste(gespielt), neueste(bekannt), {}
    for z in zeilen:
        je_sp[z["liga"]] = je_sp.get(z["liga"], 0) + z["sp"]
    heute, raus = ical.saison_von(jetzt), []
    for z in zeilen:
        l = z["liga"]
        if not je_sp[l] or not (hier.get(l) or dort.get(l)):
            continue
        s = ical.saison_von(max(hier.get(l) or dort[l]))
        if l not in hier and s != heute:
            continue
        # Zum Saisonstart: erst ein, zwei neue Ergebnisse, aber die Tabelle
        # zaehlt noch die ganze alte Saison. Spaeter im Jahr nicht pruefen -
        # Endrunden nehmen Spiele der Vorrunde mit
        if l in hier and s == heute and 7 <= jetzt.month <= 10:
            n = len([b for b in hier[l] if ical.saison_von(b) == s])
            if je_sp[l] / 2 > 2 * n + 5:
                continue
        raus.append(dict(z, saison=s))
    return raus


def zahlen_rechnen():
    """Summen je Saison und Liga neu rechnen (saison_zahlen_rechnen(), v92).
    Eine Zugabe: scheitert sie, sind die Berichte trotzdem gespeichert."""
    url = os.environ.get("SUPABASE_URL", "").strip()
    schluessel = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not url or not schluessel:
        return 0
    if not ical.spalte_da("saison_zahlen", "saison"):
        print("Saisonzahlen: Tabelle fehlt noch, erst schema.sql (v92) einspielen")
        return 0
    try:
        r = urllib.request.Request(url.rstrip("/") + "/rest/v1/rpc/saison_zahlen_rechnen", data=b"{}", method="POST",
                                   headers={"apikey": schluessel, "Authorization": "Bearer " + schluessel,
                                            "Content-Type": "application/json"})
        with urllib.request.urlopen(r, timeout=60) as a:
            print("Saisonzahlen: %s Zeilen gerechnet" % a.read().decode("utf-8"))
    except Exception as e:
        print("::warning::Saisonzahlen nicht gerechnet: %s" % str(e)[:160])
    return 0


def tabellen_speichern(roh, jetzt, gespielt=(), bekannt=()):
    if not ical.spalte_da("liga_tabellen", "team"):
        print("Tabellen: liga_tabellen fehlt noch, erst schema.sql (v91) einspielen")
        return
    da = tabellen(roh)
    neu = tabellen_saison(da, gespielt, jetzt, bekannt)
    ohne = sorted({z["liga"] for z in da if z["sp"]} - {z["liga"] for z in neu})
    if ohne:
        print("Tabellen ohne klare Saison, nicht gespeichert: " + ", ".join(ohne))
    mit_saison = ical.spalte_da("liga_tabellen", "saison")
    if not mit_saison:
        neu = [{k: v for k, v in z.items() if k != "saison"} for z in neu]
    stand = jetzt.astimezone(datetime.timezone.utc).isoformat()
    ical.tabelle_schreiben("liga_tabellen", [dict(z, stand=stand) for z in neu])
    # Wer aus einer Tabelle verschwindet (Rueckzug), geht - aber nur in
    # Ligen, deren Tabelle diesmal ankam (leer streicht nie), und nur in
    # derselben Saison: abgeschlossene Tabellen fasst niemand mehr an
    je = {}
    for z in neu:
        je.setdefault((z.get("saison"), z["liga"]), set()).add(z["team"])
    s = "saison," if mit_saison else ""
    weg = [z for z in alle("liga_tabellen?select=%sliga,team&quelle=eq.ehv&order=%sliga,team" % (s, s))
           if (z.get("saison"), z["liga"]) in je and z["team"] not in je[(z.get("saison"), z["liga"])]]
    for z in weg:
        pfad = "liga_tabellen?quelle=eq.ehv&liga=eq.%s&team=eq.%s" % (
            urllib.parse.quote(z["liga"], safe=""), urllib.parse.quote(z["team"], safe=""))
        if mit_saison:
            pfad += "&saison=eq." + urllib.parse.quote(z["saison"], safe="")
        ical.tabelle_loeschen(pfad)
    print("Tabellen: %d Ligen, %d Teams, %d nicht mehr dabei" % (len(je), len(neu), len(weg)))


def kommende(roh, jetzt, tage=30):
    """Noch nicht gespielte Ligaspiele der naechsten Wochen. Gespeichert wird
    davon nur, was einem Spiel von esrw.de entspricht: daran haengt die
    Vorgeschichte der Paarung (Version 1.22) - Liga und Namen wie beim EHV."""
    raus, bis = [], jetzt + datetime.timedelta(days=tage)
    for liste in roh.get("listen") or []:
        if liste["pfad"].startswith("/tournaments/"):
            continue
        roh_je = {str(x.get("id") or "").lower(): x for x in liste.get("spiele") or []}
        for z in portal.zeilen_aus(liste, "ehv"):
            s = roh_je.get(z["id"])
            b = zeit(z.get("beginn"))
            if not s or str(s.get("stand") or "").upper() in FERTIG or not b or b < jetzt or b > bis:
                continue
            raus.append({"id": z["id"], "quelle": "ehv", "beginn": z["beginn"], "liga": z["liga"],
                         "heim": z["heim"], "gast": z["gast"], "tore_heim": None, "tore_gast": None,
                         "zusatz": "", "url": ""})
    return raus


# ------------------------------------------------------------ Bericht deuten
def paar(t):
    m = re.match(r"\s*(\d+)\s*:\s*(\d+)", str(t or ""))
    return [int(m.group(1)), int(m.group(2))] if m else None


def spalten(tabelle):
    """Zeilen einer Tabelle als dict nach Kopfzeile. Leere Koepfe heissen _<Stelle>."""
    kopf = [k or "_%d" % i for i, k in enumerate(tabelle.get("kopf") or [])]
    return [dict(zip(kopf, z)) for z in tabelle.get("zeilen") or [] if any(z)]


def minuten(t):
    m = re.match(r"\s*(\d+):(\d+)", str(t or ""))
    return int(m.group(1)) if m else ganz(t)


def deuten(roh):
    """Rohe Abschrift eines Spielberichts -> das, was die App zeigt. None, wenn nichts Brauchbares dasteht."""
    if not roh or not isinstance(roh, dict):
        return None
    kurz = ([str(x or "").strip() for x in (roh.get("kurz") or [])] + ["", ""])[:2]
    tore = [ganz(x) for x in roh.get("tore") or []]
    if len(tore) != 2 or None in tore:
        return None

    def seite(team):
        return "h" if team and team == kurz[0] else "g" if team and team == kurz[1] else ""

    kopf, stand, sog = roh.get("kopf") or [], roh.get("stand_drittel") or [], roh.get("sog") or []
    drittel = []
    for i, name in enumerate(kopf[1:], 1):
        t = paar(stand[i]) if i < len(stand) else None
        s = paar(sog[i]) if i < len(sog) else None
        # Verlaengerung und Penaltyschiessen nur, wenn dort etwas war
        if name not in ("1", "2", "3") and not (t and sum(t)) and not (s and sum(s)):
            continue
        drittel.append({"name": name, "tore": t, "schuesse": s})
    fakten = [[l, v] for l, v in (roh.get("fakten") or [])
              if l and v and not re.match(r"geplant|ort$", klein(l))]
    c = roh.get("container") or {}

    def tab(art, nr=0):
        t = c.get(art) or []
        return t[nr] if len(t) > nr else {}

    team = [z for z in (tab("team-stats").get("zeilen") or []) if len(z) >= 3 and z[0]]
    torfolge = []
    for z in spalten(tab("goals")):
        vorlagen = [z.get("Vorlage von", ""), z.get("Vorlage 2 von", "")]
        torfolge.append({"p": z.get("Per", ""), "zeit": z.get("Zeit", ""), "stand": z.get("Spielstand", ""),
                         "marke": z.get("_3", ""), "art": z.get("GS", ""), "team": z.get("Team", ""),
                         "seite": seite(z.get("Team")), "schuetze": z.get("Erzielt von", ""),
                         "vorlagen": [v for v in vorlagen if v]})
    strafen = []
    for z in spalten(tab("penalties")):
        strafen.append({"p": z.get("Per", ""), "zeit": z.get("Zeit", ""), "team": z.get("Team", ""),
                        "seite": seite(z.get("Team")), "spieler": z.get("Spieler", ""),
                        "statt": z.get("Abgesessen von", ""), "min": minuten(z.get("PIM")), "grund": z.get("Vergehen", "")})

    def spieler(nr):
        return [{"nr": z.get("#", ""), "name": z.get("Spieler", ""), "pos": z.get("Pos", ""), "t": ganz(z.get("T")),
                 "a": ganz(z.get("A")), "pim": ganz(z.get("PIM"))} for z in spalten(tab("field-players", nr)) if z.get("Spieler")]

    def goalies(nr):
        return [{"nr": z.get("#", ""), "name": z.get("Spieler", ""), "schuesse": ganz(z.get("SA")), "gegentore": ganz(z.get("T-")),
                 "quote": z.get("Save %", "")} for z in spalten(tab("goal-keepers", nr)) if z.get("Spieler")]

    return {"stand": str(roh.get("stand") or "").strip()[:30], "kurz": kurz, "tore": tore, "drittel": drittel,
            "fakten": fakten, "team": [z[:3] for z in team], "torfolge": torfolge, "strafen": strafen,
            "spieler": [spieler(0), spieler(1)], "goalies": [goalies(0), goalies(1)]}


# ------------------------------------------------------------ Datenbank
def alle(pfad):
    raus, ab = [], 0
    while True:
        teil = ical.tabelle_laden(CFG, "%s&limit=1000&offset=%d" % (pfad, ab))
        raus += teil
        if len(teil) < 1000:
            return raus
        ab += 1000


def pruefen():
    return ical.spalte_da("spiel_berichte", "bericht_am")


def wunsch(zeilen, jetzt, je_lauf=JE_LAUF):
    """Welche Berichte jetzt holen? Erst die nie geholten, neueste zuerst. Ein
    Bericht wird am Tag danach noch einmal geholt - Strafen und Vorlagen
    traegt der Verein manchmal spaeter nach. Kam gar nichts (hat ist None),
    wird es eine Woche spaeter wieder versucht: oft lud nur die Seite nicht,
    und bis 1.44 war der Bericht damit fuer immer verloren."""
    fehlt, nochmal, leer = [], [], []
    for z in zeilen:
        b = zeit(z.get("beginn"))
        # Seit 1.22 stehen alle Ligaspiele da (fuer die Tabelle); Berichte
        # holt der Lauf weiter nur fuer die eigenen
        if not z.get("kennung") or not z.get("url") or not b or b > jetzt - datetime.timedelta(hours=3):
            continue
        am = zeit(z.get("bericht_am"))
        if not am:
            fehlt.append(z)
        elif am < b + datetime.timedelta(hours=30) and b > jetzt - datetime.timedelta(days=4) \
                and am < jetzt - datetime.timedelta(hours=12):
            nochmal.append(z)
        elif "hat" in z and z["hat"] is None and am < jetzt - datetime.timedelta(days=7) \
                and b > jetzt - datetime.timedelta(days=120):
            leer.append(z)
    fehlt.sort(key=lambda z: z["beginn"], reverse=True)
    return [{"id": z["id"], "url": z["url"]} for z in (fehlt + nochmal + leer)[:je_lauf]]


def iso_filter(d):
    return d.isoformat().replace("+", "%2B")


def ergebnisse_speichern(roh_pfad, wunsch_pfad):
    with io.open(roh_pfad, encoding="utf-8") as f:
        roh = json.load(f)
    neu = ergebnisse(roh)
    jetzt = datetime.datetime.now(BERLIN)
    kommt = kommende(roh, jetzt)
    bestand = {z["id"]: z for z in alle("spiel_berichte?select=id,kennung,beginn,liga,heim,gast,tore_heim,tore_gast,zusatz,url,bericht_am,hat:bericht-%3E%3Estand&order=id")}
    schreiben = []
    felder = ("kennung", "liga", "heim", "gast", "tore_heim", "tore_gast", "zusatz", "url")
    if neu or kommt:
        tage = sorted(zeit(z["beginn"]).date() for z in neu + kommt)
        von = datetime.datetime.combine(tage[0], datetime.time(), BERLIN)
        bis = datetime.datetime.combine(tage[-1] + datetime.timedelta(days=1), datetime.time(), BERLIN)
        esrw = alle("spiele_archiv?select=kennung,beginn,liga,paarung&and=(beginn.gte.%s,beginn.lt.%s)&order=kennung"
                    % (iso_filter(von), iso_filter(bis)))
        zu = zuordnen(neu + kommt, esrw)
        # Seit 1.22 jedes gespielte Ligaspiel, auch fremde (ohne Kennung):
        # daraus rechnet die App Tabelle und letzte Duelle. Kommende nur,
        # wenn sie einem Spiel von esrw.de entsprechen.
        for z in neu + kommt:
            e, alt = zu.get(z["id"]), bestand.get(z["id"])
            if z["tore_heim"] is None and not e:
                continue
            # Eine einmal gefundene Kennung bleibt, auch wenn die Zuordnung
            # diesmal nichts findet
            z = dict(z, kennung=e["kennung"] if e else (alt or {}).get("kennung"))
            if alt and all(alt.get(k) == z.get(k) for k in felder) \
                    and zeit(alt.get("beginn")) == zeit(z.get("beginn")):
                continue
            schreiben.append(z)
            bestand[z["id"]] = dict(alt or {}, **z)
    ical.tabelle_schreiben("spiel_berichte", schreiben)
    # Die Tabellen sind eine Zugabe: scheitern sie, holt der Lauf die
    # Spielberichte trotzdem, und der Fehler steht im Protokoll
    try:
        tabellen_speichern(roh, jetzt, neu, bestand.values())
    except Exception as e:
        antwort = ""
        try:
            antwort = e.read().decode("utf-8", "replace")[:300]
        except Exception:
            pass
        print("::warning::Tabellen nicht gespeichert: %s %s" % (str(e)[:120], antwort))
    w = wunsch(bestand.values(), jetzt)
    with io.open(wunsch_pfad, "w", encoding="utf-8") as f:
        json.dump(w, f)
    print("Ergebnisse: %d gespielt, %d kommend beim Verband, %d neu oder geaendert, %d Berichte zu holen"
          % (len(neu), len(kommt), len(schreiben), len(w)))
    return 0


def berichte_speichern(pfad):
    with io.open(pfad, encoding="utf-8") as f:
        roh = json.load(f)
    jetzt = datetime.datetime.now(BERLIN).isoformat()
    ids = [r["id"] for r in roh if re.fullmatch(r"[0-9a-f-]{36}", str(r.get("id") or ""))]
    if not ids:
        print("Berichte: keine geholt")
        return 0
    # In Stuecken zu 40: 160 Kennungen in einer Adresse waeren ueber 6000
    # Zeichen, und manche Proxys schneiden lange Adressen ab
    bestand = {}
    for i in range(0, len(ids), 40):
        for z in alle("spiel_berichte?select=*&id=in.(%s)&order=id" % ",".join(ids[i:i + 40])):
            bestand[z["id"]] = z
    zeilen, gut = [], 0
    for r in roh:
        alt = bestand.get(r.get("id"))
        if not alt:
            continue
        # Seite nicht erreicht: ohne Stempel, der naechste Lauf holt sie
        if r.get("fehler") and not r.get("daten"):
            continue
        b = deuten(r.get("daten"))
        # Ein leerer Bericht ersetzt keinen vollen
        if not b and alt.get("bericht"):
            continue
        gut += 1 if b else 0
        zeilen.append(dict(alt, bericht=b, bericht_am=jetzt))
    ical.tabelle_schreiben("spiel_berichte", zeilen)
    print("Berichte: %d geholt, %d gedeutet" % (len(roh), gut))
    return 0


def main(argv):
    if argv[:1] == ["--pruefen"]:
        ja = pruefen()
        ziel = os.environ.get("GITHUB_OUTPUT")
        if ziel:
            with io.open(ziel, "a", encoding="utf-8") as f:
                f.write("berichte=%s\n" % ("ja" if ja else "nein"))
        print("Spielberichte: %s" % ("ja" if ja else "nein, erst schema.sql (v90) einspielen"))
        return 0
    if argv[:1] == ["--ergebnisse"] and len(argv) == 3:
        return ergebnisse_speichern(argv[1], argv[2])
    if argv[:1] == ["--speichern"] and len(argv) == 2:
        return berichte_speichern(argv[1])
    if argv[:1] == ["--zahlen"]:
        return zahlen_rechnen()
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
