// Klicktest in drei Teilen.
//
// 1. Ansehen: alle Seiten bei 375 px, einmal als Mitglied, einmal als
//    Betreiber. Schlaegt fehl bei Fehlern im Seitencode (pageerror,
//    "Uncaught", "is not defined", "is not a function") und bei
//    waagerechtem Ueberlauf. Zu kleine Tippflaechen werden nur genannt -
//    gemessen ohne ::after, das wuerde die Kopfknoepfe falsch melden.
// 2. Layout (Fassung 366, layout.js): alle Seiten in vier Breiten, hell und
//    dunkel, dazu einmal mit grosser Handyschrift. Findet schiefe Reihen, klebende und abgeschnittene Knoepfe,
//    Auswahlfelder ohne Pfeil und Text, den man kaum lesen kann.
// 3. Antippen (Fassung 358, durchtippen.js): auf jeder Seite jeden Knopf
//    einmal, als Betreiber mit allen Extras, als Mitglied ohne und ohne
//    Konto. Findet Fehler, die erst beim Tippen kommen, und was dabei aus
//    dem Bild rutscht. Der Layout-Waechter sieht dabei jeden Zustand an.
//
// Warum: node --check und die Rechentests sehen keinen freien Namen und
// keinen Fehler, der erst beim Aufruf einer Seite kommt. "seit is not
// defined" lag zwoelf Fassungen lang draussen, "Hinweis zur Abrechnung
// nachlesen" warf, bis es ein Mitglied meldete.
//
// Aufruf: node tests/klicktest/klicktest.mjs <ordner> [layout [#seite] | freigeben]
// <ordner> ist die mit attrappe.py vorbereitete Kopie von docs/. Mit
// "layout" laeuft nur der zweite Teil, auf Wunsch nur fuer eine Seite.
import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { berichte } from "./berichte.mjs";

const ORDNER = path.resolve(process.argv[2] || "");
// "#spielplan" und "#kollegen" standen bis Fassung 365 hier. Die App kennt
// beide nicht und zeigt dann den Start: der Spielplan war nie im Test.
const ZIELE = ["#start", "#plan", "#mitglieder/kollegen", "#statistik", "#archiv", "#aenderungen", "#karte",
  "#karte/meine", "#mitglieder/abrechnung", "#mitglieder/info", "#mitglieder/notizen", "#mehr",
  "#einstellungen", "#mitfahren", "#regeln", "#rechner", "#spiel/s0", "#spiel/s10",
  "#statistik/kollege-zwei", "#archiv/alle", "#portal", "#portal/deb", "#portal/ligen", "#mitglieder/admin", "#start"];
const BEREICHE = ["freischaltung", "funktionen", "nutzung", "korrekturen", "einsaetze", "saison", "hallen", "verband", "zeiten", "push", "laeufe", "datenbank", "abzeichen", "kollegen", "kollegen/kollege-zwei", "vereine", "vereine/EC%20Alt", "system"];
// Was der Layout-Waechter zusaetzlich ansieht
const AUCH = ["#mitglieder/notizen/s0", "#karte/pucks", "#mitglieder/tausch", "#mitglieder/frei", "#mitglieder/profil", "#halle/sporthalle-nord", "#kollege-zwei",
  "#mitteilungen", "#status", "#versionen", "#suche", "#liga", "#strafen", "#rekorde", "#spiele", "#liga/Senioren%20RLW", "#bericht/b4", "#bericht/b3", "#bericht/gibt-es-nicht"].concat(BEREICHE.map((b) => "#mitglieder/admin/" + b));
const WAECHTER = fs.readFileSync(new URL("./layout.js", import.meta.url), "utf8");
const NUR_LAYOUT = process.argv[3] === "layout", NUR_FREIGABE = process.argv[3] === "freigeben", NUR_SEITE = process.argv[4] || "";
const SCHLIMM = /Uncaught|ReferenceError|TypeError|is not defined|is not a function|Cannot read prop/;
if (!fs.existsSync(path.join(ORDNER, "index.html"))) {
  console.error("Aufruf: node tests/klicktest/klicktest.mjs <Kopie von docs/, vorbereitet mit attrappe.py>");
  process.exit(2);
}
// Extras und Funktionen stehen als Listen in app.js: [Schluessel, Name, …].
// Als Betreiber sind hier alle an, als Mitglied gilt, was von Haus aus an
// ist. Ohne das zeigten "Tausch" und "Frei" nur die Abrechnung.
const APP = fs.readFileSync(path.join(ORDNER, "app.js"), "utf8");
function schluessel(liste) {
  const block = APP.split(`var ${liste} = [`)[1]; if (!block) throw new Error(`${liste} steht nicht mehr in app.js`);
  return [...block.split(/\n {2}\];/)[0].matchAll(/^\s*\["([a-z_]+)"/gm)].map((m) => m[1]);
}
const EXTRAS = schluessel("EXTRAS"), FUNKTIONEN = schluessel("FUNKTIONEN");
const MITGLIED = { name: "Mitglied", konto: true, admin: false, extras: [], funktionen: [] };
const BETREIBER = { name: "Betreiber", konto: true, admin: true, extras: EXTRAS, funktionen: FUNKTIONEN };
// Version 1.79: was nach dem Freigeben gilt. Bis dahin lief jede Beta nur als
// Betreiber durch den Test, nie so, wie ein Mitglied sie danach bekommt.
const BETAS = [...APP.matchAll(/^\s*\["([a-z_]+)".*"beta"\],?\s*$/gm)].map((m) => m[1]);
const FREIGEGEBEN = { ...MITGLIED, name: "Mitglied nach Freigabe", funktionen: BETAS };
const WARTET = { ...MITGLIED, name: "Wartet auf Freischaltung", wartet: true };
const GAST = { name: "Ohne Konto", konto: false, admin: false, extras: [], funktionen: [] };

