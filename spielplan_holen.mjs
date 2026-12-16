// Spielplaene von EHV NRW und DEB fuer das Portal (Fassung 359, DEB seit 360).
//
// Aufruf (Workflow spielplan.yml):  node spielplan_holen.mjs portal_roh.json <ehv|deb>
//
// Die Ligaseiten zeichnen ihren Spielplan erst im Browser, beide mit
// demselben Baustein eines Ergebnisdienstes. Den Dienst selbst rufen wir
// nicht auf - der Zugang dort gehoert den Verbaenden. Dieses Skript oeffnet
// die Seiten wie ein Besucher, eine nach der anderen, und liest ab, was
// dasteht. Aufbereiten und speichern macht spielplan_portal.py; hier
// kommen nur die rohen Zeilen heraus, damit sich das Deuten testen laesst.
import fs from "node:fs";
import { chromium } from "playwright";

const QUELLEN = {
  ehv: { basis: "https://ehv-nrw.de", uebersicht: "/leagues/content/", listen: "^/(leagues/league|tournaments/list)/", zeilen: "#schedule tbody tr" },
  // Ohne die Ligen der anderen Landesverbaende und die Turniere Bayerns
  deb: { basis: "https://deb-online.live", uebersicht: "/liga/", listen: "^/(liga/(herren|damen)|turniere)/(?!bev-)", zeilen: ".-hd-los-schedule tr" }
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

await seite.goto(UEBERSICHT);
const listen = await seite.evaluate((muster) => {
  const raus = {}, passt = new RegExp(muster);
  document.querySelectorAll("a[href]").forEach((a) => {
    // Beim DEB stehen dieselben Seiten mal mit http, mal mit https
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
  // Beim DEB steht ueber manchem Spielplan eine Auswahl: "TOP Division",
  // "DIV1 Nord". Davon nur Nummer und Name.
  const wahl = document.querySelector('[data-hd-widget="hockeydata.los.DivisionPicker"]');
  let abschnitte = [];
  try { abschnitte = JSON.parse(wahl.getAttribute("data-hd-widget-options")).divisions.map((d) => ({ nr: String(d.divisionId), name: d.divisionName })); } catch (e) { /* keine Auswahl */ }
  const gesehen = new Set();   // dieselbe Tabelle steht fuer Handy und Desktop da
  // Version 1.31: die Tabelle des Verbands steht auf derselben Seite. Die
  // Spalte genau nach ihrem Namen: "gamesWon" steckt auch in "gamesWonInOt".
  const imTeam = new Set();
  const tabelle = [...document.querySelectorAll(".-hd-los-standings-table")].flatMap((t, gruppe) => [...t.querySelectorAll("tbody tr")].map((z) => {
    const w = (n) => { const c = [...z.cells].find((x) => [...x.classList].some((k) => k.endsWith("-col-" + n))); return c ? (c.getAttribute("value") || c.textContent).trim() : ""; };
    return { gruppe, platz: w("tableRank"), team: w("teamLongname"), sp: w("gamesPlayed"), s: w("gamesWon"), n: w("gamesLost"),
      sOt: w("gamesWonInOt"), nOt: w("gamesLostInOt"), tore: w("goalsFor"), gegen: w("goalsAgainst"), pkt: w("points") };
  }).filter((x) => x.team && !imTeam.has(x.team) && imTeam.add(x.team)));
  return { titel: kopf && kopf.firstChild ? kopf.firstChild.textContent.replace(/\s+/g, " ").trim() : "", abschnitte, tabelle,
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
    // Manche Seite des DEB hat gar keinen Spielplan (Nationalteams)
    if (gleich >= 2 || (!r.plan && Date.now() > start + 5000)) break;
    vorher = r.spiele.length;
    await warte(500);
  }
  // Die Tabelle zeichnet sich manchmal erst nach dem Spielplan
  if (r && r.plan && r.spiele.length && !r.tabelle.length) { await warte(2500); r = await seite.evaluate(ligaLesen, q.zeilen); }
  return r;
}

const ergebnis = [], schonDa = new Set();
for (const pfad of pfade) {   // waechst unterwegs um die Abschnitte
  let r = null, warum = "";
  for (let n = 1; n <= VERSUCHE; n++) {
    try { r = await lesen(pfad); warum = ""; } catch (e) { warum = e.message.split("\n")[0]; }
    // Leer heisst nicht "keine Spiele": beim Probelauf kam die Regionalliga
    // einmal ohne ihre 110 Spiele an. Also noch einmal fragen.
    if (r && (r.spiele.length || r.plan === false)) break;
    await warte(PAUSE * 2);
  }
  if (r && r.abschnitte && r.abschnitte.length) {
    const nr = new URL(BASIS + pfad).searchParams.get("divisionId");
    for (const a of r.abschnitte) {
      const p = pfad.split("?")[0] + "?divisionId=" + encodeURIComponent(a.nr);
      if (!pfade.includes(p)) pfade.push(p);
      listen[p] = a.name;
    }
    // Ohne Nummer zeigt die Seite nur den ersten Abschnitt; der kommt noch
    if (!nr) { await warte(PAUSE); continue; }
  }
  // Nimmt eine Seite die Nummer nicht an, zeigt sie wieder den ersten
  // Abschnitt - dessen Spiele gehoeren schon dorthin
  if (r && QUELLE === "deb") r.spiele = r.spiele.filter((s) => !schonDa.has(s.id) && schonDa.add(s.id));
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
