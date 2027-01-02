# ESRW App – wie hier gearbeitet wird

Schiedsrichter-Einteilungen des ESRW als PWA auf **www.esrw.app**
(GitHub Pages aus `docs/`), dazu ein Python-Teil, der stündlich per
GitHub Actions läuft.

## Aufbau

| Teil | Datei | Aufgabe |
|---|---|---|
| Oberfläche | `docs/index.html` | Markup **und das ganze CSS** (Schichten, siehe unten) |
| Öffentliche Logik | `docs/app.js` | Start, Spielplan, Spielseite, Archiv, Änderungen, Karte |
| Mitgliederbereich | `docs/mitglieder.js` | Konto, Abrechnung, Rechnung, Info, Notizen |
| Adminbereich | `docs/admin.js` | Alles unter „Pflege“ (seit 363) – lädt nur, wer Admin ist oder Rechte hat. Bekommt über `adminKern()` in `mitglieder.js`, was es von dort braucht |
| Attrappe | `docs/attrappe.js` | Nachgestelltes Supabase, nur bei `"mock": true` geladen |
| Rechnung | `docs/rechnung.js` | PDF der Gebührenabrechnung (eigener PDF-Schreiber) |
| Scanner | `docs/scan.js` | Dokumentenscanner (Kamera, Ecken, Entzerren, Filter), erst beim ersten Scan geladen. Dieselbe Datei läuft als Worker und rechnet dort |
| Portal | `docs/portal.js` | Alle Spiele von EHV und DEB, Kollegen geben sich frei (seit 359, DEB seit 360, **startet abgeschaltet, nur Admins**) – erst beim Öffnen von `#portal` geladen |
| Offline | `docs/sw.js` | Service Worker, netz-zuerst |
| Anleitung | `docs/tutorial/index.html` | www.esrw.app/tutorial – eigene Seite, Kapitel als `<section>`, Pflegehinweise im Kopf. Knopfnamen wie in der App: wer einen umbenennt, ändert ihn hier mit |
| Einteilungen holen | `esrw_ical.py` | esrw.de auslesen, Feeds, `daten.json`, Protokoll |
| Spielpläne der Verbände | `spielplan_holen.mjs`, `spielplan_portal.py` | ehv-nrw.de und deb-online.live ablesen (Workflow `spielplan.yml`, viermal am Tag), nach `portal_spiele` und `portal_aenderungen` schreiben |
| Spielberichte | `spielbericht.py`, `spielbericht_holen.mjs` | Endstand und Bericht der EHV-Spiele (seit 1.20), im Workflow `spielplan.yml` nach dem Speichern, Tabelle `spiel_berichte` |
| Dateien sichern | `dateien_sichern.py` | Belege, Scans, Fotos einmal die Woche verschlüsselt als Artefakt (seit 1.55, Workflow `dateien-sichern.yml`) |
| Saisonwechsel proben | `saison_probe.py`, `tests/saison_probe.js` | Trockenlauf mit Kopien, läuft in `sicherung_probe.py` mit (seit 1.55) |
| Push | `push_senden.py` | Web Push über den Workflow |
| Abgleich mit dem Verband | `verband_abgleich.py` | Abweichende Zeiten und Hallen für den Push an die Admins (seit 2.05), rechnet wie `hallenAbgleich()` in `app.js` |
| Geschützter Speicher | `ablage.py` | Holt und legt die Daten und Sicherungen bei Supabase ab (seit 1.73, Ablagen `daten` und `sicherungen`, v97) |
| Tresor | `tresor.py` | AES-256-GCM für die Daten in `docs/` |
| Datenbank | `supabase/schema.sql` | Tabellen und Zugriffsregeln, fortlaufend v1…vN |

Kein Paketmanager, kein Bauschritt, keine Abhängigkeiten im Browser
ausser Leaflet (nur für Karten) und supabase-js, beide in `docs/fremd/`.

## Sprache und Stil

* **Deutsch**: Bezeichner, Kommentare, Commit-Nachrichten, Oberfläche.
  Kommentare in ASCII (`ae`, `oe`, `ue`, `ss`) – der Rest mit Umlauten.
* Kommentare erklären **warum**, nicht was. Keine Kommentare, die den
  Code wiederholen.
* Vanilla JS im Stil der Umgebung: `var`, `function`, keine Pfeilfunktionen,
  keine Klassen, `document.createElement` bzw. der `h()`-Helfer in
  `mitglieder.js`.
* Kein `confirm()`: Nachfragen laufen seit Fassung 329 über das Blatt
  `nachfrage()` (in `mitglieder.js` als `ctx.nachfrage`). Für eine
  bestehende Stelle reicht `if (!gefragt(fn, this, arguments)(text)) return;`
  – die Funktion braucht dafür einen Namen (`function weiter() {…}`), und
  vor der Frage darf nichts stehen, was zweimal laufen nicht verträgt.

## Änderungen an den grossen Dateien

`docs/app.js` und `docs/mitglieder.js` sind mehrere tausend Zeilen lang.
Änderungen laufen über ein **Patch-Skript im Scratchpad**, geschrieben mit
dem Write-Tool:

```python
def datei(pfad, paare):
    s = io.open(pfad, encoding='utf-8').read()
    for a, b in paare:
        assert s.count(a) == 1, (pfad, s.count(a), a[:90])   # Einzeltreffer
        s = s.replace(a, b)
    io.open(pfad, 'w', encoding='utf-8', newline='\n').write(s)
```

**Nie über ein Bash-Heredoc** – die Shell frisst hier Backslashes, aus
`\n` wird ein echter Zeilenumbruch und aus `\\u00e4` ein kaputtes Zeichen.
Umlaute und Sonderzeichen im Patch-Skript als echte Zeichen schreiben,
nicht als `\u…`-Fluchtsequenz.

## CSS

Alles in `docs/index.html`, in Schichten ("Design 1…14", "Runde 15…21").
**Spätere Blöcke gewinnen** – eine Korrektur muss also hinter die Regel,
die sie überschreiben soll; im Zweifel ans Ende ("Nachtrag"). Bei
gleicher Spezifität gewinnt die letzte Regel, bei höherer die
spezifischere: `.mg-zeile input` schlägt `.mg-zeile > *`.

### Der Präfix `:root[data-design="neu"]` bleibt

Seit Fassung 204 gibt es nur ein Design, und das Attribut steht fest
am `<html>`-Tag – die 146 Selektoren mit diesem Präfix sehen deshalb
nach Altlast aus. Sie sind keine: der Präfix trägt Spezifität, auf die
sich andere Regeln verlassen.

Gemessen (Fassung 206, Browser-Pane, alle berechneten Stile vorher und
nachher verglichen): pauschal entfernt ändern sich **1018 von 1128
Elementpositionen**. Auch die vorsichtige Auswahl – nur die 72 Regeln
ohne gleichlautendes präfixloses Gegenstück – ändert über 14 Seiten
noch an drei Stellen etwas, darunter die 44-px-Tippflächen der
Leaflet-Knöpfe: Leaflet bringt dieselbe Regel mit, und sein Stylesheet
kommt per JS, also später.

Ein Selektorvergleich findet das nicht. Wer den Präfix doch anfassen
will, misst vorher – Regel für Regel, in jedem Thema und jeder
Fensterbreite.

### Feste Stufen (seit Fassung 369)

Schrift: `--s-xs` 12, `--s-s` 13, `--s-m` 14, `--s-l` 16, `--s-xl` 20,
`--s-2xl` 24, `--s-3xl` 28 px bei normaler Handyschrift. Nach Aufgabe: xs
Marke, s Nebenzeile, m Text und Paarung in Karten, l Name einer Zeile, xl
Seitentitel. Ecken: `--radius-xs` 4, `--radius-s` 8, `--radius-m` 12,
`--radius` 20, `--radius-pille`; innen immer kleiner als außen. Eine Zahl
statt einer Stufe meldet `test_feste_stufen` in `test_esrw.py`, dort stehen
auch die Ausnahmen mit Grund.

Vor dem Umstellen gemessen: `getComputedStyle` zählt auch die CSS-Variablen
auf, und zwar bei jedem Browserstart in anderer Reihenfolge. Wer zwei
Fassungen vergleicht, lässt alles mit `--` weg, sonst ist jedes Element
„anders“.

### Muster für Seiten (seit Fassung 368)

* **Liste zum Aufklappen**: Überschrift `.falt-titel`, darunter eine Karte
  `.falt-gruppe` mit Zeilen. Eine Zeile ist `details.falt` mit
  `summary.falt-kopf` (Name links als `b`, Stand rechts als `.falt-wert`)
  oder, wenn sie nur wohin führt, ein `a`/`button` mit `.falt-kopf`. In
  `mitglieder.js` bauen das `faltZeile()` und `faltKnopf()`, in `app.js`
  `statZeile()`. Der Pfeil kommt aus dem CSS. Einzelheiten gehören in die
  Zeile, nicht als weitere Karte auf die Seite.
* **Blatt als eigene Seite**: Rechnung und Rechnungslauf stehen allein
  (`BLATT_ALLEIN` in `mitglieder.js`). `blattAllein()` meldet Titel und
  Rückweg an `app.js` (Ereignis `mg-blatt`), der Pfeil im Kopf schließt
  dann das Blatt statt die Seite.
* **Spielseite nach dem eigenen Spiel**: `karteAbschnitt(titel)` sortiert nach
  `RANG`. Eine neue Karte dort braucht einen Eintrag in der Liste, sonst
  landet sie ganz unten.
* **Start** (seit Fassung 370): große Karte, „Zu erledigen“, Diese Woche,
  „Danach“, unten die Zeilen in `#start-liste`. Eine Aufgabe setzt
  `aufgabe(name, zeile)` in `app.js` an ihren Platz aus `AUFGABEN`, `null`
  nimmt sie weg: jede Quelle setzt nur ihre Zeile, nichts wird geleert. Das
  Spiel der großen Karte steht in `el("held")._spiel` und fehlt deshalb in
  der Woche und unter „Danach“. Auf der eigenen Karte steht „Anrufen“
  (`anrufKnopf()`), auf der eines Kollegen weiter „Teilen“.
* **Spiel abgeben** (seit Fassung 371, „Kann nicht, jemand übernimmt“ auf der
  Spielseite): eine Gespann-Korrektur wie unter „Korrigieren“, darf also nur,
  wer `darf("korrekturen")` hat. Hing schon eine Rechnung am Spiel, schreibt
  `rechnungBeimAbgeben()` sie mit derselben Nummer auf das nächste eigene
  Spiel um, wenn das noch keine hat, sonst entfällt sie. Fehlt dabei die
  Anschrift, holt das nächste PDF sie nach (`felder.anschrift_offen`).
  Auswahl im Blatt: `nachfrage({ wahl, suche })`, eine Zeile mit `_wert`
  liefert diesen Wert.
* **Rechnung löschen** (seit Fassung 372, an jeder Rechnung und beim
  Abgeben): `loeschPlan()` entscheidet. Dahinter nur Rechnungen für kommende,
  unbezahlte Spiele: die rücken eine Nummer auf, der Zähler geht mit zurück.
  Sonst bleibt die Nummer eine Lücke – eine schon verschickte Rechnung wird
  nie umnummeriert. „Entfällt“ bleibt für Rechnungen, die beim Verein liegen.
  Trägt esrw.de jemand anders ein, fragt Start („Zu erledigen“ →
  „Rechnung freigeben“, `rechnungenOhneSpiel()`): nur für kommende Spiele und
  nur mit geladenen Einteilungen, sonst fehlte jedes Spiel. „Behalten“ setzt
  `felder.behalten`, dann wird nicht mehr gefragt.
* **Abgegeben ist nicht abgesetzt** (seit Fassung 372): verschwindet jemand
  aus einem Spiel, das bei anderen weiter steht, trägt der Eintrag im Lauf
  `weiter` („Nicht mehr eingeteilt“), und wer sich selbst herausgenommen hat
  (`von` der Korrektur), bekommt keinen Push (`selbst`). Eine reine
  Gespann-Korrektur zählt nicht als Korrektur am Termin (`_korrektur_kern()`):
  das übrige Gespann sieht einen Gespannwechsel, kein „Spiel geändert
  (Betreiber)“.
