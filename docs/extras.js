/* Extras (Fassung 356): Anzeigetafel, Eismaschine und Handzeichen.
 *
 * Alle drei sind von Haus aus aus und einzeln unter Einstellungen ->
 * Extras einzuschalten. Diese Datei holt app.js erst, wenn eines davon an
 * ist (ladeExtras) - wer keines will, laedt auch nichts. Das Aussehen
 * steht wie alles andere in index.html. Die Ticketabrisse im Archiv
 * brauchen keine eigene Logik und stehen in archivRendern().
 */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  function s(tag, attr, kinder) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attr || {}).forEach(function (k) { e.setAttribute(k, attr[k]); });
    (kinder || []).forEach(function (k) { if (k) e.appendChild(k); });
    return e;
  }
  function d(tag, klasse, text) {
    var e = document.createElement(tag); if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function ruhig() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }

  // -------------------------------------------------------- Anzeigetafel
  //
  // Sieben Segmente je Ziffer, auch die dunklen: erst sie machen aus
  // roten Zahlen eine Tafel. Gezeichnet wird einmal, danach wechselt nur
  // noch die Klasse - eine Uhr mit Sekunden baut sonst jede Sekunde neu.
  var SEGMENTE = { a: "3,2 5,0 15,0 17,2 15,4 5,4", g: "3,18 5,16 15,16 17,18 15,20 5,20", d: "3,34 5,32 15,32 17,34 15,36 5,36",
    f: "2,3 4,5 4,15 2,17 0,15 0,5", e: "2,19 4,21 4,31 2,33 0,31 0,21",
    b: "18,3 20,5 20,15 18,17 16,15 16,5", c: "18,19 20,21 20,31 18,33 16,31 16,21" };
  var ZIFFERN = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  function leuchtziffern(text) {
    var svg = s("svg", { "class": "led", "aria-hidden": "true" }), plaetze = [], muster = null;
    function bauen(t) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      plaetze = []; muster = t.replace(/[^:]/g, "0");
      // Leicht gekippt wie an der echten Tafel; die Breite zaehlt das mit
      var x = 4, reihe = s("g", { transform: "skewX(-5)" });
      t.split("").forEach(function (z) {
        if (z === ":") {
          reihe.appendChild(s("circle", { cx: x + 3, cy: 11, r: 2.2, "class": "an" }));
          reihe.appendChild(s("circle", { cx: x + 3, cy: 25, r: 2.2, "class": "an" }));
          plaetze.push(null); x += 10; return;
        }
        var teile = {}, g = s("g", { transform: "translate(" + x + " 0)" });
        Object.keys(SEGMENTE).forEach(function (k) { g.appendChild(teile[k] = s("polygon", { points: SEGMENTE[k] })); });
        reihe.appendChild(g); plaetze.push(teile); x += 26;
      });
      svg.appendChild(reihe);
      svg.setAttribute("viewBox", "0 -1 " + (x - 2) + " 38");
    }
    function setzen(t) {
      t = String(t);
      if (t === svg._text) return;
      if (muster !== t.replace(/[^:]/g, "0")) bauen(t);
      t.split("").forEach(function (z, i) {
        var teile = plaetze[i]; if (!teile) return;
        Object.keys(teile).forEach(function (k) { teile[k].setAttribute("class", (ZIFFERN[z] || "").indexOf(k) >= 0 ? "an" : ""); });
      });
      svg._text = t;
    }
    setzen(text);
    return { el: svg, setzen: setzen };
  }
  function zwei(n) { return (n < 10 ? "0" : "") + n; }
  // Worauf die Tafel gerade zaehlt. Ab einem Tag davor zaehlen Tage,
  // Stunden, Minuten, danach Stunden, Minuten, Sekunden. Gerundet wird
  // nach oben: "00:00:00" soll genau der Treffpunkt sein.
  function tafelStand(jetzt, treffpunkt, beginn) {
    var laeuft = jetzt >= beginn, ziel = jetzt < treffpunkt ? treffpunkt : beginn;
    var sek = laeuft ? Math.floor((jetzt - beginn) / 1000) : Math.ceil((ziel - jetzt) / 1000);
    var was = laeuft ? "Spiel läuft" : jetzt < treffpunkt ? "bis zum Treffpunkt" : "bis Spielbeginn";
    if (sek >= 86400) {
      var m = Math.ceil(sek / 60);
      return { was: was, felder: [["Tage", zwei(Math.floor(m / 1440))], ["Std", zwei(Math.floor(m / 60) % 24)], ["Min", zwei(m % 60)]] };
    }
    return { was: was, felder: [["Std", zwei(Math.floor(sek / 3600))], ["Min", zwei(Math.floor(sek / 60) % 60)], ["Sek", zwei(sek % 60)]] };
  }
  function uhrzeit(t) { var x = new Date(t); return zwei(x.getHours()) + ":" + zwei(x.getMinutes()); }
  // o: { paarung, beginn, treffpunkt }. Die Abfahrt kommt spaeter dazu
  // (sie haengt am Konto) - deshalb element._abfahrt(zeit).
  function tafel(o) {
    var box = d("div", "tafel"); box.setAttribute("aria-hidden", "true");
    var treff = new Date(o.treffpunkt).getTime(), beginn = new Date(o.beginn).getTime(), abfahrt = null;
    var vereine = String(o.paarung || "").split(/\s+[-–]\s+/).filter(Boolean);
    var teams = d("div", "tafel-teams" + (vereine.length === 2 ? "" : " eins"));
    if (vereine.length === 2) {
      [["Heim", vereine[0]], ["Gast", vereine[1]]].forEach(function (v) {
        var t = d("span"); t.appendChild(d("small", "", v[0])); t.appendChild(d("b", "", v[1])); teams.appendChild(t);
      });
    } else { var t1 = d("span"); t1.appendChild(d("b", "", o.paarung || "")); teams.appendChild(t1); }
    box.appendChild(teams);
    var uhrBox = d("div", "tafel-uhr"), was = d("div", "tafel-was"), zeiten = d("div", "tafel-zeiten");
    box.appendChild(uhrBox); box.appendChild(was); box.appendChild(zeiten);
    var felder = [];
    function zeitFeld(name, t) {
      var z = d("span"); z.appendChild(d("small", "", name)); z.appendChild(leuchtziffern(uhrzeit(t)).el);
      zeiten.appendChild(z); return z;
    }
    function zeitenBauen() {
      zeiten.textContent = "";
      box._feldAb = abfahrt ? zeitFeld("Abfahrt", abfahrt) : null;
      zeitFeld("Treffpunkt", treff); zeitFeld("Beginn", beginn);
    }
    function ticken() {
      var jetzt = Date.now(), st = tafelStand(jetzt, treff, beginn);
      st.felder.forEach(function (f, i) {
        var x = felder[i];
        if (!x) {
          if (i) uhrBox.appendChild(d("i", "", ":"));
          var sp = d("span"); x = felder[i] = { z: leuchtziffern(f[1]), n: d("small") };
          sp.appendChild(x.z.el); sp.appendChild(x.n); uhrBox.appendChild(sp);
        }
        x.z.setzen(f[1]); if (x.n.textContent !== f[0]) x.n.textContent = f[0];
      });
      // Wer laengst im Auto sitzen muesste, liest das gross
      var los = abfahrt && jetzt >= abfahrt && jetzt < treff;
      var satz = los ? "Jetzt losfahren" : st.was;
      if (was.textContent !== satz) was.textContent = satz;
      box.classList.toggle("eilt", !!los);
      if (box._feldAb) box._feldAb.classList.toggle("vorbei", jetzt >= abfahrt);
    }
    zeitenBauen(); ticken();
    var takt = setInterval(function () {
      if (!box.isConnected) { clearInterval(takt); return; }
      if (!document.hidden) ticken();
    }, 1000);
    box._abfahrt = function (t) { abfahrt = new Date(t).getTime(); zeitenBauen(); ticken(); };
    return box;
  }

  // --------------------------------------------------------- Eismaschine
  //
  // Faehrt los, sobald die Bahn zu sehen ist: wer das letzte Spiel unten
  // in der Liste abhakt, haette sie sonst oben verpasst. Zeichnet die
  // Seite waehrend der Fahrt neu, setzt die neue Bahn dort fort, wo die
  // alte war (laeufe).
  var EIS_DAUER = 5200, laeufe = {};
  var SPUREN = [
    "M182 19q2 -21 3 -46M236 39q0 18 4 48M245 43q-7 -9 -14 -17M238 39q38 9 60 -20M124 19q-28 6 -44 43M173 25q11 -26 37 -13M122 20q34 -8 68 -19M50 24q-18 8 -33 21" +
    "M155 53q-24 -14 -49 -30M80 36q-15 8 -27 26M136 8q12 -13 35 0M218 7q-33 -26 -52 -19M322 55q42 3 69 -33M238 13q2 19 9 50M312 6q40 20 64 1M339 34q-9 9 -8 43" +
    "M65 34q6 0 4 -19M247 30q20 25 25 11M300 62q3 -30 9 -53M79 45q-42 3 -74 30M136 55q-18 21 -41 30M102 61q-27 -3 -67 -41M321 11q25 16 49 31M172 46q-9 -37 0 -30" +
    "M98 33q-7 -22 -7 -24M75 40q32 21 53 15M-1 47q1 -1 -12 -39M-7 37q10 8 34 49M142 41q-35 10 -67 28",
    "M-10 57q10 25 12 27M322 50q-12 18 -39 -2M253 54q-1 12 -5 18M110 32q12 39 8 40M276 54q0 -28 16 -19M264 16q-8 -11 0 17M219 57q7 -19 25 -10M37 42q52 24 90 12M255 19q-42 -3 -72 21M151 9q-36 0 -75 -6M286 57q-12 -2 -40 -47M63 41q-13 27 -45 7",
    "M97 25q25 -2 47 -11M172 42q-34 26 -76 32M-9 37q-1 -12 -3 -25M191 47q-53 -11 -95 6M3 7q6 -13 28 12"
  ];
  function eismaschine() {
    // Seitenansicht, Fahrtrichtung rechts. Am Steuer sitzt einer von uns.
    return s("svg", { "class": "eismaschine", viewBox: "0 0 74 44", "aria-hidden": "true" }, [
      s("path", { "class": "em-duse", d: "M1 33h13v6H1z" }),
      s("path", { "class": "em-wanne", d: "M28 13l4-10h33a4 4 0 0 1 4 4v14H28z" }),
      s("path", { "class": "em-rumpf", d: "M12 21h57a4 4 0 0 1 4 4v9a2 2 0 0 1-2 2H12z" }),
      s("path", { "class": "em-streif", d: "M12 27h61v3H12z" }),
      s("path", { "class": "em-mann", d: "M15 21v-6a5 5 0 0 1 10 0v6z" }),
      s("path", { "class": "em-trikot", d: "M17.5 12v9M20.5 10.5V21M23.3 12.5V21" }),
      s("circle", { "class": "em-mann", cx: 20, cy: 6.4, r: 3.8 }),
      s("path", { "class": "em-helm", d: "M16 6a4 4 0 0 1 8 0z" }),
      s("path", { "class": "em-lenker", d: "M24 15l5 1.5" }),
      s("circle", { "class": "em-rad", cx: 24, cy: 36, r: 5.6 }),
      s("circle", { "class": "em-rad", cx: 60, cy: 36, r: 5.6 }),
      s("circle", { "class": "em-nabe", cx: 24, cy: 36, r: 2 }),
      s("circle", { "class": "em-nabe", cx: 60, cy: 36, r: 2 })
    ]);
  }
  // o: { text, schluessel, gefahren, losgefahren() }
  function eis(o) {
    var bahn = d("div", "eisbahn");
    // Kufenspuren: Boegen kreuz und quer, einmal ausgewuerfelt
    bahn.appendChild(s("svg", { "class": "eis-rau", viewBox: "0 0 340 60", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" }, SPUREN.map(function (p, i) {
      return s("path", { "class": ["", "hell", "tief"][i], d: p });
    })));
    var glatt = d("span", "eis-glatt"); glatt.appendChild(d("b", "", o.text)); bahn.appendChild(glatt);
    var seit = laeufe[o.schluessel];
    var faehrt = seit !== undefined && Date.now() - seit < EIS_DAUER;
    if (ruhig() || (o.gefahren && !faehrt)) {
      bahn.classList.add("fertig");
      if (!o.gefahren && o.losgefahren) o.losgefahren();
      return bahn;
    }
    function los(schon) {
      bahn.style.setProperty("--eis-weg", bahn.clientWidth + "px");
      bahn.style.setProperty("--eis-dauer", EIS_DAUER + "ms");
      bahn.style.setProperty("--eis-ab", -schon + "ms");
      bahn.appendChild(eismaschine());
      bahn.classList.add("faehrt");
      setTimeout(function () {
        bahn.classList.remove("faehrt"); bahn.classList.add("fertig");
        var m = bahn.querySelector(".eismaschine"); if (m) m.remove();
      }, EIS_DAUER - schon + 60);
    }
    // Eine Breite gibt es erst, wenn die Bahn in der Seite steht
    requestAnimationFrame(function () {
      if (!bahn.isConnected) return;
      if (faehrt) { los(Date.now() - seit); return; }
      function start() { laeufe[o.schluessel] = Date.now(); if (o.losgefahren) o.losgefahren(); los(0); }
      if (!window.IntersectionObserver) { start(); return; }
      var io = new IntersectionObserver(function (e) {
        if (!bahn.isConnected) { io.disconnect(); return; }
        if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); start(); }
      }, { threshold: 0.9 });
      io.observe(bahn);
    });
    return bahn;
  }

  // --------------------------------------------------------- Handzeichen
  //
  // Beschreibungen in eigenen Worten nach dem Anhang "Handzeichen" im
  // IIHF-Regelbuch 2023/24. Wo der Anhang kein Zeichen nennt, steht das
  // da - eine erfundene Geste waere schlimmer als keine.
  //
  // Gezeichnet wird eine Figur von vorn: der linke Arm im Bild (L) ist
  // der rechte des Schiedsrichters. Ein Arm ist [Ellbogen x, y, Hand x, y,
  // Form, Winkel der Hand, Groesse]; mehr als 1 heisst: zur Kamera hin.
  // Mehrere Posen sind eine Bewegung. "bein" zeigt statt der Figur ein
  // Bein von der Seite, dort gibt es nur den Unterarm A.
  var QUELLE = "Nach dem IIHF-Regelbuch 2023/24, Anhang Handzeichen.";
  function kreis() {
    var p = [];
    for (var i = 0; i < 12; i++) {
      var w = i / 12 * 2 * Math.PI, x = Math.cos(w) * 7, y = Math.sin(w) * 6;
      p.push({ L: [35, 64, 54 + x, 58 + y, "faust", 80], R: [85, 64, 66 - x, 58 - y, "faust", -80] });
    }
    return p;
  }
  var HAENGT = [86, 64, 84, 84, "faust", 180];
  var ZEICHEN = {
    "bandencheck": { t: "Eine Faust schlägt vor der Brust in die offene andere Hand.",
      p: [{ L: [32, 60, 42, 57, "faust", 90], R: [88, 62, 70, 55, "offen", -14] }, { L: [36, 64, 61, 57, "faust", 90], R: [88, 62, 70, 55, "offen", -14] }], pfeil: [[36, 73, 47, 78, 58, 72]] },
    "unerlaubterkorperangriff": { t: "Beide Fäuste kreisen vor der Brust umeinander.", rund: true, p: kreis(), bild: 3, pfeil: [[47, 46, 60, 36, 73, 46], [73, 72, 60, 82, 47, 72]] },
    "checkvonhinten": { t: "Beide Arme nach vorn gestreckt, Handflächen offen nach außen, in Schulterhöhe.",
      p: [{ L: [34, 58, 44, 52, "offen", 0, 1], R: [86, 58, 76, 52, "offen", 0, 1] }, { L: [36, 54, 40, 46, "offen", 0, 1.75], R: [84, 54, 80, 46, "offen", 0, 1.75] }], bild: 1 },
    "checkgegendasknie": { t: "Eine Hand schlägt hinten ans Bein, in die Kniekehle. Beide Schlittschuhe bleiben auf dem Eis.",
      bein: true, p: [{ A: [8, 22, 36, 54, "flach", 120] }, { A: [16, 26, 53, 56, "flach", 120] }], bild: 1, pfeil: [[26, 70, 36, 70, 47, 64]] },
    "ellbogencheck": { t: "Eine Hand tippt an den Ellbogen des anderen Arms.",
      p: [{ L: [44, 64, 68, 54, "flach", 80], R: [92, 58, 78, 78, "faust"] }, { L: [48, 64, 81, 57, "flach", 80], R: [92, 58, 78, 78, "faust"] }], bild: 1, vorn: "L", pfeil: [[56, 46, 64, 41, 74, 46]] },
    "kopfstoss": { kein: 1 },
    "checkgegendenkopf": { t: "Die flache Hand ohne Pfeife tippt seitlich an den Kopf.",
      p: [{ L: [22, 40, 35, 21, "flach", 10], R: HAENGT }, { L: [25, 38, 45, 20, "flach", 10], R: HAENGT }], bild: 1, pfeil: [[24, 14, 32, 6, 42, 8]] },
    "treten": { kein: 1 },
    "checkmitdemknie": { t: "Eine Handfläche schlägt aufs Knie. Beide Schlittschuhe bleiben auf dem Eis.",
      bein: true, p: [{ A: [112, 14, 94, 40, "flach", -120] }, { A: [106, 16, 78, 47, "flach", -120] }], bild: 1, pfeil: [[104, 58, 96, 62, 86, 58]] },
    "ubertriebeneharte": { breit: true, t: "Eine Faust, der Arm zur Seite gestreckt.",
      p: [{ L: [32, 58, 47, 50, "faust", 60], R: HAENGT }, { L: [26, 44, 7, 43, "faust", -90], R: HAENGT }], bild: 1, pfeil: [[36, 28, 24, 27, 12, 30]] },
    "slewfooting": { kein: 1 },
    "haltendesstockes": { t: "Halten: eine Hand umfasst vor der Brust das andere Handgelenk. Beim Halten des Stockes danach beide Hände, als hielten sie einen Stock.",
      p: [{ L: [36, 66, 63, 59, "faust", 80], R: [86, 64, 57, 50, "faust", -60] }], vorn: "L" },
    "haken": { t: "Beide Arme ziehen von vorn zum Bauch.",
      p: [{ L: [36, 54, 45, 48, "faust", 0, 1.5], R: [84, 54, 75, 48, "faust", 0, 1.5] }, { L: [34, 68, 51, 73, "faust", 70, 1], R: [86, 68, 69, 73, "faust", -70, 1] }], pfeil: [[30, 46, 24, 58, 32, 72], [90, 46, 96, 58, 88, 72]] },
    "behinderung": { t: "Beide Arme ruhig vor der Brust gekreuzt.", p: [{ L: [40, 66, 70, 47, "faust"], R: [80, 66, 50, 47, "faust"] }] },
    "beinstellen": { t: "Eine Hand schlägt unterhalb des Knies ans Bein.",
      bein: true, p: [{ A: [112, 34, 92, 66, "flach", -125] }, { A: [106, 40, 74, 72, "flach", -125] }], bild: 1, pfeil: [[102, 84, 94, 88, 82, 83]] },
    "stockendenstoss": { t: "Ein Unterarm mit Faust fährt unter den anderen Unterarm, dessen Handfläche nach unten zeigt.",
      p: [{ L: [30, 64, 42, 68, "faust", 90], R: [90, 56, 56, 52, "flach", -90] }, { L: [38, 66, 72, 67, "faust", 90], R: [90, 56, 56, 52, "flach", -90] }], bild: 1, pfeil: [[42, 82, 56, 84, 70, 80]] },
    "crosscheck": { t: "Beide Fäuste gehen vor der Brust nach vorn und zurück, etwa 30 Zentimeter.",
      p: [{ L: [34, 64, 49, 56, "faust", 20, 1], R: [86, 64, 71, 56, "faust", -20, 1] }, { L: [36, 60, 46, 53, "faust", 8, 1.7], R: [84, 60, 74, 53, "faust", -8, 1.7] }], bild: 1 },
    "hoherstock": { t: "Beide Fäuste übereinander in Höhe der Stirn.", p: [{ L: [30, 34, 53, 20, "faust", 70], R: [90, 28, 60, 10, "faust", -70] }] },
    "stockschlag": { t: "Eine Handkante schlägt quer auf den anderen Unterarm.",
      p: [{ L: [30, 44, 50, 34, "flach", 55], R: [90, 62, 54, 64, "faust", -90] }, { L: [38, 58, 64, 57, "flach", 70], R: [90, 62, 54, 64, "faust", -90] }], bild: 1, vorn: "L", pfeil: [[50, 34, 62, 32, 66, 46]] },
    "stockstich": { t: "Beide Hände stoßen nach vorn und fallen dann an die Seiten.",
      p: [{ L: [34, 64, 48, 60, "flach", 20, 1], R: [86, 64, 72, 60, "flach", -20, 1] }, { L: [37, 58, 46, 50, "flach", 8, 1.7], R: [83, 58, 74, 50, "flach", -8, 1.7] }, { L: [34, 64, 35, 84, "flach", 180, 1], R: [86, 64, 85, 84, "flach", 180, 1] }], bild: 1, pfeil: [[28, 52, 18, 64, 22, 80], [92, 52, 102, 64, 98, 80]] },
    "spielverzogerung": { t: "Eine flache Hand gleitet von der unteren Hand in der Körpermitte nach oben.",
      p: [{ L: [34, 64, 58, 68, "offen", 60], R: [86, 68, 64, 75, "flach", -90] }, { L: [34, 58, 58, 44, "offen", 30], R: [86, 68, 64, 75, "flach", -90] }], bild: 1, vorn: "L", pfeil: [[70, 67, 74, 56, 69, 45]] },
    "schwalbediving": { t: "Beide Hände in die Hüften. Wenn nötig, zeigen danach zwei Finger die Strafe an.",
      p: [{ L: [24, 62, 47, 79, "faust", 90], R: [96, 62, 73, 79, "faust", -90] }] },
    "zuvielespieler": { t: "Sechs Finger vor der Brust, eine Hand ist dabei ganz offen.", p: [{ L: [34, 66, 48, 54, "offen", 4, 1.25], R: [86, 66, 72, 54, "eins", -4, 1.25] }] },
    "fightingkampfen": { wie: "ubertriebeneharte", t: "Eine Faust, der Arm zur Seite gestreckt, wie bei Übertriebener Härte." },
    "kleinebankstrafe": { kein: 2 }
  };
  var KEIN = { 1: "Das IIHF-Regelbuch 2023/24 sieht dafür ausdrücklich kein eigenes Handzeichen vor.",
               2: "Im Anhang Handzeichen des IIHF-Regelbuchs 2023/24 steht dafür kein eigenes Zeichen." };
  function schluessel(name) {
    return String(name || "").toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[^a-z]/g, "");
  }
  // { text, quelle, zeichen: bool } oder null, wenn die Strafe hier fehlt
  // (der Betreiber pflegt strafen.json von Hand)
  function zeichenFuer(name) {
    var z = ZEICHEN[schluessel(name)];
    if (!z) return null;
    return z.kein ? { text: KEIN[z.kein], quelle: "", zeichen: false } : { text: z.t, quelle: QUELLE, zeichen: true };
  }

  // Haende um den Nullpunkt, Finger nach oben
  var HAND = {
    faust: function () { return [s("rect", { "class": "hz-f", x: -5, y: -5.2, width: 10, height: 9.6, rx: 3.4 }), s("path", { "class": "hz-l", d: "M-2-5v3.4M.8-5v3.4M3.2-4.6v3" })]; },
    offen: function () {
      var finger = "M-3.6 0V-7.6M-1.2 0V-9.4M1.2 0V-9M3.6 0V-7M4 3L7.4-1.4";
      return [s("path", { "class": "hz-fa", d: finger }), s("rect", { "class": "hz-f", x: -5, y: -2, width: 10, height: 8, rx: 3 }), s("path", { "class": "hz-fi", d: finger })];
    },
    flach: function () { return [s("path", { "class": "hz-f", d: "M-2.8 4.5V-6.8a2.8 2.8 0 0 1 5.6 0V4.5z" }), s("path", { "class": "hz-l", d: "M2.8-.5l2.8-3.2" })]; },
    eins: function () { return [s("path", { "class": "hz-fa", d: "M-2 0V-14" }), s("path", { "class": "hz-fi", d: "M-2-2V-14" })].concat(HAND.faust()); }
  };
  // rechts: im Bild die andere Hand, also gespiegelt - sonst zeigen beide
  // Daumen in dieselbe Richtung
  function arm(form, rechts) {
    var a = s("path", { "class": "hz-aa" }), i = s("path", { "class": "hz-ai" }), b = s("path", { "class": "hz-ab" });
    var hand = s("g", {}, HAND[form]());
    return { el: s("g", {}, [a, i, b, hand]),
      // start: Schulter, oder null beim Unterarm allein (Bein)
      setzen: function (start, p) {
        var w = p[5] === undefined ? Math.atan2(p[2] - p[0], p[1] - p[3]) * 180 / Math.PI : p[5], g = p[6] || 1;
        var weg = (start ? "M" + start[0] + " " + start[1] + "L" : "M") + p[0] + " " + p[1] + "L" + p[2] + " " + p[3];
        a.setAttribute("d", weg); i.setAttribute("d", weg);
        // Armbinde am Oberarm
        if (start) {
          var x = p[0] - start[0], y = p[1] - start[1];
          b.setAttribute("d", "M" + (start[0] + x * 0.42) + " " + (start[1] + y * 0.42) + "L" + (start[0] + x * 0.72) + " " + (start[1] + y * 0.72));
        }
        hand.setAttribute("transform", "translate(" + p[2] + " " + p[3] + ") rotate(" + w + ") scale(" + (rechts ? -g : g) + " " + g + ")");
      } };
  }
  function pfeil(p) {
    var w = Math.atan2(p[5] - p[3], p[4] - p[2]), x = p[4], y = p[5], l = 6;
    function spitze(v) { return (x - l * Math.cos(w + v)) + " " + (y - l * Math.sin(w + v)); }
    return s("path", { "class": "hz-pfeil", d: "M" + p[0] + " " + p[1] + "Q" + p[2] + " " + p[3] + " " + x + " " + y + "M" + spitze(0.55) + "L" + x + " " + y + "L" + spitze(-0.55) });
  }
  function rumpf() {
    return [
      s("path", { "class": "hz-d", d: "M50 82h20l2 16H62l-2-6-2 6H48z" }),
      s("path", { "class": "hz-f", d: "M46 36q14-5 28 0l3 8-6 12v28H49V56l-6-12z" }),
      s("path", { "class": "hz-streif", d: "M52.5 36v47M57.5 35v48M62.5 35v48M67.5 36v47" }),
      s("path", { "class": "hz-f", d: "M56 29h8v5q-4 3-8 0z" }),
      s("circle", { "class": "hz-f", cx: 60, cy: 21, r: 10 }),
      s("path", { "class": "hz-d", d: "M49.4 20a10.6 10.6 0 0 1 21.2 0z" }),
      s("path", { "class": "hz-l", d: "M52 24.5h16" })
    ];
  }
  function bein() {
    var hinten = "M52 8L42 58L36 98", vorn = "M66 8L66 54L60 98";
    function schuh(x, k) { return s("path", { "class": k, d: "M" + (x - 8) + " 94h14l11 8q2 5-2 5H" + (x - 8) + "zM" + (x - 10) + " 111h30M" + (x - 5) + " 107v4M" + (x + 12) + " 107v4" }); }
    return [
      s("path", { "class": "hz-eis", d: "M8 112.5h104" }),
      s("g", { opacity: 0.4 }, [s("path", { "class": "hz-ba", d: hinten }), s("path", { "class": "hz-bi", d: hinten }), schuh(36, "hz-schuh")]),
      s("path", { "class": "hz-ba", d: vorn }), s("path", { "class": "hz-bi", d: vorn }), schuh(60, "hz-schuh"),
      s("path", { "class": "hz-l", d: "M72 47q4 7 0 14" })
    ];
  }
  function zwischen(a, b, k) {
    if (!a) return b;
    return b.map(function (w, i) {
      var v = a[i];
      if (typeof w !== "number" || typeof v !== "number") return w;
      if (i === 5 && Math.abs(w - v) > 180) v += w > v ? 360 : -360;   // kurzer Weg
      return v + (w - v) * k;
    });
  }
  // gross: mit Bewegung, solange das Bild in der Seite steht
  function zeichenBild(name, gross) {
    var z = ZEICHEN[schluessel(name)];
    if (!z || z.kein) return null;
    if (z.wie) z = ZEICHEN[z.wie];
    var svg = s("svg", { "class": "handzeichen" + (gross ? " gross" : ""), viewBox: z.bein ? "10 22 100 94" : z.breit ? "0 3 100 96" : "10 3 100 96", "aria-hidden": "true" });
    var da = z.p[0], teile = {}, still = z.p[z.bild || 0];
    (z.bein ? bein() : rumpf()).forEach(function (e) { svg.appendChild(e); });
    (z.bein ? ["A"] : z.vorn === "L" || !z.vorn ? ["R", "L"] : ["L", "R"]).forEach(function (k) { teile[k] = arm(da[k][4], k === "R"); svg.appendChild(teile[k].el); });
    var SCHULTER = { L: [46, 41], R: [74, 41], A: null };
    function setzen(pose) { Object.keys(teile).forEach(function (k) { teile[k].setzen(SCHULTER[k], pose[k]); }); }
    function mische(a, b, k) { var o = {}; Object.keys(teile).forEach(function (n) { o[n] = zwischen(a[n], b[n], k); }); return o; }
    (z.pfeil || []).forEach(function (p) { svg.appendChild(pfeil(p)); });
    setzen(still);
    if (gross && z.p.length > 1 && !ruhig()) {
      var t0 = null, n = z.p.length, schritt = z.rund ? 110 : 750;
      requestAnimationFrame(function bild(t) {
        if (!svg.isConnected) return;
        if (t0 === null) t0 = t;
        var x = (t - t0) / schritt, i = Math.floor(x) % n, k = x - Math.floor(x);
        if (!z.rund) { k = Math.min(1, k * 1.6); k = k * k * (3 - 2 * k); }
        setzen(mische(z.p[i], z.p[(i + 1) % n], k));
        requestAnimationFrame(bild);
      });
    }
    return svg;
  }

  window.Extras = { tafel: tafel, eis: eis, zeichenBild: zeichenBild, zeichenFuer: zeichenFuer,
                    pruefstand: { tafelStand: tafelStand, zeichenFuer: zeichenFuer } };
})();
