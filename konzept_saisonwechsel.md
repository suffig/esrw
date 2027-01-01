# Saisonwechsel: was wann passiert und was wo liegt

Stand Version 1.60 (15.12.2026), am Code geprüft. Der ursprüngliche Plan aus
Fassung 338/339 steht in der Git-Geschichte dieser Datei.

**Grundsatz:** Gelöscht wird keine Saison. Alles Alte bleibt lesbar, mit
Saisonwahl. Die Grenze ist fest der 1. Juli.

## Ablauf am Beispiel 2026/27 → 2027/28

| Wann | Was passiert | Von selbst? |
|---|---|---|
| Mai, Juni | Admin → Saisonwechsel schlägt schon „2026/27 → 2027/28“ vor | **du** tippst „Aus Saison 2026/27 übernehmen“ |
| 1. Juli | Neue Spiele zählen zu 2027/28. Wer noch keines hat, sieht in Statistik und Rückblick weiter 2026/27 (längstens bis Ende Oktober) | ja |
| Juli, August | „Strafen im Verband“, Rekorde, Strafprofil und „Deine Spiele in Zahlen“ beginnen mit 2026/27, auch wenn schon ein Testspiel da ist (seit 1.54) | ja |
| erstes Spiel 2027/28 auf esrw.de | Die Saison steht in `saisons`, Hinweis im Adminbereich, bis sie vorbereitet ist | ja |
| 30 Tage nach dem letzten alten Spiel, sobald ein neues zu sehen ist, spätestens 1. Oktober | 2026/27 wird eingefroren: `docs/archiv/2026-27.json.bin` | ja |
| erstes Ergebnis je Liga | Die Tabelle 2027/28 entsteht neben der alten. Solange beim Verband noch die alte steht, wird nichts gespeichert (seit 1.54) | ja |
| Montags | Berichte der Saison in die eigene Sicherungsdatei, wenn sich etwas geändert hat | ja |

## Was du von Hand machst

1. **Erst** unter Admin → Saisonwechsel übernehmen: Gebühren, Antrittsstärken,
   Einsatzklassen, Spielzeiten, Abo-Saison. Dabei werden die alten
   Gebührensätze festgeschrieben.
2. **Danach** die neue Gebührenordnung in `gebuehren.json` eintragen. Anders
   herum rechnete die App alte Spiele mit neuen Sätzen.
3. Neue Durchführungsbestimmungen (`bestimmungen.json`) und, falls geändert,
   die Strafentabelle (`strafen.json`).
4. Neues Regelbuch: Adresse, Regelnummern und Seiten in `app.js`
   (`REGELBUCH`, `STRAF_REGELN`) zusammen ändern.
5. Neue Vereine, Hallen und Ligen, wenn der Adminbereich sie meldet.

## Was wo liegt

| Was | Wo | Über Saisons hinweg |
|---|---|---|
| Einteilungen | Arbeitsdatei, nach dem Einfrieren `docs/archiv/<saison>.json.bin`, dazu `spiele_archiv` in der Datenbank | jede Saison bleibt, doppelt gespeichert |
| Persönliche Statistik | `statistik_person`, jede Stunde neu gerechnet | zählt alle Saisons, Einzelheiten je Saison |
| Abrechnung, Rechnungen, Notizen, Dokumente | Datenbank, am Spiel (Kennung) | bleiben; nur das Mitglied löscht sie selbst. Rechnungsnummern zählen weiter |
| Gebühren, Spielzeiten, Einsatzklassen, Antrittsstärken | Datenbank, eine Zeile je Saison | jedes Spiel rechnet nach seiner Saison |
| Endstände und Spielberichte | `spiel_berichte` | bleiben samt Namen |
| Ligatabellen | `liga_tabellen`, je Saison | Abschlusstabelle bleibt stehen |
| Summen für den Vergleich | `saison_zahlen`, je Saison und Liga | ältere Saisons werden nicht mehr neu gerechnet |
| Gespann-Chat, Korrekturen, Mitfahrten | Datenbank, am Spiel | bleiben |
| Portal | `portal_*` | 30 Tage nach dem Spiel weg, Absicht |
| Alte Daten vor 2026/27 | nur als Zahl („Früher gepfiffen“) | gibt es nicht zum Nachholen |

## Was gelöscht wird

**Nie von selbst gelöscht:** Einteilungen und Archiv aller Saisons,
Spielberichte samt Namen, Ligatabellen, Saisonsummen, Abrechnung, Rechnungen,
Belege, Scans, Notizen, Gebühren und Spielzeiten je Saison, Korrekturen am
Termin, Gespann-Chat und die Saisondateien der Sicherung.

**Von selbst, weil es seinen Zweck erfüllt hat:**