* **Doch selbst pfeifen** (seit Fassung 374): beim Abgeben trägt die neue
  Zeile der Besetzung `statt` (wer abgegeben hat). `abgabeVonMir()` findet
  sie, die Karte „Abgegeben“ schreibt dieselbe Korrektur mit dem alten Namen
  zurück, `rechnungZurueck()` holt eine umgeschriebene Rechnung
  (`felder.umgeschrieben.von`) zurück, solange sie offen ist. Meldet esrw.de
  dasselbe Gespann wie eine reine Gespann-Korrektur, löscht der Lauf sie
  (`besetzung_korrigieren(…, erledigt)`), danach gilt wieder esrw.de. Wer sich
  so zurückholt, bekommt keinen Push über sich selbst (`selbst` auch bei „neu“).
* **Reiter Kollegen** (seit Fassung 375): `zeigeTelefonbuch()` baut
  Abschnitte (`falt-titel` und Karte) aus `kollegenZeile()`. Gespann oben,
  auch wer keine Nummer hat; der Rest ohne Nummer zugeklappt, die Suche
  findet alle. `telefonZeile()` bleibt für die Pflege und die Vorschau im
  Profil – wer die Liste ändert, ändert nicht beide.
* **Bully, nicht Anstoß** (seit Fassung 375): in allem, was man sieht, auch
  in Kalender und Push, seit Version 1.10 auch statt „Anpfiff“ und
  „Spielbeginn“ (nur die Gebührenordnung sagt weiter Spielbeginn). Bezeichner und Schlüssel (`t["anstoss"]`, die
  Einstellung `beginn: "anstoss"`) bleiben. Ältere Protokolleinträge tragen
  das Feld noch als „Anstoß“: `feldName()` in `app.js` und `feld_kurz()`
  in `push_senden.py` zeigen es als Bully, alle Abfragen nehmen beide.
* **Ersatz finden** (seit Fassung 374, Funktion `ersatz`): `ersatzPruefen()`
  und `ersatzFolge()` in `app.js` rechnen ohne DOM und stehen im
  Spielplantest. Frei heißt: kein Spiel, das sich überschneidet, und
  rechtzeitig vom Spiel davor bzw. zum Spiel danach (Luftlinie × 1,3 bei
  70 km/h plus 15 Minuten, ohne Lage einer Halle 60 Minuten). Ausgangspunkt
  ist die Halle davor, sonst der selbst geteilte Wohnort (`wohnorte`, v15).
  Seit 375 auch dann der Wohnort, wenn zwischen dem Spiel davor und dem
  Treffpunkt Zeit für Heimweg, eine Stunde zu Hause und Hinweg bleibt
  (`zuhause`; ohne Wohnort ab drei Stunden, `ERSATZ_HEIM_OHNE_ORT`).
  `ersatzInfo()` nennt das Spiel dahinter mit Uhrzeit und Halle
  (`ersatzSpielSatz()`), die Auswahl dasselbe über `ersatzTag()`.
  Keine Route je Kollege: der OSRM-Server ist ein Gemeingut. Die Daten holt
  `ersatzDaten()` in `mitglieder.js` mit denselben Ladern wie
  `extrasLaden()`; die Auswahl „Wer übernimmt?“ sortiert gleich. Gespann und
  eigene Rolle über `ersatzRolle()`: das Spiel der Spielseite kommt aus
  `daten.spiele` und hat keine eigene Rolle.
* **Ersatz merkt sich Anfragen** (seit Version 1.10): je Spiel und Kollege
  im localStorage `ersatz-anfragen` (`ersatzMerken()`, nur dieses Gerät);
  Spiele, die länger als einen Tag vorbei sind, fallen beim Schreiben weg.
  „Anfrage“ zeigt `ersatzAnfrageText()` im Blatt und schickt per WhatsApp,
  SMS oder Teilen. „Sagt zu“ öffnet `spielAbgeben()` mit dem Namen, ohne
  `darf("korrekturen")` nur den Hinweis auf esrw.de. Rechnet ohne DOM, im
  Spielplantest.
* **Was ist neu** (seit Version 1.10): `VERSIONEN` in `app.js`, neueste
  vorn, Seite `#versionen`. Jede Freigabe bekommt dort einen Eintrag
  (`test_versionsnummer`); einer mit `leise: true` steht nur in der Liste
  und holt die Karte „Neu in der App“ auf Start nicht zurück.
* **Erst Beta, dann für alle** (seit Version 1.20, Vorgabe des Betreibers):
  alles Neue bekommt einen Eintrag in `FUNKTIONEN` (`app.js`) mit fünftem
  Feld `"beta"` und Standard `false`. Solange die Tabelle `funktionen` nicht
  `aktiv = true` sagt, sieht es nur ein Admin (`betaSicht()`: `profile.admin`,
  Admin-Modus an, kein Testmodus), mit `betaMarke(k)` daneben. Freigeben:
  Admin → Funktionen → „In Beta“ → „Für alle freigeben“; ausschalten legt es
  zurück in die Beta. Liest die Neuerung Daten, schützt die Zugriffsregel mit
  `funktion_an('…')` (v90) dasselbe. Punkte in `VERSIONEN` als
  `[Text, Funktion]` stehen nur da, wo die Funktion zu sehen ist
  (`versionPunkte()`). Für Mitglieder darf sich vor der Freigabe nichts
  ändern – Durchgang als Admin **und** als Mitglied.
* **Freigeben nimmt mit, was es braucht** (seit 1.79): `funktionBraucht()` liest
  das aus „Braucht „Name““ am Ende der Beschreibung in `FUNKTIONEN`. Der
  Klicktest gibt jede Beta einzeln frei und öffnet sie als Mitglied; die Seite
  dazu steht in `BETA_SEITE`.
* **Paarung anzeigen** (1.81, Beta `paarung_umbruch`): `paarungSetzen(el, text)`,
  im Mitgliederbereich `ctx.paarungSetzen`, statt `amStueck(paarung)`. Sie
  bricht am Strich um; der Text im Element bleibt derselbe.
* **Jahresmappe** (1.82, Beta `jahresmappe`): `mappePanel()` und
  `jahresmappeLaden()` in `mitglieder.js`. Vorgabe des Betreibers: überall
  ohne Gewähr, nur private Nutzung, keine Steuerberatung. Was dort
  dazukommt, trägt den Hinweis mit (`MAPPE_KURZ`, `MAPPE_LANG`,
  `mappeFuss()`). Auf Start steht sie nur im Januar und Februar.
* **Beta-Pakete** (1.82): jede neue Beta gehört in genau ein Paket in
  `BETA_PAKETE` (`app.js`), der Spielplantest prüft es.
* **Gruppen unter Admin → Funktionen** (1.90): jede Funktion gehört in genau
  eine Gruppe in `FUNKTION_GRUPPEN`, jedes Beta-Paket auch (Spielplantest).
* **Nutzung zählen** (1.90, Beta `nutzung`, v101): nur Summen je Woche, nie
  Konto, Gerät, Uhrzeit, Spiel oder Name; das Portal kommt nicht vor. Was
  gezählt wird, steht in `NUTZUNG` (`app.js`): eine neue Seite oder Funktion
  bekommt dort eine Zeile und `nutzen("…")` an der Stelle, an der sie wirklich
  benutzt wird. Gezählt wird erst nach der Freigabe, Admins nie (App und
  `nutzung_zaehlen()`). Auf dem Gerät liegt davon nichts, nur der Schalter
  `nutzung-aus`. Unter drei Besuchen steht keine Zahl: bei wenigen Mitgliedern
  ließe sich sonst raten, wer es war.
* **Aufbau der Spielseite** (1.93, Beta `spielseite`): `SPIEL_REIHE` und
  `SPIEL_ZU` in `app.js` sagen je „vor“ und „nach“ dem Spiel, wo eine Karte
  steht und ob sie zugeklappt ist. Eine neue Karte braucht einen Eintrag in
  `SPIEL_KARTEN`, `SPIEL_TITEL` und `SPIEL_REIHE`, sonst landet sie unter der
  Spiel-ID. Die eigene Wahl liegt unter `spielseite` (wandert mit dem Konto).
  Anfahrt lässt sich nicht ausblenden: dort stehen Absage und Änderung. Ohne
  die Beta gilt weiter `RANG`. Freigegeben am 17.12.2026.
* **Werkzeuge der Abrechnung** (1.91, Beta `abrechnung_werkzeuge`): Knopf neben
  der Saison, Seite `panelInhalt.alle`. Jedes Werkzeug steht allein
  (`WERKZEUG_BLATT`, `werkzeugAuf()`, Titel über `blattTitel()`), der Pfeil im
  Kopf führt zu den Werkzeugen zurück. Titel kurz halten: was nicht in den Kopf
  passt, kürzt `titelAnpassen()` auf das letzte Wort. Ohne die Beta bleibt
  `WEITERE` unter der Liste. Die Anleitung beschreibt
  seit der Freigabe (16.12.2026) den neuen Weg.
* **Zähler der Rechnungsnummern** (1.94): `zaehlerGilt()`, `zaehlerStand()` und
  `zaehlerNach()` in `mitglieder.js` sind die einzigen Stellen, die ihn deuten.
  `nummer` ist die nächste Zahl, `nummer_fuer` das Präfix, zu dem sie gehört:
  jedes Jahr zählt für sich. Nach dem Löschen steht er hinter der letzten
  verbliebenen Rechnung (`loeschPlan().zaehler`), nie höher. Ein von Hand
  kleiner gesetzter bleibt. Steht er zu weit, bietet `zaehlerHinweis()` die
  richtige Nummer an, von selbst ändert sich nichts: Lücken können Absicht sein.
* **Pfeil zurück auf jeder Seite außer Start** (1.94, Vorgabe des Betreibers):
  `zurueckWeg()` in `app.js`, auch auf Seiten aus der Leiste unten. Der
  Klicktest meldet jede Adresse ohne.
* **Vier Betas in 1.94**: `absprachen_zeilen` (`thema()` in `spielExtras()`),
  `kopf_spiel` (`miniSpiel`), `start_anpassen` (`startPanelRendern()`, dieselben
  Schlüssel wie die Einstellungen) und `plan_ansichten` (Schlüssel
  `plan-ansichten`, wandert mit dem Konto). Freigegeben am 17.12.2026,
  Anleitung nachgezogen.
* **Neue Version holen** (1.95): `versionPruefen()` in `app.js` vergleicht
  `app.js?v=` der Seite mit `APP_VERSION`, beim Start und beim Zurückkommen aus
  dem Hintergrund (höchstens alle zehn Minuten). Neu geladen wird nur in den
  ersten acht Sekunden und nur, wenn niemand etwas offen hat
  (`geradeBeschaeftigt()`), sonst steht „Neue Version · antippen“ oben. Nicht an
  `sw.js` festmachen: Cloudflare hält `.js` vier Stunden fest.
* **Ansicht als Standard** (1.95, Beta `plan_standard`): `d: true` an höchstens
  einer Ansicht. `filterLaden()` nimmt sie nur, wenn es in dieser Sitzung noch
  keinen Filter gibt: wer vom Spiel zurückkommt, behält seinen.
* **Verlauf in der Nutzung** (1.91): `nutzungVerlauf()` vergleicht die letzten
  vier vollen Wochen mit den vier davor, erst ab 20 Besuchen je Block. Die
  laufende Woche zählt dafür nicht.
* **Diagramme** (1.92): `balkenDiagramm()`, `anteilDiagramm()` (zwei Teile) und
  `saeulenDiagramm()` in `app.js`. Jeder Wert steht am Balken, nie nur im
  `title` oder nach einem Tipp; der letzte Parameter ist der Satz oben, was man
  sieht. Für Zahlen wie „1.250 €“ Zeilen statt zwölf Säulen. Beta `diagramme`
  für Statistik und Jahresüberblick.
* **`als()` im Zugriffstest nimmt alles zurück**: wer prüft, was ein Aufruf
  hinterlässt, braucht einen eigenen Block wie `zaehlt()`.
* **Bestätigte Hinweise in der Attrappe**: `abrechnung_ok` und
  `abrechnung_ok_fassung` stehen am Profil, nicht in `einstellungen`. Bis 1.80
  sah der Klicktest deshalb statt der Abrechnung nur „Bevor es losgeht“.
