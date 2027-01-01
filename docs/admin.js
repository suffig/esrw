/* Adminbereich: alles unter "Pflege" (Was ansteht, Freischaltung, Funktionen,
 * Korrekturen, Hallen, Vereine, Gebuehren, Saisonwechsel, Datenbank ...).
 *
 * Stand bis Fassung 362 in mitglieder.js und wurde damit von allen geladen,
 * obwohl es nur Admins und Obleute mit Rechten je zu sehen bekommen. Jetzt
 * holt ladeAdmin() in mitglieder.js die Datei, wenn jemand hineindarf.
 *
 * kern: was dieser Teil aus mitglieder.js benutzt, siehe adminKern() dort.
 * Werte, die sich aendern (kern.sb, kern.profil, kern.inhalt ...), immer ueber
 * kern lesen und nie in eine eigene Variable auf oberster Ebene legen.
 * Was jemand darf, entscheidet die Datenbank, nicht diese Datei.
 */

window.AdminTeil = function (kern) {
  "use strict";

  var RECHTE = kern.RECHTE, SCHEMA_SOLL = kern.SCHEMA_SOLL, WT = kern.WT, adressFeld = kern.adressFeld,
      anzeigeName = kern.anzeigeName, betreiberNeu = kern.betreiberNeu, cache = kern.cache,
      darf = kern.darf, datenbankBefund = kern.datenbankBefund, datum = kern.datum,
      datumLang = kern.datumLang, echteKennung = kern.echteKennung, eingabeBlatt = kern.eingabeBlatt,
      euro = kern.euro, fehlerText = kern.fehlerText, ging = kern.ging,
      gebuehrenAbweichungLaden = kern.gebuehrenAbweichungLaden, gebuehrenName = kern.gebuehrenName,
      gefragt = kern.gefragt, h = kern.h, hallenVorschlag = kern.hallenVorschlag, holeJson = kern.holeJson,
      ikone = kern.ikone, istAdminAn = kern.istAdminAn, kopieren = kern.kopieren,
      kurzMeldung = kern.kurzMeldung, leeren = kern.leeren, luekenSchluessel = kern.luekenSchluessel,
      meldung = kern.meldung, nameWoerter = kern.nameWoerter, namenAliasLaden = kern.namenAliasLaden,
      personenNamen = kern.personenNamen, portalAus = kern.portalAus, rueckHolen = kern.rueckHolen,
      saisonAus = kern.saisonAus, schemaStandLaden = kern.schemaStandLaden, skelett = kern.skelett,
      spalteFehlt = kern.spalteFehlt, spaltenLuecken = kern.spaltenLuecken, speichern = kern.speichern,
      spielManuellLoeschen = kern.spielManuellLoeschen, stimmenFuer = kern.stimmenFuer,
      tabelleFehlt = kern.tabelleFehlt, tageSeit = kern.tageSeit, telefonLink = kern.telefonLink,
      telefonZeile = kern.telefonZeile, telefonbuchLaden = kern.telefonbuchLaden,
      telefonbuchZeilen = kern.telefonbuchZeilen, testRechte = kern.testRechte, testRolle = kern.testRolle,
      uhr = kern.uhr, vereinAdressenLaden = kern.vereinAdressenLaden,
      vereinAnschrift = kern.vereinAnschrift, vereinFehler = kern.vereinFehler,
      vereinHaupt = kern.vereinHaupt, vereinKanon = kern.vereinKanon,
      vereinSchluessel = kern.vereinSchluessel, vereinSpeichern = kern.vereinSpeichern,
      zaehler = kern.zaehler, zaehlerAnzeigen = kern.zaehlerAnzeigen, zahlAbNull = kern.zahlAbNull,
      zeigeReiter = kern.zeigeReiter, zeilenDerSaison = kern.zeilenDerSaison;

  function seitText(iso) {
    if (!iso) return "";
    var t = tageSeit(iso);
    if (t < 0) return "";
    if (t === 0) return "heute";
    if (t === 1) return "gestern";
    if (t < 14) return "vor " + t + " Tagen";
    if (t < 60) return "vor " + Math.round(t / 7) + " Wochen";
    return "vor " + Math.round(t / 30) + " Monaten";
  }
  // Der Betreiber haelt die Liste nebenbei aktuell - er hat die Daten offen.
  // Der Betreiber haelt die oeffentliche Namensliste nebenbei aktuell - er
  // ist der Einzige, der alle Profile lesen darf. Mitgeschrieben wird auch,
  // welcher Name schon zu einem Konto gehoert, damit die Registrierung ihn
  // gar nicht erst anbietet.
  function namenAbgleichen() {
    var personen = (kern.ctx.daten && kern.ctx.daten.personen) || [];
    if (!personen.length || !istAdminAn()) return;
    speichern(kern.sb.from("profile").select("id,slug,name")).then(function (r) {
      var belegt = {}, nameVon = {};
      personen.forEach(function (p) { nameVon[p.slug] = p.name; });
      if (r && !r.error) (r.data || []).forEach(function (x) {
        if (!x.slug) return;
        belegt[x.slug] = true;
        // Der Name im Konto stammt aus der Registrierung. Schrieb esrw.de
        // ihn damals ohne Komma ("Kaltenbrook Christian"), blieb er so -
        // aendern darf ihn nur der Betreiber (profil_schutz), also hier.
        if (nameVon[x.slug] && x.name !== nameVon[x.slug])
          speichern(kern.sb.from("profile").update({ name: nameVon[x.slug] }).eq("id", x.id));
      });
      // Mit den Namen in der Marke: bis Fassung 318 zaehlte sie nur
      // Personen und Konten, eine korrigierte Schreibweise kam nie an.
      var alleNamen = personen.map(function (p) { return p.name; }).join("|"), hsh = 0;
      for (var i = 0; i < alleNamen.length; i++) hsh = (hsh * 31 + alleNamen.charCodeAt(i)) | 0;
      var marke = personen.length + ":" + hsh + ":" + Object.keys(belegt).length;
      if (kern.ctx.lesen && kern.ctx.lesen("namen-stand") === marke) return;
      return speichern(kern.sb.from("personen_liste").upsert(personen.map(function (p) {
        return { slug: p.slug, name: p.name, vergeben: !!belegt[p.slug], geaendert: new Date().toISOString() };
      }), { onConflict: "slug" })).then(function (r2) {
        if (r2 && r2.error) return;
        if (kern.ctx.schreiben) kern.ctx.schreiben("namen-stand", marke);
      });
    });
  }
  function rechteListe() { return RECHTE.filter(function (r) { return r[0] !== "portal" || istAdminAn() || !portalAus(); }); }

  // ---- Admin: neue Konten freischalten

  // Wer Rechte bekommt, weiss selten, wo sie greifen. Diese Seite sagt
  // es in einem Satz je Recht - mit dem Weg dorthin.
  function uebersichtRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-shield"), " Das darfst du"]));
    var meine = RECHTE.filter(function (r) { return darf(r[0]); });
    if (!meine.length) {
      box.appendChild(h("p", { class: "leer", text: "Zurzeit nichts über das Übliche hinaus." }));
      return;
    }
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 10px", text:
      "Der Betreiber hat dir " + (meine.length === 1 ? "eine Sache" : meine.length + " Sachen")
      + " freigegeben. Was du damit änderst, sehen alle, mit deinem Namen." }));
    meine.forEach(function (r) {
      // Fuehrt der Weg in diesen Bereich, gleich den richtigen oeffnen
      var ziel = { korrekturen: "korrekturen", spiele: "spiel", stammdaten: "hallen",
                   freischalten: "freischaltung", funktionen: "funktionen" }[r[0]];
      box.appendChild(h("a", { class: "reihe-knopf", href: ziel ? "#mitglieder/admin/" + ziel : r[3] }, [
        ikone("i-check"),
        h("span", {}, [h("b", { text: r[1] }), h("small", { text: r[2] }),
          h("small", { class: "obmann-weg", text: r[4] })]),
        h("span", { class: "pfeil", text: "\u203a" })]));
    });
    var fehlt = rechteListe().filter(function (r) { return !darf(r[0]); });
    if (fehlt.length) {
      var det = h("details", { class: "tausch", style: "margin-top:10px" },
        [h("summary", { text: "Was du nicht darfst" })]);
      fehlt.forEach(function (r) {
        det.appendChild(h("div", { class: "sperre" }, [h("span", { text: r[1] }), h("span", { class: "meta", text: "nicht freigegeben" })]));
      });
      det.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: "Brauchst du etwas davon, sag dem Betreiber Bescheid." }));
      box.appendChild(det);
    }
  }

  // Admin -> Ansehen als: die App einmal mit den Augen eines anderen
  // sehen. Das wirkt nur in der Oberflaeche - die Datenbank laesst den
  // Betreiber weiter alles. Zum Pruefen, was jemand zu sehen bekommt,
  // reicht das; zum Pruefen der Zugriffsregeln nicht, und genau das
  // steht auch im Balken.
  function testRolleSetzen(rolle, rechte, bereich) {
    if (!kern.ctx || !kern.ctx.schreiben) return;
    kern.ctx.schreiben("testrolle", rolle || null);
    kern.ctx.schreiben("testrechte", rechte && rechte.length ? JSON.stringify(rechte) : null);
    kern.ctx.schreiben("adminbereich", bereich || null);
    document.dispatchEvent(new CustomEvent("mg-testrolle", { detail: { rolle: rolle || "", rechte: rechte || [] } }));
    location.reload();
  }

  function ansehenRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-auge"), " Ansehen als"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 10px", text:
      "So sieht die App für jemand anderen aus. Das betrifft nur die Oberfläche. Die Datenbank lässt dich weiter alles, "
      + "zum Prüfen der Zugriffsregeln melde dich mit einem zweiten Konto an." }));

    var rolle = testRolle(), gewaehlt = testRechte();
    var stufen = h("div", { class: "mg-ansicht" }, [
      h("button", { type: "button", class: rolle ? "" : "aktiv", text: "Betreiber",
        onclick: function () { testRolleSetzen("", [], "ansehen"); } }),
      h("button", { type: "button", class: rolle === "sr" ? "aktiv" : "", text: "Schiedsrichter",
        onclick: function () { testRolleSetzen("sr", [], null); } }),
      h("button", { type: "button", class: rolle === "rechte" ? "aktiv" : "", text: "Obmann",
        onclick: function () { testRolleSetzen("rechte", gewaehlt.length ? gewaehlt : ["korrekturen", "spiele", "archiv"], "uebersicht"); } })
    ]);
    box.appendChild(stufen);

    if (rolle === "rechte") {
      var kasten = h("div", { class: "obmann-rechte" }, [
        h("p", { class: "meta", style: "margin:0 0 4px", text: "Mit diesen Freigaben:" })]);
      RECHTE.forEach(function (r) {
        var feld = h("input", { type: "checkbox" });
        feld.checked = gewaehlt.indexOf(r[0]) >= 0;
        feld.setAttribute("data-recht", r[0]);
        feld.addEventListener("change", function () {
          var neu = RECHTE.map(function (x) { return x[0]; }).filter(function (k) {
            var f2 = kasten.querySelector('[data-recht="' + k + '"]');
            return f2 && f2.checked;
          });
          testRolleSetzen("rechte", neu, "uebersicht");
        });
        kasten.appendChild(h("label", { class: "mg-check", title: r[2] }, [feld, " " + r[1]]));
      });
      box.appendChild(kasten);
    }
    if (rolle) {
      box.appendChild(h("button", { type: "button", class: "mg-neben", style: "margin-top:10px;width:100%",
        text: "Zurück zu Betreiber", onclick: function () { testRolleSetzen("", [], "ansehen"); } }));
    }
  }

  // Adminseite: eine Leiste oben, darunter genau ein Bereich. Vorher standen
  // fuenf Karten untereinander - auf dem Handy eine endlose Rolle.
  // ------------------------------------------------- Doppelte Spiele
  // Ein verlegtes Spiel, das die Pipeline nicht als Verlegung erkannt
  // hat, steht zweimal da: gleiche Begegnung, gleicher Tag,
  // verschiedene Anstosszeiten. Kilometer, Verguetung und Notizen
  // haengen dann an der falschen Zeit.
  //
  // Hier werden die Gruppen gefunden und zusammengefuehrt. Das Umhaengen
  // macht die Datenbankfunktion aus Schema v55 - aus der App allein
  // ginge es nicht, weil einsaetze und die uebrigen Tabellen nur die
  // eigenen Zeilen zulassen und hier die Eintraege aller Kollegen
  // betroffen sind.
  var doppelteListe = null;

  // Archiv UND aktueller Spielplan. Der erste Entwurf las nur das
  // Archiv - und fand deshalb nichts mehr, sobald dort eine Zeile
  // zusammengefallen war, waehrend der Spielplan weiter zwei Spiele
  // fuehrte. Die Abrechnung zeigt beides, also muss der Sucher es auch.
  function doppelteSpieleLaden(nochmal) {
    if (doppelteListe && !nochmal) return Promise.resolve(doppelteListe);
    if (!kern.sb || !kern.session) return Promise.resolve([]);
    // gesehen_bis kommt mit v60. Fehlt die Spalte, scheitert die ganze
    // Abfrage - dann ohne sie, und der Finder urteilt wie vorher.
    function holen(spalten) {
      return kern.alleSeiten(function () { return kern.sb.from("spiele_archiv").select(spalten).order("beginn", { ascending: false }).order("kennung"); })
        .then(function (r) { if (r && r.error) throw r.error; return (r && r.data) || []; });
    }
    return holen("kennung,beginn,liga,paarung,halle,saison,gesehen_bis")
      .catch(function () { return holen("kennung,beginn,liga,paarung,halle,saison"); })
      .catch(function () { return []; })
      .then(function (ausArchiv) {
        var karte = {};
        ausArchiv.forEach(function (z) {
          if (!z.kennung) return;
          var k = echteKennung(z.kennung);
          karte[k] = { kennung: k, beginn: z.beginn, liga: z.liga, paarung: z.paarung, halle: z.halle,
                       saison: z.saison || null, gesehen: z.gesehen_bis || null };
        });
        // archiv.json, ueber alle Personen. Diese Datei hat die
        // Abrechnung doppelt gezeigt, waehrend der Finder nichts meldete
        // - er kannte sie nicht.
        var ausWeb = (kern.archivDaten && kern.archivDaten.personen) || {};
        Object.keys(ausWeb).forEach(function (slug) {
          (ausWeb[slug] || []).forEach(function (s) {
            var k = echteKennung(s.id || (s.beginn + "|" + s.paarung));
            if (karte[k]) return;
            karte[k] = { kennung: k, beginn: s.beginn, liga: s.liga, paarung: s.paarung,
                         halle: s.halle, ausDatei: true };
          });
        });
        // ctx.daten.spiele ist der ganze Spielplan, nicht nur der eigene.
        ((kern.ctx && kern.ctx.daten && kern.ctx.daten.spiele) || []).forEach(function (s) {
          var k = echteKennung(s.id || (s.beginn + "|" + s.paarung));
          karte[k] = { kennung: k, beginn: s.beginn, liga: s.liga, paarung: s.paarung,
                       halle: s.halle, imPlan: true };
        });
        doppelteListe = Object.keys(karte).filter(function (k) {
          return !(kern.ctx.istAusgeblendet && kern.ctx.istAusgeblendet(k));
        }).map(function (k) { return karte[k]; });
        return doppelteListe;
      });
  }

  // Was haengt an dieser Ansetzung? Zahlen ueber alle Kollegen; nur der
  // Betreiber darf das sehen (Funktion mit security definer, v56).
  function anhangLaden(kennung) {
    return kern.sb.rpc("spiel_anhang", { p_kennung: kennung })
      .then(function (r) { return (r && !r.error && r.data) || null; })
      .catch(function () { return null; });
  }
  function anhangText(a) {
    if (!a) return "";
    var t = [];
    if (a.einsaetze) t.push(a.einsaetze + (a.einsaetze === 1 ? " Abrechnung" : " Abrechnungen")
      + (a.bezahlt ? ", " + a.bezahlt + " abgehakt" : ""));
    if (a.notizen) t.push(a.notizen + (a.notizen === 1 ? " Notiz" : " Notizen"));
    if (a.mitfahrten) t.push(a.mitfahrten + " Mitfahrt" + (a.mitfahrten === 1 ? "" : "en"));
    if (a.gesuche) t.push(a.gesuche + " Gesuch" + (a.gesuche === 1 ? "" : "e"));
    if (a.kommentare) t.push(a.kommentare + " Kommentar" + (a.kommentare === 1 ? "" : "e"));
    if (a.rechnungen) t.push(a.rechnungen + " Rechnung" + (a.rechnungen === 1 ? "" : "en"));
    return t.length ? t.join(" · ") : "nichts eingetragen";
  }

  // Eine Ansetzung ganz ausblenden. Noetig, wenn esrw.de die falsche
  // Zeit selbst weiterfuehrt - dann legt sie jeder Lauf wieder an, und
  // Zusammenfuehren allein hilft nicht.
  function ansetzungAusblenden(kennung) {
    return speichern(kern.sb.from("spiel_korrekturen").upsert({ kennung: kennung, geloescht: true,
      von: (kern.profil && (kern.profil.name || kern.profil.slug)) || "Betreiber",
      geaendert: new Date().toISOString() }, { onConflict: "kennung" }));
  }

  // Gruppen: gleicher Tag, gleiche Liga, gleiche Paarung - aber mehr als
  // eine Kennung und mehr als eine Uhrzeit. Gleiche Zeit zaehlt nicht
  // mit; das waere dieselbe Ansetzung zweimal und kein Verlegungsfehler.
  // Zweifelsfaelle der Pipeline (spiel_zweifel, v57): sie hat eine
  // Verlegung vermutet, sich aber nicht festgelegt - zu Recht, denn
  // geraten hiesse eine Abrechnung am falschen Spiel. Hier entscheidet
  // der Betreiber.
  var zweifelListe = null;
  function zweifelLaden(nochmal) {
    if (zweifelListe && !nochmal) return Promise.resolve(zweifelListe);
    if (!kern.sb || !kern.session) return Promise.resolve([]);
    return kern.sb.from("spiel_zweifel").select("kennung,beginn,liga,paarung,kandidaten")
      .eq("erledigt", false).order("beginn", { ascending: false })
      .then(function (r) { zweifelListe = (r && r.data) || []; return zweifelListe; })
      .catch(function () { zweifelListe = []; return zweifelListe; });
  }
  // "Ist ein eigenes Spiel": die Zeile bleibt stehen, aber abgehakt -
  // so meldet die Pipeline denselben Fall nicht jeden Lauf neu.
  function zweifelErledigen(kennung) {
    return speichern(kern.sb.from("spiel_zweifel")
      .update({ erledigt: true, geaendert: new Date().toISOString() }).eq("kennung", kennung));
  }

  // Drei Wochen, dasselbe Fenster, das die Pipeline beim Paaren benutzt
  // (kennungen_paaren). Ein Rueckrundenspiel drei Monate spaeter faellt
  // damit heraus, eine Verlegung um eine Woche nicht mehr.
  var DOPPELT_FENSTER_TAGE = 21;

  // Zwei Ansetzungen derselben Begegnung sind nur dann verdaechtig, wenn
  // nicht beide im Spielplan stehen. Stehen beide drin, ist es ein
  // Doppelspieltag - im Nachwuchs spielt man Samstag und Sonntag gegen
  // dieselbe Mannschaft, und in den echten Daten sind das acht von acht
  // Paaren innerhalb von drei Wochen. Ohne diese Pruefung waere das
  // weitere Fenster nur eine Fehlalarm-Quelle, in der die eine echte
  // Verlegung untergeht.
  //
  // Seit v60 zaehlt auch, ob ein Spiel stattgefunden hat: esrw.de zeigt
  // die Spiele eines Tages noch einige Tage lang, ein gespieltes wurde
  // also NACH seinem Spieltag noch gesehen. Zwei gespielte Spiele sind
  // kein Doppel, ebenso eines im Spielplan neben einem gespielten - so
  // standen am 18.11. 36 Doppelspieltage in der Pflege, weil der erste
  // Tag aus dem Spielplan gefallen war. Verdaechtig bleibt, was
  // verschwand, ohne gespielt zu sein.
  function gespielt(z) {
    if (z.gesehen) return String(z.gesehen) > String(z.beginn).slice(0, 10);
    // Fruehere Saisons sind abgeschlossen - was dort steht, gilt.
    var jetzt = kern.ctx && kern.ctx.daten && kern.ctx.daten.saison;
    return !!(z.saison && jetzt && z.saison !== jetzt);
  }
  function paarVerdaechtig(a, b) {
    if (a.imPlan && b.imPlan) return false;
    if ((a.imPlan || gespielt(a)) && (b.imPlan || gespielt(b))) return false;
    var ta = new Date(a.beginn).getTime(), tb = new Date(b.beginn).getTime();
    if (!ta || !tb) return false;
    return Math.abs(ta - tb) <= DOPPELT_FENSTER_TAGE * 86400000;
  }

  // Schluessel einer Gruppe fuer "Kein Doppel": die Kennungen sortiert.
  // Kommt eine dritte Ansetzung dazu, ist es eine neue Gruppe.
  function gruppenSchluessel(g) {
    return g.spiele.map(function (s) { return s.kennung; }).sort().join("|");
  }
  function doppelteGruppen(zeilen, ok) {
    var nach = {};
    (zeilen || []).forEach(function (z) {
      if (!z.beginn || !z.paarung) return;
      var k = (z.liga || "") + "|" + z.paarung;
      (nach[k] = nach[k] || []).push(z);
    });
    var raus = [];
    Object.keys(nach).forEach(function (k) {
      var gesehen = {}, alle = [];
      nach[k].forEach(function (z) {
        if (gesehen[z.kennung]) return;
        gesehen[z.kennung] = 1; alle.push(z);
      });
      if (alle.length < 2) return;
      alle.sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      // Verdaechtige Paare zu Haufen verbinden: haengt c an b und b an a,
      // gehoeren alle drei in denselben Fall (zweimal verlegt).
      var haufen = alle.map(function (z) { return [z]; });
      for (var i = 0; i < alle.length; i++) {
        for (var j = i + 1; j < alle.length; j++) {
          if (!paarVerdaechtig(alle[i], alle[j])) continue;
          var hi = null, hj = null;
          haufen.forEach(function (h) {
            if (h.indexOf(alle[i]) >= 0) hi = h;
            if (h.indexOf(alle[j]) >= 0) hj = h;
          });
          if (hi && hj && hi !== hj) {
            hi.push.apply(hi, hj);
            haufen.splice(haufen.indexOf(hj), 1);
          }
        }
      }
      haufen.forEach(function (g) {
        if (g.length < 2) return;
        g.sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
        raus.push({ tag: String(g[0].beginn).slice(0, 10), liga: g[0].liga || "",
                    paarung: g[0].paarung, spiele: g,
                    ueberTage: String(g[0].beginn).slice(0, 10) !== String(g[g.length - 1].beginn).slice(0, 10) });
      });
    });
    raus.sort(function (a, b) { return a.tag < b.tag ? 1 : -1; });
    return ok ? raus.filter(function (g) { return !ok[gruppenSchluessel(g)]; }) : raus;
  }

  // Bestaetigte "Kein Doppel"-Gruppen (v60). Fehlt die Tabelle, ist die
  // Liste leer und der Knopf sagt beim Tippen, was zu tun ist.
  function doppeltOkLaden() {
    if (!kern.sb || !kern.session) return Promise.resolve({});
    return kern.sb.from("doppelt_ok").select("schluessel")
      .then(function (r) {
        var m = {};
        ((r && !r.error && r.data) || []).forEach(function (z) { m[z.schluessel] = 1; });
        return m;
      }, function () { return {}; });
  }
  function keinDoppel(g) {
    return speichern(kern.sb.from("doppelt_ok").upsert({ schluessel: gruppenSchluessel(g),
      kennungen: g.spiele.map(function (s) { return s.kennung; }).sort(),
      von: (kern.profil && (kern.profil.name || kern.profil.slug)) || "Betreiber",
      geaendert: new Date().toISOString() }, { onConflict: "schluessel" }));
  }
  // Fuer Lage und Seite dieselbe Zahl: Zweifel der Pipeline plus Gruppen.
  function verdachtLaden(nochmal) {
    return Promise.all([doppelteSpieleLaden(nochmal), doppeltOkLaden(), zweifelLaden(nochmal)])
      .then(function (r) { return { gruppen: doppelteGruppen(r[0], r[1]), zweifel: r[2] || [] }; });
  }

  function zusammenfuehren(bleibt, weg) {
    // Nacheinander, damit ein Fehler nicht die halbe Gruppe halb
    // zusammengefuehrt zuruecklaesst und die Meldung am Ende die Summe
    // nennen kann.
    var summe = {};
    return weg.reduce(function (kette, alt) {
      return kette.then(function () {
        return kern.sb.rpc("spiele_zusammenfuehren", { p_alt: alt, p_neu: bleibt })
          .then(function (r) {
            if (r && r.error) throw r.error;
            var d = (r && r.data) || {};
            Object.keys(d).forEach(function (k) { summe[k] = (summe[k] || 0) + (d[k] || 0); });
          });
      });
    }, Promise.resolve()).then(function () { return summe; });
  }

  // Oben im Abschnitt, vor der eigenen Suche: was die Pipeline selbst
  // nicht entscheiden konnte, wiegt schwerer als das, was die App
  // gefunden hat.
  function zweifelBlock(box, neu) {
    var innen = h("div", {});
    box.appendChild(innen);
    zweifelLaden(true).then(function (liste) {
      if (!innen.isConnected || !liste.length) return;
      var karte = h("div", { class: "karte doppelt-gruppe zweifel-gruppe" });
      karte.appendChild(h("b", {}, [ikone("i-bell"), " " + liste.length
        + (liste.length === 1 ? " Fall aus dem letzten Lauf" : " Fälle aus den letzten Läufen")]));
      karte.appendChild(h("p", { class: "meta", style: "margin:4px 0 8px", text:
        "Die Einteilung sah nach einer Verlegung aus, war aber nicht eindeutig. Deshalb "
        + "steht das Spiel neu in der App. Wähle unten, was gilt." }));
      liste.forEach(function (z) {
        var zeile = h("div", { class: "doppelt-zeile zweifel-zeile" });
        var wann = new Date(z.beginn);
        var kand = (z.kandidaten || []).map(function (k) {
          return k.beginn ? new Date(k.beginn).toLocaleDateString("de-DE",
            { weekday: "short", day: "2-digit", month: "2-digit" }) + ", "
            + String(k.beginn).slice(11, 16) + " Uhr" : k.kennung;
        });
        zeile.appendChild(h("span", {}, [
          h("b", { text: (z.liga ? z.liga + ": " : "") + (z.paarung || z.kennung) }),
          h("small", { class: "meta", style: "display:block", text:
            "neu: " + wann.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })
            + ", " + String(z.beginn).slice(11, 16) + " Uhr"
            + (kand.length ? " · könnte sein: " + kand.join(" oder ") : "") })]));
        var ok = h("button", { type: "button", class: "textknopf",
          text: "ist ein eigenes Spiel", title: "Nicht mehr melden" });
        ok.addEventListener("click", function () {
          ok.disabled = true;
          zweifelErledigen(z.kennung).then(function (r) {
            if (r && r.error) { ok.disabled = false; meldung(fehlerText(r.error), "warn"); return; }
            kurzMeldung("Abgehakt ✓", "gut");
            zweifelListe = null; neu();
          });
        });
        zeile.appendChild(ok);
        karte.appendChild(zeile);
      });
      karte.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text:
        "Gehört es doch zusammen, such es unten im Fall und führ es zusammen." }));
      innen.appendChild(karte);
    });
  }

  function doppelteRendern(box) {
    function neu() { leeren(box); doppelteRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-cal"), " Doppelte Spiele"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Dieselbe Begegnung zweimal, und mindestens eine Ansetzung ist von esrw.de verschwunden, "
      + "ohne gespielt worden zu sein. Meist ist das eine Verlegung, die als neues Spiel angelegt wurde." }));
    box.appendChild(h("details", { class: "admin-erklaerung" }, [
      h("summary", { text: "So funktioniert's" }),
      h("p", { class: "meta", text: "„Diese behalten“ führt die übrigen Ansetzungen auf die gewählte zusammen: "
        + "Kilometer, Vergütung, Notizen und Rechnungsbezüge aller Kollegen wandern mit. "
        + "Zurücknehmen geht nur in der Datenbank." }),
      h("p", { class: "meta", text: "„Kein Doppel“ merkt sich die Gruppe. Sie taucht nicht wieder auf, "
        + "es sei denn, eine weitere Ansetzung kommt dazu." }),
      h("p", { class: "meta", text: "Ausblenden nimmt eine Ansetzung für alle aus der App, ohne mitzunehmen, "
        + "was daran hängt. Das braucht es nur, wenn esrw.de die falsche Zeit selbst weiterführt." }),
      h("p", { class: "meta", text: "Doppelspieltage (Samstag und Sonntag gegen dieselbe Mannschaft) erkennt die App "
        + "daran, dass esrw.de beide Spiele nach ihrem Spieltag noch gezeigt hat. Sie stehen hier nicht." })]));

    zweifelBlock(box, neu);

    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    Promise.all([doppelteSpieleLaden(true), doppeltOkLaden()]).then(function (r) {
      if (!innen.isConnected) return;
      var gruppen = doppelteGruppen(r[0], r[1]);
      leeren(innen);
      if (!gruppen.length) {
        innen.appendChild(h("p", { class: "meta gut-text", text:
          "Keine Doppelungen. Jede Begegnung steht nur einmal, oder beide Spiele haben stattgefunden." }));
        return;
      }
      innen.appendChild(h("p", { class: "meta", style: "margin:0 0 8px",
        text: gruppen.length + (gruppen.length === 1 ? " Fall zum Entscheiden." : " Fälle zum Entscheiden.") }));
      gruppen.forEach(function (g) { innen.appendChild(doppeltKarte(g, neu)); });
    });
  }

  // Eine Karte je Fall: jede Fassung mit ihrem Stand und einem Knopf, der
  // sie behaelt. Vorschlag ist, was noch auf esrw.de steht.
  function doppeltKarte(g, neu) {
    var karte = h("div", { class: "karte doppelt-gruppe" });
    var letzter = String(g.spiele[g.spiele.length - 1].beginn).slice(0, 10);
    karte.appendChild(h("b", { class: "doppelt-titel", text: datumLang(new Date(g.tag + "T12:00:00"))
      + (g.ueberTage ? " bis " + datumLang(new Date(letzter + "T12:00:00")) : "") }));
    karte.appendChild(h("p", { class: "doppelt-paarung", text: (g.liga ? g.liga + ": " : "") + g.paarung }));
    var vorschlag = (g.spiele.filter(function (s) { return s.imPlan; })[0]
      || g.spiele.filter(gespielt)[0] || g.spiele[g.spiele.length - 1]).kennung;
    var knoepfe = [];
    function alleSperren(an) { knoepfe.forEach(function (k) { k.disabled = an; }); }

    g.spiele.forEach(function (s) {
      var wann = (g.ueberTage
        ? new Date(s.beginn).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) + ", "
        : "") + String(s.beginn).slice(11, 16) + " Uhr";
      var stand = s.imPlan ? "steht auf esrw.de"
        : gespielt(s) ? "gespielt"
        : s.gesehen ? "verschwunden, zuletzt " + new Date(s.gesehen + "T12:00:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
        : s.ausDatei ? "nur in der Archivdatei" : "nur noch im Archiv";
      var anhang = h("small", { class: "meta", text: "…" });
      anhangLaden(s.kennung).then(function (a) { if (anhang.isConnected) anhang.textContent = anhangText(a); });
      var behalten = h("button", { type: "button", class: s.kennung === vorschlag ? "mg-haupt" : "mg-neben",
        text: "Diese behalten" });
      knoepfe.push(behalten);
      behalten.addEventListener("click", function weiter() {
        var weg = g.spiele.map(function (x) { return x.kennung; }).filter(function (k) { return k !== s.kennung; });
        if (!gefragt(weiter, this, arguments)(wann + " behalten und " + (weg.length === 1 ? "die andere Ansetzung" : "die " + weg.length + " anderen")
                     + " darauf zusammenführen?\n\nKilometer, Vergütung, Notizen und Rechnungsbezüge aller Kollegen "
                     + "wandern mit. Zurücknehmen geht nur in der Datenbank.")) return;
        alleSperren(true); behalten.textContent = "führt zusammen …";
        zusammenfuehren(s.kennung, weg).then(function (summe) {
          var teile = Object.keys(summe).filter(function (k) { return summe[k]; })
            .map(function (k) { return summe[k] + " " + k; });
          kurzMeldung("Zusammengeführt ✓" + (teile.length ? " (" + teile.join(", ") + " umgehängt)" : ""), "gut");
          doppelteListe = null; neu();
        }, function (e) {
          alleSperren(false); behalten.textContent = "Diese behalten";
          meldung(fehlerText(e) + (/spiele_zusammenfuehren|does not exist/.test((e && e.message) || "")
            ? ". schema.sql (v55) ausführen." : ""), "warn");
        });
      });
      karte.appendChild(h("div", { class: "doppelt-fassung" + (s.kennung === vorschlag ? " vorschlag" : "") }, [
        h("div", { class: "doppelt-text" }, [
          h("b", { text: wann }),
          s.kennung === vorschlag ? h("span", { class: "mg-status", text: "Vorschlag" }) : null,
          h("small", { text: [s.halle, stand].filter(Boolean).join(" · ") }),
          anhang].filter(Boolean)),
        behalten]));
    });

    var kein = h("button", { type: "button", class: "mg-neben", text: "Kein Doppel, beide behalten" });
    knoepfe.push(kein);
    kein.addEventListener("click", function () {
      alleSperren(true);
      keinDoppel(g).then(function (r) {
        if (r && r.error) {
          alleSperren(false);
          meldung(fehlerText(r.error) + (/doppelt_ok/.test(r.error.message || "") ? ". schema.sql (v60) ausführen." : ""), "warn");
          return;
        }
        kurzMeldung("Gemerkt ✓ Der Fall taucht nicht wieder auf.", "gut");
        neu();
      });
    });
    karte.appendChild(h("div", { class: "doppelt-unten" }, [kein]));

    // Selten richtig, deshalb zugeklappt.
    var aus = h("details", { class: "doppelt-aus" }, [h("summary", { text: "Eine Ansetzung ausblenden …" })]);
    g.spiele.forEach(function (s) {
      var knopf = h("button", { type: "button", class: "mg-neben",
        text: String(s.beginn).slice(11, 16) + " Uhr ausblenden" });
      knoepfe.push(knopf);
      knopf.addEventListener("click", function weiter() {
        if (!gefragt(weiter, this, arguments)("Diese Ansetzung (" + String(s.beginn).slice(11, 16) + " Uhr) ganz ausblenden?\n\n"
                     + "Sie verschwindet für alle aus App, Abrechnung und Archiv. Was daran hängt, bleibt liegen. "
                     + "Wenn du das mitnehmen willst, nimm „Diese behalten“ bei der anderen.")) return;
        alleSperren(true);
        ansetzungAusblenden(s.kennung).then(function (rr) {
          if (rr && rr.error) { alleSperren(false); meldung(fehlerText(rr.error), "warn"); return; }
          kurzMeldung("Ausgeblendet ✓ Beim nächsten Laden ist es bei allen weg.", "gut");
          document.dispatchEvent(new CustomEvent("mg-betreiber"));
          doppelteListe = null; neu();
        });
      });
      aus.appendChild(knopf);
    });
    karte.appendChild(aus);
    return karte;
  }

  // --------------------------------------------- Betriebseinstellungen
  // Drei Zahlen aus config.json. Abweichungen liegen in der Tabelle
  // betrieb_einstellungen; die Pipeline nimmt nur diese drei Schluessel
  // an (BETRIEB_ERLAUBT in esrw_ical.py) - die Quell-Adressen von esrw.de
  // bleiben in der Datei, eine vertippte Adresse legt den ganzen Lauf lahm.
  //
  // Der geltende Wert kommt aus daten.json: config.json liegt nicht unter
  // docs/ und ist fuer den Browser nicht erreichbar.
  var BETRIEB = [
    ["vorlauf_minuten", "Vorlauf", "Minuten",
     "So lange vor dem Bully ist Treffpunkt. Dort beginnt der Kalendertermin, außer ein Kollege hat ihn auf das Bully gelegt."],
    ["spieldauer_minuten", "Termindauer", "Minuten",
     "So lange nach dem Bully endet der Kalendertermin, Spiel samt Nachbereitung. Gilt auch für Tausch und Überschneidungen."],
    ["vergangene_tage", "Rückblick", "Tage",
     "So weit zurück liest der Lauf die Seite der vergangenen Einteilungen. Dort kommen Spiele nach, die vorher niemand gesehen hat."]
  ];
  var betriebZeilen = null;
  function betriebLaden(nochmal) {
    if (betriebZeilen && !nochmal) return Promise.resolve(betriebZeilen);
    if (!kern.sb || !kern.session) return Promise.resolve([]);
    return kern.sb.from("betrieb_einstellungen").select("schluessel,wert,von")
      .then(function (r) { betriebZeilen = (r && r.data) || []; return betriebZeilen; })
      .catch(function () { betriebZeilen = []; return betriebZeilen; });
  }

  function betriebRendern(box) {
    function neu() { leeren(box); betriebRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-clock"), " Betrieb"]));
    box.appendChild(hilfe(["Wie der stündliche Lauf arbeitet. Vorgabe ist config.json im Repository; was du hier "
      + "änderst, überschreibt sie. Vorlauf und Dauer stehen in jedem Kalendertermin, den die App ausliefert.",
      "Quell-Adressen von esrw.de, Namenslisten und das Ausgabeverzeichnis bleiben in config.json: eine vertippte "
      + "Adresse legt den ganzen Lauf lahm."]));
    box.appendChild(h("p", { class: "meta achtung", style: "margin:0 0 8px", text: "Wirkt ab dem nächsten Lauf, dann für alle Kollegen." }));

    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    betriebLaden(true).then(function (zeilen) {
      if (!innen.isConnected) return;
      var gesetzt = {};
      zeilen.forEach(function (z) { gesetzt[z.schluessel] = z; });
      leeren(innen);
      BETRIEB.forEach(function (b) {
        // Der geltende Wert, so wie der letzte Lauf ihn benutzt hat.
        var gilt = kern.ctx && kern.ctx.daten ? kern.ctx.daten[b[0]] : null;
        var a = gesetzt[b[0]];
        var feld = h("input", { type: "number", step: "1", min: "0", inputmode: "numeric",
          value: String(a ? a.wert : (gilt != null ? gilt : "")) });
        var hinweis = h("small", { class: a ? "achtung" : "meta" });
        hinweis.textContent = a
          ? "von Hand gesetzt" + (a.von ? " von " + a.von : "")
            + (gilt != null ? " · im letzten Lauf galt " + gilt : "")
          : (gilt != null ? "nach config.json · im letzten Lauf galt " + gilt : "noch kein Lauf");
        function fertig() { betriebZeilen = null; betriebLaden(true).then(neu); }
        function zurueck() {
          speichern(kern.sb.from("betrieb_einstellungen").delete().eq("schluessel", b[0]))
            .then(function (r) {
              if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
              kurzMeldung(b[1] + " wieder nach config.json ✓", "gut");
              fertig();
            });
        }
        var uebernehmen = h("button", { type: "button", class: "anfrage", text: "Übernehmen" });
        uebernehmen.addEventListener("click", function () {
          // Nicht die Ziffern herausfiltern. Das Muster warf auch das
          // Minuszeichen und den Punkt weg: aus "-50" wurde 50, aus
          // "2.5" wurde 25, aus "1e3" wurde 13 - jedesmal gespeichert
          // mit gruener Erfolgsmeldung. Der Vorlauf steht in jedem
          // Kalendertermin, den die App ausliefert.
          var roh = String(feld.value).replace(",", ".").trim();
          var n = roh === "" ? NaN : Number(roh);
          if (!isFinite(n)) { meldung("Bitte eine Zahl eintragen.", "warn"); return; }
          if (n < 0) { meldung("Das muss 0 oder mehr sein.", "warn"); return; }
          // Minuten und Tage sind ganze Zahlen. Runden statt abweisen:
          // die Erfolgsmeldung nennt den Wert, der ankommt.
          n = Math.round(n);
          uebernehmen.disabled = true;
          speichern(kern.sb.from("betrieb_einstellungen").upsert({ schluessel: b[0], wert: n,
            von: (kern.profil && (kern.profil.name || kern.profil.slug)) || null,
            geaendert: new Date().toISOString() }, { onConflict: "schluessel" })).then(function (r) {
            uebernehmen.disabled = false;
            if (r && r.error) {
              meldung(fehlerText(r.error) + (/betrieb_einstellungen/.test(r.error.message || "")
                ? ", schema.sql (v53) ausführen." : ""), "warn");
              return;
            }
            kurzMeldung(b[1] + " = " + n + " " + b[2] + " ✓ (ab dem nächsten Lauf)", "gut");
            fertig();
          });
        });
        nurBeiAenderung(feld, uebernehmen);
        var knoepfe = [feld, h("span", { class: "meta einheit", text: b[2] }), uebernehmen];
        if (a) knoepfe.push(h("button", { type: "button", class: "textknopf",
          text: "Zurück auf config.json", onclick: zurueck }));
        innen.appendChild(h("div", { class: "gebuehr-zeile" + (a ? " anders" : "") }, [
          h("span", {}, [h("b", { text: b[1] }), h("small", { class: "meta", text: b[3] }), hinweis]),
          h("span", { class: "zweit" }, knoepfe)]));
      });
    });
  }

  // Alle Zahlen der Ordnung, mit Pfad. Abgeleitet, nicht einprogrammiert:
  // ein neuer Satz in der Datei erscheint von selbst. Nur Zahlen - Texte
  // wie "09:14" oder die Liste "gilt_fuer" aendert man in der Datei.
  function gebuehrenPosten(obj, vorne, raus) {
    raus = raus || [];
    Object.keys(obj || {}).forEach(function (k) {
      if (k.indexOf("_") === 0) return;        // _hinweis und Co.
      var pfad = vorne ? vorne + "." + k : k;
      var v = obj[k];
      if (v && typeof v === "object" && !Array.isArray(v)) gebuehrenPosten(v, pfad, raus);
      else if (typeof v === "number") raus.push({ pfad: pfad, datei: v });
    });
    return raus;
  }
  // Fassung 340: Uebernehmen erst zeigen, wenn im Feld etwas anderes steht
  // als vorher. Unter jedem der 60 Saetze stand sonst ein grosser Knopf,
  // die Seite war eine Wand aus Knoepfen. Enter loest ihn aus.
  function nurBeiAenderung(feld, knopf) {
    var start = String(feld.value).trim();
    knopf.style.display = "none";
    feld.addEventListener("input", function () { knopf.style.display = String(feld.value).trim() !== start ? "" : "none"; });
    feld.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && knopf.style.display !== "none") { ev.preventDefault(); knopf.click(); } });
  }

  function gebuehrenZeilenName(pfad) {
    var teile = pfad.split(".");
    // Der erste Teil ist die Abschnittsueberschrift - er stuende sonst
    // in jeder Zeile darunter noch einmal.
    var rest = teile.slice(1);
    if (!rest.length) return gebuehrenName(teile[0]);
    return rest.map(gebuehrenName).join(" · ");
  }

  // "2026/27", +1 -> "2027/28"
  function saisonVerschieben(s, d) {
    var j = parseInt(String(s || "").slice(0, 4), 10);
    if (!isFinite(j)) return s;
    j += d;
    return j + "/" + String(j + 1).slice(2);
  }
  var gebuehrenAdminSaison = null;
  function gebuehrenRendern(box) {
    function neu() { leeren(box); gebuehrenRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-euro"), " Gebührensätze"]));
    if (!kern.gebuehren) {
      box.appendChild(h("p", { class: "achtung", text: "gebuehren.json konnte nicht geladen werden." }));
      return;
    }
    var heute = saisonAus(new Date());
    var S = gebuehrenAdminSaison || heute;
    // Ohne v74 gibt es keine Saison an den Zeilen - dann keine Wahl
    if (kern.gebuehrenSaisonSpalte !== false) {
      var wahl = h("select", { "aria-label": "Saison", onchange: function () { gebuehrenAdminSaison = wahl.value; neu(); } },
        [-1, 0, 1].map(function (d) {
          var s = saisonVerschieben(heute, d);
          return h("option", { value: s, text: "Saison " + s + (d === 0 ? " (läuft)" : d > 0 ? " (nächste)" : "") });
        }));
      wahl.value = S;
      box.appendChild(h("label", { class: "meta", text: "Sätze für Spiele der Saison" }));
      box.appendChild(wahl);
    }
    box.appendChild(hilfe(["Vorgabe ist die Gebührenordnung in gebuehren.json ("
      + ((kern.gebuehrenOrdnung && kern.gebuehrenOrdnung.stand) || kern.gebuehren.stand || "ohne Stand")
      + "). Hier änderst du einzelne Sätze, ohne die Datei anzufassen. Was du änderst, gilt für "
      + "alle Kollegen und steht auf jeder Rechnung, auf der Spielseite erst nach dem nächsten "
      + "stündlichen Lauf.",
    // Nachgestellt: Satz geaendert, Abrechnung geoeffnet, Satz
    // zurueckgenommen - der alte Betrag stand weiter da. Die Abrechnung
    // hatte ihn beim Oeffnen gespeichert. Das ist richtig (es ist die
    // Aufzeichnung des Kollegen), aber ohne diesen Satz haelt man die
    // Aenderung fuer wirkungslos.
      "Was die App einem Kollegen selbst eingetragen hat, zieht beim nächsten Öffnen seiner Abrechnung "
      + "nach (nur laufende Saison, nicht bezahlt, nicht auf einer Rechnung). Was er selbst bestätigt "
      + "oder eingetippt hat, bleibt stehen. Die App zeigt es ihm unter „Prüfen“ als abweichend.",
      "Hier stehen nur Zahlen. Uhrzeiten (ab wann der Zeitzuschlag gilt) und Listen (für welche "
      + "Ligen der übergreifende Zuschlag gilt) ändert man weiter in gebuehren.json. Dort steht "
      + "auch die Begründung je Satz."]));

    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    gebuehrenAbweichungLaden(true).then(function (zeilen) {
      if (!innen.isConnected) return;
      var abw = {};
      zeilenDerSaison(zeilen, S).forEach(function (z) { abw[z.pfad] = z; });
      var posten = gebuehrenPosten(kern.gebuehrenOrdnung || kern.gebuehren);
      leeren(innen);
      // Beim Saisonwechsel eingefroren: eine Zeile je Satz mit dem Wert
      // der Datei. Das ist keine Abweichung, sondern der Stand der Saison.
      function echt(p) { var a = abw[p.pfad]; return a && !(a.von === "Saisonwechsel" && Number(a.wert) === p.datei); }
      var eingefroren = posten.some(function (p) { var a = abw[p.pfad]; return a && a.von === "Saisonwechsel"; });

      var anders = posten.filter(echt).length;
      innen.appendChild(h("p", { class: anders ? "meta" : "meta gut-text", style: "margin:0 0 8px",
        text: (eingefroren ? "Saison " + S + " ist eingefroren. " : "")
          + (anders ? anders + (anders === 1 ? " Satz weicht" : " Sätze weichen") + " von der Ordnung ab."
                    : "Alle " + posten.length + " Sätze stehen wie in der Ordnung.") }));

      // Nach Abschnitt gruppiert - senioren, nachwuchs, kilometer ...
      var gruppen = {}, reihe = [];
      posten.forEach(function (p) {
        var g = p.pfad.split(".")[0];
        if (!gruppen[g]) { gruppen[g] = []; reihe.push(g); }
        gruppen[g].push(p);
      });

      reihe.forEach(function (g) {
        var geaendert = gruppen[g].filter(echt).length;
        var det = h("details", { class: "tausch" },
          [h("summary", {}, [h("b", { text: gebuehrenName(g) }),
            h("small", { text: gruppen[g].length + (gruppen[g].length === 1 ? " Satz" : " Sätze")
              + (geaendert ? " · " + geaendert + " geändert" : "") })])]);
        // Ein Abschnitt mit einer Abweichung ist offen - da sieht man nach.
        det.open = !!geaendert;
        gruppen[g].forEach(function (p) {
          var a = abw[p.pfad], anders1 = echt(p);
          var feld = h("input", { type: "text", inputmode: "decimal",
            value: String(a ? a.wert : p.datei) });
          var hinweis = h("small", { class: anders1 ? "achtung" : "meta" });
          hinweis.textContent = anders1
            ? "Ordnung: " + p.datei + (a.von ? " · " + (a.von === "Saisonwechsel" ? "eingefroren" : "geändert von " + a.von) : "")
            : a ? "eingefroren, wie in der Ordnung" : "wie in der Ordnung";
          function fertig() {
            kern.gebuehrenAbweichung = null;
            gebuehrenAbweichungLaden(true).then(neu);
          }
          function zurueck() {
            var weg = kern.sb.from("gebuehren_saetze").delete().eq("pfad", p.pfad);
            if (kern.gebuehrenSaisonSpalte) weg = weg.eq("saison", S);
            speichern(weg).then(function (r) {
              if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
              kurzMeldung(p.pfad + " wieder nach der Ordnung ✓", "gut");
              fertig();
            });
          }
          var uebernehmen = h("button", { type: "button", class: "anfrage", text: "Übernehmen" });
          uebernehmen.addEventListener("click", function () {
            // Number("") ist 0, und ein leeres Feld wurde so zu einem
            // Satz von null Euro - auf jeder Rechnung. Wer zuruecksetzen
            // will, nimmt "wieder nach der Ordnung"; ein leeres Feld ist
            // keine Eingabe.
            var roh = String(feld.value).replace(",", ".").trim();
            var n = roh === "" ? NaN : Number(roh);
            if (!isFinite(n)) { meldung("Bitte einen Betrag eintragen.", "warn"); return; }
            if (n < 0) { meldung("Ein Satz kann nicht unter 0 liegen.", "warn"); return; }
            // Gleich der Ordnung heisst: keine Zeile in der Tabelle.
            // In einer eingefrorenen Saison bleibt die Zeile stehen - sonst
            // rechnete sie nach einer spaeter umgetragenen Datei.
            if (n === p.datei && !eingefroren) { if (a) zurueck(); else kurzMeldung("Steht schon so in der Ordnung.", ""); return; }
            uebernehmen.disabled = true;
            var satz = { pfad: p.pfad, wert: n, von: (kern.profil && (kern.profil.name || kern.profil.slug)) || null,
                         geaendert: new Date().toISOString() };
            if (kern.gebuehrenSaisonSpalte) satz.saison = S;
            speichern(kern.sb.from("gebuehren_saetze").upsert(satz, { onConflict: kern.gebuehrenSaisonSpalte ? "saison,pfad" : "pfad" })).then(function (r) {
              uebernehmen.disabled = false;
              if (r && r.error) {
                meldung(fehlerText(r.error) + (/gebuehren_saetze/.test(r.error.message || "")
                  ? ", schema.sql (v52) ausführen." : ""), "warn");
                return;
              }
              // euro() statt der nackten Zahl: wer "99,50" eintippt,
              // soll nicht "= 99.5" zurueckgemeldet bekommen.
              kurzMeldung(p.pfad + " = " + euro(n) + " ✓", "gut");
              fertig();
            });
          });
          nurBeiAenderung(feld, uebernehmen);
          var knoepfe = [feld, h("span", { class: "meta einheit", text: "€" }), uebernehmen];
          if (anders1) knoepfe.push(h("button", { type: "button", class: "textknopf",
            text: "Zurück auf die Ordnung", onclick: zurueck }));
          det.appendChild(h("div", { class: "gebuehr-zeile" + (anders1 ? " anders" : "") }, [
            h("span", {}, [h("b", { text: gebuehrenZeilenName(p.pfad) }),
                           h("small", { class: "meta gebuehr-pfad", text: p.pfad }), hinweis]),
            h("span", { class: "zweit" }, knoepfe)]));
        });
        innen.appendChild(det);
      });

    });
  }

  // ------------------------------------------------ Betreiber: Saisonwechsel
  // Fassung 339. Zum 1. Juli stand alles weiter auf der alten Saison, und
  // niemand merkte es. Hier uebernimmt der Betreiber mit einem Knopf, was
  // aus der alten Saison weiter gilt - ausser dem, was fuer die neue schon
  // eingetragen oder angekuendigt ist:
  //   * Gebuehren: die alte Saison wird eingefroren (Zeile je Satz), ihre
  //     Abweichungen gehen in die neue, ausser die neue hat den Satz schon;
  //   * Antrittsstaerken und Spielzeiten: kopiert, wo die neue nichts hat;
  //   * Einsatzklassen: was fuer "die Saison danach" angekuendigt war
  //     (saison_b), gilt jetzt;
  //   * Abo-Saison: umgestellt, Preis und Schalter bleiben.
  // Rein rechnend, ohne Datenbank - der Abrechnungstest prueft es.
  function saisonUebernahme(von, nach, d) {
    var zeit = d.zeit || null, raus = { gebuehrenAlt: [], gebuehrenNeu: [], einfrieren: true,
      staerken: [], einsatz: null, zeiten: null, gebuehren: null };
    function gibt(liste, schluessel, wert) {
      return liste.some(function (z) { return z.saison === nach && z[schluessel] === wert; });
    }
    function kopie(z, extra) {
      var o = {};
      Object.keys(z).forEach(function (k) { if (k !== "id") o[k] = z[k]; });
      Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      return o;
    }
    var g = d.gebuehren || [];
    // Ohne Spalte saison (v74 fehlt) laesst sich nichts je Saison ablegen
    if (!g.length || g.every(function (z) { return z.saison; })) {
      raus.gebuehren = true;
      // Steht die Datei schon auf der neuen Saison, waeren ihre Werte die
      // falschen fuer die alte - dann nicht einfrieren.
      var stand = /(\d{4}\/\d{2})/.exec(d.stand || "");
      raus.einfrieren = !stand || stand[1] < nach;
      (d.posten || []).forEach(function (p) {
        var alt = g.filter(function (z) { return z.saison === von && z.pfad === p.pfad; })[0];
        if (!alt) {
          if (raus.einfrieren) raus.gebuehrenAlt.push({ saison: von, pfad: p.pfad, wert: p.datei, von: "Saisonwechsel", geaendert: zeit });
          return;
        }
        if (alt.von === "Saisonwechsel" || gibt(g, "pfad", p.pfad)) return;
        raus.gebuehrenNeu.push({ saison: nach, pfad: p.pfad, wert: Number(alt.wert), von: alt.von || null, geaendert: zeit });
      });
    }
    var st = d.staerken || [];
    st.forEach(function (z) {
      if (z.saison === von && !gibt(st, "liga", z.liga)) raus.staerken.push(kopie(z, { saison: nach, geaendert: zeit }));
    });
    var ein = d.einsatz || [];
    if (ein.every(function (z) { return "saison" in z; })) {
      raus.einsatz = [];
      ein.forEach(function (z) {
        if (z.saison !== von || gibt(ein, "was", z.was)) return;
        raus.einsatz.push(kopie(z, { saison: nach, saison_a: z.saison_b, saison_b: z.saison_b, geaendert: zeit }));
      });
    }
    var zt = d.zeiten || [];
    if (zt.every(function (z) { return "saison" in z; })) {
      raus.zeiten = [];
      zt.forEach(function (z) {
        if (z.saison === von && !gibt(zt, "liga", z.liga)) raus.zeiten.push(kopie(z, { saison: nach, geaendert: zeit }));
      });
    }
    return raus;
  }

  var saisonWahl = null;
  function saisonRendern(box) {
    function neu() { leeren(box); saisonRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-cal"), " Saisonwechsel"]));
    var heute = saisonAus(new Date()), mon = new Date().getMonth();
    // Mai und Juni: die naechste vorbereiten, sonst die laufende
    var nach = saisonWahl || (mon >= 4 && mon <= 5 ? saisonVerschieben(heute, 1) : heute);
    var von = saisonVerschieben(nach, -1);
    box.appendChild(hilfe(["Was aus der alten Saison weiter gilt, übernimmst du hier mit einem Knopf. Was für die neue schon "
      + "eingetragen oder in den Bestimmungen angekündigt ist, bleibt, wie es ist. Danach steht die Saison als vorbereitet "
      + "da, und der Hinweis in „Was ansteht“ und im Pflege-Push verschwindet.",
      "Die Gebührenordnung selbst (gebuehren.json), die Bestimmungen und neue Ligen trägst du weiter von Hand ein. "
      + "Eine neue Ordnung erst nach dem Übernehmen in die Datei: dann ist " + von + " schon eingefroren und rechnet weiter richtig."]));
    var wahl = h("select", { "aria-label": "Welcher Wechsel", onchange: function () { saisonWahl = wahl.value; neu(); } },
      [0, 1].map(function (d) {
        var n = saisonVerschieben(heute, d);
        return h("option", { value: n, text: saisonVerschieben(n, -1) + " → " + n });
      }));
    wahl.value = nach;
    box.appendChild(h("label", { class: "meta", text: "Wechsel" }));
    box.appendChild(wahl);

    var innen = h("div", {}, [skelett(2)]);
    box.appendChild(innen);
    function liste(r) { return r && !r.error ? (r.data || []) : null; }
    Promise.all([
      speichern(kern.sb.from("saisons").select("*").order("saison", { ascending: false }).limit(6)),
      gebuehrenAbweichungLaden(true),
      speichern(kern.sb.from("antrittsstaerken").select("*")),
      speichern(kern.sb.from("einsatz_klassen").select("*")),
      speichern(kern.sb.from("spielzeiten").select("*")),
      speichern(kern.sb.from("abo_einstellungen").select("*").eq("id", 1))
    ]).then(function (r) {
      if (!innen.isConnected) return;
      leeren(innen);
      var saisons = liste(r[0]);
      var zeile = saisons ? saisons.filter(function (s) { return s.saison === nach; })[0] : null;
      var abo = (liste(r[5]) || [])[0] || null;
      var plan = saisonUebernahme(von, nach, {
        gebuehren: kern.gebuehrenSaisonSpalte === false ? [{ pfad: "-" }] : r[1], posten: gebuehrenPosten(kern.gebuehrenOrdnung || kern.gebuehren),
        stand: (kern.gebuehrenOrdnung || kern.gebuehren || {}).stand, staerken: liste(r[2]) || [],
        einsatz: liste(r[3]) || [], zeiten: liste(r[4]) || [], zeit: new Date().toISOString() });

      if (!saisons) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle saisons fehlt, schema.sql (v73) ausführen." }));
      } else {
        innen.appendChild(h("p", { class: "meta saison-stand", text: zeile
          ? (zeile.erstes_spiel ? "Erstes Spiel der Saison " + nach + ": " + datumKurz(zeile.erstes_spiel)
              + (zeile.spiele ? " · " + zeile.spiele + " Spiele bisher" : "") + ". " : "Von " + nach + " ist noch kein Spiel zu sehen. ")
            + (zeile.vorbereitet ? "Vorbereitet am " + datumKurz(zeile.vorbereitet) + (zeile.vorbereitet_von ? " von " + zeile.vorbereitet_von : "") + "." : "Noch nicht vorbereitet.")
          : "Von " + nach + " ist noch kein Spiel zu sehen. Vorbereiten kannst du trotzdem." }));
      }

      var haken = {};
      function punkt(k, titel, stand, anzahl, an, fehlt) {
        var cb = h("input", { type: "checkbox" });
        cb.checked = !fehlt && !!an && !!anzahl; cb.disabled = !!fehlt || !anzahl;
        haken[k] = cb;
        innen.appendChild(h("label", { class: "mg-check saison-punkt" + (fehlt ? " fehlt" : !anzahl ? " fertig" : "") }, [cb,
          h("span", {}, [h("b", { text: titel }), h("small", { text: fehlt || stand })])]));
      }
      var g = r[1] || [];
      var gNach = g.filter(function (z) { return z.saison === nach; }).length;
      var gStand = (kern.gebuehrenOrdnung || kern.gebuehren || {}).stand || "ohne Stand";
      punkt("gebuehren", "Gebührensätze",
        (plan.gebuehrenAlt.length ? von + " einfrieren (" + plan.gebuehrenAlt.length + " Sätze), " : plan.einfrieren ? "" : von + " nicht einfrieren: gebuehren.json steht schon auf " + gStand + ". ")
        + (plan.gebuehrenNeu.length ? plan.gebuehrenNeu.length + " Abweichung(en) übernehmen" : "keine Abweichung zu übernehmen")
        + (gNach ? ", " + gNach + " für " + nach + " schon eingetragen" : "") + ". Datei: " + gStand + ".",
        plan.gebuehrenAlt.length + plan.gebuehrenNeu.length, true,
        plan.gebuehren ? null : "Spalte saison fehlt, schema.sql (v74) ausführen.");
      function zahl(liste0, s) { return liste0.filter(function (z) { return z.saison === s; }).length; }
      var st = liste(r[2]) || [];
      punkt("staerken", "Antrittsstärken", plan.staerken.length + " von " + zahl(st, von) + " Ligen übernehmen"
        + (zahl(st, nach) ? ", " + zahl(st, nach) + " für " + nach + " schon eingetragen" : ""), plan.staerken.length, true,
        liste(r[2]) ? null : "Tabelle antrittsstaerken fehlt (v45).");
      punkt("einsatz", "Einsatz in tieferer Klasse", plan.einsatz
        ? plan.einsatz.length + " Regeln: was für " + nach + " angekündigt war, gilt jetzt" : "", plan.einsatz ? plan.einsatz.length : 0, true,
        plan.einsatz ? null : "Spalte saison fehlt, schema.sql (v75) ausführen.");
      var zt = liste(r[4]) || [];
      punkt("zeiten", "Spielzeiten", plan.zeiten ? plan.zeiten.length + " von " + zahl(zt, von) + " Ligen übernehmen"
        + (zahl(zt, nach) ? ", " + zahl(zt, nach) + " für " + nach + " schon eingetragen" : "") : "",
        plan.zeiten ? plan.zeiten.length : 0, true, plan.zeiten ? null : "Spalte saison fehlt, schema.sql (v75) ausführen.");
      // Bei eingeschalteter Abo-Pflicht sperrt die neue Saison jeden aus,
      // der noch nicht fuer sie bezahlt hat - deshalb dann nicht vorgewaehlt.
      punkt("abo", "Abo-Saison", abo ? (abo.saison === nach ? "steht schon auf " + nach
          : "von " + (abo.saison || "leer") + " auf " + nach + (abo.aktiv ? ". Achtung: Abo-Pflicht ist an, wer für " + nach + " nicht bezahlt hat, ist nach der Schonfrist draußen" : ". Preis und Schalter bleiben")) : "",
        abo && abo.saison !== nach ? 1 : 0, abo && !abo.aktiv, abo ? null : "Tabelle abo_einstellungen fehlt (v46).");

      var los = h("button", { type: "button", class: "haupt", text: "Aus Saison " + von + " übernehmen" });
      los.addEventListener("click", function weiter() {
        var teile = Object.keys(haken).filter(function (k) { return haken[k].checked; });
        if (!gefragt(weiter, this, arguments)({ titel: "Saison " + nach + " vorbereiten?",
          text: (teile.length ? "Übernommen wird: " + teile.map(function (k) {
            return { gebuehren: "Gebührensätze", staerken: "Antrittsstärken", einsatz: "Einsatzklassen", zeiten: "Spielzeiten", abo: "Abo-Saison" }[k];
          }).join(", ") + ". " : "Nichts zu übernehmen. ") + "Was für " + nach + " schon eingetragen ist, bleibt." })) return;
        los.disabled = true;
        saisonUebernehmen(von, nach, plan, haken).then(function (bericht) {
          meldung(bericht.join(" · "), bericht.some(function (b) { return /✗/.test(b); }) ? "warn" : "gut");
          kern.gebuehrenAbweichung = null;
          gebuehrenAbweichungLaden(true).then(neu);
        });
      });
      innen.appendChild(h("div", { class: "zweit saison-knoepfe" }, [los]));
    });
    Object.keys(NAMEN_ART).forEach(function (art) { if (namenAn(art)) namenRendern(box, art); });
  }
  // ---- Umbenannte Ligen (1.55) und Vereine (1.60), beide Beta: alter und
  // neuer Name gehoeren zusammen. Geaendert wird nur die Zuordnung, nie ein
  // Spiel. "Ist neu" merkt sich, dass es keine Umbenennung war.
  var NAMEN_ART = {
    liga: { funktion: "liganamen", tabelle: "liga_namen", v: 93, titel: "Umbenannte Ligen",
      text: "Heißt eine Liga beim Verband in der neuen Saison anders, verbindest du hier den alten Namen mit dem neuen. Tabellen, Ergebnisse und "
        + "Vergleich laufen dann unter dem neuen Namen weiter. An den Spielen ändert sich nichts, und lösen geht jederzeit.",
      leer: "Zurzeit gibt es nichts zu verbinden. Hier stehen Ligen, die es in einer früheren Saison gab und die es in der neuen unter demselben Namen nicht mehr gibt." },
    verein: { funktion: "vereinnamen", tabelle: "verein_namen", v: 94, titel: "Umbenannte Vereine",
      text: "Hat sich ein Verein umbenannt, zählt die Vorgeschichte einer Paarung nach dem Verbinden auch die Duelle unter dem alten Namen. "
        + "Verbinde nur Mannschaften, die wirklich dieselben sind.",
      leer: "Zurzeit gibt es nichts zu verbinden. Hier stehen Vereine, die nur in einer früheren Saison in einer Tabelle standen, sobald es in derselben Altersklasse neue gibt." }
  };
  function namenAn(art) { return !!(kern.ctx && kern.ctx.funktion && kern.ctx.funktion(NAMEN_ART[art].funktion)); }
  // { zeilen, karte, paare, ohnePruefung } oder { error }
  function namenStand(art) {
    var A = NAMEN_ART[art];
    return Promise.all([
      speichern(kern.sb.from(A.tabelle).select("alt,neu").order("alt")),
      speichern(kern.alleSeiten(function () {
        return art === "liga" ? kern.sb.from("saison_zahlen").select("saison,quelle,liga,spiele").order("saison").order("quelle").order("liga")
          : kern.sb.from("liga_tabellen").select("saison,quelle,liga,team").order("quelle").order("saison").order("liga").order("team"); })),
      speichern(kern.sb.from("namen_geprueft").select("name").eq("art", art))
    ]).then(function (r) {
      if (r[0].error || r[1].error) return { error: r[0].error || r[1].error, tabelle: r[0].error ? A.tabelle : "" };
      var karte = {}, geprueft = {};
      (r[0].data || []).forEach(function (z) { karte[z.alt] = z.neu; });
      ((r[2] && r[2].data) || []).forEach(function (z) { geprueft[z.name] = 1; });
      return { zeilen: r[0].data || [], karte: karte, ohnePruefung: !!(r[2] && r[2].error),
        paare: (art === "liga" ? kern.ctx.ligaPaare : kern.ctx.vereinPaare)(r[1].data, karte, geprueft) };
    });
  }
  // Welche neuen Namen nach einer Umbenennung aussehen, fuer "Was ansteht"
  function namenOffen(art) {
    if (!istAdminAn() || !namenAn(art)) return Promise.resolve(null);
    return namenStand(art).then(function (st) {
      if (st.error) return null;
      var neu = {}; st.paare.forEach(function (p) { (p.aehnlich || p.neu).forEach(function (n) { neu[n] = 1; }); });
      return Object.keys(neu);
    }).catch(function () { return null; });
  }
  function namenRendern(box, art) {
    var A = NAMEN_ART[art], teil = h("div", { class: "namen-" + art }); box.appendChild(teil);
    function zeichne() {
      leeren(teil);
      teil.appendChild(h("h4", { style: "margin:18px 0 4px" }, [A.titel, kern.ctx.betaMarke(A.funktion)]));
      teil.appendChild(hilfe(A.text));
      var innen = h("div", {}, [skelett(1)]); teil.appendChild(innen);
      namenStand(art).then(function (st) {
        if (!innen.isConnected) return;
        leeren(innen);
        if (st.error) { innen.appendChild(h("p", { class: "achtung", text: tabelleFehlt(st.error) && st.tabelle ? "Tabelle " + st.tabelle + " fehlt, schema.sql (v" + A.v + ") ausführen." : fehlerText(st.error) })); return; }
        function fertig(text) {
          return function (a) {
            if (a && a.error) { meldung(fehlerText(a.error), "warn"); return; }
            kern.ctx.ligaNamenNeu(); kurzMeldung(text, "gut"); zeichne();
          };
        }
        st.zeilen.forEach(function (z) {
          innen.appendChild(h("div", { class: "sperre" }, [h("span", { text: z.alt + " → " + z.neu }),
            h("button", { type: "button", class: "textknopf", text: "Lösen", "aria-label": z.alt + " wieder lösen", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)("„" + z.alt + "“ und „" + z.neu + "“ wieder trennen?")) return;
              speichern(kern.sb.from(A.tabelle).delete().eq("alt", z.alt)).then(fertig("Gelöst ✓"));
            } })]));
        });
        if (!st.paare.length) { innen.appendChild(h("p", { class: "meta", text: A.leer })); return; }
        var alt = h("select", { "aria-label": "Alter Name" }, st.paare.map(function (p) { return h("option", { value: p.alt, text: p.alt + " (bis " + p.bis + ")" }); }));
        var neu = h("select", { "aria-label": "Neuer Name" });
        var istNeu = h("button", { type: "button", onclick: function () {
          speichern(kern.sb.from("namen_geprueft").upsert({ art: art, name: neu.value }, { onConflict: "art,name" })).then(fertig("Gemerkt ✓"));
        } });
        function knopfText() { istNeu.textContent = "„" + neu.value + "“ ist neu"; }
        function neueNamen() {
          leeren(neu);
          st.paare.filter(function (p) { return p.alt === alt.value; })[0].neu.forEach(function (n) { neu.appendChild(h("option", { value: n, text: n })); });
          knopfText();
        }
        alt.addEventListener("change", neueNamen); neu.addEventListener("change", knopfText); neueNamen();
        innen.appendChild(h("label", { class: "meta", text: "Alter Name" })); innen.appendChild(alt);
        innen.appendChild(h("label", { class: "meta", text: "Heißt jetzt" })); innen.appendChild(neu);
        innen.appendChild(h("div", { class: "zweit" }, [h("button", { type: "button", text: "Verbinden", onclick: function () {
          speichern(kern.sb.from(A.tabelle).upsert({ alt: alt.value, neu: neu.value }, { onConflict: "alt" })).then(fertig("Verbunden ✓"));
        } }), st.ohnePruefung ? null : istNeu].filter(Boolean)));
      });
    }
    zeichne();
  }
  function datumKurz(t) {
    return new Date(t).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function saisonUebernehmen(von, nach, plan, haken) {
    var bericht = [], kette = Promise.resolve();
    function an(k) { return haken[k] && haken[k].checked; }
    function schritt(name, aufruf) {
      kette = kette.then(function () { return speichern(aufruf()); }).then(function (r) {
        bericht.push(name + (r && r.error ? " ✗ " + fehlerText(r.error) : " ✓"));
      });
    }
    // ignoreDuplicates: was fuer die neue Saison schon da ist, bleibt
    function mit(k) { return { onConflict: k, ignoreDuplicates: true }; }
    if (an("gebuehren")) {
      if (plan.gebuehrenAlt.length) schritt(von + " eingefroren", function () { return kern.sb.from("gebuehren_saetze").upsert(plan.gebuehrenAlt, mit("saison,pfad")); });
      if (plan.gebuehrenNeu.length) schritt("Gebühren", function () { return kern.sb.from("gebuehren_saetze").upsert(plan.gebuehrenNeu, mit("saison,pfad")); });
    }
    if (an("staerken")) schritt("Antrittsstärken", function () { return kern.sb.from("antrittsstaerken").upsert(plan.staerken, mit("saison,liga")); });
    if (an("einsatz")) schritt("Einsatzklassen", function () { return kern.sb.from("einsatz_klassen").upsert(plan.einsatz, mit("saison,was")); });
    if (an("zeiten")) schritt("Spielzeiten", function () { return kern.sb.from("spielzeiten").upsert(plan.zeiten, mit("saison,liga")); });
    if (an("abo")) schritt("Abo-Saison", function () {
      return kern.sb.from("abo_einstellungen").update({ saison: nach, geaendert: new Date().toISOString() }).eq("id", 1);
    });
    var j = parseInt(nach.slice(0, 4), 10);
    schritt("Saison " + nach + " vorbereitet", function () {
      return kern.sb.from("saisons").upsert({ saison: nach, beginn: j + "-07-01", ende: (j + 1) + "-06-30",
        vorbereitet: new Date().toISOString(), vorbereitet_von: (kern.profil && (kern.profil.name || kern.profil.slug)) || null,
        geaendert: new Date().toISOString() }, { onConflict: "saison" });
    });
    return kette.then(function () { return bericht; });
  }
  var REPO_URL = "https://github.com/suffig/esrw";
  function probeLaeufeLaden(n) {
    return Promise.resolve(kern.sb.from("probe_lauf").select("*")
      .order("zeitpunkt", { ascending: false }).limit(n || 5))
      .then(function (r) {
        if (r && r.error) return tabelleFehlt(r.error) ? { fehlt: true, zeilen: [] } : { fehler: r.error, zeilen: [] };
        return { zeilen: (r && r.data) || [] };
      }, function (e) { return { fehler: e, zeilen: [] }; });
  }
  function zweistellig(n) { return (n < 10 ? "0" : "") + n; }
  function datumVoll(x) { var d = new Date(x); return zweistellig(d.getDate()) + "." + zweistellig(d.getMonth() + 1) + "." + d.getFullYear(); }
  function tagUndZeit(x) { var d = new Date(x); return datumVoll(d) + ", " + zweistellig(d.getHours()) + ":" + zweistellig(d.getMinutes()); }
  function tausender(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  // Die Laeufe kommen neueste zuerst. "Rot seit" nennt den ersten roten
  // Lauf in Folge - ab wann es kaputt ist, nicht nur dass.
  function probeBefund(laeufe, jetzt) {
    if (!laeufe) return null;
    if (!laeufe.length) return { offen: false, auskunft: true, text: "noch kein Lauf gemeldet" };
    var l = laeufe[0];
    if (!l.ok) {
      var seit = l;
      for (var i = 1; i < laeufe.length && !laeufe[i].ok; i++) seit = laeufe[i];
      var grund = (l.befunde || [])[0] || "";
      if (grund.length > 60) grund = grund.slice(0, 59) + "…";
      return { offen: true, text: "rot seit " + datumVoll(seit.zeitpunkt) + (grund ? ": " + grund : "") };
    }
    var tage = Math.floor((jetzt - new Date(l.zeitpunkt)) / 864e5);
    // Sonntags laeuft sie; nach neun Tagen ohne Lauf ist einer ausgefallen.
    if (tage > 9) return { offen: true, text: "zuletzt grün am " + datumVoll(l.zeitpunkt) + ", seitdem kein Lauf" };
    return { offen: false, text: "grün am " + datumVoll(l.zeitpunkt)
      + (l.tabellen ? " · " + l.tabellen + " Tabellen, " + tausender(l.zeilen) + " Zeilen" : "") };
  }
  function datenbankRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-shield"), " Datenbank"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Die App erwartet supabase/schema.sql bis v" + SCHEMA_SOLL + ". Eingespielt wird von Hand im SQL-Editor "
      + "von Supabase, immer die ganze Datei. Ein zweites Einspielen ändert nichts." }));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    Promise.all([schemaStandLaden(true), probeLaeufeLaden(6)]).then(function (r) {
      if (!innen.isConnected) return;
      leeren(innen);
      var st = r[0] || {}, bf = datenbankBefund(st, SCHEMA_SOLL, Object.keys(spaltenLuecken).length);
      var offen = !bf || bf.offen;
      innen.appendChild(h("div", { class: "db-vergleich" + (offen ? " offen" : "") }, [
        h("span", { class: "db-wert" }, [h("b", { text: bf && bf.stand != null ? "v" + bf.stand : "?" }), h("small", { text: "Datenbank" })]),
        h("span", { class: "db-pfeil", "aria-hidden": "true", text: bf && bf.stand === SCHEMA_SOLL ? "=" : "→" }),
        h("span", { class: "db-wert" }, [h("b", { text: "v" + SCHEMA_SOLL }), h("small", { text: "App erwartet" })])]));
      innen.appendChild(h("p", { class: "meta", style: "margin:6px 0 0", text: !bf
        ? "Stand nicht abrufbar: " + fehlerText(st.fehler)
        : "Datenbank " + bf.text + "." + (st.eingespielt ? " Zuletzt eingespielt am " + tagUndZeit(st.eingespielt) + "." : "") }));
      if (bf && bf.offen) {
        var ref = String((kern.cfg && kern.cfg.url) || "").match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i);
        innen.appendChild(h("div", { class: "zweit" }, [
          ref ? h("button", { type: "button", text: "SQL-Editor öffnen", title: "Supabase: neues SQL-Fenster",
            onclick: function () { window.open("https://supabase.com/dashboard/project/" + ref[1] + "/sql/new", "_blank", "noopener"); } }) : null,
          h("button", { type: "button", text: "schema.sql ansehen", title: "Die Datei im Repository",
            onclick: function () { window.open(REPO_URL + "/blob/main/supabase/schema.sql", "_blank", "noopener"); } })]));
      }
      var lk = Object.keys(spaltenLuecken);
      if (lk.length) {
        innen.appendChild(h("p", { class: "listen-kopf", style: "margin:14px 0 2px", text: "Wartet auf die Datenbank" }));
        innen.appendChild(h("ul", { class: "db-luecken" }, lk.map(function (k) {
          return h("li", { text: spaltenLuecken[k].was + " (Spalte " + k + ", kommt mit v" + spaltenLuecken[k].v + ")" });
        })));
      }

      innen.appendChild(h("p", { class: "listen-kopf", style: "margin:16px 0 2px", text: "Probe der Sicherung" }));
      innen.appendChild(h("p", { class: "meta", style: "margin:0 0 6px", text:
        "Sonntags früh spielt GitHub die neueste Sicherung in eine leere Datenbank: kommt jede Zeile zurück, "
        + "und ändert ein zweites Einspielen von schema.sql nichts? Danach spielt sie den nächsten Saisonwechsel mit Kopien durch. Ist sie wieder grün, schließt sie ihr Issue selbst." }));
      var pr = r[1] || { zeilen: [] };
      if (pr.fehlt) innen.appendChild(h("p", { class: "achtung", text: "Tabelle probe_lauf fehlt: schema.sql (v81) einspielen." }));
      else if (pr.fehler) innen.appendChild(h("p", { class: "achtung", text: "Nicht abrufbar: " + fehlerText(pr.fehler) }));
      else if (!pr.zeilen.length) innen.appendChild(h("p", { class: "meta", text: "Noch kein Lauf gemeldet." }));
      else {
        var pb = probeBefund(pr.zeilen, new Date());
        innen.appendChild(h("p", { class: "hinweis " + (pb.offen ? "warn" : "gut"), style: "margin:0", text: "Probe " + pb.text + "." }));
        var sw = pr.zeilen[0].saisonwechsel;
        innen.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: !sw ? "Der Trockenlauf des Saisonwechsels läuft ab der nächsten Probe mit."
          : "Saisonwechsel auf " + sw.saison + " mit Kopien durchgespielt, verändert wurde nichts: " + sw.schritte + " Prüfungen, "
            + (sw.befunde ? sw.befunde + (sw.befunde === 1 ? " Befund." : " Befunde.") : "alles in Ordnung.") }));
        var pl = h("div", { class: "probe-liste" });
        pr.zeilen.forEach(function (l, i) {
          var unter = (l.tabellen ? l.tabellen + " Tabellen · " + tausender(l.zeilen) + " Zeilen" : "")
            + (l.sicherung ? (l.tabellen ? " · " : "") + l.sicherung : "");
          pl.appendChild(h("div", { class: "probe-zeile" + (l.ok ? "" : " rot") }, [
            h("span", { class: "probe-punkt", "aria-hidden": "true" }),
            h("span", {}, [h("b", { text: tagUndZeit(l.zeitpunkt) + (l.ok ? " · bestanden" : " · gescheitert") }),
              unter ? h("small", { text: unter }) : null])]));
          if (!l.ok && i === 0 && (l.befunde || []).length) {
            pl.appendChild(h("ul", { class: "probe-befunde" }, l.befunde.slice(0, 8).map(function (b) { return h("li", { text: b }); })));
          }
        });
        innen.appendChild(pl);
      }
      innen.appendChild(h("div", { class: "zweit" }, [h("button", { type: "button", text: "Probe in GitHub starten",
        title: "Actions → „Sicherung probeweise zurueckspielen“ → Run workflow",
        onclick: function () { window.open(REPO_URL + "/actions/workflows/sicherung-probe.yml", "_blank", "noopener"); } })]));
    });
  }

  // ---- Laeufe und Stand (Version 1.70) ------------------------------
  //
  // Was von selbst laeuft, wann zuletzt, und ob es noch im Takt ist. Die
  // Seite und "Was ansteht" nehmen dieselbe Liste (laeufeLaden).
  // max: Stunden ohne Lauf, ab denen etwas nicht stimmt - nicht der Takt
  // selbst, GitHub laesst einzelne Termine aus.
  var LAEUFE = [
    { k: "einteilungen", titel: "Einteilungen von esrw.de", takt: "alle 15 Minuten", max: 2, wf: "einteilungen",
      was: "Liest esrw.de, baut Spielplan, Archiv und Kalender. Verschickt danach Push und räumt den Papierkorb auf." },
    { k: "push", titel: "Push", takt: "nach jedem Lauf der Einteilungen", max: 2, wf: "einteilungen", mitLauf: true, bereich: "push",
      was: "Meldet Änderungen und Erinnerungen an die Geräte. Gibt es nichts zu melden, entsteht kein Eintrag: dann zählt der Lauf der Einteilungen." },
    { k: "ehv", titel: "Spielplan des EHV", takt: "viermal am Tag", max: 14, wf: "spielplan", was: "Spiele, Ergebnisse und Tabellen von ehv-nrw.de." },
    { k: "deb", titel: "Spielplan des DEB", takt: "viermal am Tag", max: 14, wf: "spielplan", aus: true,
      was: "Abgeschaltet seit 01.01.2027: deb-online.live lässt automatische Abrufe nicht mehr zu. Die Spiele vom letzten Abruf bleiben stehen." },
    { k: "berichte", titel: "Spielberichte", takt: "mit dem Spielplan des EHV", wf: "spielplan", was: "Holt je Lauf bis zu 160 Berichte, jeden einmal und am Tag danach noch einmal." },
    { k: "tabellen", titel: "Tabellen der Ligen", takt: "mit dem Spielplan des EHV", wf: "spielplan", was: "Schreibt die Tabellen des Verbands je Saison fort. In der Sommerpause steht das still." },
    { k: "sicherung", titel: "Sicherung der Datenbank", takt: "einmal am Tag", max: 48, wf: "einteilungen", bereich: "speicher", was: "Verschlüsselt in den geschützten Speicher, dazu 90 Tage bei GitHub. Montags zusätzlich die Berichte je Saison." },
    { k: "dateien", titel: "Sicherung der Dateien", takt: "sonntags", max: 24 * 10, wf: "dateien-sichern", bereich: "speicher", was: "Belege, Scans und Fotos, verschlüsselt bei GitHub." },
    { k: "probe", titel: "Probe der Sicherung", takt: "sonntags", max: 24 * 9, wf: "sicherung-probe", bereich: "datenbank", was: "Spielt die Sicherung in eine leere Datenbank und übt den Saisonwechsel." },
    { k: "klicktest", titel: "Klicktest der App", takt: "nach jeder Freigabe", wf: "klicktest", was: "Tippt jeden Knopf an und misst jede Seite." },
    { k: "zugriff", titel: "Prüfung der Zugriffsregeln", takt: "bei jeder Änderung am Schema", wf: "zugriffsregeln", was: "Fragt als Betreiber, Obmann, Mitglied und ohne Konto, wer was sehen darf." }
  ];
  function seitKurz(iso, jetzt) {
    var min = Math.max(0, Math.round((jetzt - new Date(iso)) / 60000));
    return min < 2 ? "gerade eben" : min < 90 ? "vor " + min + " Min." : min < 48 * 60 ? "vor " + Math.round(min / 60) + " Std." : "vor " + Math.round(min / 1440) + " Tagen";
  }
  // Ein Lauf: art ist "gut", "offen" (braucht einen Blick) oder "unklar"
  // (keine Auskunft - das ist weder gut noch schlecht). q: { zeit, fehler,
  // keine } aus der Datenbank, gh: letzter fertiger Lauf bei GitHub.
  function laufLage(l, q, gh, jetzt) {
    q = q || {};
    if (l.aus) return { k: l.k, zeit: q.zeit || null, art: "aus", text: "abgeschaltet" };
    var rot = gh && /^(failure|timed_out|startup_failure)$/.test(gh.ergebnis || "");
    var zeit = q.zeit || (!q.keine && gh && gh.zeit) || null;
    // Laeuft im selben Workflow mit und schreibt nur, wenn es etwas tat
    if (l.mitLauf && gh && gh.zeit && !rot && (!zeit || new Date(gh.zeit) > new Date(zeit))) zeit = gh.zeit;
    var r = { k: l.k, zeit: zeit, art: "gut", text: zeit ? seitKurz(zeit, jetzt) : "" };
    if (q.fehler) { r.art = "offen"; r.text = q.fehler; }
    else if (rot) { r.art = "offen"; r.text = "letzter Lauf gescheitert"; }
    else if (!zeit) { r.art = "unklar"; r.text = q.keine ? "noch kein Lauf" : "keine Auskunft"; }
    else if (l.max && jetzt - new Date(zeit) > l.max * 3600000) { r.art = "offen"; r.text = "zuletzt " + r.text; }
    return r;
  }
  // Wie weit sind die Spielberichte? Geholt wird nur fuer Spiele mit
  // ESRW-Gespann (kennung). "hat" ist bericht->>stand. Dieselbe Grenze von
  // drei Stunden wie wunsch() in spielbericht.py.
  function berichteLage(zeilen, jetzt) {
    var r = { gesamt: 0, voll: 0, leer: 0, offen: 0, ohne: 0, alt: 0, zuletzt: null, saisons: {} };
    (zeilen || []).forEach(function (z) {
      var her = jetzt - new Date(z.beginn);
      if (!z.kennung || her < 3 * 3600000) return;
      var s = saisonAus(z.beginn), x = r.saisons[s] = r.saisons[s] || { gesamt: 0, voll: 0, leer: 0, offen: 0, ohne: 0 };
      var art = z.hat != null ? "voll" : z.bericht_am ? "leer" : z.url ? "offen" : "ohne";
      r.gesamt++; x.gesamt++; r[art]++; x[art]++;
      // Nach zwei Tagen muesste er laengst da sein
      if (art === "offen" && her > 48 * 3600000) r.alt++;
      if (z.bericht_am && (!r.zuletzt || new Date(z.bericht_am) > new Date(r.zuletzt))) r.zuletzt = z.bericht_am;
    });
    return r;
  }
  function berichteSatz(b) {
    if (!b.gesamt) return "noch kein Spiel zugeordnet";
    if (!b.offen) return "alle geholt";
    return b.offen === 1 ? "einer fehlt noch" : b.offen + " fehlen noch";
  }
  // Letzter fertiger Lauf je Workflow. Das Repository ist oeffentlich, ohne
  // Anmeldung gehen 60 Abfragen je Stunde - deshalb zehn Minuten gemerkt.
  var LAEUFE_MERK = "laeufe-github";
  function githubLaeufe(neu) {
    var merk = null;
    try { merk = JSON.parse(sessionStorage.getItem(LAEUFE_MERK) || "null"); } catch (e) {}
    if (!neu && merk && Date.now() - merk.t < 600000) return Promise.resolve(merk.l);
    var wfs = {}; LAEUFE.forEach(function (l) { if (l.wf) wfs[l.wf] = 1; });
    return Promise.all(Object.keys(wfs).map(function (w) {
      return fetch("https://api.github.com/repos/suffig/esrw/actions/workflows/" + w + ".yml/runs?per_page=10&exclude_pull_requests=true")
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          // Abgebrochen heisst ueberholt, nicht gescheitert
          var f = ((j && j.workflow_runs) || []).filter(function (x) { return x.status === "completed" && x.conclusion !== "cancelled" && x.conclusion !== "skipped"; })[0];
          return f ? [w, { ergebnis: f.conclusion, zeit: f.run_started_at || f.created_at, url: f.html_url }] : null;
        }).catch(function () { return null; });
    })).then(function (r) {
      var l = {}, da = 0; r.forEach(function (x) { if (x) { l[x[0]] = x[1]; da++; } });
      if (da) try { sessionStorage.setItem(LAEUFE_MERK, JSON.stringify({ t: Date.now(), l: l })); } catch (e) {}
      return l;
    });
  }
  function laeufeLaden(neu) {
    function letzte(tabelle, feld) {
      return speichern(kern.sb.from(tabelle).select("*").order(feld, { ascending: false }).limit(1)).then(function (r) {
        return !r || r.error ? {} : r.data && r.data[0] ? { z: r.data[0], zeit: r.data[0][feld] } : { keine: true };
      }, function () { return {}; });
    }
    if (neu) adminStand = null;
    return Promise.all([
      adminStandHolen(), letzte("push_lauf", "zeitpunkt"),
      speichern(kern.sb.from("portal_lauf").select("*")).catch(function () { return null; }),
      letzte("liga_tabellen", "stand"), letzte("sicherung_lauf", "zeitpunkt"), letzte("datei_sicherung", "zeitpunkt"), probeLaeufeLaden(5),
      speichern(kern.alleSeiten(function () {
        return kern.sb.from("spiel_berichte").select("id,kennung,beginn,url,bericht_am,hat:bericht->>stand").not("kennung", "is", null).order("id");
      })).catch(function () { return null; }),
      githubLaeufe(neu).catch(function () { return {}; })
    ]).then(function (r) {
      var jetzt = new Date(), q = {}, gh = r[8] || {};
      q.einteilungen = { zeit: r[0] && r[0].stand };
      q.push = r[1];
      ((r[2] && !r[2].error && r[2].data) || []).forEach(function (z) { q[+z.id === 2 ? "deb" : "ehv"] = { zeit: z.geholt, z: z }; });
      q.tabellen = r[3];
      q.sicherung = r[4]; if (r[4].z && r[4].z.fehler) q.sicherung.fehler = "nicht vollständig";
      q.dateien = r[5]; if (r[5].z && r[5].z.fehler) q.dateien.fehler = "nicht vollständig";
      var p0 = r[6] && r[6].zeilen[0];
      q.probe = { zeit: p0 && p0.zeitpunkt, z: p0, keine: !!r[6] && !r[6].fehler && !r[6].fehlt && !p0, fehler: p0 && !p0.ok ? "nicht bestanden" : "" };
      var b = r[7] && !r[7].error ? berichteLage(r[7].data || [], jetzt) : null;
      q.berichte = b ? { zeit: b.zuletzt, z: b, keine: !b.zuletzt, fehler: b.alt ? (b.alt === 1 ? "einer fehlt" : b.alt + " fehlen") + " seit über zwei Tagen" : "" } : {};
      return { jetzt: jetzt, berichte: b, zeilen: LAEUFE.map(function (l) {
        var x = laufLage(l, q[l.k], l.wf && gh[l.wf], jetzt);
        x.lauf = l; x.gh = l.wf && gh[l.wf]; x.q = q[l.k] || {};
        // Bei den Berichten sagt der Rest mehr als die Uhrzeit
        if (l.k === "berichte" && b && x.art === "gut") x.text = berichteSatz(b);
        return x;
      }) };
    });
  }
  function laeufeSatz(zeilen) {
    var o = zeilen.filter(function (x) { return x.art === "offen"; });
    return !o.length ? "alles im Takt" : o.length === 1 ? o[0].lauf.titel + ": " + o[0].text : o.length + " Abläufe brauchen einen Blick";
  }
  function laufEinzelheiten(x) {
    var z = x.q.z, l = [["Takt", x.lauf.aus ? "zurzeit keiner" : x.lauf.takt]];
    if (x.zeit) l.push(["Zuletzt", tagUndZeit(x.zeit)]);
    if (z && (x.k === "ehv" || x.k === "deb")) {
      l.push(["Gelesen", z.spiele + " Spiele aus " + z.listen + " Listen"]);
      if ((z.leer || []).length) l.push(["Ohne Spiele", z.leer.join(", ")]);
    }
    if (z && x.k === "push") l.push(["Letzter Lauf", (z.geraete || 0) + " Geräte, " + (z.gesendet || 0) + " gesendet" + (z.fehler ? ", " + z.fehler + " Fehler" : "")]);
    if (z && x.k === "sicherung") l.push(["Umfang", z.tabellen + " Tabellen, " + tausender(z.zeilen) + " Zeilen"]);
    if (z && x.k === "dateien") l.push(["Umfang", z.dateien + (z.dateien === 1 ? " Datei, " : " Dateien, ") + kb(z.bytes)]);
    if (z && x.k === "probe" && z.saisonwechsel) l.push(["Saisonwechsel", z.saisonwechsel.schritte + " Prüfungen, " + (z.saisonwechsel.befunde ? z.saisonwechsel.befunde + " Befunde" : "kein Befund")]);
    if (x.gh && !x.lauf.aus) l.push(["Bei GitHub", ({ success: "erfolgreich", failure: "gescheitert", timed_out: "abgebrochen, zu lang" }[x.gh.ergebnis] || x.gh.ergebnis) + ", " + tagUndZeit(x.gh.zeit)]);
    return l;
  }
  function laeufeRendern(box, neu) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-clock"), " Läufe und Stand"]));
    var innen = h("div", {}, [skelett(3)]);
    box.appendChild(innen);
    laeufeLaden(neu === true).then(function (r) {
      if (!innen.isConnected) return;
      leeren(innen);
      var offen = r.zeilen.filter(function (x) { return x.art === "offen"; }).length;
      innen.appendChild(h("p", { class: "hinweis " + (offen ? "warn" : "gut"), style: "margin:0 0 12px", text: offen ? laeufeSatz(r.zeilen) : "Alles im Takt." }));
      var b = r.berichte;
      if (b && b.gesamt) {
        var da = b.voll + b.leer, ziel = b.gesamt - b.ohne;
        innen.appendChild(h("p", { class: "listen-kopf", style: "margin:0 0 4px", text: "Spielberichte" }));
        innen.appendChild(h("p", { class: "lauf-summe" }, [h("b", { text: tausender(da) + " von " + tausender(ziel) }), " geholt" + (b.offen ? ", " + berichteSatz(b) : "")]));
        innen.appendChild(h("div", { class: "lauf-balken", "aria-hidden": "true" }, [h("i", { style: "width:" + Math.round(da / Math.max(1, ziel) * 100) + "%" })]));
        innen.appendChild(h("p", { class: "meta", style: "margin:6px 0 0", text: ["Gezählt sind EHV-Spiele mit ESRW-Gespann",
          b.leer ? b.leer + " davon leer, die App sieht wöchentlich nach" : "", b.ohne ? b.ohne + (b.ohne === 1 ? " Spiel hat" : " Spiele haben") + " beim Verband keinen Bericht" : "",
          b.offen ? "Der Rest reicht für " + Math.ceil(b.offen / 160) + (b.offen > 160 ? " Läufe" : " Lauf") : ""].filter(Boolean).join(". ") + "." }));
        var s = Object.keys(b.saisons).sort().reverse();
        if (s.length > 1) s.forEach(function (k) { var x = b.saisons[k];
          innen.appendChild(h("div", { class: "sperre" }, [h("span", { text: "Saison " + k }), h("span", { class: "meta", text: (x.voll + x.leer) + " von " + (x.gesamt - x.ohne) })])); });
      }
      innen.appendChild(h("p", { class: "listen-kopf", style: "margin:18px 0 4px", text: "Abläufe" }));
      var g = h("div", { class: "lauf-liste" });
      r.zeilen.forEach(function (x) {
        g.appendChild(h("details", { class: "falt lauf-" + x.art }, [
          h("summary", { class: "falt-kopf" }, [h("span", { class: "lauf-punkt", role: "img", "aria-label": { gut: "in Ordnung", offen: "braucht einen Blick", unklar: "keine Auskunft", aus: "abgeschaltet" }[x.art] }),
            h("b", { text: x.lauf.titel }), h("span", { class: "falt-wert", text: x.text })]),
          h("div", { class: "falt-inhalt" }, [h("p", { class: "meta", style: "margin:0 0 6px", text: x.lauf.was })]
            .concat(laufEinzelheiten(x).map(function (z) { return h("div", { class: "sperre" }, [h("span", { text: z[0] }), h("span", { class: "meta", text: z[1] })]); }))
            .concat([h("div", { class: "zweit" }, [
              x.lauf.bereich ? h("button", { type: "button", text: "Mehr dazu", onclick: function () { adminHinein(x.lauf.bereich); } }) : null,
              x.lauf.wf ? h("button", { type: "button", text: "Bei GitHub ansehen", onclick: function () { window.open((x.gh && x.gh.url) || REPO_URL + "/actions/workflows/" + x.lauf.wf + ".yml", "_blank", "noopener"); } }) : null])]))]));
      });
      innen.appendChild(g);
      innen.appendChild(h("div", { class: "zweit", style: "margin-top:12px" }, [h("button", { type: "button", text: "Neu abfragen", onclick: function () { laeufeRendern(box, true); } })]));
      innen.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text: "Stand " + uhr(r.jetzt) + " Uhr. Montags kommt dazu der Wochenbericht per Mail von GitHub." }));
    }).catch(function (e) {
      if (!innen.isConnected) return;
      leeren(innen); innen.appendChild(h("p", { class: "achtung", text: "Nicht abrufbar: " + fehlerText(e) }));
    });
  }

  // ---- Wer fehlt noch? (Fassung 356) ------------------------------
  //
  // Wer im Plan steht und von einer Aenderung nichts mitbekommt: kein
  // Konto, noch nicht freigeschaltet oder kein Geraet mit Push. Gezaehlt
  // wird nur, wer noch Spiele vor sich hat - wer diese Saison nicht
  // pfeift, muss auch nicht erinnert werden. Zaehler, Filter und "Was
  // ansteht" nehmen alle diese eine Liste.
  //
  // geraete ist { uid: anzahl } oder null, wenn die Datenbank es nicht
  // weiss (vor v82): dann fehlt die Auskunft, statt dass alle ohne Push
  // dastehen.
  function fehltListe(personen, profile, einladungen, geraete, jetzt) {
    var jeSlug = {}, ein = {};
    (profile || []).forEach(function (p) { if (p.slug) jeSlug[p.slug] = p; });
    (einladungen || []).forEach(function (e) { if (e.slug && !e.eingeloest_am) ein[e.slug] = e; });
    return (personen || []).map(function (p) {
      var kommend = (p.spiele || []).filter(function (s) {
        return new Date(s.beginn).getTime() > jetzt && !(s.korrektur && s.korrektur.abgesagt);
      }).map(function (s) { return new Date(s.beginn).getTime(); }).sort(function (a, b) { return a - b; });
      if (!kommend.length) return null;
      var k = jeSlug[p.slug], art = null;
      if (!k) art = ein[p.slug] ? "eingeladen" : "konto";
      else if (!k.freigeschaltet && !k.admin) art = "wartet";
      else if (geraete && !geraete[k.id]) art = "push";
      return { slug: p.slug, name: p.name, art: art, spiele: kommend.length, naechstes: kommend[0],
               einladung: !k && ein[p.slug] || null };
    }).filter(Boolean).sort(function (a, b) { return a.naechstes - b.naechstes || String(a.name).localeCompare(String(b.name), "de"); });
  }
  function fehltText(z) {
    var vor = (String(z.name || "").split(",")[1] || z.name || "").trim().split(" ")[0];
    var gruss = "Hallo" + (vor ? " " + vor : "") + ",\n";
    var anleitung = "\nSchritt für Schritt: https://www.esrw.app/tutorial/";
    if (z.art === "push") return gruss + "in der ESRW App sind bei dir die Mitteilungen noch aus. Unter Einstellungen → „Push einschalten“ "
      + "sagt sie dir sofort Bescheid, wenn eines deiner Spiele verlegt wird." + anleitung + "#push";
    var e = z.einladung;
    return gruss + "deine ESRW-Einteilungen gibt es auch als App: https://www.esrw.app\n"
      + "Leg sie auf den Home-Bildschirm und tippe auf „Konto anlegen“. "
      + (e && e.email ? "Nimm bitte die Adresse " + e.email + (e.freischalten ? ", dann bist du sofort dabei." : ".")
                      : "Wähl dort deinen Namen aus der Liste, danach schalte ich dich frei.") + anleitung;
  }
  // Extra "Angeschrieben am": wem der Betreiber schon geschrieben hat, als
  // { slug: { am, art } } in seinen eigenen Einstellungen. Ein Vermerk gilt
  // fuer den Grund, aus dem er entstand: wer wegen des Kontos angeschrieben
  // wurde und jetzt nur noch keinen Push hat, bekommt eine neue Nachricht.
  var ANGESCHRIEBEN_RUHE = 14 * 86400000;
  function angeschriebenAm(vermerke, z) {
    var v = vermerke && vermerke[z.slug];
    return v && v.art === z.art && v.am ? v.am : 0;
  }
  // Frisch Angeschriebene nach hinten, nach zwei Wochen wieder an ihren
  // Platz - dann darf man noch einmal fragen
  function fehltOrdnen(liste, vermerke, jetzt) {
    function ruht(z) { var am = angeschriebenAm(vermerke, z); return am && jetzt - am < ANGESCHRIEBEN_RUHE ? 1 : 0; }
    return liste.map(function (z, i) { return { z: z, i: i, r: ruht(z) }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.z; });
  }
  // Wer erreichbar ist, braucht keinen Vermerk mehr; wer gerade keine
  // Spiele hat, behaelt ihn ein halbes Jahr
  function angeschriebenAufraeumen(vermerke, liste, jetzt) {
    var je = {}, neu = {}; liste.forEach(function (z) { je[z.slug] = z; });
    Object.keys(vermerke || {}).forEach(function (s) {
      var v = vermerke[s];
      if (!v || !v.am || jetzt - v.am > 183 * 86400000) return;
      if (je[s] && je[s].art !== v.art) return;
      neu[s] = v;
    });
    return neu;
  }
  function angeschriebenAn() { return !!(kern.ctx && kern.ctx.extraAn && kern.ctx.extraAn("geschrieben")); }
  function angeschriebenLesen() {
    try { return JSON.parse(kern.ctx.lesen("angeschrieben") || "{}") || {}; } catch (e) { return {}; }
  }
  function angeschriebenSetzen(z, am, liste) {
    var v = angeschriebenAufraeumen(angeschriebenLesen(), liste, Date.now());
    if (am) v[z.slug] = { am: am, art: z.art }; else delete v[z.slug];
    kern.ctx.schreiben("angeschrieben", Object.keys(v).length ? JSON.stringify(v) : null);
    if (kern.ctx.einstellungenSync) kern.ctx.einstellungenSync();
  }
  var FEHLT_ARTEN = [["konto", "Ohne Konto", "kein Konto"], ["eingeladen", "Eingeladen", "eingeladen"],
    ["wartet", "Wartet", "wartet auf dich"], ["push", "Ohne Push", "ohne Push"]];
  var fehltFilter = "";
  function fehltLaden() {
    return Promise.all([
      speichern(kern.sb.from("profile").select("id,slug,freigeschaltet,admin,obmann")),
      speichern(kern.sb.from("einladungen").select("email,slug,freischalten,eingeloest_am")),
      speichern(kern.sb.rpc("push_geraete_je_konto"))
    ]).then(function (r) {
      if (!r[0] || r[0].error) throw (r[0] && r[0].error) || new Error("keine Antwort");
      var geraete = null;
      if (r[2] && !r[2].error) { geraete = {}; (r[2].data || []).forEach(function (g) { geraete[g.uid] = g.geraete; }); }
      else if (r[2]) spalteFehlt("push_geraete_je_konto", 82, "„Wer fehlt noch?“: wer keinen Push hat");
      var profile = r[0].data || [];
      return {
        liste: fehltListe((kern.ctx.daten && kern.ctx.daten.personen) || [], profile, (r[1] && r[1].data) || [], geraete, Date.now()),
        pushBekannt: !!geraete,
        // Ein Konto ohne Namen kann jeder aus der Liste sein
        ohneNamen: profile.filter(function (p) { return !p.slug && !p.obmann; }).length
      };
    });
  }
  function fehltSatz(liste) {
    var z = {}; liste.forEach(function (x) { if (x.art) z[x.art] = (z[x.art] || 0) + 1; });
    return [[z.konto, "ohne Konto"], [z.eingeladen, "eingeladen"], [z.wartet, z.wartet === 1 ? "wartet" : "warten"], [z.push, "ohne Push"]]
      .filter(function (p) { return p[0]; }).map(function (p) { return p[0] + " " + p[1]; }).join(", ");
  }
  function fehltRendern(box) {
    Promise.all([fehltLaden(), telefonbuchLaden().catch(function () { return null; })]).then(function (r) {
      var d = r[0], nummern = {};
      if (r[1]) telefonbuchZeilen(r[1]).forEach(function (z) { if (z.telefon) nummern[z.slug] = telefonLink(z.telefon); });
      zeichnen();
      function zeichnen() {
        var fehlen = d.liste.filter(function (z) { return z.art; });
        leeren(box);
        box.appendChild(h("h4", {}, [ikone("i-users"), " Wer fehlt noch?"]));
        if (!d.liste.length) {
          box.appendChild(h("p", { class: "meta", text: "Gerade hat niemand ein kommendes Spiel. Die Liste füllt sich, sobald wieder eingeteilt ist." }));
          return;
        }
        var erreicht = d.liste.length - fehlen.length;
        box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text: d.pushBekannt
          ? erreicht + " von " + d.liste.length + " Schiedsrichtern mit kommenden Spielen " + (erreicht === 1 ? "bekommt" : "bekommen") + " Änderungen aufs Handy."
          : erreicht + " von " + d.liste.length + " Schiedsrichtern mit kommenden Spielen " + (erreicht === 1 ? "hat" : "haben") + " ein freigeschaltetes Konto. "
            + "Wer keinen Push hat, weiß die App erst, wenn schema.sql bis v82 eingespielt ist." }));
        box.appendChild(h("div", { class: "fehlt-balken", "aria-hidden": "true" }, [h("i", { style: "width:" + Math.round(erreicht / d.liste.length * 100) + "%" })]));
        if (d.ohneNamen) box.appendChild(h("p", { class: "meta" }, [
          (d.ohneNamen === 1 ? "Ein Konto hat" : d.ohneNamen + " Konten haben") + " noch keinen Namen und " + (d.ohneNamen === 1 ? "könnte" : "könnten") + " dazugehören. ",
          h("button", { type: "button", class: "textknopf", text: "Namen zuordnen", onclick: function () { kontoFilter = "ohne"; kontoSuche = ""; adminHinein("freischaltung"); } })]));
        if (!fehlen.length) { box.appendChild(h("p", { class: "meta gut-text", text: "Es fehlt niemand." })); return; }
        if (fehltFilter && !fehlen.some(function (z) { return z.art === fehltFilter; })) fehltFilter = "";
        box.appendChild(h("div", { class: "filterchips fehlt-filter" }, [["", "Alle"]].concat(FEHLT_ARTEN).map(function (a) {
          var n = a[0] ? fehlen.filter(function (z) { return z.art === a[0]; }).length : fehlen.length;
          if (!n) return null;
          return h("button", { type: "button", class: "filterknopf" + (fehltFilter === a[0] ? " aktiv" : ""),
            onclick: function () { fehltFilter = a[0]; zeichnen(); } }, [a[1], h("i", { text: String(n) })]);
        }).filter(Boolean)));
        var merken = angeschriebenAn(), vermerke = merken ? angeschriebenLesen() : {};
        fehltOrdnen(fehlen.filter(function (z) { return !fehltFilter || z.art === fehltFilter; }), vermerke, Date.now()).forEach(function (z) {
          var am = angeschriebenAm(vermerke, z);
          // Erst nach dem Tipp neu zeichnen: ein ersetzter Link geht auf dem
          // iPhone nicht mehr auf
          function gemerkt() { if (merken) setTimeout(function () { angeschriebenSetzen(z, Date.now(), d.liste); if (box.isConnected) zeichnen(); }, 600); }
          var marke = FEHLT_ARTEN.filter(function (a) { return a[0] === z.art; })[0][2], text = fehltText(z), nr = nummern[z.slug];
          var tag = new Date(z.naechstes);
          box.appendChild(h("div", { class: "konto-zeile" }, [
            h("div", { class: "konto-kopf" }, [h("b", { text: z.name || z.slug }),
              h("span", { class: "merkzeichen" + (z.art === "push" ? "" : " warn"), text: marke })]),
            h("small", { text: "nächstes Spiel " + WT[tag.getDay()] + " " + tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })
              + (z.spiele > 1 ? " · " + z.spiele + " kommende" : "") + (z.einladung && z.einladung.email ? " · " + z.einladung.email : "") }),
            h("span", { class: "zweit-klein" }, z.art === "wartet"
              ? [h("button", { type: "button", class: "anfrage", text: "Zur Freischaltung", onclick: function () { kontoFilter = "wartet"; kontoSuche = ""; adminHinein("freischaltung"); } })]
              : kern.profil && z.slug === kern.profil.slug
              ? [h("a", { class: "textknopf", href: "#einstellungen/konto-push", text: "Das bist du: Push einschalten ›" })]
              // Verschickt wird nichts: WhatsApp oeffnet sich mit dem Text,
              // senden tut der Betreiber
              : [h("a", { class: "anfrage", target: "_blank", rel: "noopener", href: (nr ? nr.wa : "https://wa.me/") + "?text=" + encodeURIComponent(text),
                  onclick: gemerkt, text: nr ? "WhatsApp" : "WhatsApp, Kontakt wählen" }),
                 h("button", { type: "button", class: "textknopf", text: "Text kopieren", onclick: function () { kopieren(text, "Nachricht"); gemerkt(); } })]),
            am && z.art !== "wartet" ? h("span", { class: "fehlt-vermerk" }, [ikone("i-check"),
              h("span", { text: "angeschrieben am " + WT[new Date(am).getDay()] + " " + new Date(am).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) }),
              h("button", { type: "button", class: "textknopf", text: "doch nicht", "aria-label": "Vermerk löschen: " + (z.name || z.slug),
                onclick: function () { angeschriebenSetzen(z, 0, d.liste); zeichnen(); } })]) : null
          ].filter(Boolean)));
        });
        box.appendChild(h("p", { class: "meta", style: "margin:12px 0 0", text: "Aufgeführt ist, wer noch Spiele vor sich hat. Von den Geräten siehst du nur, ob es eines mit Push gibt." }));
      }
    }).catch(function (e) {
      leeren(box);
      box.appendChild(h("p", { class: "achtung", text: "Die Liste lässt sich gerade nicht laden: " + fehlerText(e) }));
    });
  }

  // [Kennung, Titel, Ikone, Zeichner, Recht (null = nur Betreiber), Unterzeile]
  function adminAbschnitte() {
    return [
      ["freischaltung", "Freischaltung", "i-check", adminRendern, "freischalten",
       "Neue Anmeldungen freigeben, Rechte vergeben, Einladungen"],
      ["funktionen", "Funktionen", "i-shield", funktionenRendern, "funktionen",
       "Welche Teile der App für alle an sind"],
      ["kollegen", "Kollegen", "i-users", kollegenRendern, null,
       "Konto, Rechte, Nummer, Anzeigename und Push eines Kollegen auf einer Seite"],
      ["vereine", "Vereine", "i-pin", vereineRendern, null,
       "Anschrift, Halle und Heimspiele eines Vereins auf einer Seite"],
      ["system", "System", "i-shield", systemRendern, null,
       "Läufe, Push, Datenbank, Speicher und Abo auf einer Seite"],
      ["fehlt", "Wer fehlt noch?", "i-users", fehltRendern, null,
       "Wer Spiele hat, aber kein Konto oder keinen Push"],
      ["ansehen", "Ansehen als", "i-auge", ansehenRendern, null,
       "Die App einmal mit den Augen eines Kollegen sehen"],
      ["spiel", "Spiel anlegen", "i-cal", spielAnlegenRendern, "spiele",
       "Spiele nachtragen, die auf esrw.de fehlen, und gemeldete Ausfälle"],
      ["korrekturen", "Korrekturen", "i-note", korrekturenRendern, "korrekturen",
       "Halle, Bully, Treffpunkt, Hinweis, Absage, Gespann"],
      ["nutzung", "Nutzung", "i-balken", nutzungRendern, null,
       "Was gebraucht wird und was weg kann, ohne Namen"],
      // Haengt Eintraege aller Kollegen um - kein delegierbares Recht.
      ["doppelt", "Doppelte Spiele", "i-cal", doppelteRendern, null,
       "Doppelt angelegte Ansetzungen und mögliche Verlegungen"],
      ["einsaetze", "Einsätze je Schiedsrichter", "i-balken", einsaetzeRendern, "archiv",
       "Wer wie oft gepfiffen hat, je Saison, zum fairen Verteilen"],
      // Ein Verweis, kein Bereich: die Liste steht in app.js (#spiele)
      ["spiele", "Kompletter Spielplan", "i-cal", "#spiele", "archiv",
       "Alle Spiele von ESRW und Verband, jede Saison"],
      // Zwei Bereiche hiessen "Hallen & Vereine" und "Vereine". Welcher
      // welcher ist, kann sich niemand merken - der zweite musste im Text
      // auf den ersten verweisen. Jetzt sagt der Name, was drin ist: der
      // eine ordnet Vereinsnamen einer Halle zu (damit die Pipeline die
      // Halle findet), der andere pflegt Anschriften fuer die Rechnung.
      ["hallen", "Hallen und Zuordnung", "i-pin", hallenPflegeRendern, "stammdaten",
       "Welcher Vereinsname zu welcher Halle gehört, und neue Hallen"],
      ["verband", "Abgleich mit dem Verband", "i-swap", verbandRendern, null,
       "Wo der Spielplan des Verbands eine andere Zeit oder Halle nennt"],
      ["adressen", "Vereinsanschriften", "i-note", vereinsAdressenRendern, "stammdaten",
       "Name und Anschrift für die Gebührenabrechnung"],
      ["telefon", "Telefonliste", "i-users", telefonlisteRendern, "stammdaten",
       "Handynummern der Kollegen"],
      ["namen", "Anzeigenamen", "i-users", namenPflegeRendern, "stammdaten",
       "Wie ein Kollege in der App heißt. esrw.de bleibt unberührt"],
      ["zeiten", "Spielzeiten", "i-clock", spielzeitenRendern, "stammdaten",
       "Spieldauer und Drittel je Liga"],
      ["staerken", "Antrittsstärken", "i-users", staerkenRendern, "stammdaten",
       "Wie viele Offizielle eine Liga braucht"],
      // Kein delegierbares Recht: eine falsche Zahl hier steht auf jeder
      // Rechnung an einen Verein.
      ["gebuehren", "Gebührensätze", "i-euro", gebuehrenRendern, null,
       "Sätze je Liga und Rolle, Zuschläge, Kilometersatz"],
      // Schreibt Gebuehrensaetze - deshalb wie diese nur der Betreiber
      ["saison", "Saisonwechsel", "i-cal", saisonRendern, null,
       "Neue Saison erkennen und Sätze, Spielzeiten, Stärken übernehmen"],
      // Version 1.70
      ["laeufe", "Läufe und Stand", "i-clock", laeufeRendern, null,
       "Was von selbst läuft: wann zuletzt, ob es klappt, wie viele Berichte fehlen"],
      ["push", "Push", "i-bell", pushLaufRendern, null,
       "Was der Workflow verschickt hat, und wie viele Geräte dranhängen"],
      ["speicher", "Speicher", "i-note", speicherRendern, null,
       "Platz in der Datenbank und die tägliche Sicherung"],
      ["datenbank", "Datenbank", "i-shield", datenbankRendern, null,
       "Schema-Stand und die wöchentliche Probe der Sicherung"],
      ["abo", "Abo", "i-euro", aboRendern, null,
       "Kosten und Grenzen des Supabase-Plans"],
      ["fehler", "App-Fehler", "i-bell", fehlerRendern, null,
       "Was bei Mitgliedern schiefging, mit Seite, Version und Gerät"],
      ["probleme", "Gemeldete Probleme", "i-chat", problemeRendern, null,
       "Was Mitglieder unter „Problem melden“ schicken, mit Bildschirmfoto"],
      ["abzeichen", "Abzeichen", "i-check", abzeichenRendern, "funktionen",
       "Welche Abzeichen es gibt, einzeln an- und ausschalten"],
      // Wirkt auf die Termine aller Kollegen - kein delegierbares Recht.
      ["betrieb", "Betrieb", "i-clock", betriebRendern, null,
       "Vorlauf, Termindauer und wie weit zurück gelesen wird"]
    ].filter(function (b) {
      // Zahlen je Kollege sind dessen Statistik: nur Betreiber und Obmann
      if (b[0] === "einsaetze") return kern.fremdeStatistik();
      if (b[0] === "nutzung") return nutzungSichtbar();
      if (b[0] === "spiele" && !(kern.ctx && kern.ctx.funktion && kern.ctx.funktion("gesamtplan"))) return false;
      return istAdminAn() || (b[4] && darf(b[4]));
    });
  }
  // Reihenfolge nach Haeufigkeit des Gebrauchs, nicht alphabetisch.
  // Seit 2.23 fuenf Gruppen: unter "System" standen neun Bereiche, von den
  // Meldungen der Mitglieder bis zum Abo.
  var ADMIN_GRUPPEN = [
    ["Mitglieder", "blau", ["freischaltung", "kollegen", "fehlt", "probleme", "ansehen", "telefon", "namen"]],
    ["Spiele", "orange", ["korrekturen", "spiel", "verband", "doppelt", "spiele", "einsaetze"]],
    ["Stammdaten", "gruen", ["vereine", "hallen", "adressen", "gebuehren", "zeiten", "staerken", "saison"]],
    ["App", "lila", ["funktionen", "nutzung", "abzeichen", "betrieb"]],
    ["System", "tuerkis", ["system", "fehler", "laeufe", "push", "datenbank", "speicher", "abo"]]
  ];
  // Im Kopf ist neben Pfeil und Knoepfen nur Platz fuer ein kurzes Wort
  var ADMIN_KOPF = { einsaetze: "Einsätze", hallen: "Hallen", verband: "Abgleich", adressen: "Anschriften",
    laeufe: "Läufe", probleme: "Probleme", fehlt: "Wer fehlt?", gebuehren: "Gebühren", staerken: "Stärken", saison: "Saison" };
  // Womit man sucht, wenn man den Namen des Bereichs nicht weiss
  var ADMIN_WORTE = { kollegen: "Telefon Handy Nummer Rechte Mitglied", vereine: "Adresse Rechnung Zuordnung", freischaltung: "Konto Konten E-Mail Rechte Obmann sperren löschen", korrekturen: "Uhrzeit Absage verlegt", spiel: "Turnier Lehrgang Ausfall",
    hallen: "Adresse Ort Hallenhinweis", adressen: "Adresse Rechnung Verein", telefon: "Handy Nummer", gebuehren: "Geld Vergütung Kilometer Satz", saison: "umbenannt Liga Verein",
    funktionen: "Beta freigeben Schalter", betrieb: "Treffpunkt Vorlauf Dauer", laeufe: "Workflow GitHub Spielbericht Sicherung", speicher: "Backup Sicherung Supabase", datenbank: "Schema SQL Supabase", fehler: "Absturz", push: "Mitteilung Benachrichtigung" };
  // Erklaerungen standen als Absatz ueber allem, was man tun will, und wer
  // den Bereich kennt, liest sie nie wieder (bis 2.22).
  function hilfe(absaetze) {
    return h("details", { class: "admin-hilfe" }, [h("summary", { text: "So funktioniert es" })].concat([].concat(absaetze).map(function (t) { return h("p", { class: "meta", text: t }); })));
  }
  var ADMIN_FUSS = "Freigeschaltete sehen Tauschbörse, Verfügbarkeiten, Hallen-Hinweise, Kontakte und Mitfahrten. "
    + "Admins können außerdem freischalten und weitere Admins ernennen. Das eigene Admin-Recht lässt sich hier "
    + "nicht entfernen, das geht nur per SQL im Supabase-Dashboard.";
  // Fassung 349: welche bekannte Halle meint ein Hallenhinweis ("das ist
  // der Eisschuppen in Lippstadt")? Gezaehlt werden die Namenswoerter der
  // Halle, die im Text stehen; nur ein eindeutiger Bester zaehlt, sonst
  // waehlt die Pflege selbst.
  function hallAusHinweis(text, namen) {
    // Aus der Liste gewaehlt (2.14): der Name steht woertlich da
    var genau = String(text || "").trim();
    if ((namen || []).indexOf(genau) >= 0) return genau;
    var tw = nameWoerter(text);
    if (!tw.length) return null;
    var punkte = {};
    (namen || []).forEach(function (n) {
      var p = nameWoerter(n).filter(function (w) {
        return w.length >= 4 && tw.some(function (t) { return t === w || (t.length >= 5 && w.indexOf(t) === 0) || (w.length >= 5 && t.indexOf(w) === 0); });
      }).length;
      if (p) punkte[n] = p;
    });
    var gut = Object.keys(punkte).sort(function (a, b) { return punkte[b] - punkte[a]; });
    if (!gut.length || (gut.length > 1 && punkte[gut[0]] === punkte[gut[1]])) return null;
    return gut[0];
  }
  // 2.15: die Uhrzeit aus einem Vorschlag, geschrieben von vorschlagSenden()
  function zeitAusHinweis(text) {
    var m = /Richtig: (\d{2})\.(\d{2})\.(\d{4}), (\d{2}):(\d{2}) Uhr/.exec(String(text || ""));
    return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]) : null;
  }
  // 2.16: was sich aendern wuerde, als "alt -> neu". Am selben Tag reicht die
  // Uhrzeit. null, wenn nichts Genaues vorgeschlagen ist.
  function vorschlagWechsel(x, s) {
    var nz = x.zeit && zeitAusHinweis(x.was), ad = s ? new Date(s.beginn) : null;
    if (nz) {
      var selber = ad && ad.toDateString() === nz.toDateString();
      return { was: "Bully", alt: !ad ? "" : selber ? uhr(ad) : datum(ad) + ", " + uhr(ad), neu: (selber ? "" : datum(nz) + ", ") + uhr(nz) + " Uhr", gleich: !!ad && ad.getTime() === nz.getTime() };
    }
    if (!x.falsch || !/^Richtig: /.test(x.ziel)) return null;
    var neu = x.ziel.slice(9), alt = s ? s.halle || "unbekannt" : "";
    return { was: "Halle", alt: alt, neu: neu, gleich: alt === neu };
  }
  // Schlagen mehrere dasselbe vor, steht es einmal da. liste ist nach Zeit
  // sortiert, die neueste Zeile fuehrt die Gruppe an.
  function vorschlaegeBuendeln(liste) {
    var je = {}, raus = [];
    (liste || []).forEach(function (m) {
      var mm = String(m.text || "").match(/^(?:Halle|Bully) für „(.+?)“: ([\s\S]*)$/);
      var ort = mm ? mm[1] : "", was = mm ? mm[2] : String(m.text || ""), falsch = !!mm && was.indexOf(kern ? kern.HALLE_FALSCH : "stimmt nicht") === 0;
      // Die Klammer nennt die Halle, die beim Absenden dastand - zaehlt nicht
      var ziel = falsch ? (was.split(/\. (?=Richtig)/)[1] || was) : was;
      var k = [m.geraet, falsch ? m.seite : ort, ziel.toLowerCase().replace(/\s+/g, " ").trim()].join("|");
      if (!je[k]) raus.push(je[k] = { m: m, ort: ort, was: was, ziel: ziel, falsch: falsch, zeit: m.geraet === "Zeithinweis", ids: [], slugs: [] });
      je[k].ids.push(m.id);
      var wer = m.slug || "Jemand"; if (je[k].slugs.indexOf(wer) < 0) je[k].slugs.push(wer);
    });
    return raus;
  }
  // Bei 120 Zeichen ist die Adresse gekappt und trifft kein Spiel mehr
  function kennungAus(x) { return (x.m.seite || "").length < 120 ? (String(x.m.seite || "").match(/^#spiel\/(.+)$/) || [])[1] || "" : ""; }
  function spielAus(x) {
    var k = kennungAus(x);
    return k ? ((kern.ctx.daten && kern.ctx.daten.spiele) || []).filter(function (s) { return kern.ctx.kennungVon(s) === k; })[0] : null;
  }
  function werSagt(x) {
    var n = x.slugs.map(function (sl) {
      var p = ((kern.ctx.daten && kern.ctx.daten.personen) || []).filter(function (y) { return y.slug === sl; })[0];
      return p ? anzeigeName(p.name, "") : sl;
    });
    return n.length > 3 ? n.slice(0, 2).join(", ") + " und " + (n.length - 2) + " weitere" : n.length > 1 ? n.slice(0, -1).join(", ") + " und " + n[n.length - 1] : n[0];
  }
  // 2.19: was "Erledigt" an einem Vorschlag aendert. Ohne DOM, im Test.
  //   { kennung, felder, was }  Korrektur an dem einen Spiel
  //   { verein, halle, was }    esrw.de nennt nur einen Ort, der noch keine Halle hat
  //   { fertig, was }           steht schon so da
  //   { fehlt }                 welche Halle, muss die Pflege waehlen
  //   null                      laesst sich keinem Spiel zuordnen
  // halle: von Hand gewaehlt, geht vor dem, was im Text steht.
  function vorschlagPlan(x, s, namen, luecke, halle) {
    var k = kennungAus(x);
    if (x.zeit) {
      var d = zeitAusHinweis(x.was);
      if (!d || !k) return null;
      var was = datum(d) + ", " + uhr(d) + " Uhr";
      if (s && new Date(s.beginn).getTime() === d.getTime()) return { fertig: true, was: was };
      // Der Treffpunkt rechnet sich aus dem Bully: ein frueher von Hand
      // gesetzter gehoerte zur alten Uhrzeit
      return { kennung: k, felder: { beginn: d.toISOString(), treffpunkt: null }, was: was };
    }
    if (!k && !(luecke && x.ort)) return null;
    halle = halle || hallAusHinweis(x.falsch ? x.was.split("Richtig: ")[1] || "" : x.was, namen);
    if (!halle) return { fehlt: true };
    if (s && s.halle === halle) return { fertig: true, was: halle };
    if (!x.falsch && luecke && x.ort) return { verein: x.ort, halle: halle, was: halle };
    return { kennung: k, felder: { halle: halle }, was: halle };
  }
  function abhaken(x, antwort) {
    var jetzt = new Date().toISOString();
    return speichern(kern.sb.from("rueckmeldungen").update(antwort ? { erledigt: jetzt, antwort: antwort, antwort_am: jetzt } : { erledigt: jetzt }).in("id", x.ids))
      .then(function (r) { if (r && r.error) throw r.error; });
  }
  // 2.16: inzwischen zurueckgezogen? Die Liste kann eine Weile offen stehen,
  // und uebernommen wuerde sonst etwas, das niemand mehr vorschlaegt.
  function nochOffen(x) {
    return speichern(kern.sb.from("rueckmeldungen").select("id").in("id", x.ids).is("erledigt", null)).then(function (r) {
      if (r && r.error) throw r.error;
      var da = ((r && r.data) || []).map(function (z) { return z.id; });
      if (!da.length) { var e = new Error("Der Vorschlag wurde zurückgezogen oder ist schon erledigt."); e.weg = true; throw e; }
      x.ids = da;
    });
  }
  // Erst aendern, dann abhaken: scheitert das Aendern, bleibt der Vorschlag
  // offen. eigen: ein Satz der Pflege, kommt hinter den festen Text.
  // nachtrag: schon abgehakt, aber nie eingetragen.
  function vorschlagUebernehmen(x, plan, eigen, nachtrag) {
    var von = kern.profil.name || kern.profil.slug;
    return (nachtrag ? Promise.resolve() : nochOffen(x)).then(function () {
      if (plan.verein) return speichern(kern.sb.from("vereine_extra").upsert({ verein: plan.verein, halle: plan.halle, von: von }, { onConflict: "verein" }));
      if (plan.felder) return speichern(kern.sb.from("spiel_korrekturen").upsert(Object.assign({ kennung: plan.kennung, von: von, geaendert: new Date().toISOString() }, plan.felder), { onConflict: "kennung" }));
    }).then(function (r) {
      if (r && r.error) throw r.error;
      return abhaken(x, (plan.verein ? "Danke! „" + plan.verein + "“ ist jetzt " + plan.halle + " zugeordnet." : kern.VORSCHLAG_JA + plan.was + " in der App.") + (eigen ? " " + eigen : ""));
    }).then(function () { return plan.fertig ? null : betreiberNeu(); });
  }
  // Steht am Vorschlag und sagt vor dem Tipp, was "Erledigt" eintraegt
  function vorschlagFeld(x, s, namen, luecke, knopf) {
    knopf = "„" + (knopf || "Erledigt") + "“";
    var satz = h("small", { class: "meta", role: "status" }), am = kern.ctx.amStueck, wahl = null;
    if (!x.zeit && vorschlagPlan(x, s, namen, luecke)) {
      wahl = h("select", { class: "mg-select", "aria-label": "Richtige Halle" }, [h("option", { value: "", text: "Halle wählen" })].concat(namen.map(function (n) { return h("option", { value: n, text: n }); })));
      wahl.value = hallAusHinweis(x.falsch ? x.was.split("Richtig: ")[1] || "" : x.was, namen) || "";
      wahl.addEventListener("change", zeigen);
    }
    function plan() { return wahl && !wahl.value ? { fehlt: true } : vorschlagPlan(x, s, namen, luecke, wahl ? wahl.value : null); }
    function zeigen() {
      var p = plan(), d = s && new Date(s.beginn);
      satz.textContent = !p ? "Lässt sich keinem Spiel zuordnen. " + knopf + " hakt nur ab."
        : p.fehlt ? (namen.length ? "Wähl die richtige Halle, dann trägt " + knopf + " sie ein." : "Die Hallenliste ist noch nicht geladen. Kurz warten oder die Seite neu öffnen.")
        : p.fertig ? am(p.was) + " steht schon so in der App."
        : p.verein ? knopf + " ordnet „" + p.verein + "“ dieser Halle zu, das gilt für alle Spiele dort."
        : knopf + " trägt ein: " + (x.zeit ? "Bully " + (d ? am(datum(d) + ", " + uhr(d) + " Uhr") + " → " : "") : s && s.halle ? am(s.halle) + " → " : "") + am(p.was) + ". Gilt nur für dieses Spiel.";
    }
    zeigen();
    var box = h("div", { class: "vorschlag-feld" }, [wahl, satz]); box._plan = plan;
    return box;
  }
  // 2.04: Abweichungen vom Verband, zusammengefasst je Heimverein und Halle.
  // verein: true heisst, der Verein ist falsch zugeordnet. Weicht nur ein
  // einzelnes Spiel ab (esrw.de nennt den Ort, Heimrecht getauscht, andere
  // Heimspiele stimmen), gehoert eine Korrektur an das Spiel.
  function hallenGruppen(stand, geprueft, heimVon) {
    var stimmt = {}, je = {};
    stand.gut.forEach(function (s) { stimmt[heimVon(s)] = 1; });
    stand.anders.forEach(function (x) {
      var heim = heimVon(x.spiel), merk = (heim + "|" + x.ort).slice(0, 120);
      if (geprueft[merk]) return;
      var k = merk + "|" + x.spiel.halle;
      var g = je[k] = je[k] || { heim: heim, merk: merk, halle: x.spiel.halle, ort: x.ort, hallen: x.hallen, spiele: [], quellen: [], verein: !stimmt[heim], wartet: true };
      g.spiele.push(x.spiel); g.quellen.push(x);
      if (x.getauscht || x.spiel.halle_quelle === "ort" || x.spiel.halle_quelle === "hand") g.verein = false;
      if (!x.wartet) g.wartet = false;
    });
    return Object.keys(je).map(function (k) { return je[k]; }).sort(function (a, b) { return a.wartet - b.wartet || b.spiele.length - a.spiele.length || (a.heim < b.heim ? -1 : 1); });
  }
  function verbandHolen(neu) {
    if (!istAdminAn() || !kern.ctx.hallenAbgleich) return Promise.resolve(null);
    return Promise.all([kern.ctx.hallenAbgleich(neu),
      speichern(kern.sb.from("namen_geprueft").select("art,name").in("art", ["halle", "zeit"]))]).then(function (r) {
      var geprueft = { halle: {}, zeit: {} }; ((r[1] && r[1].data) || []).forEach(function (z) { geprueft[z.art][z.name] = 1; });
      return { gruppen: hallenGruppen(r[0], geprueft.halle, luekenSchluessel), verglichen: r[0].gut.length + r[0].anders.length, unklar: r[0].unklar,
        zeiten: r[0].zeiten.filter(function (z) { return !geprueft.zeit[z.merk]; }), spiele: r[0].spiele };
    });
  }
  // Je Seite des Verbands ein Link, bei mehreren Ligen mit deren Namen
  function verbandLinks(liste) {
    var je = {}; liste.forEach(function (x) { if (x.link && !je[x.link]) je[x.link] = x.spiel.liga || ""; });
    var urls = Object.keys(je);
    return urls.map(function (u) { return h("a", { href: u, target: "_blank", rel: "noopener", text: "Beim Verband ansehen" + (urls.length > 1 && je[u] ? " (" + je[u] + ")" : "") + " ↗" }); });
  }
  // 2.05: eigene Seite, vorher stand der Vergleich ueber "Hallen und Zuordnung"
  function verbandRendern(box) {
    leeren(box); box.appendChild(h("h4", {}, [ikone("i-swap"), " Abgleich mit dem Verband"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 6px", text: "Vergleicht Zeiten und Hallen mit dem Spielplan des Verbands. Der wird viermal am Tag gelesen. Nur Admins sehen das." }));
    var platz = h("div", {}, [h("p", { class: "meta", text: "Vergleicht …" })]); box.appendChild(platz);
    verbandZeichnen(platz);
  }
  function verbandZeichnen(platz, neu) {
    var hallenNamen = Object.keys(kern.ctx.daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); });
    function zeile(text) { return h("small", { class: "meta", style: "display:block", text: text }); }
    function spielLink(s, text) { return h("a", { href: "#spiel/" + encodeURIComponent(kern.ctx.kennungVon(s)), text: text }); }
    function fertig(text) { return function (r) {
      if (r && r.error) { meldung(/art_check/.test(r.error.message || "") ? "Dafür fehlt schema.sql (v108)." : fehlerText(r.error), "warn"); return; }
      return betreiberNeu().then(function () { kurzMeldung(text, "gut"); verbandZeichnen(platz, true); });
    }; }
    function stimmtSo(art, name) { return h("button", { type: "button", class: "mg-neben", text: "Stimmt so", title: "Nicht mehr melden", onclick: function () {
      speichern(kern.sb.from("namen_geprueft").upsert({ art: art, name: name }, { onConflict: "art,name" })).then(fertig("Gemerkt ✓"));
    } }); }
    function wann(iso, offen) { var d = new Date(iso); return datum(d) + (offen ? ", Uhrzeit offen" : ", " + uhr(d) + " Uhr"); }
    return verbandHolen(neu).then(function (st) {
      if (!platz.isConnected || !st) return;
      leeren(platz);
      if (!st.spiele) { platz.appendChild(h("p", { class: "meta", text: "Vom Verband liegen gerade keine passenden Spiele vor." })); return; }
      platz.appendChild(h("p", { class: "listen-kopf", text: "Zeiten" + (st.zeiten.length ? " (" + st.zeiten.length + ")" : "") }));
      if (!st.zeiten.length) platz.appendChild(h("p", { class: "meta", text: "Alle kommenden Spiele haben dieselbe Zeit ✓" }));
      st.zeiten.forEach(function (z) {
        platz.appendChild(h("div", { class: "sperre abgleich" }, [
          h("span", {}, [h("b", { text: kern.ctx.amStueck(z.spiel.paarung || "") }), zeile("App: " + wann(z.spiel.beginn)),
            zeile("Verband: " + (z.art === "abgesagt" ? "abgesagt" : wann(z.beginn, z.offen))),
            h("span", { class: "abgleich-spiele" }, [spielLink(z.spiel, "Spiel öffnen")].concat(verbandLinks([z]))),
            zeile("Hat der Verband recht, das Spiel unter „Korrigieren“ ändern. Das Gespann bekommt dann Bescheid.")]),
          h("span", { class: "ort-zuordnen-zeile" }, [stimmtSo("zeit", z.merk)])]));
      });
      platz.appendChild(h("p", { class: "listen-kopf", text: "Hallen" + (st.gruppen.length ? " (" + st.gruppen.length + ")" : "") }));
      if (!st.gruppen.length) platz.appendChild(h("p", { class: "meta", text: st.verglichen ? st.verglichen + (st.verglichen === 1 ? " Spiel" : " Spiele") + " verglichen, alle Hallen stimmen ✓" : "Der Verband nennt gerade keine Halle, die sich vergleichen lässt." }));
      st.gruppen.forEach(function (g) {
        var wahl = h("select", { class: "mg-select", "aria-label": "Halle für " + g.heim }, [h("option", { value: "", text: "Halle wählen" })].concat(hallenNamen.map(function (n) { return h("option", { value: n, text: n }); })));
        if (g.hallen.length === 1) wahl.value = g.hallen[0];
        platz.appendChild(h("div", { class: "sperre abgleich" }, [
          h("span", {}, [h("b", { text: g.heim }), zeile("App: " + g.halle), zeile("Verband: " + g.ort),
            h("span", { class: "abgleich-spiele" }, g.spiele.slice(0, 6).map(function (s) { return spielLink(s, datum(new Date(s.beginn))); })
              .concat(g.spiele.length > 6 ? [h("small", { class: "meta", text: "und " + (g.spiele.length - 6) + " weitere" })] : []).concat(verbandLinks(g.quellen))),
            zeile(g.wartet ? (g.spiele.every(function (s) { return new Date(s.beginn) < new Date(); }) ? "Zugeordnet. Schon gespielte Spiele behalten ihre Halle." : "Zugeordnet, gilt ab dem nächsten Lauf.")
              : g.verein ? "Vermutlich ist der Verein falsch zugeordnet."
              : "Nur " + (g.spiele.length === 1 ? "dieses Spiel weicht" : "diese Spiele weichen") + " ab. Datum antippen und dort unter „Korrigieren“ ändern.")]),
          g.wartet ? null : h("span", { class: "ort-zuordnen-zeile" }, [g.verein ? wahl : null,
            g.verein ? h("button", { type: "button", class: "anfrage", text: "Zuordnen", onclick: function () {
              if (!wahl.value) { meldung("Erst eine Halle wählen.", "warn"); return; }
              speichern(kern.sb.from("vereine_extra").upsert({ verein: g.heim, halle: wahl.value, von: kern.profil.name || kern.profil.slug }, { onConflict: "verein" }))
                .then(fertig(g.heim + " → " + wahl.value + " ✓ Gilt ab dem nächsten Lauf."));
            } }) : null, stimmtSo("halle", g.merk)])
        ]));
      });
      if (st.unklar) platz.appendChild(h("p", { class: "meta", text: "Bei " + st.unklar + (st.unklar === 1 ? " Spiel" : " Spielen") + " kennt die App die Halle des Verbands nicht." }));
    }).catch(function () { if (platz.isConnected) { leeren(platz); platz.appendChild(h("p", { class: "meta", text: "Der Vergleich mit dem Verband ließ sich gerade nicht laden." })); } });
  }
  function hallenLuecken() {
    var offen = {};
    ((kern.ctx && kern.ctx.daten && kern.ctx.daten.spiele) || []).forEach(function (s) {
      if (s.halle_erkannt) return;
      var heim = luekenSchluessel(s);
      if (!heim) return;
      if (!offen[heim]) offen[heim] = { spiele: 0, vergangen: 0 };
      offen[heim].spiele++;
      if (s.vergangen) offen[heim].vergangen++;
    });
    return offen;
  }
  // Heimvereine im Spielplan, zu denen keine Anschrift hinterlegt ist.
  // Ohne die laesst sich keine Rechnung an den Verein schreiben.
  // Gezaehlt je Verein, nicht je Teamname - "Duesseldorfer EG U15" und
  // "Duesseldorfer EG" sind eine Anschrift, nicht zwei Luecken.
  // Fassung 340: dieselbe Vereinsliste wie die Seite "Vereinsanschriften"
  // (vereineAusDaten) - vorher zaehlte "Was ansteht" mit eigener Logik und
  // meldete Vereine, die dort mit Anschrift standen.
  function vereineOhneAnschrift(map) {
    var fehlt = {};
    vereineAusDaten().forEach(function (v) {
      var a = vereinAnschrift(map, v);
      if (!a || !a.strasse) fehlt[v] = 1;
    });
    return fehlt;
  }

  function zeigeAdmin() {
    var abschnitte = adminAbschnitte();
    if (!abschnitte.length) {
      kern.inhalt.appendChild(h("p", { class: "leer", text: "Für dich ist hier zurzeit nichts freigegeben." }));
      return;
    }
    // Ein gemerkter Bereich, den es nicht mehr gibt (Recht entzogen),
    // darf nicht in eine leere Seite fuehren.
    if (kern.adminBereich && !abschnitte.filter(function (b) { return b[0] === kern.adminBereich && typeof b[3] !== "string"; }).length) kern.adminBereich = null;
    if (kern.adminBereich) adminEinBereich(abschnitte);
    else adminStartseite(abschnitte);
  }

  // Seit 2.23 hat jeder Bereich seine Adresse. Vorher fuehrte die
  // Zurueck-Geste aus der Pflege hinaus statt zur Uebersicht, und wer danach
  // wieder "Admin" antippte, stand im alten Bereich.
  function adminHinein(kennung, nurOffene) {
    var ziel = "#mitglieder/admin/" + kennung;
    kern.adminTipp = { bereich: kennung, offen: !!nurOffene };
    if (location.hash === ziel) { kern.adminBereich = kennung; kern.adminWer = null; zeigeReiter("admin"); }
    else location.hash = ziel;
  }

  function adminZuletzt() { return String((kern.ctx.lesen && kern.ctx.lesen("adminbereich")) || "").split(",").filter(Boolean); }
  function adminEinBereich(abschnitte) {
    var k = kern.adminBereich, wer = AKTEN.indexOf(k) >= 0 ? kern.adminWer : null, teil = null;
    // Von der Hallenseite: die Liste, gesucht nach der Halle
    if (k === "vereine" && wer && wer.indexOf("halle:") === 0) { aktenStand.vereine = { q: wer.slice(6), f: "" }; wer = null; }
    // Die fuenf Teile von "System" behalten ihre Adressen: daran haengen der
    // Pflege-Push und "Was ansteht"
    if (SYSTEM_TEILE.indexOf(k) >= 0) { teil = k; k = "system"; }
    var b = abschnitte.filter(function (x) { return x[0] === k; })[0];
    if (kern.ctx.schreiben) kern.ctx.schreiben("adminbereich", [k].concat(adminZuletzt().filter(function (x) { return x !== k; })).slice(0, 3).join(","));
    kern.blattAllein("admin:" + k + (wer ? "/" + wer : ""), wer ? (k === "vereine" ? "Verein" : "Kollege") : ADMIN_KOPF[k] || b[1],
      function () { kern.ctx.seiteZurueck("mitglieder/admin" + (wer ? "/" + k : "")); });
    if (AKTEN.indexOf(k) >= 0 || k === "system") {
      var flach = h("div", { class: "admin-bereich admin-akten" }, [skelett(2)]);
      kern.inhalt.appendChild(flach);
      b[3](flach, wer || teil, abschnitte);
      if (wer) window.scrollTo(0, 0);
      return;
    }
    // admin-bereich: daran haengen die Tippflaechen (index.html, Fassung 282).
    var box = h("div", { class: "melde karte admin-bereich" }, [skelett(1)]);
    kern.inhalt.appendChild(box);
    b[3](box);
  }

  function adminStartseite(abschnitte) {
    // Recht entzogen oder Bereich unbekannt: die Adresse soll stimmen
    if (location.hash.indexOf("#mitglieder/admin/") === 0) try { history.replaceState(history.state, "", "#mitglieder/admin"); } catch (e) {}
    function hin(b) { if (typeof b[3] === "string") location.hash = b[3]; else adminHinein(b[0]); }
    var seite = h("div", { class: "admin-start" });
    kern.inhalt.appendChild(seite);
    var suche = h("input", { type: "search", class: "mg-suche", placeholder: "Suchen: Halle, Push, Gebühren", "aria-label": "Adminbereich durchsuchen", autocomplete: "off" });
    seite.appendChild(suche);

    var zuletzt = adminZuletzt().map(function (k) { return abschnitte.filter(function (x) { return x[0] === k; })[0]; }).filter(Boolean);
    if (zuletzt.length) seite.appendChild(h("div", { class: "datei-filter admin-zuletzt", role: "group", "aria-label": "Zuletzt geöffnet" }, zuletzt.map(function (b) {
      return h("button", { type: "button", class: "datei-chip", onclick: function () { hin(b); } }, [ikone(b[2]), " " + (ADMIN_KOPF[b[0]] || b[1])]);
    })));

    var lage = h("div", { class: "karte admin-lage" }, [
      h("h4", {}, [ikone("i-shield"), " Was ansteht"]),
      h("div", { class: "lade-flaeche" }, [skelett(1)])]);
    seite.appendChild(lage);
    adminLage(lage, abschnitte);

    var gruppen = ADMIN_GRUPPEN.map(function (g) {
      var drin = g[2].map(function (k) {
        return abschnitte.filter(function (x) { return x[0] === k; })[0];
      }).filter(Boolean);
      if (!drin.length) return null;
      var titel = h("p", { class: "falt-titel", text: g[0] });
      // Der Satz zum Bereich steht nur beim Suchen: 28 Saetze untereinander
      // machten die Seite viereinhalb Bildschirme lang
      var zeilen = drin.map(function (b) {
        var z = h("button", { type: "button", class: "falt-kopf", onclick: function () { hin(b); } }, [ikone(b[2]),
          h("b", { class: "mit-unter" }, [b[1], b[0] === "spiele" ? kern.ctx.betaMarke("gesamtplan") : null, h("small", { text: b[5] })])]);
        if (nebenbei(b[0], abschnitte)) z.classList.add("nur-suche");
        z._text = kern.ctx.ohneZeichen(b[1] + " " + b[5] + " " + g[0] + " " + (ADMIN_WORTE[b[0]] || ""));
        return z;
      });
      var karte = h("div", { class: "falt-gruppe admin-liste", "data-farbe": g[1] }, zeilen);
      seite.appendChild(titel); seite.appendChild(karte);
      return { titel: titel, karte: karte, zeilen: zeilen };
    }).filter(Boolean);
    var leer = h("p", { class: "leer versteckt", text: "Nichts gefunden." });
    seite.appendChild(leer);

    // Helfer: die Bereiche stehen schon oben, hier nur noch, was hinter
    // ihren Rechten steckt und was nicht
    if (!istAdminAn()) {
      var rechte = h("div", { class: "falt-inhalt" });
      seite.appendChild(h("div", { class: "falt-gruppe admin-rechte" }, [h("details", { class: "falt" }, [
        h("summary", { class: "falt-kopf" }, [h("b", { text: "Deine Freigaben" }),
          h("span", { class: "falt-wert", text: String(RECHTE.filter(function (r) { return darf(r[0]); }).length) })]), rechte])]));
      uebersichtRendern(rechte);
    }
    suche.addEventListener("input", function () {
      var q = kern.ctx.ohneZeichen(suche.value).trim(), treffer = 0;
      seite.classList.toggle("sucht", !!q);
      gruppen.forEach(function (g) {
        var n = 0;
        g.zeilen.forEach(function (z) { var ja = !q || z._text.indexOf(q) >= 0; z.classList.toggle("versteckt", !ja); if (ja) n++; });
        g.titel.classList.toggle("versteckt", !n); g.karte.classList.toggle("versteckt", !n); treffer += n;
      });
      leer.classList.toggle("versteckt", treffer > 0);
    });
  }

  // Was ansteht: eine Zeile je Posten, mit Zahl und Weg dorthin.
  //
  // Oben steht, was etwas braucht. Alles andere bleibt zum Aufklappen da:
  // eine verschwundene Zeile sagte nicht, ob nichts ansteht oder nichts
  // geladen wurde. Bis 2.22 stand beides gemischt, und die drei Aufgaben
  // gingen zwischen zwoelf Haken unter.
  //
  // Jede Zeile haengt am Recht ihres Bereichs: ein Helfer sieht nur, was
  // er auch abarbeiten darf.
  // stand.json aendert sich einmal in der Stunde, die Pflegeseite wird
  // oefter betreten und verlassen - einmal holen reicht.
  // ---- Version 2.24: eine Seite je Kollege, eine je Verein, eine fuer das System
  //
  // Konto, Nummer, Anzeigename und Push eines Kollegen standen in vier
  // Bereichen; wer jemandem helfen wollte, suchte ihn viermal. Die alten
  // Bereiche bleiben fuer alles, was man fuer viele auf einmal tut, stehen
  // fuer den Betreiber aber nur noch in der Suche und am Fuss der Listen.
  var AKTEN = ["kollegen", "vereine"], SYSTEM_TEILE = ["laeufe", "push", "datenbank", "speicher", "abo"];
  function nebenbei(k, abschnitte) {
    function da(x) { return abschnitte.some(function (b) { return b[0] === x; }); }
    if (SYSTEM_TEILE.indexOf(k) >= 0) return da("system");
    if (k === "telefon" || k === "namen") return da("kollegen");
    return k === "adressen" && da("vereine");
  }
  // Eine Zeile zum Aufklappen. bauen() laeuft erst beim Oeffnen.
  function aktenZeile(zeichen, titel, wert, bauen, offen, achtung) {
    var innen = h("div", { class: "falt-inhalt" }), fertig = false;
    var stand = h("span", { class: "falt-wert" + (achtung ? " achtung" : ""), text: wert || "" });
    var d = h("details", { class: "falt" }, [h("summary", { class: "falt-kopf" }, [ikone(zeichen), h("b", { text: titel }), stand]), innen]);
    function auf() { if (d.open && !fertig) { fertig = true; bauen(innen); } }
    d.addEventListener("toggle", auf);
    if (offen) { d.open = true; auf(); }
    d._stand = stand;
    return d;
  }
  function aktenLink(zeichen, titel, ziel, wert) {
    return h("a", { class: "falt-kopf", href: ziel }, [ikone(zeichen), h("b", { text: titel }), h("span", { class: "falt-wert", text: wert || "" })]);
  }
  function aktenFehler(box, e, neu) {
    leeren(box);
    box.appendChild(kern.ctx.leerZustand("Das lässt sich gerade nicht laden. " + fehlerText(e), { label: "Noch einmal versuchen", fn: neu }));
  }
  // Suchfeld, Filter und Liste. filter: [Schluessel, Name, Praedikat]
  var aktenStand = { kollegen: { q: "", f: "" }, vereine: { q: "", f: "" } };
  function aktenListe(box, art, zeilen, filter, platzhalter) {
    var st = aktenStand[art];
    var suche = h("input", { type: "search", class: "mg-suche", placeholder: platzhalter, "aria-label": platzhalter, value: st.q, autocomplete: "off" });
    var leiste = h("div", { class: "datei-filter", role: "group", "aria-label": "Filter" }), liste = h("div", { class: "falt-gruppe akten-liste" });
    var leer = h("p", { class: "leer", text: "Niemand gefunden." });
    if (art === "vereine") leer.textContent = "Kein Verein gefunden.";
    [suche, leiste, liste, leer].forEach(function (x) { box.appendChild(x); });
    function zeichnen() {
      var q = kern.ctx.ohneZeichen(st.q), f = filter.filter(function (x) { return x[0] === st.f; })[0];
      leeren(leiste);
      [["", "Alle", null]].concat(filter).forEach(function (x) {
        var n = x[2] ? zeilen.filter(x[2]).length : zeilen.length;
        if (x[2] && !n && st.f !== x[0]) return;
        leiste.appendChild(h("button", { type: "button", class: "datei-chip" + (st.f === x[0] ? " aktiv" : ""), "aria-pressed": st.f === x[0] ? "true" : "false",
          text: x[1] + " " + n, onclick: function () { st.f = x[0]; zeichnen(); } }));
      });
      leeren(liste);
      var da = zeilen.filter(function (z) { return (!f || f[2](z)) && (!q || z._text.indexOf(q) >= 0); });
      da.forEach(function (z) {
        liste.appendChild(h("a", { class: "falt-kopf", href: "#mitglieder/admin/" + art + "/" + encodeURIComponent(z.id) }, [
          h("b", { class: "mit-unter" }, [z.name, z.unter ? h("small", { text: z.unter }) : null]),
          h("span", { class: "falt-wert" + (z.achtung ? " achtung" : ""), text: z.wert || "" })]));
      });
      liste.classList.toggle("versteckt", !da.length); leer.classList.toggle("versteckt", !!da.length);
    }
    suche.addEventListener("input", function () { st.q = suche.value; zeichnen(); });
    zeichnen();
  }

  // ---- Kollegen
  // Jeder aus dem Plan und jedes Konto, auch eines ohne Namen. Ohne DOM,
  // steht im Abrechnungstest. geraete ist null, wenn die Datenbank es nicht sagt.
  function kollegenAkten(personen, profile, einladungen, geraete, nummern, alias, jetzt) {
    var konto = {}, ein = {}, liste = [], drin = {};
    (profile || []).forEach(function (p) { if (p.slug) konto[p.slug] = p; });
    (einladungen || []).forEach(function (e) { if (e.slug && !e.eingeloest_am) ein[e.slug] = e; });
    function push(p) { return !p || !geraete ? null : geraete[p.id] || 0; }
    (personen || []).forEach(function (x) {
      var k = konto[x.slug] || null, kommt = (x.spiele || []).filter(function (s) { return new Date(s.beginn).getTime() > jetzt; })
        .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
      if (k) drin[k.id] = 1;
      liste.push({ id: x.slug, slug: x.slug, name: x.name, person: x, konto: k, einladung: k ? null : ein[x.slug] || null, push: push(k),
        nummer: (nummern || {})[x.slug] || null, alias: (alias || {})[x.slug] || null, kommende: kommt.length, naechstes: kommt[0] ? kommt[0].beginn : null });
    });
    (profile || []).forEach(function (p) {
      if (drin[p.id]) return;
      liste.push({ id: p.slug || "konto:" + p.id, slug: p.slug || null, name: p.name || p.email || "Konto ohne Namen", person: null, konto: p, einladung: null, push: push(p),
        nummer: (p.slug && (nummern || {})[p.slug]) || null, alias: null, kommende: 0, naechstes: null });
    });
    return liste.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "de"); });
  }
  function akteWartet(z) { return !!z.konto && !z.konto.freigeschaltet && !z.konto.admin; }
  function akteFehlt(z) {
    return [!z.konto ? (z.einladung ? "eingeladen" : "kein Konto") : akteWartet(z) ? "wartet" : null,
      z.konto && !akteWartet(z) && z.push === 0 ? "kein Push" : null,
      z.nummer && z.nummer.telefon ? null : "keine Nummer"].filter(Boolean);
  }
  function kollegenHolen() {
    return Promise.all([
      speichern(kern.sb.from("profile").select("id,name,slug,email,freigeschaltet,admin,obmann,rechte,angelegt,geaendert").order("name")),
      speichern(kern.sb.from("einladungen").select("email,slug,name,freischalten,eingeloest_am,angelegt")),
      speichern(kern.sb.rpc("push_geraete_je_konto")), telefonbuchLaden(),
      speichern(kern.sb.from("namen_alias").select("*"))
    ]).then(function (r) {
      // Ohne Antwort stuende jeder als "kein Konto" da
      [0, 1].forEach(function (i) { if (!r[i] || r[i].error) throw (r[i] && r[i].error) || new Error("keine Antwort"); });
      if (r[3].fehler) throw r[3].fehler;
      var geraete = null, nummern = {}, alias = {};
      if (r[2] && !r[2].error) { geraete = {}; (r[2].data || []).forEach(function (g) { geraete[g.uid] = g.geraete; }); }
      telefonbuchZeilen(r[3]).forEach(function (z) { nummern[z.slug] = z; });
      ((r[4] && r[4].data) || []).forEach(function (a) { alias[a.slug] = a; });
      return { profile: r[0].data || [], aliasDa: !!(r[4] && !r[4].error),
        liste: kollegenAkten((kern.ctx.daten && kern.ctx.daten.personen) || [], r[0].data, r[1].data, geraete, nummern, alias, Date.now()) };
    });
  }
  function kollegenRendern(box, wer) {
    function neu() { kollegenRendern(box, wer); }
    kollegenHolen().then(function (d) {
      if (!box.isConnected) return;
      leeren(box);
      if (wer) { kollegeSeite(box, d, wer, neu); return; }
      d.liste.forEach(function (z) {
        var fehlt = akteFehlt(z);
        z.unter = fehlt.join(" · "); z.achtung = akteWartet(z);
        z.wert = z.konto && z.konto.admin ? "Admin" : z.konto && z.konto.obmann ? "Obmann" : "";
        z._text = kern.ctx.ohneZeichen(z.name + " " + ((z.konto && z.konto.email) || "") + " " + ((z.person && z.person.varianten) || []).join(" "));
      });
      aktenListe(box, "kollegen", d.liste, [["wartet", "Wartet", akteWartet],
        ["ohne", "Ohne Konto", function (z) { return !z.konto; }],
        ["push", "Ohne Push", function (z) { return !!z.konto && !akteWartet(z) && z.push === 0; }],
        ["nummer", "Ohne Nummer", function (z) { return !(z.nummer && z.nummer.telefon); }],
        ["rechte", "Mit Rechten", function (z) { return !!z.konto && !!(z.konto.admin || (z.konto.rechte || []).length); }]], "Name oder E-Mail suchen");
      box.appendChild(h("p", { class: "falt-titel", text: "Für viele auf einmal" }));
      box.appendChild(h("div", { class: "falt-gruppe" }, [
        aktenLink("i-check", "Konten und Einladungen", "#mitglieder/admin/freischaltung"),
        aktenLink("i-telefon", "Telefonliste einfügen", "#mitglieder/admin/telefon"),
        aktenLink("i-users", "Alle Anzeigenamen", "#mitglieder/admin/namen")]));
    }).catch(function (e) { if (box.isConnected) aktenFehler(box, e, neu); });
  }
  function kollegeSeite(box, d, wer, neu) {
    var z = d.liste.filter(function (x) { return x.id === wer; })[0];
    if (!z) { box.appendChild(kern.ctx.leerZustand("Diesen Kollegen gibt es hier nicht.", { label: "Alle Kollegen", fn: function () { adminHinein("kollegen"); } })); return; }
    var fehlt = akteFehlt(z), tag = z.naechstes && new Date(z.naechstes);
    box.appendChild(h("div", { class: "akten-kopf" }, [h("h3", { text: z.name }),
      h("p", { class: "meta", text: z.kommende ? z.kommende + (z.kommende === 1 ? " kommendes Spiel" : " kommende Spiele") + ", das nächste am " + WT[tag.getDay()] + " "
        + tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : z.person ? "Zurzeit keine kommenden Spiele" : "Steht in keiner Einteilung" })]));
    var K = kontoHelfer(neu); d.profile.forEach(function (p) { if (p.slug) K.vergeben[p.slug] = p.id; });
    var p = z.konto, wartet = akteWartet(z), rechte = p ? (p.rechte || []).length : 0;
    var gruppe = h("div", { class: "falt-gruppe" });
    box.appendChild(gruppe);
    gruppe.appendChild(aktenZeile("i-check", "Konto", !p ? fehlt[0] : p.admin ? "Admin" : wartet ? "wartet" : p.obmann ? "Obmann" : rechte ? rechte + (rechte === 1 ? " Recht" : " Rechte") : "freigeschaltet", function (innen) {
      if (p) { innen.appendChild(p.admin ? K.admin(p) : wartet ? K.wartend(p) : K.dabei(p)); return; }
      innen.appendChild(h("p", { class: "meta", text: z.einladung ? "Eingeladen" + (z.einladung.angelegt ? " " + seitText(z.einladung.angelegt) : "") + ", noch nicht registriert."
        : "Noch nicht registriert. Mit einer Einladung ist der Kollege sofort dabei." }));
      innen.appendChild(h("button", { type: "button", class: "mg-neben", text: z.einladung ? "Zu den Einladungen" : "Einladung vorbereiten", onclick: function () { adminHinein("freischaltung"); } }));
    }, wartet, wartet));
    if (p && !wartet) gruppe.appendChild(aktenZeile("i-bell", "Push", z.push === null ? "unbekannt" : z.push ? z.push + (z.push === 1 ? " Gerät" : " Geräte") : "aus", function (innen) {
      innen.appendChild(h("p", { class: "meta", text: z.push ? "Bekommt Änderungen aufs Handy. Mehr als die Zahl der Geräte ist hier nicht zu sehen."
        : z.push === 0 ? "Kein Gerät angemeldet. Einschalten kann es nur der Kollege selbst: Einstellungen → Mitteilungen." : "Die Datenbank sagt es gerade nicht." }));
    }));
    if (z.slug && z.person) {
      var n = z.nummer;
      gruppe.appendChild(aktenZeile("i-telefon", "Nummer", n && n.telefon ? (n.eigen ? "selbst freigegeben" : "vom Betreiber") : "fehlt", function (innen) { nummerFeld(innen, z, neu); }));
      if (d.aliasDa) gruppe.appendChild(aktenZeile("i-note", "Anzeigename", z.alias ? "geändert" : "wie auf esrw.de", function (innen) { innen.appendChild(namenZeile(z.person, z.alias, neu)); }));
      gruppe.appendChild(aktenLink("i-cal", "Einteilungen", "#" + z.slug, z.kommende ? String(z.kommende) : ""));
      if (kern.fremdeStatistik()) gruppe.appendChild(aktenLink("i-balken", "Statistik", "#statistik/" + encodeURIComponent(z.slug)));
    }
  }
  function nummerFeld(innen, z, neu) {
    var n = z.nummer || {};
    if (n.telefon) innen.appendChild(telefonZeile(n));
    if (n.eigen) innen.appendChild(h("p", { class: "meta", text: "Diese Angaben hat der Kollege selbst freigegeben, sie gehen vor. Was du hier einträgst, gilt erst, wenn er sie zurücknimmt." }));
    var nr = h("input", { type: "tel", placeholder: "Nummer", "aria-label": "Nummer", value: n.inListe ? (n.eigen ? n.betreiber || "" : n.telefon || "") : "" });
    var adr = h("input", { type: "text", placeholder: "Anschrift (freiwillig)", "aria-label": "Anschrift", maxlength: "120", value: n.inListe && !n.eigen ? n.anschrift || "" : "" });
    innen.appendChild(h("div", { class: "mg-form", "data-wache": "Nummer" }, [nr, n.eigen ? null : adr,
      h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        if (!nr.value.trim() && !adr.value.trim()) { meldung("Nummer oder Anschrift eintragen.", "warn"); return; }
        var zeile = { slug: z.slug, name: z.name, telefon: nr.value.trim(), von: kern.profil.name || kern.profil.slug };
        // Bei eigenen Angaben ist die hinterlegte Anschrift hier nicht zu sehen, also auch nicht zu aendern
        if (!n.eigen) zeile.anschrift = adr.value.trim() || null;
        speichern(kern.sb.from("telefonliste").upsert(zeile, { onConflict: "slug" })).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
          cache.geladen.telefon = 0; kern.ctx.wacheFrei(); kurzMeldung("Gespeichert ✓", "gut"); neu();
        });
      } }),
      n.inListe ? h("button", { type: "button", class: "textknopf", style: "color:var(--rot)", text: "Aus der Liste löschen", onclick: function weiter() {
        if (!gefragt(weiter, this, arguments)("Nummer von " + z.name + " aus der Betreiberliste löschen?")) return;
        speichern(kern.sb.from("telefonliste").delete().eq("slug", z.slug)).then(function (r) { if (!ging(r)) return; cache.geladen.telefon = 0; kern.ctx.wacheFrei(); neu(); });
      } }) : null]));
  }

  // ---- Vereine
  // Die Mannschaften eines Vereins mit der Halle ihrer Heimspiele. Der
  // Schluessel ist der, unter dem auch "Hallen und Zuordnung" speichert.
  // Es zaehlen die kommenden Spiele: ein gespieltes behaelt seine Halle auch
  // nach einer neuen Zuordnung. gesetzt: was von Hand hinterlegt ist.
  function vereinTeams(spiele, v, gesetzt, jetzt) {
    var teams = {};
    (spiele || []).forEach(function (s) {
      if (vereinKanon(String(s.paarung || "").split(/\s+[-–]\s+/)[0]) !== v) return;
      var k = luekenSchluessel(s); if (!k) return;
      var t = teams[k] = teams[k] || { name: k, spiele: [], hallen: {} };
      t.spiele.push(s);
    });
    return Object.keys(teams).sort(function (a, b) { return a.localeCompare(b, "de"); }).map(function (k) {
      var t = teams[k], kommt = t.spiele.filter(function (s) { return new Date(s.beginn).getTime() > jetzt; });
      t.gesetzt = (gesetzt || {})[k] || null;
      (kommt.length ? kommt : t.spiele).forEach(function (s) { if (s.halle) t.hallen[s.halle] = (t.hallen[s.halle] || 0) + 1; });
      if (!kommt.length && t.gesetzt) { t.hallen = {}; t.hallen[t.gesetzt] = 0; }
      t.halle = Object.keys(t.hallen).sort(function (a, b) { return t.hallen[b] - t.hallen[a]; })[0] || null;
      return t;
    });
  }
  function vereineRendern(box, wer) {
    function neu() { kern.vereinAdressen = null; vereineRendern(box, wer); }
    Promise.all([vereinAdressenLaden(), speichern(kern.sb.from("vereine_extra").select("verein,halle"))]).then(function (r) {
      if (!box.isConnected) return;
      if (!r[1] || r[1].error) throw (r[1] && r[1].error) || new Error("keine Antwort");
      leeren(box);
      var map = r[0], spiele = (kern.ctx.daten && kern.ctx.daten.spiele) || [], vl = vereinsListe(map), gesetzt = {};
      (r[1].data || []).forEach(function (x) { gesetzt[x.verein] = x.halle; });
      if (wer) { vereinSeite(box, wer, vl, map, spiele, gesetzt, neu); return; }
      var zeilen = vl.liste.map(function (v) {
        var a = vl.adr(v), hallen = {}; vereinTeams(spiele, v, gesetzt, Date.now()).forEach(function (t) { Object.keys(t.hallen).forEach(function (x) { hallen[x] = 1; }); });
        var hl = Object.keys(hallen);
        return { id: v, name: a.name || v, anschrift: !!a.strasse, offen: !!a.strasse && !a.verifiziert, halle: hl.length, imPlan: !!vl.imPlan[v],
          unter: hl.length === 1 ? hl[0] : hl.length ? hl.length + " Hallen" : vl.imPlan[v] ? "Halle unbekannt" : "nicht im Spielplan",
          wert: !a.strasse ? "ohne Anschrift" : a.verifiziert ? "" : "zu prüfen", achtung: !a.strasse,
          _text: kern.ctx.ohneZeichen(v + " " + (a.name || "") + " " + (a.plz_ort || "") + " " + hl.join(" ")) };
      });
      aktenListe(box, "vereine", zeilen, [["ohne", "Ohne Anschrift", function (z) { return !z.anschrift; }],
        ["offen", "Zu prüfen", function (z) { return z.offen; }],
        ["halle", "Halle unbekannt", function (z) { return z.imPlan && !z.halle; }]], "Verein, Ort oder Halle suchen");
      box.appendChild(h("p", { class: "falt-titel", text: "Für viele auf einmal" }));
      box.appendChild(h("div", { class: "falt-gruppe" }, [
        aktenLink("i-note", "Vereine anlegen und einlesen", "#mitglieder/admin/adressen"),
        aktenLink("i-pin", "Hallen und Zuordnung", "#mitglieder/admin/hallen")]));
    }).catch(function (e) { if (box.isConnected) aktenFehler(box, e, neu); });
  }
  // Wer im Plan steht und keine Anschrift hat, ab v der Reihe nach, am Ende von vorn
  function offeneVereine(vl, v) {
    var i = vl.liste.indexOf(v);
    return vl.liste.slice(i + 1).concat(vl.liste.slice(0, Math.max(0, i))).filter(function (x) { return vl.imPlan[x] && !vl.adr(x).strasse; });
  }
  function vereinSeite(box, v, vl, map, spiele, gesetzt, neu) {
    if (vl.liste.indexOf(v) < 0) { box.appendChild(kern.ctx.leerZustand("Diesen Verein gibt es hier nicht.", { label: "Alle Vereine", fn: function () { adminHinein("vereine"); } })); return; }
    var a = vl.adr(v), jetzt = Date.now(), teams = vereinTeams(spiele, v, gesetzt, jetzt);
    var kommt = []; teams.forEach(function (t) { t.spiele.forEach(function (s) { if (new Date(s.beginn).getTime() > jetzt) kommt.push(s); }); });
    kommt.sort(function (x, y) { return x.beginn < y.beginn ? -1 : 1; });
    box.appendChild(h("div", { class: "akten-kopf" }, [h("h3", { text: a.name || v }),
      h("p", { class: "meta", text: kommt.length ? kommt.length + (kommt.length === 1 ? " kommendes Heimspiel" : " kommende Heimspiele") : "Zurzeit keine kommenden Heimspiele" })]));
    var gruppe = h("div", { class: "falt-gruppe" });
    box.appendChild(gruppe);
    var offen = offeneVereine(vl, v);
    // replace statt push: der Pfeil soll zur Liste, nicht durch zwanzig Vereine zurueck
    var seite = { weiter: offen[0] || null, offen: offen.length, weg: function (n) {
      kern.vereinAdressen = null; location.replace("#mitglieder/admin/vereine" + (n ? "/" + encodeURIComponent(n) : "")); } };
    gruppe.appendChild(aktenZeile("i-note", "Anschrift", !a.strasse ? "fehlt" : a.verifiziert ? "geprüft" : "zu prüfen", function (innen) {
      var e = vereinEintrag(v, a, !!vl.imPlan[v], !!map[v], neu, seite);
      // Der Kopf des Eintrags steht schon darueber, hier nur das Formular
      if (a.strasse) innen.appendChild(h("p", { class: "meta", text: a.strasse + ", " + (a.plz_ort || "") + (a.von && !a.verifiziert ? " · von " + a.von : "") }));
      var form = e.querySelector(".mg-form"); form.setAttribute("data-wache", "Anschrift"); innen.appendChild(form);
    }, !a.strasse, !a.strasse));
    var hallen = []; teams.forEach(function (t) { Object.keys(t.hallen).forEach(function (x) { if (hallen.indexOf(x) < 0) hallen.push(x); }); });
    if (teams.length) gruppe.appendChild(aktenZeile("i-pin", hallen.length > 1 ? "Hallen" : "Halle", hallen.length === 1 ? hallen[0] : hallen.length ? String(hallen.length) : "unbekannt", function (innen) {
      teams.forEach(function (t) { innen.appendChild(teamHalle(t, neu)); });
    }, !hallen.length, !hallen.length));
    if (kommt.length) gruppe.appendChild(aktenZeile("i-cal", "Kommende Heimspiele", String(kommt.length), function (innen) {
      kommt.slice(0, 12).forEach(function (s) {
        var d = new Date(s.beginn);
        innen.appendChild(h("a", { class: "zeile-link", href: "#spiel/" + encodeURIComponent(kern.ctx.kennungVon ? kern.ctx.kennungVon(s) : s.kennung) },
          [h("span", {}, [kern.ctx.amStueck(datum(d) + ", " + uhr(d) + " Uhr"), h("small", { class: "meta", style: "display:block", text: kern.ctx.amStueck(s.paarung) })])]));
      });
      if (kommt.length > 12) innen.appendChild(h("p", { class: "meta", text: "und " + (kommt.length - 12) + " weitere" }));
    }));
  }
  function teamHalle(t, neu) {
    var wahl = h("select", { class: "mg-select", "aria-label": "Halle für " + t.name }, [h("option", { value: "", text: "Halle wählen" })]
      .concat(Object.keys(kern.ctx.daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); }).map(function (n) { return h("option", { value: n, text: n }); })));
    wahl.value = t.halle || "";
    var knopf = h("button", { type: "button", class: "anfrage", text: "Für alle Heimspiele setzen", style: "display:none", onclick: function () {
      var halle = wahl.value, l = kern.ctx.heimspieleBetroffen(t.name, halle);
      kern.ctx.nachfrage({ titel: "Alle Heimspiele umstellen?", art: "normal", ja: "Umstellen",
        text: "„" + t.name + "“ spielt dann in " + halle + ". " + (l.length ? "Das trifft " + (l.length === 1 ? "ein kommendes Spiel:" : l.length + " kommende Spiele:") : "Zurzeit trifft das kein kommendes Spiel, es gilt für die nächsten."),
        liste: l.map(function (s) { var d = new Date(s.beginn); return datum(d) + ", " + uhr(d) + " Uhr: " + s.paarung; }) }).then(function (ok) {
        if (!ok) return;
        knopf.disabled = true;
        return speichern(kern.sb.from("vereine_extra").upsert({ verein: t.name, halle: halle, von: kern.profil.name || kern.profil.slug }, { onConflict: "verein" })).then(function (r) {
          if (!ging(r)) { knopf.disabled = false; return; }
          return betreiberNeu().then(function () { kern.ctx.wacheFrei(); kurzMeldung(t.name + " → " + halle + " ✓ Im Kalender beim nächsten Lauf.", "gut"); neu(); });
        });
      });
    } });
    wahl.addEventListener("change", function () { knopf.style.display = wahl.value && wahl.value !== t.halle ? "" : "none"; });
    return h("div", { class: "team-halle", "data-wache": "Halle" }, [h("b", { text: t.name }),
      h("small", { class: "meta", text: Object.keys(t.hallen).sort(function (a, b) { return t.hallen[b] - t.hallen[a]; }).map(function (x) { return x + (t.hallen[x] ? " (" + t.hallen[x] + ")" : ""); }).join(", ").concat(t.gesetzt ? " · hinterlegt: " + t.gesetzt : "") || "keine Halle erkannt" }), wahl, knopf]);
  }

  // ---- System: fuenf Bereiche, die man zusammen ansieht, wenn etwas klemmt
  function systemRendern(box, offen, abschnitte) {
    leeren(box);
    var gruppe = h("div", { class: "falt-gruppe" }), zeilen = {};
    SYSTEM_TEILE.forEach(function (k) {
      var b = abschnitte.filter(function (x) { return x[0] === k; })[0]; if (!b) return;
      zeilen[k] = aktenZeile(b[2], b[1], "", function (innen) {
        var m = h("div", { class: "melde" }, [skelett(1)]); innen.appendChild(m); b[3](m);
      }, offen === k);
      gruppe.appendChild(zeilen[k]);
    });
    box.appendChild(gruppe);
    function stand(k, text, achtung) { if (zeilen[k]) { zeilen[k]._stand.textContent = text; zeilen[k]._stand.classList.toggle("achtung", !!achtung); } }
    laeufeLaden().then(function (l) {
      var n = l.zeilen.filter(function (x) { return x.art === "offen"; }).length;
      stand("laeufe", n ? n + (n === 1 ? " steht aus" : " stehen aus") : "in Ordnung", n);
    }).catch(function () { stand("laeufe", "keine Auskunft"); });
    schemaStandLaden(true).then(function (st) {
      var bf = datenbankBefund(st, SCHEMA_SOLL, Object.keys(spaltenLuecken).length);
      if (bf) stand("datenbank", bf.offen ? "Schema einspielen" : "v" + SCHEMA_SOLL, bf.offen); else stand("datenbank", "keine Auskunft");
    }).catch(function () { stand("datenbank", "keine Auskunft"); });
  }

  var adminStand = null;
  function adminStandHolen() {
    if (adminStand) return Promise.resolve(adminStand);
    if (!kern.ctx || !kern.ctx.hole) return Promise.resolve(null);
    return kern.ctx.hole("stand.json").then(function (s) { adminStand = s; return s; },
                                       function () { return null; });
  }
  function adminLage(karte, abschnitte) {
    function offenFuer(recht) { return istAdminAn() || (recht && darf(recht)); }
    function frage(recht, aufruf) { return offenFuer(recht) ? speichern(aufruf) : Promise.resolve(null); }
    Promise.all([
      frage("freischalten", kern.sb.from("profile").select("id,freigeschaltet,admin")),
      frage("spiele", kern.alleSeiten(function () { return kern.sb.from("spiel_meldungen").select("kennung").order("id"); })),
      frage("korrekturen", kern.alleSeiten(function () { return kern.sb.from("spiel_korrekturen").select("kennung,geloescht").order("kennung"); })),
      // Fassung 340: ueber vereinAdressenLaden(), nicht die nackte Tabelle -
      // erst damit sind die Aliase aus vereine-vorschlag.json da. Ohne sie
      // zaehlte "Was ansteht" Vereine als ohne Anschrift, die unter
      // "Vereinsanschriften" laengst eine hatten (anderer Name im Plan).
      offenFuer("stammdaten") ? (function () { kern.vereinAdressen = null; return vereinAdressenLaden(); })() : Promise.resolve(null),
      adminStandHolen(),
      // Mit in die Zaehlung: bis Fassung 281 kam die Zeile nachgeladen
      // und fehlte in "x von y".
      istAdminAn() ? verdachtLaden() : Promise.resolve(null),
      istAdminAn() ? speichern(kern.sb.from("app_fehler").select("meldung").limit(500)) : Promise.resolve(null),
      istAdminAn() ? speichern(kern.sb.from("rueckmeldungen").select("id").is("erledigt", null)) : Promise.resolve(null),
      istAdminAn() ? speichern(kern.sb.from("saisons").select("saison,erstes_spiel,vorbereitet").not("erstes_spiel", "is", null)
        .order("saison", { ascending: false }).limit(1)) : Promise.resolve(null),
      istAdminAn() ? schemaStandLaden(true) : Promise.resolve(null),
      istAdminAn() ? probeLaeufeLaden(3) : Promise.resolve(null),
      istAdminAn() ? fehltLaden().catch(function () { return null; }) : Promise.resolve(null),
      namenOffen("liga"), namenOffen("verein"),
      istAdminAn() ? laeufeLaden().catch(function () { return null; }) : Promise.resolve(null),
      verbandHolen().catch(function () { return null; })
    ]).then(function (r) {
      if (!karte.isConnected) return;
      var profile = (r[0] && r[0].data) || null;
      var meldungen = (r[1] && r[1].data) || null;
      var korrekturen = (r[2] && r[2].data) || null;
      var adressen = r[3] || null;
      var stand = r[4];
      var verdacht = r[5];

      var liste = h("div", { class: "lage-liste" }), ruhig = h("div", { class: "lage-liste falt-inhalt" });
      var offeneZeilen = 0, alleZeilen = 0;

      // Eine Zeile ist entweder eine Aufgabe oder eine Auskunft.
      //
      // Gezaehlt werden Zeilen, nicht Einzelposten: die Summe aller
      // Zahlen addierte 36 Vereine ohne Anschrift zu 2 wartenden Konten
      // und ergab "41 Posten" - eine Zahl, die nichts bedeutet und
      // erschreckt.
      //
      // "art" ist "auskunft" (ruhig, zaehlt nicht) oder nichts (Aufgabe).
      // Hinterlegte Korrekturen sind eine Auskunft: dass es sie gibt, ist
      // der Normalzustand und keine Mahnung.
      //
      // Der Titel nennt den Gegenstand, die Unterzeile den Stand - auch
      // wenn etwas offen ist. Ein Titel in der Mahnform ("Hallen nicht
      // erkannt") liest sich schief, sobald der Haken daneben steht.
      function zeile(zahl, titel, stand, ziel, art) {
        // Nur zeigen, was der Betreffende auch oeffnen kann - sonst steht
        // da eine Zahl ohne Weg.
        if (ziel && !abschnitte.filter(function (x) { return x[0] === ziel; }).length) return;
        var aufgabe = art !== "auskunft" && zahl > 0;
        if (art !== "auskunft") { alleZeilen++; if (aufgabe) offeneZeilen++; }
        var z = h("button", { type: "button", class: "reihe-knopf lage-zeile" + (aufgabe ? " offen" : ""),
          onclick: ziel ? function () { adminHinein(ziel, aufgabe); } : null }, [
          h("span", { class: "lage-zahl", text: zahl > 0 ? String(zahl) : "✓" }),
          h("span", {}, [h("b", { text: titel }), h("small", { text: stand })]),
          ziel ? h("span", { class: "pfeil", text: "›" }) : null]);
        if (!ziel) z.disabled = true;
        (aufgabe ? liste : ruhig).appendChild(z);
      }

      if (profile) {
        var wartend = profile.filter(function (p) { return !p.freigeschaltet && !p.admin; }).length;
        zeile(wartend, "Freischaltung",
          wartend ? (wartend === 1 ? "ein Konto wartet" : wartend + " Konten warten")
                  : "niemand wartet", "freischaltung");
      }

      // Auskunft, keine Aufgabe: ob jemand die App nutzt, entscheidet er
      // selbst. Eine rote Zahl stuende hier fuer immer.
      var fl = r[11] && r[11].liste;
      if (fl && fl.length) {
        var flN = fl.filter(function (z) { return z.art; }).length;
        var flV = angeschriebenAn() ? angeschriebenLesen() : {};
        var flA = fl.filter(function (z) { return z.art && z.art !== "wartet" && angeschriebenAm(flV, z); }).length;
        zeile(flN, "Wer fehlt noch?", flN ? fehltSatz(fl) + (flA ? " · " + flA + " angeschrieben" : "") : "alle mit kommenden Spielen sind erreichbar", "fehlt", "auskunft");
      }

      if (meldungen) {
        // Abgearbeitet heisst: zu der Kennung steht eine Korrektur mit
        // "geloescht" - dann ist das Spiel aus der App raus.
        var raus = {};
        (korrekturen || []).forEach(function (k) { if (k.geloescht) raus[k.kennung] = 1; });
        var offeneM = meldungen.filter(function (m) { return !raus[m.kennung]; }).length;
        zeile(offeneM, "Gemeldete Ausfälle",
          offeneM ? "noch nicht entschieden" : "keine offenen Meldungen", "spiel");
      }

      // Doppelte und was die Pipeline nicht entscheiden konnte - eine
      // Seite, also eine Zeile. Bleibt es liegen, haengen Kilometer und
      // Verguetung an der falschen Ansetzung.
      if (verdacht) {
        var vz = verdacht.gruppen.length + verdacht.zweifel.length;
        zeile(vz, "Doppelte Spiele",
          vz ? (vz === 1 ? "ein Fall zum Entscheiden" : vz + " Fälle zum Entscheiden") : "nichts doppelt", "doppelt");
      }

      if (offenFuer("stammdaten")) {
        var luecken = hallenLuecken();
        var schluessel = Object.keys(luecken);
        var vergangen = schluessel.filter(function (k) { return luecken[k].vergangen; }).length;
        zeile(schluessel.length, "Hallen ohne Zuordnung",
          !schluessel.length ? "alle Hallen im Spielplan erkannt"
            : vergangen ? "bei " + vergangen + " fehlen schon km in einer Abrechnung"
            : "ohne Halle fehlen Adresse und km", "hallen");
      }
      // Ohne verglichene Spiele keine Zeile: ein Haken hiesse sonst "stimmt"
      if (r[15] && r[15].spiele) {
        var az = r[15].zeiten.length;
        zeile(az, "Zeiten laut Verband", az ? "der Verband nennt eine andere Zeit oder sagt ab" : "alle kommenden Spiele stimmen", "verband");
      }
      if (r[15] && r[15].verglichen) {
        var ab = r[15].gruppen.filter(function (g) { return !g.wartet; }).length;
        zeile(ab, "Hallen laut Verband", ab ? "der Verband nennt eine andere Halle" : r[15].verglichen + " Spiele verglichen, alle stimmen", "verband");
      }

      if (adressen) {
        var ohneA = Object.keys(vereineOhneAnschrift(adressen)).length;
        zeile(ohneA, "Vereine ohne Anschrift",
          ohneA ? "an die lässt sich keine Rechnung schreiben"
                : "jeder Verein im Spielplan hat eine", "adressen");
      }


      // Auskunft, keine Aufgabe - eine hinterlegte Korrektur soll ja so
      // bleiben, bis der Betreiber sie zuruecknimmt.
      var appFehler = r[6] && !r[6].error ? (r[6].data || []) : null;
      if (appFehler) {
        var fArten = {}; appFehler.forEach(function (z) { fArten[z.meldung] = 1; });
        var fn = Object.keys(fArten).length;
        // Die App meldet sie selbst - "von Mitgliedern" las sich wie
        // "Problem melden" (Fassung 339)
        zeile(fn, "App-Fehler", fn ? (fn === 1 ? "eine Fehlerart" : fn + " Fehlerarten") + " aufgezeichnet" : "nichts aufgezeichnet", "fehler");
      }
      var probleme = r[7] && !r[7].error ? (r[7].data || []) : null;
      // Fassung 339: neueste Saison mit Spielen, noch nicht vorbereitet
      var saisonZ = r[8] && !r[8].error ? (r[8].data || [])[0] : null;
      if (saisonZ) zeile(saisonZ.vorbereitet ? 0 : 1, "Saison " + saisonZ.saison,
        saisonZ.vorbereitet ? "vorbereitet" : "hat angefangen, Sätze und Spielzeiten übernehmen", "saison");
      // 1.60: nur, wenn etwas zu entscheiden ist - im Alltag ist hier nichts
      [[r[12], "Neue Liga", "Neue Ligen"], [r[13], "Neuer Verein", "Neue Vereine"]].forEach(function (x) {
        if (x[0] && x[0].length) zeile(x[0].length, x[0].length === 1 ? x[1] : x[2],
          (x[0].length === 1 ? "„" + x[0][0] + "“: " : "") + "umbenannt oder wirklich neu?", "saison");
      });
      if (probleme) zeile(probleme.length, "Gemeldete Probleme",
        probleme.length ? (probleme.length === 1 ? "eine Meldung" : probleme.length + " Meldungen") + " ohne „erledigt“" : "alles beantwortet", "probleme");
      // Fassung 353: Schema-Stand und Probe der Sicherung. Fehlt v81, sagt
      // die erste Zeile "einspielen" - die zweite muss es nicht wiederholen.
      var dbB = datenbankBefund(r[9], SCHEMA_SOLL, Object.keys(spaltenLuecken).length);
      if (dbB) zeile(dbB.offen ? 1 : 0, "Datenbank", dbB.text, "datenbank");
      var pr = r[10];
      if (pr && pr.fehlt) { if (!(r[9] && r[9].fehlt)) zeile(1, "Probe der Sicherung", "Tabelle probe_lauf fehlt: schema.sql einspielen", "datenbank"); }
      else if (pr && !pr.fehler) {
        var prB = probeBefund(pr.zeilen, new Date());
        if (prB) zeile(prB.offen ? 1 : 0, "Probe der Sicherung", prB.text, "datenbank", prB.auskunft ? "auskunft" : null);
      }
      if (r[14]) zeile(r[14].zeilen.filter(function (x) { return x.art === "offen"; }).length, "Läufe und Stand",
        laeufeSatz(r[14].zeilen) + (r[14].berichte ? ", Spielberichte: " + berichteSatz(r[14].berichte) : ""), "laeufe");
      if (korrekturen) zeile(korrekturen.length, "Korrekturen",
        korrekturen.length ? "hinterlegt und gültig" : "keine hinterlegt",
        "korrekturen", "auskunft");

      leeren(karte);
      karte.appendChild(h("h4", {}, [ikone("i-shield"), " Was ansteht"]));
      karte.appendChild(h("p", { class: offeneZeilen ? "meta" : "meta gut-text", style: "margin:0 0 8px",
        text: !alleZeilen || offeneZeilen ? "" : "Nichts zu tun ✓" }));
      if (offeneZeilen) karte.appendChild(liste);
      if (ruhig.children.length) karte.appendChild(h("details", { class: "falt lage-ruhig" }, [
        h("summary", { class: "falt-kopf" }, [h("b", { text: offeneZeilen ? "Alles andere" : "Was geprüft wurde" }),
          h("span", { class: "falt-wert", text: (alleZeilen - offeneZeilen) + " in Ordnung" })]), ruhig]));
      if (stand && stand.stand) {
        var d = new Date(stand.stand), min = Math.round((Date.now() - d.getTime()) / 60000);
        karte.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text:
          "Letzter Lauf " + (min < 1 ? "gerade eben" : min < 60 ? "vor " + min + " Min."
            : min < 1440 ? "vor " + Math.round(min / 60) + " Std."
            : d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))
          + " · " + stand.spiele + " Spiele, " + stand.personen + " SR, " + stand.archiv + " im Archiv." }));
      }
    });
  }
  // Admin: gemeldete Ausfaelle. "Ausblenden" setzt die Marke in
  // spiel_korrekturen - die Zeile bleibt, das Spiel ist aus der App raus.
  function meldungenRendern(box) {
    var alt = box.querySelector(".ausfall-meldungen");
    if (alt) alt.remove();
    var kasten = h("div", { class: "ausfall-meldungen" });
    box.insertBefore(kasten, box.firstChild);
    Promise.all([
      darf("spiele") ? speichern(kern.alleSeiten(function () { return kern.sb.from("spiel_meldungen").select("*").order("angelegt", { ascending: false }).order("id"); })) : Promise.resolve({ data: [] }),
      speichern(kern.alleSeiten(function () { return kern.sb.from("spiel_korrekturen").select("kennung,geloescht,von").eq("geloescht", true).order("kennung"); }))
    ]).then(function (rr) {
      var meldungen = (rr[0] && rr[0].data) || [];
      var raus = (rr[1] && rr[1].data) || [];
      leeren(kasten);
      if (!meldungen.length && !raus.length) return;
      kasten.appendChild(h("h4", { text: "Gemeldete Ausfälle" }));
      if (!meldungen.length) kasten.appendChild(h("p", { class: "meta", text: "Nichts Neues gemeldet." }));
      meldungen.forEach(function (m) {
        kasten.appendChild(h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: m.paarung || m.kennung }),
            h("small", { class: "meta", style: "display:block", text: (m.beginn ? new Date(m.beginn).toLocaleDateString("de-DE") + " · " : "")
              + "gemeldet von " + (m.name || "?") + (m.grund ? " · " + m.grund : "") })]),
          h("span", { class: "zweit-klein" }, [
            h("button", { type: "button", class: "anfrage", text: "Ausblenden", onclick: function () {
              speichern(kern.sb.from("spiel_korrekturen").upsert({ kennung: m.kennung, geloescht: true,
                von: kern.profil.name || kern.profil.slug, geaendert: new Date().toISOString() }, { onConflict: "kennung" }))
                .then(function (r) {
                  if (r && r.error) { meldung(fehlerText(r.error) + ", schema.sql (v25) ausführen.", "warn"); return; }
                  return speichern(kern.sb.from("spiel_meldungen").delete().eq("kennung", m.kennung)).then(function (r2) {
                    if (!ging(r2)) return;
                    kurzMeldung("Ausgeblendet ✓ Beim nächsten Laden ist es bei allen weg.", "gut");
                    document.dispatchEvent(new CustomEvent("mg-betreiber"));
                    meldungenRendern(box);
                  });
                });
            } }),
            h("button", { type: "button", class: "textknopf", text: "verwerfen", onclick: function () {
              speichern(kern.sb.from("spiel_meldungen").delete().eq("kennung", m.kennung)).then(function (r) { if (ging(r)) meldungenRendern(box); });
            } })])]));
      });
      if (raus.length) {
        var det = h("details", { class: "tausch" }, [h("summary", { text: raus.length + (raus.length === 1 ? " Spiel ausgeblendet" : " Spiele ausgeblendet") })]);
        raus.forEach(function (k) {
          det.appendChild(h("div", { class: "sperre" }, [
            h("span", {}, [h("b", { text: k.kennung.split("|").slice(1).join("|") || k.kennung }),
              h("small", { class: "meta", style: "display:block", text: "von " + (k.von || "?") })]),
            h("button", { type: "button", class: "textknopf", text: "wieder zeigen", onclick: function () {
              speichern(kern.sb.from("spiel_korrekturen").update({ geloescht: false }).eq("kennung", k.kennung))
                .then(function () { document.dispatchEvent(new CustomEvent("mg-betreiber")); meldungenRendern(box); });
            } })]));
        });
        kasten.appendChild(det);
      }
      kasten.appendChild(h("hr", { class: "trenner" }));
    });
  }

  function spielAnlegenRendern(box) {
    function lokal(d) { function z(n) { return ("0" + n).slice(-2); } return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); }
    var liga = h("input", { type: "text", placeholder: "Liga, z. B. „U15 FS“ (optional)", maxlength: "40" });
    var heim = h("input", { type: "text", placeholder: "Heim, z. B. „EHC Essen Ruhr“", maxlength: "80" });
    var gast = h("input", { type: "text", placeholder: "Gast (leer bei Turnier/Lehrgang)", maxlength: "80" });
    var beginn = h("input", { type: "datetime-local" }); beginn.value = lokal(new Date(Date.now() + 7 * 86400000));
    var treff = h("input", { type: "datetime-local" });
    var halle = h("select", { class: "mg-select" }, [h("option", { value: "", text: "Halle wählen" })].concat(Object.keys(kern.ctx.daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); }).map(function (n) { return h("option", { value: n, text: n }); })));
    var hinweis = h("input", { type: "text", placeholder: "Hinweis für alle (optional)", maxlength: "200" });
    var namen = kern.ctx.daten.personen.map(function (p) { return p.name; });
    var zeilen = [];
    var besetzungBox = h("div");
    function personZeile() {
      var p = h("select", { class: "mg-select" }, [h("option", { value: "", text: "Schiedsrichter" })].concat(namen.map(function (n) { return h("option", { value: n, text: n }); })));
      var r = h("select", { class: "mg-select" }, [["SR", "SR"], ["HSR", "HSR"], ["LSR", "LSR"]].map(function (x) { return h("option", { value: x[0], text: x[1] }); }));
      zeilen.push([p, r]); besetzungBox.appendChild(h("div", { class: "mg-besetzung" }, [p, r]));
    }
    personZeile(); personZeile();
    var mehr = h("button", { type: "button", class: "textknopf", text: "+ weitere Person", onclick: function () { if (zeilen.length < 4) personZeile(); } });
    var speichern = h("button", { type: "button", class: "anfrage", text: "Spiel anlegen", onclick: function () {
      var hm = heim.value.trim(), g = gast.value.trim();
      if (!hm || !beginn.value) { meldung("Heim und Bully sind Pflicht.", "warn"); return; }
      var bes = zeilen.map(function (z) { return z[0].value ? { name: z[0].value, rolle: z[1].value } : null; }).filter(Boolean);
      speichern.disabled = true;
      kern.sb.from("spiele_manuell").insert({ beginn: new Date(beginn.value).toISOString(), treffpunkt: treff.value ? new Date(treff.value).toISOString() : null, liga: liga.value.trim() || null, paarung: g ? hm + " – " + g : hm, halle: halle.value || null, hinweis: hinweis.value.trim() || null, besetzung: bes, von: kern.profil.name || kern.profil.slug }).select()
        .then(function (r) {
          speichern.disabled = false;
          if (r.error) { meldung(fehlerText(r.error) + (/spiele_manuell/.test(r.error.message || "") ? ", schema.sql (v13) ausführen." : ""), "warn"); return; }
          kurzMeldung("Spiel angelegt ✓ In der App sofort, Kalender und Push beim nächsten Lauf.", "gut");
          document.dispatchEvent(new CustomEvent("mg-betreiber"));
          leeren(box); box.appendChild(h("h4", {}, [ikone("i-cal"), " Spiel anlegen"])); spielAnlegenRendern(box);
        });
    } });
    var form = h("div", { class: "mg-form", "data-wache": "Spiel anlegen" }, [
      h("p", { class: "meta", style: "margin:0 0 6px", text: "Für Spiele, die auf esrw.de fehlen: Freundschaftsspiele, Turniere, Lehrgänge. Die Schiedsrichter sehen es wie jedes andere Spiel (Kalender, Push, Abrechnung)." }),
      h("div", { class: "mg-felder mg-zwei" }, [h("label", {}, ["Liga", liga]), h("label", {}, ["Bully", beginn])]),
      h("div", { class: "mg-felder mg-zwei" }, [h("label", {}, ["Heim", heim]), h("label", {}, ["Gast", gast])]),
      h("label", { text: "Halle" }), halle,
      h("div", { class: "mg-felder mg-zwei" }, [h("label", {}, ["Treffpunkt (leer = Vorlauf)", treff]), h("label", {}, ["Hinweis", hinweis])]),
      h("label", { text: "Besetzung" }), besetzungBox, mehr,
      h("div", { class: "zweit", style: "margin-top:8px" }, [speichern])
    ]);
    kern.sb.from("spiele_manuell").select("id,beginn,liga,paarung,halle,besetzung").order("beginn").then(function (r) {
      leeren(box); box.appendChild(h("h4", {}, [ikone("i-cal"), " Spiel anlegen"]));
      box.appendChild(form);
      meldungenRendern(box);
      if (r.error) box.appendChild(h("p", { class: "achtung", text: "Die angelegten Spiele ließen sich nicht laden. " + fehlerText(r.error) }));
      var liste = (r.data || []).filter(function (z) { return new Date(z.beginn) > new Date(Date.now() - 86400000); });
      if (liste.length) {
        var det = h("details", { class: "tausch", style: "margin-top:10px" }, [h("summary", { text: liste.length + (liste.length === 1 ? " angelegtes Spiel" : " angelegte Spiele") })]);
        liste.forEach(function (z) {
          var d = new Date(z.beginn);
          det.appendChild(h("div", { class: "sperre" }, [
            h("span", {}, [h("b", { text: datum(d) + " " + uhr(d) + " · " + (z.liga ? z.liga + ": " : "") + z.paarung }), h("small", { class: "meta", style: "display:block", text: (z.halle || "Halle offen") + ((z.besetzung || []).length ? " · " + z.besetzung.map(function (b) { return b.name; }).join(", ") : "") })]),
            h("button", { type: "button", class: "textknopf", text: "löschen", onclick: function weiter() { if (!gefragt(weiter, this, arguments)("Spiel löschen?")) return; spielManuellLoeschen(z.id).then(function (ok) { if (ok) { leeren(box); box.appendChild(h("h4", {}, [ikone("i-cal"), " Spiel anlegen"])); spielAnlegenRendern(box); } }); } })
          ]));
        });
        box.appendChild(det);
      }
    }).catch(function (e) { leeren(box); box.appendChild(h("h4", {}, [ikone("i-cal"), " Spiel anlegen"])); box.appendChild(form); box.appendChild(h("p", { class: "achtung", text: "Tabelle spiele_manuell fehlt, schema.sql (v13) ausführen. " + fehlerText(e) })); });
  }

  // Admin -> Hallen und Vereine: fehlende Zuordnungen ohne Commit nachtragen
  function hallenPflegeRendern(box) {
    var hallenNamen = Object.keys(kern.ctx.daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); });
    if (!hallenNamen.length) box.appendChild(h("p", { class: "meta", text: "Die Hallenliste ist noch nicht geladen. Kurz warten oder die Seite neu öffnen." }));
    function hallenWahl() { return h("select", { class: "mg-select" }, [h("option", { value: "", text: "Halle wählen" })].concat(hallenNamen.map(function (n) { return h("option", { value: n, text: n }); }))); }
    function neu() { leeren(box); box.appendChild(h("h4", {}, [ikone("i-pin"), " Hallen und Zuordnung"])); hallenPflegeRendern(box); }
    leeren(box); box.appendChild(h("h4", {}, [ikone("i-pin"), " Hallen und Zuordnung"]));
    box.appendChild(hilfe("Wenn eine Halle nicht erkannt wird: Verein einer Halle zuordnen oder eine neue Halle anlegen. Wirkt in der App sofort, in Kalendern und der Hallen-Erkennung beim nächsten Lauf."));
    // Unerkannte Spiele: Heimverein -> Halle
    // Frueher stand hier "if (s.halle_erkannt || s.vergangen) return" -
    // vergangene Spiele fielen also aus der Liste. Genau bei denen fehlen
    // aber Adresse und Kilometer schon in einer Abrechnung; sie gehoeren
    // zuerst hierher, nicht gar nicht.
    // Fassung 349: Hallenhinweise der Kollegen stehen an der Luecke, zu der
    // sie gehoeren; "Uebernehmen" ordnet zu und hakt den Hinweis mit einer
    // Antwort ab - der Kollege bekommt beim naechsten Lauf seinen Dank.
    var zeilen = {}, hinweise = {};
    function hinweiseErledigen(heim, halle) {
      var ids = hinweise[heim];
      if (!ids || !ids.length) return Promise.resolve();
      var jetzt = new Date().toISOString();
      var antwort = "Danke! „" + heim + "“ ist jetzt " + halle + " zugeordnet.";
      return Promise.resolve(kern.sb.from("rueckmeldungen").update({ erledigt: jetzt, antwort: antwort, antwort_am: jetzt }).in("id", ids))
        .then(function (r) { if (r && r.error) return kern.sb.from("rueckmeldungen").update({ erledigt: jetzt }).in("id", ids); })
        .catch(function () {});
    }
    var offen = hallenLuecken();
    var offenListe = Object.keys(offen).sort(function (a, b) {
      return (offen[b].vergangen - offen[a].vergangen) || (offen[b].spiele - offen[a].spiele);
    });
    if (offenListe.length) {
      box.appendChild(h("p", { text: "Nicht erkannt (" + offenListe.length + "):" }));
      offenListe.forEach(function (heim) {
        var wahl = hallenWahl();
        var z = offen[heim];
        var sagt = z.spiele + (z.spiele === 1 ? " Spiel" : " Spiele")
          + (z.vergangen ? " \u00b7 " + z.vergangen + " schon vorbei, dort fehlen km" : "");
        var vor = hallenVorschlag(heim, (kern.ctx.daten && kern.ctx.daten.spiele) || [], hallenNamen, kern.ctx.daten.adressen || {}, luekenSchluessel);
        if (vor) wahl.value = vor.halle;
        var zeile = h("div", { class: "sperre" + (z.vergangen ? " dringend" : "") }, [
          h("span", {}, [h("b", { text: heim }), h("small", { class: "meta", style: "display:block", text: sagt }),
            vor ? h("small", { class: "hallen-vorschlag", text: "Vorschlag: " + vor.halle + " (" + vor.grund + ")" }) : null].filter(Boolean)),
          h("span", { class: "ort-zuordnen-zeile" }, [wahl, h("button", { type: "button", class: "anfrage", text: "Zuordnen", onclick: function () {
            if (!wahl.value) { meldung("Erst eine Halle wählen.", "warn"); return; }
            var knopf = this, halle = wahl.value; knopf.disabled = true;
            Promise.resolve(kern.sb.from("vereine_extra").upsert({ verein: heim, halle: halle, von: kern.profil.name || kern.profil.slug }, { onConflict: "verein" })).then(function (r) {
              if (r && r.error) { knopf.disabled = false; meldung(fehlerText(r.error) + (/vereine_extra/.test(r.error.message || "") ? ", schema.sql (v13) ausführen." : ""), "warn"); return; }
              // Erst neu zeichnen, wenn die App die Zuordnung angewendet hat -
              // sonst stand der Verein gleich wieder in der Liste.
              return hinweiseErledigen(heim, halle).then(betreiberNeu).then(function () {
                kurzMeldung(heim + " → " + halle + " ✓ In der App sofort, im Kalender beim nächsten Lauf.", "gut"); neu();
              });
            }).catch(function (e) { knopf.disabled = false; meldung("Zuordnung nicht gespeichert: " + fehlerText(e), "warn"); });
          } })])
        ]);
        box.appendChild(zeile);
        zeilen[heim] = { zeile: zeile, wahl: wahl };
      });
    } else box.appendChild(h("p", { class: "meta", text: "Alle Hallen im Spielplan erkannt ✓" }));
    // "Halle stimmt nicht" (2.04): der Verein hat schon eine Halle, steht also
    // nicht unter "Nicht erkannt" - zuordnen muss man ihn trotzdem koennen.
    // Seit 2.15 auch Uhrzeiten, und gleiche Vorschlaege nur einmal.
    // Nur das eine Spiel: eine Korrektur wie unter "Korrigieren"
    function amSpiel(x, knopf, felder, was) {
      knopf.disabled = true;
      return vorschlagUebernehmen(x, { kennung: kennungAus(x), felder: felder, was: was })
        .then(function () { kurzMeldung("Spiel → " + was + " ✓ In der App sofort, im Kalender beim nächsten Lauf.", "gut"); neu(); })
        .catch(function (e) { knopf.disabled = false; meldung("Nicht übernommen: " + fehlerText(e), "warn"); if (e && e.weg) neu(); });
    }
    function neueZeit(x, weg) {
      var d = x.zeit && kennungAus(x) ? zeitAusHinweis(x.was) : null;
      if (!d) return null;
      var k = h("button", { type: "button", class: "anfrage", text: "Übernehmen", onclick: function () {
        // Der Treffpunkt rechnet sich aus dem Bully: ein frueher von Hand
        // gesetzter gehoerte zur alten Uhrzeit
        amSpiel(x, k, { beginn: d.toISOString(), treffpunkt: null }, datum(d) + ", " + uhr(d) + " Uhr");
      } });
      return h("span", { class: "ort-zuordnen-zeile halle-uebernehmen" }, [k, weg]);
    }
    function falscheHalle(x) {
      if (!x.ort || !x.falsch) return null;
      var wahl = hallenWahl(), t = hallAusHinweis((x.was.split("Richtig: ")[1] || ""), hallenNamen);
      wahl.setAttribute("aria-label", "Halle für " + x.ort); if (t) wahl.value = t;
      // 2.14: meistens ist nur das eine Spiel verlegt. Dann gehoert eine
      // Korrektur an das Spiel und nicht an den Verein, sonst zoegen alle
      // seine Heimspiele mit um.
      var eins = kennungAus(x) ? h("button", { type: "button", class: "anfrage", text: "Nur dieses Spiel", onclick: function () {
        if (!wahl.value) { meldung("Erst eine Halle wählen.", "warn"); return; }
        amSpiel(x, eins, { halle: wahl.value }, wahl.value);
      } }) : null;
      function trifft() { return wahl.value ? kern.ctx.heimspieleBetroffen(x.ort, wahl.value) : []; }
      var alle = h("button", { type: "button", class: eins ? "mg-neben" : "anfrage", title: "Gilt für jedes Spiel von " + x.ort, onclick: function () {
        if (!wahl.value) { meldung("Erst eine Halle wählen.", "warn"); return; }
        var halle = wahl.value, l = trifft();
        kern.ctx.nachfrage({ titel: "Alle Heimspiele umstellen?", art: "normal", ja: "Umstellen",
          text: l.length ? "„" + x.ort + "“ spielt dann in " + halle + ". Das trifft " + (l.length === 1 ? "ein kommendes Spiel" : l.length + " kommende Spiele") + ":"
            : "„" + x.ort + "“ spielt dann in " + halle + ". Zurzeit trifft das kein kommendes Spiel, es gilt für die nächsten.",
          liste: l.map(function (s) { var d = new Date(s.beginn); return datum(d) + ", " + uhr(d) + " Uhr: " + s.paarung; }) }).then(function (ok) {
          if (!ok) return;
          alle.disabled = true;
          return vorschlagUebernehmen(x, { verein: x.ort, halle: halle, was: halle }).then(function () { kurzMeldung(x.ort + " → " + halle + " ✓ Gilt ab dem nächsten Lauf.", "gut"); neu(); });
        }).catch(function (e) { alle.disabled = false; meldung("Nicht übernommen: " + fehlerText(e), "warn"); if (e && e.weg) neu(); });
      } });
      function zaehlen() { var n = trifft().length; alle.textContent = n > 1 ? "Alle " + n + " Heimspiele" : "Alle Heimspiele"; }
      wahl.addEventListener("change", zaehlen); zaehlen();
      return h("span", { class: "ort-zuordnen-zeile halle-uebernehmen" }, [wahl, eins, alle]);
    }
    function vorschlagZeile(x) {
      var s = spielAus(x), d = s && new Date(s.beginn);
      var w = vorschlagWechsel(x, s), am = kern.ctx.amStueck;
      var zahl = x.ids.length > 1 ? h("span", { class: "vorschlag-zahl", text: x.ids.length + "×" }) : null;
      var kurz = w ? h("span", { class: "pflege-hinweis vorschlag-wechsel" }, [zahl, h("span", { class: "was", text: w.was }),
          w.gleich ? h("span", { class: "neu", text: am(w.neu) + " steht schon so in der App" }) : null,
          !w.gleich && w.alt ? h("span", { class: "alt", text: am(w.alt) }) : null, // Der Pfeil bricht mit dem neuen Wert um, nie allein am Zeilenende
          w.gleich ? null : h("span", { class: "neu" }, [w.alt ? h("span", { role: "img", "aria-label": "wird zu", text: "→\u00a0" }) : null, am(w.neu)])])
        : h("span", { class: "pflege-hinweis" }, [zahl, x.falsch ? "Halle: stimmt nicht, die richtige ist nicht bekannt" : "„" + x.was + "“"]);
      // Ein Hinweis ohne "stimmt nicht": auch hier traegt "Erledigt" die Halle ein
      var feld = !x.falsch && !x.zeit && kennungAus(x) ? vorschlagFeld(x, s, hallenNamen, false) : null;
      var weg = h("button", { type: "button", class: "mg-neben", text: x.falsch ? "Bleibt so" : "Erledigt", onclick: function () {
        var plan = feld && feld._plan();
        if (plan && !plan.fehlt) {
          weg.disabled = true;
          vorschlagUebernehmen(x, plan).then(function () { kurzMeldung("Eingetragen ✓ " + plan.was, "gut"); neu(); })
            .catch(function (e) { weg.disabled = false; meldung("Nicht übernommen: " + fehlerText(e), "warn"); if (e && e.weg) neu(); });
          return;
        }
        // Der Grund ist freiwillig: wer nachgesehen hat, soll nicht tippen muessen
        (x.falsch ? kern.ctx.eingabe({ titel: "Bleibt es, wie es ist?", text: (x.slugs.length > 1 ? "Alle, die das vorgeschlagen haben, bekommen" : werSagt(x) + " bekommt") + " Bescheid. Einen kurzen Grund kannst du dazuschreiben.",
          eingabe: { wert: "", max: 200, platzhalter: "z. B. Halle hat die Zeit bestätigt" }, ja: "Bleibt so", nein: "Abbrechen", art: "normal" }) : Promise.resolve("")).then(function (grund) {
          if (grund === null || grund === false || grund === undefined) return;
          weg.disabled = true;
          return abhaken(x, x.falsch ? (kern.VORSCHLAG_NEIN + " " + String(grund).trim()).trim() : "").then(function () { weg.closest(".sperre").remove(); kurzMeldung("Erledigt ✓", "gut"); });
        }).catch(function (e) { weg.disabled = false; meldung(fehlerText(e), "warn"); });
      } });
      var zeitKnopf = neueZeit(x, weg);
      return h("div", { class: "sperre vorschlag-zeile" }, [
        h("span", {}, [h("b", { text: s ? kern.ctx.amStueck(s.paarung) : x.ort || "Hinweis" }),
          // Was sich aendern soll, steht schon darunter
          s ? h("small", { class: "meta", text: am(datum(d) + (w && w.was === "Bully" ? "" : ", " + uhr(d) + " Uhr") + (w && w.was === "Halle" ? "" : " · " + (s.halle || "Halle unbekannt"))) }) : null, kurz,
          h("small", { class: "meta", text: "von " + werSagt(x) }),
          kennungAus(x) ? h("span", { class: "abgleich-spiele" }, [h("a", { href: "#spiel/" + encodeURIComponent(kennungAus(x)), text: "Spiel öffnen" })]) : null]),
        zeitKnopf || (x.zeit ? null : falscheHalle(x)), feld, zeitKnopf ? null : weg]);
    }
    // Hinweise lesen darf nur der Betreiber (RLS v71), abhaken auch
    if (istAdminAn()) Promise.resolve(kern.sb.from("rueckmeldungen").select("id,zeit,slug,seite,geraet,text").in("geraet", ["Hallenhinweis", "Zeithinweis"]).is("erledigt", null)
      .order("zeit", { ascending: false }).limit(50)).then(function (r) {
      if (!box.isConnected || !r || r.error || !(r.data || []).length) return;
      var rest = [];
      vorschlaegeBuendeln(r.data).forEach(function (x) {
        var zl = !x.zeit && x.ort && zeilen[x.ort];
        if (!zl) { rest.push(x); return; }
        hinweise[x.ort] = (hinweise[x.ort] || []).concat(x.ids);
        var treffer = hallAusHinweis(x.was, hallenNamen);
        zl.zeile.querySelector("span").appendChild(h("small", { class: "pflege-hinweis",
          text: werSagt(x) + ": „" + x.was + "“" + (treffer ? " · erkannt: " + treffer : "") }));
        zl.zeile.classList.add("mit-pflege-hinweis");
        var kn = zl.zeile.querySelector("button.anfrage");
        if (treffer) { zl.wahl.value = treffer; if (kn) kn.textContent = "Übernehmen"; }
      });
      if (!rest.length) return;
      box.insertBefore(h("details", { class: "tausch", open: true, style: "margin-top:8px" }, [h("summary", { text: "Vorschläge von Kollegen (" + rest.length + ")" })].concat(rest.map(vorschlagZeile))),
        box.querySelector("details.tausch"));
    }).catch(function () {});
    // Verein/Ort frei zuordnen
    var verein = h("input", { type: "text", placeholder: "Verein oder Ort, wie auf esrw.de", maxlength: "80" });
    var vwahl = hallenWahl();
    box.appendChild(h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { text: "Verein oder Ort einer Halle zuordnen" }),
      h("div", { class: "mg-form" }, [verein, vwahl, h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        var v = verein.value.trim();
        if (!v || !vwahl.value) { meldung(!v ? "Verein oder Ort eintragen." : "Erst eine Halle wählen.", "warn"); return; }
        Promise.resolve(kern.sb.from("vereine_extra").upsert({ verein: v, halle: vwahl.value, von: kern.profil.name || kern.profil.slug }, { onConflict: "verein" })).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
          return betreiberNeu().then(function () { kurzMeldung("Zugeordnet ✓", "gut"); neu(); });
        }).catch(function (e) { meldung("Zuordnung nicht gespeichert: " + fehlerText(e), "warn"); });
      } })])]));
    // Neue Halle
    var hname = h("input", { type: "text", placeholder: "Hallenname", maxlength: "80" });
    var hadresse = h("input", { type: "text", placeholder: "Straße Hausnummer, PLZ Ort", autocomplete: "off", enterkeyhint: "search" });
    hadresse.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); suchen.click(); } });
    var koord = h("p", { class: "meta", text: "" }); var lat = null, lon = null;
    var suchen = h("button", { type: "button", class: "mg-neben", text: "Adresse suchen", onclick: function () {
      var q = hadresse.value.trim(); if (!q) return; koord.textContent = "suche …";
      fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de,nl,be&q=" + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (t) {
        if (!t.length) { koord.textContent = "nicht gefunden, bitte genauer eingeben"; lat = lon = null; return; }
        lat = parseFloat(t[0].lat); lon = parseFloat(t[0].lon); koord.textContent = "gefunden: " + t[0].display_name.split(",").slice(0, 3).join(",");
      }).catch(function () { koord.textContent = "Suche nicht erreichbar"; });
    } });
    box.appendChild(h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { class: "neu-anlegen", text: "Neue Halle anlegen" }),
      h("div", { class: "mg-form" }, [hname, h("div", { class: "mg-zeile" }, [hadresse, suchen]), koord, h("button", { type: "button", class: "anfrage", text: "Halle speichern", onclick: function () {
        var n = hname.value.trim(); if (!n) { meldung("Name fehlt.", "warn"); return; }
        if (lat == null) { meldung("Erst die Adresse suchen lassen. Ohne Koordinaten gibt es keine Karte, kein Wetter und keine Strecke.", "warn"); return; }
        kern.sb.from("hallen_extra").upsert({ name: n, adresse: hadresse.value.trim(), lat: lat, lon: lon, von: kern.profil.name || kern.profil.slug }, { onConflict: "name" }).then(function (r) {
          if (r.error) { meldung(fehlerText(r.error) + (/hallen_extra/.test(r.error.message || "") ? ", schema.sql (v13) ausführen." : ""), "warn"); return; }
          // Die neue Halle muss in der Auswahl stehen - bis Fassung 332 wurde
          // nach festen 800 ms neu gezeichnet, und dauerte das Laden laenger,
          // fehlte sie dort, und die Zuordnung ging nicht.
          kurzMeldung("Halle angelegt ✓", "gut"); betreiberNeu().then(neu);
        });
      } })])]));
    // Bestehende Zuordnungen
    Promise.all([kern.sb.from("vereine_extra").select("verein,halle").order("verein"), kern.sb.from("hallen_extra").select("name,adresse").order("name")]).then(function (r) {
      var v = r[0].data || [], hl = r[1].data || [];
      if (!v.length && !hl.length) return;
      var det = h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { text: "Eingetragen: " + hl.length + " Hallen, " + v.length + " Zuordnungen" })]);
      hl.forEach(function (x) { det.appendChild(h("div", { class: "sperre" }, [h("span", {}, [h("b", { text: x.name }), h("small", { class: "meta", style: "display:block", text: x.adresse || "" })]), h("button", { type: "button", class: "textknopf", text: "löschen", onclick: function () { kern.sb.from("hallen_extra").delete().eq("name", x.name).then(function (r) { if (!ging(r)) return; document.dispatchEvent(new CustomEvent("mg-betreiber")); neu(); }); } })])); });
      v.forEach(function (x) { det.appendChild(h("div", { class: "sperre" }, [h("span", {}, [h("b", { text: x.verein }), h("small", { class: "meta", style: "display:block", text: "→ " + x.halle })]), h("button", { type: "button", class: "textknopf", text: "löschen", onclick: function () { kern.sb.from("vereine_extra").delete().eq("verein", x.verein).then(function (r) { if (ging(r)) return Promise.resolve(betreiberNeu()).then(function () { neu(); }); }); } })])); });
      box.appendChild(det);
    }).catch(function () {});
    zuordnungVerlauf(box, neu);
  }

  // Fassung 347 (v78): wer hat wann was zugeordnet. Geschrieben wird der
  // Verlauf vom Trigger an vereine_extra - so zaehlen alle drei Stellen,
  // die zuordnen (Liste, freies Feld, Spielseite), und auch das Loeschen.
  // Rueckgaengig gibt es nur fuer den juengsten Eintrag je Verein; ein
  // aelterer wuerde einen spaeteren Stand stillschweigend ueberschreiben.
  function zuordnungVerlauf(box, neu) {
    Promise.resolve(kern.sb.from("zuordnung_verlauf").select("id,verein,halle_alt,halle_neu,von,am").order("am", { ascending: false }).limit(25)).then(function (r) {
      if (!r || r.error || !r.data || !r.data.length || !box.isConnected) return;
      var det = h("details", { class: "tausch zuordnung-verlauf", style: "margin-top:8px" }, [h("summary", { text: "Verlauf der Zuordnungen (" + r.data.length + ")" })]);
      var juengst = {};
      r.data.forEach(function (x) {
        var erster = !juengst[x.verein]; juengst[x.verein] = 1;
        var d = new Date(x.am);
        var was = x.halle_neu ? (x.halle_alt ? x.halle_alt + " → " + x.halle_neu : "→ " + x.halle_neu) : "entfernt (war " + (x.halle_alt || "?") + ")";
        det.appendChild(h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: x.verein }), h("small", { class: "meta", style: "display:block", text: was }),
            h("small", { class: "meta", style: "display:block", text: (x.von || "unbekannt") + " · " + datum(d) + " " + uhr(d) })]),
          erster && (x.halle_alt || x.halle_neu) ? h("button", { type: "button", class: "textknopf", text: "Rückgängig", onclick: function weiter() {
            if (!gefragt(weiter, this, arguments)(x.halle_alt ? "„" + x.verein + "“ wieder " + x.halle_alt + " zuordnen?" : "Zuordnung von „" + x.verein + "“ entfernen?")) return;
            var q = x.halle_alt
              ? kern.sb.from("vereine_extra").upsert({ verein: x.verein, halle: x.halle_alt, von: kern.profil.name || kern.profil.slug }, { onConflict: "verein" })
              : kern.sb.from("vereine_extra").delete().eq("verein", x.verein);
            Promise.resolve(q).then(function (r2) {
              if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
              return betreiberNeu().then(function () { kurzMeldung("Rückgängig gemacht ✓", "gut"); neu(); });
            }).catch(function (e) { meldung("Nicht rückgängig gemacht: " + fehlerText(e), "warn"); });
          } }) : null
        ].filter(Boolean)));
      });
      box.appendChild(det);
    }).catch(function () {});
  }

  // Admin -> Telefonliste: Nummern aller Kollegen (Verbandsliste). Gelesen
  // wird sie im Reiter "Kollegen", geaendert nur hier.
  // Anzeigenamen: esrw.de schreibt Namen so, wie sie dort stehen - mal
  // mit Zweitnamen, mal in einer Schreibweise, die niemand benutzt.
  // Hier aendert der Betreiber, was angezeigt wird.
  //
  // Was sich NICHT aendert: der Slug und die Schreibweisen, an denen
  // die Pipeline die Person auf esrw.de wiedererkennt. Steht so auch
  // in der Oberflaeche, denn es ist der Grund, warum das ueberhaupt
  // geht - und die Frage, die jeder zuerst hat.
  // Wer wie oft pfeift (Fassung 322). Aus der Statistik je Person - die
  // bekommt vollstaendig nur, wer alle Spiele sehen darf (statistik_person,
  // v64). Gedacht zum fairen Verteilen, nicht als Rangliste: deshalb steht
  // "wenigste zuerst" gleichberechtigt daneben, und wer in dieser Saison
  // noch nichts hatte, ist markiert statt unten versteckt.
  function einsaetzeRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-balken"), " Einsätze je Schiedsrichter"]));
    var personen = ((kern.ctx.daten && kern.ctx.daten.personen) || []).filter(function (p) { return p.statistik && p.statistik.gesamt; });
    if (!personen.length) {
      box.appendChild(h("p", { class: "meta", text: "Noch keine Statistik geladen. Sie kommt mit dem nächsten stündlichen Lauf." }));
      return;
    }
    var saisons = {};
    personen.forEach(function (p) { (p.statistik.je_saison || []).forEach(function (x) { saisons[x[0]] = 1; }); });
    var liste = Object.keys(saisons).sort().reverse();
    var saison = kern.ctx.daten.saison && saisons[kern.ctx.daten.saison] ? kern.ctx.daten.saison : liste[0];
    var reihenfolge = "spiele";
    var wahl = h("select", { class: "mg-select", "aria-label": "Saison" }, liste.map(function (s) {
      var o = h("option", { value: s, text: "Saison " + s }); if (s === saison) o.selected = true; return o; }));
    var sortWahl = h("select", { class: "mg-select", "aria-label": "Reihenfolge" },
      [["spiele", "meiste zuerst"], ["wenig", "wenigste zuerst"], ["name", "nach Name"]].map(function (x) {
        return h("option", { value: x[0], text: x[1] }); }));
    box.appendChild(h("div", { class: "einsatz-wahl" }, [wahl, sortWahl]));
    var info = h("p", { class: "meta", style: "margin:8px 0" });
    box.appendChild(info);
    var tab = h("div", { class: "einsatz-liste" });
    box.appendChild(tab);
    var zeilen = [];
    function inSaison(p) {
      var x = (p.statistik.je_saison || []).filter(function (y) { return y[0] === saison; })[0];
      return x ? x[1] : 0;
    }
    function zeichne() {
      zeilen = personen.map(function (p) {
        var r = p.statistik.rollen || {};
        return { p: p, name: anzeigeName(p.name, p.slug), n: inSaison(p), gesamt: p.statistik.gesamt || 0,
                 hsr: r.HSR || 0, lsr: r.LSR || 0, sr: r.SR || 0, letzte: p.statistik.letzte };
      }).filter(function (z) { return z.n > 0 || !z.p.ehemals; });
      zeilen.sort(reihenfolge === "name" ? function (a, b) { return a.name.localeCompare(b.name, "de"); }
        : reihenfolge === "wenig" ? function (a, b) { return a.n - b.n || a.name.localeCompare(b.name, "de"); }
        : function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, "de"); });
      var aktiv = zeilen.filter(function (z) { return z.n > 0; }).map(function (z) { return z.n; }).sort(function (a, b) { return a - b; });
      var summe = aktiv.reduce(function (a, n) { return a + n; }, 0);
      var median = aktiv.length ? (aktiv.length % 2 ? aktiv[(aktiv.length - 1) / 2]
        : (aktiv[aktiv.length / 2 - 1] + aktiv[aktiv.length / 2]) / 2) : 0;
      info.textContent = aktiv.length + " Schiedsrichter mit Einsatz in " + saison + ", zusammen " + summe
        + " Einsätze. Durchschnitt " + (aktiv.length ? (summe / aktiv.length).toFixed(1).replace(".", ",") : "0")
        + ", Mitte " + String(median).replace(".", ",") + ".";
      var hoch = Math.max.apply(null, zeilen.map(function (z) { return z.n; }).concat([1]));
      leeren(tab);
      zeilen.forEach(function (z) {
        tab.appendChild(h("a", { class: "einsatz-zeile" + (z.n ? "" : " ohne"), href: "#statistik/" + encodeURIComponent(z.p.slug) }, [
          h("span", { class: "einsatz-name" }, [
            h("b", { text: z.name }),
            h("small", { text: z.n ? "gesamt " + z.gesamt + " · HSR " + z.hsr + " · LSR " + z.lsr + " · SR " + z.sr
                                   : "in dieser Saison noch ohne Einsatz" + (z.letzte ? " · zuletzt " + z.letzte.slice(0, 10).split("-").reverse().join(".") : "") }),
            h("i", { class: "einsatz-strich", style: "width:" + Math.max(z.n ? 4 : 0, Math.round(z.n / hoch * 100)) + "%" })]),
          h("span", { class: "einsatz-zahl", text: String(z.n) })]));
      });
    }
    wahl.addEventListener("change", function () { saison = wahl.value; zeichne(); });
    sortWahl.addEventListener("change", function () { reihenfolge = sortWahl.value; zeichne(); });
    box.appendChild(h("div", { class: "zweit" }, [h("button", { type: "button", class: "mg-neben", text: "Als CSV laden", onclick: function () {
      var text = [["Name", "Saison " + saison, "Gesamt", "HSR", "LSR", "SR", "Zuletzt"]].concat(zeilen.map(function (z) {
        return [z.name, z.n, z.gesamt, z.hsr, z.lsr, z.sr, z.letzte ? z.letzte.slice(0, 10) : ""]; }))
        .map(function (r) { return r.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
      var blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Einsaetze_" + saison.replace("/", "-") + ".csv";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    } })]));
    zeichne();
  }
  function namenZeile(p, a, neu) {
          // Der Name von esrw.de: steht in varianten, sonst ist es der
          // angezeigte selbst (dann gibt es noch keine Aenderung).
          var vonSeite = (p.varianten && p.varianten[0]) || p.name;
          var feld = h("input", { type: "text", value: a ? a.name : p.name });
          var zeile = h("div", { class: "mg-zeile" + (a ? " geaendert" : "") }, [
            h("div", { class: "mg-namenfeld" }, [
              feld,
              h("small", { class: a ? "achtung" : "meta",
                text: a ? "auf esrw.de: " + vonSeite + (a.von ? " · geändert von " + a.von : "")
                        : "wie auf esrw.de" })])]);
          var knoepfe = h("div", { class: "zweit" });
          // Fassung 340: Speichern erst, wenn sich etwas geaendert hat - vorher
          // stand unter jedem Namen ein grosser Knopf, die Liste war eine
          // Wand aus Knoepfen. Enter speichert auch.
          var start = feld.value;
          var sichern = h("button", { type: "button", class: "haupt", text: "Speichern", style: "display:none", onclick: function () {
            var wert = (feld.value || "").trim();
            if (!wert) { meldung("Ein Name darf nicht leer sein.", "warn"); return; }
            if (wert === vonSeite) {
              // Zurueck auf den Namen von esrw.de heisst: keine Zeile.
              speichern(kern.sb.from("namen_alias").delete().eq("slug", p.slug)).then(function (rr) {
                if (rr && rr.error) { meldung(fehlerText(rr.error), "warn"); return; }
                // Die Liste in der App zeigt den Namen sofort - sonst
                // stuende bis zum naechsten Lauf der alte da.
                namenAliasLaden(true);
                kurzMeldung("Wieder wie auf esrw.de ✓", "gut"); neu();
              });
              return;
            }
            speichern(kern.sb.from("namen_alias").upsert({ slug: p.slug, name: wert,
              von: kern.profil.name || kern.profil.slug })).then(function (rr) {
              if (rr && rr.error) { meldung(fehlerText(rr.error), "warn"); return; }
              namenAliasLaden(true);
              kurzMeldung("Gespeichert ✓ Steht sofort in der Kollegenliste.", "gut"); neu();
            });
          } });
          knoepfe.appendChild(sichern);
          feld.addEventListener("input", function () { sichern.style.display = feld.value.trim() !== start ? "" : "none"; });
          feld.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && sichern.style.display !== "none") { ev.preventDefault(); sichern.click(); } });
          if (a) knoepfe.appendChild(h("button", { type: "button", class: "mg-neben",
            title: "Wieder den Namen von esrw.de anzeigen",
            text: "Zurücksetzen", onclick: function () {
              speichern(kern.sb.from("namen_alias").delete().eq("slug", p.slug)).then(function (rr) {
                if (rr && rr.error) { meldung(fehlerText(rr.error), "warn"); return; }
                namenAliasLaden(true);
                kurzMeldung("Wieder wie auf esrw.de ✓", "gut"); neu();
              });
            } }));
          zeile.appendChild(knoepfe);
          return zeile;
  }
  function namenPflegeRendern(box) {
    function neu() { leeren(box); namenPflegeRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-users"), " Anzeigenamen"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 10px", text:
      "Ändert nur, was die App anzeigt. Von esrw.de werden die Kollegen "
      + "weiter unter ihrem dortigen Namen geholt, und alle Links, Profile "
      + "und Abrechnungen bleiben erhalten. Sichtbar wird es nach dem "
      + "nächsten stündlichen Lauf." }));
    var personen = (kern.ctx.daten && kern.ctx.daten.personen) || [];
    if (!personen.length) { box.appendChild(h("p", { class: "meta", text: "Keine Kollegen geladen." })); return; }
    var liste = h("div", { class: "mg-liste" });
    box.appendChild(liste);
    liste.appendChild(h("p", { class: "meta", text: "lädt …" }));
    speichern(kern.sb.from("namen_alias").select("*")).then(function (r) {
      leeren(liste);
      if (r && r.error) {
        liste.appendChild(h("p", { class: "achtung", text: /namen_alias/.test(r.error.message || "")
          ? "Noch nicht eingerichtet: schema.sql (v59) ausführen." : fehlerText(r.error) }));
        return;
      }
      var alias = {};
      ((r && r.data) || []).forEach(function (z) { alias[z.slug] = z; });
      var suche = h("input", { type: "search", placeholder: "Name suchen", class: "mg-suche" });
      liste.appendChild(suche);
      var zeilen = h("div");
      liste.appendChild(zeilen);
      function malen() {
        leeren(zeilen);
        var f = (suche.value || "").toLowerCase().trim();
        var geaendert = personen.filter(function (p) { return alias[p.slug]; });
        if (geaendert.length) zeilen.appendChild(h("p", { class: "meta", text:
          geaendert.length + (geaendert.length === 1 ? " Name ist geändert." : " Namen sind geändert.") }));
        personen.forEach(function (p) {
          var a = alias[p.slug];
          if (f && (p.name + " " + ((p.varianten && p.varianten[0]) || "")).toLowerCase().indexOf(f) < 0) return;
          zeilen.appendChild(namenZeile(p, a, neu));
        });
      }
      suche.addEventListener("input", malen);
      malen();
    });
  }

  function telefonlisteRendern(box) {
    function neu() { cache.geladen.telefon = 0; leeren(box); telefonlisteRendern(box); }
    function kopf() { box.appendChild(h("h4", {}, [ikone("i-users"), " Telefonliste"])); }
    var personen = kern.ctx.daten.personen;
    function slugZu(name) {
      var n = name.trim().toLowerCase();
      var p = personen.filter(function (x) { return x.name.toLowerCase() === n || (x.varianten || []).some(function (v) { return v.toLowerCase() === n; }); })[0];
      if (p) return p.slug;
      // "Vorname Nachname" -> "Nachname, Vorname"
      var t = n.split(/\s+/); if (t.length >= 2) { var um = t.slice(-1)[0] + ", " + t.slice(0, -1).join(" "); p = personen.filter(function (x) { return x.name.toLowerCase() === um; })[0]; if (p) return p.slug; }
      p = personen.filter(function (x) { return x.name.toLowerCase().split(",")[0].trim() === n.split(",")[0].trim(); });
      return p.length === 1 ? p[0].slug : null;
    }
    var ta = h("textarea", { rows: "4", placeholder: "Je Zeile: Nachname, Vorname; 0171 1234567\noder: Vorname Nachname; +49 …" });
    var einzelName = h("select", { class: "mg-select" }, [h("option", { value: "", text: "Kollege" })].concat(personen.map(function (p) { return h("option", { value: p.slug, text: p.name }); })));
    var einzelNr = h("input", { type: "tel", placeholder: "Nummer" });
    var einzelAdr = h("input", { type: "text", placeholder: "Anschrift (optional)", maxlength: "120" });
    var formBox = h("div", { class: "mg-form" }, [
      h("div", { class: "mg-zeile" }, [einzelName, einzelNr]),
      einzelAdr,
      h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        if (!einzelName.value || !(einzelNr.value.trim() || einzelAdr.value.trim())) { meldung("Kollege und Nummer oder Anschrift wählen.", "warn"); return; }
        var p = personen.filter(function (x) { return x.slug === einzelName.value; })[0];
        speichern(kern.sb.from("telefonliste").upsert({ slug: einzelName.value, name: p ? p.name : einzelName.value,
                                                   telefon: einzelNr.value.trim(), anschrift: einzelAdr.value.trim() || null,
                                                   von: kern.profil.name || kern.profil.slug }, { onConflict: "slug" }))
          .then(function (r2) {
            if (r2 && r2.error) { meldung(fehlerText(r2.error) + (/telefonliste|anschrift/.test(r2.error.message || "") ? ", schema.sql (v24) ausführen." : ""), "warn"); return; }
            kurzMeldung("Gespeichert ✓", "gut"); neu();
          });
      } })]);

    leeren(box); kopf(); box.appendChild(skelett(1));
    telefonbuchLaden().then(function (d) {
      if (!box.isConnected) return;
      leeren(box); kopf();
      if (d.fehler) {
        box.appendChild(h("p", { class: "achtung", text: "Tabelle telefonliste fehlt, schema.sql (v14) ausführen. " + fehlerText(d.fehler) }));
        return;
      }
      var alle = telefonbuchZeilen(d);
      box.appendChild(h("p", { class: "meta", style: "margin:0 0 6px",
        text: d.liste.length + (d.liste.length === 1 ? " Nummer" : " Nummern") + " vom Betreiber"
          + (d.selbst.length ? ", dazu " + d.selbst.length + " selbst freigegeben" : "")
          + ". Alle angemeldeten Kollegen sehen die Liste im Reiter „Kollegen“; ändern kannst nur du. "
          + "Eigene Angaben der Kollegen gehen vor. Die Anschrift ist freiwillig und steht nur dort." }));
      box.appendChild(formBox);
      box.appendChild(h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { text: "Liste einfügen (mehrere auf einmal)" }), h("div", { class: "mg-form" }, [ta, h("button", { type: "button", class: "anfrage", text: "Einlesen", onclick: function () {
        var zeilen = ta.value.split(/\n/).map(function (z) { return z.trim(); }).filter(Boolean), ok = [], unklar = [];
        zeilen.forEach(function (z) { var t = z.split(/[;\t]/); if (t.length < 2) { unklar.push(z); return; } var nr = t.slice(1).join(" ").trim(), slug = slugZu(t[0]); if (!slug || !nr) { unklar.push(z); return; } var p = personen.filter(function (x) { return x.slug === slug; })[0]; ok.push({ slug: slug, name: p ? p.name : t[0].trim(), telefon: nr, von: kern.profil.name || kern.profil.slug }); });
        if (!ok.length) { meldung("Nichts erkannt. Format: Name; Nummer", "warn"); return; }
        speichern(kern.sb.from("telefonliste").upsert(ok, { onConflict: "slug" })).then(function (r2) { if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; } kurzMeldung(ok.length + " Nummern gespeichert" + (unklar.length ? ", " + unklar.length + " nicht zugeordnet: " + unklar.slice(0, 3).join(" | ") : ""), unklar.length ? "warn" : "gut"); neu(); });
      } })])]));

      var suche = h("input", { type: "search", class: "mg-suche", style: "margin-top:10px", placeholder: "Name suchen …" });
      box.appendChild(suche);
      var innen = h("div", { class: "telefon-liste" });
      box.appendChild(innen);
      function zeichne() {
        var q = suche.value.trim().toLowerCase();
        leeren(innen);
        var treffer = alle.filter(function (z) { return !q || String(z.name).toLowerCase().indexOf(q) >= 0; });
        if (!treffer.length) { innen.appendChild(h("p", { class: "leer", text: alle.length ? "Niemand gefunden." : "Noch keine Nummer eingetragen." })); return; }
        treffer.forEach(function (z) {
          var extra = [];
          extra.push(h("button", { type: "button", text: "Ändern", onclick: function () {
            einzelName.value = z.slug; einzelNr.value = z.inListe ? (z.betreiber || z.telefon) : z.telefon;
            einzelAdr.value = z.anschrift || "";
            formBox.scrollIntoView({ block: "center", behavior: "smooth" });
            einzelNr.focus();
          } }));
          if (z.inListe) extra.push(h("button", { type: "button", style: "color:var(--rot)", text: "Löschen", onclick: function weiter() {
            if (!gefragt(weiter, this, arguments)("Nummer von " + z.name + " aus der Betreiberliste löschen?")) return;
            speichern(kern.sb.from("telefonliste").delete().eq("slug", z.slug)).then(function (r) { if (ging(r)) neu(); });
          } }));
          innen.appendChild(telefonZeile(z, extra));
        });
      }
      suche.addEventListener("input", zeichne);
      zeichne();
    });
  }
  // Auswahl- und Turnierspiele haben keinen Verein, an den eine Rechnung
  // ginge: Liga DA/Auswahl, "Finale", "Spiel um Platz 3", Landesauswahlen.
  function keinVerein(name, liga) {
    if (/\bDA\b|AUSWAHL/i.test(liga || "")) return true;
    var n = String(name || "").trim();
    if (/^(Finale|Halbfinale|Spiel um|Platz \d)/i.test(n)) return true;
    return !!kern.keineVereine[vereinSchluessel(n)] || !!kern.keineVereine[vereinSchluessel(vereinHaupt(n))]
      || !!kern.keineVereine[vereinSchluessel(vereinKanon(n))];
  }
  function vereineAusDaten() {
    var gesehen = {};
    // Nur Heimvereine: an die geht die Rechnung.
    (kern.ctx.daten.spiele || []).forEach(function (s) {
      var heim = String(s.paarung || "").split(/\s+[-–]\s+/)[0];
      if (keinVerein(heim, s.liga)) return;
      var v = vereinKanon(heim);
      if (v && v.length > 2) gesehen[v] = (gesehen[v] || 0) + 1;
    });
    return Object.keys(gesehen).sort(function (a, b) { return a.localeCompare(b, "de"); });
  }
  function vereinsListe(map) {
      var ausSpielen = vereineAusDaten(), imPlan = {}, liste = [];
      ausSpielen.forEach(function (v) { imPlan[v] = true; liste.push(v); });
      // Gespeicherte Zeilen, die zu einem Verein im Plan gehoeren (alte
      // Teamnamen wie "Duesseldorfer EG U15"), stehen nicht noch einmal da.
      var imPlanSchl = {};
      ausSpielen.forEach(function (v) { imPlanSchl[vereinSchluessel(v)] = 1; });
      Object.keys(map).forEach(function (v) {
        if (!imPlan[v] && !imPlanSchl[vereinSchluessel(vereinKanon(v))]) liste.push(v);
      });
      function adr(v) { return imPlan[v] ? (vereinAnschrift(map, v) || {}) : (map[v] || {}); }
      liste.sort(function (a, b) { return a.localeCompare(b, "de"); });
      return { liste: liste, adr: adr, imPlan: imPlan };
  }
  // seite (nur auf der Seite des Vereins): { weiter, offen, weg(name) } - der
  // naechste ohne Anschrift, und wohin, wenn es den Namen nicht mehr gibt
  function vereinEintrag(v, a, imPlan, gespeichert, neu, seite) {
        function sichern(danach) {
          var schl = fSchl.value.trim();
          if (!schl) { meldung("Der Name im Spielplan darf nicht leer sein.", "warn"); return; }
          if (danach && !fStr.value.trim()) { meldung("Erst Straße und Hausnummer eintragen.", "warn"); return; }
          vereinSpeichern(schl, { name: fName.value.trim() || schl, strasse: fStr.value.trim(), plz_ort: fOrt.value.trim() }, v)
            .then(function (ok) {
              if (!ok) return;
              kern.ctx.wacheFrei(); kurzMeldung("Gespeichert ✓", "gut");
              if (danach) danach(); else if (seite && schl !== v) seite.weg(schl); else neu();
            });
        }
        var stand = a.verifiziert ? ["geprüft", "gut"] : a.strasse ? ["Vorschlag", "warn"] : null;
        var kopfText = h("span", {}, [
          h("b", { text: a.name || v }),
          h("small", { style: "display:block;color:" + (a.strasse ? "var(--dim)" : "var(--warn)"),
                       text: (a.strasse ? a.strasse + ", " + (a.plz_ort || "") : "keine Adresse")
                             + (a.von && !a.verifiziert ? " · von " + a.von : "") })]);
        var st = a.verifiziert ? [] : stimmenFuer(a);
        if (st.length) kopfText.appendChild(h("small", { class: "gut", style: "display:block",
          text: st.length + "× bestätigt: " + st.map(function (b) { return anzeigeName(b.name || "", ""); }).join(", ") }));
        if (stand) kopfText.insertBefore(h("span", { class: "merkzeichen " + stand[1], text: stand[0] }), kopfText.firstChild);
        var det = h("details", { class: "tausch" }, [h("summary", {}, [kopfText])]);
        var fSchl = h("input", { type: "text", value: v, placeholder: "Verein im Spielplan" });
        var fName = h("input", { type: "text", value: a.name || v, placeholder: "Name auf der Rechnung" });
        var fOrt = h("input", { type: "text", value: a.plz_ort || "", placeholder: "PLZ und Ort" });
        var fAdr = adressFeld({ wert: a.strasse || "", platzhalter: "Straße und Hausnummer …",
          gewaehlt: function (teil) { if (teil.plz_ort) fOrt.value = teil.plz_ort; } });
        var fStr = fAdr.feld;
        det.appendChild(h("div", { class: "mg-form" }, [
          h("label", { text: "Name im Spielplan" }), fSchl,
          h("p", { class: "meta", style: "margin:-2px 0 6px", text: imPlan
            ? "Steht so im Spielplan, daran wird die Adresse erkannt. Ändern nur, wenn der Spielplan anders schreibt."
            : "Kommt im Spielplan nicht vor, selbst angelegt." }),
          h("label", { text: "Name auf der Rechnung" }), fName,
          h("label", { text: "Anschrift" }), fAdr.box, fOrt,
          h("div", { class: "zweit", style: "margin-top:8px" }, [
            h("button", { type: "button", class: "haupt", text: "Speichern", onclick: function () { sichern(); } }),
            seite && seite.weiter && !a.strasse ? h("button", { type: "button", class: "verein-weiter", text: "Speichern und weiter", title: "Weiter zu " + seite.weiter,
              onclick: function () { sichern(function () { seite.weg(seite.weiter); }); } }) : null,
            !gespeichert ? null : h("button", { type: "button", style: "color:var(--rot)", text: "Löschen", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)("Adresse von " + (a.name || v) + " löschen? Der Verein bleibt im Spielplan.")) return;
              speichern(kern.sb.from("vereine_adressen").delete().eq("verein", v)).then(function (r) {
                if (r && r.error) { meldung(vereinFehler(r.error), "warn"); return; }
                kern.ctx.wacheFrei(); kurzMeldung("Gelöscht.", ""); if (seite && !imPlan) seite.weg(null); else neu();
              });
            } })]),
          seite && seite.weiter && !a.strasse ? h("p", { class: "meta", style: "margin:8px 0 0", text: seite.offen === 1 ? "Danach fehlt noch eine Anschrift." : "Danach fehlen noch " + seite.offen + " Anschriften." }) : null,
          a.strasse ? h("button", { type: "button", class: "anfrage", style: "margin-top:8px;width:100%",
            text: a.verifiziert ? "Prüfung zurücknehmen (wieder änderbar)" : "Anschrift bestätigen",
            onclick: function () {
              vereinSpeichern(v, { name: fName.value.trim() || v, strasse: fStr.value.trim(), plz_ort: fOrt.value.trim(),
                                   verifiziert: !a.verifiziert })
                .then(function (ok) { if (ok) { kurzMeldung(a.verifiziert ? "Wieder änderbar." : "Geprüft ✓ Kollegen können sie jetzt nicht mehr ändern.", "gut"); neu(); } });
            } }) : h("p", { class: "meta", style: "margin:8px 0 0", text: "Erst eine Anschrift eintragen, dann lässt sie sich bestätigen." }),
          // Fassung 343: ein Turnier- oder Auswahlteam bekommt keine
          // Rechnung - bis dahin stand es fuer immer als Luecke da
          imPlan && !a.strasse ? h("button", { type: "button", class: "mg-neben", style: "margin-top:8px;width:100%",
            text: "Bekommt keine Rechnung: ignorieren", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)(v + " ignorieren? Er fehlt dann nicht mehr in der Pflege und im Pflege-Push. Zurück geht es unten unter „Ignoriert“.")) return;
              speichern(kern.sb.from("vereine_ignoriert").upsert({ verein: v, angelegt_von: kern.session.user.id }, { onConflict: "verein" })).then(function (r) {
                if (r && r.error) { meldung(/vereine_ignoriert/.test(r.error.message || "") ? "Ignorieren geht nach schema.sql (v76)." : fehlerText(r.error), "warn"); return; }
                kern.ctx.wacheFrei(); kurzMeldung("Ignoriert ✓", "gut"); if (seite) seite.weg(seite.weiter); else neu();
              });
            } }) : null
        ]));
        return det;
  }
  function vereinsAdressenRendern(box) {
    function neu() { kern.vereinAdressen = null; leeren(box); vereinsAdressenRendern(box); }
    leeren(box); box.appendChild(h("h4", {}, [ikone("i-pin"), " Vereinsanschriften"]));
    box.appendChild(hilfe("Name und Anschrift stehen auf der Gebührenabrechnung. Kollegen können Anschriften vorschlagen; "
      + "bestätigte lassen sich nur noch hier ändern. Welche Halle zu einem Verein gehört, steht unter „Hallen und Zuordnung“."));

    // Verein von Hand anlegen - fuer alles, was nicht im Spielplan steht
    var nVerein = h("input", { type: "text", placeholder: "Verein, wie er im Spielplan steht" });
    var nName = h("input", { type: "text", placeholder: "Name für Rechnungen (optional)" });
    var nOrt = h("input", { type: "text", placeholder: "PLZ und Ort" });
    // Adresse aus der Liste waehlen - PLZ und Ort fuellen sich dann selbst
    var nAdr = adressFeld({ platzhalter: "Straße und Hausnummer …",
      gewaehlt: function (teil) { if (teil.plz_ort) nOrt.value = teil.plz_ort; } });
    var nStr = nAdr.feld;
    box.appendChild(h("details", { class: "tausch" }, [
      h("summary", { class: "neu-anlegen", text: "Verein anlegen" }),
      h("div", { class: "mg-form" }, [nVerein, nName, nAdr.box, nOrt,
        h("button", { type: "button", class: "anfrage", text: "Anlegen", onclick: function () {
          var v = nVerein.value.trim();
          if (!v) { meldung("Bitte den Vereinsnamen eintragen.", "warn"); return; }
          vereinSpeichern(v, { name: nName.value.trim() || v, strasse: nStr.value.trim(), plz_ort: nOrt.value.trim() })
            .then(function (ok) { if (ok) { kurzMeldung("Angelegt ✓", "gut"); neu(); } });
        } })])]));

    var ta = h("textarea", { rows: "4", placeholder: "Je Zeile: Verein; Straße und Nr.; PLZ Ort" });
    var mehrere = h("details", { class: "tausch" }, [
      h("summary", { text: "Mehrere auf einmal" }),
      h("div", { class: "mg-form" }, [ta, h("button", { type: "button", class: "anfrage", text: "Einlesen", onclick: function () {
        var zeilen = ta.value.split(/\n/).map(function (z) { return z.trim(); }).filter(Boolean);
        var sammlung = [], unklar = [];
        zeilen.forEach(function (z) {
          var t = z.split(";");
          if (t.length < 3) { unklar.push(z); return; }
          sammlung.push({ verein: t[0].trim(), name: t[0].trim(), strasse: t[1].trim(), plz_ort: t.slice(2).join(";").trim(),
                          angelegt_von: kern.session.user.id, geaendert: new Date().toISOString() });
        });
        if (!sammlung.length) { meldung("Nichts erkannt. Format: Verein; Straße; PLZ Ort", "warn"); return; }
        speichern(kern.sb.from("vereine_adressen").upsert(sammlung, { onConflict: "verein" })).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
          kurzMeldung(sammlung.length + " Adressen gespeichert" + (unklar.length ? ", " + unklar.length + " unklar" : "") + " ✓", "gut");
          ta.value = ""; neu();
        });
      } })])
    ]);
    box.appendChild(mehrere);
    // Vorschlagsliste aus dem Verzeichnis des EHV NRW - schreibt nur dorthin,
    // wo noch keine Adresse steht, und ruehrt Geaendertes nicht an.
    mehrere.appendChild(h("p", { class: "meta", style: "margin:6px 0 8px" }, [
      h("button", { type: "button", class: "textknopf", text: "Vorschläge aus dem EHV-Verzeichnis einlesen", onclick: function () {
        holeJson("vereine-vorschlag.json", null).then(function (v) {
          if (!v || !v.vereine) { meldung("Vorschlagsliste nicht gefunden.", "warn"); return; }
          return vereinAdressenLaden().then(function weiter(map) {
            var offen = v.vereine.filter(function (x) { return !map[x.verein]; });
            if (!offen.length) { kurzMeldung("Alle Vereine haben schon eine Adresse.", ""); return; }
            if (!gefragt(weiter, this, arguments)(offen.length + " Adressen aus dem EHV-Verzeichnis übernehmen? Vorhandene bleiben unberührt.")) return;
            var zeilen = offen.map(function (x) {
              return { verein: x.verein, name: x.name, strasse: x.strasse, plz_ort: x.plz_ort,
                       angelegt_von: kern.session.user.id, geaendert: new Date().toISOString() };
            });
            return speichern(kern.sb.from("vereine_adressen").upsert(zeilen, { onConflict: "verein" })).then(function (r) {
              if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
              kurzMeldung(zeilen.length + " Adressen übernommen ✓ Bitte einmal prüfen.", "gut");
              neu();
            });
          });
        });
      } })]));

    var suche = h("input", { type: "search", class: "mg-suche", placeholder: "Verein suchen …" });
    box.appendChild(suche);
    var zaehlZeile = h("p", { class: "meta", style: "margin:8px 0 6px", text: "" });
    var nurOffenAn = false, nurOhneAn = kern.adressenNurOhneVorwahl;
    kern.adressenNurOhneVorwahl = false;
    box.appendChild(zaehlZeile);
    var innen = h("div", { class: "verein-liste" }, [skelett(1)]);
    box.appendChild(innen);

    vereinAdressenLaden().then(function (map) {
      if (!box.isConnected) return;
      var vl = vereinsListe(map), liste = vl.liste, adr = vl.adr, imPlan = vl.imPlan;
      var ohne = liste.filter(function (v) { return !adr(v).strasse; }).length;
      var offen = liste.filter(function (v) { return adr(v).strasse && !adr(v).verifiziert; }).length;
      zaehlZeile.textContent = "Anschrift hinterlegt bei " + (liste.length - ohne) + " von " + liste.length + " Vereinen"
        + (ohne ? ", " + ohne + " ohne" : "") + (offen ? ", " + offen + " zu prüfen" : "") + ".";
      var nurOffen = h("label", { class: "schalter", style: "margin:0 0 8px" }, [
        (function () { var c = h("input", { type: "checkbox" }); c.addEventListener("change", function () { nurOffenAn = c.checked; zeichne(); }); return c; })(),
        " nur ungeprüfte Vorschläge"]);
      if (offen) zaehlZeile.parentNode.insertBefore(nurOffen, zaehlZeile.nextSibling);
      // Was fehlt, ist die Arbeit - es stand bisher verstreut zwischen
      // allen Vereinen mit Anschrift.
      nurOhneAn = nurOhneAn && ohne > 0;
      var nurOhne = h("label", { class: "schalter", style: "margin:0 0 8px" }, [
        (function () { var c = h("input", { type: "checkbox" }); c.checked = nurOhneAn; c.addEventListener("change", function () { nurOhneAn = c.checked; zeichne(); }); return c; })(),
        " nur Vereine ohne Anschrift (" + ohne + ")"]);
      if (ohne) zaehlZeile.parentNode.insertBefore(nurOhne, zaehlZeile.nextSibling);

      function zeichne() {
        var q = suche.value.trim().toLowerCase();
        var treffer = liste.filter(function (v) {
          var a = adr(v);
          if (nurOffenAn && !(a.strasse && !a.verifiziert)) return false;
          if (nurOhneAn && a.strasse) return false;
          if (!q) return true;
          return (v + " " + (a.name || "") + " " + (a.plz_ort || "")).toLowerCase().indexOf(q) >= 0;
        });
        leeren(innen);
        if (!treffer.length) { innen.appendChild(h("p", { class: "leer", text: "Kein Verein gefunden." })); return; }
        treffer.forEach(function (v) { innen.appendChild(vereinEintrag(v, adr(v), !!imPlan[v], !!map[v], neu)); });
      }
      suche.addEventListener("input", zeichne);
      zeichne();
      if (kern.vereineIgnoriert.length) {
        var ign = h("details", { class: "tausch", style: "margin-top:10px" }, [
          h("summary", { text: "Ignoriert (" + kern.vereineIgnoriert.length + ")" }),
          h("p", { class: "meta", style: "margin:4px 0 6px", text: "Bekommen keine Rechnung und fehlen nicht in der Pflege." })]);
        kern.vereineIgnoriert.slice().sort(function (x, y) { return x.localeCompare(y, "de"); }).forEach(function (v) {
          ign.appendChild(h("div", { class: "mg-zeile" }, [h("span", { text: v }),
            h("button", { type: "button", class: "textknopf", text: "Wieder aufnehmen", onclick: function () {
              speichern(kern.sb.from("vereine_ignoriert").delete().eq("verein", v)).then(function (r) {
                if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
                kurzMeldung("Wieder aufgenommen ✓", "gut"); neu();
              });
            } })]));
        });
        box.appendChild(ign);
      }
    });
  }

  // Admin -> Speicher: reicht der Free Plan noch, und laeuft die Sicherung?
  // Die Grenzen stehen hier als Zahlen, weil die App sie nicht abfragen
  // kann - Supabase verraet sie nur im eigenen Dashboard.
  var FREI_DB = 500 * 1024 * 1024;        // 500 MB Datenbank
  var FREI_BUCKET = 1024 * 1024 * 1024;   // 1 GB fuer Dateien

  function speicherRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-note"), " Speicher und Sicherung"]));
    box.appendChild(hilfe("Der Free Plan von Supabase gibt 500 MB Datenbank und 1 GB für Dateien. "
      + "Supabase sichert davon nichts automatisch. Das macht der Workflow einmal am Tag."));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);

    // Zeilen zaehlen, ohne sie zu laden: head + count bringt nur die Zahl
    var TABELLEN = ["profile", "einsaetze", "spielnotizen", "spielkommentare", "kontakte",
                    "gesuche", "angebote", "mitfahrten", "spiele_archiv", "rechnungen",
                    "push_abos", "push_gesendet", "telefonliste", "spiel_korrekturen"];
    var zaehlung = TABELLEN.map(function (t) {
      // "*" statt "id": kontakte, telefonliste und andere haben keine Spalte id,
      // jede Anfrage stand als Fehler im Protokoll von Supabase
      return kern.sb.from(t).select("*", { count: "exact", head: true })
        .then(function (r) { return { t: t, n: r && r.count != null ? r.count : null }; })
        .catch(function () { return { t: t, n: null }; });
    });

    Promise.all([
      Promise.all(zaehlung),
      kern.sb.from("sicherung_lauf").select("*").order("zeitpunkt", { ascending: false }).limit(1)
        .then(function (r) { return r; }).catch(function (e) { return { error: e }; }),
      kern.sb.from("einsaetze").select("belege").then(function (r) { return r; }).catch(function (e) { return { error: e }; }),
      // Gemessen statt geschaetzt (v64). Fehlt die Funktion, bleibt es bei
      // den Schaetzungen weiter unten.
      Promise.resolve(kern.sb.rpc("speicher_stand")).then(function (r) { return r && !r.error ? r.data : null; }, function () { return null; }),
      Promise.resolve(kern.sb.rpc("speicher_je_person")).then(function (r) { return r && !r.error ? (r.data || []) : null; }, function () { return null; }),
      Promise.resolve(kern.sb.from("datei_sicherung").select("*").order("zeitpunkt", { ascending: false }).limit(1))
        .then(function (r) { return r && !r.error ? (r.data || []) : null; }, function () { return null; })
    ]).then(function (erg) {
      if (!box.isConnected) return;
      leeren(innen);
      var zahlen = erg[0], letzte = (erg[1] && erg[1].data && erg[1].data[0]) || null, alleE = erg[2], gemessen = erg[3];
      if (gemessen && gemessen.datenbank != null) {
        innen.appendChild(h("h4", { style: "margin:0 0 4px", text: "Gemessen" }));
        innen.appendChild(h("p", { class: "meta", style: "margin:0 0 4px", text: "Datenbank " + kb(gemessen.datenbank)
          + " von 500 MB (" + Math.round(gemessen.datenbank / FREI_DB * 100) + " %)" }));
        innen.appendChild(balken(gemessen.datenbank / FREI_DB));
        innen.appendChild(h("p", { class: "meta", style: "margin:8px 0 4px", text: "Dateien " + kb(gemessen.dateien || 0)
          + " von 1 GB (" + Math.round((gemessen.dateien || 0) / FREI_BUCKET * 100) + " %), "
          + (gemessen.dateien_anzahl || 0) + " Dateien" }));
        innen.appendChild(balken((gemessen.dateien || 0) / FREI_BUCKET));
        innen.appendChild(h("p", { class: "meta", style: "margin:6px 0 14px", text:
          "Ab 80 % legt die tägliche Sicherung ein Issue an, mit Mail von GitHub." }));
      }

      // --- je Person (v69): wo der Platz fuer Dateien hingeht
      innen.appendChild(h("h4", { style: "margin:0 0 4px", text: "Dateien je Person" }));
      innen.appendChild(speicherJePerson(erg[4]));

      // --- Sicherung
      innen.appendChild(h("h4", { style: "margin:0 0 4px", text: "Letzte Sicherung" }));
      if (erg[1] && erg[1].error) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle sicherung_lauf fehlt: schema.sql (v37) einspielen." }));
      } else if (!letzte) {
        innen.appendChild(h("p", { class: "achtung", text: "Noch keine Sicherung protokolliert. Die erste kommt beim nächsten Lauf des Workflows." }));
      } else {
        var alt = (Date.now() - new Date(letzte.zeitpunkt).getTime()) / 86400000;
        innen.appendChild(h("div", { class: "status-liste", style: "padding:0" }, [
          h("div", { class: "sperre" }, [h("span", { text: "Stand" }),
            h("span", { class: alt > 2 ? "achtung" : "meta", text: seitText(letzte.zeitpunkt) })]),
          h("div", { class: "sperre" }, [h("span", { text: "Umfang" }),
            h("span", { class: "meta", text: letzte.tabellen + " Tabellen · " + letzte.zeilen + " Zeilen · " + kb(letzte.bytes) })])]));
        if (letzte.fehler) innen.appendChild(h("p", { class: "achtung", text: "Nicht gelesen: " + letzte.fehler }));
        if (alt > 2) innen.appendChild(h("p", { class: "achtung", text: "Die letzte Sicherung ist älter als zwei Tage. Läuft der Workflow noch?" }));
      }

      // --- Sicherung der Dateien (v93), einmal die Woche
      innen.appendChild(h("h4", { style: "margin:14px 0 4px", text: "Belege, Scans und Fotos gesichert" }));
      var ds = erg[5] && erg[5][0];
      if (!erg[5]) innen.appendChild(h("p", { class: "achtung", text: "Tabelle datei_sicherung fehlt: schema.sql (v93) einspielen. Gesichert wird trotzdem." }));
      else if (!ds) innen.appendChild(h("p", { class: "meta", text: "Noch kein Lauf gemeldet. Er kommt sonntags." }));
      else {
        var dsAlt = (Date.now() - new Date(ds.zeitpunkt).getTime()) / 86400000 > 10;
        innen.appendChild(h("div", { class: "status-liste", style: "padding:0" }, [
          h("div", { class: "sperre" }, [h("span", { text: "Stand" }), h("span", { class: dsAlt ? "achtung" : "meta", text: seitText(ds.zeitpunkt) })]),
          h("div", { class: "sperre" }, [h("span", { text: "Umfang" }), h("span", { class: "meta", text: ds.dateien + (ds.dateien === 1 ? " Datei · " : " Dateien · ") + kb(ds.bytes) })])]));
        if (ds.fehler) innen.appendChild(h("p", { class: "achtung", text: "Nicht vollständig: " + ds.fehler }));
        if (dsAlt) innen.appendChild(h("p", { class: "achtung", text: "Älter als zehn Tage. Läuft „Dateien sichern“ bei GitHub noch?" }));
      }
      innen.appendChild(h("p", { class: "meta", style: "margin:6px 0 0", text: "Verschlüsselt bei GitHub, 90 Tage lang. Was jemand löscht, ist danach auch dort weg." }));

      // --- Dateien
      innen.appendChild(h("h4", { style: "margin:14px 0 4px", text: "Belege" }));
      var belegN = 0;
      if (alleE && alleE.data) alleE.data.forEach(function (z) { belegN += (z.belege || []).length; });
      // Die Groesse kennt nur Supabase. Aus der App laesst sich nur zaehlen,
      // wie viele Dateien haengen - die Rechnung darunter ist eine Schaetzung.
      var geschaetzt = belegN * 300 * 1024;
      innen.appendChild(h("p", { class: "meta", style: "margin:0", text:
        belegN + (belegN === 1 ? " Beleg" : " Belege") + " hinterlegt. Fotos werden vor dem Hochladen auf etwa 300 KB gerechnet, "
        + "das wären rund " + kb(geschaetzt) + " von 1 GB. PDF gehen ungerechnet durch (bis 10 MB), die genaue Zahl steht nur im Supabase-Dashboard." }));
      innen.appendChild(balken(geschaetzt / FREI_BUCKET));

      // --- Zeilen
      innen.appendChild(h("h4", { style: "margin:14px 0 4px", text: "Zeilen je Tabelle" }));
      var gesamt = 0;
      zahlen.forEach(function (z) { if (z.n) gesamt += z.n; });
      // Grob gerechnet: eine Zeile belegt selten mehr als ein halbes KB
      innen.appendChild(h("p", { class: "meta", style: "margin:0 0 6px", text:
        gesamt + " Zeilen in den gezählten Tabellen, grob " + kb(gesamt * 512) + " von 500 MB." }));
      innen.appendChild(balken(gesamt * 512 / FREI_DB));
      var einzeln = zahlen.filter(function (z) { return z.n; }).sort(function (a, b) { return b.n - a.n; });
      if (einzeln.length) {
        var det = h("details", { class: "tausch", style: "margin-top:8px" }, [h("summary", { text: "Einzeln" })]);
        einzeln.forEach(function (z) {
          det.appendChild(h("div", { class: "sperre" }, [h("span", { text: z.t }), h("span", { class: "meta", text: String(z.n) })]));
        });
        innen.appendChild(det);
      }

      innen.appendChild(h("p", { class: "meta", style: "margin:10px 0 0", text:
        "Ein Projekt im Free Plan schläft nach einer Woche ohne Zugriff ein. Das passiert hier nicht, "
        + "weil der Workflow stündlich schreibt." }));
    });
  }

  var BUCKET_NAMEN = { belege: "Belege", dokumente: "Dokumente", avatare: "Profilbilder", profilbilder: "Profilbilder" };
  function speicherJePerson(zeilen) {
    var box = h("div", { class: "speicher-personen" });
    if (!zeilen) { box.appendChild(h("p", { class: "meta", style: "margin:0 0 14px", text: "Fehlt noch: schema.sql (v69) einspielen." })); return box; }
    if (!zeilen.length) { box.appendChild(h("p", { class: "meta", style: "margin:0 0 14px", text: "Noch keine Dateien hochgeladen." })); return box; }
    var je = {};
    zeilen.forEach(function (z) {
      var k = z.uid || "-";
      var p = je[k] || (je[k] = { name: z.uid ? anzeigeName(z.anzeige || "Ohne Namen") : "Ohne Konto (gelöscht)", bytes: 0, anzahl: 0, teile: {} });
      var b = Number(z.bytes) || 0;
      p.bytes += b; p.anzahl += Number(z.anzahl) || 0; p.teile[z.bucket] = (p.teile[z.bucket] || 0) + b;
    });
    var reihe = Object.keys(je).map(function (k) { return je[k]; }).sort(function (a, b) { return b.bytes - a.bytes; });
    var gesamt = 0; reihe.forEach(function (p) { gesamt += p.bytes; });
    var hoch = reihe[0].bytes || 1;
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text: reihe.length + (reihe.length === 1 ? " Person" : " Personen") + " · zusammen " + kb(gesamt)
      + (reihe.length > 1 && gesamt ? " · am meisten: " + reihe[0].name + " (" + Math.round(reihe[0].bytes / gesamt * 100) + " %)" : "") }));
    reihe.forEach(function (p, i) {
      var teile = Object.keys(p.teile).sort(function (a, b) { return p.teile[b] - p.teile[a]; })
        .map(function (b) { return (BUCKET_NAMEN[b] || b) + " " + kb(p.teile[b]); }).join(" · ");
      box.appendChild(h("div", { class: "speicher-person" + (i >= 8 ? " versteckt" : "") }, [
        h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: p.name }), h("small", { class: "meta", style: "display:block", text: teile })]),
          h("span", { class: "meta", text: kb(p.bytes) + " · " + p.anzahl + (p.anzahl === 1 ? " Datei" : " Dateien") })]),
        h("div", { class: "mg-balken" }, [h("i", { style: "width:" + Math.max(1, Math.round(p.bytes / hoch * 100)) + "%" })])]));
    });
    if (reihe.length > 8) {
      var alle = h("button", { type: "button", class: "textknopf", text: "Alle " + reihe.length + " zeigen", onclick: function () {
        [].forEach.call(box.querySelectorAll(".speicher-person.versteckt"), function (x) { x.classList.remove("versteckt"); }); alle.remove(); } });
      box.appendChild(alle);
    }
    box.lastChild.style.marginBottom = "14px";
    return box;
  }
  function kb(n) {
    if (n == null) return "?";
    if (n < 1024 * 1024) return Math.round(n / 1024) + " KB";
    return (n / 1024 / 1024).toFixed(n < 100 * 1024 * 1024 ? 1 : 0) + " MB";
  }
  function balken(anteil) {
    var p = Math.max(1, Math.min(100, Math.round((anteil || 0) * 100)));
    return h("div", { class: "mg-balken" + (p > 80 ? " voll" : "") }, [h("i", { style: "width:" + p + "%" })]);
  }

  // Admin -> Push: kommt an, was die App verschickt? Der Workflow legt nach
  // jedem Lauf eine Zeile mit Zahlen ab (Schema v35) - keine Namen, keine
  // Adressen. Hier steht, was daraus geworden ist.
  function pushLaufRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-bell"), " Push"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Nach jedem Lauf hält der Workflow fest, wie viele Geräte angemeldet waren, wie viele Nachrichten "
      + "rausgingen und wie viele Abos tot waren. Tote Abos sind normal: App gelöscht oder Mitteilungen abgestellt." }));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    var geraeteBox = h("div", {});
    box.appendChild(geraeteBox);
    pushVersionenRendern(geraeteBox);
    speichern(kern.sb.from("push_lauf").select("*").order("zeitpunkt", { ascending: false }).limit(30)).then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      if (r && r.error) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle push_lauf fehlt, schema.sql (v35) ausführen. " + fehlerText(r.error) }));
        return;
      }
      var liste = (r && r.data) || [];
      if (!liste.length) {
        innen.appendChild(h("p", { class: "leer", text: "Noch kein Lauf protokolliert. Die erste Zeile kommt mit dem nächsten Durchgang." }));
        return;
      }
      var letzte = liste[0];
      var summe = liste.reduce(function (a2, z) {
        a2.gesendet += z.gesendet || 0; a2.tot += z.tot || 0; a2.fehler += z.fehler || 0; return a2;
      }, { gesendet: 0, tot: 0, fehler: 0 });

      var kopf = h("div", { class: "status-liste", style: "padding:0" });
      function zeile(was, wert, art) {
        kopf.appendChild(h("div", { class: "sperre" }, [
          h("span", { text: was }), h("span", { class: art || "meta", text: wert })]));
      }
      var her = Math.round((Date.now() - new Date(letzte.zeitpunkt).getTime()) / 60000);
      zeile("Letzter Lauf", her < 2 ? "gerade eben" : her < 90 ? "vor " + her + " Min." : seitText(letzte.zeitpunkt));
      zeile("Angemeldete Geräte", String(letzte.geraete || 0));
      zeile("Nachrichten (30 Tage)", String(summe.gesendet));
      zeile("Tote Abos entfernt", String(summe.tot), summe.tot ? "meta" : "meta");
      zeile("Fehlversuche", String(summe.fehler), summe.fehler ? "achtung" : "meta");
      innen.appendChild(kopf);

      if (summe.fehler) {
        innen.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text:
          "Fehlversuche sind Nachrichten, die der Push-Dienst nicht angenommen hat, meist ein kurzer Aussetzer. "
          + "Bleibt die Zahl hoch, stimmt etwas mit den Schlüsseln nicht (VAPID im Workflow)." }));
      }
      if (!letzte.geraete) {
        innen.appendChild(h("p", { class: "meta", style: "margin:8px 0 0", text:
          "Kein Gerät angemeldet. Push muss jeder für sich einschalten, unter Einstellungen, und die App muss dafür auf dem Home-Bildschirm liegen." }));
      }

      var det = h("details", { class: "tausch", style: "margin-top:10px" }, [
        h("summary", { text: "Die letzten " + liste.length + " Läufe" })]);
      liste.forEach(function (z) {
        var d = new Date(z.zeitpunkt);
        det.appendChild(h("div", { class: "sperre" }, [
          h("span", { text: datumLang(d).replace(/(\d{2}\.\d{2})\.\d{4}/, "$1.") + " " + uhr(d) }),
          h("span", { class: "meta", text: (z.gesendet || 0) + " gesendet"
            + (z.tot ? " · " + z.tot + " tot" : "")
            + (z.fehler ? " · " + z.fehler + " Fehler" : "")
            + (z.hinweis ? " · " + z.hinweis : "") })]));
      });
      innen.appendChild(det);
    });
  }

  // Version 1.10: welche Version auf welchem Geraet laeuft. Die App meldet
  // sie am eigenen Push-Abo (versionMelden in mitglieder.js); die Funktion
  // gibt nur Konto, Geraet und Version heraus, Endpunkt und Schluessel
  // bleiben in der Tabelle (v89).
  function versionWert(v) { var t = String(v || "").split("."); return (parseInt(t[0], 10) || 0) * 1000 + (parseInt(t[1], 10) || 0); }
  function pushVersionenRendern(ziel) {
    ziel.appendChild(h("h4", { style: "margin-top:18px" }, [ikone("i-check"), " Geräte und Version"]));
    var innen = h("div", {}, [skelett(1)]);
    ziel.appendChild(innen);
    Promise.all([speichern(kern.sb.rpc("push_versionen")), speichern(kern.sb.from("profile").select("id,slug,name"))]).then(function (r) {
      if (!ziel.isConnected) return;
      leeren(innen);
      if (!r[0] || r[0].error) {
        spalteFehlt("push_versionen", 89, "Admin → Push: Version je Gerät");
        innen.appendChild(h("p", { class: "meta", text: "Braucht schema.sql bis v89. Danach meldet jedes Gerät seine Version beim nächsten Start." }));
        return;
      }
      var namen = {}, laeuft = String((kern.ctx && kern.ctx.fassung) || ""), jetzt = versionWert(laeuft);
      ((r[1] && r[1].data) || []).forEach(function (p) { namen[p.id] = anzeigeName(p.name, p.slug); });
      var liste = (r[0].data || []).slice();
      if (!liste.length) { innen.appendChild(h("p", { class: "leer", text: "Noch kein Gerät mit Push." })); return; }
      liste.sort(function (a, b) {
        return versionWert(a.app_version) - versionWert(b.app_version) || String(namen[a.uid] || "").localeCompare(String(namen[b.uid] || ""), "de");
      });
      var ohne = liste.filter(function (g) { return !g.app_version; }).length;
      var alt = liste.filter(function (g) { return g.app_version && versionWert(g.app_version) < jetzt; }).length;
      innen.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text: liste.length + (liste.length === 1 ? " Gerät: " : " Geräte: ")
        + [(liste.length - ohne - alt) + " auf " + laeuft, alt ? alt + " älter" : "", ohne ? ohne + " noch ohne Meldung" : ""].filter(Boolean).join(", ")
        + ". Ältere stehen oben. Gemeldet wird beim Start der App, höchstens einmal am Tag." }));
      var tab = h("div", { class: "status-liste", style: "padding:0" });
      liste.forEach(function (g) {
        var veraltet = g.app_version && versionWert(g.app_version) < jetzt;
        tab.appendChild(h("div", { class: "sperre" }, [
          h("span", { text: (namen[g.uid] || "Ohne Namen") + (g.geraet ? " · " + g.geraet : "") }),
          h("span", { class: veraltet ? "achtung" : "meta", text: (g.app_version || "–") + (g.zuletzt ? " · " + seitText(g.zuletzt) : "") })]));
      });
      innen.appendChild(tab);
      // Version 1.20 (Beta "alte_geraete"): der Workflow schickt allen
      // Geraeten unter dieser Version einen Push "bitte einmal oeffnen" (v90)
      if ((alt || ohne) && kern.ctx && kern.ctx.funktion && kern.ctx.funktion("alte_geraete") && istAdminAn()) {
        var erinnern = h("button", { type: "button", class: "anfrage zweit", style: "margin-top:10px", onclick: function weiter() {
          if (!gefragt(weiter, this, arguments)({ titel: "Alte Geräte erinnern?", text: (alt + ohne) + " Geräte bekommen beim nächsten Lauf (höchstens eine Stunde) einen Push: „Öffne die App einmal kurz, dann lädt sie Version " + laeuft.replace(/^v/, "") + ".“", ja: "Erinnern" })) return;
          erinnern.disabled = true;
          kern.sb.from("push_neuladen").insert({ mindest: laeuft.replace(/^v/, "") }).then(function (r2) {
            if (r2.error) { erinnern.disabled = false; spalteFehlt("push_neuladen", 90, "Admin → Push: alte Geräte erinnern"); meldung("Braucht schema.sql bis v90. " + fehlerText(r2.error), "warn"); return; }
            kurzMeldung("Vorgemerkt ✓ – geht mit dem nächsten Lauf raus", "gut");
            erinnern.childNodes[1].textContent = "Vorgemerkt";
          });
        } }, [ikone("i-bell"), "Alte Geräte erinnern"]);
        var bm = kern.ctx.betaMarke ? kern.ctx.betaMarke("alte_geraete") : null; if (bm) erinnern.appendChild(bm);
        innen.appendChild(erinnern);
      }
    });
  }

  // Admin -> Korrekturen: alles, was du an Spielen von Hand geaendert hast.
  // Auf der Spielseite sieht man immer nur eines - hier steht, was insgesamt
  // von esrw.de abweicht, damit nichts vergessen liegen bleibt.
  // Korrekturen haengen an kennungVon() - heute die Spiel-Id (ein Hash),
  // frueher "Beginn|Paarung". Bis Fassung 290 zerlegte die Liste nur die
  // alte Form: echte Eintraege hiessen "3f9a…", ohne Datum, und rutschten
  // nie unter "Aelter als 30 Tage".
  function spielZurKennung(kennung) {
    var t = String(kennung || "").split("|"), treffer = null;
    function pruefe(s) {
      if (treffer || !s) return;
      if (s.id === kennung || s.kennung === kennung || (t.length > 1 && s.beginn === t[0] && s.paarung === t[1])) treffer = s;
    }
    ((kern.ctx && kern.ctx.daten && kern.ctx.daten.spiele) || []).forEach(pruefe);
    (kern.dbArchiv || []).forEach(pruefe);
    if (!treffer && t.length > 1) treffer = { beginn: t[0], paarung: t[1], alt: true };
    return treffer;
  }
  function korrekturenRendern(box) {
    function neu() { leeren(box); korrekturenRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-note"), " Korrekturen"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Was du an einzelnen Spielen geändert hast: Halle, Bully, Treffpunkt, Hinweis, Absage, Gespann. "
      + "Das gilt auch nach dem nächsten Lauf von esrw.de, bis du es hier oder auf der Spielseite verwirfst." }));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    speichern(kern.alleSeiten(function () { return kern.sb.from("spiel_korrekturen").select("*").order("kennung"); })).then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      if (r && r.error) { innen.appendChild(h("p", { class: "achtung", text: fehlerText(r.error) })); return; }
      var liste = (r && r.data) || [];
      if (!liste.length) { innen.appendChild(h("p", { class: "leer", text: "Nichts geändert, alles kommt von esrw.de." })); return; }
      // Korrekturen fuer laengst gespielte Partien bleiben stehen - sie
      // gehoeren zum Archiv. Sie stehen nur nicht mehr im Weg.
      var grenze = Date.now() - 30 * 86400000;
      function frisch(k) {
        var s = spielZurKennung(k.kennung);
        var d = s && s.beginn ? new Date(s.beginn).getTime() : NaN;
        return isNaN(d) || d >= grenze;
      }
      var aktuell = liste.filter(frisch), aelter = liste.filter(function (k) { return !frisch(k); });
      if (!aktuell.length) innen.appendChild(h("p", { class: "leer", text: "Nichts Aktuelles geändert." }));
      var altBox = null;
      if (aelter.length) {
        altBox = h("details", { class: "tausch", style: "margin-top:10px" }, [
          h("summary", { text: "Älter als 30 Tage (" + aelter.length + ")" }),
          h("p", { class: "meta", style: "margin:6px 0 0", text: "Bleiben in Kraft und im Archiv. Nur ausgeblendet, damit die Liste übersichtlich bleibt." })
        ]);
      }
      aktuell.concat(aelter).forEach(function (k, nr) {
        var teile = [];
        if (k.abgesagt) teile.push("abgesagt");
        if (k.halle) teile.push("Halle: " + k.halle);
        if (k.beginn) teile.push("Bully geändert");
        if (k.treffpunkt) teile.push("Treffpunkt geändert");
        if (k.hinweis) teile.push("Hinweis");
        if (k.besetzung && k.besetzung.length) {
          teile.push("Gespann: " + k.besetzung.map(function (b) { return (b.name || "").split(",")[0]; }).join(", "));
        }
        if (k.geloescht) teile.push("gelöscht");
        var sp = spielZurKennung(k.kennung);
        var titel = sp ? (sp.liga ? sp.liga + ": " : "") + sp.paarung : "Spiel nicht mehr im Spielplan";
        var t = [null, titel];
        var wann = sp && sp.beginn ? new Date(sp.beginn) : null;
        var z = h("div", { class: "konto-zeile" }, [
          h("div", { class: "konto-kopf" }, [
            h("b", { text: titel }),
            teile.length ? h("span", { class: "merkzeichen gut", text: teile.length + (teile.length === 1 ? " Änderung" : " Änderungen") }) : null
          ]),
          h("small", { text: (wann && !isNaN(wann) ? datumLang(wann).replace(/(\d{2}\.\d{2})\.\d{4}/, "$1.") + " · " : "") + (teile.join(" · ") || "ohne Inhalt") }),
          k.von ? h("small", { text: "von " + k.von }) : null,
          h("span", { class: "zweit-klein" }, [
            sp ? h("a", { class: "textknopf", href: "#spiel/" + encodeURIComponent(k.kennung), text: "Zum Spiel" }) : null,
            k.besetzung && k.besetzung.length ? h("button", { type: "button", class: "textknopf", text: "Gespann freigeben", onclick: function () {
              speichern(kern.sb.from("spiel_korrekturen").update({ besetzung: null }).eq("kennung", k.kennung)).then(function (r2) {
                if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
                kurzMeldung("Freigegeben, esrw.de gilt wieder.", "gut"); neu();
              });
            } }) : null,
            h("button", { type: "button", class: "textknopf", style: "color:var(--rot)", text: "Ganz verwerfen", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)("Alle Änderungen an „" + (t[1] || k.kennung) + "“ verwerfen?")) return;
              speichern(kern.sb.from("spiel_korrekturen").delete().eq("kennung", k.kennung)).then(function (r2) {
                if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
                kurzMeldung("Verworfen.", ""); neu();
              });
            } })
          ])
        ]);
        (nr < aktuell.length ? innen : altBox).appendChild(z);
      });
      if (altBox) innen.appendChild(altBox);
    });
  }

  // Admin -> Spielzeiten: was an der Bande zaehlt. Eine Startfassung liegt
  // als Datei in der App und laesst sich mit einem Tipp uebernehmen.
  function spielzeitenRendern(box) {
    function neu() { leeren(box); spielzeitenRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-clock"), " Spielzeiten"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Drittel, Pausen, Verlängerung und Penaltyschießen je Liga. Alle angemeldeten Kollegen sehen sie unter Regeln, "
      + "ändern kannst nur du. Leere Felder tauchen in der App nicht auf." }));

    // Fassung 339 (v75): je Saison eine Zeile. Fehlt die Spalte noch,
    // speichert das Formular wie vorher ohne sie.
    var felder = [["saison", "Saison, etwa 2026/27"], ["liga", "Liga (Name, eindeutig je Saison)"], ["gruppe", "Gruppe, etwa Herren oder Nachwuchs"],
                  ["spielzeit", "Spielzeit"], ["pause", "Pause"], ["verlaengerung", "Verlängerung"],
                  ["penalty", "Penaltyschießen"], ["hinweis", "Hinweis"], ["quelle", "Fundstelle"]];

    function formular(zeile, fertig) {
      var ein = {};
      var kasten = h("div", { class: "mg-form" });
      felder.forEach(function (f) {
        var vor = (zeile && zeile[f[0]]) || (f[0] === "saison" && !zeile ? saisonAus(new Date()) : "");
        ein[f[0]] = h("input", { type: "text", value: vor, "aria-label": f[1] });
        kasten.appendChild(h("label", { class: "meta", text: f[1] }));
        kasten.appendChild(ein[f[0]]);
      });
      kasten.appendChild(h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        var werte = { reihenfolge: (zeile && zeile.reihenfolge) || 100, geaendert: new Date().toISOString() };
        felder.forEach(function (f) { werte[f[0]] = ein[f[0]].value.trim() || null; });
        if (!werte.liga) { meldung("Die Liga braucht einen Namen.", "warn"); return; }
        if (werte.saison && !/^\d{4}\/\d{2}$/.test(werte.saison)) { meldung("Saison bitte wie 2026/27 schreiben.", "warn"); return; }
        zeitenSpeichern(werte).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error) + (/spielzeiten/.test(r.error.message || "") ? ", schema.sql (v28) ausführen." : ""), "warn"); return null; }
          if (zeile && zeile.liga && (zeile.liga !== werte.liga || (zeile.saison && zeile.saison !== werte.saison))) {
            var weg = kern.sb.from("spielzeiten").delete().eq("liga", zeile.liga);
            return speichern(zeile.saison ? weg.eq("saison", zeile.saison) : weg);
          }
          return true;
        }).then(function (ok) { if (ok) { kurzMeldung("Gespeichert ✓", "gut"); if (fertig) fertig(); } });
      } }));
      return kasten;
    }

    // Mit Saison; scheitert das an der fehlenden Spalte (v75), ohne
    function zeitenSpeichern(werte) {
      return speichern(kern.sb.from("spielzeiten").upsert(werte, { onConflict: "saison,liga" })).then(function (r) {
        if (!(r && r.error && /saison|constraint|conflict/i.test(r.error.message || ""))) return r;
        var ohne = [].concat(werte).map(function (w) { var o = {}; Object.keys(w).forEach(function (k) { if (k !== "saison") o[k] = w[k]; }); return o; });
        return speichern(kern.sb.from("spielzeiten").upsert(Array.isArray(werte) ? ohne : ohne[0], { onConflict: "liga" }));
      });
    }

    box.appendChild(h("details", { class: "tausch" }, [
      h("summary", { class: "neu-anlegen", text: "Liga anlegen" }), formular(null, neu)]));

    box.appendChild(h("p", { class: "meta", style: "margin:8px 0" }, [
      h("button", { type: "button", class: "textknopf", text: "Startfassung aus der App übernehmen", onclick: function () {
        holeJson("spielzeiten.json", null).then(function weiter(d) {
          if (!d || !d.ligen) { meldung("Startfassung nicht gefunden.", "warn"); return; }
          var sn = /(\d{4}\/\d{2})/.exec(d.stand || "");
          sn = sn ? sn[1] : saisonAus(new Date());
          if (!gefragt(weiter, this, arguments)(d.ligen.length + " Ligen für " + sn + " übernehmen? Einträge mit gleichem Namen werden überschrieben.")) return;
          var reihen = d.ligen.map(function (l, i) {
            return { saison: sn, liga: l.liga, gruppe: l.gruppe || null, spielzeit: l.spielzeit || null, pause: l.pause || null,
                     verlaengerung: l.verlaengerung || null, penalty: l.penalty || null, hinweis: l.hinweis || null,
                     quelle: l.quelle || null, reihenfolge: (i + 1) * 10, geaendert: new Date().toISOString() };
          });
          zeitenSpeichern(reihen).then(function (r) {
            if (r && r.error) { meldung(fehlerText(r.error) + ", schema.sql (v28) ausführen.", "warn"); return; }
            kurzMeldung(reihen.length + " Ligen übernommen ✓", "gut"); neu();
          });
        });
      } })]));

    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    speichern(kern.sb.from("spielzeiten").select("*").order("reihenfolge").order("liga")).then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      if (r && r.error) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle spielzeiten fehlt, schema.sql (v28) ausführen. " + fehlerText(r.error) }));
        return;
      }
      var liste = (r && r.data) || [];
      if (!liste.length) { innen.appendChild(h("p", { class: "leer", text: "Noch nichts eingetragen. Oben die Startfassung übernehmen." })); return; }
      // Neueste Saison oben, wie bei den Antrittsstaerken
      liste = liste.slice().sort(function (x, y) {
        if ((x.saison || "") !== (y.saison || "")) return (x.saison || "") < (y.saison || "") ? 1 : -1;
        return (x.reihenfolge || 100) - (y.reihenfolge || 100);
      });
      var saisonKopf = null;
      liste.forEach(function (z) {
        if (z.saison && z.saison !== saisonKopf) {
          saisonKopf = z.saison;
          innen.appendChild(h("p", { class: "listen-kopf", style: "margin:12px 0 2px", text: "Saison " + saisonKopf }));
        }
        var det = h("details", { class: "tausch", style: "margin-top:6px" }, [h("summary", {}, [h("span", {}, [
          h("b", { text: z.liga }),
          h("small", { style: "display:block;color:var(--dim)", text: [z.gruppe, z.spielzeit].filter(Boolean).join(" · ") || "ohne Angaben" })])])]);
        det.appendChild(formular(z, neu));
        det.appendChild(h("p", { class: "meta", style: "margin:6px 0 0" }, [
          h("button", { type: "button", class: "textknopf", text: "Liga löschen", onclick: function weiter() {
            if (!gefragt(weiter, this, arguments)(z.liga + (z.saison ? " (" + z.saison + ")" : "") + " löschen?")) return;
            var weg = kern.sb.from("spielzeiten").delete().eq("liga", z.liga);
            speichern(z.saison ? weg.eq("saison", z.saison) : weg).then(function (r) { if (!ging(r)) return; kurzMeldung("Gelöscht.", ""); neu(); });
          } })]));
        innen.appendChild(det);
      });
    });
  }

  // Admin -> Abo: Vorbereitung, nichts weiter. Die App sperrt damit noch
  // nichts; hier steht nur, bis wann ein Konto bezahlt hat. Erst wenn ein
  // Zahlungsanbieter dranhaengt und die rechtlichen Sachen stehen, wird
  // daraus ein echtes Abo (Schema v44).
  function aboRendern(box) {
    function neu() { leeren(box); aboRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-euro"), " Abo"]));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);

    Promise.all([
      speichern(kern.sb.from("profile").select("id,name,slug,email,freigeschaltet,admin").order("name")),
      speichern(kern.sb.from("abo").select("*")),
      speichern(kern.sb.from("abo_einstellungen").select("*").eq("id", 1).maybeSingle())
    ]).then(function (rr) {
      if (!box.isConnected) return;
      leeren(innen);
      if (rr[1] && rr[1].error) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle abo fehlt, schema.sql (v44) ausführen. " + fehlerText(rr[1].error) }));
        return;
      }
      var konten = (rr[0] && rr[0].data) || [];
      var abos = {}; ((rr[1] && rr[1].data) || []).forEach(function (a) { abos[a.user_id] = a; });
      var ein = (rr[2] && rr[2].data) || { aktiv: false, schonfrist_tage: 21 };
      var heute = new Date().toISOString().slice(0, 10);
      var zahlend = Object.keys(abos).filter(function (k) { return abos[k].bezahlt_bis >= heute; }).length;
      var offen = konten.filter(function (p) { return p.freigeschaltet && !p.admin && !(abos[p.id] && abos[p.id].bezahlt_bis >= heute); });

      // ---- Der Schalter. Wer ihn umlegt, sperrt alle ohne Eintrag aus -
      //      das steht hier so deutlich wie moeglich.
      var schalter = h("input", { type: "checkbox" }); schalter.checked = !!ein.aktiv;
      schalter.addEventListener("change", function weiter() {
        if (schalter.checked && offen.length
          && !gefragt(function () { schalter.checked = true; weiter(); })(offen.length + " freigeschaltete Konten haben kein bezahltes Abo.\n\n"
            + "Wenn du jetzt einschaltest, kommen sie nicht mehr an Einteilungen, Abrechnung, "
            + "Kontakte und alles Weitere, nur noch du.\n\nWirklich einschalten?")) {
          schalter.checked = false; return;
        }
        speichern(kern.sb.from("abo_einstellungen").upsert({ id: 1, aktiv: schalter.checked,
          geaendert: new Date().toISOString() })).then(function (r2) {
          if (r2 && r2.error) { schalter.checked = !schalter.checked; meldung(fehlerText(r2.error) + ", schema.sql (v46) ausführen.", "warn"); return; }
          kern.aboStand = null;
          kurzMeldung(schalter.checked ? "Abo-Pflicht ist an." : "Abo-Pflicht ist aus, die App ist wieder für alle offen.", schalter.checked ? "warn" : "gut");
          neu();
        });
      });
      innen.appendChild(h("div", { class: "hinweis " + (ein.aktiv ? "warn" : "") }, [
        h("span", {}, [
          h("b", { text: ein.aktiv ? "Abo-Pflicht ist an." : "Abo-Pflicht ist aus." }),
          h("small", { style: "display:block", text: ein.aktiv
            ? "Ohne bezahltes Abo kommt niemand mehr an die Daten. Du als Betreiber immer."
            : "Die App ist für alle Freigeschalteten offen. Hier lässt sich schon eintragen, wer bezahlt hat. Es wirkt nur noch nicht." })])]));
      innen.appendChild(h("label", { class: "mg-check", style: "margin:8px 0" }, [schalter, " Abo-Pflicht einschalten"]));

      // ---- Saison, Preis, Schonfrist
      var fSaison = h("input", { type: "text", value: ein.saison || (kern.ctx.daten && kern.ctx.daten.saison) || "", placeholder: "Saison" });
      var fPreis = h("input", { type: "text", inputmode: "decimal", value: ein.preis != null ? ein.preis : "", placeholder: "€" });
      var fFrist = h("input", { type: "number", min: "0", max: "120", value: ein.schonfrist_tage != null ? ein.schonfrist_tage : 21 });
      innen.appendChild(h("div", { class: "mg-regel-neu" }, [fSaison, fPreis, fFrist,
        h("button", { type: "button", class: "anfrage", text: "Merken", onclick: function () {
          speichern(kern.sb.from("abo_einstellungen").upsert({ id: 1, saison: fSaison.value.trim() || null,
            preis: zahlAbNull(fPreis.value),
            schonfrist_tage: parseInt(fFrist.value, 10) || 0, geaendert: new Date().toISOString() }))
            .then(function (r2) {
              if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
              kern.aboStand = null; kurzMeldung("Gemerkt ✓", "gut"); neu();
            });
        } })]));
      innen.appendChild(h("p", { class: "meta", style: "margin:2px 0 10px", text:
        "Saison · Beitrag je Saison · Schonfrist in Tagen (so lange geht es nach Ablauf noch weiter)." }));

      innen.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
        zahlend + " von " + konten.filter(function (p) { return p.freigeschaltet && !p.admin; }).length
        + " freigeschalteten Konten stehen auf bezahlt"
        + (offen.length ? " · " + offen.length + (offen.length === 1 ? " wäre draußen" : " wären draußen") : "") + "." }));

      konten.filter(function (p) { return !p.admin; }).forEach(function (p) {
        var a = abos[p.id] || {};
        var gueltig = a.bezahlt_bis && a.bezahlt_bis >= heute;
        var bis = h("input", { type: "date", value: a.bezahlt_bis || "" });
        var saison = h("input", { type: "text", value: a.saison || (kern.ctx.daten && kern.ctx.daten.saison) || "", placeholder: "Saison" });
        var zeileEl = h("div", { class: "konto-zeile" }, [
          h("div", { class: "konto-kopf" }, [
            h("b", { text: p.name || p.email || "ohne Namen" }),
            h("span", { class: "merkzeichen " + (gueltig ? "gut" : "warn"),
              text: gueltig ? "bis " + a.bezahlt_bis.split("-").reverse().join(".") : "offen" })]),
          h("div", { class: "mg-regel-neu" }, [saison, bis,
            h("button", { type: "button", class: "anfrage", text: "Merken", onclick: function () {
              speichern(kern.sb.from("abo").upsert({ user_id: p.id, saison: saison.value.trim() || null,
                bezahlt_bis: bis.value || null, quelle: "von Hand", geaendert: new Date().toISOString() },
                { onConflict: "user_id" })).then(function (r2) {
                if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
                kurzMeldung("Gemerkt ✓", "gut"); neu();
              });
            } }),
            a.bezahlt_bis ? h("button", { type: "button", class: "textknopf", text: "löschen", onclick: function () {
              speichern(kern.sb.from("abo").delete().eq("user_id", p.id)).then(function (r) { if (ging(r)) neu(); });
            } }) : null])]);
        innen.appendChild(zeileEl);
      });

      innen.appendChild(h("p", { class: "meta mg-fuss", style: "margin-top:10px", text:
        "Bezahlt wird noch nirgends, die Einträge setzt du von Hand. Was fehlt, bevor daraus ein echtes Abo wird "
        + "(Impressum, AGB, Widerruf, Zahlungsanbieter, Webhook), steht in der ANLEITUNG." }));
    });
  }

  // Admin -> Antrittsstaerken: wie viele Spieler eine Mannschaft stellen
  // muss. Steht in den Bestimmungen "Nachwuchs" des EHV NRW; in der Halle
  // hat die niemand dabei. Gleiche Bauart wie die Spielzeiten.
  function staerkenRendern(box) {
    function neu() { leeren(box); staerkenRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-users"), " Mindestantrittsstärken"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Wie viele Spieler eine Mannschaft mindestens stellen muss, wie lange gewartet wird und was gilt, "
      + "wenn es nicht reicht. Quelle sind die Bestimmungen „Nachwuchs“ des EHV NRW. "
      + "Alle angemeldeten Kollegen sehen es unter Regeln, leere Felder tauchen nicht auf." }));

    var felder = [["saison", "Saison, etwa 2026/27"], ["liga", "Liga oder Altersklasse"], ["gruppe", "Gruppe, etwa Nachwuchs"],
                  ["feldspieler", "Anzahl Feldspieler"], ["torwart", "Anzahl Torhüter"],
                  ["wartezeit", "Wartezeit"], ["folge", "Wenn es nicht reicht"],
                  ["hinweis", "Hinweis"], ["quelle", "Fundstelle"]];

    function formular(zeile, fertig) {
      var ein = {};
      var kasten = h("div", { class: "mg-form" });
      felder.forEach(function (f) {
        ein[f[0]] = h("input", { type: "text", value: (zeile && zeile[f[0]]) || "", "aria-label": f[1] });
        kasten.appendChild(h("label", { class: "meta", text: f[1] }));
        kasten.appendChild(ein[f[0]]);
      });
      kasten.appendChild(h("button", { type: "button", class: "anfrage", text: "Speichern", onclick: function () {
        var werte = { reihenfolge: (zeile && zeile.reihenfolge) || 100, geaendert: new Date().toISOString() };
        felder.forEach(function (f) { werte[f[0]] = ein[f[0]].value.trim() || null; });
        if (!werte.liga || !werte.saison) { meldung("Saison und Liga sind Pflicht.", "warn"); return; }
        speichern(kern.sb.from("antrittsstaerken").upsert(werte, { onConflict: "saison,liga" })).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error) + (/antrittsstaerken|saison/.test(r.error.message || "") ? ", schema.sql (v45) ausführen." : ""), "warn"); return null; }
          if (zeile && zeile.liga && (zeile.liga !== werte.liga || zeile.saison !== werte.saison)) {
            return speichern(kern.sb.from("antrittsstaerken").delete().eq("liga", zeile.liga).eq("saison", zeile.saison));
          }
          return true;
        }).then(function (ok) { if (ok) { kurzMeldung("Gespeichert ✓", "gut"); if (fertig) fertig(); } });
      } }));
      return kasten;
    }

    box.appendChild(h("details", { class: "tausch" }, [
      h("summary", { class: "neu-anlegen", text: "Eintrag anlegen" }), formular(null, neu)]));

    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    speichern(kern.sb.from("antrittsstaerken").select("*").order("saison", { ascending: false }).order("reihenfolge").order("liga")).then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      if (r && r.error) {
        innen.appendChild(h("p", { class: "achtung", text: "Tabelle antrittsstaerken fehlt, schema.sql (v45) ausführen. " + fehlerText(r.error) }));
        return;
      }
      var liste = (r && r.data) || [];
      if (!liste.length) { innen.appendChild(h("p", { class: "leer", text: "Noch nichts eingetragen. Die Startfassung kommt mit schema.sql (v45)." })); return; }
      var saison = null;
      liste.forEach(function (z) {
        if (z.saison !== saison) {
          saison = z.saison;
          innen.appendChild(h("p", { class: "listen-kopf", style: "margin:12px 0 2px", text: "Saison " + (saison || "ohne") }));
        }
        var det = h("details", { class: "tausch", style: "margin-top:6px" }, [h("summary", {}, [h("span", {}, [
          h("b", { text: z.liga }),
          h("small", { style: "display:block;color:var(--dim)", text: [z.feldspieler, z.torwart ? z.torwart + " Torhüter" : ""].filter(Boolean).join(" · ") || "ohne Angaben" })])])]);
        det.appendChild(formular(z, neu));
        det.appendChild(h("p", { class: "meta", style: "margin:6px 0 0" }, [
          h("button", { type: "button", class: "textknopf", text: "Eintrag löschen", onclick: function weiter() {
            if (!gefragt(weiter, this, arguments)(z.saison + " · " + z.liga + " löschen?")) return;
            speichern(kern.sb.from("antrittsstaerken").delete().eq("liga", z.liga).eq("saison", z.saison)).then(function (r) { if (!ging(r)) return; kurzMeldung("Gelöscht.", ""); neu(); });
          } })]));
        innen.appendChild(det);
      });
    });
  }
  // Admin -> Gemeldete Probleme (v71): offene zuerst, Bild auf Antippen.
  function problemeRendern(box) {
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-chat"), " Gemeldete Probleme"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Was Mitglieder unter Mehr → „Problem melden“ schicken. Seite und Version hängt die App an." }));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    function frage(felder) { return kern.sb.from("rueckmeldungen").select(felder).order("zeit", { ascending: false }).limit(200); }
    var F = "id,zeit,slug,fassung,seite,geraet,text,bild_pfad,erledigt";
    var mitAntwort = true;
    rueckHolen(function () { return frage(F + ",antwort,antwort_am"); }, function () { mitAntwort = false; return frage(F); }).then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      if (r && r.error) {
        innen.appendChild(h("p", { class: "achtung", text: /rueckmeldungen/.test(r.error.message || "") ? "Tabelle fehlt: schema.sql (v71) ausführen." : fehlerText(r.error) }));
        return;
      }
      var liste = (r.data || []).slice().sort(function (a, b) { return (a.erledigt ? 1 : 0) - (b.erledigt ? 1 : 0); });
      if (!liste.length) { innen.appendChild(h("p", { class: "meta", text: "Nichts gemeldet ✓" })); return; }
      // 2.19: "Erledigt" hakte Vorschlaege zu Halle und Uhrzeit hier nur ab,
      // geaendert wurde nichts. Gleiche Vorschlaege zaehlen zusammen.
      function istVorschlag(z) { return z.geraet === "Hallenhinweis" || z.geraet === "Zeithinweis"; }
      var hallenNamen = Object.keys((kern.ctx.daten && kern.ctx.daten.adressen) || {}).sort(function (a, b) { return a.localeCompare(b, "de"); });
      var luecken = hallenLuecken(), buendel = vorschlaegeBuendeln(liste.filter(function (z) { return istVorschlag(z) && !z.erledigt; }));
      liste.forEach(function (z) {
        var x = !istVorschlag(z) ? null : z.erledigt ? vorschlaegeBuendeln([z])[0] : buendel.filter(function (b) { return b.ids.indexOf(z.id) >= 0; })[0];
        var s = x && spielAus(x), fest = x && /^Danke! (Für das Spiel steht jetzt |Nachgesehen, |„.+“ ist jetzt )/.test(z.antwort || "");
        // Fassung 339: der ganze Text steht in der Kopfzeile, zu zwei
        // Zeilen gekuerzt, bis sie aufgeht - vorher stand er doppelt da
        var lage = z.erledigt ? ["erledigt", "gut"] : z.antwort ? ["beantwortet", "info"] : ["offen", "warn"];
        var det = h("details", { class: "fehler-zeile" + (z.erledigt ? " erledigt" : "") }, [
          h("summary", {}, [h("b", { class: "fehler-text", text: z.text }),
            h("small", {}, [h("span", { class: "fehler-marke " + lage[1], text: lage[0] }),
              (z.slug || "?") + " · " + new Date(z.zeit || z.angelegt || Date.now()).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
              + " · " + (z.fassung || "?") + (z.bild_pfad ? " · 📷" : "")])])]);
        det.appendChild(h("p", { class: "meta", text: "Seite " + (z.seite || "?") + (z.geraet ? " · " + z.geraet : "") }));
        if (z.bild_pfad) {
          var platz = h("div", { class: "melden-bild" });
          det.appendChild(platz);
          det.addEventListener("toggle", function () {
            if (!det.open || platz.firstChild) return;
            Promise.resolve(kern.sb.storage.from("rueckmeldungen").createSignedUrl(z.bild_pfad, 600)).then(function (s) {
              var url = s && s.data && (s.data.signedUrl || s.data.signedURL);
              if (!url) { platz.appendChild(h("p", { class: "meta", text: "Bild nicht ladbar." })); return; }
              platz.appendChild(h("a", { href: url, target: "_blank", rel: "noopener" }, [h("img", { src: url, alt: "Bildschirmfoto zur Meldung" })]));
            });
          });
        }
        // Fassung 338: eine kurze Antwort, die der Meldende unter "Deine
        // Meldungen" liest; der stuendliche Lauf schickt ihm dazu einen Push
        if (mitAntwort) {
          var antwort = h("textarea", { rows: "2", maxlength: "1000", class: "melden-antwortfeld", "aria-label": "Antwort an " + (z.slug || "das Mitglied"),
            placeholder: "Kurze Antwort an " + (z.slug || "das Mitglied") + " …" });
          // Der feste Satz kommt beim Erledigen von selbst davor
          antwort.value = fest ? "" : z.antwort || "";
          if (fest) det.appendChild(h("p", { class: "meta", text: "Antwort: " + z.antwort }));
          det.appendChild(antwort);
          if (z.antwort_am) det.appendChild(h("p", { class: "meta", text: "Geantwortet am " + new Date(z.antwort_am).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) }));
        }
        function setzen(felder, text) {
          speichern(kern.sb.from("rueckmeldungen").update(felder).eq("id", z.id)).then(function (r2) {
            if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
            kurzMeldung(text, "gut"); problemeRendern(box);
          });
        }
        var reihe = h("div", { class: "zweit" });
        if (x) {
          if (s) det.appendChild(h("p", { class: "meta" }, [h("a", { href: "#spiel/" + encodeURIComponent(kennungAus(x)), text: kern.ctx.amStueck(s.paarung) })]));
          // Schon abgehakt: nur noch etwas zu tun, wenn es nie eingetragen wurde
          var offenNoch = z.erledigt && !fest ? vorschlagPlan(x, s, hallenNamen, !!luecken[x.ort]) : null;
          var feld = !z.erledigt || (offenNoch && !offenNoch.fertig && (s || offenNoch.verein)) ? vorschlagFeld(x, s, hallenNamen, !!luecken[x.ort], z.erledigt ? "Jetzt eintragen" : "") : null;
          if (feld) det.appendChild(feld);
          if (!z.erledigt && x.ids.length > 1) det.appendChild(h("p", { class: "meta", text: "Gilt für alle " + x.ids.length + " gleichen Vorschläge." }));
          var eigen = function () { return mitAntwort ? antwort.value.trim() : ""; };
          var fertig = function (k, lauf, text) {
            k.disabled = true;
            lauf.then(function () { kurzMeldung(text, "gut"); problemeRendern(box); })
              .catch(function (e) { k.disabled = false; meldung("Nicht übernommen: " + fehlerText(e), "warn"); if (e && e.weg) problemeRendern(box); });
          };
          if (feld) reihe.appendChild(h("button", { type: "button", class: "haupt fehler-haupt", text: z.erledigt ? "Jetzt eintragen" : "Erledigt", onclick: function () {
            var plan = feld._plan();
            if (plan && plan.fehlt) { meldung("Erst die Halle wählen. Soll sich nichts ändern, nimm „Bleibt so“.", "warn"); return; }
            fertig(this, plan ? vorschlagUebernehmen(x, plan, eigen(), !!z.erledigt) : abhaken(x, eigen()),
              !plan ? "Erledigt ✓" : plan.fertig ? "Erledigt ✓ Stand schon so in der App." : "Eingetragen ✓ " + plan.was + ". In der App sofort, im Kalender beim nächsten Lauf.");
          } }));
          if (!z.erledigt) reihe.appendChild(h("button", { type: "button", class: "mg-neben", text: "Bleibt so", onclick: function () {
            fertig(this, abhaken(x, (kern.VORSCHLAG_NEIN + " " + eigen()).trim()), "Erledigt ✓ Am Spiel ändert sich nichts.");
          } }));
          else reihe.appendChild(h("button", { type: "button", class: "mg-neben", text: "Wieder offen", onclick: function () {
            setzen({ erledigt: null }, "Wieder offen. Was am Spiel eingetragen ist, bleibt.");
          } }));
          det.appendChild(reihe); innen.appendChild(det);
          return;
        }
        if (mitAntwort) reihe.appendChild(h("button", { type: "button", class: "mg-neben", text: "Antworten", onclick: function () {
          var t = antwort.value.trim();
          if (!t) { meldung("Erst eine Antwort schreiben.", "warn"); antwort.focus(); return; }
          setzen({ antwort: t, antwort_am: new Date().toISOString() }, "Antwort gespeichert ✓ Der Push geht beim nächsten Lauf raus.");
        } }));
        if (mitAntwort && !z.erledigt) reihe.appendChild(h("button", { type: "button", class: "haupt fehler-haupt", text: "Antworten und erledigt", onclick: function () {
          var t = antwort.value.trim(), jetzt = new Date().toISOString();
          setzen(t ? { antwort: t, antwort_am: jetzt, erledigt: jetzt } : { erledigt: jetzt }, "Erledigt ✓");
        } }));
        reihe.appendChild(h("button", { type: "button", class: "mg-neben", text: z.erledigt ? "Wieder offen" : "Erledigt", onclick: function () {
          setzen({ erledigt: z.erledigt ? null : new Date().toISOString() }, z.erledigt ? "Wieder offen" : "Erledigt ✓");
        } }));
        det.appendChild(reihe);
        innen.appendChild(det);
      });
    });
  }

  // Admin -> App-Fehler (v65): gleiche Meldungen zusammengefasst, die
  // neueste oben. "Erledigt" loescht alle Zeilen dieser Meldung.
  function fehlerRendern(box) {
    function neu() { fehlerRendern(box); }
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-bell"), " App-Fehler"]));
    box.appendChild(h("p", { class: "meta", style: "margin:0 0 8px", text:
      "Fehler, die bei Mitgliedern in der App aufgetreten sind. Höchstens fünf je Sitzung, jede Meldung einmal. "
      + "Netzaussetzer und Browser-Erweiterungen bleiben draußen." }));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    speichern(kern.sb.from("app_fehler").select("id,zeit,slug,fassung,seite,meldung,stapel,geraet").order("zeit", { ascending: false }).limit(500))
      .then(function (r) {
        if (!box.isConnected) return;
        leeren(innen);
        if (r && r.error) {
          innen.appendChild(h("p", { class: "achtung", text: /app_fehler/.test(r.error.message || "") ? "Tabelle fehlt: schema.sql (v65) ausführen." : fehlerText(r.error) }));
          return;
        }
        var gruppen = {}, reihe = [];
        (r.data || []).forEach(function (z) {
          var g = gruppen[z.meldung];
          if (!g) { g = gruppen[z.meldung] = { meldung: z.meldung, zeilen: [], leute: {}, fassungen: {} }; reihe.push(g); }
          g.zeilen.push(z); if (z.slug) g.leute[z.slug] = 1; if (z.fassung) g.fassungen[z.fassung] = 1;
        });
        if (!reihe.length) { innen.appendChild(h("p", { class: "meta", text: "Keine Fehler gemeldet ✓" })); return; }
        reihe.forEach(function (g) {
          var letzte = g.zeilen[0];
          var det = h("details", { class: "fehler-zeile" }, [
            h("summary", {}, [h("b", { class: "fehler-text", text: g.meldung }),
              h("small", { text: g.zeilen.length + "× · " + Object.keys(g.leute).length + " Person(en) · zuletzt "
                + new Date(letzte.zeit || letzte.angelegt || Date.now()).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                + " · Version " + Object.keys(g.fassungen).join(", ") })])]);
          det.appendChild(h("p", { class: "meta", text: "Seite " + (letzte.seite || "?") + " · " + (letzte.geraet || "") }));
          if (letzte.stapel) det.appendChild(h("pre", { class: "fehler-stapel", text: letzte.stapel }));
          det.appendChild(h("button", { type: "button", class: "mg-neben", text: "Erledigt, alle " + g.zeilen.length + " löschen", onclick: function () {
            speichern(kern.sb.from("app_fehler").delete().eq("meldung", g.meldung)).then(function (r2) {
              if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
              kurzMeldung("Erledigt ✓", "gut"); neu();
            });
          } }));
          innen.appendChild(det);
        });
      });
  }
  // Admin -> Abzeichen: einzeln an- und ausschalten. Gespeichert wie die
  // Funktionen (Tabelle funktionen, Schluessel "abz:<id>") - so braucht es
  // keine eigene Tabelle, und die App liest sie mit demselben Abruf.
  // Das letzte Muster nimmt alles, was uebrig ist: ein neues Abzeichen faellt nie heraus
  var ABZ_GRUPPEN = [["Spiele", /^spiele/], ["Hallen", /^(hallen|stammgast)/], ["Rolle und Gespann", /^(hsr|lsr|allround|dreier|vierer|partner|duo)/],
    ["Ligen", /^(dnl|ligen)/], ["Saisons", /^saison/], ["Tage und Uhrzeiten", /^/]];
  function abzeichenRendern(box) {
    var liste = (kern.ctx && kern.ctx.abzeichen) || [];
    leeren(box);
    box.appendChild(h("h4", {}, [ikone("i-check"), " Abzeichen"]));
    box.appendChild(hilfe("Die Abzeichen rechnet die App aus der Statistik jedes Mitglieds. Abgeschaltete verschwinden für alle; "
      + "jedes Mitglied kann außerdem selbst einzelne oder alle ausblenden. Den ganzen Bereich schaltest du unter „Funktionen“."));
    var innen = h("div", {}, [skelett(1)]);
    box.appendChild(innen);
    kern.sb.from("funktionen").select("schluessel,aktiv").then(function (r) {
      if (!box.isConnected) return;
      leeren(innen);
      // Ohne Antwort stuenden alle Schalter auf "an"
      if (!r || r.error) { innen.appendChild(h("p", { class: "achtung", text: "Die Schalter ließen sich nicht laden. " + fehlerText(r && r.error) })); return; }
      var stand = {}; ((r && r.data) || []).forEach(function (z) { stand[z.schluessel] = !!z.aktiv; });
      // Ueber vierzig Schalter untereinander waren sieben Bildschirme (bis 2.22)
      var rest = liste.slice(), kasten = h("div", { class: "falt-gruppe funktion-gruppen" });
      innen.appendChild(kasten);
      ABZ_GRUPPEN.forEach(function (g) {
        var drin = rest.filter(function (a) { return g[1].test(a[0]); });
        rest = rest.filter(function (a) { return drin.indexOf(a) < 0; });
        if (drin.length) gruppe(g[0], drin);
      });
      function gruppe(name, drin) {
        var wert = h("span", { class: "falt-wert" }), rumpf = h("div", { class: "falt-inhalt" });
        function zaehle() { var an = drin.filter(function (a) { return stand["abz:" + a[0]] !== false; }).length; wert.textContent = an === drin.length ? an + " an" : an + " von " + drin.length; }
        drin.forEach(function (a) { schalter(a, rumpf, zaehle); });
        zaehle();
        kasten.appendChild(h("details", { class: "falt" }, [h("summary", { class: "falt-kopf" }, [h("b", { text: name }), wert]), rumpf]));
      }
      function schalter(a, wohin, danach) {
        var k = "abz:" + a[0];
        var c = h("input", { type: "checkbox" }); c.checked = stand[k] !== false;
        c.addEventListener("change", function () {
          c.disabled = true;
          kern.sb.from("funktionen").upsert({ schluessel: k, aktiv: c.checked, geaendert: new Date().toISOString() }, { onConflict: "schluessel" }).then(function (r2) {
            c.disabled = false;
            if (r2 && r2.error) { c.checked = !c.checked; meldung(fehlerText(r2.error), "warn"); return; }
            stand[k] = c.checked; danach();
            var alle = {}; Object.keys(stand).forEach(function (x) { alle[x] = stand[x]; });
            document.dispatchEvent(new CustomEvent("mg-funktionen", { detail: alle }));
            kurzMeldung(a[1] + (c.checked ? " an ✓" : " aus"), "gut");
          });
        });
        wohin.appendChild(h("label", { class: "mg-funktion" }, [h("span", {}, [h("b", { text: a[3] + " " + a[1] }), h("small", { text: a[2] })]), c]));
      }
    });
  }
  // ---- Admin -> Nutzung (1.90, Beta, v101): was gebraucht wird und was weg
  // kann. Gerechnet wird in nutzungRechnen() in app.js.
  function nutzungSichtbar() { return istAdminAn() && !!(kern.ctx && kern.ctx.nutzungRechnen && kern.ctx.funktion("nutzung")); }
  function nutzungLaden() {
    return speichern(kern.alleSeiten(function () { return kern.sb.from("nutzung").select("woche,schluessel,besuche,aufrufe").order("woche").order("schluessel"); })).then(function (r) {
      if (r && r.error) throw r.error;
      return (r && r.data) || [];
    }).catch(function () { return null; });
  }
  function prozent(a) { return a > 0 && a < 0.01 ? "unter 1 %" : Math.round(a * 100) + " %"; }
  // Eine Saeule je Woche. Der Wert steht darueber, weil man am Handy nichts
  // ueberfahren kann; unter drei Besuchen steht keiner (siehe unten).
  function nutzVerlaufBild(v, zahl) {
    var hoch = Math.max.apply(null, v.wochen.map(function (w) { return zahl ? w.alle : w.anteil || 0; }).concat([zahl ? 1 : 0.01]));
    function tag(w) { var t = w.woche.split("-"); return +t[2] + "." + +t[1] + "."; }
    return h("div", { class: "nutz-verlauf" }, [h("ol", {}, v.wochen.map(function (w, i) {
      var klein = !zahl && w.besuche > 0 && w.besuche < 3, wert = zahl ? w.alle : w.anteil;
      var text = wert === null ? "–" : zahl ? tausender(w.alle) : !w.besuche ? "0" : klein ? "<3" : String(Math.round(wert * 100));
      var s = h("i", { "aria-hidden": "true" }); s.style.height = klein ? "3px" : Math.round((wert || 0) / hoch * 56) + "px";
      return h("li", { class: w.laeuft ? "laeuft" : "" }, [h("b", { text: text }), s, h("small", { text: (v.wochen.length - i) % 2 ? tag(w) : "\u00a0" })]);
    })), h("p", { class: "meta", text: (zahl ? "Besuche je Woche" : "Prozent der Besuche je Woche") + ", unten der Montag. Die letzte Säule läuft noch." })]);
  }
  function nutzungRendern(box) {
    var wochen = box._wochen === undefined ? 12 : box._wochen;
    var zaehlt = (kern.ctx.funktionen || []).some(function (f) { return f[0] === "nutzung"; }) && !kern.ctx.betaMarke("nutzung");
    Promise.all([nutzungLaden(), speichern(kern.sb.from("funktionen").select("schluessel,geaendert")).catch(function () { return null; })]).then(function (r) {
      var zeilen = r[0], frisch = {};
      // Was erst vier Wochen frei ist, kann noch keiner kennen
      ((r[1] && r[1].data) || []).forEach(function (f) { if (Date.now() - new Date(f.geaendert) < 28 * 864e5) frisch[f.schluessel] = 1; });
      leeren(box);
      box.appendChild(h("h4", {}, [ikone("i-balken"), " Nutzung", kern.ctx.betaMarke("nutzung")]));
      if (!zeilen) {
        box.appendChild(h("p", { class: "achtung", text: "Die Zahlen lassen sich gerade nicht laden. Fehlt die Tabelle „nutzung“, einmal supabase/schema.sql (v101) ausführen." }));
        return;
      }
      box.appendChild(hilfe("In wie vielen Besuchen eine Seite oder Funktion vorkam. Ohne Namen, Admins zählen nicht mit. Ein Besuch ist ein Start der App oder die Rückkehr nach einer halben Stunde."));
      if (!zaehlt) box.appendChild(h("div", { class: "nutz-aus" }, [
        h("p", { text: "Gezählt wird noch nicht. Es beginnt, wenn du „Nutzung zählen“ freigibst. Dann steht es auch bei jedem Mitglied unter Einstellungen → Daten, mit einem Schalter zum Abwählen." }),
        h("button", { type: "button", class: "anfrage zweit", text: "Zu den Funktionen ›", onclick: function () { adminHinein("funktionen"); } })]));
      if (!zeilen.length) { if (zaehlt) box.appendChild(h("p", { class: "leer", text: "Noch keine Zahlen. Die ersten kommen, sobald jemand die App öffnet." })); return; }
      var wahl = h("select", { class: "mg-select", "aria-label": "Zeitraum" }, [[4, "Letzte 4 Wochen"], [12, "Letzte 12 Wochen"], [52, "Letztes Jahr"], [0, "Alles"]].map(function (x) {
        var o = h("option", { value: String(x[0]), text: x[1] }); if (x[0] === wochen) o.selected = true; return o; }));
      wahl.addEventListener("change", function () { box._wochen = +wahl.value; nutzungRendern(box); });
      box.appendChild(wahl);
      // Eine Beta sehen nur Admins, und die zaehlen nicht: sie stuende immer auf "nie"
      var n = kern.ctx.nutzungRechnen(zeilen, wochen, new Date(), function (k) { return kern.ctx.funktion(k) && !kern.ctx.betaMarke(k); });
      var kaum = n.kaum.filter(function (k) { return !frisch[k]; });
      box.appendChild(h("p", { class: "nutz-summe" }, [h("b", { text: tausender(n.besuche) }), " " + (n.besuche === 1 ? "Besuch" : "Besuche") + " in " + n.wochen + (n.wochen === 1 ? " Woche" : " Wochen")]));
      var jetzt = new Date(), gesamt = kern.ctx.nutzungVerlauf(zeilen, "besuch", jetzt);
      if (gesamt.wochen.length > 1) box.appendChild(nutzVerlaufBild(gesamt, true));
      var namen = {}; (kern.ctx.funktionen || []).forEach(function (f) { namen[f[0]] = f[1]; });
      // Lange Aufzaehlungen klappen zu: dazwischen gingen die Balken unter
      function aufzaehlung(titel, was, satz) {
        return h("details", { class: "admin-hilfe" }, [h("summary", { text: titel + " (" + was.length + ")" }), satz ? h("p", { class: "meta", text: satz }) : null,
          h("ul", { class: "nutz-namen" }, was.map(function (x) { return h("li", { text: x }); }))]);
      }
      if (n.reicht && kaum.length) box.appendChild(aufzaehlung("Kaum gebraucht", kaum.map(function (k) { return namen[k] || k; }),
        "In weniger als 2 % der Besuche. Manches braucht man nur selten oder nur zu einer Zeit im Jahr, die Jahresmappe etwa."));
      else box.appendChild(h("p", { class: "meta", text: n.reicht ? "Jede Funktion kommt in mindestens 2 % der Besuche vor."
        : "Was kaum gebraucht wird, steht hier, sobald vier Wochen und 50 Besuche zusammen sind." }));
      [["seite", "Seiten"], ["tat", "Funktionen"]].forEach(function (a) {
        box.appendChild(h("h4", { class: "nutz-titel", text: a[1] }));
        box.appendChild(h("div", { class: "nutz-liste" }, n.punkte.filter(function (p) { return p.art === a[0] && p.besuche; }).map(function (p) {
          var balken = h("i"); balken.style.width = Math.round(p.anteil * 100) + "%";
          // Unter drei Besuchen liesse sich bei wenigen Mitgliedern raten, wer es war
          var v = kern.ctx.nutzungVerlauf(zeilen, p.k, jetzt);
          var d = h("details", {}, [h("summary", {}, [h("span", {}, [p.name,
            v.trend ? h("small", { text: v.trend > 0 ? "▲ mehr als im Monat davor" : "▼ weniger als im Monat davor" }) : null]), h("b", { text: p.besuche < 3 ? "unter 3 Besuche" : prozent(p.anteil) }),
            h("span", { class: "nutz-balken", "aria-hidden": "true" }, [balken])])]);
          d.addEventListener("toggle", function () { if (d.open && d.children.length < 2) d.appendChild(nutzVerlaufBild(v)); });
          return d;
        })));
        var nie = n.punkte.filter(function (p) { return p.art === a[0] && !p.besuche; }).map(function (p) { return p.name; });
        if (nie.length) box.appendChild(aufzaehlung("In diesem Zeitraum nie", nie));
      });
    });
  }
  // Admin -> Funktionen: Schalter je Funktion, Tabelle "funktionen"
  function funktionenRendern(box) {
    var liste = (kern.ctx && kern.ctx.funktionen) || [];
    kern.sb.from("funktionen").select("schluessel,aktiv").then(function (r) {
      if (r.error) throw r.error;
      var stand = {}; (r.data || []).forEach(function (z) { stand[z.schluessel] = !!z.aktiv; });
      // Chat und Mitfahren gelten wie "gespann", solange sie niemand setzt
      // (ERBT_VON in app.js) - der Schalter zeigte bis 1.82 trotzdem "an"
      function aktiv(k) { if (stand[k] === undefined && (k === "chat" || k === "mitfahren") && stand.gespann !== undefined) return stand.gespann; var d = liste.filter(function (f) { return f[0] === k; })[0]; return stand[k] !== undefined ? stand[k] : (d ? d[3] : true); }
      leeren(box);
      box.appendChild(h("h4", {}, [ikone("i-check"), " Funktionen"]));
      box.appendChild(hilfe(["Gilt für alle Mitglieder, sofort nach dem Umschalten. Abgeschaltete Bereiche verschwinden aus Leiste, „Mehr“ und den Spielseiten; eingetragene Daten bleiben erhalten."].concat(istAdminAn()
        ? "„In Beta“ sehen bisher nur Admins, mit der Marke „Beta“. Der Schalter nimmt eine Funktion ganz weg, auch für Admins. Nach dem Freigeben sehen es alle Freigeschalteten, und es steht oben bei seinem Thema wie jede andere Funktion." : [])));
      // Version 1.20: Beta. Was "beta" traegt und nicht freigegeben ist, sehen
      // nur Admins - es steht unten unter "In Beta", nicht in der Liste.
      var inBeta = liste.filter(function (f) { return f[4] === "beta" && stand[f[0]] !== true; });
      // Version 1.90: auch die freigegebenen nach Themen - 24 Schalter
      // untereinander waren eine lange Rolle
      var auf = box._gruppenOffen = box._gruppenOffen || {}, kasten = h("div", { class: "falt-gruppe funktion-gruppen" });
      var frei = liste.filter(function (f) {
        // Das Portal schaltet nur der Betreiber (v83), auch nicht, wer sonst
        // Funktionen schalten darf
        return inBeta.indexOf(f) < 0 && (istAdminAn() || !/^portal/.test(f[0]));
      });
      var gruppen = kern.ctx.funktionGruppen ? kern.ctx.funktionGruppen(frei.map(function (f) { return f[0]; })) : [["Alle", frei.map(function (f) { return f[0]; })]];
      box.appendChild(kasten);
      gruppen.forEach(function (g) {
        var innen = h("div", { class: "falt-inhalt" }), wert = h("span", { class: "falt-wert" });
        function zaehle() {
          var an = g[1].filter(aktiv).length;
          wert.textContent = an === g[1].length ? an + " an" : an + " von " + g[1].length;
        }
        g[1].forEach(function (k) { schalter(frei.filter(function (f) { return f[0] === k; })[0], innen, zaehle); });
        zaehle();
        var d = h("details", { class: "falt" }, [h("summary", { class: "falt-kopf" }, [h("b", { text: g[0] }), wert]), innen]);
        d.open = !!auf[g[0]];
        d.addEventListener("toggle", function () { auf[g[0]] = d.open; });
        kasten.appendChild(d);
      });
      function verteilen() {
        // Erst alles, was in der Tabelle steht, dann die Liste darueber:
        // in der Tabelle stehen auch Schluessel, die hier nicht
        // aufgefuehrt sind - "design" zum Beispiel. Wer sie wegliesse,
        // schaltete das neue Design beim Umlegen einer beliebigen
        // Funktion still wieder ab.
        var alle = {};
        Object.keys(stand).forEach(function (k) { alle[k] = stand[k]; });
        liste.forEach(function (g) { alle[g[0]] = aktiv(g[0]); });
        document.dispatchEvent(new CustomEvent("mg-funktionen", { detail: alle }));
      }
      function schalter(f, wohin, danach) {
        var c = h("input", { type: "checkbox" }); c.checked = aktiv(f[0]);
        c.addEventListener("change", function () {
          c.disabled = true;
          kern.sb.from("funktionen").upsert({ schluessel: f[0], aktiv: c.checked, geaendert: new Date().toISOString() }, { onConflict: "schluessel" }).then(function (r2) {
            c.disabled = false;
            if (r2.error) { c.checked = !c.checked; meldung(fehlerText(r2.error), "warn"); return; }
            stand[f[0]] = c.checked; danach();
            kurzMeldung(f[1] + (c.checked ? " eingeschaltet ✓" : " abgeschaltet"), "gut");
            verteilen();
          });
        });
        wohin.appendChild(h("label", { class: "mg-funktion" }, [h("span", {}, [h("b", { text: f[1] }),
          h("small", { text: f[2] + (f[4] === "beta" ? (/[.!]$/.test(f[2]) ? "" : ".") + " Ausschalten legt es zurück in die Beta." : "") }),
          h("small", { class: "nutz-hinweis", "data-nutz": f[0] })]), c]));
      }
      // Wie oft es gebraucht wird, steht gleich am Schalter
      if (nutzungSichtbar()) nutzungLaden().then(function (z) {
        var n = z && kern.ctx.nutzungRechnen(z, 12, new Date(), function () { return true; });
        if (!n || !n.besuche || !box.isConnected) return;
        [].forEach.call(box.querySelectorAll(".nutz-hinweis"), function (s) {
          var a = n.jeFunktion[s.getAttribute("data-nutz")];
          if (a !== undefined) s.textContent = "Gebraucht in " + prozent(a) + " der Besuche, letzte 12 Wochen";
        });
      });
      if (!istAdminAn() || !inBeta.length) return;
      box.appendChild(h("h4", { style: "margin-top:18px" }, [ikone("i-shield"), " In Beta"]));
      // Version 1.44: der Schalter je Zeile schaltet die Beta ganz ab, auch
      // fuer Admins ("aus:<k>" = true); freigeben geht je Zeile oder alle
      var los = { disabled: false }, zaehlen = function () {};
      // Version 1.82: 27 einzelne Zeilen waren unuebersichtlich - nach Themen,
      // und ein Thema laesst sich auf einmal freigeben
      var pakete = ((kern.ctx && kern.ctx.betaPakete) || []).map(function (p) {
        return [p[0], p[1], inBeta.filter(function (f) { return p[2].indexOf(f[0]) >= 0; })];
      });
      var rest = inBeta.filter(function (f) { return !pakete.some(function (p) { return p[2].indexOf(f) >= 0; }); });
      if (rest.length) pakete.push(["Weitere", "", rest]);
      var offen = box._paketeOffen = box._paketeOffen || {}, gruppe = h("div", { class: "falt-gruppe beta-pakete" });
      box.appendChild(gruppe);
      pakete.forEach(function (p) {
        if (!p[2].length) return;
        var innen = h("div", { class: "falt-inhalt" }, [p[1] ? h("p", { class: "meta", text: p[1] + "." }) : null]);
        p[2].forEach(function (f) { eintrag(f, innen); });
        if (p[2].length > 1) innen.appendChild(h("button", { type: "button", class: "mg-neben beta-paket", text: "Paket freigeben (" + p[2].length + ")",
          onclick: function weiter() { freigeben(p[2], weiter, this, arguments, p[0]); } }));
        var d = h("details", { class: "falt" }, [
          h("summary", { class: "falt-kopf" }, [h("b", { text: p[0] }), h("span", { class: "falt-wert", text: p[2].length + (p[2].length === 1 ? " Beta" : " Betas") })]), innen]);
        d.open = !!offen[p[0]];
        d.addEventListener("toggle", function () { offen[p[0]] = d.open; });
        gruppe.appendChild(d);
      });
      function eintrag(f, wohin) {
        var c = h("input", { type: "checkbox" }); c.checked = stand["aus:" + f[0]] !== true;
        c.setAttribute("aria-label", f[1] + " in der Beta an");
        c.addEventListener("change", function () {
          c.disabled = true;
          kern.sb.from("funktionen").upsert({ schluessel: "aus:" + f[0], aktiv: !c.checked, geaendert: new Date().toISOString() }, { onConflict: "schluessel" }).then(function (r2) {
            c.disabled = false;
            if (r2.error) { c.checked = !c.checked; meldung(fehlerText(r2.error), "warn"); return; }
            stand["aus:" + f[0]] = !c.checked;
            kurzMeldung(f[1] + (c.checked ? " in der Beta an ✓" : " ganz aus, auch für Admins"), "gut");
            verteilen();
          });
        });
        var frei = h("button", { type: "button", class: "textknopf beta-frei", "data-beta": f[0], text: "Für alle freigeben ›",
          onclick: function weiter() { freigeben([f], weiter, this, arguments); } });
        wohin.appendChild(h("div", { class: "beta-eintrag" }, [
          h("label", { class: "mg-funktion beta-zeile" }, [h("span", {}, [h("b", { text: f[1] }), h("small", { text: f[2] })]), c]), frei]));
      }
      var alleLos = h("button", { type: "button", class: "anfrage zweit", text: inBeta.length === 1 ? "Freigeben" : "Alle " + inBeta.length + " freigeben",
        onclick: function weiter() { freigeben(inBeta, weiter, this, arguments); } });
      box.appendChild(h("div", { class: "beta-knoepfe" }, [alleLos]));
      function freigeben(welche, fn, dies, args, paket) {
        if (!welche.length) return;
        // Was sie brauchen, geht mit - sonst saehe trotz Freigabe niemand etwas
        var braucht = (kern.ctx && kern.ctx.funktionBraucht) || function () { return []; }, dazu = [];
        welche.forEach(function (f) { braucht(f[0]).forEach(function (k) {
          var g = liste.filter(function (x) { return x[0] === k; })[0];
          if (g && !aktiv(k) && welche.indexOf(g) < 0 && dazu.indexOf(g) < 0) dazu.push(g);
        }); });
        var gewaehlt = welche.length, erste = welche[0][1];
        welche = welche.concat(dazu);
        var namen = welche.map(function (f) { return f[1]; });
        if (!gefragt(fn, dies, args)({ titel: paket ? "Paket „" + paket + "“ freigeben?" : gewaehlt === 1 ? "„" + erste + "“ freigeben?" : welche.length + " Funktionen freigeben?",
          text: (dazu.length ? "Dafür " + (dazu.length === 1 ? "muss" : "müssen") + " auch „" + dazu.map(function (g) { return g[1]; }).join("“ und „") + "“ frei sein, das geht mit. " : "")
            + "Danach sehen es alle Freigeschalteten. Zurücknehmen kannst du jede oben in der Liste.", liste: welche.length > 1 ? namen : null, ja: "Freigeben" })) return;
        los.disabled = true; alleLos.disabled = true;
        var jetzt = new Date().toISOString();
        kern.sb.from("funktionen").upsert(welche.map(function (f) { return { schluessel: f[0], aktiv: true, geaendert: jetzt }; }), { onConflict: "schluessel" }).then(function (r2) {
          if (r2.error) { alleLos.disabled = false; zaehlen(); meldung(fehlerText(r2.error), "warn"); return; }
          welche.forEach(function (f) { stand[f[0]] = true; });
          kurzMeldung((welche.length === 1 ? namen[0] : welche.length + " Funktionen") + " freigegeben ✓", "gut");
          verteilen();
          funktionenRendern(box);
        });
      }
    }).catch(function (e) {
      leeren(box);
      box.appendChild(h("h4", {}, [ikone("i-check"), " Funktionen"]));
      box.appendChild(h("p", { class: "achtung", text: "Tabelle „funktionen“ fehlt. Bitte supabase/schema.sql (v10) einmal ausführen. " + fehlerText(e) }));
    });
  }

  // Admin -> Freischaltung: wer wartet, wer dabei ist, wer eingeladen wurde.
  //
  // Ein Konto kann der Betreiber nicht selbst anlegen - das Passwort gehoert
  // dem Kollegen, und die Einladung ueber die API braeuchte den geheimen
  // Schluessel. Darum die Einladung: Adresse (und Name) vormerken, wer sich
  // damit registriert, ist sofort dabei.
  // Suchtext und Filter der Kontoliste - sie muessen das Neuzeichnen
  // ueberstehen, sonst ist nach jedem Haekchen wieder alles offen.
  var kontoSuche = "", kontoFilter = "";
  function ohneUmlaut(t) {
    return String(t || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  }
  // Was sich an einem Konto tun laesst. Zwei Seiten zeigen es: die
  // Freischaltung und seit 2.24 die Seite des Kollegen.
  function kontoHelfer(neu) {
    // Ein Name gehoert genau einem Konto (Schema v32) - zur Auswahl
    // stehen deshalb nur die, die noch frei sind.
    var vergeben = {};
    // Name oben mit einer Marke rechts, darunter E-Mail und seit wann,
    // Knoepfe in einer eigenen Zeile. Vorher standen Marken, Name und
    // E-Mail ineinander und die Knoepfe sassen irgendwo dazwischen.
    function zeile(p, knoepfe, marken, zusatz, unten) {
      var kopf = h("div", { class: "konto-kopf" }, [
        h("b", { text: p.name || "Noch kein Name gewählt" }),
        (marken || []).length ? h("span", { class: "merkzeichen " + marken[0][1], text: marken[0][0] }) : null
      ]);
      var z = h("div", { class: "konto-zeile" }, [kopf]);
      if (p.email) z.appendChild(h("small", { text: p.email }));
      if (zusatz) z.appendChild(h("small", { text: zusatz }));
      z.appendChild(h("span", { class: "zweit-klein" }, knoepfe.filter(Boolean)));
      if (unten) z.appendChild(unten);
      return z;
    }
    // Alte Konten ohne Namen (vor der Pflicht bei der Registrierung) kann
    // der Betreiber hier selbst zuordnen - sonst steht dort ewig "(ohne Namen)".
    function nameZuordnen(p, zeileEl) {
      var wahl = h("select", { class: "mg-select", style: "margin-top:6px" }, [h("option", { value: "", text: "Name zuordnen" })]);
      personenNamen().then(function (liste) {
        var frei = liste.filter(function (x) { return !vergeben[x.slug] || vergeben[x.slug] === p.id; });
        frei.forEach(function (x) { wahl.appendChild(h("option", { value: x.slug, text: x.name })); });
        if (frei.length < liste.length) {
          wahl.appendChild(h("option", { value: "", disabled: true,
            text: "— " + (liste.length - frei.length) + " schon vergeben —" }));
        }
      });
      wahl.addEventListener("change", function () {
        if (!wahl.value) return;
        var name = wahl.options[wahl.selectedIndex].text;
        wahl.disabled = true;
        speichern(kern.sb.from("profile").update({ slug: wahl.value, name: name }).eq("id", p.id)).then(function (r) {
          wahl.disabled = false;
          if (r && r.error) {
            var doppelt = /duplicate key|profile_slug_eindeutig|unique/i.test(r.error.message || "");
            meldung(doppelt ? name + " gehört schon einem anderen Konto." : fehlerText(r.error), "warn");
            return;
          }
          kurzMeldung(name + " zugeordnet ✓", "gut"); neu();
        });
      });
      zeileEl.appendChild(wahl);
    }
    // Obmaenner pfeifen nicht selbst; das Kennzeichen nimmt ihnen die
    // Namenspflicht ab. Setzen darf es nur der Betreiber (Schema v34).
    function obmannKnopf(p) {
      return h("button", { type: "button", class: "textknopf", text: p.obmann ? "kein Obmann" : "Obmann",
        title: p.obmann ? "Kennzeichen wieder entfernen" : "Pfeift nicht selbst, braucht keinen Namen",
        onclick: function () {
          speichern(kern.sb.from("profile").update({ obmann: !p.obmann }).eq("id", p.id)).then(function (r) {
            if (r && r.error) {
              meldung(fehlerText(r.error) + (/obmann/.test(r.error.message || "") ? ", schema.sql (v34) ausführen." : ""), "warn");
              return;
            }
            kurzMeldung(p.obmann ? "Kennzeichen entfernt." : (p.name || p.email || "Konto") + " ist Obmann ✓", "gut");
            neu();
          });
        } });
    }

    // Was ein Obmann darf, kreuzt der Betreiber hier an. Erscheint nur
    // bei Konten mit dem Obmann-Kennzeichen; ohne Haekchen ist ein Obmann
    // genau so weit wie jeder andere Schiedsrichter.
    function rechteKasten(p) {
      var jetzt = p.rechte || [];
      // Sieben Haekchen bei jedem Konto machten die Liste unlesbar -
      // zugeklappt steht nur da, wie viele gesetzt sind.
      var kasten = h("div", { class: "obmann-rechte" });
      var huelle = h("details", { class: "tausch rechte-klapp" }, [
        h("summary", { text: "Rechte" + (jetzt.length ? " (" + jetzt.length + ")" : "") }), kasten]);
      if (jetzt.length) huelle.classList.add("hat");
      RECHTE.forEach(function (r) {
        var box = h("input", { type: "checkbox" });
        box.checked = jetzt.indexOf(r[0]) >= 0;
        box.addEventListener("change", function () {
          var neuRechte = RECHTE.map(function (x) { return x[0]; }).filter(function (k) {
            var feld = kasten.querySelector('[data-recht="' + k + '"]');
            return feld && feld.checked;
          });
          box.disabled = true;
          speichern(kern.sb.from("profile").update({ rechte: neuRechte }).eq("id", p.id)).then(function (rr) {
            box.disabled = false;
            if (rr && rr.error) {
              box.checked = !box.checked;
              meldung(fehlerText(rr.error) + (/rechte/.test(rr.error.message || "") ? ", schema.sql (v40) ausführen." : ""), "warn");
              return;
            }
            p.rechte = neuRechte;
            var titel = huelle.querySelector("summary");
            if (titel) titel.textContent = "Rechte" + (neuRechte.length ? " (" + neuRechte.length + ")" : "");
            huelle.classList.toggle("hat", !!neuRechte.length);
            kurzMeldung(r[1] + (box.checked ? " freigegeben ✓" : " wieder entzogen"), box.checked ? "gut" : "");
          });
        });
        box.setAttribute("data-recht", r[0]);
        kasten.appendChild(h("label", { class: "mg-check", title: r[2] }, [box, " " + r[1]]));
      });
      return huelle;
    }

    function mailAendern(p) {
      eingabeBlatt({ titel: "E-Mail im Verzeichnis ändern", ja: "Speichern",
        text: "Das ändert nur den Eintrag hier (Anzeige und Einladungen). Die Adresse zum Anmelden ändert der Kollege selbst unter Konto, oder du im Supabase-Dashboard.",
        eingabe: { typ: "email", wert: p.email || "", platzhalter: "name@beispiel.de" } }, "E-Mail im Verzeichnis:").then(function (neuMail) {
        if (neuMail === null) return;
        speichern(kern.sb.from("profile").update({ email: neuMail.trim() || null }).eq("id", p.id)).then(function (r) {
          if (r && r.error) { meldung(fehlerText(r.error), "warn"); return; }
          kurzMeldung("Eintrag geändert ✓", "gut"); neu();
        });
      });
    }
    function entfernen(p) {
      if (!gefragt(entfernen, this, arguments)("Konto von " + (p.name || p.email || "diesem Kollegen") + " entfernen?\n\n" +
                   "Die Profilzeile mit allen Einstellungen wird gelöscht. Der Zugang selbst bleibt bestehen, " +
                   "bis du ihn im Supabase-Dashboard löschst. Meldet sich der Kollege wieder an, taucht er als neue Registrierung auf.")) return;
      speichern(kern.sb.from("profile").delete().eq("id", p.id)).then(function (r) {
        if (r && r.error) { meldung(fehlerText(r.error) + ", schema.sql (v25) ausführen.", "warn"); return; }
        kurzMeldung("Entfernt.", ""); neu();
      });
    }
    function wartend(p) {
        var marken = [[p.obmann ? "wartet, Obmann" : p.slug ? "wartet" : "wartet, ohne Namen", "warn"]];
        var wann = p.angelegt ? "registriert " + seitText(p.angelegt) : "";
        var z = zeile(p, [
          h("button", { type: "button", class: "anfrage", text: "Freischalten", onclick: function () {
            speichern(kern.sb.from("profile").update({ freigeschaltet: true }).eq("id", p.id)).then(function (r2) {
              if (r2 && r2.error) { meldung(fehlerText(r2.error), "warn"); return; }
              kurzMeldung((p.name || "Konto") + " freigeschaltet ✓", "gut"); neu();
            });
          } }),
          h("button", { type: "button", class: "textknopf", text: "E-Mail", onclick: function () { mailAendern(p); } }),
          obmannKnopf(p),
          h("button", { type: "button", class: "textknopf", style: "color:var(--rot)", text: "Entfernen", onclick: function () { entfernen(p); } })
        ], marken, wann);
        if (!p.slug && !p.obmann) nameZuordnen(p, z);
        return z;
    }
    function dabei(p) {
          return zeile(p, [
            h("button", { type: "button", class: "textknopf", text: "Admin", title: "Zum Admin machen", onclick: function weiter() {
              if (!gefragt(weiter, this, arguments)((p.name || p.email) + " zum Admin machen? Kann dann freischalten und Admins ernennen.")) return;
              speichern(kern.sb.from("profile").update({ admin: true }).eq("id", p.id)).then(function (r2) { if (r2 && r2.error) meldung(fehlerText(r2.error), "warn"); neu(); });
            } }),
            h("button", { type: "button", class: "textknopf", text: "sperren", onclick: function () {
              speichern(kern.sb.from("profile").update({ freigeschaltet: false }).eq("id", p.id)).then(function (r) { if (ging(r)) neu(); });
            } }),
            h("button", { type: "button", class: "textknopf", text: "E-Mail", onclick: function () { mailAendern(p); } }),
            obmannKnopf(p),
            h("button", { type: "button", class: "textknopf", style: "color:var(--rot)", text: "Entfernen", onclick: function () { entfernen(p); } })
          ], p.obmann ? [["Obmann", "gut"]] : p.slug ? null : [["ohne Namen", "warn"]], null, rechteKasten(p));
    }
    function admin(p) {
        return zeile({ id: p.id, name: (p.name || p.slug || "(ohne Namen)") + (p.id === kern.session.user.id ? " (du)" : ""), email: p.email },
          [p.id === kern.session.user.id ? null : h("button", { type: "button", class: "textknopf", text: "Admin entfernen", onclick: function weiter() {
            if (!gefragt(weiter, this, arguments)((p.name || p.email) + " das Admin-Recht nehmen?")) return;
            speichern(kern.sb.from("profile").update({ admin: false, freigeschaltet: true }).eq("id", p.id)).then(function (r) { if (ging(r)) neu(); });
          } })]);
    }
    return { vergeben: vergeben, wartend: wartend, dabei: dabei, admin: admin };
  }
  function adminRendern(box) {
    namenAbgleichen();
    function neu() { adminRendern(box); }
    var K = kontoHelfer(neu), vergeben = K.vergeben;

    Promise.all([
      speichern(kern.sb.from("profile").select("id,name,slug,email,freigeschaltet,admin,obmann,rechte,angelegt,geaendert").order("name")),
      speichern(kern.sb.from("einladungen").select("*").order("angelegt", { ascending: false }))
    ]).then(function (rr) {
      var r = rr[0] || {};
      if (r.error) throw r.error;
      var alle = r.data || [];
      alle.forEach(function (x) { if (x.slug) vergeben[x.slug] = x.id; });
      var einladungen = (rr[1] && rr[1].data) || [];
      var offeneEin = einladungen.filter(function (e) { return !e.eingeloest_am; });
      var offen = alle.filter(function (p) { return !p.freigeschaltet && !p.admin; });
      leeren(box);
      box.appendChild(h("h4", { text: "Konten" }));
      box.appendChild(h("p", { class: "meta", text: alle.length + (alle.length === 1 ? " Konto · " : " Konten · ") + offen.length + (offen.length === 1 ? " wartet" : " warten")
        + (offeneEin.length ? " · " + offeneEin.length + " eingeladen, noch nicht registriert" : "") + "." }));

      // ---- Suchen und filtern. Bei sechzig Konten ist Scrollen keine
      //      Antwort mehr, und die Rechte will man gezielt setzen.
      var suchfeld = h("input", { type: "search", placeholder: "Name oder E-Mail suchen …", value: kontoSuche, autocomplete: "off" });
      var timer = null;
      suchfeld.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () { kontoSuche = suchfeld.value; neu(); }, 250);
      });
      var FILTER = [["", "Alle"], ["wartet", "Wartet"], ["rechte", "Mit Rechten"], ["obmann", "Obmänner"], ["ohne", "Ohne Namen"]];
      var filterLeiste = h("div", { class: "mg-leiste" }, FILTER.map(function (f) {
        return h("button", { type: "button", class: "filterknopf" + (kontoFilter === f[0] ? " aktiv" : ""), text: f[1],
          onclick: function () { kontoFilter = f[0]; neu(); } });
      }));
      box.appendChild(h("div", { class: "mg-form", style: "margin:0 0 4px" }, [suchfeld]));
      box.appendChild(filterLeiste);

      var f = ohneUmlaut(kontoSuche);
      function passt(p) {
        if (kontoFilter === "wartet" && (p.freigeschaltet || p.admin)) return false;
        if (kontoFilter === "rechte" && !(p.rechte || []).length) return false;
        if (kontoFilter === "obmann" && !p.obmann) return false;
        if (kontoFilter === "ohne" && p.slug) return false;
        if (!f) return true;
        return ohneUmlaut((p.name || "") + " " + (p.email || "") + " " + (p.slug || "")).indexOf(f) >= 0;
      }
      offen = offen.filter(passt);

      // ---- wer wartet
      if (!offen.length) box.appendChild(h("p", { class: "meta", text: kontoSuche || kontoFilter ? "Niemand, der wartet, passt dazu." : "Niemand wartet." }));
      offen.sort(function (a, b) { return String(a.angelegt || "") < String(b.angelegt || "") ? -1 : 1; });
      offen.forEach(function (p) { box.appendChild(K.wartend(p)); });

      // ---- Einladung vorbereiten
      var eMail = h("input", { type: "email", placeholder: "E-Mail des Kollegen", autocomplete: "off" });
      var eName = h("select", { class: "mg-select" }, [h("option", { value: "", text: "Name (optional)" })]
        .concat((kern.ctx.daten.personen || []).map(function (x) { return h("option", { value: x.slug, text: x.name }); })));
      var eFrei = h("input", { type: "checkbox" }); eFrei.checked = true;
      var eAdmin = h("input", { type: "checkbox" });
      var einlBox = h("details", { class: "tausch", style: "margin-top:8px" }, [
        h("summary", { class: "neu-anlegen", text: "Konto vorbereiten (Einladung)" }),
        h("div", { class: "mg-form" }, [
          h("p", { class: "meta", style: "margin:0", text: "Trag die Adresse des Kollegen ein. Registriert er sich damit, ist er sofort dabei, "
            + "mit dem hinterlegten Namen und ohne dass du noch einmal freischalten musst. Das Passwort vergibt er selbst; "
            + "ein Konto ohne ihn anzulegen geht nicht, dafür müsste der geheime Schlüssel in der App liegen." }),
          eMail, eName,
          h("label", { class: "schalter" }, [eFrei, " sofort freischalten"]),
          // Das darf nur ein Admin (v99)
          kern.profil.admin ? h("label", { class: "schalter" }, [eAdmin, " gleich zum Admin machen"]) : null,
          h("button", { type: "button", class: "anfrage", text: "Einladung anlegen", onclick: function () {
            var adr = eMail.value.trim().toLowerCase();
            if (!adr || adr.indexOf("@") < 0) { meldung("Bitte eine E-Mail-Adresse eintragen.", "warn"); return; }
            // Gibt es das Konto schon, aendert eine Einladung nichts mehr -
            // der Trigger greift nur beim Anlegen.
            var schon = alle.filter(function (x) { return String(x.email || "").toLowerCase() === adr; })[0];
            if (schon) {
              meldung("Mit dieser Adresse gibt es schon ein Konto (" + (schon.name || "ohne Namen")
                + "). Eine Einladung ändert daran nichts, bitte oben freischalten.", "warn");
              return;
            }
            var person = eName.value ? kern.ctx.personMit(eName.value) : null;
            speichern(kern.sb.from("einladungen").upsert({ email: adr, slug: eName.value || null,
              name: person ? person.name : null, freischalten: eFrei.checked, admin: eAdmin.checked,
              von: kern.profil.name || kern.profil.slug, eingeloest_am: null }, { onConflict: "email" }))
              .then(function (r2) {
                if (r2 && r2.error) { meldung(fehlerText(r2.error) + ", schema.sql (v25) ausführen.", "warn"); return; }
                eMail.value = ""; kurzMeldung("Eingeladen ✓ Der Kollege registriert sich mit dieser Adresse.", "gut"); neu();
              });
          } })])
      ]);
      offeneEin.forEach(function (e) {
        einlBox.appendChild(h("div", { class: "sperre" }, [
          h("span", {}, [h("b", { text: e.email }),
            h("small", { class: "meta", style: "display:block", text: (e.name || "ohne Namen")
              + (e.admin ? " · Admin" : e.freischalten ? " · sofort frei" : "")
              + (e.angelegt ? " · eingeladen " + seitText(e.angelegt) : "") })]),
          h("button", { type: "button", class: "textknopf", style: "color:var(--rot)", text: "löschen", onclick: function () {
            speichern(kern.sb.from("einladungen").delete().eq("email", e.email)).then(function (r) { if (ging(r)) neu(); });
          } })]));
      });
      box.appendChild(einlBox);

      // ---- dabei
      var freie = alle.filter(function (p) { return p.freigeschaltet && !p.admin; }).filter(passt);
      if (freie.length) {
        var det = h("details", { class: "tausch" }, [h("summary", { text: freie.length + " freigeschaltet" })]);
        // Wer sucht, will die Treffer sehen und nicht erst aufklappen
        if (kontoSuche || kontoFilter) det.open = true;
        freie.forEach(function (p) { det.appendChild(K.dabei(p)); });
        box.appendChild(det);
      }

      // ---- Admins
      var admins = alle.filter(function (p) { return p.admin; }).filter(passt);
      var adet = h("details", { class: "tausch" }, [h("summary", { text: admins.length + (admins.length === 1 ? " Admin" : " Admins") })]);
      if ((kontoSuche || kontoFilter) && admins.length) adet.open = true;
      admins.forEach(function (p) { adet.appendChild(K.admin(p)); });
      box.appendChild(adet);
      box.appendChild(hilfe([ADMIN_FUSS, "„Entfernen“ löscht die Profilzeile, nicht den Zugang selbst, "
        + "den löscht nur das Supabase-Dashboard (Authentication → Users). Dasselbe gilt für die Adresse zum Anmelden."]));
      zaehler().then(zaehlerAnzeigen);
    }).catch(function (e) { leeren(box); box.appendChild(h("p", { class: "achtung", text: fehlerText(e) })); });
  }

  return {
    zeige: zeigeAdmin,
    // Fuer tests/test_abrechnung.js: rechnet ohne Oberflaeche
    pruefstand: {
      kollegenAkten: kollegenAkten, akteFehlt: akteFehlt, vereinTeams: vereinTeams, offeneVereine: offeneVereine, fehltListe: fehltListe, fehltText: fehltText, fehltSatz: fehltSatz, fehltOrdnen: fehltOrdnen,
      angeschriebenAm: angeschriebenAm, angeschriebenAufraeumen: angeschriebenAufraeumen,
      probeBefund: probeBefund, laufLage: laufLage, berichteLage: berichteLage, hallAusHinweis: hallAusHinweis, zeitAusHinweis: zeitAusHinweis, vorschlaegeBuendeln: vorschlaegeBuendeln, vorschlagWechsel: vorschlagWechsel, vorschlagPlan: vorschlagPlan, hallenGruppen: hallenGruppen, doppelteGruppen: doppelteGruppen,
      gespielt: gespielt, gruppenSchluessel: gruppenSchluessel, keinVerein: keinVerein,
      saisonUebernahme: saisonUebernahme, saisonVerschieben: saisonVerschieben,
      vereineOhneAnschrift: vereineOhneAnschrift, gebuehrenPosten: gebuehrenPosten
    }
  };
};
