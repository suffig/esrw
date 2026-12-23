/* Schiedsrichter-Gebuehrenabrechnung als fertiges PDF.
 *
 * Die Vorlage (docs/abrechnung/blanko.pdf) ist das Formular des EHV NRW ohne
 * Formularfelder. Statt die Felder auszufuellen - was auf dem iPhone oft leer
 * bleibt, weil Apple die Darstellung nicht selbst erzeugt - malen wir den Text
 * direkt auf die Seite: ein Anhang an die PDF-Datei mit einem zweiten
 * Inhaltsstrom. Das versteht jeder Betrachter und jeder Drucker.
 *
 * docs/abrechnung/vorlage.json sagt, wo die Felder liegen und welche
 * Objektnummern die Vorlage benutzt (erzeugt von scratchpad/vorlage_bauen.py).
 */
(function () {
  "use strict";

  var basis = document.currentScript ? document.currentScript.src.replace(/rechnung\.js.*$/, "") : "";
  var vorlagePromise = null;

  function laden() {
    if (!vorlagePromise) {
      vorlagePromise = Promise.all([
        fetch(basis + "abrechnung/vorlage.json").then(function (r) { if (!r.ok) throw new Error("Vorlage fehlt"); return r.json(); }),
        fetch(basis + "abrechnung/blanko.pdf").then(function (r) { if (!r.ok) throw new Error("Blanko fehlt"); return r.arrayBuffer(); })
      ]).then(function (r) { return { plan: r[0], pdf: new Uint8Array(r[1]) }; })
        .catch(function (e) { vorlagePromise = null; throw e; });
    }
    return vorlagePromise;
  }

  // --- kleine PDF-Helfer -------------------------------------------------
  // Text im PDF ist WinAnsi (Latin-1); Umlaute passen da hinein.
  function latin1(text) {
    var aus = [];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c === 0x2013 || c === 0x2014) c = 45;        // Gedankenstrich -> Bindestrich
      else if (c === 0x201e || c === 0x201c || c === 0x201d) c = 34; // Anfuehrungszeichen
      else if (c === 0x2019 || c === 0x2018) c = 39;
      else if (c === 0x20ac) c = 128;                   // Euro liegt in WinAnsi auf 128
      else if (c === 0x2026) c = 133;                   // Auslassungspunkte
      else if (c === 0x2212) c = 45;                    // Rechenminus
      else if (c === 0x2009 || c === 0x202f) c = 32;    // schmale Leerzeichen
      else if (c > 255) c = 63;                         // sonst Fragezeichen
      aus.push(c);
    }
    return aus;
  }
  function pdfText(text) {
    var roh = latin1(String(text == null ? "" : text)), aus = [];
    for (var i = 0; i < roh.length; i++) {
      var c = roh[i];
      if (c === 40 || c === 41 || c === 92) aus.push(92); // ( ) \ maskieren
      aus.push(c);
    }
    return aus;
  }
  // Breite eines Textes in Helvetica, grob nach den Standardbreiten
  var BREITEN = { " ": 278, "!": 278, '"': 355, "#": 556, "$": 556, "%": 889, "&": 667, "'": 191, "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278, ":": 278, ";": 278, "<": 584, "=": 584, ">": 584, "?": 556, "@": 1015, "[": 278, "\\": 278, "]": 278, "^": 469, "_": 556, "`": 333, "{": 334, "|": 260, "}": 334, "~": 584 };
  function breite(text, groesse) {
    var s = 0;
    for (var i = 0; i < text.length; i++) {
      var z = text[i], w;
      if (BREITEN[z] !== undefined) w = BREITEN[z];
      else if (z >= "0" && z <= "9") w = 556;
      else if (z >= "A" && z <= "Z") w = "IJ".indexOf(z) >= 0 ? 278 : "MW".indexOf(z) >= 0 ? 889 : 667;
      else if (z >= "a" && z <= "z") w = "ijl".indexOf(z) >= 0 ? 222 : "fkrt".indexOf(z) >= 0 ? 306 : "mw".indexOf(z) >= 0 ? 833 : 556;
      else w = 556;
      s += w;
    }
    return s * groesse / 1000;
  }
  // Passt der Text nicht ins Feld, wird die Schrift kleiner (bis 6,5 pt)
  function passendeGroesse(text, maxBreite, start) {
    var g = start || 10;
    while (g > 6.5 && breite(text, g) > maxBreite) g -= 0.5;
    return g;
  }

  function zeichnen(plan, werte) {
    var teile = ["q", "0 g", "BT"];
    var letzteGroesse = null;
    function feld(name, text, ausrichtung) {
      if (text === undefined || text === null || text === "") return;
      var f = plan.felder[name]; if (!f) return;
      text = String(text);
      var platz = f.x2 - f.x - 6;
      var g = passendeGroesse(text, platz, 10);
      var x = f.x + 3;
      if (ausrichtung === "rechts") x = f.x2 - 3 - breite(text, g);
      var y = f.y + (f.y2 - f.y) / 2 - g * 0.36;
      if (g !== letzteGroesse) { teile.push("/F1 " + g + " Tf"); letzteGroesse = g; }
      teile.push("1 0 0 1 " + x.toFixed(2) + " " + y.toFixed(2) + " Tm");
      teile.push("(" + String.fromCharCode.apply(null, pdfText(text)) + ") Tj");
    }
    Object.keys(werte).forEach(function (name) {
      var w = werte[name];
      if (w && typeof w === "object") feld(name, w.text, w.ausrichtung);
      else feld(name, w);
    });
    teile.push("ET");
    // Kleinunternehmer: Kreuz in das Kaestchen
    if (werte._kreuz) {
      var k = plan.felder[werte._kreuz];
      if (k) {
        var m = 2;
        teile.push("1.1 w 0 G");
        teile.push((k.x + m).toFixed(2) + " " + (k.y + m).toFixed(2) + " m " + (k.x2 - m).toFixed(2) + " " + (k.y2 - m).toFixed(2) + " l S");
        teile.push((k.x + m).toFixed(2) + " " + (k.y2 - m).toFixed(2) + " m " + (k.x2 - m).toFixed(2) + " " + (k.y + m).toFixed(2) + " l S");
      }
    }
    teile.push("Q");
    return teile.join("\n");
  }

  // --- Anhang an die PDF-Datei ------------------------------------------
  function anhaengen(plan, pdf, inhalt) {
    var neu = plan.maxObj + 1, schrift = plan.maxObj + 2;
    var seiteDict = plan.seiteDict
      .replace(/\/Contents\s+(\d+)\s+0\s+R/, "/Contents [ $1 0 R " + neu + " 0 R ]")
      .replace(/\/Font\s*<</, "/Font <<\n/F1 " + schrift + " 0 R");
    if (seiteDict.indexOf("/F1 ") < 0) throw new Error("Vorlage ohne Schriftbereich");

    var stuecke = [];
    var laenge = pdf.length;
    function zaehle(text) { var b = latin1(text); stuecke.push(b); laenge += b.length; return b.length; }

    var positionen = {};
    zaehle("\n");
    positionen[neu] = laenge;
    zaehle(neu + " 0 obj\n<< /Length " + latin1(inhalt).length + " >>\nstream\n" + inhalt + "\nendstream\nendobj\n");
    positionen[schrift] = laenge;
    zaehle(schrift + " 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
    positionen[plan.seite] = laenge;
    zaehle(plan.seite + " 0 obj\n" + seiteDict + "\nendobj\n");

    var xrefPos = laenge;
    function eintrag(pos) {
      var s = String(pos); while (s.length < 10) s = "0" + s;
      return s + " 00000 n \n";
    }
    var nummern = [plan.seite, neu, schrift].sort(function (a, b) { return a - b; });
    var tabelle = "xref\n0 1\n0000000000 65535 f \n";
    // Zusammenhaengende Nummern in einen Abschnitt
    var i = 0;
    while (i < nummern.length) {
      var j = i;
      while (j + 1 < nummern.length && nummern[j + 1] === nummern[j] + 1) j++;
      tabelle += nummern[i] + " " + (j - i + 1) + "\n";
      for (var k = i; k <= j; k++) tabelle += eintrag(positionen[nummern[k]]);
      i = j + 1;
    }
    zaehle(tabelle);
    zaehle("trailer\n<< /Size " + (plan.maxObj + 3) + " /Root " + plan.root + " 0 R /Prev " + plan.startxref + " >>\nstartxref\n" + xrefPos + "\n%%EOF\n");

    var gesamt = new Uint8Array(laenge);
    gesamt.set(pdf, 0);
    var pos = pdf.length;
    stuecke.forEach(function (b) { gesamt.set(b, pos); pos += b.length; });
    return gesamt;
  }

  // --- oeffentlich -------------------------------------------------------
  // werte: { "Feldname": "Text" | {text, ausrichtung}, _kreuz: "Feldname" }
  function bauen(werte) {
    return laden().then(function (v) {
      var inhalt = zeichnen(v.plan, werte);
      var bytes = anhaengen(v.plan, v.pdf, inhalt);
      return new Blob([bytes], { type: "application/pdf" });
    });
  }

  // --- ein eigenes Blatt ohne Vorlage -----------------------------------
  // Fuer Aufstellungen wie den Jahresabschluss. Bis Fassung 317 gab es den
  // nur als Druckansicht; aus einer Web-App auf dem iPhone heraus kommt
  // window.print() oft nicht an, und ans Finanzamt geht ohnehin eine Datei.
  //
  // zeilen: [{ links, rechts, groesse, fett, grau, art: "linie"|"abstand" }]
  // Zu lange Texte links brechen um; rechts steht in der ersten Zeile.
  // bilder (Fassung 334, Spielmappe): [{ titel, unter, jpeg: Uint8Array }],
  // je eine Seite. JPEG geht unveraendert hinein (DCTDecode) - die Masse
  // kommen aus dem Dateikopf.
  // { jpeg, ganz: true } (Fassung 335, Scanner): das Bild ist die Seite -
  // A4-breit, so hoch wie das Bild, ohne Rand, Titel und Fusszeile. Sonst
  // stuende jeder gescannte Zettel klein in einem weissen A4-Rahmen.
  function jpegMasse(b) {
    if (!b || b[0] !== 0xFF || b[1] !== 0xD8) return null;
    var i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      var m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return { hoehe: (b[i + 5] << 8) | b[i + 6], breite: (b[i + 7] << 8) | b[i + 8], farben: b[i + 9] };
      }
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return null;
  }
  // Version 2.01: die Seiten aus einem Blatt, das nur aus Scans besteht -
  // damit eine weitere dahinter passt. Liest nur, was blatt() selbst
  // geschrieben hat, Objekt fuer Objekt; bei allem anderen null. Ein fremdes
  // PDF zerlegen hiesse raten, und dann fehlte womoeglich eine Seite.
  function scanSeiten(b) {
    var i = 9, nr = 0, bilder = [], anzahl = null, kopf, ende, d, m;
    function text(von, bis) { return String.fromCharCode.apply(null, b.subarray(von, bis)); }
    function da(s) { if (text(i, i + s.length) !== s) return false; i += s.length; return true; }
    if (text(0, 9) !== "%PDF-1.4\n") return null;
    while (text(i, i + 5) !== "xref\n") {
      kopf = ++nr + " 0 obj\n";
      if (!da(kopf)) return null;
      ende = b.indexOf(10, i);
      if (ende < 0) return null;
      d = text(i, ende); i = ende + 1;
      m = /\/Length (\d+) >>$/.exec(d);
      if (m) {
        if (!da("stream\n")) return null;
        ende = i + parseInt(m[1], 10);
        if (ende > b.length) return null;
        if (d.indexOf("/DCTDecode") > 0) bilder.push(b.slice(i, ende));
        else if (!/^q [\d.]+ 0 0 [\d.]+ 0 0 cm \/Im1 Do Q$/.test(text(i, Math.min(ende, i + 200)))) return null;
        i = ende;
        if (!da("\nendstream\nendobj\n")) return null;
      } else {
        m = /^<< \/Type \/Pages .*\/Count (\d+) >>$/.exec(d);
        if (m) anzahl = parseInt(m[1], 10);
        if (!da("endobj\n")) return null;
      }
    }
    return anzahl && anzahl === bilder.length ? bilder : null;
  }
  function binaer(b) {
    var s = "";
    for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return s;
  }
  function blatt(zeilen, fuss, bilder) {
    var B = 595.28, H = 841.89, R = 50, UNTEN = 64;
    var seiten = [], ops = null, y = 0;
    function neueSeite() { ops = []; seiten.push(ops); y = H - 60; }
    function schreib(x, yy, s, g, fett, grau) {
      ops.push((grau ? "0.42 g" : "0 g") + " BT /" + (fett ? "F2" : "F1") + " " + g + " Tf 1 0 0 1 "
        + x.toFixed(2) + " " + yy.toFixed(2) + " Tm (" + String.fromCharCode.apply(null, pdfText(s)) + ") Tj ET");
    }
    function br(s, g, fett) { return breite(s, g) * (fett ? 1.07 : 1); }
    function umbrechen(s, g, fett, platz) {
      var woerter = String(s).split(/\s+/), aus = [], z = "";
      woerter.forEach(function (w) {
        var probe = z ? z + " " + w : w;
        if (!z || br(probe, g, fett) <= platz) z = probe;
        else { aus.push(z); z = w; }
      });
      if (z) aus.push(z);
      return aus.length ? aus : [""];
    }
    // Ein reiner Scan beginnt ohne leere Textseite davor
    if (zeilen.length || !(bilder || []).length) neueSeite();
    zeilen.forEach(function (z) {
      if (z.art === "abstand") { y -= z.hoehe || 8; return; }
      if (z.art === "linie") {
        if (y - 10 < UNTEN) neueSeite();
        y -= 6;
        ops.push("0.75 G 0.6 w " + R + " " + y.toFixed(2) + " m " + (B - R) + " " + y.toFixed(2) + " l S");
        y -= 6;
        return;
      }
      var g = z.groesse || 10, fett = !!z.fett, zeile = g * 1.42;
      var rechts = z.rechts == null ? "" : String(z.rechts);
      var platz = B - 2 * R - (rechts ? br(rechts, g, fett) + 18 : 0);
      var teile = umbrechen(z.links || "", g, fett, platz);
      // Eine Zeile samt Umbruch bleibt auf einer Seite zusammen
      if (y - zeile * teile.length < UNTEN) neueSeite();
      teile.forEach(function (t, i) {
        y -= zeile;
        if (t) schreib(R, y, t, g, fett, z.grau);
        if (i === 0 && rechts) schreib(B - R - br(rechts, g, fett), y, rechts, g, fett, z.grau);
      });
    });
    (bilder || []).forEach(function (b) {
      var m = jpegMasse(b.jpeg);
      if (!m || !m.breite || !m.hoehe) return;
      if (b.ganz) {
        var hg = B * m.hoehe / m.breite;
        ops = []; seiten.push(ops);
        ops.bild = { jpeg: b.jpeg, m: m }; ops.ganz = true; ops.masse = [B, hg];
        ops.push("q " + B.toFixed(2) + " 0 0 " + hg.toFixed(2) + " 0 0 cm /Im1 Do Q");
        return;
      }
      neueSeite();
      ops.bild = { jpeg: b.jpeg, m: m };
      y -= 14; schreib(R, y, b.titel || "", 11, true);
      if (b.unter) { y -= 13; schreib(R, y, b.unter, 8.5, false, true); }
      var maxB = B - 2 * R, maxH = y - 16 - UNTEN, f = Math.min(maxB / m.breite, maxH / m.hoehe);
      var w = m.breite * f, hh = m.hoehe * f;
      ops.push("q " + w.toFixed(2) + " 0 0 " + hh.toFixed(2) + " " + (R + (maxB - w) / 2).toFixed(2) + " " + (y - 16 - hh).toFixed(2) + " cm /Im1 Do Q");
    });
    if (!seiten.length) neueSeite();
    seiten.forEach(function (o, i) {
      if (o.ganz) return;
      var nr = "Seite " + (i + 1) + " von " + seiten.length;
      ops = o;
      if (fuss) schreib(R, 36, fuss, 8, false, true);
      schreib(B - R - breite(nr, 8), 36, nr, 8, false, true);
    });

    var objekte = [];
    objekte[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    objekte[1] = "";
    objekte[2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objekte[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    function neu(o) { objekte.push(o); return objekte.length; }
    var kinder = [];
    seiten.forEach(function (o) {
      var strom = o.join("\n"), inhalt = neu("<< /Length " + strom.length + " >>\nstream\n" + strom + "\nendstream"), xo = "";
      if (o.bild) {
        var m = o.bild.m, farbe = m.farben === 1 ? "/DeviceGray" : m.farben === 4 ? "/DeviceCMYK" : "/DeviceRGB";
        var nr = neu("<< /Type /XObject /Subtype /Image /Width " + m.breite + " /Height " + m.hoehe + " /ColorSpace " + farbe
          + " /BitsPerComponent 8 /Filter /DCTDecode /Length " + o.bild.jpeg.length + " >>\nstream\n" + binaer(o.bild.jpeg) + "\nendstream");
        xo = " /XObject << /Im1 " + nr + " 0 R >>";
      }
      var mb = o.masse || [B, H];
      kinder.push(neu("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + mb[0].toFixed(2) + " " + mb[1].toFixed(2) + "] "
        + "/Resources << /Font << /F1 3 0 R /F2 4 0 R >>" + xo + " >> /Contents " + inhalt + " 0 R >>") + " 0 R");
    });
    objekte[1] = "<< /Type /Pages /Kids [" + kinder.join(" ") + "] /Count " + kinder.length + " >>";
    // Alles ist hier schon ein Byte je Zeichen (pdfText liefert WinAnsi),
    // also sind Stringlaengen zugleich die Byte-Positionen fuer die xref.
    var aus = "%PDF-1.4\n", pos = [];
    objekte.forEach(function (o, i) { pos.push(aus.length); aus += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
    var xref = aus.length;
    aus += "xref\n0 " + (objekte.length + 1) + "\n0000000000 65535 f \n";
    pos.forEach(function (p) { var s = String(p); while (s.length < 10) s = "0" + s; aus += s + " 00000 n \n"; });
    aus += "trailer\n<< /Size " + (objekte.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    var bytes = new Uint8Array(aus.length);
    for (var i = 0; i < aus.length; i++) bytes[i] = aus.charCodeAt(i) & 255;
    return new Blob([bytes], { type: "application/pdf" });
  }

  window.Rechnung = {
    blatt: blatt,
    jpegMasse: jpegMasse,
    scanSeiten: scanSeiten,
    bauen: bauen,
    felder: function () { return laden().then(function (v) { return v.plan.felder; }); }
  };
})();
