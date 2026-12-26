/* Portal (Fassung 359): alle Spiele des Verbands, und wer sie pfeifen kann.
 * Seit Fassung 360 auch die des DEB, dazu was neu ist und was sich aendert.
 * Seit Fassung 361 waehlt der Obmann je Liga aus, wer infrage kommt. Davon
 * erfahren die Kollegen nichts: unter "Freigeben" stehen immer alle Spiele.
 *
 * Die Spiele kommen aus portal_spiele (Workflow "Spielplan holen"), die
 * Einteilungen wie ueberall aus daten.json. Beide kennen sich nicht: die
 * Verbaende fuehren eine andere Nummer und schreiben die Vereine anders.
 * zuordnen() bringt sie ueber Tag, Altersklasse und Vereinswoerter
 * zusammen - je Verband fuer sich, sonst faende die U17 der Haie ihr
 * DEB-Spiel in der Regionalliga.
 *
 * app.js laedt diese Datei erst beim Oeffnen der Seite. Wer was sehen
 * darf, entscheiden die Regeln in schema.sql v83 bis v86, nicht diese Datei.
 */
window.Portal = (function () {
  "use strict";

  var WORKFLOW = "https://github.com/suffig/esrw/actions/workflows/spielplan.yml";
  // nr ist die Zeile in portal_lauf
  var QUELLEN = {
    ehv: { nr: 1, name: "EHV NRW", seite: "ehv-nrw.de", link: "https://ehv-nrw.de/leagues/content/", ohne: "ohne Einteilung" },
    deb: { nr: 2, name: "DEB", seite: "deb-online.live", link: "https://deb-online.live/?hl_group=deutscher-eishockey-bund", ohne: "nicht auf esrw.de" }
  };
  var NEU_TAGE = 7, TAG = 86400000;
  var WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  // ------------------------------------------------------------ Rechnen

  function zwei(n) { return (n < 10 ? "0" : "") + n; }
  function tagVon(iso) {
    var d = new Date(iso);
    return d.getFullYear() + "-" + zwei(d.getMonth() + 1) + "-" + zwei(d.getDate());
  }
  function uhr(iso) { var d = new Date(iso); return zwei(d.getHours()) + ":" + zwei(d.getMinutes()); }
  function gleichzeitig(a, b) { return new Date(a).getTime() === new Date(b).getTime(); }
  function glatt(t) {
    return String(t || "").toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function altersklasse(liga) {
    var t = glatt(liga), u = t.match(/\bu\s?(\d+)/);
    if (u) return "u" + u[1];
    if (/frauen|damen|dfel/.test(t)) return "frauen";
    if (/\bdnl\b/.test(t)) return "u20";
    return /senioren|\brlw\b|oberliga/.test(t) ? "senioren" : "";
  }
  function gruppeVon(liga) { var k = altersklasse(liga); return !k ? "Andere" : k.charAt(0).toUpperCase() + k.slice(1); }

  // Die Liga, fuer die jemand infrage kommt: ohne Staffel, Gruppe und
  // Runde. Sonst stuende "U11 LL Blau" neben "U11 LL Rot", und nach der
  // Qualifikation waere die Auswahl fuer die DNL wieder leer. Ein
  // Freundschaftsspiel ("RL FS" auf esrw.de) zaehlt zu der Liga, in der die
  // Mannschaften spielen.
  var STAFFEL = /^(blau|gelb|grau|grun|lila|rot|weiss|schwarz|orange|nord|sud|ost|west|mitte|top|verzahnung|quali|qualifikation|\S*runde|playoffs?|playdowns?|gruppe|gr\.?|gr\.[a-z0-9])$/;
  var FREUNDSCHAFT = { rl: "Senioren RLW", ll: "Senioren LL", bl: "Senioren BZL", bz: "Senioren BZL", bzl: "Senioren BZL", "defl 2": "DFEL2", "dfel 2": "DFEL2" };
  var kerne = {};
  function ligaKern(liga) {
    var voll = String(liga || "").replace(/\s+/g, " ").trim();
    if (kerne[voll]) return kerne[voll];
    var fs = glatt(voll).match(/^(.+) fs$/), nach = false;
    if (fs && FREUNDSCHAFT[fs[1]]) return (kerne[voll] = FREUNDSCHAFT[fs[1]]);
    var t = voll.split(" ").filter(function (wort, i) {
      var weg = i > 0 && STAFFEL.test(glatt(wort));
      // "Quali 1", "Gruppe A", "Süd B": was danach allein steht, gehoert dazu
      if (!weg && nach && /^([a-h]|\d)$/.test(glatt(wort))) return false;
      nach = weg;
      return !weg;
    }).join(" ");
    // esrw.de schreibt "U7 Blau", der Verband "U7 RL Blau" - es gibt nur die eine
    return (kerne[voll] = t === "U7 RL" ? "U7" : t);
  }
  // regeln: { begrenzt: {liga: 1}, sr: {liga: {slug: 1}} }, null: gibt es nicht
  function kommtInfrage(liga, slug, regeln) {
    var k = ligaKern(liga);
    return !regeln || !regeln.begrenzt[k] || !!(regeln.sr[k] || {})[slug];
  }
  // Wen der Obmann am Spiel sieht. "da" hat geantwortet und kommt infrage,
  // "fragen" kaeme infrage, hat aber nichts gesagt, "sonst" zaehlt, wer
  // koennte, aber fuer die Liga nicht ausgewaehlt ist. Wer schon eingeteilt
  // ist, bleibt stehen: das hat jemand so entschieden.
  function sieben(leute, liga, regeln) {
    var da = leute.filter(function (a) { return a.dabei || kommtInfrage(liga, a.slug, regeln); }), k = ligaKern(liga), hat = {};
    leute.forEach(function (a) { hat[a.slug] = 1; });
    return { da: da, sonst: leute.filter(function (a) { return da.indexOf(a) < 0 && zaehlt(a); }).length,
      fragen: regeln && regeln.begrenzt[k] ? Object.keys(regeln.sr[k] || {}).filter(function (s) { return !hat[s]; }) : [] };
  }

  // Was an einem Vereinsnamen nichts unterscheidet
  var FUELLWORT = {};
  ("ev ec ehc esc eg erc esv sv evn tus hc spg sg der die das und von frauen senioren damen ice club junioren "
    + "gelb rot gruen blau").split(" ").forEach(function (w) { FUELLWORT[w] = 1; });
  function vereinswoerter(name) {
    return (glatt(name).match(/[a-z0-9]+/g) || []).filter(function (w) {
      return w.length > 2 && !FUELLWORT[w] && !/^u?\d+[a-z]?$/.test(w);
    });
  }
  // "Hamm" und "Hammer", "Ratingen" und "Ratinger" sind derselbe Ort,
  // "Bergisch" und "Bergkamen" nicht
  function gleichesWort(a, b) {
    var n = 0, kurz = Math.min(a.length, b.length);
    while (n < kurz && a[n] === b[n]) n++;
    return a === b || n >= Math.max(4, kurz - 1);
  }
  function gemeinsam(a, b) {
    return a.filter(function (x) { return b.some(function (y) { return gleichesWort(x, y); }); }).length;
  }
  // Wie sicher ist es dasselbe Spiel? 0 heisst: ist es nicht.
  function passung(p, e) {
    if (!p.beginn || tagVon(p.beginn) !== tagVon(e.beginn)) return 0;
    var ka = altersklasse(p.liga), kb = altersklasse(e.liga);
    if (ka && kb && ka !== kb) return 0;
    var seiten = String(e.paarung || "").split(/\s+-\s*/);
    var eh = vereinswoerter(seiten[0]), eg = vereinswoerter(seiten.slice(1).join(" "));
    var heim = gemeinsam(vereinswoerter(p.heim), eh), gast = gemeinsam(vereinswoerter(p.gast), eg);
    if (!heim && !gast) {
      // Heimrecht getauscht: kommt vor, zaehlt aber nur, wenn beide passen
      return gemeinsam(vereinswoerter(p.heim), eg) && gemeinsam(vereinswoerter(p.gast), eh) ? 5 : 0;
    }
    var punkte = (heim ? 3 : 0) + (gast ? 3 : 0);
    if (glatt(p.liga) === glatt(e.liga)) punkte += 2;
    if (gleichzeitig(p.beginn, e.beginn)) punkte += 2;
    // Zweite Mannschaften spielen oft am selben Tag wie die erste
    if (/\b1b\b/i.test(p.heim) === /\b1b\b/i.test(seiten[0])) punkte += 0.5;
    return punkte >= 5 ? punkte + Math.min(heim + gast, 5) / 10 : 0;
  }
  // Das beste Paar zuerst, jedes Spiel hoechstens einmal
  function zuordnen(portal, esrw) {
    var jeTag = nachTag(portal), paare = [], gefunden = {}, vergeben = {};
    esrw.forEach(function (e, i) {
      (jeTag[tagVon(e.beginn)] || []).forEach(function (p) {
        var n = passung(p, e); if (n) paare.push([n, p, e, i]);
      });
    });
    paare.sort(function (a, b) { return b[0] - a[0]; });
    paare.forEach(function (x) {
      if (gefunden[x[1].id] || vergeben[x[3]]) return;
      gefunden[x[1].id] = x[2]; vergeben[x[3]] = 1;
    });
    return { zu: gefunden, rest: esrw.filter(function (e, i) { return !vergeben[i]; }) };
  }

  function dabei(spiel, slug) { return (spiel.besetzung || []).some(function (b) { return b.slug === slug; }); }
  function nachTag(liste) {
    var je = {};
    liste.forEach(function (s) { if (s.beginn) { var t = tagVon(s.beginn); (je[t] = je[t] || []).push(s); } });
    return je;
  }
  function rang(a) { return a.status !== "kann" ? 2 : a.alt ? 1 : 0; }
  function zaehlt(a) { return rang(a) === 0; }
  // Gilt eine Antwort noch? Wer fuer Samstag zugesagt hat, kann am Mittwoch
  // darauf vielleicht nicht. Eine Verschiebung um weniger als eine Stunde am
  // selben Tag aendert daran nichts. Verglichen wird mit dem Termin, der bei
  // der Antwort galt - zurueckverlegt heisst also: gilt wieder.
  function ueberholt(antwort, spiel, aend) {
    var erste = ((aend && aend[spiel.id]) || []).filter(function (x) {
      return (x.art === "verlegt" || x.art === "angesetzt") && new Date(x.am) > new Date(antwort.geaendert);
    }).sort(function (a, b) { return new Date(a.am) - new Date(b.am); })[0];
    if (!erste) return false;
    if (!erste.vorher_beginn || !spiel.beginn) return true;
    if (tagVon(erste.vorher_beginn) !== tagVon(spiel.beginn)) return true;
    // Die Uhrzeit stand noch nicht fest: gemeldet hat man sich fuer den Tag
    return !erste.vorher_offen && Math.abs(new Date(erste.vorher_beginn) - new Date(spiel.beginn)) >= 3600000;
  }
  function kurzTag(iso) { var d = new Date(iso); return WT[d.getDay()] + ". " + zwei(d.getDate()) + "." + zwei(d.getMonth() + 1) + "."; }
  // Was am Spiel steht. Mehrmals verlegt: genannt wird der Termin, von dem
  // aus es in dieser Zeit losging, denn den hat man im Kopf.
  function aenderungsText(liste, spiel) {
    var raus = [];
    function erste(arten) { return liste.filter(function (x) { return arten.indexOf(x.art) >= 0; })[0]; }
    function wann(x) { return kurzTag(x.vorher_beginn) + (x.vorher_offen ? "" : " " + uhr(x.vorher_beginn)); }
    var v = erste(["verlegt", "angesetzt"]), ort = erste(["halle"]);
    if (erste(["neu"])) raus.push("Neu im Plan");
    else if (v && v.art === "verlegt") raus.push(spiel.beginn && gleichzeitig(v.vorher_beginn, spiel.beginn) ? "Verlegt und wieder zurück" : "Verlegt, vorher " + wann(v));
    else if (v) raus.push(v.vorher_beginn && spiel.beginn && tagVon(v.vorher_beginn) !== tagVon(spiel.beginn) ? "Angesetzt, vorher " + wann(v) : "Jetzt mit Uhrzeit");
    if (erste(["wieder"]) && !spiel.abgesagt && !spiel.weg) raus.push("Findet doch statt");
    if (ort && ort.vorher_ort !== spiel.ort) raus.push("Andere Halle, vorher " + ort.vorher_ort);
    return raus.join(". ");
  }
  // Wer hat sich zu diesem Spiel gemeldet? Die Antwort zum Spiel gilt vor
  // der zum Tag. "pfeift" sind die Spiele, fuer die jemand an dem Tag schon
  // eingeteilt ist, "dabei" heisst: genau fuer dieses, "alt": gemeldet,
  // bevor das Spiel verlegt wurde.
  // Fassung 368: zu einem Tag gehoeren Bullyzeiten (v88). Ausserhalb davon
  // ist er geblockt wie ein Tag ohne Eintrag. Steht die Uhrzeit des Spiels
  // noch nicht fest, zaehlt der Tag, und die Zeiten stehen dabei.
  function fenster(a) {
    var v = (a.von || "").slice(0, 5), b = (a.bis || "").slice(0, 5);
    return v && b ? "Bully " + v + " bis " + b : v ? "Bully ab " + v : b ? "Bully bis " + b : "";
  }
  function imFenster(a, spiel) {
    if (a.status !== "kann" || spiel.zeit_offen || !fenster(a)) return true;
    var t = uhr(spiel.beginn);
    return (!a.von || t >= a.von.slice(0, 5)) && (!a.bis || t <= a.bis.slice(0, 5));
  }
  function antworten(spiel, jeTag, jeSpiel, plan, eigenes, aend) {
    var je = {}, tag = spiel.beginn ? tagVon(spiel.beginn) : "";
    ((tag && jeTag[tag]) || []).forEach(function (a) {
      if (!imFenster(a, spiel)) return;
      je[a.slug] = { slug: a.slug, status: a.status, notiz: [a.notiz, spiel.zeit_offen ? fenster(a) : ""].filter(Boolean).join(", "), ganzerTag: true };
    });
    (jeSpiel[spiel.id] || []).forEach(function (a) {
      var t = je[a.slug], alt = ueberholt(a, spiel, aend);
      // Die Antwort zum neuen Tag weiss es besser als die zum alten Termin
      if (alt && t) return;
      je[a.slug] = { slug: a.slug, status: a.status, notiz: a.notiz || (t && t.status === a.status ? t.notiz : ""), ganzerTag: false, alt: alt };
    });
    return Object.keys(je).map(function (slug) {
      var a = je[slug];
      a.dabei = !!eigenes && dabei(eigenes, slug);
      a.pfeift = ((tag && plan[tag]) || []).filter(function (e) { return e !== eigenes && dabei(e, slug); });
      return a;
    }).sort(function (a, b) {
      return rang(a) - rang(b) || a.pfeift.length - b.pfeift.length || (a.slug < b.slug ? -1 : 1);
    });
  }
  // Ohne Uhrzeit steht beim Verband 00:00 - das gehoert ans Ende des Tages
  function ordnen(a, b) {
    if (!a.beginn || !b.beginn) return a.beginn ? -1 : b.beginn ? 1 : 0;
    if (tagVon(a.beginn) !== tagVon(b.beginn)) return new Date(a.beginn) - new Date(b.beginn);
    return (a.zeit_offen ? 1 : 0) - (b.zeit_offen ? 1 : 0) || new Date(a.beginn) - new Date(b.beginn)
      || (a.liga < b.liga ? -1 : a.liga > b.liga ? 1 : 0) || (a.heim < b.heim ? -1 : 1);
  }

  // ------------------------------------------------------------- Zustand

  var box = null, ctx = null, z = null, h = null;
  var spiele = [], rest = [], zu = {}, tage = {}, meldungen = {}, einteilung = {}, aend = {}, frisch = {}, lauf = null, quelle = "ehv", umkreis = "region";
  // regeln: siehe kommtInfrage(). erfahrung: wer hat eine Liga wie oft gepfiffen
  var regeln = null, erfahrung = null, erfahrungFehlt = false, achse = "liga", offen = "";
  var teil = "frei", suche = "", gruppe = "", auswahl = "", zeigeBis = 60, kette = Promise.resolve();

  function name(slug) {
    var p = ctx.personMit(slug), t = String(p ? p.name : slug).split(",");
    return t[1] ? t[1].trim() + " " + t[0].trim() : t[0];
  }
  function paarung(s) { return s.art === "turnier" ? "Turnier bei " + s.heim : s.heim + (s.gast ? " – " + s.gast : ""); }
  function anzahl(n, eins, viele) { return n + " " + (n === 1 ? eins : viele); }
  function leeren(e) { while (e.firstChild) e.removeChild(e.firstChild); }

  // Die Datenbank gibt hoechstens 1000 Zeilen auf einmal heraus
  function alle(anfrage) {
    var raus = [];
    function weiter(ab) {
      return Promise.resolve(anfrage().range(ab, ab + 999)).then(function (r) {
        if (r.error) throw r.error;
        raus = raus.concat(r.data || []);
        return (r.data || []).length === 1000 ? weiter(ab + 1000) : raus;
      });
    }
    return weiter(0);
  }
  function jeSchluessel(zeilen, feld) {
    var je = {};
    zeilen.forEach(function (a) { (je[a[feld]] = je[a[feld]] || []).push(a); });
    return je;
  }
  // Vor schema.sql v85 gibt es die Tabellen nicht. Dann kommt jeder infrage,
  // so wie bis Fassung 360. Wer das Portal nicht fuehrt, fragt gar nicht erst.
  function regelnHolen() {
    if (z.rolle !== "fuehren") return Promise.resolve(null);
    return Promise.all([
      alle(function () { return z.sb.from("portal_ligen").select("*").order("liga"); }),
      alle(function () { return z.sb.from("portal_liga_sr").select("liga,slug").order("liga").order("slug"); })
    ]).then(function (r) {
      var neu = { begrenzt: {}, quelle: {}, sr: {} };
      r[0].forEach(function (l) { neu.quelle[l.liga] = l.quelle; if (l.begrenzt) neu.begrenzt[l.liga] = 1; });
      r[1].forEach(function (x) { (neu.sr[x.liga] = neu.sr[x.liga] || {})[x.slug] = 1; });
      return neu;
    }).catch(function (e) { if (z.tabelleFehlt(e)) return null; throw e; });
  }
  function istDeb(s) { return !!(window.Mitglieder && window.Mitglieder.istDeb && window.Mitglieder.istDeb(s)); }
  // Ergibt false, wenn inzwischen der andere Verband dran ist
  function holen() {
    var heute = new Date(), gefragt = quelle; heute.setHours(0, 0, 0, 0);
    function vom(tabelle) { return z.sb.from(tabelle).select("*").eq("quelle", gefragt); }
    function nurMeine(q) { return z.rolle === "fuehren" ? q : q.eq("user_id", z.uid); }
    return Promise.all([
      alle(function () { return vom("portal_spiele").gte("beginn", heute.toISOString()).order("id"); }),
      alle(function () { return vom("portal_spiele").is("beginn", null).order("id"); }),
      alle(function () { return nurMeine(z.sb.from("portal_tage").select("*").gte("datum", tagVon(heute))).order("datum").order("user_id"); }),
      alle(function () { return nurMeine(z.sb.from("portal_meldungen").select("*")).order("spiel").order("user_id"); }),
      Promise.resolve(z.sb.from("portal_lauf").select("*").eq("id", QUELLEN[gefragt].nr).maybeSingle()),
      alle(function () { return vom("portal_aenderungen").order("am").order("spiel").order("art"); }),
      regelnHolen()
    ]).then(function (r) {
      if (gefragt !== quelle) return false;
      regeln = r[6];
      aend = jeSchluessel(r[5], "spiel");
      var seit = Date.now() - NEU_TAGE * TAG;
      frisch = jeSchluessel(r[5].filter(function (a) { return new Date(a.am) >= seit; }), "spiel");
      tage = jeSchluessel(r[2], "datum");
      meldungen = jeSchluessel(r[3], "spiel");
      lauf = r[4].data || null;
      spiele = r[0].concat(r[1]).sort(ordnen);
      var kommend = (ctx.daten.spiele || []).filter(function (s) {
        return new Date(s.beginn) >= heute && !ctx.istAusgeblendet(ctx.kennungVon(s));
      });
      einteilung = nachTag(kommend);
      function hier(s) { return istDeb(s) === (gefragt === "deb"); }
      var x = zuordnen(spiele, kommend.filter(hier)); zu = x.zu;
      // Was nur auf esrw.de steht (Auswahlspiele). Wer die DEB-Seite nicht
      // sieht, findet deren Spiele hier - sonst fehlten sie ihm ganz.
      rest = x.rest.concat(z.deb ? [] : kommend.filter(function (s) { return !hier(s); })).map(function (e) {
        var t = String(e.paarung || "").split(/\s+-\s*/);
        var s = { id: "esrw:" + ctx.kennungVon(e), liga: e.liga || "", art: "spiel", beginn: e.beginn, heim: t[0],
                  gast: t.slice(1).join(" - "), ort: e.halle || "", teams: "", nurEsrw: true };
        zu[s.id] = e;
        return s;
      });
      return true;
    });
  }

  // ------------------------------------------------------------ Antworten

  function meine(tab, schluessel) {
    return (tab[schluessel] || []).filter(function (a) { return a.user_id === z.uid; })[0] || null;
  }
  // Meine Antwort, solange sie gilt. Nach einer Verlegung stehen beide
  // Knoepfe wieder offen: noch einmal "Ich kann" bestaetigt, statt die
  // Antwort zurueckzunehmen.
  function gueltig(art, schluessel) {
    var ich = meine(art === "tag" ? tage : meldungen, schluessel);
    if (!ich || art === "tag") return ich;
    var s = spiele.filter(function (x) { return x.id === schluessel; })[0];
    return s && ueberholt(ich, s, aend) ? null : ich;
  }
  // art: "tag" oder "spiel". Derselbe Knopf noch einmal nimmt zurueck.
  // Angezeigt wird sofort; geht beim Server etwas schief, gilt, was dort
  // steht. Die Kette haelt die Reihenfolge, wenn jemand schnell tippt.
  function antworte(art, schluessel, status, notiz) {
    var istTag = art === "tag", tab = istTag ? tage : meldungen, alt = gueltig(art, schluessel), neu = null;
    var tabelle = istTag ? "portal_tage" : "portal_meldungen", spalte = istTag ? "datum" : "spiel";
    if (notiz !== undefined || !alt || alt.status !== status) {
      neu = { user_id: z.uid, slug: z.slug, status: status, notiz: notiz !== undefined ? notiz : "", geaendert: new Date().toISOString() };
      neu[spalte] = schluessel;
      // Nur eine Notiz dazu laesst die Bullyzeiten stehen, "Ich kann" meint den ganzen Tag
      if (istTag) { neu.von = (notiz !== undefined && alt && alt.von) || null; neu.bis = (notiz !== undefined && alt && alt.bis) || null; }
    }
    tab[schluessel] = (tab[schluessel] || []).filter(function (a) { return a.user_id !== z.uid; }).concat(neu ? [neu] : []);
    sichern(function () {
      return neu ? (istTag ? z.tageSpeichern([neu]) : z.sb.from(tabelle).upsert(neu, { onConflict: "user_id," + spalte }))
        : z.sb.from(tabelle).delete().eq("user_id", z.uid).eq(spalte, schluessel);
    });
  }
  function sichern(fn) {
    kette = kette.then(fn).then(function (r) {
      if (r && r.error) throw r.error;
    }).catch(function (e) {
      window.zeigeToast("Nicht gespeichert: " + z.fehlerText(e), "warn");
      return holen().then(function (da) { if (da) zeichnen(); }, function () {});
    });
  }
  // Zwei Knoepfe: ich kann, ich kann nicht. Gilt schon der ganze Tag, ist
  // der passende beim Spiel nur umrandet.
  function wahl(art, schluessel, vomTag, neu) {
    var ich = gueltig(art, schluessel);
    function knopf(status, text, zeichen) {
      var an = !!ich && ich.status === status, erbt = !ich && vomTag === status;
      return h("button", { type: "button", class: "pt-knopf " + status + (an ? " an" : erbt ? " erbt" : ""), "aria-pressed": an ? "true" : "false",
        "aria-label": text + (erbt ? ", gilt schon über den ganzen Tag" : ""), title: text, "data-k": art + schluessel + status,
        onclick: function () { antworte(art, schluessel, status); neu(art + schluessel + status); } },
        [ctx.ikone(zeichen), art === "tag" ? h("span", { text: text }) : null]);
    }
    return h("span", { class: "pt-wahl" }, [knopf("kann", "Ich kann", "i-check"), knopf("nicht", "Kann nicht", "i-x")]);
  }
  function notizKnopf(art, schluessel, neu) {
    var ich = gueltig(art, schluessel), k = art + schluessel + "notiz";
    if (!ich) return null;
    return h("button", { type: "button", class: "textknopf pt-notiz", "data-k": k, text: ich.notiz ? "Notiz: " + ich.notiz : "Notiz dazu",
      onclick: function () {
        ctx.eingabe({ titel: "Notiz für den Obmann", text: "Zum Beispiel „ab 14 Uhr“ oder „nur mit Mitfahrt“.", ja: "Speichern",
          eingabe: { wert: ich.notiz, max: 200, platzhalter: "ab 14 Uhr" } }).then(function (t) {
          if (t === null) return;
          antworte(art, schluessel, ich.status, t.trim()); neu(k);
        });
      } });
  }

  // -------------------------------------------------------------- Zeilen

  function pille(liga) {
    var f = ctx.ligaFarbe(liga), l = h("span", { class: "liga", "data-farbe": "1", text: liga });
    l.style.background = f.bg; l.style.color = f.fg;
    return l;
  }
  function kopf(s) {
    var marke = s.abgesagt ? "abgesagt" : s.weg ? "nicht mehr im Plan" : s.nurEsrw ? "nur auf esrw.de" : "", neues = frisch[s.id] ? aenderungsText(frisch[s.id], s) : "";
    return [h("span", { class: "pt-zeit", text: !s.beginn || s.zeit_offen ? "offen" : uhr(s.beginn) }),
      h("span", { class: "pt-text" + (s.abgesagt || s.weg ? " weg" : "") }, [
        h("span", { class: "pt-kopf" }, [pille(s.liga), marke ? h("i", { class: "pt-marke" + (s.nurEsrw ? " still" : ""), text: marke }) : null]),
        h("b", { text: paarung(s) }), s.ort ? h("small", { text: s.ort }) : null, neues ? h("small", { class: "pt-neu", text: neues }) : null])];
  }
  function zeileFrei(s, neu) {
    var tag = s.beginn ? meine(tage, tagVon(s.beginn)) : null, e = zu[s.id], teile = kopf(s), n = notizKnopf("spiel", s.id, neu);
    if (e && dabei(e, z.slug)) teile[1].appendChild(h("small", { class: "pt-ich", text: "Du bist eingeteilt" }));
    if (meine(meldungen, s.id) && !gueltig("spiel", s.id)) teile[1].appendChild(h("small", { class: "pt-warn",
      text: "Du hattest „" + (meine(meldungen, s.id).status === "kann" ? "Ich kann" : "Kann nicht") + "“ gesagt, bevor es verlegt wurde. Bitte noch einmal antworten." }));
    if (n) teile[1].appendChild(n);
    return h("div", { class: "pt-spiel" }, teile.concat([wahl("spiel", s.id, tag && imFenster(tag, s) ? tag.status : "", neu)]));
  }
  // Turniere stehen auf esrw.de als "GSC Moers -"
  function kurz(e) { return uhr(e.beginn) + " " + String(e.paarung || "").replace(/\s+-\s*$/, ""); }
  function besetzungText(e) {
    return (e.besetzung || []).map(function (b) { return b.slug ? name(b.slug) : b.name; }).join(", ");
  }
  function andereZeit(s) { var e = zu[s.id]; return !!e && !s.nurEsrw && !s.zeit_offen && !gleichzeitig(e.beginn, s.beginn); }
  function kandidaten(s) { return sieben(antworten(s, tage, meldungen, einteilung, zu[s.id], aend), s.liga, regeln); }
  function begrenzt(s) { return !!regeln && !!regeln.begrenzt[ligaKern(s.liga)]; }
  // Wer noch gefragt werden kann: zuerst, wer an dem Tag nirgends steht
  function fragenText(slugs, s) {
    var tag = s.beginn ? einteilung[tagVon(s.beginn)] || [] : [];
    function belegt(slug) { return tag.some(function (e) { return dabei(e, slug); }); }
    return slugs.slice().sort(function (a, b) { return belegt(a) - belegt(b) || (a < b ? -1 : 1); })
      .map(function (slug) { return name(slug) + (belegt(slug) ? " (pfeift schon)" : ""); }).join(", ");
  }
  function zeileUebersicht(s) {
    var e = zu[s.id], teile = kopf(s), k = kandidaten(s), leute = k.da, kern = ligaKern(s.liga);
    // Die Oberliga besetzt der DEB selbst: dass ein Spiel nicht auf esrw.de
    // steht, ist dort kein Versaeumnis
    teile[1].appendChild(e ? h("small", { class: "pt-gespann", text: besetzungText(e) || "Ohne Namen eingeteilt" })
      : quelle === "deb" ? h("small", { text: "Steht nicht auf esrw.de" }) : h("small", { class: "pt-ohne", text: "Auf esrw.de noch ohne Einteilung" }));
    if (andereZeit(s)) teile[1].appendChild(h("small", { class: "pt-warn", text: "Auf esrw.de steht " + uhr(e.beginn) + " Uhr" }));
    if (!leute.length && !k.sonst && !begrenzt(s)) return h("div", { class: "pt-spiel" }, teile);
    var n = leute.filter(zaehlt).length;
    teile.push(h("span", { class: "pt-zahl" + (n ? "" : leute.length ? " null" : " still") }, [h("b", { text: String(n) }), h("small", { text: n === 1 ? "kann" : "können" })]));
    return h("details", { class: "pt-auf" }, [h("summary", { class: "pt-spiel" }, teile),
      !leute.length ? null : h("ul", { class: "pt-leute" }, leute.map(function (a) {
        var dazu = [a.alt ? "vor der Verlegung gemeldet" : "", a.notiz, a.dabei ? "hier eingeteilt" : "", a.pfeift.length ? "pfeift schon " + a.pfeift.map(kurz).join(", ") : ""].filter(Boolean).join(" · ");
        return h("li", { class: a.status + (a.alt ? " alt" : "") }, [ctx.ikone(a.status === "kann" ? "i-check" : "i-x"), h("span", {}, [
          h("a", { href: "#" + a.slug, text: name(a.slug) }), dazu ? h("small", { text: dazu }) : null])]);
      })),
      k.fragen.length ? h("p", { class: "pt-fragen" }, [h("b", { text: "Noch keine Antwort: " }), fragenText(k.fragen, s)]) : null,
      begrenzt(s) && !Object.keys(regeln.sr[kern] || {}).length ? h("p", { class: "pt-fragen pt-warn", text: "Für " + kern + " ist noch niemand ausgewählt." }) : null,
      k.sonst ? h("p", { class: "pt-fragen", text: anzahl(k.sonst, "Kollege könnte", "Kollegen könnten") + " auch, " + (k.sonst === 1 ? "ist" : "sind") + " aber nicht für " + kern + " ausgewählt." }) : null,
      h("div", { class: "pt-wege" }, [
        e ? h("a", { class: "textknopf pt-mehr", href: "#spiel/" + encodeURIComponent(ctx.kennungVon(e)), text: "Spielseite öffnen" }) : null,
        regeln ? h("button", { type: "button", class: "textknopf pt-mehr", text: "Wer darf " + kern + "?", onclick: function () {
          teil = "ligen"; achse = "liga"; offen = kern; zeichnen();
          var d = box.querySelector(".pt-liga[open]"); if (d) d.scrollIntoView({ block: "center" });
        } }) : null])]);
  }

  // --------------------------------------------------------------- Ligen

  // Die Ligen dieses Verbands im Plan, dazu was frueher eingetragen wurde:
  // ist eine Liga durch, soll man ihre Auswahl trotzdem noch aendern koennen
  function ligenListe() {
    var je = {};
    spiele.concat(rest).forEach(function (s) { var k = ligaKern(s.liga); if (k && !s.weg) je[k] = (je[k] || 0) + 1; });
    Object.keys(regeln.quelle).forEach(function (k) { if (regeln.quelle[k] === quelle) je[k] = je[k] || 0; });
    return Object.keys(je).map(function (k) { return { liga: k, spiele: je[k] }; }).sort(function (a, b) {
      return klassenRang(gruppeVon(a.liga)) - klassenRang(gruppeVon(b.liga)) || (a.liga < b.liga ? -1 : 1);
    });
  }
  function ausgewaehlt(liga) { return Object.keys(regeln.sr[liga] || {}); }
  function personen() {
    var da = {}, liste = (ctx.daten.personen || []).map(function (p) { da[p.slug] = 1; return { slug: p.slug, sortiert: glatt(p.name) }; });
    // Wer nicht mehr in der Liste steht, aber noch ausgewaehlt ist
    Object.keys(regeln.sr).forEach(function (l) { ausgewaehlt(l).forEach(function (s) { if (!da[s]) { da[s] = 1; liste.push({ slug: s, sortiert: s }); } }); });
    return liste.sort(function (a, b) { return a.sortiert < b.sortiert ? -1 : 1; });
  }
  // Diese und die letzte Saison, sonst gaebe es im September nichts
  function erfahrungSeit() { var d = new Date(); return new Date(d.getFullYear() - (d.getMonth() < 6 ? 2 : 1), 6, 1); }
  function erfahrungHolen() {
    if (erfahrung || !z.archiv) return Promise.resolve(false);
    return alle(function () {
      return z.sb.from("spiele_archiv").select("kennung,liga,besetzung").gte("beginn", erfahrungSeit().toISOString()).lte("beginn", new Date().toISOString()).order("kennung");
    }).then(function (zeilen) {
      erfahrung = {}; erfahrungFehlt = false;
      zeilen.forEach(function (s) {
        var je = erfahrung[ligaKern(s.liga)] = erfahrung[ligaKern(s.liga)] || {}, hat = {};
        (s.besetzung || []).forEach(function (b) { if (b.slug && !hat[b.slug]) { hat[b.slug] = 1; je[b.slug] = (je[b.slug] || 0) + 1; } });
      });
      return true;
    }).catch(function () { erfahrungFehlt = true; return true; });
  }
  function oft(liga, slug) { return ((erfahrung || {})[liga] || {})[slug] || 0; }

  // Jede Liga, an der etwas haengt, braucht ihre Zeile in portal_ligen
  function ligaSichern(liga) {
    var neu = { liga: liga, quelle: regeln.quelle[liga] || quelle, begrenzt: !!regeln.begrenzt[liga], geaendert: new Date().toISOString() };
    regeln.quelle[liga] = neu.quelle;
    sichern(function () { return z.sb.from("portal_ligen").upsert(neu, { onConflict: "liga" }); });
  }
  function begrenzen(liga, an) {
    if (an) regeln.begrenzt[liga] = 1; else delete regeln.begrenzt[liga];
    ligaSichern(liga);
  }
  function auswaehlen(liga, slugs, an) {
    var je = regeln.sr[liga] = regeln.sr[liga] || {};
    slugs.forEach(function (s) { if (an) je[s] = 1; else delete je[s]; });
    if (!regeln.quelle[liga]) ligaSichern(liga);
    sichern(function () {
      var t = z.sb.from("portal_liga_sr");
      return an ? t.upsert(slugs.map(function (s) { return { liga: liga, slug: s }; }), { onConflict: "liga,slug" })
        : t.delete().eq("liga", liga).in("slug", slugs);
    });
  }

  function ligaStand(liga) {
    var n = ausgewaehlt(liga).length;
    return !regeln.begrenzt[liga] ? ["für alle", ""] : n ? [n + " ausgewählt", " an"] : ["niemand", " warn"];
  }
  // Eine Zeile zum Aufklappen. Der Inhalt entsteht erst dann: 25 Ligen mal
  // 90 Kollegen waeren zweitausend Haekchen auf einmal.
  function klappe(schluessel, kopfTeile, inhalt) {
    var d = h("details", { class: "karte pt-liga" }, [h("summary", {}, kopfTeile)]), innen = null;
    function bauen() { var neu = inhalt(bauen); if (innen) innen.replaceWith(neu); else d.appendChild(neu); innen = neu; }
    d.addEventListener("toggle", function () { if (d.open) { offen = schluessel; if (!innen) bauen(); } else if (offen === schluessel) offen = ""; });
    if (offen === schluessel) { d.open = true; bauen(); }
    return d;
  }
  function suchfeld(platzhalter, fn) {
    var f = h("input", { type: "search", placeholder: platzhalter, "aria-label": platzhalter, autocomplete: "off", spellcheck: "false" });
    f.addEventListener("input", function () { fn(glatt(f.value).split(/\s+/).filter(Boolean)); });
    return f;
  }
  function passtName(p, worte) { return worte.every(function (w) { return p.sortiert.indexOf(w) >= 0; }); }
  function zaehltText() { return h("p", { class: "meta", text: "Gezählt sind Spiele seit Juli " + erfahrungSeit().getFullYear() + "." }); }

  function ligaKarte(l, andere) {
    var liga = l.liga, stand = h("small", {});
    function standNeu() { var t = ligaStand(liga); stand.textContent = t[0]; stand.className = "pt-stufe" + t[1]; }
    standNeu();
    return klappe(liga, [pille(liga), h("small", { class: "pt-wieviel", text: l.spiele ? anzahl(l.spiele, "Spiel", "Spiele") : "gerade keine Spiele" }), stand], function (neu) {
      var nur = !!regeln.begrenzt[liga], kinder = [umschalter("pt-quelle", "Wer kommt infrage?", nur ? "nur" : "alle", [["alle", "Alle Kollegen"], ["nur", "Nur ausgewählte"]], function (w) {
        begrenzen(liga, w === "nur"); standNeu(); neu();
      })];
      if (!nur) {
        var n = ausgewaehlt(liga).length;
        kinder.push(h("p", { class: "meta", text: "Jeder, der sich meldet, taucht bei diesen Spielen auf." + (n ? " Deine Auswahl (" + n + ") bleibt gemerkt." : "") }));
        return h("div", { class: "pt-innen" }, kinder);
      }
      var je = regeln.sr[liga] || {};
      // Wer schon ausgewaehlt ist, steht oben - aber nur beim Aufklappen
      // sortiert, sonst spraenge die Zeile beim Antippen weg
      var leute = personen().map(function (p) { return { slug: p.slug, sortiert: p.sortiert, oft: oft(liga, p.slug), oben: je[p.slug] ? 1 : 0 }; })
        .sort(function (a, b) { return b.oben - a.oben || b.oft - a.oft || (a.sortiert < b.sortiert ? -1 : 1); });
      var schon = leute.filter(function (p) { return p.oft && !je[p.slug]; });
      if (!ausgewaehlt(liga).length) kinder.push(h("p", { class: "achtung", text: "Noch niemand ausgewählt. Bis dahin taucht bei diesen Spielen niemand auf." }));
      if (schon.length) kinder.push(h("button", { type: "button", class: "mg-haupt zweit pt-alle", text: schon.length === 1 ? "Einen dazunehmen, der sie schon gepfiffen hat" : "Alle " + schon.length + " dazunehmen, die sie schon gepfiffen haben",
        onclick: function () { auswaehlen(liga, schon.map(function (p) { return p.slug; }), true); standNeu(); neu(); } }));
      var vorbilder = andere.filter(function (x) { return x !== liga && ausgewaehlt(x).some(function (s) { return !je[s]; }); });
      if (vorbilder.length) {
        var von = h("select", { "aria-label": "Auswahl einer anderen Liga dazunehmen" }, [h("option", { value: "", text: "Dieselben wie in …" })].concat(vorbilder.map(function (x) {
          return h("option", { value: x, text: x + " (" + ausgewaehlt(x).length + ")" });
        })));
        von.addEventListener("change", function () {
          if (von.value) auswaehlen(liga, ausgewaehlt(von.value).filter(function (s) { return !je[s]; }), true);
          standNeu(); neu();
        });
        kinder.push(von);
      }
      var liste = h("div", { class: "pt-wer" });
      function zeigeListe(worte) {
        leeren(liste);
        leute.filter(function (p) { return passtName(p, worte); }).forEach(function (p) {
          var haken = h("input", { type: "checkbox" }); haken.checked = !!(regeln.sr[liga] || {})[p.slug];
          haken.addEventListener("change", function () { auswaehlen(liga, [p.slug], haken.checked); standNeu(); });
          liste.appendChild(h("label", {}, [haken, h("span", { text: name(p.slug) }), p.oft ? h("small", { text: p.oft === 1 ? "1 Spiel" : p.oft + " Spiele" }) : null]));
        });
        if (!liste.firstChild) liste.appendChild(h("p", { class: "meta", text: "Kein Name passt dazu." }));
      }
      zeigeListe([]);
      if (leute.length > 10) kinder.push(suchfeld("Kollegen suchen …", zeigeListe));
      if (leute.some(function (p) { return p.oft; })) kinder.push(zaehltText());
      kinder.push(liste);
      return h("div", { class: "pt-innen" }, kinder);
    });
  }
  function personKarte(p, ligen) {
    var stand = h("small", {});
    function standNeu() {
      var n = ligen.filter(function (l) { return (regeln.sr[l.liga] || {})[p.slug]; }).length;
      stand.textContent = n ? anzahl(n, "Liga", "Ligen") : "keine Liga"; stand.className = "pt-stufe" + (n ? " an" : "");
    }
    standNeu();
    return klappe(p.slug, [h("b", { text: name(p.slug) }), stand], function (neu) {
      var schon = ligen.filter(function (l) { return oft(l.liga, p.slug) && !(regeln.sr[l.liga] || {})[p.slug]; });
      return h("div", { class: "pt-innen" }, [
        schon.length ? h("button", { type: "button", class: "mg-haupt zweit pt-alle", text: schon.length === 1 ? "Die eine Liga dazunehmen, die schon dran war" : "Alle " + schon.length + " Ligen dazunehmen, die schon dran waren",
          onclick: function () { schon.forEach(function (l) { auswaehlen(l.liga, [p.slug], true); }); standNeu(); neu(); } }) : null,
        h("div", { class: "pt-chips" }, ligen.map(function (l) {
          var b = h("button", { type: "button", class: "pt-chip" + (regeln.begrenzt[l.liga] ? "" : " offen"), title: regeln.begrenzt[l.liga] ? "" : "Diese Liga ist noch für alle offen" }, [
            h("span", { text: l.liga }), oft(l.liga, p.slug) ? h("small", { text: oft(l.liga, p.slug) + "×" }) : null]);
          function zeigen() { var an = !!(regeln.sr[l.liga] || {})[p.slug]; b.classList.toggle("an", an); b.setAttribute("aria-pressed", an ? "true" : "false"); }
          b.addEventListener("click", function () { auswaehlen(l.liga, [p.slug], !(regeln.sr[l.liga] || {})[p.slug]); zeigen(); standNeu(); });
          zeigen();
          return b;
        })), ligen.some(function (l) { return oft(l.liga, p.slug); }) ? zaehltText() : null]);
    });
  }
  function ligenZeichnen(ziel) {
    leeren(ziel);
    if (!regeln) {
      ziel.appendChild(h("p", { class: "achtung", text: "Dafür fehlt noch der neue Teil der Datenbank. Bitte supabase/schema.sql (v85) einmal ganz ausführen." }));
      return;
    }
    var ligen = ligenListe(), namen = ligen.map(function (l) { return l.liga; });
    ziel.appendChild(h("p", { class: "meta pt-erklaert", text: "Lege fest, wer für eine Liga infrage kommt. In der Übersicht tauchen dann nur diese Kollegen auf. Die Kollegen sehen davon nichts und können sich weiter für alle Spiele melden." }));
    ziel.appendChild(umschalter("pt-quelle", "Ordnen", achse, [["liga", "Nach Liga"], ["person", "Nach Kollege"]], function (w) { achse = w; offen = ""; ligenZeichnen(ziel); }));
    if (erfahrungFehlt) ziel.appendChild(h("p", { class: "meta", text: "Die bisherigen Spiele lassen sich gerade nicht laden. Deshalb fehlen hier die Vorschläge." }));
    if (!ligen.length) { ziel.appendChild(ctx.leerZustand("Hier stehen noch keine Ligen.", null, "i-cal")); return; }
    if (achse === "liga") { ligen.forEach(function (l) { ziel.appendChild(ligaKarte(l, namen)); }); return; }
    if (namen.some(function (l) { return !regeln.begrenzt[l]; })) ziel.appendChild(h("p", { class: "meta", text: "Gestrichelt: Die Liga ist noch für alle offen. Deine Auswahl gilt erst, wenn du sie unter „Nach Liga“ auf „Nur ausgewählte“ stellst." }));
    var liste = h("div", {}), leute = personen();
    function zeigeListe(worte) {
      leeren(liste);
      leute.filter(function (p) { return passtName(p, worte); }).forEach(function (p) { liste.appendChild(personKarte(p, ligen)); });
      if (!liste.firstChild) liste.appendChild(h("p", { class: "meta", text: "Kein Name passt dazu." }));
    }
    ziel.appendChild(suchfeld("Kollegen suchen …", zeigeListe));
    zeigeListe([]);
    ziel.appendChild(liste);
  }

  // ---------------------------------------------------------------- Tage

  function tagTitel(tag) {
    var t = tag.split("-"), d = new Date(+t[0], t[1] - 1, +t[2]), heute = new Date(); heute.setHours(0, 0, 0, 0);
    var n = Math.round((d - heute) / 86400000);
    return (n === 0 ? "Heute, " : n === 1 ? "Morgen, " : "") + WT[d.getDay()] + ". " + zwei(d.getDate()) + "." + zwei(d.getMonth() + 1) + ".";
  }
  // Nach einem Tipp wird nur dieser Tag neu gebaut - die Liste springt nicht
  function tagBauen(tag, liste) {
    var abschnitt = null;
    function neu(fokus) {
      var alt = abschnitt; abschnitt = bauen(); alt.replaceWith(abschnitt);
      var b = [].slice.call(abschnitt.querySelectorAll("[data-k]")).filter(function (x) { return x.getAttribute("data-k") === fokus; })[0];
      if (b) b.focus({ preventScroll: true });
    }
    function satz(vorn, teile) { return h("p", { class: "pt-ganz" }, [h("b", { text: vorn }), teile.join(", ")]); }
    function bauen() {
      var unter = [anzahl(liste.length, "Spiel", "Spiele")], oben = h("div", { class: "pt-tagkopf" }), kinder = [oben];
      if (teil === "uebersicht") {
        var ohne = liste.filter(function (s) { return !zu[s.id] && !s.abgesagt && !s.weg; }).length;
        if (ohne) unter.push(ohne + " " + QUELLEN[quelle].ohne);
        // Nur wer fuer mindestens eines der Spiele infrage kommt
        var ganz = (tage[tag] || []).filter(function (a) {
          return a.status === "kann" && liste.some(function (s) { return imFenster(a, s) && kommtInfrage(s.liga, a.slug, regeln); });
        });
        if (ganz.length) kinder.push(satz("An dem Tag frei: ", ganz.map(function (a) {
          var mehr = [fenster(a), a.notiz].filter(Boolean).join(", ");
          return name(a.slug) + (mehr ? " (" + mehr + ")" : "");
        })));
      }
      oben.appendChild(h("span", {}, [h("h3", { text: tag ? tagTitel(tag) : "Noch ohne Termin" }), h("small", { text: unter.join(", ") })]));
      if (teil === "frei" && tag) {
        oben.appendChild(wahl("tag", tag, "", neu));
        var ich = meine(tage, tag), f = ich && ich.status === "kann" ? fenster(ich) : "";
        if (f) kinder.push(satz("Nur ", [f]));
        var n = notizKnopf("tag", tag, neu); if (n) kinder.push(n);
        var schon = (einteilung[tag] || []).filter(function (e) { return dabei(e, z.slug); });
        if (schon.length) kinder.push(satz("Du pfeifst schon: ", schon.map(kurz)));
      }
      liste.forEach(function (s) { kinder.push(teil === "frei" ? zeileFrei(s, neu) : zeileUebersicht(s)); });
      return h("section", { class: "karte pt-tag" }, kinder);
    }
    abschnitt = bauen();
    return abschnitt;
  }

  // ---------------------------------------------------------------- Seite

  // was: die Auswahl, fuer die gefragt wird - die Zeile "n Spiele neu oder
  // geaendert" zaehlt mit derselben Funktion, die danach die Liste filtert
  function passt(s, worte, was) {
    var e = zu[s.id], gemeldet = (meldungen[s.id] || []).length > 0, auswahl = was;
    if (s.weg || s.abgesagt) {
      if (teil === "frei" || auswahl === "ohne") return false;
      // Verschwundene Spiele nur, solange noch etwas daran haengt
      if (s.weg && !e && !gemeldet && !(auswahl === "neu" && frisch[s.id])) return false;
    }
    // Was schon auf esrw.de steht oder wofuer sich jemand gemeldet hat,
    // geht uns etwas an, auch wenn die Halle weit weg ist
    if (quelle === "deb" && umkreis === "region" && !s.region && !e && !gemeldet) return false;
    if (auswahl === "neu" && !frisch[s.id]) return false;
    if (gruppe && gruppeVon(s.liga) !== gruppe) return false;
    if (auswahl === "ohne" && e) return false;
    if (auswahl === "zeit" && !andereZeit(s)) return false;
    if (auswahl === "kann" && !kandidaten(s).da.some(zaehlt)) return false;
    if (auswahl === "keiner" && (e || s.abgesagt || s.weg || kandidaten(s).da.some(zaehlt))) return false;
    if (auswahl === "meine" && !meine(meldungen, s.id) && !(s.beginn && meine(tage, tagVon(s.beginn)))) return false;
    if (!worte.length) return true;
    var text = glatt([s.liga, s.liga_lang, paarung(s), s.teams, s.ort, e ? besetzungText(e) : ""].join(" "));
    return worte.every(function (w) { return text.indexOf(w) >= 0; });
  }
  function listeZeichnen() {
    var ziel = box.querySelector(".pt-liste"); if (!ziel) return;
    leeren(ziel);
    var worte = glatt(suche).split(/\s+/).filter(Boolean);
    var alles = teil === "uebersicht" ? spiele.concat(rest).sort(ordnen) : spiele;
    function nur(was) { return alles.filter(function (s) { return passt(s, worte, was); }); }
    var treffer = nur(auswahl), neues = auswahl ? 0 : nur("neu").length;
    if (neues) ziel.appendChild(h("button", { type: "button", class: "karte pt-neues", onclick: function () { auswahl = "neu"; zeigeBis = 60; zeichnen(); } }, [
      ctx.ikone("i-bell"), h("span", {}, [h("b", { text: anzahl(neues, "Spiel ist", "Spiele sind") + " neu oder geändert" }), h("small", { text: "In den letzten " + NEU_TAGE + " Tagen" })]),
      h("span", { class: "pt-zeigen", text: "Zeigen" })]));
    if (!treffer.length) {
      ziel.appendChild(ctx.leerZustand(spiele.length ? "Kein Spiel passt zu dieser Auswahl." : "Hier stehen noch keine Spiele.",
        spiele.length ? { label: "Alle Spiele zeigen", fn: function () { suche = gruppe = auswahl = umkreis = ""; zeichnen(); } } : null, "i-cal"));
      return;
    }
    var je = nachTag(treffer), folge = Object.keys(je).sort(), n = 0, i = 0, ohne = treffer.filter(function (s) { return !s.beginn; });
    while (i < folge.length && n < zeigeBis) { ziel.appendChild(tagBauen(folge[i], je[folge[i]])); n += je[folge[i]].length; i++; }
    if (i < folge.length) {
      ziel.appendChild(h("button", { type: "button", class: "mg-haupt zweit pt-weiter", text: "Weitere Tage ab " + tagTitel(folge[i]),
        onclick: function () { zeigeBis = n + 60; listeZeichnen(); } }));
    } else if (ohne.length) ziel.appendChild(tagBauen("", ohne));
  }
  function auswahlFeld(titel, werte, wert, fn) {
    var s = h("select", { "aria-label": titel }, werte.map(function (w) { return h("option", { value: w[0], text: w[1] }); }));
    s.value = wert;
    s.addEventListener("change", function () { fn(s.value); zeigeBis = 60; listeZeichnen(); });
    return s;
  }
  function klassen() {
    var je = {};
    spiele.forEach(function (s) { je[gruppeVon(s.liga)] = 1; });
    // Erwachsene zuerst, dann der Nachwuchs von alt nach jung
    return [["", "Alle Klassen"]].concat(Object.keys(je).sort(function (a, b) { return klassenRang(a) - klassenRang(b); }).map(function (g) { return [g, g]; }));
  }
  function klassenRang(g) { var u = g.match(/^U(\d+)/); return g === "Senioren" ? 0 : g === "Frauen" ? 1 : u ? 100 - u[1] : 200; }
  function standText() {
    if (!lauf) return "Der Spielplan wurde noch nicht geholt.";
    var d = new Date(lauf.geholt);
    return "Stand " + zwei(d.getDate()) + "." + zwei(d.getMonth() + 1) + ". um " + uhr(d) + " Uhr, kommt viermal am Tag neu.";
  }
  // Ein Wechsel laedt neu: beide Verbaende zusammen waeren zweitausend Spiele
  function wechseln(q) {
    if (q === quelle) return;
    quelle = q; gruppe = auswahl = offen = ""; zeigeBis = 60;
    ctx.schreiben("portal-quelle", q);
    history.replaceState(history.state, "", q === "deb" ? "#portal/deb" : "#portal");
    laden();
  }
  // Zwei oder mehr Knoepfe nebeneinander, einer gilt
  function umschalter(klasse, titel, wert, knoepfe, fn) {
    return h("span", { class: "modus " + klasse, role: "tablist", "aria-label": titel }, knoepfe.map(function (k) {
      return h("button", { type: "button", role: "tab", class: wert === k[0] ? "aktiv" : "", "aria-selected": wert === k[0] ? "true" : "false", text: k[1],
        onclick: function () { fn(k[0]); } });
    }));
  }
  function verbandWahl() {
    return umschalter("pt-quelle", "Verband", quelle, Object.keys(QUELLEN).map(function (q) { return [q, QUELLEN[q].name]; }), wechseln);
  }
  function zeichnen() {
    var fuehrt = z.rolle === "fuehren", kinder = [];
    var sperre = !z.an ? ["Nur Admins sehen diese Seite. ", "„Portal“"] : quelle === "deb" && !z.debAn ? ["Nur Admins sehen die DEB-Spiele. ", "„Portal: DEB-Spiele“"] : null;
    if (sperre) kinder.push(h("p", { class: "hinweis pt-aus" }, [ctx.ikone("i-lock"),
      h("span", {}, [h("b", { text: sperre[0] }), "Für alle einschalten: Admin, Funktionen, " + sperre[1] + "."])]));
    if (fuehrt) kinder.push(umschalter("pt-reiter", "Ansicht", teil, [["uebersicht", "Übersicht"]].concat(z.slug ? [["frei", "Freigeben"]] : [], [["ligen", "Ligen"]]), function (r) {
      teil = r; auswahl = offen = ""; zeigeBis = 60; ctx.schreiben("portal-teil", teil); zeichnen();
    }));
    if (teil === "ligen") {
      if (z.deb) kinder.push(verbandWahl());
      var platz = h("div", { class: "pt-ligen" });
      kinder.push(platz); leeren(box); kinder.forEach(function (k) { box.appendChild(k); });
      ligenZeichnen(platz);
      // Die Vorschlaege kommen nach. Wer schon etwas aufgeklappt hat, behaelt es.
      erfahrungHolen().then(function (da) { if (da && platz.parentNode === box) ligenZeichnen(platz); });
      return;
    }
    if (teil === "frei") kinder.push(h("p", { class: "meta pt-erklaert", text: "Melde dich für einzelne Spiele oder den ganzen Tag"
      + (z.deb ? ", der gilt für EHV und DEB" : "") + ". Das sehen nur Obleute und Admins. Es ersetzt nicht die Freischaltung bei esrw.de." }),
      h("div", { class: "falt-gruppe pt-woche" }, [h("a", { class: "falt-kopf", href: "#mitglieder/frei" }, [h("b", { text: "Meine Verfügbarkeit" }), h("span", { class: "falt-wert", text: "je Woche" })])]));
    var feld = h("input", { type: "search", placeholder: "Verein, Liga, Halle …", "aria-label": "Spiele durchsuchen", autocomplete: "off", spellcheck: "false" });
    feld.value = suche;
    feld.addEventListener("input", function () { suche = feld.value; zeigeBis = 60; listeZeichnen(); });
    kinder.push(h("div", { class: "karte archiv-filter" }, [
      z.deb ? verbandWahl() : null,
      feld, h("div", { class: "archiv-selects" + (quelle === "deb" ? " pt-drei" : "") }, [
      quelle === "deb" ? auswahlFeld("Umkreis", [["region", "Unsere Region"], ["", "Ganz Deutschland"]], umkreis, function (w) { umkreis = w; }) : null,
      auswahlFeld("Altersklasse", klassen(), gruppe, function (w) { gruppe = w; }),
      auswahlFeld("Auswahl", teil === "frei" ? [["", "Alle Spiele"], ["neu", "Neu oder geändert"], ["meine", "Von mir beantwortet"]]
        : [["", "Alle Spiele"], ["neu", "Neu oder geändert"], ["ohne", quelle === "deb" ? "Nicht auf esrw.de" : "Ohne Einteilung"], ["kann", "Mit Freigaben"], ["keiner", "Noch niemand"], ["zeit", "Andere Uhrzeit"]], auswahl, function (w) { auswahl = w; })])]));
    kinder.push(h("div", { class: "pt-liste" }));
    // Der Zeitplan von GitHub faellt manchmal aus. Nach anderthalb Tagen ist
    // es keine Verspaetung mehr.
    if (lauf && Date.now() - new Date(lauf.geholt) > 1.5 * TAG) kinder.push(h("p", { class: "achtung",
      text: "Seit " + kurzTag(lauf.geholt) + " kam nichts Neues an. Verlegungen von danach fehlen hier." }));
    kinder.push(h("p", { class: "meta pt-stand" }, [h("span", { text: standText() }),
      h("a", { href: QUELLEN[quelle].link, target: "_blank", rel: "noopener", text: "Quelle: " + QUELLEN[quelle].seite }),
      z.admin ? h("a", { href: WORKFLOW, target: "_blank", rel: "noopener", text: "Jetzt neu holen" }) : null]));
    if (z.admin && lauf && (lauf.leer || []).length) kinder.push(h("p", { class: "meta", text: "Ohne Spiele kamen an: " + lauf.leer.join(", ") + "." }));
    leeren(box);
    kinder.forEach(function (k) { box.appendChild(k); });
    listeZeichnen();
  }

  function laden() {
    leeren(box);
    box.appendChild(z.skelett(3));
    return holen().then(function (da) { if (da) zeichnen(); }).catch(function (e) {
      leeren(box);
      box.appendChild(z.tabelleFehlt(e)
        ? h("p", { class: "achtung", text: "Die Tabellen für das Portal fehlen noch. Bitte supabase/schema.sql (v84) einmal ganz ausführen." })
        : ctx.leerZustand("Der Spielplan lässt sich gerade nicht laden. " + z.fehlerText(e), { label: "Noch einmal versuchen", fn: laden }));
    });
  }
  // wunsch: "deb", "ehv" oder "ligen" aus der Adresse, sonst das vom letzten Mal
  function zeige(ziel, kontext, zugang, wunsch) {
    box = ziel; ctx = kontext; z = zugang; h = z.h; zeigeBis = 60;
    var q = QUELLEN[wunsch] ? wunsch : ctx.lesen("portal-quelle");
    q = z.deb && q === "deb" ? "deb" : "ehv";
    if (q !== quelle) { quelle = q; gruppe = auswahl = ""; }
    var t = wunsch === "ligen" ? wunsch : ctx.lesen("portal-teil");
    teil = z.rolle !== "fuehren" ? "frei" : t === "ligen" || (t === "frei" && z.slug) ? t : "uebersicht";
    offen = "";
    leeren(box);
    if (teil === "frei" && !z.slug) {
      box.appendChild(ctx.leerZustand("Wähle zuerst deinen Namen, dann kannst du dich freigeben.", { label: "Zu den Einstellungen", href: "#einstellungen" }));
      return Promise.resolve();
    }
    return laden();
  }

  return { zeige: zeige, pruefstand: { altersklasse: altersklasse, vereinswoerter: vereinswoerter, gleichesWort: gleichesWort, passung: passung,
                                       zuordnen: zuordnen, antworten: antworten, tagVon: tagVon, ordnen: ordnen, gruppeVon: gruppeVon, imFenster: imFenster,
                                       ligaKern: ligaKern, kommtInfrage: kommtInfrage, sieben: sieben, ueberholt: ueberholt, aenderungsText: aenderungsText } };
})();
