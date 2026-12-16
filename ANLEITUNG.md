# Anleitung

Was du tun musst, in der Reihenfolge. Rechne mit 20–30 Minuten für alles.

---

## Schritt 1 – Einmal lokal ausprobieren

Damit du siehst, dass es tut, bevor irgendwas online geht. Erst der Test, der
läuft ohne Netz:

```bash
python tests/test_esrw.py
```

Muss mit „Alle Prüfungen bestanden" enden. Dann das eigentliche Bauen:

```bash
python esrw_ical.py
```

Ausgabe sollte ungefähr so aussehen:

```
69 Spiele gefunden (43 aktuell, 26 aus den letzten 30 Tagen).
60 Personen.
Archiv: 69 Spiele insgesamt (0 neu), Saison 2026/27.
60 Feeds geschrieben nach docs/feeds/.
```

Die Seite anschauen:

```bash
python -m http.server 8765 --directory docs
```

Dann im Browser <http://localhost:8765> öffnen. Du solltest die Namensliste
sehen, deinen Namen suchen und deine Spiele sehen können. Beenden mit `Strg+C`.

> Findest du dich nicht in der Liste? Dann warst du in den letzten 30 Tagen
> nicht eingeteilt. Sobald du eingeteilt wirst, tauchst du automatisch auf –
> du musst nichts eintragen.

---

## Schritt 2 – Auf GitHub hochladen

Du brauchst ein GitHub-Konto (kostenlos).

1. Auf <https://github.com/new> ein Repository anlegen.
   * Name z.B. `esrw-einteilungen`
   * **Public** wählen (siehe Kasten unten)
   * „Add a README" **nicht** ankreuzen
2. Diesen Ordner hochladen. Wenn du Git installiert hast, im Projektordner:

```bash
git init
git add .
git commit -m "Einteilungen als Kalender-Feeds"
git branch -M main
git remote add origin https://github.com/DEIN-NAME/esrw-einteilungen.git
git push -u origin main
```

Ohne Git geht es auch über die Weboberfläche: im leeren Repository auf
„uploading an existing file" klicken und alle Dateien hineinziehen.

> **Warum public?** GitHub Pages funktioniert bei privaten Repositories nur mit
> einem kostenpflichtigen Konto. Public heißt: die Namen deiner Kollegen und
> ihre Einteilungen stehen unter einer öffentlichen Adresse. Die gleichen Daten
> stehen zwar schon offen auf esrw.de – aber dort sind sie nicht so bequem
> durchsuchbar. **Sprich das einmal kurz mit dem ESRW ab, bevor du den Link
> herumgibst.** Das ist keine Formalie: du veröffentlichst Daten über andere
> Leute, und die sollten davon wissen.

---

## Schritt 3 – GitHub Pages einschalten

Im Repository: **Settings → Pages**

* Source: `Deploy from a branch`
* Branch: `main`, Ordner: `/docs`
* Speichern

Nach ein bis zwei Minuten ist deine Seite erreichbar unter:

```
https://DEIN-NAME.github.io/esrw-einteilungen/
```

Das ist der Link, den du den Kollegen gibst.

---

## Schritt 4 – Automatik einschalten

Die GitHub-Oberfläche ist auf Englisch, deshalb hier die Bezeichnungen genau so,
wie sie auf dem Bildschirm stehen. Die Adressen gelten für `suffig/esrw`.

### 4.1 Actions freischalten

<https://github.com/suffig/esrw/settings/actions>

Unter **Actions permissions**:

* **Allow all actions and reusable workflows** auswählen
* **Save** drücken

Direkt darunter auf derselben Seite, Abschnitt **Workflow permissions**:

* **Read and write permissions** auswählen — ohne das darf der Workflow die
  aktualisierten Feeds nicht ins Repository zurückschreiben, und jeder Lauf
  scheitert am `git push`
* **Save** drücken (das ist ein *zweiter* Save-Knopf, der erste zählt nicht mit)

### 4.2 Workflow das erste Mal starten

<https://github.com/suffig/esrw/actions>

Beim ersten Besuch zeigt GitHub den Hinweis *„Workflows aren't being run on this
forked repository"* oder einen grünen Knopf **I understand my workflows, go ahead
and enable them**. Falls er erscheint: drücken.

Dann:

1. In der linken Spalte unter **All workflows** auf **Einteilungen aktualisieren**
2. Rechts auf den grauen Knopf **Run workflow**
3. Im Aufklappmenü: *Use workflow from* → `Branch: main`, den Haken bei
   *Absichtlich scheitern…* **leer lassen**
4. Grüner Knopf **Run workflow**

Nach ein paar Sekunden erscheint der Lauf in der Liste. Draufklicken →
**aktualisieren** → dort siehst du die einzelnen Schritte. Alle mit grünem Haken
heißt: es läuft.

Ab jetzt startet er von selbst – wie oft, entscheidet GitHub (siehe unten).

### 4.3 Was die Überwachung genau tut

Drei Sicherungen, die verhindern, dass ein Ausfall unbemerkt bleibt:

| Sicherung | Wo | Was passiert |
|---|---|---|
| **Regressionstest** | Schritt *Regressionstest* | Prüft ohne Netz gegen `tests/beispielseite.html`, ob Auslesen, Hallenfindung und iCalendar-Aufbau noch stimmen. Schlägt fehl, bevor irgendetwas veröffentlicht wird. |
| **Null-Spiele-Sperre** | Schritt *Feed bauen* | Findet das Skript keine Spiele — etwa weil esrw.de umgebaut wurde — bricht es ab. Ein leerer Kalender würde allen Abonnenten die Termine vom Handy löschen. |
| **Fehler-Benachrichtigung** | Schritt *Bei Fehler benachrichtigen* | Läuft nur, wenn vorher etwas schiefging (`if: failure()`), und schickt eine Push-Nachricht mit Link zum Lauf. |

Ohne die dritte Sicherung würden die Feeds bei einem Fehler einfach einfrieren –
die Kalender blieben auf dem letzten Stand stehen, und niemand würde etwas
merken, bis jemand vergeblich zu einem Spiel fährt.

### 4.4 Fehlermeldungen per E-Mail (zusätzlich)

GitHub schickt von sich aus eine E-Mail, wenn ein Workflow scheitert. Prüfen
kannst du das unter <https://github.com/settings/notifications>, Abschnitt
**Actions**:

* **Notify me: Email** ankreuzen
* **Send notifications for: Failed workflows only** auswählen

Das kommt an deine GitHub-Adresse und ist unabhängig von ntfy. Die Push-Nachricht
aus Schritt 7 ist schneller, die E-Mail ist die Rückfallebene.

### 4.5 Wenn ein Lauf rot ist

Auf den roten Lauf klicken, dann auf den fehlgeschlagenen Schritt – die
Fehlermeldung steht ganz unten in der Ausgabe.

| Meldung im Log | Bedeutung |
|---|---|
| `Permission to … denied to github-actions[bot]` oder `403` beim `git push` | Schreibrechte fehlen → 4.1, **Workflow permissions** |
| `FEHLER: keine Spiele gefunden` | esrw.de wurde umgebaut → `parse_seite()` in `esrw_ical.py` anpassen |
| `Pruefung(en) fehlgeschlagen` im Regressionstest | Eine Änderung am Skript hat etwas kaputt gemacht; die Liste darunter sagt was |
| `FEHLER: … nicht erreichbar` | esrw.de war kurz weg. Passiert; der nächste Lauf holt es nach |
| `alle Hallen haben Koordinaten` | Neue Halle in `venues.json` ohne Koordinaten → `python geo_holen.py` |

> **Nach 60 Tagen ohne Aktivität** schaltet GitHub geplante Workflows ab und
> zeigt oben ein Banner mit dem Knopf **Enable workflow**. Da dieser Workflow
> regelmäßig selbst committet, sollte das nicht eintreten – falls doch, einmal
> auf den Knopf drücken.

---

## Schritt 5 – Auf deinem iPhone abonnieren

1. Deine Seite im Safari öffnen, Namen suchen, antippen.
2. Auf **Im Kalender abonnieren** tippen.
3. iOS fragt nach → **Abonnieren**.
4. **„Alarme entfernen" auf AUS** stellen. Steht das auf An, wirft iOS genau
   die Erinnerungen weg, um die es hier geht.
5. Bei **Aktualisieren** „Alle 15 Minuten" oder „Stündlich" wählen. Die
   Voreinstellung ist träge.

Passiert beim Antippen nichts, nimm auf der Seite **Link kopieren** und trage
ihn hier ein: Einstellungen → Apps → Kalender → Accounts → Account hinzufügen →
Andere → Kalenderabo hinzufügen.

Der Kalender ist nur lesend. Änderungen macht immer der ESRW, du bekommst sie
automatisch nach. Ändert sich Zeit oder Halle, steht eine Woche lang ein ⚠ im
Termintitel und in der Beschreibung, was vorher galt.

### Jeder stellt seinen Kalender selbst ein

In der App unter **Konto → Einstellungen → Kalender** entscheidet jeder für
sich, was im Termintitel steht (Rolle, Liga, Halle, die Nachnamen der
Kollegen), ob der Termin zum Treffpunkt oder erst zum Anpfiff beginnt und
wie oft der Wecker klingelt – bis zu vier Erinnerungen von 30 Minuten bis
einen Tag vorher. Eine Vorschau zeigt sofort, wie der Titel aussieht.

Gebaut werden die `.ics`-Dateien nicht im Browser, sondern vom stündlichen
Workflow: jeder hat seine eigene Adresse. Die Wünsche reisen deshalb mit dem
Konto (`profile.einstellungen.kalender`), `esrw_ical.py` liest sie beim
nächsten Lauf. Eine Änderung steht also spätestens eine Stunde später im
Kalender – und erst, wenn das iPhone das Abo das nächste Mal abholt.

Wer nichts einstellt, bekommt die Voreinstellung aus `KALENDER_STANDARD`
in `esrw_ical.py`: Rolle und Liga im Titel, Beginn zum Treffpunkt, ein
Wecker eine Stunde vorher.

### Die zwei Wecker

**Termin selbst** beginnt zum Treffpunkt, also eine Stunde vor Spielbeginn.

**Eingebauter Alert:** eine Stunde vor dem Termin – bei Spielbeginn 18:00 Uhr
also um 16:00 Uhr. Das ist die Voreinstellung für alle, die nichts eigenes
gewählt haben; sie steht in `config.json` unter `erinnerungen`.

**Abfahrtszeitpunkt** rechnet iOS selbst aus, verkehrsabhängig vom aktuellen
Standort. Dafür einmal einschalten:

**Einstellungen → Apps → Kalender → Standardwarnzeiten → „Mit aktueller
Wegzeit"** (je nach iOS-Version auch „Zeit zum Aufbrechen" oder „Zeit zum
Losfahren").

Zusätzlich braucht der Kalender den Standort:
**Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Kalender →
Beim Verwenden der App**.

Die Termine bringen Adresse **und** Koordinaten mit, damit iOS die Halle
sicher findet – ohne das kann es keine Fahrzeit rechnen.

> **Ehrliche Einschränkung:** Ich kann von hier aus nicht prüfen, ob iOS diese
> Funktion auch bei *abonnierten* Kalendern anbietet – abonnierte Termine sind
> schreibgeschützt, und die Funktion ist laut Nutzerberichten ohnehin
> wechselhaft (schaltet sich nach Updates gelegentlich selbst ab). Prüf beim
> nächsten Spiel, ob die Meldung kommt.
>
> Kommt sie nicht, trag stattdessen einen festen Wecker in `config.json` ein –
> eine Zeile genügt:
>
> ```json
> "erinnerungen": [
>   { "wann": "-PT1H",  "text": "In einer Stunde an der Halle" },
>   { "wann": "-PT45M", "text": "Losfahren" }
> ]
> ```
>
> `-PT45M` heißt 45 Minuten vor dem Treffpunkt. Das gilt dann für alle
> Kollegen gleich, weil alle denselben Feed-Bauplan benutzen.

### Als App auf den Startbildschirm

In Safari auf *Teilen* → *Zum Home-Bildschirm*. Dann hat die Seite ein eigenes
Symbol, startet ohne Browserleiste und zeigt die Einteilungen auch dann, wenn du
in der Halle keinen Empfang hast.

**Das lohnt sich auch aus einem zweiten Grund:** Mitteilungen funktionieren auf
dem iPhone ausschließlich, wenn die App auf dem Home-Bildschirm liegt. In einem
normalen Safari-Tab gibt es sie nicht.

### Profil und Mitteilungen in der App

Beim ersten Öffnen fragt die App **„Wer bist du?"**. Nach der Auswahl startet sie
immer direkt mit deinen Spielen und deiner Statistik. Über **Wechseln** in der
Kopfzeile lässt sich das ändern.

Die Auswahl liegt nur in deinem Handy – keine Anmeldung, kein Konto. Schickst du
jemandem den Link mit deinem Namen dran (`…/#lindquast-rene`), sieht er deine
Spiele, ohne dass sein eigenes Profil überschrieben wird.

Darunter steht die Karte **Benachrichtigungen**. Ein Tipp auf *Einschalten*, iOS
fragt nach, fertig. Danach meldet sich die App, wenn eine Einteilung dazukommt
oder sich ändert, und das Symbol auf dem Home-Bildschirm zeigt die Anzahl.

> **Wichtige Einschränkung, ehrlich gesagt:** Die App meldet sich, **wenn du sie
> öffnest** oder aus dem Hintergrund holst – nicht von selbst im Hintergrund.
> Für echtes Hintergrund-Push bräuchte es einen Absender mit geheimem Schlüssel
> und eine Liste aller Push-Adressen. In einem öffentlichen Repository wäre die
> für jeden lesbar, deshalb ist sie bewusst nicht gebaut.
>
> Der Zähler am Symbol bleibt aber stehen, auch wenn die App zu ist – du siehst
> also beim Blick aufs Handy, dass etwas dazugekommen ist. Willst du eine echte
> Meldung ohne Öffnen, nimm zusätzlich Schritt 7.

---

## Schritt 6 – Kollegen Bescheid geben

Du gibst einfach den Link aus Schritt 3 weiter. Jeder sucht seinen eigenen
Namen und abonniert seinen eigenen Kalender. Auf der Seite steht die Anleitung
für iPhone und Android unter „Wie abonniere ich das?" – du musst niemandem
etwas erklären.

Wenn du jemandem seinen Kalender direkt schicken willst, hängst du den Namen an
die Adresse an:

```
https://DEIN-NAME.github.io/esrw-einteilungen/#lindquast-rene
```

Die Kurzform steht in `docs/daten.json` unter `slug`, oder du siehst sie in der
Adresszeile, sobald du jemanden angetippt hast.

---

## Schritt 7 – Meldung bei neuer Einteilung

Das Kalender-Abo aktualisiert still im Hintergrund. Damit du aktiv Bescheid
bekommst, wenn eine Einteilung dazukommt, sich ändert oder **du herausgenommen
wirst**, gibt es zwei Wege. Sie schließen sich nicht aus.

Beide melden nur *deine* Einteilungen. Dafür muss in `config.json` deine
Schreibweise stehen – genau so, wie sie auf esrw.de steht
(`python esrw_ical.py --wer` listet alle auf):

```json
"eigene_namen": ["Mustermann, Filip"]
```

### Weg A – Push aus der App

Mehr → Einstellungen → Mitteilungen. Bis Version 1.70 legte der Workflow
zusätzlich ein GitHub-Issue an. Das gibt es nicht mehr: Issues im öffentlichen
Repository kann jeder lesen, auch ohne Konto.

### Weg B – ntfy (echter Push, eigene App)

1. App **ntfy** installieren (iOS und Android, kostenlos, kein Konto nötig).
2. App öffnen und die Nachfrage nach Mitteilungen **erlauben**. Wurde sie
   abgelehnt, nachträglich: **Einstellungen → ntfy → Mitteilungen →
   Mitteilungen erlauben**. Ohne das bleibt es still, obwohl der Server
   die Nachricht annimmt.
3. In der App ein Thema abonnieren, z.B. `esrw-filip-k7t2x9`.
   **Wer das Thema kennt, liest mit** – also nichts Erratbares nehmen.
4. Das Thema als Secret hinterlegen:
   <https://github.com/suffig/esrw/settings/secrets/actions>
   * Knopf **New repository secret**
   * **Name**: `NTFY_TOPIC` (genau so, Großbuchstaben)
   * **Secret**: nur der Themenname, **nicht** die volle Adresse
     `https://ntfy.sh/…`
   * **Add secret**

Danach steht es in der Liste unter **Repository secrets**. Ansehen kannst du es
nicht mehr, nur überschreiben (**Update**) oder löschen.

Ob der Weg steht, prüfst du am schnellsten ohne GitHub:

```bash
curl -H "Title: Test" -d "Kommt das an?" https://ntfy.sh/DEIN-THEMA
```

Kommt hier nichts, liegt es am Handy (Punkt 2), nicht am Workflow.

### Was die Kollegen bekommen

Nichts davon – für sie bleibt es beim Kalender-Abo, weil jeder ein eigenes
Thema und einen eigenen GitHub-Zugang bräuchte. Neue Einteilungen tauchen bei
ihnen trotzdem automatisch im Kalender auf.

---

## Schritt 8 – Die Überwachung testen

Eine Alarmanlage, die man nie ausgelöst hat, ist keine Alarmanlage. Vier
Prüfungen, von harmlos nach scharf.

### 8.1 Kommt eine ntfy-Nachricht überhaupt an?

Erst die Kette Handy ↔ ntfy prüfen, ganz ohne GitHub. Auf deinem Rechner:

```bash
curl -H "Title: Test" -d "Kommt das an?" https://ntfy.sh/DEIN-THEMA
```

Innerhalb weniger Sekunden muss die Nachricht auf dem Handy aufschlagen. Kommt
nichts:

* Thema in der App exakt gleich geschrieben? Groß-/Kleinschreibung zählt.
* In iOS: **Einstellungen → ntfy → Mitteilungen → Mitteilungen erlauben** an?

### 8.2 Meldet sich das Skript bei neuen Einteilungen?

```bash
NTFY_TOPIC=DEIN-THEMA python esrw_ical.py
```

Beim allerersten Lauf kommt bewusst nichts – ohne Vergleichsstand wäre *jede*
Einteilung „neu", und du bekämst eine Nachricht mit allem auf einmal. Lösche für
einen echten Test `state.json` **nicht**, sondern warte den nächsten Lauf ab,
bei dem sich wirklich etwas ändert.

Willst du es sofort sehen: `state.json` in einem Editor öffnen, bei einem
beliebigen Eintrag den Wert von `"inhalt"` auf `"test"` ändern, speichern, Skript
laufen lassen. Es meldet dann eine Änderung. Danach `state.json` löschen und das
Skript einmal normal laufen lassen, damit kein falscher ⚠-Marker in den Feeds
stehen bleibt.

### 8.3 Schlägt die Fehler-Benachrichtigung an? (der eigentliche Test)

Dafür ist der Schalter im Workflow da. Er lässt den Lauf absichtlich scheitern,
**bevor** irgendetwas gebaut oder veröffentlicht wird – die bestehenden Feeds
bleiben unangetastet.

1. <https://github.com/suffig/esrw/actions>
2. Links **Einteilungen aktualisieren** anklicken
3. Rechts **Run workflow**
4. Im Aufklappmenü den Haken bei **Absichtlich scheitern, um die
   Fehler-Benachrichtigung zu pruefen** setzen
5. **Run workflow**

Erwartetes Ergebnis:

* Der Lauf wird nach wenigen Sekunden **rot**
* Der Schritt *Testfehler ausloesen* schlägt fehl, *Regressionstest*,
  *Feed bauen* und *Aenderungen veroeffentlichen* stehen auf **Skipped**
* Der Schritt *Bei Fehler benachrichtigen* läuft **grün** durch
* Auf dem Handy erscheint: **„Einteilungen: Test der Fehlermeldung"** mit dem
  Text, dass es ein absichtlicher Testfehler war, plus Link zum Lauf
* Kurz darauf zusätzlich die GitHub-E-Mail (siehe 4.4)

**Kommt keine Nachricht, obwohl der Lauf rot ist?** Der Schritt *Bei Fehler
benachrichtigen* zeigt in seinem Log, woran es lag. Auf den Lauf klicken, dann
auf den Schritt, dann die Ausgabe aufklappen:

| Im Log steht | Bedeutung |
|---|---|
| `Kein NTFY_TOPIC hinterlegt - keine Benachrichtigung moeglich.` | Das Secret fehlt → Schritt 7, Weg B, Punkt 4 |
| nur eine JSON-Zeile mit `"topic": …` | ntfy hat die Nachricht **angenommen** – dann hängt es am Handy, nicht am Workflow. Mitteilungen für ntfy erlauben (Schritt 7, Weg B, Punkt 2) |
| `curl: (…)` | ntfy.sh war nicht erreichbar |

Die E-Mail von GitHub kommt unabhängig davon (siehe 4.4) – wenn die da ist,
funktioniert die Überwachung grundsätzlich, und es fehlt nur der Push-Kanal.

Danach einmal normal durchlaufen lassen (**Run workflow** ohne Haken), damit der
letzte Lauf wieder grün ist.

### 8.4 Greift die Null-Spiele-Sperre?

Das ist die Sicherung, die verhindert, dass ein Umbau von esrw.de allen die
Termine vom Handy löscht. Lokal prüfen, **nicht** auf GitHub:

```bash
python -c "import json,io; c=json.load(io.open('config.json',encoding='utf-8')); c['quelle']='https://www.esrw.de/kontakt.html'; json.dump(c,io.open('config.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)"
python esrw_ical.py
```

Erwartet: `FEHLER: keine Spiele gefunden - hat sich der Seitenaufbau geaendert?`
und Rückgabewert 1. Wichtig ist, dass `docs/feeds/` dabei **unverändert** bleibt.

Danach die Quelle zurücksetzen:

```bash
git checkout config.json
```

---

## Schritt 9 (optional) – Verlässliche Taktung von außen

Nur nötig, wenn dir GitHubs Zeitplan zu unregelmäßig ist. Gemessen an diesem
Repository legt GitHub für die meisten Slots gar keinen Lauf an; Abstände von
zwei bis sechs Stunden sind normal. Der manuelle Auslöser und `push` laufen
dagegen immer sofort – also stößt man den Workflow von außen als *Ereignis* an
statt ihn drinnen zu *planen*.

### 9.1 Warum cron-job.org und nicht cronjob.de

Die GitHub-API braucht drei Dinge: die Methode **POST**, einen eigenen
**Authorization-Header** und einen **JSON-Body**. Bei cronjob.de ist zu keinem
davon etwas dokumentiert, auch nicht in den bezahlten Tarifen.
[cron-job.org](https://cron-job.org) nennt „custom HTTP requests" mit frei
wählbarer Methode, Headern und Body ausdrücklich, ist kostenlos (bis 60 Aufrufe
pro Stunde) und quelloffen unter GPL.

### 9.2 Zugangstoken anlegen

<https://github.com/settings/personal-access-tokens> → **Generate new token**

* **Token name**: `cron-job.org – Einteilungen`
* **Expiration**: z.B. 1 Jahr. **Merk dir das Datum** – danach hört die
  Automatik ohne Vorwarnung auf
* **Repository access**: `Only select repositories` → **suffig/esrw**
* **Permissions → Repository permissions → Actions**: `Read and write`
  (nur dieses eine Recht, sonst nichts)
* **Generate token**

Der Token wird **einmal** angezeigt. Kopieren, gleich im nächsten Schritt
einsetzen, nirgends sonst speichern.

> **Was jemand damit anfangen könnte, der ihn in die Hände bekommt:** in diesem
> einen Repository Workflows starten und abbrechen. Sonst nichts – kein Zugriff
> auf dein Konto, keine anderen Repositories, kein Recht, Code zu ändern.
> Verloren gegangen? Auf derselben Seite **Revoke**, neu anlegen, im Cron-Dienst
> austauschen.

### 9.3 Cronjob einrichten

Konto auf <https://cron-job.org> anlegen, dann **Create cronjob**:

| Feld | Wert |
|---|---|
| Title | `Einteilungen aktualisieren` |
| URL | `https://api.github.com/repos/suffig/esrw/actions/workflows/einteilungen.yml/dispatches` |
| Schedule | *Every 30 minutes* |

Dann auf **Advanced** umschalten:

* **Request method**: `POST`
* **Headers** – vier Zeilen:

```
Authorization: Bearer DEIN_TOKEN
Accept: application/vnd.github+json
X-GitHub-Api-Version: 2022-11-28
Content-Type: application/json
```

* **Request body**:

```json
{"ref":"main"}
```

Bei **Notify me when…** den Punkt *execution of the cronjob fails* einschalten,
und **Save responses in job history** ebenfalls – beides hilft beim Suchen,
falls etwas klemmt. Dann speichern.

> Kürzer als 30 Minuten würde ich nicht gehen. Jeder Lauf holt zwei Seiten von
> esrw.de; bei 15 Minuten sind das fast 200 Zugriffe am Tag auf die
> Vereinsseite, ohne dass die Einteilungen dadurch früher feststünden.

### 9.4 Prüfen

Im Cronjob auf **Test run**. Erwartet wird **HTTP 204** – GitHub antwortet bei
Erfolg ohne Inhalt, das ist kein Fehler.

| Antwort | Bedeutung |
|---|---|
| `204` | passt, der Lauf wurde ausgelöst |
| `401` mit `Requires authentication` | Der Header ist unbrauchbar – meist fehlt **`Bearer `** samt Leerzeichen vor dem Token |
| `401` mit `Bad credentials` | Header stimmt, aber der Token ist falsch, abgelaufen oder widerrufen |
| `403` | Token hat kein `Actions: Read and write` |
| `404` | Repository- oder Dateiname stimmt nicht, oder Token sieht das Repository nicht |
| `422` | Branch `main` stimmt nicht |

Um die Meldung überhaupt zu sehen, muss oben **„Save responses in job history"**
eingeschaltet sein – sonst zeigt cron-job.org nur die nackte Zahl.

Bei Erfolg stehen in der Antwort zwei nützliche Zeilen:
`x-accepted-github-permissions: actions=write` bestätigt, dass der Token genau
das darf, was er soll, und `github-authentication-token-expiration` nennt das
Ablaufdatum – das ist der Tag, an dem die Automatik ohne Vorwarnung aufhört.

> **Zur API-Version:** `2022-11-28` funktioniert, ist aber seit dem 10.03.2026
> als veraltet gekennzeichnet; abgeschaltet wird sie am 10.03.2028. Die
> Nachfolgerin heißt `2026-03-10`. Ein Wechsel ändert an diesem Aufruf nichts
> Messbares – GitHub meldet für den dispatches-Endpunkt weiterhin `2022-11-28`
> als gewählte Version – schadet aber auch nicht. Spätestens Anfang 2028
> umstellen.

Zwei Stolperfallen beim Eintippen, beide schon passiert:

* Der Wert von `Authorization` ist **`Bearer ` + Token**, nicht der Token allein.
* `Content-Type` heißt `application/json` – ein verschlucktes erstes Zeichen
  fällt in dem schmalen Feld kaum auf.

Danach unter <https://github.com/suffig/esrw/actions> nachsehen: dort muss ein
Lauf mit dem Auslöser **workflow_dispatch** stehen.

Zum Schluss in cron-job.org die Benachrichtigung bei Fehlern einschalten – dann
merkst du es, wenn der Token abläuft.

### 9.5 Was mit dem GitHub-Zeitplan passiert

Der bleibt drin und kostet nichts. Er läuft weiter, wann immer GitHub Lust hat,
und ist damit die Rückfallebene, falls der externe Dienst ausfällt. Doppelte
Läufe schaden nicht: ändert sich nichts, sind die Feeds byte-gleich und es wird
nicht einmal ein Commit erzeugt.

---

## Schritt 10 (optional) – Mitgliederbereich mit Supabase

Der Reiter **Mitglieder** bietet Konten, ein Profil und eine Abrechnung je Saison
(Kilometer, Vergütung, Auslagen, CSV-Export). Dafür braucht es zum ersten Mal
ein Backend: eine Datenbank mit Login. Supabase liefert beides, kostenlos für
diese Größenordnung. GitHub Pages bleibt, wie es ist – der Browser spricht
direkt mit Supabase.

Solange nichts eingerichtet ist, zeigt der Reiter nur einen Hinweis. Alles
andere funktioniert weiter wie bisher.

### 10.1 Projekt anlegen

1. <https://supabase.com> → **Start your project** → Konto anlegen (GitHub-Login
   geht)
