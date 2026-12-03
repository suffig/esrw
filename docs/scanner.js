/* Dokumentenscanner (Fassung 335)
 *
 * Wie in den Notizen am iPhone: Kamera auf, das Blatt wird gelb umrandet,
 * haelt man still, loest die App selbst aus. Jede Seite laesst sich
 * nachher an den vier Ecken zurechtziehen, drehen und filtern; heraus
 * kommt ein JPEG (eine Seite) oder ein PDF (mehrere).
 *
 * Geladen wird die Datei erst beim ersten Scan (mitglieder.js,
 * ladeScanner). Was ohne DOM rechnet - Ecken finden, Entzerren, Filter -
 * steht unter window.Scanner.pruefstand und wird in
 * tests/test_abrechnung.js geprueft.
 *
 * Ohne Kamera (kein getUserMedia, Zugriff verweigert, Desktop ohne
 * Kamera) geht es ueber die Fotoauswahl des Geraets weiter: Foto
 * aufnehmen oder waehlen, dann dieselbe Ecken-Ansicht.
 */
(function () {
  "use strict";

  // ==================================================================
  // Rechnen
  // ==================================================================
  function otsu(hist, n) {
    var summe = 0, i;
    for (i = 0; i < 256; i++) summe += i * hist[i];
    var sB = 0, wB = 0, best = -1, schwelle = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      var wF = n - wB; if (!wF) break;
      sB += i * hist[i];
      var mB = sB / wB, mF = (summe - sB) / wF, zw = wB * wF * (mB - mF) * (mB - mF);
      if (zw > best) { best = zw; schwelle = i; }
    }
    return schwelle;
  }

  function flaeche(p) {
    var s = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }

  // Konvexe Huelle (monotone Kette), im Uhrzeigersinn auf dem Bildschirm
  function huelle(punkte) {
    var p = punkte.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (p.length < 3) return p;
    function kreuz(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var unten = [], oben = [], i;
    for (i = 0; i < p.length; i++) {
      while (unten.length >= 2 && kreuz(unten[unten.length - 2], unten[unten.length - 1], p[i]) <= 0) unten.pop();
      unten.push(p[i]);
    }
    for (i = p.length - 1; i >= 0; i--) {
      while (oben.length >= 2 && kreuz(oben[oben.length - 2], oben[oben.length - 1], p[i]) <= 0) oben.pop();
      oben.push(p[i]);
    }
    unten.pop(); oben.pop();
    return unten.concat(oben);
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
  // Vier Ecken des Blatts im Graubild (breite x hoehe, zeilenweise):
  // die groesste helle Flaeche, ihre konvexe Huelle, darin das Viereck aus
  // der laengsten Sehne und den beiden Punkten am weitesten links und
  // rechts davon. Der erste Entwurf nahm die aeussersten Punkte entlang
  // der Bilddiagonalen - ein Blatt, das um 45 Grad gedreht lag, bekam
  // so zwei Ecken an derselben Spitze.
  // Reihenfolge: oben links, oben rechts, unten rechts, unten links.
  // null, wenn kein Blatt zu sehen ist.
  function ecken(grau, breite, hoehe) {
    var n = breite * hoehe, hist = [], i;
    for (i = 0; i < 256; i++) hist.push(0);
    for (i = 0; i < n; i++) hist[grau[i]]++;
    var s = otsu(hist, n), hell = 0, nh = 0, dunkel = 0, nd = 0;
    for (i = 0; i < 256; i++) { if (i > s) { hell += i * hist[i]; nh += hist[i]; } else { dunkel += i * hist[i]; nd += hist[i]; } }
    if (!nh || !nd || hell / nh - dunkel / nd < 35) return null;
    // Zusammenhaengende helle Flaechen, die groesste gewinnt
    var marke = new Int32Array(n), stapel = new Int32Array(n), beste = 0, besteGroesse = 0, nr = 0;
    for (i = 0; i < n; i++) {
      if (marke[i] || grau[i] <= s) continue;
      nr++;
      var oben = 0, groesse = 0;
      stapel[oben++] = i; marke[i] = nr;
      while (oben) {
        var p = stapel[--oben], x = p % breite;
        groesse++;
        if (x > 0 && !marke[p - 1] && grau[p - 1] > s) { marke[p - 1] = nr; stapel[oben++] = p - 1; }
        if (x < breite - 1 && !marke[p + 1] && grau[p + 1] > s) { marke[p + 1] = nr; stapel[oben++] = p + 1; }
        if (p >= breite && !marke[p - breite] && grau[p - breite] > s) { marke[p - breite] = nr; stapel[oben++] = p - breite; }
        if (p < n - breite && !marke[p + breite] && grau[p + breite] > s) { marke[p + breite] = nr; stapel[oben++] = p + breite; }
      }
      if (groesse > besteGroesse) { besteGroesse = groesse; beste = nr; }
    }
    if (besteGroesse < n * 0.08) return null;
    // Rand der Flaeche: je Zeile das erste und letzte Pixel, mit ihren
    // Aussenkanten - so liegen die Ecken eines geraden Blatts genau
    var rand = [];
    for (var y = 0; y < hoehe; y++) {
      var links = -1, rechts = -1;
      for (var x = 0; x < breite; x++) if (marke[y * breite + x] === beste) { if (links < 0) links = x; rechts = x; }
      if (links < 0) continue;
      rand.push([links, y], [links, y + 1], [rechts + 1, y], [rechts + 1, y + 1]);
    }
    var hl = huelle(rand);
    if (hl.length < 4) return null;
    var a = 0, c = 0, weit = -1, j;
    for (i = 0; i < hl.length; i++) for (j = i + 1; j < hl.length; j++) {
      var dd = (hl[i][0] - hl[j][0]) * (hl[i][0] - hl[j][0]) + (hl[i][1] - hl[j][1]) * (hl[i][1] - hl[j][1]);
      if (dd > weit) { weit = dd; a = i; c = j; }
    }
    var b = -1, d = -1, maxL = 0, maxR = 0;
    for (i = 0; i < hl.length; i++) {
      var s2 = (hl[c][0] - hl[a][0]) * (hl[i][1] - hl[a][1]) - (hl[c][1] - hl[a][1]) * (hl[i][0] - hl[a][0]);
      if (s2 > maxL) { maxL = s2; b = i; }
      if (-s2 > maxR) { maxR = -s2; d = i; }
    }
    if (b < 0 || d < 0) return null;
    var q = ordnen([hl[a], hl[b], hl[c], hl[d]]);
    if (flaeche(q) < n * 0.08) return null;
    return q;
  }

  // Abbildung Ziel-Rechteck -> Quellviereck (Homographie, 8 Unbekannte).
  // von: vier Punkte im Ziel, nach: die vier passenden in der Quelle.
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
  function abbilden(H, u, v) {
    var w = H[6] * u + H[7] * v + 1;
    return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w];
  }
  function abstand(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  // Groesse des entzerrten Blatts: die laengeren der gegenueberliegenden
  // Kanten, die laengere Seite hoechstens "max".
  function zielMasse(q, max) {
    var b = Math.max(abstand(q[0], q[1]), abstand(q[3], q[2])), h = Math.max(abstand(q[0], q[3]), abstand(q[1], q[2]));
    var f = Math.min(1, (max || 2000) / Math.max(b, h, 1));
    return [Math.max(1, Math.round(b * f)), Math.max(1, Math.round(h * f))];
  }

  // RGBA-Daten der Quelle (qb x qh) entzerren: fuer jedes Zielpixel die
  // Stelle in der Quelle, bilinear gemischt.
  function entzerren(quelle, qb, qh, q, zb, zh) {
    var H = homographie([[0, 0], [zb, 0], [zb, zh], [0, zh]], q);
    var aus = new Uint8ClampedArray(zb * zh * 4);
    if (!H) return aus;
    for (var y = 0; y < zh; y++) {
      for (var x = 0; x < zb; x++) {
        var w = H[6] * (x + 0.5) + H[7] * (y + 0.5) + 1;
        var sx = (H[0] * (x + 0.5) + H[1] * (y + 0.5) + H[2]) / w - 0.5;
        var sy = (H[3] * (x + 0.5) + H[4] * (y + 0.5) + H[5]) / w - 0.5;
        if (sx < 0) sx = 0; if (sy < 0) sy = 0;
        if (sx > qb - 1) sx = qb - 1; if (sy > qh - 1) sy = qh - 1;
        var x0 = sx | 0, y0 = sy | 0, x1 = Math.min(x0 + 1, qb - 1), y1 = Math.min(y0 + 1, qh - 1);
        var fx = sx - x0, fy = sy - y0;
        var a = (y0 * qb + x0) * 4, b = (y0 * qb + x1) * 4, c = (y1 * qb + x0) * 4, d = (y1 * qb + x1) * 4, o = (y * zb + x) * 4;
        for (var k = 0; k < 3; k++) {
          aus[o + k] = (quelle[a + k] * (1 - fx) + quelle[b + k] * fx) * (1 - fy) + (quelle[c + k] * (1 - fx) + quelle[d + k] * fx) * fy;
        }
        aus[o + 3] = 255;
      }
    }
    return aus;
  }

  // Helligkeit des Papiers je Stelle: das Bild in Kacheln, je Kachel der
  // Mittelwert der helleren Haelfte (Schrift zieht ihn sonst herunter),
  // dazwischen bilinear. Schatten und Farbstich stecken darin, Schrift nicht.
  function papier(grau, b, h) {
    var kz = Math.max(4, Math.round(Math.max(b, h) / 24)), nx = Math.ceil(b / kz), ny = Math.ceil(h / kz);
    var werte = new Float32Array(nx * ny), x, y, i, j;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var s = 0, n = 0;
      for (y = j * kz; y < Math.min(h, (j + 1) * kz); y++) for (x = i * kz; x < Math.min(b, (i + 1) * kz); x++) { s += grau[y * b + x]; n++; }
      var m = s / n, s2 = 0, n2 = 0;
      for (y = j * kz; y < Math.min(h, (j + 1) * kz); y++) for (x = i * kz; x < Math.min(b, (i + 1) * kz); x++) { var v = grau[y * b + x]; if (v >= m) { s2 += v; n2++; } }
      werte[j * nx + i] = n2 ? s2 / n2 : m;
    }
    var aus = new Float32Array(b * h);
    for (y = 0; y < h; y++) {
      var gy = Math.min(ny - 1, Math.max(0, (y + 0.5) / kz - 0.5)), j0 = gy | 0, j1 = Math.min(j0 + 1, ny - 1), fy = gy - j0;
      for (x = 0; x < b; x++) {
        var gx = Math.min(nx - 1, Math.max(0, (x + 0.5) / kz - 0.5)), i0 = gx | 0, i1 = Math.min(i0 + 1, nx - 1), fx = gx - i0;
        aus[y * b + x] = (werte[j0 * nx + i0] * (1 - fx) + werte[j0 * nx + i1] * fx) * (1 - fy)
                       + (werte[j1 * nx + i0] * (1 - fx) + werte[j1 * nx + i1] * fx) * fy;
      }
    }
    return aus;
  }
  function lum(d, o) { return (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8; }
  // Filter auf RGBA-Daten, an Ort und Stelle:
  //   dokument  schwarz auf weiss, Schatten weg (kleinste Datei)
  //   grau      Graustufen, Papier aufgehellt (Stempel, Fotos auf Papier)
  //   farbe     Farbe, Papier aufgehellt und Farbstich weg
  //   original  unveraendert
  function filtern(d, b, h, art) {
    if (art === "original") return d;
    var n = b * h, grau = new Uint8Array(n), i;
    for (i = 0; i < n; i++) grau[i] = lum(d, i * 4);
    var pap = papier(grau, b, h);
    for (i = 0; i < n; i++) {
      var o = i * 4, bg = Math.max(pap[i], 24), t;
      if (art === "dokument") {
        t = (grau[i] / bg - 0.5) / 0.4;
        t = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255);
        d[o] = d[o + 1] = d[o + 2] = t;
      } else if (art === "grau") {
        t = Math.min(255, Math.round(grau[i] / bg * 250));
        d[o] = d[o + 1] = d[o + 2] = t;
      } else {
        var f = 245 / bg;
        d[o] = Math.min(255, d[o] * f); d[o + 1] = Math.min(255, d[o + 1] * f); d[o + 2] = Math.min(255, d[o + 2] * f);
      }
    }
    return d;
  }
  // Grober Abdruck des Bildes (16 x 16 Mittelwerte): ob ein anderes Blatt
  // daliegt, auch wenn es genau an derselben Stelle liegt
  function abdruck(grau, b, h) {
    var aus = new Float32Array(256), n = new Float32Array(256);
    for (var y = 0; y < h; y++) for (var x = 0; x < b; x++) {
      var k = Math.min(15, (y * 16 / h) | 0) * 16 + Math.min(15, (x * 16 / b) | 0);
      aus[k] += grau[y * b + x]; n[k]++;
    }
    for (var i = 0; i < 256; i++) aus[i] = n[i] ? aus[i] / n[i] : 0;
    return aus;
  }
  function unterschied(a, b) {
    if (!a || !b) return Infinity;
    var s = 0;
    for (var i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / a.length;
  }
  // Fassung 336: Seite richtig herum. Die Textzeilen geben die Richtung
  // vor: quer zu ihnen wechseln Schrift und Luecke, das Profil schwankt
  // stark, laengs nicht. Welches Ende vorn ist, sagt der Flatterrand:
  // linksbuendige Zeilen beginnen alle an derselben Stelle und enden
  // verschieden. Liefert die Vierteldrehungen im Uhrzeigersinn (0 bis 3),
  // und 0, wenn es nicht eindeutig ist (Blocksatz, Kassenbon mit Preisen
  // rechts, Foto, zu wenig Text) - lieber nicht drehen als falsch.
  function ausrichtung(grau, b, h) {
    var rx = Math.round(b * 0.04), ry = Math.round(h * 0.04);   // Rand weg: dunkle Kanten vom Zuschnitt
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
    var sz = schwankung(zeilen, ry, h - ry), ss = schwankung(spalten, rx, b - rx);
    var quer = ss > sz * 1.3;
    if (!quer && !(sz > ss * 1.3)) return 0;
    // quer: die Zeilen stehen senkrecht, ein Band ist eine Spaltengruppe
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
    // Median der Abweichung: eine kurze Ueberschrift oder die letzte
    // Zeile eines Absatzes zaehlt nicht mit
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
  // Ruhig genug zum Ausloesen? Mittlere Bewegung der Ecken, relativ zur
  // Bildgroesse.
  function bewegung(a, b, groesse) {
    if (!a || !b) return Infinity;
    var s = 0;
    for (var i = 0; i < 4; i++) s += abstand(a[i], b[i]);
    return s / 4 / groesse;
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
  var FILTER = [["dokument", "Dokument"], ["grau", "Graustufen"], ["farbe", "Farbe"], ["original", "Original"]];
  var MAX_QUELLE = 2400;

  function grauVon(ctx, b, h) {
    var d = ctx.getImageData(0, 0, b, h).data, g = new Uint8Array(b * h);
    for (var i = 0; i < g.length; i++) g[i] = lum(d, i * 4);
    return g;
  }
  // Ecken fuer ein ganzes Bild (Canvas), auf einer kleinen Kopie gesucht
  function eckenFuer(canvas) {
    var f = Math.min(1, 320 / Math.max(canvas.width, canvas.height));
    var k = document.createElement("canvas"); k.width = Math.max(1, Math.round(canvas.width * f)); k.height = Math.max(1, Math.round(canvas.height * f));
    var kc = k.getContext("2d"); kc.drawImage(canvas, 0, 0, k.width, k.height);
    var q = ecken(grauVon(kc, k.width, k.height), k.width, k.height);
    if (!q) return null;
    return q.map(function (p) { return [p[0] / f, p[1] / f]; });
  }
  function ganzesBild(c) { return [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]]; }
  // Eine Seite fertig rechnen: entzerren und filtern, als Canvas
  function seiteRechnen(seite, max) {
    var q = seite.ecken, m = zielMasse(q, max || 2000), src = seite.quelle;
    var d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
    var aus = entzerren(d, src.width, src.height, q, m[0], m[1]);
    filtern(aus, m[0], m[1], seite.filter);
    var c = document.createElement("canvas"); c.width = m[0]; c.height = m[1];
    c.getContext("2d").putImageData(new ImageData(aus, m[0], m[1]), 0, 0);
    return c;
  }
  function vorschauRechnen(seite) {
    // Klein gerechnet fuer die Leiste: Quelle verkleinert, Ecken mit
    var f = Math.min(1, 360 / Math.max(seite.quelle.width, seite.quelle.height));
    var k = document.createElement("canvas"); k.width = Math.round(seite.quelle.width * f); k.height = Math.round(seite.quelle.height * f);
    k.getContext("2d").drawImage(seite.quelle, 0, 0, k.width, k.height);
    return seiteRechnen({ quelle: k, ecken: seite.ecken.map(function (p) { return [p[0] * f, p[1] * f]; }), filter: seite.filter }, 240);
  }
  // Wie viele Vierteldrehungen die Seite braucht - auf einer Kopie mit
  // Dokumentfilter, gross genug, dass Zeilen nicht verschmelzen
  function richtung(seite) {
    try {
      var f = Math.min(1, 1000 / Math.max(seite.quelle.width, seite.quelle.height));
      var k = document.createElement("canvas"); k.width = Math.round(seite.quelle.width * f); k.height = Math.round(seite.quelle.height * f);
      k.getContext("2d").drawImage(seite.quelle, 0, 0, k.width, k.height);
      var c = seiteRechnen({ quelle: k, ecken: seite.ecken.map(function (p) { return [p[0] * f, p[1] * f]; }), filter: "dokument" }, 700);
      return ausrichtung(grauVon(c.getContext("2d"), c.width, c.height), c.width, c.height);
    } catch (e) { return 0; }
  }
  function drehen(seite) {
    var q = seite.quelle, c = document.createElement("canvas"); c.width = q.height; c.height = q.width;
    var g = c.getContext("2d"); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(q, 0, 0);
    // (x, y) -> (H - y, x), die Reihenfolge der Ecken wandert mit
    var neu = seite.ecken.map(function (p) { return [q.height - p[1], p[0]]; });
    seite.quelle = c; seite.ecken = [neu[3], neu[0], neu[1], neu[2]];
  }
  function alsBlob(c, art) {
    return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", art === "dokument" ? 0.6 : art === "grau" ? 0.65 : 0.75); });
  }
  function zeitName() {
    var d = new Date(), z = function (n) { return ("0" + n).slice(-2); };
    return "Scan " + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + "-" + z(d.getMinutes());
  }

  // opt: { titel, pdf: function (bilder) -> Promise<Blob>, filter }
  // Liefert ein File (JPEG oder PDF) oder null, wenn abgebrochen.
  function oeffnen(opt) {
    opt = opt || {};
    return new Promise(function (fertig) {
      var seiten = [], strom = null, video = null, timer = null, autoAn = localStorage.getItem("scanner_auto") !== "0";
      var letzte = null, letzterAbdruck = null, ruhigSeit = 0, sperre = 0, zu = false, standardFilter = opt.filter || localStorage.getItem("scanner_filter") || "dokument";
      var vorherScroll = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";

      var titel = el("b", { text: opt.titel || "Dokument scannen" });
      var autoKnopf = el("button", { type: "button", class: "scanner-auto" + (autoAn ? " an" : ""), "aria-pressed": autoAn ? "true" : "false", text: autoAn ? "Auto" : "Manuell",
        onclick: function () { autoAn = !autoAn; localStorage.setItem("scanner_auto", autoAn ? "1" : "0");
          autoKnopf.textContent = autoAn ? "Auto" : "Manuell"; autoKnopf.classList.toggle("an", autoAn); autoKnopf.setAttribute("aria-pressed", autoAn ? "true" : "false"); hinweis(); } });
      var kopf = el("div", { class: "scanner-kopf" }, [
        el("button", { type: "button", class: "scanner-text", text: "Abbrechen", onclick: function () { schliessen(null); } }),
        titel, autoKnopf]);
      var buehne = el("div", { class: "scanner-buehne" });
      var tipp = el("p", { class: "scanner-tipp", "aria-live": "polite" });
      var leiste = el("div", { class: "scanner-seiten" });
      var ausloeser = el("button", { type: "button", class: "scanner-ausloeser", "aria-label": "Aufnehmen", onclick: function () { aufnehmen(false); } }, [el("i")]);
      var sichern = el("button", { type: "button", class: "scanner-sichern", disabled: "", text: "Sichern", onclick: function () { speichern(); } });
      var fuss = el("div", { class: "scanner-fuss" }, [leiste, ausloeser, sichern]);
      var wurzel = el("div", { class: "scanner", role: "dialog", "aria-modal": "true", "aria-label": opt.titel || "Dokument scannen" }, [kopf, buehne, tipp, fuss]);
      document.body.appendChild(wurzel);
      var waehler = el("input", { type: "file", accept: "image/*", class: "scanner-datei" });
      var waehlerKamera = el("input", { type: "file", accept: "image/*", capture: "environment", class: "scanner-datei" });
      [waehler, waehlerKamera].forEach(function (w) {
        wurzel.appendChild(w);
        w.addEventListener("change", function () { var f = w.files && w.files[0]; w.value = ""; if (f) dateiLesen(f); });
      });
      function taste(ev) { if (ev.key === "Escape") { ev.preventDefault(); if (bearbeiten.offen) bearbeiten.zu(); else schliessen(null); } }
      document.addEventListener("keydown", taste);

      function hinweis(text) {
        tipp.textContent = text || (strom ? (autoAn ? "Blatt ins Bild halten. Die App löst selbst aus, wenn es ruhig liegt." : "Blatt ins Bild halten und auslösen.") : "");
      }
      function leisteZeichnen() {
        while (leiste.firstChild) leiste.removeChild(leiste.firstChild);
        seiten.forEach(function (s, i) {
          var b = el("button", { type: "button", class: "scanner-seite", "aria-label": "Seite " + (i + 1) + " bearbeiten", onclick: function () { bearbeiten.auf(i); } });
          if (s.vorschau) { s.vorschau.className = ""; b.appendChild(s.vorschau); }
          b.appendChild(el("span", { text: String(i + 1) }));
          leiste.appendChild(b);
        });
        if (seiten.length) leiste.scrollLeft = leiste.scrollWidth;
        sichern.disabled = !seiten.length;
        sichern.textContent = seiten.length ? "Sichern (" + seiten.length + ")" : "Sichern";
      }
      function seiteDazu(quelle, q, oeffnenDanach) {
        var s = { quelle: quelle, ecken: q || eckenFuer(quelle) || ganzesBild(quelle), filter: standardFilter };
        var n = richtung(s);
        for (var i = 0; i < n; i++) drehen(s);
        if (n) hinweis(n === 2 ? "Seite stand auf dem Kopf, ist gedreht." : "Seite lag quer, ist gedreht.");
        s.vorschau = vorschauRechnen(s);
        seiten.push(s);
        leisteZeichnen();
        if (oeffnenDanach) bearbeiten.auf(seiten.length - 1);
      }

      // ---- Kamera
      function kameraStarten() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { ohneKamera("Diese Kamera lässt sich hier nicht direkt öffnen."); return; }
        navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } } })
          .then(function (s) {
            if (zu) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
            strom = s;
            video = el("video", { playsinline: "", muted: "", autoplay: "" });
            video.muted = true; video.srcObject = s;
            var rahmen = el("canvas", { class: "scanner-rahmen" });
            buehne.appendChild(video); buehne.appendChild(rahmen);
            video.play().catch(function () {});
            hinweis();
            erkennen(rahmen);
          })
          .catch(function (e) {
            ohneKamera(e && e.name === "NotAllowedError" ? "Kein Zugriff auf die Kamera. Erlauben oder ein Foto wählen." : "Keine Kamera gefunden.");
          });
      }
      function ohneKamera(text) {
        // Ohne Kamera loest nichts von selbst aus - der Schalter waere nur Rauschen
        ausloeser.disabled = true; ausloeser.classList.add("versteckt"); autoKnopf.classList.add("unsichtbar");
        while (buehne.firstChild) buehne.removeChild(buehne.firstChild);
        buehne.appendChild(el("div", { class: "scanner-ohne" }, [
          el("p", { text: text }),
          el("button", { type: "button", class: "scanner-knopf", text: "Foto aufnehmen", onclick: function () { waehlerKamera.click(); } }),
          el("button", { type: "button", class: "scanner-knopf leise", text: "Foto wählen", onclick: function () { waehler.click(); } })]));
        hinweis(" ");
      }
      var klein = document.createElement("canvas"), kleinCtx = klein.getContext("2d", { willReadFrequently: true });
      function erkennen(rahmen) {
        if (zu || !video) return;
        if (video.videoWidth && !bearbeiten.offen) {
          var vb = video.videoWidth, vh = video.videoHeight, f = 240 / Math.max(vb, vh);
          klein.width = Math.round(vb * f); klein.height = Math.round(vh * f);
          kleinCtx.drawImage(video, 0, 0, klein.width, klein.height);
          var grau = grauVon(kleinCtx, klein.width, klein.height), q = ecken(grau, klein.width, klein.height);
          var bildAbdruck = abdruck(grau, klein.width, klein.height);
          // Ueberlagerung: Video liegt mit object-fit:contain in der Buehne
          var bw = buehne.clientWidth, bh = buehne.clientHeight;
          rahmen.width = bw * (window.devicePixelRatio || 1); rahmen.height = bh * (window.devicePixelRatio || 1);
          rahmen.style.width = bw + "px"; rahmen.style.height = bh + "px";
          var g = rahmen.getContext("2d"), dpr = window.devicePixelRatio || 1;
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, bw, bh);
          var s = Math.min(bw / vb, bh / vh), ox = (bw - vb * s) / 2, oy = (bh - vh * s) / 2;
          var qv = q ? q.map(function (p) { return [p[0] / f, p[1] / f]; }) : null;
          if (qv) {
            g.beginPath();
            qv.forEach(function (p, i) { var x = ox + p[0] * s, y = oy + p[1] * s; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
            g.closePath();
            g.fillStyle = "rgba(255, 204, 0, .22)"; g.fill();
            g.lineWidth = 3; g.strokeStyle = "#ffcc00"; g.stroke();
          }
          var jetzt = Date.now(), groesse = Math.max(vb, vh);
          if (qv && bewegung(qv, letzte, groesse) < 0.012) { if (!ruhigSeit) ruhigSeit = jetzt; } else ruhigSeit = 0;
          // Nach einer Aufnahme erst wieder, wenn das Blatt weg, deutlich
          // verschoben oder ein anderes ist. Der erste Entwurf gab nach
          // vier Sekunden von selbst frei - dann kam dasselbe Blatt alle
          // fuenf Sekunden noch einmal.
          if (sperre && (!qv || bewegung(qv, sperre.q, groesse) > 0.12 || unterschied(bildAbdruck, sperre.abdruck) > 6)) sperre = 0;
          letzterAbdruck = bildAbdruck;
          if (autoAn && qv && !sperre && ruhigSeit && jetzt - ruhigSeit > 1200) aufnehmen(true, qv);
          else if (autoAn && qv && !sperre) hinweis(ruhigSeit ? "Ruhig halten …" : "Blatt erkannt");
          else if (autoAn && !sperre) hinweis();
          letzte = qv;
        }
        timer = setTimeout(function () { erkennen(rahmen); }, 220);
      }
      function aufnehmen(auto, q) {
        if (!video || !video.videoWidth) return;
        // Wie der Ausloeser einer Kamera-App: man spuert, dass es geklappt hat
        try { if (navigator.vibrate) navigator.vibrate(20); } catch (e) {}
        var vb = video.videoWidth, vh = video.videoHeight, f = Math.min(1, MAX_QUELLE / Math.max(vb, vh));
        var c = document.createElement("canvas"); c.width = Math.round(vb * f); c.height = Math.round(vh * f);
        c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
        var qq = q ? q.map(function (p) { return [p[0] * f, p[1] * f]; }) : null;
        buehne.classList.remove("blitz"); void buehne.offsetWidth; buehne.classList.add("blitz");
        try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) {}
        // Auch von Hand: sonst nimmt "Auto" dasselbe Blatt gleich noch einmal
        sperre = { q: q || letzte, abdruck: letzterAbdruck }; ruhigSeit = 0;
        if (auto) { hinweis("Seite " + (seiten.length + 1) + " aufgenommen. Nächste Seite oder Sichern."); }
        // Von Hand ausgeloest: gleich die Ecken zeigen, wie am iPhone
        seiteDazu(c, qq, !auto);
      }
      function dateiLesen(f) {
        var url = URL.createObjectURL(f), img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          var W = img.naturalWidth, H = img.naturalHeight, s = Math.min(1, MAX_QUELLE / Math.max(W, H));
          var c = document.createElement("canvas"); c.width = Math.round(W * s); c.height = Math.round(H * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          seiteDazu(c, null, true);
        };
        img.onerror = function () { URL.revokeObjectURL(url); hinweis("Dieses Bild lässt sich nicht lesen (HEIC am Rechner?)."); };
        img.src = url;
      }

      // ---- Seite bearbeiten: Ecken ziehen, drehen, Filter
      var bearbeiten = (function () {
        var schicht = null, aktuell = -1, api = { offen: false };
        api.auf = function (i) {
          aktuell = i; api.offen = true;
          var s = seiten[i];
          var flaecheEl = el("div", { class: "scanner-ecken" });
          var bild = el("canvas", { class: "scanner-bild" }), linien = el("canvas", { class: "scanner-linien" });
          flaecheEl.appendChild(bild); flaecheEl.appendChild(linien);
          var griffe = [0, 1, 2, 3].map(function (k) {
            var gr = el("span", { class: "scanner-griff", role: "slider", "aria-label": ["Ecke oben links", "Ecke oben rechts", "Ecke unten rechts", "Ecke unten links"][k], tabindex: "0" });
            flaecheEl.appendChild(gr); return gr;
          });
          var filterLeiste = el("div", { class: "scanner-filter", role: "radiogroup", "aria-label": "Filter" }, FILTER.map(function (fl) {
            var b = el("button", { type: "button", role: "radio", class: s.filter === fl[0] ? "an" : "", "aria-checked": s.filter === fl[0] ? "true" : "false", text: fl[1],
              onclick: function () {
                s.filter = fl[0]; standardFilter = fl[0]; try { localStorage.setItem("scanner_filter", fl[0]); } catch (e) {}
                [].forEach.call(filterLeiste.children, function (x) { var an = x === b; x.className = an ? "an" : ""; x.setAttribute("aria-checked", an ? "true" : "false"); });
                probe();
              } });
            return b;
          }));
          var probeBild = el("canvas", { class: "scanner-probe" });
          schicht = el("div", { class: "scanner-bearbeiten" }, [
            el("div", { class: "scanner-kopf" }, [
              el("button", { type: "button", class: "scanner-text", text: "‹ Zurück", onclick: function () { api.zu(); } }),
              el("b", { text: "Seite " + (i + 1) + (seiten.length > 1 ? " von " + seiten.length : "") }),
              el("button", { type: "button", class: "scanner-text warn", text: "Löschen", onclick: function () { seiten.splice(aktuell, 1); leisteZeichnen(); api.zu(true); } })]),
            flaecheEl,
            el("div", { class: "scanner-werkzeug" }, [
              el("button", { type: "button", class: "scanner-knopf leise", text: "Drehen", onclick: function () { drehen(s); zeichnen(); probe(); } }),
              el("button", { type: "button", class: "scanner-knopf leise", text: "Ganzes Bild", onclick: function () { s.ecken = ganzesBild(s.quelle); zeichnen(); probe(); } }),
              el("button", { type: "button", class: "scanner-knopf leise", text: "Erkennen", onclick: function () { s.ecken = eckenFuer(s.quelle) || ganzesBild(s.quelle); zeichnen(); probe(); } }),
              probeBild]),
            filterLeiste,
            el("button", { type: "button", class: "scanner-knopf", text: "Fertig", onclick: function () { api.zu(); } })]);
          wurzel.appendChild(schicht);
          var mass = { s: 1, ox: 0, oy: 0 };
          function zeichnen() {
            var bw = flaecheEl.clientWidth, bh = flaecheEl.clientHeight, q = s.quelle, dpr = window.devicePixelRatio || 1;
            mass.s = Math.min(bw / q.width, bh / q.height); mass.ox = (bw - q.width * mass.s) / 2; mass.oy = (bh - q.height * mass.s) / 2;
            [bild, linien].forEach(function (c) { c.width = bw * dpr; c.height = bh * dpr; c.style.width = bw + "px"; c.style.height = bh + "px"; });
            var g = bild.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, bw, bh);
            g.drawImage(q, mass.ox, mass.oy, q.width * mass.s, q.height * mass.s);
            linienZeichnen();
          }
          function punkt(p) { return [mass.ox + p[0] * mass.s, mass.oy + p[1] * mass.s]; }
          function linienZeichnen() {
            var dpr = window.devicePixelRatio || 1, g = linien.getContext("2d"), bw = flaecheEl.clientWidth, bh = flaecheEl.clientHeight;
            g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, bw, bh);
            // Ausserhalb abdunkeln, innen frei
            g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.rect(0, 0, bw, bh);
            s.ecken.slice().reverse().forEach(function (p, k) { var x = punkt(p); if (k) g.lineTo(x[0], x[1]); else g.moveTo(x[0], x[1]); });
            g.closePath(); g.fill("evenodd");
            g.beginPath(); s.ecken.forEach(function (p, k) { var x = punkt(p); if (k) g.lineTo(x[0], x[1]); else g.moveTo(x[0], x[1]); });
            g.closePath(); g.lineWidth = 2; g.strokeStyle = "#ffcc00"; g.stroke();
            griffe.forEach(function (gr, k) { var x = punkt(s.ecken[k]); gr.style.left = x[0] + "px"; gr.style.top = x[1] + "px"; });
          }
          griffe.forEach(function (gr, k) {
            gr.addEventListener("pointerdown", function (ev) {
              ev.preventDefault(); gr.setPointerCapture(ev.pointerId); gr.classList.add("zieht");
              var r = flaecheEl.getBoundingClientRect();
              function zug(e2) {
                var x = (e2.clientX - r.left - mass.ox) / mass.s, y = (e2.clientY - r.top - mass.oy) / mass.s;
                s.ecken[k] = [Math.max(0, Math.min(s.quelle.width, x)), Math.max(0, Math.min(s.quelle.height, y))];
                linienZeichnen();
              }
              function los() { gr.classList.remove("zieht"); gr.removeEventListener("pointermove", zug); gr.removeEventListener("pointerup", los); gr.removeEventListener("pointercancel", los); probe(); }
              gr.addEventListener("pointermove", zug); gr.addEventListener("pointerup", los); gr.addEventListener("pointercancel", los);
            });
            gr.addEventListener("keydown", function (ev) {
              var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
              if (!d) return;
              ev.preventDefault(); var st = (ev.shiftKey ? 20 : 4) / mass.s;
              s.ecken[k] = [Math.max(0, Math.min(s.quelle.width, s.ecken[k][0] + d[0] * st)), Math.max(0, Math.min(s.quelle.height, s.ecken[k][1] + d[1] * st))];
              linienZeichnen(); probe();
            });
          });
          var probeTimer = null;
          function probe() {
            clearTimeout(probeTimer);
            probeTimer = setTimeout(function () {
              var v = vorschauRechnen(s); s.vorschau = v;
              probeBild.width = v.width; probeBild.height = v.height; probeBild.getContext("2d").drawImage(v, 0, 0);
            }, 120);
          }
          requestAnimationFrame(function () { zeichnen(); probe(); });
          api.neu = zeichnen;
        };
        api.zu = function (geloescht) {
          if (schicht && schicht.parentNode) schicht.parentNode.removeChild(schicht);
          schicht = null; api.offen = false;
          if (!geloescht) leisteZeichnen();
          hinweis();
        };
        return api;
      })();
      function groesseNeu() { if (bearbeiten.offen && bearbeiten.neu) bearbeiten.neu(); }
      window.addEventListener("resize", groesseNeu);

      function speichern() {
        if (!seiten.length) return;
        sichern.disabled = true; sichern.textContent = "Rechne …";
        var name = zeitName();
        // In Ruhe nacheinander - zwanzig Seiten auf einmal legen ein Handy lahm
        var bilder = [];
        seiten.reduce(function (p, s, i) {
          return p.then(function () {
            sichern.textContent = "Seite " + (i + 1) + " …";
            return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () {
              var c = seiteRechnen(s, 2000);
              return alsBlob(c, s.filter).then(function (b) { bilder.push({ blob: b, breite: c.width, hoehe: c.height }); });
            });
          });
        }, Promise.resolve()).then(function () {
          if (bilder.length === 1) {
            var f = new File([bilder[0].blob], name + ".jpg", { type: "image/jpeg" }); f.gescannt = true;
            return f;
          }
          if (!opt.pdf) throw new Error("PDF-Schreiber fehlt");
          return Promise.all(bilder.map(function (b) { return b.blob.arrayBuffer(); })).then(function (puffer) {
            return opt.pdf(puffer.map(function (p) { return { jpeg: new Uint8Array(p), ganz: true }; }));
          }).then(function (blob) { var f = new File([blob], name + ".pdf", { type: "application/pdf" }); f.gescannt = true; return f; });
        }).then(function (f) { schliessen(f); }).catch(function (e) {
          sichern.disabled = false; leisteZeichnen();
          hinweis("Sichern ging nicht: " + (e && e.message ? e.message : e));
        });
      }
      function schliessen(ergebnis) {
        if (zu) return;
        zu = true; clearTimeout(timer);
        if (strom) strom.getTracks().forEach(function (t) { t.stop(); });
        document.removeEventListener("keydown", taste);
        window.removeEventListener("resize", groesseNeu);
        document.documentElement.style.overflow = vorherScroll;
        if (wurzel.parentNode) wurzel.parentNode.removeChild(wurzel);
        fertig(ergebnis);
      }
      leisteZeichnen();
      kameraStarten();
    });
  }

  window.Scanner = {
    oeffnen: oeffnen,
    pruefstand: { ecken: ecken, huelle: huelle, ordnen: ordnen, abdruck: abdruck, unterschied: unterschied, ausrichtung: ausrichtung, homographie: homographie, abbilden: abbilden, zielMasse: zielMasse,
                  entzerren: entzerren, filtern: filtern, papier: papier, bewegung: bewegung, flaeche: flaeche }
  };
})();
