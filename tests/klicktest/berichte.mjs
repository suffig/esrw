// Erfundene Spielberichte fuer den Klicktest (seit Version 1.51).
//
// Bis 1.50 hatte der Klicktest keinen einzigen: Strafen, Ligen, Rekorde und
// der Spielbericht selbst waren immer nur leer zu sehen, und der Test war
// gruen. Aufbau wie in spielbericht.py, Namen erfunden. Zwei Saisons, dazu
// die Faelle, die beim Verband wirklich vorkommen: leerer Bericht, Tore ohne
// Uhrzeit, kurzes Jugendspiel, Verlaengerung, Penaltyschiessen.
const LIGEN = [["Senioren RLW", 20], ["U15 RLB", 15], ["U17 RL", 20], ["Frauen LL", 15], ["U13 RLB", 12]];
const TEAMS = [["Probestädter Eisbären Musterdorf", "PEM"], ["EG Beispiel-Vorlage", "EGBV"], ["EV Muster", "EVM"], ["ESC Probe 1b", "ESC1B"]];
const GRUND = ["HOOK", "INTRF", "TRIP", "ROUGH", "SLASH", "HOLD", "CROSS", "HIST", "MISC", "BOARD", "ELBOW", "CHE-H", "GA-MI", "CH-PL", "GIBTSNICHT"];
const MIN = [2, 2, 2, 5, 2, 10, 2, 2, 20, 2];
const uhr = (m) => `${String(Math.floor(m)).padStart(2, "0")}:${String(Math.round((m % 1) * 59)).padStart(2, "0")}`;

function bericht(i, drittel, heim, gast, th, tg, zusatz) {
  const seiten = [...Array(th).fill("h"), ...Array(tg).fill("g")];
  if (i % 2) seiten.reverse();
  const spielzeit = drittel * 3, n = seiten.length;
  let h = 0, g = 0;
  const torfolge = seiten.map((seite, j) => {
    if (seite === "h") h++; else g++;
    const letztes = zusatz === "OT" && j === n - 1, m = letztes ? spielzeit + 2.3 : ((j + 0.6) * spielzeit) / (n + 1);
    return { p: letztes ? "OT" : String(Math.min(3, Math.floor(m / drittel) + 1)), zeit: uhr(m), stand: `${h}:${g}`, marke: letztes ? "GWG" : "", art: ["EQ", "PP1", "EQ", "SH1", "EN"][(i + j) % 5],
      team: (seite === "h" ? heim : gast)[1], seite, schuetze: `MUSTERMANN-BEISPIEL M. (${j + 7})`, vorlagen: j % 2 ? ["PROBST P. (6)", "VORLAGE V. (98)"] : [] };
  });
  const strafen = Array.from({ length: i % 7 }, (_, j) => {
    const m = (j * 7.3 + i) % spielzeit;
    return { p: String(Math.floor(m / drittel) + 1), zeit: uhr(m), team: heim[1], seite: j % 3 ? "h" : "g", spieler: `BEISPIELHAUSEN Maximilian (${j + 11})`, statt: j === 2 ? "ERSATZ Emil (3)" : "", min: MIN[(i + j) % MIN.length], grund: GRUND[(i * 3 + j) % GRUND.length] };
  }).sort((a, b) => (a.zeit < b.zeit ? -1 : 1));
  const spieler = [0, 1].map((k) => Array.from({ length: 12 }, (_, j) => ({ nr: String(j + 4), name: `SPIELER${k} Vorname`, pos: "LF", t: j === 3 ? 2 : 0, a: j === 4 ? 1 : 0, pim: j === 5 ? 12 : 0 })));
  return { stand: "ENDSTAND", kurz: [heim[1], gast[1]], tore: [th, tg],
    drittel: ["1", "2", "3"].map((name, j) => ({ name, tore: [j === 0 ? th : 0, j === 0 ? tg : 0], schuesse: [8 + j, 19 - j] })).concat(zusatz ? [{ name: zusatz, tore: [0, 1], schuesse: [1, 3] }] : []),
    fakten: [["Besucher", String(120 + i * 13)], ["1. Schiedsrichter", "PERSON Probe"], ["Cheftrainer PEM", "TRAINER Theo"]],
    team: [["PIM", "6", "12"], ["Schüsse auf das Tor", "20", "57"]], torfolge, strafen, spieler,
    goalies: [0, 1].map(() => [{ nr: "32", name: "TORHUETER Toni", schuesse: 57, gegentore: 3, quote: "94.7" }]) };
}