// Antippen: was lange dauert, bekommt seinen eigenen Lauf
const LAEUFE = [
  [BETREIBER, ["#mitglieder/admin"]],
  [BETREIBER, ["#mitglieder/abrechnung", "#statistik"]],
  [BETREIBER, ["#einstellungen", "#mitglieder/kollegen"]],
  [BETREIBER, ["", "#spiel/s10", "#spiel/s0", "#karte/stempel"]],
  [BETREIBER, ["#plan", "#archiv", "#aenderungen", "#mitfahren"]],
  [BETREIBER, ["#mitglieder/tausch", "#mitglieder/info", "#mitglieder/notizen", "#mitglieder/notizen/s0", "#mitglieder/profil"]],
  [BETREIBER, ["#mitglieder/frei", "#rechnung/s4", "#halle/sporthalle-nord", "#karte/pucks"]],
  [BETREIBER, ["#portal", "#portal/deb", "#portal/ligen"]],
  [BETREIBER, ["#regeln", "#rechner", "#mehr", "#mitteilungen", "#kollege-zwei", "#liga", "#rekorde"]],
  [BETREIBER, ["#spiele", "#strafen", "#liga/Senioren%20RLW", "#bericht/b4", "#bericht/b6"]],
  [MITGLIED, ["", "#mitglieder/abrechnung", "#mehr"]],
  [MITGLIED, ["#einstellungen", "#statistik", "#spiel/s10"]],
  [FREIGEGEBEN, ["#mehr", "#statistik", "#spiel/s10", "#spiel/s11", "#spiel/s0", "#liga/Senioren%20RLW", "#versionen"]],
  [FREIGEGEBEN, ["#strafen", "#rekorde", "#liga", "#bericht/b4", "#regeln"]],
  [FREIGEGEBEN, ["#einstellungen", "#mitglieder/notizen", "#mitglieder/notizen/s0", "#halle/sporthalle-nord", "#mitglieder/kollegen", "#archiv"]],
  [WARTET, ["#mitglieder/abrechnung"]],
  // Ohne Konto zeigt jede Adresse dieselbe Anmeldeseite
  [GAST, [""]]
];
const KNOEPFE_JE_SEITE = 260, MINUTEN_JE_LAUF = 12, NEBENEINANDER = 4;
// Eigener kleiner Server: der von Python nimmt nur fuenf Verbindungen auf
// einmal an, bei vier Laeufen nebeneinander fehlten dann Dateien.
const ART = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", ics: "text/calendar", webmanifest: "application/manifest+json" };
const server = http.createServer((frage, antwort) => {
  let p = decodeURIComponent(frage.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const datei = path.join(ORDNER, p);
  if (!datei.startsWith(ORDNER + path.sep) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) { antwort.writeHead(404); antwort.end(); return; }
  antwort.writeHead(200, { "Content-Type": ART[p.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-cache" });
  antwort.end(fs.readFileSync(datei));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const BASIS = `http://localhost:${server.address().port}/`;

const fehler = [], hinweise = [], layout = new Map();
const browser = await chromium.launch();

async function oeffnen(rolle, opt) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, locale: "de-DE", timezoneId: "Europe/Berlin", ...opt });
  // Der Layout-Waechter kommt so auch in den Rahmen, in dem getippt wird.
  // Nachladen per eval verbietet dort die Inhaltsregel der App, zu Recht.
  await ctx.addInitScript({ content: WAECHTER });
  const seite = await ctx.newPage();
  seite.on("pageerror", (e) => fehler.push(`${rolle.name}: ${e.message}`));
  seite.on("console", (m) => { if (m.type() === "error" && SCHLIMM.test(m.text())) fehler.push(`${rolle.name}: ${m.text()}`); });
  // Die Anleitung liegt unter derselben Adresse, hat aber nichts mit dem
  // Speicher der App zu tun - hier laesst er sich in Ruhe fuellen.
  await seite.goto(BASIS + "tutorial/");
  await seite.evaluate((r) => {
    localStorage.clear();
    localStorage.setItem("tour-start", "1");
    localStorage.setItem("profil", JSON.stringify({ slug: "probe-person", name: "Person, Probe", gesehen: {}, begonnen: true }));
    r.extras.forEach((k) => localStorage.setItem("extra-" + k, "1"));
    if (!r.konto) return;
    Object.keys(r.berichte).forEach((k) => localStorage.setItem(k, JSON.stringify(r.berichte[k])));
    const einstellungen = {};
    r.extras.forEach((k) => { einstellungen["extra-" + k] = "1"; });
    const vor = (tage) => new Date(Date.now() - tage * 86400000).toISOString().slice(0, 10);
    const rechnung = (id, tage, spiel, rest) => Object.assign({ id, user_id: "u1", nummer: "2026-" + id.slice(1), datum: vor(tage),
      verein: "Verein " + id, betrag: 85, kennungen: [spiel], felder: { name: "Person, Probe", verein: "Verein " + id, zeilen: [] }, gezahlt_am: null }, rest);
    localStorage.setItem("tour-konto", "1");
    if (r.wartet) { localStorage.setItem("mock_wartet", "1"); sessionStorage.setItem("entzogen", "1"); }
    localStorage.setItem("mock_session", JSON.stringify({ id: "u1", email: "probe@example.test" }));
    localStorage.setItem("mock_funktionen", JSON.stringify(r.funktionen.map((k) => ({ schluessel: k, aktiv: true }))));
    localStorage.setItem("mock_profile", JSON.stringify([{ id: "u1", slug: "probe-person", name: "Person, Probe",
      freigeschaltet: !r.wartet, admin: r.admin, rechte: [], einstellungen,
      // Stand bis 1.80 unter einstellungen: der Test sah statt der Abrechnung nur "Bevor es losgeht"
      abrechnung_ok: "2026-09-01T10:00:00Z", abrechnung_ok_fassung: 99, heimat_lat: 51.25, heimat_lon: 7.15 }]));
    // Bezahlt, Spiel abgesagt, lange offen, entfallen - die vier Zeilen, die
    // verschiedene Knoepfe haben
    localStorage.setItem("mock_rechnungen", JSON.stringify([rechnung("r1", 3, "s1", { gezahlt_am: vor(2) }), rechnung("r2", 9, "s2"),
      rechnung("r3", 45, "s6", { felder: { name: "Person, Probe", verein: "Verein r3", zeilen: [], offen_gehalten: true } }),
      rechnung("r4", 20, "s3", { felder: { name: "Person, Probe", zeilen: [], entfallen: vor(10) } })]));
    // Portal: eins von esrw.de wiedererkannt (s10), eins mit anderer Uhrzeit
    // (s11), ein Turnier, eins ohne Termin, eins abgesagt
    const heute = (stunden) => { const d = new Date(); d.setMinutes(0, 0, 0); return new Date(d.getTime() + stunden * 3600000).toISOString(); };
    const spiel = (id, stunden, liga, heim, gast, rest) => Object.assign({ id, quelle: "ehv", region: true, liste: "/l/", liga, liga_lang: liga, art: "spiel", beginn: stunden === null ? null : heute(stunden), zeit_offen: false,
      heim, gast, teams: "", ort: "Probestadt, Sporthalle Nord", abgesagt: false, weg: false }, rest);
    const spiele = [spiel("p1", 3, "DNL Division 1", "ESV Beispiel", "EHC Vorlage"), spiel("p2", 218, "U17 Oberliga", "SV Ost", "TuS West"), spiel("p3", 218, "U15 RLB", "EC Probe", "EV Muster"),
      spiel("p4", 220, "U11 LL Lila", "GSC Moers", "", { art: "turnier", teams: "EC Probe, EV Muster" }), spiel("p5", null, "U13 RLB", "EC Alt", "EV Neu"), spiel("p6", 221, "U13 RLB", "EC Alt", "EV Neu", { abgesagt: true })];
    for (let i = 0; i < 70; i++) spiele.push(spiel("q" + i, 240 + i * 8, "U15 LL", "EC Nord " + i, "EV Sued " + i));
    // DEB: eins bei uns, eins weit weg
    spiele.push(spiel("d1", 218, "DNL III Nord", "EV Probe", "EC Fern", { quelle: "deb" }), spiel("d2", 219, "Oberliga Süd", "EC Fern", "EV Weit", { quelle: "deb", region: false }));
    const geaendert = (spiel, quelle, art, stunden) => ({ spiel, quelle, art, am: heute(-3), vorher_beginn: stunden === undefined ? null : heute(stunden), vorher_offen: false, vorher_ort: "Altstadt, Halle 1" });
    localStorage.setItem("mock_portal_aenderungen", JSON.stringify([geaendert("p3", "ehv", "verlegt", 100), geaendert("p3", "ehv", "halle"), geaendert("q1", "ehv", "neu"), geaendert("d1", "deb", "verlegt", 100)]));
    localStorage.setItem("mock_portal_spiele", JSON.stringify(spiele));
    // Nutzung: fuenf Wochen, jede Seite anders oft
    localStorage.setItem("mock_nutzung", JSON.stringify([0, 7, 14, 21, 28].flatMap((t) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - t);
      const w = d.toISOString().slice(0, 10); return [["besuch", 40], ["start", 38], ["plan", 25], ["spiel", 19], ["abrechnung", 8], ["k_anfahrt", 6], ["rechner", t ? 0 : 1]].map(([s, n]) => ({ woche: w, schluessel: s, besuche: n, aufrufe: n * 2 })); })));
    localStorage.setItem("mock_portal_lauf", JSON.stringify([{ id: 1, geholt: heute(-5), spiele: spiele.length, listen: 12, leer: ["U15 Turnier"] }, { id: 2, geholt: heute(-60), spiele: 2, listen: 5, leer: [] }]));
    localStorage.setItem("mock_portal_meldungen", JSON.stringify([{ user_id: "u2", slug: "kollege-zwei", spiel: "p3", status: "kann", notiz: "ab 14 Uhr", geaendert: heute(-48) }, { user_id: "u3", slug: "dritte-person", spiel: "p3", status: "nicht", notiz: "" }]));
    // Eine Liga begrenzt, eine ausgewaehlt und offen; im Archiv steht, wer sie schon gepfiffen hat
    localStorage.setItem("mock_portal_ligen", JSON.stringify([{ liga: "U15 RLB", quelle: "ehv", begrenzt: true }, { liga: "U13 RLB", quelle: "ehv", begrenzt: false }, { liga: "U20 RL", quelle: "ehv", begrenzt: true }]));
    localStorage.setItem("mock_portal_liga_sr", JSON.stringify([{ liga: "U15 RLB", slug: "kollege-zwei" }, { liga: "U15 RLB", slug: "probe-person" }, { liga: "U13 RLB", slug: "vierte-kraft" }]));
    if (!localStorage.getItem("mock_spiele_archiv")) localStorage.setItem("mock_spiele_archiv", JSON.stringify(["U15 RLB", "U15 LL", "U11 LL Rot"].map((liga, i) => ({ kennung: "alt" + i, saison: "2026/27", beginn: heute(-400 - i),
      liga, paarung: "EC Alt - EV Neu", halle: "Halle Ost", system: 2, slugs: ["dritte-person", "vierte-kraft"], besetzung: [{ name: "Person, Dritte", slug: "dritte-person", rolle: "SR" }, { name: "Kraft, Vierte", slug: "vierte-kraft", rolle: "SR" }] }))));
    localStorage.setItem("mock_portal_tage", JSON.stringify([{ user_id: "u3", slug: "dritte-person", datum: spiele[1].beginn.slice(0, 10), status: "kann", notiz: "" }]));
    // Hallenhinweise, Belege und ein Dokument (2.01): vorher sah der Test davon nur leere Listen
    localStorage.setItem("mock_hallen_notizen", JSON.stringify([
      { id: "h1", user_id: "u1", slug: "probe-person", name: "Person, Probe", halle: "Sporthalle Nord", text: "Parken hinter der Halle", angelegt: heute(-900), offiziell: false },
      { id: "h2", user_id: "u2", slug: "kollege-zwei", name: "Kollege, Zwei", halle: "Sporthalle Nord", text: "Eingang links", angelegt: heute(-700), offiziell: true },
      { id: "h3", user_id: "u1", slug: "probe-person", name: "Person, Probe", halle: "Halle Ost", text: "Baustelle an der Zufahrt", angelegt: heute(-2000), gilt_bis: vor(30), offiziell: false }]));
    localStorage.setItem("mock_hallen_bestaetigt", JSON.stringify([{ id: "hb1", hinweis: "h2", user_id: "u3", am: heute(-48) }]));
    const bild = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const belege = ["u1/s0/1_Parken_4-50_EUR.png", "u1/s0/2_Maut.pdf"];
    localStorage.setItem("mock_datei_belege/" + belege[0], bild); localStorage.setItem("mock_datei_dokumente/u1/s0/3_Bericht.png", bild);
    localStorage.setItem("mock_einsaetze", JSON.stringify([{ id: "e1", user_id: "u1", kennung: "s0", beginn: heute(-24), liga: "Landesliga Herren", paarung: "TuS Probe - SV Muster", halle: "Sporthalle Nord", rolle: "SR", km: 40, km_satz: 0.3, auslagen: 4.5, belege },
      // Kilometer noch zur frueheren Halle (km_halle)
      { id: "e2", user_id: "u1", kennung: "s4", beginn: heute(-300), liga: "DNL Division 1", paarung: "TSG Nord - SV Sued", halle: "Eisstadion West", rolle: "SR", km: 99.9, km_satz: 0.3, verguetung: 60 }]));
    localStorage.setItem("mock_spiel_dokumente", JSON.stringify([{ id: "d1", user_id: "u1", name: "Person, Probe", kennung: "s0", beginn: heute(-24), paarung: "TuS Probe - SV Muster", slugs: ["probe-person"], art: "Spielbericht", titel: "Bericht.png", pfad: "u1/s0/3_Bericht.png", groesse: 70, angelegt: heute(-20) }]));
    localStorage.setItem("mock_spiel_korrekturen", JSON.stringify([{ kennung: "s2", abgesagt: true }]));
  }, { ...rolle, berichte: berichte() });
  return { ctx, seite };
}

// ------------------------------------------------------------- 1. Ansehen
for (const rolle of NUR_LAYOUT || NUR_FREIGABE ? [] : [MITGLIED, FREIGEGEBEN, BETREIBER]) {
  const { ctx, seite } = await oeffnen(rolle);
  await seite.goto(BASIS);
  await seite.waitForTimeout(3500);
  for (const ziel of ZIELE) {
    await seite.evaluate((h) => { location.hash = h; }, ziel);
    await seite.waitForTimeout(1000);
    const m = await seite.evaluate(() => {
      const klein = [].slice.call(document.querySelectorAll("button, a[href], input, select, summary"))
        .filter((e) => { const r = e.getBoundingClientRect(); return e.offsetParent && r.height && r.height < 40; })
        .map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30));
      const z = document.getElementById("kopf-zurueck");
      return { zurueck: !!(z && z._weg && z.offsetParent), ansicht: document.documentElement.getAttribute("data-ansicht"), breit: document.documentElement.scrollWidth, fenster: window.innerWidth, klein };
    });
    if (m.breit > m.fenster + 1) fehler.push(`${rolle.name} ${ziel}: waagerechter Ueberlauf (${m.breit} > ${m.fenster} px)`);
    // Eine unbekannte Adresse zeigt den Start, und alles sieht gut aus
    if (rolle.admin && m.ansicht === "detail" && ziel !== "#start") fehler.push(`${ziel}: diese Adresse kennt die App nicht, sie zeigt den Start`);
    // Vorgabe seit 1.94: ein Pfeil auf jeder Seite ausser Start
    if (m.zurueck === (m.ansicht === "detail")) fehler.push(`${rolle.name} ${ziel}: ${m.zurueck ? "Zurueck-Pfeil auf Start" : "kein Zurueck-Pfeil"}`);
    if (m.klein.length) hinweise.push(`${rolle.name} ${ziel}: ${m.klein.length} Tippflaeche(n) unter 40 px: ${m.klein.slice(0, 4).join(" | ")}`);
  }
  await ctx.close();
}
if (!NUR_LAYOUT && !NUR_FREIGABE) console.log(`Angesehen: ${ZIELE.length} Seiten x 3 Rollen.`);

