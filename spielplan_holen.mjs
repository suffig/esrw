// Spielplaene von EHV NRW und DEB fuer das Portal (Fassung 359, DEB seit 360).
//
// Aufruf (Workflow spielplan.yml):  node spielplan_holen.mjs portal_roh.json <ehv|deb>
//
// Die Ligaseiten zeichnen ihren Spielplan erst im Browser, der EHV mit dem
// Baustein eines Ergebnisdienstes. Den Dienst selbst rufen wir
// nicht auf - der Zugang dort gehoert den Verbaenden. Dieses Skript oeffnet
// die Seiten wie ein Besucher, eine nach der anderen, und liest ab, was
// dasteht. Aufbereiten und speichern macht spielplan_portal.py; hier
// kommen nur die rohen Zeilen heraus, damit sich das Deuten testen laesst.
import fs from "node:fs";
import { chromium } from "playwright";

const QUELLEN = {
  ehv: { basis: "https://ehv-nrw.de", uebersicht: "/leagues/content/", listen: "^/(leagues/league|tournaments/list)/", zeilen: "#schedule tbody tr" },
  // Seit 24.12.2026 eine neue Seite: siehe debHolen()
  deb: { basis: "https://deb-online.live" }
};
const ZIEL = process.argv[2], QUELLE = process.argv[3] || "ehv", q = QUELLEN[QUELLE];
if (!ZIEL || !q) { console.error("Aufruf: node spielplan_holen.mjs <ziel.json> <ehv|deb>"); process.exit(2); }
const BASIS = q.basis, UEBERSICHT = BASIS + q.uebersicht;
const PAUSE = 700, GEDULD = 15000, VERSUCHE = 3;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
const seite = await ctx.newPage();
// Wappen und Werbung brauchen wir nicht - das spart dem Verband den Verkehr
if (seite.route) await seite.route("**/*", (r) => (["image", "font", "media"].includes(r.request().resourceType()) ? r.abort() : r.continue()));

// Der DEB hat seine Seite am 24.12.2026 neu gebaut, die alten Ligaseiten
// fuehren nur noch auf den Start. Jetzt nennt eine Uebersicht je Gruppe ihre
// Runden, und den Spielplan holt sich die Seite selbst nach, von derselben
// Adresse und ohne Schluessel. Genau das tun wir auf der geoeffneten Seite.
// Die Kennungen der Spiele sind die alten geblieben.
// Ohne die Ligen der anderen Landesverbaende und die Turniere Bayerns.
async function debHolen() {
  const GRUPPEN = ["deutscher-eishockey-bund", "nationalteams", "turniere"];
  const listen = [], runden = new Set(), spiele = new Set();
  for (const gruppe of GRUPPEN) {
    let gefunden = [];
    for (let n = 1; n <= VERSUCHE && !gefunden.length; n++) {
      try {
        const a = await seite.goto(BASIS + "/?hl_group=" + gruppe, { waitUntil: "domcontentloaded" });
        // Seit 30.12.2026 steht dort ein Schutz gegen automatische Abrufe. Den
        // umgehen wir nicht: sagen, was ist, und die Seite in Ruhe lassen.
        if (a && (a.status() === 403 || a.status() === 429)) { console.error(`FEHLER: ${BASIS} laesst automatische Abrufe nicht zu (HTTP ${a.status()}). Nicht umgehen, sondern beim DEB nachfragen.`); process.exit(1); }
        await seite.waitForSelector(".hl-catbox a[href*='hl_div=']", { timeout: GEDULD });
        gefunden = await seite.evaluate(debRunden);
      } catch (e) { console.log(`${gruppe}  ${e.message.split("\n")[0]}`); await warte(PAUSE * 2); }
    }
    // Eine Gruppe ohne Runden heisst: Seite kaputt. Nur die Ligen sind Pflicht,
    // Turniere gibt es nicht immer.
    if (!gefunden.length && gruppe === GRUPPEN[0]) { console.error("FEHLER: keine Liga auf " + BASIS + "/?hl_group=" + gruppe + " - hat sich der Seitenaufbau geaendert?"); process.exit(1); }
    for (const r of gefunden) {
      if (runden.has(r.nr) || /bayerisch/i.test(r.titel)) continue;
      runden.add(r.nr);
      let plan = null, warum = "";
      for (let n = 1; n <= VERSUCHE && !plan; n++) {
        try { plan = await seite.evaluate(debSpiele, r.nr); warum = ""; } catch (e) { warum = e.message.split("\n")[0]; await warte(PAUSE * 2); }
      }
      const neu = (plan || []).filter((s) => !spiele.has(s.id) && spiele.add(s.id));
      listen.push({ ...r, gruppe, pfad: "", plan: true, spiele: neu, tabelle: [], fehler: warum });
      console.log(`${gruppe} ${r.nr}  ${neu.length}${warum ? "  " + warum : ""}`);
      await warte(PAUSE);
    }
  }
  return listen;
}
// Beide laufen im Browser. Eine Zeile je Liga: die Ueberschrift, dahinter
// die Runden; ohne Runden fuehrt nur die Ueberschrift zum Spielplan.
function debRunden() {
  const nummer = (a) => (a.getAttribute("href").match(/hl_div=(\d+)/) || [])[1];
  const glatt = (t) => (t || "").replace(/\s+/g, " ").trim();
  return [...document.querySelectorAll(".hl-catbox-row")].flatMap((zeile) => {
    const kopf = zeile.querySelector("h4 a, h3 a"), titel = kopf ? glatt(kopf.title || kopf.textContent) : "";
    const alle = [...zeile.querySelectorAll("a[href*='hl_div=']")], unter = alle.filter((a) => a !== kopf);
    return (unter.length ? unter : alle).map((a) => ({ nr: nummer(a), name: a === kopf ? "" : glatt(a.textContent), titel })).filter((x) => x.nr);
  });
}
async function debSpiele(nr) {
  const antwort = await fetch("/wp-json/hlos2/v1/games/" + nr);
  if (!antwort.ok) throw new Error("HTTP " + antwort.status);
  const d = await antwort.json();
  if (!Array.isArray(d.games)) throw new Error("Antwort ohne Spiele");
  const name = {};
  (d.teams || []).forEach((t) => { name[t.id] = t.n; });
  // st: 0 angesetzt, 1 laeuft, 2 vorbei, 3 entfaellt (so nennt es die Seite)
  return d.games.map((s) => ({ id: s.id, datum: s.date || "", zeit: s.time || "", heim: name[s.h] || "", gast: name[s.a] || "",
    ort: (s.loc || "").split(" \u00b7 ").pop(), stand: s.st === 3 ? "CANCELED" : "" }));
}

