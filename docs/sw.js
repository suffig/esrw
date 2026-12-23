/* Service Worker: macht die Seite offline benutzbar.
 *
 * Grundregel: Inhalte immer zuerst aus dem Netz holen, damit niemand alte
 * Einteilungen sieht. Nur wenn das Netz nicht antwortet - Hallenkeller,
 * Parkhaus, Zug - kommt die zuletzt gespeicherte Fassung zum Zug.
 */

const VERSION = "v1.99";
const CACHE = "einteilungen-" + VERSION;

// Wird beim ersten Besuch gespeichert, damit die App auch dann startet,
// wenn sie offline geoeffnet wird.
// Was nur manche brauchen, steht nicht hier: portal.js, admin.js, extras.js
// und attrappe.js landen im Speicher, sobald sie jemand benutzt.
const GRUNDGERUEST = [
  // Die Einteilungen stehen nicht hier: sie liegen im geschuetzten Speicher,
  // app.js merkt sie sich selbst (holeDatei, Cache "esrw-daten").
  "./rechnung.js",
  "./scanner.js",
  "./scan.js",
  "./abrechnung/vorlage.json",
  "./abrechnung/blanko.pdf",
  "./supabase.json",
  "./gebuehren.json",
  "./strafen.json",
  "./bestimmungen.json",
  "./spielzeiten.json",
  "./push.json",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./apple-touch-icon.png",
  "./logo-96.png",
  "./logo-256.png",
  "./fremd/supabase-2.116.0.js",
  "./fonts/manrope-v23-latin.woff2",
  "./fonts/manrope-v23-latin-ext.woff2",
];