// ------------------------------------------------------------ 1a. Zweimal
// Beim zweiten Besuch darf nichts doppelt dastehen (bis 2.06 die offiziellen
// Hinweise auf der Hallenseite, sogar von der Halle davor), und wer schnell
// weitergeht, darf nicht auf der alten Seite landen (Abrechnung ueber Info).
if (!NUR_LAYOUT && !NUR_FREIGABE) {
  const { ctx, seite } = await oeffnen(BETREIBER, { serviceWorkers: "block" });
  await seite.goto(BASIS); await seite.waitForTimeout(3500);
  const besuch = async (ziel, ms) => {
    await seite.evaluate((h) => { location.hash = h; }, ziel); await seite.waitForTimeout(ms);
    return seite.evaluate(() => { const n = {}; document.querySelectorAll("main .hinweis, main .karte > h3, main .karte > h4, main .falt-titel").forEach((e) => { if (e.offsetParent) { const t = e.innerText.trim(); n[t] = (n[t] || 0) + 1; } }); return n; });
  };
  const seiten = [...new Set(ZIELE.concat(AUCH))].filter((z) => !/admin|start/.test(z)), erst = {};
  for (const z of seiten) erst[z] = await besuch(z, 900);
  for (const z of seiten) {
    const jetzt = await besuch(z, 900);
    Object.keys(jetzt).filter((t) => t && erst[z][t] && jetzt[t] > erst[z][t]).forEach((t) => fehler.push(`${z}: beim zweiten Oeffnen steht „${t.slice(0, 60)}“ ${jetzt[t]}-mal da`));
  }
  await seite.reload(); await seite.waitForTimeout(3500);
  for (const ms of [200, 500, 900]) {
    await besuch("#mitglieder/abrechnung", ms); await besuch("#mitglieder/info", 2500);
    if (await seite.evaluate(() => !!document.querySelector("main .mg-schritt"))) fehler.push(`#mitglieder/info: nach ${ms} ms steht noch die Abrechnung da`);
  }
  // Geaendertes Formular (2.11): erst fragen, "Hier bleiben" behaelt die Eingabe
  await besuch("#mitglieder/profil", 1500);
  // Seit 2.26 speichert das Profil jedes Feld selbst; eine getippte, nicht
  // gewaehlte Adresse ist das Einzige, was noch verloren gehen kann
  await seite.getByPlaceholder("z. B. Alex").fill("Probe"); await besuch("#mehr", 900); await besuch("#mitglieder/profil", 1500);
  if (await seite.getByPlaceholder("z. B. Alex").inputValue() !== "Probe" || await seite.evaluate(() => !!document.querySelector(".frage-blatt.offen"))) fehler.push("#mitglieder/profil: der Rufname speichert sich nicht von selbst");
  const ADRESSE = "z. B. Musterstr. 1, 45127 Essen";
  await seite.getByPlaceholder(ADRESSE).fill("Probeweg");
  const knopf = async (art) => { await seite.evaluate((a) => { const k = document.querySelector(`.frage-blatt.offen .${a}`); if (k) k.click(); }, art); await seite.waitForTimeout(900); return seite.evaluate(() => location.hash); };
  await besuch("#plan", 700);
  if (!await seite.evaluate(() => !!document.querySelector(".frage-blatt.offen"))) fehler.push("#mitglieder/profil: geaendertes Formular verlassen, keine Nachfrage");
  else {
    if (await knopf("frage-nein") !== "#mitglieder/profil" || await seite.getByPlaceholder(ADRESSE).inputValue() !== "Probeweg") fehler.push("#mitglieder/profil: „Hier bleiben“ behaelt Seite oder Eingabe nicht");
    await besuch("#plan", 700);
    if (await knopf("frage-ja") !== "#plan" || !await seite.evaluate(() => !!document.querySelector("#plan:not(.versteckt)"))) fehler.push("#mitglieder/profil: „Verwerfen“ fuehrt nicht weiter");
    await seite.evaluate(() => { const b = document.querySelector("#toast button"); if (b) b.click(); }); await seite.waitForTimeout(3500);
    if (await seite.evaluate(() => { const f = document.querySelector('.adress-feld input'); return location.hash + "|" + (f && f.value); }) !== "#mitglieder/profil|Probeweg") fehler.push("#mitglieder/profil: „Rückgängig“ holt die verworfene Eingabe nicht zurueck");
  }
  // Zurueck aus einem Bereich der Pflege fuehrt zur Uebersicht (bis 2.22
  // fuehrte es ganz hinaus, und "Admin" oeffnete danach den alten Bereich)
  // Das Profil von eben ist noch geaendert: erst die Nachfrage wegraeumen, sonst
  // steht sie vor jeder weiteren Seite (Lauf 42)
  await besuch("#mehr", 900);
  await seite.evaluate(() => { const k = document.querySelector(".frage-blatt.offen .frage-ja"); if (k) k.click(); }); await seite.waitForTimeout(900);
  await besuch("#mitglieder/admin", 2500); await besuch("#mitglieder/admin/hallen", 1500);
  const pflege = () => seite.evaluate(() => `${location.hash} ${document.querySelector(".admin-start") ? "Uebersicht" : document.querySelector(".admin-bereich") ? "Bereich" : "nichts"}`);
  if (await pflege() !== "#mitglieder/admin/hallen Bereich") fehler.push(`#mitglieder/admin/hallen: zeigt ${await pflege()}`);
  await seite.goBack(); await seite.waitForTimeout(1500);
  if (await pflege() !== "#mitglieder/admin Uebersicht") fehler.push(`#mitglieder/admin/hallen: Zurueck zeigt ${await pflege()}`);
  // Seit 2.24 geht es eine Stufe tiefer: der Pfeil fuehrt zur Liste, nicht zur Uebersicht
  await besuch("#mitglieder/admin/kollegen", 1500); await besuch("#mitglieder/admin/kollegen/kollege-zwei", 2000);
  await seite.evaluate(() => document.getElementById("kopf-zurueck").click()); await seite.waitForTimeout(1500);
  if (await pflege() !== "#mitglieder/admin/kollegen Bereich") fehler.push(`#mitglieder/admin/kollegen/…: Pfeil zurueck zeigt ${await pflege()}`);
  await ctx.close();
  console.log(`Zweimal geoeffnet: ${seiten.length} Seiten.`);
}