2. **New project**
   * **Name**: `esrw`
   * **Database Password**: generieren lassen und im Passwortmanager ablegen –
     du brauchst es später praktisch nie, aber es lässt sich nicht anzeigen
   * **Region**: **Frankfurt (eu-central-1)** – die Daten bleiben in der EU
3. Warten, bis das Projekt steht (eine Minute)

### 10.2 Tabellen anlegen

Links **SQL Editor** → **New query** → den kompletten Inhalt von
`supabase/schema.sql` einfügen → **Run**.

Das legt die Tabellen an (`profile`, `einsaetze`, `gesuche`, `angebote`,
`sperren`, `push_abos`), den privaten Ablageordner `belege` für Quittungen
und die Zugriffsregeln: **Profil, Abrechnung, Belege und Push-Adressen sieht
und ändert ausschließlich der Besitzer.** Gesuche, Angebote und
Verfügbarkeiten sehen alle angemeldeten Mitglieder, ändern darf sie nur, wem
sie gehören. Das erzwingt die Datenbank selbst, nicht die Webseite. Auch wer
den anonymen Schlüssel aus dem Quelltext kopiert, kommt an fremde Daten nicht
heran.

Die Datei lässt sich gefahrlos mehrfach ausführen – **und das musst du auch
tun, wenn sie sich ändert** (steht dann im Commit; aktuell v9). Fehlt eine Tabelle, sagt
die App „Die Datenbank kennt eine Tabelle noch nicht“.

**Danach einmalig dich selbst zum Admin machen** (sonst kann niemand
freigeschaltet werden, auch du nicht). Reihenfolge:

1. In der App **Mitglieder → Konto anlegen**, Link in der Bestätigungsmail
   antippen. Die Profilzeile entsteht dabei von selbst (Datenbank-Trigger),
   einen Namen musst du dafür noch nicht wählen.
2. Im SQL Editor, mit deiner Adresse:

```sql
update public.profile set admin = true, freigeschaltet = true
 where email = 'deine@adresse.de';
```

3. Prüfen – die Zeile muss `admin = true` zeigen:

```sql
select email, slug, admin, freigeschaltet from public.profile;
```

4. In der App abmelden und wieder anmelden. In der Unterreiter-Leiste
   steht jetzt ganz rechts **Admin**.

Kommt bei Schritt 3 keine Zeile: Das Konto ist noch nicht bestätigt
(`select email, email_confirmed_at from auth.users;` – ist die Spalte leer,
den Link aus der Mail antippen oder in der App „Bestätigungsmail erneut
senden“) oder `schema.sql` wurde vor der Registrierung noch nicht bis v6
ausgeführt – dann einfach noch einmal ausführen, der Nachtrag holt
bestehende Konten in die Tabelle.

### 10.3 Login-Einstellungen

Links **Authentication** → **URL Configuration**:

* **Site URL**: `https://www.esrw.app/`
* **Redirect URLs** → **Add URL**: `https://www.esrw.app/**`

Ohne das landen Bestätigungslinks aus der E-Mail auf einer leeren Seite.
**Nach einem Domainwechsel muss das hier nachgezogen werden** – sonst
zeigen die Links noch auf die alte Adresse. Die alte Adresse darf ruhig
zusätzlich in den Redirect URLs stehen, solange noch Links unterwegs sind.

Unter **Authentication → Providers → Email** kannst du entscheiden, ob neue
Konten die E-Mail bestätigen müssen (**Confirm email**). Für einen
Kollegenkreis ist *an* sinnvoll – dann kann niemand mit fremder Adresse ein
Konto anlegen.

Empfohlene Schalter, alle unter **Authentication**:

| Wo | Schalter | Empfehlung |
|---|---|---|
| Providers → Email | Confirm email | **an** |
| Providers → Email | Minimum password length | **8** (die App verlangt es auch) |
| Providers → Email | Password requirements | mindestens „Letters and digits“ |
| Attack Protection (oder Settings) | Leaked password protection | **an**, wenn im Plan enthalten – lehnt Passwörter ab, die in bekannten Datenlecks stehen |
| Rate Limits | alles | Voreinstellung lassen |
| Providers → Email | Secure email change | **an** |

Die Links in den Mails (Bestätigung, Passwort vergessen) führen auf die
App; die verarbeitet sie im Reiter Mitglieder – beim Passwort-Link erscheint
dort direkt „Neues Passwort“. **Ohne die Site URL und Redirect URL von oben
landen die Links auf `localhost:3000`, also im Nichts** – das Konto ist
dann zwar bestätigt, aber niemand merkt es.

#### E-Mails auf Deutsch

Supabase verschickt englische Standardmails („Confirm your signup“). Unter
**Authentication → Email Templates** lassen sich Betreff und Text je Mail
ersetzen. Fertige Vorlagen im Stil der App liegen in `supabase/mails/` –
den ganzen Inhalt einer Datei ab `<!DOCTYPE html>` in **Message body**
kopieren, den Betreff in **Subject**:

| Vorlage in Supabase | Datei | Betreff |
|---|---|---|
| Confirm signup | `registrierung.html` | `ESRW App: Bitte E-Mail bestätigen` |
| Invite user | `einladung.html` | `ESRW App: Du bist eingeladen` |
| Magic link | `anmeldelink.html` | `ESRW App: Dein Anmeldelink` |
| Change email address | `email-aendern.html` | `ESRW App: Neue E-Mail-Adresse bestätigen` |
| Reset password | `passwort.html` | `ESRW App: Neues Passwort festlegen` |
| Reauthentication | `bestaetigungscode.html` | `ESRW App: Dein Bestätigungscode` |

Die Platzhalter (`{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .Email }}`,
`{{ .NewEmail }}`) setzt Supabase ein – sie müssen drinbleiben. Alle sechs
entstehen aus einem Gerüst; wer an Farben oder Kopf etwas ändert, ändert
es in allen.

Die Registrierungsmail erklärt in drei Schritten, was danach kommt:
bestätigen, Profil ausfüllen (Anschrift, Wohnort, Handynummer), Kalender
abonnieren.

#### Eigener Absender

Mit dem Standardabsender von Supabase (`noreply@mail.app.supabase.io`)
landen die Mails oft im Spam und es gehen nur wenige pro Stunde raus.
Deshalb läuft der Versand über **Resend** mit eigener Domain:

* Project Settings → Auth → **SMTP Settings**: Enable custom SMTP an,
  Absender `noreply@auth.esrw.app`, Name `ESRW App`, Host
  `smtp.resend.com`, Port 465, Benutzer `resend`, Passwort = API-Schlüssel
  aus Resend (steht nur dort und im Supabase-Dashboard, nirgends sonst).
* Bei Resend ist die Domain `auth.esrw.app` mit ihren DNS-Einträgen (SPF,
  DKIM) hinterlegt; ohne sie lehnt Resend den Versand ab.
* Unter Authentication → **Rate Limits** lässt sich die Zahl der Mails pro
  Stunde jetzt anheben.

Die App nennt den Absender im Hinweis nach der Registrierung
(`zeigeMailHinweis()` in `docs/mitglieder.js`) – wer ihn ändert, ändert
ihn dort mit.

### 10.4 Zugangsdaten eintragen

Links **Project Settings** (Zahnrad) → **API**:

* **Project URL** → nach `docs/supabase.json` in `"url"`
* **Project API keys → anon public** → nach `"anon_key"`

```json
{
  "url": "https://abcdefghijkl.supabase.co",
  "anon_key": "eyJhbGciOi…",
  "mock": false
}
```

Der **anon**-Schlüssel darf im Quelltext liegen – er ist genau dafür gemacht
und öffnet nichts, was die Zugriffsregeln nicht erlauben. Der **service_role**-
Schlüssel darunter ist etwas anderes: **niemals** irgendwo eintragen.

Committen, pushen, fertig. Beim nächsten Öffnen des Reiters erscheint die
Anmeldung.

### 10.5 Ausprobieren ohne Supabase

Mit `"mock": true` in `supabase.json` läuft eine Attrappe im Browser: Konten
und Einträge landen nur im `localStorage` dieses Geräts, nichts geht raus.
Damit lässt sich die Oberfläche durchklicken, bevor das Projekt steht. Vor dem
Veröffentlichen wieder auf `false`.

### 10.6 Was drin ist

Nach der Anmeldung wählt man einmal seinen Namen von esrw.de, die
**Heimatadresse** (Startpunkt für die Strecke; nach dem Tippen **Adresse
suchen** drücken) und das **Kilometermodell**:

| Modell | Rechnung | Voreinstellung |
|---|---|---|
| Entfernungspauschale | einfache Strecke, nur volle km | 0,38 €/km – gilt seit 01.01.2026 ab dem ersten Kilometer |
| Reisekosten | gefahrene km, hin und zurück | 0,30 €/km |

Welches Modell für Schiedsrichter passt, ist Sache des Steuerberaters; die
Sätze lassen sich jederzeit ändern.

**Abrechnung**: alle Spiele der Saison aus dem Archiv, auch die, die auf
esrw.de längst verschwunden sind. Drei Knöpfe oben:

* **Strecken berechnen** – holt einmal je Halle die Straßenkilometer von der
  Heimatadresse (Routendienst OSRM, nur Koordinaten gehen raus, kein Schlüssel
  nötig), merkt sie sich im Profil und trägt sie bei allen Spielen ohne
  km-Angabe ein. Fällt der Dienst aus, bleibt Luftlinie × 1,3.
* **Vergütung eintragen** – setzt die Grundgebühr nach der ESRW-Gebührenordnung
  (`docs/gebuehren.json`) aus Liga, Rolle und Anzahl Offizieller. Was sich nicht
  zuordnen lässt (DNL, U17-Bundesliga, Auswahlspiele), bleibt leer.
* **CSV** – für Excel oder den Steuerberater, mit allen Einzelposten.

Je Spiel: km einfach, Vergütung, Auslagen, Notiz und drei Schalter:
**bezahlt**, **vor Ort ausgefallen** (50 %), **übergreifend** (nur bei
Regionalliga West und Frauen 2. Liga; +50 € je SR, im 2-Mann-System +75 €).
Den **Zuschlag von 20 %** bei Spielbeginn bis 09:14 oder ab 21:46 Uhr setzt die
Seite selbst. Reihenfolge (die Ordnung sagt es nicht): erst +20 %, dann
übergreifend, dann die Halbierung.

Oben stehen die Summen doppelt: **Saison** und **Steuerjahr** – fürs Finanzamt
zählt das Kalenderjahr, für den Verband die Saison. Die Saison wählst du oben
aus; das Archiv behält alle Spielzeiten, die Steuerjahr-Summe rechnet über
Saisongrenzen hinweg.

Die Spiele sind nach Monat gruppiert; **Monat als bezahlt ✓** hakt alle
offenen Spiele des Monats auf einmal ab, wenn die Abrechnung des Verbands
gekommen ist.

**+ Beleg (Foto/PDF)** hängt Quittungen an ein Spiel (Parkticket, Bahnticket).
Die Dateien liegen in deinem privaten Ordner bei Supabase; niemand sonst kann
sie öffnen, auch nicht über einen weitergegebenen Link – der läuft nach fünf
Minuten ab.

Wenn der ESRW die Gebühren ändert: `docs/gebuehren.json` anpassen, committen.

**Tauschbörse** (zweiter Unterreiter): Wer ein Spiel abgeben muss, stellt es
ein – aus der Liste oder direkt aus den Tauschoptionen unter dem Spiel
(„Ersatz in der Tauschbörse suchen“). Alle Mitglieder sehen offene Gesuche
und melden mit **Ich kann übernehmen**, gern mit Handynummer im Feld dazu.
Der Suchende sieht die Namen, spricht sich ab und setzt das Gesuch auf
**Erledigt**. Eingeteilt wird weiterhin vom Obmann – die Börse zeigt nur,
wer könnte.

**Verfügbarkeit** (dritter Unterreiter): je Wochenendtag der nächsten zehn
Wochen **frei / nicht / gern**, andere Tage über das Datumsfeld. Das fließt
in die Tauschoptionen aller Kollegen ein: wer „nicht“ gesetzt hat, taucht
dort nicht auf; wer „gern“ gesetzt hat, steht ganz oben. Der Obmann sieht
das nicht automatisch – Abmeldungen laufen weiter über ihn.

**Notizen** (vierter Unterreiter): private Spielnotizen – Vorkommnisse,
Strafen, Lernpunkte. Eintragen direkt unter dem Spiel („Notiz“), hier alle
auf einmal, durchsuchbar. Sieht nur du.

**Konto** (fünfter Unterreiter): Einstellungen (Name, Adresse, Sätze),
Push-Benachrichtigungen (Schritt 11) und die **Handynummer für
Gespannkollegen** – freiwillig; wer sie freigibt, bekommt auf der Spielkarte
bei den Kollegen „Anrufen“ und „WhatsApp“ und umgekehrt.

**Unter jedem Spiel** (angemeldet) klappt eine Zeile wie „2 Hallen-Hinweise ·
1 Kontakt · Notiz ✓“ auf:

* **Hallen-Hinweise** – gemeinsames Wissen aller Mitglieder je Halle:
  Parken, Kabineneingang, Schlüssel, Kantine. Jeder kann ergänzen, löschen nur
  den eigenen Eintrag.
* **Gespann** – Anrufen / WhatsApp bei Kollegen, die ihre Nummer freigegeben
  haben.
* **Fahrgemeinschaft** – „Ich fahre ab Iserlohn, 2 Plätze frei“; die
  Gespannkollegen sehen es auf ihrer Karte desselben Spiels.
* **Meine Notiz** – privat, speichert von selbst.

**Abfahrtszeit**: Mit Heimatadresse steht auf der Karte oben „Abfahrt ca.
17:50 Uhr · 40 Min., 38 km ohne Verkehr“ – Fahrzeit vom Routendienst OSRM,
also ohne Stau. Einmal je Halle berechnet, im Profil gemerkt.

> **Keine Steuerberatung.** Die Abrechnung ist eine Aufstellung. Ob und wie
> Vergütung und Fahrtkosten steuerlich zählen – Ehrenamtspauschale,
> Übungsleiterpauschale, Werbungskosten – hängt vom Einzelfall ab und sagt
> dir dein Steuerberater, nicht diese Seite.

**Hinter dem Login liegen** außerdem die Tauschoptionen. Anzeigen, Spielplan
und Kalender bleiben offen.

### 10.6a Was ein neuer Kollege sieht

1. **Mitglieder → Konto anlegen** → Karte „Fast geschafft – wir haben eine
   E-Mail an … geschickt“.
2. Link in der Mail → landet in der App, Meldung „E-Mail bestätigt –
   willkommen!“, direkt die Frage „Wer bist du?“.
3. Name wählen, optional Adresse → Abrechnung geht sofort.
4. Gelber Hinweis „wartet auf Freischaltung“, bis du unter Konto →
   Freischaltung getippt hast.

Wer sich anmelden will, bevor der Link angetippt wurde, bekommt „noch nicht
bestätigt“ und einen Knopf **Bestätigungsmail erneut senden**. Abgelaufene
Links (24 Stunden) werden beim Ankommen erklärt, ebenfalls mit diesem Knopf.

### 10.6b Ankündigungen, Monatsabrechnung, Fahrtenbuch, Hallen-Seite

* **Info** (Unterreiter): Ankündigungen von dir an alle Mitglieder –
  Lehrgang, Regeltest, Sitzung. Als Admin siehst du oben „Neue Ankündigung“:
  Überschrift, Text, optional „gilt bis“, „wichtig“ und **„auch als Push an
  alle mit Push“** (geht beim nächsten Workflow-Lauf raus, also innerhalb
  von 30 Minuten). Ungelesene zählt der Reiter „Info“ und die Leiste unten.
* **Abrechnung → „per E-Mail“** am Monat: öffnet die Mail-App mit einer
  fertigen Aufstellung (Spiele, Vergütung, km, Summe). Empfänger kommt aus
  **Konto → Einstellungen → E-Mail des Obmanns**; ohne Eintrag bleibt das
  An-Feld leer.
* **Abrechnung → Fahrtenbuch**: Steuerjahr wählen, „Drucken / PDF“ –
  Datum, von (Heimatadresse), nach (Halle mit Adresse), Zweck, km, Betrag.
  Nur Spiele mit km-Eintrag.
* **Tauschbörse**: Steht auf esrw.de inzwischen jemand anderes im Spiel,
  setzt die App (und der Workflow) dein Gesuch von selbst auf „erledigt“;
  wer „Ich kann“ gemeldet hatte, bekommt einen Push.
* **Hallen-Seite** (ohne Login): Tipp auf einen Hallennamen – Adresse,
  Route, alle Spiele dort; angemeldet dazu deine Fahrzeit und die
  Hallen-Hinweise.
* **Statistik → „Meine Saison als Bild teilen“**: erzeugt ein Bild
  (1080×1350) fürs Teilen.

### 10.6c Wo ist was (seit dem Umbau auf fünf Reiter)

| Reiter unten | Inhalt |
|---|---|
| Start | nächstes Spiel mit Wetter/Abfahrt, Termine, Pins, Kalender-Karte, deine Spiele, ganz unten dein Profil mit „Wechseln“ – was davon erscheint, stellst du unter **Mehr → Einstellungen → Startseite** ein (Wochenstreifen, „Danach“ und Radar sind standardmäßig aus; der Link „Startseite anpassen“ steht auch unten auf Start). Die Zähl-Kacheln liegen jetzt in der Statistik („in 7 Tagen“) und als Zähler unter „Mehr“ |
| Statistik | eigene Seite (Mehr → Statistik oder Kachel auf Start): Saison, Ligen, Hallen, Partner, Saisonziel, Archiv, Saison-Bild |
| Spielplan | alle Spiele; Filter-Blatt (vergangene, unbesetzte, meine Hallen, meine Spiele, Ligen), Karten / Liste / Monat, Drucken |
| Tausch | Tauschbörse (Login) |
| Abrechnung | Abrechnung, Fahrtenbuch, CSV (Login) |
| Mehr | in drei Gruppen: **Gemeinsam** (Info, Verfügbarkeit, Hallenkarte, Admin), **Für dich** (Statistik, Notizen), **Konto und App** (Konto, Einstellungen, Diagnose) |

Ein Tipp auf ein Spiel öffnet die **Spielseite**: Route, Teilen, „In
Kalender“ (nur dieses Spiel als Datei mit Abfahrtsalarm), Anrufen/WhatsApp
der Gespannkollegen direkt in der Kopfkarte, Wetter, Abfahrt,
Spieltag-Checkliste (Vorlage selbst anpassbar, privat), Gespann-Notizen,
Fahrgemeinschaft, Notiz, Tauschoptionen. Unter „Mehr“ liegen die Bereiche
als Kacheln mit Zählern. Auf fremden Profilen: „Anpinnen“ – bis zu drei
Kollegen erscheinen als Avatare auf Start.

### 10.6d Termine und Tausch abschließen (Schema v8)

* **Termine**: Eine Ankündigung mit Datum („Termin“) erscheint bei allen auf
  der Startseite unter „Nächste Termine“; wer Push an hat, bekommt am
  Vortag ab 17 Uhr eine Erinnerung.
* **Tausch abschließen**: Der Suchende tippt in seinem Gesuch auf ein
  Angebot („annehmen“). Status wird „vereinbart“, der Helfer bekommt Push,
  und die Mail-App öffnet sich mit „Bitte Spiel X von A auf B umteilen“ an
  die Obmann-Adresse aus den Einstellungen. Sobald esrw.de den neuen Namen
  führt, setzt der Workflow das Gesuch auf „erledigt“. „Doch nicht“ macht es
  wieder offen.
* **Verfügbarkeit**: Zeitraum von–bis auf einmal (Urlaub), zwei Monate als
  Mini-Kalender (Tipp wechselt frei → nicht → gern).
* **Konto**: Übersicht (Freischaltung, Adresse, Push-Geräte) und E-Mail
  ändern (Bestätigung an beide Adressen).
* **Abrechnung**: kompakte Zeilen, Details klappen per Tipp auf; „bezahlt“
  direkt in der Zeile.

### 10.6e Gespann-Notizen, Radar, Geräte (Schema v9)

* **Gespann-Notizen**: Auf der Spielseite kurze Nachrichten, die nur die
  Kollegen im selben Spiel sehen (die Datenbank prüft das über die Slugs im
  Gespann). Push an die anderen beim nächsten Lauf.
* **Vertretungs-Radar** auf Start: fremde Gesuche und unbesetzte Spiele bis
  40 km von zu Hause an Tagen ohne eigenes Spiel und ohne „nicht“-Sperre –
  mit „Ich kann“ direkt aus der Karte.
* **Konto → Push-Geräte**: jedes Gerät einzeln abmelden, „Test“ schickt
  beim nächsten Lauf eine Server-Push nur an dieses Gerät.
* **Einstellungen im Konto**: Schrift, Farbe, Karten-App, kompakt und
  Saisonziel wandern beim Login auf jedes Gerät mit.
* **Kalender-Link prüfen**: Die Kalender-Karte prüft beim Aufklappen, ob der
  Feed erreichbar ist, wie viele Termine drinstehen und wann er sich zuletzt
  geändert hat. Ob das Handy ihn abruft, kann die Seite nicht sehen – das
  steht nur im Kalender-Konto des Geräts (Einstellungen → Kalender → Accounts).
* **Offline**: oranger Balken oben, Kalender/Spielplan/Spielseiten laufen aus
  dem Cache.

### 10.6f Funktionen an- und abschalten (Schema v10)

Unter **Mehr → Admin → Funktionen** schaltest du Bereiche für alle
Mitglieder an oder ab: Tauschbörse, Verfügbarkeit, Abrechnung, Info und
Termine, Notizen, Gespann (Gespann-Notizen, Handynummern, Fahrgemeinschaft),
Hallen-Hinweise und Hallenkarte, Statistik, Spieltag-Checkliste, Wetter,
Push. **Tauschbörse und Verfügbarkeit starten abgeschaltet** – einschalten,
wenn genug Kollegen dabei sind.

Abgeschaltete Bereiche verschwinden aus der Leiste unten, aus „Mehr“, von
den Spielseiten und aus den Einstellungen; Links darauf landen mit einem
Hinweis auf „Mehr“. Daten bleiben in der Datenbank, der Workflow schickt
für abgeschaltete Bereiche keinen Push. Die Schalter liegen in der Tabelle
`funktionen` (lesbar für alle, schreibbar nur für Admins) – dafür einmal
`supabase/schema.sql` neu ausführen.

Die Abrechnung zeigt oben nur noch Vergütung, Fahrtkosten und „noch offen“;
Saison-Details, Steuerjahre, Werkzeuge (Strecken, Vergütung, CSV,
Fahrtenbuch, Drucken) und die Rechenregeln klappen bei Bedarf auf.

### 10.6g Konto in den Einstellungen, Heute-Modus, Suche, Monatsabschluss (Schema v11)

* **Ein Ort für alles Persönliche:** Mehr → Einstellungen zeigt oben dein
  Konto (Profil bearbeiten, Push mit Geräten, Handynummer, E-Mail, Passwort,
  Daten, Abmelden), darunter App, Startseite und **Bereiche** – dort blendet
  jeder für sich aus, was er nicht braucht (nur auf den eigenen Geräten,
  mit Konto synchron). Der Unterreiter „Konto“ im Mitgliederbereich ist weg.
* **Heute-Modus:** Am Spieltag zeigt die Kopfkarte einen Countdown bis zur
  Abfahrt (mit Heimatadresse) bzw. bis zum Treffpunkt, Anruf-Knöpfe für die
  Gespannkollegen (wenn Nummern freigegeben) und die Checkliste direkt darunter.
* **Suche über alles:** Die Lupe oben sucht Kollegen, Hallen, Vereine,
  Spiele und Termine; ein Tipp springt direkt hin.
