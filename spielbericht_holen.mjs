// Spielberichte der eigenen Spiele vom EHV (Version 1.20).
//
// Aufruf (Workflow spielplan.yml):  node spielbericht_holen.mjs berichte_wunsch.json berichte_roh.json
//
// Welche Berichte fehlen, schreibt spielbericht.py --ergebnisse in die
// Wunschliste. Die Seiten werden wie von einem Besucher geoeffnet, eine
// nach der anderen - den Dienst dahinter rufen wir nicht selbst auf, sein
// Zugang gehoert dem Verband. Heraus kommt nur die rohe Abschrift;
// deuten und speichern macht spielbericht.py --speichern, damit sich das
// Deuten testen laesst.
import fs from "node:fs";
import { chromium } from "playwright";

const [WUNSCH, ZIEL] = process.argv.slice(2);
if (!WUNSCH || !ZIEL) { console.error("Aufruf: node spielbericht_holen.mjs <wunsch.json> <ziel.json>"); process.exit(2); }
const wunsch = JSON.parse(fs.readFileSync(WUNSCH, "utf8")).filter((w) => /^https:\/\/ehv-nrw\.de\/leagues\/game_report\/[0-9a-f-]{36}\/\d+\/$/.test(w.url || ""));
if (!wunsch.length) { fs.writeFileSync(ZIEL, "[]"); console.log("Keine Berichte zu holen."); process.exit(0); }
const PAUSE = 700, GEDULD = 15000;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, locale: "de-DE", timezoneId: "Europe/Berlin" });
const seite = await ctx.newPage();
// Wappen und Werbung brauchen wir nicht - das spart dem Verband den Verkehr
if (seite.route) await seite.route("**/*", (r) => (["image", "font", "media"].includes(r.request().resourceType()) ? r.abort() : r.continue()));

// Laeuft im Browser und sieht nur die Seite
function berichtLesen() {
  const glatt = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");
  const w = document.querySelector(".-hd-los-game-full-report");
  if (!w) return null;
  const q = (s) => w.querySelector(".-hd-los-game-full-report-" + s);
  const reihe = (s) => [...((q("period-stats-" + s) || {}).children || [])].map(glatt);
  const container = {};
  w.querySelectorAll(".-hd-los-game-full-report-container").forEach((c) => {
    const art = (c.className.match(/-hd-los-game-full-report-(?!container\b)([\w-]+)/) || [])[1] || "";
    if (!art) return;
    container[art] = [...c.querySelectorAll("table")].map((t) => ({
      kopf: [...t.querySelectorAll("thead th, thead td")].map(glatt),
      zeilen: [...t.querySelectorAll("tbody tr")].map((z) => [...z.children].map(glatt)) }));
  });
  return { stand: glatt(q("game-state")), kurz: [glatt(q("team-name-home")), glatt(q("team-name-away"))],
    tore: [glatt(q("score-home")), glatt(q("score-away"))], kopf: reihe("header"), stand_drittel: reihe("score"), sog: reihe("additional"),
    fakten: [...w.querySelectorAll(".-hd-los-game-full-report-game-fact-row")].map((r) => [
      glatt(r.querySelector(".-hd-los-game-full-report-game-fact-label")), glatt(r.querySelector(".-hd-los-game-full-report-game-fact-value"))]),
    container };
}

// Fertig ist der Bericht, wenn Stand und Tabellen zweimal hintereinander gleich aussehen
async function lesen(url) {
  await seite.goto(url);
  const start = Date.now();
  let vorher = "", gleich = 0, r = null;
  while (Date.now() < start + GEDULD) {
    r = await seite.evaluate(berichtLesen);
    const strafen = r && r.container.penalties && r.container.penalties[0] ? r.container.penalties[0].zeilen.length : -1;
    const abdruck = r ? JSON.stringify([r.tore, Object.keys(r.container).length, strafen]) : "";
    gleich = r && r.tore[0] !== "" && abdruck === vorher ? gleich + 1 : 0;
    if (gleich >= 2) break;
    vorher = abdruck;
    await warte(500);
  }
  return r;
}

// Hoechstens zwoelf Minuten: der Job hat 30, Spielplan und Speichern
// brauchen ihren Teil. Was liegen bleibt, holt der naechste Lauf.
const BIS = Date.now() + 12 * 60000;
const raus = [];
for (const w of wunsch) {
  if (Date.now() > BIS) { console.log(`Zeit um - ${wunsch.length - raus.length} Berichte bleiben fuer den naechsten Lauf.`); break; }
  let daten = null, fehler = "";
  try { daten = await lesen(w.url); } catch (e) { fehler = e.message.split("\n")[0]; }
  raus.push({ id: w.id, daten, fehler });
  console.log(`${w.id}  ${daten ? daten.tore.join(":") : "-"}${fehler ? "  " + fehler : ""}`);
  await warte(PAUSE);
}
await browser.close();
fs.writeFileSync(ZIEL, JSON.stringify(raus));
console.log(`\n${raus.filter((r) => r.daten).length} von ${raus.length} Berichten gelesen.`);
process.exit(0);
