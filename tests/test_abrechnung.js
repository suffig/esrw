/* Regressionstest fuer die Abrechnung.
 *
 *     node tests/test_abrechnung.js
 *
 * Kein Framework. Rueckgabewert ungleich 0, wenn etwas nicht stimmt -
 * genau wie tests/test_esrw.py.
 *
 * Geprueft wird das, was im Browser rechnet: docs/mitglieder.js wird mit
 * einer Browser-Attrappe in Node geladen und ueber window.Mitglieder.
 * pruefstand angesprochen. Die Gebuehrensaetze kommen aus der echten
 * docs/gebuehren.json - aendert der ESRW etwas und die Datei wird
 * angepasst, fallen die Erwartungen hier mit auf. Was der Adminbereich
 * rechnet, kommt seit Fassung 363 aus docs/admin.js dazu.
 *
 * Hier steht Geld. Jeder Fall, der einmal falsch gerechnet hat, gehoert
 * danach als Zeile hierher.
 */
"use strict";

var fs = require("fs");
var path = require("path");

var HIER = __dirname;
var WURZEL = path.dirname(HIER);

require(path.join(HIER, "attrappe_browser.js"));
require(path.join(WURZEL, "docs", "mitglieder.js"));
require(path.join(WURZEL, "docs", "admin.js"));

var P = window.Mitglieder.pruefstand;
var ADMIN = window.AdminTeil(P.adminKern()).pruefstand;
Object.keys(ADMIN).forEach(function (k) {
  if (P[k]) throw new Error("doppelt im Pruefstand: " + k);
  P[k] = ADMIN[k];
});
var GEBUEHREN = JSON.parse(fs.readFileSync(path.join(WURZEL, "docs", "gebuehren.json"), "utf-8"));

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
// Betraege nie auf Bit-Gleichheit pruefen - 0,38 * 42 ist in keiner
// Fliesskommazahl exakt.
function etwa(ist, soll, beschreibung) {
  pruefe(typeof ist === "number" && Math.abs(ist - soll) < 0.005, beschreibung,
         "ist " + JSON.stringify(ist) + ", soll " + soll);
}
function abschnitt(titel) { console.log("\n" + titel); }

// Ein Spiel, wie es aus alleSpiele() kommt. Die Zeit ohne Zeitzone, damit
// der Zeitzuschlag die gleiche Ortszeit sieht wie im Browser.
function spiel(o) {
  return Object.assign({ kennung: "k1", beginn: "2026-10-20T19:30:00",
                         liga: "U17", paarung: "ESC Dresden - Eisloewen U17",
                         halle: "Arena", rolle: "SR", system: 2 }, o || {});
}
function grundstellung(o) {
  P.setze(Object.assign({
    gebuehren: GEBUEHREN,
    profil: { name: "Mustermann, Filip", km_modell: "einfach", einstellungen: {} },
    einsaetze: {}, rechnungListe: [], rechnungWahl: {},
    ctx: { daten: { vorlauf_minuten: 60, spieldauer_minuten: 150 } }
  }, o || {}));
}


// ------------------------------------------------- Liga einordnen
abschnitt("Liga einordnen");
grundstellung();
(function () {
  function k(liga) { var e = P.ligaEinordnen(liga); return e ? e.klasse + "/" + e.stufe : null; }
  gleich(k("U17"), "U17/", "U17 ohne Stufe");
  gleich(k("U20 RL"), "U20/RL", "U20 Regionalliga");
  gleich(k("Regionalliga West"), "senioren/RL", "Regionalliga West");
  gleich(k("Landesliga NRW"), "senioren/LL", "Landesliga");
  gleich(k("Bezirksliga NRW"), "senioren/BL", "Bezirksliga");
  gleich(k("Frauen 2. Liga Nord"), "frauen/2LIGA", "Frauen 2. Liga");
  gleich(k("Frauen Landesliga"), "frauen/", "Frauen Landesliga");
  // Die DEB-Ligen stehen nicht in der ESRW-Ordnung. Sie muessen null
  // geben, damit die App den Betrag leer laesst statt zu raten.
  // DEB-Ligen nach der DEB-Ordnung (seit Fassung 290)
  gleich(k("U17 I"), "deb/u17", "U17 I ist DEB");
  gleich(k("U17 II"), "deb/u17", "U17 II ist DEB");
  gleich(k("DNL"), null, "DNL ohne Division - kein Satz");
  gleich(k("DNL III"), "deb/dnl3", "DNL III");
  gleich(k("U20 DNL Division 1"), "deb/dnl1", "U20 DNL Division 1");
  gleich(k("DNL Div. 2"), "deb/dnl2", "DNL Div. 2");
  gleich(k("U17 Meisterrunde"), "deb/u17_meisterrunde", "U17 Meisterrunde");
  gleich(k("U15 Endturnier"), "deb/u15_endturnier", "U15 Endturnier");
  gleich(k("Oberliga Nord"), "deb/oberliga", "Oberliga Nord");
  gleich(k("Oberliga Nord Playoffs"), "deb/oberliga_playoffs", "Oberliga Playoffs");
  gleich(k("DFEL"), "deb/dfel", "DFEL (1. Liga)");
  gleich(k("DFEL2 Nord"), "frauen/2LIGA", "DFEL2 bleibt beim ESRW");
  gleich(k("DEFL 2 FS"), "frauen/2LIGA", "DEFL 2 bleibt beim ESRW");
  gleich(k("U17 RL"), "U17/RL", "U17 RL bleibt beim ESRW");
  gleich(k("U17 FS"), "U17/", "U17 FS bleibt beim ESRW");
  gleich(k("U15 RLA"), "U15/RL", "U15 RLA bleibt beim ESRW");
  gleich(k("Auswahlspiel"), null, "Auswahlspiel - kein Satz");
  gleich(k(""), null, "ohne Liga - kein Satz");
  gleich(k("Kreisliga Nordwest"), null, "unbekannte Liga - kein Satz");
})();


// ------------------------------------------------- Grundgebuehr
abschnitt("Grundgebuehr nach der Ordnung");
grundstellung();
gleich(P.grundgebuehr(spiel({ liga: "U17" })), 85, "U17 SR");
gleich(P.grundgebuehr(spiel({ liga: "U15" })), 80, "U15 SR");
gleich(P.grundgebuehr(spiel({ liga: "Regionalliga West" })), 180, "RL West, 2-Mann, SR");
gleich(P.grundgebuehr(spiel({ liga: "Regionalliga West", rolle: "HSR", system: 3 })), 160, "RL West HSR");
gleich(P.grundgebuehr(spiel({ liga: "Regionalliga West", rolle: "LSR", system: 3 })), 110, "RL West LSR");
gleich(P.grundgebuehr(spiel({ liga: "Landesliga NRW" })), 120, "Landesliga SR");
gleich(P.grundgebuehr(spiel({ liga: "Bezirksliga NRW" })), 100, "Bezirksliga SR");
gleich(P.grundgebuehr(spiel({ liga: "Frauen 2. Liga Nord" })), 95, "Frauen 2. Liga");
gleich(P.grundgebuehr(spiel({ liga: "U20 RL", rolle: "LSR", system: 3 })), 80, "U20 RL LSR");
gleich(P.grundgebuehr(spiel({ liga: "U20 Landesliga" })), 90, "U20 ohne RL");
// Im 1-Mann-System gilt der eigene, niedrigere Satz.
gleich(P.grundgebuehr(spiel({ liga: "U11", system: 1 })), 80, "U11 allein");
gleich(P.grundgebuehr(spiel({ liga: "U11", system: 2 })), 85, "U11 im Gespann");
// HSR und LSR gibt es laut Ordnung nur bei den Herren (RL, LL, BL)
// und in der U20 RL - vom Betreiber bestaetigt. In allen anderen
// Klassen pfeifen Schiedsrichter. Steht dort trotzdem ein HSR, fehlt
// nicht der Satz, sondern die Einteilung passt nicht zur Klasse: dann
// lieber nichts vorschlagen als den SR-Betrag, der frueher
// stillschweigend eingetragen wurde.
gleich(P.grundgebuehr(spiel({ liga: "U15", rolle: "LSR", system: 3 })), null, "U15 kennt keinen LSR, also kein Betrag");
gleich(P.grundgebuehr(spiel({ liga: "U15", rolle: "HSR", system: 3 })), null, "U15 HSR ebenso");
gleich(P.grundgebuehr(spiel({ liga: "U15", rolle: "SR", system: 2 })), 80, "der SR bekommt seinen Satz weiter");
gleich(P.grundgebuehr(spiel({ liga: "Frauen 2. Liga Nord", rolle: "LSR", system: 3 })), null, "bei den Frauen gibt es nur Schiedsrichter");
// Wo die Ordnung sie nennt, gelten sie unveraendert - das sind genau
// die Herren und die U20 RL.
gleich(P.grundgebuehr(spiel({ liga: "RL West", rolle: "HSR", system: 3 })), 160, "RL West HSR");
gleich(P.grundgebuehr(spiel({ liga: "RL West", rolle: "LSR", system: 3 })), 110, "RL West LSR");
gleich(P.grundgebuehr(spiel({ liga: "Landesliga NRW", rolle: "HSR", system: 3 })), 160, "Landesliga HSR");
gleich(P.grundgebuehr(spiel({ liga: "Landesliga NRW", rolle: "LSR", system: 3 })), 110, "Landesliga LSR");
gleich(P.grundgebuehr(spiel({ liga: "Bezirksliga NRW", rolle: "HSR", system: 3 })), 100, "Bezirksliga HSR");
gleich(P.grundgebuehr(spiel({ liga: "U20 RL West", rolle: "HSR", system: 3 })), 100, "U20 RL HSR");
gleich(P.grundgebuehr(spiel({ liga: "U20 RL West", rolle: "LSR", system: 3 })), 80, "U20 RL LSR");
// Und ausserhalb der RL kennt auch die U20 keine Linienrichter.
gleich(P.grundgebuehr(spiel({ liga: "U20 Landesliga", rolle: "LSR", system: 3 })), null, "U20 Landesliga ohne LSR");
gleich(P.grundgebuehr(spiel({ liga: "U20 Landesliga", rolle: "SR", system: 2 })), 90, "U20 Landesliga SR");
gleich(P.grundgebuehr(spiel({ liga: "U17 I" })), 125, "U17 I im 2er-System 125 (DEB)");
P.setze({ gebuehren: null });
gleich(P.grundgebuehr(spiel()), null, "ohne Ordnung kein Betrag");


// ------------------------------------------------- Eigene Regeln
abschnitt("Eigene Regeln schlagen die Ordnung");
grundstellung({ profil: { km_modell: "einfach", einstellungen: {
  regeln_liga: { "DA FS|SR": 70, "DNL|": 120 }, regeln_halle: { "Arena": 12 } } } });
gleich(P.sollBetrag(spiel({ liga: "DA FS" })), 70, "Regel fuellt, was die Ordnung nicht kennt");
gleich(P.sollBetrag(spiel({ liga: "DNL", rolle: "HSR" })), 120, "Regel ohne Rolle gilt fuer alle Rollen");
gleich(P.sollBetrag(spiel({ liga: "U17" })), 85, "ohne Regel zaehlt die Ordnung");
gleich(P.regelBetrag(spiel({ liga: "U15" })), null, "keine Regel fuer U15");
// Der Kilometer-Vorschlag nimmt die eigene Regel vor jeder Berechnung.
(function () {
  var v = P.kmVorschlag(spiel({ halle: "Arena" }));
  gleich(v && v.km, 12, "Hallenregel gibt die Kilometer");
  gleich(v && v.art, "regel", "und sagt, woher sie kommen");
  gleich(P.kmVorschlag(spiel({ halle: "Unbekannt" })), null, "ohne Regel und ohne Lage kein Vorschlag");
})();


// ------------------------------------------------- Zeitzuschlag
abschnitt("Zeitzuschlag (20 % frueh und spaet)");
grundstellung();
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T09:00:00" })), true, "09:00 ist frueh");
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T09:14:00" })), true, "09:14 noch frueh (einschliesslich)");
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T09:15:00" })), false, "09:15 nicht mehr");
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T21:45:00" })), false, "21:45 noch nicht spaet");
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T21:46:00" })), true, "21:46 ist spaet (einschliesslich)");
gleich(P.zeitzuschlag(spiel({ beginn: "2026-10-20T19:30:00" })), false, "19:30 ohne Zuschlag");


// ------------------------------------------------- Betrag je Spiel
abschnitt("Betrag je Spiel");
grundstellung();
(function () {
  var sp = spiel();
  etwa(P.betragFuer(sp, { verguetung: 85 }).betrag, 85, "ohne Zuschlag der Grundbetrag");
  etwa(P.betragFuer(spiel({ beginn: "2026-10-20T08:00:00" }), { verguetung: 85 }).betrag, 102,
       "frueher Anstoss: 85 + 20 %");
  // Uebergreifend: im 2-Mann-System mehr als im 3-Mann-System.
  etwa(P.betragFuer(spiel({ system: 2 }), { verguetung: 180, uebergreifend: true }).betrag, 255,
       "uebergreifend im 2-Mann-System +75");
  etwa(P.betragFuer(spiel({ system: 3 }), { verguetung: 180, uebergreifend: true }).betrag, 230,
       "uebergreifend im 3-Mann-System +50");
  etwa(P.betragFuer(sp, { verguetung: 85, ausgefallen: true }).betrag, 42.5,
       "Ausfall vor Ort halbiert");
  // Die Reihenfolge ist eine Annahme der App (die Ordnung sagt sie nicht)
  // und steht als Kommentar in betragFuer. Hier ist sie festgehalten:
  // Zeitzuschlag auf den Grundbetrag, dann uebergreifend, zum Schluss die
  // Halbierung auf die ganze Summe.
  etwa(P.betragFuer(spiel({ beginn: "2026-10-20T08:00:00", system: 2 }),
                    { verguetung: 100, uebergreifend: true, ausgefallen: true }).betrag, 97.5,
       "alle drei zusammen: (100 + 20 + 75) / 2");
  gleich(P.betragFuer(sp, { km: 30 }).betrag, null, "ohne Verguetung kein Betrag");
  gleich(P.betragFuer(sp, null).betrag, null, "ohne Eintrag kein Betrag");
  // Nur wo es den Zuschlag ueberhaupt gibt, darf die App ihn anbieten.
  gleich(P.uebergreifendMoeglich(spiel({ liga: "Regionalliga West" })), true, "RL: uebergreifend moeglich");
  gleich(P.uebergreifendMoeglich(spiel({ liga: "Frauen 2. Liga Nord" })), true, "Frauen 2. Liga: moeglich");
  gleich(P.uebergreifendMoeglich(spiel({ liga: "U17" })), false, "U17: nicht moeglich");
})();


// ------------------------------------------------- Fahrtkosten
abschnitt("Fahrtkosten");
grundstellung();
// Entfernungspauschale: einfache Strecke, nur volle Kilometer.
etwa(P.fahrtkosten({ km: 42.7 }), 15.96, "42,7 km einfach = 42 volle x 0,38");
etwa(P.fahrtkosten({ km: 0.9 }), 0, "unter einem Kilometer nichts");
P.setze({ profil: { km_modell: "hinrueck", einstellungen: {} } });
etwa(P.fahrtkosten({ km: 42 }), 25.2, "42 km hin und zurueck x 0,30");
etwa(P.fahrtkosten({ km: 42.5 }), 25.5, "hier zaehlen die angefangenen Kilometer mit");
P.setze({ profil: { km_modell: "einfach", satz_einfach: 0.5, einstellungen: {} } });
etwa(P.fahrtkosten({ km: 10 }), 5, "eigener Satz gilt");
gleich(P.fahrtkosten({ km: null }), 0, "ohne Kilometer keine Kosten");
gleich(P.fahrtkosten(null), 0, "ohne Eintrag keine Kosten");
P.setze({ profil: null });
gleich(P.fahrtkosten({ km: 42 }), 0, "ohne Profil keine Kosten");


// ------------------------------------------------- Summen
abschnitt("Summen ueber die Saison");
grundstellung();
(function () {
  var a = spiel({ kennung: "a", beginn: "2026-10-20T19:30:00" });
  var b = spiel({ kennung: "b", beginn: "2026-10-21T19:30:00" });
  var c = spiel({ kennung: "c", beginn: "2026-10-22T19:30:00" });
  P.setze({ einsaetze: {
    a: { km: 42.7, verguetung: 85, auslagen: 5, verpflegung: 14 },
    b: { km: 10 },                       // nur Kilometer, kein Betrag
    c: null                              // gar kein Eintrag
  } });
  var s = P.summen([a, b, c]);
  gleich(s.spiele, 2, "zwei Spiele mit Eintrag");
  // Die Trennung war noetig: die Zeile hiess "Spiele mit Betrag" und
  // zeigte die erste Zahl. Wer nur Kilometer eingetragen hat, zaehlt
  // beim Saldo mit, aber nicht als abgerechnetes Spiel.
  gleich(s.mitBetrag, 1, "nur eines mit Betrag");
  etwa(s.km, 52.7, "Kilometer summiert");
  etwa(s.verg, 85, "Verguetung summiert");
  etwa(s.ausl, 5, "Auslagen summiert");
  etwa(s.verpf, 14, "Verpflegung summiert");
  etwa(s.fahrt, 19.76, "Fahrtkosten: 42 x 0,38 + 10 x 0,38");
  // Version 1.82: km mal Satz muss den Betrag daneben ergeben
  gleich(s.kmAbr, 52, "abgerechnete Kilometer: volle je Fahrt");
  P.setze({ profil: { km_modell: "hinrueck", einstellungen: {} } });
  var hr = P.summen([a, b, c]);
  etwa(hr.kmAbr * 0.30, hr.fahrt, "hin und zurueck: km mal Satz = Betrag");
  P.setze({ profil: { name: "Mustermann, Filip", km_modell: "einfach", einstellungen: {} } });
  var nur = P.summen([a, b, c], function (sp) { return sp.kennung === "a"; });
  gleich(nur.spiele, 1, "Filter wirkt");
  var leer = P.summen([]);
  gleich(leer.spiele + leer.km + leer.verg, 0, "leere Liste gibt Nullen");
})();


// ------------------------------------------------- Rechnungssumme
abschnitt("Rechnungssumme und Umsatzsteuer");
(function () {
  var b = P.rechnungSummeAus(100, 20, false);
  etwa(b.ust, 22.8, "19 % auf Pauschale und Zuschlag");
  etwa(b.gesamt, 142.8, "Gesamt mit Steuer");
  var k = P.rechnungSummeAus(100, 20, true);
  etwa(k.ust, 0, "Kleinunternehmer ohne Steuer");
  etwa(k.gesamt, 120, "Gesamt ohne Steuer");
  var leer = P.rechnungSummeAus("", null, false);
  etwa(leer.gesamt, 0, "leere Felder geben null");
  // Aus dem Formular kommen Zeichenketten, keine Zahlen.
  etwa(P.rechnungSummeAus("85", "0", true).gesamt, 85, "Text wird gerechnet, nicht aneinandergehaengt");
})();


// ------------------------------------------------- Dateiname
abschnitt("Dateiname der Rechnung");
gleich(P.rechnungDateiname("2026-003", "Düsseldorfer EG"),
       "Abrechnung_2026-003_DuesseldorferEG.pdf", "Umlaute werden umgeschrieben");
gleich(P.rechnungDateiname("2026-004", "Großer SV"),
       "Abrechnung_2026-004_GrosserSV.pdf", "scharfes s wird ss");