* **Spielbericht** (1.20, Beta `spielbericht`): `spielbericht.py` ordnet die
  gespielten EHV-Spiele über `passung()` (wie in `portal.js`) den Spielen aus
  `spiele_archiv` zu und holt je Lauf höchstens 160 Berichte (`JE_LAUF`,
  bis 1.41 waren es 40; zwölf Minuten Grenze in `spielbericht_holen.mjs`),
  einen am Tag danach noch einmal. Geholt heißt `bericht_am` gesetzt: danach
  kommt das Spiel nicht wieder dran. Seit 1.45 zwei Ausnahmen: war die Seite
  nicht erreichbar, bleibt der Stempel weg; kam ein leerer Bericht, wird er
  wöchentlich wieder versucht (bis 120 Tage nach dem Spiel). Nur EHV, der DEB fehlt noch. `spielberichtKarte()` in
  `app.js` zeichnet ihn, `strafName()` übersetzt die Vergehen; Unbekanntes
  bleibt roh, statt geraten zu werden.
* **Viele Saisons** (seit 1.50, v92, Vorgabe des Betreibers: gelöscht wird
  nichts, auch keine Namen in alten Berichten): Berichte lädt die App je
  Saison (`saisonsLaden()`, `saisonFilter()`, danach `inSaison()`), die Wahl
  erscheint ab zwei Saisons. `liga_tabellen` trägt `saison`;
  `tabellen_saison()` nimmt die des neuesten Ergebnisses, nicht die des
  Kalenders, sonst läge die alte Tabelle im August in der neuen Saison.
  `saison_zahlen` hält die Summen je Saison und Liga, gerechnet von
  `saison_zahlen_rechnen()` in der Datenbank nach jedem Abruf.
* **Sicherung der Berichte je Saison** (seit 1.50): `sicherungen/saisons/`,
  geschrieben wird montags und nur bei Änderung. Die tägliche Sicherung
  enthält von `spiel_berichte` nur Spiel und Endstand. Zurück: erst die
  tägliche Datei, dann jede Saisondatei. Die Probe liest beides zusammen.
* **Rekorde** (1.50, Beta `rekorde`, `#rekorde`): `rekorde()` in `app.js`
  rechnet ohne DOM und ohne Namen. Was am Spielverlauf hängt, zählt nur bei
  vollständiger Torfolge.
* **Keine Antwort ist nicht leer** (seit 1.51): `supabaseRest()` liefert bei
  einem Fehler `null`. `alleZeilen()` wirft dann, statt eine leere Liste zu
  melden – bis 1.50 verschwanden so selbst angelegte Spiele. Jeder Aufruf
  braucht ein `catch`. In der Attrappe nachstellen: `mock_<tabelle>` auf
  `null` setzen.
* **Störung zeigen, nicht verschlucken** (seit 2.07): eine Seite, die nicht
  laden kann, nimmt `nichtGeladen(ziel, satz, e, nochmal)` in `mitglieder.js`
  (in `app.js` `leerZustand()` mit „Noch einmal versuchen“). Nach Löschen und
  Ändern `ging(r)` fragen, sonst steht die Zeile kommentarlos wieder da
  (`test_nichts_still`). `rechnungenLaden()` liefert bei einer Störung eine
  leere Liste mit `fehler`: wer daraus „noch keine Rechnung“ schließt, fragt
  das vorher ab, sonst schreibt jemand eine Rechnung doppelt.
* **Alle Reiter teilen sich `inhalt`** (seit 2.07): wer im Mitgliederbereich
  etwas nachlädt, fragt danach `reiter`, sonst schreibt die alte Seite sich
  über die neue. Der Klicktest öffnet jede Seite zweimal („Zweimal“).
* **Rechnungen ohne Netz** (2.08, Beta `rechnungen_offline`): der letzte Stand
  liegt unter `mg_rechnungen_stand`. Die Liste trägt dann `stand` **und**
  `fehler`: zum Ansehen reicht sie, geschrieben oder abgehakt wird daraus nichts.
* **Das eigene Spiel nennt immer das ganze Gespann** mit Vor- und Nachnamen
  (Vorgabe des Betreibers): `gespannNamen(s)`, nie „Mit Alex“.
* **Zwei Spiele an einem Tag** (2.09, Beta `spieltag_kette`): `tagesSpiele()` und
  `ketteDazwischen()` in `app.js`, gezeichnet auf der großen Karte. Was dort steht,
  fehlt unter „Diese Woche“ und „Danach“: beide fragen `obenGezeigt(s)`, nie
  `_spiel` allein. Im Klicktest ist das `s12`.
* **Was beim Speichern gelöscht wird, muss vorher geladen sein** (2.10): das
  Profil löscht Wohnort und Freigaben, wenn der Haken fehlt. Kam beim Öffnen
  keine Antwort, war der Haken auch leer. `teilenBekannt` und `kontaktBekannt`
  halten das auseinander; ein neues Feld dieser Art braucht dasselbe.
  `sperrenAm()` meldet eine Störung als `_fehlt`, nie als „niemand gesperrt“.
* **Spielberichte in der Statistik** (2.10): `berichteBlock()` hat die eine
  Saisonwahl und reicht die Saison an beide Karten weiter.
* **Geänderte Formulare fragen beim Verlassen** (2.11): ein Kasten mit Feldern,
  die erst ein Knopf speichert, trägt `data-wache="Name"`, und nach dem
  Speichern kommt `ctx.wacheFrei()`. Nicht für Felder, die von selbst speichern
  oder einen Entwurf haben (`entwurfFeld()`). `ruhigNeu()` zeichnet nicht, solange
  `wacheOffen()` etwas nennt. Seitenwechsel ohne Adresse gehen über `wacheVor()`.
  „Rückgängig“ (2.12) sucht den Kasten danach wieder: steht er erst nach einem
  Tipp da, nennt `data-wache-knopf` den Knopf als Selektor oder `_wacheAuf` am Kasten
  eine Funktion; `_wacheAuf = false` heißt: „Rückgängig“ wird nicht angeboten.
* **Bewegung** (2.12): erst steht der Endstand, dann gleitet das Bild dorthin
  (`element.animate`), nie umgekehrt. Vorher `darfBewegen()` fragen. `history.state.nr`
  sagt, ob es vor oder zurück ging: `replaceState(history.state, …)`, nicht `null`.
  Filter im Spielplan rufen `planBewegt()`, nicht `zeigePlan()`.
* **Jede Karte eines Spiels ruft `spielMarke(el, s)`** (2.13): daran findet
  `karteZumSpiel()` sie nach dem Zurück (Schrumpfen, Aufleuchten), und daran hängt
  das Kurzmenü (Beta `kurzmenue`, `kurzmenue(s)`). Ob ein Spiel das eigene ist,
  sagt `eigenesSpiel(s)`, nie `s.rolle`: auf fremden Karten ist das deren Rolle.
* **Suchwort markieren** (2.13): `markenNeu()`, dann `markenSetzen(el, frage)`, ohne
  das Markup zu ändern (`::highlight(suchwort)`).
* **Filter im Spielplan stehen als Marken da** (2.14): ein neuer Schalter gehört in
  `planMarkenListe()` und `planMarkeWeg()`, sonst filtert er, ohne dass es dasteht.
* **Tagesleiste** (2.14): `planTagSicht()` markiert den sichtbaren Tag, die Klasse
  `tag-folgt` an `#plan` tauscht, was klebt: Leiste oder Zeitraumkopf.
* **Andere Halle vorschlagen** (2.14, Beta `halle_vorschlag`): `halleWaehlen()`
  liefert einen Namen aus `daten.adressen`. Die Pflege übernimmt ihn für das eine
  Spiel (`spiel_korrekturen`) oder für alle Heimspiele (`vereine_extra`). Nach jeder
  Änderung dort `betreiberNeu()`: das lädt seit 2.14 auch die Korrekturen.
* **Vorschläge** (2.15, Beta `zeit_vorschlag`): Halle und Uhrzeit sind Zeilen in
  `rueckmeldungen` (`geraet` „Hallenhinweis“ oder „Zeithinweis“), geschrieben von
  `vorschlagSenden()`. Was daraus wurde, liest `vorschlagStand()` aus der Antwort:
  wer in der Pflege übernimmt oder ablehnt, nimmt `VORSCHLAG_JA` bzw. `VORSCHLAG_NEIN`
  wörtlich, sonst zeigt die Spielseite „beantwortet“. Gleiche Vorschläge bündelt
  `vorschlaegeBuendeln()`, abgehakt werden immer alle (`x.ids`).
* **Vorschlag zurückziehen** (2.16, Beta `vorschlag_zurueck`, v109): `vorschlagWeg()` löscht
  nur eigene, ungeprüfte Zeilen und liefert `false`, wenn die Datenbank nichts löschte.
  Die Pflege fragt vor jedem Übernehmen `nochOffen(x)`. Ein Grund bei „Bleibt so“ steht
  hinter `VORSCHLAG_NEIN`, deshalb `indexOf(…) === 0` und nie `===`.
* **Tagesansicht** (2.16, Beta `plan_tag`): `tagesPlan()` und `tagNachbarn()` rechnen ohne DOM,
  `zeigeTagansicht()` zeichnet. Eine neue Ansicht im Spielplan gehört in `planModus()`,
  `zeigePlan()` (`ohneListe`), ins Wischen und in die Pfeiltasten.
* **Woche und „Danach“ auf Start** (2.17): `wochenZeilen(w)` sagt, welche Spiele unter der Woche
  stehen, `inDieserWoche(p)` nimmt genau die aus „Danach“. Wer das eine ändert, ändert das andere mit,
  sonst fehlt ein Spiel ganz.
* **Nach dem Abpfiff** (2.17, Beta `route_heim`): `wegDanach()` rechnet ohne DOM, `zielDanach(s)` liefert
  die Adresse. Ab dem Bully zeigt die große Karte schon das nächste Spiel, deshalb die eigene Zeile
  `heimwegZeile()`.
* **Leere Absprachen** (2.17): `thema(…, leer)` in `spielExtras()` macht aus einer leeren Zeile einen Knopf.
  Eine Klasse mit `width:100%` wie `.mg-neben` gehört nicht in eine Flex-Zeile.
* **Hell und dunkel** nur noch unter Einstellungen → Aussehen (2.17), nicht mehr im Kopf.
* **„Weiteres“ in zwei Gruppen** (2.18): eine neue Zeile dort gehört unter „Abrechnung“ oder unter
  „Spiel“ (`gruppenTitel()`). Die Überschriften stehen nur da, wenn es beide Gruppen gibt, nach dem Spiel nie.
* **„Erledigt“ an einem Vorschlag ändert das Spiel** (2.19, Vorgabe des Betreibers), unter „Gemeldete Probleme“
  wie unter „Hallen und Zuordnung“. Was sich ändert, sagt `vorschlagPlan()` (ohne DOM, im Abrechnungstest),
  geschrieben wird nur über `vorschlagUebernehmen()`: erst ändern, dann abhaken. Ohne Änderung: „Bleibt so“.
  Eine falsche Halle gilt dort nur für das eine Spiel, nie für alle Heimspiele.
* **Stand an zugeklappten Karten** (2.19): `karteStand(karte, text)` auf der Spielseite, kurz („2 Dokumente“).
  Der Titel der Karte steht nicht allein im `h4`: wer ihn liest, lässt `.abschnitt-stand` weg.
* **Notiz zur Halle** (2.19, Beta `notiz_halle`): `notizZurHalle(s)`, nur eigene Notizen früherer Spiele.
* **Schärfe im Scanner** (2.20): `schaerfe()` in `scan.js` misst 0 bis 1, `null` heißt leeres Blatt, unter
  `UNSCHARF` liest man normale Schrift kaum noch. `aufnehmen()` nimmt das schärfste von drei Bildern; löst die
  App selbst aus, wartet sie bei Unschärfe höchstens zweimal. Nie mehr als zwei große Flächen zugleich halten.
  Wer die Grenze ändert, prüft auch ganz verwischte Schrift: die sah bei der ersten Fassung wie ein leeres Blatt aus.
* **Stichwörter über der Notiz** (2.20, Beta `notiz_knoepfe`): `notizKnoepfe(ta, beginn)` an beiden Notizfeldern
  (Spielseite, Spielmappe). Uhrzeit nur rund ums Spiel, gefragt wird nach der Nummer, nie nach dem Namen.
* **Angefangener Scan** (2.21): liegt in der IndexedDB `esrw-scan-entwurf`, nur wenn `oeffnen()` ein `konto` bekommt.
  `scannen(titel, belege, sp)` gibt das Spiel mit, damit er nicht still beim falschen landet; eine neue Stelle
  tut das auch. Solange `fragtNoch` gilt, löscht kein Schließen den Entwurf (`schliessen(null, true)`).
* **Lichtfleck** (2.21): `lichtfleck()` in `scan.js` hält die Automatik höchstens 2,6 Sekunden auf.
* **Meldungen unten** (2.22): `toast()` verschwindet beim Seitenwechsel, wenn sie älter als 0,8 Sekunden ist. Fehler
  (`warn`) und Meldungen mit Knopf bleiben. Wegwischen geht bei allen.