// ------------------------------------------------------------ 1b. Freigeben
// Der Admin gibt jede Beta einzeln frei, so wie er es taete; danach oeffnet ein
// Mitglied mit genau diesem Stand die Seite, um die es geht.
const BETA_SEITE = { spielende: "#spiel/s11", dokument_push: "#einstellungen", rechnungen_offline: "#mitglieder/abrechnung", spieltag_karte: "#start", spieltag_kette: "#start", hallen_besuche: "#halle/sporthalle-nord", km_halle: "#mitglieder/abrechnung", halle_vorschlag: "#spiel/s0", halle_erstmals: "#spiel/s0", zeit_vorschlag: "#spiel/s11", vorschlag_zurueck: "#spiel/s11", plan_tag: "#plan", route_heim: "#spiel/s10", notiz_halle: "#spiel/s10", notiz_knoepfe: "#spiel/s10", aenderung_karte: "#plan", halle_melden: "#spiel/s11", halle_herkunft: "#spiel/s11", mappe_scans: "#mitglieder/notizen/s0", seiten_ordnen: "#mitglieder/notizen/s0", mappe_leiste: "#mitglieder/notizen/s0", hinweis_stimmt: "#halle/sporthalle-nord", hinweis_symbole: "#halle/sporthalle-nord", hallen_eigene: "#halle/sporthalle-nord", kurz_lage: "#regeln", seite_nachreichen: "#mitglieder/notizen", beleg_bilder: "#mitglieder/abrechnung", beleg_stapel: "#mitglieder/abrechnung", zeitleiste_gross: "#bericht/b4", absprachen_zeilen: "#spiel/s10", kopf_spiel: "#spiel/s10", start_anpassen: "#start", plan_ansichten: "#plan", plan_standard: "#plan", spielseite: "#spiel/s11", spielbericht: "#bericht/b4", ligaseite: "#liga", strafstatistik: "#strafen", rekorde: "#rekorde", zeitleiste: "#bericht/b4",
  strafprofil: "#statistik", meine_zahlen: "#statistik", vorgeschichte: "#spiel/s11", regelbuch: "#regeln", strafcodes: "#regeln", kurzregeln: "#regeln", papierkorb: "#einstellungen",
  meinedaten: "#einstellungen", kollegen_az: "#mitglieder/kollegen", hallen_bis: "#halle/sporthalle-nord", ersatz_mehrere: "#spiel/s0", gesamtplan: "#spiele",
  paarung_umbruch: "#plan", kurzmenue: "#plan", abrechnung_ruhig: "#mitglieder/abrechnung", jahresmappe: "#mitglieder/abrechnung",
  abrechnung_kommend: "#mitglieder/abrechnung", nutzung: "#einstellungen",
  abrechnung_werkzeuge: "#mitglieder/abrechnung", diagramme: "#statistik" };