* **Kollegen-Seite:** Auf einem fremden Profil steht oben „Du und …“ mit den
  gemeinsamen Spielen, Anrufen/WhatsApp (wenn freigegeben) und „Mitfahrt
  anfragen“ (WhatsApp mit vorgefülltem Text zum nächsten gemeinsamen Spiel).
* **Monatsabschluss:** In der Abrechnung schließt „Monat abschließen“ den Monat
  ab – Monatsmail geht raus, alle Spiele gelten als abgerechnet; danach nur
  noch „alles bezahlt ✓“. Der Workflow erinnert ab dem 27. (bis zum 3. des
  Folgemonats, ab 17 Uhr) per Push an nicht abgeschlossene Spiele. Dafür
  `supabase/schema.sql` neu ausführen (Spalte `abgerechnet`).
* **Wochenvorschau:** Sonntags ab 18 Uhr kommt per Push „Deine Woche: …“ mit
  den Spielen der nächsten sieben Tage – abschaltbar in der Push-Karte.
* **Onboarding:** Die Drei-Schritte-Karte verschwindet nach dem Kalender-Abo;
  ohne Konto bleibt ein Einzeiler mit Link.

### 10.6h Spiele korrigieren (Schema v12)

Admins sehen auf jeder Spielseite unten **„Korrigieren (Admin)“**: Halle
(Auswahl aus venues.json), Anstoß, Treffpunkt, Hinweis für alle, „Spiel
abgesagt“. Leere Felder bleiben wie auf esrw.de. Die Korrektur gilt für
alle: in der App sofort (Karten, Spielseite, Kopfkarte zeigen „✎ Vom
Betreiber korrigiert: …“), in Kalender-Feeds und Push beim nächsten Lauf
(Titel „ABGESAGT · …“, Zeile „Korrektur vom Betreiber“ in der Beschreibung).
„Korrektur entfernen“ stellt den Stand von esrw.de wieder her. Tabelle
`spiel_korrekturen` – dafür `supabase/schema.sql` neu ausführen.

Hallen-Erkennung: Steht hinter einem **unbekannten** Gastverein ein Ort
(„Ratinger Ice Aliens - Chiefs Leuwen Düsseldorf !!!“), zählt der Ort als
Spielort (Düsseldorf). Bekannte Vereine mit Ortsnamen („Eisadler Dortmund“)
sind davon nicht betroffen.

### 10.6i Anleitung in der App, Spiele anlegen, Hallen pflegen, Termine, Änderungen (Schema v13)

* **Anleitung (Tour):** Beim ersten Öffnen führt die App in sechs Schritten
  durch Namen wählen, Kalender-Abo, App + Push, Konto und die Reiter. Nach
  dem ersten Einrichten eines Kontos folgt eine zweite Runde (Push,
  Abrechnung, Spielseite, Tausch, Einstellungen, Termine). Jederzeit wieder:
  Mehr → Anleitung.
* **Spiel anlegen (Admin):** Mehr → Admin → „Spiel anlegen“ – für Spiele,
  Turniere oder Lehrgänge, die auf esrw.de fehlen, mit Halle, Treffpunkt,
  Hinweis und Besetzung (bis vier Namen aus der Liste). In der App sofort,
  in Kalender und Push beim nächsten Lauf; auf der Spielseite steht „Vom
  Betreiber angelegt“, Admins können es dort löschen.
* **Hallen und Vereine (Admin):** Mehr → Admin → „Hallen und Vereine“ zeigt
  nicht erkannte Heimvereine und ordnet sie einer Halle zu; neue Hallen mit
  Adresse (Koordinaten über die Adresssuche). Tabellen `vereine_extra` und
  `hallen_extra` – der Workflow liest sie vor der Hallen-Erkennung.
  Dauerhaft gehört die Zuordnung trotzdem in `venues.json`.
* **Änderungen:** Mehr → Änderungen listet 14 Tage: neue, geänderte und
  abgesetzte Einteilungen aller Kollegen (`docs/protokoll.json`, vom
  Workflow gepflegt), Korrekturen und angelegte Spiele des Betreibers.
* **Termine zu-/absagen:** Ankündigungen mit Datum bekommen „Ich komme /
  Komme nicht“ mit Zähler; Admins sehen, wer geantwortet hat.
* **Offizielle Hallen-Hinweise:** Admins markieren einen Hallen-Hinweis als
  offiziell – er steht dann oben, auf der Spielseite und Hallen-Seite für
  alle (auch ohne Login) und in der Kalender-Beschreibung.
* **Korrektur-Push:** Ändert der Betreiber ein Spiel (oder esrw.de), meldet
  der nächste Lauf das den Betroffenen als „Korrektur vom Betreiber: …“
  bzw. „Geändert: …“ per Push – wie bei jeder Änderung auf esrw.de.

### 10.6j Abrechnung für Selbstständige, Verpflegung, eigene Spiele, Telefonliste, Zusammen fahren, Archiv (Schema v14)

* **Kilometer hin und zurück:** In der Abrechnung unter „Abrechnungsart“
  zwischen einfacher Strecke (Entfernungspauschale, 0,38 €/km) und „hin und
  zurück“ (Selbstständige, 0,30 €/km gefahren, km doppelt) umschalten – gilt
  sofort für alle Summen, CSV, Monatsmail und Fahrtenbuch.
* **Verpflegungsmehraufwand:** ebenfalls dort – aus, automatisch (14 € ab
  8 Std. Abwesenheit: Abfahrt bis Rückkehr, Fahrzeit aus der gemerkten
  Strecke) oder immer 14 €. Je Spiel änderbar („Verpflegung €“ in den
  Details), eigene Kachel in den Summen, Spalte in der CSV.
* **Spiel selbst eintragen:** Werkzeuge → „Spiel eintragen“ (Datum, Liga,
  Begegnung, Halle, Rolle). Nur für dich und die Abrechnung – mit km,
  Vergütung, Verpflegung, „selbst eingetragen“ als Kennzeichen, löschbar.
* **Telefonliste (Admin):** Mehr → Admin → „Telefonliste“ – Nummern aller
  Kollegen einzeln oder als Liste einfügen („Name; Nummer“ je Zeile).
  Freigeschaltete Mitglieder bekommen dann Anrufen/WhatsApp direkt in der
  Kopfkarte der Spielseite, auf der Kollegen-Seite und unter „Zusammen
  fahren“. Eine selbst freigegebene Nummer geht vor.
* **Zusammen fahren:** Mehr → „Zusammen fahren“ – je eigenem Spiel der
  nächsten 14 Tage: wer am selben Tag in derselben Halle ist (Gespann und
  andere Spiele), wer Mitfahrt bietet oder sucht, Anruf/WhatsApp, eigener
  Status „biete Plätze“ / „suche Mitfahrt“; oben eine Karte mit den Hallen,
  Zuhause und Luftlinien. Auf der Spielkarte gibt es dazu „Ich biete“ /
  „Ich suche“.
* **Alle Spiele in der Datenbank:** Der Workflow schreibt bei jedem Lauf das
  komplette Archiv (`historie.json`) plus das aktuelle Datenfenster mit
  Besetzung und Slugs in `spiele_archiv` (Service-Schlüssel, nur lesbar
  für angemeldete Mitglieder). Die Abrechnung liest daraus je Person – so
  bleiben alte Saisons erhalten, auch wenn `archiv.json` sie nicht mehr
  führt. Backup-Tipp: Supabase → Table Editor → Export CSV.

### 10.6k Wohnort teilen, Saison-Archive (Schema v15)

* **Auf dem Weg:** Wer unter Einstellungen → Profil „Wohnort für
  Fahrgemeinschaften teilen“ anhakt, legt nur den Ortsnamen und die Lage
  auf etwa einen Kilometer gerundet ab (Tabelle `wohnorte`, keine Adresse,
  jederzeit abwählbar). „Zusammen fahren“ und die Fahrgemeinschaft auf der
  Spielkarte zeigen dann „auf dem Weg“: Der Kollege liegt auf deinem Weg
  (Umweg höchstens 8 km oder 30 % der Strecke, Luftlinie × 1,3) oder du auf
  seinem. Geteilte Wohnorte erscheinen grob auf der Karte.
* **Saison-Archive:** Nach dem Saisonwechsel (1. Juli) friert der Workflow
  jede abgeschlossene Saison in `docs/archiv/<saison>.json` ein – kompakt,
  eine Zeile je Spiel mit Namen, Slug und Rolle – und nimmt sie aus
  `historie.json`, die damit klein bleibt. `docs/archiv/index.json` listet
  die Saisons. Statistik, Datenbank-Archiv (`spiele_archiv`), Abrechnung
  und „Alle Spiele im Archiv“ lesen die eingefrorenen Saisons bei Bedarf
  nach; `archiv.json` enthält nur noch die laufende Saison.

### 10.6l Neues Logo, Steuer-Export, Mitfahrt-Push, Schnellabrechnung, Offline (Schema v16)

* **Logo und Farben:** `logo_esrw_app_neu.png` ist die Quelle für alle
  Symbole (`python logo_bauen.py`). Die App ist jetzt schwarz-weiß-rot wie
  das Logo: schwarze Kopfkarte mit roter Kante, rote Rollen-Pille, schwarze
  aktive Reiter, roter Ring um den Avatar. Unter Einstellungen → Farbe ist
  „Schwarz-Rot (Logo)“ der Standard, Eisblau, Grün, Rot, Orange bleiben.
* **Steuer-Export je Kalenderjahr:** Abrechnung → „Saison im Detail und
  Steuerjahre“ → je Jahr „Jahr 2026 als CSV“ und „Jahresblatt drucken“:
  alle Spiele des Kalenderjahres über alle Saisons mit km, Fahrtkosten,
  Verpflegung, Auslagen, Vergütung und Saldo.
* **Mitfahrt-Push:** Setzt jemand „suche“ oder „biete“, bekommen beim
  nächsten Lauf die Gespannkollegen und alle, die laut geteiltem Wohnort
  auf dem Weg liegen, einen Push (Spalte `mitfahrten.gemeldet`).
* **Schnellabrechnung:** Abends (ab 17 Uhr) nach dem Spiel kommt „Spiel
  abrechnen?“, wenn noch keine Zeile da ist; ein Tipp öffnet das Spiel in
  der Abrechnung aufgeklappt und vorbelegt (`#abrechnen/<Kennung>`).
  Abschaltbar in der Push-Karte.
* **Offline-Abrechnung:** Ohne Netz zeigt die Abrechnung den letzten Stand
  (Profil und Einträge aus dem Zwischenspeicher); Änderungen landen in
  einer Warteschlange und werden nachgereicht, sobald Netz da ist oder
  die App neu geöffnet wird.

### 10.6m Archiv-Seite, Änderungen mit Vorher/Nachher

* **Archiv:** Mehr → Archiv zeigt alle eigenen Spiele über alle Saisons
  (Datenfenster, `archiv.json`, eingefrorene Saison-Dateien und – angemeldet –
  die Datenbank), gruppiert nach Monat, mit Suche und Filtern nach Saison,
  Liga, Rolle und Halle plus Kennzahlen (Spiele, Hallen, HSR/LSR). Spiele im
  aktuellen Datenfenster sind antippbar. Admins schalten „Alle Spiele aller
  Kollegen“ ein und filtern nach Person.
* **Änderungen:** Jeder Eintrag „Geändert“ zeigt jetzt, was sich geändert
  hat – Feld, vorher → nachher (Treffpunkt, Anstoß, Datum, Halle, Rolle,
  Ansetzung), Korrekturen des Betreibers sind markiert. Oben „Meine / Alle
  Kollegen“. Auf der Spielseite gibt es dazu den „Änderungsverlauf“ der
  letzten 14 Tage. Das Protokoll (`docs/protokoll.json`) speichert Kennung
  und Felder je Eintrag.

### 10.6n Kleine Runden: Spielplan, Push-Details, Archiv-Export, ruhige Startseite

* **Spielplan:** „Nur meine Spiele“ ist mit gewähltem Namen voreingestellt
  (abwählbar, wird gemerkt); in Wochen- und Monatsansicht wischt man nach
  links/rechts zur nächsten/vorigen Woche bzw. zum nächsten Monat.
* **Push „Geändert“** nennt die Felder vorher → nachher (z. B. „Halle
  Eissporthalle Neuss → Eishalle Brehmstraße, Treffpunkt 17:30 → 18:00“),
  Korrekturen des Betreibers mit „Betreiber:“ davor.
* **Archiv:** unter den Kennzahlen „CSV“ und „Liste teilen/kopieren“ für die
  gefilterte Liste; ein Tipp auf „Spiele“, „Hallen“ oder „Rollen/Kollegen“
  klappt die Aufschlüsselung als Balken auf (je Liga, je Halle,
  Gespannpartner bzw. je Kollege).
* **Startseite „Nur nächstes Spiel“:** Einstellungen → Startseite – blendet
  Kacheln, Termine, Radar, Pins, Kalender-Karte und Wochenstreifen aus; es
  bleiben Kopfkarte, Spiele und Profil.
* **Saison-Bild** in Logo-Schwarz mit rotem Balken.

### 10.6o Abrechnung: ein Status, Schnellzugriff auf Start

* **Abrechnung vereinfacht:** „bezahlt“ und „abgerechnet“ waren dasselbe –
  jetzt gibt es je Spiel nur noch **offen / abgerechnet ✓** (Pille rechts in
  der Zeile, antippen wechselt; in den Details ein Häkchen). Oben: Saison
  und Chips „Offen (n) / Alle“, darunter der Saldo. Je Monat ein Kopf mit
  Spielen, Summe, offenen Einträgen und einem Knopf **„Monat abschließen“**:
  E-Mail an den Obmann und alle Spiele des Monats gelten als abgerechnet;
  danach nur noch „E-Mail erneut“. Kommende Spiele zeigen „kommt“.
  Intern laufen beide Spalten (`bezahlt`, `abgerechnet`) gleich, damit
  Push-Erinnerung und alte Daten weiter passen.
* **Abrechnungs-Leiste:** Statt drei Klapp-Zeilen gibt es eine Leiste
  „Steuerjahre · Abrechnungsart · Werkzeuge · + Spiel · Regeln“; ein Tipp
  öffnet genau ein Panel darunter (Saison-Details und Steuerjahre mit
  CSV/Jahresblatt, km-Modell und Verpflegung, Strecken/Vergütung/CSV/
  Fahrtenbuch/Drucken, Spiel selbst eintragen, Rechenregeln).
* **Schnellzugriff:** Unter der Kopfkarte auf Start eine wischbare Reihe
  Knöpfe – Spielplan, Abrechnung, Archiv, Mitfahren, Änderungen, Tausch,
  Statistik, Einstellungen (nur was eingeschaltet ist). Abschaltbar unter
  Einstellungen → Startseite; in der ruhigen Startseite ausgeblendet.
* **Mehr:** Gruppe „Für dich“ (Archiv, Statistik, Änderungen, Notizen) steht
  jetzt oben, dann „Gemeinsam“, dann „Konto und App“.

### 10.6p Beleg-Foto aus der Zeile, Rückgängig, Liga-Chips, Termin-Karte, Mobil-Feinschliff

* **Beleg-Foto:** Kamera-Knopf rechts in jeder abgerechneten Spielzeile –
  öffnet die Kamera, das Bild wird auf 1600 px verkleinert (JPEG) und
  hochgeladen; die Zahl am Knopf zeigt die Belege. PDFs weiterhin über
  „+ Beleg“ in den Details.
* **Rückgängig:** Nach „Monat abschließen“ bleibt 10 Sekunden ein Knopf
  „Rückgängig“ in der Meldung, der die Spiele wieder auf „offen“ setzt.
* **Spielplan:** Liga-Chips mit Anzahl stehen direkt über den Schnellfiltern
  (farbige Kante je Liga); Hallenname auf jeder Karte führt zur Hallen-Seite.
* **Termin-Karte auf Start:** Steht ein Termin des Betreibers heute, morgen
  oder in bis zu drei Tagen an, bekommt er eine eigene Karte über den
  „Nächsten Terminen“ (Tipp führt zu Info mit Zu-/Absage).
* **Mobil:** Eingabefelder mit 16 px (kein iOS-Zoom beim Tippen), größere
  Tippflächen (Leiste 54 px, Chips/Knöpfe ≥ 34 px), Safe-Area oben, kein
  Tap-Highlight, Tablet-Breite 700–899 px mit drei Menü-Spalten, Querformat
  mit flacher Leiste, sehr schmale Geräte (≤ 360 px) mit zweispaltigen
  Kacheln und kleinerem Titel.

### 10.6q Schalter statt Häkchen

Alle Ja/Nein-Optionen (Einstellungen, Startseite, Bereiche, Filter-Blatt,
Abrechnungs-Details, Admin-Funktionen) sind jetzt große Schalter (46 × 28 px,
ganze Zeile tippbar, Text links, Schalter rechts). Listen zum Abhaken
(Spieltag-Checkliste) haben runde 28-px-Checks mit Haken. Dazu: feine
Kartenkontur, größere Menü-Symbole, einheitliche Auswahlfelder mit Pfeil.

### 10.6r Wischen, Bottom-Sheet, Abrechnungs-Kalender, Rollen-Kante, Einrichtungs-Check, Systemschrift

* **Wischen auf Spielkarten** (Start und Spielplan): nach rechts → Route,
  nach links → „Abrechnen“ (eigenes vergangenes Spiel), sonst Notiz/Details;
  kurze Vibration auf Android, ebenso bei jedem Schalter.
* **Filter als Bottom-Sheet:** Das Filter-Blatt im Spielplan schiebt sich
  von unten hoch (Griff, „Fertig“, Hintergrund antippen oder nach unten
  wischen schließt, Escape am Desktop).
* **Abrechnung → Kalender:** Monatsraster mit Betrag je Tag (rot = offen,
  grün = abgerechnet), Tipp auf einen Tag öffnet die Zeile.
* **Rollen-Kante:** Spielkarten haben links einen Streifen in Rollenfarbe
  (SR schwarz, HSR rot, LSR grau) – im Spielplan nach deiner Rolle in der
  Besetzung.
* **„Alles eingerichtet?“** auf Start (Baustein, abschaltbar): zeigt nur die
  fehlenden Schritte – Kalender-Abo, Push/App, Konto, Heimatadresse,
  Obmann-E-Mail, Wohnort – mit Fortschritt und Direktlink; „Später“ blendet
  14 Tage aus, komplett eingerichtet verschwindet die Karte.
* **Systemschrift:** Die App folgt der iOS-Textgröße (Dynamic Type); die
  eigene Schriftstufe (A−/A/A+) wirkt relativ dazu.

### 10.6s Seitenköpfe, Mehrfachauswahl, Nachricht an Einzelne (Schema v17)

* **Einheitliche Seitenköpfe:** Archiv, Änderungen, Statistik, Zusammen
  fahren, Einstellungen, Hallen- und Spielseite haben denselben Kopf –
  großer Titel, Kontextzeile, „Zurück“ als Pille rechts.
* **Spielkarten kompakter:** schmalere Zeitspalte, einzeilige Hallenzeile,
  im Spielplan Gespann nur mit Nachnamen als kleine Chips.
* **Leere Zustände mit Aktion:** z. B. „Namen wählen“, „Spielplan ansehen“,
  „+ Spiel selbst eintragen“, „Wohnort teilen“ als Knopf statt nur Text.
* **App-Badge:** die Zahl auf dem Home-Screen-Symbol (Ankündigungen,
  Gesuche, wartende Konten) wird jetzt auch wieder gelöscht.
* **Nachricht an Einzelne (Admin):** Im Ankündigungs-Formular „An: alle /
  Liga-Gruppe (alle dort Eingeteilten) / Kollege“. Nur die Empfänger (und
  Admins) sehen sie – per RLS, Spalte `ankuendigungen.an_slugs` –, Push und
  Termin-Erinnerung gehen nur an sie. `supabase/schema.sql` (v17) ausführen.
* **Zuletzt gesehen:** Scrollposition wird je Seite gemerkt (auch
  Spielseiten) und beim Zurückkommen wiederhergestellt – mit mehreren
  Anläufen, falls die Liste noch lädt.
* **Mehrfachauswahl in der Abrechnung:** Zeile lange drücken (Desktop:
  Rechtsklick) → Auswahlmodus mit runden Checks; Leiste unten: abgerechnet ✓,
  offen, CSV, Alle, Fertig.
* **Offline-Balken** nennt den Datenstand, was geht/was Netz braucht und wie
  viele Abrechnungs-Änderungen aufs Nachreichen warten.

### 10.6t Abrechnung ohne Abschluss – nur fürs Finanzamt

Die Abrechnung ist eine private Aufstellung: **nichts muss gemeldet oder
abgeschlossen werden.** Es gibt keinen Status „offen/abgerechnet“ und
keine Monatsmail mehr. Oben stehen Vergütung, Kosten (Fahrt, Verpflegung,
Auslagen) und der Saldo; der Filter „Unvollständig“ zeigt vergangene
Spiele ohne Vergütung oder km. Je Monat: Anzahl, Summe, fehlende Beträge.
Am Jahresende: Leiste → „Steuerjahre“ → Jahresblatt drucken / CSV; Anfang
Januar erinnert ein Push daran. „Alles eingerichtet?“ fragt nicht mehr
nach der Obmann-E-Mail (die bleibt nur für „Obmann anschreiben“ auf der
Spielseite). Mehrfachauswahl: Verpflegung 14 € setzen/entfernen, CSV.

### 10.6u Feinschliff-Runde (Bugfixes, Design, QoL)

* Direktlink auf einen Bereich (z. B. `#mitglieder/tausch`) beim ersten
  Besuch: erst die Funktions-Schalter laden, dann routen – vorher landete
  man fälschlich auf „abgeschaltet“.
* „In drei Schritten startklar“ und „Neu in der App“ erscheinen nur noch auf
  der eigenen Startseite, nicht auf fremden Profilen oder Unterseiten.
* Spielseite: „Weiteres“ als Zeilen mit Symbol und Pfeil („Zur Abrechnung
  dieses Spiels“ springt direkt zur Zeile, „Obmann anschreiben“); Extras
  (Fahrgemeinschaft, Gespann-Notizen, Notiz) mit Trennlinien statt
  aufklappbarem Kopf.
* Statistik-Kacheln passen zu viert in eine Reihe; Archiv-Kachel „HSR / LSR“
  kürzer; Text-Absätze (`.meta`) mit Links brechen wieder normal um.
* Dunkelmodus: Avatar-Initialen im Konto lesbar; Kartenmarker immer rot.
* Formulare: Datumsfelder in zweispaltigen Feldern laufen nicht mehr über,
  auf sehr schmalen Geräten einspaltig. Kopfzeile: „Stand vor 12 Min.“ –
  die Zahlen stehen auf dem Handy im Tooltip.
* Notizen leer → Knopf „Zum Spielplan“. Neuigkeiten-Karte aktualisiert.

* Filter-Blatt im Spielplan lag hinter dem abgedunkelten Hintergrund
  (Stapelkontext der klebenden Filterleiste) – das Blatt hängt jetzt direkt
  am Seitenkörper und liegt sauber oben.

### 10.6v Runde 11: Aufräumen, Ladebalken, Archiv-Filter, Push-Verlauf, Tastatur

* **Schema v18:** Die Spalten `einsaetze.bezahlt` und `einsaetze.abgerechnet`
  werden gelöscht (kein Status mehr), alte Push-Schlüssel der
  Monatsende-Erinnerung ebenfalls. Vorher ggf. die Tabelle exportieren.
* **Belege:** Beim Löschen eines selbst eingetragenen Spiels werden auch die
  hochgeladenen Belege aus dem Speicher entfernt.
* **Kalender:** Eine Korrektur des Betreibers ändert die Termin-Kennung nicht
  – im Kalender bleibt es derselbe Termin (Regressionstest dafür). Ein von
  esrw.de verschobenes Spiel ersetzt den alten Eintrag, weil der Feed immer
  vollständig ist.
* **Spielplan:** Das Suchfeld sitzt hinter der Lupe und klappt bei Bedarf auf;
  in der Wochenansicht nur noch Avatare statt voller Namen.
* **Ladebalken** oben statt springender Platzhalter bei kurzen Nachladungen.
* **Schnellzugriff** sortiert die zuletzt benutzten Ziele nach vorn (rot).
* **Archiv:** Filter merken („+ Filter merken“, antippen wendet an, langes
  Drücken löscht) und die letzten drei Suchbegriffe als Chips.
* **Kalender-Abo:** „Neu prüfen“ holt den Feed ohne Cache und vergleicht die
  Zahl der Termine mit der App.
* **Push-Verlauf:** Die letzten zehn Meldungen stehen unter Einstellungen
  („Zuletzt gemeldet“); der Service Worker legt sie in IndexedDB ab.
* **Tastatur am Desktop:** `/` Suche, `?` Anleitung, `1–5` Reiter, `←/→`
  Woche/Monat, `Esc` leert Felder bzw. schließt.

### 10.6w Admin-Modus zum Abschalten, Typografie

* **Admin-Modus:** Admins haben oben im Kopf einen Schild-Knopf (rot = an).
  Ausgeschaltet verhält sich die App wie für jeden anderen Schiedsrichter:
  kein Admin-Reiter, keine „Korrigieren (Admin)“-Karte auf der Spielseite,
  kein Admin-Eintrag unter „Mehr“, kein „Alle Spiele aller Kollegen“ im
  Archiv, keine Hinweise auf wartende Konten, kein Ankündigungs-Formular.
  Die Rechte in der Datenbank bleiben unverändert – es ist nur die
  Oberfläche. Der Schalter steht auch unter Einstellungen → Betreiber und
  gilt je Gerät.
* **Typografie:** Uhrzeiten, Beträge und Tabellen haben jetzt gleich breite
  Ziffern (springen beim Tippen nicht mehr), lange Vereins- und Hallennamen
  werden getrennt statt abgeschnitten, Großbuchstaben-Zeilen und Überschriften
  laufen ruhiger, Fließtext hat eine angenehme Zeilenlänge.
* **Kopfzeile** passt auch mit drei Knöpfen auf schmale Geräte (Titel kürzt
  sich, Knöpfe werden etwas kleiner).
* **Tipp auf den aktiven Reiter** unten scrollt nach oben.

