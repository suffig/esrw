/* Der neue Scanner (docs/scan.js) ohne Browser: findet er das Blatt?
 *
 * Aufruf: node tests/test_scan.js
 *
 * Die Bilder sind gerechnet, keine Fotos: Tisch, Blatt mit Zeilen und einem
 * dunklen Balken, schraeg gesehen, mit Schatten und Rauschen. Dort liegen die
 * echten Ecken fest. Jeder Fall, der einmal falsch lag, gehoert als Zeile dazu.
 */
"use strict";
var path = require("path");
global.window = global;
global.document = { createElement: function () { return {}; } };
require(path.join(__dirname, "..", "docs", "scan.js"));
var S = window.Scan.pruefstand, fehler = [], gut = 0;
function pruefe(ok, was, dazu) { if (ok) { gut++; console.log("  ok   " + was); } else { fehler.push(was); console.log("  FEHL " + was + (dazu === undefined ? "" : "  -> " + dazu)); } }
function gleich(a, b, was) { pruefe(JSON.stringify(a) === JSON.stringify(b), was, JSON.stringify(a) + " statt " + JSON.stringify(b)); }

var W = 240, H = 320, SCHRAEG = [[44, 40], [196, 58], [214, 270], [26, 288]];
function zufall(s) { return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
// opt: { tisch, q, schatten, hand, maser, balken, zeilen, b, h, fleck: [x, y, radius], seite (Fenster), licht }
function foto(opt) {
  var b = opt.b || W, h = opt.h || H, z = zufall(opt.samen || 7), d = new Uint8ClampedArray(b * h * 4), q = opt.q;
  var inv = q && S.homographie(q, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (var y = 0; y < h; y++) for (var x = 0; x < b; x++) {
    var c = opt.tisch, px = x + 0.5, py = y + 0.5, i = (y * b + x) * 4, w, u = -1, v = -1;
    if (q) { w = inv[6] * px + inv[7] * py + 1; u = (inv[0] * px + inv[1] * py + inv[2]) / w; v = (inv[3] * px + inv[4] * py + inv[5]) / w; }
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      var k = 1, zeile = Math.floor(v * 30);
      if (v * 30 % 1 < 0.4 && u > 0.1 && u < 0.4 + ((zeile * 37 + (opt.zeilen || 0) * 13) % 50) / 100 && (u * 60 | 0) % 3) k = 0.3;
      if (opt.balken && v > 0.05 && v < 0.12 && u > 0.05 && u < 0.95) k = 0.2;
      c = [238 * k, 237 * k, 233 * k];
    } else {
      // Leicht wellig wie Holz. Schnurgerade Streifen fast gleichlaufend zum
      // Blatt (Tischdecke) verwechselt der Scanner noch mit dem Rand.
      if (opt.maser) { var m = 1 + 0.07 * Math.sin((py + Math.sin(px / 40) * 5) / 3.1); c = [c[0] * m, c[1] * m, c[2] * m]; }
      if (q && u > -0.015 && u < 1.02 && v > -0.015 && v < 1.02) c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
    }
    if (opt.hand && Math.hypot(px, py - h * 0.6) < b * 0.24) c = [205, 150, 122];
    var li = opt.schatten ? 0.5 + 0.5 / (1 + Math.exp(-(px / b - 0.5) * 12)) : opt.seite ? 0.62 + 0.6 * px / b : opt.licht || 0.95, r = (z() + z() - 1) * 8;
    if (opt.fleck) { var fa = Math.hypot(px - opt.fleck[0], py - opt.fleck[1]) / opt.fleck[2]; r += 420 * Math.exp(-fa * fa * 1.6); }
    d[i] = c[0] * li + r; d[i + 1] = c[1] * li + r; d[i + 2] = c[2] * li + r; d[i + 3] = 255;
  }
  return d;
}
function weiteste(q, soll) { return !q ? Infinity : Math.max.apply(0, S.ordnen(q).map(function (p, i) { return Math.hypot(p[0] - soll[i][0], p[1] - soll[i][1]); })); }

console.log("\nBlatt finden");
[["auf dunklem Tisch", { tisch: [58, 50, 46] }], ["auf Holz", { tisch: [176, 138, 96], maser: true }], ["auf hellem Holz mit Maserung", { tisch: [205, 192, 172], maser: true }],
 // Hier lag der alte Scanner in 59 von 60 Bildern daneben
 ["weiss auf weiss", { tisch: [222, 221, 218] }], ["halb im Schatten", { tisch: [120, 96, 74], schatten: true }], ["mit einer Hand am Rand", { tisch: [92, 78, 66], hand: true }],
 // Der erste Entwurf hielt die Unterkante des Balkens fuer den Rand des Blatts
 ["mit dunklem Balken oben", { tisch: [176, 138, 96], balken: true }]].forEach(function (f) {
  f[1].q = SCHRAEG;
  var r = S.blattFinden(foto(f[1]), W, H);
  pruefe(weiteste(r && r.q, SCHRAEG) < 5, f[0], r ? JSON.stringify(r.q.map(function (p) { return p.map(Math.round); })) : "nichts gefunden");
});
gleich(S.blattFinden(foto({ tisch: [176, 138, 96], maser: true }), W, H), null, "leerer Holztisch: kein Blatt");
gleich(S.blattFinden(foto({ tisch: [230, 230, 228] }), W, H), null, "leerer weisser Tisch: kein Blatt");

console.log("\nEcken im grossen Bild");
(function () {
  var q = SCHRAEG.map(function (p) { return [p[0] * 4, p[1] * 4]; }), d = foto({ tisch: [176, 138, 96], q: q, b: 960, h: 1280 });
  var e = S.eckenGenau(d, 960, 1280);
  pruefe(weiteste(e, q) < 2, "auf zwei Pixel genau bei 1280", weiteste(e, q));
  var leer = foto({ tisch: [176, 138, 96], b: 480, h: 640 });
  gleich(S.eckenGenau(leer, 480, 640), null, "ohne Blatt: null");
  var r = S.seiteRechnen(leer, { b: 480, h: 640, suchen: true, filter: "original", max: 400 });
  gleich([r.gefunden, r.ecken], [false, [[0, 0], [480, 0], [480, 640], [0, 640]]], "nichts gefunden: ganzes Bild, und es wird gesagt");
})();

console.log("\nForm und Drehung");
(function () {
  gleich(S.zielMasse([[0, 0], [707, 0], [707, 1000], [0, 1000]], 707, 1000, 500), [354, 500], "gerades A4 bleibt A4");
  gleich(S.zielMasse([[0, 0], [300, 0], [300, 900], [0, 900]], 400, 1000, 2000), [300, 900], "Kassenbon bleibt schmal");
  // Kamera um 30 Grad geneigt: im Bild ist das Blatt fast so breit wie hoch
  var f = 0.66 * Math.hypot(900, 1200), c = Math.cos(0.52), s = Math.sin(0.52);
  var q = [[-0.3535, -0.5], [0.3535, -0.5], [0.3535, 0.5], [-0.3535, 0.5]].map(function (p) { var t = 1.6 + p[1] * s; return [450 + f * p[0] / t, 600 + f * p[1] * c / t]; });
  pruefe(Math.abs(S.seitenverhaeltnis(q, 900, 1200) - 0.7071) < 0.001, "schraeg fotografiertes A4 ist A4", S.seitenverhaeltnis(q, 900, 1200));
  gleich(S.gedreht(["ol", "or", "ur", "ul"], 1), ["ul", "ol", "or", "ur"], "eine Vierteldrehung: links unten kommt nach links oben");
  gleich(S.drehPunkt([10, 20], 100, 200, 1), [180, 10], "Punkt mitgedreht");
  gleich([1, 2, 3].map(function (n) { var b = n % 2 ? 200 : 100, h = n % 2 ? 100 : 200; return S.drehPunkt(S.drehPunkt([10, 20], 100, 200, n), b, h, 4 - n); }), [[10, 20], [10, 20], [10, 20]], "hin und zurueck gedreht ist derselbe Punkt");
  gleich(S.konvex([[0, 0], [100, 0], [100, 100], [0, 100]]), true, "Rechteck ist konvex");
  gleich(S.konvex([[0, 0], [100, 0], [20, 20], [0, 100]]), false, "eingedrueckte Ecke nicht");
  gleich(S.konvex([[0, 0], [100, 100], [100, 0], [0, 100]]), false, "ueberkreuzt nicht");
})();

console.log("\nFilter");
(function () {
  var B = 160, d = new Uint8ClampedArray(B * B * 4), x, y;
  function setze(x0, y0, v) { var o = (y0 * B + x0) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; }
  for (y = 0; y < B; y++) for (x = 0; x < B; x++) setze(x, y, 230 - x * 0.7);
  for (x = 20; x < 140; x++) for (y = 60; y < 72; y++) setze(x, y, (230 - x * 0.7) * 0.2);
  for (x = 20; x < 140; x++) setze(x, 100, (230 - x * 0.7) * 0.75);
  S.filtern(d, B, B, "dokument");
  function v(x0, y0) { return d[(y0 * B + x0) * 4]; }
  gleich([v(5, 20), v(155, 20)], [255, 255], "Papier ist hell wie im Schatten weiss");
  pruefe(v(80, 66) < 30, "breiter schwarzer Balken bleibt schwarz", v(80, 66));
  pruefe(v(80, 100) > 90 && v(80, 100) < 225, "Bleistift bleibt sichtbar", v(80, 100));
})();

console.log("\nVerfolgen und Ausloesen");
(function () {
  var A = [[40, 40], [200, 40], [200, 280], [40, 280]], inhaltA = new Float32Array(576).map(function (v, i) { return i % 3 ? 220 : 160; }), inhaltB = inhaltA.map(function (v, i) { return i % 2 ? 180 : 220; });
  function versetzt(q, n) { return q.map(function (p) { return [p[0] + n, p[1] + n]; }); }
  function bild(q, inhalt) { return { q: q, guete: 0.95, licht: 150, inhalt: inhalt || inhaltA, b: W, h: H }; }
  // folge(t) liefert das Bild zur Zeit t; zurueck kommt, wann ausgeloest wurde
  function laufen(z, von, bis, folge, auto) { for (var t = von; t <= bis; t += 100) { var r = S.verfolgen(z, folge(t), t, auto !== false); if (r.ausloesen) return t; } return null; }
  var t0 = 10000, z = {}, wann = laufen(z, t0, t0 + 3000, function () { return bild(A); });
  pruefe(wann && wann - t0 >= 800 && wann - t0 <= 1200, "ruhiges Blatt loest nach knapp einer Sekunde aus", wann && wann - t0);
  gleich(laufen({}, t0, t0 + 3000, function () { return bild(A); }, false), null, "von Hand: loest nie selbst aus");
  gleich(laufen({}, t0, t0 + 3000, function (t) { return bild(versetzt(A, (t / 100 % 2) * 12)); }), null, "wackelndes Blatt loest nicht aus");
  wann = laufen({}, t0, t0 + 3000, function (t) { return t === t0 + 400 ? bild(null) : bild(A); });
  pruefe(wann && wann - t0 <= 1200, "ein verpasstes Bild haelt nicht auf", wann && wann - t0);
  var zs = {}; laufen(zs, t0, t0 + 300, function () { return bild(A); });
  var r = S.verfolgen(zs, bild([[5, 5], [60, 5], [60, 90], [5, 90]]), t0 + 400, true);
  pruefe(S.bewegung(r.q, A, 320) < 0.01, "ein einzelner Ausreisser bewegt den Rahmen nicht", JSON.stringify(r.q));
  z.sperre = inhaltA; z.seit = t0 + 4000; z.gesehen = t0 + 4000;
  gleich(laufen(z, t0 + 4000, t0 + 8000, function (t) { return bild(versetzt(A, t > t0 + 5000 ? 15 : 0)); }), null, "aufgenommene Seite loest nicht noch einmal aus, auch verschoben nicht");
  gleich(S.verfolgen(z, bild(A), t0 + 8100, true).lage, "schon", "und die App sagt es");
  pruefe(laufen(z, t0 + 8200, t0 + 11000, function () { return bild(A, inhaltB); }) !== null, "das naechste Blatt loest aus");
  gleich(S.verfolgen({}, bild([[0, 40], [200, 40], [200, 280], [0, 280]]), t0, true).lage, "rand", "am Bildrand abgeschnitten: ganzes Blatt ins Bild");
  gleich(S.verfolgen({}, bild([[100, 100], [160, 100], [160, 180], [100, 180]]), t0, true).lage, "klein", "zu weit weg: naeher heran");
  gleich(S.verfolgen({}, { q: null, guete: 0, licht: 20, b: W, h: H }, t0, true).lage, "dunkel", "zu dunkel wird gesagt");
  // Ein um 45 Grad liegendes Blatt: "oben links" darf nicht springen
  var R = [[120, 60], [200, 160], [120, 260], [40, 160]], zr = {};
  S.verfolgen(zr, bild(R), t0, true);
  r = S.verfolgen(zr, bild(S.gedreht(R, 1)), t0 + 100, true);
  pruefe(S.bewegung(r.q, R, 320) < 0.001, "Reihenfolge der Ecken bleibt", JSON.stringify(r.q));
})();

console.log("\nGleiches oder anderes Blatt");
(function () {
  function inhalt(opt) { return S.sucheImBild(foto(opt), W, H).inhalt; }
  var a = inhalt({ tisch: [58, 50, 46], q: SCHRAEG }), b = inhalt({ tisch: [58, 50, 46], q: [[50, 46], [190, 40], [200, 262], [40, 270]], samen: 9 }), c = inhalt({ tisch: [58, 50, 46], q: SCHRAEG, zeilen: 3 });
  pruefe(S.aehnlich(a, b) > 0.81, "dasselbe Blatt, anders gehalten", S.aehnlich(a, b));
  pruefe(S.aehnlich(a, c) < 0.81, "ein anderes an derselben Stelle", S.aehnlich(a, c));
})();

console.log("\nScharf oder verwackelt (Version 2.20)");
(function () {
  // Striche von drei Pixeln, wahlweise nur in einer Richtung verwischt
  var n = 240, z = zufall(3);
  function weichgezeichnet(g, r, s) {
    var aus = new Float32Array(g);
    for (var lauf = 0; lauf < 3 && r; lauf++) {
      var q = aus; aus = new Float32Array(n * n);
      for (var i = 0; i < n * n; i++) { var v = 0, m = 0; for (var k = -r; k <= r; k++) { var j = i + k * s; if (j >= 0 && j < n * n) { v += q[j]; m++; } } aus[i] = v / m; }
    }
    return aus;
  }
  function schrift(quer, hoch, kontrast) {
    var g = new Float32Array(n * n);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var an = y % 36 < 24 && (x % 18 < 3 || (x % 18 < 14 && (y % 36 < 3 || y % 36 > 20)));
      g[y * n + x] = an ? 225 * (1 - kontrast) : 225;
    }
    g = weichgezeichnet(weichgezeichnet(g, quer, 1), hoch, n);
    return Uint8Array.from(g, function (v) { return Math.max(0, Math.min(255, v + (z() + z() - 1) * 10)); });
  }
  var S0 = S.schaerfe(schrift(0, 0, 0.8), n, n), S1 = S.schaerfe(schrift(1, 1, 0.8), n, n), S3 = S.schaerfe(schrift(3, 3, 0.8), n, n), W3 = S.schaerfe(schrift(4, 0, 0.8), n, n), H3 = S.schaerfe(schrift(0, 4, 0.8), n, n), B = S.schaerfe(schrift(0, 0, 0.35), n, n);
  pruefe(S0 > 0.8 && S1 > 0.5 && B > 0.7, "scharf, leicht weich und blasser Druck gelten als scharf", [S0, S1, B].join());
  pruefe(S3 < S.UNSCHARF && W3 < S.UNSCHARF && H3 < S.UNSCHARF, "verwischt, auch nur in einer Richtung, faellt auf", [S3, W3, H3].join());
  pruefe(S0 > S1 && S1 > S3, "das schaerfere von zweien hat den hoeheren Wert", [S0, S1, S3].join());
  // Lag falsch: so verwischt, dass kaum Unterschied bleibt, galt als leer
  var X = S.schaerfe(schrift(8, 8, 0.8), n, n), P = S.schaerfe(schrift(0, 0, 0.13), n, n);
  pruefe(X !== null && X < S.UNSCHARF, "ganz verwischt ist nicht leer", X);
  pruefe(P === null || P > S.UNSCHARF, "sehr blass, aber scharf: keine Warnung", P);
  gleich(S.schaerfe(Uint8Array.from({ length: n * n }, function () { return 220 + (z() - 0.5) * 16; }), n, n), null, "leeres Blatt: keine Aussage");
  var r = S.seiteRechnen(foto({ tisch: [58, 50, 46], q: [[88, 80], [392, 116], [428, 540], [52, 576]], b: 480, h: 640 }), { b: 480, h: 640, suchen: true, filter: "dokument", max: 800 });
  pruefe(r.scharf > S.UNSCHARF, "eine fertige Seite traegt ihren Wert", r.scharf);
})();