gleich(P.rechnungDateiname("2026-005", "Érsekújvár SC"),
       "Abrechnung_2026-005_ErsekujvarSC.pdf", "Akzente fallen weg");
gleich(P.rechnungDateiname("2026/006", ""),
       "Abrechnung_2026_006_Verein.pdf", "ohne Verein ein Ersatzname");


// ------------------------------------------------- Rechnungsnummern
abschnitt("Rechnungsnummer vorschlagen");
// Ohne Spiel gilt das laufende Jahr: fest eingetragen war der Test am 1. Januar rot
var JAHR = new Date().getFullYear();
grundstellung({ profil: { einstellungen: {}, rechnung: {} },
                rechnungListe: [{ nummer: JAHR + "-005" }, { nummer: JAHR + "-002" }] });
gleich(P.nummerVorschlag({}), JAHR + "-006", "ohne eigenen Zaehler die naechste nach der hoechsten");
// 1.60: aus dem Papierkorb zurueck - eine vergebene Nummer gibt es nie zweimal
var rl = [{ nummer: "2026-001" }, { nummer: "2026-002" }, { nummer: "2025-009" }];
gleich([P.rueckNummer("2026-003", rl), P.rueckNummer("2026-001", rl), P.rueckNummer("2025-009", rl), P.rueckNummer("frei", rl), P.rueckNummer("2026-001", [])].join("|"),
  "2026-003|2026-003|2025-010|frei|2026-001", "Papierkorb: alte Nummer, wenn sie frei ist, sonst die naechste");
// Der gespeicherte Zaehler ist eine Ansage: wer von 005 auf 002 zurueck
// will, soll 002 bekommen. Vorher gewann immer die hoechste vergebene.
grundstellung({ profil: { einstellungen: {}, rechnung: { nummer: 2 } },
                rechnungListe: [{ nummer: JAHR + "-005" }] });
gleich(P.nummerVorschlag({}), JAHR + "-002", "gesetzter Zaehler gewinnt, auch wenn er kleiner ist");
grundstellung({ profil: { einstellungen: {}, rechnung: { praefix: "RG-2000-" } },
                rechnungListe: [] });
gleich(P.nummerVorschlag({}), "RG-" + JAHR + "-001", "das Jahr im eigenen Praefix wird nachgezogen");
// Der erste Januar: alter Zaehler ohne nummer_fuer, letzte Rechnung vom Vorjahr
grundstellung({ profil: { einstellungen: {}, rechnung: { nummer: 6 } }, rechnungListe: [{ nummer: (JAHR - 1) + "-005" }] });
gleich(P.nummerVorschlag({}), JAHR + "-001", "neues Jahr beginnt bei eins");
grundstellung({ profil: { einstellungen: {}, rechnung: {} }, rechnungListe: [],
                rechnungWahl: { k9: { beginn: "2024-03-01T19:30:00" } } });
gleich(P.nummerVorschlag({ kennungen: ["k9"] }), "2024-001", "das Jahr kommt vom Spiel, nicht von heute");

// 1.94: nach dem Loeschen zaehlt es von der letzten verbliebenen weiter,
// auch wenn der Zaehler vorher schon davongelaufen war.
(function () {
  var liste, kommend = [];
  function nr(zahl, nummern, rest) {
    liste = nummern.map(function (n, i) { return { id: "r" + i, nummer: n, kennungen: ["2026-01-0" + (i + 1) + "T10:00:00|A - B"] }; });
    grundstellung({ profil: { einstellungen: {}, rechnung: Object.assign(zahl ? { nummer: zahl } : {}, rest || {}) },
                    rechnungListe: liste,
                    ctx: { daten: {}, personMit: function () { return { spiele: kommend }; }, kennungVon: function (x) { return x.beginn + "|" + x.paarung; } } });
  }
  function weg(i) { return P.loeschPlan(liste[i]); }
  nr(13, ["2026-010", "2026-011", "2026-012"]);
  gleich([weg(2).frei, weg(2).zaehler].join("|"), "2026-012|12", "letzte geloescht: Zaehler eins zurueck");
  nr(17, ["2026-010", "2026-011", "2026-012"]);
  gleich([weg(2).frei, weg(2).zaehler].join("|"), "2026-012|12", "auch wenn der Zaehler zu weit stand");
  nr(17, ["2026-008", "2026-012"]);
  gleich([weg(1).frei, weg(1).zaehler].join("|"), "2026-009|9", "hinter die letzte verbliebene, nicht auf die geloeschte");
  nr(17, ["2026-010", "2026-011", "2026-012"]);
  gleich([weg(0).luecke, weg(0).frei, weg(0).zaehler].join("|"), "true|2026-013|13", "Luecke: gezaehlt wird hinter der letzten");
  nr(13, ["2026-012"]);
  gleich(weg(0).frei, "2026-012", "die einzige: ihre Nummer wird wieder frei");
  kommend = [{ beginn: "2099-03-01T19:00:00", paarung: "A - B", besetzung: [] }, { beginn: "2099-03-02T19:00:00", paarung: "A - B", besetzung: [] }];
  nr(17, ["2026-010", "2026-011", "2026-012"]);
  liste.forEach(function (r, i) { r.kennungen = ["2099-03-0" + Math.max(1, i) + "T19:00:00|A - B"]; });
  gleich([weg(0).ruecken.length, weg(0).frei, weg(0).zaehler].join("|"), "2|2026-012|12", "spaetere ruecken auf, der Zaehler steht dahinter");
  kommend = [];
  nr(5, ["2026-010", "2026-011"]);
  gleich([weg(1).frei, weg(1).zaehler].join("|"), "2026-005|", "ein selbst kleiner gesetzter Zaehler bleibt");
  nr(13, ["2026-012", "2027-003"], { nummer_fuer: "2026-" });
  gleich([weg(1).frei, weg(1).zaehler].join("|"), "2027-003|", "anderes Jahr: der Zaehler bleibt");
  nr(13, ["2026-011", "2026-012", "2026-012"]);
  gleich([weg(1).frei, weg(1).ruecken.length].join("|"), "2026-013|0", "doppelte Nummer: es wird nichts frei");

  nr(13, ["2026-012"]);
  gleich(P.zaehlerNach({ nummer: 13 }, "2026-013").nummer, 14, "geschrieben: eins weiter");
  gleich(P.zaehlerNach({ nummer: 13 }, "2026-007").nummer, 13, "Luecke von Hand gefuellt: Zaehler bleibt");
  gleich(P.zaehlerNach({ nummer: 13 }, "2026-020").nummer, 21, "von Hand groesser: zaehlt von dort");
  gleich(P.zaehlerNach({ nummer: 13 }, "Sonder").nummer, 13, "ohne Zahl bleibt er stehen");
  gleich(JSON.stringify(P.zaehlerNach({ nummer: 13 }, "2027-001")), '{"nummer":2,"nummer_fuer":"2027-"}', "neues Jahr, neue Reihe");
  gleich(P.zaehlerNach({ nummer: 2, nummer_fuer: "2027-" }, "2026-013").nummer, 2, "Nachzuegler aus dem alten Jahr");
  gleich(P.zaehlerLuecke("2026-"), null, "keine Luecke");
  nr(17, ["2026-012"]);
  gleich(P.zaehlerLuecke("2026-").naechste, "2026-013", "Zaehler zu weit: die App bietet die naechste an");
  nr(13, ["2026-012"]);
  var neu = [{ gewaehlt: true, tag: new Date("2027-01-04T12:00:00") }];
  P.laufNummern(neu);
  gleich(neu[0].nummer, "2027-001", "Januar beginnt bei eins, nicht bei dreizehn");
  nr(2026, ["2026005"], { praefix: "2026" });
  gleich(weg(0).frei, "2026005", "Praefix ohne Strich");
})();

gleich([P.mitfahrtStand([], null, 0), P.mitfahrtStand([], null, 2), P.mitfahrtStand([{ art: "biete" }, { art: "suche" }], null, 0), P.mitfahrtStand([], { art: "suche" }, 0)].join("|"),
  "noch niemand|2 auf dem Weg|1 bietet an, 1 sucht|du suchst", "Absprachen: Stand der Mitfahrt");


abschnitt("Nummern im Rechnungslauf");
(function () {
  grundstellung({ profil: { einstellungen: {}, rechnung: {} },
                  rechnungListe: [{ nummer: "2026-002" }] });
  var buendel = [
    { gewaehlt: true, tag: new Date("2026-10-20T12:00:00") },
    { gewaehlt: true, tag: new Date("2026-10-21T12:00:00") },
    { gewaehlt: false, tag: new Date("2026-10-22T12:00:00") },
    { gewaehlt: true, tag: new Date("2026-10-23T12:00:00") }
  ];
  P.laufNummern(buendel);
  // 2026-002 ist vergeben und wird uebersprungen - zwei gleiche Nummern
  // auf zwei Rechnungen waere der Fehler, der dem Finanzamt auffaellt.
  gleich(buendel[0].nummer, "2026-003", "erstes Buendel nach der hoechsten");
  gleich(buendel[1].nummer, "2026-004", "zweites zaehlt weiter");
  gleich(buendel[2].nummer, null, "nicht gewaehlt bekommt keine Nummer");
  gleich(buendel[3].nummer, "2026-005", "die Luecke zaehlt nicht mit");

  grundstellung({ profil: { einstellungen: {}, rechnung: {} },
                  rechnungListe: [{ nummer: "2026-003" }, { nummer: "2026-004" }] });
  var zwei = [{ gewaehlt: true, tag: new Date("2026-10-20T12:00:00") },
              { gewaehlt: true, tag: new Date("2026-10-21T12:00:00") }];
  P.laufNummern(zwei);
  gleich(zwei[0].nummer, "2026-005", "schon vergebene Nummern werden ausgelassen");
  gleich(zwei[1].nummer, "2026-006", "und zwar alle");

  // Jahreswechsel innerhalb eines Laufs: jedes Jahr zaehlt fuer sich.
  grundstellung({ profil: { einstellungen: {}, rechnung: {} }, rechnungListe: [] });
  var ueberJahr = [{ gewaehlt: true, tag: new Date("2026-12-28T12:00:00") },
                   { gewaehlt: true, tag: new Date("2027-01-04T12:00:00") }];
  P.laufNummern(ueberJahr);
  gleich(ueberJahr[0].nummer, "2026-001", "altes Jahr");
  gleich(ueberJahr[1].nummer, "2027-001", "neues Jahr faengt wieder bei eins an");
})();


// ------------------------------------------------- Verein aus der Paarung
abschnitt("Heimverein aus der Paarung");
gleich(P.heimVereinVon({ paarung: "ESC Dresden - Eisloewen U17" }), "ESC Dresden", "mit Bindestrich");
gleich(P.heimVereinVon({ paarung: "ESC Dresden – Eisloewen" }), "ESC Dresden", "mit Gedankenstrich");
// Vereinsnamen tragen selbst Bindestriche - getrennt wird nur am Strich
// mit Leerzeichen drumherum, sonst wird aus "Bergisch-Gladbach" ein
// eigener Verein und der Rechnungslauf buendelt falsch.
gleich(P.heimVereinVon({ paarung: "Bergisch-Gladbach - Neuss" }), "Bergisch-Gladbach",
       "Bindestrich im Namen trennt nicht");
gleich(P.heimVereinVon({ paarung: "Turnier" }), "Turnier", "ohne Gegner der ganze Text");
gleich(P.heimVereinVon({}), "", "ohne Paarung leer");


// ------------------------------------------------- PDF-Schreiber
//
// docs/rechnung.js haengt einen zweiten Inhaltsstrom an die Vorlage des
// EHV NRW. Geht daran etwas kaputt, entsteht die Datei trotzdem - sie
// laesst sich nur nicht mehr oeffnen, oder die Umlaute sind zerstoert.
// Beides faellt ohne Pruefung erst dem Verein auf. test_esrw.py prueft
// die Vorlage, hier geht es um das, was daraus gemacht wird.
abschnitt("Rechnung als PDF");
require(path.join(WURZEL, "docs", "rechnung.js"));

var pdfFertig = window.Rechnung.felder().then(function (felder) {
  pruefe(Object.keys(felder).length > 15, "die Vorlage bringt ihre Felder mit",
         Object.keys(felder).length + " Felder");
  return window.Rechnung.bauen({
    "1": "Müller, Jörg", "2": "Straße 3", "3": "40210 Düsseldorf",
    "4": "04.10.2026", "Dropdown3": "LL FS",
    "Rechnungsempfänger Verein": "Soester EG", "PLZ und Ort": "59494 Soest"
  });
}).then(function (blob) {
  return blob.arrayBuffer();
}).then(function (buf) {
  var roh = Buffer.from(buf);
  var text = roh.toString("latin1");
  gleich(text.slice(0, 5), "%PDF-", "die Datei faengt als PDF an");
  pruefe(text.lastIndexOf("%%EOF") > roh.length - 40, "und hoert als PDF auf",
         "letztes %%EOF bei " + text.lastIndexOf("%%EOF") + " von " + roh.length);
  pruefe(roh.length > 50000, "die Vorlage steckt drin, nicht nur der Anhang",
         roh.length + " Bytes");
  // Der eingetragene Text steht unkomprimiert im angehaengten Strom.
  pruefe(text.indexOf("Soester EG") >= 0, "der Verein steht im PDF");
  pruefe(text.indexOf("59494 Soest") >= 0, "die Anschrift steht im PDF");
  // WinAnsi, nicht UTF-8: sonst steht im Formular Kauderwelsch.
  pruefe(text.indexOf("M\u00fcller, J\u00f6rg") >= 0,
         "Umlaute stehen als WinAnsi im PDF");
  pruefe(text.indexOf("Stra\u00dfe 3") >= 0, "auch das scharfe s");
}).catch(function (e) {
  pruefe(false, "das PDF laesst sich bauen", e && e.message);
});


// Erst wenn das PDF fertig ist, steht das Ergebnis fest.
pdfFertig.then(function () {
  // ------------------------------------------------- Aus Eigenem lernen

console.log("\nGelernte Betraege und Kilometer");

// Die Ordnung kennt DNL und Auswahlspiele nicht - dort blieb das Feld
// leer, und man trug jedes Mal dasselbe von Hand ein.
P.setze({ gebuehren: GEBUEHREN, profil: { einstellungen: {} } });

var dnlAlt = spiel({ kennung: "g1", liga: "DA FS", rolle: "SR",
                     halle: "Halle Ost", beginn: "2026-09-10T18:00:00" });
var dnlNeu = spiel({ kennung: "g2", liga: "DA FS", rolle: "SR",
                     halle: "Halle Ost", beginn: "2026-11-01T18:00:00" });

pruefe(P.grundgebuehr(dnlNeu) == null, "die Ordnung kennt Auswahlspiele nicht");

// Nichts gelernt: nichts vorzuschlagen.
P.setze({ einsaetze: {} });
P.gelerntBauen([dnlAlt, dnlNeu]);
pruefe(P.sollBetrag(dnlNeu) == null, "ohne Vorbild bleibt es leer");

// Ohne Rechnung abgehakt (Fassung 319): bis dahin hielt ein Spiel ohne
// Betrag "Pruefen" fuer immer fest, auch wenn es laengst erledigt war.
P.setze({ einsaetze: { g1: { bezahlt: "2026-09-11T10:00:00Z" } } });
pruefe(P.hatLuecke(dnlAlt), "ohne Betrag fehlt weiter etwas");
pruefe(!P.zuPruefen(dnlAlt), "abgehakt ohne Rechnung: nicht mehr in Prüfen");
P.setze({ einsaetze: {} });
pruefe(P.zuPruefen(dnlAlt), "nicht abgehakt: bleibt in Prüfen");
// Fassung 357: abgesagt, aber auf einer Rechnung - stand unter "Prüfen:
// Betrag fehlt" und unter "Geld" zugleich.
P.setze({ ctx: { istAbgesagt: function (k) { return k === dnlAlt.kennung; } } });
pruefe(!P.zuPruefen(dnlAlt) && !P.hatLuecke(dnlAlt), "abgesagt: nichts mehr zu prüfen");
var ausVorOrt = {}; ausVorOrt[dnlAlt.kennung] = { ausgefallen: true };
P.setze({ einsaetze: ausVorOrt });
pruefe(P.zuPruefen(dnlAlt), "vor Ort ausgefallen: halbe Gebühr, also prüfen");
P.setze({ ctx: null, einsaetze: {} });

// Ein von Hand eingetragener Betrag (kein Herkunftsvermerk) zaehlt.
P.setze({ einsaetze: { g1: { verguetung: 95, km: 42 } } });
P.gelerntBauen([dnlAlt, dnlNeu]);
gleich(P.gelerntBetrag(dnlNeu), 95, "der eigene Betrag gilt beim naechsten Mal");
gleich(P.sollBetrag(dnlNeu), 95, "und sollBetrag gibt ihn weiter");
gleich(P.gelerntKm(dnlNeu), 42, "die Kilometer derselben Halle auch");

// Was die App selbst gerechnet hat, traegt einen Vermerk - daraus
// darf sie nicht lernen, sonst zementiert sie ihren eigenen Fehler.
P.setze({ einsaetze: { g1: { verguetung: 95, km: 42, herkunft: { verguetung: "ordnung", km: "luftlinie" } } } });
P.gelerntBauen([dnlAlt, dnlNeu]);
pruefe(P.gelerntBetrag(dnlNeu) == null, "aus Gerechnetem wird nicht gelernt");
pruefe(P.gelerntKm(dnlNeu) == null, "auch nicht bei den Kilometern");

// Gemischt: der bestaetigte Teil zaehlt, der gerechnete nicht.
P.setze({ einsaetze: { g1: { verguetung: 95, km: 42, herkunft: { km: "luftlinie" } } } });
P.gelerntBauen([dnlAlt, dnlNeu]);
gleich(P.gelerntBetrag(dnlNeu), 95, "der bestaetigte Betrag zaehlt");
pruefe(P.gelerntKm(dnlNeu) == null, "die gerechneten Kilometer nicht");

// Ein amtlicher Satz geht immer vor - sonst ueberschriebe eine alte
// Gewohnheit die Gebuehrenordnung.
var ll = spiel({ kennung: "g3", liga: "Landesliga Herren", rolle: "SR", system: 2,
                 halle: "Halle Ost", beginn: "2026-10-01T18:00:00" });
var llAlt = spiel({ kennung: "g4", liga: "Landesliga Herren", rolle: "SR", system: 2,
                    halle: "Halle Ost", beginn: "2026-08-01T18:00:00" });
P.setze({ einsaetze: { g4: { verguetung: 5 } } });
P.gelerntBauen([llAlt, ll]);
gleich(P.sollBetrag(ll), P.grundgebuehr(ll), "die Ordnung schlaegt die Gewohnheit");
pruefe(P.sollBetrag(ll) !== 5, "der alte Eigenwert gewinnt nicht");

// Mehrere Werte: der haeufigste gewinnt.
gleich(P.haeufigster([80, 95, 95]), 95, "der haeufigste Wert gewinnt");
gleich(P.haeufigster([95, 95, 80, 80]), 95, "bei Gleichstand der zuerst gesehene");
pruefe(P.haeufigster([]) == null, "aus nichts wird nichts");
pruefe(P.haeufigster(null) == null, "und aus null auch nicht");

// Drei richtige schlagen einen Tippfehler, auch wenn er juenger ist.
var vier = ["h1", "h2", "h3", "h4"].map(function (k, i) {
  return spiel({ kennung: k, liga: "Auswahlspiel Bezirk", rolle: "SR", halle: "Halle Ost",
                 beginn: "2026-0" + (6 + i) + "-01T18:00:00" });
});
P.setze({ einsaetze: { h1: { verguetung: 70 }, h2: { verguetung: 70 },
                       h3: { verguetung: 70 }, h4: { verguetung: 700 } } });
P.gelerntBauen(vier);
gleich(P.gelerntBetrag(vier[0]), 70, "ein Tippfehler gewinnt nicht gegen drei Eintraege");

// Eine andere Rolle erbt nicht einfach mit.
var zweiter = spiel({ kennung: "g5", liga: "DA FS", rolle: "2. SR",
                      halle: "Halle Ost", beginn: "2026-11-02T18:00:00" });
P.setze({ einsaetze: { g1: { verguetung: 95 } } });
P.gelerntBauen([dnlAlt, zweiter]);
pruefe(P.gelerntBetrag(zweiter) == null, "eine andere Rolle erbt nicht einfach");

// Die Kilometer haengen an der Halle, nicht an der Liga.
var andereHalle = spiel({ kennung: "g6", liga: "DA FS", rolle: "SR",
                          halle: "Sporthalle Nord", beginn: "2026-11-03T18:00:00" });
P.setze({ einsaetze: { g1: { verguetung: 95, km: 42 } } });
P.gelerntBauen([dnlAlt, andereHalle]);
pruefe(P.gelerntKm(andereHalle) == null, "eine andere Halle bekommt keine fremden Kilometer");

// Und kmVorschlag reicht das Gelernte weiter - vor der Luftlinie.
P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null } });
P.setze({ einsaetze: { g1: { km: 42 } } });
P.gelerntBauen([dnlAlt, dnlNeu]);
var v = P.kmVorschlag(dnlNeu);
pruefe(!!v && v.km === 42, "kmVorschlag nimmt das Gelernte", v ? JSON.stringify(v) : "nichts");
gleich(v && v.art, "gelernt", "und sagt, woher es kommt");