async function freigeben(k) {
  const a = await oeffnen({ ...BETREIBER, funktionen: [] }, { serviceWorkers: "block" });
  await a.seite.goto(BASIS + "#mitglieder/admin/funktionen"); await a.seite.waitForTimeout(3500);
  const n = await a.seite.evaluate((i) => { const b = document.querySelectorAll(".beta-frei"), x = document.querySelector(`.beta-frei[data-beta="${i}"]`); if (x) x.click(); return b.length; }, k);
  if (n !== BETAS.length) { fehler.push(`Freigeben: ${n} Knoepfe fuer ${BETAS.length} Betas`); await a.ctx.close(); return; }
  await a.seite.waitForTimeout(700);
  await a.seite.evaluate(() => { const j = document.querySelector(".frage-blatt.offen .frage-ja"); if (j) j.click(); });
  await a.seite.waitForTimeout(700);
  const an = await a.seite.evaluate(() => JSON.parse(localStorage.getItem("mock_funktionen") || "[]").filter((z) => z.aktiv).map((z) => z.schluessel));
  await a.ctx.close();
  if (!an.includes(k)) { fehler.push(`Freigeben ${k}: steht danach nicht in der Tabelle`); return; }
  const m = await oeffnen({ ...MITGLIED, name: `Mitglied, nur ${k} frei`, funktionen: an }, { serviceWorkers: "block" });
  const ziel = BETA_SEITE[k] || "#start";
  if (process.argv[3] === "freigeben") console.log(`  ${k}: frei ${an.join(", ")}`);
  await m.seite.goto(BASIS); await m.seite.waitForTimeout(2500);
  await m.seite.evaluate((h) => { location.hash = h; }, ziel); await m.seite.waitForTimeout(1800);
  const r = await m.seite.evaluate(() => ({ hash: location.hash, marke: document.querySelectorAll(".beta-marke").length, text: document.body.innerText }));
  if (BETA_SEITE[k] && r.hash !== ziel) fehler.push(`Freigeben ${k}: das Mitglied landet auf ${r.hash} statt ${ziel}`);
  if (r.marke) fehler.push(`Freigeben ${k}: das Mitglied sieht eine Beta-Marke`);
  if (/undefined|\bNaN\b/.test(r.text)) fehler.push(`Freigeben ${k}: „undefined“ oder „NaN“ auf ${ziel}`);
  await m.ctx.close();
}
if (!NUR_LAYOUT) {
  const offen = BETAS.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (offen.length) { const k = offen.shift(); try { await freigeben(k); } catch (e) { fehler.push(`Freigeben ${k}: ${e.message.split("\n")[0]}`); } } }));
  console.log(`Freigegeben und als Mitglied angesehen: ${BETAS.length} Betas.`);
}

