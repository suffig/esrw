/* Layout-Waechter (Fassung 366): sieht eine fertige Seite an und nennt, was
 * schief aussieht, obwohl kein Fehler in der Konsole steht.
 *
 * klicktest.mjs gibt diese Datei der App und ruft LAYOUT() auf jeder Seite
 * auf, in mehreren Breiten, hell und dunkel.
 *
 * Warum: ueber zwanzig Auswahlfelder standen ohne Pfeil da, "Abmelden" war
 * abgeschnitten, Karten klebten aneinander - monatelang, weil der Klicktest
 * nur nach Fehlern und Ueberlauf suchte, und das nur bei 375 px im hellen
 * Thema.
 *
 * Was Absicht ist und trotzdem auffaellt, bekommt hier seine Ausnahme samt
 * Grund, nicht die App ein anderes Aussehen.
 */
(function () {
  "use strict";
  var FELD = "select, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]), textarea";
  var KNOPF = "button, " + FELD + ", a.knopf, a.haupt, a.anfrage, a.mg-neben, a.mg-haupt";

  // kontrast: 3 ist die Grenze des Waechters, 4.5 zeigt beim Aufraeumen von
  // Hand auch, was die Norm fuer kleine Schrift verlangt
  window.LAYOUT = function (kontrast) {
    var aus = [], schon = {}, W = document.documentElement.clientWidth;
    // Nicht nur <main>: Kopf, Leiste und offene Blaetter gehoeren dazu
    var haupt = document.body, gross = parseFloat(getComputedStyle(document.documentElement).fontSize) > 16.5;

    function stil(e) { return getComputedStyle(e); }
    function mass(e) { return e.getBoundingClientRect(); }
    function zahl(x) { return Math.round(x * 10) / 10; }
    function name(e) {
      var k = typeof e.className === "string" ? e.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
      var t = (e.innerText || e.value || e.placeholder || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 28);
      return e.tagName.toLowerCase() + (k ? "." + k : "") + (t ? " „" + t + "“" : "");
    }
    function ort(e) { var p = e.parentElement; return p ? " in " + (p.id ? "#" + p.id : typeof p.className === "string" && p.className ? "." + p.className.trim().split(/\s+/).slice(0, 2).join(".") : p.tagName.toLowerCase()) : ""; }
    // Zahlen zaehlen nicht: zwoelf gleiche Karten sind ein Fund
    function fund(art, was) { var k = art + was.replace(/-?\d+([.,]\d+)?/g, "#").replace(/„[^“]*“/g, ""); if (schon[k]) return; schon[k] = 1; aus.push(art + ": " + was); }

    var gesehen = new Map(), blatt = document.createElement("canvas");
    function da(e) {
      if (gesehen.has(e)) return gesehen.get(e);
      var ja = !e.checkVisibility || e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      if (ja) { var r = mass(e); ja = r.width > 2 && r.height > 2; }
      gesehen.set(e, ja); return ja;
    }
    function imFluss(e) { var p = stil(e).position; return da(e) && p !== "absolute" && p !== "fixed" && p !== "sticky"; }
    // In einer Leiste zum Wischen darf etwas am Rand angeschnitten sein
    function wischbar(e) {
      for (var p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/(auto|scroll)/.test(stil(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
        if (stil(p).position === "fixed") return true;
      }
      return false;
    }

    // Kopfzeile und Inhalt gleich breit: am Tablet stand das Logo 40 px weiter
    // rechts als die Karten, weil nur eine von zwei Regeln die Breite kannte
    var kopf = document.querySelector(".kopf"), inhalt = document.querySelector("main");
    if (kopf && inhalt && da(kopf) && Math.abs(mass(kopf).left - mass(inhalt).left) > 2)
      fund("Nicht buendig", "Kopfzeile beginnt bei " + zahl(mass(kopf).left) + " px, der Inhalt bei " + zahl(mass(inhalt).left) + " px");

    // Ein Aufklapper ohne Zeichen sieht aus wie ein Textfeld
    haupt.querySelectorAll("summary").forEach(function (e) {
      // Im Portal klappt die ganze Spielzeile auf, der Pfeil ist dort
      // absichtlich abgeschaltet
      if (e.matches(".pt-spiel")) return;
      if (!da(e) || e.querySelector("svg") || /[\u203a\u25be\u25b8\u2304]/.test(e.textContent)) return;
      var hat = ["::after", "::before"].some(function (p) { var z = getComputedStyle(e, p), c = z.content;
        // ein Pfeil darf auch aus zwei Raendern gezeichnet sein
        return c && !/^(none|normal)$/.test(c) && (c !== '""' || (parseFloat(z.borderRightWidth) > 0 && parseFloat(z.width) > 0)); });
      if (!hat && !(stil(e).display === "list-item" && stil(e).listStyleType !== "none")) fund("Aufklapper ohne Pfeil", name(e) + ort(e));
    });

    // ------------------------------------------------ Reihen und Abstaende
    haupt.querySelectorAll("*").forEach(function (p) {
      if (!da(p)) return;
      var s = stil(p), kinder = [].filter.call(p.children, imFluss);
      if (/flex|grid/.test(s.display)) {
        var k = kinder.filter(function (e) { return e.matches(KNOPF) || e.matches(".karte"); });
        for (var i = 1; i < k.length; i++) {
          var a = mass(k[i - 1]), z = mass(k[i]), karten = k[i].matches(".karte") && k[i - 1].matches(".karte");
          if (k[i].matches(".karte") !== k[i - 1].matches(".karte")) continue;
          if (z.left < a.right - 1) continue;                       // steht darunter
          if (Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) < Math.min(a.height, z.height) * .4) continue;
          var mittig = Math.abs((a.top + a.bottom) / 2 - (z.top + z.bottom) / 2) <= 1;
          // Karten duerfen verschieden hoch sein, aber nicht versetzt anfangen.
          // Ein runder Knopf neben einem hoeheren Feld ist mittig in Ordnung.
          // Ebenso ein Textknopf ohne Flaeche: seine Hoehe sieht niemand.
          if (karten ? Math.abs(a.top - z.top) > 1.5 : !mittig || (Math.abs(a.height - z.height) > 1.5 && Math.min(a.width, z.width) > 60 && flaeche(k[i]) && flaeche(k[i - 1])))
            fund("Schiefe Reihe", name(k[i - 1]) + " (" + zahl(a.top) + "/" + zahl(a.height) + ") neben " + name(k[i]) + " (" + zahl(z.top) + "/" + zahl(z.height) + ")" + ort(k[i]));
        }
      }
      for (var j = 1; j < kinder.length; j++) {
        var o = kinder[j - 1], u = kinder[j];
        // Zeilen einer Liste stehen dicht, dort trennt der Strich
        if (u.matches(".reihe-knopf, .falt-kopf") && o.matches(".reihe-knopf, .falt-kopf")) continue;
        if (u.parentNode.matches(".spiel-liste")) continue;
        var paar = u.matches(KNOPF) && (o.matches(KNOPF) || o.matches(".mg-form, .mg-felder")) || (u.matches(".karte") && o.matches(".karte"));
        // Ein Absatz gleich unter einem Kasten, "1 Admin" in der Kontenliste.
        // Stehen Knoepfe darin, bringt deren Tippflaeche den Abstand mit.
        var absatz = u.tagName === "P" && !flaeche(u) && !u.querySelector("button, a") && (o.tagName === "DETAILS" || o.matches(KNOPF) || o.matches(".karte, .mg-form"));
        if (!paar && !absatz) continue;
        var x = mass(o), y = mass(u), g = y.top - x.bottom;
        if (Math.min(x.right, y.right) - Math.max(x.left, y.left) < 20) continue;
        // Spielseite (2.27): zugeklappte Karten sind Zeilen einer gemeinsamen Karte
        if (o.classList.contains("als-zeile") && u.classList.contains("als-zeile")) continue;
        if (absatz ? g > -2 && g < 3 && flaeche(o) : g > -30 && g < 4 && y.top > x.top + 4 && flaeche(o) && flaeche(u)) fund("Klebt", name(u) + " sitzt " + zahl(g) + " px unter " + name(o) + ort(u));
      }
    });
    // Eine Reihe reiner Textzeilen darf dicht stehen, zwei Flaechen nicht
    function flaeche(e) { var s = stil(e); return !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0 || s.backgroundImage !== "none"; }

    // -------------------------------------------------- Knoepfe und Felder
    haupt.querySelectorAll("button, a.knopf, a.haupt, a.anfrage, a.mg-neben, a.mg-haupt").forEach(function (e) {
      if (!da(e) || !e.textContent.trim() || e.clientWidth < 2) return;
      // Der Ladeschimmer laeuft als ::after durch die Kachel und zaehlt als Breite
      if (e.classList.contains("datei-laedt")) return;
      if (stil(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 2) fund("Beschriftung abgeschnitten", name(e) + " braucht " + e.scrollWidth + " von " + e.clientWidth + " px" + ort(e));
    });
    // Ein Knopf ohne passende Klasse steht da wie von 1995, grau mit Rand
    haupt.querySelectorAll("button, select, input[type=button], input[type=submit]").forEach(function (e) {
      if (da(e) && /outset|inset/.test(stil(e).borderTopStyle)) fund("Nicht gestaltet", name(e) + ort(e));
    });
    haupt.querySelectorAll(FELD).forEach(function (e) {
      if (!da(e)) return;
      if (e.tagName === "SELECT" && !e.multiple && !/gradient|url/.test(stil(e).backgroundImage) && stil(e).appearance === "none") fund("Auswahlfeld ohne Pfeil", name(e) + ort(e));
      // Der Hinweis im leeren Feld passt nicht hinein
      var leer = e.placeholder && e.tagName === "INPUT" && !e.value, wahl = e.tagName === "SELECT" && !e.multiple && e.selectedIndex >= 0;
      if (leer || wahl) {
        var c = stil(e), stift = blatt.getContext("2d"); stift.font = c.fontWeight + " " + c.fontSize + " " + c.fontFamily;
        var t = leer ? e.placeholder : e.options[e.selectedIndex].text;
        // Nicht clientWidth: bei Textfeldern ist der Innenabstand dort je nach
        // overflow schon abgezogen, und jeder zweite Hinweis galt als zu lang
        var platz = e.offsetWidth - parseFloat(c.borderLeftWidth) - parseFloat(c.borderRightWidth) - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), braucht = stift.measureText(t).width;
        // Unter 360 px, bei grosser Handyschrift und bei langen Namen darf
        // ein "…" am Ende stehen
        if (braucht > platz + 2 && W >= 360 && !gross && (leer || t.length <= 18)) fund(leer ? "Platzhalter abgeschnitten" : "Auswahl abgeschnitten", "„" + t.slice(0, 40) + "“ braucht " + zahl(braucht) + " von " + zahl(platz) + " px" + ort(e));
      }
      // Unter 16 px zoomt das iPhone beim Antippen in die Seite hinein
      if (W < 800 && parseFloat(stil(e).fontSize) < 16) fund("Schrift im Feld unter 16 px", name(e) + " " + stil(e).fontSize + ort(e));
    });

    // ------------------------------------------------------------ Ueberlauf
    var doc = document.documentElement;
    if (doc.scrollWidth > W + 1) fund("Waagerechter Überlauf", doc.scrollWidth + " > " + W + " px");
    haupt.querySelectorAll("button, input, select, textarea, a[href], summary, label, .karte, h1, h2, h3, p").forEach(function (e) {
      if (!da(e)) return; var r = mass(e);
      if ((r.right > W + 3 || r.left < -3) && !wischbar(e) && e.offsetParent) fund("Aus dem Bild", name(e) + " von " + zahl(r.left) + " bis " + zahl(r.right) + " px" + ort(e));
    });

    // ----------------------------------------------------------------- Text
    // Jede sichtbare Textzeile mit ihrem Kasten
    var zeilen = [], lauf = document.createTreeWalker(haupt, NodeFilter.SHOW_TEXT), n, bereich = document.createRange();
    while ((n = lauf.nextNode())) (function (n) {
      var e = n.parentElement; if (!n.data.trim() || !e || e.closest("svg, script, style, option, .leaflet-container, [aria-hidden=true]") || !da(e)) return;
      bereich.selectNodeContents(n);
      // Was ein "overflow: hidden" darueber wegnimmt, sieht man nicht
      var rand = { left: -1e6, right: 1e6, top: -1e6, bottom: 1e6 };
      for (var p = e; p && p !== document.body; p = p.parentElement) {
        var s = stil(p), m = s.overflowX !== "visible" || s.overflowY !== "visible" ? mass(p) : null; if (!m) continue;
        if (s.overflowX !== "visible") { rand.left = Math.max(rand.left, m.left); rand.right = Math.min(rand.right, m.right); }
        if (s.overflowY !== "visible") { rand.top = Math.max(rand.top, m.top); rand.bottom = Math.min(rand.bottom, m.bottom); }
      }
      [].forEach.call(bereich.getClientRects(), function (q) {
        var r = { left: Math.max(q.left, rand.left), right: Math.min(q.right, rand.right), top: Math.max(q.top, rand.top), bottom: Math.min(q.bottom, rand.bottom) };
        r.width = r.right - r.left; r.height = r.bottom - r.top;
        if (r.width > 3 && r.height > 3) zeilen.push({ e: e, r: r, t: n.data.trim() });
      });
    })(n);
    zeilen.sort(function (a, b) { return a.r.top - b.r.top; });
    zeilen.forEach(function (a, i) {
      for (var j = i + 1; j < zeilen.length && zeilen[j].r.top < a.r.bottom - 2; j++) {
        var b = zeilen[j]; if (a.e === b.e || fest(a.e) !== fest(b.e)) continue;
        var bb = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), hh = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        // Zeilenkaesten duerfen sich beruehren, die Buchstaben nicht: ein
        // Drittel der kleineren Zeile ist Luft ueber und unter der Schrift
        if (bb > 3 && hh > Math.min(a.r.height, b.r.height) * .5) fund("Text liegt übereinander", name(a.e) + " und " + name(b.e) + ort(b.e));
      }
    });
    function fest(e) { for (var p = e; p && p !== document.body; p = p.parentElement) { var s = stil(p).position; if (s === "fixed" || s === "sticky") return p; } return null; }

    // Text, der den Rand seiner Karte beruehrt
    zeilen.forEach(function (z) {
      var k = z.e.closest(".karte"); if (!k || !flaeche(k) || wischbar(z.e)) return;
      var r = mass(k), l = z.r.left - r.left, re = r.right - z.r.right;
      if (r.width > 100 && (l < 5 || re < 3)) fund("Text klebt am Rand", name(z.e) + " links " + zahl(l) + ", rechts " + zahl(re) + " px in " + name(k).split(" ")[0]);
    });

    // ------------------------------------------------------------- Kontrast
    function farbe(c) { var m = c.match(/[\d.]+/g); if (!m) return [0, 0, 0, 0]; m = m.map(Number); if (/^color\(srgb/.test(c)) m = [m[0] * 255, m[1] * 255, m[2] * 255, m[3]]; if (m[3] === undefined) m[3] = 1; return m; }
    function hell(c) { function f(v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); } return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }
    function ueber(o, u) { return [0, 1, 2].map(function (i) { return o[i] * o[3] + u[i] * (1 - o[3]); }); }
    var gemessen = new Set();
    zeilen.forEach(function (z) {
      if (gemessen.has(z.e)) return; gemessen.add(z.e);
      if (/^[·•–—|›‹/]+$/.test(z.t)) return;                       // Zierde, kein Text
      if (z.e.closest(":disabled, [aria-disabled=true]")) return;
      var kette = [], p = z.e, deck = 1;
      while (p) {
        var s = stil(p), c = farbe(s.backgroundColor), bild = s.backgroundImage; deck *= +s.opacity;
        if (bild !== "none") {
          // Auf einem Foto laesst sich nicht rechnen, und wo der Verlauf in
          // den Buchstaben steckt, auch nicht
          if (/url\(/.test(bild) || s.webkitBackgroundClip === "text") return;
          // Ein Verlauf zaehlt mit seiner guenstigsten Farbe: gemeldet wird
          // nur, was nirgends darauf zu lesen ist
          var dicht = false, lagen = bild.split(/,\s*(?=(?:repeating-)?(?:linear|radial|conic)-gradient)/).map(function (l) { return (l.match(/(rgba?|color)\([^()]*\)/g) || []).map(farbe); });
          if (lagen.some(function (l) { return !l.length; })) return;
          lagen.forEach(function (l) { kette.push(l); dicht = dicht || l.every(function (x) { return x[3] === 1; }); });
          if (dicht) break;
        }
        kette.push([c]);
        if (c[3] === 1) break; p = p.parentElement;
      }
      var gruende = [[255, 255, 255]];
      for (var i = kette.length - 1; i >= 0; i--) {
        var neu = {}; gruende.forEach(function (g) { kette[i].forEach(function (c) { var x = ueber(c, g); neu[x.map(Math.round).join()] = x; }); });
        gruende = Object.keys(neu).slice(0, 80).map(function (n) { return neu[n]; });
      }
      var f = farbe(stil(z.e).webkitTextFillColor || stil(z.e).color); f[3] *= deck;
      var k = Math.max.apply(null, gruende.map(function (u) { var a = hell(ueber(f, u)), b = hell(u); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }));
      // 3 : 1 ist die Untergrenze fuer grosse Schrift; darunter liest es im
      // Sonnenlicht niemand mehr
      // Das × auf einem Foto steht auf einem dunklen Kreis im ::before, den sieht die Rechnung nicht
      if (k < (kontrast || 3) && !z.e.classList.contains("mappe-weg")) fund("Kaum lesbar", name(z.e) + " Kontrast " + zahl(k) + " : 1" + ort(z.e));
    });
    return aus;
  };
})();