P.setze({ einsaetze: {}, gebuehren: GEBUEHREN });
P.gelerntBauen([]);


// ---------------------------------------------------------------
// Die Stufen der Ablaufleiste: Angaben fehlen, Abrechnen, Unterwegs,
// Erledigt. Jedes vergangene Spiel gehoert in genau eine.
//
// Der Anlass: der Geldweg-Posten "unterwegs" fuehrte auf die Stufe
// "Geld fehlt", und die zeigte alles Unbezahlte - zehn Spiele statt
// der vier, die wirklich auf einer Rechnung stehen.
(function () {
  function sp(id, tage) {
    var d = new Date(); d.setDate(d.getDate() + tage);
    return { kennung: id, beginn: d.toISOString(), liga: "RL West", rolle: "SR",
             system: 2, halle: "Halle A", paarung: "A - B" };
  }
  var luecke   = sp("x1", -10);   // nichts eingetragen
  var offen    = sp("x2", -9);    // vollstaendig, keine Rechnung
  var unterweg = sp("x3", -8);    // vollstaendig, Rechnung da
  var fertig   = sp("x4", -7);    // bezahlt
  var kommt    = sp("x5", +7);    // noch nicht gespielt
  var alle = [luecke, offen, unterweg, fertig, kommt];

  // Ohne Heimatadresse zaehlen fehlende Kilometer nicht als Luecke -
  // sonst waere jedes Spiel unvollstaendig.
  P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null },
            einsaetze: {
              x2: { verguetung: 180 },
              x3: { verguetung: 180 },
              x4: { verguetung: 180, bezahlt: new Date().toISOString() }
            },
            aufRechnung: { x3: 1 } });

  gleich(P.hatLuecke(luecke), true, "ohne Eintrag fehlen Angaben");
  gleich(P.hatLuecke(offen), false, "mit Vergütung ist nichts offen");
  gleich(P.hatLuecke(kommt), false, "ein kommendes Spiel hat keine Lücke");

  gleich(P.zumAbrechnen(offen), true, "vollständig und ohne Rechnung: abrechnen");
  gleich(P.zumAbrechnen(unterweg), false, "mit Rechnung nicht mehr abrechnen");
  gleich(P.zumAbrechnen(luecke), false, "mit Lücke noch nicht abrechnen");
  gleich(P.zumAbrechnen(fertig), false, "bezahlt wird nicht mehr abgerechnet");
  gleich(P.zumAbrechnen(kommt), false, "ein kommendes Spiel wird nicht abgerechnet");

  gleich(P.istUnterwegs(unterweg), true, "Rechnung geschrieben, Geld fehlt: unterwegs");
  gleich(P.istUnterwegs(offen), false, "ohne Rechnung ist nichts unterwegs");
  gleich(P.istUnterwegs(fertig), false, "bezahlt ist nicht mehr unterwegs");
  gleich(P.istUnterwegs(kommt), false, "ein kommendes Spiel ist nicht unterwegs");

  gleich(P.istErledigt(fertig), true, "abgehakt ist erledigt");
  gleich(P.istErledigt(offen), false, "ohne Zahlung nicht erledigt");

  // Und zusammen: keine Ueberschneidung, keiner faellt durch.
  var stufen = { fehlt: P.hatLuecke, abrechnen: P.zumAbrechnen,
                 unterwegs: P.istUnterwegs, erledigt: P.istErledigt };
  var mehrfach = [], keine = [];
  alle.forEach(function (x) {
    if (new Date(x.beginn) > new Date()) return;
    var treffer = Object.keys(stufen).filter(function (k) { return stufen[k](x); });
    if (treffer.length > 1) mehrfach.push(x.kennung + ": " + treffer.join("+"));
    if (!treffer.length) keine.push(x.kennung);
  });
  pruefe(!mehrfach.length, "keine Überschneidung der Stufen", mehrfach.join(", "));
  pruefe(!keine.length, "kein vergangenes Spiel ohne Stufe", keine.join(", "));

  // Ohne Rechnungsliste gilt alles Vollstaendige als abzurechnen - die
  // App zeigt die Stufe dann gar nicht erst an, aber die Rechnung
  // darf nicht behaupten, etwas sei unterwegs.
  P.setze({ aufRechnung: null });
  gleich(P.istUnterwegs(unterweg), false, "ohne Rechnungsliste ist nichts unterwegs");
  gleich(P.zumAbrechnen(unterweg), true, "ohne Rechnungsliste zählt es als abzurechnen");
  P.setze({ aufRechnung: null, einsaetze: {} });
})();


// ---------------------------------------------------------------------
// Abweichung vom Satz der Ordnung
//
// Bis Fassung 275 verglich das niemand: grundgebuehr() fuellte nur
// leere Felder. Ein HSR, dem eine alte Fassung den SR-Satz eintrug,
// behielt ihn fuer immer. Genau diese Faelle stehen hier.
(function () {
  function sp(id, liga, rolle, system, tage) {
    var d = new Date(); d.setDate(d.getDate() + (tage == null ? -5 : tage));
    // Fest auf 18 Uhr: mit der Uhrzeit des Testlaufs griff zwischen 21:46
    // und 09:14 der Zeitzuschlag, und aus 160 wurden 192 Euro - der Test
    // schlug abends fehl, morgens nicht.
    d.setHours(18, 0, 0, 0);
    return { kennung: id, beginn: d.toISOString(), liga: liga, rolle: rolle,
             system: system || 3, halle: "Halle A", paarung: "A - B" };
  }
  var hsrFalsch = sp("a1", "RL West", "HSR");          // bekam 180 statt 160
  var lsrFalsch = sp("a2", "RL West", "LSR");          // bekam 180 statt 110
  var hsrRecht  = sp("a3", "RL West", "HSR");          // 160, stimmt
  var srRecht   = sp("a4", "RL West", "SR", 2);        // 180, stimmt
  var llHsr     = sp("a5", "Landesliga Herren", "HSR");// 160, stimmt
  var u20Lsr    = sp("a6", "U20 RL", "LSR");           // 80, stimmt
  var unbekannt = sp("a7", "DA FS", "SR", 2); // Ordnung kennt sie nicht
  var leer      = sp("a8", "RL West", "HSR");          // nichts eingetragen
  var kommt     = sp("a9", "RL West", "HSR", 3, +7);   // noch nicht gespielt
  var cent      = sp("a10", "RL West", "HSR");         // 160,002 - Rundungsrest

  P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null },
            aufRechnung: {},
            einsaetze: {
              a1: { verguetung: 180 }, a2: { verguetung: 180 },
              a3: { verguetung: 160 }, a4: { verguetung: 180 },
              a5: { verguetung: 160 }, a6: { verguetung: 80 },
              a7: { verguetung: 250 }, a9: { verguetung: 180 },
              a10: { verguetung: 160.002 }
            } });

  var ab = P.abweichung(hsrFalsch);
  pruefe(!!ab, "HSR mit SR-Satz faellt auf");
  if (ab) {
    gleich(ab.soll, 160, "HSR in der RL West: die Ordnung sagt 160");
    gleich(ab.ist, 180, "eingetragen waren 180");
  }
  var ab2 = P.abweichung(lsrFalsch);
  pruefe(!!ab2, "LSR mit SR-Satz faellt auf");
  if (ab2) gleich(ab2.soll, 110, "LSR in der RL West: die Ordnung sagt 110");

  gleich(P.abweichung(hsrRecht), null, "HSR mit 160 weicht nicht ab");
  gleich(P.abweichung(srRecht), null, "SR mit 180 weicht nicht ab");
  gleich(P.abweichung(llHsr), null, "HSR in der Landesliga mit 160 weicht nicht ab");
  gleich(P.abweichung(u20Lsr), null, "LSR in der U20 RL mit 80 weicht nicht ab");
  gleich(P.abweichung(unbekannt), null, "wo die Ordnung nichts sagt, gibt es keine Abweichung");
  gleich(P.abweichung(leer), null, "ein leeres Feld ist keine Abweichung, sondern eine Luecke");
  gleich(P.abweichung(kommt), null, "ein kommendes Spiel wird nicht geprueft");
  gleich(P.abweichung(cent), null, "Cent-Reste aus einer alten Rundung sind keine Abweichung");

  // Die Ordnung gilt fuer eine Saison. Ein Spiel der Vorsaison wird
  // nicht an den neuen Saetzen gemessen - sonst mahnte die App nach
  // jeder Erhoehung die ganze alte Saison an.
  var vorsaison = sp("a11", "RL West", "HSR", 3, -400);
  // Dazulegen, nicht ersetzen - die Faelle darunter brauchen ihre Zeilen.
  var mitVorsaison = {
    a1: { verguetung: 180 }, a2: { verguetung: 180 }, a3: { verguetung: 160 },
    a4: { verguetung: 180 }, a5: { verguetung: 160 }, a6: { verguetung: 80 },
    a7: { verguetung: 250 }, a9: { verguetung: 180 }, a10: { verguetung: 160.002 },
    a11: { verguetung: 180 } };
  P.setze({ einsaetze: mitVorsaison });
  gleich(P.abweichung(vorsaison), null, "ein Spiel der Vorsaison wird nicht an der neuen Ordnung gemessen");
  pruefe(!!P.abweichung(hsrFalsch), "dieselbe Abweichung in der laufenden Saison faellt weiter auf");

  // Eine eigene Regel ist eine bewusste Entscheidung - sie steht ueber
  // der Ordnung. Genau das macht der Knopf "So lassen".
  P.setze({ profil: { einstellungen: { regeln_liga: { "RL West|HSR": 180 } },
                      heimat_lat: null, heimat_lon: null } });
  gleich(P.abweichung(hsrFalsch), null, "eine eigene Regel schweigt den Hinweis");
  gleich(P.abweichung(lsrFalsch) === null, false, "die Regel gilt nur fuer diese Rolle");

  // Ein falscher Betrag darf nicht auf eine Rechnung wandern.
  P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null } });
  gleich(P.zuPruefen(lsrFalsch), true, "falscher Betrag gehoert in die Stufe Pruefen");
  gleich(P.zuPruefen(hsrRecht), false, "ein richtiger Betrag ist geprueft");
  gleich(P.zuPruefen(leer), true, "ein leeres Feld gehoert ebenfalls in Pruefen");
  gleich(P.zumAbrechnen(lsrFalsch), false, "mit falschem Betrag wird nicht abgerechnet");
  gleich(P.zumAbrechnen(hsrRecht), true, "mit richtigem Betrag darf abgerechnet werden");

  // Die drei Zahlen am Weg. Bis Fassung 276 zaehlte die Nachfuehrung
  // nach jeder Eingabe selbst - nach hatLuecke, und in einer Leiste,
  // die es nicht mehr gab. Ein falscher Betrag muss mitzaehlen.
  P.setze({ aufRechnung: {} });
  var wz = P.wegZahlen([hsrFalsch, lsrFalsch, hsrRecht, leer, kommt]);
  gleich(wz[0].t, "3 Spiele", "Pruefen zaehlt Luecke und beide falschen Betraege");
  gleich(wz[0].f, false, "mit offenen Spielen ist Pruefen nicht fertig");
  pruefe(/160,00/.test(wz[1].t), "Abrechnen nennt die Summe des einen richtigen Spiels", wz[1].t);
  // Fassung 317: "Geld ✓ erledigt" stand neben "Abrechnen 160 €", bevor
  // eine Rechnung geschrieben war. Erledigt ist erst, was abgehakt ist.
  gleich(wz[2].t, "noch nichts", "ohne Rechnung und ohne Geld: noch nichts, nicht erledigt");
  gleich(wz[2].f, false, "und kein Haken an Geld");
  P.setze({ aufRechnung: null });
  gleich(P.wegZahlen([hsrRecht])[1].t, "…", "solange die Rechnungsliste laedt, keine Behauptung");
  gleich(P.wegZahlen([hsrRecht])[1].f, false, "und auch kein Haken");

  P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null },
            einsaetze: {}, aufRechnung: null });
})();


// ---------------------------------------------------------------------
// Neue Gebuehrenordnung erkennen
//
// Verglichen wird mit einer Momentaufnahme der Saetze, nicht mit dem
// Stand-Text - auch eine Korrektur innerhalb einer Saison soll auffallen.
(function () {
  P.setze({ gebuehren: GEBUEHREN });
  var flach = P.gebuehrenFlach(GEBUEHREN);
  gleich(flach["senioren.RL.HSR"], 160, "flach: HSR RL West steht mit 160 drin");
  gleich(flach["nachwuchs.U20.RL.LSR"], 80, "flach: verschachtelte Saetze kommen mit");
  pruefe(!Object.keys(flach).some(function (k) { return /(^|\.)_/.test(k); }),
    "flach: Hinweistexte mit _ sind keine Saetze");

  P.setze({ profil: { einstellungen: {} } });
  gleich(P.gebuehrenAenderung().erstes, true, "ohne Momentaufnahme: nur still merken");

  P.setze({ profil: { einstellungen: { gebuehren_saetze: flach } } });
  gleich(P.gebuehrenAenderung().zeilen.length, 0, "unveraenderte Ordnung meldet nichts");

  var alt = JSON.parse(JSON.stringify(flach));
  alt["senioren.RL.HSR"] = 150;           // frueher 150, jetzt 160
  alt["senioren.XX.SR"] = 99;             // gab es, gibt es nicht mehr
  delete alt["frauen.SR"];                // gab es nicht, ist neu
  P.setze({ profil: { einstellungen: { gebuehren_saetze: alt } } });
  var z = P.gebuehrenAenderung().zeilen;
  function zeile(p) { return z.filter(function (x) { return x.pfad === p; })[0]; }
  gleich(z.length, 3, "genau die drei Aenderungen");
  gleich(zeile("senioren.RL.HSR") && zeile("senioren.RL.HSR").alt, 150, "geaenderter Satz: alter Wert");
  gleich(zeile("senioren.RL.HSR") && zeile("senioren.RL.HSR").neu, 160, "geaenderter Satz: neuer Wert");
  gleich(zeile("senioren.XX.SR") && zeile("senioren.XX.SR").neu, undefined, "weggefallener Satz");
  gleich(zeile("frauen.SR") && zeile("frauen.SR").alt, undefined, "neu hinzugekommener Satz");
  P.setze({ profil: { einstellungen: {}, heimat_lat: null, heimat_lon: null } });
})();


// ---------------------------------------------------------------------
// Ligennamen, wie esrw.de sie liefert
//
// Bis Fassung 277 landete "Senioren RLW" in der Bezirksliga: die
// Herrenregel pruefte \bRL\b, das W direkt dahinter liess sie
// durchfallen, und "...|SENIOREN" fing es auf. HSR bekam 100 statt 160,
// LSR 100 statt 110 - die App zeigte richtige Betraege als falsch an.
// Die Liste ist jeder Ligenname aus den Echtdaten vom 23.09.
(function () {
  P.setze({ gebuehren: GEBUEHREN, profil: { einstellungen: {} }, einsaetze: {} });
  function soll(liga, rolle) {
    return P.grundgebuehr({ liga: liga, rolle: rolle, system: rolle === "SR" ? 2 : 3 });
  }
  [
    // [Liga, Rolle, Satz] - null heisst: die Ordnung kennt diese Liga nicht
    ["Senioren RLW", "HSR", 160], ["Senioren RLW", "LSR", 110], ["Senioren RLW", "SR", 180],
    ["RL FS", "HSR", 160], ["RL FS", "LSR", 110],
    ["Senioren LL", "SR", 120], ["LL FS", "SR", 120],
    ["Senioren BZL", "SR", 100], ["BL FS", "SR", 100], ["BZ FS", "SR", 100],
    ["Frauen LL", "SR", 95], ["Frauen BZL", "SR", 95], ["Frauen Pokal Gr.A", "SR", 95],
    ["DEFL 2 FS", "SR", 95], ["DFEL2 Nord", "SR", 95],
    ["U20 RL", "HSR", 100], ["U20 RL", "LSR", 80], ["U20 RL", "SR", 90],
    ["U20 LL", "SR", 90], ["U20 FS", "SR", 90],
    ["U17 RL", "SR", 85], ["U17 LL", "SR", 85], ["U17 FS", "SR", 85],
    ["U15 RLA", "SR", 80], ["U15 RLB", "SR", 80], ["U15 LL", "SR", 80], ["U15 BZL", "SR", 80],
    ["U13 RLA", "SR", 80], ["U13 RLB", "SR", 80], ["U13 LL", "SR", 80],
    ["U11 RL", "SR", 85], ["U11 LL Rot", "SR", 85], ["U9 RL", "SR", 85], ["U9 LL Grün", "SR", 85],
    ["U7 Blau", "SR", 85],
    // DEB-Ligen nach der DEB-Ordnung, Auswahl kennt keine Ordnung
    ["U17 I", "SR", 125], ["U17 I", "HSR", 110], ["U17 I", "LSR", 80],
    ["DNL III", "HSR", 160], ["DNL III", "LSR", 85], ["DNL III", "SR", 170], ["DA FS", "SR", null]
  ].forEach(function (f) {
    gleich(soll(f[0], f[1]), f[2], "Ligenname \"" + f[0] + "\" als " + f[1]);
  });
  P.setze({ einsaetze: {} });
})();