* **Ende des Spiels** (2.22, Beta `spielende`): `spielMinuten(liga, drittel)` rechnet ohne DOM, `null` heißt: nichts
  anzeigen. Die Drittellänge kommt aus den Berichten der Liga (`drittelHolen()`). Nur zum Ansehen: „Ersatz finden“
  und „Nach Hause“ rechnen weiter mit `spieldauer_minuten`.
* **Dokument am Spiel per Push** (2.22, Beta `dokument_push`): `dokument_nachrichten()` in `push_senden.py`, gemerkt in
  `push_gesendet` mit Spiel und `angelegt`, nie mit der `id`: nachgereichte Seiten bekommen eine neue Zeile.
* **Name eines Scans** (2.22): `scanName()`, nur für Dokumente. Bei Belegen stehen Art und Betrag im Namen.
* **Adminbereich** (2.23): jeder Bereich hat die Adresse `#mitglieder/admin/<bereich>`, hinein geht es nur über
  `adminHinein()` oder diese Adresse, nie über `kern.adminBereich` mit `zeigeReiter()`: sonst führt die Zurück-Geste hinaus.
  Ein neuer Bereich braucht eine Zeile in `adminAbschnitte()`, einen Platz in `ADMIN_GRUPPEN` und bei langem Namen
  einen kurzen in `ADMIN_KOPF`. Erklärungen gehören in `hilfe()`, nicht als Absatz über die Knöpfe. „Was ansteht“
  zeigt nur, was etwas braucht, der Rest steht unter „Alles andere“.
* **Eine Seite je Kollege, je Verein, eine für das System** (2.24, nur Admins): `#mitglieder/admin/kollegen/<slug>`,
  `#mitglieder/admin/vereine/<Name>`, `#mitglieder/admin/system`. Wer, steht in `kern.adminWer`. Zeilen baut `aktenZeile()`.
  Ein Teil von „System“ (`SYSTEM_TEILE`) behält seine Adresse und öffnet dort die passende Zeile. Telefonliste, Anzeigenamen und
  Anschriften stehen für Admins nur noch in der Suche und am Fuß der Listen (`nebenbei()`), für Helfer wie bisher. Was es an
  beiden Stellen gibt, kommt aus einer Funktion: `kontoHelfer()`, `namenZeile()`, `vereinEintrag()`.
* **Ruhige Seiten** (2.24): auf Start zeigt `aufgabenSichtbar()` ab fünf Aufgaben nur drei, dringende (`.achtung`) zuerst. Die Teile
  der Statistik sind Reiter und werden erst beim Öffnen gezeichnet (`statReiterLeiste()`). Nach dem Spiel liegen Dokumente und
  Bewertung als Zeilen in „Nach dem Spiel“ (`nachZeile()`). „Mehr“ zählt auf dem Gerät mit, was man öffnet (`mehr-oft`).
* **Änderungen je Spiel** (2.25): `aendBuendeln()` in `app.js` macht aus mehreren Änderungen an einem Spiel einen Eintrag mit erstem und
  jetzigem Stand, für die Liste und das Banner auf Start. Gebündelt wird nur nach der Kennung, nie nach `href`. Wer zählt, zählt Bündel.
* **Zeile in der Zeile** (2.25): `.falt-nest` (Einstellungen → Anmeldung). Suche und Sprungziel (`#einstellungen/konto-passkey`) öffnen auch
  die äußere. **„Verwalten“** auf der Seite eines Kollegen und einer Halle: `verwaltenZeile()`, nur mit `betaSicht()`.
* **Profil speichert selbst** (2.26): `jetztSichern()` in `zeigeEinrichtung()` schreibt nur, was sich geändert hat. Ein neues Feld gehört in `soll`
  (`selbstSichern()`), zu den Hörern darunter und in `zeile` (Einrichten hat weiter einen Knopf). Die Heimatadresse gilt erst, wenn sie gewählt ist,
  nur sie trägt noch `data-wache`. Was andere sofort sehen oder etwas löscht, fragt vorher.
* **Hallenhinweise einmal** (2.26): auf der Hallenseite nur in der Liste. Den Streifen „Offiziell“ zeichnet `streifen()` nur, wenn die Liste ihn nicht hat.
* **Keine Reiterzeile im Mitgliederbereich** (2.27): jede Seite dort braucht einen Platz in der Leiste unten oder eine Zeile unter „Mehr“,
  sonst kommt niemand hin. Unter „Mehr“ liegen Rundgang, Anleitung, Diagnose und Melden in „Hilfe und App“, in den Einstellungen Startseite,
  Leiste, Bereiche und Extras in „App anpassen“, der Push-Schalter in „Push und Mitteilungen“ (`#konto-push`).
* **Zeilen auf der Spielseite** (2.27): eine Karte, die von Haus aus zu ist, trägt `als-zeile`. `zeilenVerbinden()` fasst aufeinanderfolgende
  zu einer Karte zusammen und läuft bei jeder Änderung an `#spiel-inhalt` von selbst.
* **Ein Kopf je Tag** (2.27): `tagesKopf(d, n)` im Spielplan, im Monat und auf der Hallenseite. Auf der Karte steht dann kein Datum mehr.
* **Fettschrift** (2.27): 700 für Titel, Paarung und Betrag, 600 für Namen und was man antippt, sonst 500. Je Zeile nur eins davon fett.
* **Der Stand unter dem Titel** (2.27) ist im Normalfall ausgeblendet (`ruhig`), sichtbar nur alt, offline oder mit neuer Version.
* **Auf Start nur Zeilen** (2.28): Änderungen, Meilenstein und Rückblick sind Aufgaben (`aufgabe()`), keine eigenen Karten. Was nur zum
  Ansehen ist, steht auch in `AUFGABE_NUR_INFO`, dann fehlt allein die Überschrift „Zu erledigen“. Kleine Zeile darunter: `unterZeile()`.
* **Saisonwahl ist ein Auswahlfeld** (2.28): `saisonWahl()`, überall dieselbe.
* **Karte bei „Zusammen fahren“** (2.28): nur mit Einträgen. `streckeZeigen()` zeichnet sie sonst über `_zeichnen` nach.
* **Keine Fußzeile, wenn man angemeldet ist** (2.28): „Hilfe zu …“ (letzte Seite) und esrw.de stehen unter Mehr → Hilfe und App. Die Elemente
  im Fuß bleiben, ohne Anmeldung sieht man sie weiter.
* **Anmeldeseite** (2.29): `zeigeAnmeldung(modus)` mit `.anmelde-wahl` (Anmelden, Konto anlegen gleich groß), darunter „Neu hier?“. Dort steht nur,
  was die App kann, nie etwas aus den Daten. Der Kopf der App ist auf dieser Seite ausgeblendet. Knopfnamen stehen auch in der Anleitung.
* **Filter im Archiv** (2.29): hinter `#archiv-filter-knopf`, gesetzte als Marken in `archivMarken()`. Ein neues Feld gehört dort hinein.
* **Strafrechner** (2.29): die Stärke steht in `.rechner-oben` und bleibt stehen, was läuft und die Erklärungen folgen unter den Mannschaften.
* **Warten auf die Freischaltung** (2.30): `zeigeWarten()`, für jedes Konto ohne `frei()`. In der Attrappe mit `mock_wartet`. Das Ereignis
  `mg-wartet` meint nur noch Einträge, die auf Netz warten.
* **„Info“ unter Mehr** (2.30) steht nur da, wenn `zaehler()` `infoDa` meldet; `infoGilt()` entscheidet für Zeile und Seite.
* **Was vorher galt** (2.15, Beta `aenderung_karte`): `altZeile(s)` an jeder Karte,
  vier Tage aus dem Protokoll und aus `s._orig`. Eine neue Spielkarte ruft sie auch.
* **Ein alter Spielplan vergleicht nicht mit** (2.15): `verbandFrisch()` in `app.js` und
  `frisch()` in `verband_abgleich.py` lassen einen Verband weg, der zwei Tage nicht ankam.
* **„Noch nie“ braucht ein volles Archiv** (2.14, Beta `halle_erstmals`): die Liste aus
  `archivSpiele()` trägt `luecke`, wenn eine Quelle schwieg, und reicht nie weiter
  zurück als die App. `hallenErstmals()` fragt beides, der Text sagt, seit wann.
* **Der DEB lässt automatische Abrufe nicht mehr zu** (seit 30.12.2026, HTTP 403).
  Nicht umgehen. Seit 01.01.2027 ist der Abruf aus (Vorgabe des Betreibers): `quelle`
  in `spielplan.yml` nennt nur `ehv`, in `LAEUFE` steht `aus: true`.
* **Vor `.zahl` in einem neuen Baustein** Innenabstand prüfen: die Kacheln der
  Statistik heißen so, das hob die Stufen der Abrechnung bis 2.08 auf 88 px.
* **Testdaten für Berichte** (seit 1.51): `tests/klicktest/berichte.mjs`.
  Vorher sah der Klicktest Strafen, Ligen und Rekorde nur leer. Wer ein Feld
  im Bericht ergänzt, ergänzt es dort. `drittelJeLiga()` schätzt die
  Spielzeit aus allen Berichten einer Liga, nie aus einem einzelnen.
* **Namen der Vergehen** (seit 1.53): `STRAF_NAMEN` ist die amtliche Liste aus
  dem EGREP-Handbuch des Verbands (v24.04, seit 1.54 in `STRAF_LISTE`), nicht umformulieren. Der Schlüssel
  ist der Code ohne Bindestrich und Ziffer. `UNSP-O` ist „Vergehen
  Offizieller“, nicht „Unsportliches Verhalten“ (`UN-SP`).
* **Vergehen nachschlagen** (1.54, Beta `strafcodes`, Regeln → Strafen):
  `strafSuche()` sucht in `STRAF_LISTE` nach Code, Namen und den Suchwörtern
  der dritten Spalte. Ein neuer Alltagsname für ein Vergehen gehört dorthin.
* **Kurzregeln** (1.96, Beta `kurzregeln`, v102, Regeln → Kurzregeln): alle
  Regeln des IIHF-Regelbuchs in eigenen Worten, je Regel ein Link auf die
  PDF-Seite (`seite`). Der Text liegt nur in der Tabelle `kurzregeln`, nie im
  Repository; eingespielt wird er mit einer eigenen SQL-Datei, die nur lokal
  liegt. Wo das Regelbuch nicht eindeutig ist, steht es in `kurzregeln_offen`:
  lesen nur Admins und Obmänner (`fremde_statistik()`), auch nach der Freigabe
  (Vorgabe des Betreibers). `regelnKurz()` und `kurzInhalt()` in `app.js`; im
  Klicktest erfundene Regeln.
* **Beta-Marke nur für Admins** (seit 1.96): `betaMarke()` liefert ohne
  `betaSicht()` nichts. Bis 1.95 sah ein Mitglied die Marke einer Beta neben
  einer freigegebenen Funktion (Klicktest, `plan_standard`).
* **Scanner** (`docs/scan.js`, 1.99, seit 2.00 für alle): sucht vier gerade
  Kanten statt der hellsten Fläche, `verfolgen()` glättet den Rahmen und
  entscheidet, wann ausgelöst wird, `aehnlich()` erkennt das schon aufgenommene
  Blatt. Gerechnet und als JPEG geschrieben wird im Worker (`packen()`):
  `canvas.toBlob()` in der Seite wartet auf Leerlauf und brauchte Sekunden.
  Seiten liegen als JPEG im Speicher, nie als Canvas (Grenze am iPhone). Wer
  `scan.js` ändert, erhöht `scan.js?v=` in `ladeScanner()`. Ohne DOM Rechnendes
  prüft `tests/test_scan.js`.
* **Belege mit Betrag** (2.00, Beta `beleg_stapel`): `belegeAblegen()` fragt Art
  und Betrag (und das Spiel, wenn es nicht feststeht). Beides steht im
  Dateinamen (`Parken_4-50_EUR.jpg`), gelesen wird es mit `belegName()` – nie
  den Pfad selbst zerlegen. „Tanken“ zählt nicht zu den Auslagen, Sprit steckt
  in den Kilometern. Beim Löschen bleibt der Betrag stehen und die App sagt es.
* **Bild oder nicht** (seit 2.01): immer `dateiIstBild(x)`, nie nur der Titel –
  ein Beleg heißt „Parken 4,50 €“, die Endung steht nur im Pfad. Hochgeladen
  wird mit `sichererName()`, der die Endung beim Kürzen behält.