### 10.6x Übersicht: Sprungleisten, Kachel-Zahlen, Schnellzugriff wählbar

* **Sprungleiste** auf langen Seiten: Die Spielseite bekommt oben Chips zu
  ihren Karten (Halle, Gespann, Checkliste, Fahrgemeinschaft, Weiteres …),
  die Einstellungen zu ihren Abschnitten (Konto, App, Startseite,
  Schnellzugriff, Bereiche, Betreiber, Gemeldet). Ein Tipp scrollt hin.
* **Zahlen auf den „Mehr“-Kacheln**: Archiv („6 Spiele“), Statistik („4 in
  2026/27“), Änderungen („2 Änderungen“ in 14 Tagen), Zusammen fahren
  („3 in 14 Tagen“) – man sieht sofort, wo etwas liegt.
* **Schnellzugriff wählbar**: Unter Einstellungen → Schnellzugriff legt man
  fest, welche Knöpfe unter der Kopfkarte stehen (auch Verfügbarkeit, Info,
  Hallenkarte); die Auswahl wandert mit dem Konto auf alle Geräte.
* **Suche merkt sich die letzten vier Begriffe** (Chips über der Liste,
  „leeren“ entfernt sie).

### 10.6y Startseite sortierbar, Gespann-Verlauf, ZIP-Export, dunkle Karte

* **Reihenfolge auf Start selbst festlegen**: Einstellungen → „Reihenfolge auf
  Start“ listet die Bausteine (Schnellzugriff, „Alles eingerichtet?“,
  Angepinnte Kollegen, Kacheln und Termine, Vertretungs-Radar, Hinweis zur
  Abrechnung, Deine Spiele, Kalender-Karte). Mit ↑ und ↓ schiebt man sie an
  die gewünschte Stelle, „Standard-Reihenfolge“ setzt zurück. Die Kopfkarte
  mit dem nächsten Spiel bleibt immer oben, die Profilzeile immer unten. Die
  Reihenfolge liegt im Konto und gilt damit auf allen Geräten.
* **Gespann-Notizen als Verlauf**: Auf der Spielseite stehen die Nachrichten
  jetzt als kleiner Chat – eigene rechts, fremde links mit Namen und
  Zeitstempel. Was seit dem letzten Öffnen dazugekommen ist, bekommt einen
  roten Rand, und die Zeile über den Extras zählt mit („3 Gespann-Notizen
  (2 neu)“). Gelesen wird beim Aufklappen vermerkt, gerätelokal.
* **Alles als ZIP exportieren**: Einstellungen → Daten → „Alles als ZIP (mit
  Belegen)“ packt `daten.json` (alle Tabellen deines Kontos),
  `abrechnung.csv` (alle Saisons mit km, Fahrtkosten, Verpflegung, Auslagen,
  Vergütung), `notizen.txt` und jeden hochgeladenen Beleg unter `belege/` in
  eine Datei. Das ZIP entsteht im Browser, es geht nichts an Dritte.
  „Nur JSON“ bleibt für den schnellen Blick.
* **Dunkle Hallenkarte**: Im Dunkelmodus werden die Kartenkacheln (Hallenkarte
  und „Zusammen fahren“) abgedunkelt, Popups und der Quellenhinweis bekommen
  die dunklen Farben. Im Hellmodus bleibt alles unverändert.
* **„Am Spieltag groß“** (Einstellungen → Startseite): Ist heute ein Spiel,
  füllt die Kopfkarte den Bildschirm – Uhrzeit, Paarung, Halle, Route und
  Gespann, sonst nichts. „Alles anzeigen ↓“ holt den Rest zurück, für diesen
  Spieltag gemerkt. Auf breiten Bildschirmen bleibt die normale Ansicht.
* **Stand-Pille aktualisiert**: Ein Tipp auf „Stand vor … Min.“ im Kopf lädt
  die Einteilungen neu.

### 10.6z Änderungen mit Filter und Gespannwechsel, Leiste unten wählbar

* **Gespannwechsel werden mitgeschrieben.** Tauscht esrw.de einen Kollegen
  aus, steht das jetzt im Protokoll – „Gespann: Alt, Anton (SR) → Neu, Nina
  (SR)“ –, ebenso wenn jemand dazukommt oder wegfällt. Zu sehen unter
  Änderungen und im Änderungsverlauf auf der Spielseite. **Push gibt es dafür
  bewusst nicht**: sonst meldet sich das Handy jedes Mal, wenn der Ansetzer
  ein Gespann nach und nach füllt. Im Kalender steht das Gespann trotzdem
  frisch, weil der Termin eine neue Fassung bekommt.
* **Filter auf der Änderungsseite**: Meine Spiele / Alle Kollegen, dazu eine
  Leiste mit Art und Anzahl (Alles, Neu, Geändert, Gespann, Abgesetzt,
  Betreiber). Was es gerade nicht gibt, steht auch nicht da.
* **Zeitraum und Sortierung**: 24 Stunden, 3, 7 oder 14 Tage; sortiert nach
  Neueste zuerst, Älteste zuerst oder nach Spieltag (das nächste Spiel oben,
  Vergangenes danach). Die Einstellung bleibt bis zum nächsten Besuch stehen.
* **Suchfeld** über Name, Halle, Verein, Liga und die geänderten Felder;
  „Teilen“ (bzw. „Kopieren“) gibt genau die gefilterte Liste als Text weiter.
* **Neu seit deinem letzten Besuch**: frische Einträge sind hinterlegt, oben
  steht, wie viele es sind, und die Kachel unter „Mehr“ zeigt „3 neu“ in Rot.
* **Leiste unten wählbar** (Einstellungen → Leiste unten): Der dritte Platz
  gehörte fest der Tauschbörse – die bei vielen aus ist. Jetzt steht dort, was
  man wählt: Änderungen, Archiv, Mitfahren, Info, Verfügbar, Statistik,
  Hallen oder Notizen. Start, Spielplan, Abrechnung und Mehr bleiben. Die
  Wahl wandert über das Konto auf alle Geräte.
* **Seitenköpfe mit Zeichen**: Änderungen, Archiv, Zusammen fahren,
  Hallenkarte und Einstellungen haben oben ein Symbol, den Titel und eine
  Zeile, was die Seite kann – man sieht auf einen Blick, wo man ist.

### 10.6aa Kopfzeile, Filter, Halle, Karte, Steuerjahre

* **Kopfzeile auf dem iPhone**: Der Titel stand zu dicht unter der
  Statusleiste und das rote „ESRW“ lief auf schmalen Geräten unter die
  Knöpfe. Jetzt steht oben mehr Luft (Sicherheitsabstand plus 14 Pixel), und
  auf dem Handy heißt der Titel schlicht „Einteilungen“ – die Marke trägt
  das Logo daneben.
* **Filter im Spielplan**: Die Ligen stehen nur noch im Filter (mit Anzahl je
  Liga und „Alle“ zum Zurücksetzen) – der Chip-Streifen über der Liste ist
  weg. Die Zahlen zeigen, was die übrigen Filter übrig lassen.
* **Filter schließen**: ✕ oben rechts, ein großer Knopf unten („Fertig · 12
  Spiele zeigen“, mit der Zahl der Treffer), Tipp auf den Griff, Tipp neben
  das Blatt, Wischen nach unten oder Esc.
* **Schnellzugriff unter der Kopfkarte**: Standardmäßig aus – die Leiste
  unten und „Mehr“ decken das ab. Wer ihn anlässt, sieht dort nur noch, was
  nicht ohnehin unten in der Leiste steht (Einstellungen → Startseite).
* **Halle auf der Spielseite**: Statt eines Links eine Zeile zum Antippen
  mit Ortszeichen, Hallenname, Zweitzeile („3 Hinweise von Kollegen, Route
  und alle Spiele dort“) und Pfeil. Dieselbe Zeile führt bei „Zusammen
  fahren“ zur Spielseite.
* **Hallenkarte**: Eigene Spiele **blau**, Hallen mit Spielen von Kollegen
  grau, Hallen ohne kommende Spiele hell, zu Hause orange – mit Legende
  unter der Karte. Ein einzelnes weit entferntes Auswärtsspiel (Berlin) zieht
  den Ausschnitt nicht mehr auf halb Europa. Im Popup gibt es jetzt auch
  „Route“.
* **Zusammen fahren**: Der Hinweis auf die Heimatadresse steht einmal oben
  statt in jeder Karte, darüber eine Zeile mit der Bilanz („3 Spiele in 14
  Tagen · 2 Einträge von Kollegen · 1 auf deinem Weg“). „Plätze anbieten“
  und „Mitfahrt suchen“ öffnen ein Feld in der Karte statt eines
  Systemdialogs; ein zweiter Tipp zieht den Eintrag zurück.
* **Steuerjahre**: Die sieben Kacheln sind Zeilen geworden – oben der Saldo,
  darunter Vergütung, Fahrtkosten, Strecke, Verpflegungsmehraufwand und
  Auslagen. Damit bricht keine Beschriftung mehr um und nichts überlappt.
* **Änderungen**: zusätzlich nach einem bestimmten Kollegen filterbar (wenn
  „Alle Kollegen“ gewählt ist).
* **Kleinigkeiten**: Ein zweiter Tipp auf den Platz, auf dem man schon steht,
  scrollt nach oben. Enter im Suchfeld des Spielplans schließt die Tastatur.
  Meldungen liegen jetzt über der Anleitung, und ein abgebrochener Abruf
  (Funkloch, Tab im Hintergrund) gilt nicht mehr als Fehler zum Melden.

### 10.6ab Gebührenabrechnung als fertiges PDF (Schema v19)

Das Blanko-Formular des EHV NRW („Schiedsrichter-Gebührenabrechnung“) füllt
die App jetzt selbst aus. **Abrechnung → Rechnung**:

1. **Meine Daten** – einmal ausfüllen: Name, Straße, PLZ und Ort, Verein,
   Steuernummer, Kleinunternehmer nach § 19 UStG ja/nein und der Kreis für
   die Rechnungsnummer („2026-“ + laufende Nummer). Das liegt im Konto und
   gilt damit auf allen Geräten.
2. **Spiele wählen** – bis zu drei Spiele; mehr Zeilen hat das Formular
   nicht. Auf ein Formular gehören Spiele desselben Vereins am selben Tag;
   die App warnt, wenn die Auswahl das mischt. Schneller geht es über
   „Auf die Rechnung“ in den Details eines Spiels.
3. **Rechnungsempfänger** – Verein, Straße, PLZ und Ort. Einmal eingetragen,
   teilt sich die Adresse mit allen freigeschalteten Kollegen (Tabelle
   `vereine_adressen`) – der Nächste muss sie nicht suchen.
4. **Beträge** – Pauschale, 20 %-Zuschuss (bei Spielbeginn ab 21:46 oder bis
   9:14 Uhr) und Umsatzsteuer rechnet die App aus den erfassten Vergütungen.
   Bei Kleinunternehmern wird statt der Steuer das Kästchen angekreuzt.
5. **„Rechnung als PDF“** – fertig ausgefüllt zum Ausdrucken, Unterschreiben
   und Abgeben. Die Nummer zählt danach hoch, und die Rechnung steht unter
   „Zuletzt geschrieben“ (Tabelle `rechnungen`); schon abgerechnete Spiele
   sind in der Auswahl mit ihrer Rechnungsnummer markiert.

Das PDF entsteht im Browser: `docs/abrechnung/blanko.pdf` ist das Formular
ohne Formularfelder, `docs/rechnung.js` hängt einen zweiten Inhaltsstrom mit
dem Text an. Nichts geht an Dritte, und es funktioniert auch offline.
Eine neue Blanko-Fassung baut `python abrechnung_vorlage.py <datei.pdf>` ein.

**Neu in der Datenbank (v19):** `vereine_adressen` (alle Freigeschalteten
lesen und pflegen) und `rechnungen` (nur für einen selbst). Dafür einmal
`supabase/schema.sql` im SQL-Editor laufen lassen.

**Außerdem in dieser Runde:** Bei den Liga-Filtern stehen Name und Anzahl in
getrennten Feldern („U15 │ 34“), damit man beides auseinanderhält.

### 10.6ac Nur noch mit Konto (Schema v20)

Ohne Anmeldung zeigt die App nur noch:

* den **Spielplan** mit allen Spielen, Filtern, Woche und Monat,
* die **Startseite** einer Person (Namen wählen, nächstes Spiel, eigene
  Spiele, Kalender abonnieren) und die Seiten, die direkt daraus aufgehen:
  **Spielseite** und **Hallenseite**,
* „Mehr“ als Einstieg (Anmelden, Einstellungen fürs Gerät, Anleitung,
  Diagnose).

**Archiv, Statistik, Änderungen, Zusammen fahren, Hallenkarte** und der
ganze Mitgliederbereich (Abrechnung, Notizen, Info, Tausch, Verfügbarkeit,
Admin) brauchen ein Konto. Wer sie ohne Anmeldung aufruft, landet auf einer
Seite, die sagt, worum es geht, und direkt zur Anmeldung führt – statt auf
einer leeren Seite. In den Menüs (Mehr, Schnellzugriff, Leiste unten)
tauchen gesperrte Ziele gar nicht erst auf; der dritte Platz in der Leiste
bleibt ohne Konto leer, der vierte heißt dann „Anmelden“.

**Was die Anzeige nicht kann.** Ein Riegel in der App ist bequem, aber kein
Schloss: Die Seite liegt auf GitHub Pages, und die Dateien, aus denen sie
sich bedient, kann jeder abrufen, der die Adresse kennt –
`daten.json` (alle Spiele, Namen, Hallen), `archiv.json` und
`protokoll.json`. Deshalb liegen sie verschlüsselt. Die Kalender lassen sich
nicht verschlüsseln, sie haben stattdessen eine Adresse, die niemand erraten
oder auflisten kann.

Wirklich geschützt ist alles, was in **Supabase** liegt – Abrechnung,
Notizen, Belege, Kontakte, Telefonliste, Gespann-Notizen, Mitfahrten,
Wohnorte, Ankündigungen, Vereinsadressen, Rechnungen. Dafür sorgen die
Zugriffsregeln (RLS) in `supabase/schema.sql`, nicht die App:

* **ohne Anmeldung** ist nur lesbar, was ohnehin auf esrw.de steht:
  Funktionsschalter, Korrekturen, selbst angelegte Spiele, Hallen und
  Vereine, offizielle Hallenhinweise;
* **angemeldet, aber noch nicht freigeschaltet**: nur die eigenen Sachen;
* **freigeschaltet**: dazu das, was die Gruppe teilt.

Neu in v20: Das **Spielearchiv** in der Datenbank war bisher für jedes
angemeldete Konto vollständig lesbar. Jetzt sieht es nur, wer
freigeschaltet ist – wer noch wartet, sieht darin ausschließlich die
eigenen Spiele. Dafür einmal `supabase/schema.sql` einspielen.

Wenn auch die Dateien nicht mehr offen liegen sollen, führt der Weg über
die Datenbank: `protokoll.json` und das Archiv wandern in Tabellen mit
denselben Regeln, die Kalenderdateien bekommen je Person einen Schlüssel in
der Adresse. Das ist ein eigener Umbau – sag Bescheid, wenn er kommen soll.

### 10.6ad Alles nur noch mit Konto – und die Daten im Tresor (Schema v21)

Bisher hat die App nur *angezeigt*, dass etwas Mitgliedern vorbehalten ist.
Die Dateien dahinter lagen offen auf GitHub Pages. Jetzt nicht mehr:

**1. Ohne Anmeldung passiert nichts.** Wer die Seite öffnet, sieht den
Anmeldeschirm – keine Startseite, keinen Spielplan, keine Leiste unten. Es
werden gar keine Daten geladen.

**2. Die Daten liegen verschlüsselt.** `daten.json`, `archiv.json`,
`protokoll.json`, die Saison-Dateien unter `docs/archiv/` sowie die
Gedächtnisdateien `state.json` und `historie.json` werden als `.bin`
geschrieben: AES-256-GCM, ein Schlüssel für alles. Wer die Adresse einer
Datei kennt, bekommt Kauderwelsch.

**3. Den Schlüssel gibt Supabase heraus** – aus der Tabelle `tresor`, und
die liest nur, wer freigeschaltet ist. Die App holt ihn nach der Anmeldung,
merkt ihn sich auf dem Gerät und entschlüsselt damit im Browser. Beim
Abmelden wird er wieder gelöscht.

**4. Die Kalenderdateien bekommen unratbare Namen.** Ein Kalender kann nicht
entschlüsseln, also heißt die Datei nicht nach dir, sondern
`3b9bd9a6….ics` – abgeleitet aus dem Schlüssel (HMAC), wie die
privaten Kalenderadressen bei Google. Die App rechnet denselben Namen aus
und zeigt ihn beim Abonnieren an.

Seit Fassung 363 liegen diese Dateien im **Speicher von Supabase** (Ablage
`kalender`), nicht mehr im Repository: dort standen alle Dateinamen öffentlich
in der Liste. Der stündliche Lauf legt die Ablage selbst an und braucht dafür
nur `SUPABASE_URL` und `SUPABASE_SERVICE_KEY`, die es schon gibt. Im Dashboard
unter Storage → Policies darf für `kalender` **keine Regel** stehen – sonst
ließen sich die Namen wieder auflisten. Klappt das Ablegen einmal nicht,
entsteht ein Issue „Kalender lassen sich nicht ablegen“.

Die alten Adressen laufen aus: bis zum 27.12.2026 zeigen sie noch Spiele (ohne
Namen), danach nur noch „Kalender umgezogen“, Ende März 2027 verschwinden sie.

#### Was du einmal tun musst

1. **Schlüssel erzeugen** (auf deinem Rechner, nicht in einem Chat):

       python tresor.py --neu

2. Den Wert als **GitHub-Secret** hinterlegen: Repository → Settings →
   Secrets and variables → Actions → New repository secret,
   Name `DATEN_SCHLUESSEL`.
3. Denselben Wert in **Supabase** eintragen (SQL-Editor), nachdem
   `supabase/schema.sql` gelaufen ist:

       insert into public.tresor (id, schluessel) values (1, 'DER_WERT')
         on conflict (id) do update set schluessel = excluded.schluessel, geaendert = now();

4. Den Workflow einmal von Hand starten. Danach stehen in `docs/` nur noch
   `.bin`-Dateien; die alten Klartextdateien löscht das Skript selbst.
5. **Allen Kollegen sagen, dass sie den Kalender neu abonnieren müssen** –
   die alte Adresse gibt es nicht mehr. Die neue steht wie immer auf der
   Startseite unter „Im Kalender abonnieren“.

Solange kein Schlüssel gesetzt ist, läuft alles wie bisher weiter (Klartext);
die App kommt mit beidem zurecht. Es ist dann nur nichts geschützt.

#### Was dabei offen bleibt

* **Die Vergangenheit.** Alles, was bis heute im Repository steht, bleibt in
  der Git-Historie lesbar – auch wenn die aktuellen Dateien verschlüsselt
  sind. Wer das schließen will, muss die Historie bereinigen
  (`git filter-repo --invert-paths --path docs/daten.json …` und
  `git push --force`) oder das Repository neu aufsetzen. Das ist ein
  Eingriff, der Forks und Zwischenspeicher nicht erreicht.
* **Alte Kalenderstände** bis Fassung 362 (mit Namen) stehen ebenso noch in
  der Git-Historie; `docs/feeds` gehört beim Bereinigen also dazu.
* **Die Kalenderdateien** sind Klartext – sie müssen es sein. Geschützt sind
  sie nur durch die unratbare Adresse. Wer sie weitergibt, gibt den
  Kalender weiter.
* **Der Schlüssel liegt auf jedem angemeldeten Gerät** (im Browserspeicher).
  Wer ein Gerät verliert und sichergehen will: Schlüssel wechseln (neuen
  erzeugen, in Secret und Tabelle eintragen, Workflow starten). Die App holt
  sich den neuen automatisch, sobald das Entschlüsseln scheitert.
* **`docs/supabase.json`** enthält weiterhin die öffentliche anon-Kennung –
  so ist sie gedacht. Sie darf nur, was die Regeln in `supabase/schema.sql`
  erlauben, und das ist ohne Anmeldung fast nichts.

### 10.6ae Rechnung: Fehler behoben, kommende Spiele, direkt vom Spiel

* **Der Fehler nach dem Erstellen ist weg.** Die fertige Rechnung wurde
  heruntergeladen, danach kam trotzdem „Rechnung fehlgeschlagen“ – und die
  Auswahl blieb hängen. Ursache: Ein Supabase-Aufruf ist kein echtes
  Versprechen, `.catch` gibt es darauf nicht. Das Notieren der Rechnung
  läuft jetzt über einen eigenen kleinen Umweg, und was nach dem Download
  noch schiefgeht, stellt die fertige Rechnung nicht mehr in Frage.
* **Kommende Spiele gehen auch.** Ist noch kein Betrag erfasst, nimmt die
  App die Gebührenordnung (samt 20 %-Zuschuss bei früher oder später
  Anspielzeit). In der Liste steht dann „nach Ordnung · kommt noch“.
* **Direkt vom Spiel aus**: Auf der Spielseite unter „Weiteres“ gibt es
  **„Rechnung schreiben (PDF fürs Formular)“**; auf den Spielkarten liegt
  dieselbe Aktion hinterm Wischen nach rechts. Das Spiel ist dann schon
  vorgemerkt, Datum, Spielort und Spielklasse stehen drin.
* **Vorher bearbeiten**: Datum, Spielort, Spielklasse, Pauschale und
  Zuschuss stehen als Felder da und lassen sich ändern, bevor das PDF
  entsteht. Gesamtbetrag und Umsatzsteuer rechnen beim Tippen mit. Alles
  andere – Name, Anschrift, Verein, Steuernummer, Kleinunternehmer,
  Rechnungsnummer – kommt aus dem Konto und gilt auf allen Geräten.
* **Doppelansetzung**: Ist ein Spiel gewählt, bietet die App die übrigen
  Spiele desselben Tages beim selben Verein mit einem Tipp dazu an.
* **Nach dem Erstellen** steht die Rechnung oben im Blatt mit
  „Nochmal laden“ – falls der Download auf dem iPhone untergegangen ist.

### 10.6af Rechnung als ein Formular, Adminseite aufgeräumt, Anmeldung mit drei Schritten

**Rechnung.** Das Blatt ist jetzt ein einziges Formular, das man frei
ausfüllen kann – die Spiele aus der Liste sind nur eine Abkürzung:

* Oben steht in einer Zeile, wer Rechnungssteller ist („Rechnungssteller:
  Mustermann, Filip“). Ein Tipp klappt die eigenen Daten auf, die im Konto
  liegen.
* „Spiel aus deiner Liste übernehmen“ ist zugeklappt, sobald etwas gewählt
  ist. Übernommen werden Verein, Datum, Spielort, Spielklasse, die Paarung
  und der Betrag.
* Darunter das Formular selbst: Empfänger, bis zu drei Paarungen (Heim – Gast
  als eigene Felder), Datum, Spielort, Spielklasse, Pauschale, Zuschuss und
  der Schalter für § 19. **Alles überschreibbar**, auch ganz ohne Spiel aus
  der Liste – für Turniere, Lehrgänge oder Nachträge.
* Was man tippt, bleibt stehen, auch wenn man danach noch ein Spiel
  dazunimmt. „Formular leeren“ setzt zurück.
* Der Knopf sagt, welche Nummer entsteht: „Rechnung 2026-005 als PDF“.
  Danach liegt sie oben mit „Nochmal laden“, und „Zuletzt geschrieben“ ist
  eine zugeklappte Liste.

**Adminseite.** Statt fünf Karten untereinander gibt es oben eine Leiste
(Freischaltung · Funktionen · Spiel anlegen · Hallen & Vereine ·
Telefonliste) und darunter genau einen Bereich. An „Freischaltung“ steht die
Zahl der wartenden Konten. Auf dem Handy wie am Rechner dieselbe Ansicht,
nur umbrechend.

**Anmeldeseite.** Ohne Konto sieht man den Anmeldeblock und darunter drei
Schritte: **1. Konto anlegen · 2. E-Mail bestätigen · 3. Freischaltung
abwarten.** Mehr steht dort nicht.

### 10.6ag Neuer Name, neue Adresse, Vereinsadressen, Rechnungsfeinschliff

* **Die App heißt „ESRW App“** – Titel, Startbildschirm-Name und
  Browser-Tab. Der rote Zusatz hinter „Einteilungen“ entfällt damit.
* **Adresse**: `www.esrw.app`. Wichtig: In Supabase unter
  **Authentication → URL Configuration** Site URL und Redirect URLs auf die
  neue Adresse setzen (siehe 10.3), sonst laufen Bestätigungs- und
  Passwortlinks ins Leere.
* **Vereinsadressen** (Admin → Vereinsadressen): eine Liste aller
  Heimvereine aus dem Spielplan, je Verein Name, Straße und Ort. Einmal
  eingetragen, nutzen sie alle Kollegen. Drei Wege: einzeln aufklappen und
  tippen, „Liste einfügen“ für viele auf einmal (`Verein; Straße; PLZ Ort`)
  oder **„Vorschläge aus dem EHV-Verzeichnis einlesen“** – 24 Anschriften
  aus `ehv-nrw.de/club/clublist/`, geschrieben nur dort, wo noch nichts
  steht. Bitte vor dem ersten Versand prüfen: manche Vereine geben die
  Anschrift eines Vorstandsmitglieds an.
* **Schiedsrichternummer** gehört jetzt zu den Rechnungsdaten (Konto →
  Rechnungsdaten oder im Rechnungsblatt). Sie steht auf der Rechnung in
  Klammern hinter dem Namen: „Mustermann, Filip (12345)“.
* **Rechnungsdaten im Konto**: Anschrift, Verein, Schiedsrichternummer,
  Steuernummer, § 19 und der Nummernkreis stehen unter Einstellungen →
  Konto, nicht nur im Rechnungsblatt.
* **Rechnungsblatt aufgeräumt**: Empfänger, Spiele und Angaben sind drei
  Gruppen zum Aufklappen; zugeklappt steht in der Kopfzeile, was drinsteht
  („Empfänger · Herner EV“).