// ---------------------------------------------------------------------
// Gebuehrenordnung als Uebersicht hinter dem Zahnrad
//
// (Hier stand bis Fassung 280 der Test fuer ohneAbgesetzte(). Abgesetzte
// Spiele nimmt jetzt der Workflow heraus - Test in tests/test_esrw.py.)
(function () {
  // Gebuehrenordnung als Uebersicht: gebaut aus gebuehren.json
  P.setze({ gebuehren: GEBUEHREN });
  var u = P.gebuehrenUebersicht();
  function zeileVon(name) { return u.filter(function (z) { return z.name === name; })[0] || {}; }
  gleich(zeileVon("Herren · Regionalliga").hsr, 160, "Uebersicht: Herren RL HSR 160");
  gleich(zeileVon("Herren · Regionalliga").lsr, 110, "Uebersicht: Herren RL LSR 110");
  gleich(zeileVon("U20 · Regionalliga").lsr, 80, "Uebersicht: U20 RL LSR 80");
  gleich(zeileVon("Frauen").hsr, undefined, "Uebersicht: Frauen ohne HSR");
  gleich(zeileVon("U11").allein, 80, "Uebersicht: U11 allein 80");
})();


// ---------------------------------------------------------------------
// DEB-Gebuehrenordnung (Fassung 290)
abschnitt("DEB-Ordnung");
grundstellung();
(function () {
  function g(liga, rolle, system) { return P.grundgebuehr(spiel({ liga: liga, rolle: rolle, system: system })); }
  gleich(g("U20 DNL Division 1", "HSR", 4), 185, "DNL 1 4er HSR");
  gleich(g("U20 DNL Division 1", "LSR", 4), 155, "DNL 1 4er LSR");
  gleich(g("U20 DNL Division 1", "HSR", 3), 260, "DNL 1 3er HSR");
  gleich(g("U20 DNL Division 1", "SR", 2), 270, "DNL 1 2er");
  gleich(g("DNL II", "HSR", 3), 240, "DNL 2 3er HSR");
  gleich(g("DNL III", "SR", 1), 255, "DNL 3 allein: 1,5 x 170");
  gleich(g("U17 Meisterrunde", "HSR", 4), 145, "U17 Meisterrunde 4er");
  gleich(g("U17 I", "HSR", 4), null, "U17 Gruppen 4er nennt die Ordnung nicht");
  gleich(g("U15 Endturnier", "LSR", 3), 110, "U15 Endturnier LSR");
  gleich(g("DFEL", "LSR", 3), 120, "DFEL LSR");
  gleich(g("Oberliga Nord", "HSR", 4), 315, "Oberliga HSR");
  gleich(g("Oberliga Playoffs", "LSR", 4), 250, "Oberliga Playoffs LSR");
  gleich(P.debGesamt("dnl1", 3), 570, "Gespann DNL 1 3er wie im Beispiel der Ordnung");
  gleich(P.debGesamt("oberliga", 4), 1090, "Gespann Oberliga 1.090");

  // Kein Uhrzeit-Zuschlag, Ausfall nach DEB-Regel
  var spaet = spiel({ liga: "DNL I", rolle: "HSR", system: 3, beginn: "2026-10-20T22:00:00" });
  gleich(P.zeitzuschlagAn(spaet), false, "DEB kennt keinen Uhrzeit-Zuschlag");
  etwa(P.betragFuer(spaet, { verguetung: 260 }).betrag, 260, "DEB-Betrag ohne Zuschlag");
  etwa(P.betragFuer(spaet, { verguetung: 260, ausgefallen: true }).betrag, 133, "Ausfall: (260+2x155) x 70 % / 3 = 133");
  var ol = spiel({ liga: "Oberliga Sued", rolle: "LSR", system: 4 });
  etwa(P.betragFuer(ol, { verguetung: 230, ausgefallen: true }).betrag, 136.25, "Oberliga-Ausfall: 1.090 x 50 % / 4");
  etwa(P.betragFuer(ol, { verguetung: 230, uebergreifend: true }).betrag, 230, "kein uebergreifender Zuschlag beim DEB");

  // Mehrere Spiele am selben Tag: 100 / 50 / 25 %
  var t1 = spiel({ kennung: "t1", liga: "U17 I", beginn: "2026-12-05T10:00:00", paarung: "A - B" });
  var t2 = spiel({ kennung: "t2", liga: "U17 I", beginn: "2026-12-05T13:00:00", paarung: "C - D" });
  var t3 = spiel({ kennung: "t3", liga: "U17 I", beginn: "2026-12-05T16:00:00", paarung: "E - F" });
  var esrw = spiel({ kennung: "t0", liga: "U17 RL", beginn: "2026-12-05T08:00:00", paarung: "X - Y" });
  var tag = [t3, esrw, t1, t2];
  gleich(P.debTagesFaktor(t1, tag), 1, "erstes DEB-Spiel des Tages voll");
  gleich(P.debTagesFaktor(t2, tag), 0.5, "zweites 50 %");
  gleich(P.debTagesFaktor(t3, tag), 0.25, "drittes 25 %");
  gleich(P.debTagesFaktor(t1, [t1]), 1, "allein am Tag voll");

  // Eigene Saetze auch fuer DEB-Zeilen
  grundstellung({ profil: { km_modell: "einfach", einstellungen: { gebuehren_eigen: { "deb.dnl3.3er": { HSR: 165 } } } } });
  gleich(g("DNL III", "HSR", 3), 165, "eigener DEB-Satz gilt");
  var zeile = P.gebuehrenUebersicht().filter(function (z) { return z.pfad === "deb.dnl3.3er"; })[0] || {};
  gleich(zeile.hsr, 165, "Uebersicht zeigt eigenen DEB-Satz");
  gleich(zeile.ordnung && zeile.ordnung.HSR, 160, "und den der DEB-Ordnung");
})();

// Vereine mit Tippfehler finden ihren Verein (Fassung 290)
abschnitt("Vereine mit Tippfehler");
// Version 2.24: eine Seite je Kollege und je Verein
(function () {
  var jetzt = Date.parse("2027-01-01T12:00:00Z");
  var l = P.kollegenAkten([{ slug: "a", name: "Alt, Anna", spiele: [{ beginn: "2027-01-05T18:00:00Z" }, { beginn: "2027-01-03T18:00:00Z" }, { beginn: "2026-12-01T18:00:00Z" }] },
    { slug: "b", name: "Berg, Ben" }, { slug: "c", name: "Cramer, Cem" }],
    [{ id: "1", slug: "a", name: "Alt, Anna", freigeschaltet: true }, { id: "2", slug: null, name: null, email: "x@example.org" }],
    [{ slug: "b", email: "b@example.org" }, { slug: "c", eingeloest_am: "2026-01-01" }], { "1": 2 }, { a: { telefon: "1" } }, {}, jetzt);
  gleich(l.map(function (z) { return z.id; }).join(), "a,b,c,konto:2", "Kollegen: jeder aus dem Plan und jedes Konto, auch ohne Namen");
  gleich(l[0].kommende + "|" + l[0].naechstes.slice(0, 10) + "|" + l[0].push, "2|2027-01-03|2", "Kollegen: kommende Spiele, das naechste, Geraete");
  gleich(l.map(function (z) { return P.akteFehlt(z).join("+"); }).join("|"), "|eingeladen+keine Nummer|kein Konto+keine Nummer|wartet+keine Nummer", "Kollegen: was fehlt");
  var ohne = P.kollegenAkten([{ slug: "a", name: "A" }], [{ id: "1", slug: "a", freigeschaltet: true }], [], null, {}, {}, jetzt);
  gleich(P.akteFehlt(ohne[0]).join(), "keine Nummer", "Kollegen: keine Auskunft ist nicht kein Push");
  var sp = [{ paarung: "EC Alt - EV Neu", liga: "U17", beginn: "2026-12-01T18:00:00Z", halle: "Halle Ost" }, { paarung: "EV Neu - EC Alt", liga: "U17", beginn: "2027-02-01T18:00:00Z", halle: "Halle West" }];
  function h(x, g) { var t = P.vereinTeams(x, "EC Alt", g, jetzt); return t.length + "|" + t[0].halle; }
  gleich(h(sp, {}), "1|Halle Ost", "Verein: nur Heimspiele zaehlen");
  var name = P.vereinTeams(sp, "EC Alt", {}, jetzt)[0].name, g = {}; g[name] = "Halle Nord";
  gleich(h(sp, g), "1|Halle Nord", "Verein: ohne kommendes Spiel gilt die hinterlegte Halle");
  sp.push({ paarung: "EC Alt - HC Ost", liga: "U17", beginn: "2027-02-08T18:00:00Z", halle: "Halle Sued" });
  gleich(h(sp, g), "1|Halle Sued", "Verein: sonst die des kommenden Spiels");
  var vl = { liste: ["A", "B", "C", "D", "E"], imPlan: { A: 1, B: 1, C: 1, D: 1 }, adr: function (v) { return v === "C" ? { strasse: "Weg 1" } : {}; } };
  gleich(P.offeneVereine(vl, "B").join() + "|" + P.offeneVereine(vl, "D").join(), "D,A|A,B", "Speichern und weiter: der Reihe nach, am Ende von vorn, ohne sich selbst");
})();

(function () {
  P.vereinAliaseSetzen({ vereine: [{ verein: "Krefelder EV" }, { verein: "Neusser EV" }, { verein: "Düsseldorfer EG" },
                                   { verein: "Herner EV" }], aliase: {} });
  gleich(P.vereinKanon("Krefelderr EV"), "Krefelder EV", "ein Zeichen zu viel");
  gleich(P.vereinKanon("Neuser EV 1b"), "Neusser EV", "ein Zeichen zu wenig, mit Mannschaftszusatz");
  gleich(P.vereinKanon("Dusseldorfer EG U15"), "Düsseldorfer EG", "Umlaut vergessen");
  gleich(P.vereinKanon("Krefelder EC"), "Krefelder EC", "anderes Kuerzel ist ein anderer Verein");
  gleich(P.vereinKanon("Hamburger SV"), "Hamburger SV", "Unbekanntes bleibt, wie es ist");
  gleich(P.vereinAnschrift({ "Krefelder EV": { strasse: "X" } }, "Krefelderr EV").strasse, "X", "Anschrift trotz Tippfehler");
  P.vereinAliaseSetzen({});
  // Fassung 346: Vorschlag fuer einen Ort aus "in Soest"
  var sp = [{ paarung: "Soester EG – X", halle: "Eissportzentrum Möhnesee", halle_erkannt: true },
            { paarung: "SpG Soester EG / TSVE Bielefeld – Y", halle: "Eissportzentrum Möhnesee", halle_erkannt: true },
            { paarung: "SpG Kristall Lippstadt / Soester EG – Z", halle: "Der Eisschuppen Lippstadt", halle_erkannt: true }];
  var nm = ["Eissportzentrum Möhnesee", "Der Eisschuppen Lippstadt"];
  var v = P.hallenVorschlag("Soest", sp, nm, {}, function (s) { return String(s.paarung).split(" – ")[0]; });
  gleich(v && v.halle, "Eissportzentrum Möhnesee", "Ort -> Heimhalle des Vereins mit dem Ort im Namen");
  gleich(v && v.grund, "Heimhalle von Soester EG", "mit Begruendung");
  gleich(P.hallenVorschlag("Lippstadt", sp, nm, {}, function (s) { return String(s.paarung).split(" – ")[0]; }).halle,
         "Der Eisschuppen Lippstadt", "Spielgemeinschaft: der Gastgeber zaehlt");
  // Fassung 349: Halle aus dem freien Text eines Hallenhinweises
  gleich(P.hallAusHinweis("Das ist das Eissportzentrum am Möhnesee", nm), "Eissportzentrum Möhnesee", "Hinweis: Möhnesee");
  gleich(P.hallAusHinweis("der eisschuppen in lippstadt", nm), "Der Eisschuppen Lippstadt", "Hinweis: Lippstadt klein geschrieben");
  gleich(P.hallAusHinweis("Eishalle am Bahnhof", nm), null, "Hinweis ohne bekannte Halle");
  gleich(P.hallAusHinweis("Eishalle Muster", ["Eishalle Muster 2", "Eishalle Muster"]), "Eishalle Muster", "aus der Liste gewaehlt: woertlich");
  function hg(id, heim, quelle) { return { id: id, paarung: heim + " - Gast", halle: "Alt", halle_quelle: quelle || "verein" }; }
  function heimV(x) { return x.paarung.split(" - ")[0]; }
  var stand = { gut: [hg("1", "EC Teils")], anders: [{ spiel: hg("2", "EC Falsch"), ort: "Ort A", hallen: ["A"] }, { spiel: hg("3", "EC Falsch"), ort: "Ort A", hallen: ["A"] },
    { spiel: hg("4", "EC Teils"), ort: "Ort B", hallen: ["B"] }, { spiel: hg("5", "EC Ort", "ort"), ort: "Ort C", hallen: ["C"] }, { spiel: hg("6", "EC Warten"), ort: "Ort D", hallen: ["D"], wartet: true }] };
  gleich(P.hallenGruppen(stand, {}, heimV).map(function (g) { return g.heim + ":" + g.spiele.length + ":" + g.verein + ":" + g.wartet; }).join(),
    "EC Falsch:2:true:false,EC Ort:1:false:false,EC Teils:1:false:false,EC Warten:1:true:true", "Abgleich: Verein falsch oder nur ein Spiel");
  gleich(P.hallenGruppen(stand, { "EC Falsch|Ort A": 1 }, heimV).length, 3, "Abgleich: Stimmt so gemerkt");
  // Version 2.15: Vorschlaege zu Halle und Uhrzeit
  var zh = "Bully für „EC Muster“: stimmt nicht (Sa. 02.01., 14:00 Uhr). Richtig: 03.01.2027, 15:30 Uhr";
  gleich(P.zeitAusHinweis(zh).getTime(), new Date(2027, 0, 3, 15, 30).getTime(), "Uhrzeit aus dem Vorschlag");
  gleich(P.zeitAusHinweis("Halle für „X“: stimmt nicht"), null, "ohne Uhrzeit nichts");
  function vh(id, slug, seite, halle, ziel) { return { id: id, slug: slug, seite: seite, geraet: "Hallenhinweis", text: "Halle für „EC Muster“: stimmt nicht (" + halle + ", Spiel am Sa. 02.01.). Richtig: " + ziel }; }
  var bu = P.vorschlaegeBuendeln([vh(1, "a", "#spiel/x", "Alt", "Halle Ost"), vh(2, "b", "#spiel/x", "Alt", "halle  ost"), vh(3, "b", "#spiel/x", "Alt", "Halle Ost"),
    vh(4, "c", "#spiel/y", "Alt", "Halle Ost"), vh(5, "c", "#spiel/x", "Alt", "Halle West"), { id: 6, slug: "d", seite: "#spiel/x", geraet: "Zeithinweis", text: zh }, { id: 7, geraet: "Hallenhinweis", text: "frei" }]);
  gleich(bu.map(function (x) { return x.ids.join("+") + ":" + x.slugs.length + (x.zeit ? "z" : ""); }).join(), "1+2+3:2,4:1,5:1,6:1z,7:1", "gleiche Vorschlaege gebuendelt, andere nicht");
  function vs(o) { var v = P.vorschlagStand(Object.assign({ geraet: "Hallenhinweis", text: "x. Richtig: Halle Ost" }, o)); return v.marke + "|" + v.wert + "|" + v.text; }
  gleich(vs({}), "wird geprüft|Halle Ost|", "Vorschlag offen");
  gleich(vs({ erledigt: "x", antwort: "Danke! Für das Spiel steht jetzt Halle Ost in der App." }), "übernommen|Halle Ost|", "Vorschlag uebernommen");
  gleich(vs({ erledigt: "x", antwort: "Danke! „EC Muster“ ist jetzt Halle Ost zugeordnet." }), "übernommen|Halle Ost|", "Vorschlag fuer den Verein uebernommen");
  gleich(vs({ erledigt: "x", antwort: "Danke! Stimmt aber so." }), "beantwortet|Halle Ost|Danke! Stimmt aber so.", "eigene Antwort ist kein Uebernehmen");
  gleich(vs({ erledigt: "x" }), "geprüft|Halle Ost|", "erledigt ohne Antwort");
  // Version 2.16: Grund hinter "Bleibt so", Vorschlag als "alt -> neu"
  var nein = "Danke! Nachgesehen, es bleibt, wie es in der App steht.";
  gleich(vs({ erledigt: "x", antwort: nein }) + "/" + vs({ erledigt: "x", antwort: nein + " Die Halle hat es bestätigt." }),
    "bleibt so|Halle Ost|/bleibt so|Halle Ost|Die Halle hat es bestätigt.", "bleibt so, mit und ohne Grund");
  function vw(x, tag, std, halle) { var w = P.vorschlagWechsel(x, tag ? { beginn: new Date(2027, 0, tag, std, 0).toISOString(), halle: halle } : null); return w && [w.was, w.alt, w.neu, w.gleich].join("|"); }
  gleich(vw(bu[3], 3, 14), "Bully|14:00|15:30 Uhr|false", "gleicher Tag: nur die Uhrzeit");
  gleich(vw(bu[3], 2, 14), "Bully|Sa. 02.01., 14:00|So. 03.01., 15:30 Uhr|false", "anderer Tag: beide mit Datum");
  gleich(vw(bu[3]), "Bully||So. 03.01., 15:30 Uhr|false", "Spiel nicht mehr im Plan");
  gleich(vw(bu[0], 2, 14, "Halle Alt"), "Halle|Halle Alt|Halle Ost|false", "Halle alt und neu");
  gleich(vw(bu[0], 2, 14, "Halle Ost"), "Halle|Halle Ost|Halle Ost|true", "steht schon so");
  gleich(vw(bu[4], 2, 14, "Halle Ost"), null, "freier Text hat kein neu");
  // Version 2.19: was "Erledigt" an einem Vorschlag aendert
  function vp(x, halle, luecke, wahl) { var p = P.vorschlagPlan(x, { beginn: new Date(2027, 0, 3, 14, 0).toISOString(), halle: halle }, ["Halle Ost", "Halle West"], luecke, wahl);
    return p && [p.kennung || p.verein || "", p.felder ? Object.keys(p.felder).join("+") : "", p.was || "", p.fertig ? "fertig" : p.fehlt ? "fehlt" : ""].join("|"); }
  gleich(vp(bu[3], "Alt"), "x|beginn+treffpunkt|So. 03.01., 15:30 Uhr|", "Erledigt setzt das Bully am Spiel");
  gleich(vp(bu[0], "Alt"), "x|halle|Halle Ost|", "Erledigt setzt die Halle an dem einen Spiel, nicht am Verein");
  gleich(vp(bu[0], "Alt", true), "x|halle|Halle Ost|", "falsche Halle bleibt Sache des Spiels");
  gleich(vp(bu[0], "Halle Ost"), "||Halle Ost|fertig", "steht schon so: nur abhaken");
  gleich(vp(bu[0], "Alt", false, "Halle West"), "x|halle|Halle West|", "von Hand gewaehlt geht vor");
  var unklar = P.vorschlaegeBuendeln([{ id: 8, seite: "#spiel/x", geraet: "Hallenhinweis", text: "Halle für „EC Muster“: stimmt nicht (Alt, Spiel am Sa. 02.01.). Richtige Halle nicht bekannt." },
    { id: 9, seite: "#spiel/x", geraet: "Hallenhinweis", text: "Halle für „Musterstadt“: Halle Ost" }, { id: 10, seite: "#start", geraet: "Hallenhinweis", text: "frei" }]);
  gleich(vp(unklar[0], "Alt"), "|||fehlt", "ohne Halle im Vorschlag muss die Pflege waehlen");
  gleich(vp(unklar[1], "", true), "Musterstadt||Halle Ost|", "Ort ohne Halle: gilt fuer alle Spiele dort");
  gleich(vp(unklar[2], ""), null, "ohne Spiel gibt es nichts zu aendern");
  gleich(vs({ erledigt: "x", antwort: "Danke! „EC Muster“ ist jetzt Halle Ost zugeordnet. Gut gesehen!" }), "übernommen|Halle Ost|", "uebernommen, mit eigenem Satz dahinter");
  gleich(P.laufLage({ k: "deb", aus: true }, { zeit: "2026-01-01" }, { ergebnis: "failure" }, new Date()).art, "aus", "abgeschalteter Lauf ist nicht rot");
  gleich(P.hallAusHinweis("Möhnesee oder Lippstadt, weiß nicht", nm), null, "zwei gleich gute: keine Wahl");
})();

