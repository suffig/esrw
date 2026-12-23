/* Tippt auf jeder Seite jeden Knopf einmal an (Fassung 358).
 *
 * klicktest.mjs gibt diese Datei einer leeren Seite derselben Adresse
 * (der Anleitung); die App laeuft darin in einem Rahmen. So ueberlebt das
 * Protokoll jedes Neuladen und jeden Seitenwechsel der App.
 *
 * Warum: der Knopf "Hinweis zur Abrechnung nachlesen" warf einen Fehler,
 * wenn man die App direkt in den Einstellungen oeffnete. Die Seite selbst
 * war in Ordnung, und der Klicktest oeffnete nur Seiten. Gefunden hat es
 * ein Mitglied.
 */
(function () {
  "use strict";
  var BREIT = 375, HOCH = 812;
  // Was den Test selbst beendet: abmelden, Konto loeschen, neu laden
  var NICHT = /Abmelden|Konto löschen|App neu laden|Cache/i;
  var KNOEPFE = "button, summary, [role=button], input[type=checkbox], input[type=radio], select, a[href^='#']";
  var D = window.DURCHTIPPEN = { funde: [], layout: [], seiten: [], stand: "", klicks: 0, fertig: false };
  var rahmen = null, geladen = 0, schon = {}, gemessen = {};

  function warte(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function fund(was) {
    // Derselbe Fehler auf derselben Seite zaehlt einmal, egal an wie
    // vielen Knoepfen er auftaucht
    var k = D.stand.split(" → ")[0] + "|" + was; if (schon[k]) return;
    schon[k] = 1; D.funde.push(D.stand + ": " + was);
  }

  async function lade(hash) {
    if (rahmen) rahmen.remove();
    rahmen = document.createElement("iframe");
    rahmen.style.cssText = "position:fixed;top:0;left:0;z-index:9999;border:0;background:#fff;width:" + BREIT + "px;height:" + HOCH + "px";
    rahmen.src = "/?tipp=" + (++geladen) + hash;
    document.body.appendChild(rahmen);
    await new Promise(function (r) { rahmen.onload = r; setTimeout(r, 10000); });
    haken(); await warte(1800); ansehen();
  }

  // Einmal je geladener App: Fehler mitlesen und alles stilllegen, was aus
  // dem Rahmen hinausfuehrt (Datei laden, Kamera, fremde Server)
  function haken() {
    var w = rahmen.contentWindow; if (!w || w.__durchtippen) return; w.__durchtippen = 1;
    w.document.startViewTransition = undefined;
    w.addEventListener("error", function (e) { if (e.message) fund("Fehler: " + e.message + " (" + String(e.filename || "").split("/").pop().split("?")[0] + ":" + e.lineno + ")"); });
    w.addEventListener("unhandledrejection", function (e) { fund("Fehler: " + ((e.reason && (e.reason.message || e.reason)) || "Promise ohne Grund")); });
    w.open = function () { return null; }; w.print = function () {};
    w.HTMLAnchorElement.prototype.click = function () {};
    var klick = w.HTMLInputElement.prototype.click;
    w.HTMLInputElement.prototype.click = function () { if (this.type !== "file") klick.call(this); };
    try { Object.defineProperty(w.navigator, "clipboard", { value: { writeText: function () { return Promise.resolve(); } } }); } catch (e) {}
    try { w.navigator.mediaDevices.getUserMedia = function () { return Promise.reject(new Error("keine Kamera")); }; } catch (e) {}
    var holen = w.fetch;
    w.fetch = function (u) {
      var t = String((u && u.url) || u);
      return /^https?:/.test(t) && t.indexOf(location.origin) !== 0 ? Promise.reject(new TypeError("Failed to fetch")) : holen.apply(w, arguments);
    };
  }

  // offsetParent allein reicht nicht: ein zugeklapptes Blatt steht unter
  // dem Bildrand, ein zugeklapptes <details> hat noch Masse
  function sichtbar(e) {
    if (e.checkVisibility && !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    var r = e.getBoundingClientRect(); if (!r.width || !r.height) return false;
    var blatt = e.closest("[class*=blatt]");
    return !(blatt && r.top >= HOCH && e.ownerDocument.defaultView.getComputedStyle(blatt).position === "fixed");
  }
  // Zwoelf gleiche Karten haben zwoelf gleiche Knoepfe; einer genuegt.
  // Zahlen zaehlen deshalb nicht zum Namen.
  function name(e) {
    var t = (e.getAttribute("aria-label") || e.textContent || e.name || e.id || "").trim().replace(/\s+/g, " ").replace(/\d+/g, "#").slice(0, 50);
    var ziel = e.tagName === "A" ? " " + e.getAttribute("href").split("/")[0] : "";
    return e.tagName.toLowerCase() + ziel + "." + String(e.getAttribute("class") || "") + " „" + t + "“";
  }

  // Was man sieht, ohne zu tippen: Text aus kaputten Werten, Ueberlauf,
  // Knoepfe ausserhalb des Bildes
  function ansehen() {
    var doc = rahmen.contentDocument, w = rahmen.contentWindow;
    // Die Spielseite gleitet herein. Mitten darin gemessen, steht alles ein
    // paar Pixel zu weit rechts (Fassung 360: "Zurueck endet bei 383 px").
    doc.getAnimations().forEach(function (x) { try { x.finish(); } catch (e) { /* laeuft endlos */ } });
    var toast = doc.getElementById("toast");
    if (toast && /^Fehler/.test(toast.textContent)) { fund("Meldung: " + toast.textContent); toast.textContent = ""; }
    var mist = (doc.body.innerText || "").match(/.{0,40}(\bundefined\b|\bNaN\b|\[object |Invalid Date).{0,40}/);
    if (mist) fund("Text: " + mist[0]);
    if (doc.documentElement.scrollWidth > BREIT + 1) fund("waagerechter Überlauf (" + doc.documentElement.scrollWidth + " > " + BREIT + " px)");
    [].forEach.call(doc.querySelectorAll("button, input, select, textarea, a[href], summary, label"), function (e) {
      var r = e.getBoundingClientRect(); if (!e.offsetParent || r.width < 2 || r.height < 2 || r.right <= BREIT + 3) return;
      for (var p = e.parentElement; p && p !== doc.body; p = p.parentElement) {
        var c = w.getComputedStyle(p);
        if (c.position === "fixed" || (/(auto|scroll)/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1)) return;
      }
      fund("abgeschnitten: " + name(e) + " endet bei " + Math.round(r.right) + " px");
    });
    // Der Knopf passt, seine Beschriftung nicht: "Abmelden" stand bis
    // Fassung 364 zu viert in einer Reihe und war abgeschnitten
    [].forEach.call(doc.querySelectorAll("button, a.knopf, a.mg-neben, a.mg-haupt"), function (e) {
      if (!e.offsetParent || !e.textContent.trim() || e.clientWidth < 2) return;
      // Der Ladeschimmer zaehlt als Breite, siehe layout.js
      if (!e.classList.contains("datei-laedt") && w.getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 2)
        fund("Beschriftung abgeschnitten: " + name(e) + " braucht " + e.scrollWidth + " von " + e.clientWidth + " px");
    });
    // Der Layout-Waechter (layout.js) sieht jeden Zustand einmal an: die
    // aufgeklappten Bereiche, Blaetter und Formulare kennt sonst niemand.
    // "Teilen" unter "Zeitraum, Sortierung, Suche" stand ungestaltet da.
    if (!w.LAYOUT) return;
    var marke = doc.querySelectorAll("*").length + "/" + (doc.body.innerText || "").length;
    if (gemessen[marke]) return; gemessen[marke] = 1;
    w.LAYOUT().forEach(function (f) {
      var k = D.stand.split(" → ")[0] + f.replace(/-?\d+([.,]\d+)?/g, "#"); if (schon[k]) return;
      schon[k] = 1; D.layout.push(D.stand + ": " + f);
    });
  }

  async function nachfrage() {
    var doc = rahmen.contentDocument, k = doc.querySelector(".frage-blatt.offen .frage-ja:not(:disabled)") || doc.querySelector(".frage-blatt.offen .frage-nein");
    if (k) { k.click(); await warte(450); }
  }

  D.lauf = async function (seiten, hoechstens) {
    var sicherung = JSON.stringify(localStorage);
    for (var s = 0; s < seiten.length; s++) {
      var seite = seiten[s], fertig = {}, n = 0, leer = 0;
      D.stand = (seite || "#start") + " → laden"; await lade(seite);
      var daheim = rahmen.contentWindow.location.hash;
      while (n < hoechstens) {
        var doc = rahmen.contentDocument, w = rahmen.contentWindow, el = null;
        [].some.call(doc.querySelectorAll(KNOEPFE), function (e) {
          // Kopf und Leiste stehen auf jeder Seite, dort reicht der Start
          if (seite && e.closest(".leiste, .kopf, .mini-kopf")) return false;
          if (e.disabled || NICHT.test(e.textContent || "") || fertig[name(e)] || !sichtbar(e)) return false;
          el = e; return true;
        });
        // Sackgasse: ein Unterbereich ohne neuen Knopf. Erst wenn auch die
        // frisch geladene Seite nichts Neues hat, ist sie durch.
        if (!el) { if (++leer > 1) break; await lade(seite); continue; }
        leer = 0; fertig[name(el)] = 1; n++; D.klicks++;
        D.stand = (seite || "#start") + " → " + name(el);
        try {
          if (el.tagName === "SELECT") {
            if (el.options.length > 1) { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new w.Event("change", { bubbles: true })); }
          } else if (el.tagName === "A") el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true, view: w }));
          else el.click();
        } catch (x) { fund("Fehler beim Tippen: " + x.message); }
        await warte(350);
        if (!rahmen.contentWindow.__durchtippen) { haken(); await warte(1500); }
        ansehen(); await nachfrage();
        if (rahmen.contentWindow.location.hash !== daheim) {
          await warte(350); ansehen();
          // Der Mitgliederbereich baut sich langsam auf, dort reicht zurueck
          if (seite.indexOf("#mitglieder") === 0) { rahmen.contentWindow.location.hash = daheim; await warte(800); } else await lade(seite);
        }
      }
      D.seiten.push((seite || "#start") + " " + n + (n >= hoechstens ? "+" : ""));
      localStorage.clear(); var alt = JSON.parse(sicherung);
      Object.keys(alt).forEach(function (k) { localStorage.setItem(k, alt[k]); });
    }
    D.stand = "fertig"; D.fertig = true;
  };
})();