// -------------------------------------------------------------- 2. Layout
// Derselbe Fund in mehreren Breiten ist eine Zeile
function layoutFund(wo, f, art) {
  const k = wo + f.replace(/-?\d+([.,]\d+)?/g, "#");
  if (!layout.has(k)) layout.set(k, { text: `${wo}: ${f}`, arten: new Set() });
  layout.get(k).arten.add(art);
}
async function ausmessen([breite, thema, schrift]) {
  const { ctx, seite } = await oeffnen(BETREIBER, { viewport: { width: breite, height: breite > 700 ? 900 : 812 }, deviceScaleFactor: 1,
    isMobile: breite < 700, hasTouch: breite < 700, colorScheme: thema, reducedMotion: "reduce", serviceWorkers: "block" });
  await seite.goto(BASIS); await seite.waitForTimeout(3500);
  for (const ziel of [...new Set(ZIELE.concat(AUCH))].filter((z) => !NUR_SEITE || z.includes(NUR_SEITE))) {
    await seite.evaluate((h) => { location.hash = h; }, ziel);
    await seite.waitForTimeout(1500);
    const ohne = await seite.evaluate(() => { const z = document.getElementById("kopf-zurueck"); return !z._weg || !z.offsetParent; });
    if (ohne && ziel !== "#start") layoutFund(ziel, "kein Zurueck-Pfeil im Kopf", String(breite));
    const funde = await seite.evaluate((gross) => {
      // Grosse Textgroesse am Handy, so wie grossTextPruefen() sie erkennt
      if (gross) { document.documentElement.style.fontSize = gross + "px"; document.documentElement.setAttribute("data-grosstext", ""); }
      document.querySelectorAll("main details").forEach((d) => { d.open = true; });
      document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* laeuft endlos */ } });
      // Zum Messen nur die Seite, ohne die Meldung, die gerade verblasst
      const t = document.getElementById("toast"); if (t) t.textContent = "";
      return window.LAYOUT();
    }, schrift || 0);
    funde.forEach((f) => layoutFund(ziel, f, `${breite}${thema === "dark" ? " dunkel" : ""}${schrift ? " grosse Schrift" : ""}`));
  }
  await ctx.close();
}
const masse = NUR_FREIGABE ? [] : [320, 375, 768, 1200].flatMap((b) => [[b, "light"], [b, "dark"]]).concat([[375, "light", 21]]);
await Promise.all(Array.from({ length: 4 }, async () => { while (masse.length) await ausmessen(masse.shift()); }));
console.log("Layout gemessen: 320, 375, 768 und 1200 px, hell und dunkel, dazu 375 px mit grosser Schrift.");