// ---------------------------------------------------------------------
// Rechnungen (Fassung 294): eine alte Rechnung entsteht mit dem Absender
// von damals neu; offene Rechnungen ohne Spiele zaehlen in "Geld".
abschnitt("Rechnungen");
grundstellung({ profil: { km_modell: "einfach", einstellungen: {},
  rechnung: { name: "Neu Name", strasse: "Neue Str. 1", plz_ort: "11111 Neustadt", steuernummer: "999" } } });
(function () {
  var a = P.absenderAus({ name: "Alt", strasse: "Alte Str. 2", plz_ort: "22222 Altstadt", steuernummer: "123", nummer: 7, iban: "x" });
  gleich(JSON.stringify(Object.keys(a).sort()), JSON.stringify(["name", "plz_ort", "steuernummer", "strasse"]), "nur die Absenderfelder");
  var alt = P.rechnungStamm({ nummer: "1", felder: { absender: a } });
  gleich(alt.strasse, "Alte Str. 2", "alte Rechnung behaelt die alte Anschrift");
  gleich(alt.steuernummer, "123", "und die alte Steuernummer");
  var ohne = P.rechnungStamm({ nummer: "2", felder: {} });
  gleich(ohne.strasse, "Neue Str. 1", "ohne gespeicherten Absender gilt der heutige");
  var txt = P.erinnerungText({ nummer: "2026-7", datum: "2026-10-01", betrag: 85, felder: { datum: "28.09.2026", absender: a } });
  pruefe(txt.indexOf("Nr. 2026-7") > 0 && txt.indexOf("85,00") > 0 && txt.indexOf("28.09.2026") > 0, "Erinnerung nennt Nummer, Betrag und Spieltag", txt);
  pruefe(/Alt$/.test(txt), "und endet mit dem Absender von damals", txt.slice(-20));

  var sp = spiel({ kennung: "k9", beginn: "2026-10-20T19:30:00" });
  P.setze({ aufRechnung: {}, einsaetze: {}, rechnungListe: [
    { id: 1, nummer: "a", datum: "2026-10-01", betrag: 85, kennungen: [], gezahlt_am: null },
    { id: 2, nummer: "b", datum: "2026-10-02", betrag: 90, kennungen: ["k9"], gezahlt_am: null },
    { id: 3, nummer: "c", datum: "2026-10-03", betrag: 95, kennungen: [], gezahlt_am: "2026-10-10" }] });
  var o = P.rechnungenOhneSpiele([sp]);
  gleich(o.length, 1, "offen und ohne Spiel in der Liste: eine");
  gleich(o[0].nummer, "a", "die von Hand ausgefuellte");
  gleich(P.wegZahlen([])[2].t, "2 Rechnungen", "Geld nennt offene Rechnungen statt 'erledigt'");
  gleich(P.wegZahlen([])[2].f, false, "und hakt die Stufe nicht ab");
  P.setze({ aufRechnung: null, rechnungListe: [] });
})();

// ---------------------------------------------------------------------
// Kilometer nach einer anderen Halle (2.05)
abschnitt("Andere Halle");
grundstellung({ ctx: { daten: { vorlauf_minuten: 60, spieldauer_minuten: 150, adressen: { "Halle Alt": "A", "Halle Neu": "B" } } } });
(function () {
  var sp = spiel({ kennung: "h1", halle: "Halle Neu" }), profil = { id: "u1", strecken: { "Halle Neu": { km: 54, art: "route" }, "Halle Alt": { km: 96, art: "route" } } };
  function v(e, rest) { P.setze(Object.assign({ profil: profil, aufRechnung: {}, einsaetze: { h1: Object.assign({ km: 96, halle: "Halle Alt" }, e) } }, rest)); var x = P.kmNeuVorschlag(sp); return x ? x.halle + " " + x.km + ">" + x.neu.km : null; }
  gleich(v({}), "Halle Alt 96>54", "Halle geaendert: neue Strecke anbieten");
  gleich(v({ halle: "Halle Neu" }), null, "gleiche Halle: nichts");
  gleich(v({ km: 54 }), null, "Strecke stimmt schon");
  gleich(v({ bezahlt: "2026-10-10" }), null, "bezahlt: bleibt");
  gleich(v({ privat: true }), null, "selbst eingetragen: bleibt");
  gleich(v({ halle: "Halle Umbenannt" }), null, "Halle nur umbenannt: nichts");
  gleich(v({ km: null }), null, "ohne Kilometer nichts zu tun");
  gleich(v({}, { aufRechnung: { h1: 1 } }), null, "auf einer Rechnung: bleibt");
  gleich(v({}, { aufRechnung: null }), null, "Rechnungen noch nicht geladen: abwarten");
  gleich(P.kmGehoertZu(sp, { km: 96, halle: "Halle Alt" }, { notiz: "x" }), "Halle Alt", "Speichern laesst die Halle zur Strecke stehen");
  gleich(P.kmGehoertZu(sp, { km: 96, halle: "Halle Alt" }, { km: 54 }), "Halle Neu", "neue Kilometer gehoeren zur neuen Halle");
  P.setze({ aufRechnung: {}, einsaetze: { h1: { km: 96, halle: "Halle Alt" } } });
  gleich(P.gelerntBauen([sp]).km["Halle Neu"], undefined, "aus der alten Strecke lernt die App nichts ueber die neue Halle");
})();
grundstellung();

// ---------------------------------------------------------------------
// Netto fuer die Steuer (Fassung 281)
//
// Einnahmen sind die Pauschalen nach der Ordnung, Fahrt, Verpflegung und
// Auslagen gehen ab. Bis Fassung 280 zaehlten Aufstellung und
// Jahresabschluss sie dazu und nannten das "Zusammen".
abschnitt("Netto");
grundstellung();
(function () {
  var a = spiel({ kennung: "a", beginn: "2026-10-20T18:00:00" });
  P.setze({ einsaetze: { a: { km: 42.7, verguetung: 85, auslagen: 5, verpflegung: 14 } } });
  // 85 - 42 x 0,38 (15,96) - 14 - 5 = 50,04
  etwa(P.nettoSpiel(a, { km: 42.7, verguetung: 85, auslagen: 5, verpflegung: 14 }), 50.04,
    "Netto je Spiel: Pauschale minus Fahrt, Verpflegung, Auslagen");
  var s = P.summen([a]);
  etwa(P.netto(s), 50.04, "Netto der Summen ist dasselbe wie je Spiel");
  etwa(P.nettoSpiel(a, { km: 10 }), -3.8, "ohne Pauschale bleibt nur die Fahrt als Minus");
  etwa(P.nettoSpiel(a, null), 0, "ohne Eintrag null");

  // Kommende Spiele haben jetzt vorab einen Eintrag - in die Summen
  // gehoeren sie erst, wenn gespielt (oder schon bezahlt).
  var morgen = new Date(Date.now() + 86400000); morgen.setHours(18, 0, 0, 0);
  var k = spiel({ kennung: "kommt", beginn: morgen.toISOString() });
  var kb = spiel({ kennung: "kommtBezahlt", beginn: morgen.toISOString() });
  P.setze({ einsaetze: { a: { verguetung: 85 }, kommt: { verguetung: 85, km: 20 },
                         kommtBezahlt: { verguetung: 70, bezahlt: "2026-11-01" } } });
  var s2 = P.summen([a, k, kb]);
  gleich(s2.spiele, 2, "kommendes Spiel zaehlt nicht, kommendes bezahltes schon");
  etwa(s2.verg, 155, "Einnahmen ohne das kommende Spiel");
  etwa(s2.km, 0, "Kilometer des kommenden Spiels zaehlen nicht");
})();

// Eigene Saetze in der Gebuehrenordnung: je Ligaklasse und Rolle, gehen
// der Ordnung vor und gelten fuer jeden Ligatext dieser Klasse.
abschnitt("Eigene Saetze");
grundstellung();
(function () {
  var rlw = spiel({ liga: "Senioren RLW", rolle: "HSR", system: 3 });
  var rlfs = spiel({ liga: "RL FS", rolle: "HSR", system: 3 });
  var rlsr = spiel({ liga: "Senioren RLW", rolle: "SR", system: 2 });
  gleich(P.grundgebuehr(rlw), 160, "ohne eigenen Satz: Ordnung, HSR RL 160");
  grundstellung({ profil: { km_modell: "einfach", einstellungen: { gebuehren_eigen: { "senioren.RL": { HSR: 170 } } } } });
  gleich(P.grundgebuehr(rlw), 170, "eigener Satz gilt fuer Senioren RLW");
  gleich(P.grundgebuehr(rlfs), 170, "und fuer jeden anderen RL-Text");
  gleich(P.grundgebuehr(rlsr), 180, "andere Rolle bleibt bei der Ordnung");
  gleich(P.grundgebuehr(spiel({ liga: "Senioren LL", rolle: "HSR", system: 3 })), GEBUEHREN.senioren.LL.HSR,
    "andere Liga bleibt bei der Ordnung");
  var u = P.gebuehrenUebersicht();
  var rl = u.filter(function (z) { return z.name === "Herren · Regionalliga"; })[0];
  gleich(rl.hsr, 170, "Uebersicht zeigt den eigenen Satz");
  gleich(rl.ordnung.HSR, 160, "und kennt den der Ordnung");
  gleich(rl.pfad, "senioren.RL", "Pfad der Zeile");
  // Wo die Ordnung keinen Satz hat, darf man einen setzen.
  grundstellung({ profil: { km_modell: "einfach", einstellungen: { gebuehren_eigen: { "nachwuchs.U17": { HSR: 75 } } } } });
  gleich(P.grundgebuehr(spiel({ liga: "U17", rolle: "HSR", system: 3 })), 75,
    "Luecke der Ordnung mit eigenem Satz gefuellt");
  gleich(P.sollBetrag(spiel({ liga: "U17", rolle: "HSR", system: 3 })), 75, "sollBetrag nimmt ihn auch");
  // Ein Satz fuer einen einzelnen Ligatext geht weiter vor.
  grundstellung({ profil: { km_modell: "einfach", einstellungen: {
    gebuehren_eigen: { "senioren.RL": { HSR: 170 } }, regeln_liga: { "Senioren RLW|HSR": 150 } } } });
  gleich(P.sollBetrag(rlw), 150, "fester Betrag je Liga geht dem eigenen Satz vor");
  gleich(P.sollBetrag(rlfs), 170, "andere RL-Texte nehmen den eigenen Satz");
})();

abschnitt("Schalter uebergreifend");
grundstellung();
gleich(P.uebergreifendZeigen(), false, "aus, solange nicht eingeschaltet");
grundstellung({ profil: { km_modell: "einfach", einstellungen: { uebergreifend_zeigen: true } } });
gleich(P.uebergreifendZeigen(), true, "an, wenn in den Einstellungen gesetzt");
grundstellung({ profil: null });
gleich(P.uebergreifendZeigen(), false, "ohne Profil aus");


// ---------------------------------------------------------------------
// Doppelte Spiele in der Pflege (Fassung 282)
//
// Am 18.11. standen 36 Faelle in der Pflege, fast alle Doppelspieltage:
// Sa. abends und So. morgens gegen dieselbe Mannschaft. Die Faelle unten
// sind nach den echten Daten vom 23.09. gebaut.
abschnitt("Doppelte Spiele");
grundstellung({ ctx: { daten: { saison: "2026/27" } } });
(function () {
  function z(k, beginn, o) {
    return Object.assign({ kennung: k, beginn: beginn, liga: "U17 II",
                           paarung: "EV Duisburg – SCC Adler Berlin", saison: "2026/27" }, o || {});
  }
  function faelle(zeilen, ok) { return P.doppelteGruppen(zeilen, ok).length; }

  // Doppelspieltag, beide nach ihrem Tag noch auf esrw.de: gespielt.
  gleich(faelle([z("a", "2026-09-12T20:00:00+02:00", { gesehen: "2026-09-15" }),
                 z("b", "2026-09-13T10:00:00+02:00", { gesehen: "2026-09-15" })]), 0,
    "Sa/So beide gespielt: kein Fall");
  // Der erste Tag ist gespielt, der zweite steht noch im Spielplan.
  gleich(faelle([z("a", "2026-09-12T20:00:00+02:00", { gesehen: "2026-09-14" }),
                 z("b", "2026-09-13T10:00:00+02:00", { imPlan: true })]), 0,
    "einer gespielt, einer im Spielplan: kein Fall");
  // Verlegung als neues Spiel: die alte Zeit verschwand vor dem Tag.
  gleich(faelle([z("alt", "2026-09-18T19:30:00+02:00", { liga: "RL FS", paarung: "Ratingen – Leuwen",
                                                           gesehen: "2026-09-16" }),
                 z("neu", "2026-09-18T20:00:00+02:00", { liga: "RL FS", paarung: "Ratingen – Leuwen",
                                                           imPlan: true })]), 1,
    "alte Zeit vor dem Spieltag verschwunden: ein Fall");
  // Am Spieltag zuletzt gesehen zaehlt nicht als gespielt - genauso
  // urteilt abgesetzte_entfernen() im Abgleich.
  gleich(P.gespielt(z("x", "2026-09-18T19:30:00+02:00", { gesehen: "2026-09-18" })), false,
    "am Spieltag zuletzt gesehen: nicht als gespielt bestaetigt");
  gleich(P.gespielt(z("x", "2026-09-18T19:30:00+02:00", { gesehen: "2026-09-19" })), true,
    "am Tag danach gesehen: gespielt");
  // Ohne gesehen_bis (Spalte noch nicht da) urteilt der Finder wie bisher.
  gleich(faelle([z("a", "2026-09-12T20:00:00+02:00"), z("b", "2026-09-13T10:00:00+02:00")]), 1,
    "ohne gesehen_bis: Paar wie bisher gemeldet");
  // Fruehere Saison: abgeschlossen, kein Urteil mehr noetig.
  gleich(faelle([z("a", "2025-09-12T20:00:00+02:00", { saison: "2025/26" }),
                 z("b", "2025-09-13T10:00:00+02:00", { saison: "2025/26" })]), 0,
    "fruehere Saison: kein Fall");
  // Drei Wochen auseinander bleibt ausserhalb des Fensters.
  gleich(faelle([z("a", "2026-09-05T19:30:00+02:00"), z("b", "2026-09-27T19:30:00+02:00")]), 0,
    "mehr als 21 Tage auseinander: kein Fall");
  // "Kein Doppel" blendet genau diese Gruppe aus.
  var paar = [z("a", "2026-09-12T20:00:00+02:00"), z("b", "2026-09-13T10:00:00+02:00")];
  var g = P.doppelteGruppen(paar)[0];
  gleich(P.gruppenSchluessel(g), "a|b", "Schluessel: Kennungen sortiert");
  var ok = {}; ok[P.gruppenSchluessel(g)] = 1;
  gleich(faelle(paar, ok), 0, "als kein Doppel bestaetigt: weg");
  gleich(faelle(paar.concat([z("c", "2026-09-14T10:00:00+02:00")]), ok), 1,
    "kommt eine dritte Ansetzung dazu, ist die Gruppe wieder da");
})();


// ---------------------------------------------------------------------
// Offene Rechnungen (Fassung 284)
//
// Nach dem Einspielen von v54 standen Rechnungen als offen da, deren
// Spiele laengst abgehakt waren - bis Fassung 277 setzte das Schreiben
// nur die Spiele auf bezahlt, nicht gezahlt_am.
abschnitt("Offene Rechnungen");
grundstellung({ einsaetze: { a: { bezahlt: "2026-10-01T10:00:00Z" }, b: { bezahlt: "2026-10-02T10:00:00Z" }, c: {} } });
(function () {
  gleich(P.rechnungBezahlt({ gezahlt_am: "2026-10-05", kennungen: ["c"] }), true, "Eingang vermerkt: bezahlt");
  gleich(P.rechnungBezahlt({ gezahlt_am: null, kennungen: ["a", "b"] }), true, "alle Spiele abgehakt: bezahlt");
  gleich(P.rechnungBezahlt({ gezahlt_am: null, kennungen: ["a", "c"] }), false, "ein Spiel offen: offen");
  gleich(P.rechnungBezahlt({ gezahlt_am: null, kennungen: [] }), false, "ohne Spiele: nur ueber den Eingang");
  var o = P.rechnungenOffenSumme([{ gezahlt_am: null, kennungen: ["a", "b"], betrag: 100, datum: "2026-10-01" },
                                  { gezahlt_am: null, kennungen: ["c"], betrag: 85, datum: "2026-10-03" }]);
  gleich(o.zeilen.length, 1, "Summe zaehlt nur die wirklich offene");
  etwa(o.summe, 85, "offener Betrag");

  // Fassung 358: "Entfällt" - das Spiel fiel aus, es kommt kein Geld
  var weg = { id: 7, gezahlt_am: null, kennungen: ["a"], betrag: 60, datum: "2026-10-04", felder: { entfallen: "2026-10-05" } };
  gleich([P.rechnungBezahlt(weg), P.rechnungOffen(weg), P.rechnungEntfallen(weg)].join(), "false,false,true",
    "entfallen: weder bezahlt noch offen, auch wenn das Spiel abgehakt ist");
  gleich(P.rechnungenOffenSumme([weg]).zeilen.length, 0, "entfallen: nicht in der offenen Summe");
  var doch = { gezahlt_am: "2026-10-09", kennungen: ["c"], felder: { entfallen: "2026-10-05" } };
  gleich([P.rechnungBezahlt(doch), P.rechnungEntfallen(doch)].join(), "true,false", "doch noch bezahlt: der Eingang geht vor");
  var offen = { id: 8, gezahlt_am: null, kennungen: ["c"], betrag: 85, datum: "2026-10-03", felder: {} };
  gleich(P.rechnungOffen(offen), true, "ohne Marke: offen");
  var m = P.rechnungMonate([weg, offen, { id: 9, gezahlt_am: "2026-10-09", kennungen: ["b"], betrag: 40, datum: "2026-10-01" }])[0];
  etwa(m.summe, 125, "Monatssumme ohne die entfallene");
  etwa(m.bezahlt, 40, "davon bezahlt");
  gleich(m.zeilen.map(function (x) { return x.id; }).join(), "8,7,9", "Monat: offene zuerst, die entfallene steht trotzdem da");
  gleich(P.rechnungMonatAuf({ monat: "2026-01", zeilen: [weg] }, 5, null, false), false, "nur entfallene: alter Monat bleibt zu");
  P.setze({ rechnungListe: [weg] });
  gleich(P.rechnungZu("a"), null, "eine entfallene belegt ihr Spiel nicht mehr");
  P.setze({ rechnungListe: [weg, { id: 10, kennungen: ["a"], felder: {} }] });
  gleich(P.rechnungZu("a").id, 10, "die neue Rechnung zum selben Spiel gilt");
  P.setze({ rechnungListe: [] });
})();