export function berichte(jetzt = Date.now()) {
  const tag = 86400000, zeilen = [];
  for (let i = 0; i < 34; i++) {
    const alt = i >= 24, [liga, drittel] = LIGEN[i % LIGEN.length], heim = TEAMS[i % 4], gast = TEAMS[(i + 1 + (i % 3)) % 4];
    const zusatz = i % 9 === 4 ? "OT" : i % 9 === 7 ? "SO" : "", th = i % 5, roh = (i * 2) % 6, tg = zusatz || roh === th ? th + 1 : roh;
    zeilen.push({ id: "b" + i, quelle: "ehv", kennung: i < 10 ? "s" + i : null, beginn: new Date(jetzt - (alt ? 380 : 1) * tag - i * 2 * tag).toISOString(), liga, heim: heim[0], gast: gast[0],
      tore_heim: th, tore_gast: tg, zusatz, url: "https://example.test/bericht", bericht: i % 11 === 10 ? null : bericht(i, drittel, heim, gast, th, zusatz === "SO" ? tg - 1 : tg, zusatz), bericht_am: new Date(jetzt).toISOString() });
  }
  // Leerer Bericht und einer mit Toren ohne Uhrzeit
  zeilen[3].bericht = { stand: "ENDSTAND", kurz: ["", ""], tore: [3, 0], drittel: [], fakten: [], team: [], torfolge: [], strafen: [], spieler: [[], []], goalies: [[], []] };
  zeilen[6].bericht.torfolge.forEach((t) => { t.zeit = ""; });
  for (let i = 0; i < 4; i++) zeilen.push({ id: "k" + i, quelle: "ehv", kennung: i ? null : "s11", beginn: new Date(jetzt + (i + 1) * 3 * tag).toISOString(), liga: "Senioren RLW", heim: TEAMS[0][0], gast: TEAMS[(i % 3) + 1][0], tore_heim: null, tore_gast: null, zusatz: "", url: "", bericht: null });
  // Die Attrappe kennt "strafen:bericht->strafen" nicht, also gleich beides
  zeilen.forEach((z) => { const b = z.bericht || {}; z.strafen = b.strafen || null; z.tore = b.torfolge || null; z.fakten = b.fakten || null; z.hat = b.stand || null; });
  const jahr = (ms) => { const d = new Date(ms), j = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return `${j}/${String(j + 1).slice(2)}`; };
  const saisons = [jahr(jetzt), jahr(jetzt - 365 * tag)];
  const tabellen = saisons.flatMap((saison, s) => TEAMS.map((t, i) => ({ quelle: "ehv", saison, liga: "Senioren RLW", team: TEAMS[(i + s) % 4][0], gruppe: 0, platz: i + 1, sp: 20, s: 15 - i * 3, n: 3 + i * 3, s_ot: 1, n_ot: 1, tore: 120 - i * 9, gegen: 60 + i * 9, pkt: 48 - i * 9, stand: new Date(jetzt - s * 280 * tag).toISOString() })));
  const zahlen = saisons.flatMap((saison, s) => LIGEN.map(([liga], i) => ({ saison, quelle: "ehv", liga, spiele: 20 - i, tore: 130, berichte: 12 - i, strafen: 60 + s * 8, minuten: 200 + i * 20 + s * 30, lang: 3 })));
  // Umbenannte Ligen (1.55): eine schon verbunden, eine zum Verbinden
  const ALT = "Senioren Regionalliga West (alt)";
  zeilen.concat(tabellen).forEach((z) => { if (z.liga === "Senioren RLW" && (z.saison || jahr(new Date(z.beginn).getTime())) === saisons[1]) z.liga = ALT; });
  tabellen.push({ ...tabellen.find((z) => z.saison === saisons[1]), team: "Probedorf Adler", platz: 5 }, { ...tabellen.find((z) => z.saison === saisons[0]), team: "EC Probedorf", platz: 5 });
  const summe = (saison, liga) => ({ saison, quelle: "ehv", liga, spiele: 30, tore: 200, berichte: 20, strafen: 90, minuten: 250, lang: 2 });
  zahlen.push(summe(saisons[1], "U20 LL"), summe(saisons[0], "U20 Landesliga"));
  const vorgestern = new Date(jetzt - 2 * tag).toISOString();
  return { mock_spiel_berichte: zeilen, mock_liga_tabellen: tabellen, mock_saison_zahlen: zahlen, mock_liga_namen: [{ alt: ALT, neu: "Senioren RLW" }],
    // Papierkorb und umbenannte Vereine (1.60)
    mock_verein_namen: [{ alt: "EV Muster (alt)", neu: "EV Muster" }],
    // Kurzregeln (1.96): erfunden, der echte Text liegt nur in der Datenbank
    mock_kurzregeln: [
      { nr: 1, abschnitt: "Probeabschnitt", titel: "Proberegel", seite: 17, inhalt: { z: [["k", "Ein erfundener Satz für den Test."], ["s", "2 Min für ein erfundenes Vergehen"],
        ["s", "5 Min + Spieldauer, wenn es schlimmer war"], ["+", "Gut zu wissen"], ["-", "Erster Punkt"], ["-", "Zweiter Punkt"], [">", "Mehr dazu: Regel 2."]] } },
      { nr: 2, abschnitt: "Probeabschnitt", titel: "Zweite Proberegel", seite: 18, inhalt: { z: [["k", "Noch ein erfundener Satz."], ["-", "Ein Punkt ohne Strafe"]] } },
      // Zwei Nummern, die in KURZ_LAGEN vorkommen (2.01), sonst fehlt "Nach Lage"
      { nr: 10, abschnitt: "Probeabschnitt", titel: "Dritte Proberegel", seite: 19, inhalt: { z: [["k", "Ein erfundener Satz zur dritten Regel."]] } },
      { nr: 46, abschnitt: "Probeabschnitt", titel: "Vierte Proberegel", seite: 20, inhalt: { z: [["k", "Ein erfundener Satz zur vierten Regel."]] } }],
    mock_kurzregeln_offen: [{ nr: 1, punkte: ["Eine erfundene offene Frage."] }],
    mock_papierkorb: [{ id: "pk1", user_id: "u1", art: "notiz", titel: "Notiz, ESC Probe 1b – EV Muster", geloescht_am: vorgestern, dateien: [],
      zeile: { kennung: "pk-spiel", beginn: vorgestern, paarung: "ESC Probe 1b – EV Muster", text: "Alte Notiz" } }],
    mock_datei_sicherung: [{ id: 1, zeitpunkt: vorgestern, dateien: 12, bytes: 4200000, fehler: null }],
    mock_probe_lauf: [{ id: 1, zeitpunkt: vorgestern, ok: true, sicherung: "probe.json.bin", tabellen: 70, zeilen: 5000, befunde: [], saisonwechsel: { saison: "2027/28", schritte: 42, befunde: 0 } }] };
}
