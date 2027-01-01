/* Regressionstest fuer den Spielplan.
 *
 *     node tests/test_spielplan.js
 *
 * Kein Framework. Rueckgabewert ungleich 0, wenn etwas nicht stimmt -
 * genau wie tests/test_esrw.py und tests/test_abrechnung.js.
 *
 * Geprueft wird das, was im Browser rechnet: docs/app.js wird mit der
 * Browser-Attrappe in Node geladen und ueber window.ESRW.pruefstand
 * angesprochen.
 *
 * Der Anlass steht am Anfang: der Spielschluessel war dreimal falsch -
 * im Archiv (Fassung 200), in archiv.json (191) und im Doppelt-Finder
 * (189), jedesmal dieselbe Verwechslung bei einem verlegten Spiel.
 * Geprueft wurde er bis hierher nur ueber den Quelltext oder von Hand
 * im Browser; was die Funktion wirklich zurueckgibt, stand nirgends.
 *
 * Alles hier rechnet relativ zu heute, damit der Test an jedem Tag
 * laeuft und nicht im naechsten Januar rot wird.
 */
"use strict";

var path = require("path");

var HIER = __dirname;
var WURZEL = path.dirname(HIER);

require(path.join(HIER, "attrappe_browser.js"));
require(path.join(WURZEL, "docs", "app.js"));

var P = window.ESRW.pruefstand;

var fehler = [];

function pruefe(bedingung, beschreibung, zusatz) {
  if (bedingung) {
    console.log("  ok   " + beschreibung);
  } else {
    console.log("  FEHL " + beschreibung + (zusatz ? "   " + zusatz : ""));
    fehler.push(beschreibung);
  }
}
function gleich(ist, soll, beschreibung) {
  pruefe(ist === soll, beschreibung, "ist " + JSON.stringify(ist) + ", soll " + JSON.stringify(soll));
}

// Ein Tag ab heute - dieselbe Rechnung wie in zeitraum() und
// tagTitel(), damit der Vergleich nicht an der Sommerzeit scheitert.
function tagePlus(n, stunde) {
  var d = new Date();
  d.setHours(stunde === undefined ? 12 : stunde, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}


// ---------------------------------------------------- Spielschluessel

console.log("\nSpielschluessel");

gleich(P.kennungVon({ beginn: "2026-10-25T17:00:00+02:00", paarung: "A - B" }),
       "2026-10-25T17:00:00+02:00|A - B",
       "ohne id: beginn und Paarung");

gleich(P.kennungVon({ id: "kennung-7", beginn: "2026-10-25T17:00:00+02:00", paarung: "A - B" }),
       "kennung-7",
       "mit id: die id gewinnt");

// Der Fall, der dreimal falsch war: die Registratur haelt die alte
// Kennung fest, waehrend beginn schon die neue Zeit traegt. Beide
// Fassungen desselben Spiels muessen denselben Schluessel ergeben -
// sonst steht es zweimal in der Liste.
var vorher = { id: "2026-10-25T08:30:00+02:00|U17: Heim - Gast",
               beginn: "2026-10-25T08:30:00+02:00", paarung: "U17: Heim - Gast" };
var verlegt = { id: "2026-10-25T08:30:00+02:00|U17: Heim - Gast",
                beginn: "2026-10-25T09:30:00+02:00", paarung: "U17: Heim - Gast" };
gleich(P.kennungVon(verlegt), P.kennungVon(vorher),
       "verlegtes Spiel behaelt seinen Schluessel");
pruefe(P.kennungVon(verlegt) !== verlegt.beginn + "|" + verlegt.paarung,
       "und zwar nicht den aus der neuen Zeit");

// Eine leere id ist keine id - sonst wird aus "" ein Schluessel, den
// alle Spiele ohne Kennung teilen.
gleich(P.kennungVon({ id: "", beginn: "2026-10-25T17:00:00+02:00", paarung: "A - B" }),
       "2026-10-25T17:00:00+02:00|A - B",
       "leere id faellt auf beginn und Paarung zurueck");


// ------------------------------------------------- Ausgeblendete Spiele

console.log("\nAusgeblendete Spiele");

P.setze({ korrekturen: { "kennung-7": { geloescht: true },
                         "kennung-8": { beginn: "2026-10-25T10:00:00+02:00" } } });

pruefe(P.istAusgeblendet("kennung-7"), "ausdruecklich geloescht");
pruefe(!P.istAusgeblendet("kennung-8"), "nur verlegt ist nicht geloescht");
pruefe(!P.istAusgeblendet("gibt-es-nicht"), "unbekannt ist nicht geloescht");
pruefe(P.istGeloescht({ id: "kennung-7" }), "istGeloescht geht ueber den Schluessel");
pruefe(!P.istGeloescht({ beginn: "2026-10-25T17:00:00+02:00", paarung: "A - B" }),
       "und laesst ein unbekanntes Spiel stehen");

P.setze({ korrekturen: {} });


// --------------------------------------------------- Archiv sammeln

console.log("\nArchiv: vier Quellen, ein Spiel");

// Dasselbe Spiel, wie es aus den vier Quellen kommt. Es wurde von 8:30
// auf 9:30 verlegt: die Registratur haelt die alte Kennung fest,
// waehrend beginn schon die neue Zeit traegt. Genau hier stand es
// dreimal zweimal in der Liste (Fassungen 189, 191, 200).
var KENNUNG = "2026-10-25T08:30:00+02:00|U17: Heim - Gast";
var NEU = "2026-10-25T09:30:00+02:00";

function ausDatenfenster() {
  return { id: KENNUNG, beginn: NEU, liga: "U17", paarung: "U17: Heim - Gast",
           halle: "Eishalle", system: 2,
           besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] };
}
function ausArchivJson() {
  // So steht es in archiv.json: eigene Zeile je Person, mit id.
  return { id: KENNUNG, beginn: NEU, liga: "U17", paarung: "U17: Heim - Gast",
           halle: "Eishalle", system: 2, rolle: "SR", saison: "2026/27" };
}

var karte = {};
var d1 = ausDatenfenster();
P.archivMerge(karte, { kennung: P.kennungVon(d1), beginn: d1.beginn, liga: d1.liga,
                       paarung: d1.paarung, halle: d1.halle, system: d1.system,
                       besetzung: d1.besetzung });
var a1 = ausArchivJson();
P.archivMerge(karte, { kennung: P.kennungVon(a1), beginn: a1.beginn, liga: a1.liga,
                       paarung: a1.paarung, halle: a1.halle, system: a1.system,
                       besetzung: [{ name: "Ich", slug: "ich", rolle: a1.rolle }],
                       saison: a1.saison });
// Die Datenbank liefert die Kennung fertig mit.
P.archivMerge(karte, { kennung: KENNUNG, beginn: NEU, liga: "U17",
                       paarung: "U17: Heim - Gast", halle: "Eishalle", system: 2,
                       besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }],
                       saison: "2026/27" });

gleich(Object.keys(karte).length, 1,
       "verlegtes Spiel aus drei Quellen bleibt eine Zeile");
gleich(Object.keys(karte)[0], KENNUNG, "und zwar unter der alten Kennung");

// Hier steht die eine Haelfte: dass dieselbe Kennung zu einer Zeile
// wird. Die andere - dass jede Quelle in app.js auch wirklich
// kennungVon() fragt, statt die Formel abzuschreiben - steht in
// test_esrw.py unter test_spielschluessel(). Gemessen: dieser Test
// hier bleibt gruen, wenn man die Archivschleife auf die alte,
// fehlerhafte Formel zurueckdreht; der dort faellt dann um. Beide
// zusammen decken den Fall, keiner allein.

// Zwei verschiedene Spiele bleiben zwei - sonst waere die Pruefung
// oben auch gruen, wenn alles in einen Topf faellt.
P.archivMerge(karte, { kennung: "ein-anderes", beginn: "2026-10-26T17:00:00+02:00",
                       liga: "BL", paarung: "A - B", halle: "Halle 2", system: 2,
                       besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
gleich(Object.keys(karte).length, 2, "zwei verschiedene Spiele bleiben zwei");

// Ohne Kennung wird nichts eingetragen - sonst sammelten sich alle
// Spiele ohne Schluessel unter "undefined".
var vorher2 = Object.keys(karte).length;
P.archivMerge(karte, { beginn: "2026-10-27T17:00:00+02:00", paarung: "Ohne - Schluessel" });
gleich(Object.keys(karte).length, vorher2, "ohne Kennung kein Eintrag");

// Die eingefrorene Saison ist die Ausnahme: dort stehen die Zeilen als
// Feldliste auf der Platte, eine Kennung gibt es nicht. Der Schluessel
// entsteht aus beginn und Paarung - und muss dasselbe Spiel treffen.
var eingefroren = {};
P.archivMerge(eingefroren, { kennung: "2025-11-02T18:00:00+01:00|Alt - Neu",
                             beginn: "2025-11-02T18:00:00+01:00", liga: "BL",
                             paarung: "Alt - Neu", halle: "Alte Halle", system: 2,
                             besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }],
                             saison: "2025/26" });
gleich(Object.keys(eingefroren).length, 1, "eingefrorene Saison traegt ihren Schluessel selbst");