* **Rechnung am Spiel**: In der Abrechnung steht unter einem Spiel, zu dem
  schon eine Rechnung gehört, „Rechnung 2026-007 laden“ – das PDF entsteht
  aus den gemerkten Feldern neu, es liegt nirgends als Datei herum
  (ein paar hundert Zeichen je Rechnung, Schema v22).
* **Zuschuss 20 %** füllt sich von allein, wenn das Spiel nach der Ordnung
  zu früh oder zu spät beginnt; darunter steht, ab wann das gilt.
* **Telefonliste** (Admin): zeigt jetzt auch die Nummern, die Kollegen
  selbst freigegeben haben, und je Zeile **Anrufen · WhatsApp · Kopieren**.
  Das Eingabefeld bricht auf dem Handy sauber um.
* **Leiste unten**: Die Beschriftungen stehen mittig unter den Zeichen.

### 10.6ah Telefonliste für alle, Rechnungsnummer aus den Spielen, Vereine

* **Reiter „Kollegen“**: Die Telefonliste steht jetzt allen
  freigeschalteten Mitgliedern offen – mit Suchfeld und je Zeile
  **Anrufen · WhatsApp · Kopieren**. Gezeigt wird beides zusammen: was der
  Betreiber gepflegt hat und was Kollegen selbst freigegeben haben; die
  selbst freigegebene Nummer geht vor. Die eigene Nummer gibt man gleich
  dort frei („Meine eigene Nummer“).
  **Ändern kann die Liste weiterhin nur der Betreiber** (Admin →
  Telefonliste, dort jetzt mit Suche, „Ändern“ und „Löschen“ je Zeile).
  Das erzwingt die Datenbank: `telefonliste` darf nur schreiben, wer Admin
  ist, und nur lesen, wer freigeschaltet ist. Abschaltbar unter
  Admin → Funktionen („Telefonliste“).
* **Rechnungsnummer kommt aus den Spielen**: Die laufende Nummer wird
  vorgeschlagen – Jahreszahl aus dem Spiel (ein Spiel im Dezember gehört in
  dessen Jahr), dahinter die nächste freie Zahl aus deinen bisherigen
  Rechnungen. Sie steht als **eigenes Feld im Rechnungsblatt** und lässt
  sich überschreiben; ist eine Nummer schon vergeben, steht es darunter.
  „Vorschlag wieder übernehmen“ setzt sie zurück.
* **Rechnungsblatt in vier Schritten**: Spiele → Empfänger → Angaben →
  Beträge. Jeder Schritt trägt eine Nummer, ein Haken zeigt, was
  vollständig ist; aufgeklappt ist immer der erste offene Schritt, steht
  alles, bleibt die Karte zu und man sieht die ganze Rechnung auf einen
  Blick. Über der Karte stehen „Deine Daten“ aus dem Konto, darunter –
  falls nötig – „Es fehlt noch: …“. Die geschriebenen Rechnungen stehen
  unten und lassen sich dort mit einem Tipp noch einmal als PDF laden.
* **Adresse auch für „1b“**: Ein Spiel von „Iserlohner EC 1b“ nimmt die
  Anschrift von „Iserlohner EC“ – sie steht nur einmal in der Liste.
* **Vereine im Adminbereich** (Admin → Vereine, vorher
  „Vereinsadressen“): Vereine lassen sich jetzt **anlegen, umbenennen und
  löschen**, nicht nur ergänzen. Je Verein: Name im Spielplan (daran wird
  die Adresse erkannt), Name auf der Rechnung, Straße, PLZ und Ort. Dazu
  ein Suchfeld und die Zahl, bei wie vielen Vereinen etwas fehlt. Vereine,
  die im Spielplan gar nicht vorkommen (Turniere, Lehrgänge), legst du
  unter „+ Verein anlegen“ selbst an.

### 10.6ai Einfache Ansicht, aufgeräumte Menüs (Schema v23)

* **Einfache Ansicht**: ein Schalter für alle, nicht nur für Admins –
  **Einstellungen → App → „Einfache Ansicht"** oder oben auf „Mehr" die
  beiden Knöpfe **Einfach / Alles**. Es wird nichts abgeschaltet und
  nichts gelöscht: Statistik, Verfügbarkeit, Anleitung und Diagnose
  rutschen unter **„Selten gebraucht"** (ein Tipp auf die Überschrift
  klappt sie aus), und die Einstellungsseite verliert ihre Sprungleiste.
  Der Schalter gilt fürs Gerät und wandert über das Konto auf die anderen.
  Davon unabhängig gibt es weiterhin den **Admin-Modus** (roter Schild
  oben): der macht die App so ruhig, wie ein Kollege ohne Adminrechte sie
  sieht. Und unter **Einstellungen → Bereiche** blendest du einzelne
  Funktionen ganz für dich aus.
* **Abrechnung mit vier Knöpfen** statt sieben: Kalender, Rechnung,
  Steuerjahre und **„Weitere …"** (Abrechnungsart, Werkzeuge, Spiel
  eintragen, wie gerechnet wird). In der einfachen Ansicht wandern die
  Steuerjahre mit unter „Weitere". Die Leiste bricht jetzt um, statt nach
  rechts zu verschwinden.
* **Reiter im Mitgliederbereich brechen um**: „Kollegen" und „Admin"
  standen auf dem Handy außerhalb des Bildes. Dasselbe im Adminbereich –
  alle sechs Bereiche auf einen Blick.
* **„Kollegen" steht jetzt auch unter „Mehr"** (Gemeinsam), nicht nur als
  Reiter im Mitgliederbereich.
* **Beim Reiterwechsel** springt die Seite wieder nach oben, statt mitten
  im neuen Inhalt zu landen.
* **Schema v23 – bitte einmal einspielen**: Die Änderungsregel für
  Hallen-Hinweise stammte aus v4 und deckte die ganze Zeile ab, also auch
  die Spalte `offiziell`, die erst v13 dazugebracht hat. Damit konnte
  jedes freigeschaltete Mitglied seinen eigenen Hinweis als „offiziell"
  markieren – und offizielle Hinweise sind ohne Anmeldung lesbar. Ein
  Trigger (`hallennotiz_schutz`, nach dem Muster von `profil_schutz`)
  hält die Spalte jetzt fest, solange kein Admin schreibt; den Text darf
  der Verfasser weiter ändern. `supabase/schema.sql` einmal im SQL-Editor
  ausführen.

### 10.6aj Einfache Ansicht als Standard, Kollegen in der Leiste, geprüfte Anschriften (Schema v24)

* **Die einfache Ansicht ist jetzt voreingestellt** – auch für alle, die
  die App schon haben. Umschalten geht mit einem Tipp auf das **Auge in
  der Kopfzeile** (leuchtet, solange die einfache Ansicht an ist);
  daneben weiterhin über „Mehr" oder Einstellungen → App. In der
  einfachen Ansicht:
  * „Mehr" legt Statistik, Verfügbarkeit, Anleitung und Diagnose unter
    **Selten gebraucht**,
  * der Mitgliederbereich zeigt nur **Abrechnung, Info, Kollegen**
    (und Admin) – Tausch, Verfügbarkeit und Notizen stehen weiter unter
    „Mehr" und sind direkt erreichbar,
  * die Abrechnung hat drei Knöpfe (Kalender, Rechnung, Weitere …),
  * der Spielplan zeigt Karten und Liste, nicht Woche und Monat,
  * die Einstellungen zeigen erst das Nötige, der Rest liegt hinter
    **„Mehr einstellen …"**.
* **„Kollegen" steht unten in der Leiste** (dritter Platz, vorher
  „Änderungen"). Die **Änderungen** stehen jetzt am **Spielplan** – der
  Knopf neben „Heute ↓" trägt die Zahl der neuen Einträge. Über
  Einstellungen → Leiste unten lässt sich der dritte Platz wie gehabt
  anders belegen.
* **Kollegen zeigt Nummer und Anschrift**, beides mit Zeichen statt
  ausgeschriebenen Wörtern: Hörer = anrufen, Sprechblase = WhatsApp,
  zwei Blätter = kopieren, Nadel = auf der Karte zeigen. Gesucht wird
  nach Name oder Ort.
* **Die eigene Anschrift** trägt jeder selbst unter „Meine Nummer und
  Anschrift" ein (freiwillig, jederzeit zurückziehbar); der Betreiber
  kann sie unter Admin → Telefonliste auch für andere pflegen.
* **Vereinsanschriften sind Vorschläge**: Jeder freigeschaltete Kollege
  kann im Rechnungsblatt eine Anschrift für alle hinterlegen. Sie trägt
  dann das Zeichen **Vorschlag** und den Namen dessen, der sie eingetragen
  hat. Unter **Admin → Vereine** steht bei jedem Verein **„Anschrift
  bestätigen"**; danach ist sie **geprüft** und lässt sich nur noch vom
  Betreiber ändern – das erzwingt die Datenbank, nicht die App. Der Haken
  „nur ungeprüfte Vorschläge" zeigt, was noch zu tun ist.
* **Schema v24 – bitte einmal einspielen**: neue Spalten
  `kontakte.anschrift`, `telefonliste.anschrift`,
  `vereine_adressen.verifiziert/von/geprueft_am`, dazu die neuen
  Schreibregeln und der Trigger `vereinsadresse_schutz`.

### 10.6ak Ein Profil für alles, Einladungen, ausgefallene Spiele (Schema v25 und v26)

**Bitte `supabase/schema.sql` einmal im SQL-Editor ausführen** – diese Runde
bringt zwei Abschnitte mit (v25 und v26).

* **Mein Profil – eine Stelle für alles.** Das Zeichen oben rechts führt
  dorthin (oder Einstellungen → Mein Profil). Dort stehen Name,
  Heimatadresse, Handynummer, die beiden Freigaben (Wohnort für
  Fahrgemeinschaften, Anschrift für die Kollegen), Kilometermodell und
  darunter die Rechnungsdaten. **Name und Anschrift auf der Rechnung kommen
  von hier** – im Rechnungsblatt steht nur noch, was die Rechnung
  zusätzlich braucht (Verein, Schiedsrichternummer, Steuernummer, § 19,
  Nummernkreis). Die getrennte Karte „Handynummer für Gespannkollegen" im
  Konto entfällt.
* **Kollegen, mit denen du pfeifst, stehen oben** – unter „Mit dir im
  Gespann", mit der Zahl der gemeinsamen Spiele; darunter „Alle anderen".
* **Freischaltung zeigt den Stand**: je Konto die Zeichen „wartet" und
  „ohne Namen", dazu drei Knöpfe – **Freischalten**, **E-Mail** und
  **Entfernen**.
  * *E-Mail* ändert den Eintrag im Verzeichnis (Anzeige, Einladungen).
    **Die Adresse zum Anmelden ändert das nicht** – die ändert der Kollege
    selbst unter Konto oder du im Supabase-Dashboard.
  * *Entfernen* löscht die Profilzeile mit allen Einstellungen. Der Zugang
    selbst bleibt, bis du ihn im Dashboard löschst (Authentication →
    Users); meldet sich der Kollege wieder an, steht er als neue
    Registrierung in der Liste.
* **Konto vorbereiten (Einladung)**: Adresse des Kollegen eintragen,
  optional Name, „sofort freischalten" und „gleich Admin". Registriert er
  sich mit dieser Adresse, ist er sofort dabei – mit dem hinterlegten
  Namen. **Ein Konto ganz ohne ihn anlegen geht nicht**: das Passwort
  gehört ihm, und der dafür nötige geheime Schlüssel gehört nicht in eine
  App, die im Browser läuft.
* **Name schon bei der Registrierung**: Im Formular „Konto anlegen" steht
  die Namensliste. Nach dem Bestätigungslink steht der Name im Profil,
  die App geht auf die **Startseite** und sagt dort, dass die
  Freischaltung noch fehlt. Ändern lässt sich der Name jederzeit im Profil.
  * Dafür gibt es die neue Tabelle `personen_liste` (v26): **nur Slug und
    Name**, lesbar auch ohne Anmeldung. Grund: Die Einteilungen liegen
    verschlüsselt, und den Schlüssel bekommt nur, wer freigeschaltet ist –
    ein frisches Konto könnte seinen Namen sonst nirgends finden, und du
    sähest in der Freischaltung nur „(ohne Namen)". Dieselben Namen stehen
    öffentlich auf esrw.de; Zeiten, Hallen und Einteilungen bleiben im
    Tresor. Die Liste hält sich selbst aktuell, sobald ein Admin die
    Freischaltung öffnet.
* **Ausgefallene Spiele**: Unter Abrechnung steht bei jedem Spiel
  **„Spiel ist ausgefallen"**. Die Meldung (mit kurzer Begründung) landet
  unter **Admin → Spiel anlegen** in „Gemeldete Ausfälle". Dort
  **Ausblenden** – das Spiel verschwindet für alle aus Spielplan,
  Abrechnung und Startseite. **Gelöscht wird nichts**: Die Zeile bekommt
  in `spiel_korrekturen` nur die Marke `geloescht`, und unter „X Spiele
  ausgeblendet" holst du sie mit einem Tipp zurück.

### 10.6al Adresse mit Vorschlagsliste

* **Im Profil** tippst du Straße, Hausnummer und Ort – nach einer halben
  Sekunde klappt darunter eine **Vorschlagsliste** auf, wie man sie aus
  Bestellformularen kennt. Ein Tipp auf den Vorschlag übernimmt die
  Adresse samt richtiger Schreibweise, **Postleitzahl und Ort**, und die
  Koordinaten für die Streckenberechnung kommen gleich mit. Gespeichert
  wird nur, was aus der Liste kam – frei getippt geht nicht mehr, und ohne
  Hausnummer auch nicht.
* **Wenn OpenStreetMap die Hausnummer nicht kennt** (das kommt vor, die
  Daten sind ehrenamtlich gepflegt), wird die Straße aus der Karte
  genommen und **deine eingetippte Hausnummer behalten**; darunter steht
  dann „PLZ und Ort aus der Karte, Hausnummer aus deiner Eingabe". Damit
  stimmen Schreibweise, PLZ und Ort in jedem Fall.
* **Dieselbe Liste bei den Vereinsanschriften** (Admin → Vereine, auch
  beim Anlegen): Ein Tipp füllt Straße **und** PLZ/Ort.
* Gefragt wird wie bisher Nominatim (OpenStreetMap) – derselbe Dienst, der
  vorher hinter „Adresse suchen" steckte. Abgeschickt wird erst nach einer
  halben Sekunde Ruhe und ab fünf Zeichen, damit nicht bei jedem
  Tastendruck eine Anfrage rausgeht.

### 10.6am Registrierung mit Namenspflicht, Trigger repariert (Schema v27)