// Fassung 351: schema.sql v18 loeschte bei jedem Einspielen die Haken-Spalte.
(function () {
  console.log("\nHaken zurueckholen");
  var es = { a: { bezahlt: null }, b: {}, c: { bezahlt: "2026-11-02T00:00:00.000Z" }, d: {} };
  var f = P.fehlendeHaken([
    { gezahlt_am: "2026-11-01", kennungen: ["a", "b"] },   // Eingang, kein Haken: zurueck
    { gezahlt_am: "2026-11-02", kennungen: ["c", "d"] },   // einer abgehakt: Absicht
    { gezahlt_am: null, kennungen: ["b"] },                // kein Eingang: nichts
    { gezahlt_am: "2026-11-03", kennungen: [] }            // ohne Spiele: nichts
  ], es);
  gleich(f.length, 2, "nur die Rechnung ohne jeden Haken");
  gleich(f[0].kennung + "," + f[1].kennung, "a,b", "beide Spiele der Rechnung");
  gleich(f[0].bezahlt, "2026-11-01T00:00:00.000Z", "Zeitpunkt wie zahlungSetzen()");

  var server = [{ id: 1, kennung: "x", bezahlt: null, geaendert: "2026-11-05T10:00:00Z" },
                { id: 2, kennung: "y", bezahlt: null, geaendert: "2026-12-01T09:00:00Z" },
                { id: 3, kennung: "z", bezahlt: "2026-11-09T00:00:00Z", geaendert: "2026-11-09T00:00:00Z" }];
  var cache = [{ id: 1, kennung: "x", bezahlt: "2026-11-06T00:00:00Z", geaendert: "2026-11-05T10:00:00Z" },
               { id: 2, kennung: "y", bezahlt: "2026-11-07T00:00:00Z", geaendert: "2026-11-07T00:00:00Z" },
               { id: 3, kennung: "z", bezahlt: "2026-11-01T00:00:00Z", geaendert: "2026-11-09T00:00:00Z" }];
  var g = P.hakenAusCache(server, cache);
  gleich(g.length, 1, "nur die unveraenderte Zeile");
  gleich(g[0].id + "|" + g[0].bezahlt, "1|2026-11-06T00:00:00Z", "Haken aus dem Zwischenspeicher");
  gleich(P.hakenAusCache([{ id: 1, kennung: "x", geaendert: "2026-11-05T10:00:00Z" }], cache).length, 0,
         "ohne Spalte bezahlt nichts zurueckholen");
  gleich(P.hakenAusCache(server, [{ id: 1, bezahlt: true, geaendert: "2026-11-05T10:00:00Z" }]).length, 0,
         "alte Ja/Nein-Marke zaehlt nicht");
})();

// Fassung 352: Rechnungen gelten nach dem Spiel als bezahlt.
(function () {
  console.log("\nNach dem Spiel bezahlt");
  var jetzt = new Date("2026-12-09T12:00:00+01:00");
  var anstoss = { a: new Date("2026-12-06T17:00:00+01:00"), b: new Date("2026-12-09T10:00:00+01:00"),
                  c: new Date("2026-12-13T17:00:00+01:00"), d: new Date("2026-12-07T19:30:00+01:00") };
  function von(k) { return anstoss[k] || null; }
  var f = P.nachDemSpiel([
    { id: 1, gezahlt_am: null, datum: "2026-12-06", kennungen: ["a"], felder: {} },          // vorbei: bezahlt
    { id: 2, gezahlt_am: null, datum: "2026-12-09", kennungen: ["b"], felder: {} },          // erst 2 Std. her
    { id: 3, gezahlt_am: null, datum: "2026-12-13", kennungen: ["c"], felder: {} },          // noch nicht gespielt
    { id: 4, gezahlt_am: null, datum: "2026-12-06", kennungen: ["a"], felder: { offen_gehalten: true } },
    { id: 5, gezahlt_am: "2026-12-06", datum: "2026-12-06", kennungen: ["a"], felder: {} },  // schon bezahlt
    { id: 6, gezahlt_am: null, datum: "2026-12-01", kennungen: ["x"], felder: {} },          // Spiel nicht geladen
    { id: 7, gezahlt_am: null, datum: "2026-12-09", kennungen: ["y"], felder: {} },          // nicht geladen, heute
    { id: 8, datum: "2026-12-01", kennungen: ["a"], felder: {} },                            // ohne Spalte (vor v54)
    { id: 9, gezahlt_am: null, datum: "2026-12-07", kennungen: ["a", "d"], felder: null },   // spaetestes Spiel zaehlt
    { id: 10, gezahlt_am: null, datum: "2026-12-01", kennungen: ["a", "x"], felder: {} },    // eines von zweien fehlt
    { id: 11, gezahlt_am: null, datum: "2026-12-01", kennungen: [], felder: {} },            // nennt kein Spiel
    { id: 12, gezahlt_am: null, datum: "2026-12-09", felder: {} },                           // nennt kein Spiel, heute
    { id: 13, gezahlt_am: null, datum: "2026-12-06", kennungen: ["a"], felder: { entfallen: "2026-12-07" } }  // entfällt (358)
  ], von, jetzt);
  // Bis Fassung 356 stand die 6 mit in der Liste: ein gestrichenes Spiel
  // machte die vorab geschriebene Rechnung am naechsten Tag "bezahlt"
  gleich(f.map(function (x) { return x.rg.id; }).join(","), "1,9,11", "nur vorbei, nicht zurueckgestellt, Spiel bekannt");
  gleich(f[0].datum, "2026-12-06", "Tag des Spiels");
  gleich(f[1].datum, "2026-12-07", "mehrere Spiele: das letzte");
  gleich(f[2].datum, "2026-12-01", "Rechnung ohne Spiel: Rechnungsdatum");
  pruefe(!P.rgBaubar({ felder: { offen_gehalten: true } }), "nur die Marke ist keine baubare Rechnung");
  pruefe(P.rgBaubar({ felder: { name: "EV", zeilen: [] } }), "mit Feldern baubar");
})();

// Fassung 353: Datenbank-Stand, Probe der Sicherung, Rechnungen nach Monat
(function () {
  console.log("\nDatenbank und Probe");
  var B = P.datenbankBefund;
  gleich(B(null, 81, 0), null, "nichts geladen: keine Zeile");
  gleich(B({ fehler: { message: "Failed to fetch" } }, 81, 0), null, "Netzfehler: keine Zeile");
  var f = B({ fehlt: true }, 81, 0);
  pruefe(f.offen && f.text === "Stand unbekannt, älter als v81: schema.sql einspielen", "Tabelle fehlt: vor v81", f.text);
  f = B({ fassung: 80 }, 81, 0);
  pruefe(f.offen && f.text === "auf v80, die App erwartet v81: schema.sql einspielen", "Rueckstand", f.text);
  f = B({ fassung: 81 }, 81, 0);
  pruefe(!f.offen && f.text === "auf v81, wie die App erwartet", "gleich", f.text);
  f = B({ fassung: 82 }, 81, 0);
  pruefe(!f.offen && /neuer als diese App/.test(f.text), "Datenbank voraus", f.text);
  f = B({ fassung: 81 }, 81, 2);
  pruefe(f.offen && /2 Funktionen warten auf ihre Spalte/.test(f.text), "Spalte fehlt trotz Stand", f.text);
  pruefe(B({ fassung: null }, 81, 0).offen, "Tabelle leer: unbekannt");

  var jetzt = new Date("2026-12-09T12:00:00Z"), Pb = P.probeBefund;
  // 1.70: Laeufe und Stand
  var Ll = function (max, q, gh) { var x = P.laufLage({ k: "x", max: max }, q, gh, jetzt); return x.art + "|" + x.text; };
  gleich(Ll(2, { zeit: "2026-12-09T11:50:00Z" }), "gut|vor 10 Min.", "Lauf im Takt");
  gleich(Ll(2, { zeit: "2026-12-09T09:00:00Z" }), "offen|zuletzt vor 3 Std.", "Lauf ausgeblieben");
  gleich(Ll(2, { zeit: "2026-12-09T11:50:00Z" }, { ergebnis: "failure", zeit: "2026-12-09T11:50:00Z" }), "offen|letzter Lauf gescheitert", "GitHub meldet rot");
  gleich(Ll(null, {}, { ergebnis: "success", zeit: "2026-11-09T12:00:00Z" }), "gut|vor 30 Tagen", "ohne Takt wird nichts alt");
  gleich(Ll(2, {}), "unklar|keine Auskunft", "keine Antwort ist nicht rot");
  gleich(Ll(2, { keine: true }, { ergebnis: "success", zeit: "2026-12-09T11:50:00Z" }), "unklar|noch kein Lauf", "leere Tabelle: noch kein Lauf");
  var Bl = P.berichteLage([
    { kennung: "a", beginn: "2026-12-01T18:00:00Z", url: "u", bericht_am: "2026-12-02T05:00:00Z", hat: "ENDSTAND" },
    { kennung: "b", beginn: "2026-12-01T18:00:00Z", url: "u", bericht_am: "2026-12-03T05:00:00Z", hat: null },
    { kennung: "c", beginn: "2026-12-01T18:00:00Z", url: "u", bericht_am: null, hat: null },
    { kennung: "d", beginn: "2026-12-08T18:00:00Z", url: "u", bericht_am: null, hat: null },
    { kennung: "e", beginn: "2026-03-01T18:00:00Z", url: "", bericht_am: null, hat: null },
    { kennung: null, beginn: "2026-12-01T18:00:00Z", url: "u", bericht_am: null }, { kennung: "f", beginn: "2026-12-20T18:00:00Z", url: "u", bericht_am: null }], jetzt);
  gleich([Bl.gesamt, Bl.voll, Bl.leer, Bl.offen, Bl.ohne, Bl.alt].join(), "5,1,1,2,1,1", "Berichte: geholt, leer, offen, ohne Link, ueberfaellig");
  gleich(Bl.zuletzt + " " + Object.keys(Bl.saisons).length, "2026-12-03T05:00:00Z 2", "Berichte: letzter Abruf, je Saison");
  gleich(Pb(null, jetzt), null, "Probe nicht geladen");
  pruefe(Pb([], jetzt).auskunft && !Pb([], jetzt).offen, "noch kein Lauf ist eine Auskunft");
  var g = Pb([{ zeitpunkt: "2026-12-06T05:00:00Z", ok: true, tabellen: 38, zeilen: 12345 }], jetzt);
  pruefe(!g.offen && g.text === "grün am 06.12.2026 · 38 Tabellen, 12.345 Zeilen", "gruen", g.text);
  var r = Pb([{ zeitpunkt: "2026-12-06T05:00:00Z", ok: false, befunde: ["Zurueckspielen: funktionen: duplicate key"] },
              { zeitpunkt: "2026-11-29T05:00:00Z", ok: false }, { zeitpunkt: "2026-11-22T05:00:00Z", ok: true }], jetzt);
  pruefe(r.offen && r.text === "rot seit 29.11.2026: Zurueckspielen: funktionen: duplicate key", "rot seit dem ersten roten Lauf", r.text);
  var alt = Pb([{ zeitpunkt: "2026-11-22T05:00:00Z", ok: true }], jetzt);
  pruefe(alt.offen && alt.text === "zuletzt grün am 22.11.2026, seitdem kein Lauf", "gruen, aber zu alt", alt.text);

  console.log("\nWer fehlt noch?");
  (function () {
    var jetzt2 = new Date("2026-12-09T12:00:00Z").getTime();
    function sp(tag, abgesagt) { return { beginn: "2026-12-" + tag + "T19:00:00+01:00", korrektur: abgesagt ? { abgesagt: true } : null }; }
    var personen = [
      { slug: "a", name: "Alt, Anna", spiele: [sp("20")] },
      { slug: "b", name: "Berg, Bo", spiele: [sp("12"), sp("14"), sp("02")] },
      { slug: "c", name: "Cohn, Cem", spiele: [sp("13")] },
      { slug: "d", name: "Dorn, Dana", spiele: [sp("11")] },
      { slug: "e", name: "Ende, Eva", spiele: [sp("01")] },
      { slug: "f", name: "Frei, Fin", spiele: [sp("15", true)] },
      { slug: "g", name: "Gut, Gil", spiele: [sp("16")] },
      { slug: "h", name: "Haupt, Hel", spiele: [sp("17")] }];
    var profile = [{ id: "1", slug: "c", freigeschaltet: false }, { id: "2", slug: "d", freigeschaltet: true },
      { id: "3", slug: "g", freigeschaltet: true }, { id: "4", slug: "h", admin: true }];
    var ein = [{ slug: "a", email: "anna@beispiel.de", freischalten: true }, { slug: "b", email: "x@beispiel.de", eingeloest_am: "2026-01-01" }];
    function arten(l) { return l.map(function (z) { return z.slug + ":" + (z.art || "da"); }).join(" "); }
    var l = P.fehltListe(personen, profile, ein, { 3: 2, 4: 1 }, jetzt2);
    gleich(arten(l), "d:push b:konto c:wartet g:da h:da a:eingeladen", "nur mit kommenden Spielen, das naechste zuerst; abgesagt und vorbei zaehlt nicht");
    gleich(l[1].spiele, 2, "kommende Spiele gezaehlt");
    gleich(arten(P.fehltListe(personen, profile, ein, null, jetzt2)), "d:da b:konto c:wartet g:da h:da a:eingeladen", "ohne v82 gilt niemand als ohne Push");
    gleich(P.fehltSatz(l), "1 ohne Konto, 1 eingeladen, 1 wartet, 1 ohne Push", "Satz fuer Was ansteht");
    pruefe(/^Hallo Anna,\n/.test(P.fehltText(l[5])) && P.fehltText(l[5]).indexOf("anna@beispiel.de, dann bist du sofort dabei") > 0, "Einladung nennt die Adresse", P.fehltText(l[5]));
    pruefe(/Push einschalten/.test(P.fehltText(l[0])) && !/Konto anlegen/.test(P.fehltText(l[0])), "ohne Push: anderer Text");
    pruefe(/Wähl dort deinen Namen/.test(P.fehltText(l[1])), "ohne Konto: Namen waehlen");

    // Fassung 357: angeschrieben am
    var tag = 86400000, fehlen = l.filter(function (z) { return z.art; });
    function reihe(v) { return P.fehltOrdnen(fehlen, v, jetzt2).map(function (z) { return z.slug; }).join(""); }
    gleich(reihe({}), "dbca", "ohne Vermerk wie bisher");
    gleich(reihe({ d: { am: jetzt2 - tag, art: "push" } }), "bcad", "frisch angeschrieben nach hinten");
    gleich(reihe({ d: { am: jetzt2 - 15 * tag, art: "push" } }), "dbca", "nach zwei Wochen wieder an seinem Platz");
    gleich(reihe({ d: { am: jetzt2 - tag, art: "konto" } }), "dbca", "anderer Grund: Vermerk gilt nicht");
    gleich(P.angeschriebenAm({ d: { am: 5, art: "push" } }, fehlen[0]), 5, "Vermerk gefunden");
    gleich(Object.keys(P.angeschriebenAufraeumen({
      d: { am: jetzt2 - tag, art: "push" }, g: { am: jetzt2 - tag, art: "konto" }, e: { am: jetzt2 - tag, art: "konto" },
      b: { am: jetzt2 - 200 * tag, art: "konto" }, a: null }, l, jetzt2)).join(), "d,e",
      "aufgeraeumt: erreichbar, uralt und leer weg; ohne kommende Spiele bleibt");
  })();

  console.log("\nRechnungen nach Monat");
  var m = P.rechnungMonate([
    { id: 1, datum: "2026-11-03", betrag: 40, gezahlt_am: "2026-11-05" },
    { id: 2, datum: "2026-12-01", betrag: 55.5, gezahlt_am: null, kennungen: [] },
    { id: 3, datum: "2026-11-20", betrag: 30, gezahlt_am: null, kennungen: [] },
    { id: 4, datum: "2026-12-07", betrag: 20, gezahlt_am: "2026-12-07" },
    { id: 6, datum: "2026-12-04", betrag: 20, gezahlt_am: null },
    { id: 5, datum: "", betrag: 10 }]);
  gleich(m.map(function (x) { return x.titel; }).join("|"), "Dezember 2026|November 2026|ohne Datum", "Monate, neueste zuerst");
  gleich(m[0].zeilen.map(function (x) { return x.id; }).join(","), "6,2,4", "Dezember: offen vor bezahlt, neueste zuerst");
  gleich(m[1].zeilen.map(function (x) { return x.id; }).join(","), "3,1", "November: offen zuerst");
  gleich(m[0].summe.toFixed(2), "95.50", "Monatssumme");
  gleich(m[0].bezahlt.toFixed(2), "20.00", "davon bezahlt (Strich unter der Summe)");
  gleich(m[1].bezahlt.toFixed(2), "40.00", "November: nur die bezahlte");
  gleich(P.rechnungMonate([]).length, 0, "leere Liste");
  // Fassung 354: welche Monate offen stehen
  var alt = P.rechnungMonate([
    { id: 11, datum: "2026-12-01", betrag: 10, gezahlt_am: "2026-12-02" },
    { id: 12, datum: "2026-11-01", betrag: 10, gezahlt_am: "2026-11-02" },
    { id: 13, datum: "2026-10-01", betrag: 10, gezahlt_am: "2026-10-02" },
    { id: 14, datum: "2026-09-01", betrag: 10, gezahlt_am: null, kennungen: [] },
    { id: 15, datum: "2026-08-01", betrag: 10, gezahlt_am: "2026-08-02" }]);
  gleich(alt.map(function (x, i) { return P.rechnungMonatAuf(x, i, null, false) ? "auf" : "zu"; }).join(","),
    "auf,auf,zu,auf,zu", "die beiden neuesten und der mit offener Rechnung sind auf");
  gleich(P.rechnungMonatAuf(alt[4], 4, [15], false), true, "angesprungene Rechnung klappt ihren Monat auf");
  gleich(P.rechnungMonatAuf(alt[2], 2, null, true), true, "beim Suchen ist alles auf");
})();