* **Seite nachreichen** (2.01, Beta `seite_nachreichen`): `seiteNachreichen()`
  liest die Seiten mit `scanSeiten()` (`rechnung.js`) aus dem PDF. Das kann nur
  Dateien, die `blatt()` selbst geschrieben hat, sonst `null` – wer `blatt()`
  ändert, ändert `scanSeiten()` mit (Abrechnungstest). Die alte Datei geht erst
  weg, wenn die neue eingetragen ist. Dieselbe Funktion liefert die Vorschau
  eines Scans (Beta `beleg_bilder`).
* **Hallenhinweise** (2.01, Beta `hallen_eigene`, v105): eine Zeile für
  Spielseite, Hallenseite und Spielmappe, `hinweisZeile()`. Ändern und Löschen
  immer mit `.select()`: verbietet es eine Zugriffsregel, meldet Supabase keinen
  Fehler, sondern null Zeilen.
* **Falsche Halle berichtigen** (2.03): esrw.de nennt oft keinen Ort, dann gilt
  die Halle des Heimvereins aus `venues.json` bzw. Admin → Vereine. War sie
  falsch, reicht der neue Eintrag nur für kommende Spiele. Für gespielte gehört
  eine Zeile in `HALLE_BERICHTIGT`, in `esrw_ical.py` (Archiv) **und** in
  `mitglieder.js` (automatische Kilometer; bestätigte, bezahlte und
  abgerechnete Spiele bleiben).
* **Zeiten und Hallen mit dem Verband vergleichen** (2.04, Zeiten seit 2.05,
  v107, v108): `hallenAbgleich()` in `app.js`, gezeichnet von
  `verbandRendern()` in `admin.js` (Admin → Abgleich mit dem Verband), gezählt in „Was
  ansteht“ aus derselben Funktion. Liest `portal_spiele`, läuft deshalb nur bei
  `istAdminAn()`, auch später: vom Portal darf sonst niemand etwas merken. Der
  Verband schreibt „Stadt, Halle“; verglichen werden Stadt und Namenswörter
  (`halleLautVerband()`), neue Schreibweisen gehören in den Spielplantest.
  „Stimmt so“ steht in `namen_geprueft` mit der Art `halle` oder `zeit`. Den
  Push an die Admins rechnet `verband_abgleich.py` genauso, die Fälle stehen in
  beiden Tests. Ein auf einen anderen Tag verlegtes Spiel findet sich nur über
  `portal_aenderungen` (alter Termin); über eine Zeit wird nur etwas gesagt, wenn
  beide Vereine passen.
* **`istAbgesagt()` und `istAusgeblendet()` nehmen die Kennung**, nie das Spiel:
  mit dem Spiel liefern sie still `false` (bis 2.04 im Abgleich und im Portal).
* **Kilometer gehören zu einer Halle** (2.05, Beta `km_halle`): `halle` an
  `einsaetze` ist die Halle, zu der `km` eingetragen wurde (`kmGehoertZu()`), nicht
  die heutige. Weichen beide ab, bietet `kmHalleKarte()` die neue Strecke an.
* **Woher die Halle kommt** (2.04): `halle_quelle` in `daten.json` ist `ort`
  (steht auf esrw.de), `verein` (nur die Halle des Heimvereins) oder `hand`.
  Betas `halle_herkunft` und `halle_melden` auf der Spielseite; eine Meldung ist
  eine `rueckmeldungen`-Zeile mit `geraet = "Hallenhinweis"`, deren Text nach
  dem Heimverein mit `HALLE_FALSCH` beginnt.
* **Seiten ordnen** (2.03, Beta `seiten_ordnen`): `seitenOrdnen()` für
  Dokumente und Belege, gespeichert über `dokumentErsetzen()` bzw.
  `belegErsetzen()`. Fällt eine Seite weg, liegt der alte Scan im Papierkorb.
  Den Knopf „Seiten“ oder „+ Seite“ wählt `seitenKnopf()`.
* **Stimmt noch** (2.03, Beta `hinweis_stimmt`, v106): Tabelle
  `hallen_bestaetigt`, angezeigt wird nur die Zahl, nie wer. Ändert jemand den
  Text, verfallen die Bestätigungen (Trigger).
* **Symbole an Hallenhinweisen** (2.03, Beta `hinweis_symbole`): kommen aus den
  Wörtern im Text, `HINWEIS_THEMEN` in `mitglieder.js`; gespeichert wird nichts.
* **Leiste der Spielmappe** (2.03, Beta `mappe_leiste`): `mappeGriffe()`.
* **Kurzregeln nach Lage** (2.01, Beta `kurz_lage`): `KURZ_LAGEN` in `app.js`
  nennt nur Themen und Regelnummern, nie was gilt. Ein Alltagswort für die Suche
  gehört in die zweite Spalte, bei einem neuen Regelbuch die Nummern prüfen.
* **Eigene Felder in der Nachfrage** (2.00): `nachfrage({ inhalt, vorJa })`.
* **Zeitleiste im Querformat** (2.00, Beta `zeitleiste_gross`): das Manifest hält
  die App im Hochformat, deshalb dreht `zeitleisteGross()` sein Blatt per CSS.
* **Push in Admin → System** (seit 1.96): `push_lauf` bekommt nur eine Zeile,
  wenn etwas zu senden war. `mitLauf` in `LAEUFE` nimmt dann den Lauf der
  Einteilungen als Lebenszeichen.
* **Saisonwechsel** (geprüft in 1.54): Ablauf, Handgriffe und Speicherorte
  stehen in `konzept_saisonwechsel.md`. `tabellen_saison()` speichert eine
  Tabelle nur, wenn ihre Saison feststeht, sonst überschriebe die alte im
  August die neue oder umgekehrt. `startSaison()` wählt im Juli und August
  die letzte ganze Saison vor.
* **Was gelöscht wird** (seit 1.55) steht als Liste in
  `konzept_saisonwechsel.md`. Wer irgendwo ein Löschen einbaut oder eine
  Frist ändert, trägt es dort nach. Eine neue Ablage mit Dateien einer Person
  gehört in `konto_loeschen()` (v93) und `eigeneDateienWeg()`.
* **Ohne Anmeldung ist nichts zu sehen** (Vorgabe des Betreibers, 1.71, v95):
  `anon` hat in der Datenbank kein Recht mehr, an keiner Tabelle und keiner
  Funktion. Kein neues `to anon`; `test_zugriff.py` fragt alle Tabellen und
  Funktionen ohne Konto. Die App fragt die Datenbank erst mit Sitzung
  (`zugangKopf()` liefert sonst `null`). Einzige Ausnahme, vom Betreiber so
  entschieden (1.72, v96): die Registrierung liest aus `personen_liste` die
  Namen ohne Konto. Kommt keine Liste, wird getippt, `nameFinden()` belegt
  danach die Auswahl vor.
  Keine Einteilung in Issues, Protokolle oder ntfy, keine Bildschirmfotos und
  keine echten Namen in Tests und Kommentaren (`test_nichts_oeffentlich`).
* **Sicherungen haben einen eigenen Schlüssel** (1.71, `SICHERUNG_SCHLUESSEL`,
  `schluessel_sicherung()`): den `DATEN_SCHLUESSEL` hat jedes Mitglied auf dem
  Gerät. Er steht nur als Secret bei GitHub, nie in der Datenbank.
* **Daten im geschützten Speicher** (seit 1.73, v97): `ablage.py` legt nach
  jedem Lauf alles in die Ablage `daten`, die App liest dort (`holeDatei()` in
  `app.js`) und merkt sich jede Datei verschlüsselt im Cache `esrw-daten`. Vom
  Server liest sie nur noch, wenn beides fehlt.
  Fehlt das Gedächtnis, bricht der Lauf ab: sonst ginge jedes Spiel als neu
  per Push hinaus. Eine neue Datei für die App gehört in `oertlich()` **und**
  in die Regel „Einteilungen lesen“. `sicherungen` hat keine Regel und bekommt
  keine.
* **Neues Repository ohne Daten** (seit 1.74, Umzug im Dezember 2026): hier
  liegt nur Programmcode. Daten, Gedächtnis, Sicherungen und die Namen aus
  `config_privat.json` stehen in der `.gitignore`, `test_nichts_oeffentlich`
  prüft es. Kein Lauf committet mehr etwas; `wach_halten()` in
  `spielplan_anstossen.py` verhindert, dass GitHub deshalb die geplanten
  Läufe nach 60 Tagen abschaltet. Die Seite liefert `seite.yml` aus
  (Settings → Pages → GitHub Actions) und legt die Übergangskalender dazu.
  Jede neue Sicherung liegt zusätzlich 90 Tage verschlüsselt als Artefakt
  bei GitHub, sonst wäre sie mit Supabase zusammen weg.
* **Fehler beim Push** nur über `push_grund(e)` ausgeben (1.78): der Text der
  Ausnahme kann die Adresse des Geräts enthalten.
* **Dateisicherung und Protokolle sind öffentlich**: Artefakte und Issues
  kann jeder sehen. Dateinamen nur verschlüsselt, im Protokoll nur Zahlen,
  in Befunden der Saisonprobe nie ein Name.
* **Umbenannte Ligen** (1.55, Beta `liganamen`, Tabelle `liga_namen`, v93):
  zusammengelegt wird erst beim Lesen (`ligaZeilen()`, `ligaHeute()`), in der
  Datenbank bleibt jeder Name. Wer Berichte oder Summen über Ligen hinweg
  lädt, nimmt `ligaZeilen()` statt `alleZeilen()`.
* **Papierkorb** (1.60, Beta `papierkorb`, v94): wer etwas löscht, das ein
  Mitglied eingetragen hat, ruft erst `wegwerfen()` und löscht nur, wenn es
  nicht `null` liefert; Dateien bleiben liegen, wenn `drin` gesetzt ist.
  Zurück geht es in `ausDemKorb()`. Nach 30 Tagen räumt `papierkorb_leeren()`
  in `push_senden.py` auf, nur Dateien im eigenen Ordner der Person.
* **Meine Daten** (1.60, Beta `meinedaten`): `MEINE_DATEN` ist die Liste für
  Übersicht und Export. Jede neue Tabelle mit `user_id` gehört hinein, mit
  dem, der sie laut Zugriffsregel sieht (`test_meine_daten`).
* **Umbenannte Vereine** (1.60, Beta `vereinnamen`, Tabelle `verein_namen`):
  wirkt nur in der Vorgeschichte (`vereinAngleichen()`). `namen_geprueft`
  merkt sich „ist neu“ für Ligen und Vereine.
* **Seite Regeln** (neu in 1.61): stehen bleiben beim Scrollen nur die
  Reiter. Jeder Reiter hat eine Funktion (`regelnStrafen()`, `regelnZeiten()`,
  `regelnStaerken()`, `regelnBestimmungen()`), die mit Suchwort nur ihre
  Treffer zeichnet: das Suchfeld ruft alle vier. Inhalt entsteht erst beim
  Aufklappen (`regelnZeile()`). Von anderswo hin: `regelnOeffnen(teil, frage)`.
* **Kompletter Spielplan** (1.70, Beta `gesamtplan`, `#spiele`): `gesamtplan()`
  in `app.js` legt esrw.de, `spiel_berichte` und `portal_spiele` zusammen,
  jedes Spiel einmal (Kennung, sonst `zuordnen()` aus `portal.js`). Nur mit
  dem Recht `archiv`. Wer das Portal nicht sehen darf, bekommt dessen Spiele
  nicht und auch keinen Hinweis darauf.
* **Läufe und Stand** (1.70, Admin → System): `LAEUFE` in `admin.js` ist die
  Liste aller wiederkehrenden Abläufe mit Takt und der Grenze, ab der einer
  als ausgeblieben gilt. Ein neuer Workflow oder Job gehört dort hinein.
  „Was ansteht“ zählt aus derselben Funktion (`laeufeLaden()`). Keine Antwort
  heißt „keine Auskunft“, nie rot.
* **Zifferntastatur ohne Doppelpunkt** (bis 1.61 im Strafrechner): ein Feld
  mit `inputMode = "numeric"` für „1:24“ lässt sich am iPhone nicht ausfüllen.
  Zeiten bekommen zwei Felder.
* **Zeilen zählen**: `select("*", { count: "exact", head: true })`, nie
  `select("id", …)` – nicht jede Tabelle hat eine Spalte `id`, und jede
  solche Frage steht als Fehler im Protokoll von Supabase (bis 1.60).