console.log("\nLichtfleck und angefangener Scan (Version 2.21)");
(function () {
  function fleck(opt) { opt.tisch = opt.tisch || [92, 78, 66]; opt.q = SCHRAEG; var r = S.sucheImBild(foto(opt), W, H); return [!!r.q, r.fleck]; }
  gleich(fleck({ licht: 0.8, fleck: [110, 150, 28] }), [true, true], "Lampe spiegelt sich im Blatt");
  gleich(fleck({ licht: 0.85, fleck: [150, 90, 20] }), [true, true], "kleiner Fleck weiter oben");
  gleich(fleck({}), [true, false], "gleichmaessig hell: kein Fleck");
  gleich(fleck({ licht: 1.15 }), [true, false], "rundum sehr hell: kein Fleck");
  gleich(fleck({ seite: true }), [true, false], "Fenster von der Seite: kein Fleck");
  gleich(fleck({ schatten: true, tisch: [120, 96, 74] }), [true, false], "halb im Schatten: kein Fleck");
  var A = [[60, 60], [180, 60], [180, 240], [60, 240]], t0 = 5000000, z = {}, wann = null, lage = "";
  for (var t = t0; t < t0 + 6000 && !wann; t += 100) { var r = S.verfolgen(z, { q: A, guete: 0.9, licht: 120, inhalt: null, b: W, h: H, fleck: true }, t, true); if (!lage || r.lage === "fleck") lage = r.lage; if (r.ausloesen) wann = t; }
  pruefe(lage === "fleck" && wann - t0 >= 3000 && wann - t0 <= 4200, "ein Fleck haelt die Automatik auf, aber nicht ewig", lage + " " + (wann - t0));
  var k = { konto: "u1", zeit: t0, seiten: [{ id: "a" }] }, TAG = 864e5;
  gleich([S.entwurfGilt(k, "u1", t0 + TAG), S.entwurfGilt(k, "u2", t0 + 1000), S.entwurfGilt(k, null, t0), S.entwurfGilt(k, "u1", t0 + 2 * TAG + 1), S.entwurfGilt({ konto: "u1", zeit: t0, seiten: [] }, "u1", t0), S.entwurfGilt(null, "u1", t0)],
    [true, false, false, false, false, false], "angefangener Scan: nur dasselbe Konto, hoechstens zwei Tage");
})();

console.log("\nErgebnis: " + gut + " richtig, " + fehler.length + " falsch");
if (fehler.length) { console.log(fehler.map(function (f) { return "  - " + f; }).join("\n")); process.exit(1); }
