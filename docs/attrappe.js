/* Attrappe fuer Supabase: nur zum Ausprobieren und fuer den Klicktest, wenn in
 * supabase.json "mock": true steht. Im Betrieb wird sie nie geladen (bis
 * Fassung 362 steckte sie in mitglieder.js und ging an alle). */

window.EsrwAttrappe = (function () {
  "use strict";


  // --------------------------------------------------------- Attrappe
  //
  // Bildet die Aufrufe nach, die dieses Modul benutzt (Auth, Tabellen mit
  // Filtern, Storage). Passwoerter liegen im Klartext im localStorage -
  // eine Attrappe zum Ausprobieren der Oberflaeche, kein Login.

  function attrappe() {
    function lies(k, std) { try { return JSON.parse(localStorage.getItem("mock_" + k)) || std; } catch (e) { return std; } }
    function schreib(k, v) { localStorage.setItem("mock_" + k, JSON.stringify(v)); }
    var hoerer = [];
    function sitzung() {
      var s = lies("session", null);
      return s ? { user: { id: s.id, email: s.email } } : null;
    }
    function melde() { var s = sitzung(); hoerer.forEach(function (f) { f(s ? "SIGNED_IN" : "SIGNED_OUT", s); }); }

    function tabelle(name) {
      var filter = [], sortierung = null, aktion = null, nutz = null, opt = null, limitN = null, vonN = 0;
      function passt(z) {
        return filter.every(function (f) {
          var v = z[f[0]];
          switch (f[1]) {
            case "eq": return v === f[2];
            case "neq": return v !== f[2];
            case "is": return f[2] === null ? v == null : v === f[2];
            case "not_is": return f[2] === null ? v != null : v !== f[2];
            case "in": return f[2].indexOf(v) >= 0;
            case "gte": return v >= f[2];
            case "lte": return v <= f[2];
            case "lt": return v < f[2];
            case "cs": return Array.isArray(v) && (Array.isArray(f[2]) ? f[2] : [f[2]]).every(function (x) { return v.indexOf(x) >= 0; });
          }
          return true;
        });
      }
      function ausfuehren() {
        // mock_fehlt: Tabellen und Funktionen, die es "noch nicht gibt" - so
        // laesst sich der Rueckfall vor dem Einspielen des Schemas ansehen
        if (lies("fehlt", []).indexOf(name) >= 0) return { data: null, error: { code: "PGRST205", message: "Could not find the table 'public." + name + "' in the schema cache" } };
        var zeilen = lies(name, []);
        if (!aktion || aktion === "select") {
          var t = zeilen.filter(passt);
          if (sortierung) t.sort(function (a, b) { var x = a[sortierung[0]], y = b[sortierung[0]]; return (x < y ? -1 : x > y ? 1 : 0) * (sortierung[1] ? 1 : -1); });
          if (limitN || vonN) t = t.slice(vonN, limitN ? vonN + limitN : undefined);
          return { data: t, error: null };
        }
        if (aktion === "insert" || aktion === "upsert") {
          var liste = Array.isArray(nutz) ? nutz : [nutz], raus = [];
          liste.forEach(function (o) {
            var i = -1;
            if (aktion === "upsert") {
              var felder = name === "profile" ? ["id"] : opt && opt.onConflict ? opt.onConflict.split(",") : ["id"];
              i = zeilen.findIndex(function (z) { return felder.every(function (f) { return z[f.trim()] === o[f.trim()]; }); });
            }
            var neu = Object.assign({}, i >= 0 ? zeilen[i] : { id: o.id || ("m" + Date.now() + Math.random().toString(36).slice(2)), angelegt: new Date().toISOString() },
                                    o, { geaendert: new Date().toISOString() });
            if (i >= 0 && opt && opt.ignoreDuplicates) return;
            if (i >= 0) zeilen[i] = neu; else zeilen.push(neu);
            raus.push(neu);
          });
          schreib(name, zeilen);
          return { data: raus, error: null };
        }
        if (aktion === "update") {
          var geaendert = [];
          zeilen.forEach(function (z) { if (passt(z)) { Object.assign(z, nutz, { geaendert: new Date().toISOString() }); geaendert.push(z); } });
          schreib(name, zeilen);
          return { data: geaendert, error: null };
        }
        if (aktion === "delete") {
          var geloescht = zeilen.filter(passt);
          schreib(name, zeilen.filter(function (z) { return !passt(z); }));
          return { data: geloescht, error: null };
        }
        return { data: null, error: { message: "unbekannte Aktion" } };
      }
      var api = {
        select: function () { if (!aktion) aktion = "select"; return api; },
        eq: function (f, w) { filter.push([f, "eq", w]); return api; },
        neq: function (f, w) { filter.push([f, "neq", w]); return api; },
        is: function (f, w) { filter.push([f, "is", w]); return api; },
        not: function (f, op, w) { filter.push([f, "not_" + op, w]); return api; },
        in: function (f, w) { filter.push([f, "in", w]); return api; },
        contains: function (f, w) { filter.push([f, "cs", w]); return api; },
        gte: function (f, w) { filter.push([f, "gte", w]); return api; },
        lte: function (f, w) { filter.push([f, "lte", w]); return api; },
        lt: function (f, w) { filter.push([f, "lt", w]); return api; },
        order: function (f, o) { sortierung = [f, !(o && o.ascending === false)]; return api; },
        limit: function (n) { limitN = n; return api; },
        range: function (a, b) { vonN = a; limitN = b - a + 1; return api; },
        insert: function (o) { aktion = "insert"; nutz = o; return api; },
        upsert: function (o, op) { aktion = "upsert"; nutz = o; opt = op; return api; },
        update: function (o) { aktion = "update"; nutz = o; return api; },
        delete: function () { aktion = "delete"; return api; },
        maybeSingle: function () { return Promise.resolve().then(ausfuehren).then(function (r) { return { data: (r.data || [])[0] || null, error: r.error }; }); },
        then: function (ok, nein) { return Promise.resolve().then(ausfuehren).then(ok, nein); }
      };
      return api;
    }

    function ablage(bucket) {
      return {
        upload: function (pfad, datei) {
          return new Promise(function (ok) {
            if (datei.size > 1500000) return ok({ data: null, error: { message: "Attrappe: Datei über 1,5 MB" } });
            var r = new FileReader();
            r.onload = function () { try { localStorage.setItem("mock_datei_" + bucket + "/" + pfad, r.result); ok({ data: { path: pfad }, error: null }); }
                                     catch (e) { ok({ data: null, error: { message: "Speicher im Browser voll" } }); } };
            r.onerror = function () { ok({ data: null, error: { message: "Datei nicht lesbar" } }); };
            r.readAsDataURL(datei);
          });
        },
        createSignedUrl: function (pfad) {
          return Promise.resolve({ data: { signedUrl: localStorage.getItem("mock_datei_" + bucket + "/" + pfad) || "" }, error: null });
        },
        download: function (pfad) {
          var url = localStorage.getItem("mock_datei_" + bucket + "/" + pfad);
          if (!url) return Promise.resolve({ data: null, error: { message: "Object not found" } });
          // Selbst dekodiert: fetch auf data: sperrt die CSP (connect-src)
          var teil = url.split(","), art = (/^data:([^;,]+)/.exec(teil[0]) || [])[1] || "application/octet-stream";
          var roh = atob(teil[1] || ""), bytes = new Uint8Array(roh.length);
          for (var i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
          return Promise.resolve({ data: new Blob([bytes], { type: art }), error: null });
        },
        remove: function (pfade) {
          pfade.forEach(function (p) { localStorage.removeItem("mock_datei_" + bucket + "/" + p); });
          return Promise.resolve({ data: pfade, error: null });
        }
      };
    }

    return {
      _attrappe: true,
      // Fuer den Klicktest: ein Konto, das noch auf die Freischaltung wartet
      _wartet: localStorage.getItem("mock_wartet") === "1",
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: sitzung() } }); },
        onAuthStateChange: function (f) { hoerer.push(f); return { data: { subscription: { unsubscribe: function () {} } } }; },
        signUp: function (p) {
          var nutzer = lies("users", {});
          if (nutzer[p.email]) return Promise.resolve({ error: { message: "Konto gibt es schon" } });
          nutzer[p.email] = { id: "u_" + btoa(p.email).replace(/=/g, ""), pw: p.password };
          schreib("users", nutzer);
          schreib("session", { id: nutzer[p.email].id, email: p.email });
          // wie der Trigger neues_konto(): der getippte Name steht im Profil
          var mit = (p.options && p.options.data) || {};
          schreib("profile", lies("profile", []).concat([{ id: nutzer[p.email].id, email: p.email, slug: mit.slug || null, name: mit.name || null, obmann: !!mit.obmann }]));
          melde();
          return Promise.resolve({ data: { user: { id: nutzer[p.email].id }, session: sitzung() }, error: null });
        },
        signInWithPassword: function (p) {
          var nutzer = lies("users", {});
          var u = nutzer[p.email];
          if (!u || u.pw !== p.password) return Promise.resolve({ error: { message: "Invalid login credentials" } });
          schreib("session", { id: u.id, email: p.email });
          melde();
          return Promise.resolve({ data: { session: sitzung() }, error: null });
        },
        signOut: function () { localStorage.removeItem("mock_session"); melde(); return Promise.resolve({ error: null }); },
        resetPasswordForEmail: function () { return Promise.resolve({ error: null }); },
        signInWithOtp: function () { return Promise.resolve({ data: {}, error: null }); },
        resend: function () { return Promise.resolve({ error: null }); },
        // Passkeys nur zum Ansehen der Oberflaeche: echte WebAuthn-Zeremonien
        // gibt es in der Attrappe nicht
        signInWithPasskey: function () { return Promise.resolve({ data: {}, error: { code: "passkey_disabled", message: "Passkey disabled (Attrappe)" } }); },
        registerPasskey: function () {
          var l = lies("passkeys", []); l.push({ id: "pk" + Date.now(), friendly_name: "iCloud-Schlüsselbund", created_at: new Date().toISOString() });
          localStorage.setItem("mock_passkeys", JSON.stringify(l)); return Promise.resolve({ data: l[l.length - 1], error: null });
        },
        passkey: {
          list: function () { return Promise.resolve({ data: lies("passkeys", []), error: null }); },
          delete: function (o) { localStorage.setItem("mock_passkeys", JSON.stringify(lies("passkeys", []).filter(function (x) { return x.id !== o.passkeyId; }))); return Promise.resolve({ error: null }); }
        },
        updateUser: function (p) {
          var s = sitzung(); if (!s) return Promise.resolve({ error: { message: "nicht angemeldet" } });
          var nutzer = lies("users", {}); if (nutzer[s.user.email] && p.password) nutzer[s.user.email].pw = p.password;
          schreib("users", nutzer); return Promise.resolve({ data: { user: s.user }, error: null });
        }
      },
      from: tabelle,
      storage: { from: ablage },
      rpc: function (name, args) {
        if (lies("fehlt", []).indexOf(name) >= 0) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + name + " in the schema cache" } });
        // Nachgebaut wie die Funktion in schema.sql (v55): umhaengen,
        // was an der alten Kennung haengt, und die Zuordnung merken.
        // v69: wie in schema.sql - je Person und Bucket, die Person aus dem
        // ersten Ordner des Pfads
        if (name === "speicher_je_person") {
          var jeP = {}, prM = lies("profile", []);
          Object.keys(localStorage).forEach(function (k) {
            var m = /^mock_datei_([^/]+)\/(.+)$/.exec(k); if (!m) return;
            var uid = m[2].split("/")[0], sch = uid + "|" + m[1];
            if (!jeP[sch]) {
              var p = prM.filter(function (x) { return x.id === uid; })[0];
              jeP[sch] = { uid: p ? uid : null, anzeige: p ? p.name : null, bucket: m[1], anzahl: 0, bytes: 0 };
            }
            jeP[sch].anzahl++; jeP[sch].bytes += Math.round(String(localStorage.getItem(k)).length * 0.75);
          });
          return Promise.resolve({ data: Object.keys(jeP).map(function (s) { return jeP[s]; }), error: null });
        }
        // v101: zaehlt wie die Datenbank nur, wenn es freigegeben ist, und nie fuer Admins
        if (name === "nutzung_zaehlen") {
          var sN = sitzung(), ichN = sN && lies("profile", []).filter(function (x) { return x.id === sN.user.id; })[0];
          var an = lies("funktionen", []).some(function (x) { return x.schluessel === "nutzung" && x.aktiv; });
          if (!ichN || ichN.admin || !an) return Promise.resolve({ data: null, error: null });
          var mo = new Date(); mo.setHours(12, 0, 0, 0); mo.setDate(mo.getDate() - (mo.getDay() + 6) % 7);
          var wo = mo.toISOString().slice(0, 10), nz = lies("nutzung", []);
          Object.keys(args.p).forEach(function (k) {
            var z = nz.filter(function (x) { return x.woche === wo && x.schluessel === k; })[0];
            if (!z) { z = { woche: wo, schluessel: k, besuche: 0, aufrufe: 0 }; nz.push(z); }
            z.besuche += args.p[k][0]; z.aufrufe += args.p[k][1];
          });
          schreib("nutzung", nz);
          return Promise.resolve({ data: null, error: null });
        }
        // v82: Zahl der Push-Geraete je Konto, nur fuer Admins
        if (name === "push_geraete_je_konto") {
          var jeK = {}, sA = sitzung();
          var ichA = sA && lies("profile", []).filter(function (x) { return x.id === sA.user.id; })[0];
          if (ichA && ichA.admin) lies("push_abos", []).forEach(function (a) { jeK[a.user_id] = (jeK[a.user_id] || 0) + 1; });
          return Promise.resolve({ data: Object.keys(jeK).map(function (u) { return { uid: u, geraete: jeK[u] }; }), error: null });
        }
        // v89: Version je Geraet, nur fuer Admins, ohne Endpunkt und Schluessel
        if (name === "push_versionen") {
          var sV = sitzung();
          var ichV = sV && lies("profile", []).filter(function (x) { return x.id === sV.user.id; })[0];
          var zeilenPV = ichV && ichV.admin ? lies("push_abos", []).map(function (a) {
            return { uid: a.user_id, geraet: a.geraet || null, app_version: a.app_version || null, zuletzt: a.zuletzt || null, angelegt: a.angelegt || null };
          }) : [];
          return Promise.resolve({ data: zeilenPV, error: null });
        }
        // v68: nur Zahlen je Abzeichen, wie in schema.sql
        if (name === "abzeichen_seltenheit") {
          var zeilenV = lies("abzeichen_verdient", []), je = {};
          zeilenV.forEach(function (z) { (z.ids || []).forEach(function (id) { je[id] = (je[id] || 0) + 1; }); });
          return Promise.resolve({ data: Object.keys(je).map(function (id) { return { id: id, anzahl: je[id], gesamt: zeilenV.length }; }), error: null });
        }
        if (name === "spiele_zusammenfuehren") {
          var a = (args || {}).p_alt, b = (args || {}).p_neu;
          if (!a || !b || a === b) return Promise.resolve({ error: { message: "Kennungen muessen verschieden sein" } });
          var erg = {}, PAARE = [["einsaetze", "einsaetze"], ["gesuche", "gesuche"],
            ["mitfahrten", "mitfahrten"], ["spielnotizen", "notizen"],
            ["spiel_meldungen", null], ["spielkommentare", "kommentare"]];
          PAARE.forEach(function (p) {
            var zeilen = lies(p[0], []), n = 0;
            // erst die Zeile weg, die am Ziel schon existiert
            zeilen = zeilen.filter(function (z) {
              return !(z.kennung === a && zeilen.some(function (y) {
                return y.kennung === b && y.user_id === z.user_id; }));
            });
            zeilen.forEach(function (z) { if (z.kennung === a) { z.kennung = b; n++; } });
            schreib(p[0], zeilen);
            if (p[1]) erg[p[1]] = n;
          });
          var rg = lies("rechnungen", []), nr = 0;
          rg.forEach(function (z) {
            if ((z.kennungen || []).indexOf(a) >= 0) {
              z.kennungen = z.kennungen.map(function (k) { return k === a ? b : k; }); nr++;
            }
          });
          schreib("rechnungen", rg); erg.rechnungen = nr;
          schreib("spiele_archiv", lies("spiele_archiv", []).filter(function (z) { return z.kennung !== a; }));
          var zu = lies("spiel_zusammen", []).filter(function (z) { return z.alt !== a; });
          zu.forEach(function (z) { if (z.neu === a) z.neu = b; });
          zu.push({ alt: a, neu: b, von: "Attrappe", geaendert: new Date().toISOString() });
          schreib("spiel_zusammen", zu);
          return Promise.resolve({ data: erg, error: null });
        }
        if (name === "spiel_anhang") {
          var kk = (args || {}).p_kennung;
          function zaehl(t, pruef) {
            return lies(t, []).filter(function (z) {
              return z.kennung === kk && (!pruef || pruef(z)); }).length;
          }
          return Promise.resolve({ data: {
            einsaetze: zaehl("einsaetze"),
            bezahlt: zaehl("einsaetze", function (z) { return z.bezahlt != null; }),
            mit_betrag: zaehl("einsaetze", function (z) { return z.verguetung != null; }),
            notizen: zaehl("spielnotizen"), mitfahrten: zaehl("mitfahrten"),
            gesuche: zaehl("gesuche"), kommentare: zaehl("spielkommentare"),
            rechnungen: lies("rechnungen", []).filter(function (z) {
              return (z.kennungen || []).indexOf(kk) >= 0; }).length
          }, error: null });
        }
        if (name !== "konto_loeschen") return Promise.resolve({ error: { message: "unbekannt" } });
        var s = sitzung(); if (!s) return Promise.resolve({ error: { message: "nicht angemeldet" } });
        ["profile", "einsaetze", "gesuche", "angebote", "sperren", "push_abos", "hallen_notizen", "kontakte", "mitfahrten", "spielnotizen", "portal_tage", "portal_meldungen"].forEach(function (t) {
          schreib(t, lies(t, []).filter(function (z) { return (z.user_id || z.id) !== s.user.id; }));
        });
        var nutzer = lies("users", {}); delete nutzer[s.user.email]; schreib("users", nutzer);
        localStorage.removeItem("mock_session"); melde();
        return Promise.resolve({ data: null, error: null });
      }
    };
  }

  return attrappe;
})();