// ---------------------------------------------------------------------
// Vereine hinter Teamnamen (Fassung 285)
//
// Gemeldet: "Duesseldorf U15 ist zugehoerig zu DEG ev usw., auch
// Spielgemeinschaften von b und normalen Teams sind zusammen". Namen wie
// auf esrw.de (historie vom 23.09.).
abschnitt("Vereine");
grundstellung();
(function () {
  P.vereinAliaseSetzen({ aliase: { "EHC Essen": "EHC Essen Ruhr", "KEV 81": "Krefelder EV" },
                         keine_vereine: ["NRW", "Hessen", "NEV/BW"] });
  gleich(P.vereinHaupt("Düsseldorfer EG U15"), "Düsseldorfer EG", "U15 gehoert zum Verein");
  gleich(P.vereinHaupt("Krefelder EV 1b"), "Krefelder EV", "1b gehoert zum Verein");
  gleich(P.vereinHaupt("EHC Troisdorf 1c"), "EHC Troisdorf", "1c gehoert zum Verein");
  gleich(P.vereinHaupt("SpG ESV Grizzlys Bergkamen / ESC Rheine Young Cats"), "ESV Grizzlys Bergkamen",
    "Spielgemeinschaft: der erste Verein");
  gleich(P.vereinHaupt("SpG EHC Gelsenkirchen"), "EHC Gelsenkirchen", "SpG ohne Partner");
  gleich(P.vereinHaupt("SG Alt"), "SG Alt", "SG gehoert zum Vereinsnamen, nicht wegschneiden");
  gleich(P.vereinHaupt("Chiefs Leuwen Düsseldorf !!!"), "Chiefs Leuwen Düsseldorf", "Ausrufezeichen weg");
  gleich(P.vereinHaupt("ESC Rheine Young Cats"), "ESC Rheine Young Cats", "Vereinsname bleibt ganz");
  gleich(P.vereinKanon("EHC Essen"), "EHC Essen Ruhr", "Alias fuehrt zum Verein");
  gleich(P.vereinKanon("KEV 81 1b"), "Krefelder EV", "Alias auch mit Teamzusatz");
  var map = { "Düsseldorfer EG": { strasse: "Brehmstraße 27a" }, "KEC \"Die Haie\"": { strasse: "Gummersbacher Straße 4" },
              "EHC Essen Ruhr": { strasse: "Weidkamp 178" } };
  gleich((P.vereinAnschrift(map, "Düsseldorfer EG U15") || {}).strasse, "Brehmstraße 27a", "U15 findet die DEG-Anschrift");
  gleich((P.vereinAnschrift(map, "KEC „Die Haie“ 1c") || {}).strasse, "Gummersbacher Straße 4",
    "andere Anfuehrungszeichen, gleiche Anschrift");
  gleich((P.vereinAnschrift(map, "EHC Essen") || {}).strasse, "Weidkamp 178", "ueber den Alias");
  gleich(P.vereinAnschrift(map, "Neusser EV"), null, "unbekannter Verein: keine Anschrift");
  gleich(P.keinVerein("Finale", "U13 RLA"), true, "Finale ist kein Verein");
  gleich(P.keinVerein("Spiel um Platz 3", ""), true, "Spiel um Platz 3 ist kein Verein");
  gleich(P.keinVerein("NRW", "DA FS"), true, "Auswahl-Liga: kein Verein");
  gleich(P.keinVerein("Hessen", "U16"), true, "Landesauswahl aus der Liste");
  gleich(P.keinVerein("Herner EV 1b", "U17"), false, "normaler Verein");
  P.vereinAliaseSetzen(null);
})();


// Fassung 315: der Umweg stand als "ca. 0 km" da, sobald jemand fast auf
// der Strecke wohnte - auf ganze km gerundet, ohne Minuten.
console.log("\nMitfahren: Umweg");
gleich(P.umwegText({ km: 0.4, min: 1 }), "kaum Umweg (unter 1 km)", "unter einem km kein '0 km'");
gleich(P.umwegText({ umweg: 0 }), "kaum Umweg (unter 1 km)", "Schaetzung 0 ebenso");
gleich(P.umwegText({ km: 3.44, min: 4.6 }), "Umweg ca. 3,4 km · 5 Min.", "km mit Komma und Minuten");
gleich(P.umwegText({ km: 12.6, min: 11 }), "Umweg ca. 13 km · 11 Min.", "ab 10 km ganze Zahl");
gleich(P.umwegText({ km: 2, min: 0.2 }), "Umweg ca. 2 km · 1 Min.", "mindestens eine Minute");
var uw = P.umwegFuer([51.5, 7.4], [51.5, 7.401], [51.4, 7.0]);
pruefe(uw.umweg < 1 && uw.min >= 0, "fast auf der Strecke: Umweg unter 1 km", JSON.stringify(uw));
var uw2 = P.umwegFuer([51.5, 7.4], [51.6, 7.6], [51.4, 7.0]);
pruefe(uw2.umweg > 5 && uw2.min > 5, "abseits: Umweg und Minuten", JSON.stringify(uw2));
var fz = P.fahrZeiten({ treffpunkt: "2026-12-05T17:00:00+01:00" }, { ueber: { min: 47, beine: [{ min: 12 }, { min: 35 }] } });
pruefe(/^Losfahren ca\. \d\d:\d\d, Abholen ca\. \d\d:\d\d \(ohne Stau\)$/.test(fz), "Abfahrt und Abholen als Satz", fz);

// Fassung 334: Hallen-Vorschlag in der Pflege, Scanner-Modus, Belege-ZIP
console.log("\nPflege: Hallen-Vorschlag");
(function () {
  var namen = ["Eissporthalle Grefrath", "Eisstadion am Seilersee", "Halle Ost"];
  var adr = { "Eissporthalle Grefrath": "Stadionstr. 1, 47929 Grefrath", "Eisstadion am Seilersee": "Seilerseestr. 1, 58636 Iserlohn", "Halle Ost": "" };
  var heim = function (s) { return P.heimVereinVon(s); };
  var spiele = [
    { paarung: "Iserlohner EC U17 - EG Duesseldorf", halle: "Eisstadion am Seilersee", halle_erkannt: true },
    { paarung: "Iserlohner EC U17 - Krefeld", halle: "Eisstadion am Seilersee", halle_erkannt: true },
    { paarung: "Iserlohner EC - Herne", halle: "Halle Ost", halle_erkannt: true }
  ];
  var v = P.hallenVorschlag("Iserlohner EC U17", spiele, namen, adr, heim);
  gleich(v && v.halle, "Eisstadion am Seilersee", "gleicher Verein sonst dort");
  var v2 = P.hallenVorschlag("Iserlohner EC U15", spiele, namen, adr, heim);
  gleich(v2 && v2.halle, "Halle Ost", "Teamzusatz: der Verein dahinter zaehlt");
  var v3 = P.hallenVorschlag("Grefrather EC", [], namen, adr, heim);
  gleich(v3 && v3.halle, "Eissporthalle Grefrath", "Name: Grefrather ~ Grefrath");
  gleich(P.hallenVorschlag("EC", [], namen, adr, heim), null, "nur Fuellwoerter: kein Vorschlag");
  gleich(P.hallenVorschlag("Ostbeck", [], ["Halle Ostbecken", "Ostbecker Bad"], {}, heim), null, "zwei gleich gute: kein Vorschlag");
  gleich(P.hallenVorschlag("", spiele, namen, adr, heim), null, "leer");
  var fremd = [{ paarung: "Iserlohner EC - X", halle: "Nicht in der Liste", halle_erkannt: true }];
  gleich(JSON.stringify(P.hallenVorschlag("Iserlohner EC", fremd, namen, adr, heim)), JSON.stringify({ halle: "Eisstadion am Seilersee", grund: "Name passt" }),
    "Halle ausserhalb der Auswahl zaehlt nicht - dann der Ort aus der Anschrift");
  pruefe(P.nameWoerter("TuS Probe 1b U15 e.V.").join(",") === "probe", "Fuellwoerter, Zusaetze und Zahlen fallen weg", P.nameWoerter("TuS Probe 1b U15 e.V.").join(","));
})();

console.log("\nScanner-Modus");
(function () {
  gleich(P.scanTon(200, 200), 255, "so hell wie die Umgebung: weiss");
  gleich(P.scanTon(60, 200), 0, "deutlich dunkler: schwarz");
  gleich(P.scanTon(120, 120), 255, "Papier im Schatten bleibt weiss");
  var mitte = P.scanTon(140, 200);
  pruefe(mitte > 0 && mitte < 255, "blasser Druck wird grau, nicht weg", String(mitte));
  gleich(JSON.stringify(P.laengsterLauf([0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1], 1)), "[1,6]", "Luecke von 1 ueberbrueckt, von 3 nicht");
  gleich(P.laengsterLauf([0, 0, 0], 2), null, "nichts an");
  // Papier (220) mit Schriftzeilen (50) auf dunklem Tisch (60), 100 x 80
  var B = 100, H = 80, g = new Uint8Array(B * H);
  for (var y = 0; y < H; y++) for (var x = 0; x < B; x++) {
    var papier = x >= 20 && x < 70 && y >= 10 && y < 70;
    g[y * B + x] = papier ? ((y % 6 === 0 && x > 25 && x < 60) ? 50 : 220) : 60;
  }
  var r = P.scanRahmen(g, B, H);
  pruefe(r && r.x >= 18 && r.x <= 20 && r.y >= 8 && r.y <= 10 && r.x + r.b >= 70 && r.x + r.b <= 72 && r.y + r.h >= 70 && r.y + r.h <= 72,
    "Papier gefunden, Schriftzeilen zerreissen es nicht", JSON.stringify(r));
  var gleichmaessig = new Uint8Array(B * H); for (var i = 0; i < gleichmaessig.length; i++) gleichmaessig[i] = 200 + (i % 3);
  gleich(P.scanRahmen(gleichmaessig, B, H), null, "kein Kontrast: nicht schneiden");
  var voll = new Uint8Array(B * H); for (var j = 0; j < voll.length; j++) voll[j] = (j % B) < 2 ? 40 : 230;
  gleich(P.scanRahmen(voll, B, H), null, "Papier fuellt das Bild: nicht schneiden");
})();

console.log("\nBelege mit Art und Betrag");
(function () {
  gleich(P.belegDateiname("Parken", 4.5, "Scan 2026-12-23 11-08.jpg"), "Parken_4-50_EUR.jpg", "Art und Betrag im Namen");
  gleich(P.belegDateiname("", 12, "IMG.PDF"), "Beleg_12-00_EUR.pdf", "nur Betrag");
  gleich(P.belegDateiname("Maut", null, "a.jpg"), "Maut.jpg", "nur Art");
  gleich(P.belegDateiname("", null, "IMG_2041.jpg"), "IMG_2041.jpg", "nichts angegeben: Name bleibt");
  gleich(P.belegName("u/spiel/1733412345_Parken_4-50_EUR.jpg"), "Parken 4,50 €", "zurueck gelesen");
  gleich(P.belegName("u/spiel/1733412345_Parken_4-50_EUR-scan.jpg"), "Parken 4,50 €", "auch nach dem Scanner-Modus");
  gleich(P.belegName("u/spiel/1733412345_Beleg_1250-00_EUR.pdf"), "Beleg 1250,00 €", "PDF ohne Art");
  gleich(P.belegName("u/spiel/1733412345_Maut.jpg"), "Maut", "Art allein");
  gleich(P.belegName("u/spiel/1733412345_IMG_2041.jpg"), "IMG_2041.jpg", "alte Namen bleiben");
  pruefe(P.dateiIstBild({ titel: "Parken 4,50 €", pfad: "u/spiel/1733412345_Parken_4-50_EUR.jpg" }), "Beleg mit Betrag ist ein Bild (2.00: fehlte in der Mappe)");
  pruefe(!P.dateiIstBild({ titel: "Parken 4,50 €", pfad: "u/spiel/1733412345_Parken_4-50_EUR.pdf" }), "als PDF nicht");
  var lang = P.sichererName(new Array(100).join("x") + ".jpeg");
  gleich(lang.length + "|" + lang.slice(-5), "80|.jpeg", "langer Dateiname behaelt die Endung");
  gleich(P.sichererName("Spielbericht 24.10.pdf"), "Spielbericht_24.10.pdf", "Leerzeichen im Dateinamen");
  var hw = { text: "Parken hinten", gilt_bis: "2026-12-31" };
  gleich(JSON.stringify(P.hinweisAenderung(hw, " Parken vorne ", undefined)), '{"text":"Parken vorne"}', "Hinweis: ohne Datumsfeld bleibt das Datum");
  gleich(JSON.stringify(P.hinweisAenderung(hw, "Parken hinten", "")), '{"gilt_bis":null}', "Hinweis: leeres Datum heisst ohne Ende");
  gleich(JSON.stringify(P.hinweisAenderung(hw, "Parken hinten", "2026-12-31")), "{}", "Hinweis: nichts geaendert");
  gleich(P.hinweisAenderung(hw, "  ", ""), null, "Hinweis: leer geht nicht");
  // 2.03: Stimmt noch, Symbole, Seiten ordnen
  var heute = new Date("2027-06-01T12:00:00Z"), alt = { angelegt: "2025-01-01T10:00:00Z" };
  gleich(P.hinweisStand(alt, [], "ich", heute).text, "Über ein Jahr alt. Stimmt das noch?", "alter Hinweis faellt auf");
  gleich(P.hinweisStand({ angelegt: "2027-05-01T10:00:00Z" }, [], "ich", heute).text, "", "neuer Hinweis ohne Bestaetigung sagt nichts");
  gleich(P.hinweisStand({ angelegt: "2025-01-01T10:00:00Z", geaendert: "2027-05-01T10:00:00Z" }, [], "ich", heute).alt, false, "neulich geaendert ist nicht alt");
  var st = P.hinweisStand(alt, [{ user_id: "du", am: "2027-05-20T10:00:00Z" }, { user_id: "ich", am: "2027-03-01T10:00:00Z" }], "ich", heute);
  gleich(st.text, "Stimmt laut 2 Personen, zuletzt am 20.5.2027", "Zahl und letztes Datum");
  gleich([st.alt, st.frisch].join(), "false,false", "meine von Maerz darf ich erneuern");
  gleich(P.hinweisStand(alt, [{ user_id: "ich", am: "2027-05-20T10:00:00Z" }], "ich", heute).frisch, true, "eben bestaetigt");
  function th(t) { return P.hinweisThemen(t).map(function (x) { return x[0]; }).join(); }
  gleich(th("Parken hinter der Halle, Eingang links"), "Parken,Eingang", "zwei Themen");
  gleich(th("Parkplätze knapp"), "Parken", "Mehrzahl");
  gleich(th("Am Revierpark, Schlüssel beim Eismeister in Essen"), "Schlüssel", "Revierpark ist kein Parkplatz, Essen kein Essen");
  gleich(th("Umkleiden im Keller, Hintertür nehmen"), "Eingang,Kabine", "Umkleide und Hintertuer");
  gleich(th("Eis ist weich, dafür kalt"), "", "sonst nichts");
  gleich(P.seiteSchieben([1, 2, 3], 2, -1).join(), "1,3,2", "Seite hoch");
  gleich(P.seiteSchieben([1, 2, 3], 0, -1).join(), "1,2,3", "am Rand bleibt sie");
  gleich(P.belegName("u/spiel/1733412345_Quittung.jpg"), "Quittung.jpg", "ein Wort, das keine Art ist, bleibt");
})();

console.log("\nBelege als ZIP");
(function () {
  var bytes = []; for (var i = 0; i < 9; i++) bytes.push(49 + i);
  gleich(P.crc32(new Uint8Array(bytes)), 0xCBF43926, "CRC32 von 123456789");
  var n = P.zipNamen();
  gleich(n("2026-11-25 VfL Eins - SC Zwei - parkticket.jpg"), "2026-11-25 VfL Eins - SC Zwei - parkticket.jpg", "Name bleibt");
  gleich(n("2026-11-25 VfL Eins - SC Zwei - parkticket.jpg"), "2026-11-25 VfL Eins - SC Zwei - parkticket (2).jpg", "doppelt: (2) vor der Endung");
  gleich(n("2026-11-25 A/B: Halle? - quittung.pdf"), "2026-11-25 A-B- Halle- - quittung.pdf", "verbotene Zeichen ersetzt");
  gleich(n("ohne endung"), "ohne endung", "ohne Endung");
})();

console.log("\nSpielmappe");
(function () {
  var notizen = [
    { kennung: "a", text: "Strafe 2+10 gegen Nr. 7", beginn: "2026-11-01T18:00:00", paarung: "VfL Eins - SC Zwei" },
    { kennung: "b", text: "   ", beginn: "2026-11-05T18:00:00", paarung: "Leer - Notiz" }];
  var dateien = [
    { quelle: "belege", kennung: "a", titel: "parkticket.jpg", pfad: "u/a/1_parkticket.jpg", art: "Beleg" },
    { quelle: "dokumente", kennung: "c", titel: "Spielbericht.pdf", pfad: "u/c/2_Spielbericht.pdf", art: "Spielbericht",
      beginn: "2026-11-20T18:00:00", paarung: "EV Drei - ESC Vier" },
    { quelle: "dokumente", kennung: "c", titel: "Foto Bande.jpg", pfad: "u/c/3_Foto_Bande.jpg", art: "Dokument" }];
  var spiele = [{ kennung: "a", beginn: "2026-11-01T18:00:00", paarung: "VfL Eins - SC Zwei", liga: "Senioren RLW", halle: "Eissporthalle Iserlohn" }];
  var e = P.mappeEintraege(notizen, dateien, spiele);
  gleich(e.length, 2, "leere Notiz gibt keinen Eintrag");
  gleich(e.map(function (x) { return x.kennung; }).join(","), "c,a", "neueste zuerst");
  gleich(e[1].liga, "Senioren RLW", "Liga aus der Spielliste");
  gleich(e[1].halle, "Eissporthalle Iserlohn", "Halle aus der Spielliste");
  gleich(e[0].paarung, "EV Drei - ESC Vier", "Paarung aus der Datei, wenn das Spiel fehlt");
  gleich(JSON.stringify(P.mappeZahlen(e[1])), JSON.stringify({ fotos: 0, dokumente: 0, belege: 1 }), "Belegfoto zaehlt als Beleg, nicht als Foto");
  gleich(JSON.stringify(P.mappeZahlen(e[0])), JSON.stringify({ fotos: 1, dokumente: 1, belege: 0 }), "Foto und PDF getrennt gezaehlt");
  gleich(P.mappePasst(e[1], "notiz", ""), true, "Filter Notiz: mit Notiz");
  gleich(P.mappePasst(e[0], "notiz", ""), false, "Filter Notiz: ohne Notiz");
  gleich(P.mappePasst(e[1], "fotos", ""), false, "Filter Fotos: nur Beleg");
  gleich(P.mappePasst(e[0], "dokumente", ""), true, "Filter Dokumente");
  gleich(P.mappePasst(e[1], "belege", ""), true, "Filter Belege");
  gleich(P.mappePasst(e[1], "alle", "iserlohn strafe"), true, "Suche: Woerter aus Halle und Notiz");
  gleich(P.mappePasst(e[0], "alle", "BERICHT"), true, "Suche: Dateiname, gross/klein egal");
  gleich(P.mappePasst(e[0], "alle", "bericht iserlohn"), false, "Suche: jedes Wort muss passen");
  // Markierte Spiele: auch ohne Inhalt in der Liste, Filter "Markiert"
  var m = P.mappeEintraege(notizen, dateien, spiele, { d: { beginn: "2026-11-10T18:00:00", paarung: "Nur - Stern" }, a: { beginn: "2026-11-01T18:00:00" } });
  gleich(m.length, 3, "Markiert ohne Inhalt gibt einen Eintrag");
  gleich(m.map(function (x) { return x.kennung; }).join(","), "c,d,a", "Markiertes Spiel nach Datum einsortiert");
  gleich(m[1].paarung, "Nur - Stern", "Paarung aus der Markierung");
  gleich(P.mappePasst(m[1], "markiert", ""), true, "Filter Markiert: markiert");
  gleich(P.mappePasst(m[0], "markiert", ""), false, "Filter Markiert: nicht markiert");
  gleich(P.mappePasst(m[2], "markiert", "") && P.mappePasst(m[2], "belege", ""), true, "Markiert und mit Beleg: beide Filter");
  gleich(m[2].notiz, "Strafe 2+10 gegen Nr. 7", "Markierung laesst die Notiz stehen");
})();