if (QUELLE === "deb") {
  const listen = await debHolen();
  await browser.close();
  fs.writeFileSync(ZIEL, JSON.stringify({ quelle: QUELLE, geholt: new Date().toISOString(), listen }));
  console.log(`\n${listen.reduce((s, e) => s + e.spiele.length, 0)} Spiele aus ${listen.length} Runden.`);
  process.exit(0);
}

await seite.goto(UEBERSICHT);
const listen = await seite.evaluate((muster) => {
  const raus = {}, passt = new RegExp(muster);
  document.querySelectorAll("a[href]").forEach((a) => {
    const pfad = a.pathname + a.search, name = a.textContent.replace(/\s+/g, " ").trim();
    if (a.hostname === location.hostname && passt.test(pfad)) raus[pfad] = name || raus[pfad] || "";
  });
  return raus;
}, q.listen);
const pfade = Object.keys(listen);
if (!pfade.length) { console.error("FEHLER: keine Liga auf " + UEBERSICHT + " - hat sich der Seitenaufbau geaendert?"); process.exit(1); }

// Beide laufen im Browser und sehen nur die Seite
function ligaLesen(zeilen) {
  const wert = (zeile, name) => {
    const z = zeile.querySelector(".-hd-los-schedule-col-" + name);
    return z ? (z.getAttribute("value") || z.textContent).replace(/&nbsp;/g, " ").trim() : "";
  };
  const kopf = document.querySelector("h1, h2, h3");
  const gesehen = new Set();   // dieselbe Tabelle steht fuer Handy und Desktop da
  // Version 1.31: die Tabelle des Verbands steht auf derselben Seite. Die
  // Spalte genau nach ihrem Namen: "gamesWon" steckt auch in "gamesWonInOt".
  const imTeam = new Set();
  const tabelle = [...document.querySelectorAll(".-hd-los-standings-table")].flatMap((t, gruppe) => [...t.querySelectorAll("tbody tr")].map((z) => {
    const w = (n) => { const c = [...z.cells].find((x) => [...x.classList].some((k) => k.endsWith("-col-" + n))); return c ? (c.getAttribute("value") || c.textContent).trim() : ""; };
    return { gruppe, platz: w("tableRank"), team: w("teamLongname"), sp: w("gamesPlayed"), s: w("gamesWon"), n: w("gamesLost"),
      sOt: w("gamesWonInOt"), nOt: w("gamesLostInOt"), tore: w("goalsFor"), gegen: w("goalsAgainst"), pkt: w("points") };
  }).filter((x) => x.team && !imTeam.has(x.team) && imTeam.add(x.team)));
  return { titel: kopf && kopf.firstChild ? kopf.firstChild.textContent.replace(/\s+/g, " ").trim() : "", tabelle,
    plan: !!document.querySelector("[data-hd-widget], #schedule"),
    spiele: [...document.querySelectorAll(zeilen)].filter((z) => z.id && !gesehen.has(z.id) && gesehen.add(z.id)).map((z) => ({
      id: z.id, datum: wert(z, "scheduledDate"), zeit: wert(z, "scheduledTime"), heim: wert(z, "homeTeamLongname"),
      gast: wert(z, "awayTeamLongname"), ort: wert(z, "locationLongname"), stand: (z.className.match(/-hd-label-(\S+)/) || [])[1] || "",
      // Version 1.20: Endstand fuer spielbericht.py. Die Nummer der Liga
      // braucht die Adresse des Spielberichts; sie steht nur im Pfad der Wappen.
      toreHeim: wert(z, "homeTeamScore"), toreGast: wert(z, "awayTeamScore"), zusatz: wert(z, "scoreInfo"),
      division: (((z.querySelector("img[src*='team-logos/']") || {}).src || "").match(/team-logos\/(\d+)\//) || [])[1] || "" })) };
}
function turnierLesen() {
  const kopf = [...document.querySelectorAll("h3")].find((e) => e.textContent.trim() === "Turniertermine");
  const tafel = kopf && kopf.parentElement.querySelector("table");
  const glatt = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");
  const namen = (e) => [...(e ? e.querySelectorAll("img") : [])].map((b) => (b.title || "").trim()).filter(Boolean);
  return { titel: glatt(document.querySelector("h1, h2")),
    spiele: !tafel ? [] : [...tafel.querySelectorAll("tbody tr")].map((z) => ({ datum: glatt(z.children[0]), ort: glatt(z.children[1]),
      heim: namen(z.children[2])[0] || glatt(z.children[2]), teams: namen(z.children[3]) })) };
}

// Der Spielplan kommt nach. Fertig ist er, wenn die Zahl der Zeilen zweimal
// hintereinander dieselbe ist.
async function lesen(pfad) {
  await seite.goto(BASIS + pfad);
  if (pfad.startsWith("/tournaments/")) return seite.evaluate(turnierLesen);
  const start = Date.now();
  let vorher = -1, gleich = 0, r = null;
  while (Date.now() < start + GEDULD) {
    r = await seite.evaluate(ligaLesen, q.zeilen);
    gleich = r.spiele.length && r.spiele.length === vorher ? gleich + 1 : 0;
    if (gleich >= 2 || (!r.plan && Date.now() > start + 5000)) break;
    vorher = r.spiele.length;
    await warte(500);
  }
  // Die Tabelle zeichnet sich manchmal erst nach dem Spielplan
  if (r && r.plan && r.spiele.length && !r.tabelle.length) { await warte(2500); r = await seite.evaluate(ligaLesen, q.zeilen); }
  return r;
}

const ergebnis = [];
for (const pfad of pfade) {
  let r = null, warum = "";
  for (let n = 1; n <= VERSUCHE; n++) {
    try { r = await lesen(pfad); warum = ""; } catch (e) { warum = e.message.split("\n")[0]; }
    // Leer heisst nicht "keine Spiele": beim Probelauf kam die Regionalliga
    // einmal ohne ihre 110 Spiele an. Also noch einmal fragen.
    if (r && (r.spiele.length || r.plan === false)) break;
    await warte(PAUSE * 2);
  }
  ergebnis.push({ pfad, name: listen[pfad], titel: r ? r.titel : "", plan: !r || r.plan !== false, spiele: r ? r.spiele : [],
    tabelle: (r && r.tabelle) || [], fehler: warum });
  console.log(`${pfad}  ${r ? r.spiele.length : 0}${warum ? "  " + warum : ""}`);
  await warte(PAUSE);
}
await browser.close();
fs.writeFileSync(ZIEL, JSON.stringify({ quelle: QUELLE, geholt: new Date().toISOString(), listen: ergebnis }));
const leer = ergebnis.filter((e) => !e.spiele.length).length;
console.log(`\n${ergebnis.reduce((s, e) => s + e.spiele.length, 0)} Spiele und Turniere aus ${ergebnis.length} Listen, ${leer} davon leer.`);
process.exit(0);