| Was | Wann |
|---|---|
| Portal: Spiele, Änderungen, Freigaben und Antworten | 30 Tage nach dem Spiel |
| „Gesehen“-Vermerke im Gespann | 30 Tage |
| Verlauf der Mitteilungen | 14 Tage |
| Merkliste, welcher Push schon raus ist | 7 Tage (Steuererinnerung bleibt) |
| Protokoll der Push-Läufe | 30 Tage |
| Push-Geräte, die es nicht mehr gibt | sobald der Versand das meldet |
| Aufträge „Test-Push“ und „bitte neu öffnen“ | nach dem Senden |
| Korrektur am Gespann | sobald esrw.de dasselbe meldet |
| Abgesagtes oder doppeltes Spiel im Datenbank-Archiv | nur laufende Saison; doppelte nur, wenn niemand etwas daran eingetragen hat; selbst angelegte nie |
| Team in der Ligatabelle | wenn der Verband es in derselben Saison streicht |
| Abonnierte Kalender ohne Person | beim nächsten Lauf |
| Übergangskalender für alte Abos | ab 01.04.2027 |
| Papierkorb: was ein Mitglied gelöscht hat, samt Dateien (seit 1.60, Beta) | 30 Tage nach dem Löschen |
| Scan vor dem Löschen einzelner Seiten (seit 2.03, Beta) | liegt im Papierkorb, 30 Tage; nur umsortiert: sofort durch die neue Datei ersetzt |
| Eigener Vorschlag zu Halle oder Uhrzeit (seit 2.16, Beta) | wenn man ihn ändert oder zurückzieht, nur solange er ungeprüft ist |
| „Stimmt noch“ an einem Hallenhinweis (seit 2.03, Beta) | sobald der Text geändert oder der Hinweis gelöscht wird |
| Tägliche Sicherung | nach 35 Tagen, die vom Monatsersten nach zwei Jahren |
| Angefangener Scan auf dem Gerät (seit 2.21) | nach dem Sichern oder Verwerfen sofort, sonst nach 2 Tagen, beim Abmelden immer |
| Gesicherte Belege, Scans und Fotos | nach 90 Tagen; das Original bleibt |

**Nur, wenn es jemand selbst tut:**

* **Mitglied:** eigene Rechnungen, Belege, Scans, Notizen, Einträge in der
  Abrechnung, Gesuche, Angebote, Sperren, Mitfahrten, Kommentare,
  Telefonnummer, Wohnort und eigene Hallenhinweise.
  Rechnungen, Notizen, Belege, Scans, Hallenhinweise (seit 2.01) und selbst eingetragene Spiele liegen
  danach 30 Tage im Papierkorb (Einstellungen → Daten, seit 1.60, Beta).
* **Ganzes Konto löschen:** alles davon auf einmal, samt Papierkorb, seit 1.55 auch Scans am
  Spiel und Fotos zu Meldungen. Die Einteilungen bleiben, sie kommen von
  esrw.de. Der Text einer Meldung bleibt ohne Namen stehen. In den täglichen
  Sicherungen steht das Konto noch, bis sie ablaufen.
* **Admin:** Korrekturen, angelegte Spiele, Hallen, Adressen, Anzeigenamen,
  Ankündigungen, Einladungen, Fehlerliste, Sätze und Zeiten einer Saison.
  Davon liegt nichts im Papierkorb.
  „Doppelte zusammenführen“ hängt erst alle Einträge um, dann geht die
  leere Zeile.

**Sicherung der Dateien** (seit 1.55): sonntags holt „Dateien sichern“ alle
Belege, Scans und Fotos und legt sie verschlüsselt bei GitHub ab, 90 Tage
lang. Nicht im Repository: das vergisst nichts, auch nicht, was jemand
gelöscht hat. Zurück: Artefakt laden, `python dateien_sichern.py --zurueck
ORDNER` zeigt, was fehlt, `--wirklich` lädt es hoch. Vorhandenes wird nie
überschrieben.

**Trockenlauf** (seit 1.55): sonntags spielt die Probe den nächsten
Saisonwechsel durch, vom 30. Juni bis Januar. Sie rechnet mit Kopien in einer
Wegwerf-Datenbank und verändert nichts. Stimmt danach bei jemandem die Zahl
der Spiele nicht, entsteht ein Issue. Das Ergebnis steht unter Admin →
Datenbank.

**Sicherung:** täglich alle Tabellen (35 Tage, danach die vom Monatsersten,
zwei Jahre lang), dazu je Saison eine Datei mit den Berichten, die nie
gelöscht wird. Sonntags wird eine davon zur Probe eingespielt.

**Platz:** ein Spielbericht braucht 5 bis 11 KB, eine ganze Saison also grob
10 bis 15 MB. Die Datenbank trägt damit viele Jahre; geladen wird immer nur
die gewählte Saison.

## Bekannte Grenzen

* Bestimmungen, Strafentabelle und Regelbuch gibt es nur einmal. Ein Bericht
  aus 2026/27 verweist nach dem Tausch auf das neue Regelbuch.
* Heißt eine Liga beim Verband plötzlich anders, beginnt sie als neue Liga,
  bis du sie verbindest: Admin → Saisonwechsel → Umbenannte Ligen (seit 1.55,
  Beta). Das ordnet nur die Anzeige und lässt sich wieder lösen. Für Vereine
  geht dasselbe (seit 1.60), damit die Vorgeschichte nicht abreißt.
* Admin → „Was ansteht“ meldet einen neuen Namen erst, wenn es in einer
  früheren Saison einen passenden alten gibt. Benennt der Verband mitten in
  der Saison um, merkt die App das nicht.
* Was der EHV aus dem Netz nimmt, bevor es geholt ist, ist weg. Der Abruf
  läuft deshalb mehrmals täglich.