console.log("\nDokumentenscanner");
require(path.join(WURZEL, "docs", "scan.js"));
(function () {
  var S = window.Scan.pruefstand, x, y;
  // Entzerren mit dem ganzen Bild als Viereck veraendert nichts
  var src = new Uint8ClampedArray(4 * 4 * 4);
  for (var i = 0; i < 16; i++) { src[i * 4] = i * 15; src[i * 4 + 1] = 255 - i * 15; src[i * 4 + 2] = 100; src[i * 4 + 3] = 255; }
  var aus = S.entzerren(src, 4, 4, [[0, 0], [4, 0], [4, 4], [0, 4]], 4, 4);
  var gleichBild = true;
  for (i = 0; i < src.length; i++) if (Math.abs(aus[i] - src[i]) > 1) gleichBild = false;
  pruefe(gleichBild, "Entzerren: ganzes Bild bleibt gleich");

  // Filter Dokument: Papier wird weiss, auch im Schatten; Schrift schwarz
  var B = 48, d = new Uint8ClampedArray(B * B * 4);
  for (y = 0; y < B; y++) for (x = 0; x < B; x++) { var v = x < 24 ? 200 : 120, o = (y * B + x) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; }
  [[6, 30], [42, 30], [43, 30]].forEach(function (t) { var o = (t[1] * B + t[0]) * 4; d[o] = d[o + 1] = d[o + 2] = 40; });
  S.filtern(d, B, B, "dokument");
  gleich(d[(20 * B + 6) * 4], 255, "Dokument: helles Papier weiss");
  gleich(d[(20 * B + 40) * 4], 255, "Dokument: Papier im Schatten weiss");
  gleich(d[(30 * B + 42) * 4], 0, "Dokument: Schrift im Schatten schwarz");
  gleich(d[(30 * B + 6) * 4], 0, "Dokument: Schrift im Hellen schwarz");
  var o2 = new Uint8ClampedArray([10, 20, 30, 255]);
  S.filtern(o2, 1, 1, "original");
  gleich(Array.prototype.join.call(o2, ","), "10,20,30,255", "Original: unveraendert");
  // Ausrichtung: linksbuendige Zeilen, dann um 90/180/270 Grad gedreht
  function textseite(laengen, buendig) {
    var B = 300, H = 400, g = new Uint8Array(B * H).fill(245);
    laengen.forEach(function (lg, i) {
      var y0 = 40 + i * 22, x0 = buendig === "rechts" ? 270 - lg : 30;
      for (var yy = y0; yy < y0 + 8; yy++) for (var xx = x0; xx < x0 + lg; xx++) if ((xx >> 2) % 3) g[yy * B + xx] = 20;
    });
    return { g: g, b: B, h: H };
  }
  function rechtsrum(s) {       // 90 Grad im Uhrzeigersinn
    var n = new Uint8Array(s.g.length);
    for (var yy = 0; yy < s.h; yy++) for (var xx = 0; xx < s.b; xx++) n[xx * s.h + (s.h - 1 - yy)] = s.g[yy * s.b + xx];
    return { g: n, b: s.h, h: s.b };
  }
  var zeilenL = [240, 180, 230, 120, 210, 160, 240, 90, 200, 150, 220, 130];
  var gerade = textseite(zeilenL), r1 = rechtsrum(gerade), r2 = rechtsrum(r1), r3 = rechtsrum(r2);
  gleich(S.ausrichtung(gerade.g, gerade.b, gerade.h), 0, "Ausrichtung: aufrecht bleibt");
  gleich(S.ausrichtung(r1.g, r1.b, r1.h), 3, "Ausrichtung: rechts gekippt -> dreimal drehen");
  gleich(S.ausrichtung(r2.g, r2.b, r2.h), 2, "Ausrichtung: auf dem Kopf -> zweimal");
  gleich(S.ausrichtung(r3.g, r3.b, r3.h), 1, "Ausrichtung: links gekippt -> einmal");
  var block = textseite(zeilenL.map(function () { return 240; }));
  gleich(S.ausrichtung(block.g, block.b, block.h), 0, "Ausrichtung: Blocksatz bleibt, wie er ist");
  gleich(S.ausrichtung(new Uint8Array(300 * 400).fill(245), 300, 400), 0, "Ausrichtung: leere Seite bleibt");
  var wenig = textseite([200, 150]);
  gleich(S.ausrichtung(wenig.g, wenig.b, wenig.h), 0, "Ausrichtung: zwei Zeilen reichen nicht");
})();

// Fassung 339: ein Spiel rechnet nach den Saetzen seiner Saison (v74)
console.log("\nGebühren je Saison");
(function () {
  grundstellung({ gebuehren: JSON.parse(JSON.stringify(GEBUEHREN)) });
  P.setze({ gebuehrenZeilen: [
    { pfad: "senioren.RL.HSR", wert: 170, saison: "2027/28" },
    { pfad: "senioren.RL.LSR", wert: 115, saison: "2026/27" }] });
  function satz(rolle, beginn) { return P.grundgebuehr(spiel({ liga: "Senioren RLW", rolle: rolle, system: 3, beginn: beginn })); }
  gleich(satz("HSR", "2026-10-20T19:30:00"), 160, "2026/27: HSR nach der Datei");
  gleich(satz("LSR", "2026-10-20T19:30:00"), 115, "2026/27: LSR nach seiner Zeile");
  gleich(satz("HSR", "2027-09-12T19:30:00"), 170, "2027/28: HSR nach der Zeile von 2027/28");
  gleich(satz("LSR", "2027-09-12T19:30:00"), 110, "2027/28: LSR-Zeile von 2026/27 gilt nicht");
  gleich(satz("LSR", "2025-11-02T19:30:00"), 110, "2025/26 ohne Zeilen: Datei");
  gleich(satz("LSR", "2026-10-20T19:30:00"), 115, "nach einem anderen Spiel wieder die eigene Saison");
  P.setze({ gebuehrenZeilen: [{ pfad: "senioren.RL.LSR", wert: 120 }] });
  gleich(satz("LSR", "2027-09-12T19:30:00"), 120, "Zeile ohne Saison (vor v74) gilt ueberall");
  grundstellung();
})();

// Fassung 340: "Was ansteht" meldete drei Vereine ohne Anschrift, die unter
// "Vereinsanschriften" eine hatten - gezaehlt ohne die Aliase
console.log("\nVereine ohne Anschrift");
(function () {
  grundstellung({ ctx: { daten: { spiele: [
    { paarung: "EHC Essen U15 - Krefelder EV", liga: "U15" },
    { paarung: "Duesseldorfer EG 1b - Neusser EV", liga: "U17" },
    { paarung: "Neuer Verein - Krefelder EV", liga: "U13" },
    { paarung: "NRW Auswahl - Hessen", liga: "DA" }] } } });
  P.vereinAliaseSetzen({ aliase: { "EHC Essen": "EHC Essen Ruhr" }, vereine: [] });
  var fehlt = P.vereineOhneAnschrift({ "EHC Essen Ruhr": { strasse: "Weg 1" }, "Duesseldorfer EG": { strasse: "Str 2" } });
  gleich(Object.keys(fehlt).join(), "Neuer Verein", "nur der Verein ohne Anschrift, Alias und Teamzusatz aufgeloest");
  P.vereinAliaseSetzen(null);
  grundstellung();
})();

console.log("\nMail: Tippfehler in der Domain");
(function () {
  gleich(P.mailVorschlag("max@gmial.com"), "max@gmail.com", "gmial.com -> gmail.com (Dreher)");
  gleich(P.mailVorschlag("max@web.dee"), "max@web.de", "web.dee -> web.de");
  gleich(P.mailVorschlag("Max@GMX.de"), null, "bekannte Domain bleibt");
  gleich(P.mailVorschlag("max@firma.de"), null, "fremde Firmendomain bleibt");
  gleich(P.mailVorschlag("max.gmail.com"), null, "ohne @ kein Vorschlag");
  gleich(P.mailVorschlag("max@t-onlin.de"), "max@t-online.de", "t-onlin.de -> t-online.de");
})();

console.log("\nSaisonwechsel: übernehmen");
(function () {
  var d = {
    gebuehren: [{ saison: "2026/27", pfad: "senioren.RL.LSR", wert: 115, von: "Betreiber" },
                { saison: "2026/27", pfad: "senioren.RL.HSR", wert: 165, von: "Betreiber" },
                { saison: "2027/28", pfad: "senioren.RL.HSR", wert: 170, von: "Betreiber" }],
    posten: [{ pfad: "senioren.RL.HSR", datei: 160 }, { pfad: "senioren.RL.LSR", datei: 110 }, { pfad: "frauen.SR", datei: 60 }],
    stand: "Saison 2026/27",
    staerken: [{ saison: "2026/27", liga: "U13", feldspieler: "8" }, { saison: "2026/27", liga: "U15", feldspieler: "9" },
               { saison: "2027/28", liga: "U15", feldspieler: "10" }],
    einsatz: [{ saison: "2026/27", was: "U15 in U13", saison_a: "Junger Jahrgang", saison_b: null },
              { saison: "2026/27", was: "U17 in U15", saison_a: "alt", saison_b: "neu" }],
    zeiten: [{ saison: "2026/27", liga: "RLW", spielzeit: "3 x 20" }], zeit: "T" };
  var p = P.saisonUebernahme("2026/27", "2027/28", d);
  gleich(p.gebuehrenAlt.map(function (z) { return z.pfad + "=" + z.wert + "/" + z.saison + "/" + z.von; }).join(), "frauen.SR=60/2026/27/Saisonwechsel",
    "alte Saison eingefroren, nur wo sie keine eigene Zeile hat");
  gleich(p.gebuehrenNeu.map(function (z) { return z.pfad + "=" + z.wert + "/" + z.saison; }).join(), "senioren.RL.LSR=115/2027/28",
    "Abweichung uebernommen, schon eingetragener Satz der neuen Saison bleibt");
  gleich(p.staerken.map(function (z) { return z.liga + "/" + z.saison; }).join(), "U13/2027/28", "Staerken: U15 hat 2027/28 schon");
  gleich(p.einsatz.map(function (z) { return z.was + ":" + z.saison_a; }).join(), "U15 in U13:null,U17 in U15:neu",
    "Einsatzklassen: was angekuendigt war, gilt jetzt");
  gleich(p.zeiten.length === 1 && p.zeiten[0].saison, "2027/28", "Spielzeiten kopiert");
  var neuDatei = P.saisonUebernahme("2026/27", "2027/28", Object.assign({}, d, { stand: "Saison 2027/28" }));
  gleich(neuDatei.einfrieren + "/" + neuDatei.gebuehrenAlt.length, "false/0", "Datei schon neu: alte Saison nicht mit falschen Werten einfrieren");
  var zweit = P.saisonUebernahme("2026/27", "2027/28", Object.assign({}, d, {
    gebuehren: d.gebuehren.concat([{ saison: "2026/27", pfad: "frauen.SR", wert: 60, von: "Saisonwechsel" }]) }));
  gleich(zweit.gebuehrenAlt.length + "/" + zweit.gebuehrenNeu.length, "0/1", "zweimal uebernehmen: eingefrorene Zeile wird nicht kopiert");
  var alt = P.saisonUebernahme("2026/27", "2027/28", { gebuehren: [{ pfad: "x", wert: 1 }], posten: [], einsatz: [{ was: "U15 in U13" }], zeiten: [{ liga: "RLW" }] });
  gleich(alt.gebuehren + "/" + alt.einsatz + "/" + alt.zeiten, "null/null/null", "ohne v74/v75: nichts anfassen");
  gleich(P.saisonVerschieben("2026/27", 1) + " " + P.saisonVerschieben("2000/01", -1), "2027/28 1999/00", "Saison verschieben");
})();

console.log("\nScan als PDF: ganze Seiten");
(function () {
  // Kleinster JPEG-Kopf: SOF0 mit 200 x 100 Pixeln
  var jpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 0x08, 0x00, 0x64, 0x00, 0xC8, 0x03, 1, 2, 3, 4, 0xFF, 0xD9]);
  var echt = global.Blob, teile = null;
  global.Blob = function (t) { teile = t; };
  try { window.Rechnung.blatt([], null, [{ jpeg: jpeg, ganz: true }, { jpeg: jpeg, ganz: true }]); } finally { global.Blob = echt; }
  var text = Buffer.from(teile[0]).toString("latin1");
  gleich((text.match(/\/Type \/Page /g) || []).length, 2, "zwei Scans, zwei Seiten - keine leere Textseite davor");
  pruefe(text.indexOf("/MediaBox [0 0 595.28 297.64]") >= 0, "Seite so hoch wie das Bild (A4-breit)");
  pruefe(text.indexOf("Seite 1 von") < 0, "keine Fusszeile auf Scanseiten");
  // 2.01: Seite nachreichen liest die Seiten wieder heraus
  var R = window.Rechnung, zweites = new Uint8Array([].slice.call(jpeg).concat([].slice.call(Buffer.from("\nendstream\nendobj\nxref\n"))));
  function pdf(zeilen, bilder) { teile = null; global.Blob = function (t) { teile = t; }; try { R.blatt(zeilen, null, bilder); } finally { global.Blob = echt; } return teile[0]; }
  var raus = R.scanSeiten(pdf([], [{ jpeg: jpeg, ganz: true }, { jpeg: zweites, ganz: true }]));
  gleich(raus && raus.length, 2, "Nachreichen: beide Seiten gefunden");
  pruefe(raus && Buffer.compare(Buffer.from(raus[0]), Buffer.from(jpeg)) === 0 && Buffer.compare(Buffer.from(raus[1]), Buffer.from(zweites)) === 0,
    "Nachreichen: Byte fuer Byte gleich, auch wenn im Bild PDF-Woerter stehen");
  gleich(R.scanSeiten(pdf([{ links: "Text" }], [{ jpeg: jpeg, ganz: true }])), null, "Nachreichen: ein Blatt mit Text ist kein Scan");
  gleich(R.scanSeiten(pdf([], [{ jpeg: jpeg, titel: "Foto" }])), null, "Nachreichen: ein Bild mit Titel auch nicht");
  gleich(R.scanSeiten(Buffer.from("%PDF-1.7\n1 0 obj\n<< >>\nendobj\n")), null, "Nachreichen: fremdes PDF");
  gleich(R.scanSeiten(pdf([], [{ jpeg: jpeg, ganz: true }]).slice(0, 300)), null, "Nachreichen: abgeschnittene Datei");
})();

(function () {
  console.log("\nAbmelden raeumt das Geraet (1.78)");
  var da = ["tresor", "mg_rechnung", "mg_einsaetze_cache", "bilder", "mg_queue", "mg_entwuerfe", "thema", "frueher", "geraet-konto", "sb-x-auth-token", "mock_session", "neuer-schluessel"];
  pruefe(P.geraetSchluessel(da, false).join() === "tresor,mg_rechnung,mg_einsaetze_cache,bilder", "abmelden: Persoenliches weg, Ungespeichertes bleibt", P.geraetSchluessel(da, false).join());
  pruefe(P.geraetSchluessel(da, true).join() === "tresor,mg_rechnung,mg_einsaetze_cache,bilder,mg_queue,mg_entwuerfe,frueher,neuer-schluessel",
    "anderes Konto: alles weg bis auf Geraet und Anmeldung", P.geraetSchluessel(da, true).join());
  // Version 2.07: Fehler vom Server auf Deutsch, schema.sql nur fuer Admins
  P.setze({ profil: { id: "u1" } });
  var schema = { message: "Could not find the table 'public.x' in the schema cache" };
  gleich(P.fehlerText(schema), "Dieser Teil ist auf dem Server noch nicht eingerichtet.", "Fehlertext: Mitglied liest nichts von schema.sql");
  P.setze({ profil: { id: "u1", admin: true } });
  pruefe(/schema\.sql/.test(P.fehlerText(schema)), "Fehlertext: Admin schon");
  P.setze({ profil: { id: "u1" } });
  pruefe(/Keine Verbindung/.test(P.fehlerText({ message: "TypeError: Failed to fetch" })) && /Keine Verbindung/.test(P.fehlerText({ message: "Load failed" })), "Fehlertext: ohne Netz");
  pruefe(/abgelaufen/.test(P.fehlerText({ message: "JWT expired" })), "Fehlertext: Anmeldung abgelaufen");
  gleich(P.fehlerText({ message: 'new row violates row-level security policy for table "x"' }), "Dafür fehlt dir das Recht.", "Fehlertext: verboten");
  pruefe(/E-Mail oder Passwort/.test(P.fehlerText({ message: "Invalid login credentials" })), "Fehlertext: Anmeldung wie bisher");
  // Version 2.18: Marke in der Kollegenliste, gezaehlt werden Kalendertage
  var jetzt218 = new Date(2027, 0, 1, 22, 0).getTime();
  gleich([new Date(2027, 0, 1, 23, 0), new Date(2027, 0, 2, 9, 0), new Date(2027, 0, 9, 14, 0)].map(function (d) { var r = P.zusammenText(d.getTime(), jetzt218); return r.text + "/" + r.bald; }).join(" | "),
    "heute/true | morgen/true | Sa. 09.01./false", "Kollegen: wann das naechste Spiel zusammen ist");
  // Version 2.20: Stichwort in die Notiz, Uhrzeit nur rund ums Spiel
  var b220 = new Date(2027, 0, 9, 19, 30).toISOString();
  gleich(P.scanName("Spielbericht scannen", "EC Alt - EV Neu", "2027-01-09T19:30:00"), "Spielbericht EC Alt - EV Neu, 09.01.2027", "Scan: heisst nach dem Spiel");
  gleich(P.scanName("Sonstiges scannen", "EC A/B: x – Y", "2027-01-09T19:30:00"), "Dokument EC A B x – Y, 09.01.2027", "Scan: keine Zeichen, die Dateinamen nicht vertragen");
  gleich(P.scanName("Beleg scannen", "A - B", "2027-01-09T19:30:00"), "", "Scan: ein Beleg behaelt seinen Namen");
  gleich(P.scanName("Spielbericht scannen", "", null), "", "Scan: ohne Spiel wie bisher");
  gleich(P.notizMit("", "Protest: ", b220, new Date(2027, 0, 9, 20, 5)), "20:05 Protest: ", "Notiz: Stichwort mit Uhrzeit");
  gleich(P.notizMit("Gutes Spiel \n", "Matchstrafe Nr. ", b220, new Date(2027, 0, 9, 21, 7)), "Gutes Spiel\n21:07 Matchstrafe Nr. ", "Notiz: neue Zeile, was da steht, bleibt");
  gleich([new Date(2027, 0, 10, 9, 0), new Date(2027, 0, 9, 18, 0)].map(function (j) { return P.notizMit("", "Lernpunkt: ", b220, j); }).join("|"), "Lernpunkt: |Lernpunkt: ", "Notiz: am Tag danach und lange vorher ohne Uhrzeit");
  // Version 1.82: im Januar und Februar geht es um das Jahr davor
  pruefe(P.mappeJahr(new Date(2027, 0, 1)) === 2026 && P.mappeJahr(new Date(2027, 1, 28)) === 2026, "Jahresmappe: Anfang des Jahres das Vorjahr");
  pruefe(P.mappeJahr(new Date(2027, 2, 1)) === null && P.mappeJahr(new Date(2026, 11, 31)) === null, "Jahresmappe: sonst keine Erinnerung");
  pruefe(["Gewähr", "private", "Steuerberatung"].every(function (w) { return P.MAPPE_HINWEISE.some(function (x) { return x[0].indexOf(w) >= 0; }); }), "Jahresmappe: alle drei Hinweise");
})();

console.log("\n----------------------------------------------------------");
  if (fehler.length) {
    console.log(fehler.length + " Pruefung" + (fehler.length === 1 ? "" : "en") + " fehlgeschlagen:");
    fehler.forEach(function (f) { console.log("  - " + f); });
    process.exit(1);
  }
  console.log("Alle Pruefungen bestanden.");
});