// Spaetere Quellen fuellen Luecken, ueberschreiben aber nichts, was
// schon dasteht - sonst loescht eine duenne Archivzeile die Besetzung.
var fuellen = {};
P.archivMerge(fuellen, { kennung: "k", beginn: NEU, liga: "U17", paarung: "A - B",
                         halle: "Eishalle", system: 2,
                         besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivMerge(fuellen, { kennung: "k", beginn: NEU, saison: "2026/27" });
gleich(fuellen.k.besetzung.length, 1, "eine Zeile ohne Gespann loescht keines");
gleich(fuellen.k.halle, "Eishalle", "und keine Halle");
gleich(fuellen.k.saison, "2026/27", "die Saison kommt dazu");

// Die Saison wird aus dem Datum erschlossen, wenn keine dabeisteht.
gleich(P.archivSaisonAus("2026-10-25T17:00:00+02:00"), "2026/27", "Oktober gehoert zur neuen Saison");
gleich(P.archivSaisonAus("2026-03-15T17:00:00+01:00"), "2025/26", "Maerz noch zur alten");
gleich(P.archivSaisonAus("2026-07-01T17:00:00+02:00"), "2026/27", "Juli ist der Schnitt");

// Ausgeblendete Spiele fliegen heraus, und zwar ueber die Kennung -
// das Archiv kommt aus Dateien, die von der Korrektur nichts wissen.
P.setze({ korrekturen: { "weg": { geloescht: true } } });
var mitWeg = {};
P.archivMerge(mitWeg, { kennung: "weg", beginn: NEU, paarung: "Geloescht - X",
                        besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivMerge(mitWeg, { kennung: "bleibt", beginn: NEU, paarung: "Bleibt - X",
                        besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivKorrigieren(mitWeg, "ich", true);
pruefe(!mitWeg.weg, "ausgeblendetes Spiel faellt aus dem Archiv");
pruefe(!!mitWeg.bleibt, "das andere bleibt");
P.setze({ korrekturen: {} });


// Abgesagte Spiele: im Archiv steht, was gespielt wurde. Bis Fassung
// 277 fragte niemand danach.
P.setze({ korrekturen: { "ab": { abgesagt: true } } });
gleich(P.istAbgesagt("ab"), true, "Absage wird an der Kennung erkannt");
gleich(P.istAbgesagt("anders"), false, "ohne Korrektur keine Absage");
var mitAbsage = {};
P.archivMerge(mitAbsage, { kennung: "ab", beginn: NEU, paarung: "Abgesagt - X",
                           besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivMerge(mitAbsage, { kennung: "da", beginn: NEU, paarung: "Gespielt - X",
                           besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivKorrigieren(mitAbsage, "ich", true);
pruefe(!mitAbsage.ab, "abgesagtes Spiel faellt aus dem Archiv");
pruefe(!!mitAbsage.da, "das gespielte bleibt");
P.setze({ korrekturen: {} });

// Verlegte Spiele: dieselbe Begegnung am selben Kalendertag ist ein
// Spiel. Im Archiv vom 23.09. stand das neunmal doppelt, etwa
// "RL FS" am 18.09. um 19:30 und um 20:00.
console.log("\nVerlegte Spiele (doppelteAuflosen)");
function spV(k, beginn, paarung, extra) {
  var o = { kennung: k, beginn: beginn, paarung: paarung };
  Object.keys(extra || {}).forEach(function (x) { o[x] = extra[x]; });
  return o;
}
var nachRang = function (s) { return { fest: false, rang: [s.r || 0] }; };
var raus = P.doppelteAuflosen([
  spV("alt", "2026-09-18T19:30:00+02:00", "Moskitos - Kobras", { r: 1 }),
  spV("neu", "2026-09-18T20:00:00+02:00", "Moskitos - Kobras", { r: 2 })
], nachRang);
gleich(raus.length, 1, "gleiche Begegnung, gleicher Tag: ein Spiel");
gleich(raus[0] && raus[0].kennung, "neu", "der hoehere Rang bleibt");

raus = P.doppelteAuflosen([
  spV("sa", "2026-09-19T12:00:00+02:00", "EHC - KEV"),
  spV("so", "2026-09-20T12:00:00+02:00", "EHC - KEV")
], nachRang);
gleich(raus.length, 2, "Samstag und Sonntag gegen denselben Gegner sind zwei Spiele");

raus = P.doppelteAuflosen([
  spV("a", "2026-09-18T19:30:00+02:00", "Moskitos  –  Kobras"),
  spV("b", "2026-09-18T20:00:00+02:00", "moskitos - kobras")
], nachRang);
gleich(raus.length, 1, "Schreibweise von Strich und Leerzeichen trennt nicht");

raus = P.doppelteAuflosen([
  spV("x", "2026-09-18T19:30:00+02:00", "A - B", { r: 1 }),
  spV("y", "2026-09-18T20:00:00+02:00", "A - B", { r: 2 })
], function (s) { return { fest: s.kennung === "x", rang: [s.r] }; });
gleich(raus.length, 2, "was fest ist (schon abgerechnet), bleibt immer");

raus = P.doppelteAuflosen([
  spV("p1", "2026-09-18T19:30:00+02:00", "A - B", { privat: true }),
  spV("p2", "2026-09-18T20:00:00+02:00", "A - B", { privat: true })
], nachRang);
gleich(raus.length, 2, "selbst eingetragene Spiele werden nie zusammengelegt");

// Im Archiv selbst: die Fassung mit Halle bleibt
var verlegt = {};
P.archivMerge(verlegt, { kennung: "ohne", beginn: "2026-09-13T09:15:00+02:00", paarung: "DA - X",
                         halle: "", besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivMerge(verlegt, { kennung: "mit", beginn: "2026-09-13T09:15:00+02:00", paarung: "DA - X",
                         halle: "Eissportzentrum", besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }] });
P.archivKorrigieren(verlegt, "ich", true);
gleich(Object.keys(verlegt).join(","), "mit", "im Archiv bleibt die Fassung mit Halle");


// ------------------------------------------------- Eigene Saisonliste

console.log("\nEigene Saisonliste (saisonZeilen)");

// Die Form der eingefrorenen Dateien: [beginn, liga, paarung, halle,
// [[name, slug, rolle], ...]]
function gefroren(beginn, paarung, slug, rolle) {
  return [beginn, "U17", paarung, "Halle A", [["Ich", slug, rolle || "SR"]]];
}
var LAUFEND = { personen: { ich: [
  { id: "l1", saison: "2026/27", beginn: "2026-10-25T17:00:00+02:00", liga: "U17", paarung: "A - B", halle: "Halle A", rolle: "SR", system: 1 },
  { id: "l2", saison: "2026/27", beginn: "2026-10-20T17:00:00+02:00", liga: "U17", paarung: "C - D", halle: "Halle B", rolle: "2. SR", system: 2 }
] }, dateien: { "2025/26": "archiv/2025-26.json" } };
var ALT_SAISON = [{ saison: "2025/26", daten: { spiele: [
  gefroren("2026-02-10T18:00:00+01:00", "E - F", "ich"),
  gefroren("2026-01-15T18:00:00+01:00", "G - H", "ich", "2. SR"),
  gefroren("2026-01-10T18:00:00+01:00", "Fremd - Spiel", "andere")
] } }];

P.setze({ korrekturen: {} });
var alleZeilen = P.saisonZeilen(LAUFEND, ALT_SAISON, "ich");
gleich(alleZeilen.length, 4, "beide Saisons zusammen, fremdes Spiel nicht dabei");
gleich(alleZeilen[0].paarung, "A - B", "neuestes zuerst");
gleich(alleZeilen[3].paarung, "G - H", "aeltestes zuletzt");
gleich(alleZeilen[2].saison, "2025/26", "die eingefrorene Saison steht dabei");
gleich(alleZeilen[3].rolle, "2. SR", "die Rolle kommt aus der eingefrorenen Zeile");

// Der gemeldete Fehler, eine Saison weiter: ausgeblendet gilt auch
// dort. Die Kennung einer eingefrorenen Zeile ist beginn|paarung.
P.setze({ korrekturen: { "2026-02-10T18:00:00+01:00|E - F": { geloescht: true } } });
var ohneAlt = P.saisonZeilen(LAUFEND, ALT_SAISON, "ich");
gleich(ohneAlt.length, 3, "ausgeblendet faellt auch aus einer eingefrorenen Saison");
pruefe(!ohneAlt.some(function (z) { return z.paarung === "E - F"; }), "und zwar genau dieses");

// Abgegeben: der Betreiber hat das Gespann geaendert, ich bin nicht
// mehr dabei - auch in einer alten Saison nicht mehr sichtbar.
P.setze({ korrekturen: { "2026-01-15T18:00:00+01:00|G - H": { besetzung: [{ name: "Kollege", slug: "kollege", rolle: "SR" }] } } });
var abgegeben = P.saisonZeilen(LAUFEND, ALT_SAISON, "ich");
gleich(abgegeben.length, 3, "abgegebenes Spiel faellt auch aus einer eingefrorenen Saison");
pruefe(!abgegeben.some(function (z) { return z.paarung === "G - H"; }), "und zwar genau dieses");

// Dasselbe fuer die laufende Saison - das ist die Regression zu 216.
P.setze({ korrekturen: { "l1": { besetzung: [{ name: "Kollege", slug: "kollege", rolle: "SR" }] } } });
var abgegebenJetzt = P.saisonZeilen(LAUFEND, ALT_SAISON, "ich");
pruefe(!abgegebenJetzt.some(function (z) { return z.paarung === "A - B"; }), "abgegeben in der laufenden Saison faellt auch heraus");

// Wer dazukommt, behaelt sein Spiel - gespannGehoert() sagt true.
P.setze({ korrekturen: { "l2": { besetzung: [{ name: "Ich", slug: "ich", rolle: "SR" }, { name: "Kollege", slug: "kollege", rolle: "2. SR" }] } } });
var dazu = P.saisonZeilen(LAUFEND, ALT_SAISON, "ich");
var l2 = dazu.filter(function (z) { return z.paarung === "C - D"; })[0];
pruefe(!!l2, "wer im korrigierten Gespann steht, behaelt das Spiel");
gleich(l2.rolle, "SR", "und bekommt die Rolle aus der Korrektur");
gleich(l2.system, 2, "das System kommt aus der Korrektur");

// Die Zeilen aus archiv.json gehoeren dem Cache fuer die ganze
// Sitzung - eine Korrektur daran duerfte nicht hineinschreiben.
gleich(LAUFEND.personen.ich[1].rolle, "2. SR", "archivDaten bleibt unberuehrt");

// Dieselbe Kennung aus zwei Quellen ist eine Zeile, und die spaetere
// Fassung gewinnt - so sieht eine Verlegung aus.
P.setze({ korrekturen: {} });
var verlegt = { personen: { ich: [
  { id: "v", saison: "2026/27", beginn: "2026-10-25T17:00:00+02:00", paarung: "A - B", rolle: "SR" },
  { id: "v", saison: "2026/27", beginn: "2026-10-28T19:30:00+01:00", paarung: "A - B", rolle: "SR" }
] } };
var einmal = P.saisonZeilen(verlegt, [], "ich");
gleich(einmal.length, 1, "zwei Zeilen derselben Kennung sind eine");
gleich(einmal[0].beginn, "2026-10-28T19:30:00+01:00", "die spaetere Fassung gewinnt");

// Eine Datei, die nicht kam, darf die Liste nicht abbrechen.
var kaputt = P.saisonZeilen(LAUFEND, [{ saison: "2025/26", daten: null }], "ich");
gleich(kaputt.length, 2, "fehlende Archivdatei laesst die laufende Saison stehen");
gleich(P.saisonZeilen(null, null, "ich").length, 0, "ohne alles eine leere Liste");
gleich(P.saisonZeilen(LAUFEND, ALT_SAISON, "niemand").length, 0, "wer nirgends vorkommt, hat nichts");

P.setze({ korrekturen: {} });


// ------------------------------------------------------- Zeitraeume

console.log("\nZeitraeume im Spielplan");

gleich(P.zeitraum(tagePlus(0))[0], "heute", "heute");
(function () {
  // Heute-Linie (2.11): genau einmal, zwischen dem letzten gespielten und dem ersten kommenden Spiel
  var t = function (x) { return { beginn: x }; }, j = new Date("2026-12-30T16:00:00");
  gleich(P.linieText(t("2026-12-30T14:00:00"), t("2026-12-30T19:00:00"), j), "Jetzt", "Linie mitten im Spieltag");
  gleich(P.linieText(t("2026-12-28T14:00:00"), t("2026-12-30T19:00:00"), j), "Jetzt", "Linie vor dem Spiel heute Abend");
  gleich(P.linieText(t("2026-12-28T14:00:00"), t("2027-01-02T19:00:00"), j), "Heute, " + P.datumKurz(j), "Linie zwischen zwei Tagen");
  gleich(P.linieText(t("2026-12-27T14:00:00"), t("2026-12-28T19:00:00"), j), null, "keine Linie zwischen zwei gespielten");
  gleich(P.linieText(t("2027-01-02T14:00:00"), t("2027-01-03T19:00:00"), j), null, "keine Linie zwischen zwei kommenden");
  gleich(P.linieText(undefined, t("2027-01-03T19:00:00"), j), null, "keine Linie vor dem ersten Spiel der Liste");
})();
gleich(P.zeitraum(tagePlus(0))[1], "Heute", "und heisst so");
gleich(P.zeitraum(tagePlus(1))[0], "morgen", "morgen");
gleich(P.zeitraum(tagePlus(-1))[0], "war", "gestern ist vergangen");
gleich(P.zeitraum(tagePlus(-40))[0], "war", "lange her ist auch vergangen");

// Alles ab uebermorgen haengt vom Wochentag ab. Statt einen Kalender
// nachzubauen wird geprueft, was unabhaengig davon gelten muss.
var heuteTag = new Date(); heuteTag.setHours(0, 0, 0, 0);
var bisSo = 6 - ((heuteTag.getDay() + 6) % 7);

if (bisSo >= 2) {
  var inDerWoche = P.zeitraum(tagePlus(2))[0];
  pruefe(inDerWoche === "we" || inDerWoche === "woche",
         "uebermorgen liegt noch in dieser Woche", "ist " + inDerWoche);
}
gleich(P.zeitraum(tagePlus(bisSo + 3))[0], "naechste", "drei Tage nach Sonntag: naechste Woche");
pruefe(P.zeitraum(tagePlus(bisSo + 40))[0].indexOf("m") === 0,
       "weiter weg: nach Monat gruppiert", P.zeitraum(tagePlus(bisSo + 40))[0]);

// Ein Wochenendtag in dieser Woche gehoert unter "Dieses Wochenende".
for (var i = 2; i <= bisSo; i++) {
  var d = tagePlus(i);
  if (d.getDay() === 0 || d.getDay() === 6) {
    gleich(P.zeitraum(d)[0], "we", "Samstag oder Sonntag dieser Woche");
    break;
  }
}

// Zwei Spiele am selben Tag gehoeren in dieselbe Gruppe - sonst
// bekaeme jedes seinen eigenen Kopf.
gleich(P.zeitraum(tagePlus(1, 9))[0], P.zeitraum(tagePlus(1, 21))[0],
       "frueh und spaet am selben Tag: eine Gruppe");


// --------------------------------------------------------- Tagestitel

console.log("\nTagestitel");

gleich(P.tagTitel(tagePlus(0))[0], "Heute", "heute");
pruefe(P.tagTitel(tagePlus(0))[2] === true, "und ist als heute markiert");
gleich(P.tagTitel(tagePlus(1))[0], "Morgen", "morgen");
gleich(P.tagTitel(tagePlus(-1))[0], "Gestern", "gestern");
pruefe(P.tagTitel(tagePlus(1))[2] === false, "morgen ist nicht heute");
pruefe(/\d{2}\.\d{2}\.\d{4}/.test(P.tagTitel(tagePlus(0))[1]),
       "das Datum steht daneben", P.tagTitel(tagePlus(0))[1]);
pruefe(P.tagTitel(tagePlus(10))[1] === "",
       "ein ferner Tag traegt seinen Namen vorn, nicht doppelt");


// ------------------------------------------------------- Ligagruppen

console.log("\nLigagruppen");

gleich(P.ligaGruppe("U13 FS"), "U13", "Jugend mit Zusatz");
gleich(P.ligaGruppe("U7"), "U7", "einstellige Jugend");
gleich(P.ligaGruppe("u 17 RLA"), "U17", "klein geschrieben, mit Leerzeichen");
gleich(P.ligaGruppe("Frauen BZL"), "Frauen", "Frauen");
gleich(P.ligaGruppe("DFEL"), "Frauen", "DFEL zaehlt zu den Frauen");
gleich(P.ligaGruppe("Damen LL"), "Frauen", "Damen auch");
gleich(P.ligaGruppe("BL FS"), "BL", "Erwachsene: das erste Wort");
gleich(P.ligaGruppe("RLA: Heim - Gast"), "RLA", "Doppelpunkt trennt wie ein Leerzeichen");
gleich(P.ligaGruppe(""), "?", "ohne Liga");
gleich(P.ligaGruppe(null), "?", "null faellt nicht um");

// U13 und U13 FS sind dieselbe Gruppe - sonst stehen im Filter zwei
// Chips fuer dieselbe Jugend.
gleich(P.ligaGruppe("U13"), P.ligaGruppe("U13 FS"), "mit und ohne Zusatz: eine Gruppe");


// ----------------------------------------------------------- Suchtext

console.log("\nSuchtext");

gleich(P.ohneZeichen("Düsseldorfer EG"), "dusseldorfer eg", "Umlaut faellt weg");
gleich(P.ausgeschrieben("Düsseldorfer EG"), "duesseldorfer eg", "Umlaut wird ausgeschrieben");
gleich(P.ohneZeichen("Löwen Frankfurt"), "lowen frankfurt", "oe ohne Zeichen");
gleich(P.ausgeschrieben("Löwen Frankfurt"), "loewen frankfurt", "oe ausgeschrieben");
gleich(P.ohneZeichen("Straßenheim"), "strassenheim", "scharfes s wird ss");
gleich(P.ausgeschrieben("Straßenheim"), "strassenheim", "auch ausgeschrieben");
gleich(P.ohneZeichen("Krefelder EV – Löwen"), "krefelder ev lowen", "Gedankenstrich faellt weg");
gleich(P.ohneZeichen(null), "", "null gibt leer");

// Wer "duesseldorf" tippt und wer "dusseldorf" tippt, muss dasselbe
// Spiel finden - deshalb stehen beide Schreibungen im Suchtext.
var text = P.suchtextVon("Düsseldorfer EG");
pruefe(text.indexOf("dusseldorfer") >= 0, "Suchtext enthaelt die Form ohne Umlaut");
pruefe(text.indexOf("duesseldorfer") >= 0, "und die ausgeschriebene");


// ------------------------------------------------------ Naechstes Spiel

console.log("\nDein naechstes Spiel");

// Nach Beginn sortiert, so wie korrekturenAnwenden() die Liste
// hinterlaesst. naechstesEigenes() nimmt das erste passende und
// verlaesst sich darauf - mit unsortierter Liste kaeme hier das
// spaetere Spiel heraus. Siehe die Pruefung weiter unten.
var meineSpiele = {
  spiele: [
    { id: "a", beginn: tagePlus(-2).toISOString(), paarung: "Vergangen - X",
      besetzung: [{ slug: "ich" }] },
    { id: "d", beginn: tagePlus(0, 23).toISOString(), paarung: "Fremd - X",
      besetzung: [{ slug: "jemand-anders" }] },
    { id: "c", beginn: tagePlus(1).toISOString(), paarung: "Meins frueher - X",
      besetzung: [{ slug: "ich" }] },
    { id: "b", beginn: tagePlus(3).toISOString(), paarung: "Meins spaeter - X",
      besetzung: [{ slug: "ich" }] }
  ]
};
P.setze({ daten: meineSpiele, profil: { slug: "ich" } });

var n = P.naechstesEigenes();
pruefe(!!n, "es gibt ein naechstes Spiel");
if (n) {
  gleich(n.id, "c", "und zwar das fruehere der beiden eigenen");
  pruefe(n.id !== "a", "nicht das vergangene");
  pruefe(n.id !== "d", "und nicht das fremde");
}

// Die Annahme ausdruecklich: die Funktion sortiert nicht selbst. Wer
// ihr eine unsortierte Liste gibt, bekommt das falsche Spiel. Im
// Betrieb sortiert korrekturenAnwenden() - wird das einmal entfernt,
// faellt es hier auf und nicht erst auf der Startseite.
P.setze({ daten: { spiele: meineSpiele.spiele.slice().reverse() } });
var unsortiert = P.naechstesEigenes();
pruefe(unsortiert && unsortiert.id === "b",
       "unsortiert liefert sie das falsche - sie verlaesst sich auf die Sortierung",
       unsortiert && unsortiert.id);

P.setze({ profil: null });
gleich(P.naechstesEigenes(), null, "ohne Profil kein eigenes Spiel");

P.setze({ profil: { slug: "niemand" } });
gleich(P.naechstesEigenes(), null, "wer nirgends eingeteilt ist, hat keins");

P.setze({ daten: { spiele: [] }, profil: { slug: "ich" } });
gleich(P.naechstesEigenes(), null, "ohne Spiele auch nicht");


// ------------------------------------------------------- Plan filtern

console.log("\nFilter im Spielplan");

// Ein kleiner Spielplan: je Fall genau ein unterscheidendes Merkmal.
function sp(o) {
  return {
    id: o.id, beginn: o.beginn, liga: o.liga || "BL FS",
    paarung: o.paarung || "Heim - Gast", halle: o.halle || "Halle A",
    vergangen: !!o.vergangen,
    besetzung: o.besetzung === undefined ? [{ name: "Ich", slug: "ich", rolle: "SR" }] : o.besetzung
  };
}
var PLAN = [
  sp({ id: "alt", beginn: tagePlus(-3).toISOString(), vergangen: true }),
  sp({ id: "meins", beginn: tagePlus(1, 19).toISOString(), liga: "U13 FS" }),
  sp({ id: "fremd", beginn: tagePlus(2, 10).toISOString(), liga: "Frauen BZL",
       halle: "Halle B", besetzung: [{ name: "Andere", slug: "andere", rolle: "SR" }] }),
  sp({ id: "offen", beginn: tagePlus(3, 20).toISOString(), liga: "U17 I",
       paarung: "Düsseldorfer EG - Krefelder EV", halle: "Halle C", besetzung: [] })
];
P.setze({ profil: { slug: "ich" } });

function ids(wahl) {
  return P.planFilter(PLAN, wahl).map(function (s) { return s.id; }).sort().join(",");
}

gleich(ids({}), "fremd,meins,offen", "ohne Kriterien: alles ausser dem Vergangenen");
gleich(ids({ mitVergangenen: true }), "alt,fremd,meins,offen", "mit Vergangenen: alle vier");
gleich(ids({ nurIch: true }), "meins", "nur meine: das fremde faellt weg");
gleich(ids({ nurOffen: true }), "offen", "nur unbesetzte");
gleich(ids({ hallen: ["Halle B", "Halle C"] }), "fremd,offen", "nach Hallen");
gleich(ids({ hallen: [] }), "", "leere Hallenliste zeigt nichts");

// Ligen kommen als Gruppen, nicht als voller Name
gleich(ids({ ligen: { U13: 1 } }), "meins", "eine Ligagruppe");
gleich(ids({ ligen: { U13: 1, U17: 1 } }), "meins,offen", "zwei Gruppen");
gleich(ids({ ligen: { Frauen: 1 } }), "fremd", "Frauen als Gruppe");
gleich(ids({ ligen: {} }), "", "leere Ligawahl zeigt nichts");

// Die Suche geht ueber Paarung, Liga, Halle und die Namen im Gespann
gleich(ids({ suche: P.ohneZeichen("Krefelder") }), "offen", "Suche in der Paarung");
gleich(ids({ suche: P.ohneZeichen("Halle B") }), "fremd", "Suche in der Halle");
gleich(ids({ suche: P.ohneZeichen("Andere") }), "fremd", "Suche im Gespann");
gleich(ids({ suche: P.ohneZeichen("gibtesnicht") }), "", "Suche ohne Treffer");

// Umlaute: wer "duesseldorf" tippt, muss "Düsseldorfer" finden - und
// wer "dusseldorf" tippt, auch. Das ist der Grund fuer die zwei
// Schreibungen in suchtextVon().
gleich(ids({ suche: P.ohneZeichen("duesseldorf") }), "offen", "Suche mit ausgeschriebenem Umlaut");
gleich(ids({ suche: P.ohneZeichen("dusseldorf") }), "offen", "und ohne");

// Mehrere Kriterien schraenken sich gegenseitig ein
gleich(ids({ nurIch: true, ligen: { U13: 1 } }), "meins", "meine und U13");
gleich(ids({ nurIch: true, ligen: { Frauen: 1 } }), "", "meine und Frauen: nichts");
gleich(ids({ nurOffen: true, hallen: ["Halle A"] }), "", "unbesetzt in Halle A: nichts");

// Die Schnellfilter nach Tageszeit
gleich(ids({ schnell: "abends" }), "meins,offen", "abends ab 18 Uhr");
gleich(ids({ schnell: "frueh" }), "fremd", "frueh bis 13 Uhr");

// Die Grenzen selbst. Ohne ein Spiel in der fraglichen Stunde bleibt
// der Test gruen, auch wenn die Grenze um eine Stunde verrutscht -
// gemessen, der Fall fiel bei der Mutationsprobe durch.
var GRENZEN = [
  sp({ id: "kurzVorAbend", beginn: tagePlus(1, 17).toISOString() }),
  sp({ id: "punktAbend", beginn: tagePlus(1, 18).toISOString() }),
  sp({ id: "kurzVorMittag", beginn: tagePlus(1, 12).toISOString() }),
  sp({ id: "punktMittag", beginn: tagePlus(1, 13).toISOString() })
];
function grenzIds(wahl) {
  return P.planFilter(GRENZEN, wahl).map(function (s) { return s.id; }).sort().join(",");
}
gleich(grenzIds({ schnell: "abends" }), "punktAbend", "abends: 18 Uhr ja, 17 Uhr nein");
gleich(grenzIds({ schnell: "frueh" }), "kurzVorMittag", "frueh: 12 Uhr ja, 13 Uhr nein");

// Ohne Profil greift "nur meine" nicht mehr - istMeins() kann dann
// niemanden erkennen, und die Liste bliebe leer statt vollstaendig.
P.setze({ profil: null });
gleich(ids({ nurIch: true }), "", "ohne Profil erkennt nur-meine niemanden");
P.setze({ profil: { slug: "ich" } });

// Leere Eingaben duerfen nicht umfallen
gleich(P.planFilter([], {}).length, 0, "leere Liste");
gleich(P.planFilter(null, {}).length, 0, "gar keine Liste");
// 2.13: was die Suche faende, der Filter aber verdeckt
(function () {
  function sp(id, paarung, war, liga) { return { id: id, paarung: paarung, liga: liga, halle: "Halle", vergangen: war, beginn: "2026-12-0" + id + "T19:00:00+01:00", besetzung: [] }; }
  var l = [sp(1, "Bären - Wölfe", true, "U15"), sp(2, "Bären - Füchse", true, "U17"), sp(3, "Bären - Luchse", false, "U15"), sp(4, "Dachse - Luchse", false, "U17")];
  function v(w) { var x = P.planVerdeckt(l, w); return x ? x.mehr + " " + x.art : "nichts"; }
  gleich(v({ suche: "baren" }), "2 vergangen", "verdeckt: nur Vergangenes");
  gleich(v({ suche: "baren", mitVergangenen: true }), "nichts", "verdeckt: alles zu sehen");
  gleich(v({ suche: "luchse", ligen: { U15: 1 } }), "1 filter", "verdeckt: vom Ligafilter");
  gleich(v({ suche: "baren", ligen: { U17: 1 } }), "3 beides", "verdeckt: Filter und Vergangenes");
  gleich(v({ suche: "" }), "nichts", "verdeckt: ohne Suche");
  function s(t, q) { return P.suchStellen(t, q).map(function (x) { return t.slice(x[0], x[1]); }).join("|"); }
  gleich(s("EC Bären – Wölfe", "baren"), "Bären", "markiert: Umlaut");
  gleich(s("EC Bären – Wölfe", "baeren"), "Bären", "markiert: ausgeschrieben");
  gleich(s("Straße 1, Straße 2", "strasse"), "Straße|Straße", "markiert: zweimal");
  gleich(s("EC Bären – Wölfe", "baren wolfe"), "Bären – Wölfe", "markiert: ueber den Strich");
  gleich(s("EC Bären", "b"), "", "markiert: ein Buchstabe reicht nicht");
})();


// ------------------------------------------------------ Anleitung

// Dieselbe Frage auf zwei Geraeten stellen. Die Kennung steht in
// navigator.userAgent, und die Attrappe laesst sie sich setzen.
var IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
var ANDROID_UA = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131";
function mitGeraetTour(kennung, fn) {
  var vorher = navigator.userAgent;
  Object.defineProperty(navigator, "userAgent", { value: kennung, configurable: true });
  try { return fn(); }
  finally { Object.defineProperty(navigator, "userAgent", { value: vorher, configurable: true }); }
}

console.log("\nAnleitung für den ersten Besuch");

// Wer zum ersten Mal hereinschaut, soll schnell verstehen, worum es
// geht - nicht alles lesen, was die App kann. Die ausfuehrliche
// Fassung steht unter Mehr -> Anleitung.
var ersterBesuch = P.tourBauen("start");
var vollstaendig = P.tourBauen("alles");

pruefe(ersterBesuch.length <= 5, "der erste Besuch bekommt hoechstens fuenf Schritte",
       ersterBesuch.length + " Schritte");
pruefe(vollstaendig.length > ersterBesuch.length,
       "unter Mehr steht die ausfuehrliche Fassung",
       vollstaendig.length + " Schritte");

// Kein Schritt darf eine Textwand sein - wer das sieht, klickt weg.
// Gemessen wird die laengste Zeile, nicht die Gesamtlaenge: vier
// kurze Punkte untereinander liest man, vier Saetze am Stueck nicht.
function laengsteZeile(text) {
  return (text || "").split("\n").reduce(function (m, z) { return Math.max(m, z.length); }, 0);
}
var langeSchritte = ersterBesuch.filter(function (s) { return laengsteZeile(s[2]) > 160; });
pruefe(!langeSchritte.length, "kein Schritt ist laenger als 230 Zeichen",
       langeSchritte.map(function (s) { return s[1] + "=" + s[2].length; }).join(", "));

// Jeder Schritt braucht Symbol, Titel und Text - sonst steht die
// Karte halb leer da.
var unvollstaendig = ersterBesuch.filter(function (s) { return !s[0] || !s[1] || !s[2]; });
pruefe(!unvollstaendig.length, "jeder Schritt hat Symbol, Titel und Text",
       String(unvollstaendig.length));

// Der eine Schritt, ohne den nichts geht: den Namen waehlen.
var nennen = ersterBesuch.map(function (s) { return s[1]; }).join(" | ");
pruefe(/Namen/i.test(nennen), "der Namensschritt fehlt nicht", nennen);

// Und sie muss auf beiden Geraeten das Richtige sagen. Vorher stand
// dort zweimal nur der iPhone-Weg - auf Android fuehrte das ins
// Leere, genau wie der Kalenderknopf.
var aufApple2 = mitGeraetTour(IPHONE_UA, function () { return P.tourBauen("start"); });
var aufAndroid2 = mitGeraetTour(ANDROID_UA, function () { return P.tourBauen("start"); });
var appleText = aufApple2.map(function (s) { return s[2]; }).join(" ");
var androidText = aufAndroid2.map(function (s) { return s[2]; }).join(" ");

pruefe(/Safari/.test(appleText), "auf dem iPhone steht der Safari-Weg");
pruefe(!/Safari/.test(androidText), "auf Android steht er nicht");
pruefe(/Chrome/.test(androidText), "dort steht der Chrome-Weg");
pruefe(/Google-Kalender/.test(androidText), "und der Google-Kalender");
pruefe(!/Google-Kalender/.test(appleText), "auf dem iPhone nicht");


// --------------------------------------------------- Kalender-Abo

console.log("\nKalender abonnieren");

// Gemeldet: auf Android tat der Knopf nichts. Er trug webcal: als
// Adresse - das verstehen iOS und macOS, Android nicht: Chrome findet
// keine App dafuer und tut gar nichts, ohne Fehler und ohne Meldung.
var aufApple = mitGeraetTour(IPHONE_UA, function () { return P.aboAdresse("mustermann-filip"); });
var aufAndroid = mitGeraetTour(ANDROID_UA, function () { return P.aboAdresse("mustermann-filip"); });

pruefe(aufApple.indexOf("webcal:") === 0, "auf dem iPhone bleibt es bei webcal:", aufApple.slice(0, 40));
pruefe(aufAndroid.indexOf("https://calendar.google.com/") === 0,
       "auf Android fuehrt der Knopf zum Google-Kalender", aufAndroid.slice(0, 50));
pruefe(aufAndroid.indexOf("webcal") < 0,
       "und nicht mehr auf ein Schema, das Android nicht kennt", aufAndroid.slice(0, 60));

// Die Feed-Adresse muss im Parameter stecken, sonst abonniert Google
// nichts - und zwar kodiert, weil sie selbst eine Adresse ist.
pruefe(aufAndroid.indexOf("cid=https%3A%2F%2F") > 0,
       "die Feed-Adresse steckt kodiert im Parameter", aufAndroid.slice(0, 80));
pruefe(aufAndroid.indexOf(".ics") > 0, "und zeigt auf die Kalenderdatei");


// ------------------------------------------- Gemeinsame Spiele

console.log("");
console.log("Gemeinsame Spiele aus dem Archiv");

// p.spiele reicht nur ein paar Wochen zurueck. Wer seit Jahren mit
// jemandem pfeift, sah davon fast nichts.
var ARCHIV = { personen: {
  ich: [{ id: "x1", saison: "2026/27", beginn: "2026-10-25T17:00:00+02:00", liga: "U17", paarung: "A - B", halle: "Nord" },
        { id: "x2", saison: "2026/27", beginn: "2026-10-20T17:00:00+02:00", liga: "LL", paarung: "C - D", halle: "Ost" },
        { id: "x3", saison: "2026/27", beginn: "2026-10-10T17:00:00+02:00", liga: "LL", paarung: "E - F", halle: "West" }],
  du:  [{ id: "x1", saison: "2026/27", beginn: "2026-10-25T17:00:00+02:00", liga: "U17", paarung: "A - B", halle: "Nord" },
        { id: "x3", saison: "2026/27", beginn: "2026-10-10T17:00:00+02:00", liga: "LL", paarung: "E - F", halle: "West" },
        { id: "x9", saison: "2026/27", beginn: "2026-09-01T17:00:00+02:00", liga: "LL", paarung: "Y - Z", halle: "Sued" }]
} };
var EINGEFROREN = [{ saison: "2025/26", daten: { spiele: [
  ["2026-02-10T18:00:00+01:00", "U17", "Alt - Neu", "Sued", [["Ich", "ich", "SR"], ["Du", "du", "2. SR"]]],
  ["2026-01-15T18:00:00+01:00", "LL", "Eins - Zwei", "Nord", [["Ich", "ich", "SR"], ["Dritter", "dritter", "2. SR"]]]
] } }];

var g = P.gemeinsamArchiv(ARCHIV, EINGEFROREN, "ich", "du");
gleich(g.length, 3, "zwei aus der laufenden Saison und eines aus dem Archiv");
gleich(g[0].paarung, "A - B", "neuestes zuerst");
gleich(g[2].paarung, "Alt - Neu", "das eingefrorene zuletzt");
gleich(g[2].saison, "2025/26", "mit seiner Saison");

// Wo nur einer von beiden dabei war, zaehlt nicht.
pruefe(!g.some(function (x) { return x.paarung === "C - D"; }), "ein Spiel ohne den anderen faellt weg");
pruefe(!g.some(function (x) { return x.paarung === "Y - Z"; }), "und eines ohne mich auch");
pruefe(!g.some(function (x) { return x.paarung === "Eins - Zwei"; }), "im Archiv ebenso");

// Dieselbe Begegnung aus beiden Quellen nur einmal.
var doppelt = P.gemeinsamArchiv(ARCHIV, [{ saison: "2026/27", daten: { spiele: [
  ["2026-10-25T17:00:00+02:00", "U17", "A - B", "Nord", [["Ich", "ich", "SR"], ["Du", "du", "2. SR"]]]
] } }], "ich", "du");
gleich(doppelt.filter(function (x) { return x.paarung === "A - B"; }).length, 1, "kein Spiel doppelt");

// Leere Eingaben brechen nichts.
gleich(P.gemeinsamArchiv(null, null, "ich", "du").length, 0, "ohne Archiv eine leere Liste");
gleich(P.gemeinsamArchiv(ARCHIV, [], "ich", "niemand").length, 0, "mit einem Fremden nichts gemeinsam");
gleich(P.gemeinsamArchiv(ARCHIV, [{ saison: "x", daten: null }], "ich", "du").length, 2,
       "eine fehlende Archivdatei laesst die laufende Saison stehen");


// ------------------------------------- Einrichtung und Kalenderkarte

console.log("");
console.log("Wann die Einrichtungs-Checkliste dasteht");

// Davon haengt ab, ob die Kalenderkarte aufgeklappt wird: beide
// fuehren zum Kalender, und zusammen nahmen sie 838 von 1796 px der
// Startseite.
localStorage.removeItem("start");
localStorage.removeItem("einrichtung-weg");

pruefe(P.einrichtungSichtbar(true), "auf dem eigenen Profil steht sie da");
pruefe(!P.einrichtungSichtbar(false), "auf einem fremden nicht");

localStorage.setItem("start", JSON.stringify({ einrichtung: false }));
pruefe(!P.einrichtungSichtbar(true), "abgeschaltet bleibt sie weg");

localStorage.setItem("start", JSON.stringify({ ruhig: true }));
pruefe(!P.einrichtungSichtbar(true), "in der ruhigen Ansicht auch");

// Weggeklickt gilt vierzehn Tage, danach kommt sie wieder.
localStorage.removeItem("start");
localStorage.setItem("einrichtung-weg", String(Date.now()));
pruefe(!P.einrichtungSichtbar(true), "weggeklickt bleibt sie weg");
localStorage.setItem("einrichtung-weg", String(Date.now() - 13 * 86400000));
pruefe(!P.einrichtungSichtbar(true), "nach dreizehn Tagen noch");
localStorage.setItem("einrichtung-weg", String(Date.now() - 15 * 86400000));
pruefe(P.einrichtungSichtbar(true), "nach fuenfzehn Tagen wieder");

localStorage.removeItem("start");
localStorage.removeItem("einrichtung-weg");


// --------------------------------------------- Doppelte Seitennamen

console.log("");
console.log("Seitenname nicht zweimal");

// Gemessen bei 375 px: fuenf Seiten nannten ihren Namen oben in der
// Kopfleiste und gleich darunter noch einmal fett.
pruefe(P.titelDoppelt("Archiv", "Archiv"), "gleicher Name ist Wiederholung");
pruefe(P.titelDoppelt("Regeln", " regeln "), "Leerraum und Grossschreibung zaehlen nicht");
pruefe(!P.titelDoppelt("Karte", "Hallenkarte"), "Hallenkarte sagt mehr als Karte");
pruefe(!P.titelDoppelt("Mitfahren", "Zusammen fahren"), "und Zusammen fahren etwas anderes");
pruefe(!P.titelDoppelt("ESRW App", "Probe Person"), "ein Personenname bleibt stehen");
pruefe(!P.titelDoppelt("", "Archiv"), "ohne Kopftitel wird nichts versteckt");
pruefe(!P.titelDoppelt("Archiv", ""), "und ohne Zeilentitel auch nicht");
pruefe(!P.titelDoppelt(null, null), "null ist keine Wiederholung");


// --------------------------------------------------- Aenderungszeilen

console.log("\nAenderungen: was oben steht");

var SPIEL = "So. 02.11. 18:00 Uhr – U17 Oberliga: TuS Probe - SV Muster";

// Die stuendliche Datei nennt in "text" das Spiel und in "was" die
// Aenderung. Angezeigt gehoert es andersherum - sonst liest man bei
// jeder Zeile erst an der Spielkennung vorbei.
var g = P.aendZerlegen({ art: "geaendert", text: SPIEL, was: "Anstoß 18:00 statt 17:00" });
gleich(g.aenderung, "Bully 18:00 statt 17:00", "oben steht, was sich geaendert hat - alter Text mit Bully");
gleich(g.spielText, SPIEL, "darunter das Spiel");

// Schreibt die Pipeline das Spiel in "was" mit hinein, stuende es
// zweimal da.
var d = P.aendZerlegen({ art: "geaendert", text: SPIEL, was: SPIEL + ": Halle Ost statt Halle Nord" });
gleich(d.aenderung, "Halle Ost statt Halle Nord", "das Spiel steht nicht zweimal da");
gleich(d.spielText, SPIEL, "und unten weiterhin ganz");

// Wo es nichts zu vergleichen gibt, traegt die Art den Satz.
gleich(P.aendZerlegen({ art: "neu", text: SPIEL }).aenderung, "Neue Einteilung", "neu sagt es selbst");
gleich(P.aendZerlegen({ art: "entfallen", text: SPIEL }).aenderung, "Spiel entfällt", "abgesetzt auch");
gleich(P.aendZerlegen({ art: "gespann", text: SPIEL }).aenderung, "Gespann geändert", "und das Gespann");
gleich(P.aendZerlegen({ art: "neu", text: SPIEL }).spielText, SPIEL, "das Spiel steht auch dort");

// Nichts darf "undefined" werden - das stand frueher in Zeilen ohne Text.
gleich(P.aendZerlegen({ art: "geaendert" }).spielText, "", "ohne Text ein leerer Wert");
pruefe(P.aendZerlegen({ art: "geaendert" }).aenderung.indexOf("undefined") < 0, "nie undefined");
pruefe(P.aendZerlegen({ art: "gibtsnicht", text: SPIEL }).aenderung.length > 0, "auch eine unbekannte Art bekommt einen Satz");


// ------------------------------------------------- Anleitung: Angebote

console.log("\nAnleitung: was man einrichten kann");

var angebote = P.tourAngebote();
function nennt(wort) { return angebote.join(" ").indexOf(wort) >= 0; }
pruefe(nennt("Kalender"), "der Kalender wird genannt");
pruefe(nennt("Push"), "Push auch");
pruefe(nennt("Anschrift"), "und die eigene Anschrift");
pruefe(nennt("Rechnung"), "samt Rechnung");
pruefe(nennt("Telefonnummer"), "und die Telefonnummer");

// Der Ton: ein Angebot, keine Aufgabe.
var schritte = P.tourBauen("start");
var angebotSchritt = schritte.filter(function (x) { return x[1] === "Wenn du magst"; })[0];
pruefe(!!angebotSchritt, "die kurze Anleitung hat einen Schritt dafuer");
pruefe(angebotSchritt[2].indexOf("Pflicht") >= 0, "und sagt, dass nichts davon Pflicht ist");
pruefe(angebotSchritt[2].indexOf("Kalender") >= 0, "mit dem Kalender darin");
pruefe(angebotSchritt[2].indexOf("Push") >= 0, "und Push");
gleich(angebotSchritt[3], "#einstellungen", "der Knopf fuehrt zu den Einstellungen");

// Schritt 3 erklaert nur noch die Installation - der Kalender hat
// jetzt seinen eigenen Platz.
var holen = schritte.filter(function (x) { return x[1] === "Aufs Handy holen"; })[0];
pruefe(!!holen, "der Schritt zum Ablegen steht weiter da");
pruefe(holen[2].indexOf("Kalender") < 0, "und redet nicht mehr vom Kalender");


// ------------------------------------------------------- Profilbilder

console.log("\nProfilbilder");

// Ohne Anfuehrungszeichen zerbricht jede Adresse mit Klammer oder
// Leerzeichen das CSS - still, das Bild fehlt dann einfach.
gleich(P.bildUrl("data:image/png;base64,AAA"), 'url("data:image/png;base64,AAA")', "Data-URL in Anfuehrungszeichen");
gleich(P.bildUrl("https://beispiel.test/b (1).png"), 'url("https://beispiel.test/b (1).png")', "auch mit Klammer und Leerzeichen");
gleich(P.bildUrl(null), "", "ohne Bild ein leerer Wert");
gleich(P.bildUrl(""), "", "und bei leerem Text auch");
pruefe(P.bildUrl(null).indexOf("url") < 0, "nie url(null)");


// ------------------------------------------------------ Spieltag-Modus

console.log("\nSpieltag-Modus");

localStorage.removeItem("start");
localStorage.removeItem("vollbild-an");
localStorage.removeItem("vollbild-zu");

// Standardmaessig aus: kein Modus, kein Knopf - auch nicht am
// eigenen Spieltag.
pruefe(!P.startEinstellung("vollbild"), "der Schalter ist von Haus aus aus");
pruefe(!P.spieltagErlaubt(true, true), "ohne Schalter gibt es den Modus nicht");
pruefe(!P.spieltagOffen("2026-11-03", true, true), "und er steht auch nicht offen");

// Eingeschaltet: am eigenen Spieltag geht er von selbst auf.
localStorage.setItem("start", JSON.stringify({ vollbild: true }));
pruefe(P.startEinstellung("vollbild"), "eingeschaltet gilt der Schalter");
pruefe(P.spieltagErlaubt(true, true), "am eigenen Spieltag gibt es ihn");
pruefe(P.spieltagOffen("2026-11-03", true, true), "und er steht offen");

// Nicht mein Spiel, nicht heute: beides nichts.
pruefe(!P.spieltagErlaubt(true, false), "fremdes Spiel bekommt keinen Modus");
pruefe(!P.spieltagErlaubt(false, true), "an einem spielfreien Tag auch nicht");
pruefe(!P.spieltagOffen("2026-11-03", false, true), "und offen steht dann nichts");

// Zugeklappt gilt fuer diesen Tag - morgen faengt es von vorn an.
localStorage.setItem("vollbild-zu", "2026-11-03");
pruefe(!P.spieltagOffen("2026-11-03", true, true), "zugeklappt bleibt zu");
pruefe(P.spieltagErlaubt(true, true), "den Knopf gibt es weiter");
pruefe(P.spieltagOffen("2026-11-04", true, true), "am naechsten Spieltag wieder offen");

// Von Hand aufgeklappt schlaegt das Zuklappen desselben Tages.
localStorage.setItem("vollbild-an", "2026-11-03");
pruefe(P.spieltagOffen("2026-11-03", true, true), "von Hand geoeffnet gewinnt");

// Aber ohne Schalter nuetzt auch das nichts - das war der Fehler:
// der Knopf schaltete den Modus frueher an der Einstellung vorbei.
localStorage.setItem("start", JSON.stringify({ vollbild: false }));
pruefe(!P.spieltagOffen("2026-11-03", true, true), "ohne Schalter bleibt alles aus");
pruefe(!P.spieltagErlaubt(true, true), "und es gibt keinen Knopf dazu");

localStorage.removeItem("start");
localStorage.removeItem("vollbild-an");
localStorage.removeItem("vollbild-zu");


// --------------------------------------------- Seit wann gezaehlt

console.log("\nKachel Insgesamt: seit wann");

// Der Verweis auf eine geloeschte Variable hat hier einen
// ReferenceError geworfen und die ganze Statistikseite mitgenommen,
// samt der Saisonliste darunter - von Fassung 204 bis 216.
gleich(P.seitText("2026-01-10T18:00:00+01:00"), "seit Januar 2026", "Monat und Jahr des ersten Spiels");
gleich(P.seitText("2024-09-28T17:00:00+02:00"), "seit September 2024", "auch eine alte Saison");
gleich(P.seitText(""), "aus dem Archiv", "ohne Datum kein halber Satz");
gleich(P.seitText(null), "aus dem Archiv", "null genauso");
gleich(P.seitText("kein Datum"), "aus dem Archiv", "und Unsinn auch");
pruefe(P.seitText("2026-01-10T18:00:00+01:00").indexOf("undefined") < 0, "nie das Wort undefined");


// --------------------------------------------- Geraetetexte

console.log("\nGeraetetexte");

pruefe(mitGeraetTour(ANDROID_UA, P.istAndroid), "Android wird erkannt");
pruefe(!mitGeraetTour(IPHONE_UA, P.istAndroid), "ein iPhone ist kein Android");

var ablegenApple = mitGeraetTour(IPHONE_UA, P.appAblegen);
var ablegenAndroid = mitGeraetTour(ANDROID_UA, P.appAblegen);
pruefe(ablegenApple.indexOf("Safari") >= 0, "auf dem iPhone fuehrt der Weg ueber Safari", ablegenApple);
pruefe(ablegenAndroid.indexOf("Chrome") >= 0, "auf Android ueber das Chrome-Menue", ablegenAndroid);
pruefe(ablegenAndroid.indexOf("Safari") < 0, "und redet dort nicht von Safari", ablegenAndroid);
pruefe(ablegenAndroid.indexOf("Home-Bildschirm") < 0, "auch nicht vom Home-Bildschirm", ablegenAndroid);

gleich(mitGeraetTour(IPHONE_UA, P.kalenderName), "iPhone-Kalender", "der Kalender heisst auf dem iPhone so");
gleich(mitGeraetTour(ANDROID_UA, P.kalenderName), "Google-Kalender", "und auf Android so");

// Kein Schritt der ausfuehrlichen Anleitung darf auf Android vom
// iPhone oder von Safari reden - die kurze hatte das seit 216
// richtig, die lange nicht.
var langAndroid = mitGeraetTour(ANDROID_UA, function () { return P.tourBauen("alles"); });
var textAndroid = langAndroid.map(function (x) { return x[1] + " " + x[2]; }).join(" | ");
pruefe(textAndroid.indexOf("Safari") < 0, "die ausfuehrliche Anleitung nennt auf Android kein Safari");
pruefe(textAndroid.indexOf("iPhone") < 0, "und kein iPhone");
pruefe(textAndroid.indexOf("Google-Kalender") >= 0, "sie nennt den Google-Kalender");
pruefe(textAndroid.indexOf("Chrome") >= 0, "und den Weg ueber Chrome");

// Auf dem iPhone bleibt alles, wie es war.
var langApple = mitGeraetTour(IPHONE_UA, function () { return P.tourBauen("alles"); });
var textApple = langApple.map(function (x) { return x[1] + " " + x[2]; }).join(" | ");
pruefe(textApple.indexOf("iPhone-Kalender") >= 0, "auf dem iPhone heisst er iPhone-Kalender");
pruefe(textApple.indexOf("Safari") >= 0, "und der Weg geht ueber Safari");
gleich(langApple.length, langAndroid.length, "gleich viele Schritte auf beiden Geraeten");


// ------------------------------------------------------------- Suche

console.log("\nSuche: was sie findet");

// Dass die Suche etwas nicht findet, faellt niemandem auf - man haelt
// es fuer nicht vorhanden. Deshalb steht hier, was sie finden muss.
var SUCHDATEN = {
  hallen: { "Rheinlandhalle Krefeld": 1, "Eissporthalle am Seilersee": 1, "Löwen-Arena": 1 },
  adressen: { "Rheinlandhalle Krefeld": "Westparkstraße 126, 47803 Krefeld",
              "Löwen-Arena": "Am Ring 3, 60313 Frankfurt" },
  spiele: [
    { id: "s1", beginn: tagePlus(1, 17).toISOString(), liga: "U13 FS",
      paarung: "Krefelder EV – Düsseldorfer EG", halle: "Rheinlandhalle Krefeld",
      vergangen: false, besetzung: [{ name: "Meier, Hans", slug: "meier" }] },
    { id: "s2", beginn: tagePlus(2, 19).toISOString(), liga: "BL FS",
      paarung: "Iserlohner EC – Krefelder EV", halle: "Eissporthalle am Seilersee",
      vergangen: false, besetzung: [] },
    { id: "s3", beginn: tagePlus(-5, 17).toISOString(), liga: "U17 I",
      paarung: "Löwen Frankfurt – Kölner Junghaie", halle: "Löwen-Arena",
      vergangen: true, besetzung: [] }
  ]
};
P.setze({ daten: SUCHDATEN });

function hallen(wort) { return P.suchHallen(P.ohneZeichen(wort)).join("|"); }
function vereine(wort) { return P.suchVereine(P.ohneZeichen(wort)).map(function (v) { return v.name; }).join("|"); }
function spiele(wort) { return P.suchSpiele(P.ohneZeichen(wort)).map(function (s) { return s.id; }).join("|"); }

// Hallen: ueber den Namen und ueber die Anschrift
gleich(hallen("Rheinland"), "Rheinlandhalle Krefeld", "Halle ueber den Namen");
gleich(hallen("Westparkstraße"), "Rheinlandhalle Krefeld", "Halle ueber die Strasse");
gleich(hallen("47803"), "Rheinlandhalle Krefeld", "Halle ueber die Postleitzahl");
gleich(hallen("Seilersee"), "Eissporthalle am Seilersee", "Halle ohne hinterlegte Anschrift");
gleich(hallen("gibtesnicht"), "", "ohne Treffer nichts");

// Eine Halle, die in beiden Listen steht, darf nur einmal kommen.
gleich(hallen("Löwen"), "Löwen-Arena", "Halle aus beiden Listen steht einmal da");

// Umlaute: beide Schreibungen muessen gehen
gleich(hallen("Loewen"), "Löwen-Arena", "Halle mit ausgeschriebenem Umlaut");

// Vereine werden aus den Paarungen gelesen, nicht aus einer Liste
gleich(vereine("Krefelder"), "Krefelder EV", "Verein aus der Paarung");
gleich(vereine("Düsseldorf"), "Düsseldorfer EG", "der zweite Verein auch");
gleich(vereine("dusseldorf"), "Düsseldorfer EG", "Verein ohne Umlaut gesucht");
gleich(vereine("duesseldorf"), "Düsseldorfer EG", "und ausgeschrieben");

// Wer kommende Spiele hat, steht vor dem, der nur vergangene hat -
// und solange es einen mit kommenden gibt, faellt der andere weg.
var krefeld = P.suchVereine(P.ohneZeichen("Krefelder"))[0];
gleich(krefeld.kommende, 2, "Krefeld hat zwei kommende Spiele");

// Gibt es unter den Treffern keinen mit kommenden Spielen, bleiben
// die ohne stehen - sonst fände man gar nichts. Erst wenn einer
// kommende hat, fallen die anderen weg.
var nurVergangen = P.suchVereine(P.ohneZeichen("Löwen"));
gleich(nurVergangen.length, 1, "ein Verein nur mit vergangenem Spiel bleibt, wenn er allein ist");
gleich(nurVergangen[0].kommende, 0, "und zwar ohne kommende Spiele");
gleich(vereine("EV"), "Krefelder EV", "neben einem mit kommenden faellt er weg");

// Spiele: ueber Liga, Paarung und Halle
gleich(spiele("U13"), "s1", "Spiel ueber die Liga");
gleich(spiele("Iserlohner"), "s2", "Spiel ueber die Paarung");
gleich(spiele("Seilersee"), "s2", "Spiel ueber die Halle");
gleich(spiele("Krefelder"), "s1|s2", "zwei Spiele desselben Vereins");
gleich(spiele("Löwen"), "", "ein vergangenes Spiel wird nicht gefunden");
gleich(spiele("gibtesnicht"), "", "ohne Treffer nichts");

// Seiten der App
var MENUE = [
  ["#archiv", "i-cal", "Archiv", "alle deine Spiele, alle Saisons"],
  ["#regeln", "i-buch", "Regeln", "Strafenmatrix, Spielzeiten und Bestimmungen"],
  ["#rechner", "i-euro", "Strafrechner", "Stärke auf dem Eis ausrechnen"]
];
function seiten(wort) {
  return P.suchSeiten(P.ohneZeichen(wort), MENUE).map(function (e) { return e[2]; }).join("|");
}
gleich(seiten("Archiv"), "Archiv", "Seite ueber den Titel");
gleich(seiten("Strafenmatrix"), "Regeln", "Seite ueber die Unterzeile");
gleich(seiten("Staerke"), "Strafrechner", "Unterzeile mit Umlaut");
gleich(seiten("gibtesnicht"), "", "ohne Treffer nichts");
gleich(P.suchSeiten(P.ohneZeichen("Archiv"), null).length, 0, "ohne Menue faellt nichts um");

// Die Listen sind gedeckelt, damit die Trefferliste nicht ausufert.
var vieleSpiele = [];
for (var i = 0; i < 20; i++) {
  vieleSpiele.push({ id: "v" + i, beginn: tagePlus(1, 12).toISOString(), liga: "BL",
                     paarung: "Viele EV – Andere", halle: "Halle", vergangen: false, besetzung: [] });
}
P.setze({ daten: { spiele: vieleSpiele, hallen: {}, adressen: {} } });
gleich(P.suchSpiele(P.ohneZeichen("Viele")).length, 8, "hoechstens acht Spiele");
gleich(P.suchVereine(P.ohneZeichen("e")).length <= 6, true, "hoechstens sechs Vereine");

// Leere Daten duerfen nicht umfallen
P.setze({ daten: {} });
gleich(P.suchHallen("irgendwas").length, 0, "ohne Hallen nichts");
gleich(P.suchSpiele("irgendwas").length, 0, "ohne Spiele nichts");
gleich(P.suchVereine("irgendwas").length, 0, "ohne Paarungen keine Vereine");


// ------------------------------------------------------- Strafrechner

console.log("\nStrafrechner: Stärke auf dem Eis");

// Jemand ruft das waehrend eines Spiels auf und entscheidet danach.
// Die Regeln dahinter: gleichartige Strafen beider Mannschaften heben
// sich auf, hoechstens zwei laufen gleichzeitig (Regel 26), und was
// keine Spielzeit kostet (Spieldauer, Disziplinar) aendert die
// Staerke nicht.

function eis(a, b, laufA, laufB) {
  P.setze({ rechner: { a: a || [], b: b || [], laufA: laufA || [], laufB: laufB || [], offen: true } });
  var e = P.rechnerErgebnis();
  return { a: e.staerkeA, b: e.staerkeB, e: e };
}
function staerke(a, b, laufA, laufB) {
  var r = eis(a, b, laufA, laufB);
  return r.a + " gegen " + r.b;
}

gleich(staerke([], []), "5 gegen 5", "ohne Strafen volle Staerke");
gleich(staerke(["2"], []), "4 gegen 5", "eine Kleine: einer weniger");
gleich(staerke(["2", "2"], []), "3 gegen 5", "zwei Kleine: zwei weniger");
gleich(staerke(["2", "2", "2"], []), "3 gegen 5", "drei Kleine: trotzdem nur zwei (Regel 26)");
gleich(staerke(["5"], []), "4 gegen 5", "eine Grosse");
gleich(staerke(["2+2"], []), "3 gegen 5", "die doppelte Kleine zaehlt zweimal");

// Gleichartige Strafen heben sich auf - der Klassiker nach einer
// Rauferei. Ungleichartige nicht.
gleich(staerke(["2"], ["2"]), "5 gegen 5", "Kleine gegen Kleine hebt sich auf");
gleich(staerke(["5"], ["5"]), "5 gegen 5", "Grosse gegen Grosse auch");
gleich(staerke(["2", "2"], ["2"]), "4 gegen 5", "zwei gegen eine: eine bleibt");
gleich(staerke(["5"], ["2"]), "4 gegen 4", "Grosse gegen Kleine hebt sich nicht auf");
gleich(staerke(["2+2"], ["2"]), "4 gegen 5", "doppelte Kleine gegen eine Kleine");

var aufgehoben = eis(["2", "5"], ["2", "5"]).e;
gleich(aufgehoben.wegKlein, 1, "eine Kleine wurde aufgehoben");
gleich(aufgehoben.wegGross, 1, "und eine Grosse");

// Was den Spieler vom Eis nimmt, ohne dass die Mannschaft jemanden
// verliert: Spieldauer und Disziplinar werden ersetzt.
gleich(staerke(["SPD"], []), "5 gegen 5", "Spieldauer kostet keinen Spieler auf dem Eis");
gleich(staerke(["10"], []), "5 gegen 5", "Disziplinarstrafe auch nicht");
gleich(staerke(["MS"], []), "4 gegen 5", "die Matchstrafe dagegen schon");
gleich(staerke(["5+SPD"], []), "4 gegen 5", "Grosse mit Spieldauer ebenso");

// Nie unter drei - mehr als zwei Strafen laufen nicht gleichzeitig.
gleich(staerke(["2", "2", "2", "5", "5"], []), "3 gegen 5", "fuenf Strafen, trotzdem drei Spieler");

// Schon laufende Strafen zaehlen mit, auch ohne neue.
gleich(staerke([], [], [{ k: "2", rest: "1:24" }]), "4 gegen 5", "eine laufende Strafe");
gleich(staerke([], [], [{ k: "2", rest: "1:24" }, { k: "5", rest: "3:00" }]), "3 gegen 5",
       "zwei laufende");
gleich(staerke(["2"], [], [{ k: "2", rest: "1:24" }]), "3 gegen 5",
       "eine laufende und eine neue");

// Wer zuerst zurueckkommt, sagt die kuerzeste Restzeit.
var reihe = eis([], [], [{ k: "5", rest: "3:00" }, { k: "2", rest: "0:30" }]).e;
gleich(reihe.zurueckA, 30, "der naechste kommt in 30 Sekunden");
gleich(reihe.laufA[0].p.k, "2", "und es ist die Kleine");

// Ohne Restzeit bleibt die Reihenfolge, wie eingetippt - und wer eine
// Zeit hat, steht vor dem, der keine hat.
var ohneZeit = eis([], [], [{ k: "2", rest: "" }, { k: "5", rest: "1:00" }]).e;
gleich(ohneZeit.laufA[0].p.k, "5", "mit Zeit vor ohne Zeit");
gleich(ohneZeit.zurueckA, 60, "die Zeit des einzigen, der eine hat");

var garKeine = eis([], [], [{ k: "2", rest: "" }, { k: "5", rest: "" }]).e;
gleich(garKeine.zurueckA, null, "ohne jede Zeit kein naechster");
gleich(garKeine.laufA[0].p.k, "2", "und die Reihenfolge bleibt wie eingetippt");

// Die Uhr zeigt, was laeuft.
var uhr = eis(["2", "5"], []).e;
gleich(uhr.uhrA.join(","), "2 Min,5 Min", "die Uhr nennt beide Strafen");
gleich(uhr.uhrB.length, 0, "die andere Mannschaft hat keine");


console.log("\nStrafrechner: Zeiten lesen und schreiben");

gleich(P.restSekunden("1:24"), 84, "Minuten und Sekunden");
gleich(P.restSekunden("1.24"), 84, "ein Punkt tut es auch");
gleich(P.restSekunden("0:05"), 5, "unter einer Minute");
gleich(P.restSekunden("2"), 120, "eine blosse Zahl sind Minuten");
gleich(P.restSekunden(""), null, "leer gibt nichts");
gleich(P.restSekunden("gleich"), null, "Text auch nicht");
gleich(P.restSekunden(null), null, "und null erst recht");

// 1.70: zwei Felder, die Zifferntastatur hat keinen Doppelpunkt
gleich(P.restSekunden(P.restAusFeldern("1", "24")), 84, "zwei Felder: 1 und 24");
gleich(P.restSekunden(P.restAusFeldern("1", "5")), 65, "eine Ziffer bei den Sekunden sind Sekunden");
gleich(P.restSekunden(P.restAusFeldern("", "45")), 45, "nur Sekunden");
gleich(P.restSekunden(P.restAusFeldern("2", "")), 120, "nur Minuten");
gleich(P.restAusFeldern("0", "75"), "0:59", "mehr als 59 Sekunden gibt es nicht");
gleich(P.restAusFeldern("", ""), "", "beide leer: keine Angabe");

gleich(P.restText(84), "1:24", "zurueck in Minuten und Sekunden");
gleich(P.restText(5), "0:05", "mit fuehrender Null");
gleich(P.restText(0), "0:00", "null Sekunden");
gleich(P.restText(null), "", "ohne Zeit bleibt es leer");

// Ein unbekanntes Kuerzel darf nicht umfallen - es gilt als Kleine.
gleich(P.rArt("2").t, "Kleine Strafe", "das Kuerzel findet seine Art");
gleich(P.rArt("gibtesnicht").k, "2", "ein unbekanntes faellt auf die Kleine zurueck");


// ------------------------------------------------------------- Farben

console.log("\nFarben der Liga-Chips");

var f1 = P.farbeFuer("U13"), f2 = P.farbeFuer("U13"), f3 = P.farbeFuer("BL");
gleich(f1, f2, "dieselbe Liga bekommt dieselbe Farbe");
pruefe(f1 !== f3, "verschiedene Ligen verschiedene", f1 + " / " + f3);
pruefe(/^hsl\(/.test(f1), "als HSL", f1);
gleich(P.farbeFuer(null), P.farbeFuer(""), "null und leer sind dasselbe");

// Die Helligkeit wird je Farbton gesenkt, bis weisse Schrift 4.5:1
// erreicht - siehe farbeFuer(). Ueber 60 Prozent kann das nicht
// stimmen, da traegt kein Farbton mehr weissen Text.
var hell = ["U7", "U9", "U11", "U13", "U15", "U17", "BL", "RLA", "Frauen", "OL"]
  .map(function (liga) {
    var m = P.farbeFuer(liga).match(/,\s*([\d.]+)%\s*\)$/);
    return { liga: liga, l: m ? parseFloat(m[1]) : -1 };
  });
var zuHell = hell.filter(function (x) { return x.l < 0 || x.l > 60; });
pruefe(!zuHell.length, "keine Chipfarbe ist zu hell fuer weisse Schrift",
       zuHell.map(function (x) { return x.liga + "=" + x.l + "%"; }).join(", "));


// ------------------------------------------------------- Verkehrspuffer

console.log("\nVerkehrspuffer");

gleich(P.mitPuffer(null), null, "ohne Strecke nichts zu rechnen");
var ohneMinuten = { km: 20 };
gleich(P.mitPuffer(ohneMinuten), ohneMinuten, "ohne Minuten unveraendert");
var strecke = P.mitPuffer({ minuten: 30, km: 25 });
pruefe(strecke && strecke.minuten >= 30, "mit Puffer dauert es nicht kuerzer",
       strecke && String(strecke.minuten));
gleich(strecke.km, 25, "die Strecke bleibt dieselbe");

// Puffer frei einstellbar (Fassung 289): Prozent und feste Minuten.
gleich(P.pufferRechnen(40, 20, 10), 58, "40 Min. + 20 % + 10 Min. = 58");
gleich(P.pufferRechnen(15, 0, 10), 25, "nur Reserve");
gleich(P.pufferRechnen(30, 0, 0), 30, "ohne Puffer reine Fahrzeit");
gleich(P.pufferText(0, 0), "Stau nicht eingerechnet", "Text ohne Puffer");
gleich(P.pufferText(20, 10), "inkl. 20 % + 10 Min. Puffer", "Text mit beidem");
gleich(P.pufferText(0, 15), "inkl. 15 Min. Puffer", "Text nur Reserve");
localStorage.setItem("verkehr", "20"); localStorage.setItem("verkehrmin", "10");
gleich(P.mitPuffer({ minuten: 40, km: 30 }).minuten, 58, "mitPuffer liest beide Einstellungen");
localStorage.setItem("verkehr", "500");
gleich(P.mitPuffer({ minuten: 40, km: 30 }).minuten, 50, "unsinniger Prozentwert zaehlt nicht, Reserve schon");
localStorage.removeItem("verkehr"); localStorage.removeItem("verkehrmin");

// Kalenderdatei aus der App: Beginn und Wecker folgen den
// Kalendereinstellungen. Bis Fassung 288 immer Treffpunkt und -PT1H.
P.setze({ daten: { vorlauf_minuten: 60, spieldauer_minuten: 150 } });
var kSpiel = { beginn: "2026-12-05T18:00:00+01:00", treffpunkt: "2026-12-05T17:00:00+01:00",
               paarung: "A – B", rolle: "SR", liga: "U13", halle: "Halle X", ort: "Halle X, Ort" };
var kStrecke = { minuten: 40, km: 30 };
var zT = P.kalenderZeiten(kSpiel, kStrecke, { beginn: "treffpunkt" });
gleich(zT.start.toISOString(), "2026-12-05T16:00:00.000Z", "zum Treffpunkt beginnt der Termin um 17 Uhr");
gleich(zT.abfahrt.toISOString(), "2026-12-05T15:20:00.000Z", "Abfahrt 40 Min. vor dem Treffpunkt");
gleich(zT.weckerVor, 50, "Abfahrtswecker 10 Min. vor der Abfahrt, gerechnet ab Treffpunkt");
var zA = P.kalenderZeiten(kSpiel, kStrecke, { beginn: "anstoss" });
gleich(zA.start.toISOString(), "2026-12-05T17:00:00.000Z", "zum Anpfiff beginnt der Termin um 18 Uhr");
gleich(zA.abfahrt.toISOString(), zT.abfahrt.toISOString(), "die Abfahrt haengt nicht am Kalenderbeginn");
gleich(zA.weckerVor, 110, "zum Anpfiff liegt der Abfahrtswecker um den Vorlauf weiter davor");
gleich(P.kalenderZeiten(kSpiel, null, { beginn: "treffpunkt" }).weckerVor, null, "ohne Strecke kein Abfahrtswecker");

localStorage.setItem("kalender", JSON.stringify({ rolle: false, liga: true, halle: true, gespann: false,
  beginn: "anstoss", alarme: ["-PT2H", "-P1D", "-P\r\nATTACH:x"] }));
var ics = P.icsEvent(kSpiel, kStrecke).join("\n");
pruefe(ics.indexOf("DTSTART:20261205T170000Z") >= 0, "Datei: Beginn zum Anpfiff", ics);
pruefe(ics.indexOf("TRIGGER:-PT2H") >= 0 && ics.indexOf("TRIGGER:-P1D") >= 0, "Datei: eigene Wecker", ics);
pruefe(ics.indexOf("TRIGGER:-PT1H") < 0, "Datei: kein fester Wecker mehr", ics);
pruefe(ics.indexOf("TRIGGER:-PT110M") >= 0, "Datei: Abfahrtswecker passt zum Beginn", ics);
pruefe(ics.indexOf("ATTACH") < 0, "Datei: kaputte Weckerangabe faellt weg", ics);
pruefe(ics.indexOf("SUMMARY:U13: A – B · Halle X") >= 0, "Datei: Titel wie eingestellt", ics);
pruefe(ics.indexOf("Noch zwei Stunden bis zum Bully") >= 0, "Datei: Weckertext zum Bully", ics);
localStorage.removeItem("kalender");


// ------------------------------------------------------------- Entpacken

// Fassung 311: der Tresor packt vor dem Verschluesseln. Browser ohne
// DecompressionStream (iOS vor 16.4) entpacken mit gunzip() aus app.js -
// das muss Byte fuer Byte dasselbe liefern wie zlib.
console.log("\nEntpacken ohne DecompressionStream");
var zlib = require("zlib");
function entpacktGleich(roh, name, opt) {
  var gz = zlib.gzipSync(Buffer.from(roh), opt || {});
  var aus = Buffer.from(P.gunzip(new Uint8Array(gz)));
  pruefe(aus.equals(Buffer.from(roh)), name, aus.length + " statt " + Buffer.from(roh).length);
}
var jsonProbe = JSON.stringify({ personen: Array.apply(null, Array(800)).map(function (_, i) {
  return { name: "Person " + i + ", Test", liga: ["U17 Oberliga", "Senioren RLW", "DNL Division 1"][i % 3], halle: "Eishalle Süd " + (i % 17) };
}) });
entpacktGleich(jsonProbe, "JSON mit Umlauten (dynamische Baeume)");
entpacktGleich("", "leere Datei");
entpacktGleich("a", "ein Zeichen (feste Baeume)");
entpacktGleich(jsonProbe, "ungepackt gespeichert (Stufe 0)", { level: 0 });
entpacktGleich(jsonProbe, "schnellste Stufe", { level: 1 });
var zufall = Buffer.alloc(70000); for (var zi = 0; zi < zufall.length; zi++) zufall[zi] = (zi * 7919 + (zi >> 3) * 31) & 255;
entpacktGleich(zufall, "Zufall ueber 64 kB (gespeicherte Bloecke)");
entpacktGleich(new Array(5000).join("ESRW"), "lange Wiederholung (weite Abstaende)");
var kaputt = zlib.gzipSync(Buffer.from(jsonProbe)); kaputt = kaputt.subarray(0, kaputt.length >> 1);
var warf = false; try { P.gunzip(new Uint8Array(kaputt)); } catch (e) { warf = true; }
pruefe(warf, "abgeschnittene Datei wirft, statt halbe Daten zu liefern");

console.log("\nWochenkarte");
var wMo = new Date(2026, 10, 30);   // Montag, 30.11.2026
var wP = { slug: "ich", spiele: [
  { beginn: "2026-12-05T19:00:00+01:00", paarung: "A - B", gespann: [{ slug: "ich", name: "Ich, Selbst" }, { slug: "k1", name: "Muster, Max" }] },
  { beginn: "2026-12-05T14:00:00+01:00", paarung: "C - D", gespann: [{ slug: "k2", name: "Beispiel, Eva" }] },
  { beginn: "2026-12-06T10:00:00+01:00", paarung: "E - F", gespann: [{ slug: "k1", name: "Muster, Max" }] },
  { beginn: "2026-11-29T18:00:00+01:00", paarung: "vorher", gespann: [] },
  { beginn: "2026-12-07T00:30:00+01:00", paarung: "danach", gespann: [] }
] };
var wD = P.wocheDaten(wP, wMo);
gleich(wD.tage.length, 7, "sieben Tage");
gleich(wD.anzahl, 3, "nur Spiele von Montag bis Sonntag");
gleich(wD.tage[5].spiele.length, 2, "zwei Spiele am Samstag");
gleich(wD.tage[5].spiele[0].paarung, "C - D", "am Tag nach Uhrzeit sortiert");
gleich(wD.tage[6].spiele[0].paarung, "E - F", "Sonntag ist der siebte Tag");
gleich(wD.mit.join("|"), "Muster, Max|Beispiel, Eva", "Kollegen einmal, ohne mich");
gleich(P.mitText(["Muster, Max"]), "Max", "ein Name");
gleich(P.mitText(["Muster, Max", "Beispiel, Eva"]), "Max und Eva", "zwei Namen");
gleich(P.mitText(["A, Anna", "B, Ben", "C, Carl", "D, Dora"]), "Anna, Ben und 2 weitere", "viele Namen");
gleich(P.mitText([]), "", "niemand");
gleich(P.mitText(["Muster, Max", "Kunz, Max"]), "Max M. und Max K.", "gleiche Vornamen mit Anfangsbuchstaben");

console.log("\nGemeinsam gepfiffen (Fassung 312)");
// Der Fall aus dem Screenshot: das Archiv fuehrt die laufende Saison
// samt kommender Einteilung. Das Spiel am 28.11. stand oben als
// "demnaechst" und darunter noch einmal als "schon gepfiffen".
var gJetzt = new Date("2026-11-28T00:48:00+01:00").getTime();
var gKommend = [{ beginn: "2026-11-28T10:00:00+01:00", paarung: "EV Duisburg 1b – SpG ESV Grizzlys" }];
var gFenster = [{ beginn: "2026-11-14T18:00:00+01:00", paarung: "EV A - EV B" }];
var gArchiv = [
  { beginn: "2026-11-28T10:00:00+01:00", paarung: "EV Duisburg 1b - SpG ESV Grizzlys" },
  { beginn: "2026-11-14T17:00:00Z", paarung: "EV A – EV B" },
  { beginn: "2026-10-03T19:00:00+02:00", paarung: "EV C - EV D" },
  { beginn: "2026-12-12T19:00:00+01:00", paarung: "EV E - EV F" }
];
var gAlle = P.gemeinsamGepfiffen(gFenster, gArchiv, gKommend, gJetzt);
gleich(gAlle.length, 2, "kommendes Spiel nicht unter gepfiffen, Doppel einmal");
gleich(gAlle.map(function (x) { return x.paarung; }).join("|"), "EV A - EV B|EV C - EV D", "neueste zuerst, Datenfenster gewinnt");
gleich(P.gemeinsamGepfiffen([], [], [], gJetzt).length, 0, "nichts bleibt nichts");

console.log("\nBegruessung");
var gSpiele = [{ beginn: "2026-11-29T14:00:00+01:00", vergangen: false }, { beginn: "2026-12-02T19:00:00+01:00", vergangen: false }];
var gr = P.grussText(new Date(2026, 10, 27, 20, 0), "Max", gSpiele);
gleich(gr.gruss, "Guten Abend, Max", "abends");
gleich(gr.lage, "Nächstes Spiel in 2 Tagen. 2 Spiele in den nächsten 7 Tagen.", "Lage in einem Satz");
gleich(P.grussText(new Date(2026, 10, 29, 8, 0), "", gSpiele).lage.indexOf("Heute ist Spieltag"), 0, "Spieltag am Morgen");
gleich(P.grussText(new Date(2026, 10, 29, 8, 0), "", gSpiele).gruss, "Guten Morgen", "ohne Namen kein Komma");
gleich(P.grussText(new Date(2026, 10, 28, 13, 0), "Max", gSpiele).lage, "Morgen ist Spieltag. 2 Spiele in den nächsten 7 Tagen.", "morgen");
gleich(P.grussText(new Date(2026, 11, 10, 13, 0), "Max", gSpiele).lage, "Gerade keine Einteilung.", "nichts mehr");
gleich(P.grussText(new Date(2026, 10, 29, 15, 30), "Max", gSpiele).lage, "Dein Spiel läuft gerade.", "laufendes Spiel statt naechstes in 3 Tagen");
gleich(P.grussText(new Date(2026, 10, 29, 18, 30), "Max", gSpiele).lage.indexOf("Nächstes Spiel"), 0, "nach drei Stunden wieder das naechste");

console.log("\nIm Auto");
P.setze({ profil: { slug: "ich" } });
gleich(P.autoText([{ slug: "ich", art: "biete", zusagen: [{ slug: "k1", name: "Muster, Max" }] }]), "Im Auto: nimmst Max mit", "ich fahre");
gleich(P.autoText([{ slug: "k2", name: "Beispiel, Eva", art: "biete", zusagen: [{ slug: "ich", name: "Ich, Selbst" }] }]), "Im Auto: fährst bei Eva mit", "ich fahre mit");
gleich(P.autoText([{ slug: "ich", art: "suche" }]), "Suchst eine Mitfahrt", "Gesuch");
gleich(P.autoText([{ slug: "k2", name: "Beispiel, Eva", art: "biete", zusagen: [] }]), "", "fremdes Angebot ohne mich");
P.setze({ profil: null });

console.log("\nKennung in Saisondateien (Fassung 316)");
gleich(P.saisonKennung(["2025-10-04T19:30:00+02:00", "U15", "A – B", "H", [], "2025-10-04T18:00:00+02:00|A – B"]),
  "2025-10-04T18:00:00+02:00|A – B", "sechste Spalte gewinnt (verlegtes Spiel)");
gleich(P.saisonKennung(["2025-10-04T18:00:00+02:00", "U15", "A – B", "H", []]), "2025-10-04T18:00:00+02:00|A – B", "alte Datei ohne Spalte: beginn|paarung");

console.log("\nRegeln je Spiel (Fassung 315)");
var rZeiten = [
  { gruppe: "Herren", liga: "Regionalliga West", spielzeit: "3 x 20 Minuten", pause: "15 Minuten", hinweis: "" },
  { gruppe: "Herren", liga: "Landesliga NRW", spielzeit: "3 x 20 Minuten", pause: "15 Minuten", hinweis: "" },
  { gruppe: "Frauen", liga: "Frauen 2. Liga Nord, Landesliga, Bezirksliga", spielzeit: "", hinweis: "Spielzeit und Verlängerung stehen in Anhang 2; bitte dort nachsehen und hier eintragen." },
  { gruppe: "Nachwuchs", liga: "U20, U17, U15, U13", spielzeit: "", pause: "15 Minuten, in U15 und U13 auf 5 Minuten verkürzbar",
    hinweis: "Spielzeiten je Altersklasse stehen in Anhang 4; bitte dort nachsehen und hier eintragen. Kein Body-Check bis U13, Zahnschutzpflicht ab U15." },
  { gruppe: "Nachwuchs", liga: "U11 (Kleinfeld quer, Turnier)", spielzeit: "1 x 18 Minuten" },
  { gruppe: "Nachwuchs", liga: "U9 Regionalliga", spielzeit: "18 + 21" },
  { gruppe: "Nachwuchs", liga: "U9 Landesliga", spielzeit: "18 + 18" }
];
var rDocs = [{ titel: "Anhang 5: Schiedsrichter" }, { titel: "Durchführungsbestimmungen Allgemein" }, { titel: "Anhang 2: Frauen" },
  { titel: "Anhang 3: Herren" }, { titel: "Anhang 4: Nachwuchs" }, { titel: "Anhang 7: U11" }, { titel: "Anhang 8: U7 und U9" }, { titel: "Anhang 10: U9 Kleinfeldspielformen" }];
function rTitel(g) { return g.dokumente.map(function (d) { return d.titel.split(":")[0]; }).join("|"); }
var r15 = P.regelnFuerSpiel("U15 LL", rZeiten, rDocs);
gleich(r15.gruppe, "U15", "U15 erkannt");
gleich(r15.eintrag && r15.eintrag.liga, "U20, U17, U15, U13", "U15 findet die Nachwuchszeile");
pruefe(r15.besonders.indexOf("Zahnschutz ist Pflicht (ab U15)") >= 0 && r15.besonders.join().indexOf("Body") < 0, "U15: Zahnschutz ja, Body-Check-Satz nein", r15.besonders.join(" / "));
pruefe(r15.besonders.join().indexOf("bitte") < 0, "Pflegevermerk fuer den Betreiber faellt weg", r15.besonders.join(" / "));
gleich(rTitel(r15), "Anhang 4|Durchführungsbestimmungen Allgemein|Anhang 5", "U15: Anhang 4 zuerst, dann Allgemein und Anhang 5");
var r13 = P.regelnFuerSpiel("U13 BL", rZeiten, rDocs);
pruefe(r13.besonders.indexOf("Kein Body-Check (bis U13)") >= 0 && r13.besonders.join().indexOf("Zahnschutz") < 0, "U13: kein Body-Check, kein Zahnschutz-Satz", r13.besonders.join(" / "));
gleich(P.regelnFuerSpiel("U9 Landesliga", rZeiten, rDocs).eintrag.spielzeit, "18 + 18", "U9 Landesliga nimmt die passende Stufe");
gleich(rTitel(P.regelnFuerSpiel("U9 Regionalliga", rZeiten, rDocs)), "Anhang 8|Anhang 10|Durchführungsbestimmungen Allgemein|Anhang 5", "U9: Anhang 8 und 10");
gleich(rTitel(P.regelnFuerSpiel("U11", rZeiten, rDocs)).split("|")[0], "Anhang 7", "U11: Anhang 7");
var rRL = P.regelnFuerSpiel("Senioren RLW", rZeiten, rDocs);
gleich(rRL.eintrag && rRL.eintrag.liga, "Regionalliga West", "Senioren RLW ist die Regionalliga");
gleich(rTitel(rRL).split("|")[0], "Anhang 3", "Herren: Anhang 3");
gleich(P.regelnFuerSpiel("Landesliga Herren", rZeiten, rDocs).eintrag.liga, "Landesliga NRW", "Landesliga Herren");
var rFr = P.regelnFuerSpiel("Frauen Landesliga", rZeiten, rDocs);
gleich(rTitel(rFr).split("|")[0], "Anhang 2", "Frauen: Anhang 2");
gleich(rFr.besonders.length, 0, "Frauen: nur der Pflegevermerk - also nichts");
var rDnl = P.regelnFuerSpiel("DNL Division 1", rZeiten, rDocs);
pruefe(rDnl.deb && !rDnl.eintrag && !rDnl.dokumente.length, "DNL: DEB-Spiel, keine EHV-Zeilen und -Anhaenge");
pruefe(P.regelnFuerSpiel("Oberliga Nord", rZeiten, rDocs).deb, "Oberliga: DEB");
pruefe(!P.regelnFuerSpiel("U17 Oberliga", rZeiten, rDocs).deb, "U17 Oberliga ohne Vorgabe: kein DEB (wie die Abrechnung)");
pruefe(P.regelnFuerSpiel("U17 Oberliga", rZeiten, rDocs, true).deb, "Vorgabe aus der Abrechnung gewinnt");

console.log("\nMarken aus stand.json");
gleich(P.markeAus({ marken: { "daten.json": "abc123" } }, "daten.json"), "abc123", "Marke wird gelesen");
gleich(P.markeAus({ stand: "x" }, "daten.json"), null, "ohne Marken: null");
gleich(P.markeAus(null, "daten.json"), null, "ohne stand.json: null");
gleich(P.markeAus({ marken: { "archiv/2025-26.json": "s1" } }, "archiv/2025-26.json"), "s1", "Saisondatei mit Marke");
gleich(P.adresseMit("archiv/2025-26.json.bin", "s1"), "archiv/2025-26.json.bin?m=s1", "Saisondatei: feste Adresse");
gleich(P.adresseMit("daten.json.bin", "abc123"), "daten.json.bin?m=abc123", "mit Marke feste Adresse");
pruefe(/^daten\.json\.bin\?\d+$/.test(P.adresseMit("daten.json.bin", null)), "ohne Marke mit Uhrzeit", P.adresseMit("daten.json.bin", null));


// ------------------------------------------------------------- Spiel-ID
// Fassung 320. Dieselben Werte stehen in tests/test_esrw.py fuer
// spiel_nr() - weicht eine Seite ab, finden Link und Suche nichts.
console.log("\nSpiel-ID");
gleich(P.spielNr("2026-10-03T19:00:00+02:00|Düsseldorfer EG - ESC Dresden"), "ZTB9W-X6YFN", "Kennung mit Umlaut");
gleich(P.spielNr("2025-09-14T17:00:00+02:00|Herner EV 1b - Kölner EC"), "X9F7V-2J95S", "zweite Kennung");
gleich(P.spielNr("x"), "C9NWC-21HQN", "kurze Kennung");
pruefe(P.istSpielNr("ztb9w-x6yfn") && P.istSpielNr("ZTB9WX6YFN"), "ID klein und ohne Strich erkannt");
pruefe(!P.istSpielNr("2026-10-03T19:00:00+02:00|A - B"), "eine Kennung ist keine ID");
pruefe(P.spielNr(P.kennungVon({ id: "k1" })) === P.spielNr("k1"), "die ID haengt an der Kennung, nicht an Anstoss und Paarung");


// ------------------------------------------------- Zuordnung aus der Pflege
// Fassung 333: eine Zuordnung (vereine_extra) wirkt jetzt sofort in der
// App. Gesucht wird wie in esrw_ical.finde_halle - Ortsangabe vor
// Heimverein, Mannschaftszusatz ("1b", "U17") faellt weg.
console.log("\nZuordnung aus der Pflege");
var ZUO = {};
ZUO[P.vereinSchluessel("EV Probestadt")] = "Halle Probe";
ZUO[P.vereinSchluessel("Essen")] = "Eishalle Essen";
ZUO[P.vereinSchluessel("Düsseldorfer EG")] = "Halle D";
gleich(P.zuordnungFuer("EV Probestadt - SC Gast", ZUO), "Halle Probe", "Heimverein genau");
gleich(P.zuordnungFuer("EV Probestadt 1b - SC Gast", ZUO), "Halle Probe", "Heimverein mit Zusatz 1b");
gleich(P.zuordnungFuer("EV Probestadt U17 - SC Gast", ZUO), "Halle Probe", "Heimverein mit Zusatz U17");
gleich(P.zuordnungFuer("Duesseldorfer EG - X", ZUO), "Halle D", "Umlaut ausgeschrieben findet die Zuordnung");
gleich(P.zuordnungFuer("SC Fremd - EV Probestadt in Essen", ZUO), "Eishalle Essen", "Ortsangabe vor Heimverein");
gleich(P.zuordnungFuer("EV Probestadt - SC Gast in Essen !!!", ZUO), "Eishalle Essen", "Ortsangabe mit Ausrufezeichen");
// Fassung 345: der Ort steht nicht mehr in der Paarung, sondern daneben
gleich(P.zuordnungFuer("EV Probestadt - SC Gast", ZUO, "Essen"), "Eishalle Essen", "ort_hinweis vor Heimverein");
gleich(P.zuordnungFuer("EV Probestadt - SC Gast", ZUO, "Nirgendwo"), null, "unbekannter Ort: nicht die Halle des Heimvereins");
// Fassung 347: Symbol und Tagesgruppe im Mitteilungsverlauf
gleich(P.mitteilungIkone({ tag: "pflege", url: "./#mitglieder/admin/hallen" }), "i-shield", "Pflege-Push: Schild");
gleich(P.mitteilungIkone({ url: "./#mitglieder/admin/adressen" }), "i-shield", "Admin-Ziel ohne Tag: Schild");
gleich(P.mitteilungIkone({ tag: "sammel", url: "./#mitteilungen" }), "i-list", "Sammelnachricht");
gleich(P.mitteilungIkone({ tag: "woche", url: "./#plan" }), "i-cal", "Wochenvorschau");
gleich(P.mitteilungIkone({ tag: "rechnung-12" }), "i-euro", "offene Rechnung");
gleich(P.mitteilungIkone({ titel: "In ~25 Min. losfahren", url: "./#spiel/x" }), "i-route", "Abfahrt vor Spieltag");
gleich(P.mitteilungIkone({ titel: "Heute 19:30", url: "./#spiel/x" }), "i-clock", "Spieltag");
gleich(P.mitteilungIkone({ tag: "marke-abc" }), "i-note", "markiertes Spiel");
gleich(P.mitteilungIkone({}), "i-bell", "unbekannt: Glocke");
var JETZT = new Date(2026, 11, 8, 12, 0).getTime();
gleich(P.mitteilungGruppe(new Date(2026, 11, 8, 0, 5).getTime(), JETZT), "Heute", "kurz nach Mitternacht ist heute");
gleich(P.mitteilungGruppe(new Date(2026, 11, 7, 23, 59).getTime(), JETZT), "Gestern", "kurz vor Mitternacht ist gestern");
gleich(P.mitteilungGruppe(new Date(2026, 11, 6, 23, 59).getTime(), JETZT), "Älter", "vorgestern ist älter");
// Fassung 348: Verlauf nach Art, Aenderungen in Klartext
gleich(P.mitteilungGruppeArt({ tag: "pflege" }), "admin", "Pflege gehört zu Admin");
gleich(P.mitteilungGruppeArt({ tag: "rechnung-3" }), "geld", "Rechnung gehört zu Abrechnung");
gleich(P.mitteilungGruppeArt({ titel: "Spiel verlegt", url: "./#spiel/x" }), "spiele", "Verlegung gehört zu Spiele");
gleich(P.mitteilungIkone({ titel: "Neues Spiel für dich", url: "./#spiel/x" }), "i-plus", "neues Spiel: Plus");
gleich(P.mitteilungIkone({ titel: "3 Änderungen: 2 neu, 1 abgesetzt", url: "./#aenderungen" }), "i-swap", "mehrere Änderungen");
gleich(P.aendRolle("Sa 12.12. 17:00 Uhr – HSR · LL · A – B"), "HSR", "Rolle aus dem Protokolltext");
gleich(P.aendOhneRolle("Sa 12.12. 17:00 Uhr – HSR · LL · A – B"), "Sa 12.12. 17:00 Uhr – LL · A – B", "Rolle weg");
gleich(P.aendOhneRolle("Sa 12.12. 17:00 Uhr – LL · A – B"), "Sa 12.12. 17:00 Uhr – LL · A – B", "Liga bleibt stehen");
gleich(P.aendName("Mustermann, Max"), "Max Mustermann", "Vorname zuerst");
var FT = P.aendFeldText({ feld: "Anstoß", vorher: "17:00 Uhr", nachher: "18:30 Uhr" });
gleich(FT.vorher + "|" + FT.nachher + "|" + FT.plus, "17:00|18:30 Uhr|1 Std. 30 Min. später", "Anstoß mit Abstand");
gleich(FT.feld, "Bully", "altes Feld Anstoss heisst jetzt Bully");
gleich(P.aendUeberschrift({ art: "geaendert", felder: [{ feld: "Bully" }] }), "Spiel verlegt", "Bully geaendert: verlegt");
pruefe(P.istVerlegung({ art: "geaendert", felder: [{ feld: "Bully" }] }), "Bully ist eine Verlegung");
gleich(P.aendFeldText({ feld: "Treffpunkt", vorher: "16:15 Uhr", nachher: "16:00 Uhr" }).plus, "15 Min. früher", "früher");
gleich(P.aendFeldText({ feld: "Datum", vorher: "05.12.2026", nachher: "12.12.2026" }).plus, "7 Tage später", "Datum eine Woche später");
gleich(P.aendFeldText({ feld: "Halle", vorher: "Alt", nachher: "Neu" }).plus, "", "Halle ohne Abstand");
gleich(P.aendUeberschrift({ art: "geaendert", felder: [{ feld: "Treffpunkt" }, { feld: "Anstoß" }] }), "Spiel verlegt", "Anstoß macht verlegt");
gleich(P.aendUeberschrift({ art: "geaendert", felder: [{ feld: "Halle" }] }), "Andere Halle", "Halle");
gleich(P.aendUeberschrift({ art: "neu", rollen: ["HSR"] }), "Neu eingeteilt als HSR", "neu mit Rolle");
gleich(P.aendUeberschrift({ art: "neu", rollen: ["HSR", "LSR"] }), "Neu eingeteilt", "neu, mehrere Personen");
gleich(P.aendUeberschrift({ art: "entfallen" }), "Spiel abgesetzt", "abgesetzt");
var J0 = new Date(2026, 11, 8, 12, 0).getTime();
// Fassung 351: Rollen-Zeichen erklaert
gleich(P.rollenErklaerung("HSR").indexOf("Rote Binde: "), 0, "HSR: rote Binde");
gleich(P.rollenErklaerung("LSR").indexOf("Gestreift: "), 0, "LSR: gestreift");
gleich(P.rollenLegende([{ rolle: "HSR" }, { rolle: "LSR" }, { rolle: "LSR" }]).length, 2, "Legende: Binde und Streifen");
gleich(P.rollenLegende([{ rolle: "SR" }, { rolle: "SR" }])[0][0], "SR", "2er-System: nur gestreift");
gleich(P.rollenLegende([{ rolle: "" }]).length, 0, "ohne Rolle keine Legende");
// Fassung 350: Blaettern und Bestenliste
gleich(JSON.stringify(P.nachbarIn(["a", "b", "c"], "b")), JSON.stringify({ vor: "a", nach: "c", nr: 2, von: 3 }), "Nachbarn in der Mitte");
gleich(P.nachbarIn(["a", "b"], "a").vor, null, "erstes Spiel: kein voriges");
gleich(P.nachbarIn(["a", "b"], "x"), null, "fremdes Spiel: kein Blaettern");
var RW = { A: { gesamt: 4.62, n: 3 }, B: { gesamt: 4.58, n: 5 }, C: { gesamt: 3.1, n: 1 }, D: { gesamt: 4.9, n: 2, kabine: 5 } };
gleich(P.rangFolge(RW, "gesamt").map(function (e) { return e.name + e.rang; }).join(","), "D1,B2,A2,C4", "gleicher Wert = gleicher Platz, mehr Stimmen vorn");
gleich(P.rangFolge(RW, "kabine").length, 1, "Teilwertung nur, wo bewertet");
gleich(P.rangFolge(RW, "gesamt", { C: 1 }).map(function (e) { return e.name + e.rang; }).join(","), "C1", "nur meine Hallen");
// Fassung 349: Abstand-Pille im Spielplan
gleich(P.abstandText(new Date(2026, 11, 12, 17, 0).getTime(), J0).text, "in 4 Tagen", "Pille: in 4 Tagen");
gleich(P.abstandText(new Date(2026, 11, 9, 17, 0).getTime(), J0).text, "morgen", "Pille: morgen");
gleich(P.abstandText(new Date(2026, 11, 21, 17, 0).getTime(), J0).text, "in 13 Tagen", "Pille: 13 Tage noch");
gleich(P.abstandText(new Date(2026, 11, 22, 17, 0).getTime(), J0), null, "Pille: ab 14 Tagen keine");
gleich(P.abstandText(new Date(2026, 11, 7, 17, 0).getTime(), J0), null, "Pille: gestern keine");
gleich(P.aendAbstand(new Date(2026, 11, 8, 19, 0).getTime(), J0).text, "heute", "heute");
gleich(P.aendAbstand(new Date(2026, 11, 9, 19, 0).getTime(), J0).text, "morgen", "morgen");
gleich(P.aendAbstand(new Date(2026, 11, 12, 17, 0).getTime(), J0).text, "in 4 Tagen", "in 4 Tagen");
gleich(P.aendAbstand(new Date(2026, 11, 8, 8, 0).getTime(), J0).text, "vorbei", "heute früh ist vorbei");
gleich(P.aendZusammenfassung([{ art: "neu" }, { art: "neu" }, { art: "geaendert", felder: [{ feld: "Anstoß" }] }, { art: "entfallen" }]),
  "2 neu eingeteilt · 1 verlegt · 1 abgesetzt", "Zusammenfassung");
gleich(P.zuordnungFuer("SC Unbekannt - EV Probestadt", ZUO), null, "Gastverein zaehlt nicht");
gleich(P.zuordnungFuer("EV - X", ZUO), null, "zu kurze Reste treffen nichts");

// ------------------------------------------------------- Liga-Kurzname
// Fassung 339: nur lange Namen kuerzen, die Kuerzel von esrw.de bleiben.
console.log("\nLiga-Kurzname");
gleich(P.ligaKurz("U15 RLA"), "U15 RLA", "esrw-Kuerzel bleibt");
gleich(P.ligaKurz("Senioren RLW"), "Senioren RLW", "12 Zeichen bleiben");
gleich(P.ligaKurz("DNL Division 1"), "DNL Div. 1", "Division gekuerzt");
gleich(P.ligaKurz("Frauen Pokal Gr.A"), "Frauen Pokal A", "Gruppe faellt weg");
gleich(P.ligaKurz("Senioren Pokal NRW"), "Sen. Pokal NRW", "Senioren lang gekuerzt");
gleich(P.ligaKurz(""), "", "leer bleibt leer");
// Version 1.01: "U15 Regionalliga" endete in der Plankarte mit "..."
gleich(P.ligaKurz("U15 Regionalliga"), "U15 RL", "Regionalliga wie bei esrw.de");
gleich(P.ligaKurz("Landesliga Herren"), "LL Herren", "Landesliga gekuerzt");
gleich(P.ligaKurz("U13 Bezirksliga"), "U13 BZL", "Bezirksliga gekuerzt");
gleich(P.ligaKurz("Frauen Bundesliga"), "Frauen BL", "Bundesliga gekuerzt");
gleich(P.ligaKurz("U17 Oberliga"), "U17 Oberliga", "kurz genug bleibt");

// ---------------------------------------------------------- Sommerpause
console.log("\nSommerpause");
var SP = [{ beginn: "2027-04-18T18:00:00", vergangen: true }, { beginn: "2027-03-01T18:00:00", vergangen: true }];
var lageJuni = P.pausenLage(new Date(2027, 5, 10), SP);
gleich(!!lageJuni, true, "Juni ohne Spiel: Pause");
gleich(lageJuni && lageJuni.saison, "2026/27", "Saison des letzten Spiels");
var lageJuli = P.pausenLage(new Date(2027, 6, 20), SP);
gleich(lageJuli && lageJuli.saison, "2026/27", "im Juli noch die alte Saison, nicht 2027/28");
gleich(P.pausenLage(new Date(2027, 1, 10), []), null, "Februar ist keine Sommerpause");
gleich(P.pausenLage(new Date(2027, 7, 10), SP.concat([{ beginn: "2027-09-05T18:00:00", vergangen: false }])), null, "kommendes Spiel: keine Pause");
gleich(P.pausenLage(new Date(2027, 4, 2), []).letzte, null, "ganz ohne Spiele: ohne Saison");

// ------------------------------------------------------ Laufende Saison
// Fassung 339: im Juli ohne neues Spiel noch die alte Saison.
console.log("\nLaufende Saison");
var JS = [["2025/26", 9], ["2026/27", 14]];
gleich(P.laufendeSaison(new Date(2027, 6, 20), "2027/28", [], JS), "2026/27", "Juli ohne Spiel: Vorsaison");
gleich(P.laufendeSaison(new Date(2027, 7, 20), "2027/28", [{ beginn: "2027-09-04T18:00:00" }], JS), "2027/28", "geplantes Spiel der neuen Saison");
gleich(P.laufendeSaison(new Date(2027, 7, 20), "2027/28", [], JS.concat([["2027/28", 1]])), "2027/28", "schon gepfiffen in der neuen");
gleich(P.laufendeSaison(new Date(2027, 11, 2), "2027/28", [], JS), "2027/28", "Dezember: immer die Saison nach Datum");
gleich(P.laufendeSaison(new Date(2027, 6, 20), "2027/28", [], []), "2027/28", "ganz ohne Spiele: nach Datum");
gleich(P.saisonZahl({ saison: 0, je_saison: JS }, "2026/27"), 14, "Zahl aus je_saison");
gleich(P.vorsaisonBisHeute({ je_saison: [["2026/27", 14]], vorsaison_bis_heute: 0 }, "2026/27"), null, "Vorsaison: steht nicht im Archiv, also kein Vergleich");
gleich(P.vorsaisonBisHeute({ je_saison: [["2025/26", 9], ["2026/27", 14]], vorsaison_bis_heute: 4 }, "2026/27"), 4, "Vorsaison: bis zum selben Tag");
gleich(P.saisonAuswahl([{ liga: "RLW", saison: "2026/27", v: 1 }, { liga: "RLW", saison: "2027/28", v: 2 }, { liga: "LL", saison: "2026/27", v: 3 },
  { liga: "BL", saison: "2028/29", v: 4 }], "liga", "2027/28").map(function (z) { return z.v; }).join(), "2,3", "neueste bis zur laufenden, Zukunft noch nicht");
gleich(P.saisonAuswahl([{ liga: "RLW", v: 1 }], "liga", "2027/28").length, 1, "Zeilen ohne Saison gelten");

// ------------------------------------------------- Saison-Motiv (344)
gleich(P.saisonMotiv(new Date(2026, 8, 1)).art, "start", "1. September: Saisonstart");
gleich(P.saisonMotiv(new Date(2026, 9, 15)).schluessel, "start-2026", "15. Oktober noch Saisonstart");
pruefe(P.saisonMotiv(new Date(2026, 9, 16)) === null, "16. Oktober kein Motiv mehr");
pruefe(P.saisonMotiv(new Date(2026, 11, 6)) === null, "Dezember kein Motiv");
gleich(P.saisonMotiv(new Date(2027, 2, 1)).schluessel, "playoffs-2027", "1. Maerz: Playoffs");
gleich(P.saisonMotiv(new Date(2027, 3, 15)).art, "playoffs", "15. April noch Playoffs");
pruefe(P.saisonMotiv(new Date(2027, 3, 16)) === null, "16. April vorbei");

// Fassung 352: Binde im Kalendertitel
gleich(P.kalTitelRolle("HSR", { rolle: true, binde: true }), "🟥 ", "Kalender: rote Binde");
gleich(P.kalTitelRolle("LSR", { rolle: true, binde: true }), "▦ ", "Kalender: gestreift");
gleich(P.kalTitelRolle("SR", { rolle: true, binde: false }), "SR · ", "Kalender: Binde aus");
gleich(P.kalTitelRolle("HSR", { rolle: false, binde: true }), "", "Kalender: Rolle aus");

// Fassung 353: Kalenderblatt in den Einstellungen
gleich(P.kalAlarmMinuten("-PT30M"), 30, "Wecker 30 Min.");
gleich(P.kalAlarmMinuten("-PT1H"), 60, "Wecker 1 Std.");
gleich(P.kalAlarmMinuten("-P1D"), 1440, "Wecker Tag vorher");
gleich(P.kalAlarmMinuten("-P"), null, "leerer Wecker");
gleich(P.kalAlarmMinuten("quatsch"), null, "unbekannter Wecker");
(function () {
  var w = { rolle: true, binde: false, liga: false, halle: true, gespann: false, beginn: "treffpunkt", ende: "spiel",
            alarme: ["-PT30M", "-P1D", "-PT2H"] };
  var b = P.kalBlatt(w, 60, 150);
  gleich(b.zeit, "16:00–19:30", "Blatt: Treffpunkt bis Spielende");
  gleich(b.wecker.map(function (x) { return x.uhr; }).join(","), "14:00,15:30", "Blatt: Wecker am Tag, fruehester zuerst");
  gleich(b.vortag.join(","), "Fr 16:00", "Blatt: Wecker am Vortag");
  gleich(b.ab + "-" + b.ende, "14-20", "Blatt: Raster vom fruehesten Wecker bis zum Ende");
  gleich(b.titel, "HSR · Herforder EV – Krefelder EV · Eishalle Herford", "Blatt: Titel wie im Kalender");
  w.beginn = "anstoss"; w.ende = "zuhause"; w.alarme = [];
  b = P.kalBlatt(w, 60, 150);
  gleich(b.zeit, "17:00–20:10 (ca.)", "Blatt: Anpfiff bis zuhause, geschaetzt");
  gleich(b.ab + "-" + b.ende + "-" + b.wecker.length, "17-21-0", "Blatt: ohne Wecker");
})();

// Fassung 356: "Gesehen" im Gespann
(function () {
  function v(slug, stand, feld, art) { return { slug: slug, stand: stand, kennung: "k1", art: art || "geaendert", felder: [{ feld: feld, vorher: "a", nachher: "b" }] }; }
  var pl = [v("anna", "2026-12-01T10:00:00+01:00", "Datum"), v("bo", "2026-12-01T10:00:00+01:00", "Datum"),
            v("anna", "2026-12-05T10:00:00+01:00", "Anstoß"), v("cem", "2026-12-05T10:00:00+01:00", "Anstoß"),
            v("bo", "2026-12-06T10:00:00+01:00", "Rolle"), v("bo", "2026-12-07T10:00:00+01:00", "Gespann"),
            v("bo", "2026-12-08T10:00:00+01:00", "Datum", "entfallen")];
  pruefe(P.istVerlegung(pl[0]) && P.istVerlegung({ art: "geaendert", felder: [{ feld: "Rolle" }, { feld: "Halle" }] }), "Verlegung: Zeit oder Halle");
  pruefe(!P.istVerlegung(pl[4]) && !P.istVerlegung(pl[6]) && !P.istVerlegung({ art: "geaendert" }), "keine Verlegung: Rolle, Absetzung, ohne Felder");
  var l = P.letzteVerlegung(pl, "k1");
  gleich(l.slugs.join(), "anna,cem", "die juengste Verlegung und wen sie betrifft");
  gleich(P.letzteVerlegung(pl, "k2"), null, "anderes Spiel");
  gleich(P.letzteVerlegung(pl, null), null, "ohne Kennung nichts");
  var st = P.gesehenStand(l, [{ slug: "anna", stand: "2026-12-05T09:00:00Z", gesehen_am: "x" }, { slug: "cem", stand: "2026-12-01T09:00:00Z", gesehen_am: "y" }],
    [{ slug: "anna", name: "A" }, { slug: "cem", name: "C" }, { slug: "neu", name: "N" }, { slug: null, name: "Offen" }]);
  gleich(st.map(function (z) { return z.slug + (z.am ? "+" : "-"); }).join(), "anna+,cem-", "alter Vermerk gilt nach neuer Verlegung nicht, wer spaeter dazukam fehlt");
})();

// Fassung 356: Extras
(function () {
  require(path.join(WURZEL, "docs", "extras.js"));
  var E = window.Extras.pruefstand, t = 1e12, std = 3600000;
  function tafel(jetzt) { var s = E.tafelStand(jetzt, t, t + 1.25 * std); return s.was + " " + s.felder.map(function (f) { return f[1] + f[0].charAt(0); }).join(" "); }
  gleich(tafel(t - 50 * std), "bis zum Treffpunkt 02T 02S 00M", "Tafel: ueber einen Tag");
  gleich(tafel(t - 24 * std), "bis zum Treffpunkt 01T 00S 00M", "Tafel: genau ein Tag");
  gleich(tafel(t - 24 * std + 1), "bis zum Treffpunkt 01T 00S 00M", "Tafel: aufgerundet, nicht 24:00:00");
  gleich(tafel(t - 24 * std + 1000), "bis zum Treffpunkt 23S 59M 59S", "Tafel: unter einem Tag mit Sekunden");
  gleich(tafel(t - 1), "bis zum Treffpunkt 00S 00M 01S", "Tafel: letzte Sekunde");
  gleich(tafel(t), "bis zum Bully 01S 15M 00S", "Tafel: ab Treffpunkt bis zum Bully");
  gleich(tafel(t + 1.25 * std), "Spiel läuft 00S 00M 00S", "Tafel: Spiel beginnt");
  gleich(tafel(t + 2 * std), "Spiel läuft 00S 45M 00S", "Tafel: zaehlt die Spielzeit hoch");
  // Jede Strafe der Tabelle braucht eine Auskunft - neue Namen fallen hier auf
  var st = require(path.join(WURZEL, "docs", "strafen.json"));
  var namen = st.strafen.map(function (s) { return s.name; }).concat([st.faustkampf.name]);
  gleich(namen.filter(function (n) { return !E.zeichenFuer(n); }).join(), "", "Handzeichen: zu jeder Strafe eine Auskunft");
  gleich(namen.filter(function (n) { return !E.zeichenFuer(n).zeichen; }).join(), "Kleine Bankstrafe,Kopfstoß,Treten,Slew-Footing", "Handzeichen: ohne eigenes Zeichen laut Regelbuch");
  gleich(E.zeichenFuer("Gibt es nicht"), null, "Handzeichen: unbekannte Strafe");

  // Fassung 357: Stempelheft
  gleich(E.stempelOrt("Eissporthalle Essen-West", "Curtiusstr. 2, 45144 Essen"), "Essen", "Stempel: Ort aus der Adresse");
  gleich(E.stempelOrt("Eissporthalle Bergisch Gladbach", "Saaler Mühle 100, 51429 Bergisch Gladbach"), "Bergisch Gladbach", "Stempel: Ort aus zwei Woertern");
  gleich(E.stempelOrt("Eissporthalle Wiehl", ""), "Wiehl", "Stempel: ohne Adresse das Wort aus dem Namen");
  gleich(E.stempelOrt("Eishalle", null), "Eishalle", "Stempel: gar kein Ort");
  var h = 3600000, jetzt = Date.parse("2026-12-10T12:00:00Z");
  function sp(halle, stunden) { return { halle: halle, beginn: new Date(jetzt + stunden * h).toISOString() }; }
  var heft = E.stempelListe([sp("B", -50), sp("A", -20), sp("B", -900), sp("B", 30), sp("D", 90), sp("C", 40), sp("", -5), { halle: "A" }, sp("Fremd", -700)],
    ["A", "B", "C", "D", "Z", "E"], { Z: "Weg 1, 12345 Aachen", E: "Weg 2, 12345 Unna" }, jetzt);
  gleich(heft.map(function (x) { return x.name + x.n; }).join(" "), "B2 Fremd1 A1 C0 D0 Z0 E0",
    "Stempelheft: nach dem ersten Spiel, dann mit kommendem Spiel, dann nach Ort");
  gleich(heft[0].erste, jetzt - 900 * h, "Stempelheft: das erste Spiel zaehlt");
  gleich(heft.filter(function (x) { return !x.bekannt; }).map(function (x) { return x.name; }).join(), "Fremd", "Stempelheft: Halle ohne eigene Seite");

  // Fassung 358: Kabinentuer und Strichliste
  function schrift(t) { var l = E.buchstaben(t); return l && l.map(function (b) { return b[0] + (b[1].length || ""); }).join(""); }
  gleich(schrift("Jörg Müller-Voß"), "JO1RG MU1LLER-VOSS", "Handschrift: Umlaute als Punkte, ß als SS");
  gleich(schrift("Łukasz Żółć"), "ŁUKASZ Z1O1ŁC1", "Handschrift: polnische Zeichen bleiben");
  gleich(schrift("Çağdaş Işık"), "C1AG1DAS1 IS1IK", "Handschrift: tuerkische Zeichen bleiben");
  gleich(E.buchstaben("Иван"), null, "Handschrift: fremde Schrift faellt auf die gewoehnliche zurueck");
  gleich(E.buchstaben(""), null, "Handschrift: leer");
  gleich(E.zweiZeilen("Jörg Müller").join("|"), "Jörg Müller", "Klebeband: kurzer Name in einer Zeile");
  gleich(E.zweiZeilen("Maximilian von Schmidt-Berghoff").join("|"), "Maximilian von|Schmidt-Berghoff", "Klebeband: langer Name auf zwei Zeilen");
  gleich(E.zweiZeilen("Donaudampfschifffahrtsgesell").length, 1, "Klebeband: langer Name ohne Leerzeichen");
  function tafelZeilen(jetzt, vor, monat) { return E.strichMonate(jetzt, vor, monat).map(function (z) { return z.m + ":" + z.n + (z.vor === null ? "" : "/" + z.vor); }).join(" "); }
  var diese = [0, 0, 0, 0, 0, 0, 0, 1, 2, 0, 4, 1], letzte = [3, 2, 1, 1, 0, 0, 0, 1, 3, 4, 5, 3];
  gleich(tafelZeilen(diese, letzte, 12), "8:1/1 9:2/3 10:0/4 11:4/5 12:1/3", "Strichliste: August bis zum laufenden Monat");
  gleich(tafelZeilen(diese, null, 2), "8:1 9:2 10:0 11:4 12:1 1:0 2:0", "Strichliste: ohne Vorsaison, ueber den Jahreswechsel");
  gleich(tafelZeilen([1, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0], null, 7).split(" ").length, 10, "Strichliste: in der Sommerpause die ganze Saison");
  gleich(tafelZeilen([0, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0], null, 8), "7:2 8:1", "Strichliste: Juli nur, wenn dort gepfiffen wurde");
  gleich(tafelZeilen([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], letzte, 9), "", "Strichliste: noch kein Spiel, keine Tafel");
  gleich(tafelZeilen(undefined, letzte, 9), "", "Strichliste: alte Daten ohne Monate der Saison");

  // Fassung 364: Spielbogen. Zeiten ohne Zone, gerechnet wird in Ortszeit.
  function bs(beginn, halle, liga, rolle, leute) {
    var d = new Date(beginn), j = d.getFullYear(), s = d.getMonth() > 5 ? j + "/" + String(j + 1).slice(2) : (j - 1) + "/" + String(j).slice(2);
    return { beginn: beginn, saison: s, halle: halle, liga: liga, besetzung: [{ slug: "ich", name: "Ich, Bin", rolle: rolle }].concat(leute || []) };
  }
  var an = { slug: "anna", name: "Adler, Anna", rolle: "LSR" }, ohne = { slug: null, name: "Ohne, Konto", rolle: "SR" };
  var bsp = [bs("2026-12-20T18:00", "A", "U13", "HSR", [an]), bs("2026-09-05T08:30", "A", "U9", "SR", [ohne]), bs("2026-09-05T11:00", "A", "U9", "SR", [ohne]), bs("2026-09-06T20:00", "B", "DNL", "HSR", [an]),
    bs("2026-11-14T18:00", "A", "U13", "LSR", [an, ohne]), bs("2026-11-22T18:00", "A", "U13", "HSR", [an]), bs("2026-11-29T18:00", "A", "U13", "HSR"),
    bs("2025-09-10T18:00", "C", "U13", "SR"), bs("2025-12-09T18:00", "C", "U13", "SR"), bs("2025-12-15T18:00", "C", "U13", "SR"), bs("2026-03-01T18:00", "C", "U13", "SR")];
  function bogen(spiele, saison, jetzt) { return E.bogenDaten({ spiele: spiele, saison: saison, slug: "ich", jetzt: new Date(jetzt).getTime() }); }
  function ergebnis(b) { return b.n + " = " + b.drittel.map(function (x) { return x.n + ":" + x.vor; }).join(" ") + " / " + b.vor; }
  var bo = bogen(bsp, "2026/27", "2026-12-10T12:00");
  gleich(ergebnis(bo), "6 = 3:1 3:1 null:null / 2", "Spielbogen: Drittel, Vorsaison nur bis zum selben Tag, was noch kommt bleibt leer");
  gleich([bo.kommt, bo.laeuft, bo.erstes, bo.letztes].join(" "), "1 true 2026-09-05T08:30 2026-11-29T18:00", "Spielbogen: angesetzte Spiele zaehlen nicht mit");
  gleich([bo.rollen.HSR, bo.rollen.LSR, bo.rollen.SR].join(), "3,1,2", "Spielbogen: eigene Rollen");
  gleich(bo.leute.map(function (p) { return p.name + p.n + p.rolle; }).join(" | "), "Adler, Anna3LSR | Ohne, Konto3SR", "Spielbogen: Gespann ohne einen selbst, auch ohne Konto");
  gleich(bo.strafen.map(function (x) { return x.was + " " + x.n + " " + x.min; }).join(" | ") + " = " + bo.minuten,
    "Unsportliche Uhrzeit 1 2 | Spielverzögerung 1 2 | Zu viele Spiele auf dem Eis 1 2 | Halten 1 2 = 8", "Spielbogen: Strafen");
  gleich(bo.vorfaelle.join(" | "), "Stärkster Monat: November, 3 Spiele | Vollstes Wochenende: 05./06.09., 3 Spiele", "Spielbogen: besondere Vorkommnisse");
  gleich(ergebnis(bogen(bsp, "2025/26", "2026-12-10T12:00")), "4 = 1:null 2:null 1:null / null", "Spielbogen: alte Saison, davor steht nichts im Archiv");
  gleich(bogen(bsp, "2025/26", "2026-12-10T12:00").laeuft, false, "Spielbogen: alte Saison ist zu Ende");
  gleich(bogen([], "2026/27", "2026-12-10T12:00").n, 0, "Spielbogen: noch kein Spiel");
  gleich(schrift("05./06.09., 3: (1b)"), "05./06.09., 3: (1B)", "Handschrift: Satzzeichen");

  // Fassung 365: Sammelkarte
  function karte(s, abz) { return E.kartenDaten({ name: "Muster, Max", s: s, saison: "2026/27", abzeichen: abz }); }
  function zeilen(k) { return k.zeilen.concat([k.summe]).map(function (z) { return z.map(function (n) { return n === null ? "-" : n; }).join(":"); }).join(" "); }
  var st = { gesamt: 32, rollen: { HSR: 20, LSR: 12 }, je_saison: [["2026/27", 32]], saisons: { "2026/27": { rollen: { HSR: 20, LSR: 12 } } }, hallen_alle: [["Essen", 9]], anzahl: { hallen: 7 } };
  var ka = karte(st);
  gleich([ka.vorname, ka.nachname, ka.rolle, ka.saisons, ka.stufe[1]].join(), "Max,Muster,HSR,1,Eis", "Sammelkarte: Vorderseite");
  gleich(zeilen(ka), "2026/27:32:20:12:0 Gesamt:32:20:12:0", "Sammelkarte: eine Saison");
  gleich(ka.stufeText, "Noch ein Rand aus Eis, Bronze ab 100.", "Sammelkarte: Rand unter 100 Spielen");
  ka = karte(Object.assign({}, st, { gesamt: 427, frueher: { liste: [["2025/26", 45], ["2024/25", 50]], davor: [300, 7], saisons: 9, spiele: 395 } }), 12);
  gleich(zeilen(ka), "2026/27:32:20:12:0 2025/26:45:-:-:- 2024/25:50:-:-:- davor:300:-:-:- Gesamt:427:20:12:0", "Sammelkarte: Nachgetragenes ohne Rollen");
  gleich([ka.saisons, ka.stufe[1], ka.fakten.length, ka.stufeText].join("|"), "10|Silber|3|Silberrand ab 250 Spielen, Gold ab 500.", "Sammelkarte: Rand zählt Nachgetragenes mit");
  ka = karte({ gesamt: 80, rollen: { SR: 80 }, je_saison: [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return ["202" + n + "/2" + (n + 1), 10]; }) });
  gleich([ka.zeilen.length, ka.zeilen[0][0], ka.zeilen[5].slice(0, 2).join(" "), ka.saisons, ka.rolle].join("|"), "6|2028/29|davor 30|8|SR", "Sammelkarte: viele Saisons passen auf die Karte");
})();

// Fassung 365: Zahlen je Saison und selbst nachgetragene Saisons
(function () {
  var alt = { rollen: { HSR: 3 }, hallen: [["A", 3]], monate: [9, 9], monate_saison: [1, 2] };
  gleich(P.saisonDetail(alt, "2026/27").monate.join(), "1,2", "Je Saison: Datei vom alten Lauf, Monate der laufenden Saison");
  var neu = { rollen: { HSR: 9 }, saisons: { "2025/26": { rollen: { HSR: 6 } }, "2026/27": { rollen: { HSR: 3 }, hallen: [["B", 3]] } } };
  gleich(P.saisonDetail(neu, "2025/26").rollen.HSR + " " + P.saisonDetail(neu, "2026/27").hallen[0][0], "6 B", "Je Saison: jede für sich");
  gleich(P.saisonDetail(null, "2026/27").hallen.length, 0, "Je Saison: ohne Statistik leer");
  gleich([2025, 1999, 2008].map(P.saisonVonJahr).join(), "2025/26,1999/00,2008/09", "Saisonname aus dem Jahr");
  var f = P.frueherAus('{"2024":50,"2025":45,"2026":99,"1900":5,"2023":0,"davor":[300,7]}', [["2026/27", 32]]);
  gleich(f.liste.join(" ") + " " + f.davor + " = " + f.spiele + " in " + f.saisons, "2025/26,45 2024/25,50 300,7 = 395 in 9", "Nachgetragen: nur Saisons vor dem Archiv");
  gleich(P.frueherAus('{"2025":45}', [["2025/26", 9], ["2026/27", 32]]), null, "Nachgetragen: was im Archiv steht, zählt nicht doppelt");
  gleich(P.frueherAus("kaputt", []), null, "Nachgetragen: unlesbar heißt nichts");
  gleich(P.frueherAus(null, []), null, "Nachgetragen: nichts eingetragen");
  function da(s) { return P.abzeichenFuer(s).filter(function (a) { return a.da; }).map(function (a) { return a.id; }); }
  var s = { gesamt: 427, je_saison: [["2026/27", 32]], wochen: [["2026-09-07", 2]], woche_max: 4, frueher: f };
  gleich(["spiele250", "saisons10", "saison50", "woche4", "spiele500", "saison60"].map(function (k) { return da(s).indexOf(k) >= 0 ? 1 : 0; }).join(""), "111100", "Abzeichen: Nachgetragenes und die vollste Woche aller Saisons zählen");
  gleich(da({ gesamt: 32, je_saison: [["2026/27", 32]], wochen: [["2026-09-07", 3]] }).filter(function (k) { return /^(spiele|woche|saison)/.test(k); }).sort().join(), "spiele10,spiele25,woche3", "Abzeichen: ohne Nachtrag wie bisher");
})();

// Fassung 359: Portal. Die Paarungen stehen so auf esrw.de und beim
// Verband - beide schreiben Vereine und Ligen verschieden.
(function () {
  require(path.join(WURZEL, "docs", "portal.js"));
  var Q = window.Portal.pruefstand, nr = 0;
  function v(liga, beginn, heim, gast) { return { id: "v" + (nr++), liga: liga, beginn: beginn + ":00+01:00", heim: heim, gast: gast || "" }; }
  function e(liga, beginn, paarung) { return { id: "e" + (nr++), liga: liga, beginn: beginn + ":00+01:00", paarung: paarung, besetzung: [] }; }
  function zusammen(a, b, was) { pruefe(Q.passung(a, b) > 0, was); }
  function fremd(a, b, was) { gleich(Q.passung(a, b), 0, was); }

  zusammen(v("U15 LL", "2026-12-05T09:00", "Lippe-Hockey-Hamm", "SpG ESV Grizzlys Bergkamen / ESC Rheine Young Cats"),
    e("U15 LL", "2026-12-05T10:30", "Lippe Hockey Hamm - SpG ESV Grizzlys Bergkamen / ESC Rheine Young Cats"), "Portal: dieselbe Paarung, andere Uhrzeit");
  zusammen(v("U11 RL", "2026-12-06T17:15", 'Kölner EC "Die Haie" e.V.'), e("U11 RL", "2026-12-06T17:15", "Kölner Junghaie -"), "Portal: Turnier, Verein heißt anders");
  zusammen(v("U9 LL Lila", "2026-12-13T09:30", "SpG Moers 1b/Aachen"), e("U9 LL Lila", "2026-12-13T09:30", "SpG GSC Moers 1b - Aachener EC - in Herne !!!"), "Portal: Zusatz in der Paarung");
  zusammen(v("U7 RL Gelb", "2026-12-13T08:00", "Düsseldorfer EG"), e("U7 Gelb", "2026-12-13T08:00", "Düsseldorfer EG 1c -"), "Portal: Liga anders geschrieben");
  zusammen(v("U13 LL Mädchen", "2026-12-05T10:30", "ESV Grizzlys Bergkamen", "NRW Mädchen W.I.N.1"), e("U13 LL", "2026-12-05T10:30", "ESV Grizzlys Bergkamen - Mädchen W.I.N. 1"), "Portal: Ergänzungsrunde");
  fremd(v("U17 RL", "2026-12-06T20:00", "Ratinger Ice Aliens", "TuS Wiehl"), e("U17 RL", "2026-12-13T20:00", "Ratinger Ice Aliens - TuS Wiehl"), "Portal: anderer Tag ist ein anderes Spiel");
  fremd(v("U13 LL", "2026-12-11T17:15", "EC Bergisch Land", "Neusser EV"), e("U15 LL", "2026-12-11T17:15", "EC Bergisch Land - Neusser EV"), "Portal: andere Altersklasse");
  fremd(v("U13 LL", "2026-12-11T17:15", "EC Bergisch Land", "Neusser EV"), e("U13 LL", "2026-12-11T19:00", "ESV Bergkamen - EHC Neuwied"), "Portal: ähnlicher Anfang reicht nicht");
  fremd({ id: "o", liga: "U15 RLB", beginn: null, heim: "EC Probe", gast: "" }, e("U15 RLB", "2026-12-11T17:15", "EC Probe - EV Muster"), "Portal: ohne Termin gibt es nichts zuzuordnen");

  // Erste und zweite Mannschaft am selben Tag: jede bekommt ihr Spiel
  var plan = [v("U11 LL Blau", "2026-12-05T10:00", "EV Duisburg 1b"), v("U11 RL", "2026-12-05T10:00", "EV Duisburg")];
  var ein = [e("U11 RL", "2026-12-05T10:00", "EV Duisburg -"), e("U11 LL Blau", "2026-12-05T10:00", "EV Duisburg 1b -"), e("DNL III", "2026-12-05T16:00", "EV Duisburg - Crocodiles Hamburg")];
  var z = Q.zuordnen(plan, ein);
  gleich(z.zu[plan[0].id].id + z.zu[plan[1].id].id, ein[1].id + ein[0].id, "Portal: 1b und erste nicht vertauscht");
  gleich(z.rest.map(function (x) { return x.liga; }).join(), "DNL III", "Portal: DEB-Spiel bleibt übrig");

  // Wer kann? Die Antwort zum Spiel geht vor der zum Tag
  var s = v("U15 RLB", "2026-12-12T14:30", "EC Probe", "EV Muster"), eig = { paarung: "EC Probe - EV Muster", beginn: s.beginn, besetzung: [{ slug: "dora" }] };
  var frueh = { paarung: "X - Y", beginn: "2026-12-12T10:00:00+01:00", besetzung: [{ slug: "anna" }] }, tag = Q.tagVon(s.beginn), je = {}, an = {}, pl = {};
  je[tag] = [{ slug: "anna", status: "kann", notiz: "ab 14 Uhr" }, { slug: "bert", status: "kann", notiz: "" }, { slug: "cem", status: "kann", notiz: "" }, { slug: "dora", status: "kann", notiz: "" }];
  an[s.id] = [{ slug: "cem", status: "nicht", notiz: "" }, { slug: "anna", status: "kann", notiz: "" }]; pl[tag] = [eig, frueh];
  var wer = Q.antworten(s, je, an, pl, eig);
  gleich(wer.map(function (a) { return a.slug + ":" + a.status; }).join(), "bert:kann,dora:kann,anna:kann,cem:nicht", "Portal: frei zuerst, dann wer schon pfeift, Absagen am Ende");
  gleich(wer[2].notiz + "|" + wer[2].pfeift.length + "|" + wer[1].dabei + "|" + wer[1].pfeift.length, "ab 14 Uhr|1|true|0", "Portal: Notiz vom Tag gilt weiter, das eigene Spiel ist kein Konflikt");
  gleich(Q.antworten({ id: "o", beginn: null }, je, {}, pl, null).length, 0, "Portal: ohne Termin keine Antwort vom Tag");
  // Fassung 368: Bullyzeiten zum Tag. Die Datenbank schickt sie mit Sekunden.
  var bz = {}, um = Q.antworten; bz[tag] = [{ slug: "anna", status: "kann", notiz: "", von: "14:30:00", bis: null }, { slug: "bert", status: "kann", notiz: "", von: "15:00:00", bis: "20:00:00" },
    { slug: "cem", status: "kann", notiz: "", von: null, bis: "14:30:00" }, { slug: "dora", status: "kann", notiz: "", von: null, bis: null }, { slug: "emil", status: "nicht", notiz: "", von: "15:00:00", bis: null }];
  gleich(um(s, bz, {}, {}, null).map(function (a) { return a.slug + ":" + a.status; }).join(), "anna:kann,cem:kann,dora:kann,emil:nicht", "Portal: außerhalb der Bullyzeiten ist der Tag geblockt");
  var offenes = Object.assign({}, s, { zeit_offen: true });
  gleich(um(offenes, bz, {}, {}, null).filter(function (a) { return a.slug === "bert"; })[0].notiz, "Bully 15:00 bis 20:00", "Portal: ohne Uhrzeit stehen die Bullyzeiten dabei");
  gleich([{ beginn: "2026-12-12T00:00:00+01:00", zeit_offen: true, liga: "U9", heim: "A" }, { beginn: null, liga: "U9", heim: "B" }, { beginn: "2026-12-12T18:00:00+01:00", liga: "U9", heim: "C" }]
    .sort(Q.ordnen).map(function (x) { return x.heim; }).join(""), "CAB", "Portal: ohne Uhrzeit ans Ende des Tages, ohne Termin ganz ans Ende");
})();

// Fassung 360: DEB-Spiele, und was mit einer Antwort passiert, wenn das
// Spiel danach verlegt wird
(function () {
  var Q = window.Portal.pruefstand;
  function v(liga, beginn, heim, gast) { return { id: "x", liga: liga, beginn: beginn + ":00+01:00", heim: heim, gast: gast || "", ort: "Köln, A" }; }
  function e(liga, beginn, paarung) { return { liga: liga, beginn: beginn + ":00+01:00", paarung: paarung, besetzung: [] }; }
  pruefe(Q.passung(v("DNL III Nord", "2026-12-12T16:00", "EV Duisburg", "Crocodiles im FTV HH"), e("DNL III", "2026-12-12T16:00", "EV Duisburg - Crocodiles Hamburg")) > 0, "DEB: DNL III, Gast heißt anders");
  pruefe(Q.passung(v("U17 I Meisterrunde", "2026-12-12T16:30", "Kölner Junghaie", "ESV Kaufbeuren"), e("U17 I", "2026-12-12T16:30", "Kölner Junghaie - ESV Kaufbeuren")) > 0, "DEB: U17 I");
  gleich(Q.passung(v("DNL I Top", "2026-12-12T17:00", "Krefelder EV 81", "EV Landshut"), e("U17 I", "2026-12-12T16:30", "Krefelder EV - EV Landshut")), 0, "DEB: DNL ist U20, nicht U17");
  gleich(["DNL II", "Oberliga Nord", "DFEL", "U17 II Quali Nord", "Nationalteam U19", "Deutschland Cup"].map(Q.gruppeVon).join(), "U20,Senioren,Frauen,U17,U19,Andere", "DEB: Altersklassen");

  var antwort = { slug: "anna", status: "kann", notiz: "", geaendert: "2026-12-10T10:00:00Z" };
  function verlegt(vorher, am, offen) { return { x: [{ art: offen === null ? "angesetzt" : "verlegt", am: am || "2026-12-11T10:00:00Z", vorher_beginn: vorher, vorher_offen: !!offen, vorher_ort: "" }] }; }
  var s = v("U15 RLB", "2026-12-12T18:00", "EC Probe", "EV Muster");
  gleich(Q.ueberholt(antwort, s, {}), false, "Antwort gilt: nichts verlegt");
  gleich(Q.ueberholt(antwort, s, verlegt("2026-12-13T17:00:00+00:00")), true, "Antwort überholt: anderer Tag");
  gleich(Q.ueberholt(antwort, s, verlegt("2026-12-12T16:30:00+00:00")), false, "Antwort gilt: nur eine halbe Stunde");
  gleich(Q.ueberholt(antwort, s, verlegt("2026-12-12T10:00:00+00:00")), true, "Antwort überholt: morgens statt abends");
  gleich(Q.ueberholt(antwort, s, verlegt("2026-12-13T17:00:00+00:00", "2026-12-09T10:00:00Z")), false, "Antwort gilt: kam nach der Verlegung");
  gleich(Q.ueberholt(antwort, s, verlegt("2026-12-11T23:00:00+00:00", "", true)), false, "Antwort gilt: nur die Uhrzeit kam dazu");
  gleich(Q.ueberholt(antwort, s, verlegt(null, "", null)), true, "Antwort überholt: hatte noch keinen Termin");
  var zwei = { x: verlegt("2026-12-12T17:00:00+00:00", "2026-12-11T10:00:00Z").x.concat(verlegt("2026-12-19T17:00:00+00:00", "2026-12-11T15:00:00Z").x) };
  gleich(Q.ueberholt(antwort, s, zwei), false, "Antwort gilt: hin und wieder zurück");

  var weg = verlegt("2026-12-13T17:00:00+00:00"), tag = {}; tag["2026-12-12"] = [{ slug: "anna", status: "nicht", notiz: "" }];
  var wer = Q.antworten(s, {}, { x: [antwort, { slug: "bert", status: "kann", notiz: "", geaendert: "2026-12-11T12:00:00Z" }] }, {}, null, weg);
  gleich(wer.map(function (a) { return a.slug + (a.alt ? "?" : ""); }).join(), "bert,anna?", "wer vor der Verlegung zusagte, steht hinten mit Vermerk");
  gleich(Q.antworten(s, tag, { x: [antwort] }, {}, null, weg)[0].status, "nicht", "die Antwort zum neuen Tag schlägt die überholte");

  function text(liste, spiel) { return Q.aenderungsText(liste, spiel || s); }
  gleich(text(weg.x), "Verlegt, vorher So. 13.12. 18:00", "Änderung: verlegt");
  gleich(text(zwei.x), "Verlegt und wieder zurück", "Änderung: zurückverlegt");
  gleich(text(verlegt("2026-12-11T23:00:00+00:00", "", null).x.map(function (x) { x.vorher_offen = true; return x; })), "Jetzt mit Uhrzeit", "Änderung: Uhrzeit steht fest");
  gleich(text([{ art: "neu" }].concat(weg.x)), "Neu im Plan", "Änderung: neu geht vor");
  gleich(text([{ art: "halle", vorher_ort: "Köln, B" }]), "Andere Halle, vorher Köln, B", "Änderung: Halle");
  gleich(text([{ art: "abgesagt", vorher_ort: "" }]), "", "Änderung: abgesagt steht schon als Marke da");
})();

// Fassung 361: wer kommt fuer welche Liga infrage? Links stehen alle
// Namen, die beide Verbaende und esrw.de in dieser Saison benutzen.
(function () {
  var Q = window.Portal.pruefstand;
  var NAMEN = { "U11 LL": "U11 LL Blau|U11 LL Grün|U11 LL Grau|U11 LL Lila|U11 LL Rot|U11 LL Gelb", "U9 LL": "U9 LL Blau|U9 LL Grün", "U9 RL": "U9 RL", "U7": "U7 RL Blau|U7 RL Rot|U7 Blau|U7 Rot|U7 RL",
    "U13 BZL": "U13 BZL Gr.A|U13 BZL Gr.B", "U13 BZL Mädchen": "U13 BZL Mädchen", "U13 RLA": "U13 RLA", "U13 RLB": "U13 RLB", "U15 RLA": "U15 RLA Verzahnung|U15 RLA", "U15 FS": "U15 FS", "U17 RL": "U17 RL",
    "Frauen Pokal": "Frauen Pokal Gr.A|Frauen Pokal Gr.B|Frauen Pokal Gr. C|Frauen Pokal Gruppe A", "DFEL2": "DFEL2 Nord|DEFL 2 FS", "DFEL": "DFEL", "Frauen LL": "Frauen LL",
    "Senioren RLW": "Senioren RLW|RL FS", "Senioren LL": "Senioren LL|LL FS", "Senioren BZL": "Senioren BZL|BL FS|BZ FS", "Senioren Pokal": "Senioren Pokal", "DA FS": "DA FS",
    "DNL I": "DNL I Top|DNL I Quali 1", "DNL II": "DNL II", "DNL III": "DNL III Nord|DNL III Süd|DNL III", "Oberliga": "Oberliga Nord|Oberliga Süd|Oberliga Playoffs",
    "U17 I": "U17 I Meisterrunde|U17 I Süd A|U17 I", "U17 II": "U17 II Quali Nord|U17 II Quali Süd", "DEB-Pokal Frauen": "DEB-Pokal Frauen", "U15 Sichtung": "U15 Sichtung", "Nationalteam U19": "Nationalteam U19" };
  Object.keys(NAMEN).forEach(function (k) {
    gleich(NAMEN[k].split("|").map(Q.ligaKern).filter(function (x) { return x !== k; }).join("|"), "", "Liga ohne Staffel: " + k);
  });
  gleich(Q.ligaKern(""), "", "Liga ohne Staffel: leer bleibt leer");

  var R = { begrenzt: { "U11 LL": 1, "DNL I": 1 }, sr: { "U11 LL": { anna: 1, carl: 1 }, "U13 LL": { anna: 1 } } };
  gleich([["U11 LL Rot", "anna"], ["U11 LL Rot", "bert"], ["U13 LL", "bert"], ["DNL I Top", "anna"]].map(function (x) { return Q.kommtInfrage(x[0], x[1], R); }).join(), "true,false,true,false", "Infrage: nur wer ausgewählt ist, sonst alle");
  gleich(Q.kommtInfrage("U11 LL Rot", "bert", null), true, "Infrage: ohne die Tabellen kommt jeder infrage");
  function a(slug, status, rest) { return Object.assign({ slug: slug, status: status, pfeift: [] }, rest); }
  var leute = [a("anna", "kann"), a("bert", "kann"), a("dora", "nicht"), a("emil", "kann", { dabei: true }), a("frida", "kann", { alt: true })];
  function kurz(x) { return x.da.map(function (y) { return y.slug; }).join() + "|" + x.fragen.join() + "|" + x.sonst; }
  gleich(kurz(Q.sieben(leute, "U11 LL Blau", R)), "anna,emil|carl|1", "Am Spiel: ausgewählt oder schon eingeteilt, wer noch zu fragen ist, wer sonst könnte");
  gleich(kurz(Q.sieben(leute, "U13 LL", R)), "anna,bert,dora,emil,frida||0", "Am Spiel: offene Liga zeigt alle und fragt niemanden");
  gleich(kurz(Q.sieben(leute, "DNL I Quali 1", R)), "emil||2", "Am Spiel: niemand ausgewählt, also nur wer eingeteilt ist");
  gleich(kurz(Q.sieben(leute, "U11 LL", null)), "anna,bert,dora,emil,frida||0", "Am Spiel: ohne die Tabellen wie bisher");
})();

// Fassung 368: zwei Spiele an einem Tag - zum zweiten faehrt man von der
// ersten Halle weiter. Dieselben Faelle stehen in test_esrw.py.
(function () {
  function sp(tag, um, halle) { return { id: tag + um, beginn: "2026-10-" + tag + "T" + um + ":00", paarung: "A - B", halle: halle }; }
  var a = sp("24", "12:00", "Halle A"), b = sp("24", "15:00", "Halle B"), c = sp("24", "20:00", "Halle C"), d = sp("25", "11:00", "Halle D");
  var alle = [d, b, a, c];
  P.setze({ daten: { spiele: [] }, korrekturen: {} });
  gleich(P.spielAmTag(alle, a), null, "erstes Spiel des Tages: nichts davor");
  var k1 = { beginn: "2026-12-27T10:00:00+01:00", treffpunkt: "2026-12-27T09:00:00+01:00", halle: "A" };
  var k2 = { beginn: "2026-12-27T15:00:00+01:00", treffpunkt: "2026-12-27T14:00:00+01:00", halle: "B" };
  gleich(P.ketteDazwischen(k1, k2, 24, 12.5, 150).text, "24 Min. Fahrt, 12,5 km · 1 Std. 6 Min. Luft", "Kette: Fahrt geht von der Zeit dazwischen ab");
  gleich(P.ketteDazwischen(k1, k2, null, null, 150).text, "1 Std. 30 Min. bis zum Treffpunkt", "Kette: Weg nicht bekannt");
  gleich(P.ketteDazwischen(k1, k2, 80, 90, 150).knapp, true, "Kette: zehn Minuten Luft sind knapp");
  gleich(P.ketteDazwischen(k1, Object.assign({}, k2, { halle: "A" }), null, null, 150).text, "gleiche Halle · 1 Std. 30 Min. Luft", "Kette: gleiche Halle");
  gleich(P.tagesSpiele([k2, k1, { beginn: "2026-12-28T10:00:00+01:00" }], k1).map(function (x) { return x.halle; }).join(""), "AB", "Kette: nur dieser Tag, der Reihe nach");
  gleich((P.spielAmTag(alle, c) || {}).halle, "Halle B", "davor zaehlt das letzte, nicht das erste");
  gleich((P.spielAmTag(alle, a, true) || {}).halle, "Halle B", "danach zaehlt das naechste");
  gleich(P.spielAmTag(alle, d), null, "das Spiel vom Vortag zaehlt nicht");
  P.setze({ korrekturen: { "2415:00": { abgesagt: true } } });
  gleich((P.spielAmTag(alle, c) || {}).halle, "Halle A", "ein abgesagtes Spiel ist kein Startpunkt");
  P.setze({ korrekturen: {} });
  function um(h, m) { return new Date(2026, 9, 24, h, m); }
  gleich(P.abfahrtText({ von: null }, um(16, 20)), "Losfahren um 16:20", "von zuhause");
  gleich(P.abfahrtText({ von: a }, um(16, 20)), "Weiterfahrt um 16:20", "von der ersten Halle");
  gleich(P.abfahrtText({ von: a }, um(14, 10)), "Gleich nach dem ersten Spiel weiter", "das erste Spiel laeuft da noch");
})();

// Fassung 363: die App und der stuendliche Lauf muessen denselben Namen fuer
// die Kalenderdatei ausrechnen. Dieselben Werte stehen in test_esrw.py.
(async function () {
  await P.schluesselSetzen("UFJPQkUtU0NITFVFU1NFTC0zMi1CWVRFUy1MQU5HISE=");
  gleich(await P.feedMarke("probe-person"), "24e510a1c0cc0f35f5ed4f31e4afce22", "Name der Kalenderdatei");
  gleich(await P.feedMarke("familie:probe-person"), "26e65bd417960b8cbdea2b45e7a1642f", "Name des Familienkalenders");
})().catch(function (e) { gleich(String(e), "", "Name der Kalenderdatei laesst sich rechnen"); }).then(function () {
// Fassung 374: Ersatz finden. Wer es zeitlich schafft, nach Entfernung;
// die Fahrt zwischen zwei Hallen ist geschaetzt (Luftlinie x 1,3, 70 km/h,
// plus 15 Minuten), ohne Lage einer Halle eine Stunde.
(function () {
  var hallen = { "Halle Z": [51.0, 7.0], "Halle N": [51.05, 7.0], "Halle W": [52.5, 7.0] };
  var spiel = { id: "unser", beginn: "2026-10-24T19:30:00", treffpunkt: "2026-10-24T18:45:00", halle: "Halle Z", paarung: "Wir - Ihr", rolle: "HSR" };
  function sp(id, beginn, treff, halle, rolle) { return { id: id, beginn: beginn, treffpunkt: treff, halle: halle, paarung: id, rolle: rolle || "SR" }; }
  var leute = [
    { slug: "a", name: "Test, A", spiele: [sp("a1", "2026-10-24T14:00:00", "2026-10-24T13:15:00", "Halle W")] },
    { slug: "b", name: "Test, B", spiele: [sp("b1", "2026-10-24T15:00:00", "2026-10-24T14:15:00", "Halle N")] },
    { slug: "c", name: "Test, C", spiele: [sp("c1", "2026-10-24T21:30:00", "2026-10-24T21:00:00", "Halle N")] },
    { slug: "d", name: "Test, D", spiele: [sp("d1", "2026-10-10T18:00:00", "2026-10-10T17:15:00", "Halle W", "LSR"), sp("d2", "2026-10-17T18:00:00", "2026-10-17T17:15:00", "Halle W", "LSR")] },
    { slug: "e", name: "Test, E", spiele: [sp("e1", "2026-10-17T18:00:00", "2026-10-17T17:15:00", "Halle N")] },
    { slug: "f", name: "Test, F", spiele: [] },
    { slug: "g", name: "Test, G", spiele: [] },
    { slug: "i", name: "Test, I", spiele: [sp("i1", "2026-10-24T19:30:00", "2026-10-24T18:45:00", "Halle N")] },
    { slug: "j", name: "Test, J", spiele: [sp("j1", "2026-10-24T16:00:00", "2026-10-24T15:15:00", "Irgendwo")] },
    { slug: "k", name: "Test, K", spiele: [sp("k1", "2026-10-24T13:00:00", "2026-10-24T12:15:00", "Irgendwo")] },
    { slug: "m", name: "Test, M", spiele: [sp("unser", "2026-10-24T19:30:00", "2026-10-24T18:45:00", "Halle Z")] }
  ];
  var o = { hallen: hallen, dauer: 150, sperren: { f: "nein", g: "gern" },
            wohnorte: { d: { ort: "Dorf", lat: 51.2, lon: 7.0 }, g: { ort: "Gdorf", lat: 51.01, lon: 7.0 } } };
  var r = {};
  leute.forEach(function (p) { r[p.slug] = P.ersatzPruefen(spiel, p, o); });
  gleich(r.a.moeglich, false, "Ersatz: Spiel davor weit weg - schafft es nicht");
  gleich(P.ersatzKurz(r.a), "zu knapp", "Ersatz: rechts steht, warum es nicht geht - Uhrzeit und Halle stehen darunter");
  gleich(P.ersatzKurz(r.i), "gleichzeitig", "Ersatz: zur selben Zeit heisst gleichzeitig");
  gleich(r.b.moeglich, true, "Ersatz: Spiel davor in der Naehe - schafft es");
  gleich(P.ersatzInfo(r.b), "pfeift vorher um 15:00 in Halle N · ca. 7 km", "Ersatz: kommt von der Halle davor, mit Uhrzeit");
  gleich(r.c.moeglich, false, "Ersatz: Spiel danach zu knapp");
  gleich(r.i.moeglich, false, "Ersatz: pfeift zur selben Zeit");
  gleich(r.j.moeglich, false, "Ersatz: Halle davor ohne Lage, eine Stunde reicht nicht");
  gleich(r.k.moeglich && r.k.unsicher, true, "Ersatz: Halle davor ohne Lage, frueh genug, aber unsicher");
  gleich(r.f.moeglich, false, "Ersatz: wer den Tag gesperrt hat, faellt raus");
  gleich(P.ersatzKurz(r.f), "abgemeldet", "Ersatz: abgemeldet steht dabei");
  gleich(r.m.frei, true, "Ersatz: das eigene Spiel zaehlt nicht als Spiel am Tag");
  gleich(P.ersatzInfo(r.d), "Dorf · ca. 30 km · zuletzt nur Linie", "Ersatz: ab dem Wohnort, HSR-Spiel fuer einen Linesman");
  gleich(P.ersatzInfo(r.g), "Gdorf · ca. 1 km · hat sich freigemeldet", "Ersatz: freigemeldet steht dabei");
  var JETZT = new Date("2026-10-20T12:00:00").getTime();
  gleich(P.ersatzInfo(r.e, JETZT), "Wohnort nicht geteilt · pfiff am Sa. 17.10. in Halle N, ca. 7 km von hier", "Ersatz: ohne Wohnort die naechste Halle als Anhalt, mit Tag und Halle");
  gleich(P.ersatzInfo(r.e, new Date("2026-10-01T12:00:00").getTime()), "Wohnort nicht geteilt · pfeift am Sa. 17.10. in Halle N, ca. 7 km von hier", "Ersatz: Anhalt in der Zukunft heisst pfeift");
  gleich(P.ersatzInfo(r.k), "Wohnort nicht geteilt · pfeift vorher um 13:00 in Irgendwo, dazwischen wohl zu Hause · Fahrzeit unbekannt", "Ersatz: drei Stunden frei, ohne Wohnort wohl zu Hause");
  gleich(P.ersatzTag(r.a), "pfeift vorher um 14:00 in Halle W", "Ersatz: in der Auswahl steht, welches Spiel im Weg ist");
  gleich(P.ersatzTag(r.b), "pfeift vorher um 15:00 in Halle N", "Ersatz: in der Auswahl das Spiel davor");
  gleich(P.ersatzTag(r.g), "", "Ersatz: frei, keine Unterzeile");
  gleich(P.ersatzKurz(r.e), "frei", "Ersatz: ohne Entfernung frei");
  var folge = leute.filter(function (p) { return p.slug !== "m"; }).map(function (p) { return r[p.slug]; })
    .sort(P.ersatzFolge).map(function (x) { return x.person.slug; }).join("");
  gleich(folge, "gbdekacfij", "Ersatz: nah vor fern, ohne Entfernung danach, wer nicht kann ans Ende");
  gleich(P.ersatzKmText(23), "ca. 25 km", "Ersatz: ab 10 km auf fuenf gerundet");
  gleich(P.ersatzKmText(0.2), "ca. 1 km", "Ersatz: nie 0 km");

  // Fassung 375: morgens ein Spiel, abends meins - wer dazwischen heimkommt,
  // faehrt ab dem Wohnort. Wird es knapp, bleibt es die Halle davor.
  var o2 = { hallen: hallen, dauer: 150, wohnorte: { h: { ort: "Hdorf", lat: 51.02, lon: 7.0 }, n: { ort: "Ndorf", lat: 51.02, lon: 7.0 } } };
  var rh = P.ersatzPruefen(spiel, { slug: "h", name: "Test, H", spiele: [sp("h1", "2026-10-24T10:00:00", "2026-10-24T09:15:00", "Halle W")] }, o2);
  gleich(rh.moeglich + "|" + rh.von + "|" + rh.zuhause, "true|wohnort|true", "Ersatz: morgens weit weg, abends hier - ab dem Wohnort");
  gleich(P.ersatzInfo(rh), "Hdorf · ca. 3 km · pfeift vorher um 10:00 in Halle W, dazwischen zu Hause", "Ersatz: Wohnort, und das Spiel am Morgen steht dabei");
  var rn = P.ersatzPruefen(spiel, { slug: "n", name: "Test, N", spiele: [sp("n1", "2026-10-24T15:00:00", "2026-10-24T14:15:00", "Halle N")] }, o2);
  gleich(rn.von + "|" + P.ersatzInfo(rn), "halle|pfeift vorher um 15:00 in Halle N · ca. 7 km", "Ersatz: zu knapp fuer zu Hause - ab der Halle davor, auch mit Wohnort");
  var rq = P.ersatzPruefen(spiel, { slug: "q", name: "Test, Q", spiele: [sp("q1", "2026-10-24T23:00:00", "2026-10-24T22:30:00", "Halle N")] }, o2);
  gleich(rq.moeglich + "|" + P.ersatzInfo(rq), "true|Wohnort nicht geteilt · pfeift danach um 23:00 in Halle N, ca. 7 km von hier", "Ersatz: Spiel danach mit Uhrzeit und Halle");
  var rf = P.ersatzPruefen(spiel, { slug: "h", name: "Test, H", spiele: [sp("h1", "2026-10-24T10:00:00", "2026-10-24T09:15:00", "Halle W"), sp("h2", "2026-10-24T23:00:00", "2026-10-24T22:30:00", "Halle N")] }, o2);
  gleich(P.ersatzInfo(rf), "Hdorf · ca. 3 km · pfeift vorher um 10:00 in Halle W, dazwischen zu Hause · pfeift danach um 23:00 in Halle N", "Ersatz: davor und danach");
  gleich(P.ersatzTag(rf), "pfeift vorher um 10:00 in Halle W · pfeift danach um 23:00 in Halle N", "Ersatz: Auswahl mit beiden Spielen");

  P.setze({ profil: { slug: "ich" }, korrekturen: { k1: { besetzung: [{ slug: "x", name: "X", rolle: "SR", statt: { slug: "ich", name: "Ich" } }, { slug: "y", name: "Y", rolle: "SR" }] } } });
  gleich((P.abgabeVonMir({ id: "k1" }) || {}).index, 0, "Abgegeben: die eigene Abgabe wird gefunden");
  P.setze({ profil: { slug: "jemand" } });
  gleich(P.abgabeVonMir({ id: "k1" }), null, "Abgegeben: fremde Abgabe nicht");
  P.setze({ profil: null, korrekturen: {} });
})();

// ------------------------------------------------------------- Version 1.10
//
// Ersatz merkt sich Anfragen, die fertige Anfrage, Was ist neu.
(function () {
  var s = { beginn: "2026-10-24T18:00:00", treffpunkt: "2026-10-24T17:00:00", liga: "U15 RL", paarung: "EC A – EV B",
    halle: "Halle X", ort: "Halle X, Weg 1, 12345 Dorf", system: 4,
    besetzung: [{ slug: "ich", name: "Muster, Ich", rolle: "HSR" }, { slug: "zwei", name: "Beispiel, Zwei", rolle: "HSR" },
      { slug: "drei", name: "Probe, Drei", rolle: "LSR" }, { slug: "drei", name: "Probe, Drei", rolle: "LSR" }] };
  var z = P.ersatzAnfrageText(s, { slug: "ich", name: "Muster, Ich" }, { slug: "neu", name: "Kollege, Neu" }).split("\n");
  gleich(z[0], "Hallo Neu, kannst du ein Spiel für mich übernehmen?", "Anfrage: mit Vornamen");
  gleich(z[2], "Sa. 24.10., Bully 18:00 Uhr, Treffpunkt 17:00 Uhr", "Anfrage: Tag, Bully und Treffpunkt");
  gleich(z[3], "U15 RL: EC A – EV B", "Anfrage: Liga und Paarung");
  gleich(z[4], "Halle X, Weg 1, 12345 Dorf", "Anfrage: Halle mit Anschrift");
  pruefe(/^Als .+ im 4er-System, mit Zwei Beispiel \(HSR\), Drei Probe \(LSR\)$/.test(z[5]), "Anfrage: Rolle, System und das Gespann ohne mich und ohne Doppelte", z[5]);
  gleich(z[7], "Sag mir kurz Bescheid, ob du kannst. Danke! Ich", "Anfrage: fragt und unterschreibt");
  var kurz = P.ersatzAnfrageText({ beginn: "2026-10-24T18:00:00", paarung: "A – B", besetzung: [{ slug: "ich", name: "Ich", rolle: "SR" }] },
    { slug: "ich", name: "Ich" }, { slug: "n", name: "Neu" });
  gleich(kurz.split("\n").length + "|" + (kurz.indexOf("\n\n\n") < 0) + "|" + (kurz.indexOf(", mit") < 0), "7|true|true", "Anfrage: ohne Halle, Treffpunkt und Gespann keine Luecke");

  var t0 = new Date("2026-10-20T18:42:00").getTime(), b = "2026-10-24T18:00:00";
  var m = P.ersatzMerken({}, "k1", b, "a", "gefragt", t0);
  m = P.ersatzMerken(m, "k1", b, "b", "ab", t0);
  m = P.ersatzMerken(m, "k1", b, "c", "zu", t0);
  gleich(P.ersatzSumme(P.ersatzStaende(m, "k1")), "3 angefragt · 1 sagt zu · 1 sagt ab", "Ersatz: Zusammenfassung");
  gleich(P.ersatzSumme(P.ersatzStaende(m, "k2")), "", "Ersatz: anderes Spiel, nichts gefragt");
  m = P.ersatzMerken(m, "k1", b, "a", "ab", t0);
  m = P.ersatzMerken(m, "k1", b, "c", null, t0);
  gleich(P.ersatzSumme(P.ersatzStaende(m, "k1")), "2 angefragt · 2 sagen ab", "Ersatz: zuruecksetzen nimmt die Zusage weg, Mehrzahl");
  var m2 = P.ersatzMerken(m, "k9", "2026-10-30T18:00:00", "x", "gefragt", new Date("2026-10-26T12:00:00").getTime());
  gleich(Object.keys(m2).join(","), "k9", "Ersatz: alte Spiele fallen beim Schreiben weg");
  gleich(JSON.stringify(P.ersatzMerken({}, "k1", b, "a", null, t0)), "{}", "Ersatz: ohne Stand bleibt kein leerer Eintrag");
  gleich(P.ersatzStandText({ s: "gefragt", t: t0 }, t0 + 3600000), "Angefragt 18:42 Uhr", "Ersatz: heute nur die Uhrzeit");
  gleich(P.ersatzStandText({ s: "gefragt", t: t0 }, t0 + 2 * 86400000), "Angefragt Di. 20.10. 18:42 Uhr", "Ersatz: frueher mit Tag");
  gleich(P.ersatzStandText({ s: "zu", t: t0 }, t0) + "|" + P.ersatzStandText({ s: "ab", t: t0 }, t0), "Sagt zu ✓|Sagt ab", "Ersatz: Zusage und Absage");

  var V = P.VERSIONEN;
  pruefe(V.every(function (v) { return v.version && v.datum && v.punkte && v.punkte.length && v.punkte.length <= 6; }), "Was ist neu: jede Version mit Datum und Punkten");
  pruefe(V.filter(function (v) { return !v.leise; })[0].punkte.length <= 4, "Neu in der App: hoechstens vier Punkte auf Start");
  pruefe(V.every(function (v) { return v.punkte.every(function (t) { return !/Anpfiff/.test(t) || /statt Anpfiff/.test(t); }); }), "Was ist neu: Bully, nicht Anpfiff");
})();

// ------------------------------------------------------------- Version 1.20
console.log("\nVersion 1.20: Beta, Spielbericht, Hallenhinweise");
(function () {
  gleich(P.endstandText({ tore_heim: 2, tore_gast: 3, zusatz: "OT" }), "2:3 n. V.", "Endstand nach Verlaengerung");
  gleich(P.endstandText({ tore_heim: 7, tore_gast: 8, zusatz: "SO" }), "7:8 n. P.", "Endstand nach Penaltyschiessen");
  gleich(P.endstandText({ tore_heim: 0, tore_gast: 4, zusatz: "" }), "0:4", "Endstand ohne Zusatz");
  gleich(P.berichtName("JÄÄSKELÄINEN P. (88)"), "Jääskeläinen P. (88)", "Namen in Grossbuchstaben lesbar");
  gleich(P.berichtName("Dartmann T. (52)"), "Dartmann T. (52)", "normale Namen bleiben");
  gleich(P.berichtKurz("NEV_U15w"), "NEV", "Teamkuerzel ohne Anhang");
  gleich(P.drittelName("2") + P.drittelName("OT") + P.drittelName("SO"), "2.VP", "Drittel, Verlaengerung, Penalty");
  gleich(P.strafName("HOLD") + "|" + P.strafName("XY-Z"), "Halten|XY-Z", "Vergehen auf Deutsch, Unbekanntes roh");
  gleich(P.torMarken({ art: "PP1", marke: "GWG" }).join(","), "Überzahl,Siegtor", "Tor in Ueberzahl und Siegtor");
  gleich(P.torMarken({ art: "EQ", marke: "" }).length, 0, "Tor bei gleicher Zahl ohne Marke");
  // Beta: jeder Eintrag mit "beta" startet aus
  var beta = P.FUNKTIONEN.filter(function (f) { return f[4] === "beta"; });
  pruefe(beta.length >= 7 && beta.every(function (f) { return f[3] === false; }), "Beta-Funktionen starten aus");
  pruefe(P.istBeta("spielbericht") && !P.istBeta("hallen"), "spielbericht ist Beta, hallen nicht");
  var v = { punkte: ["alt", ["neu", "spielbericht"]] };
  gleich(P.versionPunkte(v, function () { return false; }).length, 1, "Was ist neu: Beta-Punkte nur, wer sie sieht");
  gleich(P.versionPunkte(v, function () { return true; }).length, 2, "Was ist neu: Admin sieht alle");
  // 1.79: was eine Beta braucht, geht beim Freigeben mit
  gleich(P.funktionBraucht("rekorde").join(), "spielbericht", "Freigeben: Rekorde nehmen den Spielbericht mit");
  gleich(P.funktionBraucht("vereinnamen").join(), "vorgeschichte,spielbericht", "Freigeben: auch ueber zwei Stufen");
  gleich(P.funktionBraucht("papierkorb").length, 0, "Freigeben: Papierkorb steht allein");
  gleich(P.FUNKTIONEN.filter(function (f) { return /Braucht/.test(f[2]) && !P.funktionBraucht(f[0]).length; }).map(function (f) { return f[0]; }).join(), "", "Freigeben: jedes „Braucht“ nennt eine Funktion, die es gibt");
  pruefe(!P.FUNKTIONEN.some(function (f) { return f[0] === "kontakt_speichern"; }), "Kontaktkarte ist wieder weg (1.21)");
  var heute = new Date(2026, 11, 14, 9, 0);
  pruefe(!P.hinweisAbgelaufen({ gilt_bis: "2026-12-14" }, heute), "Hallenhinweis gilt am letzten Tag noch");
  pruefe(P.hinweisAbgelaufen({ gilt_bis: "2026-12-13" }, heute), "Hallenhinweis von gestern ist weg");
  pruefe(!P.hinweisAbgelaufen({ gilt_bis: null }, heute), "ohne Datum gilt er immer");
})();

// ------------------------------------------------------------- Version 1.30
console.log("\nVersion 1.30: Ligaseite, Strafprofil");
(function () {
  var z = [
    { liga: "L", beginn: "2026-03-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 9, tore_gast: 0, zusatz: "" },
    { liga: "L", beginn: "2026-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 3, tore_gast: 1, zusatz: "" },
    { liga: "L", beginn: "2026-10-08T18:00:00Z", heim: "B", gast: "C", tore_heim: 2, tore_gast: 3, zusatz: "SO" },
    { liga: "L", beginn: "2026-12-20T18:00:00Z", heim: "C", gast: "A", tore_heim: null, tore_gast: null, kennung: "k1" },
    { liga: "L", beginn: "2026-11-01T18:00:00Z", heim: "C", gast: "B", tore_heim: null, tore_gast: null }
  ];
  var ls = P.ligaSeite(z, new Date("2026-12-14T12:00:00Z").getTime());
  gleich(ls.saison, "2026/27", "Saison des neuesten Ergebnisses");
  gleich(ls.ergebnisse.length + "|" + ls.tabelle[0].team + "|" + ls.tabelle[0].pkt, "2|A|3", "Vorsaison zaehlt nicht, A fuehrt mit 3 Punkten");
  gleich(ls.tabelle.map(function (x) { return x.team + x.pkt; }).join(","), "A3,C2,B1", "Sieg nach Penalty 2, Niederlage dort 1");
  gleich(ls.kommend.length + "|" + ls.kommend[0].kennung, "1|k1", "Kommend nur, was noch kommt (ausgefallenes ohne Ergebnis faellt weg)");
  gleich(ls.ergebnisse[0].beginn.slice(0, 10), "2026-10-08", "Ergebnisse neueste zuerst");
  gleich(P.ligaSeite([{ liga: "L", beginn: "2026-03-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 1, tore_gast: 0 }], new Date("2026-08-01").getTime()).saison,
    "2025/26", "Im Sommer steht noch die letzte Saison");
  pruefe(P.ligaSeite([z[3]], Date.now()) === null, "Ohne Ergebnis keine Seite");
  gleich(P.ligaListe(z.concat([{ liga: "Aa", tore_heim: 1 }])).map(function (x) { return x.liga + x.spiele; }).join(","), "Aa1,L3", "Ligen mit gespielten Spielen");

  function sp(grund, min) { return { grund: grund, min: min, seite: "h" }; }
  var meine = [
    { strafen: [sp("INTRF", 2), sp("HOOK", 2)] },
    { strafen: [sp("INTERF", 2), sp("ROUGH", 2), sp("ROUGH", 2)] },
    { strafen: [] },
    { strafen: null }
  ];
  var andere = [{ strafen: [sp("HOOK", 2), sp("HOOK", 2), sp("TRIP", 2), sp("MISC", 10)] }];
  var pr = P.strafProfil(meine, andere);
  gleich(pr.spiele + "|" + pr.vergleich, "3|1", "Leerer Bericht zaehlt als Spiel, ohne Bericht nicht");
  gleich(pr.vergehen[0].name + "|" + pr.vergehen[0].anzahl + "|" + pr.vergehen[0].regel.nr, "Behinderung|2|56", "INTRF und INTERF zusammen, mit Regel");
  gleich(kurz(pr.minSchnitt) + "|" + kurz(pr.minSonst), "3.33|16.00", "Strafminuten je Spiel, eigene und sonst");
  gleich(pr.vergehen.filter(function (v) { return v.name === "Haken"; })[0].sonst, 0.5, "Anteil in anderen Spielen");
  pruefe(P.strafProfil(meine.slice(0, 2), andere) === null, "Unter drei Spielen kein Profil");
  function kurz(x) { return x.toFixed(2); }

  // 1.31: die Tabelle des Verbands geht vor der gerechneten
  var amtl = [{ liga: "L", team: "B", platz: 1, gruppe: 0, sp: 3, s: 2, n: 1, s_ot: 0, n_ot: 0, tore: 9, gegen: 4, pkt: 6, stand: "2026-12-14T10:00:00Z" },
    { liga: "L", team: "A", platz: 2, gruppe: 0, sp: 3, s: 1, n: 2, s_ot: 0, n_ot: 1, tore: 5, gegen: 7, pkt: 4, stand: "2026-12-14T11:00:00Z" },
    { liga: "X", team: "Z", platz: 1, sp: 1, pkt: 3 }];
  var lv = P.ligaSeite(z, new Date("2026-12-14T12:00:00Z").getTime(), amtl);
  gleich(lv.verband + "|" + lv.tabelle.map(function (x) { return x.team + x.pkt; }).join(",") + "|" + lv.stand, "true|B6,A4|2026-12-14T11:00:00Z",
    "Ligaseite: Tabelle des Verbands, nur diese Liga, neuester Stand");
  gleich(P.ligaSeite(z, new Date("2026-12-14T12:00:00Z").getTime(), []).verband, false, "ohne Verbandstabelle gerechnet");
  var vv = P.vorgeschichte({ liga: "L", beginn: "2026-12-20T18:00:00Z", heim: "A", gast: "B" }, z, amtl);
  gleich(vv.verband + "|" + vv.heim.platz + "|" + vv.gast.platz, "true|2|1", "Vorgeschichte: Plaetze aus der Verbandstabelle");
  gleich(P.tabelleVerband([{ liga: "L", team: "T", platz: 2, gruppe: 1 }, { liga: "L", team: "U", platz: 1, gruppe: 1 }, { liga: "L", team: "V", platz: 1, gruppe: 0 }], "L").zeilen
    .map(function (x) { return x.team; }).join(""), "VUT", "Gruppen nacheinander, je nach Platz");
})();

// ------------------------------------------------------------- Version 1.22
console.log("\nVersion 1.22: Regelbuch, Vorgeschichte, Zahlen, Stoerungen");
(function () {
  var r = P.strafRegel("INTRF");
  pruefe(r && r.nr === 56 && /#page=99$/.test(r.url), "Behinderung ist Regel 56, Seite 99 der PDF", r);
  gleich(P.strafRegel("TRIP").nr + "|" + P.strafRegel("2-HOOK").nr, "57|55", "Beinstellen und Haken, Zeichen im Code egal");
  pruefe(P.strafRegel("CH-PL") === null && P.strafRegel("") === null, "Unbekanntes hat keine Regel");
  var sp = [
    { liga: "L", beginn: "2026-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 3, tore_gast: 1, zusatz: "" },
    { liga: "L", beginn: "2026-10-08T18:00:00Z", heim: "B", gast: "C", tore_heim: 2, tore_gast: 3, zusatz: "OT" },
    { liga: "L", beginn: "2026-10-15T18:00:00Z", heim: "C", gast: "A", tore_heim: 4, tore_gast: 4, zusatz: "" },
    { liga: "L", beginn: "2026-03-01T18:00:00Z", heim: "B", gast: "A", tore_heim: 5, tore_gast: 0, zusatz: "", strafen: [{ seite: "h", min: 2 }, { seite: "g", min: 10 }] },
    { liga: "L", beginn: "2026-12-20T18:00:00Z", heim: "A", gast: "B", tore_heim: null, tore_gast: null }
  ];
  var t = P.ligaTabelle(sp, new Date(2026, 6, 1).getTime(), Date.parse("2026-12-01T00:00:00Z"));
  gleich(t.map(function (x) { return x.team + x.pkt; }).join(" "), "A4 C3 B1", "Tabelle: Sieg 3, n. V. 2 und 1, Unentschieden je 1; Vorsaison zaehlt nicht");
  var vg = P.vorgeschichte({ liga: "L", beginn: "2026-12-20T18:00:00Z", heim: "A", gast: "B" }, sp);
  pruefe(vg && vg.heim.platz === 1 && vg.gast.platz === 3, "Vorgeschichte: Plaetze beider Teams", vg && [vg.heim, vg.gast]);
  gleich(vg.duelle.map(function (d) { return d.text; }).join(" "), "3:1 5:0", "Duelle: neueste zuerst, auch aus der Vorsaison");
  gleich(vg.duelle[1].strafen.join(":"), "2:10", "Strafminuten aus dem Bericht je Seite");
  pruefe(P.vorgeschichte({ liga: "X", beginn: "2026-12-20T18:00:00Z", heim: "Y", gast: "Z" }, sp) === null, "ohne Daten keine Karte");
  var mz = P.meineZahlen(sp);
  pruefe(mz.spiele === 4 && mz.verlaengerung === 1 && mz.mitBericht === 1 && mz.strafSchnitt === 12 && mz.torreich.wert === 8, "Deine Zahlen", mz);
  pruefe(P.meineZahlen([]) === null, "ohne Ergebnis keine Zahlen");
  var l = [
    { name: "Einteilungen", status: "in_progress" },
    { name: "Einteilungen", status: "completed", ergebnis: "success" },
    { name: "Einteilungen", status: "completed", ergebnis: "failure" },
    { name: "Spielplan", status: "completed", ergebnis: "cancelled" }
  ];
  pruefe(P.betriebBefund(l, [{ ok: true }]) === null, "Stoerung: nur der letzte fertige Lauf zaehlt, abgebrochen ist keine");
  var b = P.betriebBefund([{ name: "Klicktest", status: "completed", ergebnis: "failure", zeit: "2026-12-13T04:00:00Z", url: "https://github.com/x" }], [{ ok: false, zeitpunkt: "2026-12-13T05:00:00Z" }]);
  pruefe(b && b.titel === "2 Abläufe fehlgeschlagen" && /Klicktest, Sicherungsprobe/.test(b.wert), "Stoerung: Ablauf und rote Probe", b);
  pruefe(P.FUNKTIONEN.filter(function (f) { return ["vorgeschichte", "regelbuch", "admin_warnung", "meine_zahlen"].indexOf(f[0]) >= 0 && f[4] === "beta" && f[3] === false; }).length === 4, "die vier Neuen sind Beta und aus");
})();

// ------------------------------------------------------------- Version 1.40
console.log("\nVersion 1.40: Strafen im Verband, leere Karten mit Grund");
(function () {
  function st(p, seite, min, grund) { return { p: p, seite: seite, min: min, grund: grund }; }
  var z = [
    { kennung: "a", liga: "L1", beginn: "2026-10-03T18:00:00Z", heim: "A", gast: "B",
      strafen: [st("1", "h", 2, "HOOK"), st("2", "g", 2, "HOOK"), st("3", "h", 10, "MISC"), st("OT", "g", 5, "BOARD")],
      tore: [{ art: "PP1" }, { art: "" }, { art: "SH1" }, { art: "PP2" }] },
    { kennung: "b", liga: "L1", beginn: "2026-10-10T18:00:00Z", heim: "B", gast: "A", strafen: [], tore: [{ art: "" }] },
    { kennung: "c", liga: "L2", beginn: "2026-11-07T18:00:00Z", heim: "A", gast: "C", strafen: [st("1", "h", 4, "HIST"), st("1", "g", 2, "INTRF")] },
    { kennung: "d", liga: "L2", beginn: "2026-11-14T18:00:00Z", heim: "C", gast: "A", strafen: null }
  ];
  var s = P.strafStatistik(z);
  gleich(s.spiele + "|" + s.strafen + "|" + s.min + "|" + s.schwer, "3|6|25|1", "nur Spiele mit Strafenliste zaehlen; eines mit Strafen ab 5 Minuten, auch wenn es zwei sind");
  gleich(s.vergehen[0].name + "|" + s.vergehen[0].anzahl + "|" + Math.round(s.vergehen[0].anteil * 100), "Haken|2|33", "Vergehen mit deutschem Namen, Anteil an allen benannten");
  gleich(s.arten.map(function (a) { return a.name + a.anzahl; }).join(","), "Kleine Strafe3,Doppelte kleine Strafe1,Große Strafe1,Disziplinarstrafe1", "Strafarten nach Minuten");
  gleich(s.drittel.map(function (d) { return d.name + d.anzahl; }).join(","), "1. Drittel3,2. Drittel1,3. Drittel1,Verlängerung1", "Drittel, OT als Verlaengerung");
  gleich(s.seiten.join(":"), "3:3", "Heim und Gast");
  gleich(s.tore + "|" + s.ueberzahl + "|" + s.unterzahl, "5|2|1", "Tore in Ueber- und Unterzahl");
  gleich(s.ligen.map(function (l) { return l.liga + ":" + l.spiele + ":" + l.minSchnitt; }).join(","), "L1:2:9.5,L2:1:6", "Ligen nach Strafminuten je Spiel");
  gleich(s.monate.map(function (m) { return m.monat + ":" + m.spiele; }).join(","), "2026-10:2,2026-11:1", "Monate in Reihenfolge");
  gleich(s.alter.map(function (x) { return x.name + ":" + x.spiele; }).join(","), "L1:2,L2:1", "Altersklassen: unbekanntes erstes Wort steht fuer sich");
  gleich(["Senioren RLW", "U15 RLB", "U9 LL Lila", "Frauen LL", "DFEL2 Nord", "U20 BZL", ""].map(P.altersKlasse).join("|"),
    "Senioren|U15|U9|Frauen|Frauen|U20|Sonstige", "Altersklasse aus dem Ligennamen");
  gleich(P.altersSortiert(["U9", "Sonstige", "U15", "Frauen", "Senioren", "U20"]).join(","), "Senioren,Frauen,U20,U15,U9,Sonstige", "Erwachsene zuerst, Jugend von alt nach jung");
  gleich([{ tore_heim: 3, tore_gast: 1 }, { tore_heim: 2, tore_gast: 3 }, { tore_heim: 2, tore_gast: 2 }, { tore_heim: null, tore_gast: null }].map(P.siegerSeite).join("|"),
    "heim|gast||", "Sieger fuer die Farbe am Endstand");
  gleich(s.haertest[0].z.kennung + "|" + s.haertest[0].min + "|" + s.haertest.length, "a|19|2", "Spiele mit den meisten Strafminuten, ohne Strafe nicht");
  pruefe(P.strafStatistik([{ strafen: null }]) === null, "ohne Bericht keine Statistik");
  gleich([1, 2, 4, 5, 10, 20, 25, 0].map(P.strafArt).join("|"),
    "Ohne Minuten (Penalty)|Kleine Strafe|Doppelte kleine Strafe|Große Strafe|Disziplinarstrafe|Spieldauer oder Matchstrafe|Spieldauer oder Matchstrafe|Ohne Minuten (Penalty)", "Strafart aus den Minuten");
  pruefe(/keinen Spielbericht/.test(P.profilLeerText(0, 0)), "Strafprofil leer: noch gar keine Berichte");
  pruefe(/\(12 Berichte/.test(P.profilLeerText(0, 12)), "Strafprofil leer: keiner zu meinen Spielen");
  pruefe(/Erst 2 deiner Spiele/.test(P.profilLeerText(2, 12)) && /Erst eines/.test(P.profilLeerText(1, 12)), "Strafprofil leer: zu wenige");
  pruefe(/seit der Saison 2026\/27/.test(P.berichtFehltText({ beginn: "2020-01-01T18:00:00Z", liga: "Senioren RLW" })), "Bericht fehlt: Vorsaison");
  pruefe(/nur für Spiele des EHV/.test(P.berichtFehltText({ beginn: new Date().toISOString(), liga: "U15 RLB" })), "Bericht fehlt: diese Saison, noch nicht gefunden");
  pruefe(P.FUNKTIONEN.filter(function (f) { return f[0] === "strafstatistik" && f[4] === "beta" && f[3] === false; }).length === 1, "Strafen im Verband ist Beta und aus");
  // 1.50: Saisons, Raster, Rekorde
  gleich(P.saisonReihe(["2029-01-05T18:00:00Z", "2026-10-01T18:00:00Z"]).join(","), "2028/29,2027/28,2026/27", "Saisons lueckenlos, neueste zuerst");
  gleich(P.saisonReihe([]).length + "|" + P.saisonFilter(""), "0|", "ohne Zeilen keine Saison, ohne Saison kein Filter");
  pruefe(/beginn=gte\.2026-(06-30|07-01).*beginn=lt\.2027-(06-30|07-01)/.test(decodeURIComponent(P.saisonFilter("2026/27"))), "Saison als Zeitraum vom 1. Juli an");
  var zweiS = [{ liga: "L", beginn: "2026-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 3, tore_gast: 1 },
    { liga: "L", beginn: "2028-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 0, tore_gast: 1 },
    { liga: "L", beginn: "2028-12-01T18:00:00Z", heim: "A", gast: "B", tore_heim: null, tore_gast: null }];
  var tabs = [{ liga: "L", team: "A", platz: 1, pkt: 3, saison: "2026/27" }, { liga: "L", team: "B", platz: 1, pkt: 9, saison: "2028/29" }];
  var jetzt = new Date("2028-11-01T12:00:00Z").getTime();
  var neu = P.ligaSeite(zweiS, jetzt, tabs), alt = P.ligaSeite(zweiS, jetzt, tabs, "2026/27");
  gleich(neu.saison + "|" + neu.tabelle[0].team + "|" + neu.kommend.length + "|" + neu.saisons.join(","), "2028/29|B|1|2028/29,2026/27", "Ligaseite: neueste Saison, zur Wahl nur Saisons mit Spielen");
  gleich(alt.saison + "|" + alt.tabelle[0].team + "|" + alt.kommend.length + "|" + alt.ergebnisse.length, "2026/27|A|0|1", "alte Saison mit ihrer eigenen Abschlusstabelle, ohne kommende Spiele");
  pruefe(P.vorgeschichte({ liga: "L", beginn: "2027-10-01T18:00:00Z", heim: "A", gast: "B" }, zweiS, tabs).verband === false, "Vorgeschichte nimmt nie die Tabelle einer anderen Saison");
  gleich(P.saisonVergleich([{ saison: "2026/27", liga: "U15 RLB", berichte: 2, strafen: 4, minuten: 10 }, { saison: "2026/27", liga: "Senioren RLW", berichte: 2, strafen: 4, minuten: 30 },
    { saison: "2027/28", liga: "U15 RLB", berichte: 1, strafen: 1, minuten: 2 }, { saison: "2025/26", liga: "L", berichte: 0 }]).map(function (x) { return x.saison + ":" + x.minSchnitt; }).join(","),
    "2027/28:2,2026/27:10", "Saisons im Vergleich, ohne Bericht keine Zeile");
  gleich(P.saisonVergleich([{ saison: "2026/27", liga: "U15 RLB", berichte: 2, strafen: 1, minuten: 10 }, { saison: "2026/27", liga: "Senioren RLW", berichte: 2, strafen: 1, minuten: 30 }], "U15")[0].minSchnitt, 5, "Vergleich nur einer Altersklasse");
  var ra = P.strafStatistik([
    { liga: "Senioren RLW", beginn: "2026-10-01T18:00:00Z", strafen: [{ p: "1", zeit: "03:00", seite: "h", min: 2 }, { p: "3", zeit: "58:00", seite: "g", min: 2 }] },
    { liga: "U13 RL", beginn: "2026-10-01T18:00:00Z", strafen: [{ p: "1", zeit: "04:00", seite: "h", min: 2 }, { p: "3", zeit: "31:00", seite: "h", min: 2 }] }]).raster;
  gleich(ra.length + "|" + ra[0].schnitt + "|" + ra[11].spiele + "|" + ra[11].schnitt + "|" + ra[6].schnitt, "12|1|1|1|0.5", "Raster: das kurze Jugendspiel zaehlt nicht in der 55. Minute");
  // 1.54: Vergehen nachschlagen, Saison im Sommer
  function codes(q) { return P.strafSuche(q).map(function (x) { return x.code; }).join(" "); }
  gleich(codes("Crosscheck") + "|" + codes("knie") + "|" + codes("hi-st") + "|" + codes("2nd5"), "CROSS|CLIP KNEE|HI-ST|2ND5", "Suche nach anderem Namen, Wortteil und Code");
  gleich(codes("stock").split(" ").slice(0, 4).join(" "), "CROSS BUT-E SLASH SPEAR", "Treffer am Namensanfang zuerst");
  gleich(P.strafSuche("").length + "|" + codes("gibtesnicht"), "81|", "ohne Suche alle, Unsinn findet nichts");
  // 1.61: die Suche unter Regeln ersetzt auch die Filterknoepfe je Strafart
  var sp = [{ code: "2", name: "Kleine Strafe" }, { code: "5+SPD", name: "Große Strafe + Spieldauer" }, { code: "MS", name: "Matchstrafe" }];
  var stich = { name: "Stockstich", codes: ["5+SPD", "MS"], info: "" };
  gleich(["", "stock", "5 + spd", "ms", "Matchstrafe", "große strafe", "2", "SPD", "kleine", "+"].map(function (q) { return P.strafPasst(stich, q, sp) ? 1 : 0; }).join(""),
    "1111110000", "Vergehen nach Name, Kürzel und Strafart finden");
  var zwei = ["2027/28", "2026/27"];
  gleich([new Date(2027, 7, 20), new Date(2027, 8, 5), new Date(2028, 7, 1)].map(function (x) { return P.startSaison(zwei, x); }).join("|") + "|" + P.startSaison([], new Date(2027, 7, 1)),
    "2026/27|2027/28|2027/28|", "August zeigt die letzte ganze Saison, ab September die neue");
  // 1.55: umbenannte Ligen
  var ln = { "U15 RLB": "U15 Regionalliga", "U15 Regionalliga": "U15 RL West" };
  gleich(P.ligaHeute("U15 RLB", ln) + "|" + P.ligaHeute("U17 RL", ln) + "|" + P.ligaHeute("toString", ln), "U15 RL West|U17 RL|toString", "zweimal umbenannt: der letzte Name gilt");
  gleich(P.ligaHeute("A", { A: "B", B: "A" }), "A", "im Kreis verbunden: bleibt, wie es ist");
  gleich(P.ligaAlle("U15 Regionalliga", ln).sort().join("|"), "U15 RL West|U15 RLB|U15 Regionalliga", "alle Namen einer Liga");
  var lz = [{ liga: "U15 RLB", id: 1 }, { liga: "U17 RL", id: 2 }], la = P.ligaAngleichen(lz, ln);
  gleich(la[0].liga + "|" + la[0].ligaDamals + "|" + lz[0].liga + "|" + (la[1] === lz[1]), "U15 RL West|U15 RLB|U15 RLB|true", "angeglichen wird eine Kopie");
  gleich(P.ligaFrage(["U15 RLB"]) + " " + decodeURIComponent(P.ligaFrage(["A, B", 'C"D'])), '&liga=eq.U15%20RLB &liga=in.("A, B","C\\"D")', "Abfrage fuer einen und mehrere Namen");
  var sz = [["2026/27", "U15 RLB"], ["2026/27", "U17 RL"], ["2027/28", "U15 RL West"], ["2027/28", "U17 RL"], ["2027/28", "U13 LL"]].map(function (x) { return { saison: x[0], liga: x[1], spiele: 5 }; });
  gleich(JSON.stringify(P.ligaPaare(sz, {})), '[{"alt":"U15 RLB","bis":"2026/27","neu":["U15 RL West"]}]', "verbinden laesst sich nur, was nacheinander spielt, in derselben Altersklasse");
  gleich(P.ligaPaare(sz, { "U15 RLB": "U15 RL West" }).length + "|" + P.ligaPaare(sz.slice(0, 2), {}).length, "0|0", "verbunden oder nur eine Saison: nichts zu tun");
  gleich(P.tabellenAngleichen([{ liga: "U15 RLB", saison: "2026/27", team: "A" }, { liga: "U15 RLB", saison: "2027/28", team: "B" }, { liga: "U15 RL West", saison: "2027/28", team: "C" }], ln).map(function (z) { return z.team; }).join(""), "AC",
    "mitten in der Saison umbenannt: nur die neue Tabelle");
  // 1.60: umbenannte Vereine, als neu abgehakte Namen
  gleich(P.ligaPaare(sz, {}, { "U15 RL West": 1 }).length, 0, "als neu abgehakt: keine Frage mehr");
  var vt = [["2026/27", "U15 RLB", "EV Probestadt"], ["2026/27", "U15 RLB", "ESC Muster"], ["2026/27", "U17 RL", "Alt Eisclub"], ["2027/28", "U15 RLB", "ESC Muster"],
    ["2027/28", "U15 RLB", "Probestadt Eisbären"], ["2027/28", "U15 RLB", "Adler Beispiel"]].map(function (x) { return { saison: x[0], liga: x[1], team: x[2] }; });
  gleich(JSON.stringify(P.vereinPaare(vt, {})), '[{"alt":"EV Probestadt","bis":"2026/27","neu":["Probestadt Eisbären","Adler Beispiel"],"aehnlich":["Probestadt Eisbären"]}]', "Vereine: gleiche Altersklasse, aehnliche Namen zuerst");
  var va = P.vereinAngleichen([{ heim: "A alt", gast: "B" }], { "A alt": "A" })[0];
  gleich(va.heim + va.heimDamals + va.gast, "AA altB", "Verein unter heutigem Namen, der alte bleibt dabei");
  var vh = P.vorgeschichte({ liga: "X", beginn: "2027-12-20T18:00:00Z", heim: "A", gast: "B" },
    P.vereinAngleichen([{ liga: "X", beginn: "2026-12-01T18:00:00Z", heim: "B", gast: "A alt", tore_heim: 1, tore_gast: 2 }], { "A alt": "A" }));
  gleich(vh.duelle.length + vh.duelle[0].gast, "1A alt", "Duell unter dem alten Namen zaehlt und heisst wie damals");
  // 1.53: die ganze amtliche Liste (EGREP-Handbuch v24.04)
  var amtlich = "DIS-N ADJ-E ALTRC BOARD BENCH INTRF TRIP BITING MOL ABUSE ATTUDE P-FRE BD-CK CLIP CHE-H KNEE CHE-B MISC ELBOW EXC-RP EX-RP FAL-P FISTI F-OFF DAN-E GR-MI HOOK HOLD HO-MA P-HOL HO-ST HAND-P HI-ST IL-EG IL-ST FIGHT H-BUT CRITIC MATCH OBS-L PEN-S P-OUT DIVE OTHER GA-MI L-BCH DELAY STA-L CROSS BUT-E SLASH SPEAR TEAM T-BCH GK-PEN KICK ROUGH EQ-INF ILL-H CHARG CH-PL UN-SP UNSP-O BLOOD TAUNTING L-PLB L-PEB AD-EQ LA-HI ATT-K ATT-I INT-S TOO-M SLEW-F REFUS REFUSE THR-P THR-ST THR-S BR-ST 2ND5 HANDP";
  gleich(amtlich.split(" ").filter(function (c) { return P.strafName(c) === c; }).join(" "), "", "jeder Code der amtlichen Liste hat einen Namen");
  gleich([P.strafName("CHE_H"), P.strafName("UNSP-O"), P.strafName("UN-SP"), P.strafName("2ND5"), P.strafName("CH-PL")].join("|"),
    "Check gegen den Kopf und Nacken|Vergehen Offizieller|Unsportliches Verhalten|Zweite große Strafe in einem Spiel|Unkorrekter Spielerwechsel", "Namen wie in der amtlichen Liste");
  pruefe(P.strafRegel("BUT-E").nr === 58 && P.strafRegel("IL-EG").nr === 12, "amtliche Schreibweise findet die Regel");
  // 1.52: alle Kuerzel aus 640 echten Berichten des EHV (15.12.2026)
  var roh = "TRIP ROUGH CHARG HOOK SLASH INTRF BOARD CROSS HOLD UN-SP HI-ST GA-MI ELBOW BENCH DELAY TOO-M OTHER FIGHT CHE-H PEN-S KNEE CH-PL FISTI MISC CRITIC EQ-INF HO-ST CHE-B MATCH CLIP ILL-H SPEAR ABUSE GK-PEN F-OFF THR-S HANDP DAN-E"
    .split(" ").filter(function (c) { return P.strafName(c) === c; });
  gleich(roh.join(" "), "", "jedes Kuerzel des EHV hat einen deutschen Namen");
  function zt(id, zeiten) { return { id: id, beginn: "2026-10-0" + id + "T18:00:00Z", tore_heim: zeiten.length, tore_gast: 0, tore: zeiten.map(function (x) { return { p: "1", zeit: x, seite: "h" }; }) }; }
  var tipp = {}; P.rekorde([zt(1, ["00:00", "05:00", "05:01"]), zt(2, ["00:20", "00:25"])]).forEach(function (x) { tipp[x.art] = x.text; });
  gleich(tipp.schnell + "|" + tipp.doppel, "nach 0:20|in 0:05", "Tor bei 00:00 und zwei Tore in einer Sekunde sind Tippfehler");
  // 1.51: ein U15-Spiel ohne spaete Ereignisse galt als 60-Minuten-Spiel
  function u15(zeiten) { return { liga: "U15 RLB", beginn: "2026-10-01T18:00:00Z", strafen: zeiten.map(function (x) { return { p: x[0], zeit: x[1], seite: "h", min: 2 }; }) }; }
  var u = [u15([["2", "18:00"], ["3", "44:00"]]), u15([["3", "33:00"]]), u15([["1", "05:00"]])];
  gleich(P.drittelJeLiga(u)["U15 RLB"] + "|" + P.strafStatistik(u).raster.length, "15|9", "Drittellaenge aus allen Spielen der Liga, Raster endet mit der 45. Minute");
  gleich(P.drittelJeLiga([{ liga: "S", strafen: [{ p: "3", zeit: "58:00", seite: "h", min: 2 }] }]).S, 20, "Senioren bleiben bei 20 Minuten");
  function tor(p, zeit, seite, art) { return { p: p, zeit: zeit, seite: seite, art: art || "" }; }
  var rk = P.rekorde([
    { id: 1, beginn: "2026-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 3, tore_gast: 2, zusatz: "", fakten: [["Besucher", "1.250"]], strafen: [{ seite: "h", min: 2 }],
      tore: [tor("1", "01:00", "g"), tor("1", "01:20", "g"), tor("2", "25:00", "h", "PP1"), tor("3", "41:00", "h", "PP2"), tor("3", "59:48", "h")] },
    { id: 2, beginn: "2026-10-02T18:00:00Z", heim: "C", gast: "D", tore_heim: 9, tore_gast: 0, zusatz: "", tore: [tor("1", "00:05", "h")] },
    { id: 3, beginn: "2026-10-03T18:00:00Z", heim: "E", gast: "F", tore_heim: 5, tore_gast: 4, zusatz: "" }]);
  var rt = {}; rk.forEach(function (x) { rt[x.art] = x.z.id + ":" + x.text; });
  gleich([rt.torreich, rt.sieg, rt.aufholjagd, rt.spaet, rt.doppel, rt.ueberzahl, rt.zuschauer].join("|"),
    "2:9:0|2:9:0|1:2 Tore Rückstand|1:0:12 vor Schluss|1:in 0:20|1:2 Tore|1:1.250", "Rekorde, bei Gleichstand das fruehere Spiel");
  gleich(rt.schnell, "1:nach 1:00", "unvollstaendige Torfolge (1 von 9 Toren) bringt keinen Rekord im Spielverlauf");
  gleich(P.rekorde([{ id: 4, beginn: "2026-10-01T18:00:00Z", tore_heim: 0, tore_gast: 0 }]).length, 0, "torloses Spiel: kein Rekord");
  gleich(P.zeitleisteText({ art: "tor", p: "2", seite: "g", x: { zeit: "23:10", stand: "2:2", schuetze: "CONNOLLY A. (23)", art: "SH1", vorlagen: ["LANG P. (6)"] } }, ["DIN", "EGDL"]).join(" / "),
    "Tor 2:2 · EGDL · Connolly A. (23) / 2. Drittel, 23:10 · Unterzahl · Vorlage Lang P. (6)", "Zeitleiste angetippt: Tor");
  // Schilder im Querformat: keine zwei uebereinander, keins ueber den Rand
  var sch = P.zeitleisteSchilder([{ art: "tor", min: 0.5, seite: "h" }, { art: "strafe", min: 1, seite: "h" }, { art: "tor", min: 3, seite: "h" }, { art: "tor", min: 4, seite: "h" }, { art: "tor", min: 4, seite: "g" }, { art: "tor", min: 60, seite: "h" }], 60, 720, 108, 2);
  gleich(JSON.stringify(sch), JSON.stringify([{ links: 0, ebene: 0 }, null, { links: 0, ebene: 1 }, null, { links: 0, ebene: 0 }, { links: 612, ebene: 0 }]), "Schilder: Rand, zweite Ebene, kein Platz, andere Seite");
  gleich(P.zeitleisteSchilder([{ art: "tor", min: 5, seite: "h" }], 60, 720, 108, 0)[0], null, "Schilder: ohne Ebene keines");
  gleich(P.zeitleisteText({ art: "strafe", p: "OT", seite: "h", dauer: 2, x: { zeit: "61:29", spieler: "ORTH T. (98)", grund: "HOLD" } }, ["DIN", "EGDL"]).join(" / "),
    "2 Min. · DIN · Orth T. (98) / Verlängerung, 61:29 · Halten", "Zeitleiste angetippt: Strafe");
  pruefe(P.FUNKTIONEN.filter(function (f) { return f[0] === "rekorde" && f[4] === "beta" && f[3] === false; }).length === 1, "Rekorde sind Beta und aus");
  // 1.43: Zeitleiste
  gleich([P.spielMinute("61:20").toFixed(2), P.spielMinute("05:00"), P.spielMinute(""), P.spielMinute("x")].join("|"), "61.33|5||", "Spielminute aus der Zeit");
  var zl = P.zeitleiste({ torfolge: [{ p: "1", zeit: "05:00", seite: "h", stand: "1:0" }, { p: "OT", zeit: "61:20", seite: "g", stand: "1:1" }],
    strafen: [{ p: "3", zeit: "45:10", seite: "g", min: 2 }, { p: "SO", zeit: "65:00", seite: "h", min: 0 }] });
  gleich(zl.drittel + "|" + zl.laenge + "|" + zl.ot + "|" + zl.punkte.length, "20|65|true|3", "Senioren: 20er Drittel, Verlaengerung, Penaltyschiessen nicht auf der Leiste");
  var zj = P.zeitleiste({ torfolge: [{ p: "1", zeit: "05:00", seite: "h" }, { p: "3", zeit: "33:00", seite: "g" }] });
  gleich(zj.drittel + "|" + zj.laenge + "|" + zj.ot, "15|45|false", "Jugend: kuerzere Drittel aus den Zeiten erkannt");
  var zu = P.zeitleiste({ torfolge: [{ p: "2", zeit: "03:00", seite: "h" }, { p: "3", zeit: "12:00", seite: "g" }] });
  gleich(zu.punkte.map(function (q) { return q.min; }).join(","), "23,52", "Uhr je Drittel: auf durchgehende Zeit umgerechnet");
  var zs = P.zeitleiste({ torfolge: [{ p: "1", zeit: "10:00", seite: "h" }, { p: "1", zeit: "10:30", seite: "h" }, { p: "1", zeit: "18:00", seite: "h" }],
    strafen: [{ p: "1", zeit: "10:00", seite: "g", min: 2 }, { p: "1", zeit: "11:00", seite: "g", min: 2 }, { p: "1", zeit: "12:30", seite: "g", min: 2 }] });
  gleich(zs.punkte.map(function (q) { return q.art.charAt(0) + q.ebene; }).join(","), "t0,s0,t1,s1,s0,t0", "Was sich beruehrt, steht uebereinander");
  gleich(zs.ebenen.htor + "|" + zs.ebenen.gstrafe + "|" + zs.ebenen.hstrafe, "2|2|0", "Ebenen je Seite und Art");
  pruefe(P.zeitleiste({ torfolge: [], strafen: [] }) === null && P.zeitleiste(null) === null, "ohne Tore und Strafen keine Zeitleiste");
  pruefe(P.FUNKTIONEN.filter(function (f) { return f[0] === "zeitleiste" && f[4] === "beta" && f[3] === false; }).length === 1, "Zeitleiste ist Beta und aus");
  pruefe(P.FUNKTIONEN.filter(function (f) { return f[0] === "berichtfarben" && f[4] === "beta" && f[3] === false; }).length === 1, "Farben im Spielbericht sind Beta und aus");
})();

// 1.70: kompletter Spielplan aus drei Quellen, jedes Spiel einmal
(function () {
  console.log("\nKompletter Spielplan");
  require(path.join(WURZEL, "docs", "portal.js"));
  var zuordnen = window.Portal.pruefstand.zuordnen, jetzt = new Date("2026-12-15T12:00:00Z").getTime();
  var esrw = [
    { kennung: "a", beginn: "2026-12-10T19:00:00Z", liga: "U17 Oberliga", paarung: "EC Probe - EV Muster", halle: "Nord", besetzung: [{ name: "Person, Probe", rolle: "SR" }] },
    { kennung: "b", beginn: "2026-12-20T19:00:00Z", liga: "U15 RLB", paarung: "ESC Beispiel - EHC Vorlage", halle: "", besetzung: [] }];
  var verband = [
    { id: "1", kennung: "a", beginn: "2026-12-10T19:00:00Z", liga: "U17 Oberliga", heim: "EC Probe", gast: "EV Muster", tore_heim: 3, tore_gast: 2, hat: "ENDSTAND" },
    { id: "2", kennung: null, beginn: "2026-12-09T19:00:00Z", liga: "U13 LL", heim: "Fremd", gast: "Anders", tore_heim: 0, tore_gast: 0 }];
  var portal = [
    { id: "2", beginn: "2026-12-09T19:00:00Z", liga: "U13 LL", heim: "Fremd", gast: "Anders", ort: "Halle F" },
    { id: "3", beginn: "2026-12-20T19:00:00Z", liga: "U15 RLB", heim: "ESC Beispiel", gast: "EHC Vorlage", ort: "Halle B" },
    { id: "4", beginn: "2026-12-21T19:00:00Z", liga: "U9", art: "turnier", heim: "GSC Moers", gast: "", ort: "Moers" },
    { id: "5", beginn: "2026-12-22T19:00:00Z", liga: "U9", heim: "X", gast: "Y", weg: true }, { id: "6", beginn: null, liga: "U9", heim: "X", gast: "Y" }];
  var l = P.gesamtplan(esrw, verband, portal, zuordnen);
  gleich(l.length, 4, "jedes Spiel einmal, gestrichene und ohne Termin nicht");
  gleich(l[0].tore_heim + ":" + l[0].tore_gast + " " + l[0].bericht, "3:2 1", "Endstand und Bericht am eigenen Spiel");
  gleich(l[1].halle, "Halle B", "ohne Kennung wiedererkannt, Halle vom Verband");
  gleich(l[2].halle + "|" + l[2].esrw + "|" + l[2].bericht, "Halle F|false|undefined", "fremdes Spiel, ohne Bericht kein Link");
  gleich(l[3].paarung, "Turnier, GSC Moers", "Turnier ohne Gegner");
  gleich(P.gesamtplanFiltern(l, { teil: "kommt" }, jetzt).map(function (z) { return z.liga; }).join(), "U15 RLB,U9", "kommende, naechstes zuerst");
  gleich(P.gesamtplanFiltern(l, { teil: "war" }, jetzt).map(function (z) { return z.liga; }).join(), "U17 Oberliga,U13 LL", "gespielte, neuestes zuerst");
  gleich(P.gesamtplanFiltern(l, { teil: "war", wer: "fremd" }, jetzt).length, 1, "nur ohne ESRW-Gespann");
  gleich(P.gesamtplanFiltern(l, { teil: "war", such: "person" }, jetzt).length, 1, "Suche findet Kollegen");
  gleich(P.gesamtplan(esrw, [], [], null).length, 2, "ohne Verband bleibt esrw.de");
})();

// ---- Hallen mit dem Verband vergleichen (2.04). Schreibweisen des Verbands,
// Hallen aus venues.json: jede muss zu genau ihrer Halle finden
(function () {
  var adr = {}, roh = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "venues.json"), "utf8")).hallen;
  Object.keys(roh).forEach(function (k) { adr[roh[k].name] = roh[k].adresse; });
  [["Herne, Hannibal-Arena", "Gysenberghalle Herne"], ["Gelsenkirchen, Emscher-Lippe-Halle", "Emscher-Lippe-Halle Gelsenkirchen"],
    ["Düsseldorf, Eissporthalle Benrath", "Eissporthalle Düsseldorf-Benrath"], ["Düsseldorf, Eisstadion an der Brehmstrasse Trainingshalle", "Eishalle Brehmstraße"],
    ["Krefeld, Rheinlandhalle", "Rheinlandhalle Krefeld"], ["Krefeld, YAYLA ARENA", "Yayla Arena Krefeld"], ["Köln, Kölnarena 2", "Kölnarena 2"],
    ["Bergisch Gladbach, Eissporthalle", "Eissporthalle Bergisch Gladbach"], ["Essen-West, Eissporthalle", "Eissporthalle Essen-West"],
    ["Aachen, 100'5 Arena", "100'5 Arena Aachen"], ["Dortmund, Eissportzentrum Westfalen", "Eissportzentrum Westfalen"], ["Lippstadt, Der Eisschuppen", "Der Eisschuppen Lippstadt"],
    ["Iserlohn, Eissporthalle am Seilersee", "Eissporthalle am Seilersee"], ["Neuwied, IceHouse", "Ice House Neuwied"], ["Troisdorf, Icedome", "ICEDOME Troisdorf"],
    ["Duisburg, PreZero Rheinlandhalle", "PreZero Rheinlandhalle Duisburg"], ["Rheine, Eissporthalle", "Rheiner Eissporthalle"], ["Unbekannt, Eishalle", ""]].forEach(function (x) {
    gleich(P.halleLautVerband(x[0], adr).join(), x[1], "Halle laut Verband: " + x[0]);
  });
  var Q = window.Portal.pruefstand;
  function e(id, paarung, halle, quelle) { return { id: id, kennung: id, beginn: "2026-12-23T19:00:00+01:00", liga: "Senioren BZL", paarung: paarung, halle: halle, halle_quelle: quelle || "verein" }; }
  function v(id, heim, gast, ort, mehr) { return Object.assign({ id: id, beginn: "2026-12-23T18:00:00Z", liga: "Senioren BZL", heim: heim, gast: gast, ort: ort }, mehr); }
  var falsch = e("a", "Herner EV 1b - ESV Bergisch Gladbach 1b", "Emscher-Lippe-Halle Gelsenkirchen");
  var r = P.hallenAbgleich([falsch, e("b", "GSC Moers - Neusser EV", "Eissporthalle Moers")],
    [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena"), v("2", "GSC Moers", "Neusser EV", "Moers, Eissporthalle")], adr, {}, Q);
  gleich(r.anders.length + "|" + r.gut.length + "|" + r.anders[0].hallen.join() + "|" + r.anders[0].wartet, "1|1|Gysenberghalle Herne|false", "Herner EV 1b faellt auf, Moers stimmt");
  var zuo = {}; zuo[P.vereinSchluessel("Herner EV 1b")] = "Gysenberghalle Herne";
  gleich(P.hallenAbgleich([falsch], [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena")], adr, zuo, Q).anders[0].wartet, true, "schon zugeordnet, wartet auf den Lauf");
  gleich(P.hallenAbgleich([falsch], [v("1", "ESV Bergisch Gladbach 1b", "Herner EV 1b", "Bergisch Gladbach, Eissporthalle")], adr, zuo, Q).anders[0].getauscht, true, "Heimrecht getauscht erkannt");
  gleich(P.hallenAbgleich([falsch], [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena", { abgesagt: true })], adr, {}, Q).anders.length, 0, "abgesagte zaehlen nicht");

  // ---- Zeiten (2.05). Dieselben Faelle in test_esrw.py (verband_abgleich.py)
  var j = new Date("2026-12-20T12:00:00Z").getTime(), moers = e("GSC|1", "GSC Moers - Neusser EV", "Eissporthalle Moers");
  function z(p, verlegt, spiele) { return P.hallenAbgleich(spiele || [moers], p, adr, {}, Q, verlegt, j).zeiten.map(function (x) { return x.art + ":" + x.merk.slice(12); }).join(); }
  function m(id, mehr) { return v(id, "GSC Moers", "Neusser EV", "Moers, Eissporthalle", mehr); }
  gleich(z([m("1")]), "", "gleiche Zeit: nichts");
  gleich(z([m("1", { beginn: "2026-12-23T19:30:00Z" })]), "zeit:2026-12-23T19:30", "andere Uhrzeit");
  gleich(z([m("1", { beginn: "2026-12-22T23:00:00Z", zeit_offen: true })]), "", "Uhrzeit offen am selben Tag: nichts");
  gleich(z([m("1", { abgesagt: true })]), "abgesagt:abgesagt", "Absage");
  gleich(z([m("1", { abgesagt: true }), m("2")]), "", "abgesagt und neu angelegt: das neue zaehlt");
  gleich(z([m("1", { beginn: "2027-01-09T18:00:00Z" })]), "", "anderer Tag ohne Verlegung: ein anderes Spiel");
  gleich(z([m("1", { beginn: "2027-01-09T18:00:00Z" })], [{ spiel: "1", vorher_beginn: "2026-12-23T18:00:00Z" }]), "zeit:2027-01-09T18:00", "auf einen anderen Tag verlegt");
  gleich(z([m("1", { gast: "Grefrather EG", beginn: "2026-12-23T19:30:00Z" })]), "", "nur ein Verein passt: keine Aussage zur Zeit");
  gleich(z([m("1", { weg: true, beginn: "2026-12-23T19:30:00Z" })]), "", "nicht mehr im Plan: nichts");
  var frueher = Object.assign({}, moers, { beginn: "2026-12-10T19:00:00+01:00" });
  gleich(z([m("1", { beginn: "2026-12-10T19:30:00Z" })], [], [frueher]), "", "gespielt: die Zeit ist egal");
  var l = P.hallenAbgleich([falsch], [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena", { quelle: "ehv", liste: "/leagues/league/sen/bzl/94/" })], adr, {}, Q);
  gleich(l.anders[0].link, "https://ehv-nrw.de/leagues/league/sen/bzl/94/", "Link zur Liga beim Verband");
  gleich(P.hallenAbgleich([falsch], [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena", { quelle: "ehv", liste: "javascript:x" })], adr, {}, Q).anders[0].link, "", "kein Link aus etwas anderem als einem Pfad");
  // Seit 24.12.2026 fuehren die alten Ligaseiten des DEB nur noch auf den Start
  gleich(P.hallenAbgleich([falsch], [v("1", "Herner EV 1b", "ESV Bergisch Gladbach 1b", "Herne, Hannibal-Arena", { quelle: "deb", liste: "/liga/herren/u17/?divisionId=22655" })], adr, {}, Q).anders[0].link,
    "https://deb-online.live/?hl_div=22655&hl_tab=games", "Link auf den Spielplan der Runde beim DEB");
  var jz = Date.parse("2026-12-27T12:00:00+01:00"), bs = [{ halle: "A", beginn: "2026-12-12T18:00:00+01:00" }, { halle: "A", beginn: "2025-10-01T18:00:00+02:00" },
    { halle: "B", beginn: "2026-12-20T18:00:00+01:00" }, { halle: "A", beginn: "2026-12-30T18:00:00+01:00" }, { halle: "A", beginn: "" }];
  gleich(P.besucheText(P.hallenBesuche(bs, "A", jz)), "Du warst hier 2-mal, zuletzt am 12.12.2026.", "Besuche je Halle: kommende und andere Hallen zaehlen nicht");
  gleich(P.besucheText(P.hallenBesuche(bs, "B", jz)), "Du warst hier einmal, am 20.12.2026.", "ein Besuch");
  gleich(P.hallenBesuche(bs, "C", jz).n, 0, "noch nie dort");
})();
// 2.14: zum ersten Mal in einer Halle
(function () {
  function sp(tag, halle) { return { beginn: "2026-" + tag + "T18:00:00+01:00", halle: halle }; }
  var l = [sp("11-01", "A"), sp("11-08", "A"), sp("11-15", "B"), sp("11-22", "A"), sp("11-29", "B")], neu = sp("12-20", "C");
  gleich(new Date(P.hallenErstmals(l, neu)).toISOString().slice(0, 10), "2026-11-01", "erstes Mal: seit dem aeltesten Spiel");
  gleich(P.hallenErstmals(l, sp("12-20", "B")), null, "schon dort gewesen");
  gleich(P.hallenErstmals(l.slice(1), neu), null, "zu wenige Spiele, um das zu sagen");
  gleich(P.hallenErstmals(l.concat(sp("12-13", "C")), neu), null, "zwei kommende dort: nur das erste ist das erste Mal");
  gleich(typeof P.hallenErstmals(l.concat(sp("12-28", "C")), neu), "number", "ein spaeteres zaehlt nicht");
  var loch = l.slice(); loch.luecke = true;
  gleich(P.hallenErstmals(loch, neu), null, "keine Antwort ist nicht nie");
})();
// 2.14: Suche und Auswahl im Archiv
(function () {
  function sp(saison, paarung, halle, slug, rolle) { return { saison: saison, paarung: paarung, liga: "U15", halle: halle, besetzung: [{ slug: slug, name: "Muster, Kim", rolle: rolle }] }; }
  var l = [sp("2026/27", "Bären – Luchse", "Nord", "a", "HSR"), sp("2025/26", "Bären – Wölfe", "Nord", "a", "LSR"), sp("2024/25", "Dachse – Bären", "Ost", "a", "HSR"), sp("2024/25", "Bären – Füchse", "Ost", "b", "SR")];
  function v(w) { var x = P.archivVerdeckt(l, w); return x ? x.mehr + " " + x.art : "nichts"; }
  gleich(P.archivFilter(l, { q: "baeren", wer: "a" }).length, 3, "Archiv: ae findet ä, nur eigene");
  gleich(P.archivFilter(l, { r: "SR" }).length, 1, "Archiv: Rolle bei allen Kollegen");
  gleich(v({ q: "baren", s: "2026/27", wer: "a" }), "2 saison", "Archiv: in anderen Saisons");
  gleich(v({ q: "baren", h: "Nord", wer: "a" }), "1 filter", "Archiv: andere Halle");
  gleich(v({ q: "baren", s: "2026/27", h: "Nord", wer: "a" }), "2 filter", "Archiv: Saison und Halle");
  gleich(v({ q: "baren", wer: "a" }), "nichts", "Archiv: nichts verdeckt");
  gleich(v({ q: "", s: "2026/27" }), "nichts", "Archiv: ohne Suche");
  function m(f, da) { return P.planMarkenListe(f, da || { m: true, h: true, v: true }).map(function (x) { return x[1]; }).join("|"); }
  gleich(m({ m: true, l: ["U15", "U17"], q: "abends" }), "nur meine|Abends|U15|U17", "Marken");
  gleich(m({ m: true, v: true }, {}), "", "Marken: ausgeblendete Schalter zaehlen nicht");
})();

// Version 1.81: Paarung in zwei Stuecken, "Mit ..."
gleich(JSON.stringify(P.paarungTeile("EC Probe – EV Muster 1b")), '["EC Probe","EV Muster 1b"]', "Paarung am Strich geteilt");
gleich(JSON.stringify(P.paarungTeile("EC Rhein-Probe - EV Muster")), '["EC Rhein-Probe","EV Muster"]', "Bindestrich im Vereinsnamen trennt nicht");
pruefe(P.paarungTeile("Lehrgang") === null && P.paarungTeile("A – B – C") === null && P.paarungTeile(null) === null, "ohne genau zwei Vereine bleibt der Text ganz");
gleich(P.vornamen(["Muster, Max", "Probe, Max", "Test, Eva"]).join("|"), "Max M.|Max P.|Eva", "gleiche Vornamen bekommen den Anfangsbuchstaben");

// ---- Version 1.82: Beta-Pakete, jede Beta in genau einem
(function () {
  var alle = P.BETA_PAKETE.reduce(function (a, p) { return a.concat(p[2]); }, []);
  var betas = P.FUNKTIONEN.filter(function (f) { return f[4] === "beta"; }).map(function (f) { return f[0]; });
  gleich(betas.filter(function (k) { return alle.filter(function (x) { return x === k; }).length !== 1; }).join(), "", "jede Beta steht in genau einem Paket");
  gleich(alle.filter(function (k) { return betas.indexOf(k) < 0; }).join(), "", "Pakete nennen nur Betas, die es gibt");
})();

// ---- Version 1.90: Funktionen in Gruppen, Nutzung ohne Namen
(function () {
  var alle = P.FUNKTIONEN.map(function (f) { return f[0]; }), g = P.funktionGruppen(alle), flach = g.reduce(function (a, x) { return a.concat(x[1]); }, []);
  gleich(g.filter(function (x) { return x[0] === "Weitere"; }).length, 0, "keine Funktion faellt durch die Gruppen");
  gleich(flach.slice().sort().join(), alle.slice().sort().join(), "jede Funktion steht in genau einer Gruppe");
  gleich(P.BETA_PAKETE.filter(function (p) { return P.FUNKTION_GRUPPEN.filter(function (x) { return x[2].indexOf(p[0]) >= 0; }).length !== 1; }).length, 0, "jedes Beta-Paket gehoert zu einer Gruppe");
  gleich(P.funktionGruppen(["neu"])[0][0], "Weitere", "Unbekanntes geht nicht verloren");

  var k = P.NUTZUNG.map(function (x) { return x[0]; });
  gleich(k.filter(function (x, i) { return k.indexOf(x) !== i || !/^[a-z_]{2,30}$/.test(x) || /^portal/.test(x); }).join(), "", "Schluessel sind eindeutig, passen zur Datenbank, kein Portal");
  gleich(P.NUTZUNG.filter(function (x) { return x[3] && alle.indexOf(x[3]) < 0; }).length, 0, "jede genannte Funktion gibt es");
  gleich(Object.keys(P.NUTZ_KARTEN).filter(function (t) { return k.indexOf(P.NUTZ_KARTEN[t]) < 0; }).length, 0, "jede Karte hat einen Eintrag");
  [["detail", "", "start"], ["detail", "#start", "start"], ["detail", "#ich", "start"], ["detail", "#kollege-zwei", "kollege"], ["mitglieder", "#mitglieder/abrechnung", "abrechnung"],
   ["mitglieder", "#mitglieder/notizen/2026-01-01|A%20B", "notizen"], ["mitglieder", "#mitglieder/admin", null], ["mitglieder", "", null], ["spiel", "#spiel/2026|A – B", "spiel"],
   ["liga", "#bericht/b4", "bericht"], ["liga", "#liga/Senioren%20RLW", "liga"], ["statseite", "#statistik/kollege-zwei", "statistik"], ["portal", "#portal", null], ["auswahl", "#suche", "suche"]
  ].forEach(function (f) { gleich(P.nutzSeite(f[0], f[1], "ich"), f[2], "Nutzung: " + f[0] + " " + f[1]); });

  var zeilen = [];
  ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"].forEach(function (w) {
    zeilen.push({ woche: w, schluessel: "besuch", besuche: 20, aufrufe: 20 }, { woche: w, schluessel: "plan", besuche: 10, aufrufe: 40 }, { woche: w, schluessel: "rechner", besuche: w === "2026-11-16" ? 1 : 0, aufrufe: 1 });
  });
  var jetzt = new Date(2026, 11, 16, 9), an = function (x) { return x !== "tausch"; }, n = P.nutzungRechnen(zeilen, 4, jetzt, an);
  gleich(n.besuche + "|" + n.wochen, "80|4", "vier Wochen sind diese und drei davor");
  gleich(n.punkte[0].k + "|" + n.punkte[0].anteil, "plan|0.5", "Anteil an den Besuchen");
  pruefe(n.kaum.indexOf("rechner") >= 0 && n.kaum.indexOf("tausch") < 0, "kaum gebraucht, ohne Abgeschaltetes");
  gleich(P.nutzungRechnen(zeilen, 0, jetzt, an).besuche, 100, "0 heisst alles");
  gleich(P.nutzungRechnen(zeilen.slice(0, 3), 0, jetzt, an).kaum.length, 0, "aus einer Woche folgt nichts");
  gleich(P.nutzungRechnen([], 4, jetzt, an).punkte[0].anteil, 0, "ohne Zahlen kein NaN");

  // Version 1.91: zwoelf Wochen und die Richtung
  function reihe(werte) { // aelteste zuerst, die letzte ist die laufende Woche
    var z = []; werte.forEach(function (n, i) {
      var d = new Date(2026, 11, 14 - 7 * (werte.length - 1 - i), 12), w = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      z.push({ woche: w, schluessel: "besuch", besuche: 10 }); if (n) z.push({ woche: w, schluessel: "plan", besuche: n });
    }); return z;
  }
  function trend(w) { return P.nutzungVerlauf(reihe(w), "plan", jetzt).trend; }
  gleich(trend([1, 1, 1, 1, 5, 5, 5, 5, 0]), 1, "Verlauf: mehr, die laufende Woche zaehlt nicht");
  gleich(trend([5, 5, 5, 5, 1, 1, 1, 1, 9]), -1, "Verlauf: weniger");
  gleich(trend([5, 5, 5, 5, 5, 5, 5, 6, 0]), 0, "Verlauf: kleine Schwankung ist keine Richtung");
  gleich(trend([5, 5, 5, 5, 5, 5]), null, "Verlauf: ohne acht volle Wochen keine Aussage");
  var lang = P.nutzungVerlauf(reihe([1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5]), "plan", jetzt).wochen;
  gleich(lang.length + "|" + lang[11].besuche + "|" + lang[11].woche + "|" + lang[11].laeuft, "12|5|2026-12-14|true", "Verlauf: hoechstens zwoelf Wochen, die laufende zuletzt");
  var luecke = P.nutzungVerlauf([zeilen[0], zeilen[12]], "plan", jetzt).wochen;
  gleich(luecke.length + "|" + luecke[2].anteil, "5|null", "Verlauf: eine Woche ohne Besuche bleibt stehen");
  gleich(P.nutzungVerlauf([], "plan", jetzt).wochen.length, 0, "Verlauf: ohne Zahlen leer");
})();

// Version 1.93: Aufbau der Spielseite
(function () {
  var V = P.SPIEL_REIHE.vor;
  gleich(P.spielReihe({}, "vor").o.join(), V.join(), "Spielseite: ohne Wahl die Vorgabe");
  gleich(V.indexOf("vorgeschichte"), 2, "Spielseite: Vorgeschichte steht an dritter Stelle");
  gleich(P.spielReihe({ vor: { o: ["gespann", "anfahrt", "gibtsnicht", "gespann"] } }, "vor").o.slice(0, 3).join(), "gespann,vorgeschichte,absprachen", "Spielseite: neue Karten hinter ihrem Vorgaenger");
  gleich(P.spielReihe({ vor: { o: V.slice().reverse() } }, "vor").o.join(), V.slice().reverse().join(), "Spielseite: eigene Reihenfolge bleibt");
  gleich(P.spielReihe({ vor: { aus: ["anfahrt", "regeln", "bericht"] } }, "vor").aus.join(), "regeln", "Spielseite: Anfahrt bleibt immer da");
  gleich(P.spielReihe({ vor: { o: ["regeln"] } }, "nach").o.join(), P.SPIEL_REIHE.nach.join(), "Spielseite: vor und nach dem Spiel getrennt");
  gleich(P.spielSchieben(["a", "x", "b", "c"], ["a", "b", "c"], "a", 1).join(), "x,b,a,c", "Spielseite: versteckte Nachbarn sind kein Schritt");
  gleich(P.spielSchieben(["a", "x", "b", "c"], ["a", "b", "c"], "b", -1).join(), "b,a,x,c", "Spielseite: nach oben");
  gleich(P.spielSchieben(["a", "b"], ["a", "b"], "b", 1).join(), "a,b", "Spielseite: am Ende bleibt alles");
  var namen = P.SPIEL_KARTEN.map(function (k) { return k[0]; });
  gleich(V.concat(P.SPIEL_REIHE.nach).filter(function (k) { return namen.indexOf(k) < 0; }).join(), "", "Spielseite: jede Karte hat einen Namen");
})();

// 1.95: an der Seite erkennt die App eine neue Version
gleich([P.versionAus('<script src="app.js?v=1.95">'), P.versionAus(""), P.versionAus("<h1>Fehler</h1>")].join("|"), "1.95||", "Version aus der Seite");
// 1.94: eigene Ansichten im Spielplan
gleich(P.planAnsichtName({ m: true, q: "wochenende" }), "Meine Spiele · Wochenende", "Ansicht: Name aus den Filtern");
gleich(P.planAnsichtName({ l: ["A", "B", "C"] }), "3 Ligen", "Ansicht: viele Ligen als Zahl");
gleich(P.planAnsichtName({}), "Meine Ansicht", "Ansicht: ohne Filter");
pruefe(P.planStandGleich({ l: ["B", "A"], s: "Essen" }, { v: false, l: ["A", "B"], s: "essen" }), "Ansicht: Reihenfolge und Gross/Klein egal");
gleich(JSON.stringify(P.planStandardUm([{ n: "A", f: {}, d: true }, { n: "B", f: {} }], "B")), '[{"n":"A","f":{}},{"n":"B","f":{},"d":true}]', "Ansicht: nur eine ist Standard");
gleich(JSON.stringify(P.planStandardUm([{ n: "A", f: {}, d: true }], "A")), '[{"n":"A","f":{}}]', "Ansicht: zweiter Tipp nimmt den Standard weg");
pruefe(!P.planStandGleich({ m: true }, {}), "Ansicht: anderer Filter ist eine andere");

// 2.01: Kurzregeln nach Lage
(function () {
  var L = P.KURZ_LAGEN, titel = L.map(function (l) { return l[0]; });
  function gibt(n) { return (n >= 1 && n <= 87) || (n >= 100 && n <= 102) || (n >= 200 && n <= 202); }
  gleich(titel.filter(function (t, i) { return titel.indexOf(t) !== i; }).join(), "", "Lagen: kein Titel doppelt");
  gleich(L.filter(function (l) { return l[2].some(function (r) { return !gibt(r[0]) || !r[1]; }); }).length, 0, "Lagen: nur Regeln, die es gibt, jede mit Stichwort");
  gleich(L.filter(function (l) { var n = l[2].map(function (r) { return r[0]; }); return n.some(function (x, i) { return n.indexOf(x) !== i; }); }).length, 0, "Lagen: keine Regel zweimal in einer Lage");
  function treffer(f) { return L.filter(function (l) { return P.lagePasst(l, f); }).map(function (l) { return l[0]; }); }
  pruefe(treffer("Tor zählt nicht").indexOf("Zählt das Tor?") >= 0, "Lagen: „Tor zählt nicht“");
  pruefe(treffer("prügelei")[0] === "Kampf oder Rangelei", "Lagen: Alltagswort");
  pruefe(treffer("Stock verloren")[0] === "Stock verloren oder kaputt", "Lagen: „Stock verloren“");
  gleich(treffer("quatschwort").length, 0, "Lagen: sonst nichts");
})();

console.log("\nVersion 2.15: was vorher galt, betroffene Heimspiele, alter Spielplan");
(function () {
  var jetzt = new Date(2027, 0, 5, 12).getTime();
  function ae(tag, felder, art) { return { kennung: "k", art: art || "geaendert", stand: new Date(2027, 0, tag, 10).toISOString(), felder: felder.map(function (f) { return { feld: f[0], vorher: f[1], nachher: "?" }; }) }; }
  var w = P.alteWerte([ae(4, [["Bully", "15:00 Uhr"]]), ae(3, [["Anstoß", "14:00 Uhr"], ["Gespann", "A"]]), ae(1, [["Halle", "Uralt"]]), ae(4, [["Halle", "Alt"]], "gespann")], jetzt);
  gleich(JSON.stringify(w), '{"k":{"Bully":"14:00 Uhr"}}', "die aelteste Aenderung der letzten vier Tage");
  var s = { beginn: new Date(2027, 0, 9, 16, 0).toISOString(), halle: "Neu" };
  gleich(P.altTexte(s, { Bully: "14:00 Uhr", Halle: "Alt" }).join("|"), "14:00 Uhr|Alt", "alte Uhrzeit und alte Halle");
  gleich(P.altTexte(s, { Bully: "16:00 Uhr", Halle: "Neu" }).length, 0, "wieder wie vorher: nichts");
  gleich(P.altTexte(s, { Halle: "unbekannt" }).length, 0, "unbekannte Halle war keine");
  pruefe(/08\.01\..*16:00 Uhr/.test(P.altTexte(s, { Datum: "08.01.2027" })[0]), "anderer Tag, gleiche Uhrzeit");
  gleich(P.altTexte(s, null, { beginn: new Date(2027, 0, 9, 15, 0).toISOString(), halle: "Neu" }).join("|"), "15:00 Uhr", "frische Korrektur, vor dem naechsten Lauf");
  gleich(P.altTexte(s, undefined).length, 0, "nichts geaendert");
  function sp(tag, paarung, mehr) { return Object.assign({ beginn: new Date(2027, 0, tag, 16).toISOString(), paarung: paarung, halle: "Alt", halle_quelle: "verein" }, mehr); }
  var l = [sp(4, "EC Muster - X"), sp(6, "EC Muster - A"), sp(7, "EC Muster 1b - B"), sp(8, "X - EC Muster"), sp(9, "EC Muster - C", { halle_quelle: "ort" }),
    sp(10, "EC Muster - D", { korrektur: { halle: "Alt" } }), sp(11, "EC Muster - E", { halle: "Neu" }), sp(12, "EC Muster - F", { ort_hinweis: "Soest" })];
  function b(ort, zuo) { return P.heimspieleBetroffen(l, zuo || {}, ort, "Neu", jetzt).map(function (x) { return x.paarung; }).join("|"); }
  gleich(b("EC Muster"), "EC Muster - A|EC Muster 1b - B", "nur kommende Heimspiele ohne eigenen Ort und ohne Korrektur");
  var z = {}; z[P.vereinSchluessel("EC Muster 1b")] = "Andere";
  gleich(b("EC Muster", z), "EC Muster - A", "die genauere Zuordnung der 1b bleibt");
  gleich(b("Soest"), "EC Muster - F", "Ort statt Verein");
  var t = Date.UTC(2027, 0, 5);
  gleich(P.verbandFrisch([{ id: 1, quelle: "ehv", gesehen: "2027-01-04T20:00:00Z" }, { id: 2, quelle: "ehv", gesehen: "2026-12-01T00:00:00Z" }, { id: 3, quelle: "deb", gesehen: "2026-12-30T09:00:00Z" }], t)
    .map(function (x) { return x.id; }).join(), "1,2", "ein alter Spielplan zaehlt nicht mit");
})();

console.log("\nVersion 2.17: Weg nach dem Abpfiff");
(function () {
  function sp(std, halle) { return { beginn: new Date(2027, 0, 9, std).toISOString(), halle: halle, paarung: "A - B " + std }; }
  function um(std, min) { return new Date(2027, 0, 9, std, min || 0).getTime(); }
  function kurz(w) { return w ? (w.heim ? "heim" : w.spiel.halle) : "-"; }
  var eins = sp(10, "Ost"), zwei = sp(16, "West"), tag = [eins, zwei];
  // 2.22: geschaetzte Dauer, null heisst: nichts anzeigen
  gleich(P.spielMinuten("Senioren RLW", null), 135, "Ende: Senioren 3 x 20");
  gleich(P.spielMinuten("U20 Regionalliga", null), 135, "Ende: U20");
  gleich(P.spielMinuten("U13 Landesliga", null), null, "Ende: U13 ohne Bericht unbekannt");
  gleich(P.spielMinuten("U13 Landesliga", 15), 110, "Ende: U13 mit Drittellaenge aus den Berichten");
  gleich(P.spielMinuten("U9 Turnier", 20), null, "Ende: Turnier der Kleinen nie");
  gleich(P.spielMinuten("Frauen Landesliga", null), null, "Ende: Frauen nur mit Bericht");
  gleich(P.spielMinuten("", null), null, "Ende: ohne Liga nichts");
  gleich(kurz(P.wegDanach([eins], eins, um(12), 150)), "-", "waehrend des Spiels bleibt es bei der Halle");
  gleich(kurz(P.wegDanach([eins], eins, um(12, 30), 150)), "heim", "nach dem Abpfiff nach Hause");
  gleich(kurz(P.wegDanach([eins], eins, um(16, 30), 150)), "-", "vier Stunden danach nicht mehr");
  gleich(kurz(P.wegDanach(tag, eins, um(13), 150)), "West", "erst das zweite Spiel");
  gleich(kurz(P.wegDanach(tag, eins, um(19), 150)), "heim", "beide vorbei");
  gleich(kurz(P.wegDanach([eins, sp(13, "Ost")], eins, um(12, 45), 150)), "-", "gleiche Halle, kein Weg");
})();

console.log("\nVersion 2.16: Tagesansicht");
(function () {
  function sp(tag, std, min, halle) { return { beginn: new Date(2027, 0, tag, std, min).toISOString(), halle: halle }; }
  var p = P.tagesPlan([sp(9, 17, 30, "Ost"), sp(9, 14, 15, "Ost"), sp(9, 15, 0, "West"), sp(9, 16, 0, "Ost"), sp(9, 15, 30, "")], 150);
  gleich(p.hallen.map(function (h) { return h.halle + ":" + h.spiele.length; }).join("|"), "Ost:3|West:1|Halle unbekannt:1", "je Halle, die fruehste zuerst");
  gleich(new Date(p.ab).getHours() + "-" + new Date(p.bis).getHours(), "14-20", "volle Stunden rundherum");
  gleich(new Date(p.hallen[0].spiele[0].bis).getHours(), 16, "das naechste Spiel in der Halle beendet das davor");
  gleich(p.gleich + "|" + new Date(p.gleichAb).getHours() + ":" + new Date(p.gleichAb).getMinutes(), "3|15:30", "drei laufen zugleich");
  var q = P.tagesPlan([sp(9, 10, 0, "Ost"), sp(9, 12, 0, "Ost")], 150);
  gleich(q.gleich + "|" + q.gleichAb, "1|null", "hintereinander in einer Halle ist nicht gleichzeitig");
  gleich(new Date(P.tagesPlan([sp(9, 21, 30, "Ost")], 150).bis).getDate(), 10, "bis Mitternacht");
  gleich(P.tagesPlan([], 150), null, "kein Spiel, kein Plan");
  var n = P.tagNachbarn([sp(3, 12, 0), sp(5, 9, 0), sp(9, 12, 0), sp(9, 22, 0), sp(12, 8, 0), sp(20, 8, 0)], new Date(2027, 0, 9, 13));
  gleich(n.davor.getDate() + "|" + n.danach.getDate() + "|" + n.danach.getHours(), "5|12|0", "leere Tage werden uebersprungen");
  n = P.tagNachbarn([sp(9, 12, 0)], new Date(2027, 0, 9));
  gleich(n.davor + "|" + n.danach, "null|null", "sonst nichts");
})();

console.log("\nVersion 2.19: Wettersymbol");
gleich([[0, 0, true], [1, 0, false], [3, 0, true], [45, 0, true], [61, 0, true], [61, 0.2, true], [73, 0, true], [81, 0, true], [86, 0, true], [96, 0, true]]
  .map(function (x) { return P.wetterZeichen(x[0], x[1], x[2]).slice(2); }).join(), "sun,mond,wolke,nebel,regen,schnee,schnee,regen,schnee,gewitter", "je Wetterlage ein Zeichen");

console.log("\nVersion 2.24: ruhigere Seiten");
(function () {
  function zu(a) { return P.aufgabenSichtbar(a).map(function (x) { return x ? 1 : 0; }).join(""); }
  gleich(zu([0, 0, 0, 0]), "1111", "bis vier Aufgaben stehen alle da");
  gleich(zu([0, 1, 1, 0, 1, 0]), "011010", "ab fuenf drei, die dringenden zuerst");
  gleich(zu([0, 0, 0, 0, 1]), "11001", "eine dringende hinten kommt mit nach vorn");
  gleich(P.mehrOft({ "#a": 2, "#b": 3, "#c": 9, "#weg": 20, "#neu-laden": 50 }, ["#a", "#b", "#c", "#neu-laden"]).join(), "#c,#b", "oft benutzt: ab drei Mal, nur was es noch gibt");
  var k = "2026-10-02T18:00:00+02:00|EC Alt - EV Neu", nr = P.spielNr(k).toLowerCase().replace(/[^a-z0-9]/g, "");
  var sp = [{ kennung: k, paarung: "EC Alt - EV Neu", besetzung: [] }, { kennung: "x|y", paarung: "HC Ost - SC West", besetzung: [] }];
  function f(q) { return P.archivFilter(sp, { q: q }).length; }
  gleich([f(nr), f(nr.slice(0, 5) + " " + nr.slice(5)), f(nr.slice(0, 4)), f("ost")].join(), "1,1,1,1", "Archiv: Suche nach der Spiel-ID und nach dem Namen");
  gleich(P.archivFilter(sp, { q: nr.slice(0, 3) }).indexOf(sp[0]) < 0 ? "nein" : "ja", "nein", "drei Zeichen sind noch keine Spiel-ID");
  pruefe(P.SPIEL_REIHE.nach.every(function (x) { return x !== "dokumente" && x !== "bewerten"; }), "nach dem Spiel stehen Dokumente und Bewertung in einer Karte");
})();

console.log("\nVersion 2.25: Aenderungen je Spiel buendeln");
(function () {
  function a(k, tag, f, art) { return { kennung: k, zeit: "2027-01-0" + tag + "T10:00:00Z", art: art || "geaendert", felder: f, slugs: ["x"] }; }
  function b(v, n, feld) { return { feld: feld || "Bully", vorher: v, nachher: n }; }
  var r = P.aendBuendeln([a("k1", 1, [b("13:00 Uhr", "17:00 Uhr", "Anstoß")]), a("k2", 2, [b("9:00 Uhr", "10:00 Uhr")]), a("k1", 3, [b("17:00 Uhr", "15:00 Uhr"), b("Halle Ost", "Halle West", "Halle")])]);
  gleich(r.length + "|" + r[0].kopf.felder.map(function (f) { return f.vorher + ">" + f.nachher; }).join() + "|" + r[0].frueher.length, "2|13:00 Uhr>15:00 Uhr,Halle Ost>Halle West|2", "zwei Aenderungen: erster und jetziger Stand, auch ueber Tage");
  gleich(r[0].kopf.zeit.slice(0, 10), "2027-01-03", "es zaehlt die neueste");
  gleich(r[1].frueher.length, 0, "eine Aenderung bleibt, wie sie ist");
  r = P.aendBuendeln([a("k1", 1, [b("13:00 Uhr", "17:00 Uhr")]), a("k1", 2, [b("17:00 Uhr", "13:00 Uhr")])]);
  gleich(r[0].kopf.felder[0].vorher + "|" + r[0].frueher.length, "17:00 Uhr|1", "hin und zurueck: die letzte Aenderung im Kopf");
  r = P.aendBuendeln([a("k1", 1, [b("13:00 Uhr", "17:00 Uhr")]), a("k1", 2, null, "entfallen")]);
  gleich(r[0].kopf.art + "|" + r[0].frueher.length, "entfallen|1", "abgesetzt wird nicht mit einer Verlegung verrechnet");
  gleich(P.aendBuendeln([a(null, 1, null, "entfallen"), a(null, 2, null, "entfallen")]).length, 2, "ohne Kennung nie zusammen");
})();

console.log("\nVersion 2.26: wer in der Liga vorn steht");
(function () {
  var z = [{ liga: "L", beginn: "2026-10-01T18:00:00Z", heim: "A", gast: "B", tore_heim: 1, tore_gast: 2 }, { liga: "M", beginn: "2026-10-01T18:00:00Z", heim: "X", gast: "Y", tore_heim: 3, tore_gast: 0 }];
  function v(team, platz, gruppe, pkt, saison) { return { liga: "L", team: team, platz: platz, gruppe: gruppe, pkt: pkt, saison: saison || "2026/27" }; }
  gleich(P.ligaVorn("L", z, [], "2026/27").join(), "B", "ohne Verbandstabelle gerechnet, nur diese Liga");
  gleich(P.ligaVorn("L", z, [v("C", 2, 0, 3), v("D", 1, 0, 6), v("E", 1, 0, 9, "2025/26")], "2026/27").join(), "D", "Tabelle des Verbands, nur diese Saison");
  gleich(P.ligaVorn("L", z, [v("C", 1, 1, 3), v("D", 1, 2, 6), v("F", 2, 2, 1)], "2026/27").join(), "C,D", "zwei Gruppen, zwei Erste");
  gleich(P.ligaVorn("L", z, [v("C", 1, 0, 0), v("D", 2, 0, 0)], "2026/27").length, 0, "vor dem ersten Punkt fuehrt niemand");
})();

// ------------------------------------------------------------- Ergebnis
//
// Ganz am Ende: bis Fassung 358 stand das vor den Faellen ab 344, und was
// dort fehlschlug, blieb ohne Folgen.
console.log("\n----------------------------------------------------------");
if (fehler.length) {
  console.log(fehler.length + " Pruefung" + (fehler.length === 1 ? "" : "en") + " fehlgeschlagen:");
  fehler.forEach(function (f) { console.log("  - " + f); });
  process.exit(1);
}
console.log("Alle Pruefungen bestanden.");
// app.js laesst Zeitgeber laufen (Standzeile, Wetter). Ohne das hier
// haengt Node, bis sie von selbst aufhoeren - und das tun sie nicht.
process.exit(0);
});