**Wichtig: `supabase/schema.sql` noch einmal ausführen.** Der Trigger aus
v25, der beim Anlegen eines Kontos die Profilzeile schreibt, enthielt eine
in PostgreSQL unzulässige Schreibweise (`on conflict do update set spalte =
public.profile.spalte` – dort gilt der unqualifizierte Tabellenname). Beim
Registrieren wäre er gescheitert, und mit ihm die Registrierung
(„Database error saving new user"). v27 ersetzt ihn: erst anlegen, dann
aktualisieren.

* **Der Name ist bei der Registrierung Pflicht.** Im Formular „Konto
  anlegen" steht die Namensliste; ohne Auswahl wird das Konto nicht
  angelegt. So steht in der Freischaltung nie wieder „(ohne Namen)" –
  E-Mail-Adressen sind nicht immer eindeutig.
  * Der Name **fährt am Konto mit** (als Metadatum beim `signUp`) und wird
    vom Trigger ins Profil geschrieben. Er steht also auch dann in der
    Liste, wenn der Bestätigungslink auf einem anderen Gerät geöffnet
    wird. Ändern lässt er sich jederzeit im Profil.
  * Reihenfolge, wenn mehreres vorliegt: was schon im Profil steht, dann
    die Einladung des Betreibers, dann die eigene Wahl.
  * Ist die Namenstabelle (v26) noch nicht eingespielt, entfällt das Feld –
    sonst käme niemand mehr durch die Registrierung.
* **Alte Konten ohne Namen** kannst du in der Freischaltung selbst
  zuordnen: unter der Zeile steht „– Name zuordnen –".
* **Freischaltung zeigt jetzt, seit wann jemand wartet** („registriert vor
  3 Tagen"), älteste zuerst; Einladungen zeigen, seit wann sie offen sind.
* **Einladung auf eine Adresse, die es schon gibt**, wird abgelehnt – mit
  dem Hinweis, dass eine Einladung an bestehenden Konten nichts ändert
  (der Trigger greift nur beim Anlegen). Dann einfach oben freischalten.
* **Anmeldeformular**: Beschriftungen über den Feldern und ein Auge im
  Passwortfeld.

### 10.6an Strafenmatrix und Durchführungsbestimmungen

Neue Seite **Regeln** (unter „Mehr"), zwei Teile, beide **offline** – sie
liegen als kleine Dateien in der App und werden vom Service Worker
mitgespeichert.

* **Strafen**: die Strafentabelle des ESRW als Matrix. Links das Vergehen,
  rechts je eine Spalte für **2, 2+2, 5, SPD, 5+SPD und MS**; ein Punkt
  heisst „kommt in Frage". Die Kopfzeile bleibt beim Scrollen stehen.
  Darüber das Suchfeld (Vergehen oder Hinweis) und die Filterknöpfe:
  ein Tipp auf **MS** zeigt nur die Vergehen, die eine Matchstrafe
  hergeben. Hinweise aus der Tabelle stehen klein unter dem Vergehen
  („TW = einer vom Eis, beim Wechsel").
  **Fighting** passt nicht in die Spalten – es steht als eigene Karte
  darunter, nach Rollen sortiert (Initiator, Aggressor, Defender, Third
  Player in, ausserhalb des Spiels, Teampersonal) samt „Dazu" (Helm,
  Trikot, Sucker Punch). Ganz unten die Legende der Kürzel.
* **Bestimmungen**: die Punkte aus den Durchführungsbestimmungen des
  EHV NRW, die Schiedsrichter betreffen – Anwesenheit, Ausrüstung,
  Spielbericht, Geld, Zuständigkeiten –, jeder mit der Fundstelle.
  Darunter die Original-Dokumente beim Verband zum Antippen.

**Woher die Strafen kommen:** aus `Strafen.xlsx`, der Tabelle des ESRW.
Sie steht in `docs/strafen.json`. Ändert sich etwas, dort anpassen – oder
die neue Tabelle schicken, dann baue ich sie ein. Das Regelbuch selbst
liegt bewusst nicht in der App: es untersagt das Weiterverbreiten
ausdrücklich.

* **Kollegen**: Wer **demnächst** mit dir im Gespann steht, steht ganz
  oben, das nächste gemeinsame Spiel zuerst („am Sa. 03.10. zusammen"),
  darunter „Zuletzt zusammen" und dann alle anderen.
* **Kein Zoomen mehr am Handy**: Doppeltipp und Aufziehen mit zwei
  Fingern sind abgeschaltet (in der Seitenangabe und zusätzlich per
  Code, weil iOS die Angabe allein ignoriert). Die Schriftgröße
  verstellst du weiter unter Einstellungen → App → Schrift.

### 10.6ao Farben in der Strafenmatrix, Leiste unten frei belegbar

* **Die Punkte sind jetzt farbig** – von Grün nach Rot, je härter die
  Strafe: **2** grün, **2+2** türkis, **5** gelb, **SPD** violett,
  **5+SPD** orange, **MS** rot. Spaltenköpfe, Filterknöpfe, Legende und
  die Strafen beim Faustkampf tragen dieselben Farben. Ein Blick auf die
  Zeile genügt: steht rechts ein roter Punkt, kann es eine Matchstrafe
  geben.
* **Die Leiste unten belegt jeder selbst**: Einstellungen → Leiste unten,
  drei Auswahlfelder für den **zweiten, dritten und vierten Platz**
  (vorher nur der dritte). Zur Wahl stehen Spielplan, Abrechnung,
  Kollegen, Tausch, Änderungen, Regeln, Archiv, Mitfahren, Info,
  Verfügbar, Statistik, Hallen und Notizen. „Start" und „Mehr" bleiben,
  wo sie sind – sonst findet man nicht mehr zurück. **„Wieder wie
  voreingestellt"** stellt Spielplan / Kollegen / Abrechnung her.
  Die Auswahl wandert über das Konto auf die anderen Geräte.
* Der **Schnellzugriff** auf der Startseite lässt jetzt genau das weg,
  was unten in der Leiste steht – egal wie du sie belegt hast. Und
  **Regeln** ist dort neu wählbar.

### 10.6ap Sprache aufgeraeumt, Erinnerung an offene Rechnungen

* **Alle Texte der App durchgegangen**, von der Anmeldung bis zum
  Adminbereich: Die Gedankenstriche sind raus. Wo einer stand, steht
  jetzt ein Komma, ein Doppelpunkt, eine Klammer oder ein Punkt und ein
  neuer Satz. Rund 250 Stellen in Oberflaeche, App-Logik,
  Mitgliederbereich und den Datendateien.
  * Stehen geblieben ist der Strich zwischen Heim und Gast in einer
    Paarung. So schreibt es esrw.de, und die App zerlegt die Paarung
    daran wieder.
  * Platzhalter wie „– bitte wählen –" heissen jetzt schlicht
    „bitte wählen", leere Betragsfelder zeigen nichts statt eines
    Strichs.
* **Erinnerung an offene Rechnungen**: Im Rechnungsblatt steht oben,
  wenn vergangene Spiele noch keine Rechnung haben, dazu das am
  längsten offene Spiel und ein Knopf, der es übernimmt.

### 10.6aq Suche über alles, Spieltag-Modus, Bestimmungen zum Aufklappen

* **Die Lupe oben findet jetzt auch Strafen und Bestimmungen.** Sie
  durchsucht Kollegen, Hallen, Vereine, Spiele, Termine, die
  Strafentabelle und die Punkte aus den Durchführungsbestimmungen. Ein
  Tipp auf einen Strafen-Treffer springt in die Matrix und filtert sie
  gleich auf das Vergehen, ein Tipp auf einen Bestimmungs-Treffer öffnet
  den passenden Teil. Beides geht auch ohne Netz, die Dateien liegen in
  der App.
* **Spieltag-Modus mit Knopf in beide Richtungen.** Ist heute ein Spiel,
  steht unter der Kopfkarte **„Spieltag-Modus"**: die Karte füllt den
  Bildschirm, alles andere verschwindet, auch die Hinweiskarten über dem
  Bereich. Zurück geht es mit **„Normale Ansicht ↓"** direkt darunter.
  Der Zustand gilt für den Tag, und über Einstellungen → Startseite →
  „Am Spieltag groß" lässt sich einstellen, ob der Modus von selbst
  angeht.
* **Bestimmungen zum Aufklappen**: ein Bereich je Karte (Vor dem Spiel,
  Während des Spiels, Nach dem Spiel, Geld, Wer zuständig ist), mit der
  Zahl der Punkte in der Kopfzeile. Der erste Bereich ist offen, der Rest
  wartet auf einen Tipp. Die Fundstelle steht als kleines Kennzeichen
  unter jedem Punkt, die Dokumentenliste ist ebenfalls eingeklappt.

**Zu den Push-Wünschen:** Beides gibt es schon, hier steht, wo:

* **Gespann-Nachrichten mit Push**: Auf jeder Spielseite gibt es unter
  „Notiz ans Gespann" einen kleinen Verlauf. Wer etwas schreibt, löst
  beim nächsten Lauf Push an die anderen im Gespann aus
  (`push_senden.py`, Abschnitt „Gespann-Notizen").
* **Push bei Änderungen von esrw.de**: Läuft seit Schritt 11. Jeder
  bekommt, was ihn betrifft: neue Ansetzungen, Absetzungen und jede
  Änderung an Halle, Anstoß oder Treffpunkt, auch wenn sie vom Betreiber
  als Korrektur kommt. Verschickt wird beim nächsten Lauf.
* **Ankündigung an alle**: Admin → Info → „Neue Ankündigung", Empfänger
  „alle Mitglieder", eine Liga-Gruppe oder eine einzelne Person, dazu der
  Haken „zusätzlich als Push aufs Handy". Darunter steht jetzt deutlich,
  dass der Push beim nächsten Lauf rausgeht, also in bis zu 30 Minuten.
  Für etwas, das sofort ankommen muss, bleibt das Telefon die bessere
  Wahl.

### 10.6ar Spielzeiten je Liga, Strafrechner, Ziehen zum Aktualisieren (Schema v28)

* **Spielzeiten je Liga** stehen unter Regeln im mittleren Reiter:
  Spielzeit, Pause, Verlängerung und Penaltyschießen, gruppiert nach
  Herren, Frauen und Nachwuchs, dazu eine Karte „Für alle Spiele" mit
  Drittelpausen, Uhrende, Verlängerung und Penaltyschießen. Die Angaben
  stammen aus den Durchführungsbestimmungen des EHV NRW; wo sie im
  Anhang stehen, sagt die Fundstelle unter jedem Eintrag.

  Gepflegt wird die Liste im **Adminbereich → Spielzeiten**: Ligen
  anlegen, ändern, löschen. Der Knopf **„Startfassung aus der App
  übernehmen"** schreibt die neun Ligen aus `docs/spielzeiten.json` in
  die Datenbank, danach ist alles ohne Neuveröffentlichung änderbar.
  Was leer bleibt, taucht in der App nicht auf. Dafür ist
  **`supabase/schema.sql` bis v28 einzuspielen** – Tabelle
  `spielzeiten`, lesen darf jeder Angemeldete, schreiben nur der
  Betreiber. Ohne die Tabelle zeigt die App die Datei aus der App, also
  auch offline.

* **Strafrechner** über der Strafenmatrix, zugeklappt. Die Strafen einer
  Unterbrechung je Mannschaft antippen (2, 2+2, 5, 5+SPD, MS, SPD, 10),
  dazu die Zahl der schon laufenden Strafen. Heraus kommt die Stärke auf
  dem Eis („4 gegen 5"), was auf die Strafzeituhr kommt, und die Sätze
  dazu: was sich aufhebt und sofort ersetzt wird (Regel 19.4), wann die
  dritte Strafe erst später anläuft (Regel 26), wann aus Kleiner und
  Grosser Strafe eine Differenz von drei oder einer Minute wird (Regel
  19.3), und wer die fünf Minuten bei Matchstrafe absitzt. Gerechnet
  wird nach dem Regelbuch: erst so viele Grosse Strafen streichen wie
  möglich, dann die Kleinen; nie weniger als drei Feldspieler.

* **Ziehen zum Aktualisieren** auf Start, Spielplan, Archiv und
  Änderungen. Ganz oben nach unten ziehen, ein Band erscheint, ab etwa
  einem halben Zentimeter steht „Loslassen, dann wird geladen". Danach
  kommt derselbe Stand wie beim Tippen auf die Standzeile.

* **Eigene Zeichen** für Regeln (Buch), Info (i im Kreis) und Statistik
  (Balken). Vorher teilten sie sich Symbole mit Notizen, Änderungen und
  Kollegen, was in der frei belegbaren Leiste unten verwirrend war.

* **„Neu in der App"** zeigt wieder etwas: die Karte auf der Startseite
  listet, was seit der letzten Fassung dazugekommen ist, und
  verschwindet mit „Verstanden".

### 10.6as Kein Aufblitzen der Namensliste beim Start

Wer die App vom Home-Bildschirm startete, sah einen Wimpernschlag lang
die Liste aller Kollegen („Wer bist du?“), bevor das eigene Profil
stand. Grund: die Auswahl war der Bereich, der im HTML von Anfang an
sichtbar war, und die Einteilungen liegen verschlüsselt - bis der
Schlüssel da und die Datei entschlüsselt ist, vergeht ein Moment.

Jetzt entscheidet ein kurzes Skript direkt im HTML, noch bevor das Bild
zum ersten Mal steht:

* **Konto und Profil vorhanden** → sofort die eigene Seite, mit Namen und
  Zeichen aus dem Speicher; die Karten darunter sind so lange
  Platzhalter. Nur wenn die Adresse auch auf die eigene Seite zeigt –
  wer mit  startet, sieht keine falsche Zwischenstufe.
* **Konto, aber noch kein Profil** → die Namensliste wie bisher.
* **Kein Konto** → gar nichts, der Anmeldeschirm kommt ohnehin sofort.

### 10.6at Ladeanzeige, alle Kollegen bleiben in der Liste

* **Der Start sagt jetzt, woran es liegt.** Unter dem eigenen Namen läuft
  ein Balken mit fünf Stufen: Anmeldung prüfen, Schlüssel holen,
  Einteilungen laden, Entschlüsseln, fast fertig. Ohne Netz steht dort
  „Offline, gespeicherter Stand wird geladen", und dauert es länger als
  acht Sekunden, sagt die Zeile das auch. Vorher standen da nur zwei
  graue Kästen.

* **Das Startskript lief auf der echten Seite gar nicht.** Die Seite
  erlaubt über eine Sicherheitsregel (Content-Security-Policy) nur
  Skripte aus Dateien; ein Skript, das direkt in `index.html` steht,
  verwirft der Browser stillschweigend. Genau so war der Startbildschirm
  aus 10.6as gebaut. Er liegt jetzt in **`docs/start.js`**, und der
  Regressionstest prüft ab sofort, dass in `index.html` kein Skript mehr
  direkt drinsteht und jede Skriptdatei im Offline-Vorrat des Service
  Workers steht.

* **Kollegen bleiben in der Liste, auch ohne aktuelles Spiel.** esrw.de
  zeigt nur die nächsten Tage. Wer durch war, fiel bisher aus der
  Namensliste, aus dem Spielplan und aus der Telefonliste - und sein
  Kalender-Abo wurde beim nächsten Lauf gelöscht. `esrw_ical.py` trägt
  jetzt aus dem Archiv alle nach, die schon einmal gepfiffen haben
  (`ergaenze_ehemalige`). Über die Saison wächst die Liste so von selbst
  auf alle zusammen.

  In der Namensliste stehen sie unten unter **„Ohne aktuelles Spiel"**,
  mit dem Datum des letzten Einsatzes statt einer nackten Null. Ihre
  Seite zeigt „Zurzeit keine Einteilung, zuletzt im Einsatz am …", ihr
  Kalender bleibt bestehen und ist einfach leer, bis wieder etwas kommt.

### 10.6au Regelseite aufgeräumt, Zeile antippen, eigene Liga

Auf dem Handy stand einiges übereinander. Behoben:

* **Die Kopfzeile.** Der Block mit Titel und Stand behielt seine
  Textbreite und schob sich unter die runden Knöpfe, der Name lag quer
  über dem Admin-Schalter. Er darf jetzt mitschrumpfen (`min-width:0`),
  die Knöpfe sind auf schmalen Geräten etwas kleiner, und passt
  „Einteilungen ESRW" trotzdem nicht, steht dort die Kurzform **ESRW**
  statt eines abgeschnittenen Wortes. Gemessen wird erst, wenn die
  Schrift geladen ist, sonst rechnet der Browser mit der falschen Breite.

* **Die Strafarten-Chips** hingen mit „MS" halb im Rand. Sie sind jetzt
  etwas kompakter und passen in eine Zeile; unter 360 px brechen sie um.

* **Die Spaltenköpfe der Matrix.** „5+SPD" war auf das Pixel genau so
  breit wie seine Spalte und stand deshalb auf den Nachbarn. Die Spalten
  sind etwas breiter, haben Abstand zueinander, die Kürzel eine Spur
  kleiner.

* **Faustkampf- und Legendenkarte hatten gar keinen Innenabstand** -
  Text und Strafmaß klebten am Kartenrand. In der Legende machte
  ausserdem eine geerbte Regel aus dem farbigen Kürzel einen Balken über
  die ganze Breite; dasselbe galt für die Fundstellen unter den
  Bestimmungen. Beide sind wieder Marken.

Dazu drei Dinge, die die Seite brauchbarer machen:

* **Eine Zeile antippen erklärt die Punkte in Worten.** Am Handy gibt es
  keinen Mauszeiger, der den Titel eines Punktes zeigt - ein Tipp auf
  „Bandencheck" schreibt jetzt darunter „2 · Kleine Strafe", „5 · Grosse
  Strafe" und so weiter, farbig wie die Punkte. Noch einmal tippen
  schliesst es. Geht auch mit der Tastatur.

* **Die Spielzeiten öffnen sich bei deiner Liga.** Die Gruppe, in der
  die Liga deines nächsten Spiels steht, ist offen, und der Eintrag ist
  mit **„dein nächstes Spiel"** markiert. An der Bande nachschlagen heisst
  damit: Reiter auf, fertig.

* **Die Suche findet auch Spielzeiten.** „Landesliga" oder „U11" führen
  jetzt direkt in den Reiter, genau wie Strafen und Bestimmungen.

### 10.6av Profilbild, Strafrechner als eigene Seite (Schema v29)

**Vorher `supabase/schema.sql` bis v29 einspielen.** Der Abschnitt legt
die Spalten für Bild und Rufname an und erlaubt eine leere Telefonnummer -
wer nur ein Bild zeigen will, soll dafür keine Nummer hinterlegen müssen.

* **Der Strafrechner hat eine eigene Seite.** Auf der Regelseite stand er
  den 24 Vergehen im Weg. Er liegt jetzt unter **Mehr → Strafrechner**,
  lässt sich wie jedes andere Ziel auf einen der drei mittleren Plätze in
  der Leiste unten legen und steht im Schnellzugriff. Die Karten der
  Regelseite haben ausserdem endlich Abstand zueinander, vorher klebten
  sie aneinander.

* **Profilbild.** Unter **Mein Profil** ein Bild wählen: die App schneidet
  es quadratisch zu, rechnet es auf 128 Pixel herunter und speichert es
  als JPEG - aus vier Megabyte vom Handy werden ein paar Kilobyte. Das
  Bild erscheint in deiner Kopfzeile, auf deiner Seite, im Gespann auf den
  Spielkarten und bei den Kollegen. Es liegt zweimal: die eigene Fassung
  im Profil (nur für dich lesbar, bleibt auch erhalten, wenn du es gerade
  nicht zeigst) und die freigegebene Fassung in der Kontaktzeile.

* **Sichtbarkeit einzeln.** Statt eines Hakens für die Anschrift gibt es
  jetzt drei Schalter unter **„Was die Kollegen sehen"**: Profilbild,
  Handynummer, Anschrift. Darunter steht eine Vorschau der Zeile, so wie
  die Kollegen sie sehen - inklusive dem Fall, dass sie gar nichts sehen.
  Nur Freigeschaltete sehen überhaupt etwas.

* **Rufname**: wie dich die Kollegen ansprechen („Phil"). Steht in Klammern
  hinter dem Namen in der Kollegenliste; für Rechnungen bleibt der
  offizielle Name aus der Einteilung.

* **Woche teilen**: unter deinen Spielen ein Knopf, der die nächsten sieben
  Tage als kurzen Text ins Teilen-Fenster legt - Datum, Uhrzeit, Liga,
  Paarung, Halle, Treffpunkt. Ohne Teilen-Fenster wird kopiert.

* **Abends dunkel**: in den Einstellungen unter **Aussehen** jetzt vier
  Möglichkeiten - System, Hell, Dunkel und **Abends**. „Abends" schaltet
  von 19 bis 7 Uhr auf dunkel, egal was das Telefon eingestellt hat, und
  wechselt auch, während die App offen liegt.

### 10.6aw Rechnungsdaten bleiben stehen (Schema v30)

**Das war ein Fehler in der App, kein Zufall.** Verein, Schiedsrichter-
nummer, Steuernummer und Nummernkreis lagen in der Spalte
`profile.einstellungen` - demselben Feld, in das die App ihre Anzeige-
Einstellungen schreibt. Die App schickte dabei immer das ganze Feld neu
(`einstellungenSammeln()` kennt nur Schrift, Farbe, Leiste und so weiter)
und hat den Abschnitt `rechnung` dabei jedes Mal mit weggeschrieben. Ein
Tipp auf Schriftgröße, Farbe, einfache Ansicht oder die Leiste unten hat
also die Rechnungsdaten gelöscht - und nach einem Update tippt man dort
eben herum.

Behoben an drei Stellen:

* **Eigene Spalte** `profile.rechnung` (Schema **v30**). Nur die
  Rechnungsmaske schreibt dorthin, die Anzeige-Einstellungen können nicht
  mehr drankommen. Der Abschnitt übernimmt einmalig, was noch im alten
  Feld steht.
* **Einstellungen werden ergänzt, nicht ersetzt.** `einstellungenSpeichern`
  mischt jetzt in den vorhandenen Stand, statt ihn zu überschreiben - das
  schützt auch alles, was später einmal dazukommt.
* **Sicherung auf dem Gerät.** Jedes Speichern legt die Rechnungsdaten
  zusätzlich lokal ab. Fehlt die Spalte beim nächsten Laden, trägt die App
  sie von dort oder aus dem alten Feld automatisch nach.

Dazu neu:

* **Sicherung als Datei**, unter Einstellungen → „Mehr einstellen" →
  **Sicherung**. „Laden" schreibt Einstellungen, Rechnungsdaten und die
  Profilangaben in eine kleine JSON-Datei, „Datei wählen" spielt sie
  zurück. Gedacht für den Wechsel aufs neue Handy und als Netz, falls
  doch einmal etwas verschwindet.
* **Warnung vor dem PDF**: fehlt die Schiedsrichter- oder die Steuer-
  nummer, fragt die App nach, statt eine Rechnung zu bauen, die der
  Verein zurückschickt.

### 10.6ax Acht Kleinigkeiten: Kollegenseite, Halle, Leiste, Teilen, Verkehr

* **„Du und …" auf der Kollegenseite.** Die Zeile benutzte das Raster der
  Spielliste (schmale Datumsspalte, breiter Rest) - der Titel landete in
  der schmalen Spalte und brach mitten im Vereinsnamen um. Jetzt eine
  eigene Zeile: Datum und Uhrzeit klein darüber, Paarung fett, Halle
  darunter, Pfeil rechts. Die leere Knopfleiste, die eine Lücke gerissen
  hat, erscheint erst, wenn wirklich Knöpfe kommen; Anrufen und WhatsApp
  haben Zeichen.

* **Verkehr.** Eine echte Live-Auskunft gibt es nur gegen Geld, der
  Routendienst (OSRM) rechnet ohne Stau. Statt so zu tun, als wüssten wir
  es besser, gibt es unter **Einstellungen → Unterwegs** einen **Puffer
  für Verkehr** (0, 10, 20 oder 30 Prozent). Der Aufschlag geht in die
  Abfahrtszeit auf der Startkarte, auf der Spielseite, in der Hallenkarte
  und in die Kalenderdatei ein; statt „ohne Verkehr" steht dann „inkl.
  20 % Puffer".

* **Gespann-Chat und Zusammen fahren einzeln abschaltbar.** Beides hing am
  Schalter „Gespann". Unter **Admin → Funktionen** stehen jetzt drei:
  *Gespann* (Handynummern der Kollegen im Spiel), *Gespann-Chat* und
  *Zusammen fahren*. Solange du die neuen nicht ausdrücklich setzt, gilt
  weiter, was für „Gespann" eingestellt ist - nach dem Update ändert sich
  also nichts von allein.

* **Halle nur noch einmal verlinkt.** Auf der Spielseite stand der
  Hallenname als Link und direkt darunter noch einmal als Reihe mit
  Pfeil - zweimal derselbe Weg. Oben bleibt jetzt die Anschrift mit einem
  Zeichen zum Kopieren, darunter die eine Reihe zur Hallenseite.

* **Leiste unten.** Lange Ziele wie „Strafrechner" reichten bis an den
  Nachbarn. Die Beschriftung sitzt jetzt in einem eigenen Feld, bleibt
  mittig und wird notfalls gekürzt statt überzulaufen.

* **Teilen ist überall dasselbe Zeichen** (die drei verbundenen Punkte):
  auf der Spielkarte, im Spielkopf, im Archiv, bei der Saison und bei
  „Woche teilen". Kopieren ebenso - vorher stand dort das Wort
  „kopieren" mitten in der Adresse.

* **Zusammen fahren** hatte gar keinen Innenabstand, Text und Knöpfe
  klebten am Kartenrand. Jetzt Rand, eine Trennlinie über dem eigenen
  Eintrag, „Ich:" in eigener Zeile. Die Karte oben schob die Seite beim
  Aufbauen kurz auf die doppelte Breite; sie ist jetzt fest auf die
  Fensterbreite begrenzt.

* **Einstellungen sortiert.** Aus der einen Karte „App" sind zwei
  geworden: **Aussehen** (einfache Ansicht, Schrift, Farbe, Hell/Dunkel,
  kompakt) und **Unterwegs** (Karten-App, Puffer für Verkehr,
  Saisonziel). Die Sprungleiste oben nennt beide und die Sicherung.

### 10.6ay Gespann vom Betreiber (Schema v31)

**Vorher `supabase/schema.sql` bis v31 einspielen.**

Steht auf esrw.de das falsche Gespann, kannst du es selbst ändern:
Spielseite öffnen, unten im Betreiber-Formular steht jetzt **Gespann**.
Je Zeile ein Kollege und seine Rolle (SR, HSR, LSR), dazu
„+ Schiedsrichter" und ein Kreuz zum Entfernen. **Gespann speichern** -
fertig.

**Die Änderung überlebt jeden neuen Lauf.** Sie liegt in
`spiel_korrekturen.besetzung` und wird in `esrw_ical.py` angewendet,
bevor irgendetwas gerechnet wird - also in den Kalendern, im Push, im
Archiv und in der Statistik. Wer rausfällt, verliert das Spiel; wer
dazukommt, bekommt es, in der App sofort und im Kalender beim nächsten
Lauf. Den Push darüber verschickt der normale Abgleich („neu
eingeteilt" / „abgesetzt").

Zurück zu esrw.de geht nur ausdrücklich: auf der Spielseite der Knopf
**„Wieder von esrw.de"** (oder im Adminbereich „Gespann freigeben").
Erst dann zählt wieder, was dort steht.

* **Neu: Adminbereich → Korrekturen.** Eine Liste aller Spiele, die von
  esrw.de abweichen - Halle, Anstoß, Treffpunkt, Hinweis, Absage,
  Gespann - mit Sprung zum Spiel, „Gespann freigeben" und „Ganz
  verwerfen". Auf der Spielseite sieht man immer nur eines; hier steht,
  was insgesamt offen ist.

* **„Du und …" auf der Kollegenseite** hatte wie die Fahrtkarten gar
  keinen Innenabstand, Überschrift und Zeilen klebten am Kartenrand.
  Jetzt hat sie Rand wie jede andere Karte.

* **Die Freischaltungsliste** war kaum lesbar: Marken, Name und E-Mail
  liefen in einer Zeile ineinander, das Datum klebte an der Adresse, die
  Knöpfe sassen dazwischen. Jetzt steht der Name oben mit der Marke
  rechts, darunter E-Mail und „registriert vor …", und die Knöpfe haben
  eine eigene Zeile.

### 10.6az Name gehört zum Konto, Gespann auch rückwirkend (Schema v32)

**Vorher `supabase/schema.sql` bis v32 einspielen.** Der Abschnitt löst
doppelte Namen auf (der älteste Eintrag behält ihn, die anderen stehen
beim Betreiber als „ohne Namen") und legt danach einen eindeutigen Index
an.

* **Der Name gehört zum Konto.** Bisher konnte jeder in seinem Profil
  einen beliebigen Namen aus der Liste wählen und ihn jederzeit wechseln,
  auch einen, der schon jemandem gehörte - damit stimmten Abrechnung und
  Statistik nicht mehr. Jetzt: einmal bei der Registrierung wählen,
  danach ändert ihn nur der Betreiber unter **Admin → Freischaltung**.
  Das hält die Datenbank fest (`profil_schutz`), nicht nur die App; ein
  Name kann außerdem nur einem Konto gehören. Mit Konto verschwinden
  auch „Als mein Profil" und „Wechseln" - es gibt nichts mehr zu
  wechseln.

* **Gespann-Korrektur gilt jetzt auch rückwirkend.** Wer ein Spiel
  umbesetzt, hat es bisher nur im Spielplan losbekommen: in **Archiv,
  Statistik und Abrechnung** stand es weiter, auch bei dem, der gar nicht
  mehr eingeteilt war. Grund: die drei kommen aus `historie.json`, und
  esrw.de zeigt alte Spiele nicht mehr - sie werden also nie wieder
  frisch gelesen. `historie_umbesetzen()` zieht die Korrektur jetzt durch
  das Archiv, auch durch die eingefrorenen Saisons. Bis zum nächsten Lauf
  blendet die App die betroffenen Spiele selbst aus.

* **Mehr Schalter im Adminmenü**: Regeln, Strafrechner, Archiv,
  Profilbilder und **Obmann per E-Mail** lassen sich jetzt ebenfalls
  unter Admin → Funktionen abschalten. Aus bleibt aus: die Ziele
  verschwinden aus der Leiste, aus „Mehr", aus dem Schnellzugriff, und
  der direkte Weg über die Adresse führt zurück.

* **Für die Steuer** gab es den Export schon, nur gut versteckt:
  Abrechnung → Werkzeuge → **„Für die Steuer"** führt zum Jahresblatt je
  Steuerjahr, dort stehen „Drucken / PDF" und **CSV** mit allen Spalten
  (km, Fahrtkosten, Vergütung, Auslagen, Verpflegung, Belege).

* **Anfahrt auf der Spielseite**: aus der Karte „Halle" ist **„Anfahrt"**
  geworden. Ganz oben steht jetzt groß, wann du losfahren musst, darunter
  Fahrzeit, Kilometer, Puffer und Treffpunkt; erst dann Anschrift und der
  Weg zur Hallenseite.

### 10.6ba Durchgang durch alle Bereiche: Tippflächen, Ränder, Krankmeldung

Einmal alle Ansichten bei 375 Pixel durchgemessen statt nur angeschaut.
Gefunden und behoben:

* **Tippflächen.** Rund zwanzig Knöpfe und Links waren 19 bis 30 Pixel
  hoch - am Handy kaum zu treffen. Was man oft antippt, ist jetzt
  mindestens 40 Pixel hoch: Hallenzeilen, Aktionen auf der Spielkarte,
  Schalter, Reiter, die Stufenknöpfe, der Schnellzugriff. Links mitten im
  Text (Hallenname in einem Satz, „Startseite anpassen", „Saisonziel
  setzen") lassen sich nicht höher machen, ohne die Zeile zu sprengen -
  sie haben jetzt eine unsichtbare Tippfläche von 41 Pixeln.

* **Karten ohne Innenabstand.** Archivliste, „Alles eingerichtet?" und
  „Vergangene Spiele" hatten keinen - der Inhalt klebte am Kartenrand,
  wie zuvor schon bei „Zusammen fahren" und „Du und …".

* **Kopfzeile der Unterseiten.** Der Titel („Archiv", „Regeln" …) stand
  zwei Pixel neben dem Seitenrand und damit auf keiner Linie mit den
  Karten darunter. Jetzt bündig.

* **Abstände.** Karten haben überall zwölf Pixel Abstand, vorher waren es
  je nach Bereich acht bis zwanzig.

* **Alles abschaltbar, jetzt wirklich.** Mit allen Schaltern auf „aus"
  durchgetestet: jede Adresse führt zurück, kein Ziel bleibt in der
  Leiste, in „Mehr" oder im Schnellzugriff stehen. Dazu ist auch
  **Änderungen** abschaltbar, und der Bereich „Mehr" sagt es, wenn nichts
  übrig ist, statt leer dazustehen.

* **Krank oder verhindert** (Tauschbörse, unten): Zeitraum wählen -
  3, 7, 14 Tage oder alles - und alle Spiele darin auf einmal in die
  Tauschbörse stellen, mit einem Grund dazu. Vorher ging das nur Spiel
  für Spiel. Die Absprache mit dem Obmann ersetzt es nicht, das sagt der
  Hinweis auch.

### 10.6bb Datenbank geprüft, alte Konten nachgezogen (Schema v33)

**Der Abgleich mit der laufenden Datenbank:** alle 30 Tabellen sind da,
und jede Spalte stimmt mit `schema.sql` überein, bis hinunter zu
`spiel_korrekturen.besetzung` (v31) und `profile.rechnung` (v30). Was der
Auszug aus dem Dashboard **nicht** zeigt, sind Funktionen, Trigger,
Regeln und Indizes - deshalb findet man `profil_schutz` dort auch nicht.
Am Ende von `schema.sql` stehen jetzt vier Abfragen, mit denen sich das
prüfen lässt: Trigger am Profil, die beiden Funktionen, der eindeutige
Index und die Liste der Konten ohne Namen.

Wenn eine davon leer bleibt, ist v32 noch nicht gelaufen: `schema.sql`
einmal von oben bis unten im SQL-Editor ausführen. Die Datei ist so
gebaut, dass das jederzeit geht.

**Alte Konten auf den Stand neuer bringen (v33).** Wer sich früh
registriert hat, musste seinen Namen noch nicht angeben und stand danach
als „ohne Namen" in der Liste. Die Datenbank kennt ihn aber: er steckt in
allem, was seitdem angelegt wurde - Gesuchen, Sperrtagen, Mitfahrten,
Gespann-Nachrichten, Hallen-Hinweisen, dem Kontakteintrag, dem Wohnort,
den Termin-Antworten. v33 trägt ihn von dort nach, aber nur, wenn überall
derselbe Name steht und ihn nicht schon ein anderes Konto hat. Dazu
kommen E-Mail und Schreibweise. Wer übrig bleibt, wird wie bisher von
Hand zugeordnet - Abfrage (d) zeigt, wer das ist.

**Ein Name kann nur einmal vergeben werden, und das sieht man jetzt
vorher:**

* In der öffentlichen Namensliste steht neu ein Häkchen `vergeben`. Es
  sagt nur, dass ein Name zu einem Konto gehört, sonst nichts. Gepflegt
  wird es nebenbei, sobald der Betreiber die App offen hat.
* Die **Registrierung** bietet vergebene Namen gar nicht mehr an, statt
  sie stillschweigend zu verwerfen.
* Die Zuordnung im **Adminbereich** zeigt ebenfalls nur freie Namen und
  darunter, wie viele schon vergeben sind.
* Versucht es doch jemand, sagt die App „Diesen Namen hat schon ein
  anderes Konto" statt einer Fehlermeldung aus der Datenbank.

### 10.6bc Obmann-Konten ohne Namen (Schema v34)

Seit v32 gehört zu jedem Konto ein Name aus der Einteilung. Für die
Obmänner stimmt das nicht: sie pfeifen nicht selbst und stehen in keiner
Einteilung. Sie bekommen deshalb ein eigenes Kennzeichen.

* **Bei der Registrierung** steht in der Namensliste ganz unten
  **„Obmann (pfeife nicht selbst)"**. Wer das wählt, kommt ohne Namen
  durch; in der Freischaltungsliste steht dann „wartet, Obmann" statt
  „wartet, ohne Namen", und die Zuordnung eines Namens wird gar nicht
  erst angeboten.

* **Im Adminbereich** hat jede Zeile den Knopf **„Obmann"** bzw. „kein
  Obmann". Gesetzt wird das Kennzeichen nur vom Betreiber - die
  Datenbank hält das fest (`profil_schutz`), sonst könnte sich jeder der
  Namenspflicht entziehen.

* **Im Profil** fragt die App keinen Namen mehr ab, sondern erklärt, warum
  keiner nötig ist. Der Abschnitt „Was die Kollegen sehen" entfällt: ohne
  Namen steht man in keiner Kollegenliste, und die Tabelle dahinter
  verlangt einen.

* **Auf der Startseite** kommt statt „Wer bist du?" der Hinweis, dass das
  Konto einem Obmann gehört; die App springt in den Spielplan. Spielplan,
  Kollegen, Info und der Betreiberbereich stehen wie gewohnt offen.

* **Push**: Ankündigungen an alle erreichen Obmann-Konten wie jeden
  anderen. Die persönlichen Nachrichten (neue Einteilung, Abfahrt,
  Spieltag) entfallen, weil es keine eigenen Spiele gibt -
  `push_senden.py` überspringt Konten ohne Namen an dieser Stelle schon
  immer.

### 10.6bd Push-Gesundheit, alte Korrekturen, Zugriffsregeln (Schema v35, v36)

* **Alte Korrekturen stehen nicht mehr im Weg.** In Admin → Korrekturen
  liegen Änderungen an Spielen, die länger als 30 Tage her sind, hinter
  „Älter als 30 Tage". **Gelöscht wird nichts** - sie bleiben in Kraft und
  im Archiv, sie sind nur zugeklappt.

* **Admin → Push** (Schema **v35**). `push_senden.py` legt nach jedem Lauf
  eine Zeile ab: wie viele Geräte angemeldet waren, wie viele Nachrichten
  rausgingen, wie viele Abos tot waren (App gelöscht, Mitteilungen
  abgestellt) und wie oft es schiefging. Keine Namen, keine Adressen, nur
  Zahlen, und nur der Betreiber darf sie lesen. Die Tabelle räumt sich
  selbst auf: älter als 30 Tage fliegt beim nächsten Lauf raus. In der App
  steht daraus: letzter Lauf, Geräte, Nachrichten und Fehlversuche der
  letzten 30 Tage, dazu die einzelnen Läufe zum Aufklappen. Bleiben die
  Fehlversuche hoch, stimmt etwas mit den VAPID-Schlüsseln nicht.

* **Zugriffsregeln durchgesehen** (Schema **v36**). Alle 30 Tabellen
  gegeneinander gelesen. Vier Stellen waren offen, eine war zu eng:

  1. **Der Namensschutz liess sich umgehen.** Wer seine eigene Profilzeile
     löschte und neu anlegte, fing wieder bei „ohne Namen" an und durfte
     sich einen anderen nehmen - auch den einer Person, die noch kein Konto
     hat. Über die Archiv-Regel hätte er dann deren Spiele mitgelesen. Die
     Regel „eigenes Profil loeschen" ist weg; das Konto räumt weiterhin
     `konto_loeschen()` ab, fremde Zeilen der Betreiber.
  2. **Offizielle Hallen-Hinweise blieben für ihren Verfasser änderbar.**
     Der Trigger hielt nur das Häkchen „offiziell" fest, nicht den Text -
     wer einmal übernommen wurde, konnte hinterher schreiben, was er
     wollte, und das stand ohne Anmeldung auf der Hallenseite. Jetzt sind
     Text und Halle nach der Übernahme fest, und ändern darf nur, wer
     freigeschaltet ist.
  3. **Zu eng:** offizielle Hinweise sah nur die Rolle „anon" - ein
     angemeldetes, noch nicht freigeschaltetes Konto sah damit weniger als
     ein Besucher ohne Konto.
  4. **Profilbilder** mussten keine eingebetteten Bilder sein. Man hätte
     eine fremde Adresse eintragen können, die dann bei jedem Kollegen
     nachgeladen wird und dabei dessen IP-Adresse verrät. Jetzt prüft die
     Datenbank auf `data:image/…` und begrenzt die Länge.
  5. **Test-Push** prüfte nur, dass die Zeile einem selbst gehört, nicht
     das Gerät.

  Nicht geändert, aber notiert: `spiel_korrekturen` und `spiele_manuell`
  sind für alle lesbar, auch ohne Konto - dort steht mit der Besetzung
  also, wer wann wo pfeift. Das folgt derselben Regel wie die Kalender,
  ist aber eine Ausnahme von der Tresor-Idee. Und in Supabase muss unter
  Authentication die **E-Mail-Bestätigung eingeschaltet** sein, sonst
  könnte sich jemand mit einer fremden Adresse anmelden und eine
  Einladung einlösen.

### 10.6be Nichts geht verloren, und eine eigene Sicherung (Schema v37)

* **Speichern lässt nichts mehr fallen.** Drei Wege, auf denen eine
  Eingabe verschwinden konnte, sind zu: Schlug das Speichern eines
  Einsatzes aus einem anderen Grund als dem Netz fehl (abgelaufene
  Anmeldung, Störung beim Anbieter), gab es nur eine Meldung - nach dem
  Neuladen war die Änderung weg. Beim Nachreichen flog ein Eintrag bei
  genau solchen Fehlern stillschweigend aus der Warteschlange. Und das
  Zwischenlagern auf dem Gerät konnte scheitern (Speicher voll), während
  die App „offline gespeichert" meldete. Jetzt landet **jeder** Fehler in
  der Warteschlange, ein Eintrag bleibt liegen und zählt seine Versuche,
  und ein voller Gerätespeicher sagt es dir.

* **Sichtbar statt flüchtig.** Oben in der Abrechnung steht, wie viele
  Änderungen noch warten, warum es hängt und ein Knopf „Jetzt versuchen".
  Private Notizen liegen als Entwurf auf dem Gerät, bis der Server
  bestätigt hat - wer mitten im Tippen die App schliesst, findet den Text
  wieder.

* **Eigene Sicherung** (`sicherung.py`, Schema **v37**). Der Free Plan von
  Supabase sichert **nichts**; ein Versehen im SQL-Editor oder ein Ausfall
  dort wäre endgültig. Der Workflow zieht deshalb einmal am Tag alle
  Tabellen (die Namen liest er aus `schema.sql`, damit keine neue durchs
  Raster fällt), verschlüsselt sie mit `SICHERUNG_SCHLUESSEL` und legt sie in
  `sicherungen/` ab. Täglich für 35 Tage, danach nur noch die
  Monatsersten für zwei Jahre. Lesbar machen:
  `python sicherung.py --zeigen sicherungen/2026-09-29.json.bin` - der
  Klartext landet daneben und gehört danach gelöscht (`.gitignore` hält
  ihn ohnehin aus dem Repository). **Dateien im Storage (die Belege) sind
  nicht dabei**, die liegen nur bei Supabase.

* **Reicht der Free Plan?** Ja, mit Abstand. Eine ganze Saison sind rund
  320 KB, das Limit der Datenbank liegt bei 500 MB; die wachsenden
  Tabellen (`push_gesendet`, `push_lauf`) räumen sich selbst auf. Das
  Projekt schläft auch nicht ein, weil der Workflow stündlich schreibt.
  Aufpassen muss man nur beim Bucket `belege`: 1 GB, Fotos werden vor dem
  Hochladen auf etwa 300 KB gerechnet, **PDF gehen ungerechnet durch**
  (bis 10 MB je Datei).

* **Admin → Speicher.** Zeigt beides an einer Stelle: wann die letzte
  Sicherung war und wie gross sie ist, wie viele Belege hängen, wie viele
  Zeilen in welcher Tabelle stehen, und was das von den Free-Plan-Grenzen
  aufbraucht. Ist die letzte Sicherung älter als zwei Tage, steht es rot
  da.

### Eigener Schlüssel für die Sicherung (seit 1.71)

Den `DATEN_SCHLUESSEL` bekommt jedes freigeschaltete Mitglied auf sein Gerät,
sonst könnte die App die Einteilungen nicht lesen. Die Sicherung der ganzen
Datenbank braucht deshalb einen eigenen:

1. `python tresor.py --neu` ausführen und den Wert in den Passwortmanager legen.
   Ohne ihn ist im Ernstfall keine Sicherung mehr zu öffnen.
2. Im Repository unter Settings → Secrets and variables → Actions ein Secret
   `SICHERUNG_SCHLUESSEL` mit diesem Wert anlegen. Er gehört nirgendwo sonst
   hin, auch nicht in die Datenbank.

Der nächste Lauf verschlüsselt die vorhandenen Sicherungen um. Zum Lesen
älterer Dateien gilt weiter der `DATEN_SCHLUESSEL`.

### 10.6bf Abrechnung: Schnelleingabe, eigene Regeln, Prüfen

* **Schnelleingabe** (Knopf neben „Unvollständig"/„Alle"). Eine Zeile je
  Spiel, km, Vergütung und Auslagen nebeneinander tippbar, Enter springt
  ins nächste Feld. Wer eine ganze Saison nachträgt, muss nicht mehr für
  jedes Spiel eine Karte aufklappen. Tipp auf das Spiel selbst führt in
  die volle Ansicht.

* **Eigene Regeln** (Weitere → Eigene Regeln). „Diese Liga bringt X",
  „diese Halle sind Y km" - einmal eingetragen, danach füllt die App neue
  Spiele von selbst. Die Regeln **schlagen** die Gebührenordnung und die
  berechnete Route, denn die Ordnung kennt nicht jede Liga (DEB-Ligen,
  Auswahlspiele) und die Luftlinie stimmt selten. Ein Knopf trägt sie
  nachträglich in alle leeren Felder ein. Sie liegen im Konto, gelten
  also auf jedem Gerät.

* **Prüfen** (Knopf in der Leiste, mit Zahl). Sucht, was vor dem
  Abschluss einen Blick wert ist: fehlende Vergütung oder km, Beträge
  weit neben dem Erwarteten, Auslagen ohne Beleg und Beleg ohne Auslagen,
  Verpflegung trotz abgeschalteter Pauschale, zwei Spiele zur selben
  Zeit. Nichts davon ist zwingend falsch - ein Tipp springt ins Spiel.

### 10.6bg Suche über alles, Erinnerung zur eigenen Zeit

* **Ein Suchfeld oben auf „Mehr"**, das nicht wissen muss, wo etwas
  steht: Seiten, Kollegen, Spiele (die eigenen zuerst), Hallen und die
  eigenen Notizen. Treffer am Wortanfang stehen oben.

* **Erinnerung ans Spiel** (Einstellungen → Push, nur sichtbar, wenn Push
  auf dem Gerät an ist). Bisher kam sie immer am Spieltag ab 07:00 Uhr.
  Jetzt wählst du: 07:00 Uhr, 3, 6 oder 12 Stunden vor dem Treffpunkt
  oder am Abend davor ab 18 Uhr. Die Abfahrtszeit darin rechnet mit
  deinem Verkehrspuffer (Einstellungen → Unterwegs) - der Routendienst
  kennt keinen Stau.

* **Wochentage in der Statistik.** Über alle Saisons gezählt, nicht nur
  die laufende: an welchen Tagen jemand pfeift, zeigt sich erst nach ein
  paar Jahren. Den Saison-Rückblick als Bild gab es schon.

### 10.6bh Sicherung zurückspielen, Alarm, Schema v38

* **Der Weg zurück.** Bisher liess sich eine Sicherung nur *ansehen*; im
  Ernstfall wären das Stunden Handarbeit unter Druck gewesen. Jetzt:

  ```
  python sicherung.py --zurueck sicherungen/2026-09-29.json.bin
  ```

  Das ist ein **Probelauf**: Tabelle für Tabelle steht da, wie viele
  Zeilen in der Sicherung sind und wie viele gerade in der Datenbank.
  Geändert wird nichts. Erst mit `--wirklich` wird geschrieben, und auch
  dann nur per upsert - **gelöscht wird nie**. Gleicher Primärschlüssel
  heisst überschrieben, neuer heisst angelegt; was seit der Sicherung
  dazukam, bleibt stehen. Wer wirklich den Stand von damals will, leert
  die Tabelle vorher von Hand im SQL-Editor. Das ist Absicht - so etwas
  soll niemand versehentlich tun. Einzelne Tabellen gehen auch:

  ```
  python sicherung.py --zurueck DATEI --wirklich einsaetze spielnotizen
  ```

  Beides braucht `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` und
  `DATEN_SCHLUESSEL` in der Umgebung.

* **Alarm.** Kommt zwei Tage keine Sicherung mehr zustande, oder fehlen
  einzelne Tabellen, legt der Workflow ein Issue mit der Marke
  `sicherung` an - GitHub schickt dafür von sich aus eine Mail. Nur eines
  zur Zeit, nicht stündlich ein neues. Ohne das fiele ein Ausfall erst
  auf, wenn man die Sicherung braucht.

* **Schlüsselwechsel.** Vor jedem Lauf wird geprüft, ob sich die neueste
  vorhandene Datei noch öffnen lässt. Ein gewechselter
  `DATEN_SCHLUESSEL` macht alles Ältere unlesbar, ohne dass es auffiele -
  die neuen Dateien entstehen ja weiter.

* **Schema v38.** `spiel_korrekturen` und `spiele_manuell` waren ohne
  Konto lesbar, samt Besetzung - also wer wann wo pfeift. Das war die
  letzte Ausnahme von der Tresor-Idee. Jetzt liest sie nur noch, wer
  freigeschaltet ist. Es kostet nichts: ohne Freischaltung lässt sich
  `daten.json.bin` ohnehin nicht öffnen, der Spielplan ist dann leer.
  Die Kalender-Dateien bleiben unberührt, die baut der Workflow mit dem
  service_role-Schlüssel. Dafür holt die App beides jetzt mit dem
  **eigenen Zugang** statt mit dem öffentlichen Schlüssel.

### 10.6bi Ruhigeres Design

* **Abrechnung, eine Reihe statt zwei.** Aus sieben Knöpfen sind drei
  plus ein Schalter geworden: oben **Alle · Offen · Schnell** als ein
  Schalter mit drei Stellungen, darunter **Prüfen · Rechnung · Weitere**.
  Kalender und Steuerjahre liegen unter „Weitere".

* **Prüfen erledigt sich in der Liste.** Jeder Fund hat jetzt Knöpfe:
  den Vorschlag übernehmen („Auf 45,00 € setzen", „38 km übernehmen"),
  das Spiel öffnen, oder **„Passt so"** - dann taucht er nicht wieder
  auf. Bei mehreren Vorschlägen gibt es einen Knopf für alle auf einmal.
  Das Abgehakte liegt auf dem Gerät und lässt sich mit einem Tipp wieder
  hervorholen.

* **Startseite: eine Einrichtungskarte statt zwei.** „In drei Schritten
  startklar" und „Alles eingerichtet?" standen untereinander und sagten
  beide „Kalender abonnieren". Die drei Schritte sind für Leute ohne
  Konto; wer eines hat, wird von der Checkliste geführt.

* **Spielseite: Kopfzeile schlanker.** Dort standen Paarung, Datum,
  Uhrzeit und Rolle - und in der Karte direkt darunter noch einmal
  dasselbe, nur grösser. Jetzt steht oben nur noch „Spiel / Dein
  Einsatz", wie auf den anderen Unterseiten.

* **Drei Stellen, an denen ein fehlender Name die Seite abräumte.** Steht
  in einer Besetzung ein Eintrag ohne Namen (möglich nach einer
  Korrektur, die nur den Slug setzt), brach die Anzeige mit einem Fehler
  ab - Kopfkarte, Spielseite und alles darunter blieben leer. Jetzt
  steht dort der aus dem Slug gebildete Name oder „ohne Namen".

* **Bleiben die Daten stehen, lügt die Startseite nicht mehr.** Ob ein
  Spiel vorbei ist, markiert der Workflow beim Bauen. Fällt er aus, war
  die Marke veraltet und oben stand „In -3 Tagen". Gezählt wird jetzt
  nach dem Datum.

### 10.6bj Die Texte folgen den Schaltern

Unter den Spielen stand „Tipp für Route, Tausch, Notiz" - auch wenn die
Tauschbörse gar nicht eingeschaltet war. Solche Aufzählungen laufen jetzt
über einen Helfer, der nur nennt, was es auch gibt. Betroffen waren:

* die Fusszeile jeder Spielkarte („Details, Route, Tausch ›"),
* die Überschrift „Deine nächsten Spiele",
* der Offline-Hinweis („Geht: … Braucht Netz: …"),
* der Hinweis für Konten, die auf die Freischaltung warten,
* die Unterzeile „Zur Spielseite" unter „Zusammen fahren",
* der Hinweis auf echtes Push in der Meldekarte,
* der Erklärtext und der Platzhalter der Suche.

**Die Anleitung** (Mehr → Anleitung) wird jetzt beim Öffnen gebaut statt
einmal fest hingeschrieben. Schritte zu abgeschalteten Funktionen fallen
raus, die Zählung („3 von 8") stimmt dann immer noch; die Nummern stehen
deshalb nicht mehr in den Überschriften. Auch innerhalb der Karten wird
nur aufgezählt, was es gibt.

Ein Regressionstest (`test_funktionstexte`) hält die alten, gelogenen
Sätze fest - sie dürfen nicht zurückkommen.

**Schalter wirken jetzt ohne Neustart.** Die Funktionen wurden bisher nur
beim Start gelesen: legte der Betreiber einen um, merkte das jeder erst
beim nächsten Kaltstart - bei einer App auf dem Home-Bildschirm können
das Tage sein. Jetzt werden sie beim Aktualisieren und beim Zurückkehren
in den Vordergrund mitgelesen, und es steht kurz da, was sich geändert
hat („Neu da: Verfügbarkeit · Abgeschaltet: Tauschbörse").

### 10.6bk Eine Suche statt zwei

Die Lupe oben konnte längst alles durchsuchen - Kollegen, Hallen,
Vereine, Spiele, Termine, Strafen, Spielzeiten, Bestimmungen. Das
Suchfeld, das in der Runde davor auf „Mehr" dazukam, war eine zweite,
schwächere Suche daneben. **Es ist weg.** Was es besser konnte, hat die
Lupe dazubekommen:

* **Seiten der App** - „archiv", „strafrechner", „einstellungen" springen
  direkt hin. Gesucht wird in derselben Liste, die unter „Mehr" steht,
  also nur in dem, was für dich überhaupt offen ist.
* **Eigene Notizen** - Volltext, angemeldet und nur die eigenen.

Dazu folgt die Suche den Schaltern: ohne Hallenkarte keine Hallen, ohne
Regelseite keine Strafen, Spielzeiten und Bestimmungen, ohne Notizen
keine Notizen.

### 10.6bl Der Obmann: eine Stufe zwischen SR und Betreiber (Schema v39)

Bisher gab es zwei Stufen - freigeschaltet und Betreiber. Wer einteilt,
brauchte für jede Korrektur dich. Jetzt gibt es dazwischen den Obmann.

**Die Trennlinie:** der Obmann arbeitet mit den *Einteilungen*, der
Betreiber mit der *App und den Konten*. Freischaltung, Funktionen,
Push-Gesundheit, Speicher und Sicherung bleiben bei dir - das sind
Entscheidungen über Zugang und Betrieb, nicht über Spiele.

**Was du je Person ankreuzen kannst** (Admin → Freischaltung, der Kasten
erscheint bei jedem Konto mit dem Obmann-Kennzeichen):

| Recht | Was es öffnet |
|---|---|
| Einteilungen korrigieren | Halle, Anstoß, Treffpunkt, Hinweis, Absage und das **Gespann** ändern - auf der Spielseite und unter Admin → Korrekturen |
| Spiele und Ausfälle | Spiele von Hand anlegen, gemeldete Ausfälle abarbeiten |
| Ankündigungen und Termine | Nachrichten an alle, Termine mit Zu- und Absage, und sehen, wer geantwortet hat |
| Stammdaten pflegen | Telefonliste, Hallen, Vereine, Spielzeiten, Hallen-Hinweise als offiziell markieren |

Ohne Häkchen ist ein Obmann genau so weit wie jeder andere: das
Kennzeichen allein gibt **keine** Rechte, es nimmt nur die Namenspflicht
ab. Der Obmann sieht dann unter „Mehr" einen Punkt **Obmann** (nicht
„Admin") und darin nur die Bereiche, die du freigegeben hast.

Gesperrt bleibt für ihn alles Übrige - und zwar nicht nur in der
Oberfläche: die Regeln in der Datenbank hängen an derselben Prüfung
(`obmann_darf('…')`), ein Obmann ohne Recht kommt also auch an der App
vorbei nicht weiter. Die Rechte selbst kann nur der Betreiber setzen;
der Trigger `profil_schutz` hält sie fest.

**Der Obmann sieht alles, nicht nur seine eigenen Spiele.** Im Archiv
steht für ihn - wie für dich - der Schalter „Alle Spiele aller Kollegen"
samt Kollegen-Auswahl. Wer einteilt, muss sehen, wer wann schon gepfiffen
hat; mit nur den eigenen Spielen lässt sich das nicht beurteilen. Der
Spielplan, die Kollegenseiten und die Spielseite jedes Spiels standen
ohnehin jedem Freigeschalteten offen - korrigieren kann er dort mit dem
Recht „Einteilungen korrigieren" auch Spiele, bei denen er selbst nicht
eingeteilt ist. Ein Obmann ohne jedes Häkchen sieht den Schalter nicht.

**An jeder Änderung steht jetzt der Name.** Mit mehreren Leuten, die
ändern dürfen, reicht „vom Betreiber korrigiert" nicht mehr: auf der
Spielkarte und der Spielseite steht „✎ Geändert von Jens am 30.09." -
bei selbst angelegten Spielen genauso.

Zum Nachsehen im SQL-Editor:

```sql
select coalesce(name, email) as wer, admin, obmann, obmann_rechte
  from public.profile where admin or obmann order by admin desc, name;
```

### 10.6bm Die Obmann-Mail folgt dem Schalter

Die Funktion „Obmann per E-Mail" war abgeschaltet, und trotzdem stand auf
jeder Spielseite „**Obmann anschreiben (Absage / Frage)**". Die Zeile
wurde immer gebaut; erst der Klick prüfte den Schalter und tat dann
kommentarlos nichts - ein sichtbarer, toter Knopf. Dasselbe beim Annehmen
eines Angebots in der Tauschbörse: der Bestätigungstext versprach eine
Mail, die nicht kam. Beides folgt jetzt dem Schalter.

**Abrechnungen gehen nie an den Obmann.** „Monat per E-Mail" hatte
keinen Knopf mehr; kurz war er wieder da, ist aber wieder raus - samt
Code. Die Abrechnung ist eine private Aufstellung für dich oder deinen
Steuerberater, sie hat beim Obmann nichts zu suchen. Was von der
Funktion „Obmann per E-Mail" bleibt, sind die zwei Wege, für die man ihn
wirklich anschreibt: **Fragen und Absagen von der Spielseite** und die
**Mail bei einem Tausch**. Das Feld im Profil heisst jetzt auch so.

### 10.6bn Rechte gehören zum Konto (Schema v40)

v39 hängte die Rechte am Obmann-Kennzeichen. Das war zu eng: auch ein
Schiedsrichter, der weiter selbst pfeift, kann etwas übernehmen - ein
Lehrwart die Spielzeiten, ein Beobachter den Blick ins ganze Archiv. Das
Kennzeichen **obmann** heisst jetzt wieder nur, was es ursprünglich hiess:
*pfeift nicht selbst, braucht keinen Namen*. Wer was darf, steht in der
Spalte `rechte` - und die kannst du **jedem freigeschalteten Konto**
geben, nicht nur Obmännern. Der Kasten mit den Häkchen steht deshalb
jetzt bei jedem Konto unter Admin → Freischaltung.

Drei Rechte sind dazugekommen:

| Recht | Was es öffnet |
|---|---|
| Alle Spiele sehen | Das ganze Archiv aller Kollegen statt nur der eigenen. Hing vorher daran, dass irgendein anderes Recht gesetzt war - wer eines hatte, behält es (das Schema trägt es beim Einspielen nach). |
| Konten freischalten | Neue Anmeldungen freischalten und Einladungen anlegen. **Rechte vergeben kann weiterhin nur der Betreiber**: der Trigger `profil_schutz` lässt an einer fremden Profilzeile ausschliesslich `freigeschaltet` zu, alles andere (Name, Anschrift, Rechnungsdaten, Rechte, Adminstatus) wird zurückgesetzt. |
| Funktionen schalten | Admin → Funktionen, also die App für alle umstellen. |

Beim Betreiber bleiben: **Adminrechte vergeben, Push-Gesundheit,
Speicher und Sicherung**.

**Das Menü „Übersicht".** Wer Rechte bekommt, weiss selten, wo sie
greifen. Als erster Punkt im eigenen Bereich steht deshalb „Das darfst
du": ein Satz je Recht, der Weg dorthin, und ein Tipp führt direkt hin.
Darunter aufklappbar, was **nicht** freigegeben ist - mit dem Hinweis,
sich beim Betreiber zu melden. Der Reiter heisst „Obmann" bei Konten mit
dem Kennzeichen, sonst „Freigaben".

### 10.6bo Testmodus: die App mit fremden Augen

Unter Admin → **Ansehen als** schaltest du auf **Schiedsrichter** oder
**Obmann** um; beim Obmann kreuzt du an, welche Freigaben du testen
willst. Die App lädt neu und verhält sich, als hättest du nur das:
Reiter, Leiste unten, der Punkt unter „Mehr", die Spielseite, das Archiv.

Oben steht die ganze Zeit ein Balken - „Du siehst die App als Obmann mit
3 Freigaben" - mit **Ändern** (zurück zur Auswahl) und **Beenden**. Den
Schild-Knopf oben blendet die App währenddessen aus, sonst wäre der
Eindruck falsch.

**Wichtig und im Balken auch so gesagt:** das wirkt nur in der
Oberfläche. Die Datenbank kennt dich weiter als Betreiber und lässt dich
alles - **gespeichert wird als du**. Zum Prüfen der Zugriffsregeln
selbst brauchst du ein zweites Konto.

### 10.6bp Abrechnung: was steht noch aus? (Schema v41)

Die Abrechnung wusste bisher nur, ob ein Betrag erfasst ist. Was davon
schon beim Verein war und was noch aussteht, stand nirgends.

* **Vierte Kachel „Offen".** Neben Vergütung, Kosten und Saldo steht
  jetzt, wie viel bei wie vielen Spielen noch nicht abgehakt ist. Ein
  Tipp darauf filtert die Liste auf genau diese Spiele.
* **Der Ansichtsschalter hat vier Stellungen:** Alle · **Lücken** (da
  fehlt noch ein Betrag oder km) · **Offen** (noch nicht abgehakt) ·
  Schnell. „Unvollständig" hiess vorher „Offen" - der Name passt jetzt
  besser zu dem, was gemeint ist.
* **„Als bezahlt abhaken"** steht in den Details jedes Spiels, und
  natürlich auch „Doch nicht bezahlt". Abgehakte Spiele bekommen eine
  grüne Marke und einen grünen Rand.
* **Eine Rechnung hakt die Spiele selbst ab.** Wer eine Rechnung
  erzeugt, muss danach nichts mehr anfassen.
* **Abgehakte Spiele stehen nicht mehr in der Auswahl.** Unter Rechnung
  → Spiele liegen sie hinter „3 Spiele schon abgehakt" - weg sind sie
  nicht, für eine zweite Rechnung braucht man sie noch. Dasselbe gilt
  für Spiele, zu denen schon eine Rechnung existiert; an der Zeile steht
  dann „Rechnung 2026-001 ✓".
* **Die Rechnung hängt am Spiel.** In den Details steht „Rechnung
  2026-004 laden" - dasselbe PDF wird neu gebaut, aus den gespeicherten
  Feldern. Nichts liegt irgendwo herum.
* **Keine Warnung mehr wegen der Steuernummer.** Sie gehört nicht auf
  die Rechnung. Ohne die Schiedsrichternummer warnt die App weiter, die
  fehlt dem Verein wirklich.

Die Rechnungsnummer zählte schon vorher hoch und nimmt eine von Hand
geänderte Nummer als neuen Zählpunkt - unter Rechnung → Meine Daten
steht sie als „Nächste Rechnungsnummer" und lässt sich dort jederzeit
korrigieren.

### 10.6bq Adminbereich: suchen statt scrollen

* **Rechte sind zugeklappt.** Sieben Häkchen bei jedem Konto machten die
  Liste unlesbar. Jetzt steht dort „Rechte (2)", und was gesetzt ist,
  sieht man an der Farbe, ohne aufzuklappen.
* **Suchfeld und Filter** über der Kontoliste: Name oder E-Mail suchen,
  dazu **Alle · Wartet · Mit Rechten · Obmänner · Ohne Namen**. Wer
  sucht, bekommt die Aufklapper automatisch offen. Suche und Filter
  überstehen jedes Häkchen - sonst wäre nach jeder Änderung wieder alles
  zu.

### 10.6br Ladeanzeige

* **Ein Streifen oben**, solange etwas unterwegs ist - dünn, in der
  Akzentfarbe, mit einem Lauflicht. Er erscheint erst nach 220 ms, damit
  bei schnellen Abrufen nichts blitzt, und hängt an derselben Stelle wie
  jeder Datenbankaufruf; er gilt also überall, nicht nur dort, wo jemand
  daran gedacht hat.
* **Das Skelett sieht aus wie das, was kommt:** drei Balken je Karte
  statt eines grauen Klotzes, abgerundet, mit kräftigerem Schimmer.
* **Die Telefonliste sagt es deutlicher:** „Kollegen werden geladen …"
  mit einem drehenden Ring statt „lade …".

### 10.6bs Nachträge zur Abrechnung

* **Der Hinweis „N vergangene Spiele haben noch keine Rechnung"** zählte
  abgehakte Spiele mit. Er sah nur nach, ob eine Rechnung existiert - wer
  ein Spiel von Hand als bezahlt markiert hatte, fand es dort weiter als
  offen. Jetzt gilt beides als erledigt: Rechnung geschrieben **oder**
  abgehakt.
* **Mehrere Spiele auf einmal abhaken.** In der Mehrfachauswahl (langer
  Druck auf eine Karte, oder Rechtsklick) stehen jetzt **bezahlt** und
  **nicht bezahlt**. Mit „Alle" darüber ist eine ganze Saison in zwei
  Tipps abgehakt.
* **Das Rechnungsdatum war schon immer der Spieltag** - sobald ein Spiel
  gewählt ist, trägt die App es ein. Damit das nicht nach einem Zufall
  aussieht, heisst das Feld jetzt „Datum (kommt vom Spieltag)". Ohne
  gewähltes Spiel steht der heutige Tag darin; von Hand ändern geht
  weiterhin.

### 10.6bt Der Ladebalken beim Start

Aus dem dünnen Strich über dem Skelett ist eine eigene Karte geworden:
der Schritt in normaler Schriftgrösse, rechts „4 von 5", darunter ein
10 px hoher Balken mit laufendem Schimmer und ein Satz, der sagt, worauf
gerade gewartet wird („Die Einteilungen liegen verschlüsselt – der
Schlüssel kommt aus deinem Konto."). Der Schimmer läuft auch, wenn ein
Schritt einmal länger dauert - dann sieht man, dass nichts hängt.

### 10.6bu Hinweis vor der Abrechnung (Schema v42)

Wer die Abrechnung zum ersten Mal öffnet, kommt nicht hinein, ohne einen
Hinweis gelesen und bestätigt zu haben. Vier Punkte in eigenen Kästen:

* **Keine Steuerberatung** - die App gibt keine steuerliche oder
  rechtliche Auskunft; das dürfen nur Finanzamt und Steuerberater.
* **Die Zahlen sind Vorschläge** - Kilometer aus einer Routenberechnung,
  die Vergütung aus der hinterlegten Gebührenordnung; beides kann
  veraltet sein.
* **Du bleibst verantwortlich** - für das, was du meldest, haftet der
  Betreiber der App nicht.
* **Deine Daten** - die Beträge sieht nur das eigene Konto, auch der
  Betreiber nicht.

Erst mit Häkchen wird der Knopf aktiv. Die Zustimmung steht **im Konto**
(`profile.abrechnung_ok` mit Zeitstempel und Fassungsnummer), nicht auf
dem Gerät: auf dem nächsten Handy wird niemand noch einmal gefragt, und
du kannst nachsehen, wer wann zugestimmt hat. Ändert sich der Text,
erhöhst du `ABRECHNUNG_FASSUNG` in `docs/mitglieder.js` - dann wird neu
gefragt. Nachlesen geht später unter Konto → „Hinweis zur Abrechnung
nachlesen".

### 10.6bv Mindestantrittsstärken (Schema v43)

Neuer Reiter unter **Regeln → Antrittsstärke** und ein Punkt **Admin →
Antrittsstärken**. Gleiche Bauart wie die Spielzeiten: du pflegst Liga,
Mindestzahl, Torwart, Wartezeit, was bei Unterschreitung gilt, Hinweis
und Fundstelle; alle angemeldeten Kollegen sehen es, leere Felder tauchen
nicht auf. Die Liga, in der dein nächstes Spiel ist, wird markiert und
aufgeklappt. Quelle sind die Bestimmungen „Nachwuchs" des EHV NRW -
**die Zahlen trägst du selbst ein**, ich habe sie nicht erfunden.

Die Suche (Lupe oben) findet sie mit.

### 10.6bw Änderungen: weniger Bedienung, weniger Wiederholung

* **Filter aufgeräumt.** Oben bleiben die Chips (meine/alle und die
  Arten). Zeitraum, Sortierung, Person und Suche liegen hinter einem
  Aufklapper, der im Titel sagt, was eingestellt ist („Filter: 3 Tage ·
  Suche „Herford"").
* **Mehrfachänderungen gefaltet.** Wird dasselbe Spiel an einem Tag
  mehrmals geändert, steht nur die erste Zeile da; der Rest hängt
  darunter in „2 weitere Änderungen an diesem Spiel".
* „Meine Spiele" war schon der Standard.

### 10.6bx Push, wenn sich dein Gespann ändert

Gespannwechsel standen bisher nur im Protokoll der App - obwohl es das
eigene Spiel betrifft. Jetzt gehen sie mit dem Push raus („2 im
Gespann"), und zwar auch, wenn der Wechsel aus einer Korrektur in der App
kommt und nicht von esrw.de. Abschalten geht unter Einstellungen → Push →
„Wenn sich dein Gespann ändert".

### 10.6by Abo je Saison: Stand der Überlegungen (Schema v44)

**Technisch vorbereitet, nichts aktiv.** Es gibt die Tabelle `abo`
(ein Eintrag je Konto: Saison, bezahlt bis, Betrag, Quelle, Referenz) und
unter **Admin → Abo** kannst du von Hand eintragen, bis wann ein Konto
bezahlt hätte. Die App sperrt deswegen **nichts** - die Funktion
`abo_aktiv()` steht im Schema, wird aber von keiner Regel benutzt. So
lässt sich ausprobieren, ohne dass jemand ausgesperrt wird.

Lesen darf jeder seinen eigenen Eintrag, schreiben nur der Betreiber -
kein Recht aus v40 öffnet das. Das ist Absicht: **eine Zahlung darf nie
aus der App heraus eintragbar sein.** Kommt später ein Zahlungsanbieter
dazu, meldet der sie an einen Server (Webhook), der mit dem
service_role-Schlüssel schreibt.

**Was rechtlich dazugehört** (ich bin kein Anwalt - das ist eine Liste
zum Abarbeiten, keine Rechtsberatung):

* **Impressum.** Sobald Geld fliesst, ist die App geschäftsmässig. Name,
  Anschrift, E-Mail müssen auf die Seite - eine Postfachadresse reicht
  nicht.
* **AGB** mit Laufzeit („je Saison"), was passiert, wenn nicht verlängert
  wird, und was bei Ausfall der Dienste gilt.
* **Widerrufsrecht.** Verbraucher dürfen 14 Tage widerrufen. Bei digitalen
  Diensten erlischt das nur, wenn der Kunde ausdrücklich zustimmt, dass
  sofort losgeht, und das bestätigt bekommt. Ohne diese Klickstrecke
  schuldest du 14 Tage lang Geld zurück.
* **Preisangabe.** Endpreis inklusive Umsatzsteuer, oder der Hinweis
  „Kleinunternehmer nach § 19 UStG, keine Umsatzsteuer".
* **Steuer.** Einnahmen sind Einnahmen. Unter der Kleinunternehmergrenze
  bleibt es einfach, aber anzugeben ist es trotzdem - das klärst du mit
  deinem Steuerberater, nicht mit mir.
* **Datenschutz.** Mit dem Zahlungsanbieter brauchst du einen
  Auftragsverarbeitungsvertrag, und die Datenschutzerklärung muss ihn
  nennen. Zahlungsdaten gehören **nie** in diese Datenbank.
* **Vertragspartner.** Privatperson oder Verein? Beim Verein ist die
  Haftung anders geregelt, dafür braucht es einen Beschluss.

**Was technisch noch fehlt:**

* Ein Zahlungsanbieter mit fertiger Seite (Stripe oder Paddle). Paddle
  tritt als Verkäufer auf und übernimmt die Umsatzsteuer - weniger
  Papierkram, höhere Gebühr. Stripe ist billiger, lässt die Pflichten
  aber bei dir.
* Ein kleiner Server für den Webhook. Die App ist eine statische Seite
  und kann so etwas nicht - eine Supabase Edge Function wäre der kurze
  Weg.
* Eine Entscheidung, **was gesperrt wird**, wenn jemand nicht verlängert.
  Mein Vorschlag: Einteilungen, Kalender und Push bleiben für alle offen
  (das ist der Kern und kommt vom Verband), zahlungspflichtig wäre nur,
  was Arbeit abnimmt - Abrechnung, Rechnung, Archiv, Statistik.
* Eine Schonfrist (zwei, drei Wochen nach Ablauf) und eine Erinnerung
  vorher per Push, sonst steht jemand mitten in der Saison ohne
  Abrechnung da.

### 10.6bz Antrittsstärken: die Zahlen sind drin (Schema v45)

Die Tabellen aus den Durchführungsbestimmungen 2026/2027 (Anhang 4,
Stand 13.05.2026) stehen jetzt im Schema und kommen beim Einspielen mit -
**beide Saisons**, denn die 1b-Teams brauchen 2027/28 einen Spieler mehr
(11 → 12). Deshalb gehört die Saison zum Schlüssel; v43 kannte nur eine
Fassung.

Unter **Regeln → Antrittsstärke** steht es als Tabelle wie im Original:
Altersklasse, Feld, Tor. Die laufende Saison ist offen, die nächste
darunter zum Aufklappen, und die Liga deines nächsten Spiels ist
hervorgehoben.

Darunter die zweite Tabelle: **Einsatz in der nächst niedrigeren Klasse**
(Art. 51 Ziff. 8 SpO in der Fassung der Bestimmungen) - welcher Jahrgang
eine Klasse tiefer spielen darf, je Saison. Wo nichts erlaubt ist, steht
„nicht möglich".

Ändern geht unter **Admin → Antrittsstärken**. Das `insert` im Schema ist
`on conflict do nothing`: was du selbst geändert hast, bleibt stehen,
auch wenn die Datei noch einmal läuft.

### 10.6ca Abo: der Schalter ist da, er steht auf aus (Schema v46)

**Was passiert, wenn er an ist:** ohne bezahltes Abo kommt niemand mehr
an die Daten. Die Prüfung hängt in `ist_freigeschaltet()`, und daran
hängt praktisch alles - Tresor, Einteilungen, Archiv, Abrechnung,
Kontakte, Tauschbörse. Also nicht nur ein Bereich, sondern die ganze App.
Der Betreiber kommt immer durch, sonst könntest du dich selbst
aussperren.

**Einschalten unter Admin → Abo.** Dort stehen auch Saison, Beitrag und
eine **Schonfrist** in Tagen (Standard 21): so lange geht es nach Ablauf
noch weiter, damit niemand mitten in der Saison auf der Strasse steht,
weil eine Überweisung drei Tage braucht. Vor dem Einschalten zählt die
App, wie viele freigeschaltete Konten **kein** bezahltes Abo haben, und
fragt noch einmal nach - die wären sofort draussen.

**Im Profil** (Konto → Dein Konto) steht für jeden, wie er für die Saison
dasteht: „Bezahlt bis 30.06.2027", „Abgelaufen am …, noch bis … nutzbar"
oder „Für diese Saison nicht bezahlt". Solange der Schalter aus ist,
steht dort „Die App ist zurzeit für alle frei".

Wen es trifft, sieht keine leeren Listen, sondern eine Karte **„Beitrag
für diese Saison"** mit dem Betrag und dem Hinweis, sich beim Betreiber
zu melden.

### 10.6cb Was eine Supabase Edge Function ist

Die App ist eine statische Seite auf GitHub Pages: nur Dateien, kein
Server. Sie kann **niemandem zuhören**. Ein Zahlungsanbieter muss aber
irgendwo anrufen können, wenn jemand bezahlt hat (ein „Webhook") - und
dieser Anruf darf nicht aus dem Browser kommen, sonst schaltet sich jeder
selbst frei.

Eine **Edge Function** ist genau dieser kleine Zuhörer: ein Stück
TypeScript, das bei Supabase liegt und unter einer eigenen Adresse
erreichbar ist (`https://<projekt>.supabase.co/functions/v1/abo-webhook`).
Sie läuft nur, wenn jemand sie aufruft, und hat Zugriff auf den
`service_role`-Schlüssel - den, der alle Zugriffsregeln umgeht. Deshalb
muss sie als Erstes prüfen, dass der Anruf wirklich vom Anbieter kommt.

So liefe es ab:

1. Der Kollege tippt in der App auf „Beitrag bezahlen".
2. Die App schickt ihn zur Bezahlseite des Anbieters. Dort gibt er seine
   Daten ein - **nicht bei uns**, Zahlungsdaten gehören nie in diese
   Datenbank.
3. Nach der Zahlung ruft der Anbieter die Funktion auf.
4. Sie prüft die Unterschrift, sucht das Konto (über eine ID, die beim
   Start der Zahlung mitgegeben wurde - nie über die E-Mail, die kann
   sich ändern) und trägt in `abo` ein, bis wann bezahlt ist.
5. Beim nächsten Laden sieht die App den neuen Stand.

Das Gerüst liegt fertig kommentiert in
`supabase/functions/abo-webhook/index.ts` - **nicht in Betrieb**, es ist
nirgends hochgeladen. Einrichten später so:

```bash
npm install -g supabase
supabase login
supabase link --project-ref <deine-projekt-id>
supabase secrets set ZAHLUNG_SIGNATUR=<Webhook-Secret des Anbieters>
supabase functions deploy abo-webhook --no-verify-jwt
```

`--no-verify-jwt` muss sein: der Anbieter hat kein Supabase-Konto, die
Prüfung übernimmt die Unterschrift. `SUPABASE_URL` und
`SUPABASE_SERVICE_ROLE_KEY` stellt Supabase von selbst bereit. Kostenlos
sind im Free Plan 500.000 Aufrufe im Monat - bei ein paar Dutzend
Zahlungen im Jahr also nichts.

### 10.7 Freischaltung neuer Konten

Wer sich registriert, kann sofort Abrechnung, Notizen und Push nutzen –
alles, was nur ihn selbst betrifft. **Tauschbörse, Verfügbarkeiten,
Hallen-Hinweise, Kontakte und Mitfahrten** sieht er erst, wenn du ihn
freischaltest: **Mitglieder → Reiter „Admin“** (ganz rechts in der
Unterreiter-Leiste, nur für Admins sichtbar, mit Zähler) listet, wer wartet
(Name von esrw.de und E-Mail), ein Tipp auf **Freischalten** genügt. Dort
kannst du auch wieder sperren und weitere Admins ernennen. Der Reiter
„Mitglieder“ unten zeigt dir die Zahl wartender Konten als Badge.

Das erzwingt die Datenbank (`ist_freigeschaltet()` in den Zugriffsregeln),
nicht die App – ein fremdes Konto sieht auch mit Bastelei keine
Handynummern. Sag neuen Kollegen, dass sie nach dem Registrieren erst den
Namen wählen müssen, sonst tauchen sie in deiner Liste nicht auf.

### 10.8 Konto löschen und Daten mitnehmen

Jeder kann unter **Konto** alle eigenen Daten als JSON herunterladen und
das Konto selbst löschen – samt Belegen, Notizen, Push-Abos, Gesuchen.
Das läuft über die Datenbankfunktion `konto_loeschen()`; du musst nichts
tun. Freigegebene Handynummern und Hallen-Hinweise des Kontos verschwinden
dabei mit.

### 10.9 Zwei Dinge, die man wissen muss

**Kostenlose Supabase-Projekte werden nach sieben Tagen ohne Zugriff
pausiert.** Dann meldet der Reiter „nicht erreichbar", bis du im Dashboard auf
**Restore project** drückst. Bei regelmäßiger Nutzung passiert das nicht; in
der Sommerpause vermutlich schon. Die Daten gehen dabei nicht verloren.

**Du bist Betreiber.** Mit Konten verarbeitest du personenbezogene Daten deiner
Kollegen (E-Mail, Adresse, Einnahmen). Das ist etwas anderes als das
Weiterreichen öffentlicher Einteilungen. Wer mitmacht, sollte wissen, wo die
Daten liegen (Supabase, Frankfurt) und dass du sie als Betreiber sehen
*könntest* – über das Dashboard, nicht über die Webseite.

---

## Schritt 11 (optional) – Echte Push-Benachrichtigungen

Bisher meldet sich die App nur beim Öffnen. Mit Web Push kommt die Nachricht
auch bei geschlossener App – auf dem iPhone ab iOS 16.4, wenn die Seite auf
dem Home-Bildschirm liegt. Braucht Schritt 10 (die Push-Adressen liegen bei
Supabase, jeder sieht nur seine eigenen) und einmalig ein Schlüsselpaar.

### 11.1 Schlüsselpaar erzeugen

Auf deinem Rechner, im Ordner des Repositories:

```bash
pip install pywebpush
```

```bash
python push_schluessel.py
```

Das schreibt zwei Dateien: `docs/push.json` mit dem **öffentlichen**
Schlüssel (darf jeder sehen, wird committet) und `vapid_privat.txt` mit dem
**privaten** (steht in `.gitignore`, wird nie committet und nicht auf dem
Bildschirm angezeigt). Wer den privaten Schlüssel hat, kann in eurem Namen
Push-Nachrichten schicken – er gehört nur an einen Ort: ein GitHub-Secret.

### 11.2 Vier Secrets im Repository

GitHub → dein Repository → **Settings** → **Secrets and variables** →
**Actions** → **New repository secret**, viermal:

| Name | Inhalt | Woher |
|---|---|---|
| `VAPID_PRIVATE` | Inhalt von `vapid_privat.txt` (eine Zeile) | Schritt 11.1 |
| `VAPID_KONTAKT` | `mailto:deine@adresse.de` | deine E-Mail, Pflicht laut Push-Standard |
| `SUPABASE_URL` | Project URL | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_KEY` | **service_role**-Schlüssel | Supabase → Project Settings → API → „service_role“, **Reveal** |

Der `service_role`-Schlüssel umgeht alle Zugriffsregeln. Er gehört
**ausschließlich** in dieses Secret – nie in `supabase.json`, nie in den
Quelltext, nie in einen Screenshot. Der Workflow braucht ihn, um die
Push-Adressen aller Mitglieder zu lesen; im Browser liegt weiterhin nur der
`anon`-Schlüssel.

Danach `vapid_privat.txt` löschen. Brauchst du das Paar irgendwann neu
(Schlüssel verloren oder verraten): Datei löschen, `push_schluessel.py` erneut
laufen lassen, Secret ersetzen, `push.json` committen – alle Kollegen müssen
Push dann einmal aus- und wieder einschalten.

### 11.3 Committen und ausprobieren

`docs/push.json` committen und pushen. Dann auf dem Handy: App vom
Home-Bildschirm öffnen → **Mitglieder** → anmelden → **Konto** → **Push
einschalten** → Mitteilungen erlauben. Steht dort „an“, ist das Gerät
eingetragen.

Beim nächsten Lauf, der für dich eine neue, geänderte oder abgesetzte
Einteilung findet, schickt der Schritt **Push senden** die Nachricht. Im
Lauf-Protokoll steht `Push: 1 gesendet, 0 tote Abos entfernt.` Zum Testen
ohne echte Änderung: `state.json` im Repository um ein eigenes Spiel kürzen
und committen – der nächste Lauf sieht es als „neu“.

Push geht nur an Mitglieder, die im Profil den passenden Namen gewählt haben;
die Zuordnung läuft über den `slug` (`mustermann-filip`). Wer Push
ausschaltet oder die App löscht, fällt beim nächsten Versand von selbst aus
der Liste.

### 11.4 Was noch kommt, wenn Push an ist

* **Spieltag-Erinnerung**: am Spieltag beim ersten Lauf nach 07:00 Uhr je
  Spiel „Heute: … als HSR – 19:30 Uhr, Treffpunkt 18:30, Halle, Abfahrt ca.
  17:50“. Die Abfahrt steht nur drin, wenn die Strecke im Profil berechnet
  ist.
* **Losfahren**: „In ~30 Min. losfahren“ – ebenfalls nur mit berechneter
  Strecke. Da der Lauf alle 30 Minuten kommt (cron-job.org), landet die
  Nachricht irgendwo zwischen 45 und 15 Minuten vor der Abfahrt. Verkehr
  kennt sie nicht.

Damit nichts doppelt kommt, merkt sich die Tabelle `push_gesendet`, was
raus ist (räumt sich nach sieben Tagen selbst auf). Ohne cron-job.org
(Schritt 9) sind die Erinnerungen unzuverlässig – GitHub lässt Läufe aus.

---

## Wenn mal etwas nicht stimmt

**Zuerst: Diagnose.** Ganz unten auf der Seite steht „Diagnose“ (oder
direkt `…/esrw/#status`): App-Fassung, Datenstand, Profil, Mitteilungen,
Push-Abo, Anmeldung. „Kopieren“ und den Text schicken lassen – das
beantwortet die meisten Fragen, bevor man raten muss. Tritt in der App ein
Fehler auf, erscheint unten ein roter Hinweis; antippen kopiert den
Fehlerbericht.

**Registriert, Mail bestätigt, aber „ich bin nicht in der Datenbank“ /
Admin-SQL wirkt nicht.** Drei Ursachen, in dieser Reihenfolge prüfen:

1. `select email, email_confirmed_at from auth.users;` – Konto da? Spalte
   gefüllt? Wenn leer: Link nicht angekommen (Spam, oder Site URL fehlt →
   Link ging auf localhost). In der App „Bestätigungsmail erneut senden“.
2. `select email, admin, freigeschaltet from public.profile;` – Zeile da?
   Wenn nicht: `schema.sql` (ab v6) noch einmal ausführen, der Nachtrag legt
   sie an. Vor v6 entstand die Zeile erst beim Speichern des Namens in der
   App, und das Admin-SQL lief ins Leere.
3. Admin-SQL mit `where email = '…'` ausführen, nicht mit der `id`-Unterabfrage
   aus älteren Fassungen. Danach in der App **ab- und wieder anmelden**.

**„E-Mail oder Passwort stimmt nicht“ direkt nach der Registrierung.**
Supabase meldet bei unbestätigten Konten je nach Einstellung diesen Text
statt „nicht bestätigt“. Also: erst den Link in der Mail, dann anmelden.


| Symptom | Ursache und Abhilfe |
|---|---|
| Workflow schlägt fehl mit „keine Spiele gefunden" | Der ESRW hat die Seite umgebaut. Das ist Absicht so gebaut: lieber Abbruch als leere Kalender, die allen die Termine löschen. Anzupassen ist `parse_seite()` in `esrw_ical.py` – die einzige Stelle, die HTML anfasst. |
| Bei einem Spiel steht „Halle nicht automatisch erkannt" | Neuer Verein oder ungewohnte Schreibweise. In `venues.json` unter `vereine` ergänzen, Schreibweise egal, danach einmal `python geo_holen.py`. Steht auf esrw.de gar kein Ort, kann das Skript auch keinen finden. |
| Test schlägt fehl mit „alle Hallen haben Koordinaten" | Neue Halle ohne Koordinaten. `python geo_holen.py` holt nur die fehlenden nach. |
| Statistik zeigt wenig an | Das Archiv sammelt erst ab dem ersten Lauf. Achte darauf, dass `historie.json` mit im Repository liegt und nicht in `.gitignore` steht. |
| Jemand taucht doppelt in der Liste auf | Auf esrw.de zwei Schreibweisen, die zu weit auseinanderliegen (z.B. Tippfehler im Nachnamen). Gleiche Namensbestandteile werden automatisch zusammengefasst, echte Abweichungen nicht. |
| Termine erscheinen, aber ohne Erinnerung | Beim Abonnieren stand „Alarme entfernen" auf An. Abo löschen und neu anlegen. |
| Neue Einteilung ist auf der Seite, aber nicht im Handy | iOS aktualisiert Abos träge. Im Kalender einmal nach unten ziehen, oder das Intervall wie in Schritt 5 herabsetzen. |
