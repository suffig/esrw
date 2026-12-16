/* Der Teil des Saisonwechsel-Trockenlaufs, den die App selbst rechnet
 * (seit Version 1.55). Aufgerufen von saison_probe.py: Saetze und Staerken
 * kommen als JSON herein, die Ergebnisse gehen als eine Zeile JSON hinaus.
 * Gerechnet wird mit denselben Funktionen wie unter Admin -> Saisonwechsel,
 * geschrieben wird nichts. */
"use strict";
var fs = require("fs"), path = require("path");
var WURZEL = path.dirname(__dirname);
var log = console.log; console.log = function () {};
require(path.join(__dirname, "attrappe_browser.js"));
["app.js", "mitglieder.js", "admin.js"].forEach(function (d) { require(path.join(WURZEL, "docs", d)); });
var APP = window.ESRW.pruefstand, ADMIN = window.AdminTeil(window.Mitglieder.pruefstand.adminKern()).pruefstand;

var ein = JSON.parse(fs.readFileSync(0, "utf-8")), von = ein.von, nach = ein.nach, T = ein.tabellen, raus = [];
function pruefe(ok, was, mehr) { raus.push({ was: was, ok: !!ok, mehr: ok ? "" : String(mehr === undefined ? "" : mehr) }); }
var ordnung = JSON.parse(fs.readFileSync(path.join(WURZEL, "docs", "gebuehren.json"), "utf-8"));

function plan(t) {
  return ADMIN.saisonUebernahme(von, nach, { gebuehren: t.gebuehren_saetze, posten: ADMIN.gebuehrenPosten(ordnung), stand: ordnung.stand,
    staerken: t.antrittsstaerken, einsatz: t.einsatz_klassen, zeiten: t.spielzeiten, zeit: "probe" });
}
var p = plan(T);
pruefe(p.gebuehren && p.einsatz && p.zeiten, "Sätze, Einsatzklassen und Spielzeiten haben eine Spalte für die Saison");
// Uebernehmen, wie es die Datenbank taete: nur dazu, nie darueber
var danach = {
  gebuehren_saetze: T.gebuehren_saetze.concat(p.gebuehrenAlt, p.gebuehrenNeu), antrittsstaerken: T.antrittsstaerken.concat(p.staerken),
  einsatz_klassen: T.einsatz_klassen.concat(p.einsatz || []), spielzeiten: T.spielzeiten.concat(p.zeiten || [])
};
[["antrittsstaerken", "liga", "Antrittsstärken"], ["spielzeiten", "liga", "Spielzeiten"], ["einsatz_klassen", "was", "Einsatzklassen"], ["gebuehren_saetze", "pfad", "Gebührensätze"]].forEach(function (x) {
  var je = {}, doppelt = 0, alt = {}, neu = {};
  danach[x[0]].forEach(function (z) {
    var k = z.saison + "|" + z[x[1]]; if (je[k]) doppelt++; je[k] = 1;
    if (z.saison === von) alt[z[x[1]]] = 1; if (z.saison === nach) neu[z[x[1]]] = 1;
  });
  pruefe(!doppelt, x[2] + ": keine Zeile doppelt", doppelt);
  // Gebuehren ohne Abweichung kommen aus der Datei, dort fehlt nichts
  var fehlt = x[0] === "gebuehren_saetze" ? [] : Object.keys(alt).filter(function (k) { return !neu[k]; });
  pruefe(!fehlt.length, x[2] + ": alles aus " + von + " gibt es auch für " + nach, fehlt.length + " fehlen");
});
var q = plan(danach), offen = q.gebuehrenAlt.length + q.staerken.length + (q.einsatz || []).length + (q.zeiten || []).length;
pruefe(!offen, "Zweimal übernehmen ändert nichts", offen + " Zeilen");

var j = +nach.slice(0, 4), zwei = [nach, von];
[[5, 30, [von], von], [6, 15, [von], von], [6, 15, zwei, von], [7, 31, zwei, von], [8, 1, zwei, nach]].forEach(function (x) {
  var d = new Date(j, x[0], x[1]), ist = APP.startSaison(x[2], d);
  pruefe(ist === x[3], "Am " + x[1] + "." + (x[0] + 1) + ". beginnen Strafen und Rekorde mit " + x[3] + (x[2].length > 1 ? ", auch mit Testspiel" : ""), ist);
});
log(JSON.stringify(raus));
// app.js laesst Uhren laufen, ohne das endet der Aufruf nie
process.exit(0);
