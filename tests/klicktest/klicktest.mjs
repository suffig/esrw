// Klicktest: alle Seiten bei 375 px, einmal als Mitglied, einmal als
// Betreiber. Schlaegt fehl bei Fehlern im Seitencode (pageerror,
// "Uncaught", "is not defined", "is not a function") und bei
// waagerechtem Ueberlauf. Zu kleine Tippflaechen werden nur genannt -
// gemessen ohne ::after, das wuerde die Kopfknoepfe falsch melden.
//
// Warum: node --check und die Rechentests sehen keinen freien Namen und
// keinen Fehler, der erst beim Aufruf einer Seite kommt. "seit is not
// defined" lag zwoelf Fassungen lang draussen. Aufruf siehe
// .github/workflows/klicktest.yml.
import { chromium } from "playwright";

const BASIS = process.env.BASIS || "http://localhost:8099/";
const ZIELE = ["#start", "#spielplan", "#kollegen", "#statistik", "#archiv", "#aenderungen", "#karte",
  "#karte/meine", "#mitglieder/abrechnung", "#mitglieder/info", "#mitglieder/notizen", "#mehr",
  "#einstellungen", "#mitfahren", "#regeln", "#rechner", "#spiel/s0", "#spiel/s10",
  "#statistik/kollege-zwei", "#archiv/alle", "#mitglieder/admin", "#start"];
const ROLLEN = [{ name: "Mitglied", admin: false }, { name: "Betreiber", admin: true }];
const SCHLIMM = /Uncaught|ReferenceError|TypeError|is not defined|is not a function|Cannot read prop/;

const fehler = [], hinweise = [];
const browser = await chromium.launch();
for (const rolle of ROLLEN) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, locale: "de-DE", timezoneId: "Europe/Berlin" });
  const seite = await ctx.newPage();
  seite.on("pageerror", (e) => fehler.push(`${rolle.name}: ${e.message}`));
  seite.on("console", (m) => { if (m.type() === "error" && SCHLIMM.test(m.text())) fehler.push(`${rolle.name}: ${m.text()}`); });
  await seite.goto(BASIS);
  await seite.evaluate((admin) => {
    localStorage.setItem("mock_session", JSON.stringify({ id: "u1", email: "probe@example.test" }));
    localStorage.setItem("mock_funktionen", "[]");
    localStorage.setItem("mock_profile", JSON.stringify([{ id: "u1", slug: "probe-person", name: "Person, Probe",
      freigeschaltet: true, admin: admin, rechte: [], einstellungen: { abrechnung_ok: true },
      heimat_lat: 51.25, heimat_lon: 7.15 }]));
    localStorage.setItem("profil", JSON.stringify({ slug: "probe-person", name: "Person, Probe", gesehen: {}, begonnen: true }));
    localStorage.setItem("tour-start", "1"); localStorage.setItem("tour-konto", "1");
  }, rolle.admin);
  await seite.reload();
  await seite.waitForTimeout(3500);
  for (const ziel of ZIELE) {
    await seite.evaluate((h) => { location.hash = h; }, ziel);
    await seite.waitForTimeout(1000);
    const m = await seite.evaluate(() => {
      const klein = [].slice.call(document.querySelectorAll("button, a[href], input, select, summary"))
        .filter((e) => { const r = e.getBoundingClientRect(); return e.offsetParent && r.height && r.height < 40; })
        .map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30));
      return { breit: document.documentElement.scrollWidth, fenster: window.innerWidth, klein };
    });
    if (m.breit > m.fenster + 1) fehler.push(`${rolle.name} ${ziel}: waagerechter Ueberlauf (${m.breit} > ${m.fenster} px)`);
    if (m.klein.length) hinweise.push(`${rolle.name} ${ziel}: ${m.klein.length} Tippflaeche(n) unter 40 px: ${m.klein.slice(0, 4).join(" | ")}`);
  }
  await ctx.close();
}
await browser.close();

console.log(`Klicktest: ${ZIELE.length} Seiten x ${ROLLEN.length} Rollen.`);
if (hinweise.length) { console.log("\nHinweise (kein Fehler):"); hinweise.forEach((h) => console.log("  - " + h)); }
const einzeln = [...new Set(fehler)];
if (einzeln.length) {
  console.log(`\n${einzeln.length} Fehler:`);
  einzeln.forEach((f) => console.log("  - " + f));
  const fs = await import("node:fs");
  fs.writeFileSync("klicktest_alarm.txt", `Klicktest: ${einzeln.length} Fehler auf den Seiten\n` + einzeln.map((f) => "  * " + f).join("\n") + "\n");
  process.exit(1);
}
console.log("\nKeine Fehler, kein Ueberlauf.");
