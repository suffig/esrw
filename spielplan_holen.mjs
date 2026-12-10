// Spielplan des Eishockeyverbands NRW fuer das Portal (Fassung 359).
//
// Aufruf (Workflow spielplan.yml):  node spielplan_holen.mjs portal_roh.json
//
// Die Ligaseiten auf ehv-nrw.de zeichnen ihren Spielplan erst im Browser,
// mit einem Baustein des Ergebnisdienstes. Den Dienst selbst rufen wir
// nicht auf - der Zugang dort gehoert dem Verband. Dieses Skript oeffnet
// die Seiten wie ein Besucher, eine nach der anderen, und liest ab, was
// dasteht. Aufbereiten und speichern macht spielplan_portal.py; hier
// kommen nur die rohen Zeilen heraus, damit sich das Deuten testen laesst.
import fs from "node:fs";
import { chromium } from "playwright";

const ZIEL = process.argv[2];
if (!ZIEL) { console.error("Aufruf: node spielplan_holen.mjs <ziel.json>"); process.exit(2); }
const BASIS = "https://ehv-nrw.de", UEBERSICHT = BASIS + "/leagues/content/";
const PAUSE = 700, GEDULD = 15000, VERSUCHE = 3;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
const seite = await ctx.newPage();
// Wappen und Werbung brauchen wir nicht - das spart dem Verband den Verkehr
if (seite.route) await seite.route("**/*", (r) => (["image", "font", "media"].includes(r.request().resourceType()) ? r.abort() : r.continue()));

await seite.goto(UEBERSICHT);
const listen = await seite.evaluate(() => {
  const raus = {};
  document.querySelectorAll('a[href^="/leagues/league/"], a[href^="/tournaments/list/"]').forEach((a) => {
    raus[a.getAttribute("href")] = a.textContent.replace(/\s+/g, " ").trim();
  });
  return raus;
});
const pfade = Object.keys(listen);
if (!pfade.length) { console.error("FEHLER: keine Liga auf " + UEBERSICHT + " - hat sich der Seitenaufbau geaendert?"); process.exit(1); }

// Beide laufen im Browser und sehen nur die Seite
function ligaLesen() {
  const wert = (zeile, name) => {
    const z = zeile.querySelector(".-hd-los-schedule-col-" + name);
    return z ? (z.getAttribute("value") || z.textContent).replace(/&nbsp;/g, " ").trim() : "";
  };
  const kopf = document.querySelector("h1, h2, h3");
  return { titel: kopf && kopf.firstChild ? kopf.firstChild.textContent.replace(/\s+/g, " ").trim() : "",
    spiele: [...document.querySelectorAll("#schedule tbody tr")].filter((z) => z.id).map((z) => ({
      id: z.id, datum: wert(z, "scheduledDate"), zeit: wert(z, "scheduledTime"), heim: wert(z, "homeTeamLongname"),
      gast: wert(z, "awayTeamLongname"), ort: wert(z, "locationLongname"), stand: (z.className.match(/-hd-label-(\S+)/) || [])[1] || "" })) };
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
  const ende = Date.now() + GEDULD;
  let vorher = -1, gleich = 0, r = null;
  while (Date.now() < ende) {
    r = await seite.evaluate(ligaLesen);
    gleich = r.spiele.length && r.spiele.length === vorher ? gleich + 1 : 0;
    if (gleich >= 2) break;
    vorher = r.spiele.length;
    await warte(500);
  }
  return r;
}

const ergebnis = [];
for (const pfad of pfade) {
  let r = null, warum = "";
  for (let n = 1; n <= VERSUCHE; n++) {
    try { r = await lesen(pfad); warum = ""; } catch (e) { warum = e.message.split("\n")[0]; }
    // Leer heisst nicht "keine Spiele": beim Probelauf kam die Regionalliga
    // einmal ohne ihre 110 Spiele an. Also noch einmal fragen.
    if (r && r.spiele.length) break;
    await warte(PAUSE * 2);
  }
  ergebnis.push({ pfad, name: listen[pfad], titel: r ? r.titel : "", spiele: r ? r.spiele : [], fehler: warum });
  console.log(`${pfad}  ${r ? r.spiele.length : 0}${warum ? "  " + warum : ""}`);
  await warte(PAUSE);
}
await browser.close();
fs.writeFileSync(ZIEL, JSON.stringify({ geholt: new Date().toISOString(), listen: ergebnis }));
const leer = ergebnis.filter((e) => !e.spiele.length).length;
console.log(`\n${ergebnis.reduce((s, e) => s + e.spiele.length, 0)} Spiele und Turniere aus ${ergebnis.length} Listen, ${leer} davon leer.`);
process.exit(0);