* **GitHub lässt geplante Läufe aus** (seit 1.45): verlässlich kommt nur, was
  cron-job.org anstößt, und das ist `einteilungen.yml`. Dessen Job `spielplan`
  fragt mit `spielplan_anstossen.py`, ob seit dem letzten Termin ein Lauf von
  `spielplan.yml` da war, und stößt ihn sonst an. Die Termine stehen dort und
  im Zeitplan, der Test vergleicht beide. Seit 1.55 ebenso die wöchentlichen
  Läufe (`WOECHENTLICH`).
* **Zeitleiste und Farben im Spielbericht** (1.43, Beta `zeitleiste`):
  `zeitleiste()` in `app.js` rechnet ohne DOM. Der EHV meldet die Spielzeit
  durchgehend; die Drittellänge (20, 15, 12, 10) ist die längste, zu der jede
  Zeile passt, sonst lief die Uhr je Drittel. Heim ist überall `--viz-1`
  (blau), Gast `--viz-2` (orange) – an Strichen, Punkten und Tönungen, nie
  an der Schrift. Altersklassen in der Strafstatistik tragen `ligaFarbe()`
  wie im Spielplan. Seit 1.44 hängen die Farben an der Beta `berichtfarben`
  (aus: Klasse `ohne-berichtfarben` am `<html>`, die Muster bleiben): Tor ist
  ein Punkt, Strafe ein gestreifter Balken, in der Liste gestrichelte Kante.
* **Beta ganz aus** (seit 1.44): unter Admin → Funktionen → „In Beta“ schaltet
  der Schalter je Zeile eine Beta auch für Admins ab. Gespeichert als eigene
  Zeile `aus:<schlüssel>` in `funktionen` (`aktiv = true` heißt aus),
  `funktionGlobal()` fragt sie nur, solange die Funktion Beta ist.
* **`#bericht/<id>`** (seit 1.44): ein Spielbericht für sich, aus
  `spiel_berichte` nach `id`. „Meiste Strafminuten“ führt dorthin, weil die
  Spielseite nur Spiele kennt, die man selbst sehen darf.
* **Alle Ligaspiele in `spiel_berichte`** (seit 1.22): jedes gespielte
  EHV-Ligaspiel steht dort, auch fremde (ohne `kennung`), dazu die eigenen
  kommenden (Endstand leer). Daraus rechnen `ligaTabelle()` und
  `vorgeschichte()` in `app.js`; Berichte holt der Lauf weiter nur für Zeilen
  mit `kennung`. Wer Endstände liest, fragt `tore_heim=not.is.null`.
* **Regelbuch nur verlinkt** (seit 1.22): `REGELBUCH` und `STRAF_REGELN` in
  `app.js` nennen Nummer, Titel und PDF-Seite, kein Text daraus (alle Rechte
  beim Verband). Mit einem neuen Regelbuch ändern sich Adresse, Nummern und
  Seiten zusammen.
* **Ligaseite und Strafprofil** (1.30, Beta `ligaseite`, `strafprofil`): `#liga`
  und `#liga/<Liga>` rechnen mit `ligaSeite()` (Saison des neuesten Ergebnisses),
  das Strafprofil mit `strafProfil()` (Vergehen nach Namen, nicht nach Code).
  Die Tabelle kommt seit 1.31 vom Verband (`liga_tabellen`, v91, gelesen von
  `spielplan_holen.mjs`, gespeichert von `tabellen_speichern()` in
  `spielbericht.py`); nur wo sie fehlt, rechnet `ligaTabelle()` nach.
* **Strafen im Verband** (1.40, Beta `strafstatistik`, `#strafen`): `strafStatistik()`
  in `app.js` rechnet aus allen geholten Berichten Summen und Anteile – nie je
  Schiedsrichter, das wäre fremde Statistik. Leere Karten (Strafprofil, Zahlen,
  Spielbericht) nennen ihren Grund (`profilLeerText()`, `berichtFehltText()`),
  statt zu verschwinden.
* **Neu zeichnen im Hintergrund mit `ruhigNeu(fn)`** (seit 1.40): die
  `zeige*`-Funktionen springen nach oben, das ist nur beim Seitenwechsel
  richtig. Rückkehr in die App, erneuertes Token (`mg-sitzung` feuert dann
  ohne Wechsel), neue Funktionen oder Korrekturen gehen über `ruhigNeu`.
* **Supabase gibt je Abfrage höchstens 1000 Zeilen und kappt still** (bis 1.31
  lasen so Registratur, Archiv „alle Spiele“ und Korrekturen nur die ersten
  1000). Im Browser `alleZeilen()` (`app.js`) bzw. `alleSeiten()`
  (`mitglieder.js`, `kern.alleSeiten` in `admin.js`), immer mit eindeutigem
  `order`. In Python blättern `tabelle_laden()` und `api()` von selbst; eine
  neue gelesene Tabelle gehört mit ihrem Schlüssel in `PRIMAER`
  (`test_blaettern` prüft das).
* **Version je Gerät** (seit Version 1.10, v89): `versionMelden()` in
  `mitglieder.js` trägt `app_version` und `zuletzt` am eigenen Push-Abo
  ein, höchstens einmal am Tag. Lesen nur über `push_versionen()` (Admin,
  ohne Endpunkt und Schlüssel), zu sehen unter Admin → Push.

## Prüfen

* `node --check docs/*.js`, `python tests/test_esrw.py`,
  `node tests/test_abrechnung.js`, `node tests/test_spielplan.js` und
  `node tests/test_scan.js` –
  die ersten beiden laufen auch als Hook automatisch.
* Die beiden Node-Tests laden `docs/mitglieder.js` bzw. `docs/app.js`
  mit der Browser-Attrappe aus `tests/attrappe_browser.js` in Node und
  rechnen über die Luken `window.Mitglieder.pruefstand` und
  `window.ESRW.pruefstand`. Im Abrechnungstest stehen Beträge,
  Zuschläge, eigene Regeln, Fahrtkosten und Rechnungsnummern; im
  Spielplantest der Spielschlüssel, die Zeitraum-Gruppierung, die
  Ligagruppen, die Suchtexte und die Chipfarben. **Jeder Fall, der
  einmal falsch gerechnet hat, gehört danach als Zeile hinein.**
* In die Luken kommt nur, was ohne DOM rechnet. Was die Felder der
  Oberfläche liest – `planGefiltert()` etwa – gehört in den
  Browser-Durchgang, nicht an eine Attrappe.
* Aussehen immer im Browser-Pane: `preview_start {name: "docs"}`,
  Ansicht 375 px, einmal angemeldet und einmal abgemeldet durchklicken,
  Konsole auf Fehler, `document.documentElement.scrollWidth` gegen die
  Fensterbreite (kein horizontaler Überlauf).
* **Alle** Seiten, nicht nur die geänderten, und die Konsole auf
  `Uncaught` ansehen. `seit is not defined` in `zeigeStatistik()` lag
  von Fassung 204 bis 216 draussen und nahm die Statistikseite samt
  der Saisonliste darunter mit: in 204 verschwand die Variable, der
  Verweis blieb. `node --check` sieht das nicht – ein freier Name ist
  gültiges JavaScript, der Fehler kommt erst beim Aufruf. Ein
  Hash-Durchlauf über alle Ansichten kostet eine Minute:

  ```js
  for (var i = 0; i < ziele.length; i++) { location.hash = ziele[i]; await warte(650); }
  ```
* **Wer einen Block aus der Seite nimmt, sieht nach, was darin geladen
  wurde.** `aktualisiereSummen()` beginnt mit
  `if (!wurzel.querySelector(".mg-summenblock")) return;` – und holte
  darin die Rechnungsliste. Als der Summenblock in Fassung 250 nur noch
  in den Stufen zum Nachsehen stand, blieb `aufRechnung` in jeder
  Arbeitsstufe leer: die Stufen „Abrechnen" und „Unterwegs"
  verschwanden aus der Leiste, der Geldweg teilte sich nicht mehr auf.
  `node --check` und die Testläufe sahen davon nichts – gefunden hat es
  erst der Durchgang im Pane. Laden gehört dorthin, wo die Seite
  entsteht, nicht in einen Block, den es manchmal nicht gibt.
* **Einen Rückruf, den man einbaut, muss man auch auslösen.** In
  Fassung 259 kam `datenGeaendert` in den Kontext und rief `aktuell()`
  – `aktuell` ist aber die angezeigte Person, keine Funktion. Beim
  Start stand „aktuell is not a function" in der Konsole. Der
  Durchgang sah davon nichts, weil der Rückruf nur feuert, wenn
  wirklich ein Name geändert ist, und die Attrappe mit leerer
  `namen_alias`-Tabelle lief. Wer einen Pfad einbaut, der an eine
  Bedingung hängt, stellt die Bedingung in der Attrappe her – sonst
  prüft der Durchgang alles ausser der neuen Zeile.
* **Knöpfe auch auf einer frisch geladenen Seite antippen.** Die
  Kontokarte steht im Mitgliederbereich *und* in den Einstellungen. Der
  Knopf „Hinweis zur Abrechnung nachlesen“ rief `zeigeReiter()` – wer
  die App direkt in den Einstellungen öffnete, hatte den Bereich noch
  nicht, und `leeren(null)` warf (bis Fassung 356, gemeldet mit
  Bildschirmfoto). Wer vorher in der Abrechnung war, sah den Fehler
  nicht. Also je Seite neu laden, dann tippen; und wer etwas zeichnet,
  nimmt den Behälter, in dem der Knopf steht.
* **Der Klicktest tippt jeden Knopf an** (`tests/klicktest/`, seit
  Fassung 358, Workflow `klicktest.yml` nach jeder Freigabe): als
  Betreiber mit allen Extras, als Mitglied ohne, einmal ohne Konto. Er
  meldet Fehler, „undefined“ im Text, Überlauf und abgeschnittene Knöpfe.
  Extras und Funktionen liest er selbst aus `app.js`; eine neue **Seite**
  gehört von Hand in `LAEUFE` und in `ZIELE` oder `AUCH`.
* **Eine Adresse, die es nicht gibt, zeigt den Start.** `#spielplan` und
  `#kollegen` standen bis Fassung 365 im Klicktest – richtig heißen sie
  `#plan` und `#mitglieder/kollegen`. Beide Seiten waren nie geprüft, und
  der Test war grün. Seit 366 meldet er eine solche Adresse als Fehler.
* **Der Layout-Wächter** (`tests/klicktest/layout.js`, seit Fassung 366)
  misst jede Seite bei 320, 375, 768 und 1200 px, hell und dunkel, einmal mit
  großer Handyschrift und beim Antippen jeden Zustand: schiefe Reihen, klebende oder ungestaltete Knöpfe,
  Auswahlfelder und Aufklapper ohne Pfeil, abgeschnittene Hinweise in
  Feldern, Schrift in Feldern unter 16 px (dann zoomt das iPhone), Kontrast
  unter 3:1, Kopfzeile und Inhalt nicht bündig. Nur diesen Teil, auf Wunsch
  für eine Seite: `node tests/klicktest/klicktest.mjs <ordner> layout [#seite]`.
  Was Absicht ist, bekommt dort eine Ausnahme mit Grund.
* Paarungen, Uhrzeiten und Zeilen mit „·“ gehen vor dem Anzeigen durch
  `amStueck()` (`app.js`, im Mitgliederbereich `ctx.amStueck`): keine Zeile
  beginnt mit dem Trenner, „17:00 Uhr“ und „50 km“ bleiben zusammen. Nur für
  die Anzeige – nie für Schlüssel, Suche oder das, was gespeichert wird.
* **„Nicht bezahlt“ heißt nicht „offen“.** Seit Fassung 358 gibt es
  entfallene Rechnungen (`felder.entfallen`): kein Geld, aber auch keine
  Forderung. Wer wissen will, ob noch Geld kommt, fragt
  `rechnungOffen(rg)`, nie `!rechnungBezahlt(rg)`. Dasselbe gilt in
  `push_senden.py`.
* **Im Pane hängt der Seitenübergang.** Liegt es im Hintergrund,
  zeichnet es keine Bilder, und `startViewTransition` ruft seinen
  Rückruf nie auf: die Adresse wechselt, die alte Seite bleibt stehen.
  Vor einem Durchlauf `document.startViewTransition = undefined`.