// Die Seite und ihre Skripte. Geholt wird jedes unter genau der Adresse, die
// auch die Seite benutzt (app.js?v=363): dann kommt es aus dem
// Zwischenspeicher des Browsers. Ohne ?v= lud bis Fassung 362 jedes Geraet
// nach jeder neuen Fassung beide grossen Dateien zweimal - und konnte von der
// Auslieferung noch die vorige bekommen. Abgelegt wird ohne ?v=, wie unten.
function seiteAblegen(c) {
  return fetch("./", { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.clone().text().then((html) => {
      const v = (html.match(/app\.js\?v=[\d.]+/) || ["app.js"])[0].slice("app.js".length);
      const start = (html.match(/start\.js\?v=[\d.]+/) || ["start.js"])[0];
      const skripte = [start, "app.js" + v, "mitglieder.js" + v].map((n) => fetch("./" + n)
        .then((a) => (a.ok ? c.put("./" + n.split("?")[0], a) : null)).catch(() => null));
      return Promise.all([c.put("./index.html", r.clone()), c.put("./", r)].concat(skripte));
    });
  });
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // Einzeln, damit eine fehlende Datei nicht die ganze Installation kippt
      .then((c) => Promise.all([seiteAblegen(c).catch(() => null)].concat(GRUNDGERUEST.map(
        (p) => c.add(p).catch(() => null)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(
        namen.filter((n) => n.startsWith("einteilungen-") && n !== CACHE)
             .map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Echtes Push vom Workflow (push_senden.py): Nutzlast ist JSON mit
// titel, text, url. Ohne Nutzlast (Test aus den Browser-Werkzeugen) kommt
// eine allgemeine Meldung.
// Die letzten zehn Meldungen merken, damit man sie in der App nachlesen kann
// Fassung 346: eine Sammelnachricht bringt ihre Teile mit - in den
// Verlauf kommen die einzelnen Nachrichten, nicht "3 Mitteilungen"
function verlaufMerkenAlle(daten) {
  const teile = Array.isArray(daten.teile) && daten.teile.length ? daten.teile : [daten];
  return teile.reduce((kette, t, i) => kette.then(() => verlaufMerken(t, i)), Promise.resolve());
}

function verlaufMerken(daten, versatz) {
  return new Promise((ok) => {
    if (!self.indexedDB) return ok();
    const a = indexedDB.open("esrw-push", 1);
    a.onupgradeneeded = () => { try { a.result.createObjectStore("nachrichten", { keyPath: "zeit" }); } catch (e) {} };
    a.onerror = () => ok();
    a.onsuccess = () => {
      const db = a.result;
      try {
        const laden = db.transaction("nachrichten", "readwrite").objectStore("nachrichten");
        laden.put({ zeit: Date.now() - (versatz || 0), titel: daten.titel, text: daten.text, url: daten.url, tag: daten.tag || null });
        const alle = laden.getAllKeys();
        alle.onsuccess = () => {
          const keys = (alle.result || []).sort((x, y) => y - x).slice(10);
          const weg = db.transaction("nachrichten", "readwrite").objectStore("nachrichten");
          keys.forEach((k) => weg.delete(k));
          setTimeout(() => { db.close(); ok(); }, 50);
        };
        alle.onerror = () => { db.close(); ok(); };
      } catch (e) { ok(); }
    };
  });
}

self.addEventListener("push", (e) => {
  let daten = { titel: "Einteilungen", text: "Es gibt Neues.", url: "./" };
  try { if (e.data) daten = Object.assign(daten, e.data.json()); } catch (err) {
    try { daten.text = e.data.text(); } catch (err2) {}
  }
  // Mit Adresse gibt es einen Route-Knopf (Android zeigt ihn, iOS nicht)
  const aktionen = daten.ort ? [{ action: "route", title: "Route" }, { action: "oeffnen", title: "Öffnen" }] : [];
  // Fassung 347: offene Fenster zaehlen ihre Glocke nach
  const melden = () => self.clients.matchAll({ type: "window" })
    .then((cs) => cs.forEach((c) => c.postMessage({ art: "push" }))).catch(() => {});
  e.waitUntil(verlaufMerkenAlle(daten).then(melden).then(() => self.registration.showNotification(daten.titel, {
    body: daten.text, icon: "icon-192.png", badge: "icon-192.png",
    tag: daten.tag || "einteilung", renotify: true, actions: aktionen,
    data: { url: daten.url, ort: daten.ort || null }
  })));
});

// Tippt jemand auf die Mitteilung, soll die App nach vorn kommen statt
// ein zweites Fenster zu oeffnen.
function kartenLink(ort) {
  const android = /Android/i.test(self.navigator.userAgent || "");
  return android ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(ort)
                 : "https://maps.apple.com/?daddr=" + encodeURIComponent(ort);
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  if (e.action === "route" && e.notification.data && e.notification.data.ort) {
    e.waitUntil(self.clients.openWindow(kartenLink(e.notification.data.ort)));
    return;
  }
  const zielPfad = (e.notification.data && e.notification.data.url) || "./";
  const ziel = new URL(zielPfad, self.location).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((fenster) => {
        for (const f of fenster) {
          if (f.url.split("#")[0] === ziel.split("#")[0] && "focus" in f) { f.navigate && f.navigate(ziel); return f.focus(); }
        }
        return self.clients.openWindow(ziel);
      })
  );
});

// Ob der Server gerade antwortet. navigator.onLine im Fenster weiss das
// nicht - es meldet nur, ob ueberhaupt eine Verbindung besteht, und sagt
// "online", waehrend in der Halle nichts durchkommt. Hier faellt die
// Entscheidung, also wird sie von hier gemeldet.
//
// Nur beim Wechsel: ein Seitenaufruf holt zwanzig Dateien, und zwanzigmal
// dieselbe Meldung waere nur Laerm.
let netzGeht = null;
function netzMelden(geht) {
  if (netzGeht === geht) return;
  netzGeht = geht;
  self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then((fenster) => fenster.forEach((f) => f.postMessage({ art: "netz", erreichbar: geht })))
    .catch(() => {});
}

self.addEventListener("fetch", (e) => {
  const anfrage = e.request;
  if (anfrage.method !== "GET") return;

  const url = new URL(anfrage.url);
  if (url.origin !== self.location.origin) return;

  // Kalenderdateien nie aus dem Zwischenspeicher beantworten - die holt sich
  // das Betriebssystem selbst, und veraltete Termine waeren schlimmer als gar
  // keine Antwort.
  if (url.pathname.endsWith(".ics")) return;

  // Die Seite selbst beim Server nachfragen (1.95): der Browser darf sie sonst
  // zehn Minuten lang aus seinem Speicher nehmen, samt der alten Version.
  const frage = anfrage.mode === "navigate" ? new Request(anfrage, { cache: "no-cache" }) : anfrage;
  e.respondWith(
    fetch(frage)
      .then((antwort) => {
        netzMelden(true);
        if (antwort && antwort.ok) {
          const kopie = antwort.clone();
          // Ohne ?v=... ablegen, sonst liegt dieselbe Datei unter jeder
          // Versionsnummer neu im Speicher und wird nie wiedergefunden.
          const schluessel = new Request(url.origin + url.pathname, { credentials: "same-origin" });
          caches.open(CACHE).then((c) => c.put(schluessel, kopie)).catch(() => {});
        }
        return antwort;
      })
      // ?v=... in der Adresse ignorieren, sonst findet der Cache app.js nicht
      .catch(() => {
        netzMelden(false);
        return caches.match(anfrage, { ignoreSearch: true }).then((treffer) => {
        if (treffer) return treffer;
        // index.html als Notnagel gilt NUR fuer Seitenaufrufe. Frueher kam
        // sie auch als Antwort auf app.js oder mitglieder.js - der Browser
        // lehnt HTML als Skript ab ("nosniff"), und die App meldete dann
        // "nicht ladbar", obwohl nur das Netz kurz weg war.
        if (anfrage.mode === "navigate" || anfrage.destination === "document") {
          return caches.match("./index.html");
        }
        return new Response("", { status: 504, statusText: "offline" });
        });
      })
  );
});
