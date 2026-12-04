# Konzept: Saisons erkennen, speichern und behandeln

Stand Fassung 339 (04.12.2026). **Umgesetzt in Fassung 339**, mit diesen
Abweichungen vom Plan unten:

* `gebuehren.json` bleibt eine Ordnung. Je Saison gibt es stattdessen
  Zeilen in `gebuehren_saetze` (v74). Beim Saisonwechsel friert die App die
  alte Saison ein: eine Zeile je Satz, `von = "Saisonwechsel"`. Danach darf
  die Datei die neue Ordnung tragen.
* Eine neue Saison erbt nichts von selbst. Der Betreiber übernimmt unter
  Admin → Saisonwechsel: Gebühren, Antrittsstärken, Spielzeiten,
  Einsatzklassen (`saison_b` wird `saison_a`) und die Abo-Saison. Was für
  die neue Saison schon eingetragen ist, bleibt.
* Die „laufende Saison“ fällt nur von Juli bis Oktober auf die Vorsaison
  zurück, solange es in der neuen weder ein Spiel gibt noch eines geplant ist.
* Die Bestimmungen bleiben eine Datei.
* Spätestens am 1. Oktober wird auch ohne erkannte neue Saison eingefroren.

Was folgt, ist der ursprüngliche Plan.

## Was es heute schon gibt

| Teil | Wie | Wo |
|---|---|---|
| Saisongrenze | fest 1. Juli, rein aus dem Datum | `saison_von()` (Python), `archivSaisonAus()` / `saisonAus()` (JS) |
| Abgelaufene Saisons | beim ersten Lauf nach dem 1. Juli eingefroren | `docs/archiv/<saison>.json(.bin)`, `archiv/index.json` |
| Spiele in der DB | Spalte `saison` | `spiele_archiv` |
| Statistik | Zahl je Saison, Vergleich zur Vorsaison am selben Tag | `je_saison`, `vorsaison_bis_heute` |
| Antrittsstärken | schon je Saison | `antrittsstaerken (saison, liga)` |
| Abo | eine Saison je Konto | `abo.saison`, `abo_einstellungen.saison` |
| Gebühren | **eine** Ordnung, „Stand Saison 2026/27“; Vorjahresspiele werden nicht mehr als „falsch“ markiert | `gebuehren.json`, `gebuehren_saetze` |

## Wo es beim nächsten Wechsel klemmt

1. **Gebühren nur für eine Saison.** Ändert der ESRW zum 1. Juli die
   Sätze und trägt man `gebuehren.json` um, schlägt die App für ein
   *nachgetragenes* Spiel der alten Saison den **neuen** Satz vor
   (`sollBetrag()` fragt nicht nach der Saison). Die Abweichungen in
   `gebuehren_saetze` hängen an keiner Saison und gelten dann für beide.
   Die Spielseite bekommt ihre Gebühr aus der Pipeline – dasselbe Problem.
2. **Juli und August zeigen eine leere Saison.** Ab 1. Juli ist
   `daten.saison` schon „2027/28“ mit 0 Spielen: Kachel „Saison“,
   Saisonziel und der Saison-Rückblick erzählen dann von nichts, gerade
   wenn man zurückschauen will. (Die neue Sommerpausen-Karte blendet den
   Rückblick deshalb ab Juli aus – das ist eine Krücke.)
3. **Einfrieren ohne Schonfrist.** Am 1. Juli wandert die ganze Saison in
   die Datei. Was danach noch nachgetragen oder zusammengeführt wird,
   geht zwar durch (`zusammen_fuer`), aber jede Korrektur schreibt die
   ganze verschlüsselte Saisondatei neu.
4. **`einsatz_klassen` hat Spalten `saison_a` / `saison_b`.** Jedes Jahr
   müsste man die Bedeutung der Spalten verschieben – das geht schief.
5. **Spielzeiten und Bestimmungen** tragen nur einen Stand („Saison
   2026/27“). Nach dem Wechsel zeigt die Regelseite für alte Spiele die
   neuen Regeln, ohne es zu sagen.
6. **Niemand merkt den Wechsel.** Kein Hinweis an den Betreiber, dass
   Gebühren, Spielzeiten, Antrittsstärken und Abo-Saison umzustellen sind.

## Vorschlag

### A. Eine Saison ist eine Zeile (Schema v73)