* **Zähler und Liste kommen aus derselben Funktion.** In Fassung 276
  zählte die Leiste `zuPruefen` (Lücken *und* falsche Beträge), die
  Liste darunter filterte weiter `hatLuecke`. Am Knopf stand „Prüfen –
  10 Spiele", darunter lagen acht Karten, und die beiden Spiele mit
  falschem Betrag – der Anlass des ganzen Umbaus – waren nirgends zu
  sehen. `node --check` und die Testläufe sahen davon nichts: beide
  Funktionen sind für sich richtig. Wer ein Prädikat erweitert, sucht
  **alle** Stellen, die es benutzen – `grep -n` auf den alten Namen,
  nicht nur die, die man gerade umbaut.
* **Ein Ablauf an zwei Stellen wird an beiden korrigiert.** Eine
  geschriebene Rechnung hakte das Spiel sofort als bezahlt ab. Bei der
  Einzelrechnung (`rechnungErzeugen`) war das behoben – im
  Rechnungslauf (`laufEine`) stand dieselbe Zeile weiter, und die
  Spiele sprangen dort bis Fassung 277 an „Geld“ vorbei ins Archiv.
  Wer eine Regel ändert, sucht jede Stelle, die denselben Schritt tut:
  `grep -n` auf das Feld (`bezahlt:`), nicht auf den Funktionsnamen.
* **Vor einem neuen Klassennamen `grep` auf den Namen.** In Fassung 311
  bekamen Leerzustände die Klasse `mit-bild` – die gab es schon für
  Avatarfotos, mit `color:transparent` und `text-indent:-999px`. Bild
  und Knopf standen da, der Satz dazwischen war unsichtbar. In
  Fassung 358 dasselbe mit `zahl`: die Ziffern der Strichliste saßen
  8 px zu tief, weil die Kacheln der Statistik so heißen.
  `node --check` und die Tests sahen nichts; gefunden hat es der
  Screenshot.
* **Backticks nie in ein doppelt gequotetes `python -c "…"`.** Bash
  führt sie als Befehle aus und setzt das (leere) Ergebnis ein – so
  verlor genau dieser Eintrag beim ersten Schreiben alle Code-Namen,
  ohne Fehlermeldung von Python. Texte mit Backticks gehören in ein
  Patch-Skript, geschrieben mit dem Write-Tool.
* **Einordnungen gegen echte Namen prüfen, nicht gegen erfundene.**
  `ligaEinordnen()` lief bis Fassung 277 mit allen Tests durch – die
  Tests kannten „RL West", esrw.de liefert „Senioren RLW". Die
  Herrenregel prüfte `\bRL\b`, das W dahinter ließ sie durchfallen, und
  die Regionalliga landete in der Bezirksliga: HSR 100 statt 160 €,
  angezeigt als „falsch“. Die echten Ligennamen stehen im Klartext in
  der Historie (`git show 9a2e5732:docs/daten.json`, ins Scratchpad,
  danach löschen); jeder davon steht jetzt als Zeile im
  Abrechnungstest.
* **Eine neue Spalte im `select` braucht einen Rückfall.** `rechnungenLaden()`
  fragte `gezahlt_am` (v54) mit ab; fehlte die Spalte, scheiterte die
  Abfrage, und `.catch` machte daraus still eine leere Liste. Die App sah
  wochenlang keine einzige Rechnung – nach dem Einspielen des Schemas
  standen alle auf einmal als offen da. Neue Spalten erst mit, bei Fehler
  ohne sie fragen (`holen(mit).catch(function () { return holen(ohne); })`).
* **Wer eine Zeile streicht, sucht, wer ihre Variablen noch liest.** Mit dem
  Gesamtkalender fiel in `esrw_ical.py` auch die Menge `gesehen` weg, aus der
  weiter unten die Anzahl der Spiele kommt. Die Tests waren grün, der
  stündliche Lauf brach ab. `main()` läuft in keinem Test: nach jeder Änderung
  dort einmal `python esrw_ical.py` in einer Kopie des Ordners.
* **Zwei Funktionen gleichen Namens: die zweite gewinnt überall.**
  `offeneRechnungen` stand bis Fassung 284 zweimal in `mitglieder.js`
  (Liste → Summe, Slug → Startseite); die Rechnungsübersicht bekam ein
  Promise statt einer Summe. `node --check` meldet das nicht. Vor jedem
  Freigeben:

  ```bash
  grep -oE "^  function [A-Za-z0-9_]+" docs/mitglieder.js | sort | uniq -d   # ebenso app.js, admin.js, portal.js
  ```

  Für Variablen gilt dasselbe: `nachreichenLaeuft` merkte bis Fassung 364
  zwei Abläufe zugleich, und nach einem Funkloch blieb die Rechnungsliste
  leer. Seit 365 sucht `test_doppelte_namen` in `test_esrw.py` nach beidem.
* **`background` als Kurzform löscht `background-image`.** Spätere Regeln
  setzten so die Farbe der Auswahlfelder und nahmen den gezeichneten Pfeil
  mit – über zwanzig Felder sahen bis Fassung 364 aus wie Textfelder. Wer
  nur die Farbe meint, schreibt `background-color`. Ebenso `display`: eine
  Tippflächen-Regel mit `display:flex` holte eine ausgeblendete Überschrift
  auf der Spielseite zurück.
* **Schrift selbst ausliefern** (seit 1.76): Manrope liegt in `docs/fonts/`,
  nichts mehr von Google laden (`test_schrift_lokal`).
* **Kein Skript von fremden Servern** (seit 1.77): supabase-js und Leaflet
  liegen in `docs/fremd/`, Version im Dateinamen, Prüfsumme im Code
  (`test_nichts_von_fremden`). Text von Kollegen nie als HTML: Leaflet liest
  jede Zeichenkette in `bindPopup` und `bindTooltip` als HTML, also
  `kartenText()`.
* **Abmelden räumt das Gerät** (seit 1.78): `geraetLeeren()` in
  `mitglieder.js`. Wer etwas Persönliches im localStorage ablegt, trägt den
  Schlüssel in `PERSOENLICH` ein. Meldet sich ein anderes Konto an, geht alles
  außer `VOM_GERAET`. Nie etwas vom Gerät ins Konto schreiben, ohne zu wissen,
  wem es gehört.
* **Erst bestätigt, dann zählt die Registrierung** (v103): `neues_konto()` legt
  beim Registrieren nur das leere Profil an. Name, Obmann und Einladung
  (Admin, Freischaltung) kommen erst mit `email_confirmed_at` – vorher konnte,
  wer eine eingeladene Adresse kannte, die Einladung verbrauchen, und
  erfundene Adressen belegten Namen aus der Liste.
* **Spieldokumente ohne `.doc`** (seit 1.97): das alte Word-Format kann Makros
  tragen und ginge an das ganze Gespann; `.docx` kann das nicht.
* **Absender setzt die Datenbank** (v99): eine neue Tabelle mit `user_id` und
  `slug` oder `name`, die andere lesen, gehört in die Liste bei
  `absender_echt`.
* **Neue Dateien erst `git add`, dann testen**: `test_nichts_oeffentlich` liest
  `git ls-files`. Bei 1.76 war der Test vor dem Commit grün und hielt danach
  den stündlichen Lauf an.
* **Angemeldet ist nicht freigeschaltet** (seit 1.75, v98): den Namen wählt
  man bei der Registrierung selbst, er ist bis zur Freischaltung ungeprüft.
  `mein_slug()` liefert ihn deshalb erst danach. Eine Regel `using (true)` für
  `authenticated` gilt auch für Fremde, die sich nur registriert haben. Wer
  mit dem Service-Schlüssel etwas nach Namen verschickt, filtert selbst
  (`nur_freigeschaltete()` in `push_senden.py`).
* **Zugriffsregeln fragt man die Datenbank, nicht den Text.**
  `tests/test_zugriff.py` (Workflow `zugriffsregeln.yml`, seit Fassung
  359) spielt `schema.sql` in eine Wegwerf-Postgres und fragt als
  Betreiber, Obmann, Mitglied und ohne Konto. Läuft bei jeder Änderung am
  Schema; erst wenn er grün ist, gehört die Datei in den SQL-Editor. Neue
  Tabellen bekommen dort ihre Zeilen.
* **Die Auswertung steht am Ende der Testdatei.** In
  `test_spielplan.js` stand `if (fehler.length) process.exit(1)` bis
  Fassung 358 vor den Fällen ab 344 – was dort fehlschlug, blieb ohne
  Folgen. Neue Fälle kommen vor „Ergebnis“.
* Tippflächen: alles, was man antippt, ist 44 px hoch. Gemessen wird
  mit `elementFromPoint` um die Elementmitte, **nicht** nur mit
  `getBoundingClientRect` – das sieht ein `::after` nicht und meldet
  die Kopfknöpfe falsch als zu klein. Die Kopfknöpfe liegen bei
  42 × 44 (36 px plus `::after -4px -3px`, 6 px Lücke); mehr ginge
  nur auf Kosten des Nachbarn. Für einen schnellen Überblick:

  ```js
  [].slice.call(document.querySelectorAll('button, a[href], input, select, summary'))
    .filter(function (e) { var r = e.getBoundingClientRect();
      return e.offsetParent && r.height && r.height < 44; }).length
  ```

  Node findet das nie – dort gibt es keine Layout-Engine.
* Die Attrappe für den Browser liegt nicht im Repository – `daten.json`
  mit `personen[].spiele` (nicht `termine`), `statistik.gesamt`,
  `rollen`, `hallen`, `adressen`, dazu `archiv.json`, ein leeres Array
  in `protokoll.json` und `archiv/<saison>.json`. Dazu im localStorage
  `mock_session` und `mock_funktionen` (ohne die sind alle Funktionen
  aus und halbe App unsichtbar). Hinterher alle vier Dateien löschen.
* Zum Testen `docs/supabase.json` auf `"mock": true` stellen – das ist
  die Attrappe im Browser. **Vor jedem Commit zurücksetzen.**
* Verschlüsselte Daten testen: Klartext aus der Historie holen, mit dem
  Probeschlüssel `UFJPQkUtU0NITFVFU1NFTC0zMi1CWVRFUy1MQU5HISE=`
  verschlüsseln, `mock_tresor` im localStorage setzen, hinterher die
  echten `.bin` mit `git checkout --` zurückholen.

## Veröffentlichen

`/freigeben` – oder von Hand (auch wenn nur `admin.js` oder `portal.js`
geändert ist, beide hängen an derselben Nummer): Attrappe zurücksetzen,
Version hochzählen (`app.js?v=1.01` in `docs/index.html` und
`VERSION = "v1.01"` in `docs/sw.js`, beide gleich), prüfen, committen,
`git pull --rebase && git push`, dann warten, bis www.esrw.app die neue
Version ausliefert (`curl -sL`, ohne `-L` kommt nur die 301).

**Nie eine Datei mit der neuen Nummer abrufen, bevor die Startseite sie nennt**
(2.31): Cloudflare merkt sich `mitglieder.js?v=…` vier Stunden. Wer zu früh
prüft, legt den alten Inhalt unter der neuen Nummer ab, und alle bekommen eine
gemischte App. Erst `app.js?v=` in der Startseite, dann den Rest.

### Versionsnummern (seit 1.01, Vorgabe des Betreibers)

Bis Fassung 375 zählte jede Runde eine Fassung hoch; danach kam 1.01.
Die Nummer hat immer zwei Stellen hinter dem Punkt:

* **kleine Runde** (Fehler, Design, Komfort): hinten eins hoch –
  1.01, 1.02, 1.03 …
* **großes Feature**: nächstes Zehntel, hinten null – 1.10, 1.20 …
  (nach 1.14 also 1.20)
* **ganz Großes** (etwa das Portal für alle): 2.00

Die App liest die Nummer aus `app.js?v=` (`APP_VERSION`) und zeigt sie
unter Mehr → Hilfe und App und in der Diagnose; Fehler und Meldungen
tragen sie in der Spalte `fassung` (Text). `test_versionsnummer` prüft,
dass `index.html` und `sw.js` dieselbe Nummer nennen und `VERSIONEN`
(Mehr → Hilfe und App → Was ist neu) mit ihr beginnt. Commits heißen
„Version 1.02: …“. In den Kommentaren bleibt „Fassung N“ für alles bis
375 stehen – das ist Geschichte, keine Altlast.

Die Läufe committen nichts mehr (seit 1.74), die Daten liegen im geschützten
Speicher.

## Daten und Geheimnisse

* Die Daten liegen verschlüsselt (`.bin`) im geschützten Speicher, Schlüssel in der
  Supabase-Tabelle `tresor`, nur für Freigeschaltete lesbar.