// ------------------------------------------------------------ 3. Antippen
const TIPPEN = fs.readFileSync(new URL("./durchtippen.js", import.meta.url), "utf8");
let klicks = 0;
async function antippen([rolle, seiten]) {
  // Ohne Service Worker: er hielte Dateien des ersten Ladens fest
  const { ctx, seite } = await oeffnen(rolle, { serviceWorkers: "block" });
  const ende = Date.now() + MINUTEN_JE_LAUF * 60000;
  let stand = { stand: "Start", funde: [], layout: [], seiten: [], klicks: 0 };
  try {
    await seite.evaluate(TIPPEN);
    await seite.evaluate(([s, n]) => {
      const d = window.DURCHTIPPEN;
      d.lauf(s, n).catch((e) => { d.funde.push(d.stand + ": Lauf abgebrochen, " + (e.stack || e.message)); d.fertig = true; });
    }, [seiten, KNOEPFE_JE_SEITE]);
    while (!stand.fertig && Date.now() < ende) {
      await seite.waitForTimeout(1000);
      const neu = await Promise.race([
        seite.evaluate(() => { const d = window.DURCHTIPPEN; return !d ? { weg: true } : { fertig: d.fertig, stand: d.stand, funde: d.funde, layout: d.layout, seiten: d.seiten, klicks: d.klicks }; }),
        new Promise((r) => setTimeout(() => r(null), 45000))]);
      if (!neu) { fehler.push(`${rolle.name} ${stand.stand}: die Seite antwortet nicht mehr`); break; }
      // "Zurueck" zaehlt auch die Seite vor der App mit (bis Fassung 356)
      if (neu.weg) { fehler.push(`${rolle.name} ${stand.stand} (oder kurz danach): die App wurde verlassen, vermutlich ueber „Zurück“`); break; }
      stand = neu;
    }
    // Ein langsamer Rechner ist kein Fehler der App
    if (!stand.fertig && Date.now() >= ende) hinweise.push(`${rolle.name} ${seiten.join(" ")}: nicht fertig in ${MINUTEN_JE_LAUF} Minuten, zuletzt ${stand.stand}`);
  } catch (e) { fehler.push(`${rolle.name} ${stand.stand}: Lauf abgerissen, ${e.message.split("\n")[0]}`); }
  stand.funde.forEach((f) => fehler.push(`${rolle.name} ${f}`));
  stand.layout.forEach((f) => { const i = f.indexOf(": "); layoutFund(f.slice(0, i), f.slice(i + 2), "375 beim Antippen"); });
  // Eine Seite ganz ohne Knopf gibt es nicht: dann war sie nicht zu sehen
  stand.seiten.filter((z) => / 0$/.test(z)).forEach((z) => fehler.push(`${rolle.name} ${z.slice(0, -2)}: kein einziger Knopf zu sehen`));
  klicks += stand.klicks;
  console.log(`Angetippt, ${rolle.name}: ${stand.seiten.join(", ")}`);
  await ctx.close();
}
const reihe = NUR_LAYOUT || NUR_FREIGABE ? [] : LAEUFE.slice();
await Promise.all(Array.from({ length: NEBENEINANDER }, async () => { while (reihe.length) await antippen(reihe.shift()); }));
await browser.close();
server.close();

if (!NUR_LAYOUT) console.log(`\nKlicktest: ${klicks} Knoepfe angetippt, ${EXTRAS.length} Extras, ${FUNKTIONEN.length} Funktionen.`);
if (hinweise.length) { console.log("\nHinweise (kein Fehler):"); hinweise.forEach((h) => console.log("  - " + h)); }
layout.forEach((l) => fehler.push(`Layout ${l.text} [${[...l.arten].join(", ")}]`));
const einzeln = [...new Set(fehler)];
if (einzeln.length) {
  console.log(`\n${einzeln.length} Fehler:`);
  einzeln.forEach((f) => console.log("  - " + f));
  fs.writeFileSync("klicktest_alarm.txt", `Klicktest: ${einzeln.length} Fehler auf den Seiten\n` + einzeln.slice(0, 60).map((f) => "  * " + f).join("\n") + "\n");
  process.exit(1);
}
console.log("\nKeine Fehler, kein Ueberlauf, nichts schief.");
process.exit(0);
