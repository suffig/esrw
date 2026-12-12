/* Extras (seit Fassung 356): Anzeigetafel, Eismaschine und Handzeichen,
 * seit 357 dazu Torlampe und Stempelheft, seit 358 Kabinentuer und
 * Strichliste, seit 364 Spielbogen, seit 365 Sammelkarte, seit 374
 * Kufenspuren.
 *
 * Alle sind von Haus aus aus und einzeln unter Einstellungen ->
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

  // ------------------------------------------------------------ Torlampe
  //
  // Sitzt anstelle des Symbols im Banner "Neues Spiel" und dreht sich
  // einmal. Start zeichnet das Banner mehrmals neu (Daten, Profil, Konto);
  // deshalb merkt sich "laeuft", bis wann sie noch dreht - sonst bliebe
  // sie beim zweiten Zeichnen stehen oder finge von vorn an.
  var LAMPE_DAUER = 4600, lampeLaeuft = null;
  function lampenBild() {
    return s("svg", { "class": "lampe", viewBox: "0 0 34 34", "aria-hidden": "true" }, [
      s("path", { "class": "lampe-glas", d: "M8 24V16a9 9 0 0 1 18 0v8z" }),
      s("g", { "class": "lampe-spiegel" }, [s("path", { d: "M12.5 23v-7.5a4.5 4.5 0 0 1 9 0V23z" })]),
      s("path", { "class": "lampe-glanz", d: "M11.5 20v-4.5a5.6 5.6 0 0 1 3-5" }),
      s("rect", { "class": "lampe-fuss", x: 5, y: 24, width: 24, height: 5.5, rx: 1.8 }),
      s("path", { "class": "lampe-rille", d: "M5.5 26.2h23" })
    ]);
  }
  // o: { schluessel, frisch, gezeigt(), aus() }
  function lampe(karte, platz, o) {
    platz.textContent = ""; platz.appendChild(lampenBild());
    platz.classList.add("ist-lampe");
    var jetzt = Date.now();
    if (o.frisch && !(lampeLaeuft && lampeLaeuft.schluessel === o.schluessel)) {
      lampeLaeuft = { schluessel: o.schluessel, bis: jetzt + LAMPE_DAUER };
      if (o.gezeigt) o.gezeigt();
    }
    if (!lampeLaeuft || lampeLaeuft.schluessel !== o.schluessel || lampeLaeuft.bis <= jetzt) return;
    var licht = d("span", "lampe-licht"); licht.setAttribute("aria-hidden", "true");
    karte.insertBefore(licht, karte.firstChild);
    karte.classList.add("lampe-an"); if (ruhig()) karte.classList.add("lampe-still");
    setTimeout(function () {
      karte.classList.remove("lampe-an", "lampe-still");
      if (licht.parentNode) licht.parentNode.removeChild(licht);
      if (o.aus) o.aus();
    }, lampeLaeuft.bis - jetzt);
  }

  // --------------------------------------------------------- Stempelheft
  //
  // Form, Farbe, Zeichen und Schraeglage kommen aus dem Hallennamen: jede
  // Halle hat immer denselben Stempel, auf jedem Geraet.
  function wuerfel(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
    return h >>> 0;
  }
  function ortAus(adresse) {
    var m = /\b\d{5}\s+([^,]+?)\s*$/.exec(String(adresse || ""));
    return m ? m[1] : "";
  }
  // Das Wort auf dem Stempel: der Ort aus der Adresse, sonst das laengste
  // Wort des Hallennamens, das nicht bloss "Halle" heisst
  function stempelOrt(name, adresse) {
    var ort = ortAus(adresse);
    if (ort) return ort;
    var w = String(name || "").split(/[\s-]+/).filter(function (x) { return x.length > 2 && !/halle|stadion|zentrum|center|arena/i.test(x); })
      .sort(function (a, b) { return b.length - a.length; });
    return w[0] || String(name || "");
  }
  // Erst die Stempel in der Reihenfolge, in der man sie bekam, dann die
  // leeren Felder: zuerst Hallen, in denen schon ein Spiel ansteht
  function stempelListe(spiele, hallen, adressen, jetzt) {
    var je = {};
    function halle(n) { return je[n] || (je[n] = { name: n, ort: stempelOrt(n, (adressen || {})[n]), n: 0, erste: null, naechstes: null, bekannt: false }); }
    (hallen || []).forEach(function (n) { halle(n).bekannt = true; });
    (spiele || []).forEach(function (sp) {
      if (!sp.halle || !sp.beginn) return;
      var x = halle(sp.halle), t = new Date(sp.beginn).getTime();
      if (isNaN(t)) return;
      if (t < jetzt) { x.n++; if (x.erste === null || t < x.erste) x.erste = t; }
      else if (x.naechstes === null || t < x.naechstes) x.naechstes = t;
    });
    return Object.keys(je).map(function (n) { return je[n]; }).sort(function (a, b) {
      if (!a.n !== !b.n) return a.n ? -1 : 1;
      if (a.n) return a.erste - b.erste;
      if ((a.naechstes === null) !== (b.naechstes === null)) return a.naechstes === null ? 1 : -1;
      if (a.naechstes !== null) return a.naechstes - b.naechstes;
      return a.ort.localeCompare(b.ort, "de") || a.name.localeCompare(b.name, "de");
    });
  }
  function tagMonat(t) { var x = new Date(t); return zwei(x.getDate()) + "." + zwei(x.getMonth() + 1) + "."; }
  var stempelNr = 0;
  function txt(attr, text) { var t = s("text", attr); t.textContent = text; return t; }
  var STEMPEL_ZEICHEN = [
    // Puck, gekreuzte Schlaeger, Pfeife, Schneeflocke
    "M-8 -1.5a8 3 0 0 1 16 0v3a8 3 0 0 1 -16 0zM-8 -1.5a8 3 0 0 0 16 0",
    "M-8 -6L4 5h5M8 -6L-4 5h-5",
    "M-9 -4H2a5.2 5.2 0 1 1 -5.2 5.2V0H-9zM3.6 1.2a1.6 1.6 0 1 1 -3.2 0a1.6 1.6 0 1 1 3.2 0",
    "M0 -6.5V6.5M-5.6 -3.2L5.6 3.2M-5.6 3.2L5.6 -3.2M-2 -6L0 -4L2 -6M-2 6L0 4L2 6"
  ];
  function stempelBild(x) {
    var z = wuerfel(x.name), form = z % 4, ort = x.ort.toUpperCase(), lang = ort.length;
    var svg = s("svg", { "class": "stempel tinte-" + ((z >>> 3) % 4), viewBox: "0 0 100 100", "aria-hidden": "true" });
    var g = s("g", { transform: "rotate(" + (((z >>> 6) % 19) - 9) + " 50 50)" }); svg.appendChild(g);
    var datum = tagMonat(x.erste), jahr = String(new Date(x.erste).getFullYear()), zeichen = STEMPEL_ZEICHEN[(z >>> 11) % 4];
    if (form === 0) {
      // Rund: der Ort laeuft im Ring
      var id = "stempel-bogen-" + (++stempelNr), gr = Math.min(11, 138 / Math.max(lang, 1));
      g.appendChild(s("circle", { cx: 50, cy: 50, r: 45, "class": "dick" }));
      g.appendChild(s("circle", { cx: 50, cy: 50, r: 29 }));
      g.appendChild(s("path", { id: id, d: "M15.5 50a34.5 34.5 0 1 1 69 0", "class": "bahn" }));
      var tp = s("textPath", { href: "#" + id, startOffset: "50%" }); tp.textContent = ort;
      g.appendChild(s("text", { "font-size": gr, "text-anchor": "middle", "class": "weit" }, [tp]));
      g.appendChild(s("path", { d: "M20.5 64l3.2 1.6-1.6 3.2zM79.5 64l-3.2 1.6 1.6 3.2z", "class": "voll" }));
      g.appendChild(txt({ x: 50, y: 89, "font-size": 7.5, "text-anchor": "middle", "class": "weit" }, "ESRW"));
      g.appendChild(s("path", { d: zeichen, transform: "translate(50 34.5) scale(.75)" }));
      g.appendChild(txt({ x: 50, y: 54.5, "font-size": 15, "text-anchor": "middle" }, datum));
      g.appendChild(txt({ x: 50, y: 66.5, "font-size": 9.5, "text-anchor": "middle" }, jahr));
      return svg;
    }
    if (form === 1) {
      g.appendChild(s("rect", { x: 4, y: 20, width: 92, height: 60, rx: 7, "class": "dick" }));
      g.appendChild(s("rect", { x: 8.5, y: 24.5, width: 83, height: 51, rx: 4 }));
    } else if (form === 2) {
      g.appendChild(s("ellipse", { cx: 50, cy: 50, rx: 47, ry: 35, "class": "dick" }));
      g.appendChild(s("ellipse", { cx: 50, cy: 50, rx: 42.5, ry: 30.5 }));
    } else {
      g.appendChild(s("path", { d: "M25 12h50l22 38-22 38H25L3 50z", "class": "dick" }));
      g.appendChild(s("path", { d: "M27.5 16.5h45L92 50 72.5 83.5h-45L8 50z" }));
    }
    var breit = form === 1 ? 78 : 74;
    g.appendChild(s("path", { d: zeichen, transform: "translate(50 " + (form === 1 ? 33 : form === 2 ? 30 : 29) + ") scale(.8)" }));
    g.appendChild(txt({ x: 50, y: 50.5, "font-size": Math.min(13, breit / (Math.max(lang, 1) * 0.8)), "text-anchor": "middle", "class": "weit" }, ort));
    g.appendChild(s("path", { d: "M22 54.5h56", "class": "duenn" }));
    g.appendChild(txt({ x: 50, y: form === 1 ? 68 : 67, "font-size": 12.5, "text-anchor": "middle" }, datum + jahr.slice(2)));
    return svg;
  }
  // Wo die Farbe nicht ganz aufs Papier kam - nur am Rand, in der Mitte
  // frass es die Ziffern an
  function abrieb(svg, name) {
    var z = wuerfel(name + "#");
    for (var i = 0; i < 9; i++) {
      z = Math.imul(z ^ (z >>> 13), 1597334677) >>> 0;
      var w = (z % 360) * Math.PI / 180, weg = 36 + ((z >>> 9) % 12);
      svg.appendChild(s("circle", { "class": "papier", cx: 50 + Math.cos(w) * weg, cy: 50 + Math.sin(w) * weg * 0.86, r: 0.5 + ((z >>> 16) % 10) / 8 }));
    }
    return svg;
  }
  // o: { liste, frisch: [name], ziel(name) }
  function stempelheft(o) {
    var da = o.liste.filter(function (x) { return x.n; }), leer = o.liste.filter(function (x) { return !x.n; });
    var box = d("div", "karte stempel-seite"), kopf = d("div", "stempel-kopf");
    kopf.appendChild(d("b", null, da.length + " von " + o.liste.length + " Hallen"));
    var neu = da[da.length - 1];
    kopf.appendChild(d("small", null, "zuletzt neu: " + neu.name + " am " + tagMonat(neu.erste) + new Date(neu.erste).getFullYear()));
    var balken = d("span", "stempel-balken"), b = d("i"); balken.setAttribute("aria-hidden", "true");
    b.style.width = Math.round(da.length / o.liste.length * 100) + "%"; balken.appendChild(b); kopf.appendChild(balken);
    box.appendChild(kopf);
    var feld = d("div", "stempel-feld"); box.appendChild(feld);
    function zelle(x) {
      var a = d(x.bekannt ? "a" : "span", "stempel-zelle" + (x.n ? "" : " ohne-stempel")); if (x.bekannt) a.href = o.ziel(x.name);
      var unter = x.n ? x.n + (x.n === 1 ? " Spiel" : " Spiele") : x.naechstes ? "am " + tagMonat(x.naechstes) : "noch frei";
      a.setAttribute("aria-label", x.name + ": " + (x.n ? unter + ", zum ersten Mal am " + tagMonat(x.erste) + new Date(x.erste).getFullYear() : x.naechstes ? "dein erstes Spiel dort " + unter : "noch kein Stempel"));
      if (x.n) a.appendChild(abrieb(stempelBild(x), x.name));
      else a.appendChild(d("span", "stempel-leer", x.ort));
      a.appendChild(d("b", null, x.name)); a.appendChild(d("small", null, unter));
      var i = o.frisch.indexOf(x.name);
      if (x.n && i >= 0 && i < 6 && !ruhig()) { a.classList.add("frisch"); a.style.setProperty("--ab", (0.35 + i * 0.45) + "s"); }
      return a;
    }
    da.forEach(function (x) { feld.appendChild(zelle(x)); });
    // Leere Felder: die mit Spiel immer, dazu so viele, dass die Reihe
    // voll wird und man sieht, dass es weitergeht
    var mit = leer.filter(function (x) { return x.naechstes; }).length;
    var zeigen = Math.max(mit, 3); while ((da.length + zeigen) % 3) zeigen++;
    if (leer.length - zeigen < 3) zeigen = leer.length;
    leer.slice(0, zeigen).forEach(function (x) { feld.appendChild(zelle(x)); });
    var rest = leer.slice(zeigen);
    if (rest.length) {
      var k = d("button", "textknopf stempel-mehr", "Noch " + rest.length + " Hallen ohne Stempel zeigen"); k.type = "button";
      k.addEventListener("click", function () { rest.forEach(function (x) { feld.appendChild(zelle(x)); }); k.parentNode.removeChild(k); });
      box.appendChild(k);
    }
    return box;
  }

  // -------------------------------------------------------- Handschrift
  //
  // Blockschrift aus einem Strich: Filzstift auf dem Klebeband, Kreide auf
  // der Tafel. Selbst gezeichnet statt einer Schriftart - eine Handschrift
  // hat jedes Geraet eine andere und Android oft gar keine lesbare.
  // [Breite, Pfad], 14 hoch, Grundlinie bei 14.
  var STRICHE = {
    A: [9, "M0 14 4.5 0 9 14M1.7 9H7.3"], B: [8, "M0 0V14M0 0H4Q7.5 .3 7.5 3.4 7.5 6.6 4 6.8H0M4 6.8Q8 7.2 8 10.4 8 14 4 14H0"],
    C: [8.6, "M8.5 2.5Q7 0 4.8 0 0 .2 0 7 0 13.8 4.8 14 7 14 8.5 11.5"], D: [9, "M0 0V14M0 0H3.5Q9 .8 9 7 9 13.2 3.5 14H0"],
    E: [7, "M7 0H0V14H7M0 6.8H5.6"], F: [7, "M7 0H0V14M0 6.8H5.4"], G: [9, "M8.6 2.5Q7 0 4.8 0 0 .2 0 7 0 13.8 4.8 14 8.6 14 9 8H5.2"],
    H: [8.5, "M0 0V14M8.5 0V14M0 6.8H8.5"], I: [0, "M0 0V14"], J: [6, "M6 0V10Q6 14 2.8 14 .6 14 0 11.6"],
    K: [8, "M0 0V14M7.6 0 0 8M2.6 5.4 8 14"], L: [6.6, "M0 0V14H6.6"], M: [11, "M0 14V0L5.5 9 11 0V14"], N: [8.8, "M0 14V0L8.8 14V0"],
    O: [10, "M5 0Q0 .2 0 7 0 13.8 5 14 10 13.8 10 7 10 .2 5 0Z"], P: [7.6, "M0 14V0H4Q7.6 .3 7.6 3.9 7.6 7.5 4 7.7H0"],
    Q: [10.4, "M5 0Q0 .2 0 7 0 13.8 5 14 10 13.8 10 7 10 .2 5 0ZM6 10 10.4 14.6"], R: [8, "M0 14V0H4Q7.6 .3 7.6 3.9 7.6 7.5 4 7.7H0M3.6 7.7 8 14"],
    S: [7.8, "M7.4 2.2Q6.2 0 3.9 0 .3 .2 .3 3.4 .3 6.2 4 6.9 7.8 7.6 7.8 10.6 7.8 13.9 4 14 1.2 14 0 11.6"], T: [8.4, "M0 0H8.4M4.2 0V14"],
    U: [8.6, "M0 0V9.4Q0 14 4.3 14 8.6 14 8.6 9.4V0"], V: [9, "M0 0 4.5 14 9 0"], W: [13, "M0 0 3.2 14 6.5 3 9.8 14 13 0"],
    X: [8.6, "M0 0 8.6 14M8.6 0 0 14"], Y: [8.6, "M0 0 4.3 7 8.6 0M4.3 7V14"], Z: [8, "M0 0H8L0 14H8"],
    0: [8, "M4 0Q0 .2 0 7 0 13.8 4 14 8 13.8 8 7 8 .2 4 0Z"], 1: [3.6, "M0 3 3.6 0V14"], 2: [7.6, "M.2 3Q.8 0 3.8 0 7.4 0 7.4 3.6 7.4 6 4 9.2L0 14H7.6"],
    3: [7.4, "M.4 1.8Q1.6 0 3.8 0 7 .2 7 3.3 7 6.4 3.2 6.6 7.4 6.8 7.4 10.4 7.4 14 3.6 14 1 14 0 11.8"], 4: [8.4, "M6.2 14V0L0 9.8H8.4"],
    5: [7.6, "M7 0H1L.5 6.2Q2 5.2 3.8 5.2 7.6 5.4 7.6 9.6 7.6 14 3.6 14 1 14 0 12"], 6: [7.8, "M6.6 .4Q0 2.6 0 9.4 0 14 4 14 7.8 14 7.8 9.9 7.8 6 4.2 6 1 6 .1 9"],
    7: [7.6, "M0 0H7.6L2.8 14"], 8: [7.6, "M3.8 6.6Q.5 6.2 .5 3.2 .5 0 3.8 0 7.1 0 7.1 3.2 7.1 6.2 3.8 6.6 0 7 0 10.4 0 14 3.8 14 7.6 14 7.6 10.4 7.6 7 3.8 6.6Z"],
    9: [7.8, "M7.7 5Q6.8 8 3.6 8 0 8 0 4.1 0 0 3.8 0 7.8 0 7.8 4.6 7.8 11.4 1.2 13.6"],
    // Diese drei zerlegt normalize() nicht in Buchstabe und Zeichen
    "Ł": [6.6, "M0 0V14H6.6M-2 8.8 3.6 5.2"], "Ø": [10, "M5 0Q0 .2 0 7 0 13.8 5 14 10 13.8 10 7 10 .2 5 0ZM-.4 15 10.4-1"], "Đ": [9, "M0 0V14M0 0H3.5Q9 .8 9 7 9 13.2 3.5 14H0M-2.4 7H3.6"],
    "-": [5, "M0 7.4H5"], "/": [5, "M0 14.6 5-.6"], ".": [0, "M0 13.7V14"], "'": [0, "M0 0V3"],
    ",": [1, "M1 13.4 0 16.2"], ":": [0, "M0 5V5.3M0 12.7V13"], "(": [2.4, "M2.4-1Q-2.2 7 2.4 15"], ")": [2.4, "M0-1Q4.6 7 0 15"]
  };
  // Zeichen ueber und unter dem Buchstaben, um seine Mitte gezeichnet. Ein
  // Name ohne seinen Haken ist ein anderer Name.
  var AKZENTE = {
    "\u0308": "M-2.2-3.4V-3.1M2.2-3.4V-3.1", "\u0301": "M-1-2.4 1.6-4.6", "\u0300": "M1-2.4-1.6-4.6", "\u0302": "M-2.4-2.4 0-4.6 2.4-2.4",
    "\u030C": "M-2.4-4.6 0-2.4 2.4-4.6", "\u0303": "M-2.8-2.8Q-1.2-4.8 0-3.5 1.2-2.2 2.8-4.2", "\u030A": "M0-4.8Q-1.8-4.8-1.8-3.3 0-1.4 1.8-3.3 1.8-4.8 0-4.8",
    "\u0306": "M-2.4-4.6Q0-1.4 2.4-4.6", "\u0304": "M-2.4-3.4H2.4", "\u0307": "M0-3.4V-3.1", "\u0327": "M.2 14.4Q2 15.6-.8 16.8", "\u0328": "M1 14.2Q-1 16.4 1.8 16.8"
  };
  var ERSATZ = { "Æ": "AE", "Œ": "OE", "–": "-", "’": "'", "ẞ": "SS" };
  // Zufall, der bei jedem Zeichnen derselbe ist - sonst wackelt die
  // Schrift bei jedem Neuzeichnen anders
  function krumm(n) { var x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
  // Was geschrieben wird, Buchstabe fuer Buchstabe: [Zeichen, Akzente].
  // null, wenn eines fehlt (kyrillisch etwa) - dann nimmt der Aufrufer die
  // gewoehnliche Schrift, statt Buchstaben zu verschlucken.
  function buchstaben(text) {
    var aus = [], fehlt = false;
    Array.from(String(text || "").toUpperCase()).forEach(function (z) {
      Array.from(ERSATZ[z] || z.normalize("NFD")).forEach(function (c) {
        if (AKZENTE[c] && aus.length) aus[aus.length - 1][1].push(c);
        else if (c === " " || STRICHE[c]) aus.push([c, []]);
        else fehlt = true;
      });
    });
    return fehlt || !aus.length ? null : aus;
  }
  function schriftzug(text, klasse, saat) {
    var l = buchstaben(text); if (!l) return d("span", "handschrift-ersatz " + (klasse || ""), text);
    var x = 1.6, g = s("g", {}); saat = saat || String(text).length;
    l.forEach(function (b, i) {
      if (b[0] === " ") { x += 5.4; return; }
      var z = STRICHE[b[0]], k = saat * 7 + i;
      var kinder = [s("path", { d: z[1] })].concat(b[1].map(function (a) { return s("path", { d: AKZENTE[a], transform: "translate(" + z[0] / 2 + " 0)" }); }));
      g.appendChild(s("g", { transform: "translate(" + x.toFixed(1) + " " + (krumm(k) * 0.55).toFixed(2) + ") rotate(" + (krumm(k + 31) * 2.6).toFixed(1) + " " + z[0] / 2 + " 7)" }, kinder));
      x += z[0] + 3.5 + krumm(k + 57) * 0.4;
    });
    return s("svg", { "class": "handschrift " + (klasse || ""), viewBox: "0 -6 " + (x - 1.4).toFixed(1) + " 24", preserveAspectRatio: "xMinYMid meet", "aria-hidden": "true" }, [g]);
  }

  // --------------------------------------------------------- Kabinentuer
  //
  // Das Gespann auf Klebeband an der Tuer der Schiedsrichterkabine. Am
  // Anfang jedes Streifens klebt die Rolle: rotes Band wie die Binde,
  // schwarz-weisses wie das Trikot - dieselben Zeichen wie sonst am Bild,
  // deshalb gilt auch die Legende darunter weiter.
  // o: { leute: [{ name, rolle (in Worten), zusatz, ziel, ich, zeichen,
  // schmuck }], kennung }
  var angeklebt = {};
  // Lange Namen auf zwei Zeilen: in einer waeren die Buchstaben auf einem
  // schmalen Handy noch 9 px hoch. Geteilt wird am Leerzeichen, das der
  // Mitte am naechsten liegt.
  function zweiZeilen(name) {
    if (name.length < 18) return [name];
    var best = -1;
    for (var i = name.indexOf(" "); i >= 0; i = name.indexOf(" ", i + 1)) if (best < 0 || Math.abs(i - name.length / 2) < Math.abs(best - name.length / 2)) best = i;
    return best < 0 ? [name] : [name.slice(0, best), name.slice(best + 1)];
  }
  function tuer(o) {
    var box = d("div", "tuer"), neu = !angeklebt[o.kennung] && !ruhig(); angeklebt[o.kennung] = 1;
    var schild = d("div", "tuer-schild", "Schiedsrichter"); schild.setAttribute("aria-hidden", "true"); box.appendChild(schild);
    var griff = s("svg", { "class": "tuer-griff", viewBox: "0 0 48 76", "aria-hidden": "true" }, [
      s("rect", { "class": "tg-blech", x: 25, y: 2, width: 20, height: 72, rx: 5 }),
      s("rect", { "class": "tg-druecker", x: 2, y: 18, width: 36, height: 10, rx: 5 }), s("circle", { "class": "tg-druecker", cx: 35, cy: 23, r: 8 }),
      s("path", { "class": "tg-loch", d: "M35 48a4 4 0 0 1 2 7.4V62h-4v-6.6a4 4 0 0 1 2-7.4z" })]);
    box.appendChild(griff);
    var feld = d("div", "tuer-feld"); box.appendChild(feld);
    o.leute.forEach(function (p, i) {
      var e = d(p.ziel ? "a" : "span", "klebeband" + (p.ich ? " ich" : "") + (neu ? " frisch" : "")), saat = i * 5 + p.name.length;
      if (p.ziel) e.href = p.ziel;
      e.setAttribute("aria-label", p.name + (p.rolle ? ", " + p.rolle : "") + (p.ich ? " (du)" : ""));
      e.style.setProperty("--dreh", (krumm(saat) * 1.5).toFixed(2) + "deg"); e.style.setProperty("--ein", Math.round((krumm(saat + 9) + 1) * 8) + "px");
      e.style.setProperty("--i", i);
      if (p.zeichen) e.appendChild(p.zeichen);
      var tuch = d("span", "klebeband-tuch"), wer = d("span", "klebeband-name");
      zweiZeilen(p.name + (p.zusatz ? " " + p.zusatz : "")).forEach(function (t, j) { wer.appendChild(schriftzug(t, "hs-stift", saat + j)); });
      tuch.appendChild(wer);
      if (p.schmuck) tuch.appendChild(p.schmuck);
      e.appendChild(tuch); feld.appendChild(e);
    });
    return box;
  }

  // --------------------------------------------------------- Strichliste
  //
  // Die Saison in Kreide: je Spiel ein Strich, der fuenfte quer.
  // Welche Monate dastehen: ab August bis zum laufenden. Was noch kommt,
  // steht auf keiner Strichliste. jetzt und vor sind Zwoelferlisten ab
  // Januar; ohne Vorsaison ist vor null.
  function strichMonate(jetzt, vor, monat) {
    if (!jetzt) return [];
    var folge = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5];
    if (jetzt[6] || (vor && vor[6])) folge.unshift(7);
    if (jetzt[5] || (vor && vor[5])) folge.push(6);
    var bis = folge.indexOf(monat); if (bis < 0) bis = folge.length - 1;
    folge.forEach(function (m, i) { if (jetzt[m - 1]) bis = Math.max(bis, i); });
    if (!folge.some(function (m) { return jetzt[m - 1]; })) return [];
    return folge.slice(0, bis + 1).map(function (m) { return { m: m, n: jetzt[m - 1] || 0, vor: vor ? vor[m - 1] || 0 : null }; });
  }
  var M_KURZ = ["JAN", "FEB", "MÄR", "APR", "MAI", "JUN", "JUL", "AUG", "SEP", "OKT", "NOV", "DEZ"];
  var M_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  function buendel(n, saat, ab) {
    var wege = [];
    for (var i = 0; i < Math.min(n, 4); i++) {
      var x = 4 + i * 6.4, k = saat + i * 3;
      wege.push("M" + (x + krumm(k)).toFixed(1) + " " + (3 + krumm(k + 1) * 1.6).toFixed(1) + "Q" + (x + krumm(k + 4) * 1.2).toFixed(1) + " 13 " + (x + krumm(k + 2)).toFixed(1) + " " + (23 + krumm(k + 5) * 1.6).toFixed(1));
    }
    if (n === 5) wege.push("M-.5 " + (18 + krumm(saat + 7)).toFixed(1) + "Q13 13 27 " + (6.5 + krumm(saat + 8)).toFixed(1));
    return s("svg", { "class": "kreide-buendel", viewBox: "-2 0 31 26", width: 31, height: 26 }, [s("g", { filter: "url(#kreide-korn)" },
      wege.map(function (w, i) { var p = s("path", { d: w, pathLength: 1 }); p.style.setProperty("--i", ab + i); return p; }))]);
  }
  function strichliste(o) {
    if (!o.zeilen.length) return null;
    var mitVor = o.zeilen[0].vor !== null, box = d("div", "schiefer" + (mitVor ? " mit-vor" : "")), flaeche = d("div", "schiefer-flaeche");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", "Spiele je Monat in der Saison " + o.saison + ": " + o.zeilen.map(function (z) {
      return M_LANG[z.m - 1] + " " + z.n + (mitVor ? " (Vorsaison " + z.vor + ")" : ""); }).join(", "));
    // Koernung der Kreide. userSpaceOnUse: ein senkrechter Strich ist null
    // breit, und ein Filter ueber eine leere Flaeche zeichnet gar nichts.
    box.appendChild(s("svg", { width: 0, height: 0, style: "position:absolute" }, [s("filter", { id: "kreide-korn", filterUnits: "userSpaceOnUse", x: -6, y: -8, width: 420, height: 44 }, [
      s("feTurbulence", { type: "fractalNoise", baseFrequency: 0.9, numOctaves: 2, result: "r" }),
      s("feDisplacementMap", { "in": "SourceGraphic", in2: "r", scale: 1.5, result: "k" }),
      s("feColorMatrix", { "in": "r", type: "matrix", values: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4.2 3", result: "korn" }),
      s("feComposite", { "in": "k", in2: "korn", operator: "in" })])]));
    function kreide(text, klasse, saat) { var e = schriftzug(text, "kr-" + klasse, saat), g = e.querySelector("g"); if (g) g.setAttribute("filter", "url(#kreide-korn)"); return e; }
    var kopf = d("div", "schiefer-zeile schiefer-kopf"); kopf.appendChild(kreide(o.saison, "titel", 3));
    if (mitVor) kopf.appendChild(kreide("Vorsaison", "blass", 5));
    flaeche.appendChild(kopf);
    o.zeilen.forEach(function (z, i) {
      var zeile = d("div", "schiefer-zeile" + (i === o.zeilen.length - 1 ? " zuletzt" : "")), st = d("span", "schiefer-striche");
      zeile.appendChild(kreide(M_KURZ[z.m - 1], "monat", z.m));
      for (var r = z.n, b = 0; r > 0; r -= 5, b++) st.appendChild(buendel(Math.min(5, r), z.m * 11 + b * 17, b * 5));
      zeile.appendChild(st); zeile.appendChild(kreide(String(z.n), "zahl", z.m + 2));
      if (mitVor) zeile.appendChild(kreide(String(z.vor), "zahl kr-blass", z.m + 5));
      flaeche.appendChild(zeile);
    });
    box.appendChild(flaeche);
    var leiste = d("div", "schiefer-leiste"); leiste.setAttribute("aria-hidden", "true"); leiste.appendChild(d("i")); leiste.appendChild(d("b")); box.appendChild(leiste);
    // Die Striche des laufenden Monats schreibt die Kreide, sobald die
    // Tafel im Bild ist - einmal
    if (!ruhig() && window.IntersectionObserver) {
      box.classList.add("wartet");
      var sieht = new IntersectionObserver(function (e) {
        if (!e.some(function (x) { return x.isIntersecting; })) return;
        sieht.disconnect(); box.classList.remove("wartet"); box.classList.add("schreibt");
      }, { threshold: 0.35 });
      sieht.observe(box);
    }
    return box;
  }

  // --------------------------------------------------------- Spielbogen
  //
  // Der Saison-Rueckblick als ausgefuellter Spielberichtsbogen. Gerechnet
  // wird aus derselben Liste wie das Archiv, und nur was gepfiffen ist. Was
  // noch ansteht, bekommt ein eigenes Feld: die Kachel der Statistik zaehlt
  // beides, und ohne das Feld passten die Zahlen nicht zusammen.
  function drittelVon(t) { var m = new Date(t).getMonth(); return m > 5 && m < 10 ? 0 : m > 9 || !m ? 1 : 2; }
  function haeufig(zaehler) {
    return Object.keys(zaehler).map(function (k) { return [k, zaehler[k]]; }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0], "de"); });
  }
  // o: { spiele (aus archivSpiele), saison "2026/27", slug, jetzt }
  function bogenDaten(o) {
    var ab = parseInt(o.saison, 10), davor = (ab - 1) + "/" + String(ab).slice(2), jetzt = o.jetzt;
    var ligen = {}, hallen = {}, rollen = {}, monate = {}, tage = {}, enden = {}, leute = {}, frueh = 0, spaet = 0;
    function mehr(z, k) { if (k) z[k] = (z[k] || 0) + 1; }
    var alle = o.spiele.filter(function (x) { return x.saison === o.saison; });
    var da = alle.filter(function (x) { return Date.parse(x.beginn) <= jetzt; }).sort(function (a, b) { return Date.parse(a.beginn) - Date.parse(b.beginn); });
    // Verglichen wird bis zum selben Tag der Vorsaison, sonst laege man bis
    // zum letzten Spieltag immer zurueck
    var vorher = o.spiele.filter(function (x) { return x.saison === davor; }), mitVor = vorher.length > 0;
    vorher = vorher.filter(function (x) { var t = new Date(x.beginn); t.setFullYear(t.getFullYear() + 1); return t.getTime() <= jetzt; });
    var drittel = [new Date(ab, 6, 1), new Date(ab, 10, 1), new Date(ab + 1, 1, 1)].map(function (start, i) {
      function zahl(l) { return start.getTime() > jetzt ? null : l.filter(function (x) { return drittelVon(x.beginn) === i; }).length; }
      return { n: zahl(da), vor: mitVor ? zahl(vorher) : null };
    });
    da.forEach(function (x) {
      var t = new Date(x.beginn), h = t.getHours(), tag = t.getDay();
      mehr(ligen, x.liga); mehr(hallen, x.halle); mehr(monate, t.getMonth()); mehr(tage, t.getFullYear() + "-" + t.getMonth() + "-" + t.getDate());
      // Ein Wochenende heisst nach seinem Samstag
      if (!tag || tag === 6) mehr(enden, new Date(t.getFullYear(), t.getMonth(), t.getDate() - (tag ? 0 : 1)).getTime());
      if (h < 9) frueh++;
      if (h >= 20) spaet++;
      (x.besetzung || []).forEach(function (b) {
        if (b.slug === o.slug) { mehr(rollen, b.rolle); return; }
        var k = b.slug || b.name; if (!k) return;
        var p = leute[k] = leute[k] || { name: b.name, n: 0, rollen: {} }; p.n++; mehr(p.rollen, b.rolle);
      });
    });
    hallen = haeufig(hallen);
    var strafen = [], doppelt = Object.keys(tage).filter(function (k) { return tage[k] > 1; }).length;
    function strafe(was, warum, n) { if (n) strafen.push({ was: was, warum: warum, n: n, min: 2 * n }); }
    strafe("Unsportliche Uhrzeit", "Anstoß vor 9 Uhr", frueh);
    strafe("Spielverzögerung", "Anstoß ab 20 Uhr", spaet);
    strafe("Zu viele Spiele auf dem Eis", "mehrere an einem Tag", doppelt);
    if (hallen.length && hallen[0][1] > 4) strafe("Halten", hallen[0][1] + "-mal in derselben Halle", 1);
    var vorfaelle = [], monat = haeufig(monate)[0], ende = haeufig(enden)[0];
    if (monat && monat[1] > 1) vorfaelle.push("Stärkster Monat: " + M_LANG[monat[0]] + ", " + monat[1] + " Spiele");
    if (ende && ende[1] > 2) {
      var sa = new Date(+ende[0]), so = new Date(sa.getFullYear(), sa.getMonth(), sa.getDate() + 1);
      vorfaelle.push("Vollstes Wochenende: " + (sa.getMonth() === so.getMonth() ? zwei(sa.getDate()) + "." : tagMonat(sa)) + "/" + tagMonat(so) + ", " + ende[1] + " Spiele");
    }
    return { saison: o.saison, n: da.length, kommt: alle.length - da.length, laeuft: alle.length > da.length || jetzt < new Date(ab + 1, 4, 1).getTime(),
      erstes: da.length ? da[0].beginn : null, letztes: da.length ? da[da.length - 1].beginn : null,
      drittel: drittel, mitVor: mitVor, vor: mitVor ? vorher.length : null, rollen: rollen, ligen: haeufig(ligen), hallen: hallen,
      leute: Object.keys(leute).map(function (k) { var p = leute[k]; return { name: p.name, n: p.n, rolle: (haeufig(p.rollen)[0] || [""])[0] }; })
        .sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, "de"); }),
      strafen: strafen, minuten: strafen.reduce(function (a, x) { return a + x.min; }, 0), vorfaelle: vorfaelle };
  }
  // Mit Kugelschreiber ausgefuellt. Die Zeichnung kann niemand vorlesen,
  // deshalb steht der Text noch einmal unsichtbar daneben.
  function hand(text, klasse) {
    text = String(text);
    var e = d("span", "bogen-hand" + (klasse ? " " + klasse : "")), z = schriftzug(text, "", text.length * 3 + text.charCodeAt(0)); e.appendChild(z);
    if (z.namespaceURI === NS) e.appendChild(d("span", "nur-vorlesen", text));
    return e;
  }
  // zeilen: je Zeile eine Liste aus Text (wird geschrieben) oder Element.
  // Ab der zweiten Spalte sind es Zahlen.
  function bogenTafel(titel, klasse, koepfe, zeilen) {
    var teil = d("section", "bogen-teil " + klasse), t = d("table"), kopf = d("tr");
    teil.appendChild(d("h3", "bogen-titel", titel));
    koepfe.forEach(function (k) { var th = d("th", "", k); th.scope = "col"; kopf.appendChild(th); }); t.appendChild(kopf);
    zeilen.forEach(function (z) {
      var tr = d("tr");
      z.forEach(function (w) { var td = d("td"); td.appendChild(w && w.nodeType ? w : hand(w)); tr.appendChild(td); });
      t.appendChild(tr);
    });
    teil.appendChild(t); return teil;
  }
  function bogenListe(titel, klasse, kopf, liste, grenze) {
    var rest = liste.length > grenze + 1 ? liste.slice(grenze) : [];
    var zeilen = (rest.length ? liste.slice(0, grenze) : liste).map(function (x) { return [x[0], x[1]]; });
    if (rest.length) zeilen.push(["und " + rest.length + " weitere", rest.reduce(function (a, x) { return a + x[1]; }, 0)]);
    return bogenTafel(titel, klasse, [kopf, "Spiele"], zeilen);
  }
  function datumLang(t) { var x = new Date(t); return tagMonat(t) + x.getFullYear(); }
  // b: aus bogenDaten(), dazu name ("Vorname Nachname") und jetzt
  function spielbogen(b) {
    var box = d("article", "bogen"), kopf = d("div", "bogen-kopf"), links = d("div");
    links.appendChild(d("h2", "", "Spielbericht")); links.appendChild(d("p", "", "Saison " + b.saison)); kopf.appendChild(links);
    var nr = d("div", "bogen-nr"); nr.appendChild(d("b", "", String(b.n))); nr.appendChild(d("small", "", b.n === 1 ? "Spiel gepfiffen" : "Spiele gepfiffen")); kopf.appendChild(nr);
    box.appendChild(kopf);

    var felder = d("div", "bogen-felder");
    function feld(name, wert, klasse) { var f = d("div", "bogen-feld" + (klasse ? " " + klasse : "")); f.appendChild(d("small", "", name)); f.appendChild(hand(wert)); felder.appendChild(f); }
    feld("Schiedsrichter", b.name, "breit");
    feld("Beginn", datumLang(b.erstes)); feld("Ende", b.laeuft ? "läuft noch" : datumLang(b.letztes));
    ["HSR", "LSR", "SR"].forEach(function (r) { feld("als " + r, b.rollen[r] || 0, "drittel"); });
    if (b.kommt) feld("Noch angesetzt", b.kommt + (b.kommt === 1 ? " Spiel" : " Spiele"), "ganz");
    box.appendChild(felder);

    function zahl(n) { return n === null ? "-" : n; }
    var ergebnis = [["Spiele"].concat(b.drittel.map(function (x) { return zahl(x.n); }), [hand(b.n, "dick")])];
    if (b.mitVor) ergebnis.push(["Vorsaison"].concat(b.drittel.map(function (x) { return zahl(x.vor); }), [b.vor]));
    ergebnis.forEach(function (z) { z[0] = d("span", "", z[0]); });
    var erg = bogenTafel("Ergebnis", "ergebnis", ["", "1. Drittel", "2. Drittel", "3. Drittel", "Gesamt"], ergebnis);
    ["bis Okt", "Nov–Jan", "ab Feb"].forEach(function (t, i) { erg.querySelectorAll("th")[i + 1].appendChild(d("small", "", t)); });
    if (b.mitVor && b.laeuft) erg.appendChild(d("p", "bogen-fuss", "Vorsaison bis zum selben Tag"));
    box.appendChild(erg);

    if (b.leute.length) {
      var rest = b.leute.length > 7 ? b.leute.length - 6 : 0;
      var leute = (rest ? b.leute.slice(0, 6) : b.leute).map(function (p) {
        var name = String(p.name).split(",").reverse().join(" ").trim(), wer = d("span");
        // In der schmalen Spalte waere ein langer Name sonst winzig
        (name.length > 20 ? zweiZeilen(name) : [name]).forEach(function (t) { wer.appendChild(hand(t)); });
        return [wer, p.rolle || "-", p.n];
      });
      if (rest) leute.push(["und " + rest + " weitere", d("span"), d("span")]);
      box.appendChild(bogenTafel("Aufstellung", "leute", ["Im Gespann mit", "meist", "Spiele"], leute));
    }
    var strafen = b.strafen.map(function (x) {
      var was = d("span"); was.appendChild(hand(x.was)); was.appendChild(d("small", "", x.warum)); return [was, x.n, x.min];
    });
    strafen.push(strafen.length ? [d("b", "", "Strafminuten"), d("span"), hand(b.minuten, "dick")] : [hand("keine, faires Spiel"), d("span"), 0]);
    box.appendChild(bogenTafel("Strafen gegen den Schiedsrichter", "strafen", ["Vergehen", "Zahl", "Min."], strafen));
    if (b.hallen.length) box.appendChild(bogenListe("Spielorte", "orte", "Halle", b.hallen, 5));
    if (b.ligen.length) box.appendChild(bogenListe("Spielklassen", "klassen", "Liga", b.ligen, 5));

    var vor = d("section", "bogen-teil bogen-vorfaelle"); vor.appendChild(d("h3", "bogen-titel", "Besondere Vorkommnisse"));
    (b.vorfaelle.length ? b.vorfaelle : ["keine"]).forEach(function (t) { var p = d("p"); p.appendChild(hand(t)); vor.appendChild(p); });
    box.appendChild(vor);
    var unter = d("div", "bogen-unter"), wer = d("div"), wann = d("div");
    wer.appendChild(hand(b.name, "unterschrift")); wer.appendChild(d("small", "", "Unterschrift Schiedsrichter"));
    wann.appendChild(hand(datumLang(b.jetzt))); wann.appendChild(d("small", "", "Stand"));
    unter.appendChild(wer); unter.appendChild(wann); box.appendChild(unter);
    return box;
  }

  // -------------------------------------------------------- Sammelkarte
  //
  // Das eigene Profil als Eishockeykarte. Beide Seiten sind Leinwaende:
  // dieselbe Zeichnung steht auf der Seite und geht beim Teilen hinaus. Der
  // Rand waechst mit den Spielen - Nachgetragenes zaehlt mit.
  var SK_B = 750, SK_H = 1050;
  var SK_STUFEN = [
    [500, "Gold", ["#8a6414", "#f6da78", "#b98a22", "#fff1b8", "#94701c"]],
    [250, "Silber", ["#6f7a86", "#eef2f6", "#9aa5b1", "#ffffff", "#77828e"]],
    [100, "Bronze", ["#6d3f1f", "#e0a473", "#9a5d33", "#f3c8a2", "#74451f"]],
    [0, "Eis", ["#6f9fbd", "#e6f5ff", "#9cc6de", "#ffffff", "#7aaac7"]]];
  // o: { name, s (Statistik der App), saison, abzeichen }
  function kartenDaten(o) {
    var s = o.s || {}, teile = String(o.name || "").split(","), r = s.rollen || {}, je = s.saisons || {};
    var haupt = ["HSR", "LSR", "SR"].reduce(function (a, b) { return (r[b] || 0) > (r[a] || 0) ? b : a; }, "HSR");
    // Eine Zeile je Saison, neueste oben: [Saison, Spiele, HSR, LSR, SR].
    // Zu Nachgetragenem gibt es nur die Zahl, null steht als Strich da.
    var zeilen = (s.je_saison || []).filter(function (z) { return z[1]; }).map(function (z) {
      var d = je[z[0]] && je[z[0]].rollen;
      return [z[0], z[1]].concat(["HSR", "LSR", "SR"].map(function (k) { return d ? d[k] || 0 : null; }));
    });
    if (s.frueher) s.frueher.liste.forEach(function (z) { zeilen.push([z[0], z[1], null, null, null]); });
    zeilen.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
    var saisons = zeilen.length + (s.frueher && s.frueher.davor ? s.frueher.davor[1] : 0);
    var davor = s.frueher && s.frueher.davor ? s.frueher.davor[0] : 0, platz = davor ? 5 : 6;
    if (zeilen.length > platz) davor += zeilen.splice(5).reduce(function (n, z) { return n + z[1]; }, 0);
    if (davor) zeilen.push(["davor", davor, null, null, null]);
    var a = s.anzahl || {}, hallen = s.hallen_alle || s.hallen || [], ligen = s.ligen_alle || s.ligen || [], fakten = [];
    if (hallen[0]) fakten.push(["Stammhalle", hallen[0][0]]);
    if (ligen[0]) fakten.push(["Meiste Liga", ligen[0][0]]);
    if (a.hallen) fakten.push(["Hallen", String(a.hallen)]);
    if (a.partner) fakten.push(["Kollegen im Gespann", String(a.partner)]);
    if (o.abzeichen) fakten.push(["Abzeichen", String(o.abzeichen)]);
    var gesamt = s.gesamt || 0, i = SK_STUFEN.findIndex(function (x) { return gesamt >= x[0]; }), st = SK_STUFEN[i], hoeher = SK_STUFEN[i - 1];
    return { nachname: teile[0].trim(), vorname: (teile[1] || "").trim(), rolle: r[haupt] ? haupt : "SR", gesamt: gesamt, saison: o.saison || "",
             saisons: saisons, zeilen: zeilen, summe: ["Gesamt", gesamt, r.HSR || 0, r.LSR || 0, r.SR || 0], fakten: fakten, stufe: st,
             stufeText: (st[0] ? st[1] + "rand ab " + st[0] + " Spielen" : "Noch ein Rand aus Eis") + (hoeher ? ", " + hoeher[1] + " ab " + hoeher[0] + "." : ".") };
  }
  function skRund(x, l, o, b, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(l, o, b, h, r); else x.rect(l, o, b, h); }
  // Schreibt und macht die Schrift kleiner, bis der Text passt
  function skText(x, text, l, u, groesse, gewicht, farbe, breite, seite) {
    var g = groesse; text = String(text);
    do { x.font = gewicht + " " + g + "px Manrope, -apple-system, 'Segoe UI', Roboto, sans-serif"; } while (breite && x.measureText(text).width > breite && (g -= 2) > 18);
    x.fillStyle = farbe; x.textAlign = seite || "left"; x.fillText(text, l, u); x.textAlign = "left";
  }
  function skRand(x, farben) {
    var g = x.createLinearGradient(0, 0, SK_B, SK_H);
    farben.forEach(function (f, i) { g.addColorStop(i / (farben.length - 1), f); });
    x.clearRect(0, 0, SK_B, SK_H); x.fillStyle = g; skRund(x, 0, 0, SK_B, SK_H, 46); x.fill();
    x.save(); skRund(x, 28, 28, SK_B - 56, SK_H - 56, 26); x.clip();
  }
  function skLogo(x, logo, l, o, g) {
    if (!logo || !logo.complete || !logo.naturalWidth) return;
    x.save(); skRund(x, l, o, g, g, g * .22); x.clip(); x.drawImage(logo, l, o, g, g); x.restore();
  }
  function skVorn(x, o, bild, logo) {
    skRand(x, o.stufe[2]);
    // Das gestreifte Trikot, zu den Raendern dunkler wie auf einem Koerper
    x.fillStyle = "#f5f6f8"; x.fillRect(28, 28, 694, 994); x.fillStyle = "#14161b";
    for (var i = 0; i < 15; i += 2) x.fillRect(28 + i * 694 / 15, 28, 694 / 15, 994);
    var g = x.createLinearGradient(28, 0, 722, 0);
    g.addColorStop(0, "rgba(10,12,18,.55)"); g.addColorStop(.3, "rgba(10,12,18,0)"); g.addColorStop(.7, "rgba(10,12,18,0)"); g.addColorStop(1, "rgba(10,12,18,.55)");
    x.fillStyle = g; x.fillRect(28, 28, 694, 994);
    // Kragen
    x.beginPath(); x.moveTo(228, 28); x.lineTo(375, 176); x.lineTo(522, 28); x.closePath(); x.fillStyle = "#14161b"; x.fill();
    x.strokeStyle = "#f5f6f8"; x.lineWidth = 9; x.beginPath(); x.moveTo(228, 28); x.lineTo(375, 176); x.lineTo(522, 28); x.stroke();

    var mx = 375, my = 424, r = 214;
    x.save(); x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 40; x.shadowOffsetY = 14; x.fillStyle = "#fff"; x.beginPath(); x.arc(mx, my, r + 20, 0, 7); x.fill(); x.restore();
    x.fillStyle = "#e30613"; x.beginPath(); x.arc(mx, my, r + 10, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(mx, my, r, 0, 7); x.clip();
    x.fillStyle = o.farbe || "#3a4254"; x.fillRect(mx - r, my - r, 2 * r, 2 * r);
    if (bild) { x.imageSmoothingQuality = "high"; x.drawImage(bild, mx - r, my - r, 2 * r, 2 * r); }
    else { x.textBaseline = "middle"; skText(x, (o.vorname.charAt(0) + o.nachname.charAt(0)).toUpperCase(), mx, my + 10, 190, 800, "#fff", 360, "center"); x.textBaseline = "alphabetic"; }
    x.restore();

    skLogo(x, logo, 54, 54, 104);
    if (o.saison) { x.fillStyle = "#14161b"; skRund(x, 540, 62, 158, 56, 28); x.fill(); skText(x, o.saison, 619, 101, 32, 800, "#fff", 130, "center"); }

    // Namensband, leicht schraeg wie eine Binde
    x.fillStyle = "#e30613"; x.beginPath(); x.moveTo(28, 716); x.lineTo(722, 676); x.lineTo(722, 850); x.lineTo(28, 850); x.closePath(); x.fill();
    skText(x, o.vorname, 62, 762, 38, 700, "rgba(255,255,255,.92)", 620);
    skText(x, o.nachname.toUpperCase(), 62, 830, 70, 800, "#fff", 626);
    x.fillStyle = "#14161b"; x.fillRect(28, 850, 694, 172);
    [["Position", o.rolle], [o.gesamt === 1 ? "Spiel" : "Spiele", o.gesamt], [o.saisons === 1 ? "Saison" : "Saisons", o.saisons]].forEach(function (f, i) {
      var l = 28 + 694 / 6 * (2 * i + 1);
      skText(x, f[1], l, 934, 62, 800, "#fff", 200, "center"); skText(x, f[0], l, 980, 29, 600, "rgba(255,255,255,.78)", 200, "center");
      if (i) { x.fillStyle = "rgba(255,255,255,.18)"; x.fillRect(28 + 694 / 3 * i, 882, 2, 104); }
    });
    x.restore();
  }
  function skHinten(x, o, logo) {
    var spalten = [396, 492, 588, 686];
    skRand(x, o.stufe[2]);
    x.fillStyle = "#f4f0e6"; x.fillRect(28, 28, 694, 994);
    x.fillStyle = "#14161b"; x.fillRect(28, 28, 694, 124); x.fillStyle = "#e30613"; x.fillRect(28, 152, 694, 10);
    skText(x, (o.vorname + " " + o.nachname).trim(), 62, 106, 46, 800, "#fff", 500); skLogo(x, logo, 604, 46, 88);
    skText(x, "Saison", 62, 214, 29, 700, "#6b6557");
    ["Spiele", "HSR", "LSR", "SR"].forEach(function (t, i) { skText(x, t, spalten[i], 214, 29, 700, "#6b6557", 0, "right"); });
    var u = 262;
    function strich(y, farbe, h) { x.fillStyle = farbe; x.fillRect(62, y, 626, h); }
    o.zeilen.concat([o.summe]).forEach(function (z, i) {
      var letzte = i === o.zeilen.length, f = letzte ? "#c00510" : "#1d1b16";
      strich(u - 36, letzte ? "#1d1b16" : "#d9d2c0", letzte ? 3 : 2);
      skText(x, z[0], 62, u, 33, letzte ? 800 : 700, f);
      z.slice(1).forEach(function (n, k) { skText(x, n === null ? "–" : n, spalten[k], u, 33, letzte || !k ? 800 : 600, n === null ? "#9c947f" : f, 0, "right"); });
      u += 48;
    });
    u = 1022 - 70 - o.fakten.length * 58;
    o.fakten.forEach(function (f) {
      skText(x, f[0], 62, u, 29, 600, "#6b6557"); var b = x.measureText(f[0]).width;
      skText(x, f[1], 688, u, 33, 800, "#1d1b16", 600 - b, "right"); strich(u + 17, "#d9d2c0", 2); u += 58;
    });
    skText(x, o.stufe[1] + (o.stufe[0] ? " · ab " + o.stufe[0] + " Spielen" : ""), 62, 996, 27, 700, "#6b6557"); skText(x, o.adresse || "", 688, 996, 27, 600, "#6b6557", 300, "right");
    x.restore();
  }
  // Zurueck kommt { element, beide() }: die Karte zum Umdrehen und beide
  // Seiten nebeneinander als eine Leinwand zum Teilen
  function sammelkarte(o, bild, logo) {
    var k = d("button", "sk-karte"), innen = d("span", "sk-innen"), vorn = d("canvas", "sk-vorn"), hinten = d("canvas", "sk-hinten"), foto = null, wer = (o.vorname + " " + o.nachname).trim();
    k.type = "button"; [vorn, hinten].forEach(function (c) { c.width = SK_B; c.height = SK_H; innen.appendChild(c); }); k.appendChild(innen);
    function zeichnen() { skVorn(vorn.getContext("2d"), o, foto, logo); skHinten(hinten.getContext("2d"), o, logo); }
    function sagen() {
      k.setAttribute("aria-label", "Sammelkarte von " + wer + ", " + (k.classList.contains("gedreht")
        ? "Rückseite: " + o.zeilen.concat([o.summe]).map(function (z) { return z[0] + " " + z[1] + (z[1] === 1 ? " Spiel" : " Spiele"); }).concat(o.fakten.map(function (f) { return f[0] + " " + f[1]; })).join(", ")
        : "Vorderseite: " + o.rolle + ", " + o.gesamt + (o.gesamt === 1 ? " Spiel" : " Spiele")) + ". Umdrehen");
    }
    k.bildSetzen = function (url) {
      // Nur das eigene, eingebettete Bild: ein fremdes wuerde die Leinwand
      // sperren, und Teilen ginge nicht mehr
      if (k._bild === url) return;
      k._bild = url;
      if (!/^data:image\//.test(url || "")) { foto = null; zeichnen(); return; }
      var i = new Image(); i.onload = function () { if (k._bild === url) { foto = i; zeichnen(); } }; i.src = url;
    };
    k.addEventListener("click", function () { k.classList.toggle("gedreht"); sagen(); });
    zeichnen(); sagen(); k.bildSetzen(bild || null);
    // Vor dem Laden der Schrift gezeichnet, staende die Ersatzschrift fest da
    if (document.fonts && document.fonts.load) Promise.all([600, 700, 800].map(function (g) { return document.fonts.load(g + " 40px Manrope"); })).then(zeichnen).catch(function () {});
    return { element: k, beide: function () {
      var c = d("canvas"), x; c.width = 2 * SK_B + 180; c.height = SK_H + 120; x = c.getContext("2d");
      var g = x.createLinearGradient(0, 0, c.width, c.height); g.addColorStop(0, "#0c0d10"); g.addColorStop(1, "#33353d"); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(vorn, 60, 60); x.drawImage(hinten, SK_B + 120, 60); return c;
    } };
  }

  // ------------------------------------------------------- Kufenspuren
  //
  // Je Spiel der Saison eine Spur ueber die grosse Karte auf Start. Die
  // Lage haengt nur an der Nummer des Spiels: die Spuren von gestern liegen
  // morgen wieder dort, und mit jedem Spiel kommt eine dazu. Ab 80 wird es
  // nicht dichter, sonst waere die Karte im Maerz nur noch weiss.
  function kufen(n) {
    n = Math.min(Math.max(0, Math.floor(n || 0)), 80);
    if (!n) return null;
    function z(x) { return Math.round(x * 10) / 10; }
    var svg = s("svg", { "class": "kufen", "aria-hidden": "true", viewBox: "0 0 400 240", preserveAspectRatio: "none", focusable: "false" });
    for (var i = 1; i <= n; i++) {
      var links = krumm(i + 0.5) > 0, x0 = links ? -10 : 410, x1 = links ? 410 : -10, dx = x1 - x0;
      var y0 = 120 + krumm(i) * 135, y1 = 120 + krumm(i + 0.37) * 135;
      var c1 = 120 + krumm(i + 0.71) * 210, c2 = 120 + krumm(i + 0.13) * 210;
      svg.appendChild(s("path", { "class": "kufe", "vector-effect": "non-scaling-stroke",
        d: "M" + x0 + " " + z(y0) + " C" + z(x0 + dx * 0.33) + " " + z(c1) + " " + z(x0 + dx * 0.66) + " " + z(c2) + " " + x1 + " " + z(y1),
        "stroke-opacity": (0.07 + (krumm(i + 0.9) + 1) * 0.035).toFixed(3),
        "stroke-width": (0.9 + (krumm(i + 0.21) + 1) * 0.35).toFixed(2) }));
    }
    return svg;
  }

  window.Extras = { tafel: tafel, kufen: kufen, eis: eis, zeichenBild: zeichenBild, zeichenFuer: zeichenFuer, lampe: lampe,
                    stempelListe: stempelListe, stempelheft: stempelheft, tuer: tuer, strichMonate: strichMonate, strichliste: strichliste,
                    bogenDaten: bogenDaten, spielbogen: spielbogen, kartenDaten: kartenDaten, sammelkarte: sammelkarte,
                    pruefstand: { tafelStand: tafelStand, zeichenFuer: zeichenFuer, stempelListe: stempelListe, stempelOrt: stempelOrt,
                                  buchstaben: buchstaben, zweiZeilen: zweiZeilen, strichMonate: strichMonate, bogenDaten: bogenDaten, kartenDaten: kartenDaten } };
})();
