/* Dokumentenscanner, neu gebaut (Version 1.99, fuer alle seit 2.00)
 *
 * Der erste Scanner (scanner.js, Fassung 335) suchte die hellste Flaeche:
 * auf einem hellen Tisch, mit Schatten oder einer Hand im Bild lag er
 * daneben. Er rechnete im selben Strang wie die Oberflaeche, der Rahmen
 * sprang gut viermal je Sekunde, und jede Aufnahme von Hand oeffnete die
 * Ecken-Ansicht.
 *
 * Diese Datei laeuft zweimal: in der Seite zeichnet sie die Oberflaeche,
 * als Worker (dieselbe Adresse) rechnet sie. Beides in einer Datei, damit
 * nie eine alte Rechnung auf eine neue Oberflaeche trifft. Geht kein
 * Worker, rechnet die Seite selbst.
 *
 * Was ohne DOM rechnet, steht unter Scan.pruefstand und wird in
 * tests/test_scan.js geprueft.
 */
(function (global) {
  "use strict";

  // ==================================================================
  // Rechnen
  // ==================================================================
  function abstand(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  function flaeche(p) {
    var s = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  // Vier Punkte im Uhrzeigersinn, beginnend oben links
  function ordnen(q) {
    var mx = 0, my = 0;
    q.forEach(function (p) { mx += p[0] / q.length; my += p[1] / q.length; });
    q = q.slice().sort(function (a, b) { return Math.atan2(a[1] - my, a[0] - mx) - Math.atan2(b[1] - my, b[0] - mx); });
    var start = 0;
    q.forEach(function (p, i) { if (p[0] + p[1] < q[start][0] + q[start][1]) start = i; });
    return q.slice(start).concat(q.slice(0, start));
  }
  // Ueberall in dieselbe Richtung gebogen, und keine Ecke spitzer als grad
  function konvex(q, grad) {
    var c = Math.cos((grad || 15) * Math.PI / 180);
    for (var i = 0; i < 4; i++) {
      var a = q[(i + 3) % 4], b = q[i], d = q[(i + 1) % 4];
      var ux = a[0] - b[0], uy = a[1] - b[1], vx = d[0] - b[0], vy = d[1] - b[1];
      if (vx * uy - vy * ux <= 0) return false;
      var w = (ux * vx + uy * vy) / (Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy) || 1);
      if (Math.abs(w) > c) return false;
    }
    return true;
  }
  function bewegung(a, b, groesse) {
    if (!a || !b) return Infinity;
    var s = 0;
    for (var i = 0; i < 4; i++) s += abstand(a[i], b[i]);
    return s / 4 / groesse;
  }

  function lum(d, o) { return (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8; }
  function grauVon(d, n) { var g = new Uint8Array(n); for (var i = 0; i < n; i++) g[i] = lum(d, i * 4); return g; }
  // Helligkeit minus Farbigkeit: Papier ist hell und farblos, ein heller
  // Holztisch nur hell
  function papierheit(d, n) {
    var g = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      var o = i * 4, r = d[o], v = d[o + 1], bl = d[o + 2];
      g[i] = Math.max(0, lum(d, o) - Math.max(r, v, bl) + Math.min(r, v, bl));
    }
    return g;
  }
  // RGBA verkleinern, jedes Zielpixel der Mittelwert seiner Flaeche
  function kleiner(d, b, h, nb, nh) {
    var aus = new Uint8ClampedArray(nb * nh * 4);
    for (var y = 0; y < nh; y++) {
      var y0 = Math.floor(y * h / nh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / nh));
      for (var x = 0; x < nb; x++) {
        var x0 = Math.floor(x * b / nb), x1 = Math.max(x0 + 1, Math.floor((x + 1) * b / nb)), r = 0, g = 0, bl = 0, n = 0;
        for (var j = y0; j < y1; j++) for (var i = x0; i < x1; i++) { var o = (j * b + i) * 4; r += d[o]; g += d[o + 1]; bl += d[o + 2]; n++; }
        var z = (y * nb + x) * 4; aus[z] = r / n; aus[z + 1] = g / n; aus[z + 2] = bl / n; aus[z + 3] = 255;
      }
    }
    return aus;
  }

  // Groesster bzw. kleinster Wert im Umkreis r, erst je Zeile, dann je Spalte
  function strecken(g, b, h, r, groesster) {
    var t = new Uint8Array(b * h), aus = new Uint8Array(b * h), x, y, k, v, w;
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) {
      v = g[y * b + x];
      for (k = Math.max(0, x - r); k <= Math.min(b - 1, x + r); k++) { w = g[y * b + k]; if (groesster ? w > v : w < v) v = w; }
      t[y * b + x] = v;
    }
    for (x = 0; x < b; x++) for (y = 0; y < h; y++) {
      v = t[y * b + x];
      for (k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { w = t[k * b + x]; if (groesster ? w > v : w < v) v = w; }
      aus[y * b + x] = v;
    }
    return aus;
  }
  // Schrift und Tabellenlinien verschwinden, die Kante des Blatts bleibt
  function schliessen(g, b, h, r) { return strecken(strecken(g, b, h, r, true), b, h, r, false); }
  function weich(g, b, h) {
    var t = new Float32Array(b * h), aus = new Float32Array(b * h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) {
      var a = g[y * b + Math.max(0, x - 1)], c = g[y * b + Math.min(b - 1, x + 1)];
      t[y * b + x] = (a + 2 * g[y * b + x] + c) / 4;
    }
    for (y = 0; y < h; y++) for (x = 0; x < b; x++) {
      var o = t[Math.max(0, y - 1) * b + x], u = t[Math.min(h - 1, y + 1) * b + x];
      aus[y * b + x] = (o + 2 * t[y * b + x] + u) / 4;
    }
    return aus;
  }

  // Kantenbild aus Helligkeit und Farbigkeit: weisses Papier auf hellem Holz
  // unterscheidet sich kaum in der Helligkeit, aber deutlich in der Farbe.
  function kanten(hell, bunt, b, h) {
    var n = b * h, st = new Float32Array(n), kx = new Float32Array(n), ky = new Float32Array(n);
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < b - 1; x++) {
      var i = y * b + x, best = 0;
      for (var k = 0; k < 2; k++) {
        var g = k ? bunt : hell;
        var gx = (g[i - b + 1] + 2 * g[i + 1] + g[i + b + 1] - g[i - b - 1] - 2 * g[i - 1] - g[i + b - 1]) / 4;
        var gy = (g[i + b - 1] + 2 * g[i + b] + g[i + b + 1] - g[i - b - 1] - 2 * g[i - b] - g[i - b + 1]) / 4;
        var m = Math.sqrt(gx * gx + gy * gy);
        if (m > best) { best = m; kx[i] = gx / m; ky[i] = gy / m; }
      }
      st[i] = best;
    }
    // Schwelle: die staerksten zwoelf Prozent, aber nie das Rauschen
    var hist = new Uint32Array(256), i2;
    for (i2 = 0; i2 < n; i2++) hist[Math.min(255, st[i2] | 0)]++;
    var rest = n * 0.12, s = 255;
    while (s > 5 && (rest -= hist[s]) > 0) s--;
    return { st: st, kx: kx, ky: ky, schwelle: Math.max(5, Math.min(s, 40)) };
  }

  // Die laengsten geraden Kanten (Hough): jedes Kantenpixel stimmt nur fuer
  // die Geraden, die zu seiner eigenen Richtung passen.
  var WINKEL = 90;
  function geraden(k, b, h, wieviele) {
    var diag = Math.ceil(Math.sqrt(b * b + h * h)), nr = diag + 2, feld = new Float32Array(WINKEL * nr);
    var cs = [], sn = [], w, x, y, i, dw;
    for (w = 0; w < WINKEL; w++) { cs.push(Math.cos(w * Math.PI / WINKEL)); sn.push(Math.sin(w * Math.PI / WINKEL)); }
    for (y = 1; y < h - 1; y++) for (x = 1; x < b - 1; x++) {
      i = y * b + x;
      var m = k.st[i];
      if (m < k.schwelle) continue;
      // Nur der Kamm der Kante zaehlt, sonst stimmt eine breite doppelt
      var dx = Math.round(k.kx[i]), dy = Math.round(k.ky[i]);
      if (k.st[i + dy * b + dx] > m || k.st[i - dy * b - dx] > m) continue;
      var a = Math.atan2(k.ky[i], k.kx[i]); if (a < 0) a += Math.PI;
      var mitte = Math.round(a * WINKEL / Math.PI);
      for (dw = -2; dw <= 2; dw++) {
        w = (mitte + dw + WINKEL) % WINKEL;
        // rho laeuft von -diag bis diag, zwei Pixel je Fach
        var r = (x * cs[w] + y * sn[w] + diag) / 2, r0 = r | 0, f = r - r0;
        feld[w * nr + r0] += 1 - f; feld[w * nr + r0 + 1] += f;
      }
    }
    var aus = [], mind = Math.min(b, h) * 0.12;
    while (aus.length < wieviele) {
      var best = 0, bi = -1;
      for (i = 0; i < feld.length; i++) if (feld[i] > best) { best = feld[i]; bi = i; }
      if (bi < 0 || best < mind) break;
      var bw = Math.floor(bi / nr), br = bi % nr;
      aus.push({ c: cs[bw], s: sn[bw], r: br * 2 - diag, w: bw * Math.PI / WINKEL, n: best });
      for (dw = -2; dw <= 2; dw++) {
        w = bw + dw; var rr = br;
        // Ueber 180 Grad hinaus zeigt die Normale andersherum
        if (w < 0) { w += WINKEL; rr = diag - br; } else if (w >= WINKEL) { w -= WINKEL; rr = diag - br; }
        for (var d2 = -3; d2 <= 3; d2++) if (rr + d2 >= 0 && rr + d2 < nr) feld[w * nr + rr + d2] = 0;
      }
    }
    return aus;
  }
  function schnitt(p, q) {
    var det = p.c * q.s - p.s * q.c;
    if (Math.abs(det) < 0.2) return null;
    return [(p.r * q.s - p.s * q.r) / det, (p.c * q.r - p.r * q.c) / det];
  }

  // Wie gut liegt das Viereck auf echten Blattkanten? Je Seite: wo ist eine
  // Kante in der richtigen Richtung, und ist es innen heller oder weniger
  // bunt als aussen. Das zweite unterscheidet den Rand des Blatts von einem
  // Kasten, der auf dem Blatt gedruckt ist.
  function bewerten(q, k, hell, bunt, b, h) {
    var summe = 0, schwach = 1;
    for (var i = 0; i < 4; i++) {
      var s = seiteBewerten(q[i], q[(i + 1) % 4], k, hell, bunt, b, h);
      summe += s; schwach = Math.min(schwach, s);
    }
    return { mittel: summe / 4, schwach: schwach };
  }
  function seiteBewerten(p, r, k, hell, bunt, b, h) {
    var l = abstand(p, r), n = Math.max(12, Math.min(40, Math.round(l / 5)));
    var tx = (r[0] - p[0]) / l, ty = (r[1] - p[1]) / l, nx = ty, ny = -tx;      // nach aussen
    var kante = 0, stufe = 0, drin = 0, weiter = 0, drucken = 0;
    for (var j = 0; j < n; j++) {
      var t = 0.04 + 0.92 * j / (n - 1), x = p[0] + (r[0] - p[0]) * t, y = p[1] + (r[1] - p[1]) * t;
      if (x < 4 || y < 4 || x > b - 5 || y > h - 5) continue;
      drin++;
      for (var o = -3; o <= 3; o++) {
        var ii = Math.round(y + ny * o) * b + Math.round(x + nx * o);
        if (k.st[ii] >= k.schwelle * 0.7 && Math.abs(k.kx[ii] * nx + k.ky[ii] * ny) > 0.86) { kante++; break; }
      }
      var xi = Math.round(x - nx * 5), yi = Math.round(y - ny * 5), xa = Math.round(x + nx * 5), ya = Math.round(y + ny * 5);
      if (xi < 0 || yi < 0 || xi >= b || yi >= h || xa < 0 || ya < 0 || xa >= b || ya >= h) continue;
      var ia = ya * b + xa, in2 = yi * b + xi;
      if (hell[in2] - hell[ia] + bunt[ia] - bunt[in2] > 7) stufe++;
      // Wird es weiter innen noch einmal deutlich papierner, liegt die
      // Seite auf einer Linie im Tisch, und das Blatt faengt erst dort an
      // (sprunghaft - ein weicher Schatten zaehlt nicht). Und wird es
      // aussen wieder so papiern wie innen, war es nur ein gedruckter Balken.
      var pi = hell[in2] - bunt[in2], vor = pi, xt, yt, it, jetzt;
      for (o = 11; o <= 53; o += 6) {
        xt = Math.round(x - nx * o); yt = Math.round(y - ny * o);
        if (xt < 0 || yt < 0 || xt >= b || yt >= h) break;
        it = yt * b + xt; jetzt = hell[it] - bunt[it];
        if (jetzt - pi > 12 && jetzt - vor > 9) { weiter++; break; }
        vor = jetzt;
      }
      for (o = 11; o <= 35; o += 6) {
        xt = Math.round(x + nx * o); yt = Math.round(y + ny * o);
        if (xt < 0 || yt < 0 || xt >= b || yt >= h) break;
        it = yt * b + xt;
        if (hell[it] - bunt[it] > pi - 6) { drucken++; break; }
      }
    }
    // Liegt eine Seite groesstenteils am Bildrand, laesst sich nichts sagen
    if (drin < n * 0.4) return 0.25;
    return 0.6 * kante / drin + 0.4 * stufe / drin - 0.35 * weiter / drin - 0.25 * drucken / drin;
  }
  // Jede Seite fuer sich noch einmal kippen und verschieben: laeuft eine
  // Maserung fast gleich mit dem Rand, gewinnt beim Sammeln der Geraden die
  // Maserung, und die echte Kante liegt ein paar Pixel daneben.
  function nachruecken(q, k, hell, bunt, b, h) {
    var linien = [0, 1, 2, 3].map(function (i) {
      var p = q[i], r = q[(i + 1) % 4], l = abstand(p, r), nx = (r[1] - p[1]) / l, ny = -(r[0] - p[0]) / l;
      var best = seiteBewerten(p, r, k, hell, bunt, b, h) + 0.04, wahl = [p, r];
      for (var u = -18; u <= 18; u += 3) for (var v = -18; v <= 18; v += 3) {
        var p2 = [p[0] + nx * u, p[1] + ny * u], r2 = [r[0] + nx * v, r[1] + ny * v];
        var s = seiteBewerten(p2, r2, k, hell, bunt, b, h);
        if (s > best) { best = s; wahl = [p2, r2]; }
      }
      p = wahl[0]; r = wahl[1]; l = abstand(p, r);
      var gx = (r[1] - p[1]) / l, gy = -(r[0] - p[0]) / l;
      return { c: gx, s: gy, r: p[0] * gx + p[1] * gy };
    });
    var neu = [0, 1, 2, 3].map(function (i) { return schnitt(linien[(i + 3) % 4], linien[i]); });
    if (neu.some(function (p) { return !p; }) || !konvex(neu, 40)) return q;
    return bewerten(neu, k, hell, bunt, b, h).mittel > bewerten(q, k, hell, bunt, b, h).mittel ? neu : q;
  }

  // Das Blatt im Bild. rgba klein (laengere Seite etwa 320).
  // Liefert { q, guete } oder null.
  function blattFinden(rgba, b, h) {
    var n = b * h, L = new Uint8Array(n), S = new Uint8Array(n), i;
    for (i = 0; i < n; i++) {
      var o = i * 4, r = rgba[o], g = rgba[o + 1], bl = rgba[o + 2];
      L[i] = lum(rgba, o); S[i] = Math.max(r, g, bl) - Math.min(r, g, bl);
    }
    var rad = Math.max(2, Math.round(Math.max(b, h) / 80)), sw = weich(S, b, h);
    // Erst ohne Schrift; findet sich nichts, noch einmal mit allen Kanten:
    // weiss auf weiss trennt oft nur ein schmaler Schatten, und den nimmt
    // das Schliessen mit weg.
    var a = suchen(rgba, weich(schliessen(L, b, h, rad), b, h), sw, b, h);
    if (a && a.guete >= 0.72) return a;
    var c = suchen(rgba, weich(L, b, h), sw, b, h);
    if (a && (!c || a.guete >= c.guete - 0.05)) return a;
    return c;
  }
  function suchen(rgba, hell, bunt, b, h) {
    var k = kanten(hell, bunt, b, h), g = geraden(k, b, h, 20), paare = [], i, j;
    var klein = Math.min(b, h), mx = b / 2, my = h / 2, n = b * h;
    for (i = 0; i < g.length; i++) for (j = i + 1; j < g.length; j++) {
      var dw = Math.abs(g[i].w - g[j].w), um = dw > Math.PI / 2;
      if (um) dw = Math.PI - dw;
      if (dw > 0.6) continue;
      // Abstand der beiden Geraden, gemessen in der Bildmitte
      var da = g[i].r - (mx * g[i].c + my * g[i].s), db = g[j].r - (mx * g[j].c + my * g[j].s);
      if (Math.abs(da - (um ? -db : db)) < klein * 0.2) continue;
      paare.push([g[i], g[j]]);
    }
    var beste = null;
    for (i = 0; i < paare.length; i++) for (j = i + 1; j < paare.length; j++) {
      var p = paare[i], q = paare[j];
      if (p[0] === q[0] || p[0] === q[1] || p[1] === q[0] || p[1] === q[1]) continue;
      var e = [schnitt(p[0], q[0]), schnitt(p[0], q[1]), schnitt(p[1], q[1]), schnitt(p[1], q[0])];
      if (!e[0] || !e[1] || !e[2] || !e[3]) continue;
      var raus = false;
      for (var m = 0; m < 4; m++) if (e[m][0] < -b * 0.06 || e[m][1] < -h * 0.06 || e[m][0] > b * 1.06 || e[m][1] > h * 1.06) raus = true;
      if (raus) continue;
      var v = ordnen(e), f = flaeche(v) / n;
      if (f < 0.07 || !konvex(v, 40)) continue;
      var w = bewerten(v, k, hell, bunt, b, h);
      if (w.schwach < 0.22 || w.mittel < 0.5) continue;
      // Bei gleich guten Kanten gewinnt das groessere Viereck
      var guete = w.mittel * 0.8 + Math.min(w.schwach, 0.8) * 0.25, punkte = guete + 0.22 * Math.sqrt(Math.min(1, f));
      if (!beste || punkte > beste.punkte) beste = { q: v, guete: guete, punkte: punkte };
    }
    if (!beste || beste.guete < 0.55) return null;
    beste.q = verfeinern(papierheit(rgba, n), b, h, nachruecken(beste.q, k, hell, bunt, b, h));
    return { q: beste.q.map(function (p2) { return [Math.max(0, Math.min(b, p2[0])), Math.max(0, Math.min(h, p2[1]))]; }), guete: beste.guete };
  }

  // Ecken auf einem groesseren Graubild nachziehen: entlang jeder Seite die
  // staerkste Kante in der Naehe, durch die Treffer eine Gerade, und die
  // Ecken sind die Schnittpunkte. Ein umgeknicktes Eck stoert so nicht.
  function verfeinern(grau, b, h, q) {
    var gross = Math.max(b, h), such = Math.max(4, Math.round(gross * 0.014)), seiten = [];
    function wert(x, y) { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= b || y >= h ? -1 : grau[y * b + x]; }
    for (var i = 0; i < 4; i++) {
      var p = q[i], r = q[(i + 1) % 4], l = abstand(p, r);
      if (l < 10) return q;
      var tx = (r[0] - p[0]) / l, ty = (r[1] - p[1]) / l, nx = ty, ny = -tx, pkt = [];
      for (var j = 0; j < 70; j++) {
        var t = 0.05 + 0.9 * j / 69, x = p[0] + (r[0] - p[0]) * t, y = p[1] + (r[1] - p[1]) * t, best = 14, bo = null;
        for (var o = -such; o <= such; o++) {
          var in1 = 0, au = 0, ok = true;
          for (var s = 0.5; s < 3; s++) {
            var vi = wert(x + nx * (o - s), y + ny * (o - s)), va = wert(x + nx * (o + s), y + ny * (o + s));
            if (vi < 0 || va < 0) { ok = false; break; }
            in1 += vi; au += va;
          }
          if (!ok) continue;
          var d = Math.abs(in1 - au) / 3 - Math.abs(o) * 0.3;
          if (d > best) { best = d; bo = o; }
        }
        if (bo !== null) pkt.push([l * t, bo]);
      }
      // Gerade bo = m * l + c durch die Treffer, Ausreisser fliegen raus
      var rest = pkt, m = 0, c = 0;
      for (var runde = 0; runde < 4 && rest.length >= 12; runde++) {
        var sx = 0, sy = 0, sxx = 0, sxy = 0, n = rest.length;
        rest.forEach(function (a) { sx += a[0]; sy += a[1]; sxx += a[0] * a[0]; sxy += a[0] * a[1]; });
        m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); c = (sy - m * sx) / n;
        var ab = rest.map(function (a) { return Math.abs(a[1] - m * a[0] - c); }).sort(function (a, z) { return a - z; });
        var grenze = Math.max(1, ab[ab.length >> 1] * 2);
        rest = rest.filter(function (a) { return Math.abs(a[1] - m * a[0] - c) <= grenze; });
      }
      if (rest.length < 25) { m = 0; c = 0; }
      var a1 = [p[0] + nx * c, p[1] + ny * c], b1 = [r[0] + nx * (c + m * l), r[1] + ny * (c + m * l)];
      var ll = abstand(a1, b1) || 1, gx = (b1[1] - a1[1]) / ll, gy = -(b1[0] - a1[0]) / ll;
      seiten.push({ c: gx, s: gy, r: a1[0] * gx + a1[1] * gy });
    }
    var neu = [0, 1, 2, 3].map(function (i2) {
      var e = schnitt(seiten[(i2 + 3) % 4], seiten[i2]);
      if (!e || abstand(e, q[i2]) > gross * 0.03) return q[i2];
      return [Math.max(0, Math.min(b, e[0])), Math.max(0, Math.min(h, e[1]))];
    });
    return konvex(neu, 15) ? neu : q;
  }

  // Abbildung Ziel-Rechteck -> Quellviereck (Homographie, 8 Unbekannte)
  function homographie(von, nach) {
    var A = [], i, r, c, k;
    for (i = 0; i < 4; i++) {
      var u = von[i][0], v = von[i][1], x = nach[i][0], y = nach[i][1];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
    }
    for (c = 0; c < 8; c++) {
      var p = c;
      for (r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null;
      var t = A[c]; A[c] = A[p]; A[p] = t;
      for (r = 0; r < 8; r++) {
        if (r === c) continue;
        var f = A[r][c] / A[c][c];
        if (f) for (k = c; k < 9; k++) A[r][k] -= f * A[c][k];
      }
    }
    var H = [];
    for (i = 0; i < 8; i++) H.push(A[i][8] / A[i][i]);
    H.push(1);
    return H;
  }

  // Breite durch Hoehe des Blatts, wie es wirklich ist. Schraeg von vorn
  // fotografiert sind die Kanten im Bild gestaucht, ein A4-Blatt wurde so
  // bisher zu breit. Gerechnet mit der Brennweite einer Handykamera (rund
  // zwei Drittel der Bilddiagonale); liegt das Ergebnis dicht an A4, ist
  // es A4.
  function seitenverhaeltnis(q, b, h) {
    var br = (abstand(q[0], q[1]) + abstand(q[3], q[2])) / 2, ho = (abstand(q[0], q[3]) + abstand(q[1], q[2])) / 2, roh = br / Math.max(1, ho);
    var f = 0.66 * Math.sqrt(b * b + h * h);
    function m(p) { return [(p[0] - b / 2) / f, (p[1] - h / 2) / f, 1]; }
    function kreuz(a, c) { return [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; }
    function mal(a, c) { return a[0] * c[0] + a[1] * c[1] + a[2] * c[2]; }
    var m1 = m(q[0]), m2 = m(q[1]), m3 = m(q[3]), m4 = m(q[2]), x14 = kreuz(m1, m4);
    var k2 = mal(x14, m3) / mal(kreuz(m2, m4), m3), k3 = mal(x14, m2) / mal(kreuz(m3, m4), m2);
    var n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1], n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1];
    var v = Math.sqrt(mal(n2, n2) / mal(n3, n3));
    if (!(v > roh * 0.6 && v < roh * 1.6)) v = roh;
    var a4 = Math.SQRT2;
    if (Math.abs(v * a4 - 1) < 0.07) v = 1 / a4; else if (Math.abs(v / a4 - 1) < 0.07) v = a4;
    return v;
  }
  function zielMasse(q, b, h, max) {
    var v = seitenverhaeltnis(q, b, h);
    var br = Math.max(abstand(q[0], q[1]), abstand(q[3], q[2])), ho = Math.max(abstand(q[0], q[3]), abstand(q[1], q[2]));
    // Die groessere Aufloesung gewinnt, die andere Seite folgt dem Verhaeltnis
    if (br / v > ho) ho = br / v; else br = ho * v;
    var f = Math.min(1, max / Math.max(br, ho, 1));
    return [Math.max(1, Math.round(br * f)), Math.max(1, Math.round(ho * f))];
  }
  // Um n Vierteldrehungen im Uhrzeigersinn: nur die Reihenfolge der Ecken
  function gedreht(q, n) { for (n = ((n % 4) + 4) % 4; n > 0; n--) q = [q[3], q[0], q[1], q[2]]; return q; }

  // RGBA entzerren: fuer jedes Zielpixel die Stelle in der Quelle, bilinear
  function entzerren(quelle, qb, qh, q, zb, zh) {
    var H = homographie([[0, 0], [zb, 0], [zb, zh], [0, zh]], q), aus = new Uint8ClampedArray(zb * zh * 4);
    if (!H) return aus;
    for (var y = 0; y < zh; y++) {
      var v = y + 0.5, o = y * zb * 4;
      for (var x = 0; x < zb; x++, o += 4) {
        var u = x + 0.5, w = H[6] * u + H[7] * v + 1;
        var sx = (H[0] * u + H[1] * v + H[2]) / w - 0.5, sy = (H[3] * u + H[4] * v + H[5]) / w - 0.5;
        if (sx < 0) sx = 0; else if (sx > qb - 1) sx = qb - 1;
        if (sy < 0) sy = 0; else if (sy > qh - 1) sy = qh - 1;
        var x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0;
        var a = (y0 * qb + x0) * 4, bb = x0 + 1 < qb ? a + 4 : a, c = y0 + 1 < qh ? a + qb * 4 : a, d = c + bb - a;
        var g0 = (1 - fx) * (1 - fy), g1 = fx * (1 - fy), g2 = (1 - fx) * fy, g3 = fx * fy;
        aus[o] = quelle[a] * g0 + quelle[bb] * g1 + quelle[c] * g2 + quelle[d] * g3;
        aus[o + 1] = quelle[a + 1] * g0 + quelle[bb + 1] * g1 + quelle[c + 1] * g2 + quelle[d + 1] * g3;
        aus[o + 2] = quelle[a + 2] * g0 + quelle[bb + 2] * g1 + quelle[c + 2] * g2 + quelle[d + 2] * g3;
        aus[o + 3] = 255;
      }
    }
    return aus;
  }

  // Helligkeit des Papiers je Stelle: je Kachel ein hoher Rang der Werte
  // (Schrift liegt darunter), Luecken aus den Nachbarn, dazwischen bilinear.
  // Schatten stecken darin, Schrift nicht.
  function papier(grau, b, h) {
    var kz = Math.max(4, Math.round(Math.max(b, h) / 40)), nx = Math.ceil(b / kz), ny = Math.ceil(h / kz);
    var werte = new Float32Array(nx * ny), x, y, i, j, hist = new Uint32Array(256);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      hist.fill(0);
      var n = 0, ye = Math.min(h, (j + 1) * kz), xe = Math.min(b, (i + 1) * kz);
      for (y = j * kz; y < ye; y++) for (x = i * kz; x < xe; x++) { hist[grau[y * b + x]]++; n++; }
      var rest = n * 0.2, v = 255;
      while (v > 0 && (rest -= hist[v]) > 0) v--;
      werte[j * nx + i] = v;
    }
    // Eine Kachel mitten in einem schwarzen Balken kennt kein Papier: sie
    // nimmt das hellste ihrer Umgebung, sonst wird der Balken weiss
    var glatt = new Float32Array(nx * ny);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var hoch = 0, dj, di;
      for (dj = -2; dj <= 2; dj++) for (di = -2; di <= 2; di++) {
        var jj = Math.min(ny - 1, Math.max(0, j + dj)), ii = Math.min(nx - 1, Math.max(0, i + di));
        if (werte[jj * nx + ii] > hoch) hoch = werte[jj * nx + ii];
      }
      glatt[j * nx + i] = werte[j * nx + i] < hoch * 0.6 ? hoch * 0.9 : werte[j * nx + i];
    }
    var aus = new Uint8Array(b * h);
    for (y = 0; y < h; y++) {
      var gy = Math.min(ny - 1, Math.max(0, (y + 0.5) / kz - 0.5)), j0 = gy | 0, j1 = Math.min(j0 + 1, ny - 1), fy = gy - j0;
      for (x = 0; x < b; x++) {
        var gx = Math.min(nx - 1, Math.max(0, (x + 0.5) / kz - 0.5)), i0 = gx | 0, i1 = Math.min(i0 + 1, nx - 1), fx = gx - i0;
        aus[y * b + x] = (glatt[j0 * nx + i0] * (1 - fx) + glatt[j0 * nx + i1] * fx) * (1 - fy)
                       + (glatt[j1 * nx + i0] * (1 - fx) + glatt[j1 * nx + i1] * fx) * fy;
      }
    }
    return aus;
  }
  // Filter an Ort und Stelle: dokument (schwarz auf weiss), grau, farbe,
  // original. Das Papier wird ueberall weiss, auch im Schatten.
  function filtern(d, b, h, art) {
    if (art === "original") return d;
    var n = b * h, grau = grauVon(d, n), pap = papier(grau, b, h), kurve = new Uint8Array(1025), i, t;
    // Dokument: ab 88 Prozent Papierhelligkeit weiss, unter 42 schwarz,
    // dazwischen weich, damit Schrift nicht ausfranst und Bleistift bleibt
    for (i = 0; i <= 1024; i++) { t = Math.max(0, Math.min(1, (i / 1024 - 0.42) / 0.46)); kurve[i] = Math.round(255 * Math.pow(t, 1.25)); }
    for (i = 0; i < n; i++) {
      var o = i * 4, bg = Math.max(pap[i], 24);
      if (art === "dokument") {
        d[o] = d[o + 1] = d[o + 2] = kurve[Math.min(1024, (grau[i] * 1024 / bg) | 0)];
      } else if (art === "grau") {
        d[o] = d[o + 1] = d[o + 2] = Math.min(255, grau[i] * 262 / bg);
      } else {
        var f = 262 / bg;
        d[o] = Math.min(255, d[o] * f); d[o + 1] = Math.min(255, d[o + 1] * f); d[o + 2] = Math.min(255, d[o + 2] * f);
      }
    }
    return d;
  }

  // Was auf dem Blatt steht, gerade gezogen, in 24 x 24 Feldern: dasselbe
  // Blatt bleibt sich aehnlich, auch anders gehalten. Gemessen an Textseiten
  // in gleicher Aufmachung: dasselbe ab 0,85, ein anderes bis 0,76.
  var GLEICH = 0.81;
  function inhalt(g) {
    var a = new Float32Array(576), i;
    for (i = 0; i < g.length; i++) a[((i / 192 | 0) >> 3) * 24 + ((i % 192) >> 3)] += g[i] / 64;
    return a;
  }
  // Version 2.21: spiegelt sich eine Lampe im Blatt? g ist das gerade gezogene
  // Blatt, 192 x 192. Gesucht wird ein zusammenhaengender, ausgefressener
  // Fleck, um den herum das Papier deutlich dunkler ist. Ein rundum helles
  // Blatt und ein Fenster von der Seite (wird nach und nach heller) sind keiner.
  function lichtfleck(g) {
    var n = 48, hell = new Uint8Array(n * n), voll = new Uint8Array(n * n), i, j, x, y;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var hi = 0, lo = 255;
      for (y = 0; y < 4; y++) for (x = 0; x < 4; x++) { var v = g[(j * 4 + y) * 192 + i * 4 + x]; if (v > hi) hi = v; if (v < lo) lo = v; }
      hell[j * n + i] = hi; if (lo >= 247) voll[j * n + i] = 1;
    }
    for (i = 0; i < n * n; i++) {
      if (voll[i] !== 1) continue;
      var liste = [i], x0 = n, x1 = 0, y0 = n, y1 = 0;
      voll[i] = 2;
      for (var k = 0; k < liste.length; k++) {
        x = liste[k] % n; y = liste[k] / n | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(function (p) {
          var o = p[1] * n + p[0];
          if (p[0] >= 0 && p[1] >= 0 && p[0] < n && p[1] < n && voll[o] === 1) { voll[o] = 2; liste.push(o); }
        });
      }
      if (liste.length < 16 || liste.length > n * n * 0.3 || liste.length < (x1 - x0 + 1) * (y1 - y0 + 1) * 0.45) continue;
      // Papierhelligkeit ein Stueck weiter draussen, ohne die Schrift
      var ring = [];
      for (y = Math.max(0, y0 - 6); y <= Math.min(n - 1, y1 + 6); y++) for (x = Math.max(0, x0 - 6); x <= Math.min(n - 1, x1 + 6); x++) {
        if (x < x0 - 3 || x > x1 + 3 || y < y0 - 3 || y > y1 + 3) ring.push(hell[y * n + x]);
      }
      ring.sort(function (a, b) { return a - b; });
      if (ring.length >= 20 && ring[ring.length * 0.75 | 0] < 236) return true;
    }
    return false;
  }
  // 1 heisst gleich, 0 hat nichts miteinander zu tun
  function aehnlich(a, b) {
    if (!a || !b) return 0;
    var n = a.length, ma = 0, mb = 0, ab = 0, aa = 0, bb = 0, i;
    for (i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
    for (i = 0; i < n; i++) { var p = a[i] / ma - 1, q = b[i] / mb - 1; ab += p * q; aa += p * p; bb += q * q; }
    // Zwei leere Blaetter: da ist nichts, was sich aehneln koennte
    if (aa / n < 0.0002 && bb / n < 0.0002) return 1;
    return ab / (Math.sqrt(aa * bb) || 1);
  }

  // Version 2.20: wie scharf ist die Schrift? An jeder Kante: wie viel vom
  // Unterschied zwischen hell und dunkel liegt auf zwei Pixeln. 1 ist ein
  // harter Rand, verwischt verteilt er sich. Waagerecht und senkrecht
  // getrennt, denn verwackelt ist oft nur eine Richtung. null: keine Kanten.
  function schaerfe(g, b, h) {
    var w = steilheit(g, b, h, 45);
    if (w !== null) return w;
    // Ganz verwischt ist Schrift so blass, dass sie wie ein leeres Blatt
    // aussieht. Auf halber Groesse rauscht es weniger, da reicht weniger
    // Unterschied; blasser, aber scharfer Druck bleibt dort steil.
    var nb = b >> 1, nh = h >> 1, k = new Uint8Array(nb * nh);
    for (var y = 0; y < nh; y++) for (var x = 0; x < nb; x++) { var o = 2 * y * b + 2 * x; k[y * nb + x] = (g[o] + g[o + 1] + g[o + b] + g[o + b + 1]) >> 2; }
    return steilheit(weich(k, nb, nh), nb, nh, 9);
  }
  function steilheit(g, b, h, mindest) {
    var best = null;
    [1, b].forEach(function (s) {
      var w = [];
      for (var y = 8; y < h - 8; y += 3) for (var x = 8; x < b - 8; x += 3) {
        var i = y * b + x, lo = 255, hi = 0, steil = 0;
        for (var k = -7; k <= 7; k++) {
          var v = g[i + k * s], d = Math.abs(g[i + (k + 1) * s] - g[i + (k - 1) * s]);
          if (v < lo) lo = v; if (v > hi) hi = v; if (d > steil) steil = d;
        }
        if (hi - lo > mindest) w.push(Math.min(1, steil / (hi - lo)));
      }
      if (w.length < 60) return;
      w.sort(function (a, z) { return a - z; });
      var m = w[w.length >> 1];
      if (best === null || m < best) best = m;
    });
    return best;
  }

  // Darunter liest man normale Schrift nur noch mit Muehe (gemessen an
  // drei Pixel breiten Strichen, drei Pixel weit verwischt)
  var UNSCHARF = 0.45;
  function schaerfeMitte(d, b, h, q) {
    var n = Math.min(560, b, h), x0 = (b - n) >> 1, y0 = (h - n) >> 1, g = new Uint8Array(n * n);
    if (q) { x0 = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4 - n / 2; y0 = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4 - n / 2; }
    x0 = Math.max(0, Math.min(b - n, Math.round(x0))); y0 = Math.max(0, Math.min(h - n, Math.round(y0)));
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) g[y * n + x] = lum(d, ((y + y0) * b + x + x0) * 4);
    return schaerfe(g, n, n);
  }

  // Seite richtig herum (aus Fassung 336): quer zu den Textzeilen schwankt
  // das Profil stark. Welches Ende vorn ist, sagt der Flatterrand. Liefert
  // Vierteldrehungen, und 0, wenn es nicht eindeutig ist.
  function ausrichtung(grau, b, h) {
    var rx = Math.round(b * 0.04), ry = Math.round(h * 0.04);
    var zeilen = new Float32Array(h), spalten = new Float32Array(b), n = 0, x, y;
    for (y = ry; y < h - ry; y++) for (x = rx; x < b - rx; x++) if (grau[y * b + x] < 128) { zeilen[y]++; spalten[x]++; n++; }
    var innen = (b - 2 * rx) * (h - 2 * ry);
    if (n < innen * 0.003 || n > innen * 0.35) return 0;
    function schwankung(p, von, bis) {
      var m = 0, v = 0, i;
      for (i = von; i < bis; i++) m += p[i];
      m /= (bis - von);
      for (i = von; i < bis; i++) v += (p[i] - m) * (p[i] - m);
      return m ? v / (bis - von) / (m * m) : 0;
    }
    var sz = schwankung(zeilen, ry, h - ry), ss = schwankung(spalten, rx, b - rx), quer = ss > sz * 1.3;
    if (!quer && !(sz > ss * 1.3)) return 0;
    var prof = quer ? spalten : zeilen, lv = quer ? rx : ry, lb = quer ? b - rx : h - ry, qv = quer ? ry : rx, qb = quer ? h - ry : b - rx;
    var schwelle = Math.max(1, n / (lb - lv) * 0.3), anf = [], end = [], l = lv;
    while (l < lb) {
      if (prof[l] <= schwelle) { l++; continue; }
      var von = l, a = qb, e = -1;
      while (l < lb && prof[l] > schwelle) l++;
      for (var k = von; k < l; k++) for (var q = qv; q < qb; q++) {
        if ((quer ? grau[q * b + k] : grau[k * b + q]) < 128) { if (q < a) a = q; if (q > e) e = q; }
      }
      if (e > a) { anf.push(a); end.push(e); }
    }
    if (anf.length < 4) return 0;
    function streuung(w) {
      var s = w.slice().sort(function (p, r) { return p - r; }), m = s[s.length >> 1];
      var d = w.map(function (v) { return Math.abs(v - m); }).sort(function (p, r) { return p - r; });
      return d[d.length >> 1];
    }
    var eps = (qb - qv) * 0.01, sa = streuung(anf) + eps, se = streuung(end) + eps;
    if (sa * 2.5 < se) return quer ? 3 : 0;
    if (se * 2.5 < sa) return quer ? 1 : 2;
    return 0;
  }

  // Ein Bild der laufenden Kamera (klein): wo ist das Blatt, wie hell ist es
  function sucheImBild(d, b, h) {
    var g = grauVon(d, b * h), f = blattFinden(d, b, h), s = 0;
    for (var i = 0; i < g.length; i += 7) s += g[i];
    var gerade = f ? grauVon(entzerren(d, b, h, f.q, 192, 192), 192 * 192) : null;
    return { q: f && f.q, guete: f ? f.guete : 0, licht: s / Math.ceil(g.length / 7), inhalt: gerade && inhalt(gerade), fleck: !!gerade && lichtfleck(gerade) };
  }
  // Ecken im grossen Bild: klein suchen, gross nachziehen. "nahe" ist, was
  // die Kamera zuletzt sah - es gewinnt, wenn hier etwas ganz anderes kommt.
  function eckenGenau(d, b, h, nahe) {
    var gross = Math.max(b, h), f = Math.min(1, 320 / gross), kb = Math.max(1, Math.round(b * f)), kh = Math.max(1, Math.round(h * f));
    var g = blattFinden(kleiner(d, b, h, kb, kh), kb, kh), q = g && g.q.map(function (p) { return [p[0] * b / kb, p[1] * h / kh]; });
    if (nahe && (!q || bewegung(q, nahe, gross) > 0.08)) q = nahe;
    if (!q) return null;
    var f2 = Math.min(1, 1400 / gross), mb = Math.max(1, Math.round(b * f2)), mh = Math.max(1, Math.round(h * f2));
    var grau = papierheit(f2 < 1 ? kleiner(d, b, h, mb, mh) : d, mb * mh);
    return verfeinern(grau, mb, mh, q.map(function (p) { return [p[0] * mb / b, p[1] * mh / h]; }))
      .map(function (p) { return [p[0] * b / mb, p[1] * h / mh]; });
  }
  // Eine Seite fertig rechnen. a: { b, h, ecken, nahe, suchen, drehen,
  // dreh, filter, max }. Liefert { bild, b, h, ecken, dreh, gefunden }.
  function seiteRechnen(d, a) {
    var q = a.ecken, gefunden = true, dreh = a.dreh || 0;
    if (a.suchen) { q = eckenGenau(d, a.b, a.h, a.nahe); gefunden = !!q; }
    if (!q) q = [[0, 0], [a.b, 0], [a.b, a.h], [0, a.h]];
    var scharf = a.suchen ? schaerfeMitte(d, a.b, a.h, q) : null, fleck = !!a.suchen && gefunden && lichtfleck(grauVon(entzerren(d, a.b, a.h, q, 192, 192), 192 * 192));
    if (a.drehen) {
      var m = zielMasse(q, a.b, a.h, 700), probe = filtern(entzerren(d, a.b, a.h, q, m[0], m[1]), m[0], m[1], "dokument");
      dreh = ausrichtung(grauVon(probe, m[0] * m[1]), m[0], m[1]);
    }
    var z = gedreht(q, dreh), mass = zielMasse(z, a.b, a.h, a.max || 2200);
    var bild = filtern(entzerren(d, a.b, a.h, z, mass[0], mass[1]), mass[0], mass[1], a.filter);
    return { bild: bild, b: mass[0], h: mass[1], ecken: q, dreh: dreh, gefunden: gefunden, scharf: scharf, fleck: fleck };
  }
  function rechne(was, d, a) { return was === "suche" ? sucheImBild(d, a.b, a.h) : was === "ecken" ? { ecken: eckenGenau(d, a.b, a.h) } : seiteRechnen(d, a); }

  // JPEG gleich im Worker schreiben. canvas.toBlob() in der Seite wartet auf
  // Leerlauf, und das dauerte je Seite bis zu einigen Sekunden. Kann der
  // Browser es hier nicht, kommen die Pixel zurueck, und die Seite schreibt.
  function packen(e, d, a) {
    if (!e.bild || !a.guete || typeof OffscreenCanvas === "undefined") return Promise.resolve(e);
    function blob(p, b, h, guete) {
      var c = new OffscreenCanvas(b, h);
      c.getContext("2d").putImageData(new ImageData(p, b, h), 0, 0);
      return c.convertToBlob({ type: "image/jpeg", quality: guete });
    }
    return Promise.resolve().then(function () {
      return Promise.all([blob(e.bild, e.b, e.h, a.guete), a.roh ? blob(d, a.b, a.h, 0.92) : null]);
    }).then(function (f) { e.blob = f[0]; e.roh = f[1]; e.bild = null; return e; }, function () { return e; });
  }

  // ---- Als Worker geladen: nur rechnen
  if (typeof document === "undefined" && typeof global.importScripts === "function") {
    global.onmessage = function (ev) {
      var m = ev.data;
      try {
        var d = new Uint8ClampedArray(m.puffer);
        packen(rechne(m.was, d, m.a), d, m.a).then(function (e) { global.postMessage({ nr: m.nr, e: e }, e.bild ? [e.bild.buffer] : []); });
      } catch (f) { global.postMessage({ nr: m.nr, fehler: String(f && f.message || f) }); }
    };
    return;
  }

  // ==================================================================
  // Verfolgen: was die Kamera von Bild zu Bild sieht
  // ==================================================================
  // Dieselben vier Ecken, so gezaehlt, dass sie zu den vorigen passen: liegt
  // das Blatt schraeg, springt "oben links" sonst von Bild zu Bild
  function angleichen(q, vorher) {
    if (!vorher) return q;
    var best = q, w = Infinity;
    for (var n = 0; n < 4; n++) { var k = gedreht(q, n), b = bewegung(k, vorher, 1); if (b < w) { w = b; best = k; } }
    return best;
  }
  var RUHE = 850;
  // z: Zustand, m: { q, guete, licht, inhalt, b, h } vom Rechner. Der Rahmen
  // laeuft geglaettet mit, ein einzelnes verpasstes Bild stoert nicht, und
  // ein Sprung gilt erst, wenn das naechste Bild ihn bestaetigt.
  // Liefert { q, ruhig (0 bis 1), lage, ausloesen }.
  function verfolgen(z, m, jetzt, auto) {
    var gross = Math.max(m.b, m.h), q = m.q && m.guete >= 0.6 ? angleichen(m.q, z.q) : null;
    if (!q) {
      if (jetzt - (z.gesehen || 0) > 300) z.seit = jetzt;
      if (jetzt - (z.gesehen || 0) > 600) { z.q = null; z.neu = null; }
      // War das Blatt laenger weg, liegt danach ein anderes da
      if (z.sperre && jetzt - (z.gesehen || 0) > 900) z.sperre = null;
    } else {
      var w = bewegung(z.q, q, gross);
      if (!z.q) { z.q = q; z.seit = jetzt; z.neu = null; }
      else if (w > 0.07) {
        z.seit = jetzt;
        if (bewegung(z.neu, q, gross) < 0.04) { z.q = q; z.neu = null; } else z.neu = q;
      } else {
        var zieh = w > 0.014 ? 0.75 : 0.35;
        if (w > 0.014) z.seit = jetzt;
        z.neu = null;
        z.q = z.q.map(function (p, i) { return [p[0] + (q[i][0] - p[0]) * zieh, p[1] + (q[i][1] - p[1]) * zieh]; });
      }
      z.gesehen = jetzt; z.inhalt = m.inhalt;
    }
    if (!z.q) return { q: null, ruhig: 0, lage: m.licht < 45 ? "dunkel" : "leer", ausloesen: false };
    var rand = z.q.some(function (p) { return p[0] < 1.5 || p[1] < 1.5 || p[0] > m.b - 1.5 || p[1] > m.h - 1.5; });
    var klein = flaeche(z.q) < m.b * m.h * 0.14;
    var gleich = !!z.sperre && !!z.inhalt && aehnlich(z.inhalt, z.sperre) > GLEICH;
    // Ein Lichtfleck haelt die Automatik auf, aber nicht ewig: manchmal laesst
    // sich die Lampe nicht umgehen, und lesbar ist es oft trotzdem
    if (m.fleck) { if (!z.fleck) z.fleck = jetzt; z.fleckZuletzt = jetzt; }
    else if (z.fleck && jetzt - z.fleckZuletzt > 500) z.fleck = 0;
    var fleck = !!z.fleck && jetzt - z.fleck < 2600;
    if (gleich || klein || rand || fleck) z.seit = jetzt;
    var ruhig = Math.max(0, Math.min(1, (jetzt - z.seit) / RUHE));
    return { q: z.q, ruhig: auto ? ruhig : 0, lage: gleich ? "schon" : klein ? "klein" : rand ? "rand" : fleck ? "fleck" : "gut", ausloesen: !!(auto && q && ruhig >= 1 && m.guete >= 0.7) };
  }
  // Punkt nach n Vierteldrehungen im Uhrzeigersinn; b und h vor der Drehung
  function drehPunkt(p, b, h, n) {
    for (n = ((n % 4) + 4) % 4; n > 0; n--) { p = [h - p[1], p[0]]; var t = b; b = h; h = t; }
    return p;
  }

  // ==================================================================
  // Oberflaeche
  // ==================================================================
  function el(tag, attr, kinder) {
    var e = document.createElement(tag);
    Object.keys(attr || {}).forEach(function (k) {
      if (k === "text") e.textContent = attr[k];
      else if (k === "class") e.className = attr[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attr[k]);
      else if (attr[k] != null) e.setAttribute(k, attr[k]);
    });
    (kinder || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function weg(e) { if (e && e.parentNode) e.parentNode.removeChild(e); }
  function leer(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  var FILTER = [["dokument", "Dokument"], ["grau", "Grau"], ["farbe", "Farbe"], ["original", "Original"]];
  var MAX_QUELLE = 2600, MAX_SEITE = 2200, DATEI = document.currentScript && document.currentScript.src;

  // Rechnet im Worker; kommt der nicht hoch, in der Seite selbst. "holen"
  // liefert die Pixel jedes Mal frisch, denn der Worker nimmt sie mit.
  function rechner() {
    var w = null, nr = 0, offen = {};
    function ohne() {
      var alt = offen; offen = {};
      if (w) { w.terminate(); w = null; }
      Object.keys(alt).forEach(function (k) { alt[k].nein({ ohneWorker: true }); });
    }
    try { w = DATEI && global.Worker ? new Worker(DATEI) : null; } catch (e) { w = null; }
    if (w) {
      w.onmessage = function (ev) {
        var a = offen[ev.data.nr]; if (!a) return;
        delete offen[ev.data.nr];
        if (ev.data.fehler) a.nein(new Error(ev.data.fehler)); else a.ok(ev.data.e);
      };
      w.onerror = ohne;
    }
    function selbst(was, holen, a) {
      return new Promise(function (ok, nein) { setTimeout(function () { try { ok(rechne(was, holen(), a)); } catch (e) { nein(e); } }, 0); });
    }
    return {
      frage: function (was, holen, a) {
        if (!w) return selbst(was, holen, a);
        return new Promise(function (ok, nein) {
          var d = holen(), n = ++nr;
          offen[n] = { ok: ok, nein: nein };
          w.postMessage({ nr: n, was: was, puffer: d.buffer, a: a }, [d.buffer]);
        }).catch(function (e) { if (e && e.ohneWorker) return selbst(was, holen, a); throw e; });
      },
      zu: function () { offen = {}; if (w) { w.terminate(); w = null; } }
    };
  }
  function leinwand(b, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b)); c.height = Math.max(1, Math.round(h)); return c; }
  // Speicher sofort hergeben: iPhones haben fuer Zeichenflaechen eine Grenze
  function freigeben(c) { c.width = 0; c.height = 0; }
  function pixel(c) { return c.getContext("2d").getImageData(0, 0, c.width, c.height).data; }
  function alsBlob(c, guete) { return new Promise(function (ok, nein) { c.toBlob(function (b) { if (b) ok(b); else nein(new Error("Bild zu groß")); }, "image/jpeg", guete); }); }
  function bildLaden(blob, max) {
    return new Promise(function (ok, nein) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = leinwand(img.naturalWidth * f, img.naturalHeight * f);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); nein(new Error("Bild nicht lesbar")); };
      img.src = url;
    });
  }
  function zeitName() {
    var d = new Date(), z = function (n) { return ("0" + n).slice(-2); };
    return "Scan " + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + "-" + z(d.getMinutes());
  }
  function merken(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // Version 2.21: ein angefangener Scan ueberlebt einen Anruf oder ein
  // geschlossenes Fenster. Die Fotos liegen je Seite einmal in "bilder",
  // alles andere (Reihenfolge, Ecken, Filter) in einem einzigen "kopf", der
  // bei jeder Aenderung neu geschrieben wird. Nur auf diesem Geraet, hoechstens
  // zwei Tage; beim Abmelden loescht geraetLeeren() in mitglieder.js alles.
  var ENTWURF = "esrw-scan-entwurf", ENTWURF_TAGE = 2;
  function entwurfDb(modus, tun) {
    return new Promise(function (ok, nein) {
      if (!global.indexedDB) return nein(new Error("kein IndexedDB"));
      var a = indexedDB.open(ENTWURF, 1);
      a.onupgradeneeded = function () { a.result.createObjectStore("kopf"); a.result.createObjectStore("bilder"); };
      a.onerror = function () { nein(a.error); };
      a.onsuccess = function () {
        var db = a.result, t = db.transaction(["kopf", "bilder"], modus), r = tun(t.objectStore("kopf"), t.objectStore("bilder"));
        db.onversionchange = function () { db.close(); };
        t.oncomplete = function () { db.close(); ok(r); };
        t.onerror = t.onabort = function () { db.close(); nein(t.error); };
      };
    });
  }
  // Der Merker im localStorage: danach raeumt mitglieder.js beim Start auf,
  // auch wenn niemand mehr scannt
  function entwurfWeg() { try { localStorage.removeItem("scan-entwurf"); } catch (e) {} return entwurfDb("readwrite", function (k, b) { k.clear(); b.clear(); }).catch(function () {}); }
  // Gilt der abgelegte Scan noch, und fuer dieses Konto? (ohne DOM, im Test)
  function entwurfGilt(k, konto, jetzt) {
    return !!(k && konto && k.konto === konto && k.seiten && k.seiten.length && jetzt - k.zeit < ENTWURF_TAGE * 864e5 && jetzt >= k.zeit - 36e5);
  }
  function entwurfLesen(konto) {
    var k, b = {};
    return entwurfDb("readonly", function (kopf, bilder) {
      kopf.get("scan").onsuccess = function (ev) { k = ev.target.result; };
      bilder.openCursor().onsuccess = function (ev) { var c = ev.target.result; if (c) { b[c.key] = c.value; c.continue(); } };
    }).then(function () {
      if (k) k.seiten = (k.seiten || []).filter(function (s) { return b[s.id]; });
      if (entwurfGilt(k, konto, Date.now())) { k.bilder = b; return k; }
      return k || Object.keys(b).length ? entwurfWeg().then(function () { return null; }) : null;
    }).catch(function () { return null; });
  }

  // opt: { titel, pdf: function (bilder) -> Promise<Blob>, filter, konto,
  //        spiel: { kennung, paarung } } - ohne konto gibt es keinen Entwurf
  // Liefert ein File (JPEG oder PDF) oder null, wenn abgebrochen.
  function oeffnen(opt) {
    opt = opt || {};
    return new Promise(function (fertig) {
      var seiten = [], strom = null, spur = null, video = null, rahmen = null, timer = null, lauf = 0, zu = false, sichert = false;
      var autoAn = localStorage.getItem("scanner_auto") !== "0", lichtAn = false;
      var filter = opt.filter || localStorage.getItem("scanner_filter") || "dokument";
      if (!FILTER.some(function (f) { return f[0] === filter; })) filter = "dokument";
      var z = {}, stand = null, ersatz = null, meldungBis = 0, schicht = null;
      var live = rechner(), presse = rechner();
      var vorherScroll = document.documentElement.style.overflow, vorherFokus = document.activeElement;
      document.documentElement.style.overflow = "hidden";

      // ---- Geruest
      var abbrechen = el("button", { type: "button", class: "scanner-text", text: "Abbrechen", onclick: function () { abbruch(); } });
      var kopf = el("div", { class: "scanner-kopf" }, [abbrechen, el("b", { text: (opt.titel || "Dokument").replace(/ scannen$/, "") }), el("span", { class: "scanner-platz" })]);
      var buehne = el("div", { class: "scanner-buehne" });
      // Version 2.21: eine misslungene Aufnahme mit einem Tipp wieder weg
      var letzte = null, letzteUhr = null;
      var wegKnopf = el("button", { type: "button", class: "scanner-weg weg", text: "Verwerfen", onclick: function () {
        var s = letzte, j = seiten.indexOf(s); wegZeigen(null);
        if (j < 0 || sichert) return;
        s.marke++; if (s.url) URL.revokeObjectURL(s.url);
        seiten.splice(j, 1);
        // Dasselbe Blatt darf gleich noch einmal, aber erst nach einer Pause:
        // sonst loest die Automatik aus, ehe die Hand aus dem Bild ist
        z.sperre = null; z.seit = Date.now() + 1500;
        leisteZeichnen(); melden("Seite verworfen");
      } });
      function wegZeigen(s) {
        letzte = s; clearTimeout(letzteUhr); wegKnopf.classList.toggle("weg", !s);
        if (s) { wegKnopf.textContent = "Seite " + (seiten.indexOf(s) + 1) + " verwerfen"; letzteUhr = setTimeout(function () { wegZeigen(null); }, 5000); }
      }
      var tipp = el("p", { class: "scanner-tipp gross", "aria-live": "polite" });
      var lichtKnopf = el("button", { type: "button", class: "scanner-auto weg", "aria-pressed": "false", text: "Licht", onclick: function () { lichtSetzen(!lichtAn); } });
      var autoKnopf = el("button", { type: "button", class: "scanner-auto", onclick: function () { autoAn = !autoAn; merken("scanner_auto", autoAn ? "1" : "0"); z.seit = Date.now(); schalter(); hinweis(); } });
      var fotoKnopf = el("button", { type: "button", class: "scanner-auto", text: "Fotos", "aria-label": "Fotos vom Gerät wählen", onclick: function () { waehler.click(); } });
      var schalterReihe = el("div", { class: "scanner-schalter" }, [lichtKnopf, autoKnopf, fotoKnopf]);
      var leiste = el("div", { class: "scanner-seiten" });
      var ausloeser = el("button", { type: "button", class: "scanner-ausloeser ring", "aria-label": "Aufnehmen", onclick: function () { aufnehmen(); } }, [el("i")]);
      var sichern = el("button", { type: "button", class: "scanner-sichern", onclick: function () { speichern(); } });
      var fuss = el("div", { class: "scanner-fuss" }, [leiste, ausloeser, sichern]);
      var waehler = el("input", { type: "file", accept: "image/*", multiple: "", class: "scanner-datei" });
      var waehlerKamera = el("input", { type: "file", accept: "image/*", capture: "environment", class: "scanner-datei" });
      var wurzel = el("div", { class: "scanner neu", role: "dialog", "aria-modal": "true", "aria-label": opt.titel || "Dokument scannen" }, [kopf, buehne, tipp, schalterReihe, fuss, waehler, waehlerKamera]);
      document.body.appendChild(wurzel);
      [waehler, waehlerKamera].forEach(function (w) {
        w.addEventListener("change", function () { var f = [].slice.call(w.files || []); w.value = ""; dateienLesen(f); });
      });
      function schalter() {
        autoKnopf.textContent = autoAn ? "Automatisch" : "Von Hand";
        autoKnopf.classList.toggle("an", autoAn); autoKnopf.setAttribute("aria-pressed", autoAn ? "true" : "false");
      }
      function lichtSetzen(an) {
        if (!spur || !spur.applyConstraints) return;
        spur.applyConstraints({ advanced: [{ torch: an }] }).then(function () {
          lichtAn = an; lichtKnopf.classList.toggle("an", an); lichtKnopf.setAttribute("aria-pressed", an ? "true" : "false");
        }).catch(function () { melden("Das Licht lässt sich hier nicht schalten."); });
      }
      function taste(ev) {
        if (ev.key !== "Escape") return;
        ev.preventDefault();
        if (schicht) schicht.zurueck(); else abbruch();
      }
      document.addEventListener("keydown", taste);

      // Eine Meldung bleibt zwei Sekunden stehen, dann wieder der Tipp zur Lage
      function melden(text) { tipp.textContent = text; meldungBis = Date.now() + 2200; }
      function hinweis() {
        if (Date.now() < meldungBis) return;
        var t = "";
        if (strom) {
          var l = stand ? stand.lage : "leer";
          t = l === "dunkel" ? (!lichtKnopf.classList.contains("weg") && !lichtAn ? "Zu dunkel. Schalte das Licht ein." : "Zu dunkel. Mehr Licht hilft.")
            : l === "leer" ? (ersatz ? "Seite neu aufnehmen: Blatt ins Bild halten" : "Blatt ins Bild halten")
            : l === "klein" ? "Näher heran" : l === "rand" ? "Ganzes Blatt ins Bild"
            : l === "fleck" ? (lichtAn ? "Lichtfleck auf dem Blatt. Licht aus hilft." : "Lichtfleck auf dem Blatt. Leicht kippen.")
            : l === "schon" ? "Seite ist drin. Nächstes Blatt?"
            : autoAn ? "Ruhig halten …" : "Blatt erkannt. Jetzt auslösen.";
        }
        if (tipp.textContent !== t) tipp.textContent = t;
      }
      function unscharf(s) { return typeof s.scharf === "number" && s.scharf < UNSCHARF; }
      // ---- Entwurf (2.21)
      var abgelegt = {}, entwurfUhr = null, entwurfKette = Promise.resolve(), fragtNoch = !!opt.konto, nummer = 0;
      function entwurfSchreiben() {
        clearTimeout(entwurfUhr); entwurfUhr = null;
        if (!opt.konto || zu || fragtNoch) return;
        entwurfKette = entwurfKette.then(function () {
          if (zu) return;
          var liste = seiten.filter(function (s) { return s.roh && s.ecken; }), da = {};
          if (!liste.length && !Object.keys(abgelegt).length) return;
          liste.forEach(function (s) { if (!s.id) s.id = Date.now() + "-" + (++nummer); da[s.id] = 1; });
          return entwurfDb("readwrite", function (k, b) {
            liste.forEach(function (s) { if (!abgelegt[s.id]) b.put(s.roh, s.id); });
            Object.keys(abgelegt).forEach(function (id) { if (!da[id]) b.delete(id); });
            if (!liste.length) k.clear();
            else k.put({ konto: opt.konto, titel: opt.titel || "", spiel: opt.spiel || null, zeit: Date.now(),
              seiten: liste.map(function (s) { return { id: s.id, ecken: s.ecken, dreh: s.dreh, filter: s.filter, gefunden: s.gefunden, scharf: s.scharf, fleck: s.fleck, wann: s.wann }; }) }, "scan");
          }).then(function () { abgelegt = da; if (liste.length) merken("scan-entwurf", String(Date.now())); });
        }).catch(function () {});
      }
      function entwurfBald() { clearTimeout(entwurfUhr); entwurfUhr = setTimeout(entwurfSchreiben, 400); }
      function entwurfFragen() {
        entwurfLesen(opt.konto).then(function (k) {
          if (zu) return;
          if (!k) { fragtNoch = false; z.seit = Date.now(); if (seiten.length) entwurfBald(); return; }
          var n = k.seiten.length, d = new Date(k.zeit), heute = d.toDateString() === new Date().toDateString();
          // Anderes Spiel oder andere Art: ein Beleg gehoert nur mir, ein
          // Dokument sieht das ganze Gespann. Dann steht Abbrechen vorn.
          var spielAnders = !!(k.spiel && opt.spiel && k.spiel.kennung !== opt.spiel.kennung), artAnders = (k.titel || "") !== (opt.titel || "");
          var fremd = spielAnders || artAnders;
          var text = "Angefangener Scan: " + (n === 1 ? "1 Seite" : n + " Seiten") + " von " + (heute ? "heute" : d.toLocaleDateString("de-DE", { weekday: "long" })) + ", " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
          var zusatz = fremd ? "Achtung, angefangen war er woanders: " + [artAnders ? "„" + k.titel + "“" : "", k.spiel && (spielAnders || !opt.spiel) ? k.spiel.paarung : ""].filter(Boolean).join(", ") + "." : "";
          var box = el("div", { class: "scanner-frage", role: "alertdialog", "aria-label": text });
          function fort() { weg(box); schicht = null; fragtNoch = false; z.seit = Date.now(); }
          // Zurueck schliesst nur den Scanner, der angefangene Scan bleibt
          function spaeter() { weg(box); schicht = null; schliessen(null, true); }
          schicht = { zurueck: spaeter };
          function weiter() {
            fort();
            var kette = Promise.resolve();
            seiten = k.seiten.map(function (x) {
              var s = { id: x.id, roh: k.bilder[x.id], ecken: x.ecken, dreh: x.dreh || 0, filter: x.filter || filter, gefunden: x.gefunden, scharf: x.scharf, fleck: x.fleck, wann: x.wann, laedt: true };
              abgelegt[x.id] = 1;
              kette = s.arbeit = kette.then(function () { return zu || seiten.indexOf(s) < 0 ? null : seiteRechnenLassen(s); });
              return s;
            }).concat(seiten);
            leisteZeichnen(); hinweis();
          }
          var ja = el("button", { type: "button", class: "scanner-knopf" + (fremd ? " leise" : ""), text: fremd ? "Trotzdem hier fortsetzen" : "Fortsetzen", onclick: weiter });
          var neu = el("button", { type: "button", class: "scanner-knopf leise", text: "Löschen und neu anfangen", onclick: function () { fort(); entwurfKette = entwurfKette.then(entwurfWeg); } });
          var zurueck = el("button", { type: "button", class: "scanner-knopf" + (fremd ? "" : " leise"), text: "Abbrechen", onclick: spaeter });
          box.appendChild(el("div", {}, [el("p", { text: text }), zusatz ? el("p", { class: "klein", text: zusatz }) : null].concat(fremd ? [zurueck, ja, neu] : [ja, neu, zurueck])));
          wurzel.appendChild(box); (fremd ? zurueck : ja).focus();
        });
      }
      function leisteZeichnen() {
        entwurfBald();
        leer(leiste);
        seiten.forEach(function (s, i) {
          var b = el("button", { type: "button", class: "scanner-seite" + (s.laedt ? " laedt" : "") + (s.fehler || s.gefunden === false || unscharf(s) || s.fleck ? " pruefen" : ""), "aria-label": "Seite " + (i + 1) + " ansehen", onclick: function () { ansehen(i); } });
          if (s.url) b.appendChild(el("img", { src: s.url, alt: "" }));
          b.appendChild(el("span", { text: String(i + 1) }));
          leiste.appendChild(b);
        });
        leiste.scrollLeft = leiste.scrollWidth;
        sichern.disabled = !seiten.length || sichert;
        sichern.textContent = sichert ? "Moment …" : seiten.length > 1 ? "Sichern (" + seiten.length + ")" : "Sichern";
        if (schicht && schicht.neu) schicht.neu();
      }

      // ---- Seiten
      // s: { roh: Blob, ecken, dreh, filter, fertig: Blob, url, laedt,
      //      gefunden, fehler, arbeit: Promise }
      // Aufgehoben werden JPEGs, keine Zeichenflaechen: zehn Seiten in voller
      // Groesse sprengen sonst den Speicher eines iPhones.
      function seiteRechnenLassen(s, quelle, mehr) {
        var marke = s.marke = (s.marke || 0) + 1;
        s.laedt = true; s.fehler = false;
        s.arbeit = (quelle ? Promise.resolve(quelle) : bildLaden(s.roh, MAX_QUELLE)).then(function (c) {
          var a = { b: c.width, h: c.height, ecken: s.ecken, dreh: s.dreh, filter: s.filter, max: MAX_SEITE, guete: s.filter === "dokument" ? 0.6 : s.filter === "grau" ? 0.65 : 0.75 };
          Object.keys(mehr || {}).forEach(function (k) { a[k] = mehr[k]; });
          return presse.frage("seite", function () { return pixel(c); }, a).then(function (e) { if (!quelle) freigeben(c); e.guete = a.guete; return e; });
        }).then(function (e) {
          if (zu || marke !== s.marke) return;
          s.ecken = e.ecken; s.dreh = e.dreh; if (mehr && mehr.suchen) { s.gefunden = e.gefunden; s.scharf = e.scharf; s.fleck = e.fleck; }
          if (e.roh) s.roh = e.roh;
          var c = e.blob ? null : leinwand(e.b, e.h);
          if (c) c.getContext("2d").putImageData(new ImageData(e.bild, e.b, e.h), 0, 0);
          return (c ? alsBlob(c, e.guete) : Promise.resolve(e.blob)).then(function (blob) {
            if (c) freigeben(c);
            if (zu || marke !== s.marke) return;
            if (s.url) URL.revokeObjectURL(s.url);
            s.fertig = blob; s.url = URL.createObjectURL(blob); s.laedt = false;
          });
        }).catch(function () { if (marke === s.marke) { s.laedt = false; s.fehler = true; } })
          .then(function () { if (!zu && marke === s.marke) leisteZeichnen(); });
        leisteZeichnen();
        return s.arbeit;
      }
      function seiteDazu(c, nahe) {
        var s = { filter: filter, dreh: 0, ecken: null };
        if (ersatz && seiten.indexOf(ersatz) >= 0) {
          s.filter = ersatz.filter;
          if (ersatz.url) URL.revokeObjectURL(ersatz.url);
          ersatz.marke++; seiten[seiten.indexOf(ersatz)] = s;
        } else seiten.push(s);
        ersatz = null;
        s.arbeit = seiteRechnenLassen(s, c, { suchen: true, drehen: true, nahe: nahe, roh: true }).then(function () {
          return s.roh || zu ? null : alsBlob(c, 0.92).then(function (b) { s.roh = b; }).catch(function () { s.fehler = true; });
        }).then(function () {
          freigeben(c);
          if (zu) return;
          if (s.gefunden === false) melden("Ränder nicht erkannt. Seite antippen und zuschneiden.");
          else if (unscharf(s)) melden("Seite " + (seiten.indexOf(s) + 1) + " ist unscharf. Antippen und prüfen.");
          else if (s.fleck) melden("Lichtfleck auf Seite " + (seiten.indexOf(s) + 1) + ". Antippen und prüfen.");
          if (schicht && schicht.neu) schicht.neu();
        });
        return s;
      }
      function dateienLesen(dateien) {
        if (!dateien.length) return;
        var erste = null, kaputt = 0;
        melden(dateien.length > 1 ? "Fotos werden gelesen …" : "Foto wird gelesen …");
        dateien.reduce(function (p, f) {
          return p.then(function () { return zu ? null : bildLaden(f, MAX_QUELLE); }).then(function (c) {
            if (zu || !c) return;
            var s = seiteDazu(c, null); erste = erste || s;
            return Promise.all([s.arbeit, opt.datum ? opt.datum(f).then(function (d) { s.wann = d; }, function () {}) : null]);
          }).catch(function () { kaputt++; });
        }, Promise.resolve()).then(function () {
          if (zu) return;
          if (kaputt) melden(kaputt === 1 ? "Ein Foto ließ sich nicht lesen." : kaputt + " Fotos ließen sich nicht lesen.");
          if (erste && !strom && !schicht && seiten.indexOf(erste) >= 0) ansehen(seiten.indexOf(erste));
        });
      }

      // ---- Kamera
      function kameraStarten() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { ohneKamera("Die Kamera lässt sich hier nicht direkt öffnen."); return; }
        tipp.textContent = "Kamera startet …";
        navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } } })
          .then(function (s) {
            if (zu || strom) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
            strom = s; spur = s.getVideoTracks()[0]; z = {}; stand = null;
            leer(buehne);
            video = el("video", { playsinline: "", muted: "", autoplay: "" }); video.muted = true; video.srcObject = s;
            rahmen = el("canvas", { class: "scanner-rahmen" });
            buehne.appendChild(video); buehne.appendChild(rahmen); buehne.appendChild(wegKnopf);
            video.play().catch(function () {});
            var kann = {}; try { kann = spur.getCapabilities ? spur.getCapabilities() : {}; } catch (e) {}
            lichtAn = false; lichtKnopf.classList.remove("an"); lichtKnopf.classList.toggle("weg", !kann.torch);
            if (kann.focusMode && kann.focusMode.indexOf("continuous") >= 0) spur.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(function () {});
            [ausloeser, autoKnopf, fotoKnopf].forEach(function (k) { k.classList.remove("weg"); });
            lauf++; suchlauf(lauf); zeichnen(lauf); hinweis();
          })
          .catch(function (e) {
            if (zu) return;
            ohneKamera(e && e.name === "NotAllowedError" ? "Kein Zugriff auf die Kamera. Erlaube ihn in den Einstellungen des Handys, oder nimm ein Foto."
              : e && e.name === "NotReadableError" ? "Die Kamera ist gerade von einer anderen App belegt." : "Keine Kamera gefunden.");
          });
      }
      function kameraAus() {
        lauf++; clearTimeout(timer);
        if (strom) strom.getTracks().forEach(function (t) { t.stop(); });
        strom = null; spur = null;
      }
      function ohneKamera(text) {
        kameraAus(); leer(buehne); tipp.textContent = "";
        [ausloeser, autoKnopf, lichtKnopf, fotoKnopf].forEach(function (k) { k.classList.add("weg"); });
        buehne.appendChild(el("div", { class: "scanner-ohne" }, [
          el("p", { text: text }),
          el("button", { type: "button", class: "scanner-knopf", text: "Foto aufnehmen", onclick: function () { waehlerKamera.click(); } }),
          el("button", { type: "button", class: "scanner-knopf leise", text: "Fotos wählen", onclick: function () { waehler.click(); } }),
          navigator.mediaDevices ? el("button", { type: "button", class: "scanner-text", text: "Kamera noch einmal versuchen", onclick: kameraStarten }) : null]));
      }
      // Kommt man aus einer anderen App zurueck, ist die Kamera oft beendet
      function sichtbar() {
        // Jetzt kann die App jederzeit weg sein, nicht erst in 400 ms
        if (document.hidden && entwurfUhr) entwurfSchreiben();
        if (document.hidden || !strom) return;
        if (!spur || spur.readyState === "ended") { kameraAus(); kameraStarten(); } else if (video) video.play().catch(function () {});
      }
      document.addEventListener("visibilitychange", sichtbar);

      var klein = leinwand(1, 1), kc = klein.getContext("2d", { willReadFrequently: true });
      function suchlauf(meiner) {
        if (zu || meiner !== lauf) return;
        function weiter(ms) { if (!zu && meiner === lauf) timer = setTimeout(function () { suchlauf(meiner); }, ms); }
        if (document.hidden || fragtNoch || schicht || sichert || video.readyState < 2 || !video.videoWidth) { z.seit = Date.now(); weiter(150); return; }
        var f = 320 / Math.max(video.videoWidth, video.videoHeight), b = Math.round(video.videoWidth * f), h = Math.round(video.videoHeight * f), t0 = Date.now();
        if (klein.width !== b || klein.height !== h) { klein.width = b; klein.height = h; }
        kc.drawImage(video, 0, 0, b, h);
        live.frage("suche", function () { return kc.getImageData(0, 0, b, h).data; }, { b: b, h: h }).then(function (m) {
          if (zu || meiner !== lauf || schicht || sichert) return;
          m.b = b; m.h = h;
          stand = verfolgen(z, m, Date.now(), autoAn);
          stand.b = b; stand.h = h;
          ausloeser.style.setProperty("--ruhig", String(stand.ruhig));
          hinweis();
          if (stand.ausloesen) aufnehmen(true);
        }).catch(function () {}).then(function () { weiter(Math.max(15, 80 - (Date.now() - t0))); });
      }
      // Der Rahmen gleitet jedes Bild ein Stueck auf die zuletzt gefundene
      // Lage zu, statt mit jeder Messung zu springen
      var zeigt = null, sicht = 0;
      function zeichnen(meiner) {
        if (zu || meiner !== lauf) return;
        requestAnimationFrame(function () { zeichnen(meiner); });
        if (schicht || !video.videoWidth) return;
        var b = buehne.clientWidth, h = buehne.clientHeight, dpr = Math.min(2, global.devicePixelRatio || 1);
        if (rahmen.width !== Math.round(b * dpr) || rahmen.height !== Math.round(h * dpr)) {
          rahmen.width = Math.round(b * dpr); rahmen.height = Math.round(h * dpr); rahmen.style.width = b + "px"; rahmen.style.height = h + "px";
        }
        var g = rahmen.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, b, h);
        var ziel = stand && stand.q;
        sicht += ((ziel ? 1 : 0) - sicht) * 0.25;
        if (ziel) {
          var f = Math.min(b / video.videoWidth, h / video.videoHeight), bb = video.videoWidth * f, hh = video.videoHeight * f;
          var neu = ziel.map(function (p) { return [(b - bb) / 2 + p[0] / stand.b * bb, (h - hh) / 2 + p[1] / stand.h * hh]; });
          zeigt = zeigt && bewegung(zeigt, neu, Math.max(b, h)) < 0.15 ? zeigt.map(function (p, i) { return [p[0] + (neu[i][0] - p[0]) * 0.35, p[1] + (neu[i][1] - p[1]) * 0.35]; }) : neu;
        }
        if (!zeigt || sicht < 0.02) { if (!ziel) zeigt = null; return; }
        var lage = stand ? stand.lage : "", farbe = lage === "schon" ? "120,220,140" : "255,204,0";
        g.beginPath(); zeigt.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
        g.fillStyle = "rgba(" + farbe + "," + (0.2 * sicht) + ")"; g.fill();
        g.strokeStyle = "rgba(" + farbe + "," + ((lage === "klein" || lage === "rand" ? 0.55 : 1) * sicht) + ")"; g.lineWidth = 3; g.lineJoin = "round"; g.stroke();
      }

      // Version 2.20: drei Bilder kurz hintereinander, das schaerfste zaehlt.
      // Ein einzelnes traf oft den Moment, in dem die Hand wackelt oder die
      // Kamera noch scharf stellt. Nie mehr als zwei grosse Flaechen zugleich,
      // sonst wird es am iPhone eng. Loest die App selbst aus und ist auch das
      // beste unscharf, wartet sie noch zweimal, danach nimmt sie es trotzdem.
      var nimmt = false, probe = leinwand(480, 480), pc = probe.getContext("2d", { willReadFrequently: true });
      function aufnehmen(selbst) {
        if (!strom || sichert || nimmt || fragtNoch || !video.videoWidth) return;
        nimmt = true;
        var meiner = lauf, best = null, wert = -1, runde = 0;
        if (!selbst) blitzen();
        function messen(c) {
          var n = Math.min(480, c.width, c.height), mx = c.width / 2, my = c.height / 2;
          if (z.q && stand && stand.b) { mx = 0; my = 0; z.q.forEach(function (p) { mx += p[0] / 4 * c.width / stand.b; my += p[1] / 4 * c.height / stand.h; }); }
          pc.drawImage(c, Math.max(0, Math.min(c.width - n, mx - n / 2)), Math.max(0, Math.min(c.height - n, my - n / 2)), n, n, 0, 0, n, n);
          return schaerfe(grauVon(pc.getImageData(0, 0, n, n).data, n * n), n, n);
        }
        function bild() {
          if (zu || meiner !== lauf || schicht || sichert || !video.videoWidth) { nimmt = false; if (best) freigeben(best); return; }
          var f = Math.min(1, MAX_QUELLE / Math.max(video.videoWidth, video.videoHeight)), c = leinwand(video.videoWidth * f, video.videoHeight * f), w = null;
          c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
          try { w = messen(c); } catch (e) {}
          if (!best || (w !== null && w > wert)) { if (best) freigeben(best); best = c; wert = w === null ? -1 : w; } else freigeben(c);
          // Ohne Schrift (leeres Blatt) gibt es nichts zu vergleichen
          if (++runde < 3 && w !== null) { setTimeout(bild, 70); return; }
          nimmt = false;
          if (selbst && wert >= 0 && wert < UNSCHARF && (z.nochmal || 0) < 2) {
            z.nochmal = (z.nochmal || 0) + 1; z.seit = Date.now(); freigeben(best);
            melden("Noch unscharf. Ruhig halten …");
            return;
          }
          z.nochmal = 0;
          if (selbst) blitzen();
          uebernommen(best);
        }
        bild();
      }
      function blitzen() {
        buehne.classList.remove("blitz"); void buehne.offsetWidth; buehne.classList.add("blitz");
        if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) {} }
      }
      function uebernommen(c) {
        var nahe = z.q && stand && Date.now() - z.gesehen < 700 ? z.q.map(function (p) { return [p[0] * c.width / stand.b, p[1] * c.height / stand.h]; }) : null;
        z.sperre = nahe ? z.inhalt : null; z.seit = Date.now();
        ausloeser.style.setProperty("--ruhig", "0");
        var neuGemacht = !!ersatz, s = seiteDazu(c, nahe);
        // Beim Ersetzen ist die alte Seite schon weg, da gibt es kein Zurueck
        wegZeigen(neuGemacht ? null : s);
        melden("Seite " + (seiten.indexOf(s) + 1) + " aufgenommen");
      }

      // ---- Nachfragen
      function frage(text, ja, dann) {
        var box = el("div", { class: "scanner-frage", role: "alertdialog", "aria-label": text }), vorher = schicht;
        function fort() { weg(box); schicht = vorher; }
        schicht = { zurueck: fort };
        box.appendChild(el("div", {}, [el("p", { text: text }),
          el("button", { type: "button", class: "scanner-knopf rot", text: ja, onclick: function () { fort(); dann(); } }),
          el("button", { type: "button", class: "scanner-knopf leise", text: "Zurück", onclick: fort })]));
        wurzel.appendChild(box);
        box.querySelector("button.leise").focus();
      }
      // Mehrere Quittungen in einem Rutsch: erst am Ende steht fest, ob es
      // Seiten eines Belegs sind oder lauter einzelne. Einen Schalter vorher
      // uebersieht man.
      function stapelFrage() {
        var text = seiten.length + " Seiten: wie sichern?";
        var box = el("div", { class: "scanner-frage", role: "alertdialog", "aria-label": text }), vorher = schicht;
        function fort() { weg(box); schicht = vorher; }
        schicht = { zurueck: fort };
        function knopf(t, art, klasse) { return el("button", { type: "button", class: "scanner-knopf" + (klasse || ""), text: t, onclick: function () { fort(); speichern(art); } }); }
        var erster = knopf("Jede Seite ist ein eigener Beleg", "einzeln");
        box.appendChild(el("div", {}, [el("p", { text: text }), erster, knopf("Alles in eine Datei", "eine"),
          el("button", { type: "button", class: "scanner-knopf leise", text: "Zurück", onclick: fort })]));
        wurzel.appendChild(box); erster.focus();
      }
      function abbruch() {
        // Solange nicht gefragt ist, gehoert der abgelegte Scan noch niemandem
        if (fragtNoch) { schliessen(null, true); return; }
        if (!seiten.length) { schliessen(null); return; }
        frage(seiten.length === 1 ? "Die aufgenommene Seite verwerfen?" : seiten.length + " aufgenommene Seiten verwerfen?", "Verwerfen", function () { schliessen(null); });
      }

      // ---- Eine Seite gross ansehen
      function ansehen(i) {
        var s = seiten[i]; if (!s || sichert) return;
        wegZeigen(null);
        var titel = el("b"), bild = el("div", { class: "scanner-gross" }), warnung = el("p", { class: "scanner-tipp" });
        var filterReihe = el("div", { class: "scanner-filter", role: "radiogroup", "aria-label": "Filter" });
        var links = el("button", { type: "button", class: "scanner-knopf leise", text: "Nach vorn", onclick: function () { tauschen(-1); } });
        var rechts = el("button", { type: "button", class: "scanner-knopf leise", text: "Nach hinten", onclick: function () { tauschen(1); } });
        // Alle Seiten auf einmal, aber nacheinander gerechnet: jede braucht ihr
        // Foto in voller Groesse. Wartend gelten sie schon als "laedt", damit
        // "Sichern" auf sie wartet.
        var fuerAlle = el("button", { type: "button", class: "scanner-knopf leise", text: "Filter für alle", onclick: function () {
          var f = s.filter, kette = Promise.resolve();
          seiten.forEach(function (x) {
            if (x.filter === f || !x.roh || !x.ecken) return;
            x.filter = f; x.laedt = true;
            kette = x.arbeit = kette.then(function () { return zu || seiten.indexOf(x) < 0 ? null : seiteRechnenLassen(x); });
          });
          leisteZeichnen();
        } });
        var ordnung = el("div", { class: "scanner-werkzeug" }, [links, rechts, fuerAlle]);
        var vor = el("button", { type: "button", class: "scanner-pfeil links", "aria-label": "Vorige Seite", text: "‹", onclick: function () { blaettern(-1); } });
        var nach = el("button", { type: "button", class: "scanner-pfeil rechts", "aria-label": "Nächste Seite", text: "›", onclick: function () { blaettern(1); } });
        var alle = el("button", { type: "button", class: "scanner-knopf", onclick: function () { zurueck(); speichern(); } });
        var schere = el("button", { type: "button", class: "scanner-knopf leise", text: "Zuschneiden", onclick: function () { zuschneiden(s, neu); } });
        var dreh = el("button", { type: "button", class: "scanner-knopf leise", text: "Drehen", onclick: function () { s.dreh = (s.dreh + 1) % 4; seiteRechnenLassen(s); } });
        var nochmal = el("button", { type: "button", class: "scanner-knopf leise", text: "Neu aufnehmen", onclick: function () { ersatz = s; z.sperre = null; zurueck(); } });
        var box = el("div", { class: "scanner-bearbeiten", role: "dialog", "aria-label": "Seite ansehen" }, [
          el("div", { class: "scanner-kopf" }, [el("button", { type: "button", class: "scanner-text", text: "Zurück", onclick: zurueck }), titel,
            el("button", { type: "button", class: "scanner-text warn", text: "Löschen", onclick: function () { frage("Seite " + (seiten.indexOf(s) + 1) + " löschen?", "Löschen", loeschen); } })]),
          bild, warnung,
          el("div", { class: "scanner-werkzeug" }, [schere, dreh, strom ? nochmal : null]), ordnung, filterReihe,
          el("div", { class: "scanner-werkzeug unten" }, [el("button", { type: "button", class: "scanner-knopf leise", text: "Weitere Seite", onclick: zurueck }), alle])]);
        FILTER.forEach(function (f) {
          filterReihe.appendChild(el("button", { type: "button", role: "radio", "data-f": f[0], text: f[1], onclick: function () {
            if (s.filter === f[0] || !s.roh || !s.ecken) return;
            s.filter = filter = f[0]; merken("scanner_filter", filter); seiteRechnenLassen(s);
          } }));
        });
        // Wischen blaettert, Antippen vergroessert, zwei Finger ziehen auf
        // (2.20): nur so sieht man, ob man das Kleingedruckte lesen kann.
        // zoom und vx/vy gelten von der Mitte der Flaeche aus.
        var zoom = 1, vx = 0, vy = 0, finger = {}, griff = null, gezeigt = null;
        function orte() { return Object.keys(finger).map(function (k) { return finger[k]; }); }
        function ort(ev) { var r = bild.getBoundingClientRect(); return [ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2]; }
        function lage(n, x, y) {
          var b = bild.querySelector("img"); if (!b) return;
          zoom = Math.max(1, Math.min(5, n));
          var rx = Math.max(0, (b.offsetWidth * zoom - bild.clientWidth) / 2), ry = Math.max(0, (b.offsetHeight * zoom - bild.clientHeight) / 2);
          vx = Math.max(-rx, Math.min(rx, x)); vy = Math.max(-ry, Math.min(ry, y));
          b.style.transform = zoom > 1 ? "translate(" + vx + "px," + vy + "px) scale(" + zoom + ")" : "";
          bild.classList.toggle("nah", zoom > 1);
        }
        function anfassen() {
          var o = orte(), m = o.length > 1 ? [(o[0][0] + o[1][0]) / 2, (o[0][1] + o[1][1]) / 2] : o[0];
          griff = o.length ? { m: m, d: o.length > 1 ? abstand(o[0], o[1]) || 1 : 0, zoom: zoom, vx: vx, vy: vy, zwei: o.length > 1 || !!(griff && griff.zwei) } : null;
        }
        bild.addEventListener("pointerdown", function (ev) {
          if (ev.target.tagName === "BUTTON" || orte().length > 1) return;
          finger[ev.pointerId] = ort(ev); try { bild.setPointerCapture(ev.pointerId); } catch (e) {}
          anfassen();
        });
        bild.addEventListener("pointermove", function (ev) {
          if (!finger[ev.pointerId] || !griff) return;
          finger[ev.pointerId] = ort(ev);
          var o = orte(), g = griff;
          if (o.length > 1) {
            var m = [(o[0][0] + o[1][0]) / 2, (o[0][1] + o[1][1]) / 2], n = Math.max(1, Math.min(5, g.zoom * abstand(o[0], o[1]) / g.d));
            lage(n, m[0] - (g.m[0] - g.vx) * n / g.zoom, m[1] - (g.m[1] - g.vy) * n / g.zoom);
          } else if (zoom > 1) lage(zoom, g.vx + o[0][0] - g.m[0], g.vy + o[0][1] - g.m[1]);
        });
        bild.addEventListener("pointerup", function (ev) {
          if (!finger[ev.pointerId]) return;
          var p = ort(ev), g = griff, dx = p[0] - g.m[0], dy = p[1] - g.m[1];
          delete finger[ev.pointerId];
          if (!g.zwei) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { var n = zoom > 1 ? 1 : 2.5; lage(n, p[0] * (1 - n), p[1] * (1 - n)); }
            else if (zoom === 1 && Math.abs(dx) > 50) blaettern(dx < 0 ? 1 : -1);
          }
          if (orte().length) anfassen(); else griff = null;
        });
        bild.addEventListener("pointercancel", function (ev) { delete finger[ev.pointerId]; if (orte().length) anfassen(); else griff = null; });
        function blaettern(n) { var j = seiten.indexOf(s) + n; if (seiten[j]) { s = seiten[j]; neu(); } }
        function tauschen(n) {
          var j = seiten.indexOf(s); if (!seiten[j + n]) return;
          seiten[j] = seiten[j + n]; seiten[j + n] = s; leisteZeichnen();
        }
        function loeschen() {
          var j = seiten.indexOf(s); s.marke++; if (s.url) URL.revokeObjectURL(s.url);
          seiten.splice(j, 1); z.sperre = null;
          if (!seiten.length) { zurueck(); return; }
          s = seiten[Math.min(j, seiten.length - 1)]; leisteZeichnen();
        }
        function neu() {
          var j = seiten.indexOf(s), n = seiten.length, bereit = !!s.roh && !!s.ecken;
          titel.textContent = n > 1 ? "Seite " + (j + 1) + " von " + n : "Seite 1";
          // Dieselbe Seite bleibt vergroessert, auch wenn eine andere fertig wird
          if (gezeigt !== s.url || !bild.querySelector("img")) {
            leer(bild); zoom = 1; vx = vy = 0; bild.classList.remove("nah");
            if (s.url) bild.appendChild(el("img", { src: s.url, alt: "Seite " + (j + 1), draggable: "false" }));
            gezeigt = s.url;
          } else if (zoom > 1) lage(zoom, vx, vy);
          bild.classList.toggle("laedt", !!s.laedt);
          vor.disabled = j <= 0; nach.disabled = j >= n - 1;
          if (n > 1) { bild.appendChild(vor); bild.appendChild(nach); } else { weg(vor); weg(nach); }
          warnung.textContent = s.fehler ? "Diese Seite ließ sich nicht rechnen. Lösch sie oder nimm sie neu auf." : s.gefunden === false ? "Ränder nicht erkannt. Tippe auf „Zuschneiden“."
            : unscharf(s) ? "Die Seite ist unscharf. " + (strom ? "Nimm sie am besten neu auf." : "Prüfe, ob du alles lesen kannst.")
            : s.fleck ? "Lichtfleck auf dem Blatt. Prüfe, ob du alles lesen kannst." : s.url ? "Antippen vergrößert" : "";
          fuerAlle.disabled = !bereit || !seiten.some(function (x) { return x.filter !== s.filter; });
          links.disabled = j <= 0; rechts.disabled = j >= n - 1; ordnung.classList.toggle("weg", n < 2);
          schere.disabled = !bereit; dreh.disabled = !bereit;
          alle.textContent = n > 1 ? "Alle sichern (" + n + ")" : "Sichern";
          [].forEach.call(filterReihe.children, function (b) { var an = b.getAttribute("data-f") === s.filter; b.classList.toggle("an", an); b.setAttribute("aria-checked", an ? "true" : "false"); });
        }
        function zurueck() { weg(box); schicht = null; meldungBis = 0; z.seit = Date.now(); leisteZeichnen(); hinweis(); }
        schicht = { zurueck: zurueck, neu: neu };
        wurzel.appendChild(box); neu();
      }

      // ---- Zuschneiden: vier Ecken und vier Kanten zum Ziehen, mit Lupe.
      // Gezeigt wird das Foto schon richtig herum (dreh), gerechnet in den
      // Punkten des unveraenderten Fotos.
      function zuschneiden(s, danach) {
        var vorher = schicht, c = null, q = null, f = 1, griffe = [];
        var flaech = el("div", { class: "scanner-ecken" }), bild = el("canvas", { class: "scanner-bild" }), linien = el("canvas", { class: "scanner-linien" }), lupe = el("canvas", { class: "scanner-lupe weg", width: "240", height: "240" });
        var tipp2 = el("p", { class: "scanner-tipp", text: "Ecken oder Kanten auf den Rand des Blatts ziehen", "aria-live": "polite" });
        var ok = el("button", { type: "button", class: "scanner-knopf", text: "Übernehmen", disabled: "", onclick: uebernehmen });
        var selbst = el("button", { type: "button", class: "scanner-knopf leise", text: "Automatisch", onclick: function () {
          if (!c) return;
          selbst.disabled = true;
          presse.frage("ecken", function () { return pixel(c); }, { b: c.width, h: c.height }).then(function (e) {
            if (e.ecken) { q = e.ecken; legen(); tipp2.textContent = "Ränder erkannt"; } else tipp2.textContent = "Kein Blatt erkannt. Zieh die Ecken selbst.";
          }).catch(function () { tipp2.textContent = "Das ging nicht. Zieh die Ecken selbst."; }).then(function () { selbst.disabled = false; });
        } });
        var box = el("div", { class: "scanner-bearbeiten", role: "dialog", "aria-label": "Seite zuschneiden" }, [
          el("div", { class: "scanner-kopf" }, [el("button", { type: "button", class: "scanner-text", text: "Zurück", onclick: zurueck }), el("b", { text: "Zuschneiden" }), el("span", { class: "scanner-platz" })]),
          flaech, tipp2,
          el("div", { class: "scanner-werkzeug" }, [selbst, el("button", { type: "button", class: "scanner-knopf leise", text: "Ganzes Bild", onclick: function () { if (c) { q = [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]]; legen(); } } })]),
          el("div", { class: "scanner-werkzeug unten" }, [ok])]);
        flaech.appendChild(bild); flaech.appendChild(linien);
        ["Ecke oben links", "Ecke oben rechts", "Ecke unten rechts", "Ecke unten links", "Kante oben", "Kante rechts", "Kante unten", "Kante links"].forEach(function (name, i) {
          var g = el("button", { type: "button", class: "scanner-griff" + (i > 3 ? " kante" : ""), "aria-label": name + ", mit den Pfeiltasten verschieben" }), von = null;
          g.addEventListener("pointerdown", function (ev) {
            if (!q) return;
            ev.preventDefault(); try { g.setPointerCapture(ev.pointerId); } catch (e) {}
            g.classList.add("zieht"); von = { x: ev.clientX, y: ev.clientY, q: q }; lupeZeigen(i);
          });
          // Der Griff wandert um so viel wie der Finger, springt aber nicht
          // unter ihn: so sieht man die Ecke, die man setzt
          g.addEventListener("pointermove", function (ev) { if (von) { schieben(i, von.q, (ev.clientX - von.x) / f, (ev.clientY - von.y) / f); lupeZeigen(i); } });
          ["pointerup", "pointercancel"].forEach(function (art) { g.addEventListener(art, function () { von = null; g.classList.remove("zieht"); lupe.classList.add("weg"); }); });
          g.addEventListener("keydown", function (ev) {
            var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d || !q) return;
            ev.preventDefault(); var n = (ev.shiftKey ? 10 : 2) / f; schieben(i, q, d[0] * n, d[1] * n);
          });
          griffe.push(g); flaech.appendChild(g);
        });
        flaech.appendChild(lupe);
        function schieben(i, alt, dx, dy) {
          var neu = alt.map(function (p) { return p.slice(); });
          if (i < 4) { neu[i][0] += dx; neu[i][1] += dy; }
          else {
            // Eine Kante geht nur quer zu sich selbst
            var a = i - 4, e = (a + 1) % 4, l = abstand(alt[a], alt[e]) || 1, nx = (alt[e][1] - alt[a][1]) / l, ny = -(alt[e][0] - alt[a][0]) / l, w = dx * nx + dy * ny;
            [a, e].forEach(function (k) { neu[k][0] += nx * w; neu[k][1] += ny * w; });
          }
          neu = neu.map(function (p) { return [Math.max(0, Math.min(c.width, p[0])), Math.max(0, Math.min(c.height, p[1]))]; });
          if (!konvex(neu, 8) || flaeche(neu) < c.width * c.height * 0.01) return;
          q = neu; legen();
        }
        function griffOrt(i) { return i < 4 ? q[i] : [(q[i - 4][0] + q[(i - 3) % 4][0]) / 2, (q[i - 4][1] + q[(i - 3) % 4][1]) / 2]; }
        function lupeZeigen(i) {
          var p = griffOrt(i), g = lupe.getContext("2d"), r = 27 / f;
          g.fillStyle = "#000"; g.fillRect(0, 0, 240, 240);
          g.drawImage(c, p[0] - r, p[1] - r, 2 * r, 2 * r, 0, 0, 240, 240);
          g.strokeStyle = "#ffcc00"; g.lineWidth = 3; g.beginPath();
          q.forEach(function (e, k) { var x = (e[0] - p[0] + r) * 120 / r, y = (e[1] - p[1] + r) * 120 / r; if (k) g.lineTo(x, y); else g.moveTo(x, y); });
          g.closePath(); g.stroke();
          lupe.classList.toggle("rechts", p[0] < c.width / 2); lupe.classList.remove("weg");
        }
        function legen() {
          if (!c || !q) return;
          var b = flaech.clientWidth, h = flaech.clientHeight; f = Math.min(b / c.width, h / c.height);
          var bb = Math.round(c.width * f), hh = Math.round(c.height * f), ox = Math.round((b - bb) / 2), oy = Math.round((h - hh) / 2), dpr = Math.min(2, global.devicePixelRatio || 1);
          if (bild.width !== Math.round(bb * dpr) || bild.height !== Math.round(hh * dpr)) {
            bild.width = Math.round(bb * dpr); bild.height = Math.round(hh * dpr);
            bild.getContext("2d").drawImage(c, 0, 0, bild.width, bild.height);
          }
          bild.style.cssText = "left:" + ox + "px;top:" + oy + "px;width:" + bb + "px;height:" + hh + "px";
          linien.width = b * dpr; linien.height = h * dpr; linien.style.width = b + "px"; linien.style.height = h + "px";
          var g = linien.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
          function weg4() { q.forEach(function (p, i) { if (i) g.lineTo(p[0] * f, p[1] * f); else g.moveTo(p[0] * f, p[1] * f); }); g.closePath(); }
          g.beginPath(); g.rect(0, 0, bb, hh); weg4(); g.fillStyle = "rgba(0,0,0,.5)"; g.fill("evenodd");
          g.beginPath(); weg4(); g.strokeStyle = "#ffcc00"; g.lineWidth = 2; g.stroke();
          griffe.forEach(function (e, i) { var p = griffOrt(i); e.style.left = (ox + p[0] * f) + "px"; e.style.top = (oy + p[1] * f) + "px"; });
        }
        function uebernehmen() {
          var n = s.dreh, b = c.width, h = c.height;
          s.ecken = gedreht(q.map(function (p) { return drehPunkt(p, b, h, 4 - n); }), 4 - n);
          s.gefunden = true; zurueck(); seiteRechnenLassen(s);
        }
        function zurueck() { weg(box); if (c) freigeben(c); c = null; schicht = vorher; danach(); }
        schicht = { zurueck: zurueck, neu: legen };
        wurzel.appendChild(box);
        bildLaden(s.roh, MAX_QUELLE).then(function (roh) {
          if (!box.parentNode) { freigeben(roh); return; }
          var n = s.dreh;
          q = gedreht(s.ecken, n).map(function (p) { return drehPunkt(p, roh.width, roh.height, n); });
          if (n) {
            c = leinwand(n % 2 ? roh.height : roh.width, n % 2 ? roh.width : roh.height);
            var g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate(n * Math.PI / 2); g.drawImage(roh, -roh.width / 2, -roh.height / 2);
            freigeben(roh);
          } else c = roh;
          ok.disabled = false; legen();
        }).catch(function () { tipp2.textContent = "Das Foto ließ sich nicht laden."; });
      }
      function groesseNeu() { if (schicht && schicht.neu) schicht.neu(); }
      window.addEventListener("resize", groesseNeu);

      // ---- Fertig
      function speichern(art) {
        if (!seiten.length || sichert) return;
        if (opt.belege && !art && seiten.length > 1) { stapelFrage(); return; }
        sichert = true; leisteZeichnen(); melden("Seiten werden fertig gerechnet …");
        var name = opt.name || zeitName();
        function warten() {
          var offen = seiten.filter(function (s) { return s.laedt; });
          return offen.length ? Promise.all(offen.map(function (s) { return s.arbeit; })).then(warten) : null;
        }
        Promise.resolve(warten()).then(function () {
          var kaputt = seiten.filter(function (s) { return !s.fertig || s.fehler; })[0];
          if (kaputt) { var e = new Error("Seite " + (seiten.indexOf(kaputt) + 1) + " ließ sich nicht rechnen. Lösch sie oder nimm sie neu auf."); e.seite = true; throw e; }
          // Ein gewaehltes Foto behaelt seinen Aufnahmetag: danach richtet
          // sich, zu welchem Spiel der Beleg vorgeschlagen wird
          function bild(s, n) { return new File([s.fertig], n + ".jpg", { type: "image/jpeg", lastModified: +s.wann || Date.now() }); }
          if (art === "einzeln") return seiten.map(function (s, i) { return bild(s, name + "-" + (i + 1)); });
          if (seiten.length === 1) return bild(seiten[0], name);
          if (!opt.pdf) throw new Error("PDF-Schreiber fehlt");
          return Promise.all(seiten.map(function (s) { return s.fertig.arrayBuffer(); })).then(function (puffer) {
            return opt.pdf(puffer.map(function (p) { return { jpeg: new Uint8Array(p), ganz: true }; }));
          }).then(function (blob) { return new File([blob], name + ".pdf", { type: "application/pdf" }); });
        }).then(function (f) { [].concat(f).forEach(function (x) { x.gescannt = true; }); schliessen(f); }).catch(function (e) {
          sichert = false; leisteZeichnen();
          melden(e && e.seite ? e.message : "Sichern ging nicht: " + (e && e.message ? e.message : e)); meldungBis += 3000;
        });
      }
      function schliessen(ergebnis, entwurfBleibt) {
        if (zu) return;
        zu = true; clearTimeout(entwurfUhr); clearTimeout(letzteUhr);
        if (opt.konto && !entwurfBleibt) entwurfKette.then(entwurfWeg); kameraAus(); live.zu(); presse.zu();
        seiten.forEach(function (s) { if (s.url) URL.revokeObjectURL(s.url); });
        document.removeEventListener("keydown", taste);
        document.removeEventListener("visibilitychange", sichtbar);
        window.removeEventListener("resize", groesseNeu);
        document.documentElement.style.overflow = vorherScroll;
        weg(wurzel);
        if (vorherFokus && vorherFokus.focus) { try { vorherFokus.focus({ preventScroll: true }); } catch (e) {} }
        fertig(ergebnis);
      }
      schalter(); leisteZeichnen(); kameraStarten(); if (opt.konto) entwurfFragen(); abbrechen.focus({ preventScroll: true });
    });
  }

  global.Scan = {
    oeffnen: oeffnen,
    pruefstand: { entwurfGilt: entwurfGilt, verfolgen: verfolgen, drehPunkt: drehPunkt, sucheImBild: sucheImBild, blattFinden: blattFinden, eckenGenau: eckenGenau, verfeinern: verfeinern, konvex: konvex, ordnen: ordnen, flaeche: flaeche, bewegung: bewegung,
                  seitenverhaeltnis: seitenverhaeltnis, zielMasse: zielMasse, gedreht: gedreht, homographie: homographie, entzerren: entzerren, filtern: filtern,
                  aehnlich: aehnlich, schaerfe: schaerfe, lichtfleck: lichtfleck, UNSCHARF: UNSCHARF, ausrichtung: ausrichtung, kleiner: kleiner, grauVon: grauVon, seiteRechnen: seiteRechnen }
  };
})(typeof window !== "undefined" ? window : self);
