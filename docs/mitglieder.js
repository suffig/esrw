/* Mitgliederbereich: Konto, Abrechnung, Tauschboerse, Verfuegbarkeit, Push.
 *
 * Spricht direkt aus dem Browser mit Supabase (Datenbank + Login + Storage).
 * Was ein Nutzer sehen und aendern darf, erzwingt die Datenbank ueber Row
 * Level Security - siehe supabase/schema.sql. Der "anon"-Schluessel im
 * Quelltext ist dafuer vorgesehen und oeffnet nichts, was die Regeln nicht
 * erlauben.
 *
 * Wird von index.html erst geladen, wenn der Reiter "Mitglieder" geoeffnet
 * wird oder eine Funktion hinter dem Login gebraucht wird (Tauschoptionen,
 * Hinweis auf fehlende Abrechnungen).
 *
 * Mit "mock": true in supabase.json laeuft eine Attrappe im Browser, um die
 * Oberflaeche ohne Supabase auszuprobieren. Sie speichert in localStorage.
 */

window.Mitglieder = (function () {
  "use strict";

  var wurzel = null, inhalt = null, ctx = null, cfg = null, sb = null, gebuehren = null, pushCfg = null;
  var session = null, profil = null, einsaetze = {}, archivDaten = null;
  var speicherTimer = {}, bereitVersprechen = null, profilVersprechen = null;
  var reiter = "abrechnung", gewaehlteSaison = null, nurOffene = false, verfuegbareReiter = [], kontoZiel = null;
  var angezeigt = null;          // "anmeldung" | "bereich" | "passwort"
  var passwortNeu = false;       // kam ueber den Link aus "Passwort vergessen"
  var ankunft = ankunftLesen();  // was der Mail-Link in der Adresse mitbrachte

  // Rueckkehradresse fuer Mail-Links: ohne Suchteil und ohne Raute, sonst
  // passt sie nicht auf die Freigabeliste in Supabase.
  function rueckkehr() { return location.origin + location.pathname; }

  function ankunftLesen() {
    var werte = {};
    [location.hash.replace(/^#/, ""), location.search.replace(/^\?/, "")].forEach(function (teil) {
      teil.split("&").forEach(function (paar) {
        var i = paar.indexOf("=");
        if (i > 0) try { werte[decodeURIComponent(paar.slice(0, i))] = decodeURIComponent(paar.slice(i + 1).replace(/\+/g, " ")); } catch (e) {}
      });
    });
    if (!werte.access_token && !werte.code && !werte.error && !werte.error_description && !werte.type) return null;
    return werte;
  }
  function ankunftText(a) {
    var m = (a.error_description || a.error || "").toLowerCase();
    if (/expired|invalid/.test(m)) return "Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt. Melde dich einfach an. Falls das nicht geht, unten „Bestätigungsmail erneut senden“.";
    if (m) return "Der Link hat nicht funktioniert: " + (a.error_description || a.error);
    return null;
  }

  // Feste Version mit Pruefsumme: der Browser laedt die Datei nur, wenn sie
  // exakt so aussieht wie beim Einbau. Neue Version = neue Zeile hier. Seit
  // 1.77 liegt sie bei uns, vorher kam sie von jsDelivr.
  var SUPABASE_DATEI = "fremd/supabase-2.116.0.js";
  var SUPABASE_SRI = "sha384-iLddHTLokph6Omwoyid4XKxHaWa6w41BnoEj0q5oOrzmYPpHIKt1wyjReA7s//pP";
  var OSRM = "https://router.project-osrm.org/route/v1/driving/";
  var WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

  // ------------------------------------------------------------ Hilfen

  function h(tag, attrs, kinder) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") e.className = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else if (k.indexOf("on") === 0) e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    });
    (kinder || []).forEach(function (k) {
      if (k === null || k === undefined) return;
      e.appendChild(typeof k === "string" ? document.createTextNode(k) : k);
    });
    return e;
  }

  function leeren(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  // Das neue Design entsteht Ansicht fuer Ansicht. app.js setzt die Marke
  // am <html>, hier wird sie nur gelesen.
  function ikone(name) { return ctx && ctx.ikone ? ctx.ikone(name) : document.createTextNode(""); }

  function euro(n) {
    return (Math.round((n || 0) * 100) / 100).toLocaleString("de-DE",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  }

  function zahl(s) {
    if (s === null || s === undefined || s === "") return null;
    var n = parseFloat(String(s).replace(",", "."));
    return isNaN(n) ? null : n;
  }
  // Wie zahl(), nur dass eine negative Zahl keine ist.
  //
  // Die Betragsfelder sind type="text", damit ein getipptes Komma
  // ueberhaupt ankommt - ein type="number" schluckt es, auch auf
  // de-DE. Damit faellt die Browser-Pruefung min="0" weg, und ein
  // Kilometerstand von minus zwanzig waere plausibel wie jeder
  // andere. Hier faellt er heraus, und das Feld gilt als leer.
  // Zahlen fuer Augen und Felder mit Komma: "60,4 km", nicht "60.4 km".
  // Zurueck liest zahl() beides - die Felder duerfen das Komma tragen.
  // Ein Satz je Kilometer, immer mit zwei Stellen: 0,30 statt 0.3
  function satzText(n) { return isFinite(+n) ? (Math.round(+n * 100) === +n * 100 ? (+n).toFixed(2) : String(n)).replace(".", ",") : String(n); }
  function dezimal(n) { return n == null || n === "" ? "" : String(n).replace(".", ","); }

  function zahlAbNull(s) {
    var n = zahl(s);
    return n == null || n < 0 ? null : n;
  }

  function uhr(d) { return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }
  function datum(d) { return WT[d.getDay()] + ". " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); }
  // "heute", "gestern", "vor 3 Tagen" - fuer Listen, in denen das genaue
  // Datum nicht interessiert, das Alter aber schon.
  // Kalendertage, keine 24-Stunden-Bloecke: was gestern um 17 Uhr war, ist
  // heute um 13 Uhr "gestern" und nicht "heute".
  function tageSeit(wann) {
    var b = new Date(wann); if (isNaN(b.getTime())) return -1;
    var a = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0);
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  }
  // Ein Knopf, der eine Anfrage ausloest, bleibt bis zur Antwort gesperrt -
  // sonst legt ein zweiter Tipp denselben Eintrag noch einmal an.
  function sperren(knopf, auchText) {
    if (!knopf) return;
    knopf._text = auchText || knopf.textContent;
    knopf.disabled = true; knopf.textContent = "sende \u2026";
  }
  function freigeben(knopf) {
    if (!knopf || !knopf.isConnected) return;
    knopf.disabled = false; if (knopf._text) knopf.textContent = knopf._text;
  }
  function datumLang(d) { return WT[d.getDay()] + ". " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }); }
  // Siehe tagePlus() in app.js: ueber die Zeitumstellung hinweg sind
  // 24 Stunden nicht ein Tag. Hier haengt eine Datenfrage daran - der
  // gesperrte Zeitraum in der Verfuegbarkeit entsteht Tag fuer Tag, und
  // mit Millisekunden gerechnet waere ein Tag doppelt und einer gar nicht
  // gesperrt gewesen.
  function tagePlus(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function isoTag(d) {
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function kennungVon(s) { return s.id || (s.beginn + "|" + s.paarung); }
  function sicher(s) { return String(s).replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80); }
  // Dateiname: die Endung bleibt, auch wenn der Name gekuerzt wird. An ihr
  // erkennt die App spaeter, ob es ein Bild ist (bis 2.00 ging sie verloren).
  function sichererName(name) {
    var n = String(name).replace(/[^a-zA-Z0-9._-]+/g, "_"), e = (n.match(/\.[a-zA-Z0-9]{1,5}$/) || [""])[0];
    return n.slice(0, n.length - e.length).slice(0, 80 - e.length) + e;
  }

  function kmZwischen(a, b) {
    var r = 6371, p1 = a[0] * Math.PI / 180, p2 = b[0] * Math.PI / 180;
    var dp = (b[0] - a[0]) * Math.PI / 180, dl = (b[1] - a[1]) * Math.PI / 180;
    var x = Math.sin(dp / 2) * Math.sin(dp / 2) +
            Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * r * Math.asin(Math.sqrt(x));
  }

  function meldung(text, art) {
    if (window.zeigeToast) window.zeigeToast(text, art);
    if (!wurzel) return;
    // Fehler bleiben zusaetzlich oben stehen, bis etwas anderes passiert
    var m = wurzel.querySelector(".mg-meldung");
    if (!m) { m = h("div", { class: "mg-meldung" }); wurzel.insertBefore(m, wurzel.firstChild); }
    m.textContent = art === "warn" ? text : "";
    m.className = "mg-meldung " + (art || "");
    m.hidden = art !== "warn" || !text;
  }
  function kurzMeldung(text, art) { meldung(text, art); }
  // Fassung 337: kurzes Vibrieren als Rueckmeldung, wo keine Meldung
  // kommt (Stern, Wischen). Nur Android - iOS laesst Webseiten nicht.
  function ruckeln() { if (window.ESRW && window.ESRW.ruckeln) window.ESRW.ruckeln(); }
  // Fassung 330: nach einem Haken (oder Loeschen) sechs Sekunden lang
  // "Rueckgaengig" in der Meldung - ein Fehltipp kostete sonst den Weg
  // in die Stufe "Bezahlt und abgehakt" und dort die Suche nach der Karte.
  function mitRueckgaengig(text, zurueck) {
    if (window.zeigeToast) window.zeigeToast(text, "gut", { label: "Rückgängig", dauer: 6000, fn: zurueck });
    else meldung(text, "gut");
  }
  // Fassung 330: Entwuerfe fuer Textfelder, die man nicht verlieren will.
  // Sie liegen auf dem Geraet, bis abgeschickt wird (weg()), und hoechstens
  // 30 Tage. Notizen haben ihren eigenen Entwurf (mg_notiz_entwurf).
  function entwuerfeFelder() {
    var a = lokalLesen("mg_entwuerfe", {}), grenze = Date.now() - 30 * 864e5;
    Object.keys(a).forEach(function (k) { if (!a[k] || a[k].z < grenze) delete a[k]; });
    return a;
  }
  function entwurfFeld(feld, schluessel) {
    var a = entwuerfeFelder(), uhr = null;
    if (!feld.value && a[schluessel] && a[schluessel].t) { feld.value = a[schluessel].t; feld.classList.add("mit-entwurf"); }
    feld.addEventListener("input", function () {
      clearTimeout(uhr);
      uhr = setTimeout(function () {
        var b = entwuerfeFelder();
        if (feld.value.trim()) b[schluessel] = { t: feld.value, z: Date.now() }; else delete b[schluessel];
        lokalSchreiben("mg_entwuerfe", b);
      }, 400);
    });
    return function weg() {
      clearTimeout(uhr);
      var b = entwuerfeFelder(); delete b[schluessel]; lokalSchreiben("mg_entwuerfe", b);
      feld.classList.remove("mit-entwurf");
    };
  }

  // Bewegung nur dort, wo sie etwas sagt, und nie fuer wen sie stoert
  function bewegungAus() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }
  // Betraege zaehlen kurz hoch, statt zu springen: so sieht man, dass
  // und wie sich die Summe nach einem Tipp bewegt hat. Beim ersten
  // Zeigen von null an, danach vom alten Wert aus.
  var gezeigteZahl = {};
  function euroWert(t) {
    var m = /^(-?[\d.]+,\d\d) €$/.exec(String(t || ""));
    return m ? parseFloat(m[1].replace(/\./g, "").replace(",", ".")) : null;
  }
  function zahlZeigen(z, text, schluessel) {
    var alt = gezeigteZahl[schluessel];
    gezeigteZahl[schluessel] = text;
    var lauf = z._zahlLauf = {};
    z.textContent = text;
    var ziel = euroWert(text), von = alt === undefined ? (ziel != null ? 0 : null) : euroWert(alt);
    if (ziel == null || von == null || von === ziel || bewegungAus() || !window.requestAnimationFrame) return;
    var t0 = null, dauer = 420;
    function schritt(t) {
      if (z._zahlLauf !== lauf || !z.isConnected) return;
      if (t0 === null) t0 = t;
      var q = Math.min(1, (t - t0) / dauer), e = 1 - Math.pow(1 - q, 3);
      z.textContent = q < 1 ? euro(von + (ziel - von) * e) : text;
      if (q < 1) requestAnimationFrame(schritt);
    }
    z.textContent = euro(von);
    requestAnimationFrame(schritt);
  }
  // Eine Karte, die nach dem Bestaetigen nicht mehr in "Pruefen" gehoert,
  // gleitet zur Seite und macht Platz - statt stehen zu bleiben, bis die
  // Liste zufaellig neu gezeichnet wird.
  function wegGleiten(k, fertig) {
    if (!k || k._geht) return;
    k._geht = true;
    // Ein kurzes Ruckeln in der Hand: erledigt (nur Android kann das)
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    if (bewegungAus()) { k.remove(); if (fertig) fertig(); return; }
    k.style.height = k.offsetHeight + "px";
    k.classList.add("mg-raus");
    void k.offsetHeight;
    k.classList.add("weg");
    setTimeout(function () { k.remove(); if (fertig) fertig(); }, 360);
  }
  function ausPruefenGleiten(sp) {
    if (!nurOffene || zuPruefen(sp) || !wurzel) return;
    var k = wurzel.querySelector('[data-kennung="' + sp.kennung.replace(/"/g, "") + '"]');
    wegGleiten(k, function () {
      if (!wurzel.querySelector(".mg-eintrag")) rendereAbrechnung();
    });
  }
  // Leer heisst nicht kaputt: ein Symbol in einer Scheibe, der Satz,
  // und wenn es einen gibt, der Weg weiter.
  function leerBild(symbol, inhalt) {
    return h("p", { class: "leer leer-mit-bild" }, [h("span", { class: "leer-bild", "aria-hidden": "true" }, [ikone(symbol)])].concat(inhalt));
  }

  function skriptLaden(url) {
    return new Promise(function (ok, nein) {
      if (window.supabase && window.supabase.createClient) return ok();
      var s = document.createElement("script");
      s.src = url; s.integrity = SUPABASE_SRI; s.crossOrigin = "anonymous";
      s.onload = ok; s.onerror = function () { nein(new Error("Supabase-Bibliothek nicht ladbar (Netz oder Prüfsumme)")); };
      document.head.appendChild(s);
    });
  }

  // Eigene Teile dieser App, die nicht jeder braucht (admin.js, attrappe.js).
  // Die Fassung haengt an der Adresse, sonst liefert der Zwischenspeicher
  // nach einem Update noch den alten Teil zur neuen App.
  function teilLaden(datei) {
    return new Promise(function (ok, nein) {
      var s = document.createElement("script");
      s.src = datei + "?v=" + ((ctx && ctx.fassung) || "0");
      s.onload = ok; s.onerror = function () { nein(new Error(datei + " nicht ladbar")); };
      document.head.appendChild(s);
    });
  }

  function holeJson(name, standard) {
    return fetch(name + "?" + Date.now())
      .then(function (r) { return r.ok ? r.json() : standard; })
      .catch(function () { return standard; });
  }

  function rolleBadge(rolle) { return h("span", { class: "rolle " + (rolle || ""), text: rolle || "" }); }
  function skelett(n) {
    var box = h("div", { class: "skelett" });
    for (var i = 0; i < (n || 3); i++) {
      box.appendChild(h("div", { class: "karte skelett-karte" }, [
        h("i", { class: "s1" }), h("i", { class: "s2" }), h("i", { class: "s3" })]));
    }
    return box;
  }
  function frei() { return !!(sb && sb._attrappe && !sb._wartet) || !!(profil && (profil.freigeschaltet || profil.admin)); }
  // Namen fuer Registrierung und Namenswahl. Aus den Daten, solange der
  // Tresor offen ist - und sonst aus der schlichten Liste in der Datenbank
  // (schema.sql v26), die auch ein frisches Konto lesen darf.
  var namenListe = null;
  function personenNamen() {
    var aus = (ctx.daten && ctx.daten.personen) || [];
    if (aus.length) return Promise.resolve(aus);
    if (namenListe) return Promise.resolve(namenListe);
    return speichern(sb.from("personen_liste").select("slug,name,vergeben").order("name")).then(function (r) {
      var liste = ((r && r.data) || []).map(function (z) { return { slug: z.slug, name: z.name, vergeben: !!z.vergeben }; });
      // Ohne Sitzung kommen nur die freien Namen: nicht merken
      if (session && liste.length) namenListe = liste;
      return liste;
    });
  }
  // Der bei der Registrierung getippte Name in der Liste: Reihenfolge, Komma,
  // Gross und Klein, Umlaute und "(N)" sind egal. Nur ein freier und
  // eindeutiger Treffer zaehlt, sonst waehlt man selbst.
  function nameWorte(n) {
    return String(n || "").replace(/\([^)]*\)/g, " ").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean).sort().join(" ");
  }
  function nameFinden(liste, name) {
    var w = nameWorte(name);
    if (!w) return null;
    var t = (liste || []).filter(function (x) { return !x.vergeben && nameWorte(x.name) === w; });
    return t.length === 1 ? t[0].slug : null;
  }
  // Admin-Modus: wer Admin ist, kann die Zusatzfunktionen oben abschalten und
  // die App wie ein normaler Schiedsrichter benutzen. Rechte bleiben, nur die
  // Oberflaeche ist ruhiger.
  function adminModus() { return !(ctx && ctx.lesen && ctx.lesen("adminaus") === "1"); }
  function istAdminAn() { return !!(profil && profil.admin && adminModus() && !testAn()); }

  // Rechte gehoeren zum Konto, nicht zur Rolle (Schema v40, Spalte
  // profile.rechte). Das Kennzeichen "obmann" heisst nur noch: pfeift
  // nicht selbst, braucht keinen Namen. Was jemand darf, kreuzt der
  // Betreiber je Person an - auch bei einem, der weiter selbst pfeift.
  var RECHTE = [
    ["korrekturen", "Einteilungen korrigieren", "Halle, Bully, Treffpunkt, Hinweis, Absage und das Gespann ändern",
      "#mitglieder/admin", "Hier unter „Korrekturen“ und auf jeder Spielseite"],
    ["spiele", "Spiele und Ausfälle", "Spiele von Hand anlegen, die auf esrw.de fehlen, und gemeldete Ausfälle abarbeiten",
      "#mitglieder/admin", "Hier unter „Spiel anlegen“"],
    ["ankuendigungen", "Ankündigungen und Termine", "Nachrichten an alle schreiben, Termine mit Zu- und Absage",
      "#mitglieder/info", "Mehr → Info"],
    ["stammdaten", "Stammdaten pflegen", "Telefonliste, Hallen, Vereine, Spielzeiten, Hallen-Hinweise als offiziell markieren",
      "#mitglieder/admin", "Hier unter „Hallen und Zuordnung“, „Telefonliste“, „Spielzeiten“"],
    ["archiv", "Alle Spiele sehen", "Das ganze Archiv aller Kollegen statt nur der eigenen Spiele. Trägt das Konto das Kennzeichen „Obmann“, auch deren Statistik.",
      "#archiv", "Mehr → Archiv, Schalter „Alle Spiele aller Kollegen“"],
    ["freischalten", "Konten freischalten", "Neue Anmeldungen freischalten und Einladungen anlegen. Rechte vergeben kann weiterhin nur der Betreiber.",
      "#mitglieder/admin", "Hier unter „Freischaltung“"],
    ["funktionen", "Funktionen schalten", "Bereiche der App für alle an- und ausschalten",
      "#mitglieder/admin", "Hier unter „Funktionen“"],
    ["portal", "Portal führen", "Alle Spiele der Verbände sehen, welche Kollegen sich gemeldet haben, und festlegen, wer für welche Liga infrage kommt",
      "#portal", "Mehr → Portal"]
  ];
  // Solange das Portal aus ist, gibt es auch das Recht dazu nur fuer den
  // Betreiber: es stand sonst unter "Was du nicht darfst"
  function portalAus() { return !(ctx && ctx.funktionGlobal && ctx.funktionGlobal("portal")); }

  // Testmodus: der Betreiber sieht die App als jemand anderes. Rein in
  // der Oberflaeche - die Datenbank laesst ihn weiter alles, das steht
  // auch so im Balken oben.
  function testRolle() { return (ctx && ctx.lesen && ctx.lesen("testrolle")) || ""; }
  function testRechte() {
    try { return JSON.parse((ctx && ctx.lesen && ctx.lesen("testrechte")) || "[]") || []; } catch (e) { return []; }
  }
  function testAn() { return testRolle() === "sr" || testRolle() === "rechte"; }

  // Der Betreiber darf immer alles - sonst muesste er sich selbst
  // Haekchen setzen. Im Admin-Modus "aus" zaehlt auch fuer ihn nichts.
  function darf(recht) {
    if (!profil || (recht === "portal" && portalAus() && !istAdminAn())) return false;
    if (profil.admin && testAn()) {
      return testRolle() === "rechte" && testRechte().indexOf(recht) >= 0;
    }
    if (profil.admin) return adminModus();
    if (!(profil.freigeschaltet || profil.admin)) return false;
    return (profil.rechte || []).indexOf(recht) >= 0;
  }
  // Hat jemand ueberhaupt etwas ueber das Uebliche hinaus?
  function hatRechte() { return RECHTE.some(function (r) { return darf(r[0]); }); }
  // Fassung 359: "fuehren" sieht alle Freigaben, "frei" gibt sich selbst
  // frei. Dieselbe Frage beantworten portal_sichtbar() und portal_fuehren()
  // in schema.sql v83 - dort steht der Schutz, hier nur die Anzeige.
  function portalRolle() {
    if (istAdminAn()) return "fuehren";
    if (portalAus() || !fn("portal") || !frei()) return "";
    return darf("portal") ? "fuehren" : "frei";
  }
  // Fuer die Auskunft "deine Daten". Wer das Portal nicht kennt, findet auch
  // dort keine leere Liste mit diesem Namen.
  function portalTabellen() { return portalRolle() ? [["portal_tage", "user_id"], ["portal_meldungen", "user_id"]] : []; }
  function portalZugang() {
    return ladeProfil().then(function () {
      var rolle = session ? portalRolle() : "";
      var debAn = !!ctx.funktionGlobal("portal_deb");   // wie portal_deb_sichtbar() in v84
      return !rolle ? null : { rolle: rolle, an: !portalAus(), debAn: debAn, deb: debAn || istAdminAn(), admin: istAdminAn(), archiv: darf("archiv"), sb: sb, uid: session.user.id, slug: (profil && profil.slug) || "",
        h: h, skelett: skelett, fehlerText: fehlerText, tabelleFehlt: tabelleFehlt, tageSpeichern: tageSpeichern };
    });
  }
  // Eine Zeile je Tag, mit Bullyzeiten (v88). Ohne die Spalten laesst sich
  // nur der ganze Tag speichern: ein Fenster darf nicht still wegfallen,
  // sonst stuende jemand frueher als frei da, als er kann.
  function tageSpeichern(zeilen) {
    function senden(z) { return Promise.resolve(sb.from("portal_tage").upsert(z, { onConflict: "user_id,datum" })); }
    return senden(zeilen).then(function (r) {
      if (!r.error || !/PGRST204|42703/.test(r.error.code || "")) return r;
      spalteFehlt("portal_tage.von", 88, "Bullyzeiten in der Verfügbarkeit");
      if (zeilen.some(function (z) { return z.von || z.bis; })) return { error: { message: "Uhrzeiten gehen erst, wenn schema.sql (v88) eingespielt ist." } };
      return senden(zeilen.map(function (z) { var n = Object.assign({}, z); delete n.von; delete n.bis; return n; }));
    });
  }
  // Alles, was den Betreiberbereich oeffnet
  function darfBereich() { return istAdminAn() || hatRechte(); }
  // Funktion vom Betreiber eingeschaltet? (Schalter kommen aus app.js)
  function fn(k) { return ctx && ctx.funktion ? ctx.funktion(k) : true; }
  // Einfache Ansicht - sie gilt immer; die Klasse steht fest am
  // <html>-Tag, siehe index.html. Die Funktion bleibt, weil zwoelf
  // Stellen sie fragen; sie macht aus dem "immer" eine Stelle.
  function einfach() { return true; }
  var REITER_FUNKTION = { abrechnung: "abrechnung", info: "info", tausch: "tausch", frei: "frei", notizen: "notizen", kollegen: "telefon" };

  // ------------------------------------------------------------ Start
  //
  // bereit(): Verbindung und Sitzung herstellen, ohne etwas zu zeichnen.
  // Wird auch von index.html gebraucht, um Funktionen hinter dem Login
  // freizugeben.

  // ------------------------------------------------- Anzeigenamen
  //
  // Dieselbe Regel wie namen_ersetzen() in esrw_ical.py: der Name
  // aendert sich, der Slug nie. An ihm haengen Profile, Einsaetze und
  // jeder Link - und die Zuordnung zu esrw.de.
  var namenAlias = null;
  function namenAliasAnwenden() {
    var d = ctx && ctx.daten;
    if (!d || !namenAlias) return 0;
    var n = 0;
    function gespann(liste) {
      (liste || []).forEach(function (b) {
        var neu = b && b.slug && namenAlias[b.slug];
        if (neu && b.name !== neu) { b.name = neu; n++; }
      });
    }
    (d.personen || []).forEach(function (p) {
      var neu = namenAlias[p.slug];
      if (neu && p.name !== neu) { p.name = neu; n++; }
      (p.spiele || []).forEach(function (sp) { gespann(sp.besetzung); gespann(sp.gespann); });
    });
    (d.spiele || []).forEach(function (sp) { gespann(sp.besetzung); gespann(sp.gespann); });
    return n;
  }
  function namenAliasLaden(frisch) {
    if (namenAlias && !frisch) { namenAliasAnwenden(); return Promise.resolve(namenAlias); }
    if (!sb) return Promise.resolve(null);
    return speichern(sb.from("namen_alias").select("slug,name")).then(function (r) {
      // Fehlt die Tabelle (Schema nicht eingespielt), bleibt es bei den
      // Namen aus daten.json - die App laeuft weiter.
      if (!r || r.error) { namenAlias = {}; return namenAlias; }
      namenAlias = {};
      (r.data || []).forEach(function (z) {
        if (z.slug && z.name) namenAlias[z.slug] = z.name;
      });
      if (namenAliasAnwenden() && ctx && typeof ctx.datenGeaendert === "function") ctx.datenGeaendert();
      return namenAlias;
    }, function () { namenAlias = {}; return namenAlias; });
  }

  function bereit(kontext) {
    if (kontext) ctx = kontext;
    if (bereitVersprechen) return bereitVersprechen;
    bereitVersprechen = Promise.all([holeJson("supabase.json", {}), holeJson("gebuehren.json", null), holeJson("push.json", {})])
      .then(function (r) {
        cfg = r[0] || {}; gebuehren = r[1]; pushCfg = r[2] || {};
        if (cfg.mock) return teilLaden("attrappe.js").then(function () { sb = window.EsrwAttrappe(); });
        if (!cfg.url || !cfg.anon_key) { sb = null; return; }
        return skriptLaden(SUPABASE_DATEI).then(function () {
          // Passkeys (Fassung 338) sind bei Supabase seit 2.105 als
          // "experimental" drin und muessen am Client eingeschaltet werden.
          // Ob sie gehen, entscheidet der Schalter im Dashboard - ohne ihn
          // kommt passkey_disabled, und die App sagt das.
          sb = window.supabase.createClient(cfg.url, cfg.anon_key, { auth: { experimental: { passkey: true } } });
        });
      })
      .then(function () {
        if (!sb) return { eingerichtet: false, session: null };
        sb.auth.onAuthStateChange(function (ereignis, s) {
          if (s && kontoGewechselt(s)) return;
          var vorher = session;
          session = s;
          if (ereignis === "PASSWORD_RECOVERY") {
            // Link aus "Passwort vergessen": erst neues Passwort, dann der Rest
            passwortNeu = true;
            if (wurzel) zeigePasswortNeu();
            return;
          }
          if (!s) { profil = null; profilVersprechen = null; einsaetze = {}; if (wurzel) zeigeAnmeldung(); }
          else if (!vorher && wurzel && angezeigt === "anmeldung" && !passwortNeu) nachLogin();
          if (s && !vorher && ankunft && ankunft.type === "magiclink") {
            kurzMeldung("Angemeldet ✓", "gut"); ankunft = null;
          } else if (s && !vorher && ankunft && (ankunft.type === "signup" || ankunft.type === "email" || ankunft.code)) {
            kurzMeldung("E-Mail bestätigt, willkommen!", "gut"); ankunft = null;
          }
          document.dispatchEvent(new CustomEvent("mg-sitzung", { detail: { angemeldet: !!s } }));
        });
        return sb.auth.getSession().then(function (r) {
          session = r.data.session;
          if (session && kontoGewechselt(session)) return new Promise(function () {});   // die Seite laedt neu
          if (session) setTimeout(versionMelden, 5000);
          // Token aus dem Mail-Link ist verarbeitet - raus aus der Adresszeile
          if (/access_token=|type=recovery|error=/.test(location.hash) || /[?&]code=/.test(location.search)) {
            try { history.replaceState(null, "", location.pathname + "#mitglieder"); } catch (e) {}
          }
          return { eingerichtet: true, session: session };
        });
      });
    return bereitVersprechen;
  }

  function angemeldet() { return !!session; }

  // ---- Was nach dem Abmelden auf dem Geraet bleibt (1.78) --------------
  // Bis 1.77 ging nur der Schluessel zu den Einteilungen. Profil, Einsaetze,
  // Rechnungsdaten und Fotos blieben lesbar liegen, Push kam weiter, und wer
  // sich danach mit einem anderen Konto anmeldete, uebernahm die
  // Einstellungen des Vorgaengers in sein eigenes.
  var PERSOENLICH = ["tresor", "profil", "person", "konto-slug", "mein-bild", "bilder", "vitrinen", "mg_profil_cache",
    "mg_einsaetze_cache", "mg_rechnung", "suchverlauf", "suchziele", "zuletzt", "zuletzt-spiel", "zuletzt-ziele",
    "ersatz-anfragen", "hallen-bekannt", "jahresmappe-fertig", "plan-ansichten", "stand-zuletzt", "namen-stand", "push_version", "testrolle", "testrechte", "wunsch-slug", "wunsch-name",
    // Kurzregeln (1.96): kein Name darin, aber nur fuer Freigeschaltete
    "kurzregeln",
    // Rechnungen vom letzten Laden (2.08), mit Anschrift und Betrag
    "mg_rechnungen_stand",
    // Wann ein angefangener Scan zuletzt abgelegt wurde (2.21)
    "scan-entwurf", "mehr-oft"];
  // Darf auch beim naechsten Konto bleiben: nichts davon sagt etwas ueber die Person
  var VOM_GERAET = ["thema", "funktionen", "install-weg", "sw-neu", "vollbild-an", "vollbild-zu", "geraet-konto"];
  // Beim Abmelden bleibt, was noch nicht gespeichert werden konnte (mg_queue,
  // Entwuerfe): dasselbe Konto reicht es spaeter nach. Bei einem anderen
  // Konto geht alles.
  function geraetSchluessel(namen, anderesKonto) {
    return namen.filter(function (k) {
      if (!anderesKonto) return PERSOENLICH.indexOf(k) >= 0;
      return VOM_GERAET.indexOf(k) < 0 && !/^sb-.*-auth-token/.test(k) && k.indexOf("mock") !== 0;
    });
  }
  // Ein angefangener Scan bleibt hoechstens zwei Tage (ENTWURF_TAGE in scan.js)
  try {
    var scanSeit = parseInt(localStorage.getItem("scan-entwurf"), 10);
    if (scanSeit && Date.now() - scanSeit > 2 * 864e5) { indexedDB.deleteDatabase("esrw-scan-entwurf"); localStorage.removeItem("scan-entwurf"); }
  } catch (e) {}
  function geraetLeeren(anderesKonto) {
    try { geraetSchluessel(Object.keys(localStorage), anderesKonto).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    try { indexedDB.deleteDatabase("esrw-push"); indexedDB.deleteDatabase("esrw-scan-entwurf"); if (anderesKonto) indexedDB.deleteDatabase("esrw-scans"); } catch (e) {}
    return (window.caches ? caches.delete("esrw-daten") : Promise.resolve()).catch(function () {});
  }
  var wechselLaeuft = false;
  function kontoGewechselt(s) {
    if (wechselLaeuft) return true;
    var ich = s.user && s.user.id, vorher = null;
    if (!ich || sb._attrappe) return false;
    try { vorher = localStorage.getItem("geraet-konto") || (lokalLesen("mg_profil_cache", null) || {}).id || null; } catch (e) {}
    try { localStorage.setItem("geraet-konto", ich); } catch (e) { return false; }
    if (!vorher || vorher === ich) return false;
    wechselLaeuft = true;
    geraetLeeren(true).then(function () { location.reload(); });
    return true;
  }

  // ---- Offline: Profil und Einsaetze zwischenspeichern, Aenderungen in
  // eine Warteschlange legen und beim naechsten Kontakt nachreichen
  function lokalLesen(k, std) { try { return JSON.parse(localStorage.getItem(k)) || std; } catch (e) { return std; } }
  // Gibt zurueck, ob es geklappt hat. Der Speicher des Browsers ist
  // begrenzt (Bilder, Zwischenspeicher) - ein stilles Scheitern hiess
  // frueher: die Aenderung ist weg und niemand merkt es.
  function lokalSchreiben(k, v) {
    try {
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch (e) { return false; }
  }
  function netzFehler(e) { var m = String((e && e.message) || e || ""); return !navigator.onLine || /fetch|network|netzwerk|load failed|abort/i.test(m); }
  function warteschlange() { return lokalLesen("mg_queue", {}); }
  function warteZahl() { return Object.keys(warteschlange()).length; }
  // _versuche und _grund sind Notizen der Warteschlange, keine Spalten
  function ohneMerkmale(z) { var k = Object.assign({}, z); delete k._versuche; delete k._grund; return k; }
  // Alles, was nicht beim ersten Versuch ankommt, landet hier - egal
  // warum. Lieber einmal zu viel aufheben als einmal zu wenig.
  function inWarteschlange(zeile, grund) {
    var q = warteschlange();
    var alt = q[zeile.kennung] || {};
    q[zeile.kennung] = Object.assign({}, zeile, { _versuche: (alt._versuche || 0), _grund: grund || alt._grund || null });
    if (!lokalSchreiben("mg_queue", q)) {
      meldung("Der Speicher dieses Geräts ist voll. Die Änderung ließ sich nicht einmal zwischenspeichern. "
        + "Bitte notier sie dir und versuch es nach einem Neustart der App noch einmal.", "warn");
      return;
    }
    document.dispatchEvent(new CustomEvent("mg-warteschlange", { detail: { anzahl: warteZahl() } }));
    kurzMeldung(grund === "fehler"
      ? "Konnte gerade nicht gespeichert werden, liegt auf Wiedervorlage."
      : "Offline gespeichert, es geht raus, sobald wieder Netz da ist.", "");
  }
  // Unterwegs: abgeschickt, aber noch nicht bestaetigt - und alles, was
  // noch auf seine 600 ms wartet. Beim naechsten Start gilt so ein Eintrag
  // als nicht angekommen und wandert in die Warteschlange. Lieber einmal
  // zu viel schicken (ein Upsert mit denselben Werten aendert nichts) als
  // einen Haken verlieren, weil jemand die App gleich nach dem Tippen
  // weggeschoben hat.
  function unterwegs() { return lokalLesen("mg_offen", {}); }
  function vormerken(zeile) {
    var o = unterwegs(); o[zeile.kennung] = zeile; lokalSchreiben("mg_offen", o);
  }
  function vormerkenWeg(kennung) {
    var o = unterwegs(); if (!(kennung in o)) return;
    delete o[kennung]; lokalSchreiben("mg_offen", o);
  }
  var nachreichenLaeuft = false;
  function nachreichen() {
    var q = warteschlange(), keys = Object.keys(q);
    if (!keys.length || !sb || !session || nachreichenLaeuft || sb._attrappe) return Promise.resolve(0);
    nachreichenLaeuft = true;
    var n = 0;
    return keys.reduce(function (p, k) {
      return p.then(function () {
        var zeile = Object.assign({}, q[k]);
        delete zeile.id; delete zeile._versuche; delete zeile._grund;
        return sb.from("einsaetze").upsert(zumSenden(zeile), { onConflict: "user_id,kennung" }).select().then(function (r) {
          if (r.error) {
            // Frueher flog der Eintrag bei jedem Fehler raus, der nicht nach
            // Netz aussah - auch bei abgelaufener Anmeldung oder einer
            // Stoerung beim Anbieter. Jetzt bleibt er liegen und wird beim
            // naechsten Mal wieder versucht.
            q[k]._versuche = (q[k]._versuche || 0) + 1;
            q[k]._grund = fehlerText(r.error);
            lokalSchreiben("mg_queue", q);
            return;
          }
          delete q[k]; lokalSchreiben("mg_queue", q); n++;
          if (r.data && r.data[0] && einsaetze[k]) einsaetze[k].id = r.data[0].id;
        }).catch(function (e) {
          q[k]._versuche = (q[k]._versuche || 0) + 1;
          q[k]._grund = fehlerText(e);
          lokalSchreiben("mg_queue", q);
        });
      });
    }, Promise.resolve()).then(function () {
      nachreichenLaeuft = false;
      if (n) kurzMeldung(n + (n === 1 ? " Änderung" : " Änderungen") + " nachgereicht ✓", "gut");
      document.dispatchEvent(new CustomEvent("mg-warteschlange", { detail: { anzahl: warteZahl() } }));
      return n;
    });
  }
  window.addEventListener("online", function () { setTimeout(function () {
    nachreichen(); scansNachreichen();
    // Wieder Netz: der Stand vom Geraet hat ausgedient. Neu gezeichnet wird
    // nur, wenn niemand gerade tippt.
    if (!rechnungListe || !rechnungListe.stand) return;
    rechnungenVergessen();
    if (reiter === "abrechnung" && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) rendereAbrechnung();
  }, 1500); });

  // Fassung 336: Scans und Dateien ohne Netz. Ein Foto ist fuer den
  // localStorage zu gross (5 MB fuer alles), die Dateien liegen deshalb
  // in IndexedDB, bis das Netz wieder da ist. Vorgemerkt wird erst nach
  // dem Aufbereiten: hochgeladen wird spaeter genau das, was man sah.
  function scanVorgang(modus, tun) {
    return new Promise(function (ok, nein) {
      if (!window.indexedDB) return nein(new Error("kein IndexedDB"));
      var a = indexedDB.open("esrw-scans", 1);
      a.onupgradeneeded = function () { a.result.createObjectStore("scans", { keyPath: "id", autoIncrement: true }); };
      a.onerror = function () { nein(a.error); };
      a.onsuccess = function () {
        var db = a.result, t = db.transaction("scans", modus), anfrage = tun(t.objectStore("scans"));
        t.oncomplete = function () { db.close(); ok(anfrage ? anfrage.result : undefined); };
        t.onerror = t.onabort = function () { db.close(); nein(t.error); };
      };
    });
  }
  // Nur, was der Upload spaeter braucht - ein Spiel aus dem Plan traegt
  // mehr mit sich, als in IndexedDB passt (Funktionen, DOM)
  function spKopie(sp) {
    var k = {};
    ["kennung", "beginn", "paarung", "liga", "halle", "rolle", "gespann"].forEach(function (f) { if (sp[f] != null) k[f] = sp[f]; });
    return k;
  }
  function scanVormerken(eintrag) {
    eintrag.user_id = session.user.id; eintrag.angelegt = Date.now();
    return scanVorgang("readwrite", function (s) { return s.add(eintrag); }).then(function () {
      kurzMeldung("Kein Netz. „" + eintrag.name + "“ ist vorgemerkt und geht raus, sobald du wieder online bist.", "");
      document.dispatchEvent(new CustomEvent("mg-scans"));
      return "vorgemerkt";
    }, function () {
      meldung("Kein Netz, und dieses Gerät kann die Datei nicht zwischenspeichern. Bitte später noch einmal.", "warn");
      return false;
    });
  }
  function wartendeScans() {
    if (!session) return Promise.resolve([]);
    return scanVorgang("readonly", function (s) { return s.getAll(); }).then(function (l) {
      return (l || []).filter(function (x) { return x.user_id === session.user.id; });
    }, function () { return []; });
  }
  function scanWeg(id) { return scanVorgang("readwrite", function (s) { return s.delete(id); }).catch(function () {}); }
  var scansLaufen = false;
  function scansNachreichen() {
    if (scansLaufen || !sb || !session || !navigator.onLine) return Promise.resolve(0);
    scansLaufen = true;
    var n = 0;
    return ladeProfil().then(wartendeScans).then(function (l) {
      return l.reduce(function (p, x) {
        return p.then(function () {
          var f = new File([x.blob], x.name, { type: x.type || (x.blob && x.blob.type) || "" });
          f.gescannt = true;
          var weiter = x.art === "beleg" ? belegHochladen(x.sp, f, null, true) : dokumentHochladen(x.sp, f, x.dokArt || "dokument", null, true);
          return Promise.resolve(weiter).then(function (ok) { if (ok === true) { n++; return scanWeg(x.id); } }, function () {});
        });
      }, Promise.resolve());
    }).catch(function () {}).then(function () {
      scansLaufen = false;
      if (n) {
        kurzMeldung(n === 1 ? "Vorgemerkte Datei hochgeladen ✓" : n + " vorgemerkte Dateien hochgeladen ✓", "gut");
        document.dispatchEvent(new CustomEvent("mg-scans"));
        // Offene Spielmappe neu zeichnen, damit die Datei dort steht - aber
        // nicht mitten im Tippen einer Notiz
        var fokus = document.activeElement;
        if (reiter === "notizen" && inhalt && inhalt.isConnected && !(fokus && /^(TEXTAREA|INPUT)$/.test(fokus.tagName))) zeigeNotizen();
      }
      return n;
    });
  }
  // Hinweis oben in der Spielmappe: was noch auf dem Geraet wartet
  function scanHinweis() {
    var box = h("div", { class: "mappe-wartet versteckt", role: "status" });
    function zeichnen() {
      wartendeScans().then(function (l) {
        leeren(box);
        box.classList.toggle("versteckt", !l.length);
        if (!l.length) return;
        var senden = h("button", { type: "button", class: "mg-neben", text: "Jetzt senden", onclick: function () {
          if (!navigator.onLine) { kurzMeldung("Noch kein Netz.", "warn"); return; }
          senden.disabled = true; senden.textContent = "sendet …";
          scansNachreichen().then(zeichnen);
        } });
        box.appendChild(h("span", { class: "mappe-wartet-text" }, [ikone("i-laden"),
          h("span", { text: l.length === 1 ? "1 Datei wartet aufs Netz. Sie geht raus, sobald du online bist."
            : l.length + " Dateien warten aufs Netz. Sie gehen raus, sobald du online bist." })]));
        box.appendChild(senden);
      });
    }
    // Neu vorgemerkt oder nachgereicht: sofort zeigen, nicht erst beim naechsten Oeffnen
    function bei() { if (!box.isConnected) { document.removeEventListener("mg-scans", bei); return; } zeichnen(); }
    document.addEventListener("mg-scans", bei);
    zeichnen();
    return box;
  }
  document.addEventListener("mg-warteschlange", function (e) {
    if (reiter === "abrechnung" && inhalt && inhalt.isConnected) rendereAbrechnung();
    // Auch die Leiste unten soll es sofort wissen, nicht erst beim
    // naechsten Zaehlerlauf.
    document.dispatchEvent(new CustomEvent("mg-wartet", { detail: { offen: (e.detail && e.detail.anzahl) || 0 } }));
  });

  function ladeProfil() {
    if (!session) return Promise.resolve(null);
    if (profil && profil.id === session.user.id) return Promise.resolve(profil);
    if (profilVersprechen) return profilVersprechen;
    // Anzeigenamen (v59): was der Betreiber geaendert hat, gilt sofort.
    // Die Pipeline traegt es beim naechsten Lauf in daten.json nach -
    // bis dahin stuende hier der alte Name.
    namenAliasLaden();
    profilVersprechen = sb.from("profile").select("*").eq("id", session.user.id).maybeSingle()
      .then(function (r) {
        if (r.error) throw r.error;
        profil = r.data;
        if (profil && !sb._attrappe) lokalSchreiben("mg_profil_cache", profil);
        // Nur fuer "Einstellungen sichern" in app.js
        if (profil && profil.rechnung) lokalSchreiben("mg_rechnung", profil.rechnung);
        try { rechnungRetten(); } catch (e2) {}
        // Die Gebuehrenabweichungen gehoeren hierher: ohne sie rechnete
        // die Abrechnung mit der Datei, waehrend die Spielseite schon die
        // geaenderten Saetze aus der Pipeline zeigt. Faellt der Abruf aus,
        // gilt die Datei - gerechnet wird weiter.
        gebuehrenAbweichungLaden();
        return profil;
      })
      .catch(function (e) {
        profilVersprechen = null;   // naechster Versuch darf neu laden
        var alt = lokalLesen("mg_profil_cache", null);
        if (netzFehler(e) && alt && alt.id === session.user.id) { profil = alt; kurzMeldung("Offline, Stand vom letzten Mal.", ""); return profil; }
        throw e;
      });
    return profilVersprechen;
  }

  function oeffnen(container, kontext, wunschReiter) {
    wurzel = container; ctx = kontext;
    if (wunschReiter) reiter = wunschReiter;
    leeren(wurzel);
    wurzel.appendChild(skelett(3));
    bereit(kontext)
      .then(function (st) {
        if (!st.eingerichtet) { zeigeKeinBackend(); return; }
        if (passwortNeu) return zeigePasswortNeu();
        return session ? nachLogin() : zeigeAnmeldung();
      })
      .catch(function (e) {
        nichtGeladen(wurzel, "Der Mitgliederbereich ist gerade nicht erreichbar.", e, function () { oeffnen(container, kontext, wunschReiter); });
      });
  }

  function zeigeKeinBackend() {
    leeren(wurzel);
    wurzel.appendChild(h("div", { class: "melde karte" }, [
      h("h4", { text: "Mitgliederbereich noch nicht eingerichtet" }),
      h("p", { text: "Hier kommen Konto, Abrechnung, Tauschbörse und Push hin. Dafür muss der " +
        "Betreiber einmal ein Supabase-Projekt anlegen und die Zugangsdaten in " +
        "supabase.json eintragen, Schritt 10 in der Anleitung." })
    ]));
  }

  // --------------------------------------------------------- Anmeldung

  function zeigePasswortNeu() {
    angezeigt = "passwort";
    leeren(wurzel);
    var pw = h("input", { type: "password", placeholder: "Neues Passwort (mind. 8 Zeichen)", autocomplete: "new-password", minlength: "8", required: "" });
    var pw2 = h("input", { type: "password", placeholder: "Noch einmal", autocomplete: "new-password", minlength: "8", required: "" });
    var knopf = h("button", { type: "submit", class: "mg-haupt", text: "Passwort setzen" });
    wurzel.appendChild(h("div", { class: "melde karte" }, [h("form", { class: "mg-form", onsubmit: function (e) {
      e.preventDefault();
      if (pw.value !== pw2.value) { meldung("Die Passwörter sind nicht gleich.", "warn"); return; }
      knopf.disabled = true;
      sb.auth.updateUser({ password: pw.value }).then(function (r) {
        knopf.disabled = false;
        if (r.error) { meldung(fehlerText(r.error), "warn"); return; }
        passwortNeu = false;
        kurzMeldung("Passwort gesetzt ✓", "gut");
        return sb.auth.getSession().then(function (r2) { session = r2.data.session; return session ? nachLogin() : zeigeAnmeldung(); });
      });
    } }, [h("h4", { text: "Neues Passwort" }), pw, pw2, knopf])]));
  }

  // Fassung 341: "gmial.com" oder "web.dee" - die Bestaetigungsmail geht
  // ins Leere, und das Konto bleibt unbestaetigt liegen. Vorgeschlagen wird
  // nur bei bekannten Postfaechern mit ein, zwei Buchstaben Abstand; eine
  // Adresse, die es so gibt, bleibt unangetastet.
  var MAIL_DOMAINS = ["gmail.com", "googlemail.com", "web.de", "gmx.de", "gmx.net", "gmx.at", "gmx.ch", "gmx.com",
    "t-online.de", "outlook.de", "outlook.com", "hotmail.com", "hotmail.de", "live.de", "live.com", "icloud.com",
    "me.com", "mac.com", "yahoo.de", "yahoo.com", "freenet.de", "arcor.de", "aol.com", "aol.de", "mail.de",
    "posteo.de", "mailbox.org", "protonmail.com", "proton.me", "vodafone.de", "online.de", "email.de"];
  function mailAbstand(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function mailVorschlag(adresse) {
    var m = String(adresse || "").trim().toLowerCase().match(/^([^@\s]+)@([^@\s]+)$/);
    if (!m) return null;
    var dom = m[2];
    if (MAIL_DOMAINS.indexOf(dom) >= 0) return null;
    var beste = null, bAbst = 99;
    MAIL_DOMAINS.forEach(function (d) {
      var x = mailAbstand(dom, d);
      if (x < bAbst) { bAbst = x; beste = d; }
    });
    var grenze = dom.length >= 8 ? 2 : 1;
    return beste && bAbst <= grenze ? m[1] + "@" + beste : null;
  }

  function zeigeAnmeldung(modus) {
    modus = modus || "anmelden";
    angezeigt = "anmeldung";
    // Wer zwischen Anmelden und Konto anlegen wechselt, tippt die Adresse nur einmal
    var bisher = wurzel.querySelector(".mg-form input[type=email]");
    leeren(wurzel);
    var email = h("input", { type: "email", placeholder: "E-Mail", autocomplete: "email", required: "" });
    if (bisher) email.value = bisher.value;
    var mailTipp = h("p", { class: "meta mail-vorschlag versteckt", "aria-live": "polite" });
    function mailTippZeigen() {
      var v = mailVorschlag(email.value);
      leeren(mailTipp);
      mailTipp.classList.toggle("versteckt", !v);
      if (!v) return false;
      mailTipp.appendChild(document.createTextNode("Meintest du "));
      mailTipp.appendChild(h("button", { type: "button", class: "textknopf", text: v,
        onclick: function () { email.value = v; mailTippZeigen(); email.focus(); } }));
      mailTipp.appendChild(document.createTextNode("?"));
      return true;
    }
    var mailTippGesehen = false;
    email.addEventListener("blur", function () { if (mailTippZeigen()) mailTippGesehen = true; });
    email.addEventListener("input", function () { if (!mailTipp.classList.contains("versteckt")) mailTippZeigen(); });
    var pw = h("input", { type: "password", placeholder: modus === "registrieren" ? "mindestens 8 Zeichen" : "Passwort",
                          autocomplete: modus === "registrieren" ? "new-password" : "current-password", minlength: "8" });
    // Auge im Feld: auf dem Handy vertippt man sich sonst dauernd
    var pwAuge = h("button", { type: "button", class: "pw-auge", title: "Passwort anzeigen", onclick: function () {
      var zu = pw.type === "password";
      pw.type = zu ? "text" : "password";
      pwAuge.classList.toggle("an", zu);
      pwAuge.title = zu ? "Passwort verbergen" : "Passwort anzeigen";
      pw.focus();
    } }, [ikone("i-auge")]);
    pwAuge.setAttribute("aria-label", "Passwort anzeigen");
    var pwFeld = h("div", { class: "pw-feld" }, [pw, pwAuge]);
    var knopf = h("button", { type: "submit", class: "mg-haupt",
      text: modus === "registrieren" ? "Konto anlegen" : modus === "vergessen" ? "Link schicken"
        : modus === "link" ? "Anmeldelink schicken" : "Anmelden" });
    // Den Namen gleich hier waehlen: nach der Bestaetigungsmail steht er
    // schon im Profil. Ohne Anmeldung gibt die Datenbank dafuer nur die
    // freien Namen heraus (v96, so entschieden am 15.12.2026). Kommt keine
    // Liste oder steht man nicht darin, tippt man ihn ein.
    var neuesKonto = modus === "registrieren", namenDa = false;
    var nameWahl = neuesKonto ? h("select", { class: "mg-select versteckt" }, [h("option", { value: "", text: "bitte wählen" })]) : null;
    var nameFeld = neuesKonto ? h("input", { type: "text", placeholder: "Nachname, Vorname", autocomplete: "name", maxlength: "80" }) : null;
    var nameLabel = neuesKonto ? h("label", { class: "anmelde-label", text: "Dein Name auf esrw.de" }) : null;
    var obmannWahl = neuesKonto ? h("input", { type: "checkbox" }) : null;
    var obmannZeile = neuesKonto ? h("label", { class: "mg-check" }, [obmannWahl, h("span", { text: "Ich bin Obmann und pfeife nicht selbst" })]) : null;
    var nameHinweis = neuesKonto ? h("p", { class: "meta", style: "margin:-2px 0 6px", text: "Daran erkennt der Betreiber dich." }) : null;
    // Ein Obmann steht in keiner Einteilung, also auch nicht in der Liste
    function nameFelder() {
      var liste = namenDa && !obmannWahl.checked;
      nameWahl.classList.toggle("versteckt", !liste);
      nameFeld.classList.toggle("versteckt", liste && nameWahl.value !== "_fehlt");
    }
    if (neuesKonto) {
      nameWahl.addEventListener("change", nameFelder);
      obmannWahl.addEventListener("change", nameFelder);
      personenNamen().then(function (liste) {
        var frei = liste.filter(function (x) { return !x.vergeben; });
        if (!frei.length) return;
        frei.forEach(function (x) { nameWahl.appendChild(h("option", { value: x.slug, text: x.name })); });
        nameWahl.appendChild(h("option", { value: "_fehlt", text: "Mein Name steht nicht dabei" }));
        namenDa = true;
        // Wer schon tippt, behaelt seinen Namen
        var t = nameFeld.value.trim() ? nameFinden(frei, nameFeld.value) : null;
        if (nameFeld.value.trim()) nameWahl.value = t || "_fehlt";
        nameFelder();
      }).catch(function () {});
    }

    var form = h("form", { class: "mg-form", onsubmit: function (e) {
      e.preventDefault();
      // Einmal anhalten und fragen - wer die Adresse so meint, schickt einfach noch einmal ab
      if (!mailTippGesehen && mailTippZeigen()) { mailTippGesehen = true; email.focus(); return; }
      knopf.disabled = true;
      var p = { email: email.value.trim(), password: pw.value };
      var alsObmann = !!(obmannWahl && obmannWahl.checked);
      var ausListe = neuesKonto && namenDa && !alsObmann && nameWahl.value !== "_fehlt";
      var gewaehlt = ausListe ? nameWahl.value : "";
      var wunschName = !neuesKonto ? "" : ausListe ? (gewaehlt ? nameWahl.options[nameWahl.selectedIndex].text : "")
        : nameFeld.value.replace(/\s+/g, " ").trim();
      if (ausListe && !gewaehlt) {
        knopf.disabled = false;
        meldung("Bitte den eigenen Namen aus der Liste wählen, daran erkennt der Betreiber dich.", "warn");
        nameWahl.focus();
        return;
      }
      if (neuesKonto && !ausListe && !/\S+[ ,]+\S+/.test(wunschName)) {
        knopf.disabled = false;
        meldung("Bitte Vor- und Nachnamen eintragen, daran erkennt der Betreiber dich.", "warn");
        nameFeld.focus();
        return;
      }
      var lauf;
      if (modus === "registrieren") {
        // Der Name faehrt am Konto mit: so steht er in der Freischaltung,
        // auch wenn der Bestaetigungslink auf einem anderen Geraet aufgeht.
        lauf = sb.auth.signUp({ email: p.email, password: p.password,
          options: { emailRedirectTo: rueckkehr(),
                     data: alsObmann ? { obmann: true, name: wunschName }
                       : gewaehlt ? { slug: gewaehlt, name: wunschName } : { name: wunschName } } });
      } else if (modus === "vergessen") {
        lauf = sb.auth.resetPasswordForEmail(p.email, { redirectTo: rueckkehr() });
      } else if (modus === "link") {
        // Nur fuer bestehende Konten: ein neues braucht die Namenswahl
        // aus der Registrierung.
        lauf = sb.auth.signInWithOtp({ email: p.email,
          options: { emailRedirectTo: rueckkehr(), shouldCreateUser: false } });
      } else {
        lauf = sb.auth.signInWithPassword(p);
      }
      lauf.then(function (r) {
        knopf.disabled = false;
        if (r.error) {
          meldung(fehlerText(r.error), "warn");
          // Nicht bestaetigt oder Passwort falsch: Weg zur neuen Bestaetigungsmail anbieten
          if (modus === "anmelden" && /not confirmed|invalid login/i.test(r.error.message || "")) erneutSenden.classList.remove("versteckt");
          return;
        }
        if (modus === "link") { zeigeMailHinweis("Anmeldelink unterwegs", p.email, "Darin ist ein Knopf „Jetzt anmelden“. Antippen genügt, danach bist du angemeldet. Am besten auf dem Gerät, auf dem du die App benutzt.", "link"); return; }
        if (modus === "vergessen") { zeigeMailHinweis("Passwort zurücksetzen", p.email, "Darin ist ein Link „Neues Passwort setzen“. Er bringt dich hierher zurück, du gibst ein neues Passwort ein, fertig.", "passwort"); return; }
        if (modus === "registrieren" && !(r.data && r.data.session)) {
          var schonDa = r.data && r.data.user && r.data.user.identities && r.data.user.identities.length === 0;
          if (schonDa) { meldung("Für diese E-Mail gibt es schon ein Konto. Bitte anmelden oder „Passwort vergessen“.", "warn"); zeigeAnmeldung("anmelden"); return; }
          zeigeMailHinweis("Fast geschafft", p.email, "Darin ist ein Link „E-Mail bestätigen“. Nach dem Antippen bist du angemeldet"
            + (wunschName ? " als " + wunschName : "") + ". Der Betreiber schaltet dich danach für die gemeinsamen Funktionen frei.", "bestaetigen");
          return;
        }
        session = r.data.session;
        nachLogin();
      }).catch(function (e) { knopf.disabled = false; meldung(String(e.message || e), "warn"); });
    } }, [
      modus === "vergessen" || modus === "link" ? h("h4", { text: modus === "vergessen" ? "Passwort vergessen" : "Ohne Passwort anmelden" }) : null,
      modus === "link" ? h("p", { class: "meta", style: "margin:0 0 4px", text:
        "Wir schicken dir einen Link an deine Adresse. Antippen genügt, ein Passwort brauchst du dafür nicht." }) : null,
      h("label", { class: "anmelde-label", text: "E-Mail-Adresse" }),
      email,
      mailTipp,
      modus === "vergessen" || modus === "link" ? null : h("div", { class: "anmelde-reihe" }, [h("label", { class: "anmelde-label", text: "Passwort" }),
        modus === "anmelden" ? h("button", { type: "button", class: "textknopf", text: "Passwort vergessen", onclick: function () { zeigeAnmeldung("vergessen"); } }) : null]),
      modus === "vergessen" || modus === "link" ? null : pwFeld,
      nameLabel,
      nameWahl,
      nameFeld,
      nameHinweis,
      obmannZeile,
      knopf
    ]);

    var erneutSenden = h("p", { class: "hinweis warn versteckt" }, [
      h("span", {}, ["Konto noch nicht bestätigt? ",
        h("button", { type: "button", class: "textknopf", text: "Bestätigungsmail erneut senden", onclick: function () {
          var adresse = email.value.trim();
          if (!adresse) { meldung("Erst die E-Mail-Adresse oben eintragen.", "warn"); return; }
          sb.auth.resend({ type: "signup", email: adresse, options: { emailRedirectTo: rueckkehr() } }).then(function (r) {
            if (r.error) meldung(fehlerText(r.error), "warn");
            else zeigeMailHinweis("Neue Bestätigungsmail", adresse, "Der alte Link gilt nicht mehr, bitte den neuen antippen.", "bestaetigen");
          });
        } })])
    ]);
    if (ankunft && ankunftText(ankunft)) { meldung(ankunftText(ankunft), "warn"); erneutSenden.classList.remove("versteckt"); ankunft = null; }

    // "Ohne Passwort" steht als eigener Knopf unter dem Formular - wer sein
    // Passwort nicht mehr weiss, soll nicht erst eines neu vergeben muessen.
    var ohnePasswort = modus === "anmelden" || modus === "vergessen"
      ? h("button", { type: "button", class: "mg-neben mg-ohnepw", onclick: function () { zeigeAnmeldung("link"); } },
          [h("span", { text: "Link per Mail" }), h("small", { text: "ohne Passwort" })])
      : null;
    var mitPasskey = modus === "anmelden" && passkeyMoeglich()
      ? h("button", { type: "button", class: "mg-neben mg-ohnepw", onclick: function () {
          var k = this; k.disabled = true;
          sb.auth.signInWithPasskey().then(function (r) {
            k.disabled = false;
            if (r.error) { passkeyFehler(r.error); return; }
            session = r.data.session; nachLogin();
          }).catch(function (e) { k.disabled = false; passkeyFehler(e); });
        } }, [h("span", { text: "Passkey" }), h("small", { text: "Face ID, Finger, PIN" })])
      : null;
    // Version 2.29: beide Wege gleich gross nebeneinander. Bis dahin war
    // "Konto anlegen" ein Textlink, der richtige Knopf stand ganz unten.
    function wegKnopf(ziel, text) {
      return h("button", { type: "button", class: modus === ziel ? "an" : "", "aria-pressed": modus === ziel ? "true" : "false", text: text,
        onclick: function () { if (modus !== ziel) { zeigeAnmeldung(ziel); window.scrollTo(0, 0); } } });
    }
    var wahl = modus === "anmelden" || neuesKonto
      ? h("div", { class: "anmelde-wahl", role: "group", "aria-label": "Anmelden oder Konto anlegen" }, [wegKnopf("anmelden", "Anmelden"), wegKnopf("registrieren", "Konto anlegen")])
      : null;
    var wechsel = wahl ? null : h("p", { class: "meta mg-wechsel" }, [
      h("button", { type: "button", class: "textknopf", text: "Zurück zur Anmeldung", onclick: function () { zeigeAnmeldung("anmelden"); } })
    ]);
    var auch = ohnePasswort || mitPasskey ? h("div", { class: "anmelde-auch" }, [mitPasskey, ohnePasswort].filter(Boolean)) : null;

    // Ohne Anmeldung steht hier nur, was die App kann - nie etwas aus den Daten.
    wurzel.appendChild(h("div", { class: "anmelde-kopf" }, [
      h("img", { class: "anmelde-logo", src: "logo-256.png", alt: "", width: "72", height: "72" }),
      h("h2", { text: "ESRW App" }),
      h("p", { text: "Für die Schiedsrichter des ESRW" })
    ]));
    wurzel.appendChild(h("div", { class: "melde karte" }, [wahl, form, auch, erneutSenden, wechsel].filter(Boolean)));
    if (neuesKonto) wurzel.appendChild(h("div", { class: "melde karte" }, [
      h("h4", { text: "So geht es weiter" }),
      h("ol", { class: "schritte" }, [
        h("li", {}, [h("span", {}, [h("b", { text: "E-Mail bestätigen" }),
          h("small", { text: "Wir schicken dir einen Link. Antippen genügt." })])]),
        h("li", {}, [h("span", {}, [h("b", { text: "Freischaltung abwarten" }),
          h("small", { text: "Der Betreiber gibt dich frei, danach siehst du alles." })])])
      ])
    ]));
    else if (modus === "anmelden") wurzel.appendChild(h("div", { class: "melde karte" }, [
      h("h4", { text: "Neu hier?" }),
      h("ul", { class: "anmelde-vorteile" }, [
        ["i-cal", "Deine Spiele", "Wann, wo und mit wem, auch im Kalender"],
        ["i-bell", "Sofort Bescheid", "Push bei neuen, verlegten und abgesetzten Spielen"],
        ["i-euro", "Abrechnung", "Gebühren, Kilometer und die fertige Rechnung"]
      ].map(function (x) { return h("li", {}, [ikone(x[0]), h("span", {}, [h("b", { text: x[1] }), h("small", { text: x[2] })])]); })),
      h("button", { type: "button", class: "mg-haupt mg-neu-hier", text: "Konto anlegen",
        onclick: function () { zeigeAnmeldung("registrieren"); window.scrollTo(0, 0); } })
    ]));
    wurzel.appendChild(h("p", { class: "meta anmelde-fuss", text: sb && sb._attrappe
      ? "Gerade als Attrappe im Browser, nichts geht raus."
      : "Konto und Daten liegen bei Supabase. Jeder sieht nur seine eigenen Einträge." }));
  }

  // Nach Registrierung / Passwort vergessen / erneut senden: eine Karte, die
  // sagt, was jetzt passiert - statt einer Zeile, die gleich wieder weg ist.
  //
  // art: "bestaetigen" (Registrierung, erneut senden) oder "passwort". Seit
  // dem eigenen Absender (Resend, auth.esrw.app) landet kaum noch etwas im
  // Spam - der Hinweis bleibt trotzdem: ein Postfach, das die Adresse noch
  // nicht kennt, sortiert manchmal falsch. Bei der Bestaetigung gleich ein Knopf zum erneuten Senden;
  // bis Fassung 285 lag der nur auf der Anmeldeseite, nach einem
  // Fehlversuch beim Anmelden.
  // Wie in supabase/mails/ und ANLEITUNG.md - wer dort einen Betreff
  // aendert, aendert ihn hier mit.
  var MAIL_BETREFF = { bestaetigen: "ESRW App: Bitte E-Mail bestätigen",
                       passwort: "ESRW App: Neues Passwort festlegen",
                       link: "ESRW App: Dein Anmeldelink" };
  function zeigeMailHinweis(titel, adresse, text, art) {
    angezeigt = "anmeldung";
    leeren(wurzel);
    var betreff = MAIL_BETREFF[art];
    var hilfe = h("ul", { class: "mg-mailhilfe" }, [
      h("li", { text: "Ein, zwei Minuten warten. Manchmal dauert es." }),
      h("li", {}, ["Im ", h("b", { text: "Spam- oder Werbeordner" }), " nachsehen. Liegt sie dort, als „Kein Spam“ markieren. Dann kommen die nächsten Mails richtig an."]),
      h("li", {}, ["Absender ist ", h("b", { text: "ESRW App (noreply@auth.esrw.app)" }),
        betreff ? ", Betreff „" + betreff + "“." : "."]),
      h("li", { text: art === "passwort" || art === "link"
        ? "Adresse vertippt? Dann zurück und den Link mit der richtigen Adresse noch einmal anfordern."
        : "Adresse vertippt? Dann zurück und das Konto mit der richtigen Adresse neu anlegen." })
    ]);
    var knoepfe = h("div", { class: "zweit mg-mailknoepfe" });
    if (art === "bestaetigen") {
      var nochmal = h("button", { type: "button", class: "mg-neben", text: "Mail erneut senden" });
      nochmal.addEventListener("click", function () {
        nochmal.disabled = true; nochmal.textContent = "sendet …";
        sb.auth.resend({ type: "signup", email: adresse, options: { emailRedirectTo: rueckkehr() } }).then(function (r) {
          if (r && r.error) { nochmal.disabled = false; nochmal.textContent = "Mail erneut senden"; meldung(fehlerText(r.error), "warn"); return; }
          // Supabase laesst nur wenige Mails je Stunde zu - nicht gleich
          // wieder anbieten.
          nochmal.textContent = "Neue Mail ist unterwegs ✓";
          kurzMeldung("Neue Bestätigungsmail geschickt. Der Link aus der alten gilt nicht mehr.", "gut");
        });
      });
      knoepfe.appendChild(nochmal);
    }
    knoepfe.appendChild(h("button", { type: "button", class: "haupt", text: "Zur Anmeldung", onclick: function () { zeigeAnmeldung("anmelden"); } }));
    wurzel.appendChild(h("div", { class: "melde karte mg-mailkarte" }, [
      h("h4", {}, [ikone("i-bell"), " " + titel]),
      h("p", {}, ["Wir haben eine E-Mail an ", h("b", { text: adresse }), " geschickt. " + text]),
      h("p", { class: "mg-einst-titel", text: "Keine Mail da?" }),
      hilfe,
      knoepfe
    ]));
  }

  function fehlerText(err) {
    var m = (err && err.message) || "";
    if (/invalid login/i.test(m)) return "E-Mail oder Passwort stimmt nicht. Falls du das Konto gerade erst angelegt hast: erst den Link in der Bestätigungsmail antippen.";
    if (/already registered|gibt es schon/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Anmelden oder „Passwort vergessen“.";
    if (/email not confirmed/i.test(m)) return "Das Konto ist noch nicht bestätigt. Bitte den Link in der E-Mail antippen (unten kannst du sie erneut anfordern).";
    // shouldCreateUser: false - die Adresse hat kein Konto
    if (/not allowed for otp|user not found/i.test(m)) return "Zu dieser Adresse gibt es kein Konto. Bitte zuerst ein Konto anlegen oder die Adresse prüfen.";
    if (/signup.*disabled|signups not allowed/i.test(m)) return "Registrierung ist beim Betreiber abgeschaltet.";
    if (/over_email_send_rate_limit|rate limit exceeded/i.test(m)) return "Zu viele E-Mails in kurzer Zeit, bitte ein paar Minuten warten.";
    if (/same password|different from the old/i.test(m)) return "Das neue Passwort muss sich vom alten unterscheiden.";
    if (/weak|pwned|leaked|easy to guess/i.test(m)) return "Das Passwort ist zu unsicher oder aus einem bekannten Datenleck. Bitte ein anderes wählen.";
    if (/password/i.test(m) && /short|least/i.test(m)) return "Das Passwort ist zu kurz.";
    if (/rate limit/i.test(m)) return "Zu viele Versuche, kurz warten.";
    // Version 2.07: wer kein Admin ist, kann mit schema.sql nichts anfangen,
    // und englische Saetze vom Server helfen niemandem
    var chef = !!(profil && profil.admin);
    if (/does not exist|schema cache/i.test(m)) return chef ? "Die Datenbank kennt eine Tabelle oder Spalte noch nicht. Bitte supabase/schema.sql einmal ganz ausführen."
      : "Dieser Teil ist auf dem Server noch nicht eingerichtet.";
    if (/failed to fetch|load failed|networkerror|network request failed|network connection was lost/i.test(m)) return "Keine Verbindung zum Server. Bitte gleich noch einmal versuchen.";
    if (/jwt/i.test(m)) return "Deine Anmeldung ist abgelaufen. Bitte die App einmal schließen und neu öffnen.";
    if (/row-level security|permission denied/i.test(m)) return "Dafür fehlt dir das Recht." + (chef ? " (" + m + ")" : "");
    if (/bad gateway|service unavailable|upstream|time-?out|timed out|internal server error|too many connections|<html/i.test(m)) return "Der Server antwortet gerade nicht. Bitte gleich noch einmal versuchen.";
    return m || "Unbekannter Fehler.";
  }
  // Hat es geklappt? Sonst sagen, woran es lag. Bis 2.06 zeichneten viele
  // Loeschknoepfe einfach neu: lehnte der Server ab, stand die Zeile
  // kommentarlos wieder da.
  function ging(r) {
    if (r && r.error) { meldung(fehlerText(r.error), "warn"); return false; }
    return true;
  }
  // Eine Seite, die nicht laden konnte, bietet immer den zweiten Versuch an
  function nichtGeladen(ziel, satz, e, nochmal) {
    leeren(ziel);
    ziel.appendChild(ctx.leerZustand(satz + (e ? " " + fehlerText(e) : ""), { label: "Noch einmal versuchen", fn: nochmal }));
  }

  // --------------------------------------------------------- Nach Login

  // Noch nicht freigeschaltet: eine Seite, die sagt, was fehlt (2.30). Bis
  // 2.29 ging es auf die Startseite, und dort gab es noch keine Daten.
  // Das Ereignis dafuer hiess "mg-wartet" wie das der Eintraege ohne Netz.
  var wartenWeg = false;
  function wartehinweis() {
    if (frei() || wartenWeg) return false;
    zeigeWarten();
    return true;
  }
  function wartenNachsehen(k) {
    if (k) k.disabled = true;
    profil = null; profilVersprechen = null;
    return ladeProfil().then(function () {
      if (frei()) { location.reload(); return; }
      if (k) { k.disabled = false; kurzMeldung("Noch nicht freigeschaltet.", ""); }
    }).catch(function (e) { if (k) { k.disabled = false; meldung("Gerade keine Antwort: " + fehlerText(e), "warn"); } });
  }
  // Zurueck aus der Mail oder einer anderen App: von selbst nachsehen
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && angezeigt === "warten" && session) wartenNachsehen(null);
  });
  function zeigeWarten() {
    angezeigt = "warten";
    leeren(wurzel);
    function schritt(fertig, titel, text) {
      return h("li", { class: fertig ? "fertig" : "offen" }, [ikone(fertig ? "i-check" : "i-clock"),
        h("span", {}, [h("b", { text: titel }), h("small", { text: text })])]);
    }
    // Nur wer schon etwas eingetragen hat (Freischaltung entzogen): fuer ein
    // neues Konto waere die Abrechnung eine leere Seite.
    var eigene = h("button", { type: "button", class: "mg-neben warte-abrechnung versteckt", text: "Meine Abrechnung ansehen", onclick: function () {
      wartenWeg = true; reiter = "abrechnung"; nachLogin(); window.scrollTo(0, 0);
    } });
    if (fn("abrechnung")) sb.from("einsaetze").select("kennung").eq("user_id", session.user.id).limit(1).then(function (r) {
      if (r.data && r.data.length) eigene.classList.remove("versteckt");
    }).catch(function () {});
    wurzel.appendChild(h("div", { class: "anmelde-kopf" }, [
      h("img", { class: "anmelde-logo", src: "logo-256.png", alt: "", width: "88", height: "88" }),
      h("h2", { text: "Fast geschafft" }),
      h("p", { text: "Es fehlt nur noch die Freischaltung." })
    ]));
    wurzel.appendChild(h("div", { class: "melde karte" }, [
      h("ul", { class: "warte-schritte" }, [
        schritt(true, "Konto angelegt", (profil && profil.name ? anzeigeName(profil.name, profil.slug) : "") || (session.user && session.user.email) || ""),
        schritt(true, "E-Mail bestätigt", "Du bist angemeldet."),
        schritt(false, "Freischaltung", "Das macht der Betreiber von Hand. Danach siehst du Spielplan, Kollegen und alles Weitere.")
      ]),
      h("button", { type: "button", class: "mg-haupt", text: "Nachsehen", onclick: function () { wartenNachsehen(this); } }),
      eigene
    ]));
    wurzel.appendChild(h("p", { class: "meta warte-ab" }, [h("button", { type: "button", class: "textknopf", text: "Abmelden", onclick: abmelden })]));
  }
  function nachLogin() {
    angezeigt = "bereich";
    leeren(wurzel);
    wurzel.appendChild(skelett(3));
    // Vor allem anderen: zahlt dieses Konto? Davon haengt ab, ob es
    // ueberhaupt etwas zu sehen gibt.
    return aboLaden().catch(function () { return null; }).then(function () { return ladeProfil(); })
      .then(function () {
        // Bei der Registrierung gewaehlter Name: einmal ins Profil schreiben
        var wunsch = ctx.lesen ? ctx.lesen("wunsch-slug") : null;
        if (wunsch && !(profil && profil.slug)) {
          var person = ctx.personMit(wunsch);
          // Der Name kommt aus der Auswahl bei der Registrierung; die
          // Personenliste in den Daten ist fuer ein frisches Konto leer,
          // weil der Tresor noch zu ist.
          var gemerkt = ctx.lesen ? ctx.lesen("wunsch-name") : null;
          return speichern(sb.from("profile").upsert({ id: session.user.id, slug: wunsch,
              name: (person && person.name) || gemerkt || wunsch, email: session.user.email || null }))
            .then(function () {
              if (ctx.schreiben) { ctx.schreiben("wunsch-slug", null); ctx.schreiben("wunsch-name", null); }
              profil = profil || {};
              profil.id = session.user.id; profil.slug = wunsch; profil.name = person ? person.name : wunsch;
              document.dispatchEvent(new CustomEvent("mg-profil", { detail: { slug: profil.slug, name: profil.name } }));
              document.dispatchEvent(new CustomEvent("mg-neu-konto", { detail: { slug: profil.slug } }));
              if (wartehinweis()) return null;
              return ladeEinsaetze().then(function () { rahmen(); zeigeReiter(reiter); });
            });
        }
        // Obmaenner haben keinen Namen in der Einteilung - fuer sie ist
        // das Profil vollstaendig, auch ohne.
        if (profil && profil.obmann) {
          document.dispatchEvent(new CustomEvent("mg-profil", { detail: { obmann: true, name: profil.name || null, einstellungen: profil.einstellungen || null } }));
          if (wartehinweis()) return null;
          return ladeEinsaetze().then(function () { rahmen(); zeigeReiter(reiter); });
        }
        if (!profil || !profil.slug) return zeigeEinrichtung();
        document.dispatchEvent(new CustomEvent("mg-profil", { detail: { slug: profil.slug, name: profil.name, einstellungen: profil.einstellungen || null } }));
        if (wartehinweis()) return null;
        return ladeEinsaetze().then(function () { rahmen(); zeigeReiter(reiter); });
      })
      // Hier landet auch, wenn nur die Einsaetze nicht kamen. Bis 2.06 stand
      // dann "Profil konnte nicht geladen werden", ohne einen Weg weiter.
      .catch(function (e) {
        nichtGeladen(wurzel, "Deine Daten ließen sich gerade nicht laden.", e, function () {
          leeren(wurzel); wurzel.appendChild(skelett(3)); nachLogin();
        });
      });
  }

  function hoechstens(ms, p) {
    return Promise.race([Promise.resolve(p).catch(function () {}), new Promise(function (ok) { setTimeout(ok, ms); })]);
  }
  // Sonst stuenden die Spiele weiter auf dem Sperrbildschirm. Braucht noch die
  // Sitzung; unsubscribe() wirkt auch, wenn der Server nicht antwortet.
  function pushHierAus() {
    if (!navigator.serviceWorker || !("PushManager" in window)) return Promise.resolve();
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (abo) {
      if (!abo) return null;
      return hoechstens(2500, sb.from("push_abos").delete().eq("endpoint", abo.endpoint)).then(function () { return abo.unsubscribe(); });
    });
  }
  function abmelden() {
    hoechstens(5000, nachreichen()).then(function () { return hoechstens(4000, pushHierAus()); }).then(function () {
      // Vorher: signOut() meldet "abgemeldet", und die Seite laedt sofort neu
      return geraetLeeren(false).then(function () { return hoechstens(5000, sb.auth.signOut()); });
    }).then(function () {
      session = null; profil = null; profilVersprechen = null; einsaetze = {};
      // Ohne Netz behaelt Supabase die Sitzung: dann geht sie hier weg
      var blieb = false;
      try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token/.test(k)) { blieb = true; localStorage.removeItem(k); } }); } catch (e) {}
      return geraetLeeren(false).then(function () { if (blieb) location.reload(); else if (wurzel) zeigeAnmeldung(); });
    });
  }

  // Schluessel fuer die verschluesselten Dateien in docs/. Die Tabelle
  // "tresor" liest nur, wer freigeschaltet ist - die Regeln stehen in
  // supabase/schema.sql, nicht hier.
  // Das Noetigste ueber das eigene Konto, ohne den Mitgliederbereich zu
  // oeffnen: die App braucht es schon beim Start, um zu wissen, ob sie
  // nach einem Namen fragen muss.
  function kontoKurz() {
    return bereit().then(function () {
      if (!sb || !session) return null;
      return ladeProfil().then(function () {
        return profil ? { slug: profil.slug || null, name: profil.name || null, obmann: !!profil.obmann,
                          freigeschaltet: frei(), admin: !!profil.admin,
                          einstellungen: profil.einstellungen || null } : null;
      });
    }).catch(function () { return null; });
  }

  // Der eigene Zugang fuer die REST-Aufrufe in app.js. Seit Schema v38
  // sind Korrekturen und manuelle Spiele nur noch fuer Freigeschaltete
  // lesbar - mit dem anon-Schluessel kaeme nichts mehr zurueck.
  function zugang() {
    return bereit().then(function () {
      return (session && session.access_token) || null;
    }).catch(function () { return null; });
  }

  // Fehlerberichte (v65): nur einfuegen, lesen darf sie allein der Betreiber
  function fehlerMelden(liste) {
    if (!sb || !session || !liste || !liste.length) return Promise.resolve(false);
    var zeilen = liste.map(function (f) {
      return Object.assign({ user_id: session.user.id, slug: (profil && profil.slug) || null }, f);
    });
    return Promise.resolve(sb.from("app_fehler").insert(zeilen)).then(function (r) { return !(r && r.error); }, function () { return false; });
  }
  // "Bin unterwegs" / "Bin da" (v65)
  function spielStatusLaden(kennung) {
    return bereit().then(function () {
      if (!sb || !session) return [];
      return sb.from("spiel_status").select("slug,name,status,zeit").eq("kennung", kennung)
        .then(function (r) { return (r && !r.error && r.data) || []; });
    }).catch(function () { return []; });
  }
  function spielStatusSetzen(spiel, status) {
    return ladeProfil().then(function () {
      if (!sb || !session || !profil) return false;
      var gespann = ((spiel.gespann || spiel.besetzung || []).map(function (g) { return g.slug; }).filter(Boolean));
      if (gespann.indexOf(profil.slug) < 0) gespann.push(profil.slug);
      return speichern(sb.from("spiel_status").upsert({
        kennung: spiel.id || (spiel.beginn + "|" + spiel.paarung), user_id: session.user.id, slug: profil.slug,
        name: profil.name || profil.slug, status: status, gespann: gespann, zeit: new Date().toISOString(), gemeldet: false
      }, { onConflict: "kennung,user_id" })).then(function (r) {
        if (r && r.error) {
          meldung(fehlerText(r.error) + (/spiel_status/.test(r.error.message || "") ? ", schema.sql (v65) ausführen." : ""), "warn");
          return false;
        }
        return true;
      });
    }).catch(function () { return false; });
  }
  // "Gesehen" (v82): wem die App eine Aenderung schon gezeigt hat. null
  // heisst "weiss ich nicht" (Tabelle fehlt, offline) - dann zeigt die
  // Spielseite nichts, statt allen ein "noch nicht" anzuhaengen.
  function gesehenLaden(kennung, als) {
    return ladeProfil().then(function () {
      if (!sb || !session || !profil || als !== profil.slug) return null;
      return sb.from("spiel_gesehen").select("slug,stand,gesehen_am").eq("kennung", kennung)
        .then(function (r) {
          if (r && r.error && tabelleFehlt(r.error)) spalteFehlt("spiel_gesehen", 82, "„Gesehen“ im Gespann nach einer Verlegung");
          return r && !r.error ? (r.data || []) : null;
        });
    }).catch(function () { return null; });
  }
  // eintraege: [{ kennung, gespann: [slug], stand }]. "als" ist die Person,
  // deren Plan die App gerade zeigt: sieht der Betreiber die App als ein
  // Kollege an, hat der Kollege nichts gesehen. Still - ein Vermerk, der
  // nicht durchgeht, wird beim naechsten Ansehen nachgeholt.
  function gesehenMelden(eintraege, als) {
    return ladeProfil().then(function () {
      if (!sb || !session || !profil || !profil.slug || !(eintraege || []).length) return false;
      if (als !== profil.slug) return false;
      return Promise.resolve(sb.from("spiel_gesehen").upsert(eintraege.map(function (e) {
        var gespann = (e.gespann || []).filter(Boolean);
        if (gespann.indexOf(profil.slug) < 0) gespann = gespann.concat([profil.slug]);
        return { kennung: e.kennung, user_id: session.user.id, slug: profil.slug, gespann: gespann,
                 stand: e.stand, gesehen_am: new Date().toISOString() };
      }), { onConflict: "kennung,user_id" })).then(function (r) { return !(r && r.error); });
    }).catch(function () { return false; });
  }
  // Statistik je Person (v64). Die Zugriffsregel gibt jedem nur die
  // eigene Zeile, dem Betreiber und dem Obmann mit dem Recht "archiv" alle
  // (v87).
  function statistikLaden() {
    return bereit().then(function () {
      if (!sb || !session) return null;
      return sb.from("statistik_person").select("slug,daten").then(function (r) {
        if (!r || r.error) return null;
        var m = {};
        (r.data || []).forEach(function (z) { if (z.slug && z.daten) m[z.slug] = z.daten; });
        return m;
      });
    }).catch(function () { return null; });
  }
  // Der zweite Schluessel - fuer archiv.json und die Saisondateien, also
  // die Spiele aller Kollegen. Nur mit dem Recht "archiv" lesbar (v64).
  function tresorArchivSchluessel() {
    return bereit().then(function () {
      if (!sb || !session) return null;
      return sb.from("tresor_archiv").select("schluessel").eq("id", 1).limit(1)
        .then(function (r) { return (r && r.data && r.data[0] && r.data[0].schluessel) || null; });
    }).catch(function () { return null; });
  }
  function tresorSchluessel() {
    return bereit().then(function () {
      if (!sb || !session) return null;
      return sb.from("tresor").select("schluessel").eq("id", 1).limit(1)
        .then(function (r) { return (r.data && r.data[0] && r.data[0].schluessel) || null; })
        .catch(function () { return null; });
    }).catch(function () { return null; });
  }

  // Kopf mit Name und Unterreitern; der Inhalt darunter wechselt.
  function rahmen() {
    leeren(wurzel);
    var initialen = (function (n) { var t = (n || "?").split(","); return (((t[1] || "").trim()[0] || "") + ((t[0] || "").trim()[0] || "")).toUpperCase() || "?"; })(profil.name);
    // Name, Bild und Konto standen auf jedem Reiter noch einmal - oben
    // rechts im Kopf stehen sie ohnehin, und der Avatar dort fuehrt zum
    // Profil. Den Seitennamen traegt der App-Kopf (siehe KOPFTITEL in
    // app.js), "Abmelden" steht auf der Profilseite - es war der
    // einzige Weg hinaus und haette sonst gefehlt.
    if (!frei()) wurzel.appendChild(h("div", { class: "hinweis warn" }, [ikone("i-lock"),
        h("span", { text: "Noch nicht freigeschaltet." }),
        h("button", { type: "button", class: "textknopf", text: "Zurück", onclick: function () { wartenWeg = false; inhalt = null; zeigeWarten(); } })]));
    // Version 2.27: die Reiterzeile ist weg. Sie wiederholte nur den Titel,
    // alles darin steht unten in der Leiste oder unter "Mehr".
    verfuegbareReiter = ["abrechnung", "info", "tausch", "frei", "notizen", "kollegen"]
      .filter(function (t) { return !REITER_FUNKTION[t] || fn(REITER_FUNKTION[t]); });
    inhalt = h("div", { class: "mg-inhalt" });
    wurzel.appendChild(inhalt);
    zaehler();   // meldet die Zahlen an die Leiste unten
  }

  // Fassung 368: Profil und "Rechnung schreiben" sind eine Seite fuer sich,
  // der Pfeil im Kopf fuehrt zurueck. Die Reiter daneben sagten dort nichts.
  function reiterZeigen(an) { if (wurzel) wurzel.classList.toggle("ohne-reiter", !an); }
  function zeigeReiter(name) {
    // Aus den Einstellungen gerufen, bevor es den Mitgliederbereich gibt:
    // dorthin gehen statt in eine Huelle zeichnen, die noch fehlt
    if (!inhalt && !wurzel) { location.hash = "#mitglieder/" + name; return; }
    reiter = name;
    if (!inhalt) rahmen();
    blattAllein(null);
    // Adresse mitfuehren, damit Zurueck und die Leiste unten stimmen
    // Die Spielmappe hat eine Unteradresse je Spiel (#mitglieder/notizen/<kennung>) - die bleibt stehen
    try { if (location.hash.indexOf("#mitglieder") === 0 && location.hash !== "#mitglieder/" + name && location.hash.indexOf("#mitglieder/" + name + "/") !== 0) history.replaceState(history.state, "", "#mitglieder/" + name); } catch (e) {}
    document.dispatchEvent(new CustomEvent("mg-reiter", { detail: { reiter: name } }));
    leeren(inhalt);
    // Nach dem Wechsel oben anfangen - sonst landet man mitten im neuen Reiter
    if (window.scrollY > 260) window.scrollTo({ top: 0, behavior: "smooth" });
    if (REITER_FUNKTION[name] && !fn(REITER_FUNKTION[name])) {
      inhalt.appendChild(h("p", { class: "leer", text: "Diese Funktion ist zurzeit abgeschaltet." + (istAdminAn() ? " Einschalten: Admin → Funktionen." : "") }));
      return;
    }
    if ((name === "tausch" || name === "frei" || name === "info" || name === "kollegen") && !frei()) {
      inhalt.appendChild(h("p", { class: "leer", text: "Erst nach der Freischaltung durch den Betreiber." }));
      return;
    }
    // Greift die Abo-Pflicht, liefert die Datenbank schlicht nichts mehr -
    // ohne Erklaerung saehe das nach einem Fehler aus.
    if (name !== "konto" && aboStand && aboStand.pflicht && !aboStand.bezahlt && !(profil && profil.admin)) {
      aboSperre();
      return;
    }
    if (name !== "abrechnung") { auswahlModus = false; auswahl = {}; var al = document.querySelector(".mg-auswahlleiste"); if (al) al.remove(); }
    if (name === "abrechnung") zeigeAbrechnung();
    else if (name === "tausch") zeigeTausch();
    else if (name === "frei") zeigeVerfuegbarkeit();
    else if (name === "notizen") zeigeNotizen();
    else if (name === "info") zeigeInfo();
    else if (name === "kollegen") zeigeTelefonbuch();
    else if (name === "melden") zeigeMelden();
    else if (name === "profil") zeigeEinrichtung(true);
    else if (name === "admin" && darfBereich()) zeigeAdmin();
    else if (name === "konto") zeigeKonto();
    else if (verfuegbareReiter.length && verfuegbareReiter[0] !== name) zeigeReiter(verfuegbareReiter[0]);
    else zeigeKonto();
  }

  // --------------------------------------------------------- Einrichtung

  // ---- Adressfeld mit Vorschlagsliste
  //
  // Tippen, aus der Liste waehlen - so stimmen Strasse, Hausnummer, PLZ und
  // Ort immer, und die Koordinaten fuer die Streckenberechnung kommen
  // gleich mit. Gefragt wird Nominatim (OpenStreetMap), derselbe Dienst wie
  // bisher; abgeschickt wird erst nach einer halben Sekunde Ruhe und ab
  // fuenf Zeichen, damit nicht bei jedem Tastendruck eine Anfrage rausgeht.
  function adressTeile(t) {
    var a = t.address || {};
    var ort = a.city || a.town || a.village || a.hamlet || a.municipality || a.suburb || "";
    var strasse = [a.road || a.pedestrian || a.footway || "", a.house_number || ""].filter(Boolean).join(" ");
    var plzOrt = [a.postcode || "", ort].filter(Boolean).join(" ");
    if (!strasse && t.name) strasse = t.name;
    return { strasse: strasse.trim(), plz_ort: plzOrt.trim(), hausnummer: a.house_number || "",
             ganz: [strasse.trim(), plzOrt.trim()].filter(Boolean).join(", "),
             lat: parseFloat(t.lat), lon: parseFloat(t.lon) };
  }
  // Eine Hausnummer aus dem Getippten holen: ein bis vier Ziffern mit
  // optionalem Buchstaben - eine Postleitzahl (fuenf Ziffern) faellt raus.
  function hausnummerAus(text) {
    var m = String(text || "").match(/(?:^|[\s,])(\d{1,4}\s?[a-zA-Z]?)(?=[\s,]|$)/);
    return m ? m[1].replace(/\s+/g, "") : "";
  }
  function adressFeld(werte) {
    werte = werte || {};
    var feld = h("input", { type: "text", value: werte.wert || "", autocomplete: "off", enterkeyhint: "search",
      placeholder: werte.platzhalter || "z. B. Musterstr. 1, 45127 Essen" });
    feld.setAttribute("autocorrect", "off"); feld.setAttribute("spellcheck", "false");
    var liste = h("div", { class: "adress-liste versteckt" });
    var hinweis = h("p", { class: "meta adress-hinweis", text: werte.wert ? "übernommen ✓" : "" });
    var stand = { lat: werte.lat != null ? werte.lat : null, lon: werte.lon != null ? werte.lon : null,
                  gewaehlt: werte.lat != null, teile: null, start: werte.wert || "" };
    var timer = null, letzte = null;

    function schliessen() { liste.classList.add("versteckt"); leeren(liste); }
    function waehlen(t) {
      var teil = adressTeile(t);
      var eigene = hausnummerAus(feld.value);
      var ausEingabe = false;
      if (!teil.hausnummer && eigene) {
        teil.hausnummer = eigene; ausEingabe = true;
        teil.strasse = (teil.strasse + " " + eigene).trim();
        teil.ganz = [teil.strasse, teil.plz_ort].filter(Boolean).join(", ");
      }
      feld.value = teil.ganz;
      stand.lat = teil.lat; stand.lon = teil.lon; stand.gewaehlt = true; stand.teile = teil;
      hinweis.className = teil.hausnummer ? "meta adress-hinweis" : "achtung adress-hinweis";
      hinweis.textContent = !teil.hausnummer
        ? "Es fehlt die Hausnummer. Bitte mit Hausnummer eingeben und noch einmal wählen."
        : ausEingabe ? "Übernommen ✓ PLZ und Ort aus der Karte, Hausnummer aus deiner Eingabe."
                     : "Übernommen ✓";
      schliessen();
      if (werte.gewaehlt) werte.gewaehlt(teil);
    }
    function zeigen(treffer) {
      leeren(liste);
      if (!treffer.length) {
        liste.appendChild(h("div", { class: "adress-leer", text: "Nichts gefunden. Bitte Straße, Hausnummer und Ort eingeben." }));
        liste.classList.remove("versteckt");
        return;
      }
      // Nominatim liefert lange Strassen in mehreren Stuecken - einmal reicht
      var gesehen = {};
      treffer = treffer.filter(function (t) {
        var k = adressTeile(t).ganz || t.display_name;
        if (gesehen[k]) return false;
        gesehen[k] = 1; return true;
      });
      treffer.forEach(function (t) {
        var teil = adressTeile(t);
        var e = h("button", { type: "button", class: "adress-vorschlag", onclick: function () { waehlen(t); } }, [
          h("b", { text: teil.strasse || t.display_name.split(",")[0] }),
          h("small", { text: teil.plz_ort || t.display_name.split(",").slice(1, 4).join(",").trim() })
        ]);
        liste.appendChild(e);
      });
      liste.classList.remove("versteckt");
    }
    function suchen() {
      var q = feld.value.trim();
      if (q.length < 5) { schliessen(); return; }
      if (q === letzte) return;
      letzte = q;
      hinweis.className = "meta adress-hinweis"; hinweis.textContent = "suche …";
      fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6"
            + "&accept-language=de&countrycodes=de,nl,be&q=" + encodeURIComponent(q))
        .then(function (r) { return r.json(); })
        .then(function (t) {
          hinweis.textContent = stand.gewaehlt ? "übernommen ✓" : "aus der Liste wählen";
          zeigen(t || []);
        })
        .catch(function () { hinweis.textContent = "Adresssuche gerade nicht erreichbar, bitte später noch einmal."; });
    }

    feld.addEventListener("input", function () {
      stand.gewaehlt = false; stand.lat = stand.lon = null;
      hinweis.className = "meta adress-hinweis";
      hinweis.textContent = feld.value.trim().length < 5 ? "" : "…";
      clearTimeout(timer); timer = setTimeout(suchen, 500);
    });
    // Daneben getippt schliesst die Liste. Ohne das hier kam sie fuer
    // denselben Text nie wieder, und die Adresse blieb ungespeichert (2.26)
    function wiederSuchen() {
      if (!stand.gewaehlt && feld.value.trim() !== stand.start && liste.classList.contains("versteckt")) { letzte = null; suchen(); }
    }
    feld.addEventListener("focus", wiederSuchen);
    feld.addEventListener("click", wiederSuchen);
    feld.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { schliessen(); return; }
      if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); letzte = null; suchen(); return; }
      if (e.key !== "ArrowDown") return;
      var erst = liste.querySelector(".adress-vorschlag");
      if (erst) { e.preventDefault(); erst.focus(); }
    });
    liste.addEventListener("keydown", function (e) {
      var knoepfe = Array.prototype.slice.call(liste.querySelectorAll(".adress-vorschlag"));
      var i = knoepfe.indexOf(document.activeElement);
      if (e.key === "ArrowDown" && i < knoepfe.length - 1) { e.preventDefault(); knoepfe[i + 1].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? knoepfe[i - 1] : feld).focus(); }
      else if (e.key === "Escape") { schliessen(); feld.focus(); }
    });
    // Tippt jemand daneben, geht die Liste zu. Der Horcher raeumt sich
    // selbst ab, sobald das Feld nicht mehr auf der Seite steht.
    function daneben(e) {
      if (!box.isConnected) { document.removeEventListener("click", daneben); return; }
      if (!liste.classList.contains("versteckt") && !box.contains(e.target)) schliessen();
    }
    document.addEventListener("click", daneben);
    // Fassung 341: wer gerade zuhause ist, muss nichts tippen. Der Standort
    // geht wie eine getippte Adresse an Nominatim, nur rueckwaerts.
    var standortKnopf = werte.standort && navigator.geolocation ? h("button", { type: "button", class: "textknopf standort-knopf",
      onclick: function () {
        hinweis.className = "meta adress-hinweis"; hinweis.textContent = "Standort wird bestimmt …";
        navigator.geolocation.getCurrentPosition(function (pos) {
          fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=de"
                + "&lat=" + pos.coords.latitude + "&lon=" + pos.coords.longitude)
            .then(function (r) { return r.json(); })
            .then(function (t) {
              if (!t || !t.address) throw new Error("leer");
              feld.value = "";
              waehlen(t);
            })
            .catch(function () { hinweis.className = "achtung adress-hinweis"; hinweis.textContent = "Zu diesem Standort keine Adresse gefunden. Bitte von Hand eingeben."; });
        }, function (err) {
          hinweis.className = "achtung adress-hinweis";
          hinweis.textContent = err && err.code === 1 ? "Standort nicht freigegeben. Bitte die Adresse eintippen."
            : "Standort gerade nicht bestimmbar. Bitte die Adresse eintippen.";
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
      } }, [ikone("i-pin"), " Bin zuhause, Standort nehmen"]) : null;
    var box = h("div", { class: "adress-feld" }, [feld, standortKnopf, liste, hinweis]);
    return { box: box, feld: feld, stand: stand,
             // "gueltig" ist, was aus der Liste kam - oder unveraendert von frueher
             gueltig: function () { return stand.gewaehlt || (feld.value.trim() && feld.value.trim() === stand.start); },
             leer: function () { return !feld.value.trim(); } };
  }

  // Getippt, aber noch nicht gespeichert (Profil, seit 2.26): "change" kommt
  // erst, wenn man das Feld verlaesst. Die Zurueck-Geste und das Wegwischen
  // der App verlassen es nicht.
  var profilOffen = null;
  function profilNachholen() { var f = profilOffen; profilOffen = null; if (f) f(); }
  window.addEventListener("hashchange", profilNachholen);
  document.addEventListener("visibilitychange", function () { if (document.hidden) profilNachholen(); });

  function zeigeEinrichtung(zurueck) {
    var seite = zurueck === "seite";
    var ziel = seite ? kontoZiel : zurueck && inhalt ? inhalt : wurzel;
    leeren(ziel);
    var p = profil || {};
    var kmStd = (gebuehren && gebuehren.kilometer) || {};
    var auswahl = h("select", { class: "mg-select" }, [h("option", { value: "", text: "bitte wählen" })]);
    personenNamen().then(function (liste) {
      var soll = p.slug || (ctx.lesen && ctx.lesen("wunsch-slug")) || ctx.slug || nameFinden(liste, p.name);
      liste.forEach(function (x) {
        // Vergebene Namen gar nicht anbieten: profile_slug_eindeutig (v32)
        // weist sie ab, und die Fehlermeldung hinterher hilft keinem.
        if (x.vergeben && x.slug !== soll) return;
        var o = h("option", { value: x.slug, text: x.name });
        if (soll === x.slug) o.selected = true;
        auswahl.appendChild(o);
      });
    });
    // Der Name wird einmal bei der Registrierung gewaehlt. Danach gehoert
    // er zum Konto - sonst stimmen Abrechnung und Statistik nicht mehr.
    // Die Datenbank haelt das ebenfalls fest (profil_schutz, Schema v32).
    var fest = !!(p.slug && !p.admin);
    // Obmaenner pfeifen nicht selbst - von ihnen verlangt die App keinen Namen
    var istObmann = !!p.obmann;
    // Seit 2.26 speichert jedes Feld selbst. Nur beim Einrichten gibt es noch
    // einen Knopf: dort gehoert erst der Name zum Konto.
    var selbst = zurueck === true && !!(p.slug || istObmann), uid = session.user.id;
    var adresse = adressFeld({ wert: p.heimat || "", lat: p.heimat_lat, lon: p.heimat_lon, standort: true,
      gewaehlt: function () { if (selbst) adresseFertig(); } });
    var heimat = adresse.feld;
    var teilen = h("input", { type: "checkbox" });
    // Beim Speichern wird geloescht, was nicht angehakt ist. Bis 2.09 nahm
    // ein Funkloch beim Oeffnen so den geteilten Wohnort mit: das Kaestchen
    // war leer, weil niemand geantwortet hatte. Wer es selbst antippt, meint es.
    var teilenBekannt = false, kontaktBekannt = false;
    // Was zuletzt in der Datenbank stand, um nur Geaendertes zu schreiben
    var teilenAlt = null, kontaktAlt = "null", slugNeu = null, kette = Promise.resolve();
    teilen.addEventListener("change", function () { teilenBekannt = true; });
    sb.from("wohnorte").select("user_id").eq("user_id", session.user.id).maybeSingle().then(function (r) {
      if (r.error || teilenBekannt) return;
      teilenBekannt = true; teilen.checked = teilenAlt = !!r.data; werteNeu();
    }).catch(function () {});
    // Nummer und Anschrift fuer die Kollegen stehen in derselben Maske -
    // sonst pflegt man dieselbe Adresse an zwei Stellen.
    var telefon = h("input", { type: "tel", placeholder: "z. B. 0171 2345678", autocomplete: "tel" });
    var telHinweis = h("input", { type: "text", placeholder: "Hinweis, etwa „lieber WhatsApp“", maxlength: "80" });
    var bildZeigen = h("input", { type: "checkbox" });
    var telefonZeigen = h("input", { type: "checkbox" });
    var telOhne = h("small", { class: "feld-hinweis achtung", style: "display:none", text: "Ohne den Haken wird die Nummer nicht gespeichert." });
    var adresseZeigen = h("input", { type: "checkbox" });
    var rufname = h("input", { type: "text", placeholder: "z. B. Alex", maxlength: "30", value: p.rufname || "" });

    // Bild: liegt im eigenen Profil, die Kollegen sehen es nur mit Haken
    var bildStand = p.bild || null;
    var bildVorschau = bildZeichen(p.name || "", null, bildStand, "avatar-gross");
    var bildWahl = h("input", { type: "file", accept: "image/*", class: "versteckt" });
    var bildKnopf = h("button", { type: "button", class: "textknopf", text: bildStand ? "Bild ändern" : "Bild wählen", onclick: function () { bildWahl.click(); } });
    var bildWeg = h("button", { type: "button", class: "textknopf", text: "Bild entfernen",
      style: bildStand ? "" : "display:none" });
    function bildSetzen(url) {
      bildStand = url || null;
      if (!selbst && ctx.wacheMerken) ctx.wacheMerken(form);
      bildKnopf.textContent = url ? "Bild ändern" : "Bild wählen";
      bildVorschau.style.backgroundImage = url ? "url(" + url + ")" : "";
      bildVorschau.classList.toggle("mit-bild", !!url);
      bildVorschau.textContent = url ? "" : initialenVon(p.name || (auswahl.options[auswahl.selectedIndex] || {}).text || "");
      bildWeg.style.display = url ? "" : "none";
      bildZeigen.disabled = !url;
      if (!url) bildZeigen.checked = false;
      vorschauNeu();
    }
    bildWahl.addEventListener("change", function () {
      var f = bildWahl.files && bildWahl.files[0];
      if (!f) return;
      profilbildVerkleinern(f).then(function (url) {
        if (selbst) {
          bildSetzen(url);
          // Es gilt sofort - also fragen, bevor es jemand anders sieht
          if (bildZeigen.checked || istObmann || !kontaktBekannt) { jetztSichern(); return; }
          ctx.nachfrage({ titel: "Bild den Kollegen zeigen?", text: "Sonst siehst nur du es. Ändern kannst du das unter „Was Kollegen sehen“.", ja: "Zeigen", nein: "Nur für mich" })
            .then(function (ja) { bildZeigen.checked = !!ja; vorschauNeu(); jetztSichern(); });
          return;
        }
        bildSetzen(url); bildZeigen.checked = true; vorschauNeu();
        kurzMeldung("Bild übernommen, jetzt noch speichern.", "gut");
      }).catch(function (e) { meldung(e.message || "Bild konnte nicht gelesen werden.", "warn"); });
      bildWahl.value = "";
    });
    bildWeg.addEventListener("click", function () {
      if (!selbst) { bildSetzen(null); return; }
      ctx.nachfrage({ titel: "Bild entfernen?", text: "Auch die Kollegen sehen es dann nicht mehr." }).then(function (ja) { if (ja) { bildSetzen(null); jetztSichern(); } });
    });

    // "So sehen dich die Kollegen" - damit die Schalter nicht geraten werden
    var vorschau = h("div", { class: "telefon-liste profil-vorschau" });
    var sichtbarZeile = null, teilenZeile = null, kmZeile = null, obmannZeile = null, rdZeile = null;
    function vorschauNeu() {
      leeren(vorschau);
      var zeigtBild = bildZeigen.checked && bildStand;
      var zeigtTel = telefonZeigen.checked && telefon.value.trim();
      var zeigtAdr = adresseZeigen.checked && heimat.value.trim();
      telOhne.style.display = telefon.value.trim() && !telefonZeigen.checked ? "" : "none";
      if (sichtbarZeile) sichtbarZeile._wert.textContent = "Name" + (zeigtBild ? ", Bild" : "") + (zeigtTel ? ", Nummer" : "") + (zeigtAdr ? ", Anschrift" : "");
      if (!zeigtBild && !zeigtTel && !zeigtAdr) {
        vorschau.appendChild(h("p", { class: "meta", style: "margin:0",
          text: "Die Kollegen sehen von dir nur deinen Namen aus der Einteilung." }));
        return;
      }
      vorschau.appendChild(telefonZeile({
        slug: fest ? p.slug : auswahl.value,
        name: fest ? (p.name || "Du") : ((auswahl.options[auswahl.selectedIndex] || {}).text || p.name || "Du"),
        rufname: rufname.value.trim() || null,
        bild: zeigtBild ? bildStand : null,
        telefon: zeigtTel ? telefon.value.trim() : "",
        anschrift: zeigtAdr ? heimat.value.trim() : "",
        hinweis: zeigtTel ? telHinweis.value.trim() : "", eigen: true
      }));
    }
    [bildZeigen, telefonZeigen, adresseZeigen].forEach(function (s) { s.addEventListener("change", vorschauNeu); });
    [rufname, telefon, telHinweis].forEach(function (f) { f.addEventListener("input", vorschauNeu); });

    var kontaktStand = null;
    speichern(sb.from("kontakte").select("*").eq("user_id", session.user.id).maybeSingle()).then(function (r) {
      kontaktBekannt = !!r && !r.error;
      kontaktStand = (r && r.data) || null;
      bildZeigen.disabled = !bildStand;
      // Vorher antippen hiesse: der geladene Stand ueberschreibt es gleich wieder
      if (selbst) {
        if (!kontaktBekannt) { bildZeigen.disabled = true; if (!istObmann) meldung("Nummer und Freigaben ließen sich nicht laden und bleiben, wie sie sind. Bitte das Profil noch einmal öffnen.", "warn"); }
        else [telefon, telHinweis, telefonZeigen, adresseZeigen].forEach(function (f) { f.disabled = false; });
        kontaktAlt = kontaktText(kontaktStand);
      }
      if (!kontaktStand) { vorschauNeu(); return; }
      telefon.value = kontaktStand.telefon || "";
      telHinweis.value = kontaktStand.hinweis || "";
      adresseZeigen.checked = !!kontaktStand.anschrift;
      telefonZeigen.checked = !!kontaktStand.telefon;
      bildZeigen.checked = !!kontaktStand.bild;
      if (!rufname.value) rufname.value = kontaktStand.rufname || "";
      vorschauNeu();
    });
    var modell = h("select", { class: "mg-select" }, [
      h("option", { value: "einfach", text: "Entfernungspauschale, einfache Strecke, volle km" }),
      h("option", { value: "hinrueck", text: "Reisekosten, gefahrene km, hin und zurück" })
    ]);
    modell.value = p.km_modell || "einfach";
    var satzEinfach = h("input", { type: "text", inputmode: "decimal",
      value: satzText(p.satz_einfach != null ? p.satz_einfach : (kmStd.satz_einfach || 0.38)) });
    var obmann = h("input", { type: "email", placeholder: "obmann@…", value: p.obmann_email || "", autocomplete: "off" });
    var satzHinrueck = h("input", { type: "text", inputmode: "decimal",
      value: satzText(p.satz_hinrueck != null ? p.satz_hinrueck : (kmStd.satz_hinrueck || 0.30)) });

    // Was rechts in den Zeilen unter "Weiteres" steht
    function werteNeu() {
      if (teilenZeile) teilenZeile._wert.textContent = teilen.checked ? "an" : "aus";
      if (kmZeile) kmZeile._wert.textContent = satzText(zahl((modell.value === "einfach" ? satzEinfach : satzHinrueck).value) || 0) + " € je km";
      if (obmannZeile) {
        obmannZeile._wert.textContent = obmann.value.trim() || "fehlt";
        obmannZeile._wert.classList.toggle("achtung", !obmann.value.trim());
      }
    }
    [teilen, modell, satzEinfach, satzHinrueck, obmann].forEach(function (f) { f.addEventListener("input", werteNeu); f.addEventListener("change", werteNeu); });

    // Wohnort fuer Fahrgemeinschaften: nur Ort und Lage auf ~1 km gerundet
    function wohnortSichern(z) {
      var weg = !(teilen.checked && z.heimat_lat != null && z.heimat_lon != null);
      var ort = (String(z.heimat || "").split(",").pop() || "").replace(/\d{5}/, "").trim() || null;
      return Promise.resolve(weg ? sb.from("wohnorte").delete().eq("user_id", uid)
        : sb.from("wohnorte").upsert({ user_id: uid, slug: z.slug, ort: ort, lat: Math.round(z.heimat_lat * 100) / 100, lon: Math.round(z.heimat_lon * 100) / 100,
                                       geaendert: new Date().toISOString() }, { onConflict: "user_id" })).then(function (r) { if (r && r.error) throw r.error; })
        // Stillschweigen hiess: Teilen ausgeschaltet, Wohnort weiter in der Karte
        .catch(function (e) { throw new Error(weg ? "Der geteilte Wohnort konnte nicht entfernt werden: " + fehlerText(e)
          : fehlerText(e) + (/wohnorte/.test(e.message || "") ? ", schema.sql (v15) ausführen." : "")); });
    }
    // Nummer und Anschrift fuer die Kollegen: eine Zeile, null heisst keine.
    // Ohne Namen steht man in keiner Kollegenliste - und die Tabelle verlangt
    // einen. Fuer Obmaenner faellt der Eintrag also weg.
    function kontaktZeile(z) {
      var nr = telefon.value.trim(), zeigtBild = bildZeigen.checked && bildStand, zeigtTel = telefonZeigen.checked && nr, zeigtAdr = adresseZeigen.checked && z.heimat;
      if (istObmann || !(zeigtBild || zeigtTel || zeigtAdr)) return null;
      return { user_id: uid, slug: z.slug, name: z.name, telefon: zeigtTel ? nr : null, anschrift: zeigtAdr ? z.heimat : null,
               bild: zeigtBild ? bildStand : null, rufname: rufname.value.trim() || null, hinweis: zeigtTel ? (telHinweis.value.trim() || null) : null };
    }
    function kontaktText(z) { return JSON.stringify(z && ["slug", "name", "telefon", "anschrift", "bild", "rufname", "hinweis"].map(function (k) { return z[k] || null; })); }
    function kontaktSichern(zeile) {
      return speichern(zeile ? sb.from("kontakte").upsert(zeile, { onConflict: "user_id" }) : sb.from("kontakte").delete().eq("user_id", uid)).then(function (r) {
        if (!r || !r.error) return;
        throw new Error(zeile ? fehlerText(r.error) + (/bild|rufname|null value/.test(r.error.message || "") ? ", schema.sql (v29) ausführen." : "")
          : "Deine freigegebenen Angaben konnten nicht entfernt werden: " + fehlerText(r.error));
      });
    }
    function nachSpeichern() {
      cache.kontakte = {}; cache.geladen.telefon = 0;
      bilderCache = null; try { localStorage.removeItem("bilder"); } catch (e) {}
      document.dispatchEvent(new CustomEvent("mg-bild", { detail: { bild: bildStand } }));
      document.dispatchEvent(new CustomEvent("mg-profil", { detail: { slug: profil.slug, name: profil.name } }));
    }
    function profilFehler(e) {
      // Seit Schema v32 gehoert ein Name genau einem Konto
      return /duplicate key|profile_slug_eindeutig|unique/i.test((e && e.message) || "")
        ? "Diesen Namen hat schon ein anderes Konto. Wähle deinen eigenen, oder wende dich an den Betreiber."
        : "Speichern fehlgeschlagen: " + fehlerText(e);
    }

    // ---- Jedes Feld speichert selbst (2.26). Nacheinander, damit zwei schnelle
    // Haken sich nicht ueberholen, und nur, was sich geaendert hat: die Strecken
    // im Profil schreibt auch die Abrechnung. adr kommt nur mit, wenn eine
    // Adresse gewaehlt oder geloescht ist - eine halb getippte nie.
    function jetztSichern(adr) {
      profilOffen = null;
      var lauf = kette.then(function () { return selbstSichern(adr); }).catch(function (e) { meldung(e.message || fehlerText(e), "warn"); return false; });
      kette = lauf; return lauf;
    }
    function satzAus(feld, sonst) { var n = zahlAbNull(feld.value); return n != null ? n : sonst; }
    function selbstSichern(adr) {
      // Inzwischen abgemeldet: nichts unter einem anderen Konto schreiben
      if (!session || session.user.id !== uid || !profil) return Promise.resolve(false);
      var se = satzAus(satzEinfach, 0.38), sh = satzAus(satzHinrueck, 0.30), neu = {}, name = slugNeu;
      var soll = { km_modell: modell.value, satz_einfach: se, satz_hinrueck: sh, km_satz: modell.value === "einfach" ? se : sh,
                   bild: bildStand, rufname: rufname.value.trim() || null };
      if (obmann.checkValidity()) soll.obmann_email = obmann.value.trim() || null;
      if (name) { soll.slug = name.slug; soll.name = name.name; }
      if (adr) { soll.heimat = adr.heimat; soll.heimat_lat = adr.lat; soll.heimat_lon = adr.lon; }
      Object.keys(soll).forEach(function (k) { if ((soll[k] == null ? null : soll[k]) !== (profil[k] == null ? null : profil[k])) neu[k] = soll[k]; });
      var umgezogen = "heimat" in neu, etwas = Object.keys(neu).length > 0;
      if (umgezogen) neu.strecken = {};   // neue Adresse, alte Strecken sind wertlos
      return Promise.resolve(etwas ? sb.from("profile").update(neu).eq("id", uid).select("id") : null).catch(function (e) { return { error: e }; }).then(function (r) {
        slugNeu = null;
        if (r && (r.error || !(r.data || []).length)) {
          if (name) auswahl.value = profil.slug;
          throw new Error(profilFehler(r.error || new Error("keine Antwort")));
        }
        if (etwas) { profil = p = Object.assign({}, profil, neu); offenZeigen(); }
        if (umgezogen) kilometerNeuRechnen();
        var auftraege = [], an = teilen.checked;
        if (teilenBekannt && (an !== teilenAlt || (an && (adr || name)))) auftraege.push(wohnortSichern(profil).then(function () { teilenAlt = an; }));
        var zeile = kontaktZeile(profil), text = kontaktText(zeile);
        if (!istObmann && kontaktBekannt && text !== kontaktAlt) auftraege.push(kontaktSichern(zeile).then(function () { kontaktAlt = text; }));
        // Scheitert das eine, soll das andere trotzdem als gespeichert gelten
        etwas = etwas || auftraege.length > 0;
        var fehler = null;
        return Promise.all(auftraege.map(function (a) { return a.catch(function (e) { fehler = e; }); })).then(function () {
          if (etwas) nachSpeichern();
          if (fehler) throw fehler;
          if (!etwas) return true;
          kurzMeldung("Gespeichert ✓", "gut");
          if (umgezogen || "km_satz" in neu || "km_modell" in neu || name) ladeEinsaetze().catch(function () {}).then(function () {
            if (name && wurzel && form.isConnected) { rahmen(); zeigeReiter("profil"); }
          });
          return true;
        });
      });
    }
    function adresseFrei() { adresse.box._beruehrt = adresse.box._anders = false; adresse.box._stand = undefined; }
    function adresseFertig() {
      if (!hausnummerAus(heimat.value)) return;   // der Hinweis darunter sagt, was fehlt
      var wert = heimat.value.trim();
      vorschauNeu();
      jetztSichern({ heimat: wert, lat: adresse.stand.lat, lon: adresse.stand.lon }).then(function (ok) {
        if (!ok || heimat.value.trim() !== wert) return;
        adresse.stand.start = wert; adresseFrei();
      });
    }
    if (selbst) {
      adresse.box.setAttribute("data-wache", "Heimatadresse");
      if (!istObmann) [telefon, telHinweis, telefonZeigen, adresseZeigen].forEach(function (f) { f.disabled = true; });
      [rufname, telefon, telHinweis, satzEinfach, satzHinrueck, obmann].forEach(function (f) {
        f.addEventListener("input", function () { profilOffen = jetztSichern; });
      });
      [rufname, telefon, telHinweis, telefonZeigen, adresseZeigen, bildZeigen, modell].forEach(function (f) { f.addEventListener("change", function () { jetztSichern(); }); });
      [[satzEinfach, 0.38], [satzHinrueck, 0.30]].forEach(function (x) {
        x[0].addEventListener("change", function () { x[0].value = satzText(satzAus(x[0], x[1])); werteNeu(); jetztSichern(); });
      });
      obmann.addEventListener("change", function () {
        if (!obmann.checkValidity()) { meldung("Das ist noch keine E-Mail-Adresse. Gespeichert bleibt die bisherige.", "warn"); return; }
        jetztSichern();
      });
      teilen.addEventListener("change", function () {
        if (teilen.checked && profil.heimat_lat == null) { teilen.checked = false; werteNeu(); meldung("Erst deine Heimatadresse eintragen, dann lässt sich der Wohnort teilen.", "warn"); return; }
        jetztSichern();
      });
      heimat.addEventListener("change", function () {
        if (!adresse.leer() || !profil.heimat) return;
        ctx.nachfrage({ titel: "Heimatadresse löschen?", text: "Strecke, Abfahrtszeit und Kilometer rechnet die App dann nicht mehr. Ein geteilter Wohnort verschwindet auch." }).then(function (ja) {
          if (heimat.value.trim()) return;   // inzwischen etwas Neues getippt
          if (ja) { jetztSichern({ heimat: null, lat: null, lon: null }).then(function (ok) { if (ok) { adresse.stand.start = ""; adresseFrei(); if (teilen.checked) { teilen.checked = teilenAlt = false; werteNeu(); } } }); return; }
          heimat.value = profil.heimat; adresse.stand.lat = profil.heimat_lat; adresse.stand.lon = profil.heimat_lon; adresse.stand.gewaehlt = true; adresseFrei(); vorschauNeu();
        });
      });
      auswahl.addEventListener("change", function () {
        var o = auswahl.options[auswahl.selectedIndex], w = o && o.value;
        if (!w) { auswahl.value = profil.slug; return; }
        if (w === profil.slug) return;
        ctx.nachfrage({ titel: "Namen ändern?", text: "Dein Konto gehört dann zu „" + o.text + "“, mit dessen Spielen und Abrechnung.", ja: "Ändern" }).then(function (ja) {
          if (!ja) { auswahl.value = profil.slug; return; }
          slugNeu = { slug: w, name: o.text }; jetztSichern();
        });
      });
    }

    var speichernKnopf = h("button", { type: "submit", class: "mg-haupt", text: "Speichern" });
    var form = h("form", { class: "mg-form", id: "profil-form", "data-wache": selbst ? null : "Dein Profil", onsubmit: function (e) {
      e.preventDefault();
      if (selbst) { jetztSichern(); return; }
      if (!istObmann && !fest && !auswahl.value) { meldung("Bitte deinen Namen wählen.", "warn"); return; }
      if (!adresse.leer() && !adresse.gueltig()) {
        meldung("Bitte die Adresse aus der Vorschlagsliste wählen, dann stimmen Hausnummer, PLZ und Ort.", "warn");
        heimat.focus(); return;
      }
      if (!adresse.leer() && !hausnummerAus(heimat.value)) {
        meldung("Bitte die Hausnummer mit angeben, daraus wird die Strecke zur Halle berechnet.", "warn");
        heimat.focus(); return;
      }
      speichernKnopf.disabled = true;
      var gewaehlt = istObmann ? (p.slug || null) : fest ? p.slug : auswahl.value;
      var person = (gewaehlt ? ctx.personMit(gewaehlt) : null)
        || (gewaehlt ? (namenListe || []).filter(function (x) { return x.slug === gewaehlt; })[0] : null)
        || { slug: gewaehlt,
             name: istObmann ? (p.name || null) : fest ? (p.name || gewaehlt) : auswahl.options[auswahl.selectedIndex].text };
      // Bis 2.09 blieben die Koordinaten stehen, wenn jemand seine Adresse
      // loeschte. Nur wer nie eine eingetragen hatte, behaelt einen Startpunkt.
      var geloescht = adresse.leer() && !!p.heimat;
      var zeile = { id: session.user.id, slug: gewaehlt, name: person ? person.name : gewaehlt,
                    email: session.user.email || null,
                    heimat: heimat.value.trim() || null,
                    heimat_lat: geloescht ? null : adresse.stand.lat != null ? adresse.stand.lat : p.heimat_lat || null,
                    heimat_lon: geloescht ? null : adresse.stand.lon != null ? adresse.stand.lon : p.heimat_lon || null,
                    km_modell: modell.value,
                    satz_einfach: zahl(satzEinfach.value) != null ? zahl(satzEinfach.value) : 0.38,
                    satz_hinrueck: zahl(satzHinrueck.value) != null ? zahl(satzHinrueck.value) : 0.30,
                    km_satz: modell.value === "einfach" ? zahl(satzEinfach.value) : zahl(satzHinrueck.value),
                    obmann_email: obmann.value.trim() || null,
                    bild: bildStand,
                    rufname: rufname.value.trim() || null,
                    // Neue Adresse -> alte Strecken sind wertlos
                    strecken: heimat.value.trim() === (p.heimat || "") ? (p.strecken || {}) : {} };
      var umgezogen = heimat.value.trim() !== (p.heimat || "");
      sb.from("profile").upsert(zeile).then(function (r) {
        speichernKnopf.disabled = false;
        if (r.error) {
          meldung(profilFehler(r.error), "warn");
          return;
        }
        profil = Object.assign({}, profil || {}, zeile);
        if (ctx.wacheFrei) ctx.wacheFrei();
        // Nach einem Umzug stimmen die gerechneten Kilometer nicht mehr.
        // Sie werden geleert, damit die Abrechnung sie beim naechsten
        // Oeffnen neu holt; was von Hand drinsteht, bleibt unberuehrt.
        if (umgezogen) kilometerNeuRechnen();
        function melde(e) { meldung(e.message || fehlerText(e), "warn"); }
        if (!teilenBekannt) meldung("Ob du deinen Wohnort teilst, ließ sich nicht laden. Daran hat sich nichts geändert.", "warn");
        else wohnortSichern(zeile).catch(melde);
        var nr = telefon.value.trim(), kz = kontaktZeile(zeile);
        if (!kontaktBekannt) {
          if (!istObmann) meldung("Nummer und Freigaben ließen sich nicht laden und bleiben, wie sie waren. Bitte das Profil noch einmal öffnen.", "warn");
        } else if (kz || kontaktStand) kontaktSichern(kz).catch(melde);
        nachSpeichern();
        var ohneNummer = !istObmann && nr && !telefonZeigen.checked;
        if (teilenBekannt && (kontaktBekannt || istObmann)) meldung(ohneNummer
          ? "Gespeichert, aber ohne Handynummer: Dafür fehlt der Haken „Handynummer zeigen“." : "Gespeichert.", ohneNummer ? "warn" : "gut");
        if (!zurueck) {
          document.dispatchEvent(new CustomEvent("mg-neu-konto", { detail: { slug: profil.slug } }));
          if (wartehinweis()) return;
        }
        if (seite) { ladeEinsaetze().catch(function () {}); kontoNeu(); return; }
        ladeEinsaetze().then(function () { rahmen(); zeigeReiter(zurueck ? "profil" : "abrechnung"); });
      });
    } }, [
      zurueck ? null : h("h4", { text: "Wer bist du?" }),
      istObmann ? h("p", { class: "meta", style: "margin:0 0 4px" }, [
        h("b", { text: "Obmann" }),
        h("span", { text: ": Du pfeifst nicht selbst und stehst in keiner Einteilung. "
          + "Deshalb braucht dein Konto keinen Namen aus der Liste." })])
      : fest ? null : h("label", { text: "Dein Name auf esrw.de" }),
      istObmann || fest ? null : auswahl,
      fn("bild") || fest ? h("div", { class: "profil-bildzeile" }, [
        bildVorschau,
        h("div", {}, [
          fest ? h("b", { class: "profil-name", text: p.name || p.slug, title: "Dein Name gehört zu deinem Konto. Ändern kann ihn nur der Betreiber." }) : null,
          fn("bild") ? bildKnopf : null,
          fn("bild") ? bildWeg : null
        ]),
        bildWahl
      ]) : null,
      h("label", { text: "Rufname" }), rufname,
      h("label", { text: "Heimatadresse" }),
      adresse.box,
      // Wer nicht in der Kollegenliste steht, kann dort keine Nummer zeigen
      istObmann ? null : h("label", { text: "Handynummer (freiwillig)" }), istObmann ? null : telefon,
      istObmann ? null : h("label", { class: "mg-check" }, [telefonZeigen, " Handynummer zeigen, nur für Kollegen"]),
      istObmann ? null : telOhne,
      selbst ? h("p", { class: "meta", text: "Änderungen speichert die App sofort." }) : speichernKnopf
    ]);
    // Was noch fehlt, steht oben und fuehrt hin. Bis 2.09 stand es als
    // orange Wort in zugeklappten Zeilen ganz unten.
    var offenPlatz = h("div", {});
    ziel.appendChild(offenPlatz);
    ziel.appendChild(h("div", { class: "melde karte" }, [form]));
    function hinZu(zeile, feld) {
      if (zeile) zeile.open = true;
      (zeile || feld).scrollIntoView({ block: "center" });
      if (feld) feld.focus({ preventScroll: true });
    }
    function offenZeigen() {
      leeren(offenPlatz);
      if (!zurueck || istObmann) return;
      var offen = [
        !p.heimat || p.heimat_lat == null ? ["Heimatadresse", "für Strecke, Abfahrt und Kilometer", function () { hinZu(null, heimat); }] : null,
        rdZeile && !rechnungDaten().sr_nummer ? ["Rechnungsdaten", "Schiedsrichternummer für deine Rechnungen", function () { hinZu(rdZeile); }] : null,
        obmannZeile && !p.obmann_email ? ["E-Mail des Obmanns", "für Fragen und Absagen von der Spielseite", function () { hinZu(obmannZeile, obmann); }] : null
      ].filter(Boolean);
      if (!offen.length) return;
      offenPlatz.appendChild(h("p", { class: "falt-titel", text: "Was noch fehlt" }));
      offenPlatz.appendChild(h("div", { class: "falt-gruppe" }, offen.map(function (o) {
        return h("button", { type: "button", class: "falt-kopf", onclick: o[2] }, [
          h("b", { class: "mit-unter" }, [o[0], h("small", { text: o[1] })]), h("span", { class: "falt-wert" })]);
      })));
    }

    // Fassung 368: der Rest steht zugeklappt darunter. Beim Einrichten gehoeren
    // die Felder zum selben Formular - "Speichern" sichert immer alles, egal welcher
    // der Knoepfe angetippt wird (form="profil-form").
    function mitSpeichern(rumpf) {
      if (selbst) return [h("div", { class: "mg-form" }, rumpf)];
      return [h("div", { class: "mg-form", "data-wache": "Dein Profil" }, rumpf.concat([
        h("button", { type: "submit", form: "profil-form", class: "mg-haupt", text: "Speichern" })]))];
    }
    var weiteres = h("div", { class: "falt-gruppe" });
    ziel.appendChild(h("p", { class: "falt-titel", text: "Weiteres" }));
    ziel.appendChild(weiteres);
    if (!istObmann) {
      sichtbarZeile = faltZeile(null, "Was Kollegen sehen", "", mitSpeichern([
        h("p", { class: "meta", text: "Nur Freigeschaltete sehen das, und nur, was hier angehakt ist." }),
        fn("bild") ? h("label", { class: "mg-check" }, [bildZeigen, " Profilbild zeigen"]) : null,
        h("p", { class: "meta", text: "Der Haken für die Handynummer steht oben unter der Nummer. Hier geht ein kurzer Hinweis dazu:" }),
        telHinweis,
        h("label", { class: "mg-check" }, [adresseZeigen, " Anschrift zeigen"]),
        h("p", { class: "meta", text: "So sieht es aus:" }),
        vorschau]));
      weiteres.appendChild(sichtbarZeile);
    }
    teilenZeile = faltZeile(null, "Fahrgemeinschaft", "", mitSpeichern([
      h("label", { class: "mg-check" }, [teilen, " Wohnort teilen. Kollegen sehen nur den Ort und die Lage auf etwa einen Kilometer, keine Adresse. Dann schlägt „Zusammen fahren“ vor, wer auf dem Weg liegt, und wer Ersatz sucht, sieht, wie weit du von der Halle wohnst."])]));
    weiteres.appendChild(teilenZeile);
    kmZeile = faltZeile(null, "Kilometer", "", mitSpeichern([
      h("label", { text: "Modell" }), modell,
      h("div", { class: "mg-felder mg-zwei" }, [
        h("label", {}, ["€ je km, einfache Strecke", satzEinfach]),
        h("label", {}, ["€ je km, hin und zurück", satzHinrueck])
      ]),
      h("p", { class: "meta", text: "Voreinstellung: Entfernungspauschale 0,38 € ab dem ersten vollen Kilometer " +
        "(gilt seit 01.01.2026), Reisekosten 0,30 € je gefahrenem km. Welches Modell für dich " +
        "passt, sagt dir dein Steuerberater, die Sätze lassen sich jederzeit ändern." }),
      h("p", { class: "meta", text: "Die Adresse liegt in deinem Profil bei Supabase und ist für niemanden sonst " +
        "lesbar. Für die Streckenberechnung gehen nur Koordinaten an den Routendienst (OSRM), keine Adresse." })]));
    weiteres.appendChild(kmZeile);
    if (fn("obmann")) {
      obmannZeile = faltZeile(null, "E-Mail des Obmanns", "", mitSpeichern([
        h("p", { class: "meta", text: "Für Fragen und Absagen von der Spielseite." }), obmann]));
      weiteres.appendChild(obmannZeile);
    }
    // Was nur die Rechnung braucht, steht darunter - aber auf derselben Seite.
    if (zurueck && fn("abrechnung")) {
      var rd = rechnungDaten();
      rdZeile = faltZeile(null, "Rechnungsdaten", rd.sr_nummer ? (rd.verein || "") + " (" + rd.sr_nummer + ")" : "unvollständig",
        [stammdatenFormular(function () { zeigeReiter("profil"); })]);
      rdZeile._wert.classList.toggle("achtung", !rd.sr_nummer);
      weiteres.appendChild(rdZeile);
    }
    if (zurueck && !istObmann && ctx.abzeichenStand && ctx.abzeichenStand().global) {
      weiteres.appendChild(faltZeile(null, "Abzeichen", ctx.abzeichenStand().an ? "an" : "aus", [abzeichenProfil()]));
    }
    // Das Konto und der Weg hinaus: hierher fuehrt das Zeichen im Kopf.
    if (session && session.user) weiteres.appendChild(faltKnopf("Abmelden", session.user.email, abmelden));
    vorschauNeu(); werteNeu(); offenZeigen();
  }

  // ------------------------------------------------------------ Strecken
  //
  // Strassenkilometer von der Heimatadresse zur Halle, einmal je Halle
  // berechnet (OSRM-Demoserver, ohne Schluessel) und im Profil gespeichert.
  // Faellt der Dienst aus, bleibt die Luftlinie mal Strassenfaktor.

  function streckeGespeichert(halle) {
    return profil && profil.strecken && profil.strecken[halle] ? profil.strecken[halle] : null;
  }

  function luftlinie(halle) {
    if (!profil || profil.heimat_lat == null || !halle) return null;
    var ziel = ctx.daten.hallen && ctx.daten.hallen[halle];
    if (!ziel) return null;
    var faktor = (gebuehren && gebuehren.kilometer && gebuehren.kilometer.strassenfaktor_luftlinie) || 1.3;
    return Math.round(kmZwischen([profil.heimat_lat, profil.heimat_lon], ziel) * faktor * 10) / 10;
  }

  function streckeBerechnen(halle) {
    var gesp = streckeGespeichert(halle);
    if (gesp && gesp.art === "route" && gesp.minuten) return Promise.resolve(gesp);
    if (!profil || profil.heimat_lat == null) return Promise.resolve(null);
    var ziel = ctx.daten.hallen && ctx.daten.hallen[halle];
    if (!ziel) return Promise.resolve(null);
    var url = OSRM + profil.heimat_lon + "," + profil.heimat_lat + ";" + ziel[1] + "," + ziel[0] + "?overview=false";
    return fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      if (d.code !== "Ok" || !d.routes || !d.routes[0]) throw new Error(d.code || "keine Route");
      return { km: Math.round(d.routes[0].distance / 100) / 10, minuten: Math.round(d.routes[0].duration / 60),
               art: "route", am: new Date().toISOString() };
    }).catch(function () {
      var l = luftlinie(halle);
      return l == null ? null : { km: l, art: "luftlinie", am: new Date().toISOString() };
    });
  }

  function streckenFuer(hallen) {
    // Nacheinander, mit kleiner Pause - der Demoserver ist ein Gemeingut.
    var offen = hallen.filter(function (x) { var g = streckeGespeichert(x); return x && !(g && g.art === "route" && g.minuten); });
    var ergebnis = Object.assign({}, profil.strecken || {});
    var kette = Promise.resolve();
    offen.forEach(function (halle, i) {
      kette = kette.then(function () {
        return new Promise(function (ok) { setTimeout(ok, i ? 350 : 0); })
          .then(function () { return streckeBerechnen(halle); })
          .then(function (s) { if (s) ergebnis[halle] = s; });
      });
    });
    return kette.then(function () {
      profil.strecken = ergebnis;
      return sb.from("profile").upsert({ id: session.user.id, strecken: ergebnis }).then(function () { return ergebnis; });
    });
  }

  // Eigene Regeln: was die Gebuehrenordnung nicht weiss oder falsch
  // einordnet (DEB-Ligen, Sonderabsprachen), traegt man einmal ein und
  // muss es danach nie wieder tippen. Sie schlagen die Ordnung.
  function regeln() {
    var e = (profil && profil.einstellungen) || {};
    return { liga: e.regeln_liga || {}, halle: e.regeln_halle || {} };
  }
  function ligaSchluessel(sp) { return (sp.liga || "ohne Liga") + "|" + (sp.rolle || ""); }
  function regelBetrag(sp) {
    var r = regeln().liga;
    var genau = r[ligaSchluessel(sp)];
    if (genau != null) return genau;
    var alle = r[(sp.liga || "ohne Liga") + "|"];    // Regel ohne Rolle gilt fuer alle
    return alle != null ? alle : null;
  }
  function regelKm(sp) {
    var k = regeln().halle[sp.halle || ""];
    return k != null ? k : null;
  }
  // Was die Ordnung nicht kennt, hat der Mensch oft schon einmal
  // selbst eingetragen - DNL, Auswahlspiele, alles ausserhalb des
  // ESRW. Dann gilt beim naechsten Mal derselbe Betrag, statt wieder
  // "Betrag fehlt". Dasselbe fuer Kilometer je Halle.
  //
  // Gelernt wird nur aus Zeilen ohne Herkunftsvermerk, also aus dem,
  // was der Mensch selbst gesetzt oder bestaetigt hat. Was die App
  // gerechnet hat, traegt den Vermerk und zaehlt nicht mit - sonst
  // lernte sie von sich selbst, und ein einmal falscher Vorschlag
  // bliebe fuer immer.
  var gelernt = null;
  // Bei mehreren Werten gewinnt der haeufigste, bei Gleichstand der
  // zuerst gesehene. Die Liste kommt nach Datum absteigend herein,
  // damit das der juengste ist: Gebuehren aendern sich, und ein
  // Tippfehler soll nicht gegen drei richtige Eintraege gewinnen.
  function haeufigster(werte) {
    var zahl = {}, erst = {}, best = null;
    (werte || []).forEach(function (w, i) {
      zahl[w] = (zahl[w] || 0) + 1;
      if (erst[w] === undefined) erst[w] = i;
    });
    Object.keys(zahl).forEach(function (w) {
      if (best === null || zahl[w] > zahl[best] || (zahl[w] === zahl[best] && erst[w] < erst[best])) best = w;
    });
    return best === null ? null : Number(best);
  }
  function gelerntBauen(spiele) {
    var b = {}, k = {};
    (spiele || []).slice().sort(function (x, y) { return (x.beginn || "") < (y.beginn || "") ? 1 : -1; })
      .forEach(function (sp) {
        var e = einsaetze[sp.kennung]; if (!e) return;
        var her = e.herkunft || {};
        if (e.verguetung != null && !her.verguetung) {
          var sl = ligaSchluessel(sp); (b[sl] = b[sl] || []).push(e.verguetung);
        }
        // Kilometer zur alten Halle lehren nichts ueber die neue
        if (e.km != null && !her.km && sp.halle && !kmAndereHalle(sp)) (k[sp.halle] = k[sp.halle] || []).push(e.km);
      });
    var betrag = {}, km = {};
    Object.keys(b).forEach(function (x) { betrag[x] = haeufigster(b[x]); });
    Object.keys(k).forEach(function (x) { km[x] = haeufigster(k[x]); });
    gelernt = { betrag: betrag, km: km };
    return gelernt;
  }
  // Nur dieselbe Liga UND dieselbe Rolle. Zwischen SR und zweitem SR
  // liegen in der Ordnung regelmaessig vierzig Euro - was fuer die eine
  // Rolle galt, waere fuer die andere schlicht falsch.
  function gelerntBetrag(sp) {
    if (!gelernt) return null;
    var w = gelernt.betrag[ligaSchluessel(sp)];
    return w == null ? null : w;
  }
  function gelerntKm(sp) {
    if (!gelernt || !sp.halle) return null;
    var w = gelernt.km[sp.halle];
    return w == null ? null : w;
  }
  // Was die App vorschlaegt: erst die eigene Regel, dann die Ordnung,
  // zuletzt das aus eigenen Eintraegen Gelernte - so fuellt es die
  // Luecken, ohne je einen amtlichen Satz zu uebergehen.
  function sollBetrag(sp) {
    var r = regelBetrag(sp); if (r != null) return r;
    var g = grundgebuehr(sp); if (g != null) return g;
    return gelerntBetrag(sp);
  }
  function regelnSpeichern(liga, halle) {
    return einstellungenSpeichern({ regeln_liga: liga, regeln_halle: halle });
  }

  function kmVorschlag(spiel) {
    var eigen = regelKm(spiel);
    if (eigen != null) return { km: eigen, art: "regel" };
    var s = streckeGespeichert(spiel.halle);
    if (s) return s;
    // Vor der Luftlinie: was fuer dieselbe Halle schon dastand. Ein
    // selbst eingetragener Wert kennt Umwege, die die Luftlinie nicht
    // kennt.
    var g = gelerntKm(spiel);
    if (g != null) return { km: g, art: "gelernt" };
    var l = luftlinie(spiel.halle);
    return l == null ? null : { km: l, art: "luftlinie" };
  }

  // ------------------------------------------------------- Verguetung
  //
  // Spielleitungsgebuehr laut gebuehren.json aus Liga, Rolle und Anzahl
  // Offizieller. Was sich nicht eindeutig zuordnen laesst (DNL, Auswahl-
  // spiele, DEB-Ligen), bleibt leer und wird von Hand eingetragen.

  // DEB-Ligen (gebuehren.json "deb"). esrw.de zeigt davon "DNL III",
  // "U17 I", selten Oberliga, DFEL und das U15-Endturnier. null: keine
  // DEB-Liga, "": DEB, aber die Stufe ist nicht zu erkennen ("DNL" ohne
  // Division) - dann lieber kein Betrag als ein geratener.
  // "DFEL2 Nord" ist die 2. Liga, die rechnet der ESRW ab. Dieselbe
  // Erkennung steht als deb_stufe() in esrw_ical.py.
  function debStufe(L) {
    if (/\bU\s?17\b/.test(L)) {
      var ausserhalb = /\bRL|\bLL\b|\bBZ?L\b|LANDES|REGIONAL|BEZIRK/.test(L);
      if (/\bU\s?17\s+(I|II|III)\b|DNL|JUGEND|\bDEB\b/.test(L) || (!ausserhalb && /MEISTER/.test(L)))
        return /MEISTER|PLAYOFF|HALBFINAL|\bHF\b|FINALE/.test(L) ? "u17_meisterrunde" : "u17";
      return null;
    }
    var dnl = L.match(/\bDNL\s*(?:DIV(?:ISION)?\.?\s*)?(III|II|I|[123])?\b/);
    if (dnl) return { "I": "dnl1", "II": "dnl2", "III": "dnl3", "1": "dnl1", "2": "dnl2", "3": "dnl3" }[dnl[1] || ""] || "";
    if (/\bU\s?15\b/.test(L) && /ENDTURNIER|ENDRUNDE|\bDM\b|DEUTSCHE MEISTER/.test(L)) return "u15_endturnier";
    if (/OBERLIGA|\bOL[NS]?\b/.test(L)) return /PLAYOFF|\bPO\b/.test(L) ? "oberliga_playoffs" : "oberliga";
    if (/\bDFEL\b|\bDEFL\b|FRAUEN.?BUNDESLIGA/.test(L) && !/(DFEL|DEFL)\s*2|\b2\.?\s*(LIGA|BL)/.test(L)) return "dfel";
    return null;
  }

  function ligaEinordnen(liga) {
    var L = (liga || "").toUpperCase();
    var deb = debStufe(L);
    if (deb !== null) return deb ? { klasse: "deb", stufe: deb } : null;
    var alter = L.match(/\bU(7|9|11|13|15|17|20)\b/);
    if (alter) {
      var stufe = /\bRL[A-Z]?\b|REGIONAL/.test(L) ? "RL" : /\bLL\b|LANDES/.test(L) ? "LL" : /\bBL\b|\bBZL\b|BEZIRK/.test(L) ? "BL" : "";
      // U17 I / U17 II und DNL sind DEB-Ligen - nicht in der ESRW-Ordnung
      if (/\bDNL\b/.test(L) || /\bU17 (I|II)\b/.test(L)) return null;
      return { klasse: "U" + alter[1], stufe: stufe };
    }
    if (/\bDNL\b|\bDA\b|AUSWAHL/.test(L)) return null;
    // "DFEL2 Nord" (Echtdaten): die 2 klebt am Kuerzel, \bDFEL\b griff nicht.
    if (/FRAUEN|DAMEN|DEFL|DFEL/.test(L)) return { klasse: "frauen", stufe: /\b2\b|DEFL|DFEL/.test(L) ? "2LIGA" : "" };
    // esrw.de nennt die Regionalliga West der Herren "Senioren RLW". Mit
    // \bRL\b fiel das durch und landete unten ueber SENIOREN in der
    // Bezirksliga: HSR 100 statt 160, LSR 100 statt 110, SR 100 statt 180.
    // Die Nachwuchsregel oben kannte RLW schon - jetzt beide gleich.
    if (/\bRL[A-Z]?\b|REGIONAL/.test(L)) return { klasse: "senioren", stufe: "RL" };
    if (/\bLL\b|LANDES/.test(L)) return { klasse: "senioren", stufe: "LL" };
    // "BZ FS" (Echtdaten) - BZ ohne L ist auch die Bezirksliga.
    if (/\bBL\b|\bBZL?\b|BEZIRK|SENIOREN/.test(L)) return { klasse: "senioren", stufe: "BL" };
    return null;
  }

  // Eigene Saetze: was jemand in der Gebuehrenordnung in den
  // Einstellungen ueberschreibt, je Ligaklasse und Rolle, z. B.
  // { "senioren.RL": { HSR: 170 } }. Gilt nur fuer ihn und geht der
  // Ordnung vor - ersetzt die "Eigenen Betraege je Liga", die an einem
  // einzelnen Ligatext hingen und bei "Senioren RLW" und "RL FS"
  // zweimal angelegt werden mussten.
  function eigeneOrdnung() {
    return ((profil && profil.einstellungen) || {}).gebuehren_eigen || {};
  }
  function satzMitEigenem(pfad, satz) {
    var eigen = eigeneOrdnung()[pfad];
    if (!eigen) return satz;
    var neu = {};
    Object.keys(satz || {}).forEach(function (k) { neu[k] = satz[k]; });
    Object.keys(eigen).forEach(function (k) { if (eigen[k] != null) neu[k] = eigen[k]; });
    return neu;
  }
  function rund(x) { return Math.round(x * 100) / 100; }
  // Satz nach der DEB-Ordnung fuer Stufe, Zahl der Schiedsrichter und
  // Rolle. Im 2er-System gibt es keinen LSR - beide bekommen den HSR-Satz,
  // allein das 1,5-fache davon. Eigene Saetze unter "deb.dnl3.3er".
  function debSatz(stufe, system, rolle) {
    var d = gebuehren && gebuehren.deb, tab = d && d[stufe];
    if (!tab) return null;
    var n = Math.min(system || 2, 4);
    if (n <= 1) {
      var zwei = tab["2er"] && satzMitEigenem("deb." + stufe + ".2er", tab["2er"]);
      return zwei && zwei.HSR != null ? rund(zwei.HSR * (d.allein_faktor || 1.5)) : null;
    }
    if (!tab[n + "er"]) return null;
    var satz = satzMitEigenem("deb." + stufe + "." + n + "er", tab[n + "er"]);
    var r = rolle === "LSR" ? "LSR" : (rolle === "HSR" || n <= 2) ? "HSR" : null;
    return r && satz[r] != null ? satz[r] : null;
  }
  // Was das ganze Gespann zusammen bekommt - die Grundlage fuer die
  // Ausfallregel. 4er: 2 HSR + 2 LSR, 3er: 1 HSR + 2 LSR (so rechnet das
  // Beispiel der Ordnung), 2er: zweimal der Satz.
  function debGesamt(stufe, system) {
    var n = Math.min(system || 2, 4);
    if (n <= 1) return debSatz(stufe, 1, "HSR");
    var hsr = debSatz(stufe, n, "HSR"), lsr = n >= 3 ? debSatz(stufe, n, "LSR") : 0;
    if (hsr == null || lsr == null) return null;
    return n === 4 ? 2 * hsr + 2 * lsr : n === 3 ? hsr + 2 * lsr : 2 * hsr;
  }
  // Mehrere DEB-Spiele am selben Tag: das zweite 50 %, ab dem dritten 25 %.
  // Die eigenen Spiele kommen aus alleSpiele(); die Liste wird kurz
  // gemerkt, sonst liefe sie fuer jede Zeile der Abrechnung neu.
  var debTag = { zeit: 0, karte: null };
  function tagVon(beginn) {
    var d = new Date(beginn);
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function debTagesFaktor(spiel, liste) {
    var m = gebuehren && gebuehren.deb && gebuehren.deb.mehrere_spiele_prozent;
    if (!m || !spiel || !spiel.beginn) return 1;
    var karte;
    if (liste) karte = null;
    else if (debTag.karte && Date.now() - debTag.zeit < 3000) karte = debTag.karte;
    if (!karte) {
      karte = {};
      var quelle = liste;
      if (!quelle) { try { quelle = alleSpiele(); } catch (x) { quelle = []; } }
      (quelle || []).forEach(function (sp) {
        var e = ligaEinordnen(sp.liga);
        if (!e || e.klasse !== "deb" || !sp.beginn) return;
        var t = tagVon(sp.beginn); karte[t] = karte[t] || {};
        // Je Kennung einmal: dasselbe Spiel aus zwei Quellen zaehlt nicht doppelt
        karte[t][sp.kennung] = sp.beginn;
      });
      if (!liste) debTag = { zeit: Date.now(), karte: karte };
    }
    var tag = karte[tagVon(spiel.beginn)] || {};
    var am = Object.keys(tag).sort(function (a, b) { return new Date(tag[a]) - new Date(tag[b]); });
    var i = am.indexOf(spiel.kennung);
    if (i <= 0) return 1;
    var p = i === 1 ? m.zweites : m.ab_drittem;
    return p == null ? 1 : p / 100;
  }
  // Fassung 339: jedes Spiel nach der Ordnung seiner Saison (v74). Die
  // Rechenfunktionen lesen das Modul-"gebuehren"; fuer ein Spiel aus einer
  // anderen Saison steht dort fuer die Dauer des Aufrufs deren Ordnung.
  function grundgebuehr(spiel) { return inGebuehrSaison(spiel, function () { return grundgebuehrOrdnung(spiel); }); }
  function grundgebuehrOrdnung(spiel) {
    if (!gebuehren) return null;
    var e = ligaEinordnen(spiel.liga);
    if (!e) return null;
    if (e.klasse === "deb") {
      var db = debSatz(e.stufe, spiel.system || 2, spiel.rolle || "SR");
      return db == null ? null : rund(db * debTagesFaktor(spiel));
    }
    var rolle = spiel.rolle || "SR", system = spiel.system || 2, satz = null, pfad = "";
    if (e.klasse === "senioren") {
      satz = gebuehren.senioren[e.stufe] || null; pfad = "senioren." + e.stufe;
    } else if (e.klasse === "frauen") {
      satz = gebuehren.frauen; pfad = "frauen";
    } else {
      var n = gebuehren.nachwuchs[e.klasse];
      if (!n) return null;
      if (e.klasse === "U20") { satz = e.stufe === "RL" ? n.RL : n.sonst; pfad = "nachwuchs.U20." + (e.stufe === "RL" ? "RL" : "sonst"); }
      else { satz = n; pfad = "nachwuchs." + e.klasse; }
    }
    if (!satz) return null;
    satz = satzMitEigenem(pfad, satz);
    if (satz.SR_allein != null && system <= 1) return satz.SR_allein;
    var betrag = satz[rolle];
    // Der Rueckfall auf den SR-Satz gilt nur fuer den SR selbst. Fuer
    // HSR und LSR hat die Ordnung eigene Betraege - wo sie hier nicht
    // stehen (Frauen, U17, U15, U13 und darunter), kennt die App sie
    // schlicht nicht. Dann lieber nichts vorschlagen als den falschen
    // Satz: ein Hauptschiedsrichter bekam bisher den SR-Betrag
    // eingetragen, ohne dass irgendwo stand, dass das geraten ist.
    // "Betrag fehlt" fuehrt zur Eingabe, und beim zweiten Spiel
    // derselben Liga schlaegt die App den eigenen Wert wieder vor
    // (gelerntBetrag, Fassung 228).
    if (betrag == null && rolle === "SR") betrag = satz.SR;
    return betrag == null ? null : betrag;
  }

  function istDeb(spiel) { var e = ligaEinordnen(spiel && spiel.liga); return !!(e && e.klasse === "deb"); }
  function zeitzuschlag(spiel) { return inGebuehrSaison(spiel, function () { return zeitzuschlagOrdnung(spiel); }); }
  function zeitzuschlagOrdnung(spiel) {
    var z = gebuehren && gebuehren.zuschlag_zeit;
    if (!z) return false;
    // Die DEB-Ordnung kennt keinen Uhrzeit-Zuschlag.
    if (istDeb(spiel)) return false;
    var d = new Date(spiel.beginn);
    var hm = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    return hm <= z.bis_einschliesslich || hm >= z.ab_einschliesslich;
  }

  // Der Zuschlag kommt nur auf Anforderung, die wenigsten brauchen ihn.
  // Der Schalter stand trotzdem an jedem RL-Spiel - jetzt nur, wer ihn
  // in den Einstellungen anschaltet, oder wo er schon gesetzt ist.
  function uebergreifendZeigen() {
    return !!(((profil && profil.einstellungen) || {}).uebergreifend_zeigen);
  }
  function uebergreifendMoeglich(spiel) {
    var e = ligaEinordnen(spiel.liga);
    return !!(e && ((e.klasse === "senioren" && e.stufe === "RL") || (e.klasse === "frauen" && e.stufe === "2LIGA")));
  }

  // Welche Felder dieser Zeile hat die App gerechnet und niemand bestaetigt?
  var HERKUNFT_TEXT = { route: "Kilometer aus der berechneten Route",
                        luftlinie: "Kilometer aus der Luftlinie geschätzt",
                        gelernt: "Kilometer wie bei deinem letzten Spiel in dieser Halle",
                        regel: "aus deiner eigenen Regel",
                        ordnung: "Vergütung nach der Gebührenordnung",
                        gewohnt: "Vergütung wie bei deinem letzten Spiel in dieser Liga" };
  function gerechnetText(e) {
    var her = (e && e.herkunft) || {}, teile = [];
    // Nur melden, was auch dasteht - nach einem Adresswechsel sind die
    // Kilometer kurz leer, der alte Vermerk soll dann schweigen.
    if (her.km && e.km != null) teile.push(HERKUNFT_TEXT[her.km] || "Kilometer gerechnet");
    if (her.verguetung && e.verguetung != null) teile.push(her.verguetung === "regel"
      ? "Vergütung aus deiner eigenen Regel" : HERKUNFT_TEXT.ordnung);
    if (!teile.length) return "";
    return teile.join(" · ") + ". Tipp den Wert an, wenn er so stimmt oder geändert gehört.";
  }
  function betragFuer(spiel, e) { return inGebuehrSaison(spiel, function () { return betragFuerOrdnung(spiel, e); }); }
  function betragFuerOrdnung(spiel, e) {
    // Reihenfolge (Annahme, die Ordnung sagt es nicht): Zeitzuschlag auf die
    // Grundgebuehr, dann der Zuschlag fuer uebergreifenden Einsatz, zum
    // Schluss die Halbierung bei Ausfall vor Ort.
    var grund = e && e.verguetung != null ? e.verguetung : null;
    if (grund == null) return { grund: null, betrag: null };
    var zeit = zeitzuschlag(spiel) ? grund * ((gebuehren.zuschlag_zeit.prozent || 0) / 100) : 0;
    var ein = ligaEinordnen(spiel.liga), deb = !!(ein && ein.klasse === "deb");
    var ueber = 0;
    if (!deb && e.uebergreifend && gebuehren.zuschlag_uebergreifend) {
      ueber = (spiel.system || 2) === 2 ? gebuehren.zuschlag_uebergreifend.je_sr_2mann : gebuehren.zuschlag_uebergreifend.je_sr;
    }
    var summe = grund + zeit + ueber;
    var ausfall = e.ausgefallen ? summe * ((gebuehren.ausfall_vor_ort_prozent || 50) / 100) : 0;
    if (e.ausgefallen && deb) {
      // DEB: die Gesamtkosten des Gespanns sinken (Oberliga 50 %, sonst
      // 30 %) und werden gleich verteilt - der LSR bekommt also dasselbe
      // wie der HSR, nicht seinen halben Satz.
      var abz = ((gebuehren.deb || {}).ausfall_abzug_prozent || {});
      var p = /^oberliga/.test(ein.stufe) ? abz.oberliga : abz.sonst;
      p = p != null ? p : 30;
      var n = Math.max(1, Math.min(spiel.system || 2, 4)), ges = debGesamt(ein.stufe, n);
      var je = ges != null ? rund(ges * (1 - p / 100) / n) : rund(summe * (1 - p / 100));
      ausfall = rund(summe - je);
    }
    return { grund: grund, zeit: zeit, ueber: ueber, ausfall: ausfall, betrag: summe - ausfall, deb: deb };
  }

  // Verpflegungsmehraufwand: 14 EUR ab 8 Stunden Abwesenheit (Abfahrt bis
  // Rueckkehr, Fahrzeit aus der gemerkten Strecke, sonst grob 1 km/min)
  function verpflegungVorschlag(spiel) {
    var modus = (profil && profil.verpflegung_modus) || "aus";
    if (modus === "aus") return null;
    if (modus === "immer") return 14;
    var st = streckeGespeichert(spiel.halle), e = einsaetze[spiel.kennung];
    var fahrt = st && st.minuten ? st.minuten : (e && e.km ? e.km : 0);
    var ende = new Date(spiel.beginn).getTime() + ((ctx.daten.spieldauer_minuten || 150) + 30) * 60000;
    var treff = new Date(spiel.beginn).getTime() - (ctx.daten.vorlauf_minuten || 60) * 60000;
    var stunden = (ende + fahrt * 60000 - (treff - fahrt * 60000)) / 3600000;
    return stunden > 8 ? 14 : null;
  }
  function fahrtkosten(e) {
    if (!e || e.km == null || !profil) return 0;
    if ((profil.km_modell || "einfach") === "einfach") {
      return Math.floor(e.km) * (profil.satz_einfach != null ? profil.satz_einfach : 0.38);
    }
    return e.km * 2 * (profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30);
  }

  // --------------------------------------------------------- Abrechnung

  function ladeEinsaetze() {
    return sb.from("einsaetze").select("*").eq("user_id", session.user.id)
      .then(function (r) {
        if (r.error) throw r.error;
        if (r.data && r.data.length) { herkunftSpalte = ("herkunft" in r.data[0]); return r; }
        // Ohne eine einzige Zeile laesst sich die Spalte nicht an einer
        // Zeile ablesen - und bis Fassung 276 blieb der Schalter dann
        // aus: beim ersten Besuch fuellte die App alles vor und warf
        // den Vermerk "Vorschlag" beim Speichern weg. Also fragen. Ein
        // select auf eine fehlende Spalte scheitert, auf eine vorhandene
        // kommt eine leere Liste. Gewartet wird, bevor die Seite steht,
        // sonst ginge das erste Speichern vor der Antwort los.
        return sb.from("einsaetze").select("herkunft").limit(1).then(function (r2) {
          herkunftSpalte = !!(r2 && !r2.error); return r;
        }, function () { return r; });
      })
      .then(function (r) {
        var gerettet = hakenAusCache(r.data || [], lokalLesen("mg_einsaetze_cache", []) || []);
        einsaetze = {};
        (r.data || []).forEach(function (z) { einsaetze[z.kennung] = z; });
        gerettet.forEach(function (g) {
          if (einsaetze[g.kennung]) einsaetze[g.kennung].bezahlt = g.bezahlt;
          sb.from("einsaetze").update({ bezahlt: g.bezahlt }).eq("id", g.id).then(function () {}, function () {});
        });
        if (gerettet.length) setTimeout(function () {
          kurzMeldung(gerettet.length + " Haken von diesem Gerät wiederhergestellt ✓", "gut");
        }, 800);
        // Offline-Aenderungen liegen ueber dem Serverstand, bis sie nachgereicht sind
        var q = warteschlange(); Object.keys(q).forEach(function (k) { einsaetze[k] = Object.assign({}, einsaetze[k] || {}, ohneMerkmale(q[k])); });
        uebernehmeUnterwegs();
        if (!sb._attrappe) lokalSchreiben("mg_einsaetze_cache", r.data || []);
        nachreichen();
        // Belege brauchen die geladenen Einsaetze - deshalb erst hier
        scansNachreichen();
      })
      .catch(function (e) {
        if (!netzFehler(e)) throw e;
        einsaetze = {};
        lokalLesen("mg_einsaetze_cache", []).forEach(function (z) { einsaetze[z.kennung] = z; });
        var q = warteschlange(); Object.keys(q).forEach(function (k) { einsaetze[k] = Object.assign({}, einsaetze[k] || {}, ohneMerkmale(q[k])); });
        uebernehmeUnterwegs();
      });
  }
  // Was beim letzten Lauf unterwegs war, hat nie eine Bestaetigung bekommen -
  // sonst waere es geloescht worden. Also gilt es als nicht angekommen: in
  // die Warteschlange damit, nachreichen() erledigt den Rest. Die neuere
  // Fassung gewinnt, deshalb ueberschreibt sie einen Eintrag von dort.
  function uebernehmeUnterwegs() {
    var o = unterwegs(), keys = Object.keys(o);
    if (!keys.length) return;
    var q = warteschlange();
    keys.forEach(function (k) {
      q[k] = o[k];
      einsaetze[k] = Object.assign({}, einsaetze[k] || {}, ohneMerkmale(o[k]));
    });
    lokalSchreiben("mg_queue", q);
    lokalSchreiben("mg_offen", {});
  }

  // Was der Betreiber zusammengelegt hat (spiel_zusammen, Schema v55).
  // archiv.json und die eingefrorenen Saison-Dateien tragen die alte
  // Zeit; ohne diese Abbildung stuende das Spiel in der Abrechnung
  // weiter zweimal, obwohl es in der Datenbank laengst eines ist.
  var zusammen = null;
  function zusammenLaden() {
    if (zusammen || !sb || !session) return Promise.resolve(zusammen || {});
    return alleSeiten(function () { return sb.from("spiel_zusammen").select("alt,neu").order("alt"); })
      .then(function (r) {
        var m = {};
        ((r && r.data) || []).forEach(function (z) { if (z.alt && z.neu) m[z.alt] = z.neu; });
        zusammen = m; return m;
      }).catch(function () { zusammen = {}; return zusammen; });
  }
  // Ketten zieht die Datenbank schon beim Eintragen gerade (v55), hier
  // reicht ein Schritt - die Schleifengrenze ist trotzdem drin, damit
  // eine von Hand verbogene Tabelle die App nicht haengen laesst.
  function echteKennung(k) {
    var m = zusammen, n = 0;
    while (m && m[k] && n < 10) { k = m[k]; n++; }
    return k;
  }

  var dbArchiv = null;
  function ladeArchiv() {
    var web = archivDaten ? Promise.resolve(archivDaten)
      : ctx.hole("archiv.json").catch(function () { return { personen: {}, saisons: [] }; })
        .then(function (a) { archivDaten = a; return a; });
    // Dazu das Archiv aus der Datenbank (spiele_archiv, vom Workflow gefuellt)
    var db = dbArchiv || !profil || !profil.slug ? Promise.resolve(dbArchiv || []) :
      // Von esrw.de abgesetzte Spiele nimmt der Workflow aus dieser Tabelle
      // (abgesetzte_aus_db in esrw_ical.py). Der Versuch von Fassung 279,
      // sie hier am Zeitstempel zu erkennen, griff nie: jede Zeile wird
      // stuendlich neu gestempelt.
      alleSeiten(function () { return sb.from("spiele_archiv").select("kennung,beginn,liga,paarung,halle,system,besetzung,saison").contains("slugs", [profil.slug]).order("kennung"); })
        .then(function (r) { dbArchiv = r.data || []; return dbArchiv; }).catch(function () { dbArchiv = []; return dbArchiv; });
    return Promise.all([web, db, zusammenLaden()]).then(function (r) { return r[0]; });
  }
  // Eingefrorene Saison-Dateien (docs/archiv/<saison>.json), je Saison einmal
  var saisonDateien = {};
  function saisonLaden(saison) {
    var datei = archivDaten && archivDaten.dateien && archivDaten.dateien[saison];
    if (!datei || saisonDateien[saison]) return Promise.resolve(saisonDateien[saison] || null);
    return ctx.hole(datei).then(function (d) {
      var meine = (d.spiele || []).filter(function (z) { return (z[4] || []).some(function (b) { return b[1] === profil.slug; }); })
        .map(function (z) { var ich = z[4].filter(function (b) { return b[1] === profil.slug; })[0]; return { beginn: z[0], liga: z[1], paarung: z[2], halle: z[3], rolle: ich ? ich[2] : "SR", system: z[4].length, saison: saison }; });
      saisonDateien[saison] = meine; return meine;
    }).catch(function () { saisonDateien[saison] = []; return []; });
  }
  function saisonAus(beginn) { var d = new Date(beginn), j = d.getFullYear(); return d.getMonth() >= 6 ? j + "/" + String(j + 1).slice(2) : (j - 1) + "/" + String(j).slice(2); }

  function saisonen() {
    var liste = ((archivDaten && archivDaten.saisons) || []).slice();
    if (ctx.daten.saison && liste.indexOf(ctx.daten.saison) < 0) liste.push(ctx.daten.saison);
    Object.keys((archivDaten && archivDaten.dateien) || {}).forEach(function (sn) { if (liste.indexOf(sn) < 0) liste.push(sn); });
    (dbArchiv || []).forEach(function (s) { var sn = s.saison || saisonAus(s.beginn); if (liste.indexOf(sn) < 0) liste.push(sn); });
    Object.keys(einsaetze).forEach(function (k) { var e = einsaetze[k]; if (e.privat && e.beginn) { var sn = saisonAus(e.beginn); if (liste.indexOf(sn) < 0) liste.push(sn); } });
    return liste.sort().reverse();
  }

  // Alle Spiele der Person ueber alle Saisons, Archiv und aktuelle Daten
  // zusammengelegt; neueste zuerst.
  function alleSpiele() {
    var person = ctx.personMit(profil.slug);
    var karte = {};
    // 1) Datenbank-Archiv (alle Spiele aller Personen, vom Workflow gepflegt)
    (dbArchiv || []).forEach(function (s) {
      var ich = (s.besetzung || []).filter(function (b) { return b.slug === profil.slug; })[0];
      karte[echteKennung(s.kennung)] = { beginn: s.beginn, liga: s.liga, paarung: s.paarung, halle: s.halle, rolle: ich ? ich.rolle : "SR", system: s.system, saison: s.saison || saisonAus(s.beginn), quelle: 1 };
    });
    // 2) Archiv der Webseite (laufende Saison) und eingefrorene Saison-Dateien
    var archiv = ((archivDaten && archivDaten.personen && archivDaten.personen[profil.slug]) || []);
    Object.keys(saisonDateien).forEach(function (sn) { archiv = archiv.concat(saisonDateien[sn] || []); });
    archiv.forEach(function (s) {
      karte[echteKennung(kennungVon(s))] = { beginn: s.beginn, liga: s.liga, paarung: s.paarung, halle: s.halle, rolle: s.rolle, system: s.system, saison: s.saison || ctx.daten.saison, quelle: 2 };
    });
    // 3) Selbst eingetragene Spiele (nur fuer die Abrechnung)
    Object.keys(einsaetze).forEach(function (k) {
      var e = einsaetze[k]; if (!e.privat) return;
      karte[k] = { beginn: e.beginn, liga: e.liga, paarung: e.paarung, halle: e.halle, rolle: e.rolle, system: e.rolle === "SR" ? 2 : 3, saison: saisonAus(e.beginn), privat: true };
    });
    if (person) person.spiele.forEach(function (s) {
      var k = echteKennung(kennungVon(s)), alt = karte[k];
      karte[k] = { beginn: s.beginn, liga: s.liga, paarung: s.paarung, halle: s.halle, rolle: s.rolle, system: s.system,
                   saison: (alt && alt.saison) || ctx.daten.saison, quelle: 3 };
    });
    // Hat der Betreiber das Gespann geaendert, zaehlt das auch hier -
    // Archiv und Datenbank wissen bis zum naechsten Lauf nichts davon.
    if (ctx.gespannGehoert) Object.keys(karte).forEach(function (k) {
      if (ctx.gespannGehoert(k, profil.slug) === false) delete karte[k];
    });
    // Ausgeblendete Spiele gehoeren auch hier weg. Die Punkte 1 und 2
    // oben kommen aus spiele_archiv und archiv.json - dort steht das
    // Spiel weiter, bis der Workflow laeuft, und bei eingefrorenen
    // Saisons fuer immer.
    if (ctx.istAusgeblendet) Object.keys(karte).forEach(function (k) {
      if (ctx.istAusgeblendet(k)) delete karte[k];
    });
    // Abgesagt heisst: nicht gespielt, also nicht abzurechnen. Bis
    // Fassung 277 sah die Abrechnung das nicht - das Spiel bekam eine
    // Gebuehr und konnte auf eine Rechnung wandern. Es bleibt, wenn es
    // vor Ort ausgefallen ist (dann gilt die halbe Gebuehr) oder schon
    // bezahlt bzw. auf einer Rechnung steht - das versteckt man nicht.
    if (ctx.istAbgesagt) Object.keys(karte).forEach(function (k) {
      if (!ctx.istAbgesagt(k)) return;
      var e = einsaetze[k] || {};
      if (e.ausgefallen || e.bezahlt || (aufRechnung && aufRechnung[k])) return;
      delete karte[k];
    });
    var liste = Object.keys(karte).map(function (k) { var s = karte[k]; s.kennung = k; return s; });
    // Verlegte Doppelte (Regel und Begruendung bei doppelteAuflosen in
    // app.js). Hier zaehlt zuerst, woran schon gearbeitet wurde: zeigte
    // die App die neue Fassung ohne Eintrag, wuerde dasselbe Spiel ein
    // zweites Mal abgerechnet. Danach die aktuellere Quelle.
    if (ctx.doppelteAuflosen) liste = ctx.doppelteAuflosen(liste, function (s) {
      var e = einsaetze[s.kennung] || {};
      var abgerechnet = !!(e.bezahlt || (aufRechnung && aufRechnung[s.kennung]));
      var eigen = (e.verguetung != null && !(e.herkunft && e.herkunft.verguetung))
        || !!(e.belege && e.belege.length) || e.auslagen != null || !!e.notiz;
      return { fest: abgerechnet, rang: [abgerechnet ? 1 : 0, eigen ? 1 : 0, s.quelle || 0, s.beginn || ""] };
    });
    return liste.sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; });
  }
  function saisonSpiele(saison) {
    return alleSpiele().filter(function (s) { return !saison || s.saison === saison; });
  }

  // Ob die Spalte herkunft (v48) schon existiert, zeigt die erste
  // geladene Zeile. Solange das nicht feststeht, bleibt sie beim Senden
  // weg - die Anzeige nutzt sie trotzdem, sie steht ja im Speicher.
  var herkunftSpalte = false;
  function zumSenden(zeile) {
    if (herkunftSpalte || zeile.herkunft === undefined) return zeile;
    var kopie = Object.assign({}, zeile);
    delete kopie.herkunft;
    return kopie;
  }
  // "sofort" ist fuer Schalter: bezahlt, ausgefallen, uebergreifend. Das
  // sind Entscheidungen, kein Getippe - wer danach die App wegschiebt,
  // darf sie nicht verlieren. Zahlenfelder behalten ihre 600 ms, sonst
  // schickt jede Ziffer eine eigene Zeile.
  var stillSpeichern = false;
  // Version 2.05: halle am Eintrag ist die Halle, zu der die Kilometer
  // gehoeren. Bis 2.04 schrieb jedes Speichern die aktuelle hinein - aenderte
  // sie sich, war nicht mehr zu sehen, dass die Strecke zur alten gehoert.
  function kmGehoertZu(spiel, alt, aenderung) {
    return alt.km == null || !alt.halle || alt.privat || (aenderung && "km" in aenderung) ? spiel.halle : alt.halle;
  }
  // null, solange alles passt. Eine Halle, die nur umbenannt wurde, steht
  // nicht mehr in der Liste und zaehlt nicht.
  function kmAndereHalle(sp) {
    var e = einsaetze[sp.kennung], bekannt = (ctx && ctx.daten && ctx.daten.adressen) || {};
    return !e || e.km == null || e.privat || !e.halle || !sp.halle || e.halle === sp.halle || bekannt[e.halle] === undefined ? null : e.halle;
  }
  function kmNeuVorschlag(sp) {
    var alt = kmAndereHalle(sp), e = einsaetze[sp.kennung];
    if (!alt || e.bezahlt || !aufRechnung || aufRechnung[sp.kennung]) return null;
    var v = kmVorschlag(sp);
    return v && v.km !== e.km ? { halle: alt, km: e.km, neu: v } : null;
  }
  function kmHalleKarte(spiele) {
    if (!fn("km_halle")) return null;
    var liste = spiele.filter(kmNeuVorschlag);
    if (!liste.length) return null;
    function zahl(n) { return String(n).replace(".", ",") + "\u00a0km"; }
    function uebernehmen(sp) { var x = kmNeuVorschlag(sp); if (x) speichereEinsatz(sp, { km: x.neu.km, herkunft: { km: x.neu.art } }); }
    function fertig(text) { ctx.nutzen("km_halle"); kurzMeldung(text, "gut"); rendereAbrechnung(); }
    var karte = h("div", { class: "karte km-halle" }, [
      h("p", { class: "listen-kopf" }, ["Andere Halle, andere Strecke", ctx.betaMarke("km_halle") ? " " : null, ctx.betaMarke("km_halle")]),
      h("p", { class: "meta", style: "margin:0 0 4px", text: "Die Kilometer gehören noch zur früheren Halle." })]);
    liste.forEach(function (sp) {
      var x = kmNeuVorschlag(sp);
      karte.appendChild(h("div", { class: "sperre" }, [
        h("span", {}, [h("b", { text: ctx.amStueck(sp.paarung || "") }), h("small", { class: "meta", style: "display:block", text: datum(new Date(sp.beginn)) }),
          h("small", { class: "meta", style: "display:block", text: "Bisher: " + x.halle + ", " + zahl(x.km) }),
          h("small", { class: "meta", style: "display:block", text: "Jetzt: " + sp.halle + ", " + (x.neu.art === "luftlinie" ? "etwa " : "") + zahl(x.neu.km) })]),
        h("span", { class: "km-halle-knoepfe" }, [
          h("button", { type: "button", class: "anfrage", text: "Übernehmen", onclick: function () { uebernehmen(sp); fertig("Kilometer angepasst ✓"); } }),
          h("button", { type: "button", class: "mg-neben", text: "So lassen", onclick: function () { speichereEinsatz(sp, { halle: sp.halle }); fertig("Bleibt bei " + zahl(x.km) + " ✓"); } })])]));
    });
    if (liste.length > 1) karte.appendChild(h("button", { type: "button", class: "mg-neben", text: "Alle " + liste.length + " übernehmen", onclick: function () {
      liste.forEach(uebernehmen); fertig("Kilometer angepasst ✓"); } }));
    return karte;
  }

  function speichereEinsatz(spiel, aenderung, sofort) {
    // Was die App selbst eintraegt (Vorschlag mit Herkunftsvermerk), meldet
    // sich nicht: beim Oeffnen der Abrechnung stand sonst jedes Mal
    // "Gespeichert ✓" ueber der Liste, ohne dass man etwas getan hatte.
    var leise = stillSpeichern || !!(aenderung && aenderung.herkunft && Object.keys(aenderung.herkunft).some(function (f) { return aenderung.herkunft[f]; }));
    var alt = einsaetze[spiel.kennung] || {};
    if (aenderung && "bezahlt" in aenderung && !aenderung.bezahlt && alt.bezahlt && !stillSpeichern) rechnungWiederOffen(spiel.kennung);
    var zeile = Object.assign({
      user_id: session.user.id, kennung: spiel.kennung, beginn: spiel.beginn,
      liga: spiel.liga, paarung: spiel.paarung, halle: kmGehoertZu(spiel, alt, aenderung), rolle: spiel.rolle,
      km: alt.km != null ? alt.km : null, km_satz: profil.km_satz != null ? profil.km_satz : null,
      verguetung: alt.verguetung != null ? alt.verguetung : null,
      auslagen: alt.auslagen != null ? alt.auslagen : null,
      ausgefallen: !!alt.ausgefallen, uebergreifend: !!alt.uebergreifend,
      notiz: alt.notiz || null
    }, alt.id ? { id: alt.id } : {}, alt.belege !== undefined ? { belege: alt.belege } : {},
       // Neue Spalten (v14) nur mitschicken, wenn sie gebraucht werden - sonst
       // scheitert jedes Speichern, solange das Schema nicht nachgezogen ist
       alt.verpflegung != null ? { verpflegung: alt.verpflegung } : {}, alt.privat ? { privat: true } : {},
       // Wie bei verpflegung: nur mitschicken, wenn gesetzt - sonst
       // scheitert jedes Speichern, solange v41 nicht eingespielt ist
       alt.bezahlt != null ? { bezahlt: alt.bezahlt } : {}, aenderung);
    // Woher ein Wert stammt (v48). Wer ein Feld von Hand aendert,
    // bestaetigt es damit - der Vermerk faellt weg. Was nicht drinsteht,
    // gilt als geprueft.
    var herkunft = Object.assign({}, alt.herkunft || {});
    if (aenderung.herkunft === null) herkunft = {};          // alles bestaetigt
    else if (aenderung.herkunft) Object.assign(herkunft, aenderung.herkunft);
    else Object.keys(aenderung).forEach(function (f) { delete herkunft[f]; });
    Object.keys(herkunft).forEach(function (f) { if (!herkunft[f]) delete herkunft[f]; });
    // Wie bei verpflegung und bezahlt: nur mitschicken, wenn gefuellt -
    // sonst scheitert jedes Speichern, solange v48 nicht eingespielt ist.
    if (Object.keys(herkunft).length) zeile.herkunft = herkunft;
    // Leer heisst bestaetigt - das muss ausdruecklich hin, sonst bleibt der
    // alte Vermerk in der Datenbank stehen (ein Upsert schreibt nur, was
    // mitkommt). Ohne die Spalte bleibt das Feld ganz weg.
    else if (herkunftSpalte) zeile.herkunft = null;
    else delete zeile.herkunft;
    einsaetze[spiel.kennung] = zeile;
    aktualisiereSummen();
    aktualisiereZeile(spiel);
    // Ab hier ist die Aenderung sicher: sie liegt lokal, bevor sie losgeht.
    vormerken(zeile);
    clearTimeout(speicherTimer[spiel.kennung]);
    function senden() {
      sb.from("einsaetze").upsert(zumSenden(zeile), { onConflict: "user_id,kennung" }).select().then(function (r) {
        if (r.error) {
          vormerkenWeg(spiel.kennung);
          inWarteschlange(zeile, netzFehler(r.error) ? "netz" : "fehler");
          if (!netzFehler(r.error)) meldung("Speichern hat gerade nicht geklappt (" + fehlerText(r.error) + "). Die Änderung liegt auf Wiedervorlage.", "warn");
          return;
        }
        vormerkenWeg(spiel.kennung);
        if (r.data && r.data[0] && r.data[0].id) einsaetze[spiel.kennung].id = r.data[0].id;
        if (!leise) kurzMeldung("Gespeichert ✓", "gut");
      }).catch(function (e) {
        vormerkenWeg(spiel.kennung);
        inWarteschlange(zeile, netzFehler(e) ? "netz" : "fehler");
        if (!netzFehler(e)) meldung("Speichern hat gerade nicht geklappt (" + fehlerText(e) + "). Die Änderung liegt auf Wiedervorlage.", "warn");
      });
    }
    if (sofort) senden();
    else speicherTimer[spiel.kennung] = setTimeout(senden, 600);
  }

  // Die Abrechnung ist eine private Aufstellung - es gibt keinen Status
  // "offen/abgerechnet" mehr; zaehlt nur, ob Vergütung und km erfasst sind.
  function summen(spiele, filter) {
    // "spiele" sind alle mit einem Eintrag - sie gehen in den Saldo ein,
    // auch wenn nur Kilometer drinstehen. "mitBetrag" sind die, bei denen
    // wirklich eine Verguetung steht. Beides getrennt zu zaehlen klingt
    // kleinlich, war aber noetig: die Zeile hiess "Spiele mit Betrag" und
    // zeigte die erste Zahl.
    var s = { spiele: 0, mitBetrag: 0, km: 0, kmAbr: 0, fahrt: 0, verg: 0, ausl: 0, verpf: 0 };
    spiele.forEach(function (sp) {
      if (filter && !filter(sp)) return;
      var e = einsaetze[sp.kennung];
      if (!e) return;
      // Kommende Spiele haben seit Fassung 281 ihre Vorschlaege schon
      // vorab. Gezaehlt wird trotzdem nur, was gespielt ist - oder schon
      // bezahlt: sonst stuende im Netto Geld, das es noch nicht gibt.
      if (!e.bezahlt && new Date(sp.beginn) > new Date()) return;
      s.spiele++;
      s.km += e.km || 0;
      // Die Kilometer, mit denen fahrtkosten() rechnet. Bis 1.81 nannte der
      // Jahresabschluss s.km: km mal Satz ergab nicht den Betrag daneben,
      // bei Hin- und Rueckweg nur die Haelfte.
      s.kmAbr += (profil && (profil.km_modell || "einfach") !== "einfach") ? (e.km || 0) * 2 : Math.floor(e.km || 0);
      s.fahrt += fahrtkosten(e);
      var roh = betragFuer(sp, e).betrag;
      if (roh != null) s.mitBetrag++;
      s.verg += roh || 0; s.ausl += e.auslagen || 0; s.verpf += e.verpflegung || 0;
    });
    return s;
  }

  // Netto fuer die Steuer: Einnahmen sind die Pauschalen nach der
  // Gebuehrenordnung, alles, was man dafuer ausgibt, geht ab. Eine
  // Funktion fuer die Summen und eine fuer das einzelne Spiel - an vier
  // Stellen ausgerechnet, haette eine davon wieder addiert, wie es
  // Aufstellung und Jahresabschluss bis Fassung 280 taten.
  function netto(s) { return s.verg - s.fahrt - s.verpf - s.ausl; }
  function nettoSpiel(sp, e) {
    e = e || {};
    return (betragFuer(sp, e).betrag || 0) - fahrtkosten(e) - (e.verpflegung || 0) - (e.auslagen || 0);
  }

  // Summen als Zeilen: auf dem Handy passt "Fahrtkosten" neben den Betrag,
  // im Kachelraster brach die Beschriftung um und lief ineinander.
  function summenBox(titel, s, monate) {
    var box = h("div", {}, [h("h3", { class: "abschnitt", text: titel })]);
    var einfach = (profil.km_modell || "einfach") === "einfach";
    var karte = h("div", { class: "karte summenliste" });
    karte.appendChild(h("div", { class: "kopfzahl" }, [
      h("b", { text: euro(netto(s)) }),
      h("span", { text: "Netto · " + s.spiele + (s.spiele === 1 ? " Spiel" : " Spiele") })
    ]));
    // Die fuenf Zeilen darunter sind die Rechnung - der Satz sagt, welche.
    karte.appendChild(h("p", { class: "woher-zeile", text: "Einnahmen nach Gebührenordnung minus Fahrtkosten, Verpflegungsmehraufwand und Auslagen." }));
    [["Einnahmen (Pauschalen)", euro(s.verg)],
     ["− Fahrtkosten", euro(s.fahrt)],
     [einfach ? "Strecke (einfach)" : "Strecke (hin und zurück)", Math.round(einfach ? s.km : s.km * 2) + " km"],
     ["− Verpflegungsmehraufwand", euro(s.verpf)],
     ["− Auslagen", euro(s.ausl)]
    ].forEach(function (p) {
      karte.appendChild(h("div", { class: "reihe-zahl" }, [h("span", { text: p[0] }), h("b", { text: String(p[1]) })]));
    });
    var z = h("div", { class: "reihe-zahl tippbar" }, [
      h("span", { text: s.mitBetrag === s.spiele ? "Spiele mit Betrag" : "Spiele mit Betrag (von " + s.spiele + ")" }),
      h("b", { text: String(s.mitBetrag) })]);
    z.title = "Antippen: alle Spiele zeigen";
    z.addEventListener("click", function () { nurOffene = false; rendereAbrechnung(); });
    karte.appendChild(z);
    box.appendChild(karte);
    if (monate) box.appendChild(monatsBalken(monate));
    return box;
  }

  // Balken je Monat: Verguetung und km
  function monatsBalken(monate) {
    var max = Math.max.apply(null, monate.map(function (m) { return m.verg; }).concat([1]));
    var box = h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { text: "Monate im Überblick" })]);
    var innen = h("div", { class: "balken", style: "padding:6px 0 4px" });
    monate.forEach(function (m) {
      if (!m.spiele) return;
      var reihe = h("div", { class: "reihe" });
      var links = h("div", { text: MONATE[m.monat].slice(0, 3) + " · " + m.spiele + (m.spiele === 1 ? " Spiel" : " Spiele") + " · " + Math.round(m.km) + " km" });
      var strich = h("i"); strich.style.width = Math.max(4, Math.round(m.verg / max * 100)) + "%"; links.appendChild(strich);
      reihe.appendChild(links); reihe.appendChild(h("em", { text: euro(m.verg) }));
      innen.appendChild(reihe);
    });
    box.appendChild(innen);
    return box;
  }

  function aktualisiereSummen() {
    var alt = wurzel && wurzel.querySelector(".mg-summenblock");
    if (!alt) return;
    var spiele = saisonSpiele(gewaehlteSaison), alle = alleSpiele();
    var jahre = [];
    spiele.forEach(function (sp) { var j = new Date(sp.beginn).getFullYear(); if (jahre.indexOf(j) < 0) jahre.push(j); });
    if (!jahre.length) jahre.push(new Date().getFullYear());
    // Oben nur das Wesentliche: Vergütung, Fahrtkosten, offen. Der Rest klappt auf.
    var sS = summen(spiele);
    // Was noch nicht abgehakt ist - die eigentliche Frage beim Blick in
    // die Abrechnung: was steht noch aus?
    // Abgehakt ist abgehakt - auch ein Spiel, das erst noch kommt. Vorher
    // fiel die Zukunft ganz heraus: die Zeile trug gross "bezahlt", der
    // Balken darueber sagte "0,00 € bezahlt". Was noch aussteht, zaehlt
    // dagegen weiter nur bei gespielten Spielen - das ist die Frage, die
    // man beim Blick in die Abrechnung hat.
    var jetzt = new Date(), offenBetrag = 0, offenN = 0, bezahltBetrag = 0;
    // Was offen ist, teilt sich noch einmal: mit Rechnung ist es
    // unterwegs, ohne Rechnung liegt es bei einem selbst. Solange die
    // Rechnungsliste fehlt (aufRechnung ist null), bleibt es ungeteilt.
    var abzurechnen = 0, unterwegs = 0;
    spiele.forEach(function (sp) {
      var e = einsaetze[sp.kennung];
      if (e && e.bezahlt) { bezahltBetrag += betragFuer(sp, e).betrag || 0; return; }
      if (new Date(sp.beginn) > jetzt) return;
      offenN++;
      var b = e ? (betragFuer(sp, e).betrag || 0) : 0;
      offenBetrag += b;
      if (hatRechnung(sp)) unterwegs += b; else abzurechnen += b;
    });
    // Vier Kacheln, ein Balken, drei Knoepfe - erst dann das erste Spiel.
    // Im neuen Design steht oben nur, was man wissen will: was unterm
    // Strich bleibt, und was noch aussteht. Verguetung, Kosten und die
    // Aufschluesselung stehen einen Tipp weiter unter "Weitere".
    var kopf = h("div", { class: "karte mg-kopfsaldo tippbar" }, [
      h("b", { text: euro(netto(sS)) }),
      // Der Geldweg darunter rechnet in Verguetungen, diese Karte
      // nach Abzug der Kosten. Dass die Zahlen nicht aufgehen, hat
      // einen Grund - er gehoert danebengeschrieben.
      h("span", { text: "netto · Einnahmen minus Fahrt, Verpflegung und Auslagen" })
    ]);
    kopf.title = "Antippen: Vergütung, Kosten und Steuerjahre";
    kopf.addEventListener("click", function () { panelOeffnen("detail", false); });
    var neu = h("div", { class: "mg-summenblock" }, [kopf]);
    // Nur zeigen, wenn es etwas zu zeigen gibt. Bei null Prozent sagt
    // der Balken "0,00 EUR bezahlt - 1.320,00 EUR offen", und die Zeile
    // direkt darunter sagt dieselbe Zahl noch einmal. Wer noch nie
    // etwas abgehakt hat, saehe das bei jedem Oeffnen.
    var gw = geldweg(abzurechnen, unterwegs, bezahltBetrag, !!aufRechnung, offenBetrag);
    if (gw) neu.appendChild(gw);
    // "Offen: X" stand hier und sagte dieselbe Zahl wie der Balken
    // direkt darueber. Der Betrag und sein Filter sitzen jetzt im
    // Balken; uebrig bleibt die Nachricht, wenn gar nichts mehr
    // aussteht - die sagt der Balken nicht, weil er dann nur noch
    // einen Posten haette.
    if (!offenN && bezahltBetrag > 0) {
      neu.appendChild(h("div", { class: "mg-offenzeile fertig", text: "Alles abgehakt ✓" }));
    }
    // "Pruefen" stand als Knopf in einer Reihe ueber der Liste, ohne zu
    // sagen, ob es etwas zu pruefen gibt. Es ist eine Fundstelle wie die
    // Zeile darueber - also steht es daneben, und nur wenn es etwas zu
    // sehen gibt.
    var abgeh = abgehakt();
    var pruefN = abrechnungPruefen(spiele).filter(function (f) { return !abgeh[f.id]; }).length;
    if (pruefN) {
      var pz = h("button", { type: "button", class: "mg-offenzeile pruef",
        title: "Antippen: die Fundstellen ansehen",
        text: pruefN === 1 ? "1 Stelle zum Nachsehen" : pruefN + " Stellen zum Nachsehen" });
      pz.addEventListener("click", function () {
        panelOeffnen("pruefen", false);
      });
      neu.appendChild(pz);
    }
    // Ein angefangener Rechnungsentwurf ist ebenfalls etwas, das aussteht.
    // Ohne diese Zeile waere er nach dem Zuklappen des Blattes nur noch
    // ueber die Auswahlleiste wiederzufinden.
    var rwN = Object.keys(rechnungWahl).length;
    if (rwN && abrechnungPanel !== "rechnung") {
      var rz = h("button", { type: "button", class: "mg-offenzeile pruef",
        title: "Antippen: weiter an der Rechnung",
        text: "Rechnung angefangen · " + rwN + (rwN === 1 ? " Spiel vorgemerkt" : " Spiele vorgemerkt") });
      rz.addEventListener("click", function () { abrechnungPanel = "rechnung"; panelUnten = false; rendereAbrechnung(); });
      neu.appendChild(rz);
    }
    // Die Rechnungsliste wird nicht mehr hier geholt: dieser Block
    // steht nur in den Stufen zum Nachsehen, und aufRechnung wird in
    // allen gebraucht. Siehe rechnungsstandLaden().
    alt.parentNode.replaceChild(neu, alt);
    // Offenes Detail-Panel mitziehen
    var panel = wurzel.querySelector(".mg-panel");
    if (panel && abrechnungPanel === "detail") { leeren(panel); panel.appendChild(summenDetails()); }
  }
  // Der Weg, den das Geld nimmt. Drei Betraege, die sich nicht
  // ueberschneiden: was noch abzurechnen ist, was auf einer Rechnung
  // unterwegs ist, was angekommen ist. Zusammen ergeben sie alles, was
  // die Saison bringt - anders als die frueheren "Offen" und "Noch
  // abzurechnen", die sich ueberlappten und beide als Gesamtsumme
  // auftraten.
  //
  // Jeder Posten fuehrt dorthin, wo man mit ihm weiterarbeitet: der
  // erste ins Rechnungsblatt, weil ein Betrag ohne Rechnung genau das
  // verlangt, die beiden anderen auf ihre Stufe der Ablaufleiste.
  function geldweg(abzurechnen, unterwegs, angekommen, geteilt, offen) {
    function nur(welche) {
      return function () {
        nurOffene = false; nurUnbezahlt = false; nurOhneRechnung = false; nurErledigt = false; nurUnterwegs = false;
        if (welche === "unbezahlt") nurUnbezahlt = true;
        else if (welche === "unterwegs") nurUnterwegs = true;
        else if (welche === "erledigt") nurErledigt = true;
        rendereAbrechnung();
      };
    }
    var posten = geteilt
      ? [["abzurechnen", abzurechnen, "jetzt", "Rechnung schreiben",
          function () { panelOeffnen("rechnung", true); }],
         ["unterwegs", unterwegs, "warte", "Rechnung ist geschrieben, das Geld fehlt noch", nur("unterwegs")],
         ["angekommen", angekommen, "fertig", "Bezahlt und abgehakt", nur("erledigt")]]
      // Ohne die Rechnungsliste laesst sich "abzurechnen" nicht von
      // "unterwegs" trennen. Lieber ein Posten "offen" als eine
      // Aufteilung, die gleich darauf anders aussieht.
      : [["offen", offen, "jetzt", "Gespielt, Geld noch nicht da", nur("unbezahlt")],
         ["angekommen", angekommen, "fertig", "Bezahlt und abgehakt", nur("erledigt")]];
    var ganz = 0;
    posten.forEach(function (p) { ganz += p[1]; });
    if (ganz <= 0) return null;
    var balken = h("div", { class: "balken-geld" });
    var legende = h("div", { class: "mg-wegliste" });
    // Ein Balken aus einem einzigen Abschnitt ist immer voll und sagt
    // damit nichts - dann bleibt nur der Posten selbst.
    var mitBetrag = posten.filter(function (p) { return p[1] > 0; }).length;
    posten.forEach(function (p) {
      if (p[1] <= 0) return;
      if (mitBetrag > 1) balken.appendChild(h("i", { class: p[2], style: "width:" + (p[1] / ganz * 100) + "%" }));
      var k = h("button", { type: "button", class: "mg-wegposten " + p[2], title: p[3] }, [
        h("b", { text: euro(p[1]) }),
        h("span", { text: p[0] })
      ]);
      k.addEventListener("click", p[4]);
      legende.appendChild(k);
    });
    return h("div", { class: "mg-fortschritt" }, mitBetrag > 1 ? [balken, legende] : [legende]);
  }
  function summenDetails() {
    var spiele = saisonSpiele(gewaehlteSaison), alle = alleSpiele(), sS = summen(spiele);
    var jahre = [];
    spiele.forEach(function (sp) { var j = new Date(sp.beginn).getFullYear(); if (jahre.indexOf(j) < 0) jahre.push(j); });
    if (!jahre.length) jahre.push(new Date().getFullYear());
    var det = h("div", {});
    det.appendChild(summenBox("Saison " + (gewaehlteSaison || ""), sS));
    jahre.sort().reverse().forEach(function (jahr) {
      var monate = [];
      for (var m = 0; m < 12; m++) {
        var s = summen(alle, function (sp) { var d = new Date(sp.beginn); return d.getFullYear() === jahr && d.getMonth() === m; });
        monate.push({ monat: m, spiele: s.spiele, verg: s.verg, km: s.km });
      }
      var sJ = summen(alle, function (sp) { return new Date(sp.beginn).getFullYear() === jahr; });
      var jahrBox = summenBox("Steuerjahr " + jahr, sJ, monate);
      var imJahr = alle.filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr; });
      jahrBox.appendChild(h("div", { class: "zweit", style: "margin-top:8px" }, [
        h("button", { type: "button", text: "Jahr " + jahr + " als CSV", onclick: function () { csvExport(imJahr.slice().sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; }), "Steuerjahr_" + jahr); } }),
        h("button", { type: "button", text: "Jahresblatt drucken", onclick: function () { zeigeJahresblatt(jahr); } }),
        belegeImJahr(jahr).length ? h("button", { type: "button", text: "Belege als ZIP", onclick: function () { belegeZip(jahr, this); } }) : null
      ].filter(Boolean)));
      // Je Steuerjahr ein Block mit Zahlen, Monatsbalken und zwei Knoepfen -
      // offen uebereinander sind das drei Bildschirme, bevor man beim
      // naechsten Jahr ist. Zugeklappt steht die eine Zahl im Deckel, die
      // man sucht; aufgeklappt wird, was man braucht.
      var jd = h("details", { class: "karte bestimmung-block" }, [
        h("summary", {}, [h("span", {}, [
          h("b", { text: "Steuerjahr " + jahr }),
          h("small", { text: sJ.spiele + (sJ.spiele === 1 ? " Spiel · " : " Spiele · ")
            + euro(sJ.verg - sJ.fahrt - sJ.verpf - sJ.ausl) })])])
      ]);
      // Die Ueberschrift steckt jetzt im Deckel, im Block waere sie doppelt.
      var ueber = jahrBox.querySelector("h3.abschnitt");
      if (ueber) ueber.remove();
      jd.appendChild(jahrBox);
      det.appendChild(jd);
    });
    return det;
  }


  // ================================================================
  // Gebuehrenabrechnung: das Formular des EHV NRW als fertiges PDF
  // ================================================================
  // Die eigenen Daten stehen im Konto (profile.einstellungen.rechnung),
  // die Vereinsadressen teilen sich alle Freigeschalteten, und die
  // geschriebenen Rechnungen liegen in "rechnungen" - damit die Nummern
  // fortlaufen und man spaeter nachsehen kann.
  var rechnungGeladen = null, rechnungWahl = {}, vereinAdressen = null, rechnungListe = null, rechnungFertig = null, rechnungForm = null;
  // Beides zusammen vergessen: rechnungListe ist die Liste selbst,
  // aufRechnung die Karte "welches Spiel steht schon auf einer
  // Rechnung". Wer nur die Liste leert, laesst die Leiste mit alten
  // Zahlen stehen - rechnungsstandLaden() kehrt zurueck, solange
  // aufRechnung gesetzt ist.
  // rechnungStand zaehlt jedes Vergessen mit: eine Abfrage, die vorher
  // losging, legt ihr Ergebnis danach nicht mehr ab. Bis Fassung 351 lud
  // die Abrechnung die Liste, waehrend rechnungErzeugen() noch speicherte -
  // die neue Rechnung fehlte dann bis zum naechsten Start.
  var rechnungStand = 0, rechnungLaedt = null, rechnungFehlerGemeldet = false;
  function rechnungenVergessen() { rechnungListe = null; aufRechnung = null; rechnungLaedt = null; rechnungStand++; }
  // Eine geschriebene Rechnung muss in die Liste - sonst fehlt sie in
  // "Deine Rechnungen", im ZIP und in "Geld". Bis Fassung 305 verschluckte
  // rechnungErzeugen() einen Fehler beim Einfuegen (abgelaufene Anmeldung,
  // kurz kein Netz): PDF da, Nummer weitergezaehlt, Zeile weg - ohne ein
  // Wort. Jetzt bleibt sie auf dem Geraet und wird nachgereicht.
  function rechnungSichern(zeile) {
    return speichern(sb.from("rechnungen").insert(zeile)).then(function (r) {
      if (r && r.error) {
        var w = lokalLesen("mg_rechnungen_warten", []) || [];
        w.push(zeile); lokalSchreiben("mg_rechnungen_warten", w);
        meldung("Rechnung " + zeile.nummer + " ist als PDF fertig, konnte aber nicht gespeichert werden ("
          + fehlerText(r.error) + "). Sie liegt auf diesem Gerät und wird beim nächsten Öffnen nachgetragen.", "warn");
      } else {
        rechnungenVergessen();
      }
      return r;
    });
  }
  // Nur einer zur Zeit: rechnungenLaden() laeuft von mehreren Stellen
  // fast gleichzeitig los, und jeder Aufruf reichte dieselbe wartende
  // Rechnung ein - sie stand danach zwei-, dreimal in der Liste.
  // Eigener Name: bis Fassung 364 hiess der Merker wie der von nachreichen().
  // Kam beides zugleich dran (wieder Netz, Aenderungen und Rechnungen
  // warten), bekam der Aufrufer hier ein "true" statt eines Promise.
  var rechnungenReichenNach = null;
  function rechnungenNachreichen() {
    if (rechnungenReichenNach) return rechnungenReichenNach;
    var w = lokalLesen("mg_rechnungen_warten", []) || [];
    if (!w.length || !sb || !session) return Promise.resolve(0);
    var n = 0;
    function erledigt(zeile) {
      var rest = (lokalLesen("mg_rechnungen_warten", []) || []).filter(function (x) {
        return !(x.nummer === zeile.nummer && x.datum === zeile.datum && x.user_id === zeile.user_id);
      });
      lokalSchreiben("mg_rechnungen_warten", rest);
    }
    rechnungenReichenNach = w.reduce(function (p, zeile) {
      return p.then(function () {
        // Kam das erste Einfuegen doch an und nur die Antwort nicht
        // zurueck, stuende die Rechnung sonst doppelt da. Erst nachsehen.
        return sb.from("rechnungen").select("id").eq("user_id", zeile.user_id)
          .eq("nummer", zeile.nummer).eq("datum", zeile.datum).limit(1)
          .then(function (q) {
            if (q && !q.error && q.data && q.data.length) { erledigt(zeile); return; }
            return sb.from("rechnungen").insert(zeile).then(function (r) {
              if (r && r.error) return;
              n++; erledigt(zeile);
            });
          });
      });
    }, Promise.resolve()).then(function () {
      if (n) kurzMeldung(n + (n === 1 ? " Rechnung nachgetragen ✓" : " Rechnungen nachgetragen ✓"), "gut");
      return n;
    }, function () { return n; }).then(function (x) { rechnungenReichenNach = null; return x; });
    return rechnungenReichenNach;
  }
  // Rechnungen ohne Netz (2.08, Beta "rechnungen_offline"): der letzte Stand
  // liegt auf dem Geraet, mit dem Konto, dem er gehoert.
  function rechnungenMerken(liste) {
    var k = "mg_rechnungen_stand";
    if (!ctx.funktion("rechnungen_offline")) { lokalSchreiben(k, null); return; }
    // Passt es nicht in den Speicher, lieber gar kein Stand als ein alter
    if (!lokalSchreiben(k, { konto: session.user.id, stand: Date.now(), liste: liste })) lokalSchreiben(k, null);
  }
  function rechnungenVomGeraet() {
    var g = ctx.funktion("rechnungen_offline") && lokalLesen("mg_rechnungen_stand", null);
    if (!g || !session || g.konto !== session.user.id || !Array.isArray(g.liste)) return null;
    var l = g.liste.slice(); l.stand = g.stand;
    return l;
  }
  function rechnungenStandHinweis() {
    if (!rechnungListe || !rechnungListe.stand) return null;
    var d = new Date(rechnungListe.stand);
    return h("div", { class: "hinweis rechnungen-stand" }, [
      h("span", {}, [h("b", {}, ["Stand vom " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) + ", "
          + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr ", ctx.betaMarke("rechnungen_offline")].filter(Boolean)),
        h("small", { style: "display:block", text: "Deine Rechnungen sind gerade nicht erreichbar, das ist der letzte Stand von diesem Gerät. Neue schreibst du am besten erst danach." })]),
      h("button", { type: "button", class: "anfrage", text: "Neu laden", onclick: function () {
        rechnungenVergessen(); laufListe = null; rendereAbrechnung();
      } })]);
  }
  function rechnungenLaden() {
    // Ein Fehlschlag merkt sich die leere Liste nur kurz. Bis Fassung 351
    // blieb sie bis zum Neustart leer - ein Funkloch beim Oeffnen, und
    // "Deine Rechnungen" zeigte den ganzen Tag nichts.
    if (rechnungListe && !(rechnungListe.fehler && Date.now() - rechnungListe.fehler > 30000)) return Promise.resolve(rechnungListe);
    if (rechnungLaedt) return rechnungLaedt;
    var stand = rechnungStand;
    // 500 statt 40: wer eine alte Rechnung noch einmal braucht, soll
    // sie finden, und 40 reichten nicht einmal fuer zwei Saisons. Ganz
    // ohne Grenze nicht - ein Fehler in den Daten soll nicht die ganze
    // Seite laden.
    //
    // Fehlt gezahlt_am (v54 nicht eingespielt), scheiterte die Abfrage
    // bis Fassung 284 still: keine einzige Rechnung, und nach dem
    // Einspielen standen alle auf einmal als offen da. Jetzt ohne die
    // Spalte noch einmal.
    //
    // Seitenweise statt limit(500): Supabase gibt hoechstens 1000 Zeilen
    // je Abfrage, und mit 500 fielen bei langen Listen die aeltesten
    // Rechnungen still heraus.
    function holen(spalten, von, bisher) {
      von = von || 0; bisher = bisher || [];
      return sb.from("rechnungen").select(spalten).order("datum", { ascending: false }).range(von, von + 999)
        .then(function (r) {
          if (r && r.error) throw r.error;
          var d = (r && r.data) || [];
          bisher = bisher.concat(d);
          return d.length === 1000 ? holen(spalten, von + 1000, bisher) : bisher;
        });
    }
    rechnungLaedt = rechnungenNachreichen().then(function () { return holen("id,nummer,datum,verein,betrag,kennungen,felder,gezahlt_am"); })
      .catch(function (e) {
        if (/gezahlt_am/i.test(String((e && e.message) || ""))) spalteFehlt("rechnungen.gezahlt_am", 54, "Bezahlt-Datum an Rechnungen");
        return holen("id,nummer,datum,verein,betrag,kennungen,felder");
      })
      .then(function (l) {
        if (stand !== rechnungStand) return rechnungenLaden();
        // Bis eben galt der Stand vom Geraet: die Karte "welches Spiel steht
        // auf einer Rechnung" kommt noch daher
        if (rechnungListe && rechnungListe.stand) aufRechnung = null;
        rechnungListe = l; rechnungLaedt = null;
        rechnungenMerken(l);
        // Das Nachtragen darf die Liste nicht mitreissen: ein Fehler darin
        // landete sonst im catch darunter, und die Seite zeigte gar keine
        // Rechnung mehr.
        try { zahlungNachtragen(l); hakenNachtragen(l); nachSpielBezahlen(l); } catch (e) { console.warn("Haken nachtragen:", e); }
        return rechnungListe;
      })
      .catch(function () {
        if (stand !== rechnungStand) return rechnungenLaden();
        // fehler bleibt auch mit einem Stand vom Geraet gesetzt: wer danach
        // fragt, schreibt keine neue Rechnung
        var leer = rechnungenVomGeraet() || []; leer.fehler = Date.now();
        rechnungListe = leer; rechnungLaedt = null;
        if (!rechnungFehlerGemeldet && !leer.stand) {
          rechnungFehlerGemeldet = true;
          meldung("Deine Rechnungen ließen sich gerade nicht laden – die Liste ist unvollständig. Gleich noch einmal versuchen.", "warn");
        }
        return rechnungListe;
      });
    return rechnungLaedt;
  }
  // Bezahlt ist eine Rechnung, wenn der Eingang vermerkt ist - oder wenn
  // jedes Spiel darauf abgehakt ist. Bis Fassung 277 hakte das Schreiben
  // die Spiele ab, ohne gezahlt_am zu setzen; solche Rechnungen standen
  // nach dem Einspielen von v54 alle als offen da.
  function rechnungBezahlt(rg) {
    if (rg.gezahlt_am) return true;
    if (rechnungEntfallen(rg)) return false;
    var k = rg.kennungen || [];
    return k.length > 0 && k.every(function (kn) { var e = einsatzZu(kn); return !!(e && e.bezahlt); });
  }
  // Fassung 358: Das Spiel faellt aus, es kommt kein Geld. Bis dahin ging
  // so eine Rechnung nur mit "Bezahlt" weg, und die Summe stimmte nicht
  // mehr. Loeschen geht nicht: die Nummer ist vergeben, und das PDF liegt
  // vielleicht schon beim Verein. Die Marke steht in "felder", wie
  // offen_gehalten - eine eigene Spalte braucht es dafuer nicht.
  function rechnungEntfallen(rg) { return !!(rg && !rg.gezahlt_am && rg.felder && rg.felder.entfallen); }
  // Wartet noch auf Geld. Nicht "nicht bezahlt": das ist eine entfallene
  // Rechnung auch.
  function rechnungOffen(rg) { return !rechnungBezahlt(rg) && !rechnungEntfallen(rg); }
  // Eine Rechnung kann eine Kennung tragen, die der Betreiber inzwischen
  // mit einer anderen zusammengefuehrt hat (spiel_zusammen).
  function einsatzZu(kn) { return einsaetze[kn] || einsaetze[echteKennung(kn)]; }
  // Gegenrichtung zu zahlungNachtragen(): Eingang vermerkt, aber an keinem
  // einzigen Spiel der Rechnung ein Haken. Das setzt die App selbst nie
  // so - zahlungSetzen() hakt alle zugleich ab. Es entstand, wenn das
  // Einspielen von schema.sql die Haken-Spalte geleert hatte (v18, bis
  // Fassung 351). Ist auch nur eines abgehakt, war das Absicht.
  function fehlendeHaken(liste, es) {
    var aus = [];
    (liste || []).forEach(function (rg) {
      var k = rg.kennungen || [];
      if (!rg.gezahlt_am || !k.length) return;
      if (k.some(function (kn) { var e = es[kn]; return e && e.bezahlt; })) return;
      var wann = new Date(rg.gezahlt_am).toISOString();
      k.forEach(function (kn) { aus.push({ kennung: kn, bezahlt: wann }); });
    });
    return aus;
  }
  // Zwischenspeicher gegen Server: hat dieselbe Zeile (gleiche id, gleiches
  // "geaendert") auf dem Server keinen Haken mehr, auf dem Geraet aber
  // einen, hat sie niemand angefasst - jede Aenderung setzt "geaendert"
  // neu (Trigger v1). Dann hat ein Einspielen die Spalte geleert.
  function hakenAusCache(server, cache) {
    if (!server || !server.length || !("bezahlt" in server[0])) return [];
    var alt = {};
    (cache || []).forEach(function (z) { if (z && z.id) alt[z.id] = z; });
    return server.filter(function (z) {
      var c = alt[z.id];
      return c && typeof c.bezahlt === "string" && !z.bezahlt && c.geaendert && c.geaendert === z.geaendert;
    }).map(function (z) { return { id: z.id, kennung: z.kennung, bezahlt: alt[z.id].bezahlt }; });
  }
  // Ein Haken an einem Spiel, das gerade nicht in alleSpiele() steht
  // (alte Saison noch nicht geladen): dann direkt an der Zeile. Bis
  // Fassung 351 blieb das Spiel in dem Fall einfach offen, waehrend die
  // Rechnung schon als bezahlt dastand.
  function bezahltMarken(liste) {
    var karte = {};
    alleSpiele().forEach(function (sp) { karte[sp.kennung] = sp; });
    var n = 0;
    (liste || []).forEach(function (m) {
      var sp = karte[m.kennung] || karte[echteKennung(m.kennung)];
      if (sp) { speichereEinsatz(sp, { bezahlt: m.bezahlt }, true); n++; return; }
      var e = einsatzZu(m.kennung);
      if (!e || !e.id) return;
      e.bezahlt = m.bezahlt; n++;
      speichern(sb.from("einsaetze").update({ bezahlt: m.bezahlt }).eq("id", e.id));
    });
    return n;
  }
  function hakenNachtragen(liste) {
    if (!sb || !session || !Object.keys(einsaetze || {}).length) return;
    var fehlt = fehlendeHaken(liste, einsaetze);
    if (!fehlt.length) return;
    stillSpeichern = true;
    var n = 0;
    try { n = bezahltMarken(fehlt); } finally { stillSpeichern = false; }
    if (n) kurzMeldung(n + " Haken aus bezahlten Rechnungen wiederhergestellt ✓", "gut");
  }
  // Fassung 352: Eine Rechnung gilt nach dem Spiel als bezahlt - so laeuft
  // es meistens: der Verein zahlt am Spieltag in der Halle. Wer auf eine
  // Ueberweisung wartet, stellt sie zurueck; das merkt sich die Rechnung
  // (felder.offen_gehalten), sonst hakte der naechste Start sie wieder ab.
  // Abschaltbar je Person (einstellungen.rechnung_auto).
  function autoBezahltAn() { return ((profil && profil.einstellungen) || {}).rechnung_auto !== false; }
  // Welche Rechnungen jetzt faellig sind, und mit welchem Tag. "beginnVon"
  // liefert den Anstoss zu einer Kennung, oder null: abgesagt, nicht mehr
  // im Plan oder gerade nicht geladen. Dann bleibt die Rechnung offen, bis
  // man sie selbst abhakt. Bis Fassung 356 zaehlte dort das Rechnungsdatum
  // - eine vorab geschriebene Rechnung fuer ein gestrichenes Spiel galt am
  // naechsten Tag als bezahlt. Das Datum entscheidet nur noch, wenn die
  // Rechnung gar kein Spiel nennt. Drei Stunden nach dem Anstoss ist das
  // Spiel vorbei.
  function nachDemSpiel(liste, beginnVon, jetzt) {
    var heute = isoTag(jetzt), aus = [];
    (liste || []).forEach(function (rg) {
      if (!rg || rg.gezahlt_am || !("gezahlt_am" in rg) || (rg.felder && (rg.felder.offen_gehalten || rg.felder.entfallen))) return;
      var ks = rg.kennungen || [], spaet = null, fehlt = false;
      ks.forEach(function (k) {
        var b = beginnVon(k);
        if (!b || isNaN(b)) fehlt = true;
        else if (!spaet || b > spaet) spaet = b;
      });
      if (ks.length) {
        if (!fehlt && jetzt - spaet >= 3 * 3600000) aus.push({ rg: rg, datum: isoTag(spaet) });
      } else if (rg.datum && String(rg.datum).slice(0, 10) < heute) {
        aus.push({ rg: rg, datum: String(rg.datum).slice(0, 10) });
      }
    });
    return aus;
  }
  // Nicht ueber zahlungSetzen(): das vergisst nach jeder Rechnung die
  // Liste und laedt sie neu - und das Neuladen stiesse diesen Schritt
  // wieder an, waehrend er noch laeuft. Hier wird die geladene Liste
  // selbst nachgefuehrt und am Ende einmal neu gezeichnet.
  var nachSpielLaeuft = false;
  // Abgesagt und nicht vor Ort ausgefallen: dafuer gibt es kein Geld
  function spielEntfaellt(k) {
    return !!(ctx && ctx.istAbgesagt && ctx.istAbgesagt(k) && !(einsaetze[k] || {}).ausgefallen);
  }
  function anstossSucher() {
    var karte = {};
    alleSpiele().forEach(function (sp) { karte[sp.kennung] = sp; });
    return function (k) {
      var sp = karte[k] || karte[echteKennung(k)];
      return sp && !spielEntfaellt(sp.kennung) ? new Date(sp.beginn) : null;
    };
  }
  // Warum eine offene Rechnung nicht von selbst abgehakt wird. Erst wenn
  // Archiv und Rechnungen da sind - vorher fehlt jedes Spiel. Bei einer
  // bezahlten zaehlt nur die Absage: die ist sicher, waehrend ein Spiel
  // von vor drei Saisons auch einfach nicht geladen sein kann.
  function offenWeil(rg) {
    if (!aufRechnung || !dbArchiv || !dbArchiv.length) return "";
    var ks = rg.kennungen || []; if (!ks.length) return "";
    if (ks.some(function (k) { return spielEntfaellt(echteKennung(k)); })) return "Spiel abgesagt";
    if (rechnungBezahlt(rg)) return "";
    var von = anstossSucher();
    return ks.some(function (k) { return !von(k); }) ? "Spiel nicht mehr in deinem Plan" : "";
  }
  function nachSpielBezahlen(liste) {
    // Ohne geladenes Profil ist die Einstellung unbekannt - nicht raten,
    // sonst hakte ein frueher Start ab, was jemand abgeschaltet hat.
    if (nachSpielLaeuft || !sb || !session || !profil || !autoBezahltAn() || !Object.keys(einsaetze || {}).length) return;
    var faellig = nachDemSpiel(liste, anstossSucher(), new Date());
    if (!faellig.length) return;
    nachSpielLaeuft = true;
    var n = 0, ids = [];
    faellig.reduce(function (p, f) {
      return p.then(function () {
        return speichern(sb.from("rechnungen").update({ gezahlt_am: f.datum }).eq("id", f.rg.id)).then(function (r) {
          if (r && r.error) return;
          f.rg.gezahlt_am = f.datum; n++; ids.push(f.rg.id);
          var wann = new Date(f.datum).toISOString();
          stillSpeichern = true;
          try {
            bezahltMarken((f.rg.kennungen || []).filter(function (k) {
              var e = einsatzZu(k); return !(e && e.bezahlt);
            }).map(function (k) { return { kennung: k, bezahlt: wann }; }));
          } finally { stillSpeichern = false; }
        });
      });
    }, Promise.resolve()).then(function () {
      nachSpielLaeuft = false;
      if (!n) return;
      var text = n === 1 ? "Rechnung nach dem Spiel als bezahlt vermerkt ✓"
        : n + " Rechnungen nach dem Spiel als bezahlt vermerkt ✓";
      // Fassung 353: "Ansehen" fuehrt zu genau diesen Rechnungen - vorher
      // stand nur die Zahl da, und welche es waren, musste man suchen.
      if (window.zeigeToast) window.zeigeToast(text, "gut", { label: "Ansehen", dauer: 8000, fn: function () { rechnungZeigen(ids); } });
      else kurzMeldung(text, "gut");
      if (inhalt && inhalt.isConnected) rendereAbrechnung();
    }, function () { nachSpielLaeuft = false; });
  }
  // Ein Spiel von Hand wieder offen: haengt es an einer bezahlten
  // Rechnung, ist die Rechnung es auch. Sonst holte hakenNachtragen() den
  // Haken beim naechsten Start zurueck (bei einer Rechnung mit einem
  // einzigen Spiel - dem Normalfall - immer). Die anderen Spiele darauf
  // bleiben, wie sie sind.
  function rechnungWiederOffen(k) {
    var rg = rechnungZu(k) || rechnungZu(echteKennung(k));
    if (!rg || !rg.gezahlt_am || !rg.id) return;
    var f = Object.assign({}, rg.felder || {}, { offen_gehalten: true });
    rg.gezahlt_am = null; rg.felder = f;
    speichern(sb.from("rechnungen").update({ gezahlt_am: null, felder: f }).eq("id", rg.id)).then(ging);
  }
  // Rechnungen aus Fassungen vor den gespeicherten Feldern lassen sich
  // nicht neu bauen. Seit 352 kann "felder" auch nur die Marke
  // offen_gehalten tragen - das ist noch keine baubare Rechnung.
  function rgBaubar(rg) { var f = rg && rg.felder; return !!(f && (f.zeilen || f.name || f.verein)); }
  // ... und dann gleich in der Datenbank nachtragen, damit Liste,
  // Startseite und Leiste dasselbe sagen. Datum: das letzte Abhaken.
  // Nur, wenn die Einsaetze schon da sind - sonst wuesste man es nicht.
  function zahlungNachtragen(liste) {
    if (!Object.keys(einsaetze || {}).length) return;
    (liste || []).forEach(function (rg) {
      if (rg.gezahlt_am || !("gezahlt_am" in rg) || !rechnungBezahlt(rg)) return;
      var spaet = "";
      rg.kennungen.forEach(function (kn) { var b = String(einsatzZu(kn).bezahlt || ""); if (b > spaet) spaet = b; });
      var tag = (spaet || new Date().toISOString()).slice(0, 10);
      rg.gezahlt_am = tag;
      speichern(sb.from("rechnungen").update({ gezahlt_am: tag }).eq("id", rg.id));
    });
  }
  // Dokumentenscanner - erst beim ersten Scan geladen
  var scannerGeladen = null;
  function ladeScanner() {
    if (ctx && ctx.nutzen) ctx.nutzen("scan");
    if (!scannerGeladen) {
      scannerGeladen = new Promise(function (ok, nein) {
        if (window.Scan) return ok(window.Scan);
        var s = document.createElement("script"); s.src = "scan.js?v=5";
        s.onload = function () { ok(window.Scan); };
        s.onerror = function () { scannerGeladen = null; nein(new Error("scan.js nicht ladbar")); };
        document.head.appendChild(s);
      });
    }
    return scannerGeladen;
  }
  // Liefert eine Datei (JPEG, bei mehreren Seiten PDF) oder null. Mit
  // belege darf jede Seite ein eigener Beleg sein: dann eine Liste.
  // sp: zu welchem Spiel, damit ein angefangener Scan nicht beim falschen landet.
  // Ein Dokument heisst nach dem Spiel (2.22), ein Beleg nach Art und Betrag.
  function scanName(titel, paarung, beginn) {
    var art = String(titel || "").replace(/ scannen$/, ""), d = new Date(beginn);
    if (!paarung || !art || /^(Beleg|Seite)/.test(art) || isNaN(d)) return "";
    var wer = String(paarung).replace(/[^0-9A-Za-zÀ-ž .,&()'–-]+/g, " ").replace(/ +/g, " ").trim().slice(0, 80);
    return (art === "Sonstiges" ? "Dokument" : art) + " " + wer + ", " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function scannen(titel, belege, sp) {
    return ladeScanner().then(function (S) {
      return S.oeffnen({ titel: titel, name: sp ? scanName(titel, sp.paarung, sp.beginn) : "", belege: !!belege, konto: session ? session.user.id : null, spiel: sp ? { kennung: sp.kennung || echteKennung(kennungVon(sp)), paarung: sp.paarung || "" } : null, datum: belege ? belegDatum : null, pdf: function (bilder) { return ladeRechnung().then(function (R) { return R.blatt([], null, bilder); }); } });
    }).catch(function (e) { meldung("Der Scanner ließ sich nicht öffnen: " + (e && e.message ? e.message : e), "warn"); return null; });
  }
  function ladeRechnung() {
    if (!rechnungGeladen) {
      rechnungGeladen = new Promise(function (ok, nein) {
        if (window.Rechnung) return ok(window.Rechnung);
        var s = document.createElement("script"); s.src = "rechnung.js?v=5";
        s.onload = function () { ok(window.Rechnung); };
        s.onerror = function () { rechnungGeladen = null; nein(new Error("rechnung.js nicht ladbar")); };
        document.head.appendChild(s);
      });
    }
    return rechnungGeladen;
  }
  // Anschrift aus dem Profil in Strasse und "PLZ Ort" zerlegen: im Profil
  // steht eine Zeile ("Musterweg 1, 45127 Essen"), die Rechnung hat zwei Felder.
  function anschriftTeile(text) {
    var t = String(text || "").split(",");
    if (t.length < 2) return { strasse: String(text || "").trim(), plz_ort: "" };
    return { strasse: t.slice(0, -1).join(",").trim(), plz_ort: t[t.length - 1].trim() };
  }
  // Rechnungsdaten kommen aus dem Profil - Name und Anschrift stehen nur
  // dort, damit sie nicht an zwei Stellen gepflegt werden muessen. Nur was
  // die Rechnung zusaetzlich braucht (Verein, Nummern, Kleinunternehmer),
  // liegt in den Einstellungen.
  function rechnungDaten() {
    // Reihenfolge: eigene Spalte (ab v30), altes Feld "einstellungen". Die
    // Sicherung auf dem Geraet zaehlt seit 1.78 nicht mehr: sie wusste nicht,
    // wem sie gehoert, und waere beim naechsten Konto gelandet.
    var e = (profil && profil.einstellungen) || {};
    var quelle = (profil && profil.rechnung) || e.rechnung || {};
    var r = {}; Object.keys(quelle).forEach(function (k) { r[k] = quelle[k]; });
    if (!r.name) r.name = (profil && profil.name) || "";
    if (!r.strasse && !r.plz_ort) {
      var a = anschriftTeile(profil && profil.heimat);
      r.strasse = a.strasse; r.plz_ort = a.plz_ort;
    }
    return r;
  }
  function rechnungDatenSpeichern(obj) {
    if (!session) return Promise.resolve(false);
    lokalSchreiben("mg_rechnung", obj);
    if (profil) profil.rechnung = obj;
    return speichern(sb.from("profile").upsert({ id: session.user.id, rechnung: obj }))
      .then(function (r) {
        if (r && r.error) {
          meldung(fehlerText(r.error) + (/rechnung/.test(r.error.message || "") ? ", schema.sql (v30) ausführen." : ""), "warn");
          return false;
        }
        return true;
      });
  }

  // Aus einer Sicherung zurueckspielen
  function rechnungEinlesen(obj) {
    if (!obj || typeof obj !== "object") return Promise.resolve(false);
    return rechnungDatenSpeichern(obj);
  }

  // Einmalig nachziehen, was noch im alten Feld liegt.
  // So sind die Daten wieder da, die der alte Fehler weggeschrieben hat.
  function rechnungRetten() {
    if (!session || !profil || profil.rechnung) return;
    var alt = profil.einstellungen && profil.einstellungen.rechnung;
    if (!alt || !Object.keys(alt).length) return;
    profil.rechnung = alt;
    speichern(sb.from("profile").upsert({ id: session.user.id, rechnung: alt }));
  }
  function vereinAdressenLaden() {
    if (vereinAdressen) return Promise.resolve(vereinAdressen);
    // Die Aliase stehen in der Vorschlagsliste - dieselbe Datei, aus der
    // die Anschriften eingelesen werden.
    var aliase = holeJson("vereine-vorschlag.json", null).then(function (v) {
      vereinAliaseSetzen(v);
      vereinVorschlaege = (v && v.vereine) || [];
    }, function () {});
    // Fehlt die Tabelle (v62 nicht eingespielt), bleibt es bei null
    // Bestaetigungen - die Anschriften selbst muessen trotzdem kommen.
    var stimmen = Promise.resolve(sb.from("vereine_bestaetigungen").select("*"))
      .then(function (r) { return (r && r.data) || []; }, function () { return []; });
    // Fassung 343 (v76): Vereine, an die keine Rechnung geht - in der App
    // gepflegt, nicht nur in der Vorschlagsdatei. Fehlt die Tabelle: keine.
    var ignoriert = Promise.resolve(sb.from("vereine_ignoriert").select("verein"))
      .then(function (r) { return r && !r.error ? (r.data || []) : []; }, function () { return []; });
    return Promise.all([sb.from("vereine_adressen").select("*"), aliase, stimmen, ignoriert]).then(function (r) {
      vereineIgnoriert = (r[3] || []).map(function (z) { return z.verein; }).filter(Boolean);
      vereineIgnoriert.forEach(function (k) { keineVereine[vereinSchluessel(k)] = 1; });
      vereinAdressen = {};
      vereinStimmen = {};
      (r[2] || []).forEach(function (b) { (vereinStimmen[b.verein] = vereinStimmen[b.verein] || []).push(b); });
      ((r[0] && r[0].data) || []).forEach(function (v) { vereinAdressen[v.verein] = v; });
      vereinBekanntDazu(Object.keys(vereinAdressen));
      return vereinAdressen;
    }).catch(function () { vereinAdressen = {}; return vereinAdressen; });
  }
  // Heimverein eines Spiels: alles vor dem Gedankenstrich
  function heimVereinVon(spiel) {
    var p = String(spiel.paarung || "");
    var t = p.split(/\s+[-\u2013]\s+/);
    return (t[0] || p).trim();
  }
  function gastVereinVon(spiel) {
    var p = String(spiel.paarung || "");
    var t = p.split(/\s+[-\u2013]\s+/);
    return (t[1] || "").trim();
  }
  function euroZahl(n) { return (Math.round(n * 100) / 100).toFixed(2).replace(".", ","); }

  // Betrag fuer die Rechnung: aus der eigenen Abrechnung, sonst nach der
  // Gebuehrenordnung geschaetzt - damit sich auch kommende Spiele abrechnen
  // lassen, bevor man sie erfasst hat.
  function rechnungBetrag(sp) {
    var e = einsaetze[sp.kennung];
    if (e) {
      var b = betragFuer(sp, e);
      if (b.betrag != null) { b.geschaetzt = false; return b; }
    }
    // Hier stand grundgebuehr() - die Gebuehrenordnung allein. Alle sechs
    // anderen Stellen rechnen mit sollBetrag(): erst die eigene Regel,
    // dann die Ordnung. Die Rechnung war die einzige Ausnahme, und sie
    // ist die, die das Haus verlaesst. Zwei Folgen hatte das:
    //   * ein eigener Satz stand ueberall, nur nicht auf der Rechnung,
    //   * und wo die Ordnung nichts hergibt (unbekannte Liga - genau
    //     dafuer gibt es eigene Regeln), fehlte das Spiel in der Auswahl
    //     ganz, weil rechnungSpiele() nach "Betrag != null" filtert.
    var g = sollBetrag(sp);
    if (g == null) return null;
    var zeit = inGebuehrSaison(sp, function () {
      return zeitzuschlag(sp) && gebuehren && gebuehren.zuschlag_zeit ? g * ((gebuehren.zuschlag_zeit.prozent || 0) / 100) : 0;
    });
    return { grund: g, zeit: zeit, ueber: 0, ausfall: 0, betrag: g + zeit, geschaetzt: true };
  }

  function rechnungSpiele() {
    return alleSpiele().filter(function (sp) { return rechnungBetrag(sp) != null; })
      .sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; }).slice(0, 80);
  }

  // Alles, was auf dem Formular steht, liegt hier - damit ein Neuzeichnen
  // (Haken gesetzt, Spiel dazu) nichts von Hand Eingetragenem wegwirft.
  function rechnungFormLeer() {
    return { verein: "", name: "", strasse: "", plz_ort: "",
             zeilen: [["", ""], ["", ""], ["", ""]],
             datum: new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
             ort: "", klasse: "", pauschale: "", zuschlag: "", klein: null, kennungen: [],
             nummer: "", nummerManuell: false };
  }
  // Aus der Auswahl ableiten, was ableitbar ist - von Hand Geaendertes am
  // Empfaenger bleibt stehen, solange der Verein derselbe ist.
  function rechnungFormAusWahl() {
    var f = rechnungForm || rechnungFormLeer();
    var gewaehlt = Object.keys(rechnungWahl).map(function (k) { return rechnungWahl[k]; })
      .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
    if (!gewaehlt.length) { f.kennungen = []; if (!f.nummerManuell) f.nummer = nummerVorschlag(f); return f; }
    var verein = heimVereinVon(gewaehlt[0]);
    if (f.verein !== verein) { f.verein = verein; f.name = verein; f.strasse = ""; f.plz_ort = ""; f._adresseHolen = true; }
    f.zeilen = [0, 1, 2].map(function (i) {
      var sp = gewaehlt[i];
      return sp ? [heimVereinVon(sp), gastVereinVon(sp)] : (f.zeilen[i] && !f.kennungen.length ? f.zeilen[i] : ["", ""]);
    });
    var d0 = new Date(gewaehlt[0].beginn);
    f.datum = d0.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    f.ort = gewaehlt[0].halle || "";
    f.klasse = gewaehlt[0].liga || "";
    var p = 0, z = 0;
    gewaehlt.forEach(function (sp) { var b = rechnungBetrag(sp); p += (b.betrag || 0) - (b.zeit || 0); z += b.zeit || 0; });
    f.pauschale = (Math.round(p * 100) / 100).toFixed(2);
    f.zuschlag = z ? (Math.round(z * 100) / 100).toFixed(2) : "";
    f.kennungen = gewaehlt.map(function (sp) { return sp.kennung; });
    if (!f.nummerManuell) f.nummer = nummerVorschlag(f);
    return f;
  }

  // Vorschlag fuer die laufende Nummer. Das Jahr kommt aus dem Spiel (eine
  // Rechnung fuer ein Spiel im Dezember gehoert in dessen Jahr), die Zahl
  // dahinter aus dem, was in diesem Jahr schon geschrieben wurde. Wer eine
  // andere Nummer braucht, schreibt sie einfach ins Feld.
  function nummerVorschlag(f) {
    var k = ((f && f.kennungen) || [])[0], sp = k && rechnungWahl[k];
    var jahr = (sp ? new Date(sp.beginn) : new Date()).getFullYear();
    var praefix = laufPraefix(jahr);
    // Frueher stand hier Math.max(hoechste + 1, stamm.nummer). Damit
    // verlor die Einstellung im Profil immer, sobald sie kleiner war als
    // die hoechste schon vergebene Nummer - wer von 005 auf 002 zurueck
    // wollte, bekam weiter 005, ohne jeden Hinweis.
    //
    // Der gespeicherte Zaehler ist die Ansage des Nutzers: rechnungErzeugen()
    // zaehlt ihn nach jeder Rechnung selbst hoch, er ist also im Normalfall
    // ohnehin hoechste + 1. Weicht er ab, hat ihn jemand absichtlich
    // gesetzt. Nur wenn gar keiner da ist, zaehlt die Liste.
    // Doppelte Nummern faengt nummerPruefen() ab - mit einem Knopf auf die
    // naechste freie.
    return praefix + String(zaehlerStand(praefix)).padStart(3, "0");
  }
  // ---- Zaehler der Rechnungsnummern (1.94) -------------------------------
  // Es gibt einen Zaehler, aber je Jahr eine eigene Reihe. "nummer_fuer" haelt
  // fest, zu welcher er gehoert; aeltere Staende haben das Feld nicht, dann
  // verraet es die Liste: passt der Zaehler genau hinter die letzte Nummer
  // eines anderen Jahres, gehoert er dorthin. Sonst begann 2027 bei 041.
  function zaehlerGilt(praefix) {
    var stamm = rechnungDaten(), gesetzt = parseInt(stamm.nummer, 10);
    if (!(gesetzt > 0)) return false;
    if (stamm.nummer_fuer) return stamm.nummer_fuer === praefix;
    if (gesetzt === laufHoechste(praefix) + 1) return true;
    return !(rechnungListe || []).some(function (rg) {
      var t = nummerTeile(rg.nummer);
      return t && t.praefix !== praefix && t.praefix.replace(/\d{4}/, "") === praefix.replace(/\d{4}/, "") && t.zahl + 1 === gesetzt
        && laufHoechste(t.praefix) === t.zahl;
    });
  }
  // Die Zahl, die in dieser Reihe als naechste dran ist
  function zaehlerStand(praefix) {
    return zaehlerGilt(praefix) ? parseInt(rechnungDaten().nummer, 10) : laufHoechste(praefix) + 1;
  }
  // Stammdaten, nachdem "nummer" vergeben wurde. Eine kleinere von Hand (eine
  // Luecke gefuellt) schiebt den Zaehler nicht weiter - bis 1.93 tat sie es,
  // und danach passte er nie wieder zur letzten Rechnung.
  function zaehlerNach(stamm, nummer) {
    var neu = {}, t = nummerTeile(nummer);
    Object.keys(stamm).forEach(function (k) { neu[k] = stamm[k]; });
    if (!t) return neu;
    var jahr = (t.praefix.match(/\d{4}/) || [])[0];
    if (t.praefix !== laufPraefix(jahr || new Date().getFullYear())) return neu;
    // Im Januar noch eine Rechnung vom Dezember: der Zaehler bleibt im neuen Jahr
    if (stamm.nummer_fuer && stamm.nummer_fuer > t.praefix && parseInt(stamm.nummer, 10) > 0) return neu;
    neu.nummer = Math.max(zaehlerStand(t.praefix), t.zahl + 1);
    neu.nummer_fuer = t.praefix;
    return neu;
  }
  // Steht der Zaehler weiter als die letzte Rechnung, fehlt dazwischen etwas.
  // Das kann Absicht sein (auf Papier geschrieben), deshalb nur ein Knopf.
  function zaehlerLuecke(praefix) {
    var hoch = laufHoechste(praefix), stand = zaehlerStand(praefix);
    if (!rechnungListe || !hoch || stand <= hoch + 1) return null;
    function name(n) { return praefix + String(n).padStart(3, "0"); }
    return { letzte: name(hoch), naechste: name(hoch + 1), zahl: hoch + 1, stand: name(stand) };
  }
  function zaehlerZurueck(praefix, zahl) {
    return rechnungDatenSpeichern(Object.assign({}, rechnungDaten(), { nummer: zahl, nummer_fuer: praefix }));
  }
  function zaehlerHinweis(praefix, nachher) {
    var l = zaehlerLuecke(praefix); if (!l) return null;
    var k = h("button", { type: "button", class: "textknopf", text: "Mit " + l.naechste + " weitermachen" });
    k.addEventListener("click", function () {
      k.disabled = true;
      zaehlerZurueck(praefix, l.zahl).then(function (ok) { k.disabled = false; if (ok) { kurzMeldung("Die nächste Rechnung ist " + l.naechste + " ✓", "gut"); nachher(); } });
    });
    return h("p", { class: "meta zaehler-luecke", style: "margin:0 0 8px" }, ["Deine letzte Rechnung ist " + l.letzte + ", gezählt wird ab " + l.stand + ". ", k]);
  }
  // Die naechste Nummer, die es mit diesem Praefix noch nicht gibt.
  function naechsteFreieNummer(f) {
    var t = nummerTeile(nummerVorschlag(f));
    return t.praefix + String(laufHoechste(t.praefix) + 1).padStart(3, "0");
  }

  // Von aussen (Spielseite, Abrechnungsliste): dieses Spiel vormerken und das
  // Rechnungsblatt oeffnen.
  // Die Rechnung oeffnen, ohne vorher ein Spiel zu waehlen. Ein schon
  // angefangener Entwurf bleibt stehen - wer hierher kommt, will weiter
  // machen, nicht von vorn anfangen. Welche Spiele daraufkommen, waehlt
  // man im Formular selbst (Schritt "Spiele").
  function rechnungOeffnen() {
    return ladeArchiv().then(function () {
      if (!rechnungForm) rechnungForm = rechnungFormAusWahl();
      abrechnungPanel = "rechnung"; panelUnten = false;
      reiter = "abrechnung";
      rendereAbrechnung();
      setTimeout(function () {
        var p = wurzel.querySelector(".mg-panel");
        if (p) p.scrollIntoView({ block: "start", behavior: "smooth" });
      }, 80);
      return true;
    }).catch(function () { return false; });
  }

  function rechnungSprung(kennung) {
    return ladeArchiv().then(function () {
      var sp = alleSpiele().filter(function (x) { return x.kennung === kennung; })[0];
      if (!sp) { meldung("Spiel nicht gefunden.", "warn"); return false; }
      rechnungWahl = {}; rechnungWahl[kennung] = sp;
      rechnungForm = rechnungFormAusWahl();
      abrechnungPanel = "rechnung";
      rendereAbrechnung();
      setTimeout(function () {
        var p = wurzel.querySelector(".mg-panel");
        if (p) p.scrollIntoView({ block: "start", behavior: "smooth" });
      }, 250);
      return true;
    });
  }

  // Fassung 330: Auswahl und Formular der Rechnung lagen nur im Speicher
  // der Seite - App zu, alles weg. Gesichert bei jeder Eingabe im Blatt,
  // geloescht, sobald die Rechnung geschrieben oder das Formular geleert ist.
  function rechnungEntwurfSichern() {
    if (!rechnungForm) return;
    lokalSchreiben("mg_rechnung_entwurf", { wahl: Object.keys(rechnungWahl), form: rechnungForm, z: Date.now() });
  }
  function rechnungEntwurfWeg() { lokalSchreiben("mg_rechnung_entwurf", null); }
  function rechnungPanel() {
    var box = h("div", { class: "rechnungsblatt" });
    var stamm = rechnungDaten();
    var entwurfZurueck = null;
    if (!rechnungForm && !Object.keys(rechnungWahl).length) {
      var ew = lokalLesen("mg_rechnung_entwurf", null);
      if (ew && ew.form && Date.now() - ew.z < 14 * 864e5) {
        var nachKennung = {}; alleSpiele().forEach(function (sp) { nachKennung[sp.kennung] = sp; });
        (ew.wahl || []).forEach(function (k) { if (nachKennung[k]) rechnungWahl[k] = nachKennung[k]; });
        rechnungForm = ew.form; entwurfZurueck = ew.z;
      }
    }
    if (!rechnungForm) rechnungForm = rechnungFormAusWahl();
    box.addEventListener("input", function () { setTimeout(rechnungEntwurfSichern, 0); });
    box.addEventListener("change", function () { setTimeout(rechnungEntwurfSichern, 0); });
    if (entwurfZurueck) box.appendChild(h("div", { class: "hinweis entwurf-zurueck" }, [
      h("span", { text: "Entwurf vom " + new Date(entwurfZurueck).toLocaleDateString("de-DE") + " wiederhergestellt." }),
      h("button", { type: "button", class: "textknopf", text: "Verwerfen", onclick: function () {
        rechnungEntwurfWeg(); rechnungWahl = {}; rechnungForm = rechnungFormLeer(); abrechnungPanel = "rechnung"; rendereAbrechnung();
      } })]));
    var f = rechnungForm;
    if (f.klein === null) f.klein = stamm.klein !== false;
    if (!f.nummer) f.nummer = nummerVorschlag(f);
    function nochmal() { abrechnungPanel = "rechnung"; rendereAbrechnung(); }

    // ---- gerade fertig --------------------------------------------------
    if (rechnungFertig) {
      var fertig = rechnungFertig;
      box.appendChild(h("div", { class: "hinweis gut" }, [
        h("span", {}, [h("b", { text: "Rechnung " + fertig.nummer + " ist fertig." }),
          h("small", { style: "display:block", text: fertig.name })]),
        h("button", { type: "button", class: "anfrage", text: "Teilen / sichern", onclick: function () { pdfHerunterladen(fertig.blob, fertig.name); } })
      ]));
    }

    // Woran man leicht nicht denkt: vergangene Spiele, die weder eine
    // Rechnung haben noch von Hand abgehakt sind. Steht oben, mit einem
    // Tipp zum aeltesten. Wer ein Spiel abhakt, meint "fuer mich
    // erledigt" - dann hat der Hinweis dazu nichts mehr zu sagen.
    rechnungOffenBox = box;
    rechnungOffenZeigen();

    // In der Abrechnungsliste traegt eine Zeile mit gerechneten Werten das
    // Abzeichen "Vorschlag". Hier stand bisher nichts - und das ist die
    // Stelle, an der ein ungepruefter Betrag das Haus verlaesst.
    var ungeprueft = (f.kennungen || []).map(function (k) { return rechnungWahl[k]; })
      .filter(function (sp) {
        if (!sp) return false;
        var b = rechnungBetrag(sp);
        return !!((b && b.geschaetzt) || gerechnetText(einsaetze[sp.kennung]));
      });
    if (ungeprueft.length) {
      // Ein Satz statt einer Warnung: der Betrag steht unten im Schritt
      // "Betraege" zum Ansehen, und das Schreiben bestaetigt ihn
      // (rechnungBestaetigt). "Ein Tipp auf den Wert" zeigte auf nichts.
      box.appendChild(h("p", { class: "meta mg-vorschlag-hinweis", text:
        (ungeprueft.length === 1
          ? "Den Betrag hat die App vorgeschlagen. Bitte unten unter „Beträge“ ansehen. Mit der Rechnung gilt er als geprüft."
          : ungeprueft.length + " Beträge hat die App vorgeschlagen. Bitte unten unter „Beträge“ ansehen. Mit der Rechnung gelten sie als geprüft.") }));
    }

    // ---- Was fehlt noch? ------------------------------------------------
    function betraege() {
      var p = parseFloat(String(f.pauschale).replace(",", ".")) || 0;
      var z = parseFloat(String(f.zuschlag).replace(",", ".")) || 0;
      var ust = f.klein ? 0 : (p + z) * 0.19;
      return { pauschale: p, zuschlag: z, ust: ust, gesamt: p + z + ust, klein: f.klein };
    }
    var stammOk = !!(stamm.name && stamm.strasse && stamm.plz_ort);
    var hatSpiele = !!f.zeilen.filter(function (z) { return z[0] || z[1]; }).length;
    var hatEmpf = !!(f.name && f.strasse && f.plz_ort);
    var hatAngaben = !!(f.nummer && f.datum);
    var hatBetrag = betraege().gesamt > 0;
    // Aufgeklappt ist immer der erste Schritt, der noch offen ist - steht
    // alles, bleibt die Karte zu und man sieht die Rechnung auf einen Blick.
    var offen = !hatSpiele ? 1 : !hatEmpf ? 2 : !hatAngaben ? 3 : !hatBetrag ? 4 : 0;

    // ---- Deine Daten (stehen im Konto) ----------------------------------
    var stammZeile = h("details", { class: "tausch rechnung-steller" }, [
      h("summary", {}, [h("span", { class: "schritt-nr" + (stammOk ? " fertig" : " fehlt"), text: stammOk ? "✓" : "!" }),
        h("span", {}, [h("b", { text: "Deine Daten" }),
          h("small", { text: stammOk ? stamm.name + (stamm.sr_nummer ? " (" + stamm.sr_nummer + ")" : "") + " · " + stamm.plz_ort
                                     : "fehlen noch, hier eintragen" })])])
    ]);
    stammZeile.open = !stammOk;
    stammZeile.appendChild(stammdatenFormular(function () { nochmal(); }));
    box.appendChild(stammZeile);

    var karte = h("div", { class: "karte rechnung-karte" });
    // Vier Schritte, jeder zum Aufklappen: zu sieht man, was drinsteht,
    // offen aendert man es. Der Haken zeigt, was schon vollstaendig ist.
    function gruppe(nr, titel, zusammenfassung, fertigJa) {
      var d = h("details", { class: "tausch rechnung-gruppe" }, [
        h("summary", {}, [
          h("span", { class: "schritt-nr" + (fertigJa ? " fertig" : ""), text: fertigJa ? "✓" : String(nr) }),
          h("span", {}, [h("b", { text: titel }), h("small", { text: zusammenfassung || "noch offen" })])])
      ]);
      d.open = offen === nr;
      karte.appendChild(d);
      return d;
    }
    function feld(schluessel, beschriftung, art) {
      var i = h("input", { type: art || "text", value: f[schluessel] || "" });
      if (art === "number") { i.step = "0.01"; i.min = "0"; }
      i.addEventListener("input", function () { f[schluessel] = i.value; if (art === "number") rechne(); });
      return h("label", { class: "rechnung-feld" }, [h("span", { text: beschriftung }), i]);
    }

    // ---- Schritt 1: Spiele ----------------------------------------------
    // Bei Turnieren und Lehrgaengen gibt es keinen Gast - dann nur den Heimverein.
    var paarungen = f.zeilen.filter(function (z) { return z[0] || z[1]; })
      .map(function (z) { return z[1] ? (z[0] || "?") + " gegen " + z[1] : (z[0] || "?"); });
    var g1 = gruppe(1, "Spiele", paarungen.length ? paarungen.join(" · ") : "noch keins gewählt", hatSpiele);
    g1.appendChild(h("p", { class: "meta", style: "margin:0 0 6px", text: "Bis zu drei Spiele, ein Verein, ein Tag. Kommende Spiele gehen auch, der Betrag kommt dann aus der Gebührenordnung." }));
    // Wer hier steht und acht offene Spiele bei fuenf Vereinen hat, geht
    // diesen Weg fuenfmal. Dann lieber der Lauf.
    var laufOffen = laufBauen();
    // Wie viele Spiele stecken in den Buendeln, und kommt eines davon
    // erst noch? Ohne das stand hier eine Zahl, die der Arbeitskopf
    // zwei Zeilen hoeher anders nannte - er zaehlt Spiele, das hier
    // zaehlt Rechnungen, und kommende Spiele laesst er aus.
    var laufSpiele = 0, laufKuenftig = 0, laufJetzt = Date.now();
    laufOffen.forEach(function (b2) {
      (b2.spiele || []).forEach(function (sp2) {
        laufSpiele++;
        if (new Date(sp2.beginn).getTime() >= laufJetzt) laufKuenftig++;
      });
    });
    if (laufOffen.length > 1) g1.appendChild(h("p", { class: "meta", style: "margin:0 0 6px" }, [
      h("button", { type: "button", class: "textknopf",
        text: "Oder alle auf einmal: " + laufOffen.length + " Rechnungen für "
          + laufSpiele + (laufSpiele === 1 ? " Spiel" : " Spiele")
          + (laufKuenftig ? (laufKuenftig === 1 ? " (eins kommt noch)" : " (" + laufKuenftig + " kommen noch)") : ""),
        onclick: function () {
          laufListe = null; laufFertig = null;
          abrechnungPanel = "lauf"; panelUnten = false; rendereAbrechnung();
        } })]));
    var liste = rechnungSpiele();
    var wahlBox = h("div", { class: "rechnung-wahl" });
    if (!liste.length) wahlBox.appendChild(h("p", { class: "meta", text: "Kein Spiel gefunden, zu dem sich ein Betrag ermitteln lässt." }));
    var jetzt = Date.now();

    function wahlZeile(sp) {
      var b = rechnungBetrag(sp), d = new Date(sp.beginn);
      var e = einsaetze[sp.kennung] || {};
      var c = h("input", { type: "checkbox" });
      c.checked = !!rechnungWahl[sp.kennung];
      c.addEventListener("change", function () {
        if (c.checked) {
          if (Object.keys(rechnungWahl).length >= 3) { c.checked = false; kurzMeldung("Mehr als drei Spiele passen nicht auf das Formular.", "warn"); return; }
          rechnungWahl[sp.kennung] = sp;
        } else delete rechnungWahl[sp.kennung];
        rechnungForm = rechnungFormAusWahl();
        nochmal();
      });
      var zusatz = euro(b.betrag) + (b.geschaetzt ? " · nach Ordnung" : "") + (d.getTime() > jetzt ? " · kommt noch" : "");
      var rg = rechnungZu(sp.kennung);
      if (rg) zusatz += " · Rechnung " + rg.nummer + " ✓";
      else if (e.bezahlt) zusatz += " · abgehakt";
      var l = h("label", { class: "rechnung-zeile" + (e.bezahlt || rg ? " erledigt" : "") }, [
        h("span", {}, [h("b", { text: ctx.amStueck(datumLang(d) + " · " + (sp.liga ? sp.liga + ": " : "") + sp.paarung) }),
                       h("small", { text: (sp.halle || "") + " · " + zusatz })]),
        c]);
      l._kennung = sp.kennung;
      return l;
    }

    // Abgehakte Spiele standen hier weiter wie offene. Sie sind nicht weg -
    // fuer eine zweite Rechnung braucht man sie noch -, aber sie liegen
    // hinter einem Aufklapper.
    var offeneSp = [], erledigt = [];
    liste.forEach(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      // Abgehakt oder schon auf einer Rechnung - beides heisst "durch".
      // Die Rechnungsliste steht erst nach dem Nachladen zur Verfuegung,
      // beim ersten Zeichnen zaehlt nur die Marke.
      (e.bezahlt || rechnungZu(sp.kennung) ? erledigt : offeneSp).push(sp);
    });
    // Kommende Spiele standen ganz oben (Liste nach Datum absteigend) -
    // vor denen, die man gerade abrechnen will. Jetzt erst die gespielten,
    // die kommenden in einem eigenen Aufklapper darunter.
    var jetztWahl = Date.now();
    var kommendSp = offeneSp.filter(function (sp) { return new Date(sp.beginn).getTime() > jetztWahl; });
    offeneSp = offeneSp.filter(function (sp) { return new Date(sp.beginn).getTime() <= jetztWahl; });
    // Frueher endete die Liste stumm nach 25. Sortiert ist sie nach Datum
    // absteigend - versteckt waren also die aeltesten, und das sind die,
    // die am dringendsten auf eine Rechnung gehoeren.
    offeneSp.slice(0, 25).forEach(function (sp) { wahlBox.appendChild(wahlZeile(sp)); });
    if (offeneSp.length > 25) {
      var mehrKnopf = h("button", { type: "button", class: "mg-neben", style: "margin:6px 0",
        text: "Weitere " + (offeneSp.length - 25) + " zeigen (die älteren)" });
      mehrKnopf.addEventListener("click", function () {
        offeneSp.slice(25).forEach(function (sp) { wahlBox.insertBefore(wahlZeile(sp), mehrKnopf); });
        mehrKnopf.remove();
      });
      wahlBox.appendChild(mehrKnopf);
    }
    if (liste.length && !offeneSp.length) {
      wahlBox.appendChild(h("p", { class: "meta", text: kommendSp.length
        ? "Für alle gespielten Spiele ist eine Rechnung geschrieben. Kommende Spiele stehen darunter."
        : "Alles abgehakt. Was noch einmal auf eine Rechnung soll, steht unten." }));
    }
    if (kommendSp.length) {
      var kd = h("details", { class: "tausch rechnung-kommend" },
        [h("summary", { text: kommendSp.length + (kommendSp.length === 1 ? " kommendes Spiel" : " kommende Spiele") + ": Rechnung schon vorbereiten" })]);
      // Das naechste zuerst, nicht das in drei Monaten
      kommendSp.slice().reverse().slice(0, 25).forEach(function (sp) { kd.appendChild(wahlZeile(sp)); });
      if (kommendSp.some(function (sp) { return rechnungWahl[sp.kennung]; })) kd.open = true;
      wahlBox.appendChild(kd);
    }
    if (erledigt.length) {
      var det = h("details", { class: "tausch rechnung-erledigt" },
        [h("summary", { text: erledigt.length + (erledigt.length === 1 ? " Spiel schon abgehakt" : " Spiele schon abgehakt") })]);
      erledigt.slice(0, 25).forEach(function (sp) { det.appendChild(wahlZeile(sp)); });
      wahlBox.appendChild(det);
    }
    g1.appendChild(wahlBox);

    // Doppelansetzung: die uebrigen Spiele desselben Tages beim selben Verein
    if (f.kennungen.length && f.kennungen.length < 3) {
      var erstes = rechnungWahl[f.kennungen[0]];
      var tag = new Date(erstes.beginn).toDateString();
      var dazu = liste.filter(function (sp) {
        return !rechnungWahl[sp.kennung] && new Date(sp.beginn).toDateString() === tag && heimVereinVon(sp) === f.verein;
      }).slice(0, 3 - f.kennungen.length);
      if (dazu.length) g1.appendChild(h("p", { class: "meta", style: "margin:6px 0 0" }, [
        h("button", { type: "button", class: "textknopf",
          text: "+ " + dazu.length + (dazu.length === 1 ? " weiteres Spiel" : " weitere Spiele") + " an dem Tag dazunehmen",
          onclick: function () { dazu.forEach(function (sp) { rechnungWahl[sp.kennung] = sp; }); rechnungForm = rechnungFormAusWahl(); nochmal(); } })]));
      var vereine = {}, tage = {};
      f.kennungen.forEach(function (k) { var sp = rechnungWahl[k]; vereine[heimVereinVon(sp)] = 1; tage[new Date(sp.beginn).toDateString()] = 1; });
      if (Object.keys(vereine).length > 1 || Object.keys(tage).length > 1) {
        g1.appendChild(h("div", { class: "hinweis warn", style: "margin-top:8px" }, [
          h("span", { text: Object.keys(vereine).length > 1
            ? "Die Spiele gehen an verschiedene Vereine. Dann braucht es je Verein eine eigene Rechnung."
            : "Die Spiele sind an verschiedenen Tagen, das Formular hat aber nur ein Datumsfeld." })]));
      }
    }
    g1.appendChild(h("p", { class: "meta", style: "margin:12px 0 4px", text: "So stehen sie auf dem Formular:" }));
    f.zeilen.forEach(function (zeile, i) {
      var heim = h("input", { type: "text", value: zeile[0], placeholder: "Heim" });
      var gast = h("input", { type: "text", value: zeile[1], placeholder: "Gast" });
      heim.addEventListener("input", function () { f.zeilen[i][0] = heim.value; });
      gast.addEventListener("input", function () { f.zeilen[i][1] = gast.value; });
      g1.appendChild(h("div", { class: "rechnung-paarung" }, [heim, h("span", { text: "gegen" }), gast]));
    });

    // ---- Schritt 2: Empfaenger ------------------------------------------
    var g2 = gruppe(2, "Empfänger", [f.name, f.strasse, f.plz_ort].filter(Boolean).join(" · "), hatEmpf);
    ["name", "strasse", "plz_ort"].forEach(function (k, i) {
      g2.appendChild(feld(k, ["Verein", "Straße und Nr.", "PLZ und Ort"][i]));
    });
    if (f._adresseHolen) {
      f._adresseHolen = false;
      vereinAdressenLaden().then(function (map) {
        // "Iserlohner EC 1b" ist derselbe Verein wie "Iserlohner EC" - die
        // Anschrift steht nur einmal da.
        var a = vereinAnschrift(map, f.verein);
        if (!a) return;
        if (a.name) f.name = a.name;
        f.strasse = a.strasse || ""; f.plz_ort = a.plz_ort || "";
        if (box.isConnected) nochmal();
      });
    }
    var adressZeile = h("p", { class: "meta", style: "margin:2px 0 6px" });
    g2.appendChild(adressZeile);
    vereinAdressenLaden().then(function (map) {
      if (!adressZeile.isConnected) return;
      var a = vereinAnschrift(map, f.verein) || {};
      leeren(adressZeile);
      if (a.verifiziert) {
        adressZeile.appendChild(h("span", { class: "merkzeichen gut", text: "geprüft" }));
        adressZeile.appendChild(h("span", { text: " Diese Anschrift hat der Betreiber bestätigt." }));
        return;
      }
      adressZeile.appendChild(h("button", { type: "button", class: "textknopf",
        text: a.strasse ? "Anschrift für alle Kollegen ändern" : "Anschrift für alle Kollegen vorschlagen",
        onclick: function () {
          if (!f.verein) { meldung("Erst ein Spiel übernehmen, daraus kommt der Verein.", "warn"); return; }
          if (!f.strasse && !f.plz_ort) { meldung("Erst die Anschrift ausfüllen.", "warn"); return; }
          vereinSpeichern(vereinKanon(f.verein), { name: f.name, strasse: f.strasse, plz_ort: f.plz_ort })
            .then(function (ok) {
              if (!ok) return;
              vereinAdressen = null;
              kurzMeldung(darf("stammdaten") ? "Gespeichert ✓ Kollegen sehen sie auch."
                                       : "Vorschlag gespeichert ✓ Der Betreiber prüft ihn.", "gut");
            });
        } }));
      var stimmt = anschriftStimmt(a, function () { if (box.isConnected) nochmal(); });
      if (stimmt) adressZeile.appendChild(stimmt);
    });

    // ---- Schritt 3: Angaben ---------------------------------------------
    var g3 = gruppe(3, "Angaben", [f.nummer, f.datum, f.ort, f.klasse].filter(Boolean).join(" · "), hatAngaben);
    var nummerFeld = h("input", { type: "text", value: f.nummer || "" });
    var nummerHinweis = h("p", { class: "meta", style: "margin:-4px 0 8px", text: "" });
    function nummerPruefen() {
      var doppelt = (rechnungListe || []).filter(function (rg) { return String(rg.nummer) === String(f.nummer); }).length;
      nummerHinweis.className = doppelt ? "achtung" : "meta";
      nummerHinweis.style.margin = "-4px 0 8px";
      leeren(nummerHinweis);
      nummerHinweis.appendChild(document.createTextNode(doppelt
        ? "Diese Nummer hast du schon einmal vergeben. "
        : (f.nummerManuell ? "Von Hand gesetzt." : "Vorgeschlagen aus dem Profil; nach jeder Rechnung zählt sie weiter.")));
      // Eine doppelte Nummer darf man wollen (korrigierte Rechnung), aber
      // meistens ist sie ein Versehen. Ein Tipp auf die naechste freie.
      if (doppelt) {
        var frei = naechsteFreieNummer(f);
        var k = h("button", { type: "button", class: "textknopf", text: frei + " nehmen" });
        k.addEventListener("click", function () {
          f.nummer = frei; f.nummerManuell = true;
          nummerFeld.value = frei;
          pdfKnopf.textContent = "Rechnung " + frei + " als PDF";
          nummerPruefen();
        });
        nummerHinweis.appendChild(k);
        return;
      }
      var t = nummerTeile(f.nummer), l = !f.nummerManuell && t && zaehlerHinweis(t.praefix, function () { f.nummer = nummerVorschlag(f); nochmal(); });
      if (l) { leeren(nummerHinweis); nummerHinweis.appendChild(l); }
    }
    nummerFeld.addEventListener("input", function () {
      f.nummer = nummerFeld.value.trim(); f.nummerManuell = true;
      pdfKnopf.textContent = "Rechnung " + (f.nummer || "?") + " als PDF";
      nummerPruefen();
    });
    g3.appendChild(h("label", { class: "rechnung-feld" }, [h("span", { text: "Rechnungsnummer" }), nummerFeld]));
    g3.appendChild(nummerHinweis);
    g3.appendChild(h("p", { class: "meta", style: "margin:-4px 0 10px" }, [
      h("button", { type: "button", class: "textknopf", text: "Vorschlag wieder übernehmen", onclick: function () {
        f.nummerManuell = false; f.nummer = nummerVorschlag(f); nochmal();
      } })]));
    g3.appendChild(feld("datum", "Datum (kommt vom Spieltag)"));
    g3.appendChild(feld("ort", "Spielort"));
    g3.appendChild(feld("klasse", "Spielklasse"));

    // ---- Schritt 4: Betraege --------------------------------------------
    var summe = h("div", { class: "kopfzahl" }, [h("b", { text: "0,00 €" }), h("span", { text: "Gesamtbetrag" })]);
    var ustZeile = h("div", { class: "reihe-zahl" }, [h("span", { text: "" }), h("b", { text: "" })]);
    function rechne() {
      var b = betraege();
      summe.firstChild.textContent = euro(b.gesamt);
      ustZeile.firstChild.textContent = b.klein ? "Umsatzsteuer (Kleinunternehmer § 19)" : "+ 19 % Umsatzsteuer";
      ustZeile.lastChild.textContent = b.klein ? "keine" : euro(b.ust);
    }
    var g4 = gruppe(4, "Beträge", hatBetrag ? euro(betraege().gesamt) + (f.klein ? " · ohne USt." : " · mit 19 % USt.") : "noch kein Betrag", hatBetrag);
    g4.appendChild(feld("pauschale", "Pauschale (€)", "number"));
    g4.appendChild(feld("zuschlag", "Zuschuss 20 % (€)", "number"));
    g4.appendChild(h("p", { class: "meta", style: "margin:-4px 0 8px",
      text: gebuehren && gebuehren.zuschlag_zeit
        ? "Wird von allein gesetzt, wenn das Spiel um " + gebuehren.zuschlag_zeit.ab_einschliesslich
          + " Uhr oder später bzw. bis " + gebuehren.zuschlag_zeit.bis_einschliesslich + " Uhr beginnt."
        : "" }));
    var kleinSchalter = h("input", { type: "checkbox" }); kleinSchalter.checked = !!f.klein;
    kleinSchalter.addEventListener("change", function () { f.klein = kleinSchalter.checked; rechne(); });
    g4.appendChild(h("label", { class: "schalter", style: "margin-top:6px" }, [kleinSchalter, " Kleinunternehmer nach § 19 UStG (keine Umsatzsteuer)"]));

    karte.appendChild(h("div", { class: "karte summenliste", style: "margin-top:12px" }, [summe, ustZeile]));
    rechne();

    // ---- Der Knopf ------------------------------------------------------
    var mangel = [];
    if (!stammOk) mangel.push("deine eigenen Daten");
    if (!f.name) mangel.push("den Empfänger");
    else if (!f.strasse || !f.plz_ort) mangel.push("die Anschrift von " + f.name);
    if (!f.nummer) mangel.push("die Rechnungsnummer");
    if (!hatBetrag) mangel.push("den Betrag");
    if (mangel.length) karte.appendChild(h("div", { class: "hinweis warn", style: "margin-top:12px" }, [
      h("span", { text: "Es fehlt noch: " + mangel.join(", ") + "." })]));
    var pdfKnopf = h("button", { type: "button", class: "haupt", text: "Rechnung " + (f.nummer || "?") + " als PDF", onclick: function weiter() {
      if (!stamm.name || !stamm.strasse || !stamm.plz_ort) { meldung("Bitte oben erst deine eigenen Daten eintragen.", "warn"); stammZeile.open = true; stammZeile.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
      if (!f.name) { meldung("Der Rechnungsempfänger fehlt.", "warn"); g2.open = true; g2.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
      // Nur der Name reichte bis Fassung 316 - die Rechnung ging dann ohne
      // Anschrift des Vereins hinaus, und der Schritt stand weiter auf "2".
      if (!f.strasse || !f.plz_ort) { meldung("Die Anschrift von " + f.name + " fehlt. Bitte oben unter „Empfänger“ eintragen.", "warn"); g2.open = true; g2.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
      if (!f.nummer) { meldung("Die Rechnungsnummer fehlt.", "warn"); g3.open = true; return; }
      // Die Steuernummer gehoert nicht auf die Rechnung - frueher stand
      // hier eine Warnung, die nur im Weg war. Ohne die
      // Schiedsrichternummer kommt sie dagegen oft zurueck.
      if (!stamm.sr_nummer && !gefragt(weiter, this, arguments, function () {
        stammZeile.open = true; stammZeile.scrollIntoView({ block: "center", behavior: "smooth" });
      })({ titel: "Die Schiedsrichternummer fehlt", text: "Der Verein schickt die Rechnung dann oft zurück. Trotzdem erstellen?",
           ja: "Trotzdem erstellen", nein: "Nummer eintragen" })) return;
      rechnungErzeugen(stamm, f, betraege(), f.nummer);
    } });
    // Der Knopf traegt eine lange Beschriftung ("Rechnung 2026-004 als PDF") -
    // nebeneinander bricht sie auf drei Zeilen um, also untereinander.
    pdfKnopf.style.width = "100%";
    pdfKnopf.style.marginTop = "12px";
    karte.appendChild(pdfKnopf);
    karte.appendChild(h("p", { class: "meta", style: "margin:8px 0 0; text-align:center" }, [
      h("button", { type: "button", class: "textknopf", text: "Formular leeren", onclick: function () {
        rechnungWahl = {}; rechnungForm = rechnungFormLeer(); rechnungFertig = null; rechnungEntwurfWeg();
        nochmal();
      } })]));
    box.appendChild(karte);
    nummerPruefen();

    // ---- Zuletzt geschrieben --------------------------------------------
    // War die Liste schon da, muss danach nichts neu gezeichnet werden -
    // sonst baut sich das Panel endlos selbst neu auf.
    var listeWarDa = !!rechnungListe;
    rechnungenLaden().then(function (liste2) {
      if (!box.isConnected) return;
      // Erst jetzt stehen die alten Nummern fest - der Vorschlag wird
      // nachgezogen, solange niemand von Hand etwas anderes eingetragen hat.
      if (!f.nummerManuell) {
        var v = nummerVorschlag(f);
        if (v !== f.nummer) { f.nummer = v; nummerFeld.value = v; pdfKnopf.textContent = "Rechnung " + v + " als PDF"; }
      }
      nummerPruefen();
      if (!liste2.length || box.querySelector(".rechnung-verlauf")) return;
      // Beim ersten Zeichnen war die Rechnungsliste noch nicht da - jetzt
      // schon, also die Auswahl einmal neu aufbauen, damit berechnete
      // Spiele unter den Aufklapper wandern.
      if (!listeWarDa) { nochmal(); return; }
      // Was noch aussteht, gehoert vor die Liste - danach sucht man.
      var o = rechnungenOffenSumme(liste2);
      if (o.zeilen.length) {
        box.appendChild(h("p", { class: "meta achtung", style: "margin:8px 0 0", text:
          o.zeilen.length + (o.zeilen.length === 1 ? " Rechnung ohne Zahlungseingang, " : " Rechnungen ohne Zahlungseingang, ")
          + euro(o.summe) + (o.tage > 0 ? " · die älteste von vor " + o.tage + " Tagen" : "") + "." }));
      } else if (liste2.length) {
        box.appendChild(h("p", { class: "meta gut-text", style: "margin:8px 0 0",
          text: liste2.some(rechnungEntfallen) ? "Keine Rechnung ist offen." : "Alle geschriebenen Rechnungen sind bezahlt." }));
      }
      // Bis Fassung 293 stand hier eine zweite, kuerzere Liste der
      // geschriebenen Rechnungen. Jetzt gibt es eine Uebersicht fuer alle
      // (rechnungArchivRendern) - hier nur der Weg dorthin.
      box.appendChild(h("button", { type: "button", class: "rg-weiter rechnung-verlauf",
        onclick: function () { abrechnungPanel = "rechnungen"; panelUnten = false; rendereAbrechnung(); } }, [
        ikone("i-euro"), h("span", {}, [h("b", { text: "Deine Rechnungen" }),
          h("small", { text: liste2.length + " geschrieben · laden, abhaken, als ZIP" })]),
        h("span", { class: "pfeil", text: "›" })]));
    });
    return box;
  }

  // Alle geschriebenen Rechnungen an einem Ort. Gespeichert waren sie
  // laengst - nur lagen sie unter einem Aufklapper in dem Panel, in
  // dem man NEUE Rechnungen schreibt, und zeigten die letzten zwoelf.
  // Wer die vom Vorjahr sucht, sucht sie nicht dort.
  function rechnungSuchtext(rg) {
    return [rg.nummer, rg.verein, rg.datum, (rg.felder && rg.felder.name) || ""]
      .filter(Boolean).join(" ").toLowerCase();
  }
  // Alle geschriebenen Rechnungen: filtern (Status, Jahr, Suche), einzeln
  // als PDF laden, alle oder eine Auswahl als ZIP. Filter und Auswahl
  // ueberleben das Neuzeichnen (Bezahlt antippen zeichnet die Seite neu).
  var rgFilter = { status: "alle", jahr: "alle", wort: "" }, rgWahl = null;
  // Fassung 353: aus der Meldung "nach dem Spiel bezahlt" und vom
  // Nummern-Chip an der Spielkarte direkt in "Deine Rechnungen". Kein
  // Filter darf die Zeile verstecken; sie leuchtet kurz auf. Die Frist
  // deckt das Laden der Saison ab, wenn man von einer anderen Seite kommt.
  var rgHervor = null;
  // Fassung 354: kam man ueber den Nummern-Chip einer Spielkarte, fuehrt
  // eine Pille unten zurueck zu genau dieser Karte. Gilt, solange die
  // Rechnungsliste offen ist (rendereAbrechnung raeumt sie sonst weg).
  var rgZurueck = null;
  function rechnungZeigen(ids, vonSpiel) {
    rgHervor = { ids: (ids || []).slice(), bis: Date.now() + 15000 };
    rgZurueck = vonSpiel || null;
    rgFilter.status = "alle"; rgFilter.jahr = "alle"; rgFilter.wort = ""; rgWahl = null;
    abrechnungPanel = "rechnungen"; panelUnten = false;
    if (reiter === "abrechnung" && inhalt && inhalt.isConnected) { rendereAbrechnung(); return; }
    if (location.hash !== "#mitglieder/abrechnung") location.hash = "#mitglieder/abrechnung";
    else zeigeReiter("abrechnung");
  }
  // Die Rechnung zu einem Spiel - auch wenn sie noch die Kennung von vor
  // einer Zusammenfuehrung traegt.
  function rechnungFuerSpiel(sp) {
    var rg = rechnungZu(sp.kennung);
    if (rg) return rg;
    (rechnungListe || []).forEach(function (x) {
      if (!rg && !rechnungEntfallen(x) && (x.kennungen || []).some(function (k) { return echteKennung(k) === sp.kennung; })) rg = x;
    });
    return rg;
  }
  // Fassung 353: nach Monat statt nach Jahr. Im Jahr standen bis zu
  // vierzig Rechnungen untereinander, und welche im November kamen,
  // musste man am Datum jeder Zeile ablesen. Innen offen vor bezahlt,
  // dann neueste zuerst - wie vorher im Jahr.
  function rechnungMonate(liste) {
    var gruppen = {}, reihe = [];
    (liste || []).slice().sort(function (x, y) {
      var mx = String(x.datum || "").slice(0, 7), my = String(y.datum || "").slice(0, 7);
      if (mx !== my) return mx < my ? 1 : -1;
      var bx = !rechnungOffen(x), by = !rechnungOffen(y);
      if (bx !== by) return bx ? 1 : -1;
      return (x.datum || "") < (y.datum || "") ? 1 : (x.datum || "") > (y.datum || "") ? -1 : 0;
    }).forEach(function (rg) {
      var m = String(rg.datum || "").slice(0, 7);
      if (!gruppen[m]) {
        gruppen[m] = { monat: m, zeilen: [], summe: 0, bezahlt: 0,
          titel: /^\d{4}-\d{2}$/.test(m) ? MONATE[Number(m.slice(5)) - 1] + " " + m.slice(0, 4) : "ohne Datum" };
        reihe.push(gruppen[m]);
      }
      gruppen[m].zeilen.push(rg);
      if (rechnungEntfallen(rg)) return;     // steht da, zaehlt aber nicht
      gruppen[m].summe += Number(rg.betrag) || 0;
      if (rechnungBezahlt(rg)) gruppen[m].bezahlt += Number(rg.betrag) || 0;
    });
    return reihe;
  }
  // Fassung 354: aeltere Monate zugeklappt. Offen bleiben die beiden
  // neuesten, jeder mit offener Rechnung (dort ist noch etwas zu tun) und
  // jeder, in dem eine angesprungene Rechnung steht. Beim Suchen ist alles
  // offen - ein Treffer im zugeklappten Monat waere sonst unsichtbar. Was
  // man selbst auf- oder zuklappt, gilt bis zum Neuladen.
  var rgMonatAuf = {};
  function rechnungMonatAuf(m, i, hervor, suche) {
    if (hervor && m.zeilen.some(function (rg) { return hervor.indexOf(rg.id) >= 0; })) return true;
    if (suche) return true;
    if (Object.prototype.hasOwnProperty.call(rgMonatAuf, m.monat)) return !!rgMonatAuf[m.monat];
    return i < 2 || m.zeilen.some(rechnungOffen);
  }
  function rechnungArchivRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-euro"), " Deine Rechnungen"]));
    var info = h("p", { class: "meta rg-info" });
    box.appendChild(info);

    var statusLeiste = h("div", { class: "stufen rg-stufen", role: "group", "aria-label": "Status" });
    [["alle", "Alle"], ["offen", "Offen"], ["bezahlt", "Bezahlt"]].forEach(function (o) {
      var k = h("button", { type: "button", text: o[1] });
      k.addEventListener("click", function () { rgFilter.status = o[0]; zeichnen(); });
      k._wert = o[0];
      statusLeiste.appendChild(k);
    });
    var jahrWahl = h("select", { class: "mg-select rg-jahr", "aria-label": "Jahr" });
    jahrWahl.addEventListener("change", function () { rgFilter.jahr = jahrWahl.value; zeichnen(); });
    var suche = h("input", { type: "search", class: "mg-feld rg-suche", placeholder: "Nr. oder Verein …" });
    suche.value = rgFilter.wort;
    suche.addEventListener("input", function () { rgFilter.wort = suche.value; zeichnen(); });
    box.appendChild(h("div", { class: "rg-filter" }, [statusLeiste, h("div", { class: "rg-filter-zeile" }, [jahrWahl, suche])]));
    var aktion = h("div", { class: "rg-aktion" });
    box.appendChild(aktion);
    var liste = h("div", { class: "rg-liste" });
    box.appendChild(liste);
    var alle = null;

    function gefiltert() {
      var wort = (rgFilter.wort || "").trim().toLowerCase();
      return alle.filter(function (rg) {
        if (rgFilter.status === "offen" && !rechnungOffen(rg)) return false;
        if (rgFilter.status === "bezahlt" && !rechnungBezahlt(rg)) return false;
        if (rgFilter.jahr !== "alle" && String(rg.datum || "").slice(0, 4) !== rgFilter.jahr) return false;
        return !wort || rechnungSuchtext(rg).indexOf(wort) >= 0;
      });
    }
    function zeichnen() {
      leeren(liste); leeren(aktion);
      Array.prototype.forEach.call(statusLeiste.children, function (k) { k.classList.toggle("aktiv", k._wert === rgFilter.status); });
      if (alle === null) { liste.appendChild(skelett(2)); return; }
      if (!alle.length) {
        info.textContent = "";
        liste.appendChild(leerBild("i-euro", ["Noch keine Rechnung geschrieben. Jede Rechnung, die du baust, steht danach hier und lässt sich jederzeit wieder laden."]));
        return;
      }
      var offen = rechnungenOffenSumme(alle), weg = alle.filter(rechnungEntfallen).length;
      info.textContent = alle.length + (alle.length === 1 ? " Rechnung" : " Rechnungen")
        + (offen.zeilen.length ? " · " + offen.zeilen.length + " offen über " + euro(offen.summe)
           : weg ? " · nichts offen" : " · alle bezahlt")
        + (weg ? " · " + weg + " entfallen" : "");
      var t = gefiltert();
      var ziel = rgWahl ? t.filter(function (rg) { return rgWahl[rg.id]; }) : t;
      var zip = h("button", { type: "button", class: "anfrage rg-zip" }, [ikone("i-laden"),
        " " + (rgWahl ? ziel.length + " ausgewählte als ZIP"
               : t.length === alle.length ? "Alle " + t.length + " als ZIP"
               : t.length + (t.length === 1 ? " Rechnung" : " Rechnungen") + " als ZIP")]);
      if (!ziel.length) zip.disabled = true;
      zip.addEventListener("click", function () {
        var name = "Rechnungen" + (rgFilter.jahr !== "alle" ? "_" + rgFilter.jahr : "")
          + (rgFilter.status !== "alle" ? "_" + rgFilter.status : "") + "_" + isoTag(new Date()) + ".zip";
        rechnungenAlsZip(ziel, name, zip);
      });
      var wahlKnopf = h("button", { type: "button", class: "rg-knopf", text: rgWahl ? "Fertig" : "Auswählen",
        title: rgWahl ? "Auswahl beenden" : "Einzelne Rechnungen für das ZIP ankreuzen" });
      wahlKnopf.addEventListener("click", function () { rgWahl = rgWahl ? null : {}; zeichnen(); });
      aktion.appendChild(zip); aktion.appendChild(wahlKnopf);
      if (rgWahl) {
        var alleAn = t.length && t.every(function (rg) { return rgWahl[rg.id]; });
        aktion.appendChild(h("button", { type: "button", class: "textknopf rg-allewahl",
          text: alleAn ? "Keine" : "Alle " + t.length + " wählen",
          onclick: function () { t.forEach(function (rg) { if (alleAn) delete rgWahl[rg.id]; else rgWahl[rg.id] = true; }); zeichnen(); } }));
      }
      if (!t.length) {
        liste.appendChild(h("p", { class: "meta", style: "margin:12px 0", text: "Keine Rechnung passt zu diesem Filter." }));
        return;
      }
      var wahl = rgWahl ? { an: function (rg) { return !!rgWahl[rg.id]; },
                            setzen: function (rg, an) { if (an) rgWahl[rg.id] = true; else delete rgWahl[rg.id]; zeichnen(); } } : null;
      // Je Monat ein Kopf, der beim Scrollen oben stehen bleibt und die
      // Summe nennt (rechnungMonate).
      var hervor = rgHervor && Date.now() < rgHervor.bis ? rgHervor.ids : null, erste = null;
      var suchtAktiv = !!(rgFilter.wort || "").trim();
      rechnungMonate(t).forEach(function (m, mi) {
        var auf = rechnungMonatAuf(m, mi, hervor, suchtAktiv);
        var offenBetrag = m.summe - m.bezahlt, anteil = m.summe > 0 ? Math.round(m.bezahlt * 100 / m.summe) : 100;
        var karte = h("div", { class: "karte rg-karte" });
        karte.hidden = !auf;
        // Der Strich unter der Summe: gruen bezahlt, gelb offen - der Monat
        // auf einen Blick, auch zugeklappt.
        var kopf = h("button", { type: "button", class: "tag rg-jahrkopf rg-monatkopf" + (auf ? " auf" : ""),
          "aria-expanded": auf ? "true" : "false",
          title: offenBetrag > 0.005 ? euro(m.bezahlt) + " bezahlt · " + euro(offenBetrag) + " offen" : "nichts offen" }, [
          h("span", { class: "rg-monat-titel", text: m.titel }),
          h("small", { text: m.zeilen.length + (m.zeilen.length === 1 ? " Rechnung · " : " Rechnungen · ") + euro(m.summe) }),
          h("i", { class: "rg-monatstrich" + (offenBetrag > 0.005 ? "" : " voll"), "aria-hidden": "true" },
            [h("b", { style: "width:" + anteil + "%" })])]);
        kopf.addEventListener("click", function () {
          var jetztAuf = karte.hidden;
          rgMonatAuf[m.monat] = jetztAuf;
          karte.hidden = !jetztAuf;
          kopf.classList.toggle("auf", jetztAuf);
          kopf.setAttribute("aria-expanded", jetztAuf ? "true" : "false");
        });
        liste.appendChild(kopf);
        liste.appendChild(karte);
        m.zeilen.forEach(function (rg) {
          var z = rechnungVerlaufZeile(rg, wahl);
          if (hervor && hervor.indexOf(rg.id) >= 0) { z.classList.add("rg-hervor"); if (!erste) erste = z; }
          karte.appendChild(z);
        });
      });
      if (erste) {
        rgHervor = null;
        setTimeout(function () {
          if (erste.isConnected && erste.scrollIntoView) erste.scrollIntoView({ block: "center", behavior: bewegungAus() ? "auto" : "smooth" });
        }, 120);
      }
    }
    // Eine Rechnung, die die App nicht kennt (bis Fassung 305 ging eine
    // fehlgeschlagene Speicherung still verloren), laesst sich nachtragen.
    var nachtragenBox = h("div", { class: "rg-nachtragen" });
    nachtragenBox.appendChild(h("button", { type: "button", class: "rg-knopf rg-nachtragen-auf",
      onclick: function () { rechnungNachtragenForm(nachtragenBox); } }, ["+ Rechnung nachtragen"]));
    nachtragenBox.appendChild(h("small", { class: "meta", text: "Eine geschriebene Rechnung fehlt hier? Spiel wählen, Nummer und Datum wie auf deinem PDF." }));
    box.appendChild(nachtragenBox);
    // Klebt unten ueber der Leiste (sticky, nicht fixed: das Panel kann
    // beim Aufgehen transformiert sein, dann laege fixed im Panel).
    if (rgZurueck) {
      var zurueckZu = rgZurueck;
      box.appendChild(h("button", { type: "button", class: "rg-zurueck", onclick: function () {
        rgZurueck = null; abrechnungPanel = null; abrechnungZiel = zurueckZu; zielLeise = true; rendereAbrechnung();
      } }, [h("span", { "aria-hidden": "true", text: "‹" }), " Zurück zum Spiel"]));
    }
    zeichnen();
    rechnungenLaden().then(function (l) {
      if (!box.isConnected) return;
      alle = l.slice();
      // Fassung 353: fehlt die Spalte, sagt die Liste es - sonst stehen
      // alle Rechnungen still als offen da.
      if (spaltenLuecken["rechnungen.gezahlt_am"] && !box.querySelector(".rg-spalte")) {
        info.parentNode.insertBefore(h("p", { class: "hinweis warn rg-spalte", text:
          "Das Bezahlt-Datum an Rechnungen fehlt noch in der Datenbank (v54). Bis der Betreiber supabase/schema.sql "
          + "einspielt, merkt sich die App „bezahlt“ nur an den Spielen." }), info.nextSibling);
      }
      var jahre = {};
      alle.forEach(function (rg) { var j = String(rg.datum || "").slice(0, 4); if (j) jahre[j] = 1; });
      leeren(jahrWahl);
      jahrWahl.appendChild(h("option", { value: "alle", text: "Alle Jahre" }));
      Object.keys(jahre).sort().reverse().forEach(function (j) { jahrWahl.appendChild(h("option", { value: j, text: j })); });
      if (rgFilter.jahr !== "alle" && !jahre[rgFilter.jahr]) rgFilter.jahr = "alle";
      jahrWahl.value = rgFilter.jahr;
      zeichnen();
    });
    return box;
  }

  // Nachtragen: das Spiel waehlen, Nummer und Datum vom eigenen PDF. Die
  // Felder baut die App wie im Rechnungslauf (laufForm) - so laesst sich
  // die Rechnung danach wieder als PDF laden und steht im ZIP.
  function rechnungNachtragenForm(box) {
    leeren(box);
    box.appendChild(skelett(1));
    Promise.all([ladeArchiv(), rechnungenLaden(), vereinAdressenLaden()]).then(function (geladen) {
      if (!box.isConnected) return;
      leeren(box);
      if (geladen[1].fehler) { rechnungenFehlenHinweis(box, function () { rechnungNachtragenForm(box); }); return; }
      var jetzt = new Date();
      var spiele = rechnungSpiele().filter(function (sp) { return new Date(sp.beginn) < jetzt && !rechnungZu(sp.kennung); });
      var wahl = h("select", { class: "mg-select", "aria-label": "Spiel" });
      wahl.appendChild(h("option", { value: "", text: spiele.length ? "Spiel wählen …" : "Kein gespieltes Spiel ohne Rechnung" }));
      spiele.forEach(function (sp, i) {
        wahl.appendChild(h("option", { value: String(i),
          text: new Date(sp.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " · " + sp.paarung }));
      });
      var nummer = h("input", { type: "text", class: "mg-feld", placeholder: "Rechnungsnummer wie auf dem PDF" });
      var datum = h("input", { type: "date", class: "mg-feld", value: isoTag(jetzt) });
      var bezahlt = h("input", { type: "checkbox" });
      // Mit "nach dem Spiel bezahlt" ist das der Normalfall. Abgewaehlt
      // heisst dann: zurueckgestellt - sonst hakte der naechste Start sie ab.
      bezahlt.checked = autoBezahltAn();
      var info = h("p", { class: "meta", style: "margin:6px 0 0" });
      wahl.addEventListener("change", function () {
        var sp = spiele[Number(wahl.value)];
        if (!sp) { info.textContent = ""; return; }
        datum.value = isoTag(new Date(sp.beginn));
        var b = rechnungBetrag(sp);
        info.textContent = heimVereinVon(sp) + " · " + (b && b.betrag != null ? euro(b.betrag) : "Betrag fehlt");
      });
      var los = h("button", { type: "button", class: "anfrage", text: "Nachtragen" });
      los.addEventListener("click", function () {
        var sp = spiele[Number(wahl.value)];
        var nr = nummer.value.trim();
        if (!sp) { kurzMeldung("Bitte das Spiel wählen.", "warn"); return; }
        if (!nr) { kurzMeldung("Bitte die Nummer eintragen, die auf deinem PDF steht.", "warn"); return; }
        if ((rechnungListe || []).some(function (x) { return String(x.nummer) === nr; })) { kurzMeldung("Diese Nummer gibt es schon.", "warn"); return; }
        var stamm = rechnungDaten();
        var bd = buendelAus([sp]); bd.nummer = nr;
        var f = laufForm(bd, stamm);
        var s = rechnungSummeAus(f.pauschale, f.zuschlag, f.klein);
        var zeile = { user_id: session.user.id, nummer: nr, datum: datum.value || isoTag(new Date(sp.beginn)),
          verein: f.verein || f.name, betrag: Math.round(s.gesamt * 100) / 100, kennungen: f.kennungen,
          felder: { name: f.name, strasse: f.strasse, plz_ort: f.plz_ort, verein: f.verein,
                    zeilen: f.zeilen, datum: f.datum, ort: f.ort, klasse: f.klasse,
                    pauschale: s.pauschale, zuschlag: s.zuschlag, klein: s.klein, absender: absenderAus(stamm) } };
        if (bezahlt.checked) zeile.gezahlt_am = zeile.datum;
        else zeile.felder.offen_gehalten = true;
        los.disabled = true; los.textContent = "speichert …";
        speichern(sb.from("rechnungen").insert(zeile)).then(function (r) {
          if (r && r.error) {
            los.disabled = false; los.textContent = "Nachtragen";
            meldung("Nicht gespeichert: " + fehlerText(r.error), "warn"); return;
          }
          if (bezahlt.checked) speichereEinsatz(sp, { bezahlt: new Date(zeile.datum).toISOString() }, true);
          kurzMeldung("Rechnung " + nr + " nachgetragen ✓", "gut");
          rechnungenVergessen(); rechnungsstandLaden(); rendereAbrechnung();
        });
      });
      box.appendChild(h("div", { class: "rg-nachtragen-form" }, [
        h("b", { text: "Rechnung nachtragen" }),
        h("label", {}, ["Spiel", wahl]), info,
        h("label", {}, ["Nummer", nummer]),
        h("label", {}, ["Rechnungsdatum", datum]),
        h("label", { class: "mg-check" }, [bezahlt, " Geld ist schon da"]),
        h("div", { class: "rg-aktionen" }, [los, h("button", { type: "button", class: "textknopf", text: "Abbrechen",
          onclick: function () { rendereAbrechnung(); } })])]));
    }, function (e) { leeren(box); meldung("Ging nicht: " + fehlerText(e), "warn"); });
  }

  // Eine Rechnung als Karte: Verein, Nummer, Datum, Betrag, Stand - und
  // die drei Dinge, die man damit tut. "wahl" (optional) setzt ein
  // Kaestchen davor, fuer die Auswahl zum ZIP.
  // Nach "Bezahlt" wird die Liste mehrmals neu gezeichnet (neu(), dann das
  // Nachladen der Rechnungen). Eine Klasse an der alten Zeile ginge mit
  // ihr verloren - also merken, welche Rechnung den Stempel aufgedrueckt
  // bekommt, und das beim Zeichnen setzen.
  var frischGestempelt = null;
  function stempelFrisch(rg) {
    frischGestempelt = rg.id;
    setTimeout(function () { if (frischGestempelt === rg.id) frischGestempelt = null; }, 1500);
  }
  function rechnungVerlaufZeile(rg, wahl) {
    var zeile = h("div", {});
    function neu() {
      leeren(zeile);
      var bez = rechnungBezahlt(rg), weg = rechnungEntfallen(rg);
      zeile.className = "rg-zeile " + (weg ? "entfallen" : bez ? "bezahlt" : "offen") + (wahl && wahl.an(rg) ? " gewaehlt" : "");
      var alter = Math.floor((new Date() - new Date(rg.datum)) / 86400000);
      var gehalten = !!(rg.felder && rg.felder.offen_gehalten);
      var stand = weg ? "entfällt" : rg.gezahlt_am ? "bezahlt " + new Date(rg.gezahlt_am).toLocaleDateString("de-DE")
        : bez ? "bezahlt"
        : (gehalten ? "zurückgestellt" : "offen") + (alter > 0 ? " · " + alter + (alter === 1 ? " Tag" : " Tage") : "");
      var kopf = [];
      if (wahl) {
        var c = h("input", { type: "checkbox", "aria-label": "Rechnung " + rg.nummer + " auswählen" });
        c.checked = wahl.an(rg);
        c.addEventListener("change", function () { wahl.setzen(rg, c.checked); });
        kopf.push(h("label", { class: "rg-wahl" }, [c]));
      }
      kopf.push(h("span", { class: "rg-text" }, [h("b", { text: rg.verein || (rg.felder && rg.felder.name) || "Verein" }),
        h("small", { text: "Nr. " + rg.nummer + " · " + new Date(rg.datum).toLocaleDateString("de-DE") })]));
      // Bezahlt: der Stempel ist die Statuszeile. Ueber Betrag und Datum
      // gelegt, war keins von beiden mehr lesbar (Fassung 352, Pane).
      var gz = rg.gezahlt_am ? new Date(rg.gezahlt_am) : null;
      kopf.push(h("span", { class: "rg-betrag" }, [h("b", { text: euro(rg.betrag || 0) }),
        h("small", { class: "rg-stand " + (bez ? "gut nur-vorlesen" : weg ? "nur-vorlesen" : "warte"), text: stand }),
        weg ? h("span", { class: "rg-stempel weg" + (frischGestempelt && frischGestempelt === rg.id ? " frisch" : ""), "aria-hidden": "true", text: "Entfällt" }) : null,
        bez ? h("span", { class: "rg-stempel" + (frischGestempelt && frischGestempelt === rg.id ? " frisch" : ""), "aria-hidden": "true",
          text: "Bezahlt" + (gz ? " " + gz.getDate() + "." + (gz.getMonth() + 1) + "." : "") }) : null].filter(Boolean)));
      zeile.appendChild(h("div", { class: "rg-kopf" }, kopf));
      var weil = weg ? "" : offenWeil(rg);
      if (weil) zeile.appendChild(h("p", { class: "meta rg-weil", text: weil + (bez ? ". Kam kein Geld, tippe „Entfällt“."
        : ". Kommt kein Geld, tippe „Entfällt“. War sie nie beim Verein, tippe „Löschen“.") }));
      var pdf = h("button", { type: "button", class: "rg-knopf", title: "Diese Rechnung noch einmal als PDF laden" },
        [ikone("i-laden"), " PDF"]);
      pdf.addEventListener("click", function () { rechnungNochmal(rg); });
      var entfaellt = weil || weg ? h("button", { type: "button", class: "rg-knopf" + (weil && !bez ? " rg-haupt" : ""),
        title: weg ? "Die Rechnung wartet wieder auf Geld" : "Zu dieser Rechnung kommt kein Geld. Sie bleibt mit ihrer Nummer in der Liste, zählt aber nicht mehr" },
        [weg ? "Doch offen" : "Entfällt"]) : null;
      if (entfaellt) entfaellt.addEventListener("click", function () {
        entfaellt.disabled = true;
        entfallenSetzen(rg, !weg).then(function (ok) {
          entfaellt.disabled = false;
          if (!ok) return;
          kurzMeldung(weg ? "Rechnung " + rg.nummer + " ist wieder offen." : "Rechnung " + rg.nummer + " entfällt ✓", weg ? "" : "gut");
          if (!weg) stempelFrisch(rg);
          neu();
        });
      });
      var eingang = weg ? null : h("button", { type: "button", class: "rg-knopf" + (bez || weil ? "" : " rg-haupt"),
        title: bez ? "Noch kein Geld da: die Rechnung bleibt offen, bis du „Bezahlt“ tippst" : "Das Geld ist da" },
        bez ? ["Zurückstellen"] : [ikone("i-check"), " Bezahlt"]);
      if (eingang) eingang.addEventListener("click", function () {
        var warOffen = !bez;
        eingang.disabled = true;
        zahlungSetzen(rg, warOffen ? isoTag(new Date()) : null).then(function (ok) {
          eingang.disabled = false;
          if (!ok) return;
          kurzMeldung(warOffen ? "Rechnung " + rg.nummer + " ist bezahlt ✓"
            : "Zurückgestellt – bleibt offen, bis du „Bezahlt“ tippst.", warOffen ? "gut" : "");
          if (warOffen) stempelFrisch(rg);
          neu();
        });
      });
      var nummer = h("button", { type: "button", class: "textknopf rg-nummer", text: "Nr. ändern", title: "Rechnungsnummer nachträglich ändern",
        onclick: function () { nummerAendern(rg, zeile); } });
      var loeschen = h("button", { type: "button", class: "textknopf rg-loeschen", text: "Löschen", title: "Rechnung ganz löschen, die Nummer wird wieder frei",
        onclick: function () { rechnungLoeschenFragen(rg); } });
      // Nach 30 Tagen ohne Eingang: ein kurzer Text zum Weiterschicken
      var erinnern = !bez && !weg && !weil && alter >= 30 ? h("button", { type: "button", class: "rg-knopf",
        title: "Kurze Zahlungserinnerung zum Weiterschicken", onclick: function () { erinnerungTeilen(rg); } },
        [ikone("i-teilen"), " Erinnern"]) : null;
      zeile.appendChild(h("div", { class: "rg-aktionen" }, [pdf, entfaellt, eingang, erinnern, nummer, loeschen].filter(Boolean)));
    }
    neu();
    return zeile;
  }

  function erinnerungText(rg) {
    var st = rechnungStamm(rg), f = rg.felder || {};
    return "Hallo,\n\nzu meiner Rechnung Nr. " + rg.nummer + " vom "
      + new Date(rg.datum).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
      + " über " + euro(Number(rg.betrag) || 0) + (f.datum ? " (Spiel am " + f.datum + ")" : "")
      + " ist bei mir bisher keine Zahlung eingegangen. Ich bitte um Überweisung."
      + "\n\nVielen Dank und viele Grüße\n" + (st.name || "");
  }
  function erinnerungTeilen(rg) {
    var text = erinnerungText(rg);
    if (navigator.share) {
      navigator.share({ title: "Zahlungserinnerung " + rg.nummer, text: text }).catch(function () {});
      return;
    }
    var kopie = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject();
    kopie.then(function () { kurzMeldung("Erinnerung kopiert. Einfügen und senden.", "gut"); },
               function () { meldung(text, ""); });
  }

  // Der Absender einer Rechnung, wie er beim Schreiben galt. Ohne ihn baute
  // "PDF laden" eine alte Rechnung mit der heutigen Anschrift und
  // Steuernummer - nach einem Umzug war die Kopie nicht mehr dieselbe.
  function absenderAus(stamm) {
    var a = {};
    ["name", "sr_nummer", "strasse", "plz_ort", "verein", "steuernummer"].forEach(function (k) { if (stamm && stamm[k] != null) a[k] = stamm[k]; });
    return a;
  }
  function rechnungStamm(rg) {
    var heute = rechnungDaten(), a = (rg.felder && rg.felder.absender) || {};
    Object.keys(a).forEach(function (k) { heute[k] = a[k]; });
    return heute;
  }
  function rechnungBlob(rg, R) {
    var f = rg.felder;
    // Fassung 371: beim Umschreiben fehlte die Anschrift - steht sie
    // inzwischen in der Vereinsliste, kommt sie jetzt aufs Blatt.
    if (f.anschrift_offen && !f.strasse) {
      var a = vereinAnschrift(vereinAdressen || {}, f.verein);
      if (a && a.strasse) f = Object.assign({}, f, { name: a.name || f.name, strasse: a.strasse, plz_ort: a.plz_ort || "" });
    }
    var b = rechnungSummeAus(f.pauschale, f.zuschlag, f.klein);
    return R.bauen(rechnungWerte(rechnungStamm(rg), f, b, rg.nummer));
  }
  // Viele Rechnungen auf einmal: jede wird neu gebaut (wie "PDF laden"),
  // dazu eine Liste als CSV. Rechnungen aus Fassungen vor den gespeicherten
  // Feldern lassen sich nicht neu bauen - sie stehen nur in der Liste.
  function rechnungenAlsZip(liste, dateiname, knopf) {
    if (!liste || !liste.length) return Promise.resolve();
    var mit = liste.filter(rgBaubar);
    var ohne = liste.filter(function (rg) { return !rgBaubar(rg); });
    var vorher = knopf ? Array.prototype.slice.call(knopf.childNodes) : null;
    if (knopf) knopf.disabled = true;
    var dateien = [], namen = {}, dateiVon = {};
    function eindeutig(n) {
      var basis = n, i = 2;
      while (namen[n]) n = basis.replace(/\.pdf$/i, "") + "-" + (i++) + ".pdf";
      namen[n] = 1; return n;
    }
    return ladeRechnung().then(function (R) {
      return mit.reduce(function (p, rg, i) {
        return p.then(function () {
          if (knopf) knopf.textContent = "Baue " + (i + 1) + " von " + mit.length + " …";
          return rechnungBlob(rg, R).then(function (blob) { return blob.arrayBuffer(); }).then(function (buf) {
            var n = eindeutig(rechnungDateiname(rg.nummer, rg.felder.verein || rg.felder.name || rg.verein));
            dateiVon[rg.id] = n;
            dateien.push({ name: n, bytes: new Uint8Array(buf) });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      var zeilen = [["Nummer", "Datum", "Verein", "Betrag", "Stand", "bezahlt am", "Datei"]];
      liste.slice().sort(function (x, y) { return (x.datum || "") < (y.datum || "") ? -1 : 1; }).forEach(function (rg) {
        zeilen.push([rg.nummer, rg.datum ? new Date(rg.datum).toLocaleDateString("de-DE") : "", rg.verein || "",
          String(Math.round((Number(rg.betrag) || 0) * 100) / 100).replace(".", ","),
          rechnungEntfallen(rg) ? "entfallen" : rechnungBezahlt(rg) ? "bezahlt" : "offen",
          rg.gezahlt_am ? new Date(rg.gezahlt_am).toLocaleDateString("de-DE") : "",
          dateiVon[rg.id] || "(alte Fassung, kein PDF)"]);
      });
      dateien.push({ name: "Rechnungen.csv", bytes: new TextEncoder().encode("﻿" + zeilen.map(function (z) {
        return z.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n")) });
      pdfHerunterladen(zipBauen(dateien), dateiname);
      kurzMeldung(mit.length + (mit.length === 1 ? " Rechnung" : " Rechnungen") + " als ZIP geladen ✓", "gut");
      if (ohne.length) meldung(ohne.length + (ohne.length === 1 ? " Rechnung stammt" : " Rechnungen stammen")
        + " aus einer alten Fassung ohne gespeicherte Angaben. Sie stehen nur in der Liste Rechnungen.csv.", "warn");
    }).catch(function (e) {
      meldung("Das ZIP ließ sich nicht bauen: " + (e && e.message ? e.message : e), "warn");
    }).then(function () {
      if (!knopf) return;
      knopf.disabled = false;
      if (vorher) { leeren(knopf); vorher.forEach(function (n) { knopf.appendChild(n); }); }
    });
  }

  // Offene Rechnungen: geschrieben, aber kein Zahlungseingang vermerkt.
  // "gezahlt_am" ist null, solange nichts da ist.
  // Hiess bis Fassung 284 offeneRechnungen - genau wie die Funktion fuer
  // die Startseite weiter unten, die sie ueberschrieb.
  function rechnungenOffenSumme(liste) {
    var offen = (liste || []).filter(rechnungOffen);
    var summe = 0, aeltester = null;
    offen.forEach(function (rg) {
      summe += Number(rg.betrag) || 0;
      var d = new Date(rg.datum);
      if (!aeltester || d < aeltester) aeltester = d;
    });
    return { zeilen: offen, summe: summe,
             tage: aeltester ? Math.floor((new Date() - aeltester) / 86400000) : 0 };
  }
  // "Entfaellt" und zurueck. War sie (faelschlich) bezahlt, gehen Datum
  // und Haken mit weg - sonst stuende das Spiel weiter im Archiv.
  function entfallenSetzen(rg, an) {
    var f = Object.assign({}, rg.felder || {}), warBezahlt = rechnungBezahlt(rg);
    if (an) f.entfallen = isoTag(new Date()); else delete f.entfallen;
    var aenderung = { felder: f };
    if (an && rg.gezahlt_am) aenderung.gezahlt_am = null;
    return speichern(sb.from("rechnungen").update(aenderung).eq("id", rg.id)).then(function (r) {
      if (r && r.error) { meldung(fehlerText(r.error), "warn"); return false; }
      rg.felder = f;
      if (an && rg.gezahlt_am) rg.gezahlt_am = null;
      rechnungenVergessen();
      if (an && warBezahlt) bezahltMarken((rg.kennungen || []).map(function (k) { return { kennung: k, bezahlt: null }; }));
      rechnungsstandLaden();
      return true;
    });
  }
  // Fassung 371: ein Spiel wird abgegeben (krank, ein Kollege uebernimmt).
  // Hing daran schon eine vorbereitete Rechnung, ist ihre Nummer vergeben.
  // Geht sie mit auf das naechste eigene Spiel, bleibt die Reihe ohne
  // Luecke - aber nur, wenn das naechste noch keine hat, sonst stuende die
  // Nummer hinter einer spaeteren. Bezahlte und solche mit mehreren
  // Spielen bleiben, wie sie sind: was davon beim Verein liegt, weiss nur
  // der Nutzer.
  function rechnungBeimAbgeben(kennung, beginn) {
    if (!session || !fn("abrechnung")) return Promise.resolve(null);
    return ladeProfil().then(function () { return ladeEinsaetze(); })
      .then(function () { return Promise.all([rechnungenLaden(), vereinAdressenLaden()]); })
      .then(function () {
        var rg = rechnungFuerSpiel({ kennung: kennung });
        if (!rg) return null;
        var plan = { nummer: rg.nummer, art: "offen" };
        if (rechnungBezahlt(rg)) { plan.art = "bezahlt"; return plan; }
        if ((rg.kennungen || []).length > 1) { plan.art = "buendel"; return plan; }
        var ab = new Date(beginn).getTime();
        var weiter = rechnungSpiele().filter(function (sp) {
          return sp.kennung !== kennung && new Date(sp.beginn).getTime() > ab;
        }).sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; })[0];
        if (weiter && !rechnungFuerSpiel(weiter)) plan.naechstes = { kennung: weiter.kennung, beginn: weiter.beginn, paarung: weiter.paarung };
        var lp = loeschPlan(rg);
        plan.loeschen = { ruecken: loeschUmbenennung(lp), luecke: lp.luecke, frei: lp.frei };
        plan.ausfuehren = function (weg) {
          if (weg === "entfaellt") return entfallenSetzen(rg, true);
          if (weg === "loeschen") return rechnungLoeschen(lp).then(function (e) { if (e) plan.geloescht = e; return !!e; });
          if (weg !== "umschreiben" || !plan.naechstes) return Promise.resolve(false);
          return rechnungUmschreiben(rg, weiter).then(function (e) { if (e) plan.anschrift = e.anschrift; return !!e; });
        };
        return plan;
      }).catch(function () { return null; });
  }
  // Fassung 374: "Doch selbst pfeifen" (app.js). Die beim Abgeben auf das
  // naechste Spiel umgeschriebene Rechnung kehrt zurueck, solange sie
  // niemand bezahlt hat und kein weiteres Spiel dazugekommen ist. Eine
  // entfallene oeffnet die App nicht von selbst: ob das PDF schon beim
  // Verein liegt, weiss nur, wer es geschrieben hat.
  function rechnungZurueck(kennung) {
    if (!session || !fn("abrechnung")) return Promise.resolve(null);
    return ladeProfil().then(function () { return ladeEinsaetze(); })
      .then(function () { return Promise.all([rechnungenLaden(), vereinAdressenLaden()]); })
      .then(function () {
        var echt = echteKennung(kennung);
        function hier(k) { return k === kennung || echteKennung(k) === echt; }
        if (rechnungZu(kennung) || rechnungFuerSpiel({ kennung: echt })) return null;
        var weg = (rechnungListe || []).filter(function (rg) {
          return rechnungEntfallen(rg) && (rg.kennungen || []).some(hier);
        })[0];
        if (weg) return { art: "entfallen", nummer: weg.nummer };
        var rg = (rechnungListe || []).filter(function (x) {
          var u = x.felder && x.felder.umgeschrieben;
          return u && u.von && hier(u.von) && rechnungOffen(x) && (x.kennungen || []).length === 1;
        })[0];
        var sp = rg && rechnungSpiele().filter(function (x) { return hier(x.kennung); })[0];
        if (!rg || !sp) return null;
        return rechnungUmschreiben(rg, sp).then(function (e) {
          if (!e) return null;
          // Zurueck an seinem Spiel ist sie nicht mehr umgeschrieben
          var felder = Object.assign({}, rg.felder); delete felder.umgeschrieben;
          return speichern(sb.from("rechnungen").update({ felder: felder }).eq("id", rg.id)).then(function (r) {
            if (!(r && r.error)) rg.felder = felder;
            return { art: "zurueck", nummer: rg.nummer };
          });
        });
      }).catch(function () { return null; });
  }
  // Dieselbe Zeile, ein anderes Spiel: Felder wie im Rechnungslauf
  // (laufForm), die Nummer bleibt. Fehlt die Anschrift des Vereins, holt
  // das naechste PDF sie aus der Vereinsliste (anschrift_offen).
  function rechnungUmschreiben(rg, sp) {
    var stamm = rechnungDaten(), b = buendelAus([sp]), f = laufForm(b, stamm);
    var s = rechnungSummeAus(f.pauschale, f.zuschlag, f.klein);
    var felder = { name: f.name, strasse: f.strasse, plz_ort: f.plz_ort, verein: f.verein,
                   zeilen: f.zeilen, datum: f.datum, ort: f.ort, klasse: f.klasse,
                   pauschale: s.pauschale, zuschlag: s.zuschlag, klein: s.klein,
                   absender: absenderAus(stamm),
                   umgeschrieben: { von: (rg.kennungen || [])[0] || null, am: isoTag(new Date()) } };
    if (!f.strasse) felder.anschrift_offen = true;
    var aenderung = { kennungen: f.kennungen, datum: isoTag(b.tag), verein: f.verein || f.name,
                      betrag: Math.round(s.gesamt * 100) / 100, felder: felder };
    return speichern(sb.from("rechnungen").update(aenderung).eq("id", rg.id)).then(function (r) {
      if (r && r.error) { meldung(fehlerText(r.error), "warn"); return null; }
      Object.keys(aenderung).forEach(function (k) { rg[k] = aenderung[k]; });
      rechnungenVergessen();
      rechnungsstandLaden();
      return { anschrift: !!f.strasse };
    });
  }
  // Fassung 372: eine Rechnung ganz loeschen. "Entfaellt" laesst die
  // Nummer stehen - richtig, wenn das PDF schon beim Verein liegt, aber
  // nicht fuer eine vorbereitete Rechnung zu einem Spiel, das jetzt jemand
  // anders pfeift. Damit die Reihe ohne Luecke bleibt: stehen dahinter nur
  // Rechnungen fuer kommende, unbezahlte Spiele (die also noch niemand in
  // der Hand hat), ruecken sie eine Nummer auf, und der Zaehler geht mit
  // zurueck. Sonst bleibt die Nummer eine Luecke - eine schon verschickte
  // Rechnung umzunummerieren waere schlimmer.
  // Der Zaehler steht danach immer hinter der letzten verbliebenen Rechnung
  // (1.94). Bis 1.93 ging er nur zurueck, wenn er vorher genau passte.
  function nummerTeile(nr) {
    // Erst das eigene Praefix: "2026" ohne Strich las sich sonst als Teil der Zahl
    var s = String(nr || "").trim(), jahr = (s.match(/20\d\d/) || [])[0];
    var p = laufPraefix(jahr || new Date().getFullYear()), rest = s.indexOf(p) === 0 ? s.slice(p.length) : "";
    if (/^\d+$/.test(rest)) return { praefix: p, zahl: parseInt(rest, 10), breite: rest.length };
    var m = s.match(/^(.*?)(\d+)$/);
    return m ? { praefix: m[1], zahl: parseInt(m[2], 10), breite: m[2].length } : null;
  }
  function loeschPlan(rg) {
    var t = nummerTeile(rg.nummer), lp = { rg: rg, teile: t, ruecken: [], luecke: false, frei: null, zaehler: null };
    if (!t) return lp;
    var andere = (rechnungListe || []).filter(function (x) {
      var u = x.id !== rg.id && nummerTeile(x.nummer);
      return u && u.praefix === t.praefix;
    });
    var spaeter = andere.filter(function (x) { return nummerTeile(x.nummer).zahl > t.zahl; })
      .sort(function (a, b) { return nummerTeile(a.nummer).zahl - nummerTeile(b.nummer).zahl; });
    // Steht dieselbe Nummer noch auf einer zweiten Rechnung, wird nichts frei
    var doppelt = andere.some(function (x) { return nummerTeile(x.nummer).zahl === t.zahl; });
    function fertig() {
      var hoch = 0;
      andere.forEach(function (x) { var i = lp.ruecken.indexOf(x); hoch = Math.max(hoch, i < 0 ? nummerTeile(x.nummer).zahl : t.zahl + i); });
      var naechste = hoch ? hoch + 1 : t.zahl;
      if (zaehlerGilt(t.praefix)) {
        // Wer den Zaehler selbst kleiner gesetzt hat, behaelt ihn
        var gesetzt = parseInt(rechnungDaten().nummer, 10);
        if (gesetzt > naechste) lp.zaehler = naechste; else naechste = gesetzt;
      }
      lp.frei = t.praefix + String(naechste).padStart(t.breite, "0");
      return lp;
    }
    if (doppelt) return fertig();
    var von = anstossSucher(), jetzt = new Date();
    var nochNichtDraussen = function (x) {
      if (rechnungBezahlt(x) || rechnungEntfallen(x) || !(x.kennungen || []).length) return false;
      return x.kennungen.every(function (k) { var a = von(k); return a && a > jetzt; });
    };
    if (!spaeter.every(nochNichtDraussen)) { lp.luecke = true; return fertig(); }
    lp.ruecken = spaeter;
    return fertig();
  }
  function loeschUmbenennung(lp) {
    return lp.ruecken.map(function (x, i) {
      return { alt: x.nummer, neu: lp.teile.praefix + String(lp.teile.zahl + i).padStart(lp.teile.breite, "0"), verein: x.verein || "" };
    });
  }
  function rechnungLoeschen(lp) {
    var rg = lp.rg, warBezahlt = rechnungBezahlt(rg), umbenannt = [];
    return wegwerfen("rechnung", "Rechnung " + rg.nummer + (rg.verein ? ", " + rg.verein : ""), rg).then(function (kw) {
      if (!kw) return null;
      return speichern(sb.from("rechnungen").delete().eq("id", rg.id)).then(function (r) { if (r && r.error) kw.zurueck(); return r || {}; });
    }).then(function (r) {
      if (!r) return null;
      if (r.error) { meldung("Nicht gelöscht: " + fehlerText(r.error), "warn"); return null; }
      if (warBezahlt) bezahltMarken((rg.kennungen || []).map(function (k) { return { kennung: k, bezahlt: null }; }));
      var namen = loeschUmbenennung(lp);
      // Aufsteigend: jede rueckt auf die gerade frei gewordene Nummer
      return lp.ruecken.reduce(function (kette, x, i) {
        return kette.then(function (ok) {
          if (!ok) return false;
          return speichern(sb.from("rechnungen").update({ nummer: namen[i].neu }).eq("id", x.id)).then(function (r2) {
            if (r2 && r2.error) { meldung("Rechnung " + x.nummer + " nicht umbenannt: " + fehlerText(r2.error), "warn"); return false; }
            x.nummer = namen[i].neu; umbenannt.push(namen[i]); return true;
          });
        });
      }, Promise.resolve(true)).then(function (alle) {
        var zaehler = alle && lp.zaehler ? zaehlerZurueck(lp.teile.praefix, lp.zaehler) : Promise.resolve(true);
        return zaehler.then(function () {
          rechnungenVergessen(); rechnungsstandLaden();
          // Ein vorbereiteter Rechnungslauf traegt noch die alten Nummern
          if (!laufLaeuft) laufListe = null;
          if (rechnungForm && !rechnungForm.nummerManuell) rechnungForm.nummer = "";
          return { umbenannt: umbenannt, frei: alle ? lp.frei : null };
        });
      });
    });
  }
  // Fassung 372: esrw.de traegt jemand anders ein (oder sagt das Spiel ab),
  // und an dem Spiel haengt schon eine Rechnung. Gefragt wird nur fuer
  // Spiele, die noch kommen - was gespielt ist, liegt beim Verein. Und nur
  // mit geladenen Einteilungen: ohne sie fehlte jedes Spiel.
  function spielTagVon(rg) {
    var m = String((rg.felder && rg.felder.datum) || "").match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    return m ? m[3] + "-" + m[2] + "-" + m[1] : String(rg.datum || "").slice(0, 10);
  }
  function rechnungOhneSpiel(rg, von, heute) {
    if (!rg || rechnungBezahlt(rg) || rechnungEntfallen(rg) || (rg.felder && rg.felder.behalten)) return "";
    var ks = rg.kennungen || [];
    if (!ks.length || spielTagVon(rg) < heute) return "";
    if (ks.some(function (k) { return spielEntfaellt(echteKennung(k)); })) return "abgesagt";
    return ks.some(function (k) { return !von(k); }) ? "ausgetragen" : "";
  }
  function rechnungenOhneSpiel() {
    if (!session || !fn("abrechnung") || !ctx || !ctx.daten || !(ctx.daten.personen || []).length) return Promise.resolve([]);
    return ladeProfil().then(function () { return Object.keys(einsaetze || {}).length ? null : ladeEinsaetze(); })
      .then(rechnungenLaden).then(function (liste) {
        var von = anstossSucher(), heute = isoTag(new Date());
        return (liste || []).filter(function (rg) { return !!rechnungOhneSpiel(rg, von, heute); }).map(function (rg) {
          return { id: rg.id, nummer: rg.nummer, verein: rg.verein || "", grund: rechnungOhneSpiel(rg, von, heute) };
        });
      }).catch(function () { return []; });
  }
  function rechnungAustragenFragen(id) {
    var rg = (rechnungListe || []).filter(function (x) { return x.id === id; })[0];
    if (!rg) return Promise.resolve(false);
    var grund = rechnungOhneSpiel(rg, anstossSucher(), isoTag(new Date()));
    var lp = loeschPlan(rg), um = loeschUmbenennung(lp), f = rg.felder || {};
    var paar = (f.zeilen && f.zeilen[0] || []).filter(Boolean).join(" – ");
    var spiel = (paar ? ctx.amStueck(paar) : rg.verein || "") + (f.datum ? " am " + f.datum : "");
    function zeile(wert, titel, rechts) {
      var z = h("button", { type: "button", class: "falt-kopf" }, [h("b", { text: titel }), h("span", { class: "falt-wert", text: rechts })]);
      z._wert = wert; return z;
    }
    return ctx.nachfrage({ titel: "Rechnung " + rg.nummer,
      text: (grund === "abgesagt" ? "Das Spiel " + spiel + " ist abgesagt." : "Beim Spiel " + spiel + " pfeift jetzt jemand anders, du bist ausgetragen.")
        + " Soll die Rechnung weg und ihre Nummer wieder frei werden?"
        + (um.length ? " Deine späteren Rechnungen rücken dann auf (" + um[0].alt + " wird " + um[0].neu + ")." : lp.luecke ? " Die Nummer bliebe eine Lücke." : "")
        + "\n\nLiegt sie schon beim Verein, nimm „entfällt“.",
      ja: false, nein: "Später",
      wahl: [zeile("loeschen", "Rechnung löschen", um.length ? "spätere rücken auf" : lp.luecke ? "Nr. bleibt eine Lücke" : "Nr. wird wieder frei"),
             zeile("entfaellt", "Rechnung entfällt", "liegt schon beim Verein"),
             zeile("behalten", "Behalten", "nicht mehr fragen")] })
      .then(function (weg) {
        if (weg === "loeschen") return rechnungLoeschen(lp).then(function (e) { if (e) kurzMeldung(loeschErgebnisText(rg.nummer, e), "gut"); return !!e; });
        if (weg === "entfaellt") return entfallenSetzen(rg, true).then(function (ok) { if (ok) kurzMeldung("Rechnung " + rg.nummer + " entfällt ✓", "gut"); return ok; });
        if (weg !== "behalten") return false;
        var neu = Object.assign({}, f, { behalten: isoTag(new Date()) });
        return speichern(sb.from("rechnungen").update({ felder: neu }).eq("id", rg.id)).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error), "warn"); return false; }
          rg.felder = neu; return true;
        });
      });
  }
  function loeschErgebnisText(nummer, e) {
    var t = "Rechnung " + nummer + " ist gelöscht";
    if (e.umbenannt.length) return t + ". " + e.umbenannt.map(function (u) { return u.alt + " heißt jetzt " + u.neu; }).join(", ") + ", lade deren PDF neu." + (e.frei ? " Die nächste neue ist " + e.frei + "." : "");
    return t + (e.frei === nummer ? ", die nächste Rechnung bekommt wieder ihre Nummer." : e.frei ? ". Die nächste Rechnung bekommt die Nummer " + e.frei + "." : ".");
  }
  function rechnungLoeschenFragen(rg) {
    var lp = loeschPlan(rg), um = loeschUmbenennung(lp);
    var text = um.length ? "Die späteren Rechnungen rücken eine Nummer auf: " + um.map(function (u) { return u.alt + " wird " + u.neu + (u.verein ? " (" + u.verein + ")" : ""); }).join(", ") + "."
      : lp.luecke ? "Ihre Nummer bleibt eine Lücke: spätere Rechnungen können schon beim Verein sein. Die nächste Rechnung bekommt die Nummer " + lp.frei + "."
      : lp.frei === rg.nummer ? "Die nächste Rechnung bekommt wieder die Nummer " + rg.nummer + "."
      : lp.frei ? "Die nächste Rechnung bekommt die Nummer " + lp.frei + "."
      : "Sie verschwindet aus der Liste.";
    var rat = rechnungEntfallen(rg) ? "Lösch sie nur, wenn sie nie beim Verein war. Sonst lass sie als „entfällt“ stehen."
      : rechnungBezahlt(rg) ? "Sie ist als bezahlt vermerkt. Ihre Spiele stehen danach wieder ohne Rechnung da."
      : "Liegt sie schon beim Verein, nimm lieber „Entfällt“: dann bleibt sie mit ihrer Nummer stehen.";
    ctx.nachfrage({ titel: "Rechnung " + rg.nummer + " löschen?", text: text + "\n\n" + rat + korbSatz() })
      .then(function (ok) {
        if (!ok) return;
        return rechnungLoeschen(lp).then(function (e) {
          if (!e) return;
          kurzMeldung(loeschErgebnisText(rg.nummer, e), "gut");
          rendereAbrechnung();
        });
      });
  }
  function zahlungSetzen(rg, datum) {
    // Von Hand zurueckgestellt heisst: bleibt offen, auch nach dem Spiel
    // (nachSpielBezahlen). Von Hand bezahlt hebt das wieder auf.
    var aenderung = { gezahlt_am: datum }, f = Object.assign({}, rg.felder || {});
    if (!datum !== !!f.offen_gehalten) {
      if (datum) delete f.offen_gehalten; else f.offen_gehalten = true;
      aenderung.felder = f;
    }
    // Kam doch noch Geld, gilt "Entfaellt" nicht mehr - sonst kaeme es beim
    // Zurueckstellen wieder zum Vorschein
    if (f.entfallen) { delete f.entfallen; aenderung.felder = f; }
    return speichern(sb.from("rechnungen").update(aenderung).eq("id", rg.id))
      .then(function (r) {
        if (r && r.error) {
          meldung(fehlerText(r.error) + (/gezahlt_am/.test(r.error.message || "")
            ? ", schema.sql (v54) ausführen." : ""), "warn");
          return false;
        }
        rg.gezahlt_am = datum;
        if (aenderung.felder) rg.felder = aenderung.felder;
        rechnungenVergessen();     // damit Übersicht und Leiste neu rechnen
        // Die Spiele dieser Rechnung gehen mit: eingegangenes Geld
        // heisst, dass sie durch sind. Nimmt jemand den Eingang
        // zurueck, stehen sie wieder auf "Unterwegs". Ohne das wuerde
        // dasselbe Spiel in der Abrechnung anders dastehen als in der
        // Rechnungsliste - genau das war der Fehler, als das Abhaken
        // noch beim Schreiben der Rechnung passierte.
        var wann = datum ? new Date(datum).toISOString() : null;
        bezahltMarken((rg.kennungen || []).map(function (k) { return { kennung: k, bezahlt: wann }; }));
        // Steht die Abrechnung offen, zeigt ihre Leiste sonst bis zum
        // naechsten Laden den alten Stand. Neu laden statt nur
        // nachrechnen: rechnungenVergessen() hat aufRechnung geleert,
        // und ohne die Karte kommen "Abrechnen" und "Unterwegs" beide
        // auf null.
        rechnungsstandLaden();
        return true;
      });
  }

  // Eine geschriebene Rechnung nachtraeglich umnummerieren. Kommt vor:
  // vertippt, oder die Buchhaltung will eine andere Reihe. Die
  // Zugriffsregel erlaubt es laengst (Richtlinie "eigene Rechnungen",
  // for all) - es fehlte nur der Weg dorthin.
  // Kein Systemdialog: prompt() verschluckt auf dem Handy den Text, das
  // stand schon bei den Mitfahrten im Weg. Die Zeile wird stattdessen
  // kurz selbst zum Formular.
  function nummerAendern(rg, zeile) {
    if (!zeile || zeile.querySelector(".nummer-aendern")) return;
    var feld = h("input", { type: "text", class: "mg-feld", "aria-label": "Rechnungsnummer", value: rg.nummer || "" });
    var hinweis = h("small", { class: "meta" });
    function pruefen() {
      var wert = feld.value.trim();
      var doppelt = (rechnungListe || []).some(function (x) {
        return x.id !== rg.id && String(x.nummer) === wert;
      });
      hinweis.className = doppelt ? "achtung" : "meta";
      hinweis.textContent = !wert ? "Die Nummer darf nicht leer sein."
        : doppelt ? "Diese Nummer hat schon eine andere Rechnung." : "";
      return !!wert && !doppelt;
    }
    feld.addEventListener("input", pruefen);
    var speichernKnopf = h("button", { type: "button", class: "mg-haupt", text: "Übernehmen" });
    speichernKnopf.addEventListener("click", function () {
      if (!pruefen()) return;
      var wert = feld.value.trim();
      speichernKnopf.disabled = true; speichernKnopf.textContent = "speichert …";
      speichern(sb.from("rechnungen").update({ nummer: wert }).eq("id", rg.id))
        .then(function (r) {
          if (r && r.error) {
            speichernKnopf.disabled = false; speichernKnopf.textContent = "Übernehmen";
            meldung("Nummer konnte nicht geändert werden: " + fehlerText(r.error), "warn");
            return;
          }
          // Die Liste neu holen: daraus entsteht auch der naechste Vorschlag.
          rechnungenVergessen();
          kurzMeldung("Rechnung heißt jetzt " + wert + " ✓", "gut");
          rendereAbrechnung();
        });
    });
    var box = h("div", { class: "nummer-aendern" }, [
      h("div", { class: "zweit" }, [feld, speichernKnopf,
        h("button", { type: "button", class: "mg-neben", text: "Abbrechen",
          onclick: function () { box.remove(); } })]),
      hinweis,
      h("small", { class: "meta", text: "Ändert nur den Eintrag hier. Ein schon verschicktes PDF trägt weiter die alte Nummer." })
    ]);
    zeile.appendChild(box);
    feld.focus();
  }
  // Das Rechnungsblatt neu zeichnen, ohne von aussen etwas zu wissen.
  function nochmalRechnung() { abrechnungPanel = "rechnung"; rendereAbrechnung(); }

  // Die eigenen Daten stehen an zwei Stellen (Rechnungsblatt und Konto) -
  // deshalb einmal gebaut.
  // Auf dem Rechnungsblatt steht nur noch, was die Rechnung zusaetzlich
  // braucht. Name und Anschrift kommen aus dem Profil - eine Stelle, ein Wert.
  function stammdatenFormular(fertig) {
    var d = rechnungDaten();
    var fVer = h("input", { type: "text", value: d.verein || "ESRW", placeholder: "Verein" });
    // Der Platzhalter war 50 Zeichen lang und wurde im Feld mitten im Wort
    // abgeschnitten ("steht in Klammern hinte..."). Ein abgeschnittener
    // Hinweis hilft niemandem - er steht jetzt unter dem Feld, wo er
    // stehenbleiben darf.
    var fNr = h("input", { type: "text", value: d.sr_nummer || "", placeholder: "z. B. 12345" });
    var fSt = h("input", { type: "text", value: d.steuernummer || "", placeholder: "Steuernummer" });
    var fKlein = h("input", { type: "checkbox" }); fKlein.checked = d.klein !== false;
    var fPraefix = h("input", { type: "text", value: d.praefix || (new Date().getFullYear() + "-"), style: "width:7em" });
    var fNummer = h("input", { type: "number", min: "1", value: String(d.nummer || 1), style: "width:6em" });
    // Name und Anschrift hier, nicht im Profil: der Knopf "Im Profil
    // aendern" fuehrte aus der halbfertigen Rechnung heraus, und zurueck
    // kam man nur ueber die Abrechnung. Gespeichert wird beides im
    // Rechnungskopf (profile.rechnung), das Profil bleibt, wie es ist.
    // Der Profilname steht wie auf esrw.de ("Nachname, Vorname") - auf
    // einen Briefkopf gehoert die gewohnte Reihenfolge.
    var nameVor = /,/.test(d.name || "") ? d.name.split(",").slice(1).join(",").trim() + " " + d.name.split(",")[0].trim() : (d.name || "");
    var fName = h("input", { type: "text", value: nameVor, placeholder: "Vorname Nachname", autocomplete: "name" });
    var fStr = h("input", { type: "text", value: d.strasse || "", placeholder: "Straße und Nr.", autocomplete: "street-address" });
    var fOrt = h("input", { type: "text", value: d.plz_ort || "", placeholder: "PLZ und Ort", autocomplete: "postal-code" });
    var blatt = h("div", { class: "mg-form", "data-wache": "Rechnungsdaten" }, [
      h("label", { text: "Dein Name (Absender)" }), fName,
      h("label", { text: "Straße und Nr." }), fStr,
      h("label", { text: "PLZ und Ort" }), fOrt,
      h("label", { text: "Verein" }), fVer,
      h("label", { text: "Schiedsrichternummer" }), fNr,
      h("small", { class: "feld-hinweis", text: "Steht auf esrw.de in Klammern hinter deinem Namen." }),
      h("label", { text: "Steuernummer" }), fSt,
      h("label", { class: "schalter", style: "margin-top:8px" }, [fKlein, " Kleinunternehmer nach § 19 UStG"]),
      h("label", { text: "Nächste Rechnungsnummer" }),
      h("div", { class: "zweit" }, [fPraefix, fNummer]),
      h("button", { type: "button", class: "haupt", text: "Daten merken", onclick: function () {
        if (!fName.value.trim() || !fStr.value.trim() || !fOrt.value.trim()) {
          kurzMeldung("Bitte Name, Straße und Ort eintragen. Sie stehen als Absender auf der Rechnung.", "warn"); return;
        }
        rechnungDatenSpeichern({ name: fName.value.trim(), strasse: fStr.value.trim(), plz_ort: fOrt.value.trim(),
                                 verein: fVer.value.trim(), sr_nummer: fNr.value.trim(), steuernummer: fSt.value.trim(),
                                 klein: fKlein.checked, praefix: fPraefix.value.trim(), nummer: parseInt(fNummer.value, 10) || 1,
                                 // Von Hand geaendert gilt ab jetzt, also fuer dieses Jahr
                                 nummer_fuer: fNummer.value === String(d.nummer || 1) && fPraefix.value.trim() === String(d.praefix || "") ? d.nummer_fuer || null
                                   : (fPraefix.value.trim() || new Date().getFullYear() + "-").replace(/\d{4}/, String(new Date().getFullYear())) })
          .then(function (ok) {
            kurzMeldung(ok ? "Gemerkt ✓ Gilt auf allen Geräten." : "Konnte nicht gespeichert werden.", ok ? "gut" : "warn");
            if (ok && ctx.wacheFrei) ctx.wacheFrei();
            if (ok && fertig) fertig();
          });
      } })
    ]);
    // Haengt an der offenen Rechnung: von aussen geht es nicht wieder auf,
    // also verspricht die Meldung es auch nicht.
    blatt._wacheAuf = false;
    return blatt;
  }

  // Ein Supabase-Aufruf ist kein echtes Promise (kein .catch) - das hier
  // macht eines daraus, damit ein Fehler beim Notieren nicht die fertige
  // Rechnung kaputtmacht.
  // Ein Streifen oben, solange etwas unterwegs ist. Das graue Skelett
  // sieht man auf einem hellen Handy im Sonnenlicht kaum; ein laufender
  // Balken am oberen Rand faellt auf, ohne im Weg zu sein.
  var laufende = 0, ladeTimer = null;
  function ladeAn() {
    laufende++;
    if (laufende === 1) {
      // Erst nach einem Moment - bei schnellen Abrufen soll nichts blitzen
      clearTimeout(ladeTimer);
      ladeTimer = setTimeout(function () {
        if (laufende > 0) document.documentElement.classList.add("laedt");
      }, 220);
    }
  }
  function ladeAus() {
    laufende = Math.max(0, laufende - 1);
    if (!laufende) { clearTimeout(ladeTimer); document.documentElement.classList.remove("laedt"); }
  }

  // Supabase gibt je Abfrage hoechstens 1000 Zeilen und kappt still. bau()
  // liefert jedes Mal eine neue Abfrage, mit eindeutiger Reihenfolge -
  // sonst kann beim Blaettern eine Zeile doppelt kommen und eine fehlen.
  // Antwortet wie eine einzelne Abfrage: { data } oder { error }.
  function alleSeiten(bau) {
    var raus = [];
    function weiter(ab) {
      return Promise.resolve(bau().range(ab, ab + 999)).then(function (r) {
        if (r && r.error) return r;
        var teil = (r && r.data) || [];
        raus = raus.concat(teil);
        return teil.length === 1000 && raus.length < 100000 ? weiter(ab + 1000) : { data: raus };
      });
    }
    return weiter(0);
  }
  function speichern(aufruf) {
    ladeAn();
    return Promise.resolve().then(function () { return aufruf; })
      .catch(function (e) { return { error: e }; })
      .then(function (r) { ladeAus(); return r; });
  }

  // --------------------------------------------------------- Rechnungslauf
  // Bewusst nicht still: zuerst steht die ganze Liste da, mit Nummer,
  // Empfaenger und Betrag, und einzelne lassen sich abwaehlen. Geschrieben
  // wird erst auf Ansage. Was dann passiert, ist genau das, was eine
  // einzelne Rechnung auch tut - gleiche Felder (rechnungWerte), gleiche
  // Zeile in "rechnungen", gleiche Marke am Spiel.
  // Je Spiel eine Rechnung ist der Normalfall. Wer mehrere Spiele eines
  // Vereins am selben Tag auf ein Blatt will, schaltet es im Lauf um.
  var laufListe = null, laufLaeuft = false, laufFertig = null, laufJeSpiel = true;
  // Die Eintraege aus dem EHV-Verzeichnis: daraus fuellt der Lauf eine
  // fehlende Anschrift vor, ohne dass man erst in die Vereinsliste muss.
  var vereinVorschlaege = [];
  // Wer eine ungepruefte Anschrift fuer richtig haelt, sagt "Stimmt".
  // Gezaehlt wird nur, was zur jetzigen Anschrift passt: aendert sie
  // jemand, zaehlen die alten Stimmen nicht mehr mit.
  var vereinStimmen = {};
  function stimmenFuer(a) {
    if (!a || !a.verein) return [];
    return (vereinStimmen[a.verein] || []).filter(function (b) {
      return (b.strasse || "") === (a.strasse || "") && (b.plz_ort || "") === (a.plz_ort || "");
    });
  }
  function anschriftStimmt(a, fertig) {
    if (!a || !a.strasse || a.verifiziert || !session) return null;
    var st = stimmenFuer(a), ich = session.user.id;
    var meine = st.some(function (b) { return b.person === ich; });
    var eigen = a.angelegt_von === ich;
    var andere = st.filter(function (b) { return b.person !== ich; }).length;
    var satz = a.strasse + ", " + (a.plz_ort || "") + " (ungeprüft)"
      + (a.von && !eigen ? ", eingetragen von " + anzeigeName(a.von, "") : "")
      + (andere ? " · " + andere + (andere === 1 ? " Kollege sagt" : " Kollegen sagen") + ": stimmt" : "");
    var box = h("div", { class: "anschrift-stimmt" }, [h("small", { text: satz })]);
    if (meine || eigen) {
      box.appendChild(h("small", { class: "gut", text: meine ? "Du hast sie bestätigt ✓" : "Von dir eingetragen." }));
      return box;
    }
    var knopf = h("button", { type: "button", class: "mg-neben", text: "Stimmt" });
    knopf.addEventListener("click", function () {
      knopf.disabled = true;
      var zeile = { verein: a.verein, person: ich, name: (profil && (profil.name || profil.slug)) || "",
                    strasse: a.strasse || "", plz_ort: a.plz_ort || "", am: new Date().toISOString() };
      speichern(sb.from("vereine_bestaetigungen").upsert(zeile, { onConflict: "verein,person" })).then(function (r) {
        knopf.disabled = false;
        if (r && r.error) {
          meldung(fehlerText(r.error) + (/vereine_bestaetigungen/.test(r.error.message || "") ? ", schema.sql (v62) ausführen." : ""), "warn");
          return;
        }
        (vereinStimmen[a.verein] = (vereinStimmen[a.verein] || []).filter(function (b) { return b.person !== ich; })).push(zeile);
        kurzMeldung("Danke ✓ Der Betreiber sieht, dass die Anschrift stimmt.", "gut");
        if (fertig) fertig();
      });
    });
    box.appendChild(knopf);
    return box;
  }

  function laufPraefix(jahr) {
    var stamm = rechnungDaten();
    var p = stamm.praefix != null && stamm.praefix !== "" ? String(stamm.praefix) : jahr + "-";
    return /\d{4}/.test(p) ? p.replace(/\d{4}/, String(jahr)) : p;
  }
  function laufHoechste(praefix) {
    var hoch = 0;
    (rechnungListe || []).forEach(function (rg) {
      var s = String(rg.nummer || "");
      if (s.indexOf(praefix) !== 0) return;
      var n = parseInt(s.slice(praefix.length).replace(/\D/g, ""), 10);
      if (n > hoch) hoch = n;
    });
    return hoch;
  }
  // Die Nummern im Voraus vergeben, damit in der Liste steht, was
  // hinterher wirklich auf den Rechnungen steht.
  //
  // Je Praefix ein eigener Zaehler: ein Spiel im Dezember und eines im
  // Januar gehoeren in verschiedene Jahre. Der Zaehler aus dem Profil gilt
  // fuer das Praefix der ersten Rechnung - das ist die Ansage des Nutzers,
  // genauso wie in nummerVorschlag(); weitere Praefixe zaehlen von ihrer
  // hoechsten weiter. Schon vergebene Nummern werden uebersprungen, sonst
  // schriebe ein Lauf eine Nummer zum zweiten Mal.
  function laufNummern(buendel) {
    var stamm = rechnungDaten(), vergeben = {}, zaehler = {}, erstes = true;
    (rechnungListe || []).forEach(function (rg) { vergeben[String(rg.nummer)] = 1; });
    buendel.forEach(function (b) {
      if (!b.gewaehlt) { b.nummer = null; return; }
      var praefix = laufPraefix(b.tag.getFullYear());
      if (zaehler[praefix] === undefined) {
        zaehler[praefix] = erstes || stamm.nummer_fuer ? zaehlerStand(praefix) : laufHoechste(praefix) + 1;
        erstes = false;
      }
      var n;
      do { n = praefix + String(zaehler[praefix]++).padStart(3, "0"); } while (vergeben[n]);
      vergeben[n] = 1; b.nummer = n;
    });
  }
  // Offene Spiele zu Buendeln: ein Verein, ein Tag. Genau die Gruppe, die
  // rechnungFormAusWahl() auf ein Blatt bringt.
  // Ein Buendel - die Spiele einer Rechnung samt Summen. Steht fuer
  // sich, weil auch die Rechnung aus der Karte es braucht.
  function buendelAus(teil) {
    var p = 0, z = 0, geschaetzt = false;
    teil.forEach(function (sp) {
      var x = rechnungBetrag(sp);
      p += (x.betrag || 0) - (x.zeit || 0); z += x.zeit || 0;
      if (x.geschaetzt) geschaetzt = true;
    });
    return { verein: heimVereinVon(teil[0]), tag: new Date(teil[0].beginn), spiele: teil,
             pauschale: Math.round(p * 100) / 100, zuschlag: Math.round(z * 100) / 100,
             geschaetzt: geschaetzt, gewaehlt: true };
  }
  function laufBauen() {
    // Dieselbe Auswahl wie die Stufe "Abrechnen": gepfiffen, geprueft,
    // ohne Rechnung, nicht bezahlt. Bis Fassung 277 nahm der Lauf auch
    // kommende Spiele und solche, deren Betrag von der Ordnung abweicht.
    var jetzt = new Date();
    var offen = rechnungSpiele().filter(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      return new Date(sp.beginn) < jetzt && !zuPruefen(sp)
        && !e.bezahlt && !rechnungZu(sp.kennung);
    });
    var gruppen = {}, reihe = [];
    offen.forEach(function (sp) {
      var k = laufJeSpiel ? sp.kennung
        : heimVereinVon(sp) + "|" + new Date(sp.beginn).toDateString();
      if (!gruppen[k]) { gruppen[k] = []; reihe.push(k); }
      gruppen[k].push(sp);
    });
    var buendel = [];
    reihe.forEach(function (k) {
      var g = gruppen[k].slice().sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      // Mehr als drei Spiele passen nicht auf ein Blatt. Dann zwei
      // Rechnungen an denselben Verein, mit aufeinanderfolgenden Nummern.
      for (var i = 0; i < g.length; i += 3) buendel.push(buendelAus(g.slice(i, i + 3)));
    });
    // Das aelteste zuerst - dann laufen die Nummern in der Reihenfolge der
    // Spiele und nicht in der, in der die Vereine zufaellig auftauchen.
    buendel.sort(function (a, b) { return a.tag - b.tag; });
    laufNummern(buendel);
    return buendel;
  }
  function laufAdresse(verein) {
    return vereinAnschrift(vereinAdressen || {}, verein);
  }
  function laufAnschriftForm(schl, buendel, nochmal) {
    var v = null;
    vereinVorschlaege.forEach(function (x) { if (!v && x.verein === schl) v = x; });
    var fName = h("input", { type: "text", value: (v && v.name) || schl, placeholder: "Name des Vereins" });
    var fStr = h("input", { type: "text", value: (v && v.strasse) || "", placeholder: "Straße und Nr.", autocomplete: "off" });
    var fOrt = h("input", { type: "text", value: (v && v.plz_ort) || "", placeholder: "PLZ und Ort", autocomplete: "off" });
    var knopf = h("button", { type: "button", class: "anfrage", text: "Anschrift speichern" });
    knopf.addEventListener("click", function () {
      var werte = { name: fName.value.trim() || schl, strasse: fStr.value.trim(), plz_ort: fOrt.value.trim() };
      if (!werte.strasse || !werte.plz_ort) { meldung("Straße und PLZ/Ort eintragen.", "warn"); return; }
      knopf.disabled = true;
      vereinSpeichern(schl, werte).then(function (ok) {
        knopf.disabled = false;
        if (!ok) return;
        if (!vereinAdressen) vereinAdressen = {};
        vereinAdressen[schl] = { verein: schl, name: werte.name, strasse: werte.strasse, plz_ort: werte.plz_ort };
        buendel.forEach(function (b) { if (vereinKanon(b.verein) === schl) b.gewaehlt = true; });
        laufNummern(buendel);
        kurzMeldung("Anschrift von " + schl + " gespeichert ✓", "gut");
        nochmal();
      });
    });
    return h("div", { class: "mg-form lauf-anschrift" }, [
      h("p", { class: "meta", style: "margin:0 0 4px", text: v
        ? "Anschrift von " + schl + " aus dem EHV-Verzeichnis, bitte kurz prüfen:"
        : "Anschrift von " + schl + " eintragen:" }),
      fName, fStr, fOrt, knopf]);
  }
  // Das Formular eines Buendels, wie rechnungFormAusWahl() es fuer die
  // Auswahl baut - nur ohne Oberflaeche und mit der Anschrift direkt aus
  // der Vereinsliste.
  function laufForm(b, stamm) {
    var a = laufAdresse(b.verein) || {};
    return {
      verein: b.verein, name: a.name || b.verein, strasse: a.strasse || "", plz_ort: a.plz_ort || "",
      zeilen: [0, 1, 2].map(function (i) {
        var sp = b.spiele[i];
        return sp ? [heimVereinVon(sp), gastVereinVon(sp)] : ["", ""];
      }),
      datum: b.tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }),
      ort: b.spiele[0].halle || "", klasse: b.spiele[0].liga || "",
      pauschale: b.pauschale, zuschlag: b.zuschlag, klein: stamm.klein !== false,
      kennungen: b.spiele.map(function (sp) { return sp.kennung; })
    };
  }
  // Der Dateiname einer Rechnung. Umlaute erst umschreiben, dann den Rest
  // wegwerfen: /[^\w]+/ kennt kein oe und machte aus "Kölner Junghaie"
  // ein "KlnerJunghaie". Der Name landet beim Verein im Postfach, also
  // soll er lesbar sein. Gross- und Kleinschreibung bleibt - ohneUmlaut()
  // weiter unten ist fuer Suchtext und macht alles klein.
  function rechnungDateiname(nummer, verein) {
    var v = String(verein || "Verein")
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
      .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
      .replace(/ß/g, "ss")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w]+/g, "");
    return "Abrechnung_" + String(nummer).replace(/[^\w-]+/g, "_") + "_" + (v || "Verein") + ".pdf";
  }

  // Eine Rechnung des Laufs: PDF bauen, Zeile schreiben, Spiele abhaken.
  // Das PDF wird nicht geladen, sondern behalten - der Browser laesst
  // mehrere Downloads hintereinander nicht zuverlaessig durch, also
  // entscheidet hinterher der Nutzer, wann sie kommen.
  function laufEine(b, stamm, R) {
    if (ctx && ctx.nutzen) ctx.nutzen("rechnung");
    var f = laufForm(b, stamm);
    var s = rechnungSummeAus(f.pauschale, f.zuschlag, f.klein);
    return R.bauen(rechnungWerte(stamm, f, s, b.nummer)).then(function (blob) {
      var name = rechnungDateiname(b.nummer, f.verein || f.name);
      return speichern(sb.from("rechnungen").insert({
        user_id: session.user.id, nummer: b.nummer,
        // isoTag() statt toISOString(): letzteres rechnet in UTC und wuerde
        // ein Spiel kurz nach Mitternacht auf den Vortag schreiben.
        datum: isoTag(b.tag),
        verein: f.verein || f.name, betrag: Math.round(s.gesamt * 100) / 100,
        kennungen: f.kennungen,
        felder: { name: f.name, strasse: f.strasse, plz_ort: f.plz_ort, verein: f.verein,
                  zeilen: f.zeilen, datum: f.datum, ort: f.ort, klasse: f.klasse,
                  pauschale: s.pauschale, zuschlag: s.zuschlag, klein: s.klein,
                  absender: absenderAus(stamm) }
      })).then(function (r) {
        if (r && r.error) throw new Error(fehlerText(r.error));
        // Geschrieben heisst nicht bezahlt. Bis Fassung 277 hakte der Lauf
        // jedes Spiel sofort ab - es sprang an "Geld" vorbei ins Archiv,
        // und niemand sah mehr, welche Rechnung noch offen ist. Abgehakt
        // wird, wenn das Geld da ist (zahlungSetzen).
        b.spiele.forEach(function (sp) { delete rechnungWahl[sp.kennung]; });
        rechnungBestaetigt(f.kennungen);
        return { nummer: b.nummer, verein: f.verein, blob: blob, name: name, betrag: s.gesamt };
      });
    });
  }
  function laufStarten(buendel, stamm) {
    var zu = buendel.filter(function (b) { return b.gewaehlt; });
    if (!zu.length || laufLaeuft) return;
    laufLaeuft = true;
    laufFertig = { fertig: [], fehler: null, gesamt: zu.length };
    abrechnungPanel = "lauf"; rendereAbrechnung();
    ladeRechnung().then(function (R) {
      // Hintereinander, nicht gleichzeitig: die Nummern haengen an der
      // Reihenfolge. Beim ersten Fehler wird abgebrochen - die uebrigen
      // Spiele bleiben offen, statt halb abgerechnet zu sein.
      return zu.reduce(function (kette, b) {
        return kette.then(function () {
          if (laufFertig.fehler) return null;
          kurzMeldung("Rechnung " + b.nummer + " (" + (laufFertig.fertig.length + 1)
                      + " von " + laufFertig.gesamt + ") …", "");
          return laufEine(b, stamm, R).then(function (e) {
            laufFertig.fertig.push(e);
          }, function (fehler) {
            laufFertig.fehler = { nummer: b.nummer, verein: b.verein,
                                  text: fehler && fehler.message ? fehler.message : String(fehler) };
          });
        });
      }, Promise.resolve());
    }).then(function () { laufAbschliessen(stamm); },
            function (e) {
              laufFertig.fehler = { text: e && e.message ? e.message : String(e) };
              laufAbschliessen(stamm);
            });
  }
  // Eine Rechnung fuer genau ein Spiel, aus der Karte heraus. Derselbe
  // Weg wie der Lauf: Anschrift aus der Vereinsliste, fortlaufende
  // Nummer, PDF auf dem Geraet. Fehlt, was der Lauf nicht ergaenzen
  // kann - Absender oder Anschrift des Vereins -, oeffnet sich das
  // Formular mit dem Spiel; dort laesst es sich nachtragen.
  // Wer eine Rechnung schreibt, hat die Betraege darauf gesehen - die
  // Vorschlaege daran gelten damit als geprueft. Vorher blieb an jedem
  // abgerechneten Spiel "Bestaetigen" stehen. Steht an zwei Stellen
  // (Einzelrechnung, Lauf) - beide rufen diese Funktion.
  function rechnungBestaetigt(kennungen) {
    stillSpeichern = true;
    try {
      (kennungen || []).forEach(function (k) {
        var e = einsaetze[k]; if (!e || !gerechnetText(e)) return;
        var sp = alleSpiele().filter(function (x) { return x.kennung === k; })[0];
        if (sp) speichereEinsatz(sp, { herkunft: null });
      });
    } finally { stillSpeichern = false; }
  }
  function einzelRechnung(sp, knopf) {
    function formular(grund) {
      rechnungWahl[sp.kennung] = sp; rechnungForm = rechnungFormAusWahl();
      abrechnungPanel = "rechnung"; panelUnten = false; rendereAbrechnung();
      meldung(grund + " Das Formular ist mit dem Spiel geöffnet.", "warn");
    }
    var stamm = rechnungDaten();
    if (!stamm.name || (!stamm.strasse && !stamm.plz_ort)) {
      formular("Für die Rechnung fehlen noch dein Name und deine Anschrift. Bitte oben unter „Deine Daten“ eintragen."); return;
    }
    if (laufLaeuft) return;
    knopf.disabled = true; knopf.textContent = "schreibt …";
    Promise.all([ladeArchiv(), rechnungenLaden(), vereinAdressenLaden()]).then(function (geladen) {
      // Ohne die Liste kennt die App weder die letzte Nummer noch eine
      // Rechnung, die es fuer dieses Spiel schon gibt
      if (geladen[1].fehler) {
        knopf.disabled = false; knopf.textContent = "Rechnung schreiben";
        meldung("Rechnung nicht geschrieben: Deine bisherigen Rechnungen ließen sich gerade nicht laden.", "warn"); return;
      }
      var b = buendelAus([sp]);
      var a = laufAdresse(b.verein);
      if (!a || !a.strasse) {
        formular("Für „" + b.verein + "“ ist keine Anschrift hinterlegt."); return;
      }
      laufNummern([b]);
      laufStarten([b], stamm);
    }, function (e) {
      knopf.disabled = false; knopf.textContent = "Rechnung schreiben";
      meldung("Rechnung nicht geschrieben: " + fehlerText(e), "warn");
    });
  }

  function laufAbschliessen(stamm) {
    laufLaeuft = false;
    laufListe = null;      // beim naechsten Oeffnen neu bilden
    var letzte = laufFertig.fertig[laufFertig.fertig.length - 1];
    // Erst zaehlen, dann die Liste vergessen: zu welchem Jahr der Zaehler
    // gehoert, steht nur in ihr
    var gezaehlt = letzte && zaehlerNach(stamm, letzte.nummer);
    rechnungenVergessen(); // die geschriebenen Nummern neu holen
    if (rechnungForm) rechnungForm = rechnungFormAusWahl();
    var weiter = Promise.resolve(true);
    if (letzte) {
      // Der Zaehler im Profil steht hinterher auf der naechsten Nummer -
      // einmal am Ende, nicht nach jeder einzelnen Rechnung.
      weiter = rechnungDatenSpeichern(gezaehlt);
    }
    weiter.then(function () {
      if (laufFertig.fehler) {
        meldung(laufFertig.fertig.length + " von " + laufFertig.gesamt + " geschrieben, dann ging es nicht weiter: "
                + laufFertig.fehler.text + " Die übrigen Spiele sind unverändert offen.", "warn");
      } else {
        kurzMeldung(laufFertig.fertig.length + (laufFertig.fertig.length === 1 ? " Rechnung" : " Rechnungen")
                    + " geschrieben ✓", "gut");
      }
      abrechnungPanel = "lauf"; rendereAbrechnung();
    });
  }

  function rechnungLaufPanel() {
    var box = h("div", { class: "mg-form rechnungslauf" });
    var stamm = rechnungDaten();
    function nochmal() { abrechnungPanel = "lauf"; rendereAbrechnung(); }

    // ---- laeuft gerade ---------------------------------------------------
    if (laufLaeuft) {
      box.appendChild(h("p", { text: "Schreibt " + laufFertig.gesamt
        + (laufFertig.gesamt === 1 ? " Rechnung" : " Rechnungen") + " …" }));
      box.appendChild(h("p", { class: "meta", text: "Fertig: " + laufFertig.fertig.length
        + ". Bitte die Seite nicht verlassen." }));
      return box;
    }

    // ---- gerade gelaufen -------------------------------------------------
    if (laufFertig && laufFertig.fertig.length) {
      var n = laufFertig.fertig.length;
      box.appendChild(h("h4", { style: "margin:0 0 4px",
        text: n + (n === 1 ? " Rechnung geschrieben" : " Rechnungen geschrieben") + " ✓" }));
      box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
        (n === 1 ? "Die Rechnung steht" : "Die Rechnungen stehen") + "; die Spiele warten in "
        + "„Geld“, bis das Geld da ist." + (n > 1 ? " Die PDFs lädt der Browser nicht alle von "
        + "selbst, mehrere Downloads auf einmal lässt er nicht durch." : "") }));
      var alle = h("button", { type: "button", class: "anfrage",
        text: n === 1 ? "PDF laden" : "Alle " + n + " PDFs laden" });
      alle.addEventListener("click", function () {
        // Mit Abstand hintereinander. Fragt der Browser, reicht ein
        // "zulassen"; sonst bleiben die Knoepfe darunter stehen.
        laufFertig.fertig.forEach(function (e, i) {
          setTimeout(function () { pdfHerunterladen(e.blob, e.name); }, i * 700);
        });
      });
      box.appendChild(h("div", { class: "zweit" }, [alle]));
      laufFertig.fertig.forEach(function (e) {
        box.appendChild(h("label", { class: "rechnung-zeile" }, [
          h("span", {}, [h("b", { text: e.nummer + " · " + e.verein }),
                         h("small", { text: euro(e.betrag) })]),
          h("button", { type: "button", text: "PDF",
            onclick: function () { pdfHerunterladen(e.blob, e.name); } })]));
      });
      box.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text:
        "Jede dieser Rechnungen lässt sich an ihrer Spielkarte wieder laden; alle stehen "
        + "oben unter „Rechnungen“. Dort hakst du auch ab, wenn das Geld da ist." }));
      box.appendChild(h("div", { class: "zweit" }, [
        h("button", { type: "button", class: "mg-neben", text: "Weitere schreiben",
          onclick: function () { laufFertig = null; laufListe = null; nochmal(); } })]));
      return box;
    }

    // ---- die Liste erst bauen, wenn Archiv und Anschriften da sind -------
    if (laufListe === null) {
      box.appendChild(h("p", { class: "meta", text: "Sucht die offenen Spiele …" }));
      Promise.all([ladeArchiv(), rechnungenLaden(), vereinAdressenLaden()]).then(function (geladen) {
        if (!box.isConnected) return;
        if (geladen[1].fehler) { leeren(box); rechnungenFehlenHinweis(box, nochmal); return; }
        laufListe = laufBauen();
        // Ohne Anschrift ist die Rechnung nicht verschickbar, und im Lauf
        // kann man sie nicht nachtragen. Solche Buendel stehen da, aber
        // abgewaehlt, mit dem Satz darunter, woran es liegt.
        laufListe.forEach(function (b) {
          var a = laufAdresse(b.verein);
          if (!a || !a.strasse) b.gewaehlt = false;
        });
        laufNummern(laufListe);
        nochmal();
      });
      return box;
    }

    var buendel = laufListe;
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text: laufJeSpiel
      ? "Je Spiel eine Rechnung mit eigener Nummer. Nichts wird geschrieben, bis du es unten sagst."
      : "Je Verein und Spieltag eine Rechnung, höchstens drei Spiele darauf. "
        + "Nichts wird geschrieben, bis du es unten sagst." }));
    // Das Werkzeug zum Zusammenfassen. Umschalten baut die Liste neu,
    // damit Nummern und Summen zur Buendelung passen.
    var zusammenWahl = h("input", { type: "checkbox", onchange: function (ev) {
      laufJeSpiel = !ev.target.checked; laufListe = null; nochmal(); } });
    zusammenWahl.checked = !laufJeSpiel;
    box.appendChild(h("label", { class: "mg-check", style: "margin:0 0 8px" }, [zusammenWahl,
      " Spiele eines Vereins am selben Tag auf eine Rechnung"]));

    if (!buendel.length) {
      box.appendChild(h("p", { text: "Nichts offen: zu jedem Spiel mit Betrag gibt es schon eine "
        + "Rechnung oder einen Haken." }));
      box.appendChild(h("p", { class: "meta", text: "Eine zweite Rechnung zu einem schon abgehakten "
        + "Spiel schreibst du einzeln über „Rechnung schreiben“." }));
      return box;
    }
    // Ohne Namen und Anschrift des Absenders ist jede dieser Rechnungen
    // Altpapier - das gehoert vor die Liste, nicht hinter den Lauf.
    if (!stamm.name || (!stamm.strasse && !stamm.plz_ort)) {
      box.appendChild(h("p", { class: "achtung", text: "Im Profil fehlen Name oder Anschrift. "
        + "Ohne die kann der Lauf keine brauchbaren Rechnungen schreiben." }));
      return box;
    }

    var erstes = buendel.filter(function (b) { return b.gewaehlt; })[0];
    var luecke = erstes && zaehlerHinweis(laufPraefix(erstes.tag.getFullYear()), function () { laufListe = null; nochmal(); });
    if (luecke) box.appendChild(luecke);

    var formDa = {};
    buendel.forEach(function (b) {
      var s = rechnungSummeAus(b.pauschale, b.zuschlag, stamm.klein !== false);
      var a = laufAdresse(b.verein);
      var c = h("input", { type: "checkbox" });
      c.checked = b.gewaehlt;
      c.addEventListener("change", function () {
        b.gewaehlt = c.checked;
        laufNummern(buendel);   // die Nummern ruecken nach
        nochmal();
      });
      var zweit = [];
      if (b.nummer) zweit.push("Nr. " + b.nummer);
      zweit.push(euro(s.gesamt));
      if (b.geschaetzt) zweit.push("Betrag nach Ordnung");
      if (!a || !a.strasse) zweit.push("Anschrift fehlt");
      box.appendChild(h("label", { class: "rechnung-zeile lauf-zeile" + (b.gewaehlt ? "" : " erledigt") }, [
        h("span", {}, [
          h("b", { text: b.verein + " · " + datumLang(b.tag) }),
          h("small", { text: zweit.join(" · ") }),
          h("small", { class: "lauf-spiele", text: b.spiele.map(function (sp) {
            return (sp.liga ? sp.liga + ": " : "") + sp.paarung; }).join(" · ") })]),
        c]));
      // Bis Fassung 316 hiess es hier nur "abgewaehlt, trag es unter
      // Vereinsadressen nach" - der Lauf war fuer neue Nutzer eine
      // Sackgasse. Die Felder stehen jetzt unter der Zeile, einmal je
      // Verein, vorgefuellt aus dem EHV-Verzeichnis, wenn es ihn kennt.
      // Nicht im <label>: ein Tippen ins Feld wuerde sonst den Haken umlegen.
      var schl = vereinKanon(b.verein);
      if ((!a || !a.strasse) && !formDa[schl]) {
        formDa[schl] = true;
        box.appendChild(laufAnschriftForm(schl, buendel, nochmal));
      } else if (a && a.strasse && !a.verifiziert && !formDa[schl]) {
        // Vor dem Verschicken ist der Moment, eine Anschrift anzusehen
        formDa[schl] = true;
        var st = anschriftStimmt(a, nochmal);
        if (st) box.appendChild(st);
      }
    });

    var ohne = {};
    buendel.forEach(function (b) { var a = laufAdresse(b.verein); if (!a || !a.strasse) ohne[vereinKanon(b.verein)] = 1; });
    var ohneZahl = Object.keys(ohne).length;
    if (ohneZahl) box.appendChild(h("p", { class: "achtung", style: "margin:8px 0 0",
      text: ohneZahl + (ohneZahl === 1 ? " Verein hat" : " Vereine haben") + " noch keine Anschrift "
        + "und " + (ohneZahl === 1 ? "ist" : "sind") + " deshalb abgewählt. Unter der Zeile eintragen "
        + "und speichern, dann kommt die Rechnung mit in den Lauf." }));

    var gewaehlt = buendel.filter(function (b) { return b.gewaehlt; });
    var summe = 0, spiele = 0;
    gewaehlt.forEach(function (b) {
      summe += rechnungSummeAus(b.pauschale, b.zuschlag, stamm.klein !== false).gesamt;
      spiele += b.spiele.length;
    });
    box.appendChild(h("p", { class: "meta", style: "margin:8px 0 4px", text: !gewaehlt.length
      ? "Nichts ausgewählt."
      : gewaehlt.length + (gewaehlt.length === 1 ? " Rechnung über " : " Rechnungen über ")
        + spiele + (spiele === 1 ? " Spiel" : " Spiele") + ", zusammen " + euro(summe) + "." }));
    var start = h("button", { type: "button", class: "anfrage", text: !gewaehlt.length
      ? "Rechnungen schreiben"
      : gewaehlt.length + (gewaehlt.length === 1 ? " Rechnung schreiben" : " Rechnungen schreiben") });
    if (!gewaehlt.length) start.disabled = true;
    start.addEventListener("click", function weiter() {
      if (!gefragt(weiter, this, arguments)(gewaehlt.length + (gewaehlt.length === 1 ? " Rechnung" : " Rechnungen")
                   + " über zusammen " + euro(summe) + " schreiben?\n\n"
                   + "Die Nummern " + gewaehlt[0].nummer + " bis "
                   + gewaehlt[gewaehlt.length - 1].nummer + " werden vergeben, die "
                   + spiele + (spiele === 1 ? " Spiel steht" : " Spiele stehen") + " danach unter „Geld“, "
                   + "bis die Zahlung da ist. Die PDFs lädst du danach.")) return;
      laufStarten(buendel, stamm);
    });
    box.appendChild(h("div", { class: "zweit" }, [start,
      h("button", { type: "button", class: "textknopf", text: "Neu bilden",
        onclick: function () { laufListe = null; nochmal(); } })]));
    return box;
  }

  // Die Felder der Vorlage aus Stammdaten, Formular und Betraegen. Die
  // Namen sind die der Vorlage ("4" ist das Spieldatum, "Dropdown3" die
  // Spielklasse) - sie kommen aus abrechnung/vorlage.json und sind nicht
  // frei gewaehlt.
  function rechnungWerte(stamm, f, b, nummer) {
    var werte = {
      "undefined": nummer,
      "Rechnungssteller Schiedsrichter": stamm.name + (stamm.sr_nummer ? " (" + stamm.sr_nummer + ")" : ""),
      "Straße und Nr": stamm.strasse,
      "PLZ und Ort 1": stamm.plz_ort,
      "PLZ und Ort 2": stamm.verein,
      "Steuernummer": stamm.steuernummer,
      "Rechnungsempfänger Verein": f.name,
      "Straße und Nr_2": f.strasse,
      "PLZ und Ort": f.plz_ort,
      "4": f.datum,
      "Spielort": f.ort,
      "Dropdown3": f.klasse,
      "€": { text: euroZahl(b.pauschale), ausrichtung: "rechts" },
      "€_4": { text: euroZahl(b.gesamt), ausrichtung: "rechts" }
    };
    if (b.zuschlag) werte["€_2"] = { text: euroZahl(b.zuschlag), ausrichtung: "rechts" };
    if (b.klein) werte._kreuz = "Kleinunternehmer nach  19 UStG";
    else werte["€_3"] = { text: euroZahl(b.ust), ausrichtung: "rechts" };
    var reihen = [["1", "undefined_2"], ["2", "undefined_3"], ["3", "undefined_4"]];
    (f.zeilen || []).slice(0, 3).forEach(function (z, i) {
      if (z[0]) werte[reihen[i][0]] = z[0];
      if (z[1]) werte[reihen[i][1]] = z[1];
    });
    return werte;
  }
  // Umsatzsteuer und Gesamtbetrag aus Pauschale und Zuschlag. Stand an
  // zwei Stellen gleich, der Lauf braucht es als dritte.
  function rechnungSummeAus(pauschale, zuschlag, klein) {
    var b = { pauschale: Number(pauschale) || 0, zuschlag: Number(zuschlag) || 0, klein: !!klein };
    b.ust = b.klein ? 0 : (b.pauschale + b.zuschlag) * 0.19;
    b.gesamt = b.pauschale + b.zuschlag + b.ust;
    return b;
  }

  function rechnungErzeugen(stamm, f, betraege, nummer) {
    if (ctx && ctx.nutzen) ctx.nutzen("rechnung");
    kurzMeldung("Rechnung wird gebaut …", "");
    ladeRechnung().then(function (R) {
      return R.bauen(rechnungWerte(stamm, f, betraege, nummer)).then(function (blob) {
        var name = rechnungDateiname(nummer, f.verein || f.name);
        pdfHerunterladen(blob, name);
        // Ab hier ist die Rechnung fertig - was jetzt schiefgeht, darf sie
        // nicht mehr in Frage stellen.
        // Die benutzte Nummer zaehlt weiter - auch wenn sie von Hand kam.
        var neu = zaehlerNach(stamm, nummer);
        var wann = new Date();
        if (f.kennungen && f.kennungen.length && rechnungWahl[f.kennungen[0]]) wann = new Date(rechnungWahl[f.kennungen[0]].beginn);
        rechnungWahl = {}; rechnungenVergessen(); rechnungForm = rechnungFormLeer(); rechnungEntwurfWeg();
        // Hier stand frueher: jedes Spiel sofort abhaken ("mit der
        // Rechnung ist das Spiel durch"). Das war zu frueh - eine
        // geschriebene Rechnung ist noch kein Geld. Die Spiele stehen
        // jetzt auf "Unterwegs", bis der Eingang an der Rechnung
        // vermerkt wird (zahlungSetzen).
        // isoTag statt toISOString: das rechnete in UTC, ein Spiel kurz
        // nach Mitternacht stand mit dem Vortag in der Liste.
        var rgZeile = {
          user_id: session.user.id, nummer: nummer, datum: isoTag(wann),
          verein: f.verein || f.name, betrag: Math.round(betraege.gesamt * 100) / 100,
          kennungen: f.kennungen || [],
          // Nur die ausgefuellten Felder - daraus laesst sich dasselbe PDF
          // jederzeit neu bauen, ohne es irgendwo abzulegen.
          felder: { name: f.name, strasse: f.strasse, plz_ort: f.plz_ort, verein: f.verein,
                    zeilen: f.zeilen, datum: f.datum, ort: f.ort, klasse: f.klasse,
                    pauschale: betraege.pauschale, zuschlag: betraege.zuschlag, klein: betraege.klein,
                    absender: absenderAus(stamm) }
        };
        return rechnungSichern(rgZeile).then(function () { return rechnungDatenSpeichern(neu); })
          .then(function () {
            rechnungBestaetigt(rgZeile.kennungen);
            rechnungFertig = { blob: blob, name: name, nummer: nummer };
            kurzMeldung("Rechnung " + nummer + " fertig ✓", "gut");
            abrechnungPanel = "rechnung"; rendereAbrechnung();
          });
      });
    }).catch(function (e) { meldung("Rechnung fehlgeschlagen: " + (e && e.message ? e.message : e), "warn"); });
  }

  // Spiel steht auf esrw.de, hat aber nie stattgefunden: melden. Der
  // Betreiber entscheidet - geloescht wird nichts, das Spiel verschwindet
  // nur aus der App.
  var meldungenEigen = null;
  function meldungenLaden() {
    if (meldungenEigen) return Promise.resolve(meldungenEigen);
    return speichern(alleSeiten(function () { return sb.from("spiel_meldungen").select("kennung,user_id").order("id"); })).then(function (r) {
      // Nicht merken: sonst liesse sich dasselbe Spiel noch einmal melden
      if (!r || r.error) return [];
      meldungenEigen = ((r && r.data) || []).filter(function (m) { return m.user_id === session.user.id; })
        .map(function (m) { return m.kennung; });
      return meldungenEigen;
    });
  }
  // ---------------------------------------------------- Dokumente
  //
  // Spielberichte und Zusatzmeldungen haengen am Spiel, nicht am
  // Einsatz: wer im Gespann stand, sieht sie. Wer sie sehen darf,
  // entscheiden die Regeln in schema.sql (v58) - hier steht nur, wie
  // sie hoch- und wieder herunterkommen.
  var DOK_ARTEN = [["spielbericht", "Spielbericht"], ["zusatzmeldung", "Zusatzmeldung"], ["sonstiges", "Sonstiges"]];
  function dokumenteLaden(kennung) {
    return speichern(sb.from("spiel_dokumente").select("*").eq("kennung", kennung)
      .order("angelegt", { ascending: false }));
  }
  function dokumentGroesse(n) {
    if (n == null) return "";
    return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB"
                           : (Math.round(n / 1024 / 102.4) / 10) + " MB";
  }
  function dokumentOeffnen(pfad) {
    sb.storage.from("dokumente").createSignedUrl(pfad, 300).then(function (r) {
      if (r.error || !r.data || !r.data.signedUrl) { meldung("Das Dokument liess sich nicht abrufen.", "warn"); return; }
      window.open(r.data.signedUrl, "_blank", "noopener");
    });
  }
  // nachgereicht: kommt aus der Offline-Ablage - dann nicht noch einmal vormerken
  function dokumentHochladen(sp, dateiRoh, art, fertig, nachgereicht) {
    // Bis Fassung 316 ging ein Handyfoto mit 3 bis 6 MB unveraendert in
    // den Speicher - jedes Mal, fuer jeden im Gespann zum Herunterladen.
    return (dateiRoh.gescannt ? Promise.resolve(dateiRoh) : belegVerkleinern(dateiRoh, 2400)).then(function (datei) {
    function merken() { return scanVormerken({ art: "dokument", sp: spKopie(sp), dokArt: art, name: datei.name, type: datei.type, blob: datei }).then(function (x) { if (x && fertig) fertig(); return x; }); }
    if (!nachgereicht && !navigator.onLine) return merken();
    var pfad = session.user.id + "/" + sicher(sp.kennung) + "/" + Date.now() + "_" + sichererName(datei.name);
    kurzMeldung("Lade " + datei.name + " hoch …", "");
    return sb.storage.from("dokumente").upload(pfad, datei, { upsert: false }).then(function (r) {
      if (r.error) {
        if (!nachgereicht && netzFehler(r.error)) return merken();
        meldung("Nicht hochgeladen: " + fehlerText(r.error), "warn"); return false;
      }
      return speichern(sb.from("spiel_dokumente").insert({
        user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug,
        kennung: sp.kennung, beginn: sp.beginn, paarung: sp.paarung || null,
        gespann: (sp.gespann || []).filter(Boolean),
        pfad: pfad, titel: datei.name, art: art, groesse: datei.size || null
      })).then(function (r2) {
        if (r2 && r2.error) {
          // Ohne Tabellenzeile sieht die Datei niemand mehr - auch der
          // Betreiber nicht. Dann gehoert sie weg, nicht in den Speicher.
          sb.storage.from("dokumente").remove([pfad]);
          meldung(fehlerText(r2.error) + (/spiel_dokumente/.test(r2.error.message || "") ? ", schema.sql (v58) ausführen." : ""), "warn");
          return;
        }
        kurzMeldung("Dokument angeheftet \✓" + (dateiRoh.size > datei.size * 1.5 ? " (" + dokumentGroesse(dateiRoh.size) + " → " + dokumentGroesse(datei.size) + ")" : ""), "gut");
        if (fertig) fertig();
        return true;
      });
    });
    });
  }
  function dokumentLoeschen(z, fertig) {
    if (!gefragt(dokumentLoeschen, this, arguments)("\„" + z.titel + "\“ entfernen?\n\nDie Datei wird gel\öscht; die Kollegen im Spiel sehen sie dann nicht mehr.")) return;
    // Ein fremdes Dokument (das darf der Betreiber) kaeme in den falschen Korb
    var korb = { drin: false };
    (z.user_id === session.user.id ? wegwerfen("dokument", (z.titel || "Dokument") + (z.paarung ? ", " + z.paarung : ""), z, ["dokumente/" + z.pfad]) : Promise.resolve(korb)).then(function (kw) {
      if (!kw) return null;
      korb = kw;
      return speichern(sb.from("spiel_dokumente").delete().eq("id", z.id)).then(function (r) { return r || {}; });
    }).then(function (r) {
      if (!r) return;
      if (r.error) { if (korb.drin) korb.zurueck(); meldung("Nicht entfernt: " + fehlerText(r.error), "warn"); return; }
      // Erst die Zeile, dann die Datei: bleibt die Datei liegen, sieht
      // sie niemand mehr (die Lese-Regel fragt die Tabelle). Umgekehrt
      // zeigte die Liste einen toten Eintrag.
      if (!korb.drin) sb.storage.from("dokumente").remove([z.pfad]);
      kurzMeldung(korb.drin ? "Liegt im Papierkorb ✓" : "Entfernt.", "gut");
      if (fertig) fertig();
    });
  }
  // Was fuer eine Datei es ist, an der Endung - ein Schild vor dem Namen
  // statt eines Symbols, das niemand deutet.
  function dokTyp(titel) {
    var n = String(titel || "").toLowerCase();
    return /\.pdf$/.test(n) ? "PDF" : /\.(jpe?g|png|heic|heif|webp|gif)$/.test(n) ? "Bild"
      : /\.docx?$/.test(n) ? "Word" : /\.txt$/.test(n) ? "Text" : "Datei";
  }
  // sp braucht: kennung, beginn, paarung, gespann (Slugs im Spiel)
  //
  // Fassung 283: die Art als Wahlknoepfe statt eines Auswahlfelds, das
  // neben einem kleinen Textknopf stand; ein grosser Knopf zum Anhaengen,
  // der waehrend des Hochladens sagt, dass er arbeitet.
  var dokArtGewaehlt = DOK_ARTEN[0][0];
  function dokumenteZeile(sp) {
    var box = h("div", { class: "dok-box" });
    function waehler() {
      // Fassung 335: Scannen ist der Hauptweg, die Datei aus dem Speicher der zweite
      var knopf = h("button", { type: "button", class: "mg-neben dok-knopf", text: "Datei wählen" });
      var datei = h("input", { type: "file", style: "display:none",
        accept: ".pdf,.docx,.txt,image/*",
        onchange: function (ev) {
          var f = ev.target.files && ev.target.files[0];
          ev.target.value = "";
          if (!f) return;
          if (f.size > 20 * 1024 * 1024) { meldung("Höchstens 20 MB je Datei.", "warn"); return; }
          knopf.disabled = true; knopf.textContent = "lädt hoch …";
          Promise.resolve(dokumentHochladen(sp, f, dokArtGewaehlt, neuLaden)).then(function () {
            if (knopf.isConnected) { knopf.disabled = false; knopf.textContent = "Datei wählen"; }
          });
        } });
      knopf.addEventListener("click", function () { datei.click(); });
      var scan = h("button", { type: "button", class: "mg-haupt dok-scan", title: "Mit der Kamera scannen: Ränder weg, gerade gezogen, mehrere Seiten werden ein PDF" }, [ikone("i-kamera"), " Scannen"]);
      scan.addEventListener("click", function () {
        var art = DOK_ARTEN.filter(function (a) { return a[0] === dokArtGewaehlt; })[0];
        scannen(art ? art[1] + " scannen" : "Dokument scannen", false, sp).then(function (f) {
          if (!f) return;
          scan.disabled = true; knopf.disabled = true;
          Promise.resolve(dokumentHochladen(sp, f, dokArtGewaehlt, neuLaden)).then(function () {
            if (scan.isConnected) { scan.disabled = false; knopf.disabled = false; }
          });
        });
      });
      var arten = h("div", { class: "dok-arten", role: "radiogroup", "aria-label": "Art des Dokuments" });
      DOK_ARTEN.forEach(function (a) {
        var b = h("button", { type: "button", role: "radio", text: a[1],
          class: a[0] === dokArtGewaehlt ? "an" : "", "aria-checked": a[0] === dokArtGewaehlt ? "true" : "false" });
        b.addEventListener("click", function () {
          dokArtGewaehlt = a[0];
          [].forEach.call(arten.children, function (x) { var an = x === b; x.className = an ? "an" : ""; x.setAttribute("aria-checked", an ? "true" : "false"); });
        });
        arten.appendChild(b);
      });
      return h("div", { class: "dok-neu" }, [arten, h("div", { class: "dok-knoepfe" }, [scan, knopf]),
        h("small", { class: "dok-tipp", text: "Scannen, PDF, Word oder Foto, bis 20 MB. Sehen nur die Kollegen aus diesem Spiel." }), datei]);
    }
    function neuLaden() {
      dokumenteLaden(sp.kennung).then(function (r) {
        if (!box.isConnected) return;
        leeren(box);
        if (r && r.error) {
          box.appendChild(h("p", { class: "meta", text: /spiel_dokumente/.test(r.error.message || "")
            ? "Noch nicht eingerichtet: schema.sql (v58) ausführen." : fehlerText(r.error) }));
          box.appendChild(waehler());
          return;
        }
        var zeilen = (r && r.data) || [];
        if (sp.stand) sp.stand(zeilen.length);
        if (!zeilen.length) box.appendChild(h("p", { class: "meta dok-leer", text: "Noch nichts angeheftet." }));
        var liste = h("div", { class: "dok-liste" }), eigene = false;
        zeilen.forEach(function (z) {
          var art = DOK_ARTEN.filter(function (a) { return a[0] === z.art; })[0];
          // Paarung und Datum im Namen eines Scans stehen hier schon oben auf der Seite
          var nachSpiel = art && String(z.titel || "").replace(/\.[a-z]+$/, "") === scanName(art[1] + " scannen", z.paarung, z.beginn);
          var oeffnen = h("button", { type: "button", class: "dok-datei",
            title: "Öffnen", onclick: function () { dokumentOeffnen(z.pfad); } }, [
            h("span", { class: "dok-typ", text: dokTyp(z.titel) }),
            h("span", { class: "dok-text" }, [h("b", { text: nachSpiel ? art[1] : z.titel, title: z.titel }),
              h("small", { text: (nachSpiel ? "" : (art ? art[1] : z.art) + " · ") + anzeigeName(z.name)
                + (z.groesse ? " · " + dokumentGroesse(z.groesse) : "")
                + " · " + new Date(z.angelegt).toLocaleDateString("de-DE") })])]);
          var zeile = h("div", { class: "dok-zeile" }, [oeffnen]);
          var dazu = z.user_id === session.user.id ? seitenKnopf(z, function () { dokumentSeiteDazu(sp, z, neuLaden); }, function () { dokumentSeiten(sp, z, neuLaden); }) : null;
          if (dazu) {
            eigene = true;
            zeile.appendChild(h("button", { type: "button", class: "dok-weg dok-dazu", text: dazu.text, title: dazu.titel,
              "aria-label": dazu.titel + ": „" + z.titel + "“", onclick: dazu.tun }));
          }
          if (z.user_id === session.user.id || istAdminAn()) {
            zeile.appendChild(h("button", { type: "button", class: "dok-weg",
              title: "Entfernen", "aria-label": "„" + z.titel + "“ entfernen", text: "×",
              onclick: function () { dokumentLoeschen(z, neuLaden); } }));
          }
          liste.appendChild(zeile);
        });
        if (zeilen.length) box.appendChild(liste);
        if (eigene) box.appendChild(nachreichTipp());
        box.appendChild(waehler());
      });
    }
    neuLaden();
    return box;
  }

  function ausfallZeile(sp) {
    if (sp.privat) return null;
    var box = h("div", { class: "zweit" });
    meldungenLaden().then(function (liste) {
      if (!box.isConnected) return;
      var schon = liste.indexOf(sp.kennung) >= 0;
      leeren(box);
      box.appendChild(h("button", { type: "button", class: schon ? "mg-neben" : "", disabled: schon ? "" : null,
        // Hiess "Spiel ist ausgefallen" - fast wie der Haken daneben,
        // der die Gebuehr halbiert. Dieser hier schickt eine Meldung an
        // den Betreiber.
        title: "Der Betreiber prüft es und blendet das Spiel dann für alle aus",
        text: schon ? "Ausfall gemeldet ✓" : "Ausfall melden", onclick: function weiter() {
          if (!gefragt(weiter, this, arguments)("„" + sp.paarung + "“ dem Betreiber als ausgefallen melden?\n\n" +
                       "Er prüft es und blendet das Spiel dann für alle aus.")) return;
          eingabeBlatt({ titel: "Kurz warum?", text: "Freiwillig. Hilft dem Betreiber beim Prüfen.",
            eingabe: { platzhalter: "z. B. Halle gesperrt, Gegner abgesagt", max: 200 }, ja: "Melden", nein: "Ohne Grund" }, "Kurz warum (optional):")
            .then(function (grund) {
          grund = grund && grund.trim() ? grund.trim() : null;
          speichern(sb.from("spiel_meldungen").insert({ user_id: session.user.id, slug: profil.slug,
            name: profil.name || profil.slug, kennung: sp.kennung, beginn: sp.beginn, paarung: sp.paarung, grund: grund }))
            .then(function (r) {
              if (r && r.error) { meldung(fehlerText(r.error) + (/spiel_meldungen/.test(r.error.message || "") ? ", schema.sql (v25) ausführen." : ""), "warn"); return; }
              meldungenEigen = null; kurzMeldung("Gemeldet ✓ Der Betreiber sieht es im Adminbereich.", "gut");
              meldungenLaden().then(function () { if (box.isConnected) ausfallErneuern(box, sp); });
            });
            });
        } }));
    });
    return box;
  }
  function ausfallErneuern(box, sp) {
    var neu = ausfallZeile(sp);
    if (neu && box.parentNode) box.parentNode.replaceChild(neu, box);
  }

  // Ist zu diesem Spiel schon eine Rechnung geschrieben? Die Liste kommt
  // aus rechnungenLaden(), hier nur der Zugriff darauf.
  var rechnungOffenBox = null;
  function rechnungOffenZeigen() {
    var box = rechnungOffenBox;
    // Beim Zeichnen haengt die Box noch nicht im Dokument - geprueft wird
    // erst, wenn die Rechnungsliste da ist.
    if (!box) return;
    rechnungenLaden().then(function (geschrieben) {
      if (box !== rechnungOffenBox || !box.isConnected) return;
      if (geschrieben.stand) return;   // der Hinweis steht schon ganz oben
      if (geschrieben.fehler) { rechnungenFehlenHinweis(box); return; }
      var alt = box.querySelector(".rechnung-offen");
      if (alt && alt.parentNode) alt.parentNode.removeChild(alt);
      // Wer mit einem Spiel hierher kommt, will dessen Rechnung - der rote
      // Kasten "8 Spiele haben noch keine Rechnung, Aelteste waehlen"
      // stand dann obenauf und lenkte ab.
      // Und gerade fertig geschrieben: dann steht oben die Erfolgsmeldung,
      // nicht schon die naechste Mahnung.
      if (Object.keys(rechnungWahl).length || rechnungFertig) return;
      var drin = {};
      geschrieben.forEach(function (rg) { (rg.kennungen || []).forEach(function (k) { drin[k] = 1; }); });
      var jetzt = Date.now();
      var offen = rechnungSpiele().filter(function (sp) {
        if (new Date(sp.beginn).getTime() >= jetzt) return false;
        if (drin[sp.kennung] || rechnungWahl[sp.kennung]) return false;
        return !(einsaetze[sp.kennung] || {}).bezahlt;
      });
      if (!offen.length) return;
      var aelt = offen[offen.length - 1];
      box.insertBefore(h("div", { class: "hinweis warn rechnung-offen" }, [
        h("span", {}, [
          h("b", { text: offen.length === 1 ? "Ein vergangenes Spiel hat noch keine Rechnung."
                                            : offen.length + " vergangene Spiele haben noch keine Rechnung." }),
          h("small", { style: "display:block", text: "Am längsten offen: " + datumLang(new Date(aelt.beginn)) + ", " + ctx.amStueck(aelt.paarung) })]),
        h("button", { type: "button", class: "anfrage", text: "Älteste wählen",
          title: "Das am längsten offene Spiel ins Formular übernehmen", onclick: function () {
          rechnungWahl = {}; rechnungWahl[aelt.kennung] = aelt;
          rechnungForm = rechnungFormAusWahl();
          abrechnungPanel = "rechnung"; rendereAbrechnung();
        } })]), box.firstChild);
    });
  }

  function rechnungZu(kennung) {
    var treffer = null;
    (rechnungListe || []).forEach(function (rg) {
      // Eine entfallene belegt ihr Spiel nicht mehr: findet es doch noch
      // statt, bekommt es eine neue.
      if (!rechnungEntfallen(rg) && (rg.kennungen || []).indexOf(kennung) >= 0) treffer = rg;
    });
    return treffer;
  }

  // "Bezahlt" heisst: fuer dich erledigt. Die Marke setzt zahlungSetzen(),
  // wenn zu einer Rechnung das Geld eingetragen wird - nicht mehr das
  // Schreiben der Rechnung (seit Fassung 277 auch im Lauf nicht). Von
  // Hand geht beides, setzen und zuruecknehmen.
  function bezahltZeile(sp) {
    var e = einsaetze[sp.kennung] || {};
    var box = h("div", { class: "zweit" });
    // Ohne Betrag heisst der Haken "erledigt": es kommt nichts, und die
    // Summe zaehlt das Spiel mit null Euro - so, wie es auch war.
    function neu() {
      leeren(box);
      var ist = !!e.bezahlt;
      box.appendChild(h("button", { type: "button", class: ist ? "mg-neben" : "",
        text: ist ? (e.verguetung == null ? "Doch nicht erledigt" : "Doch nicht bezahlt")
                  : (e.verguetung == null ? "Ohne Betrag abhaken" : "Als bezahlt abhaken"),
        title: ist ? "Marke wieder entfernen" : "Für dich erledigt, taucht dann nicht mehr unter „Offen“ auf",
        onclick: function () {
          var alt = e.bezahlt || null, wert = ist ? null : new Date().toISOString();
          function setzen(w) {
            speichereEinsatz(sp, { bezahlt: w }, true);
            e = einsaetze[sp.kennung] || {};
            neu(); aktualisiereSummen(); aktualisiereZeile(sp); rechnungOffenZeigen();
          }
          setzen(wert);
          mitRueckgaengig(ist ? "Haken entfernt." : "Abgehakt ✓", function () { setzen(alt); });
        } }));
      if (ist) box.appendChild(h("span", { class: "meta", style: "align-self:center",
        text: "abgehakt am " + new Date(e.bezahlt).toLocaleDateString("de-DE") }));
      // Den Knopf "Rechnung ... laden" bringt rechnungZeile() - hier stand
      // er bis Fassung 279 ein zweites Mal.
    }
    neu();
    return box;
  }

  // Die Zeile unter einem Spiel in der Abrechnung: vormerken oder die
  // dazugehoerige Rechnung noch einmal laden.
  function rechnungZeile(sp) {
    // Wo die Karte "Rechnung schreiben" traegt, waere das hier ein
    // zweiter Weg zur selben Rechnung. Es bleibt fuer die Faelle ohne
    // Ein-Tipp-Knopf: kommende Spiele, Spiele mit Luecke - und als
    // Ort, an dem eine schon geschriebene Rechnung wieder zu holen ist.
    var einTipp = !!(aufRechnung && zumAbrechnen(sp));
    // Ohne Betrag gibt es nichts zu berechnen - der Knopf fuehrte in ein
    // Formular mit leerer Summe.
    var ohneBetrag = new Date(sp.beginn) < new Date() && hatLuecke(sp);
    var box = h("div", { class: "zweit" }, [
      einTipp || ohneBetrag ? null : h("button", { type: "button", "data-auf-rechnung": "1", text: "Auf die Rechnung", onclick: function () {
        rechnungWahl[sp.kennung] = sp; rechnungForm = rechnungFormAusWahl();
        abrechnungPanel = "rechnung"; panelUnten = false; rendereAbrechnung();
        // Seit Fassung 165 steht die Rechnung oben, nicht mehr "unten unter
        // Rechnung" - der Satz haette ins Leere gezeigt.
        kurzMeldung("Vorgemerkt. Die Rechnung steht oben.", "gut");
      } })
    ].filter(Boolean));
    rechnungenLaden().then(function (liste) {
      if (!box.isConnected) return;
      var rg = liste.filter(function (x) { return (x.kennungen || []).indexOf(sp.kennung) >= 0; })[0];
      if (!rg) return;
      // Ist die Rechnung geschrieben, gibt es nichts mehr vorzumerken.
      var auf = box.querySelector("[data-auf-rechnung]");
      if (auf) auf.remove();
      box.insertBefore(h("button", { type: "button", class: "anfrage", text: "Rechnung " + rg.nummer + " laden",
        onclick: function () { rechnungNochmal(rg); } }), box.firstChild);
    });
    return box;
  }

  // Aus einer notierten Rechnung dasselbe PDF noch einmal bauen.
  function rechnungNochmal(rg) {
    var f = rg.felder;
    if (!rgBaubar(rg)) { meldung("Diese Rechnung stammt aus einer alten Fassung, bitte neu ausfüllen.", "warn"); return; }
    kurzMeldung("Rechnung " + rg.nummer + " wird gebaut …", "");
    ladeRechnung().then(function (R) {
      return rechnungBlob(rg, R).then(function (blob) {
        pdfHerunterladen(blob, rechnungDateiname(rg.nummer, f.verein || f.name));
        kurzMeldung("Rechnung " + rg.nummer + " noch einmal geladen ✓", "gut");
      });
    }).catch(function (e) { meldung("Ging nicht: " + (e && e.message ? e.message : e), "warn"); });
  }

  // Am Handy das Teilen-Menue (Drucken, In Dateien sichern, Mail,
  // WhatsApp), am Rechner der Download. Ein Download landet in einer
  // App vom Home-Bildschirm irgendwo - geteilt wird eine Rechnung ohnehin.
  // Kommt das Teilen nicht zustande (der Tipp liegt zu lange zurueck,
  // weil das PDF erst gebaut wurde), wird es doch ein Download.
  function pdfHerunterladen(blob, name) {
    function laden() {
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }
    var datei = null;
    try { datei = new File([blob], name, { type: blob.type || "application/pdf" }); } catch (e) {}
    var handy = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    if (handy && datei && navigator.canShare && navigator.share) {
      var geht = false;
      try { geht = navigator.canShare({ files: [datei] }); } catch (e) {}
      if (geht) {
        navigator.share({ files: [datei], title: name }).catch(function (e) {
          if (e && e.name === "AbortError") return;   // selbst abgebrochen
          laden();
        });
        return;
      }
    }
    laden();
  }

  function aktualisiereZeile(spiel) {
    // Ohne Seite nichts zu zeichnen: hakenNachtragen() speichert schon,
    // bevor der Mitgliederbereich steht.
    if (!wurzel) return;
    var el = wurzel.querySelector('[data-kennung="' + spiel.kennung.replace(/"/g, "") + '"] .mg-betrag');
    if (!el) return;
    var e = einsaetze[spiel.kennung], b = betragFuer(spiel, e);
    // Dieselbe Aufstellung wie beim Zeichnen - als Text gesetzt, stuende
    // nach der ersten Eingabe wieder die alte Zeile da.
    leeren(el); el.appendChild(aufstellung(spiel, e, b));
    var kurz = wurzel.querySelector('[data-kennung="' + spiel.kennung.replace(/"/g, "") + '"] .mg-betrag-kurz');
    if (kurz) kurz.textContent = b.betrag != null ? euro(b.betrag) + (e.km != null ? " · " + dezimal(e.km) + " km" : "") : "Betrag fehlt";
    var karte = wurzel.querySelector('[data-kennung="' + spiel.kennung.replace(/"/g, "") + '"]');
    if (!karte) return;
    karte.classList.toggle("erfasst", b.betrag != null);
    // Die Marke "bezahlt" wandert mit, ohne die ganze Liste neu zu bauen
    karte.classList.toggle("bezahlt", !!(e && e.bezahlt));
    var marke = karte.querySelector(".mg-status.bezahlt");
    if (e && e.bezahlt && !marke) {
      marke = h("span", { class: "mg-status bezahlt", text: "bezahlt" });
      if (kurz && kurz.parentNode) kurz.parentNode.insertBefore(marke, kurz.nextSibling);
    } else if (marke && !(e && e.bezahlt)) {
      marke.remove();
    }
    if (marke && e && e.bezahlt) marke.title = "Abgehakt am " + new Date(e.bezahlt).toLocaleDateString("de-DE");
    // Ebenso der Vermerk, dass hier noch Gerechnetes steht: ein Tipp ins
    // Feld bestaetigt den Wert, und sobald nichts mehr offen ist, faellt
    // das Abzeichen weg - ohne dass die Liste neu gebaut werden muss.
    var wie = hatLuecke(spiel) ? "" : gerechnetText(e), gr = karte.querySelector(".mg-status.gerechnet");
    if (wie && !gr) {
      gr = h("button", { type: "button", class: "mg-status gerechnet", text: "Bestätigen", title: wie,
        onclick: function () { speichereEinsatz(spiel, { herkunft: null }); kurzMeldung("Als geprüft vermerkt ✓", "gut"); ausPruefenGleiten(spiel); } });
      if (kurz && kurz.parentNode) kurz.parentNode.insertBefore(gr, kurz.nextSibling);
    } else if (gr && !wie) {
      gr.remove();
    }
    if (gr && wie) gr.title = wie;
  }

  // Was dieses Spiel bringt, Posten fuer Posten: die Pauschale mit
  // Zuschlaegen als Einnahme, Fahrt, Verpflegung und Auslagen gehen ab.
  // Unten das Netto aus nettoSpiel() - dieselbe Zahl wie im
  // Jahresabschluss. Bis Fassung 280 stand hier "Zusammen" und zaehlte
  // die Kosten dazu.
  function aufstellung(spiel, e, b) {
    e = e || {};
    var dl = h("dl", { class: "mg-aufstellung" });
    function zeile(was, betrag, klasse) {
      dl.appendChild(h("dt", { class: klasse || "", text: was }));
      dl.appendChild(h("dd", { class: klasse || "", text: betrag }));
    }
    if (b.betrag == null) zeile("Vergütung", "fehlt", "fehlt");
    else {
      zeile("Vergütung", euro(b.grund));
      if (b.zeit) zeile("+20 % Uhrzeit", euro(b.zeit));
      if (b.ueber) zeile("übergreifend", euro(b.ueber));
      if (b.ausfall) zeile(b.deb ? "Ausfall vor Ort (DEB-Regel)" : "Ausfall vor Ort, halbe Gebühr", "−" + euro(b.ausfall));
    }
    var fahrt = fahrtkosten(e), verpf = e.verpflegung || 0, ausl = e.auslagen || 0;
    if (e.km != null) zeile("Fahrt · " + dezimal(e.km) + " km", "−" + euro(fahrt));
    if (verpf) zeile("Verpflegung", "−" + euro(verpf));
    if (ausl) zeile("Auslagen", "−" + euro(ausl));
    // Ohne Verguetung waere das Netto nur die Fahrt mit Minus - das las
    // sich wie ein Ergebnis. Erst wenn der Betrag steht.
    if (b.betrag != null) zeile("Netto", euro(nettoSpiel(spiel, e)), "summe");
    return dl;
  }

  // Jahresblatt fuers Finanzamt: alle Spiele eines Kalenderjahres ueber alle Saisons
  function zeigeJahresblatt(jahr) {
    leeren(inhalt);
    var liste = alleSpiele().filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr && einsaetze[sp.kennung]; }).sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
    var einfach = (profil.km_modell || "einfach") === "einfach";
    var s = { km: 0, fahrt: 0, verg: 0, ausl: 0, verpf: 0 };
    var tabelle = h("table", {}, [h("thead", {}, [h("tr", {}, [h("th", { text: "Datum" }), h("th", { text: "Spiel" }), h("th", { class: "zahl", text: einfach ? "km" : "km h+z" }), h("th", { class: "zahl", text: "Fahrt" }), h("th", { class: "zahl", text: "Verpfl." }), h("th", { class: "zahl", text: "Auslagen" }), h("th", { class: "zahl", text: "Vergütung" })])])]);
    var tb = h("tbody");
    liste.forEach(function (sp) {
      var e = einsaetze[sp.kennung], b = betragFuer(sp, e), d = new Date(sp.beginn), kmW = e.km != null ? (einfach ? Math.floor(e.km) : e.km * 2) : null, f = fahrtkosten(e);
      s.km += kmW || 0; s.fahrt += f; s.verg += b.betrag || 0; s.ausl += e.auslagen || 0; s.verpf += e.verpflegung || 0;
      tb.appendChild(h("tr", {}, [h("td", { text: d.toLocaleDateString("de-DE") }), h("td", { text: (sp.liga ? sp.liga + " " : "") + sp.paarung + (sp.halle ? " · " + sp.halle : "") + " (" + (sp.rolle || "SR") + ")" + (e.ausgefallen ? " · ausgefallen" : "") }),
        h("td", { class: "zahl", text: kmW != null ? String(Math.round(kmW * 10) / 10).replace(".", ",") : "0" }), h("td", { class: "zahl", text: euro(f) }), h("td", { class: "zahl", text: e.verpflegung ? euro(e.verpflegung) : "" }), h("td", { class: "zahl", text: e.auslagen ? euro(e.auslagen) : "" }), h("td", { class: "zahl", text: b.betrag != null ? euro(b.betrag) : "" })]));
    });
    tb.appendChild(h("tr", {}, [h("td", {}, [h("b", { text: liste.length + " Spiele" })]), h("td", {}), h("td", { class: "zahl" }, [h("b", { text: String(Math.round(s.km)) })]), h("td", { class: "zahl" }, [h("b", { text: euro(s.fahrt) })]), h("td", { class: "zahl" }, [h("b", { text: euro(s.verpf) })]), h("td", { class: "zahl" }, [h("b", { text: euro(s.ausl) })]), h("td", { class: "zahl" }, [h("b", { text: euro(s.verg) })])]));
    tabelle.appendChild(tb);
    var box = h("div", { class: "fahrtenbuch jahresblatt" }, [
      h("h3", { class: "abschnitt", text: "Schiedsrichter-Einnahmen und -Kosten " + jahr + " · " + (profil.name || "") }),
      h("p", { class: "meta", text: "Einnahmen: Vergütung nach ESRW-Gebührenordnung. Kosten: " + (einfach ? "Entfernungspauschale (einfache Strecke, " + euro(profil.satz_einfach != null ? profil.satz_einfach : 0.38) + "/km)" : "Reisekosten (gefahrene km, " + euro(profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30) + "/km)") + ", Verpflegungsmehraufwand (14 € ab 8 Std.), Auslagen laut Beleg. Netto: " + euro(netto(s)) + ". Erstellt " + new Date().toLocaleDateString("de-DE") + ". Aufstellung, keine Steuerberatung." }),
      liste.length ? h("div", { style: "overflow-x:auto" }, [tabelle]) : h("p", { class: "leer", text: "Keine erfassten Spiele in " + jahr + "." })
    ]);
    inhalt.appendChild(h("div", { class: "zweit fahrtenbuch" }, [
      h("button", { type: "button", text: "Drucken / PDF", onclick: function () {
        document.body.classList.add("druck-fahrtenbuch");
        var weg = function () { document.body.classList.remove("druck-fahrtenbuch"); window.removeEventListener("afterprint", weg); };
        window.addEventListener("afterprint", weg); window.print();
      } }),
      h("button", { type: "button", text: "CSV", onclick: function () { csvExport(liste, "Steuerjahr_" + jahr); } }),
      blattJetzt ? null : h("button", { type: "button", text: "Zurück zur Abrechnung", onclick: function () { zeigeReiter("abrechnung"); } })
    ]));
    inhalt.appendChild(h("div", { class: "karte fahrtenbuch", style: "padding:4px 14px 12px" }, [box]));
    window.scrollTo(0, 0);
  }

  function csvExport(spiele, dateiname) {
    var blob = new Blob([csvSpiele(spiele)], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (dateiname || "Abrechnung_" + (gewaehlteSaison || "alle").replace("/", "-")) + "_" + profil.slug + ".csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function csvSpiele(spiele, hinweis) {
    var einfach = (profil.km_modell || "einfach") === "einfach";
    var zeilen = [["Saison", "Datum", "Uhrzeit", "Liga", "Begegnung", "Halle", "Rolle", "System",
                   "km einfach", "km gefahren", "Kilometermodell", "Satz €/km", "Fahrtkosten",
                   "Grundgebühr", "Zuschlag Uhrzeit", "Zuschlag übergreifend", "Ausfall vor Ort", "Vergütung",
                   "Auslagen", "Verpflegung", "Netto", "Belege", "Notiz"]];
    var dez = function (n) { return n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","); };
    spiele.forEach(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      var d = new Date(sp.beginn);
      var b = betragFuer(sp, e);
      zeilen.push([
        sp.saison || "", d.toLocaleDateString("de-DE"), uhr(d), sp.liga || "", sp.paarung || "", sp.halle || "", sp.rolle || "",
        sp.system || "", dez(e.km), dez(e.km != null ? e.km * 2 : null), einfach ? "einfache Strecke" : "hin und zurück",
        dez(einfach ? profil.satz_einfach : profil.satz_hinrueck), dez(e.km != null ? fahrtkosten(e) : null),
        dez(b.grund), dez(b.zeit || null), dez(b.ueber || null), e.ausgefallen ? "ja" : "", dez(b.betrag),
        dez(e.auslagen), dez(e.verpflegung), dez(b.betrag != null ? nettoSpiel(sp, e) : null),
        (e.belege || []).length || "", e.notiz || ""
      ]);
    });
    if (hinweis) zeilen.push([], [hinweis]);
    return "\ufeff" + zeilen.map(function (z) {
      return z.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";");
    }).join("\r\n");
  }

  // ---- Hinweis vor der Abrechnung
  //
  // Die Abrechnung rechnet Betraege aus und baut ein PDF. Das ist eine
  // Rechenhilfe, keine Steuerberatung - und wer sie benutzt, soll das
  // einmal gelesen haben. Die Zustimmung haengt am Konto (Schema v42),
  // nicht am Geraet: wer sie einmal gegeben hat, wird auf dem naechsten
  // Handy nicht wieder gefragt.
  //
  // Die Zahl steigt, wenn sich der Text aendert - dann wird neu gefragt.
  var ABRECHNUNG_FASSUNG = 1;

  function abrechnungZugestimmt() {
    if (!profil) return false;
    if (!profil.abrechnung_ok) return false;
    return (profil.abrechnung_ok_fassung || 0) >= ABRECHNUNG_FASSUNG;
  }

  // Zum Nachlesen oeffnet der Hinweis dort, wo der Knopf steht. Die
  // Kontokarte liegt auch in den Einstellungen - wer sie frisch oeffnet,
  // hat noch keinen Mitgliederbereich: bis Fassung 356 rief der Knopf
  // zeigeReiter("abrechnung") und lief in "el.firstChild" von null. War der
  // Bereich schon da, landete der Hinweis darin, also unsichtbar.
  function abrechnungTor(nurLesen) {
    var imKonto = !!(nurLesen && kontoZiel && kontoZiel.isConnected && kontoZiel.offsetParent);
    var ziel = imKonto ? kontoZiel : inhalt;
    if (!ziel) { location.hash = "#mitglieder/abrechnung"; return; }
    leeren(ziel);
    var box = h("div", { class: "melde karte abrechnung-tor" });
    box.appendChild(h("h4", {}, [ikone("i-euro"), nurLesen ? " Hinweis zur Abrechnung" : " Bevor es losgeht"]));
    box.appendChild(h("p", { style: "margin:0 0 10px", text:
      "Die Abrechnung hilft dir beim Rechnen: sie schlägt Kilometer und Vergütung vor, zählt zusammen "
      + "und füllt das Formular aus." }));

    var punkte = [
      ["Keine Steuerberatung", "Diese App gibt keine steuerliche oder rechtliche Auskunft. Ob und wie du deine Einnahmen "
        + "angeben musst, welche Pauschalen für dich gelten und was absetzbar ist, klärst du mit deinem Finanzamt "
        + "oder einem Steuerberater. Nur die dürfen das."],
      ["Die Zahlen sind Vorschläge", "Kilometer kommen aus einer Routenberechnung, die Vergütung aus der "
        + "Gebührenordnung in der Fassung, die hier hinterlegt ist. Beides kann veraltet oder im Einzelfall falsch sein. "
        + "Prüfen musst du selbst."],
      ["Du bleibst verantwortlich", "Was du dem Verein, dem Verband oder dem Finanzamt meldest, verantwortest du. "
        + "Für Fehler in den Beträgen, in der Rechnung oder in der Steuererklärung haftet der Betreiber dieser App nicht."],
      ["Deine Daten", "Was du hier einträgst, liegt in deinem Konto und ist nur für dich sichtbar. Auch der Betreiber "
        + "sieht deine Beträge nicht. Löschen kannst du alles unter Konto."]
    ];
    var liste = h("div", { class: "tor-punkte" });
    punkte.forEach(function (p) {
      liste.appendChild(h("div", { class: "tor-punkt" }, [
        h("b", { text: p[0] }), h("small", { text: p[1] })]));
    });
    box.appendChild(liste);

    if (nurLesen) {
      box.appendChild(h("p", { class: "meta", style: "margin:12px 0 0", text: profil.abrechnung_ok
        ? "Bestätigt am " + new Date(profil.abrechnung_ok).toLocaleDateString("de-DE") + "."
        : "Noch nicht bestätigt." }));
      box.appendChild(h("button", { type: "button", class: "mg-neben", style: "width:100%;margin-top:10px",
        text: "Zurück", onclick: function () { if (imKonto) kontoNeu(); else zeigeReiter("konto"); } }));
      ziel.appendChild(box);
      // Der Knopf steht unten in der Karte, der Hinweis faengt oben an
      if (box.scrollIntoView) box.scrollIntoView({ block: "start" });
      return;
    }
    var haken = h("input", { type: "checkbox" });
    var knopf = h("button", { type: "button", class: "haupt", disabled: "disabled",
      style: "width:100%;margin-top:12px", text: "Verstanden, weiter zur Abrechnung" });
    haken.addEventListener("change", function () {
      if (haken.checked) knopf.removeAttribute("disabled"); else knopf.setAttribute("disabled", "disabled");
    });
    box.appendChild(h("label", { class: "mg-check", style: "margin-top:12px" },
      [haken, " Ich habe das gelesen und bin einverstanden."]));
    knopf.addEventListener("click", function () {
      if (!haken.checked) return;
      knopf.disabled = true; knopf.textContent = "einen Moment …";
      var jetzt = new Date().toISOString();
      speichern(sb.from("profile").upsert({ id: session.user.id, abrechnung_ok: jetzt,
        abrechnung_ok_fassung: ABRECHNUNG_FASSUNG })).then(function (r) {
        if (r && r.error) {
          knopf.disabled = false; knopf.textContent = "Verstanden, weiter zur Abrechnung";
          meldung(fehlerText(r.error) + (/abrechnung_ok/.test(r.error.message || "") ? ", schema.sql (v42) ausführen." : ""), "warn");
          return;
        }
        profil.abrechnung_ok = jetzt;
        profil.abrechnung_ok_fassung = ABRECHNUNG_FASSUNG;
        zeigeAbrechnung();
      });
    });
    box.appendChild(knopf);
    box.appendChild(h("p", { class: "meta", style: "margin:10px 0 0", text:
      "Du kannst das später unter Konto → Einstellungen noch einmal nachlesen." }));
    inhalt.appendChild(box);
  }

  function zeigeAbrechnung() {
    leeren(inhalt);
    if (!abrechnungZugestimmt()) { abrechnungTor(); return; }
    inhalt.appendChild(skelett(3));
    ladeArchiv().then(function () {
      if (!gewaehlteSaison || saisonen().indexOf(gewaehlteSaison) < 0) gewaehlteSaison = ctx.daten.saison || saisonen()[0] || null;
      return saisonLaden(gewaehlteSaison);
    }).then(rendereAbrechnung);
  }

  // Jedes Spiel bekommt von selbst km aus der gemerkten Strecke und
  // die Verguetung nach Ordnung - seit Fassung 281 auch die kommenden,
  // damit ein neues Spiel nicht leer dasteht, bis es gespielt ist. In
  // Summen und Stufen zaehlen sie trotzdem erst danach (summen(),
  // hatLuecke()). Uebrig bleibt "bezahlt".
  function automatischVorbelegen(spiele, ohneSchaetzung) {
    var n = 0;
    spiele.forEach(function (sp) {
      var e = einsaetze[sp.kennung];
      // Je Feld entscheiden, nicht je Zeile. Frueher stand hier
      // "hat schon eine Zeile? dann gar nichts" - und eine Zeile
      // entsteht schon, sobald die Kilometer bekannt sind. Wessen
      // Liga die Ordnung nicht kennt, trug den Betrag seitdem bei
      // jedem Spiel von Hand nach, obwohl die App ihn inzwischen
      // wusste. Was dasteht, bleibt unberuehrt.
      var aend = {}, her = Object.assign({}, (e && e.herkunft) || {});
      if (!e || e.km == null) {
        var v = kmVorschlag(sp);
        // Solange eine echte Route unterwegs ist, keine Luftlinie eintragen -
        // sie bliebe sonst stehen, obwohl Sekunden spaeter der genaue Wert da ist.
        if (ohneSchaetzung && v && v.art === "luftlinie") v = null;
        // Eine eigene Regel je Halle hat der Mensch selbst gesetzt, und
        // die Luftlinie ist besser als ein leeres Feld.
        if (v) { aend.km = v.km; her.km = v.art; }
      }
      if (!e || e.verguetung == null) {
        var g = sollBetrag(sp);
        if (g != null) {
          aend.verguetung = g;
          her.verguetung = regelBetrag(sp) != null ? "regel"
            : grundgebuehr(sp) != null ? "ordnung" : "gewohnt";
        }
      }
      // Der Verpflegungssatz haengt an der Abwesenheit, nicht an einer
      // Luecke - er wird nur bei einer neuen Zeile gesetzt, damit ein
      // bewusst geleertes Feld nicht wieder vollaeuft.
      if (!e) {
        var vp = verpflegungVorschlag(sp);
        if (vp != null) aend.verpflegung = vp;
      }
      if (!Object.keys(aend).length) return;
      aend.herkunft = her;
      speichereEinsatz(sp, aend);
      n++;
    });
    if (n) kurzMeldung(n + (n === 1 ? " Spiel" : " Spiele") + " automatisch ausgefüllt. Kurz drüberschauen, bestätigen und Auslagen oder Belege ergänzen.", "gut");
    return n;
  }

  // Ohne gemerkte Strecke gab es keine Kilometer, und Strecken entstanden
  // nur, wenn jemand den Knopf unter "Weitere" fand. Wer seine Adresse
  // hinterlegt hat, soll nichts mehr suchen muessen.
  // Nach einem Umzug stimmen die gerechneten Kilometer nicht mehr. Sie
  // werden geleert, damit die Abrechnung sie beim naechsten Oeffnen neu
  // holt; was von Hand drinsteht, hat keinen Vermerk und bleibt stehen.
  // Gefragt wird der Server, nicht der Zwischenspeicher - wer seine
  // Adresse aendert, hat die Abrechnung oft gar nicht offen gehabt.
  function kilometerNeuRechnen() {
    return sb.from("einsaetze").select("kennung,km,herkunft").eq("user_id", session.user.id)
      .then(function (r) {
        if (r.error) throw r.error;
        var treffer = (r.data || []).filter(function (z) {
          return z.km != null && z.herkunft && z.herkunft.km;
        }).map(function (z) { return z.kennung; });
        if (!treffer.length) return 0;
        treffer.forEach(function (k) { if (einsaetze[k]) einsaetze[k].km = null; });
        return sb.from("einsaetze").update({ km: null })
          .eq("user_id", session.user.id).in("kennung", treffer)
          .then(function (r2) { if (r2.error) throw r2.error; return treffer.length; });
      })
      .then(function (n) {
        if (n) kurzMeldung(n + (n === 1 ? " Kilometerangabe wird" : " Kilometerangaben werden")
          + " neu berechnet, sobald du die Abrechnung öffnest.", "");
        return n;
      })
      .catch(function (e) {
        meldung("Die gerechneten Kilometer konnten nicht zurückgesetzt werden: " + fehlerText(e), "warn");
        return 0;
      });
  }
  // Traegt nach, was fehlt: erst die Strecken holen (der Routendienst
  // braucht einen Moment je Halle), dann km und Verguetung je Spiel.
  // Stand bis Fassung 274 im onclick des Knopfes "Fehlendes
  // nachtragen"; jetzt rufen beide Wege hierher, damit nicht zwei
  // Abschriften derselben Schleife auseinanderlaufen.
  function fehlendesNachtragen(spiele) {
    return streckenNachladen(spiele).then(function () {
      var km = 0, verg = 0, offen = 0;
      spiele.forEach(function (sp) {
        var e = einsaetze[sp.kennung], aend = {}, her = Object.assign({}, (e && e.herkunft) || {});
        if (!e || e.km == null) { var v = kmVorschlag(sp); if (v) { aend.km = v.km; her.km = v.art; km++; } }
        if (!e || e.verguetung == null) {
          var g = sollBetrag(sp);
          if (g == null) offen++;
          // Nicht jeder gefundene Betrag kommt aus der Ordnung - er kann
          // auch aus eigenen Eintraegen gelernt sein. Der Vermerk muss das
          // sagen, sonst nimmt gelerntBauen() die Zeile vom Lernen aus.
          else {
            aend.verguetung = g;
            her.verguetung = regelBetrag(sp) != null ? "regel"
              : grundgebuehr(sp) != null ? "ordnung" : "gewohnt";
            verg++;
          }
        }
        if (Object.keys(aend).length) { aend.herkunft = her; speichereEinsatz(sp, aend); }
      });
      var teile = [];
      if (km) teile.push(km + (km === 1 ? " Kilometerangabe" : " Kilometerangaben"));
      if (verg) teile.push(verg + (verg === 1 ? " Vergütung" : " Vergütungen"));
      meldung(teile.length
        ? teile.join(" und ") + " nachgetragen" + (offen ? ", " + offen + " ohne Zuordnung (bitte von Hand)" : "") + "."
        : "Es fehlte nichts.", teile.length ? "gut" : "");
      return { km: km, verguetung: verg, offen: offen };
    });
  }

  // Was in dieser Saison noch fehlt - danach richtet sich, ob die
  // Karte oben erscheint und was sie ankuendigt. Gezaehlt wird nur,
  // was die App selbst fuellen koennte.
  function wasFehlt(spiele) {
    var jetzt = new Date(), ohneBetrag = 0, ohneKm = 0, vergangen = 0;
    // Kommende Spiele zaehlen mit - auch sie fuellt die App jetzt.
    (spiele || []).forEach(function (sp) {
      if (new Date(sp.beginn) < jetzt) vergangen++;
      var e = einsaetze[sp.kennung];
      if ((!e || e.verguetung == null) && sollBetrag(sp) != null) ohneBetrag++;
      if (sp.halle && (!e || e.km == null)) ohneKm++;
    });
    return { betrag: ohneBetrag, km: ohneKm, vergangen: vergangen,
             startpunkt: !!(profil && profil.heimat_lat == null && ohneKm) };
  }

  // Die Adresse, von der aus gerechnet wird. Sie gehoert dem Profil -
  // dieselbe, die auf der Profilseite steht. Deshalb schreibt dieses
  // Formular auch dorthin und nicht in ein zweites Feld.
  //
  // Steht in zwei Ansichten (Wohnort-Hinweis ueber der Liste und
  // Einstellungen hinter dem Zahnrad). Abgeschrieben waere es zweimal
  // dieselbe Pruefung auf Koordinaten und Hausnummer - und beim
  // naechsten Mal nur noch an einer Stelle richtig.
  function startpunktFormular(nachher) {
    var adresse = adressFeld({ wert: (profil && profil.heimat) || "",
      lat: profil && profil.heimat_lat, lon: profil && profil.heimat_lon, standort: true });
    var sichern = h("button", { type: "button", class: "mg-haupt", text: "Im Profil speichern" });
    var form = h("div", { class: "mg-startpunkt" }, [
      h("p", { class: "meta", style: "margin:0 0 6px", text:
        "Von hier aus rechnet die App die Strecke zu jeder Halle. "
        + "Die Adresse steht danach auch in deinem Profil." }),
      adresse.box, sichern]);
    // Erst einhaengen, dann fokussieren - vorher hat das Feld keinen
    // Platz im Dokument und der Fokus verpufft.
    setTimeout(function () { if (adresse.feld.isConnected) adresse.feld.focus(); }, 0);
    sichern.addEventListener("click", function () {
      var text = (adresse.feld.value || "").trim();
      // Ohne Koordinaten gaebe es keine Route - und ohne Hausnummer
      // zeigt Nominatim auf die Strassenmitte.
      if (!text || adresse.stand.lat == null || !adresse.stand.gewaehlt) {
        meldung("Bitte die Adresse aus der Vorschlagsliste wählen, dann stimmen Hausnummer, PLZ und Ort.", "warn");
        adresse.feld.focus(); return;
      }
      if (!hausnummerAus(text)) {
        meldung("Bitte die Hausnummer mit angeben, daraus wird die Strecke zur Halle berechnet.", "warn");
        adresse.feld.focus(); return;
      }
      sichern.disabled = true;
      sb.from("profile").upsert({ id: session.user.id, heimat: text,
        heimat_lat: adresse.stand.lat, heimat_lon: adresse.stand.lon,
        // Neue Adresse -> alte Strecken sind wertlos
        strecken: {} }).then(function (r) {
        sichern.disabled = false;
        if (r.error) { meldung("Speichern fehlgeschlagen: " + fehlerText(r.error), "warn"); return; }
        profil = Object.assign({}, profil || {}, { heimat: text,
          heimat_lat: adresse.stand.lat, heimat_lon: adresse.stand.lon, strecken: {} });
        kurzMeldung("Im Profil gespeichert ✓", "gut");
        if (nachher) nachher();
      });
    });
    return form;
  }

  // Startpunkt und Betraege in einem Zug. Ohne Heimatadresse rechnet
  // die App keine Strecke - hallenOhneRoute() kehrt dann sofort
  // zurueck -, und genau das war von aussen nicht zu sehen: Betraege
  // kamen, Kilometer nicht.
  function allesFuellenZeile(spiele) {
    var fehlt = wasFehlt(spiele);
    if (!fehlt.betrag && !fehlt.km) return null;

    var box = h("div", { class: "karte mg-fuellen" });
    var satz = h("b", { class: "mg-fuelltitel" });
    var stand = h("p", { class: "meta mg-fuellstand" });
    var knopf = h("button", { type: "button", class: "mg-haupt mg-fuellknopf" });
    box.appendChild(satz); box.appendChild(stand); box.appendChild(knopf);

    var teile = [];
    if (fehlt.betrag) teile.push(fehlt.betrag + (fehlt.betrag === 1 ? " Vergütung" : " Vergütungen"));
    if (fehlt.km) teile.push(fehlt.km + (fehlt.km === 1 ? " Strecke" : " Strecken"));
    satz.textContent = "Es fehlen " + teile.join(" und ") + ".";
    knopf.textContent = fehlt.startpunkt ? "Heimatadresse eintragen und ausfüllen" : "Alles ausfüllen";
    stand.textContent = fehlt.startpunkt
      ? "In deinem Profil fehlt die Heimatadresse. Ohne sie rechnet die App keine Kilometer. Einmal eintragen, dann kommen Strecken und Beträge für alle Spiele."
      : "Beträge aus der Gebührenordnung, Kilometer aus der Route. Das sind Vorschläge, bitte prüfen.";

    function rechnen() {
      knopf.disabled = true;
      knopf.textContent = "rechnet …";
      fehlendesNachtragen(spiele).then(function () { rendereAbrechnung(); }, function (e) {
        meldung("Nachtragen fehlgeschlagen: " + fehlerText(e), "warn");
        rendereAbrechnung();
      });
    }

    function startpunktFragen() {
      knopf.classList.add("versteckt");
      var form = startpunktFormular(function () {
        form.remove(); knopf.classList.remove("versteckt"); rechnen();
      });
      box.appendChild(form);
    }

    knopf.addEventListener("click", function () {
      if (wasFehlt(spiele).startpunkt) startpunktFragen(); else rechnen();
    });
    return box;
  }

  function hallenOhneRoute(spiele) {
    if (!profil || profil.heimat_lat == null) return [];
    var offen = [];
    spiele.forEach(function (sp) {
      if (!sp.halle || offen.indexOf(sp.halle) >= 0) return;
      var g = streckeGespeichert(sp.halle);
      if (!(g && g.art === "route" && g.minuten)) offen.push(sp.halle);
    });
    return offen;
  }
  function streckenNachladen(spiele) {
    var offen = hallenOhneRoute(spiele);
    if (!offen.length) return Promise.resolve(false);
    return streckenFuer(offen).then(function () { return true; }, function () { return false; });
  }

  // Monatsraster mit Betraegen je Tag; Tipp oeffnet die Zeile
  var kalMonat = null;
  function abrechnungKalender(spiele) {
    var box = h("div", { class: "mg-kal" });
    if (!kalMonat) { var jetzt = new Date(); kalMonat = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1); }
    function rendern() {
      leeren(box);
      var start = kalMonat, ende = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      var kopf = h("div", { class: "kopf2" }, [
        h("button", { type: "button", class: "rund", text: "‹", onclick: function () { kalMonat = new Date(start.getFullYear(), start.getMonth() - 1, 1); rendern(); } }),
        h("b", { text: MONATE[start.getMonth()] + " " + start.getFullYear() }),
        h("button", { type: "button", class: "rund", text: "›", onclick: function () { kalMonat = new Date(start.getFullYear(), start.getMonth() + 1, 1); rendern(); } })]);
      box.appendChild(kopf);
      var raster = h("div", { class: "raster" });
      ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach(function (w) { raster.appendChild(h("div", { class: "wt", text: w })); });
      var vor = (start.getDay() + 6) % 7;
      for (var i = 0; i < vor; i++) raster.appendChild(h("div", { class: "tag leer" }));
      var heute = new Date().toDateString(), summe = 0;
      for (var t = 1; t <= ende.getDate(); t++) {
        var d = new Date(start.getFullYear(), start.getMonth(), t), key = d.toDateString();
        var amTag = spiele.filter(function (sp) { return new Date(sp.beginn).toDateString() === key; });
        var betrag = 0, alleFertig = amTag.length > 0, offenDa = false;
        amTag.forEach(function (sp) { var e = einsaetze[sp.kennung]; var b = e ? (betragFuer(sp, e).betrag || 0) : 0; betrag += b; if (new Date(sp.beginn) < new Date() && (!e || e.verguetung == null)) { offenDa = true; alleFertig = false; } if (!e) alleFertig = false; });
        summe += betrag;
        var zelle = h("div", { class: "tag" + (amTag.length ? " hat" : "") + (offenDa ? " offen" : alleFertig ? " fertig" : "") + (key === heute ? " heute" : "") }, [h("b", { text: String(t) }), amTag.length ? h("em", { text: betrag ? euro(betrag).replace(",00", "") : (amTag.length + "×") }) : null]);
        if (amTag.length) (function (sp) { zelle.addEventListener("click", function () { abrechnungSprung(sp.kennung); rendereAbrechnung(); }); })(amTag[0]);
        if (amTag.length && amTag[0].liga && ctx.ligaFarbe) zelle.appendChild(h("i", { class: "kal-liga", style: "background:" + ctx.ligaFarbe(amTag[0].liga).punkt }));
        raster.appendChild(zelle);
      }
      box.appendChild(raster);
      box.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: MONATE[start.getMonth()] + ": " + euro(summe) + " · rot = Betrag fehlt, grün = erfasst · Tipp auf einen Tag öffnet das Spiel" }));
    }
    rendern();
    return box;
  }

  // Kilometermodell und Verpflegung direkt in der Abrechnung umschalten
  // Die Gebuehrenordnung auf einen Blick, gebaut aus gebuehren.json -
  // nicht abgeschrieben: aendert der Betreiber die Datei, stimmt die
  // Uebersicht von selbst. Zeilen sind Ligen, Spalten die Rollen; wo
  // eine Rolle in einer Liga nicht vorkommt, steht ein Strich.
  var DEB_STUFEN = [["dnl1", "DNL Div. 1"], ["dnl2", "DNL Div. 2"], ["dnl3", "DNL Div. 3"],
    ["u17_meisterrunde", "U17 Meisterr."], ["u17", "U17 I/II"], ["u15_endturnier", "U15 Endturnier"],
    ["dfel", "DFEL"], ["oberliga", "Oberliga"], ["oberliga_playoffs", "OL Playoffs"]];
  function gebuehrenUebersicht() {
    var g = gebuehren;
    if (!g) return null;
    var zeilen = [];
    // name: der volle Name (fuer Tests und Vorlesen), gruppe/kurz: wie es
    // in der Tabelle steht - "Herren · Regionalliga" brach bei 375 px um.
    // sr/hsr/lsr: was gilt (mit eigenen Saetzen), ordnung: was in der
    // Ordnung steht - daran sieht die Tabelle, was geaendert ist.
    function zeile(gruppe, kurz, satz, pfad) {
      if (!satz) return;
      var gilt = satzMitEigenem(pfad, satz);
      zeilen.push({ name: gruppe && gruppe !== "Nachwuchs" ? gruppe + (kurz ? " · " + kurz : "") : kurz,
                    gruppe: gruppe, kurz: kurz || gruppe, pfad: pfad,
                    sr: gilt.SR, hsr: gilt.HSR, lsr: gilt.LSR, allein: gilt.SR_allein,
                    ordnung: { SR: satz.SR, HSR: satz.HSR, LSR: satz.LSR } });
    }
    ["RL", "LL", "BL"].forEach(function (st) { zeile("Herren", gebuehrenName(st), (g.senioren || {})[st], "senioren." + st); });
    zeile("Frauen", "", g.frauen, "frauen");
    var n = g.nachwuchs || {};
    if (n.U20) { zeile("U20", "Regionalliga", n.U20.RL, "nachwuchs.U20.RL"); zeile("U20", "andere Ligen", n.U20.sonst, "nachwuchs.U20.sonst"); }
    ["U17", "U15", "U13", "U11", "U9", "U7"].forEach(function (k) { zeile("Nachwuchs", k, n[k], "nachwuchs." + k); });
    var deb = g.deb || {};
    DEB_STUFEN.forEach(function (s) {
      ["4er", "3er", "2er"].forEach(function (sys) {
        if (deb[s[0]] && deb[s[0]][sys]) zeile("DEB", s[1] + " · " + sys, deb[s[0]][sys], "deb." + s[0] + "." + sys);
      });
    });
    return zeilen;
  }
  // Ein eigener Satz wird gespeichert, ein leeres Feld oder der Wert der
  // Ordnung nimmt ihn wieder weg. Danach ziehen die Spiele nach, deren
  // Betrag die App selbst eingetragen hat - was jemand bestaetigt hat,
  // meldet abweichung() und bleibt, bis er es selbst setzt.
  var gebuehrenAuf = false;
  function satzSetzen(pfad, rolle, text, ordnung) {
    var leer = !String(text || "").trim(), v = leer ? null : zahlAbNull(text);
    if (!leer && v == null) { meldung("Bitte einen Betrag in Euro eintragen, z. B. 160 oder 92,50.", "warn"); rendereAbrechnung(); return; }
    var alt = eigeneOrdnung(), eig = {};
    Object.keys(alt).forEach(function (p) { eig[p] = Object.assign({}, alt[p]); });
    eig[pfad] = eig[pfad] || {};
    if (v == null || v === ordnung) delete eig[pfad][rolle]; else eig[pfad][rolle] = v;
    if (!Object.keys(eig[pfad]).length) delete eig[pfad];
    einstellungenSpeichern({ gebuehren_eigen: eig }).then(function (ok) {
      if (!ok) { meldung("Der Satz konnte nicht gespeichert werden.", "warn"); return; }
      var n = vorschlaegeNachziehen();
      kurzMeldung((v == null || v === ordnung ? "Wieder wie in der Ordnung ✓" : "Eigener Satz gespeichert ✓")
        + (n ? " " + n + (n === 1 ? " Spiel" : " Spiele") + " angepasst." : ""), "gut");
      rendereAbrechnung();
    });
  }
  var nachgezogenAm = 0;
  // Ein verlegtes Spiel behaelt seine Kennung (Registratur im Workflow),
  // aber der Eintrag in der Abrechnung trug weiter die alte Anstosszeit -
  // und damit das alte Jahr fuer Jahresblatt und Steuer, den alten Tag in
  // der Rechnung. Hier zieht er der Zeit des Spiels nach, still.
  function beginnNachziehen() {
    var n = 0;
    stillSpeichern = true;
    try {
      alleSpiele().forEach(function (sp) {
        var e = einsaetze[sp.kennung];
        if (!e || !e.id || !e.beginn || !sp.beginn || e.bezahlt) return;
        if (new Date(e.beginn).getTime() === new Date(sp.beginn).getTime()) return;
        if (aufRechnung && aufRechnung[sp.kennung]) return;   // die Rechnung steht schon
        speichereEinsatz(sp, { beginn: sp.beginn });
        n++;
      });
    } finally { stillSpeichern = false; }
    return n;
  }
  // Eine Luftlinie steht nur, bis die Route da ist. Bis Fassung 317 blieb
  // sie stehen, wenn sie einmal eingetragen war - auch Wochen spaeter,
  // obwohl die genaue Strecke laengst bekannt war. Angefasst wird nur,
  // was die App selbst geschaetzt hat, nichts Bestaetigtes, nichts auf
  // einer Rechnung und nichts Bezahltes.
  //
  // Version 2.03: "Herner EV 1b" stand auf Gelsenkirchen, gespielt wird in
  // Herne (HALLE_BERICHTIGT in esrw_ical.py). Die Halle berichtigt der Lauf,
  // die Kilometer dorthin hatte die App aber schon eingetragen.
  var HALLE_BERICHTIGT = [["Herner EV 1b", "Emscher-Lippe-Halle Gelsenkirchen", "2026-07-01"]];
  function kmZurFalschenHalle(sp, e) {
    return !!(e.herkunft && e.herkunft.km) && HALLE_BERICHTIGT.some(function (b) {
      if (String(sp.paarung || "").replace(/\s[-\u2013]\s.*$/, "") !== b[0] || !sp.halle || sp.halle === b[1] || String(sp.beginn) < b[2]) return false;
      var alt = kmVorschlag({ kennung: sp.kennung, beginn: sp.beginn, liga: sp.liga, paarung: sp.paarung, rolle: sp.rolle, halle: b[1] });
      return !!alt && alt.km === e.km;
    });
  }
  function kmNachziehen(spiele) {
    var n = 0;
    (spiele || []).forEach(function (sp) {
      var e = einsaetze[sp.kennung];
      if (!e || e.km == null || e.bezahlt || !((e.herkunft && e.herkunft.km === "luftlinie") || kmZurFalschenHalle(sp, e))) return;
      if (aufRechnung && aufRechnung[sp.kennung]) return;
      var v = kmVorschlag(sp);
      if (!v || v.art === "luftlinie" || v.km === e.km) return;
      speichereEinsatz(sp, { km: v.km, herkunft: { km: v.art } });
      n++;
    });
    return n;
  }
  function vorschlaegeNachziehen() {
    var n = 0;
    // Nur die Saison, fuer die die Ordnung gilt - wie in abweichung().
    // Ohne das schrieb ein geaenderter Satz seinen Wert auch in die
    // App-Vorschlaege der Vorsaison.
    var gilt = gebuehren && /(\d{4}\/\d{2})/.exec(gebuehren.stand || "");
    alleSpiele().forEach(function (sp) {
      var e = einsaetze[sp.kennung];
      if (!e || e.verguetung == null || e.bezahlt) return;
      if (gilt && saisonAus(sp.beginn) !== gilt[1]) return;
      if (!(e.herkunft && e.herkunft.verguetung === "ordnung")) return;
      if (aufRechnung && aufRechnung[sp.kennung]) return;
      var g = sollBetrag(sp);
      if (g == null || g === e.verguetung) return;
      speichereEinsatz(sp, { verguetung: g, herkunft: { verguetung: regelBetrag(sp) != null ? "regel" : "ordnung" } });
      n++;
    });
    return n;
  }
  function gebuehrenBlatt() {
    var zeilen = gebuehrenUebersicht();
    if (!zeilen) return null;
    function zelle(z, rolle) {
      // DEB kennt keinen "SR" - dort pfeifen im 2er-System zwei HSR.
      if (z.gruppe === "DEB" && rolle === "SR") return h("td", { class: "zahl", text: "–" });
      var w = z[rolle.toLowerCase()], ord = z.ordnung[rolle];
      var feld = h("input", { type: "text", inputmode: "decimal", placeholder: "–",
        class: "mg-satz" + (w !== ord ? " eigen" : ""),
        "aria-label": z.name + ", " + rolle + (w !== ord ? ", eigener Satz" : "") });
      feld.value = w == null ? "" : String(w).replace(".", ",");
      feld.addEventListener("change", function () { satzSetzen(z.pfad, rolle, feld.value, ord); });
      return h("td", { class: "zahl" }, [feld]);
    }
    var koerper = [], gruppe = null;
    zeilen.forEach(function (z) {
      // Gruppenzeile, sobald die Gruppe wechselt - auch fuer Frauen mit
      // nur einer Zeile: ohne eigene Ueberschrift stand sie unter
      // Bezirksliga und las sich wie eine Herrenliga.
      if (z.gruppe !== gruppe) {
        koerper.push(h("tr", { class: "gruppe" }, [h("th", { colspan: "4", text: z.gruppe })]));
      }
      gruppe = z.gruppe;
      koerper.push(h("tr", {}, [h("td", {}, [z.gruppe === "Frauen" ? "alle Ligen" : z.kurz,
          z.allein != null ? h("small", { text: "allein " + z.allein }) : null].filter(Boolean)),
        zelle(z, "SR"), zelle(z, "HSR"), zelle(z, "LSR")]));
    });
    var tabelle = h("table", { class: "mg-gebuehrtabelle" }, [
      h("thead", {}, [h("tr", {}, [h("th", { text: "Liga" }), h("th", { class: "zahl", text: "SR" }),
        h("th", { class: "zahl", text: "HSR" }), h("th", { class: "zahl", text: "LSR" })])]),
      h("tbody", {}, koerper)]);
    var g = gebuehren, extra = ["Beträge in Euro je Schiedsrichter und Spiel"];
    if (g.zuschlag_zeit) extra.push("+" + g.zuschlag_zeit.prozent + " % bei Spielbeginn bis "
      + g.zuschlag_zeit.bis_einschliesslich + " oder ab " + g.zuschlag_zeit.ab_einschliesslich + " Uhr");
    if (g.zuschlag_uebergreifend) extra.push("+" + g.zuschlag_uebergreifend.je_sr + " € je SR bei "
      + "übergreifendem Einsatz (2er-System +" + g.zuschlag_uebergreifend.je_sr_2mann + " €), nur auf Anforderung");
    if (g.ausfall_vor_ort_prozent) extra.push(g.ausfall_vor_ort_prozent + " % bei Ausfall vor Ort");
    if (g.deb) {
      var md = g.deb.mehrere_spiele_prozent || {}, ad = g.deb.ausfall_abzug_prozent || {};
      extra.push("DEB-Ligen nach der DEB-Ordnung: ohne Uhrzeit-Zuschlag, 2. Spiel am selben Tag "
        + md.zweites + " %, ab dem 3. " + md.ab_drittem + " %, allein das " + String(g.deb.allein_faktor).replace(".", ",")
        + "-fache des 2er-Satzes, bei Ausfall vor Ort −" + ad.sonst + " % (Oberliga −" + ad.oberliga
        + " %) der Gesamtkosten, gleich verteilt");
    }
    var geaendert = Object.keys(eigeneOrdnung()).length > 0;
    var zurueck = geaendert ? h("button", { type: "button", class: "mg-neben",
      text: "Alle eigenen Sätze zurücksetzen", onclick: function weiter() {
        if (!gefragt(weiter, this, arguments)("Alle eigenen Sätze löschen? Danach gilt wieder die Gebührenordnung.")) return;
        einstellungenSpeichern({ gebuehren_eigen: {} }).then(function (ok) {
          if (!ok) { meldung("Zurücksetzen fehlgeschlagen.", "warn"); return; }
          var n = vorschlaegeNachziehen();
          kurzMeldung("Wieder wie in der Ordnung ✓" + (n ? " " + n + (n === 1 ? " Spiel" : " Spiele") + " angepasst." : ""), "gut");
          rendereAbrechnung();
        });
      } }) : null;
    var blatt = h("details", { class: "mg-gebuehren" }, [
      h("summary", {}, [h("span", { text: "Gebührenordnung" }),
        h("small", { text: geaendert ? "mit eigenen Sätzen" : (g.stand || "") })]),
      h("p", { class: "meta mg-gebuehr-tipp", text: "Tipp einen Satz an, um ihn für dich zu ändern. "
        + "Geänderte Sätze sind farbig und gehen der Ordnung vor; Feld leeren stellt sie wieder her." }),
      h("div", { class: "mg-gebuehr-rahmen" }, [tabelle]),
      h("ul", { class: "mg-gebuehr-extra" }, extra.map(function (t) { return h("li", { text: t }); })),
      zurueck,
      ligaRegelnListe()
    ].filter(Boolean));
    // Nach dem Speichern zeichnet die Seite neu - zugeklappt muesste man
    // nach jedem Satz wieder aufklappen.
    if (gebuehrenAuf) blatt.open = true;
    blatt.addEventListener("toggle", function () { gebuehrenAuf = blatt.open; });
    return blatt;
  }

  // Saetze fuer einzelne Ligatexte, angelegt mit "So lassen" an einem
  // abweichenden Betrag oder frueher unter "Eigene Betraege je Liga".
  // Sie gehen allem vor - wer sie nicht sieht, wundert sich, warum ein
  // Betrag nicht mehr angemahnt wird. Hier nur noch ansehen und loeschen.
  function ligaRegelnListe() {
    var r = regeln(), k = Object.keys(r.liga).sort();
    if (!k.length) return null;
    return h("div", { class: "mg-eigenregeln" }, [
      h("p", { class: "mg-einst-titel", text: "Feste Beträge für einzelne Ligen (gehen vor)" })
    ].concat(k.map(function (sl) {
      var t = sl.split("|");
      return h("div", { class: "sperre" }, [
        h("span", { text: t[0] + (t[1] ? " · " + t[1] : " · alle Rollen") }),
        h("span", {}, [h("b", { text: euro(r.liga[sl]) }),
          h("button", { type: "button", class: "rund", title: "Entfernen", "aria-label": "Betrag für " + t[0] + " entfernen",
            text: "×", onclick: function () {
              var alt = r.liga[sl];
              delete r.liga[sl];
              regelnSpeichern(r.liga, r.halle).then(function (ok) {
                if (!ok) { r.liga[sl] = alt; meldung("Konnte nicht gelöscht werden.", "warn"); }
                rendereAbrechnung();
              });
            } })])]);
    })));
  }

  function uebergreifendSchalter() {
    var haken = h("input", { type: "checkbox" });
    haken.checked = uebergreifendZeigen();
    haken.addEventListener("change", function () {
      einstellungenSpeichern({ uebergreifend_zeigen: haken.checked }).then(function (ok) {
        if (!ok) { haken.checked = !haken.checked; meldung("Konnte nicht gespeichert werden.", "warn"); return; }
        rendereAbrechnung();
      });
    });
    return h("label", { class: "mg-check mg-einst-check" }, [haken,
      h("span", {}, [h("b", { text: "Schalter „übergreifend“ zeigen" }),
        h("small", { text: "Zuschlag für landesverbandsübergreifende Einsätze in RL und 2. Frauenliga, nur auf Anforderung" })])]);
  }

  function autoBezahltSchalter() {
    var haken = h("input", { type: "checkbox" });
    haken.checked = autoBezahltAn();
    haken.addEventListener("change", function () {
      einstellungenSpeichern({ rechnung_auto: haken.checked }).then(function (ok) {
        if (!ok) { haken.checked = !haken.checked; meldung("Konnte nicht gespeichert werden.", "warn"); return; }
        if (haken.checked && rechnungListe && !rechnungListe.stand) nachSpielBezahlen(rechnungListe);
        rendereAbrechnung();
      });
    });
    return h("label", { class: "mg-check mg-einst-check" }, [haken,
      h("span", {}, [h("b", { text: "Rechnungen nach dem Spiel als bezahlt" }),
        h("small", { text: "Der Verein zahlt am Spieltag. Wartest du auf eine Überweisung, tippe an der Rechnung „Zurückstellen“." })])]);
  }

  function rechenRegeln() {
    return h("p", { class: "meta mg-fuss", style: "margin:0", text:
      "km = einfache Strecke Wohnung → Halle (Straßenkilometer, wenn berechnet; sonst Luftlinie × 1,3). " +
      "Vergütung nach ESRW-Gebührenordnung (" + ((gebuehren && gebuehren.stand) || "?") + "): " +
      "+20 % bei Spielbeginn bis 09:14 oder ab 21:46 Uhr, Zuschlag für landesverbandsübergreifenden " +
      "Einsatz in RL West / Frauen 2. Liga nur auf Anforderung, 50 % bei Ausfall vor Ort. Verpflegung 14 € ab 8 Std. Abwesenheit. Das ist eine " +
      "Aufstellung für dich oder deinen Steuerberater; was davon steuerlich zählt, sagt sie nicht." });
  }
  function abrechnungEinstellungen(spiele) {
    var einfach = (profil.km_modell || "einfach") === "einfach";
    var modus = profil.verpflegung_modus || "aus";
    var kmWahl = h("select", { class: "mg-select" }, [
      h("option", { value: "einfach", text: "Einfache Strecke, Entfernungspauschale " + (profil.satz_einfach != null ? profil.satz_einfach : 0.38).toFixed(2).replace(".", ",") + " €/km (Arbeitnehmer)" }),
      h("option", { value: "hinrueck", text: "Hin und zurück, " + (profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30).toFixed(2).replace(".", ",") + " €/km gefahren (Selbstständige)" })]);
    kmWahl.value = einfach ? "einfach" : "hinrueck";
    var vWahl = h("select", { class: "mg-select" }, [
      h("option", { value: "aus", text: "Verpflegungsmehraufwand: aus" }),
      h("option", { value: "auto", text: "Verpflegung automatisch: 14 € ab 8 Std. Abwesenheit" }),
      h("option", { value: "immer", text: "Verpflegung immer: 14 € je Spiel" })]);
    vWahl.value = modus;
    function speichern(aenderung, nachher) {
      sb.from("profile").upsert(Object.assign({ id: session.user.id }, aenderung)).then(function (r) {
        if (r.error) { meldung(fehlerText(r.error) + (/verpflegung_modus/.test(r.error.message || "") ? ", schema.sql (v14) ausführen." : ""), "warn"); return; }
        profil = Object.assign({}, profil, aenderung); if (nachher) nachher(); rendereAbrechnung();
      });
    }
    kmWahl.addEventListener("change", function () { speichern({ km_modell: kmWahl.value, km_satz: kmWahl.value === "einfach" ? (profil.satz_einfach != null ? profil.satz_einfach : 0.38) : (profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30) }, function () { kurzMeldung(kmWahl.value === "einfach" ? "Einfache Strecke ✓" : "Hin und zurück ✓ km werden doppelt gerechnet.", "gut"); }); });
    vWahl.addEventListener("change", function () {
      speichern({ verpflegung_modus: vWahl.value }, function () {
        // Alle Spiele der Saison nach dem neuen Modus setzen (nur vergangene)
        var n = 0; spiele.forEach(function (sp) { if (!einsaetze[sp.kennung] || new Date(sp.beginn) > new Date()) return; speichereEinsatz(sp, { verpflegung: verpflegungVorschlag(sp) }); n++; });
        kurzMeldung(vWahl.value === "aus" ? "Verpflegung aus, Beträge entfernt." : n + " Spiele neu berechnet.", "gut");
      });
    });
    // Der Wohnort gehoert dem Profil. Steht dort eine Adresse, zeigt
    // die Abrechnung sie nur an - fragen muss sie niemand zweimal.
    var wohnBox = h("div", { class: "mg-wohnblock" });
    function wohnZeichnen() {
      leeren(wohnBox);
      if (profil && profil.heimat_lat != null) {
        wohnBox.appendChild(h("p", { class: "meta", style: "margin:0 0 6px",
          text: "Aus deinem Profil: " + (profil.heimat || "Adresse ohne Namen") }));
        wohnBox.appendChild(h("button", { type: "button", class: "mg-neben",
          text: "Im Profil ändern", onclick: function () {
            leeren(wohnBox);
            wohnBox.appendChild(startpunktFormular(function () { rendereAbrechnung(); }));
          } }));
      } else {
        wohnBox.appendChild(h("p", { class: "achtung", style: "margin:0 0 6px",
          text: "Noch nichts eingetragen. Ohne Heimatadresse bleiben die Kilometer bei jedem Spiel leer." }));
        wohnBox.appendChild(startpunktFormular(function () { rendereAbrechnung(); }));
      }
    }
    wohnZeichnen();
    // Der Umschalter stand bis Fassung 275 im Kopf der Seite, neben der
    // Saison. Dort war er die dritte Navigation untereinander; hier ist
    // er, was er ist - eine Einstellung.
    var darst = h("div", { class: "modus mg-darstellung" }, [
      h("button", { type: "button", class: schnellModus ? "" : "aktiv",
        title: "Eine Karte je Spiel, zum Aufklappen", text: "Karten",
        onclick: function () { darstellungGewaehlt = true; schnellModus = false; lokalSchreiben("mg_darstellung", "karten"); rendereAbrechnung(); } }),
      h("button", { type: "button", class: schnellModus ? "aktiv" : "",
        title: "Eine Zeile je Spiel, km und Betrag gleich eintragen", text: "Zeilen",
        onclick: function () { darstellungGewaehlt = true; schnellModus = true; lokalSchreiben("mg_darstellung", "zeilen"); rendereAbrechnung(); } })]);
    // Wahlknoepfe wie im Entwurf: Titel und eine Zeile, was es bedeutet.
    // Die Auswahlfelder schnitten ihren Text ab ("Entfernungspaus...").
    // Gespeichert wird weiter ueber das Feld und seinen change-Handler -
    // eine Stelle, die speichert, nicht zwei.
    function wahlKnoepfe(feld, eintraege, name) {
      feld.style.display = "none";
      var gruppe = h("div", { class: "mg-wahlknoepfe", role: "radiogroup", "aria-label": name });
      eintraege.forEach(function (w) {
        var an = feld.value === w[0];
        gruppe.appendChild(h("button", { type: "button", role: "radio",
          "aria-checked": an ? "true" : "false", class: an ? "an" : "",
          onclick: function () {
            if (feld.value === w[0]) return;
            feld.value = w[0]; feld.dispatchEvent(new Event("change"));
          } }, [h("span", { class: "punkt", "aria-hidden": "true" }),
                h("span", { class: "txt" }, [h("b", { text: w[1] }), h("small", { text: w[2] })])]));
      });
      return h("div", {}, [gruppe, feld]);
    }
    var se = (profil.satz_einfach != null ? profil.satz_einfach : 0.38).toFixed(2).replace(".", ",");
    var sh = (profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30).toFixed(2).replace(".", ",");
    var kmKnoepfe = wahlKnoepfe(kmWahl, [
      ["einfach", "Einfache Strecke", "Entfernungspauschale " + se + " €/km, volle Kilometer"],
      ["hinrueck", "Hin und zurück", sh + " €/km tatsächlich gefahren, doppelte Strecke"]], "Kilometer");
    var vKnoepfe = wahlKnoepfe(vWahl, [
      ["aus", "Aus", "Keine Verpflegung eintragen"],
      ["auto", "Automatisch", "14 € bei mehr als 8 Std. unterwegs, Fahrzeit zählt mit"],
      ["immer", "Immer", "14 € bei jedem Spiel"]], "Verpflegung");
    // Stand bis 1.90 als eigenes Werkzeug am Listenende
    var rechnet = fn("abrechnung_werkzeuge") ? h("details", { class: "mg-rechnet" }, [h("summary", { text: "Wie die App rechnet" }), rechenRegeln()]) : null;
    return h("div", { class: "mg-form mg-einstellblatt" }, [
      h("h4", { class: "mg-einst-titel", text: "Heimatadresse" }), wohnBox,
      h("h4", { class: "mg-einst-titel", text: "Kilometer" }), kmKnoepfe, hallenKm(spiele),
      h("h4", { class: "mg-einst-titel", text: "Verpflegung" }), vKnoepfe,
      h("h4", { class: "mg-einst-titel", text: "Darstellung der Liste" }), darst,
      h("h4", { class: "mg-einst-titel", text: "Gebühren" }), gebuehrenBlatt(), uebergreifendSchalter(),
      h("h4", { class: "mg-einst-titel", text: "Rechnungen" }), autoBezahltSchalter(),
      h("p", { class: "meta", text: "In „Prüfen“ bleiben es Karten, der Hinweis zur Gebührenordnung steht nur dort." }),
      h("p", { class: "meta", text: "Kilometersätze ändern: Einstellungen → Profil. Ob das für dich passt, sagt dir dein Steuerberater." }), rechnet]);
  }

  // Spiel selbst eintragen: nur fuer dich und die Abrechnung (privat)
  function spielEintragenFormular(zurueck) {
    function lokal(d) { function z(n) { return ("0" + n).slice(-2); } return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); }
    var beginn = h("input", { type: "datetime-local" }); beginn.value = lokal(new Date());
    var liga = h("input", { type: "text", placeholder: "Liga (optional)", maxlength: "40" });
    var paarung = h("input", { type: "text", placeholder: "Begegnung, z. B. „EHC Essen – Herne“ oder „Lehrgang“", maxlength: "120" });
    var halle = h("select", { class: "mg-select" }, [h("option", { value: "", text: "Halle (optional)" })].concat(Object.keys(ctx.daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); }).map(function (n) { return h("option", { value: n, text: n }); })));
    var rolle = h("select", { class: "mg-select" }, [["SR", "SR (2er-System)"], ["HSR", "HSR"], ["LSR", "LSR"]].map(function (x) { return h("option", { value: x[0], text: x[1] }); }));
    var speichern = h("button", { type: "button", class: "anfrage", text: "Eintragen", onclick: function () {
      var p = paarung.value.trim(); if (!p || !beginn.value) { meldung("Begegnung und Datum sind Pflicht.", "warn"); return; }
      var d = new Date(beginn.value), kennung = "p:" + d.getTime().toString(36) + Math.random().toString(36).slice(2, 7);
      var sp = { kennung: kennung, beginn: d.toISOString(), liga: liga.value.trim() || null, paarung: p, halle: halle.value || null, rolle: rolle.value, system: rolle.value === "SR" ? 2 : 3 };
      var g = grundgebuehr(sp), v = kmVorschlag(sp);
      einsaetze[kennung] = { privat: true };
      speichereEinsatz(sp, { privat: true, km: v && v.art === "route" ? v.km : null, verguetung: g, verpflegung: verpflegungVorschlag(sp) });
      kurzMeldung("Eingetragen ✓ Nur für dich und deine Abrechnung.", "gut");
      if (ctx.wacheFrei) ctx.wacheFrei();
      abrechnungPanel = null; setTimeout(rendereAbrechnung, 700);
    } });
    var blatt = h("div", { class: "melde karte", style: "margin:8px 0" }, [h("h4", { text: "Spiel selbst eintragen" }),
      h("p", { class: "meta", text: "Für Spiele, die nicht auf esrw.de stehen (andere Verbände, Turniere, Freundschaftsspiele). Nur du siehst es, in deiner Abrechnung, mit km, Vergütung und Verpflegung." }),
      h("div", { class: "mg-form", "data-wache": "Spiel selbst eintragen" }, [h("div", { class: "mg-felder mg-zwei" }, [h("label", {}, ["Datum und Bully", beginn]), h("label", {}, ["Liga", liga])]), paarung, halle, rolle, h("div", { class: "zweit" }, [speichern, h("button", { type: "button", class: "mg-neben", text: "Abbrechen", onclick: zurueck })])])]);
    // So geht es nach "Rückgängig" wieder auf
    var ausW = ausWerkzeugen;
    blatt.querySelector("[data-wache]")._wacheAuf = function () { abrechnungPanel = "eintragen"; ausWerkzeugen = ausW; rendereAbrechnung(); };
    return blatt;
  }

  // Merkt sich, ob das zuletzt geoeffnete Blatt von unten kam (aus dem
  // Menue am Listenende) oder von oben (Saldo-Kopf, Pruefzeile,
  // Entwurfszeile). Danach richtet sich, wo es gezeichnet wird - das Blatt
  // soll dort aufgehen, wo getippt wurde.
  var abrechnungZiel = null, abrechnungPanel = null, panelUnten = false, zielLeise = false;
  // Blaetter, die die Seite fuer sich haben. app.js schreibt den Namen in
  // den Kopf und laesst den Pfeil daneben das Blatt schliessen.
  var BLATT_ALLEIN = { rechnung: "Rechnung", lauf: "Rechnungen", mappe: "Jahresmappe" }, blattJetzt = null;
  // Version 1.91 (Beta "abrechnung_werkzeuge"): die Werkzeuge sind eine Seite
  // hinter dem Knopf neben der Saison, jedes davon eine fuer sich. Der Pfeil
  // im Kopf fuehrt dorthin zurueck, wo man getippt hat.
  var WERKZEUG_BLATT = { alle: "Werkzeuge", ueberblick: "Jahresüberblick", beleg: "Beleg zuordnen", eintragen: "Spiel nachtragen",
    abhaken: "Spiele abhaken", jahresabschluss: "Jahresabschluss", fahrtenbuch: "Fahrtenbuch" }, ausWerkzeugen = false;
  function blattTitel(name) { return BLATT_ALLEIN[name] || (fn("abrechnung_werkzeuge") && WERKZEUG_BLATT[name]) || null; }
  function werkzeugAuf(name) {
    ausWerkzeugen = name !== "alle"; abrechnungPanel = name; panelUnten = false;
    if (ctx.nutzen) ctx.nutzen(name === "alle" ? "werkzeuge" : "w_" + name);
    rendereAbrechnung();
  }
  // titel und zu gibt die Pflege mit, ihre Bereiche stehen in admin.js
  function blattAllein(name, titel, zu) {
    var neu = name !== blattJetzt;
    blattJetzt = name;
    reiterZeigen(!name && reiter !== "profil" && reiter !== "melden");
    if (!neu) return;
    document.dispatchEvent(new CustomEvent("mg-blatt", { detail: name ? { titel: titel || blattTitel(name), zu: zu || function () {
      abrechnungPanel = ausWerkzeugen && name !== "alle" ? "alle" : null; ausWerkzeugen = false; rendereAbrechnung(); window.scrollTo(0, 0);
    } } : null }));
    if (name && !zu) window.scrollTo(0, 0);
  }
  function panelOeffnen(name, vonUnten) {
    abrechnungPanel = abrechnungPanel === name ? null : name;
    panelUnten = !!vonUnten;
    rendereAbrechnung();
  }
  // Mehrfachauswahl in der Abrechnung
  var auswahl = {}, auswahlModus = false;
  function auswahlStarten(sp) {
    if (!auswahlModus) { auswahlModus = true; if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} } }
    if (sp) auswahl[sp.kennung] = sp;
    rendereAbrechnung();
  }
  function auswahlEnde() { auswahlModus = false; auswahl = {}; var l = document.querySelector(".mg-auswahlleiste"); if (l) l.remove(); rendereAbrechnung(); }
  function auswahlLeiste() {
    var alt = document.querySelector(".mg-auswahlleiste"); if (alt) alt.remove();
    if (!auswahlModus) return;
    var liste = Object.keys(auswahl).map(function (k) { return auswahl[k]; }), n = liste.length;
    var leiste = h("div", { class: "mg-auswahlleiste" }, [
      h("span", { text: n + (n === 1 ? " Spiel" : " Spiele") }),
      h("button", { type: "button", class: "anfrage", text: "Verpflegung 14 €", disabled: n ? null : "disabled", onclick: function () { liste.forEach(function (sp) { speichereEinsatz(sp, { verpflegung: 14 }); }); auswahlEnde(); } }),
      h("button", { type: "button", text: "ohne Verpfl.", disabled: n ? null : "disabled", onclick: function () { liste.forEach(function (sp) { speichereEinsatz(sp, { verpflegung: null }); }); auswahlEnde(); } }),
      h("button", { type: "button", class: "anfrage", text: "bezahlt", title: "Alle gewählten Spiele abhaken",
        disabled: n ? null : "disabled", onclick: function () {
          var wann = new Date().toISOString();
          var vorher = liste.map(function (sp) { return [sp, (einsaetze[sp.kennung] || {}).bezahlt || null]; });
          liste.forEach(function (sp) { speichereEinsatz(sp, { bezahlt: wann }, true); });
          mitRueckgaengig(n + (n === 1 ? " Spiel abgehakt ✓" : " Spiele abgehakt ✓"), function () {
            vorher.forEach(function (v) { speichereEinsatz(v[0], { bezahlt: v[1] }, true); });
            rendereAbrechnung();
          });
          auswahlEnde();
        } }),
      h("button", { type: "button", text: "nicht bezahlt", disabled: n ? null : "disabled", onclick: function () {
        liste.forEach(function (sp) { speichereEinsatz(sp, { bezahlt: null }, true); });
        auswahlEnde();
      } }),
      // Eine Rechnung ist eine Handlung auf einer Auswahl - sie gehoert
      // dorthin, wo die Auswahl steht, nicht in eine Knopfreihe ueber der
      // Liste. Drei Zeilen hat das Formular, mehr nimmt es nicht.
      h("button", { type: "button", text: "Rechnung", disabled: n ? null : "disabled",
        title: "Die gewählten Spiele auf eine Rechnung setzen (höchstens drei)",
        onclick: function () {
          if (n > 3) { kurzMeldung("Mehr als drei Spiele passen nicht auf das Formular.", "warn"); return; }
          rechnungWahl = {};
          liste.forEach(function (sp) { rechnungWahl[sp.kennung] = sp; });
          rechnungForm = rechnungFormAusWahl();
          abrechnungPanel = "rechnung"; panelUnten = false;
          auswahlEnde();
        } }),
      h("button", { type: "button", text: "CSV", disabled: n ? null : "disabled", onclick: function () { csvExport(liste.slice().sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; }), "Auswahl"); } }),
      h("button", { type: "button", text: "Alle", onclick: function () { saisonSpiele(gewaehlteSaison).forEach(function (sp) { if (new Date(sp.beginn) < new Date()) auswahl[sp.kennung] = sp; }); rendereAbrechnung(); } }),
      h("button", { type: "button", class: "textknopf", text: "Fertig", onclick: auswahlEnde })
    ]);
    document.body.appendChild(leiste);
  }
  // Die zwei Fragen der Abrechnung, je als eine Funktion: danach filtert
  // die Liste, und danach zaehlt der Knopf. Getrennt gezaehlt hatten sich
  // beide schon widersprochen.
  function hatLuecke(sp) {
    var e = einsaetze[sp.kennung];
    if (new Date(sp.beginn) >= new Date()) return false;
    // Ein abgesagtes Spiel steht hier nur noch, weil eine Rechnung daran
    // haengt. Es gehoert zu "Geld" - einen Betrag traegt niemand mehr ein.
    if (spielEntfaellt(sp.kennung)) return false;
    // km zaehlt nur als "fehlt", wenn eine Heimatadresse da ist - sonst waere jedes Spiel unvollstaendig
    return !e || e.verguetung == null || (e.km == null && profil.heimat_lat != null);
  }
  // Weicht der eingetragene Betrag von der Gebuehrenordnung ab?
  //
  // Bis Fassung 275 fragte das niemand. grundgebuehr() fuellte nur
  // leere Felder; was einmal falsch drinstand - etwa der SR-Satz bei
  // einem HSR, wie ihn Fassungen vor 228 eintrugen -, blieb fuer immer
  // stehen, ohne Hinweis.
  //
  // Verglichen wird die blanke Pauschale. Zeitzuschlag, uebergreifender
  // Einsatz und die Halbierung bei Ausfall vor Ort kommen in
  // betragFuer() oben drauf und stehen nie im Feld.
  // Alle Saetze der Ordnung als flache Liste "senioren.RL.HSR" -> 160.
  // So laesst sich eine alte Momentaufnahme Zeile fuer Zeile vergleichen.
  function gebuehrenFlach(g) {
    var raus = {};
    function lauf(o, pfad) {
      Object.keys(o || {}).forEach(function (k) {
        if (k.charAt(0) === "_") return;
        var v = o[k], p = pfad ? pfad + "." + k : k;
        if (typeof v === "number") raus[p] = v;
        else if (v && typeof v === "object" && !Array.isArray(v)) lauf(v, p);
      });
    }
    ["senioren", "frauen", "nachwuchs"].forEach(function (t) { lauf(g && g[t], t); });
    return raus;
  }
  // Was sich seit der zuletzt gesehenen Ordnung geaendert hat. Der
  // Vergleich laeuft ueber die Saetze, nicht ueber den Stand-Text - auch
  // eine Korrektur innerhalb einer Saison soll auffallen.
  function gebuehrenAenderung() {
    if (!gebuehren || !profil) return null;
    var alt = (profil.einstellungen || {}).gebuehren_saetze;
    if (!alt) return { erstes: true, zeilen: [] };
    var neu = gebuehrenFlach(gebuehren), zeilen = [], pfade = {};
    Object.keys(alt).concat(Object.keys(neu)).forEach(function (p) { pfade[p] = 1; });
    Object.keys(pfade).sort().forEach(function (p) {
      if (alt[p] !== neu[p]) zeilen.push({ pfad: p, alt: alt[p], neu: neu[p] });
    });
    // Geaenderte Saetze zuerst - um die geht es. Neue und weggefallene
    // dahinter; alphabetisch stand die eine Erhoehung sonst hinter
    // "... und 9 weitere".
    function rang(z) { return z.alt != null && z.neu != null ? 0 : z.alt == null ? 1 : 2; }
    zeilen.sort(function (a, b) { return rang(a) - rang(b); });
    return { erstes: false, stand: gebuehren.stand, zeilen: zeilen };
  }
  function gebuehrenGesehen() {
    return einstellungenSpeichern({ gebuehren_stand: gebuehren.stand || null,
                                    gebuehren_saetze: gebuehrenFlach(gebuehren) });
  }
  // Der volle Name einer Zeile: "Herren · Regionalliga · Hauptschiedsrichter".
  // gebuehrenZeilenName() laesst den Abschnitt weg, weil er in der
  // Verwaltung als Ueberschrift darueber steht - hier steht keine, und
  // "Schiedsrichter: 95 €" sagte nicht, in welcher Klasse. Nur
  // "Nachwuchs" faellt weg: "U11" sagt es schon.
  function ordnungPfadName(pfad) {
    var t = pfad.split(".");
    if (t[0] === "nachwuchs" && t.length > 1) t = t.slice(1);
    return t.map(gebuehrenName).join(" · ");
  }
  function ordnungNeuZeile() {
    var ae = gebuehrenAenderung();
    if (!ae) return null;
    // Beim ersten Mal gibt es nichts zu vergleichen - nur merken.
    if (ae.erstes) { gebuehrenGesehen(); return null; }
    if (!ae.zeilen.length) return null;
    var box = h("div", { class: "karte mg-ordnungneu" });
    box.appendChild(h("b", { text: "Neue Sätze in der Gebührenordnung" }));
    box.appendChild(h("p", { class: "meta", text: "Gilt für " + (ae.stand || "die laufende Saison")
      + ". Spiele der Vorsaison behalten ihre Beträge und werden nicht neu geprüft." }));
    var ul = h("ul", {});
    ae.zeilen.slice(0, 12).forEach(function (z) {
      ul.appendChild(h("li", { text: ordnungPfadName(z.pfad) + ": "
        + (z.alt == null ? "neu" : euro(z.alt)) + " → " + (z.neu == null ? "entfällt" : euro(z.neu)) }));
    });
    if (ae.zeilen.length > 12) ul.appendChild(h("li", { text: "… und " + (ae.zeilen.length - 12) + " weitere" }));
    box.appendChild(ul);
    box.appendChild(h("button", { type: "button", class: "mg-neben", text: "Verstanden",
      onclick: function () { gebuehrenGesehen().then(function () { box.remove(); }); } }));
    return box;
  }

  function abweichung(sp) {
    if (new Date(sp.beginn) >= new Date()) return null;
    var e = einsaetze[sp.kennung];
    if (!e || e.verguetung == null) return null;
    // Eine eigene Regel ist eine bewusste Entscheidung - sie steht
    // ueber der Ordnung, genau wie in sollBetrag().
    if (regelBetrag(sp) != null) return null;
    // Nur die Saison, fuer die die Ordnung gilt. Erhoeht der ESRW die
    // Saetze, waere sonst jedes Spiel der Vorsaison "falsch" - mit
    // einem Knopf, der den neuen Satz in ein altes Spiel schreibt.
    var gilt = gebuehren && /(\d{4}\/\d{2})/.exec(gebuehren.stand || "");
    if (gilt && saisonAus(sp.beginn) !== gilt[1]) return null;
    var soll = grundgebuehr(sp);
    if (soll == null) return null;
    // Cent-Reste aus einer alten Rundung sind keine Abweichung.
    if (Math.abs(e.verguetung - soll) < 0.005) return null;
    return { ist: e.verguetung, soll: soll };
  }
  // Was in der Stufe "Pruefen" steht: fehlende Angaben und falsche
  // Betraege. Beides haelt ein Spiel von der Rechnung ab.
  function zuPruefen(sp) {
    var e = einsaetze[sp.kennung];
    if ((e && e.bezahlt) || spielEntfaellt(sp.kennung)) return false;
    return hatLuecke(sp) || !!abweichung(sp);
  }
  // Nicht jedes Spiel bekommt eine Rechnung: bar in der Halle bezahlt,
  // vom Verband ueberwiesen, gar kein Geld. Bis Fassung 318 hielt so ein
  // Spiel "Pruefen" oder "Abrechnen" fuer immer fest - abhaken ging nur
  // in den aufgeklappten Feldern, und ohne Betrag gar nicht.
  function ohneRechnungMoeglich(sp) {
    var e = einsaetze[sp.kennung];
    return new Date(sp.beginn) < new Date() && !(e && e.bezahlt) && !hatRechnung(sp);
  }
  function ohneRechnungAbhaken(sp) {
    var e = einsaetze[sp.kennung] || {};
    var wo = window.scrollY;
    // Was die App vorgeschlagen hat, gilt mit dem Haken als geprueft -
    // wie beim Schreiben einer Rechnung.
    var altB = e.bezahlt || null, altH = e.herkunft === undefined ? null : e.herkunft;
    speichereEinsatz(sp, { bezahlt: new Date().toISOString(), herkunft: null }, true);
    mitRueckgaengig(e.verguetung == null ? "Abgehakt, ohne Rechnung und ohne Betrag ✓" : "Abgehakt, ohne Rechnung ✓", function () {
      speichereEinsatz(sp, { bezahlt: altB, herkunft: altH }, true);
      rendereAbrechnung();
    });
    rendereAbrechnung();
    window.scrollTo(0, wo);
  }

  // Fassung 330: "Schritt fuer Schritt" in der Stufe Pruefen - eine Karte,
  // aufgeklappt, der Cursor im ersten leeren Feld; "Weiter" zeigt die
  // naechste, sobald diese vollstaendig ist. Uebersprungene kommen am Ende
  // wieder in die normale Liste.
  var schrittModus = false, schrittWeg = {}, schrittLetzte = null;
  function schrittLeiste(rest, aktuell) {
    return h("div", { class: "karte mg-schrittweise" }, [
      h("span", { class: "mg-schrittweise-text" }, [h("b", { text: "Schritt für Schritt" }),
        h("small", { text: rest === 1 ? "Das letzte Spiel" : "Noch " + rest + " Spiele" })]),
      h("button", { type: "button", class: "textknopf", text: "Überspringen", onclick: function () {
        schrittWeg[aktuell.kennung] = true; rendereAbrechnung(); } }),
      h("button", { type: "button", class: "mg-haupt", text: "Weiter", onclick: function () {
        schrittLetzte = aktuell.kennung; rendereAbrechnung(); } }),
      h("button", { type: "button", class: "textknopf mg-schrittweise-ende", text: "Beenden", onclick: function () {
        schrittModus = false; schrittWeg = {}; schrittLetzte = null; rendereAbrechnung(); } })
    ]);
  }
  function schrittKarteOeffnen() {
    var karte = wurzel.querySelector(".mg-eintrag[data-kennung]");
    if (!karte) return;
    if (!karte.classList.contains("offen")) { var kopf = karte.querySelector(".mg-kopf"); if (kopf) kopf.click(); }
    var leiste = wurzel.querySelector(".mg-schrittweise");
    (leiste || karte).scrollIntoView({ block: "start", behavior: "smooth" });
    var leer = [].filter.call(karte.querySelectorAll("input[type=text], input[inputmode], input[type=number]"),
      function (i) { return !i.value && i.offsetParent; })[0];
    if (leer) setTimeout(function () { leer.focus({ preventScroll: true }); }, 350);
  }
  function alleAbhaken(liste, woher) {
    var n = liste.length, summe = 0;
    liste.forEach(function (sp) { summe += betragFuer(sp, einsaetze[sp.kennung] || {}).betrag || 0; });
    if (!gefragt(alleAbhaken, this, arguments)({
      titel: n + " Spiele" + (woher ? " " + woher : "") + " abhaken?",
      zahl: summe ? euro(summe) : null,
      liste: liste.slice().sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; })
        .map(function (sp) { return datum(new Date(sp.beginn)) + " · " + sp.paarung; }),
      text: "Sie wandern nach „Bezahlt und abgehakt“. Von der App vorgeschlagene Beträge gelten damit als geprüft, "
        + "Rechnungen bleiben, wie sie sind. Einzeln zurücknehmen geht an jeder Karte mit „Doch nicht bezahlt“.",
      ja: "Alle " + n + " abhaken" })) return;
    var wann = new Date().toISOString(), wo = window.scrollY;
    var vorher = liste.map(function (sp) { var e = einsaetze[sp.kennung] || {}; return [sp, e.bezahlt || null, e.herkunft === undefined ? null : e.herkunft]; });
    liste.forEach(function (sp) { speichereEinsatz(sp, { bezahlt: wann, herkunft: null }, true); });
    mitRueckgaengig(n + " Spiele abgehakt ✓", function () {
      vorher.forEach(function (v) { speichereEinsatz(v[0], { bezahlt: v[1], herkunft: v[2] }, true); });
      rendereAbrechnung();
    });
    rendereAbrechnung();
    window.scrollTo(0, wo);
  }
  // Fassung 329: Nachfragen als Blatt von unten statt confirm(). Weil die
  // Antwort spaeter kommt, ruft gefragt() die Funktion nach dem "Ja" noch
  // einmal auf und laesst sie dann durch - so bleibt jede Stelle, wie sie
  // war:  if (!gefragt(fn, this, arguments)(text)) return;
  // Vor der Frage darf deshalb nichts stehen, was zweimal laufen nicht
  // vertraegt.
  var gefragtDurch = false;
  function gefragt(fn, self, args, nein) {
    return function (o) {
      if (gefragtDurch) { gefragtDurch = false; return true; }
      var frage = ctx && ctx.nachfrage ? ctx.nachfrage(o)
        : Promise.resolve(confirm(typeof o === "string" ? o : [o.titel, o.text].filter(Boolean).join("\n\n")));
      frage.then(function (ok) {
        if (!ok) { if (nein) nein(); return; }
        gefragtDurch = true;
        try { fn.apply(self, args || []); } finally { gefragtDurch = false; }
      });
      return false;
    };
  }
  function nichtAbgehakt(sp) {
    var e = einsaetze[sp.kennung];
    return new Date(sp.beginn) < new Date() && !(e && e.bezahlt);
  }
  function abrechnungSprung(kennung) { abrechnungZiel = kennung; nurOffene = false; nurUnbezahlt = false; schnellModus = false; }
  var schnellModus = false, nurUnbezahlt = false;
  // Beim ersten Oeffnen sucht die Seite sich die Stufe, an der etwas
  // zu tun ist. Danach gilt, was der Mensch gewaehlt hat.
  var anfangGesetzt = false;
  // Dasselbe fuer die Darstellung: zum Eintragen sind die Zeilen
  // richtig, zum Nachsehen die Karten. Sobald jemand selbst umschaltet,
  // haelt die App still.
  // Die Wahl Karten/Zeilen bleibt auf dem Geraet - bis Fassung 284 war
  // sie nach jedem Neuladen wieder weg.
  var darstellungGewaehlt = !!lokalLesen("mg_darstellung", null);
  schnellModus = lokalLesen("mg_darstellung", null) === "zeilen";
  // Die beiden Stufen, die bisher fehlten: "fertig zum Abrechnen"
  // (gepfiffen, Angaben vollstaendig, keine Rechnung) und "erledigt"
  // (Geld ist da).
  var nurOhneRechnung = false, nurErledigt = false;
  // Welche Kennungen stehen auf einer geschriebenen Rechnung? Wird
  // beim Rendern nachgetragen; null heisst "noch nicht geladen".
  var aufRechnung = null;
  function hatRechnung(sp) { return !!(aufRechnung && aufRechnung[sp.kennung]); }
  // Gepfiffen, nichts fehlt, noch keine Rechnung - hier wird man taetig.
  function zumAbrechnen(sp) {
    if (new Date(sp.beginn) >= new Date()) return false;
    // Nicht nur Luecken halten auf: ein Betrag, der von der Ordnung
    // abweicht, gehoert geklaert, bevor er das Haus verlaesst.
    if (zuPruefen(sp)) return false;
    var e = einsaetze[sp.kennung];
    if (e && e.bezahlt) return false;
    return !hatRechnung(sp);
  }
  function istErledigt(sp) {
    var e = einsaetze[sp.kennung];
    return !!(e && e.bezahlt);
  }
  // Rechnung ist geschrieben, das Geld fehlt noch. Die Stufe zwischen
  // "Abrechnen" und "Erledigt" - vorher sah man sie nirgends, weil
  // "Geld fehlt" beide zusammenfasste.
  var nurUnterwegs = false;
  function istUnterwegs(sp) { return nichtAbgehakt(sp) && hatRechnung(sp); }
  // Wartet etwas auf das Netz, soll man das sehen - nicht nur eine
  // Kurzmeldung, die nach drei Sekunden wieder weg ist.
  function warteBanner() {
    var q = warteschlange(), keys = Object.keys(q);
    if (!keys.length) return null;
    var haengt = keys.filter(function (k) { return (q[k]._versuche || 0) >= 3; });
    var knopf = h("button", { type: "button", class: "anfrage", text: "Jetzt versuchen", onclick: function () {
      knopf.disabled = true; knopf.textContent = "sende …";
      nachreichen().then(function () { rendereAbrechnung(); });
    } });
    return h("div", { class: "hinweis warteschlange" + (haengt.length ? " warn" : "") }, [
      h("p", { style: "margin:0", text: keys.length === 1
        ? "Eine Änderung wartet noch darauf, gespeichert zu werden."
        : keys.length + " Änderungen warten noch darauf, gespeichert zu werden." }),
      h("p", { class: "meta", style: "margin:0", text: haengt.length
        ? "Es klappt seit mehreren Versuchen nicht: " + (q[haengt[0]]._grund || "unbekannter Grund")
          + ". Die Eingaben bleiben gespeichert, bis es durchgeht. Hilft das nicht, melde dich einmal ab und wieder an."
        : "Sie sind auf diesem Gerät gesichert und gehen raus, sobald wieder Netz da ist." }),
      knopf]);
  }

  var streckenLaeuft = false;
  // Die erste Stufe, an der etwas haengt. Reihenfolge wie im Ablauf:
  // erst die Angaben, dann die Rechnung, dann das Geld. "Unterwegs"
  // und "Erledigt" sind zum Nachsehen da, nicht zum Arbeiten - auf
  // ihnen faengt niemand an.
  function anfangsStufeSetzen(spiele) {
    if (anfangGesetzt) return;
    if (spiele.filter(zuPruefen).length) { anfangGesetzt = true; nurOffene = true; return; }
    // Ohne Rechnungsliste laesst sich "Abrechnen" nicht beurteilen.
    // Dann noch nichts festlegen: die Liste kommt gleich nach und ruft
    // rendereAbrechnung() erneut. Wuerde hier schon anfangGesetzt
    // stehen, bliebe es fuer immer bei "Alle" - auch wenn vier Spiele
    // auf eine Rechnung warten.
    if (!aufRechnung) return;
    anfangGesetzt = true;
    if (spiele.filter(zumAbrechnen).length) nurOhneRechnung = true;
  }

  // Welche Stufe gerade gilt. "alle" und "erledigt" sind zum Nachsehen,
  // die drei anderen zum Arbeiten - und nur beim Nachsehen gehoert der
  // Saldo an den Anfang.
  function arbeitsStufe() {
    if (nurOffene) return "fehlt";
    if (nurOhneRechnung) return "abrechnen";
    if (nurUnterwegs) return "unterwegs";
    if (nurUnbezahlt) return "unbezahlt";
    if (nurErledigt) return "erledigt";
    return "alle";
  }
  var kommendOffen = false;
  function stufeZumNachsehen() {
    var st = arbeitsStufe();
    return st === "alle" || st === "erledigt";
  }
  // Ein Satz, der sagt, was in dieser Stufe ansteht, und die Summe, um
  // die es dabei geht. Nicht die der Saison - die beantwortet eine
  // andere Frage und stand bisher in jeder Stufe dieselbe.
  function alleBestaetigen(liste) {
    var vorher = liste.map(function (sp) { return [sp, Object.assign({}, (einsaetze[sp.kennung] || {}).herkunft || {})]; });
    stillSpeichern = true;
    try { liste.forEach(function (sp) { speichereEinsatz(sp, { herkunft: null }); }); } finally { stillSpeichern = false; }
    rendereAbrechnung();
    rueckgaengigAnbieten(liste.length + " Vorschläge bestätigt", function () {
      vorher.forEach(function (v) { if (Object.keys(v[1]).length) speichereEinsatz(v[0], { herkunft: v[1] }); });
      rendereAbrechnung();
    });
  }
  // Eine Leiste ueber der Navigation, acht Sekunden lang
  function rueckgaengigAnbieten(text, zurueck) {
    var alt = document.querySelector(".mg-rueckgaengig"); if (alt) alt.remove();
    var leiste = h("div", { class: "mg-rueckgaengig", role: "status" }, [h("span", { text: text + " ✓" })]);
    leiste.appendChild(h("button", { type: "button", text: "Rückgängig", onclick: function () { leiste.remove(); zurueck(); } }));
    document.body.appendChild(leiste);
    setTimeout(function () { if (leiste.isConnected) leiste.remove(); }, 8000);
  }

  // Einnahmen und Kosten je Monat eines Kalenderjahres, offene Rechnungen
  // als Punkt darueber. Ein Bild statt der Tabelle im Jahresabschluss:
  // man sieht auf einen Blick, wann gepfiffen wurde und wo Geld fehlt.
  // Version 1.92 (Beta "diagramme"): je Monat eine Zeile. Zwoelf Saeulen
  // nebeneinander haben am Handy keinen Platz fuer "1.250 €".
  function ueberblickBalken(ein, kost, offen, groesst) {
    var l = h("div", { class: "dia-monate" });
    function strich(wert, was, klasse) {
      var i = h("i"); i.style.setProperty("--anteil", (wert / groesst).toFixed(4));
      return h("span", { class: "dia-bahn " + klasse }, [i, h("span", { class: "dia-wert" }, [Math.round(wert).toLocaleString("de-DE") + " €", h("small", { text: was })])]);
    }
    ein.forEach(function (e, m) {
      if (!e && !kost[m] && !offen[m]) return;
      l.appendChild(h("div", { class: "dia-monat" }, [h("b", { text: MONATE[m].slice(0, 3) }), h("div", {}, [strich(e, "Einnahmen", "ein"),
        kost[m] ? strich(kost[m], "Kosten", "kost") : null,
        offen[m] ? h("small", { class: "dia-offen", text: Math.round(offen[m]).toLocaleString("de-DE") + " € noch offen" }) : null])]));
    });
    return l;
  }
  var ueberblickJahr = null;
  function jahresUeberblick() {
    var box = h("div", { class: "mg-ueberblick" });
    var jetzt = new Date();
    var spiele = alleSpiele().filter(function (sp) { return einsaetze[sp.kennung] && new Date(sp.beginn) < jetzt; });
    var jahre = {};
    spiele.forEach(function (sp) { jahre[String(new Date(sp.beginn).getFullYear())] = 1; });
    var liste = Object.keys(jahre).sort().reverse();
    box.appendChild(h("h4", {}, [ikone("i-balken"), " Jahresüberblick"]));
    if (!liste.length) { box.appendChild(h("p", { class: "meta", text: "Noch keine gespielten Spiele mit Beträgen." })); return box; }
    if (!ueberblickJahr || !jahre[ueberblickJahr]) ueberblickJahr = liste[0];
    var wahl = h("div", { class: "stufen mg-jahrwahl", role: "group", "aria-label": "Jahr" });
    liste.slice(0, 4).forEach(function (j) {
      wahl.appendChild(h("button", { type: "button", class: j === ueberblickJahr ? "aktiv" : "", text: j,
        onclick: function () { ueberblickJahr = j; box.replaceWith(jahresUeberblick()); } }));
    });
    box.appendChild(wahl);
    var ein = [], kost = [], offen = [], m;
    for (m = 0; m < 12; m++) { ein.push(0); kost.push(0); offen.push(0); }
    spiele.forEach(function (sp) {
      var d = new Date(sp.beginn);
      if (String(d.getFullYear()) !== ueberblickJahr) return;
      var e = einsaetze[sp.kennung];
      ein[d.getMonth()] += betragFuer(sp, e).betrag || 0;
      kost[d.getMonth()] += fahrtkosten(e) + (e.verpflegung || 0) + (e.auslagen || 0);
    });
    (rechnungListe || []).forEach(function (rg) {
      if (!rechnungOffen(rg) || String(rg.datum || "").slice(0, 4) !== ueberblickJahr) return;
      offen[new Date(rg.datum).getMonth()] += Number(rg.betrag) || 0;
    });
    var groesst = Math.max.apply(null, ein.concat(kost, [1]));
    if (fn("diagramme")) { box.appendChild(ueberblickBalken(ein, kost, offen, groesst)); } else {
    var NS = "http://www.w3.org/2000/svg", B = 340, H = 156, unten = 132, oben = 16, sp = B / 12;
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + B + " " + H); svg.setAttribute("class", "mg-diagramm"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Einnahmen und Kosten je Monat " + ueberblickJahr);
    function teil(tag, a, titel) {
      var x = document.createElementNS(NS, tag);
      Object.keys(a).forEach(function (k) { x.setAttribute(k, a[k]); });
      if (titel) { var t = document.createElementNS(NS, "title"); t.textContent = titel; x.appendChild(t); }
      svg.appendChild(x); return x;
    }
    teil("line", { x1: 0, x2: B, y1: unten, y2: unten, "class": "achse" });
    var MON = MONATE.map(function (m) { return m.slice(0, 3); });
    "JFMAMJJASOND".split("").forEach(function (b, i) {
      var x = i * sp, w = sp * 0.32;
      var he = Math.round(ein[i] / groesst * (unten - oben)), hk = Math.round(kost[i] / groesst * (unten - oben));
      if (ein[i]) teil("rect", { x: (x + sp * 0.16).toFixed(1), y: unten - he, width: w.toFixed(1), height: he, rx: 2, "class": "ein" }, MON[i] + ": " + euro(ein[i]) + " Einnahmen");
      if (kost[i]) teil("rect", { x: (x + sp * 0.52).toFixed(1), y: unten - hk, width: w.toFixed(1), height: hk, rx: 2, "class": "kost" }, MON[i] + ": " + euro(kost[i]) + " Kosten");
      if (offen[i]) teil("circle", { cx: (x + sp / 2).toFixed(1), cy: 7, r: 4, "class": "offen" }, MON[i] + ": " + euro(offen[i]) + " offen");
      var t = teil("text", { x: (x + sp / 2).toFixed(1), y: H - 6, "text-anchor": "middle", "class": "monat" });
      t.textContent = b;
    });
    box.appendChild(svg);
    box.appendChild(h("div", { class: "mg-legende" }, [h("span", { class: "ein", text: "Einnahmen" }),
      h("span", { class: "kost", text: "Kosten" }), h("span", { class: "offen", text: "offene Rechnung" })]));
    }
    var MON = MONATE.map(function (m) { return m.slice(0, 3); });
    var E = ein.reduce(function (a, b) { return a + b; }, 0), K = kost.reduce(function (a, b) { return a + b; }, 0),
        O = offen.reduce(function (a, b) { return a + b; }, 0);
    // Der beste Monat in Worten - ein Balken sagt nicht, wie viel es war
    var best = ein.indexOf(Math.max.apply(null, ein));
    box.appendChild(h("div", { class: "mg-ueberblick-zahlen" }, [
      h("div", {}, [h("small", { text: "Einnahmen" }), h("b", { text: euro(E) })]),
      h("div", {}, [h("small", { text: "Kosten" }), h("b", { text: euro(K) })]),
      h("div", {}, [h("small", { text: "Netto" }), h("b", { text: euro(E - K) })]),
      h("div", { class: O ? "warn" : "" }, [h("small", { text: "Offen" }), h("b", { text: euro(O) })])]));
    if (E) box.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: "Stärkster Monat: " + MON[best] + " mit " + euro(ein[best]) + "." }));
    return box;
  }

  // ---- Saison-Rueckblick: die Saison in Zahlen, als Bild zum Teilen
  function rueckblickDaten() {
    var jetzt = new Date();
    var spiele = saisonSpiele(gewaehlteSaison).filter(function (sp) { return new Date(sp.beginn) < jetzt; });
    var gespann = {};
    (dbArchiv || []).forEach(function (s) { gespann[echteKennung(s.kennung)] = s.besetzung || []; });
    var ich = ctx && ctx.personMit && profil ? ctx.personMit(profil.slug) : null;
    ((ich && ich.spiele) || []).forEach(function (s) { gespann[s.id || s.kennung] = s.gespann || s.besetzung || gespann[s.id]; });
    var z = { spiele: spiele.length, km: 0, geld: 0, netto: 0, kollegen: {}, hallen: {}, ligen: {} };
    spiele.forEach(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      z.km += (e.km || 0) * 2;
      z.geld += betragFuer(sp, e).betrag || 0;
      z.netto += nettoSpiel(sp, e);
      if (sp.halle) z.hallen[sp.halle] = (z.hallen[sp.halle] || 0) + 1;
      if (sp.liga) z.ligen[sp.liga] = (z.ligen[sp.liga] || 0) + 1;
      (gespann[sp.kennung] || []).forEach(function (b) {
        var n = String((b && (b.name || b)) || "").split(",")[0].trim();
        if (n && (!profil || (b.slug || "") !== profil.slug) && n !== String(profil && profil.name || "").split(",")[0].trim())
          z.kollegen[n] = (z.kollegen[n] || 0) + 1;
      });
    });
    function oben(o, n) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n).map(function (k) { return [k, o[k]]; }); }
    z.topKollegen = oben(z.kollegen, 3); z.topHallen = oben(z.hallen, 3); z.topLiga = oben(z.ligen, 1)[0];
    return z;
  }
  function saisonRueckblick() {
    var z = rueckblickDaten(), box = h("div", { class: "mg-rueckblick" });
    box.appendChild(h("h4", {}, [ikone("i-balken"), " Saison " + (gewaehlteSaison || saisonAus(new Date())) + " im Rückblick"]));
    if (!z.spiele) { box.appendChild(h("p", { class: "meta", text: "In dieser Saison ist noch kein Spiel gepfiffen." })); return box; }
    box.appendChild(h("div", { class: "mg-ueberblick-zahlen" }, [
      h("div", {}, [h("small", { text: "Spiele" }), h("b", { text: String(z.spiele) })]),
      h("div", {}, [h("small", { text: "Kilometer" }), h("b", { text: Math.round(z.km).toLocaleString("de-DE") + " km" })]),
      h("div", {}, [h("small", { text: "Vergütung" }), h("b", { text: euro(z.geld) })]),
      h("div", {}, [h("small", { text: "Netto" }), h("b", { text: euro(z.netto) })])]));
    function liste(titel, eintraege, einheit) {
      if (!eintraege.length) return null;
      return h("div", { class: "mg-rb-liste" }, [h("b", { text: titel }),
        h("ol", {}, eintraege.map(function (e) { return h("li", { text: e[0] + " · " + e[1] + " " + einheit }); }))]);
    }
    [liste("Am häufigsten mit", z.topKollegen, "×"), liste("Am häufigsten in", z.topHallen, "×")].forEach(function (x) { if (x) box.appendChild(x); });
    if (z.topLiga) box.appendChild(h("p", { class: "meta", text: "Meiste Spiele: " + z.topLiga[0] + " (" + z.topLiga[1] + ")" }));
    var teilen = h("button", { type: "button", class: "anfrage mg-rb-teilen" }, [ikone("i-teilen"), " Als Bild teilen"]);
    teilen.addEventListener("click", function () { rueckblickBild(z).then(function (b) { pdfHerunterladen(b, "Saison_" + String(gewaehlteSaison || "").replace("/", "-") + ".png"); }); });
    box.appendChild(teilen);
    return box;
  }
  function rueckblickBild(z) {
    return new Promise(function (ok) {
      var c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
      var g = c.getContext("2d"), schrift = "Manrope, system-ui, sans-serif";
      var v = g.createLinearGradient(0, 0, 1080, 1350); v.addColorStop(0, "#111418"); v.addColorStop(1, "#272e38");
      g.fillStyle = v; g.fillRect(0, 0, 1080, 1350);
      g.fillStyle = "#e30613"; g.beginPath(); g.arc(1000, 80, 190, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.font = "800 64px " + schrift; g.fillText("Meine Saison", 80, 170);
      g.font = "700 44px " + schrift; g.fillStyle = "#c9ced8"; g.fillText(String(gewaehlteSaison || saisonAus(new Date())) + " · " + ((profil && profil.name) || ""), 80, 235);
      var kacheln = [["Spiele", String(z.spiele)], ["Kilometer", Math.round(z.km).toLocaleString("de-DE")], ["Vergütung", euro(z.geld)], ["Netto", euro(z.netto)]];
      kacheln.forEach(function (k, i) {
        var x = 80 + (i % 2) * 470, y = 320 + Math.floor(i / 2) * 230;
        g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x, y, 440, 200);
        g.fillStyle = "#98a1ad"; g.font = "700 34px " + schrift; g.fillText(k[0], x + 32, y + 62);
        g.fillStyle = "#fff"; g.font = "800 68px " + schrift; g.fillText(k[1], x + 32, y + 152);
      });
      var y = 840;
      [["Am häufigsten mit", z.topKollegen], ["Am häufigsten in", z.topHallen]].forEach(function (b) {
        if (!b[1].length) return;
        g.fillStyle = "#98a1ad"; g.font = "700 34px " + schrift; g.fillText(b[0], 80, y); y += 56;
        g.fillStyle = "#fff"; g.font = "700 40px " + schrift;
        b[1].forEach(function (e) { g.fillText(e[0] + "  ·  " + e[1] + "×", 80, y); y += 54; });
        y += 30;
      });
      g.fillStyle = "#98a1ad"; g.font = "700 30px " + schrift; g.fillText("ESRW App · www.esrw.app", 80, 1290);
      c.toBlob(function (b) { ok(b); }, "image/png");
    });
  }

  // ---- Beleg zuordnen: ein Foto, die App sucht das Spiel dazu. Datum aus
  // dem Foto (EXIF), sonst das Dateidatum - die naechsten Spiele um diesen
  // Tag stehen zur Wahl, das passendste zuerst.
  function belegDatum(datei) {
    return datei.slice(0, 131072).arrayBuffer().then(function (buf) {
      var t = "", b = new Uint8Array(buf);
      for (var i = 0; i < b.length; i++) t += String.fromCharCode(b[i]);
      var m = t.match(/(20\d\d):(\d\d):(\d\d) (\d\d):(\d\d)/);
      return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date(datei.lastModified || Date.now());
    }, function () { return new Date(datei.lastModified || Date.now()); });
  }
  function belegKandidaten(wann, spiele) {
    return spiele.map(function (sp) { return [sp, Math.abs(new Date(sp.beginn) - wann)]; })
      .filter(function (x) { return x[1] < 2 * 86400000; })
      .sort(function (a, b) { return a[1] - b[1]; }).slice(0, 4).map(function (x) { return x[0]; });
  }
  function belegZuordnen() {
    var box = h("div", { class: "mg-belegzuordnen" });
    box.appendChild(h("h4", {}, [ikone("i-kamera"), " Beleg zuordnen"]));
    var stapel = fn("beleg_stapel");
    box.appendChild(h("p", { class: "meta" }, ["Foto oder PDF wählen, etwa Tankquittung oder Parkticket. Die App schlägt das Spiel vom selben Tag vor."
      + (stapel ? " Mehrere Quittungen gehen in einem Rutsch." : ""), stapel ? ctx.betaMarke("beleg_stapel") : null]));
    box.appendChild(scanSchalter());
    var wahl = h("div", { class: "mg-belegwahl" });
    var feld = h("input", { type: "file", accept: "image/*,application/pdf", class: "mg-feld" });
    var scanK = h("button", { type: "button", class: "mg-haupt mappe-scan", onclick: function () {
      scannen("Beleg scannen", stapel).then(function (f) { if (f) stapel ? ablegen(f) : gewaehlt(f); });
    } }, [ikone("i-kamera"), stapel ? " Belege scannen" : " Beleg scannen"]);
    if (stapel) feld.multiple = true;
    feld.addEventListener("change", function () {
      var alle = [].slice.call(feld.files || []); if (!alle.length) return;
      if (stapel) ablegen(alle); else gewaehlt(alle[0]);
    });
    function ablegen(dateien) {
      belegeAblegen(dateien, null, null).then(function (n) {
        feld.value = ""; leeren(wahl);
        if (n) wahl.appendChild(h("p", { class: "meta gut-text", text: n === 1 ? "Ein Beleg abgelegt ✓" : n + " Belege abgelegt ✓" }));
      });
    }
    function gewaehlt(f) {
      leeren(wahl); wahl.appendChild(skelett(1));
      belegDatum(f).then(function (wann) {
        leeren(wahl);
        var kand = belegKandidaten(wann, alleSpiele());
        wahl.appendChild(h("p", { class: "meta", text: "Aufgenommen am " + wann.toLocaleDateString("de-DE") + (kand.length ? ". Passt zu:" : ". Kein Spiel in der Nähe dieses Tages.") }));
        kand.forEach(function (sp, i) {
          var d = new Date(sp.beginn);
          var k = h("button", { type: "button", class: "rg-knopf" + (i === 0 ? " rg-haupt" : ""),
            text: d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) + " · " + sp.paarung });
          k.addEventListener("click", function () {
            k.disabled = true;
            belegHochladen(sp, f, null).then(function () { leeren(wahl); wahl.appendChild(h("p", { class: "meta gut-text", text: "Am Spiel " + sp.paarung + " abgelegt ✓" })); feld.value = ""; });
          });
          wahl.appendChild(k);
        });
      });
    }
    box.appendChild(scanK); box.appendChild(feld); box.appendChild(wahl);
    return box;
  }

  // Was in "Pruefen" fehlt, genau benannt - "Kilometer oder Verguetung"
  // liess raten, welches von beiden.
  function luckenSatz(liste) {
    var ohneB = liste.filter(function (sp) { var e = einsaetze[sp.kennung]; return !e || e.verguetung == null; }).length;
    var ohneKm = liste.filter(function (sp) { var e = einsaetze[sp.kennung]; return profil.heimat_lat != null && (!e || e.km == null); }).length;
    function spiele(n) { return n === 1 ? "einem Spiel" : n + " Spielen"; }
    if (ohneB && ohneKm) return "Bei " + spiele(ohneB) + " fehlt die Vergütung, bei " + spiele(ohneKm) + " die Kilometer.";
    if (ohneB) return "Bei " + spiele(ohneB) + " fehlt die Vergütung.";
    if (ohneKm) return "Bei " + spiele(ohneKm) + " fehlen die Kilometer.";
    return liste.length === 1 ? "Ein Spiel ist noch zu prüfen." : liste.length + " Spiele sind noch zu prüfen.";
  }
  function arbeitsKopf(liste) {
    var st = arbeitsStufe(), n = liste.length;
    if (!n) return null;
    function summeVon(xs) {
      var g = 0;
      xs.forEach(function (sp) { g += betragFuer(sp, einsaetze[sp.kennung] || {}).betrag || 0; });
      return g;
    }
    var satz = "", betrag = null, tun = null, nachTun = null;
    if (st === "fehlt") {
      // Zwei Gruende halten ein Spiel hier fest: etwas fehlt, oder der
      // Betrag passt nicht zur Ordnung. Der Satz nennt beides - sonst
      // sucht man bei einer Abweichung nach einer Luecke, die es nicht gibt.
      var ab = liste.filter(abweichung).length, luecken = n - ab;
      satz = ab && luecken
        ? luecken + (luecken === 1 ? " Spiel ohne Angaben, " : " Spiele ohne Angaben, ")
          + ab + (ab === 1 ? " Betrag weicht von der Ordnung ab." : " Beträge weichen von der Ordnung ab.")
        : ab
        ? (ab === 1 ? "Ein Betrag weicht von der Gebührenordnung ab."
                    : ab + " Beträge weichen von der Gebührenordnung ab.")
        : luckenSatz(liste);
      // Der Kasten nannte die Arbeit, aber nicht den ersten Schritt. Der
      // Knopf klappt die oberste Karte auf und setzt den Cursor ins erste
      // leere Feld - weiter geht es dann von Karte zu Karte.
      tun = ["Erstes Spiel eintragen", function () {
        var karte = wurzel.querySelector(".mg-eintrag[data-kennung]");
        if (!karte) return;
        if (!karte.classList.contains("offen")) { var kopf = karte.querySelector(".mg-kopf"); if (kopf) kopf.click(); }
        karte.scrollIntoView({ block: "start", behavior: "smooth" });
        var leer = [].filter.call(karte.querySelectorAll("input[type=text], input[inputmode], input[type=number]"),
          function (i) { return !i.value && i.offsetParent; })[0];
        if (leer) setTimeout(function () { leer.focus({ preventScroll: true }); }, 350);
      }];
    } else if (st === "abrechnen") {
      satz = n === 1 ? "Ein Spiel wartet auf seine Rechnung." : n + " Spiele warten auf ihre Rechnung.";
      betrag = summeVon(liste);
      // Je Spiel eine Rechnung: der Lauf schreibt genau das. Bis Fassung
      // 277 oeffnete der Knopf das Einzelformular fuer bis zu drei Spiele.
      tun = [n === 1 ? "Rechnung schreiben" : n + " Rechnungen schreiben",
             function () { laufListe = null; panelOeffnen("lauf", false); }];
      var vorgeschlagen = liste.filter(function (sp) { return gerechnetText(einsaetze[sp.kennung]); }).length;
      if (vorgeschlagen) nachTun = vorgeschlagen === 1
        ? "Einen Betrag hat die App vorgeschlagen. Mit der Rechnung gilt er als geprüft."
        : vorgeschlagen + " Beträge hat die App vorgeschlagen. Mit der Rechnung gelten sie als geprüft.";
    } else if (st === "unterwegs") {
      satz = n === 1 ? "Eine Rechnung ist geschrieben, das Geld fehlt noch."
                     : n + " Spiele stehen auf einer Rechnung, das Geld fehlt noch.";
      betrag = summeVon(liste);
      // Bis Fassung 316 hatte dieser Schritt keinen Knopf - wo man den
      // Eingang abhakt, stand nirgends. Abgehakt wird je Rechnung, nicht
      // je Spiel: eine Zahlung deckt alle Spiele darauf.
      tun = ["Zahlungseingang abhaken", function () { panelOeffnen("rechnungen", false); }];
    } else if (st === "unbezahlt") {
      satz = n === 1 ? "Ein Spiel ist noch nicht abgehakt." : n + " Spiele sind noch nicht abgehakt.";
      betrag = summeVon(liste);
    } else {
      return null;
    }
    var box = h("div", { class: "karte mg-arbeitskopf stufe-" + st }, [
      h("b", { text: satz }),
      betrag != null ? h("span", { class: "mg-arbeitsbetrag", text: euro(betrag) }) : null
    ].filter(Boolean));
    if (tun) box.appendChild(h("button", { type: "button", class: "mg-arbeitsknopf",
      text: tun[0], onclick: tun[1] }));
    if (nachTun) box.appendChild(h("small", { class: "meta mg-wischtipp", text: nachTun }));
    // Sammel-Bestaetigen nur, wo es etwas erledigt. In "Pruefen" fehlt
    // bei jeder Karte etwas - bestaetigen liess sie liegen. In
    // "Abrechnen" stand es als zweiter Hauptknopf unter "Rechnungen
    // schreiben", und man wusste nicht, was zuerst kommt; das Schreiben
    // bestaetigt dort jetzt selbst.
    // Fassung 327: alles in dieser Stufe auf einmal abhaken - fuer Spiele
    // ohne Rechnung (bar bezahlt, vom Verband ueberwiesen) und fuer den
    // Eingang einer Sammelzahlung. Alle bekommen dieselbe Uhrzeit; daran
    // erkennt abhaken_zuruecknehmen() (schema.sql v68) den Durchgang.
    // Fassung 368: ein Hauptknopf, alles andere leise in einer Zeile. Der
    // Absatz darunter ist weg: dass eine Karte aufgeht, sagt ihr Pfeil.
    if (st === "fehlt" && n > 1 && !schrittModus) box.appendChild(h("button", { type: "button", class: "textknopf mg-schrittweise-start",
      text: "Schritt für Schritt", onclick: function () {
        schrittModus = true; schrittWeg = {}; schrittLetzte = null; rendereAbrechnung(); } }));
    var abhakbar = liste.filter(nichtAbgehakt);
    if (abhakbar.length > 1) box.appendChild(h("button", { type: "button", class: "textknopf mg-alleabhaken",
      title: "Für bar bezahlte oder vom Verband überwiesene Spiele, ohne Rechnung",
      text: "Alle " + abhakbar.length + " abhaken", onclick: function () { alleAbhaken(abhakbar); } }));
    var vorschlaege = st === "fehlt" || st === "abrechnen" ? [] : liste.filter(function (sp) {
      return new Date(sp.beginn) < new Date() && gerechnetText(einsaetze[sp.kennung]) && !hatLuecke(sp);
    });
    if (vorschlaege.length > 1) box.appendChild(h("button", { type: "button", class: "textknopf mg-allebestaetigen",
      text: "Alle " + vorschlaege.length + " Vorschläge bestätigen", onclick: function () { alleBestaetigen(vorschlaege); } }));
    // Fassung 341: in "Abrechnen" stand an jeder Karte "Bestätigen" und
    // man tippte sie einzeln durch. Ein zweiter grosser Knopf unter
    // "Rechnungen schreiben" verwirrte (siehe oben) - deshalb ein leiser.
    if (st === "abrechnen") {
      var vorAb = liste.filter(function (sp) { return new Date(sp.beginn) < new Date() && gerechnetText(einsaetze[sp.kennung]) && !hatLuecke(sp); });
      if (vorAb.length > 1) box.appendChild(h("button", { type: "button", class: "textknopf mg-allebestaetigen-leise",
        text: "Alle " + vorAb.length + " Beträge als geprüft vermerken", onclick: function () { alleBestaetigen(vorAb); } }));
    }
    return box;
  }

  // Nach einer Eingabe stimmen die Zahlen neben der Liste nicht mehr:
  // der Chip zaehlt noch zwei Luecken, der Kopf nennt zwei Spiele. Die
  // Liste selbst bleibt stehen - sie darf nicht unter den Fingern
  // wegspringen -, also werden nur die Zahlen nachgezogen.
  // Die drei Zahlen am Weg - an genau einer Stelle gerechnet. Bis
  // Fassung 276 zaehlte stufenZahlenNachfuehren() selbst, mit eigener
  // Liste und eigenem Selektor, und lief nach dem Umbau ins Leere: die
  // Zahlen blieben nach jeder Eingabe stehen.
  function rechnungenOhneSpiele(spiele) {
    if (!aufRechnung || !rechnungListe) return [];
    var drin = {};
    (spiele || []).forEach(function (sp) { drin[sp.kennung] = 1; });
    return rechnungListe.filter(function (rg) {
      if (!rechnungOffen(rg)) return false;
      if ((rg.kennungen || []).some(function (k) { return drin[k]; })) return false;
      return !gewaehlteSaison || saisonAus(rg.datum) === gewaehlteSaison;
    });
  }
  // Gespielte Spiele ohne km, weil die Heimatadresse fehlt
  function kmFehltOhneHeimat(spiele) {
    if (!profil || profil.heimat_lat != null) return 0;
    var jetzt = new Date();
    return spiele.filter(function (sp) {
      var e = einsaetze[sp.kennung];
      return sp.halle && new Date(sp.beginn) < jetzt && !(e && e.bezahlt) && !(e && e.km != null);
    }).length;
  }
  function wegZahlen(spiele) {
    var p = spiele.filter(zuPruefen).length;
    var ab = aufRechnung ? spiele.filter(zumAbrechnen) : [];
    var summe = 0;
    ab.forEach(function (sp) { summe += betragFuer(sp, einsaetze[sp.kennung] || {}).betrag || 0; });
    // Ohne Rechnungsliste laesst sich "unterwegs" nicht beurteilen -
    // dann zaehlt, was noch nicht abgehakt ist.
    var g = aufRechnung ? spiele.filter(istUnterwegs).length : spiele.filter(nichtAbgehakt).length;
    // Rechnungen, deren Spiele hier nicht auftauchen (von Hand ausgefuellt,
    // alte Fassung): "Geld erledigt" stand da, waehrend sie offen waren.
    var extra = rechnungenOhneSpiele(spiele).length;
    return [
      p ? { t: p + (p === 1 ? " Spiel" : " Spiele"), f: false }
        : kmFehltOhneHeimat(spiele) ? { t: "km fehlen", f: false } : { t: "stimmt", f: true },
      // Solange die Liste laedt, waere "erledigt" eine Behauptung.
      { t: ab.length ? euro(summe) : (aufRechnung ? "erledigt" : "…"), f: !!aufRechnung && !ab.length },
      // "Geld ✓ erledigt" stand da, bevor ueberhaupt eine Rechnung
      // geschrieben war - neben "Abrechnen 1.665 €". Erledigt ist erst,
      // was abgehakt ist.
      g ? { t: g + " offen", f: false }
        : extra ? { t: extra + (extra === 1 ? " Rechnung" : " Rechnungen"), f: false }
        : spiele.some(function (sp) { return (einsaetze[sp.kennung] || {}).bezahlt; }) ? { t: "erledigt", f: true }
        : { t: "noch nichts", f: false }
    ];
  }

  // Fassung 352: die drei Schritte als ein Band. Jedes gespielte Spiel
  // steht in genau einem Abschnitt, in der Reihenfolge der Knoepfe
  // darueber; gruen am Ende ist das Ziel. Die Reihenfolge der Abfrage ist
  // die Rangfolge: abgehakt schlaegt alles, eine Luecke schlaegt die
  // geschriebene Rechnung (so steht das Spiel auch in der Liste).
  function wegBand(spiele, jetzt) {
    var z = { pruefen: 0, abrechnen: 0, geld: 0, erledigt: 0, gesamt: 0 };
    jetzt = jetzt || new Date();
    (spiele || []).forEach(function (sp) {
      if (new Date(sp.beginn) >= jetzt) return;
      z.gesamt++;
      if (istErledigt(sp)) z.erledigt++;
      else if (zuPruefen(sp)) z.pruefen++;
      else if (hatRechnung(sp)) z.geld++;
      else z.abrechnen++;
    });
    return z;
  }
  // Fassung 353: jedes Stueck des Bandes ist ein Knopf in seine Stufe,
  // und das Band waechst beim Oeffnen vom zuletzt gesehenen Stand zum
  // neuen - so sieht man, was seitdem weitergegangen ist. Den Stand merkt
  // sich das Geraet je Saison; nach einer Eingabe (stufenZahlenNachfuehren)
  // zeichnet dasselbe Element neu und geht von seinem eigenen Stand aus.
  // Welche Stufe ein Stueck oeffnet, legt rendereAbrechnung() an das
  // Element (_waehlen), denn nur dort stehen die Umschaltfunktionen.
  var BAND_TEILE = [["pruefen", "Prüfen"], ["abrechnen", "Abrechnen"], ["geld", "Geld"], ["erledigt", "Erledigt"]];
  function bandZeichnen(el, spiele) {
    if (!el) return;
    var z = wegBand(spiele);
    // Beta "abrechnung_ruhig": drei gruene Kacheln, gruenes Band und der Satz
    // sagen dasselbe. Ist nichts offen, bleibt der Satz (oder das Eis).
    if (el._kopf) el._kopf.classList.toggle("alles-fertig", !!(fn("abrechnung_ruhig") && aufRechnung && z.gesamt
      && z.erledigt === z.gesamt && wegZahlen(spiele).every(function (w) { return w.f; })));
    // Ohne Rechnungsliste stuende jedes Spiel unter "Abrechnen" - lieber
    // kurz nichts als eine falsche Linie.
    el.hidden = !z.gesamt || !aufRechnung;
    if (el.hidden) { leeren(el); return; }
    var merk = "mg_wegband_" + (gewaehlteSaison || "");
    var vorher = el._zuletzt || lokalLesen(merk, null) || {};
    var ruhig = bewegungAus();
    leeren(el);
    var leiste = h("div", { class: "mg-wegband-leiste", role: "group", "aria-label": "Stufen der gespielten Spiele" });
    var teile = BAND_TEILE.map(function (t) {
      var n = z[t[0]], wort = t[1] + ": " + n + (n === 1 ? " Spiel" : " Spiele");
      var k = h("button", { type: "button", class: "wb-" + t[0] + (n ? "" : " leer") + (el._aktiv === t[0] ? " aktiv" : ""),
        title: wort, "aria-label": wort + " zeigen" });
      if (!n) { k.disabled = true; k.setAttribute("aria-hidden", "true"); }
      if (el._aktiv === t[0]) k.setAttribute("aria-current", "true");
      k.addEventListener("click", function () {
        var f = el._waehlen && el._waehlen[t[0]];
        if (!f) return;
        anfangGesetzt = true; f(); rendereAbrechnung();
      });
      k.style.flexGrow = String(ruhig ? n : (Number(vorher[t[0]]) || 0));
      leiste.appendChild(k);
      return k;
    });
    // Fassung 354: der Anteil steht als Faehnchen an der Kante, an der das
    // gruene Stueck waechst - es wandert mit, wenn das Band beim Oeffnen
    // waechst. Nahe am Rand klappt es nach innen, sonst stuende es ueber.
    var anteil = Math.round(z.erledigt * 100 / z.gesamt);
    var mitFahne = z.erledigt > 0 && z.erledigt < z.gesamt;
    el.classList.toggle("mit-fahne", mitFahne);
    if (mitFahne) teile[3].appendChild(h("span", { class: "wb-fahne" + (anteil >= 85 ? " links" : anteil <= 15 ? " rechts" : ""),
      "aria-hidden": "true", text: anteil + " %" }));
    el.appendChild(leiste);
    var jetztStand = { pruefen: z.pruefen, abrechnen: z.abrechnen, geld: z.geld, erledigt: z.erledigt };
    el._zuletzt = jetztStand;
    lokalSchreiben(merk, jetztStand);
    // Zwei Frames: erst muss der alte Stand gezeichnet sein, sonst gibt
    // es keine Breite, von der aus es wachsen koennte.
    if (!ruhig) requestAnimationFrame(function () { requestAnimationFrame(function () {
      teile.forEach(function (k, i) { k.style.flexGrow = String(jetztStand[BAND_TEILE[i][0]]); });
    }); });
    // Eismaschine (Extra): ist alles erledigt, steht der Satz auf glattem
    // Eis. Gefahren wird einmal; sobald wieder etwas offen ist, darf sie
    // beim naechsten Mal erneut.
    var eisMerk = "mg_eis_" + (gewaehlteSaison || ""), alleFertig = z.erledigt === z.gesamt;
    if (!alleFertig) { if (lokalLesen(eisMerk, null)) lokalSchreiben(eisMerk, null); }
    else if (ctx && ctx.mitExtra) ctx.mitExtra("eis", function (E) {
      var satz = el.querySelector(".mg-wegband-text"), alt = el.querySelector(".eisbahn");
      if (alt) alt.remove();
      var neu = E.eis({ text: (z.gesamt === 1 ? "Das gespielte Spiel ist erledigt" : "Alle " + z.gesamt + " gespielten Spiele erledigt") + " ✓",
        schluessel: eisMerk, gefahren: !!lokalLesen(eisMerk, null), losgefahren: function () { lokalSchreiben(eisMerk, 1); } });
      if (satz) satz.remove();
      el.appendChild(neu);
    });
    if (!el.querySelector(".eisbahn")) el.appendChild(h("small", { class: "mg-wegband-text", text: alleFertig
      ? (z.gesamt === 1 ? "Das gespielte Spiel ist erledigt ✓" : "Alle " + z.gesamt + " gespielten Spiele erledigt ✓")
      : z.erledigt + " von " + z.gesamt + (z.gesamt === 1 ? " gespieltem Spiel" : " gespielten Spielen") + " erledigt" + (mitFahne ? "" : " · " + anteil + " %") }));
  }

  function stufenZahlenNachfuehren() {
    if (!inhalt || !inhalt.isConnected) return;
    var spiele = saisonSpiele(gewaehlteSaison);
    var wz = wegZahlen(spiele);
    bandZeichnen(inhalt.querySelector(".mg-wegband"), spiele);
    Array.prototype.forEach.call(inhalt.querySelectorAll(".mg-weg .mg-schritt"), function (b, i) {
      if (!wz[i]) return;
      var z = b.querySelector(".zahl"), was = b.querySelector(".was");
      if (z) zahlZeigen(z, wz[i].t, "schritt-" + (was ? was.textContent : i));
      b.classList.toggle("fertig", wz[i].f);
    });
    // Der Arbeitskopf nennt dieselbe Zahl noch einmal als Satz.
    var ak = inhalt.querySelector(".mg-arbeitskopf");
    if (!ak) return;
    var st2 = arbeitsStufe();
    var liste = st2 === "fehlt" ? spiele.filter(zuPruefen)
      : st2 === "abrechnen" ? spiele.filter(zumAbrechnen)
      : st2 === "unterwegs" ? spiele.filter(istUnterwegs)
      : st2 === "unbezahlt" ? spiele.filter(nichtAbgehakt) : [];
    var frisch = arbeitsKopf(liste);
    if (frisch) ak.parentNode.replaceChild(frisch, ak);
    else ak.remove();
  }

  function rechnungenFehlenHinweis(ziel, nochmal) {
    if (ziel.querySelector(".rechnungen-fehlen")) return;
    ziel.insertBefore(h("div", { class: "hinweis warn rechnungen-fehlen" }, [
      h("span", {}, [h("b", { text: "Deine Rechnungen ließen sich gerade nicht laden." }),
        h("small", { style: "display:block", text: "Welche Spiele schon abgerechnet sind, steht deshalb nicht da. Bitte erst neu laden, bevor du eine Rechnung schreibst." })]),
      h("button", { type: "button", class: "anfrage", text: "Neu laden", onclick: function () {
        rechnungenVergessen(); laufListe = null; (nochmal || rendereAbrechnung)();
      } })]), ziel.firstChild);
  }
  // Welche Spiele stehen schon auf einer geschriebenen Rechnung? Davon
  // haengen zwei Stufen der Ablaufleiste ab, der Geldweg und die
  // Anfangsstufe. Die Liste kommt vom Server, also steht sie beim
  // ersten Zeichnen noch nicht - danach einmal nachziehen.
  function rechnungsstandLaden() {
    if (aufRechnung) return;
    rechnungenLaden().then(function (geschrieben) {
      if (!inhalt || !inhalt.isConnected) return;
      // Keine Antwort ist nicht "keine Rechnungen": bis 2.06 standen dann
      // alle Spiele unter "Abrechnen", und zwar bis zum Neustart
      if (geschrieben && geschrieben.fehler && !geschrieben.stand) { rechnungenFehlenHinweis(inhalt); return; }
      var drin = {};
      (geschrieben || []).forEach(function (rg) {
        if (rechnungEntfallen(rg)) return;
        (rg.kennungen || []).forEach(function (k2) { drin[k2] = 1; drin[echteKennung(k2)] = 1; });
      });
      aufRechnung = drin;
      rendereAbrechnung();
    });
  }

  function rendereAbrechnung() {
    // Strecken, Rechnungen und Speichern rufen das nach, oft Sekunden
    // spaeter. Alle Reiter teilen sich den Kasten "inhalt": bis 2.06 schrieb
    // die Abrechnung sich so ueber "Info", wenn man schnell weiterging.
    if (reiter !== "abrechnung" || !inhalt) return;
    leeren(inhalt);
    if (!blattTitel(abrechnungPanel)) { blattAllein(null); ausWerkzeugen = false; }
    // Beide zeichnen sich ihre Seite selbst
    if (blattTitel(abrechnungPanel) && (abrechnungPanel === "jahresabschluss" || abrechnungPanel === "fahrtenbuch")) {
      blattAllein(abrechnungPanel);
      if (abrechnungPanel === "fahrtenbuch") zeigeFahrtenbuch(); else zeigeJahresabschluss();
      return;
    }
    if (abrechnungPanel !== "rechnungen") rgZurueck = null;
    var spiele = saisonSpiele(gewaehlteSaison);
    rechnungsstandLaden();
    // Auch hier, nicht nur nach dem Laden der Liste: kam die Liste vor dem
    // Profil, hat nachSpielBezahlen() dort noch nichts getan.
    if (rechnungListe && !rechnungListe.stand) nachSpielBezahlen(rechnungListe);
    var standHinweis = rechnungenStandHinweis();
    if (standHinweis) inhalt.appendChild(standHinweis);
    // In der Eintrage-Stufe liegen die Felder offen; sonst die Karten,
    // die mehr zeigen als drei Zahlen.
    // Frueher: in der Eintrage-Stufe die Zeilen, sonst die Karten. Seit
    // der Abweichungskasten an eintrag() haengt und schnellListe() ihn
    // nicht kennt, waeren gerade dort Zeilen blind - also Karten.
    if (!darstellungGewaehlt) schnellModus = false;
    // Auch gegen eine eigene Wahl: schnellListe() zeichnet den
    // Abweichungskasten nicht, und genau um den geht es hier. Nur fuer
    // diese Stufe - bis Fassung 284 wurde die Wahl hier ueberschrieben
    // und war in jeder anderen Stufe danach weg.
    // Erst nachsehen, was schon dasteht, dann die Luecken fuellen -
    // sonst lernt die App aus dem, was sie selbst gerade eingetragen
    // hat. Ueber alle Saisons, nicht nur die gewaehlte: die Liga von
    // vorletztem Jahr gilt weiter.
    gelerntBauen(alleSpiele());
    // Aendert der Betreiber einen Satz (Pflege -> Gebuehrensaetze) oder
    // kommt eine neue Ordnung, zogen bis Fassung 290 nur die eigenen
    // Saetze nach. Was die App selbst vorgeschlagen und niemand
    // bestaetigt hat, folgt jetzt auch dem Betreiber - einmal je Minute,
    // nicht bei jedem Neuzeichnen.
    if (Date.now() - nachgezogenAm > 60000) {
      nachgezogenAm = Date.now();
      var nz = vorschlaegeNachziehen();
      if (nz) kurzMeldung(nz + (nz === 1 ? " Betrag" : " Beträge") + " an die Gebührenordnung angepasst.", "gut");
      beginnNachziehen();
      // Auch wenn keine neue Route kommt: eine alte Luftlinie neben einer
      // laengst bekannten Strecke
      var kz = kmNachziehen(spiele);
      if (kz) kurzMeldung(kz + (kz === 1 ? " Strecke" : " Strecken") + " neu berechnet.", "gut");
    }
    automatischVorbelegen(spiele, hallenOhneRoute(spiele).length > 0);
    // Fassung 342: die Stufe erst nach dem Vorbelegen waehlen. Davor hatten
    // die Spiele noch Luecken, die Seite ging auf "Pruefen" auf - und dort
    // stand nach dem Fuellen "Alles geprueft", waehrend 955 Euro unter
    // "Abrechnen" warteten.
    anfangsStufeSetzen(spiele);
    var zeilenAnsicht = schnellModus && arbeitsStufe() !== "fehlt";
    // Die Strecken kommen nach - die Seite steht schon, waehrend der
    // Routendienst antwortet (350 ms Pause je Halle).
    if (!streckenLaeuft) {
      streckenLaeuft = true;
      streckenNachladen(spiele).then(function (neu) {
        streckenLaeuft = false;
        if (!neu || !inhalt.isConnected) return;
        var nachgetragen = 0;
        spiele.forEach(function (sp) {
          var e = einsaetze[sp.kennung];
          if (!e || e.km != null) return;
          var v = kmVorschlag(sp);
          if (v) { speichereEinsatz(sp, { km: v.km, herkunft: { km: v.art } }); nachgetragen++; }
        });
        nachgetragen += kmNachziehen(spiele);
        if (automatischVorbelegen(spiele) || nachgetragen) rendereAbrechnung();
      });
    }

    // Ein Auswahlfeld mit einer Option ist keine Auswahl - es sieht nur
    // aus wie eine, mit Rahmen und Pfeil, und kostet 44 px. Wer im
    // ersten Jahr pfeift, hat genau eine Saison.
    var saisonListe = saisonen();
    // Immer ein Auswahlfeld, auch mit nur einer Saison: als Text sah es
    // aus wie eine Ueberschrift, und niemand suchte dort die Saisonwahl.
    if (!saisonListe.length && gewaehlteSaison) saisonListe = [gewaehlteSaison];
    var saisonWahl = h("select", { class: "mg-select", "aria-label": "Saison",
        onchange: function (ev) { gewaehlteSaison = ev.target.value; saisonLaden(gewaehlteSaison).then(rendereAbrechnung); } },
      saisonListe.map(function (s) { var o = h("option", { value: s, text: (fn("abrechnung_werkzeuge") ? "" : "Saison ") + s }); if (s === gewaehlteSaison) o.selected = true; return o; }));
    // Nicht nur Luecken: auch ein Betrag, der von der Ordnung abweicht,
    // haelt ein Spiel in dieser Stufe fest.
    var offenN = spiele.filter(zuPruefen).length;
    var unbezahltN = spiele.filter(nichtAbgehakt).length;
    var chips;
    // Drei der vier Knoepfe filterten, der vierte stellte um - und warf
    // dabei den Filter weg, ohne dass das irgendwo stand. Jetzt steht
    // links, WAS man sieht, und rechts, WIE. Beides unabhaengig.
    // Die Zahl am Knopf kommt aus derselben Funktion wie die Liste
    // darunter; vorher zaehlten beide getrennt und widersprachen sich.
    // "ton" faerbt den Zaehler wie den Posten im Geldweg darueber:
    // jetzt (zu tun), warte (laeuft), fertig (durch). Alle Zaehler
    // waren rot, auch der an "Erledigt" - waehrend derselbe Posten
    // zwei Zeilen tiefer gruen leuchtete. Ohne "ton" bleibt es beim
    // roten Standard, den die Chips ausserhalb dieser Leiste tragen.
    // Die Leiste folgt dem Weg, den ein Spiel nimmt: gepfiffen,
    // Angaben pruefen, Rechnung schreiben, Geld abhaken. Vorher hiess
    // das "Luecken" und "Nicht abgehakt" - Woerter, die nur kennt, wer
    // die App gebaut hat.
    function alleAus() { nurOffene = false; nurUnbezahlt = false; nurOhneRechnung = false; nurErledigt = false; nurUnterwegs = false; }
    var abrechnenN = aufRechnung ? spiele.filter(zumAbrechnen).length : 0;
    var erledigtN = spiele.filter(istErledigt).length;
    var stufen = [
      [!nurOffene && !nurUnbezahlt && !nurOhneRechnung && !nurErledigt && !nurUnterwegs, "Alle", 0,
       "Alle Spiele der Saison", function () { alleAus(); }, true],
      [nurOffene, "Prüfen", offenN,
       "Gespielt, aber Angaben fehlen oder der Betrag weicht von der Ordnung ab",
       function () { alleAus(); nurOffene = true; }, true, "jetzt"],
      [nurOhneRechnung, "Abrechnen", abrechnenN,
       "Gespielt, Angaben vollständig, noch keine Rechnung geschrieben",
       function () { alleAus(); nurOhneRechnung = true; }, !!aufRechnung, "jetzt"],
      // Mit Rechnungsliste die zerlegte Stufe, ohne sie die alte - sonst
      // stuende eine Zahl da, die sich beim Nachladen aendert.
      [nurUnterwegs, "Unterwegs", spiele.filter(istUnterwegs).length,
       "Rechnung ist geschrieben, das Geld fehlt noch",
       function () { alleAus(); nurUnterwegs = true; }, !!aufRechnung, "warte"],
      [nurUnbezahlt, "Geld fehlt", unbezahltN,
       "Gespielt und noch nicht als bezahlt vermerkt", function () { alleAus(); nurUnbezahlt = true; }, !aufRechnung, "jetzt"],
      [nurErledigt, "Erledigt", erledigtN,
       "Bezahlt und abgehakt", function () { alleAus(); nurErledigt = true; }, true, "fertig"]
    ];
    // Eine Stufe ohne Spiele ist nichts zum Anwaehlen - sie kostet nur
    // eine zweite Zeile in der Leiste. "Alle" bleibt immer stehen, und
    // die gerade gewaehlte auch: sonst verschwindet sie unter den
    // Fingern, sobald man das letzte Spiel darin erledigt hat.
    // Ein Weg aus drei Schritten. Die Umschaltfunktionen sind dieselben
    // wie vorher - nur die sechs Chips davor sind weg. "Alle" braucht
    // keinen eigenen Knopf: die Zeile "Alle N zeigen" unter der Leiste
    // fuehrt dorthin, und sie erscheint genau dann, wenn gefiltert ist.
    // Der angezeigte Name ist nicht der Stufenname: die Stufe heisst
    // intern "Unterwegs" bzw. "Geld fehlt", am Weg steht schlicht "Geld".
    function zahlSpan(t, schluessel) { var sp = h("span", { class: "zahl" }); zahlZeigen(sp, t, schluessel); return sp; }
    function schrittKnopf(st, name, z) {
      var k = h("button", { type: "button", class: "mg-schritt" + (st[0] ? " aktiv" : ""),
        title: st[3], "data-stufe": st[1],
        onclick: function () { anfangGesetzt = true; st[4](); rendereAbrechnung(); } }, [
        h("span", { class: "was", text: name }),
        zahlSpan(z.t, "schritt-" + name)]);
      if (st[0]) k.setAttribute("aria-current", "true");
      if (z.f) k.classList.add("fertig");
      return k;
    }
    // Gerechnet in wegZahlen() - dieselbe Funktion fuehrt die Zahlen
    // nach jeder Eingabe nach.
    var wz = wegZahlen(spiele);
    // Ohne geladene Rechnungsliste schaltet der dritte Schritt auf
    // die alte Stufe "Geld fehlt".
    var geldStufe = aufRechnung ? stufen[3] : stufen[4];
    chips = h("div", { class: "mg-weg" }, [
      schrittKnopf(stufen[1], "Prüfen", wz[0]),
      schrittKnopf(stufen[2], "Abrechnen", wz[1]),
      schrittKnopf(geldStufe, "Geld", wz[2])
    ]);
    // Saison und Darstellung in eine Zeile: beide sind schmal, und der
    // Kopf hatte vier Zeilen uebereinander. Gemessen bei 375 px: 210 px
    // vorher, 158 danach - die Saisonwahl behaelt 154 px, genug fuer
    // "Saison 2026/27".
    // Das Zahnrad traegt, was man selten braucht: Wohnort, Strecke,
    // Verpflegung. Vorher lag das in einem Blatt namens
    // "Abrechnungsart" hinter "Weitere Werkzeuge" - drei Tipps tief.
    var zahnrad = h("button", { type: "button", class: "mg-zahnrad" + (abrechnungPanel === "art" ? " auf" : ""),
      title: "Einstellungen: Heimatadresse, Strecke, Verpflegung",
      "aria-label": "Einstellungen", "aria-expanded": abrechnungPanel === "art" ? "true" : "false",
      onclick: function () { panelOeffnen("art", false); } }, [ikone("i-regler")]);
    // Nachstossen von Hand: fuer neue Spiele, bei denen noch nichts
    // steht. Eingetragen wird sonst beim Oeffnen von selbst - der Knopf
    // ist fuer den Fall, dass die Strecke damals noch fehlte.
    var neuLaden = h("button", { type: "button", class: "mg-zahnrad mg-neuladen",
      title: "Kilometer und Vergütung für Spiele eintragen, bei denen noch nichts steht",
      "aria-label": "Kilometer und Vergütung aktualisieren" }, [ikone("i-neuladen")]);
    neuLaden.addEventListener("click", function () {
      neuLaden.disabled = true; neuLaden.classList.add("laeuft");
      fehlendesNachtragen(spiele).then(function () { rendereAbrechnung(); },
        function (e) { meldung("Aktualisieren fehlgeschlagen: " + fehlerText(e), "warn"); rendereAbrechnung(); });
    });
    // Der Kopf steht vor dem Band fest: bandZeichnen() schaltet an ihm um
    var kopf = h("div", { class: "mg-abrechnung-kopf" });
    var band = h("div", { class: "mg-wegband" });
    band._kopf = kopf;
    band._waehlen = { pruefen: stufen[1][4], abrechnen: stufen[2][4], geld: geldStufe[4], erledigt: stufen[5][4] };
    band._aktiv = stufen[1][0] ? "pruefen" : stufen[2][0] ? "abrechnen" : geldStufe[0] ? "geld" : stufen[5][0] ? "erledigt" : null;
    bandZeichnen(band, spiele);
    // Version 1.91: was der Neuladen-Knopf tat, steht jetzt bei den
    // Werkzeugen. Beim Oeffnen traegt die App es ohnehin selbst ein.
    var werkzeugKnopf = fn("abrechnung_werkzeuge") ? h("button", { type: "button", class: "mg-werkzeugknopf",
      title: "Belege, Nachträge, Steuer und Ausfuhr", "aria-label": "Werkzeuge", onclick: function () { werkzeugAuf("alle"); } },
      [ikone("i-werkzeug"), h("span", { text: "Werkzeuge" })]) : null;
    [h("div", { class: "mg-kopfzeile" }, [saisonWahl, werkzeugKnopf || neuLaden, zahnrad]), chips, band].forEach(function (x) { kopf.appendChild(x); });
    inhalt.appendChild(kopf);
    // Fassung 341: was die drei Schritte bedeuten, einmal in je einem Satz.
    // Danach weiss man es; die Erklaerung steht auch im title der Knoepfe.
    if (!(ctx && ctx.lesen && ctx.lesen("weg-erklaert")) && !kopf.classList.contains("alles-fertig")) {
      var erkl = h("details", { class: "falt-gruppe falt mg-weg-erklaerung" }, [
        h("summary", { class: "falt-kopf" }, [h("b", { text: "Was bedeuten die drei Schritte?" })]),
        h("p", {}, [h("b", { text: "Prüfen: " }), "Die App rechnet Betrag und Kilometer vor, du schaust drüber."]),
        h("p", {}, [h("b", { text: "Abrechnen: " }), "Für geprüfte Spiele die Rechnung an den Verein schreiben."]),
        h("p", {}, [h("b", { text: "Geld: " }), autoBezahltAn()
          ? "Nach dem Spiel gilt die Rechnung als bezahlt. Fehlt das Geld noch, an der Rechnung „Zurückstellen“."
          : "Die Rechnung ist raus. Abhaken, sobald das Geld da ist."]),
        h("button", { type: "button", class: "textknopf", text: "Verstanden", onclick: function () {
          if (ctx && ctx.schreiben) ctx.schreiben("weg-erklaert", "1");
          erkl.remove();
        } })]);
      inhalt.appendChild(erkl);
    }
    // Das Archiv ist kein Schritt - Nachsehen ist kein Arbeiten.
    // Deshalb liegt es als ruhige Zeile daneben, nicht in der Leiste.
    var archivN = spiele.filter(istErledigt).length;
    // Daneben die Rechnungen: bis Fassung 293 lagen sie in "Rechnung
    // schreiben" unter einem Aufklapper - wer eine alte suchte, fand sie
    // nicht, und an "Geld" stand "erledigt", waehrend welche offen waren.
    var rgAlle = rechnungListe || [], rgOffen = rechnungenOffenSumme(rgAlle);
    // Seit 2.24 zwei Links in einer Zeile unter dem Band, keine Kacheln: der
    // Kopf war hoeher als das erste Spiel darunter.
    kopf.appendChild(h("div", { class: "mg-ablage" }, [
      h("button", { type: "button", class: "mg-archivzeile" + (nurErledigt ? " aktiv" : ""),
        title: "Bezahlte Spiele dieser Saison",
        onclick: function () { anfangGesetzt = true; alleAus(); nurErledigt = true; rendereAbrechnung(); } }, [
        h("span", {}, [h("b", { text: "Archiv" }), h("small", { text: archivN
          ? archivN + " bezahlt" : "noch leer" })]),
        h("small", { "aria-hidden": "true", text: "›" })]),
      h("button", { type: "button", class: "mg-archivzeile mg-rgkachel" + (abrechnungPanel === "rechnungen" ? " aktiv" : "")
          + (rgOffen.zeilen.length ? " hat-offene" : ""),
        title: "Alle geschriebenen Rechnungen: laden, abhaken, als ZIP",
        onclick: function () { panelOeffnen("rechnungen", false); } }, [
        h("span", {}, [h("b", { text: "Rechnungen" }), h("small", { text: rechnungListe === null ? "…"
          : !rgAlle.length ? "noch keine"
          : rgOffen.zeilen.length ? rgOffen.zeilen.length + " offen · " + euro(rgOffen.summe)
          : rgAlle.length + (rgAlle.some(rechnungEntfallen) ? " · nichts offen" : " · alle bezahlt") })]),
        h("small", { "aria-hidden": "true", text: "›" })])]));
    var wartet = warteBanner();
    if (wartet) inhalt.appendChild(wartet);
    var andereHalle = kmHalleKarte(spiele); if (andereHalle) inhalt.appendChild(andereHalle);
    // In der Stufe "Geld" geht es um Rechnungen, nicht um Spiele: hier
    // stehen sie mit "Bezahlt" daneben. Die Spiele darauf folgen darunter.
    if ((nurUnterwegs || nurUnbezahlt) && rechnungListe && !abrechnungPanel) {
      var offeneRg = rechnungListe.filter(rechnungOffen)
        .sort(function (x, y) { return (x.datum || "") < (y.datum || "") ? -1 : 1; });
      if (offeneRg.length) {
        var rgk = h("div", { class: "karte rg-karte rg-offenblock" }, [
          h("p", { class: "listen-kopf", text: "Offene Rechnungen" }),
          h("p", { class: "meta", style: "margin:0 0 4px", text: "Ist das Geld da, tippe „Bezahlt“. Die Spiele darauf wandern ins Archiv." })]);
        offeneRg.forEach(function (rg) { rgk.appendChild(rechnungVerlaufZeile(rg)); });
        inhalt.appendChild(rgk);
      }
    }

    // Was fehlt, und ein Knopf, der es holt - oben, nicht drei Tipps
    // tief in "Weitere". Fehlt der Startpunkt, fragt der Knopf zuerst
    // danach: ohne ihn rechnet die App keine Kilometer, und das war an
    // der Liste nicht zu sehen. Die Karte steht nur da, wenn wirklich
    // etwas offen ist.
    var fuellen = allesFuellenZeile(spiele);
    if (fuellen) inhalt.appendChild(fuellen);
    // Hat sich ein Satz der Ordnung geaendert, steht es hier einmal -
    // vor der Liste, weil sich danach Betraege anders pruefen.
    var ordnungNeu = ordnungNeuZeile();
    if (ordnungNeu) inhalt.appendChild(ordnungNeu);

    // Saldo und Geldweg beantworten "wie steht es insgesamt" - eine
    // Frage zum Nachsehen. In den Arbeitsstufen standen sie bisher
    // ebenfalls und kosteten dort 197 px vor dem ersten Spiel.
    if (stufeZumNachsehen()) inhalt.appendChild(h("div", { class: "mg-summenblock" }));

    // "Fehlendes nachtragen" stand bis Fassung 280 hier unter den
    // Werkzeugen - jetzt ist es der Knopf neben der Saison.
    // Eine Leiste, ein Panel: Steuerjahre, Abrechnungsart, Werkzeuge, Spiel eintragen, Regeln
    var panelInhalt = {
      detail: function () { return summenDetails(); },
      rechnungen: function () { return rechnungArchivRendern(h("div", {})); },
      ueberblick: function () { return jahresUeberblick(); },
      mappe: function () { return mappePanel(); },
      rueckblick: function () { return saisonRueckblick(); },
      beleg: function () { return belegZuordnen(); },
      art: function () { return abrechnungEinstellungen(spiele); },
      werkzeuge: function () {
        return h("div", {}, [
          h("p", { class: "meta", style: "margin:0 0 8px", text: "Unterlagen für die Steuer und die Ausfuhr." }),
          h("div", { class: "zweit" }, [
            h("button", { type: "button", text: "Jahresabschluss für die Steuer", title: "Alle Beträge eines Steuerjahres auf einem Blatt", onclick: function () { zeigeJahresabschluss(); } }),
            h("button", { type: "button", text: "Fahrtenbuch für die Steuer", title: "Jahresblatt und CSV je Steuerjahr", onclick: function () { zeigeFahrtenbuch(); } }),
            h("button", { type: "button", text: "CSV der Saison", onclick: function () { csvExport(spiele); } }),
            h("button", { type: "button", text: "Drucken", onclick: function () { window.print(); } })])]);
      },
      eintragen: function () { return spielEintragenFormular(function () { abrechnungPanel = null; rendereAbrechnung(); }); },
      pruefen: function () { return pruefPanel(spiele); },
      regeln: rechenRegeln
    };
    var leiste = h("div", { class: "mg-leiste" });
    panelInhalt.kalender = function () { return abrechnungKalender(spiele); };
    // Fassung 328: alles Gespielte auf einmal als bezahlt - fuer die
    // gewaehlte Saison oder ueber alle Saisons. Wer die App spaet in
    // Betrieb nimmt, hat sonst Dutzende alte Spiele einzeln abzuhaken.
    panelInhalt.abhaken = function () {
      var saisonOffen = spiele.filter(nichtAbgehakt), alleOffen = alleSpiele().filter(nichtAbgehakt);
      var box = h("div", {}, [h("p", { class: "meta", style: "margin:0 0 8px", text:
        "Markiert jedes schon gespielte Spiel, das noch nicht abgehakt ist, als bezahlt, mit oder ohne Rechnung. "
        + "Kommende Spiele bleiben, wie sie sind. Einzeln zurücknehmen geht an der Karte mit „Doch nicht bezahlt“." })]);
      if (!alleOffen.length) { box.appendChild(h("p", { class: "leer", style: "margin:0", text: "Alles Gespielte ist schon abgehakt ✓" })); return box; }
      var reihe = h("div", { class: "zweit" });
      if (saisonOffen.length) reihe.appendChild(h("button", { type: "button", class: "mg-haupt",
        text: "Saison " + gewaehlteSaison + ": " + saisonOffen.length + " abhaken",
        onclick: function () { alleAbhaken(saisonOffen, "der Saison " + gewaehlteSaison); } }));
      if (alleOffen.length > saisonOffen.length) reihe.appendChild(h("button", { type: "button", class: saisonOffen.length ? "mg-neben" : "mg-haupt",
        text: "Alle Saisons: " + alleOffen.length + " abhaken",
        onclick: function () { alleAbhaken(alleOffen, "aus allen Saisons"); } }));
      box.appendChild(reihe);
      return box;
    };
    // Version 1.91: neun Zeilen statt zwoelf Knoepfen auf zwei Ebenen. Der
    // Kalender zeigte dasselbe wie die Liste nach Monaten, der Rueckblick
    // steht unter Statistik, "Wie die App rechnet" in den Einstellungen.
    panelInhalt.alle = function () {
      var offen = alleSpiele().filter(nichtAbgehakt).length, box = h("div", { class: "mg-werkzeuge" });
      var marke = ctx.betaMarke("abrechnung_werkzeuge");
      if (marke) box.appendChild(h("p", { class: "meta" }, [marke]));
      function zeile(titel, unter, wert, tun) {
        return h("button", { type: "button", class: "falt-kopf", onclick: tun },
          [h("b", { class: "mit-unter" }, [titel, h("small", { text: unter })]), h("span", { class: "falt-wert", text: wert || "" })]);
      }
      function auf(name) { return function () { werkzeugAuf(name); }; }
      [["Eintragen", [
        zeile("Beleg zuordnen", "Scannen oder Datei wählen, die App sucht das Spiel dazu", "", auf("beleg")),
        zeile("Spiel nachtragen", "Was nicht auf esrw.de steht, nur für dich", "", auf("eintragen")),
        zeile("Kilometer und Beträge ergänzen", "Für Spiele, bei denen noch nichts steht", "", function () {
          var k = this, w = k.querySelector(".falt-wert"); k.disabled = true; w.textContent = "läuft …";
          if (ctx.nutzen) ctx.nutzen("w_ergaenzen");
          fehlendesNachtragen(spiele).then(function () { k.disabled = false; w.textContent = "fertig"; },
            function (e) { k.disabled = false; w.textContent = ""; meldung("Ergänzen fehlgeschlagen: " + fehlerText(e), "warn"); });
        }),
        offen ? zeile("Spiele abhaken", "Alles Gespielte auf einmal als bezahlt", String(offen), auf("abhaken")) : null]],
      ["Für die Steuer", [
        zeile("Jahresabschluss", "Einnahmen, Kosten und Netto eines Jahres als PDF", "", auf("jahresabschluss")),
        zeile("Fahrtenbuch", "Jede Fahrt mit Kilometern, als PDF mit Karten", "", auf("fahrtenbuch")),
        fn("jahresmappe") ? zeile("Jahresmappe", "Alles davon und die Belege in einer Datei, ohne Gewähr", "", auf("mappe")) : null,
        zeile("Tabelle der Saison", "Als CSV für Excel oder Numbers", "", function () { if (ctx.nutzen) ctx.nutzen("w_csv"); csvExport(spiele); })]],
      ["Ansehen", [
        zeile("Jahresüberblick", "Einnahmen und Kosten je Monat", "", auf("ueberblick"))]]
      ].forEach(function (g) {
        box.appendChild(h("p", { class: "falt-titel", text: g[0] }));
        box.appendChild(h("div", { class: "falt-gruppe" }, g[1].filter(Boolean)));
      });
      return box;
    };
    panelInhalt.rechnung = rechnungPanel;
    panelInhalt.lauf = rechnungLaufPanel;
    // Sieben Knoepfe nebeneinander hat niemand gelesen: vorne steht, was
    // staendig gebraucht wird, der Rest liegt unter "Weitere".
    // "Rechnung schreiben" steht hier seit Fassung 165 wieder: in Fassung
    // 153 war sie nur noch ueber die Auswahlleiste zu erreichen, und die
    // erscheint erst, wenn man ein Spiel lange antippt. Wer das nicht
    // weiss, fand die Rechnung nicht mehr. Ueber die Auswahl geht sie
    // weiterhin - das ist der schnelle Weg, nicht der einzige.
    // "Abrechnungsart" sagt nicht, dass dort der Kilometersatz steht,
    // "Werkzeuge" nicht, dass es um Fahrtenbuch und CSV geht.
    // Bis Fassung 280 standen hier auch "Geschriebene Rechnungen" (jede
    // Karte laedt ihre Rechnung selbst, die Rechnung verweist auf die
    // Liste), "Rechnungslauf" (steht im Arbeitskopf der Stufe
    // "Abrechnen") und "Eigene Betraege je Liga" (jetzt die Gebuehren-
    // ordnung in den Einstellungen). Die Blaetter gibt es weiter.
    var WEITERE = [["ueberblick", "Jahresüberblick"], ["rueckblick", "Saison-Rückblick"], ["beleg", "Beleg zuordnen"], ["kalender", "Kalender"],
      ["werkzeuge", "Jahresabschluss, Fahrtenbuch, Export"], ["eintragen", "+ Spiel nachtragen"],
      ["abhaken", "Gespielte als bezahlt markieren"], ["regeln", "Wie die App rechnet"]];
    // Im alten Design steht "Rechnung" in der Knopfreihe darueber - dort
    // waere sie hier doppelt. Im neuen gibt es die Reihe nicht mehr: seit
    // Fassung 153 fuehrte nur noch die Auswahlleiste hin, und die
    // erscheint erst, wenn man ein Spiel lange antippt. Wer das nicht
    // weiss, fand die Rechnung nicht mehr.
    // Der Lauf steht neben der einzelnen Rechnung: wer eine schreiben
    // will, findet dort auch den Weg, alle zu schreiben. Im alten Design
    // steht "Rechnung" in der Knopfreihe, der Lauf nur hier.
    // "Rechnung schreiben" hat jetzt einen eigenen Knopf am Listenende -
    // hier waere sie doppelt. Der Lauf bleibt: alle auf einmal zu
    // schreiben ist wirklich seltener.
    if (!einfach()) WEITERE.unshift(["detail", "Steuerjahre"]);
    if (fn("jahresmappe")) WEITERE.splice(5, 0, ["mappe", "Jahresmappe"]);
    else if (abrechnungPanel === "mappe") abrechnungPanel = null;
    panelInhalt.weiteres = function () {
      return h("div", { class: "mg-form" }, [
        h("p", { class: "meta", style: "margin:0 0 8px", text: "Seltener gebraucht, einmal antippen:" })
      ].concat(WEITERE.map(function (p) {
        return h("button", { type: "button", class: "mg-neben", style: "width:100%;text-align:left",
          text: p[1], onclick: function () { abrechnungPanel = p[0]; panelUnten = !BLATT_ALLEIN[p[0]]; rendereAbrechnung(); } });
      })));
    };
    // Ein Blatt oeffnet sich dort, wo man getippt hat. Die Menuepunkte aus
    // "Weitere" werden unten getippt - ihr Blatt gehoert also auch unten
    // hin, sonst springt die Antwort aus dem Bild. "Steuerjahre" nicht: das
    // kommt vom Saldo-Kopf oben.
    // "Steuerjahre" kommt vom Saldo-Kopf oben, und die Rechnung ist ein
    // langes Formular - beide gehoeren nach oben, auch wenn sie im Menue
    // am Listenende stehen. Am Fuss der Liste geoeffnet waere die Rechnung
    // nur noch mit Scrollen zu ueberblicken.
    var unten = !!abrechnungPanel && panelUnten
      && (abrechnungPanel === "weiteres"
        || WEITERE.filter(function (w) { return w[0] === abrechnungPanel; }).length > 0);
    if (abrechnungPanel && panelInhalt[abrechnungPanel] && !unten) {
      var panel = h("div", { class: "melde karte mg-panel" }, [panelInhalt[abrechnungPanel]()]);
      // Frueher schloss ein Knopf in einer Reihe ueber der Liste das
      // Blatt wieder. Den gibt es nicht mehr - also traegt das Blatt
      // sein Kreuz selbst, sonst bleibt es offen stehen.
      panel.insertBefore(h("button", { type: "button", class: "mg-blatt-zu",
        "aria-label": "Schließen", title: "Schließen", text: "×",
        onclick: function () { abrechnungPanel = null; rendereAbrechnung(); } }), panel.firstChild);
      // Fassung 368: eine Rechnung schreibt man auf einer Seite fuer sich.
      // Ueber dem Formular standen Saison, drei Schritte und Ablage,
      // darunter noch einmal alle Spiele.
      if (blattTitel(abrechnungPanel)) {
        leeren(inhalt); inhalt.appendChild(panel); blattAllein(abrechnungPanel);
        return;
      }
      inhalt.appendChild(panel);
    }
    // Die Zeile am Listenende - in beiden Darstellungen, Karten wie Zeilen.
    function weitereAnhaengen() {
      // Der Weg zur ganzen Saison stand bis Fassung 367 mit Zahlen im
      // Kasten oben. Gesucht wird er, wenn die Liste zu Ende ist.
      if (ak && liste.length < spiele.length) inhalt.appendChild(h("button", { type: "button", class: "textknopf mg-allezeigen",
        text: "Alle Spiele der Saison zeigen ›", onclick: function () { anfangGesetzt = true; alleAus(); rendereAbrechnung(); window.scrollTo(0, 0); } }));
      // Der Abschluss des Vorgangs steht da, wo man nach dem Durchgehen
      // der Liste ankommt - und nicht unter "Seltener gebraucht".
      inhalt.appendChild(h("button", { type: "button",
        class: "mg-rechnung-zeile" + (abrechnungPanel === "rechnung" ? " auf" : ""),
        title: "Gebührenabrechnung als PDF, für bis zu drei Spiele eines Vereins an einem Tag",
        text: "Rechnung schreiben",
        onclick: function () { panelOeffnen("rechnung", true); } }));
      if (!fn("abrechnung_werkzeuge")) inhalt.appendChild(h("button", { type: "button", class: "mg-weitere-zeile" + (unten ? " auf" : ""),
        title: "Kalender, Jahresabschluss, Spiel eintragen",
        text: "Weitere Werkzeuge",
        onclick: function () { panelOeffnen("weiteres", true); } }));
      if (unten) inhalt.appendChild(h("div", { class: "melde karte mg-panel" }, [panelInhalt[abrechnungPanel]()]));
    }

    // Erst filtern, dann entscheiden, wie es aussieht. Vorher sprang die
    // Schnellansicht vor den Filter und zeigte immer alles.
    var liste = spiele;
    if (nurUnbezahlt) liste = spiele.filter(nichtAbgehakt);
    else if (nurOffene) liste = spiele.filter(zuPruefen);
    else if (nurOhneRechnung) liste = spiele.filter(zumAbrechnen);
    else if (nurUnterwegs) liste = spiele.filter(istUnterwegs);
    else if (nurErledigt) liste = spiele.filter(istErledigt);

    // Die Seite oeffnet auf der Stufe, an der etwas zu tun ist - dann
    // steht hier nicht die ganze Saison. Wer das nicht weiss, haelt
    // acht Spiele fuer alle. Also: was man sieht, wovon, und zurueck.
    // In den Arbeitsstufen steht der Weg zurueck im Arbeitskopf; die
    // eigene Zeile bleibt nur, wo es keinen gibt (Archiv).
    var ak = arbeitsKopf(liste);
    if (liste.length !== spiele.length && !ak) {
      var zurueck = h("button", { type: "button", class: "textknopf",
        text: "Alle " + spiele.length + " zeigen",
        onclick: function () {
          anfangGesetzt = true;
          nurOffene = false; nurUnbezahlt = false; nurOhneRechnung = false;
          nurUnterwegs = false; nurErledigt = false;
          rendereAbrechnung();
        } });
      inhalt.appendChild(h("div", { class: "meta mg-auswahlhinweis" }, [
        h("span", { text: liste.length + " von " + spiele.length
          + (spiele.length === 1 ? " Spiel" : " Spielen") }), zurueck]));
    }

    // In den Arbeitsstufen steht hier, was ansteht - an der Stelle, an
    // der sonst der Saldo stuende.
    if (ak) inhalt.appendChild(ak);

    // Schritt fuer Schritt: nur die erste offene Karte, aufgeklappt
    if (schrittModus) {
      var offenSchritt = nurOffene ? liste.filter(function (sp) { return !schrittWeg[sp.kennung]; }) : [];
      if (!offenSchritt.length) {
        var uebrig = Object.keys(schrittWeg).length;
        schrittModus = false; schrittWeg = {}; schrittLetzte = null;
        // Der Arbeitskopf oben entstand noch im Schritt-Modus - einmal neu
        setTimeout(rendereAbrechnung, 0);
        if (nurOffene) kurzMeldung(uebrig ? "Fertig. " + uebrig + (uebrig === 1 ? " übersprungenes Spiel steht" : " übersprungene Spiele stehen") + " wieder in der Liste." : "Alles geprüft ✓", "gut");
      } else {
        if (schrittLetzte && offenSchritt[0].kennung === schrittLetzte) kurzMeldung("Hier fehlt noch etwas. Eintragen oder überspringen.", "warn");
        schrittLetzte = null;
        liste = [offenSchritt[0]];
        inhalt.appendChild(schrittLeiste(offenSchritt.length, offenSchritt[0]));
        setTimeout(schrittKarteOeffnen, 0);
      }
    }

    if (zeilenAnsicht && !schrittModus) {
      inhalt.appendChild(schnellListe(liste));
      weitereAnhaengen();
      aktualisiereSummen();
      return;
    }
    // Nach dem Speichern eines privaten Spiels die Liste neu laden
    if (!spiele.length) inhalt.appendChild(leerBild("i-euro", ["Keine Spiele in dieser Saison. ", h("button", { type: "button", class: "anfrage leer-aktion", text: "+ Spiel selbst eintragen", onclick: function () { abrechnungPanel = "eintragen"; rendereAbrechnung(); } })]));
    // Die Meldung gehoert zur gewaehlten Stufe. "Alle Spiele
    // vollstaendig erfasst" stand auch unter "Erledigt", wo es
    // bedeutet haette: nichts ist bezahlt.
    // Stehen in "Geld" offene Rechnungen ohne Spiele, ist "keine Spiele"
    // nur verwirrend - die Arbeit steht ja schon darueber.
    else if (!liste.length && !((nurUnterwegs || nurUnbezahlt) && inhalt.querySelector(".rg-offenblock"))) {
      inhalt.appendChild(h("p", { class: "leer", text:
      nurOffene ? (kmFehltOhneHeimat(spiele) ? "Beträge wie in der Ordnung ✓ Es fehlen nur noch die Kilometer: dafür oben die Heimatadresse eintragen."
        : "Alles geprüft: Angaben vollständig, Beträge wie in der Ordnung ✓")
      : nurOhneRechnung ? "Für alle gespielten Spiele ist eine Rechnung geschrieben ✓"
      : nurUnbezahlt ? "Alles abgehakt, das Geld ist da ✓"
      // Fassung 342: "Geld" fehlte hier und sagte "Keine Spiele in dieser Auswahl"
      : nurUnterwegs ? (spiele.some(istErledigt) ? "Alles abgehakt, das Geld ist da ✓"
        : "Noch keine Rechnung unterwegs. Sobald eine geschrieben ist, wartest du hier aufs Geld.")
      : nurErledigt ? "Noch nichts abgehakt. Sobald Geld ankommt, hakst du das Spiel ab."
      : "Keine Spiele in dieser Auswahl." }));
      // Fassung 342: "Alles geprueft" - und dann? Der naechste Schritt als Knopf.
      var weiterAb = (nurOffene || nurUnterwegs) && aufRechnung ? spiele.filter(zumAbrechnen).length : 0;
      if (weiterAb) inhalt.appendChild(h("button", { type: "button", class: "mg-neben mg-weiter-stufe",
        text: (nurOffene ? "Weiter zu „Abrechnen“: " : "Zu „Abrechnen“: ") + weiterAb + (weiterAb === 1 ? " Spiel wartet ›" : " Spiele warten ›"),
        onclick: function () { anfangGesetzt = true; nurOffene = false; nurOhneRechnung = true; rendereAbrechnung(); window.scrollTo(0, 0); } }));
    }

    // Version 1.90 (Beta "abrechnung_kommend"): an kommenden Spielen ist noch
    // nichts zu tun, in "Alle Spiele" lagen sie ueber allen gespielten
    var jetztAbr = new Date(), kommende = [], imKasten = null, kasten = inhalt;
    function istKommend(sp) { return new Date(sp.beginn) > jetztAbr; }
    if (fn("abrechnung_kommend") && stufeZumNachsehen() && !auswahlModus) {
      kommende = liste.filter(istKommend);
      if (kommende.length === liste.length) kommende = [];
    }
    if (kommende.length) {
      kommende.sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      imKasten = h("div", { class: "falt-inhalt" });
      var kd = h("details", { class: "falt" }, [h("summary", { class: "falt-kopf" }, [h("b", {}, ["Kommende Spiele", ctx.betaMarke("abrechnung_kommend")]),
        h("span", { class: "falt-wert", text: String(kommende.length) })]), imKasten]);
      kd.open = kommendOffen || kommende.some(function (sp) { return sp.kennung === abrechnungZiel; });
      kd.addEventListener("toggle", function () { kommendOffen = kd.open; });
      inhalt.appendChild(h("div", { class: "falt-gruppe mg-kommende" }, [kd]));
      liste = kommende.concat(liste.filter(function (sp) { return !istKommend(sp); }));
    }

    // Nach Monat gruppiert: Anzahl, Summe, fehlende Betraege
    var monat = null, gruppe = null;
    liste.forEach(function (sp) {
      // Der laufende Monat steht zweimal: einmal im Kasten, einmal darunter
      var wohin = imKasten && istKommend(sp) ? imKasten : inhalt;
      if (wohin !== kasten) { kasten = wohin; monat = null; }
      var d = new Date(sp.beginn), m = d.getFullYear() + "-" + d.getMonth();
      if (m !== monat) {
        monat = m;
        // Fassung 342: In "Pruefen" stand "5 Spiele · 650 Euro" ueber zwei
        // Karten. In den Arbeitsstufen zaehlt der Kopf, was darunter steht;
        // zum Nachsehen weiter der ganze Monat.
        var imMonat = (stufeZumNachsehen() ? spiele : liste).filter(function (x) { var y = new Date(x.beginn); return y.getFullYear() + "-" + y.getMonth() === m && (!imKasten || istKommend(x) === (wohin === imKasten)); });
        var summeMonat = 0, fehlt = 0; imMonat.forEach(function (x) { var e = einsaetze[x.kennung]; summeMonat += e ? (betragFuer(x, e).betrag || 0) : 0; if (new Date(x.beginn) < new Date() && (!e || e.verguetung == null)) fehlt++; });
        var kopf = h("div", { class: "mg-monat" }, [h("span", {}, [h("b", { text: MONATE[d.getMonth()] + " " + d.getFullYear() }),
          // "0,00 EUR" klingt nach einem Monat ohne Geld - gemeint ist
          // ein Monat ohne Eintrag. Dann sagt es nur, was fehlt.
          h("small", { text: imMonat.length + (imMonat.length === 1 ? " Spiel" : " Spiele")
            + (summeMonat > 0 ? " · " + euro(summeMonat) : "")
            + (fehlt ? " · " + fehlt + " ohne Betrag" : "") })])]);
        var rechts = h("span", { class: "mg-monat-aktion" });
        kopf.appendChild(rechts);
        wohin.appendChild(kopf);
        // Die Karten eines Monats in einem Behaelter - auf breiten
        // Bildschirmen stehen sie zweispaltig (Fassung 325)
        gruppe = h("div", { class: "mg-monatsgruppe" });
        wohin.appendChild(gruppe);
      }
      gruppe.appendChild(eintrag(sp));
    });

    weitereAnhaengen();
    aktualisiereSummen();
    auswahlLeiste();
    if (abrechnungZiel) {
      var zielZeile = inhalt.querySelector('[data-kennung="' + abrechnungZiel.replace(/"/g, "") + '"]');
      // "Zurueck zum Spiel" oeffnet nichts, es zeigt nur, wo man war.
      var nurZeigen = zielLeise;
      abrechnungZiel = null; zielLeise = false;
      if (zielZeile) {
        if (nurZeigen) zielZeile.classList.add("rg-zurueck-ziel");
        else { zielZeile.classList.add("offen"); zielZeile.querySelector(".mg-details").classList.remove("versteckt"); }
        setTimeout(function () { zielZeile.scrollIntoView({ block: "center", behavior: bewegungAus() ? "auto" : "smooth" }); }, 150);
      }
    }
  }

  // ---- Belege (Storage-Bucket "belege", Ordner je Nutzer)

  // Fotos vor dem Upload verkleinern (max. 1600 px, JPEG) - spart Speicher und Zeit.
  //
  // Hiess bis Fassung 171 "bildVerkleinern" - genau wie die Funktion fuer
  // das Profilbild weiter unten. Zwei Funktionsdeklarationen gleichen
  // Namens im selben Gueltigkeitsbereich: die letzte gewinnt, die erste
  // ist still weg. Dadurch bekam der Beleg-Upload die Profilbild-Fassung:
  // ein quadratisches 128-Pixel-Bild als Zeichenkette statt der Datei.
  // Der Dateiname wurde "undefined", und ein PDF lehnte sie mit "Das ist
  // kein Bild" ganz ab. Derselbe Fehler wie bei inLeiste() in Fassung 151 -
  // deshalb traegt sie jetzt einen eigenen Namen.
  // max: laengste Kante. Belege 1600 px (Quittung lesbar, ~250 KB),
  // Dokumente 2400 px (Spielbericht mit Kleingedrucktem). HEIC vom iPhone
  // wird immer umgewandelt, auch wenn es klein ist - Android und
  // Windows zeigen es sonst nicht an.
  function belegVerkleinern(datei, max) {
    max = max || 1600;
    var heic = /heic|heif/i.test(datei.type) || /\.(heic|heif)$/i.test(datei.name || "");
    if (!/^image\//.test(datei.type) && !heic) return Promise.resolve(datei);
    if (!heic && datei.size < 400000) return Promise.resolve(datei);
    return new Promise(function (ok) {
      var url = URL.createObjectURL(datei), img = new Image();
      img.onload = function () {
        var f = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas"); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) { ok(blob ? new File([blob], datei.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : datei); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(datei); };
      img.src = url;
    });
  }
  // ---- Scanner-Modus (Fassung 334)
  //
  // Eine Quittung auf dem Tisch fotografiert ist zu zwei Dritteln Tisch,
  // und Schatten und Farbstich kosten im JPEG die meisten Bytes.
  // Zugeschnitten, Hintergrund herausgerechnet und in Graustufen liegt
  // derselbe Beleg bei einem Bruchteil - und liest sich besser. Gerechnet
  // wird im Browser; scanRahmen und scanTon brauchen kein DOM und stehen
  // deshalb im Pruefstand.
  function scanSchwelle(hist, n) {
    // Otsu: die Schwelle, die hell und dunkel am deutlichsten trennt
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
  // Der laengste Lauf wahrer Eintraege; Luecken bis "luecke" ueberbrueckt
  // er - eine Zeile Schrift quer ueber den Beleg zerreisst ihn sonst.
  function laengsterLauf(an, luecke) {
    var best = null, start = -1, zuletzt = -1;
    function schliessen() { if (start >= 0 && (!best || zuletzt - start > best[1] - best[0])) best = [start, zuletzt]; }
    for (var i = 0; i < an.length; i++) {
      if (!an[i]) continue;
      if (start < 0) start = i;
      else if (i - zuletzt - 1 > luecke) { schliessen(); start = i; }
      zuletzt = i;
    }
    schliessen();
    return best;
  }
  // grau: Helligkeit 0..255 je Pixel, zeilenweise. Liefert den Ausschnitt
  // mit dem Papier ({ x, y, b, h }) oder null, wenn es nichts zu schneiden
  // gibt: kein Kontrast, Papier fuellt das Bild, oder nur ein Fleck.
  function scanRahmen(grau, breite, hoehe) {
    var hist = [], i, x, y;
    for (i = 0; i < 256; i++) hist.push(0);
    for (i = 0; i < grau.length; i++) hist[grau[i]]++;
    var s = scanSchwelle(hist, grau.length), hell = 0, nHell = 0, dunkel = 0, nDunkel = 0;
    for (i = 0; i < 256; i++) { if (i > s) { hell += i * hist[i]; nHell += hist[i]; } else { dunkel += i * hist[i]; nDunkel += hist[i]; } }
    if (!nHell || !nDunkel || hell / nHell - dunkel / nDunkel < 40) return null;
    var zeilen = [];
    for (y = 0; y < hoehe; y++) { var n = 0; for (x = 0; x < breite; x++) if (grau[y * breite + x] > s) n++; zeilen.push(n > breite * 0.3); }
    var zy = laengsterLauf(zeilen, Math.round(hoehe * 0.03));
    if (!zy) return null;
    var spalten = [], hZ = zy[1] - zy[0] + 1;
    for (x = 0; x < breite; x++) { var m = 0; for (y = zy[0]; y <= zy[1]; y++) if (grau[y * breite + x] > s) m++; spalten.push(m > hZ * 0.3); }
    var zx = laengsterLauf(spalten, Math.round(breite * 0.03));
    if (!zx) return null;
    var rand = Math.round(Math.max(breite, hoehe) * 0.01);
    var r = { x: Math.max(0, zx[0] - rand), y: Math.max(0, zy[0] - rand) };
    r.b = Math.min(breite, zx[1] + 1 + rand) - r.x;
    r.h = Math.min(hoehe, zy[1] + 1 + rand) - r.y;
    var anteil = r.b * r.h / (breite * hoehe);
    return anteil < 0.12 || anteil > 0.9 ? null : r;
  }
  // Ein Pixel gegen seinen weichgezeichneten Hintergrund: was so hell ist
  // wie die Umgebung, wird weiss (Papier, auch im Schatten), was deutlich
  // dunkler ist, schwarz (Schrift).
  function scanTon(v, hg) {
    var t = (v / Math.max(hg, 24) - 0.5) / 0.4;
    return t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255);
  }
  function scanAn() { try { return localStorage.getItem("beleg_scan") === "1"; } catch (e) { return false; } }
  function scanSchalter() {
    var c = h("input", { type: "checkbox", class: "check" }); c.checked = scanAn();
    c.addEventListener("change", function () {
      try { localStorage.setItem("beleg_scan", c.checked ? "1" : "0"); } catch (e) {}
      [].forEach.call(document.querySelectorAll(".mg-scanschalter input"), function (x) { x.checked = c.checked; });
    });
    return h("label", { class: "mg-scanschalter" }, [c, h("span", {}, [h("b", { text: "Scanner-Modus" }),
      h("small", { text: "Fotos zuschneiden, Schatten weg, schwarz-weiß: lesbarer und kleiner" })])]);
  }
  function belegScannen(datei) {
    return new Promise(function (ok) {
      var url = URL.createObjectURL(datei), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        try {
          var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
          // Erkennen auf einem kleinen Bild - am Handy sonst spuerbar langsam
          var kf = Math.min(1, 400 / Math.max(W, H)), kw = Math.max(1, Math.round(W * kf)), kh = Math.max(1, Math.round(H * kf));
          var k = document.createElement("canvas"); k.width = kw; k.height = kh;
          var kg = k.getContext("2d"); kg.drawImage(img, 0, 0, kw, kh);
          var kd = kg.getImageData(0, 0, kw, kh).data, grau = new Uint8Array(kw * kh);
          for (var i = 0; i < grau.length; i++) grau[i] = (kd[i * 4] * 77 + kd[i * 4 + 1] * 150 + kd[i * 4 + 2] * 29) >> 8;
          var r = scanRahmen(grau, kw, kh) || { x: 0, y: 0, b: kw, h: kh };
          var sx = r.x / kf, sy = r.y / kf, sw = r.b / kf, sh = r.h / kf;
          var f = Math.min(1, 1600 / Math.max(sw, sh));
          var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(sw * f)); c.height = Math.max(1, Math.round(sh * f));
          var g = c.getContext("2d"); g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
          // Hintergrund: in zwei Stufen stark verkleinert und wieder gross
          // gezogen. Schrift verschwindet darin, Schatten bleiben.
          var k1 = document.createElement("canvas"); k1.width = Math.max(1, Math.round(c.width / 4)); k1.height = Math.max(1, Math.round(c.height / 4));
          k1.getContext("2d").drawImage(c, 0, 0, k1.width, k1.height);
          var k2 = document.createElement("canvas"); k2.width = Math.max(1, Math.round(c.width / 24)); k2.height = Math.max(1, Math.round(c.height / 24));
          k2.getContext("2d").drawImage(k1, 0, 0, k2.width, k2.height);
          var hg = document.createElement("canvas"); hg.width = c.width; hg.height = c.height;
          var hgg = hg.getContext("2d"); hgg.imageSmoothingEnabled = true; hgg.drawImage(k2, 0, 0, c.width, c.height);
          var bild = g.getImageData(0, 0, c.width, c.height), d = bild.data, hd = hgg.getImageData(0, 0, c.width, c.height).data;
          for (var j = 0; j < d.length; j += 4) {
            d[j] = d[j + 1] = d[j + 2] = scanTon((d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8, (hd[j] * 77 + hd[j + 1] * 150 + hd[j + 2] * 29) >> 8);
          }
          g.putImageData(bild, 0, 0);
          c.toBlob(function (blob) {
            ok(blob ? new File([blob], String(datei.name || "beleg").replace(/\.[^.]+$/, "") + "-scan.jpg", { type: "image/jpeg" }) : null);
          }, "image/jpeg", 0.6);
        } catch (e) { ok(null); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(null); };
      img.src = url;
    });
  }
  function belegHochladen(sp, dateiRoh, zeile, nachgereicht) {
    var schonGescannt = !!dateiRoh.gescannt;
    var scan = !schonGescannt && scanAn() && /^image\//.test(dateiRoh.type || "");
    var vorbereitet = schonGescannt ? Promise.resolve(dateiRoh) : scan ? belegScannen(dateiRoh).then(function (f) { if (!f) scan = false; return f || belegVerkleinern(dateiRoh); }) : belegVerkleinern(dateiRoh);
    return vorbereitet.then(function (datei) {
    // Fotos werden verkleinert, ein PDF nicht. Der Speicher lehnt mehr als
    // 10 MB ab (schema.sql) - mit einer Meldung, die niemand versteht.
    if (datei.size > 10 * 1024 * 1024) {
      meldung("„" + datei.name + "“ ist " + dokumentGroesse(datei.size) + " groß. Belege dürfen höchstens 10 MB haben.", "warn");
      return;
    }
    function merken() { return scanVormerken({ art: "beleg", sp: spKopie(sp), name: datei.name, type: datei.type, blob: datei }); }
    if (!nachgereicht && !navigator.onLine) return merken();
    var pfad = session.user.id + "/" + sicher(sp.kennung) + "/" + Date.now() + "_" + sichererName(datei.name);
    kurzMeldung("Lade " + datei.name + " hoch …", "");
    return sb.storage.from("belege").upload(pfad, datei, { upsert: false }).then(function (r) {
      if (r.error) {
        if (!nachgereicht && netzFehler(r.error)) return merken();
        meldung("Beleg nicht gespeichert: " + fehlerText(r.error), "warn"); return false;
      }
      var alt = (einsaetze[sp.kennung] && einsaetze[sp.kennung].belege) || [];
      // Still: die Meldung darunter sagt mehr als "Gespeichert" und kam
      // sonst nie an - das "Gespeichert" kam spaeter und ueberschrieb sie.
      stillSpeichern = true;
      try { speichereEinsatz(sp, { belege: alt.concat([pfad]) }); } finally { stillSpeichern = false; }
      // Ohne Kartenzeile (Beleg zuordnen) gibt es nichts nachzuzeichnen
      if (zeile) {
        belegeRendern(sp, zeile);
        var n = alt.length + 1, kz = zeile.querySelector(".mg-beleg-zahl"); if (kz) { kz.textContent = String(n); kz.classList.remove("versteckt"); }
      }
      kurzMeldung(scan || schonGescannt ? "Beleg gescannt und gespeichert ✓ · " + dokumentGroesse(datei.size) : "Beleg gespeichert ✓", "gut");
      return true;
    });
    });
  }

  // ---- Seite nachreichen (2.01, Beta "seite_nachreichen")
  //
  // Eine Rueckseite, die beim Scannen vergessen wurde, lag bis 2.00 als
  // eigene Datei daneben. Jetzt kommt sie hinter die gespeicherten Seiten.
  // Die alte Datei geht erst weg, wenn die neue liegt und eingetragen ist.
  function nachreichbar(x) { return dateiIstBild(x) || /\.pdf$/i.test(String(x.titel || "")) || /\.pdf$/i.test(String(x.pfad || "")); }
  function nachreichTipp() {
    if (fn("seiten_ordnen")) return h("p", { class: "meta nachreich-tipp" }, ["„Seiten“ öffnet einen Scan: umsortieren, löschen" + (fn("seite_nachreichen") ? " oder eine vergessene Seite anhängen." : "."), ctx.betaMarke("seiten_ordnen")]);
    return h("p", { class: "meta nachreich-tipp" }, ["Seite vergessen? „+ Seite“ hängt sie an den Scan oder das Foto an.", ctx.betaMarke("seite_nachreichen")]);
  }
  // Der Knopf an einer Datei: "Seiten" an einem PDF (2.03), sonst "+ Seite"
  function seitenKnopf(x, dazu, ordnen) {
    if (!nachreichbar(x)) return null;
    if (fn("seiten_ordnen") && !dateiIstBild(x)) return { text: "Seiten", titel: "Seiten ansehen und ordnen", tun: ordnen };
    return fn("seite_nachreichen") ? { text: "+ Seite", titel: "Weitere Seite anhängen", tun: dazu } : null;
  }
  // Liefert die Seiten als JPEG oder null, wenn sich die Datei nicht zerlegen laesst
  function seitenVon(blob) {
    return Promise.all([ladeRechnung(), blob.arrayBuffer()]).then(function (e) {
      var R = e[0], b = new Uint8Array(e[1]);
      if (b[0] === 0x25 && b[1] === 0x50) return R.scanSeiten(b);
      // Ein JPEG geht unveraendert hinein. Mit Exif kann es liegend
      // gespeichert sein, das dreht im PDF niemand zurueck - dann neu zeichnen
      if (R.jpegMasse(b) && String.fromCharCode.apply(null, b.subarray(0, 300)).indexOf("Exif") < 0) return [b];
      return bildAlsJpeg(blob, 3000, 0.9).then(function (j) { return j ? [j] : null; });
    });
  }
  // q: { quelle, pfad, titel, grenze (MB), ablegen(datei), einzeln(datei) }
  function seiteNachreichen(q) {
    function schluss(text) { var e = new Error(text); e.eigen = text; return e; }
    if (!navigator.onLine) { meldung("Dafür braucht es Netz: Die App muss erst die gespeicherten Seiten holen.", "warn"); return Promise.resolve(false); }
    kurzMeldung("Hole die gespeicherten Seiten …", "");
    return dateiHolen(q.quelle, q.pfad).then(function (b) {
      if (!b) throw schluss("Die Datei ließ sich nicht holen. Versuch es gleich noch einmal.");
      return seitenVon(b);
    }).then(function (alt) {
      if (!alt) throw schluss("An diese Datei lässt sich nichts anhängen, sie kommt nicht aus dem Scanner der App. Scann die Seite als eigene Datei.");
      return scannen("Seite " + (alt.length + 1) + " scannen").then(function (f) {
        if (!f) return false;
        if (ctx.nutzen) ctx.nutzen("seite_nachreichen");
        // Ab hier gibt es eine Aufnahme, die nicht verloren gehen darf
        return Promise.all([seitenVon(f), ladeRechnung()]).then(function (e) {
          if (!e[0]) throw schluss("die neue Seite ließ sich nicht lesen");
          var blob = e[1].blatt([], null, alt.concat(e[0]).map(function (j) { return { jpeg: j, ganz: true }; }));
          if (blob.size > q.grenze * 1024 * 1024) throw schluss("zusammen wären es " + dokumentGroesse(blob.size) + ", mehr als " + q.grenze + " MB gehen nicht");
          var datei = new File([blob], String(q.titel).replace(/\.[a-z0-9]{1,5}$/i, "") + ".pdf", { type: "application/pdf" });
          kurzMeldung("Lade " + (alt.length + e[0].length) + " Seiten hoch …", "");
          return q.ablegen(datei).then(function () { kurzMeldung("Seite angehängt ✓ · jetzt " + (alt.length + e[0].length) + " Seiten", "gut"); return true; });
        }).catch(function (e) {
          return Promise.resolve(q.einzeln(f)).then(function (ok) {
            if (ok === true) meldung("Nicht angehängt: " + (e.eigen || fehlerText(e)) + ". Die Seite liegt jetzt als eigene Datei am Spiel.", "warn");
            return !!ok;
          });
        });
      });
    }).catch(function (e) { meldung(e.eigen || "Nicht angehängt: " + fehlerText(e), "warn"); return false; });
  }
  function hochladenOderFehler(ablage, pfad, datei) {
    return Promise.resolve(sb.storage.from(ablage).upload(pfad, datei, { upsert: false })).then(function (r) { if (r.error) throw r.error; });
  }
  // ---- Seiten ordnen (2.03, Beta "seiten_ordnen")
  //
  // Die Seiten eines gespeicherten Scans umsortieren oder einzelne loeschen.
  // Rechnet ohne DOM, im Test: schiebt den Eintrag i um eins hoch oder runter.
  function seiteSchieben(liste, i, um) {
    var neu = liste.slice(), j = i + um;
    if (j < 0 || j >= neu.length) return neu;
    neu[i] = liste[j]; neu[j] = liste[i];
    return neu;
  }
  // q wie bei seiteNachreichen(), dazu dazu() und korb() -> wegwerfen()
  function seitenOrdnen(q) {
    function schluss(text) { var e = new Error(text); e.eigen = text; return e; }
    if (!navigator.onLine) { meldung("Dafür braucht es Netz: Die App muss erst die gespeicherten Seiten holen.", "warn"); return Promise.resolve(false); }
    kurzMeldung("Hole die gespeicherten Seiten …", "");
    var urls = [], anhaengen = false;
    return dateiHolen(q.quelle, q.pfad).then(function (b) {
      if (!b) throw schluss("Die Datei ließ sich nicht holen. Versuch es gleich noch einmal.");
      return seitenVon(b);
    }).then(function (alt) {
      if (!alt) throw schluss("Die Seiten dieser Datei lassen sich nicht ordnen, sie kommt nicht aus dem Scanner der App.");
      var seiten = alt.map(function (j, i) {
        var u = URL.createObjectURL(new Blob([j], { type: "image/jpeg" })); urls.push(u);
        return { jpeg: j, url: u, war: i + 1 };
      });
      function geaendert() { return seiten.length !== alt.length || seiten.some(function (s, i) { return s.war !== i + 1; }); }
      var liste = h("div", { class: "seiten-ordnen" }), hinweis = h("p", { class: "meta", role: "status" });
      var mehr = q.dazu && fn("seite_nachreichen") ? h("button", { type: "button", class: "mg-neben seiten-dazu", text: "+ Seite anhängen", onclick: function () {
        anhaengen = true;
        inhaltBox.closest(".frage-blatt").querySelector(".frage-nein").click();
      } }) : null;
      var inhaltBox = h("div", {}, [liste, hinweis, mehr]);
      function zeichnen(fokus) {
        leeren(liste);
        seiten.forEach(function (s, i) {
          function knopf(zeichen, wort, zu, tun) {
            return h("button", { type: "button", class: "seiten-knopf", text: zeichen, title: wort, "aria-label": "Seite " + (i + 1) + " " + wort, disabled: zu ? "" : null, onclick: tun });
          }
          liste.appendChild(h("div", { class: "seiten-zeile" }, [
            h("img", { src: s.url, alt: "Seite " + (i + 1) }),
            h("span", { class: "seiten-name" }, [h("b", { text: "Seite " + (i + 1) }), s.war !== i + 1 ? h("small", { text: "war Seite " + s.war }) : null]),
            knopf("↑", "nach oben", i === 0, function () { seiten = seiteSchieben(seiten, i, -1); zeichnen(i - 1); }),
            knopf("↓", "nach unten", i === seiten.length - 1, function () { seiten = seiteSchieben(seiten, i, 1); zeichnen(i + 1); }),
            knopf("×", "löschen", seiten.length === 1, function () { seiten.splice(i, 1); zeichnen(Math.min(i, seiten.length - 1)); })]));
        });
        var weg = alt.length - seiten.length;
        hinweis.textContent = weg ? (weg === 1 ? "Eine Seite fällt weg. " : weg + " Seiten fallen weg. ")
            + (fn("papierkorb") ? "Der Scan, wie er jetzt ist, liegt danach 30 Tage im Papierkorb." : "Das lässt sich nach dem Speichern nicht zurückholen.")
          : seiten.length === 1 ? "Der Scan hat nur diese Seite." : "Gespeichert wird erst mit „Speichern“.";
        // Anhaengen liest die gespeicherte Datei: was hier geaendert ist, ginge verloren
        if (mehr) mehr.classList.toggle("versteckt", geaendert());
        // Der Tab-Fokus bleibt an der Seite, die man gerade bewegt
        var z = fokus == null ? null : liste.children[fokus], ziel = z && z.querySelector("button:not([disabled])");
        if (ziel) ziel.focus({ preventScroll: true });
      }
      zeichnen();
      return ctx.nachfrage({ titel: "Seiten ordnen", ja: "Speichern", inhalt: inhaltBox }).then(function (ok) {
        if (anhaengen) return q.dazu();
        if (!ok || !geaendert()) return false;
        var weg = alt.length - seiten.length, korb = { drin: false };
        if (ctx.nutzen) ctx.nutzen("seiten_ordnen");
        return ladeRechnung().then(function (R) {
          var blob = R.blatt([], null, seiten.map(function (s) { return { jpeg: s.jpeg, ganz: true }; }));
          var datei = new File([blob], String(q.titel).replace(/\.[a-z0-9]{1,5}$/i, "") + ".pdf", { type: "application/pdf" });
          return (weg ? q.korb() : Promise.resolve(korb)).then(function (kw) {
            if (!kw) return false;
            korb = kw;
            kurzMeldung("Speichere " + seiten.length + (seiten.length === 1 ? " Seite …" : " Seiten …"), "");
            return q.ablegen(datei, korb.drin).then(function () { kurzMeldung("Seiten gespeichert ✓", "gut"); return true; });
          });
        }).catch(function (e) { if (korb.drin) korb.zurueck(); throw e; });
      });
    }).catch(function (e) { meldung(e.eigen || "Nicht gespeichert: " + fehlerText(e), "warn"); return false; })
      .then(function (ok) { setTimeout(function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); }, 400); return ok; });
  }
  function dokumentSeiten(sp, z, fertig) {
    return seitenOrdnen({ quelle: "dokumente", pfad: z.pfad, titel: z.titel || "Scan",
      ablegen: function (datei, behalten) { return dokumentErsetzen(z, datei, behalten); },
      korb: function () { return wegwerfen("dokument", (z.titel || "Dokument") + ", vor dem Löschen von Seiten", z, ["dokumente/" + z.pfad]); },
      dazu: function () { return dokumentSeiteDazu(sp, z, null); }
    }).then(function (ok) { if (ok && fertig) fertig(); return ok; });
  }
  function belegSeiten(sp, alt, fertig) {
    return seitenOrdnen({ quelle: "belege", pfad: alt, titel: String(alt).split("/").pop().replace(/^\d+_/, ""),
      ablegen: function (datei, behalten) { return belegErsetzen(sp, alt, datei, behalten); },
      korb: function () { return wegwerfen("beleg", "Beleg " + belegName(alt) + ", vor dem Löschen von Seiten", { kennung: sp.kennung, pfad: alt }, ["belege/" + alt]); },
      dazu: function () { return belegSeiteDazu(sp, alt, null); }
    }).then(function (ok) { if (ok && fertig) fertig(); return ok; });
  }
  // behalten: die alte Datei liegt im Papierkorb und wird dort noch gebraucht
  function dokumentErsetzen(z, datei, behalten) {
        var pfad = session.user.id + "/" + sicher(z.kennung) + "/" + Date.now() + "_" + sichererName(datei.name);
        return hochladenOderFehler("dokumente", pfad, datei).then(function () {
          // Aendern laesst die Datenbank bei Dokumenten nicht zu, also neue
          // Zeile und dann die alte weg. "angelegt" bleibt: es ist kein neues.
          var neu = kopieVon(z); delete neu.id;
          neu.pfad = pfad; neu.titel = datei.name; neu.groesse = datei.size;
          return Promise.resolve(sb.from("spiel_dokumente").insert(neu)).then(function (r) {
            if (r.error) { sb.storage.from("dokumente").remove([pfad]); throw r.error; }
            return Promise.resolve(sb.from("spiel_dokumente").delete().eq("id", z.id));
          }).then(function (r) { if (!r.error && !behalten) sb.storage.from("dokumente").remove([z.pfad]); });
        });
  }
  function dokumentSeiteDazu(sp, z, fertig) {
    return seiteNachreichen({ quelle: "dokumente", pfad: z.pfad, titel: z.titel || "Scan", grenze: 20,
      ablegen: function (datei) { return dokumentErsetzen(z, datei); },
      einzeln: function (f) { return dokumentHochladen(sp, f, z.art, null); }
    }).then(function (ok) { if (ok && fertig) fertig(); return ok; });
  }
  function belegErsetzen(sp, alt, datei, behalten) {
        var pfad = session.user.id + "/" + sicher(sp.kennung) + "/" + Date.now() + "_" + sichererName(datei.name);
        return hochladenOderFehler("belege", pfad, datei).then(function () {
          // Art und Betrag stehen im Namen und bleiben damit stehen
          var liste = ((einsaetze[sp.kennung] || {}).belege || []).map(function (p) { return p === alt ? pfad : p; });
          stillSpeichern = true;
          try { speichereEinsatz(sp, { belege: liste }, true); } finally { stillSpeichern = false; }
          if (!behalten) sb.storage.from("belege").remove([alt]);
        });
  }
  function belegSeiteDazu(sp, alt, fertig) {
    var name = String(alt).split("/").pop().replace(/^\d+_/, "");
    return seiteNachreichen({ quelle: "belege", pfad: alt, titel: name, grenze: 10,
      ablegen: function (datei) { return belegErsetzen(sp, alt, datei); },
      einzeln: function (f) { return belegHochladen(sp, f, null); }
    }).then(function (ok) { if (ok && fertig) fertig(); return ok; });
  }

  // ---- Belege mit Art und Betrag (2.00, Beta "beleg_stapel")
  //
  // Bis 1.99 lag der Beleg am Spiel, der Betrag stand nirgends: die
  // Kontrolle meldete "Beleg hinterlegt, aber keine Auslagen". Jetzt fragt
  // die App gleich nach dem Scannen. Art und Betrag stehen im Dateinamen -
  // so sieht man sie auch im ZIP fuer die Steuer, und es braucht keine
  // neue Spalte.
  var BELEG_ARTEN = ["Parken", "Fahrkarte", "Maut", "Hotel", "Tanken", "Sonstiges"];
  function belegDateiname(art, betrag, name) {
    if (!art && betrag == null) return name;
    var endung = (String(name).match(/\.[a-z0-9]+$/i) || [".jpg"])[0].toLowerCase();
    return (art || "Beleg") + (betrag != null ? "_" + betrag.toFixed(2).replace(".", "-") + "_EUR" : "") + endung;
  }
  // "1733412345_Parken_4-50_EUR.jpg" -> "Parken 4,50 €", alles andere wie gehabt
  function belegName(pfad) {
    var n = String(pfad).split("/").pop().replace(/^\d+_/, "");
    var m = n.match(/^([A-Za-z]+)(?:_(\d+)-(\d\d)_EUR)?(?:-scan)?\.\w+$/);
    return m && (m[2] || BELEG_ARTEN.indexOf(m[1]) >= 0) ? m[1] + (m[2] ? " " + m[2] + "," + m[3] + " €" : "") : n;
  }
  // Tanken steckt in der Kilometerpauschale. Als Auslage zaehlte dieselbe
  // Fahrt zweimal.
  function belegZaehlt(art) { return art !== "Tanken"; }
  function belegAufnehmen(sp, zeile) {
    var stapel = fn("beleg_stapel");
    return scannen("Beleg scannen", stapel, sp).then(function (f) {
      if (!f) return false;
      return stapel ? belegeAblegen(f, sp, zeile) : belegHochladen(sp, f, zeile);
    });
  }
  function belegWaehlen(sp, datei, zeile) {
    return fn("beleg_stapel") ? belegeAblegen([datei], sp, zeile) : belegHochladen(sp, datei, zeile);
  }
  // Liefert, wie viele Belege abgelegt sind. sp leer: je Beleg waehlen.
  function belegeAblegen(dateien, sp, zeile) {
    var posten = [].concat(dateien).map(function (f) {
      return { f: f, url: /^image\//.test(f.type || "") ? URL.createObjectURL(f) : null, sp: sp || null, art: "", betrag: "" };
    });
    var fertig = 0, dazu = 0, gemerkt = 0, liste = null;
    if (ctx.nutzen) ctx.nutzen("belege_stapel");
    function spielWahl(x) {
      if (!liste) {
        var grenze = Date.now() + 2 * 86400000;
        liste = alleSpiele().filter(function (s) { return s.beginn && +new Date(s.beginn) < grenze; }).slice(0, 120);
      }
      var s = h("select", { class: "mg-feld", "aria-label": "Spiel" }, [h("option", { value: "", text: "Spiel wählen …" })]);
      liste.forEach(function (y, i) {
        var o = h("option", { value: String(i), text: new Date(y.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " · " + y.paarung });
        if (x.sp && x.sp.kennung === y.kennung) o.selected = true;
        s.appendChild(o);
      });
      s.addEventListener("change", function () { x.sp = s.value === "" ? null : liste[+s.value]; s.classList.remove("fehlt"); });
      return s;
    }
    function karte(x, i) {
      var tank = h("small", { class: "beleg-hinweis" + (belegZaehlt(x.art) ? " versteckt" : ""), text: "Zählt nicht zu den Auslagen: Sprit steckt schon in den Kilometern." });
      var art = h("select", { class: "mg-feld", "aria-label": "Art" }, [h("option", { value: "", text: "Art" })].concat(BELEG_ARTEN.map(function (a) { return h("option", { value: a, text: a }); })));
      art.value = x.art;
      art.addEventListener("change", function () { x.art = art.value; tank.classList.toggle("versteckt", belegZaehlt(x.art)); });
      var betrag = h("input", { type: "text", inputmode: "decimal", class: "mg-feld", placeholder: "Betrag €", "aria-label": "Betrag in Euro", value: x.betrag });
      betrag.addEventListener("input", function () { x.betrag = betrag.value; betrag.classList.remove("fehlt"); });
      var bild = x.url ? h("img", { src: x.url, alt: "Beleg " + (i + 1) }) : h("span", { class: "beleg-pdf", text: "PDF" });
      x.felder = { betrag: betrag };
      if (!sp) x.felder.spiel = spielWahl(x);
      return h("div", { class: "beleg-posten" }, [bild, h("div", {}, [x.felder.spiel || null, h("div", { class: "beleg-paar" }, [art, betrag]), tank].filter(Boolean))]);
    }
    function pruefen() {
      var falsch = null;
      posten.forEach(function (x) {
        var b = String(x.betrag).trim();
        if (b && zahlAbNull(b) == null) { x.felder.betrag.classList.add("fehlt"); falsch = falsch || x.felder.betrag; }
        if (!x.sp) { x.felder.spiel.classList.add("fehlt"); falsch = falsch || x.felder.spiel; }
      });
      if (falsch) { falsch.focus(); falsch.scrollIntoView({ block: "center" }); }
      return !falsch;
    }
    function ende() { posten.concat(alle).forEach(function (x) { if (x.url) { URL.revokeObjectURL(x.url); x.url = null; } }); return fertig; }
    function zeigen() {
      var n = posten.length;
      var box = h("div", { class: "beleg-liste" }, [h("p", { class: "meta" }, [(sp ? "" : "Zu jedem Beleg das Spiel wählen. ") + "Art und Betrag sind freiwillig, der Betrag geht zu den Auslagen des Spiels.", ctx.betaMarke("beleg_stapel")])].concat(posten.map(karte)));
      return ctx.nachfrage({ titel: n === 1 ? "Beleg sichern" : n + " Belege sichern", inhalt: box, ja: "Sichern", vorJa: pruefen }).then(function (ok) {
        if (ok) return sichern();
        if (!posten.some(function (x) { return x.f.gescannt; })) return ende();
        return ctx.nachfrage({ titel: n === 1 ? "Gescannten Beleg verwerfen?" : n + " gescannte Belege verwerfen?", nein: "Zurück" }).then(function (w) { return w ? ende() : zeigen(); });
      });
    }
    function sichern() {
      // Nacheinander: zwei Belege am selben Spiel schreiben in dieselbe Zeile
      return posten.reduce(function (p, x) {
        return p.then(function () {
          var b = zahlAbNull(String(x.betrag).trim() || null); if (!b) b = null;
          var f = new File([x.f], belegDateiname(x.art, b, x.f.name), { type: x.f.type, lastModified: x.f.lastModified });
          f.gescannt = x.f.gescannt;
          return belegHochladen(x.sp, f, zeile).then(function (r) {
            if (r !== true && r !== "vorgemerkt") return;
            x.fertig = true; fertig++; if (r === "vorgemerkt") gemerkt++;
            if (b && belegZaehlt(x.art)) { dazu += b; auslagenDazu(x.sp, b); }
          });
        }).catch(function (e) { meldung("Beleg nicht gespeichert: " + fehlerText(e), "warn"); });
      }, Promise.resolve()).then(function () {
        posten = posten.filter(function (x) { return !x.fertig; });
        // Was nicht ging, bleibt mit Art und Betrag stehen
        if (posten.length) return zeigen();
        kurzMeldung((fertig === 1 ? "Beleg " : fertig + " Belege ") + (gemerkt ? "vorgemerkt, geht raus, sobald du online bist" : "gespeichert ✓") + (dazu ? " · Auslagen +" + euro(dazu) : ""), "gut");
        return ende();
      });
    }
    var alle = posten.slice();
    return Promise.all(sp ? [] : posten.map(function (x) {
      return belegDatum(x.f).then(function (wann) { x.sp = belegKandidaten(wann, alleSpiele())[0] || null; });
    })).then(zeigen);
  }
  function auslagenDazu(sp, betrag) {
    var e = einsaetze[sp.kennung] || {}, neu = Math.round(((+e.auslagen || 0) + betrag) * 100) / 100;
    stillSpeichern = true;
    try { speichereEinsatz(sp, { auslagen: neu }); } finally { stillSpeichern = false; }
    // Das Feld der offenen Karte zeigt sonst weiter den alten Betrag, und
    // der naechste Tipp hinein schriebe ihn zurueck
    var feld = wurzel && wurzel.querySelector('[data-kennung="' + sp.kennung.replace(/"/g, "") + '"] .mg-auslagen');
    if (feld) feld.value = dezimal(neu);
  }

  function belegOeffnen(pfad) {
    sb.storage.from("belege").createSignedUrl(pfad, 300).then(function (r) {
      if (r.error || !r.data || !r.data.signedUrl) { meldung("Beleg nicht abrufbar.", "warn"); return; }
      window.open(r.data.signedUrl, "_blank", "noopener");
    });
  }

  function belegLoeschen(sp, pfad, zeile, fertig) {
    if (!gefragt(belegLoeschen, this, arguments)("Beleg löschen?")) return;
    wegwerfen("beleg", "Beleg " + belegName(pfad) + (sp.paarung ? ", " + sp.paarung : ""), { kennung: sp.kennung, pfad: pfad }, ["belege/" + pfad]).then(function (kw) {
      if (!kw) return false;
      if (kw.drin) { kurzMeldung("Liegt im Papierkorb ✓", "gut"); return true; }
      return sb.storage.from("belege").remove([pfad]).then(function () { return true; });
    }).then(function (weg) {
      if (!weg) return;
      var alt = (einsaetze[sp.kennung] && einsaetze[sp.kennung].belege) || [];
      speichereEinsatz(sp, { belege: alt.filter(function (p) { return p !== pfad; }) });
      // Von selbst abziehen waere geraten: der Betrag kann von Hand stehen
      var steht = (einsaetze[sp.kennung] || {}).auslagen;
      if (steht && / €$/.test(belegName(pfad))) meldung("Beleg gelöscht. Als Auslagen stehen an dem Spiel weiter " + euro(steht) + ".", "");
      belegeRendern(sp, zeile);
      if (fertig) fertig();
    });
  }

  // Der Knopf "+ Seite" oder "Seiten" an einem Beleg - oder nichts
  function belegDazu(sp, x, fertig) {
    return seitenKnopf(x, function () { belegSeiteDazu(sp, x.pfad, fertig); }, function () { belegSeiten(sp, x.pfad, fertig); });
  }
  function belegeRendern(sp, zeile) {
    var box = zeile.querySelector(".mg-belege");
    if (!box) return;
    leeren(box);
    var e = einsaetze[sp.kennung] || {};
    // Version 2.01 (Beta "beleg_bilder"): Bilder statt Namen. Geholt werden
    // sie erst, wenn die Karte offen und die Kachel zu sehen ist.
    var alsBild = fn("beleg_bilder") && (e.belege || []).length;
    if (alsBild) {
      var vorschau = vorschauLader(), nochmal = function () { belegeRendern(sp, zeile); };
      box.appendChild(h("div", { class: "datei-raster beleg-raster" }, e.belege.map(function (pfad) {
        var x = { quelle: "belege", pfad: pfad, titel: belegName(pfad), art: /\.pdf$/i.test(pfad) ? "PDF" : "Beleg" };
        return dateiKachel(x, vorschau, function () { belegLoeschen(sp, pfad, zeile); }, belegDazu(sp, x, nochmal));
      })));
      var marke = ctx.betaMarke("beleg_bilder"); if (marke) box.appendChild(marke);
    }
    (alsBild ? [] : e.belege || []).forEach(function (pfad) {
      var name = belegName(pfad);
      box.appendChild(h("span", { class: "chip" }, [
        h("a", { href: "#", text: name, onclick: function (ev) { ev.preventDefault(); belegOeffnen(pfad); } }),
        h("button", { type: "button", class: "textknopf", text: "✕", title: "löschen", onclick: function () { belegLoeschen(sp, pfad, zeile); } })
      ]));
    });
    var datei = h("input", { type: "file", accept: "image/*,application/pdf", onchange: function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (f) belegWaehlen(sp, f, zeile);
      ev.target.value = "";
    } });
    box.appendChild(h("button", { type: "button", class: "mg-datei mg-scanknopf", onclick: function () { belegAufnehmen(sp, zeile); } }, [ikone("i-kamera"), " Scannen"]));
    box.appendChild(h("label", { class: "mg-datei" }, ["+ Beleg (Foto/PDF)", datei]));
    box.appendChild(scanSchalter());
  }

  // ---- Kilometer je Halle
  //
  // Die Luftlinie stimmt selten, und manche Halle faehrt man anders an,
  // als die Route meint. Was hier steht, schlaegt die Route. Stand bis
  // Fassung 280 mit den Betraegen je Liga unter "Weitere Werkzeuge";
  // jetzt in den Einstellungen unter "Kilometer".
  function hallenKm(spiele) {
    var box = h("div", { class: "mg-hallenkm" });
    function rendern() {
      leeren(box);
      var r = regeln(), halleK = Object.keys(r.halle).sort();
      box.appendChild(h("p", { class: "meta", style: "margin:10px 0 6px", text:
        "Eigene Kilometer je Halle (einfache Strecke) gehen der berechneten Route vor." }));
      halleK.forEach(function (k) {
        box.appendChild(h("div", { class: "sperre" }, [
          h("span", { text: k }),
          h("span", {}, [h("b", { text: dezimal(r.halle[k]) + " km" }),
            h("button", { type: "button", class: "rund", title: "Entfernen", "aria-label": "Kilometer für " + k + " entfernen",
              text: "×", onclick: function () {
                var alt = r.halle[k];
                delete r.halle[k];
                regelnSpeichern(r.liga, r.halle).then(function (ok) {
                  if (!ok) { r.halle[k] = alt; meldung("Konnte nicht gelöscht werden.", "warn"); }
                  rendern();
                });
              } })])]));
      });
      var hallen = [];
      (spiele || []).forEach(function (sp) { if (sp.halle && hallen.indexOf(sp.halle) < 0) hallen.push(sp.halle); });
      hallen.sort();
      if (!hallen.length) return;
      var halleWahl = h("select", { class: "mg-select", "aria-label": "Halle" },
        hallen.map(function (l) { return h("option", { value: l, text: l }); }));
      var kmFeld = h("input", { type: "text", inputmode: "decimal", placeholder: "km", "aria-label": "Kilometer" });
      box.appendChild(h("div", { class: "mg-regel-neu" }, [halleWahl, kmFeld,
        h("button", { type: "button", class: "anfrage", text: "Merken", onclick: function () {
          var v = zahlAbNull(kmFeld.value);
          if (v == null) { meldung("Bitte eine Kilometerzahl eintragen.", "warn"); return; }
          r.halle[halleWahl.value] = v;
          regelnSpeichern(r.liga, r.halle).then(function (ok) {
            if (!ok) { meldung("Konnte nicht gespeichert werden.", "warn"); return; }
            kmFeld.value = ""; rendern();
          });
        } })]));
    }
    rendern();
    return box;
  }

  // ---- Pruefung
  //
  // Vor dem Abschluss einmal alles durchsehen, was nicht stimmen kann.
  // Nichts davon ist ein Fehler - es sind Stellen, die einen Blick wert sind.
  function abrechnungPruefen(spiele) {
    var jetzt = new Date(), funde = [];
    // "loesung" ist der Knopf, der den Fund gleich hier erledigt - nicht
    // jeder hat einen (was doppelt aussieht, muss ein Mensch entscheiden)
    function fund(art, sp, text, loesung) {
      funde.push({ art: art, sp: sp, text: text, loesung: loesung || null,
                   id: art + "|" + sp.kennung + "|" + text.slice(0, 20) });
    }

    var nachTag = {}, nachPaarung = {};
    spiele.forEach(function (sp) {
      var d = new Date(sp.beginn);
      if (d > jetzt) return;
      var e = einsaetze[sp.kennung] || {};

      var soll = sollBetrag(sp);
      if (e.verguetung == null) {
        fund("fehlt", sp, "Keine Vergütung eingetragen.",
          soll != null ? { text: euro(soll) + " übernehmen", aend: { verguetung: soll } } : null);
      } else if (soll != null && !e.ausgefallen && Math.abs(e.verguetung - soll) > Math.max(5, soll * 0.5)) {
        // Halbe Verguetung bei Ausfall vor Ort ist richtig, nicht auffaellig
        fund("schief", sp, "Vergütung " + euro(e.verguetung) + ", erwartet wären " + euro(soll) + ".",
          { text: "Auf " + euro(soll) + " setzen", aend: { verguetung: soll } });
      }
      var v = kmVorschlag(sp);
      if (e.km == null && profil.heimat_lat != null) {
        fund("fehlt", sp, "Keine Kilometer eingetragen.",
          v ? { text: dezimal(v.km) + " km übernehmen", aend: { km: v.km } } : null);
      } else if (e.km != null) {
        if (v && v.art !== "luftlinie" && Math.abs(e.km - v.km) > Math.max(15, v.km * 0.5))
          fund("schief", sp, dezimal(e.km) + " km eingetragen, berechnet sind " + dezimal(v.km) + " km.",
            { text: "Auf " + dezimal(v.km) + " km setzen", aend: { km: v.km } });
        if (e.km > 400) fund("schief", sp, dezimal(e.km) + " km einfache Strecke. Stimmt das?", null);
      }
      if (e.auslagen != null && e.auslagen > 0 && !(e.belege || []).length)
        fund("beleg", sp, euro(e.auslagen) + " Auslagen ohne Beleg.");
      // Tanken zaehlt nicht als Auslage, da fehlt also nichts
      if ((e.belege || []).some(function (p) { return !/^Tanken\b/.test(belegName(p)); }) && !e.auslagen)
        fund("beleg", sp, "Beleg hinterlegt, aber keine Auslagen eingetragen.");
      if (e.verpflegung != null && e.verpflegung > 0 && (profil.verpflegung_modus || "aus") === "aus")
        fund("schief", sp, "Verpflegung eingetragen, obwohl sie abgeschaltet ist.", { text: "Verpflegung leeren", aend: { verpflegung: null } });

      var tag = d.toDateString() + "|" + uhr(d);
      (nachTag[tag] = nachTag[tag] || []).push(sp);
      var paarTag = d.toDateString() + "|" + (sp.liga || "") + "|" + (sp.paarung || "");
      (nachPaarung[paarTag] = nachPaarung[paarTag] || []).push(sp);
    });

    Object.keys(nachTag).forEach(function (t) {
      if (nachTag[t].length < 2) return;
      fund("doppelt", nachTag[t][0], "Zur gleichen Zeit stehen " + nachTag[t].length + " Spiele: "
        + nachTag[t].map(function (x) { return x.paarung; }).join(" / ") + ".");
    });

    // Dieselbe Paarung, derselbe Tag, aber verschiedene Zeiten. Der Fund
    // oben greift nur bei gleicher Zeit und laesst genau das durch, was
    // bei einer verlegten Ansetzung herauskommt: 07:30 und 08:30 und
    // 09:30 derselben Begegnung, weil die Verlegung als zweites Spiel
    // angelegt wurde statt als Aenderung.
    // Es kann auch ein echter Doppelspieltag sein - den gibt es. Welches
    // von beidem, entscheidet ein Mensch, deshalb kein Loesungsknopf.
    Object.keys(nachPaarung).forEach(function (k) {
      var g = nachPaarung[k];
      if (g.length < 2 || !g[0].paarung) return;
      var zeiten = g.map(function (x) { return uhr(new Date(x.beginn)); })
        .filter(function (z, i, a) { return a.indexOf(z) === i; }).sort();
      if (zeiten.length < 2) return;        // gleiche Zeit hat der Fund oben
      fund("doppelt", g[0], g[0].paarung + " steht an diesem Tag " + g.length + "-mal: "
        + zeiten.join(", ") + " Uhr. Ist das keine Doppelansetzung, sondern eine Verlegung, "
        + "lass die alte Zeit vom Betreiber ausblenden (Korrekturen).");
    });
    return funde;
  }

  // Was jemand einmal als "passt so" abgehakt hat, soll nicht bei jedem
  // Blick wieder oben stehen. Liegt auf dem Geraet, nicht im Konto - es
  // ist eine Ansichtssache, keine Abrechnungssache.
  function abgehakt() { return lokalLesen("mg_pruef_ok", {}); }
  function abhaken(id) { var a = abgehakt(); a[id] = 1; lokalSchreiben("mg_pruef_ok", a); }

  function pruefPanel(spiele) {
    var alleFunde = abrechnungPruefen(spiele), ok = abgehakt();
    var funde = alleFunde.filter(function (f) { return !ok[f.id]; });
    var versteckt = alleFunde.length - funde.length;
    if (!funde.length) {
      var fertig = h("div", {}, [h("p", { class: "leer", style: "margin:0", text:
        "Nichts zu beanstanden. Alle vergangenen Spiele sind vollständig und plausibel ✓" })]);
      if (versteckt) fertig.appendChild(h("button", { type: "button", class: "mg-neben", style: "margin-top:8px",
        text: versteckt + (versteckt === 1 ? " abgehakter Fund" : " abgehakte Funde") + " wieder zeigen",
        onclick: function () { lokalSchreiben("mg_pruef_ok", null); rendereAbrechnung(); } }));
      return fertig;
    }
    var TITEL = { fehlt: "Fehlt noch", schief: "Sieht ungewöhnlich aus", beleg: "Belege", doppelt: "Doppelt?" };
    var box = h("div", {}, [h("p", { class: "meta", style: "margin:0 0 10px", text:
      funde.length + (funde.length === 1 ? " Stelle" : " Stellen") + " zum Nachsehen. Nichts davon ist zwingend falsch: übernimm den Vorschlag, öffne das Spiel, oder hak es als „passt so“ ab." })]);
    ["fehlt", "schief", "beleg", "doppelt"].forEach(function (art) {
      var teil = funde.filter(function (f) { return f.art === art; });
      if (!teil.length) return;
      box.appendChild(h("h4", { style: "margin:10px 0 4px", text: TITEL[art] + " (" + teil.length + ")" }));
      // Die Ueberschrift nannte die volle Zahl, die Liste zeigte hoechstens
      // 40 - wer 47 las und 40 zaehlte, suchte die fehlenden sieben.
      if (teil.length > 40) box.appendChild(h("p", { class: "meta", style: "margin:0 0 6px",
        text: "Die ersten 40 von " + teil.length + ". Hak welche ab oder übernimm Vorschläge, dann rücken die übrigen nach." }));
      teil.slice(0, 40).forEach(function (f) {
        var d = new Date(f.sp.beginn);
        var knoepfe = h("div", { class: "mg-fund-aktion" });
        if (f.loesung) knoepfe.appendChild(h("button", { type: "button", class: "anfrage", text: f.loesung.text,
          onclick: function () { speichereEinsatz(f.sp, f.loesung.aend); rendereAbrechnung(); } }));
        knoepfe.appendChild(h("button", { type: "button", text: "Öffnen",
          onclick: function () { abrechnungPanel = null; abrechnungSprung(f.sp.kennung); rendereAbrechnung(); } }));
        knoepfe.appendChild(h("button", { type: "button", class: "leise", title: "Nicht mehr anzeigen", text: "Passt so",
          onclick: function () { abhaken(f.id); rendereAbrechnung(); } }));
        box.appendChild(h("div", { class: "mg-fund" }, [
          h("b", { text: ctx.amStueck(datum(d) + " · " + f.sp.paarung) }),
          h("small", { text: f.text }),
          knoepfe]));
      });
      if (teil.length > 40) box.appendChild(h("p", { class: "meta", text: "… und " + (teil.length - 40) + " weitere." }));
    });

    var mitLoesung = funde.filter(function (f) { return f.loesung; });
    if (mitLoesung.length > 1) {
      box.appendChild(h("button", { type: "button", class: "mg-neben", style: "margin-top:10px;width:100%",
        text: mitLoesung.length + " Vorschläge auf einmal übernehmen", onclick: function () {
          mitLoesung.forEach(function (f) { speichereEinsatz(f.sp, f.loesung.aend); });
          meldung(mitLoesung.length + " Einträge übernommen. Bitte kurz überfliegen.", "gut");
          rendereAbrechnung();
        } }));
    }
    if (versteckt) box.appendChild(h("button", { type: "button", class: "leise", style: "margin-top:8px",
      text: versteckt + " abgehakt, wieder zeigen",
      onclick: function () { lokalSchreiben("mg_pruef_ok", null); rendereAbrechnung(); } }));
    return box;
  }

  // ---- Schnelleingabe
  //
  // Eine Zeile je Spiel, alles nebeneinander tippbar. Wer eine ganze Saison
  // nachtraegt, will nicht fuer jedes Spiel eine Karte aufklappen.
  function schnellListe(spiele) {
    var box = h("div", { class: "mg-schnellliste" });
    var jetzt = new Date();
    var liste = spiele.filter(function (sp) { return new Date(sp.beginn) <= jetzt; });
    if (!liste.length) return leerBild("i-cal", ["Noch keine vergangenen Spiele in dieser Saison."]);

    box.appendChild(h("div", { class: "mg-schnellkopf" }, [
      h("span", { text: "Spiel" }), h("span", { text: "km" }), h("span", { text: "Betrag" }),
      h("span", { text: "Auslagen" }), h("span", { class: "mg-schnellhaken", text: "✓", title: "bezahlt" })]));

    liste.forEach(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      var d = new Date(sp.beginn);
      var soll = sollBetrag(sp), vor = kmVorschlag(sp);
      function feld(wert, platz, schritt, schluessel) {
        return h("input", { type: "text", inputmode: "decimal",
          value: dezimal(wert), placeholder: platz,
          onchange: function (ev) {
            var aend = {}; aend[schluessel] = zahlAbNull(ev.target.value);
            speichereEinsatz(sp, aend);
            zeile.classList.toggle("erfasst", (einsaetze[sp.kennung] || {}).verguetung != null);
            stufenZahlenNachfuehren();
          },
          onkeydown: function (ev) {
            // Enter springt ins naechste Feld - schneller als tippen und zielen
            if (ev.key !== "Enter") return;
            ev.preventDefault();
            var alle = Array.prototype.slice.call(box.querySelectorAll("input"));
            var i = alle.indexOf(ev.target);
            if (i >= 0 && alle[i + 1]) alle[i + 1].focus();
          } });
      }
      // Bezahlt ist ein eigener Moment - man traegt nach dem Spiel ein
      // und hakt ab, wenn das Geld da ist. Beides passiert aber in
      // derselben Liste, also gehoert der Haken hierher und nicht nur
      // in die Detailansicht.
      var haken = h("input", { type: "checkbox", class: "mg-schnellhaken",
        title: "Als bezahlt abhaken" });
      haken.checked = !!e.bezahlt;
      haken.addEventListener("change", function () {
        speichereEinsatz(sp, { bezahlt: haken.checked ? new Date().toISOString() : null }, true);
        zeile.classList.toggle("bezahlt", haken.checked);
        // Die Zahlen oben (Filterknoepfe und Summen) zaehlen dieses
        // Spiel jetzt anders. Nur einen Zaehler nachzufuehren hiesse,
        // dass er der Summenbox widerspricht - also alles neu, aber an
        // derselben Stelle. Wer zwanzig Spiele durchhakt, soll nicht
        // jedes Mal die Liste suchen muessen.
        var wo = window.scrollY;
        rendereAbrechnung();
        window.scrollTo(0, wo);
      });
      var zeile = h("div", { class: "mg-schnellzeile" + (e.verguetung != null ? " erfasst" : "")
                             + (e.bezahlt ? " bezahlt" : "") }, [
        h("button", { type: "button", class: "mg-schnellspiel", onclick: function () {
          schnellModus = false; abrechnungSprung(sp.kennung); rendereAbrechnung();
        } }, [
          h("b", { text: datum(d) }),
          h("small", { text: ctx.amStueck((sp.liga ? sp.liga + " · " : "") + sp.paarung) })]),
        feld(e.km, vor ? "~" + vor.km : "km", "0.1", "km"),
        feld(e.verguetung, soll != null ? "~" + soll : "€", "0.5", "verguetung"),
        feld(e.auslagen, "€", "0.5", "auslagen"),
        h("label", { class: "mg-hakenfeld", title: "Als bezahlt abhaken" }, [haken])]);
      box.appendChild(zeile);
    });
    return box;
  }

  // Kein Vorschlag - und warum, dafuer gibt es zwei Gruende, die
  // verschieden zu beantworten sind:
  //
  //   Die Liga steht nicht in der ESRW-Ordnung (DNL, Auswahlspiele).
  //   Dann ist der eigene Betrag die Antwort, und beim zweiten Spiel
  //   derselben Liga schlaegt die App ihn wieder vor.
  //
  //   Die Liga steht drin, aber nicht mit dieser Rolle. HSR und LSR
  //   gibt es laut Ordnung nur bei den Herren und in der U20 RL; in
  //   allen anderen Klassen pfeifen Schiedsrichter. Dann fehlt nicht
  //   der Satz, sondern die Einteilung passt nicht zur Klasse - und
  //   "trag den Betrag selbst ein" waere der falsche Rat.
  // Der Kasten in der Spielkarte. Er steht ueber den Feldern und ist
  // auch sichtbar, solange die Karte zu ist - sonst faende ihn nur,
  // wer ohnehin schon nachsieht.
  function abweichungZeile(sp) {
    var ab = abweichung(sp);
    if (!ab) return null;
    var rolle = sp.rolle || "SR", liga = sp.liga || "dieser Liga";
    var box = h("div", { class: "mg-abweichung" });
    box.appendChild(h("b", { text: "Die Ordnung sagt " + euro(ab.soll) }));
    box.appendChild(h("p", { text: "Eingetragen " + euro(ab.ist) + ". Als " + rolle
      + " in " + liga + " sind " + euro(ab.soll) + " vorgesehen." }));
    var setzen = h("button", { type: "button", class: "mg-haupt",
      text: "Auf " + euro(ab.soll) + " setzen", onclick: function () {
        // herkunft "ordnung": der Wert kommt wieder aus der Ordnung,
        // nicht aus einer Eingabe - so lernt gelerntBauen() ihn nicht.
        speichereEinsatz(sp, { verguetung: ab.soll, herkunft: { verguetung: "ordnung" } });
        kurzMeldung("Auf " + euro(ab.soll) + " gesetzt ✓", "gut");
        rendereAbrechnung();
      } });
    var lassen = h("button", { type: "button", class: "mg-neben",
      title: "Gilt ab sofort für " + rolle + " in " + liga + ", auch bei künftigen Spielen",
      text: "So lassen", onclick: function () {
        // Eine eigene Regel statt eines neuen Feldes: sie schweigt den
        // Hinweis dauerhaft, steht sichtbar in den Einstellungen und
        // laesst sich dort wieder loeschen.
        var r = regeln(), liste = Object.assign({}, r.liga);
        liste[ligaSchluessel(sp)] = ab.ist;
        regelnSpeichern(liste, r.halle).then(function () {
          kurzMeldung("Als eigener Satz für " + rolle + " in " + liga + " gemerkt ✓", "gut");
          rendereAbrechnung();
        });
      } });
    box.appendChild(h("div", { class: "mg-abweich-knoepfe" }, [setzen, lassen]));
    return box;
  }

  // Wer den Betrag in der Karte von Hand richtigstellt, soll den
  // Kasten nicht weiter sehen - und wer ihn falsch eintraegt, sofort.
  function abweichungNachfuehren(zeile, sp) {
    if (!zeile) return;
    var alt = zeile.querySelector(".mg-abweichung");
    var neu = abweichungZeile(sp);
    var details = zeile.querySelector(".mg-details");
    if (alt) alt.remove();
    if (neu && details) zeile.insertBefore(neu, details);
    zeile.classList.toggle("abweicht", !!neu);
  }

  function satzLueckeZeile(sp) {
    if (new Date(sp.beginn) >= new Date()) return null;
    // sollBetrag() statt regelBetrag/grundgebuehr: gemessen im
    // Browser-Durchgang stand der Hinweis sonst viermal untereinander
    // in derselben Liga, obwohl die App nach dem ersten Eintrag schon
    // aus Gewohnheit vorschlug (gelerntBetrag). Wo ein Vorschlag kommt,
    // ist nichts zu erklaeren.
    if (sollBetrag(sp) != null) return null;
    var rolle = sp.rolle || "SR", liga = sp.liga || "diese Liga";
    var einD = ligaEinordnen(sp.liga);
    if (einD && einD.klasse === "deb") {
      return h("div", { class: "meta mg-satzluecke" }, [
        "Für " + liga + " mit " + (sp.system || 2) + " Schiedsrichtern nennt die DEB-Ordnung keinen Satz als " + rolle
        + ". Trag den Betrag von Hand ein."]);
    }
    // Klasse bekannt, Rolle dort nicht vorgesehen
    if (rolle !== "SR" && ligaEinordnen(sp.liga)) {
      var alsSr = sollBetrag(Object.assign({}, sp, { rolle: "SR" }));
      var uebernehmen = alsSr == null ? null : h("button", { type: "button", class: "mg-neben mg-satz-uebernehmen",
        text: "SR-Satz übernehmen: " + euro(alsSr),
        onclick: function () {
          speichereEinsatz(sp, { verguetung: alsSr });
          kurzMeldung(euro(alsSr) + " eingetragen ✓", "gut");
          rendereAbrechnung();
        } });
      return h("div", { class: "meta mg-satzluecke" }, [
        "In " + liga + " sieht die Gebührenordnung nur Schiedsrichter vor, kein " + rolle
        + ". Stimmt die Rolle? Sonst trag den Betrag von Hand ein oder nimm den Satz für SR.", uebernehmen]);
    }
    var merken = h("button", { type: "button", class: "textknopf",
      title: "Gilt ab dem nächsten Spiel als " + rolle + " in " + liga,
      text: "Diesen Betrag für " + rolle + " in " + liga + " merken",
      onclick: function () {
        var wert = (einsaetze[sp.kennung] || {}).verguetung;
        if (wert == null) { kurzMeldung("Erst einen Betrag eintragen, dann merken.", "warn"); return; }
        var r = regeln(), neu = Object.assign({}, r.liga);
        neu[ligaSchluessel(sp)] = wert;
        merken.disabled = true;
        regelnSpeichern(neu, r.halle).then(function () {
          kurzMeldung(euro(wert) + " gilt jetzt als " + rolle + " in " + liga + ".", "gut");
          rendereAbrechnung();
        }, function (f) { merken.disabled = false; meldung("Nicht gespeichert: " + fehlerText(f), "warn"); });
      } });
    return h("div", { class: "meta mg-satzluecke" }, [
      "Für " + rolle + " in " + liga + " kennt die App keinen Satz. Bitte selbst eintragen. ", merken]);
  }

  function eintrag(sp) {
    var e = einsaetze[sp.kennung] || {};
    var d = new Date(sp.beginn);
    var vorschlag = kmVorschlag(sp);
    var gebuehr = sollBetrag(sp);
    var vergangen = d < new Date();

    var km = h("input", { type: "text", inputmode: "decimal",
      value: dezimal(e.km), placeholder: vorschlag ? "~" + dezimal(vorschlag.km) : "km",
      onchange: function (ev) { speichereEinsatz(sp, { km: zahlAbNull(ev.target.value) }); stufenZahlenNachfuehren(); } });
    var verg = h("input", { type: "text", inputmode: "decimal",
      value: dezimal(e.verguetung), placeholder: gebuehr != null ? "~" + dezimal(gebuehr) : "€",
      onchange: function (ev) { speichereEinsatz(sp, { verguetung: zahlAbNull(ev.target.value) }); abweichungNachfuehren(zeile, sp); stufenZahlenNachfuehren(); } });
    var ausl = h("input", { type: "text", inputmode: "decimal", class: "mg-auslagen",
      value: dezimal(e.auslagen), placeholder: "€",
      onchange: function (ev) { speichereEinsatz(sp, { auslagen: zahlAbNull(ev.target.value) }); } });
    var ausf = h("input", { type: "checkbox", onchange: function (ev) { speichereEinsatz(sp, { ausgefallen: ev.target.checked }, true); } });
    ausf.checked = !!e.ausgefallen;
    var ueb = h("input", { type: "checkbox", onchange: function (ev) { speichereEinsatz(sp, { uebergreifend: ev.target.checked }, true); } });
    ueb.checked = !!e.uebergreifend;
    var notiz = h("input", { type: "text", value: e.notiz || "", placeholder: "Notiz",
      onchange: function (ev) { speichereEinsatz(sp, { notiz: ev.target.value.trim() || null }); } });
    var verpf = h("input", { type: "text", inputmode: "decimal", value: dezimal(e.verpflegung), placeholder: (profil.verpflegung_modus || "aus") === "aus" ? "" : "14",
      onchange: function (ev) { speichereEinsatz(sp, { verpflegung: zahlAbNull(ev.target.value) }); } });

    var b = betragFuer(sp, e);
    // Fassung 353: steht das Spiel auf einer Rechnung, traegt die Karte
    // deren Nummer, und ein Tipp fuehrt dorthin. Bezahlt ist der Chip
    // gruen und ersetzt die Marke "bezahlt" - zwei Pillen passten bei
    // 375 px nicht neben Betrag und Kamera.
    var rgDa = aufRechnung ? rechnungFuerSpiel(sp) : null;
    var rgChip = rgDa && rgDa.nummer ? h("button", { type: "button", class: "mg-status mg-rgchip" + (e.bezahlt ? " bezahlt" : ""),
      title: "Rechnung " + rgDa.nummer + (e.bezahlt ? ", abgehakt am " + new Date(e.bezahlt).toLocaleDateString("de-DE") : ", noch offen") + ": zeigen",
      "aria-label": "Rechnung " + rgDa.nummer + (e.bezahlt ? ", bezahlt" : ", offen") + " zeigen",
      text: (e.bezahlt ? "✓ " : "") + "Nr. " + rgDa.nummer,
      onclick: function () { rechnungZeigen([rgDa.id], sp.kennung); } }) : null;
    // Beleg-Foto direkt aus der Zeile: Kamera oeffnet sich, Bild wird verkleinert hochgeladen
    // Der Scanner: Ecken erkannt, gerade gezogen, mehrere
    // Seiten in einem Rutsch. Ohne Kamera faellt er selbst auf die
    // Fotoauswahl zurueck.
    var fotoKnopf = h("button", { type: "button", class: "mg-foto", title: "Beleg scannen", "aria-label": "Beleg scannen", onclick: function () { belegAufnehmen(sp, zeile); } }, [ikone("i-kamera"), h("span", { class: "mg-beleg-zahl" + ((e.belege || []).length ? "" : " versteckt"), text: String((e.belege || []).length || "") })]);
    var details = h("div", { class: "mg-details versteckt" });
    var wahl = h("input", { type: "checkbox", class: "check mg-wahl" }); wahl.checked = !!auswahl[sp.kennung];
    wahl.addEventListener("change", function () { if (wahl.checked) auswahl[sp.kennung] = sp; else delete auswahl[sp.kennung]; zeile.classList.toggle("gewaehlt", wahl.checked); auswahlLeiste(); });
    var zeile = h("div", { class: "spiel karte mg-eintrag" + (vergangen ? "" : " war") + (b.betrag != null ? " erfasst" : "") + (e.bezahlt ? " bezahlt" : "") + (auswahl[sp.kennung] ? " gewaehlt" : "") + (sp.liga && ctx.ligaFarbe ? " mit-liga" : ""),
      style: sp.liga && ctx.ligaFarbe ? "--liga-linie:" + ctx.ligaFarbe(sp.liga).punkt : null, "data-kennung": sp.kennung.replace(/"/g, "") }, [
      h("div", { class: "mg-kopf", onclick: function (ev) { if (ev.target.closest("input, button, a, label")) return; if (zeile._gewischt) return; if (auswahlModus) { wahl.checked = !wahl.checked; wahl.dispatchEvent(new Event("change")); return; } details.classList.toggle("versteckt"); zeile.classList.toggle("offen", !details.classList.contains("versteckt")); } }, [
        h("div", { class: "mg-wahlfeld" + (auswahlModus ? "" : " versteckt") }, [wahl]),
        h("div", { class: "kopfzeile" }, [
          h("span", { class: "datum", text: ctx.amStueck(datum(d) + " · " + uhr(d) + " Uhr" + (zeitzuschlag(sp) ? " +20 %" : "") + (sp.privat ? " · selbst eingetragen" : "")) }),
          rolleBadge((sp.rolle || "") + (sp.system >= 3 ? " · " + sp.system + "er" : ""))
        ]),
        ctx.paarungSetzen(h("div", { class: "paarung", text: sp.liga ? sp.liga + ": " : "" }), sp.paarung),
        h("div", { class: "mg-summe" + (vergangen ? " mit-kamera" : "") }, [
          h("span", { class: "meta mg-betrag-kurz" + (b.betrag == null && vergangen ? " fehlt" : ""),
            text: b.betrag != null ? euro(b.betrag) + (e.km != null ? " · " + dezimal(e.km) + " km" : "") : "Betrag fehlt" }),
          // Nur, wo nach dem Bestaetigen nichts mehr fehlt: an einer Karte
          // mit "Betrag fehlt" bestaetigte der Knopf allein die Kilometer,
          // und die Karte blieb in "Pruefen" liegen - als haette der Tipp
          // nicht gewirkt.
          gerechnetText(e) && !hatLuecke(sp) ? h("button", { type: "button", class: "mg-status gerechnet",
            // "Vorschlag" sagte, was es ist, nicht was der Tipp tut
            title: gerechnetText(e), text: "Bestätigen",
            onclick: function () { speichereEinsatz(sp, { herkunft: null }); kurzMeldung("Als geprüft vermerkt ✓", "gut"); ausPruefenGleiten(sp); } }) : null,
          rgChip || (e.bezahlt ? h("span", { class: "mg-status bezahlt", title: "Abgehakt am " + new Date(e.bezahlt).toLocaleDateString("de-DE"), text: "bezahlt" }) : null),
          vergangen ? fotoKnopf : null,
          // "Details" klang nach Nachschlagen. Dahinter liegen die
          // Felder fuer Kilometer, Verguetung und Auslagen.
          // Kurz, damit die Zeile auch mit "Bestaetigen" und Kamera passt -
          // vorher brach sie bei 375 px um und jede Karte wurde hoeher.
          h("span", { class: "meta mg-auf", text: b.betrag != null ? "Ändern ›" : "Eintragen ›" })
        ])
      ]),
      details
    ]);
    // Vor die Details, damit der Hinweis auch an der zugeklappten
    // Karte steht - er ist der Grund, warum das Spiel in "Prüfen" liegt.
    var abw = abweichungZeile(sp);
    if (abw) { zeile.insertBefore(abw, details); zeile.classList.add("abweicht"); }
    // Je Spiel eine Rechnung: was abgerechnet werden kann, rechnet man
    // an der Karte ab - ein Tipp, ohne das Formular. Erst wenn die
    // Rechnungsliste da ist, sonst stuende der Knopf auch an Spielen,
    // die schon eine Rechnung haben.
    if (aufRechnung && zumAbrechnen(sp)) {
      var rk = h("button", { type: "button", class: "mg-haupt", text: "Rechnung schreiben",
        title: "Rechnung für dieses Spiel mit eigener Nummer, Anschrift aus der Vereinsliste" });
      rk.addEventListener("click", function () { einzelRechnung(sp, rk); });
      zeile.insertBefore(h("div", { class: "mg-kartenrechnung" }, [rk]), details);
    }
    // Fassung 368: "Ohne Rechnung abhaken" stand an jeder Karte. Gebraucht
    // wird es selten - es liegt jetzt darin, neben "Vormerken".
    var ohneRg = aufRechnung && ohneRechnungMoeglich(sp) ? h("div", { class: "zweit" }, [
      h("button", { type: "button", text: "Ohne Rechnung abhaken",
        title: "Kein Papier nötig (bar bezahlt, vom Verband überwiesen), das Spiel ist erledigt",
        onclick: function () { ohneRechnungAbhaken(sp); } })]) : null;
    details.appendChild(h("div", { class: "meta", text: (sp.halle || "Halle unbekannt") +
        (vorschlag && vorschlag.art === "route" ? " · " + dezimal(vorschlag.km) + " km Straße" : "")
        + (ctx.spielNr ? " · Spiel-ID " + ctx.spielNr(sp.kennung) : "") }));
    [
      h("div", { class: "mg-felder" }, [
        h("label", {}, ["km einfach", km]), h("label", {}, ["Vergütung €", verg]), h("label", {}, ["Auslagen €", ausl])
      ]),

      h("div", { class: "mg-schalter" }, [
        h("label", { class: "mg-check", title: "Du warst da, gespielt wurde nicht. Die Ordnung sieht dafür die halbe Gebühr vor" },
          [ausf, " vor Ort ausgefallen (halbe Gebühr)"]),
        uebergreifendMoeglich(sp) && (uebergreifendZeigen() || e.uebergreifend)
          ? h("label", { class: "mg-check" }, [ueb, " übergreifend"]) : null
      ]),
      h("div", { class: "mg-felder" }, [h("label", { class: "mg-notiz" }, ["Notiz", notiz]), (profil.verpflegung_modus || "aus") !== "aus" || e.verpflegung != null ? h("label", { title: "Verpflegungsmehraufwand, 14 € ab 8 Std. Abwesenheit" }, ["Verpflegung €", verpf]) : null]),
      h("div", { class: "mg-belege" }),
      h("div", { class: "mg-betrag" }, [aufstellung(sp, e, b)]),
      satzLueckeZeile(sp),
      // Direkt von hier auf die Gebuehrenabrechnung - und, wenn es schon
      // eine gibt, dieselbe Rechnung noch einmal als PDF.
      // Die Nebensachen in einer Zeile, als Textknoepfe. Vorher drei
      // volle Kaesten untereinander, 150 px, so laut wie der Hauptknopf.
      h("div", { class: "mg-kartenaktionen" },
        [rechnungZeile(sp), ohneRg || bezahltZeile(sp), ausfallZeile(sp)].filter(Boolean)),
      sp.privat ? h("div", { class: "zweit" }, [h("button", { type: "button", style: "color:var(--rot)", text: "Eintrag löschen", onclick: function weiter() {
        if (!gefragt(weiter, this, arguments)("Dieses selbst eingetragene Spiel samt Abrechnung und Belegen löschen?")) return;
        var belege = (einsaetze[sp.kennung] || {}).belege || [];
        var korb = null;
        Promise.resolve(sb.from("einsaetze").select("*").eq("user_id", session.user.id).eq("kennung", sp.kennung).maybeSingle()).then(function (rz) {
          // Noch nicht auf dem Server: dann gibt es nichts aufzuheben
          return rz && rz.data ? wegwerfen("spiel", "Spiel " + (sp.paarung || "") + ", " + new Date(sp.beginn).toLocaleDateString("de-DE"), rz.data, belege.map(function (p) { return "belege/" + p; })) : { drin: false };
        }).then(function (kw) {
          korb = kw;
          return kw && !kw.drin && belege.length ? sb.storage.from("belege").remove(belege) : null;
        })
          // Verwaiste Dateien bleiben liegen und zaehlen weiter - das soll man erfahren
          .then(function (rb) { if (rb && rb.error) meldung("Die Belegdateien blieben liegen: " + fehlerText(rb.error), "warn"); },
                function (eb) { meldung("Die Belegdateien blieben liegen: " + fehlerText(eb), "warn"); })
          .then(function () { return korb ? sb.from("einsaetze").delete().eq("user_id", session.user.id).eq("kennung", sp.kennung) : null; })
          .then(function (rd) {
            if (!korb) return;
            if (rd && rd.error) { if (korb.drin) korb.zurueck(); meldung("Eintrag konnte nicht gelöscht werden: " + fehlerText(rd.error), "warn"); return; }
            delete einsaetze[sp.kennung]; rendereAbrechnung();
            if (korb.drin) kurzMeldung("Liegt im Papierkorb ✓", "gut");
          })
          .catch(function (ed) { meldung("Eintrag konnte nicht gelöscht werden: " + fehlerText(ed), "warn"); });
      } })]) : null
    ].forEach(function (x) { if (x) details.appendChild(x); });

    zeile.querySelector(".rolle").className = "rolle " + (sp.rolle || "");
    belegeRendern(sp, zeile);
    // Langes Druecken (oder Rechtsklick) startet die Mehrfachauswahl
    var timer = null;
    zeile.addEventListener("touchstart", function () { timer = setTimeout(function () { auswahlStarten(sp); }, 550); }, { passive: true });
    ["touchend", "touchmove", "touchcancel"].forEach(function (ev) { zeile.addEventListener(ev, function () { clearTimeout(timer); }, { passive: true }); });
    zeile.addEventListener("contextmenu", function (ev) { ev.preventDefault(); auswahlStarten(sp); });
    // Wischen: nach rechts bestaetigt die Vorschlaege der App, nach links
    // klappt die Karte auf. Nur bei klar waagrechter Bewegung - senkrecht
    // bleibt Scrollen. Das Wischen zwischen den Reitern laesst die Karte
    // dafuer in Ruhe (data-eigenes-wischen).
    zeile.setAttribute("data-eigenes-wischen", "1");
    var wx = null, wy = 0, wDx = 0, wAn = false;
    zeile.addEventListener("touchstart", function (ev) {
      wx = null;
      if (auswahlModus || ev.touches.length !== 1 || ev.target.closest("input, textarea, select")) return;
      wx = ev.touches[0].clientX; wy = ev.touches[0].clientY; wDx = 0; wAn = false;
    }, { passive: true });
    // Waehrend des Wischens waechst von der Seite eine Flaeche herein, die
    // sagt, was beim Loslassen passiert - erst als Ankuendigung, ab der
    // Schwelle als "Loslassen: ...". Bis Fassung 305 verschob sich nur die
    // Karte, und man musste raten.
    var hinweis = null;
    function hinweisSetzen(dx) {
      if (!hinweis) { hinweis = h("div", { class: "mg-wischhinweis", "aria-hidden": "true" }); zeile.appendChild(hinweis); }
      var rechts = dx > 0, weit = Math.abs(dx) > 70;
      var geht = rechts ? !!gerechnetText(einsaetze[sp.kennung]) : true;
      var offenJetzt = !details.classList.contains("versteckt");
      hinweis.className = "mg-wischhinweis " + (rechts ? "links-rein" : "rechts-rein")
        + (geht ? (rechts ? " gut" : " auf") : " nichts") + (weit ? " weit" : "");
      // Ab der Schwelle springt die Flaeche auf, damit der ganze Satz
      // lesbar ist - mitwachsend schnitt sie "Loslassen: bes…" ab.
      hinweis.style.width = (weit ? zeile.clientWidth * 0.74 : Math.min(Math.abs(dx) * 1.4, zeile.clientWidth * 0.6)) + "px";
      hinweis.textContent = rechts
        ? (geht ? (weit ? "Loslassen: bestätigen ✓" : "✓ Bestätigen") : "Nichts zu bestätigen")
        : (weit ? (offenJetzt ? "Loslassen: zuklappen" : "Loslassen: aufklappen") : (offenJetzt ? "Zuklappen" : "Aufklappen ›"));
    }
    function hinweisWeg() { if (hinweis) { hinweis.remove(); hinweis = null; } }
    zeile.addEventListener("touchmove", function (ev) {
      if (wx === null) return;
      var dx = ev.touches[0].clientX - wx, dy = ev.touches[0].clientY - wy;
      if (!wAn) {
        if (Math.abs(dx) < 14) return;
        if (Math.abs(dy) > Math.abs(dx)) { wx = null; return; }
        wAn = true; zeile.classList.add("wischt");
      }
      wDx = Math.max(-130, Math.min(130, dx));
      hinweisSetzen(wDx);
    }, { passive: true });
    function wischEnde() {
      if (wx === null) return;
      wx = null;
      if (!wAn) return;
      zeile.classList.remove("wischt");
      hinweisWeg();
      zeile._gewischt = true; setTimeout(function () { zeile._gewischt = false; }, 400);
      if (wDx > 70) {
        if (gerechnetText(einsaetze[sp.kennung])) {
          speichereEinsatz(sp, { herkunft: null });
          var gr = zeile.querySelector(".mg-status.gerechnet"); if (gr) gr.remove();
          kurzMeldung("Bestätigt ✓", "gut");
          stufenZahlenNachfuehren();
        } else kurzMeldung("Hier ist nichts zu bestätigen.", "");
      } else if (wDx < -70) {
        details.classList.toggle("versteckt");
        zeile.classList.toggle("offen", !details.classList.contains("versteckt"));
      }
    }
    zeile.addEventListener("touchend", wischEnde, { passive: true });
    zeile.addEventListener("touchcancel", function () { wx = null; zeile.classList.remove("wischt"); hinweisWeg(); }, { passive: true });
    return zeile;
  }

  // Fuer den Hinweis auf der Startseite: vergangene Spiele der letzten
  // `tage` Tage ohne eingetragene Verguetung. Je Spiel kommt der Sollbetrag
  // mit, damit die Handlungszeile im neuen Design die Zahlen nennen kann.
  // Geschriebene Rechnungen, auf die seit "tage" Tagen kein Geld kam.
  // Fuer die Startseite - in der Abrechnung stehen sie zwar, aber nur,
  // wenn man nachsieht. Offen heisst: kein gezahlt_am, und nicht jedes
  // Spiel darauf von Hand abgehakt.
  function offeneRechnungen(slug, tage) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return [];
      return ladeProfil().then(function () {
        if (!profil || profil.slug !== slug) return [];
        // Die Startseite fragt erst offeneAbrechnungen() - die Einsaetze
        // sind dann geladen. Nur ohne sie noch einmal holen.
        var vorher = Object.keys(einsaetze || {}).length ? Promise.resolve() : ladeEinsaetze();
        return vorher.then(rechnungenLaden).then(function (liste) {
          var grenze = Date.now() - (tage || 30) * 86400000;
          if (!liste.stand) zahlungNachtragen(liste);
          return (liste || []).filter(function (rg) {
            if (!rg.datum || !rechnungOffen(rg)) return false;
            return new Date(rg.datum).getTime() <= grenze;
          }).map(function (rg) {
            return { nummer: rg.nummer, betrag: Number(rg.betrag) || 0, datum: rg.datum };
          });
        });
      });
    }).catch(function () { return []; });
  }
  // Der Sprung von der Startseite in den Schritt "Geld".
  function geldZeigen() {
    anfangGesetzt = true;
    nurOffene = false; nurUnbezahlt = false; nurOhneRechnung = false; nurErledigt = false;
    nurUnterwegs = true;
  }

  function offeneAbrechnungen(slug, tage) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return [];
      return ladeProfil().then(function () {
        if (!profil || profil.slug !== slug) return [];
        return ladeEinsaetze().then(function () {
          var person = ctx.personMit(slug);
          if (!person) return [];
          var grenze = Date.now() - (tage || 21) * 86400000;
          // Fassung 342: Gezaehlt wurden nur Spiele ohne Betrag. Die
          // Abrechnung traegt Betraege aber selbst ein - danach stand auf
          // Start "1 Spiel abrechnen", in der Abrechnung "12 warten auf ihre
          // Rechnung". Jetzt: gespielt, nicht abgehakt, keine Rechnung.
          return rechnungenLaden().then(function (rgs) {
            if (rgs && rgs.fehler) return [];
            var drauf = {};
            (rgs || []).forEach(function (rg) { (rg.kennungen || []).forEach(function (k) { drauf[k] = 1; }); });
            return person.spiele.filter(function (s) {
              if (!s.vergangen || new Date(s.beginn).getTime() < grenze) return false;
              var k = kennungVon(s), e = einsaetze[k];
              // Abgehakt heisst erledigt, auch ohne Betrag - bis Fassung 318
              // blieb der Hinweis bei solchen Spielen drei Wochen stehen.
              if (e && e.bezahlt) return false;
              return !drauf[k];
            }).map(function (s) {
              var e = einsaetze[kennungVon(s)];
              var b = e && e.verguetung != null ? betragFuer(s, e).betrag : sollBetrag(s);
              return { text: datum(new Date(s.beginn)) + " " + s.paarung,
                       betrag: b, betragText: b != null ? euro(b) : null };
            });
          });
        });
      });
    }).catch(function () { return []; });
  }

  // --------------------------------------------------------- Tauschboerse
  //
  // Gesuche sehen alle angemeldeten Mitglieder. Wer helfen kann, meldet
  // "Ich kann" - der Suchende sieht die Namen und regelt den Rest mit dem
  // Obmann, der die Einteilung aendern muss.

  function gesuchAnlegen(spiel, ich) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return false;
      return ladeProfil().then(function () {
        if (!profil || !profil.slug || !frei()) return false;
        var zeile = { user_id: session.user.id, slug: profil.slug, name: profil.name || (ich && ich.name) || profil.slug,
                      kennung: kennungVon(spiel), beginn: spiel.beginn, liga: spiel.liga || null, paarung: spiel.paarung,
                      halle: spiel.halle || null, rolle: spiel.rolle || null, status: "offen" };
        return sb.from("gesuche").upsert(zeile, { onConflict: "user_id,kennung" }).then(function (r) { return !r.error; });
      });
    }).catch(function () { return false; });
  }

  function ladeGesuche() {
    var ab = new Date(Date.now() - 6 * 3600000).toISOString();
    return sb.from("gesuche").select("*").gte("beginn", ab).order("beginn").then(function (r) {
      if (r.error) throw r.error;
      var gesuche = r.data || [];
      if (!gesuche.length) return { gesuche: [], angebote: {} };
      return sb.from("angebote").select("*").in("gesuch_id", gesuche.map(function (g) { return g.id; })).then(function (a) {
        if (a.error) throw a.error;
        var je = {};
        (a.data || []).forEach(function (x) { (je[x.gesuch_id] = je[x.gesuch_id] || []).push(x); });
        return { gesuche: gesuche, angebote: je };
      });
    });
  }

  function zeigeTausch() {
    leeren(inhalt);
    inhalt.appendChild(skelett(3));
    ladeGesuche().then(function (d) {
      // Eigene Gesuche, bei denen esrw.de inzwischen jemand anderen fuehrt
      var spieleVon = {};
      (ctx.daten.spiele || []).forEach(function (sp) { spieleVon[kennungVon(sp)] = sp; });
      var erledigen = d.gesuche.filter(function (g) {
        if (g.status !== "offen" || g.user_id !== session.user.id) return false;
        var sp = spieleVon[g.kennung];
        return !!(sp && sp.besetzung && sp.besetzung.length && sp.besetzung.every(function (b) { return b.slug !== g.slug; }));
      });
      if (erledigen.length) {
        return Promise.all(erledigen.map(function (g) {
          // Frueher galt das Gesuch schon vor der Antwort als erledigt - beim
          // naechsten Aufruf stand es wieder offen da, ohne ein Wort dazu
          return sb.from("gesuche").update({ status: "erledigt", erledigt_am: new Date().toISOString() }).eq("id", g.id)
            .then(function (r) { if (!r.error) g.status = "erledigt"; return !r.error; })
            .catch(function () { return false; });
        })).then(function (oks) {
          var gut = oks.filter(Boolean).length;
          if (gut) kurzMeldung("Auf esrw.de steht schon jemand anderes, " + gut + " Gesuch(e) als erledigt markiert.", "gut");
          if (gut < oks.length) meldung((oks.length - gut) + " Gesuch(e) konnten nicht als erledigt markiert werden.", "warn");
          return d;
        });
      }
      return d;
    }).then(function (d) {
      if (reiter !== "tausch") return;
      leeren(inhalt);
      var offen = d.gesuche.filter(function (g) { return g.status !== "erledigt"; });
      var erledigt = d.gesuche.filter(function (g) { return g.status === "erledigt"; });

      inhalt.appendChild(h("h3", { class: "abschnitt", text: "Offene und vereinbarte Gesuche" }));
      if (!offen.length) inhalt.appendChild(leerBild("i-swap", ["Gerade sucht niemand Ersatz."]));
      offen.forEach(function (g) { inhalt.appendChild(gesuchKarte(g, d.angebote[g.id] || [])); });

      inhalt.appendChild(h("h3", { class: "abschnitt", text: "Eigenes Gesuch einstellen" }));
      var person = ctx.personMit(profil.slug);
      var kommend = person ? person.spiele.filter(function (s) { return !s.vergangen; }) : [];
      var schonOffen = {}; offen.forEach(function (g) { if (g.user_id === session.user.id) schonOffen[g.kennung] = 1; });
      kommend = kommend.filter(function (s) { return !schonOffen[kennungVon(s)]; });
      if (!kommend.length) {
        inhalt.appendChild(h("p", { class: "meta", text: "Du hast kein kommendes Spiel, das nicht schon drinsteht." }));
      } else {
        var wahl = h("select", { class: "mg-select" }, kommend.map(function (s, i) {
          var dd = new Date(s.beginn);
          return h("option", { value: String(i), text: datum(dd) + " " + uhr(dd) + " · " + (s.liga ? s.liga + " " : "") + s.paarung });
        }));
        var text = h("input", { type: "text", placeholder: "Hinweis, etwa „gern nachmittags“", maxlength: "200" });
        var knopf = h("button", { type: "button", class: "mg-haupt", text: "In die Tauschbörse stellen", onclick: function () {
          var s = kommend[parseInt(wahl.value, 10)];
          knopf.disabled = true;
          gesuchAnlegen(s, person).then(function (ok) {
            if (!ok) { knopf.disabled = false; meldung("Konnte nicht eingestellt werden.", "warn"); return; }
            if (text.value.trim()) return sb.from("gesuche").update({ text: text.value.trim() }).eq("user_id", session.user.id).eq("kennung", kennungVon(s)).then(ging);
          }).then(function () { kurzMeldung("Eingestellt ✓", "gut"); zeigeTausch(); });
        } });
        inhalt.appendChild(h("div", { class: "melde karte" }, [h("div", { class: "mg-form" }, [wahl, text, knopf])]));
      }

      // Krank oder verhindert: alles auf einmal, statt Spiel fuer Spiel
      if (kommend.length) {
        var tage = h("select", { class: "mg-select" }, [
          h("option", { value: "3", text: "die nächsten 3 Tage" }),
          h("option", { value: "7", text: "die nächsten 7 Tage", selected: true }),
          h("option", { value: "14", text: "die nächsten 14 Tage" }),
          h("option", { value: "0", text: "alles, was ansteht" })
        ]);
        var grund = h("input", { type: "text", maxlength: "200", placeholder: "Grund, etwa „krank“" });
        function betroffene() {
          var n = parseInt(tage.value, 10) || 0;
          var bis = n ? Date.now() + n * 86400000 : Infinity;
          return kommend.filter(function (s) { return new Date(s.beginn).getTime() <= bis; });
        }
        var zahl = h("p", { class: "meta", style: "margin:0 0 6px" });
        function zahlNeu() {
          var n = betroffene().length;
          zahl.textContent = n ? n + (n === 1 ? " Spiel wird eingestellt." : " Spiele werden eingestellt.")
                               : "In dem Zeitraum steht nichts an.";
        }
        tage.addEventListener("change", zahlNeu); zahlNeu();
        var krankKnopf = h("button", { type: "button", class: "mg-neben", text: "Alle auf einmal ausschreiben", onclick: function weiter() {
          var liste = betroffene();
          if (!liste.length) { meldung("In dem Zeitraum steht nichts an.", "warn"); return; }
          if (!gefragt(weiter, this, arguments)(liste.length + (liste.length === 1 ? " Spiel" : " Spiele") + " in die Tauschbörse stellen?\n\n"
                       + liste.map(function (s) { var d = new Date(s.beginn); return "· " + datum(d) + " " + uhr(d) + " " + s.paarung; }).join("\n")
                       + "\n\nDas ersetzt nicht die Absprache mit dem Obmann.")) return;
          krankKnopf.disabled = true;
          var text = grund.value.trim();
          liste.reduce(function (kette, s) {
            return kette.then(function () {
              return gesuchAnlegen(s, person).then(function (ok) {
                if (ok && text) return speichern(sb.from("gesuche").update({ text: text }).eq("user_id", session.user.id).eq("kennung", kennungVon(s)));
              });
            });
          }, Promise.resolve()).then(function () {
            kurzMeldung(liste.length + (liste.length === 1 ? " Spiel eingestellt ✓" : " Spiele eingestellt ✓") + " Die Kollegen sehen sie sofort.", "gut");
            zeigeTausch();
          });
        } });
        inhalt.appendChild(h("h3", { class: "abschnitt", text: "Krank oder verhindert" }));
        inhalt.appendChild(h("div", { class: "melde karte" }, [
          h("p", { class: "meta", style: "margin:0 0 8px", text: "Schreibt alle deine Spiele im gewählten Zeitraum auf einmal aus. "
            + "Sag dem Obmann trotzdem Bescheid, eintragen muss er." }),
          h("div", { class: "mg-form" }, [tage, zahl, grund, krankKnopf])
        ]));
      }

      if (erledigt.length) {
        var box = h("details", { class: "karte" }, [h("summary", { text: "Erledigt (" + erledigt.length + ")" })]);
        erledigt.forEach(function (g) { box.appendChild(gesuchKarte(g, d.angebote[g.id] || [])); });
        inhalt.appendChild(box);
      }
      inhalt.appendChild(h("p", { class: "meta mg-fuss", text: "Die Tauschbörse ersetzt nicht die Absprache mit dem Obmann, " +
        "wer übernimmt, muss auf esrw.de eingeteilt werden. Sie zeigt nur, wer könnte." }));
    }).catch(function (e) { if (reiter === "tausch") nichtGeladen(inhalt, "Die Tauschbörse ließ sich gerade nicht laden.", e, zeigeTausch); });
  }

  function gesuchKarte(g, angebote) {
    var d = new Date(g.beginn), meins = g.user_id === session.user.id;
    var meinAngebot = angebote.filter(function (a) { return a.user_id === session.user.id; })[0];
    var karte = h("div", { class: "gesuch karte" + (g.status !== "offen" ? " war" : "") }, [
      h("div", { class: "kopfzeile" }, [
        h("span", { class: "datum", text: datum(d) + " · " + uhr(d) + " Uhr" }),
        rolleBadge(g.rolle)
      ]),
      h("div", { class: "paarung" }, [h("a", { href: "#spiel/" + encodeURIComponent(g.kennung), style: "color:inherit;text-decoration:none", text: ctx.amStueck((g.liga ? g.liga + ": " : "") + (g.paarung || "")) })]),
      h("div", { class: "meta", text: (g.halle || "Halle unbekannt") + " · Tipp auf den Namen öffnet das Spiel" }),
      h("div", { class: "wer", text: (meins ? "Du suchst" : g.name + " sucht") + " Ersatz" + (g.text ? ": „" + g.text + "“" : "") })
    ]);
    var ang = h("div", { class: "angebote" });
    if (g.status === "vereinbart") {
      ang.appendChild(h("div", { class: "hinweis gut", style: "margin:8px 0 0" }, [ikone("i-check"),
        h("span", { text: "Vereinbart mit " + (g.vereinbart_name || "?") + ". Der Obmann muss noch umteilen. Sobald esrw.de den neuen Namen zeigt, wird das Gesuch von selbst erledigt." })]));
    } else if (angebote.length) {
      ang.appendChild(document.createTextNode(meins ? "Angebote, eins annehmen: " : "Könnte: "));
      angebote.forEach(function (a) {
        var chip = h("span", { text: a.name + (a.text ? " (" + a.text + ")" : "") });
        if (meins && g.status === "offen") {
          chip.style.cursor = "pointer"; chip.title = "Dieses Angebot annehmen";
          chip.appendChild(h("b", { text: " · annehmen", style: "font-weight:800" }));
          chip.addEventListener("click", function () { angebotAnnehmen(g, a); });
        }
        ang.appendChild(chip);
      });
    } else if (g.status === "offen") ang.appendChild(document.createTextNode("Noch kein Angebot."));
    karte.appendChild(ang);

    if (g.status === "erledigt") return karte;
    var knoepfe = h("div", { class: "zweit" });
    if (meins) {
      knoepfe.appendChild(h("button", { type: "button", text: "Erledigt", onclick: function () {
        sb.from("gesuche").update({ status: "erledigt" }).eq("id", g.id).then(function (r) { if (r.error) meldung(fehlerText(r.error), "warn"); zeigeTausch(); });
      } }));
      if (g.status === "vereinbart") {
        if (fn("obmann")) knoepfe.appendChild(h("button", { type: "button", text: "Mail an Obmann erneut", onclick: function () { obmannMail(g, g.vereinbart_name); } }));
        knoepfe.appendChild(h("button", { type: "button", text: "Doch nicht (wieder offen)", onclick: function () {
          sb.from("gesuche").update({ status: "offen", vereinbart_mit: null, vereinbart_name: null, vereinbart_gemeldet: false }).eq("id", g.id).then(function (r) { if (ging(r)) zeigeTausch(); });
        } }));
      } else knoepfe.appendChild(h("button", { type: "button", text: "Zurückziehen", onclick: function () {
        sb.from("gesuche").delete().eq("id", g.id).then(function (r) { if (ging(r)) zeigeTausch(); });
      } }));
    } else if (g.status === "vereinbart") {
      // Fremdes, vereinbartes Gesuch: nichts mehr zu tun
    } else if (meinAngebot) {
      knoepfe.appendChild(h("button", { type: "button", text: "Angebot zurückziehen", onclick: function () {
        sb.from("angebote").delete().eq("id", meinAngebot.id).then(function (r) { if (ging(r)) zeigeTausch(); });
      } }));
    } else {
      var hinweis = h("input", { type: "text", placeholder: "Kurz dazu (optional), z. B. Handynummer", maxlength: "120" });
      var kUebernehmen = h("button", { type: "button", text: "Ich kann übernehmen", onclick: function () {
        sperren(kUebernehmen, "Ich kann übernehmen");
        sb.from("angebote").insert({ gesuch_id: g.id, user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug,
                                     text: hinweis.value.trim() || null })
          .then(function (r) { freigeben(kUebernehmen);
            if (r.error) { meldung(fehlerText(r.error), "warn"); return; } kurzMeldung("Gemeldet ✓", "gut"); zeigeTausch(); })
          .catch(function (e) { freigeben(kUebernehmen); meldung(fehlerText(e), "warn"); });
      } });
      knoepfe.appendChild(kUebernehmen);
      karte.appendChild(h("div", { class: "mg-form" }, [hinweis]));
    }
    karte.appendChild(knoepfe);
    return karte;
  }

  function angebotAnnehmen(g, a) {
    if (!gefragt(angebotAnnehmen, this, arguments)(a.name + " übernimmt " + g.paarung + "?"
      + (fn("obmann") ? " Danach geht eine Mail an den Obmann." : " Sag dem Obmann Bescheid, umteilen muss er."))) return;
    sb.from("gesuche").update({ status: "vereinbart", vereinbart_mit: a.user_id, vereinbart_name: a.name, vereinbart_gemeldet: false }).eq("id", g.id)
      .then(function (r) {
        if (r.error) { meldung(fehlerText(r.error), "warn"); return; }
        kurzMeldung("Vereinbart ✓ " + a.name + " bekommt Bescheid.", "gut");
        if (fn("obmann")) obmannMail(g, a.name);
        zeigeTausch();
      });
  }

  function obmannMail(g, neuerName) {
    var d = new Date(g.beginn);
    var text = "Hallo,\n\nbitte das folgende Spiel umteilen:\n\n" + datum(d) + " " + uhr(d) + " Uhr, " + (g.liga ? g.liga + ": " : "") + g.paarung +
      (g.halle ? "\n" + g.halle : "") + "\nRolle: " + (g.rolle || "SR") +
      "\n\nBisher: " + (profil.name || profil.slug) + "\nNeu: " + neuerName + "\n\nWir haben das untereinander abgesprochen.\n\nViele Grüße\n" +
      (profil.name ? profil.name.split(",").reverse().join(" ").trim() : "");
    var an = profil.obmann_email || "";
    location.href = "mailto:" + encodeURIComponent(an) + "?subject=" + encodeURIComponent("Umteilung " + datum(d) + " " + g.paarung) + "&body=" + encodeURIComponent(text);
    if (!an) kurzMeldung("Obmann-Adresse fehlt, trag sie unter Konto → Einstellungen ein.", "");
  }

  // ------------------------------------------------------ Verfuegbarkeit
  //
  // 'nein' = an dem Tag nicht verfuegbar, 'gern' = haette gern ein Spiel.
  // Fliesst in die Tauschoptionen ein (gesperrte Kollegen fallen raus,
  // freigemeldete rutschen nach oben).

  function sperrenAm(beginn) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return {};
      return ladeProfil().then(function () { if (!frei()) return {}; return sb.from("sperren").select("slug,status").eq("datum", isoTag(new Date(beginn))).then(function (r) {
        if (r.error) throw r.error;
        var m = {};
        (r.data || []).forEach(function (z) { m[z.slug] = z.status; });
        return m;
      }); });
      // Bis 2.09 galt dann jeder als verfuegbar, auch wer sich abgemeldet hat
    }).catch(function () { return { _fehlt: true }; });
  }

  // Fassung 368: je Woche und Tag, mit den Uhrzeiten, zu denen das Bully
  // liegen darf. Ohne Eintrag ist ein Tag geblockt. Steht in portal_tage und
  // ist damit zu sehen wie das Portal: bis es freigeschaltet wird nur fuer
  // Admins, alle anderen haben weiter den Kalender.
  var freiModus = "woche", freiMontag = null;
  function montagVon(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); return tagePlus(x, -((x.getDay() + 6) % 7)); }
  function fensterText(z) {
    var v = (z.von || "").slice(0, 5), b = (z.bis || "").slice(0, 5);
    return v && b ? "Bully " + v + " bis " + b : v ? "Bully ab " + v : b ? "Bully bis " + b : "ganzer Tag";
  }
  // Was beim Einschalten eines Tages vorgeschlagen wird: die Zeiten, die
  // zuletzt an diesem Wochentag galten
  function fensterVorschlag(tage, datum) {
    var wt = new Date(datum + "T12:00:00").getDay(), alt = Object.keys(tage).sort().filter(function (k) {
      return k !== datum && tage[k].status === "kann" && new Date(k + "T12:00:00").getDay() === wt; });
    var vor = alt.filter(function (k) { return k < datum; }).pop() || alt[0];
    return vor ? { von: tage[vor].von || null, bis: tage[vor].bis || null } : { von: null, bis: null };
  }
  function zeigeWoche() {
    leeren(inhalt);
    var kopf = h("div", { class: "modus frei-modus", role: "tablist", "aria-label": "Ansicht" }, [["woche", "Je Woche"], ["kalender", "Bisherige"]].map(function (k) {
      return h("button", { type: "button", role: "tab", class: freiModus === k[0] ? "aktiv" : "", "aria-selected": freiModus === k[0] ? "true" : "false", text: k[1],
        onclick: function () { freiModus = k[0]; zeigeVerfuegbarkeit(); } });
    }));
    inhalt.appendChild(kopf);
    if (freiModus !== "woche") return false;
    var platz = h("div", {}, [skelett(2)]), tage = {}, kette = Promise.resolve(), dieseWoche = montagVon(new Date()), heute = isoTag(new Date());
    inhalt.appendChild(platz);
    if (!freiMontag || freiMontag < dieseWoche) freiMontag = dieseWoche;
    var person = ctx.personMit(profil.slug), spieleAm = {};
    ((person && person.spiele) || []).forEach(function (s) { var k = isoTag(new Date(s.beginn)); (spieleAm[k] = spieleAm[k] || []).push(s); });
    function wocheAb(mo) { var t = []; for (var i = 0; i < 7; i++) t.push(isoTag(tagePlus(mo, i))); return t; }
    function freie(mo) { return wocheAb(mo).filter(function (k) { return tage[k] && tage[k].status === "kann"; }); }
    function laden() {
      return Promise.resolve(sb.from("portal_tage").select("*").eq("user_id", session.user.id).order("datum")).then(function (r) {
        if (r.error) throw r.error;
        tage = {}; (r.data || []).forEach(function (z) { tage[z.datum] = z; });
        zeichnen();
      }).catch(function (e) {
        leeren(platz);
        platz.appendChild(h("p", { class: "achtung", text: tabelleFehlt(e) ? "Die Tabelle fehlt noch. Bitte supabase/schema.sql (v88) einmal ganz ausführen." : "Nicht ladbar: " + fehlerText(e) }));
      });
    }
    // Angezeigt wird sofort, gespeichert der Reihe nach. Geht es schief,
    // gilt wieder, was auf dem Server steht.
    function sichern(fn) {
      kette = kette.then(fn).then(function (r) { if (r && r.error) throw r.error; })
        .catch(function (e) { meldung("Nicht gespeichert: " + fehlerText(e), "warn"); return laden(); });
    }
    function zeile(datum, fenster) {
      return { user_id: session.user.id, slug: profil.slug, datum: datum, status: "kann", notiz: (tage[datum] && tage[datum].notiz) || "",
        von: fenster.von || null, bis: fenster.bis || null, geaendert: new Date().toISOString() };
    }
    function setzen(zeilen) { zeilen.forEach(function (z) { tage[z.datum] = z; }); sichern(function () { return tageSpeichern(zeilen); }); }
    function blocken(liste) {
      liste.forEach(function (k) { delete tage[k]; });
      sichern(function () { return sb.from("portal_tage").delete().eq("user_id", session.user.id).in("datum", liste); });
    }
    function tagZeile(datum) {
      var d = new Date(datum + "T12:00:00"), an = !!tage[datum] && tage[datum].status === "kann", vorbei = datum < heute, id = "frei-" + datum;
      var stand = h("small", { text: an ? fensterText(tage[datum]) : "geblockt" });
      var schalter = h("input", { type: "checkbox", id: id, "aria-label": WT[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ". verfügbar" });
      schalter.checked = an; schalter.disabled = vorbei;
      schalter.addEventListener("change", function () {
        if (schalter.checked) setzen([zeile(datum, fensterVorschlag(tage, datum))]); else blocken([datum]);
        zeichnen(id);
      });
      var teile = [h("label", { class: "fw-kopf" }, [h("span", {}, [h("b", { text: WT[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + "." }), stand]), schalter])];
      (spieleAm[datum] || []).forEach(function (s) { teile.push(h("p", { class: "fw-spiel", text: ctx.amStueck("Du pfeifst " + uhr(new Date(s.beginn)) + (s.halle ? " · " + s.halle : "")) })); });
      if (an && !vorbei) {
        var von = h("input", { type: "time", step: "900", value: (tage[datum].von || "").slice(0, 5) }), bis = h("input", { type: "time", step: "900", value: (tage[datum].bis || "").slice(0, 5) });
        // Neu gezeichnet wird hier nicht: beim Tippen der Uhrzeit meldet das
        // Feld jede Stelle einzeln und verloere dabei den Cursor
        var geaendert = function () {
          if (von.value && bis.value && bis.value < von.value) { stand.textContent = "„bis“ liegt vor „ab“"; stand.className = "fw-falsch"; return; }
          stand.className = ""; setzen([zeile(datum, { von: von.value, bis: bis.value })]); stand.textContent = fensterText(tage[datum]);
        };
        von.addEventListener("change", geaendert); bis.addEventListener("change", geaendert);
        teile.push(h("div", { class: "fw-zeiten" }, [h("label", {}, ["Bully ab", von]), h("label", {}, ["bis", bis])]));
      }
      return h("div", { class: "fw-tag" + (an ? " an" : "") + (vorbei ? " vorbei" : "") }, teile);
    }
    function zeichnen(fokus) {
      var mo = freiMontag, so = tagePlus(mo, 6), da = freie(mo), davor = freie(tagePlus(mo, -7));
      function blaettern(n, text) {
        var b = h("button", { type: "button", class: "wk-pfeil" + (n > 0 ? " vor" : ""), "aria-label": text, onclick: function () { freiMontag = tagePlus(freiMontag, n); zeichnen(); } }, [ctx.ikone("i-back")]);
        if (n < 0 && mo <= dieseWoche) b.disabled = true;
        return b;
      }
      leeren(platz);
      platz.appendChild(h("div", { class: "karte fw" }, [
        h("div", { class: "fw-woche" }, [blaettern(-7, "Woche zurück"),
          h("span", {}, [h("b", { text: "KW " + ctx.kalenderwoche(mo) }), h("small", { text: mo.getDate() + "." + (mo.getMonth() + 1) + ". bis " + so.getDate() + "." + (so.getMonth() + 1) + "." })]),
          blaettern(7, "Woche vor")])
      ].concat(wocheAb(mo).map(tagZeile))));
      // Gefuellt werden nur Tage ohne Eintrag, nichts wird ueberschrieben
      function uebernehmen(quelle, ziele) {
        var neu = [];
        ziele.forEach(function (z) { quelle.forEach(function (k) {
          var t = isoTag(tagePlus(z, (new Date(k + "T12:00:00").getDay() + 6) % 7));
          if (t >= heute && !(tage[t] && tage[t].status === "kann")) neu.push(zeile(t, tage[k]));
        }); });
        if (neu.length) setzen(neu);
        kurzMeldung(neu.length ? neu.length + (neu.length === 1 ? " Tag" : " Tage") + " übernommen ✓" : "Da steht schon überall etwas.", neu.length ? "gut" : "warn");
        zeichnen();
      }
      var kn = [];
      if (davor.length) kn.push(faltKnopf("Wie die Woche davor", davor.length + (davor.length === 1 ? " Tag" : " Tage"), function () { uebernehmen(davor, [mo]); }));
      if (da.length) {
        kn.push(faltKnopf("Auch für die 4 Wochen danach", "", function () { uebernehmen(da, [7, 14, 21, 28].map(function (n) { return tagePlus(mo, n); })); }));
        kn.push(faltKnopf("Ganze Woche blocken", "", function () {
          var alt = da.filter(function (k) { return k >= heute; }).map(function (k) { return tage[k]; });
          if (!alt.length) return;
          blocken(alt.map(function (z) { return z.datum; })); zeichnen();
          mitRueckgaengig("Woche geblockt", function () { setzen(alt); if (platz.isConnected) zeichnen(); });
        }));
      }
      if (kn.length) platz.appendChild(h("div", { class: "falt-gruppe" }, kn));
      platz.appendChild(h("p", { class: "meta frei-wer", text: "Ohne Eintrag ist ein Tag geblockt. Es zählt die Uhrzeit vom Bully, ein leeres Feld heißt offen." +
        (portalAus() ? " Diese Ansicht sehen nur Admins." : " Das sehen nur Obleute und Admins.") }));
      var f = fokus && document.getElementById(fokus); if (f) f.focus({ preventScroll: true });
    }
    laden();
    return true;
  }

  function zeigeVerfuegbarkeit() {
    if (portalRolle() && profil.slug) { if (zeigeWoche()) return; } else leeren(inhalt);
    var kopf = inhalt.firstChild;
    inhalt.appendChild(skelett(2));
    var heute = isoTag(new Date());
    sb.from("sperren").select("*").eq("user_id", session.user.id).gte("datum", heute).order("datum").then(function (r) {
      if (reiter !== "frei") return;
      if (r.error) throw r.error;
      var meine = {};
      (r.data || []).forEach(function (z) { meine[z.datum] = z; });
      leeren(inhalt);
      if (kopf) inhalt.appendChild(kopf);

      // Meine Spiele je Tag, zur Orientierung
      var person = ctx.personMit(profil.slug), spieleAm = {};
      if (person) person.spiele.forEach(function (s) { if (!s.vergangen) spieleAm[isoTag(new Date(s.beginn))] = (spieleAm[isoTag(new Date(s.beginn))] || 0) + 1; });

      // Fassung 368: die Liste der Wochenenden ist weg, sie stand im
      // Kalender darunter noch einmal.
      inhalt.appendChild(miniKalender(meine, spieleAm));
      var von = h("input", { type: "date", min: heute }), bis = h("input", { type: "date", min: heute });
      // "bis" faengt bei "von" an: der Kalender springt sonst auf heute, und
      // wer den Urlaub im Maerz eintraegt, blaettert zweimal
      von.addEventListener("change", function () { bis.min = von.value || heute; if (bis.value && bis.value < von.value) bis.value = von.value; });
      var art = h("select", { class: "mg-select" }, [h("option", { value: "nein", text: "kann nicht" }), h("option", { value: "gern", text: "hätte gern ein Spiel" }), h("option", { value: "", text: "wieder frei" })]);
      inhalt.appendChild(h("div", { class: "falt-gruppe" }, [faltZeile(null, "Zeitraum eintragen", "Urlaub, Prüfung …", [h("div", { class: "mg-form" }, [
        h("p", { class: "meta", style: "margin:0", text: "Urlaub, Prüfungen, Dienstreise: von wann bis wann, alle Tage dazwischen. Ein einzelner Tag: nur „von“ ausfüllen." }),
        h("div", { class: "mg-felder" }, [h("label", {}, ["von", von]), h("label", {}, ["bis (optional)", bis])]),
        art,
        h("button", { type: "button", class: "mg-haupt", text: "Eintragen", onclick: function () {
          if (!von.value) return;
          var a = new Date(von.value + "T12:00:00"), b = new Date((bis.value || von.value) + "T12:00:00");
          if (b < a) { meldung("„bis“ liegt vor „von“.", "warn"); return; }
          var tage = [];
          for (var t = new Date(a); t <= b && tage.length < 120; t = tagePlus(t, 1)) tage.push(isoTag(t));
          var kette = Promise.resolve();
          tage.forEach(function (tag) { kette = kette.then(function () { return sperreSetzen(tag, art.value, true); }); });
          kette.then(function () { kurzMeldung(tage.length + (tage.length === 1 ? " Tag" : " Tage") + " eingetragen ✓", "gut"); zeigeVerfuegbarkeit(); });
        } })
      ])])]));
      inhalt.appendChild(h("p", { class: "meta frei-wer", text: "Kollegen sehen das in ihren Tauschoptionen, der Obmann nicht automatisch." }));
    }).catch(function (e) { if (reiter === "frei") nichtGeladen(inhalt, "Deine freien Tage ließen sich gerade nicht laden.", e, zeigeVerfuegbarkeit); });
  }

  function sperreSetzen(tag, status, leise) {
    var lauf = status
      ? sb.from("sperren").upsert({ user_id: session.user.id, slug: profil.slug, datum: tag, status: status }, { onConflict: "user_id,datum" })
      : sb.from("sperren").delete().eq("user_id", session.user.id).eq("datum", tag);
    return lauf.then(function (r) { if (r.error) meldung(fehlerText(r.error), "warn"); else if (!leise) kurzMeldung("Gespeichert ✓", "gut"); });
  }

  // Zwei Monate als Raster, mehr, wenn weiter hinten etwas eingetragen ist:
  // eigene Sperrtage farbig, Tipp wechselt frei -> nicht -> gern -> frei
  function miniKalender(meine, spieleAm) {
    var box = h("div", { class: "melde karte frei-kalender" }, [h("p", { class: "frei-legende" }, [
      h("span", {}, [h("i", { class: "nein" }), "kann nicht"]), h("span", {}, [h("i", { class: "gern" }), "hätte gern"]), h("span", {}, [h("i", { class: "punkt" }), "eigenes Spiel"])])]);
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var letzter = Object.keys(meine).sort().pop(), monate = 2;
    if (letzter) { var ld = new Date(letzter + "T12:00:00"); monate = Math.min(12, Math.max(2, (ld.getFullYear() - heute.getFullYear()) * 12 + ld.getMonth() - heute.getMonth() + 1)); }
    for (var m = 0; m < monate; m++) {
      var start = new Date(heute.getFullYear(), heute.getMonth() + m, 1), ende = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      box.appendChild(h("div", { class: "monat-kopf", style: "margin:8px 0 4px" }, [h("b", { text: start.toLocaleDateString("de-DE", { month: "long", year: "numeric" }) })]));
      var raster = h("div", { class: "monat mini" });
      ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach(function (w) { raster.appendChild(h("div", { class: "wt", text: w })); });
      for (var i = 0; i < (start.getDay() + 6) % 7; i++) raster.appendChild(h("div", { class: "zelle leer" }));
      for (var tag = 1; tag <= ende.getDate(); tag++) {
        (function (tag) {
          var d = new Date(start.getFullYear(), start.getMonth(), tag), key = isoTag(d);
          var st = meine[key] && meine[key].status;
          var z = h("div", { class: "zelle" + (d < heute ? " war" : "") + (key === isoTag(heute) ? " heute" : "") + (st === "nein" ? " nein" : st === "gern" ? " gern" : "") }, [h("span", { text: String(tag) })]);
          if (spieleAm[key]) z.appendChild(h("div", { class: "punkte" }, [h("i", { class: "ich" })]));
          if (d >= heute) z.addEventListener("click", function () {
            var neu = !st ? "nein" : st === "nein" ? "gern" : "";
            sperreSetzen(key, neu, true).then(zeigeVerfuegbarkeit);
            if (neu === "nein" && spieleAm[key]) kurzMeldung("An dem Tag bist du eingeteilt. Abmelden läuft über den Obmann.", "warn");
          });
          raster.appendChild(z);
        })(tag);
      }
      box.appendChild(raster);
    }
    return box;
  }

  // Enter im Feld tippt den Knopf der Karte an. Ohne das schloss "Fertig"
  // nur die Tastatur, und die neue Adresse war nicht abgeschickt.
  function enterTippt(feld) {
    feld.setAttribute("enterkeyhint", "done");
    feld.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault(); var k = feld.closest(".karte"), b = k && k.querySelector("button.haupt"); if (b) b.click();
    });
    return feld;
  }
  // ----------------------------------------------------------------- Konto

  function zeigeKonto() { leeren(inhalt); kontoInhalt(inhalt, false); }
  // Konto-Teil der Einstellungen-Seite (index.html #einstellungen)
  function kontoRendern(container) {
    kontoZiel = container; leeren(container); container.appendChild(skelett(2));
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) { leeren(container); return; }
      return ladeProfil().then(function () { leeren(container); if (profil && profil.slug) kontoInhalt(container, true); else zeigeEinrichtung("seite"); });
    }).catch(function (e) { leeren(container); container.appendChild(h("p", { class: "achtung", text: fehlerText(e) })); });
  }
  function kontoNeu() { if (kontoZiel && kontoZiel.isConnected) kontoRendern(kontoZiel); else zeigeReiter("konto"); }
  // Fassung 368: eine Zeile je Einstellung, rechts der Stand, antippen
  // klappt sie auf. Vorher lagen hier sieben Karten untereinander, jede mit
  // einem Absatz. Dieselben Klassen wie in index.html (.falt).
  function faltZeile(id, titel, wert, rumpf, zusatz) {
    var w = h("span", { class: "falt-wert", text: wert || "" });
    var d = h("details", { class: "falt" + (zusatz ? " " + zusatz : ""), id: id || null }, [
      h("summary", { class: "falt-kopf" }, [h("b", { text: titel }), w]),
      h("div", { class: "falt-inhalt" }, rumpf)]);
    d._wert = w;
    return d;
  }
  // Eine Zeile, die nichts aufklappt, sondern gleich etwas tut
  function faltKnopf(titel, wert, aktion, zusatz) {
    return h("button", { type: "button", class: "falt-kopf" + (zusatz ? " " + zusatz : ""), onclick: aktion },
      [h("b", { text: titel }), h("span", { class: "falt-wert", text: wert || "" })]);
  }
  function kontoInhalt(inhalt, seite) {
    var gruppe = h("div", { class: "falt-gruppe" });
    inhalt.appendChild(h("p", { class: "falt-titel", text: "Konto" }));
    inhalt.appendChild(gruppe);
    gruppe.appendChild(h("a", { class: "falt-kopf", href: "#mitglieder/profil", id: seite ? "konto-profil" : null },
      [h("b", { text: "Profil" }), h("span", { class: "falt-wert", text: profil.name || profil.slug || "" })]));
    var ueber = h("div", {}, [skelett(1)]);
    gruppe.appendChild(faltZeile(null, "Übersicht", profil.admin ? "Admin" : profil.freigeschaltet ? "freigeschaltet" : "wartet", [ueber]));
    kontoUebersicht(ueber, function () { location.hash = "mitglieder/profil"; });
    if (fn("push")) {
      // In den Einstellungen steht der Schalter bei den Mitteilungen (2.27)
      var pushPlatz = seite && document.getElementById("konto-push"), pushBox = h("div", {}, [h("p", { text: "prüfe …" })]);
      if (pushPlatz) { leeren(pushPlatz); pushPlatz.appendChild(pushBox); pushBox._status = document.getElementById("push-wert"); }
      else {
        var pushZeile = faltZeile(null, "Push auf diesem Gerät", "", [pushBox]);
        pushBox._status = pushZeile._wert; gruppe.appendChild(pushZeile);
      }
      pushBox._status.className = "status";
      pushRendern(pushBox);
    }

    var neueMail = h("input", { type: "email", placeholder: "neue@adresse.de", autocomplete: "email" });
    // Seit 2.25 eine Zeile: alle drei braucht man vielleicht einmal im Jahr
    var anm = faltZeile(seite ? "konto-anmeldung" : null, "Anmeldung", session.user.email, [], "falt-nest"), anmIn = anm.querySelector(".falt-inhalt");
    gruppe.appendChild(anm);
    anmIn.appendChild(faltZeile(null, "E-Mail-Adresse", "", [
      h("p", { text: "Aktuell: " + session.user.email + ". Nach dem Ändern kommt an beide Adressen eine Bestätigungsmail; erst wenn beide Links angetippt sind, gilt die neue." }),
      h("div", { class: "mg-form" }, [enterTippt(neueMail)]),
      h("button", { type: "button", class: "haupt", text: "Adresse ändern", onclick: function () {
        var m = neueMail.value.trim(); if (!m || m.indexOf("@") < 1) { meldung("Bitte eine gültige Adresse.", "warn"); return; }
        sb.auth.updateUser({ email: m }).then(function (r) { if (r.error) meldung(fehlerText(r.error), "warn"); else { neueMail.value = ""; meldung("Bestätigungsmails sind unterwegs, bitte beide Links antippen.", "gut"); } });
      } })
    ]));
    var pw = h("input", { type: "password", placeholder: "Neues Passwort (mind. 8 Zeichen)", autocomplete: "new-password", minlength: "8" });
    anmIn.appendChild(faltZeile(null, "Passwort", "", [
      h("div", { class: "mg-form" }, [enterTippt(pw)]),
      h("button", { type: "button", class: "haupt", text: "Passwort ändern", onclick: function () {
        if (pw.value.length < 8) { meldung("Mindestens 8 Zeichen.", "warn"); return; }
        sb.auth.updateUser({ password: pw.value }).then(function (r) { if (r.error) meldung(fehlerText(r.error), "warn"); else { pw.value = ""; kurzMeldung("Passwort geändert ✓", "gut"); } });
      } })
    ]));
    if (passkeyMoeglich()) {
      var pk = faltZeile(seite ? "konto-passkey" : null, "Passkey", "", [skelett(1)]);
      anmIn.appendChild(pk);
      passkeysRendern(pk.querySelector(".falt-inhalt"), pk._wert);
    }

    // Auf der Einstellungsseite steht unten schon eine Gruppe "Daten" mit
    // der Sicherung - dort gehoert der Rest hin.
    var unten = seite && document.getElementById("konto-unten");
    if (unten) Array.prototype.forEach.call(unten.querySelectorAll(".vom-konto"), function (z) { z.remove(); });
    else {
      unten = h("div", { class: "falt-gruppe" });
      inhalt.appendChild(h("p", { class: "falt-titel", text: "Daten" })); inhalt.appendChild(unten);
    }
    var uebersicht = fn("meinedaten") ? h("div", { class: "meine-daten" }) : null;
    var dz = faltZeile(seite ? "konto-daten" : null, "Meine Daten", uebersicht ? "" : "ZIP oder JSON", [
      uebersicht || h("p", { text: "Alles, was du hier einträgst, liegt in deinem Supabase-Konto und ist nur für dich lesbar. Ausgenommen sind Gesuche, Angebote, Verfügbarkeiten, Hallen-Hinweise, Mitfahrten und eine freigegebene Handynummer, die alle Mitglieder sehen. " +
        "Abrechnung als CSV gibt es im Reiter Abrechnung." }),
      h("div", { class: "zweit" }, [
        h("button", { type: "button", text: "Alles als ZIP (mit Belegen)", onclick: datenExportZip }),
        h("button", { type: "button", text: "Nur JSON", onclick: datenExport })
      ])
    ], "vom-konto");
    unten.insertBefore(dz, unten.firstChild);
    // Gezaehlt wird erst beim Aufklappen: zwei Dutzend Abfragen
    if (uebersicht) dz.addEventListener("toggle", function () { if (dz.open && !uebersicht.firstChild) meineDatenRendern(uebersicht); });
    if (fn("papierkorb")) {
      var pz = faltZeile(seite ? "konto-papierkorb" : null, "Papierkorb", "", [skelett(1)], "vom-konto");
      unten.insertBefore(pz, dz.nextSibling);
      papierkorbRendern(pz);
    }
    unten.appendChild(faltKnopf("Abmelden", "", function () { abmelden(); if (seite) kontoNeu(); }, "vom-konto"));
    unten.appendChild(faltKnopf("Konto löschen", "", kontoLoeschen, "vom-konto gefahr"));
  }

  // ---- Passkey (Fassung 338) ----------------------------------------------
  // Anmelden mit Face ID, Fingerabdruck oder Geraete-PIN statt Passwort.
  // Der Passkey liegt im Schluesselbund des Geraets (bei Apple und Google
  // auch auf den anderen Geraeten desselben Kontos); Supabase kennt nur
  // den oeffentlichen Teil. Das Passwort bleibt als Rueckfall.
  function passkeyMoeglich() {
    return !!(sb && sb.auth && sb.auth.signInWithPasskey && window.PublicKeyCredential && window.isSecureContext);
  }
  function passkeyFehler(e) {
    var code = (e && (e.code || e.name)) || "", t = String((e && e.message) || "");
    // Abgebrochen am Geraet: kein Fehler, nur nichts passiert
    if (code === "NotAllowedError" || /ABORTED|NotAllowed|cancel/i.test(code + " " + t)) return;
    meldung(code === "passkey_disabled" || /passkey.*disabled/i.test(t)
      ? "Passkeys sind beim Betreiber noch nicht eingeschaltet. Bitte mit Passwort oder Link anmelden."
      : code === "webauthn_credential_not_found"
      ? "Diesen Passkey kennt die App nicht (mehr). Melde dich anders an und lege unter Konto einen neuen an."
      : code === "webauthn_credential_exists" ? "Auf diesem Gerät gibt es schon einen Passkey für dein Konto."
      : code === "webauthn_challenge_expired" ? "Das hat zu lange gedauert. Bitte noch einmal."
      : fehlerText(e), "warn");
  }
  function passkeysRendern(box, wert) {
    var api = sb.auth.passkey;
    function zeichnen(liste, fehler) {
      leeren(box);
      if (wert) wert.textContent = liste && liste.length ? String(liste.length) : "keiner";
      box.appendChild(h("p", { text: liste && liste.length
        ? "Du kannst dich mit Face ID, Fingerabdruck oder Geräte-PIN anmelden, ohne Passwort."
        : "Statt Passwort: Face ID, Fingerabdruck oder Geräte-PIN. Einmal hier anlegen, danach auf der Anmeldeseite „Mit Passkey anmelden“." }));
      if (fehler) box.appendChild(h("p", { class: "meta", text: fehler }));
      (liste || []).forEach(function (p) {
        box.appendChild(h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: p.friendly_name || "Passkey" }),
            h("small", { class: "meta", style: "display:block", text: "angelegt " + new Date(p.created_at).toLocaleDateString("de-DE")
              + (p.last_used_at ? " · zuletzt " + new Date(p.last_used_at).toLocaleDateString("de-DE") : "") })]),
          h("button", { type: "button", class: "textknopf", text: "entfernen", onclick: function entfernen() {
            if (!gefragt(entfernen, this, arguments)({ titel: "Passkey entfernen?", text: "Mit „" + (p.friendly_name || "diesem Passkey") + "“ kannst du dich dann nicht mehr anmelden. Im Schlüsselbund des Geräts löschst du ihn selbst.", ja: "Entfernen", art: "gefahr" })) return;
            api.delete({ passkeyId: p.id }).then(function (r) {
              if (r && r.error) { passkeyFehler(r.error); return; }
              kurzMeldung("Passkey entfernt.", ""); passkeysRendern(box, wert);
            }).catch(passkeyFehler);
          } })
        ]));
      });
      box.appendChild(h("button", { type: "button", class: liste && liste.length ? "mg-neben" : "haupt", style: "margin-top:8px",
        text: liste && liste.length ? "Weiteren Passkey anlegen" : "Passkey anlegen", onclick: function () {
          var k = this; k.disabled = true;
          sb.auth.registerPasskey().then(function (r) {
            k.disabled = false;
            if (r && r.error) { passkeyFehler(r.error); return; }
            kurzMeldung("Passkey angelegt ✓ Ab jetzt geht die Anmeldung ohne Passwort.", "gut"); passkeysRendern(box, wert);
          }).catch(function (e) { k.disabled = false; passkeyFehler(e); });
        } }));
    }
    if (!api || !api.list) { zeichnen([]); return; }
    api.list().then(function (r) {
      if (r && r.error) zeichnen([], /disabled/i.test(String(r.error.code || r.error.message)) ? "Beim Betreiber noch nicht eingeschaltet." : null);
      else zeichnen((r && r.data) || []);
    }).catch(function () { zeichnen([]); });
  }

  function kontoUebersicht(box, bearbeiten) {
    var zeilen = [["Name", profil.name || profil.slug || "?"], ["E-Mail", session.user.email || "?"],
                  ["Freischaltung", (profil.admin ? (adminModus() ? "Admin" : "Admin (Modus aus)") : profil.freigeschaltet ? "freigeschaltet ✓" : "wartet auf den Betreiber")
                    + (profil.obmann ? " · Obmann" : "")],
                  ["Heimatadresse", profil.heimat ? "hinterlegt ✓" : "fehlt (für Strecken und Abfahrt)", !profil.heimat && bearbeiten ? bearbeiten : null],
                  fn("obmann") ? ["Obmann-E-Mail", profil.obmann_email || "fehlt (für Mails aus der App)"] : null].filter(Boolean);
    function rendern() {
      leeren(box);
      var liste = h("div", { class: "status-liste", style: "padding:0" });
      // Fassung 341: was fehlt, laesst sich gleich hier nachtragen
      zeilen.forEach(function (z) { liste.appendChild(h("div", {}, [h("span", { text: z[0] }),
        z[2] ? h("button", { type: "button", class: "textknopf achtung", text: "fehlt, jetzt eintragen ›", onclick: z[2] }) : h("span", { text: z[1] })])); });
      box.appendChild(liste);
      box.appendChild(aboZeile());
      if (fn("abrechnung")) box.appendChild(h("button", { type: "button", class: "textknopf", style: "margin-top:8px",
        text: "Hinweis zur Abrechnung nachlesen", onclick: function () { abrechnungTor(true); } }));
    }
    rendern();
    sb.from("push_abos").select("id,geraet,angelegt,endpoint").eq("user_id", session.user.id).then(function (r) {
      var abos = r.data || [];
      zeilen.push(["Push-Geräte", abos.length ? String(abos.length) : "keins"]);
      rendern();
      if (!abos.length) return;
      box.appendChild(pushGeraeteListe(abos, kontoNeu));
    }).catch(function () {});
  }

  // ---- Einstellungen (Schrift, Farbe, Karten-App, kompakt) im Konto
  // Die App schickt hier nur ihre Anzeige-Einstellungen. Alles andere im
  // selben Feld bleibt stehen - frueher war es danach weg.
  function einstellungenSpeichern(obj) {
    if (!session || !profil) return Promise.resolve(false);
    var neu = {}, alt = profil.einstellungen || {};
    Object.keys(alt).forEach(function (k) { neu[k] = alt[k]; });
    Object.keys(obj || {}).forEach(function (k) { neu[k] = obj[k]; });
    profil.einstellungen = neu;
    return sb.from("profile").upsert({ id: session.user.id, einstellungen: neu }).then(function (r) { return !r.error; }).catch(function () { return false; });
  }

  // ---- Vertretungs-Radar: fremde offene Gesuche + eigene Sperrtage
  function radar() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return null;
      return ladeProfil().then(function () {
        if (!frei()) return null;
        var ab = new Date().toISOString();
        return Promise.all([
          sb.from("gesuche").select("*").eq("status", "offen").gte("beginn", ab).order("beginn").limit(20),
          sb.from("sperren").select("datum,status").eq("user_id", session.user.id).gte("datum", isoTag(new Date())),
          sb.from("angebote").select("gesuch_id").eq("user_id", session.user.id)
        ]).then(function (r) {
          var meineAngebote = {}; (r[2].data || []).forEach(function (a) { meineAngebote[a.gesuch_id] = 1; });
          var sperren = {}; (r[1].data || []).forEach(function (x) { sperren[x.datum] = x.status; });
          return { gesuche: (r[0].data || []).filter(function (g) { return g.user_id !== session.user.id; }), sperren: sperren, meineAngebote: meineAngebote,
                   heimat: profil.heimat_lat != null ? [profil.heimat_lat, profil.heimat_lon] : null };
        });
      });
    }).catch(function () { return null; });
  }
  function angebotMachen(gesuchId) {
    return sb.from("angebote").insert({ gesuch_id: gesuchId, user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug, text: null })
      .then(function (r) { if (r.error) { meldung(fehlerText(r.error), "warn"); return false; } kurzMeldung("Gemeldet ✓", "gut"); return true; });
  }

  // ---- Web Push: Abo im Browser anlegen und Endpoint in push_abos ablegen.

  function b64ZuBytes(s) {
    var p = "=".repeat((4 - s.length % 4) % 4);
    var roh = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
    var a = new Uint8Array(roh.length);
    for (var i = 0; i < roh.length; i++) a[i] = roh.charCodeAt(i);
    return a;
  }

  // push_gesendet merkt sich "art|kennung" - die Art steht vorn (push_senden.py)
  var PUSH_ART = { spieltag: "Erinnerung am Spieltag", abfahrt: "Abfahrt", woche: "Wochenvorschau",
                   abrechnung: "Abrechnung", gespann: "Gespannwechsel", dokument: "Dokument am Spiel" };
  function pushArt(schluessel) {
    return PUSH_ART[String(schluessel || "").split("|")[0]] || "Mitteilung";
  }
  // Neben einer Uhrzeit ist "vor 9 Tagen" unhandlich - ab vorgestern das Datum.
  function tagText(d) {
    var t = tageSeit(d);
    if (t === 0) return "heute";
    if (t === 1) return "gestern";
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  }
  // Fassung 341: "Wieder erlauben in den Einstellungen" half wenig - wo genau?
  // Hier die Schritte fuer das Geraet, auf dem die App gerade laeuft.
  function mitteilungenSchritte() {
    var ua = navigator.userAgent || "";
    var android = /Android/i.test(ua);
    var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var schritte = android ? [["Lange auf das App-Symbol drücken", "auf dem Startbildschirm"], ["„App-Info“ antippen", "das ⓘ im kleinen Menü"],
        ["„Benachrichtigungen“ öffnen", ""], ["Benachrichtigungen einschalten", "der Schalter ganz oben"], ["Zurück in die App", "und hier Push einschalten"]]
      : ios ? [["Die Einstellungen-App öffnen", "das graue Zahnrad"], ["„Mitteilungen“ antippen", ""], ["„ESRW App“ wählen", "in der Liste der Apps"],
        ["„Mitteilungen erlauben“ einschalten", ""], ["Zurück in die App", "und hier Push einschalten"]]
      : [["Auf das Schloss links neben der Adresse klicken", "in der Adresszeile des Browsers"], ["„Benachrichtigungen“ auf „Zulassen“ stellen", ""],
        ["Seite neu laden", "und hier Push einschalten"]];
    return h("ol", { class: "schritte mitteilungen-schritte" }, schritte.map(function (s) {
      return h("li", {}, [h("span", {}, [h("b", { text: s[0] }), s[1] ? h("small", { text: s[1] }) : null])]);
    }));
  }

  // Fassung 346: Wie sieht die Erinnerung aus, bevor die erste echte
  // kommt? Ein Beispiel je Art, gleich auf diesem Geraet - mit dem eigenen
  // naechsten Spiel, wenn es eins gibt. Kein Server, kein Warten.
  function pushBeispielSpiel() {
    var p = ((ctx && ctx.daten && ctx.daten.personen) || []).filter(function (x) { return profil && x.slug === profil.slug; })[0];
    var jetzt = Date.now();
    var s = ((p && p.spiele) || []).filter(function (x) { return new Date(x.beginn).getTime() > jetzt; })[0];
    return s || { beginn: new Date(jetzt + 86400000).toISOString().slice(0, 11) + "18:30:00", paarung: "EV Beispielstadt – EC Muster",
                  liga: "LL", halle: "Eishalle Beispielstadt", rolle: "SR" };
  }
  function pushBeispiele() {
    var s = pushBeispielSpiel(), b = new Date(s.beginn), tr = new Date(b.getTime() - 3600000);
    function hm(d) { return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
    var halle = s.halle || "Halle unbekannt", liga = s.liga ? s.liga + ": " : "";
    var arten = [
      ["Spieltag", "Morgen: " + s.paarung + " als " + (s.rolle || "SR"), hm(b) + " Uhr " + liga + s.paarung + "\nTreffpunkt " + hm(tr) + " Uhr · " + halle + "\nAbfahrt ca. " + hm(new Date(tr.getTime() - 45 * 60000)) + " Uhr (Beispiel)"],
      ["Abfahrt", "In ~15 Min. losfahren", s.paarung + ", Treffpunkt " + hm(tr) + " Uhr. Route zu " + halle + "."],
      ["Einteilung", "Einteilung: 1 geändert", "Geändert: " + s.paarung + "\n   Bully " + hm(new Date(b.getTime() - 1800000)) + " → " + hm(b)],
      ["Woche", "Deine Woche: 1 Spiel", ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][b.getDay()] + " " + hm(b) + " " + liga + s.paarung + " · " + halle],
      ["Sammel", "3 Mitteilungen", "• Deine Woche: 1 Spiel\n• Spiel abrechnen?\n• Max bietet Mitfahrt · " + halle]
    ];
    var reihe = h("span", { class: "stufen" }, arten.map(function (a) {
      return h("button", { type: "button", text: a[0], onclick: function () {
        if (!("serviceWorker" in navigator)) return;
        navigator.serviceWorker.ready.then(function (reg) {
          return reg.showNotification(a[1], { body: a[2], icon: "icon-192.png", badge: "icon-192.png", tag: "beispiel", renotify: true, data: { url: "./#mehr" } });
        }).then(function () { kurzMeldung("Beispiel „" + a[0] + "“ gezeigt, oben oder in der Mitteilungszentrale.", "gut"); })
          .catch(function (e) { meldung("Konnte nicht anzeigen: " + (e.message || e), "warn"); });
      } });
    }));
    return h("label", { class: "mg-woche mg-vorlauf", style: "display:flex;flex-direction:column;gap:6px;align-items:flex-start;margin-top:12px" }, [
      h("span", {}, [h("b", { text: "So sieht es aus" }),
        h("small", { style: "display:block", text: "Ein Beispiel je Art, sofort auf diesem Gerät. Mit deinem nächsten Spiel, wenn es eins gibt." })]),
      reihe]);
  }

  // Fassung 347: je Art die Wochentage, an denen sie kommen darf
  // ("pushtage", JSON {art: "12345"}, 1 = Montag). Spieltag, Abfahrt und
  // Aenderungen stehen nicht zur Wahl - die braucht man immer.
  var PUSH_TAGE_ARTEN = [["abrechnen", "Spiel abrechnen?", "abrechnung"], ["rechnung", "Offene Rechnungen", "abrechnung"],
    ["marken", "Markierte Spiele", "notizen"], ["pflege", "Pflege-Hinweise", null]];
  var WOCHENTAGE = [["1", "Mo"], ["2", "Di"], ["3", "Mi"], ["4", "Do"], ["5", "Fr"], ["6", "Sa"], ["7", "So"]];
  function pushTageLesen() {
    try { var t = JSON.parse((ctx && ctx.lesen && ctx.lesen("pushtage")) || "{}"); return t && typeof t === "object" ? t : {}; }
    catch (e) { return {}; }
  }
  function pushTageText(wahl) {
    if (!wahl) return "gar nicht";
    if (wahl === "1234567") return "jeden Tag";
    if (wahl === "12345") return "werktags";
    if (wahl === "67") return "am Wochenende";
    return WOCHENTAGE.filter(function (t) { return wahl.indexOf(t[0]) >= 0; }).map(function (t) { return t[1]; }).join(", ");
  }
  function pushTageBlock() {
    var tage = pushTageLesen();
    var arten = PUSH_TAGE_ARTEN.filter(function (a) {
      return a[0] === "pflege" ? !!(profil && profil.admin) : fn(a[2]);
    });
    var eingeschraenkt = arten.filter(function (a) { return tage[a[0]] != null; }).length;
    var det = h("details", { class: "mg-woche push-tage", style: "margin-top:10px" }, [
      h("summary", { text: "An welchen Tagen" + (eingeschraenkt ? " (" + eingeschraenkt + " eingeschränkt)" : "") })]);
    det.appendChild(h("small", { class: "meta", style: "display:block;margin:4px 0 8px",
      text: "Spieltag, Abfahrt und Änderungen kommen immer. Diese hier nur an den markierten Tagen; offene Rechnungen und Pflege-Hinweise kommen dann am nächsten markierten Tag." }));
    arten.forEach(function (a) {
      var wahl = tage[a[0]] == null ? "1234567" : String(tage[a[0]]);
      var reihe = h("span", { class: "stufen push-tage-reihe" });
      WOCHENTAGE.forEach(function (t) {
        var an = wahl.indexOf(t[0]) >= 0;
        reihe.appendChild(h("button", { type: "button", class: an ? "aktiv" : "", "data-tag": t[0], "aria-pressed": an ? "true" : "false", text: t[1], onclick: function (ev) {
          var b = ev.currentTarget; var jetztAn = b.classList.toggle("aktiv");
          b.setAttribute("aria-pressed", jetztAn ? "true" : "false");
          var neu = Array.prototype.filter.call(reihe.querySelectorAll("button"), function (x) { return x.classList.contains("aktiv"); })
            .map(function (x) { return x.getAttribute("data-tag"); }).join("");
          var st = pushTageLesen();
          if (neu === "1234567") delete st[a[0]]; else st[a[0]] = neu;
          if (ctx && ctx.schreiben) ctx.schreiben("pushtage", Object.keys(st).length ? JSON.stringify(st) : null);
          if (ctx && ctx.einstellungenSync) ctx.einstellungenSync();
          kurzMeldung(a[1] + ": " + pushTageText(neu) + ".", "");
        } }));
      });
      det.appendChild(h("div", { class: "push-tage-art" }, [h("b", { text: a[1] }), reihe]));
    });
    return det;
  }

  // Fassung 347: einen Ort von der Spielseite aus zuordnen - ein Tipp
  // statt Admin -> Hallen und Zuordnung. Nur mit Recht "stammdaten"
  // (die RLS-Regel von vereine_extra sagt dasselbe).
  function ortZuordnenFeld(ort, platz, fertig, kennung) {
    var schl = String(ort || "").trim();
    if (!schl || !platz || !sb) return Promise.resolve();
    return ladeProfil().then(function () {
      if (!session) return;
      if (!darf("stammdaten")) { if (frei()) hallenHinweisKnopf(schl, platz, kennung); return; }
      var adressen = (ctx && ctx.daten && ctx.daten.adressen) || {};
      var namen = Object.keys(adressen).sort(function (a, b) { return a.localeCompare(b, "de"); });
      if (!namen.length) return;
      var wahl = h("select", { class: "mg-select", "aria-label": "Halle für " + schl }, [h("option", { value: "", text: "Halle wählen" })]
        .concat(namen.map(function (n) { return h("option", { value: n, text: n }); })));
      var vor = hallenVorschlag(schl, (ctx.daten && ctx.daten.spiele) || [], namen, adressen, luekenSchluessel);
      if (vor) wahl.value = vor.halle;
      var knopf = h("button", { type: "button", class: "anfrage", text: "Zuordnen", onclick: function () {
        if (!wahl.value) { meldung("Erst eine Halle wählen.", "warn"); return; }
        var halle = wahl.value; knopf.disabled = true;
        Promise.resolve(sb.from("vereine_extra").upsert({ verein: schl, halle: halle, von: profil.name || profil.slug }, { onConflict: "verein" })).then(function (r) {
          if (r && r.error) { knopf.disabled = false; meldung(fehlerText(r.error), "warn"); return; }
          return betreiberNeu().then(function () {
            kurzMeldung(schl + " → " + halle + " ✓ Gilt für jedes Spiel in " + schl + ".", "gut");
            if (fertig) fertig(halle);
          });
        }).catch(function (e) { knopf.disabled = false; meldung("Zuordnung nicht gespeichert: " + fehlerText(e), "warn"); });
      } });
      leeren(platz);
      platz.className = "ort-zuordnen";
      platz.appendChild(h("small", { class: "meta", text: "Admin: „" + schl + "“ einer Halle zuordnen" + (vor ? " · Vorschlag: " + vor.grund : "") }));
      platz.appendChild(h("span", { class: "ort-zuordnen-zeile" }, [wahl, knopf]));
    }).catch(function () {});
  }

  // Fassung 348: wer die Halle kennt, aber nicht zuordnen darf, schickt
  // einen Hinweis an die Pflege - als Meldung wie "Problem melden", die
  // der Pflege-Push mitzaehlt
  function hallenHinweisKnopf(schl, platz, kennung) {
    leeren(platz);
    platz.className = "ort-zuordnen";
    var knopf = h("button", { type: "button", class: "mg-neben hallen-hinweis-knopf", text: "Ich weiß die Halle", onclick: function () {
      (fn("halle_vorschlag") ? halleWaehlen("Welche Halle ist es?", "esrw.de nennt nur „" + schl + "“. Dein Vorschlag geht an die Pflege.") : eingabeBlatt({ titel: "Welche Halle ist es?",
        text: "esrw.de nennt nur „" + schl + "“. Dein Hinweis geht an die Pflege; dort wird der Ort einmal zugeordnet, dann stimmt er für alle.",
        eingabe: { wert: "", mehrzeilig: true, zeilen: 3, max: 300 }, ja: "Senden", nein: "Abbrechen" }, "Welche Halle ist es?"))
        .then(function (text) {
          text = String(text || "").trim();
          if (!text) return;
          knopf.disabled = true;
          return Promise.resolve(sb.from("rueckmeldungen").insert({ user_id: session.user.id, slug: (profil && profil.slug) || null,
            fassung: String((window.ESRW && window.ESRW.fassung) || "").slice(0, 20), seite: ("#spiel/" + (kennung || "")).slice(0, 120),
            geraet: "Hallenhinweis", text: ("Halle für „" + schl + "“: " + text).slice(0, 2000) })).then(function (r) {
            if (r && r.error) throw r.error;
            leeren(platz);
            platz.appendChild(h("small", { class: "meta", text: "Danke! Dein Hinweis ist bei der Pflege. Sobald der Ort zugeordnet ist, steht die Halle hier für alle." }));
          });
        }).catch(function (e) { knopf.disabled = false; meldung("Hinweis nicht gesendet: " + fehlerText(e), "warn"); });
    } });
    platz.appendChild(knopf);
  }

  // 2.14 (Beta "halle_vorschlag"): die Halle aus der Liste waehlen statt
  // tippen - so trifft der Vorschlag genau einen Namen, den die Pflege
  // uebernehmen kann. Liefert null (abgebrochen), "" (weiss nicht) oder Text.
  function halleWaehlen(titel, text, jetzige) {
    var adr = (ctx.daten && ctx.daten.adressen) || {};
    function zeile(wert, name, klein) {
      var z = h("button", { type: "button", class: "falt-kopf" }, [h("b", { class: "mit-unter" }, [name, klein ? h("small", { text: klein }) : null])]);
      z._wert = wert; return z;
    }
    var andere = zeile("frei", "Andere Halle", "steht nicht in der Liste"), offen = zeile("offen", "Weiß ich nicht", "nur melden, dass sie nicht stimmt");
    andere._immer = offen._immer = true;
    var namen = Object.keys(adr).filter(function (n) { return n !== jetzige; }).sort(function (a, b) { return a.localeCompare(b, "de"); });
    return ctx.nachfrage({ titel: titel, text: text, ja: false, suche: "Halle oder Ort suchen …",
      wahl: namen.map(function (n) { return zeile("h:" + n, n, adr[n]); }).concat([andere], jetzige ? [offen] : []) }).then(function (w) {
      if (!w) return null;
      if (w === "offen") return "";
      if (w !== "frei") return w.slice(2);
      return eingabeBlatt({ titel: "Welche Halle ist es?", text: "Name oder Ort, so genau du es weißt.",
        eingabe: { wert: "", max: 200, platzhalter: "Halle oder Ort" }, ja: "Weiter", nein: "Abbrechen", art: "normal" }, "Welche Halle ist es?")
        .then(function (t) { return String(t || "").trim() || null; });
    });
  }
  // 2.04 (Beta "halle_melden"): die Halle steht da, ist aber falsch. Die
  // Meldung laeuft wie ein Hallenhinweis, der Heimverein steht vorn: ihm
  // ordnet die Pflege die richtige Halle zu. Seit 2.15 genauso die Uhrzeit
  // (Beta "zeit_vorschlag"), und die Spielseite zeigt, was daraus wurde.
  var VORSCHLAG_JA = "Danke! Für das Spiel steht jetzt ", VORSCHLAG_NEIN = "Danke! Nachgesehen, es bleibt, wie es in der App steht.";
  // Was aus einer eigenen Meldung wurde. Rechnet ohne DOM.
  function vorschlagStand(z) {
    var t = String(z.text || ""), m = /Richtig: ([\s\S]+)$/.exec(t), a = String(z.antwort || "");
    var r = { art: z.geraet === "Zeithinweis" ? "zeit" : "halle", wert: m ? m[1].trim() : "", lage: "offen", marke: "wird geprüft", text: "" };
    if (a.indexOf(VORSCHLAG_JA) === 0 || /^Danke! „.+“ ist jetzt .+ zugeordnet\./.test(a)) { r.lage = "gut"; r.marke = "übernommen"; }
    // Dahinter steht seit 2.16 manchmal ein Grund
    else if (a.indexOf(VORSCHLAG_NEIN) === 0) { r.lage = "fertig"; r.marke = "bleibt so"; r.text = a.slice(VORSCHLAG_NEIN.length).trim(); }
    else if (a) { r.lage = "fertig"; r.marke = "beantwortet"; r.text = a; }
    else if (z.erledigt) { r.lage = "fertig"; r.marke = "geprüft"; }
    return r;
  }
  // Einmal fuer alle Spiele: wer durch die Spielseiten blaettert, fragt sonst
  // jedes Mal. Gilt fuer fuenf Minuten und nur fuer dieses Konto.
  var eigeneVorschlaege = null;
  function vorschlaegeLaden() {
    var uid = session && session.user.id;
    if (!uid) return Promise.resolve([]);
    if (eigeneVorschlaege && eigeneVorschlaege.uid === uid && Date.now() - eigeneVorschlaege.am < 300000) return eigeneVorschlaege.p;
    var p = Promise.resolve(sb.from("rueckmeldungen").select("id,zeit,seite,geraet,text,erledigt,antwort").eq("user_id", uid)
      .in("geraet", ["Hallenhinweis", "Zeithinweis"]).order("zeit", { ascending: false }).limit(50)).then(function (r) {
      if (r && r.error) throw r.error;
      return (r && r.data) || [];
    });
    eigeneVorschlaege = { uid: uid, am: Date.now(), p: p };
    p.catch(function () { eigeneVorschlaege = null; });
    return p;
  }
  function vorschlagSenden(s, kennung, art, text) {
    var zeit = art === "zeit", d = new Date(s.beginn);
    return Promise.resolve(sb.from("rueckmeldungen").insert({ user_id: session.user.id, slug: (profil && profil.slug) || null,
      fassung: String((window.ESRW && window.ESRW.fassung) || "").slice(0, 20), seite: ("#spiel/" + (kennung || "")).slice(0, 120), geraet: zeit ? "Zeithinweis" : "Hallenhinweis",
      text: ((zeit ? "Bully" : "Halle") + " für „" + luekenSchluessel(s) + "“: " + HALLE_FALSCH + " (" + (zeit ? datum(d) + ", " + uhr(d) + " Uhr" : s.halle + ", Spiel am " + datum(d)) + "). "
        + (text ? "Richtig: " + text : "Richtige Halle nicht bekannt.")).slice(0, 2000) })).then(function (r) {
      if (r && r.error) throw r.error;
      eigeneVorschlaege = null;
      ctx.nutzen(zeit ? "zeit_vorschlag" : fn("halle_vorschlag") ? "halle_vorschlag" : "halle_melden");
    });
  }
  // 2.16 (Beta "vorschlag_zurueck"): geloescht wird nur, was noch niemand
  // geprueft hat. Liefert false, wenn die Datenbank nichts geloescht hat.
  function vorschlagWeg(ids) {
    return Promise.resolve(sb.from("rueckmeldungen").delete().in("id", ids).is("erledigt", null).select("id")).then(function (r) {
      if (r && r.error) throw r.error;
      eigeneVorschlaege = null;
      return !!((r && r.data) || []).length;
    });
  }
  // mitHalle: ob an der Halle etwas zu melden ist, entscheidet die Spielseite
  function halleFalschKnopf(s, platz, kennung, mitHalle) {
    var ausListe = fn("halle_vorschlag"), kannHalle = mitHalle && (ausListe || fn("halle_melden")), kannZeit = fn("zeit_vorschlag"), d = new Date(s.beginn);
    function halleFragen() {
      if (!ausListe) return eingabeBlatt({ titel: "Halle stimmt nicht?", text: "In der App steht „" + s.halle + "“. Weißt du, wo gespielt wird? Das Feld darf auch leer bleiben.",
        eingabe: { wert: "", max: 200, platzhalter: "Richtige Halle oder Ort" }, ja: "Melden", nein: "Abbrechen", art: "normal" }, "Wo wird gespielt?");
      return halleWaehlen("Wo wird gespielt?", "In der App steht „" + s.halle + "“.", s.halle).then(function (t) {
        // In einer langen Liste vertippt man sich leicht
        if (!t) return t;
        return ctx.nachfrage({ titel: t + " vorschlagen?", text: "Für das Spiel " + ctx.amStueck(s.paarung) + " (" + datum(d) + "). Die Pflege prüft den Vorschlag, bis dahin bleibt alles, wie es ist.", ja: "Vorschlagen", art: "normal" })
          .then(function (ok) { return ok ? t : null; });
      });
    }
    function zwei(n) { return ("0" + n).slice(-2); }
    function zeitFragen(bisher) {
      var m = /^(\d{2})\.(\d{2})\.(\d{4}), (\d{2}):(\d{2})/.exec(bisher || "");
      var feld = m ? m[3] + "-" + m[2] + "-" + m[1] + "T" + m[4] + ":" + m[5]
        : d.getFullYear() + "-" + zwei(d.getMonth() + 1) + "-" + zwei(d.getDate()) + "T" + zwei(d.getHours()) + ":" + zwei(d.getMinutes());
      return eingabeBlatt({ titel: "Wann ist Bully?", text: "In der App steht " + ctx.amStueck(datum(d) + ", " + uhr(d) + " Uhr") + ". Die Pflege prüft den Vorschlag, bis dahin bleibt alles, wie es ist.",
        eingabe: { typ: "datetime-local", wert: feld, pruefen: function (v) { var n = new Date(v); return !isNaN(n) && n.getTime() !== d.getTime() && Math.abs(n - d) < 200 * 86400000; } },
        ja: "Vorschlagen", nein: "Abbrechen", art: "normal" }, "Wann ist Bully?").then(function (v) {
        var n = v ? new Date(v) : null;
        return n && !isNaN(n) ? zwei(n.getDate()) + "." + zwei(n.getMonth() + 1) + "." + n.getFullYear() + ", " + zwei(n.getHours()) + ":" + zwei(n.getMinutes()) + " Uhr" : null;
      });
    }
    function artFragen(halle, zeit) {
      if (!halle || !zeit) return Promise.resolve(halle ? "halle" : "zeit");
      function zeile(wert, name, jetzt) { var z = h("button", { type: "button", class: "falt-kopf" }, [h("b", { class: "mit-unter" }, [name, h("small", { text: "jetzt " + jetzt })])]); z._wert = wert; return z; }
      return ctx.nachfrage({ titel: "Was stimmt nicht?", ja: false, wahl: [zeile("halle", "Halle", s.halle), zeile("zeit", "Uhrzeit oder Tag", ctx.amStueck(datum(d) + ", " + uhr(d) + " Uhr"))] });
    }
    function mitWochentag(t) {
      var m = /^(\d{2})\.(\d{2})\.(\d{4}), (.+)$/.exec(t);
      return m ? datum(new Date(+m[3], m[2] - 1, +m[1])) + ", " + m[4] : t;
    }
    // Ist der Vorschlag noch da, fehlt der Datenbank die Regel aus v109. Ist
    // er weg oder beantwortet, war die Pflege schneller.
    function nichtWeg(ids) {
      return vorschlaegeLaden().then(function (l) {
        if (l.some(function (z) { return ids.indexOf(z.id) >= 0 && vorschlagStand(z).lage === "offen"; })) {
          spalteFehlt("rueckmeldungen.zurueck", 109, "Vorschläge ändern und zurückziehen");
          meldung("Das geht gerade nicht, dein Vorschlag steht noch.", "warn");
        } else meldung("Dein Vorschlag wurde inzwischen geprüft.", "warn");
        zeichnen(l);
      });
    }
    function wege(v, ids) {
      function knopf(name, tun) {
        var k = h("button", { type: "button", class: "textknopf", text: name, onclick: function () {
          Promise.resolve(tun()).catch(function (e) {
            meldung("Nicht gespeichert: " + fehlerText(e), "warn");
            return vorschlaegeLaden().then(zeichnen).catch(function () {});
          });
        } });
        return k;
      }
      return h("div", { class: "vorschlag-wege" }, [
        // Eine Halle aendern kann nur, wer eine vorschlagen kann
        (v.art === "zeit" ? kannZeit : kannHalle) ? knopf("Ändern", function () {
          return (v.art === "zeit" ? zeitFragen(v.wert) : halleFragen()).then(function (text) {
            if (text === null || text === false || (text && text === v.wert)) return;
            return vorschlagWeg(ids).then(function (weg) {
              if (!weg) return nichtWeg(ids);
              return vorschlagSenden(s, kennung, v.art, String(text || "").trim()).then(vorschlaegeLaden).then(function (l) { kurzMeldung("Vorschlag geändert ✓", "gut"); zeichnen(l); });
            });
          });
        }) : null,
        knopf("Zurückziehen", function () {
          return ctx.nachfrage({ titel: "Vorschlag zurückziehen?", text: "Die Pflege sieht ihn dann nicht mehr.", ja: "Zurückziehen" }).then(function (ok) {
            if (!ok) return;
            return vorschlagWeg(ids).then(function (weg) {
              if (!weg) return nichtWeg(ids);
              return vorschlaegeLaden().then(function (l) { kurzMeldung("Zurückgezogen ✓", "gut"); zeichnen(l); });
            });
          });
        }), ctx.betaMarke("vorschlag_zurueck")]);
    }
    function zeichnen(liste) {
      leeren(platz);
      var offen = {}, schon = {};
      var hier = liste.filter(function (z) { return z.seite === ("#spiel/" + (kennung || "")).slice(0, 120); });
      hier.forEach(function (z) {
        var v = vorschlagStand(z);
        // Je Halle und Uhrzeit nur der neueste
        if (schon[v.art]) return;
        schon[v.art] = true; if (v.lage === "offen") offen[v.art] = true;
        platz.appendChild(h("div", { class: "vorschlag-stand" }, [
          h("span", {}, [h("small", { class: "meta", text: v.wert ? "Dein Vorschlag" : "Deine Meldung" }), h("b", { text: v.wert ? ctx.amStueck(mitWochentag(v.wert)) : "Halle stimmt nicht" }),
            v.text ? h("small", { class: "meta", text: v.text }) : null]),
          h("span", { class: "merkzeichen" + (v.lage === "gut" ? " gut" : ""), text: v.marke })]));
        // Derselbe Vorschlag kann von einem zweiten Geraet noch einmal offen sein
        if (v.lage === "offen" && fn("vorschlag_zurueck")) platz.appendChild(wege(v, hier.filter(function (y) {
          return y.geraet === z.geraet && vorschlagStand(y).lage === "offen"; }).map(function (y) { return y.id; })));
      });
      var halle = kannHalle && !offen.halle, zeit = kannZeit && !offen.zeit;
      if (!halle && !zeit) return;
      var marke = ctx.betaMarke(!halle ? "zeit_vorschlag" : ausListe ? "halle_vorschlag" : "halle_melden");
      var knopf = h("button", { type: "button", class: "textknopf", onclick: function () {
        artFragen(halle, zeit).then(function (art) {
          if (art !== "halle" && art !== "zeit") return;
          return (art === "zeit" ? zeitFragen() : halleFragen()).then(function (text) {
            if (text === null || text === false) return;
            knopf.disabled = true;
            return vorschlagSenden(s, kennung, art, String(text || "").trim()).then(function () {
              kurzMeldung("Danke! Die Pflege prüft das.", "gut");
              return vorschlaegeLaden().then(zeichnen);
            });
          });
        }).catch(function (e) { knopf.disabled = false; meldung("Meldung nicht gesendet: " + fehlerText(e), "warn"); });
      } }, [platz._kurz ? "Stimmt nicht?" : halle && zeit ? "Halle oder Uhrzeit falsch?" : zeit ? "Andere Uhrzeit vorschlagen" : ausListe ? "Andere Halle vorschlagen" : "Halle stimmt nicht", marke ? " " : null, marke]);
      platz.appendChild(knopf);
    }
    // Kommt keine Antwort, geht das Melden trotzdem
    vorschlaegeLaden().catch(function () { return []; }).then(zeichnen);
  }
  var HALLE_FALSCH = "stimmt nicht";

  function pushRendern(box) {
    var status = box._status || box.querySelector(".status"), text = box.querySelector("p");
    function setze(lage, txt, knopfText, aktion) {
      status.className = "status " + (lage === "an" ? "an" : "aus");
      status.textContent = lage === "an" ? "an" : lage === "aus" ? "aus" : "nicht möglich";
      text.textContent = txt;
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) { b.remove(); });
      // Vier Felder haengen hier, querySelector traf nur das erste: nach dem
      // Ausschalten standen Wochenvorschau, Abrechnung, Gespann und Vorlauf
      // weiter da, beim Wiedereinschalten doppelt.
      Array.prototype.forEach.call(box.querySelectorAll(".mg-woche, .mg-quittung, .mitteilungen-schritte"), function (x) { x.remove(); });
      if (knopfText) box.appendChild(h("button", { type: "button", class: "haupt", text: knopfText, onclick: aktion }));
      if (lage === "an") {
        var w = h("input", { type: "checkbox" }); w.checked = !(ctx && ctx.lesen && ctx.lesen("pushwoche") === "0");
        w.addEventListener("change", function () { if (ctx && ctx.schreiben) ctx.schreiben("pushwoche", w.checked ? null : "0"); if (ctx && ctx.einstellungenSync) ctx.einstellungenSync(); kurzMeldung(w.checked ? "Wochenvorschau an, sie kommt sonntags ab 18 Uhr." : "Wochenvorschau aus.", ""); });
        box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:10px" }, [w, " Sonntags die Vorschau auf deine Woche"]));
        var fr = h("input", { type: "checkbox" }); fr.checked = !(ctx && ctx.lesen && ctx.lesen("pushfreischaltung") === "0");
        fr.addEventListener("change", function () { if (ctx && ctx.schreiben) ctx.schreiben("pushfreischaltung", fr.checked ? null : "0"); if (ctx && ctx.einstellungenSync) ctx.einstellungenSync(); kurzMeldung(fr.checked ? "Erinnerung an, sie kommt mittwochs ab 18 Uhr." : "Erinnerung an die Freischaltung aus.", ""); });
        box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, [fr, " Mittwochs an die Freischaltung bei esrw.de erinnern"]));
        if (fn("notizen")) {
          var mk = h("input", { type: "checkbox" }); mk.checked = !(ctx && ctx.lesen && ctx.lesen("pushmarken") === "0");
          mk.addEventListener("change", function () { if (ctx && ctx.schreiben) ctx.schreiben("pushmarken", mk.checked ? null : "0"); if (ctx && ctx.einstellungenSync) ctx.einstellungenSync(); });
          box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, [mk, " Eine Woche nach einem markierten Spiel nachfragen"]));
        }
        var ab = h("input", { type: "checkbox" }); ab.checked = !(ctx && ctx.lesen && ctx.lesen("pushabrechnung") === "0");
        ab.addEventListener("change", function () { if (ctx && ctx.schreiben) ctx.schreiben("pushabrechnung", ab.checked ? null : "0"); if (ctx && ctx.einstellungenSync) ctx.einstellungenSync(); });
        box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, [ab, " Nach dem Spiel „Spiel abrechnen?“ (abends, mit Vorbelegung)"]));

        // Wechselt jemand im Gespann, war das bisher nur im Protokoll zu
        // sehen - obwohl es das eigene Spiel betrifft.
        var gp = h("input", { type: "checkbox" }); gp.checked = !(ctx && ctx.lesen && ctx.lesen("pushgespann") === "0");
        gp.addEventListener("change", function () {
          if (ctx && ctx.schreiben) ctx.schreiben("pushgespann", gp.checked ? null : "0");
          if (ctx && ctx.einstellungenSync) ctx.einstellungenSync();
          kurzMeldung(gp.checked ? "Du bekommst Bescheid, wenn sich dein Gespann ändert." : "Gespannwechsel kommen nicht mehr per Push.", "");
        });
        box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, [gp, " Wenn sich dein Gespann ändert"]));
        if (fn("dokument_push")) {
          var dp = h("input", { type: "checkbox" }); dp.checked = !(ctx && ctx.lesen && ctx.lesen("pushdokument") === "0");
          dp.addEventListener("change", function () {
            if (ctx && ctx.schreiben) ctx.schreiben("pushdokument", dp.checked ? null : "0");
            if (ctx && ctx.einstellungenSync) ctx.einstellungenSync();
            kurzMeldung(dp.checked ? "Du bekommst Bescheid, wenn jemand ein Dokument an dein Spiel hängt." : "Neue Dokumente kommen nicht mehr per Push.", "");
          });
          box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" }, [dp, " Wenn jemand ein Dokument an dein Spiel hängt", ctx.betaMarke("dokument_push")]));
        }

        // Fassung 330: der Pflege-Hinweis geht an den Betreiber (das erste
        // Admin-Konto), nicht mehr an jeden Admin. Ohne eigene Wahl zeigt
        // der Haken, was der Workflow tut.
        if (profil && profil.admin) {
          var pf = h("input", { type: "checkbox" });
          var pfWahl = ctx && ctx.lesen ? ctx.lesen("pushpflege") : null;
          pf.checked = pfWahl === "1";
          if (!pfWahl) Promise.resolve(sb.from("profile").select("id").eq("admin", true).order("angelegt", { ascending: true }).limit(1))
            .then(function (r) { if (r && !r.error && r.data && r.data[0]) pf.checked = r.data[0].id === session.user.id; }).catch(function () {});
          pf.addEventListener("change", function () {
            if (ctx && ctx.schreiben) ctx.schreiben("pushpflege", pf.checked ? "1" : "0");
            if (ctx && ctx.einstellungenSync) ctx.einstellungenSync();
            kurzMeldung(pf.checked ? "Pflege-Hinweise an: zwischen 8 und 21 Uhr, wenn sich die Liste ändert." : "Pflege-Hinweise aus.", "");
          });
          box.appendChild(h("label", { class: "mg-check mg-woche", style: "display:flex;gap:8px;align-items:center;margin-top:6px" },
            [pf, " Pflege-Hinweise (nur Admins): offene Anschriften, Hallen, Freischaltungen"]));
        }

        // Wann die Spieltag-Erinnerung kommt. "07:00" war lange die einzige
        // Antwort - wer um sieben noch schlaeft, hatte sie mittags vergessen.
        var VORLAUF = [["", "07:00 Uhr"], ["3", "3 Std. vorher"], ["6", "6 Std. vorher"], ["12", "12 Std. vorher"], ["abend", "Abend davor"]];
        var jetztV = (ctx && ctx.lesen && ctx.lesen("pushvorlauf")) || "";
        var stufen = h("span", { class: "stufen" }, VORLAUF.map(function (v) {
          return h("button", { type: "button", class: v[0] === jetztV ? "aktiv" : "", text: v[1], onclick: function (ev) {
            Array.prototype.forEach.call(stufen.querySelectorAll("button"), function (b2) { b2.classList.remove("aktiv"); });
            ev.target.classList.add("aktiv");
            if (ctx && ctx.schreiben) ctx.schreiben("pushvorlauf", v[0] || null);
            if (ctx && ctx.einstellungenSync) ctx.einstellungenSync();
            kurzMeldung(v[0] === "abend" ? "Die Erinnerung kommt am Abend davor ab 18 Uhr."
              : v[0] ? "Die Erinnerung kommt " + v[0] + " Stunden vor dem Treffpunkt."
              : "Die Erinnerung kommt am Spieltag ab 07:00 Uhr.", "");
          } });
        }));
        box.appendChild(h("label", { class: "mg-woche mg-vorlauf", style: "display:flex;flex-direction:column;gap:6px;align-items:flex-start;margin-top:10px" }, [
          h("span", {}, [h("b", { text: "Erinnerung ans Spiel" }),
            h("small", { style: "display:block", text: "Uhrzeit, Treffpunkt, Halle und Abfahrt. Wann sie kommt, stellst du ein." })]),
          stufen]));

        box.appendChild(pushTageBlock());

        // Der Verlauf unten zeigt nur, was auf diesem Geraet angekommen ist.
        // Ob der Server ueberhaupt etwas geschickt hat, weiss push_gesendet.
        var quittung = h("small", { class: "meta mg-quittung", style: "display:block;margin-top:8px", text: "Letzte Erinnerung: wird nachgesehen \u2026" });
        box.appendChild(quittung);
        // Fassung 338: die Geraete auch hier, nicht nur im Konto - hier
        // sucht man, wenn auf dem alten Handy noch Mitteilungen ankommen
        var geraeteRahmen = h("div", { class: "mg-woche" });
        box.appendChild(geraeteRahmen);
        sb.from("push_abos").select("id,geraet,angelegt,endpoint").eq("user_id", session.user.id).order("angelegt", { ascending: false })
          .then(function (rg) {
            var abos = (rg && rg.data) || [];
            if (!geraeteRahmen.isConnected || !abos.length) return;
            geraeteRahmen.appendChild(h("p", { class: "listen-kopf", style: "margin:12px 0 2px", text: abos.length === 1 ? "Gerät mit Mitteilungen" : abos.length + " Geräte mit Mitteilungen" }));
            geraeteRahmen.appendChild(pushGeraeteListe(abos, function () { pushRendern(box); }));
          }).catch(function () {});
        sb.from("push_gesendet").select("schluessel,gesendet").eq("user_id", session.user.id)
          .order("gesendet", { ascending: false }).limit(1)
          .then(function (rq) {
            if (!quittung.isConnected) return;
            if (rq.error) { quittung.textContent = "Letzte Erinnerung: nicht abrufbar (" + fehlerText(rq.error) + ")"; return; }
            var z = rq.data && rq.data[0];
            if (!z) { quittung.textContent = "Der Server hat dir noch keine Erinnerung geschickt."; return; }
            var d = new Date(z.gesendet);
            quittung.textContent = "Letzte Erinnerung: " + tagText(d) + ", " + uhr(d) + " \u00b7 " + pushArt(z.schluessel);
          })
          .catch(function (eq) {
            if (quittung.isConnected) quittung.textContent = "Letzte Erinnerung: nicht abrufbar (" + fehlerText(eq) + ")";
          });
      }
      if (lage === "an") box.appendChild(pushBeispiele());
      if (lage === "an") box.appendChild(h("button", { type: "button", class: "mg-neben", style: "margin-top:8px;width:100%", text: "Testnachricht auf diesem Gerät", onclick: function () {
        navigator.serviceWorker.ready.then(function (reg) {
          return reg.showNotification("Einteilungen: Test", { body: "Wenn du das siehst, kommen Mitteilungen an. Echte Push-Nachrichten schickt der Server bei Änderungen.", icon: "icon-192.png", badge: "icon-192.png", tag: "test" });
        }).then(function () { kurzMeldung("Testnachricht geschickt, sie erscheint oben oder in der Mitteilungszentrale.", "gut"); })
          .catch(function (e) { meldung("Konnte nicht anzeigen: " + (e.message || e), "warn"); });
      } }));
    }
    var alsApp = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    if (!pushCfg || !pushCfg.public_key) return setze("nein", "Push ist vom Betreiber noch nicht eingerichtet (Anleitung Schritt 11).");
    if (!("PushManager" in window) || !("serviceWorker" in navigator) || !("Notification" in window)) {
      // Der Satz kommt aus app.js, damit er auf Android nicht von
      // Safari redet. Ohne Kontext der alte Wortlaut.
      var ablegen = (ctx && ctx.appAblegen) ? ctx.appAblegen() : "in Safari auf „Teilen“ → „Zum Home-Bildschirm“";
      return setze("nein", alsApp ? "Dieser Browser kann kein Web Push." : "Dafür muss die App auf dem Bildschirm liegen: " + ablegen + ", dann hier wieder öffnen.");
    }
    if (Notification.permission === "denied") {
      setze("aus", "Mitteilungen sind abgelehnt. So erlaubst du sie wieder:");
      box.appendChild(mitteilungenSchritte());
      return;
    }
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (abo) {
        if (abo) {
          setze("an", "Dieses Gerät bekommt eine Nachricht, wenn für " + (profil.name || "dich") + " eine Einteilung dazukommt, sich ändert oder wegfällt, auch bei geschlossener App.",
                "Push ausschalten", function () { pushAus(abo).then(function () { pushRendern(box); }); });
          // Abo sicherheitshalber (wieder) eintragen, falls die Zeile fehlt.
          // Das kommt wirklich vor: push_senden.py loescht sie, wenn der
          // Push-Dienst 404 oder 410 meldet - das Abo im Browser bleibt
          // davon unberuehrt. Scheitert die Reparatur, darf daneben nicht
          // "dieses Geraet bekommt eine Nachricht" stehenbleiben: es
          // bekommt dann keine, und zwar unbemerkt.
          pushEintragen(abo).catch(function (e) {
            if (box.isConnected) pushWarnung(box, abo, e);
          });
        } else {
          setze("aus", "Echte Push-Nachricht bei neuen Einteilungen, auch wenn die App zu ist.",
                "Push einschalten", function () {
                  pushAn(reg).then(function () { pushRendern(box); })
                    .catch(function (e) { meldung("Push konnte nicht eingeschaltet werden: " + (e.message || e), "warn"); });
                });
        }
      });
    }).catch(function () { setze("nein", "Service Worker nicht bereit, bitte die Seite neu laden."); });
  }

  // Das Abo liegt im Browser, aber die Zeile in der Datenbank fehlt und
  // liess sich nicht nachtragen. Ohne Zeile verschickt der Workflow
  // nichts. Die Marke oben wechselt deshalb auf "gestoert" - sie ist das,
  // worauf man schaut.
  function pushWarnung(box, abo, fehler) {
    var alt = box.querySelector(".push-warnung");
    if (alt) alt.remove();
    var marke = box._status || box.querySelector(".status");
    if (marke) { marke.className = "status aus"; marke.textContent = "gestört"; }
    var nochmal = h("button", { type: "button", class: "anfrage", text: "Nochmal versuchen" });
    nochmal.addEventListener("click", function () {
      nochmal.disabled = true;
      nochmal.textContent = "versucht …";
      pushEintragen(abo).then(function () {
        kurzMeldung("Gerät wieder angemeldet ✓", "gut");
        pushRendern(box);
      }, function (e2) {
        nochmal.disabled = false;
        nochmal.textContent = "Nochmal versuchen";
        meldung("Ging nicht: " + fehlerText(e2), "warn");
      });
    });
    box.appendChild(h("div", { class: "hinweis warn push-warnung" }, [
      h("span", {}, [
        h("b", { text: "Dieses Gerät ist beim Server nicht angemeldet." }),
        h("small", { style: "display:block", text:
          "Die Mitteilungen sind im Browser erlaubt, aber die Zeile in der Datenbank fehlt. "
          + "So verschickt der stündliche Lauf nichts an dich. " + fehlerText(fehler) }),
        nochmal])]));
  }

  // Fassung 338: "iPhone" zweimal in der Liste half beim Aufraeumen
  // nicht - welches ist das alte? Jetzt mit Browser und, wo Android es
  // verraet, dem Modell.
  function geraetName(ua) {
    ua = ua || "";
    var sys = /iPad/.test(ua) ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android"
      : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "Gerät";
    var modell = sys === "Android" ? ((ua.match(/Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?\)/) || [])[1] || "") : "";
    if (/^K$|^wv$/i.test(modell)) modell = "";   // Chrome kuerzt das Modell seit 2023 auf "K"
    var br = /EdgA?\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox"
      : /OPR\//.test(ua) ? "Opera" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
    return [sys, modell, br].filter(Boolean).join(" · ").slice(0, 80);
  }
  function geraetAnzeige(name) {
    return name === "Macintosh" ? "Mac" : name === "?" || !name ? "Gerät" : name;
  }
  // Liste der Geraete mit Mitteilungen: im Konto und in den Push-
  // Einstellungen. Die Zeilen entstehen erst, wenn feststeht, welches
  // Abo dieses Geraet ist; der Rahmen steht sofort, damit ein zweites
  // setze() in pushRendern ihn mit wegraeumt (Klasse mg-woche).
  function pushGeraeteListe(abos, nachher) {
    var liste = h("div", { class: "mg-woche push-geraete", style: "margin-top:8px" });
    var eigener = null;
    function weiter() {
      if (abos.length > 1) liste.appendChild(h("p", { class: "meta", style: "margin:0 0 4px",
        text: "Ein altes Handy bekommt sonst weiter Mitteilungen. Was du nicht mehr benutzt, meldest du hier ab." }));
      abos.forEach(function (a) {
        var dieses = eigener && eigener === a.endpoint;
        liste.appendChild(h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: geraetAnzeige(a.geraet) + (dieses ? " (dieses Gerät)" : "") }),
            h("small", { class: "meta", style: "display:block", text: "seit " + new Date(a.angelegt).toLocaleDateString("de-DE") })]),
          h("span", {}, [
            h("button", { type: "button", class: "textknopf", text: "Test", title: "Test-Push vom Server (beim nächsten Lauf, bis 30 Min.)", onclick: function () {
              sb.from("push_test").insert({ user_id: session.user.id, abo_id: a.id }).then(function (r2) { if (r2.error) meldung(fehlerText(r2.error), "warn"); else kurzMeldung("Test angefordert, er kommt beim nächsten Lauf (bis 30 Min.).", "gut"); });
            } }), " · ",
            h("button", { type: "button", class: "textknopf", text: "abmelden", onclick: function abmelden() {
              if (!gefragt(abmelden, this, arguments)({ titel: geraetAnzeige(a.geraet) + " abmelden?",
                text: dieses ? "Dieses Gerät bekommt dann keine Mitteilungen mehr." : "Das Gerät bekommt dann keine Mitteilungen mehr. Einschalten geht dort jederzeit wieder.",
                ja: "Abmelden", art: "gefahr" })) return;
              sb.from("push_abos").delete().eq("id", a.id).then(function (r3) {
                if (r3 && r3.error) { meldung(fehlerText(r3.error), "warn"); return; }
                if (dieses && navigator.serviceWorker) navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (abo) { if (abo) abo.unsubscribe(); }).catch(function () {});
                kurzMeldung("Gerät abgemeldet.", ""); if (nachher) nachher(dieses);
              });
            } })
          ])
        ]));
      });
    }
    if (navigator.serviceWorker && "PushManager" in window) navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (abo) { eigener = abo ? abo.endpoint : null; weiter(); }).catch(weiter);
    else weiter();
    return liste;
  }

  function pushEintragen(abo) {
    var j = abo.toJSON();
    var geraet = geraetName(navigator.userAgent);
    var zeile = { user_id: session.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, geraet: geraet };
    // Version 1.10: mit Version, ohne v89 wie bisher
    var mit = Object.assign({ app_version: String((ctx && ctx.fassung) || "").slice(0, 20) || null, zuletzt: new Date().toISOString() }, zeile);
    function eintragen(z) { return sb.from("push_abos").upsert(z, { onConflict: "endpoint" }); }
    return eintragen(mit).then(function (r) { return r.error ? eintragen(zeile) : r; })
      .then(function (r) { if (r.error) throw r.error; });
  }

  // Version 1.10: der Adminbereich zeigt je Geraet, welche Version laeuft -
  // so sieht man, wer noch an einer alten haengt. Geschrieben wird nur, wenn
  // sich die Version geaendert hat oder einmal am Tag (zuletzt).
  // Version 1.90 (v101): Summen ohne Namen. true heisst erledigt, auch wenn
  // nichts gezaehlt wurde; false: kein Netz, spaeter noch einmal. Admins
  // zaehlt auch die Datenbank nicht mit.
  function nutzungSenden(p) {
    if (!sb || !session || !profil) return Promise.resolve(false);
    if (profil.admin || !frei()) return Promise.resolve(true);
    return Promise.resolve(sb.rpc("nutzung_zaehlen", { p: p })).then(function (r) {
      return !r.error || r.error.code === "PGRST202" || r.error.code === "42883";
    }, function () { return false; });
  }
  function versionMelden() {
    var v = String((ctx && ctx.fassung) || "").slice(0, 20);
    if (!session || !sb || !v || v === "0" || !navigator.serviceWorker || !("PushManager" in window)) return;
    var merk = v + "|" + new Date().toISOString().slice(0, 10) + "|" + session.user.id;
    if (lokalLesen("push_version", "") === merk) return;
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (abo) {
      if (!abo || !session) return;
      return sb.from("push_abos").update({ app_version: v, zuletzt: new Date().toISOString() }).eq("endpoint", abo.endpoint)
        .then(function (r) {
          if (r.error) { spalteFehlt("push_abos.app_version", 89, "Admin → Push: Version je Gerät"); return; }
          lokalSchreiben("push_version", merk);
        });
    }).catch(function () {});
  }

  function pushAn(reg) {
    return Notification.requestPermission().then(function (erg) {
      if (erg !== "granted") throw new Error("Mitteilungen nicht erlaubt");
      return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ZuBytes(pushCfg.public_key) });
    }).then(function (abo) {
      return pushEintragen(abo).then(function () { kurzMeldung("Push ist an ✓", "gut"); });
    });
  }

  function pushAus(abo) {
    return sb.from("push_abos").delete().eq("endpoint", abo.endpoint).then(function () { return abo.unsubscribe(); })
      .then(function () { kurzMeldung("Push ist aus.", ""); })
      // Verschluckt sah das aus wie ein kaputter Knopf: die Ansicht zeigte
      // weiter "an", ohne ein Wort dazu. Nicht weitergeworfen - der
      // Aufrufer zeichnet danach neu, und "an" ist dann richtig.
      .catch(function (e) {
        meldung("Push ließ sich nicht ausschalten: " + fehlerText(e)
                + " Das Gerät bekommt weiter Nachrichten.", "warn");
      });
  }

  // ---- Telefonlink (tel: und wa.me) fuer Kollegenkarten

  function telefonLink(nr) {
    var ziffern = String(nr).replace(/[^\d+]/g, "");
    if (ziffern.indexOf("+") === 0) ziffern = ziffern.slice(1);
    else if (ziffern.indexOf("00") === 0) ziffern = ziffern.slice(2);
    else if (ziffern.indexOf("0") === 0) ziffern = "49" + ziffern.slice(1);
    return { tel: "tel:+" + ziffern, wa: "https://wa.me/" + ziffern };
  }

  // ---- Telefonbuch: eine Liste, zwei Quellen
  //
  // Der Betreiber pflegt die Tabelle "telefonliste", Kollegen geben ihre
  // eigene Nummer ueber "kontakte" frei. Lesen duerfen beides alle
  // Freigeschalteten (RLS), aendern darf die Betreiberliste nur der Admin -
  // deshalb steht die Pflege im Adminbereich und hier nur die Ansicht.
  function telefonbuchLaden() {
    return Promise.all([
      speichern(sb.from("telefonliste").select("*").order("name")),
      speichern(sb.from("kontakte").select("*"))
    ]).then(function (rr) {
      var a = rr[0] || {}, b = rr[1] || {};
      return { liste: (a.data || []), selbst: (b.data || []).filter(function (k) { return k.telefon; }),
               fehler: a.error || null };
    });
  }
  // Mit wem pfeift man? Aus den eigenen Spielen des laufenden Jahres -
  // diese Kollegen braucht man am haeufigsten, sie stehen oben.
  function gespannSlugs() {
    var aus = {}, meins = profil && profil.slug;
    if (!meins) return aus;
    var jetzt = Date.now(), von = jetzt - 150 * 86400000, bis = jetzt + 250 * 86400000;
    ((ctx.daten && ctx.daten.spiele) || []).forEach(function (s) {
      var t = new Date(s.beginn).getTime();
      if (t < von || t > bis) return;
      var bes = s.besetzung || [];
      if (!bes.filter(function (b) { return b.slug === meins; }).length) return;
      bes.forEach(function (b) {
        if (!b.slug || b.slug === meins) return;
        var e = aus[b.slug] || (aus[b.slug] = { kommt: 0, war: 0, naechstes: null });
        if (t >= jetzt) {
          e.kommt++;
          if (!e.naechstes || t < e.naechstes) e.naechstes = t;
        } else e.war++;
      });
    });
    return aus;
  }
  // Selbst freigegebene Nummer geht vor der Betreiberliste.
  function telefonbuchZeilen(d, gespann) {
    var aus = {}, personen = (ctx.daten && ctx.daten.personen) || [];
    function name(slug, ersatz) {
      var p = personen.filter(function (x) { return x.slug === slug; })[0];
      return (p && p.name) || ersatz || slug;
    }
    d.liste.forEach(function (z) {
      aus[z.slug] = { slug: z.slug, name: name(z.slug, z.name), telefon: z.telefon, anschrift: z.anschrift || "",
                      eigen: false, inListe: true };
    });
    d.selbst.forEach(function (k) {
      var alt = aus[k.slug] || {};
      aus[k.slug] = { slug: k.slug, name: name(k.slug, k.name), telefon: k.telefon || alt.telefon || "",
                      anschrift: k.anschrift || alt.anschrift || "", hinweis: k.hinweis || "",
                      bild: k.bild || null, rufname: k.rufname || null,
                      eigen: true, inListe: !!alt.inListe, betreiber: alt.telefon || null };
    });
    var liste = Object.keys(aus).map(function (k) { return aus[k]; });
    // Wer demnaechst mit einem auf dem Eis steht, steht oben - danach, wer
    // zuletzt dabei war, danach der Rest.
    if (gespann) liste.forEach(function (z) {
      var g = gespann[z.slug] || {};
      z.kommt = g.kommt || 0; z.war = g.war || 0; z.naechstes = g.naechstes || null;
      z.gespann = z.kommt * 1000 + z.war;
    });
    // Das naechste gemeinsame Spiel zuerst - danach, wer zuletzt dabei war.
    return liste.sort(function (a, b) {
      if (!!b.kommt !== !!a.kommt) return (b.kommt ? 1 : 0) - (a.kommt ? 1 : 0);
      if (a.naechstes && b.naechstes && a.naechstes !== b.naechstes) return a.naechstes - b.naechstes;
      if ((b.war || 0) !== (a.war || 0)) return (b.war || 0) - (a.war || 0);
      return String(a.name).localeCompare(String(b.name), "de");
    });
  }
  // Zeichen statt Woerter: auf dem Handy passen drei Knoepfe neben die
  // Nummer, "Anrufen WhatsApp Kopieren" tut das nicht.
  function ikonKnopf(zeichen, was, tun) {
    var b = h("button", { type: "button", class: "ikon-knopf", title: was, onclick: tun }, [ikone(zeichen)]);
    b.setAttribute("aria-label", was);
    return b;
  }
  function ikonLink(zeichen, was, ziel, extern) {
    var a = h("a", { class: "ikon-knopf", href: ziel, title: was }, [ikone(zeichen)]);
    if (extern) { a.target = "_blank"; a.rel = "noopener"; }
    a.setAttribute("aria-label", was);
    return a;
  }
  function kopieren(text, was) {
    function blatt() { if (ctx && ctx.kopierBlatt) ctx.kopierBlatt(was, text); else window.prompt(was + ":", text); }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { kurzMeldung(was + " kopiert ✓", "gut"); }, blatt);
    else blatt();
  }
  // Fassung 338: Eingaben im Blatt der App (ctx.eingabe). prompt() nur als
  // Rueckfall ohne app.js - auf dem Handy war es ein einzeiliges Feld,
  // in dem man den eigenen Text nicht sah.
  function eingabeBlatt(o, alt) {
    if (ctx && ctx.eingabe) return ctx.eingabe(o);
    return Promise.resolve(window.prompt(alt || o.titel, (o.eingabe && o.eingabe.wert) || ""));
  }
  // Karte: die App-Einstellung des Kollegen entscheidet, wo die Adresse aufgeht
  function kartenLink(adresse) {
    var q = encodeURIComponent(adresse);
    var w = ctx && ctx.lesen ? ctx.lesen("karten") : null;
    if (w === "apple" || (!w && /iPhone|iPad|Macintosh/.test(navigator.userAgent))) return "http://maps.apple.com/?q=" + q;
    return "https://www.google.com/maps/search/?api=1&query=" + q;
  }
  function telefonWege(nr) {
    var l = telefonLink(nr);
    return [
      ikonLink("i-telefon", "Anrufen", l.tel),
      ikonLink("i-chat", "WhatsApp", l.wa, true),
      ikonKnopf("i-kopieren", "Nummer kopieren", function () { kopieren(nr, "Nummer"); })
    ];
  }
  function anschriftWege(adresse) {
    return [
      ikonLink("i-pin", "Auf der Karte zeigen", kartenLink(adresse), true),
      ikonKnopf("i-kopieren", "Anschrift kopieren", function () { kopieren(adresse, "Anschrift"); })
    ];
  }
  // Eine Kachel je Kollege: Nummer und Anschrift, jede mit ihren Knoepfen.
  function telefonZeile(z, zusatz) {
    var karte = h("div", { class: "telefon-zeile" });
    var titel = z.rufname ? z.name + " (" + z.rufname + ")" : z.name;
    // Bild und Name fuehren aufs Profil - dort stehen die gemeinsamen
    // Spiele. Ohne Slug (eine Nummer aus der Telefonliste des
    // Betreibers, zu der kein Profil gehoert) bleibt es ein Kopf ohne
    // Link: ein Link ins Leere waere schlimmer als keiner.
    var kopf = z.slug
      ? h("a", { class: "kontakt-kopf kontakt-link", href: "#" + z.slug,
                 title: "Profil von " + titel + " ansehen" },
          [bildZeichen(z.name, z.slug, z.bild, "avatar-klein"), h("b", { text: titel })])
      : h("div", { class: "kontakt-kopf" },
          [bildZeichen(z.name, z.slug, z.bild, "avatar-klein"), h("b", { text: titel })]);
    var vz = ctx && ctx.vitrineZeichen ? ctx.vitrineZeichen(z.slug) : null;
    if (vz) kopf.appendChild(vz);
    if (z.kommt) kopf.appendChild(h("small", { class: "kontakt-marke",
      text: (z.naechstes ? "am " + datumLang(new Date(z.naechstes)).replace(/(\d{2}\.\d{2})\.\d{4}/, "$1.") + " zusammen" : "kommt zusammen")
        + (z.kommt > 1 ? " · noch " + (z.kommt - 1) + " weitere" : "") }));
    else if (z.war) kopf.appendChild(h("small", { class: "kontakt-marke",
      text: z.war === 1 ? "1 Spiel zusammen" : z.war + " Spiele zusammen" }));
    else if (z.eigen) kopf.appendChild(h("small", { class: "kontakt-marke", text: "selbst freigegeben" }));
    karte.appendChild(kopf);
    if (z.hinweis) karte.appendChild(h("small", { class: "meta", text: z.hinweis }));
    if (z.telefon) karte.appendChild(h("div", { class: "kontakt-wert" }, [
      h("span", { text: z.telefon }), h("span", { class: "telefon-wege" }, telefonWege(z.telefon))]));
    if (z.anschrift) karte.appendChild(h("div", { class: "kontakt-wert" }, [
      h("span", { text: z.anschrift }), h("span", { class: "telefon-wege" }, anschriftWege(z.anschrift))]));
    if (!z.telefon && !z.anschrift) karte.appendChild(h("small", { class: "meta", text: z.bild ? "nur das Bild freigegeben" : "keine Angaben" }));
    if (zusatz && zusatz.length) karte.appendChild(h("div", { class: "kontakt-wert kontakt-admin" }, [h("span", {}), h("span", { class: "telefon-wege" }, zusatz)]));
    return karte;
  }

  // Reiter "Kollegen". Fassung 375: Abschnitte wie auf den anderen Seiten
  // (Ueberschrift, darunter eine Karte), eine Zeile je Kollege mit Farbe,
  // und wer keine Nummer hat, steht zugeklappt darunter - sein Profil gibt
  // es trotzdem, und die Suche findet ihn auch.
  // Wann man sich das naechste Mal sieht, kurz genug fuer eine Marke neben dem Namen
  function zusammenText(ms, jetzt) {
    var d = new Date(ms), a = new Date(ms), h0 = new Date(jetzt || Date.now()); a.setHours(0, 0, 0, 0); h0.setHours(0, 0, 0, 0);
    var tage = Math.round((a - h0) / 86400000);
    return { bald: tage < 2, text: tage <= 0 ? "heute" : tage === 1 ? "morgen" : datumLang(d).replace(/\d{4}$/, "") };
  }
  function kollegenZeile(z, suche) {
    var titel = z.rufname ? z.name + " (" + z.rufname + ")" : z.name;
    var bild = bildZeichen(z.name, z.slug, z.bild, "avatar-klein");
    if (!z.bild && z.slug && ctx.farbeFuer) bild.style.backgroundColor = ctx.farbeFuer(z.slug);
    var name = h("span", { class: "kollegen-name" }, [h("b", { text: titel })]);
    var unter = z.kommt ? z.kommt + (z.kommt === 1 ? " Spiel demnächst" : " Spiele demnächst")
      : z.war ? (z.war === 1 ? "1 Spiel zusammen" : z.war + " Spiele zusammen") : "";
    if (!z.ohne && !z.telefon && !z.anschrift) unter = unter || (z.bild ? "nur das Bild freigegeben" : "keine Angaben");
    if (unter) name.appendChild(h("small", { text: ctx.amStueck(unter) }));
    if (z.hinweis) name.appendChild(h("small", { class: "kollegen-hinweis", text: z.hinweis }));
    // Ohne Slug (eine Nummer aus der Telefonliste ohne Profil) kein Link:
    // ein Link ins Leere waere schlimmer als keiner
    var kopf = z.slug
      ? h("a", { class: "kollegen-kopf", href: "#" + z.slug, title: "Profil von " + titel + " ansehen" }, [bild, name])
      : h("div", { class: "kollegen-kopf" }, [bild, name]);
    if (z.naechstes) {
      var wann = zusammenText(z.naechstes);
      kopf.appendChild(h("span", { class: "abstand-pille zusammen-marke" + (wann.bald ? " bald" : ""), title: "Euer nächstes Spiel zusammen",
        "aria-label": "nächstes Spiel zusammen " + wann.text, text: wann.text }));
    }
    var vz = ctx && ctx.vitrineZeichen ? ctx.vitrineZeichen(z.slug) : null;
    if (vz) kopf.appendChild(vz);
    var zeile = h("div", { class: "kollegen-zeile" }, [kopf]);
    if (z.telefon) zeile.appendChild(h("div", { class: "kollegen-wert" }, [
      h("span", { text: z.telefon }), h("span", { class: "kollegen-wege" }, telefonWege(z.telefon))]));
    if (z.anschrift) zeile.appendChild(h("div", { class: "kollegen-wert" }, [
      h("span", { text: z.anschrift }), h("span", { class: "kollegen-wege" }, anschriftWege(z.anschrift))]));
    return zeile;
  }
  // Version 1.20 (Beta "kollegen_az"): Buchstaben am Rand, Tippen oder
  // Wischen springt zum ersten Namen. Nur Spans - als Knoepfe waeren es
  // 26 Tippflaechen unter 44 px.
  function azLeiste(zeilen) {
    var erste = {};
    zeilen.forEach(function (z) {
      var b = String(z.name || "").charAt(0).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (!/[A-Z]/.test(b)) b = "#";
      if (!erste[b]) erste[b] = z;
    });
    var buchst = Object.keys(erste).sort();
    var leiste = h("div", { class: "az-leiste", "aria-hidden": "true" }, buchst.map(function (b) { return h("span", { text: b, "data-b": b }); }));
    function springe(e) {
      var p = e.touches ? e.touches[0] : e;
      var x = e.type === "click" ? e.target : document.elementFromPoint(p.clientX, p.clientY);
      var b = x && x.getAttribute && x.getAttribute("data-b");
      if (!b || !erste[b] || !erste[b]._el) return;
      if (e.cancelable) e.preventDefault();
      window.scrollTo(0, Math.max(0, erste[b]._el.getBoundingClientRect().top + window.scrollY - 70));
    }
    leiste.addEventListener("touchstart", springe, { passive: false });
    leiste.addEventListener("touchmove", springe, { passive: false });
    leiste.addEventListener("click", springe);
    return leiste;
  }
  function zeigeTelefonbuch() {
    var suche = h("input", { type: "search", class: "mg-suche kollegen-suche", placeholder: "Name oder Ort suchen …" });
    suche.setAttribute("aria-label", "Kollegen suchen");
    var stand = h("p", { class: "meta lade-zeile kollegen-stand" }, [h("i", { class: "lade-punkt" }), "Kollegen werden geladen …"]);
    var liste = h("div", { class: "kollegen-liste" }, [skelett(2)]);
    inhalt.appendChild(suche);
    inhalt.appendChild(stand);
    inhalt.appendChild(liste);

    // Version 2.28: liest man einmal, deshalb zugeklappt
    inhalt.appendChild(h("details", { class: "admin-hilfe kollegen-hilfe" }, [
      h("summary", { text: "Woher kommen die Nummern?" }),
      h("p", { class: "meta", text: istAdminAn() ? "Die Liste ändern nur Admins. Was Kollegen selbst freigeben, geht vor."
        : "Die Liste pflegt der Betreiber. Was du selbst freigibst, geht vor." }),
      h("p", { class: "meta mit-verweis" }, ["Deine eigene Nummer und Anschrift stehen im Profil. ",
        h("button", { type: "button", class: "textknopf", text: "Profil öffnen", onclick: function () { zeigeReiter("profil"); } })]),
      istAdminAn() ? h("p", { class: "meta mit-verweis" }, [h("button", { type: "button", class: "textknopf", text: "Liste pflegen",
        onclick: function () { location.hash = "#mitglieder/admin/telefon"; } })]) : null
    ].filter(Boolean)));

    telefonbuchLaden().then(function (d) {
      if (!liste.isConnected) return;
      leeren(liste);
      if (d.fehler) {
        stand.textContent = "";
        suche.remove();
        nichtGeladen(liste, "Die Telefonliste ließ sich gerade nicht laden.", d.fehler, zeigeTelefonbuch);
        return;
      }
      var gespann = gespannSlugs(), ich = profil && profil.slug;
      // Die eigene Nummer steht im Profil; in der Liste zaehlte sie bis 374
      // bei "4 Nummern" mit, bei "von 10 Kollegen" aber nicht (seit 342).
      var eigeneNr = !!ich && telefonbuchZeilen(d, gespann).some(function (z) { return z.slug === ich && z.telefon; });
      var alle = telefonbuchZeilen(d, gespann).filter(function (z) { return !ich || z.slug !== ich; });
      var drin = {};
      alle.forEach(function (z) { drin[z.slug] = 1; });
      var personen = ((ctx.daten && ctx.daten.personen) || []).filter(function (x) { return x.slug && x.slug !== ich; });
      var ohne = personen.filter(function (x) { return !drin[x.slug]; }).map(function (x) {
        var g = gespann[x.slug] || {};
        return { slug: x.slug, name: x.name, telefon: "", anschrift: "", ohne: true, kommt: g.kommt || 0, war: g.war || 0, naechstes: g.naechstes || null };
      }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "de"); });
      var mitNr = alle.filter(function (z) { return z.telefon; }).length;
      var mitAdr = alle.filter(function (z) { return z.anschrift; }).length;
      // Ohne eine einzige Nummer sagt das schon der Leerzustand darunter
      stand.textContent = !mitNr && !mitAdr ? "" : (personen.length ? mitNr + " von " + personen.length + " Kollegen mit Nummer" : mitNr + (mitNr === 1 ? " Nummer" : " Nummern"))
        + (mitAdr ? ", " + mitAdr + " mit Anschrift" : "") + ".";
      function abschnitt(titel, zeilen, suchend, az) {
        if (!zeilen.length) return;
        liste.appendChild(h("p", { class: "falt-titel" }, [titel, az && ctx.betaMarke ? ctx.betaMarke("kollegen_az") : null]));
        liste.appendChild(h("div", { class: "falt-gruppe kollegen-gruppe" }, zeilen.map(function (z) { var e = kollegenZeile(z, suchend); z._el = e; return e; })));
        if (az) { liste.classList.add("mit-az"); liste.appendChild(azLeiste(zeilen)); }
      }
      function zeichne() {
        var q = ctx.ohneZeichen(suche.value).trim();
        leeren(liste);
        ctx.markenNeu();
        if (q) {
          var treffer = alle.concat(ohne).filter(function (z) {
            return ctx.suchtextVon(z.name + " " + (z.rufname || "") + " " + (z.anschrift || "")).indexOf(q) >= 0;
          });
          if (!treffer.length) liste.appendChild(h("p", { class: "leer", text: "Niemand gefunden." }));
          abschnitt(treffer.length === 1 ? "1 Treffer" : treffer.length + " Treffer", treffer, true);
          treffer.forEach(function (z) { ctx.markenSetzen(z._el, q); });
          return;
        }
        var keineNr = alle.length ? null : h("div", { class: "leer" }, [
          h("p", { text: eigeneNr ? "Außer dir hat noch niemand eine Nummer freigegeben." : "Noch hat niemand eine Nummer freigegeben." }),
          fn("mitfahren") && !eigeneNr ? h("button", { type: "button", class: "mg-neben", text: "Meine Nummer freigeben",
            onclick: function () {
              zeigeReiter("profil");
              // Das Feld steht weit unten im Profil - gleich dorthin
              setTimeout(function () {
                var tel = inhalt.querySelector("input[type=tel]");
                if (tel) { tel.scrollIntoView({ block: "center" }); tel.focus({ preventScroll: true }); }
              }, 300);
            } }) : null]);
        // Wer demnaechst mit einem auf dem Eis steht, steht oben - auch ohne
        // Nummer: das Gespann will man vollstaendig sehen, nicht nur die
        // Haelfte mit Telefon. Reihenfolge wie in telefonbuchZeilen().
        function folge(a, b) {
          if (!!b.kommt !== !!a.kommt) return (b.kommt ? 1 : 0) - (a.kommt ? 1 : 0);
          if (a.naechstes && b.naechstes && a.naechstes !== b.naechstes) return a.naechstes - b.naechstes;
          if ((b.war || 0) !== (a.war || 0)) return (b.war || 0) - (a.war || 0);
          return String(a.name).localeCompare(String(b.name), "de");
        }
        var dabei = alle.concat(ohne).filter(function (z) { return z.kommt || z.war; }).sort(folge);
        var kommt = dabei.filter(function (z) { return z.kommt; });
        var war = dabei.filter(function (z) { return !z.kommt; });
        var rest = alle.filter(function (z) { return !z.kommt && !z.war; });
        var ohneRest = ohne.filter(function (z) { return !z.kommt && !z.war; });
        abschnitt("Demnächst mit dir im Gespann", kommt, true);
        abschnitt("Zuletzt zusammen", war, true);
        if (keineNr) liste.appendChild(keineNr);
        var mitAz = fn("kollegen_az") && rest.length > 12;
        if (mitAz) rest.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "de"); });
        liste.classList.remove("mit-az");
        abschnitt(kommt.length || war.length ? "Alle anderen" : "Mit Nummer", rest, false, mitAz);
        if (ohneRest.length) {
          liste.appendChild(h("p", { class: "falt-titel", text: "Ohne Nummer" }));
          liste.appendChild(h("div", { class: "falt-gruppe" }, [
            faltZeile(null, ohneRest.length === 1 ? "1 Kollege" : ohneRest.length + " Kollegen", "",
              ohneRest.map(function (z) { return kollegenZeile(z); }), "kollegen-ohne")]));
        }
      }
      suche.addEventListener("input", zeichne);
      // Ein Suchfeld ueber einer leeren Liste sucht nichts
      if (!alle.length && !ohne.length) suche.remove();
      zeichne();
    });
  }

  // ---- Extras je Spielkarte: Hallen-Wiki, Kontakte, Fahrgemeinschaft, Notiz
  //
  // Die Startseite ruft extrasLaden() einmal fuer alle sichtbaren Spiele
  // (vier Abfragen) und danach spielExtras() je Karte. Alles im Cache, bis
  // sich etwas aendert.

  var cache = { hallen: {}, kontakte: {}, telefon: {}, wohnorte: {}, mitfahrten: {}, notizen: {}, kommentare: {}, bestaetigt: {}, geladen: {} };
  // Umweg, wenn ich den Kollegen mitnehme (oder er mich): Luftlinie x 1,3.
  // Nur die erste Schaetzung - umwegRoute() rechnet danach auf der Strasse.
  // Bis Fassung 314 auf ganze km gerundet: wer fast auf der Strecke wohnt,
  // stand mit "Umweg ca. 0 km" da.
  function umwegFuer(vonA, ueberB, nachHalle) {
    var direkt = kmZwischen(vonA, nachHalle), via = kmZwischen(vonA, ueberB) + kmZwischen(ueberB, nachHalle);
    var umweg = Math.max(0, (via - direkt) * 1.3);
    return { direkt: Math.round(direkt * 1.3), umweg: Math.round(umweg * 10) / 10, min: Math.round(umweg * 1.2) };
  }
  // Ein Satz fuer jeden Umweg, geschaetzt oder gerechnet. Unter einem
  // Kilometer gibt es nichts Genaueres zu sagen: geteilte Wohnorte sind
  // auf rund einen Kilometer gerundet.
  function umwegText(v) {
    if (!v) return "";
    var km = v.km != null ? v.km : v.umweg, min = v.min != null ? v.min : Math.round(km * 1.2);
    if (km == null) return "";
    if (km < 1) return "kaum Umweg (unter 1 km)";
    return "Umweg ca. " + (km < 10 ? dezimal(Math.round(km * 10) / 10) : String(Math.round(km))) + " km · " + Math.max(1, Math.round(min)) + " Min.";
  }
  // Auf der Strasse: die Route mit Zwischenhalt beim Kollegen gegen die
  // direkte, beides beim OSRM-Demoserver. Der ist ein Gemeingut - also
  // nacheinander, mit Pause, und jedes Ergebnis wird gemerkt.
  var umwegCache = {}, routenKette = Promise.resolve();
  function osrmRoute(punkte) {
    var url = OSRM + punkte.map(function (p) { return p[1] + "," + p[0]; }).join(";") + "?overview=full&geometries=geojson";
    var lauf = routenKette.then(function () { return new Promise(function (ok) { setTimeout(ok, 300); }); })
      .then(function () { return fetch(url); })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.code !== "Ok" || !d.routes || !d.routes[0]) throw new Error(d.code || "keine Route");
        var r0 = d.routes[0];
        return { km: r0.distance / 1000, min: r0.duration / 60,
                 beine: (r0.legs || []).map(function (l) { return { km: l.distance / 1000, min: l.duration / 60 }; }),
                 weg: r0.geometry && r0.geometry.coordinates ? r0.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }) : [] };
      });
    routenKette = lauf.catch(function () {});
    return lauf;
  }
  // richtung "ich": ich fahre und hole den Kollegen ab; "er": er holt mich.
  function umwegRoute(spiel, slug, richtung) {
    var halle = ctx.daten.hallen && ctx.daten.hallen[spiel.halle], w = cache.wohnorte[slug];
    if (!halle || !w || !profil || profil.heimat_lat == null) return Promise.resolve(null);
    var ich = [profil.heimat_lat, profil.heimat_lon], er = [w.lat, w.lon];
    var start = richtung === "er" ? er : ich, halt = richtung === "er" ? ich : er;
    var k = [slug, spiel.halle, richtung].join("|");
    if (umwegCache[k]) return umwegCache[k];
    umwegCache[k] = Promise.all([osrmRoute([start, halle]), osrmRoute([start, halt, halle])]).then(function (r) {
      var direkt = r[0], ueber = r[1];
      return { richtung: richtung, km: Math.max(0, ueber.km - direkt.km), min: Math.max(0, ueber.min - direkt.min),
               direkt: direkt, ueber: ueber, start: start, halt: halt, halle: halle, genau: true };
    }).catch(function () { delete umwegCache[k]; return null; });
    return umwegCache[k];
  }
  // Wann los, wann abholen - aus der Route und dem Treffpunkt, ohne Stau
  function fahrZeiten(spiel, r) {
    if (!r || !spiel.treffpunkt) return "";
    var treff = new Date(spiel.treffpunkt).getTime();
    var los = new Date(treff - r.ueber.min * 60000), abholen = new Date(los.getTime() + ((r.ueber.beine[0] || {}).min || 0) * 60000);
    function fuenf(d) { return new Date(Math.floor(d.getTime() / 300000) * 300000); }
    return "Losfahren ca. " + uhr(fuenf(los)) + ", Abholen ca. " + uhr(fuenf(abholen)) + " (ohne Stau)";
  }
  // Wer liegt auf dem Weg? Liefert je Kollege (slug) den Umweg in km oder null
  function wegVorschlaege(spiel, slugs) {
    var halle = ctx.daten.hallen && ctx.daten.hallen[spiel.halle];
    if (!halle || !profil || profil.heimat_lat == null) return {};
    var ich = [profil.heimat_lat, profil.heimat_lon], aus = {};
    (slugs || []).forEach(function (s) {
      var w = cache.wohnorte[s]; if (!w || s === profil.slug) return;
      var dort = [w.lat, w.lon];
      var a = umwegFuer(ich, dort, halle), b = umwegFuer(dort, ich, halle);
      var grenzeA = Math.max(8, a.direkt * 0.3), grenzeB = Math.max(8, b.direkt * 0.3);
      if (a.umweg <= grenzeA) aus[s] = { umweg: a.umweg, ort: w.ort, richtung: "ich" };
      else if (b.umweg <= grenzeB) aus[s] = { umweg: b.umweg, ort: w.ort, richtung: "er" };
    });
    return aus;
  }
  // Nummer eines Kollegen: selbst freigegeben (kontakte) vor Telefonliste des Betreibers
  // Eine Zeile in kontakte kann auch nur Anschrift oder Bild tragen. Bis
  // Fassung 369 galt sie trotzdem als Nummer: der Knopf waehlte "tel:+", und
  // die Nummer aus der Telefonliste stand dahinter und kam nie zum Zug.
  function nummerVon(slug) {
    var k = slug && [cache.kontakte[slug], cache.telefon[slug]].filter(function (x) { return x && x.telefon; })[0];
    return k || null;
  }

  function kontakteLaden() {
    return sb.from("kontakte").select("*").then(function (r) {
      if (r.error) return;
      cache.kontakte = {}; (r.data || []).forEach(function (z) { cache.kontakte[z.slug] = z; }); cache.geladen.kontakte = 1;
    });
  }
  function wohnorteLaden() {
    return sb.from("wohnorte").select("slug,ort,lat,lon").then(function (r) {
      if (r.error) return;
      cache.wohnorte = {}; (r.data || []).forEach(function (z) { cache.wohnorte[z.slug] = z; }); cache.geladen.wohnorte = 1;
    }).catch(function () {});
  }
  function telefonLaden() {
    return sb.from("telefonliste").select("slug,name,telefon").then(function (r) {
      if (r.error) return;
      cache.telefon = {}; (r.data || []).forEach(function (z) { cache.telefon[z.slug] = { slug: z.slug, telefon: z.telefon, hinweis: "Telefonliste" }; }); cache.geladen.telefon = 1;
    }).catch(function () {});
  }
  // Fassung 374: fuer "Ersatz finden" (app.js). Wohnort und Nummer stehen
  // nur da, wenn der Kollege sie selbst geteilt hat bzw. der Betreiber ihn in
  // der Telefonliste fuehrt - dieselben Daten, die Freigeschaltete in
  // "Zusammen fahren" und unter "Kollegen" ohnehin sehen. Sperrtage nur, wenn
  // die Verfuegbarkeit an ist: sonst kann sie niemand mehr pflegen.
  function ersatzDaten(beginn) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return null;
      return ladeProfil().then(function () {
        if (!frei()) return null;
        return Promise.all([
          cache.geladen.kontakte ? null : kontakteLaden().catch(function () {}),
          cache.geladen.wohnorte ? null : wohnorteLaden(),
          cache.geladen.telefon ? null : telefonLaden(),
          fn("frei") ? sperrenAm(beginn) : {},
          darfKorrigieren()
        ]).then(function (e) {
          var nummern = {};
          Object.keys(cache.kontakte).concat(Object.keys(cache.telefon)).forEach(function (slug) {
            var k = nummern[slug] ? null : nummerVon(slug);
            if (k) nummern[slug] = telefonLink(k.telefon);
          });
          return { wohnorte: cache.wohnorte, nummern: nummern, sperren: e[3] || {}, darf: !!e[4],
                   eigenerOrt: !!(profil && cache.wohnorte[profil.slug]) };
        });
      });
    }).catch(function () { return null; });
  }

  function extrasLaden(spiele) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return false;
      return ladeProfil().then(function () {
        if (!frei()) return false;
        var hallen = [], slugs = [], kennungen = [];
        spiele.forEach(function (s) {
          if (s.halle && hallen.indexOf(s.halle) < 0 && !cache.geladen["h|" + s.halle]) hallen.push(s.halle);
          (s.gespann || s.besetzung || []).forEach(function (g) { if (g.slug && slugs.indexOf(g.slug) < 0) slugs.push(g.slug); });
          var k = kennungVon(s);
          if (kennungen.indexOf(k) < 0 && !cache.geladen["k|" + k]) kennungen.push(k);
        });
        var laeufe = [];
        // Ein Fehler darf nichts als geladen markieren: der leere Zwischenspeicher
        // sah sonst wie eine leere Notiz aus und wurde beim Speichern ueber die echte geschrieben
        if (hallen.length) laeufe.push(sb.from("hallen_notizen").select("*").in("halle", hallen).order("angelegt").then(function (r) {
          if (r.error) return;
          hallen.forEach(function (x) { cache.hallen[x] = []; cache.geladen["h|" + x] = 1; });
          (r.data || []).forEach(function (z) { if (!hinweisVorbei(z)) (cache.hallen[z.halle] = cache.hallen[z.halle] || []).push(z); });
          return bestaetigungenLaden(r.data);
        }));
        if (slugs.length && !cache.geladen.kontakte) laeufe.push(kontakteLaden());
        if (slugs.length && !cache.geladen.wohnorte) laeufe.push(wohnorteLaden());
        if (slugs.length && !cache.geladen.telefon) laeufe.push(telefonLaden());
        if (kennungen.length) {
          laeufe.push(sb.from("mitfahrten").select("*").in("kennung", kennungen).then(function (r) {
            if (r.error) return;
            kennungen.forEach(function (k) { cache.mitfahrten[k] = []; });
            (r.data || []).forEach(function (z) { z.zusagen = []; (cache.mitfahrten[z.kennung] = cache.mitfahrten[z.kennung] || []).push(z); });
            // Wer mitfaehrt (v61). Fehlt die Tabelle, gibt es keine
            // Zusagen und keinen Knopf - der Rest bleibt, wie er war.
            var ids = (r.data || []).map(function (z) { return z.id; });
            if (!ids.length) return;
            return sb.from("mitfahrt_zusagen").select("*").in("mitfahrt", ids).order("angelegt").then(function (r2) {
              if (r2.error) { cache.zusagenFehlen = true; return; }
              cache.zusagenFehlen = false;
              var nachId = {};
              (r.data || []).forEach(function (z) { nachId[z.id] = z; });
              (r2.data || []).forEach(function (z) { if (nachId[z.mitfahrt]) nachId[z.mitfahrt].zusagen.push(z); });
            }, function () { cache.zusagenFehlen = true; });
          }));
          laeufe.push(sb.from("spielnotizen").select("*").eq("user_id", session.user.id).in("kennung", kennungen).then(function (r) {
            if (r.error) return;
            (r.data || []).forEach(function (z) { cache.notizen[z.kennung] = z; });
            kennungen.forEach(function (k) { cache.geladen["k|" + k] = 1; });
          }));
          laeufe.push(sb.from("spielkommentare").select("*").in("kennung", kennungen).order("angelegt").then(function (r) {
            if (r.error) return;
            kennungen.forEach(function (k) { cache.kommentare[k] = []; });
            (r.data || []).forEach(function (z) { (cache.kommentare[z.kennung] = cache.kommentare[z.kennung] || []).push(z); });
          }).catch(function () {}));
        }
        return Promise.all(laeufe).then(function () { return true; });
      });
    }).catch(function () { return false; });
  }

  function kontakteFuer(spiel) {
    return (spiel.gespann || []).map(function (g) {
      var k = nummerVon(g.slug); if (!k) return null;
      var l = telefonLink(k.telefon); return { name: g.name, vorname: (g.name.split(",")[1] || g.name).trim().split(" ")[0], tel: l.tel, wa: l.wa };
    }).filter(Boolean);
  }
  // Fuer "Anrufen" auf Start: { slug: "tel:..." }. null heisst nicht geladen
  // (kein Netz, nicht freigeschaltet) - das ist etwas anderes als "niemand
  // hat eine Nummer freigegeben".
  function nummernFuer(spiel) {
    return extrasLaden([spiel]).then(function (ok) {
      if (!ok || !cache.geladen.kontakte) return null;
      var aus = {};
      (spiel.gespann || []).forEach(function (g) { var k = nummerVon(g.slug); if (k) aus[g.slug] = telefonLink(k.telefon).tel; });
      return aus;
    });
  }
  function hinweisAnzahl(halle) { return (cache.hallen[halle] || []).length; }

  // Stand der Mitfahrt in einer Zeile. Rechnet ohne DOM
  function mitfahrtStand(andere, mein, aufDemWeg) {
    if (mein) return mein.art === "suche" ? "du suchst" : "du nimmst mit";
    var b = andere.filter(function (m) { return m.art !== "suche"; }).length, s = andere.length - b;
    if (andere.length) return [b ? b + (b === 1 ? " bietet an" : " bieten an") : "", s ? s + (s === 1 ? " sucht" : " suchen") : ""].filter(Boolean).join(", ");
    return aufDemWeg ? aufDemWeg + " auf dem Weg" : "noch niemand";
  }
  function spielExtras(spiel, ziel, istIch, ohneHalle) {
    if (!session || !profil) return;
    leeren(ziel);
    var kennung = kennungVon(spiel);
    var hinweise = cache.hallen[spiel.halle] || [];
    var mitfahrten = (cache.mitfahrten[kennung] || []).filter(function (m) { return m.user_id !== session.user.id; });
    var meineMitfahrt = (cache.mitfahrten[kennung] || []).filter(function (m) { return m.user_id === session.user.id; })[0];
    var notiz = cache.notizen[kennung];
    var kommentare = cache.kommentare[kennung] || [];
    var kontakte = fn("gespann") ? (spiel.gespann || []).map(function (g) { return nummerVon(g.slug) ? { g: g, k: nummerVon(g.slug) } : null; }).filter(Boolean) : [];
    var mitHallen = !!spiel.halle && !ohneHalle && fn("hallen"), mitGespann = fn("gespann"), mitNotiz = istIch && fn("notizen");
    var mitChat = fn("chat"), mitMitfahrt = fn("mitfahren");
    if (!mitMitfahrt) mitfahrten = [];

    var teile = [];
    if (istIch && mitChat) {
      var bis = 0; try { bis = parseInt(localStorage.getItem("gespann-gelesen:" + kennung) || "0", 10) || 0; } catch (e) {}
      var ungelesen = kommentare.filter(function (k) { return k.user_id !== session.user.id && new Date(k.angelegt).getTime() > bis; }).length;
      teile.push(kommentare.length ? kommentare.length + (kommentare.length === 1 ? " Gespann-Notiz" : " Gespann-Notizen") + (ungelesen ? " (" + ungelesen + " neu)" : "") : "Gespann-Notiz");
    }
    if (mitHallen) teile.push(hinweise.length ? hinweise.length + (hinweise.length === 1 ? " Hallen-Hinweis" : " Hallen-Hinweise") : "Halle");
    if (kontakte.length) teile.push(kontakte.length + " Kontakt" + (kontakte.length === 1 ? "" : "e"));
    if (mitfahrten.length) teile.push(mitfahrten.length + " Mitfahrt");
    if (mitNotiz) teile.push(notiz ? "Notiz ✓" : "Notiz");
    if (!teile.length) return;

    var box = h("details", { class: "tausch extras" }, [h("summary", { text: teile.join(" · ") })]);
    var innen = h("div"); box.appendChild(innen);
    // Nach dem Speichern steht dieselbe Seite wieder da: mit denselben offenen
    // Zeilen und ohne die Halle, die auf der Spielseite oben steht
    function nochmal() { spielExtras(spiel, ziel, istIch, ohneHalle); var d = ziel.querySelector("details"); if (d) d.open = true; }
    // Version 1.94 (Beta "absprachen_zeilen"): auf der Spielseite je Thema eine
    // Zeile mit ihrem Stand statt drei Formularen untereinander. Steht nur ein
    // Thema da, braucht es nichts zum Aufklappen.
    var themen = (!spiel.vergangen && mitMitfahrt ? 1 : 0) + (istIch && mitChat ? 1 : 0) + (mitNotiz ? 1 : 0);
    var inZeilen = ohneHalle && themen > 1 && fn("absprachen_zeilen"), offen = ziel._offen = ziel._offen || {}, gruppe = null;
    // Version 2.17: wo noch nichts steht, reicht ein Knopf. Die Zeile kommt beim
    // Antippen und geht beim Zuklappen wieder, wenn sie leer geblieben ist.
    var knoepfe = null;
    function leerKnopf(z, key, kurz, ist) {
      if (!knoepfe) knoepfe = h("div", { class: "absprachen-leer" });
      var b = h("button", { type: "button", "aria-label": kurz + ", noch leer", onclick: function () { z.open = true; stand(); } },
        [ikone({ fahrt: "i-route", chat: "i-chat", notiz: "i-mappe" }[key]), { fahrt: "Mitfahrt", chat: "Chat", notiz: "Notiz" }[key]]);
      function stand() {
        var klein = !z.open && ist();
        b.classList.toggle("versteckt", !klein); z.classList.toggle("versteckt", !klein ? false : true);
        knoepfe.classList.toggle("versteckt", ![].some.call(knoepfe.children, function (x) { return !x.classList.contains("versteckt"); }));
      }
      z.addEventListener("toggle", stand);
      knoepfe.appendChild(b); gruppe.parentNode.insertBefore(knoepfe, gruppe.nextSibling); stand();
    }
    function thema(key, titel, kurz, wert, frisch, leer) {
      if (!inZeilen) { innen.appendChild(h("h4", { text: titel })); return innen; }
      if (!gruppe) { gruppe = h("div", { class: "absprachen-zeilen" }); innen.appendChild(gruppe); }
      var z = faltZeile(null, kurz, wert, []);
      if (frisch) z._wert.classList.add("frisch");
      z.open = !!offen[key];
      z.addEventListener("toggle", function () { offen[key] = z.open; if (z.open && z._gelesen) z._gelesen(); });
      gruppe.appendChild(z);
      if (leer) leerKnopf(z, key, kurz, leer);
      var r = z.querySelector(".falt-inhalt"); r._zeile = z; return r;
    }
    box.addEventListener("toggle", function () {
      if (!box.open || innen.childNodes.length) return;

      // Hallen-Wiki (auf der Spielseite steht der Link oben in der Hallen-Karte)
      if (mitHallen) {
        innen.appendChild(h("h4", { text: "Hallen-Hinweise · " + spiel.halle }));
        var hallenBox = h("div");
        innen.appendChild(hallenBox);
        // Nach einer Aenderung ganz neu: oben in der Zeile steht die Anzahl
        hinweiseZeichnen(spiel.halle, hallenBox, true, function (n, geaendert) { if (geaendert) nochmal(); });
      }

      // Kontakte im Gespann (auf der Spielseite oben in der Kopfkarte)
      if (kontakte.length && !ohneHalle) {
        innen.appendChild(h("h4", { text: "Gespann" }));
        kontakte.forEach(function (x) {
          var l = telefonLink(x.k.telefon);
          innen.appendChild(h("div", { class: "kandidat" }, [
            h("div", { class: "kandidat-kopf" }, [h("b", { text: x.g.name }),
              h("span", {}, [h("a", { class: "anfrage", href: l.tel, text: "Anrufen" }), " ", h("a", { class: "anfrage", href: l.wa, target: "_blank", rel: "noopener", text: "WhatsApp" })])]),
            h("div", { class: "meta", text: x.k.telefon + (x.k.hinweis ? " · " + x.k.hinweis : "") })
          ]));
        });
      }

      // Fahrgemeinschaft
      if (!spiel.vergangen && mitMitfahrt) {
        var vorschlaege = wegVorschlaege(spiel, (spiel.gespann || []).map(function (g) { return g.slug; }));
        var rF = thema("fahrt", "Fahrgemeinschaft", "Mitfahrt", mitfahrtStand(mitfahrten, meineMitfahrt, Object.keys(vorschlaege).length), false,
          !mitfahrten.length && !meineMitfahrt && !Object.keys(vorschlaege).length ? function () { return true; } : null);
        Object.keys(vorschlaege).forEach(function (s) {
          var g = (spiel.gespann || []).filter(function (x) { return x.slug === s; })[0], v = vorschlaege[s]; if (!g) return;
          var vorn = v.richtung === "ich" ? anzeigeName(g.name, g.slug) + " (" + (v.ort || "Wohnort geteilt") + ") liegt auf deinem Weg"
                                          : "Du liegst auf dem Weg von " + anzeigeName(g.name, g.slug) + " (" + (v.ort || "Wohnort geteilt") + ")";
          var satz = h("span", { text: vorn + " – " + umwegText(v) + " (geschätzt)" });
          rF.appendChild(h("p", { class: "meta mf-wegsatz", style: "margin:0 0 6px" }, [h("span", { class: "offiziell-badge", text: "auf dem Weg" }), satz]));
          (function (satz, vorn, v, s) {
            umwegRoute(spiel, s, v.richtung).then(function (r) {
              if (!r || !satz.isConnected) return;
              satz.textContent = (vorn + " – " + umwegText(r)).replace(/\.?$/, ".") + (v.richtung === "ich" ? " " + fahrZeiten(spiel, r) + "." : "");
            });
          })(satz, vorn, v, s);
        });
        rF.appendChild(mitfahrtBlock(spiel, cache.mitfahrten[kennung] || [], { eigenes: istIch, nachher: function () {
          delete cache.geladen["k|" + kennung];
          extrasLaden([spiel]).then(nochmal);
        } }));
      }

      // Gespann-Notizen: nur fuer die, die im Spiel stehen
      if (istIch && mitChat) {
        // Der Titel brach in zwei Zeilen, wer mitliest, steht darunter
        var rC = thema("chat", "Gespann-Chat", "Gespann-Chat", kommentare.length ? kommentare.length + (kommentare.length === 1 ? " Nachricht" : " Nachrichten") + (ungelesen ? ", " + ungelesen + " neu" : "") : "noch leer", ungelesen > 0, kommentare.length ? null : function () { return true; });
        rC.appendChild(h("p", { class: "meta", text: "Lesen nur die Kollegen in diesem Spiel, sie bekommen Push."
          + (kommentare.length ? "" : " Zum Beispiel „Ich bringe die Pucks“ oder „Bin 10 Min. später“.") }));
        // Verlauf wie ein kleiner Chat: eigene Nachrichten rechts, neue markiert
        var gelesenBis = 0; try { gelesenBis = parseInt(localStorage.getItem("gespann-gelesen:" + kennung) || "0", 10) || 0; } catch (e) {}
        var verlauf = h("div", { class: "gespann-verlauf" });
        kommentare.forEach(function (k) {
          var meins = k.user_id === session.user.id, zeit = new Date(k.angelegt);
          var neu = !meins && zeit.getTime() > gelesenBis;
          var b = h("div", { class: "blase" + (meins ? " ich" : "") + (neu ? " neu" : "") }, [
            meins ? null : h("b", { text: (k.name || "").split(",")[0] }),
            h("div", { text: k.text }),
            h("div", { class: "zeit" }, [zeit.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
              meins ? h("button", { type: "button", class: "textknopf", style: "margin-left:8px", text: "löschen", onclick: function () {
                sb.from("spielkommentare").delete().eq("id", k.id).then(function (r) { if (!ging(r)) return; delete cache.geladen["k|" + kennung]; extrasLaden([spiel]).then(nochmal); });
              } }) : null])]);
          verlauf.appendChild(b);
        });
        rC.appendChild(verlauf);
        var gelesen = function () { try { if (kommentare.length) localStorage.setItem("gespann-gelesen:" + kennung, String(Date.now())); } catch (e) {} };
        // Zugeklappt hat es noch niemand gelesen
        if (!rC._zeile || rC._zeile.open) gelesen(); else rC._zeile._gelesen = gelesen;
        var ki = h("input", { type: "text", placeholder: "Nachricht ans Gespann …", maxlength: "300", enterkeyhint: "send" });
        var kiWeg = entwurfFeld(ki, "chat|" + kennung);
        // Ohne Sperre schickte ein zweiter Tipp dieselbe Nachricht noch
        // einmal - und mit ihr einen zweiten Push an das ganze Gespann.
        var kSenden = h("button", { type: "button", class: "anfrage", text: "Ans Gespann schicken", onclick: function () {
          var t = ki.value.trim(); if (!t) return;
          var slugs = (spiel.gespann || []).map(function (g) { return g.slug; }).filter(Boolean).concat([profil.slug]);
          sperren(kSenden, "Ans Gespann schicken");
          if (ctx.nutzen) ctx.nutzen("chat");
          sb.from("spielkommentare").insert({ user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug, kennung: kennung, beginn: spiel.beginn, paarung: spiel.paarung, gespann: slugs, text: t })
            .then(function (r) { freigeben(kSenden);
              if (r.error) { meldung(fehlerText(r.error), "warn"); return; }
              kiWeg(); kurzMeldung("Geschickt ✓ Push geht beim nächsten Lauf raus.", "gut"); delete cache.geladen["k|" + kennung];
              extrasLaden([spiel]).then(nochmal); })
            .catch(function (e) { freigeben(kSenden); meldung(fehlerText(e), "warn"); });
        } });
        // Seit 355 traegt die Tastatur "Senden" - dann soll Enter auch senden,
        // statt nur die Tastatur zu schliessen (formularHilfen in app.js).
        ki.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); kSenden.click(); } });
        rC.appendChild(h("div", { class: "mg-form" }, [ki, kSenden]));
      }

      // Private Notiz
      if (mitNotiz) {
        var entw = entwuerfe()[kennung], nt = String((entw != null ? entw : notiz && notiz.text) || "").replace(/\s+/g, " ").trim();
        var ta = null;
        var rN = thema("notiz", "Meine Notiz (nur für mich)", "Meine Notiz", nt ? (nt.length > 24 ? nt.slice(0, 22).trim() + " …" : nt) : "noch leer", false,
          nt ? null : function () { return !(ta && ta.value.trim()); });
        ta = h("textarea", { rows: "3", placeholder: "Vorkommnisse, Strafen, Lernpunkte …", maxlength: "4000" });
        // Ein Entwurf liegt vor, wenn das Speichern beim letzten Mal nicht
        // durchkam oder die App mittendrin geschlossen wurde
        var entwurf = entwuerfe()[kennung];
        ta.value = entwurf != null ? entwurf : (notiz ? notiz.text : "");
        // Der Stand in der Zeile gilt sonst nur bis zum ersten Buchstaben
        if (rN._zeile) ta.addEventListener("input", function () {
          var t = ta.value.replace(/\s+/g, " ").trim();
          rN._zeile._wert.textContent = t ? (t.length > 24 ? t.slice(0, 22).trim() + " …" : t) : "noch leer";
        });
        var fuss = h("p", { class: "meta", text: entwurf != null && entwurf !== (notiz ? notiz.text : "")
          ? "Ungespeicherter Entwurf von diesem Gerät. Er geht beim nächsten Tippen raus."
          : "Speichert von selbst. Alles zum Spiel: Spielmappe." });
        var timer = null;
        ta.addEventListener("input", function () {
          entwurfSetzen(kennung, ta.value);        // erst auf dem Geraet, dann ins Netz
          clearTimeout(timer);
          timer = setTimeout(function () {
            notizSpeichern(spiel, ta.value.trim()).then(function (ok) {
              if (ok) { entwurfSetzen(kennung, null); fuss.textContent = "Speichert von selbst. Alles zum Spiel: Spielmappe."; }
              else fuss.textContent = "Noch nicht gespeichert. Der Text liegt auf diesem Gerät und geht später raus.";
            });
          }, 800);
        });
        rN.appendChild(h("div", { class: "mg-form" }, [inZeilen ? h("p", { class: "meta", text: "Siehst nur du." }) : null, notizKnoepfe(ta, spiel.beginn), ta, fuss]));
      }
    });
    ziel.appendChild(box);
  }

  // Entwuerfe privater Notizen. Sie liegen auf dem Geraet, bis der Server
  // bestaetigt hat - sonst waere ein abgebrochener Tippvorgang verloren.
  function entwuerfe() { return lokalLesen("mg_notiz_entwurf", {}); }
  function entwurfSetzen(kennung, text) {
    var e = entwuerfe();
    if (text === null) delete e[kennung]; else e[kennung] = text;
    lokalSchreiben("mg_notiz_entwurf", e);
  }

  // Fuer die Suche auf der Mehr-Seite. Nur die eigenen Notizen, und nur
  // wenn ueberhaupt jemand angemeldet ist.
  function notizenFuerSuche() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return [];
      return alleSeiten(function () { return sb.from("spielnotizen").select("kennung,paarung,text,beginn").eq("user_id", session.user.id).order("id"); })
        .then(function (r) { return (r && r.data) || []; });
    }).catch(function () { return []; });
  }

  // Version 2.19 (Beta "notiz_halle"): die eigene Notiz vom letzten Spiel in
  // derselben Halle. Nur eigene Zeilen, und nur von frueheren Spielen.
  function notizZurHalle(s) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session || !s.halle) return null;
      return Promise.resolve(sb.from("spielnotizen").select("kennung,paarung,text,beginn").eq("user_id", session.user.id).eq("halle", s.halle)
        .lt("beginn", s.beginn).order("beginn", { ascending: false }).limit(3)).then(function (r) {
        if (r && r.error) throw r.error;
        return ((r && r.data) || []).filter(function (n) { return n.kennung !== kennungVon(s) && String(n.text || "").trim(); })[0] || null;
      });
    });
  }

  // Version 2.20 (Beta "notiz_knoepfe"): Stichwort mit Uhrzeit in die Notiz.
  // Die Uhrzeit nur rund ums Spiel: am Tag danach sagte sie nichts. Gefragt
  // wird nach der Nummer, nicht nach dem Namen - mehr braucht es nicht.
  var NOTIZ_WORTE = [["Verletzung", "Verletzung Nr. "], ["Spieldauer", "Spieldauer Nr. "], ["Matchstrafe", "Matchstrafe Nr. "], ["Protest", "Protest: "], ["Eis, Technik", "Eis, Technik: "], ["Lernpunkt", "Lernpunkt: "]];
  function notizMit(text, wort, beginn, jetzt) {
    var b = beginn ? new Date(beginn).getTime() : NaN, t = jetzt.getTime();
    var zeit = t > b - 36e5 && t < b + 4 * 36e5 ? uhr(jetzt) + " " : "";
    text = String(text || "").replace(/\s+$/, "");
    return (text ? text + "\n" : "") + zeit + wort;
  }
  function notizKnoepfe(ta, beginn) {
    if (!fn("notiz_knoepfe")) return null;
    return h("div", { class: "notiz-worte", role: "group", "aria-label": "Stichwort einsetzen" }, NOTIZ_WORTE.map(function (w) {
      return h("button", { type: "button", class: "mg-neben", text: w[0], onclick: function () {
        var neu = notizMit(ta.value, w[1], beginn, new Date());
        if (neu.length > 4000) { kurzMeldung("Die Notiz ist voll.", "warn"); return; }
        ta.value = neu;
        // Ohne Fokus: sonst schoebe sich nach jedem Tipp die Tastatur davor
        try { ta.setSelectionRange(neu.length, neu.length); } catch (e) {}
        ta.scrollTop = ta.scrollHeight;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        if (ctx.nutzen) ctx.nutzen("notiz_knoepfe");
      } });
    }).concat([ctx.betaMarke("notiz_knoepfe")]));
  }

  function notizSpeichern(spiel, text) {
    var kennung = kennungVon(spiel);
    var war = cache.notizen[kennung], korb = { drin: false };
    var lauf = text
      ? sb.from("spielnotizen").upsert({ user_id: session.user.id, kennung: kennung, beginn: spiel.beginn, liga: spiel.liga || null, paarung: spiel.paarung, halle: spiel.halle || null, text: text }, { onConflict: "user_id,kennung" }).select()
      : (war && war.text ? wegwerfen("notiz", "Notiz" + (spiel.paarung ? ", " + spiel.paarung : ""), { kennung: kennung, beginn: war.beginn || spiel.beginn,
          liga: war.liga || spiel.liga || null, paarung: war.paarung || spiel.paarung || null, halle: war.halle || spiel.halle || null, text: war.text }) : Promise.resolve(korb))
        .then(function (kw) {
          if (!kw) return null;
          korb = kw;
          return sb.from("spielnotizen").delete().eq("user_id", session.user.id).eq("kennung", kennung);
        });
    return lauf.then(function (r) {
      if (!r) return false;
      if (r.error) { if (korb.drin) korb.zurueck(); meldung(fehlerText(r.error), "warn"); return false; }
      if (text) cache.notizen[kennung] = (r.data && r.data[0]) || { kennung: kennung, text: text, beginn: spiel.beginn, paarung: spiel.paarung };
      else delete cache.notizen[kennung];
      entwurfSetzen(kennung, null);
      kurzMeldung(korb.drin ? "Notiz liegt im Papierkorb ✓" : "Notiz gespeichert ✓", "gut");
      return true;
    }).catch(function (e) { meldung(fehlerText(e), "warn"); return false; });
  }

  function istBild(name) { return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(String(name || "")); }
  // Titel und Pfad: ein Beleg heisst seit 2.00 "Parken 4,50 €", die Endung
  // steht nur noch im Pfad. In 2.00 fehlte er deshalb als Bild und im PDF.
  function dateiIstBild(x) { return istBild(x.titel) || istBild(x.pfad); }
  // Fassung 334: Platzhalter in der Form, die gleich kommt - Kopfzeile und
  // drei Kacheln - statt grauer Balken, nach denen die Seite springt.
  function dateiPlatzhalter() {
    var box = h("div", { class: "datei-warten" }, [0, 1].map(function () {
      return h("div", { class: "karte datei-gruppe" }, [h("i", { class: "datei-platz-zeile" }),
        h("div", { class: "datei-raster" }, [0, 1, 2].map(function () { return h("div", { class: "datei-kachel datei-platz" }); }))]);
    }));
    box.setAttribute("aria-busy", "true");
    return box;
  }
  // Datei aus dem Speicher holen, fuer Mappe und ZIP
  function dateiHolen(bucket, pfad) {
    return Promise.resolve(sb.storage.from(bucket).download(pfad))
      .then(function (r) { return r && !r.error && r.data ? r.data : null; })
      .catch(function () { return null; });
  }
  function bildAlsJpeg(blob, max, guete) {
    return new Promise(function (ok) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
        var f = Math.min(1, max / Math.max(W, H));
        var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W * f)); c.height = Math.max(1, Math.round(H * f));
        var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (!b) return ok(null);
          b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }, function () { ok(null); });
        }, "image/jpeg", guete || 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(null); };
      img.src = url;
    });
  }
  // Fassung 334: Spielmappe - alles zu einem Spiel als ein PDF, gebaut beim
  // Antippen und nicht gespeichert: jede Datei liegt schon einmal im
  // Speicher, eine Mappe daneben verdoppelte sie nur. PDF-Anhaenge kann
  // der eigene Schreiber nicht einbetten; sie stehen im Verzeichnis.
  function spielmappe(k, dateien, knopf) {
    var vorher = knopf ? Array.prototype.slice.call(knopf.childNodes) : null;
    if (knopf) { knopf.disabled = true; leeren(knopf); knopf.appendChild(document.createTextNode("Baue …")); }
    var sp = alleSpiele().filter(function (s) { return s.kennung === k; })[0] || {};
    var erste = dateien[0] || {};
    var spiel = { beginn: sp.beginn || erste.beginn, paarung: sp.paarung || erste.paarung || "", liga: sp.liga, halle: sp.halle, rolle: sp.rolle };
    var ds = ((ctx.daten && ctx.daten.spiele) || []).filter(function (s) { return echteKennung(kennungVon(s)) === k; })[0];
    if (ds) { spiel.liga = spiel.liga || ds.liga; spiel.halle = spiel.halle || ds.halle; }
    var notiz = Promise.resolve(speichern(sb.from("spielnotizen").select("text").eq("user_id", session.user.id).eq("kennung", k)))
      .then(function (r) { return r && !r.error && r.data && r.data[0] ? r.data[0].text || "" : ""; }, function () { return ""; });
    var scans = fn("mappe_scans");
    if (scans && ctx.nutzen) ctx.nutzen("mappe_scans");
    var fotos = dateien.map(function (x) {
      var unter = x.art + (x.von ? " · von " + x.von : "");
      if (!dateiIstBild(x)) {
        // Version 2.03 (Beta "mappe_scans"): die Seiten eines Scans der App.
        // Ein fremdes PDF laesst sich nicht zerlegen, das bleibt einzeln.
        if (!scans || !nachreichbar(x)) return Promise.resolve(null);
        return dateiHolen(x.quelle, x.pfad).then(function (b) { return b && seitenVon(b); }).then(function (seiten) {
          return seiten && seiten.map(function (j, i) { return { titel: x.titel, unter: unter + (seiten.length > 1 ? " · Seite " + (i + 1) + " von " + seiten.length : ""), jpeg: j }; });
        }).catch(function () { return null; });
      }
      return dateiHolen(x.quelle, x.pfad).then(function (b) { return b ? bildAlsJpeg(b, 1600, 0.8) : null; })
        .then(function (jpeg) { return jpeg ? [{ titel: x.titel, unter: unter, jpeg: jpeg }] : null; })
        .catch(function () { return null; });
    });
    var zurHalle = !spiel.halle || !hinweisEigene() ? Promise.resolve([])
      : extrasLaden([{ halle: spiel.halle, beginn: "", paarung: "", gespann: [] }]).then(function () { return hinweisListe(spiel.halle); }, function () { return []; });
    return Promise.all([ladeRechnung(), notiz, Promise.all(fotos), zurHalle]).then(function (erg) {
      var R = erg[0], text = erg[1], bilder = erg[2];
      if (!R || !R.blatt) throw new Error("PDF-Schreiber fehlt");
      var d = spiel.beginn ? new Date(spiel.beginn) : null, z = [], fehlt = 0;
      z.push({ links: "Spielmappe", groesse: 9, grau: true });
      z.push({ links: spiel.paarung || "Spiel", groesse: 17, fett: true });
      if (d) z.push({ links: d.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }) + ", " + uhr(d) + " Uhr", groesse: 10.5 });
      z.push({ art: "linie" });
      if (spiel.liga) z.push({ links: "Liga", rechts: spiel.liga });
      if (spiel.rolle) z.push({ links: "Eigene Rolle", rechts: spiel.rolle });
      if (spiel.halle) {
        var adr = ctx.daten && ctx.daten.adressen && ctx.daten.adressen[spiel.halle];
        z.push({ links: "Halle: " + spiel.halle + (adr ? ", " + adr : "") });
      }
      if (ds && ds.besetzung && ds.besetzung.length) z.push({ links: "Gespann: " + ds.besetzung.map(function (b) {
        return anzeigeName(b.name, b.slug) + (b.rolle ? " (" + b.rolle + ")" : ""); }).join(", ") });
      if (text) {
        z.push({ art: "abstand", hoehe: 10 });
        z.push({ links: "Eigene Notiz", fett: true });
        String(text).split(/\n+/).forEach(function (t) { if (t.trim()) z.push({ links: t.trim() }); });
      }
      if (erg[3].length) {
        z.push({ art: "abstand", hoehe: 10 });
        z.push({ links: "Hinweise zur Halle", fett: true });
        erg[3].forEach(function (n) { z.push({ links: "– " + String(n.text).replace(/\s+/g, " ").trim() + (n.offiziell ? " (offiziell)" : "") }); });
      }
      z.push({ art: "abstand", hoehe: 10 });
      z.push({ links: "Inhalt", fett: true });
      dateien.forEach(function (x, i) {
        var drin = !!bilder[i];
        if (!drin) fehlt++;
        z.push({ links: x.titel + " – " + x.art + (x.von ? " von " + x.von : ""), rechts: drin ? "im Anhang" + (bilder[i].length > 1 ? ", " + bilder[i].length + " Seiten" : "") : "einzeln in der App", grau: !drin });
      });
      if (fehlt) {
        z.push({ art: "abstand", hoehe: 8 });
        z.push({ links: (scans ? "Dokumente, die nicht aus dem Scanner der App kommen, lassen" : "Dokumente als PDF lassen") + " sich nicht in die Mappe legen. Sie liegen in der ESRW App in der Spielmappe.", groesse: 8.5, grau: true });
      }
      var blob = R.blatt(z, "Spielmappe · " + spiel.paarung + " · erstellt " + new Date().toLocaleDateString("de-DE"), [].concat.apply([], bilder.filter(Boolean)));
      pdfHerunterladen(blob, "Spielmappe " + (d ? isoTag(d) + " " : "") + String(spiel.paarung).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80) + ".pdf");
    }).catch(function (e) {
      meldung("Die Mappe ließ sich nicht bauen: " + (e && e.message ? e.message : e), "warn");
    }).then(function () {
      if (!knopf) return;
      knopf.disabled = false; leeren(knopf); vorher.forEach(function (n) { knopf.appendChild(n); });
    });
  }
  // Dateinamen fuers ZIP: ohne Zeichen, die Windows ablehnt, und jeder nur
  // einmal - zwei Parktickets am selben Spiel hiessen sonst gleich.
  function zipNamen() {
    var namen = {};
    return function (n) {
      n = String(n).replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
      var m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(n), stamm = m[1].slice(0, 110).trim(), endung = m[2] || "";
      var aus = stamm + endung, i = 2;
      while (namen[aus.toLowerCase()]) aus = stamm + " (" + (i++) + ")" + endung;
      namen[aus.toLowerCase()] = 1;
      return aus;
    };
  }
  // Fassung 334: Belege eines Steuerjahres als ZIP, mit einer Liste dazu -
  // fuer die Steuererklaerung oder den Steuerberater. Die Dateien heissen
  // nach Tag und Spiel statt "1733412345_IMG_2041.jpg".
  function belegeImJahr(jahr) {
    var nach = {}; alleSpiele().forEach(function (sp) { nach[sp.kennung] = sp; });
    var aus = [];
    Object.keys(einsaetze || {}).forEach(function (k) {
      var e = einsaetze[k] || {}, sp = nach[k] || {}, beginn = sp.beginn || e.beginn;
      if (!beginn || new Date(beginn).getFullYear() !== jahr) return;
      (e.belege || []).forEach(function (pfad, i) {
        aus.push({ pfad: pfad, beginn: beginn, paarung: sp.paarung || e.paarung || "",
                   titel: String(pfad).split("/").pop().replace(/^\d+_/, ""), auslagen: i === 0 ? e.auslagen : null });
      });
    });
    return aus.sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; });
  }
  // Die Dateien samt Liste, fuer das ZIP der Belege und fuer die Jahresmappe
  function belegeDateien(jahr, hinweis) {
    var liste = belegeImJahr(jahr);
    return Promise.all(liste.map(function (x) {
      return dateiHolen("belege", x.pfad).then(function (b) { return b ? b.arrayBuffer() : null; }).catch(function () { return null; });
    })).then(function (inhalte) {
      var name = zipNamen(), dateien = [], fehlt = 0;
      var zeilen = [["Datum", "Spiel", "Datei", "Auslagen laut Abrechnung"]];
      liste.forEach(function (x, i) {
        var d = new Date(x.beginn), aus = x.auslagen != null ? euroZahl(x.auslagen) : "";
        if (!inhalte[i]) { fehlt++; zeilen.push([d.toLocaleDateString("de-DE"), x.paarung, x.titel + " (nicht abrufbar)", aus]); return; }
        var n = name(isoTag(d) + " " + x.paarung + " - " + x.titel);
        dateien.push({ name: n, bytes: new Uint8Array(inhalte[i]) });
        zeilen.push([d.toLocaleDateString("de-DE"), x.paarung, n, aus]);
      });
      if (hinweis) zeilen.push([], [hinweis]);
      return { dateien: dateien, fehlt: fehlt, liste: { name: "Belege " + jahr + ".csv", bytes: new TextEncoder().encode(String.fromCharCode(0xFEFF) + zeilen.map(function (z) {
        return z.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n")) } };
    });
  }
  function belegeZip(jahr, knopf) {
    var liste = belegeImJahr(jahr);
    if (!liste.length) { meldung("In " + jahr + " hängen keine Belege an Spielen.", ""); return Promise.resolve(); }
    var vorher = knopf ? Array.prototype.slice.call(knopf.childNodes) : null;
    if (knopf) { knopf.disabled = true; leeren(knopf); knopf.appendChild(document.createTextNode("Lade " + liste.length + (liste.length === 1 ? " Beleg …" : " Belege …"))); }
    return belegeDateien(jahr, fn("jahresmappe") ? MAPPE_KURZ : "").then(function (r) {
      var dateien = r.dateien, fehlt = r.fehlt;
      if (!dateien.length) { meldung("Die Belege ließen sich gerade nicht laden.", "warn"); return; }
      dateien.unshift(r.liste);
      pdfHerunterladen(zipBauen(dateien), "Belege-Steuerjahr-" + jahr + ".zip");
      var n2 = dateien.length - 1;
      kurzMeldung(n2 + (n2 === 1 ? " Beleg" : " Belege") + " aus " + jahr + " als ZIP geladen ✓", "gut");
      if (fehlt) meldung(fehlt + (fehlt === 1 ? " Beleg war" : " Belege waren") + " nicht abrufbar. In der Liste stehen sie trotzdem.", "warn");
    }).catch(function (e) {
      meldung("Das ZIP ließ sich nicht bauen: " + (e && e.message ? e.message : e), "warn");
    }).then(function () {
      if (!knopf) return;
      knopf.disabled = false; leeren(knopf); vorher.forEach(function (n) { knopf.appendChild(n); });
    });
  }
  // Fassung 335: "Notizen" heisst jetzt "Spielmappe" - je Spiel eine
  // Karte mit allem, was daran haengt: eigene Notiz, Fotos und Dokumente
  // aus dem Gespann, eigene Belege. Bis 334 lagen Notizen und Dateien in
  // zwei Ansichten hinter einem Umschalter, und wer zu einem Spiel alles
  // sehen wollte, musste beide durchsuchen. Ein Tipp auf die Karte oeffnet
  // die Mappe des Spiels unter #mitglieder/notizen/<kennung> - eigene
  // Adresse, damit "Zurueck" in die Liste fuehrt und Links von aussen
  // (Suche, Spielseite) direkt dort landen.
  var mappeFilter = "alle", mappeSuche = "", mappeScroll = 0, mappeVonListe = false;
  var MAPPE_FILTER = [["alle", "Alle"], ["markiert", "★ Markiert"], ["notiz", "Mit Notiz"], ["fotos", "Fotos"], ["dokumente", "Dokumente"], ["belege", "Belege"]];
  function mappeArt(d) { return d.quelle === "belege" ? "belege" : dateiIstBild(d) ? "fotos" : "dokumente"; }
  function mappeZahlen(e) {
    var z = { fotos: 0, dokumente: 0, belege: 0 };
    (e.dateien || []).forEach(function (d) { z[mappeArt(d)]++; });
    return z;
  }
  // Ohne DOM: aus Notizen, Dateien und den eigenen Spielen je Spiel ein
  // Eintrag, neueste zuerst. Spieldaten (Liga, Halle) kommen bevorzugt aus
  // der Spielliste - in alten Notizen fehlen sie oft.
  // marken: { kennung: { beginn, paarung } } - ein markiertes Spiel steht
  // auch ohne Notiz und Datei in der Liste
  function mappeEintraege(notizen, dateien, spiele, marken) {
    var nach = {}, folge = [], sp = {};
    (spiele || []).forEach(function (s) { if (s && s.kennung) sp[s.kennung] = s; });
    function ergaenzen(e, q) {
      if (!q) return;
      ["beginn", "paarung", "liga", "halle"].forEach(function (f) { if (!e[f] && q[f]) e[f] = q[f]; });
    }
    function eintrag(k) {
      if (!nach[k]) { nach[k] = { kennung: k, beginn: null, paarung: "", liga: "", halle: "", notiz: "", dateien: [], markiert: false }; folge.push(nach[k]); ergaenzen(nach[k], sp[k]); }
      return nach[k];
    }
    (notizen || []).forEach(function (n) {
      if (!n || !n.kennung || !String(n.text || "").trim()) return;
      var e = eintrag(n.kennung); ergaenzen(e, n); e.notiz = n.text;
    });
    (dateien || []).forEach(function (d) {
      if (!d || !d.kennung) return;
      var e = eintrag(d.kennung); ergaenzen(e, d); e.dateien.push(d);
    });
    Object.keys(marken || {}).forEach(function (k) { var e = eintrag(k); ergaenzen(e, marken[k]); e.markiert = true; });
    return folge.sort(function (a, b) {
      var x = String(a.beginn || ""), y = String(b.beginn || "");
      return x > y ? -1 : x < y ? 1 : 0;
    });
  }
  // Jedes Wort der Suche muss irgendwo stehen - Paarung, Liga, Halle,
  // Notiz oder Dateiname. "iserlohn bericht" findet den Spielbericht aus
  // Iserlohn, auch wenn beides in verschiedenen Feldern steht.
  function mappePasst(e, filter, suche) {
    var z = mappeZahlen(e);
    if (filter === "notiz" && !String(e.notiz || "").trim()) return false;
    if (filter === "markiert" && !e.markiert) return false;
    if ((filter === "fotos" || filter === "dokumente" || filter === "belege") && !z[filter]) return false;
    var woerter = String(suche || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!woerter.length) return true;
    var text = [e.paarung, e.liga, e.halle, e.notiz].concat((e.dateien || []).map(function (d) { return (d.titel || "") + " " + (d.art || ""); }))
      .join(" ").toLowerCase();
    return woerter.every(function (w) { return text.indexOf(w) >= 0; });
  }
  // Fassung 336: markierte Spiele (v70 spiel_marken). Fehlt die Tabelle
  // oder das Netz, bleiben die Sterne auf diesem Geraet - besser als ein
  // Knopf, der nichts tut.
  var marken = {}, markenDb = false;
  function markenLaden() {
    return Promise.resolve(sb.from("spiel_marken").select("kennung, beginn, paarung").eq("user_id", session.user.id))
      .then(function (r) {
        if (!r || r.error) throw (r && r.error) || new Error("keine Antwort");
        markenDb = true; marken = {};
        (r.data || []).forEach(function (z) { marken[z.kennung] = { beginn: z.beginn, paarung: z.paarung }; });
        lokalSchreiben("mappe_marken", marken);
        return marken;
      }).catch(function () { markenDb = false; marken = lokalLesen("mappe_marken", {}) || {}; return marken; });
  }
  function markeZeigen(knopf, an) {
    knopf.classList.toggle("an", an);
    knopf.setAttribute("aria-pressed", an ? "true" : "false");
    knopf.title = an ? "Markierung entfernen" : "Spiel markieren";
    knopf.lastChild.textContent = an ? "Markiert" : "Markieren";
    knopf.firstChild.textContent = an ? "★" : "☆";
  }
  function markeUmschalten(info, knopf, e) {
    var k = info.kennung, an = !marken[k];
    if (an) marken[k] = { beginn: info.beginn || null, paarung: info.paarung || null }; else delete marken[k];
    if (e) e.markiert = an;
    lokalSchreiben("mappe_marken", marken);
    markeZeigen(knopf, an);
    ruckeln();
    if (!markenDb) return;
    var p = an ? sb.from("spiel_marken").upsert({ user_id: session.user.id, kennung: k, beginn: info.beginn || null, paarung: info.paarung || null }, { onConflict: "user_id,kennung" })
               : sb.from("spiel_marken").delete().eq("user_id", session.user.id).eq("kennung", k);
    Promise.resolve(p).then(function (r) { if (r && r.error) meldung("Stern nur auf diesem Gerät gespeichert: " + fehlerText(r.error), "warn"); },
      function () { meldung("Stern nur auf diesem Gerät gespeichert (kein Netz).", "warn"); });
  }
  // Alles fuer die Mappe laden: Notizen, Gespann-Dokumente, eigene Belege
  function mappeLaden() {
    var mein = profil && profil.slug;
    var notizen = alleSeiten(function () { return sb.from("spielnotizen").select("*").eq("user_id", session.user.id).order("beginn", { ascending: false }).order("id"); })
      .then(function (r) { if (r && r.error) throw r.error; return (r && r.data) || []; });
    var doks = Promise.resolve(speichern(alleSeiten(function () { return sb.from("spiel_dokumente").select("*").order("beginn", { ascending: false }).order("id"); })))
      .then(function (r) { return r && !r.error ? (r.data || []) : []; }, function () { return []; });
    var hinweise = !hinweisEigene() ? Promise.resolve([]) : Promise.resolve(sb.from("hallen_notizen").select("*").eq("user_id", session.user.id).order("halle"))
      .then(function (r) { var d = (r && r.data) || []; return bestaetigungenLaden(d).then(function () { return d; }); }, function () { return []; });
    var einsaetzeDa = Object.keys(einsaetze || {}).length ? Promise.resolve() : ladeEinsaetze().catch(function () {});
    var archiv = ladeArchiv().catch(function () {});
    return Promise.all([notizen, doks, einsaetzeDa, archiv, markenLaden(), hinweise]).then(function (erg) {
      var spiele = alleSpiele(), nachKennung = {};
      spiele.forEach(function (sp) { nachKennung[sp.kennung] = sp; });
      // Der Betreiber darf alle lesen - hier stehen trotzdem nur die eigenen Spiele
      var dateien = erg[1].filter(function (z) { return z.user_id === session.user.id || (z.gespann || []).indexOf(mein) >= 0; })
        .map(function (z) {
          return { quelle: "dokumente", id: z.id, user_id: z.user_id, pfad: z.pfad, titel: z.titel,
                   art: z.art === "spielbericht" ? "Spielbericht" : z.art === "zusatzmeldung" ? "Zusatzmeldung" : "Dokument",
                   von: z.user_id === session.user.id ? null : (String(z.name || "").split(",").reverse().join(" ").trim() || null),
                   kennung: z.kennung, beginn: z.beginn, paarung: z.paarung, groesse: z.groesse };
        });
      Object.keys(einsaetze || {}).forEach(function (k) {
        var e = einsaetze[k] || {}, sp = nachKennung[k] || {};
        (e.belege || []).forEach(function (pfad) {
          dateien.push({ quelle: "belege", pfad: pfad, titel: belegName(pfad), art: "Beleg",
                         von: null, kennung: k, beginn: sp.beginn || e.beginn, paarung: sp.paarung || e.paarung });
        });
      });
      return { hinweise: erg[5], notizen: erg[0], dateien: dateien, spiele: spiele, eintraege: mappeEintraege(erg[0], dateien, spiele, erg[4]) };
    });
  }
  // Vorschaubilder erst holen, wenn die Kachel ins Bild kommt - eine
  // signierte Adresse je Bild, bei fuenfzig Spielen sonst hundert Abrufe
  function vorschauLader() {
    function laden(kachel) {
      var x = kachel._datei;
      function fertig() { kachel.classList.remove("datei-laedt"); }
      // Version 2.01 (Beta "beleg_bilder"): ein Scan ist ein PDF, zeigt aber
      // genauso seine erste Seite. Fremde PDFs behalten ihr Zeichen.
      if (!dateiIstBild(x)) {
        dateiHolen(x.quelle, x.pfad).then(function (b) { return b && seitenVon(b); }).then(function (seiten) {
          if (!seiten) { fertig(); return; }
          var url = URL.createObjectURL(new Blob([seiten[0]], { type: "image/jpeg" })), bild = h("img", { alt: "" });
          bild.onload = function () { URL.revokeObjectURL(url); kachel.classList.add("ist-bild", "mit-vorschau"); fertig(); };
          bild.onerror = function () { URL.revokeObjectURL(url); bild.remove(); fertig(); };
          bild.src = url; kachel.insertBefore(bild, kachel.firstChild);
        }).catch(fertig);
        return;
      }
      Promise.resolve(sb.storage.from(x.quelle).createSignedUrl(x.pfad, 3600)).then(function (r) {
        if (!r || r.error || !r.data || !r.data.signedUrl) { fertig(); return; }
        var img = h("img", { alt: "", loading: "lazy" }); img.src = r.data.signedUrl;
        img.onload = function () { kachel.classList.add("mit-vorschau"); fertig(); };
        img.onerror = function () { img.remove(); fertig(); };
        kachel.insertBefore(img, kachel.firstChild);
      }).catch(fertig);
    }
    var b = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { b.unobserve(e.target); laden(e.target); } });
    }, { rootMargin: "200px" }) : null;
    return function (kachel, x) { kachel._datei = x; kachel.classList.add("datei-laedt"); if (b) b.observe(kachel); else laden(kachel); };
  }
  function dateiKachel(x, vorschau, weg, dazu) {
    var bild = dateiIstBild(x);
    var kachel = h("button", { type: "button", class: "datei-kachel" + (bild ? " ist-bild" : ""), title: x.titel,
      onclick: function () { if (x.quelle === "belege") belegOeffnen(x.pfad); else dokumentOeffnen(x.pfad); } }, [
      bild ? null : h("span", { class: "datei-symbol" }, [ikone(x.quelle === "belege" ? "i-euro" : "i-note")]),
      h("span", { class: "datei-text" }, [
        h("b", { text: x.titel }),
        h("small", { text: x.art + (x.von ? " · von " + x.von : "") + (x.groesse ? " · " + dokumentGroesse(x.groesse) : "") })])
    ].filter(Boolean));
    if (bild || (fn("beleg_bilder") && nachreichbar(x) && !(x.groesse > 5 * 1024 * 1024))) vorschau(kachel, x);
    if (!weg) return kachel;
    return h("div", { class: "mappe-kachel" }, [kachel,
      dazu ? h("button", { type: "button", class: "mappe-dazu", title: dazu.titel, "aria-label": dazu.titel + ": „" + x.titel + "“", onclick: dazu.tun }, [h("span", { text: dazu.text })]) : null,
      h("button", { type: "button", class: "mappe-weg", title: "Löschen", "aria-label": "„" + x.titel + "“ löschen", text: "×", onclick: weg })].filter(Boolean));
  }
  function mappeAdresse(k) { return "#mitglieder/notizen/" + encodeURIComponent(k); }
  function mappeKennungAusAdresse() {
    var m = /^#mitglieder\/notizen\/(.+)$/.exec(location.hash || "");
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  // Aus der Liste in eine Mappe: Stelle merken, damit "Zurueck" dorthin fuehrt
  function ausDerListe() { mappeScroll = window.scrollY; mappeVonListe = true; }
  function zeigeNotizen() {
    var k = mappeKennungAusAdresse();
    leeren(inhalt);
    inhalt.appendChild(dateiPlatzhalter());
    mappeLaden().then(function (daten) {
      if (reiter !== "notizen") return;
      leeren(inhalt);
      if (k) mappeDetail(k, daten); else mappeListe(daten);
    }).catch(function (e) { if (reiter === "notizen") nichtGeladen(inhalt, "Die Spielmappe ließ sich gerade nicht laden.", e, zeigeNotizen); });
  }
  function mappeListe(daten) {
    var alle = daten.eintraege, vorschau = vorschauLader();
    mappeVonListe = false;
    var suche = h("input", { type: "search", placeholder: "Spiel, Halle, Notiz oder Datei suchen …", "aria-label": "Spielmappe durchsuchen" });
    suche.value = mappeSuche;
    var chips = h("div", { class: "datei-filter", role: "toolbar", "aria-label": "Auswahl" });
    var liste = h("div", { class: "mappe-liste" });
    inhalt.appendChild(h("div", { class: "mg-form mappe-suche" }, [suche]));
    inhalt.appendChild(chips);
    inhalt.appendChild(scanHinweis());
    // Die eigenen Hinweise zu allen Hallen, auch abgelaufene: die sieht man
    // sonst nirgends mehr und koennte sie nie verlaengern (2.01)
    var gruppe = h("div", { class: "falt-gruppe mappe-hallen" });
    if ((daten.hinweise || []).length) {
      gruppe.appendChild(faltZeile(null, "Meine Hallenhinweise", "", []));
      meineHinweise(gruppe.firstChild, daten.hinweise);
    }
    // Die letzten Spiele ohne Eintrag: von hier aus eine Notiz oder einen
    // Beleg anlegen, ohne erst die Spielseite zu suchen
    var schon = {}; alle.forEach(function (e) { schon[e.kennung] = 1; });
    var jetzt = Date.now();
    var offen = daten.spiele.filter(function (sp) { return sp.beginn && new Date(sp.beginn).getTime() < jetzt && !schon[sp.kennung]; })
      .sort(function (a, b) { return a.beginn > b.beginn ? -1 : 1; }).slice(0, 3);
    if (offen.length) {
      var leere = faltZeile(null, "Noch ohne Eintrag", offen.length === 1 ? "1 Spiel" : offen.length + " Spiele", offen.map(function (sp) {
        return h("a", { class: "mappe-leer", href: mappeAdresse(sp.kennung), onclick: ausDerListe }, [
          h("b", { text: ctx.amStueck(sp.paarung) || "Spiel" }), h("small", { text: datum(new Date(sp.beginn)) + (sp.halle ? " · " + sp.halle : "") })]);
      }));
      // Ist die Mappe noch leer, sind sie der einzige Anfang
      leere.open = !alle.length;
      gruppe.appendChild(leere);
    }
    if (gruppe.children.length) inhalt.appendChild(gruppe);
    inhalt.appendChild(liste);
    function monatVon(b) { var d = new Date(b); return MONATE[d.getMonth()] + " " + d.getFullYear(); }
    function rendern() {
      mappeSuche = suche.value.trim();
      leeren(chips); leeren(liste);
      MAPPE_FILTER.forEach(function (f) {
        var n = alle.filter(function (e) { return mappePasst(e, f[0], mappeSuche); }).length;
        // Fassung 337: "Markiert · 0" schob "Fotos" aus dem Bild. Ein Filter
        // ohne Treffer fuehrt nirgendwohin - nur der gewaehlte bleibt stehen,
        // sonst waere nach einer Suche der Weg zurueck weg.
        if (!n && f[0] !== "alle" && f[0] !== mappeFilter) return;
        var b = h("button", { type: "button", class: "datei-chip" + (mappeFilter === f[0] ? " aktiv" : ""), text: f[1] + " · " + n,
          onclick: function () { mappeFilter = f[0]; rendern(); } });
        b.setAttribute("aria-pressed", mappeFilter === f[0] ? "true" : "false");
        chips.appendChild(b);
      });
      gruppe.classList.toggle("versteckt", !!mappeSuche || mappeFilter !== "alle");
      // Leere Mappe: ein einzelner Chip "Alle · 0" filtert nichts
      chips.classList.toggle("versteckt", !alle.length);
      if (!alle.length) {
        liste.appendChild(leerBild("i-mappe", ["Noch nichts in der Spielmappe. Zu jedem Spiel kannst du hier eine Notiz schreiben, Dokumente scannen und Belege ablegen" + (offen.length ? ". Fang oben mit einem der letzten Spiele an." : "."),
          offen.length ? null : h("a", { class: "anfrage leer-aktion", href: "#plan", text: "Zum Spielplan" })]));
        return;
      }
      if (mappeFilter === "belege") {
        var jahreB = {};
        daten.dateien.forEach(function (x) { if (x.quelle === "belege" && x.beginn) { var j = new Date(x.beginn).getFullYear(); jahreB[j] = (jahreB[j] || 0) + 1; } });
        var jl = Object.keys(jahreB).sort().reverse();
        if (jl.length) liste.appendChild(h("div", { class: "datei-steuer" }, [h("span", { text: "Belege fürs Finanzamt, mit Liste" })].concat(jl.map(function (j) {
          var b = h("button", { type: "button", class: "datei-chip", title: jahreB[j] + " Belege aus " + j + " als ZIP",
            onclick: function () { belegeZip(Number(j), b); } }, [ikone("i-laden"), " " + j + " als ZIP"]);
          return b;
        }))));
      }
      var treffer = alle.filter(function (e) { return mappePasst(e, mappeFilter, mappeSuche); });
      if (!treffer.length) { liste.appendChild(leerBild("i-suche", ["Nichts gefunden."])); return; }
      var monat = null;
      treffer.forEach(function (e) {
        var m = e.beginn ? monatVon(e.beginn) : "Ohne Datum";
        if (m !== monat) { monat = m; liste.appendChild(h("h4", { class: "mappe-monat", text: m })); }
        liste.appendChild(mappeKarte(e, vorschau));
      });
    }
    var timer = null;
    suche.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(rendern, 150); });
    rendern();
    if (mappeScroll) { var y = mappeScroll; mappeScroll = 0; requestAnimationFrame(function () { window.scrollTo(0, y); }); }
  }
  function mappeKarte(e, vorschau) {
    var d = e.beginn ? new Date(e.beginn) : null, z = mappeZahlen(e);
    var zahlen = h("span", { class: "mappe-zahlen" });
    function zahl(icon, n, wort) { if (n) zahlen.appendChild(h("span", { title: n + " " + wort }, [ikone(icon), String(n)])); }
    if (e.markiert) zahlen.appendChild(h("span", { class: "mappe-stern", title: "Markiert", text: "★" }));
    if (String(e.notiz || "").trim()) zahlen.appendChild(h("span", { title: "Notiz" }, [ikone("i-note")]));
    zahl("i-kamera", z.fotos, "Fotos"); zahl("i-list", z.dokumente, "Dokumente"); zahl("i-euro", z.belege, "Belege");
    var bilder = (e.dateien || []).filter(dateiIstBild);
    var streifen = null;
    if (bilder.length) {
      streifen = h("span", { class: "mappe-bilder" });
      bilder.slice(0, 4).forEach(function (x) { var s = h("span", { class: "mappe-bild" }); streifen.appendChild(s); vorschau(s, x); });
      if (bilder.length > 4) streifen.appendChild(h("span", { class: "mappe-bild mappe-mehr", text: "+" + (bilder.length - 4) }));
    }
    return h("a", { class: "karte mappe-karte", href: mappeAdresse(e.kennung), onclick: ausDerListe }, [
      h("span", { class: "mappe-zeile" }, [h("span", { class: "mappe-datum", text: d ? datum(d) + " · " + uhr(d) + " Uhr" : "Spiel" }), zahlen]),
      h("b", { class: "mappe-paarung", text: ctx.amStueck(e.paarung) || "Spiel" }),
      e.liga || e.halle ? h("small", { class: "mappe-ort", text: [e.liga, e.halle].filter(Boolean).join(" · ") }) : null,
      e.notiz ? h("span", { class: "mappe-notiz", text: e.notiz }) : null,
      streifen
    ].filter(Boolean));
  }
  // Fassung 336: zwischen den Mappen wischen, wie mit ‹ ›. Nur waagrecht
  // und nicht in Eingaben und Bildleisten: in der Notiz verschiebt man
  // sonst den Cursor und landet im Nachbarspiel.
  function mappeWischen(el, links, rechts) {
    var x0 = null, y0 = 0, dx = 0, waagrecht = null;
    function zurueckSetzen() { el.style.transition = "transform .2s ease"; el.style.transform = ""; }
    el.addEventListener("touchstart", function (ev) {
      x0 = null;
      if (ev.touches.length !== 1 || ev.target.closest("textarea, input, select, .datei-raster")) return;
      x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; dx = 0; waagrecht = null;
    }, { passive: true });
    el.addEventListener("touchmove", function (ev) {
      if (x0 == null) return;
      dx = ev.touches[0].clientX - x0;
      var dy = ev.touches[0].clientY - y0;
      if (waagrecht == null && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) waagrecht = Math.abs(dx) > Math.abs(dy) * 1.5;
      if (!waagrecht) return;
      // Am Ende der Liste geht es nicht weiter: dann nur ein Stueck, mit Widerstand
      el.style.transition = "none";
      el.style.transform = "translateX(" + ((dx > 0 ? links : rechts) ? dx : dx / 4) + "px)";
    }, { passive: true });
    el.addEventListener("touchend", function () {
      if (x0 == null) return;
      x0 = null;
      var nach = dx > 0 ? links : rechts;
      if (!waagrecht || !nach || Math.abs(dx) < 70) { zurueckSetzen(); return; }
      el.style.transition = "transform .18s ease, opacity .18s ease";
      el.style.transform = "translateX(" + (dx > 0 ? "" : "-") + "40%)"; el.style.opacity = "0";
      ruckeln();
      setTimeout(function () { location.replace(mappeAdresse(nach)); }, 170);
    });
    el.addEventListener("touchcancel", function () { if (x0 != null) { x0 = null; zurueckSetzen(); } });
  }
  function mappeDetail(k, daten) {
    var ziel = h("div", { class: "mappe-detail" });
    inhalt.appendChild(ziel);
    var e = daten.eintraege.filter(function (x) { return x.kennung === k; })[0];
    var sp = daten.spiele.filter(function (x) { return x.kennung === k; })[0];
    function zurueck() {
      // Kam man aus der Liste, ist sie der vorige Schritt im Verlauf -
      // sonst (Link von aussen) die Liste ohne neuen Verlaufsschritt
      if (mappeVonListe) history.back();
      else location.replace("#mitglieder/notizen");
    }
    var leiste = h("div", { class: "mappe-leiste" }, [
      h("button", { type: "button", class: "mappe-zurueck", onclick: zurueck }, [ikone("i-back"), "Alle Spiele"])]);
    ziel.appendChild(leiste);
    if (!e && !sp) {
      ziel.appendChild(leerBild("i-mappe", ["Dieses Spiel steht nicht in deiner Spielmappe.",
        h("a", { class: "anfrage leer-aktion", href: "#mitglieder/notizen", text: "Zur Spielmappe" })]));
      return;
    }
    e = e || { kennung: k, notiz: "", dateien: [] };
    var info = { kennung: k, beginn: e.beginn || (sp && sp.beginn), paarung: e.paarung || (sp && sp.paarung) || "",
                 liga: e.liga || (sp && sp.liga), halle: e.halle || (sp && sp.halle) };
    // Vor und zurueck durch die Liste, so wie sie gerade gefiltert ist.
    // replace: der Verlauf bekommt keinen Schritt je Spiel, "Zurueck"
    // fuehrt weiter in die Liste.
    var folge = daten.eintraege.filter(function (x) { return mappePasst(x, mappeFilter, mappeSuche); }).map(function (x) { return x.kennung; });
    var i = folge.indexOf(k);
    function sprung(ziel, zeichen, wort) {
      return h("button", { type: "button", class: "mappe-sprung", "aria-label": wort, title: wort, disabled: ziel ? null : "",
        onclick: function () { if (ziel) location.replace(mappeAdresse(ziel)); } }, [zeichen]);
    }
    if (i >= 0 && folge.length > 1) {
      leiste.appendChild(h("span", { class: "mappe-stelle", text: (i + 1) + " von " + folge.length }));
      leiste.appendChild(sprung(folge[i - 1], "‹", "Neueres Spiel"));
      leiste.appendChild(sprung(folge[i + 1], "›", "Älteres Spiel"));  mappeWischen(ziel, folge[i - 1], folge[i + 1]);
    }
    // Gespann: aus dem laufenden Plan, sonst aus dem Datenbank-Archiv
    var ds = ((ctx.daten && ctx.daten.spiele) || []).filter(function (s) { return echteKennung(kennungVon(s)) === k; })[0]
      || (dbArchiv || []).filter(function (s) { return echteKennung(s.kennung) === k; })[0];
    var besetzung = (ds && ds.besetzung) || [];
    var d = info.beginn ? new Date(info.beginn) : null;
    var stern = h("button", { type: "button", class: "datei-mappe mappe-markieren", onclick: function () { markeUmschalten(info, stern, e); } },
      [h("span", { class: "mappe-stern-zeichen", "aria-hidden": "true" }), h("span")]);
    markeZeigen(stern, !!marken[k]);
    var pdf = h("button", { type: "button", class: "datei-mappe", title: "Alles zu diesem Spiel als ein PDF: Spieldaten, Notiz, Fotos",
      onclick: function () {
        // Neu laden: was man eben erst angeheftet hat, fehlte bis 2.02 im PDF
        pdf.disabled = true;
        mappeLaden().then(function (d2) { return (d2.eintraege.filter(function (x) { return x.kennung === k; })[0] || {}).dateien || []; }, function () { return e.dateien || []; })
          .then(function (dateien) { spielmappe(k, dateien, pdf); });
      } }, [ikone("i-laden"), h("span", { text: "Als PDF" })]);
    ziel.appendChild(h("div", { class: "karte mappe-kopf" }, [
      h("span", { class: "mappe-datum", text: d ? d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · " + uhr(d) + " Uhr" : "" }),
      h("h3", { text: ctx.amStueck(info.paarung) || "Spiel" }),
      info.liga || info.halle ? h("small", { class: "mappe-ort", text: [info.liga, info.halle].filter(Boolean).join(" · ") }) : null,
      besetzung.length ? h("small", { class: "mappe-gespann", text: besetzung.map(function (b) { return anzeigeName(b.name, b.slug) + (b.rolle ? " (" + b.rolle + ")" : ""); }).join(" · ") }) : null,
      h("div", { class: "mappe-aktionen" }, [
        h("a", { class: "datei-mappe", href: "#spiel/" + encodeURIComponent(k) }, [ikone("i-info"), h("span", { text: "Spielseite" })]),
        pdf, stern, ctx.betaMarke("mappe_scans")])
    ].filter(Boolean)));

    // Notiz - speichert von selbst, Entwurf erst auf dem Geraet
    var entwurf = entwuerfe()[k];
    var ta = h("textarea", { rows: "4", maxlength: "4000", placeholder: "Vorkommnisse, Strafen, Lernpunkte …", "aria-label": "Meine Notiz" });
    ta.value = entwurf != null ? entwurf : (e.notiz || "");
    var stand = h("small", { class: "mappe-stand", text: entwurf != null && entwurf !== (e.notiz || "") ? "Entwurf von diesem Gerät. Geht beim nächsten Tippen raus." : "Nur für dich · speichert von selbst" });
    var timer = null;
    ta.addEventListener("input", function () {
      entwurfSetzen(k, ta.value); clearTimeout(timer);
      stand.textContent = "…";
      timer = setTimeout(function () {
        notizSpeichern({ id: k, beginn: info.beginn, paarung: info.paarung, liga: info.liga, halle: info.halle }, ta.value.trim()).then(function (ok) {
          stand.textContent = ok ? "Gespeichert ✓" : "Noch nicht gespeichert. Der Text liegt auf diesem Gerät.";
          if (ok) e.notiz = ta.value.trim();
        });
      }, 800);
    });
    ziel.appendChild(h("div", { class: "karte mappe-teil" }, [h("h4", {}, [ikone("i-note"), " Meine Notiz"]), notizKnoepfe(ta, info.beginn), ta, stand]));

    ziel.appendChild(scanHinweis());
    // Fotos und Dokumente am Spiel - sieht das ganze Gespann
    var dokSp = { kennung: k, beginn: info.beginn, paarung: info.paarung,
      gespann: besetzung.length ? besetzung.map(function (b) { return b.slug; }).filter(Boolean) : [profil.slug] };
    ziel.appendChild(h("div", { class: "karte mappe-teil" }, [h("h4", {}, [ikone("i-kamera"), " Fotos und Dokumente"]), dokumenteZeile(dokSp)]));

    // Hinweise zur Halle (2.01, Beta "hallen_eigene")
    if (info.halle && hinweisEigene()) {
      var hallenBox = h("div");
      ziel.appendChild(h("div", { class: "karte mappe-teil" }, [h("h4", {}, [ikone("i-pin"), " Hinweise zur Halle", ctx.betaMarke("hallen_eigene")]), hallenBox]));
      hinweiseZeichnen(info.halle, hallenBox);
    }

    // Eigene Belege - nur wenn es das Spiel in der Abrechnung gibt
    if (fn("abrechnung") && sp) {
      var vorschau = vorschauLader();
      var belegBox = h("div", { class: "karte mappe-teil" });
      var neu = function () { zeigeNotizen(); };
      var belege = (e.dateien || []).filter(function (x) { return x.quelle === "belege"; });
      var feld = h("input", { type: "file", accept: "image/*,application/pdf", onchange: function (ev) {
        var f = ev.target.files && ev.target.files[0]; ev.target.value = "";
        if (f) belegWaehlen(sp, f, null).then(neu);
      } });
      belegBox.appendChild(h("h4", {}, [ikone("i-euro"), " Belege (nur für dich)"]));
      if (belege.length) belegBox.appendChild(h("div", { class: "datei-raster" }, belege.map(function (x) {
        return dateiKachel(x, vorschau, function () { belegLoeschen(sp, x.pfad, belegBox, neu); }, belegDazu(sp, x, neu));
      })));
      else belegBox.appendChild(h("p", { class: "meta", text: "Tankquittung, Parkticket: Sie landen mit der Abrechnung im Steuerjahr." }));
      if (belege.some(function (x) { return belegDazu(sp, x, neu); })) belegBox.appendChild(nachreichTipp());
      belegBox.appendChild(h("div", { class: "mappe-knoepfe" }, [
        h("button", { type: "button", class: "mg-haupt mappe-scan", onclick: function () {
          belegAufnehmen(sp, null).then(function (ok) { if (ok) neu(); });
        } }, [ikone("i-kamera"), " Scannen"]),
        h("label", { class: "mg-datei mappe-datei" }, ["Foto oder PDF", feld])]));
      ziel.appendChild(belegBox);
    }
    if (fn("mappe_leiste")) ziel.appendChild(mappeGriffe(dokSp, fn("abrechnung") && sp ? sp : null, ta));
  }
  // ---- Leiste unten in der Spielmappe (2.03, Beta "mappe_leiste")
  //
  // Scannen lag je nach Laenge der Notiz erst nach zwei Bildschirmen, und
  // zwar zweimal: fuer das Gespann und fuer die eigenen Belege. Die Leiste
  // fragt, wohin. Haften statt fest: die Mappe laesst sich wischen, und ein
  // festes Element in einem verschobenen Eltern-Element wandert mit.
  function mappeGriffe(dokSp, belegSp, ta) {
    function wohin(titel) {
      function zeile(wert, name, wer) { var z = faltKnopf(name, wer, null); z._wert = wert; return z; }
      return ctx.nachfrage({ titel: titel, ja: false, wahl: DOK_ARTEN.map(function (a) { return zeile(a[0], a[0] === "sonstiges" ? "Anderes Dokument" : a[1], "sieht das Gespann"); })
        .concat(belegSp ? [zeile("beleg", "Beleg", "nur für dich")] : []) });
    }
    function neu() { if (reiter === "notizen") zeigeNotizen(); }
    function ablegen(f, art) {
      if (art !== "beleg" && f.size > 20 * 1024 * 1024) { meldung("Höchstens 20 MB je Datei.", "warn"); return; }
      return Promise.resolve(art === "beleg" ? belegWaehlen(belegSp, f, null) : dokumentHochladen(dokSp, f, art, null)).then(function (ok) { if (ok) neu(); });
    }
    function gezaehlt() { if (ctx.nutzen) ctx.nutzen("mappe_leiste"); }
    var feld = h("input", { type: "file", accept: "image/*,application/pdf", onchange: function (ev) {
      var f = ev.target.files && ev.target.files[0]; ev.target.value = "";
      if (!f) return;
      gezaehlt();
      wohin("Wohin damit?").then(function (art) { if (typeof art === "string") ablegen(f, art); });
    } });
    return h("div", { class: "mappe-griffe", role: "group", "aria-label": "Schnell hinzufügen" }, [
      h("button", { type: "button", onclick: function () {
        gezaehlt();
        wohin("Was scannst du?").then(function (art) {
          if (typeof art !== "string") return;
          if (art === "beleg") { belegAufnehmen(belegSp, null).then(function (ok) { if (ok) neu(); }); return; }
          scannen(DOK_ARTEN.filter(function (a) { return a[0] === art; })[0][1] + " scannen", false, belegSp).then(function (f) { if (f) ablegen(f, art); });
        });
      } }, [ikone("i-kamera"), h("span", { text: "Scannen" })]),
      h("label", {}, [ikone("i-plus"), h("span", { text: "Foto" }), feld]),
      h("button", { type: "button", onclick: function () {
        gezaehlt();
        ta.scrollIntoView({ block: "center" }); ta.focus({ preventScroll: true });
      } }, [ikone("i-note"), h("span", { text: "Notiz" })]),
      ctx.betaMarke("mappe_leiste")]);
  }

  // ------------------------------------------------- Gebuehrensaetze
  // Die Ordnung steht in gebuehren.json. Abweichungen davon liegen in der
  // Tabelle gebuehren_saetze, je Zeile ein Pfad ("senioren.RL.HSR") und
  // der neue Wert.
  //
  // Die Datei bleibt die Vorgabe: eine leere Tabelle heisst "es gilt die
  // Ordnung". So ist jede Abweichung eine sichtbare Zeile und mit einem
  // Griff zurueckzunehmen - noetig, weil diese Zahlen ueber sollBetrag()
  // direkt auf Rechnungen an Vereine gehen.
  //
  // Dieselbe Rechnung macht gebuehren_ueberschreiben() in esrw_ical.py.
  // Beide Seiten muessen es tun: die Pipeline schreibt die Gebuehr in
  // daten.json (Spielseite), die App rechnet die Abrechnung selbst.
  var gebuehrenAbweichung = null, gebuehrenOrdnung = null;
  // Seit v74 traegt jede Zeile eine Saison. "gebuehren" steht auf der
  // Saison von heute (gebuehrenSaison); jede andere baut ordnungFuer() aus
  // der Datei und ihren eigenen Zeilen. Eine Saison ohne Zeilen rechnet
  // nach der Datei - dasselbe tut gebuehren_fuer() in esrw_ical.py.
  // null = noch nicht gefragt, false = Spalte fehlt (v74 nicht eingespielt).
  var gebuehrenSaisonSpalte = null, gebuehrenSaison = null, ordnungCache = {};
  function satzZeilenEinsetzen(ordnung, zeilen) {
    (zeilen || []).forEach(function (z) {
      var teile = String(z.pfad || "").split("."), ziel = ordnung;
      for (var i = 0; i < teile.length - 1; i++) {
        if (!ziel || typeof ziel !== "object" || !(teile[i] in ziel)) return;
        ziel = ziel[teile[i]];
      }
      var letzter = teile[teile.length - 1];
      if (!ziel || typeof ziel !== "object" || !(letzter in ziel)) return;
      var n = Number(z.wert);
      if (isFinite(n)) ziel[letzter] = n;
    });
  }
  function zeilenDerSaison(zeilen, saison) {
    return (zeilen || []).filter(function (z) { return !z.saison || z.saison === saison; });
  }
  function ordnungFuer(saison) {
    if (!gebuehren || !gebuehrenOrdnung || !saison || saison === gebuehrenSaison) return gebuehren;
    if (!ordnungCache[saison]) {
      var o = JSON.parse(JSON.stringify(gebuehrenOrdnung));
      satzZeilenEinsetzen(o, zeilenDerSaison(gebuehrenAbweichung, saison));
      ordnungCache[saison] = o;
    }
    return ordnungCache[saison];
  }
  function inGebuehrSaison(spiel, tun) {
    var o = ordnungFuer(spiel && spiel.beginn ? saisonAus(spiel.beginn) : null);
    if (o === gebuehren) return tun();
    var vorher = gebuehren;
    gebuehren = o;
    try { return tun(); } finally { gebuehren = vorher; }
  }
  // Die Abweichungen in die geladene Ordnung einsetzen. Einen Zweig, den
  // die Datei nicht kennt, legt das nicht an - ein solcher Pfad ist ein
  // Tippfehler, kein neuer Satz.
  function gebuehrenAnwenden(zeilen) {
    if (!gebuehren) return;
    // Erst die Datei wiederherstellen: sonst bliebe eine zurueckgenommene
    // Abweichung beim zweiten Lauf stehen.
    if (!gebuehrenOrdnung) gebuehrenOrdnung = JSON.parse(JSON.stringify(gebuehren));
    Object.keys(gebuehrenOrdnung).forEach(function (k) {
      gebuehren[k] = JSON.parse(JSON.stringify(gebuehrenOrdnung[k]));
    });
    ordnungCache = {};
    gebuehrenSaison = saisonAus(new Date());
    satzZeilenEinsetzen(gebuehren, zeilenDerSaison(zeilen, gebuehrenSaison));
  }
  function gebuehrenAbweichungLaden(nochmal) {
    if (gebuehrenAbweichung && !nochmal) return Promise.resolve(gebuehrenAbweichung);
    if (!sb || !session) return Promise.resolve([]);
    function holen(mitSaison) {
      return sb.from("gebuehren_saetze").select("pfad,wert,von,geaendert" + (mitSaison ? ",saison" : ""));
    }
    var erst = gebuehrenSaisonSpalte === false ? holen(false) : holen(true).then(function (r) {
      if (r && r.error && /saison/i.test(r.error.message || "")) {
        gebuehrenSaisonSpalte = false; spalteFehlt("gebuehren_saetze.saison", 74, "Gebührensätze je Saison");
        return holen(false);
      }
      if (r && !r.error) gebuehrenSaisonSpalte = true;
      return r;
    });
    return Promise.resolve(erst)
      .then(function (r) {
        gebuehrenAbweichung = (r && r.data) || [];
        gebuehrenAnwenden(gebuehrenAbweichung);
        return gebuehrenAbweichung;
      })
      .catch(function () {
        // Tabelle fehlt (Schema nicht eingespielt) oder kein Netz: dann
        // gilt die Datei, und gerechnet wird weiter.
        gebuehrenAbweichung = [];
        return gebuehrenAbweichung;
      });
  }

  // Die Schluessel aus gebuehren.json sind Pfade, keine Beschriftungen.
  // Was hier fehlt, wird aus dem Pfad lesbar gemacht (Unterstriche zu
  // Leerzeichen) - eine fehlende Zeile ist also kein Fehler, nur
  // weniger schoen.
  var GEBUEHR_NAMEN = {
    "senioren": "Herren", "frauen": "Frauen", "nachwuchs": "Nachwuchs",
    "kilometer": "Kilometer und Pauschalen",
    "zuschlag_zeit": "Zuschlag für frühe und späte Spiele",
    "zuschlag_uebergreifend": "Zuschlag für übergreifenden Einsatz",
    "ausfall_vor_ort_prozent": "Ausfall vor Ort",
    "RL": "Regionalliga", "LL": "Landesliga", "BL": "Bezirksliga",
    "sonst": "außerhalb der RL",
    "SR": "Schiedsrichter", "HSR": "Hauptschiedsrichter", "LSR": "Linienrichter",
    "SR_allein": "Schiedsrichter allein (1-Mann-System)",
    "prozent": "Aufschlag in Prozent",
    "je_sr": "je Schiedsrichter", "je_sr_2mann": "je Schiedsrichter im 2-Mann-System",
    "deb": "DEB-Ligen", "dnl1": "U20 DNL Division 1", "dnl2": "U20 DNL Division 2", "dnl3": "U20 DNL Division 3",
    "u17_meisterrunde": "U17 Meisterrunde", "u17": "U17 alle Gruppen", "u15_endturnier": "U15 Endturnier",
    "dfel": "DFEL (Frauen-Bundesliga)", "oberliga": "Oberliga Hauptrunde", "oberliga_playoffs": "Oberliga Playoffs",
    "4er": "4-Mann-System", "3er": "3-Mann-System", "2er": "2-Mann-System",
    "allein_faktor": "Faktor allein (auf den 2er-Satz)",
    "mehrere_spiele_prozent": "Mehrere Spiele am Tag (%)", "zweites": "2. Spiel", "ab_drittem": "ab dem 3. Spiel",
    "ausfall_abzug_prozent": "Abzug bei Ausfall vor Ort (%)",
    "satz_einfach": "Entfernungspauschale je km (einfache Strecke)",
    "satz_hinrueck": "Reisekosten je km (gefahrene Strecke)",
    "strassenfaktor_luftlinie": "Faktor Luftlinie → Straße"
  };
  function gebuehrenName(teil) {
    if (GEBUEHR_NAMEN[teil]) return GEBUEHR_NAMEN[teil];
    // U17, U20 und Co. stehen nicht in der Tabelle - sie sind schon lesbar.
    return teil.replace(/_/g, " ");
  }

  // ------------------------------------------------ Betreiber: Pflegeseite
  // Die Bereiche standen als Knopfreihe nebeneinander. Bei 375 px waren
  // das sechs Zeilen und 268 Pixel Navigation, bevor der erste Inhalt
  // kam - ungruppiert, und ohne Startseite, die sagt, was ansteht.
  //
  // Jetzt: "Was ansteht" oben, darunter die Bereiche in vier Gruppen.
  // Hinein mit einem Tipp, zurueck mit einem Knopf.
  var adminBereich = null;   // null = Startseite
  // Fassung 343: Sprung aus dem Pflege-Push (#mitglieder/admin/<bereich>);
  // bei den Anschriften gleich nur die, die fehlen
  var adressenNurOhneVorwahl = false;
  // Wer aus der Liste der Bereiche kommt, will alle Vereine sehen (adminTipp)
  var adminTipp = null;
  // Seit 2.24 auch kollegen/<slug> und vereine/<Name>
  var adminWer = null;
  function adminSprung(kennung) {
    var teile = String(kennung || "").split("/");
    kennung = teile.shift(); adminWer = null;
    try { adminWer = decodeURIComponent(teile.join("/")) || null; } catch (e) {}
    adminBereich = kennung || null;
    adressenNurOhneVorwahl = kennung === "adressen" && !(adminTipp && adminTipp.bereich === kennung && !adminTipp.offen);
    adminTipp = null;
  }

  // Fassung 363: der Adminbereich selbst steht in admin.js. Er war ein
  // Viertel dieser Datei, und die allermeisten bekommen ihn nie zu sehen.
  var adminTeil = null, adminLauf = null;
  function ladeAdmin() {
    if (adminTeil) return Promise.resolve(adminTeil);
    if (!adminLauf) {
      adminLauf = teilLaden("admin.js").then(function () {
        adminTeil = window.AdminTeil(adminKern());
        return adminTeil;
      });
      // Ohne Netz gescheitert heisst nicht fuer immer gescheitert
      adminLauf.catch(function () { adminLauf = null; });
    }
    return adminLauf;
  }
  function zeigeAdmin() {
    // Meist ist er schon da (zaehler() holt ihn vor), dann ohne Umweg
    if (adminTeil) { adminTeil.zeige(); return; }
    var platz = h("div", {}, [skelett(3)]);
    inhalt.appendChild(platz);
    ladeAdmin().then(function (teil) {
      // Wer inzwischen woanders ist, bekommt den Adminbereich nicht dorthin
      if (!platz.isConnected) return;
      platz.remove();
      teil.zeige();
    }).catch(function (e) {
      if (!platz.isConnected) return;
      leeren(platz);
      platz.appendChild(ctx.leerZustand("Der Adminbereich lässt sich gerade nicht laden. " + fehlerText(e),
        { label: "Noch einmal versuchen", fn: function () { zeigeReiter("admin"); } }));
    });
  }
  // Was admin.js aus diesem Modul braucht. Zeilen mit get sind Werte, die sich
  // aendern (Sitzung, Profil, offene Seite): als Kopie waeren sie dort beim
  // naechsten Wechsel veraltet. Wer drueben etwas Neues braucht, traegt es hier ein.
  function adminKern() {
    return {
      RECHTE: RECHTE, alleSeiten: alleSeiten, fremdeStatistik: fremdeStatistik, SCHEMA_SOLL: SCHEMA_SOLL, WT: WT, adressFeld: adressFeld, anzeigeName: anzeigeName,
      blattAllein: blattAllein, betreiberNeu: betreiberNeu, cache: cache, darf: darf, datenbankBefund: datenbankBefund, datum: datum,
      datumLang: datumLang, echteKennung: echteKennung, eingabeBlatt: eingabeBlatt, euro: euro,
      fehlerText: fehlerText, ging: ging, gebuehrenAbweichungLaden: gebuehrenAbweichungLaden,
      gebuehrenName: gebuehrenName, gefragt: gefragt, h: h, hallenVorschlag: hallenVorschlag,
      holeJson: holeJson, ikone: ikone, istAdminAn: istAdminAn, kopieren: kopieren,
      kurzMeldung: kurzMeldung, leeren: leeren, luekenSchluessel: luekenSchluessel, HALLE_FALSCH: HALLE_FALSCH, VORSCHLAG_JA: VORSCHLAG_JA, VORSCHLAG_NEIN: VORSCHLAG_NEIN, meldung: meldung,
      nameWoerter: nameWoerter, namenAliasLaden: namenAliasLaden, personenNamen: personenNamen,
      portalAus: portalAus, rueckHolen: rueckHolen, saisonAus: saisonAus,
      schemaStandLaden: schemaStandLaden, skelett: skelett, spalteFehlt: spalteFehlt,
      spaltenLuecken: spaltenLuecken, speichern: speichern, spielManuellLoeschen: spielManuellLoeschen,
      stimmenFuer: stimmenFuer, tabelleFehlt: tabelleFehlt, tageSeit: tageSeit, telefonLink: telefonLink,
      telefonZeile: telefonZeile, telefonbuchLaden: telefonbuchLaden, telefonbuchZeilen: telefonbuchZeilen,
      testRechte: testRechte, testRolle: testRolle, uhr: uhr, vereinAdressenLaden: vereinAdressenLaden,
      vereinAnschrift: vereinAnschrift, vereinFehler: vereinFehler, vereinHaupt: vereinHaupt,
      vereinKanon: vereinKanon, vereinSchluessel: vereinSchluessel, vereinSpeichern: vereinSpeichern,
      zaehler: zaehler, zahlAbNull: zahlAbNull, zeigeReiter: zeigeReiter,
      zeilenDerSaison: zeilenDerSaison,
      get aboStand() { return aboStand; }, set aboStand(x) { aboStand = x; },
      get adminBereich() { return adminBereich; }, set adminBereich(x) { adminBereich = x; },
      get adminWer() { return adminWer; }, set adminWer(x) { adminWer = x; },
      get adminTipp() { return adminTipp; }, set adminTipp(x) { adminTipp = x; },
      get adressenNurOhneVorwahl() { return adressenNurOhneVorwahl; }, set adressenNurOhneVorwahl(x) { adressenNurOhneVorwahl = x; },
      get archivDaten() { return archivDaten; },
      get cfg() { return cfg; },
      get ctx() { return ctx; },
      get dbArchiv() { return dbArchiv; },
      get gebuehren() { return gebuehren; },
      get gebuehrenAbweichung() { return gebuehrenAbweichung; }, set gebuehrenAbweichung(x) { gebuehrenAbweichung = x; },
      get gebuehrenOrdnung() { return gebuehrenOrdnung; },
      get gebuehrenSaisonSpalte() { return gebuehrenSaisonSpalte; },
      get inhalt() { return inhalt; },
      get keineVereine() { return keineVereine; },
      get profil() { return profil; },
      get sb() { return sb; },
      get session() { return session; },
      get vereinAdressen() { return vereinAdressen; }, set vereinAdressen(x) { vereinAdressen = x; },
      get vereineIgnoriert() { return vereineIgnoriert; }
    };
  }

  // ---- Datenbank (Fassung 353) ------------------------------------
  // Welcher Abschnitt von supabase/schema.sql eingespielt ist, steht seit
  // v81 in schema_stand. Die App kennt ihren Soll-Stand; liegt die
  // Datenbank dahinter, sagt der Adminbereich das - vorher blieben
  // einzelne Teile still leer, und niemand wusste, warum.
  // Zaehlt mit jedem neuen Abschnitt hoch (test_esrw.py prueft das).
  var SCHEMA_SOLL = 109;
  // Stellen, die auf eine fehlende Spalte zurueckgefallen sind. Der
  // Rueckfall selbst bleibt (die App laeuft weiter), aber er ist nicht
  // mehr still: der Adminbereich listet ihn.
  var spaltenLuecken = {};
  function spalteFehlt(schluessel, v, was) { spaltenLuecken[schluessel] = { v: v, was: was }; }
  function tabelleFehlt(e) {
    return /PGRST205|42P01|does not exist|could not find the table|schema cache/i
      .test(((e && e.code) || "") + " " + ((e && e.message) || ""));
  }
  var schemaStandVersprechen = null;
  function schemaStandLaden(neu) {
    if (schemaStandVersprechen && !neu) return schemaStandVersprechen;
    schemaStandVersprechen = Promise.resolve(sb.from("schema_stand").select("fassung,eingespielt").eq("id", 1))
      .then(function (r) {
        if (r && r.error) return tabelleFehlt(r.error) ? { fehlt: true } : { fehler: r.error };
        var z = ((r && r.data) || [])[0];
        return z ? { fassung: Number(z.fassung), eingespielt: z.eingespielt } : { fassung: null };
      }, function (e) { return { fehler: e }; });
    return schemaStandVersprechen;
  }
  // Ohne DOM, damit der Abrechnungstest es rechnen kann. null heisst:
  // nichts zu sagen (nicht geladen, Netzfehler) - dann keine Zeile.
  function datenbankBefund(stand, soll, luecken) {
    if (!stand || (stand.fehler && !stand.fehlt)) return null;
    var f = stand.fehlt ? null : stand.fassung;
    var extra = luecken ? " · " + (luecken === 1 ? "eine Funktion wartet" : luecken + " Funktionen warten") + " auf ihre Spalte" : "";
    if (f == null || isNaN(f)) return { offen: true, stand: null, text: "Stand unbekannt, älter als v" + soll + ": schema.sql einspielen" + extra };
    if (f < soll) return { offen: true, stand: f, text: "auf v" + f + ", die App erwartet v" + soll + ": schema.sql einspielen" + extra };
    if (luecken) return { offen: true, stand: f, text: "auf v" + f + extra };
    return { offen: false, stand: f, text: f > soll ? "auf v" + f + ", neuer als diese App (v" + soll + ")" : "auf v" + f + ", wie die App erwartet" };
  }

  // Heimvereine, deren Halle die Pipeline nicht erkannt hat. Ohne Halle
  // fehlen Adresse und Kilometer - bei einem vergangenen Spiel fehlt
  // damit Geld in der Abrechnung. Die Liste in "Hallen und Zuordnung"
  // sprang ueber vergangene Spiele hinweg und verschwieg also genau die
  // Faelle, die schon wehtun.
  // Steht "in X" am Ende der Paarung, sucht der Lauf zuerst nach dem Ort X -
  // dann muss X zugeordnet werden, nicht der Heimverein (Fassung 333).
  function luekenSchluessel(s) {
    // Fassung 345: der Ort von esrw.de ("in Soest"), den die Pipeline
    // aus der Paarung nimmt - zuordnen muss man ihn, nicht den Heimverein
    if (s.ort_hinweis) return String(s.ort_hinweis).trim();
    var m = String(s.paarung || "").match(/\bin\s+((?:(?!\s[-\u2013]\s).)+?)\s*!*\s*$/);
    return m ? m[1].trim() : heimVereinVon(s).replace(/\s+in\s+.*$/, "").trim();
  }
  function betreiberNeu() { return ctx && ctx.betreiberNeu ? Promise.resolve(ctx.betreiberNeu()).catch(function () {}) : Promise.resolve(); }
  // Fassung 334: Vorschlag fuer "Nicht erkannt". Zuerst, wo derselbe
  // Verein sonst spielt (erkannte Spiele im Plan, auch mit Teamzusatz
  // wie "U15"), dann der Name: "Grefrather EC" -> "Eissporthalle
  // Grefrath". Nur ein eindeutiger Treffer wird vorgeschlagen.
  var VEREIN_FUELL = /^(ec|ev|eg|sc|sv|ehc|esc|erc|esv|ehv|ecc|tus|tsv|hsg|vfl|vfb|fc|tv|ice|eis|halle|sport|sporthalle|eishalle|eissporthalle|eisstadion|stadion|arena|die|der|das|und|von|vom|am|im|in|an|bei)$/;
  function nameWoerter(s) {
    return String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3 && !/^\d+[a-z]?$/.test(w) && !/^u\d+$/.test(w) && !VEREIN_FUELL.test(w); });
  }
  function hallenVorschlag(schluessel, spiele, namen, adressen, heimVon) {
    var s0 = String(schluessel || "").toLowerCase().trim();
    if (!s0) return null;
    var zaehl = {};
    (spiele || []).forEach(function (s) {
      if (!s.halle_erkannt || !s.halle || namen.indexOf(s.halle) < 0) return;
      var hv = String(heimVon(s) || "").toLowerCase().trim();
      if (hv && (hv === s0 || hv.indexOf(s0 + " ") === 0 || s0.indexOf(hv + " ") === 0)) zaehl[s.halle] = (zaehl[s.halle] || 0) + 1;
    });
    var oft = Object.keys(zaehl).sort(function (a, b) { return zaehl[b] - zaehl[a]; });
    if (oft.length && (oft.length === 1 || zaehl[oft[0]] > zaehl[oft[1]])) {
      return { halle: oft[0], grund: "dort " + (zaehl[oft[0]] === 1 ? "ein weiteres Heimspiel" : zaehl[oft[0]] + " weitere Heimspiele") };
    }
    var woerter = nameWoerter(schluessel);
    if (!woerter.length) return null;
    // Fassung 346: ein Ort ("Soest") - die Halle, in der ein Verein mit
    // dem Ort im Namen ("Soester EG") seine Heimspiele hat. Bei einer
    // Spielgemeinschaft zaehlt nur der Gastgeber: "SpG Kristall Lippstadt
    // / Soester EG" spielt in Lippstadt und sagt ueber Soest nichts.
    if (woerter.length === 1 && woerter[0].length >= 4) {
      var ortZ = {}, beispiel = {};
      (spiele || []).forEach(function (s) {
        if (!s.halle_erkannt || !s.halle || namen.indexOf(s.halle) < 0) return;
        var hv = vereinHaupt(heimVereinVon(s));
        if (nameWoerter(hv).some(function (x) { return x.indexOf(woerter[0]) === 0; })) {
          ortZ[s.halle] = (ortZ[s.halle] || 0) + 1;
          if (!beispiel[s.halle]) beispiel[s.halle] = hv;
        }
      });
      var ortOft = Object.keys(ortZ).sort(function (a, b) { return ortZ[b] - ortZ[a]; });
      if (ortOft.length && (ortOft.length === 1 || ortZ[ortOft[0]] > ortZ[ortOft[1]])) {
        return { halle: ortOft[0], grund: "Heimhalle von " + beispiel[ortOft[0]] };
      }
    }
    var punkte = {};
    namen.forEach(function (n) {
      var hw = nameWoerter(n + " " + ((adressen || {})[n] || "")), p = 0;
      woerter.forEach(function (w) {
        if (hw.some(function (x) { return x === w || (w.length >= 5 && x.length >= 5 && x.slice(0, 5) === w.slice(0, 5)); })) p++;
      });
      if (p) punkte[n] = p;
    });
    var gut = Object.keys(punkte).sort(function (a, b) { return punkte[b] - punkte[a]; });
    if (!gut.length || (gut.length > 1 && punkte[gut[0]] === punkte[gut[1]])) return null;
    return { halle: gut[0], grund: "Name passt" };
  }


  // Admin -> Spiel anlegen: Spiele, die auf esrw.de fehlen
  function spielManuellLoeschen(id) {
    if (!session || !darf("spiele")) return Promise.resolve(false);
    return sb.from("spiele_manuell").delete().eq("id", id).then(function (r) { if (r.error) { meldung(fehlerText(r.error), "warn"); return false; } document.dispatchEvent(new CustomEvent("mg-betreiber")); return true; });
  }

  // Admin -> Vereinsadressen: sie stehen auf jeder Rechnung, und einmal
  // eingetragen sparen sie allen Kollegen die Sucherei.
  // Der Verein hinter einem Teamnamen. Bis Fassung 284 fiel nur " 1b"
  // weg; "Duesseldorfer EG U15", "SpG ESV Grizzlys Bergkamen / ESC Rheine
  // Young Cats" oder "Krefelder EV 1b" standen als eigene Vereine ohne
  // Anschrift da.
  function vereinHaupt(name) {
    var n = String(name || "").replace(/\s+/g, " ").replace(/\s*!+\s*$/, "").trim();
    // Spielgemeinschaft: die Rechnung geht an den ersten, gastgebenden
    // Verein. Nur "SpG" - "SG" steht oft fest im Vereinsnamen, und aus
    // "SG Alt" wurde sonst "Alt".
    n = n.replace(/^(SpG|Spielgemeinschaft)\.?\s+/i, "");
    if (n.indexOf("/") > 0) n = n.split(/\s*\/\s*/)[0];
    var vorher;
    do {
      vorher = n;
      n = n.replace(/\s+(1[a-e]|U\s?\d{1,2}|II|III|IV|Damen|Frauen)$/i, "").trim();
    } while (n !== vorher);
    return n;
  }
  // Fuer den Vergleich: ohne Gross/klein, Umlaute, Zeichen und Leerzeichen.
  // "KEC „Die Haie“" und "KEC "Die Haie"" sind derselbe Verein.
  function vereinSchluessel(name) {
    return String(name || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/e\.\s?v\.?$/, "").replace(/[^a-z0-9]/g, "");
  }
  // Was sich nicht ableiten laesst, steht als Alias in der Vorschlagsliste:
  // { "EHC Essen": "EHC Essen Ruhr", ... } - Schluessel normalisiert.
  var vereinAliase = {}, keineVereine = {}, vereinBekannt = {}, vereineIgnoriert = [];
  function vereinBekanntDazu(namen) {
    (namen || []).forEach(function (n) {
      var h0 = vereinHaupt(n), k = vereinSchluessel(h0);
      if (k && !vereinBekannt[k]) vereinBekannt[k] = h0;
    });
  }
  function abstand(a, b) {
    var vor = [], i, j;
    for (j = 0; j <= b.length; j++) vor[j] = j;
    for (i = 1; i <= a.length; i++) {
      var jetzt = [i];
      for (j = 1; j <= b.length; j++)
        jetzt[j] = Math.min(vor[j] + 1, jetzt[j - 1] + 1, vor[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      vor = jetzt;
    }
    return vor[b.length];
  }
  // "EV", "EC", "EHC", "ESC" ... - zwei Vereine derselben Stadt
  // unterscheiden sich oft nur darin. Ist das Kuerzel ein anderes, ist es
  // ein anderer Verein, kein Tippfehler.
  function vereinKuerzel(name) {
    return (String(name || "").toUpperCase().match(/\b(E[A-Z]{0,3}|SC|SG|SPG|TUS|TSV)\b/g) || []).join(" ");
  }
  // Ein offensichtlicher Tippfehler ("Krefelderr EV", "Neuser EV") landet
  // beim bekannten Verein: hoechstens ein Zeichen daneben, ab zwoelf
  // Zeichen zwei, und nur wenn genau ein Verein so nah liegt.
  function vereinNaechster(name) {
    var k = vereinSchluessel(name);
    if (vereinBekannt[k]) return vereinBekannt[k];
    if (k.length < 6) return null;
    var grenze = k.length >= 12 ? 2 : 1, best = null, bestD = 99, zweitD = 99;
    Object.keys(vereinBekannt).forEach(function (b) {
      if (Math.abs(b.length - k.length) > grenze) return;
      var d = abstand(k, b);
      if (d < bestD) { zweitD = bestD; bestD = d; best = b; } else if (d < zweitD) zweitD = d;
    });
    if (best === null || bestD > grenze || zweitD === bestD) return null;
    var a = vereinKuerzel(name), b2 = vereinKuerzel(vereinBekannt[best]);
    if (a && b2 && a !== b2) return null;
    return vereinBekannt[best];
  }
  function vereinAliaseSetzen(v) {
    vereinAliase = {}; keineVereine = {}; vereinBekannt = {};
    vereinBekanntDazu(((v && v.vereine) || []).map(function (x) { return x.verein; }));
    vereinBekanntDazu(Object.keys((v && v.aliase) || {}).map(function (x) { return v.aliase[x]; }));
    var a = (v && v.aliase) || {};
    Object.keys(a).forEach(function (k) { vereinAliase[vereinSchluessel(vereinHaupt(k))] = a[k]; });
    ((v && v.keine_vereine) || []).forEach(function (k) { keineVereine[vereinSchluessel(k)] = 1; });
  }
  // Der Name, unter dem die Anschrift steht.
  function vereinKanon(name) {
    var h = vereinHaupt(name), a = vereinAliase[vereinSchluessel(h)];
    if (a) return a;
    var nah = vereinNaechster(h);
    return nah ? (vereinAliase[vereinSchluessel(nah)] || nah) : h;
  }
  // Die Anschrift zu einem Team- oder Vereinsnamen: genau, dann der
  // Verein dahinter, dann ueber den Alias, zuletzt ueber die Schreibweise.
  function vereinAnschrift(map, name) {
    map = map || {};
    if (map[name]) return map[name];
    var h = vereinHaupt(name), k = vereinKanon(name);
    if (map[h]) return map[h];
    if (map[k]) return map[k];
    var sk = vereinSchluessel(k), treffer = null;
    Object.keys(map).forEach(function (v) {
      if (!treffer && map[v] && vereinSchluessel(vereinKanon(v)) === sk) treffer = map[v];
    });
    return treffer;
  }
  // Ein Verein: anlegen, umbenennen, Anschrift aendern, loeschen. Der
  // Schluessel ist der Name aus dem Spielplan - daran haengt die Zuordnung.
  // Geprüfte Anschriften lässt die Datenbank nur noch den Betreiber ändern
  // (Regel und Trigger in schema.sql v24). Die Meldung sagt das auch so.
  function vereinFehler(e) {
    var t = fehlerText(e);
    if (/verifiziert|row-level|policy|permission/i.test((e && e.message) || ""))
      return "Diese Anschrift ist schon geprüft, ändern darf sie nur der Betreiber.";
    return t;
  }
  function vereinSpeichern(verein, werte, alt) {
    // Aus der Vorschlagsliste kommt "Strasse 1, 12345 Ort" in einem Stueck
    var str = String(werte.strasse || ""), ort = String(werte.plz_ort || "");
    if (str.indexOf(",") > 0) {
      var t = anschriftTeile(str);
      str = t.strasse; if (!ort) ort = t.plz_ort;
    }
    var zeile = { verein: verein, name: werte.name || verein, strasse: str, plz_ort: ort,
                  von: profil && (profil.name || profil.slug), angelegt_von: session.user.id,
                  geaendert: new Date().toISOString() };
    if (werte.verifiziert !== undefined) {
      zeile.verifiziert = !!werte.verifiziert;
      zeile.geprueft_am = werte.verifiziert ? new Date().toISOString() : null;
    }
    return speichern(sb.from("vereine_adressen").upsert(zeile, { onConflict: "verein" })).then(function (r) {
      if (r && r.error) { meldung(vereinFehler(r.error), "warn"); return false; }
      if (!alt || alt === verein) return true;
      return speichern(sb.from("vereine_adressen").delete().eq("verein", alt)).then(ging);
    });
  }

  // ---- Abo
  //
  // Solange der Schalter aus ist, aendert sich nichts - die App zeigt dann
  // auch nichts davon. Ist er an, kommt ohne bezahltes Abo niemand mehr
  // an die Daten; das entscheidet aber die Datenbank (Schema v46), nicht
  // diese Datei. Hier steht nur, was man dazu sieht.
  var aboStand = null;
  function aboLaden() {
    if (aboStand) return Promise.resolve(aboStand);
    if (!session) return Promise.resolve({ pflicht: false });
    return Promise.all([
      sb.from("abo_einstellungen").select("*").eq("id", 1).maybeSingle()
        .then(function (r) { return (r && r.data) || null; }).catch(function () { return null; }),
      sb.from("abo").select("*").eq("user_id", session.user.id).maybeSingle()
        .then(function (r) { return (r && r.data) || null; }).catch(function () { return null; })
    ]).then(function (b) {
      var e = b[0] || {}, a = b[1];
      var schon = e.schonfrist_tage == null ? 21 : e.schonfrist_tage;
      var bis = a && a.bezahlt_bis ? new Date(a.bezahlt_bis + "T23:59:59") : null;
      var ende = bis ? new Date(bis.getTime() + schon * 86400000) : null;
      aboStand = {
        pflicht: !!e.aktiv, saison: e.saison || null, preis: e.preis, schonfrist: schon,
        hinweis: e.hinweis || null, eintrag: a,
        bezahltBis: bis, gueltigBis: ende,
        bezahlt: !!(ende && ende >= new Date()),
        inSchonfrist: !!(bis && ende && bis < new Date() && ende >= new Date())
      };
      return aboStand;
    });
  }

  // Was man sieht, wenn die Abo-Pflicht greift und nichts bezahlt ist.
  function aboSperre() {
    var st = aboStand || {};
    var box = h("div", { class: "melde karte" });
    box.appendChild(h("h4", {}, [ikone("i-lock"), " Beitrag für diese Saison"]));
    box.appendChild(h("p", { style: "margin:0 0 10px", text:
      st.bezahltBis
        ? "Dein Beitrag lief am " + st.bezahltBis.toLocaleDateString("de-DE") + " ab. Solange er offen ist, "
          + "bleiben Einteilungen, Abrechnung und alles Weitere zu."
        : "Für die Saison " + (st.saison || "") + " ist noch kein Beitrag hinterlegt. Solange er offen ist, "
          + "bleiben Einteilungen, Abrechnung und alles Weitere zu." }));
    if (st.preis != null) box.appendChild(h("p", { class: "meta", style: "margin:0 0 10px",
      text: "Beitrag: " + euro(st.preis) + " je Saison." + (st.hinweis ? " " + st.hinweis : "") }));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 10px", text:
      "Bezahlt wird noch nicht in der App. Melde dich beim Betreiber, er trägt es ein." }));
    box.appendChild(h("button", { type: "button", class: "mg-neben", style: "width:100%",
      text: "Zu deinem Konto", onclick: function () { zeigeReiter("konto"); } }));
    inhalt.appendChild(box);
  }

  // Die Zeile fuers Profil: wie steht es um die laufende Saison?
  function aboZeile() {
    var box = h("div", { class: "abo-stand" });
    aboLaden().then(function (st) {
      if (!box.isConnected) return;
      leeren(box);
      if (!st.pflicht && !st.eintrag) return;      // nichts aktiv, nichts zu sagen
      var saison = st.saison || (ctx.daten && ctx.daten.saison) || "";
      var lage, farbe;
      if (profil && profil.admin) { lage = "Als Betreiber immer freigeschaltet."; farbe = "gut"; }
      else if (st.bezahlt && !st.inSchonfrist) { lage = "Bezahlt bis " + st.bezahltBis.toLocaleDateString("de-DE") + "."; farbe = "gut"; }
      else if (st.inSchonfrist) { lage = "Abgelaufen am " + st.bezahltBis.toLocaleDateString("de-DE")
        + ", noch bis " + st.gueltigBis.toLocaleDateString("de-DE") + " nutzbar."; farbe = "warn"; }
      else if (st.pflicht) { lage = "Für diese Saison nicht bezahlt."; farbe = "warn"; }
      else { lage = "Noch nichts hinterlegt."; farbe = ""; }
      box.appendChild(h("div", { class: "status-liste", style: "padding:0" }, [
        h("div", {}, [h("span", { text: "Saison " + saison }),
          h("span", { class: farbe === "gut" ? "an" : farbe === "warn" ? "aus" : "meta", text: lage })])]));
      if (st.pflicht && st.preis != null) {
        box.appendChild(h("p", { class: "meta", style: "margin:4px 0 0", text:
          "Beitrag: " + euro(st.preis) + " je Saison." + (st.hinweis ? " " + st.hinweis : "") }));
      } else if (!st.pflicht) {
        box.appendChild(h("p", { class: "meta", style: "margin:4px 0 0", text:
          "Die App ist zurzeit für alle frei. Der Eintrag ist nur vorgemerkt." }));
      }
    });
    return box;
  }

  // Fuer die Regelseite in app.js: Antrittsstaerken je Saison und die
  // Regel, welcher Jahrgang eine Klasse tiefer spielen darf.
  function antrittsstaerken() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return { staerken: [], einsatz: [] };
      return Promise.all([
        sb.from("antrittsstaerken").select("*").order("saison", { ascending: false }).order("reihenfolge").order("liga")
          .then(function (r) { return (r && r.data) || []; }).catch(function () { return []; }),
        sb.from("einsatz_klassen").select("*").order("reihenfolge")
          .then(function (r) { return (r && r.data) || []; }).catch(function () { return []; })
      ]).then(function (b) { return { staerken: b[0], einsatz: b[1] }; });
    }).catch(function () { return { staerken: [], einsatz: [] }; });
  }

  // Neue Spalten erst mit, bei Fehler ohne sie fragen (CLAUDE.md, Fassung
  // 284): fehlt v72, kaeme sonst still eine leere Liste.
  // Jeder Fehlversuch steht als "column ... does not exist" im
  // Postgres-Log (Fassung 338, bis v72 eingespielt war). Einmal
  // gescheitert, fragt diese Sitzung deshalb gleich ohne die Spalte.
  var antwortSpalteFehlt = false;
  function rueckHolen(mit, ohne) {
    if (antwortSpalteFehlt) return speichern(ohne());
    return speichern(mit()).then(function (r) {
      if (!(r && r.error && /antwort/i.test(r.error.message || ""))) return r;
      antwortSpalteFehlt = true;
      return speichern(ohne());
    });
  }
  // ---- Problem melden (Fassung 337, v71) ----------------------------------
  // App-Fehler faengt die App selbst; was sie nicht sieht (falscher Betrag,
  // Knopf tut nichts, Text abgeschnitten), kam bisher per WhatsApp ohne
  // Fassung und Seite. Seite ist die vor dem Formular - "Mehr" waere nutzlos.
  function zeigeMelden() {
    var E = window.ESRW || {};
    var seite = (E.letzteSeite ? E.letzteSeite() : "") || "#start";
    var fassung = String(E.fassung || "");
    var geraet = navigator.userAgent.slice(0, 190);
    var bild = null, vorschauUrl = null;
    var feld = h("textarea", { rows: "5", maxlength: "2000", "aria-label": "Was ist passiert?",
      placeholder: "Was ist passiert, und was hättest du erwartet?" });
    // Fassung 343: vom Fehler-Toast her steht die Meldung schon drin
    try {
      var vorlage = sessionStorage.getItem("melden-vorlage");
      if (vorlage) {
        sessionStorage.removeItem("melden-vorlage"); feld.value = vorlage;
        setTimeout(function () { if (feld.isConnected) { feld.focus(); feld.setSelectionRange(feld.value.length, feld.value.length); } }, 350);
      }
    } catch (e) {}
    var wahl = h("input", { type: "file", accept: "image/*", class: "versteckt" });
    var vorschau = h("div", { class: "melden-bild versteckt" });
    var anhaengen = h("button", { type: "button", class: "mg-neben", text: "Bildschirmfoto anhängen", onclick: function () { wahl.click(); } });
    function bildZeigen() {
      leeren(vorschau);
      if (vorschauUrl) { URL.revokeObjectURL(vorschauUrl); vorschauUrl = null; }
      vorschau.classList.toggle("versteckt", !bild);
      anhaengen.textContent = bild ? "Anderes Bild wählen" : "Bildschirmfoto anhängen";
      if (!bild) return;
      vorschauUrl = URL.createObjectURL(bild);
      vorschau.appendChild(h("img", { src: vorschauUrl, alt: "Angehängtes Bildschirmfoto" }));
      vorschau.appendChild(h("button", { type: "button", class: "textknopf", text: "Bild entfernen", onclick: function () { bild = null; bildZeigen(); } }));
    }
    wahl.addEventListener("change", function () {
      var d = wahl.files && wahl.files[0]; wahl.value = "";
      if (!d) return;
      belegVerkleinern(d, 1600).then(function (f) { bild = f; bildZeigen(); });
    });
    var senden = h("button", { type: "button", class: "haupt", text: "Absenden" });
    senden.addEventListener("click", function () {
      var text = feld.value.trim();
      if (!text) { meldung("Schreib kurz, was passiert ist.", "warn"); feld.focus(); return; }
      if (!sb || !session) { meldung("Dafür musst du angemeldet sein.", "warn"); return; }
      senden.disabled = true; senden.textContent = "Wird gesendet …";
      // Kleine Bildschirmfotos laesst belegVerkleinern als PNG - Endung
      // und Typ kommen deshalb von der Datei, nicht pauschal JPEG
      var typ = bild && /^image\/(png|webp)$/.test(bild.type) ? bild.type : "image/jpeg";
      var pfad = bild ? session.user.id + "/" + Date.now() + "." + typ.split("/")[1].replace("jpeg", "jpg") : null;
      var hoch = pfad ? Promise.resolve(sb.storage.from("rueckmeldungen").upload(pfad, bild, { upsert: false, contentType: typ }))
        .then(function (r) { if (r && r.error) throw r.error; }) : Promise.resolve();
      hoch.then(function () {
        return Promise.resolve(sb.from("rueckmeldungen").insert({ user_id: session.user.id, slug: (profil && profil.slug) || null,
          fassung: fassung.slice(0, 20), seite: seite.slice(0, 120), geraet: geraet, text: text.slice(0, 2000), bild_pfad: pfad }));
      }).then(function (r) {
        if (r && r.error) throw r.error;
        feld.value = ""; bild = null; bildZeigen();
        kurzMeldung("Danke, ist angekommen ✓", "gut");
        eigeneLaden();
      }).catch(function (e) {
        var t = (e && e.message) || String(e || "");
        meldung(/rueckmeldungen|bucket|not found/i.test(t)
          ? "Melden geht noch nicht: Die Datenbank fehlt ein Teil (v71). Sag dem Betreiber bitte direkt Bescheid."
          : "Nicht gesendet: " + fehlerText(e), "warn");
      }).then(function () { senden.disabled = false; senden.textContent = "Absenden"; });
    });
    var eigene = h("div", {});
    function eigeneLaden() {
      if (!sb || !session) return;
      function frage(felder) {
        return sb.from("rueckmeldungen").select(felder).eq("user_id", session.user.id).order("zeit", { ascending: false }).limit(10);
      }
      rueckHolen(function () { return frage("id,zeit,text,erledigt,antwort,antwort_am"); }, function () { return frage("id,zeit,text,erledigt"); }).then(function (r) {
        leeren(eigene);
        if (!r || r.error || !(r.data || []).length) return;
        eigene.appendChild(h("h4", { class: "abschnitt", text: "Deine Meldungen" }));
        r.data.forEach(function (z) {
          eigene.appendChild(h("div", { class: "melden-zeile" }, [
            h("span", { text: z.text.length > 90 ? z.text.slice(0, 88) + "…" : z.text }),
            h("small", { text: new Date(z.zeit || z.angelegt || Date.now()).toLocaleDateString("de-DE") + " · " + (z.erledigt ? "erledigt ✓" : z.antwort ? "beantwortet" : "offen") }),
            z.antwort ? h("p", { class: "melden-antwort" }, [h("b", { text: "Antwort: " }), z.antwort]) : null]));
        });
      });
    }
    inhalt.appendChild(h("div", { class: "karte melden" }, [
      h("p", { class: "meta", text: "Ein Bildschirmfoto hilft am meisten. Die Seite „" + (E.letzteSeiteName ? E.letzteSeiteName() : "Start") + "“, Version und Gerät gehen von selbst mit." }),
      h("div", { class: "mg-form" }, [feld]), wahl, vorschau,
      h("div", { class: "zweit" }, [anhaengen, senden])
    ]));
    inhalt.appendChild(eigene);
    eigeneLaden();
  }

  // Zaehler fuer Reiter und die Leiste unten: offene Gesuche, wartende Konten
  function zaehler() {
    if (!session) return Promise.resolve({ angemeldet: false });
    return ladeProfil().then(function () {
      // "offen" sind Aenderungen, die noch nicht beim Server sind. Sie
      // stehen bisher nur im Banner auf der Abrechnungsseite - wer die App
      // zumacht, erfaehrt sonst nirgends, dass Geldeintraege haengen.
      var z = { angemeldet: true, gesuche: 0, wartend: 0, info: 0, offen: warteZahl(), admin: darfBereich(), nurObmann: !istAdminAn() && hatRechte(), portal: portalRolle(), obmann: !!(profil && profil.obmann), adminRecht: !!(profil && profil.admin) };
      // In Ruhe vorholen: so wartet beim Oeffnen niemand, und der Teil liegt
      // auch ohne Netz bereit
      if (z.admin && !adminTeil) setTimeout(function () { ladeAdmin().catch(function () {}); }, 4000);
      var laeufe = [];
      if (frei() && fn("tausch")) laeufe.push(sb.from("gesuche").select("id,user_id").eq("status", "offen").gte("beginn", new Date(Date.now() - 6 * 3600000).toISOString())
        .then(function (r) { z.gesuche = (r.data || []).filter(function (g) { return g.user_id !== session.user.id; }).length; }));
      if (frei() && fn("info")) laeufe.push(sb.from("ankuendigungen").select("id,bis,termin").then(function (r) {
        var heute = isoTag(new Date());
        // Was zeigeInfo() zeigen wuerde. Keine Antwort: lieber eine Zeile zu viel
        z.infoDa = !!r.error || darf("ankuendigungen") || (r.data || []).some(function (a) { return infoGilt(a, heute); });
        var gelesen = gelesenLesen(); z.info = (r.data || []).filter(function (a) { return infoGilt(a, heute) && !gelesen[a.id]; }).length;
      }).catch(function () { z.infoDa = true; }));
      if (istAdminAn()) laeufe.push(sb.from("profile").select("id,freigeschaltet,admin").eq("freigeschaltet", false)
        .then(function (r) { z.wartend = (r.data || []).filter(function (p) { return !p.admin; }).length; }));
      // Fassung 339: offene Meldungen aus "Problem melden" - bisher sah
      // man sie erst, wenn man die Pflegeseite aufmachte
      if (istAdminAn()) laeufe.push(Promise.resolve(sb.from("rueckmeldungen").select("id").is("erledigt", null))
        .then(function (r) { z.probleme = r && !r.error ? (r.data || []).length : 0; }).catch(function () {}));
      // Fassung 353: steht die Datenbank hinter der App, sagt es schon die
      // Startseite - nicht erst, wer zufaellig den Adminbereich oeffnet.
      if (istAdminAn()) laeufe.push(schemaStandLaden().then(function (s) {
        var b = datenbankBefund(s, SCHEMA_SOLL, 0);
        z.datenbank = b && b.offen ? 1 : 0;
        z.datenbankText = !z.datenbank ? "" : b.stand != null ? "Datenbank auf v" + b.stand + ", App erwartet v" + SCHEMA_SOLL
          : "Datenbank vor v" + SCHEMA_SOLL + ": schema.sql einspielen";
      }).catch(function () {}));
      return Promise.all(laeufe).then(function () { document.dispatchEvent(new CustomEvent("mg-zaehler", { detail: z })); return z; });
    }).catch(function () { return { angemeldet: true }; });
  }
  // ---- Datenexport und Konto loeschen

  // Kleiner ZIP-Schreiber (ohne Komprimierung) - reicht fuer den Datenexport
  function crc32(bytes) {
    var c, tabelle = crc32._t;
    if (!tabelle) {
      tabelle = crc32._t = [];
      for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tabelle[n] = c >>> 0; }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ tabelle[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zipBauen(dateien) {
    // dateien: [{ name, bytes }]
    var teile = [], zentral = [], versatz = 0;
    function u16(n) { return [n & 255, (n >> 8) & 255]; }
    function u32(n) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]; }
    // Bit 11: Namen sind UTF-8 - ohne das zeigt Windows Umlaute in Dateinamen
    // als Zeichensalat. Dazu Uhrzeit und Datum von jetzt statt 1980-00-00.
    var jetzt = new Date(), UTF8 = 0x0800;
    var dosZeit = (jetzt.getHours() << 11) | (jetzt.getMinutes() << 5) | Math.floor(jetzt.getSeconds() / 2);
    var dosTag = ((jetzt.getFullYear() - 1980) << 9) | ((jetzt.getMonth() + 1) << 5) | jetzt.getDate();
    dateien.forEach(function (d) {
      var name = new TextEncoder().encode(d.name), crc = crc32(d.bytes), len = d.bytes.length;
      var kopf = [].concat(u32(0x04034b50), u16(20), u16(UTF8), u16(0), u16(dosZeit), u16(dosTag), u32(crc), u32(len), u32(len), u16(name.length), u16(0));
      teile.push(new Uint8Array(kopf), name, d.bytes);
      zentral.push({ name: name, crc: crc, len: len, versatz: versatz });
      versatz += kopf.length + name.length + len;
    });
    var zStart = versatz, zBytes = [];
    zentral.forEach(function (z) {
      var kopf = [].concat(u32(0x02014b50), u16(20), u16(20), u16(UTF8), u16(0), u16(dosZeit), u16(dosTag), u32(z.crc), u32(z.len), u32(z.len),
                          u16(z.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(z.versatz));
      zBytes.push(new Uint8Array(kopf), z.name);
      versatz += kopf.length + z.name.length;
    });
    var ende = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(zentral.length), u16(zentral.length), u32(versatz - zStart), u32(zStart), u16(0)));
    return new Blob(teile.concat(zBytes, [ende]), { type: "application/zip" });
  }
  // Was die App ueber jemanden speichert (1.60). Eine Liste fuer die
  // Uebersicht und fuer den Export: bis 1.55 hatte der Export eine eigene,
  // und Rechnungen und Wohnort fehlten darin. Wer eine Tabelle mit user_id
  // anlegt, traegt sie hier ein (test_meine_daten prueft es).
  // [Tabelle, Name, wer es sieht, wie lange, Reihenfolge]
  var DU = "nur du", ALLE = "alle Mitglieder", DAUER = "bis du es löschst", KONTO = "bis du dein Konto löschst";
  var MEINE_DATEN = [
    ["einsaetze", "Spiele in der Abrechnung", DU, DAUER, "id"],
    ["rechnungen", "Rechnungen", DU, DAUER, "id"],
    ["spielnotizen", "Notizen", DU, DAUER, "id"],
    ["spiel_dokumente", "Scans an Spielen", "du, das Gespann und der Betreiber", DAUER, "id"],
    ["spiel_marken", "Markierte Spiele", DU, DAUER, "kennung"],
    ["spielkommentare", "Nachrichten im Gespann", "du und das Gespann", DAUER, "id"],
    ["spiel_gesehen", "„Gesehen“-Vermerke", "du und das Gespann", "30 Tage", "kennung"],
    ["spiel_status", "„Unterwegs“ und „Bin da“", "du, das Gespann und der Betreiber", KONTO, "kennung"],
    ["sperren", "Verfügbarkeit", ALLE, DAUER, "id"],
    ["gesuche", "Tauschgesuche", ALLE, DAUER, "id"],
    ["angebote", "Tauschangebote", ALLE, DAUER, "id"],
    ["mitfahrten", "Mitfahrten", ALLE, DAUER, "id"],
    ["mitfahrt_zusagen", "Zusagen zu Mitfahrten", ALLE, DAUER, "id"],
    ["termin_antworten", "Antworten auf Termine", ALLE, KONTO, "id"],
    ["wohnorte", "Geteilter Wohnort", ALLE, DAUER, "user_id"],
    ["kontakte", "Freigegebene Handynummer", ALLE, DAUER, "user_id"],
    ["hallen_notizen", "Hinweise zu Hallen", ALLE, DAUER, "id"],
    ["hallen_bestaetigt", "„Stimmt noch“ an Hinweisen", ALLE, DAUER, "hinweis"],
    ["hallen_bewertung", "Bewertungen von Hallen", ALLE, DAUER, "halle"],
    ["abzeichen_vitrine", "Vitrine", ALLE, DAUER, "user_id"],
    ["abzeichen_verdient", "Verdiente Abzeichen", DU, KONTO, "user_id"],
    ["spiel_meldungen", "Gemeldete Ausfälle", "du, Betreiber und Obmann", "bis sie erledigt sind", "id"],
    ["rueckmeldungen", "Gemeldete Probleme", "du und der Betreiber", "bis der Betreiber sie löscht", "id"],
    ["abo", "Beitrag", "du und der Betreiber", KONTO, "user_id"],
    ["push_abos", "Geräte mit Push", "du, der Betreiber nur die App-Version", "bis du Push ausschaltest", "id"],
    ["push_verlauf", "Letzte Mitteilungen", DU, "14 Tage", "id"],
    ["papierkorb", "Papierkorb", DU, "30 Tage", "id"]
  ];
  function meineTabellen() { return MEINE_DATEN.filter(function (t) { return t[0] !== "papierkorb" || fn("papierkorb"); }); }
  function exportTabellen() {
    return meineTabellen().map(function (t) { return [t[0], "user_id", t[4]]; }).concat(portalTabellen());
  }
  function eigeneZeilen(t, uid) {
    return alleSeiten(function () {
      var q = sb.from(t[0]).select("*").eq(t[1], uid);
      return t[2] ? q.order(t[2]) : q;
    });
  }
  function zahlPunkt(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, "."); }
  function meineDatenRendern(box) {
    var uid = session.user.id, liste = meineTabellen();
    box.appendChild(skelett(2));
    Promise.all(liste.map(function (t) {
      return Promise.resolve(sb.from(t[0]).select("*", { count: "exact", head: true }).eq("user_id", uid)).then(function (r) {
        return r.error ? (tabelleFehlt(r.error) ? 0 : null) : r.count != null ? r.count : (r.data || []).length;
      }, function () { return null; });
    })).then(function (n) {
      leeren(box);
      function zeile(name, rechts, unter) {
        return h("div", { class: "konto-zeile daten-zeile" }, [h("span", {}, [h("b", { text: name }), h("small", { text: unter })]), h("span", { class: "falt-wert", text: rechts })]);
      }
      box.appendChild(h("p", { class: "meta" }, ["Das speichert die App über dich, wer es sieht und wie lange. Am Stück löschst du es mit „Konto löschen“.", ctx.betaMarke("meinedaten")]));
      box.appendChild(zeile("Profil", "", "Name, E-Mail, Anschrift, Einstellungen · sehen: du und der Betreiber · " + KONTO));
      liste.forEach(function (t, i) {
        if (n[i] !== 0) box.appendChild(zeile(t[1], n[i] == null ? "?" : zahlPunkt(n[i]), (t[2] === DU ? "siehst " : "sehen: ") + t[2] + " · " + t[3]));
      });
      box.appendChild(zeile("Einteilungen", "", "kommen von esrw.de, auch ohne Konto · bleiben über alle Saisons"));
      box.appendChild(zeile("Statistik", "", "aus den Einteilungen gerechnet · sehen: du, Betreiber und Obmann"));
      var leer = liste.filter(function (t, i) { return n[i] === 0; }).map(function (t) { return t[1]; });
      if (leer.length) box.appendChild(h("p", { class: "meta", text: "Nichts gespeichert: " + leer.join(", ") + "." }));
      if (n.some(function (x) { return x == null; })) box.appendChild(h("p", { class: "achtung", text: "Wo ein Fragezeichen steht, ließ sich gerade nicht zählen." }));
      box.appendChild(h("p", { class: "meta", text: "„Alle Mitglieder“ sind die, die der Betreiber freigeschaltet hat. Wer die Datenbank verwaltet, kommt technisch an alles heran. "
        + "Stürzt die App ab, meldet sie dem Betreiber den Fehler mit deinem Kürzel. "
        + "Dazu gibt es verschlüsselte Sicherungen: die täglichen 35 Tage, die vom Monatsersten zwei Jahre, Dateien 90 Tage. So lange steht Gelöschtes dort noch." }));
    });
  }

  // ---- Papierkorb (1.60, Beta, v94). Erst hinein, dann loeschen: scheitert
  // das Hineinlegen, wird nichts geloescht. Ohne die Tabelle (v94 fehlt)
  // oder mit abgeschalteter Funktion geht alles wie bisher.
  // Liefert null (nicht loeschen) oder { drin, zurueck() }.
  var KORB_TAGE = 30;
  function korbSatz() { return fn("papierkorb") ? "\n\nBis zu " + KORB_TAGE + " Tage danach kannst du sie zurückholen: Einstellungen → Daten → Papierkorb." : ""; }
  function wegwerfen(art, titel, zeile, dateien) {
    var ohne = { drin: false, zurueck: function () {} };
    if (!fn("papierkorb")) return Promise.resolve(ohne);
    return Promise.resolve(sb.from("papierkorb").insert({ user_id: session.user.id, art: art, titel: String(titel).slice(0, 200), zeile: zeile, dateien: dateien || [], geloescht_am: new Date().toISOString() }).select()).then(function (r) {
      if (r.error && tabelleFehlt(r.error)) { spalteFehlt("papierkorb", 94, "Papierkorb"); return ohne; }
      // Vor v105 kennt die Datenbank Hallenhinweise im Papierkorb nicht
      if (r.error && art === "hinweis" && r.error.code === "23514") { spalteFehlt("papierkorb.hinweis", 105, "Hallenhinweise im Papierkorb"); return ohne; }
      if (r.error) throw r.error;
      var id = r.data && r.data[0] && r.data[0].id;
      return { drin: true, zurueck: function () { if (id) speichern(sb.from("papierkorb").delete().eq("id", id)); } };
    }).catch(function (e) { meldung("Nicht gelöscht, der Papierkorb ist nicht erreichbar: " + fehlerText(e), "warn"); return null; });
  }
  // Rechnen ohne DOM - im Abrechnungstest. Ist die Nummer inzwischen wieder
  // vergeben, bekommt die Rechnung die naechste hinter der letzten.
  function rueckNummer(nummer, liste) {
    var t = nummerTeile(nummer);
    if (!t || !(liste || []).some(function (x) { return String(x.nummer) === String(nummer); })) return nummer;
    var max = t.zahl;
    liste.forEach(function (x) { var u = nummerTeile(x.nummer); if (u && u.praefix === t.praefix && u.zahl > max) max = u.zahl; });
    return t.praefix + String(max + 1).padStart(t.breite, "0");
  }
  function kopieVon(o) { var k = {}; Object.keys(o || {}).forEach(function (x) { k[x] = o[x]; }); return k; }
  // Je Art: zuruecklegen. Liefert den Satz fuer die Meldung, wirft sonst
  // Eigener Satz: fehlerText() deutet "gibt es schon" als doppeltes Konto
  function korbFehler(text) { var e = new Error(text); e.eigen = text; return e; }
  function ausDemKorb(z) {
    var d = z.zeile || {}, uid = session.user.id;
    function ok(r) { if (r && r.error) throw r.error; return r; }
    function einsatz(spalten) { return Promise.resolve(sb.from("einsaetze").select(spalten).eq("user_id", uid).eq("kennung", d.kennung).maybeSingle()).then(ok); }
    if (z.art === "notiz") return Promise.resolve(sb.from("spielnotizen").select("text").eq("user_id", uid).eq("kennung", d.kennung).maybeSingle()).then(ok).then(function (r) {
      // Steht dort schon eine neue, kommt die alte dahinter
      var da = r.data && r.data.text, text = da && da !== d.text ? da + "\n\n" + d.text : d.text;
      return Promise.resolve(sb.from("spielnotizen").upsert({ user_id: uid, kennung: d.kennung, beginn: d.beginn, liga: d.liga, paarung: d.paarung, halle: d.halle, text: text }, { onConflict: "user_id,kennung" }).select()).then(ok).then(function (r2) {
        cache.notizen[d.kennung] = (r2.data && r2.data[0]) || { kennung: d.kennung, beginn: d.beginn, paarung: d.paarung, text: text };
        return da && da !== d.text ? "Notiz ist zurück, hinter deiner neuen ✓" : "Notiz ist zurück ✓";
      });
    });
    if (z.art === "hinweis") return Promise.resolve(sb.from("hallen_notizen").insert(d)).then(ok).then(function () { delete cache.geladen["h|" + d.halle]; return "Hinweis ist zurück ✓"; });
    if (z.art === "dokument") return Promise.resolve(sb.from("spiel_dokumente").insert(d)).then(ok).then(function () { return "Scan ist zurück ✓"; });
    if (z.art === "beleg") return einsatz("belege").then(function (r) {
      if (!r.data) throw korbFehler("Das Spiel steht nicht mehr in deiner Abrechnung. Hol erst das Spiel zurück.");
      var b = (r.data.belege || []).filter(function (p) { return p !== d.pfad; }).concat([d.pfad]);
      return Promise.resolve(sb.from("einsaetze").update({ belege: b }).eq("user_id", uid).eq("kennung", d.kennung)).then(ok).then(function () {
        if (einsaetze && einsaetze[d.kennung]) einsaetze[d.kennung].belege = b;
        return "Beleg ist zurück ✓";
      });
    });
    if (z.art === "spiel") return einsatz("id").then(function (r) {
      if (r.data) throw korbFehler("Zu diesem Spiel gibt es schon wieder einen Eintrag.");
      return Promise.resolve(sb.from("einsaetze").insert(d)).then(ok).then(function () {
        if (einsaetze) einsaetze[d.kennung] = d;
        return "Spiel ist zurück ✓";
      });
    });
    // Rechnung: frisch geladen, die Liste kann alt sein
    rechnungenVergessen();
    return rechnungenLaden().then(function (liste) {
      if (!liste || liste.fehler) throw korbFehler("Deine Rechnungen sind gerade nicht erreichbar.");
      var schon = rechnungEntfallen(d) ? null : liste.filter(function (x) {
        return !rechnungEntfallen(x) && (x.kennungen || []).some(function (k) { return (d.kennungen || []).indexOf(k) >= 0; }); })[0];
      if (schon) throw korbFehler("Zu dem Spiel gibt es schon die Rechnung " + schon.nummer + ". Lösch erst die.");
      var neu = kopieVon(d);
      neu.nummer = rueckNummer(d.nummer, liste);
      return Promise.resolve(sb.from("rechnungen").insert(neu)).then(ok).then(function () {
        if (d.gezahlt_am) bezahltMarken((d.kennungen || []).map(function (k) { return { kennung: k, bezahlt: new Date(d.gezahlt_am).toISOString() }; }));
        rechnungenVergessen(); rechnungsstandLaden();
        // Der Zaehler zeigt auf die naechste freie Nummer, nie auf diese
        var stamm = kopieVon(rechnungDaten()), t = nummerTeile(neu.nummer), v = nummerTeile(nummerVorschlag({})), zaehler = parseInt(stamm.nummer, 10);
        if (t && v && v.praefix === t.praefix && zaehler > 0 && zaehler <= t.zahl) { stamm.nummer = t.zahl + 1; rechnungDatenSpeichern(stamm); }
        return neu.nummer === d.nummer ? "Rechnung " + d.nummer + " ist zurück ✓" : "Rechnung ist zurück und heißt jetzt " + neu.nummer + ", lade ihr PDF neu.";
      });
    });
  }
  function papierkorbRendern(zeile) {
    var box = zeile.querySelector(".falt-inhalt");
    alleSeiten(function () { return sb.from("papierkorb").select("*").eq("user_id", session.user.id).order("geloescht_am", { ascending: false }); }).then(function (r) {
      leeren(box);
      if (r.error) {
        var fehlt = tabelleFehlt(r.error);
        if (fehlt) spalteFehlt("papierkorb", 94, "Papierkorb");
        box.appendChild(h("p", { class: "achtung", text: fehlt ? "Tabelle papierkorb fehlt, schema.sql (v94) ausführen. Bis dahin löscht die App sofort." : fehlerText(r.error) })); return;
      }
      var liste = r.data || [];
      zeile._wert.textContent = liste.length ? String(liste.length) : "leer";
      box.appendChild(h("p", { class: "meta" }, ["Gelöschte Rechnungen, Notizen, Belege, Scans, Hallenhinweise und eigene Spiele liegen hier " + KORB_TAGE + " Tage. Danach sind sie endgültig weg.", ctx.betaMarke("papierkorb")]));
      liste.forEach(function (z) {
        var rest = Math.max(0, KORB_TAGE - Math.floor((Date.now() - new Date(z.geloescht_am).getTime()) / 86400000));
        var zurueck = h("button", { type: "button", class: "anfrage", text: "Zurückholen", "aria-label": z.titel + " zurückholen", onclick: function () {
          zurueck.disabled = true;
          ausDemKorb(z).then(function (satz) {
            return speichern(sb.from("papierkorb").delete().eq("id", z.id)).then(function () { kurzMeldung(satz, "gut"); papierkorbRendern(zeile); });
          }).catch(function (e) { zurueck.disabled = false; meldung("Nicht zurückgeholt: " + (e.eigen || fehlerText(e)), "warn"); });
        } });
        var weg = h("button", { type: "button", class: "textknopf", text: "Endgültig löschen", "aria-label": z.titel + " endgültig löschen", onclick: function weiter() {
          if (!gefragt(weiter, this, arguments)("„" + z.titel + "“ endgültig löschen?\n\nDas lässt sich nicht rückgängig machen.")) return;
          korbDateienWeg(z).then(function () { return speichern(sb.from("papierkorb").delete().eq("id", z.id)); }).then(function (r2) {
            if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
            kurzMeldung("Endgültig gelöscht.", "gut"); papierkorbRendern(zeile);
          });
        } });
        box.appendChild(h("div", { class: "konto-zeile" }, [h("b", { text: z.titel }),
          h("small", { text: "gelöscht am " + new Date(z.geloescht_am).toLocaleDateString("de-DE") + " · " + (rest === 0 ? "geht heute" : rest === 1 ? "noch ein Tag" : "noch " + rest + " Tage") }),
          h("div", { class: "zweit-klein" }, [zurueck, weg])]));
      });
    }).catch(function (e) { leeren(box); box.appendChild(h("p", { class: "achtung", text: fehlerText(e) })); });
  }
  // Nur Dateien, an denen nichts mehr haengt: nach einem halben Zurueckholen
  // steht derselbe Pfad wieder am Spiel
  function korbDateienWeg(z) {
    return Promise.all((z.dateien || []).map(function (d) {
      var i = d.indexOf("/"), ablage = d.slice(0, i), pfad = d.slice(i + 1);
      var frage = ablage === "belege" ? sb.from("einsaetze").select("id").eq("user_id", session.user.id).contains("belege", [pfad]) : sb.from("spiel_dokumente").select("id").eq("pfad", pfad);
      return Promise.resolve(frage).then(function (r) { return r.error || (r.data || []).length ? null : sb.storage.from(ablage).remove([pfad]); });
    })).catch(function () {});
  }
  function datenExportZip() {
    var uid = session.user.id;
    kurzMeldung("Sammle deine Daten …", "");
    var tabellen = exportTabellen();
    var aus = { exportiert: new Date().toISOString(), email: session.user.email, profil: profil };
    var dateien = [], fehlerTab = [], belegFehler = 0;
    function text(name, inhalt) { dateien.push({ name: name, bytes: new TextEncoder().encode(inhalt) }); }
    return Promise.all(tabellen.map(function (t) {
      return eigeneZeilen(t, uid).then(function (r) {
        // Gibt es die Tabelle noch nicht, fehlt auch nichts
        if (r.error && !tabelleFehlt(r.error)) fehlerTab.push(t[0]);
        aus[t[0]] = r.error ? { fehler: r.error.message } : r.data;
      }).catch(function (e) { fehlerTab.push(t[0]); aus[t[0]] = { fehler: fehlerText(e) }; });
    })).then(function () {
      text("daten.json", JSON.stringify(aus, null, 2));
      // Abrechnung als CSV (alle Saisons)
      var alle = alleSpiele();
      var zeilen = [["Datum", "Uhrzeit", "Saison", "Liga", "Begegnung", "Halle", "Rolle", "km", "Fahrtkosten", "Verpflegung", "Auslagen", "Vergütung", "Netto", "Notiz"]];
      alle.slice().reverse().forEach(function (sp) {
        var e = einsaetze[sp.kennung]; if (!e) return;
        var d = new Date(sp.beginn), b = betragFuer(sp, e);
        var dez = function (n) { return n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","); };
        zeilen.push([d.toLocaleDateString("de-DE"), uhr(d), sp.saison || "", sp.liga || "", sp.paarung || "", sp.halle || "", sp.rolle || "",
                     dez(e.km), dez(fahrtkosten(e)), dez(e.verpflegung), dez(e.auslagen), dez(b.betrag),
                     dez(b.betrag != null ? nettoSpiel(sp, e) : null), e.notiz || ""]);
      });
      text("abrechnung.csv", "\ufeff" + zeilen.map(function (z) { return z.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n"));
      // Notizen als lesbare Textdatei
      var notizen = (aus.spielnotizen || []).map(function (n) { return (n.kennung || "").split("|")[0].slice(0, 16).replace("T", " ") + ", " + (n.kennung || "").split("|")[1] + "\n" + (n.text || "") + "\n"; }).join("\n");
      if (notizen) text("notizen.txt", notizen);
      // Belege herunterladen (signierte Links, nacheinander)
      var belege = [];
      (aus.einsaetze || []).forEach(function (e) { (e.belege || []).forEach(function (pfad) { belege.push(pfad); }); });
      if (!belege.length) return;
      kurzMeldung("Lade " + belege.length + (belege.length === 1 ? " Beleg" : " Belege") + " …", "");
      return belege.reduce(function (p, pfad) {
        return p.then(function () {
          return sb.storage.from("belege").createSignedUrl(pfad, 300).then(function (r) {
            if (!r.data || !r.data.signedUrl) { belegFehler++; return; }
            return fetch(r.data.signedUrl).then(function (a) {
              // Ohne diese Pruefung landete der Fehlertext des Speichers als
              // Belegdatei im Archiv - ein PDF, das keines ist
              if (!a.ok) return null;
              return a.arrayBuffer();
            }).then(function (buf) {
              if (!buf) { belegFehler++; return; }
              // Ordner mit in den Namen, sonst ueberschreiben sich gleichnamige Belege
              dateien.push({ name: "belege/" + pfad.split("/").slice(-2).join("_"), bytes: new Uint8Array(buf) });
            });
          }).catch(function () { belegFehler++; });
        });
      }, Promise.resolve());
    }).then(function () {
      var blob = zipBauen(dateien);
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "einteilungen_" + (profil.slug || "konto") + "_" + new Date().toISOString().slice(0, 10) + ".zip";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      kurzMeldung("Export fertig ✓ (" + dateien.length + " Dateien)", "gut");
      // Ein unvollstaendiger Export sah fertig aus - wer ihn als Sicherung
      // nimmt, merkt das Fehlen erst, wenn er die Daten braucht
      var luecken = [];
      if (fehlerTab.length) luecken.push(fehlerTab.length + (fehlerTab.length === 1 ? " Bereich" : " Bereiche") + " nicht gelesen (" + fehlerTab.join(", ") + ")");
      if (belegFehler) luecken.push(belegFehler + (belegFehler === 1 ? " Beleg" : " Belege") + " nicht geladen");
      if (luecken.length) meldung("Der Export ist unvollständig: " + luecken.join(", ") + ".", "warn");
    }).catch(function (e) { meldung("Export fehlgeschlagen: " + fehlerText(e), "warn"); });
  }

  function datenExport() {
    var uid = session.user.id;
    var tabellen = exportTabellen();
    var aus = { exportiert: new Date().toISOString(), email: session.user.email, profil: profil };
    Promise.all(tabellen.map(function (t) {
      return eigeneZeilen(t, uid).then(function (r) { aus[t[0]] = r.error ? { fehler: r.error.message } : r.data; });
    })).then(function () {
      var blob = new Blob([JSON.stringify(aus, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "einteilungen_daten_" + (profil.slug || "konto") + ".json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
  }

  // Vor dem Konto: danach darf niemand mehr an die Dateien. Die Datenbank
  // (v93) nimmt nur die Eintraege der Ablage mit, die Dateien selbst gibt
  // Supabase erst ueber diesen Weg frei. Scheitert er, geht es trotzdem weiter
  function eigeneDateienWeg() {
    var uid = session.user.id;
    function pfade(tabelle, spalte) {
      return Promise.resolve(sb.from(tabelle).select(spalte).eq("user_id", uid)).then(function (r) {
        return [].concat.apply([], ((r && r.data) || []).map(function (z) { return z[spalte] || []; })); }, function () { return []; });
    }
    var korb = pfade("papierkorb", "dateien");
    return Promise.all([["belege", "einsaetze", "belege"], ["dokumente", "spiel_dokumente", "pfad"], ["rueckmeldungen", "rueckmeldungen", "bild_pfad"]].map(function (x) {
      return Promise.all([pfade(x[1], x[2]), korb]).then(function (pk) {
        return pk[0].concat(pk[1].filter(function (d) { return d.indexOf(x[0] + "/") === 0; }).map(function (d) { return d.slice(x[0].length + 1); }));
      }).then(function (p) { return p.length ? sb.storage.from(x[0]).remove(p) : null; }).catch(function () {});
    }));
  }

  function kontoLoeschen() {
    eingabeBlatt({ titel: "Konto endgültig löschen?", art: "gefahr", ja: "Löschen",
      text: "Abrechnung, Belege, Scans, Notizen und Push-Abos sind danach weg, auch für dich. Zum Bestätigen LÖSCHEN eingeben.",
      eingabe: { platzhalter: "LÖSCHEN", pruefen: function (v) { return v.trim() === "LÖSCHEN"; } } }, "Zum Bestätigen LÖSCHEN eingeben:").then(function (eingabe) {
    if (!eingabe || eingabe.trim() !== "LÖSCHEN") return;
    eigeneDateienWeg().then(function () { return sb.rpc("konto_loeschen"); }).then(function (r) {
      if (r.error) { meldung("Löschen fehlgeschlagen: " + fehlerText(r.error), "warn"); return; }
      session = null; profil = null; profilVersprechen = null; einsaetze = {};
      geraetLeeren(true);
      try { sb.auth.signOut(); } catch (e) {}
      meldung("Konto gelöscht.", "gut");
      if (wurzel) zeigeAnmeldung();
    });
    });
  }

  // ---- Ankuendigungen (Admin schreibt, alle lesen; "gelesen" bleibt im Geraet)

  function gelesenLesen() { try { return JSON.parse(localStorage.getItem("mg_gelesen") || "{}"); } catch (e) { return {}; } }
  function gelesenMerken(ids) {
    var g = gelesenLesen(); ids.forEach(function (id) { g[id] = 1; });
    try { localStorage.setItem("mg_gelesen", JSON.stringify(g)); } catch (e) {}
  }

  function infoGilt(a, heute) { return (!a.bis || a.bis >= heute) && (!a.termin || a.termin >= heute || !!a.bis); }
  function zeigeInfo() {
    leeren(inhalt);
    inhalt.appendChild(skelett(2));
    var heute = isoTag(new Date());
    sb.from("ankuendigungen").select("*").order("angelegt", { ascending: false }).then(function (r) {
      if (reiter !== "info") return;
      if (r.error) throw r.error;
      var alle = (r.data || []).filter(function (a) { return infoGilt(a, heute); });
      var gelesen = gelesenLesen();
      leeren(inhalt);
      if (darf("ankuendigungen")) inhalt.appendChild(ankuendigungFormular());
      if (!alle.length) inhalt.appendChild(leerBild("i-info", ["Keine Ankündigungen."]));
      var terminIds = alle.filter(function (a) { return a.termin && a.termin >= heute; }).map(function (a) { return a.id; });
      var antwortenVersprechen = terminIds.length && frei() ? sb.from("termin_antworten").select("ankuendigung_id,user_id,name,antwort").in("ankuendigung_id", terminIds).then(function (r2) { return r2.data || []; }).catch(function () { return []; }) : Promise.resolve([]);
      function antwortZeile(a, antworten) {
        var meine = antworten.filter(function (x) { return x.ankuendigung_id === a.id && x.user_id === session.user.id; })[0];
        var ja = antworten.filter(function (x) { return x.ankuendigung_id === a.id && x.antwort === "ja"; }), nein = antworten.filter(function (x) { return x.ankuendigung_id === a.id && x.antwort === "nein"; });
        var zeile = h("div", { class: "termin-antwort" });
        function setze(antwort) {
          sb.from("termin_antworten").upsert({ ankuendigung_id: a.id, user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug, antwort: antwort, geaendert: new Date().toISOString() }, { onConflict: "ankuendigung_id,user_id" })
            .then(function (r3) { if (r3.error) { meldung(fehlerText(r3.error) + (/termin_antworten/.test(r3.error.message || "") ? ", schema.sql (v13) ausführen." : ""), "warn"); return; } kurzMeldung(antwort === "ja" ? "Zugesagt ✓" : "Abgesagt.", "gut"); zeigeInfo(); });
        }
        zeile.appendChild(h("button", { type: "button", class: "anfrage" + (meine && meine.antwort === "ja" ? " aktiv" : ""), text: "Ich komme", onclick: function () { setze("ja"); } }));
        zeile.appendChild(h("button", { type: "button", class: "anfrage" + (meine && meine.antwort === "nein" ? " aktiv" : ""), text: "Komme nicht", onclick: function () { setze("nein"); } }));
        zeile.appendChild(h("span", { class: "meta", text: ja.length + (ja.length === 1 ? " kommt" : " kommen") + (nein.length ? " · " + nein.length + " nicht" : "") }));
        if (darf("ankuendigungen") && (ja.length || nein.length)) {
          var det = h("details", { class: "tausch", style: "width:100%;margin-top:4px" }, [h("summary", { text: "Wer hat geantwortet?" })]);
          if (ja.length) det.appendChild(h("div", { class: "meta", text: "Kommen: " + ja.map(function (x) { return x.name; }).sort().join(", ") }));
          if (nein.length) det.appendChild(h("div", { class: "meta", text: "Kommen nicht: " + nein.map(function (x) { return x.name; }).sort().join(", ") }));
          zeile.appendChild(det);
        }
        return zeile;
      }
      antwortenVersprechen.then(function (antworten) {
      alle.forEach(function (a) {
        var d = new Date(a.angelegt);
        var karte = h("div", { class: "spiel karte" + (a.wichtig ? " neu" : "") }, [
          h("div", { class: "kopfzeile" }, [
            h("span", { class: "datum" }, [datum(d) + " · " + a.name, gelesen[a.id] ? null : h("span", { class: "status aus", style: "margin-left:6px", text: "neu" })]),
            a.wichtig ? h("span", { class: "rolle HSR", text: "wichtig" }) : null
          ]),
          h("div", { class: "paarung", text: (a.termin ? a.termin.split("-").reverse().join(".") + " · " : "") + a.titel }),
          a.an_slugs && a.an_slugs.length ? h("div", { class: "meta", text: "Nur an: " + (a.an_slugs.length > 3 ? a.an_slugs.length + " Kollegen" : a.an_slugs.map(function (sl) { var p = ctx.personMit(sl); return p ? p.name : sl; }).join(", ")) }) : null,
          h("div", { style: "white-space:pre-wrap; margin-top:4px", text: a.text }),
          a.bis ? h("div", { class: "meta", text: "gilt bis " + a.bis.split("-").reverse().join(".") }) : null,
          a.termin && a.termin >= heute && frei() ? antwortZeile(a, antworten) : null,
          darf("ankuendigungen") ? h("div", { class: "zweit" }, [
            h("button", { type: "button", text: "Löschen", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)("Ankündigung löschen?")) return;
              sb.from("ankuendigungen").delete().eq("id", a.id).then(function (r) { if (ging(r)) zeigeInfo(); });
            } }),
            a.push && !a.push_gesendet ? h("span", { class: "meta", style: "align-self:center", text: "Push geht beim nächsten Lauf raus (bis 30 Min.)" }) : null
          ]) : null
        ]);
        inhalt.appendChild(karte);
      });
      });
      gelesenMerken(alle.map(function (a) { return a.id; }));
      zaehler();   // meldet die Zahl an die Leiste unten
    }).catch(function (e) { if (reiter === "info") nichtGeladen(inhalt, "Die Ankündigungen ließen sich gerade nicht laden.", e, zeigeInfo); });
  }

  function ankuendigungFormular() {
    var titel = h("input", { type: "text", placeholder: "Überschrift", maxlength: "120" });
    var text = h("textarea", { rows: "4", placeholder: "Text: Lehrgang, Regeltest, Sitzung, Hinweise …", maxlength: "4000" });
    var titelWeg = entwurfFeld(titel, "ank|titel"), textWeg = entwurfFeld(text, "ank|text");
    var bis = h("input", { type: "date" });
    var termin = h("input", { type: "date" });
    var wichtig = h("input", { type: "checkbox" });
    var push = h("input", { type: "checkbox" });
    // Empfaenger: alle, ein Kollege oder eine Liga-Gruppe (alle, die dort eingeteilt sind)
    var gruppen = {}; (ctx.daten.spiele || []).forEach(function (s) { var g = (s.liga || "").toUpperCase().match(/^U\s?(\d+)/) ? "U" + (s.liga || "").toUpperCase().match(/^U\s?(\d+)/)[1] : (s.liga || "").split(/[\s:]+/)[0]; if (!g) return; (s.besetzung || []).forEach(function (b) { if (b.slug) (gruppen[g] = gruppen[g] || {})[b.slug] = 1; }); });
    var anWahl = h("select", { class: "mg-select" }, [h("option", { value: "", text: "An: alle Mitglieder" })]
      .concat(Object.keys(gruppen).sort().map(function (g) { return h("option", { value: "liga:" + g, text: "Liga-Gruppe " + g + " (" + Object.keys(gruppen[g]).length + ")" }); }))
      .concat(ctx.daten.personen.map(function (p) { return h("option", { value: "slug:" + p.slug, text: p.name }); })));
    function empfaenger() {
      var v = anWahl.value; if (!v) return null;
      if (v.indexOf("liga:") === 0) return Object.keys(gruppen[v.slice(5)] || {});
      return [v.slice(5)];
    }
    var knopf = h("button", { type: "button", class: "mg-haupt", text: "Veröffentlichen", onclick: function () {
      if (!titel.value.trim() || !text.value.trim()) { meldung("Überschrift und Text bitte ausfüllen.", "warn"); return; }
      knopf.disabled = true;
      var an = empfaenger();
      sb.from("ankuendigungen").insert(Object.assign({ user_id: session.user.id, name: profil.name || profil.slug, titel: titel.value.trim(), text: text.value.trim(),
                                          wichtig: wichtig.checked, push: push.checked, bis: bis.value || null, termin: termin.value || null }, an ? { an_slugs: an } : {}))
        .then(function (r) {
          knopf.disabled = false;
          if (r.error) { meldung(fehlerText(r.error) + (/an_slugs/.test(r.error.message || "") ? ", schema.sql (v17) ausführen." : ""), "warn"); return; }
          titelWeg(); textWeg();
          kurzMeldung("Veröffentlicht ✓" + (push.checked ? " Der Push geht beim nächsten Lauf raus, in bis zu 30 Minuten." : ""), "gut"); zeigeInfo();
        });
    } });
    return h("details", { class: "karte", style: "padding:0 14px; margin-bottom:12px" }, [
      h("summary", { style: "padding:12px 0; font-weight:800; cursor:pointer", text: "Neue Ankündigung" }),
      h("div", { class: "mg-form", style: "padding-bottom:12px" }, [
        anWahl, titel, text,
        h("div", { class: "mg-felder" }, [h("label", {}, ["Termin (optional)", termin]), h("label", {}, ["gilt bis (optional)", bis])]),
        h("p", { class: "meta", style: "margin:0", text: "Mit Termin erscheint die Ankündigung auf der Startseite unter „Nächste Termine“, und alle mit Push bekommen am Vortag eine Erinnerung." }),
        h("div", { class: "mg-schalter" }, [
          h("label", { class: "mg-check" }, [wichtig, " wichtig (hervorgehoben)"]),
          h("label", { class: "mg-check" }, [push, " zusätzlich als Push aufs Handy"]),
          h("p", { class: "meta", style: "margin:4px 0 0", text: "Der Push geht an alle Empfänger oben, die Push eingeschaltet haben. "
            + "Verschickt wird er beim nächsten Lauf des Workflows, also in bis zu 30 Minuten. Für etwas, das sofort ankommen muss, ruf lieber an." })
        ]),
        knopf
      ])
    ]);
  }

  // ---- Fahrtenbuch (Druckansicht fuer das Finanzamt)

  function zeigeFahrtenbuch() {
    leeren(inhalt);
    var alle = alleSpiele().filter(function (sp) { var e = einsaetze[sp.kennung]; return e && e.km != null; });
    var jahre = [];
    alle.forEach(function (sp) { var j = new Date(sp.beginn).getFullYear(); if (jahre.indexOf(j) < 0) jahre.push(j); });
    jahre.sort().reverse();
    if (!jahre.length) jahre.push(new Date().getFullYear());
    var jahr = jahre[0];
    var wahl = h("select", { class: "mg-select", onchange: function (ev) { jahr = parseInt(ev.target.value, 10); rendern(); } },
      jahre.map(function (j) { return h("option", { value: String(j), text: "Steuerjahr " + j }); }));
    var box = h("div", { class: "fahrtenbuch" });
    var einfach = (profil.km_modell || "einfach") === "einfach";
    function rendern() {
      leeren(box);
      var liste = alle.filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr; }).sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      var summeKm = 0, summeGeld = 0;
      var tabelle = h("table", {}, [h("thead", {}, [h("tr", {}, [
        h("th", { text: "Datum" }), h("th", { text: "Von" }), h("th", { text: "Nach" }), h("th", { text: "Zweck" }),
        h("th", { class: "zahl", text: einfach ? "km einfach" : "km gefahren" }), h("th", { class: "zahl", text: "Betrag" })])])]);
      var tb = h("tbody");
      liste.forEach(function (sp) {
        var e = einsaetze[sp.kennung], dd = new Date(sp.beginn), kmWert = einfach ? Math.floor(e.km) : e.km * 2, geld = fahrtkosten(e);
        summeKm += kmWert; summeGeld += geld;
        var adresse = (ctx.daten.adressen && ctx.daten.adressen[sp.halle]) || "";
        tb.appendChild(h("tr", {}, [
          h("td", { text: dd.toLocaleDateString("de-DE") }),
          h("td", { text: profil.heimat || "Wohnung" }),
          h("td", { text: (sp.halle || "Halle") + (adresse ? ", " + adresse : "") }),
          h("td", { text: "Schiedsrichtereinsatz " + (sp.liga ? sp.liga + " " : "") + sp.paarung + " (" + (sp.rolle || "SR") + ")" }),
          h("td", { class: "zahl", text: String(Math.round(kmWert * 10) / 10).replace(".", ",") }),
          h("td", { class: "zahl", text: euro(geld) })
        ]));
      });
      tb.appendChild(h("tr", {}, [h("td", {}), h("td", {}), h("td", {}), h("td", {}, [h("b", { text: liste.length + " Fahrten" })]),
        h("td", { class: "zahl" }, [h("b", { text: String(Math.round(summeKm)) })]), h("td", { class: "zahl" }, [h("b", { text: euro(summeGeld) })])]));
      tabelle.appendChild(tb);
      box.appendChild(h("h3", { class: "abschnitt", text: "Fahrtenbuch " + jahr + " · " + (profil.name || "") }));
      box.appendChild(h("p", { class: "meta", text: (einfach ? "Entfernungspauschale: einfache Strecke, volle Kilometer, " + euro(profil.satz_einfach != null ? profil.satz_einfach : 0.38) + "/km."
        : "Reisekosten: gefahrene Kilometer (hin und zurück), " + euro(profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30) + "/km.") +
        " Strecken laut Routendienst (OSRM) bzw. eigener Eintrag. Erstellt " + new Date().toLocaleDateString("de-DE") + "." }));
      if (!liste.length) box.appendChild(h("p", { class: "leer", text: "Keine Fahrten mit km-Angabe in diesem Jahr." }));
      else box.appendChild(h("div", { style: "overflow-x:auto" }, [tabelle]));
    }
    rendern();
    inhalt.appendChild(h("div", { class: "mg-form" }, [wahl]));
    inhalt.appendChild(h("div", { class: "zweit fahrtenbuch" }, [
      h("button", { type: "button", class: "haupt", text: "Als PDF laden", title: "Mit einer kleinen Karte je Strecke",
        onclick: function () { fahrtenbuchPdf(alle, jahr, this); } }),
      h("button", { type: "button", text: "Drucken", onclick: function () {
        document.body.classList.add("druck-fahrtenbuch");
        var weg = function () { document.body.classList.remove("druck-fahrtenbuch"); window.removeEventListener("afterprint", weg); };
        window.addEventListener("afterprint", weg);
        window.print();
      } }),
      blattJetzt ? null : h("button", { type: "button", text: "Zurück zur Abrechnung", onclick: function () { zeigeReiter("abrechnung"); } })
    ]));
    inhalt.appendChild(h("div", { class: "karte fahrtenbuch", style: "padding:4px 14px 12px" }, [box]));
  }

  // ---- Fahrtenbuch als PDF mit Streckenkarten (Fassung 337)
  // Hinten je Ziel eine kleine Karte, nicht je Fahrt: dieselbe Strecke
  // zwanzigmal gezeichnet sagt nichts Neues, und Routendienst wie
  // Kachelserver sind ein Gemeingut. Sechs Karten kommen als ein Bild auf
  // eine Seite - blatt() kennt nur ein Bild je Seite.
  var KACHELN = "https://tile.openstreetmap.org/";
  function mercator(lat, lon, z) {
    var n = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180);
    s = Math.max(-0.9999, Math.min(0.9999, s));
    return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
  }
  // Ohne CORS-Freigabe kaeme das Bild zwar an, verdirbt aber die Leinwand
  // (toBlob scheitert). Mit crossOrigin faellt so eine Kachel sauber aus.
  function kachelBild(z, x, y) {
    return new Promise(function (ok) {
      var img = new Image(), fertig = false;
      function ende(v) { if (!fertig) { fertig = true; ok(v); } }
      setTimeout(function () { ende(null); }, 8000);
      img.crossOrigin = "anonymous";
      img.onload = function () { ende(img); };
      img.onerror = function () { ende(null); };
      img.src = KACHELN + z + "/" + x + "/" + y + ".png";
    });
  }
  // Zoomstufe so, dass die ganze Strecke mit Rand hineinpasst.
  function kartenRahmen(punkte, b, hh) {
    for (var z = 15; z > 3; z--) {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      punkte.forEach(function (p) {
        var q = mercator(p[0], p[1], z);
        if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0];
        if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1];
      });
      if (maxX - minX <= b - 70 && maxY - minY <= hh - 70) break;
    }
    return { z: z, ox: (minX + maxX) / 2 - b / 2, oy: (minY + maxY) / 2 - hh / 2 };
  }
  function streckeZeichnen(g, r, start, ziel, weg) {
    var punkte = weg && weg.length > 1 ? weg : [start, ziel];
    var k = kartenRahmen(punkte, r.b, r.h), n = Math.pow(2, k.z), laden = [];
    for (var tx = Math.floor(k.ox / 256); tx <= Math.floor((k.ox + r.b) / 256); tx++) {
      for (var ty = Math.floor(k.oy / 256); ty <= Math.floor((k.oy + r.h) / 256); ty++) {
        if (ty < 0 || ty >= n) continue;
        laden.push({ x: tx, y: ty, bild: kachelBild(k.z, ((tx % n) + n) % n, ty) });
      }
    }
    return Promise.all(laden.map(function (t) { return t.bild; })).then(function (bilder) {
      g.save();
      g.beginPath(); g.rect(r.x, r.y, r.b, r.h); g.clip();
      g.fillStyle = "#e9edf0"; g.fillRect(r.x, r.y, r.b, r.h);
      laden.forEach(function (t, i) {
        if (bilder[i]) g.drawImage(bilder[i], r.x + t.x * 256 - k.ox, r.y + t.y * 256 - k.oy, 256, 256);
      });
      function xy(p) { var q = mercator(p[0], p[1], k.z); return [r.x + q[0] - k.ox, r.y + q[1] - k.oy]; }
      g.lineJoin = "round"; g.lineCap = "round";
      [["rgba(255,255,255,.9)", 9], ["#1565c0", 5]].forEach(function (stil) {
        g.beginPath();
        punkte.forEach(function (p, i) { var q = xy(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
        g.strokeStyle = stil[0]; g.lineWidth = stil[1];
        if (!(weg && weg.length > 1)) g.setLineDash([14, 10]);
        g.stroke(); g.setLineDash([]);
      });
      [[start, "#2e7d32"], [ziel, "#c62828"]].forEach(function (m) {
        var q = xy(m[0]);
        g.beginPath(); g.arc(q[0], q[1], 11, 0, 2 * Math.PI);
        g.fillStyle = m[1]; g.fill(); g.lineWidth = 4; g.strokeStyle = "#fff"; g.stroke();
      });
      g.restore();
      g.strokeStyle = "#b0b8bf"; g.lineWidth = 2; g.strokeRect(r.x, r.y, r.b, r.h);
      return bilder.some(Boolean);
    });
  }
  function textKuerzen(g, s, platz) {
    s = String(s || "");
    if (g.measureText(s).width <= platz) return s;
    while (s.length > 1 && g.measureText(s + "…").width > platz) s = s.slice(0, -1);
    return s + "…";
  }
  function kartenSeite(ziele, titel, start, fortschritt) {
    var W = 1240, H = 1754, RAND = 70, LUECKE = 40, b = (W - 2 * RAND - LUECKE) / 2, kh = 390, zeile = 500;
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#111"; g.font = "bold 36px Helvetica, Arial, sans-serif"; g.fillText(titel, RAND, 110);
    var mitKacheln = false, luftlinie = false, kette = Promise.resolve();
    ziele.forEach(function (z, i) {
      var r = { x: RAND + (i % 2) * (b + LUECKE), y: 160 + Math.floor(i / 2) * zeile, b: b, h: kh };
      kette = kette.then(function () {
        fortschritt();
        if (!(z.weg && z.weg.length > 1)) luftlinie = true;
        return streckeZeichnen(g, r, start, z.punkt, z.weg);
      }).then(function (k) {
        if (k) mitKacheln = true;
        g.fillStyle = "#111"; g.font = "bold 24px Helvetica, Arial, sans-serif";
        g.fillText(textKuerzen(g, z.halle, b), r.x, r.y + kh + 36);
        g.fillStyle = "#555"; g.font = "20px Helvetica, Arial, sans-serif";
        g.fillText(textKuerzen(g, z.unter, b), r.x, r.y + kh + 66);
      });
    });
    return kette.then(function () {
      g.fillStyle = "#777"; g.font = "18px Helvetica, Arial, sans-serif";
      g.fillText((mitKacheln ? "Kartendaten © OpenStreetMap-Mitwirkende · " : "") + "Grün: Start, Rot: Halle" + mappeFuss()
        + (luftlinie ? " · gestrichelt: Luftlinie, keine Route bekommen" : ""), RAND, H - 60);
      return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.82); });
    }).then(function (blob) {
      if (!blob) throw new Error("Karte nicht gezeichnet");
      return blob.arrayBuffer();
    }).then(function (puffer) { return { jpeg: new Uint8Array(puffer), ganz: true }; });
  }
  // Mit "still" kommt das PDF zurueck, statt geladen zu werden (Jahresmappe);
  // "still" bekommt dabei den Fortschritt als Text
  function fahrtenbuchPdf(alle, jahr, knopf, still) {
    if (!still && ctx && ctx.nutzen) ctx.nutzen("fahrtenbuch");
    var liste = alle.filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr; })
      .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
    if (!liste.length && still) return Promise.resolve(null);
    if (!liste.length) { meldung("Keine Fahrten mit km-Angabe in " + jahr + ".", "warn"); return; }
    if (knopf && knopf.disabled) return;
    var alterText = knopf ? knopf.textContent : "";
    function zeigen(t) { if (knopf) knopf.textContent = t; else if (still) still(t); }
    if (knopf) knopf.disabled = true;
    var einfach = (profil.km_modell || "einfach") === "einfach";
    var name = (profil.rechnung && profil.rechnung.name) || profil.name || "";
    if (/,/.test(name)) name = name.split(",").slice(1).join(",").trim() + " " + name.split(",")[0].trim();
    var summeKm = 0, summeGeld = 0, jeHalle = {}, reihenfolge = [];
    var z = [
      { links: "Fahrtenbuch " + jahr, groesse: 18, fett: true },
      { links: name, grau: true },
      { links: (einfach ? "Entfernungspauschale: einfache Strecke, volle Kilometer, " + euro(profil.satz_einfach != null ? profil.satz_einfach : 0.38) + " je km."
        : "Reisekosten: gefahrene Kilometer hin und zurück, " + euro(profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30) + " je km.")
        + " Start jeweils: " + (profil.heimat || "Wohnung") + ".", groesse: 9, grau: true },
      { art: "linie" }
    ];
    liste.forEach(function (sp) {
      var e = einsaetze[sp.kennung], kmWert = einfach ? Math.floor(e.km) : e.km * 2, geld = fahrtkosten(e);
      summeKm += kmWert; summeGeld += geld;
      var adresse = (ctx.daten.adressen && ctx.daten.adressen[sp.halle]) || "";
      z.push({ links: new Date(sp.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
        + "   " + (sp.halle || "Halle") + (adresse ? ", " + adresse : ""),
        rechts: String(Math.round(kmWert * 10) / 10).replace(".", ",") + " km   " + euro(geld) });
      z.push({ links: "Schiedsrichtereinsatz " + (sp.liga ? sp.liga + " " : "") + (sp.paarung || "") + " (" + (sp.rolle || "SR") + ")"
        + (ctx.spielNr ? " · ID " + ctx.spielNr(sp.kennung) : ""), groesse: 8.5, grau: true });
      z.push({ art: "abstand", hoehe: 3 });
      var punkt = sp.halle && ctx.daten.hallen && ctx.daten.hallen[sp.halle];
      if (punkt) {
        if (!jeHalle[sp.halle]) { jeHalle[sp.halle] = { halle: sp.halle, punkt: punkt, km: e.km, n: 0 }; reihenfolge.push(sp.halle); }
        jeHalle[sp.halle].n++;
      }
    });
    z.push({ art: "linie" });
    z.push({ links: liste.length + (liste.length === 1 ? " Fahrt" : " Fahrten"), rechts: Math.round(summeKm) + " km   " + euro(summeGeld), fett: true, groesse: 12 });
    z.push({ art: "abstand", hoehe: 10 });
    z.push({ links: "Strecken laut Routendienst (OSRM) oder eigener Eintrag. Die Karten hinten zeigen je Halle den Weg vom Start.",
      groesse: 8.5, grau: true });
    if (fn("jahresmappe")) z.push({ links: MAPPE_LANG, groesse: 8.5, grau: true });
    var start = profil.heimat_lat != null ? [profil.heimat_lat, profil.heimat_lon] : null;
    var ziele = start ? reihenfolge.map(function (k) { return jeHalle[k]; }) : [];
    var gezeichnet = 0;
    function fortschritt() { gezeichnet++; zeigen("Karte " + gezeichnet + " von " + ziele.length + " …"); }
    zeigen("PDF wird gebaut …");
    // Routen nacheinander (osrmRoute reiht selbst ein); fehlt eine, wird
    // es die Luftlinie, gestrichelt - die Karte ist Beiwerk, kein Grund
    // fuer ein fehlendes Fahrtenbuch.
    var routen = ziele.map(function (zz) {
      return osrmRoute([start, zz.punkt]).then(function (r) { zz.weg = r.weg; }, function () { zz.weg = null; });
    });
    return Promise.all(routen).then(function () {
      var seiten = [], kette = Promise.resolve();
      for (var i = 0; i < ziele.length; i += 6) {
        (function (stueck, nr) {
          kette = kette.then(function () {
            stueck.forEach(function (zz) {
              zz.unter = String(zz.km).replace(".", ",") + " km einfach · " + zz.n + (zz.n === 1 ? " Fahrt" : " Fahrten");
            });
            return kartenSeite(stueck, "Strecken " + jahr + (ziele.length > 6 ? " (" + nr + ")" : ""), start, fortschritt);
          }).then(function (s) { seiten.push(s); });
        })(ziele.slice(i, i + 6), i / 6 + 1);
      }
      return kette.then(function () { return seiten; });
    }).catch(function () { return []; }).then(function (seiten) {
      return ladeRechnung().then(function (R) {
        if (!R || !R.blatt) throw new Error("PDF-Schreiber fehlt");
        var blob = R.blatt(z, "Fahrtenbuch " + jahr + " · " + name + " · erstellt " + new Date().toLocaleDateString("de-DE") + mappeFuss(), seiten);
        if (still) return blob;
        pdfHerunterladen(blob, "Fahrtenbuch-" + jahr + ".pdf");
        if (start && ziele.length && !seiten.length) meldung("PDF ohne Karten: die ließen sich nicht zeichnen.", "warn");
      });
    }).catch(function (e) { if (still) throw e; meldung("PDF nicht erstellt: " + (e && e.message || e), "warn"); })
      .then(function (blob) { if (knopf) { knopf.disabled = false; knopf.textContent = alterText; } return blob; });
  }

  // Jahresabschluss je Steuerjahr: jeder Einsatz mit Verguetung, Fahrt,
  // Verpflegung und Auslagen, darueber die Summen. Die Summen kommen aus
  // summen() - derselben Funktion wie der Saldo der Abrechnung; zwei
  // Rechnungen fuer dieselbe Zahl liefen sonst auseinander.
  // Kalenderjahr, nicht Saison: die Steuer fragt nach dem Jahr.
  // Dieselben Zahlen wie die Ansicht, als Datei fuers Finanzamt oder den
  // Steuerberater. Gebaut mit dem eigenen PDF-Schreiber aus rechnung.js.
  function jahresabschlussPdf(alle, jahr, still) {
    if (!still && ctx && ctx.nutzen) ctx.nutzen("jahresabschluss");
    var liste = alle.filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr; })
      .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
    if (!liste.length && still) return Promise.resolve(null);
    if (!liste.length) { meldung("Keine Einsätze in " + jahr + ".", "warn"); return; }
    var s = summen(liste);
    var b = summen(liste, function (sp) { return !!(einsaetze[sp.kennung] || {}).bezahlt; });
    var d = (profil && profil.rechnung) || {};
    var name = d.name || (profil && profil.name) || "";
    if (/,/.test(name)) name = name.split(",").slice(1).join(",").trim() + " " + name.split(",")[0].trim();
    var modell = (profil && profil.km_modell) || "einfach";
    var satz = modell === "einfach" ? (profil.satz_einfach != null ? profil.satz_einfach : 0.38)
                                    : (profil.satz_hinrueck != null ? profil.satz_hinrueck : 0.30);
    var z = [
      { links: "Jahresabschluss " + jahr, groesse: 18, fett: true },
      { links: "Einnahmen und Kosten als Schiedsrichter", grau: true },
      { art: "abstand", hoehe: 6 },
      { links: name + (d.sr_nummer ? " (SR-Nr. " + d.sr_nummer + ")" : "") },
      d.strasse ? { links: d.strasse + ", " + (d.plz_ort || "") } : null,
      d.steuernummer ? { links: "Steuernummer " + d.steuernummer } : null,
      { art: "linie" },
      { links: "Einnahmen (Pauschalen nach Gebührenordnung)", rechts: euro(s.verg) },
      { links: "Fahrtkosten: " + Math.round(s.kmAbr) + " km × " + euroZahl(satz) + " € ("
          + (modell === "einfach" ? "einfache Strecke" : "Hin- und Rückweg") + ")", rechts: "− " + euro(s.fahrt) },
      s.verpf ? { links: "Verpflegungsmehraufwand", rechts: "− " + euro(s.verpf) } : null,
      s.ausl ? { links: "Auslagen", rechts: "− " + euro(s.ausl) } : null,
      { art: "linie" },
      { links: "Netto", rechts: euro(netto(s)), fett: true, groesse: 12 },
      { links: "Davon schon bezahlt (Einnahmen)", rechts: euro(b.verg), grau: true },
      { art: "abstand", hoehe: 14 },
      { links: s.spiele + (s.spiele === 1 ? " Einsatz" : " Einsätze"), fett: true, groesse: 12 },
      { art: "linie" }
    ];
    liste.forEach(function (sp) {
      var e = einsaetze[sp.kennung] || {};
      var v = betragFuer(sp, e).betrag || 0, f = fahrtkosten(e);
      var teile = [];
      if (v) teile.push("Einnahme " + euro(v));
      if (e.km != null) teile.push(String(e.km).replace(".", ",") + " km, Fahrt − " + euro(f));
      if (e.verpflegung) teile.push("Verpflegung − " + euro(e.verpflegung));
      if (e.auslagen) teile.push("Auslagen − " + euro(e.auslagen));
      if (e.bezahlt) teile.push("bezahlt");
      z.push({ links: new Date(sp.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
          + "   " + (sp.liga ? sp.liga + ": " : "")
          + (sp.paarung || "") + " (" + (sp.rolle || "SR") + ")", rechts: euro(nettoSpiel(sp, e)) });
      z.push({ links: (sp.halle ? sp.halle + " · " : "") + (teile.length ? teile.join(" · ") : "noch kein Betrag eingetragen")
          + (ctx.spielNr ? " · ID " + ctx.spielNr(sp.kennung) : ""),
               groesse: 8.5, grau: true });
      z.push({ art: "abstand", hoehe: 3 });
    });
    z.push({ art: "abstand", hoehe: 10 });
    z.push({ links: fn("jahresmappe") ? MAPPE_LANG : "Eine Aufstellung aus der ESRW App für dich oder deinen Steuerberater, keine Steuerberatung. "
      + "Was davon steuerlich zählt, klärst du dort.", groesse: 8.5, grau: true });
    return ladeRechnung().then(function (R) {
      if (!R || !R.blatt) throw new Error("PDF-Schreiber fehlt");
      var blob = R.blatt(z.filter(Boolean), "Jahresabschluss " + jahr + " · " + name + " · erstellt "
        + new Date().toLocaleDateString("de-DE") + mappeFuss());
      if (still) return blob;
      pdfHerunterladen(blob, "Jahresabschluss-" + jahr + ".pdf");
    }).catch(function (e) { if (still) throw e; meldung("PDF nicht erstellt: " + (e && e.message || e), "warn"); });
  }
  // ---- Jahresmappe (1.82, Beta)
  //
  // Alles eines Kalenderjahres in einer Datei. Vorgabe des Betreibers: an
  // jeder Stelle steht, dass es ohne Gewaehr und nur fuer die private
  // Nutzung ist - auf der Seite, in jedem PDF auf jeder Seite, in jeder
  // Liste und als eigene Datei im ZIP. Wer hier etwas ergaenzt, haengt
  // den Hinweis mit an (MAPPE_KURZ, MAPPE_LANG, mappeFuss).
  var MAPPE_KURZ = "Ohne Gewähr. Nur für die private Nutzung. Keine Steuerberatung.";
  var MAPPE_LANG = "Ohne Gewähr, nur für die private Nutzung. Die Angaben stammen aus eigenen Eintragungen und aus Berechnungen der ESRW App, "
    + "sie können falsch oder unvollständig sein. Kein amtliches Dokument, keine Steuer- oder Rechtsberatung. "
    + "Was davon steuerlich zählt, sagen dir das Finanzamt oder ein Steuerberater.";
  var MAPPE_HINWEISE = [
    ["Ohne Gewähr", "Die Angaben stammen aus deinen Eintragungen und aus Berechnungen der App. Sie können falsch oder unvollständig sein. Prüfe alles selbst, bevor du es verwendest."],
    ["Nur für die private Nutzung", "Die Mappe ist deine eigene Übersicht. Sie ist kein amtliches Dokument und kein Nachweis des Verbands."],
    ["Keine Steuerberatung", "Die App gibt keine steuerliche oder rechtliche Auskunft. Ob und wie etwas in deine Steuererklärung gehört, sagen dir das Finanzamt oder ein Steuerberater."]];
  var mappeGewaehlt = null, mappeText = "";
  function mappeFuss() { return fn("jahresmappe") ? " · ohne Gewähr, nur privat, keine Steuerberatung" : ""; }
  // Im Januar und Februar geht es um das Jahr davor, sonst erinnert nichts
  function mappeJahr(jetzt) { return jetzt.getMonth() < 2 ? jetzt.getFullYear() - 1 : null; }
  function mappeSpiele() {
    var jetzt = new Date();
    return alleSpiele().filter(function (sp) { return new Date(sp.beginn) < jetzt && einsaetze[sp.kennung]; });
  }
  function imJahr(jahr) { return function (sp) { return new Date(sp.beginn).getFullYear() === jahr; }; }
  function jahresmappeStand(slug) {
    var jahr = mappeJahr(new Date());
    if (!jahr || !fn("jahresmappe") || ctx.lesen("jahresmappe-fertig") === String(jahr)) return Promise.resolve(null);
    return ladeProfil().then(function () {
      if (!profil || profil.slug !== slug) return null;
      return Promise.all([ladeEinsaetze(), ladeArchiv()]).then(function () {
        // Ohne Anzahl: die Abrechnung traegt beim Oeffnen noch Spiele nach,
        // hier stuende sonst eine kleinere Zahl als dort
        return mappeSpiele().some(imJahr(jahr)) ? { jahr: jahr } : null;
      });
    });
  }
  function jahresmappeZeigen(jahr) { mappeGewaehlt = jahr; abrechnungPanel = "mappe"; panelUnten = false; }
  function mappePanel() {
    var alle = mappeSpiele(), jahre = [];
    alle.forEach(function (sp) { var j = new Date(sp.beginn).getFullYear(); if (jahre.indexOf(j) < 0) jahre.push(j); });
    jahre.sort().reverse();
    var box = h("div", { class: "jahresmappe" });
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 12px" }, ["Alles aus deiner Abrechnung für ein Kalenderjahr, in einer ZIP-Datei. ", ctx.betaMarke("jahresmappe")]));
    if (!jahre.length) { box.appendChild(h("p", { class: "leer", text: "Noch kein gespieltes Spiel in der Abrechnung." })); return box; }
    var jahr = jahre.indexOf(mappeGewaehlt) >= 0 ? mappeGewaehlt : jahre.indexOf(mappeJahr(new Date())) >= 0 ? mappeJahr(new Date()) : jahre[0];
    box.appendChild(h("div", { class: "mappe-hinweis" }, MAPPE_HINWEISE.map(function (x) {
      return h("p", {}, [h("b", { text: x[0] + ". " }), x[1]]); })));
    var wahl = h("select", { class: "mg-select", "aria-label": "Jahr", onchange: function () { mappeGewaehlt = Number(wahl.value); rendereAbrechnung(); } },
      jahre.map(function (j) { var o = h("option", { value: String(j), text: "Jahr " + j }); if (j === jahr) o.selected = true; return o; }));
    box.appendChild(h("div", { class: "mg-form" }, [wahl]));
    var liste = alle.filter(imJahr(jahr)), fahrten = liste.filter(function (sp) { return einsaetze[sp.kennung].km != null; }).length;
    var belege = belegeImJahr(jahr).length, luecken = alleSpiele().filter(imJahr(jahr)).filter(hatLuecke).length;
    var inhaltListe = h("div", { style: "margin-top:12px" });
    box.appendChild(inhaltListe);
    [["Jahresabschluss (PDF)", liste.length + (liste.length === 1 ? " Spiel" : " Spiele")],
     ["Fahrtenbuch mit Karten (PDF)", fahrten ? fahrten + (fahrten === 1 ? " Fahrt" : " Fahrten") : "keine Fahrt"],
     ["Jahresliste (Tabelle)", liste.length + (liste.length === 1 ? " Zeile" : " Zeilen")],
     ["Belege", belege ? belege + (belege === 1 ? " Datei" : " Dateien") : "keine"]].forEach(function (z) {
      inhaltListe.appendChild(h("div", { class: "sperre" }, [h("span", { text: z[0] }), h("span", { class: "meta", text: z[1] })]));
    });
    if (luecken) box.appendChild(h("p", { class: "achtung", style: "margin:12px 0 0", text: (luecken === 1 ? "Bei 1 Spiel fehlen" : "Bei " + luecken + " Spielen fehlen")
      + " noch Betrag oder Kilometer. Trag sie vorher ein, sonst fehlen sie auch in der Mappe." }));
    if (jahr === new Date().getFullYear()) box.appendChild(h("p", { class: "meta", style: "margin:12px 0 0", text: "Das Jahr läuft noch. Die Mappe zeigt den Stand von heute." }));
    var knopf = h("button", { type: "button", class: "mg-haupt", style: "width:100%;margin-top:14px", text: mappeText || "Jahresmappe " + jahr + " laden",
      onclick: function () { jahresmappeLaden(jahr); } });
    knopf.disabled = !!mappeText;
    box.appendChild(knopf);
    box.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: MAPPE_KURZ }));
    if (jahr === mappeJahr(new Date()) && ctx.lesen("jahresmappe-fertig") !== String(jahr)) {
      box.appendChild(h("button", { type: "button", class: "textknopf", text: "Auf Start nicht mehr erinnern", onclick: function () {
        ctx.schreiben("jahresmappe-fertig", String(jahr)); this.remove(); kurzMeldung("Erinnerung ist weg. Die Mappe bleibt bei den Werkzeugen.", "gut"); } }));
    }
    return box;
  }
  function jahresmappeLaden(jahr) {
    if (mappeText) return Promise.resolve();
    if (ctx && ctx.nutzen) ctx.nutzen("jahresmappe");
    function stand(t) {
      mappeText = t;
      var k = inhalt && inhalt.querySelector(".jahresmappe .mg-haupt");
      if (k) { k.disabled = !!t; k.textContent = t || "Jahresmappe " + jahr + " laden"; }
    }
    function alsDatei(name) { return function (blob) {
      return blob ? blob.arrayBuffer().then(function (b) { dateien.push({ name: name, bytes: new Uint8Array(b) }); }) : null;
    }; }
    var dateien = [], fehlt = 0;
    stand("Mappe wird gebaut …");
    // Ein Kalenderjahr liegt in zwei Saisons
    return Promise.all(saisonen().map(saisonLaden)).then(function () {
      var alle = mappeSpiele(), liste = alle.filter(imJahr(jahr)).sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      dateien.push({ name: "BITTE ZUERST LESEN.txt", bytes: new TextEncoder().encode("\ufeff" + ["Jahresmappe " + jahr + " aus der ESRW App",
        "Erstellt am " + new Date().toLocaleDateString("de-DE"), ""].concat(MAPPE_HINWEISE.map(function (x) { return x[0].toUpperCase() + "\r\n" + x[1] + "\r\n"; })).join("\r\n")) });
      return jahresabschlussPdf(alle, jahr, true).then(alsDatei("Jahresabschluss " + jahr + ".pdf")).then(function () {
        return fahrtenbuchPdf(alle.filter(function (sp) { return einsaetze[sp.kennung].km != null; }), jahr, null, function (t) { stand("Fahrtenbuch: " + t); });
      }).then(alsDatei("Fahrtenbuch " + jahr + ".pdf")).then(function () {
        dateien.push({ name: "Jahresliste " + jahr + ".csv", bytes: new TextEncoder().encode(csvSpiele(liste, MAPPE_LANG)) });
        if (!belegeImJahr(jahr).length) return null;
        stand("Belege werden geladen …");
        return belegeDateien(jahr, MAPPE_KURZ);
      });
    }).then(function (b) {
      if (b) {
        fehlt = b.fehlt;
        [b.liste].concat(b.dateien).forEach(function (d) { dateien.push({ name: "Belege/" + d.name, bytes: d.bytes }); });
      }
      stand("");
      // Fehlt ein Beleg, bleibt die Erinnerung auf Start stehen
      if (!fehlt) ctx.schreiben("jahresmappe-fertig", String(jahr));
      pdfHerunterladen(zipBauen(dateien), "Jahresmappe-" + jahr + ".zip");
      if (fehlt) meldung(fehlt + (fehlt === 1 ? " Beleg war" : " Belege waren") + " nicht abrufbar. In der Liste der Belege stehen sie trotzdem.", "warn");
      else kurzMeldung("Jahresmappe " + jahr + " ist fertig. Ohne Gewähr.", "gut");
    }).catch(function (e) {
      stand("");
      meldung("Die Jahresmappe ließ sich nicht bauen: " + (e && e.message ? e.message : e), "warn");
    });
  }

  function zeigeJahresabschluss() {
    leeren(inhalt);
    var jetzt = new Date();
    var alle = alleSpiele().filter(function (sp) {
      return new Date(sp.beginn) < jetzt && einsaetze[sp.kennung];
    });
    var jahre = [];
    alle.forEach(function (sp) { var j = new Date(sp.beginn).getFullYear(); if (jahre.indexOf(j) < 0) jahre.push(j); });
    jahre.sort().reverse();
    if (!jahre.length) jahre.push(jetzt.getFullYear());
    var jahr = jahre[0];
    var wahl = h("select", { class: "mg-select", onchange: function (ev) { jahr = parseInt(ev.target.value, 10); rendern(); } },
      jahre.map(function (j) { return h("option", { value: String(j), text: "Steuerjahr " + j }); }));
    var box = h("div", { class: "jahresabschluss" });
    function summenZeile(was, betrag, stark) {
      return h("tr", { class: stark ? "summe" : "" }, [h("td", { text: was }),
        h("td", { class: "zahl", text: betrag })]);
    }
    function rendern() {
      leeren(box);
      var liste = alle.filter(function (sp) { return new Date(sp.beginn).getFullYear() === jahr; })
        .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      var s = summen(liste);
      var b = summen(liste, function (sp) { return !!(einsaetze[sp.kennung] || {}).bezahlt; });
      box.appendChild(h("h3", { class: "abschnitt", text: "Jahresabschluss " + jahr + " · " + (profil.name || "") }));
      box.appendChild(h("p", { class: "meta", text: s.spiele + (s.spiele === 1 ? " Einsatz" : " Einsätze")
        + " als Schiedsrichter. Erstellt " + jetzt.toLocaleDateString("de-DE") + "." }));
      box.appendChild(h("table", { class: "jahres-summen" }, [h("tbody", {}, [
        summenZeile("Einnahmen (Pauschalen nach Gebührenordnung)", euro(s.verg)),
        summenZeile("− Fahrtkosten · " + Math.round(s.kmAbr) + " km", euro(s.fahrt)),
        summenZeile("− Verpflegungsmehraufwand", euro(s.verpf)),
        summenZeile("− Auslagen", euro(s.ausl)),
        summenZeile("Netto", euro(netto(s)), true),
        // Bezahlt wird die Pauschale - die Kosten traegt man selbst.
        summenZeile("Einnahmen schon bezahlt", euro(b.verg))])]));
      if (!liste.length) { box.appendChild(h("p", { class: "leer", text: "Keine Einsätze in diesem Jahr." })); return; }
      // Eine Zeile je Einsatz, darunter klein die Posten. Eine Tabelle mit
      // sechs Spalten brach bei 375 px Wort fuer Wort um (166 px je Spiel)
      // und schnitt die Fahrtkosten ab.
      var l = h("div", { class: "jahres-liste" });
      liste.forEach(function (sp) {
        var e = einsaetze[sp.kennung] || {};
        var v = betragFuer(sp, e).betrag || 0, f = fahrtkosten(e), vp = e.verpflegung || 0, au = e.auslagen || 0;
        var teile = [];
        if (v) teile.push("Einnahme " + euro(v));
        if (f) teile.push("Fahrt −" + euro(f));
        if (vp) teile.push("Verpflegung −" + euro(vp));
        if (au) teile.push("Auslagen −" + euro(au));
        l.appendChild(h("div", { class: "jahres-zeile" }, [
          h("span", { class: "was" }, [h("b", { text: new Date(sp.beginn).toLocaleDateString("de-DE") }),
            " " + (sp.liga ? sp.liga + ": " : "") + (sp.paarung || "") + " (" + (sp.rolle || "SR") + ")"]),
          h("span", { class: "zahl", text: euro(nettoSpiel(sp, e)) }),
          h("small", { text: teile.length ? teile.join(" · ") : "noch kein Betrag eingetragen" })]));
      });
      box.appendChild(l);
      box.appendChild(h("p", { class: "meta", text: "Eine Aufstellung für dich oder deinen Steuerberater, "
        + "keine Steuerberatung. Was davon steuerlich zählt, klärst du dort." }));
    }
    rendern();
    inhalt.appendChild(h("div", { class: "mg-form" }, [wahl]));
    inhalt.appendChild(h("div", { class: "zweit fahrtenbuch" }, [
      h("button", { type: "button", text: "Drucken / PDF", onclick: function () {
        document.body.classList.add("druck-fahrtenbuch");
        var weg = function () { document.body.classList.remove("druck-fahrtenbuch"); window.removeEventListener("afterprint", weg); };
        window.addEventListener("afterprint", weg);
        window.print();
      } }),
      blattJetzt ? null : h("button", { type: "button", text: "Zurück zur Abrechnung", onclick: function () { zeigeReiter("abrechnung"); } })
    ]));
    // Die Datei zuerst: aus der Web-App auf dem iPhone kommt der Druck
    // oft nicht an, und ans Finanzamt geht ohnehin ein PDF.
    var leiste = inhalt.querySelector(".zweit.fahrtenbuch");
    if (leiste) {
      [].forEach.call(leiste.querySelectorAll("button"), function (b) {
        if (b.textContent === "Drucken / PDF") b.textContent = "Drucken";
      });
      leiste.insertBefore(h("button", { type: "button", class: "haupt", text: "Als PDF laden",
        onclick: function () { jahresabschlussPdf(alle, jahr); } }), leiste.firstChild);
      var zipK = h("button", { type: "button", text: "Belege als ZIP", title: "Alle Belege des gewählten Jahres, mit Liste",
        onclick: function () { belegeZip(jahr, zipK); } });
      leiste.insertBefore(zipK, leiste.firstChild.nextSibling);
    }
    inhalt.appendChild(h("div", { class: "karte fahrtenbuch", style: "padding:4px 14px 12px" }, [box]));
  }

  // Welche Hallen ich schon bewertet habe - fuer den Chip auf Start
  function meineBewertungen() {
    if (!sb || !session) return Promise.resolve(null);
    return Promise.resolve(sb.from("hallen_bewertung").select("halle").eq("user_id", session.user.id)).then(function (r) {
      if (!r || r.error) return null;
      var m = {}; (r.data || []).forEach(function (z) { m[z.halle] = 1; }); return m;
    }, function () { return null; });
  }
  // ---- Hallen bewerten (Fassung 324, v66) --------------------------------
  // Mittelwert aller Bewertungen und, wer ueber die Spielseite kommt, die
  // eigene zum Antippen. Eine Bewertung je Person und Halle; nochmal
  // tippen aendert sie.
  var BEWERTUNG = [["kabine", "Kabine"], ["parken", "Parken"], ["eis", "Eis"]];
  // Fassung 343: Rangliste und Karte nach Pucks - je Halle das Mittel
  // jeder Zeile und daraus "gesamt"
  function hallenWertungen() {
    if (!sb || !session || !frei()) return Promise.resolve(null);
    return Promise.resolve(sb.from("hallen_bewertung").select("halle,kabine,parken,eis")).then(function (r) {
      if (!r || r.error) return null;
      var roh = {}, aus = {};
      (r.data || []).filter(bewertet).forEach(function (z) {
        var e = roh[z.halle] || (roh[z.halle] = { n: 0, summe: {}, zahl: {} });
        e.n++;
        BEWERTUNG.forEach(function (b) { if (z[b[0]]) { e.summe[b[0]] = (e.summe[b[0]] || 0) + z[b[0]]; e.zahl[b[0]] = (e.zahl[b[0]] || 0) + 1; } });
      });
      Object.keys(roh).forEach(function (halle) {
        var e = roh[halle], o = { n: e.n }, werte = [];
        BEWERTUNG.forEach(function (b) { if (e.zahl[b[0]]) { o[b[0]] = e.summe[b[0]] / e.zahl[b[0]]; werte.push(o[b[0]]); } });
        if (!werte.length) return;
        o.gesamt = werte.reduce(function (a, x) { return a + x; }, 0) / werte.length;
        aus[halle] = o;
      });
      return aus;
    }, function () { return null; });
  }
  // Fassung 343: Pucks statt Sternen - wir sind auf dem Eis.
  // Fassung 344: ein echter Puck von schraeg oben - Mantel mit Riffelung,
  // Deckel mit Glanz, Rand, ein Hauch Schatten aufs Eis. Die Verlaeufe
  // stehen einmal im Dokument (puckDefs), die Farbe kommt ueber
  // currentColor; "leer" zeigt nur den Umriss.
  var NS_SVG = "http://www.w3.org/2000/svg";
  function puckDefs() {
    if (document.getElementById("puck-defs")) return;
    var s = document.createElementNS(NS_SVG, "svg");
    s.setAttribute("id", "puck-defs"); s.setAttribute("width", "0"); s.setAttribute("height", "0");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    s.innerHTML = '<defs>'
      + '<linearGradient id="puck-mantel" x1="0" x2="1" y1="0" y2="0">'
      + '<stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".42" stop-color="#fff" stop-opacity=".16"/>'
      + '<stop offset=".6" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>'
      + '<radialGradient id="puck-deckel" cx=".36" cy=".28" r=".8">'
      + '<stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity=".1"/>'
      + '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>';
    document.body.appendChild(s);
  }
  function puckTeil(eltern, tag, attr) {
    var x = document.createElementNS(NS_SVG, tag);
    Object.keys(attr).forEach(function (k) { x.setAttribute(k, attr[k]); });
    eltern.appendChild(x); return x;
  }
  function bewPuck(leer) {
    puckDefs();
    var s = document.createElementNS(NS_SVG, "svg");
    s.setAttribute("viewBox", "0 0 32 20"); s.setAttribute("class", "bew-puck" + (leer ? " puck-leer" : ""));
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    var mantel = "M2 7v6.2c0 3 6.3 5.3 14 5.3s14-2.3 14-5.3V7z";
    puckTeil(s, "ellipse", { "class": "puck-deko", cx: "16", cy: "18.6", rx: "13", ry: "1.3", fill: "#000", "fill-opacity": ".16", stroke: "none" });
    puckTeil(s, "path", { "class": "puck-form", d: mantel, fill: "currentColor" });
    puckTeil(s, "path", { "class": "puck-deko", d: mantel, fill: "url(#puck-mantel)", stroke: "none" });
    puckTeil(s, "path", { "class": "puck-deko", fill: "none", stroke: "#fff", "stroke-opacity": ".17", "stroke-width": ".7", "stroke-linecap": "round",
      d: "M7 12.2v4.1M10 13v4M13 13.4v4M16 13.5v4M19 13.4v4M22 13v4M25 12.2v4.1" });
    puckTeil(s, "ellipse", { "class": "puck-form", cx: "16", cy: "7", rx: "14", ry: "5.5", fill: "currentColor" });
    puckTeil(s, "ellipse", { "class": "puck-deko", cx: "16", cy: "7", rx: "14", ry: "5.5", fill: "url(#puck-deckel)", stroke: "none" });
    puckTeil(s, "ellipse", { "class": "puck-deko", cx: "16", cy: "7", rx: "6.5", ry: "2.4", fill: "none", stroke: "#fff", "stroke-opacity": ".1", "stroke-width": ".6" });
    puckTeil(s, "ellipse", { "class": "puck-deko", cx: "16", cy: "7", rx: "13.6", ry: "5.2", fill: "none", stroke: "#fff", "stroke-opacity": ".3", "stroke-width": ".5" });
    return s;
  }
  // Mittelwerte als Reihe aus fuenf Pucks, anteilig gefuellt: 3,6 sind
  // drei volle und sechs Zehntel des vierten. Masse wie im CSS.
  function puckLeiste(wert, gross) {
    var B = gross ? 16 : 12, L = gross ? 3 : 2;
    var leerR = h("span", { class: "puck-leiste-reihe" }), vollR = h("span", { class: "puck-leiste-reihe puck-leiste-voll" });
    for (var i = 0; i < 5; i++) { leerR.appendChild(bewPuck(true)); vollR.appendChild(bewPuck(false)); }
    var w = Math.max(0, Math.min(5, Number(wert) || 0)), ganz = Math.floor(w);
    vollR.style.width = (ganz * (B + L) + (w - ganz) * B) + "px";
    return h("span", { class: "puck-leiste" + (gross ? " gross" : ""), role: "img",
      "aria-label": w.toFixed(1).replace(".", ",") + " von 5 Pucks" }, [leerR, vollR]);
  }
  // Ein Wort je Stufe: "4 Pucks" sagt wenig, "gut" sofort, was gemeint ist
  var BEWERTUNG_WORT = ["", "schlecht", "mäßig", "okay", "gut", "top"];
  function bewertet(z) { return !!(z && (z.kabine || z.parken || z.eis)); }
  function hallenBewertung(halle, ziel, kennung, eigeneZeigen, stand) {
    leeren(ziel);
    if (!halle || !session || !frei()) return;
    sb.from("hallen_bewertung").select("user_id,kabine,parken,eis").eq("halle", halle).then(function (r) {
      if (!ziel.isConnected) return;
      if (r && r.error) {
        if (eigeneZeigen) ziel.appendChild(h("p", { class: "meta", text: /hallen_bewertung/.test(r.error.message || "") ? "Bewerten geht nach schema.sql (v66)." : fehlerText(r.error) }));
        return;
      }
      var zeilen = ((r && r.data) || []).filter(bewertet), meine = zeilen.filter(function (z) { return z.user_id === session.user.id; })[0] || {};
      var zuletzt = null;   // { feld, n } - fuer die Animation der eben getippten Reihe
      function zeichnen() {
        leeren(ziel);
        var box = h("div", { class: "bewertung" });
        var anzahl = zeilen.length;
        if (anzahl) {
          var mittel = h("div", { class: "bewertung-mittel" });
          BEWERTUNG.forEach(function (b) {
            var w = zeilen.map(function (z) { return z[b[0]]; }).filter(function (x) { return x; });
            if (!w.length) return;
            var m = w.reduce(function (a, x) { return a + x; }, 0) / w.length;
            mittel.appendChild(h("span", { class: "bewertung-wert" }, [
              h("small", { text: b[1] }),
              h("b", { text: m.toFixed(1).replace(".", ",") }),
              puckLeiste(m)]));
          });
          box.appendChild(mittel);
          box.appendChild(h("small", { class: "meta bew-anzahl", text: anzahl + (anzahl === 1 ? " Bewertung" : " Bewertungen") + " von Kollegen" }));
          if (!eigeneZeigen) box.appendChild(h("a", { class: "bew-rang-link", href: "#karte/pucks", text: "Alle Hallen im Vergleich ›" }));
        } else if (!eigeneZeigen) {
          box.appendChild(h("small", { class: "meta", text: "Noch keine Bewertung. Die gibt man nach einem Spiel auf der Spielseite ab." }));
        }
        if (eigeneZeigen) {
          if (stand) stand(!!bewertet(meine));
          var hat = bewertet(meine), alle = BEWERTUNG.every(function (b) { return meine[b[0]]; });
          box.appendChild(h("p", { class: "meta bew-hinweis", text: hat
            ? "Deine Bewertung. Antippen ändert sie, derselbe Puck nochmal nimmt sie zurück."
            : "Wie war es? Ein Tipp je Zeile reicht." }));
          BEWERTUNG.forEach(function (b) {
            var wert = meine[b[0]] || 0;
            var reihe = h("div", { class: "bewertung-reihe", role: "radiogroup", "aria-label": b[1] }, [
              h("span", { class: "bew-titel" }, [h("b", { text: b[1] }),
                h("small", { class: wert ? "" : "bew-offen", text: wert ? BEWERTUNG_WORT[wert] : "offen" })])]);
            for (var n = 1; n <= 5; n++) (function (n) {
              var an = wert >= n;
              var knopf = h("button", { type: "button", class: "bew-knopf" + (an ? " an" : ""), role: "radio",
                "aria-checked": wert === n ? "true" : "false",
                "aria-label": b[1] + ": " + n + " von 5, " + BEWERTUNG_WORT[n] }, [bewPuck(!an)]);
              if (an && zuletzt && zuletzt.feld === b[0] && zuletzt.n) {
                knopf.classList.add("rutscht"); knopf.style.animationDelay = ((n - 1) * 45) + "ms";
              }
              knopf.addEventListener("click", function () { setzen(b, wert === n ? null : n); });
              reihe.appendChild(knopf);
            })(n);
            box.appendChild(reihe);
          });
          if (alle) box.appendChild(h("p", { class: "bew-danke" }, [
            h("span", { text: "Danke! Zählt ab sofort in der Rangliste." }),
            h("a", { href: "#karte/pucks", text: "Rangliste ›" })]));
          // Fassung 344: Wer ehrlich bewerten soll, will wissen, ob der
          // Hallenwart oder der Kollege nebenan mitliest. Die App zeigt
          // nur Mittelwerte - die Tabelle selbst ist fuer Freigeschaltete
          // lesbar (v66), deshalb steht hier "die App zeigt", nicht mehr.
          box.appendChild(h("p", { class: "meta bew-privat", text: "Die App zeigt Kollegen nur den Mittelwert, nicht wer wie bewertet hat." }));
        }
        zuletzt = null;
        ziel.appendChild(box);
      }
      function setzen(b, n) {
        ruckeln();
        var zeile = { halle: halle, user_id: session.user.id, kennung: kennung || null, zeit: new Date().toISOString() };
        BEWERTUNG.forEach(function (x) { zeile[x[0]] = meine[x[0]] || null; });
        zeile[b[0]] = n;
        // Fassung 343: sofort uebernehmen - wer Kabine und gleich danach
        // Parken tippte, verlor die Kabine: das zweite Speichern ging noch
        // vom alten Stand aus
        var vorher = meine, vorherZeilen = zeilen;
        meine = zeile; zuletzt = { feld: b[0], n: n };
        zeilen = zeilen.filter(function (z) { return z.user_id !== session.user.id; }).concat(bewertet(zeile) ? [zeile] : []);
        zeichnen();
        // Fassung 344: alles zurueckgenommen - dann auch keine leere Zeile,
        // die in der Rangliste als Bewertung mitzaehlt
        var auftrag = bewertet(zeile)
          ? sb.from("hallen_bewertung").upsert(zeile, { onConflict: "halle,user_id" })
          : sb.from("hallen_bewertung").delete().eq("halle", halle).eq("user_id", session.user.id);
        speichern(auftrag).then(function (r2) {
          if (r2 && r2.error) {
            meldung(fehlerText(r2.error), "warn");
            if (meine === zeile) { meine = vorher; zeilen = vorherZeilen; zeichnen(); }
            return;
          }
          kurzMeldung(n ? b[1] + ": " + BEWERTUNG_WORT[n] + " ✓" : b[1] + ": zurückgenommen", n ? "gut" : "");
        });
      }
      zeichnen();
    }, function () {});
  }

  // Fassung 344: oben auf der Hallenseite, wie die Halle abschneidet (Pucks,
  // Platz in der Rangliste). Parktipp und neuester Hinweis standen bis 2.25
  // auch hier und gleich darunter in der Liste noch einmal. Bewerten bleibt
  // auf der Spielseite, dort weiss die App, dass man wirklich dort war.
  function hallenSteckbrief(halle, ziel) {
    leeren(ziel); ziel._halle = halle;
    if (!halle || !session || !frei()) return;
    hallenWertungen().then(function (e) {
      // Zeichnet die Seite zweimal kurz nacheinander, stand die Karte bis
      // 2.00 doppelt da - oder die der vorigen Halle
      if (!ziel.isConnected || ziel._halle !== halle) return;
      leeren(ziel);
      var alle = e || {}, w = alle[halle];
      // Der Link zur Rangliste steht in der Kopfzeile - neben der Zahl
      // brach er "Platz 2 von 3 · 2 Bewertungen" auf zwei Zeilen um
      var kopf = h("div", { class: "steckbrief-kopf" }, [h("h4", { class: "steckbrief-titel", text: "Bewertung" })]);
      if (w) kopf.appendChild(h("a", { class: "steckbrief-rang", href: "#karte/pucks", text: "Rangliste ›" }));
      var box = h("div", { class: "karte steckbrief" }, [kopf]);
      if (w) {
        var namen = Object.keys(alle);
        var platz = namen.filter(function (x) { return alle[x].gesamt > w.gesamt + 1e-9; }).length + 1;
        box.appendChild(h("div", { class: "steckbrief-gesamt" }, [
          h("b", { class: "steckbrief-zahl", text: w.gesamt.toFixed(1).replace(".", ",") }),
          h("span", { class: "steckbrief-mitte" }, [puckLeiste(w.gesamt, true),
            h("small", { class: "meta", text: (namen.length > 1 ? "Platz " + platz + " von " + namen.length + " · " : "")
              + w.n + (w.n === 1 ? " Bewertung" : " Bewertungen") })])]));
        var teile = h("div", { class: "steckbrief-teile" });
        BEWERTUNG.forEach(function (b) {
          if (!w[b[0]]) return;
          teile.appendChild(h("span", { class: "steckbrief-teil" }, [h("small", { text: b[1] }),
            h("b", { text: BEWERTUNG_WORT[Math.round(w[b[0]])] }), puckLeiste(w[b[0]])]));
        });
        box.appendChild(teile);
      } else {
        // 2.09: eine Zeile statt einer Karte mit Ueberschrift, in der nichts steht
        ziel.appendChild(h("div", { class: "falt-gruppe halle-zeilen" }, [h("div", { class: "falt-kopf nur-wert" }, [
          h("b", { class: "mit-unter" }, ["Bewertung", h("small", { text: "Gibt man nach einem Spiel auf der Spielseite ab" })]),
          h("span", { class: "falt-wert", text: "noch keine" })])]));
        return;
      }
      ziel.appendChild(box);
    }, function () {});
  }
  // Die drei wichtigsten Hinweise fuer die Karte "Zum ersten Mal hier" (2.14)
  function hallenKurz(halle) {
    var l = hinweisListe(halle).filter(function (n) { return !hinweisVorbei(n); });
    var box = h("div", { class: "hallen-kurz" }, l.slice(0, 3).map(function (n) {
      return steckbriefZeile(n.offiziell ? "Offiziell" : /park/i.test(n.text || "") ? "Parken" : "Hinweis", n);
    }));
    box.appendChild(l.length ? h("a", { class: "textknopf", href: "#halle/" + ctx.hallenSlug(halle), text: l.length === 1 ? "Zur Halle ›" : "Alle " + l.length + " Hinweise ›" })
      : h("p", { class: "meta", text: "Hinweise von Kollegen gibt es zu dieser Halle noch nicht." }));
    return box;
  }
  // Version 1.20 (Beta "hallen_bis"): Ablaufdatum an Hallenhinweisen, v90.
  // Abgelaufene blendet jeder aus, auch wer die Beta nicht sieht.
  function hinweisVorbei(n) { return !!(n && n.gilt_bis && String(n.gilt_bis).slice(0, 10) < isoTag(new Date())); }
  function bisText(n) {
    if (!n || !n.gilt_bis) return "";
    var t = String(n.gilt_bis).slice(0, 10).split("-");
    return " · gilt bis " + t[2] + "." + t[1] + "." + (t[0] === String(new Date().getFullYear()) ? "" : t[0]);
  }
  function bisFeld() {
    if (!fn("hallen_bis")) return null;
    var f = h("input", { type: "date", class: "bis-feld", min: isoTag(new Date()), "aria-label": "Gilt bis (leer: ohne Ende)" });
    var marke = ctx && ctx.betaMarke ? ctx.betaMarke("hallen_bis") : null;
    return h("label", { class: "bis-zeile" }, [h("span", {}, ["Gilt bis", marke]), f, h("small", { class: "meta", text: "Leer lassen, wenn es dauerhaft gilt" })]);
  }
  function mitBis(obj, feld) {
    var f = feld && feld.querySelector("input");
    if (f && f.value) obj.gilt_bis = f.value;
    return obj;
  }
  function steckbriefZeile(titel, n) {
    var t = String(n.text || "").replace(/\s+/g, " ").trim();
    if (t.length > 140) t = t.slice(0, 136).replace(/\s+\S*$/, "") + " …";
    var wann = n.angelegt ? new Date(n.angelegt).toLocaleDateString("de-DE") : "";
    return h("div", { class: "steckbrief-zeile" }, [h("small", { class: "steckbrief-art", text: titel }),
      h("span", null, [h("span", { text: t }), h("small", { class: "meta", text: [n.name, wann].filter(Boolean).join(" · ") })])]);
  }

  // ---- Hallen-Hinweise fuer die Hallen-Seite (index.html). Liefert, was in
  // der Liste steht: app.js zeigt offizielle nur, wenn sie hier fehlen

  function hallenHinweise(halle, ziel) {
    leeren(ziel);
    if (!fn("hallen")) return Promise.resolve([]);
    if (!session || !frei()) { ziel.appendChild(h("p", { class: "meta", text: "Hallen-Hinweise gibt es nach der Freischaltung." })); return Promise.resolve([]); }
    var kopf = h("h4", { style: "margin:0 0 6px; font-size:.95rem", text: "Hallen-Hinweise" }), innen = h("div");
    ziel.appendChild(h("div", { class: "karte", style: "padding:12px 14px; margin-bottom:12px" }, [kopf, innen]));
    return hinweiseZeichnen(halle, innen, false, function (n) {
      kopf.textContent = "Hallen-Hinweise" + (n ? " (" + n + ")" : "");
      var marke = ctx.betaMarke("hallen_eigene"); if (marke) kopf.appendChild(marke);
    }).then(function () { return hinweisListe(halle); });
  }

  // ---- Hallenhinweise: Zeile, Liste und Formular (2.01) ------------------
  // Bis 2.00 stand das zweimal da, auf der Spielseite mit "loeschen" und auf
  // der Hallenseite ganz ohne. Jetzt eine Zeile fuer Spielseite, Hallenseite
  // und Spielmappe. Bearbeiten und Loeschen ausserhalb der Spielseite haengen
  // an der Beta "hallen_eigene".
  function hinweisEigene() { return fn("hallen") && fn("hallen_eigene") && !!session && frei(); }
  function hinweisListe(halle) {
    return (cache.hallen[halle] || []).slice().sort(function (a, b) { return (b.offiziell ? 1 : 0) - (a.offiziell ? 1 : 0); });
  }
  // Was gespeichert wird, wenn jemand bearbeitet. bis === undefined: das Feld
  // stand nicht da, dann bleibt das Datum, wie es ist. Ohne DOM, im Test.
  function hinweisAenderung(n, text, bis) {
    var t = String(text || "").trim(), neu = {};
    if (!t) return null;
    if (t !== n.text) neu.text = t;
    if (bis !== undefined && (bis || null) !== (n.gilt_bis ? String(n.gilt_bis).slice(0, 10) : null)) neu.gilt_bis = bis || null;
    return neu;
  }
  function hinweisVergessen(n) {
    delete cache.geladen["h|" + n.halle];
    // Offizielle stehen auch in den Karten von app.js
    if (n.offiziell) document.dispatchEvent(new CustomEvent("mg-betreiber"));
  }
  function hinweisLoeschen(n, fertig) {
    if (!gefragt(hinweisLoeschen, this, arguments)("Hinweis löschen?\n\n„" + n.text + "“" + (n.offiziell ? "\n\nEr ist offiziell und verschwindet bei allen von der Spielseite." : ""))) return;
    var korb = { drin: false };
    // Ein fremder Hinweis (das darf die Pflege) kaeme in den falschen Korb
    (n.user_id === session.user.id ? wegwerfen("hinweis", "Hinweis, " + n.halle, n, []) : Promise.resolve(korb)).then(function (kw) {
      if (!kw) return;
      korb = kw;
      return Promise.resolve(sb.from("hallen_notizen").delete().eq("id", n.id).select()).then(function (r) {
        if (r.error) throw r.error;
        // Verbietet es eine Regel, meldet die Datenbank keinen Fehler, sie loescht nur nichts
        if (!(r.data || []).length) throw new Error("Der Hinweis ist schon weg, oder dir fehlt das Recht dazu.");
        cache.hallen[n.halle] = (cache.hallen[n.halle] || []).filter(function (x) { return x.id !== n.id; });
        hinweisVergessen(n);
        kurzMeldung(korb.drin ? "Liegt im Papierkorb ✓" : "Hinweis gelöscht ✓", "gut");
        fertig();
      });
    }).catch(function (e) { if (korb.drin) korb.zurueck(); meldung("Nicht gelöscht: " + fehlerText(e), "warn"); });
  }
  // ---- "Stimmt noch" (2.03, Beta "hinweis_stimmt", v106)
  //
  // Wie aktuell ein Hinweis ist, sah man nur am Datum. cache.bestaetigt[id]
  // fehlt, solange nichts geladen ist: dann steht auch nichts da.
  function bestaetigungenLaden(hinweise) {
    var ids = (hinweise || []).map(function (z) { return z.id; });
    if (!fn("hinweis_stimmt") || !ids.length) return Promise.resolve();
    return Promise.resolve(sb.from("hallen_bestaetigt").select("*").in("hinweis", ids).order("am")).then(function (r) {
      if (r.error) { if (tabelleFehlt(r.error)) spalteFehlt("hallen_bestaetigt", 106, "„Stimmt noch“ an Hallenhinweisen"); return; }
      ids.forEach(function (id) { cache.bestaetigt[id] = []; });
      (r.data || []).forEach(function (z) { if (cache.bestaetigt[z.hinweis]) cache.bestaetigt[z.hinweis].push(z); });
    }).catch(function () {});
  }
  // Ohne DOM, im Test. text: leer, wenn es nichts zu sagen gibt
  function hinweisStand(n, zeilen, uid, jetzt) {
    var zuletzt = 0, mein = 0, TAG = 86400000;
    zeilen.forEach(function (z) { var t = +new Date(z.am); if (t > zuletzt) zuletzt = t; if (z.user_id === uid) mein = t; });
    var seit = +jetzt - Math.max(zuletzt, +new Date(n.geaendert || n.angelegt));
    return { frisch: mein > 0 && +jetzt - mein < 30 * TAG, alt: seit > 365 * TAG,
      text: zuletzt ? "Stimmt laut " + (zeilen.length === 1 ? "einer Person" : zeilen.length + " Personen") + ", zuletzt am " + new Date(zuletzt).toLocaleDateString("de-DE")
        : seit > 365 * TAG ? "Über ein Jahr alt. Stimmt das noch?" : "" };
  }
  function hinweisBestaetigen(n, weg) {
    var uid = session.user.id, t = sb.from("hallen_bestaetigt");
    return Promise.resolve(weg ? t.delete().eq("hinweis", n.id).eq("user_id", uid).select()
      : t.upsert({ hinweis: n.id, user_id: uid, am: new Date().toISOString() }, { onConflict: "hinweis,user_id" }).select()).then(function (r) {
      if (r.error) throw r.error;
      if (!weg && ctx.nutzen) ctx.nutzen("hinweis_stimmt");
      return bestaetigungenLaden([n]);
    });
  }
  // ---- Worum es geht (2.03, Beta "hinweis_symbole"): aus dem Text gelesen,
  // im Test. "Essen" fehlt mit Absicht, das ist hier meistens die Stadt.
  var HINWEIS_THEMEN = [
    ["Parken", "i-parken", /(^|[^a-zäöüß])(park(en|st|t|platz|plätze|plätzen|haus|deck|schein|ticket|automat|uhr)(?![a-zäöüß])|geparkt|stellpl[aä]tz)/i],
    ["Eingang", "i-tuer", /eingang|eingäng|einlass|zugang|(^|[^a-zäöüß])(hinter|seiten|neben)?tür/i],
    ["Kabine", "i-kabine", /kabine|umkleide|dusche/i],
    ["Schlüssel", "i-key", /schlüssel|transponder/i],
    ["Anfahrt", "i-route", /zufahrt|anfahrt|baustelle|umleitung|gesperrt|sperrung/i],
    ["Verpflegung", "i-tasse", /kantine|gastro|kaffee|imbiss|kiosk|verpflegung/i]
  ];
  function hinweisThemen(text) {
    return HINWEIS_THEMEN.filter(function (t) { return t[2].test(String(text || "")); }).map(function (t) { return [t[0], t[1]]; });
  }
  // opt: { immer: auch ohne die Beta, halle: Halle statt Name in der Nebenzeile }
  function hinweisZeile(n, neuZeichnen, opt) {
    var mein = n.user_id === session.user.id, pflege = darf("stammdaten"), eigene = hinweisEigene();
    var box = h("div", { class: "kandidat" + (n.offiziell ? " offiziell" : "") });
    function knopf(text, tun, titel) { return h("button", { type: "button", class: "textknopf", text: text, title: titel || null, onclick: tun }); }
    function lesen() {
      leeren(box);
      var themen = fn("hinweis_symbole") ? hinweisThemen(n.text) : [];
      if (themen.length) box.appendChild(h("div", { class: "hinweis-themen" }, themen.map(function (t) { return h("span", {}, [ikone(t[1]), t[0]]); }).concat([ctx.betaMarke("hinweis_symbole")])));
      box.appendChild(h("div", { class: "hinweis-text" }, [n.offiziell ? h("span", { class: "offiziell-badge", text: "Offiziell" }) : null, n.text]));
      box.appendChild(h("div", { class: "meta" }, [opt.halle ? h("a", { href: "#halle/" + ctx.hallenSlug(n.halle), text: n.halle }) : n.name,
        " · " + new Date(n.angelegt).toLocaleDateString("de-DE") + bisText(n) + (hinweisVorbei(n) ? ", abgelaufen" : "")]));
      var tun = [], gesagt = fn("hinweis_stimmt") && cache.bestaetigt[n.id];
      if (gesagt) {
        var st = hinweisStand(n, gesagt, session.user.id, new Date());
        if (st.text) box.appendChild(h("div", { class: "meta hinweis-stand" + (st.alt ? " alt" : "") }, [st.text, ctx.betaMarke("hinweis_stimmt")]));
        var kn = knopf(st.frisch ? "Bestätigt ✓" : "Stimmt noch", function () {
          kn.disabled = true;
          hinweisBestaetigen(n, st.frisch).then(function () { kurzMeldung(st.frisch ? "Bestätigung zurückgenommen" : "Danke, vermerkt ✓", "gut"); lesen(); })
            .catch(function (e) { kn.disabled = false; meldung("Nicht vermerkt: " + fehlerText(e), "warn"); });
        }, st.frisch ? "Noch einmal tippen nimmt es zurück" : "Der Hinweis gilt noch, das sehen dann alle");
        kn.setAttribute("aria-pressed", st.frisch ? "true" : "false");
        tun.push(kn);
      }
      // Den Text eines offiziellen haelt die Datenbank fest (v36)
      if (mein && eigene && (!n.offiziell || pflege)) { var kb = knopf("Bearbeiten", bearbeiten); kb.setAttribute("data-hinweis", n.id); tun.push(kb); }
      if ((mein || pflege) && (opt.immer || eigene)) tun.push(knopf("Löschen", function () { hinweisLoeschen(n, neuZeichnen); }));
      if (pflege && (opt.immer || eigene)) tun.push(knopf(n.offiziell ? "Nicht mehr offiziell" : "Offiziell machen", function () {
        sb.from("hallen_notizen").update({ offiziell: !n.offiziell }).eq("id", n.id).select().then(function (r) {
          if (r.error || !(r.data || []).length) { meldung(r.error ? fehlerText(r.error) : "Nicht geändert: Der Hinweis ist weg, oder dir fehlt das Recht dazu.", "warn"); return; }
          n.offiziell = !n.offiziell; delete cache.geladen["h|" + n.halle];
          document.dispatchEvent(new CustomEvent("mg-betreiber")); neuZeichnen();
        });
      }, "Offizielle Hinweise stehen oben, auf der Spielseite für alle und im Kalender"));
      if (tun.length) box.appendChild(h("div", { class: "hinweis-tun" }, tun));
    }
    function bearbeiten() {
      leeren(box);
      var ta = h("textarea", { rows: "3", maxlength: "500", "aria-label": "Hinweis" }), bisF = bisFeld();
      ta.value = n.text;
      if (bisF && n.gilt_bis) bisF.querySelector("input").value = String(n.gilt_bis).slice(0, 10);
      var sichern = h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        var neu = hinweisAenderung(n, ta.value, bisF ? bisF.querySelector("input").value : undefined);
        if (!neu) { meldung("Der Hinweis ist leer. Zum Entfernen gibt es „Löschen“.", "warn"); ta.focus(); return; }
        if (!Object.keys(neu).length) { lesen(); return; }
        sperren(sichern, "Speichern");
        Promise.resolve(sb.from("hallen_notizen").update(neu).eq("id", n.id).select()).then(function (r) {
          if (r.error) throw r.error;
          var z = (r.data || [])[0];
          if (!z) throw new Error("Der Hinweis ist inzwischen gelöscht.");
          if (neu.text && z.text !== neu.text) meldung("Der Hinweis ist inzwischen offiziell. Den Text ändert jetzt nur noch ein Admin.", "warn");
          else kurzMeldung("Hinweis geändert ✓", "gut");
          if (ctx.nutzen) ctx.nutzen("hallen_eigene");
          Object.assign(n, z); hinweisVergessen(n); neuZeichnen();
        }).catch(function (e) { freigeben(sichern); meldung("Nicht gespeichert: " + fehlerText(e), "warn"); });
      } });
      box.appendChild(h("div", { class: "mg-form", "data-wache": "Hallenhinweis", "data-wache-knopf": '[data-hinweis="' + n.id + '"]' }, [ta, bisF, h("div", { class: "hinweis-tun" }, [sichern, knopf("Abbrechen", lesen)])]));
      ta.focus();
    }
    lesen();
    return box;
  }
  // Liste und Formular einer Halle. fertig(Anzahl)
  function hinweiseZeichnen(halle, ziel, immer, fertig) {
    function nochmal() { hinweiseZeichnen(halle, ziel, immer, fertig); }
    return extrasLaden([{ halle: halle, beginn: "", paarung: "", gespann: [] }]).then(function () {
      var liste = hinweisListe(halle);
      leeren(ziel);
      // Keine Antwort ist nicht "noch nichts eingetragen" (bis 2.25)
      if (!cache.geladen["h|" + halle]) { nichtGeladen(ziel, "Die Hinweise ließen sich gerade nicht laden.", null, nochmal); return; }
      if (!liste.length) ziel.appendChild(h("p", { class: "meta", text: "Noch nichts eingetragen. Parken, Kabineneingang, Schlüssel, Kantine, was Kollegen wissen sollten." }));
      liste.forEach(function (n) { ziel.appendChild(hinweisZeile(n, nochmal, { immer: immer })); });
      var neu = h("textarea", { rows: "2", placeholder: "Hinweis hinzufügen …", maxlength: "500", "aria-label": "Neuer Hinweis zur Halle" });
      var neuWeg = entwurfFeld(neu, "halle|" + halle), bisF = bisFeld();
      var ab = h("button", { type: "button", class: "anfrage", text: "Hinweis speichern", onclick: function () {
        var t = neu.value.trim(); if (!t) return;
        sperren(ab, "Hinweis speichern");
        Promise.resolve(sb.from("hallen_notizen").insert(mitBis({ user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug, halle: halle, text: t }, bisF)).select()).then(function (r) {
          if (r.error) throw r.error;
          neuWeg(); delete cache.geladen["h|" + halle]; kurzMeldung("Hinweis gespeichert ✓", "gut"); nochmal();
        }).catch(function (e) { freigeben(ab); meldung(fehlerText(e), "warn"); });
      } });
      ziel.appendChild(h("div", { class: "mg-form", style: "margin-top:8px" }, [neu, bisF, ab]));
      if (fertig) fertig(liste.length);
    });
  }
  // Aufklappzeile in der Spielmappe: alle eigenen, je Halle
  function meineHinweise(zeile, liste) {
    var box = zeile.querySelector(".falt-inhalt");
    leeren(box);
    zeile._wert.textContent = liste.length ? String(liste.length) : "keine";
    box.appendChild(h("p", { class: "meta" }, ["Was du zu Hallen geschrieben hast. Lesen können es alle Mitglieder.", ctx.betaMarke("hallen_eigene")]));
    liste.forEach(function (n) {
      box.appendChild(hinweisZeile(n, function () {
        Promise.resolve(sb.from("hallen_notizen").select("*").eq("user_id", session.user.id).order("halle")).then(function (r) { if (!r.error) meineHinweise(zeile, r.data || []); });
      }, { halle: true }));
    });
  }

  // Naechste Termine (Ankuendigungen mit Datum) fuer die Startseite
  function istAdmin() { return ladeProfil().then(function () { return istAdminAn(); }).catch(function () { return false; }); }
  // Fuer app.js: darf dieses Konto Einteilungen aendern? Das koennen ein
  // Betreiber und ein Obmann mit dem Recht "korrekturen".
  function darfKorrigieren() { return ladeProfil().then(function () { return darf("korrekturen"); }).catch(function () { return false; }); }
  // Fuer app.js: das ganze Archiv statt nur der eigenen Spiele.
  function darfAlleSpiele() { return ladeProfil().then(function () { return darf("archiv"); }).catch(function () { return false; }); }
  // Statistik anderer Schiedsrichter: nur Betreiber und Obmann (Fassung 368).
  // Das Recht "archiv" gehoert dazu, weil sich jeder bei der Registrierung
  // selbst Obmann nennen kann - das Recht vergibt nur der Betreiber.
  // Dieselbe Frage beantwortet fremde_statistik() in schema.sql v87.
  function fremdeStatistik() {
    return darf("archiv") && (istAdminAn() || !!profil.obmann || (!!profil.admin && testAn()));
  }
  function darfFremdeStatistik() { return ladeProfil().then(fremdeStatistik).catch(function () { return false; }); }
  // Hat das Konto ueberhaupt Adminrechte (unabhaengig vom Modus)? Fuer den Schalter oben.
  function adminRecht() { return ladeProfil().then(function () { return !!(profil && profil.admin); }).catch(function () { return false; }); }
  function korrekturSpeichern(kennung, obj) {
    if (!session || !darf("korrekturen")) return Promise.resolve(false);
    var lauf = obj ? sb.from("spiel_korrekturen").upsert(Object.assign({ kennung: kennung, von: profil.name || profil.slug, geaendert: new Date().toISOString() }, obj), { onConflict: "kennung" })
                   : sb.from("spiel_korrekturen").delete().eq("kennung", kennung);
    return lauf.then(function (r) { if (r.error) { meldung(fehlerText(r.error) + (/spiel_korrekturen/.test(r.error.message || "") ? ", schema.sql (v12) ausführen." : ""), "warn"); return false; } return true; })
      .catch(function (e) { meldung(fehlerText(e), "warn"); return false; });
  }
  function kontaktVon(slug) {
    if (!session || !frei() || !slug) return Promise.resolve(null);
    // Anschrift und Rufname stehen in derselben Zeile und sind
    // ausdruecklich freigegeben ("Anschrift zeigen" im Profil) - wer
    // sie freigibt, will, dass die Kollegen sie sehen.
    return sb.from("kontakte").select("slug,telefon,hinweis,anschrift,rufname").eq("slug", slug).maybeSingle().then(function (r) {
      // Auch ohne Nummer kann eine Anschrift freigegeben sein - die
      // Zeile wurde bisher samt Anschrift verworfen.
      if (r.data && (r.data.telefon || r.data.anschrift)) return r.data;
      return sb.from("telefonliste").select("slug,telefon").eq("slug", slug).maybeSingle().then(function (r2) { return r2.data && r2.data.telefon ? { telefon: r2.data.telefon, hinweis: "aus der Telefonliste" } : null; }).catch(function () { return null; });
    }).then(function (k) {
      if (!k) return null;
      var l = telefonLink(k.telefon || "");
      return { telefon: k.telefon || "", hinweis: k.hinweis || "", tel: l.tel, wa: l.wa,
               anschrift: k.anschrift || "", rufname: k.rufname || "" };
    }).catch(function () { return null; });
  }
  // Fuer die Seite "Zusammen fahren": Nummern und Mitfahrten mehrerer Spiele
  function mitfahrtenFuer(spiele) {
    return extrasLaden(spiele).then(function (ok) {
      if (!ok) return null;
      var aus = {};
      spiele.forEach(function (s) { aus[kennungVon(s)] = (cache.mitfahrten[kennungVon(s)] || []).slice(); });
      return aus;
    });
  }
  function wohnortVon(slug) { return cache.wohnorte[slug] || null; }
  function vorschlaegeFuer(spiel, slugs) { return wegVorschlaege(spiel, slugs); }
  // Archiv aus der Datenbank: eigene Spiele oder - fuer Betreiber und
  // Obmaenner - alle. Wer einteilt, muss sehen, wer wann schon gepfiffen
  // hat; mit nur den eigenen Spielen laesst sich das nicht beurteilen.
  function archivAusDb(alle) {
    if (!session) return Promise.resolve(null);
    return ladeProfil().then(function () {
      // Alle Spiele aller Kollegen sind weit mehr als 1000 Zeilen
      return alleSeiten(function () {
        var q = sb.from("spiele_archiv").select("kennung,beginn,liga,paarung,halle,system,besetzung,saison,manuell");
        if (!(alle && darf("archiv"))) q = q.contains("slugs", [profil.slug]);
        return q.order("kennung");
      }).then(function (r) { return r.data || []; });
    }).catch(function () { return null; });
  }
  function wohnortEigen() {
    return bereit().then(function (st) { if (!st.eingerichtet || !session) return null; return sb.from("wohnorte").select("user_id").eq("user_id", session.user.id).maybeSingle().then(function (r) { if (r.error) throw r.error; return !!r.data; }); }).catch(function () { return null; });
  }
  function spielzeiten() {
    if (!sb || !session) return Promise.resolve(null);
    return speichern(sb.from("spielzeiten").select("*").order("reihenfolge").order("liga"))
      .then(function (r) { return (r && !r.error && r.data && r.data.length) ? r.data : null; });
  }

  // Bild klein rechnen, bevor es in die Datenbank geht: quadratisch auf
  // 128 Pixel, als JPEG. Aus vier Megabyte vom Handy werden so ein paar
  // Kilobyte - das laedt auch im Hallenfunkloch.
  function profilbildVerkleinern(datei) {
    return new Promise(function (fertig, schiefgegangen) {
      if (!datei || !/^image\//.test(datei.type)) { schiefgegangen(new Error("Das ist kein Bild.")); return; }
      var leser = new FileReader();
      leser.onerror = function () { schiefgegangen(new Error("Bild konnte nicht gelesen werden.")); };
      leser.onload = function () {
        var bild = new Image();
        bild.onerror = function () { schiefgegangen(new Error("Bild konnte nicht gelesen werden.")); };
        bild.onload = function () {
          var kante = 128;
          var flaeche = document.createElement("canvas");
          flaeche.width = kante; flaeche.height = kante;
          var stift = flaeche.getContext("2d");
          var seite = Math.min(bild.width, bild.height);
          stift.drawImage(bild, (bild.width - seite) / 2, (bild.height - seite) / 2, seite, seite, 0, 0, kante, kante);
          var guete = 0.72, url = flaeche.toDataURL("image/jpeg", guete);
          while (url.length > 24000 && guete > 0.35) { guete -= 0.1; url = flaeche.toDataURL("image/jpeg", guete); }
          fertig(url);
        };
        bild.src = leser.result;
      };
      leser.readAsDataURL(datei);
    });
  }

  // Zeichen fuer eine Person: das Bild, sonst die Anfangsbuchstaben
  function bildZeichen(name, slug, bild, klasse) {
    var e = h("span", { class: klasse || "avatar-gross" });
    if (slug) e.setAttribute("data-slug", slug);
    if (bild) { e.style.backgroundImage = "url(" + bild + ")"; e.classList.add("mit-bild"); e.textContent = ""; }
    else e.textContent = initialenVon(name);
    return e;
  }
  function initialenVon(name) {
    var t = (name || "?").split(",");
    return (((t[1] || "").trim()[0] || "") + ((t[0] || "").trim()[0] || "")).toUpperCase() || "?";
  }

  // Bilder aller Kollegen, die eines freigegeben haben. Liegt zusaetzlich
  // im Speicher des Geraets, damit die Liste sofort steht und offline auch.
  var bilderCache = null;
  function bilder() {
    if (bilderCache) return Promise.resolve(bilderCache);
    try { bilderCache = JSON.parse(localStorage.getItem("bilder") || "null"); } catch (e) {}
    var lauf = speichern(sb.from("kontakte").select("slug,bild,rufname")).then(function (r) {
      if (!r || r.error || !r.data) return bilderCache || {};
      var aus = {};
      r.data.forEach(function (z) { if (z.bild || z.rufname) aus[z.slug] = { bild: z.bild || null, rufname: z.rufname || null }; });
      bilderCache = aus;
      try { localStorage.setItem("bilder", JSON.stringify(aus)); } catch (e) {}
      return aus;
    });
    return bilderCache ? Promise.resolve(bilderCache) : lauf;
  }
  function bildVon(slug) { return (bilderCache && bilderCache[slug] && bilderCache[slug].bild) || null; }
  function rufnameVon(slug) { return (bilderCache && bilderCache[slug] && bilderCache[slug].rufname) || null; }

  // Ausgestellte Abzeichen aller Kollegen (v67), wie die Bilder auch auf
  // dem Geraet zwischengespeichert. Fehlt die Tabelle, bleibt es leer.
  var vitrinenCache = null;
  function vitrinen() {
    if (vitrinenCache) return Promise.resolve(vitrinenCache);
    try { vitrinenCache = JSON.parse(localStorage.getItem("vitrinen") || "null"); } catch (e) {}
    var lauf = Promise.resolve(sb.from("abzeichen_vitrine").select("slug,ausgestellt")).then(function (r) {
      if (!r || r.error || !r.data) return vitrinenCache || {};
      var aus = {};
      r.data.forEach(function (z) { if (z.slug && z.ausgestellt && z.ausgestellt.length) aus[z.slug] = z.ausgestellt; });
      vitrinenCache = aus;
      try { localStorage.setItem("vitrinen", JSON.stringify(aus)); } catch (e) {}
      return aus;
    }, function () { return vitrinenCache || {}; });
    return vitrinenCache ? Promise.resolve(vitrinenCache) : lauf;
  }
  function vitrineVon(slug) { return (vitrinenCache && vitrinenCache[slug]) || []; }
  function vitrineSpeichern(ids) {
    if (!session || !profil || !profil.slug) return Promise.resolve(false);
    var lauf = ids.length
      ? sb.from("abzeichen_vitrine").upsert({ user_id: session.user.id, slug: profil.slug, ausgestellt: ids,
                                             geaendert: new Date().toISOString() }, { onConflict: "user_id" })
      : sb.from("abzeichen_vitrine").delete().eq("user_id", session.user.id);
    return Promise.resolve(lauf).then(function (r) {
      if (r && r.error) {
        kurzMeldung(/abzeichen_vitrine/.test(r.error.message || "") ? "Ausstellen geht nach schema.sql (v67). Auf diesem Gerät steht es schon." : fehlerText(r.error), "warn");
        return false;
      }
      vitrinenCache = vitrinenCache || {};
      if (ids.length) vitrinenCache[profil.slug] = ids; else delete vitrinenCache[profil.slug];
      try { localStorage.setItem("vitrinen", JSON.stringify(vitrinenCache)); } catch (e) {}
      return true;
    }, function () { return false; });
  }
  // Verdiente Abzeichen melden (v68) - nur fuer die Zaehlung, wie selten
  // eines ist. Leere Liste: Zeile weg, man zaehlt nicht mehr mit.
  function abzeichenMelden(ids) {
    if (!session || !profil) return Promise.resolve(false);
    seltenheitStand = null;
    var lauf = ids && ids.length
      ? sb.from("abzeichen_verdient").upsert({ user_id: session.user.id, ids: ids, geaendert: new Date().toISOString() }, { onConflict: "user_id" })
      : sb.from("abzeichen_verdient").delete().eq("user_id", session.user.id);
    return Promise.resolve(lauf).then(function (r) { return !(r && r.error); }, function () { return false; });
  }
  var seltenheitStand = null;
  function abzeichenSeltenheit() {
    if (seltenheitStand) return Promise.resolve(seltenheitStand);
    return Promise.resolve(sb.rpc("abzeichen_seltenheit")).then(function (r) {
      if (!r || r.error || !r.data) return null;
      var aus = { gesamt: 0, je: {} };
      r.data.forEach(function (z) { aus.je[z.id] = z.anzahl; aus.gesamt = Math.max(aus.gesamt, z.gesamt || 0); });
      seltenheitStand = aus;
      return aus;
    }, function () { return null; });
  }
  // Profil -> Abzeichen: einschalten, und bis zu drei verdiente ausstellen.
  function abzeichenProfil() {
    var box = h("div", { class: "melde karte abz-profil" });
    function zeichnen() {
      box.innerHTML = "";
      var st = ctx.abzeichenStand();
      box.appendChild(h("h4", {}, [ikone("i-check"), " Abzeichen"]));
      if (!st.an) {
        var wuerde = st.liste.filter(function (a) { return a.da; }).length;
        box.appendChild(h("p", { class: "meta", text: "Kleine Auszeichnungen aus deiner Statistik, etwa „Hallenkenner“, „Hunderter“, „Nachteule“. "
          + (wuerde ? "Du hättest schon " + wuerde + " verdient. " : "")
          + "Sie sind aus, bis du sie einschaltest. Danach kannst du bis zu drei neben deinem Namen ausstellen." }));
        box.appendChild(h("button", { type: "button", class: "mg-haupt", text: "Abzeichen einschalten", onclick: function () {
          ctx.abzeichenSchalten(true); zeichnen(); kurzMeldung("Abzeichen eingeschaltet ✓", "gut");
        } }));
        return;
      }
      var da = st.liste.filter(function (a) { return a.da; });
      var gewaehlt = st.vitrine.filter(function (id) { return da.some(function (a) { return a.id === id; }); });
      if (!da.length) {
        var naechstes = st.liste.slice().sort(function (a, b) { return b.wert / b.ziel - a.wert / a.ziel; })[0];
        box.appendChild(h("p", { class: "meta", text: "Noch keins verdient." + (naechstes
          ? " Am nächsten dran: " + naechstes.zeichen + " " + naechstes.titel + ", " + Math.min(naechstes.wert, naechstes.ziel) + " von " + naechstes.ziel + "." : "") }));
      } else {
        box.appendChild(h("p", { class: "meta", text: "Tippe bis zu drei an. Die Kollegen sehen sie neben deinem Namen. "
          + gewaehlt.length + " von 3 ausgestellt." }));
        var gitter = h("div", { class: "abz-wahl" });
        da.forEach(function (a) {
          var an = gewaehlt.indexOf(a.id) >= 0;
          var b = h("button", { type: "button", class: "abz-wahl-stueck" + (an ? " an" : ""), title: a.text, onclick: function () {
            var neu = gewaehlt.filter(function (x) { return x !== a.id; });
            if (!an) {
              if (neu.length >= 3) { kurzMeldung("Höchstens drei. Nimm erst eins heraus.", "warn"); return; }
              neu.push(a.id);
            }
            ctx.vitrineSetzen(neu); vitrineSpeichern(neu); zeichnen();
            if (!an) { var nb = box.querySelector('[data-abz="' + a.id + '"]'); if (nb) nb.classList.add("abz-tipp"); }
          } }, [h("span", { class: "abz-zeichen", text: a.zeichen }), h("b", { text: a.titel })]);
          b.setAttribute("aria-pressed", an ? "true" : "false");
          b.setAttribute("data-abz", a.id);
          gitter.appendChild(b);
        });
        box.appendChild(gitter);
      }
      box.appendChild(h("p", { class: "meta abz-fuss" }, [
        h("a", { href: "#statistik", text: "Alle Abzeichen ansehen" }),
        h("button", { type: "button", class: "textknopf", text: "Abzeichen ausschalten", onclick: function () {
          ctx.abzeichenSchalten(false); ctx.vitrineSetzen([]); vitrineSpeichern([]); zeichnen();
        } })]));
    }
    zeichnen();
    return box;
  }

  function telefonVon(slug) { var k = nummerVon(slug); if (!k) return null; var l = telefonLink(k.telefon); return { telefon: k.telefon, tel: l.tel, wa: l.wa }; }
  // plaetze nur mitschicken, wenn gesetzt - die Spalte kommt mit v61, und
  // ohne sie scheiterte sonst jedes Speichern.
  function mitfahrtSetzen(spiel, art, text, plaetze) {
    if (!session || !profil) return Promise.resolve(false);
    var kennung = kennungVon(spiel);
    var zeile = { user_id: session.user.id, slug: profil.slug, name: profil.name || profil.slug, kennung: kennung, beginn: spiel.beginn, text: text || (art === "suche" ? "Suche Mitfahrt" : "Biete Mitfahrt"), art: art };
    if (art === "biete" && plaetze != null) zeile.plaetze = plaetze;
    // Wird aus dem Angebot ein Gesuch (oder umgekehrt), passen die Zusagen
    // nicht mehr: aus "faehrt mit" wuerde "nimmt mit". Sie fallen weg.
    var vorher = (cache.mitfahrten[kennung] || []).filter(function (m) { return m.user_id === session.user.id; })[0];
    var lauf = art ? sb.from("mitfahrten").upsert(zeile, { onConflict: "user_id,kennung" })
                   : sb.from("mitfahrten").delete().eq("user_id", session.user.id).eq("kennung", kennung);
    return lauf.then(function (r) {
      if (r.error) { meldung(fehlerText(r.error) + (/plaetze/.test(r.error.message || "") ? ", schema.sql (v61) ausführen." : /art/.test(r.error.message || "") ? ", schema.sql (v14) ausführen." : ""), "warn"); return false; }
      delete cache.geladen["k|" + kennung];
      if (art && vorher && vorher.art !== art && (vorher.zusagen || []).length) {
        return speichern(sb.from("mitfahrt_zusagen").delete().eq("mitfahrt", vorher.id)).then(function () { return true; });
      }
      return true;
    });
  }

  // ---- Zusammen fahren: eine Darstellung fuer Spielseite und Uebersicht
  //
  // Bis Fassung 282 zwei: auf der Spielseite Text mit "sucht/bietet" und
  // Anrufen, unter "Zusammen fahren" Zeilen mit Statusschildern. Annehmen
  // ging nirgends - man musste anrufen, und der Anbieter wusste danach
  // nicht mehr, wer schon zugesagt hatte.
  function anzeigeName(name, slug) {
    var r = slug && rufnameVon(slug);
    if (r) return r;
    var t = String(name || "").split(",");
    return t[1] ? t[1].trim() + " " + t[0].trim() : String(name || "");
  }
  function plaetzeFrei(m) {
    return m.plaetze == null ? null : Math.max(0, m.plaetze - (m.zusagen || []).length);
  }
  function mitfahrtAnnehmen(m) {
    return speichern(sb.from("mitfahrt_zusagen").insert({ mitfahrt: m.id, user_id: session.user.id,
      slug: profil.slug, name: profil.name || profil.slug })).then(function (r) {
      if (r && r.error) {
        meldung(fehlerText(r.error) + (/mitfahrt_zusagen/.test(r.error.message || "") ? ", schema.sql (v61) ausführen." : ""), "warn");
        return false;
      }
      delete cache.geladen["k|" + m.kennung];
      return true;
    });
  }
  function zusageZurueck(z, m) {
    return speichern(sb.from("mitfahrt_zusagen").delete().eq("id", z.id)).then(function (r) {
      if (r && r.error) { meldung(fehlerText(r.error), "warn"); return false; }
      delete cache.geladen["k|" + m.kennung];
      return true;
    });
  }
  // Ein Eintrag: wer, was, wer schon dabei ist, und was man tun kann.
  function mitfahrtEintrag(m, spiel, opt) {
    var meins = m.user_id === session.user.id, suche = m.art === "suche";
    var zus = m.zusagen || [], ich = zus.filter(function (z) { return z.user_id === session.user.id; })[0];
    var frei = plaetzeFrei(m);
    function danach(ok) { if (ok && opt.nachher) opt.nachher(); }
    var unter = suche ? "sucht eine Mitfahrt"
      : "bietet Plätze an" + (m.plaetze != null ? " · " + (frei ? (frei === 1 ? "1 Platz frei" : frei + " Plätze frei") : "voll") : "");
    var karte = h("div", { class: "mf-eintrag" + (suche ? " suche" : "") + (meins ? " meins" : "") }, [
      h("div", { class: "mf-kopf" }, [
        bildZeichen(m.name, m.slug, bildVon(m.slug), "mf-bild"),
        h("div", { class: "mf-wer" }, [h("b", { text: meins ? "Du" : anzeigeName(m.name, m.slug) }), h("small", { text: unter })]),
        h("span", { class: "mf-art", text: suche ? "sucht" : "bietet" })])]);
    var eigen = m.text && m.text !== "Biete Mitfahrt" && m.text !== "Suche Mitfahrt";
    if (eigen) karte.appendChild(h("p", { class: "mf-text", text: "„" + m.text + "“" }));
    // Was mich das kostet - oder ihn: wer anbietet, holt mich ab ("er"),
    // wer sucht, den hole ich ab ("ich"). Erst geschaetzt, dann gerechnet.
    var halleK = spiel && ctx.daten.hallen && ctx.daten.hallen[spiel.halle], wo = cache.wohnorte[m.slug];
    if (!meins && halleK && wo && profil && profil.heimat_lat != null) {
      var ri = suche ? "ich" : "er", ichK = [profil.heimat_lat, profil.heimat_lon], erK = [wo.lat, wo.lon];
      var grob = ri === "ich" ? umwegFuer(ichK, erK, halleK) : umwegFuer(erK, ichK, halleK);
      var wer = ri === "ich" ? "Für dich" : "Für " + anzeigeName(m.name, m.slug).split(" ")[0];
      var weg = h("small", { class: "mf-weg", text: wer + ": " + umwegText(grob) + " (geschätzt)" });
      karte.appendChild(weg);
      umwegRoute(spiel, m.slug, ri).then(function (r) { if (r && weg.isConnected) weg.textContent = wer + ": " + umwegText(r); });
    }
    if (zus.length) {
      var dabei = h("div", { class: "mf-dabei" }, [h("small", { text: suche ? "Nimmt mit:" : "Fährt mit:" })]);
      zus.forEach(function (z) {
        var zeile = h("span", { class: "mf-person" }, [h("span", { text: z.user_id === session.user.id ? "du" : anzeigeName(z.name, z.slug) })]);
        // Der Anbieter darf austragen - etwa wenn jemand doch anders faehrt
        // und es vergessen hat.
        if (meins && z.user_id !== session.user.id) zeile.appendChild(h("button", { type: "button", class: "mf-raus",
          "aria-label": anzeigeName(z.name, z.slug) + " austragen", title: "Austragen", text: "×",
          onclick: function weiter() { if (gefragt(weiter, this, arguments)(anzeigeName(z.name, z.slug) + " austragen?")) zusageZurueck(z, m).then(danach); } }));
        dabei.appendChild(zeile);
      });
      karte.appendChild(dabei);
    }
    if (meins || !opt.eigenes) {
      if (!meins) karte.appendChild(kontaktReihe(m, spiel));
      return karte;
    }
    var tun = h("div", { class: "mf-aktionen" });
    if (ich) {
      tun.appendChild(h("span", { class: "mf-zugesagt", text: suche ? "Du nimmst mit ✓" : "Du fährst mit ✓" }));
      tun.appendChild(h("button", { type: "button", class: "mg-neben", text: "Absagen",
        onclick: function () { zusageZurueck(ich, m).then(danach); } }));
    } else if (!suche && frei === 0) {
      tun.appendChild(h("span", { class: "mf-voll", text: "Alle Plätze vergeben" }));
    } else if (!cache.zusagenFehlen) {
      var ja = h("button", { type: "button", class: "mg-haupt", text: suche ? "Ich nehme dich mit" : "Ich fahre mit" });
      ja.addEventListener("click", function () {
        ja.disabled = true;
        mitfahrtAnnehmen(m).then(function (ok) {
          if (ok) kurzMeldung(suche ? "Zugesagt ✓ " + anzeigeName(m.name, m.slug) + " sieht, dass du mitnimmst."
                                     : "Zugesagt ✓ " + anzeigeName(m.name, m.slug) + " sieht, dass du mitfährst.", "gut");
          else ja.disabled = false;
          danach(ok);
        });
      });
      tun.appendChild(ja);
    }
    karte.appendChild(tun);
    karte.appendChild(kontaktReihe(m, spiel));
    return karte;
  }
  function kontaktReihe(m, spiel) {
    var nr = telefonVon(m.slug);
    if (!nr) return h("span", { class: "mf-leer" });
    var vor = anzeigeName(m.name, m.slug).split(" ")[0];
    var tag = spiel && spiel.beginn ? new Date(spiel.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : "";
    return h("div", { class: "mf-kontakt" }, [
      h("a", { class: "anfrage", href: nr.tel, text: "Anrufen" }),
      h("a", { class: "anfrage", href: nr.wa + "?text=" + encodeURIComponent("Hallo " + vor + ", wegen der Fahrt am " + tag + " zu " + ((spiel && spiel.halle) || "der Halle") + ": "),
        target: "_blank", rel: "noopener", text: "WhatsApp" })]);
  }
  // Der ganze Block: die Eintraege der anderen, darunter der eigene mit
  // Aendern und Zurueckziehen, oder zwei Knoepfe, um einen anzulegen.
  // opt.eigenes: ich pfeife dieses Spiel (sonst nur ansehen),
  // opt.nachher: neu zeichnen nach einer Aenderung.
  function mitfahrtBlock(spiel, eintraege, opt) {
    opt = opt || {};
    var box = h("div", { class: "mf-block" });
    var andere = (eintraege || []).filter(function (m) { return m.user_id !== session.user.id; })
      .sort(function (a, b) { return (a.art === "suche") - (b.art === "suche"); });
    var mein = (eintraege || []).filter(function (m) { return m.user_id === session.user.id; })[0];
    if (!andere.length) box.appendChild(h("p", { class: "meta mf-niemand", text: opt.eigenes && mein
      ? "Von den Kollegen hat noch niemand etwas eingetragen." : opt.eigenes
      ? "Noch niemand bietet oder sucht eine Mitfahrt."
      : "Niemand bietet oder sucht eine Mitfahrt." }));
    andere.forEach(function (m) { box.appendChild(mitfahrtEintrag(m, spiel, opt)); });
    if (!opt.eigenes) return box;

    var meinBox = h("div", { class: "mf-mein" });
    box.appendChild(meinBox);
    function formular(art) {
      leeren(meinBox);
      var feld = h("input", { type: "text", maxlength: "100",
        placeholder: art === "suche" ? "z. B. ab Bochum Hbf" : "z. B. ab Essen-Rüttenscheid" });
      // Die Abfahrtszeit haengt hinten am Text (" · Abfahrt 17:30") - so
      // braucht es keine neue Spalte, und aeltere Fassungen zeigen sie mit.
      var zeitFeld = art === "biete" ? h("input", { type: "time", step: "300", "aria-label": "Abfahrt" }) : null;
      var alterText = mein && mein.art === art && mein.text !== "Biete Mitfahrt" && mein.text !== "Suche Mitfahrt" ? mein.text : "";
      var zt = /\s*·?\s*Abfahrt (\d\d:\d\d)$/.exec(alterText);
      if (zt) alterText = alterText.slice(0, zt.index);
      var eigenerOrt = cache.wohnorte[profil.slug] && cache.wohnorte[profil.slug].ort;
      feld.value = alterText || (eigenerOrt ? "ab " + eigenerOrt : "");
      if (zeitFeld) {
        if (zt) zeitFeld.value = zt[1];
        else {
          // Vorschlag: Treffpunkt minus Fahrzeit und zehn Minuten, auf
          // fuenf Minuten abgerundet
          var vorschlagen = function (st) {
            if (!st || !st.minuten || !spiel.treffpunkt || zeitFeld.value || !zeitFeld.isConnected) return;
            var los = new Date(Math.floor((new Date(spiel.treffpunkt).getTime() - (st.minuten + 10) * 60000) / 300000) * 300000);
            zeitFeld.value = uhr(los);
          };
          var st = streckeGespeichert(spiel.halle);
          // Noch keine Strecke gemerkt (Abrechnung nie geoeffnet): eben rechnen
          if (st && st.minuten) setTimeout(function () { vorschlagen(st); }, 0);
          else streckeBerechnen(spiel.halle).then(vorschlagen).catch(function () {});
        }
      }
      var plaetze = mein && mein.art === "biete" && mein.plaetze != null ? mein.plaetze : 2;
      var platzWahl = null;
      if (art === "biete") {
        platzWahl = h("div", { class: "mf-plaetze", role: "radiogroup", "aria-label": "Freie Plätze" });
        [1, 2, 3, 4].forEach(function (n) {
          var b = h("button", { type: "button", role: "radio", "aria-checked": n === plaetze ? "true" : "false",
            class: n === plaetze ? "an" : "", text: String(n) });
          b.addEventListener("click", function () {
            plaetze = n;
            [].forEach.call(platzWahl.children, function (x) { var an = x === b; x.className = an ? "an" : ""; x.setAttribute("aria-checked", an ? "true" : "false"); });
          });
          platzWahl.appendChild(b);
        });
      }
      var sichern = h("button", { type: "button", class: "mg-haupt", text: art === "suche" ? "Gesuch speichern" : "Angebot speichern" });
      sichern.addEventListener("click", function () {
        sichern.disabled = true;
        var text = feld.value.trim() + (zeitFeld && zeitFeld.value ? (feld.value.trim() ? " · " : "") + "Abfahrt " + zeitFeld.value : "");
        mitfahrtSetzen(spiel, art, text, art === "biete" && !cache.zusagenFehlen ? plaetze : null).then(function (ok) {
          if (!ok) { sichern.disabled = false; return; }
          kurzMeldung(art === "suche" ? "Gesucht ✓ Die Kollegen sehen es hier und auf ihrer Spielseite."
                                      : "Angeboten ✓ Die Kollegen sehen es hier und auf ihrer Spielseite.", "gut");
          if (opt.nachher) opt.nachher();
        });
      });
      feld.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); sichern.click(); } });
      meinBox.appendChild(h("div", { class: "mf-formular" }, [
        h("b", { text: art === "suche" ? "Mitfahrt suchen" : "Plätze anbieten" }),
        h("label", { class: "mf-label" }, ["Von wo", feld]),
        zeitFeld ? h("label", { class: "mf-label" }, ["Abfahrt (Vorschlag aus deiner Strecke)", zeitFeld]) : null,
        platzWahl ? h("div", { class: "mf-label" }, [h("span", { text: "Freie Plätze" }), platzWahl]) : null,
        h("div", { class: "mf-zeile" }, [sichern,
          h("button", { type: "button", class: "mg-neben", text: "Abbrechen", onclick: zeichnen })])].filter(Boolean)));
      setTimeout(function () { if (feld.isConnected) feld.focus(); }, 0);
    }
    function zeichnen() {
      leeren(meinBox);
      if (mein) {
        meinBox.appendChild(mitfahrtEintrag(mein, spiel, opt));
        meinBox.appendChild(h("div", { class: "mf-zeile" }, [
          h("button", { type: "button", class: "mg-neben", text: "Ändern", onclick: function () { formular(mein.art); } }),
          h("button", { type: "button", class: "mg-neben", text: "Zurückziehen", onclick: function weiter() {
            if ((mein.zusagen || []).length && !gefragt(weiter, this, arguments)("Zurückziehen? " + mein.zusagen.length
                + (mein.zusagen.length === 1 ? " Kollege hat" : " Kollegen haben") + " schon zugesagt.")) return;
            mitfahrtSetzen(spiel, null).then(function (ok) { if (ok) { kurzMeldung("Zurückgezogen.", ""); if (opt.nachher) opt.nachher(); } });
          } })]));
        return;
      }
      meinBox.appendChild(h("div", { class: "mf-zeile" }, [
        h("button", { type: "button", class: "mg-neben", text: "Plätze anbieten", onclick: function () { formular("biete"); } }),
        h("button", { type: "button", class: "mg-neben", text: "Mitfahrt suchen", onclick: function () { formular("suche"); } })]));
    }
    zeichnen();
    return box;
  }
  function termine() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return [];
      return ladeProfil().then(function () {
        if (!frei()) return [];
        var heute = isoTag(new Date());
        return sb.from("ankuendigungen").select("id,titel,termin,wichtig").gte("termin", heute).order("termin").limit(5)
          .then(function (r) { return r.data || []; });
      });
    }).catch(function () { return []; });
  }

  // Obmann-Adresse aus dem Profil (fuer Mails von der Spielseite)
  function obmann() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return null;
      return ladeProfil().then(function () { return (profil && profil.obmann_email) || null; });
    }).catch(function () { return null; });
  }

  // Einen Schalter in der Tabelle "funktionen" setzen - dieselbe, die die
  // Bereiche schaltet: lesen darf jeder, schreiben nur ein Admin (die Regel
  // steht in schema.sql, nicht hier). Danach wird die ganze Tabelle noch
  // einmal gelesen und weitergereicht, damit der Abzug im Browser
  // vollstaendig bleibt - auch die Schluessel, die diese Seite nicht kennt.
  function funktionSetzen(schluessel, aktiv) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return false;
      return sb.from("funktionen")
        .upsert({ schluessel: schluessel, aktiv: !!aktiv, geaendert: new Date().toISOString() }, { onConflict: "schluessel" })
        .then(function (r) {
          if (r.error) return false;
          return sb.from("funktionen").select("schluessel,aktiv").then(function (r2) {
            if (r2.error || !r2.data) return true;
            var alle = {}; r2.data.forEach(function (z) { alle[z.schluessel] = !!z.aktiv; });
            document.dispatchEvent(new CustomEvent("mg-funktionen", { detail: alle }));
            return true;
          });
        });
    }).catch(function () { return false; });
  }

  // Heimatkoordinaten fuer Hallenkarte und Abfahrtsdatei
  function heimat() {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return null;
      return ladeProfil().then(function () { return profil && profil.heimat_lat != null ? { lat: profil.heimat_lat, lon: profil.heimat_lon } : null; });
    }).catch(function () { return null; });
  }

  // Fahrzeit zur Halle fuer die Karte oben - berechnet und merkt sie bei Bedarf
  function abfahrt(halle) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session || !halle) return null;
      return ladeProfil().then(function () {
        if (!profil || profil.heimat_lat == null) return null;
        var g = streckeGespeichert(halle);
        if (g && g.minuten) return g;
        return streckeBerechnen(halle).then(function (s) {
          if (!s || !s.minuten) return null;
          profil.strecken = Object.assign({}, profil.strecken || {}); profil.strecken[halle] = s;
          return sb.from("profile").upsert({ id: session.user.id, strecken: profil.strecken }).then(function () { return s; });
        });
      });
    }).catch(function () { return null; });
  }

  // Fassung 368: zwei Spiele an einem Tag - von der ersten Halle zur
  // zweiten. Gemerkt unter "A → B" neben den Wegen von zuhause, damit die
  // Abfahrt-Nachricht (push_senden.py) denselben Wert nimmt.
  function weiterfahrt(von, nach) {
    return bereit().then(function (st) {
      if (!st.eingerichtet || !session) return null;
      return ladeProfil().then(function () {
        var k = von + " → " + nach, g = streckeGespeichert(k), H = (ctx.daten && ctx.daten.hallen) || {};
        if (g && g.minuten) return g;
        if (!profil || !H[von] || !H[nach]) return null;
        return osrmRoute([H[von], H[nach]]).then(function (r) {
          var s = { km: Math.round(r.km * 10) / 10, minuten: Math.round(r.min), art: "route", am: new Date().toISOString() };
          profil.strecken = Object.assign({}, profil.strecken || {}); profil.strecken[k] = s;
          return sb.from("profile").upsert({ id: session.user.id, strecken: profil.strecken }).then(function () { return s; });
        });
      });
    }).catch(function () { return null; });
  }

  // In der Abrechnung entsteht Geld, und Geld gehoert geprueft. Die
  // Rechenfunktionen liegen in dieser IIFE - herausloesen wuerde sie
  // verdoppeln, und der Test pruefte dann eine Kopie. Also diese Luke:
  // Verweise auf die echten Funktionen plus ein Setzer fuer den
  // Modulzustand, an dem sie haengen. tests/test_abrechnung.js laedt die
  // Datei damit in Node. Nur rechnen und lesen - nichts davon schreibt.
  var pruefstand = { vorschlagStand: vorschlagStand, scanName: scanName, notizMit: notizMit,
    fehlerText: fehlerText,
    setze: function (o) {
      if (o.profil !== undefined) profil = o.profil;
      if (o.gebuehren !== undefined) { gebuehren = o.gebuehren; gebuehrenOrdnung = null; gebuehrenSaison = null; ordnungCache = {}; }
      // Fassung 339: Zeilen aus gebuehren_saetze, mit oder ohne Saison
      if (o.gebuehrenZeilen !== undefined) { gebuehrenAbweichung = o.gebuehrenZeilen; gebuehrenAnwenden(o.gebuehrenZeilen); }
      if (o.einsaetze !== undefined) einsaetze = o.einsaetze;
      if (o.rechnungListe !== undefined) rechnungListe = o.rechnungListe;
      if (o.rechnungWahl !== undefined) rechnungWahl = o.rechnungWahl;
      if (o.aufRechnung !== undefined) aufRechnung = o.aufRechnung;
      if (o.ctx !== undefined) ctx = o.ctx;
    },
    gelerntBauen: gelerntBauen, kmNeuVorschlag: kmNeuVorschlag, kmGehoertZu: kmGehoertZu, gelerntBetrag: gelerntBetrag, gelerntKm: gelerntKm,
    haeufigster: haeufigster, kmVorschlag: kmVorschlag,
    rechnungSuchtext: rechnungSuchtext,
    // Was der Adminbereich rechnet, steht im Pruefstand von admin.js
    adminKern: adminKern,
    datenbankBefund: datenbankBefund, rechnungMonate: rechnungMonate, rechnungMonatAuf: rechnungMonatAuf,
    ligaEinordnen: ligaEinordnen, grundgebuehr: grundgebuehr,
    sollBetrag: sollBetrag, regelBetrag: regelBetrag, regelKm: regelKm,
    zeitzuschlag: zeitzuschlag,
    uebergreifendMoeglich: uebergreifendMoeglich, betragFuer: betragFuer,
    fahrtkosten: fahrtkosten, summen: summen,
    rechnungSummeAus: rechnungSummeAus, rechnungDateiname: rechnungDateiname,
    nummerVorschlag: nummerVorschlag, zaehlerNach: zaehlerNach, zaehlerLuecke: zaehlerLuecke, loeschPlan: loeschPlan, mitfahrtStand: mitfahrtStand, zusammenText: zusammenText, rueckNummer: rueckNummer, laufNummern: laufNummern,
    heimVereinVon: heimVereinVon,
    hallenVorschlag: hallenVorschlag, nameWoerter: nameWoerter,
    scanRahmen: scanRahmen, scanTon: scanTon, laengsterLauf: laengsterLauf,
    crc32: crc32, zipNamen: zipNamen, mappeEintraege: mappeEintraege, mappePasst: mappePasst, mappeZahlen: mappeZahlen,
    // Die vier Stufen der Ablaufleiste. Sie muessen sich ausschliessen -
    // jedes vergangene Spiel steht in genau einer.
    hatLuecke: hatLuecke, zumAbrechnen: zumAbrechnen,
    istUnterwegs: istUnterwegs, istErledigt: istErledigt,
    abweichung: abweichung, zuPruefen: zuPruefen, wegZahlen: wegZahlen,
    gebuehrenFlach: gebuehrenFlach, gebuehrenAenderung: gebuehrenAenderung,
    gebuehrenUebersicht: gebuehrenUebersicht,
    netto: netto, nettoSpiel: nettoSpiel, uebergreifendZeigen: uebergreifendZeigen,
    rechnungBezahlt: rechnungBezahlt, rechnungOffen: rechnungOffen, rechnungEntfallen: rechnungEntfallen, rechnungZu: rechnungZu, rechnungenOffenSumme: rechnungenOffenSumme,
    fehlendeHaken: fehlendeHaken, hakenAusCache: hakenAusCache, rechnungenLaden: rechnungenLaden,
    nachDemSpiel: nachDemSpiel, wegBand: wegBand, rgBaubar: rgBaubar,
    rechnungenVergessen: rechnungenVergessen,
    vereinHaupt: vereinHaupt, vereinKanon: vereinKanon, vereinAnschrift: vereinAnschrift, hallenVorschlag: hallenVorschlag,
    vereinAliaseSetzen: vereinAliaseSetzen, vereinNaechster: vereinNaechster,
    umwegFuer: umwegFuer, umwegText: umwegText, fahrZeiten: fahrZeiten,
    luckenSatz: luckenSatz,
    absenderAus: absenderAus, rechnungStamm: rechnungStamm, belegKandidaten: belegKandidaten, belegName: belegName, belegDateiname: belegDateiname, sichererName: sichererName, dateiIstBild: dateiIstBild, hinweisAenderung: hinweisAenderung, hinweisStand: hinweisStand, hinweisThemen: hinweisThemen, seiteSchieben: seiteSchieben, rechnungSichern: rechnungSichern, rechnungenNachreichen: rechnungenNachreichen, erinnerungText: erinnerungText, rechnungenOhneSpiele: rechnungenOhneSpiele,
    debSatz: debSatz, debGesamt: debGesamt, debTagesFaktor: debTagesFaktor, zeitzuschlagAn: zeitzuschlag,
    ordnungFuer: ordnungFuer,
    mailVorschlag: mailVorschlag, geraetSchluessel: geraetSchluessel, mappeJahr: mappeJahr, MAPPE_HINWEISE: MAPPE_HINWEISE
  };

  return { nutzungSenden: nutzungSenden, oeffnen: oeffnen, bereit: bereit, angemeldet: angemeldet, pruefstand: pruefstand, mitteilungenSchritte: mitteilungenSchritte,
           sperrenAm: sperrenAm, gesuchAnlegen: gesuchAnlegen, offeneAbrechnungen: offeneAbrechnungen,
           offeneRechnungen: offeneRechnungen, geldZeigen: geldZeigen,
           jahresmappeStand: jahresmappeStand, jahresmappeZeigen: jahresmappeZeigen,
           notizZurHalle: notizZurHalle, extrasLaden: extrasLaden, spielExtras: spielExtras, abfahrt: abfahrt, zaehler: zaehler, hallenHinweise: hallenHinweise, hallenKurz: hallenKurz, heimat: heimat, obmann: obmann, termine: termine,
           einstellungenSpeichern: einstellungenSpeichern, radar: radar, angebotMachen: angebotMachen,
           kontakteFuer: kontakteFuer, nummernFuer: nummernFuer, hinweisAnzahl: hinweisAnzahl, kontoRendern: kontoRendern, kontaktVon: kontaktVon, istAdmin: istAdmin, adminRecht: adminRecht, tresorSchluessel: tresorSchluessel, tresorArchivSchluessel: tresorArchivSchluessel, hallenBewertung: hallenBewertung, hallenSteckbrief: hallenSteckbrief, meineBewertungen: meineBewertungen, hallenWertungen: hallenWertungen, bewPuck: bewPuck, puckLeiste: puckLeiste, adminSprung: adminSprung, ortZuordnenFeld: ortZuordnenFeld, halleFalschKnopf: halleFalschKnopf, fehlerMelden: fehlerMelden, gesehenLaden: gesehenLaden, gesehenMelden: gesehenMelden, spielStatusLaden: spielStatusLaden, spielStatusSetzen: spielStatusSetzen, statistikLaden: statistikLaden, kontoKurz: kontoKurz, geraetLeeren: geraetLeeren, rechnungSprung: rechnungSprung, rechnungOeffnen: rechnungOeffnen, korrekturSpeichern: korrekturSpeichern, spielManuellLoeschen: spielManuellLoeschen,
           mitfahrtenFuer: mitfahrtenFuer, mitfahrtSetzen: mitfahrtSetzen, istDeb: istDeb, umwegText: umwegText, umwegRoute: umwegRoute, fahrZeiten: fahrZeiten, mitfahrtBlock: mitfahrtBlock, telefonVon: telefonVon, spielzeiten: spielzeiten, rechnungEinlesen: rechnungEinlesen, bilder: bilder, bildVon: bildVon, vitrinen: vitrinen, vitrineVon: vitrineVon, abzeichenMelden: abzeichenMelden, abzeichenSeltenheit: abzeichenSeltenheit, rufnameVon: rufnameVon, wohnortVon: wohnortVon, vorschlaegeFuer: vorschlaegeFuer, abrechnungSprung: abrechnungSprung, archivAusDb: archivAusDb, wohnortEigen: wohnortEigen, notizenFuerSuche: notizenFuerSuche, zugang: zugang, darfKorrigieren: darfKorrigieren, ersatzDaten: ersatzDaten, rechnungZurueck: rechnungZurueck, antrittsstaerken: antrittsstaerken,
           darfAlleSpiele: darfAlleSpiele, darfFremdeStatistik: darfFremdeStatistik, weiterfahrt: weiterfahrt, portalZugang: portalZugang, funktionSetzen: funktionSetzen,
           // Die Spielseite zeigt sie jetzt selbst - fuer alte Spiele ist
           // die Abrechnungskarte kein Weg mehr.
           ausfallZeile: ausfallZeile, dokumenteZeile: dokumenteZeile, rechnungBeimAbgeben: rechnungBeimAbgeben, rechnungenOhneSpiel: rechnungenOhneSpiel, rechnungAustragenFragen: rechnungAustragenFragen };
})();