```sql
create table public.saisons (
  saison        text primary key,        -- "2027/28"
  beginn        date not null,           -- 2027-07-01
  ende          date not null,           -- 2028-06-30
  erstes_spiel  timestamptz,             -- von der Pipeline gesetzt
  letztes_spiel timestamptz,
  eingefroren   timestamptz,             -- wann die Datei geschrieben wurde
  notiz         text
);
-- lesen: alle Angemeldeten; schreiben: Betreiber + Workflow (service_role)
```

Die Grenze bleibt der 1. Juli – das trifft Vorbereitungsspiele im August
und Sommerturniere im Juni richtig. Die Tabelle macht sie nur *sichtbar*
und hält fest, was die Pipeline gesehen hat.

**Erkennen:** Die Pipeline legt die Zeile an, sobald das erste Spiel mit
`saison_von(beginn) == neu` im Datenfenster auftaucht (nicht stur am
1. Juli). Dann:
* Push an den Betreiber: „Neue Saison 2027/28 erkannt – erstes Spiel am …“
* in „Was ansteht“ eine Checkliste **Saisonwechsel**: Gebührenordnung
  2027/28 hinterlegt? Spielzeiten? Antrittsstärken? Einsatzklassen?
  Abo-Saison umgestellt? Jede Zeile hakt sich selbst ab, sobald die Daten
  für die neue Saison da sind.

### B. Saisonabhängiges trägt die Saison

| Was | Heute | Neu |
|---|---|---|
| Gebührenordnung | `gebuehren.json` | `gebuehren.json` bekommt `"saisons": {"2026/27": {…}, "2027/28": {…}}`; die alte Form bleibt als Rückfall lesbar |
| Abweichungen | `gebuehren_saetze (pfad)` | Spalte `saison`, Schlüssel `(saison, pfad)`; bestehende Zeilen bekommen „2026/27“ |
| Spielzeiten, Bestimmungen | ein Stand | je Saison ein Block, wie die Gebühren |
| Einsatzklassen | `saison_a`, `saison_b` | `(was, saison)` wie `antrittsstaerken` – Daten werden einmal umgeschichtet |

Regel überall: **ein Spiel wird nach der Ordnung seiner Saison
gerechnet**, nicht nach der neuesten. `sollBetrag(sp)` und
`grundgebuehr(sp)` holen die Ordnung über `saisonAus(sp.beginn)`; fehlt
die Saison, gilt die nächstältere (und die App sagt das am Betrag).

### C. Die App kennt zwei Saisons

* **laufende Saison** = die, in der das *nächste* eigene Spiel liegt,
  sonst die des letzten Spiels. Bis das erste Spiel der neuen Saison
  kommt, bleibt also 2026/27 „laufend“ – auch im Juli und August.
* Statistikkacheln, Saisonziel, Rückblick und Sommerpause benutzen diese
  Saison. `rueckblickStory(p, saison)` bekommt die Saison als Parameter
  und liest die Zahlen aus `je_saison` statt aus `s.saison`.
* In der Statistik eine Saisonwahl (‹ 2025/26 · 2026/27 ›) für alles, was
  sich je Saison zählen lässt.
* Abrechnung: die Saisonwahl gibt es schon; dazu eine Zeile „Saison
  2026/27 abgeschlossen?“, sobald die neue läuft und noch Spiele offen
  sind.

### D. Einfrieren mit Schonfrist

Eingefroren wird erst, wenn die neue Saison erkannt ist **und** das
letzte Spiel der alten 30 Tage zurückliegt. Danach steht `eingefroren`
in `saisons`, und Korrekturen an alten Spielen gehen nur noch über
`spiel_korrekturen` (wie heute), nicht mehr über die Arbeitsdatei.

### E. Reihenfolge

1. v73 `saisons` + Erkennung in der Pipeline + Push + Checkliste in „Was
   ansteht“ – klein, sofort nützlich.
2. Gebühren je Saison (Datei + `gebuehren_saetze.saison`) mit Tests im
   Abrechnungstest: Spiel 2026/27 nach alter Ordnung, Spiel 2027/28 nach
   neuer, Abweichung gilt nur in ihrer Saison. **Vor dem 1. Juli 2027
   fertig**, sonst rechnet die App falsch, sobald die Ordnung umgetragen
   wird.
3. „Laufende Saison“ in der App (Statistik, Rückblick, Saisonziel).
4. Einfrieren mit Schonfrist.
5. `einsatz_klassen` umbauen, Spielzeiten und Bestimmungen je Saison.

Jeder Schritt bekommt Testzeilen: `saison_von` an der Grenze (30.06. 23:59
/ 01.07. 00:00, Zeitzone Berlin), Gebühr je Saison, laufende Saison im
Juli ohne neues Spiel.