* Seit Fassung 311 ist der Klartext vor dem Verschlüsseln gzip-gepackt
  (Kennung `ESRW2`, `ESRW1` bleibt lesbar). `stand.json` trägt unter
  `marken` einen Abdruck jeder großen Datei; die App lädt sie nur neu,
  wenn er sich ändert (`daten.json.bin?m=<marke>`).
* Ein Spiel heißt überall nach seiner **Kennung aus der Registratur**
  (`spiel_kennungen`, v51): die von der ersten Sichtung, auch nach
  einer Verlegung. Sie sieht aus wie `beginn|paarung`, ist aber kein
  Rechenergebnis – nie aus Anstoß und Paarung nachbauen. Die
  Saisondateien `docs/archiv/<saison>.json` tragen sie seit Fassung 316
  als sechste Spalte (`saison_zeile_kennung()` / `saisonKennung()`);
  bis dahin hätte ein verlegtes Spiel beim Einfrieren eine zweite Zeile
  bekommen, und Abrechnung, Notizen und Mitfahrten hingen an nichts.
* Die **Spiel-ID** (`ZTB9W-X6YFN`, seit Fassung 320) ist die kurze
  Schreibweise dieser Kennung: `spiel_nr()` in Python, `spielNr()` in
  `app.js`, cyrb53 → 50 Bit → Crockford-Base32. Sie wird gerechnet, nie
  gespeichert – deshalb hat sie jedes Spiel, auch jedes archivierte.
  Beide Seiten müssen Zeichen für Zeichen gleich rechnen; dieselben
  Prüfwerte stehen in `test_esrw.py` und `test_spielplan.js`. Wer die
  Rechnung ändert, ändert jede ID, die schon weitergegeben wurde.
* Der Schlüssel liegt als GitHub-Secret `DATEN_SCHLUESSEL`; er gehört
  **nirgendwo sonst hin** – nicht ins Repository, nicht in einen Chat.
* Seit Fassung 322 gibt es einen zweiten, `ARCHIV_SCHLUESSEL` (Secret und
  Tabelle `tresor_archiv`, v64): damit liegen `archiv.json` und
  `docs/archiv/*.json`, also die Spiele **aller** Kollegen. Ihn bekommt
  nur, wer das Recht „Alle Spiele sehen“ (`archiv`) hat; alle anderen
  lesen ihre eigenen Spiele aus `spiele_archiv` (RLS v63), die App baut
  daraus ein `archiv.json` (`archivAusDbDatei()`). Fehlt das Secret,
  bleibt alles beim `DATEN_SCHLUESSEL`. Die Statistik je Person steht in
  `statistik_person` (v64), nicht mehr in `daten.json`, sobald der
  Workflow dort schreiben kann.
* **Fremde Statistik sehen nur Betreiber und Obmann** (seit Fassung 368,
  Vorgabe des Betreibers): `fremde_statistik()` in v87 und
  `fremdeStatistik()` in `mitglieder.js` verlangen das Kennzeichen `obmann`
  **und** das Recht `archiv`. Das Kennzeichen allein gibt man sich bei der
  Anmeldung selbst, es schützt nichts.
* **Zwei Spiele an einem Tag**: zum zweiten fährt man ab der ersten Halle.
  Wer eine Abfahrtszeit zeigt, fragt `wegZumSpiel(s)` (`app.js`), nie
  `Mitglieder.abfahrt()` allein. Der Weg liegt unter `"A → B"` in
  `profile.strecken`; `spiel_davor()` in `push_senden.py` rechnet gleich.
* Rollen, Ligen, Hallen, `erste` und `letzte` in der Statistik zählen seit
  Fassung 365 **über alle Saisons**, sonst verschwänden Abzeichen am 1. Juli.
  Was nur eine Saison meint (Saison-Rückblick, Sammelkarte), nimmt
  `saisons["2026/27"]` über `saisonDetail()`. Die eigene Statistik holt man
  mit `statistikVon(p)`, nie mit `p.statistik`: nur dort steckt, was jemand
  unter „Früher gepfiffen“ nachgetragen hat (Einstellung `frueher`, Saisons
  vor `ARCHIV_AB`). Andere sehen davon nichts.
* `sicherung_probe.py` spielt sonntags die neueste Sicherung in eine
  Wegwerf-Postgres ein (Workflow `sicherung-probe.yml`). Wer eine Tabelle
  mit Supabase-Eigenem anlegt, das die Platzhalter dort nicht kennen,
  ergänzt sie in `PLATZHALTER`.
* `docs/supabase.json` enthält die öffentliche anon-Kennung. Das ist
  Absicht; was sie darf, steht in `supabase/schema.sql`.
* Die **abonnierten Kalender** liegen seit Fassung 363 im Supabase-Speicher,
  Ablage `kalender` (`kalender_ablegen()` in `esrw_ical.py`, legt sie selbst
  an). Sie ist öffentlich lesbar, weil sich ein Kalenderabo nicht anmelden
  kann – geschützt ist sie nur dadurch, dass niemand die Dateinamen auflisten
  kann. Deshalb **nie eine Regel auf `storage.objects` ohne `bucket_id`** und
  keine für `kalender`, und Kalenderadressen nie ins Protokoll oder ins
  Repository. Den Namen rechnen `kalender_datei()` und `feedMarke()`
  (`app.js`) gleich; die Prüfwerte stehen in beiden Tests.
* Einen Kalender mit den Spielen aller gibt es nicht mehr (Vorgabe des
  Betreibers). In `docs/feeds/` liegen nur noch Übergangskalender für alte
  Abos: bis 27.12.2026 mit Spielen, aber ohne Namen, danach nur der Hinweis,
  ab 01.04.2027 löscht der Lauf sie. Dann können `umzugs_kalender()`,
  `feed_schreiben()` und `zeigeUmzug()` weg.
* Schutz entsteht in den RLS-Regeln, nicht in der App. Jede neue Tabelle
  braucht `enable row level security` und eine Regel, die sagt, wer
  lesen darf: nur ich / nur freigeschaltet / (selten) anon.

## Portal (Fassung 359 bis 362)

* Schalter `portal` in `funktionen`, von Haus aus aus. Aus heißt: nur
  `ist_admin()` liest die Tabellen `portal_*`, auch wer das Recht
  `portal` hat, sieht nichts. `portal_sichtbar()` und `portal_fuehren()`
  (v83) entscheiden, `portalRolle()` in `mitglieder.js` zeigt nur an –
  beide müssen dasselbe sagen. Schalten darf ihn nur der Betreiber.
* **Solange es aus ist, darf außer dem Betreiber niemand einen Unterschied
  zu Fassung 358 sehen** – auch der Obmann mit allen Rechten nicht, auch
  nicht im Datenexport oder über die Adresse `#portal`. Wer am Portal etwas
  ändert, vergleicht die Seiten als Obmann und Mitglied mit 358.
* Der DEB hat einen zweiten Schalter, `portal_deb` (v84,
  `portal_deb_sichtbar()`); er wirkt nur zusammen mit `portal`.
* Die Ligaseiten zeichnen den Spielplan im Browser mit einem Baustein von
  hockeydata. Der Schlüssel dafür steht im Seitentext und gehört dem
  Verband: **nicht selbst benutzen**, die Seiten werden geöffnet wie von
  einem Besucher.
* Der **DEB** hat seine Seite am 24.12.2026 neu gebaut (alte Ligaseiten leiten
  auf den Start um, der Abruf stand drei Tage). `debHolen()` liest die Runden
  von `?hl_group=…` und fragt je Runde dieselbe Adresse wie die Seite selbst,
  ohne Schlüssel. `deb_pfad()` gibt jeder Runde ihren alten Pfad, `verbandLink()`
  macht daraus wieder die neue Adresse.
* Leer ist nicht „keine Spiele“: eine leere oder halbe Liste streicht nie
  etwas (`verschwunden()`).
* Läuft ein Spiel oder ist es vorbei, lässt der DEB Uhrzeit und Halle
  weg. `ergaenzt()` behält dann, was schon bekannt war – sonst stünde
  jeden Abend eine „Verlegung“ da, die keine ist.
* **Verfügbarkeit je Woche** (seit 368, v88): `von` und `bis` an
  `portal_tage`, gemeint ist die Uhrzeit vom Bully. Ohne Zeile ist der Tag
  geblockt, leere Zeiten heißen offen. `zeigeWoche()` in `mitglieder.js`
  zeichnet sie, `imFenster()` in `portal.js` wertet sie aus. Zu sehen ist sie
  wie das Portal; alle anderen haben weiter den Kalender (`sperren`), den
  Kollegen in den Tauschoptionen sehen.
* Wird ein Spiel verlegt, gilt eine frühere Antwort nicht mehr
  (`ueberholt()` in `portal.js`): sie zählt nicht als „kann“ und die
  Person wird noch einmal gefragt.
* Wer für welche Liga infrage kommt, wählt der Obmann unter „Ligen“
  (seit 361, `portal_ligen` und `portal_liga_sr`, v85). Es zählt erst,
  wenn die Liga auf „Nur ausgewählte“ steht (`begrenzt`); vorher kommen
  alle infrage. Es ist eine Auswahl, kein Schutz: die Antworten selbst
  liest der Obmann weiter alle. **Kollegen erfahren davon nichts** (v86,
  Vorgabe des Nutzers): unter „Freigeben“ stehen immer alle Spiele, ohne
  Hinweis und ohne Lücke, aus der man es ablesen könnte. Gespeichert wird der Name ohne Staffel und
  Runde aus `ligaKern()` – wer daran etwas ändert, hängt gespeicherte
  Auswahlen ab. Übersicht, Zähler und Filter fragen alle `kandidaten()`.
* Die Ligennamen aus `deb_liga()` müssen `debStufe()` (`mitglieder.js`)
  und `altersklasse()` (`portal.js`) verstehen – der Test prüft beides.
* Verband und esrw.de haben keine gemeinsame Nummer. `zuordnen()` in
  `portal.js` bringt sie über Tag, Altersklasse und Vereinswörter
  zusammen; ein Fall, der einmal falsch lag, gehört in den
  Spielplantest.

## Schema

`supabase/schema.sql` ist idempotent und wächst nach unten (v1…vN). Neue
Änderungen immer als neuer Abschnitt mit Nummer und Begründung anhängen;
der Betreiber spielt die Datei von Hand im SQL-Editor ein – **immer ganz**.

Jeder Abschnitt läuft deshalb bei jedem Einspielen wieder, auch der von
vor einem Jahr. v18 hatte `drop column if exists bezahlt` (die alte
Ja/Nein-Spalte), v41 legte `bezahlt` als Zeitpunkt neu an: bis Fassung
351 nahm jedes Einspielen alle Haken mit, und niemand sah es am Schema,
nur an der App („nach jedem neuen Schema ist nichts mehr abgehakt“).
Ein Datenbefehl (`update`, `delete`, `drop column`) muss beim zweiten
Lauf ein Nullschritt sein – `where x is null`, eine Typbedingung in
`do $$ … $$`, oder auskommentiert, sobald er einmal gelaufen ist.
Vor dem Freigeben:

```bash
grep -nE "^(update|delete|alter table .* drop column)" supabase/schema.sql
```

Seit Fassung 352 prüft das auch der **Schema-Wächter** in
`sicherung_probe.py` (sonntags, `sicherung-probe.yml`): nach dem
Zurückspielen der Sicherung läuft `schema.sql` noch zweimal darüber, und
das zweite Mal muss jede Tabelle unverändert lassen. Sonst entsteht ein
Issue mit der Anweisung, die es war. `on conflict … do update set …
= now()` fällt dort genauso auf wie ein `update` ohne Bedingung.
Ist die Probe wieder grün, schließt sie ihr Issue selbst, und das
Ergebnis steht im Adminbereich unter **Datenbank** (Tabelle
`probe_lauf`, v81).

**Jeder neue Abschnitt endet mit `select public.schema_stand_setzen(N);`**
(seit v81), und `SCHEMA_SOLL` oben im Admin-Teil von
`docs/mitglieder.js` zählt mit – `test_esrw.py` prüft, dass beide zur
höchsten Abschnittsnummer passen. Daran sieht der Adminbereich
„Datenbank auf vN, App erwartet vM“. Fällt die App an einer Stelle auf
eine fehlende Spalte zurück, meldet sie das mit `spalteFehlt()` – dann
steht es dort auch, statt dass die Funktion still leer bleibt.
