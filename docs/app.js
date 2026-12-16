/* Logik der Startseite. Frueher inline in index.html; eigene Datei, damit
 * die Content-Security-Policy keine Inline-Skripte erlauben muss. */
(function () {
  "use strict";

  var basis = location.href.split("#")[0].split("?")[0].replace(/index\.html$/, "").replace(/\/?$/, "/");

  // Wird einmal je Version gezeigt, damit die Kollegen neue Funktionen finden.
  // Hoechstens vier Punkte: mit sechs schob die Karte das naechste Spiel
  // unter den Bildschirmrand (gemessen bei 375 px).
  // Version 1.10: alle Versionen stehen unter Mehr -> Was ist neu, die
  // neueste vorn (test_versionsnummer prueft das). Die Karte auf Start zeigt
  // die neueste ohne "leise" - Kleinkram holt sie nicht zurueck.
  // Seit 1.20: ein Punkt als [Text, Funktion] steht nur da, wo die Funktion
  // zu sehen ist - fuer Admins mit der Marke "Beta", fuer alle anderen erst
  // nach der Freigabe.
  var VERSIONEN = [
    { version: "1.82", datum: "16.12.2026", leise: true, punkte: [
      ["Jahresmappe: Jahresabschluss, Fahrtenbuch, Jahresliste und Belege eines Jahres in einer Datei, ohne Gewähr und nur für dich privat", "jahresmappe"],
      ["Admin → Funktionen: Betas stehen nach Themen und lassen sich als Paket freigeben", "admin"],
      "Jahresabschluss: die Kilometer passen jetzt zum Betrag daneben und zum Fahrtenbuch"
    ] },
    { version: "1.81", datum: "16.12.2026", leise: true, punkte: [
      ["Passt eine Paarung nicht in eine Zeile, steht der Heimverein oben und der Gast darunter", "paarung_umbruch"],
      ["Spielplan: an deinen eigenen Spielen steht, mit wem du pfeifst, statt deines Namens", "mit_wem"],
      ["Abrechnung: ist alles erledigt, steht das nur noch in einer Zeile", "abrechnung_ruhig"]
    ] },
    { version: "1.80", datum: "16.12.2026", leise: true, punkte: [
      "Sicherheit: die App spricht nur noch mit ihrer eigenen Datenbank",
      "Die Glückwunschkarte auf Start ist im dunklen Design wieder lesbar"
    ] },
    { version: "1.79", datum: "16.12.2026", leise: true, punkte: [
      "Sicherheit: Wer noch auf die Freischaltung wartet, kann nur begrenzt viel ablegen",
      ["Admin → Funktionen: beim Freigeben kommt mit, was die Funktion braucht", "admin"]
    ] },
    { version: "1.78", datum: "16.12.2026", leise: true, punkte: [
      "Sicherheit: beim Abmelden räumt die App deine Daten vom Gerät und schaltet dort Push aus; nach dem Anmelden schaltest du Push wieder ein"
    ] },
    { version: "1.77", datum: "16.12.2026", leise: true, punkte: [
      "Datenschutz: auch Anmeldung und Karten laden ihre Programmteile von der App selbst",
      "Sicherheit: unter Nachrichten, Gesuchen und Kontakten steht immer der echte Absender"
    ] },
    { version: "1.76", datum: "16.12.2026", leise: true, punkte: [
      "Datenschutz: die Schrift kommt von der App selbst, beim Öffnen geht nichts mehr an Google"
    ] },
    { version: "1.75", datum: "16.12.2026", leise: true, punkte: [
      "Datenschutz: vor der Freischaltung zeigt die Datenbank auch die Spiele zum eigenen Namen nicht"
    ] },
    { version: "1.74", datum: "16.12.2026", leise: true, punkte: [
      "Datenschutz: die Einteilungen liegen nur noch im geschützten Speicher"
    ] },
    { version: "1.73", datum: "16.12.2026", leise: true, punkte: [
      "Datenschutz: die Einteilungen kommen aus einem geschützten Speicher, den nur Freigeschaltete lesen können"
    ] },
    { version: "1.72", datum: "15.12.2026", leise: true, punkte: [
      "Konto anlegen: den eigenen Namen wählst du wieder aus der Liste; stehst du nicht darin, tippst du ihn ein"
    ] },
    { version: "1.71", datum: "15.12.2026", leise: true, punkte: [
      "Datenschutz: ohne Anmeldung gibt die Datenbank nichts mehr heraus",
      "Die App startet wieder sofort mit dem letzten Stand, auch bei schlechtem Netz"
    ] },
    { version: "1.70", datum: "15.12.2026", leise: true, punkte: [
      "Strafrechner: die Restzeit einer laufenden Strafe geht jetzt mit Minuten und Sekunden, jede in einem eigenen Feld",
      ["Kompletter Spielplan unter Mehr: alle Spiele von ESRW und Verband, kommende und gespielte, jede Saison, mit Suche und CSV", "gesamtplan"]
    ] },
    { version: "1.61", datum: "15.12.2026", punkte: [
      "Regeln neu gestaltet: jedes Vergehen ist eine Zeile mit seinen Strafen, ein Tipp zeigt Namen und Handzeichen",
      "Regeln: ein Suchfeld für Strafen, Spielzeiten, Antrittsstärken und Bestimmungen zugleich, auch nach „SPD“ oder „Matchstrafe“",
      "Regeln: beim Scrollen bleibt oben nur noch eine schmale Leiste stehen"
    ] },
    { version: "1.60", datum: "15.12.2026", punkte: [
      ["Papierkorb: gelöschte Rechnungen, Notizen, Belege und Scans 30 Tage lang zurückholen, unter Einstellungen → Daten", "papierkorb"],
      ["Meine Daten: was die App über dich speichert, wer es sieht und wie lange", "meinedaten"],
      ["Benennt sich ein Verein um, bleibt die Vorgeschichte der Paarung erhalten", "vereinnamen"],
      "„Alles als ZIP“ enthält jetzt auch Rechnungen, Wohnort, Markierungen und Bewertungen"
    ] },
    { version: "1.55", datum: "15.12.2026", leise: true, punkte: [
      ["Benennt der Verband eine Liga um, laufen Tabelle und Ergebnisse unter dem neuen Namen weiter", "liganamen"],
      "Wer sein Konto löscht, löscht jetzt auch seine Scans an Spielen und Fotos zu Meldungen mit"
    ] },
    { version: "1.54", datum: "15.12.2026", leise: true, punkte: [
      ["Regeln: Vergehen nachschlagen, mit dem Code für den Spielbericht und der Regel im Regelbuch", "strafcodes"],
      ["Strafen und Rekorde zeigen im Juli und August zuerst die letzte ganze Saison", "strafstatistik"]
    ] },
    { version: "1.53", datum: "15.12.2026", leise: true, punkte: [
      ["Spielberichte: Die Vergehen heißen jetzt so wie im elektronischen Spielbericht des Verbands", "spielbericht"]
    ] },
    { version: "1.52", datum: "15.12.2026", leise: true, punkte: [
      ["Spielberichte: Alle Vergehen stehen jetzt auf Deutsch da, auch Spieldauer-Disziplinarstrafe, Stockhalten und Fehler beim Spielerwechsel", "spielbericht"],
      ["Rekorde: Tippfehler bei den Torzeiten zählen nicht mehr", "rekorde"],
      "Kleine Korrekturen bei Anteilen und Reihenfolge"
    ] },
    { version: "1.51", datum: "15.12.2026", leise: true, punkte: [
      "Selbst angelegte Spiele verschwinden nicht mehr, wenn beim Aktualisieren kurz die Verbindung hakt",
      ["Ligen: Ein gespieltes Spiel öffnet jetzt den Spielbericht", "ligaseite"],
      ["Spielbericht: Datum und Liga stehen oben, darunter ein Link zur Spielseite", "spielbericht"],
      ["Strafen je fünf Minuten: kürzere Jugendspiele werden richtig erkannt", "strafstatistik"]
    ] },
    { version: "1.50", datum: "15.12.2026", punkte: [
      ["Neu unter Mehr: Rekorde der Saison – torreichstes Spiel, höchster Sieg, größte Aufholjagd, schnellster Doppelschlag und mehr, jeder Eintrag öffnet den Spielbericht", "rekorde"],
      ["Zeitleiste: Tippe auf ein Tor oder eine Strafe, darunter steht, wer, wann und wofür", "zeitleiste"],
      ["Strafen im Verband: nach Altersklasse filtern, Strafen je fünf Minuten, und in den Spielberichten blätterst du mit den Pfeilen oder durch Wischen", "strafstatistik"],
      ["Tabellen, Strafen und Berichte bleiben über alle Saisons erhalten. Ab der zweiten Saison wählst du oben, welche du sehen willst", "spielbericht"]
    ] },
    { version: "1.45", datum: "15.12.2026", punkte: [
      ["Strafen im Verband: statt der Spiele ohne Strafe steht oben, in wie vielen Spielen es eine lange Strafe gab (5, 10 oder 20 Minuten)", "strafstatistik"],
      ["Spielberichte kommen zuverlässig viermal am Tag, und ein Bericht, der beim Abruf fehlte, wird noch einmal versucht", "spielbericht"],
      ["Die Seite eines einzelnen Spielberichts hat wieder einen Rand", "strafstatistik"]
    ] },
    { version: "1.44", datum: "14.12.2026", punkte: [
      ["Spielbericht: Tore als Punkt, Strafen gestreift, in Zeitleiste und Liste klar zu unterscheiden", "berichtfarben"],
      ["Strafen im Verband: die Spiele mit den meisten Strafminuten öffnen ihren Spielbericht", "strafstatistik"],
      ["Admins können Funktionen in der Beta ganz abschalten, auch für sich selbst", "admin"]
    ] },
    { version: "1.43", datum: "14.12.2026", punkte: [
      ["Spielbericht mit Zeitleiste: Tore und Strafen beider Teams über die ganze Spielzeit", "zeitleiste"],
      ["Spielbericht in Farben: Heim blau, Gast orange, an Teams, Toren und Strafen; Überzahl, Siegtor und große Strafen als Marke", "spielbericht"],
      ["Strafen im Verband: Altersklassen und Ligen in ihren Farben aus dem Spielplan", "strafstatistik"]
    ] },
    { version: "1.42", datum: "14.12.2026", punkte: [
      "Spiele aus dem Archiv finden ihre Notizen und Dokumente wieder zuverlässig",
      ["Spiele aus dem Archiv zeigen ihren Spielbericht; bisher hieß es dort fälschlich, es gebe keinen", "spielbericht"],
      ["Spielberichte werden schneller nachgeholt: bis zu 160 je Abruf statt 40", "spielbericht"]
    ] },
    { version: "1.41", datum: "14.12.2026", punkte: [
      ["Strafen im Verband mit Diagrammen: Heim und Gast, Vergehen, Strafarten, Drittel, Saisonverlauf und Altersklassen", "strafstatistik"],
      ["Ligen nach Altersklasse geordnet", "ligaseite"],
      ["Archiv: der Endstand ist nach dem Sieger getönt, blau für Heim, orange für Gast", "spielbericht"]
    ] },
    { version: "1.40", datum: "14.12.2026", punkte: [
      "Die App springt nicht mehr an den Anfang der Seite, wenn du zu ihr zurückkehrst",
      ["Strafen im Verband: alle Strafen aus den Spielberichten mit Vergehen, Anteilen, Strafarten, Dritteln, Ligen und Saisonverlauf, unter Mehr", "strafstatistik"],
      ["Strafprofil und deine Zahlen sagen, warum sie noch leer sind, statt zu fehlen", "strafprofil"],
      ["Spielseite: fehlt der Spielbericht, steht da, warum", "spielbericht"]
    ] },
    { version: "1.31", datum: "14.12.2026", punkte: [
      "Archiv und Änderungen laden jetzt alle Einträge: bisher brach die Datenbank bei 1000 Zeilen ab, ohne es zu melden",
      ["Vorgeschichte und deine Zahlen rechnen mit allen Spielen der Liga, nicht nur den ersten 1000", "spielbericht"],
      ["Ligaseite und Vorgeschichte zeigen die Tabelle des EHV, so wie der Verband sie führt", "ligaseite"]
    ] },
    { version: "1.30", datum: "14.12.2026", leise: true, punkte: [
      ["Ligaseite: Tabelle, Ergebnisse und kommende Spiele jeder Liga, unter Mehr → Ligen und aus Vorgeschichte und Spielbericht", "ligaseite"],
      ["Statistik: dein Strafprofil mit den häufigsten Vergehen und dem Vergleich zu anderen Spielen derselben Ligen", "strafprofil"]
    ] },
    { version: "1.23", datum: "14.12.2026", punkte: [
      "Spielseite: „Regeln für dieses Spiel“ neu gestaltet, mit Spielzeit, Pause, Verlängerung und Penalty als Kacheln und den Dokumenten als Liste",
      ["Regeln: der Kasten zum IIHF-Regelbuch steht in voller Breite, in der Regelkarte gibt es ihn als Zeile", "regelbuch"]
    ] },
    { version: "1.22", datum: "14.12.2026", leise: true, punkte: [
      ["Kommende Spiele: Vorgeschichte der Paarung mit Tabellenplatz beider Teams und den letzten Duellen", "vorgeschichte"],
      ["Spielbericht: eine Strafe antippen öffnet die Regel im IIHF-Regelbuch, unter Regeln steht das Regelbuch zum Nachlesen", "regelbuch"],
      ["Start: Admins sehen unter „Zu erledigen“, wenn die Sicherungsprobe oder ein Ablauf bei GitHub fehlschlägt", "admin_warnung"],
      ["Statistik: deine Spiele in Zahlen aus den Spielberichten", "meine_zahlen"]
    ] },
    { version: "1.21", datum: "14.12.2026", leise: true, punkte: [
      ["Kollegen: Karten wieder in voller Breite, die Buchstabenleiste liegt am Rand daneben", "kollegen_az"],
      ["Admin → Funktionen: mehrere oder alle Beta-Funktionen auf einmal freigeben", "admin"]
    ] },
    { version: "1.20", datum: "14.12.2026", leise: true, punkte: [
      ["Ergebnis und Spielbericht vom EHV: Endstand im Archiv, auf der Spielseite Tore, Strafen, Schiedsrichter, Statistik und Aufstellungen", "spielbericht"],
      ["Hallenhinweise mit „gilt bis“: danach verschwinden sie von selbst", "hallen_bis"],
      ["Ersatz finden: mehrere Kollegen auswählen und nacheinander per WhatsApp fragen", "ersatz_mehrere"],
      ["Kollegen: Buchstaben am rechten Rand, zum schnellen Springen", "kollegen_az"],
      ["Blätter lassen sich am Griff nach unten wegziehen", "blatt_ziehen"]
    ] },
    { version: "1.10", datum: "12.12.2026", punkte: [
      "Ersatz finden merkt sich, wen du gefragt hast. Mit „Sagt zu“ gibst du das Spiel gleich ab, mit „Sagt ab“ siehst du, wer schon nein gesagt hat",
      "„Anfrage“ schickt eine fertige Nachricht per WhatsApp, SMS oder Teilen: Tag, Bully, Treffpunkt, Halle mit Anschrift und Gespann",
      "Neu unter Mehr: „Was ist neu“ mit allen Versionen zum Nachlesen",
      "Überall Bully statt Anpfiff, auch im Kalender. Auf der Spielseite heißt die Karte mit Mitfahrt, Chat und Notiz jetzt „Absprachen“"
    ] },
    { version: "1.01", datum: "12.12.2026", punkte: [
      "Die App hat jetzt Versionsnummern. Das hier ist 1.01, die Nummer steht unter Mehr → App neu laden",
      "Aufgeräumt: Tauschoptionen ohne doppelte Überschrift, Gespann-Chat mit kurzem Titel, Ligen im Spielplan stehen ganz da",
      "Unter Mehr heißt der kurze Rundgang jetzt „Rundgang“, die ausführliche Anleitung „Anleitung“"
    ] },
    { version: "Fassung 375", datum: "12.12.2026", punkte: [
      "Ersatz finden zeigt, wann und wo die Kollegen an dem Tag pfeifen. Wer morgens pfeift und bis abends heimkommt, zählt ab dem Wohnort",
      "Damit Kollegen dich dort mit Entfernung finden: Wohnort teilen unter Einstellungen → Profil. Sie sehen nur den Ort, keine Adresse",
      "Kollegen neu geordnet: dein Gespann oben, auch ohne Nummer, alle anderen darunter",
      "Überall Bully statt Anstoß, auch im Kalender"
    ] },
    { version: "Fassung 374", datum: "12.12.2026", punkte: [
      "Ersatz finden: Auf der Spielseite zeigt die App, wer an dem Tag frei ist und es schafft, nach Entfernung zur Halle, mit Anrufen und WhatsApp",
      "Im Spielplan öffnet ein Tipp auf die Zeile das Spiel, auch in Liste und Woche",
      "Neues Extra unter Einstellungen → Extras: Kufenspuren auf Start"
    ] },
    { version: "Fassung 370 bis 372", datum: "11.12.2026", punkte: [
      "Dein Kalender ist umgezogen und liegt jetzt besser geschützt. Bitte einmal neu abonnieren, auf Start steht wie",
      "Aufgeräumt: Start zeigt oben dein nächstes Spiel, darunter „Zu erledigen“ und die weiteren Spiele. Auch die anderen Seiten zeigen weniger auf einmal",
      "Anrufen direkt von Start: Pfeifst du mit mehreren, fragt die App, wen. Teilen steht auf der Spielseite",
      "Zwei Spiele an einem Tag: Für das zweite rechnet die App die Fahrt ab der ersten Halle",
      "Ist dein Spiel vorbei, stehen auf der Spielseite Abrechnung und Dokumente oben",
      "Schon vor 2026/27 gepfiffen? Unter Statistik trägst du die Spiele früherer Saisons nach"
    ] }
  ];
  var NEUIGKEITEN = (function () {
    var v = VERSIONEN.filter(function (x) { return !x.leise; })[0];
    return { version: v.version, punkte: v.punkte, mehr: "#versionen" };
  })();
  // Die Versionsnummer aus dem eigenen Script-Tag (app.js?v=1.01). Damit
  // laedt mitglieder.js unter derselben Adresse wie beim letzten Start -
  // und beim naechsten Freigeben unter einer neuen.
  var APP_VERSION = (function () {
    try {
      var s = document.currentScript || document.querySelector('script[src*="app.js"]');
      var t = s && s.src && s.src.match(/[?&]v=(\d+(?:\.\d+)*)/);
      return t ? t[1] : "0";
    } catch (e) { return "0"; }
  })();
  var daten = null, aktuell = null, profil = null;
  var START_SPIELE = 5;
  var el = function (id) { return document.getElementById(id); };
  var wochentag = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  // ------------------------------------------------------------- Speicher

  function lesen(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function schreiben(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }

  // Texte, die Funktionen aufzaehlen, muessen mitgehen, wenn der Betreiber
  // eine abschaltet - sonst steht unter den Spielen "Tipp fuer Route,
  // Tausch, Notiz", waehrend es die Tauschboerse gar nicht gibt.
  // Jedes Paar ist [Schluessel oder null, Wort]; null heisst "gibt es immer".
  function funktionsWorte(paare) {
    return paare.filter(function (p) { return !p[0] || funktion(p[0]); })
                .map(function (p) { return p[1]; });
  }
  function funktionsText(paare, letztes) {
    var w = funktionsWorte(paare);
    if (!w.length) return "";
    if (w.length === 1 || !letztes) return w.join(", ");
    return w.slice(0, -1).join(", ") + " " + letztes + " " + w[w.length - 1];
  }

  // ------------------------------------------------ Funktionen (Schalter)
  // Der Betreiber schaltet unter Admin -> Funktionen an und ab; die Tabelle
  // "funktionen" darf jeder lesen. Fehlt eine Zeile, gilt der Standard hier.
  var FUNKTIONEN = [
    ["tausch", "Tauschbörse", "Gesuche, Angebote, Vertretungs-Radar, Reiter „Tausch“ unten", false],
    ["frei", "Verfügbarkeit", "Sperrtage, „gern pfeifen“, Mini-Kalender", false],
    ["abrechnung", "Abrechnung", "km, Vergütung, Belege, Fahrtenbuch, Reiter unten", true],
    ["info", "Info und Termine", "Ankündigungen vom Betreiber, Termine auf Start", true],
    ["notizen", "Spielmappe", "Notizen, Scans, Fotos und Belege je Spiel", true],
    ["gespann", "Gespann", "Handynummern der Kollegen im Spiel, Kontaktknöpfe auf der Spielseite", true],
    ["chat", "Gespann-Chat", "Nachrichten ans Gespann auf der Spielseite, mit Push", true],
    ["mitfahren", "Zusammen fahren", "Fahrgemeinschaften, Wohnort teilen, Reiter „Mitfahren“", true],
    ["ersatz", "Ersatz finden", "auf der Spielseite: wer an dem Tag frei ist und es schafft, nach Entfernung zur Halle, mit Anrufen und WhatsApp", true],
    ["hallen", "Hallen-Hinweise und Hallenkarte", "Parken, Kabinen, Karte aller Hallen", true],
    ["statistik", "Statistik", "Saison, Archiv, Saisonziel, Saison-Bild", true],
    ["checkliste", "Spieltag-Checkliste", "auf der Spielseite", true],
    ["wetter", "Wetter", "auf Start und der Spielseite", true],
    ["push", "Push-Mitteilungen", "Geräte anmelden, Erinnerungen, Testnachricht", true],
    ["telefon", "Telefonliste", "Nummern der Kollegen im Reiter „Kollegen“", true],
    ["regeln", "Regeln", "Strafentabelle, Spielzeiten, Durchführungsbestimmungen", true],
    ["rechner", "Strafrechner", "Stärke auf dem Eis ausrechnen", true],
    ["archiv", "Archiv", "alle Spiele aller Saisons mit Filtern", true],
    ["obmann", "Obmann per E-Mail", "Obmann-Adresse im Profil, Absage und Fragen von der Spielseite, Mail bei einem Tausch", true],
    ["bild", "Profilbilder", "eigenes Bild hochladen und Bilder der Kollegen sehen", true],
    ["aenderungen", "Änderungen", "was sich an den Einteilungen getan hat, mit Vorher/Nachher", true],
    ["abzeichen", "Abzeichen", "kleine Auszeichnungen aus der Statistik, drei davon im Profil ausstellen. Jeder schaltet sie selbst ein", true],
    // Abgeschaltet sehen es die Admins trotzdem (portalRolle() in
    // mitglieder.js) - sonst liesse es sich vorher nicht ausprobieren
    ["portal", "Portal", "Alle Spiele des Verbands, Kollegen melden, wann sie können. Solange es aus ist, sehen es nur Admins", false],
    ["portal_deb", "Portal: DEB-Spiele", "Im Portal zwischen EHV und DEB umschalten. Wirkt nur, wenn „Portal“ an ist. Bis dahin sehen es nur Admins", false],
    // Version 1.20: Beta. Ohne Zeile "aktiv" in der Tabelle sehen es nur
    // Admins, mit der Marke "Beta"; frei gibt es der Betreiber unter
    // Admin -> Funktionen. Fuenftes Feld "beta", Standard immer aus.
    ["spielbericht", "Endstand und Spielbericht", "Ergebnis im Archiv und auf der Spielseite, mit Toren, Strafen und Aufstellungen vom EHV", false, "beta"],
    ["hallen_bis", "Hallenhinweise mit Ablaufdatum", "„gilt bis“ an einem Hallenhinweis, danach verschwindet er von selbst", false, "beta"],
    ["ersatz_mehrere", "Ersatz: mehrere anfragen", "Bei „Ersatz finden“ mehrere Kollegen auswählen und nacheinander per WhatsApp fragen", false, "beta"],
    ["kollegen_az", "Buchstabenleiste bei Kollegen", "A bis Z am rechten Rand der Kollegenliste", false, "beta"],
    ["alte_geraete", "Alte Geräte erinnern", "Unter Admin → Push: Geräte mit älterer Version bekommen einen Push, die App einmal zu öffnen", false, "beta"],
    ["blatt_ziehen", "Blätter nach unten ziehen", "Ein Blatt schließt sich, wenn man es am Griff nach unten zieht", false, "beta"],
    ["ziffern", "Ruhige Zahlen", "Beträge, Uhrzeiten und km mit gleich breiten Ziffern, die Spalten stehen bündig", false, "beta"],
    // Version 1.22. Vorgeschichte und Zahlen lesen spiel_berichte - das
    // gibt die Datenbank erst frei, wenn "spielbericht" freigegeben ist.
    ["vorgeschichte", "Vorgeschichte der Paarung", "Auf der Seite eines kommenden Spiels: Tabellenplatz beider Teams und die letzten Duelle. Braucht „Endstand und Spielbericht“", false, "beta"],
    ["regelbuch", "Regelstelle zur Strafe", "Im Spielbericht führt ein Tipp auf eine Strafe zur Regel im IIHF-Regelbuch, unter Regeln der Link zum Regelbuch", false, "beta"],
    ["admin_warnung", "Warnung bei Störungen", "Nur Admins: Start zeigt unter „Zu erledigen“, wenn die Sicherungsprobe oder ein Ablauf bei GitHub fehlschlägt", false, "beta"],
    ["meine_zahlen", "Deine Spiele in Zahlen", "In der eigenen Statistik: Tore, Strafminuten und Verlängerungen aus den Spielberichten. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.30, beide lesen spiel_berichte wie die Vorgeschichte
    ["ligaseite", "Ligaseite", "Tabelle, Ergebnisse und kommende Spiele je Liga aus den Ergebnissen beim EHV, unter Mehr → Ligen und aus Vorgeschichte und Spielbericht. Braucht „Endstand und Spielbericht“", false, "beta"],
    ["strafprofil", "Strafprofil", "In der eigenen Statistik: die häufigsten Vergehen in deinen Spielen und die Strafminuten im Vergleich zu anderen Spielen derselben Ligen, mit Link zur Regel. Braucht „Endstand und Spielbericht“", false, "beta"],
    ["strafstatistik", "Strafen im Verband", "Unter Mehr: alle Strafen aus den Spielberichten – Vergehen, Anteile, Strafarten, Drittel, Ligen, Saisonverlauf und die Spiele mit den meisten Strafminuten. Ohne Namen von Spielern oder Schiedsrichtern. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.43
    ["zeitleiste", "Zeitleiste im Spielbericht", "Tore und Strafen beider Teams auf einer Leiste über die Spielzeit, Heim oben, Gast unten. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.44
    ["berichtfarben", "Farben im Spielbericht", "Heim blau, Gast orange in Spielbericht und Archiv, Muster für Tore und Strafen, Ligafarben in „Strafen im Verband“. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.50
    ["rekorde", "Rekorde der Saison", "Unter Mehr: torreichstes Spiel, höchster Sieg, größte Aufholjagd und andere Bestwerte aus den Spielberichten, ohne Namen von Spielern oder Schiedsrichtern. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.54
    ["strafcodes", "Vergehen nachschlagen", "Unter Regeln → Strafen: alle Vergehen mit dem Code für den Spielbericht und dem Link zur Regel, die Suche findet auch andere Namen", false, "beta"],
    // Version 1.55
    ["liganamen", "Umbenannte Ligen verbinden", "Heißt eine Liga beim Verband plötzlich anders, zeigt die App alte und neue Saison zusammen. Verbunden wird unter Admin → Saisonwechsel. Braucht „Ligaseite“", false, "beta"],
    // Version 1.60
    ["papierkorb", "Papierkorb", "Gelöschte Rechnungen, Notizen, Belege, Scans und eigene Spiele lassen sich 30 Tage lang zurückholen, unter Einstellungen → Daten", false, "beta"],
    ["meinedaten", "Übersicht „Meine Daten“", "Unter Einstellungen → Daten: was die App über einen speichert, wer es sieht und wie lange es bleibt", false, "beta"],
    ["vereinnamen", "Umbenannte Vereine verbinden", "Heißt ein Verein beim Verband anders als früher, zählt die Vorgeschichte der Paarung beide Namen. Verbunden wird unter Admin → Saisonwechsel. Braucht „Vorgeschichte der Paarung“", false, "beta"],
    // Version 1.70
    ["gesamtplan", "Kompletter Spielplan", "Unter Mehr und im Adminbereich: alle Spiele von esrw.de und vom Verband in einer Liste, kommende und gespielte, jede Saison. Nur mit dem Recht „Alle Spiele sehen“. Braucht „Endstand und Spielbericht“", false, "beta"],
    // Version 1.81
    ["paarung_umbruch", "Paarung in zwei Zeilen", "Passt eine Paarung nicht in eine Zeile, steht der Heimverein oben und der Gast darunter, statt mitten im Vereinsnamen umzubrechen", false, "beta"],
    ["mit_wem", "Spielplan: „Mit André“", "An den eigenen Spielen im Spielplan stehen die Vornamen der anderen und die eigene Rolle, nicht der eigene Name", false, "beta"],
    ["abrechnung_ruhig", "Abrechnung: alles erledigt", "Ist in der Abrechnung nichts offen, steht dort eine Zeile statt der drei Schritte. Sobald wieder etwas offen ist, sind sie zurück", false, "beta"],
    // Version 1.82
    ["jahresmappe", "Jahresmappe", "Jahresabschluss, Fahrtenbuch, Jahresliste und Belege eines Jahres in einer ZIP-Datei, im Januar und Februar auch auf Start. Ohne Gewähr, nur für die private Nutzung, keine Steuerberatung", false, "beta"]
  ];
  // Version 1.82: die Betas nach Themen, freigeben geht auch als Paket. Eine
  // neue Beta gehoert in genau ein Paket (test_spielplan prueft es).
  var BETA_PAKETE = [
    ["Spielberichte", "Endstände, Tore und Strafen aus den Berichten des Verbands",
      ["spielbericht", "zeitleiste", "berichtfarben", "regelbuch", "meine_zahlen", "strafprofil", "strafstatistik", "rekorde"]],
    ["Ligen und Spielplan", "Tabellen, Vorgeschichte und alle Spiele in einer Liste",
      ["ligaseite", "vorgeschichte", "gesamtplan", "liganamen", "vereinnamen"]],
    ["Abrechnung", "Jahresmappe und die ruhigere Ansicht", ["abrechnung_ruhig", "jahresmappe"]],
    ["Kollegen und Hallen", "Ersatz suchen, Telefonliste, Hallenhinweise", ["ersatz_mehrere", "kollegen_az", "hallen_bis"]],
    ["Design", "Wie Spiele, Zahlen und Blätter aussehen", ["paarung_umbruch", "mit_wem", "ziffern", "blatt_ziehen"]],
    ["Regeln und eigene Daten", "Vergehen nachschlagen, Papierkorb, „Meine Daten“", ["strafcodes", "papierkorb", "meinedaten"]],
    ["Für Admins", "Davon merken Mitglieder auch nach der Freigabe kaum etwas", ["admin_warnung", "alte_geraete"]]
  ];
  // Wer Beta sieht: nur ein Admin (profile.admin), mit eingeschaltetem
  // Admin-Modus und nicht im Testmodus. Der letzte Stand liegt im Geraet,
  // damit beim Start nichts springt; mitglieder.js bestaetigt ihn.
  var betaAdmin = null;
  function betaSicht() {
    if (betaAdmin === null) betaAdmin = lesen("beta-admin") === "1";
    return betaAdmin && lesen("adminaus") !== "1" && !lesen("testrolle");
  }
  function betaSetzen(ja) {
    if (betaSicht() !== null && betaAdmin === ja) return;
    betaAdmin = ja; schreiben("beta-admin", ja ? "1" : null); setTimeout(dochDa, 0);
    funktionenAnwenden(funktionenLesen());
    if (daten && typeof ausHash === "function") ausHash();
  }
  // Was eine Funktion braucht, steht am Ende ihrer Beschreibung. Bis 1.78
  // blieb es beim Hinweis: wer nur "Rekorde" freigab, gab nichts frei.
  function funktionBraucht(k, schon) {
    schon = schon || [];
    var d = funktionDef(k), m = d && /Braucht „([^“]+)“/.exec(d[2]);
    var n = m && FUNKTIONEN.filter(function (x) { return x[1] === m[1]; })[0];
    if (!n || schon.indexOf(n[0]) >= 0) return schon;
    return funktionBraucht(n[0], schon.concat(n[0]));
  }
  function funktionDef(k) { return FUNKTIONEN.filter(function (x) { return x[0] === k; })[0]; }
  // Zurueckgenommen (aktiv = false) ist es wieder Beta, nicht weg
  function istBeta(k) { var d = funktionDef(k); return !!(d && d[4] === "beta" && funktionenLesen()[k] !== true); }
  function betaMarke(k) {
    if (!istBeta(k)) return null;
    var m = document.createElement("span"); m.className = "beta-marke"; m.textContent = "Beta";
    m.title = "Sehen nur Admins, bis es unter Admin → Funktionen freigegeben ist";
    return m;
  }
  // Fassung 329: duenne Ladeleiste oben, solange Daten unterwegs sind -
  // erst nach 300 ms, damit schnelle Antworten nicht flackern. Alles, was
  // die App laedt (Daten, Supabase, Wetter), geht ueber fetch.
  var ladeOffen = 0, ladeUhr = null, ladeEl = null;
  function ladeAnzeigen(an) {
    if (!ladeEl) {
      if (!an || !document.body) return;
      ladeEl = document.createElement("div"); ladeEl.className = "ladeleiste"; ladeEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(ladeEl);
    }
    ladeEl.classList.toggle("an", an);
  }
  if (window.fetch && !window.fetch._esrw) {
    var fetchAlt = window.fetch;
    var fetchMitLeiste = function () {
      ladeOffen++;
      if (!ladeUhr) ladeUhr = setTimeout(function () { ladeUhr = null; if (ladeOffen) ladeAnzeigen(true); }, 300);
      function ende() {
        ladeOffen = Math.max(0, ladeOffen - 1);
        if (!ladeOffen) { clearTimeout(ladeUhr); ladeUhr = null; ladeAnzeigen(false); }
      }
      return fetchAlt.apply(window, arguments).then(function (r) { ende(); return r; }, function (e) { ende(); throw e; });
    };
    fetchMitLeiste._esrw = true;
    window.fetch = fetchMitLeiste;
  }
  var funktionenStand = null;
  function funktionenLesen() {
    if (funktionenStand) return funktionenStand;
    try { funktionenStand = JSON.parse(lesen("funktionen") || "{}") || {}; } catch (e) { funktionenStand = {}; }
    return funktionenStand;
  }
  // "chat" und "mitfahren" standen frueher zusammen unter "gespann". Solange
  // der Betreiber sie nicht ausdruecklich setzt, gilt weiter, was fuer
  // "gespann" eingestellt ist - sonst waeren sie nach dem Update ploetzlich an.
  var ERBT_VON = { chat: "gespann", mitfahren: "gespann" };
  function funktionGlobal(k) {
    // Version 1.44: "aus:<k>" schaltet eine Beta auch fuer Admins ab
    if (istBeta(k)) return betaSicht() && funktionenLesen()["aus:" + k] !== true;
    var f = funktionenLesen(); if (f[k] !== undefined) return !!f[k];
    if (ERBT_VON[k] && f[ERBT_VON[k]] !== undefined) return !!f[ERBT_VON[k]];
    var d = FUNKTIONEN.filter(function (x) { return x[0] === k; })[0]; return d ? d[3] : true;
  }
  // Abzeichen schaltet jeder selbst ein (Fassung 326): wer damit nichts
  // anfangen kann, soll sie nicht vorgesetzt bekommen. In "bereiche" steht
  // dafuer "an"; "nein" heisst ausdruecklich abgelehnt - dann fragt auch
  // die Statistikseite nicht mehr.
  var SELBST_EIN = { abzeichen: true };
  function bereicheLesen() { try { return JSON.parse(lesen("bereiche") || "{}") || {}; } catch (e) { return {}; } }
  function bereichAus(k) { var st = bereicheLesen(); return SELBST_EIN[k] ? st[k] !== "an" : !!st[k]; }
  function bereichSetzen(k, an) {
    var st = bereicheLesen();
    if (SELBST_EIN[k]) st[k] = an ? "an" : "nein";
    else if (an) delete st[k]; else st[k] = true;
    schreiben("bereiche", JSON.stringify(st)); einstellungenSync(); funktionenAnwenden(funktionenLesen()); startBausteineRendern();
  }
  // an, wenn der Betreiber sie eingeschaltet hat UND du sie nicht fuer dich ausgeblendet hast
  function funktion(k) { return funktionGlobal(k) && !bereichAus(k); }
  // Eine Seite, deren Funktion aus ist, fuehrt auf "Mehr". Beim allerersten
  // Start weiss die App aber noch nicht, was an ist: bis 1.50 landete ein
  // Link auf einen Spielbericht dort. Kommt die Liste kurz danach, geht es
  // doch noch dorthin.
  var wollteHin = "";
  function nichtDa() { if (performance.now() < 15000) wollteHin = location.hash; location.hash = "mehr"; }
  function dochDa() {
    var h = wollteHin; wollteHin = "";
    if (h && location.hash === "#mehr" && performance.now() < 20000) location.replace(h);
  }

  // ---- Fehlerberichte (Fassung 323) --------------------------------------
  // Ein Fehler beim Mitglied landet in app_fehler (v65), nur der Betreiber
  // liest sie. Vorher erfuhr er davon nur, wenn jemand Bescheid sagte -
  // "seit is not defined" lag zwoelf Fassungen lang draussen. Hoechstens
  // fuenf Meldungen je Sitzung, jede nur einmal; was nichts mit der App
  // zu tun hat (Netz weg, Erweiterungen, fremde Skripte), bleibt draussen.
  var fehlerGesehen = {}, fehlerZahl = 0, fehlerWarte = [], fehlerUhr = null;
  var FEHLER_LEISE = /ResizeObserver loop|Failed to fetch|Load failed|NetworkError|network error|AbortError|The operation was aborted|Script error\.?$|Importing a module script failed/i;
  function fehlerAufnehmen(meldung, stapel, quelle) {
    meldung = String(meldung || "").trim();
    if (!meldung || fehlerZahl >= 5 || FEHLER_LEISE.test(meldung)) return;
    if (quelle && !/esrw\.app|localhost|127\.0\.0\.1/.test(quelle)) return;
    var k = meldung.slice(0, 200);
    if (fehlerGesehen[k]) return;
    fehlerGesehen[k] = 1; fehlerZahl++;
    fehlerWarte.push({ meldung: meldung.slice(0, 300), stapel: String(stapel || "").slice(0, 1800),
                       seite: (location.hash || "#start").slice(0, 100), fassung: String(APP_VERSION).slice(0, 20),
                       geraet: navigator.userAgent.slice(0, 190) });
    clearTimeout(fehlerUhr); fehlerUhr = setTimeout(fehlerSenden, 3000);
  }
  function fehlerSenden() {
    if (!fehlerWarte.length || !sitzungVorhanden()) return;
    var los = fehlerWarte.splice(0);
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { if (st && st.session && window.Mitglieder.fehlerMelden) return window.Mitglieder.fehlerMelden(los); })
      .catch(function () {});
  }
  window.addEventListener("error", function (e) {
    if (!e || (e.target && e.target !== window)) return;      // Bild oder Skript nicht geladen - kein Codefehler
    fehlerAufnehmen(e.message, e.error && e.error.stack ? e.error.stack : (e.filename || "") + ":" + (e.lineno || ""), e.filename);
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e && e.reason;
    fehlerAufnehmen(r && r.message ? r.message : String(r || ""), r && r.stack);
  });
  function bereicheRendern() {
    var box = el("bereiche"); if (!box) return; box.innerHTML = "";
    var n = 0;
    FUNKTIONEN.forEach(function (f) {
      if (!funktionGlobal(f[0]) || istBeta(f[0])) return; n++;
      var l = document.createElement("label"); var t = document.createElement("span");
      var bb = document.createElement("b"); bb.textContent = f[1]; bb.style.display = "block"; var sm = document.createElement("small"); sm.textContent = f[2]; sm.style.color = "var(--dim)"; sm.style.fontWeight = "500";
      t.appendChild(bb); t.appendChild(sm);
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = !bereichAus(f[0]);
      c.addEventListener("change", function () {
        bereichSetzen(f[0], c.checked);
        toast(f[1] + (c.checked ? " wieder eingeblendet" : " für dich ausgeblendet"), "");
      });
      l.appendChild(t); l.appendChild(c); box.appendChild(l);
    });
    if (!n) { var p = document.createElement("p"); p.className = "meta"; p.style.margin = "0"; p.textContent = "Der Betreiber hat zurzeit keine Bereiche eingeschaltet."; box.appendChild(p); }
  }
  function funktionenAnwenden(obj, neuZeichnen) {
    var alt = funktionenLesen(), vorher = JSON.stringify(alt);
    var dazu = [], weg = [];
    if (neuZeichnen) FUNKTIONEN.forEach(function (f) {
      var war = alt[f[0]] === undefined ? f[3] : !!alt[f[0]];
      var ist = (obj || {})[f[0]] === undefined ? f[3] : !!(obj || {})[f[0]];
      if (war !== ist) (ist ? dazu : weg).push(f[1]);
    });
    funktionenStand = obj || {}; schreiben("funktionen", JSON.stringify(funktionenStand)); setTimeout(dochDa, 0);
    FUNKTIONEN.forEach(function (f) { document.documentElement.classList.toggle("ohne-" + f[0], !funktion(f[0])); });
    if (el("tab-tausch")) tabDritterAnwenden();
    if (neuZeichnen && vorher !== JSON.stringify(funktionenStand) && typeof ausHash === "function" && daten) ruhigNeu(ausHash);
    if (dazu.length || weg.length) {
      var m = [];
      if (dazu.length) m.push("Neu da: " + dazu.join(", "));
      if (weg.length) m.push("Abgeschaltet: " + weg.join(", "));
      toast(m.join(" · ") + ".", dazu.length && !weg.length ? "gut" : "");
    }
  }
  // supabase.json aendert sich waehrend einer Sitzung nicht. An jedem
  // hole() haengt aber ein Cache-Buster, also ging bisher fuer jede
  // Kleinigkeit - Funktionen, Korrekturen, jeder REST-Aufruf - eine eigene
  // Anfrage ins Netz. Einmal holen reicht; scheitert es, wird es neu
  // versucht.
  var zugangCfgLauf = null;
  function holeCfg() {
    if (!zugangCfgLauf) {
      zugangCfgLauf = hole("supabase.json").catch(function (e) { zugangCfgLauf = null; throw e; });
    }
    return zugangCfgLauf;
  }

  function funktionenLaden() {
    funktionenAnwenden(funktionenLesen());
    return holeCfg().then(function (cfg) {
      cfg = cfg || {};
      if (cfg.mock) { try { return JSON.parse(localStorage.getItem("mock_funktionen") || "[]"); } catch (e) { return []; } }
      if (!cfg.url || !cfg.anon_key) return null;
      return zugangKopf(cfg).then(function (kopf) {
        if (!kopf) return null;
        return fetch(cfg.url.replace(/\/$/, "") + "/rest/v1/funktionen?select=schluessel,aktiv", { headers: kopf })
          .then(function (r) { return r.ok ? r.json() : null; });
      });
    }).then(function (zeilen) {
      if (!zeilen) return;
      var o = {}; zeilen.forEach(function (z) { o[z.schluessel] = !!z.aktiv; });
      // Erst nach der ersten Antwort gilt etwas als "neu da": vor der
      // Anmeldung kommt keine (Version 1.71)
      funktionenAnwenden(o, !!funktionenBereit);
      funktionenBereit = true;
    }).catch(function () {});
  }
  var funktionenBereit = false;
  document.addEventListener("mg-funktionen", function (e) { funktionenAnwenden(e.detail || {}, true); });

  // ------------------------------------------ Korrekturen (Admin, je Spiel)
  // Halle, Anstoss, Treffpunkt, Hinweis, Absage aus der Tabelle
  // spiel_korrekturen. Der Workflow baut sie in Kalender und daten.json ein;
  // hier werden sie zusaetzlich sofort angewendet (idempotent).
  var korrekturen = {};
  function korrekturAnwendenAuf(s) {
    var k = korrekturen[kennungVon(s)];
    if (!k) {
      if (s._orig) { s.beginn = s._orig.beginn; s.treffpunkt = s._orig.treffpunkt; s.halle = s._orig.halle; s.ort = s._orig.ort; if (s._orig.koordinaten !== undefined) s.koordinaten = s._orig.koordinaten; }
      // Fassung 342: "vergangen" rechnet der Workflow beim Erzeugen - die
      // App laedt daten.json aber nur neu, wenn sich die Marke aendert.
      // Ein Spiel von gestern stand sonst im Plan unter "Vergangen",
      // obwohl der Schalter dafuer aus war.
      s.vergangen = new Date(s.beginn) < Date.now();
      if (s.korrektur && s.korrektur._app) s.korrektur = null;
      return;
    }
    if (!s.id) s.id = s.beginn + "|" + s.paarung;
    if (!s._orig) s._orig = { beginn: s.beginn, treffpunkt: s.treffpunkt, halle: s.halle, ort: s.ort, koordinaten: s.koordinaten };
    s.beginn = k.beginn || s._orig.beginn;
    s.treffpunkt = k.treffpunkt || (k.beginn ? new Date(new Date(k.beginn).getTime() - (daten.vorlauf_minuten || 60) * 60000).toISOString() : s._orig.treffpunkt);
    if (k.halle && daten.adressen && daten.adressen[k.halle] !== undefined) {
      s.halle = k.halle; s.ort = k.halle + ", " + daten.adressen[k.halle]; s.halle_erkannt = true;
      if (s._orig.koordinaten !== undefined) s.koordinaten = daten.hallen && daten.hallen[k.halle];
    } else { s.halle = s._orig.halle; s.ort = s._orig.ort; if (s._orig.koordinaten !== undefined) s.koordinaten = s._orig.koordinaten; }
    s.korrektur = { halle: k.halle || null, beginn: k.beginn || null, treffpunkt: k.treffpunkt || null, hinweis: k.hinweis || null, abgesagt: !!k.abgesagt, _app: true };
    if (!k.halle && !k.beginn && !k.treffpunkt && !k.hinweis && !k.abgesagt && !(k.besetzung && k.besetzung.length)) s.korrektur = null;
    s.vergangen = new Date(s.beginn) < Date.now();
  }
  // Spiele, die es nie gab: ausgefallen, standen aber weiter auf esrw.de.
  // Der Betreiber setzt die Marke, die Zeile in der Datenbank bleibt stehen -
  // in der App ist das Spiel weg, auch in Abrechnung und Archiv.
  function istAusgeblendet(kennung) { var k = korrekturen[kennung]; return !!(k && k.geloescht); }
  // Abgesagt heisst: nicht gespielt. Die Abrechnung und das Archiv
  // fragen danach - bis Fassung 277 wussten beide nichts davon.
  function istAbgesagt(kennung) { var k = korrekturen[kennung]; return !!(k && k.abgesagt); }
  function istGeloescht(s) { return istAusgeblendet(kennungVon(s)); }
  function korrekturenAnwenden() {
    if (!daten) return;
    daten.spiele = (daten.spiele || []).filter(function (s) { return !istGeloescht(s); });
    (daten.personen || []).forEach(function (p) { p.spiele = (p.spiele || []).filter(function (s) { return !istGeloescht(s); }); });
    (daten.spiele || []).forEach(korrekturAnwendenAuf);
    (daten.personen || []).forEach(function (p) { p.spiele.forEach(korrekturAnwendenAuf); });
    gespannAnwenden();
    (daten.personen || []).forEach(function (p) { p.spiele.sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; }); });
    (daten.spiele || []).sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; });
  }

  // Archiv, Statistik und Abrechnung kommen aus Dateien, die der Workflow
  // baut - die wissen von einer frischen Korrektur noch nichts. Bis zum
  // naechsten Lauf blendet die App sie hier selbst ein.
  function gespannKorrektur(kennung) {
    var k = korrekturen[kennung];
    return k && k.besetzung && k.besetzung.length ? k.besetzung : null;
  }
  function gespannGehoert(kennung, slug) {
    var b = gespannKorrektur(kennung);
    if (!b || !slug) return null;
    return b.some(function (x) { return x.slug === slug; });
  }

  // Hat der Betreiber das Gespann geaendert, gilt seine Besetzung - auch
  // wenn esrw.de beim naechsten Lauf wieder etwas anderes meldet. Wer
  // rausfaellt, verliert das Spiel, wer dazukommt, bekommt es.
  function gespannAnwenden() {
    if (!daten) return;
    var betroffen = [];
    (daten.spiele || []).forEach(function (s) {
      var k = korrekturen[kennungVon(s)];
      var neu = k && k.besetzung && k.besetzung.length ? k.besetzung : null;
      if (!neu && !s._origBesetzung) return;
      if (!s._origBesetzung) s._origBesetzung = s.besetzung || [];
      s.besetzung = neu
        ? neu.filter(function (b) { return b && b.name; }).map(function (b) {
            return { name: b.name, slug: b.slug || null, rolle: b.rolle || "SR" };
          })
        : s._origBesetzung;
      s.system = s.besetzung.length;
      s.gespannBetreiber = !!neu;
      betroffen.push(s);
    });
    if (!betroffen.length) return;
    betroffen.forEach(function (s) {
      var kennung = kennungVon(s);
      (daten.personen || []).forEach(function (p) {
        p.spiele = (p.spiele || []).filter(function (x) { return kennungVon(x) !== kennung; });
      });
      s.besetzung.forEach(function (b) {
        if (!b.slug) return;
        var p = personMit(b.slug); if (!p) return;
        p.spiele.push(Object.assign({}, s, {
          rolle: b.rolle,
          koordinaten: (daten.hallen || {})[s.halle] || null,
          gespann: s.besetzung.filter(function (x) { return x !== b; })
            .map(function (x) { return { name: x.name, slug: x.slug, rolle: x.rolle }; })
        }));
      });
    });
  }
  // Der eigene Zugang, wenn jemand angemeldet ist - sonst der oeffentliche
  // Schluessel. Was damit sichtbar ist, entscheiden die Regeln in Supabase.
  // Seit Version 1.71 (v95) gibt die Datenbank ohne Anmeldung nichts mehr
  // heraus. Ohne Sitzung kommt deshalb null, und niemand fragt erst.
  function zugangKopf(cfg) {
    if (!sitzungVorhanden()) return Promise.resolve(null);
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()).then(function () { return M.zugang(); }); })
      .then(function (t) { return t ? { apikey: cfg.anon_key, Authorization: "Bearer " + t } : null; })
      .catch(function () { return null; });
  }

  function korrekturenLaden(neuZeichnen) {
    return holeCfg().then(function (cfg) {
      cfg = cfg || {};
      if (cfg.mock) { try { return JSON.parse(localStorage.getItem("mock_spiel_korrekturen") || "[]"); } catch (e) { return []; } }
      if (!cfg.url || !cfg.anon_key) return null;
      return zugangKopf(cfg).then(function (kopf) {
        if (!kopf) return null;
        return fetch(cfg.url.replace(/\/$/, "") + "/rest/v1/spiel_korrekturen?select=*", { headers: kopf })
          .then(function (r) { return r.ok ? r.json() : null; });
      });
    }).then(function (zeilen) {
      if (!zeilen) return false;
      var neu = {}; zeilen.forEach(function (z) { neu[z.kennung] = z; });
      var anders = JSON.stringify(neu) !== JSON.stringify(korrekturen);
      korrekturen = neu; korrekturenAnwenden();
      if (anders && neuZeichnen) ruhigNeu(ausHash);
      return anders;
    }).catch(function () { return false; });
  }
  // ------------------------- Betreiber: Spiele, Hallen, offizielle Hinweise
  // Manuelle Spiele, zusaetzliche Hallen und offizielle Hallen-Hinweise aus
  // Supabase. Der Workflow baut sie in daten.json ein; bis dahin ergaenzt die
  // App sie selbst (Spiele mit id "m:<uuid>" werden nicht doppelt angelegt).
  var betreiber = { spiele: [], hallen: [], hinweise: {}, vereine: [] };
  // Fassung 333: Vereins- und Ortszuordnungen aus der Pflege
  // (vereine_extra) wendet jetzt auch die App an, nicht erst der naechste
  // Lauf. Bis dahin stand ein eben zugeordneter Verein weiter unter "Nicht
  // erkannt" - die Zuordnung sah aus wie gescheitert. Gesucht wird wie in
  // esrw_ical.finde_halle: erst die Ortsangabe "in X", dann der
  // Heimverein, notfalls ohne die letzten Worte ("EV Probe 1b" -> "EV Probe").
  function vereinSchluessel(t) { return ausgeschrieben(t).replace(/\s+/g, ""); }
  // Fassung 345: ortHinweis ist das "in Soest" von esrw.de, das die
  // Pipeline aus der Paarung nimmt (ort_hinweis in daten.json). Steht ein
  // Ort da, spielt man dort - der Heimverein gilt dann nicht, sonst landet
  // das Spiel in dessen Halle (Lippstadt statt Soest).
  function zuordnungFuer(paarung, zuo, ortHinweis) {
    if (ortHinweis) return zuo[vereinSchluessel(ortHinweis)] || null;
    var p = String(paarung || "");
    var m = p.match(/\bin\s+((?:(?!\s[-\u2013]\s).)+?)\s*!*\s*$/);
    if (m && zuo[vereinSchluessel(m[1])]) return zuo[vereinSchluessel(m[1])];
    var heim = p.split(/\s+[-\u2013]\s+/)[0].replace(/\s+in\s+.*$/, "").trim();
    var w = heim.split(/\s+/);
    while (w.length) {
      var k = vereinSchluessel(w.join(" "));
      if (k.length >= 3 && zuo[k]) return zuo[k];
      w.pop();
    }
    return null;
  }
  function halleSetzen(s, halle) {
    var adr = daten.adressen[halle] || "";
    s.halle = halle; s.ort = halle + (adr ? ", " + adr : ""); s.halle_erkannt = true;
    if (daten.hallen[halle]) s.koordinaten = daten.hallen[halle];
  }
  function zuordnungenAnwenden() {
    var zuo = {}, n = 0;
    (betreiber.vereine || []).forEach(function (z) {
      if (z && z.verein && z.halle && daten.adressen[z.halle] !== undefined) zuo[vereinSchluessel(z.verein)] = z.halle;
    });
    if (!Object.keys(zuo).length) return 0;
    var ersetzt = {};
    (daten.spiele || []).forEach(function (s) {
      if (s.halle_erkannt) return;
      var halle = zuordnungFuer(s.paarung, zuo, s.ort_hinweis); if (!halle) return;
      halleSetzen(s, halle); ersetzt[s.id || kennungVon(s)] = halle; n++;
    });
    (daten.personen || []).forEach(function (p) {
      (p.spiele || []).forEach(function (s) {
        if (s.halle_erkannt) return;
        var halle = ersetzt[s.id || kennungVon(s)] || zuordnungFuer(s.paarung, zuo, s.ort_hinweis);
        if (halle) halleSetzen(s, halle);
      });
    });
    return n;
  }
  function supabaseRest(pfad) {
    return holeCfg().then(function (cfg) {
      cfg = cfg || {};
      if (cfg.mock) { try { return JSON.parse(localStorage.getItem("mock_" + pfad.split("?")[0]) || "[]"); } catch (e) { return []; } }
      if (!cfg.url || !cfg.anon_key) return null;
      return zugangKopf(cfg).then(function (kopf) {
        if (!kopf) return null;
        return fetch(cfg.url.replace(/\/$/, "") + "/rest/v1/" + pfad, { headers: kopf })
          .then(function (r) { return r.ok ? r.json() : null; });
      });
    });
  }
  function betreiberAnwenden() {
    if (!daten) return;
    daten.adressen = daten.adressen || {}; daten.hallen = daten.hallen || {}; daten.hallen_hinweise = daten.hallen_hinweise || {};
    betreiber.hallen.forEach(function (h) { if (!h.name) return; if (daten.adressen[h.name] === undefined) daten.adressen[h.name] = h.adresse || ""; if (h.lat != null && h.lon != null && !daten.hallen[h.name]) daten.hallen[h.name] = [h.lat, h.lon]; });
    Object.keys(betreiber.hinweise).forEach(function (halle) { daten.hallen_hinweise[halle] = betreiber.hinweise[halle]; });
    zuordnungenAnwenden();
    var vorhanden = {}; (daten.spiele || []).forEach(function (s) { if (s.id) vorhanden[s.id] = true; });
    var neu = false;
    betreiber.spiele.forEach(function (z) {
      var id = "m:" + z.id; if (vorhanden[id]) return; neu = true;
      var beginn = new Date(z.beginn).toISOString();
      var treff = z.treffpunkt ? new Date(z.treffpunkt).toISOString() : new Date(new Date(z.beginn).getTime() - (daten.vorlauf_minuten || 60) * 60000).toISOString();
      var bes = (z.besetzung || []).filter(function (b) { return b && b.name; }).map(function (b) {
        var p = daten.personen.filter(function (x) { return x.name === b.name || (x.varianten || []).indexOf(b.name) >= 0; })[0];
        return { name: b.name, rolle: bes3(z.besetzung, b), slug: p ? p.slug : null };
      });
      function bes3(alle, b) { return (alle || []).length >= 3 ? (b.rolle === "HSR" ? "HSR" : "LSR") : "SR"; }
      var halle = z.halle && daten.adressen[z.halle] !== undefined ? z.halle : (z.halle || "");
      var basis = { id: id, manuell: true, von: z.von || null, beginn: beginn, treffpunkt: treff, liga: z.liga || "", paarung: z.paarung, halle: halle, ort: halle && daten.adressen[halle] ? halle + ", " + daten.adressen[halle] : (halle || ""), halle_erkannt: !!(halle && daten.adressen[halle]), system: bes.length, vergangen: new Date(beginn) < Date.now(), korrektur: z.hinweis ? { hinweis: z.hinweis, abgesagt: false, halle: null, beginn: null, treffpunkt: null } : null };
      daten.spiele.push(Object.assign({ besetzung: bes }, basis));
      bes.forEach(function (b) {
        if (!b.slug) return; var p = personMit(b.slug); if (!p) return;
        p.spiele.push(Object.assign({ rolle: b.rolle, koordinaten: daten.hallen[halle] || null, gespann: bes.filter(function (x) { return x !== b; }).map(function (x) { return { name: x.name, slug: x.slug, rolle: x.rolle }; }), aenderung: null, hinweis: null }, basis));
      });
    });
    if (neu) {
      daten.spiele.sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; });
      daten.personen.forEach(function (p) { p.spiele.sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; }); });
    }
    return neu;
  }
  // Version 1.20: "gilt bis" an einem Hallenhinweis (v90). Der Tag selbst
  // zaehlt noch mit. Ohne DOM, im Spielplantest.
  function hinweisAbgelaufen(n, jetzt) {
    if (!n || !n.gilt_bis) return false;
    var h = jetzt.getFullYear() + "-" + ("0" + (jetzt.getMonth() + 1)).slice(-2) + "-" + ("0" + jetzt.getDate()).slice(-2);
    return String(n.gilt_bis).slice(0, 10) < h;
  }
  function betreiberLaden(neuZeichnen) {
    return Promise.all([
      alleZeilen("spiele_manuell?select=id,beginn,treffpunkt,liga,paarung,halle,hinweis,besetzung,von,angelegt&order=id").catch(function () { return null; }),
      supabaseRest("hallen_extra?select=name,adresse,lat,lon"),
      supabaseRest("hallen_notizen?select=halle,text,gilt_bis&offiziell=eq.true&order=angelegt").then(function (r) {
        return r || supabaseRest("hallen_notizen?select=halle,text&offiziell=eq.true&order=angelegt");
      }),
      supabaseRest("vereine_extra?select=verein,halle")
    ]).then(function (r) {
      if (r[0]) betreiber.spiele = r[0];
      if (r[1]) betreiber.hallen = r[1];
      if (r[3]) betreiber.vereine = r[3];
      if (r[2]) { var hw = {}; r[2].filter(function (z) { return z.offiziell !== false && z.halle && z.text && !hinweisAbgelaufen(z, new Date()); }).forEach(function (z) { (hw[z.halle] = hw[z.halle] || []).push(z.text); }); betreiber.hinweise = hw; }
      var neu = betreiberAnwenden();
      korrekturenAnwenden();
      if (neu && neuZeichnen) ruhigNeu(ausHash);
    }).catch(function () {});
  }
  document.addEventListener("mg-betreiber", function () { betreiberLaden(true); });
  // Wer hat es angelegt? Mit mehreren Obmaennern ist "vom Betreiber" zu
  // ungenau - der Vorname reicht, der Nachname steht ohnehin daneben.
  function vonWem(s) {
    var wer = ((s.von || (s.korrektur && s.korrektur.von) || "") + "").split(",")[0].trim();
    return wer ? " von " + wer : " vom Betreiber";
  }

  function korrekturZeile(s) {
    var k = s.korrektur; if (!k) return null;
    var z = document.createElement("div"); z.className = k.abgesagt ? "achtung" : "geaendert";
    var teile = [];
    if (k.abgesagt) teile.push("ABGESAGT");
    if (k.halle) teile.push("Halle: " + k.halle);
    if (k.beginn) teile.push("Bully " + uhr(new Date(s.beginn)) + " Uhr");
    if (k.treffpunkt) teile.push("Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr");
    if (k.hinweis) teile.push(k.hinweis);
    if (s.gespannBetreiber) teile.push("Gespann geändert");
    var wer = (k.von || "").split(",")[0].trim();
    z.textContent = "✎ " + (s.manuell ? "Angelegt" : "Geändert")
      + (wer ? " von " + wer : " vom Betreiber")
      + (k.geaendert ? " am " + datumKurz(new Date(k.geaendert)) : "")
      + (teile.length ? ": " + teile.join(" · ") : "");
    return z;
  }
  function profilLesen() {
    try { var roh = lesen("profil"); if (roh) return JSON.parse(roh); } catch (e) {}
    var alt = lesen("person");
    return alt ? { slug: alt, gesehen: {} } : null;
  }
  function profilSchreiben() { if (profil) schreiben("profil", JSON.stringify(profil)); }

  // ----------------------------------------------------------------- Thema

  // "abend": von 19 bis 7 Uhr dunkel, egal was das Handy eingestellt hat.
  // In der Halle ist es abends dunkel, das Telefon weiss davon nichts.
  var ABEND_VON = 19, ABEND_BIS = 7;
  function abendDunkel() {
    var st = new Date().getHours();
    return st >= ABEND_VON || st < ABEND_BIS;
  }
  function themaAnwenden() {
    var t = lesen("thema");
    var gewaehlt = t === "abend" ? (abendDunkel() ? "dark" : "light") : t;
    if (gewaehlt === "dark" || gewaehlt === "light") document.documentElement.setAttribute("data-theme", gewaehlt);
    else document.documentElement.removeAttribute("data-theme");
    var dunkel = gewaehlt === "dark" || (!gewaehlt && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var tk = el("thema");
    tk.querySelector("use").setAttribute("href", dunkel ? "#i-sun" : "#i-moon");
    // Das Symbol zeigt, was kommt, nicht was ist - sonst tippt man zweimal
    // und wundert sich. Der Titel sagt es ausdruecklich dazu.
    tk.title = dunkel ? "Hell machen" : "Dunkel machen";
    tk.setAttribute("aria-label", tk.title);
    var wahl = el("thema-wahl");
    if (wahl) Array.prototype.forEach.call(wahl.querySelectorAll("button"), function (b) {
      b.classList.toggle("aktiv", (b.getAttribute("data-thema") || "") === (t || ""));
    });
  }
  // Der Wechsel soll auch kommen, wenn die App offen liegen bleibt
  setInterval(function () { if (lesen("thema") === "abend") themaAnwenden(); }, 120000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) themaAnwenden(); });
  (function () {
    var wahl = el("thema-wahl");
    if (!wahl) return;
    Array.prototype.forEach.call(wahl.querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        var w = b.getAttribute("data-thema");
        schreiben("thema", w || null);
        themaAnwenden();
        if (w === "abend") toast("Abends dunkel, ab " + ABEND_VON + " Uhr bis " + ABEND_BIS + " Uhr.", "gut");
      });
    });
  })();
  // Spielplan und Mehr haben einen Titelblock, der nichts traegt als eine
  // Ueberschrift - zweimal ein Kopf uebereinander. Im neuen Design steht
  // der Name oben im App-Kopf, der Block darunter entfaellt. Seiten mit
  // eigener Kopfkarte (Untertitel, Zurueck-Knopf) behalten ihre; dort
  // bleibt oben die Marke.
  // Was oben im Kopf steht, Seite fuer Seite. Fehlt ein Eintrag, steht
  // dort der Name der App - und das war lange auf der halben App so:
  // Archiv, Einstellungen, Karte, Regeln, Strafrechner, Diagnose,
  // Aenderungen, Zusammen fahren und Halle sagten alle "Einteilungen
  // ESRW", auf schmalen Geraeten gekuerzt zu "ESRW".
  //
  // Kurz gehalten, weil der Kopf schmal ist: laengere Namen weichen
  // ohnehin der Kurzform. Die ausfuehrliche Ueberschrift steht
  // darunter auf der Seite selbst.
  //
  // Nicht aufgefuehrt ist die Personenseite. Die Spielseite zeigt, wann
  // das Spiel ist ("Morgen", "In 8 Tagen") - siehe titelAnpassen().
  // statseite und spiel standen bis Fassung 287 nicht hier - der Kopf
  // zeigte dort nur "ESRW App".
  var KOPFTITEL = { plan: "Spielplan", mehr: "Mehr", mitglieder: "Mitglieder",
    statseite: "Statistik", spiel: "Spiel",
    archiv: "Archiv", einstellungen: "Einstellungen", karte: "Karte",
    regeln: "Regeln", rechner: "Strafrechner", status: "Diagnose", versionen: "Was ist neu",
    aenderungen: "Änderungen", mitfahren: "Mitfahren", halle: "Halle", liga: "Liga",
    gesperrt: "Nur für Mitglieder", portal: "Portal",
    "mitglieder/abrechnung": "Abrechnung", "mitglieder/info": "Info",
    "mitglieder/tausch": "Tausch", "mitglieder/frei": "Verfügbarkeit",
    "mitglieder/notizen": "Spielmappe", "mitglieder/kollegen": "Kollegen",
    "mitglieder/admin": "Admin", "mitglieder/konto": "Konto", "mitglieder/melden": "Problem melden",
    "mitglieder/profil": "Profil" };
  // Auf schmalen Geraeten ist neben Knoepfen und Zeichen kein Platz fuer
  // "Einteilungen ESRW". Statt ihn abzuschneiden, steht dort die Kurzform.
  function titelAnpassen() {
    var h = el("titel");
    if (!h || !daten) return;
    // Der Mitgliederbereich hat Reiter, und jeder davon ist fuer sich eine
    // Seite. Der Reiter steht in der Adresse; zeigeReiter() schreibt ihn
    // dorthin und loest ueber "mg-reiter" ein ansicht() aus, das hier
    // wieder landet - der Kopf wechselt also mit.
    var wo = document.documentElement.getAttribute("data-ansicht") || "";
    var unter = (location.hash.split("/")[1] || "").split("?")[0];
    var eigen = KOPFTITEL[wo + "/" + unter] || KOPFTITEL[wo];
    if (wo === "spiel") eigen = el("spiel-titel").textContent || eigen;
    if (wo === "liga") eigen = ligaKopf || eigen;
    if (wo === "mitglieder" && mgBlatt) eigen = mgBlatt.titel;
    var voll = eigen || daten.titel || "ESRW App";
    var kurz = voll.split(/\s+/).slice(-1)[0] || voll;
    h.textContent = voll;
    h.title = voll;
    // Erst kleiner setzen, dann kuerzen: "Einstellungen" und
    // "Verfuegbarkeit" sind ein Wort, die Kurzform war dasselbe Wort, und
    // es blieb abgeschnitten.
    h.classList.remove("eng");
    if (h.scrollWidth > h.clientWidth + 1) h.classList.add("eng");
    if (h.scrollWidth > h.clientWidth + 1) h.textContent = kurz;
    return voll;
  }
  // Sagt die Zeile unter dem Kopf dasselbe wie der Kopf? Dann ist sie
  // Wiederholung. Verglichen wird der Text und nicht eine Liste von
  // Seiten - so bleibt es richtig, wenn ein Titel sich aendert.
  function titelDoppelt(kopf, zeile) {
    if (!kopf || !zeile) return false;
    return kopf.trim().toLowerCase() === zeile.trim().toLowerCase();
  }
  // Gemessen bei 375 px: fuenf Seiten nannten ihren Namen zweimal und
  // verschenkten dafuer zusammen 385 px. Der Untertitel bleibt stehen,
  // er erklaert - der Titel wiederholt nur.
  function titelDoppelungPruefen(name, kopftitel) {
    var ab = el(name); if (!ab) return;
    var zeile = ab.querySelector(".profilzeile");
    var b = zeile && zeile.querySelector("b");
    if (!b) return;
    zeile.classList.toggle("titel-doppelt", titelDoppelt(kopftitel, b.textContent));
  }
  // Fassung 368: Unterseiten hatten zwei Kopfzeilen uebereinander - oben den
  // Namen der Seite, darunter noch einmal ein Zeichen, einen halben Satz und
  // "Zurueck". Jetzt sitzt ein Pfeil im Kopf, er tippt denselben Knopf an. Wer
  // die Seite in seiner Leiste unten hat, braucht keinen.
  var mgBlatt = null;   // offene Rechnung: { titel, zu } aus mitglieder.js
  document.addEventListener("mg-blatt", function (e) {
    mgBlatt = e.detail || null;
    if (letzteAnsicht === "mitglieder") { kopfZurueckSetzen("mitglieder"); titelAnpassen(); }
  });
  function zurueckWeg(name) {
    if (!daten || document.documentElement.classList.contains("abgemeldet") || name === "gesperrt") return null;
    var teile = location.hash.replace(/^#/, "").split("?")[0].split("/");
    if (name === "status") return function () { seiteZurueck("mehr"); };
    if (name === "versionen") return function () { seiteZurueck("mehr"); };
    if (name === "mitglieder") {
      if (mgBlatt) return mgBlatt.zu;
      if (!sitzungVorhanden() || !teile[1] || inLeiste("mitglieder/" + teile[1])) return null;
      return function () { seiteZurueck("mehr"); };
    }
    var sek = el(name), zb = sek && sek.querySelector(":scope > .profilzeile .zurueck");
    if (!zb || zb.classList.contains("versteckt") || (!teile[1] && inLeiste(teile[0]))) return null;
    return function () { zb.click(); };
  }
  function kopfZurueckSetzen(name) {
    var weg = zurueckWeg(name), k = el("kopf-zurueck");
    k._weg = weg; k.classList.toggle("versteckt", !weg);
    document.documentElement.classList.toggle("mit-zurueck", !!weg);
  }
  el("kopf-zurueck").addEventListener("click", function () { if (this._weg) this._weg(); });
  window.addEventListener("resize", titelAnpassen);
  // Die Schrift kommt nach - vorher misst der Browser die falsche Breite
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(titelAnpassen);

  // Profilbilder der Kollegen. Sie stehen in der Datenbank, kommen also
  // erst nach dem Anmelden - deshalb erst Buchstaben, dann nachtragen.
  var bilder = {};
  function bildFuer(slug) { return (bilder[slug] && bilder[slug].bild) || null; }
  // Anfuehrungszeichen: ohne sie zerbricht eine Adresse mit Klammer
  // oder Leerzeichen das CSS still.
  function bildUrl(b) { return b ? 'url("' + b + '")' : ""; }
  function bildAnwenden(e, slug) {
    var b = bildFuer(slug);
    // Auch raeumen, wenn nichts da ist: feste Elemente werden fuer die
    // naechste Person wiederverwendet - ohne das blieb auf der
    // Statistikseite das Bild des Vorgaengers stehen.
    e.classList.toggle("mit-bild", !!b);
    e.style.backgroundImage = bildUrl(b);
  }
  function bilderAnwenden() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-slug]"), function (e) {
      bildAnwenden(e, e.getAttribute("data-slug"));
    });
    Array.prototype.forEach.call(document.querySelectorAll(".sk-karte"), function (k) { if (k.bildSetzen) k.bildSetzen(bildEigen()); });
    avatarKopf();
  }
  function bildEigen() { return (profil && bildFuer(profil.slug)) || lesen("mein-bild"); }
  function bilderLaden() {
    if (!sitzungVorhanden() || !funktion("bild")) return;
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.bilder() : null; })
      .then(function (b) { if (!b) return; bilder = b; bilderAnwenden(); })
      .catch(function () {});
  }
  function vitrineLaden() {
    if (!sitzungVorhanden() || !funktionGlobal("abzeichen")) return;
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.vitrinen ? window.Mitglieder.vitrinen() : null; })
      .then(function (v) {
        if (!v) return;
        if (aktuell && !el("detail").classList.contains("versteckt")) personVitrine(aktuell);
        // Spielseite schon offen (direkt aufgerufen): Abzeichen nachtragen
        [].forEach.call(document.querySelectorAll("#spiel-inhalt .chips a.chip[href^='#']"), function (c) {
          if (c.querySelector(".vitrine")) return;
          var vz = vitrineZeichen(c.getAttribute("href").slice(1)); if (vz) c.appendChild(vz);
        });
      })
      .catch(function () {});
  }

  function avatarKopf() {
    var b = el("avatar");
    // backgroundColor und nicht background: die Kurzform setzt
    // background-size inline auf auto zurueck und schlaegt damit das
    // cover aus .mit-bild - das Bild landet ungeskaliert im Kreis.
    if (profil && profil.name) { b.textContent = initialen(profil.name); b.classList.remove("leer"); b.style.backgroundColor = farbeFuer(profil.slug); }
    else { b.textContent = "?"; b.classList.add("leer"); b.style.backgroundColor = ""; }
    var eigen = bildEigen();
    b.classList.toggle("mit-bild", !!eigen);
    b.style.backgroundImage = bildUrl(eigen);
  }
  var fassungWartet = false;
  function fassungWartetZeigen() {
    fassungWartet = true;
    var s = el("stand"); if (!s) return;
    s.className = "stand neu-fassung"; s.textContent = "Neue Version · antippen";
    s.title = "Antippen lädt die neue Version der App";
  }
  // Tipp auf die Stand-Anzeige holt frische Daten
  el("stand").addEventListener("click", function () {
    if (fassungWartet) { location.reload(); return; }
    if (!netzDa()) { toast(el("offline-text").textContent || "Ohne Verbindung gibt es gerade nichts Neues zu holen.", "warn"); return; }
    el("stand").classList.add("laedt");
    neuLaden().then(function () { el("stand").classList.remove("laedt"); toast("Aktualisiert.", "gut"); })
      .catch(function () { el("stand").classList.remove("laedt"); toast("Aktualisieren hat nicht geklappt.", "warn"); });
  });
  // iOS oeffnet die Tastatur nur, wenn ein Feld noch im selben Tipp den
  // Fokus bekommt - ein focus() aus setTimeout bleibt ohne Tastatur.
  // Das Suchfeld ist in dem Moment aber noch versteckt. Also bekommt ein
  // unsichtbarer Platzhalter den Fokus, und wenn die Seite steht, gibt
  // er ihn an das echte Feld weiter; die Tastatur bleibt dabei offen.
  function tastaturVorbereiten() {
    var t = el("tastatur-platz");
    if (!t) {
      t = document.createElement("input"); t.id = "tastatur-platz"; t.type = "text";
      t.setAttribute("aria-hidden", "true"); t.tabIndex = -1; t.autocomplete = "off";
      t.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none";
      document.body.appendChild(t);
    }
    try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
  }
  function sucheOeffnen() {
    tastaturVorbereiten();
    location.hash = "suche";
    setTimeout(function () { var f = el("suche"); f.focus(); f.select(); window.scrollTo({ top: 0 }); }, 80);
  }
  el("suche-knopf").addEventListener("click", sucheOeffnen);
  // Oben rechts: das eigene Profil - dort stehen Name, Anschrift, Nummer
  // und die Rechnungsdaten an einer Stelle.
  // Zoomen aus: die Angabe im <meta> ignoriert iOS seit Jahren, also hier
  // noch einmal - Doppeltipp und Aufziehen mit zwei Fingern abfangen.
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (n) {
    document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
  });
  (function () {
    var letzter = 0;
    document.addEventListener("touchend", function (e) {
      var jetzt = Date.now();
      if (jetzt - letzter < 320) e.preventDefault();
      letzter = jetzt;
    }, { passive: false });
  })();

  el("avatar").addEventListener("click", function () {
    if (sitzungVorhanden()) { location.hash = "mitglieder/profil"; return; }
    location.hash = profil && profil.slug ? "mehr" : "";
    if (!(profil && profil.slug)) zeigeAuswahl(false);
  });
  // Admin-Modus: nur fuer Admins sichtbar, schaltet die Betreiber-Funktionen
  // in der Oberflaeche an und aus (Rechte bleiben davon unberuehrt)
  function adminModusAn() { return lesen("adminaus") !== "1"; }
  function adminKnopfStand() {
    var k = el("adminmodus"); if (!k) return;
    var an = adminModusAn();
    k.classList.toggle("aktiv", an);
    k.title = an ? "Admin-Modus an, antippen schaltet ihn aus" : "Admin-Modus aus, antippen schaltet ihn ein";
    k.setAttribute("aria-pressed", an ? "true" : "false");
    document.documentElement.classList.toggle("admin-aus", !an);
    // Fassung 348: duenne Linie oben, solange der Admin-Modus an ist - man
    // vergass sonst, dass man gerade mehr sieht als die Kollegen
    document.documentElement.classList.toggle("admin-an", an && !k.classList.contains("versteckt"));
    funktionenAnwenden(funktionenLesen());
  }
  // Testmodus: solange der Betreiber die App als jemand anderes ansieht,
  // steht das oben. Sonst vergisst man es und wundert sich, warum die
  // Haelfte fehlt.
  var TEST_NAMEN = { sr: "Schiedsrichter", rechte: "Obmann" };
  function testBalken() {
    var box = el("testbalken"); if (!box) return;
    var rolle = lesen("testrolle") || "";
    box.innerHTML = "";
    if (!rolle) { box.classList.add("versteckt"); document.documentElement.classList.remove("test-an"); return; }
    var rechte = [];
    try { rechte = JSON.parse(lesen("testrechte") || "[]") || []; } catch (e) {}
    box.classList.remove("versteckt"); document.documentElement.classList.add("test-an");
    var t = document.createElement("span");
    t.textContent = "Du siehst die App als " + (TEST_NAMEN[rolle] || rolle)
      + (rolle === "rechte" ? (rechte.length ? " mit " + rechte.length + (rechte.length === 1 ? " Freigabe" : " Freigaben") : " ohne Freigaben") : "")
      + ". Nur die Ansicht, gespeichert wird weiter als du.";
    box.appendChild(t);
    var aendern = document.createElement("button");
    aendern.type = "button"; aendern.textContent = "Ändern";
    aendern.title = "Zurück zur Auswahl, dort eine andere Rolle oder andere Freigaben";
    aendern.addEventListener("click", function () {
      schreiben("testrolle", null); schreiben("testrechte", null); schreiben("adminbereich", "ansehen");
      location.hash = "mitglieder/admin"; location.reload();
    });
    box.appendChild(aendern);
    var zurueck = document.createElement("button");
    zurueck.type = "button"; zurueck.textContent = "Beenden";
    zurueck.addEventListener("click", function () {
      schreiben("testrolle", null); schreiben("testrechte", null); schreiben("adminbereich", null);
      location.reload();
    });
    box.appendChild(zurueck);
  }
  document.addEventListener("mg-testrolle", function () { testBalken(); });

  function adminKnopfZeigen() {
    if (!sitzungVorhanden()) { el("adminmodus").classList.add("versteckt"); betaSetzen(false); return; }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.adminRecht ? window.Mitglieder.adminRecht() : false; })
      .then(function (ja) { betaSetzen(!!ja); return ja; })
      // Im Testmodus gehoert der Schild-Knopf nicht ins Bild - man tut ja
      // gerade so, als waere man jemand ohne ihn
      .then(function (ja) { el("adminmodus").classList.toggle("versteckt", !ja || !!lesen("testrolle")); adminKnopfStand(); }).catch(function () {});
  }
  if (el("glocke")) el("glocke").addEventListener("click", function () {
    if (location.hash === "#mitteilungen") ausHash(); else location.hash = "mitteilungen";
  });
  el("adminmodus").addEventListener("click", function () {
    var neu = !adminModusAn();
    schreiben("adminaus", neu ? null : "1");
    adminKnopfStand();
    toast(neu ? "Admin-Modus an, die Betreiber-Funktionen sind sichtbar." : "Admin-Modus aus, die App sieht aus wie für alle anderen.", "gut");
    zaehlerHolen(); fremdeRechtPruefen().then(ausHash);
  });
  // supabase-js meldet sich bei jeder Rueckkehr in die App (erneuertes
  // Token, "SIGNED_IN" ohne Wechsel). Bis 1.40 zeichnete das jedesmal die
  // Seite neu, und sie sprang an den Anfang. Neu gezeichnet wird nur, wenn
  // sich an- oder abgemeldet wirklich geaendert hat.
  var sitzungZuletzt = null;
  document.addEventListener("mg-sitzung", function (e) {
    var an = !!(e.detail && e.detail.angemeldet), gleich = an === sitzungZuletzt;
    sitzungZuletzt = an;
    adminKnopfZeigen(); tabDritterAnwenden();
    if (gleich) return;
    if (an) funktionenLaden();
    glockeHolen();
    // Neue Sitzung, neue Rechte: der Archivschluessel und das aus der
    // Datenbank gebaute Archiv gehoeren zur alten.
    archivKey = null; archivKeyLauf = null; archivDaten = null;
    Promise.all([fremdeRechtPruefen(), statistikHolen()]).then(function () { if (daten) ruhigNeu(ausHash); });
  });
  // Tipp auf den Reiter, auf dem man schon steht: nach oben scrollen
  Array.prototype.forEach.call(document.querySelectorAll(".leiste button"), function (b) {
    b.addEventListener("click", function () { if (b.classList.contains("aktiv")) window.scrollTo({ top: 0, behavior: "smooth" }); });
  });
  el("thema").addEventListener("click", function () {
    var t = lesen("thema");
    var dunkel = t === "abend" ? abendDunkel()
      : t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches);
    schreiben("thema", dunkel ? "light" : "dark");
    themaAnwenden();
  });
  themaAnwenden();

  // --------------------------------------------------------------- Helfer

  function ikone(name) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "i");
    var u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    u.setAttribute("href", "#" + name);
    s.appendChild(u);
    return s;
  }
  function ohneZeichen(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function ausgeschrieben(s) {
    return (s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function suchtextVon(s) { return ohneZeichen(s) + " " + ausgeschrieben(s); }
  // Nur fuer die Anzeige: "17:00 Uhr" und "3er-System" brechen nicht mitten
  // durch, und keine Zeile beginnt mit dem Strich oder Punkt dazwischen
  function amStueck(t) { return String(t || "").replace(/(\d) (Uhr|%|km)/g, "$1\u00a0$2").replace(/er-System/g, "er-\u2060System").replace(/ ([·–-]) /g, "\u00a0$1 "); }
  // Beta "paarung_umbruch": beide Vereine sind je ein Stueck. Passt alles in
  // eine Zeile, aendert sich nichts, sonst bricht es am Strich um und nicht
  // mitten im Vereinsnamen. Der Text bleibt derselbe, auch fuer die Suche.
  function paarungTeile(t) { var p = String(t || "").split(/ [–-] /); return p.length === 2 && p[0] && p[1] ? p : null; }
  function paarungSetzen(ziel, t) {
    var p = funktion("paarung_umbruch") ? paarungTeile(t) : null;
    if (!p) { ziel.appendChild(document.createTextNode(amStueck(t))); return ziel; }
    p.forEach(function (x, i) {
      var v = document.createElement("span"); v.className = "pz"; v.textContent = amStueck(x) + (i ? "" : "\u00a0–");
      if (i) ziel.appendChild(document.createTextNode(" "));
      ziel.appendChild(v);
    });
    return ziel;
  }
  function uhr(d) { return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }
  // Kilometer wie man sie schreibt: "22,9 km". OSRM liefert 22.9, und so
  // stand es bis Fassung 315 auf Spieltagskarte, Spielseite und im Kalender.
  function kmDeutsch(x) { return x == null ? "" : String(x).replace(".", ","); }
  function datumKurz(d) { return wochentag[d.getDay()] + ". " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); }
  // Woher die Kachel "Insgesamt" ihre Zahl hat. Ohne erstes Spiel
  // bleibt es bei "aus dem Archiv" - ein "seit ?" sagt niemandem was.
  function seitText(iso) {
    if (!iso) return "aus dem Archiv";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "aus dem Archiv";
    return "seit " + d.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  }
  // Seit Fassung 363 liegen die Kalender bei Supabase statt in docs/feeds/:
  // dort gibt es keine Dateiliste, im oeffentlichen Repository schon.
  // feedBereit() setzt den Ort. Ohne Schluessel bleibt es bei feeds/.
  var kalenderOrt = null;
  function feedUrl(slug, protokoll) {
    if (tresorMarken[slug] && kalenderOrt) {
      return (protokoll === "webcal:" ? "webcal:" : "https:") + "//" + kalenderOrt + tresorMarken[slug] + ".ics";
    }
    // Ohne "www.": esrw.app leitet von www auf sich selbst um (301,
    // gemessen), und diese Adresse gibt man an einen Kalenderdienst
    // weiter, der sie monatelang behaelt. Eine Weiterleitung weniger
    // ist eine Stelle weniger, an der es klemmt.
    var ort = basis.replace(/^https?:\/\//, "").replace(/^www\./, "");
    return protokoll + "//" + ort + "feeds/" + slug + ".ics";
  }
  // Was auf diesem Geraet gilt. Die Saetze standen an fuenf Stellen
  // und sprachen ueberall vom iPhone - auf Android war die Haelfte
  // davon schlicht falsch.
  function istAndroid() { return /Android/i.test(navigator.userAgent); }
  function appAblegen() {
    return istAndroid()
      ? "im Chrome-Menü „App installieren“"
      : "in Safari auf „Teilen“ → „Zum Home-Bildschirm“";
  }
  function kalenderName() { return istAndroid() ? "Google-Kalender" : "iPhone-Kalender"; }
  // Wohin der Knopf "Im Kalender abonnieren" fuehrt.
  //
  // webcal: verstehen iOS und macOS - sie oeffnen die Kalender-App und
  // fragen nach. Android kennt das Schema nicht: Chrome findet keine
  // App dafuer und tut gar nichts, ohne Fehler und ohne Meldung. Dort
  // nimmt Google Kalender eine gewoehnliche Adresse entgegen und fragt
  // dasselbe. Wer einen anderen Kalender benutzt, nimmt den Knopf
  // daneben ("Einmalig laden") - der laedt die Datei und geht ueberall.
  // Wie schnell eine Aenderung im Kalender ankommt - und warum das
  // nicht an der App liegt. Wer ueber calendar.google.com abonniert,
  // dessen Kalender liegt bei Google: Google holt fremde ICS-Feeds in
  // eigenem Takt, bis zu zwoelf Stunden, oft einen ganzen Tag, und
  // beachtet das REFRESH-INTERVAL in der Datei nicht. Die
  // Android-Einstellung "Aktualisieren: stuendlich" regelt nur, wie
  // oft das Handy mit Google spricht - nicht, wie oft Google hier
  // nachsieht. Genau das stand hier frueher, und es half niemandem.
  function aboTaktText() {
    if (!istAndroid()) {
      return "Beim iPhone meist stündlich bis alle paar Stunden.";
    }
    return "Über Google Kalender abonniert, holt Google den Feed in eigenem Takt, oft nur "
      + "ein- bis zweimal am Tag. Daran ändert keine Einstellung am Handy etwas. Wer es "
      + "schneller braucht: Push einschalten (kommt sofort) oder den Feed mit einer App wie "
      + "ICSx⁵ abonnieren, dort lässt sich der Takt selbst setzen.";
  }
  function aboAdresse(slug) {
    if (!istAndroid()) return feedUrl(slug, "webcal:");
    return "https://calendar.google.com/calendar/r?cid="
      + encodeURIComponent(feedUrl(slug, "https:"));
  }
  // Kann vor dem ersten Laden gefragt werden - dann gibt es noch niemanden
  function personMit(slug) { return daten && daten.personen ? daten.personen.filter(function (p) { return p.slug === slug; })[0] : null; }
  function tagVon(iso) { return new Date(iso).toDateString(); }
  function mitIkone(name, text, klasse) {
    var d = document.createElement("div");
    d.className = klasse || "meta";
    d.appendChild(ikone(name));
    var s = document.createElement("span");
    if (typeof text === "string") s.textContent = text; else s.appendChild(text);
    d.appendChild(s);
    return d;
  }
  // Mit Bild: ein Symbol in einer farbigen Scheibe, damit eine leere
  // Seite nicht wie eine kaputte aussieht.
  function leerZustand(text, aktion, symbol) {
    var p = document.createElement("p");
    p.className = "leer leer-mit-bild";
    var bild = document.createElement("span"); bild.className = "leer-bild"; bild.setAttribute("aria-hidden", "true");
    bild.appendChild(ikone(symbol || "i-empty")); p.appendChild(bild);
    p.appendChild(document.createTextNode(text));
    if (aktion && aktion.label) {
      var a = document.createElement(aktion.href ? "a" : "button"); a.className = "anfrage leer-aktion"; a.textContent = aktion.label;
      if (aktion.href) a.href = aktion.href; else a.type = "button";
      if (aktion.fn) a.addEventListener("click", function (ev) { if (!aktion.href) ev.preventDefault(); aktion.fn(); });
      p.appendChild(a);
    }
    return p;
  }

  // Kurze Rueckmeldung unten ueber der Leiste. Auch mitglieder.js nutzt sie.
  var toastTimer = null;
  // Eine Meldung mit Knopf ("Rueckgaengig") bleibt stehen, bis sie
  // ablaeuft - das "Gespeichert" danach kam sonst eine halbe Sekunde
  // spaeter und nahm den Knopf mit. Nur Warnungen duerfen sie verdraengen.
  var toastAktionBis = 0;
  // Nur direkt nach einem Tipp - sonst blockt der Browser und meldet es
  // in der Konsole. iOS kennt navigator.vibrate nicht.
  function ruckeln(ms) {
    if (!navigator.vibrate || (navigator.userActivation && !navigator.userActivation.isActive)) return;
    try { navigator.vibrate(ms || 12); } catch (e) {}
  }
  // Fassung 337: Die Textgroesse des Handys (iOS ueber -apple-system-body)
  // zieht alles mit, was in rem steht - Knopfzeilen mit nowrap ragten dann
  // rechts hinaus. Ab 20 px Grundschrift duerfen sie umbrechen; darunter
  // bleibt das Layout, wie es gemessen ist.
  function grossTextPruefen() {
    var px = 16;
    try { px = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16; } catch (e) {}
    if (px >= 20) document.documentElement.setAttribute("data-grosstext", "");
    else document.documentElement.removeAttribute("data-grosstext");
  }
  grossTextPruefen();
  window.addEventListener("resize", grossTextPruefen);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) grossTextPruefen(); });
  function toast(text, art, aktion) {
    if (text && !aktion && art !== "warn" && Date.now() < toastAktionBis) return;
    var t = el("toast");
    clearTimeout(toastTimer);
    // Fassung 343: fehlerZeigen() setzt onclick nach dem Aufruf - ohne das
    // kopierte (oder meldete) auch jede spaetere Meldung beim Antippen
    t.onclick = null;
    toastAktionBis = aktion ? Date.now() + (aktion.dauer || 10000) : 0;
    if (!text) { toastZu(t); return; }
    // Fassung 325: eine Erfolgsmeldung ("... ✓") bekommt einen kurzen
    // Haken-Moment und - direkt nach einem Tipp, sonst blockt der Browser -
    // ein leichtes Vibrieren. Der Haken steht dann vorn, nicht doppelt hinten.
    var erfolg = art === "gut" && /✓\s*$/.test(text);
    t.textContent = erfolg ? text.replace(/\s*✓\s*$/, "") : text;
    t.className = "toast " + (art || "") + (aktion ? " mit-aktion" : "") + (erfolg ? " erfolg" : "");
    if (erfolg) ruckeln();
    if (aktion && aktion.label) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = aktion.label;
      b.addEventListener("click", function () { clearTimeout(toastTimer); toastAktionBis = 0; toastZu(t); try { aktion.fn(); } catch (e) {} });
      t.appendChild(b);
    }
    // Platz unter dem Inhalt, solange die Meldung steht - sonst liegt
    // sie auf der untersten Karte. Nicht in requestAnimationFrame: das
    // laeuft nicht, wenn die Seite im Hintergrund ist.
    document.body.style.setProperty("--toast-platz", Math.ceil(t.getBoundingClientRect().height) + "px");
    document.body.classList.add("toast-offen");
    requestAnimationFrame(function () { t.classList.add("zeigt"); });
    toastTimer = setTimeout(function () { toastZu(t); }, aktion ? (aktion.dauer || 10000) : art === "warn" ? 7000 : 2500);
  }
  function toastZu(t) {
    t.classList.remove("zeigt");
    document.body.classList.remove("toast-offen");
  }
  window.zeigeToast = toast;

  function onboardingStand() {
    var box = el("onboarding");
    if (lesen("onboarding-weg") === "1" || (aktuell && profil && profil.slug && aktuell.slug !== profil.slug)) { box.classList.add("versteckt"); el("onboarding-kurz").classList.add("versteckt"); return; }
    var s1 = !!(profil && profil.slug), s2 = lesen("abo-geklickt") === "1", s3 = sitzungVorhanden();
    var kurz = el("onboarding-kurz");
    kurz.classList.toggle("versteckt", !(s1 && s2 && !s3) || lesen("onboarding-kurz-weg") === "1" || el("auswahl").classList.contains("versteckt") === false);
    el("onboarding-kurz-weg").onclick = function () { schreiben("onboarding-kurz-weg", "1"); kurz.classList.add("versteckt"); };
    if (s1 && s2) { box.classList.add("versteckt"); return; }
    // Zwei Karten sagten dasselbe: die drei Schritte und "Alles
    // eingerichtet?", beide mit dem Punkt "Kalender abonnieren", direkt
    // untereinander. Die Schritte sind fuer Leute ohne Konto; wer eines
    // hat, wird von der Checkliste gefuehrt.
    if (s3 && startEinstellung("einrichtung") && !startEinstellung("ruhig")) { box.classList.add("versteckt"); return; }
    el("ob-1").classList.toggle("fertig", s1); el("ob-2").classList.toggle("fertig", s2); el("ob-3").classList.toggle("fertig", s3);
    box.classList.remove("versteckt");
    el("onboarding-weg").onclick = function () { schreiben("onboarding-weg", "1"); box.classList.add("versteckt"); };
  }
  // Steht "Erste Schritte" unter "Zu erledigen"?
  function einrichtungSichtbar(meins) {
    if (!meins || !startEinstellung("einrichtung") || startEinstellung("ruhig")) return false;
    var weg = lesen("einrichtung-weg");
    return !(weg && Date.now() - parseInt(weg, 10) < 14 * 86400000);
  }
  function kalenderBoxStand() {
    var abo = lesen("abo-geklickt") === "1";
    var box = el("kalender-box");
    // Seit Fassung 370 eine Zeile am Ende von Start und nie von selbst
    // offen: ist noch nichts abonniert, steht der Schritt oben unter "Zu
    // erledigen", und hier sagt es der Stand in Orange.
    var umzug = abo && !lesen("abo-umzug"), stand = el("kalender-stand");
    stand.textContent = !abo ? "nicht abonniert" : umzug ? "neu abonnieren" : "abonniert";
    stand.classList.toggle("achtung", !abo || umzug);
    // aktuell zur Zeit des Aufklappens, nicht beim Einhaengen: das
    // toggle-Ereignis kommt verzoegert, und wer inzwischen nach "Zusammen
    // fahren" gewechselt hat, hat keine Person mehr (Fassung 284).
    if (aktuell && !box._pruefung) box.addEventListener("toggle", function () { if (box.open && aktuell) feedPruefen(aktuell); });
    box._pruefung = true;
    if (box.open && aktuell) feedPruefen(aktuell);
  }
  // ---- Kalender-Umzug (Fassung 363)
  //
  // Wer vorher abonniert hat, haengt an der alten Adresse. Die zeigt bis zum
  // 27.12.2026 noch Spiele, danach nur den Hinweis, ab April 2027 nichts mehr
  // (umzugs_kalender() in esrw_ical.py). "abo-umzug": leer = alte Adresse,
  // "neu" = neu abonniert, das alte Abo steht noch daneben, "fertig" = erledigt.
  function aboGeklickt() {
    var vorher = lesen("abo-geklickt") === "1";
    if (lesen("abo-umzug") !== "fertig") schreiben("abo-umzug", vorher ? "neu" : "fertig");
    schreiben("abo-geklickt", "1");
    setTimeout(function () {
      var meins = !!(profil && aktuell && profil.slug === aktuell.slug);
      kalenderBoxStand(); onboardingStand(); if (aktuell) zeigeUmzug(aktuell, meins);
    }, 500);
  }
  function zeigeUmzug(p, meins) {
    var box = el("kalender-umzug"), stand = lesen("abo-umzug");
    box.innerHTML = "";
    var da = meins && lesen("abo-geklickt") === "1" && stand !== "fertig";
    box.classList.toggle("versteckt", !da);
    if (!da) return;
    var kopf = document.createElement("h4"); kopf.appendChild(ikone("i-cal"));
    kopf.appendChild(document.createTextNode(stand === "neu" ? "Noch das alte Abo löschen" : "Dein Kalender ist umgezogen")); box.appendChild(kopf);
    var t = document.createElement("p"); box.appendChild(t);
    if (stand === "neu") {
      t.textContent = "Sonst stehen deine Spiele doppelt im Kalender. Das alte heißt „Einteilungen – …“, das neue „ESRW – …“.";
      var weg = document.createElement("p"); weg.className = "meta";
      weg.textContent = istAndroid()
        ? "calendar.google.com am Computer öffnen, links neben dem alten Kalender auf ⋮, dann „Einstellungen“ und „Abbestellen“."
        : "Kalender-App öffnen, unten auf „Kalender“, beim alten auf das ⓘ, ganz unten löschen.";
      box.appendChild(weg);
    } else {
      t.textContent = (new Date() < new Date(2026, 11, 28)
        ? "Er liegt jetzt besser geschützt. Die alte Adresse zeigt deine Spiele nur noch bis zum 27. Dezember."
        : "Die alte Adresse zeigt keine Spiele mehr.") + " Bitte einmal neu abonnieren, danach das alte Abo löschen.";
    }
    var reihe = document.createElement("div"); reihe.className = "umzug-knoepfe";
    if (stand !== "neu") {
      var abo = document.createElement("a"); abo.className = "abo"; abo.href = "#"; abo.textContent = "Neu abonnieren";
      abo.addEventListener("click", aboGeklickt);
      feedBereit(p.slug).then(function () { abo.href = aboAdresse(p.slug); });
      reihe.appendChild(abo);
    }
    var fertig = document.createElement("button"); fertig.type = "button"; fertig.className = "mg-neben";
    fertig.textContent = stand === "neu" ? "Ist gelöscht" : "Habe ich schon";
    fertig.addEventListener("click", function () { schreiben("abo-umzug", "fertig"); zeigeUmzug(p, meins); kalenderBoxStand(); });
    reihe.appendChild(fertig); box.appendChild(reihe);
    var fam = document.createElement("p"); fam.className = "meta";
    fam.appendChild(document.createTextNode("Nutzt deine Familie deinen Kalender? Dann braucht sie den neuen Link. "));
    var fk = document.createElement("button"); fk.type = "button"; fk.className = "textknopf"; fk.textContent = "Familien-Link schicken";
    fk.addEventListener("click", familieTeilen); fam.appendChild(fk); box.appendChild(fam);
  }
  // Frueher fuehrte der Knopf auf die Datei selbst. Von einer fremden Adresse
  // oeffnet das iPhone sie in einem Browserfenster ueber der App.
  function kalenderEinmal(p) {
    feedBereit(p.slug).then(function () { return fetch(feedUrl(p.slug, location.protocol)); })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) {
        icsHerunterladen([t.replace(/\s+$/, "")], "einteilungen.ics");
        toast("Kalenderdatei erzeugt, öffnen und in den Kalender übernehmen.", "gut");
      }).catch(function () { toast("Der Kalender ist gerade nicht erreichbar. Später noch einmal versuchen.", "warn"); });
  }
  // Ob der Feed erreichbar und aktuell ist. Was das Handy daraus macht, sieht
  // die Seite nicht - das steht nur im Kalender-Konto des Geraets.
  var feedGeprueft = {}, feedFehler = {};
  function feedPruefen(p, erzwingen) {
    if (!p || !p.slug) return;
    var ziel = el("feed-pruefung");
    if (feedGeprueft[p.slug] && !erzwingen) { ziel.textContent = feedGeprueft[p.slug]; feedKnopf(p); return; }
    // Auch ein Fehlschlag zaehlt - sonst laeuft die Pruefung ohne Netz bei
    // jedem Seitenwechsel neu. Nach einer Minute darf sie es wieder versuchen.
    if (feedFehler[p.slug] && !erzwingen && Date.now() - feedFehler[p.slug].zeit < 60000) {
      ziel.textContent = feedFehler[p.slug].text; feedKnopf(p); return;
    }
    ziel.textContent = "Prüfe den Kalender-Link …";
    // Ohne Cache-Buster: genau die Adresse, die auch das Handy abruft
    feedBereit(p.slug).then(function () { return fetch(feedUrl(p.slug, location.protocol), { cache: erzwingen ? "reload" : "default" }); }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) {
      var n = (t.match(/BEGIN:VEVENT/g) || []).length, stempel = (t.match(/DTSTAMP:(\d{8}T\d{6}Z)/) || [])[1];
      var wann = stempel ? new Date(stempel.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z")) : null;
      var kommend = (personMit(p.slug) || { spiele: [] }).spiele.filter(function (s) { return !s.vergangen; }).length;
      var ok = n >= kommend;
      feedGeprueft[p.slug] = (ok ? "Kalender-Link geprüft ✓ · " : "Achtung: Der Kalender-Link zeigt weniger Termine als die App · ")
        + n + (n === 1 ? " Termin" : " Termine") + " im Abo, " + kommend + " kommende in der App"
        + (wann ? " · Stand " + wann.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "")
        + ". " + aboTaktText();
      ziel.textContent = feedGeprueft[p.slug];
      feedKnopf(p);
    }).catch(function () {
      var text = "Kalender-Link gerade nicht erreichbar. Ohne Netz ist das normal, sonst bitte später noch einmal.";
      feedFehler[p.slug] = { zeit: Date.now(), text: text };
      ziel.textContent = text; feedKnopf(p);
    });
  }
  function feedKnopf(p) {
    var ziel = el("feed-pruefung");
    if (ziel.querySelector("button")) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "textknopf"; b.style.marginLeft = "6px"; b.textContent = "Neu prüfen";
    b.addEventListener("click", function () { delete feedGeprueft[p.slug]; delete feedFehler[p.slug]; feedPruefen(p, true); });
    ziel.appendChild(b);
  }
  function einstellungenLaden(nurAnwenden) {
    kalenderEinstRendern();
    el("karten-app").value = lesen("karten") || "auto";
    if (!nurAnwenden) el("karten-app").addEventListener("change", function (e) { schreiben("karten", e.target.value === "auto" ? null : e.target.value); if (aktuell && !el("detail").classList.contains("versteckt")) zeigePerson(aktuell, true); toast("Karten-App: " + e.target.options[e.target.selectedIndex].text, ""); einstellungenSync(); });
    var k = lesen("kompakt") === "1"; el("kompakt").checked = k; document.body.classList.toggle("kompakt", k);
    if (!nurAnwenden) el("kompakt").addEventListener("change", function (e) { schreiben("kompakt", e.target.checked ? "1" : null); document.body.classList.toggle("kompakt", e.target.checked); einstellungenSync(); });
    function schriftSetzen(stufe) {
      if (stufe === "normal" || !stufe) document.documentElement.removeAttribute("data-schrift"); else document.documentElement.setAttribute("data-schrift", stufe);
      Array.prototype.forEach.call(el("schrift").querySelectorAll("button"), function (b) { b.classList.toggle("aktiv", (b.getAttribute("data-stufe") === (stufe || "normal"))); });
      grossTextPruefen();
    }
    schriftSetzen(lesen("schrift"));
    if (!nurAnwenden) Array.prototype.forEach.call(el("schrift").querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () { var st = b.getAttribute("data-stufe"); schreiben("schrift", st === "normal" ? null : st); schriftSetzen(st); filterHoehe(); einstellungenSync(); });
    });
    function akzentSetzen(farbe) {
      if (!farbe || farbe === "logo") document.documentElement.removeAttribute("data-akzent"); else document.documentElement.setAttribute("data-akzent", farbe);
      Array.prototype.forEach.call(el("akzent").querySelectorAll("button"), function (b) { b.classList.toggle("aktiv", (b.getAttribute("data-akzent") === (farbe || "logo"))); });
    }
    akzentSetzen(lesen("akzent"));
    if (!nurAnwenden) Array.prototype.forEach.call(el("akzent").querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () { var f = b.getAttribute("data-akzent"); schreiben("akzent", f === "logo" ? null : f); akzentSetzen(f); einstellungenSync(); });
    });
    verkehrLaden(nurAnwenden);
    el("ziel").value = lesen("ziel") || "";
    startBausteineRendern(); extrasRendern();
    if (["tafel", "eis", "zeichen", "lampe", "tuer", "striche"].some(extraAn)) ladeExtras().catch(function () {});
    if (nurAnwenden) return;
    el("stand").style.cursor = "pointer"; el("stand").title = "Antippen: neu laden";
    el("abo").addEventListener("click", aboGeklickt);
  }

  // Eingeklappt: eine Zeile "Neu in der App - 4 Neuerungen". Aufgeklappt
  // stand die Liste ueber dem naechsten Spiel, bis man "Verstanden" fand.
  function zeigeNeu() {
    aufgabe("neu", neuZeile());
  }
  function neuZeile() {
    // Neulinge bekommen das Onboarding, nicht die Aenderungsliste
    // Fassung 342: Auf diesem Geraet noch nie geoeffnet - dann ist alles neu,
    // und die Liste stand neben "Erste Schritte" als zweite Aufgabe.
    if (!profil || !profil.slug || !lesen("neu-gesehen")) { schreiben("neu-gesehen", NEUIGKEITEN.version); return null; }
    if (lesen("neu-gesehen") === NEUIGKEITEN.version) return null;
    // Am Spieltag zaehlt das Spiel - "Neu in der App" kommt morgen wieder
    if (el("held")._heute || (aktuell && aktuell.slug !== profil.slug)) return null;
    var zeile = mitZeichen(statZeile("Neu in der App", String(NEUIGKEITEN.punkte.length)), "i-bell");
    var ul = document.createElement("ul"); ul.className = "neu-liste";
    NEUIGKEITEN.punkte.forEach(function (t) { var li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
    zeile._inhalt.appendChild(ul);
    var fuss = document.createElement("div"); fuss.className = "falt-fuss";
    if (NEUIGKEITEN.mehr) {
      var a = document.createElement("a"); a.className = "textknopf"; a.href = NEUIGKEITEN.mehr; a.textContent = "Alle Versionen ›";
      fuss.appendChild(a);
    }
    var weg = document.createElement("button"); weg.type = "button"; weg.className = "textknopf"; weg.textContent = "Verstanden";
    weg.addEventListener("click", function () { schreiben("neu-gesehen", NEUIGKEITEN.version); aufgabe("neu", null); });
    fuss.appendChild(weg); zeile._inhalt.appendChild(fuss);
    return zeile;
  }

  var letzterStand = null;
  // Zwei Quellen, eine Antwort. navigator.onLine meldet, ob ueberhaupt
  // eine Verbindung besteht; der Service Worker meldet, ob der Server
  // tatsaechlich antwortet. Gemessen mit abgeschaltetem Server bei
  // aktivem WLAN: onLine sagte "ja", waehrend die App vollstaendig aus
  // dem Zwischenspeicher lief - und nichts davon stand auf dem Schirm.
  var netzErreichbar = true;
  function netzDa() { return navigator.onLine && netzErreichbar; }
  function netzStand(da) {
    if (netzErreichbar === da) return;
    netzErreichbar = da;
    netzAnzeigen();
  }
  function netzAnzeigen() {
    var s = el("stand");
    // Kein eigener Kasten mehr - er schob die Seite nach unten. Die Pille
    // sagt es grau, ein Tipp darauf erklaert, was geht.
    el("offline").classList.add("versteckt");
    if (!netzDa()) {
      s.className = "stand alt offline"; s.textContent = "Offline · Stand " + (letzterStand || "?");
      s.title = "Antippen: was ohne Verbindung geht";
      var q = 0; try { q = Object.keys(JSON.parse(localStorage.getItem("mg_queue") || "{}")).length; } catch (e) {}
      var geht = funktionsText([[null, "Spielplan"], [null, "Spielseiten"], [null, "Kalender"],
        ["abrechnung", "Abrechnung"], ["notizen", "Spielmappe"], ["regeln", "Regeln"]], "und");
      var netz = funktionsText([["push", "Push"], ["wetter", "Wetter"], ["tausch", "Tausch"],
        ["hallen", "Karte"], ["mitfahren", "Zusammen fahren"]], "und");
      el("offline-text").textContent = "Ohne Verbindung, Stand von " + (letzterStand || "?") + ". Geht: " + geht + " (gespeicherter Stand)."
        + (netz ? " Braucht Netz: " + netz + "." : "")
        + (q ? " " + q + (q === 1 ? " Änderung wartet" : " Änderungen warten") + " aufs Nachreichen." : "");
    }
    else if (daten) standAnzeigen(daten, letzterLauf);
  }
  window.addEventListener("online", function () { netzErreichbar = true; netzAnzeigen(); });
  window.addEventListener("offline", netzAnzeigen);
  // Der Service Worker sagt, ob der Server wirklich antwortet - siehe
  // netzMelden() in sw.js.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", function (ev) {
      if (!ev.data || ev.data.art !== "netz") return;
      netzStand(ev.data.erreichbar);
    });
    // Fassung 347: ein Push kam an, waehrend die App offen ist - die
    // Glocke zaehlt nach. Der Server schreibt den Verlauf erst nach dem
    // Versand, daher kurz warten.
    navigator.serviceWorker.addEventListener("message", function (ev) {
      if (!ev.data || ev.data.art !== "push") return;
      glockeHolen(); setTimeout(glockeHolen, 8000);
      // Fassung 348: kurz schwingen, damit man es merkt
      var gl = el("glocke");
      if (gl) { gl.classList.remove("schwingt"); void gl.offsetWidth; gl.classList.add("schwingt"); setTimeout(function () { gl.classList.remove("schwingt"); }, 2000); }
    });
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) glockeHolen(); });

  // Karten-App: Android-Handys haben selten Apple Karten
  function kartenApp() {
    var w = lesen("karten") || "auto";
    if (w !== "auto") return w;
    return /Android/i.test(navigator.userAgent) ? "google" : "apple";
  }
  function kartenLink(ort) {
    return kartenApp() === "google"
      ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(ort)
      : "https://maps.apple.com/?daddr=" + encodeURIComponent(ort);
  }
  function kopierKnopf(text, was) {
    var b = document.createElement("button"); b.type = "button"; b.className = "textknopf kopier knopf-zeichen";
    b.appendChild(ikone("i-kopieren"));
    b.title = (was || "Adresse") + " kopieren";
    b.setAttribute("aria-label", b.title);
    b.addEventListener("click", function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast((was || "Adresse") + " kopiert ✓", "gut"); }, function () { kopierBlatt("Kopieren", text); });
      else kopierBlatt("Kopieren", text);
    });
    return b;
  }
  function hallenSlug(name) { return ohneZeichen(name).replace(/\s+/g, "-"); }
  function halleVonSlug(slug) {
    var namen = Object.keys(daten.hallen || {}).concat(Object.keys(daten.adressen || {}));
    (daten.spiele || []).forEach(function (sp) { if (sp.halle && namen.indexOf(sp.halle) < 0) namen.push(sp.halle); });
    return namen.filter(function (n) { return hallenSlug(n) === slug; })[0] || null;
  }

  function heuteSchluessel(s) { return new Date(s.beginn).toDateString(); }

  // Wischen auf einer Spielkarte: nach rechts Route, nach links Abrechnen (eigenes,
  // vergangenes Spiel) bzw. Spielseite. Kurze Vibration, wenn ausgeloest.
  function wischAktionen(karteEl, s) {
    if (!("ontouchstart" in window)) return;
    var meins = !!(profil && profil.slug && ((s.besetzung || []).some(function (b) { return b.slug === profil.slug; }) || s.rolle));
    var linksAktion = s.ort ? { text: "Route", icon: "i-route", tu: function () { window.open(kartenLink(s.ort), "_blank", "noopener"); } } : null;
    var rechtsAktion = meins && funktion("abrechnung") ? { text: s.vergangen ? "Abrechnen" : "Rechnung", icon: "i-euro", tu: function () { location.hash = (s.vergangen ? "abrechnen/" : "rechnung/") + encodeURIComponent(kennungVon(s)); } }
                     : meins && funktion("notizen") ? { text: "Notiz", icon: "i-note", tu: function () { location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); } }
                     : { text: "Details", icon: "i-list", tu: function () { location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); } };
    var l = document.createElement("div"); l.className = "wisch links"; if (linksAktion) { l.appendChild(ikone(linksAktion.icon)); l.appendChild(document.createTextNode(linksAktion.text)); }
    var r = document.createElement("div"); r.className = "wisch rechts"; r.appendChild(ikone(rechtsAktion.icon)); r.appendChild(document.createTextNode(rechtsAktion.text));
    karteEl.insertBefore(l, karteEl.firstChild); karteEl.insertBefore(r, karteEl.firstChild);
    var x0 = null, y0 = null, dx = 0, aktiv = false;
    karteEl.addEventListener("touchstart", function (ev) { if (ev.touches.length !== 1) return; x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; dx = 0; aktiv = false; karteEl._gewischt = false; }, { passive: true });
    karteEl.addEventListener("touchmove", function (ev) {
      if (x0 === null) return;
      var nx = ev.touches[0].clientX - x0, ny = ev.touches[0].clientY - y0;
      if (!aktiv) { if (Math.abs(ny) > 12 && Math.abs(ny) > Math.abs(nx)) { x0 = null; return; } if (Math.abs(nx) < 14) return; aktiv = true; karteEl.classList.add("wischt"); }
      dx = Math.max(-110, Math.min(110, nx)); if (dx > 0 && !linksAktion) dx = 0;
      karteEl.style.transform = "translateX(" + dx + "px)";
      l.style.opacity = dx > 30 ? Math.min(1, (dx - 30) / 40) : 0; r.style.opacity = dx < -30 ? Math.min(1, (-dx - 30) / 40) : 0;
    }, { passive: true });
    function ende() {
      if (x0 === null) return;
      var ausloesen = Math.abs(dx) >= 80 ? (dx > 0 ? linksAktion : rechtsAktion) : null;
      karteEl.classList.remove("wischt"); karteEl.style.transform = ""; l.style.opacity = 0; r.style.opacity = 0;
      if (aktiv) { karteEl._gewischt = true; setTimeout(function () { karteEl._gewischt = false; }, 400); }
      x0 = null;
      if (ausloesen) { if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} } setTimeout(ausloesen.tu, 120); }
    }
    karteEl.addEventListener("touchend", ende, { passive: true });
    karteEl.addEventListener("touchcancel", ende, { passive: true });
  }

  // Feste Farbe je Ligagruppe, damit U13 / RL / Frauen auf einen Blick unterscheidbar sind
  // Vierzehn Toene, so verteilt, dass Nachbarn im Plan sich klar
  // unterscheiden. Bis Fassung 312 hingen die Toene an Kuerzeln (LL, BL,
  // RL) - die echten Namen beginnen aber mit "Landesliga", "Oberliga",
  // "Senioren". Die fielen auf einen errechneten Ton, und Landesliga und
  // Oberliga waren beide rosa. Die Junioren liegen bewusst nicht der
  // Reihe nach auf dem Farbkreis: U15 und U17 stehen oft nebeneinander.
  var LIGA_FARBEN = { DNL: 0, U17: 25, U13: 48, DEB: 95, U11: 130, U9: 160, U7: 185, BL: 200, U15: 220,
                      RL: 248, U20: 272, OL: 295, Frauen: 320, LL: 343 };
  var LIGA_WORTE = { SENIOREN: "RL", REGIONALLIGA: "RL", RLW: "RL", LANDESLIGA: "LL", BEZIRKSLIGA: "BL", BZL: "BL",
                     OBERLIGA: "OL", DA: "Frauen", DAMEN: "Frauen" };
  var LIGA_REIHE = [0, 25, 48, 95, 130, 160, 185, 200, 220, 248, 272, 295, 320, 343];
  function ligaTon(liga) {
    var g = ligaGruppe(liga), k = LIGA_WORTE[g] || g;
    if (LIGA_FARBEN[k] !== undefined) return LIGA_FARBEN[k];
    // Unbekannt: einer der vierzehn Toene, nicht irgendein Grad dazwischen
    var x = 0; for (var i = 0; i < g.length; i++) x = (x * 31 + g.charCodeAt(i)) % 9973;
    return LIGA_REIHE[x % LIGA_REIHE.length];
  }
  function ligaFarbe(liga) {
    var hue = ligaTon(liga);
    var dunkel = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    // Dunkel kraeftiger als bis Fassung 310 - die Pillen wirkten dort
    // ausgewaschen. Kontrast fg/bg bleibt ueber 7:1.
    return dunkel ? { bg: "hsl(" + hue + ", 55%, 20%)", fg: "hsl(" + hue + ", 90%, 76%)", punkt: "hsl(" + hue + ", 80%, 58%)" }
                  : { bg: "hsl(" + hue + ", 85%, 91%)", fg: "hsl(" + hue + ", 75%, 27%)", punkt: "hsl(" + hue + ", 72%, 46%)" };
  }
  // Fassung 339: In der Kopfzeile einer Spielkarte teilen sich Datum,
  // Uhrzeit, Teilen-Knopf und Liga 311 px - lange Namen standen dort als
  // "DNL Divisio…". Gekuerzt wird nur, was eindeutig bleibt; die
  // Kuerzel von esrw.de ("U15 RLA", "Senioren RLW") bleiben wie sie sind.
  function ligaKurz(liga) {
    var t = String(liga || "").trim();
    if (t.length <= 12) return t;
    t = t.replace(/\bDivision\s*/i, "Div. ").replace(/\s*\bGr(?:uppe|\.)\s*/i, " ")
      .replace(/\bSenioren\b/, "Sen.").replace(/\s{2,}/g, " ").trim();
    // Version 1.01: so kuerzt esrw.de selbst ("U15 RLA", "Senioren RLW").
    // Ungekuerzt endete "U15 Regionalliga" in der Plankarte mit "...".
    if (t.length > 12) t = t.replace(/Regionalliga/, "RL").replace(/Bundesliga/, "BL").replace(/Landesliga/, "LL").replace(/Bezirksliga/, "BZL");
    return t;
  }
  function ligaPille(liga) {
    var l = document.createElement("span"); l.className = "liga"; l.textContent = ligaKurz(liga);
    // Fassung 342: der volle Name immer im title - auch der ungekuerzte
    // kann in der Kopfzeile mit "..." enden, wenn der Platz nicht reicht
    l.title = liga;
    if (ligaKurz(liga) !== liga) l.setAttribute("aria-label", liga);
    var f = ligaFarbe(liga); l.style.background = f.bg; l.style.color = f.fg; l.setAttribute("data-farbe", "1");
    return l;
  }

  function spielText(s) {
    var d = new Date(s.beginn);
    return datumKurz(d) + " " + uhr(d) + " Uhr, " + (s.liga ? s.liga + ": " : "") + s.paarung +
      "\nTreffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr" + (s.halle ? ", " + s.halle : "") +
      (s.ort ? "\n" + s.ort + "\nRoute: " + kartenLink(s.ort) : "");
  }
  function teilenKnopf(s) {
    var b = document.createElement("button"); b.type = "button"; b.className = "textknopf teilen-knopf";
    b.appendChild(ikone("i-teilen"));
    b.title = navigator.share ? "Spiel teilen" : "Spiel kopieren";
    b.setAttribute("aria-label", b.title);
    b.addEventListener("click", function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var text = spielText(s);
      if (navigator.share) navigator.share({ text: text }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Spiel kopiert ✓", "gut"); }, function () { kopierBlatt("Spiel", text); });
      else kopierBlatt("Spiel", text);
    });
    return b;
  }

  // Fehler sichtbar machen, statt still zu scheitern
  var letzterFehler = null;
  function fehlerZeigen(text) {
    letzterFehler = { zeit: new Date().toISOString(), text: text };
    var t = el("toast");
    // Fassung 343: Angemeldet fuehrt der Tipp gleich zu "Problem melden",
    // der Fehlertext steht schon im Feld; Seite, Fassung und Geraet haengt
    // das Formular selbst an. Ohne Konto bleibt es beim Kopieren.
    var melden = sitzungVorhanden();
    // Der Dateiname steht im Bericht; hier riss er mitten im Wort ab
    // ("... (mitglieder.js?v=3 · antippen")
    var kurz = text.replace(/\s*\([^()\s]*\.js[^()]*\)\s*$/, "");
    toast("Fehler: " + (kurz.length > 90 ? kurz.slice(0, 89).trim() + "…" : kurz) + (melden ? " · antippen zum Melden" : " · antippen zum Kopieren"), "warn");
    t.onclick = function () {
      if (melden) {
        t.onclick = null; toastZu(t);
        try { sessionStorage.setItem("melden-vorlage", "Fehlermeldung der App: " + text.slice(0, 500) + "\n\nDas habe ich gerade gemacht: "); } catch (e) {}
        location.hash = "mitglieder/melden";
        return;
      }
      var voll = diagnoseText() + "\n\nFehler:\n" + text;
      if (navigator.clipboard) navigator.clipboard.writeText(voll).then(function () { toast("Fehlerbericht kopiert ✓", "gut"); }, function () { kopierBlatt("Fehlerbericht", voll); });
      else kopierBlatt("Fehlerbericht", voll);
      t.onclick = null;
    };
  }
  // Ein abgebrochener Abruf (Funkloch, Tab im Hintergrund, Wechsel ins WLAN)
  // ist kein Fehler zum Melden - dafuer gibt es den Offline-Streifen.
  function netzproblem(text) {
    return !navigator.onLine || /Failed to fetch|Load failed|NetworkError|network error|aborted|The operation was aborted/i.test(text || "");
  }
  // Fassung 343: Brave auf dem iPhone zeigte gleich beim Oeffnen "Fehler:
  // Script error." - so meldet der Browser einen Fehler in einem fremden
  // Skript (eigene Einschuebe des Browsers, Erweiterungen, CDN), ohne
  // Inhalt. Mit der App hat er nichts zu tun; der Fehlerbericht liess
  // ihn schon seit 323 weg (FEHLER_LEISE), der Toast nicht.
  function fremderFehler(e) {
    if (!e || (e.target && e.target !== window)) return true;
    if (FEHLER_LEISE.test(String(e.message || "").trim())) return true;
    return !!e.filename && !/esrw\.app|localhost|127\.0\.0\.1/.test(e.filename);
  }
  window.addEventListener("error", function (e) {
    var t = (e.message || "unbekannt") + (e.filename ? " (" + e.filename.split("/").pop() + ":" + e.lineno + ")" : "");
    if (netzproblem(e.message) || fremderFehler(e)) return;
    fehlerZeigen(t);
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e.reason, t = r && r.message ? r.message : String(r);
    if (netzproblem(t)) return;
    fehlerZeigen(t);
  });

  function initialen(name) {
    var t = String(name || "").split(",");
    var nach = (t[0] || "").trim(), vor = (t[1] || "").trim();
    return ((vor[0] || "") + (nach[0] || "")).toUpperCase() || "?";
  }
  // Weiss auf hsl(h, 45%, 42%) traegt nicht ueber alle Farbtoene: bei
  // gleicher HSL-Helligkeit ist Gelb weit heller als Blau. Nachgerechnet
  // verfehlten 166 von 360 Farbtoenen die geforderten 4,5:1, Oliv lag
  // bei 2,94 - die Initialen standen dann kaum lesbar auf dem Kreis.
  // Einheitlich abzusenken wuerde auch Blau und Violett verdunkeln, die
  // schon bei 7 liegen; die Farbvielfalt ist aber das, woran man die
  // Kollegen auseinanderhaelt. Also je Farbton nur so weit wie noetig -
  // 194 von 360 bleiben dadurch unveraendert.
  function hslLeuchtdichte(h, s, l) {
    h /= 360; s /= 100; l /= 100;
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function teil(t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var c = [teil(h + 1 / 3), teil(h), teil(h - 1 / 3)].map(function (v) {
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function farbeFuer(text) {
    text = String(text == null ? "" : text);
    var hsum = 0; for (var i = 0; i < text.length; i++) hsum = (hsum * 31 + text.charCodeAt(i)) % 360;
    var l = 42;
    while (l > 22 && 1.05 / (hslLeuchtdichte(hsum, 45, l) + 0.05) < 4.5) l--;
    return "hsl(" + hsum + ", 45%, " + l + "%)";
  }

  function zuletztLesen() { try { return JSON.parse(lesen("zuletzt") || "[]"); } catch (e) { return []; } }
  function zuletztMerken(slug) {
    if (profil && profil.slug === slug) return;
    var l = zuletztLesen().filter(function (x) { return x !== slug; });
    l.unshift(slug); schreiben("zuletzt", JSON.stringify(l.slice(0, 5)));
  }

  // --------------------------------------------------------- Namensliste

  function suchVerlaufRendern() {
    var box = el("such-verlauf"); if (!box) return;
    box.innerHTML = ""; box.classList.add("versteckt");
    if (!suchModus) return;
    var l = []; try { l = JSON.parse(lesen("suchverlauf") || "[]"); } catch (e) {}
    if (!l.length) return;
    l.forEach(function (q) {
      var c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = q;
      c.addEventListener("click", function () { el("suche").value = q; zeigeListe(q); });
      box.appendChild(c);
    });
    var weg = document.createElement("button"); weg.type = "button"; weg.className = "textknopf"; weg.textContent = "leeren";
    weg.addEventListener("click", function () { schreiben("suchverlauf", null); suchVerlaufRendern(); });
    box.appendChild(weg);
    box.classList.remove("versteckt");
  }
  function suchVerlaufMerken(q) {
    q = (q || "").trim(); if (q.length < 3 || !suchModus) return;
    var l = []; try { l = JSON.parse(lesen("suchverlauf") || "[]"); } catch (e) {}
    l = [q].concat(l.filter(function (x) { return x !== q; })).slice(0, 8);
    schreiben("suchverlauf", JSON.stringify(l)); suchVerlaufRendern();
  }
  function suchEintrag(liste, titel, unter, aktion) {
    var li = document.createElement("li"); var b = document.createElement("button"); b.type = "button";
    var t = document.createElement("span"); t.textContent = titel; if (unter) { var sm = document.createElement("small"); sm.textContent = unter; t.appendChild(sm); }
    b.appendChild(t);
    b.addEventListener("click", function (e) {
      var vor = location.hash, merken = suchModus;
      aktion(e);
      // Der Plan-Filter eines Vereins wird erst nach 100 ms gesetzt
      if (merken) setTimeout(function () { suchZielMerken(titel, unter, vor); }, 200);
    });
    li.appendChild(b); liste.appendChild(li); return li;
  }
  // Fassung 338: Der Verlauf oben merkt den getippten Text - wer aber
  // jede Woche dieselbe Halle nachschlaegt, will das Ziel, nicht noch
  // einmal die Trefferliste. Gemerkt wird, wohin der Tipp gefuehrt hat
  // (Hash, beim Plan auch der Filter); Seiten ausserhalb der App nicht.
  function suchZieleLesen() { try { return JSON.parse(lesen("suchziele") || "[]") || []; } catch (e) { return []; } }
  function suchZielMerken(titel, unter, vor) {
    var h = location.hash.replace(/^#/, "");
    if (!h || h === "suche" || "#" + h === vor) return;
    var pf = h === "plan" && el("plan-filter") ? el("plan-filter").value : "";
    var l = suchZieleLesen().filter(function (z) { return !(z.h === h && (z.pf || "") === pf); });
    l.unshift({ t: titel, u: unter || "", h: h, pf: pf });
    schreiben("suchziele", JSON.stringify(l.slice(0, 6)));
  }
  function suchZieleZeigen(liste) {
    var l = suchZieleLesen();
    if (!l.length) return 0;
    suchGruppe(liste, "Zuletzt geöffnet");
    l.forEach(function (z) {
      suchEintrag(liste, z.t, z.u, function () {
        location.hash = z.h;
        if (z.pf) setTimeout(function () { var i = el("plan-filter"); if (!i) return; i.value = z.pf; i.dispatchEvent(new Event("input", { bubbles: true })); }, 100);
      });
    });
    return l.length;
  }
  function suchGruppe(liste, name) { var li = document.createElement("li"); li.className = "gruppe"; li.textContent = name; liste.appendChild(li); }
  // Was die Suche findet, getrennt vom Anzeigen.
  //
  // Jede dieser Funktionen nimmt den schon durch ohneZeichen()
  // gegangenen Suchtext und liefert Daten; Zeilen daraus macht
  // zeigeListe(). Dass die Suche etwas nicht findet, faellt sonst
  // niemandem auf - man haelt es fuer nicht vorhanden.
  //
  // Verglichen wird gegen suchtextVon(), nicht gegen ohneZeichen():
  // das haelt beide Schreibungen bereit ("lowen arena loewen arena"),
  // damit "Loewen" dieselbe Halle trifft wie "Löwen". Vorher stand
  // hier ohneZeichen(), und wer den Umlaut ausschrieb, fand nichts -
  // waehrend der Filter im Spielplan es die ganze Zeit richtig
  // machte.
  function suchHallen(f) {
    return Object.keys(daten.hallen || {}).concat(Object.keys(daten.adressen || {}))
      .filter(function (n, i, a) { return a.indexOf(n) === i; })
      .filter(function (n) { return suchtextVon(n + " " + ((daten.adressen || {})[n] || "")).indexOf(f) >= 0; })
      .slice(0, 6);
  }
  // Vereine stehen nirgends als Liste - sie werden aus den Paarungen
  // gelesen. Gezaehlt wird, was noch kommt; wer nur vergangene Spiele
  // hat, steht trotzdem da, aber hinten.
  function suchVereine(f) {
    var zaehler = {};
    (daten.spiele || []).forEach(function (s) {
      (s.paarung || "").split(/\s[–-]\s/).forEach(function (v) {
        v = v.trim();
        if (v && suchtextVon(v).indexOf(f) >= 0) zaehler[v] = (zaehler[v] || 0) + (s.vergangen ? 0 : 1);
      });
    });
    var namen = Object.keys(zaehler).sort(function (a, b) { return zaehler[b] - zaehler[a]; });
    if (namen.some(function (v) { return zaehler[v] > 0; })) {
      namen = namen.filter(function (v) { return zaehler[v] > 0; });
    }
    return namen.slice(0, 6).map(function (v) { return { name: v, kommende: zaehler[v] }; });
  }
  function suchSpiele(f) {
    return (daten.spiele || []).filter(function (s) {
      return !s.vergangen && suchtextVon((s.liga || "") + " " + s.paarung + " " + (s.halle || "") + " " + spielNr(kennungVon(s))).indexOf(f) >= 0;
    }).slice(0, 8);
  }
  function suchSeiten(f, eintraege) {
    return (eintraege || []).filter(function (e) {
      return suchtextVon(e[2] + " " + (e[3] || "")).indexOf(f) >= 0;
    }).slice(0, 5);
  }
  function zeigeListe(filter) {
    var liste = el("namen"), treffer = 0;
    liste.innerHTML = "";
    var f = ohneZeichen(filter);
    var lauf = liste._lauf = {};
    if (suchModus && !f && suchZieleZeigen(liste)) suchGruppe(liste, "Kollegen");
    if (suchModus && f.length >= 2) {
      // Hallen
      var hallen = !funktion("hallen") ? [] : suchHallen(f);
      if (hallen.length) { suchGruppe(liste, "Hallen"); treffer += hallen.length; }
      hallen.forEach(function (n) { suchEintrag(liste, n, (daten.adressen || {})[n] || "", function () { location.hash = "halle/" + hallenSlug(n); }); });
      // Vereine (aus den Paarungen)
      var vl = suchVereine(f);
      if (vl.length) { suchGruppe(liste, "Vereine"); treffer += vl.length; }
      vl.forEach(function (x) { suchEintrag(liste, x.name, x.kommende ? x.kommende + (x.kommende === 1 ? " Spiel im Plan" : " Spiele im Plan") : "keine kommenden Spiele", function () {
        location.hash = "plan"; setTimeout(function () { el("plan-filter").value = x.name; el("plan-filter").dispatchEvent(new Event("input", { bubbles: true })); }, 100);
      }); });
      // Spiele
      var spiele = suchSpiele(f);
      if (spiele.length) { suchGruppe(liste, "Spiele"); treffer += spiele.length; }
      spiele.forEach(function (s) { var d = new Date(s.beginn); suchEintrag(liste, datumKurz(d) + " " + uhr(d) + " · " + (s.liga ? s.liga + ": " : "") + s.paarung, (s.halle || "") + (s.besetzung && s.besetzung.length ? " · " + s.besetzung.map(function (b) { return b.name.split(",")[0]; }).join(", ") : " · unbesetzt"), function () { location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); }); });
      // Seiten der App. Die Liste steht unter "Mehr"; ist sie noch nicht
      // aufgebaut worden, hilft ein Blick darauf - deshalb einmal bauen.
      if (!mehrEintraege.length && el("mehr")) { var offen = !el("mehr").classList.contains("versteckt"); zeigeMehr(); if (!offen) el("mehr").classList.add("versteckt"); }
      var seiten = suchSeiten(f, mehrEintraege);
      if (seiten.length) { suchGruppe(liste, "Seiten"); treffer += seiten.length; }
      seiten.forEach(function (e) { suchEintrag(liste, e[2], e[3] || "", function () {
        if (/^https?:/.test(e[0])) { window.open(e[0], "_blank", "noopener"); return; }
        if (e[0].charAt(0) !== "#") { location.href = e[0]; return; }
        location.hash = e[0].replace(/^#/, "");
      }); });

      // Eigene Notizen (Login)
      if (sitzungVorhanden() && funktion("notizen")) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.notizenFuerSuche() : null; })
        .then(function (n) {
          if (!n || liste._lauf !== lauf) return;
          var nl = n.filter(function (x) { return ohneZeichen((x.text || "") + " " + (x.paarung || "")).indexOf(f) >= 0; }).slice(0, 5);
          if (!nl.length) return;
          suchGruppe(liste, "Spielmappe"); el("nichts").classList.add("versteckt");
          nl.forEach(function (x) {
            var kurz = (x.text || "").length > 68 ? x.text.slice(0, 68).replace(/\s\S*$/, "") + " \u2026" : (x.text || "");
            suchEintrag(liste, x.paarung || "Notiz", kurz, function () { location.hash = "mitglieder/notizen" + (x.kennung ? "/" + encodeURIComponent(x.kennung) : ""); });
          });
        }).catch(function () {});

      // Termine (Login)
      if (sitzungVorhanden() && funktion("info")) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.termine() : null; })
        .then(function (t) {
          if (!t || liste._lauf !== lauf) return;
          var tl = t.filter(function (x) { return ohneZeichen(x.titel + " " + (x.text || "")).indexOf(f) >= 0; }).slice(0, 5);
          if (!tl.length) return;
          suchGruppe(liste, "Termine"); el("nichts").classList.add("versteckt");
          tl.forEach(function (x) { suchEintrag(liste, x.titel, x.termin.split("-").reverse().join("."), function () { location.hash = "mitglieder/info"; }); });
        }).catch(function () {});
      // Strafen und Bestimmungen liegen als Datei in der App, also auch offline
      // Strafen, Spielzeiten und Bestimmungen fuehren alle auf die
      // Regelseite - ist die aus, braucht sie auch niemand zu finden.
      var nachladen = [];
      if (!regelnDaten) nachladen.push(hole("strafen.json").then(function (d) { regelnDaten = d; }).catch(function () {}));
      if (!bestimmungenDaten) nachladen.push(hole("bestimmungen.json").then(function (d) { bestimmungenDaten = d; }).catch(function () {}));
      if (!zeitenDaten) nachladen.push(zeitenLaden().then(function (d) { zeitenDaten = d; }).catch(function () {}));
      if (!staerkenDaten) nachladen.push(staerkenLaden().then(function (d) { staerkenDaten = d; }).catch(function () {}));
      if (funktion("regeln")) Promise.all(nachladen).then(function () {
        if (liste._lauf !== lauf) return;
        var st = ((regelnDaten && regelnDaten.strafen) || []).filter(function (r) {
          return ohneZeichen(r.name + " " + (r.info || "")).indexOf(f) >= 0;
        }).slice(0, 6);
        if (st.length) {
          suchGruppe(liste, "Strafen"); el("nichts").classList.add("versteckt");
          st.forEach(function (r) {
            suchEintrag(liste, r.name, r.codes.join(" \u00b7 ") || "ohne eigene Strafart", function () {
              regelnOeffnen("strafen", r.name);
            });
          });
        }
        var bs = [];
        ((bestimmungenDaten && bestimmungenDaten.bereiche) || []).forEach(function (b) {
          (b.punkte || []).forEach(function (pt) {
            if (bs.length < 5 && ohneZeichen(pt.text + " " + (pt.quelle || "")).indexOf(f) >= 0) bs.push({ b: b, p: pt });
          });
        });
        var zt = ((zeitenDaten && zeitenDaten.ligen) || []).filter(function (l) {
          return ohneZeichen(l.liga + " " + (l.gruppe || "") + " " + (l.spielzeit || "")).indexOf(f) >= 0;
        }).slice(0, 5);
        if (zt.length) {
          suchGruppe(liste, "Spielzeiten"); el("nichts").classList.add("versteckt");
          zt.forEach(function (l) {
            suchEintrag(liste, l.liga, [l.spielzeit, l.verlaengerung].filter(Boolean).join(" \u00b7 ") || "Angaben fehlen noch", function () {
              regelnOeffnen("zeiten", l.liga);
            });
          });
        }
        var st2 = ((staerkenDaten && staerkenDaten.staerken) || []).filter(function (l) {
          return ohneZeichen(l.liga + " " + (l.gruppe || "") + " " + (l.feldspieler || "")).indexOf(f) >= 0;
        }).slice(0, 5);
        if (st2.length) {
          suchGruppe(liste, "Antrittsstärke"); el("nichts").classList.add("versteckt");
          st2.forEach(function (l) {
            suchEintrag(liste, l.liga + " (" + (l.saison || "") + ")", [l.feldspieler, l.torwart ? l.torwart + " Torhüter" : ""].filter(Boolean).join(" · ") || "Angaben fehlen noch", function () {
              regelnOeffnen("staerken", l.liga);
            });
          });
        }
        if (bs.length) {
          suchGruppe(liste, "Bestimmungen"); el("nichts").classList.add("versteckt");
          bs.forEach(function (x) {
            var kurz = x.p.text.length > 68 ? x.p.text.slice(0, 68).replace(/\s\S*$/, "") + " \u2026" : x.p.text;
            suchEintrag(liste, kurz, x.b.titel + " \u00b7 " + x.p.quelle, function () {
              regelnOeffnen("bestimmungen", filter);
            });
          });
        }
      });
      suchGruppe(liste, "Kollegen");
    }
    var personenTreffer = 0;
    // Die Liste waechst ueber die Saison auf alle Kollegen - wer gerade
    // nichts hat, steht deshalb unten unter einer eigenen Ueberschrift.
    var passend = daten.personen.filter(function (p) {
      var suchtext = suchtextVon(p.name + " " + (p.varianten || []).join(" "));
      if (!f) return true;
      if (suchtext.indexOf(f) >= 0) return true;
      return suchtext.split(" ").some(function (t) { return t.indexOf(f) === 0; });
    });
    var aktiv = passend.filter(function (p) { return p.spiele.some(function (s) { return !s.vergangen; }); });
    var ruht = passend.filter(function (p) { return aktiv.indexOf(p) < 0; });
    var ueberschrift = !suchModus && aktiv.length && ruht.length;
    aktiv.concat(ruht).forEach(function (p, nr) {
      if (ueberschrift && nr === aktiv.length) suchGruppe(liste, "Ohne aktuelles Spiel");
      treffer++; personenTreffer++;
      if (suchModus && f.length >= 2 && personenTreffer > 8) return;
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      var name = document.createElement("span");
      name.textContent = p.name;
      var n = p.spiele.filter(function (s) { return !s.vergangen; }).length;
      var anzahl = document.createElement("span");
      anzahl.className = "anzahl" + (n ? "" : " ruhig");
      // Wer gerade nichts hat, bleibt in der Liste - dann sagt die Zeile,
      // wann er zuletzt gepfiffen hat, statt nur eine nackte Null. Seit
      // Fassung 322 nur noch bei sich selbst, beim Betreiber und beim
      // Obmann: das Datum stammt aus der Statistik des Kollegen.
      var zuletzt = !n && (istEigen(p.slug) || fremdeErlaubt) && p.statistik && p.statistik.letzte;
      anzahl.textContent = n ? n + (n === 1 ? " Spiel" : " Spiele")
        : zuletzt ? "zuletzt " + zuletzt.split("-").reverse().join(".") : "kein Spiel";
      b.appendChild(name); b.appendChild(anzahl);
      b.addEventListener("click", function () {
        // Wer schon ein Profil hat, will einen Kollegen ansehen, nicht
        // zu ihm werden. Das Uebernehmen steht auf dessen Seite als
        // eigener Knopf. Nur beim ersten Mal ("Wer bist du?") und beim
        // ausdruecklichen Wechseln setzt ein Tipp das Profil.
        if (suchModus || (!wechselModus && profil && profil.slug && personMit(profil.slug))) location.hash = p.slug;
        else profilSetzen(p);
      });
      li.appendChild(b);
      liste.appendChild(li);
    });
    if (suchModus && f.length >= 2 && !personenTreffer) { var letzte = liste.lastChild; if (letzte && letzte.classList.contains("gruppe")) letzte.remove(); }
    el("nichts").classList.toggle("versteckt", treffer > 0);
  }

  function profilSetzen(p) {
    var vorher = profil && profil.slug;
    profil = profil || {};
    if (profil.slug !== p.slug) profil = { slug: p.slug, gesehen: {}, begonnen: false };
    profil.slug = p.slug; profil.name = p.name;
    profilSchreiben();
    if (vorher !== p.slug) schreiben("person", null);
    location.hash = p.slug;
    zeigePerson(p);
  }

  // -------------------------------------------------- Benachrichtigungen

  var GESEHEN_VERSION = 2;
  function schluesselVon(s) { return s.beginn + "|" + s.paarung + "|" + (s.aenderung || ""); }
  function badgeSetzen(n) {
    try { if (n > 0 && navigator.setAppBadge) navigator.setAppBadge(n); else if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) {}
  }
  function alsApp() { return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
  function meldeLage() {
    if (!("Notification" in window)) return alsApp() ? "geht-nicht" : "erst-installieren";
    if (Notification.permission === "granted") return "an";
    if (Notification.permission === "denied") return "abgelehnt";
    return "fragen";
  }
  function zeigeMeldeKarte() {
    var karte = el("melde"), status = el("melde-status"), text = el("melde-text"), knopf = el("melde-knopf");
    karte.classList.remove("versteckt"); knopf.classList.add("versteckt");
    var lage = meldeLage();
    var altSchritte = el("melde-schritte"); if (altSchritte) altSchritte.remove();
    status.className = "status " + (lage === "an" ? "an" : "aus");
    if (lage === "an") {
      status.textContent = "an";
      text.textContent = "Beim Öffnen der App bekommst du eine Mitteilung, wenn eine Einteilung dazugekommen ist oder sich geändert hat."
        + (funktion("push") ? " Echtes Push auch bei geschlossener App: Mehr → Konto → Push." : "");
    } else if (lage === "fragen") {
      status.textContent = "aus";
      text.textContent = "Die App meldet sich dann, wenn eine Einteilung dazukommt oder sich ändert.";
      knopf.textContent = "Benachrichtigungen einschalten"; knopf.classList.remove("versteckt");
    } else if (lage === "abgelehnt") {
      status.textContent = "abgelehnt";
      text.textContent = "Du hast Mitteilungen abgelehnt. So erlaubst du sie wieder:";
      if (window.Mitglieder && window.Mitglieder.mitteilungenSchritte) {
        var ol = window.Mitglieder.mitteilungenSchritte(); ol.id = "melde-schritte";
        text.parentNode.insertBefore(ol, text.nextSibling);
      }
    } else if (lage === "erst-installieren") {
      status.textContent = "aus";
      text.textContent = "Dafür muss die App auf dem Bildschirm liegen: " + appAblegen() + ".";
    } else {
      status.textContent = "nicht möglich";
      text.textContent = "Dieser Browser kennt keine Mitteilungen. Der Kalender funktioniert trotzdem.";
    }
  }
  function meldeAnfragen() {
    if (!("Notification" in window)) return;
    Notification.requestPermission().then(function () { zeigeMeldeKarte(); if (Notification.permission === "granted") pruefeNeue(aktuell, true); });
  }
  function melden(titel, rumpf) {
    if (!("Notification" in window) || Notification.permission !== "granted" || !navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(function (reg) {
      reg.showNotification(titel, { body: rumpf, icon: "icon-192.png", badge: "icon-192.png", tag: "einteilung", renotify: true, data: { url: "./#" + (profil && profil.slug) } });
    }).catch(function () {});
  }
  function pruefeNeue(person, stumm) {
    if (!person || !profil) return;
    var kommend = person.spiele.filter(function (s) { return !s.vergangen; });
    var vorher = profil.gesehen || {};
    var neu = kommend.filter(function (s) { return !vorher[schluesselVon(s)]; });
    var jetzt = {};
    kommend.forEach(function (s) { jetzt[schluesselVon(s)] = 1; });
    var ersterBesuch = !profil.begonnen || profil.gesehenVersion !== GESEHEN_VERSION;
    profil.gesehen = jetzt; profil.gesehenVersion = GESEHEN_VERSION; profil.begonnen = true;
    profilSchreiben();
    if (ersterBesuch || !neu.length) { badgeSetzen(0); return; }
    badgeSetzen(neu.length);
    if (stumm) return;
    var e = neu[0], d = new Date(e.beginn);
    var zeile = datumKurz(d) + ", " + uhr(d) + " Uhr, " + e.paarung;
    melden(neu.length === 1 ? "Neue Einteilung" : neu.length + " neue Einteilungen",
           neu.length === 1 ? zeile : zeile + " und " + (neu.length - 1) + " weitere");
  }

  // ----------------------------------------------------------- Spielkarte

  function rolleBadge(rolle, klasse) {
    var r = document.createElement("span");
    r.className = (klasse || "rolle") + " " + (rolle || "");
    r.textContent = rolle || "";
    return r;
  }

  // knapp: unter "Danach" auf Start. Dass man selbst dabei ist, weiss man
  // dort. Die Zeile "Details, Route, Tausch" an jedem Spiel ist seit Fassung
  // 373 ganz weg: auf einem fremden Profil sagt es die Ueberschrift schon.
  function karte(s, fuer, knapp) {
    var beginn = new Date(s.beginn), treff = new Date(s.treffpunkt);
    var karteEl = document.createElement("div");
    karteEl.className = "spiel karte zeit-links" + (s.vergangen ? " war" : "") + (s.aenderung ? " neu" : "");
    var wann = document.createElement("div"); wann.className = "wann";
    if (s.liga) {
      var lf = ligaFarbe(s.liga); wann.style.setProperty("--liga-bg", lf.bg); wann.style.setProperty("--liga-fg", lf.fg);
      // Eine Linie in der Ligafarbe: beim Scrollen sieht man die Liga, ohne zu lesen
      karteEl.style.setProperty("--liga-linie", lf.punkt); karteEl.classList.add("mit-liga");
    }
    var wt = document.createElement("b"); wt.textContent = wochentag[beginn.getDay()];
    var tg = document.createElement("span"); tg.textContent = beginn.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    var zt = document.createElement("em"); zt.textContent = uhr(beginn);
    wann.appendChild(wt); wann.appendChild(tg); wann.appendChild(zt);
    karteEl.appendChild(wann);
    var d = document.createElement("div"); d.className = "inhalt"; karteEl.appendChild(d);

    var kopf = document.createElement("div");
    kopf.className = "kopfzeile";
    var datum = document.createElement("span");
    datum.className = "datum";
    if (s.liga) datum.appendChild(ligaPille(s.liga));
    kopf.appendChild(datum); kopf.appendChild(rolleBadge(s.rolle));
    d.appendChild(kopf);

    var paarung = document.createElement("div");
    paarung.className = "paarung"; paarungSetzen(paarung, s.paarung);
    d.appendChild(paarung);

    // Fassung 373: die ganze Karte fuehrt zum Spiel. Als Link fing die Halle
    // mit ihrer 44-px-Flaeche zu viele Tipps ab, die dem Spiel galten; zur
    // Hallenseite geht es von der Spielseite aus.
    var wo = document.createElement("span");
    wo.textContent = amStueck("Treffpunkt " + uhr(treff) + " Uhr · " + (s.halle || "Halle unbekannt") + (s.system >= 3 ? " · " + s.system + "er-System" : ""));
    d.appendChild(mitIkone("i-pin", wo));
    if (!s.ort) { var w = document.createElement("div"); w.className = "achtung"; w.textContent = "Halle nicht automatisch erkannt, bitte selbst prüfen." + (s.ort_hinweis ? " Laut esrw.de in " + s.ort_hinweis + "." : ""); d.appendChild(w); }

    var leute = (s.gespann || []).filter(function (k) { return !knapp || !k || k.slug !== fuer.slug; });
    if (leute.length) {
      var g = document.createElement("div"); g.className = "chips" + (fuer ? "" : " klein");
      leute.forEach(function (k) { if (!k || (!k.name && !k.slug)) return; var c = chip(k, s.system >= 3); if (!fuer) { var tn = Array.prototype.filter.call(c.childNodes, function (n) { return n.nodeType === 3; })[0]; if (tn) tn.textContent = (k.name || "").split(",")[0]; } g.appendChild(c); });
      d.appendChild(g);
    }
    if (s.hinweis) { var hw = document.createElement("div"); hw.className = "achtung"; hw.textContent = "⚠ " + s.hinweis; d.appendChild(hw); }
    if (s.aenderung) { var ae = document.createElement("div"); ae.className = "geaendert"; ae.textContent = "⚠ Geändert: " + s.aenderung; d.appendChild(ae); }
    var kz = korrekturZeile(s); if (kz) d.appendChild(kz);
    else if (s.manuell) { var mz = document.createElement("div"); mz.className = "geaendert"; mz.textContent = "✎ Angelegt" + vonWem(s); d.appendChild(mz); }
    if (s.korrektur && s.korrektur.abgesagt) d.classList.add("abgesagt");
    karteEl.classList.add("tippbar");
    karteEl.addEventListener("click", function (ev) { if (ev.target.closest("a, button") || karteEl._gewischt) return; location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); });
    // Rollen-Kante: eigene Rolle (Start) oder meine Rolle in der Besetzung (Spielplan)
    var meineRolle = s.rolle || (profil && profil.slug && (s.besetzung || []).filter(function (b) { return b.slug === profil.slug; })[0] || {}).rolle;
    // Nur Buchstaben und Ziffern: classList.add wirft bei einem
    // Leerzeichen im Namen, und der Wurf nimmt die ganze Spielkarte mit.
    // Aus der Pipeline kommen nur SR, HSR und LSR, aber eine
    // Gespann-Korrektur des Betreibers und selbst angelegte Spiele sind
    // nicht begrenzt - "2. SR" reicht, und die Liste bleibt leer.
    if (meineRolle) karteEl.classList.add("rolle-" + String(meineRolle).replace(/[^A-Za-z0-9]/g, ""));
    wischAktionen(karteEl, s);
    karteEl._spiel = s;
    return karteEl;
  }

  function kennungVon(s) { return s.id || (s.beginn + "|" + s.paarung); }
  // Die Spiel-ID: kurze Schreibweise der eingefrorenen Kennung, "XXXXX-XXXXX".
  // Gleiche Rechnung wie spiel_nr() in esrw_ical.py (cyrb53, untere 50 Bit,
  // Crockford-Base32) - tests/test_spielplan.js prueft beide gegeneinander.
  var NR_ZEICHEN = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", nrCache = {};
  function spielNr(kennung) {
    kennung = String(kennung || "");
    if (nrCache[kennung]) return nrCache[kennung];
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < kennung.length; i++) {
      var c = kennung.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    // 50 Bit: 18 aus h2, 32 aus h1 - als zwei Haelften, weil JavaScript
    // mit Bitoperatoren nur 32 Bit rechnet.
    var oben = (h2 & 0x3ffff) >>> 0, unten = h1 >>> 0, z = "";
    for (var j = 0; j < 10; j++) {
      z = NR_ZEICHEN[unten & 31] + z;
      unten = (unten >>> 5) | ((oben & 31) << 27); unten >>>= 0;
      oben >>>= 5;
    }
    return (nrCache[kennung] = z.slice(0, 5) + "-" + z.slice(5));
  }
  function istSpielNr(t) { return /^[0-9A-HJKMNP-TV-Z]{5}-?[0-9A-HJKMNP-TV-Z]{5}$/i.test(String(t || "").trim()); }
  // Eine Zeile aus docs/archiv/<saison>.json: [beginn, liga, paarung,
  // halle, besetzung, kennung]. Die sechste Spalte schreibt der Workflow
  // ab Fassung 316 - bei einem verlegten Spiel ist sie die alte Zeit,
  // unter der Abrechnung und Notizen liegen. Aeltere Dateien haben sie
  // nicht, dort bleibt beginn|paarung.
  function saisonKennung(z) { return (z && z[5]) || (z[0] + "|" + z[2]); }

  // ---------------------------------------------------- Wetter (Open-Meteo)

  var wetterCache = {};
  var WETTER_CODES = { 0: "klar", 1: "meist klar", 2: "wolkig", 3: "bedeckt", 45: "Nebel", 48: "Nebel", 51: "Nieselregen", 53: "Nieselregen", 55: "Nieselregen",
    56: "gefrierender Niesel", 57: "gefrierender Niesel", 61: "Regen", 63: "Regen", 65: "starker Regen", 66: "gefrierender Regen", 67: "gefrierender Regen",
    71: "Schnee", 73: "Schnee", 75: "starker Schnee", 77: "Schneegriesel", 80: "Schauer", 81: "Schauer", 82: "starke Schauer", 85: "Schneeschauer", 86: "Schneeschauer", 95: "Gewitter", 96: "Gewitter", 99: "Gewitter" };
  function wetterFuer(koord, zeit) {
    if (!koord || !navigator.onLine) return Promise.resolve(null);
    var d = new Date(zeit), diff = (d - Date.now()) / 3600000;
    if (diff < -3 || diff > 60) return Promise.resolve(null);
    var key = koord[0].toFixed(2) + "," + koord[1].toFixed(2);
    var lauf = wetterCache[key] || (wetterCache[key] = fetch("https://api.open-meteo.com/v1/forecast?latitude=" + key.split(",")[0] + "&longitude=" + key.split(",")[1] +
      "&hourly=temperature_2m,precipitation,snowfall,weather_code&timezone=Europe%2FBerlin&forecast_days=3").then(function (r) { return r.json(); }).catch(function () { return null; }));
    return lauf.then(function (j) {
      var h = j && j.hourly; if (!h) return null;
      var stunde = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + "T" + ("0" + d.getHours()).slice(-2) + ":00";
      var i = h.time.indexOf(stunde); if (i < 0) return null;
      var temp = h.temperature_2m[i], regen = h.precipitation[i] || 0, schnee = h.snowfall[i] || 0, code = h.weather_code[i];
      var text = Math.round(temp) + " °C, " + (WETTER_CODES[code] || "wechselhaft"), warnt = false;
      if (schnee > 0) { text += ", Schnee, mehr Zeit einplanen"; warnt = true; }
      else if (temp <= 2 && regen > 0) { text += ", Glättegefahr"; warnt = true; }
      else if ([56, 57, 66, 67].indexOf(code) >= 0) { text += ", gefrierender Regen"; warnt = true; }
      // Fassung 322: wie viel frueher los. Dieselben Stufen wie
      // wetter_puffer() in push_senden.py - Push und App nennen sonst
      // zwei verschiedene Abfahrten.
      var pf = wetterPuffer(temp, regen, schnee, code);
      return { text: text, warnt: warnt, puffer: pf[0], grund: pf[1] };
    });
  }
  function wetterPuffer(temp, regen, schnee, code) {
    if (schnee > 0) return [20, "Schnee"];
    if ([56, 57, 66, 67].indexOf(code) >= 0) return [20, "gefrierendem Regen"];
    if (temp <= 2 && regen > 0) return [15, "Glättegefahr"];
    if ([95, 96, 99].indexOf(code) >= 0) return [10, "Gewitter"];
    if (code === 65 || code === 82 || regen >= 4) return [10, "Starkregen"];
    if (code === 45 || code === 48) return [10, "Nebel"];
    return [0, null];
  }
  // Zieht eine gerechnete Abfahrt nach vorn, wenn das Wetter es verlangt.
  // fertig(neueZeit, zusatzText) wird nur gerufen, wenn sich etwas aendert.
  function abfahrtNachWetter(halle, ab, fertig) {
    if (!funktion("wetter") || !halle || !daten.hallen || !daten.hallen[halle]) return;
    wetterFuer(daten.hallen[halle], ab).then(function (w) {
      if (!w || !w.puffer) return;
      fertig(new Date(ab.getTime() - w.puffer * 60000), w.puffer + " Min. früher wegen " + w.grund);
    }).catch(function () {});
  }
  function wetterZeile(koord, zeit, wann) {
    var z = document.createElement("div"); z.className = "wetter";
    wetterFuer(koord, zeit).then(function (w) {
      if (!w) { z.remove(); return; }
      if (w.warnt) z.classList.add("warnt");
      z.appendChild(ikone(w.warnt ? "i-bell" : "i-sun"));
      z.appendChild(document.createTextNode((wann || "Wetter an der Halle") + ": " + w.text));
    });
    return z;
  }

  // ------------------------------------------------------ Spiel-Detailseite

  // Ein Spiel aus dem Archiv holen - fuer alles, was aelter ist als das
  // Datenfenster. Dieselben Quellen wie zeigeArchiv(), nur fuer eine
  // einzige Kennung und ohne Oberflaeche.
  function archivSpielHolen(kennung) {
    var da = (archivStand.spiele || []).filter(function (x) { return x.kennung === kennung; })[0];
    if (da) return Promise.resolve(da);
    var karte = {};
    function merge(e) { archivMerge(karte, e); }
    var laeufe = [];
    laeufe.push((archivDaten ? Promise.resolve(archivDaten) : hole("archiv.json", markeAus(letzterLauf, "archiv.json"))).then(function (a) {
      archivDaten = a;
      var pers = a.personen || {};
      Object.keys(pers).forEach(function (ps) {
        pers[ps].forEach(function (e) {
          if (kennungVon(e) !== kennung) return;
          var vorhanden = karte[kennung];
          var bes = (vorhanden && vorhanden.besetzung) ? vorhanden.besetzung.slice() : [];
          var p = personMit(ps);
          if (!bes.some(function (b) { return b.slug === ps; })) bes.push({ name: p ? p.name : ps, slug: ps, rolle: e.rolle });
          merge({ kennung: kennung, beginn: e.beginn, liga: e.liga, paarung: e.paarung,
                  halle: e.halle, system: e.system, besetzung: bes, saison: e.saison });
        });
      });
      // Eingefrorene Saisons nur laden, solange nichts gefunden ist -
      // das sind je Saison eigene Dateien, und sie alle zu holen waere
      // fuer ein einzelnes Spiel vergebliche Last.
      if (karte[kennung]) return null;
      var dateien = a.dateien || {};
      return Promise.all(Object.keys(dateien).map(function (sn) {
        return hole(dateien[sn], markeAus(letzterLauf, dateien[sn])).then(function (d) {
          (d.spiele || []).forEach(function (z) {
            var k = saisonKennung(z);
            if (k !== kennung) return;
            var bes = (z[4] || []).map(function (b) { return { name: b[0], slug: b[1], rolle: b[2] }; });
            merge({ kennung: k, beginn: z[0], liga: z[1], paarung: z[2], halle: z[3],
                    system: bes.length, besetzung: bes, saison: sn });
          });
        }).catch(function () {});
      }));
    }).catch(function () {}));
    if (sitzungVorhanden()) laeufe.push(ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.archivAusDb(false) : null; })
      .then(function (zeilen) {
        (zeilen || []).forEach(function (z) {
          if (z.kennung !== kennung) return;
          merge({ kennung: z.kennung, beginn: z.beginn, liga: z.liga, paarung: z.paarung,
                  halle: z.halle, system: z.system, besetzung: z.besetzung || [],
                  saison: z.saison, manuell: z.manuell });
        });
      }).catch(function () {}));
    return Promise.all(laeufe).then(function () {
      if (!karte[kennung]) return null;
      // Dieselben Korrekturen wie im Archiv: ausgeblendete Spiele und
      // Gespannkorrekturen aus der Datenbank.
      archivKorrigieren(karte, profil && profil.slug, true);
      return karte[kennung] || null;
    });
  }

  // Fassung 350: zwischen den eigenen Spielen blaettern - wischen, Pfeile
  // unter dem Kopf oder Pfeiltasten. Vorher ging es nur zurueck in den
  // Plan und von dort ins naechste Spiel.
  function nachbarIn(kennungen, kennung) {
    var i = kennungen.indexOf(kennung);
    if (i < 0) return null;
    return { vor: i > 0 ? kennungen[i - 1] : null, nach: i < kennungen.length - 1 ? kennungen[i + 1] : null, nr: i + 1, von: kennungen.length };
  }
  function eigeneNachbarn(kennung) {
    var k = (daten.spiele || []).filter(istMeins).sort(function (a, b) { return new Date(a.beginn) - new Date(b.beginn); }).map(kennungVon);
    return nachbarIn(k, kennung);
  }
  function spielBlaettern(r) {
    var sp = el("spiel"), k = sp._kennung, nb = k && eigeneNachbarn(k), ziel = nb && (r > 0 ? nb.nach : nb.vor);
    if (!nb) return;
    if (!ziel) { toast(r > 0 ? "Das ist dein letztes Spiel im Plan." : "Das ist dein erstes Spiel im Plan.", ""); return; }
    sp.setAttribute("data-rein", r > 0 ? "rechts" : "links");
    clearTimeout(sp._reinZeit); sp._reinZeit = setTimeout(function () { sp.removeAttribute("data-rein"); }, 450);
    window.scrollTo(0, 0);
    // replace: "Zurueck" fuehrt weiter dorthin, woher man kam, nicht
    // durch jedes durchgeblaetterte Spiel
    location.replace("#spiel/" + encodeURIComponent(ziel));
  }
  // was: { text, vor, nach, tu } - ohne Angabe die eigenen Spiele
  function blaetterLeiste(nb, was) {
    was = was || { text: "Dein Spiel", vor: "Voriges eigenes Spiel", nach: "Nächstes eigenes Spiel", tu: spielBlaettern };
    var l = document.createElement("div"); l.className = "spiel-blaettern";
    [["‹", -1, was.vor, nb.vor], [null], ["›", 1, was.nach, nb.nach]].forEach(function (x) {
      if (!x[0]) {
        var t = document.createElement("span"); t.textContent = was.text + " " + nb.nr + " von " + nb.von;
        var sm = document.createElement("small"); sm.textContent = "zum Blättern wischen"; t.appendChild(sm);
        l.appendChild(t); return;
      }
      var b = document.createElement("button"); b.type = "button"; b.className = "rund"; b.textContent = x[0];
      b.setAttribute("aria-label", x[2]); b.disabled = !x[3];
      b.addEventListener("click", function () { was.tu(x[1]); });
      l.appendChild(b);
    });
    return l;
  }
  function zeigeSpiel(kennung) {
    // Auch die Spiel-ID fuehrt hin - wer sie weitergibt, schickt den Link
    if (istSpielNr(kennung)) {
      var nr = kennung.toUpperCase().replace(/^(.{5})-?(.{5})$/, "$1-$2");
      var treffer = (daten.spiele || []).filter(function (x) { return spielNr(kennungVon(x)) === nr; })[0];
      if (treffer) kennung = kennungVon(treffer);
    }
    var s0 = (daten.spiele || []).filter(function (x) { return kennungVon(x) === kennung; })[0];
    if (s0) return spielRendern(s0, kennung);
    // Nicht im Fenster - also im Archiv nachsehen, statt aufzugeben.
    ansicht("spiel"); aktuell = null; window.scrollTo(0, 0);
    el("spiel-titel").textContent = "Spiel";
    el("spiel-unter").textContent = "wird aus dem Archiv geholt …";
    titelAnpassen();
    el("spiel-kopf").innerHTML = "";
    var warte = el("spiel-inhalt"); warte.innerHTML = ""; warte.appendChild(skelettKarte(160));
    var lauf = warte._archivlauf = {};
    archivSpielHolen(kennung).then(function (gefunden) {
      if (warte._archivlauf !== lauf) return;
      if (!gefunden) { toast("Dieses Spiel steht nicht im Archiv.", "warn"); location.hash = ""; return ausHash(); }
      // Treffpunkt steht nur im Datenfenster; im Archiv gilt dieselbe
      // Regel wie ueberall sonst - eine Stunde vorher.
      if (!gefunden.treffpunkt) gefunden.treffpunkt = new Date(new Date(gefunden.beginn).getTime() - 60 * 60000).toISOString();
      gefunden.vergangen = new Date(gefunden.beginn) < new Date();
      // Archivzeilen tragen die Kennung als "kennung", nicht als "id".
      // kennungVon() baute sie sonst aus beginn und Paarung neu - beginn
      // steht im Archiv aber in anderer Schreibweise ("...+01:00" gegen
      // "...Z"), und Spielbericht, Notizen und Dokumente suchten bis 1.42
      // unter einer Kennung, die es nicht gibt.
      if (!gefunden.id) gefunden.id = gefunden.kennung || kennung;
      spielRendern(gefunden, kennung);
    }, function () { toast("Das Archiv liess sich nicht laden.", "warn"); location.hash = ""; ausHash(); });
  }

  // Fassung 337: Abschnitte der Spielseite lassen sich zuklappen. Gemerkt
  // je Titel, nicht je Spiel: wer die Regeln nie braucht, braucht sie
  // auch beim naechsten Spiel nicht. Der Kopf bleibt ein h4 mit dem Titel
  // als letztem Textknoten - die Checkliste schreibt dort ihren Stand
  // hinein, die Sprungleiste liest ihn.
  // vonHaus (Fassung 368): nach dem eigenen Spiel sind Anfahrt, Gespann und
  // Regeln zu. Gemerkt wird dann, was jemand trotzdem offen haben will.
  function zuklappbar(karte, kopf, titel, vonHaus) {
    var schl = vonHaus ? "spiel_auf" : "spiel_zu";
    function gemerkt() { try { return JSON.parse(lesen(schl) || "[]"); } catch (e) { return []; } }
    var zu = vonHaus ? gemerkt().indexOf(titel) < 0 : gemerkt().indexOf(titel) >= 0;
    kopf.className = "abschnitt-kopf";
    kopf.setAttribute("role", "button"); kopf.setAttribute("tabindex", "0");
    function zeigen() { karte.classList.toggle("zu", zu); kopf.setAttribute("aria-expanded", zu ? "false" : "true"); }
    function umschalten() {
      zu = !zu; zeigen();
      var l = gemerkt().filter(function (t) { return t !== titel; });
      if (zu !== !!vonHaus) l.push(titel);
      schreiben(schl, l.length ? JSON.stringify(l) : null);
    }
    kopf.addEventListener("click", umschalten);
    kopf.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); umschalten(); } });
    // Die Sprungleiste oeffnet einen zugeklappten Abschnitt - nur fuer
    // dieses Mal, gemerkt bleibt, was man selbst zugeklappt hat
    karte.addEventListener("aufklappen", function () { if (zu) { zu = false; zeigen(); } });
    zeigen();
  }
  function spielRendern(s0, kennung) {
    var meins = !!(profil && profil.slug && s0.besetzung.some(function (b) { return b.slug === profil.slug; }));
    var ps = meins ? (personMit(profil.slug).spiele.filter(function (x) { return kennungVon(x) === kennung; })[0] || null) : null;
    var s = Object.assign({}, s0, ps || {});
    if (!s.ort && s.halle && daten.adressen && daten.adressen[s.halle]) s.ort = s.halle + ", " + daten.adressen[s.halle];
    ansicht("spiel"); aktuell = null;
    var d = new Date(s.beginn), treff = new Date(s.treffpunkt);
    // Die Kopfzeile sagte Paarung, Datum, Uhrzeit und Rolle - und die
    // Karte direkt darunter noch einmal dasselbe, nur groesser. Auf dem
    // Handy waren das zwei lange Zeilen vor dem eigentlichen Inhalt.
    // Jetzt steht hier wie auf den anderen Unterseiten nur, wo man ist.
    // "Spiel" stand seit dem Seitenkopf (KOPFTITEL) zweimal untereinander.
    // Hier steht jetzt, wann - das sagt der Kopf nicht.
    var tageBis = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000);
    el("spiel-titel").textContent = s.vergangen || tageBis < 0 ? "Gespielt" : tageBis === 0 ? "Heute" : tageBis === 1 ? "Morgen" : "In " + tageBis + " Tagen";
    el("spiel-unter").textContent = meins ? "Dein Einsatz" : "Einteilung";
    titelAnpassen();

    var kopf = el("spiel-kopf"); kopf.innerHTML = "";
    el("spiel")._kennung = kennung;
    var h = document.createElement("div"); h.className = "spiel-kopf";
    // Frueher trug die groesste Flaeche der Seite die Ligafarbe - ein
    // zufaelliger Farbton aus dem Ligakuerzel, der die gewaehlte
    // Akzentfarbe und das Logo ueberdeckte. Die Liga steht als Chip
    // darunter, in der Liste faerbt sie weiterhin die Datumskachel.
    var w = document.createElement("div"); w.className = "wann";
    var t = tagTitel(d); w.textContent = t[0] + (t[1] ? " · " + t[1] : ""); h.appendChild(w);
    var z = document.createElement("div"); z.className = "zeit"; z.textContent = uhr(d) + " Uhr"; h.appendChild(z);
    var pa = document.createElement("p"); pa.className = "paarung"; paarungSetzen(pa, s.paarung); h.appendChild(pa);
    var info = document.createElement("div"); info.className = "halle"; info.style.marginTop = "8px";
    info.appendChild(ikone("i-clock")); info.appendChild(document.createTextNode(amStueck("Treffpunkt " + uhr(treff) + " Uhr" + (s.system >= 3 ? " · " + s.system + "er-System" : " · 2er-System"))));
    h.appendChild(info);
    var pillen = document.createElement("div"); pillen.className = "grosse-pillen";
    if (s.liga) { var lp = document.createElement("span"); lp.textContent = s.liga; pillen.appendChild(lp); }
    if (meins && s.rolle) { var rp = document.createElement("span"); rp.textContent = "Du: " + s.rolle + ((daten.rollen && daten.rollen[s.rolle]) ? " · " + daten.rollen[s.rolle] : ""); pillen.appendChild(rp); }
    if (pillen.childNodes.length) h.appendChild(pillen);
    var ak = document.createElement("div"); ak.className = "aktionen";
    if (s.ort) { var r = document.createElement("a"); r.href = kartenLink(s.ort); r.target = "_blank"; r.rel = "noopener"; r.appendChild(ikone("i-route")); r.appendChild(document.createTextNode("Route")); ak.appendChild(r); }
    var tb = teilenKnopf(s); tb.className = "knopf-zeichen nur-zeichen"; ak.appendChild(tb);
    // Ein Termin in der Vergangenheit ist kein Termin - der Knopf stand
    // auch auf einem Spiel vom Februar.
    if (!s.vergangen) {
      var kb = document.createElement("button"); kb.type = "button"; kb.appendChild(ikone("i-cal")); kb.appendChild(document.createTextNode("In Kalender"));
      kb.title = "Nur dieses Spiel als Kalenderdatei"; kb.addEventListener("click", function () { einzelIcs(s); }); ak.appendChild(kb);
    }
    h.appendChild(ak);
    var kontaktZeile = document.createElement("div"); kontaktZeile.className = "kontakt-knoepfe versteckt"; h.appendChild(kontaktZeile);
    kopf.appendChild(h);
    var nb = meins ? eigeneNachbarn(kennung) : null;
    if (nb && nb.von > 1) kopf.appendChild(blaetterLeiste(nb));

    var inhalt = el("spiel-inhalt"); inhalt.innerHTML = "";
    var symbole = { "Spielbericht": "i-balken", "Vorgeschichte": "i-list", "Regeln für dieses Spiel": "i-buch", "Anfahrt": "i-route", "Halle": "i-pin", "Gespann": "i-users", "Besetzung": "i-users", "Tauschoptionen": "i-swap", "Ersatz finden": "i-users", "Abgegeben": "i-swap", "Weiteres": "i-list", "Spieltag-Checkliste": "i-check", "Änderungsverlauf": "i-clock", "Dokumente": "i-note", "Nach dem Spiel": "i-euro", "Notizen": "i-mappe", "Absprachen": "i-chat", "Halle bewerten": "i-pin", "Korrigieren": "i-shield" };
    // Fassung 368: ist das eigene Spiel vorbei, geht es um Abrechnung,
    // Dokumente und Bewertung. Die stehen dann oben, der Rest zugeklappt
    // darunter. Manche Karten kommen erst, wenn Daten da sind - deshalb
    // sucht sich jede ihren Platz selbst.
    var danach = meins && !!s.vergangen;
    var RANG = ["Nach dem Spiel", "Spielbericht", "Vorgeschichte", "Dokumente", "Halle bewerten", "Notizen", "Gespann", "Anfahrt", "Regeln für dieses Spiel", "Änderungsverlauf", "Korrigieren"];
    function karteAbschnitt(titel, marke) {
      var k = document.createElement("div"); k.className = "karte abschnitt-karte";
      var rang = danach ? RANG.indexOf(titel) : -1;
      if (titel) {
        var hh = document.createElement("h4"); if (symbole[titel]) hh.appendChild(ikone(symbole[titel]));
        hh.appendChild(document.createTextNode(titel)); if (marke) hh.appendChild(marke); k.appendChild(hh);
        zuklappbar(k, hh, titel, rang > RANG.indexOf("Halle bewerten"));
      }
      var vor = rang < 0 ? null : [].filter.call(inhalt.children, function (x) { return (x._rang === undefined ? 99 : x._rang) > rang; })[0] || null;
      if (rang >= 0) k._rang = rang;
      inhalt.insertBefore(k, vor); return k;
    }

    // Alles zum Hinkommen in einer Karte: wann los, wie weit, wohin, wie das
    // Wetter wird. Vorher stand die Abfahrt klein unter der Anschrift.
    var ort = karteAbschnitt("Anfahrt");
    var abfahrtZeile = document.createElement("div"); abfahrtZeile.className = "abfahrt-gross versteckt";
    ort.appendChild(abfahrtZeile);
    // Der Name stand hier als Link und gleich darunter noch einmal als Reihe -
    // zweimal derselbe Weg. Hier bleibt nur die Anschrift zum Kopieren.
    if (s.ort) {
      var oz = document.createElement("div"); oz.className = "meta hallen-anschrift";
      var ad = document.createElement("span");
      ad.textContent = s.ort.indexOf(s.halle + ", ") === 0 ? s.ort.slice(s.halle.length + 2) : s.ort;
      oz.appendChild(ad); oz.appendChild(kopierKnopf(s.ort));
      ort.appendChild(oz);
    }
    var koord = daten.hallen && daten.hallen[s.halle];
    if (koord && !s.vergangen && funktion("wetter")) ort.appendChild(wetterZeile(koord, treff, "Wetter zum Treffpunkt"));
    ((daten.hallen_hinweise || {})[s.halle] || []).forEach(function (t) {
      var oh = document.createElement("div"); oh.className = "hinweis offiziell"; oh.style.marginTop = "8px"; oh.appendChild(ikone("i-pin"));
      var os = document.createElement("span"); var ob = document.createElement("span"); ob.className = "offiziell-badge"; ob.textContent = "Offiziell"; os.appendChild(ob); os.appendChild(document.createTextNode(t)); oh.appendChild(os); ort.appendChild(oh);
    });
    // Fassung 346: Halle unbekannt, aber esrw.de nennt den Ort ("in
    // Soest") - dann wenigstens die Route in den Ort, statt gar keiner
    if (!s.halle && s.ort_hinweis) {
      var oh2 = document.createElement("a"); oh2.className = "reihe-knopf"; oh2.href = kartenLink(s.ort_hinweis);
      oh2.target = "_blank"; oh2.rel = "noopener";
      oh2.appendChild(ikone("i-route"));
      var ot2 = document.createElement("span");
      var ob2 = document.createElement("b"); ob2.textContent = "Route nach " + s.ort_hinweis; ot2.appendChild(ob2);
      var os2 = document.createElement("small"); os2.textContent = "Die Halle ist noch nicht zugeordnet, esrw.de nennt nur den Ort."; ot2.appendChild(os2);
      oh2.appendChild(ot2);
      var op2 = document.createElement("span"); op2.className = "pfeil"; op2.textContent = "›"; oh2.appendChild(op2);
      ort.appendChild(oh2);
      // Fassung 347: wer Hallen pflegen darf, ordnet den Ort gleich hier
      // zu - ohne Umweg ueber Admin -> Hallen und Zuordnung
      if (sitzungVorhanden()) {
        var oz = document.createElement("div"); ort.appendChild(oz);
        ladeMitglieder().then(function (M) {
          return M.bereit(mitgliederKontext()).then(function () {
            if (M.ortZuordnenFeld) M.ortZuordnenFeld(s.ort_hinweis, oz, function () { zeigeSpiel(kennung); }, kennungVon(s));
          });
        }).catch(function () {});
      }
    }
    if (s.halle) {
      // Kein nackter Link mehr: eine Reihe zum Antippen, mit Zeichen und Pfeil
      var hz = document.createElement("a"); hz.className = "reihe-knopf"; hz.href = "#halle/" + hallenSlug(s.halle);
      hz.appendChild(ikone("i-pin"));
      var ht = document.createElement("span");
      var hb = document.createElement("b"); hb.textContent = s.halle; ht.appendChild(hb);
      var hs = document.createElement("small"); hs.textContent = funktion("hallen") ? "Hinweise, Route und alle Spiele dort" : "Route und alle Spiele dort";
      ht.appendChild(hs); hz.appendChild(ht);
      var hp = document.createElement("span"); hp.className = "pfeil"; hp.textContent = "›"; hz.appendChild(hp);
      ort.appendChild(hz); ort._hinweisZeile = hz; ort._hinweisText = hs;
    }
    if (meins && s.halle && !s.vergangen) {
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session ? wegZumSpiel(s) : null; })
        .then(function (roh) {
          if (!roh || !roh.minuten || !abfahrtZeile.isConnected) return;
          var sk = mitPuffer(roh); var ab = new Date(treff.getTime() - sk.minuten * 60000);
          abfahrtZeile.innerHTML = "";
          abfahrtZeile.appendChild(ikone("i-route"));
          var t1 = document.createElement("span");
          var b1 = document.createElement("b");
          b1.textContent = abfahrtText(roh, ab);
          t1.appendChild(b1);
          var s1 = document.createElement("small");
          // Hier stand einmal nur "34 Min., 41 km" - eine Abfahrtszeit ohne
          // jeden Vorbehalt, als waere sie gemessen. Sie ist gerechnet, und
          // zwar ohne Stau. Das gehoert dazu, sonst steht da eine
          // Genauigkeit, die es nicht gibt.
          s1.textContent = sk.minuten + " Min., " + kmDeutsch(sk.km) + " km" + (roh.von ? " ab " + roh.von.halle : "") + " · " + verkehrText();
          t1.appendChild(s1);
          // Fassung 338: wann man wieder da ist - fuer den Abend danach
          // und fuer die, die zuhause Bescheid geben
          var heim = zuhauseUm(s, roh.heim);
          if (roh.heim && heim > Date.now()) {
            var s2 = document.createElement("small"); s2.className = "zuhause-zeit";
            s2.textContent = "Zuhause ca. " + uhr(heim) + " Uhr";
            s2.title = "Spielende plus Heimfahrt ohne Reserve";
            t1.appendChild(s2);
          }
          abfahrtZeile.appendChild(t1);
          abfahrtZeile.classList.remove("versteckt");
          abfahrtNachWetter(s.halle, ab, function (neu, zusatz) {
            if (!b1.isConnected) return;
            b1.textContent = abfahrtText(roh, neu);
            s1.textContent += " · " + zusatz;
          });
        }).catch(function () {});
    }
    if (s.hinweis) { var hw = document.createElement("div"); hw.className = "achtung"; hw.textContent = "⚠ " + s.hinweis; ort.appendChild(hw); }
    if (s.aenderung) { var ae = document.createElement("div"); ae.className = "geaendert"; ae.textContent = "⚠ Geändert: " + s.aenderung; ort.appendChild(ae); }
    var kz2 = korrekturZeile(s); if (kz2) ort.appendChild(kz2);
    else if (s.manuell) { var mz2 = document.createElement("div"); mz2.className = "geaendert"; mz2.textContent = "✎ Angelegt" + vonWem(s) + " (nicht auf esrw.de)"; ort.appendChild(mz2); }
    if (s.korrektur && s.korrektur.abgesagt) kopf.classList.add("abgesagt");

    var wer = karteAbschnitt(meins ? "Gespann" : "Besetzung");
    var chips = document.createElement("div"); chips.className = "chips";
    var liste = meins && s.gespann ? s.gespann : s.besetzung;
    if (liste.length) liste.forEach(function (k) { chips.appendChild(chip(k, s.system >= 3, null, true)); });
    else { var o = document.createElement("span"); o.className = "chip offen"; o.textContent = "noch nicht besetzt"; chips.appendChild(o); }
    wer.appendChild(chips);
    // Kabinentuer (Extra): dieselben Leute auf Klebeband statt als Chips
    if (liste.length) mitExtra("tuer", function (E) {
      if (chips.parentNode) chips.parentNode.replaceChild(E.tuer({ kennung: kennungVon(s), leute: liste.map(function (k) {
        var bekannt = /^(HSR|LSR|SR)$/.test(k.rolle || "");
        return { name: String(k.name || namenAusSlug(k.slug) || "ohne Namen").split(",").reverse().join(" ").trim(), rolle: k.rolle ? rollenName(k.rolle) : "",
          zusatz: s.system >= 3 && !bekannt ? k.rolle : "", ziel: k.slug ? "#" + k.slug : "", ich: !!(profil && k.slug && k.slug === profil.slug),
          zeichen: rollenZeichen(k.rolle), schmuck: k.slug ? vitrineZeichen(k.slug) : null };
      }) }), chips);
    });
    var rl = rollenLegende(liste);
    if (rl.length) {
      var lg = document.createElement("p"); lg.className = "rollen-legende";
      rl.forEach(function (t) {
        var sp = document.createElement("span");
        var z = document.createElement("i"); z.className = "rollen-band " + t[0]; z.setAttribute("aria-hidden", "true"); sp.appendChild(z);
        sp.appendChild(document.createTextNode(t[1])); lg.appendChild(sp);
      });
      wer.appendChild(lg);
    }
    if (meins && !s.vergangen && funktion("gespann") && sitzungVorhanden()) gesehenZeigen(wer, kennungVon(s), liste);

    if (meins && !s.vergangen && funktion("checkliste")) checkliste(karteAbschnitt("Spieltag-Checkliste"), s);
    if (s.liga && funktion("regeln")) regelnKarte(karteAbschnitt("Regeln für dieses Spiel"), s);

    // Angemeldet: Hallen-Hinweise, Kontakte, Fahrgemeinschaft, Notiz
    var ex = karteAbschnitt(danach ? "Notizen" : "Absprachen");
    var skel = document.createElement("div"); skel.className = "skelett-karte"; skel.style.height = "70px"; skel.style.margin = "0"; ex.appendChild(skel);
    if (!sitzungVorhanden()) ex.classList.add("versteckt");
    var exZiel = document.createElement("div"); exZiel.className = "extras-ziel"; ex.appendChild(exZiel);
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      skel.remove();
      if (!st.eingerichtet || !st.session) {
        var p = document.createElement("p"); p.className = "meta"; p.style.margin = "0";
        var a = document.createElement("a"); a.href = "#mitglieder"; a.textContent = "Anmelden"; p.appendChild(a);
        p.appendChild(document.createTextNode(" für " + [funktion("hallen") ? "Hallen-Hinweise" : "", funktion("gespann") ? "Kontakte" : "", funktion("chat") ? "Gespann-Chat" : "", funktion("mitfahren") ? "Fahrgemeinschaft" : "", funktion("notizen") ? "Notizen" : ""].filter(Boolean).join(", ") + "."));
        if (!funktion("hallen") && !funktion("gespann") && !funktion("chat") && !funktion("mitfahren") && !funktion("notizen")) { ex.classList.add("versteckt"); return; }
        ex.classList.remove("versteckt"); ex.appendChild(p); return;
      }
      return window.Mitglieder.extrasLaden([s]).then(function (ok) {
        if (!ok) return;
        window.Mitglieder.spielExtras(s, exZiel, meins, true);
        var det = exZiel.querySelector("details"); if (det) { det.open = true; ex.classList.remove("versteckt"); } else ex.classList.add("versteckt");
        // Kontakte des Gespanns direkt in die Kopfkarte
        var kontakte = window.Mitglieder.kontakteFuer(s);
        if (kontakte.length) {
          kontaktZeile.classList.remove("versteckt");
          kontakte.forEach(function (k) {
            var a1 = document.createElement("a"); a1.href = k.tel; a1.appendChild(ikone("i-users")); a1.appendChild(document.createTextNode(k.vorname + " anrufen")); kontaktZeile.appendChild(a1);
            var a2 = document.createElement("a"); a2.href = k.wa; a2.target = "_blank"; a2.rel = "noopener"; a2.textContent = "WhatsApp"; kontaktZeile.appendChild(a2);
          });
        }
        var n = window.Mitglieder.hinweisAnzahl(s.halle);
        if (ort._hinweisText && n) ort._hinweisText.textContent = n + (n === 1 ? " Hinweis" : " Hinweise") + " von Kollegen, Route und alle Spiele dort";
      });
    }).catch(function () {});

    if (meins && !s.vergangen && funktion("tausch")) {
      var ta = karteAbschnitt("Tauschoptionen");
      var box = tauschBereich(s, personMit(profil.slug)); ta.appendChild(box); box.open = true;
    }
    if (meins && !s.vergangen && funktion("ersatz") && sitzungVorhanden() && personMit(profil.slug)) ersatzKarte(karteAbschnitt("Ersatz finden"), s, personMit(profil.slug));
    // Selbst abgegeben: ganz oben, damit man es auf einer fremden Spielseite findet
    var abgabe = !meins && !s.vergangen && sitzungVorhanden() ? abgabeVonMir(s) : null;
    if (abgabe) { var abk = karteAbschnitt("Abgegeben"); inhalt.insertBefore(abk, inhalt.firstChild); abgabeKarte(abk, s, abgabe); }
    if (meins) {
      var ab = karteAbschnitt(danach ? "Nach dem Spiel" : "Weiteres");
      if (funktion("abrechnung")) {
        var l = document.createElement("a"); l.className = "zeile-link"; l.href = "#abrechnen/" + encodeURIComponent(kennungVon(s));
        l.appendChild(ikone("i-euro")); l.appendChild(document.createTextNode("Zur Abrechnung dieses Spiels")); ab.appendChild(l);
        // Direkt zur Gebuehrenabrechnung fuer genau dieses Spiel: die Angaben
        // kommen aus dem Konto, aendern kann man sie vorher trotzdem.
        var rl = document.createElement("a"); rl.className = "zeile-link"; rl.href = "#rechnung/" + encodeURIComponent(kennungVon(s));
        rl.appendChild(ikone("i-note"));
        rl.appendChild(document.createTextNode("Rechnung schreiben")); rl.title = "Gebührenabrechnung als PDF";
        ab.appendChild(rl);
      }
      // Fassung 371: krank, jemand uebernimmt. Nur wer das Gespann aendern
      // darf (Betreiber, Obmann mit dem Recht) - fuer alle anderen bleibt
      // es beim Obmann. Die Zeile steht gleich da und wird erst sichtbar,
      // wenn die Antwort kommt: in einem eigenen Kasten verloere sie den
      // Strich darueber.
      if (!s.vergangen && sitzungVorhanden()) {
        var abg = document.createElement("a"); abg.className = "zeile-link versteckt"; abg.href = "#";
        abg.appendChild(ikone("i-swap")); abg.appendChild(document.createTextNode("Kann nicht, jemand übernimmt"));
        abg.addEventListener("click", function (ev) { ev.preventDefault(); spielAbgeben(s); });
        ab.appendChild(abg);
        ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
          .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.darfKorrigieren ? window.Mitglieder.darfKorrigieren() : false; })
          .then(function (ja) { if (ja) abg.classList.remove("versteckt"); }).catch(function () {});
      }
      // Ausgefallen melden - frueher nur in der Abrechnungskarte, und
      // die kennt nur die laufende Saison. Hier steht es bei jedem
      // gespielten Spiel, auch bei einem von vor drei Jahren.
      if (s.vergangen && funktion("abrechnung")) {
        var afZeile = document.createElement("div");
        ab.appendChild(afZeile);
        ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
          .then(function (st) {
            if (!st.eingerichtet || !st.session || !window.Mitglieder.ausfallZeile) return;
            var z = window.Mitglieder.ausfallZeile({ kennung: kennungVon(s), beginn: s.beginn, paarung: s.paarung });
            if (z) afZeile.appendChild(z);
          }).catch(function () {});
      }
      if (!s.vergangen && funktion("obmann")) {
        var mailZeile = document.createElement("div");
        var mail = document.createElement("a"); mail.className = "zeile-link"; mail.href = "#"; mail.appendChild(ikone("i-bell")); mail.appendChild(document.createTextNode("Obmann anschreiben")); mail.title = "Absage oder Frage per E-Mail";
        mail.addEventListener("click", function (ev) {
          ev.preventDefault();
          ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.obmann() : null; })
            .then(function (an) {
              var text = "Hallo,\n\nes geht um mein Spiel:\n" + spielText(s) + "\n\n[Grund / Frage hier eintragen]\n\nViele Grüße\n" + (profil.name ? profil.name.split(",").reverse().join(" ").trim() : "");
              location.href = "mailto:" + encodeURIComponent(an || "") + "?subject=" + encodeURIComponent("Spiel " + datumKurz(d) + " " + s.paarung) + "&body=" + encodeURIComponent(text);
              if (!an) toast("Obmann-Adresse fehlt. Trag sie unter Konto → Einstellungen ein, dann steht sie gleich drin.", "");
            }).catch(function () {});
        });
        mailZeile.appendChild(mail); ab.appendChild(mailZeile);
      }
    }
    // Dokumente am Spiel - Spielberichte, Zusatzmeldungen. Sie haengen
    // am Spiel und nicht am eigenen Einsatz, also sehen sie alle, die
    // im Gespann standen. Auch bei alten Spielen, denn die Spielseite
    // holt sie jetzt aus dem Archiv.
    if (meins && sitzungVorhanden()) {
      // Der Satz, wer die Dokumente sieht, steht jetzt unter dem Knopf.
      var dokKarte = karteAbschnitt("Dokumente");
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) {
          if (!st.eingerichtet || !st.session || !window.Mitglieder.dokumenteZeile) { dokKarte.classList.add("versteckt"); return; }
          dokKarte.appendChild(window.Mitglieder.dokumenteZeile({
            kennung: kennungVon(s), beginn: s.beginn, paarung: s.paarung,
            gespann: (s.besetzung || []).map(function (b) { return b.slug; }).filter(Boolean)
          }));
        }).catch(function () { dokKarte.classList.add("versteckt"); });
    }

    // Version 1.20 (Beta): Endstand und Spielbericht vom EHV, bei jedem
    // gespielten Spiel, nicht nur dem eigenen
    if (s.vergangen && funktion("spielbericht") && sitzungVorhanden()) berichtHolen(kennungVon(s)).then(function (z) {
      if (inhalt._lauf !== lauf) return;
      // Bis 1.40 fehlte die Karte dann einfach - im Archiv sah das aus,
      // als gaebe es keine Berichte. Jetzt steht der Grund da.
      if (!z || z.tore_heim == null) {
        if (new Date(s.beginn).getTime() < Date.now() - 6 * 3600000) {
          var kk = karteAbschnitt("Spielbericht", betaMarke("spielbericht"));
          var p0 = document.createElement("p"); p0.className = "meta"; p0.textContent = berichtFehltText(s); kk.appendChild(p0);
        }
        return;
      }
      spielberichtKarte(karteAbschnitt("Spielbericht", betaMarke("spielbericht")), z);
    });
    // Version 1.22 (Beta): wie stehen die beiden in der Tabelle, wie gingen
    // die letzten Duelle aus
    if (!s.vergangen && funktion("vorgeschichte") && funktion("spielbericht") && sitzungVorhanden()) vorgeschichteLaden(kennungVon(s)).then(function (r) {
      if (!r || !r.vg || inhalt._lauf !== lauf) return;
      vorgeschichteKarte(karteAbschnitt("Vorgeschichte", betaMarke("vorgeschichte")), r.zeile, r.vg);
    });

    // Aenderungsverlauf aus dem Protokoll (14 Tage): was wurde wann geaendert
    if (sitzungVorhanden()) holeProtokoll().then(function (pl) {
      if (inhalt._lauf !== lauf) return;
      var meine = (pl || []).filter(function (e) { return e.kennung && e.kennung === kennungVon(s); });
      if (!meine.length) return;
      var vb = karteAbschnitt("Änderungsverlauf"); var vl = document.createElement("div"); vl.className = "verlauf";
      meine.sort(function (a, b) { return a.stand < b.stand ? 1 : -1; }).forEach(function (e) {
        var z = document.createElement("div"); z.className = "eintrag";
        var namen = { neu: "Neu eingeteilt", geaendert: "Geändert", gespann: "Gespann gewechselt", entfallen: e.weiter ? "Nicht mehr eingeteilt" : "Abgesetzt" };
        var kopf = document.createElement("b"); kopf.textContent = (namen[e.art] || AEND_NAMEN[e.art] || e.art) + (e.name ? " · " + e.name : "") + (e.quelle ? " · " + e.quelle : ""); z.appendChild(kopf);
        if (e.felder && e.felder.length) { var fl = document.createElement("span"); fl.className = "felder"; e.felder.forEach(function (f) { var sp = document.createElement("span"); var s1 = document.createElement("s"); s1.textContent = f.vorher; var b1 = document.createElement("b"); b1.textContent = f.nachher; sp.appendChild(document.createTextNode(feldName(f.feld) + ": ")); sp.appendChild(s1); sp.appendChild(document.createTextNode(" → ")); sp.appendChild(b1); fl.appendChild(sp); }); z.appendChild(fl); }
        else if (e.was) { var w = document.createElement("div"); w.textContent = e.was; z.appendChild(w); }
        var d2 = new Date(e.stand); var sm = document.createElement("small"); sm.textContent = datumKurz(d2) + " " + uhr(d2) + " Uhr"; z.appendChild(sm);
        vl.appendChild(z);
      });
      vb.appendChild(vl);
    }).catch(function () {});
    // Die Spiel-ID ganz unten: zum Nennen gegenueber Obmann oder
    // Betreiber und zum Weitergeben. Ein Tipp kopiert den Link.
    var idZeile = document.createElement("p"); idZeile.className = "meta spiel-id";
    var idKnopf = document.createElement("button"); idKnopf.type = "button"; idKnopf.className = "textknopf";
    idKnopf.textContent = "Spiel-ID " + spielNr(kennungVon(s));
    idKnopf.title = "Antippen kopiert den Link zu diesem Spiel";
    idKnopf.addEventListener("click", function () {
      var link = basis.replace(/\/$/, "") + "/#spiel/" + spielNr(kennungVon(s));
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { toast("Link kopiert ✓", "gut"); }, function () { toast(link, ""); });
      else toast(link, "");
    });
    idZeile.appendChild(idKnopf); inhalt.appendChild(idZeile);
    // Halle bewerten (Fassung 324): nach dem eigenen Spiel, die ersten
    // drei Wochen danach. Ohne Halle oder ohne Anmeldung nichts.
    if (meins && s.halle && funktion("hallen") && sitzungVorhanden()) {
      var tageDanach = (Date.now() - new Date(s.beginn).getTime()) / 86400000;
      if (tageDanach > 0.05 && tageDanach < 21) {
        var bk = karteAbschnitt("Halle bewerten");
        // Die Spiel-ID bleibt die letzte Zeile der Seite
        if (!danach && idZeile.parentNode === inhalt) inhalt.insertBefore(bk, idZeile);
        if (bewertenSprung) { bewertenSprung = false; zurBewertung(bk); }
        var bz = document.createElement("div"); bk.appendChild(bz);
        ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
          if (st.eingerichtet && st.session && window.Mitglieder.hallenBewertung) window.Mitglieder.hallenBewertung(s.halle, bz, kennungVon(s), true);
          else bk.classList.add("versteckt");
        }).catch(function () { bk.classList.add("versteckt"); });
      }
    }
    // Betreiber und Obmaenner mit dem Recht: Spiel korrigieren
    var lauf = inhalt._lauf = {};
    if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.darfKorrigieren ? window.Mitglieder.darfKorrigieren() : false; })
      .then(function (ja) { if (ja && inhalt._lauf === lauf) korrekturFormular(s, karteAbschnitt("Korrigieren")); }).catch(function () {});
    setTimeout(function () {
      var karten = Array.prototype.slice.call(inhalt.querySelectorAll(":scope > .karte"));
      var punkte = karten.map(function (k) {
        var h4 = k.querySelector("h4"); if (!h4 || k.classList.contains("versteckt")) return null;
        var titel = h4.textContent.replace(/\s*\d+\/\d+$/, "").replace(/\s*\(.*\)$/, "").trim();
        return [k, kurzTitel(titel)];
      }).filter(Boolean);
      sprungleiste("spiel-sprung", "spiel", punkte);
    }, 900);
    window.scrollTo(0, 0);
  }

  // Fassung 343: Der Chip "Halle bewerten" fuehrte auf die Spielseite und
  // liess einen oben bei Halle und Anfahrt stehen - die Bewertung lag
  // drei Bildschirme tiefer. Jetzt rollt die Seite hin: einmal sofort,
  // einmal nach der Sprungleiste (900 ms), die oben noch Platz nimmt.
  var bewertenSprung = false;
  function zurBewertung(karte) {
    var ziel = null;
    function hin() {
      if (!karte.isConnected || karte.classList.contains("versteckt")) return;
      if (ziel !== null && Math.abs(window.scrollY - ziel) > 40) return;   // schon selbst gerollt
      ziel = Math.max(0, karte.getBoundingClientRect().top + window.scrollY - 70);
      window.scrollTo(0, ziel);
    }
    setTimeout(hin, 80); setTimeout(hin, 1000);
  }

  // Admin-Formular auf der Spielseite: Halle, Anstoss, Treffpunkt, Hinweis, Absage
  function lokalInput(iso) { if (!iso) return ""; var d = new Date(iso); function z(n) { return ("0" + n).slice(-2); } return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); }
  function korrekturFormular(s, box) {
    var k = s.korrektur || {};
    var p = document.createElement("p"); p.className = "meta"; p.style.margin = "0 0 8px";
    p.textContent = "Gilt für alle: App sofort, Kalender und Push beim nächsten Lauf (bis 30 Min.). Leere Felder bleiben wie auf esrw.de.";
    box.appendChild(p);
    var form = document.createElement("div"); form.className = "mg-form";
    function feld(label, eingabe) { var l = document.createElement("label"); l.textContent = label; form.appendChild(l); form.appendChild(eingabe); return eingabe; }
    var halle = document.createElement("select"); halle.className = "mg-select";
    var o0 = document.createElement("option"); o0.value = ""; o0.textContent = "wie erkannt (" + ((s._orig && s._orig.halle) || s.halle || "unbekannt") + ")"; halle.appendChild(o0);
    Object.keys(daten.adressen || {}).sort(function (a, b) { return a.localeCompare(b, "de"); }).forEach(function (n) { var o = document.createElement("option"); o.value = n; o.textContent = n; if (k.halle === n) o.selected = true; halle.appendChild(o); });
    feld("Halle", halle);
    var beginn = document.createElement("input"); beginn.type = "datetime-local"; beginn.value = lokalInput(k.beginn); feld("Bully (leer = " + uhr(new Date((s._orig && s._orig.beginn) || s.beginn)) + " Uhr)", beginn);
    var treff = document.createElement("input"); treff.type = "datetime-local"; treff.value = lokalInput(k.treffpunkt); feld("Treffpunkt (leer = " + (daten.vorlauf_minuten || 60) + " Min. vor dem Bully)", treff);
    var hinweis = document.createElement("input"); hinweis.type = "text"; hinweis.maxLength = 200; hinweis.placeholder = "z. B. „Nebenhalle, Eingang hinten“"; hinweis.value = k.hinweis || ""; feld("Hinweis für alle", hinweis);
    gespannFormular(s, form);
    var abgesagt = document.createElement("input"); abgesagt.type = "checkbox"; abgesagt.checked = !!k.abgesagt;
    var al = document.createElement("label"); al.className = "mg-check"; al.appendChild(abgesagt); al.appendChild(document.createTextNode(" Spiel abgesagt")); form.appendChild(al);
    box.appendChild(form);
    var zw = document.createElement("div"); zw.className = "zweit"; zw.style.marginTop = "10px";
    var speichern = document.createElement("button"); speichern.type = "button"; speichern.className = "anfrage"; speichern.textContent = "Korrektur speichern";
    speichern.addEventListener("click", function () {
      var obj = { halle: halle.value || null, beginn: beginn.value ? new Date(beginn.value).toISOString() : null, treffpunkt: treff.value ? new Date(treff.value).toISOString() : null, hinweis: hinweis.value.trim() || null, abgesagt: abgesagt.checked };
      var leer = !obj.halle && !obj.beginn && !obj.treffpunkt && !obj.hinweis && !obj.abgesagt;
      speichern.disabled = true;
      window.Mitglieder.korrekturSpeichern(kennungVon(s), leer ? null : obj).then(function (ok) {
        speichern.disabled = false; if (!ok) return;
        toast(leer ? "Korrektur entfernt." : "Korrektur gespeichert, alle sehen sie sofort.", "gut");
        korrekturenLaden(false).then(function () { zeigeSpiel(kennungVon(s)); });
      });
    });
    zw.appendChild(speichern);
    if (s.manuell) { var loesch = document.createElement("button"); loesch.type = "button"; loesch.style.color = "var(--rot)"; loesch.textContent = "Spiel löschen"; loesch.addEventListener("click", function weiter() {
      if (!gefragt(weiter, this, arguments)("Dieses vom Betreiber angelegte Spiel löschen? Es verschwindet für alle (Kalender beim nächsten Lauf).")) return;
      window.Mitglieder.spielManuellLoeschen(kennungVon(s).slice(2)).then(function (ok) { if (!ok) return; toast("Spiel gelöscht.", "gut"); location.hash = "plan"; setTimeout(function () { location.reload(); }, 400); });
    }); zw.appendChild(loesch); }
    if (s.korrektur && !s.manuell) { var weg = document.createElement("button"); weg.type = "button"; weg.textContent = "Korrektur entfernen"; weg.addEventListener("click", function () {
      window.Mitglieder.korrekturSpeichern(kennungVon(s), null).then(function (ok) { if (!ok) return; toast("Korrektur entfernt.", "gut"); korrekturenLaden(false).then(function () { zeigeSpiel(kennungVon(s)); }); });
    }); zw.appendChild(weg); }
    box.appendChild(zw);
  }

  // Fassung 371: krank, ein Kollege uebernimmt. esrw.de traegt das oft
  // nicht mehr um - dann stand das Spiel weiter bei dem, der abgesagt hat:
  // auf Start, im Kalender, im Push und in der Abrechnung. Hier wird daraus
  // eine Gespann-Korrektur wie unter "Korrigieren", nur ohne das Formular:
  // die eigene Zeile bekommt den neuen Namen, die Rolle bleibt. Hing am
  // Spiel schon eine Rechnung, fragt das Blatt danach, wohin ihre Nummer
  // soll (rechnungBeimAbgeben in mitglieder.js).
  function spielAbgeben(s, vorher) {
    var kennung = kennungVon(s), d = new Date(s.beginn);
    var ich = (s.besetzung || []).filter(function (b) { return b.slug === profil.slug; })[0];
    if (!ich) return;
    function lesbar(name) { return String(name || "").split(",").reverse().join(" ").trim(); }
    function zeile(wert, titel, rechts, p, unter) {
      var z = document.createElement("button"); z.type = "button"; z.className = "falt-kopf"; z._wert = wert;
      if (p) {
        var av = document.createElement("i"); av.className = "avatar"; av.textContent = initialen(p.name || p.slug);
        av.style.backgroundColor = farbeFuer(p.slug); av.setAttribute("data-slug", p.slug); bildAnwenden(av, p.slug); z.appendChild(av);
      }
      var b = document.createElement("b"); b.textContent = titel; z.appendChild(b);
      if (unter) { b.className = "mit-unter"; var u = document.createElement("small"); u.textContent = amStueck(unter); b.appendChild(u); }
      if (rechts) { var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = rechts; z.appendChild(w); }
      return z;
    }
    // Fassung 374: sortiert wie "Ersatz finden" - wer es schafft und nah
    // wohnt, steht oben, wer zur selben Zeit pfeift, unten. Waehlen laesst
    // sich trotzdem jeder.
    function waehlen(o) {
      var wahl = ersatzKandidaten(s, { slug: profil.slug }, o).map(function (r) {
        return zeile({ slug: r.person.slug, name: r.person.name }, lesbar(r.person.name), ersatzKurz(r), r.person, ersatzTag(r));
      });
      var fremd = zeile("_name", "Steht nicht in der Liste", ""); fremd._immer = true; wahl.push(fremd);
      return nachfrage({ titel: "Wer übernimmt?", text: amStueck(s.paarung + " · " + datumKurz(d) + " " + uhr(d) + " Uhr"),
        suche: "Name suchen", ja: false, wahl: wahl });
    }
    // Die Rechnung schon jetzt nachsehen - bis zur Antwort ist sie da
    var plan = ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      return st.eingerichtet && st.session && window.Mitglieder.rechnungBeimAbgeben ? window.Mitglieder.rechnungBeimAbgeben(kennung, s.beginn) : null;
    }).catch(function () { return null; });
    var neu = null;
    (vorher ? Promise.resolve(vorher) : ersatzDatenHolen(s.beginn).then(waehlen))
      .then(function (wer) {
        if (!wer || wer === true) return null;
        if (wer !== "_name") return wer;
        return nachfrage({ titel: "Wer übernimmt?", text: "Der Name, wie er auf esrw.de steht.", ja: "Weiter",
          eingabe: { platzhalter: "Nachname, Vorname", max: 80, pruefen: function (v) { return v.trim().length > 2; } } })
          .then(function (n) { return n && n.trim() ? { slug: null, name: n.trim() } : null; });
      })
      .then(function (wer) {
        if (!wer) return false;
        neu = wer;
        return nachfrage({ titel: "An " + lesbar(neu.name) + " abgeben?",
          text: lesbar(neu.name) + " pfeift dann als " + (ich.rolle || "SR") + ". Bei dir verschwindet das Spiel aus Start, Plan, Kalender, Erinnerungen und Abrechnung."
            + (neu.slug ? " Bei " + vorname(neu.name) + " steht es ab sofort drin." : "")
            + "\n\nAuf esrw.de ändert sich dadurch nichts. Sag dem Obmann Bescheid.",
          ja: "Abgeben" });
      })
      .then(function (ok) {
        if (!ok) return;
        var besetzung = (s.besetzung || []).map(function (b) {
          // statt: fuer "Doch selbst pfeifen" (abgabeVonMir)
          return b.slug === profil.slug ? { slug: neu.slug, name: neu.name, rolle: b.rolle || "SR", statt: { slug: profil.slug, name: b.name } }
                                        : { slug: b.slug || null, name: b.name, rolle: b.rolle || "SR" };
        });
        return window.Mitglieder.korrekturSpeichern(kennung, { besetzung: besetzung }).then(function (gut) {
          if (!gut) { toast("Ging nicht. Bitte mit Netz noch einmal versuchen.", "warn"); return; }
          return plan.then(rechnungNachAbgabe).then(function (p) {
            return korrekturenLaden(false).then(function () {
              if (el("spiel")._kennung === kennung && location.hash.indexOf("#spiel/") === 0) zeigeSpiel(kennung);
              return abgegebenBlatt(s, neu, p);
            });
          });
        });
      });
  }
  // p kommt aus rechnungBeimAbgeben: { nummer, art, naechstes, ausfuehren }
  function rechnungNachAbgabe(p) {
    if (!p || p.art !== "offen") return p;
    var wahl = [], n = p.naechstes;
    function zeile(wert, titel, rechts) {
      var z = document.createElement("button"); z.type = "button"; z.className = "falt-kopf"; z._wert = wert;
      var b = document.createElement("b"); b.textContent = titel; z.appendChild(b);
      var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = rechts; z.appendChild(w);
      return z;
    }
    // Fassung 372: loeschen gibt die Nummer wieder frei. Hat das naechste
    // Spiel schon eine Rechnung, rueckt die auf - so kommt die Nummer auch
    // dann aufs naechste Spiel.
    var l = p.loeschen || { ruecken: [] }, r0 = l.ruecken[0];
    if (n) wahl.push(zeile("umschreiben", "Aufs nächste Spiel", datumKurz(new Date(n.beginn))));
    wahl.push(zeile("loeschen", "Rechnung löschen", l.ruecken.length ? "spätere rücken auf" : l.luecke ? "Nr. bleibt eine Lücke" : "Nr. wird wieder frei"));
    wahl.push(zeile("entfaellt", "Rechnung entfällt", "liegt schon beim Verein"));
    var rat = n ? " Am einfachsten geht ihre Nummer auf dein nächstes Spiel (" + amStueck(n.paarung) + "), dann hat die Reihe keine Lücke."
      : r0 ? " Löschst du sie, rücken deine späteren Rechnungen eine Nummer auf (" + r0.alt + " wird " + r0.neu + "), dann hat die Reihe keine Lücke."
      : !l.luecke ? " Löschst du sie, bekommt die nächste Rechnung ihre Nummer."
      : "";
    return nachfrage({ titel: "Rechnung " + p.nummer,
      text: "Sie gehört zum abgegebenen Spiel." + rat + "\n\nLiegt sie schon beim Verein, nimm „entfällt“: dann bleibt sie mit ihrer Nummer stehen.",
      ja: false, nein: "So lassen", wahl: wahl })
      .then(function (weg) {
        if (!weg || weg === true) return p;
        return p.ausfuehren(weg).then(function (ok) { p.gemacht = ok ? weg : null; return p; });
      });
  }
  function abgegebenBlatt(s, neu, p) {
    var wer = String(neu.name || "").split(",").reverse().join(" ").trim(), d = new Date(s.beginn);
    var text = wer + " pfeift jetzt " + amStueck(s.paarung) + ".";
    // datumKurz endet mit dem Punkt des Monats, der schliesst auch den Satz
    if (p && p.gemacht === "umschreiben") text += " Rechnung " + p.nummer + " gehört jetzt zum Spiel am " + datumKurz(new Date(p.naechstes.beginn))
      + (p.anschrift ? "" : " Die Anschrift des Vereins fehlt noch (Abrechnung → Vereine).");
    else if (p && p.gemacht === "entfaellt") text += " Rechnung " + p.nummer + " entfällt.";
    else if (p && p.gemacht === "loeschen" && p.geloescht) text += " " + (p.geloescht.umbenannt.length
      ? "Rechnung " + p.nummer + " ist gelöscht. " + p.geloescht.umbenannt.map(function (u) { return u.alt + " heißt jetzt " + u.neu; }).join(", ") + ", lade deren PDF neu."
      : "Rechnung " + p.nummer + " ist gelöscht" + (p.geloescht.frei === p.nummer ? ", die nächste Rechnung bekommt wieder ihre Nummer." : "."));
    else if (p && p.art === "bezahlt") text += " Rechnung " + p.nummer + " ist schon bezahlt und bleibt, wie sie ist.";
    else if (p && p.art === "buendel") text += " Rechnung " + p.nummer + " hat noch weitere Spiele und bleibt, wie sie ist. Sieh sie dir unter Abrechnung an.";
    else if (p && p.art === "offen") text += " Rechnung " + p.nummer + " bleibt, wie sie ist.";
    text += "\n\nSagt " + vorname(neu.name) + " doch ab: auf der Spielseite „Doch selbst pfeifen“.";
    var gruss = profil.name ? String(profil.name).split(",").reverse().join(" ").trim() : "";
    return Promise.resolve(window.Mitglieder.obmann ? window.Mitglieder.obmann() : null).catch(function () { return null; }).then(function (an) {
      var mail = document.createElement("a"); mail.className = "falt-kopf";
      mail.href = "mailto:" + encodeURIComponent(an || "") + "?subject=" + encodeURIComponent("Spiel " + datumKurz(d) + " " + s.paarung)
        + "&body=" + encodeURIComponent("Hallo,\n\nich kann mein Spiel nicht pfeifen:\n" + spielText(s) + "\n\n" + wer + " übernimmt. Bitte auf esrw.de umtragen.\n\nViele Grüße\n" + gruss);
      var mb = document.createElement("b"); mb.textContent = "Obmann Bescheid sagen"; mail.appendChild(mb); mail.appendChild(ikone("i-bell"));
      var teil = document.createElement("button"); teil.type = "button"; teil.className = "falt-kopf"; teil._wert = "teilen";
      var tb = document.createElement("b"); tb.textContent = "Spieldaten an " + vorname(neu.name) + " schicken"; teil.appendChild(tb); teil.appendChild(ikone("i-teilen"));
      // Im Tipp selbst teilen - nach dem Schliessen gilt er nicht mehr als Tipp
      teil.addEventListener("click", function () {
        var t = "Danke fürs Übernehmen!\n\n" + spielText(s);
        if (navigator.share) navigator.share({ text: t }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("Spieldaten kopiert ✓", "gut"); }, function () { kopierBlatt("Spiel", t); });
        else kopierBlatt("Spiel", t);
      });
      return nachfrage({ titel: "Abgegeben ✓", text: text, ja: false, nein: "Fertig", wahl: [mail, teil] });
    });
  }

  // Gespann aendern: die Zeilen stehen im selben Formular wie Halle und
  // Anstoss, werden aber getrennt gespeichert - eine Korrektur an der
  // Uhrzeit soll das Gespann nicht anfassen und umgekehrt.
  function gespannFormular(s, form) {
    var kor = korrekturen[kennungVon(s)] || {};
    var vomBetreiber = !!(kor.besetzung && kor.besetzung.length);
    var lbl = document.createElement("label");
    lbl.textContent = "Gespann";
    if (vomBetreiber) { var mk = document.createElement("span"); mk.className = "merkzeichen gut"; mk.style.marginLeft = "8px"; mk.textContent = "vom Betreiber"; lbl.appendChild(mk); }
    form.appendChild(lbl);

    var stand = (vomBetreiber ? kor.besetzung : (s._origBesetzung || s.besetzung || []))
      .map(function (b) { return { slug: b.slug || null, name: b.name, rolle: b.rolle || "SR" }; });
    var liste = document.createElement("div"); liste.className = "gespann-form";
    form.appendChild(liste);

    function zeichnen() {
      liste.innerHTML = "";
      stand.forEach(function (b, i) {
        var z = document.createElement("div"); z.className = "gespann-zeile";
        var wahl = document.createElement("select"); wahl.className = "mg-select";
        var leer = document.createElement("option"); leer.value = ""; leer.textContent = "Kollege wählen";
        wahl.appendChild(leer);
        (daten.personen || []).forEach(function (p) {
          var o = document.createElement("option"); o.value = p.slug; o.textContent = p.name;
          if (b.slug === p.slug) o.selected = true;
          wahl.appendChild(o);
        });
        if (!b.slug && b.name) { var fremd = document.createElement("option"); fremd.value = "_fremd"; fremd.textContent = b.name; fremd.selected = true; wahl.appendChild(fremd); }
        wahl.addEventListener("change", function () {
          var p = personMit(wahl.value);
          stand[i] = { slug: p ? p.slug : null, name: p ? p.name : (wahl.value === "_fremd" ? b.name : ""), rolle: stand[i].rolle };
        });
        z.appendChild(wahl);
        var rolle = document.createElement("select"); rolle.className = "mg-select gespann-rolle";
        [["SR", "SR"], ["HSR", "HSR"], ["LSR", "LSR"]].forEach(function (r) {
          var o = document.createElement("option"); o.value = r[0]; o.textContent = r[1];
          if (b.rolle === r[0]) o.selected = true; rolle.appendChild(o);
        });
        rolle.addEventListener("change", function () { stand[i].rolle = rolle.value; });
        z.appendChild(rolle);
        var weg = document.createElement("button"); weg.type = "button"; weg.className = "textknopf";
        weg.textContent = "\u00d7"; weg.title = "Zeile entfernen";
        weg.addEventListener("click", function () { stand.splice(i, 1); zeichnen(); });
        z.appendChild(weg);
        liste.appendChild(z);
      });
      var dazu = document.createElement("button"); dazu.type = "button"; dazu.className = "textknopf";
      dazu.textContent = "+ Schiedsrichter";
      dazu.addEventListener("click", function () { stand.push({ slug: null, name: "", rolle: stand.length >= 2 ? "LSR" : "SR" }); zeichnen(); });
      liste.appendChild(dazu);

      var zw = document.createElement("div"); zw.className = "zweit"; zw.style.marginTop = "6px";
      var sp = document.createElement("button"); sp.type = "button"; sp.className = "anfrage";
      sp.textContent = "Gespann speichern";
      sp.addEventListener("click", function () {
        var fertig = stand.filter(function (b) { return b.slug || b.name; });
        if (!fertig.length) { toast("Mindestens ein Schiedsrichter.", "warn"); return; }
        sp.disabled = true;
        window.Mitglieder.korrekturSpeichern(kennungVon(s), { besetzung: fertig }).then(function (ok) {
          sp.disabled = false; if (!ok) return;
          toast("Gespann gespeichert. Es gilt auch nach dem nächsten Lauf von esrw.de.", "gut");
          korrekturenLaden(false).then(function () { zeigeSpiel(kennungVon(s)); });
        });
      });
      zw.appendChild(sp);
      if (vomBetreiber) {
        var zurueck = document.createElement("button"); zurueck.type = "button";
        zurueck.textContent = "Wieder von esrw.de";
        zurueck.title = "Deine Besetzung verwerfen, ab dem nächsten Lauf gilt wieder esrw.de";
        zurueck.addEventListener("click", function weiter() {
          if (!gefragt(weiter, this, arguments)("Dein Gespann verwerfen? Ab dem nächsten Lauf gilt wieder, was auf esrw.de steht.")) return;
          window.Mitglieder.korrekturSpeichern(kennungVon(s), { besetzung: null }).then(function (ok) {
            if (!ok) return;
            toast("Freigegeben, esrw.de gilt wieder.", "gut");
            korrekturenLaden(false).then(function () { zeigeSpiel(kennungVon(s)); });
          });
        });
        zw.appendChild(zurueck);
      }
      liste.appendChild(zw);
      var hin = document.createElement("p"); hin.className = "meta"; hin.style.margin = "6px 0 0";
      hin.textContent = vomBetreiber
        ? "Diese Besetzung gilt, auch wenn esrw.de etwas anderes meldet."
        : "Gespeichert gilt dein Gespann dauerhaft, bis du es wieder freigibst.";
      liste.appendChild(hin);
    }
    zeichnen();
  }

  // -------------------------------------------------------- Dashboard-Kacheln

  // Die Woche ab Montag mo, aufbereitet ohne DOM: sieben Tage mit den
  // eigenen Spielen und wer dabei ist. Steht so in der Luke, damit der
  // Test die Woche nachrechnen kann.
  function wocheDaten(p, mo) {
    var ende = tagePlus(mo, 7), tage = [], mit = {}, reihe = [], anzahl = 0;
    for (var i = 0; i < 7; i++) tage.push({ datum: tagePlus(mo, i), spiele: [] });
    (p.spiele || []).forEach(function (s) {
      var d = new Date(s.beginn);
      if (d < mo || d >= ende || istGeloescht(s)) return;
      tage[(d.getDay() + 6) % 7].spiele.push(s); anzahl++;
      (s.gespann || []).forEach(function (b) {
        if (!b.slug || b.slug === p.slug || mit[b.slug]) return;
        mit[b.slug] = 1; reihe.push(b.name);
      });
    });
    tage.forEach(function (t) { t.spiele.sort(function (a, b) { return new Date(a.beginn) - new Date(b.beginn); }); });
    return { tage: tage, anzahl: anzahl, mit: reihe };
  }
  function vornamen(namen) {
    var v = namen.map(vorname), oft = {};
    v.forEach(function (x) { oft[x] = (oft[x] || 0) + 1; });
    // Zwei Max in einer Woche: "Max M. und Max K." statt "Max und Max"
    return v.map(function (x, i) { return oft[x] > 1 ? x + " " + String(namen[i]).trim().charAt(0) + "." : x; });
  }
  function mitText(namen) {
    if (!namen.length) return "";
    var v = vornamen(namen);
    return v.length <= 3 ? v.slice(0, -1).join(", ") + (v.length > 1 ? " und " : "") + v[v.length - 1]
                         : v.slice(0, 2).join(", ") + " und " + (v.length - 2) + " weitere";
  }
  // Die Woche auf einen Blick: Mo bis So, je Tag die eigenen Spiele als
  // farbige Marke mit Uhrzeit, darueber ein Satz, wie voll die Woche ist
  // und mit wem. Pfeile blaettern eine Woche zurueck und vier vor; der
  // Spielplan hat die ganze Woche fuer alle.
  // Eine Zeile Persoenliches ueber der Kopfkarte: Gruss zur Tageszeit und
  // in einem Satz, wie die Lage ist. Nur auf der eigenen Startseite.
  function grussText(jetzt, name, spiele) {
    var h = jetzt.getHours();
    var gruss = h >= 5 && h < 11 ? "Guten Morgen" : h >= 17 && h < 23 ? "Guten Abend" : "Hallo";
    var heute = new Date(jetzt); heute.setHours(0, 0, 0, 0);
    var kommend = (spiele || []).filter(function (s) { return !s.vergangen && new Date(s.beginn) >= jetzt; })
      .sort(function (a, b) { return new Date(a.beginn) - new Date(b.beginn); });
    // Fassung 336: Laeuft das Spiel schon, stand hier "Naechstes Spiel in
    // 9 Tagen" ueber einer Kopfkarte mit "Spiel laeuft" - beides am selben Abend.
    var laeuft = (spiele || []).filter(function (s) {
      var b = new Date(s.beginn); return !s.vergangen && b <= jetzt && jetzt - b < 3 * 3600000;
    })[0];
    var lage;
    if (laeuft) lage = "Dein Spiel läuft gerade.";
    else if (!kommend.length) lage = "Gerade keine Einteilung.";
    else {
      var tage = Math.round((new Date(kommend[0].beginn).setHours(0, 0, 0, 0) - heute) / 86400000);
      lage = tage <= 0 ? "Heute ist Spieltag. Gute Fahrt!" : tage === 1 ? "Morgen ist Spieltag."
        : "Nächstes Spiel in " + tage + " Tagen.";
      var woche = kommend.filter(function (s) { return new Date(s.beginn) < tagePlus(heute, 7); }).length;
      if (woche > 1) lage += " " + woche + " Spiele in den nächsten 7 Tagen.";
    }
    return { gruss: gruss + (name ? ", " + name : ""), lage: lage };
  }
  function zeigeGruss(p, meins) {
    var box = el("gruss"); if (!box) return;
    box.classList.toggle("versteckt", !meins || startEinstellung("ruhig"));
    if (!meins) return;
    var g = grussText(new Date(), vorname(p.name), p.spiele);
    box.innerHTML = "";
    var b = document.createElement("b"); b.textContent = g.gruss; box.appendChild(b);
    // Fassung 342: "Naechstes Spiel in 8 Tagen." stand direkt ueber der
    // Kopfkarte mit "IN 8 TAGEN" - nur der Satz ohne Zusatz faellt weg.
    if (/^Nächstes Spiel in \d+ Tagen\.$/.test(g.lage)) return;
    var sm = document.createElement("small"); sm.textContent = g.lage; box.appendChild(sm);
  }
  // Wer mit wem im Auto sitzt, aus den Eintraegen von "Zusammen fahren"
  function autoText(eintraege) {
    var ich = profil && profil.slug;
    if (!ich) return "";
    var mein = eintraege.filter(function (m) { return m.slug === ich; })[0];
    if (mein && mein.art === "biete" && (mein.zusagen || []).length) return "Im Auto: nimmst " + mitText(mein.zusagen.map(function (z) { return z.name; })) + " mit";
    var bei = eintraege.filter(function (m) { return m.art === "biete" && (m.zusagen || []).some(function (z) { return z.slug === ich; }); })[0];
    if (bei) return "Im Auto: fährst bei " + vorname(bei.name) + " mit";
    if (mein && mein.art === "biete") return "Bietest Plätze an";
    if (mein && mein.art === "suche") return "Suchst eine Mitfahrt";
    return "";
  }
  var wochenVersatz = 0;
  function zeigeWochenkarte(p, meins) {
    var box = el("wochenkarte"); if (!box) return;
    box.innerHTML = ""; box.className = "versteckt";
    if (!meins || !startEinstellung("wochenkarte")) return;
    box.className = "karte wochenkarte";
    // Waagrecht wischen blaettert die Woche - und nicht die Reiter unten
    box.setAttribute("data-eigenes-wischen", "1");
    box._blaettern = function (r) {
      var n = wochenVersatz + r;
      if (n < -1 || n > 4) return;
      wochenVersatz = n; box._richtung = r;
      zeigeWochenkarte(p, meins);
    };
    if (!box._wisch && "ontouchstart" in window) {
      box._wisch = true;
      var wx = 0, wy = 0, wan = false;
      box.addEventListener("touchstart", function (e) {
        wan = e.touches.length === 1; if (!wan) return;
        wx = e.touches[0].clientX; wy = e.touches[0].clientY;
      }, { passive: true });
      box.addEventListener("touchend", function (e) {
        if (!wan) return; wan = false;
        var t = e.changedTouches[0], dx = t.clientX - wx, dy = t.clientY - wy;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        box._gewischt = Date.now();
        if (box._blaettern) box._blaettern(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var mo = tagePlus(heute, -((heute.getDay() + 6) % 7) + 7 * wochenVersatz);
    var w = wocheDaten(p, mo);
    var kopf = document.createElement("div"); kopf.className = "wk-kopf";
    var h4 = document.createElement("h4");
    var titel = wochenVersatz === 0 ? "Diese Woche" : wochenVersatz === 1 ? "Nächste Woche" : wochenVersatz === -1 ? "Letzte Woche" : "In " + wochenVersatz + " Wochen";
    h4.appendChild(document.createTextNode(titel));
    var sm = document.createElement("small");
    sm.textContent = "KW " + kalenderwoche(mo) + " · " + mo.getDate() + "." + (mo.getMonth() + 1) + ". – " + tagePlus(mo, 6).getDate() + "." + (tagePlus(mo, 6).getMonth() + 1) + ".";
    h4.appendChild(sm); kopf.appendChild(h4);
    var lg = document.createElement("button"); lg.type = "button"; lg.className = "rund wk-nav wk-legende"; lg.setAttribute("aria-label", "Farben erklärt");
    lg.appendChild(ikone("i-info")); lg.addEventListener("click", farbLegende); kopf.appendChild(lg);
    [["‹", -1, "Woche zurück"], ["›", 1, "Woche vor"]].forEach(function (n) {
      var b = document.createElement("button"); b.type = "button"; b.className = "rund wk-nav"; b.textContent = n[0];
      b.setAttribute("aria-label", n[2]);
      b.disabled = (n[1] < 0 && wochenVersatz <= -1) || (n[1] > 0 && wochenVersatz >= 4);
      b.addEventListener("click", function () { box._blaettern(n[1]); });
      kopf.appendChild(b);
    });
    box.appendChild(kopf);
    var satz = document.createElement("p"); satz.className = "wk-satz";
    if (w.anzahl) {
      // Mit wem, steht bei jedem kommenden Spiel ohnehin. Nur die letzte
      // Woche hat keine Zeilen darunter.
      satz.textContent = w.anzahl + (w.anzahl === 1 ? " Spiel" : " Spiele") + (wochenVersatz < 0 && w.mit.length ? " · mit " + mitText(w.mit) : "");
    } else {
      var naechstes = (p.spiele || []).filter(function (s) { return new Date(s.beginn) >= tagePlus(mo, 7) && !istGeloescht(s); })[0];
      satz.textContent = "Frei" + (naechstes ? " · nächstes Spiel am " + datumKurz(new Date(naechstes.beginn)) : "");
    }
    box.appendChild(satz);
    var raster = document.createElement("div"); raster.className = "wk-tage" + (box._richtung ? (box._richtung > 0 ? " rein-rechts" : " rein-links") : "");
    box._richtung = 0;
    w.tage.forEach(function (t) {
      var hat = t.spiele.length;
      var z = document.createElement(hat ? "button" : "div");
      z.className = "wk-tag" + (t.datum.getTime() === heute.getTime() ? " heute" : "") + (t.datum < heute ? " war" : "") + (hat ? " hat" : "");
      if (hat) {
        z.type = "button";
        z.setAttribute("aria-label", datumKurz(t.datum) + ": " + t.spiele.map(function (s) { return uhr(new Date(s.beginn)) + " Uhr " + s.paarung; }).join(", "));
        z.addEventListener("click", function () {
          if (Date.now() - (box._gewischt || 0) < 500) return;   // Ende eines Wischers, kein Tipp
          if (hat === 1) { location.hash = "spiel/" + encodeURIComponent(kennungVon(t.spiele[0])); return; }
          planModusEinmal = "woche"; planWocheStart = mo; location.hash = "plan";
        });
      }
      var wt = document.createElement("span"); wt.textContent = wochentag[t.datum.getDay()]; z.appendChild(wt);
      var nr = document.createElement("b"); nr.textContent = t.datum.getDate(); z.appendChild(nr);
      t.spiele.slice(0, 2).forEach(function (s) {
        var m = document.createElement("i"); m.className = "wk-spiel" + (istAbgesagt(kennungVon(s)) ? " abgesagt" : "");
        if (s.liga) { var f = ligaFarbe(s.liga); m.style.background = f.bg; m.style.color = f.fg; }
        m.textContent = uhr(new Date(s.beginn)); z.appendChild(m);
      });
      if (hat > 2) { var mehr = document.createElement("i"); mehr.className = "wk-spiel wk-mehr"; mehr.textContent = "+" + (hat - 2); z.appendChild(mehr); }
      raster.appendChild(z);
    });
    box.appendChild(raster);
    // Darunter je kommendes Spiel eine Zeile: wann losfahren und mit wem
    // im Auto. Die Abfahrt kommt aus der gemerkten Strecke (Konto), die
    // Mitfahrten aus "Zusammen fahren" - beides nachgereicht.
    // Das naechste Spiel steht schon auf der grossen Karte, mit allem, was
    // hier stuende.
    var kommende = [], oben = el("held")._spiel;
    w.tage.forEach(function (t) { t.spiele.forEach(function (s) {
      if (new Date(s.beginn) >= new Date() && !istAbgesagt(kennungVon(s)) && !(oben && kennungVon(oben) === kennungVon(s))) kommende.push(s);
    }); });
    if (kommende.length) {
      var fahrten = document.createElement("div"); fahrten.className = "wk-fahrten";
      kommende.slice(0, 4).forEach(function (s) {
        var d = new Date(s.beginn);
        var a = document.createElement("a"); a.className = "wk-fahrt"; a.href = "#spiel/" + encodeURIComponent(kennungVon(s));
        var links = document.createElement("span");
        var oben = document.createElement("b"); oben.textContent = wochentag[d.getDay()] + " " + uhr(d) + " · " + (s.halle || s.paarung);
        var unten = document.createElement("small");
        var mitWem = (s.gespann || []).filter(function (g) { return g.slug !== p.slug; }).map(function (g) { return vorname(g.name); });
        unten.textContent = "Treffpunkt " + uhr(new Date(s.treffpunkt)) + (mitWem.length ? " · mit " + mitWem.join(", ") : "");
        links.appendChild(oben); links.appendChild(unten); a.appendChild(links);
        var pf = document.createElement("span"); pf.className = "pfeil"; pf.textContent = "›"; a.appendChild(pf);
        fahrten.appendChild(a);
        a._unten = unten; a._spiel = s;
      });
      box.appendChild(fahrten);
      if (sitzungVorhanden()) {
        var zeilen = [].slice.call(fahrten.children);
        ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
          if (!st.eingerichtet || !st.session) return;
          zeilen.forEach(function (z) {
            wegZumSpiel(z._spiel).then(function (roh) {
              if (!roh || !roh.minuten || !z.isConnected) return;
              var ab = new Date(new Date(z._spiel.treffpunkt).getTime() - mitPuffer(roh).minuten * 60000);
              z._unten.textContent = (roh.von ? "Weiterfahrt " : "Losfahren ") + uhr(ab) + " · " + z._unten.textContent;
            }).catch(function () {});
          });
          if (!funktion("mitfahren") || !window.Mitglieder.mitfahrtenFuer) return;
          return window.Mitglieder.mitfahrtenFuer(kommende).then(function (mf) {
            if (!mf) return;
            zeilen.forEach(function (z) {
              var t = autoText(mf[kennungVon(z._spiel)] || []);
              if (!t || !z.isConnected) return;
              var auto = document.createElement("small"); auto.className = "wk-auto"; auto.textContent = t;
              z.firstChild.appendChild(auto);
            });
          });
        }).catch(function () {});
      }
    }
    var fuss = document.createElement("div"); fuss.className = "wk-fuss";
    // Wer die Woche ansieht, denkt an die naechsten: Freischaltung im Portal
    var fr = document.createElement("a"); fr.href = FREISCHALTUNG_URL; fr.target = "_blank"; fr.rel = "noopener";
    fr.className = "textknopf wk-frei"; fr.textContent = "Termine freischalten ↗"; fr.title = "Zeiten im ESRW-Portal eintragen";
    fuss.appendChild(fr);
    var zum = document.createElement("a"); zum.href = "#plan"; zum.className = "textknopf"; zum.textContent = "Woche im Spielplan ›";
    zum.addEventListener("click", function () { planModusEinmal = "woche"; planWocheStart = mo; });
    fuss.appendChild(zum); box.appendChild(fuss);
  }

  // Den Wochenstreifen gibt es nicht mehr - die Wochenkarte darunter
  // zeigt dieselben sieben Tage mit mehr Inhalt (Fassung 313).
  function zeigeStartWoche() { el("start-woche").classList.add("versteckt"); }

  // Jedes Suchfeld bekommt ein X zum Leeren - auch die, die mitglieder.js
  // spaeter baut. Das eingebaute von iOS/Chrome erscheint nicht ueberall
  // und ist kaum zu treffen; es wird per CSS ausgeblendet.
  function suchX(f) {
    if (!f || f._mitX || !f.parentNode) return;
    f._mitX = true;
    var huelle = document.createElement("span"); huelle.className = "such-feld";
    f.parentNode.insertBefore(huelle, f); huelle.appendChild(f);
    var x = document.createElement("button"); x.type = "button"; x.className = "such-x"; x.setAttribute("aria-label", "Suche leeren");
    x.textContent = "✕";
    function stand() { huelle.classList.toggle("hat-text", !!f.value); }
    x.addEventListener("mousedown", function (ev) { ev.preventDefault(); });   // Fokus bleibt im Feld
    x.addEventListener("click", function () {
      f.value = ""; stand();
      f.dispatchEvent(new Event("input", { bubbles: true }));
      f.dispatchEvent(new Event("change", { bubbles: true }));
      f.focus();
    });
    ["input", "change", "focus", "search"].forEach(function (n) { f.addEventListener(n, stand); });
    huelle.appendChild(x); stand();
  }
  function suchfelderMitX(wurzel) {
    if (!wurzel || !wurzel.querySelectorAll) return;
    if (wurzel.matches && wurzel.matches('input[type="search"]')) suchX(wurzel);
    Array.prototype.forEach.call(wurzel.querySelectorAll('input[type="search"]'), suchX);
  }
  suchfelderMitX(document.body);
  if (window.MutationObserver) new MutationObserver(function (liste) {
    liste.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) suchfelderMitX(n); }); });
  }).observe(document.body, { childList: true, subtree: true });

  // Vertretungs-Radar: fremde Gesuche und unbesetzte Spiele, die zu dir passen
  function zeigeRadar(p) {
    var ziel = el("radar"); ziel.innerHTML = "";
    if (!profil || profil.slug !== p.slug || !sitzungVorhanden()) return;
    var lauf = ziel._lauf = {};
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.radar() : null; })
      .then(function (r) {
        if (!r || ziel._lauf !== lauf) return;
        var meineTage = {}; p.spiele.forEach(function (s) { if (!s.vergangen) meineTage[new Date(s.beginn).toDateString()] = 1; });
        function passt(beginn) {
          var d = new Date(beginn), tag = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
          return r.sperren[tag] !== "nein" && !meineTage[d.toDateString()];
        }
        var treffer = [];
        r.gesuche.forEach(function (g) {
          if (!passt(g.beginn)) return;
          var k = daten.hallen && daten.hallen[g.halle], km = k && r.heimat ? Math.round(kmZwischen(k, r.heimat)) : null;
          if (km !== null && km > 60) return;
          treffer.push({ art: "gesuch", g: g, km: km, beginn: g.beginn });
        });
        (daten.spiele || []).forEach(function (s) {
          if (s.vergangen || s.besetzung.length || !passt(s.beginn)) return;
          var k = daten.hallen && daten.hallen[s.halle], km = k && r.heimat ? Math.round(kmZwischen(k, r.heimat)) : null;
          if (km === null || km > 40) return;
          treffer.push({ art: "offen", s: s, km: km, beginn: s.beginn });
        });
        if (!treffer.length) return;
        treffer.sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
        var box = document.createElement("div"); box.className = "karte radar";
        var hh = document.createElement("h4"); hh.appendChild(ikone("i-swap")); hh.appendChild(document.createTextNode("Vertretungs-Radar")); box.appendChild(hh);
        var hint = document.createElement("p"); hint.className = "meta"; hint.style.margin = "0 0 6px";
        hint.textContent = "Gesuche der Kollegen und unbesetzte Spiele in deiner Nähe an Tagen, an denen du frei bist.";
        box.appendChild(hint);
        treffer.slice(0, 5).forEach(function (t) {
          var z = document.createElement("div"); z.className = "kandidat";
          var kopf = document.createElement("div"); kopf.className = "kandidat-kopf";
          var d = new Date(t.beginn);
          var links = document.createElement("span"); links.style.minWidth = "0";
          var b = document.createElement("b"); b.textContent = datumKurz(d) + " " + uhr(d) + " · " + (t.art === "gesuch" ? (t.g.liga ? t.g.liga + " " : "") + t.g.paarung : (t.s.liga ? t.s.liga + " " : "") + t.s.paarung);
          links.appendChild(b); kopf.appendChild(links);
          if (t.art === "gesuch") {
            var kn = document.createElement("button"); kn.type = "button"; kn.className = "anfrage"; kn.textContent = r.meineAngebote[t.g.id] ? "gemeldet ✓" : "Ich kann";
            kn.disabled = !!r.meineAngebote[t.g.id];
            kn.addEventListener("click", function () { window.Mitglieder.angebotMachen(t.g.id).then(function (ok) { if (ok) { kn.textContent = "gemeldet ✓"; kn.disabled = true; } }); });
            kopf.appendChild(kn);
          } else {
            var a = document.createElement("a"); a.className = "anfrage"; a.href = "#spiel/" + encodeURIComponent(kennungVon(t.s)); a.textContent = "Ansehen"; kopf.appendChild(a);
          }
          z.appendChild(kopf);
          var meta = document.createElement("div"); meta.className = "meta";
          meta.textContent = (t.art === "gesuch" ? t.g.name + " sucht Ersatz · " + (t.g.halle || "?") : "Noch unbesetzt auf esrw.de · " + (t.s.halle || "?")) + (t.km !== null ? " · ~" + t.km + " km" : "");
          z.appendChild(meta); box.appendChild(z);
        });
        ziel.appendChild(box);
      }).catch(function () {});
  }

  function zeigeUebersicht(p) {
    zeigeStartWoche(p);
    if (startEinstellung("radar") && funktion("tausch")) zeigeRadar(p); else el("radar").innerHTML = "";
    var ziel = el("uebersicht"); ziel.innerHTML = "";
    if (!profil || profil.slug !== p.slug || !sitzungVorhanden()) return;
    var lauf = ziel._lauf = {};
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { if (st.eingerichtet && st.session) return window.Mitglieder.zaehler(); })
      .then(function (z) {
        if (!z || ziel._lauf !== lauf) return;
        if (startEinstellung("termine") && funktion("info")) window.Mitglieder.termine().then(function (t) {
          if (!t || !t.length || ziel._lauf !== lauf) return;
          // Steht ein Termin unmittelbar bevor, bekommt er eine eigene Karte wie ein Spiel
          var heute0 = new Date(); heute0.setHours(0, 0, 0, 0);
          var naechster = t[0], dT = new Date(naechster.termin + "T00:00:00"), diffT = Math.round((dT - heute0) / 86400000);
          if (diffT >= 0 && diffT <= 3) {
            var tk = document.createElement("a"); tk.href = "#mitglieder/info"; tk.className = "karte termin-heute" + (diffT === 0 ? " jetzt" : "");
            var wann = document.createElement("div"); wann.className = "wann"; wann.textContent = (diffT === 0 ? "Heute" : diffT === 1 ? "Morgen" : "In " + diffT + " Tagen") + " · " + wochentag[dT.getDay()] + " " + dT.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); tk.appendChild(wann);
            var tt = document.createElement("div"); tt.className = "titel"; tt.appendChild(ikone("i-cal")); tt.appendChild(document.createTextNode(naechster.titel)); tk.appendChild(tt);
            var tm = document.createElement("div"); tm.className = "meta"; tm.textContent = "Termin vom Betreiber · Zu-/Absage unter Info ›"; tk.appendChild(tm);
            ziel.appendChild(tk);
            t = t.slice(1);
          }
          if (!t.length) return;
          var box = document.createElement("a"); box.href = "#mitglieder/info"; box.className = "termine-karte";
          var k = document.createElement("div"); k.className = "zahl karte"; k.style.textAlign = "left";
          var b = document.createElement("b"); b.textContent = "Nächste Termine"; k.appendChild(b);
          t.forEach(function (x) { var sp = document.createElement("span"); sp.textContent = x.termin.split("-").reverse().slice(0, 2).join(".") + ". · " + x.titel; sp.style.display = "block"; k.appendChild(sp); });
          box.appendChild(k); ziel.appendChild(box);
        });
        var pflege = "#mitglieder/admin";
        aufgabe("konten", z.wartend ? aufgabeZeile("i-user", "Konten freischalten", String(z.wartend), pflege, true) : null);
        aufgabe("probleme", z.probleme ? aufgabeZeile("i-info", "Gemeldete Probleme", String(z.probleme), pflege, true) : null);
        aufgabe("datenbank", z.datenbankText ? aufgabeZeile("i-shield", "Datenbank", "Schema einspielen", pflege, true) : null);
        if (funktion("admin_warnung") && betaSicht()) betriebPruefen(); else aufgabe("betrieb", null);
      }).catch(function () {});
  }

  // Hallen-Wiki, Kontakte, Fahrgemeinschaft, Notiz - nur angemeldet
  // "muster-max" -> "Muster, Max". Nur ein Notnagel: die Daten liefern
  // den Namen sonst mit.
  function namenAusSlug(slug) {
    if (!slug) return "";
    var t = String(slug).split("-").map(function (w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : w; });
    return t.length > 1 ? t.slice(0, -1).join(" ") + ", " + t[t.length - 1] : t[0];
  }

  function rollenName(rolle) {
    return (daten && daten.rollen && daten.rollen[rolle]) || { HSR: "Hauptschiedsrichter", LSR: "Linienrichter", SR: "Schiedsrichter" }[rolle] || rolle;
  }
  function rollenErklaerung(rolle) {
    return (rolle === "HSR" ? "Rote Binde: " : "Gestreift: ") + rollenName(rolle) + " (" + rolle + ")";
  }
  // Unter dem Gespann: welche Zeichen hier vorkommen, in einem Satz
  function rollenLegende(liste) {
    var da = {};
    (liste || []).forEach(function (p) { if (/^(HSR|LSR|SR)$/.test(p.rolle || "")) da[p.rolle] = 1; });
    var teile = [];
    if (da.HSR) teile.push(["HSR", "Rote Binde: " + rollenName("HSR")]);
    var gestreift = ["SR", "LSR"].filter(function (r) { return da[r]; }).map(rollenName);
    if (gestreift.length) teile.push([da.LSR ? "LSR" : "SR", "Gestreift: " + gestreift.join(" und ")]);
    return teile;
  }
  // Fassung 351: die Rolle als Zeichen - rote Binde fuer den
  // Hauptschiedsrichter, schwarz-weiss gestreift fuer Schieds- und
  // Linienrichter. Ein Tipp darauf sagt, was es heisst (statt zum Profil
  // zu springen).
  function rollenZeichen(rolle) {
    if (!/^(HSR|LSR|SR)$/.test(rolle || "")) return null;
    var rb = document.createElement("span"); rb.className = "rollen-band " + rolle;
    rb.setAttribute("role", "img"); rb.setAttribute("aria-label", rollenName(rolle));
    rb.title = rollenErklaerung(rolle);
    rb.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); toast(rollenErklaerung(rolle), ""); });
    return rb;
  }
  function chip(person, mitRolle, klasseExtra, mitVitrine) {
    var e = document.createElement(person.slug ? "a" : "span");
    e.className = "chip" + (profil && person.slug === profil.slug ? " ich" : "") + (klasseExtra ? " " + klasseExtra : "");
    if (person.slug) e.href = "#" + person.slug;
    var av = document.createElement("i"); av.className = "avatar"; av.textContent = initialen(person.name || person.slug);
    av.style.backgroundColor = farbeFuer(person.slug || person.name);
    if (person.slug) { av.setAttribute("data-slug", person.slug); bildAnwenden(av, person.slug); }
    e.appendChild(av);
    // Das Zeichen sitzt am Bild, das Kuerzel daneben faellt dafuer weg
    var rb = rollenZeichen(person.rolle); if (rb) e.appendChild(rb);
    // Fehlt der Name (eine Korrektur, die nur den Slug setzt), stand hier
    // wortwoertlich "undefined" auf der Spielseite
    e.appendChild(document.createTextNode(person.name || namenAusSlug(person.slug) || "ohne Namen"));
    if (mitRolle && person.rolle && !/^(HSR|LSR|SR)$/.test(person.rolle)) {
      var b = document.createElement("b"); b.className = person.rolle; b.textContent = person.rolle;
      b.title = (daten.rollen && daten.rollen[person.rolle]) || person.rolle; e.appendChild(b);
    }
    // Fassung 329: ausgestellte Abzeichen - nur in der Besetzung der
    // Spielseite, nicht auf jeder Karte im Plan
    var vz = mitVitrine && person.slug ? vitrineZeichen(person.slug) : null;
    if (vz) e.appendChild(vz);
    return e;
  }

  // ---------------------------------------------------------------- Held

  // Fassung 339: Sommerpause. Von Mai bis August steht oft wochenlang
  // nichts an - die Startseite war dann bis auf den Gruss leer, gerade
  // wenn Rueckblick, Jahresabschluss und Fahrtenbuch dran sind. Ab Juli
  // zaehlt die App schon die neue Saison (saison_von: Grenze 1. Juli),
  // deshalb nennt die Karte die Saison des letzten eigenen Spiels.
  function pausenLage(jetzt, spiele) {
    var kommt = (spiele || []).some(function (s) { return !s.vergangen && new Date(s.beginn) >= jetzt; });
    var m = jetzt.getMonth();
    if (kommt || m < 4 || m > 7) return null;
    var letzte = null;
    (spiele || []).forEach(function (s) { var b = new Date(s.beginn); if (b < jetzt && (!letzte || b > letzte)) letzte = b; });
    return { letzte: letzte, saison: letzte ? archivSaisonAus(letzte) : null,
             tage: letzte ? Math.floor((jetzt - letzte) / 86400000) : null };
  }
  function sommerpauseKarte(ziel, p) {
    var lage = pausenLage(new Date(), p.spiele);
    if (!lage || startEinstellung("ruhig")) return;
    var s = p.statistik || {};
    var n = 0;
    (s.je_saison || []).forEach(function (z) { if (z[0] === lage.saison) n = z[1]; });
    var k = document.createElement("div"); k.className = "karte sommerpause";
    var t = document.createElement("b"); t.className = "sp-titel"; t.textContent = "Sommerpause"; k.appendChild(t);
    var u = document.createElement("p"); u.className = "meta";
    u.textContent = (lage.saison && n ? "Deine Saison " + lage.saison + ": " + n + (n === 1 ? " Spiel" : " Spiele") + ". " : "")
      + "Sobald die ersten Einteilungen der neuen Saison auf esrw.de stehen, erscheinen sie hier"
      + (funktion("push") ? " und per Mitteilung." : ".");
    k.appendChild(u);
    var reihe = document.createElement("div"); reihe.className = "sp-knoepfe";
    function knopf(text, ikon, tun) {
      var b = document.createElement("button"); b.type = "button"; b.className = "reihe-knopf";
      b.appendChild(ikone(ikon));
      var sp = document.createElement("span"); var bb = document.createElement("b"); bb.textContent = text[0]; sp.appendChild(bb);
      var sm = document.createElement("small"); sm.textContent = text[1]; sp.appendChild(sm); b.appendChild(sp);
      var pf = document.createElement("span"); pf.className = "pfeil"; pf.textContent = "›"; b.appendChild(pf);
      b.addEventListener("click", tun); reihe.appendChild(b);
    }
    // Der Rueckblick bekommt die Saison mit - ab Juli ist daten.saison
    // schon die neue, leere
    if (n && funktion("statistik")) knopf(["Saison-Rückblick", "Deine Saison in ein paar Bildern"], "i-balken", function () { rueckblickStory(p, lage.saison); });
    if (funktion("abrechnung") && sitzungVorhanden()) knopf(["Abrechnung abschließen", "Offenes nachtragen, Jahresabschluss, Fahrtenbuch"], "i-euro",
      function () { location.hash = "mitglieder/abrechnung"; });
    if (funktion("statistik")) knopf(["Statistik", "Ligen, Hallen, Partner, alle Saisons"], "i-balken", function () { location.hash = "statistik"; });
    if (reihe.childNodes.length) k.appendChild(reihe);
    ziel.appendChild(k);
  }

  // Fassung 344: Zum Saisonstart und zur Playoff-Zeit gleitet ein Puck in
  // den Kopf der Startseite. Feste Fenster statt Spielplan: die Ligen
  // starten nicht am selben Tag, und ein Gruss muss nicht auf den Tag
  // stimmen. Weggetippt bleibt er bis zum naechsten Fenster weg.
  function saisonMotiv(d) {
    var m = d.getMonth() + 1, t = d.getDate(), j = d.getFullYear();
    if (m === 9 || (m === 10 && t <= 15))
      return { art: "start", schluessel: "start-" + j, titel: "Die Saison läuft wieder", text: "Gute Spiele und eine sichere Fahrt!" };
    if (m === 3 || (m === 4 && t <= 15))
      return { art: "playoffs", schluessel: "playoffs-" + j, titel: "Playoff-Zeit", text: "Jetzt zählt jedes Spiel. Viel Erfolg da draußen!" };
    return null;
  }
  var PUCK_SVG = '<svg class="saison-puck" viewBox="0 0 32 20" aria-hidden="true" focusable="false">'
    + '<ellipse cx="16" cy="18.6" rx="13" ry="1.3" fill="#000" fill-opacity=".2"/>'
    + '<path d="M2 7v6.2c0 3 6.3 5.3 14 5.3s14-2.3 14-5.3V7z" fill="#17191e"/>'
    + '<path d="M7 12.2v4.1M10 13v4M13 13.4v4M16 13.5v4M19 13.4v4M22 13v4M25 12.2v4.1" stroke="#fff" stroke-opacity=".16" stroke-width=".7"/>'
    + '<ellipse cx="16" cy="7" rx="14" ry="5.5" fill="#2b2e35"/>'
    + '<ellipse cx="16" cy="7" rx="13.6" ry="5.2" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".5"/></svg>';
  function saisonMotivZeigen(ziel) {
    var mo = saisonMotiv(new Date()); if (!mo) return;
    try { if (localStorage.getItem("saison_motiv_weg") === mo.schluessel) return; } catch (e) {}
    var k = document.createElement("div"); k.className = "saison-motiv " + mo.art;
    var eis = document.createElement("span"); eis.className = "saison-eis"; eis.innerHTML = PUCK_SVG;
    var tx = document.createElement("span"); tx.className = "saison-text";
    var b = document.createElement("b"); b.textContent = mo.titel;
    var sm = document.createElement("small"); sm.textContent = mo.text;
    tx.appendChild(b); tx.appendChild(sm);
    var zu = document.createElement("button"); zu.type = "button"; zu.className = "saison-zu";
    zu.setAttribute("aria-label", "Gruß ausblenden"); zu.textContent = "×";
    zu.addEventListener("click", function () {
      try { localStorage.setItem("saison_motiv_weg", mo.schluessel); } catch (e) {}
      if (k.parentNode) k.parentNode.removeChild(k);
    });
    k.appendChild(eis); k.appendChild(tx); k.appendChild(zu);
    ziel.appendChild(k);
  }

  function zeigeHeld(p) {
    var ziel = el("held");
    // _spiel: steht oben und fehlt deshalb in "Diese Woche" und "Danach"
    ziel.innerHTML = ""; ziel._spiel = null; ziel._heute = false;
    if (istEigen(p.slug)) saisonMotivZeigen(ziel);
    if (istEigen(p.slug)) aendBanner(ziel);
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var kommend = p.spiele.filter(function (s) {
      if (s.vergangen) return false;
      var t = new Date(s.beginn); t.setHours(0, 0, 0, 0);
      return t >= heute;
    });
    if (!kommend.length) { if (istEigen(p.slug)) sommerpauseKarte(ziel, p); return; }
    var s = kommend[0], d = new Date(s.beginn); ziel._spiel = s;
    var tag = new Date(d); tag.setHours(0, 0, 0, 0);
    var diff = Math.round((tag - heute) / 86400000);
    // Am Spieltag zaehlt der Ring darunter. Ein Countdown auch hier stand
    // doppelt da und blieb auf dem Stand beim Oeffnen stehen (bis Fassung 372).
    var wann = diff === 0 ? "Heute" : diff === 1 ? "Morgen" : "In " + diff + " Tagen";

    var h = document.createElement("div"); h.className = "held";
    var heuteModus = diff === 0 && new Date(s.beginn).getTime() + 3 * 3600000 > Date.now();
    ziel._heute = heuteModus;
    if (heuteModus) h.classList.add("heute");
    // Spieltag-Modus: nur das Spiel, sonst nichts. Er haengt allein am
    // Schalter unter Einstellungen -> Startseite und ist von Haus aus
    // aus - ohne ihn gibt es weder den Modus noch den Knopf dazu.
    var schluessel = heuteSchluessel(s);
    var meinSpiel = !!(profil && profil.slug === p.slug);
    var vollbild = spieltagOffen(schluessel, heuteModus, meinSpiel);
    el("detail").classList.toggle("start-vollbild", vollbild);
    document.documentElement.classList.toggle("spieltag", vollbild);
    var w = document.createElement("div"); w.className = "wann"; w.textContent = wann + " · " + datumKurz(d); h.appendChild(w);
    h.appendChild(rolleBadge(s.rolle, "rolle"));
    var z = document.createElement("div"); z.className = "zeit"; z.textContent = uhr(d) + " Uhr"; h.appendChild(z);
    // Die Liga als Marke in ihrer Farbe, darunter nur die Paarung - so
    // liest man zuerst, wer spielt, und die Farbe ist dieselbe wie in
    // Wochenkarte und Spielplan.
    if (s.liga) {
      // Fassung 330: die Ligafarbe als Kante und als Schimmer unten links
      h.classList.add("mit-liga"); h.style.setProperty("--liga-ton", ligaTon(s.liga));
      var lg = document.createElement("span"); lg.className = "held-liga";
      var lp = document.createElement("i"); lp.style.background = ligaFarbe(s.liga).punkt; lg.appendChild(lp);
      lg.appendChild(document.createTextNode(s.liga)); h.appendChild(lg);
    }
    var pa = document.createElement("p"); pa.className = "paarung"; paarungSetzen(pa, s.paarung); h.appendChild(pa);
    // Anzeigetafel (Extra): Uhrzeit und Paarung stehen dann auf der Tafel.
    // Die alten Zeilen bleiben fuer den Screenreader da, nur unsichtbar.
    if (meinSpiel) mitExtra("tafel", function (E) {
      if (h._tafel) return;
      h._tafel = E.tafel({ paarung: s.paarung, beginn: s.beginn, treffpunkt: s.treffpunkt });
      if (h._ab) h._tafel._abfahrt(h._ab);
      h.insertBefore(h._tafel, z); h.classList.add("mit-tafel");
    });
    // Kufenspuren (Extra, Fassung 374): je Spiel dieser Saison eine Spur
    if (meinSpiel) mitExtra("kufen", function (E) {
      if (h._kufen || !E.kufen) return;
      h._kufen = E.kufen(saisonGepfiffen(p)); if (!h._kufen) return;
      h.insertBefore(h._kufen, h.firstChild); h.classList.add("mit-kufen");
    });
    var ha = document.createElement("div"); ha.className = "halle"; ha.appendChild(ikone("i-pin"));
    ha.appendChild(document.createTextNode(amStueck((s.halle || "Halle unbekannt") + " · Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr"))); h.appendChild(ha);
    // Wer dabei ist, mit Vornamen und ohne einen selbst - vorher standen
    // die Nachnamen aller, den eigenen eingeschlossen.
    var andere = (s.gespann || []).filter(function (x) { return x.slug !== p.slug; });
    if (andere.length) {
      var ge = document.createElement("div"); ge.className = "halle held-mit"; ge.appendChild(ikone("i-users"));
      ge.appendChild(document.createTextNode("Mit " + mitText(andere.map(function (x) { return x.name || x.slug; }))));
      h.appendChild(ge);
    }
    var ak = document.createElement("div"); ak.className = "aktionen";
    if (s.ort) {
      var r = document.createElement("a"); r.href = kartenLink(s.ort);
      r.target = "_blank"; r.rel = "noopener"; r.appendChild(ikone("i-route")); r.appendChild(document.createTextNode("Route")); ak.appendChild(r);
    }
    // Fassung 370: auf der eigenen Karte "Anrufen" statt "Teilen" - geteilt
    // wird auf der Spielseite. Auf dem Profil eines Kollegen bleibt Teilen.
    if (!meinSpiel) {
      var tl = document.createElement("a"); tl.href = "#"; tl.appendChild(ikone("i-teilen"));
      tl.appendChild(document.createTextNode(navigator.share ? "Teilen" : "Kopieren"));
      tl.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var text = spielText(s);
        if (navigator.share) navigator.share({ text: text }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Spiel kopiert ✓", "gut"); }, function () { kopierBlatt("Spiel", text); });
      });
      ak.appendChild(tl);
    } else if (sitzungVorhanden() && funktion("gespann")) {
      var rufbar = andere.filter(function (g) { return g.slug; });
      if (rufbar.length) ak.appendChild(anrufKnopf(s, rufbar));
    }
    if (ak.childNodes.length) h.appendChild(ak);
    if (spieltagErlaubt(heuteModus, meinSpiel)) {
      // Ein Knopf, zwei Richtungen: rein in den Spieltag-Modus und wieder
      // heraus. Die Karte wird dabei nicht neu aufgebaut.
      var umschalter = document.createElement("button");
      umschalter.type = "button";
      function umschalterZeigen(an) {
        umschalter.innerHTML = "";
        umschalter.className = an ? "vollbild-mehr" : "spieltag-an";
        if (!an) umschalter.appendChild(ikone("i-clock"));
        umschalter.appendChild(document.createTextNode(an ? "Normale Ansicht \u2193" : "Spieltag-Modus"));
      }
      umschalterZeigen(vollbild);
      umschalter.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var an = !el("detail").classList.contains("start-vollbild");
        el("detail").classList.toggle("start-vollbild", an);
        document.documentElement.classList.toggle("spieltag", an);
        schreiben("vollbild-an", an ? schluessel : null);
        schreiben("vollbild-zu", an ? null : schluessel);
        umschalterZeigen(an);
        if (an) window.scrollTo(0, 0);
      });
      h.appendChild(umschalter);
    }
    var meins = !!(profil && profil.slug === p.slug);
    // Heute: Countdown bis Abfahrt/Treffpunkt, Checkliste direkt darunter
    var heuteBox = el("heute"); heuteBox.innerHTML = "";
    if (heuteModus) {
      var cd = document.createElement("div"); cd.className = "countdown";
      // Fassung 327: der Ring laeuft ueber die letzten drei Stunden ab,
      // ab einer Viertelstunde vorher orange.
      var ring = document.createElement("span"); ring.className = "cd-ring"; ring.appendChild(ikone("i-clock")); cd.appendChild(ring);
      var cdt = document.createElement("span"); cd.appendChild(cdt); h.appendChild(cd);
      var abfahrtZeit = null;
      function countdown() {
        if (h._timer && !h.isConnected) { clearInterval(h._timer); return; }
        var ziel = abfahrtZeit || new Date(s.treffpunkt), rest = Math.round((ziel - Date.now()) / 60000), was = abfahrtZeit ? "Abfahrt" : "Treffpunkt";
        var txt;
        // Abgelaufen: voller roter Ring statt eines leeren
        ring.style.setProperty("--anteil", rest <= 0 ? "1" : Math.max(0, Math.min(1, rest / 180)).toFixed(3));
        ring.classList.toggle("knapp", rest > 0 && rest <= 15);
        ring.classList.toggle("jetzt", rest <= 0);
        if (rest > 0) txt = "<b>" + (rest >= 60 ? Math.floor(rest / 60) + " Std. " + (rest % 60) + " Min." : rest + " Min.") + "</b> bis zur " + (abfahrtZeit ? "Abfahrt" : "Ankunft") + "<small>" + was + " " + uhr(ziel) + " Uhr · Bully " + uhr(d) + " Uhr</small>";
        else if (new Date(s.beginn) > Date.now()) txt = "<b>" + (abfahrtZeit ? "Jetzt losfahren" : "Jetzt hin") + "</b><small>Bully " + uhr(d) + " Uhr</small>";
        else txt = "<b>Spiel läuft</b><small>seit " + uhr(d) + " Uhr, gutes Spiel!</small>";
        cdt.innerHTML = txt;
      }
      countdown(); h._timer = setInterval(countdown, 30000);
      h._abfahrtSetzen = function (t) { abfahrtZeit = t; countdown(); };
      if (meins && funktion("checkliste")) {
        var cb = document.createElement("div"); cb.className = "karte abschnitt-karte";
        var hh = document.createElement("h4"); hh.appendChild(ikone("i-check")); hh.appendChild(document.createTextNode("Checkliste für heute")); cb.appendChild(hh);
        checkliste(cb, s); heuteBox.appendChild(cb);
      }
    }
    el("start-woche").classList.add("versteckt");
    if (kommend[1] && startEinstellung("danach")) {
      var n2 = kommend[1], d2 = new Date(n2.beginn);
      var dn = document.createElement("div"); dn.className = "danach"; dn.appendChild(ikone("i-cal"));
      dn.appendChild(document.createTextNode("Danach: " + datumKurz(d2) + " · " + uhr(d2) + " · " + (n2.liga ? n2.liga + " " : "") + n2.paarung));
      h.appendChild(dn);
    }
    var koord = daten.hallen && daten.hallen[s.halle];
    if (koord && startEinstellung("wetter") && funktion("wetter")) { var wz = wetterZeile(koord, s.treffpunkt, "Wetter"); wz.classList.add("danach"); h.appendChild(wz); }
    h.classList.add("tippbar"); h.title = "Zum Spiel";
    h.addEventListener("click", function (ev) {
      if (ev.target.closest("a, button")) return;
      location.hash = "spiel/" + encodeURIComponent(kennungVon(s));
    });
    ziel.appendChild(h);
    if (profil && profil.slug === p.slug && s.halle && startEinstellung("abfahrt")) {
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
        if (!st.eingerichtet || !st.session) return null;
        return wegZumSpiel(s);
      }).then(function (roh) {
        if (!roh || !roh.minuten || !h.isConnected) return;
        var st = mitPuffer(roh);
        var ab = new Date(new Date(s.treffpunkt).getTime() - st.minuten * 60000);
        if (h._abfahrtSetzen) h._abfahrtSetzen(ab);
        var z = document.createElement("div"); z.className = "abfahrt"; z.appendChild(ikone("i-route"));
        z.classList.add("losfahren");
        // Zwei Zeilen statt einer langen: oben die Uhrzeit, darunter,
        // woraus sie entsteht. In einer Zeile gab das bei "Stau nicht
        // eingerechnet" einen Umbruch mitten im Satz - die Reihe ist
        // flex mit nowrap, da draengen sich vier Teile um denselben Platz.
        var zt = document.createElement("span"); zt.className = "losfahren-text";
        var zo = document.createElement("span");
        zo.appendChild(document.createTextNode(roh.von ? "Weiterfahrt um " : "Losfahren um "));
        var zb = document.createElement("b"); zb.textContent = uhr(ab); zo.appendChild(zb);
        zt.appendChild(zo);
        // Die Zeit ist gerechnet, nicht gemessen, und zwar ohne Stau. Das
        // gehoert dazu, sonst steht da eine Genauigkeit, die es nicht gibt.
        var zs = document.createElement("small");
        zs.textContent = st.minuten + " Min., " + kmDeutsch(st.km) + " km" + (roh.von ? " ab " + roh.von.halle : "") + " · " + verkehrText();
        zt.appendChild(zs);
        z.appendChild(zt);
        // Fuer heldFahrt(): wer jemanden abholt, muss um den Umweg frueher los
        h._ab = ab; h._abFett = zb; h._abKlein = zs; h._abKleinText = zs.textContent;
        if (h._tafel) h._tafel._abfahrt(ab);
        if (h._abgleich) h._abgleich();
        abfahrtNachWetter(s.halle, ab, function (neu, zusatz) {
          if (!zb.isConnected) return;
          h._ab = neu; zb.textContent = uhr(neu);
          if (h._tafel) h._tafel._abfahrt(neu);
          zs.textContent += " · " + zusatz; h._abKleinText = zs.textContent;
          if (h._abfahrtSetzen) h._abfahrtSetzen(neu);
          if (h._abgleich) h._abgleich();
        });
        if (ak && ak.parentNode === h) { h.insertBefore(z, ak); return; }
        h.appendChild(z);
      }).catch(function () {});
    }
    if (meinSpiel && sitzungVorhanden() && funktion("mitfahren")) heldFahrt(h, ak, s);
    if (meinSpiel && sitzungVorhanden() && funktion("gespann")) heldStatus(h, ak, s);
  }

  // "Bin unterwegs" / "Bin da" (Fassung 323): am Spieltag, ab fuenf
  // Stunden vor dem Treffpunkt bis eine Stunde nach Spielbeginn. Kein
  // Standort, nur der Stand - und nur das Gespann sieht ihn (v65).
  // Fassung 370: ein Kollege mit Nummer - dann ist der Knopf selbst der
  // Anruf. Sind es mehrere, fragt ein Blatt, wen. Wer keine Nummer
  // freigegeben hat, steht grau dabei, sonst sucht man den Namen vergeblich.
  function anrufKnopf(s, kollegen) {
    var a = document.createElement("a"); a.href = "#"; a.appendChild(ikone("i-telefon"));
    a.appendChild(document.createTextNode("Anrufen"));
    function laden() {
      return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
        return st.eingerichtet && st.session ? window.Mitglieder.nummernFuer(s) : null;
      }).catch(function () { return null; });
    }
    var lauf = laden().then(function (n) {
      if (n && kollegen.length === 1 && n[kollegen[0].slug]) a.href = n[kollegen[0].slug];
      return n;
    });
    a.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (a.getAttribute("href") !== "#") return;
      ev.preventDefault();
      // Beim ersten Versuch kein Netz: der Tipp ist der zweite
      lauf = lauf.then(function (n) { return n || laden(); });
      lauf.then(function (n) { anrufBlatt(kollegen, n); });
    });
    return a;
  }
  function anrufBlatt(kollegen, nummern) {
    if (!nummern) { toast("Nummern nicht geladen, bitte mit Netz noch einmal versuchen", "warn"); return; }
    var da = kollegen.filter(function (g) { return nummern[g.slug]; }).length;
    nachfrage({ titel: da ? "Wen möchtest du anrufen?" : "Noch keine Nummer da",
      text: da ? "" : "Ihre Nummer geben Kollegen selbst frei: im Profil unter „Was Kollegen sehen“ → „Handynummer zeigen“.",
      ja: false, nein: "Schließen",
      wahl: kollegen.map(function (g) {
        var tel = nummern[g.slug], z = document.createElement(tel ? "a" : "div"); z.className = "falt-kopf" + (tel ? "" : " ohne");
        if (tel) z.href = tel;
        var av = document.createElement("i"); av.className = "avatar"; av.textContent = initialen(g.name || g.slug);
        av.style.backgroundColor = farbeFuer(g.slug); av.setAttribute("data-slug", g.slug); bildAnwenden(av, g.slug); z.appendChild(av);
        var b = document.createElement("b"); b.textContent = (g.name || namenAusSlug(g.slug)).split(",").reverse().join(" ").trim(); z.appendChild(b);
        var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = tel ? g.rolle || "" : "keine Nummer"; z.appendChild(w);
        if (tel) z.appendChild(ikone("i-telefon"));
        return z;
      }) });
  }

  function heldStatus(h, ak, s) {
    var treff = new Date(s.treffpunkt), beginn = new Date(s.beginn), jetzt = Date.now();
    if (jetzt < treff.getTime() - 5 * 3600000 || jetzt > beginn.getTime() + 3600000) return;
    var kennung = kennungVon(s);
    var box = document.createElement("div"); box.className = "held-status";
    var reihe = document.createElement("div"); reihe.className = "held-status-knoepfe";
    var andere = document.createElement("small"); andere.className = "held-status-andere";
    var mein = null;
    function knopf(status, text) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("data-status", status);
      b.addEventListener("click", function () {
        b.disabled = true;
        window.Mitglieder.spielStatusSetzen(s, status).then(function (ok) {
          b.disabled = false;
          if (!ok) return;
          mein = status; zeichnen();
          toast(status === "da" ? "Gespann weiß: du bist an der Halle ✓" : "Gespann weiß: du bist unterwegs ✓", "gut");
        });
      });
      return b;
    }
    reihe.appendChild(knopf("unterwegs", "Bin unterwegs"));
    reihe.appendChild(knopf("da", "Bin da"));
    box.appendChild(reihe); box.appendChild(andere);
    var zeilen = [];
    function zeichnen() {
      [].forEach.call(reihe.children, function (b) { b.classList.toggle("aktiv", b.getAttribute("data-status") === mein); });
      var t = zeilen.filter(function (z) { return z.slug !== profil.slug; }).map(function (z) {
        var d = new Date(z.zeit);
        return vorname(z.name || z.slug) + (z.status === "da" ? " ist da" : " unterwegs") + " (" + uhr(d) + ")";
      });
      andere.textContent = t.length ? t.join(" · ") : "Das Gespann sieht, was du tippst.";
    }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session || !window.Mitglieder.spielStatusLaden) return null;
      return window.Mitglieder.spielStatusLaden(kennung);
    }).then(function (liste) {
      if (liste === null || !h.isConnected) return;
      zeilen = liste || [];
      var ich = zeilen.filter(function (z) { return z.slug === profil.slug; })[0];
      mein = ich ? ich.status : null;
      zeichnen();
      if (ak && ak.parentNode === h) h.insertBefore(box, ak); else h.appendChild(box);
    }).catch(function () {});
  }

  // Auf der Spieltagskarte eine Zeile zur Fahrt: wer mit wem im Auto
  // sitzt und wann abgeholt wird - oder, solange nichts verabredet ist,
  // wer aus dem Gespann auf dem Weg liegt. Bis Fassung 315 stand das nur
  // unter "Zusammen fahren", also dort, wo man am Spieltag nicht nachsieht.
  function heldFahrt(h, ak, s) {
    var andere = (s.gespann || []).filter(function (g) { return g.slug && g.slug !== profil.slug; });
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session || !window.Mitglieder.mitfahrtenFuer) return null;
      return window.Mitglieder.mitfahrtenFuer([s]);
    }).then(function (mf) {
      if (!mf || !h.isConnected) return;
      var eintraege = mf[kennungVon(s)] || [];
      var zeile = document.createElement("a"); zeile.className = "halle held-fahrt"; zeile.href = "#mitfahren";
      zeile.appendChild(ikone("i-route"));
      var txt = document.createElement("span"); zeile.appendChild(txt);
      var t = autoText(eintraege);
      var mein = eintraege.filter(function (m) { return m.slug === profil.slug; })[0];
      if (t) {
        txt.textContent = t;
        // Wer abholt, will die Uhrzeit dazu
        var z = mein && mein.art === "biete" && (mein.zusagen || [])[0];
        if (z && z.slug) window.Mitglieder.umwegRoute(s, z.slug, "ich").then(function (r) {
          if (!r || !txt.isConnected) return;
          // Ohne gemerkte Abfahrt: die Zeiten aus der Route allein
          txt.textContent = t + " · " + window.Mitglieder.fahrZeiten(s, r).replace(/^Losfahren ca\. [^,]+, /, "");
          // Mit Abfahrt (inkl. eigenem Puffer): um den Umweg frueher los,
          // abgeholt wird nach dem ersten Stueck. Sonst stand oben
          // "Losfahren 03:27" und darunter "Abholen 03:30" - vom eigenen
          // Startpunkt aus in drei Minuten.
          h._abgleich = function () {
            if (!h._ab || !txt.isConnected) return;
            var los = new Date(Math.floor((h._ab.getTime() - r.min * 60000) / 300000) * 300000);
            var abholen = new Date(Math.round((los.getTime() + ((r.ueber.beine[0] || {}).min || 0) * 60000) / 300000) * 300000);
            if (h._abFett) h._abFett.textContent = uhr(los);
            if (h._abKlein) h._abKlein.textContent = h._abKleinText + " · inkl. " + Math.max(1, Math.round(r.min)) + " Min. Umweg zum Abholen";
            txt.textContent = t + " · abholen ca. " + uhr(abholen);
            if (h._abfahrtSetzen) h._abfahrtSetzen(los);
          };
          h._abgleich();
        });
      } else {
        var v = window.Mitglieder.vorschlaegeFuer(s, andere.map(function (g) { return g.slug; }));
        var wer = andere.filter(function (g) { return v[g.slug]; })[0];
        if (!wer) return;
        txt.textContent = vorname(wer.name) + (v[wer.slug].richtung === "ich" ? " liegt auf deinem Weg" : ": du liegst auf dem Weg") + ". Zusammen fahren? ›";
      }
      if (ak && ak.parentNode === h) h.insertBefore(zeile, ak); else h.appendChild(zeile);
    }).catch(function () {});
  }

  // ----------------------------------------------------- Nachtrag-Hinweis

  // Meilensteine (Fassung 322): beim 10., 25., 50., 100. ... Spiel eine
  // Karte auf der eigenen Startseite, bis man sie wegtippt. Nur, wenn der
  // Meilenstein in dieser Saison erreicht wurde - wer die App mit 87
  // Spielen zum ersten Mal oeffnet, bekommt keinen Glueckwunsch zum 75.
  // Seit Fassung 365 zaehlen nachgetragene Saisons mit, deshalb geht die
  // Liste ueber 1000 hinaus.
  var MEILENSTEINE = [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000];
  function meilensteinKarte(p) {
    var s = statistikVon(p); if (!s || !s.gesamt) return null;
    var erreicht = MEILENSTEINE.filter(function (m) { return m <= s.gesamt && m > s.gesamt - (s.saison || 0); }).pop();
    if (!erreicht || String(erreicht) === lesen("meilenstein")) return null;
    var box = document.createElement("div"); box.className = "karte meilenstein";
    var b = document.createElement("b"); b.textContent = erreicht + " Spiele!"; box.appendChild(b);
    var t = document.createElement("p");
    t.textContent = (s.frueher ? "Dein " + erreicht + ". Einsatz ist gepfiffen, deine nachgetragenen Saisons mitgezählt"
        : "Dein " + erreicht + ". Einsatz steht im Archiv" + (s.erste ? ", gezählt " + seitText(s.erste) : ""))
      + ". Glückwunsch und danke fürs Pfeifen.";
    box.appendChild(t);
    var reihe = document.createElement("div"); reihe.className = "zweit";
    var teilen = document.createElement("button"); teilen.type = "button"; teilen.className = "haupt"; teilen.textContent = "Als Bild teilen";
    teilen.addEventListener("click", function () { rueckblickBild(p, teilen); });
    var weg = document.createElement("button"); weg.type = "button"; weg.textContent = "Ausblenden";
    weg.addEventListener("click", function () { schreiben("meilenstein", String(erreicht)); box.remove(); });
    reihe.appendChild(teilen); reihe.appendChild(weg); box.appendChild(reihe);
    if (lesen("meilenstein-gefeiert") !== String(erreicht)) {
      schreiben("meilenstein-gefeiert", String(erreicht));
      setTimeout(pucksRegen, 450);
    }
    return box;
  }
  // Fassung 329: Nachfrage als Blatt von unten. o: Text (erster Absatz
  // wird Titel) oder { titel, text, liste, zahl, ja, nein, art }.
  // Fassung 338: mit o.eingabe ({ wert, mehrzeilig, zeilen, typ, max,
  // platzhalter, nurLesen, pruefen }) steht ein Feld im Blatt, und das
  // Versprechen liefert dessen Text (Abbrechen: null) statt true/false.
  // nein: false blendet "Abbrechen" aus; vorJa(feld) laeuft noch im Tipp
  // (Kopieren braucht den), false haelt das Blatt offen.
  // art "gefahr" faerbt den Knopf rot - von selbst bei Loeschen & Co.
  // wahl: fertige Zeilen (.falt-kopf) zum Antippen; ein Link darin
  // schliesst das Blatt. Dazu ja: false, dann bleibt nur ein Knopf.
  // Fassung 371: traegt eine Zeile _wert, schliesst auch sie, und das
  // Versprechen liefert diesen Wert. suche: Platzhalter eines Feldes, das
  // die Zeilen nach ihrem Text filtert - fuer lange Namenslisten.
  function nachfrage(o) {
    if (typeof o === "string") o = { text: o };
    return new Promise(function (fertig) {
      var teile = String(o.text || "").split("\n\n").filter(function (t) { return t.trim(); });
      var titelText = o.titel || teile.shift() || "Sicher?";
      var alles = titelText + " " + teile.join(" ");
      var art = o.art || (/lösch|entfern|verwerf|austragen|nehmen\?|zurückziehen/i.test(titelText) ? "gefahr" : "");
      var jaText = o.ja || (/lösch/i.test(titelText) ? "Löschen" : /entfern/i.test(titelText) ? "Entfernen"
        : /verwerf/i.test(titelText) ? "Verwerfen" : /austragen/i.test(titelText) ? "Austragen"
        : /ausblenden/i.test(titelText) ? "Ausblenden" : /zurückziehen/i.test(titelText) ? "Zurückziehen"
        : /einschalten/i.test(alles) ? "Einschalten" : "Ja");
      var vorher = document.activeElement;
      var hg = document.createElement("div"); hg.className = "frage-hg";
      var blatt = document.createElement("div"); blatt.className = "frage-blatt" + (art ? " " + art : "");
      blatt.setAttribute("role", "alertdialog"); blatt.setAttribute("aria-modal", "true");
      var griff = document.createElement("span"); griff.className = "frage-griff"; griff.setAttribute("aria-hidden", "true"); blatt.appendChild(griff);
      var t = document.createElement("h3"); t.className = "frage-titel"; t.id = "frage-" + Date.now(); t.textContent = titelText;
      blatt.setAttribute("aria-labelledby", t.id); blatt.appendChild(t);
      if (o.zahl) { var z = document.createElement("b"); z.className = "frage-zahl"; z.textContent = o.zahl; blatt.appendChild(z); }
      var liste = (o.liste || []).slice();
      teile.forEach(function (absatz) {
        var zeilen = absatz.split("\n");
        // Zeilen mit "· " vorn sind eine Liste - so kamen sie aus confirm()
        if (zeilen.every(function (x) { return /^\s*·\s/.test(x); })) { zeilen.forEach(function (x) { liste.push(x.replace(/^\s*·\s*/, "")); }); return; }
        var p = document.createElement("p"); p.className = "frage-text"; p.textContent = absatz; blatt.appendChild(p);
      });
      if (liste.length) {
        var ul = document.createElement("ul"); ul.className = "frage-liste";
        liste.slice(0, 6).forEach(function (x) { var li = document.createElement("li"); li.textContent = x; ul.appendChild(li); });
        if (liste.length > 6) { var mehr = document.createElement("li"); mehr.className = "frage-mehr"; mehr.textContent = "und " + (liste.length - 6) + " weitere"; ul.appendChild(mehr); }
        blatt.appendChild(ul);
      }
      var wahl = [], gewaehlt, such = null;
      if (o.wahl) {
        var wl = document.createElement("div"); wl.className = "falt-gruppe frage-wahl";
        o.wahl.forEach(function (z) {
          wl.appendChild(z);
          if (z.href || z._wert !== undefined) { wahl.push(z); z.addEventListener("click", function () { gewaehlt = z._wert; schliessen(true); }); }
        });
        if (o.suche) {
          such = document.createElement("input"); such.type = "search"; such.className = "frage-feld frage-suche";
          such.placeholder = o.suche; such.setAttribute("aria-label", o.suche);
          var glatt = function (x) { return String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
          such.addEventListener("input", function () {
            var q = glatt(such.value).trim();
            o.wahl.forEach(function (z) { z.classList.toggle("versteckt", !!q && !z._immer && glatt(z.textContent).indexOf(q) < 0); });
          });
          blatt.appendChild(such);
        }
        blatt.appendChild(wl);
      }
      var feld = null, e = o.eingabe;
      if (e) {
        feld = document.createElement(e.mehrzeilig ? "textarea" : "input");
        feld.className = "frage-feld";
        if (e.mehrzeilig) feld.rows = e.zeilen || 5; else feld.type = e.typ || "text";
        feld.value = e.wert || "";
        if (e.platzhalter) feld.placeholder = e.platzhalter;
        if (e.max) feld.maxLength = e.max;
        if (e.nurLesen) { feld.readOnly = true; feld.addEventListener("focus", function () { feld.select(); }); }
        feld.setAttribute("aria-label", titelText);
        blatt.appendChild(feld);
      }
      var reihe = document.createElement("div"); reihe.className = "frage-knoepfe";
      var nein = document.createElement("button"); nein.type = "button"; nein.className = "frage-nein"; nein.textContent = o.nein || "Abbrechen";
      var ja = document.createElement("button"); ja.type = "button"; ja.className = "frage-ja"; ja.textContent = jaText;
      if (o.nein === false) nein.style.display = "none";
      if (o.ja === false) ja.style.display = "none";
      if (o.nein === false || o.ja === false) reihe.style.gridTemplateColumns = "1fr";
      reihe.appendChild(nein); reihe.appendChild(ja); blatt.appendChild(reihe);
      if (feld && e.pruefen) {
        var pruefen = function () { ja.disabled = !e.pruefen(feld.value); };
        feld.addEventListener("input", pruefen); pruefen();
      }
      if (feld && !e.mehrzeilig) feld.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ja.disabled) { ev.preventDefault(); ja.click(); } });
      var zu = false;
      function schliessen(ok) {
        if (zu) return; zu = true;
        document.removeEventListener("keydown", taste, true);
        hg.classList.remove("offen"); blatt.classList.remove("offen");
        setTimeout(function () { hg.remove(); blatt.remove(); }, 260);
        try { if (vorher && vorher.focus) vorher.focus({ preventScroll: true }); } catch (e) {}
        fertig(feld ? (ok ? feld.value : null) : ok && gewaehlt !== undefined ? gewaehlt : !!ok);
        if (ok && navigator.vibrate && art !== "gefahr" && navigator.userActivation && navigator.userActivation.isActive) { try { navigator.vibrate(10); } catch (e) {} }
      }
      function taste(e) {
        if (e.key === "Escape") { e.preventDefault(); schliessen(false); }
        else if (e.key === "Tab") {
          // Fokus bleibt im Blatt
          var reih = [such].concat(wahl, [feld, o.nein === false ? null : nein, o.ja === false ? null : ja]).filter(Boolean);
          var erst = reih[0], letzt = reih[reih.length - 1];
          if (document.activeElement === letzt && !e.shiftKey) { e.preventDefault(); erst.focus(); }
          else if (document.activeElement === erst && e.shiftKey) { e.preventDefault(); letzt.focus(); }
        }
      }
      ja.addEventListener("click", function () {
        if (ja.disabled) return;
        if (o.vorJa && o.vorJa(feld) === false) return;
        schliessen(true);
      });
      nein.addEventListener("click", function () { schliessen(false); });
      hg.addEventListener("click", function () { schliessen(false); });
      document.addEventListener("keydown", taste, true);
      document.body.appendChild(hg); document.body.appendChild(blatt);
      if (funktion("blatt_ziehen")) blattZiehen(blatt, function () { schliessen(false); });
      requestAnimationFrame(function () {
        hg.classList.add("offen"); blatt.classList.add("offen");
        // Bei Gefahr steht der Fokus auf Abbrechen - ein Enter loescht nichts
        if (feld) { feld.focus({ preventScroll: true }); if (e.nurLesen) feld.select(); }
        else (wahl[0] || (art === "gefahr" || o.ja === false ? nein : ja)).focus({ preventScroll: true });
      });
    });
  }
  function eingabeFrage(o) { return nachfrage(o); }
  // Version 1.20 (Beta): am Griff oder Titel nach unten ziehen schliesst das
  // Blatt - wie man es vom Handy kennt. Nur oben angefasst, sonst wuerde
  // jedes Scrollen in einer langen Liste zum Wegziehen.
  function blattZiehen(blatt, zu) {
    var start = null, dy = 0, seit = 0;
    blatt.classList.add("ziehbar");
    blatt.addEventListener("pointerdown", function (e) {
      if (e.button || blatt.scrollTop > 0 || matchMedia("(min-width: 640px)").matches) return;
      if (e.clientY - blatt.getBoundingClientRect().top > 64 || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|LABEL)$/.test(e.target.tagName)) return;
      start = e.clientY; dy = 0; seit = Date.now();
      blatt.style.transition = "none";
      try { blatt.setPointerCapture(e.pointerId); } catch (x) {}
    });
    blatt.addEventListener("pointermove", function (e) {
      if (start === null) return;
      dy = Math.max(0, e.clientY - start);
      blatt.style.transform = "translateY(" + dy + "px)";
    });
    function los() {
      if (start === null) return;
      start = null; blatt.style.transition = "";
      var schnell = dy > 30 && dy / Math.max(1, Date.now() - seit) > 0.6;
      blatt.style.transform = "";
      if (dy > Math.min(140, blatt.offsetHeight * 0.3) || schnell) zu();
    }
    blatt.addEventListener("pointerup", los);
    blatt.addEventListener("pointercancel", los);
  }
  // Rueckfall, wenn die Zwischenablage nicht geht (alter Browser, keine
  // Berechtigung): der Text markiert im Blatt, "Kopieren" versucht es
  // noch einmal im Tipp selbst. Bis Fassung 337 kam dafuer prompt() -
  // auf dem Handy ein einzeiliges Feld, in dem man nichts sah.
  function kopierBlatt(titel, text) {
    return nachfrage({ titel: titel, text: "Der Text ist markiert. Tippe auf Kopieren oder halte ihn gedrückt.",
      eingabe: { wert: text, mehrzeilig: true, zeilen: Math.min(8, Math.max(2, String(text).split("\n").length)), nurLesen: true },
      ja: "Kopieren", nein: "Schließen",
      vorJa: function (f) {
        var ok = false;
        try { f.focus(); f.select(); ok = document.execCommand("copy"); } catch (e) {}
        if (ok) toast(titel + " kopiert ✓", "gut");
        return ok;
      } });
  }
  // Fassung 329: Nachfragen als Blatt von unten statt confirm(). Weil die
  // Antwort spaeter kommt, ruft gefragt() die Funktion nach dem "Ja" noch
  // einmal auf und laesst sie dann durch - so bleibt jede Stelle, wie sie
  // war:  if (!gefragt(fn, this, arguments)(text)) return;
  // Vor der Frage darf deshalb nichts stehen, was zweimal laufen nicht
  // vertraegt.
  var gefragtDurch = false;
  function gefragt(fn, self, args, nein) {
    return function (o) {
      if (gefragtDurch) { gefragtDurch = false; return true; }
      nachfrage(o).then(function (ok) {
        if (!ok) { if (nein) nein(); return; }
        gefragtDurch = true;
        try { fn.apply(self, args || []); } finally { gefragtDurch = false; }
      });
      return false;
    };
  }
  // Fassung 327: Pucks und Konfetti, einmal je Meilenstein und Geraet
  function pucksRegen() {
    try { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    var feld = document.createElement("div"); feld.className = "konfetti"; feld.setAttribute("aria-hidden", "true");
    var FARBEN = ["var(--akzent)", "#ffb020", "#3fb950", "#58a6ff", "#ff5a4e"];
    for (var i = 0; i < 40; i++) {
      var t = document.createElement("i"), puck = i % 4 === 0;
      t.className = puck ? "puck" : "schnipsel";
      t.style.left = (Math.random() * 100).toFixed(1) + "%";
      t.style.setProperty("--dx", ((Math.random() - 0.5) * 140).toFixed(0) + "px");
      t.style.setProperty("--dreh", ((Math.random() - 0.5) * 900).toFixed(0) + "deg");
      t.style.animationDelay = (Math.random() * 0.5).toFixed(2) + "s";
      t.style.animationDuration = (1.8 + Math.random() * 1.2).toFixed(2) + "s";
      if (!puck) t.style.background = FARBEN[i % FARBEN.length];
      feld.appendChild(t);
    }
    document.body.appendChild(feld);
    setTimeout(function () { feld.remove(); }, 3800);
  }
  // Fassung 325: was ansteht, als Chips in einer Zeile - "2 abrechnen",
  // "1 Rechnung offen", "Halle bewerten". Bis 324 stand jedes davon als
  // eigene Karte untereinander, und am Spieltag rutschte das naechste
  // Spiel aus dem Blick.
  // ---- "Zu erledigen" auf Start (Fassung 370)
  //
  // Eine Liste statt Pillen, Karte "Erste Schritte" und Karte "Neu in der
  // App". Jede Zeile hat ihren festen Platz und wird einzeln gesetzt oder
  // weggenommen: die Quellen antworten verschieden schnell, und beim stillen
  // Nachladen soll nichts springen oder zuklappen.
  var AUFGABEN = ["halle", "ausgetragen", "abrechnen", "rechnungen", "jahresmappe", "konten", "probleme", "datenbank", "betrieb", "einrichtung", "neu"];
  function aufgabe(name, zeile) {
    var liste = el("aufgaben-liste");
    function platz(n) { return liste.querySelector(':scope > [data-aufgabe="' + n + '"]'); }
    var alt = platz(name);
    if (zeile) {
      zeile.setAttribute("data-aufgabe", name);
      if (alt && alt.open) zeile.open = true;
      var danach = AUFGABEN.slice(AUFGABEN.indexOf(name) + 1).map(platz).filter(Boolean)[0] || null;
      liste.insertBefore(zeile, danach);
    }
    if (alt) alt.remove();
    el("aufgaben").classList.toggle("versteckt", !liste.children.length);
    // Neues zu lesen ist keine Aufgabe - allein steht es ohne Ueberschrift
    el("aufgaben-titel").classList.toggle("versteckt", liste.children.length === 1 && !!platz("neu"));
  }
  function mitZeichen(zeile, zeichen) {
    var kopf = zeile.classList.contains("falt-kopf") ? zeile : zeile.firstChild;
    kopf.insertBefore(ikone(zeichen), kopf.firstChild);
    return zeile;
  }
  function aufgabeZeile(zeichen, titel, wert, ziel, dringend, vorher) {
    var a = document.createElement("a"); a.className = "falt-kopf"; a.href = ziel;
    if (vorher) a.addEventListener("click", vorher);
    var b = document.createElement("b"); b.textContent = titel; a.appendChild(b);
    var w = document.createElement("span"); w.className = "falt-wert" + (dringend ? " achtung" : ""); w.textContent = wert || ""; a.appendChild(w);
    return mitZeichen(a, zeichen);
  }
  function zeigeNachtrag(p) {
    var ziel = el("nachtrag"), lauf = ziel._lauf = {};
    ziel.innerHTML = "";
    if (!profil || profil.slug !== p.slug) { AUFGABEN.forEach(function (n) { aufgabe(n, null); }); return; }
    // Halle bewerten: das eigene Spiel der letzten drei Tage, wenn die
    // Halle von mir noch keine Bewertung hat
    var jetztMs = Date.now();
    var frisch = funktion("hallen") && sitzungVorhanden() && (p.spiele || []).filter(function (s) {
      var t = new Date(s.beginn).getTime(); return s.halle && t < jetztMs - 3600000 && t > jetztMs - 3 * 86400000;
    }).sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; })[0];
    if (!frisch) aufgabe("halle", null);
    else ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      return st.eingerichtet && st.session && window.Mitglieder.meineBewertungen ? window.Mitglieder.meineBewertungen() : null;
    }).then(function (hallen) {
      if (ziel._lauf !== lauf) return;
      aufgabe("halle", !hallen || hallen[frisch.halle] ? null
        : aufgabeZeile("i-pin", "Halle bewerten", frisch.halle, "#spiel/" + encodeURIComponent(kennungVon(frisch)), false,
          function () { bewertenSprung = true; }));
    }).catch(function () {});
    if (profil && profil.slug === p.slug && funktion("statistik")) {
      var mk = meilensteinKarte(p); if (mk) ziel.appendChild(mk);
      var rh = rueckblickHinweis(p); if (rh) ziel.appendChild(rh);
    }
    if (!funktion("abrechnung")) { aufgabe("abrechnen", null); aufgabe("rechnungen", null); aufgabe("ausgetragen", null); aufgabe("jahresmappe", null); return; }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session) return;
      return window.Mitglieder.offeneAbrechnungen(p.slug, 21);
    }).then(function (offen) {
      if (ziel._lauf !== lauf) return;
      var summe = 0;
      (offen || []).forEach(function (o) { summe += o.betrag || 0; });
      aufgabe("abrechnen", !offen || !offen.length ? null
        : aufgabeZeile("i-euro", offen.length === 1 ? "1 Spiel abrechnen" : offen.length + " Spiele abrechnen",
          summe ? euroText(summe) : "", "#mitglieder/abrechnung", true));
      lauf.offenN = offen && offen.length ? offen.length : 0;
      // Danach: Rechnungen, auf die seit ueber 30 Tagen kein Geld kam.
      return window.Mitglieder && window.Mitglieder.offeneRechnungen
        ? window.Mitglieder.offeneRechnungen(p.slug, 30) : [];
    }).then(function (rg) {
      if (ziel._lauf !== lauf) return;
      appSymbolZahl((lauf.offenN || 0) + (rg && rg.length ? rg.length : 0));
      var summe = 0; (rg || []).forEach(function (x) { summe += x.betrag; });
      aufgabe("rechnungen", !rg || !rg.length ? null
        : aufgabeZeile("i-clock", rg.length === 1 ? "1 Rechnung offen" : rg.length + " Rechnungen offen",
          euroText(summe) + " · 30 Tage", "#mitglieder/abrechnung", true,
          function () { if (window.Mitglieder && window.Mitglieder.geldZeigen) window.Mitglieder.geldZeigen(); }));
      return window.Mitglieder && window.Mitglieder.rechnungenOhneSpiel ? window.Mitglieder.rechnungenOhneSpiel() : [];
    }).then(function (weg) {
      if (ziel._lauf !== lauf) return;
      ausgetragenAufgabe(weg);
      return funktion("jahresmappe") && window.Mitglieder.jahresmappeStand ? window.Mitglieder.jahresmappeStand(p.slug) : null;
    }).then(function (mappe) {
      if (ziel._lauf !== lauf) return;
      aufgabe("jahresmappe", !mappe ? null
        : aufgabeZeile("i-mappe", "Jahresmappe " + mappe.jahr, "ohne Gewähr", "#mitglieder/abrechnung", false,
          function () { window.Mitglieder.jahresmappeZeigen(mappe.jahr); }));
    }).catch(function () {});
  }
  // Fassung 372: esrw.de hat jemand anders eingetragen, an dem Spiel haengt
  // aber schon eine Rechnung. Ein Tipp fragt je Rechnung, ob sie weg soll
  // und ihre Nummer wieder frei wird.
  function ausgetragenAufgabe(weg) {
    if (!weg || !weg.length) { aufgabe("ausgetragen", null); return; }
    var z = document.createElement("button"); z.type = "button"; z.className = "falt-kopf";
    // Der Titel schrumpft nicht (falt-kopf > b): mit der Nummer darin schob
    // er bei 320 px Wert und Pfeil aus der Zeile. Die Nummer steht rechts,
    // den Grund nennt die Frage.
    var b = document.createElement("b"); b.textContent = weg.length === 1 ? "Rechnung freigeben" : weg.length + " Rechnungen freigeben"; z.appendChild(b);
    var w = document.createElement("span"); w.className = "falt-wert achtung";
    w.textContent = weg.length === 1 ? weg[0].nummer : "";
    z.appendChild(w);
    z.addEventListener("click", function () {
      weg.reduce(function (kette, x) { return kette.then(function () { return window.Mitglieder.rechnungAustragenFragen(x.id); }); }, Promise.resolve())
        .then(function () { return window.Mitglieder.rechnungenOhneSpiel(); }).then(ausgetragenAufgabe).catch(function () {});
    });
    aufgabe("ausgetragen", mitZeichen(z, "i-euro"));
  }

  // Die Zahl am App-Symbol (iOS ab 16.4 auf dem Home-Bildschirm, Android,
  // Desktop-Chrome): Spiele zum Abrechnen plus Rechnungen ueber 30 Tage -
  // dieselben Aufgaben, die als Chips auf der Startseite stehen.
  function appSymbolZahl(n) {
    try {
      if (!navigator.setAppBadge) return;
      if (n > 0) navigator.setAppBadge(n).catch(function () {});
      else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {});
    } catch (e) {}
  }
  function euroText(n) {
    return (Math.round((n || 0) * 100) / 100).toLocaleString("de-DE",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  }

  // ------------------------------------------------------ Tauschoptionen

  function fenster(s) {
    var dauer = (daten.spieldauer_minuten || 150) * 60000, b = new Date(s.beginn).getTime();
    return [new Date(s.treffpunkt).getTime(), b + dauer];
  }
  function ueberschneidet(a, b) { var fa = fenster(a), fb = fenster(b); return fa[0] < fb[1] && fb[0] < fa[1]; }
  function kmZwischen(a, b) {
    var r = 6371, p1 = a[0] * Math.PI / 180, p2 = b[0] * Math.PI / 180, dp = (b[0] - a[0]) * Math.PI / 180, dl = (b[1] - a[1]) * Math.PI / 180;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * r * Math.asin(Math.sqrt(h));
  }
  // Die naechste Halle, in der jemand schon gepfiffen hat - mit Namen,
  // damit die Tauschoptionen sagen koennen, woher die Zahl kommt
  function naeheMit(person, hallenName) {
    var ziel = daten.hallen && daten.hallen[hallenName];
    if (!ziel || !person.statistik || !person.statistik.hallen) return null;
    var beste = null;
    person.statistik.hallen.forEach(function (paar) { var k = daten.hallen[paar[0]]; if (!k) return; var d = kmZwischen(k, ziel); if (!beste || d < beste.km) beste = { km: d, halle: paar[0] }; });
    return beste;
  }
  function naeheZu(person, hallenName) { var n = naeheMit(person, hallenName); return n ? n.km : null; }
  function vorname(name) { var t = name.split(","); return (t.length > 1 ? t[1] : t[0]).trim().split(" ")[0]; }

  function tauschOptionen(spiel, ich, sperren) {
    var tag = tagVon(spiel.beginn), gespann = {};
    (spiel.gespann || []).forEach(function (g) { if (g.slug) gespann[g.slug] = 1; });
    var meineAnderen = ich.spiele.filter(function (s) { return s !== spiel && !s.vergangen && tagVon(s.beginn) === tag; });
    var uebernehmen = [], tausch = [];
    daten.personen.forEach(function (p) {
      if (p.slug === ich.slug || gespann[p.slug]) return;
      var sperre = sperren && sperren[p.slug];
      if (sperre === "nein") return;
      var amTag = p.spiele.filter(function (s) { return tagVon(s.beginn) === tag; });
      var frei = amTag.length === 0;
      var passtDazu = amTag.every(function (s) { return !ueberschneidet(s, spiel); });
      var gleicheHalle = amTag.some(function (s) { return s.halle && s.halle === spiel.halle; });
      var kenntHalle = !!(p.statistik && p.statistik.hallen && p.statistik.hallen.some(function (h) { return h[0] === spiel.halle; }));
      var warHSR = !!(p.statistik && p.statistik.rollen && p.statistik.rollen.HSR);
      var nah = naeheMit(p, spiel.halle), km = nah ? nah.km : null;
      var woche = p.spiele.filter(function (s) { return !s.vergangen && Math.abs(new Date(s.beginn) - new Date(spiel.beginn)) / 86400000 <= 3; }).length;
      var gruende = [], punkte = 0;
      if (sperre === "gern") { gruende.push("hat sich freigemeldet"); punkte += 5; }
      if (gleicheHalle) { gruende.push("am selben Tag in dieser Halle"); punkte += 4; }
      else if (frei) { gruende.push("kein Spiel an dem Tag"); punkte += 2; }
      else if (passtDazu) {
        gruende.push("pfeift an dem Tag " + amTag.slice().sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; })
          .map(function (s) { return "um " + uhr(new Date(s.beginn)) + (s.halle ? " in " + s.halle : ""); }).join(" und "));
        punkte += 1;
      }
      if (kenntHalle) { gruende.push("kennt die Halle"); punkte += 2; }
      if (spiel.rolle === "HSR" && warHSR) { gruende.push("war schon HSR"); punkte += 1; }
      if (km !== null && km >= 2 && km <= 25) { gruende.push("pfiff schon in " + nah.halle + ", ~" + Math.round(km) + " km von hier"); punkte += 1; }
      else if (km !== null && km < 2) punkte += 1;
      if (woche === 0) { gruende.push("diese Woche frei"); punkte += 1; } else if (woche >= 3) punkte -= 1;
      if (frei || passtDazu) uebernehmen.push({ person: p, gruende: gruende, punkte: punkte, km: km, gern: sperre === "gern" });
      amTag.forEach(function (seins) {
        if (seins.vergangen) return;
        var seineAnderen = amTag.filter(function (x) { return x !== seins; });
        var ichKann = meineAnderen.every(function (m) { return !ueberschneidet(m, seins); });
        var erKann = seineAnderen.every(function (x) { return !ueberschneidet(x, spiel); });
        if (ichKann && erKann) {
          var wert = punkte;
          if (seins.halle && seins.halle === spiel.halle) wert += 3;
          else if (ich.statistik && ich.statistik.hallen && ich.statistik.hallen.some(function (h) { return h[0] === seins.halle; })) wert += 2;
          var meinWeg = naeheZu(ich, seins.halle);
          if (meinWeg !== null && meinWeg <= 25) wert += 1;
          tausch.push({ person: p, spiel: seins, punkte: wert });
        }
      });
    });
    uebernehmen.sort(function (a, b) { return b.punkte - a.punkte || (a.km || 999) - (b.km || 999); });
    tausch.sort(function (a, b) { return b.punkte - a.punkte; });
    return { uebernehmen: uebernehmen, tausch: tausch };
  }

  function anfrageText(spiel, ich, kandidat, seinSpiel) {
    var d = new Date(spiel.beginn);
    var text = "Hallo " + vorname(kandidat.name) + ", könntest du am " + datumKurz(d) + " um " + uhr(d) + " Uhr das Spiel " +
      (spiel.liga ? spiel.liga + " " : "") + spiel.paarung + (spiel.ort ? " (" + spiel.ort + ")" : "") + " für mich übernehmen?";
    if (seinSpiel) {
      text += " Ich würde dafür dein Spiel um " + uhr(new Date(seinSpiel.beginn)) + " Uhr (" + (seinSpiel.liga ? seinSpiel.liga + " " : "") + seinSpiel.paarung + ") übernehmen.";
    }
    return text + " Treffpunkt wäre " + uhr(new Date(spiel.treffpunkt)) + " Uhr. Danke, " + vorname(ich.name);
  }
  function anfragen(text) {
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Anfrage kopiert, jetzt in WhatsApp einfügen ✓", "gut"); }, function () { kopierBlatt("Anfrage", text); });
    else kopierBlatt("Anfrage", text);
  }
  function kandidatZeile(k, spiel, ich, seinSpiel) {
    var z = document.createElement("div"); z.className = "kandidat";
    var kopf = document.createElement("div"); kopf.className = "kandidat-kopf";
    kopf.appendChild(chip({ name: k.person.name, slug: k.person.slug }, false, k.gern ? "gern" : ""));
    var knopf = document.createElement("button"); knopf.type = "button"; knopf.className = "anfrage"; knopf.textContent = "Anfragen";
    knopf.addEventListener("click", function () { anfragen(anfrageText(spiel, ich, k.person, seinSpiel)); });
    kopf.appendChild(knopf); z.appendChild(kopf);
    var info = document.createElement("div"); info.className = "meta";
    info.textContent = seinSpiel
      ? "sein Spiel: " + uhr(new Date(seinSpiel.beginn)) + " Uhr · " + (seinSpiel.liga ? seinSpiel.liga + " " : "") + seinSpiel.paarung + (seinSpiel.halle ? " · " + seinSpiel.halle : "")
      : (k.gruende.join(" · ") || "zeitlich möglich");
    z.appendChild(info);
    return z;
  }

  function tauschBereich(spiel, ich) {
    var box = document.createElement("details"); box.className = "tausch";
    var kopf = document.createElement("summary"); kopf.textContent = "Tauschoptionen"; box.appendChild(kopf);
    var inhalt = document.createElement("div"); box.appendChild(inhalt);
    box.addEventListener("toggle", function () {
      if (!box.open || inhalt.childNodes.length) return;
      var lade = document.createElement("p"); lade.className = "meta"; lade.textContent = "Prüfe Anmeldung …"; inhalt.appendChild(lade);
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) {
          inhalt.innerHTML = "";
          if (!st.eingerichtet) { inhalt.appendChild(leerZustand("Tauschoptionen gibt es im Mitgliederbereich, der ist noch nicht eingerichtet.")); return; }
          if (!st.session) {
            var p1 = document.createElement("p"); p1.className = "meta";
            p1.appendChild(document.createTextNode("Tauschoptionen gibt es nur angemeldet. "));
            var a = document.createElement("a"); a.href = "#mitglieder"; a.textContent = "Zum Mitgliederbereich"; p1.appendChild(a);
            inhalt.appendChild(p1); return;
          }
          return window.Mitglieder.sperrenAm(spiel.beginn).then(function (sperren) { tauschRendern(spiel, ich, inhalt, sperren || {}); });
        })
        .catch(function (e) { inhalt.textContent = "Nicht verfügbar: " + (e.message || e); });
    });
    return box;
  }

  function tauschRendern(spiel, ich, inhalt, sperren) {
    var o = tauschOptionen(spiel, ich, sperren);
    var zeigen = 6;

    var gruppe = document.createElement("button"); gruppe.type = "button"; gruppe.className = "anfrage zweit gruppe-anfrage";
    gruppe.appendChild(ikone("i-users")); gruppe.appendChild(document.createTextNode("In der Gruppe fragen (Text teilen)"));
    gruppe.addEventListener("click", function () {
      var d = new Date(spiel.beginn);
      anfragen("Hallo zusammen, ich suche Ersatz für " + datumKurz(d) + " " + uhr(d) + " Uhr: " + (spiel.liga ? spiel.liga + " " : "") + spiel.paarung +
        (spiel.halle ? " in " + spiel.halle : "") + " (" + (spiel.rolle || "SR") + ", Treffpunkt " + uhr(new Date(spiel.treffpunkt)) + " Uhr). Wer kann? Danke, " + vorname(ich.name));
    });
    inhalt.appendChild(gruppe);
    var suche = document.createElement("button"); suche.type = "button"; suche.className = "anfrage zweit";
    suche.appendChild(ikone("i-swap")); suche.appendChild(document.createTextNode("Ersatz in der Tauschbörse suchen"));
    suche.addEventListener("click", function () {
      suche.disabled = true;
      window.Mitglieder.gesuchAnlegen(spiel, ich).then(function (ok) {
        suche.textContent = ok ? "In der Tauschbörse eingestellt ✓" : "Konnte nicht eingestellt werden";
      });
    });
    inhalt.appendChild(suche);

    // Fassung 374: wer uebernehmen koennte, zeigt "Ersatz finden" - mit
    // Fahrzeit und Wohnort statt nur mit dem Tag.
    if (funktion("ersatz")) {
      var verweis = document.createElement("p"); verweis.className = "meta tausch-verweis"; verweis.textContent = "Wer übernehmen könnte, zeigt die Karte „Ersatz finden“."; inhalt.appendChild(verweis);
    } else {
      var h1 = document.createElement("h4"); h1.textContent = "Könnten übernehmen"; inhalt.appendChild(h1);
      if (!o.uebernehmen.length) inhalt.appendChild(leerZustand("Niemand im Datenfenster, der frei wäre."));
      o.uebernehmen.slice(0, zeigen).forEach(function (k) { inhalt.appendChild(kandidatZeile(k, spiel, ich)); });
      if (o.uebernehmen.length > zeigen) {
        var mehr = document.createElement("button"); mehr.type = "button"; mehr.className = "textknopf"; mehr.textContent = "alle " + o.uebernehmen.length + " anzeigen";
        mehr.addEventListener("click", function () { o.uebernehmen.slice(zeigen).forEach(function (k) { inhalt.insertBefore(kandidatZeile(k, spiel, ich), mehr); }); mehr.remove(); });
        inhalt.appendChild(mehr);
      }
    }
    var h2 = document.createElement("h4"); h2.textContent = "Tausch am selben Tag"; inhalt.appendChild(h2);
    if (!o.tausch.length) inhalt.appendChild(leerZustand("Kein Kollege mit einem tauschbaren Spiel an diesem Tag."));
    o.tausch.slice(0, zeigen).forEach(function (k) { inhalt.appendChild(kandidatZeile(k, spiel, ich, k.spiel)); });
    if (o.tausch.length > zeigen) {
      var mehr2 = document.createElement("button"); mehr2.type = "button"; mehr2.className = "textknopf"; mehr2.textContent = "alle " + o.tausch.length + " anzeigen";
      mehr2.addEventListener("click", function () { o.tausch.slice(zeigen).forEach(function (k) { inhalt.insertBefore(kandidatZeile(k, spiel, ich, k.spiel), mehr2); }); mehr2.remove(); });
      inhalt.appendChild(mehr2);
    }
    var fuss = document.createElement("p"); fuss.className = "meta";
    fuss.textContent = "Vorschläge aus den Einteilungen der letzten 30 Tage und der kommenden Spiele, abzüglich Kollegen, die sich für den Tag abgemeldet haben. Urlaub und Lizenz kennt die Liste nicht, fragen musst du selbst.";
    inhalt.appendChild(fuss);
  }

  // ------------------------------------------------------- Ersatz finden
  //
  // Fassung 374: wer kann mein Spiel uebernehmen? Frei heisst: kein Spiel,
  // das sich mit meinem ueberschneidet, und vom eigenen Spiel davor rechtzeitig
  // hier bzw. nach meinem rechtzeitig beim naechsten. Die Fahrt zwischen zwei
  // Hallen ist geschaetzt (Luftlinie mal 1,3 bei 70 km/h, dazu 15 Minuten
  // fuers Umziehen) - fuer eine Liste aller Kollegen gibt es keine Routen,
  // der OSRM-Server ist ein Gemeingut. Wer kurz davor pfeift, faehrt ab der
  // Halle los, alle anderen ab dem Wohnort, den sie selbst geteilt haben
  // (v15) - seit 375 auch, wer zwischen zwei Spielen heimkommt.
  function ersatzKm(a, b) { return kmZwischen(a, b) * 1.3; }
  function ersatzFahrMin(a, b) { return Math.round(ersatzKm(a, b) / 70 * 60) + 15; }
  function ersatzKmText(km) { return "ca. " + (km < 10 ? Math.max(1, Math.round(km)) : Math.round(km / 5) * 5) + " km"; }
  // o: { hallen, wohnorte, sperren, dauer (Minuten ab dem Bully) }
  // Ohne geteilten Wohnort laesst sich der Heimweg nicht rechnen: ab drei
  // freien Stunden zwischen zwei Spielen faehrt man vermutlich heim.
  var ERSATZ_HEIM_OHNE_ORT = 180;
  function ersatzPruefen(spiel, p, o) {
    o = o || {};
    var hallen = o.hallen || {}, sperren = o.sperren || {}, dauer = (o.dauer || 150) * 60000;
    var ziel = hallen[spiel.halle] || null, k = kennungVon(spiel), tag = new Date(spiel.beginn).toDateString();
    var anstoss = new Date(spiel.beginn).getTime(), treff = new Date(spiel.treffpunkt || spiel.beginn).getTime(), ende = anstoss + dauer;
    var amTag = (p.spiele || []).filter(function (x) { return kennungVon(x) !== k && new Date(x.beginn).toDateString() === tag; })
      .sort(function (a, b) { return a.beginn < b.beginn ? -1 : 1; });
    var r = { person: p, spiel: spiel, moeglich: true, kurz: "", km: null, von: null, ort: "", naehe: null, naeheSpiel: null,
              davor: null, danach: null, konflikt: null, zuhause: false,
              frei: !amTag.length, gern: sperren[p.slug] === "gern", unsicher: false, linie: false };
    if (sperren[p.slug] === "nein") { r.moeglich = false; r.kurz = "abgemeldet"; return r; }
    for (var i = 0; i < amTag.length; i++) {
      var x = amTag[i], xa = new Date(x.beginn).getTime(), xt = new Date(x.treffpunkt || x.beginn).getTime(), xh = hallen[x.halle] || null;
      var fahrt = ziel && xh ? ersatzFahrMin(xh, ziel) : null;
      // Ohne Lage einer der Hallen: eine Stunde Luft, und es steht dabei
      if (fahrt === null) r.unsicher = true;
      var luft = (fahrt === null ? 60 : fahrt) * 60000;
      var passt = xa <= anstoss ? xa + dauer + luft <= treff : ende + luft <= xt;
      if (!passt) { r.moeglich = false; r.konflikt = x; r.kurz = xa < ende && anstoss < xa + dauer ? "gleichzeitig" : "zu knapp"; return r; }
      if (xa <= anstoss) r.davor = x; else if (!r.danach) r.danach = x;
    }
    var w = (o.wohnorte || {})[p.slug], heim = w && w.lat != null && w.lon != null ? [w.lat, w.lon] : null, davor = r.davor;
    // Morgens ein Spiel, abends meins: wer dazwischen heimkommt (hin, eine
    // Stunde zu Hause, wieder los), faehrt ab dem Wohnort und nicht ab der
    // Halle vom Vormittag.
    if (davor) {
      var dh = hallen[davor.halle] || null, luecke = (treff - new Date(davor.beginn).getTime() - dauer) / 60000;
      r.zuhause = heim && ziel ? (dh ? ersatzFahrMin(dh, heim) : 60) + ersatzFahrMin(heim, ziel) + 60 <= luecke : luecke >= ERSATZ_HEIM_OHNE_ORT;
    }
    if (davor && !r.zuhause) { r.von = "halle"; r.ort = davor.halle || ""; if (ziel && hallen[davor.halle]) r.km = ersatzKm(hallen[davor.halle], ziel); }
    else if (heim && ziel) { r.von = "wohnort"; r.ort = w.ort || ""; r.km = ersatzKm(heim, ziel); }
    // Ohne geteilten Wohnort nur ein Anhalt: die naechste Halle aus den
    // eigenen Spielen im Datenfenster (die stehen fuer alle in den Daten).
    // Welches Spiel das war, steht in der Zeile dabei.
    if (r.km === null && ziel) (p.spiele || []).forEach(function (x) {
      var h = hallen[x.halle]; if (!h) return;
      var d = ersatzKm(h, ziel); if (r.naehe === null || d < r.naehe) { r.naehe = d; r.naeheSpiel = x; }
    });
    if (spiel.rolle === "HSR") {
      var rollen = (p.spiele || []).map(function (x) { return x.rolle; }).filter(Boolean);
      r.linie = rollen.length >= 2 && rollen.every(function (x) { return x === "LSR"; });
    }
    return r;
  }
  // Wer es schafft vor wem nicht; mit Entfernung vor ohne, die naechsten zuerst
  function ersatzFolge(a, b) {
    if (a.moeglich !== b.moeglich) return a.moeglich ? -1 : 1;
    if ((a.km === null) !== (b.km === null)) return a.km === null ? 1 : -1;
    if (a.km !== null && Math.abs(a.km - b.km) >= 0.5) return a.km - b.km;
    if (a.gern !== b.gern) return a.gern ? -1 : 1;
    var na = a.naehe === null ? 9999 : a.naehe, nb = b.naehe === null ? 9999 : b.naehe;
    if (Math.abs(na - nb) >= 0.5) return na - nb;
    return lesbarName(a.person.name).localeCompare(lesbarName(b.person.name), "de");
  }
  // Rechts in der Auswahl "Wer uebernimmt?" - kurz
  function ersatzKurz(r) {
    if (!r.moeglich) return r.kurz;
    if (r.km !== null) return ersatzKmText(r.km);
    return r.frei ? "frei" : "passt";
  }
  // "pfeift vorher um 10:00 in X": am selben Tag mit Uhrzeit, sonst mit Datum
  function ersatzSpielSatz(x, spiel, jetzt) {
    var d = new Date(x.beginn), b = new Date(spiel.beginn), halle = x.halle ? " in " + x.halle : "";
    if (d.toDateString() === b.toDateString()) return "pfeift " + (d.getTime() <= b.getTime() ? "vorher" : "danach") + " um " + uhr(d) + halle;
    return (d.getTime() < (jetzt || Date.now()) ? "pfiff am " : "pfeift am ") + datumKurz(d) + halle;
  }
  // Unter dem Namen in "Wer uebernimmt?": nur die Spiele des Tages
  function ersatzTag(r) {
    if (!r.moeglich) return r.konflikt ? ersatzSpielSatz(r.konflikt, r.spiel) : "";
    return [r.davor, r.danach].filter(Boolean).map(function (x) { return ersatzSpielSatz(x, r.spiel); }).join(" · ");
  }
  // Die Zeile unter dem Namen in "Ersatz finden": woher, wie weit und
  // welches Spiel dahintersteht
  function ersatzInfo(r, jetzt) {
    var t = [], anhalt = r.von === null && r.naeheSpiel ? ", " + ersatzKmText(r.naehe) + " von hier" : "";
    function satz(x, zusatz) { return ersatzSpielSatz(x, r.spiel, jetzt) + (x === r.naeheSpiel ? anhalt : "") + (zusatz || ""); }
    if (r.von === "halle") t.push(satz(r.davor) + (r.km !== null ? " · " + ersatzKmText(r.km) : ""));
    else {
      t.push(r.von === "wohnort" ? (r.ort ? r.ort + " · " : "") + ersatzKmText(r.km) : "Wohnort nicht geteilt");
      if (anhalt && r.naeheSpiel !== r.davor && r.naeheSpiel !== r.danach) t.push(satz(r.naeheSpiel));
      if (r.davor) t.push(satz(r.davor, r.von === "wohnort" ? ", dazwischen zu Hause" : ", dazwischen wohl zu Hause"));
    }
    if (r.danach) t.push(satz(r.danach));
    if (r.gern) t.push("hat sich freigemeldet");
    if (r.unsicher) t.push("Fahrzeit unbekannt");
    if (r.linie) t.push("zuletzt nur Linie");
    return t.join(" · ");
  }
  function lesbarName(name) { return String(name || "").split(",").reverse().join(" ").trim(); }
  function ersatzOptionen(o) {
    return { hallen: daten.hallen || {}, wohnorte: (o && o.wohnorte) || {}, sperren: (o && o.sperren) || {}, dauer: daten.spieldauer_minuten || 150 };
  }
  // Wohnorte, Nummern und Sperrtage aus dem Mitgliederbereich. Scheitert es,
  // geht es ohne: dann ohne Entfernung und Nummern, aber nicht gar nicht.
  function ersatzDatenHolen(beginn) {
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.ersatzDaten ? window.Mitglieder.ersatzDaten(beginn) : null; })
      .catch(function () { return null; });
  }
  // Die Spielseite zeigt das Spiel aus daten.spiele: dort steht keine
  // eigene Rolle, und in manchen Daten das Gespann nur unter "gespann".
  function ersatzRolle(s, slug) {
    var b = (s.besetzung || []).concat(s.gespann || []).filter(function (x) { return x.slug === slug; })[0];
    return s.rolle || (b && b.rolle) || "SR";
  }
  function ersatzKandidaten(s, ich, o) {
    var opt = ersatzOptionen(o), gespann = (s.besetzung || []).concat(s.gespann || []);
    var sp = Object.assign({}, s, { rolle: ersatzRolle(s, ich.slug) });
    return (daten.personen || []).filter(function (p) {
      return p.slug && p.slug !== ich.slug && !gespann.some(function (b) { return b.slug === p.slug; });
    }).map(function (p) { return ersatzPruefen(sp, p, opt); }).sort(ersatzFolge);
  }
  function ersatzKarte(k, s, ich) {
    var satz = document.createElement("p"); satz.className = "meta";
    var schon = ersatzSumme(ersatzStaende(ersatzMerkLesen(), kennungVon(s)));
    satz.textContent = "Wer an dem Tag frei ist und es zeitlich schafft, nach Entfernung zur Halle."
      + (schon ? " Bisher " + schon.replace(/ · /g, ", ") + "." : "");
    k.appendChild(satz);
    var knopf = document.createElement("button"); knopf.type = "button"; knopf.className = "anfrage zweit ersatz-start";
    knopf.appendChild(ikone("i-users")); knopf.appendChild(document.createTextNode("Freie Kollegen zeigen"));
    var liste = document.createElement("div");
    knopf.addEventListener("click", function () {
      knopf.disabled = true; knopf.lastChild.textContent = "Suche …";
      ersatzDatenHolen(s.beginn).then(function (o) { knopf.remove(); ersatzRendern(liste, s, ich, o); });
    });
    k.appendChild(knopf); k.appendChild(liste);
  }
  function ersatzRendern(ziel, s, ich, o) {
    var alle = ersatzKandidaten(s, ich, o), gut = alle.filter(function (r) { return r.moeglich; });
    var mitOrt = Object.keys((o && o.wohnorte) || {}).filter(function (slug) { return slug !== ich.slug; }).length;
    ziel.innerHTML = "";
    if (!o) { var ohne = document.createElement("p"); ohne.className = "hinweis"; ohne.textContent = "Wohnorte und Nummern ließen sich nicht laden, die Liste ist ohne Entfernung."; ziel.appendChild(ohne); }
    if (!gut.length) ziel.appendChild(leerZustand("Niemand in den Einteilungen, der an dem Tag frei wäre und es schafft."));
    else {
      var summe = document.createElement("p"); summe.className = "ersatz-summe";
      var geaendert = function () {
        var t = ersatzSumme(ersatzStaende(ersatzMerkLesen(), kennungVon(s)));
        summe.textContent = t; summe.classList.toggle("versteckt", !t);
      };
      ziel.appendChild(summe); geaendert();
      var gruppe = document.createElement("div"); gruppe.className = "falt-gruppe ersatz-liste"; ziel.appendChild(gruppe);
      var zeigen = 8;
      gut.slice(0, zeigen).forEach(function (r) { gruppe.appendChild(ersatzZeile(r, s, ich, o, geaendert)); });
      if (gut.length > zeigen) {
        var mehr = document.createElement("button"); mehr.type = "button"; mehr.className = "textknopf liste-mehr"; mehr.textContent = "Alle " + gut.length + " zeigen";
        mehr.addEventListener("click", function () { gut.slice(zeigen).forEach(function (r) { gruppe.appendChild(ersatzZeile(r, s, ich, o, geaendert)); }); mehr.remove(); });
        ziel.appendChild(mehr);
      }
    }
    var gr = document.createElement("button"); gr.type = "button"; gr.className = "anfrage zweit gruppe-anfrage";
    gr.appendChild(ikone("i-teilen")); gr.appendChild(document.createTextNode("In der Gruppe fragen"));
    gr.addEventListener("click", function () {
      var d = new Date(s.beginn);
      anfragen("Hallo zusammen, ich suche Ersatz für " + datumKurz(d) + " " + uhr(d) + " Uhr: " + (s.liga ? s.liga + " " : "") + s.paarung +
        (s.halle ? " in " + s.halle : "") + " (" + ersatzRolle(s, ich.slug) + ", Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr). Wer kann? Danke, " + vorname(ich.name));
    });
    if (funktion("ersatz_mehrere") && gut.length > 1) {
      var mm = document.createElement("button"); mm.type = "button"; mm.className = "anfrage zweit ersatz-mehrere";
      mm.appendChild(ikone("i-chat")); mm.appendChild(document.createTextNode("Mehrere anfragen"));
      var mb = betaMarke("ersatz_mehrere"); if (mb) mm.appendChild(mb);
      mm.addEventListener("click", function () { ersatzMehrere(s, ich, o, gut).then(function () { ersatzRendern(ziel, s, ich, o); }); });
      ziel.appendChild(mm);
    }
    ziel.appendChild(gr);
    var fuss = document.createElement("p"); fuss.className = "meta ersatz-fuss";
    var weg = alle.length - gut.length;
    fuss.textContent = (weg === 1 ? "Einer fehlt in der Liste: pfeift zur selben Zeit, schafft es nicht rechtzeitig oder hat sich abgemeldet. "
      : weg ? weg + " fehlen in der Liste: pfeifen zur selben Zeit, schaffen es nicht rechtzeitig oder haben sich abgemeldet. " : "")
      + "Die Entfernung kennt die App nur von Kollegen, die ihren Wohnort teilen (" + mitOrt + " von " + alle.length + "), sonst ab der Halle davor. Fahrzeiten sind geschätzt. Ob jemand die Liga pfeifen darf, weiß sie nicht; eingetragen wird auf esrw.de.";
    ziel.appendChild(fuss);
    if (o && !o.eigenerOrt) {
      var mo = document.createElement("a"); mo.className = "textknopf"; mo.href = "#mitglieder/profil"; mo.textContent = "Eigenen Wohnort teilen";
      ziel.appendChild(mo);
    }
  }
  // Version 1.10: angefragt, sagt zu, sagt ab - je Spiel und Kollege, nur
  // auf diesem Geraet. Ohne DOM, im Spielplantest. Spiele, die laenger als
  // einen Tag vorbei sind, fallen beim Schreiben weg.
  var ERSATZ_MERK = "ersatz-anfragen";
  function ersatzMerkLesen() { try { return JSON.parse(lesen(ERSATZ_MERK) || "{}") || {}; } catch (e) { return {}; } }
  function ersatzMerken(alle, kennung, beginn, slug, stand, jetzt) {
    var neu = {};
    Object.keys(alle || {}).forEach(function (k) { var e = alle[k]; if (e && e._b > jetzt - 864e5) neu[k] = e; });
    var e = Object.assign({}, neu[kennung] || {}); e._b = new Date(beginn).getTime();
    if (stand) e[slug] = { s: stand, t: jetzt }; else delete e[slug];
    if (Object.keys(e).length > 1) neu[kennung] = e; else delete neu[kennung];
    return neu;
  }
  function ersatzStaende(alle, kennung) {
    var e = (alle || {})[kennung] || {}, z = { gefragt: 0, ab: 0, zu: 0 };
    Object.keys(e).forEach(function (k) { if (k !== "_b" && e[k] && z[e[k].s] !== undefined) z[e[k].s]++; });
    return z;
  }
  function ersatzSumme(z) {
    var n = z.gefragt + z.ab + z.zu;
    if (!n) return "";
    return [n + " angefragt", z.zu ? z.zu + (z.zu === 1 ? " sagt zu" : " sagen zu") : "", z.ab ? z.ab + (z.ab === 1 ? " sagt ab" : " sagen ab") : ""]
      .filter(Boolean).join(" · ");
  }
  function ersatzStandText(e, jetzt) {
    if (!e) return "";
    if (e.s === "zu") return "Sagt zu ✓";
    if (e.s === "ab") return "Sagt ab";
    var d = new Date(e.t);
    return "Angefragt " + (new Date(jetzt).toDateString() === d.toDateString() ? "" : datumKurz(d) + " ") + uhr(d) + " Uhr";
  }
  // Die fertige Anfrage, mit allem, was der Kollege zum Zusagen braucht -
  // ohne Rueckfrage nach Zeit, Halle oder Gespann. Ohne DOM, im Spielplantest.
  function ersatzAnfrageText(s, ich, p) {
    var d = new Date(s.beginn), t = s.treffpunkt ? new Date(s.treffpunkt) : null, gesehen = {};
    var mit = (s.besetzung || []).concat(s.gespann || []).filter(function (b) {
      var sch = b && (b.slug || b.name);
      if (!sch || b.slug === ich.slug || b.slug === p.slug || gesehen[sch]) return false;
      gesehen[sch] = true; return true;
    });
    var zeilen = ["Hallo " + vorname(p.name || p.slug || "") + ", kannst du ein Spiel für mich übernehmen?", "",
      datumKurz(d) + ", Bully " + uhr(d) + " Uhr" + (t ? ", Treffpunkt " + uhr(t) + " Uhr" : ""),
      (s.liga ? s.liga + ": " : "") + s.paarung];
    if (s.ort || s.halle) zeilen.push(s.ort || s.halle);
    zeilen.push("Als " + rollenName(ersatzRolle(s, ich.slug)) + (s.system >= 3 ? " im " + s.system + "er-System" : "")
      + (mit.length ? ", mit " + mit.map(function (b) { return lesbarName(b.name || b.slug) + (b.rolle ? " (" + b.rolle + ")" : ""); }).join(", ") : ""));
    zeilen.push("", "Sag mir kurz Bescheid, ob du kannst. Danke! " + vorname(ich.name || ich.slug || ""));
    return zeilen.join("\n");
  }
  // Die Anfrage zum Ansehen, dann WhatsApp, SMS oder Teilen. Ohne Nummer
  // bleibt Teilen - die Nummer gibt jeder selbst frei. Antwort: ob sie raus ist.
  function ersatzAnfrage(s, ich, p, nr) {
    var text = ersatzAnfrageText(s, ich, p);
    var vorschau = document.createElement("div"); vorschau.className = "anfrage-vorschau"; vorschau.textContent = text;
    var wahl = [vorschau];
    function weg(wert, titel, unter, href) {
      var z = document.createElement(href ? "a" : "button"); z.className = "falt-kopf"; z._wert = wert;
      if (href) { z.href = href; if (/^https:/.test(href)) { z.target = "_blank"; z.rel = "noopener"; } } else z.type = "button";
      var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = titel;
      var u = document.createElement("small"); u.textContent = unter; b.appendChild(u); z.appendChild(b);
      wahl.push(z);
    }
    if (nr) {
      weg("wa", "Per WhatsApp", "Die Nachricht steht schon drin, du kannst sie dort noch ändern", nr.wa + "?text=" + encodeURIComponent(text));
      weg("sms", "Per SMS", "Ebenso, als normale Nachricht", "sms:" + nr.tel.replace(/^tel:/, "") + "?&body=" + encodeURIComponent(text));
    }
    weg("teilen", navigator.share ? "Teilen" : "Kopieren", navigator.share ? "Signal, Mail oder eine andere App" : "In die Zwischenablage, dann einfügen");
    return nachfrage({ titel: "Anfrage an " + vorname(p.name || p.slug || ""),
      text: nr ? "" : "Keine Nummer freigegeben, also über eine andere App.", wahl: wahl, ja: false, nein: "Schließen" })
      .then(function (w) {
        if (w === "teilen") anfragen(text);
        return w === "wa" || w === "sms" || w === "teilen";
      });
  }
  // Version 1.20 (Beta): erst auswaehlen, dann der Reihe nach per WhatsApp.
  // Ein Link je Person - mehrere Fenster auf einmal oeffnet kein Handy.
  function ersatzSetzen(s, slug, stand) {
    schreiben(ERSATZ_MERK, JSON.stringify(ersatzMerken(ersatzMerkLesen(), kennungVon(s), s.beginn, slug, stand, Date.now())));
  }
  function ersatzMehrere(s, ich, o, gut) {
    var merk = ersatzMerkLesen()[kennungVon(s)] || {}, gewaehlt = [];
    var zeilen = gut.slice(0, 25).map(function (r) {
      var p = r.person, nr = o && o.nummern && o.nummern[p.slug], st = merk[p.slug];
      var z = document.createElement("label"); z.className = "falt-kopf ersatz-wahl" + (nr ? "" : " ohne");
      var c = document.createElement("input"); c.type = "checkbox"; c.disabled = !nr;
      c.addEventListener("change", function () {
        if (c.checked) gewaehlt.push(r); else gewaehlt = gewaehlt.filter(function (x) { return x !== r; });
      });
      var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = lesbarName(p.name);
      var u = document.createElement("small");
      u.textContent = !nr ? "Keine Nummer freigegeben" : st ? ersatzStandText(st, Date.now()) : amStueck(ersatzKurz(r));
      b.appendChild(u); z.appendChild(b); z.appendChild(c);
      return z;
    });
    return nachfrage({ titel: "Wen fragen?", text: "Wähle aus, wen du fragen willst. Danach schickst du jedem die fertige Nachricht, einen nach dem anderen.",
      wahl: zeilen, ja: "Weiter" }).then(function (ok) {
      if (!ok || !gewaehlt.length) return;
      var reihe = gewaehlt.map(function (r) {
        var p = r.person, nr = o.nummern[p.slug];
        var z = document.createElement("div"); z.className = "falt-kopf ersatz-reihe";
        var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = lesbarName(p.name);
        var u = document.createElement("small"); u.textContent = "Noch nicht geschickt"; b.appendChild(u);
        var a = document.createElement("a"); a.className = "anfrage"; a.target = "_blank"; a.rel = "noopener";
        a.href = nr.wa + "?text=" + encodeURIComponent(ersatzAnfrageText(s, ich, p));
        a.appendChild(ikone("i-chat")); a.appendChild(document.createTextNode("WhatsApp"));
        a.addEventListener("click", function () {
          ersatzSetzen(s, p.slug, "gefragt");
          z.classList.add("ersatz-geschickt"); u.textContent = "Geschickt ✓"; a.lastChild.textContent = "Nochmal";
        });
        z.appendChild(b); z.appendChild(a);
        return z;
      });
      return nachfrage({ titel: gewaehlt.length === 1 ? "Anfrage an 1" : "Anfrage an " + gewaehlt.length,
        text: "Tippe der Reihe nach auf WhatsApp. Die Nachricht steht schon drin, abschicken musst du sie dort selbst.",
        wahl: reihe, ja: false, nein: "Fertig" });
    });
  }
  // Wer zusagt, bekommt gleich "Kann nicht, jemand uebernimmt" mit seinem
  // Namen - ohne das Recht dazu den Hinweis auf esrw.de.
  function ersatzZeile(r, s, ich, o, geaendert) {
    var p = r.person, kennung = kennungVon(s);
    var stand = (ersatzMerkLesen()[kennung] || {})[p.slug] || null;
    var z = document.createElement("div"); z.className = "ersatz-zeile" + (r.gern ? " gern" : "") + (stand ? " " + stand.s : "");
    var av = document.createElement("i"); av.className = "avatar"; av.textContent = initialen(p.name || p.slug);
    av.style.backgroundColor = farbeFuer(p.slug); av.setAttribute("data-slug", p.slug); bildAnwenden(av, p.slug); z.appendChild(av);
    var mitte = document.createElement("div"); mitte.className = "ersatz-mitte";
    var b = document.createElement("b"); b.textContent = lesbarName(p.name); mitte.appendChild(b);
    var info = document.createElement("small"); info.textContent = amStueck(ersatzInfo(r)); mitte.appendChild(info);
    if (stand) { var st = document.createElement("small"); st.className = "ersatz-stand"; st.textContent = ersatzStandText(stand, Date.now()); mitte.appendChild(st); }
    var kn = document.createElement("div"); kn.className = "ersatz-knoepfe";
    var nr = o && o.nummern && o.nummern[p.slug], vn = vorname(p.name || p.slug);
    function knopf(text, ik, titel, tun, haupt) {
      var k = document.createElement("button"); k.type = "button"; if (haupt) k.className = "ersatz-zu";
      if (ik) k.appendChild(ikone(ik));
      k.appendChild(document.createTextNode(text)); if (titel) k.title = titel;
      k.addEventListener("click", tun); kn.appendChild(k);
    }
    function setzen(neu) {
      schreiben(ERSATZ_MERK, JSON.stringify(ersatzMerken(ersatzMerkLesen(), kennung, s.beginn, p.slug, neu, Date.now())));
      if (z.parentNode) z.parentNode.replaceChild(ersatzZeile(r, s, ich, o, geaendert), z);
      if (geaendert) geaendert();
    }
    function abgeben() { spielAbgeben(s, { slug: p.slug, name: p.name }); }
    if (nr) {
      var tel = document.createElement("a"); tel.href = nr.tel; tel.appendChild(ikone("i-telefon")); tel.appendChild(document.createTextNode("Anrufen"));
      // Erst nach dem Tippen neu zeichnen - sonst ist der Link weg, bevor
      // das Telefon ihn bekommt
      tel.addEventListener("click", function () { if (!stand) setTimeout(function () { setzen("gefragt"); }, 400); });
      kn.appendChild(tel);
    }
    knopf("Anfrage", "i-chat", "Fertige Nachricht mit Tag, Bully, Halle und Gespann", function () {
      ersatzAnfrage(s, ich, p, nr).then(function (raus) { if (raus && !(stand && stand.s === "zu")) setzen("gefragt"); });
    });
    if (stand && stand.s === "gefragt") {
      knopf("Sagt zu", "i-check", "", function () {
        setzen("zu");
        if (o && o.darf) { abgeben(); return; }
        nachfrage({ titel: vn + " übernimmt", text: "Trag es auf esrw.de ein oder sag dem Obmann Bescheid. Bis dahin steht das Spiel weiter bei dir.",
          ja: "Verstanden", nein: false });
      });
      knopf("Sagt ab", "i-x", "", function () { setzen("ab"); });
    } else {
      if (o && o.darf && !(stand && stand.s === "ab")) knopf("Übernimmt", "i-swap", "Das Spiel an " + vn + " abgeben", abgeben, !!stand);
      if (stand) knopf("Zurücksetzen", null, "Anfrage vergessen", function () { setzen(null); });
    }
    z.appendChild(mitte); z.appendChild(kn);
    return z;
  }

  // Fassung 374: selbst abgegeben, und der Kollege sagt doch ab. Beim
  // Abgeben merkt sich die neue Zeile im Gespann, fuer wen sie steht
  // (statt) - nach dem naechsten Lauf kennen die Daten nur noch das neue
  // Gespann. Zurueck heisst: dieselbe Korrektur mit dem alten Namen. Sagt
  // esrw.de danach dasselbe, loest der Lauf sie auf (besetzung_korrigieren).
  function abgabeVonMir(s) {
    var k = korrekturen[kennungVon(s)];
    if (!k || !k.besetzung || !profil || !profil.slug) return null;
    for (var i = 0; i < k.besetzung.length; i++) {
      var b = k.besetzung[i];
      if (b && b.statt && b.statt.slug === profil.slug) return { korrektur: k, an: b, index: i };
    }
    return null;
  }
  function abgabeKarte(k, s, ab) {
    var t = document.createElement("p"); t.textContent = "Du hast das Spiel an " + lesbarName(ab.an.name) + " abgegeben.";
    k.appendChild(t);
    var zk = document.createElement("button"); zk.type = "button"; zk.className = "anfrage zweit versteckt";
    zk.appendChild(ikone("i-swap")); zk.appendChild(document.createTextNode("Doch selbst pfeifen"));
    zk.addEventListener("click", function () { abgabeZuruecknehmen(s, ab); });
    k.appendChild(zk);
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.darfKorrigieren ? window.Mitglieder.darfKorrigieren() : false; })
      .then(function (ja) { if (ja) zk.classList.remove("versteckt"); }).catch(function () {});
  }
  function abgabeZuruecknehmen(s, ab) {
    var kennung = kennungVon(s), statt = ab.an.statt, vn = vorname(ab.an.name);
    nachfrage({ titel: "Doch selbst pfeifen?",
      text: "Du pfeifst wieder als " + (ab.an.rolle || "SR") + ", bei " + vn + " verschwindet das Spiel. Sag " + vn + " Bescheid.",
      ja: "Selbst pfeifen" })
      .then(function (ok) {
        if (!ok) return;
        var besetzung = (ab.korrektur.besetzung || []).map(function (b, i) {
          return i === ab.index ? { slug: statt.slug || null, name: statt.name, rolle: b.rolle || "SR" }
                                : { slug: b.slug || null, name: b.name, rolle: b.rolle || "SR" };
        });
        return window.Mitglieder.korrekturSpeichern(kennung, { besetzung: besetzung }).then(function (gut) {
          if (!gut) { toast("Ging nicht. Bitte mit Netz noch einmal versuchen.", "warn"); return; }
          return korrekturenLaden(false)
            .then(function () { return window.Mitglieder.rechnungZurueck ? window.Mitglieder.rechnungZurueck(kennung) : null; })
            .then(function (rg) {
              if (el("spiel")._kennung === kennung && location.hash.indexOf("#spiel/") === 0) zeigeSpiel(kennung);
              var text = "Das Spiel steht wieder bei dir."
                + (rg && rg.art === "zurueck" ? " Rechnung " + rg.nummer + " gehört wieder zu diesem Spiel." : "")
                + (rg && rg.art === "entfallen" ? " Rechnung " + rg.nummer + " steht auf „entfällt“. Gilt sie wieder, öffne sie unter Abrechnung." : "")
                + "\n\nSag auch dem Obmann Bescheid. Sobald esrw.de wieder dasselbe zeigt, gilt esrw.de wie vorher.";
              return nachfrage({ titel: "Wieder deins ✓", text: text, ja: false, nein: "Fertig" });
            });
        });
      });
  }

  // ----------------------------------------------------------- Spielplan

  function tagTitel(d) {
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var tag = new Date(d); tag.setHours(0, 0, 0, 0);
    var diff = Math.round((tag - heute) / 86400000);
    var datum = wochentag[d.getDay()] + ". " + d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    if (diff === 0) return ["Heute", datum, true];
    if (diff === 1) return ["Morgen", datum, false];
    if (diff === -1) return ["Gestern", datum, false];
    return [datum, "", false];
  }
  // Nur im neuen Design: statt eines Kopfes je Tag ein Kopf je Zeitraum.
  // Der Abschnittskopf beantwortet die Frage schon ("Dieses Wochenende · 2
  // Spiele"), bevor man die Liste liest. Rueckgabe: [Schluessel, Titel].
  function zeitraum(d) {
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var tag = new Date(d); tag.setHours(0, 0, 0, 0);
    var diff = Math.round((tag - heute) / 86400000);
    if (diff < 0) return ["war", "Vergangen"];
    if (diff === 0) return ["heute", "Heute"];
    if (diff === 1) return ["morgen", "Morgen"];
    // Tage bis zum Sonntag dieser Woche; am Montag sind es sechs.
    var bisSo = 6 - ((heute.getDay() + 6) % 7);
    if (diff <= bisSo) return tag.getDay() === 0 || tag.getDay() === 6
      ? ["we", "Dieses Wochenende"] : ["woche", "Diese Woche"];
    if (diff <= bisSo + 7) return ["naechste", "Nächste Woche"];
    return ["m" + tag.getFullYear() + "-" + tag.getMonth(),
            tag.toLocaleDateString("de-DE", { month: "long", year: "numeric" })];
  }
  function istMeins(s) { return !!(profil && profil.slug && s.besetzung && s.besetzung.some(function (b) { return b.slug === profil.slug; })); }
  // Von der Wochenkarte aus: Woche nur fuer diesen Besuch, die gemerkte
  // Darstellung bleibt, wie man sie gewaehlt hat.
  var planModusEinmal = null;
  function planModus() { if (planModusEinmal) return planModusEinmal; var m = lesen("plan-modus"); return m === "liste" || m === "monat" || m === "woche" ? m : (lesen("plan-kompakt") === "1" ? "liste" : "karten"); }
  var schnellWahl = null, planWocheStart = null;
  function schnellAnzeigen() {
    Array.prototype.forEach.call(el("plan-schnell").querySelectorAll(".chip"), function (c) {
      var an = c.getAttribute("data-schnell") === schnellWahl;
      c.classList.toggle("aktiv", an); c.setAttribute("aria-pressed", an ? "true" : "false");
    });
  }

  // Wochenansicht: sieben Tage, jeder Tag ein Block (Desktop: Spalten)
  function zeigeWochenansicht() {
    var ziel = el("plan-wochenansicht"); ziel.innerHTML = ""; ziel.classList.remove("versteckt");
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    if (!planWocheStart) { var mo = new Date(heute); mo.setDate(heute.getDate() - ((heute.getDay() + 6) % 7)); planWocheStart = mo; }
    var start = planWocheStart, ende = tagePlus(start, 7);
    var spiele = planGefiltert(true).filter(function (s) { var d = new Date(s.beginn); return d >= start && d < ende; });
    var kopf = document.createElement("div"); kopf.className = "wochenansicht-kopf";
    var z = document.createElement("button"); z.type = "button"; z.className = "rund"; z.textContent = "‹"; z.setAttribute("aria-label", "Vorwoche");
    var t = document.createElement("b"); t.textContent = "KW " + kalenderwoche(start) + " · " + start.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) + " bis " + tagePlus(ende, -1).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    var v = document.createElement("button"); v.type = "button"; v.className = "rund"; v.textContent = "›"; v.setAttribute("aria-label", "Nächste Woche");
    z.addEventListener("click", function () { planWocheStart = tagePlus(start, -7); zeigeWochenansicht(); });
    v.addEventListener("click", function () { planWocheStart = tagePlus(start, 7); zeigeWochenansicht(); });
    kopf.appendChild(z); kopf.appendChild(t); kopf.appendChild(v); ziel.appendChild(kopf);
    var raster = document.createElement("div"); raster.className = "wochenansicht";
    for (var i = 0; i < 7; i++) {
      (function (i) {
        var d = tagePlus(start, i), key = d.toDateString();
        var liste = spiele.filter(function (s) { return new Date(s.beginn).toDateString() === key; });
        var box = document.createElement("div"); box.className = "karte wtag" + (key === heute.toDateString() ? " heute" : "");
        var tk = document.createElement("div"); tk.className = "tagkopf";
        var l = document.createElement("span"); l.textContent = wochentag[d.getDay()] + " " + d.getDate() + ".";
        var r = document.createElement("span"); r.textContent = liste.length ? liste.length + (liste.length === 1 ? " Spiel" : " Spiele") : "";
        tk.appendChild(l); tk.appendChild(r); box.appendChild(tk);
        if (!liste.length) { var le = document.createElement("div"); le.className = "leerzeile"; le.textContent = "·"; box.appendChild(le); }
        liste.forEach(function (s) { box.appendChild(planZeile(s, new Date(s.beginn))); });
        raster.appendChild(box);
      })(i);
    }
    ziel.appendChild(raster);
    el("plan-zaehler").textContent = spiele.length + (spiele.length === 1 ? " Spiel" : " Spiele");
  }
  // Einen Tag weiter heisst nicht "plus 24 Stunden". In der Nacht der
  // Zeitumstellung hat der Tag 23 oder 25 Stunden; mit Millisekunden
  // gerechnet kam dann derselbe Tag zweimal und einer fiel ganz aus.
  // Nachgerechnet fuer den 25.10.2026: ein Tagesstreifen ab Samstag
  // zeigte "Sa, So, So, Mo, Di, Mi, Do" - Freitag fehlte, und alles nach
  // der Umstellung sass auf 23:00 des Vortags. "Naechste Woche" landete
  // auf Sonntag 23:00 statt Montag 00:00.
  // setDate() rechnet im Kalender, nicht in Millisekunden, und behaelt
  // die Uhrzeit - in beide Richtungen, auch im Maerz.
  function tagePlus(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function kalenderwoche(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var tag = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - tag); var jahr = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - jahr) / 86400000 + 1) / 7);
  }
  var ligenWahl = {}, planMonatStart = null, planTag = null;
  function ligaGruppe(liga) {
    var L = (liga || "").toUpperCase().trim();
    var u = L.match(/^U\s?(\d+)/); if (u) return "U" + u[1];
    if (/FRAUEN|DAMEN|DEFL|DFEL/.test(L)) return "Frauen";
    var t = L.split(/[\s:]+/)[0]; return t || "?";
  }
  // Ligen stehen nur noch im Filter-Blatt: eine Reihe Chips mit Anzahl, davor
  // "Alle" zum Zuruecksetzen. Gezaehlt wird ueber alle Spiele des Zeitraums,
  // nicht ueber die schon gefilterten - sonst verschwinden die Zahlen.
  function zeigeLigen(spiele) {
    var ziel = el("plan-ligen"); if (!ziel) return;
    var zaehler = {};
    spiele.forEach(function (s) { var g = ligaGruppe(s.liga); zaehler[g] = (zaehler[g] || 0) + 1; });
    Object.keys(ligenWahl).forEach(function (g) { if (!zaehler[g]) zaehler[g] = 0; });
    var gruppen = Object.keys(zaehler).sort(function (a, b) {
      var ua = /^U\d+$/.test(a), ub = /^U\d+$/.test(b);
      if (ua && ub) return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10);
      if (ua !== ub) return ua ? 1 : -1;
      return a.localeCompare(b);
    });
    ziel.innerHTML = "";
    var titel = el("plan-ligen-titel");
    if (gruppen.length < 2) { ziel.classList.add("versteckt"); if (titel) titel.classList.add("versteckt"); return; }
    ziel.classList.remove("versteckt"); if (titel) titel.classList.remove("versteckt");
    // Name und Anzahl klar getrennt: die Zahl sitzt in einer eigenen Blase
    function ligaChip(name, zahl, aktiv, fn, farbe) {
      var c = document.createElement("span"); c.className = "chip liga-chip" + (aktiv ? " aktiv" : "");
      var t = document.createElement("span"); t.className = "liga-name"; t.textContent = name; c.appendChild(t);
      var z = document.createElement("i"); z.className = "liga-zahl"; z.textContent = zahl; c.appendChild(z);
      if (farbe) c.style.borderLeftColor = farbe;
      c.addEventListener("click", fn);
      chipAlsKnopf(c, aktiv);
      return c;
    }
    ziel.appendChild(ligaChip("Alle", spiele.length, !Object.keys(ligenWahl).length, function () { ligenWahl = {}; zeigePlan(); }));
    gruppen.forEach(function (g) {
      var lf = ligaFarbe(g);
      ziel.appendChild(ligaChip(g, zaehler[g], !!ligenWahl[g], function () {
        if (ligenWahl[g]) delete ligenWahl[g]; else ligenWahl[g] = 1; zeigePlan();
      }, lf && lf.punkt));
    });
  }
  // ohneLigen: fuer die Zahlen an den Liga-Chips - sie sollen zeigen, was die
  // uebrigen Filter uebrig lassen, nicht was nach der Ligawahl bleibt.
  // Was der Spielplan zeigt, entscheiden acht Bedingungen - und die
  // standen bisher in derselben Funktion, die die Felder der
  // Oberflaeche ausliest. Getrennt laesst sich das Rechnen pruefen,
  // ohne einen halben Browser nachzubauen.
  //
  // "wahl" traegt die Kriterien: suche (schon durch ohneZeichen
  // gegangen), mitVergangenen, nurOffen, hallen (Liste oder null),
  // nurIch, ligen (Objekt oder null), schnell.
  function planFilter(spiele, wahl) {
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var schnell = wahl.schnell;
    var wochenende = null;
    if (schnell === "wochenende") {
      // Freitag bis Sonntag der laufenden Woche; ab Montag das kommende
      var tag = heute.getDay(), bisFreitag = (5 - tag + 7) % 7;
      var fr = tagePlus(heute, tag >= 5 || tag === 0 ? (tag === 0 ? -2 : 5 - tag) : bisFreitag);
      wochenende = [fr, tagePlus(fr, 3)];
    }
    return (spiele || []).filter(function (s) {
      if (s.vergangen && !wahl.mitVergangenen) return false;
      var d = new Date(s.beginn);
      if (schnell === "wochenende" && (d < wochenende[0] || d >= wochenende[1])) return false;
      if (schnell === "woche" && (d < heute || d >= tagePlus(heute, 7))) return false;
      if (schnell === "abends" && d.getHours() < 18) return false;
      if (schnell === "frueh" && d.getHours() >= 13) return false;
      if (wahl.hallen && wahl.hallen.indexOf(s.halle) < 0) return false;
      if (wahl.nurIch && !istMeins(s)) return false;
      if (wahl.nurOffen && s.besetzung.length) return false;
      if (wahl.ligen && !wahl.ligen[ligaGruppe(s.liga)]) return false;
      if (wahl.suche) {
        var text = suchtextVon([s.paarung, s.liga, s.halle, spielNr(kennungVon(s))].concat(s.besetzung.map(function (b) { return b.name; })).join(" "));
        if (text.indexOf(wahl.suche) === -1) return false;
      }
      return true;
    });
  }
  function planGefiltert(fuerMonat, ohneLigen) {
    var hallen = meineHallen();
    return planFilter(daten.spiele, {
      suche: ohneZeichen(el("plan-filter").value),
      mitVergangenen: el("plan-vergangene").checked || fuerMonat,
      nurOffen: el("plan-offen").checked,
      hallen: hallen && el("plan-hallen").checked ? hallen : null,
      nurIch: !!(profil && profil.slug && el("plan-meine").checked),
      ligen: !ohneLigen && Object.keys(ligenWahl).length ? ligenWahl : null,
      schnell: schnellWahl
    });
  }
  // Naechste 14 Tage als Leiste zum Springen
  function zeigeWoche() {
    var ziel = el("plan-woche"); ziel.innerHTML = ""; ziel.classList.remove("versteckt");
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var jeTag = {};
    (daten.spiele || []).forEach(function (sp) { var k = new Date(sp.beginn).toDateString(); (jeTag[k] = jeTag[k] || []).push(sp); });
    for (var i = 0; i < 14; i++) {
      (function (i) {
        var d = tagePlus(heute, i), key = d.toDateString(), liste = jeTag[key] || [];
        var b = document.createElement("button"); b.type = "button"; b.className = i === 0 ? "heute" : "";
        var wt = document.createElement("span"); wt.textContent = wochentag[d.getDay()];
        var nr = document.createElement("b"); nr.textContent = d.getDate();
        var punkt = document.createElement("i");
        if (!liste.length) punkt.className = "keins";
        else if (profil && liste.some(function (sp) { return sp.besetzung.some(function (x) { return x.slug === profil.slug; }); })) punkt.className = "ich";
        b.appendChild(wt); b.appendChild(nr); b.appendChild(punkt);
        b.title = liste.length ? liste.length + (liste.length === 1 ? " Spiel" : " Spiele") : "keine Spiele";
        b.addEventListener("click", function () {
          planFertig();
          var h = el("plan-liste").querySelector('[data-tag="' + key + '"]');
          if (h) planSprung(h);
          else toast("An dem Tag steht nichts im Plan.", "");
        });
        ziel.appendChild(b);
      })(i);
    }
  }

  // Sprung zu einer Karte im Plan: unter Filterleiste und - sobald man
  // weiter als 90 px scrollt - unter die schmale Kopfleiste.
  function planSprung(h) {
    var y = h.getBoundingClientRect().top + window.scrollY
      - (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--filter-hoehe")) || 110) - 4;
    if (y > 90 && miniKopf) y -= miniKopf.offsetHeight;
    // Der Zeitraumkopf klebt ueber der Liste und deckte die Karte sonst ab
    var kopf = el("plan-liste").querySelector(".tag");
    if (kopf) y -= kopf.offsetHeight;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }
  // Fassung 329: Monatsleiste ueber dem Spielplan - je Monat die Zahl der
  // Spiele und ein Streifen je Woche; antippen springt zum ersten Spiel.
  // Der Wochenstreifen darunter reicht nur 14 Tage weit.
  var MONAT_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  function zeigeMonatsleiste(spiele) {
    var ziel = el("plan-monate");
    if (!ziel) {
      ziel = document.createElement("div"); ziel.id = "plan-monate"; ziel.className = "plan-monate";
      el("plan-woche").parentNode.insertBefore(ziel, el("plan-woche"));
    }
    ziel.innerHTML = "";
    var monate = [], idx = {};
    spiele.forEach(function (s) {
      var d = new Date(s.beginn), k = d.getFullYear() * 12 + d.getMonth(), m = idx[k];
      if (!m) { m = idx[k] = { k: k, jahr: d.getFullYear(), monat: d.getMonth(), n: 0, erstes: s, wochen: [0, 0, 0, 0, 0] }; monate.push(m); }
      m.n++; m.wochen[Math.min(4, Math.floor((d.getDate() - 1) / 7))]++;
    });
    ziel.classList.toggle("versteckt", monate.length < 2);
    if (monate.length < 2) return;
    var heute = new Date(), jetztK = heute.getFullYear() * 12 + heute.getMonth();
    var hoch = Math.max.apply(null, monate.map(function (m) { return Math.max.apply(null, m.wochen); })) || 1;
    monate.forEach(function (m) {
      var b = document.createElement("button"); b.type = "button"; b.className = "pm-knopf" + (m.k === jetztK ? " jetzt" : "");
      b.setAttribute("aria-label", MONAT_LANG[m.monat] + " " + m.jahr + ": " + m.n + (m.n === 1 ? " Spiel" : " Spiele"));
      var kopf = document.createElement("span"); kopf.className = "pm-kopf";
      var name = document.createElement("b"); name.textContent = MONAT_LANG[m.monat].slice(0, 3) + (m.jahr !== heute.getFullYear() ? " " + String(m.jahr).slice(2) : "");
      var n = document.createElement("small"); n.textContent = m.n;
      kopf.appendChild(name); kopf.appendChild(n); b.appendChild(kopf);
      var st = document.createElement("span"); st.className = "pm-streifen"; st.setAttribute("aria-hidden", "true");
      m.wochen.forEach(function (w) {
        var i = document.createElement("i");
        i.className = w ? "pm-" + Math.max(1, Math.ceil(w / hoch * 3)) : "";
        st.appendChild(i);
      });
      b.appendChild(st);
      b.addEventListener("click", function () {
        planFertig();
        var h = el("plan-liste").querySelector('[data-tag="' + new Date(m.erstes.beginn).toDateString() + '"]');
        if (h) planSprung(h);
      });
      ziel.appendChild(b);
    });
    var j = ziel.querySelector(".jetzt");
    if (j) ziel.scrollLeft = Math.max(0, j.offsetLeft - 16);
  }

  function zeigeMonat() {
    var ziel = el("plan-monat"); ziel.innerHTML = "";
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    if (!planMonatStart) planMonatStart = new Date(heute.getFullYear(), heute.getMonth(), 1);
    var start = planMonatStart, ende = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    var spiele = planGefiltert(true), jeTag = {};
    spiele.forEach(function (s) { var k = new Date(s.beginn).toDateString(); (jeTag[k] = jeTag[k] || []).push(s); });

    var kopf = document.createElement("div"); kopf.className = "monat-kopf";
    var zurueck = document.createElement("button"); zurueck.type = "button"; zurueck.className = "rund"; zurueck.textContent = "‹"; zurueck.setAttribute("aria-label", "Vormonat");
    var titel = document.createElement("b"); titel.textContent = start.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    var vor = document.createElement("button"); vor.type = "button"; vor.className = "rund"; vor.textContent = "›"; vor.setAttribute("aria-label", "Nächster Monat");
    zurueck.addEventListener("click", function () { planMonatStart = new Date(start.getFullYear(), start.getMonth() - 1, 1); planTag = null; zeigeMonat(); });
    vor.addEventListener("click", function () { planMonatStart = new Date(start.getFullYear(), start.getMonth() + 1, 1); planTag = null; zeigeMonat(); });
    kopf.appendChild(zurueck); kopf.appendChild(titel); kopf.appendChild(vor); ziel.appendChild(kopf);

    var raster = document.createElement("div"); raster.className = "monat";
    ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach(function (w) { var e = document.createElement("div"); e.className = "wt"; e.textContent = w; raster.appendChild(e); });
    var leer = (start.getDay() + 6) % 7;
    for (var i = 0; i < leer; i++) { var z0 = document.createElement("div"); z0.className = "zelle leer"; raster.appendChild(z0); }
    var imMonat = 0;
    for (var tag = 1; tag <= ende.getDate(); tag++) {
      (function (tag) {
        var d = new Date(start.getFullYear(), start.getMonth(), tag), key = d.toDateString(), liste = jeTag[key] || [];
        imMonat += liste.length;
        var z = document.createElement("div");
        z.className = "zelle" + (d < heute ? " war" : "") + (key === heute.toDateString() ? " heute" : "") + (planTag === key ? " gewaehlt" : "");
        var nr = document.createElement("span"); nr.textContent = tag; z.appendChild(nr);
        if (liste.length) {
          var p = document.createElement("div"); p.className = "punkte";
          var ich = profil && liste.some(function (s) { return s.besetzung.some(function (b) { return b.slug === profil.slug; }); });
          var offen = liste.some(function (s) { return !s.besetzung.length; });
          liste.slice(0, 4).forEach(function (sp) {
            var i1 = document.createElement("i"); i1.style.background = ligaFarbe(sp.liga).punkt;
            if (profil && sp.besetzung.some(function (b) { return b.slug === profil.slug; })) i1.style.boxShadow = "0 0 0 2px var(--akzent)";
            else if (!sp.besetzung.length) i1.style.boxShadow = "0 0 0 2px var(--warn)";
            p.appendChild(i1);
          });
          void ich; void offen;
          z.appendChild(p);
          var n = document.createElement("small"); n.textContent = liste.length; z.appendChild(n);
          z.addEventListener("click", function () { planTag = planTag === key ? null : key; zeigeMonat(); });
        }
        raster.appendChild(z);
      })(tag);
    }
    ziel.appendChild(raster);
    el("plan-zaehler").textContent = imMonat + (imMonat === 1 ? " Spiel" : " Spiele");

    if (planTag && jeTag[planTag]) {
      var box = document.createElement("div"); box.className = "monat-tag";
      var t = tagTitel(new Date(planTag));
      var h = document.createElement("div"); h.className = "tag" + (t[2] ? " heute" : "");
      var l1 = document.createElement("span"); l1.textContent = t[0]; var r1 = document.createElement("span"); r1.textContent = t[1];
      h.appendChild(l1); h.appendChild(r1); box.appendChild(h);
      jeTag[planTag].forEach(function (s) { box.appendChild(planKarte(s, new Date(s.beginn))); });
      ziel.appendChild(box);
    }
  }
  function meineHallen() {
    var p = profil && personMit(profil.slug);
    if (!p || !p.statistik || !p.statistik.hallen) return null;
    return p.statistik.hallen.map(function (h) { return h[0]; });
  }

  function filterMerken() {
    try { sessionStorage.setItem("plan-filter", JSON.stringify({ v: el("plan-vergangene").checked, o: el("plan-offen").checked, h: el("plan-hallen").checked, m: el("plan-meine").checked, l: ligenWahl, s: el("plan-filter").value })); } catch (e) {}
  }
  // Fassung 342: Auf einem neuen Geraet kommt der eigene Name erst mit dem
  // Konto (mg-profil) - nach filterLaden(). "nur meine Spiele" blieb dann
  // aus, je nachdem, was schneller war. Wer den Schalter selbst bewegt
  // hat, behaelt seine Wahl.
  var meineVonHand = false;
  function meineVorgabe() {
    var m = el("plan-meine");
    if (!m || meineVonHand || m.checked || lesen("plan-meine-aus") === "1") return;
    m.checked = true;
    if (!el("plan").classList.contains("versteckt")) zeigePlan(); else filterMerken();
  }
  function filterLaden() {
    try {
      var f = JSON.parse(sessionStorage.getItem("plan-filter") || "null");
      if (!f) { el("plan-meine").checked = !!(profil && profil.slug && lesen("plan-meine-aus") !== "1"); return; }
      el("plan-vergangene").checked = !!f.v; el("plan-offen").checked = !!f.o; el("plan-hallen").checked = !!f.h; el("plan-meine").checked = !!f.m;
      ligenWahl = f.l || {}; el("plan-filter").value = f.s || "";
    } catch (e) {}
  }
  function filterAktiv() {
    filterMerken();
    var n = 0;
    ["plan-vergangene", "plan-offen", "plan-hallen", "plan-meine"].forEach(function (id) { if (el(id).checked && !el(id).parentNode.classList.contains("versteckt")) n++; });
    n += Object.keys(ligenWahl).length + (schnellWahl ? 1 : 0);
    var z = el("plan-filter-zahl"); z.textContent = n; z.classList.toggle("versteckt", !n);
    el("plan-filter-knopf").classList.toggle("aktiv", n > 0);
    return n;
  }
  // Neue Aenderungen als Zahl an der Zeile im Filterblatt des Spielplans
  function aenderungenKnopf() {
    var k = el("plan-aenderungen"); if (!k) return;
    k.classList.toggle("versteckt", gesperrtFuerMich("#aenderungen"));
    var z = el("plan-aend-zahl"); if (!z || !sitzungVorhanden()) return;
    holeProtokoll().then(function (pl) {
      var gesehen = parseInt(lesen("aenderungen-gesehen") || "0", 10) || 0;
      var frisch = (pl || []).filter(function (e) {
        if (!e.stand || new Date(e.stand).getTime() <= gesehen) return false;
        return !(profil && profil.slug) || e.slug === profil.slug;
      }).length;
      z.textContent = frisch > 9 ? "9+" : String(frisch);
      z.classList.toggle("versteckt", !frisch);
    }).catch(function () {});
  }

  // Laufnummer der Etappen in zeigePlan(): ein neuer Aufruf beendet den
  // alten, sonst haengen sich Karten zweier Filterstaende aneinander.
  var planLauf = 0, planRest = null;
  function planFertig() { if (planRest) planRest(); }
  var PLAN_SOFORT = 24, PLAN_STUECK = 60;
  function zeigePlan() {
    planLauf++; planRest = null;
    // Fassung 342: erst die Schalter zeigen, dann zaehlen. filterAktiv()
    // zaehlt nur sichtbare - beim ersten Oeffnen stand "nur meine Spiele"
    // an, der Filterknopf ohne Zahl und darunter "Kein Treffer".
    el("plan-hallen-label").classList.toggle("versteckt", !meineHallen());
    el("plan-meine-label").classList.toggle("versteckt", !(profil && profil.slug));
    filterAktiv();
    aenderungenKnopf();
    var modus = planModus();
    if (el("plan-monate")) el("plan-monate").classList.add("versteckt");
    Array.prototype.forEach.call(el("plan-modus").querySelectorAll("button"), function (b) { b.classList.toggle("aktiv", b.getAttribute("data-modus") === modus); });
    zeigeLigen(planGefiltert(planModus() === "monat", true));
    filterHoehe();
    var ziel = el("plan-liste");
    ziel.innerHTML = "";
    schnellAnzeigen();
    el("plan-monat").classList.toggle("versteckt", modus !== "monat");
    el("plan-wochenansicht").classList.toggle("versteckt", modus !== "woche");
    el("plan-vergangene").parentNode.classList.toggle("versteckt", modus === "monat" || modus === "woche");
    el("plan-heute").classList.toggle("versteckt", modus === "monat" || modus === "woche");
    if (modus === "monat") { el("plan-woche").classList.add("versteckt"); zeigeMonat(); return; }
    if (modus === "woche") { el("plan-woche").classList.add("versteckt"); zeigeWochenansicht(); return; }
    zeigeWoche();
    var kompakt = modus === "liste";
    ziel.classList.toggle("raster", !kompakt);
    var f = ohneZeichen(el("plan-filter").value);
    var letzteGruppe = null, treffer = 0, heuteGesetzt = false, tagGesetzt = {};
    var heuteNull = new Date(new Date().setHours(0, 0, 0, 0));
    var spiele = planGefiltert(false), gesamt = (daten.spiele || []).filter(function (s) { return !s.vergangen || el("plan-vergangene").checked; }).length;
    zeigeMonatsleiste(spiele);
    // Der Zeitraum-Kopf nennt die Anzahl, also vorab zaehlen.
    var jeGruppe = {};
    spiele.forEach(function (s) {
      var k = zeitraum(new Date(s.beginn))[0]; jeGruppe[k] = (jeGruppe[k] || 0) + 1;
    });

    // In Etappen: die ersten Karten sofort, der Rest in Stuecken danach.
    // Gemessen mit 500 Spielen bei 375 px: 80 bis 210 ms Skript am Stueck
    // auf dem Desktop - am Handy rund eine Sekunde, in der kein Tipp
    // ankam. Wer zurueckkommt und an seine alte Stelle springen soll
    // (sprungZiel), bekommt alles auf einmal.
    var lauf = planLauf, idx = 0;
    treffer = spiele.length;
    function eins(s) {
      var beginn = new Date(s.beginn), tagKey = beginn.toDateString();
      var abHeute = beginn >= heuteNull;
      var zr = zeitraum(beginn), frag = document.createDocumentFragment();
      if (zr[0] !== letzteGruppe) {
        letzteGruppe = zr[0];
        var h = document.createElement("div");
        h.className = "tag zeitraum" + (zr[0] === "heute" ? " heute" : "");
        var n = jeGruppe[zr[0]] || 0;
        var gl = document.createElement("span"); gl.textContent = zr[1];
        var gr = document.createElement("span"); gr.textContent = n + (n === 1 ? " Spiel" : " Spiele");
        h.appendChild(gl); h.appendChild(gr);
        if (!heuteGesetzt && abHeute) { h.id = "plan-ab-heute"; heuteGesetzt = true; }
        frag.appendChild(h);
      }
      var karte = kompakt ? planZeile(s, beginn) : planKarte(s, beginn, true);
      // Der Wochenstreifen springt ueber [data-tag] an den Tag. Die Koepfe
      // sind nach Zeitraum gruppiert, nicht nach Tag - also traegt die
      // erste Karte des Tages die Marke. Gemerkt statt gesucht: die
      // Suche lief ueber die wachsende Liste, je Karte einmal.
      if (!tagGesetzt[tagKey]) { tagGesetzt[tagKey] = 1; karte.setAttribute("data-tag", tagKey); }
      frag.appendChild(karte);
      return frag;
    }
    function stueck(bis) {
      if (lauf !== planLauf) return;
      var frag = document.createDocumentFragment();
      for (; idx < bis && idx < spiele.length; idx++) frag.appendChild(eins(spiele[idx]));
      ziel.appendChild(frag);
      if (idx >= spiele.length) planRest = null;
    }
    planRest = function () { stueck(spiele.length); };
    // Fuer die alte Stelle reichen so viele Karten, wie bis dorthin
    // passen (eine Karte ist gut 110 px hoch) - nicht gleich alle.
    stueck(sprungZiel ? Math.max(PLAN_SOFORT, Math.ceil((sprungZiel + window.innerHeight) / 100) + 6) : PLAN_SOFORT);
    (function weiter() {
      if (lauf !== planLauf || idx >= spiele.length) return;
      setTimeout(function () { stueck(idx + PLAN_STUECK); weiter(); }, 16);
    })();
    el("plan-zaehler").textContent = treffer !== gesamt ? treffer + " von " + gesamt : gesamt + (gesamt === 1 ? " Spiel" : " Spiele");
    var fk = el("plan-filter-fertig");
    if (fk) fk.textContent = "Fertig \u00b7 " + treffer + (treffer === 1 ? " Spiel" : " Spiele") + " zeigen";
    if (!treffer) ziel.appendChild(planLeer(!!f || treffer !== gesamt, gesamt));
  }
  // "Nichts gefunden." sagt nur, dass man weitersuchen muss. Im neuen
  // Design steht hier, warum die Liste leer ist und wo es weitergeht.
  //
  // Die Reihenfolge der Faelle ist der ganze Witz: steht eine Auswahl,
  // dann ist SIE der Grund - auch wenn nebenbei ein eigenes Spiel
  // ansteht. Andersherum las sich der Spielplan an einem spielfreien Tag
  // so: oben "0 von 43", unten "Dein naechstes Spiel ist am Montag" und
  // kein Wort darueber, dass die Tagesauswahl die Liste leerraeumt.
  function planLeer(gefiltert, gesamt) {
    var n = naechstesEigenes();
    var hin = n ? { label: "Zu dem Spiel", href: "#spiel/" + encodeURIComponent(kennungVon(n)) } : null;
    // datumKurz() endet selbst auf einen Punkt ("Mo. 12.10.") - kein zweiter.
    var dann = n ? " Dein nächstes ist am " + datumKurz(new Date(n.beginn)) : "";
    // Gefiltert und nichts gefunden: der Weg zurueck ist wichtiger als der
    // Weg zum naechsten Spiel - sonst kommt man aus der Filterung nur
    // heraus, indem man sie im Blatt oben einzeln zuruecknimmt.
    // Nur "nur meine Spiele" an, und man hat keins im Plan: das ist kein
    // Filterproblem, sondern die Antwort. Der Weg fuehrt zu allen Spielen.
    if (gefiltert && el("plan-meine").checked && filterAktiv() === 1 && !el("plan-filter").value.trim()) return leerZustand(
      "Du hast gerade kein Spiel im Plan. Angezeigt werden nur deine (Filter „nur meine Spiele“).",
      { label: gesamt === 1 ? "Das eine Spiel zeigen" : "Alle " + gesamt + " Spiele zeigen",
        fn: function () { meineVonHand = true; el("plan-meine").checked = false; zeigePlan(); } }, "i-suche");
    if (gefiltert) return leerZustand(
      (gesamt === 1
        ? "Kein Treffer. Im Plan steht ein Spiel, die Auswahl oben lässt es nicht durch."
        : "Kein Treffer. Von " + gesamt + " Spielen lässt die Auswahl oben gerade keines durch.") + dann,
      { label: "Filter zurücksetzen", fn: planFilterLeeren }, "i-suche");
    if (n) return leerZustand("Hier steht gerade nichts." + dann, hin, "i-cal");
    return leerZustand("Im Datenfenster steht kein kommendes Spiel. Was war, zeigt das Archiv.",
      { label: "Zum Archiv", href: "#archiv" }, "i-cal");
  }
  // Das naechste eigene Spiel, unabhaengig von Suche und Filtern.
  // daten.spiele ist nach Beginn sortiert, der erste Treffer genuegt.
  // Nimmt das erste passende aus der Liste, nicht das zeitlich
  // naechste - das ist dasselbe, solange die Liste nach beginn
  // sortiert ist. Dafuer sorgt korrekturenAnwenden(), und genau das
  // ist hier Voraussetzung: eine Verlegung nach vorn wirkt sonst
  // nicht, und auf der Startseite stuende das uebernaechste Spiel.
  function naechstesEigenes() {
    if (!profil || !profil.slug) return null;
    var jetzt = Date.now();
    return (daten.spiele || []).filter(function (s) {
      return !s.vergangen && new Date(s.beginn).getTime() >= jetzt && istMeins(s);
    })[0] || null;
  }
  // Beta "mit_wem": am eigenen Spiel weiss man, dass man selbst dabei ist.
  // Die eigene Rolle hing am eigenen Bild und steht dafuer als Marke da.
  function mitWem(s) {
    if (!funktion("mit_wem") || !istMeins(s)) return null;
    var andere = s.besetzung.filter(function (b) { return b.slug !== profil.slug; });
    return andere.length ? andere : null;
  }
  function besetzungOder(s, ziel) {
    var andere = mitWem(s);
    if (andere) {
      var mit = document.createElement("span"); mit.className = "mit-wem"; mit.textContent = "Mit"; ziel.appendChild(mit);
      var kurz = vornamen(andere.map(function (b) { return b.name || namenAusSlug(b.slug) || "ohne Namen"; }));
      andere.forEach(function (b, i) {
        var c = chip(b, s.system >= 3), tn = [].filter.call(c.childNodes, function (n) { return n.nodeType === 3; })[0];
        if (tn) tn.textContent = kurz[i];
        c.title = b.name || ""; ziel.appendChild(c);
      });
      var ich = s.besetzung.filter(function (b) { return b.slug === profil.slug; })[0];
      if (ich.rolle) { var r = rolleBadge(ich.rolle); r.classList.add("mit-rolle"); r.title = "Deine Rolle"; ziel.appendChild(r); }
      return;
    }
    if (s.besetzung.length) s.besetzung.forEach(function (b) { ziel.appendChild(chip(b, s.system >= 3)); });
    else { var offen = document.createElement("span"); offen.className = "chip offen"; offen.textContent = "noch nicht besetzt"; ziel.appendChild(offen); }
  }
  // "mitDatum" setzt der Spielplan: dort gruppiert das neue Design nur
  // nach Zeitraum, und unter "Vergangen" stehen hundert Karten ohne
  // jeden Hinweis, wann der Tag wechselt. Wer ueber die Hallenseite
  // oder ein Profil kommt, hat den Tageskopf darueber - da waere es
  // doppelt.
  function planKarte(s, beginn, mitDatum) {
    var d = document.createElement("div"); d.className = "spiel karte" + (s.vergangen ? " war" : "") + (istMeins(s) ? " meins" : "");
    var kopf = document.createElement("div"); kopf.className = "kopfzeile";
    if (mitDatum) {
      var wt = document.createElement("span"); wt.className = "wanntag";
      wt.textContent = datumKurz(beginn); kopf.appendChild(wt);
    }
    var zeit = document.createElement("span"); zeit.className = "zeit"; zeit.textContent = uhr(beginn) + " Uhr"; kopf.appendChild(zeit);
    kopf.appendChild(teilenKnopf(s));
    if (s.liga) kopf.appendChild(ligaPille(s.liga));
    d.appendChild(kopf);
    var paarung = document.createElement("div"); paarung.className = "paarung"; paarungSetzen(paarung, s.paarung); d.appendChild(paarung);
    // In der Kopfzeile schob die Pille bei 375 px die Liga ueber den Rand;
    // hinter der Paarung darf sie umbrechen
    var ap = abstandPille(s, beginn, mitDatum); if (ap) { paarung.appendChild(document.createTextNode(" ")); paarung.appendChild(ap); }
    // Fassung 374: wie auf Start - die ganze Karte fuehrt zum Spiel, die Halle
    // ist kein eigener Link mehr, der die Tipps abfaengt.
    var wo = document.createElement("span");
    wo.textContent = amStueck((s.halle || "Halle unbekannt") + " · Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr" + (s.system >= 3 ? " · " + s.system + "er-System" : ""));
    d.appendChild(mitIkone("i-pin", wo));
    var chips = document.createElement("div"); chips.className = "chips"; besetzungOder(s, chips); d.appendChild(chips);
    d.classList.add("tippbar");
    d.addEventListener("click", function (ev) { if (ev.target.closest("a, button")) return; location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); });
    return d;
  }
  // Fassung 342: Die Chips im Filterblatt sind <span> - fuer den Finger
  // egal, fuer Tastatur und Screenreader waren sie kein Knopf und ihr
  // Zustand unsichtbar. Als <button> aendert sich das Aussehen; deshalb
  // Rolle, Fokus und Zustand hier.
  function chipAlsKnopf(c, an) {
    c.setAttribute("role", "button"); c.tabIndex = 0;
    c.setAttribute("aria-pressed", an ? "true" : "false");
    if (c._taste) return;
    c._taste = true;
    c.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.click(); }
    });
  }
  function planZeile(s, beginn) {
    var z = document.createElement("div"); z.className = "zeile" + (s.vergangen ? " war" : "") + (istMeins(s) ? " meins" : "");
    var zeit = document.createElement("span"); zeit.className = "zeit"; zeit.textContent = uhr(beginn);
    var mitte = document.createElement("span");
    var titel = document.createElement("span"); if (funktion("paarung_umbruch")) { if (s.liga) titel.appendChild(document.createTextNode(s.liga + ": ")); paarungSetzen(titel, s.paarung); }
    else titel.textContent = (s.liga ? s.liga + ": " : "") + s.paarung;
    var klein = document.createElement("small");
    // Fassung 342: unter "Vergangen" standen elf Spiele aus vier Monaten
    // nur mit Uhrzeit. Ausser bei Heute und Morgen gehoert das Datum dazu.
    var zr = zeitraum(beginn)[0];
    if (zr !== "heute" && zr !== "morgen") klein.appendChild(document.createTextNode(datumKurz(beginn) + " · "));
    var ap = abstandPille(s, beginn, true); if (ap) { klein.appendChild(ap); klein.appendChild(document.createTextNode(" · ")); }
    klein.appendChild(document.createTextNode(s.halle || "Halle unbekannt"));
    mitte.appendChild(titel); mitte.appendChild(klein);
    var wer = document.createElement("span"); wer.className = "zeile-wer"; besetzungOder(s, wer);
    z.appendChild(zeit); z.appendChild(mitte); z.appendChild(wer);
    // Bis Fassung 373 war in Liste und Woche nur die Halle antippbar - das
    // Spiel selbst liess sich von hier gar nicht oeffnen.
    z.classList.add("tippbar");
    z.addEventListener("click", function (ev) { if (ev.target.closest("a, button")) return; location.hash = "spiel/" + encodeURIComponent(kennungVon(s)); });
    return z;
  }

  // ---------------------------------------------------- Statistik/Saison

  var archivDaten = null;
  // Das Protokoll ist ueber 100 kB und wurde viermal je Durchgang geholt und
  // entschluesselt: Spielseite, Spielplan, "Mehr" und die Aenderungsliste
  // fragen es jeweils einzeln. Zwei Minuten reichen fuer ein Durchklicken,
  // und der Workflow schreibt ohnehin nur stuendlich.
  // Mit Marke aus stand.json gilt das gemerkte, solange sie gleich bleibt.
  var protokollDaten = null, protokollZeit = 0, protokollMarke = null;
  function holeProtokoll() {
    var m = markeAus(letzterLauf, "protokoll.json");
    if (protokollDaten && (m ? m === protokollMarke : Date.now() - protokollZeit < 120000)) return Promise.resolve(protokollDaten);
    return hole("protokoll.json", m).then(function (p) { protokollDaten = p; protokollZeit = Date.now(); protokollMarke = m; return p; });
  }
  // Die kleine Zeile unter einer Zahl, die sagt, woraus sie entstand.
  function woher(text) {
    var w = document.createElement("small"); w.className = "woher"; w.textContent = text; return w;
  }
  // farbe: ein Ton fuer den ganzen Block; jeFarbe(name) faerbt jede
  // Zeile einzeln (Ligen in ihrer Ligafarbe).
  function balken(titel, eintraege, farbe, jeFarbe) {
    if (!eintraege || !eintraege.length) return null;
    var hoechste = eintraege[0][1] || 1;
    var box = document.createElement("div"); box.className = "balken karte";
    if (farbe) box.setAttribute("data-farbe", farbe);
    var h = document.createElement("h4"); h.textContent = titel; box.appendChild(h);
    eintraege.forEach(function (paar) {
      var reihe = document.createElement("div"); reihe.className = "reihe";
      var links = document.createElement("div"); links.textContent = paar[0];
      var strich = document.createElement("i"); strich.style.width = Math.max(6, Math.round(paar[1] / hoechste * 100)) + "%"; links.appendChild(strich);
      if (jeFarbe) strich.style.background = jeFarbe(paar[0]);
      var rechts = document.createElement("em"); rechts.textContent = paar[1] + "×";
      reihe.appendChild(links); reihe.appendChild(rechts); box.appendChild(reihe);
    });
    return box;
  }

  // ---- Abzeichen (Fassung 323) -------------------------------------------
  // Aus der eigenen Statistik gerechnet, nichts davon wird gespeichert.
  // Der Betreiber schaltet einzelne ab (funktionen: "abz:<id>"), jeder
  // kann den ganzen Bereich fuer sich ausblenden (Einstellungen ->
  // Bereiche) und einzelne verbergen (abz-aus, nur auf dem Geraet).
  // [id, Titel, Bedingung als Text, Zeichen, Wert(s), Ziel]
  function abzSaSo(s) { var w = s.wochentage || []; return (w[5] || 0) + (w[6] || 0); }
  function abzDnl(s) {
    return ((s.ligen_alle || s.ligen || []).filter(function (l) { return /DNL|DFEL|OBERLIGA|\bOL\b|U\s?17\s+I\b/i.test(l[0]); })
      .reduce(function (a, l) { return a + l[1]; }, 0));
  }
  var ABZEICHEN = [
    ["spiele10", "Zweistellig", "10 Spiele gepfiffen", "🏒", function (s) { return s.gesamt || 0; }, 10],
    ["spiele50", "Halbes Hundert", "50 Spiele gepfiffen", "🥉", function (s) { return s.gesamt || 0; }, 50],
    ["spiele100", "Hunderter", "100 Spiele gepfiffen", "🥈", function (s) { return s.gesamt || 0; }, 100],
    ["spiele250", "Vierteltausend", "250 Spiele gepfiffen", "🥇", function (s) { return s.gesamt || 0; }, 250],
    ["hallen10", "Hallenkenner", "in 10 verschiedenen Hallen gepfiffen", "🏟️", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 10],
    ["hallen25", "Hallenreisender", "in 25 verschiedenen Hallen gepfiffen", "🗺️", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 25],
    ["hsr10", "Chef auf dem Eis", "10 Spiele als Hauptschiedsrichter", "🎯", function (s) { return (s.rollen || {}).HSR || 0; }, 10],
    ["hsr50", "Dirigent", "50 Spiele als Hauptschiedsrichter", "🎼", function (s) { return (s.rollen || {}).HSR || 0; }, 50],
    ["lsr25", "Linienhüter", "25 Spiele als Linienrichter", "📏", function (s) { return (s.rollen || {}).LSR || 0; }, 25],
    ["dnl", "Große Bühne", "ein Spiel in DNL, Oberliga oder DFEL", "⭐", abzDnl, 1],
    ["doppel", "Doppelschicht", "zwei Spiele an einem Tag", "✌️", function (s) { return s.doppel || 0; }, 1],
    ["doppel10", "Dauerbrenner", "10 Tage mit zwei Spielen", "🔥", function (s) { return s.doppel || 0; }, 10],
    ["frueh", "Frühaufsteher", "10 Spiele mit Bully vor 12 Uhr", "🌅", function (s) { return (s.stunden || [])[0] || 0; }, 10],
    ["nacht", "Nachteule", "25 Spiele mit Bully ab 19 Uhr", "🦉", function (s) { return (s.stunden || [])[3] || 0; }, 25],
    ["wochenende", "Wochenendheld", "50 Spiele am Samstag oder Sonntag", "📅", abzSaSo, 50],
    ["saisons3", "Treue Seele", "in drei Saisons dabei", "💙", abzSaisons, 3],
    ["partner25", "Teamplayer", "mit 25 verschiedenen Kollegen im Gespann", "🤝", function (s) { return (s.anzahl || {}).partner || 0; }, 25],
    // Fassung 326
    ["spiele500", "Halbtausend", "500 Spiele gepfiffen", "🏆", function (s) { return s.gesamt || 0; }, 500],
    ["hallen50", "Weltenbummler", "in 50 verschiedenen Hallen gepfiffen", "🧭", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 50],
    ["stammgast", "Stammgast", "20 Spiele in derselben Halle", "🏠", function (s) { return abzMax(s.hallen_alle || s.hallen); }, 20],
    ["hsr100", "Maestro", "100 Spiele als Hauptschiedsrichter", "👑", function (s) { return (s.rollen || {}).HSR || 0; }, 100],
    ["lsr100", "Linienmeister", "100 Spiele als Linienrichter", "🚩", function (s) { return (s.rollen || {}).LSR || 0; }, 100],
    ["allround", "Allrounder", "je 10 Spiele als SR, HSR und LSR", "🎭", function (s) { var r = s.rollen || {}; return Math.min(r.SR || 0, r.HSR || 0, r.LSR || 0); }, 10],
    ["dreier", "Dreiergespann", "50 Spiele im Dreier-System", "🔺", function (s) { return (s.systeme || {})["3"] || 0; }, 50],
    ["vierer", "Volle Besetzung", "10 Spiele im Vierer-System", "🧩", function (s) { return (s.systeme || {})["4"] || 0; }, 10],
    ["ligen10", "Vielseitig", "in 10 verschiedenen Ligen gepfiffen", "🎨", function (s) { return (s.anzahl || {}).ligen || (s.ligen_alle || []).length; }, 10],
    ["partner50", "Netzwerker", "mit 50 verschiedenen Kollegen im Gespann", "🕸️", function (s) { return (s.anzahl || {}).partner || 0; }, 50],
    ["duo", "Eingespielt", "25 Spiele mit demselben Kollegen", "👯", function (s) { return abzMax(s.partner); }, 25],
    ["saison40", "Saisonmarathon", "40 Spiele in einer Saison", "🏃", function (s) { return abzMax(saisonListe(s)); }, 40],
    ["woche3", "Volle Woche", "drei Spiele in einer Woche", "📆", abzWoche, 3],
    ["sonntag", "Sonntagsdienst", "25 Spiele am Sonntag", "☀️", function (s) { return (s.wochentage || [])[6] || 0; }, 25],
    ["saisons5", "Urgestein", "in fünf Saisons dabei", "🪨", abzSaisons, 5],
    ["saisons10", "Legende", "in zehn Saisons dabei", "🏛️", abzSaisons, 10],
    // Fassung 328: laengere Wege - bis 2000 Spiele, 20 Saisons
    ["spiele25", "Warmgelaufen", "25 Spiele gepfiffen", "🎟️", function (s) { return s.gesamt || 0; }, 25],
    ["spiele150", "Routinier", "150 Spiele gepfiffen", "🛡️", function (s) { return s.gesamt || 0; }, 150],
    ["spiele750", "Dreiviertel", "750 Spiele gepfiffen", "💎", function (s) { return s.gesamt || 0; }, 750],
    ["spiele1000", "Tausender", "1000 Spiele gepfiffen", "🏅", function (s) { return s.gesamt || 0; }, 1000],
    ["spiele1500", "Eiserner", "1500 Spiele gepfiffen", "⚙️", function (s) { return s.gesamt || 0; }, 1500],
    ["spiele2000", "Unsterblich", "2000 Spiele gepfiffen", "🌟", function (s) { return s.gesamt || 0; }, 2000],
    ["hallen75", "Hallensammler", "in 75 verschiedenen Hallen gepfiffen", "📍", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 75],
    ["hallen100", "Hallen-Hundert", "in 100 verschiedenen Hallen gepfiffen", "🌍", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 100],
    ["stammgast50", "Zweites Zuhause", "50 Spiele in derselben Halle", "🛋️", function (s) { return abzMax(s.hallen_alle || s.hallen); }, 50],
    ["hsr250", "Spielleiter", "250 Spiele als Hauptschiedsrichter", "🎩", function (s) { return (s.rollen || {}).HSR || 0; }, 250],
    ["hsr500", "Großmeister", "500 Spiele als Hauptschiedsrichter", "🦁", function (s) { return (s.rollen || {}).HSR || 0; }, 500],
    ["lsr250", "Linienlegende", "250 Spiele als Linienrichter", "📐", function (s) { return (s.rollen || {}).LSR || 0; }, 250],
    ["lsr500", "Fahnenträger", "500 Spiele als Linienrichter", "🏁", function (s) { return (s.rollen || {}).LSR || 0; }, 500],
    ["partner100", "Bunter Hund", "mit 100 verschiedenen Kollegen im Gespann", "🐕", function (s) { return (s.anzahl || {}).partner || 0; }, 100],
    ["duo50", "Unzertrennlich", "50 Spiele mit demselben Kollegen", "🫂", function (s) { return abzMax(s.partner); }, 50],
    ["doppel25", "Doppelpack", "25 Tage mit zwei Spielen", "⚡", function (s) { return s.doppel || 0; }, 25],
    ["doppel50", "Akku voll", "50 Tage mit zwei Spielen", "🔋", function (s) { return s.doppel || 0; }, 50],
    ["nacht100", "Nachtschicht", "100 Spiele mit Bully ab 19 Uhr", "🌙", function (s) { return (s.stunden || [])[3] || 0; }, 100],
    ["frueh50", "Frühschicht", "50 Spiele mit Bully vor 12 Uhr", "☕", function (s) { return (s.stunden || [])[0] || 0; }, 50],
    ["wochenende150", "Wochenendkrieger", "150 Spiele am Samstag oder Sonntag", "🗓️", abzSaSo, 150],
    ["ligen15", "Ligenkenner", "in 15 verschiedenen Ligen gepfiffen", "🧠", function (s) { return (s.anzahl || {}).ligen || (s.ligen_alle || []).length; }, 15],
    ["dnl10", "Spitzenklasse", "10 Spiele in DNL, Oberliga oder DFEL", "🌠", abzDnl, 10],
    ["dnl50", "Topspiel-Profi", "50 Spiele in DNL, Oberliga oder DFEL", "💫", abzDnl, 50],
    ["vierer50", "Großes Gespann", "50 Spiele im Vierer-System", "🪢", function (s) { return (s.systeme || {})["4"] || 0; }, 50],
    ["saison50", "Dauerläufer", "50 Spiele in einer Saison", "🚀", function (s) { return abzMax(saisonListe(s)); }, 50],
    ["woche4", "Volle Kanne", "vier Spiele in einer Woche", "🌡️", abzWoche, 4],
    ["saisons15", "Fels in der Brandung", "in 15 Saisons dabei", "🗿", abzSaisons, 15],
    ["saisons20", "Ehrenamt in Person", "in 20 Saisons dabei", "🎗️", abzSaisons, 20],
    // Fassung 330: Jahreszeiten, Tageszeiten, Wochentage - und noch weiter hinaus
    ["august10", "Frühstarter", "10 Spiele im August", "⏱️", function (s) { return (s.monate || [])[7] || 0; }, 10],
    ["dezember20", "Adventsdienst", "20 Spiele im Dezember", "🎄", function (s) { return (s.monate || [])[11] || 0; }, 20],
    ["januar20", "Neujahrsläufer", "20 Spiele im Januar", "🎆", function (s) { return (s.monate || [])[0] || 0; }, 20],
    ["maerz20", "Playoff-Zeit", "20 Spiele im März", "🥊", function (s) { return (s.monate || [])[2] || 0; }, 20],
    ["mittag50", "Mittagsschicht", "50 Spiele mit Bully zwischen 12 und 16 Uhr", "🍽️", function (s) { return (s.stunden || [])[1] || 0; }, 50],
    ["vorabend50", "Vorabendprogramm", "50 Spiele mit Bully zwischen 16 und 19 Uhr", "📺", function (s) { return (s.stunden || [])[2] || 0; }, 50],
    ["nacht250", "Mitternachtsmeister", "250 Spiele mit Bully ab 19 Uhr", "🌌", function (s) { return (s.stunden || [])[3] || 0; }, 250],
    ["werktag50", "Feierabendschicht", "50 Spiele von Montag bis Freitag", "🌆", function (s) { var w = s.wochentage || []; return (w[0] || 0) + (w[1] || 0) + (w[2] || 0) + (w[3] || 0) + (w[4] || 0); }, 50],
    ["freitag25", "Freitagsheld", "25 Spiele am Freitag", "🎉", function (s) { return (s.wochentage || [])[4] || 0; }, 25],
    ["samstag100", "Samstagsstammgast", "100 Spiele am Samstag", "🎳", function (s) { return (s.wochentage || [])[5] || 0; }, 100],
    ["sonntag100", "Sonntagsdauerläufer", "100 Spiele am Sonntag", "🌞", function (s) { return (s.wochentage || [])[6] || 0; }, 100],
    ["hallen150", "Hallen-Atlas", "in 150 verschiedenen Hallen gepfiffen", "🛰️", function (s) { return (s.anzahl || {}).hallen || (s.hallen_alle || []).length; }, 150],
    ["ligen20", "Ligen-Lexikon", "in 20 verschiedenen Ligen gepfiffen", "📚", function (s) { return (s.anzahl || {}).ligen || (s.ligen_alle || []).length; }, 20],
    ["partner150", "Kennt jeden", "mit 150 verschiedenen Kollegen im Gespann", "📇", function (s) { return (s.anzahl || {}).partner || 0; }, 150],
    ["duo100", "Seelenverwandt", "100 Spiele mit demselben Kollegen", "💞", function (s) { return abzMax(s.partner); }, 100],
    ["doppel100", "Doppelte Hundert", "100 Tage mit zwei Spielen", "🔁", function (s) { return s.doppel || 0; }, 100],
    ["dreier250", "Dreierspezialist", "250 Spiele im Dreier-System", "🔷", function (s) { return (s.systeme || {})["3"] || 0; }, 250],
    ["hsr1000", "Legendärer Chef", "1000 Spiele als Hauptschiedsrichter", "🐉", function (s) { return (s.rollen || {}).HSR || 0; }, 1000],
    ["spiele3000", "Lebenswerk", "3000 Spiele gepfiffen", "🏔️", function (s) { return s.gesamt || 0; }, 3000],
    ["saison60", "Unermüdlich", "60 Spiele in einer Saison", "🦾", function (s) { return abzMax(saisonListe(s)); }, 60],
    ["woche5", "Wahnsinnswoche", "fünf Spiele in einer Woche", "🤯", abzWoche, 5],
    ["saisons25", "Vierteljahrhundert", "in 25 Saisons dabei", "🪙", abzSaisons, 25]
  ];
  // Groesste Zahl aus einer Liste von [name, zahl, ...]
  function abzMax(l) { return (l || []).reduce(function (m, x) { return Math.max(m, +x[1] || 0); }, 0); }
  // Saisons aus dem Archiv und die selbst nachgetragenen (Fassung 365)
  function saisonListe(s) { return (s.je_saison || []).concat(s.frueher ? s.frueher.liste : []); }
  function abzSaisons(s) { return (s.je_saison || []).length + (s.frueher ? s.frueher.saisons : 0); }
  // "wochen" kennt nur die laufende Saison, woche_max alle
  function abzWoche(s) { return Math.max(s.woche_max || 0, abzMax(s.wochen)); }
  function abzListe(k) { try { return JSON.parse(lesen(k) || "[]") || []; } catch (e) { return []; } }
  // Bis zu drei Abzeichen neben dem Namen. Die eigenen liegen auf dem
  // Geraet (und im Konto), die der Kollegen kommen aus abzeichen_vitrine
  // (v67). Pruefen, ob ein fremdes wirklich verdient ist, kann die App
  // nicht - fremde Statistik sieht nur der Betreiber. Wer schummelt,
  // schummelt sich drei Emojis an den Namen.
  function vitrineEigen() { return abzListe("abz-vitrine"); }
  function vitrineSetzen(ids) {
    schreiben("abz-vitrine", ids && ids.length ? JSON.stringify(ids.slice(0, 3)) : null);
    einstellungenSync();
    if (aktuell && !el("detail").classList.contains("versteckt")) personVitrine(aktuell);
  }
  function vitrineZeichen(slug) {
    if (!slug || !funktionGlobal("abzeichen")) return null;
    var ids = istEigen(slug) ? (funktion("abzeichen") ? vitrineEigen() : [])
      : (window.Mitglieder && window.Mitglieder.vitrineVon ? window.Mitglieder.vitrineVon(slug) : []);
    var liste = (ids || []).map(function (id) {
      return ABZEICHEN.filter(function (a) { return a[0] === id && funktionGlobal("abz:" + id); })[0];
    }).filter(Boolean).slice(0, 3);
    if (!liste.length) return null;
    var sp = document.createElement("span"); sp.className = "vitrine";
    sp.setAttribute("role", "img");
    sp.setAttribute("aria-label", "Abzeichen: " + liste.map(function (a) { return a[1]; }).join(", "));
    liste.forEach(function (a) {
      var z = document.createElement("span"); z.className = "vitrine-stueck"; z.textContent = a[3]; z.title = a[1] + " – " + a[2];
      sp.appendChild(z);
    });
    return sp;
  }
  function personVitrine(p) {
    var alt = el("person-vitrine"); if (alt) alt.remove();
    var v = p && vitrineZeichen(p.slug); if (!v) return;
    v.id = "person-vitrine"; el("person").insertAdjacentElement("afterend", v);
  }
  function abzeichenStand() {
    var ich = profil && profil.slug ? personMit(profil.slug) : null;
    var s = statistikVon(ich);
    return { global: funktionGlobal("abzeichen"), an: funktion("abzeichen"),
             liste: s ? abzeichenFuer(s) : [], vitrine: vitrineEigen() };
  }
  function abzeichenSchalten(an) {
    bereichSetzen("abzeichen", an);
    // Wer ausschaltet, zaehlt auch in der Seltenheit nicht mehr mit
    if (!an) {
      schreiben("abz-gemeldet", null);
      if (window.Mitglieder && window.Mitglieder.abzeichenMelden) window.Mitglieder.abzeichenMelden([]);
    }
  }
  // Fassung 327: wie selten ein Abzeichen ist. Wer die Abzeichen
  // eingeschaltet hat, meldet seine verdienten (abzeichen_verdient, v68);
  // zurueck kommt nur die Zahl je Abzeichen, nie wer. Unter fuenf
  // Teilnehmern sagt eine Quote nichts - dann bleibt es still.
  function abzeichenSeltenheit(box, da) {
    var ids = da.map(function (a) { return a.id; }).sort(), marke = ids.join(",") || "-";
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session || !window.Mitglieder.abzeichenMelden) return null;
      var melden = lesen("abz-gemeldet") === marke ? Promise.resolve(true)
        : window.Mitglieder.abzeichenMelden(ids).then(function (ok) { if (ok) schreiben("abz-gemeldet", marke); return ok; });
      return melden.then(function () { return window.Mitglieder.abzeichenSeltenheit(); });
    }).then(function (sel) {
      if (!sel || !box.isConnected || sel.gesamt < 5) return;
      [].forEach.call(box.querySelectorAll(".abz-stueck[data-abz]"), function (st) {
        if (st.querySelector(".abz-selten")) return;
        var n = sel.je[st.getAttribute("data-abz")] || 0, anteil = n / sel.gesamt;
        var z = document.createElement("small"); z.className = "abz-selten";
        z.textContent = !n ? "hat noch niemand" : (n === 1 ? "hat 1" : "haben " + n) + " von " + sel.gesamt;
        st.appendChild(z);
        if (!st.classList.contains("da")) return;
        var stufe = anteil <= 0.1 ? ["abz-gold", "selten"] : anteil <= 0.3 ? ["abz-silber", "nicht häufig"] : ["abz-bronze", "verbreitet"];
        st.classList.add(stufe[0]); st.title = (st.title ? st.title + " · " : "") + stufe[1];
      });
    }).catch(function () {});
  }
  function abzAus() { try { return JSON.parse(lesen("abz-aus") || "[]") || []; } catch (e) { return []; } }
  function abzeichenFuer(s) {
    var aus = abzAus();
    return ABZEICHEN.filter(function (a) { return funktionGlobal("abz:" + a[0]) && aus.indexOf(a[0]) < 0; })
      .map(function (a) { var w = a[4](s); return { id: a[0], titel: a[1], text: a[2], zeichen: a[3], wert: w, ziel: a[5], da: w >= a[5] }; });
  }
  function abzeichenKarte(s, p) {
    if (!s || !s.gesamt) return null;
    var eigen = !!(p && istEigen(p.slug));
    if (!funktion("abzeichen")) return null;
    var liste = abzeichenFuer(s);
    if (!liste.length) return null;
    var da = liste.filter(function (a) { return a.da; });
    // Neu verdient = noch nie auf diesem Konto gesehen. Die bekommen einen
    // kurzen Auftritt; danach stehen sie still wie die anderen.
    var gesehen = abzListe("abz-gesehen"), vitrine = eigen ? vitrineEigen() : [];
    var frisch = eigen ? da.filter(function (a) { return gesehen.indexOf(a.id) < 0; }) : [];
    var frischNr = 0;
    var box = statKarte("Abzeichen · " + da.length + " von " + liste.length, "lila");
    var gitter = document.createElement("div"); gitter.className = "abz-gitter";
    // Verdiente und die vier naechsten zeigen, der Rest klappt auf - mit
    // allen siebzehn war die Karte laenger als drei Bildschirme.
    var rest = document.createElement("div"); rest.className = "abz-gitter";
    var offen = 0;
    liste.sort(function (a, b) { return (b.da - a.da) || (b.wert / b.ziel - a.wert / a.ziel); }).forEach(function (a) {
      var gitterHier = a.da || offen++ < 4 ? gitter : rest;
      var st = document.createElement("div"); st.className = "abz-stueck" + (a.da ? " da" : "");
      st.setAttribute("data-abz", a.id);
      if (frisch.indexOf(a) >= 0) { st.classList.add("abz-frisch"); st.style.setProperty("--i", frischNr++); }
      if (a.da && vitrine.indexOf(a.id) >= 0) {
        st.classList.add("abz-gezeigt");
        var mk = document.createElement("span"); mk.className = "abz-marke"; mk.textContent = "★"; mk.title = "im Profil ausgestellt"; st.appendChild(mk);
      }
      st.title = a.text;
      var z = document.createElement("span"); z.className = "abz-zeichen"; z.textContent = a.zeichen; z.setAttribute("aria-hidden", "true");
      var b = document.createElement("b"); b.textContent = a.titel;
      var sm = document.createElement("small"); sm.textContent = a.da ? a.text : Math.min(a.wert, a.ziel) + " / " + a.ziel + " · " + a.text;
      st.appendChild(z); st.appendChild(b); st.appendChild(sm);
      gitterHier.appendChild(st);
    });
    box.appendChild(gitter);
    if (eigen) abzeichenSeltenheit(box, da);
    if (eigen && da.length) {
      var vz = document.createElement("p"); vz.className = "meta abz-vitrine-zeile";
      var va = document.createElement("a"); va.href = "#mitglieder/profil";
      va.textContent = vitrine.length ? "Ausgestellt: " + vitrine.length + " von 3 · ändern" : "Bis zu drei im Profil ausstellen";
      vz.appendChild(va); box.appendChild(vz);
    }
    if (frisch.length) {
      schreiben("abz-gesehen", JSON.stringify(gesehen.concat(frisch.map(function (a) { return a.id; }))));
      einstellungenSync();
      setTimeout(function () {
        toast(frisch.length === 1 ? "Neues Abzeichen: " + frisch[0].zeichen + " " + frisch[0].titel + " ✓"
          : frisch.length + " neue Abzeichen ✓", "gut");
      }, 500);
    }
    if (rest.children.length) {
      var mehr = document.createElement("details"); mehr.className = "abz-anpassen";
      var ms = document.createElement("summary"); ms.textContent = "Noch " + rest.children.length + " weitere Abzeichen"; mehr.appendChild(ms);
      mehr.appendChild(rest); box.appendChild(mehr);
    }
    if (p && istEigen(p.slug)) {
      var anp = document.createElement("details"); anp.className = "abz-anpassen";
      var su = document.createElement("summary"); su.textContent = "Welche Abzeichen ich sehe"; anp.appendChild(su);
      var aus = abzAus();
      ABZEICHEN.filter(function (a) { return funktionGlobal("abz:" + a[0]); }).forEach(function (a) {
        var l = document.createElement("label"); l.className = "mg-check";
        var c = document.createElement("input"); c.type = "checkbox"; c.checked = aus.indexOf(a[0]) < 0;
        c.addEventListener("change", function () {
          var jetzt = abzAus().filter(function (x) { return x !== a[0]; });
          if (!c.checked) jetzt.push(a[0]);
          schreiben("abz-aus", jetzt.length ? JSON.stringify(jetzt) : null);
          zeigeStatSeite(p.slug);
        });
        l.appendChild(c); l.appendChild(document.createTextNode(" " + a[3] + " " + a[1]));
        anp.appendChild(l);
      });
      var hinweis = document.createElement("p"); hinweis.className = "meta";
      hinweis.textContent = "Ganz ausblenden: Einstellungen → Bereiche → Abzeichen.";
      anp.appendChild(hinweis);
      box.appendChild(anp);
    }
    return box;
  }

  // Solange die Abzeichen aus sind, steht auf der eigenen Statistik eine
  // kleine Karte, die sagt, wie viele schon verdient waeren. "Nein danke"
  // laesst sie verschwinden; einschalten geht dann noch im Profil oder in
  // Einstellungen -> Bereiche.
  function abzeichenEinladung(s, p) {
    var wuerde = abzeichenFuer(s).filter(function (a) { return a.da; });
    var falte = statZeile("Abzeichen", wuerde.length ? wuerde.length + " verdient, aus" : "aus"), box = falte._inhalt;
    falte.classList.add("abz-einladung");
    var vor = document.createElement("div"); vor.className = "abz-vorschau"; vor.setAttribute("aria-hidden", "true");
    (wuerde.length ? wuerde : abzeichenFuer(s)).slice(0, 5).forEach(function (a) {
      var z = document.createElement("span"); z.textContent = a.zeichen; vor.appendChild(z);
    });
    box.appendChild(vor);
    var t = document.createElement("p"); t.className = "meta";
    t.textContent = (wuerde.length ? "Aus deiner Statistik hättest du schon " + wuerde.length + " Abzeichen verdient. "
      : "Kleine Auszeichnungen aus deiner Statistik, " + ABZEICHEN.length + " Stück. ")
      + "Sie sind aus, bis du sie einschaltest. Danach kannst du drei neben deinem Namen ausstellen.";
    box.appendChild(t);
    var reihe = document.createElement("div"); reihe.className = "abz-knoepfe";
    var an = document.createElement("button"); an.type = "button"; an.className = "mg-haupt"; an.textContent = "Abzeichen einschalten";
    an.addEventListener("click", function () { abzeichenSchalten(true); zeigeStatSeite(p.slug); });
    var nein = document.createElement("button"); nein.type = "button"; nein.className = "textknopf"; nein.textContent = "Nein danke";
    nein.addEventListener("click", function () { abzeichenSchalten(false); falte.remove(); toast("Abzeichen bleiben aus. Einschalten geht im Profil.", ""); });
    reihe.appendChild(an); reihe.appendChild(nein); box.appendChild(reihe);
    return falte;
  }

  // ---- Saison-Rueckblick als Story (Fassung 323) ------------------------
  // Karten zum Durchwischen: Spiele, Rollen, staerkster Monat, Hallen,
  // Gespann, Abzeichen, zum Schluss das Bild zum Teilen. Ab April steht
  // auf der Startseite eine Karte dazu, sonst ueber die Statistikseite.
  function rueckblickStory(p, saison, wischen) {
    var s = statistikVon(p); if (!s) return;
    saison = saison || laufendeSaison(new Date(), daten.saison, p.spiele, s.je_saison);
    var je = saisonDetail(s, saison);
    if (extraAn("bogen") && !wischen) { rueckblickBogen(p, saison); return; }
    var zahl = saisonZahl(s, saison);
    var alt = document.querySelector(".rb-story"); if (alt) alt.remove();
    var huelle = document.createElement("div"); huelle.className = "rb-story"; huelle.setAttribute("role", "dialog");
    huelle.setAttribute("aria-label", "Saison-Rückblick");
    var spur = document.createElement("div"); spur.className = "rb-spur";
    var folien = [];
    function folie(farbe, oben, gross, unten) {
      var f = document.createElement("section"); f.className = "rb-folie"; f.setAttribute("data-farbe", farbe);
      var a = document.createElement("small"); a.textContent = oben; f.appendChild(a);
      var b = document.createElement("b"); b.textContent = gross; f.appendChild(b);
      if (unten) { var c = document.createElement("p"); c.textContent = unten; f.appendChild(c); }
      folien.push(f); spur.appendChild(f); return f;
    }
    var vorn = p.name.split(",").reverse().join(" ").trim().split(" ")[0];
    // Der Vergleich "zur gleichen Zeit der Vorsaison" gilt nur fuer die
    // Saison, die die Pipeline gerade zaehlt
    var vor = saison === daten.saison ? vorsaisonBisHeute(s, daten.saison) : null;
    folie("blau", "Saison " + (saison || ""), zahl + (zahl === 1 ? " Spiel" : " Spiele"),
      (vor != null ? (zahl > vor ? zahl - vor + " mehr als zur gleichen Zeit der Vorsaison. " : zahl < vor ? vor - zahl + " weniger als zur gleichen Zeit der Vorsaison. " : "") : "")
      + "Stark, " + vorn + ".");
    var r = je.rollen, hsr = r.HSR || 0, lsr = r.LSR || 0, sr = r.SR || 0;
    if (hsr + lsr + sr) folie("rot", "Deine Rollen", hsr ? hsr + "× HSR" : sr + "× SR",
      [hsr ? hsr + "× Hauptschiedsrichter" : "", lsr ? lsr + "× Linienrichter" : "", sr ? sr + "× im Zweiersystem" : ""].filter(Boolean).join(" · "));
    var KURZ = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
    var mo = je.monate, best = -1;
    mo.forEach(function (n, i) { if (n && (best < 0 || n > mo[best])) best = i; });
    if (best >= 0) folie("gruen", "Dein stärkster Monat", KURZ[best], mo[best] + (mo[best] === 1 ? " Spiel." : " Spiele."));
    var hallenZahl = je.anzahl.hallen || je.hallen.length;
    if (hallenZahl) folie("tuerkis", "Unterwegs", hallenZahl + (hallenZahl === 1 ? " Halle" : " Hallen"),
      je.hallen[0] ? "Am häufigsten: " + je.hallen[0][0] + " (" + je.hallen[0][1] + "×)." : "");
    if (je.partner[0]) folie("orange", "Dein Gespann", String(je.partner[0][0]).split(",").reverse().join(" ").trim(),
      je.partner[0][1] + "× zusammen auf dem Eis" + (je.anzahl.partner ? ", insgesamt mit " + je.anzahl.partner + (je.anzahl.partner === 1 ? " Kollegen." : " verschiedenen Kollegen.") : "."));
    if (funktion("abzeichen")) {
      var abz = abzeichenFuer(s).filter(function (a) { return a.da; });
      if (abz.length) folie("lila", "Abzeichen", abz.length + " gesammelt", abz.slice(0, 6).map(function (a) { return a.zeichen + " " + a.titel; }).join(" · "));
    }
    var letzte = folie("blau", "Danke fürs Pfeifen", s.gesamt + " Spiele insgesamt", "Die Saison als Bild für WhatsApp oder Instagram:");
    var teilen = document.createElement("button"); teilen.type = "button"; teilen.className = "haupt"; teilen.textContent = "Als Bild teilen";
    teilen.addEventListener("click", function () { rueckblickBild(p, teilen, saison); });
    letzte.appendChild(teilen);
    var punkte = document.createElement("div"); punkte.className = "rb-punkte";
    folien.forEach(function () { punkte.appendChild(document.createElement("i")); });
    var zu = document.createElement("button"); zu.type = "button"; zu.className = "rb-zu"; zu.setAttribute("aria-label", "Schließen"); zu.textContent = "✕";
    function schliessen() { huelle.remove(); document.removeEventListener("keydown", taste); window.removeEventListener("hashchange", schliessen); }
    window.addEventListener("hashchange", schliessen);
    function taste(e) {
      if (e.key === "Escape") schliessen();
      if (e.key === "ArrowRight") spur.scrollBy({ left: spur.clientWidth, behavior: "smooth" });
      if (e.key === "ArrowLeft") spur.scrollBy({ left: -spur.clientWidth, behavior: "smooth" });
    }
    zu.addEventListener("click", schliessen);
    document.addEventListener("keydown", taste);
    function stand() {
      var i = Math.round(spur.scrollLeft / Math.max(1, spur.clientWidth));
      [].forEach.call(punkte.children, function (x, j) { x.classList.toggle("an", j === i); });
    }
    spur.addEventListener("scroll", stand, { passive: true });
    // Tipp auf die rechte Haelfte blaettert weiter - wie bei einer Story
    spur.addEventListener("click", function (e) {
      if (e.target.closest("button")) return;
      var rechts = e.clientX > window.innerWidth / 2;
      spur.scrollBy({ left: rechts ? spur.clientWidth : -spur.clientWidth, behavior: "smooth" });
    });
    huelle.appendChild(spur); huelle.appendChild(punkte); huelle.appendChild(zu);
    document.body.appendChild(huelle);
    stand();
    schreiben("rueckblick-gesehen", saison || "");
  }
  // Extra "Spielbogen": derselbe Rueckblick als ausgefuellter
  // Spielberichtsbogen (extras.js). Laesst er sich nicht zeichnen - keine
  // Verbindung, noch kein Spiel gepfiffen -, kommt der gewohnte.
  function rueckblickBogen(p, saison) {
    var alt = document.querySelector(".rb-story"); if (alt) alt.remove();
    var vorher = document.activeElement;
    var huelle = document.createElement("div"); huelle.className = "rb-story bogen-huelle";
    huelle.setAttribute("role", "dialog"); huelle.setAttribute("aria-modal", "true"); huelle.setAttribute("aria-label", "Saison-Rückblick als Spielbogen");
    var kopf = document.createElement("div"); kopf.className = "bogen-leiste"; kopf.textContent = "Saison-Rückblick";
    var zu = document.createElement("button"); zu.type = "button"; zu.className = "rb-zu"; zu.setAttribute("aria-label", "Schließen"); zu.textContent = "✕";
    var roll = document.createElement("div"); roll.className = "bogen-roll"; roll.appendChild(skelettKarte(420));
    function schliessen() {
      huelle.remove(); document.removeEventListener("keydown", taste); window.removeEventListener("hashchange", schliessen);
      if (vorher && vorher.isConnected && vorher.focus) vorher.focus({ preventScroll: true });
    }
    function taste(e) { if (e.key === "Escape") schliessen(); }
    function wischen() { schliessen(); rueckblickStory(p, saison, true); }
    zu.addEventListener("click", schliessen); document.addEventListener("keydown", taste); window.addEventListener("hashchange", schliessen);
    huelle.appendChild(kopf); huelle.appendChild(zu); huelle.appendChild(roll); document.body.appendChild(huelle);
    zu.focus({ preventScroll: true });
    Promise.all([archivSpiele(p.slug, false), ladeExtras()]).then(function (r) {
      if (!huelle.isConnected) return;
      var b = r[1].bogenDaten({ spiele: r[0], saison: saison, slug: p.slug, jetzt: Date.now() });
      if (!b.n) { wischen(); return; }
      b.name = p.name.split(",").reverse().join(" ").trim(); b.jetzt = Date.now();
      var reihe = document.createElement("div"); reihe.className = "bogen-knoepfe";
      var w = document.createElement("button"); w.type = "button"; w.textContent = "Zum Durchwischen"; w.addEventListener("click", wischen);
      var t = document.createElement("button"); t.type = "button"; t.textContent = "Als Bild teilen"; t.addEventListener("click", function () { rueckblickBild(p, t, saison); });
      reihe.appendChild(w); reihe.appendChild(t);
      roll.innerHTML = ""; roll.appendChild(r[1].spielbogen(b)); roll.appendChild(reihe);
      schreiben("rueckblick-gesehen", saison || "");
    }).catch(function () { if (huelle.isConnected) wischen(); });
  }
  // Ab April eine Karte auf der eigenen Startseite, bis man den
  // Rueckblick einmal angesehen oder die Karte weggetippt hat.
  function rueckblickHinweis(p) {
    var m = new Date().getMonth();
    if (m < 3 || m > 5 || !p.statistik || !p.statistik.saison || lesen("rueckblick-gesehen") === (daten.saison || "")) return null;
    var box = document.createElement("div"); box.className = "karte meilenstein rb-hinweis";
    var b = document.createElement("b"); b.textContent = "Deine Saison " + (daten.saison || ""); box.appendChild(b);
    var t = document.createElement("p"); t.textContent = p.statistik.saison + " Spiele: Dein Rückblick zum Durchwischen ist fertig."; box.appendChild(t);
    var reihe = document.createElement("div"); reihe.className = "zweit";
    var an = document.createElement("button"); an.type = "button"; an.className = "haupt"; an.textContent = "Rückblick ansehen";
    an.addEventListener("click", function () { box.remove(); rueckblickStory(p); });
    var weg = document.createElement("button"); weg.type = "button"; weg.textContent = "Später";
    weg.addEventListener("click", function () { schreiben("rueckblick-gesehen", daten.saison || ""); box.remove(); });
    reihe.appendChild(an); reihe.appendChild(weg); box.appendChild(reihe);
    return box;
  }

  // ---- Bausteine der Statistikseite (Fassung 320)
  function statKarte(titel, farbe) {
    var box = document.createElement("div"); box.className = "balken karte stat-karte";
    if (farbe) box.setAttribute("data-farbe", farbe);
    var h = document.createElement("h4"); h.textContent = titel; box.appendChild(h);
    return box;
  }
  // HSR, LSR und SR in einer Karte: ein Streifen in den Farben der
  // Rollenabzeichen, darunter die Zahlen. Bis Fassung 319 stand der
  // HSR-Anteil als Kachel oben und noch einmal als Satz ganz unten.
  function rollenKarte(s) {
    var r = s.rollen || {}, teile = [["HSR", "im 3er/4er", "rot"], ["LSR", "im 3er/4er", "tuerkis"],
                                     ["SR", "im 2er", "blau"]]
      .map(function (t) { return { k: t[0], name: t[1], farbe: t[2], n: r[t[0]] || 0 }; })
      .filter(function (t) { return t.n; });
    var summe = teile.reduce(function (a, t) { return a + t.n; }, 0);
    if (!summe) return null;
    var box = statKarte("Rollen");
    var streifen = document.createElement("div"); streifen.className = "stat-streifen";
    teile.forEach(function (t) {
      var i = document.createElement("i"); i.setAttribute("data-farbe", t.farbe);
      i.style.flexGrow = t.n; i.title = t.k + ": " + t.n; streifen.appendChild(i);
    });
    box.appendChild(streifen);
    var leg = document.createElement("div"); leg.className = "stat-legende";
    teile.forEach(function (t) {
      var z = document.createElement("div"); z.setAttribute("data-farbe", t.farbe);
      var punkt = document.createElement("i");
      var b = document.createElement("b"); b.textContent = t.n;
      var span = document.createElement("span"); span.textContent = t.k;
      var small = document.createElement("small"); small.textContent = Math.round(t.n / summe * 100) + " % · " + t.name;
      z.appendChild(punkt); z.appendChild(b); z.appendChild(span); z.appendChild(small); leg.appendChild(z);
    });
    box.appendChild(leg);
    var hsr = r.HSR || 0, lsr = r.LSR || 0, satz = [];
    if (hsr + lsr) satz.push("Im 3er/4er-System " + Math.round(hsr / (hsr + lsr) * 100) + " % als HSR");
    var sys = s.systeme || {};
    var sysText = ["2", "3", "4"].filter(function (k) { return sys[k]; })
      .map(function (k) { return sys[k] + "× im " + k + "er"; });
    if (sysText.length) satz.push(sysText.join(" · "));
    if (satz.length) { var m = document.createElement("p"); m.className = "meta stat-fuss"; m.textContent = satz.join(". ") + "."; box.appendChild(m); }
    return box;
  }
  // Kleine Tatsachen, die keine eigene Grafik brauchen
  function faktenKarte(s, p) {
    var a = s.anzahl || {}, zeilen = [];
    if (a.ligen) zeilen.push(["Ligen", a.ligen + " verschiedene"]);
    if (a.hallen) zeilen.push(["Hallen", a.hallen + " verschiedene"]);
    if (s.doppel) zeilen.push(["Doppeleinsätze", s.doppel + (s.doppel === 1 ? " Tag" : " Tage") + " mit zwei Spielen"]);
    if (s.wochentage && s.wochentage.some(function (n) { return n; })) {
      var NAMEN = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"], best = 0;
      s.wochentage.forEach(function (n, i) { if (n > s.wochentage[best]) best = i; });
      zeilen.push(["Lieblingstag", NAMEN[best]]);
    }
    var alle = saisonListe(s);
    if (alle.length > 1) {
      var top = alle.slice().sort(function (x, y) { return y[1] - x[1]; })[0];
      zeilen.push(["Stärkste Saison", top[0] + " · " + top[1] + " Spiele"]);
    }
    if (s.frueher) zeilen.push(["Dabei", abzSaisons(s) + " Saisons"]);
    if (s.erste) zeilen.push(["Erstes Spiel im Archiv", new Date(s.erste).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })]);
    if (zeilen.length < 2) return null;
    var box = statKarte("Auf einen Blick", "orange");
    var dl = document.createElement("dl"); dl.className = "stat-fakten";
    zeilen.forEach(function (z) {
      var dt = document.createElement("dt"); dt.textContent = z[0];
      var dd = document.createElement("dd"); dd.textContent = z[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });
    box.appendChild(dl);
    // Die eigenen Hallen auf der Karte - nur fuer sich selbst, die Karte
    // zeigt immer die Hallen des angemeldeten Kontos.
    if (p && istEigen(p.slug) && funktion("hallen") && (s.hallen_alle || s.hallen || []).length) {
      var km = document.createElement("a"); km.className = "reihe-knopf stat-karte-link"; km.href = "#karte/meine";
      km.appendChild(ikone("i-pin"));
      var kt = document.createElement("span"); kt.textContent = "Meine Hallen auf der Karte"; km.appendChild(kt);
      var kp = document.createElement("span"); kp.className = "pfeil"; kp.textContent = "›"; km.appendChild(kp);
      box.appendChild(km);
    }
    return box;
  }
  // Saisonverlauf als Saeulen, August bis Mai (Juni und Juli nur, wenn
  // dort wirklich gepfiffen wurde). Ueber alle Saisons gezaehlt.
  function monatsKarteAlle(monate) {
    if (!monate || !monate.some(function (n) { return n; })) return null;
    var folge = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5];
    if (monate[5]) folge.push(6);
    if (monate[6]) folge.unshift(7);
    var KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    var hoch = Math.max.apply(null, folge.map(function (m) { return monate[m - 1]; })) || 1;
    var box = statKarte("Saisonverlauf", "gruen");
    var saeulen = document.createElement("div"); saeulen.className = "stat-saeulen";
    folge.forEach(function (m) {
      var n = monate[m - 1];
      var sp = document.createElement("div"); sp.className = "stat-saeule" + (n === hoch ? " stat-max" : "");
      var zahl = document.createElement("small"); zahl.textContent = n || "";
      // Pixel statt Prozent: eine Prozenthoehe im Flex-Stapel rechnete
      // gegen die ganze Seite, die hoechste Saeule wurde 771 px hoch.
      var i = document.createElement("i"); i.style.height = Math.max(n ? 6 : 2, Math.round(n / hoch * 92)) + "px";
      var name = document.createElement("span"); name.textContent = KURZ[m - 1];
      sp.title = KURZ[m - 1] + ": " + n;
      sp.appendChild(zahl); sp.appendChild(i); sp.appendChild(name); saeulen.appendChild(sp);
    });
    box.appendChild(saeulen);
    var w = document.createElement("p"); w.className = "meta stat-fuss"; w.textContent = "Spiele je Monat, über alle Saisons.";
    box.appendChild(w);
    return box;
  }
  // Fassung 329: diese Saison als Saeulen, die Vorsaison als Linie
  // darueber - Monat fuer Monat sieht man, ob man vor oder hinter dem
  // Vorjahr liegt. Ohne Vorsaison (neu dabei, alte Daten) bleibt es bei
  // den Saeulen ueber alle Saisons.
  function monatsKarte(s) {
    var jetzt = s.monate_saison, vor = s.monate_vorsaison;
    if (!jetzt || !vor || !vor.some(function (n) { return n; })) return monatsKarteAlle(s.monate);
    var folge = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5];
    if (jetzt[5] || vor[5]) folge.push(6);
    if (jetzt[6] || vor[6]) folge.unshift(7);
    var KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    var hoch = Math.max.apply(null, folge.map(function (m) { return Math.max(jetzt[m - 1], vor[m - 1]); })) || 1;
    // Fassung 331: die Zahlen standen ueber den Saeulen und lagen dort unter
    // den Punkten der Vorsaison; ein Monat ohne Vorsaison setzte seinen
    // Punkt unter die Grundlinie. Jetzt steht die Zahl unter dem Monat, der
    // Punkt mindestens auf der Linie, und Antippen nennt beide Werte.
    var H = 92, OBEN = 10, posHeute = folge.indexOf(new Date().getMonth() + 1);
    var hochJetzt = Math.max.apply(null, folge.map(function (m) { return jetzt[m - 1]; }));
    var box = statKarte("Saisonverlauf", "gruen");
    if (s.vorsaison_bis_heute != null) {
      var diff = (s.saison || 0) - s.vorsaison_bis_heute;
      var satz = document.createElement("p"); satz.className = "verlauf-satz";
      satz.textContent = diff > 0 ? "▲ " + diff + (diff === 1 ? " Spiel" : " Spiele") + " mehr als zur selben Zeit der Vorsaison"
        : diff < 0 ? "▼ " + (-diff) + (diff === -1 ? " Spiel" : " Spiele") + " weniger als zur selben Zeit der Vorsaison"
        : "Genau so viele Spiele wie zur selben Zeit der Vorsaison";
      box.appendChild(satz);
    }
    var flaeche = document.createElement("div"); flaeche.className = "verlauf-flaeche"; flaeche.style.height = (H + OBEN) + "px";
    var namen = document.createElement("div"); namen.className = "verlauf-namen";
    var punkte = [];
    folge.forEach(function (m, i) {
      var n = jetzt[m - 1], v = vor[m - 1], hBar = n ? Math.max(6, Math.round(n / hoch * H)) : 0;
      var sp = document.createElement("div");
      var kommt = posHeute >= 0 && i > posHeute;
      sp.className = "verlauf-spalte" + (kommt ? " kommt" : "") + (n && n === hochJetzt ? " max" : "");
      sp.style.setProperty("--i", i);
      var bar = document.createElement("i"); bar.style.height = hBar + "px"; sp.appendChild(bar);
      var vPx = Math.max(4, Math.round(v / hoch * H));
      var pk = document.createElement("b"); pk.className = "verlauf-punkt"; pk.style.bottom = (vPx - 4) + "px"; sp.appendChild(pk);
      sp.title = MONAT_LANG[m - 1] + ": " + (kommt ? "noch nicht gespielt" : (n === 1 ? "1 Spiel" : n + " Spiele")) + " · Vorsaison " + v;
      sp.setAttribute("data-text", sp.title);
      flaeche.appendChild(sp);
      punkte.push((i * 10 + 5) + "," + (H + OBEN - vPx).toFixed(1));
      var nm = document.createElement("span"); if (kommt) nm.className = "kommt";
      var nz = document.createElement("b"); nz.textContent = n ? String(n) : ""; nm.appendChild(nz);
      nm.appendChild(document.createTextNode(KURZ[m - 1])); namen.appendChild(nm);
    });
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "verlauf-linie");
    svg.setAttribute("viewBox", "0 0 " + folge.length * 10 + " " + (H + OBEN)); svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    var pl = document.createElementNS(NS, "polyline"); pl.setAttribute("points", punkte.join(" "));
    pl.setAttribute("vector-effect", "non-scaling-stroke"); svg.appendChild(pl);
    flaeche.appendChild(svg);
    box.appendChild(flaeche); box.appendChild(namen);
    var leg = document.createElement("div"); leg.className = "verlauf-legende"; leg.setAttribute("aria-hidden", "true");
    var l1 = document.createElement("span"), i1 = document.createElement("i"); i1.className = "leg-saeule"; l1.appendChild(i1); l1.appendChild(document.createTextNode("diese Saison"));
    var l2 = document.createElement("span"), i2 = document.createElement("i"); i2.className = "leg-linie"; l2.appendChild(i2); l2.appendChild(document.createTextNode("Vorsaison"));
    leg.appendChild(l1); leg.appendChild(l2); box.appendChild(leg);
    var info = document.createElement("p"); info.className = "meta sr-info"; info.textContent = "Tippe auf einen Monat."; box.appendChild(info);
    flaeche.addEventListener("click", function (e) {
      var sp = e.target.closest ? e.target.closest(".verlauf-spalte") : null; if (!sp) return;
      [].forEach.call(flaeche.querySelectorAll(".gewaehlt"), function (x) { x.classList.remove("gewaehlt"); });
      sp.classList.add("gewaehlt"); info.textContent = sp.getAttribute("data-text");
    });
    return box;
  }
  // Strichliste (Extra): dieselbe Karte, aber die Saison in Kreide. Der
  // Satz zum Vorsaisonvergleich bleibt, Saeulen, Linie und Legende gehen -
  // die Zahlen beider Saisons stehen auf der Tafel.
  function strichKarte(s, box) {
    if (box) mitExtra("striche", function (E) {
      var vor = s.monate_vorsaison && s.monate_vorsaison.some(function (n) { return n; }) ? s.monate_vorsaison : null;
      var tafel = E.strichliste({ saison: daten.saison || "", zeilen: E.strichMonate(s.monate_saison, vor, new Date().getMonth() + 1) });
      if (!tafel || box.querySelector(".schiefer")) return;
      [].forEach.call(box.querySelectorAll(".verlauf-flaeche, .verlauf-namen, .verlauf-legende, .sr-info, .stat-saeulen, .stat-fuss"), function (e) { e.remove(); });
      box.appendChild(tafel);
    });
    return box;
  }
  // Die Saison als Waermekarte (Fassung 325): je Monat eine Zeile, je
  // Woche ein Feld, dunkler je mehr Spiele. Gepfiffene Wochen aus der
  // Statistik (wochen), kommende aus dem eigenen Plan - gestrichelt.
  // Fassung 328: Monate als Spalten, Wochen darunter - die Saison passt
  // auf einen Blick wie ein Kalender. Bis 327 stand jeder Monat als eigene
  // Zeile (zehn Zeilen), leere vergangene Wochen sahen aus wie kommende,
  // und im dunklen Thema waren volle Wochen heller statt dunkler - "Dunkler
  // = mehr" stimmte nur im hellen. Die Skala laeuft jetzt von der Karte zur
  // Kartenfarbe, in beiden Themen gleich herum.
  function waermeKarte(s, p) {
    var gepfiffen = {}; (s.wochen || []).forEach(function (w) { gepfiffen[w[0]] = w[1]; });
    var geplant = {};
    function montag(d) { var m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }
    function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    var jetzt = new Date();
    if (p && istEigen(p.slug)) (p.spiele || []).forEach(function (sp) {
      var b = new Date(sp.beginn); if (b > jetzt) { var k = iso(montag(b)); geplant[k] = (geplant[k] || 0) + 1; }
    });
    if (!Object.keys(gepfiffen).length && !Object.keys(geplant).length) return null;
    var jahr = parseInt(String(daten.saison || "").slice(0, 4), 10) || (jetzt.getMonth() >= 6 ? jetzt.getFullYear() : jetzt.getFullYear() - 1);
    var heuteMontag = iso(montag(jetzt));
    var MON = ["Aug", "Sep", "Okt", "Nov", "Dez", "Jan", "Feb", "Mär", "Apr", "Mai"];
    var spalten = [], alle = [];
    for (var mi = 0; mi < 10; mi++) {
      var mj = mi < 5 ? jahr : jahr + 1, mm = (mi + 7) % 12, wochen = [];
      // Wochen, deren Montag in diesen Monat faellt
      var d = montag(new Date(mj, mm, 1)); if (d.getMonth() !== mm) d.setDate(d.getDate() + 7);
      for (; d.getMonth() === mm; d.setDate(d.getDate() + 7)) {
        var k = iso(d);
        var w = { k: k, tag: d.getDate() + "." + (d.getMonth() + 1) + ".", n: gepfiffen[k] || 0, g: geplant[k] || 0, jetzt: k === heuteMontag, kommt: k > heuteMontag };
        wochen.push(w); alle.push(w);
      }
      spalten.push(wochen);
    }
    // Kennzahlen: nur Wochen bis heute zaehlen, kommende waeren geschoent
    var bisher = alle.filter(function (w) { return !w.kommt; });
    var mitEinsatz = bisher.filter(function (w) { return w.n; }).length;
    var beste = 0, serie = 0, lauf = 0, geplantN = 0;
    bisher.forEach(function (w) { beste = Math.max(beste, w.n); lauf = w.n ? lauf + 1 : (w.jetzt ? lauf : 0); serie = Math.max(serie, lauf); });
    alle.forEach(function (w) { geplantN += w.g; });

    var box = statKarte("Woche für Woche", "gruen");
    var zahlen = document.createElement("div"); zahlen.className = "sr-zahlen";
    [[mitEinsatz + "/" + bisher.length, "Wochen mit Einsatz"], [beste || "–", beste === 1 ? "Spiel in der stärksten Woche" : "Spiele in der stärksten Woche"],
     [serie || "–", serie === 1 ? "Woche am Stück" : "Wochen am Stück"]].forEach(function (z) {
      var c = document.createElement("div"), bb = document.createElement("b"), sm = document.createElement("small");
      bb.textContent = z[0]; sm.textContent = z[1]; c.appendChild(bb); c.appendChild(sm); zahlen.appendChild(c);
    });
    box.appendChild(zahlen);
    hochzaehlen(zahlen);

    var raster = document.createElement("div"); raster.className = "saison-raster";
    raster.setAttribute("role", "img");
    raster.setAttribute("aria-label", mitEinsatz + " von " + bisher.length + " Wochen mit Einsatz, stärkste Woche " + beste + " Spiele, längste Serie " + serie + " Wochen" + (geplantN ? ", " + geplantN + " Spiele eingeteilt" : ""));
    var info = document.createElement("p"); info.className = "meta sr-info";
    info.textContent = "Tippe auf eine Woche.";
    var gewaehlt = null;
    spalten.forEach(function (wochen, si) {
      var sp = document.createElement("div"); sp.className = "sr-spalte";
      var kopf = document.createElement("span"); kopf.className = "sr-monat"; kopf.textContent = MON[si]; sp.appendChild(kopf);
      var summe = 0;
      for (var zi = 0; zi < 5; zi++) {
        var w = wochen[zi], f = document.createElement("i");
        if (!w) { f.className = "sr-feld platz"; sp.appendChild(f); continue; }
        summe += w.n;
        f.className = "sr-feld" + (w.n ? " s" + Math.min(4, w.n) : w.g ? " geplant" : w.kommt ? " kommt" : " ohne") + (w.jetzt ? " jetzt" : "");
        f.style.setProperty("--i", si * 2 + zi);
        if (w.n || w.g) f.textContent = String(w.n || w.g);
        var text = "Woche ab " + w.tag + (w.jetzt ? " (diese Woche)" : "") + ": "
          + (w.n ? (w.n === 1 ? "1 Spiel" : w.n + " Spiele") + " gepfiffen" : "")
          + (w.g ? (w.n ? ", " : "") + (w.g === 1 ? "1 Spiel" : w.g + " Spiele") + " eingeteilt" : "")
          + (!w.n && !w.g ? (w.kommt ? "noch nichts eingeteilt" : "kein Spiel") : "");
        f.title = text; f.setAttribute("data-text", text);
        sp.appendChild(f);
      }
      // Die Wochen haengen am Monat ihres Montags - ein Spiel am Dienstag,
      // 1. Dezember, steht in der Novemberspalte. Die Summe darunter zaehlt
      // trotzdem nach dem Kalendermonat, wie der Saisonverlauf; sonst
      // stand dort "6", eine Karte tiefer "4".
      var mz = s.monate_saison ? (s.monate_saison[(si + 7) % 12] || 0) : summe;
      var su = document.createElement("span"); su.className = "sr-summe"; su.textContent = mz ? String(mz) : "";
      su.title = mz ? (mz === 1 ? "1 Spiel" : mz + " Spiele") + " im " + MON[si] : ""; sp.appendChild(su);
      raster.appendChild(sp);
    });
    raster.addEventListener("click", function (e) {
      var f = e.target.closest ? e.target.closest(".sr-feld[data-text]") : null; if (!f) return;
      if (gewaehlt) gewaehlt.classList.remove("gewaehlt");
      gewaehlt = f; f.classList.add("gewaehlt"); info.textContent = f.getAttribute("data-text");
    });
    box.appendChild(raster);
    box.appendChild(info);
    var leg = document.createElement("div"); leg.className = "sr-legende"; leg.setAttribute("aria-hidden", "true");
    function muster(klasse, text) {
      var sp = document.createElement("span"), i = document.createElement("i"); i.className = "sr-feld " + klasse;
      sp.appendChild(i); if (text) sp.appendChild(document.createTextNode(text)); return sp;
    }
    var skala = document.createElement("span"); skala.appendChild(document.createTextNode("weniger"));
    ["s1", "s2", "s3", "s4"].forEach(function (k) { var i = document.createElement("i"); i.className = "sr-feld " + k; skala.appendChild(i); });
    skala.appendChild(document.createTextNode("mehr"));
    leg.appendChild(skala);
    if (geplantN) leg.appendChild(muster("geplant", "eingeteilt"));
    leg.appendChild(muster("jetzt ohne", "diese Woche"));
    box.appendChild(leg);
    return box;
  }
  // Fassung 329: Kennzahlen zaehlen beim ersten Anblick kurz hoch -
  // ganze Zahlen und "9/18"; alles andere bleibt stehen.
  function hochzaehlen(wurzel) {
    if (!wurzel) return;
    try { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    var ziele = [].filter.call(wurzel.querySelectorAll("b"), function (b) {
      var t = b.textContent.trim(); return /^\d+(\/\d+)?$/.test(t) && parseInt(t, 10) > 1;
    });
    function los(b) {
      var m = b.textContent.trim().match(/^(\d+)(\/\d+)?$/); if (!m) return;
      var ende = +m[1], rest = m[2] || "", t0 = null;
      b.classList.add("zaehlt");
      function schritt(t) {
        if (t0 === null) t0 = t;
        var x = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - x, 3);
        b.textContent = Math.round(ende * e) + rest;
        if (x < 1) requestAnimationFrame(schritt); else b.classList.remove("zaehlt");
      }
      requestAnimationFrame(schritt);
    }
    if (!window.IntersectionObserver) { ziele.forEach(los); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); los(e.target); } });
    }, { threshold: 0.6 });
    ziele.forEach(function (b) { io.observe(b); });
  }
  // ---- Statistik in Abschnitten (Fassung 354) ------------------------------
  // Bis 353 standen siebzehn Karten untereinander, sechs davon mit einer
  // einzigen Zeile ("Meiste Ligen: U17 Oberliga 7x" - die zweite Liga
  // fehlte, weil nur die Spitze aus "ligen" kam, nicht "ligen_alle"). Der
  // Pfeil der Kollegen rutschte unter den Balken. Jetzt vier Abschnitte mit
  // Sprungleiste; Ligen, Hallen und Kollegen stehen als Bestenliste in
  // einer Karte mit Reitern, Wochentag und Anstoss unter "Wann du pfeifst".
  var statReiter = "ligen", statAlle = false, statBeobachter = null;
  function statRuhig() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }
  function bestenKarte(s) {
    function partnerName(x) { return String(x[0]).split(",").reverse().join(" ").trim(); }
    var arten = [["ligen", "Ligen", s.ligen_alle || s.ligen || []], ["hallen", "Hallen", s.hallen_alle || s.hallen || []],
                 ["partner", "Kollegen", s.partner || []]].filter(function (a) { return a[2].length; });
    if (!arten.length) return null;
    if (!arten.some(function (a) { return a[0] === statReiter; })) statReiter = arten[0][0];
    var box = statKarte("Bestenliste", "lila"); box.classList.add("stat-besten");
    var reiter = document.createElement("div"); reiter.className = "stat-reiter"; reiter.setAttribute("role", "tablist");
    var liste = document.createElement("ol"); liste.className = "stat-rang";
    var mehr = document.createElement("button"); mehr.type = "button"; mehr.className = "textknopf stat-mehr";
    var fuss = document.createElement("p"); fuss.className = "meta stat-fuss"; fuss.textContent = "Antippen zeigt die Statistik des Kollegen.";
    function zeichnen() {
      var art = arten.filter(function (a) { return a[0] === statReiter; })[0], zeilen = art[2];
      [].forEach.call(reiter.children, function (b) {
        var an = b._art === statReiter; b.classList.toggle("aktiv", an); b.setAttribute("aria-selected", an ? "true" : "false");
      });
      liste.innerHTML = "";
      var hoechste = zeilen[0][1] || 1;
      (statAlle ? zeilen : zeilen.slice(0, 5)).forEach(function (x, i) {
        var name = art[0] === "partner" ? partnerName(x) : String(x[0]);
        var slug = art[0] === "partner" ? (x[2] || ((daten.personen || []).filter(function (q) { return q.name === x[0]; })[0] || {}).slug) : null;
        var link = !!(slug && fremdeErlaubt && personMit(slug));
        var li = document.createElement("li");
        var zeile = document.createElement(link ? "a" : "div"); zeile.className = "stat-rang-zeile" + (i === 0 ? " erster" : "");
        if (link) zeile.href = "#statistik/" + encodeURIComponent(slug);
        var platz = document.createElement("span"); platz.className = "stat-platz"; platz.textContent = String(i + 1);
        var mitte = document.createElement("span"); mitte.className = "stat-rang-name";
        var nm = document.createElement("b"); nm.textContent = name; mitte.appendChild(nm);
        var strich = document.createElement("i"); strich.style.width = Math.max(4, Math.round(x[1] / hoechste * 100)) + "%";
        if (art[0] === "ligen") strich.style.background = ligaFarbe(name).punkt;
        mitte.appendChild(strich);
        var zahl = document.createElement("em"); zahl.textContent = x[1] + "×";
        zeile.appendChild(platz); zeile.appendChild(mitte); zeile.appendChild(zahl);
        if (link) { var pf = document.createElement("span"); pf.className = "pfeil"; pf.setAttribute("aria-hidden", "true"); pf.textContent = "›"; zeile.appendChild(pf); }
        li.appendChild(zeile); liste.appendChild(li);
      });
      mehr.hidden = zeilen.length <= 5;
      mehr.textContent = statAlle ? "Nur die ersten fünf" : "Alle " + zeilen.length + " zeigen";
      fuss.hidden = !liste.querySelector("a");
    }
    arten.forEach(function (a) {
      var b = document.createElement("button"); b.type = "button"; b._art = a[0]; b.setAttribute("role", "tab");
      var t = document.createElement("span"); t.textContent = a[1]; b.appendChild(t);
      var n = document.createElement("small"); n.textContent = String(a[2].length); b.appendChild(n);
      b.addEventListener("click", function () { statReiter = a[0]; statAlle = false; zeichnen(); });
      reiter.appendChild(b);
    });
    mehr.addEventListener("click", function () { statAlle = !statAlle; zeichnen(); });
    if (arten.length > 1) box.appendChild(reiter);
    else box.querySelector("h4").textContent = "Meiste " + arten[0][1];
    box.appendChild(liste); box.appendChild(mehr); box.appendChild(fuss);
    zeichnen();
    return box;
  }
  // Wochentag und Anstoss in einer Karte, beide in der Reihenfolge der Uhr
  // statt nach Groesse sortiert - "Samstag 6, Sonntag 2, Dienstag 1" las
  // sich wie eine Rangliste, gemeint war die Woche. Die Wochentage zaehlen
  // ueber alle Saisons: an welchen Tagen jemand pfeift, zeigt sich erst
  // nach ein paar Jahren.
  function zeitenKarte(s) {
    var w = s.wochentage || [], st = s.stunden || [];
    var hatW = w.some(function (n) { return n; }), hatS = st.some(function (n) { return n; });
    if (!hatW && !hatS) return null;
    var TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    var TAGE_LANG = ["montags", "dienstags", "mittwochs", "donnerstags", "freitags", "samstags", "sonntags"];
    var ZEIT = ["vor 12", "12–16", "16–19", "ab 19"];
    var ZEIT_LANG = ["vor 12 Uhr", "zwischen 12 und 16 Uhr", "zwischen 16 und 19 Uhr", "ab 19 Uhr"];
    function spitze(z) { var b = 0; z.forEach(function (n, i) { if (n > z[b]) b = i; }); return b; }
    var box = statKarte("Wann du pfeifst", "orange");
    var satz = [];
    if (hatW) satz.push("Am häufigsten " + TAGE_LANG[spitze(w)]);
    if (hatS) satz.push((hatW ? "meist " : "Meist ") + ZEIT_LANG[spitze(st)]);
    var p = document.createElement("p"); p.className = "stat-satz"; p.textContent = satz.join(", ") + "."; box.appendChild(p);
    function saeulen(titel, zahlen, namen) {
      var hoch = Math.max.apply(null, zahlen) || 1, b = spitze(zahlen);
      var kopf = document.createElement("small"); kopf.className = "stat-unterkopf"; kopf.textContent = titel; box.appendChild(kopf);
      var reihe = document.createElement("div"); reihe.className = "stat-saeulen stat-saeulen-klein";
      zahlen.forEach(function (n, i) {
        var sp = document.createElement("div"); sp.className = "stat-saeule" + (n && i === b ? " stat-max" : "");
        var z = document.createElement("small"); z.textContent = n ? String(n) : "";
        var bar = document.createElement("i"); bar.style.height = Math.max(n ? 6 : 2, Math.round(n / hoch * 60)) + "px";
        var nm = document.createElement("span"); nm.textContent = namen[i];
        sp.title = namen[i] + ": " + n;
        sp.appendChild(z); sp.appendChild(bar); sp.appendChild(nm); reihe.appendChild(sp);
      });
      box.appendChild(reihe);
    }
    if (hatW) saeulen("Wochentag · alle Saisons", w, TAGE);
    if (hatS) saeulen("Bully", st, ZEIT);
    return box;
  }
  // Spiele je Saison als Saeulen von alt nach neu; die laufende Saison ist
  // gestrichelt, sie ist ja noch nicht fertig.
  function saisonsKarte(s) {
    var js = saisonListe(s).filter(function (z) { return z[1]; }), davor = s.frueher && s.frueher.davor, nach = {};
    if (js.length < 2) return null;
    if (s.frueher) s.frueher.liste.forEach(function (z) { nach[z[0]] = 1; });
    js = js.slice().sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).slice(-8);
    var hoch = Math.max.apply(null, js.map(function (z) { return z[1]; })) || 1;
    var box = statKarte("Spiele je Saison", "gruen");
    var reihe = document.createElement("div"); reihe.className = "stat-saeulen stat-saeulen-klein";
    js.forEach(function (z) {
      var jetzt = z[0] === daten.saison;
      var sp = document.createElement("div"); sp.className = "stat-saeule" + (z[1] === hoch ? " stat-max" : "") + (jetzt ? " jetzt" : "") + (nach[z[0]] ? " selbst" : "");
      var n = document.createElement("small"); n.textContent = String(z[1]);
      var bar = document.createElement("i"); bar.style.height = Math.max(6, Math.round(z[1] / hoch * 60)) + "px";
      var nm = document.createElement("span"); nm.textContent = String(z[0]).slice(2);
      sp.title = "Saison " + z[0] + ": " + z[1] + (z[1] === 1 ? " Spiel" : " Spiele") + (jetzt ? " (läuft noch)" : nach[z[0]] ? " (nachgetragen)" : "");
      sp.appendChild(n); sp.appendChild(bar); sp.appendChild(nm); reihe.appendChild(sp);
    });
    box.appendChild(reihe);
    var fuss = [];
    if (js.some(function (z) { return z[0] === daten.saison; })) fuss.push("Gestrichelt: die laufende Saison.");
    if (js.some(function (z) { return nach[z[0]]; })) fuss.push("Blass: selbst nachgetragen.");
    if (davor) fuss.push("Davor " + frueherDavorText(davor) + ".");
    if (fuss.length) { var f = document.createElement("p"); f.className = "meta stat-fuss"; f.textContent = fuss.join(" "); box.appendChild(f); }
    return box;
  }

  // ---- Fruehere Saisons nachtragen (Fassung 365)
  //
  // Das Archiv beginnt mit 2026/27. Wer schon laenger pfeift, sagt selbst,
  // wie viele Spiele es davor waren: nur die Zahl, keine Spiele. Sie liegt
  // als "frueher" bei den Einstellungen und zaehlt nur auf den eigenen
  // Seiten mit. Aufbau: {"2025":45,"2024":50,"davor":[300,7]}.
  var ARCHIV_AB = 2026;
  function saisonVonJahr(j) { var k = String((j + 1) % 100); return j + "/" + (k.length < 2 ? "0" + k : k); }
  function frueherAus(roh, jeSaison) {
    var o = null; try { o = JSON.parse(roh || "null"); } catch (e) {}
    if (!o || typeof o !== "object") return null;
    var da = {}, liste = [], davor = null;
    (jeSaison || []).forEach(function (z) { if (z[1]) da[z[0]] = 1; });
    Object.keys(o).forEach(function (k) {
      // Was im Archiv steht, gilt: keine Saison zaehlt zweimal
      var j = +k, n = Math.round(+o[k]);
      if (j >= 1950 && j < ARCHIV_AB && n > 0 && !da[saisonVonJahr(j)]) liste.push([saisonVonJahr(j), n]);
    });
    liste.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
    if (Array.isArray(o.davor) && o.davor[0] > 0) davor = [Math.round(+o.davor[0]), Math.max(1, Math.round(+o.davor[1]) || 1)];
    if (!liste.length && !davor) return null;
    return { liste: liste, davor: davor, saisons: liste.length + (davor ? davor[1] : 0),
             spiele: liste.reduce(function (n, z) { return n + z[1]; }, 0) + (davor ? davor[0] : 0) };
  }
  // Die Statistik einer Person. Die eigene traegt "frueher" und zaehlt es in
  // "gesamt" mit; je_saison bleibt, wie es aus dem Archiv kommt - daran
  // haengt der Vergleich mit der Vorsaison.
  function statistikVon(p) {
    var s = p && p.statistik;
    if (!s || !istEigen(p.slug)) return s;
    var f = frueherAus(lesen("frueher"), s.je_saison);
    return f ? Object.assign({}, s, { gesamt: (s.gesamt || 0) + f.spiele, frueher: f }) : s;
  }
  function frueherDavorText(d) { return d[0] + (d[0] === 1 ? " Spiel" : " Spiele") + " in " + (d[1] === 1 ? "einer Saison" : d[1] + " Saisons"); }
  function frueherKarte(p) {
    if (!istEigen(p.slug)) return null;
    var roh = p.statistik, box = statKarte("Früher gepfiffen", "gruen"); box.classList.add("frueher"); box.id = "frueher";
    var im = {}; (roh.je_saison || []).forEach(function (z) { if (z[1]) im[z[0]] = 1; });
    function stueck(tag, klasse, text) { var e = document.createElement(tag); if (klasse) e.className = klasse; if (text) e.textContent = text; return e; }
    function leeren() { while (box.children.length > 1) box.removeChild(box.lastChild); }
    function ruhe() {
      leeren();
      var f = frueherAus(lesen("frueher"), roh.je_saison);
      box.appendChild(stueck("p", "meta", f
        ? f.liste.map(function (z) { return z[0] + ": " + z[1]; }).concat(f.davor ? ["davor " + frueherDavorText(f.davor)] : []).join(" · ")
          + ". Zählt bei Gesamtzahl, Meilensteinen und Abzeichen mit."
        : "Das Archiv beginnt mit " + saisonVonJahr(ARCHIV_AB) + ". Warst du vorher schon dabei? Trag die Zahl deiner Spiele nach, dann stimmen Gesamtzahl, Meilensteine und Abzeichen."));
      var k = stueck("button", "frueher-auf", f ? "Ändern" : "Spiele nachtragen"); k.type = "button";
      k.addEventListener("click", function () { formular(); }); box.appendChild(k);
    }
    function formular() {
      leeren();
      var o = {}; try { o = JSON.parse(lesen("frueher") || "{}") || {}; } catch (e) {}
      var form = stueck("form", "frueher-form"), zeilen = stueck("div", "frueher-zeilen"), felder = {}, naechste = ARCHIV_AB - 1;
      form.noValidate = true;
      function zahlFeld(name, wert, bis) {
        var i = document.createElement("input"); i.type = "number"; i.inputMode = "numeric"; i.min = "0"; i.max = String(bis);
        i.setAttribute("aria-label", name); i.placeholder = "0"; if (wert > 0) i.value = String(wert);
        i.addEventListener("input", rechnen); return i;
      }
      function zeile(text, kinder) {
        var z = stueck("div", "frueher-zeile"); z.appendChild(stueck("span", "", text));
        kinder.forEach(function (k) { z.appendChild(typeof k === "string" ? stueck("small", "", k) : k); }); return z;
      }
      // Eine Zeile mehr, aelter als die letzte; was im Archiv steht, fehlt
      function saisonDazu() {
        while (im[saisonVonJahr(naechste)]) naechste--;
        var j = naechste--; felder[j] = zahlFeld("Spiele in der Saison " + saisonVonJahr(j), +o[j], 400);
        zeilen.appendChild(zeile(saisonVonJahr(j), [felder[j], "Spiele"]));
        return felder[j];
      }
      var aelteste = Object.keys(o).filter(function (k) { return +k > 1950; }).map(Number).sort()[0] || ARCHIV_AB;
      do saisonDazu(); while (Object.keys(felder).length < 3 || naechste >= aelteste);
      var dSpiele = zahlFeld("Spiele in allen Saisons davor", o.davor && +o.davor[0], 9999), dSaisons = zahlFeld("Zahl der Saisons davor", o.davor && +o.davor[1], 60);
      var mehr = stueck("button", "textknopf", "+ Noch eine Saison"); mehr.type = "button";
      mehr.addEventListener("click", function () { saisonDazu().focus(); });
      var summe = stueck("p", "meta frueher-summe"); summe.setAttribute("aria-live", "polite");
      function lies() {
        var neu = {}; Object.keys(felder).forEach(function (j) { var n = Math.min(400, Math.round(+felder[j].value || 0)); if (n > 0) neu[j] = n; });
        var n = Math.min(9999, Math.round(+dSpiele.value || 0)), m = Math.min(60, Math.round(+dSaisons.value || 0));
        if (n > 0) neu.davor = [n, m];
        return neu;
      }
      function rechnen() {
        var f = frueherAus(JSON.stringify(lies()), roh.je_saison);
        summe.textContent = f ? "Nachgetragen: " + f.spiele + ". Mit dem Archiv sind das " + (f.spiele + (roh.gesamt || 0)) + " Spiele." : "Leere Felder zählen nicht.";
      }
      form.appendChild(zeilen); form.appendChild(mehr);
      var d = zeile("Alles davor", [dSpiele, "Spiele in", dSaisons, "Saisons"]); d.classList.add("frueher-davor"); form.appendChild(d);
      form.appendChild(summe);
      var reihe = stueck("div", "zweit"), ab = stueck("button", "", "Abbrechen"), sp = stueck("button", "haupt", "Speichern");
      ab.type = "button"; sp.type = "submit"; ab.addEventListener("click", ruhe); reihe.appendChild(ab); reihe.appendChild(sp); form.appendChild(reihe);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var neu = lies();
        // Nur die Saisons, keine Spiele: lies() liesse die Angabe sonst still fallen
        if (!neu.davor && +dSaisons.value > 0) { toast("Wie viele Spiele waren das davor?", "warn"); dSpiele.focus(); return; }
        if (neu.davor && !neu.davor[1]) { toast("Wie viele Saisons waren das davor?", "warn"); dSaisons.focus(); return; }
        schreiben("frueher", Object.keys(neu).length ? JSON.stringify(neu) : null); einstellungenSync();
        zeigeStatistik(p);
        var da = el("frueher"); if (da) da.scrollIntoView({ block: "center" });
        toast(Object.keys(neu).length ? "Gespeichert, zählt ab jetzt mit ✓" : "Nichts mehr nachgetragen", "gut");
      });
      box.appendChild(form); rechnen();
    }
    ruhe();
    return box;
  }

  // Extra "Sammelkarte": gezeichnet wird in extras.js. Laesst die Datei sich
  // nicht laden, verschwindet die Karte wieder.
  function sammelKarte(s, p) {
    if (!istEigen(p.slug) || !s.gesamt || !extraAn("karte")) return null;
    var box = statKarte("Deine Sammelkarte", "blau"); box.classList.add("sk-platz");
    function fuellen(E) {
      var d = E.kartenDaten({ name: p.name, s: s, saison: laufendeSaison(new Date(), daten.saison, p.spiele, s.je_saison),
        abzeichen: funktion("abzeichen") ? abzeichenFuer(s).filter(function (a) { return a.da; }).length : null });
      d.farbe = farbeFuer(p.slug); d.adresse = basis.replace(/^https?:\/\//, "").replace(/\/$/, "");
      var k = E.sammelkarte(d, bildEigen(), document.querySelector(".marke .logo"));
      box.appendChild(k.element);
      var fuss = document.createElement("p"); fuss.className = "meta stat-fuss"; fuss.textContent = "Antippen dreht die Karte. " + d.stufeText; box.appendChild(fuss);
      var t = document.createElement("button"); t.type = "button"; t.className = "knopf-zeichen stat-teilen";
      t.appendChild(ikone("i-teilen")); t.appendChild(document.createTextNode("Karte als Bild teilen"));
      t.addEventListener("click", function () { leinwandTeilen(k.beide(), "sammelkarte.png", "Meine Sammelkarte", t); });
      box.appendChild(t);
    }
    if (window.Extras) fuellen(window.Extras);
    else {
      var sk = skelettKarte(420); box.appendChild(sk);
      ladeExtras().then(function (E) { sk.remove(); fuellen(E); }).catch(function () { box.remove(); });
    }
    return box;
  }
  // Die Sprungleiste klebt unter dem Kopf; hervorgehoben ist der
  // Abschnitt, der gerade oben steht.
  function statSprung(abschnitte) {
    var nav = document.createElement("nav"); nav.className = "stat-sprung"; nav.setAttribute("aria-label", "Abschnitte der Statistik");
    var knoepfe = {};
    function markieren(id) {
      Object.keys(knoepfe).forEach(function (k) { knoepfe[k].classList.toggle("aktiv", k === id); });
    }
    abschnitte.forEach(function (a, i) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = a[2];
      if (!i) b.classList.add("aktiv");
      b.addEventListener("click", function () {
        var z = el("stat-" + a[0]); if (!z) return;
        markieren("stat-" + a[0]);
        z.scrollIntoView({ block: "start", behavior: statRuhig() ? "auto" : "smooth" });
      });
      knoepfe["stat-" + a[0]] = b; nav.appendChild(b);
    });
    if (statBeobachter) statBeobachter.disconnect();
    statBeobachter = null;
    if (window.IntersectionObserver) {
      statBeobachter = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) markieren(e.target.id); });
      }, { rootMargin: "-130px 0px -60% 0px" });
      setTimeout(function () { abschnitte.forEach(function (a) { var z = el("stat-" + a[0]); if (z && statBeobachter) statBeobachter.observe(z); }); }, 0);
    }
    return nav;
  }

  // Eine Zeile der Liste (siehe .falt im CSS). Mit Aktion ein Knopf, sonst
  // etwas zum Aufklappen.
  function statZeile(titel, wert, aktion) {
    var z = document.createElement(aktion ? "button" : "summary"); z.className = "falt-kopf";
    var b = document.createElement("b"); b.textContent = titel; z.appendChild(b);
    var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = wert || ""; z.appendChild(w);
    if (aktion) { z.type = "button"; z.addEventListener("click", aktion); return z; }
    var d = document.createElement("details"); d.className = "falt"; d.appendChild(z);
    d._inhalt = document.createElement("div"); d._inhalt.className = "falt-inhalt"; d.appendChild(d._inhalt);
    return d;
  }
  function zeigeStatistik(p) {
    var ziel = el("statistik"); ziel.innerHTML = "";
    var s = statistikVon(p); if (!s) return;
    // Seit wann gezaehlt wird, steht nur an der Kachel "Insgesamt". Die
    // Ueberschrift "Statistik aus dem Archiv" stand bis Fassung 364 ein
    // drittes Mal unter der im Kopf.
    var eigene = istEigen(p.slug);
    var zahlen = document.createElement("div"); zahlen.className = "zahlen";
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var inSieben = p.spiele.filter(function (x) { var d = new Date(x.beginn); return d >= heute && d < tagePlus(heute, 7); }).length;
    // Fassung 320: die vierte Kachel war "als HSR" - die Rollen stehen
    // jetzt zusammen in einer eigenen Karte. Dafuer der Vergleich mit der
    // Vorsaison am selben Saisontag und die Zahl der Gespannpartner.
    var vor = vorsaisonBisHeute(s, daten.saison), saisonWoher = "aus dem Archiv";
    if (vor != null && (vor || s.saison)) {
      var diff = s.saison - vor;
      saisonWoher = diff > 0 ? "▲ " + diff + " mehr als Vorsaison" : diff < 0 ? "▼ " + (-diff) + " weniger als Vorsaison"
        : "so viele wie Vorsaison";
    }
    var anzahl = s.anzahl || {};
    var lauf = laufendeSaison(new Date(), daten.saison, p.spiele, s.je_saison);
    [["in 7 Tagen", inSieben, eigene ? "aus deinem Plan" : "eingeteilt"],
     ["Saison " + (lauf || ""), saisonZahl(s, lauf), lauf === daten.saison ? saisonWoher : "abgeschlossen"],
     ["Insgesamt", s.gesamt, s.frueher ? "davon " + s.frueher.spiele + " nachgetragen" : seitText(s.erste)],
     anzahl.partner != null
       ? ["Kollegen", anzahl.partner, "im Gespann gehabt"]
       : ["Ligen", (s.ligen || []).length, "im Archiv"]
    ].forEach(function (paar, i) {
      var k = document.createElement("div"); k.className = "zahl karte";
      k.setAttribute("data-farbe", ["blau", "gruen", "lila", "rot"][i]);
      var b = document.createElement("b"); b.textContent = paar[1]; var t = document.createElement("span"); t.textContent = paar[0];
      k.appendChild(b); k.appendChild(t);
      // "4 als HSR" laedt zum Falschlesen ein - von wievielen? Im neuen
      // Design steht die Herkunft unter der Zahl, nicht in einem Absatz
      // weiter unten, den niemand der Kachel zuordnet.
      k.appendChild(woher(paar[2]));
      zahlen.appendChild(k);
    });
    ziel.appendChild(zahlen);
    hochzaehlen(zahlen);
    // Fassung 368: Saisonziel, Rueckblick und das Angebot der Abzeichen
    // standen als Satz, bunter Balken und grosse Karte ueber und zwischen
    // den Zahlen. Jetzt drei Zeilen darunter.
    var zeilen = document.createElement("div"); zeilen.className = "falt-gruppe stat-zeilen";
    saisonziel(p, zeilen);
    if (s.gesamt) zeilen.appendChild(statZeile("Saison-Rückblick", "in Bildern", function () { rueckblickStory(p); }));
    var werbung = eigene && s.gesamt && !funktion("abzeichen") && funktionGlobal("abzeichen") && bereicheLesen().abzeichen !== "nein";
    if (werbung) zeilen.appendChild(abzeichenEinladung(s, p));
    if (zeilen.children.length) ziel.appendChild(zeilen);
    if (eigene && s.gesamt && funktion("meine_zahlen") && funktion("spielbericht") && sitzungVorhanden()) {
      var mzPlatz = document.createElement("div"); mzPlatz.className = "stat-gruppe meine-zahlen";
      ziel.appendChild(mzPlatz); meineZahlenKarte(p, mzPlatz);
    }
    if (eigene && s.gesamt && funktion("strafprofil") && funktion("spielbericht") && sitzungVorhanden()) {
      var spPlatz = document.createElement("div"); spPlatz.className = "stat-gruppe meine-zahlen strafprofil";
      ziel.appendChild(spPlatz); strafProfilKarte(p, spPlatz);
    }
    // [id, Ueberschrift, Name in der Sprungleiste, Karten]
    var abschnitte = [
      ["ueberblick", "Überblick", "Überblick", [sammelKarte(s, p), rollenKarte(s), faktenKarte(s, p), abzeichenKarte(s, p)]],
      ["saison", eigene ? "Deine Saison" : "Saison", "Saison", [waermeKarte(s, p), strichKarte(s, monatsKarte(s)), saisonsKarte(s), frueherKarte(p)]],
      ["besten", "Ligen, Hallen, Kollegen", "Bestenliste", [bestenKarte(s)]],
      ["zeiten", "Zeiten", "Zeiten", [zeitenKarte(s)]]
    ].map(function (a) { return [a[0], a[1], a[2], a[3].filter(Boolean)]; }).filter(function (a) { return a[3].length; });
    if (abschnitte.length > 2) ziel.appendChild(statSprung(abschnitte));
    abschnitte.forEach(function (a) {
      var gruppe = document.createElement("div"); gruppe.className = "stat-gruppe"; gruppe.id = "stat-" + a[0];
      var kopf = document.createElement("h4"); kopf.className = "stat-abschnitt"; kopf.textContent = a[1]; gruppe.appendChild(kopf);
      a[3].forEach(function (k) { gruppe.appendChild(k); });
      ziel.appendChild(gruppe);
    });
    var fuss = document.createElement("p"); fuss.className = "meta"; fuss.style.marginTop = "10px";
    fuss.textContent = "Das Archiv wächst mit jedem Lauf, esrw.de selbst zeigt nur wenige Tage.";
    ziel.appendChild(fuss);
    if (s.gesamt) {
      var rk = document.createElement("button"); rk.type = "button"; rk.style.width = "100%";
      rk.className = "knopf-zeichen stat-teilen"; rk.appendChild(ikone("i-teilen")); rk.appendChild(document.createTextNode(eigene ? "Meine Saison als Bild teilen" : "Saison als Bild teilen"));
      rk.addEventListener("click", function () { rueckblickBild(p, rk); });
      ziel.appendChild(rk);
    }
  }

  // Zeichnet die Saison auf eine Leinwand (1080x1350) und teilt sie als PNG.
  // Seit Fassung 322 mit Rollenstreifen und Saisonverlauf - dieselben
  // Bausteine wie die Statistikseite, damit Bild und Seite gleich erzaehlen.
  function rueckblickBild(p, knopf, saison) {
    var s = statistikVon(p), c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
    saison = saison || laufendeSaison(new Date(), daten.saison, p.spiele, s && s.je_saison);
    var je = saisonDetail(s, saison);
    var x = c.getContext("2d");
    var g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, "#0c0d10"); g.addColorStop(1, "#33353d");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = "#e30613"; x.fillRect(0, 0, 18, 1350);
    try { var lg = document.querySelector(".marke .logo"); if (lg && lg.complete && lg.naturalWidth) { x.save(); x.beginPath(); x.roundRect(900, 60, 120, 120, 26); x.clip(); x.drawImage(lg, 900, 60, 120, 120); x.restore(); } } catch (e) {}
    var schrift = "Manrope, -apple-system, Segoe UI, Roboto, sans-serif";
    x.fillStyle = "rgba(255,255,255,.75)"; x.font = "700 34px " + schrift; x.fillText("SAISON " + (saison || "").toUpperCase(), 80, 120);
    x.fillStyle = "#fff"; x.font = "800 64px " + schrift; x.fillText(p.name.split(",").reverse().join(" ").trim(), 80, 200);
    x.font = "500 32px " + schrift; x.fillStyle = "rgba(255,255,255,.8)"; x.fillText("Schiedsrichter · ESRW", 80, 250);
    function kachel(cx, cy, wert, label) {
      x.fillStyle = "rgba(255,255,255,.12)"; x.beginPath(); x.roundRect(cx, cy, 440, 170, 28); x.fill();
      x.fillStyle = "#fff"; x.font = "800 78px " + schrift; x.fillText(String(wert), cx + 32, cy + 95);
      x.fillStyle = "rgba(255,255,255,.75)"; x.font = "600 28px " + schrift; x.fillText(label, cx + 32, cy + 140);
    }
    function ueberschrift(y, text) { x.fillStyle = "rgba(255,255,255,.7)"; x.font = "700 26px " + schrift; x.fillText(text, 80, y); }
    kachel(80, 300, saisonZahl(s, saison), saison === daten.saison ? "Spiele diese Saison" : "Spiele " + saison);
    kachel(560, 300, s.gesamt, "Spiele insgesamt");
    var r = je.rollen, teile = [["HSR", "#ff6b74"], ["LSR", "#5fd0d0"], ["SR", "#6ea3ff"]]
      .map(function (t) { return { k: t[0], f: t[1], n: r[t[0]] || 0 }; }).filter(function (t) { return t.n; });
    var summe = teile.reduce(function (a, t) { return a + t.n; }, 0);
    if (summe) {
      ueberschrift(530, "ROLLEN");
      var bx = 80;
      teile.forEach(function (t, i) {
        var w = Math.max(14, Math.round(920 * t.n / summe)) - (i < teile.length - 1 ? 6 : 0);
        x.fillStyle = t.f; x.beginPath(); x.roundRect(bx, 550, w, 34, 10); x.fill();
        bx += w + 6;
      });
      x.font = "700 30px " + schrift; var tx = 80;
      teile.forEach(function (t) {
        var text = t.k + " " + t.n + " (" + Math.round(t.n / summe * 100) + " %)";
        x.fillStyle = t.f; x.beginPath(); x.arc(tx + 9, 626, 9, 0, Math.PI * 2); x.fill();
        x.fillStyle = "#fff"; x.fillText(text, tx + 26, 637); tx += x.measureText(text).width + 64;
      });
    }
    var mo = je.monate;
    if (mo.some(function (n) { return n; })) {
      ueberschrift(720, "SPIELE JE MONAT");
      var folge = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5], KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
      var hoch = Math.max.apply(null, folge.map(function (m) { return mo[m - 1] || 0; })) || 1, breite = 920 / folge.length;
      folge.forEach(function (m, i) {
        var n = mo[m - 1] || 0, hh = Math.max(n ? 8 : 3, Math.round(n / hoch * 170)), sx = 80 + i * breite;
        x.fillStyle = n === hoch ? "#6fd39a" : "rgba(111,211,154,.55)";
        x.beginPath(); x.roundRect(sx + 10, 930 - hh, breite - 20, hh, 8); x.fill();
        x.fillStyle = "rgba(255,255,255,.75)"; x.font = "600 22px " + schrift; x.textAlign = "center";
        x.fillText(KURZ[m - 1], sx + breite / 2, 965);
        if (n) { x.fillStyle = "#fff"; x.font = "700 22px " + schrift; x.fillText(String(n), sx + breite / 2, 922 - hh); }
        x.textAlign = "left";
      });
    }
    function zeile(y, titel, wert) {
      x.fillStyle = "rgba(255,255,255,.7)"; x.font = "600 26px " + schrift; x.fillText(titel, 80, y);
      x.fillStyle = "#fff"; x.font = "800 38px " + schrift; x.fillText(wert, 80, y + 46);
    }
    if (je.hallen[0]) zeile(1035, "MEISTE HALLE", je.hallen[0][0] + " · " + je.hallen[0][1] + "×");
    if (je.ligen[0]) zeile(1130, "MEISTE LIGA", je.ligen[0][0] + " · " + je.ligen[0][1] + "×");
    if (je.partner[0]) zeile(1225, "MEISTER GESPANNPARTNER", String(je.partner[0][0]).split(",").reverse().join(" ").trim() + " · " + je.partner[0][1] + "×");
    x.fillStyle = "rgba(255,255,255,.55)"; x.font = "500 24px " + schrift; x.fillText(basis.replace(/^https?:\/\//, ""), 80, 1320);
    leinwandTeilen(c, "meine-saison.png", "Meine Saison", knopf);
  }
  // Teilen, wo das Geraet es kann; sonst steht das Bild unter dem Knopf
  function leinwandTeilen(c, dateiname, titel, knopf) {
    c.toBlob(function (blob) {
      if (!blob) { toast("Bild konnte nicht erzeugt werden.", "warn"); return; }
      var datei = new File([blob], dateiname, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [datei] })) {
        navigator.share({ files: [datei], title: titel }).catch(function () {});
      } else {
        var alt = knopf.parentNode.querySelector(".rueckblick-bild"); if (alt) alt.remove();
        var img = document.createElement("img"); img.className = "rueckblick-bild"; img.src = URL.createObjectURL(blob); img.alt = titel;
        knopf.parentNode.appendChild(img);
        toast("Bild erzeugt, lange drücken zum Sichern.", "gut");
      }
    }, "image/png");
  }
  // Die eigene Saisonliste aus allen Archivquellen: ueber die Kennung
  // zusammenfuehren wie archivMerge(), dann dieselben Korrekturen wie
  // archivKorrigieren(). Eigene Funktion, weil das sonst in zwei
  // fetch-Ketten haengt und sich nicht pruefen laesst - und weil der
  // Fehler "ein abgegebenes Spiel steht noch drin" genau dort
  // entsteht, wo eine Quelle vergessen wird.
  //
  // "eingefroren" ist eine Liste von { saison, daten } aus
  // docs/archiv/<saison>.json; daten darf null sein, wenn die Datei
  // nicht kam.
  function saisonZeilen(a, eingefroren, slug) {
    var jeKennung = {};
    // Immer eine Kopie: die Zeilen aus a.personen gehoeren archivDaten,
    // dem Cache fuer die ganze Sitzung. Eine Korrektur daran haette
    // jede weitere Ansicht mitverstellt.
    function dazu(k, e) {
      var alt = jeKennung[k];
      // Die spaetere Fassung gewinnt - bei einer Verlegung ist das die
      // neue Zeit.
      if (alt && (alt.beginn || "") >= (e.beginn || "")) return;
      jeKennung[k] = { saison: e.saison, beginn: e.beginn, liga: e.liga || "", paarung: e.paarung || "",
                       halle: e.halle || "", rolle: e.rolle, system: e.system };
    }
    ((a && a.personen && a.personen[slug]) || []).forEach(function (e) {
      dazu(e.id || (e.beginn + "|" + (e.paarung || "")), e);
    });
    (eingefroren || []).forEach(function (f) {
      ((f.daten && f.daten.spiele) || []).forEach(function (z) {
        var ich = (z[4] || []).filter(function (b) { return b[1] === slug; })[0];
        if (!ich) return;
        // Dieselbe Kennung wie in zeigeArchiv()
        dazu(saisonKennung(z), { saison: f.saison, beginn: z[0], liga: z[1], paarung: z[2],
                                  halle: z[3], rolle: ich[2], system: (z[4] || []).length });
      });
    });
    return Object.keys(jeKennung).filter(function (k) {
      // Ausgeblendete Spiele sind weg, und wer nach einer
      // Gespann-Korrektur nicht mehr dabei ist, sieht sein abgegebenes
      // Spiel nicht mehr. Das gilt fuer alle Saisons: eine eingefrorene
      // Datei aendert sich nie wieder, die Korrektur stand bis hierher
      // also nur bis zum Saisonwechsel.
      if (istAusgeblendet(k)) return false;
      return gespannGehoert(k, slug) !== false;
    }).map(function (k) {
      var z = jeKennung[k], neu = gespannKorrektur(k);
      // Mit dem Gespann kann sich die eigene Rolle aendern - wer vom
      // zweiten zum ersten Schiedsrichter gemacht wurde, soll das auch
      // hier sehen.
      if (neu) {
        var ich = neu.filter(function (x) { return x.slug === slug; })[0];
        if (ich && ich.rolle) z.rolle = ich.rolle;
        z.system = neu.length;
      }
      return z;
    }).sort(function (x, y) { return x.beginn < y.beginn ? 1 : -1; });
  }
  function zeigeSaison(p) {
    var box = el("saison"), liste = el("saison-liste"), s = p.statistik;
    if (!s || !s.gesamt) { box.classList.add("versteckt"); return; }
    box.classList.remove("versteckt"); box.open = false;
    el("saison-titel").textContent = "Alle " + s.gesamt + " Spiele im Archiv";
    liste.innerHTML = "";
    function rendern(eintraege) {
      liste.innerHTML = "";
      var saison = null;
      eintraege.forEach(function (e) {
        if (e.saison !== saison) { saison = e.saison; var h = document.createElement("div"); h.className = "tag"; h.textContent = "Saison " + saison; liste.appendChild(h); }
        var d = new Date(e.beginn);
        var zeile = document.createElement("div"); zeile.className = "saisonzeile";
        var datum = document.createElement("span"); datum.textContent = datumKurz(d);
        var klein = document.createElement("small"); klein.textContent = uhr(d) + " Uhr"; datum.appendChild(klein);
        var text = document.createElement("span"); text.textContent = e.paarung;
        var halle = document.createElement("small"); halle.textContent = (e.liga ? e.liga + " · " : "") + (e.halle || ""); text.appendChild(halle);
        zeile.appendChild(datum); zeile.appendChild(rolleBadge(e.rolle)); zeile.appendChild(text); liste.appendChild(zeile);
      });
    }
    if (box._laden) box.removeEventListener("toggle", box._laden);
    box._laden = function laden() {
      if (!box.open) return;
      box.removeEventListener("toggle", laden); box._laden = null;
      (archivDaten ? Promise.resolve(archivDaten) : hole("archiv.json", markeAus(letzterLauf, "archiv.json")))
        .then(function (a) {
          archivDaten = a;
          var dateien = a.dateien || {};
          // Erst alle eingefrorenen Saisons holen, dann filtern. Vorher
          // wurden sie nach dem Filtern angehaengt und blieben deshalb
          // ungefiltert - ein abgegebenes Spiel kam mit dem
          // Saisonwechsel zurueck.
          return Promise.all(Object.keys(dateien).map(function (sn) {
            return hole(dateien[sn], markeAus(letzterLauf, dateien[sn])).then(function (d) { return { saison: sn, daten: d }; })
              .catch(function () { return { saison: sn, daten: null }; });
          })).then(function (eingefroren) {
            var eigene = saisonZeilen(a, eingefroren, p.slug);
            // Was dasteht, steht auch im Titel. Vorher nannte er
            // statistik.gesamt aus der stuendlichen Datei, und die
            // kennt weder Korrekturen noch Zusammenlegungen - so kamen
            // "13 Spiele" ueber einer Liste mit zwoelf zustande.
            el("saison-titel").textContent = eigene.length
              ? "Alle " + eigene.length + (eigene.length === 1 ? " Spiel" : " Spiele")
                + " im Archiv"
              : "Keine Spiele im Archiv";
            if (!eigene.length) { liste.textContent = "Keine Spiele im Archiv."; return; }
            rendern(eigene);
          });
        })
        .catch(function () { liste.textContent = "Archiv konnte nicht geladen werden."; });
    };
    box.addEventListener("toggle", box._laden);
  }

  // ------------------------------------------------------------ Ansichten

  // Fassung 370: die weiteren eigenen Spiele in einer Karte. Das naechste
  // steht oben und hier nicht noch einmal.
  function zeigeDanach(ziel, p, kommend) {
    var oben = el("held")._spiel, weitere = kommend.filter(function (s) { return s !== oben; });
    if (!weitere.length) return;
    var t = document.createElement("p"); t.className = "falt-titel"; t.textContent = oben ? "Danach" : "Deine nächsten Spiele"; ziel.appendChild(t);
    var liste = document.createElement("div"); liste.className = "spiel-liste"; ziel.appendChild(liste);
    function dazu(s) { liste.appendChild(karte(s, p, true)); }
    // Mit 40 Einteilungen war die Startseite 6900 px lang, und der Rest
    // stand weiter unten als jeder scrollt.
    var sofort = weitere.length > START_SPIELE + 1 ? START_SPIELE : weitere.length;
    weitere.slice(0, sofort).forEach(dazu);
    if (sofort === weitere.length) return;
    var alle = document.createElement("button"); alle.type = "button"; alle.className = "textknopf liste-mehr";
    alle.textContent = "Noch " + (weitere.length - sofort) + " Spiele zeigen";
    alle.addEventListener("click", function () { alle.remove(); weitere.slice(sofort).forEach(dazu); });
    liste.appendChild(alle);
  }
  // Die Zeilen am Ende: was man selten braucht. Der Kalender und "Startseite
  // anpassen" stehen fest im Markup, der Rest kommt dazu.
  function startListe(gewesen) {
    var liste = el("start-liste"), alt = el("start-vergangene"), offen = !!(alt && alt.open);
    [alt, el("start-woche-teilen")].forEach(function (e) { if (e) e.remove(); });
    if (gewesen.length && startEinstellung("vergangene")) {
      var v = statZeile("Vergangene Spiele", String(gewesen.length)); v.id = "start-vergangene"; v._inhalt.className = "spiel-liste";
      v.addEventListener("toggle", function () {
        if (v.open && !v._inhalt.childNodes.length) gewesen.forEach(function (s) { v._inhalt.appendChild(karte(s)); });
      });
      if (offen) v.open = true;
      liste.insertBefore(v, liste.firstChild);
    }
    if (wocheText()) {
      var w = statZeile(navigator.share ? "Woche teilen" : "Woche kopieren", "", wocheTeilen); w.id = "start-woche-teilen";
      liste.insertBefore(w, el("start-anpassen"));
    }
    var da = START_BAUSTEINE.filter(function (b) { return !b[4] || funktion(b[4]); });
    el("start-anpassen").querySelector(".falt-wert").textContent = da.filter(function (b) { return startEinstellung(b[0]); }).length + " von " + da.length;
  }

  function zeigePerson(p, stillesNachladen) {
    aktuell = p;
    ansicht("detail");
    el("person").textContent = p.name;
    var pav = el("person-avatar");
    pav.textContent = initialen(p.name); pav.style.backgroundColor = farbeFuer(p.slug);
    pav.setAttribute("data-slug", p.slug);
    bildAnwenden(pav, p.slug);
    avatarKopf();
    var meins = !!(profil && profil.slug === p.slug);
    el("detail").classList.toggle("start-ruhig", meins && startEinstellung("ruhig"));
    el("profil-hinweis").textContent = meins ? "dein Profil" : "fremdes Profil";
    personVitrine(p);
    // Mit Konto gehoert das Profil zum Konto - dann gibt es nichts zu wechseln
    el("uebernehmen").classList.toggle("versteckt", meins || kontoGebunden());
    el("uebernehmen").onclick = function () { profilSetzen(p); toast("„Start“ zeigt jetzt " + p.name, "gut"); };
    el("wechseln").classList.toggle("versteckt", !meins || kontoGebunden());
    var pz = el("detail").querySelector(".spalte-haupt > .profilzeile"), haupt = pz && pz.parentNode;
    if (haupt) { if (meins) haupt.insertBefore(pz, el("start-liste")); else haupt.insertBefore(pz, haupt.firstChild); }
    // Beim eigenen Profil wiederholt die Zeile nur, was oben rechts im
    // Kopf steht. Sie bleibt genau dann, wenn sie etwas kann, was der
    // Kopf nicht kann: ein fremdes Profil benennen, oder - ohne Konto -
    // den Namen wechseln. Traegt sie keinen sichtbaren Knopf mehr, ist
    // sie nur noch ein zweiter Avatar.
    if (pz) {
      var stumm = meins && ["wechseln", "uebernehmen", "pin"].every(function (id) {
        return el(id).classList.contains("versteckt");
      });
      pz.classList.toggle("versteckt", stumm);
    }
    zeigeKollege(p, meins);
    pinKnopf(p);
    // Die Adresse der Kalenderdatei haengt am Schluessel - erst ausrechnen
    feedBereit(p.slug).then(function () {
      el("abo").href = aboAdresse(p.slug);
      el("laden").onclick = function () { kalenderEinmal(p); };
    });
    zeigeHeld(p);
    zeigeSchnellzugriff(p, meins);
    zeigeUmzug(p, meins);
    zeigeEinrichtung(p, meins);
    zeigeUebersicht(p);
    zeigeNachtrag(p);
    if (meins) zeigeNeu();
    zeigeWochenkarte(p, meins);
    zeigeGruss(p, meins);
    var ziel = el("spiele"); ziel.innerHTML = "";
    var kommend = p.spiele.filter(function (s) { return !s.vergangen; });
    var gewesen = p.spiele.filter(function (s) { return s.vergangen; }).reverse();
    if (!meins) {
      var h = document.createElement("h3"); h.className = "abschnitt";
      // Auf einem fremden Profil standen seine Spiele unter "Deine
      // naechsten Spiele".
      h.textContent = "Nächste Spiele von " + (p.name.split(",")[1] || p.name).trim();
      var hs = document.createElement("small");
      hs.textContent = "Tipp für " + funktionsText([[null, "Route"], ["tausch", "Tausch"], ["notizen", "Notiz"], ["checkliste", "Checkliste"]]);
      h.appendChild(hs); ziel.appendChild(h);
    }
    if (!kommend.length) {
      var zuletzt = (meins || fremdeErlaubt) && p.statistik && p.statistik.letzte;
      ziel.appendChild(leerZustand(p.spiele.length || !zuletzt
        ? "Zurzeit keine Einteilung. Neue erscheinen hier von selbst."
        : "Zurzeit keine Einteilung, zuletzt im Einsatz am " + zuletzt.split("-").reverse().join(".") + ".",
        { label: "Spielplan ansehen", href: "#plan" }, "i-cal"));
    }
    else if (meins) zeigeDanach(ziel, p, kommend);
    else {
      // Fuenf reichen fuer den Blick aufs Wochenende. Mit 40 Einteilungen
      // war die Startseite 6900 px lang, und der Rest stand weiter unten
      // als jeder scrollt. Der Knopf holt alle an Ort und Stelle.
      var sofort = kommend.length > START_SPIELE + 2 ? START_SPIELE : kommend.length;
      kommend.slice(0, sofort).forEach(function (s, i) { var k = karte(s, p); k.style.setProperty("--i", Math.min(i, 8)); ziel.appendChild(k); });
      if (sofort < kommend.length) {
        var alleK = document.createElement("button"); alleK.type = "button"; alleK.className = "mg-neben start-alle";
        alleK.textContent = "Alle " + kommend.length + " kommenden Spiele zeigen";
        alleK.addEventListener("click", function () {
          var frag = document.createDocumentFragment();
          kommend.slice(sofort).forEach(function (s) { frag.appendChild(karte(s, p)); });
          ziel.insertBefore(frag, alleK); alleK.remove();
        });
        ziel.appendChild(alleK);
      }
    }
    el("start-liste").classList.toggle("versteckt", !meins);
    if (meins) startListe(gewesen);
    else if (gewesen.length && startEinstellung("vergangene")) {
      var box = document.createElement("details"); box.className = "karte zuletzt-box";
      var sum = document.createElement("summary"); sum.className = "abschnitt"; sum.textContent = "Vergangene Spiele (" + gewesen.length + ")"; box.appendChild(sum);
      box.addEventListener("toggle", function () {
        if (!box.open || box.childNodes.length !== 1) return;
        gewesen.forEach(function (s) { box.appendChild(karte(s)); });
      });
      ziel.appendChild(box);
    }
    if (!profil || profil.slug !== p.slug) zuletztMerken(p.slug);
    zeigeMeldeKarte(); kalenderBoxStand(); onboardingStand(); zeigePins(p); startOrdnungAnwenden(); seitenTeile();
    el("kalender-box").classList.toggle("versteckt", !startEinstellung("kalender") && lesen("abo-geklickt") === "1");
    // Woran man sieht, wo man ist: eine Kante an der Seite, nicht nur
    // eine graue Zeile ganz oben.
    el("detail").classList.toggle("fremdes-profil", !meins);
    el("abfahrt-ics").classList.add("versteckt");
    if (el("familie-kalender")) el("familie-kalender").classList.toggle("versteckt", !(profil && profil.slug === p.slug));
    if (profil && profil.slug === p.slug && sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.heimat() : null; })
      .then(function (hm) { if (hm) el("abfahrt-ics").classList.remove("versteckt"); }).catch(function () {});
    if (profil && profil.slug === p.slug) pruefeNeue(p, false);
    if (!stillesNachladen && sprungZiel === null) window.scrollTo(0, 0);
  }

  // Der dritte Platz in der Leiste unten gehoert dem, was man wirklich
  // braucht - Tausch ist bei vielen aus. Auswahl steht in den Einstellungen
  // und wandert ueber das Konto mit.
  var TAB_ZIELE = [
    ["plan", "i-list", "Spielplan"],
    ["mitglieder/abrechnung", "i-euro", "Abrechnung", "abrechnung"],
    ["mitglieder/kollegen", "i-users", "Kollegen", "telefon"],
    ["mitglieder/tausch", "i-swap", "Tausch", "tausch"],
    ["aenderungen", "i-bell", "Änderungen", "aenderungen"],
    ["regeln", "i-buch", "Regeln", "regeln"],
    ["rechner", "i-rechner", "Strafrechner", "rechner"],
    ["archiv", "i-clock", "Archiv", "archiv"],
    ["mitfahren", "i-route", "Mitfahren", "mitfahren"],
    ["mitglieder/info", "i-info", "Info", "info"],
    ["mitglieder/frei", "i-cal", "Verfügbar", "frei"],
    ["statistik", "i-balken", "Statistik", "statistik"],
    ["karte", "i-pin", "Hallen", "hallen"],
    ["mitglieder/notizen", "i-mappe", "Spielmappe", "notizen"]
  ];
  // Die drei mittleren Plaetze belegt jeder selbst. "Start" und "Mehr"
  // bleiben, wo sie sind - sonst findet niemand mehr zurueck.
  var PLAETZE = [
    { knopf: "tab-plan", schluessel: "tab2", standard: "plan" },
    { knopf: "tab-tausch", schluessel: "tab3", standard: "" },
    { knopf: "tab-abrechnung", schluessel: "tab4", standard: "mitglieder/abrechnung" }
  ];
  function tabZiel(slug) {
    return TAB_ZIELE.filter(function (t) { return t[0] === slug; })[0] || null;
  }
  // Was auf dem freien Platz steht, wenn nichts gewaehlt ist
  function tabStandardDrei() {
    if (funktion("telefon")) return tabZiel("mitglieder/kollegen");
    if (funktion("tausch")) return tabZiel("mitglieder/tausch");
    if (funktion("aenderungen")) return tabZiel("aenderungen");
    return tabZiel("plan");
  }
  function tabFuerPlatz(p) {
    var w = lesen(p.schluessel);
    var gewaehlt = w && tabZiel(w);
    if (gewaehlt && (!gewaehlt[3] || funktion(gewaehlt[3])) && !gesperrtFuerMich(gewaehlt[0])) return gewaehlt;
    if (p.standard) {
      var std = tabZiel(p.standard);
      if (std && (!std[3] || funktion(std[3])) && !gesperrtFuerMich(std[0])) return std;
    }
    if (p.schluessel === "tab3") {
      var d = tabStandardDrei();
      if (d && !gesperrtFuerMich(d[0])) return d;
    }
    return null;
  }
  function tabsAnwenden() {
    PLAETZE.forEach(function (p) {
      var b = el(p.knopf); if (!b) return;
      var t = tabFuerPlatz(p);
      // Ohne Konto bleibt der Spielplan; der vierte Platz fuehrt zur Anmeldung
      if (!sitzungVorhanden()) {
        if (p.schluessel === "tab2") t = tabZiel("plan");
        else if (p.schluessel === "tab4") t = ["mitglieder", "i-lock", "Anmelden"];
        else t = null;
      }
      if (!t) { b.classList.add("versteckt"); b._ziel = ""; return; }
      b.classList.remove("versteckt");
      b._ziel = t[0];
      b.innerHTML = "";
      b.appendChild(ikone(t[1]));
      var lt = document.createElement("span"); lt.className = "tab-text"; lt.textContent = t[2];
      b.appendChild(lt);
      b.title = t[2];
    });
  }
  function tabDritterAnwenden() { tabsAnwenden(); }
  // Passt das Ziel eines Platzes zur gerade gezeigten Ansicht?
  // Welche Reiter des Mitgliederbereichs stehen schon unten in der Leiste?
  // Der Mitgliederbereich laesst sie dann oben weg, statt denselben Weg
  // zweimal anzubieten. Die Leiste ist einstellbar - also wird gefragt und
  // nicht geraten: legt jemand "Notizen" nach unten, verschwindet der
  // Reiter von selbst, und umgekehrt bleibt er stehen.
  // Achtung: inLeiste(ziel) gibt es schon weiter unten fuer die
  // Schnellziele. Zwei Funktionsdeklarationen gleichen Namens im selben
  // Gueltigkeitsbereich - die letzte gewinnt, und die erste ist still weg.
  // Deshalb traegt diese hier einen eigenen Namen.
  function reiterInLeiste(reiter) {
    var gesucht = reiter ? "mitglieder/" + reiter : "mitglieder";
    return PLAETZE.some(function (p) {
      // Die gewaehlte Einstellung, nicht der gerade gezeichnete Zustand:
      // der Mitgliederbereich baut seine Reiterzeile frueher, als
      // tabFuerPlatz() entscheiden kann (Sitzung und Funktionen sind dann
      // noch nicht da) - und bekam deshalb immer "steht nicht unten".
      var w = lesen(p.schluessel) || p.standard;
      if (w) return w === gesucht;
      if (p.schluessel !== "tab3") return false;
      var d = tabStandardDrei();
      return !!d && d[0] === gesucht;
    });
  }
  function tabZielAktiv(ziel, name, reiter) {
    var t = String(ziel || "").split("/");
    if (!t[0]) return false;
    if (t[0] === "mitglieder") return name === "mitglieder" && reiter === (t[1] || "");
    if (t[0] === "statistik") return name === "statseite";
    if (t[0] === "plan") return name === "plan" || name === "halle";
    return name === t[0];
  }
  function tabWahlRendern() {
    var box = el("tab-wahl"); if (!box) return;
    box.innerHTML = "";
    var namen = { tab2: "Zweiter Platz", tab3: "Dritter Platz", tab4: "Vierter Platz" };
    PLAETZE.forEach(function (p) {
      var jetzt = tabFuerPlatz(p);
      var kopf = document.createElement("p");
      kopf.className = "listen-kopf"; kopf.style.margin = "10px 0 2px";
      kopf.textContent = namen[p.schluessel];
      box.appendChild(kopf);
      var wahl = document.createElement("select");
      wahl.className = "mg-select"; wahl.style.width = "100%";
      TAB_ZIELE.forEach(function (t) {
        if (t[3] && !funktion(t[3])) return;
        if (gesperrtFuerMich(t[0])) return;
        var o = document.createElement("option");
        o.value = t[0]; o.textContent = t[2];
        if (jetzt && jetzt[0] === t[0]) o.selected = true;
        wahl.appendChild(o);
      });
      wahl.addEventListener("change", function () {
        schreiben(p.schluessel, wahl.value);
        einstellungenSync(); tabsAnwenden(); ansicht(letzteAnsicht); tabWahlRendern();
        toast("„" + wahl.options[wahl.selectedIndex].text + "“ steht jetzt unten in der Leiste.", "gut");
      });
      box.appendChild(wahl);
    });
    var zurueck = document.createElement("button");
    zurueck.type = "button"; zurueck.className = "mg-neben"; zurueck.style.marginTop = "12px";
    zurueck.textContent = "Wieder wie voreingestellt";
    zurueck.addEventListener("click", function () {
      PLAETZE.forEach(function (p) { schreiben(p.schluessel, null); });
      einstellungenSync(); tabsAnwenden(); ansicht(letzteAnsicht); tabWahlRendern();
      toast("Leiste zurückgesetzt.", "gut");
    });
    box.appendChild(zurueck);
  }

  var SCHNELL_ZIELE = [
    ["#plan", "i-list", "Spielplan"],
    ["#mitglieder/abrechnung", "i-euro", "Abrechnung", "abrechnung"],
    ["#archiv", "i-clock", "Archiv", "archiv"],
    ["#mitfahren", "i-route", "Mitfahren", "mitfahren"],
    ["#aenderungen", "i-bell", "Änderungen", "aenderungen"],
    ["#mitglieder/tausch", "i-swap", "Tausch", "tausch"],
    ["#statistik", "i-balken", "Statistik", "statistik"],
    ["#mitglieder/frei", "i-cal", "Verfügbar", "frei"],
    ["#mitglieder/info", "i-info", "Info", "info"],
    ["#karte", "i-pin", "Hallenkarte", "hallen"],
    ["#regeln", "i-buch", "Regeln", "regeln"],
    ["#rechner", "i-rechner", "Strafrechner", "rechner"],
    ["#woche-teilen", "i-teilen", "Woche teilen"],
    ["#einstellungen", "i-key", "Einstellungen"]
  ];
  function schnellWahlRendern() {
    var box = el("schnell-wahl"); if (!box) return;
    box.innerHTML = "";
    var aus = {}; try { aus = JSON.parse(lesen("schnell-aus") || "{}") || {}; } catch (e) {}
    SCHNELL_ZIELE.forEach(function (e) {
      if (e[3] && !funktion(e[3])) return;
      if (inLeiste(e[0]) || gesperrtFuerMich(e[0])) return;
      var l = document.createElement("label"); var t = document.createElement("span");
      var b = document.createElement("b"); b.textContent = e[2]; b.style.display = "block"; t.appendChild(b);
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = !aus[e[0]];
      c.addEventListener("change", function () {
        var st = {}; try { st = JSON.parse(lesen("schnell-aus") || "{}") || {}; } catch (x) {}
        if (c.checked) delete st[e[0]]; else st[e[0]] = true;
        schreiben("schnell-aus", JSON.stringify(st)); einstellungenSync();
        if (aktuell && !el("detail").classList.contains("versteckt")) zeigeSchnellzugriff(aktuell, !!(profil && profil.slug === aktuell.slug));
      });
      l.appendChild(t); l.appendChild(c); box.appendChild(l);
    });
  }

  // "Erste Schritte": eine Zeile unter "Zu erledigen" mit dem naechsten
  // offenen Schritt, aufgeklappt alle. Verschwindet, wenn alles da ist.
  // Wohnort teilen gehoert nicht dazu, das ist freiwillig.
  function zeigeEinrichtung(p, meins) {
    var lauf = el("aufgaben")._einrichtung = {};
    if (!einrichtungSichtbar(meins)) { aufgabe("einrichtung", null); return; }
    var punkte = [];
    punkte.push({ ok: lesen("abo-geklickt") === "1", titel: "Kalender abonnieren", zeichen: "i-cal", text: "Spiele automatisch im " + kalenderName(), href: "#", tu: function () { var kb = el("kalender-box"); kb.open = true; kb.scrollIntoView({ behavior: "smooth", block: "start" }); } });
    var alsApp = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    var pushOk = ("Notification" in window) && Notification.permission === "granted";
    if (funktion("push")) punkte.push({ ok: pushOk, titel: "Push einschalten", zeichen: "i-bell", text: (alsApp ? "" : "Vorher als App ablegen. ") + "Änderungen, Spieltag, Abfahrt", href: "#einstellungen" });
    if (!sitzungVorhanden()) {
      punkte.push({ ok: false, titel: "Konto anlegen", zeichen: "i-user", text: "Abrechnung, Spielmappe, Checkliste, Push auf allen Geräten", href: "#mitglieder" });
      rendern();
      return;
    }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      return st.eingerichtet && st.session ? window.Mitglieder.heimat().then(function (hm) { return { heimat: hm }; }) : null;
    }).then(function (r) {
      if (!r || el("aufgaben")._einrichtung !== lauf) return;
      if (funktion("abrechnung")) punkte.push({ ok: !!r.heimat, titel: "Heimatadresse", zeichen: "i-home", text: "für Strecken, Abfahrtszeit, km in der Abrechnung", href: "#einstellungen" });
      rendern();
    }).catch(function () { if (el("aufgaben")._einrichtung === lauf) rendern(); });
    function rendern() {
      var offen = punkte.filter(function (x) { return !x.ok; });
      if (!offen.length) { schreiben("einrichtung-weg", String(Date.now() + 365 * 86400000)); einstellungenSync(); aufgabe("einrichtung", null); return; }
      var zeile = mitZeichen(statZeile(offen[0].titel, (punkte.length - offen.length) + " von " + punkte.length), offen[0].zeichen);
      offen.forEach(function (x) {
        var a = document.createElement("a"); a.className = "schritt"; a.href = x.href;
        if (x.tu) a.addEventListener("click", function (ev) { ev.preventDefault(); x.tu(); });
        var b = document.createElement("b"); b.textContent = x.titel; a.appendChild(b);
        var sm = document.createElement("small"); sm.textContent = x.text; a.appendChild(sm);
        zeile._inhalt.appendChild(a);
      });
      var fuss = document.createElement("div"); fuss.className = "falt-fuss"; zeile._inhalt.appendChild(fuss);
      // Der Rundgang wird angeboten, statt dass er von selbst daneben aufgeht
      if (sitzungVorhanden() && !lesen("tour-konto")) {
        var rund = document.createElement("button"); rund.type = "button"; rund.className = "textknopf"; rund.textContent = "Kurzer Rundgang ›";
        rund.addEventListener("click", function () { tourOeffnen("konto"); rund.remove(); });
        fuss.appendChild(rund);
      }
      var zu = document.createElement("button"); zu.type = "button"; zu.className = "textknopf"; zu.textContent = "Später";
      zu.addEventListener("click", function () { schreiben("einrichtung-weg", String(Date.now())); einstellungenSync(); aufgabe("einrichtung", null); });
      fuss.appendChild(zu);
      aufgabe("einrichtung", zeile);
    }
  }

  // Schnellzugriff unter der Kopfkarte: die Kernfunktionen mit einem Tipp
  // Was unten in der Leiste steht, muss hier nicht noch einmal stehen.
  function inLeiste(ziel) {
    var z = String(ziel).replace(/^#/, "");
    if (z === "mehr" || z === "") return true;
    return PLAETZE.filter(function (p) { var b = el(p.knopf); return b && b._ziel === z; }).length > 0;
  }
  // Die naechsten sieben Tage als kurzer Text - fuer die Fahrgemeinschaft
  // oder zu Hause. Teilen muss direkt aus dem Tipp kommen, sonst laesst
  // das Handy das Teilen-Fenster nicht zu.
  function wocheText() {
    if (!profil || !profil.slug || !daten) return "";
    var p = personMit(profil.slug);
    if (!p) return "";
    var jetzt = new Date(), bis = tagePlus(jetzt, 7);
    var liste = (p.spiele || []).filter(function (s) {
      var d = new Date(s.beginn);
      return !s.vergangen && d >= jetzt && d <= bis && !istGeloescht(s);
    });
    if (!liste.length) return "";
    return "Meine Woche:\n" + liste.map(function (s) {
      var d = new Date(s.beginn);
      return "\u2022 " + datumKurz(d) + " " + uhr(d) + " Uhr, " + (s.liga ? s.liga + ": " : "") + s.paarung
        + (s.halle ? "\n  " + s.halle : "")
        + "\n  Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr";
    }).join("\n");
  }
  function wocheTeilen() {
    var text = wocheText();
    if (!text) { toast("In den nächsten sieben Tagen steht nichts an.", "warn"); return; }
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Woche kopiert ✓", "gut"); }, function () { kopierBlatt("Woche", text); });
    else toast("Teilen geht auf diesem Gerät nicht.", "warn");
  }

  function zeigeSchnellzugriff(p, meins) {
    var box = el("schnellzugriff"); box.innerHTML = "";
    if (!meins || !startEinstellung("schnell")) { box.classList.add("versteckt"); return; }
    var aus = {}; try { aus = JSON.parse(lesen("schnell-aus") || "{}") || {}; } catch (e) {}
    var eintraege = SCHNELL_ZIELE.filter(function (e) { return (!e[3] || funktion(e[3])) && !aus[e[0]] && !inLeiste(e[0]) && !gesperrtFuerMich(e[0]); });
    if (!eintraege.length) { box.classList.add("versteckt"); return; }
    var zuletzt = [];
    try { zuletzt = JSON.parse(lesen("zuletzt-ziele") || "[]"); } catch (e) {}
    eintraege.sort(function (a, b) { var ia = zuletzt.indexOf(a[0]), ib = zuletzt.indexOf(b[0]); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
    eintraege.forEach(function (e) {
      // "Woche teilen" ist kein Ziel, sondern eine Tat - deshalb ein Knopf
      var tat = e[0] === "#woche-teilen";
      var a = document.createElement(tat ? "button" : "a");
      if (tat) { a.type = "button"; a.addEventListener("click", wocheTeilen); }
      else a.href = e[0];
      if (zuletzt.indexOf(e[0]) >= 0 && zuletzt.indexOf(e[0]) < 3) a.classList.add("zuletzt");
      a.appendChild(ikone(e[1])); a.appendChild(document.createTextNode(e[2]));
      box.appendChild(a);
    });
    box.classList.remove("versteckt");
  }

  // Admin-Modus auch in den Einstellungen (nur fuer Admins sichtbar)
  function adminZeileRendern() {
    var box = el("adminzeile"); if (!box) return;
    box.innerHTML = ""; box.classList.add("versteckt");
    if (!sitzungVorhanden()) return;
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.adminRecht ? window.Mitglieder.adminRecht() : false; })
      .then(function (ja) {
        if (!ja) return;
        var h3 = document.createElement("p"); h3.className = "falt-titel"; h3.textContent = "Betreiber";
        box.appendChild(h3);
        var karte = document.createElement("div"); karte.className = "falt-gruppe einstellungen-liste";
        var l = document.createElement("label"); var t = document.createElement("span");
        var b = document.createElement("b"); b.textContent = "Admin-Modus"; b.style.display = "block";
        var s2 = document.createElement("small"); s2.textContent = "Admin-Reiter, „Korrigieren“, Funktionen, alle Spiele im Archiv"; s2.style.color = "var(--dim)"; s2.style.fontWeight = "500";
        t.appendChild(b); t.appendChild(s2);
        var c = document.createElement("input"); c.type = "checkbox"; c.checked = adminModusAn();
        c.addEventListener("change", function () { schreiben("adminaus", c.checked ? null : "1"); adminKnopfStand(); zaehlerHolen(); toast(c.checked ? "Admin-Modus an." : "Admin-Modus aus.", "gut"); });
        l.appendChild(t); l.appendChild(c); karte.appendChild(l);

        box.appendChild(karte);
        box.classList.remove("versteckt");
      }).catch(function () {});
  }

  // Die letzten Push-Nachrichten (der Service Worker legt sie in IndexedDB ab)
  function pushVerlaufLesen() {
    return new Promise(function (ok) {
      if (!window.indexedDB) return ok([]);
      var a = indexedDB.open("esrw-push", 1);
      a.onupgradeneeded = function () { try { a.result.createObjectStore("nachrichten", { keyPath: "zeit" }); } catch (e) {} };
      a.onerror = function () { ok([]); };
      a.onsuccess = function () {
        var db = a.result;
        try {
          var t = db.transaction("nachrichten", "readonly").objectStore("nachrichten").getAll();
          t.onsuccess = function () { ok((t.result || []).sort(function (x, y) { return y.zeit - x.zeit; }).slice(0, 10)); db.close(); };
          t.onerror = function () { ok([]); db.close(); };
        } catch (e) { ok([]); }
      };
    });
  }
  // Fassung 346 (v77): angemeldet kommt der Verlauf vom Server - alle
  // Geraete, 14 Tage, voller Text. Fehlt die Tabelle oder die Sitzung,
  // bleibt es beim Geraet.
  function pushVerlaufServer() {
    if (!sitzungVorhanden()) return Promise.resolve(null);
    return ladeMitglieder().then(function () {
      return supabaseRest("push_verlauf?select=titel,text,url,tag,gesendet&order=gesendet.desc&limit=40");
    }).then(function (r) {
      if (!Array.isArray(r) || !r.length) return null;
      return r.map(function (z) { return { zeit: new Date(z.gesendet).getTime(), titel: z.titel, text: z.text, url: z.url, tag: z.tag }; });
    }).catch(function () { return null; });
  }
  // Fassung 347: Symbol je Art - die Liste las sich wie ein Protokoll,
  // Pflege, Woche und Abfahrt sahen gleich aus
  function mitteilungIkone(n) {
    var t = String((n && n.tag) || ""), u = String((n && n.url) || ""), ti = String((n && n.titel) || "");
    if (t === "pflege" || u.indexOf("mitglieder/admin") >= 0) return "i-shield";
    if (t === "sammel") return "i-list";
    if (t === "woche" || /#plan$/.test(u)) return "i-cal";
    if (t === "abrechnen" || t === "steuer" || t.indexOf("rechnung") === 0 || /abrechn/.test(u)) return "i-euro";
    if (t === "mitfahrt" || /losfahren/.test(ti) || /#mitfahren/.test(u)) return "i-route";
    if (t.indexOf("meldung") === 0 || /mitglieder\/melden/.test(u)) return "i-chat";
    if (/mitglieder\/tausch/.test(u)) return "i-swap";
    if (/mitglieder\/info/.test(u)) return "i-info";
    if (t.indexOf("marke") === 0 || /mitglieder\/notizen/.test(u)) return "i-note";
    if (/^Neues Spiel/.test(ti)) return "i-plus";
    if (/#aenderungen/.test(u) || /verlegt|abgesetzt|Andere Halle|Neuer Treffpunkt|Andere Rolle|Gespann|Paarung geändert|Spiel geändert|Änderungen/.test(ti)) return "i-swap";
    if (/#spiel\//.test(u)) return "i-clock";
    return "i-bell";
  }
  // Fassung 348: grob nach Art, fuer die Chips ueber dem Verlauf
  function mitteilungGruppeArt(n) {
    var i = mitteilungIkone(n);
    if (i === "i-shield" || i === "i-chat") return "admin";
    if (i === "i-euro") return "geld";
    if (i === "i-clock" || i === "i-route" || i === "i-cal" || i === "i-swap" || i === "i-plus") return "spiele";
    return "sonst";
  }
  var VERLAUF_ARTEN = [["alle", "Alle"], ["spiele", "Spiele"], ["geld", "Abrechnung"], ["admin", "Admin"], ["sonst", "Sonstiges"]];
  var verlaufFilter = "alle";
  function mitteilungGruppe(zeit, jetzt) {
    var heute = new Date(jetzt || Date.now()); heute.setHours(0, 0, 0, 0);
    var gestern = new Date(heute); gestern.setDate(gestern.getDate() - 1);
    if (zeit >= heute.getTime()) return "Heute";
    if (zeit >= gestern.getTime()) return "Gestern";
    return "Älter";
  }
  function pushVerlaufHolen() {
    return pushVerlaufServer().then(function (vomServer) {
      return vomServer ? { liste: vomServer, server: true } : pushVerlaufLesen().then(function (l) { return { liste: l, server: false }; });
    });
  }
  // Fassung 347: Glocke im Kopf. Gelesen ist, was im Verlauf schon zu
  // sehen war - der Zeitstempel liegt je Geraet.
  function mitteilungenGelesen() { return parseInt(lesen("mitteilungen-gelesen") || "0", 10) || 0; }
  function glockeStand(liste) {
    var g = el("glocke"); if (!g) return;
    var da = !!(liste && liste.length && sitzungVorhanden());
    g.classList.toggle("versteckt", !da);
    // Fuenf Knoepfe lassen bei 375 px vom Titel nur "App" uebrig; der
    // Mond weicht (Aussehen steht auch in den Einstellungen)
    document.documentElement.classList.toggle("glocke-an", da);
    if (!da) return;
    var seit = mitteilungenGelesen();
    var neu = liste.filter(function (n) { return (n.zeit || 0) > seit; }).length;
    g.classList.remove("versteckt");
    var z = el("glocke-zahl");
    z.textContent = neu > 9 ? "9+" : String(neu);
    z.classList.toggle("versteckt", !neu);
    g.classList.toggle("neu", !!neu);
    g.setAttribute("aria-label", neu ? neu + (neu === 1 ? " neue Mitteilung" : " neue Mitteilungen") : "Mitteilungen");
    g.title = neu ? neu + (neu === 1 ? " neue Mitteilung" : " neue Mitteilungen") : "Mitteilungen";
  }
  function glockeHolen() {
    if (!sitzungVorhanden()) { glockeStand(null); return; }
    pushVerlaufHolen().then(function (e) { glockeStand(e.liste); }).catch(function () {});
  }
  function pushVerlaufRendern() {
    var box = el("push-verlauf"); if (!box) return;
    box.innerHTML = "";
    pushVerlaufHolen().then(function (erg) {
      var liste = erg.liste;
      glockeStand(liste);
      el("falt-mitteilungen").querySelector(".falt-wert").textContent = liste.length ? String(liste.length) : "keine";
      box.innerHTML = "";
      var sm = document.createElement("p"); sm.className = "meta";
      sm.textContent = !liste.length ? "In den letzten 14 Tagen kam keine."
        : erg.server ? "Die letzten 14 Tage, auf allen Geräten." : "Die letzten Push-Nachrichten auf diesem Gerät.";
      box.appendChild(sm);
      if (!liste.length) return;
      var seit = mitteilungenGelesen();
      var zahl = {};
      liste.forEach(function (n) { var a = mitteilungGruppeArt(n); zahl[a] = (zahl[a] || 0) + 1; });
      if (!zahl[verlaufFilter]) verlaufFilter = "alle";
      var k = document.createElement("div"); k.className = "karte protokoll";
      if (Object.keys(zahl).length > 1) {
        var chips = document.createElement("div"); chips.className = "filterchips verlauf-filter";
        VERLAUF_ARTEN.forEach(function (a) {
          if (a[0] !== "alle" && !zahl[a[0]]) return;
          var fb = document.createElement("button"); fb.type = "button";
          fb.className = "filterknopf" + (verlaufFilter === a[0] ? " aktiv" : "");
          fb.appendChild(document.createTextNode(a[1]));
          var fz = document.createElement("i"); fz.textContent = a[0] === "alle" ? liste.length : zahl[a[0]]; fb.appendChild(fz);
          fb.addEventListener("click", function () {
            verlaufFilter = a[0];
            Array.prototype.forEach.call(chips.querySelectorAll("button"), function (x) { x.classList.toggle("aktiv", x === fb); });
            zeichne();
          });
          chips.appendChild(fb);
        });
        box.appendChild(chips);
      }
      function zeichne() {
      k.innerHTML = "";
      var gruppe = null;
      liste.filter(function (n) { return verlaufFilter === "alle" || mitteilungGruppeArt(n) === verlaufFilter; }).forEach(function (n) {
        var g = mitteilungGruppe(n.zeit);
        if (g !== gruppe) {
          gruppe = g;
          var gk = document.createElement("div"); gk.className = "mitteilung-gruppe"; gk.textContent = g; k.appendChild(gk);
        }
        var z = document.createElement(n.url ? "a" : "div");
        z.className = "zeile mitteilung-zeile" + ((n.zeit || 0) > seit ? " ungelesen" : "");
        if (n.url) z.href = String(n.url).replace(/^\.\//, "");
        var ik = document.createElement("span"); ik.className = "mitteilung-ikone"; ik.appendChild(ikone(mitteilungIkone(n))); z.appendChild(ik);
        var t = document.createElement("span"); t.style.minWidth = "0";
        var b = document.createElement("b"); b.textContent = n.titel || "Mitteilung"; t.appendChild(b);
        // Fassung 346: der ganze Text (vier Zeilen) - nach 120 Zeichen
        // abgeschnitten liess sich ein Pflege-Hinweis nicht nachlesen
        var s2 = document.createElement("small"); s2.className = "mitteilung-text"; s2.textContent = n.text || ""; t.appendChild(s2);
        var d = new Date(n.zeit);
        var s3 = document.createElement("small"); s3.className = "mitteilung-zeit";
        s3.textContent = g === "Älter" ? d.toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
          : d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
        t.appendChild(s3);
        z.appendChild(t); k.appendChild(z);
      });
      }
      zeichne();
      box.appendChild(k);
      // Gelesen erst, wenn die Liste wirklich im Bild war - zugeklappt hat
      // sie niemand gesehen.
      var neueste = liste.reduce(function (m, n) { return Math.max(m, n.zeit || 0); }, 0);
      if (neueste <= seit) return;
      function gesehen() { schreiben("mitteilungen-gelesen", String(neueste)); glockeStand(liste); }
      if (!("IntersectionObserver" in window)) { gesehen(); return; }
      var io = new IntersectionObserver(function (e) {
        if (!e[0] || !e[0].isIntersecting) return;
        io.disconnect(); gesehen();
      }, { threshold: 0.15 });
      io.observe(k);
    });
  }

  // Alle gemeinsamen Spiele aus dem Archiv. p.spiele reicht nur ein
  // paar Wochen zurueck - wer seit Jahren mit jemandem pfeift, sah
  // davon fast nichts.
  //
  // Laufende Saison: beide Personen stehen in archiv.json.personen,
  // geschnitten wird ueber die Kennung. Eingefrorene Saisons: dort
  // steht die ganze Besetzung je Zeile.
  function gemeinsamArchiv(a, eingefroren, slugA, slugB) {
    var aus = [], gesehen = {};
    // Zwei Schluessel je Zeile, und beide werden gemerkt: die Kennung
    // aus der Registratur (id) und beginn|paarung. Die eingefrorenen
    // Dateien kennen nur die zweite Form - ohne diesen Abgleich stuende
    // dasselbe Spiel zweimal da, einmal je Quelle. Derselbe Fehler kam
    // in diesem Projekt schon dreimal zurueck (Fassungen 189, 191, 200).
    function schluessel(e) {
      var zweit = (e.beginn || "") + "|" + (e.paarung || "");
      return e.id ? [e.id, zweit] : [zweit];
    }
    function merken(ks) { ks.forEach(function (k) { gesehen[k] = 1; }); }
    var meine = {};
    ((a && a.personen && a.personen[slugA]) || []).forEach(function (e) {
      schluessel(e).forEach(function (k) { meine[k] = e; });
    });
    ((a && a.personen && a.personen[slugB]) || []).forEach(function (e) {
      var ks = schluessel(e), m = null;
      ks.forEach(function (k) { if (!m) m = meine[k]; });
      if (!m || ks.some(function (k) { return gesehen[k]; })) return;
      merken(ks); merken(schluessel(m));
      var k = ks[0];
      aus.push({ kennung: k, beginn: m.beginn, liga: m.liga || "", paarung: m.paarung || "",
                 halle: m.halle || "", saison: m.saison });
    });
    (eingefroren || []).forEach(function (f) {
      ((f.daten && f.daten.spiele) || []).forEach(function (z) {
        var bes = z[4] || [];
        if (!bes.some(function (b) { return b[1] === slugA; })) return;
        if (!bes.some(function (b) { return b[1] === slugB; })) return;
        var k = saisonKennung(z);
        if (gesehen[k]) return;
        gesehen[k] = 1;
        aus.push({ kennung: k, beginn: z[0], liga: z[1] || "", paarung: z[2] || "",
                   halle: z[3] || "", saison: f.saison });
      });
    });
    return aus.sort(function (x, y) { return x.beginn < y.beginn ? 1 : -1; });
  }
  // Eine Zeile fuer ein gemeinsames Spiel. Das Datumsraster der
  // ".zeile" passt hier nicht - der Titel landete in der schmalen
  // Datumsspalte und brach mitten im Namen um.
  function gemeinsamZeile(s) {
    var d = new Date(s.beginn), a = document.createElement("a");
    a.className = "zeile-lauf"; a.href = "#spiel/" + encodeURIComponent(kennungVon(s));
    var l = document.createElement("span");
    var b = document.createElement("b"); b.textContent = datumKurz(d) + " · " + uhr(d) + " Uhr"; l.appendChild(b);
    var pa = document.createElement("span"); pa.className = "zeile-paarung";
    pa.textContent = (s.liga ? s.liga + ": " : "") + s.paarung; l.appendChild(pa);
    if (s.halle) { var sm = document.createElement("small"); sm.textContent = s.halle; l.appendChild(sm); }
    a.appendChild(l);
    var r = document.createElement("span"); r.className = "pfeil"; r.textContent = "›"; a.appendChild(r);
    return a;
  }
  // Was zwei Leute schon zusammen gepfiffen haben: Datenfenster und
  // Archiv zusammengefuehrt, jedes Spiel einmal, nichts Kommendes.
  // Ein Spiel ist dasselbe, wenn Anpfiff und Paarung (ohne Satzzeichen)
  // gleich sind - die Quellen schreiben Bindestrich und Zeitzone nicht
  // immer gleich. Siehe zeigeKollege().
  function gemeinsamGepfiffen(fenster, archiv, kommend, jetztMs) {
    function schl(s) { return new Date(s.beginn).getTime() + "|" + ohneZeichen(s.paarung || ""); }
    var weg = {}, aus = [];
    (kommend || []).forEach(function (s) { weg[schl(s)] = 1; });
    (fenster || []).concat(archiv || []).forEach(function (x) {
      var k = schl(x);
      if (weg[k] || new Date(x.beginn).getTime() > jetztMs) return;
      weg[k] = 1; aus.push(x);
    });
    return aus.sort(function (x, y) { return new Date(y.beginn) - new Date(x.beginn); });
  }
  // Fremdes Profil: gemeinsame Spiele, Kontakt, Mitfahrt anfragen
  function zeigeKollege(p, meins) {
    var alt = el("detail").querySelector(".kollege"); if (alt) alt.remove();
    if (meins || !profil || !profil.slug || !personMit(profil.slug)) return;
    var box = document.createElement("div"); box.className = "karte kollege";
    var hh = document.createElement("h4"); hh.appendChild(ikone("i-users")); hh.appendChild(document.createTextNode("Du und " + (p.name.split(",")[1] || p.name).trim())); box.appendChild(hh);
    var gemeinsam = p.spiele.filter(function (s) { return (s.gespann || []).some(function (g) { return g.slug === profil.slug; }); });
    // Kommend nach der Uhr, nicht nur nach dem Vermerk des letzten Laufs:
    // der setzt "vergangen" erst beim naechsten Durchgang.
    var jetztMs = Date.now();
    function istKommend(s) { return !s.vergangen && new Date(s.beginn).getTime() > jetztMs - 2 * 3600000; }
    var kommend = gemeinsam.filter(istKommend);
    // Ein Spiel, egal aus welcher Quelle: Datenfenster und Archiv
    // schreiben Paarung und Zeit nicht immer gleich (Bindestrich, Zone).
    var meta = document.createElement("p"); meta.className = "meta"; meta.style.margin = "0 0 4px";
    function metaSetzen(gewesen) {
      meta.textContent = kommend.length || gewesen
        ? (kommend.length ? kommend.length + (kommend.length === 1 ? " gemeinsames Spiel" : " gemeinsame Spiele") + " demnächst" : "Zurzeit kein gemeinsames Spiel")
          + (gewesen ? " · " + gewesen + "\u00a0schon gepfiffen" : "")
        : "Noch kein gemeinsames Spiel.";
    }
    box.appendChild(meta);
    // Das Datumsraster der ".zeile" passt hier nicht - der Titel landete in
    // der schmalen Datumsspalte und brach mitten im Namen um.
    kommend.slice(0, 4).forEach(function (s) { box.appendChild(gemeinsamZeile(s)); });
    // Was man zusammen schon gepfiffen hat, stand hier nur als Zahl -
    // vier gemeinsame Spiele ohne ein Wort dazu, welche.
    var vergangene = gemeinsam.filter(function (s) { return !istKommend(s); })
      .sort(function (x, y) { return new Date(y.beginn) - new Date(x.beginn); });
    metaSetzen(vergangene.length);
    // Erst die aus dem Datenfenster, damit sofort etwas dasteht; das
    // Archiv kommt nach und ersetzt die Liste, sobald es da ist.
    var det = document.createElement("details"); det.className = "tausch";
    var sum = document.createElement("summary");
    det.appendChild(sum);
    function listeFuellen(liste) {
      while (det.childNodes.length > 1) det.removeChild(det.lastChild);
      sum.textContent = liste.length === 1 ? "1 Spiel schon zusammen gepfiffen"
                                           : liste.length + " Spiele schon zusammen gepfiffen";
      liste.forEach(function (s) { det.appendChild(gemeinsamZeile(s)); });
      det.classList.toggle("versteckt", !liste.length);
    }
    // Immer anhaengen, auch leer: dann steht die Stelle fest, an der die
    // Liste erscheint, wenn das Archiv nachkommt. Ein leerer Aufklapper
    // bleibt versteckt.
    listeFuellen(vergangene);
    box.appendChild(det);
    (archivDaten ? Promise.resolve(archivDaten) : hole("archiv.json", markeAus(letzterLauf, "archiv.json"))).then(function (a) {
      archivDaten = a;
      var dateien = a.dateien || {};
      return Promise.all(Object.keys(dateien).map(function (sn) {
        return hole(dateien[sn], markeAus(letzterLauf, dateien[sn])).then(function (d) { return { saison: sn, daten: d }; })
          .catch(function () { return { saison: sn, daten: null }; });
      })).then(function (eingefroren) {
        if (!box.isConnected) return;
        // Bis Fassung 311 ersetzte das Archiv die Liste, sobald es mehr
        // Zeilen hatte - und es fuehrt die laufende Saison samt kommender
        // Einteilungen. Das naechste gemeinsame Spiel stand so oben als
        // "demnaechst" und darunter noch einmal als "schon gepfiffen",
        // waehrend die Zahl in der Kopfzeile beim Datenfenster blieb.
        // Jetzt: nur Vergangenes, mit dem Datenfenster zusammengefuehrt,
        // jedes Spiel einmal, und die Kopfzeile zieht mit.
        var alle = gemeinsamGepfiffen(vergangene, gemeinsamArchiv(a, eingefroren, profil.slug, p.slug), kommend, jetztMs);
        if (alle.length === vergangene.length) return;
        listeFuellen(alle); metaSetzen(alle.length);
      });
    }).catch(function () {});
    // Erst anlegen, wenn wirklich Knoepfe kommen - sonst klaffte hier eine Luecke
    var zw = document.createElement("div"); zw.className = "zweit versteckt"; box.appendChild(zw);
    var pz = el("detail").querySelector(".spalte-haupt > .profilzeile");
    pz.parentNode.insertBefore(box, pz.nextSibling);
    if (!sitzungVorhanden() || !funktion("gespann")) { var m2 = document.createElement("p"); m2.className = "meta"; m2.style.margin = "8px 0 0"; m2.textContent = sitzungVorhanden() ? "" : "Angemeldet siehst du hier die Handynummer, wenn sie freigegeben ist."; if (m2.textContent) box.appendChild(m2); return; }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.kontaktVon(p.slug) : null; })
      .then(function (k) {
        if (!box.isConnected) return;
        if (!k) { var m3 = document.createElement("p"); m3.className = "meta"; m3.style.margin = "8px 0 0"; m3.textContent = "Keine Handynummer freigegeben."; box.appendChild(m3); return; }
        // Wer seine Anschrift freigibt, will sie gesehen haben - sie
        // stand in derselben Zeile und wurde bisher nicht gelesen.
        if (k.anschrift) {
          var ad = document.createElement("p"); ad.className = "meta"; ad.style.margin = "6px 0 0";
          ad.appendChild(ikone("i-pin"));
          ad.appendChild(document.createTextNode(" " + k.anschrift));
          box.appendChild(ad);
        }
        if (!k.telefon) return;
        zw.classList.remove("versteckt");
        var a1 = document.createElement("a"); a1.className = "anfrage knopf-zeichen"; a1.href = k.tel;
        a1.appendChild(ikone("i-telefon")); a1.appendChild(document.createTextNode("Anrufen")); zw.appendChild(a1);
        var a2 = document.createElement("a"); a2.className = "anfrage knopf-zeichen"; a2.href = k.wa; a2.target = "_blank"; a2.rel = "noopener";
        a2.appendChild(ikone("i-chat")); a2.appendChild(document.createTextNode("WhatsApp")); zw.appendChild(a2);
        if (kommend.length) {
          var s = kommend[0], d = new Date(s.beginn);
          var text = "Hallo " + (p.name.split(",")[1] || "").trim() + ", fahren wir am " + datumKurz(d) + " zusammen zum Spiel " + s.paarung + " (" + (s.halle || "") + ", Treffpunkt " + uhr(new Date(s.treffpunkt)) + " Uhr)? Viele Grüße, " + ((profil.name || "").split(",")[1] || profil.name || "").trim();
          var a3 = document.createElement("a"); a3.className = "anfrage zweit knopf-zeichen"; a3.href = k.wa.split("?")[0] + "?text=" + encodeURIComponent(text); a3.target = "_blank"; a3.rel = "noopener";
          a3.appendChild(ikone("i-route")); a3.appendChild(document.createTextNode("Mitfahrt anfragen")); zw.appendChild(a3);
        }
        var m4 = document.createElement("p"); m4.className = "meta"; m4.style.margin = "8px 0 0"; m4.textContent = k.telefon + (k.hinweis ? " · " + k.hinweis : ""); box.appendChild(m4);
      }).catch(function () {});
  }

  // Fassung 341: "Hilfe zu dieser Seite" im Fuss fuehrt in das Kapitel der
  // Anleitung, das zur gerade offenen Ansicht gehoert. Kapitel-IDs wie in
  // docs/tutorial/index.html - wer dort eines umbenennt, aendert es hier mit.
  var HILFE_KAPITEL = { auswahl: "loslegen", detail: "loslegen", plan: "mehr", spiel: "unterwegs", halle: "mehr",
    karte: "unterwegs", mitfahren: "unterwegs", einstellungen: "push", status: "hilfe", statseite: "mehr",
    archiv: "mehr", aenderungen: "kalender", regeln: "mehr", rechner: "mehr", mitglieder: "loslegen",
    "mitglieder/abrechnung": "abrechnung", "mitglieder/rechnung": "abrechnung", "mitglieder/kollegen": "profil",
    "mitglieder/konto": "profil", "mitglieder/melden": "hilfe", "mitglieder/notizen": "mehr", "mitglieder/info": "mehr" };
  function hilfeSetzen(name, reiter) {
    var a = el("hilfe-seite"); if (!a) return;
    if (!a._gemerkt) {
      a._gemerkt = true;
      // fuer "Zur App" in der Anleitung (dort ausgewertet)
      a.addEventListener("click", function () { try { sessionStorage.setItem("hilfe-von", location.hash); } catch (x) {} });
    }
    var k = HILFE_KAPITEL[name + "/" + reiter] || HILFE_KAPITEL[name] || "";
    a.href = "tutorial/" + (k ? "#" + k : "");
  }
  var letzteAnsicht = "auswahl";
  // Fassung 341: aus dem Spielplan geoeffnet, stand unten "Start" markiert -
  // man wusste nicht mehr, wo man war. Die Spielseite erbt die Markierung
  // der Ansicht, aus der sie kam.
  var spielHerkunft = null, spielHerkunftReiter = "", letzterReiter = "";
  function ansicht(name) {
    var vorher = letzteAnsicht;
    letzteAnsicht = name;
    document.documentElement.setAttribute("data-ansicht", name);
    kopfZurueckSetzen(name);
    var titel = titelAnpassen();
    titelDoppelungPruefen(name, titel);
    // Die Seite wechselt, ohne dass das Fenster neu laedt - ein
    // Screenreader merkt davon nichts. Deshalb die Ansage, und nur bei
    // einem echten Wechsel: dieselbe Ansicht noch einmal zu nennen,
    // waere Laerm. Sie haengt hier statt am <h1>, weil titelAnpassen()
    // dort zweimal schreibt und auch bei jedem resize laeuft.
    if (name !== vorher && titel) {
      var sagt = el("ansage");
      if (sagt) sagt.textContent = titel;
    }
    el("detail").classList.remove("start-laedt");
    // Die Spielplanliste haengt sonst mit Tausenden Knoten versteckt im
    // Dokument, und jede Stilberechnung (Thema, Schrift) laeuft mit.
    // zeigePlan() baut sie beim naechsten Besuch ohnehin neu.
    if (vorher === "plan" && name !== "plan") { planLauf++; planRest = null; planModusEinmal = null; el("plan-liste").innerHTML = ""; }
    ["auswahl", "detail", "plan", "mitglieder", "halle", "status", "spiel", "mehr", "einstellungen", "karte", "statseite", "aenderungen", "mitfahren", "archiv", "regeln", "rechner", "portal", "gesperrt", "versionen", "liga"].forEach(function (id) { el(id).classList.toggle("versteckt", name !== id); });
    // Fassung 323: ein kurzes Einblenden beim Seitenwechsel - nur bei
    // einem echten Wechsel, sonst flackerte jedes Neuzeichnen.
    if (name !== vorher && el(name) && !document.hidden && !uebergangLaeuft) {
      var seite = el(name); seite.classList.remove("ansicht-rein");
      void seite.offsetWidth; seite.classList.add("ansicht-rein");
    }
    if (name !== "plan" && typeof filterBlatt === "function" && !el("plan-filter-blatt").classList.contains("versteckt")) filterBlatt(false);
    var reiter = (location.hash.split("/")[1] || "");
    if (name === "spiel" && vorher !== "spiel") { spielHerkunft = vorher; spielHerkunftReiter = letzterReiter; }
    if (name !== "spiel") letzterReiter = reiter;
    var fuerLeiste = name === "spiel" && spielHerkunft ? spielHerkunft : name;
    var leisteReiter = name === "spiel" && spielHerkunft ? spielHerkunftReiter : reiter;
    hilfeSetzen(name, reiter);
    if (name !== "auswahl" && name !== "detail") { el("onboarding").classList.add("versteckt"); el("onboarding-kurz").classList.add("versteckt"); }
    el("tab-meine").classList.toggle("aktiv", fuerLeiste === "auswahl" || fuerLeiste === "detail" || fuerLeiste === "spiel" || fuerLeiste === "statseite");
    // Die drei mittleren Plaetze: aktiv ist, wessen Ziel gerade offen ist
    var einer = false;
    PLAETZE.forEach(function (p) {
      var b = el(p.knopf); if (!b) return;
      var an = tabZielAktiv(b._ziel, fuerLeiste, leisteReiter);
      b.classList.toggle("aktiv", an);
      if (an) einer = true;
    });
    el("tab-mitglieder").classList.toggle("aktiv", !einer && (fuerLeiste === "mehr" || fuerLeiste === "einstellungen"
      || fuerLeiste === "karte" || fuerLeiste === "status" || fuerLeiste === "versionen" || fuerLeiste === "regeln" || fuerLeiste === "liga" || fuerLeiste === "rechner" || fuerLeiste === "portal" || fuerLeiste === "mitglieder"));
    Array.prototype.forEach.call(document.querySelectorAll(".leiste button"), function (b) {
      if (b.classList.contains("aktiv")) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }
  var suchModus = false;
  // Ein Obmann pfeift nicht selbst - statt "Wer bist du?" steht das hier.
  function obmannHinweis() {
    var f = el("frage"), u = el("frage-unter");
    if (!f || !u) return;
    f.textContent = "Du bist als Obmann eingetragen";
    u.textContent = "Du stehst in keiner Einteilung, deshalb gibt es hier kein eigenes Profil. "
      + "Spielplan, Kollegen und der Betreiberbereich stehen dir offen.";
    var liste = el("namen"); if (liste) liste.classList.add("versteckt");
    var suche = el("suche"); if (suche) suche.classList.add("versteckt");
  }

  var wechselModus = false;
  function zeigeAuswahl(wechsel) {
    aktuell = null; ansicht("auswahl"); el("statistik").innerHTML = "";
    if (kontoObmann && !wechsel) { obmannHinweis(); return; }
    suchModus = wechsel === "suche";
    // Gemerkt, weil die Liste danach entscheidet, was ein Tipp tut:
    // ansehen oder uebernehmen.
    wechselModus = wechsel === true;
    el("frage").textContent = suchModus ? "Suche" : wechsel ? "Profil wechseln" : "Wer bist du?";
    var quellen = funktionsText([[null, "Kollegen"], ["hallen", "Hallen"], [null, "Vereine"], [null, "Spiele"],
      [null, "Seiten"], ["notizen", "Spielmappe"], ["info", "Termine"], ["regeln", "Strafen"],
      ["regeln", "Antrittsstärken"], ["regeln", "Bestimmungen"]], "und");
    el("frage-unter").textContent = suchModus ? quellen + ". Tippen springt direkt hin." : wechsel ? "Der gewählte Name wird dein Profil auf diesem Gerät." : "Wähle deinen Namen. Danach siehst du deine Spiele, kannst den Kalender abonnieren und Mitteilungen bekommen.";
    el("suche").placeholder = suchModus
      ? funktionsText([[null, "Name"], ["hallen", "Halle"], [null, "Verein"], [null, "Spiel"], ["regeln", "Strafe"]]) + " …"
      : "Namen suchen …";
    if (!suchModus) el("suche").value = "";
    zeigeListe(el("suche").value);
    suchVerlaufRendern();
    onboardingStand();
    if (suchModus) { el("onboarding").classList.add("versteckt"); el("onboarding-kurz").classList.add("versteckt"); }
    el("abbrechen-zeile").classList.toggle("versteckt", !wechsel || !profil);
    var z = el("zuletzt"); z.innerHTML = "";
    var slugs = (profil && profil.slug ? [profil.slug] : []).concat(zuletztLesen());
    slugs.forEach(function (slug) {
      var p = personMit(slug); if (!p) return;
      var c = chip({ name: p.name, slug: p.slug }, false, profil && slug === profil.slug ? "ich" : "");
      c.addEventListener("click", function (ev) { ev.preventDefault(); if (profil && slug === profil.slug) zeigePerson(p); else { zuletztMerken(slug); location.hash = slug; } });
      z.appendChild(c);
    });
    z.classList.toggle("versteckt", !z.childNodes.length);
  }

  var mitgliederGeladen = null;
  // Frueher stand hier Date.now(): bei jedem Start eine neue Adresse, die
  // im Zwischenspeicher nie zu finden war - also jedes Mal uebers Netz.
  // Mit der Versionsnummer der App ist es dieselbe Adresse wie gestern,
  // und beim naechsten Freigeben eine neue.
  function ladeMitglieder() {
    if (!mitgliederGeladen) {
      mitgliederGeladen = new Promise(function (ok, nein) {
        if (window.Mitglieder) return ok(window.Mitglieder);
        var versuche = 0;
        function hol() {
          versuche++;
          var s = document.createElement("script");
          // Beim zweiten Versuch ohne Versionsnummer - falls genau die
          // eine Adresse im Zwischenspeicher kaputt liegt
          s.src = versuche === 1 ? "mitglieder.js?v=" + APP_VERSION : "mitglieder.js?neu=" + Date.now();
          s.onload = function () {
            if (window.Mitglieder) return ok(window.Mitglieder);
            if (versuche < 2) return hol();
            nein(new Error("mitglieder.js geladen, aber leer"));
          };
          s.onerror = function () {
            if (versuche < 2) return setTimeout(hol, 400);
            nein(new Error("mitglieder.js nicht ladbar"));
          };
          document.head.appendChild(s);
        }
        hol();
      });
      // Ein gescheiterter Versuch darf nicht fuer immer haengen bleiben -
      // sonst hilft auch ein spaeterer Tipp nicht mehr.
      mitgliederGeladen.catch(function () { mitgliederGeladen = null; });
    }
    return mitgliederGeladen;
  }
  // Leeres Geruest statt null: der Mitgliederbereich soll auch dann seinen
  // Anmeldeschirm zeichnen koennen, wenn noch keine Daten geladen sind.
  var LEER = { personen: [], spiele: [], hallen: {}, adressen: {}, hallen_hinweise: {}, saison: "", titel: "Einteilungen" };
  function mitgliederKontext() { return { fassung: APP_VERSION, amStueck: amStueck, paarungSetzen: paarungSetzen, kalenderwoche: kalenderwoche, betreiberNeu: function () { return betreiberLaden(true); }, nachfrage: nachfrage, eingabe: eingabeFrage, kopierBlatt: kopierBlatt, spielNr: spielNr, abzeichen: ABZEICHEN, abzeichenStand: abzeichenStand, abzeichenSchalten: abzeichenSchalten, vitrineSetzen: vitrineSetzen, vitrineZeichen: vitrineZeichen, extraAn: extraAn, mitExtra: mitExtra, ligaFarbe: ligaFarbe, gespannKorrektur: gespannKorrektur, gespannGehoert: gespannGehoert, istAusgeblendet: istAusgeblendet, istAbgesagt: istAbgesagt, doppelteAuflosen: doppelteAuflosen, kennungVon: kennungVon, leerZustand: leerZustand, funktionGlobal: funktionGlobal, daten: daten || LEER, slug: profil && profil.slug, personMit: personMit, farbeFuer: farbeFuer, hole: hole, ikone: ikone, funktion: funktion, funktionen: FUNKTIONEN, betaPakete: BETA_PAKETE, funktionBraucht: funktionBraucht, betaMarke: betaMarke, ligaPaare: ligaPaare, vereinPaare: vereinPaare, ligaNamenNeu: ligaNamenNeu, einstellungenSync: einstellungenSync, lesen: lesen, schreiben: schreiben, reiterInLeiste: reiterInLeiste, appAblegen: appAblegen,
    // Der Mitgliederbereich setzt geaenderte Anzeigenamen direkt in
    // daten ein (v59). Was gerade auf dem Schirm steht, weiss davon
    // nichts - also einmal neu zeichnen. "aktuell" ist dabei die
    // angezeigte Person, keine Funktion: sie hier aufzurufen war der
    // Fehler "aktuell is not a function" beim Start.
    datenGeaendert: function () {
      if (aktuell && !el("detail").classList.contains("versteckt")) zeigePerson(aktuell, true);
    } }; }
  function zeigeMitglieder(reiter) {
    aktuell = null; ansicht("mitglieder");
    ladeMitglieder().then(function (M) { M.oeffnen(el("mitglieder"), mitgliederKontext(), reiter); })
      .catch(function (e) { el("mitglieder").textContent = "Mitgliederbereich konnte nicht geladen werden: " + e.message; });
    window.scrollTo(0, 0);
  }

  function zeigeHalle(slug) {
    var name = halleVonSlug(slug);
    if (!name) { toast("Halle nicht gefunden.", "warn"); return zeigeAuswahl(false); }
    ansicht("halle"); aktuell = null;
    var adresse = (daten.adressen && daten.adressen[name]) || "";
    el("halle-name").textContent = name;
    el("halle-adresse").textContent = adresse || "Adresse unbekannt";
    var kn = el("halle-knoepfe"); kn.innerHTML = "";
    if (adresse) {
      var r = document.createElement("a"); r.href = kartenLink(name + ", " + adresse); r.target = "_blank"; r.rel = "noopener";
      r.appendChild(ikone("i-route")); r.appendChild(document.createTextNode("Route")); kn.appendChild(r);
      var k = document.createElement("button"); k.type = "button"; k.textContent = "Adresse kopieren";
      k.addEventListener("click", function () {
        var zeigen = function () { kopierBlatt("Adresse", name + ", " + adresse); };
        if (navigator.clipboard) navigator.clipboard.writeText(name + ", " + adresse).then(function () { toast("Adresse kopiert ✓", "gut"); }, zeigen); else zeigen();
      });
      kn.appendChild(k);
      var kk = document.createElement("a"); kk.href = "#karte"; kk.appendChild(ikone("i-pin")); kk.appendChild(document.createTextNode("Karte")); kn.appendChild(kk);
    }
    var st = el("halle-strecke"); st.innerHTML = "";
    var hw = el("halle-hinweise"); hw.innerHTML = "";
    if (el("halle-bewertung")) el("halle-bewertung").innerHTML = "";
    if (sitzungVorhanden()) { var hsk = document.createElement("div"); hsk.className = "skelett-karte"; hsk.style.height = "90px"; hw.appendChild(hsk); }
    var liste = el("halle-spiele"); liste.innerHTML = "";
    var spiele = (daten.spiele || []).filter(function (sp) { return sp.halle === name; });
    // Das Datenfenster reicht nur wenige Wochen - in einer Halle, in der
    // gerade nichts ansteht, ist das Archiv die richtige Antwort.
    if (!spiele.length) liste.appendChild(leerZustand("Im Datenfenster steht kein Spiel in dieser Halle. Was dort war, zeigt das Archiv.",
      { label: "Zum Archiv", href: "#archiv" }));
    var letzterTag = null;
    spiele.forEach(function (sp) {
      var beginn = new Date(sp.beginn), tagKey = beginn.toDateString();
      if (tagKey !== letzterTag) {
        letzterTag = tagKey; var t = tagTitel(beginn);
        var h = document.createElement("div"); h.className = "tag" + (t[2] ? " heute" : "");
        var l1 = document.createElement("span"); l1.textContent = t[0]; var r1 = document.createElement("span"); r1.textContent = t[1];
        h.appendChild(l1); h.appendChild(r1); liste.appendChild(h);
      }
      liste.appendChild(planKarte(sp, beginn));
    });
    // Angemeldet: eigene Strecke und Hallen-Hinweise
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (stt) {
      if (!stt.eingerichtet || !stt.session) {
        var p = document.createElement("p"); p.className = "meta"; p.textContent = "Angemeldet siehst du hier deine Fahrzeit und die Hallen-Hinweise der Kollegen."; hw.appendChild(p); return;
      }
      window.Mitglieder.abfahrt(name).then(function (sk) {
        if (!sk || !sk.minuten) return;
        var h = document.createElement("div"); h.className = "hinweis gut"; h.appendChild(ikone("i-route"));
        var sp2 = document.createElement("span"); sp2.textContent = "Von zu Hause: " + kmDeutsch(sk.km) + " km, ca. " + mitPuffer(sk).minuten + " Min. (" + verkehrText() + ")."; h.appendChild(sp2); st.appendChild(h);
      });
      if (funktion("hallen")) window.Mitglieder.hallenHinweise(name, hw);
      // Bewertung (v66): auf der Hallenseite seit Fassung 344 der
      // Steckbrief (Pucks, Platz, Parken, neuester Hinweis); die eigene
      // Bewertung gibt man auf der Spielseite ab - dort weiss die App,
      // dass man wirklich dort war.
      if (funktion("hallen") && el("halle-bewertung")) window.Mitglieder.hallenSteckbrief(name, el("halle-bewertung"));
    }).catch(function () {});
    var offiziell = (daten.hallen_hinweise || {})[name] || [];
    if (offiziell.length) {
      var ob = document.createElement("div"); ob.style.marginBottom = "10px";
      offiziell.forEach(function (t) { var oh = document.createElement("div"); oh.className = "hinweis offiziell"; oh.style.marginTop = "6px"; oh.appendChild(ikone("i-pin")); var os = document.createElement("span"); var bd = document.createElement("span"); bd.className = "offiziell-badge"; bd.textContent = "Offiziell"; os.appendChild(bd); os.appendChild(document.createTextNode(t)); oh.appendChild(os); ob.appendChild(oh); });
      hw.parentNode.insertBefore(ob, hw);
    }
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------ Zusammen fahren
  // Je eigenem Spiel der naechsten 14 Tage: wer ist am selben Tag in derselben
  // Halle (Gespann und andere Spiele), wer bietet oder sucht eine Mitfahrt,
  // Anruf-Knoepfe, eigener Status. Dazu eine Karte mit Hallen und Zuhause.
  var mitfahrKarte = null, mitfahrEbene = null;
  // Die Fahrt mit Abholen auf der Karte: orange mit Zwischenhalt, grau
  // gestrichelt der direkte Weg - und darunter in einem Satz, was der
  // Umweg kostet und wann man los muss.
  function streckeZeigen(s, k, v, knopf) {
    if (!mitfahrKarte || !window.L) { toast("Die Karte lädt noch. Gleich noch einmal tippen.", ""); return; }
    if (knopf) { knopf.disabled = true; knopf.textContent = "rechnet …"; }
    window.Mitglieder.umwegRoute(s, k.slug, v.richtung).then(function (r) {
      if (knopf) { knopf.disabled = false; knopf.textContent = "Strecke"; }
      if (!r) { toast("Die Strecke ließ sich gerade nicht berechnen.", "warn"); return; }
      var L = window.L, m = mitfahrKarte;
      if (!m) return;   // die Seite ist inzwischen neu gezeichnet
      if (mitfahrEbene) mitfahrEbene.remove();
      mitfahrEbene = L.layerGroup().addTo(m);
      if (r.direkt.weg.length) L.polyline(r.direkt.weg, { color: "#6b7280", weight: 3, dashArray: "6 8", opacity: .85 }).addTo(mitfahrEbene);
      if (r.ueber.weg.length) L.polyline(r.ueber.weg, { color: "#d97706", weight: 5, opacity: .9 }).addTo(mitfahrEbene);
      var name = vorname(k.name);
      L.circleMarker(r.start, { radius: 7, color: "#fff", fillColor: "#1d5a99", fillOpacity: 1, weight: 3 }).addTo(mitfahrEbene)
        .bindTooltip(kartenText(v.richtung === "ich" ? "Du (Start)" : name + " (Start)"), { permanent: true, direction: "top" });
      L.circleMarker(r.halt, { radius: 7, color: "#fff", fillColor: "#d97706", fillOpacity: 1, weight: 3 }).addTo(mitfahrEbene)
        .bindTooltip(kartenText(v.richtung === "ich" ? "Abholen: " + name : "Du wirst abgeholt"), { permanent: true, direction: "top" });
      m.fitBounds(L.latLngBounds(r.ueber.weg.length ? r.ueber.weg : [r.start, r.halt, r.halle]), { padding: [28, 28] });
      var info = el("mitfahren-strecke");
      if (!info) { info = document.createElement("p"); info.id = "mitfahren-strecke"; info.className = "meta mitfahren-strecke"; el("mitfahren-karte").parentNode.insertBefore(info, el("mitfahren-karte").nextSibling); }
      function km(x) { return (x < 10 ? (Math.round(x * 10) / 10) : Math.round(x)).toString().replace(".", ","); }
      info.textContent = (v.richtung === "ich" ? "Du holst " + name + " ab" : name + " holt dich ab") + ": " + km(r.ueber.km) + " km, "
        + Math.round(r.ueber.min) + " Min. statt " + km(r.direkt.km) + " km, " + Math.round(r.direkt.min) + " Min. – "
        + window.Mitglieder.umwegText(r).replace(/\.?$/, ".") + (v.richtung === "ich" ? " " + window.Mitglieder.fahrZeiten(s, r) + "." : "")
        + " Orange: mit Abholen, grau gestrichelt: direkt.";
      el("mitfahren-karte").scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
  function zeigeMitfahren() {
    ansicht("mitfahren"); aktuell = null; window.scrollTo(0, 0);
    var liste = el("mitfahren-liste"); liste.innerHTML = "";
    var kd = el("mitfahren-karte"); kd.classList.add("versteckt");
    if (!profil || !profil.slug || !personMit(profil.slug)) { liste.appendChild(leerZustand("Erst deinen Namen wählen.", { label: "Namen wählen", fn: function () { zeigeAuswahl(false); location.hash = ""; } })); return; }
    if (!sitzungVorhanden()) { var a = document.createElement("a"); a.href = "#mitglieder"; a.className = "hinweis"; a.style.display = "flex"; a.style.textDecoration = "none"; a.style.color = "inherit"; a.appendChild(ikone("i-lock")); var t = document.createElement("span"); t.textContent = "Anmelden, um Mitfahrten zu sehen, anzubieten oder zu suchen ›"; a.appendChild(t); liste.appendChild(a); return; }
    var me = personMit(profil.slug), bis = Date.now() + 14 * 86400000;
    var meine = me.spiele.filter(function (s) { return !s.vergangen && new Date(s.beginn).getTime() <= bis; });
    if (!meine.length) { liste.appendChild(leerZustand("In den nächsten 14 Tagen kein eigenes Spiel.", { label: "Spielplan ansehen", href: "#plan" })); return; }
    liste.appendChild(skelettKarte(120));
    // Alle Spiele je Halle/Tag, an denen ich beteiligt bin: dort fahren Kollegen hin
    var gruppen = meine.map(function (s) {
      var tag = new Date(s.beginn).toDateString();
      var dort = (daten.spiele || []).filter(function (x) { return !x.vergangen && x.halle === s.halle && new Date(x.beginn).toDateString() === tag; });
      var leute = {};
      dort.forEach(function (x) { (x.besetzung || []).forEach(function (b) { if (b.slug && b.slug !== profil.slug) leute[b.slug] = { name: b.name, slug: b.slug, spiel: x, gespann: kennungVon(x) === kennungVon(s) }; }); });
      return { s: s, dort: dort, leute: Object.keys(leute).map(function (k) { return leute[k]; }) };
    });
    var alleSpiele = []; gruppen.forEach(function (g) { g.dort.forEach(function (x) { if (alleSpiele.indexOf(x) < 0) alleSpiele.push(x); }); });
    var lauf = liste._lauf = {};
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session) return null;
      return Promise.all([window.Mitglieder.mitfahrtenFuer(alleSpiele), window.Mitglieder.heimat()]);
    }).then(function (r) {
      if (liste._lauf !== lauf) return;
      liste.innerHTML = "";
      if (!r || !r[0]) { liste.appendChild(leerZustand("Mitfahrten gibt es nach der Freischaltung durch den Betreiber.", { label: "Wohnort schon mal teilen", href: "#einstellungen" })); return; }
      var mitfahrten = r[0], heim = r[1];
      // Frueher stand hier jeder, der an dem Tag in derselben Halle ein
      // Spiel hatte. Zwischen zwei Anstossen liegen aber meist Stunden -
      // zusammen fahren kann man mit dem eigenen Gespann. Wer von sich aus
      // eine Mitfahrt eingetragen hat, bleibt stehen: das ist keine
      // Zufallsnaehe, sondern eine Absicht, und sie waere sonst unsichtbar.
      gruppen.forEach(function (g) {
        var eingetragen = {};
        g.dort.forEach(function (x) { (mitfahrten[kennungVon(x)] || []).forEach(function (m) { eingetragen[m.slug] = 1; }); });
        g.leute = g.leute.filter(function (k) { return k.gespann || eingetragen[k.slug]; });
      });
      // Der Hinweis auf die Heimatadresse stand bisher in jeder Karte - einmal
      // oben reicht, sonst liest ihn niemand mehr.
      if (!heim) {
        var hw = document.createElement("a"); hw.className = "hinweis"; hw.href = "#einstellungen";
        hw.style.display = "flex"; hw.style.textDecoration = "none"; hw.style.color = "inherit";
        hw.appendChild(ikone("i-route"));
        var hwt = document.createElement("span");
        hwt.innerHTML = "<b>Heimatadresse eintragen</b>, dann siehst du, wer auf deinem Weg zur Halle liegt ›";
        hw.appendChild(hwt); liste.appendChild(hw);
      }
      // Kurze Bilanz oben: wie viele Spiele, Angebote und Treffer auf dem Weg
      var zahlAngebote = 0, zahlWeg = 0;
      gruppen.forEach(function (g) {
        var a = {}; g.dort.forEach(function (x) { (mitfahrten[kennungVon(x)] || []).forEach(function (m) { if (m.slug !== profil.slug) a[m.slug] = m; }); });
        zahlAngebote += Object.keys(a).length;
        var v = window.Mitglieder.vorschlaegeFuer(g.s, g.leute.map(function (k) { return k.slug; }));
        zahlWeg += Object.keys(v || {}).length;
      });
      var bilanz = document.createElement("p"); bilanz.className = "meta"; bilanz.style.margin = "0 0 10px";
      bilanz.textContent = gruppen.length + (gruppen.length === 1 ? " Spiel" : " Spiele") + " in 14 Tagen · "
        + zahlAngebote + (zahlAngebote === 1 ? " Eintrag von Kollegen" : " Einträge von Kollegen")
        + (zahlWeg ? " · " + zahlWeg + " auf deinem Weg" : "");
      liste.appendChild(bilanz);
      gruppen.forEach(function (g) {
        var s = g.s, d = new Date(s.beginn), box = document.createElement("div"); box.className = "karte fahrt";
        // Fassung 368: die Ueberschrift fuehrt zum Spiel, das Feld "Zur
        // Spielseite" am Ende jeder Karte ist weg
        var hh = document.createElement("h4"), hl = document.createElement("a"); hl.className = "falt-kopf fahrt-kopf";
        hl.href = "#spiel/" + encodeURIComponent(kennungVon(s)); hl.title = "Zum Spiel";
        var hlt = document.createElement("b"); hlt.textContent = amStueck((s.halle || "Halle unbekannt") + " · " + datumKurz(d) + " " + uhr(d));
        hl.appendChild(hlt); hh.appendChild(hl); box.appendChild(hh);
        var meta = document.createElement("p"); meta.className = "meta"; meta.style.margin = "0 0 4px";
        meta.textContent = (s.liga ? s.liga + ": " : "") + s.paarung + (g.dort.length > 1 ? " · " + g.dort.length + " Spiele an dem Tag dort" : "");
        box.appendChild(meta);
        // Alle Mitfahrten zu Spielen an diesem Tag in dieser Halle. Sie
        // stehen als Block aus mitglieder.js da - derselbe wie auf der
        // Spielseite, mit "Ich fahre mit" und dem eigenen Eintrag.
        var eintraege = [];
        g.dort.forEach(function (x) { (mitfahrten[kennungVon(x)] || []).forEach(function (m) { eintraege.push(m); }); });
        var mitEintrag = {}; eintraege.forEach(function (m) { mitEintrag[m.slug] = 1; });
        box.appendChild(window.Mitglieder.mitfahrtBlock(s, eintraege, { eigenes: true, nachher: zeigeMitfahren }));
        // Wer im Gespann steht, aber nichts eingetragen hat - mit Weg und
        // Kontakt, damit man fragen kann.
        var vorschlaege = window.Mitglieder.vorschlaegeFuer(s, g.leute.map(function (k) { return k.slug; }));
        var ohne = g.leute.filter(function (k) { return !mitEintrag[k.slug]; });
        // Eine eigene Zeile bekommt nur, zu wem es etwas zu sagen gibt: Ort,
        // Weg oder Telefonnummer. Die anderen stehen zusammen in einer.
        var nurName = ohne.filter(function (k) { var wo = window.Mitglieder.wohnortVon(k.slug); return !vorschlaege[k.slug] && !(wo && wo.ort) && !window.Mitglieder.telefonVon(k.slug); });
        ohne = ohne.filter(function (k) { return nurName.indexOf(k) < 0; });
        if (nurName.length) {
          var namen = nurName.map(function (k) { return (k.name.split(",")[1] || k.name).trim(); });
          var nz = document.createElement("p"); nz.className = "meta fahrt-ohne";
          nz.textContent = "Im Gespann, noch ohne Eintrag: " + (namen.length > 1 ? namen.slice(0, -1).join(", ") + " und " + namen[namen.length - 1] : namen[0]);
          box.appendChild(nz);
        }
        if (ohne.length) {
          var ot = document.createElement("p"); ot.className = "mf-titel"; ot.textContent = "Noch ohne Eintrag";
          box.appendChild(ot);
        }
        ohne.sort(function (a, b) { return ((vorschlaege[b.slug] ? 2 : 0) + (b.gespann ? 1 : 0)) - ((vorschlaege[a.slug] ? 2 : 0) + (a.gespann ? 1 : 0)) || a.name.localeCompare(b.name, "de"); }).forEach(function (k) {
          var z = document.createElement("div"); z.className = "wer";
          var links = document.createElement("span"); var b = document.createElement("b"); b.textContent = k.name; links.appendChild(b);
          var sm = document.createElement("small"); var kd2 = new Date(k.spiel.beginn), v = vorschlaege[k.slug], wo = window.Mitglieder.wohnortVon(k.slug);
          var vorne = (k.gespann ? "im Gespann" : "dort um " + uhr(kd2) + " Uhr") + (wo && wo.ort ? " · aus " + wo.ort : "")
            + (v ? (v.richtung === "ich" ? " · liegt auf deinem Weg" : " · du liegst auf dem Weg") : "");
          sm.textContent = vorne + (v ? ", " + window.Mitglieder.umwegText(v) + " (geschätzt)" : "");
          if (v) (function (sm, vorne, k, v) {
            window.Mitglieder.umwegRoute(s, k.slug, v.richtung).then(function (r) {
              if (r && sm.isConnected) sm.textContent = vorne + ", " + window.Mitglieder.umwegText(r);
            });
          })(sm, vorne, k, v);
          links.appendChild(sm); z.appendChild(links);
          var rechts = document.createElement("span"); rechts.className = "knoepfe";
          if (v) {
            var vb = document.createElement("span"); vb.className = "status"; vb.textContent = "auf dem Weg"; rechts.appendChild(vb);
            var sk = document.createElement("button"); sk.type = "button"; sk.className = "anfrage zweit"; sk.textContent = "Strecke";
            (function (sk, k, v) { sk.addEventListener("click", function () { streckeZeigen(s, k, v, sk); }); })(sk, k, v);
            rechts.appendChild(sk);
          }
          var nr = window.Mitglieder.telefonVon(k.slug);
          if (nr) { var a2 = document.createElement("a"); a2.className = "anfrage"; a2.href = nr.wa + "?text=" + encodeURIComponent("Hallo " + (k.name.split(",")[1] || "").trim() + ", fahren wir am " + datumKurz(d) + " zusammen nach " + (s.halle || "zur Halle") + "?"); a2.target = "_blank"; a2.rel = "noopener"; a2.textContent = "Fragen"; rechts.appendChild(a2); }
          z.appendChild(rechts); box.appendChild(z);
        });
        liste.appendChild(box);
      });
      // Karte: Hallen der naechsten Spiele, Zuhause
      var punkte = meine.filter(function (s) { return daten.hallen && daten.hallen[s.halle]; });
      if (!punkte.length && !heim) return;
      kd.classList.remove("versteckt");
      ladeLeaflet().then(function (L) {
        if (mitfahrKarte) { mitfahrKarte.remove(); mitfahrKarte = null; }
        mitfahrEbene = null;
        kd.innerHTML = "";
        var m = L.map(kd, { scrollWheelZoom: false }); mitfahrKarte = m;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(m);
        var akzent = "#1d5a99", alle = [];
        var jeHalle = {}; punkte.forEach(function (s) { (jeHalle[s.halle] = jeHalle[s.halle] || []).push(s); });
        Object.keys(jeHalle).forEach(function (name) {
          var k = daten.hallen[name]; alle.push([k[0], k[1]]);
          var c = L.circleMarker([k[0], k[1]], { radius: 9, color: akzent, fillColor: akzent, fillOpacity: .9, weight: 2 }).addTo(m);
          var inhalt = document.createElement("div"); var b = document.createElement("b"); b.textContent = name; inhalt.appendChild(b);
          jeHalle[name].forEach(function (s) { var p = document.createElement("div"); var d = new Date(s.beginn); p.textContent = datumKurz(d) + " " + uhr(d) + " · " + s.paarung; inhalt.appendChild(p); });
          if (heim) { var km = Math.round(kmZwischen(k, [heim.lat, heim.lon])); var q = document.createElement("div"); q.className = "meta"; q.textContent = "~" + km + " km von zu Hause"; inhalt.appendChild(q); L.polyline([[heim.lat, heim.lon], [k[0], k[1]]], { color: akzent, weight: 2, dashArray: "4 6", opacity: .6 }).addTo(m); }
          c.bindPopup(inhalt);
        });
        if (heim) { L.circleMarker([heim.lat, heim.lon], { radius: 8, color: "#fff", fillColor: "#d97706", fillOpacity: 1, weight: 3 }).addTo(m).bindPopup("Zuhause"); alle.push([heim.lat, heim.lon]); }
        // Geteilte Wohnorte der Kollegen an diesen Tagen (grob, ~1 km)
        var gezeigt = {};
        gruppen.forEach(function (g) { g.leute.forEach(function (k) {
          var w = window.Mitglieder.wohnortVon(k.slug); if (!w || gezeigt[k.slug]) return; gezeigt[k.slug] = 1;
          L.circleMarker([w.lat, w.lon], { radius: 6, color: "#fff", fillColor: "#6b7280", fillOpacity: .9, weight: 2 }).addTo(m).bindPopup(kartenText(k.name + (w.ort ? " · " + w.ort : ""), "Wohnort geteilt, auf ~1 km gerundet"));
          alle.push([w.lat, w.lon]);
        }); });
        function einpassen2() {
          if (mitfahrKarte !== m) return;   // neu gezeichnet: diese Karte ist weg
          m.invalidateSize();
          var kern = kernPunkte(alle);
          if (kern.length > 1) m.fitBounds(kern, { padding: [24, 24], maxZoom: 11 }); else if (alle.length) m.setView(alle[0], 10);
        }
        einpassen2();
        setTimeout(einpassen2, 250);
      }).catch(function () { kd.classList.add("versteckt"); });
    }).catch(function () { if (liste._lauf === lauf) { liste.innerHTML = ""; liste.appendChild(leerZustand("Mitfahrten konnten nicht geladen werden.")); } });
  }

  // ------------------------------------------------------------- Archiv
  // Alle Spiele einer Person ueber alle Saisons: aktuelles Datenfenster,
  // archiv.json (laufende Saison), eingefrorene Saison-Dateien, Datenbank.
  // Admins koennen alle Spiele aller Kollegen sehen.
  var archivStand = { spiele: [], modus: "", lauf: null, geladen: false };
  function archivSaisonAus(beginn) { var d = new Date(beginn), j = d.getFullYear(); return d.getMonth() >= 6 ? j + "/" + String(j + 1).slice(2) : (j - 1) + "/" + String(j).slice(2); }

  // Fassung 339: die "laufende" Saison eines Schiedsrichters. Ab 1. Juli
  // ist daten.saison schon die neue, mit 0 Spielen - Kachel, Saisonziel
  // und Rueckblick erzaehlten dann von nichts, gerade wenn man
  // zurueckschauen will. Bis Ende Oktober gilt deshalb die Vorsaison, solange
  // in der neuen weder ein Spiel war noch eines geplant ist.
  function laufendeSaison(jetzt, datumSaison, spiele, jeSaison) {
    if (!datumSaison) return datumSaison;
    var m = jetzt.getMonth();
    if (m < 6 || m > 9) return datumSaison;
    if ((spiele || []).some(function (s) { return archivSaisonAus(s.beginn) === datumSaison; })) return datumSaison;
    var n = 0, beste = null;
    (jeSaison || []).forEach(function (z) {
      if (z[0] === datumSaison) n = z[1];
      else if (z[1] && z[0] < datumSaison && (!beste || z[0] > beste)) beste = z[0];
    });
    return n || !beste ? datumSaison : beste;
  }
  // Spiele einer Saison: fuer daten.saison zaehlt die Pipeline selbst
  // (s.saison), fuer jede andere steht die Zahl in je_saison.
  function saisonZahl(s, saison) {
    if (!s) return 0;
    if (!saison || saison === daten.saison) return s.saison || 0;
    var n = 0;
    (s.je_saison || []).forEach(function (z) { if (z[0] === saison) n = z[1]; });
    return n;
  }
  // Rollen, Ligen, Hallen, Gespann und Monate einer einzelnen Saison. Seit
  // Fassung 365 zaehlen s.rollen, s.hallen und s.ligen ueber alle Saisons
  // (sonst waeren am 1. Juli die Abzeichen weg); fuer den Rueckblick stehen
  // die einzelnen daneben. Kommt die Datei noch vom Lauf davor, gelten die
  // alten Felder - da waren sie die der laufenden Saison.
  function saisonDetail(s, saison) {
    s = s || {};
    var d = (s.saisons || {})[saison || (daten && daten.saison)] || { rollen: s.rollen, ligen: s.ligen, hallen: s.hallen,
      partner: s.partner, anzahl: s.anzahl, monate: s.monate_saison || s.monate };
    return { rollen: d.rollen || {}, ligen: d.ligen || [], hallen: d.hallen || [], partner: d.partner || [], anzahl: d.anzahl || {}, monate: d.monate || [] };
  }
  // Vergleichen laesst sich nur mit einer Saison, die im Archiv steht. Es
  // beginnt mit 2026/27: die Null der Saison davor heisst dort "wissen wir
  // nicht", und bis Fassung 363 las jeder "mehr als Vorsaison".
  function vorsaisonBisHeute(s, saison) {
    return ((s && s.je_saison) || []).some(function (z) { return z[1] && z[0] < saison; }) ? s.vorsaison_bis_heute : null;
  }
  // Je Schluessel (Liga, Altersklasse) die Zeile der neuesten Saison bis
  // zur gegebenen - Spielzeiten und Einsatzklassen tragen seit v75 eine
  // Saison. Zeilen ohne Saison (vor v75) gelten immer, aber nur, wenn es
  // keine mit Saison gibt. Was erst fuer eine spaetere Saison eingetragen
  // ist, steht noch nicht da.
  function saisonAuswahl(zeilen, schluessel, saison) {
    var beste = {};
    (zeilen || []).forEach(function (z) {
      var s = z.saison || "";
      if (saison && s && s > saison) return;
      var k = z[schluessel], b = beste[k];
      if (!b || (b.saison || "") < s) beste[k] = z;
    });
    return (zeilen || []).filter(function (z) { return beste[z[schluessel]] === z; });
  }
  // Vier Quellen, ein Spiel: Datenfenster, archiv.json, eingefrorene
  // Saisondateien und die Datenbank. Wer dasselbe Spiel unter zwei
  // Schluesseln einliefert, bekommt zwei Zeilen - das ist hier dreimal
  // passiert (Fassungen 189, 191, 200). Deshalb steht das
  // Zusammenfuehren ausserhalb von zeigeArchiv(): dort drinnen haengt
  // es an vier fetch-Ketten und laesst sich nicht pruefen.
  function archivMerge(karte, e) {
    var k = e.kennung; if (!k) return;
    var alt = karte[k] || {};
    karte[k] = { kennung: k, beginn: e.beginn, liga: e.liga || alt.liga || "", paarung: e.paarung || alt.paarung || "", halle: e.halle || alt.halle || "", system: e.system || alt.system || 0,
                 besetzung: (e.besetzung && e.besetzung.length ? e.besetzung : alt.besetzung) || [], saison: e.saison || alt.saison || archivSaisonAus(e.beginn), manuell: e.manuell || alt.manuell || false };
  }
  // Ein verlegtes Spiel bekommt eine neue Kennung - sie haengt am
  // Anstoss. Paart der Workflow alt und neu nicht eindeutig, stehen
  // beide in den Quellen; im Archiv vom 23.09. neunmal: dieselbe
  // Begegnung am selben Tag, etwa 19:30 und 20:00. Gleiche Begegnung am
  // selben Kalendertag ist EIN Spiel. An verschiedenen Tagen nicht - im
  // Nachwuchs spielt man Samstag und Sonntag gegen denselben Gegner.
  //
  // vorzug(s) liefert { fest, rang }: der hoechste rang bleibt, und was
  // fest ist, bleibt immer (schon abgerechnet - so etwas versteckt man
  // nicht). Selbst eingetragene Spiele werden nie zusammengelegt.
  //
  // Steht hier und nicht in mitglieder.js, weil das Archiv auch ohne
  // Anmeldung laeuft. Die Abrechnung bekommt dieselbe Funktion ueber den
  // Kontext - zwei Abschriften derselben Regel laufen auseinander.
  function doppelteAuflosen(liste, vorzug) {
    function schluessel(s) {
      if (!s || s.privat || !s.paarung || !s.beginn) return null;
      var d = new Date(s.beginn);
      if (isNaN(d.getTime())) return null;
      return String(s.paarung).toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim()
        + "|" + d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
    }
    function vergleiche(a, b) {
      for (var i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] === b[i]) continue;
        return a[i] > b[i] ? -1 : 1;
      }
      return 0;
    }
    var gruppen = {}, raus = [];
    (liste || []).forEach(function (s) {
      var k = schluessel(s);
      if (!k) { raus.push(s); return; }
      (gruppen[k] = gruppen[k] || []).push(s);
    });
    Object.keys(gruppen).forEach(function (k) {
      var g = gruppen[k];
      if (g.length === 1) { raus.push(g[0]); return; }
      var bew = g.map(function (s) { return { s: s, v: vorzug(s) || { rang: [] } }; });
      bew.sort(function (a, b) { return vergleiche(a.v.rang || [], b.v.rang || []); });
      bew.forEach(function (x, i) { if (i === 0 || x.v.fest) raus.push(x.s); });
    });
    return raus;
  }

  function archivKorrigieren(karte, slug, alle) {
    Object.keys(karte).forEach(function (k) {
      // Die Marke steht an der Kennung, nicht an der Archivzeile - das
      // Archiv kommt aus Dateien, die davon nichts wissen.
      if (istAusgeblendet(k)) { delete karte[k]; return; }
      // Im Archiv steht, was gespielt wurde. Ein abgesagtes Spiel nicht.
      if (istAbgesagt(k)) { delete karte[k]; return; }
      var neu = gespannKorrektur(k);
      if (neu) { karte[k].besetzung = neu; karte[k].system = neu.length; }
      if (!alle && gespannGehoert(k, slug) === false) delete karte[k];
    });
    // Verlegte Doppelte: was im aktuellen Datenfenster steht, ist der
    // neuere Stand; sonst die Fassung mit Halle und vollerem Gespann.
    var aktuell = {};
    ((daten && daten.spiele) || []).forEach(function (s) { aktuell[kennungVon(s)] = 1; });
    var bleibt = doppelteAuflosen(Object.keys(karte).map(function (k) { return karte[k]; }), function (s) {
      return { fest: false, rang: [aktuell[s.kennung] ? 1 : 0, s.halle ? 1 : 0, (s.besetzung || []).length, s.beginn || ""] };
    });
    var behalten = {};
    bleibt.forEach(function (s) { behalten[s.kennung] = 1; });
    Object.keys(karte).forEach(function (k) { if (!behalten[k]) delete karte[k]; });
  }
  // Alle Spiele einer Person (oder aller) aus jeder Quelle, jedes einmal,
  // neueste zuerst. Bis Fassung 356 stand das in zeigeArchiv(); das
  // Stempelheft braucht dieselbe Liste, nicht eine zweite Fassung davon.
  function archivSpiele(slug, alle) {
    var karte = {};
    function merge(e) { archivMerge(karte, e); }
    // 1) Datenfenster
    (daten.spiele || []).forEach(function (s) {
      if (!alle && !(s.besetzung || []).some(function (b) { return b.slug === slug; })) return;
      merge({ kennung: kennungVon(s), beginn: s.beginn, liga: s.liga, paarung: s.paarung, halle: s.halle, system: s.system, besetzung: (s.besetzung || []).map(function (b) { return { name: b.name, slug: b.slug, rolle: b.rolle }; }), manuell: s.manuell });
    });
    var laeufe = [];
    // 2) archiv.json (laufende Saison je Person)
    laeufe.push((archivDaten ? Promise.resolve(archivDaten) : hole("archiv.json", markeAus(letzterLauf, "archiv.json"))).then(function (a) {
      archivDaten = a; var pers = a.personen || {};
      Object.keys(pers).forEach(function (ps) {
        if (!alle && ps !== slug) return;
        pers[ps].forEach(function (e) {
          // kennungVon() und nicht die Formel abgeschrieben: bei einem
          // verlegten Spiel haelt die Registratur die alte Kennung fest,
          // waehrend beginn schon die neue Zeit traegt. Ohne das zaehlt
          // dasselbe Spiel hier zweimal - einmal unter der Kennung aus
          // daten.json, einmal unter der neuen Zeit. Zwei Kopien
          // derselben Regel laufen auseinander; das ist der Weg, auf dem
          // dieser Fehler dreimal zurueckkam.
          var k = kennungVon(e), vorhanden = karte[k];
          var bes = (vorhanden && vorhanden.besetzung) ? vorhanden.besetzung.slice() : [];
          var p = personMit(ps); if (!bes.some(function (b) { return b.slug === ps; })) bes.push({ name: p ? p.name : ps, slug: ps, rolle: e.rolle });
          merge({ kennung: k, beginn: e.beginn, liga: e.liga, paarung: e.paarung, halle: e.halle, system: e.system, besetzung: bes, saison: e.saison });
        });
      });
      // 3) eingefrorene Saisons
      var dateien = a.dateien || {};
      return Promise.all(Object.keys(dateien).map(function (sn) {
        return hole(dateien[sn], markeAus(letzterLauf, dateien[sn])).then(function (d) {
          (d.spiele || []).forEach(function (z) {
            var bes = (z[4] || []).map(function (b) { return { name: b[0], slug: b[1], rolle: b[2] }; });
            if (!alle && !bes.some(function (b) { return b.slug === slug; })) return;
            merge({ kennung: saisonKennung(z), beginn: z[0], liga: z[1], paarung: z[2], halle: z[3], system: bes.length, besetzung: bes, saison: sn });
          });
        }).catch(function () {});
      }));
    }).catch(function () {}));
    // 4) Datenbank (angemeldet)
    if (sitzungVorhanden()) laeufe.push(ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.archivAusDb(alle) : null; })
      .then(function (zeilen) { (zeilen || []).forEach(function (z) { merge({ kennung: z.kennung, beginn: z.beginn, liga: z.liga, paarung: z.paarung, halle: z.halle, system: z.system, besetzung: z.besetzung || [], saison: z.saison, manuell: z.manuell }); }); }).catch(function () {}));
    return Promise.all(laeufe).then(function () {
      archivKorrigieren(karte, slug, alle);
      return Object.keys(karte).map(function (k) { return karte[k]; }).sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; });
    });
  }
  // ------------------------------------------------ Spielbericht (1.20)
  // Endstand und Bericht vom EHV, Tabelle spiel_berichte (v90). Was noch in
  // Beta ist, liest ausser dem Betreiber niemand (funktion_an()).
  var berichteStand = null, berichteLauf = null;
  function berichteLaden() {
    if (berichteLauf) return berichteLauf;
    berichteLauf = alleZeilen("spiel_berichte?select=kennung,tore_heim,tore_gast,zusatz&kennung=not.is.null&tore_heim=not.is.null&order=id").then(function (r) {
      // Seit 1.22 stehen dort auch kommende Spiele, noch ohne Endstand
      var je = {}; (r || []).forEach(function (z) { if (z.kennung && z.tore_heim != null) je[z.kennung] = z; });
      berichteStand = je; return je;
    }).catch(function () { berichteLauf = null; return {}; });
    return berichteLauf;
  }
  // Rechnen ohne DOM - im Spielplantest
  // Ein fester Tag, nicht "diese Saison": sonst hiesse es im naechsten
  // Herbst auch von dieser, die App haette damals noch keine geholt
  var BERICHTE_AB = "2026-07-01";
  function berichtFehltText(s) {
    if (new Date(s.beginn) < new Date(BERICHTE_AB)) return "Spielberichte holt die App erst seit der Saison 2026/27. Für frühere Spiele steht der Bericht beim Verband.";
    // Ob ein Spiel zum EHV oder DEB gehoert, sieht man am Ligennamen von
    // esrw.de nicht sicher - also beides nennen statt raten
    return "Zu diesem Spiel hat die App noch keinen Bericht gefunden. Berichte gibt es bisher nur für Spiele des EHV, nicht des DEB; sie kommen mit dem Abruf, der viermal am Tag läuft.";
  }
  function berichtHolen(kennung) {
    return supabaseRest("spiel_berichte?select=*&kennung=eq." + encodeURIComponent(kennung)).then(function (r) {
      return (r || []).filter(function (z) { return z.kennung === kennung; })[0] || null;
    }).catch(function () { return null; });
  }
  // Rechnen ohne DOM - im Spielplantest. Wer gewonnen hat, auch nach
  // Verlaengerung oder Penaltyschiessen; Gleichstand (Turnier) hat keinen
  function siegerSeite(z) {
    if (z.tore_heim == null || z.tore_gast == null || z.tore_heim === z.tore_gast) return "";
    return z.tore_heim > z.tore_gast ? "heim" : "gast";
  }
  // Rechnen ohne DOM - im Spielplantest
  function endstandText(z) {
    return z.tore_heim + ":" + z.tore_gast + (z.zusatz === "OT" ? " n. V." : z.zusatz === "SO" ? " n. P." : "");
  }
  // "JÄÄSKELAINEN P. (88)" -> "Jääskelainen P. (88)"
  function berichtName(t) {
    return String(t || "").replace(/[A-ZÄÖÜ][A-ZÄÖÜß'-]+/g, function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); });
  }
  // "NEV_U15w" -> "NEV"
  function berichtKurz(t) { return String(t || "").replace(/_.*$/, ""); }
  function drittelName(n) { return /^\d$/.test(n) ? n + "." : n === "OT" ? "V" : n === "SO" ? "P" : n; }
  // Die amtliche Liste aus dem EGREP-Handbuch des Verbands (v24.04), vom
  // Betreiber geschickt: Code im Spielbericht, Name, und wonach man sonst
  // noch sucht (nur fuer die Suche, steht nirgends)
  var STRAF_LISTE = [
    ["DIS-N", "Absichtliches Torverschieben"], ["ADJ-E", "Anpassung der Ausrüstung"], ["ALTRC", "Auseinandersetzung"],
    ["BOARD", "Bandencheck", "Check gegen die Bande"], ["BENCH", "Bankstrafe", "Kleine Bankstrafe"], ["INTRF", "Behinderung"],
    ["TRIP", "Beinstellen"], ["BITING", "Beißen"], ["MOL", "Belästigung Offizieller"], ["ABUSE", "Beleidigung von Spiel-Offiziellen"],
    ["ATTUDE", "Beschwerde von Kapitän oder A-Kapitän"], ["P-FRE", "Blockieren des Pucks"], ["BD-CK", "Bodycheck (nur Damen)"],
    ["CLIP", "Check gegen das Knie"], ["CHE-H", "Check gegen den Kopf und Nacken"], ["KNEE", "Check mit dem Knie", "Kniecheck"],
    ["CHE-B", "Check von hinten"], ["MISC", "Disziplinarstrafe", "10 Minuten"], ["ELBOW", "Ellenbogencheck", "Ellbogencheck"],
    ["EXC-RP", "Exzessiv hartes Spiel"], ["EX-RP", "Exzessive Härte"], ["FAL-P", "Fallen auf den Puck"],
    ["FISTI", "Faustschläge", "Faustkampf Schlägerei"], ["F-OFF", "Fehlerhaftes Anspiel", "Bully"],
    ["DAN-E", "Gefährliche Ausrüstung"], ["GR-MI", "Grobes Fehlverhalten"], ["HOOK", "Haken"], ["HOLD", "Halten"],
    ["HO-MA", "Halten der Maske"], ["P-HOL", "Halten des Pucks"], ["HO-ST", "Halten des Stocks"], ["HAND-P", "Handpass"],
    ["HI-ST", "Hoher Stock"], ["IL-EG", "Illegale Ausrüstung"], ["IL-ST", "Illegaler Schläger", "Unerlaubter Stock Schlägermaß"],
    ["FIGHT", "Kämpfen", "Faustkampf Schlägerei"], ["H-BUT", "Kopfstoß"], ["CRITIC", "Kritik am Entscheid", "Reklamieren Meckern"],
    ["MATCH", "Matchstrafe", "MS"], ["OBS-L", "Obszöne Sprache"], ["PEN-S", "Penaltyschuss", "Strafschuss"],
    ["P-OUT", "Puck unspielbar außerhalb des Spielfelds"], ["DIVE", "Schwalbe", "Diving Embellishment"], ["OTHER", "Sonstiges"],
    ["GA-MI", "Spieldauer-Disziplinarstrafe", "Spieldauer SPD"], ["L-BCH", "Spielerbank verlassen"],
    ["DELAY", "Spielverzögerung", "Puck über die Bande Torverschieben"], ["STA-L", "Startaufstellung"],
    ["CROSS", "Stockcheck", "Crosscheck Cross-Check"], ["BUT-E", "Stockendenstich", "Stockendenstoß"], ["SLASH", "Stockschlag"],
    ["SPEAR", "Stockstich"], ["TEAM", "Strafe gegen die Mannschaft"], ["T-BCH", "Teamoffizieller verlässt die Spielerbank"],
    ["GK-PEN", "Torhüterstrafe"], ["KICK", "Treten"], ["ROUGH", "Übertriebene Härte", "Unnötige Härte"],
    ["EQ-INF", "Unerlaubte Ausrüstung", "Unkorrekte Ausrüstung"], ["ILL-H", "Unerlaubter Körperangriff (Frauen)"],
    ["CHARG", "Unerlaubter Körperangriff"], ["CH-PL", "Unkorrekter Spielerwechsel", "Wechselfehler"],
    ["UN-SP", "Unsportliches Verhalten", "Unsportlichkeit"], ["UNSP-O", "Vergehen Offizieller"],
    ["BLOOD", "Verhinderung von Infektionen (Blut)"], ["TAUNTING", "Verhöhnen"], ["L-PLB", "Verlassen der Spielerbank"],
    ["L-PEB", "Verlassen der Strafbank"], ["AD-EQ", "Vermessung der Ausrüstung"], ["LA-HI", "Verspäteter Check"],
    ["ATT-K", "Versuch zu treten"], ["ATT-I", "Versuch zu verletzen"], ["INT-S", "Vorfall mit Zuschauern"],
    ["TOO-M", "Zu viele Spieler auf dem Eis", "Wechselfehler Zu viele Spieler"], ["SLEW-F", "Wegziehen der Füße", "Slew-Footing"],
    ["REFUS", "Weigerung, das Spiel zu beginnen"], ["REFUSE", "Weigerung, das Spiel zu beginnen"], ["THR-P", "Werfen des Pucks"],
    ["THR-ST", "Werfen des Stocks oder anderer Gegenstände", "Stock werfen"], ["THR-S", "Werfen des Stocks", "Stock werfen"],
    ["BR-ST", "Zerbrochener Schläger"], ["2ND5", "Zweite große Strafe in einem Spiel"]
  ];
  function strafSchluessel(code) { return String(code || "").toUpperCase().replace(/[^A-Z]/g, ""); }
  // Andere Schreibweisen derselben Vergehen
  var STRAF_NAMEN = {
    HOLDS: "Halten des Stocks", INTERF: "Behinderung", HIGHST: "Hoher Stock", CHARGE: "Unerlaubter Körperangriff",
    CHECKH: "Check gegen den Kopf und Nacken", HEAD: "Check gegen den Kopf und Nacken", CHECKB: "Check von hinten",
    TOOMANY: "Zu viele Spieler auf dem Eis", TOOP: "Zu viele Spieler auf dem Eis", BUTTE: "Stockendenstich",
    THROW: "Werfen des Stocks", MISCON: "Disziplinarstrafe", GAMEM: "Spieldauer-Disziplinarstrafe", GM: "Spieldauer-Disziplinarstrafe",
    ILLEG: "Illegale Ausrüstung", ILLEQ: "Illegale Ausrüstung", ILLST: "Illegaler Schläger", DANG: "Gefährliche Ausrüstung",
    CLIPP: "Check gegen das Knie", EMBEL: "Schwalbe", GKINT: "Behinderung des Torhüters", INSTIG: "Anstiften" };
  STRAF_LISTE.forEach(function (z) { STRAF_NAMEN[strafSchluessel(z[0])] = z[1]; });
  // Vergehen nachschlagen (1.54): jedes Wort muss vorkommen, im Namen, im
  // Code oder in den Suchwoertern. Treffer am Namensanfang zuerst
  function strafSuche(frage) {
    var q = ohneZeichen(frage), w = q ? q.split(" ") : [], code = strafSchluessel(frage);
    function anfang(z) { return q && ohneZeichen(z[1]).indexOf(q) === 0 ? 0 : 1; }
    return STRAF_LISTE.filter(function (z) {
      if (code && strafSchluessel(z[0]) === code) return true;
      var text = ohneZeichen(z[0] + " " + z[1] + " " + (z[2] || ""));
      return w.every(function (x) { return text.indexOf(x) >= 0; });
    }).sort(function (x, y) { return anfang(x) - anfang(y) || x[1].localeCompare(y[1], "de"); })
      .map(function (z) { return { code: z[0], name: z[1], regel: strafRegel(z[0]) }; });
  }
  function strafName(code) { return STRAF_NAMEN[strafSchluessel(code)] || String(code || ""); }
  // ---- Regelbuch (1.22)
  // Nur verlinkt: das Regelbuch steht unter "Alle Rechte vorbehalten",
  // also kein Text daraus in der App, nur Nummer und Titel der Regel. Die
  // Seiten sind die der PDF (Deckblatt = 1), nicht die gedruckten Zahlen.
  // Kommt ein neues Regelbuch, aendern sich Adresse, Nummern und Seiten.
  var REGELBUCH = { url: "https://static.fisg.it/wp-content/uploads/2026/08/31152031/IIHF-Rulebook-2026_2027-GER.pdf",
    titel: "IIHF Offiziellen Regelbuch 2026/27 (deutsch, Version 1.2)" };
  var STRAF_REGELN = {
    HOLD: [54, "Halten", 98], HOLDS: [54, "Halten", 98], HOOK: [55, "Haken", 98], TRIP: [57, "Beinstellen", 102],
    SLASH: [61, "Stockschlag", 107], ROUGH: [51, "Übertriebene Härte", 93], CROSS: [59, "Check mit dem Stock", 105],
    CRITIC: [39, "Beschimpfung von Offiziellen", 77], ABUSE: [39, "Beschimpfung von Offiziellen", 77],
    INTRF: [56, "Behinderung", 99], INTERF: [56, "Behinderung", 99], ELBOW: [45, "Ellbogencheck", 86],
    HIST: [60, "Hoher Stock", 106], HIGHST: [60, "Hoher Stock", 106], BOARD: [41, "Bandencheck", 83],
    CHARG: [42, "Unerlaubter Körperangriff", 83], CHARGE: [42, "Unerlaubter Körperangriff", 83],
    CHECKH: [48, "Check gegen Kopf und Nacken", 91], HEAD: [48, "Check gegen Kopf und Nacken", 91], CHECKB: [43, "Check von hinten", 84],
    DELAY: [63, "Spielverzögerung", 110], TOOMANY: [74, "Zu viele Spieler auf dem Eis", 124], TOOM: [74, "Zu viele Spieler auf dem Eis", 124],
    UNSPO: [75, "Unsportliches Verhalten", 125], UNSP: [75, "Unsportliches Verhalten", 125], KNEE: [50, "Check mit dem Knie", 93],
    CLIP: [44, "Check gegen das Knie", 85], FIGHT: [46, "Faustkampf", 86], SPEAR: [62, "Stockstich", 107],
    BUTTE: [58, "Stockendenstoß", 105], KICK: [49, "Treten", 92], DIVE: [64, "Schwalbe", 113], THROW: [53, "Werfen von Ausrüstung", 94],
    MISC: [22, "Disziplinarstrafen", 50], MISCON: [22, "Disziplinarstrafen", 50], GAMEM: [23, "Spieldauer-Disziplinarstrafen", 51],
    GM: [23, "Spieldauer-Disziplinarstrafen", 51], BENCH: [17, "Kleine Bankstrafen", 46], ILLEG: [12, "Unkorrekte Ausrüstung", 41],
    GAMI: [23, "Spieldauer-Disziplinarstrafen", 51], CHEH: [48, "Check gegen Kopf und Nacken", 91], CHEB: [43, "Check von hinten", 84],
    FISTI: [46, "Faustkampf", 86], HOST: [54, "Halten", 98], EQINF: [12, "Unkorrekte Ausrüstung", 41], ILLEQ: [12, "Unkorrekte Ausrüstung", 41],
    THRS: [53, "Werfen von Ausrüstung", 94], THRST: [53, "Werfen von Ausrüstung", 94], CLIPP: [44, "Check gegen das Knie", 85],
    ILEG: [12, "Unkorrekte Ausrüstung", 41], BUTE: [58, "Stockendenstoß", 105], ATTK: [49, "Treten", 92],
    EMBEL: [64, "Schwalbe", 113], TOOP: [74, "Zu viele Spieler auf dem Eis", 124] };
  function strafRegel(code) {
    var r = STRAF_REGELN[strafSchluessel(code)];
    return r ? { nr: r[0], titel: r[1], url: REGELBUCH.url + "#page=" + r[2] } : null;
  }
  // ---- Viele Saisons (1.50)
  // Geladen wird je Saison: mit jedem Jahr kaemen sonst einige MB dazu.
  // Rechnen ohne DOM - im Spielplantest
  function saisonFilter(saison) {
    if (!saison) return "";
    var j = +saison.slice(0, 4);
    return "&beginn=gte." + encodeURIComponent(new Date(j, 6, 1).toISOString()) + "&beginn=lt." + encodeURIComponent(new Date(j + 1, 6, 1).toISOString());
  }
  // Alle Saisons von der ersten bis zur letzten Zeile, neueste zuerst
  function saisonReihe(beginne) {
    var s = (beginne || []).filter(Boolean).map(archivSaisonAus).sort(), raus = [];
    if (!s.length) return raus;
    for (var j = +s[s.length - 1].slice(0, 4); j >= +s[0].slice(0, 4); j--) raus.push(j + "/" + String(j + 1).slice(2));
    return raus;
  }
  function inSaison(zeilen, saison) {
    return (zeilen || []).filter(function (z) { return !saison || archivSaisonAus(z.beginn) === saison; });
  }
  // was: zusaetzliche Bedingung, etwa "&bericht=not.is.null"
  function saisonsLaden(was) {
    function rand(richtung) { return supabaseRest("spiel_berichte?select=beginn" + was + "&order=beginn." + richtung + ",id&limit=1"); }
    return Promise.all([rand("asc"), rand("desc")]).then(function (r) {
      if (!r[0] || !r[1]) throw new Error("keine Antwort");
      return saisonReihe(r[0].concat(r[1]).map(function (z) { return z.beginn; }));
    });
  }
  // Eine Reihe Knoepfe, einer ist gewaehlt. eintraege: [[Wert, Text], ...]
  function wahlReihe(titel, eintraege, gewaehlt, fn) {
    var r = document.createElement("div"); r.className = "wahl-reihe"; r.setAttribute("role", "group"); r.setAttribute("aria-label", titel);
    eintraege.forEach(function (e) {
      var b = document.createElement("button"); b.type = "button"; b.className = "chip" + (e[0] === gewaehlt ? " aktiv" : ""); b.textContent = e[1];
      b.setAttribute("aria-pressed", e[0] === gewaehlt ? "true" : "false");
      b.addEventListener("click", function () { if (e[0] !== gewaehlt) fn(e[0]); });
      r.appendChild(b);
    });
    return r;
  }
  // Im Juli und August ist die neue Saison hoechstens ein Testspiel alt:
  // Strafen und Rekorde fangen dann noch mit der letzten ganzen an
  function startSaison(saisons, jetzt) {
    var s = saisons || [], m = jetzt.getMonth();
    return (s[1] && (m === 6 || m === 7) && s[0] === archivSaisonAus(jetzt) ? s[1] : s[0]) || "";
  }
  // Erst ab zwei Saisons gibt es etwas zu waehlen
  function saisonWahl(saisons, gewaehlt, fn, mitAllen) {
    if (!saisons || saisons.length < 2) return null;
    return wahlReihe("Saison", saisons.map(function (s) { return [s, s]; }).concat(mitAllen ? [["", "Alle"]] : []), gewaehlt, fn);
  }
  // ---- Vorgeschichte der Paarung (1.22)
  function saisonBeginnMs(iso) {
    var d = new Date(iso), j = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
    return new Date(j, 6, 1).getTime();
  }
  // 3 Punkte fuer den Sieg, 2 nach Verlaengerung oder Penaltyschiessen und
  // 1 fuer die Niederlage dort - so zaehlen die Ligen des EHV
  function ligaTabelle(spiele, ab, bis) {
    var t = {};
    function team(n) { return t[n] || (t[n] = { team: n, sp: 0, s: 0, n: 0, tore: 0, gegen: 0, pkt: 0 }); }
    (spiele || []).forEach(function (z) {
      if (z.tore_heim == null || z.tore_gast == null || !z.heim || !z.gast) return;
      var ms = new Date(z.beginn).getTime();
      if ((ab && ms < ab) || (bis && ms >= bis)) return;
      var h = team(z.heim), g = team(z.gast), verl = z.zusatz === "OT" || z.zusatz === "SO";
      h.sp++; g.sp++; h.tore += z.tore_heim; h.gegen += z.tore_gast; g.tore += z.tore_gast; g.gegen += z.tore_heim;
      if (z.tore_heim === z.tore_gast) { h.pkt++; g.pkt++; return; }
      var sieger = z.tore_heim > z.tore_gast ? h : g, verlierer = sieger === h ? g : h;
      sieger.s++; verlierer.n++; sieger.pkt += verl ? 2 : 3; if (verl) verlierer.pkt += 1;
    });
    return Object.keys(t).map(function (k) { return t[k]; }).sort(function (a, b) {
      return b.pkt - a.pkt || (b.tore - b.gegen) - (a.tore - a.gegen) || b.tore - a.tore || a.team.localeCompare(b.team, "de");
    }).map(function (x, i) { x.platz = i + 1; return x; });
  }
  function strafenVon(z) { return z.strafen || (z.bericht && z.bericht.strafen) || null; }
  // [Heim, Gast] in Minuten, null ohne Bericht
  function strafSumme(strafen) {
    if (!strafen || !strafen.length) return null;
    var s = [0, 0];
    strafen.forEach(function (x) { if (x.seite === "h") s[0] += x.min || 0; else if (x.seite === "g") s[1] += x.min || 0; });
    return s;
  }
  // Zeilen aus liga_tabellen (v91) in der Form von ligaTabelle(), nach
  // Gruppe und Platz. Leer heisst: keine Tabelle vom Verband.
  // Ohne Spalte saison (vor v92) kann es nur 2026/27 sein.
  function tabelleVerband(zeilen, liga, saison) {
    var t = (zeilen || []).filter(function (x) { return x.liga === liga && x.team && (!saison || (x.saison || "2026/27") === saison); });
    if (!t.length) return null;
    var stand = t.reduce(function (a, x) { return x.stand && x.stand > a ? x.stand : a; }, "");
    return { stand: stand || null, zeilen: t.map(function (x) {
      return { team: x.team, platz: x.platz, gruppe: x.gruppe || 0, sp: x.sp, s: x.s, n: x.n, sOt: x.s_ot, nOt: x.n_ot, tore: x.tore, gegen: x.gegen, pkt: x.pkt };
    }).sort(function (a, b) { return a.gruppe - b.gruppe || a.platz - b.platz; }) };
  }
  function vorgeschichte(z, spiele, verband) {
    if (!z || !z.liga || !z.heim || !z.gast) return null;
    var bis = new Date(z.beginn).getTime();
    var amtlich = tabelleVerband(verband, z.liga, archivSaisonAus(z.beginn));
    var tab = amtlich ? amtlich.zeilen : ligaTabelle((spiele || []).filter(function (x) { return x.liga === z.liga; }), saisonBeginnMs(z.beginn), bis);
    function platz(n) { return tab.filter(function (x) { return x.team === n; })[0] || null; }
    var duelle = (spiele || []).filter(function (x) {
      return x.tore_heim != null && x.tore_gast != null && new Date(x.beginn).getTime() < bis &&
        ((x.heim === z.heim && x.gast === z.gast) || (x.heim === z.gast && x.gast === z.heim));
    }).sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; }).slice(0, 5).map(function (x) {
      return { beginn: x.beginn, heim: x.heimDamals || x.heim, gast: x.gastDamals || x.gast, text: endstandText(x), strafen: strafSumme(strafenVon(x)) };
    });
    var heim = platz(z.heim), gast = platz(z.gast);
    if (!heim && !gast && !duelle.length) return null;
    return { tabelle: tab, heim: heim, gast: gast, duelle: duelle, verband: !!amtlich, stand: amtlich ? amtlich.stand : null };
  }
  function standText(iso) {
    var d = new Date(iso), t = { day: "2-digit", month: "2-digit" };
    if (d.getFullYear() !== new Date().getFullYear()) t.year = "numeric";   // Abschlusstabelle einer alten Saison
    return d.toLocaleDateString("de-DE", t) + ", " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
  }
  // ---- Deine Spiele in Zahlen (1.22)
  function meineZahlen(zeilen) {
    var mit = (zeilen || []).filter(function (z) { return z.tore_heim != null && z.tore_gast != null; });
    if (!mit.length) return null;
    var tore = 0, pim = 0, mitStraf = 0, ot = 0, so = 0, torreich = null, haertest = null;
    mit.forEach(function (z) {
      var t = z.tore_heim + z.tore_gast; tore += t;
      if (!torreich || t > torreich.wert) torreich = { wert: t, z: z };
      if (z.zusatz === "OT") ot++; if (z.zusatz === "SO") so++;
      var s = strafSumme(strafenVon(z));
      if (s) { mitStraf++; pim += s[0] + s[1]; if (!haertest || s[0] + s[1] > haertest.wert) haertest = { wert: s[0] + s[1], z: z }; }
    });
    return { spiele: mit.length, toreSchnitt: tore / mit.length, mitBericht: mitStraf,
      strafSchnitt: mitStraf ? pim / mitStraf : null, verlaengerung: ot, penalty: so, torreich: torreich, haertest: haertest };
  }
  function kommaZahl(x) { return (Math.round(x * 10) / 10).toFixed(1).replace(".", ","); }
  function prozent(x) { return x > 0 && x < 0.005 ? "unter 1 %" : Math.round(x * 100) + " %"; }
  // ---- Ligaseite und Strafprofil (1.30)
  function ligaSeiteAn() { return funktion("ligaseite") && funktion("spielbericht") && sitzungVorhanden(); }
  // Supabase liefert je Abfrage hoechstens 1000 Zeilen, mehr kappt es
  // stillschweigend - eine Liga mit allen Saisons kommt darueber. Der
  // Pfad braucht ein eindeutiges order (id): ohne feste Reihenfolge kann
  // beim Blaettern eine Zeile doppelt kommen und eine andere fehlen.
  function alleZeilen(pfad, bisher) {
    bisher = bisher || [];
    return supabaseRest(pfad + "&limit=1000&offset=" + bisher.length).then(function (r) {
      // null heisst: keine gueltige Antwort. Bis 1.50 galt das als leere
      // Liste - dann verschwanden selbst angelegte Spiele, und Statistiken
      // rechneten mit der Haelfte. Wer aufruft, hat ein catch
      if (!r) throw new Error("keine Antwort");
      bisher = bisher.concat(r);
      return r.length === 1000 && bisher.length < 20000 ? alleZeilen(pfad, bisher) : bisher;
    });
  }
  // ---- Umbenannte Ligen (1.55, Beta "liganamen"). karte: { alter Name: neuer }.
  // In der Datenbank bleibt jeder Name, wie er war; zusammengelegt wird erst
  // beim Lesen. Rechnet ohne DOM - im Spielplantest.
  function ligaHeute(name, karte) {
    var n = name, gesehen = {};
    while (karte && Object.prototype.hasOwnProperty.call(karte, n)) {
      if (gesehen[n]) return name;        // im Kreis verbunden: lieber gar nicht
      gesehen[n] = 1; n = karte[n];
    }
    return n;
  }
  function ligaAlle(name, karte) {
    var ziel = ligaHeute(name, karte);
    return [ziel].concat(Object.keys(karte || {}).filter(function (k) { return k !== ziel && ligaHeute(k, karte) === ziel; }));
  }
  function ligaAngleichen(zeilen, karte) {
    return (zeilen || []).map(function (z) {
      var n = ligaHeute(z.liga, karte); if (n === z.liga) return z;
      var o = {}; Object.keys(z).forEach(function (k) { o[k] = z[k]; });
      o.liga = n; o.ligaDamals = z.liga; return o;
    });
  }
  // Was sich verbinden laesst: dieselbe Altersklasse, und der alte Name hoert
  // in einer Saison auf, bevor der neue anfaengt. Spielen beide in derselben
  // Saison, sind es zwei Ligen. zeilen: aus saison_zahlen
  // geprueft: { Name: 1 } - der Betreiber hat gesagt, dieser Name ist neu
  function ligaPaare(zeilen, karte, geprueft) {
    return namenPaare((zeilen || []).filter(function (z) { return z.liga && z.spiele; })
      .map(function (z) { return { name: z.liga, saison: z.saison, klasse: altersKlasse(z.liga) }; }), karte, geprueft);
  }
  // Vereine (1.60): dieselbe Frage an die Tabellen des Verbands. Vereine
  // kommen und gehen jedes Jahr - "aehnlich" sind nur die, deren Namen ein
  // Wort teilen. Nur nach ihnen fragt "Was ansteht".
  function vereinPaare(tabellen, karte, geprueft) {
    return namenPaare((tabellen || []).filter(function (z) { return z.team && z.saison; })
      .map(function (z) { return { name: z.team, saison: z.saison, klasse: altersKlasse(z.liga) }; }), karte, geprueft)
      .map(function (p) {
        p.aehnlich = p.neu.filter(function (n) { return vereinAehnlich(p.alt, n); });
        p.neu = p.aehnlich.concat(p.neu.filter(function (n) { return p.aehnlich.indexOf(n) < 0; }));
        return p;
      }).sort(function (a, b) { return (b.aehnlich.length ? 1 : 0) - (a.aehnlich.length ? 1 : 0); });
  }
  function vereinAehnlich(a, b) {
    function worte(n) {
      return String(n || "").toLowerCase().split(/[^a-zäöüß]+/).filter(function (w) {
        return w.length > 3 && !/^(eis|hockey|club|verein|young|jugend|junior|sport|team|spiel|gemein|stadt)/.test(w); }).map(function (w) { return w.slice(0, 5); });
    }
    var wb = worte(b);
    return worte(a).some(function (w) { return wb.indexOf(w) >= 0; });
  }
  function namenPaare(zeilen, karte, geprueft) {
    var je = {};
    zeilen.forEach(function (z) {
      var n = ligaHeute(z.name, karte), x = je[n] || (je[n] = { von: z.saison, bis: z.saison, klassen: {} });
      if (z.saison < x.von) x.von = z.saison; if (z.saison > x.bis) x.bis = z.saison;
      x.klassen[z.klasse] = 1;
    });
    var namen = Object.keys(je).sort(function (a, b) { return a.localeCompare(b, "de"); }), raus = [];
    namen.forEach(function (alt) {
      var neu = namen.filter(function (n) {
        return n !== alt && je[n].von > je[alt].bis && !(geprueft && Object.prototype.hasOwnProperty.call(geprueft, n))
          && Object.keys(je[n].klassen).some(function (k) { return je[alt].klassen[k]; }); });
      if (neu.length) raus.push({ alt: alt, bis: je[alt].bis, neu: neu });
    });
    return raus;
  }
  var namenLauf = {};
  function namenLaden(tabelle, k) {
    if (!funktion(k) || !sitzungVorhanden()) return Promise.resolve({});
    if (!namenLauf[tabelle]) namenLauf[tabelle] = alleZeilen(tabelle + "?select=alt,neu&order=alt").then(function (r) {
      var karte = {}; r.forEach(function (z) { karte[z.alt] = z.neu; }); return karte;
    // Vor v93/v94 gibt es die Tabelle nicht: dann heisst jeder, wie er heisst
    }).catch(function () { namenLauf[tabelle] = null; return {}; });
    return namenLauf[tabelle];
  }
  function ligaNamenLaden() { return namenLaden("liga_namen", "liganamen"); }
  function vereinNamenLaden() { return namenLaden("verein_namen", "vereinnamen"); }
  function ligaNamenNeu() { namenLauf = {}; }
  // Wie ligaAngleichen(), fuer Heim und Gast. Der Name von damals bleibt
  // dabei - ein altes Duell zeigt, wie der Verein an dem Tag hiess
  function vereinAngleichen(zeilen, karte) {
    return (zeilen || []).map(function (z) {
      var a = ligaHeute(z.heim, karte), b = ligaHeute(z.gast, karte); if (a === z.heim && b === z.gast) return z;
      var o = {}; Object.keys(z).forEach(function (k) { o[k] = z[k]; });
      o.heim = a; o.gast = b; o.heimDamals = z.heim; o.gastDamals = z.gast; return o;
    });
  }
  function ligaFrage(namen) {
    return namen.length === 1 ? "&liga=eq." + encodeURIComponent(namen[0])
      : "&liga=in." + encodeURIComponent("(" + namen.map(function (n) { return '"' + n.replace(/(["\\])/g, "\\$1") + '"'; }).join(",") + ")");
  }
  // Wie alleZeilen(), jede Liga unter ihrem heutigen Namen
  function ligaZeilen(pfad) {
    return Promise.all([alleZeilen(pfad), ligaNamenLaden()]).then(function (r) { return ligaAngleichen(r[0], r[1]); });
  }
  // Rechnen ohne DOM - im Spielplantest. Es zaehlt die Saison des
  // neuesten Ergebnisses: im Sommer steht so noch die letzte Tabelle da.
  // Fehlt liga_tabellen (Schema vor v91), scheitert die Abfrage und es
  // bleibt die gerechnete Tabelle
  function ligaTabellenLaden(liga) {
    // select=*: die Spalte saison gibt es erst ab v92, und eine Spalte,
    // die fehlt, liesse die ganze Abfrage scheitern
    return ligaNamenLaden().then(function (karte) {
      return alleZeilen("liga_tabellen?select=*" + ligaFrage(ligaAlle(liga, karte)) + "&order=quelle,liga,team")
        .then(function (r) { return tabellenAngleichen(r, karte); });
    }).catch(function () { return []; });
  }
  // Benennt der Verband mitten in der Saison um, liegen zwei Tabellen
  // derselben Saison da: es gilt die unter dem neuen Namen
  function tabellenAngleichen(zeilen, karte) {
    var heute = {};
    (zeilen || []).forEach(function (z) { if (ligaHeute(z.liga, karte) === z.liga) heute[z.liga + "|" + (z.saison || "")] = 1; });
    return ligaAngleichen(zeilen, karte).filter(function (z) { return !z.ligaDamals || !heute[z.liga + "|" + (z.saison || "")]; });
  }
  function ligaSeite(zeilen, jetzt, verband, wunsch) {
    function ms(z) { return new Date(z.beginn).getTime(); }
    var gespielt = (zeilen || []).filter(function (z) { return z.tore_heim != null && z.tore_gast != null; });
    if (!gespielt.length) return null;
    var saisons = saisonReihe(gespielt.map(function (z) { return z.beginn; })).filter(function (s) { return inSaison(gespielt, s).length; });
    var name = saisons.indexOf(wunsch) >= 0 ? wunsch : saisons[0], ab = new Date(+name.slice(0, 4), 6, 1).getTime();
    var saison = inSaison(gespielt, name).sort(function (a, b) { return ms(b) - ms(a); });
    var tore = saison.reduce(function (s, z) { return s + z.tore_heim + z.tore_gast; }, 0);
    // Was kommt, gehoert zur neuesten Saison, nicht zu einer alten Tabelle
    var kommend = name !== saisons[0] ? [] : (zeilen || []).filter(function (z) { return z.tore_heim == null && ms(z) >= jetzt - 3 * 3600000; })
      .sort(function (a, b) { return ms(a) - ms(b); }).slice(0, 10);
    var amtlich = tabelleVerband(verband, gespielt[0].liga, name);
    return { saison: name, saisons: saisons, tabelle: amtlich ? amtlich.zeilen : ligaTabelle(saison, ab), ergebnisse: saison,
      kommend: kommend, toreSchnitt: tore / saison.length, verband: !!amtlich, stand: amtlich ? amtlich.stand : null };
  }
  function ligaListe(zeilen) {
    var je = {};
    (zeilen || []).forEach(function (z) {
      if (!z.liga) return;
      var x = je[z.liga] || (je[z.liga] = { liga: z.liga, spiele: 0 });
      if (z.tore_heim != null) x.spiele++;
    });
    return Object.keys(je).map(function (k) { return je[k]; }).sort(function (a, b) { return a.liga.localeCompare(b.liga, "de"); });
  }
  // Vergehen nach Namen zusammen, nicht nach Code: INTRF und INTERF sind
  // dieselbe Behinderung. Ein Bericht ohne Strafen ist ein Spiel mit null.
  function strafProfil(meine, andere) {
    function zaehle(zeilen) {
      var n = {}, code = {}, strafen = 0, min = 0, spiele = 0;
      (zeilen || []).forEach(function (z) {
        var st = strafenVon(z); if (!Array.isArray(st)) return;
        spiele++;
        st.forEach(function (x) {
          min += x.min || 0;
          var c = String(x.grund || "").trim(); if (!c) return;
          var k = strafName(c); strafen++; n[k] = (n[k] || 0) + 1; if (!code[k]) code[k] = c;
        });
      });
      return { n: n, code: code, strafen: strafen, min: min, spiele: spiele };
    }
    var m = zaehle(meine), a = zaehle(andere);
    if (m.spiele < 3 || !m.strafen) return null;
    var vergehen = Object.keys(m.n).map(function (k) {
      return { name: k, anzahl: m.n[k], anteil: m.n[k] / m.strafen, sonst: a.strafen ? (a.n[k] || 0) / a.strafen : null, regel: strafRegel(m.code[k]) };
    }).sort(function (x, y) { return y.anzahl - x.anzahl || x.name.localeCompare(y.name, "de"); }).slice(0, 6);
    return { spiele: m.spiele, minSchnitt: m.min / m.spiele, strafenSchnitt: m.strafen / m.spiele, vergleich: a.spiele,
      minSonst: a.spiele ? a.min / a.spiele : null, strafenSonst: a.spiele ? a.strafen / a.spiele : null, vergehen: vergehen };
  }
  // Von der Vorgeschichte aus sind die beiden Teams in der Tabelle markiert
  var ligaMarke = null, ligaKopf = null;
  function ligaLink(z, klasse, text) {
    var a = document.createElement("a"); a.className = klasse; a.href = "#liga/" + encodeURIComponent(z.liga);
    if (text) a.textContent = text;
    a.addEventListener("click", function () { ligaMarke = { liga: z.liga, teams: [z.heim, z.gast] }; });
    return a;
  }
  function ligaSpielZeile(z, kommend) {
    var r = document.createElement(z.kennung ? "a" : "div"); r.className = "bericht-zeile" + (z.kennung ? " bericht-link" : "");
    // Gespielt: zum Bericht (1.51). Die Spielseite kennt nur Spiele, die man
    // selbst sehen darf, bei fremden stand man vor einer leeren Seite
    if (z.kennung) r.href = kommend ? "#spiel/" + encodeURIComponent(z.kennung) : "#bericht/" + encodeURIComponent(z.id);
    var d = new Date(z.beginn);
    var l = document.createElement("small"); l.className = "bericht-zeit";
    l.textContent = d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); r.appendChild(l);
    var m = document.createElement("span"); m.className = "bericht-mitte";
    var mb = document.createElement("b"); paarungSetzen(mb, z.heim + " – " + z.gast); m.appendChild(mb);
    if (z.kennung) { var mu = document.createElement("small"); mu.textContent = kommend ? "ESRW-Spiel ›" : "Spielbericht ›"; m.appendChild(mu); }
    r.appendChild(m);
    var re = document.createElement("span"); re.className = "bericht-rechts";
    re.textContent = kommend ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : endstandText(z);
    r.appendChild(re);
    return r;
  }
  function zeigeLiga(name, saison) {
    ligaKopf = name || "Ligen";
    ansicht("liga"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("liga-inhalt"), lauf = ziel._lauf = {};
    ziel.innerHTML = ""; ziel.appendChild(skelettKarte(180));
    el("liga-titel").textContent = name || "Ligen";
    el("liga-unter").textContent = name ? "Tabelle und Ergebnisse beim EHV" : "aus den Ergebnissen beim EHV";
    var m = betaMarke("ligaseite"); if (m) el("liga-titel").appendChild(m);
    var sel = "select=id,kennung,beginn,liga,heim,gast,tore_heim,tore_gast,zusatz&order=id";
    // Die Liste aller Ligen zaehlt die neueste Saison; eine einzelne Liga
    // laedt alle (nur Ergebnisse), daraus ergibt sich die Auswahl oben
    Promise.all([name ? null : saisonsLaden("&tore_heim=not.is.null"), ligaNamenLaden()]).then(function (r) {
      var s = r[0], namen = name ? ligaAlle(name, r[1]) : [];
      // Ein alter Link fuehrt zur Liga unter ihrem neuen Namen
      if (name && namen[0] !== name) { name = namen[0]; if (ziel._lauf === lauf) { ligaKopf = name; el("liga-titel").firstChild.nodeValue = name; titelAnpassen(); } }
      return Promise.all([ligaZeilen("spiel_berichte?" + sel + (name ? ligaFrage(namen) : saisonFilter(s && s[0]))), name ? ligaTabellenLaden(name) : [], s, namen.slice(1)]);
    }).then(function (rr) {
      var zeilen = inSaison(rr[0], rr[2] && rr[2][0]);
      if (ziel._lauf !== lauf) return;
      ziel.innerHTML = "";
      if (!name) {
        var ligen = ligaListe(zeilen);
        if (!ligen.length) { ziel.appendChild(leerZustand("Beim EHV steht noch kein Ergebnis.")); return; }
        // Seit 1.41 nach Altersklasse: Senioren, Frauen, dann U20 bis U9
        var je = {};
        ligen.forEach(function (x) { var k = altersKlasse(x.liga); (je[k] = je[k] || []).push(x); });
        altersSortiert(Object.keys(je)).forEach(function (k) {
          var h = document.createElement("h4"); h.className = "falt-titel"; h.textContent = k; ziel.appendChild(h);
          var g = document.createElement("div"); g.className = "falt-gruppe";
          je[k].forEach(function (x) {
            var a = document.createElement("a"); a.className = "falt-kopf"; a.href = "#liga/" + encodeURIComponent(x.liga);
            var b = document.createElement("b"); b.textContent = x.liga; a.appendChild(b);
            var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = x.spiele === 1 ? "1 Spiel" : x.spiele + " Spiele"; a.appendChild(w);
            g.appendChild(a);
          });
          ziel.appendChild(g);
        });
        return;
      }
      var ls = ligaSeite((zeilen || []).filter(function (z) { return z.liga === name; }), Date.now(), rr[1], saison);
      if (!ls) { ziel.appendChild(leerZustand("Für diese Liga steht beim EHV noch kein Ergebnis.")); return; }
      el("liga-unter").textContent = "Saison " + ls.saison + " · " + ls.ergebnisse.length + " Spiele · " + kommaZahl(ls.toreSchnitt) + " Tore je Spiel";
      // Auf dem Handy steht statt der Profilzeile nur der Kopf
      var stand = document.createElement("p"); stand.className = "meta liga-stand"; stand.textContent = amStueck(el("liga-unter").textContent);
      var sm = betaMarke("ligaseite"); if (sm) stand.appendChild(sm);
      ziel.appendChild(stand);
      var sw = saisonWahl(ls.saisons, ls.saison, function (x) { zeigeLiga(name, x); });
      if (sw) ziel.appendChild(sw);
      if (rr[3].length) {
        var fr = kurzHinweis("Hieß beim Verband früher „" + rr[3].join("“ und „") + "“."), fm = betaMarke("liganamen");
        fr.className = "meta liga-stand";
        if (fm) fr.appendChild(fm); ziel.appendChild(fr);
      }
      var marke = ligaMarke && ligaMarke.liga === name ? ligaMarke.teams : [];
      function titel(t) { var h = document.createElement("h3"); h.className = "falt-titel"; h.textContent = t; ziel.appendChild(h); }
      titel("Tabelle");
      // Der Verband zaehlt Siege und Niederlagen nach Verlaengerung extra
      // (Spalte "nV"); die gerechnete Tabelle kennt nur S und N
      var tk = document.createElement("div"); tk.className = "falt-gruppe liga-karte" + (ls.verband ? " mit-nv" : "");
      var tab = document.createElement("table"); tab.className = "liga-tabelle";
      var gruppe = null;
      ls.tabelle.forEach(function (x) {
        if ((x.gruppe || 0) !== gruppe) {
          gruppe = x.gruppe || 0;
          var kopf = document.createElement("tr");
          (ls.verband ? ["", "Team", "Sp", "S", "N", "nV", "Tore", "Pkt"] : ["", "Team", "Sp", "S", "N", "Tore", "Pkt"]).forEach(function (t) {
            var th = document.createElement("th"); th.textContent = t; if (t === "nV") th.title = "Siege und Niederlagen nach Verlängerung oder Penaltyschießen"; kopf.appendChild(th); });
          tab.appendChild(kopf);
        }
        var tr = document.createElement("tr"); if (marke.indexOf(x.team) >= 0) tr.className = "eigen";
        (ls.verband ? [x.platz + ".", x.team, x.sp, x.s, x.n, x.sOt + ":" + x.nOt, x.tore + ":" + x.gegen, x.pkt]
          : [x.platz + ".", x.team, x.sp, x.s, x.n, x.tore + ":" + x.gegen, x.pkt]).forEach(function (w) { var td = document.createElement("td"); td.textContent = w; tr.appendChild(td); });
        tab.appendChild(tr);
      });
      tk.appendChild(tab); ziel.appendChild(tk);
      if (ls.kommend.length) {
        titel("Als Nächstes mit ESRW");
        var kg = document.createElement("div"); kg.className = "falt-gruppe bericht-gruppe liga-karte";
        ls.kommend.forEach(function (z) { kg.appendChild(ligaSpielZeile(z, true)); });
        ziel.appendChild(kg);
      }
      titel("Ergebnisse");
      var eg = document.createElement("div"); eg.className = "falt-gruppe bericht-gruppe liga-karte";
      ls.ergebnisse.slice(0, 12).forEach(function (z) { eg.appendChild(ligaSpielZeile(z, false)); });
      if (ls.ergebnisse.length > 12) {
        var mehr = statZeile("Ältere Ergebnisse", String(ls.ergebnisse.length - 12));
        ls.ergebnisse.slice(12).forEach(function (z) { mehr._inhalt.appendChild(ligaSpielZeile(z, false)); });
        eg.appendChild(mehr);
      }
      ziel.appendChild(eg);
      var h = document.createElement("p"); h.className = "meta liga-hinweis";
      h.textContent = ls.verband ? "Tabelle des EHV" + (ls.stand ? ", Stand " + standText(ls.stand) : "") + ". nV: Siege und Niederlagen nach Verlängerung oder Penaltyschießen."
        : "Aus den Ergebnissen beim EHV gerechnet: 3 Punkte für einen Sieg, 2 nach Verlängerung oder Penaltyschießen, 1 für die Niederlage dort. Ohne Gewähr, maßgeblich ist die Tabelle des Verbands.";
      ziel.appendChild(h);
    }).catch(function () {
      if (ziel._lauf !== lauf) return;
      ziel.innerHTML = ""; ziel.appendChild(leerZustand("Die Ergebnisse ließen sich gerade nicht laden."));
    });
  }
  function strafProfilKarte(p, platz, saison) {
    var zahl = { berichte: 0, meine: 0 }, saisons = [];
    function kopfSetzen() {
      var kopf = document.createElement("h4"); kopf.className = "stat-abschnitt"; kopf.textContent = "Strafprofil deiner Spiele";
      var m = betaMarke("strafprofil"); if (m) kopf.appendChild(m);
      platz.appendChild(kopf);
      var sw = saisonWahl(saisons, saison, function (x) { strafProfilKarte(p, platz, x); }, true); if (sw) platz.appendChild(sw);
    }
    Promise.all([archivSpiele(p.slug, false), saisonsLaden("&bericht=not.is.null").then(function (s) {
      saisons = s; if (saison === undefined) saison = startSaison(s, new Date());
      return ligaZeilen("spiel_berichte?select=kennung,beginn,liga,strafen:bericht->strafen&bericht=not.is.null&order=id" + saisonFilter(saison));
    })]).then(function (r) {
      platz.innerHTML = ""; r[1] = inSaison(r[1], saison);
      var meine = {}, ligen = {};
      (r[0] || []).forEach(function (s) { if (s.kennung) meine[s.kennung] = 1; });
      var ich = r[1].filter(function (z) { return z.kennung && meine[z.kennung]; });
      zahl.berichte = r[1].length; zahl.meine = ich.length;
      ich.forEach(function (z) { ligen[z.liga] = 1; });
      return strafProfil(ich, r[1].filter(function (z) { return !(z.kennung && meine[z.kennung]) && ligen[z.liga]; }));
    }).then(function (sp) {
      // Bis 1.40 verschwand die Karte ohne Wort, wenn sie leer war - von
      // aussen sah das aus wie ein Fehler
      if (!sp) {
        kopfSetzen();
        platz.appendChild(kurzHinweis(profilLeerText(zahl.meine, zahl.berichte)));
        if (strafStatistikAn() && zahl.berichte) platz.appendChild(strafenLink());
        return;
      }
      kopfSetzen();
      var g = document.createElement("div"); g.className = "falt-gruppe stat-zeilen";
      function zeile(titel, wert, unter, ziel) {
        var a = document.createElement(ziel ? "a" : "div"); a.className = "falt-kopf" + (ziel ? "" : " nur-wert");
        if (ziel) { a.href = ziel; a.target = "_blank"; a.rel = "noopener"; }
        var b = document.createElement("b"); b.textContent = titel; if (unter) b.className = "mit-unter";
        if (unter) { var sm = document.createElement("small"); sm.textContent = unter; b.appendChild(sm); }
        a.appendChild(b);
        var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = wert; a.appendChild(w);
        g.appendChild(a);
      }
      zeile("Strafminuten je Spiel", kommaZahl(sp.minSchnitt), sp.minSonst != null ? "sonst " + kommaZahl(sp.minSonst) : "");
      zeile("Strafen je Spiel", kommaZahl(sp.strafenSchnitt), sp.strafenSonst != null ? "sonst " + kommaZahl(sp.strafenSonst) : "");
      sp.vergehen.forEach(function (v) {
        var unter = [v.regel ? "Regel " + v.regel.nr : "", v.sonst != null ? "sonst " + prozent(v.sonst) : ""].filter(Boolean).join(" · ");
        zeile(v.name, v.anzahl + "× · " + prozent(v.anteil), unter, v.regel ? v.regel.url : null);
      });
      platz.appendChild(g);
      var h = document.createElement("p"); h.className = "meta liga-hinweis";
      h.textContent = "Aus " + sp.spiele + " deiner Spiele mit Bericht" + (sp.vergleich ? ", verglichen mit " + sp.vergleich + " anderen Spielen derselben Ligen" : "")
        + ". Gezählt wird jede Strafe im Spiel – wer sie gegeben hat, steht im Bericht nicht.";
      platz.appendChild(h);
      if (strafStatistikAn()) platz.appendChild(strafenLink());
    }).catch(function (e) {
      platz.innerHTML = ""; kopfSetzen();
      platz.appendChild(kurzHinweis("Die Spielberichte ließen sich gerade nicht laden" + (e && e.message ? " (" + e.message + ")" : "") + "."));
    });
  }
  // Rechnen ohne DOM - im Spielplantest
  function profilLeerText(meine, alle) {
    if (!alle) return "Noch hat die App keinen Spielbericht geholt. Sie holt sie viermal am Tag beim EHV.";
    if (!meine) return "Zu deinen Spielen ist noch kein Spielbericht da (" + alle + " Berichte insgesamt). Berichte gibt es für Spiele beim EHV seit der Saison 2026/27.";
    return (meine === 1 ? "Erst eines deiner Spiele hat" : "Erst " + meine + " deiner Spiele haben") + " einen Bericht mit Strafen. Das Profil gibt es ab drei.";
  }
  function kurzHinweis(text) { var p = document.createElement("p"); p.className = "meta liga-hinweis"; p.textContent = text; return p; }
  function strafenLink() {
    var g = document.createElement("div"); g.className = "falt-gruppe stat-zeilen";
    var a = document.createElement("a"); a.className = "falt-kopf"; a.href = "#strafen";
    var b = document.createElement("b"); b.textContent = "Strafen im Verband"; a.appendChild(b);
    var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = "alle Berichte"; a.appendChild(w);
    g.appendChild(a); return g;
  }
  // ---- Strafen im Verband (1.40, Beta "strafstatistik")
  // Alles aus den geholten Spielberichten - das sind die Spiele, in denen
  // ESRW-Schiedsrichter standen. Nur Summen und Anteile: keine Spieler,
  // und wer gepfiffen hat, steht im Bericht ohnehin nicht. Fremde
  // Statistik je Person sehen nur Betreiber und Obmann - deshalb hier nie
  // eine Aufteilung nach Schiedsrichtern.
  function strafStatistikAn() { return funktion("strafstatistik") && funktion("spielbericht") && sitzungVorhanden(); }
  function strafArt(min) {
    min = +min || 0;
    return min >= 20 ? "Spieldauer oder Matchstrafe" : min >= 10 ? "Disziplinarstrafe" : min >= 5 ? "Große Strafe" : min >= 4 ? "Doppelte kleine Strafe" : min >= 2 ? "Kleine Strafe" : "Ohne Minuten (Penalty)";
  }
  // Altersklasse eines Ligennamens von esrw.de: "U15 RLB" -> "U15",
  // "Senioren RLW" -> "Senioren". Rechnet ohne DOM - im Spielplantest
  function altersKlasse(liga) {
    var g = ligaGruppe(liga);
    if (/^U\d+$/.test(g) || g === "Frauen") return g;
    if (g === "?" || !g) return "Sonstige";
    return g.charAt(0) + g.slice(1).toLowerCase();
  }
  // Erwachsene zuerst, dann die Jugend von alt nach jung, Sonstige zuletzt
  function altersSortiert(namen) {
    function rang(n) { var u = n.match(/^U(\d+)$/); return n === "Sonstige" ? 999 : n === "Nachwuchs" ? 500 : u ? 100 - +u[1] : n === "Frauen" ? 1 : 0; }
    return namen.slice().sort(function (a, b) { return rang(a) - rang(b) || a.localeCompare(b, "de"); });
  }
  // ---- Diagramme (1.41): schlichtes HTML, eine Farbe je Aufgabe. Jeder
  // Wert steht als Zahl daneben, die Farbe traegt nie allein die Aussage.
  function balkenDiagramm(k, eintraege, unterschrift) {
    var max = Math.max.apply(null, eintraege.map(function (e) { return e.wert; }).concat([0])) || 1;
    var l = document.createElement("div"); l.className = "dia-balken";
    eintraege.forEach(function (e) {
      var r = document.createElement(e.ziel ? "a" : "div"); r.className = "dia-zeile" + (e.blass ? " blass" : "");
      if (e.ziel) { r.href = e.ziel; if (e.extern) { r.target = "_blank"; r.rel = "noopener"; } }
      r.title = e.name + ": " + e.text;
      var n = document.createElement("span"); n.className = "dia-name"; n.textContent = e.name;
      if (e.unter) { var sm = document.createElement("small"); sm.textContent = e.unter; n.appendChild(sm); }
      r.appendChild(n);
      var w = document.createElement("span"); w.className = "dia-wert"; w.textContent = e.text; r.appendChild(w);
      var bahn = document.createElement("span"); bahn.className = "dia-bahn";
      var f = document.createElement("i"); f.style.width = Math.max(1.5, e.wert / max * 100) + "%"; bahn.appendChild(f);
      if (e.farbe) f.style.backgroundColor = e.farbe;
      r.appendChild(bahn);
      l.appendChild(r);
    });
    k.appendChild(l);
    if (unterschrift) { var u = document.createElement("p"); u.className = "dia-unter"; u.textContent = unterschrift; k.appendChild(u); }
  }
  function anteilDiagramm(k, teile, unterschrift) {
    var summe = teile.reduce(function (s, t) { return s + t.wert; }, 0) || 1;
    var bar = document.createElement("div"); bar.className = "dia-anteil"; bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", teile.map(function (t) { return t.name + " " + t.text; }).join(", "));
    teile.forEach(function (t) {
      var f = document.createElement("i"); f.style.flexGrow = t.wert / summe; f.style.backgroundColor = t.farbe; f.title = t.name + ": " + t.text; bar.appendChild(f);
    });
    k.appendChild(bar);
    var leg = document.createElement("div"); leg.className = "dia-legende";
    teile.forEach(function (t) {
      var z = document.createElement("span");
      var p = document.createElement("i"); p.style.backgroundColor = t.farbe; z.appendChild(p);
      var b = document.createElement("b"); b.textContent = t.name; z.appendChild(b);
      var w = document.createElement("small"); w.textContent = t.text; z.appendChild(w);
      leg.appendChild(z);
    });
    k.appendChild(leg);
    if (unterschrift) { var u = document.createElement("p"); u.className = "dia-unter"; u.textContent = unterschrift; k.appendChild(u); }
  }
  function saeulenDiagramm(k, eintraege, unterschrift) {
    var max = Math.max.apply(null, eintraege.map(function (e) { return e.wert; }).concat([0])) || 1;
    var l = document.createElement("div"); l.className = "dia-saeulen";
    eintraege.forEach(function (e) {
      var sp = document.createElement("div"); sp.className = "dia-saeule"; sp.title = e.lang + ": " + e.text;
      // Schmale Saeulen: Zahl nur an der hoechsten, der Rest im Titel
      var w = document.createElement("small"); w.textContent = e.still ? "\u00a0" : e.text; sp.appendChild(w);
      var bahn = document.createElement("span"); bahn.className = "dia-hoch";
      var f = document.createElement("i"); f.style.height = Math.max(2, e.wert / max * 100) + "%"; bahn.appendChild(f);
      sp.appendChild(bahn);
      var n = document.createElement("span"); n.className = "dia-achse"; n.textContent = e.name || "\u00a0"; sp.appendChild(n);
      l.appendChild(sp);
    });
    k.appendChild(l);
    if (unterschrift) { var u = document.createElement("p"); u.className = "dia-unter"; u.textContent = unterschrift; k.appendChild(u); }
  }
  var STRAF_ARTEN = ["Kleine Strafe", "Doppelte kleine Strafe", "Große Strafe", "Disziplinarstrafe", "Spieldauer oder Matchstrafe", "Ohne Minuten (Penalty)"];
  // Rechnen ohne DOM - im Spielplantest
  // Wie lang ein Drittel in einer Liga ist, sagt der Verband nicht. Ein
  // einzelner Bericht taeuscht: faellt in einem U15-Spiel spaet nichts mehr,
  // passt er auch zu 20 Minuten. Deshalb stimmen alle Berichte der Liga ab,
  // gezaehlt wird nur, wer 20 Minuten widerlegt oder ein spaetes Ereignis hat.
  // Rechnet ohne DOM - im Spielplantest
  function drittelJeLiga(zeilen) {
    var je = {};
    (zeilen || []).forEach(function (z) {
      var zl = zeitleiste({ torfolge: z.tore, strafen: strafenVon(z) }); if (!zl) return;
      if (zl.drittel === 20 && !zl.punkte.some(function (q) { return q.p === "3" && q.min > 45; })) return;
      var l = je[z.liga] = je[z.liga] || {}; l[zl.drittel] = (l[zl.drittel] || 0) + 1;
    });
    Object.keys(je).forEach(function (k) {
      je[k] = +Object.keys(je[k]).sort(function (a, b) { return je[k][b] - je[k][a] || b - a; })[0];
    });
    return je;
  }
  function strafStatistik(zeilen) {
    var mit = (zeilen || []).filter(function (z) { return Array.isArray(strafenVon(z)); });
    if (!mit.length) return null;
    var n = {}, code = {}, arten = {}, drittel = {}, seiten = [0, 0], minSeiten = [0, 0], strafen = 0, min = 0, schwer = 0;
    var ligen = {}, monate = {}, alter = {}, spiele = [], tore = 0, ueberzahl = 0, unterzahl = 0, raster = [], dauer = drittelJeLiga(mit);
    mit.forEach(function (z) {
      var st = strafenVon(z), m = 0;
      // 1.50: je fuenf Minuten Spielzeit. Die Jugend spielt kuerzer - ein
      // Spiel zaehlt nur bis zu seinem Ende, sonst saehe die 50. Minute
      // immer ruhig aus
      var zl = zeitleiste({ torfolge: z.tore, strafen: st }, dauer[z.liga]);
      if (zl) {
        for (var i = 0; (i + 1) * 5 <= 3 * zl.drittel; i++) { raster[i] = raster[i] || { ab: i * 5, spiele: 0, strafen: 0 }; raster[i].spiele++; }
        zl.punkte.forEach(function (q) { var f = raster[Math.floor(q.min / 5)]; if (q.art === "strafe" && f && q.min < 3 * zl.drittel) f.strafen++; });
      }
      st.forEach(function (x) {
        var c = String(x.grund || "").trim(), mm = +x.min || 0;
        strafen++; min += mm; m += mm;
        if (c) { var k = strafName(c); n[k] = (n[k] || 0) + 1; if (!code[k]) code[k] = c; }
        var a = strafArt(mm); arten[a] = (arten[a] || 0) + 1;
        var p = String(x.p || "").toUpperCase(), dn = /^[123]$/.test(p) ? p + ". Drittel" : p ? "Verlängerung" : "";
        if (dn) drittel[dn] = (drittel[dn] || 0) + 1;
        if (x.seite === "h") { seiten[0]++; minSeiten[0] += mm; } else if (x.seite === "g") { seiten[1]++; minSeiten[1] += mm; }
      });
      if (st.some(function (x) { return (+x.min || 0) >= 5; })) schwer++;
      var l = z.liga || "ohne Liga"; ligen[l] = ligen[l] || { liga: l, spiele: 0, strafen: 0, min: 0 };
      ligen[l].spiele++; ligen[l].strafen += st.length; ligen[l].min += m;
      var ak = altersKlasse(z.liga); alter[ak] = alter[ak] || { name: ak, spiele: 0, min: 0, ligen: {} };
      alter[ak].spiele++; alter[ak].min += m; if (z.liga) alter[ak].ligen[z.liga] = 1;
      var d = new Date(z.beginn), mk = isNaN(d) ? "" : d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
      if (mk) { monate[mk] = monate[mk] || { monat: mk, spiele: 0, strafen: 0, min: 0 }; monate[mk].spiele++; monate[mk].strafen += st.length; monate[mk].min += m; }
      spiele.push({ z: z, min: m, strafen: st.length });
      (z.tore || []).forEach(function (t) {
        tore++;
        var art = String(t.art || "").toUpperCase();
        if (/^PP/.test(art)) ueberzahl++; else if (/^SH/.test(art)) unterzahl++;
      });
    });
    function liste(o, gesamt) {
      return Object.keys(o).map(function (k) { return { name: k, anzahl: o[k], anteil: gesamt ? o[k] / gesamt : 0 }; })
        .sort(function (a, b) { return b.anzahl - a.anzahl || a.name.localeCompare(b.name, "de"); });
    }
    var benannt = Object.keys(n).reduce(function (s, k) { return s + n[k]; }, 0);
    return {
      spiele: mit.length, strafen: strafen, min: min, schwer: schwer,
      strafenSchnitt: strafen / mit.length, minSchnitt: min / mit.length,
      seiten: seiten, minSeiten: minSeiten,
      vergehen: liste(n, benannt).map(function (v) { v.regel = strafRegel(code[v.name]); return v; }),
      arten: STRAF_ARTEN.filter(function (a) { return arten[a]; }).map(function (a) { return { name: a, anzahl: arten[a], anteil: arten[a] / strafen }; }),
      drittel: ["1. Drittel", "2. Drittel", "3. Drittel", "Verlängerung"].filter(function (k) { return drittel[k]; })
        .map(function (k) { return { name: k, anzahl: drittel[k], anteil: drittel[k] / strafen }; }),
      ligen: Object.keys(ligen).map(function (k) { var x = ligen[k]; x.strafenSchnitt = x.strafen / x.spiele; x.minSchnitt = x.min / x.spiele; return x; })
        .sort(function (a, b) { return b.minSchnitt - a.minSchnitt || a.liga.localeCompare(b.liga, "de"); }),
      monate: Object.keys(monate).sort().map(function (k) { var x = monate[k]; x.minSchnitt = x.min / x.spiele; x.strafenSchnitt = x.strafen / x.spiele; return x; }),
      alter: altersSortiert(Object.keys(alter)).map(function (k) { var x = alter[k]; return { name: k, spiele: x.spiele, minSchnitt: x.min / x.spiele, ligen: Object.keys(x.ligen).sort() }; }),
      haertest: spiele.filter(function (x) { return x.min; }).sort(function (a, b) { return b.min - a.min || String(b.z.beginn).localeCompare(String(a.z.beginn)); }).slice(0, 5),
      tore: tore, ueberzahl: ueberzahl, unterzahl: unterzahl,
      raster: raster.map(function (f) { f.schnitt = f.strafen / f.spiele; return f; })
    };
  }
  // Rechnen ohne DOM - im Spielplantest. Zeilen aus saison_zahlen (v92):
  // je Saison zusammen, auf Wunsch nur eine Altersklasse
  function saisonVergleich(zeilen, alter) {
    var je = {};
    (zeilen || []).forEach(function (z) {
      if (!z.berichte || (alter && altersKlasse(z.liga) !== alter)) return;
      var x = je[z.saison] || (je[z.saison] = { saison: z.saison, berichte: 0, strafen: 0, minuten: 0 });
      x.berichte += z.berichte; x.strafen += z.strafen; x.minuten += z.minuten;
    });
    return Object.keys(je).sort().reverse().map(function (k) { var x = je[k]; x.minSchnitt = x.minuten / x.berichte; return x; });
  }
  // ---- Rekorde der Saison (1.50, Beta "rekorde"). Rechnet ohne DOM - im
  // Spielplantest. Keine Namen von Spielern, es geht um Spiele. Bei
  // Gleichstand bleibt, wer zuerst da war.
  function rekorde(zeilen) {
    var best = {}, dauer = drittelJeLiga(zeilen);
    function melde(k, wert, z, text, kleiner) {
      if (wert == null || isNaN(wert)) return;
      var b = best[k];
      if (!b || (kleiner ? wert < b.wert : wert > b.wert)) best[k] = { wert: wert, z: z, text: text };
    }
    function uhrText(min) { var s = Math.round(min * 60); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
    (zeilen || []).filter(function (z) { return z.tore_heim != null && z.tore_gast != null; })
      .sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : 0; }).forEach(function (z) {
      var summe = z.tore_heim + z.tore_gast, diff = Math.abs(z.tore_heim - z.tore_gast), end = endstandText(z);
      var sieger = { heim: "h", gast: "g" }[siegerSeite(z)] || "";
      if (summe) melde("torreich", summe, z, end);
      if (diff) melde("sieg", diff, z, end);
      (z.fakten || []).forEach(function (f) {
        if (!/besucher|zuschauer/i.test(f[0])) return;
        var n = +String(f[1]).replace(/\D/g, ""); if (n) melde("zuschauer", n, z, n.toLocaleString("de-DE"));
      });
      var st = strafSumme(z.strafen); if (st && st[0] + st[1]) melde("minuten", st[0] + st[1], z, (st[0] + st[1]) + " Min.");
      var zl = zeitleiste({ torfolge: z.tore }, dauer[z.liga]); if (!zl) return;
      // Fehlt im Bericht ein Tor, stimmt die Reihenfolge nicht - dann
      // lieber kein Rekord. Das Siegtor im Penaltyschiessen steht nicht drin
      var t = zl.punkte, penalty = z.zusatz === "SO" ? 1 : 0;
      var h = t.filter(function (q) { return q.seite === "h"; }).length;
      if (t.length + penalty !== summe || (!penalty && h !== z.tore_heim)) return;
      // "00:00" traegt der Verband ein, wenn die Zeit fehlt, und zwei Tore in
      // einer oder zwei Sekunden gibt kein Bully her: das sind Tippfehler
      if (t[0].min > 0) melde("schnell", t[0].min, z, "nach " + uhrText(t[0].min), true);
      var pp = t.filter(function (q) { return /^PP/i.test(q.x.art || ""); }).length; if (pp > 1) melde("ueberzahl", pp, z, pp + " Tore");
      var dr = {}, stand = 0, rueck = 0, zuletzt = null;
      t.forEach(function (q, i) {
        if (/^[123]$/.test(q.p)) { dr[q.p] = (dr[q.p] || 0) + 1; melde("drittel", dr[q.p], z, dr[q.p] + " Tore im " + q.p + "."); }
        var v = t[i - 1];
        if (v && v.seite === q.seite && v.p === q.p && q.min - v.min > 2.5 / 60) melde("doppel", q.min - v.min, z, "in " + uhrText(q.min - v.min), true);
        // stand aus Sicht des spaeteren Siegers
        var vorher = stand; stand += q.seite === sieger ? 1 : -1;
        if (stand < rueck) rueck = stand;
        if (vorher <= 0 && stand > 0) zuletzt = q;
      });
      if (sieger && rueck <= -2) melde("aufholjagd", -rueck, z, -rueck + " Tore Rückstand");
      if (sieger && !z.zusatz && zuletzt && zuletzt.p === "3") {
        var rest = 3 * zl.drittel - zuletzt.min;
        if (rest >= 0) melde("spaet", rest, z, uhrText(rest) + " vor Schluss", true);
      }
    });
    return [["torreich", "Torreichstes Spiel"], ["sieg", "Höchster Sieg"], ["aufholjagd", "Größte Aufholjagd"], ["spaet", "Spätestes Siegtor"],
      ["schnell", "Schnellstes Tor"], ["doppel", "Schnellster Doppelschlag"], ["drittel", "Torreichstes Drittel"], ["ueberzahl", "Meiste Überzahltore"],
      ["minuten", "Meiste Strafminuten"], ["zuschauer", "Meiste Zuschauer"]]
      .filter(function (x) { return best[x[0]]; }).map(function (x) { return { art: x[0], titel: x[1], text: best[x[0]].text, wert: best[x[0]].wert, z: best[x[0]].z }; });
  }
  function rekordeAn() { return funktion("rekorde") && funktion("spielbericht") && sitzungVorhanden(); }
  // Altersklassen der geladenen Zeilen als Knopfreihe, "" ist alles
  function alterWahl(zeilen, gewaehlt, fn) {
    var je = {}; zeilen.forEach(function (z) { je[altersKlasse(z.liga)] = 1; });
    var k = altersSortiert(Object.keys(je));
    return k.length < 2 ? null : wahlReihe("Altersklasse", [["", "Alle"]].concat(k.map(function (x) { return [x, x]; })), k.indexOf(gewaehlt) >= 0 ? gewaehlt : "", fn);
  }
  // unter: Text der zweiten Zeile, davor die Ligapille
  function berichtZeile(g, titel, z, wert, unter) {
    var a = document.createElement("a"); a.className = "falt-kopf"; a.href = "#bericht/" + encodeURIComponent(z.id);
    var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = titel;
    var sm = document.createElement("small"); sm.textContent = amStueck(unter);
    if (z.liga && funktion("berichtfarben")) { var lp = ligaPille(z.liga); lp.classList.add("straf-liga"); sm.insertBefore(document.createTextNode(" "), sm.firstChild); sm.insertBefore(lp, sm.firstChild); }
    b.appendChild(sm); a.appendChild(b);
    var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = wert; a.appendChild(w);
    g.appendChild(a); return a;
  }
  function kurzTag(iso) { return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }); }
  function zeigeRekorde(saison, alter) {
    ligaKopf = "Rekorde";
    ansicht("liga"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("liga-inhalt"), lauf = ziel._lauf = {};
    ziel.innerHTML = ""; ziel.appendChild(skelettKarte(180));
    el("liga-titel").textContent = "Rekorde der Saison"; el("liga-unter").textContent = "aus allen Spielberichten";
    var m = betaMarke("rekorde"); if (m) el("liga-titel").appendChild(m);
    titelAnpassen();
    saisonsLaden("&bericht=not.is.null").then(function (saisons) {
      if (saisons.indexOf(saison) < 0) saison = startSaison(saisons, new Date());
      return ligaZeilen("spiel_berichte?select=id,beginn,liga,heim,gast,tore_heim,tore_gast,zusatz,strafen:bericht->strafen,tore:bericht->torfolge,fakten:bericht->fakten&bericht=not.is.null&order=id" + saisonFilter(saison)).then(function (geladen) {
        if (ziel._lauf !== lauf) return;
        geladen = inSaison(geladen, saison);
        function zeichne(ak) {
          ziel.innerHTML = "";
          if (!geladen.length) { ziel.appendChild(leerZustand("Noch hat die App keinen Spielbericht geholt.")); return; }
          var auswahl = ak ? geladen.filter(function (z) { return altersKlasse(z.liga) === ak; }) : geladen;
          // Gibt es die Altersklasse in der neu gewaehlten Saison nicht: alle
          if (!auswahl.length) { zeichne(""); return; }
          var r = rekorde(auswahl);
          var stand = document.createElement("p"); stand.className = "meta liga-stand"; stand.textContent = "Saison " + saison + " · " + auswahl.length + (auswahl.length === 1 ? " Spiel" : " Spiele") + " mit Bericht";
          var sb = betaMarke("rekorde"); if (sb) stand.appendChild(sb);
          ziel.appendChild(stand);
          var sw = saisonWahl(saisons, saison, function (x) { zeigeRekorde(x, ak); }); if (sw) ziel.appendChild(sw);
          var aw = alterWahl(geladen, ak, zeichne); if (aw) ziel.appendChild(aw);
          if (!r.length) { ziel.appendChild(kurzHinweis("In diesen Berichten steht noch nichts, woraus sich ein Rekord ergibt.")); return; }
          var g = document.createElement("div"); g.className = "falt-gruppe stat-zeilen straf-gruppe rekord-gruppe";
          var ids = [];
          r.forEach(function (x) {
            if (ids.indexOf(String(x.z.id)) < 0) ids.push(String(x.z.id));
            berichtZeile(g, x.titel, x.z, x.text, kurzTag(x.z.beginn) + " · " + x.z.heim + " – " + x.z.gast)
              .addEventListener("click", function () { berichtReihe = { text: "Rekordspiel", ids: ids }; });
          });
          ziel.appendChild(g);
          ziel.appendChild(kurzHinweis("Aus den Spielberichten des EHV, also aus Spielen mit ESRW-Schiedsrichtern. Bei Gleichstand steht das frühere Spiel da. Was vom Spielverlauf abhängt, zählt nur, wenn im Bericht alle Tore stehen."));
        }
        zeichne(alter || "");
      });
    }).catch(function () {
      if (ziel._lauf !== lauf) return;
      ziel.innerHTML = ""; ziel.appendChild(leerZustand("Die Spielberichte ließen sich gerade nicht laden."));
    });
  }
  // ---- Kompletter Spielplan (Version 1.70, Beta "gesamtplan"). Drei
  // Quellen: esrw.de (alle Saisons), die Ergebnisse des Verbands
  // (spiel_berichte, auch fremde Spiele) und dessen kommende Spiele
  // (portal_spiele, liest nur, wer das Portal sehen darf - wer nicht,
  // bekommt eine leere Liste und keinen Hinweis darauf).
  function gesamtplanAn() { return funktion("gesamtplan") && sitzungVorhanden(); }
  // Rechnet ohne DOM - im Spielplantest. zuordnen kommt aus portal.js.
  function gesamtplan(esrw, verband, portal, zuordnen) {
    var je = {}, imVerband = {}, frei = [], raus;
    raus = (esrw || []).map(function (s) {
      var z = { kennung: s.kennung, beginn: s.beginn, liga: s.liga || "", paarung: s.paarung || "", halle: s.halle || "", leute: s.besetzung || [], esrw: true };
      if (s.kennung) je[s.kennung] = z;
      return z;
    });
    function ergaenze(z, v) {
      if (v.tore_heim != null) { z.tore_heim = v.tore_heim; z.tore_gast = v.tore_gast; z.zusatz = v.zusatz; }
      if (!z.halle) z.halle = v.ort || "";
      if (v.hat) z.bericht = v.id;
      z.abgesagt = z.abgesagt || !!v.abgesagt; z.verband = true;
    }
    (verband || []).forEach(function (v) {
      imVerband[v.id] = v;
      if (v.kennung && je[v.kennung]) ergaenze(je[v.kennung], v); else frei.push(v);
    });
    (portal || []).forEach(function (p) {
      if (p.weg || !p.beginn) return;
      var v = imVerband[p.id];
      // Steht es schon da, fehlt hoechstens die Halle
      if (v) { v.ort = p.ort; v.zeit_offen = p.zeit_offen; if (v.kennung && je[v.kennung]) ergaenze(je[v.kennung], p); } else frei.push(p);
    });
    // Was keine Kennung hat, ueber Tag, Altersklasse und Verein abgleichen -
    // sonst stuende dasselbe Spiel zweimal da
    var zu = zuordnen ? zuordnen(frei, raus.filter(function (z) { return !z.verband; })).zu : {};
    frei.forEach(function (v) {
      if (zu[v.id]) { ergaenze(zu[v.id], v); return; }
      var z = { beginn: v.beginn, liga: v.liga || "", paarung: v.art === "turnier" ? "Turnier" + (v.heim ? ", " + v.heim : "") : v.heim + " – " + v.gast,
        halle: "", leute: [], esrw: false, zeitOffen: !!v.zeit_offen };
      ergaenze(z, v); raus.push(z);
    });
    return raus;
  }
  // f: { teil: "kommt"|"war", liga, wer: ""|"esrw"|"fremd", such }
  function gesamtplanFiltern(liste, f, jetzt) {
    var q = ohneZeichen(f.such), vorn = f.teil === "kommt";
    return liste.filter(function (z) {
      // Bis drei Stunden nach dem Bully gilt ein Spiel ohne Endstand als laufend
      var kommt = z.tore_heim == null && new Date(z.beginn).getTime() > jetzt - 3 * 3600000;
      if (f.teil && kommt !== vorn) return false;
      if (f.liga && z.liga !== f.liga) return false;
      if (f.wer && z.esrw !== (f.wer === "esrw")) return false;
      return !q || ohneZeichen([z.liga, z.paarung, z.halle].concat(z.leute.map(function (b) { return b.name; })).join(" ")).indexOf(q) >= 0;
    }).sort(function (a, b) { return (new Date(a.beginn) - new Date(b.beginn)) * (vorn ? 1 : -1) || (a.paarung < b.paarung ? -1 : 1); });
  }
  function gesamtplanCsv(liste, saison) {
    var zeilen = [["Datum", "Uhrzeit", "Liga", "Begegnung", "Halle", "Endstand", "ESRW", "Gespann"]].concat(liste.map(function (z) {
      var d = new Date(z.beginn);
      return [d.toLocaleDateString("de-DE"), z.zeitOffen ? "" : uhr(d), z.liga, z.paarung, z.halle, z.tore_heim != null ? endstandText(z) : z.abgesagt ? "abgesagt" : "",
        z.esrw ? "ja" : "", z.leute.map(function (b) { return (b.rolle ? b.rolle + " " : "") + b.name; }).join(", ")];
    }));
    var text = zeilen.map(function (z) { return z.map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
    a.download = "Spielplan_" + saison.replace("/", "-") + ".csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  var GESAMT_SCHRITT = 100;
  function zeigeGesamtplan(saison) {
    ligaKopf = "Alle Spiele";
    ansicht("liga"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("liga-inhalt"), lauf = ziel._lauf = {};
    ziel.innerHTML = ""; ziel.appendChild(skelettKarte(180));
    el("liga-titel").textContent = "Kompletter Spielplan"; el("liga-unter").textContent = "ESRW und Verband, alle Saisons";
    var m = betaMarke("gesamtplan"); if (m) el("liga-titel").appendChild(m);
    titelAnpassen();
    function weg() { return ziel._lauf !== lauf; }
    function leer(text) { if (weg()) return; ziel.innerHTML = ""; ziel.appendChild(leerZustand(text)); }
    fremdeRechtPruefen().then(function () {
      if (weg()) return;
      if (!archivErlaubt) { leer("Den kompletten Spielplan siehst du nur mit dem Recht „Alle Spiele sehen“."); return; }
      // Der Verband darf fehlen (Beta aus, kein Netz): dann steht da, was
      // esrw.de kennt, und der Hinweis unten sagt es
      var ohneVerband = false;
      return Promise.all([archivSpiele(null, true), saisonsLaden("").catch(function () { ohneVerband = true; return []; })]).then(function (r) {
        if (weg()) return;
        var je = {}; r[0].forEach(function (s) { je[archivSaisonAus(s.beginn)] = 1; }); r[1].forEach(function (s) { je[s] = 1; });
        var saisons = Object.keys(je).sort().reverse();
        if (!saisons.length) { leer("Noch kein Spiel gespeichert."); return; }
        if (saisons.indexOf(saison) < 0) saison = startSaison(saisons, new Date());
        return Promise.all([
          ligaZeilen("spiel_berichte?select=id,kennung,beginn,liga,heim,gast,tore_heim,tore_gast,zusatz,hat:bericht->>stand&order=id" + saisonFilter(saison)).catch(function () { ohneVerband = true; return []; }),
          alleZeilen("portal_spiele?select=*&order=id" + saisonFilter(saison)).catch(function () { return []; }),
          ladePortal().catch(function () { return null; })
        ]).then(function (v) {
          if (weg()) return;
          var liste = gesamtplan(inSaison(r[0], saison), inSaison(v[0], saison), inSaison(v[1], saison), v[2] && v[2].pruefstand.zuordnen);
          gesamtplanZeichnen(ziel, liste, saisons, saison, ohneVerband);
        });
      });
    }).catch(function (e) { console.error(e); leer("Der Spielplan ließ sich gerade nicht laden."); });
  }
  function gesamtplanZeichnen(ziel, liste, saisons, saison, ohneVerband) {
    ziel.innerHTML = "";
    var jetzt = Date.now(), f = { teil: "kommt", liga: "", wer: "", such: "" }, zeigen = GESAMT_SCHRITT;
    if (!gesamtplanFiltern(liste, f, jetzt).length) f.teil = "war";
    var sw = saisonWahl(saisons, saison, function (x) { zeigeGesamtplan(x); }); if (sw) ziel.appendChild(sw);
    var kopf = document.createElement("div"); kopf.className = "karte archiv-filter gesamt-filter";
    var such = document.createElement("input"); such.type = "search"; such.placeholder = "Verein, Halle, Liga, Kollege …"; such.autocomplete = "off"; such.setAttribute("aria-label", "Spielplan durchsuchen");
    var reihe = document.createElement("div"); reihe.className = "archiv-selects";
    function auswahl(name, werte, setzen) {
      var s = document.createElement("select"); s.setAttribute("aria-label", name);
      werte.forEach(function (w) { var o = document.createElement("option"); o.value = w[0]; o.textContent = w[1]; s.appendChild(o); });
      s.addEventListener("change", function () { setzen(s.value); zeigen = GESAMT_SCHRITT; rendern(); });
      reihe.appendChild(s);
    }
    var ligen = {}; liste.forEach(function (z) { if (z.liga) ligen[z.liga] = (ligen[z.liga] || 0) + 1; });
    auswahl("Liga", [["", "Alle Ligen"]].concat(Object.keys(ligen).sort(function (a, b) { return a.localeCompare(b, "de", { numeric: true }); }).map(function (l) { return [l, l + " (" + ligen[l] + ")"]; })), function (x) { f.liga = x; });
    auswahl("Gespann", [["", "Alle Spiele"], ["esrw", "Nur ESRW"], ["fremd", "Ohne ESRW"]], function (x) { f.wer = x; });
    var warten = null;
    such.addEventListener("input", function () { clearTimeout(warten); warten = setTimeout(function () { f.such = such.value; zeigen = GESAMT_SCHRITT; rendern(); }, 150); });
    kopf.appendChild(such); kopf.appendChild(reihe); ziel.appendChild(kopf);
    var platz = document.createElement("div"); ziel.appendChild(platz);
    function rendern() {
      platz.innerHTML = "";
      var zahl = {}; ["kommt", "war"].forEach(function (t) { zahl[t] = gesamtplanFiltern(liste, { teil: t, liga: f.liga, wer: f.wer, such: f.such }, jetzt); });
      platz.appendChild(wahlReihe("Zeitraum", [["kommt", "Kommende (" + zahl.kommt.length + ")"], ["war", "Gespielt (" + zahl.war.length + ")"]], f.teil, function (x) { f.teil = x; zeigen = GESAMT_SCHRITT; rendern(); }));
      var treffer = zahl[f.teil], monat = null, box = null;
      if (!treffer.length) platz.appendChild(leerZustand(liste.length ? "Kein Spiel gefunden." : "In dieser Saison ist noch kein Spiel gespeichert."));
      treffer.slice(0, zeigen).forEach(function (z) {
        var d = new Date(z.beginn), mo = d.getFullYear() + "-" + d.getMonth();
        if (mo !== monat) {
          monat = mo; var k = document.createElement("div"); k.className = "archiv-monat"; k.textContent = d.toLocaleDateString("de-DE", { month: "long", year: "numeric" }); platz.appendChild(k);
          box = document.createElement("div"); box.className = "karte archiv-liste gesamt-liste"; platz.appendChild(box);
        }
        box.appendChild(gesamtplanZeile(z, d));
      });
      if (treffer.length > zeigen) {
        var mehr = document.createElement("button"); mehr.type = "button"; mehr.className = "textknopf gesamt-mehr";
        mehr.textContent = "Weitere " + Math.min(GESAMT_SCHRITT, treffer.length - zeigen) + " von " + treffer.length + " zeigen";
        mehr.addEventListener("click", function () { zeigen += GESAMT_SCHRITT; var y = window.scrollY; rendern(); window.scrollTo(0, y); });
        platz.appendChild(mehr);
      }
      if (treffer.length) {
        var ex = document.createElement("div"); ex.className = "zweit archiv-export";
        var c = document.createElement("button"); c.type = "button"; c.textContent = "Diese Liste als CSV"; c.addEventListener("click", function () { gesamtplanCsv(treffer, saison); });
        ex.appendChild(c); platz.appendChild(ex);
      }
      var hw = platz.appendChild(kurzHinweis(ohneVerband ? "Die Spiele des Verbands ließen sich nicht laden, hier stehen nur die von esrw.de."
        : "Spiele von esrw.de stehen ab der ersten gespeicherten Saison hier, dazu jedes gespielte Ligaspiel des EHV. Ein fremdes Spiel trägt keine Namen."));
      var bm = betaMarke("gesamtplan"); if (bm) { hw.appendChild(document.createTextNode(" ")); hw.appendChild(bm); }
    }
    rendern();
  }
  function gesamtplanZeile(z, d) {
    var zu = z.esrw && z.kennung ? "#spiel/" + encodeURIComponent(z.kennung) : z.bericht ? "#bericht/" + encodeURIComponent(z.bericht) : "";
    var a = document.createElement(zu ? "a" : "div"); a.className = "zeile" + (z.liga ? " mit-liga" : "") + (z.abgesagt ? " abgesagt" : ""); if (zu) a.href = zu;
    if (z.liga) a.style.setProperty("--liga-linie", ligaFarbe(z.liga).punkt);
    var dt = document.createElement("span"); dt.className = "datum"; dt.textContent = wochentag[d.getDay()] + " " + ("0" + d.getDate()).slice(-2) + ".";
    var zt = document.createElement("small"); zt.textContent = z.zeitOffen ? "offen" : uhr(d); dt.appendChild(zt); a.appendChild(dt);
    var tx = document.createElement("span"); tx.className = "text"; var b = document.createElement("b"); paarungSetzen(b, z.paarung); tx.appendChild(b);
    var sm = document.createElement("small");
    sm.textContent = amStueck([z.abgesagt ? "abgesagt" : "", z.liga, z.halle, z.leute.map(function (x) { return String(x.name || "").split(",")[0]; }).filter(Boolean).join(", ")].filter(Boolean).join(" · "));
    tx.appendChild(sm); a.appendChild(tx);
    var re = document.createElement("span");
    if (z.tore_heim != null) { var sieg = siegerSeite(z); re.className = "archiv-endstand" + (sieg ? " sieg-" + sieg : ""); re.textContent = endstandText(z); }
    else { re.className = "archiv-rolle"; re.textContent = z.esrw ? "ESRW" : ""; }
    a.appendChild(re); return a;
  }
  function zeigeStrafStatistik(saison, alter) {
    ligaKopf = "Strafen";
    ansicht("liga"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("liga-inhalt"), lauf = ziel._lauf = {};
    ziel.innerHTML = ""; ziel.appendChild(skelettKarte(180));
    el("liga-titel").textContent = "Strafen im Verband";
    el("liga-unter").textContent = "aus allen Spielberichten";
    var m = betaMarke("strafstatistik"); if (m) el("liga-titel").appendChild(m);
    titelAnpassen();
    var saisons = [], vergleich = [];
    Promise.all([saisonsLaden("&bericht=not.is.null").then(function (s) {
      saisons = s; if (s.indexOf(saison) < 0) saison = startSaison(s, new Date());
      return ligaZeilen("spiel_berichte?select=id,kennung,beginn,liga,heim,gast,strafen:bericht->strafen,tore:bericht->torfolge&bericht=not.is.null&order=id" + saisonFilter(saison));
    }), ligaZeilen("saison_zahlen?select=*&order=saison,quelle,liga").catch(function () { return []; })]).then(function (r) {
      if (ziel._lauf !== lauf) return;
      vergleich = r[1]; zeichne(inSaison(r[0], saison), alter || "");
    }).catch(function () {
      if (ziel._lauf !== lauf) return;
      ziel.innerHTML = ""; ziel.appendChild(leerZustand("Die Spielberichte ließen sich gerade nicht laden."));
    });
    function zeichne(geladen, ak) {
      var zeilen = ak ? geladen.filter(function (z) { return altersKlasse(z.liga) === ak; }) : geladen;
      // Gibt es die Altersklasse in der neu gewaehlten Saison nicht: alle
      if (ak && !zeilen.length) { zeichne(geladen, ""); return; }
      ziel.innerHTML = "";
      var sw = saisonWahl(saisons, saison, function (x) { zeigeStrafStatistik(x, ak); }), aw = alterWahl(geladen, ak, function (x) { zeichne(geladen, x); });
      var st = strafStatistik(zeilen);
      if (!st) { if (sw) ziel.appendChild(sw); if (aw) ziel.appendChild(aw); ziel.appendChild(leerZustand("Noch hat die App keinen Spielbericht geholt.")); return; }
      var zeit = zeilen.map(function (z) { return z.beginn; }).sort();
      var von = new Date(zeit[0]), bis = new Date(zeit[zeit.length - 1]);
      var stand = document.createElement("p"); stand.className = "meta liga-stand";
      stand.textContent = st.spiele + " Spiele mit Bericht · " + von.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" })
        + " bis " + bis.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" });
      var sb = betaMarke("strafstatistik"); if (sb) stand.appendChild(sb);
      ziel.appendChild(stand);
      if (sw) ziel.appendChild(sw);
      if (aw) ziel.appendChild(aw);
      function abschnitt(titel, karte) {
        var h = document.createElement("h4"); h.className = "falt-titel"; h.textContent = titel; ziel.appendChild(h);
        var g = document.createElement("div"); g.className = karte ? "karte straf-diagramm" : "falt-gruppe stat-zeilen straf-gruppe"; ziel.appendChild(g); return g;
      }
      // Kacheln oben: vier Zahlen, die man ohne Diagramm liest
      var kacheln = document.createElement("div"); kacheln.className = "straf-kacheln";
      [[kommaZahl(st.strafenSchnitt), "Strafen je Spiel"], [kommaZahl(st.minSchnitt), "Strafminuten je Spiel"],
        [prozent(st.schwer / st.spiele), "der Spiele mit einer langen Strafe (5, 10 oder 20 Minuten)"], st.tore ? [prozent(st.ueberzahl / st.tore), "der Tore in Überzahl"] : null
      ].filter(Boolean).forEach(function (k) {
        var d = document.createElement("div"); d.className = "straf-kachel";
        var b = document.createElement("b"); b.textContent = k[0]; d.appendChild(b);
        var sm = document.createElement("small"); sm.textContent = k[1]; d.appendChild(sm);
        kacheln.appendChild(d);
      });
      ziel.appendChild(kacheln);
      var hg = st.seiten[0] + st.seiten[1];
      if (hg) {
        // Gast als Rest, sonst ergeben gerundet 63 und 38 zusammen 101
        var heimPz = Math.round(st.seiten[0] / hg * 100);
        anteilDiagramm(abschnitt("Heim und Gast", true), [
          { name: "Heim", wert: st.seiten[0], text: heimPz + " %", farbe: "var(--viz-1)" },
          { name: "Gast", wert: st.seiten[1], text: (100 - heimPz) + " %", farbe: "var(--viz-2)" }
        ], "Anteil an den " + st.strafen + " Strafen");
      }
      var top = st.vergehen.slice(0, 10);
      if (st.vergehen.length > 10) {
        var rest = st.vergehen.slice(10), rn = rest.reduce(function (x, v) { return x + v.anzahl; }, 0);
        top.push({ name: "Übrige " + rest.length, anzahl: rn, anteil: rn / st.vergehen.reduce(function (x, v) { return x + v.anzahl; }, 0), rest: true });
      }
      balkenDiagramm(abschnitt("Häufigste Vergehen", true), top.map(function (v) {
        return { name: v.name, unter: v.regel ? "Regel " + v.regel.nr : "", wert: v.anzahl, text: v.anzahl + "× · " + prozent(v.anteil),
          ziel: v.regel ? v.regel.url : null, extern: true, blass: v.rest };
      }));
      // Strafarten sind geordnet (klein bis Spieldauer): eine Farbe von hell nach dunkel
      anteilDiagramm(abschnitt("Strafarten", true), st.arten.map(function (x) {
        return { name: x.name, wert: x.anzahl, text: x.anzahl + "× · " + prozent(x.anteil), farbe: "var(--viz-stufe-" + (STRAF_ARTEN.indexOf(x.name) + 1) + ")" };
      }), st.strafen + " Strafen");
      if (st.drittel.length) {
        saeulenDiagramm(abschnitt("Wann gestraft wird", true), st.drittel.map(function (d) {
          return { name: d.name.replace(". Drittel", "."), lang: d.name, wert: d.anzahl, text: prozent(d.anteil) };
        }), "Anteil der Strafen je Drittel");
      }
      var feld = st.raster.filter(function (f) { return f.spiele >= 3; }), spitze = feld.slice().sort(function (a, b) { return b.schnitt - a.schnitt; })[0];
      if (feld.length > 3 && spitze.strafen) {
        saeulenDiagramm(abschnitt("Alle fünf Minuten", true), feld.map(function (f) {
          return { name: f.ab % 20 ? "" : f.ab + "′", lang: f.ab + ". bis " + (f.ab + 5) + ". Minute", wert: f.schnitt, text: kommaZahl(f.schnitt), still: f !== spitze };
        }), "Strafen je Spiel in jedem Abschnitt, am meisten zwischen der " + spitze.ab + ". und " + (spitze.ab + 5) + ". Minute. Kürzere Jugendspiele zählen nur bis zu ihrem Ende.");
      }
      if (st.monate.length > 1) {
        saeulenDiagramm(abschnitt("Im Verlauf der Saison", true), st.monate.map(function (x) {
          var d = new Date(x.monat + "-01T12:00:00");
          return { name: d.toLocaleDateString("de-DE", { month: "short" }).replace(".", ""), lang: d.toLocaleDateString("de-DE", { month: "long", year: "numeric" }) + " · " + x.spiele + (x.spiele === 1 ? " Spiel" : " Spiele"),
            wert: x.minSchnitt, text: kommaZahl(x.minSchnitt) };
        }), "Strafminuten je Spiel im Monat");
      }
      if (st.alter.length > 1) {
        balkenDiagramm(abschnitt("Nach Altersklasse", true), st.alter.map(function (x) {
          // Version 1.43: dieselbe Farbe wie die Liga im Spielplan
          return { name: x.name, unter: x.spiele + (x.spiele === 1 ? " Spiel" : " Spiele") + " · " + x.ligen.join(", "), wert: x.minSchnitt, text: kommaZahl(x.minSchnitt) + " Min.",
            farbe: !funktion("berichtfarben") ? null : x.name === "Sonstige" ? "var(--viz-stufe-6)" : ligaFarbe(x.name).punkt };
        }), "Strafminuten je Spiel");
      } else if (ak && st.ligen.length > 1) {
        balkenDiagramm(abschnitt("Nach Liga", true), st.ligen.map(function (x) {
          return { name: x.liga, unter: x.spiele + (x.spiele === 1 ? " Spiel" : " Spiele"), wert: x.minSchnitt, text: kommaZahl(x.minSchnitt) + " Min." };
        }), "Strafminuten je Spiel");
      }
      var sv = saisonVergleich(vergleich, ak);
      if (sv.length > 1) {
        balkenDiagramm(abschnitt("Saisons im Vergleich", true), sv.map(function (x) {
          return { name: x.saison, unter: x.berichte + (x.berichte === 1 ? " Spiel" : " Spiele"), wert: x.minSchnitt, text: kommaZahl(x.minSchnitt) + " Min.", blass: x.saison !== saison };
        }), "Strafminuten je Spiel");
      }
      if (st.haertest.length) {
        var g8 = abschnitt("Meiste Strafminuten");
        var ids8 = st.haertest.map(function (x) { return String(x.z.id); });
        st.haertest.forEach(function (x) {
          berichtZeile(g8, amStueck(x.z.heim + " – " + x.z.gast), x.z, x.min + " Min.", kurzTag(x.z.beginn) + " · " + x.strafen + " Strafen")
            .addEventListener("click", function () { berichtReihe = { text: "Meiste Strafminuten:", ids: ids8 }; });
        });
      }
      if (rekordeAn()) {
        var gr = document.createElement("div"); gr.className = "falt-gruppe stat-zeilen rekord-gruppe";
        var ar = document.createElement("a"); ar.className = "falt-kopf"; ar.href = "#rekorde";
        var br = document.createElement("b"); br.textContent = "Rekorde der Saison"; ar.appendChild(br);
        gr.appendChild(ar); ziel.appendChild(gr);
      }
      var h = document.createElement("p"); h.className = "meta liga-hinweis";
      h.textContent = "Aus allen Spielberichten, die die App beim EHV geholt hat – das sind die Spiele, in denen ESRW-Schiedsrichter eingeteilt waren. Wer eine Strafe gegeben hat, steht im Bericht nicht. Die Regel-Links führen ins IIHF-Regelbuch.";
      ziel.appendChild(h);
    }
  }
  // ---- Ein Spielbericht fuer sich (1.44): aus "Strafen im Verband". Ueber
  // die Spielseite ginge es nur fuer Spiele, die man selbst sehen darf.
  // Seit 1.50 blaettert sie: durch die Liste, aus der man kam, sonst durch
  // die Berichte derselben Liga und Saison nach Datum.
  var berichtReihe = null, berichtNachbarn = null;
  function berichtOffen() { return location.hash.indexOf("#bericht/") === 0 && !!berichtNachbarn; }
  function berichtBlaettern(r) {
    if (!berichtNachbarn) return;
    var ziel = r > 0 ? berichtNachbarn.nach : berichtNachbarn.vor;
    if (!ziel) { toast(r > 0 ? "Das ist der letzte Bericht." : "Das ist der erste Bericht.", ""); return; }
    location.replace("#bericht/" + encodeURIComponent(ziel));
  }
  function berichtReiheHolen(z) {
    if (berichtReihe && berichtReihe.ids.indexOf(String(z.id)) >= 0) return Promise.resolve(berichtReihe);
    var saison = archivSaisonAus(z.beginn);
    return alleZeilen("spiel_berichte?select=id,beginn,liga&bericht=not.is.null&liga=eq." + encodeURIComponent(z.liga) + saisonFilter(saison) + "&order=beginn,id").then(function (r) {
      return { text: "Bericht", unter: z.liga, ids: inSaison(r, saison).filter(function (x) { return x.liga === z.liga; })
        .sort(function (a, b) { return a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : String(a.id) < String(b.id) ? -1 : 1; }).map(function (x) { return String(x.id); }) };
    });
  }
  function zeigeBerichtSeite(id) {
    ligaKopf = "Spielbericht"; berichtNachbarn = null;
    ansicht("liga"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("liga-inhalt"), lauf = ziel._lauf = {};
    ziel.innerHTML = ""; ziel.appendChild(skelettKarte(220));
    el("liga-titel").textContent = "Spielbericht"; el("liga-unter").textContent = "";
    titelAnpassen();
    supabaseRest("spiel_berichte?select=*&id=eq." + encodeURIComponent(id)).then(function (r) {
      if (ziel._lauf !== lauf) return;
      if (!r) throw new Error("keine Antwort");
      var z = r.filter(function (x) { return String(x.id) === String(id); })[0];
      ziel.innerHTML = "";
      if (!z || z.tore_heim == null) { ziel.appendChild(leerZustand("Diesen Spielbericht gibt es nicht mehr.")); return; }
      var d = new Date(z.beginn);
      el("liga-unter").textContent = d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit" }) + (z.liga ? " · " + z.liga : "");
      // Die Zeile im Kopf sieht man nur auf breiten Schirmen
      var wann = document.createElement("p"); wann.className = "meta liga-stand"; wann.textContent = amStueck(el("liga-unter").textContent); ziel.appendChild(wann);
      var k = document.createElement("div"); k.className = "karte bericht-seite";
      spielberichtKarte(k, z);
      if (z.kennung && daten && (daten.spiele || []).some(function (s) { return s.id === z.kennung; })) {
        var zs = document.createElement("a"); zs.className = "textknopf bericht-quelle"; zs.href = "#spiel/" + encodeURIComponent(z.kennung); zs.textContent = "Zur Spielseite ›"; k.appendChild(zs);
      }
      ziel.appendChild(k);
      // Eigenes catch: ohne Nachbarn bleibt der Bericht trotzdem stehen
      berichtReiheHolen(z).then(function (reihe) {
        var nb = nachbarIn(reihe.ids, String(z.id));
        if (ziel._lauf !== lauf || !nb || nb.von < 2) return;
        berichtNachbarn = nb;
        var l = blaetterLeiste(nb, { text: reihe.text, vor: "Voriger Bericht", nach: "Nächster Bericht", tu: berichtBlaettern });
        if (reihe.unter) l.querySelector("small").textContent = reihe.unter + " · zum Blättern wischen";
        ziel.insertBefore(l, k);
      }).catch(function () {});
    }).catch(function () {
      if (ziel._lauf !== lauf) return;
      ziel.innerHTML = ""; ziel.appendChild(leerZustand("Der Spielbericht ließ sich gerade nicht laden."));
    });
  }
  // ---- Stoerungen fuer Admins (1.22)
  // Laeufe neueste zuerst; je Ablauf zaehlt der letzte fertige. Ein
  // abgebrochener (cancelled) ist keine Stoerung.
  function betriebBefund(laeufe, probe) {
    var rot = [], gesehen = {};
    (laeufe || []).forEach(function (x) {
      if (x.status !== "completed" || gesehen[x.name]) return;
      gesehen[x.name] = 1;
      if (x.ergebnis === "failure" || x.ergebnis === "timed_out" || x.ergebnis === "startup_failure") rot.push(x);
    });
    if (probe && probe[0] && probe[0].ok === false && !rot.some(function (x) { return /sicherung/i.test(x.name); }))
      rot.push({ name: "Sicherungsprobe", zeit: probe[0].zeitpunkt, url: "#mitglieder/admin" });
    if (!rot.length) return null;
    var d = rot[0].zeit ? new Date(rot[0].zeit) : null;
    return { titel: rot.length === 1 ? rot[0].name : rot.length + " Abläufe fehlgeschlagen",
      wert: rot.length === 1 ? (d ? "Fehler " + d.getDate() + "." + (d.getMonth() + 1) + "." : "Fehler") : rot.map(function (x) { return x.name; }).join(", "),
      ziel: rot.length === 1 && rot[0].url ? rot[0].url : "https://github.com/suffig/esrw/actions" };
  }
  function betriebPruefen() {
    var merk = null;
    try { merk = JSON.parse(sessionStorage.getItem("betrieb-laeufe") || "null"); } catch (e) {}
    // Hoechstens einmal je Stunde: ohne Anmeldung erlaubt GitHub 60 Abfragen
    // je Stunde und Adresse
    var laeufe = merk && Date.now() - merk.t < 3600000 ? Promise.resolve(merk.l)
      : fetch("https://api.github.com/repos/suffig/esrw/actions/runs?per_page=60&exclude_pull_requests=true")
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          var l = ((j && j.workflow_runs) || []).map(function (x) { return { name: x.name, status: x.status, ergebnis: x.conclusion, zeit: x.created_at, url: x.html_url }; });
          try { sessionStorage.setItem("betrieb-laeufe", JSON.stringify({ t: Date.now(), l: l })); } catch (e) {}
          return l;
        }).catch(function () { return []; });
    var probe = supabaseRest("probe_lauf?select=zeitpunkt,ok&order=zeitpunkt.desc&limit=1").catch(function () { return null; });
    Promise.all([laeufe, probe]).then(function (r) {
      var b = betriebBefund(r[0], r[1]);
      if (!b) { aufgabe("betrieb", null); return; }
      var z = aufgabeZeile("i-shield", b.titel, b.wert, b.ziel, true);
      if (/^https:/.test(b.ziel)) { z.target = "_blank"; z.rel = "noopener"; }
      var m = betaMarke("admin_warnung"); if (m) z.querySelector("b").appendChild(m);
      aufgabe("betrieb", z);
    });
  }
  var TOR_ART = { PP1: "Überzahl", PP2: "doppelte Überzahl", SH1: "Unterzahl", SH2: "doppelte Unterzahl", PS: "Penalty", EN: "leeres Tor", GWG: "Siegtor" };
  function torMarken(t) {
    return [t.art, t.marke].map(function (x) { return TOR_ART[String(x || "").toUpperCase()] || ""; }).filter(Boolean);
  }
  // ---- Zeitleiste (1.43, Beta "zeitleiste"). Der EHV meldet die Spielzeit
  // durchgehend ("61:20" in der Verlaengerung). Die Drittellaenge steht
  // nirgends: genommen wird die laengste, zu der jede Zeile passt - die
  // Jugend spielt kuerzere Drittel. Passt keine, lief die Uhr je Drittel.
  function spielMinute(zeit) {
    var m = String(zeit || "").trim().match(/^(\d+):(\d{2})$/);
    return m ? +m[1] + +m[2] / 60 : null;
  }
  // Rechnet ohne DOM - im Spielplantest
  // laenge: Drittellaenge der Liga, wenn man sie kennt. Passt sie nicht zu
  // den Zeilen, zaehlt der Bericht
  function zeitleiste(b, ligaDrittel) {
    if (!b) return null;
    var punkte = [];
    (b.torfolge || []).forEach(function (t) { punkte.push({ art: "tor", p: String(t.p || ""), min: spielMinute(t.zeit), seite: t.seite, x: t }); });
    (b.strafen || []).forEach(function (s) { punkte.push({ art: "strafe", p: String(s.p || ""), min: spielMinute(s.zeit), seite: s.seite, dauer: +s.min || 0, x: s }); });
    punkte = punkte.filter(function (q) { return q.min !== null && (q.seite === "h" || q.seite === "g") && q.p !== "SO"; });
    if (!punkte.length) return null;
    function nr(q) { return /^[123]$/.test(q.p) ? +q.p : 4; }
    function passt(L) {
      return punkte.every(function (q) { var n = nr(q);
        return n < 4 ? q.min >= (n - 1) * L - 0.01 && q.min <= n * L + 0.01 : q.min >= 3 * L - 0.01; });
    }
    var L = (ligaDrittel ? [ligaDrittel] : []).concat([20, 15, 12, 10]).filter(passt)[0];
    if (!L) { L = 20; punkte.forEach(function (q) { q.min += (nr(q) - 1) * L; }); }
    var spaet = Math.max.apply(null, punkte.map(function (q) { return q.min; }));
    var ot = punkte.some(function (q) { return nr(q) === 4; }) || spaet > 3 * L + 0.01;
    var laenge = 3 * L + (ot ? Math.max(5, Math.ceil(spaet - 3 * L)) : 0);
    // Uebereinander, was sich beruehrt: je Seite und Art eine Reihe von
    // Ebenen, hoechstens drei
    var reihen = {};
    punkte.sort(function (a, c) { return a.min - c.min; }).forEach(function (q) {
      q.bis = q.art === "tor" ? q.min + laenge * 0.03 : q.min + Math.max(laenge * 0.02, Math.min(q.dauer, 5));
      var von = q.art === "tor" ? q.min - laenge * 0.03 : q.min;
      var r = reihen[q.seite + q.art] = reihen[q.seite + q.art] || [];
      var e = 0; while (e < r.length && r[e] > von) e++;
      if (e > 2) e = 2;
      r[e] = Math.max(r[e] || 0, q.bis); q.ebene = e;
    });
    return { drittel: L, laenge: laenge, ot: ot, punkte: punkte,
      ebenen: { htor: (reihen.htor || []).length, hstrafe: (reihen.hstrafe || []).length, gstrafe: (reihen.gstrafe || []).length, gtor: (reihen.gtor || []).length } };
  }
  // Rechnet ohne DOM - im Spielplantest. [Hauptzeile, Einzelheiten]
  function zeitleisteText(q, kurz) {
    var x = q.x, team = q.seite === "h" ? kurz[0] : kurz[1];
    var wann = (/^[123]$/.test(q.p) ? q.p + ". Drittel, " : "Verlängerung, ") + x.zeit;
    if (q.art === "tor") return [["Tor" + (x.stand ? " " + x.stand : ""), team, berichtName(x.schuetze)].filter(Boolean).join(" · "),
      [wann].concat(torMarken(x), x.vorlagen && x.vorlagen.length ? ["Vorlage " + x.vorlagen.map(berichtName).join(", ")] : []).join(" · ")];
    return [[q.dauer + " Min.", team, berichtName(x.spieler)].filter(Boolean).join(" · "), [wann, x.grund ? strafName(x.grund) : ""].filter(Boolean).join(" · ")];
  }
  function zeitleisteZeichnen(k, b, kurz, namen) {
    var zl = zeitleiste(b); if (!zl) return;
    var TOR = 14, STRAFE = 9, RAND = 4, E = zl.ebenen;
    var achse = RAND + E.htor * TOR + E.hstrafe * STRAFE + 4;
    var hoehe = achse + 4 + E.gstrafe * STRAFE + E.gtor * TOR + RAND;
    var w = document.createElement("div"), zeichen = []; w.className = "zeitleiste";
    var flaeche = document.createElement("div"); flaeche.className = "zl-flaeche"; flaeche.style.height = hoehe + "px";
    var tore = zl.punkte.filter(function (q) { return q.art === "tor"; }).length;
    flaeche.setAttribute("role", "group"); flaeche.tabIndex = 0;
    flaeche.setAttribute("aria-label", "Zeitleiste: " + tore + " Tore und " + (zl.punkte.length - tore) + " Strafen über " + Math.round(zl.laenge) + " Minuten. Mit den Pfeiltasten durchgehen");
    function pz(min) { return (min / zl.laenge * 100) + "%"; }
    var linie = document.createElement("i"); linie.className = "zl-achse"; linie.style.top = achse + "px"; flaeche.appendChild(linie);
    [1, 2, 3].forEach(function (n) {
      if (n === 3 && !zl.ot) return;
      var t = document.createElement("i"); t.className = "zl-grenze"; t.style.left = pz(n * zl.drittel); flaeche.appendChild(t);
    });
    zl.punkte.forEach(function (q) {
      var m = document.createElement("i"), oben = q.seite === "h";
      m.className = "zl-" + q.art + " seite-" + q.seite + (q.art === "strafe" && q.dauer >= 10 ? " lang" : "");
      var top;
      if (q.art === "tor") top = oben ? RAND + (E.htor - 1 - q.ebene) * TOR : achse + 4 + E.gstrafe * STRAFE + q.ebene * TOR + 2;
      else top = oben ? RAND + E.htor * TOR + (E.hstrafe - 1 - q.ebene) * STRAFE + 2 : achse + 4 + q.ebene * STRAFE + 1;
      m.style.top = top + "px"; m.style.left = pz(q.min);
      if (q.art === "strafe") m.style.width = pz(q.bis - q.min);
      m.title = zeitleisteText(q, kurz).join(" · ");
      flaeche.appendChild(m); zeichen.push(m);
    });
    w.appendChild(flaeche);
    // Version 1.50: die Zeichen sind 6 bis 12 px hoch, zu klein zum Treffen.
    // Deshalb nimmt die ganze Flaeche den Tipp an, das naechste Zeichen gilt.
    var info = document.createElement("p"); info.className = "zl-info"; info.setAttribute("aria-live", "polite");
    info.textContent = "Tippe auf ein Tor oder eine Strafe.";
    var gewaehlt = -1;
    function waehle(i) {
      if (i < 0 || i >= zeichen.length) return;
      if (zeichen[gewaehlt]) zeichen[gewaehlt].classList.remove("gewaehlt");
      gewaehlt = i; zeichen[i].classList.add("gewaehlt");
      var t = zeitleisteText(zl.punkte[i], kurz);
      info.className = "zl-info seite-" + zl.punkte[i].seite; info.innerHTML = "";
      var b1 = document.createElement("b"); b1.textContent = amStueck(t[0]); info.appendChild(b1);
      var s1 = document.createElement("small"); s1.textContent = amStueck(t[1]); info.appendChild(s1);
    }
    flaeche.addEventListener("click", function (ev) {
      var naechstes = -1, weit = Infinity;
      zeichen.forEach(function (m, i) {
        var r = m.getBoundingClientRect();
        var dx = Math.max(r.left - ev.clientX, 0, ev.clientX - r.right), dy = Math.max(r.top - ev.clientY, 0, ev.clientY - r.bottom), d = dx * dx + dy * dy;
        if (d < weit) { weit = d; naechstes = i; }
      });
      waehle(naechstes);
    });
    flaeche.addEventListener("keydown", function (ev) {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      ev.preventDefault(); waehle(gewaehlt < 0 ? 0 : gewaehlt + (ev.key === "ArrowRight" ? 1 : -1));
    });
    var leiste = document.createElement("div"); leiste.className = "zl-drittel";
    for (var n = 1; n <= 3 + (zl.ot ? 1 : 0); n++) {
      var s = document.createElement("span");
      var von = (n - 1) * zl.drittel, bis = n < 4 ? n * zl.drittel : zl.laenge;
      s.style.width = pz(bis - von); s.textContent = n < 4 ? n + ". Drittel" : "V";
      leiste.appendChild(s);
    }
    w.appendChild(leiste);
    w.appendChild(info);
    var leg = document.createElement("div"); leg.className = "dia-legende zl-legende";
    [["heim", namen[0] || kurz[0]], ["gast", namen[1] || kurz[1]]].forEach(function (x, i) {
      var z = document.createElement("span");
      var p = document.createElement("i"); p.className = "zl-punkt " + x[0]; z.appendChild(p);
      var bb = document.createElement("b"); bb.textContent = x[1]; z.appendChild(bb);
      var sm = document.createElement("small"); sm.textContent = i ? "unten" : "oben"; z.appendChild(sm);
      leg.appendChild(z);
    });
    var erk = document.createElement("span"); erk.className = "zl-erklaerung";
    [["tor", "Tor"], ["strafe", "Strafe, so breit wie die Zeit auf der Bank"], ["strafe lang", "10 Minuten oder länger"]].forEach(function (x) {
      var s = document.createElement("span"); var i = document.createElement("i"); i.className = "zl-zeichen " + x[0]; s.appendChild(i);
      s.appendChild(document.createTextNode(x[1])); erk.appendChild(s);
    });
    leg.appendChild(erk);
    w.appendChild(leg);
    k.appendChild(w);
  }
  function spielberichtKarte(k, z) {
    var b = z.bericht || null, kurz = b && b.kurz ? b.kurz.map(berichtKurz) : ["", ""];
    var tafel = document.createElement("div"); tafel.className = "bericht-tafel";
    function team(name, i) {
      var d = document.createElement("div"); d.className = "bericht-team " + (i ? "gast" : "heim");
      var n = document.createElement("b"); n.textContent = name || kurz[i]; d.appendChild(n);
      return d;
    }
    tafel.appendChild(team(z.heim, 0));
    var st = document.createElement("div"); st.className = "bericht-stand"; st.textContent = z.tore_heim + " : " + z.tore_gast; tafel.appendChild(st);
    var sieger = siegerSeite(z); if (sieger) st.classList.add("sieg-" + sieger);
    tafel.appendChild(team(z.gast, 1));
    k.appendChild(tafel);
    var zusatz = z.zusatz === "OT" ? "nach Verlängerung" : z.zusatz === "SO" ? "nach Penaltyschießen" : "";
    if (zusatz) { var zs = document.createElement("p"); zs.className = "bericht-zusatz"; zs.textContent = zusatz; k.appendChild(zs); }
    if (b && b.drittel && b.drittel.length) {
      var mitSchuss = b.drittel.some(function (d) { return d.schuesse && d.schuesse[0] + d.schuesse[1]; });
      var tab = document.createElement("table"); tab.className = "bericht-drittel";
      var kopf = document.createElement("tr"), reihen = [["Tore", "tore"]].concat(mitSchuss ? [["Schüsse", "schuesse"]] : []);
      kopf.appendChild(document.createElement("th"));
      b.drittel.forEach(function (d) { var th = document.createElement("th"); th.textContent = drittelName(d.name); kopf.appendChild(th); });
      tab.appendChild(kopf);
      reihen.forEach(function (rr) {
        var tr = document.createElement("tr"), th = document.createElement("th"); th.textContent = rr[0]; tr.appendChild(th);
        b.drittel.forEach(function (d) { var td = document.createElement("td"); td.textContent = d[rr[1]] ? d[rr[1]].join(":") : "–"; tr.appendChild(td); });
        tab.appendChild(tr);
      });
      k.appendChild(tab);
    }
    if (b && funktion("zeitleiste")) zeitleisteZeichnen(k, b, kurz, [z.heim, z.gast]);
    if (!b) {
      var ohne = document.createElement("p"); ohne.className = "meta";
      ohne.textContent = "Den ausführlichen Bericht holt die App beim nächsten Abruf vom EHV, meist innerhalb von sechs Stunden.";
      k.appendChild(ohne);
    } else {
      var gruppe = document.createElement("div"); gruppe.className = "falt-gruppe bericht-gruppe";
      function zeile(links, mitte, unter, rechts, klasse) {
        var r = document.createElement("div"); r.className = "bericht-zeile" + (klasse ? " " + klasse : "");
        var l = document.createElement("small"); l.className = "bericht-zeit"; l.textContent = links; r.appendChild(l);
        var m = document.createElement("span"); m.className = "bericht-mitte";
        var mb = document.createElement("b"); mb.textContent = mitte; m.appendChild(mb);
        if (unter) { var mu = document.createElement("small"); mu.textContent = unter; m.appendChild(mu); }
        r.appendChild(m); r._mitte = m;
        var re = document.createElement("span"); re.className = "bericht-rechts"; re.textContent = rechts; r.appendChild(re);
        return r;
      }
      // Version 1.43: Ueberzahl, Siegtor, grosse Strafen als Marke in der
      // Farbe der Seite - der Text steht auch drin
      function marken(r, liste) {
        if (!liste.length) return;
        var mk = document.createElement("span"); mk.className = "bericht-marken";
        liste.forEach(function (t) { var s = document.createElement("span"); s.className = "bericht-marke"; s.textContent = t; mk.appendChild(s); });
        r._mitte.appendChild(mk);
      }
      function teamVon(x) { return x.seite === "h" ? kurz[0] : x.seite === "g" ? kurz[1] : berichtKurz(x.team); }
      // Dasselbe Zeichen wie in der Zeitleiste vor "Tore" und "Strafen"
      function zeichenVor(d, art) {
        var b0 = d.querySelector("b"), i0 = document.createElement("i"); i0.className = "zl-zeichen " + art; i0.setAttribute("aria-hidden", "true");
        b0.insertBefore(i0, b0.firstChild);
      }
      if (b.torfolge && b.torfolge.length) {
        var tz = statZeile("Tore", String(b.torfolge.length));
        zeichenVor(tz, "tor");
        b.torfolge.forEach(function (t) {
          var unter = t.vorlagen && t.vorlagen.length ? "Vorlage " + t.vorlagen.map(berichtName).join(", ") : "";
          var tr0 = zeile(drittelName(t.p) + " · " + t.zeit, berichtName(t.schuetze), unter, t.stand + " " + teamVon(t), "ist-tor seite-" + (t.seite || "x"));
          marken(tr0, torMarken(t));
          tz._inhalt.appendChild(tr0);
        });
        gruppe.appendChild(tz);
      }
      if (b.strafen && b.strafen.length) {
        var summe = b.strafen.reduce(function (n, x) { return n + (x.min || 0); }, 0);
        var sz = statZeile("Strafen", b.strafen.length + " · " + summe + " Min.");
        zeichenVor(sz, "strafe");
        var mitRegel = funktion("regelbuch");
        b.strafen.forEach(function (x) {
          var regel = mitRegel ? strafRegel(x.grund) : null;
          var unter = [strafName(x.grund), x.statt ? "abgesessen von " + berichtName(x.statt) : "", regel ? "Regel\u00a0" + regel.nr + "\u00a0›" : ""].filter(Boolean).join(" · ");
          var r = zeile(drittelName(x.p) + " · " + x.zeit, berichtName(x.spieler), unter, (x.min || "?") + " Min. " + teamVon(x), "ist-strafe seite-" + (x.seite || "x"));
          if ((+x.min || 0) >= 5) marken(r, [strafArt(x.min)]);
          // Die ganze Zeile fuehrt zur Regel: ein kleiner Link darin waere
          // keine 44 px hoch
          if (regel) {
            var ra = document.createElement("a"); ra.className = r.className + " bericht-link"; ra.href = regel.url;
            ra.target = "_blank"; ra.rel = "noopener"; ra.title = "Regel " + regel.nr + " – " + regel.titel + " im IIHF-Regelbuch";
            while (r.firstChild) ra.appendChild(r.firstChild);
            r = ra;
          }
          sz._inhalt.appendChild(r);
        });
        if (mitRegel) {
          var rq = document.createElement("p"); rq.className = "meta bericht-regelquelle";
          rq.textContent = "Regeln nach dem " + REGELBUCH.titel + ".";
          sz._inhalt.appendChild(rq);
        }
        gruppe.appendChild(sz);
      }
      if (b.fakten && b.fakten.length) {
        var zu = b.fakten.filter(function (f) { return /besucher/i.test(f[0]); })[0];
        var fz = statZeile("Gespann und Spiel", zu ? zu[1] + " Zuschauer" : "");
        var dl = document.createElement("dl"); dl.className = "bericht-fakten";
        b.fakten.forEach(function (f) {
          var dt = document.createElement("dt"); dt.textContent = f[0].replace(/^Cheftrainer (.+)$/, function (a, t) { return "Trainer " + berichtKurz(t); });
          var dd = document.createElement("dd"); dd.textContent = /besucher/i.test(f[0]) ? f[1] : berichtName(f[1]);
          dl.appendChild(dt); dl.appendChild(dd);
        });
        fz._inhalt.appendChild(dl); gruppe.appendChild(fz);
      }
      if (b.team && b.team.length) {
        var mz = statZeile("Teamstatistik", "");
        var mt = document.createElement("table"); mt.className = "bericht-team-tabelle";
        var mk = document.createElement("tr"); [""].concat(kurz).forEach(function (x, i) { var th = document.createElement("th"); th.textContent = x; if (i) th.className = i === 1 ? "heim" : "gast"; mk.appendChild(th); }); mt.appendChild(mk);
        b.team.forEach(function (r) {
          var tr = document.createElement("tr");
          r.forEach(function (x, i) { var c = document.createElement(i ? "td" : "th"); c.textContent = x; tr.appendChild(c); });
          mt.appendChild(tr);
        });
        mz._inhalt.appendChild(mt); gruppe.appendChild(mz);
      }
      [0, 1].forEach(function (i) {
        var sp = (b.spieler || [])[i] || [], go = (b.goalies || [])[i] || [];
        if (!sp.length && !go.length) return;
        var az = statZeile("Aufstellung " + ((i ? z.gast : z.heim) || kurz[i]), String(sp.length + go.length));
        var ab = az.querySelector("b"), ap = document.createElement("i"); ap.className = "zl-punkt " + (i ? "gast" : "heim"); ab.insertBefore(ap, ab.firstChild);
        var at = document.createElement("table"); at.className = "bericht-aufstellung";
        var ak = document.createElement("tr"); ["#", "Spieler", "Pos", "T", "A", "Str."].forEach(function (x) { var th = document.createElement("th"); th.textContent = x; ak.appendChild(th); }); at.appendChild(ak);
        go.forEach(function (g) {
          var tr = document.createElement("tr");
          [g.nr, berichtName(g.name), "G", "", "", ""].forEach(function (x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); });
          if (g.schuesse) tr.title = g.schuesse + " Schüsse, " + g.gegentore + " Gegentore";
          at.appendChild(tr);
        });
        sp.forEach(function (p) {
          var tr = document.createElement("tr");
          [p.nr, berichtName(p.name), p.pos, p.t || "", p.a || "", p.pim ? p.pim + "′" : ""].forEach(function (x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); });
          at.appendChild(tr);
        });
        az._inhalt.appendChild(at); gruppe.appendChild(az);
      });
      if (gruppe.childNodes.length) k.appendChild(gruppe);
      else if (!(b.drittel || []).length) k.appendChild(kurzHinweis("Beim EHV steht zu diesem Spiel bisher nur der Endstand."));
    }
    if (z.url) {
      var a = document.createElement("a"); a.className = "textknopf bericht-quelle"; a.href = z.url; a.target = "_blank"; a.rel = "noopener";
      a.textContent = "Ganzer Bericht beim EHV ›"; k.appendChild(a);
    }
    if (z.liga && ligaSeiteAn()) k.appendChild(ligaLink(z, "textknopf bericht-quelle", "Tabelle der Liga ›"));
  }

  function vorgeschichteLaden(kennung) {
    return Promise.all([berichtHolen(kennung), vereinNamenLaden()]).then(function (zk) {
      var z = zk[0], vk = zk[1];
      if (!z || !z.liga || !z.heim || !z.gast) return null;
      var sel = "select=id,beginn,liga,heim,gast,tore_heim,tore_gast,zusatz,strafen:bericht->strafen&tore_heim=not.is.null";
      function q(t) { return '"' + String(t).replace(/"/g, "") + '"'; }
      function wer(t) { return "in.(" + ligaAlle(t, vk).map(q).join(",") + ")"; }
      var paar = "(and(heim." + wer(z.heim) + ",gast." + wer(z.gast) + "),and(heim." + wer(z.gast) + ",gast." + wer(z.heim) + "))";
      return Promise.all([
        alleZeilen("spiel_berichte?" + sel + "&liga=eq." + encodeURIComponent(z.liga) + "&order=id"),
        alleZeilen("spiel_berichte?" + sel + "&or=" + encodeURIComponent(paar) + "&order=id"),
        ligaTabellenLaden(z.liga), ligaNamenLaden()
      ]).then(function (r) {
        var je = {};
        function heute(x) { return vereinAngleichen(ligaAngleichen(x, r[3]), vk); }
        (r[0] || []).concat(r[1] || []).forEach(function (x) { je[x.id || x.beginn + x.heim] = x; });
        return { zeile: z, vg: vorgeschichte(heute([z])[0], heute(Object.keys(je).map(function (k) { return je[k]; })), r[2]) };
      });
    }).catch(function () { return null; });
  }
  function vorgeschichteKarte(k, z, vg) {
    var gruppe = document.createElement("div"); gruppe.className = "falt-gruppe bericht-gruppe vorgeschichte";
    if (vg.heim || vg.gast) {
      var wert = [vg.heim, vg.gast].map(function (x) { return x ? x.platz + "." : "–"; }).join(" und ");
      var tz = statZeile("Tabelle", "Platz " + wert);
      var tab = document.createElement("table"); tab.className = "liga-tabelle";
      var kopf = document.createElement("tr");
      ["", "Team", "Sp", "Tore", "Pkt"].forEach(function (x) { var th = document.createElement("th"); th.textContent = x; kopf.appendChild(th); });
      tab.appendChild(kopf);
      vg.tabelle.forEach(function (x) {
        var tr = document.createElement("tr"); if (x.team === z.heim || x.team === z.gast) tr.className = "eigen";
        [x.platz + ".", x.team, x.sp, x.tore + ":" + x.gegen, x.pkt].forEach(function (w) { var td = document.createElement("td"); td.textContent = w; tr.appendChild(td); });
        tab.appendChild(tr);
      });
      tz._inhalt.appendChild(tab);
      var hinweis = document.createElement("p"); hinweis.className = "meta liga-hinweis";
      hinweis.textContent = vg.verband ? "Tabelle des EHV" + (vg.stand ? ", Stand " + standText(vg.stand) : "") + "."
        : "Aus den Ergebnissen beim EHV gerechnet, bis vor dieses Spiel: 3 Punkte für einen Sieg, 2 nach Verlängerung oder Penaltyschießen, 1 für die Niederlage dort.";
      tz._inhalt.appendChild(hinweis);
      gruppe.appendChild(tz);
    }
    if (ligaSeiteAn()) {
      var lz = ligaLink(z, "falt-kopf", null);
      var lb = document.createElement("b"); lb.textContent = "Ganze Liga"; lz.appendChild(lb);
      var lw = document.createElement("span"); lw.className = "falt-wert"; lw.textContent = z.liga; lz.appendChild(lw);
      gruppe.appendChild(lz);
    }
    if (vg.duelle.length) {
      var dz = statZeile("Letzte Duelle", vg.duelle[0].text);
      vg.duelle.forEach(function (d) {
        var r = document.createElement("div"); r.className = "bericht-zeile";
        var l = document.createElement("small"); l.className = "bericht-zeit"; l.textContent = new Date(d.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }); r.appendChild(l);
        var m = document.createElement("span"); m.className = "bericht-mitte";
        var mb = document.createElement("b"); paarungSetzen(mb, d.heim + " – " + d.gast); m.appendChild(mb);
        if (d.strafen) { var mu = document.createElement("small"); mu.textContent = "Strafen " + d.strafen[0] + " : " + d.strafen[1] + " Min."; m.appendChild(mu); }
        r.appendChild(m);
        var re = document.createElement("span"); re.className = "bericht-rechts"; re.textContent = d.text; r.appendChild(re);
        dz._inhalt.appendChild(r);
      });
      gruppe.appendChild(dz);
    }
    k.appendChild(gruppe);
    if (!vg.duelle.length) {
      var ohne = document.createElement("p"); ohne.className = "meta"; ohne.textContent = "Ein Duell der beiden steht beim EHV noch nicht.";
      k.appendChild(ohne);
    }
  }
  // Statistik: was die Spielberichte ueber die eigenen Spiele sagen
  function meineZahlenKarte(p, platz, saison) {
    var zahl = { alle: 0 }, saisons = [];
    function kopfSetzen() {
      var kopf = document.createElement("h4"); kopf.className = "stat-abschnitt"; kopf.textContent = "Aus den Spielberichten";
      var m = betaMarke("meine_zahlen"); if (m) kopf.appendChild(m);
      platz.appendChild(kopf);
      var sw = saisonWahl(saisons, saison, function (x) { meineZahlenKarte(p, platz, x); }, true); if (sw) platz.appendChild(sw);
    }
    archivSpiele(p.slug, false).then(function (spiele) {
      var meine = {};
      (spiele || []).forEach(function (s) { if (s.kennung) meine[s.kennung] = 1; });
      return saisonsLaden("&kennung=not.is.null&tore_heim=not.is.null").then(function (s) {
        saisons = s; if (saison === undefined) saison = startSaison(s, new Date());
        return alleZeilen("spiel_berichte?select=kennung,beginn,heim,gast,tore_heim,tore_gast,zusatz,strafen:bericht->strafen&kennung=not.is.null&tore_heim=not.is.null&order=id" + saisonFilter(saison));
      })
        .then(function (r) { platz.innerHTML = ""; r = inSaison(r, saison); zahl.alle = (r || []).length; return meineZahlen((r || []).filter(function (z) { return meine[z.kennung]; })); });
    }).then(function (mz) {
      if (!mz) {
        kopfSetzen();
        platz.appendChild(kurzHinweis(zahl.alle ? "Zu deinen Spielen steht beim EHV noch kein Endstand (" + zahl.alle + " Ergebnisse insgesamt)."
          : "Noch hat die App keinen Endstand beim EHV gefunden."));
        return;
      }
      kopfSetzen();
      var g = document.createElement("div"); g.className = "falt-gruppe stat-zeilen";
      function zeile(titel, wert, ziel) {
        var a = document.createElement(ziel ? "a" : "div"); a.className = "falt-kopf" + (ziel ? "" : " nur-wert"); if (ziel) a.href = ziel;
        var b = document.createElement("b"); b.textContent = titel; a.appendChild(b);
        var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = wert; a.appendChild(w);
        g.appendChild(a);
      }
      function spielZiel(x) { return "#spiel/" + encodeURIComponent(x.z.kennung); }
      function tag(x) { return new Date(x.z.beginn).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }); }
      zeile("Spiele mit Ergebnis", String(mz.spiele));
      zeile("Tore je Spiel", kommaZahl(mz.toreSchnitt));
      if (mz.strafSchnitt != null) zeile("Strafminuten je Spiel", kommaZahl(mz.strafSchnitt) + (mz.mitBericht < mz.spiele ? " · " + mz.mitBericht + (mz.mitBericht === 1 ? " Bericht" : " Berichte") : ""));
      zeile("Verlängerung · Penaltyschießen", mz.verlaengerung + " · " + mz.penalty);
      if (mz.torreich) zeile("Torreichstes Spiel", mz.torreich.z.tore_heim + ":" + mz.torreich.z.tore_gast + " · " + tag(mz.torreich), spielZiel(mz.torreich));
      if (mz.haertest && mz.haertest.wert) zeile("Meiste Strafminuten", mz.haertest.wert + " Min. · " + tag(mz.haertest), spielZiel(mz.haertest));
      platz.appendChild(g);
    }).catch(function (e) {
      platz.innerHTML = ""; kopfSetzen();
      platz.appendChild(kurzHinweis("Die Spielberichte ließen sich gerade nicht laden" + (e && e.message ? " (" + e.message + ")" : "") + "."));
    });
  }

  function zeigeArchiv(modus) {
    ansicht("archiv"); aktuell = null; window.scrollTo(0, 0);
    // Doppelt gesichert: auch der Schalter darf "alle" nur mit dem Recht
    var slug = profil && profil.slug, alle = modus === "alle" && archivErlaubt;
    var liste = el("archiv-liste"); liste.innerHTML = ""; liste.appendChild(skelettKarte(120)); el("archiv-zahlen").innerHTML = "";
    el("archiv-alle").checked = alle; el("archiv-person").classList.toggle("versteckt", !alle);
    el("archiv-unter").textContent = alle ? "alle Spiele aller Kollegen" : slug ? "alle deine Spiele, alle Saisons" : "erst deinen Namen wählen";
    if (!slug && !alle) { liste.innerHTML = ""; liste.appendChild(leerZustand("Wähle zuerst deinen Namen, dann stehen hier alle deine Spiele.", { label: "Namen wählen", fn: function () { zeigeAuswahl(false); location.hash = ""; } })); return; }
    var lauf = archivStand.lauf = {};
    // Der Schalter "alle Kollegen" ist fuer Betreiber und Obmaenner
    if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.darfAlleSpiele ? window.Mitglieder.darfAlleSpiele() : false; })
      .then(function (ja) { el("archiv-admin").classList.toggle("versteckt", !ja); }).catch(function () {});
    else el("archiv-admin").classList.add("versteckt");
    archivSpiele(slug, alle).then(function (spiele) {
      if (archivStand.lauf !== lauf) return;
      archivStand.spiele = spiele;
      archivStand.modus = modus;
      archivStand.geladen = true;
      // Filterlisten fuellen
      function fuellen(id, werte, leer) { var sel = el(id), alt = sel.value; sel.innerHTML = ""; var o0 = document.createElement("option"); o0.value = ""; o0.textContent = leer; sel.appendChild(o0); werte.forEach(function (w) { var o = document.createElement("option"); o.value = w[0]; o.textContent = w[1]; sel.appendChild(o); }); sel.value = werte.some(function (w) { return w[0] === alt; }) ? alt : ""; }
      var saisons = {}, ligen = {}, hallen = {}, personen = {};
      archivStand.spiele.forEach(function (s) { saisons[s.saison] = 1; if (s.liga) ligen[s.liga] = (ligen[s.liga] || 0) + 1; if (s.halle) hallen[s.halle] = (hallen[s.halle] || 0) + 1; s.besetzung.forEach(function (b) { if (b.slug) personen[b.slug] = b.name; }); });
      // Seit Fassung 354 eine Zeile Filterknoepfe: leer heisst er wie das,
      // was er filtert ("Liga"), gewaehlt traegt er den Wert und ist
      // hervorgehoben - "Alle Ligen" passte nicht viermal in eine Zeile.
      fuellen("archiv-saison", Object.keys(saisons).sort().reverse().map(function (x) { return [x, "Saison " + x]; }), "Saison");
      fuellen("archiv-liga", Object.keys(ligen).sort().map(function (x) { return [x, x + " (" + ligen[x] + ")"]; }), "Liga");
      fuellen("archiv-halle", Object.keys(hallen).sort(function (a, b) { return a.localeCompare(b, "de"); }).map(function (x) { return [x, x]; }), "Halle");
      if (alle) fuellen("archiv-person", Object.keys(personen).map(function (x) { return [x, personen[x]]; }).sort(function (a, b) { return a[1].localeCompare(b[1], "de"); }), "Kollege");
      archivChips();
      archivRendern();
      if (funktion("spielbericht") && sitzungVorhanden() && !berichteStand) berichteLaden().then(function () { if (archivStand.lauf === lauf) archivRendern(); });
    });
  }
  var archivAufschluesselung = null;
  function archivCsv(treffer, wer) {
    var zeilen = [["Datum", "Uhrzeit", "Saison", "Liga", "Begegnung", "Halle", "Rolle", "System", "Gespann"]];
    treffer.slice().reverse().forEach(function (s) {
      var d = new Date(s.beginn), ich = wer ? s.besetzung.filter(function (b) { return b.slug === wer; })[0] : null;
      zeilen.push([d.toLocaleDateString("de-DE"), uhr(d), s.saison || "", s.liga || "", s.paarung || "", s.halle || "", ich ? ich.rolle : "", s.system || s.besetzung.length || "", s.besetzung.filter(function (b) { return b.slug !== wer; }).map(function (b) { return b.name + (b.rolle && s.besetzung.length >= 3 ? " (" + b.rolle + ")" : ""); }).join(" / ")]);
    });
    var text = zeilen.map(function (z) { return z.map(function (f) { return '"' + String(f).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    var blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Archiv_" + (wer || "alle") + "_" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function archivTeilen(treffer, wer) {
    var text = treffer.slice().reverse().map(function (s) { var d = new Date(s.beginn), ich = wer ? s.besetzung.filter(function (b) { return b.slug === wer; })[0] : null; return datumKurz(d) + " " + uhr(d) + " " + (s.liga ? s.liga + ": " : "") + s.paarung + (s.halle ? " · " + s.halle : "") + (ich ? " (" + ich.rolle + ")" : ""); }).join("\n");
    var titel = treffer.length + " Spiele" + (wer && personMit(wer) ? " · " + personMit(wer).name : "");
    if (navigator.share) navigator.share({ title: titel, text: titel + "\n" + text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(titel + "\n" + text).then(function () { toast("Liste kopiert ✓", "gut"); }, function () { kopierBlatt("Liste", titel + "\n" + text); });
  }
  // Ein leeres Archiv und eine zu enge Filterung sehen gleich aus, sind
  // aber verschiedene Lagen: einmal hilft nur Warten, einmal ein Griff.
  // Wie bei den Aenderungen gilt das in beiden Designs - es ist Hilfe,
  // keine Gestaltung.
  function archivLeer(imArchiv, gefiltert) {
    // Wer waehrend des Ladens ins Suchfeld tippt, loest ein Rendern aus,
    // bevor etwas da ist. "Noch keine Spiele im Archiv" waere dann schlicht
    // gelogen - es weiss ja noch niemand.
    if (!archivStand.geladen) return leerZustand("Das Archiv wird noch geladen …");
    if (!imArchiv) return leerZustand("Noch keine Spiele im Archiv. Es füllt sich mit jedem stündlichen Lauf; esrw.de selbst zeigt nur wenige Tage.");
    if (!gefiltert) return leerZustand("Kein Spiel gefunden.");
    return leerZustand("Kein Treffer unter " + imArchiv + (imArchiv === 1 ? " Spiel" : " Spielen") + " im Archiv. Die Filter oben schränken die Liste ein.",
      { label: "Filter zurücksetzen", fn: function () { archivFilterSetzen({}); } });
  }
  function archivFilterStand() {
    return { q: el("archiv-suche").value.trim(), s: el("archiv-saison").value, l: el("archiv-liga").value, r: el("archiv-rolle").value, h: el("archiv-halle").value };
  }
  function archivFilterSetzen(f) {
    el("archiv-suche").value = f.q || ""; el("archiv-saison").value = f.s || ""; el("archiv-liga").value = f.l || "";
    el("archiv-rolle").value = f.r || ""; el("archiv-halle").value = f.h || "";
    archivRendern();
  }
  function archivChips() {
    var box = el("archiv-chips"); box.innerHTML = "";
    var vorlagen = []; try { vorlagen = JSON.parse(lesen("archiv-filter") || "[]"); } catch (e) {}
    var suchen = []; try { suchen = JSON.parse(lesen("archiv-suchen") || "[]"); } catch (e) {}
    vorlagen.forEach(function (v) {
      var c = document.createElement("span"); c.className = "chip"; c.textContent = v.name;
      c.title = "Antippen: anwenden · lange drücken: löschen";
      c.addEventListener("click", function () { archivFilterSetzen(v.f); });
      var weg = null, t = null;
      c.addEventListener("contextmenu", function (ev) { ev.preventDefault(); loeschen(); });
      c.addEventListener("touchstart", function () { t = setTimeout(loeschen, 600); }, { passive: true });
      ["touchend", "touchmove"].forEach(function (e2) { c.addEventListener(e2, function () { clearTimeout(t); }, { passive: true }); });
      function loeschen() {
        if (!gefragt(loeschen, this, arguments)("Filter „" + v.name + "“ löschen?")) return;
        schreiben("archiv-filter", JSON.stringify(vorlagen.filter(function (x) { return x !== v; }))); archivChips();
      }
      void weg; box.appendChild(c);
    });
    suchen.forEach(function (q) {
      var c = document.createElement("span"); c.className = "chip leise"; c.textContent = "„" + q + "“";
      c.addEventListener("click", function () { el("archiv-suche").value = q; archivRendern(); });
      box.appendChild(c);
    });
    var neu = document.createElement("button"); neu.type = "button"; neu.className = "textknopf archiv-merken"; neu.textContent = "+ Filter merken";
    neu.addEventListener("click", function () {
      var f = archivFilterStand();
      if (!f.q && !f.s && !f.l && !f.r && !f.h) { toast("Erst filtern, dann merken.", ""); return; }
      eingabeFrage({ titel: "Name für diesen Filter", ja: "Merken",
        eingabe: { wert: [f.l, f.r, f.s, f.q].filter(Boolean).join(" ") || "Mein Filter", max: 30,
                   pruefen: function (v) { return !!v.trim(); } } }).then(function (name) {
        if (!name || !name.trim()) return;
        vorlagen.push({ name: name.trim().slice(0, 30), f: f });
        schreiben("archiv-filter", JSON.stringify(vorlagen.slice(-8))); archivChips(); toast("Filter gemerkt.", "gut");
      });
    });
    box.appendChild(neu);
    var fs = archivFilterStand();
    archivChipsZeigen(!!(fs.q || fs.s || fs.l || fs.r || fs.h));
  }
  // Fassung 354: "+ Filter merken" erst, wenn es etwas zu merken gibt, und
  // ohne gemerkte Filter und Suchen bleibt die Zeile ganz weg - bis 353
  // stand dort allein der Knopf und schob die Liste 54 px nach unten.
  function archivChipsZeigen(gefiltert) {
    var box = el("archiv-chips"), neu = box.querySelector(".archiv-merken");
    if (neu) neu.hidden = !gefiltert;
    box.hidden = !box.querySelector(".chip") && !gefiltert;
  }
  // Geht die Filterzeile rechts weiter, laeuft sie dort aus - sonst sah
  // man von vier Filtern nur zwei und wusste nichts von den anderen.
  function archivReiheRand() {
    var reihe = document.querySelector("#archiv .archiv-selects"); if (!reihe) return;
    // Am letzten Feld gemessen, nicht an scrollWidth - das zaehlt das
    // Polster am Ende mit und blendete aus, obwohl alles zu sehen war.
    function messen() {
      var r = reihe.getBoundingClientRect(), l = reihe.lastElementChild && reihe.lastElementChild.getBoundingClientRect();
      reihe.classList.toggle("mehr-rechts", !!l && l.right > r.right - 2);
    }
    if (!reihe._rand) { reihe._rand = true; reihe.addEventListener("scroll", messen, { passive: true }); window.addEventListener("resize", messen); }
    messen();
  }
  function archivSucheMerken(q) {
    q = (q || "").trim(); if (q.length < 3) return;
    var l = []; try { l = JSON.parse(lesen("archiv-suchen") || "[]"); } catch (e) {}
    l = [q].concat(l.filter(function (x) { return x !== q; })).slice(0, 3);
    schreiben("archiv-suchen", JSON.stringify(l)); archivChips();
  }
  function archivRendern() {
    var liste = el("archiv-liste"); liste.innerHTML = "";
    var altBk = el("archiv").querySelector(".balken.karte"); if (altBk) altBk.remove();
    var slug = profil && profil.slug, alle = archivStand.modus === "alle";
    var f = ohneZeichen(el("archiv-suche").value), sn = el("archiv-saison").value, lg = el("archiv-liga").value, rl = el("archiv-rolle").value, hl = el("archiv-halle").value, ps = alle ? el("archiv-person").value : "";
    var wer = alle ? (ps || null) : slug;
    var treffer = archivStand.spiele.filter(function (s) {
      if (sn && s.saison !== sn) return false;
      if (lg && s.liga !== lg) return false;
      if (hl && s.halle !== hl) return false;
      if (wer && !s.besetzung.some(function (b) { return b.slug === wer; })) return false;
      if (rl) { var ich = wer ? s.besetzung.filter(function (b) { return b.slug === wer; })[0] : null; if (ich ? ich.rolle !== rl : !s.besetzung.some(function (b) { return b.rolle === rl; })) return false; }
      if (f && ohneZeichen((s.liga || "") + " " + s.paarung + " " + (s.halle || "") + " " + s.besetzung.map(function (b) { return b.name; }).join(" ")).indexOf(f) < 0) return false;
      return true;
    });
    // Kennzahlen
    var z = el("archiv-zahlen"); z.innerHTML = "";
    var rollen = {}, km = 0, hsr = 0;
    treffer.forEach(function (s) { var ich = wer ? s.besetzung.filter(function (b) { return b.slug === wer; })[0] : null; if (ich) rollen[ich.rolle] = (rollen[ich.rolle] || 0) + 1; });
    var hallenN = Object.keys(treffer.reduce(function (o, s) { if (s.halle) o[s.halle] = 1; return o; }, {})).length;
    var gefiltert = !!(f || sn || lg || rl || hl);
    // Fassung 368: eine Zeile statt drei Kacheln. Jeder Teil klappt weiter
    // seine Aufschluesselung auf.
    var rollenText = ["HSR", "LSR", "SR"].filter(function (r) { return rollen[r]; }).map(function (r) { return rollen[r] + " × " + r; }).join(" · ");
    var kollegenN = wer ? 0 : Object.keys(treffer.reduce(function (o, s) { s.besetzung.forEach(function (b) { if (b.slug) o[b.slug] = 1; }); return o; }, {})).length;
    (treffer.length ? [[treffer.length + (treffer.length === 1 ? " Spiel" : " Spiele"), "liga", "Spiele je Liga"],
     [hallenN + (hallenN === 1 ? " Halle" : " Hallen"), "halle", "Spiele je Halle"],
     [wer ? rollenText : kollegenN + (kollegenN === 1 ? " Kollege" : " Kollegen"), "partner", wer ? "Gespannpartner" : "Spiele je Kollege"]] : [])
    .forEach(function (p) {
      if (!p[0]) return;
      var k = document.createElement("button"); k.type = "button"; k.className = archivAufschluesselung === p[1] ? "an" : "";
      k.title = p[2] + " anzeigen"; k.setAttribute("aria-expanded", archivAufschluesselung === p[1] ? "true" : "false");
      k.textContent = amStueck(p[0]);
      k.addEventListener("click", function () { archivAufschluesselung = archivAufschluesselung === p[1] ? null : p[1]; archivRendern(); });
      z.appendChild(k);
    });
    // Aufschluesselung als Balken (Ligen, Hallen, Gespannpartner)
    if (archivAufschluesselung) {
      var zaehl = {}, titel = { liga: "Spiele je Liga", halle: "Spiele je Halle", partner: wer ? "Gespannpartner" : "Spiele je Kollege" }[archivAufschluesselung];
      treffer.forEach(function (s) {
        if (archivAufschluesselung === "liga") zaehl[s.liga || "ohne Liga"] = (zaehl[s.liga || "ohne Liga"] || 0) + 1;
        else if (archivAufschluesselung === "halle") zaehl[s.halle || "unbekannt"] = (zaehl[s.halle || "unbekannt"] || 0) + 1;
        else s.besetzung.forEach(function (b) { if (b.slug !== wer && b.name) zaehl[b.name] = (zaehl[b.name] || 0) + 1; });
      });
      var paare = Object.keys(zaehl).map(function (k) { return [k, zaehl[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 12);
      var bk = balken(titel, paare); if (bk) { bk.style.marginTop = "10px"; z.parentNode.insertBefore(bk, z.nextSibling); z._aufschl = bk; }
    }
    // Was einschraenkt, ist hervorgehoben: in der schmalen Filterzeile
    // stuende sonst "U17 Oberliga" genauso da wie "Alle Ligen".
    ["archiv-saison", "archiv-liga", "archiv-rolle", "archiv-halle", "archiv-person"].forEach(function (id) {
      var e = el(id); if (e) e.classList.toggle("an", !!e.value);
    });
    archivReiheRand();
    archivChipsZeigen(gefiltert);
    // Export der gefilterten Liste - seit Fassung 354 unter der Liste; oben
    // stand er zwischen Zahlen und Spielen und schob die Spiele unter den Rand.
    var ex = document.createElement("div"); ex.className = "zweit archiv-export";
    var c1 = document.createElement("button"); c1.type = "button"; c1.textContent = "CSV"; c1.addEventListener("click", function () { archivCsv(treffer, wer); }); ex.appendChild(c1);
    var c2 = document.createElement("button"); c2.type = "button"; c2.className = "knopf-zeichen";
    c2.appendChild(ikone("i-teilen"));
    c2.appendChild(document.createTextNode(navigator.share ? "Liste teilen" : "Liste kopieren"));
    c2.addEventListener("click", function () { archivTeilen(treffer, wer); }); ex.appendChild(c2);
    if (!treffer.length) { liste.appendChild(archivLeer(archivStand.spiele.length, gefiltert)); return; }
    var monat = null, box = null, n = 0, jetzt = new Date();
    // Ticketabrisse (Extra): nur das eigene Archiv - "alle Spiele aller
    // Kollegen" sind keine Andenken und Tausende Zeilen lang
    var alsTicket = extraAn("tickets") && !alle;
    liste.classList.toggle("als-tickets", alsTicket);
    treffer.forEach(function (s) {
      var d = new Date(s.beginn), m = d.getFullYear() + "-" + d.getMonth();
      if (m !== monat) {
        monat = m; var h = document.createElement("div"); h.className = "archiv-monat"; var l = document.createElement("span"); l.textContent = d.toLocaleDateString("de-DE", { month: "long", year: "numeric" }); h.appendChild(l);
        var anz = treffer.filter(function (x) { var dd = new Date(x.beginn); return dd.getFullYear() + "-" + dd.getMonth() === m; }).length; var r = document.createElement("span"); r.textContent = anz + (anz === 1 ? " Spiel" : " Spiele"); h.appendChild(r);
        liste.appendChild(h); box = document.createElement("div"); box.className = "karte archiv-liste"; liste.appendChild(box);
      }
      // Frueher war nur ein Link, was im Datenfenster stand - alles
      // Aeltere liess sich nicht oeffnen. Die Spielseite holt sich
      // fehlende Spiele jetzt selbst aus dem Archiv.
      var zl = document.createElement("a"); zl.className = "zeile"; zl.href = "#spiel/" + encodeURIComponent(s.kennung);
      // Was noch kommt, steht schon im Archiv (das Datenfenster reicht in
      // die Zukunft) - blasser und mit Marke, damit es nicht wie gepfiffen aussieht.
      var kommt = d > jetzt;
      if (kommt) zl.classList.add("kommt");
      if (s.liga) { zl.style.setProperty("--liga-linie", ligaFarbe(s.liga).punkt); zl.classList.add("mit-liga"); }
      var dt = document.createElement("span"); dt.className = "datum"; dt.textContent = wochentag[d.getDay()] + " " + ("0" + d.getDate()).slice(-2) + "."; var sm0 = document.createElement("small"); sm0.textContent = uhr(d); dt.appendChild(sm0); zl.appendChild(dt);
      var ich = wer ? s.besetzung.filter(function (b) { return b.slug === wer; })[0] : null;
      // Fassung 368: die Paarung steht fuer sich, Liga und Halle klein
      // darunter. Das eigene Gespann steht auf der Spielseite.
      var tx = document.createElement("span"); tx.className = "text"; var b1 = document.createElement("b"); paarungSetzen(b1, s.paarung); tx.appendChild(b1);
      if (kommt) { var km = document.createElement("span"); km.className = "archiv-kommt"; km.textContent = "kommt"; b1.appendChild(document.createTextNode(" ")); b1.appendChild(km); }
      var erg = !kommt && berichteStand && funktion("spielbericht") ? berichteStand[s.kennung] : null;
      if (erg) {
        var es = document.createElement("span"), sieg = siegerSeite(erg);
        es.className = "archiv-endstand" + (sieg ? " sieg-" + sieg : ""); es.textContent = endstandText(erg);
        if (sieg) es.title = sieg === "heim" ? "Heimsieg" : "Auswärtssieg";
        b1.appendChild(document.createTextNode(" ")); b1.appendChild(es);
      }
      var mit = s.besetzung.filter(function (b) { return b.slug !== wer; }).map(function (b) { return b.name.split(",")[0]; }).join(", ");
      var sm = document.createElement("small"); sm.textContent = amStueck([s.liga, s.halle || "Halle unbekannt", alle ? mit : "", s.manuell ? "vom Betreiber" : ""].filter(Boolean).join(" · ")); tx.appendChild(sm); zl.appendChild(tx);
      var ro = document.createElement("span"); ro.className = "archiv-rolle"; ro.textContent = ich ? ich.rolle : (s.system >= 3 ? s.system + "er" : "2er"); zl.appendChild(ro);
      if (alsTicket) {
        if (s.liga) zl.style.setProperty("--liga-ton", ligaTon(s.liga));
        var tn = document.createElement("small"); tn.className = "ticket-nr"; tn.textContent = "Nr. " + spielNr(s.kennung); tx.appendChild(tn);
      }
      box.appendChild(zl); n++;
    });
    liste.appendChild(ex);
  }

  // ------------------------------------------------ Aenderungsprotokoll
  // Filter, Sortierung und Suche liegen im Geraet - sie sollen beim naechsten
  // Besuch noch stehen, gehoeren aber nicht ins Konto.
  var AEND_NAMEN = { neu: "Neu", geaendert: "Geändert", gespann: "Gespann", entfallen: "Abgesetzt", korrektur: "Korrektur", abgesagt: "Abgesagt", angelegt: "Angelegt" };
  var AEND_ARTEN = [["alle", "Alles"], ["neu", "Neu"], ["geaendert", "Geändert"], ["gespann", "Gespann"], ["entfallen", "Abgesetzt"], ["betreiber", "Betreiber"]];
  // Was oben steht und was darunter. Die stuendliche Datei nennt in
  // "text" das Spiel und in "was" die Aenderung - fuer die Anzeige
  // gilt die umgekehrte Reihenfolge: erst was los ist, dann wo.
  // Wo es nichts zu vergleichen gibt (neu, abgesetzt), traegt die Art
  // selbst den Satz.
  var AEND_SATZ = { neu: "Neue Einteilung", entfallen: "Spiel entfällt", gespann: "Gespann geändert" };
  function aendZerlegen(e) {
    var spiel = e.text || "";
    var was = (e.was || "").trim();
    // Die Pipeline schreibt manchmal den ganzen Satz in "was", und der
    // faengt dann mit dem Spiel an - das stuende sonst zweimal da.
    if (was && spiel && was.indexOf(spiel) === 0) was = was.slice(spiel.length).replace(/^[\s:\u2013-]+/, "");
    was = was.replace(/Anstoß/g, "Bully");
    return { aenderung: was || AEND_SATZ[e.art] || "Geändert", spielText: spiel };
  }
  var aendFilter = null, aendDaten = null, aendGesehen = 0;
  function aendFilterLesen() {
    if (aendFilter) return aendFilter;
    aendFilter = { wer: "meine", art: "alle", tage: 14, sort: "neu", suche: "", person: "" };
    try { var g = JSON.parse(lesen("aenderungen-filter") || "{}"); Object.keys(g || {}).forEach(function (k) { if (k in aendFilter) aendFilter[k] = g[k]; }); } catch (e) {}
    aendFilter.suche = "";
    if (!(profil && profil.slug)) aendFilter.wer = "alle";
    return aendFilter;
  }
  function aendFilterMerken() {
    var f = aendFilterLesen();
    schreiben("aenderungen-filter", JSON.stringify({ wer: f.wer, art: f.art, tage: f.tage, sort: f.sort, person: f.person || "" }));
  }
  function aendArt(e) { return e.art === "korrektur" || e.art === "abgesagt" || e.art === "angelegt" ? "betreiber" : e.art; }

  function zeigeAenderungen() {
    ansicht("aenderungen"); aktuell = null; window.scrollTo(0, 0);
    var f = aendFilterLesen();
    aendGesehen = parseInt(lesen("aenderungen-gesehen") || "0", 10) || 0;
    aendKopfBauen();
    var ziel = el("aenderungen-liste"); ziel.innerHTML = ""; ziel.appendChild(skelettKarte(90));
    Promise.all([holeProtokoll().catch(function () { return []; }), alleZeilen("spiel_korrekturen?select=kennung,halle,beginn,treffpunkt,hinweis,abgesagt,von,geaendert&order=kennung").catch(function () { return []; })])
      .then(function (r) {
        var eintraege = [];
        function spielZu(kennung) { return kennung ? (daten.spiele || []).filter(function (x) { return kennungVon(x) === kennung; })[0] : null; }
        // Fassung 348: dieselbe Aenderung steht im Protokoll einmal je
        // eingeteilter Person. Unter "Alle Kollegen" kam ein verlegtes
        // Spiel so dreimal untereinander - jetzt einmal, mit allen Namen.
        var gleich = {};
        (r[0] || []).forEach(function (e) {
          var rolle = aendRolle(e.text), name = aendName(e.name);
          var schl = [e.stand, e.kennung || aendOhneRolle(e.text), e.art, e.was || "", JSON.stringify(e.felder || [])].join("|");
          var da = gleich[schl];
          if (da) {
            if (da.slugs.indexOf(e.slug) < 0) { da.slugs.push(e.slug); da.namen.push(name); da.rollen.push(rolle); da.wer = da.namen.join(", "); }
            return;
          }
          var s = spielZu(e.kennung);
          var zerlegt = aendZerlegen(e);
          // "was" wandert nach oben und steht deshalb nicht noch einmal
          // klein darunter; die Felder mit Vorher/Nachher bleiben.
          var neu = { zeit: e.stand, art: e.art, titel: e.text, wer: name, quelle: e.quelle || "",
            aenderung: zerlegt.aenderung, spielText: zerlegt.spielText,
            halle: e.art === "neu" ? (e.halle || "") : "", felder: e.felder || null, was: null, weiter: !!e.weiter,
            href: s ? "#spiel/" + encodeURIComponent(kennungVon(s)) : "#" + e.slug, slug: e.slug,
            slugs: [e.slug], namen: [name], rollen: [rolle], kennung: e.kennung || null,
            spiel: s ? new Date(s.beginn).getTime() : spielZeitAus(e.kennung) };
          gleich[schl] = neu; eintraege.push(neu);
        });
        (r[1] || []).forEach(function (k) {
          var s = spielZu(k.kennung);
          var teile = []; if (k.abgesagt) teile.push("abgesagt"); if (k.halle) teile.push("Halle: " + k.halle); if (k.beginn) teile.push("Bully " + uhr(new Date(k.beginn)) + " Uhr"); if (k.treffpunkt) teile.push("Treffpunkt " + uhr(new Date(k.treffpunkt)) + " Uhr"); if (k.hinweis) teile.push(k.hinweis);
          // Nur das Gespann geaendert (Spiel abgegeben): das steht schon als
          // Wechsel im Protokoll, leer hiess es "Vom Betreiber korrigiert"
          if (!teile.length) return;
          var d = s ? new Date(s.beginn) : (k.beginn ? new Date(k.beginn) : null);
          // Zuerst stand hier das Spiel und ganz am Ende, hinter einem
          // Doppelpunkt, was sich geaendert hat - also das, wofuer man die
          // Seite aufschlaegt. "spielText" traegt die Kennzeichnung des
          // Spiels, "titel" die Aenderung; welche Zeile welche wird,
          // entscheidet aendZeile().
          var spielText = s ? datumKurz(d) + " " + uhr(d) + " · " + (s.liga ? s.liga + ": " : "") + s.paarung
                            : (k.kennung.split("|")[1] || k.kennung);
          eintraege.push({ zeit: k.geaendert, art: k.abgesagt ? "abgesagt" : "korrektur",
            titel: spielText + ": " + teile.join(", "),
            aenderung: teile.join(", "), spielText: spielText,
            wer: "Betreiber" + (k.von ? " (" + k.von + ")" : ""), href: s ? "#spiel/" + encodeURIComponent(kennungVon(s)) : null,
            spiel: d ? d.getTime() : 0 });
        });
        betreiber.spiele.forEach(function (z) {
          var d = new Date(z.beginn);
          eintraege.push({ zeit: z.angelegt, art: "angelegt",
            titel: datumKurz(d) + " " + uhr(d) + " · " + (z.liga ? z.liga + ": " : "") + z.paarung + (z.halle ? " · " + z.halle : ""),
            aenderung: "Spiel angelegt",
            spielText: datumKurz(d) + " " + uhr(d) + " · " + (z.liga ? z.liga + ": " : "") + z.paarung + (z.halle ? " · " + z.halle : ""),
            wer: "Betreiber" + (z.von ? " (" + z.von + ")" : ""), was: z.besetzung && z.besetzung.length ? "Gespann: " + z.besetzung.map(function (b) { return b.name; }).join(", ") : "",
            href: "#spiel/" + encodeURIComponent("m:" + z.id), spiel: d.getTime() });
        });
        eintraege = eintraege.filter(function (e) { return !!e.zeit; });
        aendDaten = eintraege;
        aendKopfBauen(); aendRendern();
        // Erst nach dem Rendern merken, damit "neu seit dem letzten Besuch"
        // diesmal noch zu sehen ist.
        schreiben("aenderungen-gesehen", String(Date.now()));
      });
  }
  // Ohne Spiel in den Daten: die Kennung faengt mit dem Datum an
  function spielZeitAus(kennung) { var t = kennung && Date.parse(String(kennung).split("|")[0]); return t || 0; }

  function aendMeins(e) {
    if (!(profil && profil.slug)) return true;
    if (e.slugs) return e.slugs.indexOf(profil.slug) >= 0;
    if (e.slug) return e.slug === profil.slug;
    var kz = e.href && e.href.indexOf("#spiel/") === 0 ? decodeURIComponent(e.href.slice(7)) : null;
    var sp = kz && (daten.spiele || []).filter(function (x) { return kennungVon(x) === kz; })[0];
    return !!(sp && (sp.besetzung || []).some(function (b) { return b.slug === profil.slug; }));
  }
  function aendGefiltert(ohneArt) {
    var f = aendFilterLesen(), grenze = Date.now() - f.tage * 86400000;
    var suche = f.suche.trim().toLowerCase();
    return (aendDaten || []).filter(function (e) {
      if (new Date(e.zeit).getTime() < grenze) return false;
      if (f.wer === "meine" && !aendMeins(e)) return false;
      if (f.wer === "alle" && f.person && (e.slugs ? e.slugs.indexOf(f.person) < 0 : e.slug !== f.person)) return false;
      if (!ohneArt && f.art !== "alle" && aendArt(e) !== f.art) return false;
      if (suche) {
        var heu = (e.titel + " " + (e.wer || "") + " " + (e.was || "") + " " +
          (e.felder || []).map(function (x) { return x.feld + " " + x.vorher + " " + x.nachher; }).join(" ")).toLowerCase();
        if (heu.indexOf(suche) < 0) return false;
      }
      return true;
    });
  }

  // Laeuft die Reihe seitwaerts weiter? Dann nach rechts ausblenden,
  // wie es .mg-untertabs im Mitgliederbereich tut.
  //
  // Zweimal gemessen: einmal sofort und einmal gleich danach. Beim
  // ersten Aufbau steht die Breite oft noch auf null, weil die Ansicht
  // in diesem Augenblick noch versteckt ist. requestAnimationFrame
  // waere der uebliche Platz dafuer, laeuft aber nicht, solange die
  // Seite im Hintergrund liegt - dann bliebe der Hinweis fuer immer
  // aus, und das ist genau der Fall, wenn man die App aufweckt.
  function rollhinweis(e) {
    if (!e) return;
    function messen() { e.classList.toggle("rollt", e.scrollWidth > e.clientWidth + 1); }
    messen();
    setTimeout(messen, 0);
  }
  function aendKopfBauen() {
    var kopf = el("aenderungen-kopf"); if (!kopf) return;
    var f = aendFilterLesen();
    kopf.innerHTML = "";
    // Wer: nur sinnvoll, wenn ein Profil gewaehlt ist
    if (profil && profil.slug) {
      var wer = document.createElement("div"); wer.className = "filterchips";
      [["meine", "Meine Spiele"], ["alle", "Alle Kollegen"]].forEach(function (c) {
        var b = document.createElement("button"); b.type = "button"; b.className = "filterknopf" + (f.wer === c[0] ? " aktiv" : ""); b.textContent = c[1];
        b.addEventListener("click", function () { f.wer = c[0]; aendFilterMerken(); aendKopfBauen(); aendRendern(); });
        wer.appendChild(b);
      });
      kopf.appendChild(wer);
      rollhinweis(wer);
    }
    // Art mit Zahlen - was es nicht gibt, steht auch nicht da
    var zahlen = {}; aendGefiltert(true).forEach(function (e) { var a = aendArt(e); zahlen[a] = (zahlen[a] || 0) + 1; zahlen.alle = (zahlen.alle || 0) + 1; });
    var arten = document.createElement("div"); arten.className = "filterchips";
    AEND_ARTEN.forEach(function (a) {
      if (!zahlen[a[0]] && a[0] !== "alle" && f.art !== a[0]) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "filterknopf" + (f.art === a[0] ? " aktiv" : "");
      b.appendChild(document.createTextNode(a[1]));
      var z = document.createElement("i"); z.textContent = zahlen[a[0]] || 0; b.appendChild(z);
      b._art = a[0];
      b.addEventListener("click", function () { f.art = a[0]; aendFilterMerken(); aendKopfBauen(); aendRendern(); });
      arten.appendChild(b);
    });
    kopf.appendChild(arten);
    rollhinweis(arten);
    // Zeitraum, Sortierung, Person und Suche standen alle offen da - mehr
    // Bedienung als Inhalt. Jetzt liegen sie hinter einem Aufklapper, der
    // sagt, was gerade eingestellt ist.
    var mehr = document.createElement("details");
    mehr.className = "tausch aend-mehr";
    mehr.open = !!(f.suche || f.person || f.tage !== 14 || f.sort !== "neu");
    var msum = document.createElement("summary");
    var teile = [];
    if (f.tage !== 14) teile.push(f.tage === 1 ? "24 Stunden" : f.tage + " Tage");
    if (f.sort !== "neu") teile.push(f.sort === "alt" ? "Älteste oben" : "Nach Spieltag");
    if (f.person) teile.push("eine Person");
    if (f.suche) teile.push("Suche „" + f.suche + "“");
    msum.textContent = teile.length ? "Filter: " + teile.join(" · ") : "Zeitraum, Sortierung, Suche";
    mehr.appendChild(msum);
    kopf.appendChild(mehr);
    // Zeitraum, Sortierung, Suche
    var zeile = document.createElement("div"); zeile.className = "filterzeile";
    function wahl(wert, punkte, fn) {
      var s = document.createElement("select");
      punkte.forEach(function (p) { var o = document.createElement("option"); o.value = String(p[0]); o.textContent = p[1]; if (String(p[0]) === String(wert)) o.selected = true; s.appendChild(o); });
      s.addEventListener("change", function () { fn(s.value); aendFilterMerken(); aendKopfBauen(); aendRendern(); });
      return s;
    }
    zeile.appendChild(wahl(f.tage, [[1, "24 Stunden"], [3, "3 Tage"], [7, "7 Tage"], [14, "14 Tage"]], function (v) { f.tage = parseInt(v, 10); }));
    zeile.appendChild(wahl(f.sort, [["neu", "Neueste oben"], ["alt", "Älteste oben"], ["spieltag", "Nach Spieltag"]], function (v) { f.sort = v; }));
    mehr.appendChild(zeile);
    // Bei "Alle Kollegen": auf eine Person eingrenzen
    if (f.wer === "alle") {
      var namen = {};
      (aendDaten || []).forEach(function (e) {
        if (e.slugs) e.slugs.forEach(function (sl, i) { if (sl && e.namen[i]) namen[sl] = e.namen[i]; });
        else if (e.slug && e.wer) namen[e.slug] = e.wer;
      });
      var slugs = Object.keys(namen).sort(function (a, b) { return namen[a].localeCompare(namen[b], "de"); });
      if (slugs.length > 1) {
        var wz = document.createElement("div"); wz.className = "filterzeile";
        wz.appendChild(wahl(f.person || "", [["", "Alle Kollegen"]].concat(slugs.map(function (sl) { return [sl, namen[sl]]; })),
          function (v) { f.person = v; }));
        mehr.appendChild(wz);
      }
    }
    var such = document.createElement("div"); such.className = "filterzeile";
    var si = document.createElement("input"); si.type = "search"; si.placeholder = "Name, Halle, Verein"; si.value = f.suche; si.className = "aend-suche";
    si.addEventListener("input", function () { f.suche = si.value; aendZahlen(); aendRendern(); });
    such.appendChild(si);
    // Was gerade gefiltert ist, laesst sich weitergeben - fuer die Gruppe oder
    // den Obmann, ohne Screenshot.
    var kn = document.createElement("button"); kn.type = "button"; kn.className = "filterknopf"; kn.style.flex = "none";
    kn.appendChild(ikone("i-teilen"));
    kn.appendChild(document.createTextNode(navigator.share ? "Teilen" : "Kopieren"));
    kn.addEventListener("click", aendTeilen);
    such.appendChild(kn);
    mehr.appendChild(such);
  }

  // Tagesueberschrift: "Heute", "Gestern" oder das Datum - aber nie beides
  function tagKopf(d) { var t = tagTitel(d); return t[1] ? t[0] + " · " + datumKurz(d) : t[0]; }
  function aendTeilen() {
    var liste = aendGefiltert(false);
    if (!liste.length) { toast("Nichts zum Weitergeben.", "warn"); return; }
    var text = liste.map(function (e) {
      var d = new Date(e.zeit);
      var was = e.felder && e.felder.length
        ? e.felder.map(function (x) { return feldName(x.feld) + ": " + x.vorher + " → " + x.nachher; }).join(", ")
        : (e.was || "");
      return (AEND_NAMEN[e.art] || e.art) + " · " + e.titel + (was ? "\n   " + was : "") + "\n   " + datumKurz(d) + " " + uhr(d) + " Uhr";
    }).join("\n");
    var titel = liste.length + (liste.length === 1 ? " Änderung" : " Änderungen");
    if (navigator.share) navigator.share({ title: titel, text: titel + "\n" + text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(titel + "\n" + text).then(function () { toast("Liste kopiert ✓", "gut"); }, function () { kopierBlatt("Liste", titel + "\n" + text); });
  }
  function aendZahlen() {
    var kopf = el("aenderungen-kopf"); if (!kopf) return;
    var zahlen = {}; aendGefiltert(true).forEach(function (e) { var a = aendArt(e); zahlen[a] = (zahlen[a] || 0) + 1; zahlen.alle = (zahlen.alle || 0) + 1; });
    Array.prototype.forEach.call(kopf.querySelectorAll(".filterknopf"), function (b) {
      var i = b.querySelector("i"); if (i && b._art) i.textContent = zahlen[b._art] || 0;
    });
  }
  function aendRendern() {
    var ziel = el("aenderungen-liste"); if (!ziel) return;
    var f = aendFilterLesen();
    ziel.innerHTML = "";
    var liste = aendGefiltert(false);
    if (!liste.length) {
      var alles = (aendDaten || []).length;
      ziel.appendChild(leerZustand(
        alles ? "Mit diesen Filtern ist nichts dabei." : "In den letzten 14 Tagen hat sich nichts geändert.",
        alles ? { label: "Filter zurücksetzen", fn: function () { aendFilter = { wer: profil && profil.slug ? "meine" : "alle", art: "alle", tage: 14, sort: "neu", suche: "", person: "" }; aendFilterMerken(); aendKopfBauen(); aendRendern(); } }
              : { label: "Zum Spielplan", href: "#plan" }));
      return;
    }
    // Nach Spieltag: was noch kommt zuerst (naechstes Spiel oben), Vergangenes
    // danach - und ohne erkennbaren Spieltag ganz unten.
    if (f.sort === "spieltag") liste.sort(function (a, b) {
      var jetzt = Date.now(), av = a.spiel || 0, bv = b.spiel || 0;
      var ar = av ? (av >= jetzt ? 0 : 1) : 2, br = bv ? (bv >= jetzt ? 0 : 1) : 2;
      if (ar !== br) return ar - br;
      if (ar === 0) return av - bv;
      return bv - av || (a.zeit < b.zeit ? 1 : -1);
    });
    else liste.sort(function (a, b) { return f.sort === "alt" ? (a.zeit < b.zeit ? -1 : 1) : (a.zeit < b.zeit ? 1 : -1); });
    // Fassung 348: oben in einem Satz, was los war - "2 neu eingeteilt ·
    // 1 verlegt" statt "3 Einträge sind neu"
    var neue = liste.filter(function (e) { return aendGesehen && new Date(e.zeit).getTime() > aendGesehen; });
    if (neue.length) {
      var hin = document.createElement("div"); hin.className = "aend-neu-hinweis karte";
      var hb = document.createElement("b"); hb.textContent = "Neu seit deinem letzten Besuch"; hin.appendChild(hb);
      var hs = document.createElement("span"); hs.textContent = aendZusammenfassung(neue); hin.appendChild(hs);
      ziel.appendChild(hin);
    } else {
      var ub = document.createElement("div"); ub.className = "aend-ueberblick";
      ub.textContent = (f.tage === 1 ? "In 24 Stunden: " : "In " + f.tage + " Tagen: ") + aendZusammenfassung(liste);
      ziel.appendChild(ub);
    }
    var gruppe = null, box = null, imTag = {}, huellen = [];
    liste.forEach(function (e, nr) {
      var d = new Date(e.zeit);
      var titel, schluessel;
      if (f.sort === "spieltag") {
        var sd = e.spiel ? new Date(e.spiel) : null;
        schluessel = sd ? sd.toDateString() : "ohne";
        titel = sd ? "Spieltag " + tagKopf(sd) : "Ohne Spieltag";
      } else { schluessel = d.toDateString(); titel = tagKopf(d); }
      if (schluessel !== gruppe) {
        gruppe = schluessel; imTag = {};
        var hh = document.createElement("div"); hh.className = "protokoll-tag"; hh.textContent = titel; ziel.appendChild(hh);
        box = document.createElement("div"); box.className = "karte protokoll"; ziel.appendChild(box);
      }
      // Wird dasselbe Spiel an einem Tag mehrfach geaendert, standen hier
      // drei fast gleiche Zeilen untereinander. Jetzt steht die erste da,
      // der Rest dahinter in einem Aufklapper.
      var k = e.href || ("x" + nr);
      if (imTag[k]) { imTag[k].weitere.push(e); return; }
      var zeileEl = aendZeile(e, d);
      var huelle = { zeile: zeileEl, eintrag: e, weitere: [] };
      imTag[k] = huelle; huellen.push(huelle);
      box.appendChild(zeileEl);
    });
    huellen.forEach(function (hu) {
      if (!hu.weitere.length || !hu.zeile.parentNode) return;
      var det = document.createElement("details"); det.className = "aend-weitere";
      var sum = document.createElement("summary");
      sum.textContent = hu.weitere.length === 1 ? "eine weitere Änderung an diesem Spiel"
                                                : hu.weitere.length + " weitere Änderungen an diesem Spiel";
      det.appendChild(sum);
      hu.weitere.forEach(function (e2) { det.appendChild(aendZeile(e2, new Date(e2.zeit))); });
      hu.zeile.parentNode.insertBefore(det, hu.zeile.nextSibling);
    });
    gesehenAusListe(huellen.map(function (hu) { return hu.eintrag; }));
  }

  // Fassung 348: die Aenderungen in Klartext. Oben, was passiert ist
  // ("Spiel verlegt"), darunter jede Aenderung mit Vorher und Nachher und
  // dem Abstand ("1 Std. 30 Min. spaeter"), dann das Spiel mit seinem
  // Abstand zu heute ("morgen", "vorbei") und fuer wen. Vorher stand eine
  // Marke "GEAENDERT" und der Satz aus der Pipeline - was genau anders
  // ist, musste man sich aus den Feldern zusammensuchen.
  var AEND_IKONE = { neu: "i-plus", angelegt: "i-plus", geaendert: "i-swap", gespann: "i-users", entfallen: "i-x", abgesagt: "i-x", korrektur: "i-shield" };
  var AEND_FELD_TITEL = { "Bully": "Spiel verlegt", "Anstoß": "Spiel verlegt", "Datum": "Spiel verlegt", "Halle": "Andere Halle", "Treffpunkt": "Neuer Treffpunkt",
    "Rolle": "Andere Rolle", "Gespann": "Gespann geändert", "Ansetzung": "Paarung geändert" };
  // "Sa 12.12. 17:00 Uhr – HSR · LL · A – B": die Rolle steht vorn und
  // gilt nur fuer die eine Person, deren Eintrag es ist
  function aendRolle(text) { var m = String(text || "").match(/ \u2013 (HSR|LSR|SR) \u00b7 /); return m ? m[1] : ""; }
  function aendOhneRolle(text) { return String(text || "").replace(/ \u2013 (HSR|LSR|SR) \u00b7 /, " \u2013 "); }
  // "Mustermann, Max" -> "Max Mustermann"
  function aendName(n) {
    n = String(n || "");
    var i = n.indexOf(",");
    return i > 0 ? (n.slice(i + 1).trim() + " " + n.slice(0, i).trim()).trim() : n;
  }
  // Bis Fassung 374 hiess das Feld im Protokoll Anstoss (mit sz); die alten
  // Eintraege bleiben, angezeigt wird Bully.
  function feldName(n) { return n === "Anstoß" ? "Bully" : String(n || ""); }
  function dauerKurz(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + " Std." + (m ? " " + m + " Min." : "") : m + " Min.";
  }
  function aendFeldText(f) {
    var v = String((f && f.vorher) || ""), n = String((f && f.nachher) || ""), plus = "";
    var uv = v.match(/^(\d{1,2}):(\d{2}) Uhr$/), un = n.match(/^(\d{1,2}):(\d{2}) Uhr$/);
    if (uv && un) {
      var d = (+un[1] * 60 + +un[2]) - (+uv[1] * 60 + +uv[2]);
      if (d) plus = dauerKurz(Math.abs(d)) + (d > 0 ? " später" : " früher");
      v = v.replace(/ Uhr$/, "");
    }
    var dv = v.match(/^(\d{2})\.(\d{2})\.(\d{4})$/), dn = n.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (dv && dn) {
      var t = Math.round((Date.UTC(+dn[3], dn[2] - 1, +dn[1]) - Date.UTC(+dv[3], dv[2] - 1, +dv[1])) / 86400000);
      if (t) plus = (Math.abs(t) === 1 ? "1 Tag" : Math.abs(t) + " Tage") + (t > 0 ? " später" : " früher");
    }
    return { feld: feldName(f && f.feld), vorher: v, nachher: n, plus: plus };
  }
  function aendUeberschrift(e) {
    if (e.art === "neu") return "Neu eingeteilt" + (e.rollen && e.rollen.length === 1 && e.rollen[0] ? " als " + e.rollen[0] : "");
    if (e.art === "entfallen") return e.weiter ? "Nicht mehr eingeteilt" : "Spiel abgesetzt";
    if (e.art === "abgesagt") return "Spiel abgesagt";
    if (e.art === "angelegt") return "Spiel nachgetragen";
    if (e.art === "gespann") return "Gespann geändert";
    var f = e.felder || [];
    var namen = f.map(function (x) { return x.feld; });
    if (namen.indexOf("Datum") >= 0 || namen.indexOf("Bully") >= 0 || namen.indexOf("Anstoß") >= 0) return "Spiel verlegt";
    if (f.length) return AEND_FELD_TITEL[f[0].feld] || f[0].feld + " geändert";
    if (e.art === "korrektur") return "Vom Betreiber korrigiert";
    var a = String(e.aenderung || "");
    return a ? a.charAt(0).toUpperCase() + a.slice(1) : "Geändert";
  }
  // Abstand des Spiels zu heute. Drei Stunden nach Anstoss ist es vorbei.
  function aendAbstand(ms, jetzt) {
    if (!ms) return null;
    jetzt = jetzt || Date.now();
    if (ms < jetzt - 3 * 3600000) return { text: "vorbei", art: "vorbei" };
    var h = new Date(jetzt); h.setHours(0, 0, 0, 0);
    var t = new Date(ms); t.setHours(0, 0, 0, 0);
    var d = Math.round((t - h) / 86400000);
    if (d <= 0) return { text: "heute", art: "bald" };
    if (d === 1) return { text: "morgen", art: "bald" };
    return { text: "in " + d + " Tagen", art: "" };
  }
  function aendKategorie(e) {
    if (e.art === "neu" || e.art === "angelegt") return "neu";
    if (e.art === "entfallen" && e.weiter) return "raus";
    if (e.art === "entfallen" || e.art === "abgesagt") return "weg";
    if ((e.felder || []).some(function (f) { return f.feld === "Bully" || f.feld === "Anstoß" || f.feld === "Datum"; })) return "verlegt";
    return "anders";
  }
  function aendZusammenfassung(liste) {
    var z = {};
    (liste || []).forEach(function (e) { var k = aendKategorie(e); z[k] = (z[k] || 0) + 1; });
    var teile = [["neu", "neu eingeteilt"], ["verlegt", "verlegt"], ["weg", "abgesetzt"], ["raus", "nicht mehr dabei"], ["anders", "geändert"]]
      .filter(function (p) { return z[p[0]]; }).map(function (p) { return z[p[0]] + " " + p[1]; });
    return teile.length ? teile.join(" · ") : "nichts";
  }
  function aendFuer(e) {
    if (!e.slugs) return e.wer || "";
    var mein = profil && profil.slug, ich = false, andere = [];
    e.slugs.forEach(function (sl, i) {
      if (sl && sl === mein) { ich = true; return; }
      andere.push(e.namen[i] + (e.rollen[i] ? " (" + e.rollen[i] + ")" : ""));
    });
    var kurz = andere.slice(0, 3).join(", ") + (andere.length > 3 ? " und " + (andere.length - 3) + " weitere" : "");
    if (ich) return andere.length ? "für dich und " + kurz : "für dich";
    return kurz ? "für " + kurz : "";
  }
  function aendZeitText(d) {
    var min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min >= 0 && min < 60) return min < 2 ? "gerade eben" : "vor " + min + " Min.";
    if (min >= 60 && min < 360) return "vor " + Math.round(min / 60) + " Std.";
    return amStueck(uhr(d) + " Uhr");
  }
  function aendZeile(e, d) {
    var z = document.createElement(e.href ? "a" : "div"); z.className = "zeile aend-zeile art-" + e.art;
    if (e.href) z.href = e.href;
    if (aendGesehen && d.getTime() > aendGesehen) z.classList.add("frisch");
    var ab = aendAbstand(e.spiel);
    if (ab && ab.art === "vorbei") z.classList.add("vorbei");
    var ik = document.createElement("span"); ik.className = "aend-ikone"; ik.appendChild(ikone(AEND_IKONE[e.art] || "i-swap")); z.appendChild(ik);
    var txt = document.createElement("span"); txt.className = "aend-text";
    var kopf = document.createElement("b"); kopf.className = "aend-was"; kopf.textContent = aendUeberschrift(e); txt.appendChild(kopf);
    var felder = (e.felder || []).map(aendFeldText);
    felder.forEach(function (f) {
      var zl = document.createElement("span"); zl.className = "aend-feld";
      var nm = document.createElement("span"); nm.className = "aend-feld-name"; nm.textContent = f.feld; zl.appendChild(nm);
      if (f.vorher) {
        var s1 = document.createElement("s"); s1.textContent = f.vorher; zl.appendChild(s1);
        zl.appendChild(document.createTextNode("→"));
      }
      var b1 = document.createElement("b"); b1.textContent = f.nachher; zl.appendChild(b1);
      if (f.plus) { var pl = document.createElement("small"); pl.className = "aend-plus"; pl.textContent = f.plus; zl.appendChild(pl); }
      txt.appendChild(zl);
    });
    if (!felder.length) {
      var zusatz = e.was || (e.art === "korrektur" || e.art === "abgesagt" ? String(e.aenderung || "").replace(/^abgesagt(, )?/, "") : "");
      if (zusatz) { var w = document.createElement("span"); w.className = "aend-feld"; w.textContent = zusatz; txt.appendChild(w); }
    }
    if (e.spielText) {
      var wo = document.createElement("span"); wo.className = "aend-wo";
      wo.appendChild(document.createTextNode(amStueck(aendOhneRolle(e.spielText))));
      if (ab) { var st = document.createElement("span"); st.className = "aend-status " + ab.art; st.textContent = ab.text; wo.appendChild(document.createTextNode(" ")); wo.appendChild(st); }
      txt.appendChild(wo);
    }
    var sm = document.createElement("small"); sm.className = "aend-meta";
    sm.textContent = [aendFuer(e), e.quelle ? "vom " + e.quelle : "", e.halle, aendZeitText(d)].filter(Boolean).join("\u00a0· ");
    txt.appendChild(sm); z.appendChild(txt);
    return z;
  }
  // ---- "Gesehen" im Gespann (Fassung 356, Tabelle spiel_gesehen v82)
  //
  // Wird ein Spiel verlegt, will man wissen, ob die Kollegen es wissen.
  // Es zaehlt, was Zeit oder Ort betrifft - eine andere Rolle geht nur
  // den an, der sie hat. Vermerkt wird nur, was die App wirklich gezeigt
  // hat: die Spielseite, eine sichtbare Zeile der Aenderungen oder das
  // Banner, wenn es genau diese eine Aenderung nennt.
  var GESEHEN_FELDER = ["Datum", "Bully", "Anstoß", "Treffpunkt", "Halle"];
  function istVerlegung(e) {
    return !!e && e.art === "geaendert" && (e.felder || []).some(function (f) { return GESEHEN_FELDER.indexOf(f.feld) >= 0; });
  }
  // Die juengste Verlegung: ihr Stand, was anders ist und wen sie betrifft.
  // Wer erst danach ins Gespann kam, kennt nur die neue Zeit und fehlt hier.
  function letzteVerlegung(pl, kennung) {
    var v = null;
    (pl || []).forEach(function (e) {
      if (!kennung || e.kennung !== kennung || !e.stand || !istVerlegung(e)) return;
      var t = new Date(e.stand).getTime();
      if (!v || t > v.zeit) v = { stand: e.stand, zeit: t, slugs: [], felder: e.felder };
      if (t === v.zeit && v.slugs.indexOf(e.slug) < 0) v.slugs.push(e.slug);
    });
    return v;
  }
  function gesehenStand(v, zeilen, besetzung) {
    return (besetzung || []).filter(function (b) { return b.slug && v.slugs.indexOf(b.slug) >= 0; }).map(function (b) {
      var z = (zeilen || []).filter(function (x) { return x.slug === b.slug && new Date(x.stand).getTime() >= v.zeit; })[0];
      return { slug: b.slug, name: b.name, am: z ? z.gesehen_am : null };
    });
  }
  // liste: [{ kennung, stand, gespann }]. Was schon gemeldet ist, merkt
  // sich das Geraet - sonst schriebe jeder Blick auf die Seite.
  function gesehenVermerken(liste) {
    if (!sitzungVorhanden() || !profil || !profil.slug || !funktion("gespann")) return Promise.resolve(false);
    var schon = {}, ich = profil.slug;
    try { schon = JSON.parse(lesen("gesehen-gemeldet") || "{}") || {}; } catch (e) {}
    var offen = (liste || []).filter(function (e) {
      var s = schon[ich + "|" + e.kennung];
      return e.kennung && e.stand && !(s && new Date(s).getTime() >= new Date(e.stand).getTime());
    });
    if (!offen.length) return Promise.resolve(true);
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.gesehenMelden(offen, ich) : false; })
      .then(function (ok) {
        if (!ok) return false;
        // Aelter als das Protokoll reicht, braucht es niemand mehr
        var grenze = Date.now() - 20 * 86400000, neu = {};
        Object.keys(schon).forEach(function (k) { if (new Date(schon[k]).getTime() > grenze) neu[k] = schon[k]; });
        offen.forEach(function (e) { neu[ich + "|" + e.kennung] = e.stand; });
        schreiben("gesehen-gemeldet", JSON.stringify(neu));
        return true;
      }).catch(function () { return false; });
  }
  function gesehenBlock(v, andere) {
    var box = document.createElement("div"); box.className = "gesehen-block";
    var alle = andere.every(function (p) { return p.am; });
    var kopf = document.createElement("b"); kopf.className = "gesehen-kopf";
    kopf.textContent = alle ? "Alle kennen die Änderung" : "Wer kennt die Änderung schon?"; box.appendChild(kopf);
    var was = document.createElement("small"); was.className = "gesehen-was";
    was.textContent = v.felder.map(function (f) { var x = aendFeldText(f); return x.feld + " " + (x.vorher ? x.vorher + " → " : "") + x.nachher; }).join(" · ");
    box.appendChild(was);
    var h0 = new Date(); h0.setHours(0, 0, 0, 0);
    andere.forEach(function (p) {
      var z = document.createElement("div"); z.className = "gesehen-zeile" + (p.am ? " ja" : "");
      var i = document.createElement("i"); i.setAttribute("aria-hidden", "true"); i.textContent = p.am ? "✓" : ""; z.appendChild(i);
      var n = document.createElement("span"); n.textContent = aendName(p.name); z.appendChild(n);
      var w = document.createElement("small"), d = p.am && new Date(p.am);
      w.textContent = d ? "gesehen " + (d >= h0 ? "heute" : datumKurz(d)) + " " + uhr(d) : "noch nicht gesehen"; z.appendChild(w);
      box.appendChild(z);
    });
    var f = document.createElement("small"); f.className = "gesehen-fuss";
    f.textContent = (alle ? "" : "Wer die App nicht nutzt, bleibt hier offen. ") + "Dein Gespann sieht auch, wann du sie gesehen hast.";
    box.appendChild(f);
    return box;
  }
  function gesehenZeigen(karte, kennung, besetzung) {
    var ich = profil.slug;
    holeProtokoll().then(function (pl) {
      var v = letzteVerlegung(pl, kennung);
      if (!v || v.slugs.indexOf(ich) < 0 || !karte.isConnected) return;
      return gesehenVermerken([{ kennung: kennung, stand: v.stand, gespann: besetzung.map(function (b) { return b.slug; }) }])
        .then(function () { return ladeMitglieder(); }).then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function () { return window.Mitglieder.gesehenLaden(kennung, ich); })
        .then(function (zeilen) {
          if (!zeilen || !karte.isConnected) return;
          var andere = gesehenStand(v, zeilen, besetzung).filter(function (p) { return p.slug !== ich; });
          if (andere.length) karte.appendChild(gesehenBlock(v, andere));
        });
    }).catch(function () {});
  }
  // Fuer die Aenderungsseite und das Banner: was dort zu lesen stand.
  // Gemeldet wird nur die juengste Verlegung eines Spiels - steht (bei
  // "Aelteste zuerst") eine aeltere da, kennt man die geltende Zeit nicht.
  function gesehenAusListe(eintraege) {
    if (!profil || !profil.slug) return;
    gesehenVermerken(eintraege.map(function (e) {
      if (!e.kennung || !istVerlegung(e) || (e.slugs || []).indexOf(profil.slug) < 0) return null;
      var v = letzteVerlegung(protokollDaten, e.kennung);
      if (!v || new Date(e.zeit).getTime() !== v.zeit) return null;
      var s = spielAusDaten(e.kennung);
      if (!s || new Date(s.beginn) < new Date()) return null;
      return { kennung: e.kennung, stand: e.zeit, gespann: (s.besetzung || []).map(function (b) { return b.slug; }) };
    }).filter(Boolean));
  }
  function spielAusDaten(kennung) {
    return kennung ? (daten.spiele || []).filter(function (x) { return kennungVon(x) === kennung; })[0] || null : null;
  }
  // Fassung 349: eine Aenderung am eigenen Spiel steht oben auf der
  // Startseite, bis man die Aenderungsseite gesehen oder das Banner
  // weggetippt hat. Bisher stand sie nur als Zahl am Knopf im Spielplan -
  // wer den Push verpasste, sah eine Verlegung erst am Spieltag.
  function aendBanner(ziel) {
    if (!sitzungVorhanden() || !profil || !profil.slug || gesperrtFuerMich("#aenderungen")) return;
    var platz = document.createElement("div"); ziel.insertBefore(platz, ziel.firstChild);
    holeProtokoll().then(function (pl) {
      var gesehen = parseInt(lesen("aenderungen-gesehen") || "0", 10) || 0;
      var jetzt = Date.now(), grenze = Math.max(gesehen, jetzt - 7 * 86400000);
      var meine = (pl || []).filter(function (e) {
        if (e.slug !== profil.slug || !e.stand || new Date(e.stand).getTime() <= grenze) return false;
        // Die Kennung traegt den ersten Termin. Nach einer Verlegung auf
        // spaeter ist der laengst vorbei, das Spiel aber nicht.
        var sp = spielAusDaten(e.kennung), t = sp ? new Date(sp.beginn).getTime() : spielZeitAus(e.kennung);
        return !t || t > jetzt - 3 * 3600000;
      });
      if (!meine.length || !platz.isConnected) return;
      var e = meine[0], eins = meine.length === 1;
      var a = document.createElement("a"); a.className = "aend-banner karte art-" + (eins ? e.art : "geaendert"); a.href = "#aenderungen";
      var ik = document.createElement("span"); ik.className = "aend-ikone"; ik.appendChild(ikone(eins ? (AEND_IKONE[e.art] || "i-swap") : "i-swap")); a.appendChild(ik);
      var t = document.createElement("span"); t.className = "aend-banner-text";
      var b = document.createElement("b");
      b.textContent = eins ? aendUeberschrift({ art: e.art, felder: e.felder, rollen: [aendRolle(e.text)] }) : meine.length + " Änderungen an deinen Spielen";
      t.appendChild(b);
      var sm = document.createElement("small");
      sm.textContent = eins
        ? [aendOhneRolle(e.text)].concat((e.felder || []).map(function (f) { var x = aendFeldText(f); return x.feld + " " + (x.vorher ? x.vorher + " → " : "") + x.nachher; })).join(" · ")
        : aendZusammenfassung(meine);
      t.appendChild(sm); a.appendChild(t);
      var zu = document.createElement("button"); zu.type = "button"; zu.className = "aend-banner-zu";
      zu.setAttribute("aria-label", "Gesehen, ausblenden"); zu.textContent = "×";
      zu.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        schreiben("aenderungen-gesehen", String(Date.now()));
        // Nur wenn das Banner die Aenderung selbst nannte, nicht bei
        // "3 Änderungen an deinen Spielen"
        if (eins) gesehenAusListe([{ art: e.art, felder: e.felder, kennung: e.kennung, zeit: e.stand, slugs: [e.slug] }]);
        if (a.parentNode) a.parentNode.removeChild(a);
      });
      a.appendChild(zu);
      platz.appendChild(a);
      // Extra "Torlampe": eine neue Einteilung schaltet sie ein, einmal.
      // Danach bleibt sie dunkel am Banner, bis es weggetippt ist.
      var neue = meine.filter(function (x) { return x.art === "neu" || x.art === "angelegt"; });
      if (neue.length) mitExtra("lampe", function (E) {
        if (!a.isConnected) return;
        var st = Math.max.apply(null, neue.map(function (x) { return new Date(x.stand).getTime(); }));
        E.lampe(a, ik, { schluessel: String(st), frisch: st > (parseInt(lesen("lampe-gezeigt") || "0", 10) || 0),
          gezeigt: function () { schreiben("lampe-gezeigt", String(st)); } });
      });
    }).catch(function () {});
  }
  // Fassung 349: Abstand eines kommenden Spiels als kurze Pille - bis
  // zwei Wochen voraus, danach sagt das Datum genug
  function abstandText(ms, jetzt) {
    if (!ms) return null;
    var h0 = new Date(jetzt || Date.now()); h0.setHours(0, 0, 0, 0);
    var t = new Date(ms); t.setHours(0, 0, 0, 0);
    var d = Math.round((t - h0) / 86400000);
    if (d < 0 || d > 13) return null;
    return { tage: d, text: d === 0 ? "heute" : d === 1 ? "morgen" : "in " + d + " Tagen" };
  }
  function abstandPille(s, beginn, ohneBald) {
    if (s.vergangen) return null;
    var a = abstandText(beginn.getTime());
    if (!a || (ohneBald && a.tage < 2)) return null;
    var p = document.createElement("span"); p.className = "abstand-pille" + (a.tage < 2 ? " bald" : ""); p.textContent = a.text;
    return p;
  }
  function skelettKarte(hoehe) { var d = document.createElement("div"); d.className = "skelett-karte"; d.style.height = hoehe + "px"; return d; }

  // ---------------------------------------------------------- Anleitung
  //
  // Die Schritte entstehen beim Oeffnen, nicht einmal fest: ein Schritt
  // ueber die Tauschboerse hat nichts zu suchen, wenn sie aus ist. Das
  // fuenfte Feld eines Schritts ist der Funktionsschluessel, den er
  // braucht; fehlt es, gilt der Schritt immer.
  // Was man sich einrichten kann - als Angebot, nicht als Aufgabe.
  // Genannt wird nur, was der Betreiber freigeschaltet hat: ein
  // Angebot, das es gar nicht gibt, aergert mehr, als es hilft.
  function tourAngebote() {
    var z = ["• Kalender: deine Spiele wandern von allein in den " + kalenderName()
             + ", mit Wecker zum Treffpunkt. Auf „Start“."];
    if (funktion("push")) z.push("• Push: die App meldet sich, wenn sich etwas ändert, am Spieltag und zur Abfahrt.");
    if (funktion("abrechnung")) z.push("• Deine Anschrift: einmal eintragen, dann rechnet die App Kilometer und Vergütung von selbst und schreibt die Rechnung.");
    if (funktion("telefon") || funktion("gespann")) z.push("• Telefonnummer und Bild: sehen nur angemeldete Kollegen, damit man dich vor dem Spiel erreicht.");
    return z;
  }
  function tourBauen(name) {
    var android = istAndroid();
    // Vier Schritte fuer den ersten Besuch. Wer zum ersten Mal
    // hereinschaut, will wissen, was das hier ist und was er tun muss
    // - nicht alles, was die App kann. Das Ausfuehrliche steht unter
    // Mehr -> Anleitung.
    var kurz = [
      ["i-home", "Deine Einteilungen",
       "Alle deine Spiele von esrw.de: Halle, Treffpunkt, Route und Gespann. Immer aktuell, auch ohne Netz."],
      ["i-users", "Tippe auf deinen Namen",
       "Unten in der Liste. Danach zeigt „Start“ deine Spiele.\nÄndern kannst du das jederzeit über den Kreis oben rechts."],
      ["i-cal", "Aufs Handy holen",
       appAblegen().charAt(0).toUpperCase() + appAblegen().slice(1)
         + ". Dann liegt sie wie jede andere App auf dem Bildschirm und geht auch ohne Netz auf."],
      ["i-check", "Wenn du magst",
       "Nichts davon ist Pflicht. Deine Einteilungen siehst du auch so.\n\n"
         + tourAngebote().join("\n")
         + "\n\nAlles einzeln an- und abschaltbar.",
       "#einstellungen", "Zu den Einstellungen"],
      ["i-mehr", "Fertig",
       "Unten findest du Start, Spielplan, Kollegen und Mehr.\nAusführlicher steht alles unter Mehr → Anleitung."]
    ];
    var ausfuehrlich = [
      ["i-home", "Willkommen bei der ESRW App", "Diese App zeigt dir deine Schiedsrichter-Einteilungen von esrw.de, immer aktuell, mit Halle, Treffpunkt, Route und Gespann. Ein paar kurze Schritte, dann bist du startklar."],
      ["i-users", "Deinen Namen wählen", "Tippe unten in der Liste auf deinen Namen. Das ist dein Profil auf diesem Gerät, „Start“ zeigt dann deine Spiele.\nKollegen ansehen geht jederzeit über die Lupe oben."],
      ["i-cal", "Kalender abonnieren", "Auf „Start“ steht ganz unten die Zeile „Kalender“: „Im Kalender abonnieren“ legt ein Abo im " + kalenderName() + " an. Neue oder geänderte Spiele kommen von allein aufs Handy, mit Wecker zum Treffpunkt.\nWas im Termin steht und wann der Wecker klingelt, stellst du dort unter „Anpassen“ selbst ein.", "#", "Zur Startseite"],
      ["i-bell", "Als App und Push", appAblegen().charAt(0).toUpperCase() + appAblegen().slice(1) + ". Danach unter Einstellungen „Push einschalten“: dann meldet sich die App bei neuen und geänderten Einteilungen, am Spieltag und zur Abfahrt.", "#einstellungen", "Zu den Einstellungen", "push"],
      ["i-key", "Konto (freiwillig)", "Mit Konto gibt es " + funktionsText([["abrechnung", "Abrechnung (km und Vergütung automatisch)"], ["notizen", "Spielmappe"], ["checkliste", "Checkliste"], ["info", "Ankündigungen"], ["push", "Push auf allen Geräten"]], "und") + ". Der Betreiber schaltet dich frei.", "#mitglieder", "Konto anlegen"],
      ["i-mehr", "Wo ist was", "Start: nächstes Spiel und deine Spiele · Spielplan: alle Spiele, Filter, Woche/Monat" + (funktion("abrechnung") ? " · Abrechnung" : "") + " · Mehr: " + funktionsText([["info", "Info"], ["statistik", "Statistik"], ["notizen", "Spielmappe"], [null, "Einstellungen"]]) + ".\nDiese Anleitung findest du jederzeit unter Mehr → Anleitung."]
    ];
    var konto = [
      ["i-check", "Konto angelegt ✓", funktionsText([["abrechnung", "Abrechnung"], ["notizen", "Spielmappe"], ["checkliste", "Checkliste"], ["push", "Push"]], "und") + " gehen sofort."
        + (funktionsWorte([["tausch", "Tauschbörse"], ["frei", "Verfügbarkeit"], ["hallen", "Hallen-Hinweise"], ["gespann", "Kontakte"]]).length
           ? " " + funktionsText([["tausch", "Tauschbörse"], ["frei", "Verfügbarkeit"], ["hallen", "Hallen-Hinweise"], ["gespann", "Kontakte"]], "und")
             + " schaltet der Betreiber nach der Freischaltung frei. Du bekommst das hier zu sehen." : "")],
      ["i-bell", "Push einschalten", "Unter Einstellungen → Push: Änderungen an deinen Spielen, Spieltag-Erinnerung mit Wetter, Abfahrt, Termine, Wochenvorschau. Wann die Erinnerung kommt, stellst du selbst ein. Die App muss dafür auf dem Home-Bildschirm liegen.", "#einstellungen", "Push einschalten", "push"],
      ["i-euro", "Abrechnung", "Jedes Spiel bekommt km und Vergütung von selbst. Am Jahresende gibt es unter „Weitere Werkzeuge“ den Jahresabschluss mit dem Netto, das Fahrtenbuch und die CSV fürs Finanzamt. Melden musst du nichts.\nDie Heimatadresse dafür trägst du im Konto ein (oben rechts auf dein Bild tippen).", "#mitglieder/abrechnung", "Zur Abrechnung", "abrechnung"],
      ["i-route", "Die Spielseite", "Ein Tipp auf ein Spiel: Route, Teilen, „In Kalender“" + (funktion("wetter") ? ", Wetter" : "") + ", Abfahrtszeit"
        + (funktion("checkliste") ? ", Checkliste" : "") + (funktion("chat") ? ", Gespann-Notizen" + (funktion("push") ? " (mit Push an die Kollegen)" : "") : "")
        + (funktion("mitfahren") ? ", Fahrgemeinschaft" : "") + (funktion("notizen") ? " und deine private Notiz" : "") + "."],
      ["i-swap", "Tausch und Verfügbarkeit", "Wenn freigeschaltet: Gesuche einstellen, Kollegen finden, die frei sind, Angebote annehmen."
        + (funktion("frei") ? " Unter Verfügbarkeit trägst du Sperrtage ein." : "") + " Der Radar auf Start zeigt dann passende offene Spiele.", null, null, "tausch"],
      ["i-sun", "Alles anpassbar", "Einstellungen → Startseite: welche Bausteine auf „Start“ stehen. Bereiche, die du nicht brauchst, blendest du aus. Schrift, Farbe und Karten-App wandern mit dem Konto auf jedes Gerät.", "#einstellungen", "Einstellungen öffnen"],
      ["i-bell", "Info und Termine", "Ankündigungen vom Betreiber unter Mehr → Info. Termine (Lehrgang, Sitzung) kannst du zu- oder absagen; am Vortag kommt eine Erinnerung.", "#mitglieder/info", "Zu Info", "info"]
    ];
    // Der erste Besuch bekommt die kurze Fassung, "Mehr -> Anleitung"
    // die vollstaendige - dort schlaegt man nach, hier faengt man an.
    var nachlesen = [["i-buch", "Alles zum Nachlesen",
      "Die ausführliche Anleitung gibt es auch als eigene Seite, Kapitel für Kapitel, zum Nachlesen und zum Weiterschicken an Kollegen: www.esrw.app/tutorial",
      "tutorial/", "Anleitung öffnen"]];
    var roh = name === "alles" ? ausfuehrlich.concat(konto, nachlesen)
            : name === "konto" ? konto
            : kurz;
    return roh.filter(function (sch) { return !sch[5] || funktion(sch[5]); });
  }
  // Anleitung und Filterblatt sperren beide das Scrollen. Mit einem
  // gemeinsamen body.style.overflow nahm das zweite Zugehen dem ersten die
  // Sperre weg - die Seite rollte hinter dem offenen Dialog mit.
  var scrollSperren = {};
  function scrollSperre(wer, an) {
    if (an) scrollSperren[wer] = 1; else delete scrollSperren[wer];
    document.body.style.overflow = Object.keys(scrollSperren).length ? "hidden" : "";
  }
  // Ein Blatt, das ueber allem liegt, muss auch den Fokus nehmen.
  // Gemessen: vom Filterknopf bis zur ersten Einstellung im offenen
  // Blatt waren es 64-mal Tab - quer durch die Spielliste, die der
  // Hintergrund gerade verdeckt. Die Anleitung versprach sogar
  // aria-modal="true", waehrend der Fokus auf dem body stand.
  //
  // Beim Oeffnen also hinein, beim Schliessen zurueck, und dazwischen
  // bleibt Tab im Blatt. Ohne die Schleife laeuft man hinten heraus
  // und bedient blind, was man nicht sieht.
  var blattOffen = null, blattZurueck = null;
  function blattTabbar(wurzel) {
    var sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return [].slice.call(wurzel.querySelectorAll(sel)).filter(function (e) {
      var r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }
  function blattTaste(ev) {
    if (ev.key !== "Tab" || !blattOffen) return;
    var liste = blattTabbar(blattOffen);
    if (!liste.length) return;
    var erst = liste[0], letzt = liste[liste.length - 1];
    // Der Fokus kann ausserhalb stehen, wenn das Blatt gerade erst
    // aufging oder ein Knopf darin verschwunden ist - dann zurueck an
    // den Anfang, statt die Schleife ins Leere laufen zu lassen.
    if (!blattOffen.contains(document.activeElement)) { ev.preventDefault(); erst.focus(); return; }
    if (ev.shiftKey && document.activeElement === erst) { ev.preventDefault(); letzt.focus(); }
    else if (!ev.shiftKey && document.activeElement === letzt) { ev.preventDefault(); erst.focus(); }
  }
  function blattFokus(blatt, an) {
    if (an) {
      blattZurueck = document.activeElement;
      blattOffen = blatt;
      document.addEventListener("keydown", blattTaste, true);
      // Erst nach dem Aufblenden: ein Element ohne Hoehe laesst sich
      // nicht fokussieren, und die Blaetter fahren herein.
      setTimeout(function () {
        if (blattOffen !== blatt) return;
        var z = blattTabbar(blatt)[0];
        if (z) z.focus();
      }, 60);
    } else {
      if (blattOffen !== blatt) return;
      blattOffen = null;
      document.removeEventListener("keydown", blattTaste, true);
      // Nur zurueckgeben, wenn es den Ausloeser noch gibt - sonst
      // springt die Seite an eine Stelle, die nicht mehr da ist. Der
      // body selbst ist kein Ziel: er "enthaelt" sich nicht, und ein
      // Fokus auf ihm ist dasselbe wie gar keiner.
      if (blattZurueck && blattZurueck !== document.body && document.body.contains(blattZurueck)) blattZurueck.focus();
      else if (blatt.contains(document.activeElement)) document.activeElement.blur();
      blattZurueck = null;
    }
  }
  var tourSchritte = [], tourPos = 0, tourName = "";
  function tourOeffnen(name) {
    tourSchritte = tourBauen(name);
    if (!tourSchritte.length) return;
    tourName = name; tourPos = 0; tourZeigen(); el("tour").classList.remove("versteckt"); scrollSperre("tour", true);
    blattFokus(el("tour"), true);
  }
  function tourSchliessen() {
    blattFokus(el("tour"), false);
    el("tour").classList.add("versteckt"); scrollSperre("tour", false);
    if (tourName === "start" || tourName === "alles") schreiben("tour-start", "1");
    if (tourName === "konto" || tourName === "alles") schreiben("tour-konto", "1");
    // Mit ins Konto, sonst faengt das naechste Geraet wieder von vorne an
    if (sitzungVorhanden()) einstellungenSync();
  }
  function tourZeigen() {
    var s = tourSchritte[tourPos], sym = el("tour-symbol"); sym.innerHTML = ""; sym.appendChild(ikone(s[0]));
    el("tour-schritt").textContent = "Anleitung · " + (tourPos + 1) + " von " + tourSchritte.length;
    el("tour-titel").textContent = s[1]; el("tour-text").textContent = s[2];
    var ak = el("tour-aktion"); ak.innerHTML = "";
    if (s[3]) { var a = document.createElement("a"); a.href = s[3]; a.textContent = s[4]; a.appendChild(document.createTextNode(" ›")); a.addEventListener("click", function () { tourSchliessen(); }); ak.appendChild(a); }
    var p = el("tour-punkte"); p.innerHTML = ""; tourSchritte.forEach(function (_, i) { var d = document.createElement("i"); if (i === tourPos) d.className = "aktiv"; p.appendChild(d); });
    el("tour-zurueck").disabled = tourPos === 0;
    el("tour-weiter").textContent = tourPos === tourSchritte.length - 1 ? "Fertig" : "Weiter";
  }
  el("tour-weiter").addEventListener("click", function () { if (tourPos < tourSchritte.length - 1) { tourPos++; tourZeigen(); } else tourSchliessen(); });
  el("tour-zurueck").addEventListener("click", function () { if (tourPos > 0) { tourPos--; tourZeigen(); } });
  el("tour-weg").addEventListener("click", tourSchliessen);
  el("tour").addEventListener("click", function (ev) { if (ev.target === el("tour")) tourSchliessen(); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !el("tour").classList.contains("versteckt")) tourSchliessen(); });
  function tourWennNeu(versuch) {
    if (!el("tour").classList.contains("versteckt")) return;
    if (lesen("tour-start") || (profil && profil.slug)) return;
    // Wer angemeldet ist, bekommt die Antwort aus dem Konto - erst darauf
    // warten. Sonst stand die Anleitung auf jedem neuen Geraet wieder da,
    // obwohl man sie laengst weggeklickt hatte.
    // Nach fuenf Sekunden ohne Antwort nicht laenger warten: lieber einmal
    // zu viel erklaert als eine Anleitung, die nie aufgeht.
    versuch = versuch || 0;
    if (sitzungVorhanden() && !kontoEinstellungenDa && versuch < 10) {
      setTimeout(function () { tourWennNeu(versuch + 1); }, 500);
      return;
    }
    setTimeout(function () { if (lesen("tour-start")) return; tourOeffnen("start"); }, 700);
  }
  // Nach der Registrierung: auf die Startseite, mit einem Wort dazu, was
  // noch fehlt. Sonst landet man in einem Bereich, der noch leer ist.
  document.addEventListener("mg-wartet", function () {
    location.hash = "";
    // Erst nach dem Aufbau der Startseite einhaengen - sonst raeumt sie den
    // Hinweis gleich wieder weg.
    setTimeout(wartehinweisZeigen, 250);
  });
  function wartehinweisZeigen() {
    // Die Startseite ist der Bereich "detail" mit der Hauptspalte darin
    var ziel = document.querySelector("#detail .spalte-haupt"); if (!ziel) return;
    var alt = el("wartehinweis"); if (alt) alt.remove();
    var d = document.createElement("div");
    d.className = "hinweis warn"; d.id = "wartehinweis";
    d.appendChild(ikone("i-lock"));
    var t = document.createElement("span");
    var b = document.createElement("b"); b.textContent = "Dein Konto steht.";
    t.appendChild(b);
    var danach = funktionsText([[null, "Einteilungen"], ["telefon", "Kollegen"], ["tausch", "Tausch"],
      ["frei", "Verfügbarkeit"], ["hallen", "Hallen-Hinweise"]], "und");
    var schon = funktionsText([["abrechnung", "Abrechnung"], ["notizen", "Spielmappe"], ["checkliste", "Checkliste"]], "und");
    t.appendChild(document.createTextNode(" Jetzt schaltet der Betreiber dich frei. Danach siehst du " + danach + ". "
      + (schon ? schon + " kannst du schon benutzen." : "")));
    d.appendChild(t);
    ziel.insertBefore(d, ziel.firstChild);
    window.scrollTo(0, 0);
  }
  // Fassung 341: die Konto-Anleitung geht nur auf Start auf. Sie kam, sobald
  // das Profil geladen war - wer zuerst auf "Abrechnung" tippte, bekam sechs
  // Schritte ueber den Pflichthinweis "Bevor es losgeht" gelegt. Auf einer
  // anderen Seite wartet sie, bis man wieder auf Start ist.
  var kontoTourWartet = false;
  function kontoTourWennStart() {
    if (lesen("tour-konto") || !sitzungVorhanden() || !el("tour").classList.contains("versteckt")) return;
    if (location.hash && location.hash !== "#") { kontoTourWartet = true; return; }
    kontoTourWartet = false;
    // Steht "Erste Schritte" da, bietet die Zeile den Rundgang selbst an -
    // zwei Dinge auf einmal waren zu viel fuer den ersten Besuch.
    if (el("aufgaben-liste").querySelector('[data-aufgabe="einrichtung"]')) return;
    tourOeffnen("konto");
  }
  window.addEventListener("hashchange", function () { if (kontoTourWartet) setTimeout(kontoTourWennStart, 500); });
  document.addEventListener("mg-neu-konto", function () { setTimeout(kontoTourWennStart, 600); });
  document.addEventListener("mg-profil", function () { setTimeout(kontoTourWennStart, 900); });

  function diagnoseText() {
    return Object.keys(diagnose).map(function (k) { return k + ": " + diagnose[k]; }).join("\n");
  }
  var diagnose = {};
  // Sperrseite: sagt, was fehlt, und fuehrt zur Anmeldung - kein stilles
  // Umleiten, sonst sucht man den Fehler bei sich.
  var GESPERRT_NAMEN = { archiv: ["Archiv", "alle deine Spiele über alle Saisons, mit Filtern und Export"],
    statistik: ["Statistik", "Saison, Ligen, Hallen, Partner und dein Saisonziel"],
    aenderungen: ["Änderungen", "was sich zuletzt getan hat, mit Vorher und Nachher"],
    mitfahren: ["Zusammen fahren", "wer wohin fährt, Mitfahrt anbieten oder suchen"],
    karte: ["Hallenkarte", "alle Hallen auf der Karte"] };
  function zeigeSperre(slug) {
    ansicht("gesperrt"); aktuell = null; window.scrollTo(0, 0);
    var n = GESPERRT_NAMEN[String(slug).split("/")[0]] || ["Dieser Bereich", "nur für Mitglieder"];
    el("gesperrt-titel").textContent = n[0];
    el("gesperrt-text").textContent = n[1];
  }
  // Version 1.10: alle Neuigkeiten zum Nachlesen, die neueste offen. Wer
  // hier war, hat sie gesehen - die Karte auf Start bleibt dann weg.
  // [Text, Funktion] fuer jeden Punkt, den man sehen darf. Ohne DOM, im Spielplantest.
  function versionPunkte(v, an) {
    return (v.punkte || []).map(function (t) { return typeof t === "string" ? [t, ""] : t; })
      .filter(function (t) { return !t[1] || an(t[1]); });
  }
  // Auch freigegeben sehen diese nur Admins bzw. wer das Recht dazu hat
  function versionSichtbar(k) {
    if (k === "admin") return betaSicht();
    if (k === "admin_warnung" || k === "alte_geraete") return betaSicht() && funktion(k);
    return funktion(k) && (k !== "gesamtplan" || archivErlaubt);
  }
  function zeigeVersionen() {
    ansicht("versionen"); aktuell = null; window.scrollTo(0, 0);
    var ziel = el("versionen-liste"); ziel.innerHTML = "";
    var erste = true;
    VERSIONEN.forEach(function (v) {
      var punkte = versionPunkte(v, versionSichtbar);
      if (!punkte.length) return;
      var z = statZeile(/^\d/.test(v.version) ? "Version " + v.version : v.version, v.datum);
      if (erste) z.open = true;
      erste = false;
      var ul = document.createElement("ul"); ul.className = "neu-liste";
      punkte.forEach(function (t) {
        var li = document.createElement("li"); li.textContent = t[0];
        var m = t[1] ? betaMarke(t[1]) : null; if (m) li.appendChild(m);
        ul.appendChild(li);
      });
      z._inhalt.appendChild(ul); ziel.appendChild(z);
    });
    var fuss = el("versionen-fuss"); fuss.innerHTML = "";
    var p = document.createElement("p"); p.className = "meta";
    p.textContent = "Auf diesem Gerät läuft Version " + APP_VERSION + ". Neue Versionen holt die App selbst.";
    var a = document.createElement("a"); a.className = "textknopf"; a.href = "tutorial/"; a.textContent = "Zur Anleitung ›";
    fuss.appendChild(p); fuss.appendChild(a);
    if (profil && profil.slug) schreiben("neu-gesehen", NEUIGKEITEN.version);
  }
  function zeigeStatus() {
    ansicht("status"); aktuell = null;
    var liste = el("status-liste"); liste.innerHTML = "";
    diagnose = {
      "App-Version": APP_VERSION, "Adresse": location.href.split("#")[0],
      "Datenstand": letzterStand || "?", "Spiele / Personen": daten ? daten.spiele_gesamt + " / " + daten.personen.length : "?",
      "Profil": profil && profil.slug ? profil.slug : "keins", "Thema": lesen("thema") || "System", "Schrift": lesen("schrift") || "normal",
      "Online": navigator.onLine ? "ja" : "nein", "Als App": alsApp() ? "ja" : "nein",
      "Mitteilungen": ("Notification" in window) ? Notification.permission : "nicht verfügbar",
      "Browser": navigator.userAgent.replace(/Mozilla\/5\.0 \(/, "(").slice(0, 120),
      "Letzter Fehler": letzterFehler ? letzterFehler.zeit.slice(11, 19) + " " + letzterFehler.text : "keiner"
    };
    try { var n = 0; for (var i = 0; i < localStorage.length; i++) n += (localStorage.getItem(localStorage.key(i)) || "").length; diagnose["Speicher (localStorage)"] = Math.round(n / 1024) + " kB"; } catch (e) { diagnose["Speicher (localStorage)"] = "gesperrt"; }
    function rendern() {
      liste.innerHTML = "";
      Object.keys(diagnose).forEach(function (k) {
        var z = document.createElement("div"); var a = document.createElement("span"); a.textContent = k; var b = document.createElement("span"); b.textContent = diagnose[k];
        z.appendChild(a); z.appendChild(b); liste.appendChild(z);
      });
    }
    rendern();
    if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then(function (reg) {
      diagnose["Service Worker"] = reg ? (reg.active ? "aktiv" : "wartet") : "keiner";
      return reg && reg.pushManager ? reg.pushManager.getSubscription().then(function (abo) { diagnose["Push-Abo"] = abo ? "vorhanden" : "keins"; }) : null;
    }).then(rendern).catch(function () {});
    if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      diagnose["Mitglieder"] = !st.eingerichtet ? "nicht eingerichtet" : st.session ? "angemeldet als " + (st.session.user && st.session.user.email) : "nicht angemeldet";
      rendern();
    }).catch(function (e) { diagnose["Mitglieder"] = "Fehler: " + (e.message || e); rendern(); });
    else diagnose["Mitglieder"] = "nicht angemeldet";
    el("status-kopieren").onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(diagnoseText()).then(function () { toast("Diagnose kopiert ✓", "gut"); }, function () { kopierBlatt("Diagnose", diagnoseText()); });
      else kopierBlatt("Diagnose", diagnoseText());
    };
    window.scrollTo(0, 0);
  }

  // Fassung 359: das Portal (portal.js, schema.sql v83). portalRolle kommt
  // mit den Zaehlern: "fuehren", "frei" oder "" fuer gar nicht.
  var portalRolle = "", portalGeladen = null;
  function ladePortal() {
    if (window.Portal) return Promise.resolve(window.Portal);
    if (!portalGeladen) {
      portalGeladen = new Promise(function (ok, nein) {
        var s = document.createElement("script"); s.src = "portal.js?v=" + APP_VERSION;
        s.onload = function () { window.Portal ? ok(window.Portal) : nein(new Error("portal.js leer")); };
        s.onerror = function () { nein(new Error("portal.js nicht ladbar")); };
        document.head.appendChild(s);
      });
      portalGeladen.catch(function () { portalGeladen = null; });
    }
    return portalGeladen;
  }
  // Wer es nicht sehen darf, landet auf der Startseite wie bei jeder Adresse,
  // die es nicht gibt. Die Seite selbst erscheint deshalb erst, wenn das
  // feststeht - sonst stuende oben kurz "Portal".
  function zeigePortal(verband) {
    if (!sitzungVorhanden()) { location.replace("#start"); return; }
    var ziel = el("portal-inhalt"), lauf = ziel._lauf = {};
    function aufschlagen() {
      ansicht("portal"); aktuell = null; window.scrollTo(0, 0);
      ziel.innerHTML = ""; ziel.appendChild(skelettKarte(140));
    }
    function nochHier() { return ziel._lauf === lauf && /^#portal(\/|$)/.test(location.hash); }
    if (portalRolle) aufschlagen();
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.portalZugang() : null; })
      .then(function (zugang) {
        if (!nochHier()) return;
        if (!zugang) { location.replace("#start"); return; }
        if (letzteAnsicht !== "portal") aufschlagen();
        return ladePortal().then(function (P) {
          if (nochHier()) return P.zeige(ziel, mitgliederKontext(), zugang, verband);
        });
      }).catch(function (e) {
        if (!nochHier()) return;
        if (!portalRolle) { location.replace("#start"); return; }
        if (letzteAnsicht !== "portal") aufschlagen();
        ziel.innerHTML = "";
        ziel.appendChild(leerZustand(navigator.onLine ? "Das Portal lässt sich gerade nicht laden." : "Das Portal braucht eine Internetverbindung.",
          { label: "Noch einmal versuchen", fn: function () { zeigePortal(verband); } }));
        if (navigator.onLine) console.error(e);
      });
  }

  // Der Terminkalender im ESRW-Portal: dort traegt man ein, wann man
  // eingeteilt werden kann. Eine Schnittstelle gibt es nicht (geprueft
  // Fassung 314: reines PHP-Formular hinter dem Portal-Login) - die App
  // fuehrt nur hin und erinnert daran.
  var FREISCHALTUNG_URL = "https://www.esrw.de/portal/index.php?path=content&ccid=12";
  // Was unter "Mehr" steht, haengt an Funktionen und Anmeldung. Die Liste
  // entsteht dort; die Suche greift darauf zu, statt sie nachzubauen.
  var mehrEintraege = [];

  // Fassung 368: Zeilen statt 22 Kacheln. Auf einen Schirm passen so alle,
  // und der Satz unter jedem Namen ist weg - die Lupe findet ihn weiter.
  function zeigeMehr() {
    ansicht("mehr"); aktuell = null;
    // Direkt geladen steht das Recht noch nicht fest; nur ein neues Ja zeichnet neu
    if (gesamtplanAn() && !archivErlaubt) fremdeRechtPruefen().then(function () {
      if (archivErlaubt && location.hash === "#mehr") ruhigNeu(zeigeMehr);
    });
    var liste = el("mehr-liste"); liste.innerHTML = "";
    var eintraege = [
      ["F\u00fcr dich"],
      funktion("archiv") ? ["#archiv", "i-clock", "Archiv", "Alle deine Spiele, alle Saisons, mit Filtern und Export"] : null,
      funktion("statistik") ? ["#statistik", "i-balken", "Statistik", "Saison, Ligen, Hallen, Partner, Saisonziel"] : null,
      funktion("aenderungen") ? ["#aenderungen", "i-list", "\u00c4nderungen", "Was sich in 14 Tagen getan hat, mit Vorher und Nachher"] : null,
      funktion("notizen") ? ["#mitglieder/notizen", "i-mappe", "Spielmappe", "Notizen, Scans, Fotos und Belege je Spiel"] : null,
      funktion("abrechnung") && sitzungVorhanden() ? ["#rechnung", "i-euro", "Rechnung schreiben", "Gebührenabrechnung als PDF, die Spiele wählst du im Formular"] : null,
      funktion("regeln") ? ["#regeln", "i-buch", "Regeln", "Strafenmatrix, Spielzeiten und Bestimmungen, auch offline"] : null,
      ligaSeiteAn() ? ["#liga", "i-balken", "Ligen", "Tabellen und Ergebnisse aus den Spielberichten"] : null,
      strafStatistikAn() ? ["#strafen", "i-buch", "Strafen im Verband", "Alle Spielberichte: Vergehen, Anteile, Drittel, Ligen"] : null,
      rekordeAn() ? ["#rekorde", "i-balken", "Rekorde der Saison", "Torreichstes Spiel, größte Aufholjagd, schnellstes Tor"] : null,
      gesamtplanAn() && archivErlaubt ? ["#spiele", "i-cal", "Kompletter Spielplan", "Alle Spiele von ESRW und Verband, jede Saison"] : null,
      funktion("rechner") ? ["#rechner", "i-rechner", "Strafrechner", "Wer sitzt, wer spielt: die Stärke auf dem Eis"] : null,
      ["Gemeinsam"],
      funktion("mitfahren") ? ["#mitfahren", "i-route", "Zusammen fahren", "Wer fährt wohin: auf dem Weg, bieten, suchen"] : null,
      // Fassung 348: steht der Tausch nicht in der Leiste, steht er hier -
      // sonst zeigte die Zahl an "Mehr" auf etwas, das es dort nicht gab
      funktion("tausch") && sitzungVorhanden() && !platzMit("mitglieder/tausch") ? ["#mitglieder/tausch", "i-swap", "Tauschbörse", "Spiele abgeben und übernehmen", "gesuche"] : null,
      funktion("telefon") ? ["#mitglieder/kollegen", "i-users", "Kollegen", "Telefonliste: anrufen, WhatsApp, kopieren"] : null,
      funktion("info") ? ["#mitglieder/info", "i-info", "Info", "Ank\u00fcndigungen und Termine", "info"] : null,
      funktion("frei") ? ["#mitglieder/frei", "i-cal", "Verf\u00fcgbarkeit", "Wann du nicht kannst oder gern pfeifst"] : null,
      // Erst wenn feststeht, dass man es sehen darf - auch die Suche liest
      // diese Liste, eine versteckte Kachel haette sie gefunden
      portalRolle && sitzungVorhanden() ? ["#portal", "i-list", "Portal", funktionGlobal("portal") ? "Alle Spiele, und wer sie pfeifen kann" : "Noch aus, nur Admins sehen es"] : null,
      [FREISCHALTUNG_URL, "i-cal", "Freischaltung bei esrw.de", "Zeiten im ESRW-Portal eintragen, mit deinem esrw.de-Login"],
      funktion("hallen") ? ["#karte", "i-pin", "Hallenkarte", sitzungVorhanden() ? "Karte und Bestenliste der Hallen" : "Alle Hallen auf der Karte"] : null,
      ["Konto und App"],
      ["#einstellungen", "i-key", "Einstellungen", "Konto, Push, Startseite, Schrift, Farbe"],
      ["#mitglieder/admin", "i-shield", "Admin", "Freischaltung, Ank\u00fcndigungen", "adminzahl", true],
      ["#anleitung", "i-mehr", "Rundgang", "Kurzer Rundgang durch die App, gleich hier"],
      // Eine eigene Seite, keine Ansicht der App: zum Nachlesen und zum
      // Weiterschicken an jemanden, der die App noch nicht hat.
      ["tutorial/", "i-buch", "Anleitung", "Ausführlich als eigene Seite, auch zum Weiterschicken"],
      ["#versionen", "i-bell", "Was ist neu", "Alle Neuigkeiten, je Version"],
      ["#status", "i-check", "Diagnose", "F\u00fcr die Fehlersuche"],
      ["#neu-laden", "i-neuladen", "App neu laden", "Version " + APP_VERSION + ". Holt die neueste, wenn etwas alt aussieht"],
      sitzungVorhanden() ? ["#mitglieder/melden", "i-chat", "Problem melden", "Mit Bildschirmfoto, Seite und Version gehen mit"] : null
    ];
    var links = {};
    eintraege = eintraege.filter(Boolean).filter(function (e) { return e.length === 1 || !gesperrtFuerMich(e[0]); });
    eintraege = eintraege.filter(function (e, i, a) { return e.length > 1 || (a[i + 1] && a[i + 1].length > 1); });
    if (!sitzungVorhanden()) eintraege.unshift(["#mitglieder", "i-lock", "Anmelden", "Konto anlegen oder anmelden, für " + [funktion("tausch") ? "Tausch" : "", funktion("abrechnung") ? "Abrechnung" : "", funktion("info") ? "Info" : "", "Spielmappe"].filter(Boolean).join(", ")]);

    // Die Seiten kennt jetzt auch die Lupe oben - eine Suche reicht
    mehrEintraege = eintraege.filter(function (e) { return e.length > 1; });

    function zeile(e) {
      var a = document.createElement("a"); a.href = e[0]; a.className = "falt-kopf mehr-zeile"; a.title = e[3]; a.appendChild(ikone(e[1]));
      // Fremde Seiten in einem eigenen Fenster - sonst ist die App weg
      if (/^https?:/.test(e[0])) { a.target = "_blank"; a.rel = "noopener"; }
      var b = document.createElement("b"); b.textContent = e[2]; a.appendChild(b);
      var wert = e[0] === "#neu-laden" ? "Version " + APP_VERSION : e[0] === "#portal" && !funktionGlobal("portal") ? "noch aus" : "";
      if (wert) { var w = document.createElement("span"); w.className = "falt-wert"; w.textContent = wert; a.appendChild(w); }
      if (e[4]) { var z = document.createElement("span"); z.className = "zaehler versteckt"; a.appendChild(z); links[e[4]] = z; }
      if (e[5]) { a.classList.add("versteckt"); a._nurAdmin = true; }
      a._ziel = e[0];
      return a;
    }
    var gruppe = null;
    function gruppeNeu(titel) {
      var teil = document.createElement("div"); teil.className = "mehr-teil";
      if (titel) { var t = document.createElement("p"); t.className = "falt-titel"; t.textContent = titel; teil.appendChild(t); }
      gruppe = document.createElement("div"); gruppe.className = "falt-gruppe"; teil.appendChild(gruppe); liste.appendChild(teil);
    }
    eintraege.forEach(function (e) {
      if (e.length === 1) { gruppeNeu(e[0]); return; }
      if (!gruppe) gruppeNeu("");
      gruppe.appendChild(zeile(e));
    });
    mehrZahlen(liste);
    if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { if (st.eingerichtet && st.session) return window.Mitglieder.zaehler(); })
      .then(function (z) {
        if (!z) return;
        if (z.admin) Array.prototype.forEach.call(liste.querySelectorAll("a"), function (a) {
          if (!a._nurAdmin) return;
          a.classList.remove("versteckt");
          if (!z.nurObmann) return;
          a.querySelector("b").textContent = "Obmann";
          a.title = "Was der Betreiber für dich freigegeben hat";
        });
        z.adminzahl = (z.wartend || 0) + (z.probleme || 0);
        Object.keys(links).forEach(function (k) { if (z[k]) { links[k].textContent = z[k]; links[k].classList.remove("versteckt"); } });
      }).catch(function () {});
    window.scrollTo(0, 0);
  }
  // ---------------------------------------------------------- Regeln
  //
  // Zwei Nachschlagewerke fuer die Bande: die Strafenmatrix (Regelnummer,
  // Stichwort, welche Strafarten die Regel kennt) und die Punkte aus den
  // Durchfuehrungsbestimmungen, die Schiedsrichter betreffen. Beides sind
  // eigene Zusammenstellungen - der Wortlaut steht in den verlinkten
  // Dokumenten, und die liegen beim Verband, nicht hier.
  var regelnDaten = null, bestimmungenDaten = null, zeitenDaten = null, staerkenDaten = null, regelnTeil = "strafen", regelnFrage = "", regelnAuf = {};
  // Die Suche oben faengt damit an, was sie schon geladen hat; sonst holt sie nach.
  // Jede Strafart hat ihre Farbe - von Gruen (2) bis Rot (MS). Die Klasse
  // kommt aus dem Kuerzel: "5+SPD" -> "farbe-5spd".
  function strafFarbe(code) {
    return "farbe-" + String(code).toLowerCase().replace(/\+/g, "").replace(/[^a-z0-9]/g, "");
  }
  // Aus der Suche oben: gleich mit dem Suchwort auf die Seite
  function regelnOeffnen(teil, frage) {
    regelnTeil = teil; regelnFrage = frage || ""; regelnAuf = {};
    if (location.hash === "#regeln") zeigeRegeln(); else location.hash = "regeln";
  }
  function zeigeRegeln() {
    var suche = el("regeln-filter");
    // Wer neu auf die Seite kommt, faengt ohne alte Suche an; ein
    // Neuzeichnen im Hintergrund laesst stehen, was getippt ist
    if (regelnFrage || el("regeln").classList.contains("versteckt")) { suche.value = regelnFrage; regelnFrage = ""; }
    ansicht("regeln"); aktuell = null;
    Array.prototype.forEach.call(el("regeln-modus").querySelectorAll("button"), function (b) {
      var an = b.getAttribute("data-teil") === regelnTeil;
      b.classList.toggle("aktiv", an); b.setAttribute("aria-selected", an ? "true" : "false");
      if (b._an) return;
      b._an = true;
      b.addEventListener("click", function () { regelnTeil = b.getAttribute("data-teil"); regelnAuf = {}; zeigeRegeln(); });
    });
    if (!suche._an) { suche._an = true; suche.addEventListener("input", regelnZeichnen); }
    Promise.all([
      regelnDaten ? Promise.resolve(regelnDaten) : hole("strafen.json").catch(function () { return null; }),
      bestimmungenDaten ? Promise.resolve(bestimmungenDaten) : hole("bestimmungen.json").catch(function () { return null; }),
      zeitenDaten ? Promise.resolve(zeitenDaten) : zeitenLaden(),
      staerkenDaten ? Promise.resolve(staerkenDaten) : staerkenLaden()
    ]).then(function (r) {
      regelnDaten = r[0] || regelnDaten; bestimmungenDaten = r[1] || bestimmungenDaten;
      zeitenDaten = r[2] || zeitenDaten; staerkenDaten = r[3] || staerkenDaten;
      regelnZeichnen();
    });
    window.scrollTo(0, 0);
  }
  // Mindestantrittsstaerken kommen nur aus der Datenbank - sie stehen in
  // den Bestimmungen des Verbandes und aendern sich selten, aber es gibt
  // keine Startfassung in der App.
  function staerkenLaden() {
    var leer = { staerken: [], einsatz: [] };
    if (!sitzungVorhanden()) return Promise.resolve(leer);
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.antrittsstaerken ? window.Mitglieder.antrittsstaerken() : leer; })
      .catch(function () { return leer; });
  }

  // Was fuer genau dieses Spiel gilt: Spielzeit, Pause, Verlaengerung und
  // Besonderheiten der Altersklasse aus den Spielzeiten, dazu die
  // Dokumente, die man wirklich braucht. Bis Fassung 314 lag das alles
  // unter "Regeln" - und man musste wissen, dass U15 in Anhang 4 steht.
  // Ohne DOM, damit der Test die Zuordnung pruefen kann.
  // deb: was die Abrechnung entscheidet (istDeb in mitglieder.js) - eine
  // Regel an einer Stelle. Ohne sie (abgemeldet) eine grobe Naeherung;
  // "U17 Oberliga" ist dort kein DEB-Spiel, also hier auch nicht.
  function regelnFuerSpiel(liga, zeiten, dokumente, debVorgabe) {
    var L = String(liga || "").toUpperCase(), u = L.match(/\bU\s?(\d+)\b/), alter = u ? parseInt(u[1], 10) : null;
    var deb = typeof debVorgabe === "boolean" ? debVorgabe
      : /\bDNL\b|\bDFEL\b|\bDEB\b/.test(L) || (!alter && /OBERLIGA/.test(L));
    var gruppe = alter ? "Nachwuchs" : /FRAUEN|DAMEN|DFEL/.test(L) ? "Frauen" : "Herren";
    var stufe = /REGIONAL|\bRL[A-Z]?\b|SENIOREN/.test(L) ? "REGIONALLIGA" : /LANDES|\bLL\b/.test(L) ? "LANDESLIGA"
      : /BEZIRK|\bBL\b|\bBZL\b/.test(L) ? "BEZIRKSLIGA" : "";
    var kandidaten = deb ? [] : (zeiten || []).filter(function (z) {
      var ZL = String(z.liga || "").toUpperCase();
      return alter ? new RegExp("\\bU\\s?" + alter + "\\b").test(ZL) : String(z.gruppe || "") === gruppe;
    });
    var eintrag = kandidaten.filter(function (z) { return stufe && String(z.liga || "").toUpperCase().indexOf(stufe) >= 0; })[0] || kandidaten[0] || null;
    // Besonderheiten: der Hinweis ohne Pflegevermerke ("bitte dort
    // nachsehen und hier eintragen" gilt dem Betreiber, nicht dem Spiel),
    // und was fuer eine Gruppe von Altersklassen gilt, nur fuer die passende.
    var besonders = [];
    if (eintrag && eintrag.hinweis) {
      String(eintrag.hinweis).split(/\.\s+|\.$/).forEach(function (satz) {
        satz = satz.trim(); if (!satz || /bitte.*eintragen/i.test(satz)) return;
        if (/body-?check|zahnschutz/i.test(satz) && alter) {
          if (/body-?check/i.test(satz) && alter <= 13) besonders.push("Kein Body-Check (bis U13)");
          if (/zahnschutz/i.test(satz) && alter >= 15) besonders.push("Zahnschutz ist Pflicht (ab U15)");
          return;
        }
        besonders.push(satz);
      });
    }
    var anhang = deb ? [] : alter ? (alter >= 13 ? ["4"] : alter === 11 ? ["7"] : alter <= 9 ? ["8", "10"] : []) : gruppe === "Frauen" ? ["2"] : ["3"];
    var docs = deb ? [] : (dokumente || []).filter(function (d) {
      var t = String(d.titel || "");
      return /Anhang 5\b/.test(t) || /Allgemein/.test(t) || anhang.some(function (n) { return new RegExp("Anhang " + n + "\\b").test(t); });
    }).sort(function (a, b) {
      function rang(t) { return /Anhang 5\b/.test(t) ? 2 : /Allgemein/.test(t) ? 1 : 0; }
      return rang(a.titel) - rang(b.titel);
    });
    return { gruppe: alter ? "U" + alter : gruppe, deb: deb, eintrag: eintrag, besonders: besonders, dokumente: docs };
  }
  // Zeile zum Regelbuch, auf der Regeln-Seite und in der Regelkarte
  function regelbuchZeile() {
    var a = document.createElement("a"); a.className = "falt-kopf regelbuch-zeile";
    a.href = REGELBUCH.url; a.target = "_blank"; a.rel = "noopener";
    a.appendChild(ikone("i-buch"));
    var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = "IIHF-Regelbuch 2026/27";
    var m = betaMarke("regelbuch"); if (m) b.appendChild(m);
    var sm = document.createElement("small"); sm.textContent = "Deutsche Fassung, Version 1.2 · PDF"; b.appendChild(sm);
    a.appendChild(b);
    return a;
  }
  // Alle Vergehen mit ihrem Code (1.54). Ohne Suche zugeklappt, sonst
  // laege die Legende hinter 81 Zeilen
  var strafCodesAuf = false;
  function strafCodesZeile(gruppe, codes, gesucht) {
    var falt = document.createElement("details"); falt.className = "falt straf-codes"; falt.open = gesucht || strafCodesAuf;
    var kopf = document.createElement("summary"); kopf.className = "falt-kopf";
    var b = document.createElement("b"); b.textContent = "Codes im Spielbericht";
    var m = betaMarke("strafcodes"); if (m) b.appendChild(m);
    var wert = document.createElement("span"); wert.className = "falt-wert"; wert.textContent = codes.length;
    kopf.appendChild(b); kopf.appendChild(wert); falt.appendChild(kopf);
    falt.addEventListener("toggle", function () { if (!gesucht) strafCodesAuf = falt.open; });
    codes.forEach(function (c) {
      var z = document.createElement(c.regel ? "a" : "div"); z.className = "straf-code";
      if (c.regel) { z.href = c.regel.url; z.target = "_blank"; z.rel = "noopener"; }
      var t = document.createElement("span"); t.textContent = c.name;
      var k = document.createElement("small"); k.textContent = c.regel ? "Regel\u00a0" + c.regel.nr + " · " + c.regel.titel + " ›" : "";
      if (c.regel) t.appendChild(k);
      var code = document.createElement("code"); code.textContent = c.code;
      z.appendChild(t); z.appendChild(code); falt.appendChild(z);
    });
    gruppe.appendChild(falt);
  }
  function regelnKarte(karte, s) {
    karte.classList.add("regeln-spiel");
    var platz = document.createElement("div"); platz.className = "skelett-karte"; platz.style.height = "60px"; platz.style.margin = "0"; karte.appendChild(platz);
    var best = bestimmungenDaten ? Promise.resolve(bestimmungenDaten) : hole("bestimmungen.json").then(function (d) { bestimmungenDaten = d; return d; });
    Promise.all([zeitenLaden().catch(function () { return null; }), best.catch(function () { return null; })]).then(function (r) {
      platz.remove();
      var deb = window.Mitglieder && window.Mitglieder.istDeb ? window.Mitglieder.istDeb(s) : undefined;
      var g = regelnFuerSpiel(s.liga, r[0] && r[0].ligen, r[1] && r[1].dokumente, deb);
      var kopf = document.createElement("div"); kopf.className = "regeln-kopf";
      kopf.appendChild(ligaPille(s.liga));
      var gr = document.createElement("span"); gr.className = "meta"; gr.textContent = g.deb ? "DEB-Spiel" : g.gruppe; kopf.appendChild(gr);
      karte.appendChild(kopf);
      if (g.deb) {
        var dh = document.createElement("p"); dh.className = "meta";
        dh.textContent = "Ein Spiel im DEB-Spielbetrieb: es gelten die Spielordnung und die Durchführungsbestimmungen des DEB, nicht die des EHV NRW. Die Gebühren rechnet die App nach der DEB-Ordnung.";
        karte.appendChild(dh);
      }
      // Seit 1.23: Kacheln statt Liste, Dokumente als Zeilen wie ueberall.
      // Was fehlt, bleibt weg - "steht im Anhang unten" war keine Auskunft.
      var e = g.eintrag;
      if (e) {
        var kacheln = document.createElement("div"); kacheln.className = "regeln-kacheln";
        [["Spielzeit", e.spielzeit], ["Pause", e.pause], ["Verlängerung", e.verlaengerung], ["Penalty", e.penalty]].forEach(function (z) {
          if (!z[1]) return;
          var k = document.createElement("div"); k.className = "regeln-kachel" + (String(z[1]).length > 24 ? " breit" : "");
          var sm = document.createElement("small"); sm.textContent = z[0]; k.appendChild(sm);
          var b = document.createElement("b"); b.textContent = amStueck(z[1]); k.appendChild(b);
          kacheln.appendChild(k);
        });
        if (kacheln.children.length) karte.appendChild(kacheln);
      }
      if (g.besonders.length) {
        var hb = document.createElement("div"); hb.className = "regeln-hinweis";
        hb.appendChild(ikone("i-info"));
        var ul = document.createElement("ul");
        g.besonders.forEach(function (t) { var li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
        hb.appendChild(ul); karte.appendChild(hb);
      }
      var gruppe = document.createElement("div"); gruppe.className = "falt-gruppe regeln-zeilen";
      g.dokumente.forEach(function (d) {
        var a = document.createElement("a"); a.className = "falt-kopf"; a.href = d.url; a.target = "_blank"; a.rel = "noopener";
        a.appendChild(ikone("i-mappe"));
        var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = d.titel;
        if (d.stand) { var sm = document.createElement("small"); sm.textContent = "Stand " + d.stand + " · PDF"; b.appendChild(sm); }
        a.appendChild(b); gruppe.appendChild(a);
      });
      if (funktion("regelbuch")) gruppe.appendChild(regelbuchZeile());
      var alle = document.createElement("a"); alle.className = "falt-kopf"; alle.href = "#regeln";
      alle.appendChild(ikone("i-list"));
      var ab = document.createElement("b"); ab.textContent = "Alle Regeln und Strafen"; alle.appendChild(ab);
      gruppe.appendChild(alle);
      karte.appendChild(gruppe);
      if (g.dokumente.length) {
        var fuss = document.createElement("p"); fuss.className = "meta regeln-fuss";
        fuss.textContent = "Kurzfassung ohne Gewähr. Verbindlich sind die Dokumente.";
        karte.appendChild(fuss);
      }
      if (!e && !g.deb && !g.dokumente.length) karte.classList.add("versteckt");
    }).catch(function () { karte.classList.add("versteckt"); });
  }

  // Was die Farben bedeuten - hinter dem i an der Wochenkarte und im
  // Spielplan. Die Ligen stehen so da, wie sie gerade im Plan vorkommen.
  function farbLegende() {
    var d = el("farb-legende");
    if (!d) {
      d = document.createElement("dialog"); d.id = "farb-legende"; d.className = "legende-blatt";
      d.addEventListener("click", function (ev) { if (ev.target === d) d.close(); });
      document.body.appendChild(d);
    }
    d.innerHTML = "";
    var kopf = document.createElement("div"); kopf.className = "blatt-kopf";
    var b = document.createElement("b"); b.textContent = "Farben erklärt"; kopf.appendChild(b);
    var zu = document.createElement("button"); zu.type = "button"; zu.className = "rund"; zu.setAttribute("aria-label", "Schließen"); zu.textContent = "✕";
    zu.addEventListener("click", function () { d.close(); }); kopf.appendChild(zu);
    d.appendChild(kopf);
    function abschnitt(titel) { var h5 = document.createElement("h5"); h5.textContent = titel; d.appendChild(h5); var l = document.createElement("div"); l.className = "legende-liste"; d.appendChild(l); return l; }
    function zeile(l, zeichen, text) { var z = document.createElement("div"); z.className = "legende-zeile"; z.appendChild(zeichen); var t = document.createElement("span"); t.textContent = text; z.appendChild(t); l.appendChild(z); }
    // Ligen: je Farbton eine Zeile, darin alle Namen, die ihn tragen
    var jeTon = {}, reihe = [];
    ((daten && daten.spiele) || []).forEach(function (sp) {
      if (!sp.liga) return; var t = ligaTon(sp.liga);
      if (!jeTon[t]) { jeTon[t] = []; reihe.push(t); }
      if (jeTon[t].indexOf(sp.liga) < 0) jeTon[t].push(sp.liga);
    });
    var ll = abschnitt("Ligen: Pille und Linie links an der Karte");
    reihe.sort(function (a, b) { return a - b; }).forEach(function (t) {
      var namen = jeTon[t].sort(), p = ligaPille(namen[0]);
      zeile(ll, p, namen.length > 1 ? "auch: " + namen.slice(1).join(", ") : "");
    });
    if (!reihe.length) zeile(ll, document.createElement("span"), "Im Datenfenster steht gerade kein Spiel.");
    var rl = abschnitt("Rollen");
    [["SR", "Schiedsrichter"], ["HSR", "Hauptschiedsrichter im 3er/4er-System"], ["LSR", "Linienrichter"]].forEach(function (r) {
      zeile(rl, rolleBadge(r[0]), r[1]);
    });
    var ml = abschnitt("Markierungen");
    function probe(klasse, text) { var x = document.createElement("span"); x.className = "legende-probe " + klasse; if (text) x.textContent = text; return x; }
    zeile(ml, probe("heute", String(new Date().getDate())), "Heute: blau umrandet in Wochenkarte und Kalender");
    zeile(ml, probe("punkt-rot"), "Roter Punkt: an dem Tag pfeifst du selbst");
    zeile(ml, probe("geaendert"), "Oranger Rand: Einteilung hat sich geändert");
    zeile(ml, probe("abgesagt", "14:00"), "Durchgestrichen mit rotem Rand: abgesagt");
    if (funktion("abrechnung") && sitzungVorhanden()) {
      var al = abschnitt("Abrechnung");
      zeile(al, probe("ton-jetzt"), "Orange: jetzt zu tun, prüfen oder Rechnung schreiben");
      zeile(al, probe("ton-warte"), "Grau: wartet, die Rechnung ist unterwegs");
      zeile(al, probe("ton-fertig"), "Grün: erledigt, das Geld ist da");
    }
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  // Spielzeiten: der Betreiber pflegt sie in der Datenbank, die Datei in
  // der App ist Startfassung und Rueckfalloption (auch offline).
  function zeitenLaden() {
    var ausDatei = hole("spielzeiten.json").catch(function () { return null; });
    if (!sitzungVorhanden()) return ausDatei;
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.spielzeiten() : null; })
      .then(function (reihen) {
        return ausDatei.then(function (d) {
          if (!d) d = { ligen: [], allgemein: [] };
          if (reihen && reihen.length) {
            // Seit v75 je Saison: die neueste bis zur laufenden
            var ligen = saisonAuswahl(reihen, "liga", daten && daten.saison);
            var neueste = ligen.reduce(function (m, l) { return l.saison && l.saison > m ? l.saison : m; }, "");
            d = { _hinweis: d._hinweis, stand: neueste ? "Saison " + neueste : d.stand, quelle: d.quelle, allgemein: d.allgemein, ligen: ligen };
          }
          return d;
        });
      }).catch(function () { return ausDatei; });
  }

  // Strafrechner: was bleibt bei mehreren Strafen auf dem Eis? Regel 19.4
  // gibt die Reihenfolge vor - erst Grosse streichen, dann Kleine. Was sich
  // aufhebt, wird sofort ersetzt und zaehlt nicht fuer die Staerke.
  // "laufA"/"laufB" waren eine blosse Anzahl. Fuer die Staerke reicht das,
  // fuer alles andere nicht: ob eine laufende Strafe eine Kleine oder eine
  // Grosse ist, entscheidet, ob ein Tor sie beendet (Regel 18.4), und ohne
  // Restzeit laesst sich nicht sagen, wer zuerst zurueckkommt. Jetzt steht
  // je laufender Strafe { k: "2"|"5", rest: "1:24" } - die Restzeit darf
  // leer bleiben, dann rechnet der Rechner eben ohne sie.
  var rechner = { a: [], b: [], laufA: [], laufB: [], offen: false };
  // "1:24" -> 84. Leer, unvollstaendig oder Unsinn gibt null; die Zeile
  // bleibt dann stehen, sie zaehlt nur nicht fuer die Reihenfolge.
  function restSekunden(t) {
    var m = /^\s*(\d{1,2})[:.](\d{1,2})\s*$/.exec(String(t || ""));
    if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    m = /^\s*(\d{1,2})\s*$/.exec(String(t || ""));
    return m ? parseInt(m[1], 10) * 60 : null;
  }
  // Zwei Felder, ein Wert: beide leer heisst keine Angabe, ein leeres zaehlt 0
  function restAusFeldern(mi, se) {
    if (!mi && !se) return "";
    return (parseInt(mi, 10) || 0) + ":" + ("0" + Math.min(59, parseInt(se, 10) || 0)).slice(-2);
  }
  function restText(s) {
    if (s == null) return "";
    var mi = Math.floor(s / 60), se = s % 60;
    return mi + ":" + (se < 10 ? "0" : "") + se;
  }
  var R_ARTEN = [
    { k: "2", t: "Kleine Strafe", e: [2] },
    { k: "2+2", t: "Doppelte kleine", e: [2, 2] },
    { k: "5", t: "Große Strafe", e: [5] },
    { k: "5+SPD", t: "Große mit Spieldauer", e: [5], mit: true },
    { k: "MS", t: "Matchstrafe", e: [5], mit: true },
    { k: "SPD", t: "Spieldauer", e: [] },
    { k: "10", t: "Disziplinar", e: [] }
  ];
  function rArt(k) { return R_ARTEN.filter(function (x) { return x.k === k; })[0] || R_ARTEN[0]; }

  function rechnerErgebnis() {
    function zaehlen(liste) {
      var z = { gross: 0, klein: 0 };
      liste.forEach(function (k) { rArt(k).e.forEach(function (m) { if (m === 5) z.gross++; else z.klein++; }); });
      return z;
    }
    var A2 = zaehlen(rechner.a), B2 = zaehlen(rechner.b);
    var wegGross = Math.min(A2.gross, B2.gross), wegKlein = Math.min(A2.klein, B2.klein);
    A2.gross -= wegGross; B2.gross -= wegGross; A2.klein -= wegKlein; B2.klein -= wegKlein;
    function uhr(z) {
      var l = [];
      for (var i = 0; i < z.klein; i++) l.push("2 Min");
      for (var j = 0; j < z.gross; j++) l.push("5 Min");
      return l;
    }
    var sichtA = rechner.laufA.length + A2.gross + A2.klein;
    var sichtB = rechner.laufB.length + B2.gross + B2.klein;
    // Auf der Uhr stehen hoechstens zwei - eine dritte Strafe laeuft erst
    // an, wenn eine der beiden ersten abgelaufen ist (Regel 26). Welche
    // beiden das sind, sagt die kuerzeste Restzeit; ohne Zeitangabe
    // bleibt die Reihenfolge so, wie sie eingetippt wurde.
    function sortiert(liste) {
      return liste.map(function (p, i) { return { p: p, i: i, s: restSekunden(p.rest) }; })
        .sort(function (x, y) {
          if (x.s == null && y.s == null) return x.i - y.i;
          if (x.s == null) return 1;
          if (y.s == null) return -1;
          return x.s - y.s || x.i - y.i;
        });
    }
    var lA = sortiert(rechner.laufA), lB = sortiert(rechner.laufB);
    function naechste(l) { var t = l.filter(function (x) { return x.s != null; })[0]; return t ? t.s : null; }
    return {
      a: A2, b: B2, uhrA: uhr(A2), uhrB: uhr(B2), sichtA: sichtA, sichtB: sichtB,
      wegGross: wegGross, wegKlein: wegKlein,
      laufA: lA, laufB: lB, zurueckA: naechste(lA), zurueckB: naechste(lB),
      staerkeA: 5 - Math.min(2, sichtA), staerkeB: 5 - Math.min(2, sichtB)
    };
  }

  function strafrechnerKarte() {
    var d = document.createElement("div");
    d.className = "karte rechner-karte";
    var koerper = document.createElement("div");
    d.appendChild(koerper);

    function team(name, schluessel, laufSchluessel) {
      var kasten = document.createElement("div"); kasten.className = "rechner-team";
      var t = document.createElement("b"); t.textContent = name; kasten.appendChild(t);

      var chips = document.createElement("div"); chips.className = "rechner-chips";
      R_ARTEN.forEach(function (art) {
        var b = document.createElement("button"); b.type = "button";
        b.className = "chip " + strafFarbe(art.k);
        b.textContent = "+ " + art.k; b.title = art.t;
        b.addEventListener("click", function () { rechner[schluessel].push(art.k); zeichne(); });
        chips.appendChild(b);
      });
      kasten.appendChild(chips);

      var gewaehlt = document.createElement("div"); gewaehlt.className = "rechner-gewaehlt";
      if (!rechner[schluessel].length) {
        var leer = document.createElement("small"); leer.textContent = "keine Strafe in dieser Unterbrechung";
        gewaehlt.appendChild(leer);
      }
      rechner[schluessel].forEach(function (k, i) {
        var b = document.createElement("button"); b.type = "button";
        b.className = "chip ich " + strafFarbe(k);
        b.textContent = k + " \u00d7"; b.title = rArt(k).t + " entfernen";
        b.addEventListener("click", function () { rechner[schluessel].splice(i, 1); zeichne(); });
        gewaehlt.appendChild(b);
      });
      kasten.appendChild(gewaehlt);

      var lauf = document.createElement("div"); lauf.className = "rechner-lauf";
      var lt = document.createElement("span"); lt.textContent = "läuft schon"; lauf.appendChild(lt);
      [["2", "Kleine Strafe, läuft schon"], ["5", "Große Strafe, läuft schon"]].forEach(function (p) {
        var b = document.createElement("button"); b.type = "button";
        b.className = "chip " + strafFarbe(p[0]);
        b.textContent = "+ " + p[0]; b.title = p[1];
        b.addEventListener("click", function () {
          if (rechner[laufSchluessel].length >= 3) return;
          rechner[laufSchluessel].push({ k: p[0], rest: "" }); zeichne();
        });
        lauf.appendChild(b);
      });
      kasten.appendChild(lauf);

      // Je laufende Strafe eine Zeile: Art, Restzeit, weg damit. Die
      // Restzeit darf leer bleiben - fuer die Staerke zaehlt die Strafe
      // trotzdem, nur die Reihenfolge der Rueckkehr weiss sie dann nicht.
      rechner[laufSchluessel].forEach(function (p, i) {
        var zeile = document.createElement("div"); zeile.className = "rechner-laufzeile";
        var art = document.createElement("span"); art.className = "chip " + strafFarbe(p.k);
        art.textContent = p.k + " Min"; zeile.appendChild(art);
        // Version 1.70: zwei Felder. Die Zifferntastatur des iPhones hat
        // keinen Doppelpunkt, "1:24" liess sich dort nicht eintippen.
        var teile = String(p.rest || "").split(":"), rest = document.createElement("span"); rest.className = "rechner-rest";
        function restFeld(wert, einheit, name) {
          var f = document.createElement("input");
          f.type = "text"; f.inputMode = "numeric"; f.autocomplete = "off"; f.maxLength = einheit === "Min" ? 1 : 2;
          f.placeholder = einheit; f.value = wert || ""; f.setAttribute("aria-label", "Restzeit, " + name);
          // Nur das Ergebnis neu zeichnen, nicht den ganzen Kasten: sonst
          // verliert das Feld nach jedem Zeichen die Schreibmarke.
          f.addEventListener("input", function () {
            f.value = f.value.replace(/\D/g, "");
            p.rest = restAusFeldern(mi.value, se.value); ergebnisZeichnen();
            if (f === mi && f.value) se.focus();
          });
          return f;
        }
        var mi = restFeld(teile[0], "Min", "Minuten"), se = restFeld(teile[1], "Sek", "Sekunden");
        var punkt = document.createElement("b"); punkt.textContent = ":"; punkt.setAttribute("aria-hidden", "true");
        rest.appendChild(mi); rest.appendChild(punkt); rest.appendChild(se); zeile.appendChild(rest);
        var weg = document.createElement("button"); weg.type = "button"; weg.className = "schrittknopf";
        weg.textContent = "\u00d7"; weg.title = "Diese laufende Strafe entfernen";
        weg.addEventListener("click", function () { rechner[laufSchluessel].splice(i, 1); zeichne(); });
        zeile.appendChild(weg);
        kasten.appendChild(zeile);
      });
      return kasten;
    }

    var ergKasten = document.createElement("div");
    function zeichne() {
      while (koerper.firstChild) koerper.removeChild(koerper.firstChild);
      var hinweis = document.createElement("p"); hinweis.className = "meta"; hinweis.style.margin = "0 0 8px";
      hinweis.textContent = "Strafen aus einer Unterbrechung antippen, dazu die Strafen, die schon laufen.";
      koerper.appendChild(hinweis);
      koerper.appendChild(team("Heim", "a", "laufA"));
      koerper.appendChild(team("Gast", "b", "laufB"));
      koerper.appendChild(ergKasten);
      ergebnisZeichnen();

      // Ein Tor ist das, was waehrend einer Strafe am haeufigsten passiert.
      // Es beendet die zuerst angezeigte laufende Kleine der bestraften
      // Mannschaft (Regel 18.4) - Grosse, Match- und Disziplinarstrafen
      // laufen weiter. Das ist keine Uhr: ein Tipp, ein Schritt, und die
      // Momentaufnahme stimmt wieder.
      var e2 = rechnerErgebnis();
      function torKnopf(wer, liste, schluessel) {
        var erste = liste.filter(function (x) { return x.p.k === "2"; })[0];
        if (!erste) return null;
        var b = document.createElement("button"); b.type = "button"; b.className = "anfrage";
        b.textContent = "Tor für " + wer;
        b.title = "Beendet die zuerst angezeigte laufende Kleine der Gegenseite (Regel 18.4)";
        b.addEventListener("click", function () {
          // Der Eintrag steht in der nach Restzeit sortierten Liste; weg
          // muss er aus der urspruenglichen, deshalb ueber den Index.
          rechner[schluessel].splice(erste.i, 1);
          zeichne();
          toast("Kleine Strafe beendet: " + wer + " hat getroffen.", "gut");
        });
        return b;
      }
      var tore = [torKnopf("Heim", e2.laufB, "laufB"), torKnopf("Gast", e2.laufA, "laufA")].filter(Boolean);
      if (tore.length) {
        var tz = document.createElement("div"); tz.className = "rechner-tore";
        var tl = document.createElement("span"); tl.textContent = "Tor gefallen?"; tz.appendChild(tl);
        tore.forEach(function (b) { tz.appendChild(b); });
        koerper.appendChild(tz);
      }

      if (rechner.a.length || rechner.b.length || rechner.laufA.length || rechner.laufB.length) {
        var zurueck = document.createElement("button"); zurueck.type = "button"; zurueck.className = "textknopf";
        zurueck.style.marginTop = "8px";
        zurueck.textContent = "Zurücksetzen";
        zurueck.addEventListener("click", function () {
          rechner.a = []; rechner.b = []; rechner.laufA = []; rechner.laufB = []; zeichne();
        });
        koerper.appendChild(zurueck);
      }
    }

    // Die Restzeiten aendern am Ergebnis nur die Reihenfolge - dafuer den
    // ganzen Kasten neu zu bauen, kostet bei jedem Zeichen die Schreibmarke.
    function ergebnisZeichnen() {
      while (ergKasten.firstChild) ergKasten.removeChild(ergKasten.firstChild);
      var koerper = ergKasten;
      var e = rechnerErgebnis();
      var erg = document.createElement("div"); erg.className = "rechner-ergebnis";
      var gross = document.createElement("b"); gross.className = "rechner-staerke";
      gross.textContent = e.staerkeA + " gegen " + e.staerkeB;
      erg.appendChild(gross);
      var wer = document.createElement("small");
      wer.textContent = e.staerkeA === e.staerkeB ? "gleiche Stärke" :
        (e.staerkeA > e.staerkeB ? "Heim in Überzahl" : "Gast in Überzahl");
      erg.appendChild(wer);

      [["Heim", e.uhrA, e.laufA, e.zurueckA], ["Gast", e.uhrB, e.laufB, e.zurueckB]].forEach(function (paar) {
        var z = document.createElement("div"); z.className = "zeiten-wert";
        var k = document.createElement("span"); k.textContent = paar[0] + " auf die Uhr"; z.appendChild(k);
        var v = document.createElement("b");
        v.textContent = paar[1].length ? paar[1].join(" + ") : "nichts Neues";
        z.appendChild(v);
        erg.appendChild(z);
        if (!paar[2].length) return;
        // Was schon laeuft, in der Reihenfolge, in der es endet. Ab der
        // dritten steht "wartet" - die laeuft erst an, wenn eine der
        // beiden ersten abgelaufen ist (Regel 26).
        var l = document.createElement("div"); l.className = "zeiten-wert";
        var lk = document.createElement("span"); lk.textContent = paar[0] + " läuft schon"; l.appendChild(lk);
        var lv = document.createElement("b");
        lv.textContent = paar[2].map(function (x, i) {
          return x.p.k + " Min" + (x.s != null ? " (" + restText(x.s) + ")" : "") + (i > 1 ? ", wartet" : "");
        }).join(" · ");
        l.appendChild(lv); erg.appendChild(l);
        if (paar[3] != null) {
          var r = document.createElement("div"); r.className = "zeiten-wert";
          var rk = document.createElement("span"); rk.textContent = paar[0] + " nächste Rückkehr"; r.appendChild(rk);
          var rv = document.createElement("b"); rv.textContent = "in " + restText(paar[3]);
          r.appendChild(rv); erg.appendChild(r);
        }
      });
      koerper.appendChild(erg);

      var saetze = [];
      if (e.wegGross + e.wegKlein) {
        var weg = e.wegGross + e.wegKlein;
        saetze.push((weg === 1 ? "Je eine Strafe hebt sich auf" : "Je " + weg + " Strafen heben sich auf")
          + ". Die Spieler sitzen ab, ersetzt wird sofort, die Stärke bleibt gleich (Regel 19.4).");
      }
      if (e.sichtA > 2 || e.sichtB > 2) {
        saetze.push("Eine Mannschaft hat drei Strafen. Die dritte läuft erst an, wenn eine der beiden ersten "
          + "abgelaufen ist, auf dem Eis bleiben nie weniger als drei Feldspieler (Regel 26).");
      }
      if ((e.a.klein && e.b.gross) || (e.b.klein && e.a.gross)) {
        saetze.push("In den letzten fünf Minuten und in der Verlängerung wird die Differenz aus Kleiner und "
          + "Großer Strafe sofort als Große Strafe über drei oder eine Minute angesagt (Regel 19.3).");
      }
      if (rechner.a.concat(rechner.b).some(function (k) { return rArt(k).mit; })) {
        saetze.push("Bei Matchstrafe und Großer Strafe mit Spieldauer sitzt ein Mitspieler die fünf Minuten ab.");
      }
      if (rechner.a.concat(rechner.b).some(function (k) { return k === "SPD" || k === "10"; })) {
        saetze.push("Spieldauer und Disziplinarstrafe stehen nicht auf der Strafzeituhr, die Mannschaft ist "
          + "dadurch nicht in Unterzahl.");
      }
      // Welche Strafe ein Tor beendet, haengt an ihrer Art - genau deshalb
      // steht bei den laufenden Strafen jetzt eine Art und nicht nur eine
      // Anzahl.
      if (e.laufA.concat(e.laufB).some(function (x) { return x.p.k === "2"; })) {
        saetze.push("Fällt in Unterzahl ein Tor, endet die zuerst angezeigte laufende Kleine Strafe der "
          + "bestraften Mannschaft (Regel 18.4). Große, Match- und Disziplinarstrafen laufen weiter.");
      }
      saetze.forEach(function (t) {
        var p2 = document.createElement("small"); p2.className = "zeiten-hinweis"; p2.textContent = t;
        koerper.appendChild(p2);
      });
    }
    zeichne();
    return d;
  }

  // Liga des naechsten eigenen Spiels - damit die Spielzeiten gleich beim
  // richtigen Eintrag aufgehen, wenn man an der Bande nachschlaegt.
  function naechsteLiga() {
    if (!profil || !profil.slug) return "";
    var p = personMit(profil.slug);
    var s = p && (p.spiele || []).filter(function (x) { return !x.vergangen; })[0];
    return (s && s.liga) || "";
  }
  // "2026/27" -> "2027/28". Was nicht so aussieht, bekommt einen
  // ehrlichen Platzhalter statt einer erfundenen Jahreszahl.
  function naechsteSaison(s) {
    var m = /^(\d{4})\/(\d{2})$/.exec(String(s || ""));
    if (!m) return "Saison darauf";
    var a = parseInt(m[1], 10) + 1;
    var b = (a + 1) % 100;
    return a + "/" + (b < 10 ? "0" + b : String(b));
  }
  function ligaPasst(eintrag, liga) {
    if (!liga || !eintrag) return false;
    var lg = ohneZeichen(liga);
    return String(eintrag).split(/[,\/]/).some(function (t) {
      t = ohneZeichen(t.trim());
      return t.length > 1 && (lg.indexOf(t) >= 0 || t.indexOf(lg) >= 0);
    });
  }

  // Der Rechner hat eine eigene Seite - auf der Regelseite stand er den
  // 24 Vergehen im Weg, und in der Leiste unten ist er schneller da.
  function zeigeRechner() {
    ansicht("rechner"); aktuell = null;
    var ziel = el("rechner-inhalt"); ziel.innerHTML = "";
    if (!regelnDaten) {
      hole("strafen.json").then(function (d) { regelnDaten = d; if (!el("rechner").classList.contains("versteckt")) zeigeRechner(); }).catch(function () {});
    }
    ziel.appendChild(strafrechnerKarte());
    ziel.appendChild(hinweisKarte("Gerechnet nach Regel 19.4: erst so viele Große Strafen streichen wie möglich, dann die Kleinen. Auf dem Eis bleiben nie weniger als drei Feldspieler."));
    var zu = document.createElement("p"); zu.className = "meta";
    var a = document.createElement("a"); a.href = "#regeln"; a.textContent = "Zur Strafentabelle ›";
    zu.appendChild(a); ziel.appendChild(zu);
    window.scrollTo(0, 0);
  }

  // Das grosse Bild mit Beschreibung, unter der aufgeklappten Strafe
  function handzeichenBlock(E, name) {
    var z = E.zeichenFuer(name); if (!z) return null;
    var box = document.createElement("div"); box.className = "handzeichen-block" + (z.zeichen ? "" : " ohne");
    var bild = E.zeichenBild(name, true); if (bild) box.appendChild(bild);
    var tx = document.createElement("span");
    var b = document.createElement("b"); b.textContent = z.zeichen ? "So zeigst du es an" : "Kein eigenes Handzeichen"; tx.appendChild(b);
    var p = document.createElement("span"); p.textContent = z.text; tx.appendChild(p);
    if (z.quelle) { var q = document.createElement("small"); q.textContent = z.quelle; tx.appendChild(q); }
    box.appendChild(tx);
    return box;
  }
  // Seit 1.61 je Vergehen eine Zeile zum Aufklappen statt der Punktetabelle,
  // ein Suchfeld ueber alles, und oben bleiben nur die vier Reiter stehen.
  // Offene Zeilen merkt sich regelnAuf, sonst klappte ein Neuzeichnen im
  // Hintergrund (ruhigNeu) alles wieder zu.
  function regelnGruppe(ziel, titel) {
    if (titel) { var t = document.createElement("p"); t.className = "falt-titel"; t.textContent = titel; ziel.appendChild(t); }
    var g = document.createElement("div"); g.className = "falt-gruppe"; ziel.appendChild(g);
    return g;
  }
  // fuellen() laeuft erst beim Aufklappen: an jeder Strafe haengt sonst
  // eine bewegte Zeichnung, die niemand sieht
  function regelnZeile(titel, wert, unter, fuellen) {
    var d = statZeile(titel, wert), b = d.querySelector("b"), key = regelnTeil + "|" + titel;
    if (unter) { b.className = "mit-unter"; var sm = document.createElement("small"); sm.textContent = unter; b.appendChild(sm); }
    function auf() { if (d.open && !d._voll) { d._voll = true; fuellen(d._inhalt); } }
    d.addEventListener("toggle", function () { auf(); regelnAuf[key] = d.open; });
    if (regelnAuf[key]) { d.open = true; auf(); }
    return d;
  }
  function regelnPunkt(titel, text, quelle) {
    var z = document.createElement("div"); z.className = "bestimmung-punkt";
    if (titel) { var b = document.createElement("b"); b.textContent = titel; z.appendChild(b); }
    var t = document.createElement("span"); t.textContent = text; z.appendChild(t);
    if (quelle) { var q = document.createElement("small"); q.className = "fundstelle"; q.textContent = quelle; z.appendChild(q); }
    return z;
  }
  function regelnPunkte(ziel, titel, punkte) {
    var g = regelnGruppe(ziel, titel), box = document.createElement("div"); box.className = "falt-inhalt regeln-punkte";
    punkte.forEach(function (p) { box.appendChild(p); });
    g.appendChild(box);
  }
  // Passt ein Vergehen zur Suche? Auch nach der Strafe selbst: "SPD",
  // "2+2" und "Matchstrafe" ersetzen die Filterknoepfe von frueher.
  function strafPasst(r, frage, spalten) {
    var q = ohneZeichen(frage), kurz = String(frage || "").replace(/\s+/g, "").toUpperCase();
    if (!kurz) return true;
    if ((r.codes || []).indexOf(kurz) >= 0) return true;
    if (!q) return false;
    if (ohneZeichen(r.name + " " + (r.info || "")).indexOf(q) >= 0) return true;
    return q.length >= 4 && (spalten || []).some(function (sp) { return (r.codes || []).indexOf(sp.code) >= 0 && ohneZeichen(sp.name).indexOf(q) >= 0; });
  }
  function strafMarke(code, text) {
    var c = document.createElement("span"); c.className = "strafmarke " + strafFarbe(code); c.textContent = text || code;
    return c;
  }
  function kuerzelZeile(sp) {
    var d = document.createElement("div"); d.className = "legende-zeile";
    d.appendChild(strafMarke(sp.code));
    var n = document.createElement("span"); n.textContent = sp.name; d.appendChild(n);
    return d;
  }
  function regelnStrafen(ziel, frage) {
    if (!regelnDaten) { if (!frage) ziel.appendChild(hinweisKarte("Strafen nicht geladen.")); return; }
    var spalten = regelnDaten.spalten || [], fk = regelnDaten.faustkampf;
    var treffer = (regelnDaten.strafen || []).filter(function (r) { return strafPasst(r, frage, spalten); });
    if (fk && frage && !strafPasst({ name: fk.name + " Faustkampf " + (fk.rollen || []).concat(fk.zusatz || []).map(function (r) { return r.was; }).join(" "), codes: [] }, frage)) fk = null;
    // Handzeichen (Extra): beim ersten Mal ist die Datei vielleicht noch
    // unterwegs - dann zeichnet die Seite danach einmal neu
    var hz = extraAn("zeichen") ? window.Extras || null : null;
    if (extraAn("zeichen") && !hz) ladeExtras().then(function () {
      if (!el("regeln").classList.contains("versteckt")) regelnZeichnen();
    }).catch(function () {});
    function zeile(r, unter, marken, fuellen) {
      var d = regelnZeile(r.name, "", unter, fuellen), kopf = d.querySelector("summary"), b = kopf.querySelector("b"), w = kopf.querySelector(".falt-wert");
      d.classList.add("regeln-strafe");
      // Nicht jeder Browser trennt selbst: "Bandenchec|k"
      b.firstChild.nodeValue = r.name.replace(/([a-zäöü])(check|stoß|verzögerung|griff)(?![a-zäöüß])/g, "$1\u00ad$2");
      var m = document.createElement("span"); m.className = "regeln-marken";
      marken.forEach(function (c) { m.appendChild(strafMarke(c)); });
      if (hz) {
        d.classList.add("mit-zeichen");
        var bild = document.createElement("span"); bild.className = "regeln-zeichen"; bild.setAttribute("aria-hidden", "true");
        var zb = hz.zeichenBild(r.name); if (zb) bild.appendChild(zb);
        kopf.insertBefore(bild, b);
        // Neben Bild und Marken bliebe dem Namen auf dem Handy zu wenig
        w.remove(); if (marken.length) b.appendChild(m);
      } else if (marken.length) kopf.replaceChild(m, w);
      else w.remove();
      return d;
    }
    if (treffer.length || fk) {
      var g = regelnGruppe(ziel, frage ? "Strafen" : "");
      treffer.forEach(function (r) {
        g.appendChild(zeile(r, r.info, r.codes || [], function (box) {
          spalten.forEach(function (sp) { if (r.codes.indexOf(sp.code) >= 0) box.appendChild(kuerzelZeile(sp)); });
          if (!box.childNodes.length) box.appendChild(hinweisKarte("Keine eigene Strafart in der Tabelle."));
          var block = hz && handzeichenBlock(hz, r.name); if (block) box.appendChild(block);
        }));
      });
      if (fk) g.appendChild(zeile(fk, "Faustkampf, Strafe je nach Rolle", [], function (box) {
        (fk.rollen || []).concat(fk.zusatz || []).forEach(function (r) {
          var d = document.createElement("div"); d.className = "rollen-zeile";
          var wer = document.createElement("span"); wer.textContent = r.was; d.appendChild(wer);
          var art = /MS/.test(r.strafe) ? "ms" : r.strafe === "SPD" ? "spd" : /SPD/.test(r.strafe) ? "5spd" : /5/.test(r.strafe) ? "5" : "2";
          d.appendChild(strafMarke(art, r.strafe)); box.appendChild(d);
        });
        var block = hz && handzeichenBlock(hz, fk.name); if (block) box.appendChild(block);
      }));
    }
    var codes = funktion("strafcodes") ? strafSuche(frage) : [];
    if (frage) { if (codes.length) strafCodesZeile(regelnGruppe(ziel, ""), codes, true); return; }
    var mehr = regelnGruppe(ziel, "Nachschlagen");
    mehr.appendChild(regelnZeile("Was die Kürzel heißen", "", "", function (box) {
      spalten.forEach(function (sp) { box.appendChild(kuerzelZeile(sp)); });
    }));
    if (codes.length) strafCodesZeile(mehr, codes, false);
    if (funktion("regelbuch")) mehr.appendChild(regelbuchZeile());
    if (regelnDaten._hinweis) ziel.appendChild(hinweisKarte(regelnDaten._hinweis));
  }
  function regelnZeiten(ziel, frage) {
    if (!zeitenDaten) { if (!frage) ziel.appendChild(hinweisKarte("Spielzeiten nicht geladen.")); return; }
    var meine = naechsteLiga(), q = ohneZeichen(frage), gruppen = [];
    function zeile(l) {
      // Lange Angaben stehen unter dem Namen, kurze rechts daneben
      var sz = (l.spielzeit || "").replace(/(\d) x (\d)/g, "$1\u00a0×\u00a0$2"), kurz = sz.length <= 18;
      return regelnZeile(l.liga, kurz ? sz.replace("Minuten", "Min.") : "", kurz ? "" : sz, function (box) {
        [["Spielzeit", sz], ["Pause", l.pause], ["Verlängerung", l.verlaengerung], ["Penaltys", l.penalty]].forEach(function (p) {
          if (!p[1]) return;
          var r = document.createElement("div"); r.className = "zeiten-wert";
          var k = document.createElement("span"); k.textContent = p[0]; r.appendChild(k);
          var v = document.createElement("b"); v.textContent = p[1]; r.appendChild(v);
          box.appendChild(r);
        });
        if (l.hinweis) { var hw = document.createElement("small"); hw.className = "zeiten-hinweis"; hw.textContent = l.hinweis; box.appendChild(hw); }
        if (l.quelle) { var qu = document.createElement("small"); qu.className = "fundstelle"; qu.textContent = l.quelle; box.appendChild(qu); }
      });
    }
    var ligen = (zeitenDaten.ligen || []).filter(function (l) {
      return !q || ohneZeichen(l.liga + " " + (l.gruppe || "") + " " + (l.spielzeit || "")).indexOf(q) >= 0;
    });
    if (q) {
      if (ligen.length) { var gs = regelnGruppe(ziel, "Spielzeiten"); ligen.forEach(function (l) { gs.appendChild(zeile(l)); }); }
    } else {
      // Die Liga des naechsten Spiels steht zuerst und nur dort
      var eigene = ligen.filter(function (l) { return ligaPasst(l.liga, meine); });
      if (eigene.length) { var ge = regelnGruppe(ziel, "Dein nächstes Spiel"); eigene.forEach(function (l) { ge.appendChild(zeile(l)); }); }
      ligen.forEach(function (l) {
        if (eigene.indexOf(l) >= 0) return;
        var n = l.gruppe || "Ligen", g = gruppen.filter(function (x) { return x.titel === n; })[0];
        if (!g) { g = { titel: n, zeilen: [] }; gruppen.push(g); }
        g.zeilen.push(l);
      });
      gruppen.forEach(function (g) { var gg = regelnGruppe(ziel, g.titel); g.zeilen.forEach(function (l) { gg.appendChild(zeile(l)); }); });
    }
    var alle = (zeitenDaten.allgemein || []).filter(function (p) { return !q || ohneZeichen(p.titel + " " + p.text).indexOf(q) >= 0; });
    if (alle.length && q) regelnPunkte(ziel, "Für alle Spiele", alle.map(function (p) { return regelnPunkt(p.titel, p.text, p.quelle); }));
    else if (alle.length) {
      var ga = regelnGruppe(ziel, "Für alle Spiele");
      alle.forEach(function (p) { ga.appendChild(regelnZeile(p.titel, "", "", function (box) { box.appendChild(regelnPunkt("", p.text, p.quelle)); })); });
    }
    if (!q && zeitenDaten._hinweis) ziel.appendChild(hinweisKarte(zeitenDaten._hinweis));
  }
  function staerkenTabelle(zeilen, meine) {
    // Als Tabelle: Klasse, Feldspieler, Torhueter - so steht es auch in den
    // Bestimmungen, und so liest es sich am Spieltag am besten.
    var tab = document.createElement("div"); tab.className = "staerke-tabelle";
    var kopf = document.createElement("div"); kopf.className = "staerke-kopf";
    ["Altersklasse", "Feld", "Tor"].forEach(function (x) { var c = document.createElement("span"); c.textContent = x; kopf.appendChild(c); });
    tab.appendChild(kopf);
    zeilen.forEach(function (l) {
      var r = document.createElement("div"); r.className = "staerke-zeile" + (ligaPasst(l.liga, meine) ? " meine" : "");
      var n1 = document.createElement("span"); n1.textContent = l.liga; r.appendChild(n1);
      var n2 = document.createElement("b"); n2.textContent = (l.feldspieler || "–").replace(/\s*Feldspieler$/, ""); r.appendChild(n2);
      var n3 = document.createElement("b"); n3.textContent = l.torwart || "–"; r.appendChild(n3);
      tab.appendChild(r);
      if (l.wartezeit || l.folge || l.hinweis) {
        var zus = document.createElement("small"); zus.className = "staerke-zusatz";
        zus.textContent = [l.wartezeit ? "Wartezeit: " + l.wartezeit : "", l.folge ? "Reicht es nicht: " + l.folge : "", l.hinweis].filter(Boolean).join(" · ");
        tab.appendChild(zus);
      }
    });
    var q = (zeilen.filter(function (l) { return l.quelle; })[0] || {}).quelle;
    if (q) { var qe = document.createElement("small"); qe.className = "fundstelle"; qe.textContent = q; tab.appendChild(qe); }
    return tab;
  }
  function regelnStaerken(ziel, frage) {
    var q = ohneZeichen(frage), jetzt = (daten && daten.saison) || "", meine = naechsteLiga();
    if (!sitzungVorhanden()) { if (!q) ziel.appendChild(hinweisKarte("Die Antrittsstärken stehen angemeldeten Kollegen offen.")); return; }
    var st = ((staerkenDaten && staerkenDaten.staerken) || []).filter(function (l) {
      return !q || ohneZeichen(l.liga + " " + (l.gruppe || "") + " " + (l.feldspieler || "")).indexOf(q) >= 0;
    });
    var ein = saisonAuswahl((staerkenDaten && staerkenDaten.einsatz) || [], "was", jetzt).filter(function (e) { return !q || ohneZeichen(e.was).indexOf(q) >= 0; });
    if (!st.length && !ein.length) {
      if (!q) ziel.appendChild(hinweisKarte("Noch nichts hinterlegt. Der Betreiber pflegt die Zahlen unter Admin → Antrittsstärken."));
      return;
    }
    // Die Reihenfolge kommt aus der Datenbank, aber verlassen wir uns
    // nicht darauf. Die laufende Saison gilt am Spieltag, sie steht zuerst
    // und offen, auch wenn die naechste schon eingetragen ist.
    var saisons = [];
    st.slice().sort(function (x, y) {
      var a = x.saison || "", b = y.saison || "";
      if (a !== b) return a === jetzt ? -1 : b === jetzt ? 1 : a < b ? 1 : -1;
      return (x.reihenfolge || 100) - (y.reihenfolge || 100);
    }).forEach(function (l) {
      var n = l.saison || "ohne Saison", g = saisons.filter(function (x) { return x.titel === n; })[0];
      if (!g) { g = { titel: n, zeilen: [] }; saisons.push(g); }
      g.zeilen.push(l);
    });
    var erste = saisons[0], rest = q ? [] : saisons.slice(1);
    (q ? saisons : erste ? [erste] : []).forEach(function (g) {
      var box = document.createElement("div"); box.className = "falt-inhalt regeln-tabelle"; box.appendChild(staerkenTabelle(g.zeilen, meine));
      regelnGruppe(ziel, "Antrittsstärke " + g.titel).appendChild(box);
    });
    if (rest.length) {
      var gr = regelnGruppe(ziel, "Andere Saisons");
      rest.forEach(function (g) { gr.appendChild(regelnZeile("Saison " + g.titel, "", "", function (box) { box.appendChild(staerkenTabelle(g.zeilen, "")); })); });
    }
    // Wer darf eine Klasse tiefer spielen?
    if (ein.length) {
      var ge = regelnGruppe(ziel, "Einsatz eine Klasse tiefer");
      ein.forEach(function (e) {
        // saison_a ist die laufende, saison_b die darauf folgende. Seit v75
        // sagt die Zeile selbst, fuer welche Saison saison_a gilt.
        ge.appendChild(regelnZeile(e.was, "", "", function (box) {
          [[e.saison || jetzt || "diese Saison", e.saison_a], [naechsteSaison(e.saison || jetzt), e.saison_b]].forEach(function (paar) {
            var r = document.createElement("div"); r.className = "zeiten-wert";
            var ks = document.createElement("span"); ks.textContent = paar[0]; r.appendChild(ks);
            var vs = document.createElement("b"); vs.textContent = paar[1] || "nicht möglich"; if (!paar[1]) vs.className = "aus"; r.appendChild(vs);
            box.appendChild(r);
          });
          if (e.hinweis) { var hw = document.createElement("small"); hw.className = "zeiten-hinweis"; hw.textContent = e.hinweis; box.appendChild(hw); }
        }));
      });
    }
  }
  function dokumentZeile(dok) {
    var a = document.createElement("a"); a.className = "falt-kopf"; a.href = dok.url; a.target = "_blank"; a.rel = "noopener";
    var b = document.createElement("b"); b.className = "mit-unter"; b.textContent = dok.titel;
    var sm = document.createElement("small"); sm.textContent = "Stand " + dok.stand + " · PDF"; b.appendChild(sm);
    a.appendChild(b);
    return a;
  }
  function regelnBestimmungen(ziel, frage) {
    if (!bestimmungenDaten) { if (!frage) ziel.appendChild(hinweisKarte("Bestimmungen nicht geladen.")); return; }
    var q = ohneZeichen(frage), dok = bestimmungenDaten.dokumente || [];
    if (q) {
      var funde = [];
      bestimmungenDaten.bereiche.forEach(function (b) {
        b.punkte.forEach(function (p) { if (ohneZeichen(p.text + " " + (p.quelle || "")).indexOf(q) >= 0) funde.push(regelnPunkt(b.titel, p.text, p.quelle)); });
      });
      if (funde.length) regelnPunkte(ziel, "Bestimmungen", funde);
      dok = dok.filter(function (d) { return ohneZeichen(d.titel).indexOf(q) >= 0; });
      if (dok.length) { var gd = regelnGruppe(ziel, "Dokumente"); dok.forEach(function (d) { gd.appendChild(dokumentZeile(d)); }); }
      return;
    }
    var g = regelnGruppe(ziel, "");
    bestimmungenDaten.bereiche.forEach(function (b) {
      g.appendChild(regelnZeile(b.titel, String(b.punkte.length), "", function (box) {
        b.punkte.forEach(function (p) { box.appendChild(regelnPunkt("", p.text, p.quelle)); });
      }));
    });
    var gg = regelnGruppe(ziel, "Dokumente");
    if (funktion("regelbuch")) gg.appendChild(regelbuchZeile());
    var alle = regelnZeile("Bestimmungen des Verbands", String(dok.length), "", function (box) { dok.forEach(function (d) { box.appendChild(dokumentZeile(d)); }); });
    alle.classList.add("regeln-dokliste"); gg.appendChild(alle);
    if (bestimmungenDaten._hinweis) ziel.appendChild(hinweisKarte(bestimmungenDaten._hinweis));
  }
  function regelnZeichnen() {
    var ziel = el("regeln-liste"), frage = el("regeln-filter").value.trim(); ziel.innerHTML = "";
    var stand = { strafen: regelnDaten && regelnDaten.stand, zeiten: zeitenDaten && zeitenDaten.stand,
                  staerken: "Mindestantrittsstärken", bestimmungen: bestimmungenDaten && "EHV NRW, " + bestimmungenDaten.stand }[regelnTeil];
    el("regeln-unter").textContent = stand || "";
    // Gesucht wird ueberall, dann sagen die Reiter nichts mehr
    el("regeln-modus").parentNode.classList.toggle("versteckt", !!frage);
    if (!frage) {
      ({ strafen: regelnStrafen, zeiten: regelnZeiten, staerken: regelnStaerken, bestimmungen: regelnBestimmungen })[regelnTeil](ziel, "");
      return;
    }
    regelnStrafen(ziel, frage);
    // "2" oder "5" meint eine Strafe, keine Ziffer in den Bestimmungen
    if (ohneZeichen(frage).length >= 2) { regelnZeiten(ziel, frage); regelnStaerken(ziel, frage); regelnBestimmungen(ziel, frage); }
    if (!ziel.childNodes.length) ziel.appendChild(hinweisKarte("Nichts gefunden. Versuch es mit einem kürzeren Wort."));
  }
  function hinweisKarte(text) {
    var p = document.createElement("p"); p.className = "meta"; p.style.margin = "12px 0"; p.textContent = text;
    return p;
  }

  // Fassung 368: rechts in jeder Zeile der Einstellungen steht, was gilt -
  // aufklappen muss nur, wer etwas aendern will.
  function faltWerte() {
    function setze(id, text) { var w = el(id) && el(id).querySelector(".falt-wert"); if (w) w.textContent = text || ""; }
    function anzahl(id) {
      var k = [].filter.call(el(id).querySelectorAll("input[type=checkbox]"), function (c) { return !c.closest("label.versteckt"); });
      return [k.filter(function (c) { return c.checked; }).length, k.length];
    }
    function aktiv(id) { var b = el(id).querySelector("button.aktiv"); return b ? b.textContent : ""; }
    var x = anzahl("extras-wahl"), b = anzahl("bereiche"), st = anzahl("start-bausteine"), ka = el("karten-app");
    setze("falt-aussehen", aktiv("thema-wahl"));
    setze("falt-extras", x[0] ? x[0] + " an" : "aus");
    setze("falt-bereiche", b[0] === b[1] ? "alle an" : (b[1] - b[0]) + " aus");
    setze("falt-start", st[0] + " von " + st[1]);
    setze("falt-unterwegs", ka.value === "auto" || !ka.options[ka.selectedIndex] ? "" : ka.options[ka.selectedIndex].text);
  }
  ["change", "click"].forEach(function (art) {
    el("einstellungen").addEventListener(art, function () { setTimeout(faltWerte, 60); });
  });

  // Ein Chip-Titel darf kurz sein, aber nicht mitten im Wort enden -
  // "Spieltag-Checkliste" hat genau ein Zeichen zu viel und wurde zu
  // "Spieltag-Checklis…". Die Leiste rollt ohnehin seitwaerts.
  function kurzTitel(t) {
    if (t.length <= 22) return t;
    var schnitt = t.slice(0, 21);
    var i = Math.max(schnitt.lastIndexOf(" "), schnitt.lastIndexOf("-"));
    return (i > 10 ? schnitt.slice(0, i) : schnitt) + "…";
  }

  // Sprungleiste: Chips, die zu den Abschnitten einer langen Seite springen.
  // Sie zeigt nur, was gerade sichtbar ist - ein Chip auf einen
  // ausgeblendeten Abschnitt fuehrte ins Leere.
  function sprungleiste(leisteId, bereichId, punkte) {
    var leiste = el(leisteId); if (!leiste) return;
    leiste.innerHTML = "";
    var sichtbar = punkte.filter(function (p) {
      var e = typeof p[0] === "string" ? el(p[0]) : p[0];
      return e && !e.classList.contains("versteckt") && e.offsetHeight > 0;
    });
    if (sichtbar.length < 3) { leiste.classList.add("versteckt"); return; }
    sichtbar.forEach(function (p) {
      var c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = p[1];
      c.addEventListener("click", function () {
        var e = typeof p[0] === "string" ? el(p[0]) : p[0];
        if (!e) return;
        if (e.classList.contains("zu")) e.dispatchEvent(new CustomEvent("aufklappen"));
        var kopf = e.previousElementSibling && e.previousElementSibling.classList.contains("abschnitt") ? e.previousElementSibling : e;
        var y = kopf.getBoundingClientRect().top + window.scrollY - 70;
        // Dieselbe Weiche wie beim Sprung in die Einstellungen: ab anderthalb
        // Bildschirmen ist weiches Rollen nur Wartezeit
        var weit = Math.abs(kopf.getBoundingClientRect().top) > window.innerHeight * 1.5;
        window.scrollTo({ top: Math.max(0, y), behavior: weit ? "auto" : "smooth" });
      });
      leiste.appendChild(c);
    });
    leiste.classList.remove("versteckt");
    void bereichId;
  }

  // Kleine Zahlen rechts in den Zeilen unter "Mehr" - auf einen Blick, wo etwas ist
  function mehrZahlen(liste) {
    var ich = profil && profil.slug ? personMit(profil.slug) : null;
    function setze(ziel, text) {
      if (!text) return;
      var a = Array.prototype.filter.call(liste.querySelectorAll("a"), function (x) { return x._ziel === ziel; })[0];
      if (!a || a.querySelector(".falt-wert")) return;
      var p = document.createElement("span"); p.className = "falt-wert"; p.textContent = text; a.appendChild(p);
    }
    if (ich) {
      var gesamt = (ich.statistik && ich.statistik.gesamt) || ich.spiele.length;
      setze("#archiv", gesamt ? gesamt + " Spiele" : "");
      setze("#statistik", ich.statistik ? ich.statistik.saison + " in " + (daten.saison || "der Saison") : "");
      var bis = Date.now() + 14 * 86400000;
      var bald = ich.spiele.filter(function (s) { return !s.vergangen && new Date(s.beginn).getTime() <= bis; }).length;
      setze("#mitfahren", bald ? bald + " in 14 Tagen" : "");
    }
    if (!sitzungVorhanden()) return;
    holeProtokoll().then(function (pl) {
      var grenze = Date.now() - 14 * 86400000;
      var meine = (pl || []).filter(function (e) {
        if (!e.stand || new Date(e.stand).getTime() < grenze) return false;
        return !(profil && profil.slug) || e.slug === profil.slug;
      }).length;
      setze("#aenderungen", meine ? meine + " neue" : "");
      // Was seit dem letzten Besuch dazugekommen ist, faellt auf
      var gesehen = parseInt(lesen("aenderungen-gesehen") || "0", 10) || 0;
      if (!gesehen) return;
      var frisch = (pl || []).filter(function (e) {
        if (!e.stand || new Date(e.stand).getTime() <= gesehen) return false;
        return !(profil && profil.slug) || e.slug === profil.slug;
      }).length;
      var a = Array.prototype.filter.call(liste.querySelectorAll("a"), function (x) { return x._ziel === "#aenderungen"; })[0];
      var p = a && a.querySelector(".falt-wert");
      if (frisch && p) { p.textContent = frisch + " neu"; p.classList.add("frisch"); }
    }).catch(function () {});
  }

  function zeigeEinstellungen(ziel) {
    ansicht("einstellungen"); aktuell = null; window.scrollTo(0, 0);
    [].forEach.call(el("einstellungen").querySelectorAll("details.falt"), function (d) { d.open = false; });
    // "#einstellungen/kalender" kommt aus der Kalenderkarte, "konto-push" aus
    // dem Adminbereich: die Zeile geht auf und rueckt ins Bild. Das Konto
    // kommt vom Server, also mehrmals nachsehen.
    if (ziel) {
      var gefunden = false;
      [120, 500, 1200, 2400].forEach(function (ms) { setTimeout(function () {
        var k = el(ziel === "kalender" ? "kalender-einst" : ziel);
        if (gefunden || !k || el("einstellungen").classList.contains("versteckt")) return;
        gefunden = true;
        var d = k.closest("details.falt"); if (d) { d.open = true; k = d; }
        window.scrollTo(0, Math.max(0, k.getBoundingClientRect().top + window.scrollY - 70));
        k.classList.add("hervor");
        setTimeout(function () { k.classList.remove("hervor"); }, 2200);
      }, ms); });
    }
    bereicheRendern(); extrasRendern(); startBausteineRendern(); startOrdnungRendern(); schnellWahlRendern(); tabWahlRendern(); pushVerlaufRendern(); adminZeileRendern();
    faltWerte();
    var kb = el("konto-bereich"); kb.innerHTML = "";
    // Ohne Konto bleibt unten nur die Sicherung
    [].forEach.call(el("konto-unten").querySelectorAll(".vom-konto"), function (z) { z.remove(); });
    if (!sitzungVorhanden()) {
      var k = document.createElement("a"); k.href = "#mitglieder"; k.className = "hinweis"; k.style.display = "flex"; k.style.textDecoration = "none"; k.style.color = "inherit"; k.style.marginBottom = "12px";
      k.appendChild(ikone("i-lock")); var t = document.createElement("span"); t.innerHTML = "<b>Konto</b>: anmelden oder anlegen für Abrechnung, Spielmappe und Push ›"; k.appendChild(t); kb.appendChild(k);
      return;
    }
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) {
      if (!st.eingerichtet || !st.session) return;
      return window.Mitglieder.kontoRendern(kb);
    }).catch(function () {});
  }

  // ------------------------------------------------------------ Hallenkarte

  // Leaflet liest Text in einem Popup als HTML. Name und Wohnort tragen die
  // Kollegen selbst ein, deshalb geht alles Fremde als Knoten hinein.
  function kartenText(text, klein) {
    var d = document.createElement("div"); d.textContent = text;
    if (klein) { d.appendChild(document.createElement("br")); var s = document.createElement("small"); s.textContent = klein; d.appendChild(s); }
    return d;
  }
  var leafletGeladen = null;
  function ladeLeaflet() {
    if (leafletGeladen) return leafletGeladen;
    leafletGeladen = new Promise(function (ok, nein) {
      var css = document.createElement("link"); css.rel = "stylesheet"; css.href = "fremd/leaflet-1.9.4.css";
      css.integrity = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H"; css.crossOrigin = "anonymous"; document.head.appendChild(css);
      var js = document.createElement("script"); js.src = "fremd/leaflet-1.9.4.js";
      js.integrity = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH"; js.crossOrigin = "anonymous";
      js.onload = function () { ok(window.L); }; js.onerror = function () { nein(new Error("Karte nicht ladbar")); };
      document.head.appendChild(js);
    });
    return leafletGeladen;
  }
  var karteObjekt = null;
  // Gemessen bei 375 px: die Karte war 568 px hoch und begann bei 163 -
  // die Legende darunter lag unter der Leiste, und weil Leaflet auf seinem
  // Kasten "touch-action:none" setzt, verschluckt die Karte jede Wischgeste.
  // Man kam also mit dem Finger gar nicht an das, was unter ihr stand.
  // Deshalb bekommt sie genau den Platz zwischen Kopf und Leiste: dann gibt
  // es nichts mehr, wohin gescrollt werden muesste.
  function kartenHoeheSetzen(div) {
    var leiste = document.querySelector("nav.leiste");
    // Nicht ueber offsetParent pruefen: die Leiste steht "fixed", da ist
    // offsetParent immer null - die Hoehe sagt es ehrlicher.
    var lr = leiste && leiste.getBoundingClientRect();
    var unten = lr && lr.height > 0 ? lr.top : window.innerHeight;
    var legende = el("karte").querySelector(".karten-legende");
    // Beide Masse im selben Bezug: die Leiste steht fest am Fensterrand,
    // die Karte wandert beim Scrollen. Ohne das "+ scrollY" wuchs die
    // Karte um genau den Betrag, um den die Seite gerade gescrollt war.
    var oben = div.getBoundingClientRect().top + window.scrollY;
    var frei = unten - oben - (legende ? legende.offsetHeight + 8 : 0) - 12;
    var neu = Math.max(260, Math.round(frei));
    // Mit Rangliste darunter nicht den ganzen Schirm - sonst sieht man sie nicht
    if (el("karte").querySelector(".karten-rang")) neu = Math.min(neu, 320);
    if (Math.abs(neu - div.offsetHeight) < 2) return false;
    div.style.height = neu + "px";
    return true;
  }
  // "meine": die Hallen, in denen man schon gepfiffen hat (Fassung 322).
  // Die Zahl je Halle kommt aus der eigenen Statistik (hallen_alle).
  // Fassung 343: Hallen nach Pucks - Farbe nach dem Mittel aus Kabine,
  // Parken und Eis aller Bewertungen, darunter die Rangliste.
  function puckFarbe(g) { return g >= 4 ? "#1d8a4a" : g >= 3 ? "#d99a00" : "#c0392b"; }
  // Fassung 350: Reihenfolge der Bestenliste. Gleicher angezeigter Wert
  // (eine Nachkommastelle) = gleicher Platz, der naechste zaehlt weiter
  // (1, 2, 2, 4). Bei Gleichstand steht vorn, wer mehr Bewertungen hat.
  function rangFolge(wertung, wahl, nur) {
    function gerundet(n) { return Math.round(wertung[n][wahl] * 10) / 10; }
    var namen = Object.keys(wertung || {}).filter(function (n) { return wertung[n][wahl] != null && (!nur || nur[n]); }).sort(function (a, b) {
      return gerundet(b) - gerundet(a) || wertung[b].n - wertung[a].n || a.localeCompare(b, "de");
    });
    var aus = [], rang = 0, vorher = null;
    namen.forEach(function (n, i) {
      var w = gerundet(n);
      if (w !== vorher) { rang = i + 1; vorher = w; }
      aus.push({ name: n, wert: wertung[n][wahl], n: wertung[n].n, rang: rang });
    });
    return aus;
  }
  // Fassung 350: die Bestenliste steht jetzt vor der Karte - oben ein
  // Treppchen mit den ersten drei, darunter alle weiteren mit Balken. Mit
  // "Nur meine Hallen" die, in denen man selbst schon gepfiffen hat.
  function puckRangliste(wertung) {
    var ich = profil && personMit(profil.slug), st = ich && ich.statistik, war = {};
    ((st && (st.hallen_alle || st.hallen)) || []).forEach(function (x) { war[x[0]] = x[1]; });
    var hatWar = Object.keys(war).length > 0;
    var box = document.createElement("div"); box.className = "karte karten-rang";
    var h4 = document.createElement("h4"); h4.textContent = "Bestenliste der Hallen"; box.appendChild(h4);
    var unter = document.createElement("p"); unter.className = "meta rang-unter";
    var bewertetZahl = Object.keys(wertung).length;
    unter.textContent = "Mittel aller Bewertungen von Kollegen · " + bewertetZahl + (bewertetZahl === 1 ? " Halle" : " Hallen") + " bewertet";
    box.appendChild(unter);
    var chips = document.createElement("div"); chips.className = "rang-chips";
    var podest = document.createElement("div"); podest.className = "rang-podest";
    var liste = document.createElement("ol"); liste.className = "rang-liste";
    var wahl = lesen("rang-wahl") || "gesamt", nur = false;
    if (!/^(gesamt|kabine|parken|eis)$/.test(wahl)) wahl = "gesamt";
    [["gesamt", "Gesamt"], ["kabine", "Kabine"], ["parken", "Parken"], ["eis", "Eis"]].forEach(function (x) {
      var c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = x[1]; c._w = x[0];
      c.addEventListener("click", function () { wahl = x[0]; schreiben("rang-wahl", wahl); zeichnen(); });
      chips.appendChild(c);
    });
    var nurChip = null;
    if (hatWar) {
      nurChip = document.createElement("button"); nurChip.type = "button"; nurChip.className = "chip rang-nur"; nurChip.textContent = "Nur meine Hallen";
      nurChip.addEventListener("click", function () { nur = !nur; zeichnen(); });
      chips.appendChild(nurChip);
    }
    function wertText(w) { return w.toFixed(1).replace(".", ","); }
    function unterzeile(e) {
      return [e.n + (e.n === 1 ? " Bewertung" : " Bewertungen"), e.n < 2 ? "wenig Stimmen" : "", war[e.name] ? "du: " + war[e.name] + "×" : ""].filter(Boolean).join(" · ");
    }
    function podestKarte(e, pos) {
      var a = document.createElement("a"); a.className = "rang-platz pos-" + pos + " rang-" + Math.min(e.rang, 4); a.href = "#halle/" + hallenSlug(e.name);
      var md = document.createElement("span"); md.className = "rang-medaille"; md.textContent = e.rang; a.appendChild(md);
      var nm = document.createElement("b"); nm.className = "rang-platz-name"; nm.textContent = e.name; a.appendChild(nm);
      // Die kleine Puck-Leiste ging auf der hellen Flaeche unter - die
      // Zahl in der Ampelfarbe der Karte sagt dasselbe auf einen Blick
      var wt = document.createElement("span"); wt.className = "rang-platz-wert"; wt.textContent = wertText(e.wert);
      wt.style.color = puckFarbe(e.wert); a.appendChild(wt);
      var sm = document.createElement("small"); sm.textContent = unterzeile(e); a.appendChild(sm);
      return a;
    }
    function zeichnen() {
      Array.prototype.forEach.call(chips.children, function (c) {
        var an = c === nurChip ? nur : c._w === wahl; c.classList.toggle("aktiv", an); c.setAttribute("aria-pressed", an ? "true" : "false");
      });
      podest.innerHTML = ""; liste.innerHTML = "";
      var folge = rangFolge(wertung, wahl, nur ? war : null);
      if (!folge.length) {
        podest.className = "rang-podest versteckt";
        var leer = document.createElement("li"); leer.className = "meta";
        leer.textContent = nur ? "Von deinen Hallen ist noch keine bewertet." : "Noch keine Halle bewertet. Bewerten geht nach einem eigenen Spiel auf der Spielseite.";
        liste.appendChild(leer); return;
      }
      var oben = folge.slice(0, Math.min(3, folge.length));
      podest.className = "rang-podest anzahl-" + oben.length;
      // Einmal je Sitzung fallen die Medaillen ein - Bronze, Silber, Gold
      var erstes = false;
      try { erstes = !sessionStorage.getItem("rang-einfall"); sessionStorage.setItem("rang-einfall", "1"); } catch (e) {}
      if (erstes) podest.classList.add("einfallen");
      oben.forEach(function (e, i) { podest.appendChild(podestKarte(e, i)); });
      folge.slice(oben.length).forEach(function (e) {
        var li = document.createElement("li"), a = document.createElement("a");
        a.className = "rang-zeile"; a.href = "#halle/" + hallenSlug(e.name);
        var nr = document.createElement("span"); nr.className = "rang-nr"; nr.textContent = e.rang; a.appendChild(nr);
        var nm = document.createElement("span"); nm.className = "rang-name"; nm.textContent = e.name;
        var sm = document.createElement("small"); sm.textContent = unterzeile(e); nm.appendChild(sm); a.appendChild(nm);
        var bl = document.createElement("span"); bl.className = "rang-balken";
        var fl = document.createElement("i"); fl.style.width = Math.round(e.wert / 5 * 100) + "%"; fl.style.background = puckFarbe(e.wert); bl.appendChild(fl);
        a.appendChild(bl);
        var wt = document.createElement("b"); wt.className = "rang-wert"; wt.textContent = wertText(e.wert); a.appendChild(wt);
        li.appendChild(a); liste.appendChild(li);
      });
    }
    // Fassung 351: Hallen, die man nach einem eigenen Spiel noch bewerten
    // kann (drei Wochen lang, wie auf der Spielseite) - mit Sprung direkt
    // zum Bewerten
    var offenBox = document.createElement("div"); offenBox.className = "rang-offen versteckt";
    box.appendChild(offenBox);
    var jetztMs = Date.now(), kandidaten = {};
    (daten.spiele || []).forEach(function (s) {
      if (!s.halle || !istMeins(s)) return;
      var tage = (jetztMs - new Date(s.beginn).getTime()) / 86400000;
      if (tage <= 0.05 || tage >= 21) return;
      if (!kandidaten[s.halle] || kandidaten[s.halle].beginn < s.beginn) kandidaten[s.halle] = s;
    });
    if (Object.keys(kandidaten).length && window.Mitglieder && window.Mitglieder.meineBewertungen) window.Mitglieder.meineBewertungen().then(function (meine) {
      if (!meine || !offenBox.isConnected) return;
      var offen = Object.keys(kandidaten).filter(function (h) { return !meine[h]; });
      if (!offen.length) return;
      var t = document.createElement("b"); t.textContent = offen.length === 1 ? "Diese Halle kannst du noch bewerten" : "Diese Hallen kannst du noch bewerten"; offenBox.appendChild(t);
      offen.forEach(function (h) {
        var s = kandidaten[h], a = document.createElement("a"); a.className = "rang-offen-link";
        a.href = "#spiel/" + encodeURIComponent(kennungVon(s));
        a.appendChild(document.createTextNode(h));
        var sm = document.createElement("small"); sm.textContent = "dein Spiel am " + datumKurz(new Date(s.beginn)); a.appendChild(sm);
        var pf = document.createElement("span"); pf.className = "pfeil"; pf.textContent = "›"; a.appendChild(pf);
        a.addEventListener("click", function () { bewertenSprung = true; });
        offenBox.appendChild(a);
      });
      offenBox.classList.remove("versteckt");
    }).catch(function () {});
    box.appendChild(chips); box.appendChild(podest); box.appendChild(liste);
    var fuss = document.createElement("p"); fuss.className = "meta rang-fuss";
    fuss.textContent = "Bewerten kannst du nach einem eigenen Spiel auf der Spielseite. Die Karte darunter zeigt dieselben Werte als Farbe.";
    box.appendChild(fuss);
    zeichnen();
    var kd = el("karte-div");
    kd.parentNode.insertBefore(box, kd);
  }
  // Fassung 350: Alle / Meine / Bestenliste als Reiter oben auf der
  // Hallenkarte. Vorher standen "Meine Hallen zeigen" und "Nach Pucks"
  // klein unter der Legende, unter der Karte - kaum einer fand sie.
  function kartenReiter(modus) {
    var alt = el("karte").querySelector(".karten-reiter"); if (alt) alt.remove();
    var ich = profil && personMit(profil.slug), st = ich && ich.statistik;
    var reiter = [["#karte", "Alle Hallen", !modus]];
    if (st && (st.hallen_alle || st.hallen)) reiter.push(["#karte/meine", "Meine", modus === "meine"]);
    if (sitzungVorhanden() && funktion("hallen")) reiter.push(["#karte/pucks", "Bestenliste", modus === "pucks"]);
    if (extraAn("stempel") && ich) {
      // Vier Reiter passen bei 375 px nur mit kurzem ersten Namen
      if (reiter.length > 2) reiter[0][1] = "Alle";
      reiter.push(["#karte/stempel", "Stempel", modus === "stempel"]);
    }
    if (reiter.length < 2) return;
    var nav = document.createElement("div"); nav.className = "karten-reiter" + (reiter.length > 3 ? " vier" : ""); nav.setAttribute("role", "tablist");
    reiter.forEach(function (r) {
      var a = document.createElement("a"); a.href = r[0]; a.setAttribute("role", "tab");
      a.setAttribute("aria-selected", r[2] ? "true" : "false");
      if (r[2]) a.className = "aktiv";
      if (r[0] === "#karte/pucks") { var pk = document.createElement("span"); pk.className = "reiter-puck"; pk.setAttribute("aria-hidden", "true"); a.appendChild(pk); }
      a.appendChild(document.createTextNode(r[1]));
      // replace: zwischen den Reitern wechseln soll die Zurueck-Kette
      // nicht verlaengern
      a.addEventListener("click", function (ev) { ev.preventDefault(); location.replace(r[0]); });
      nav.appendChild(a);
    });
    var kopf = el("karte").querySelector(".profilzeile");
    kopf.parentNode.insertBefore(nav, kopf.nextSibling);
  }
  // Extra "Stempelheft": je Halle, in der man gepfiffen hat, ein Stempel.
  // Was drinsteht, rechnet Extras.stempelListe aus derselben Liste wie das
  // Archiv; hier steht nur, woher sie kommt und was schon gesehen ist.
  function zeigeStempelheft() {
    var sek = el("karte"), slug = profil.slug;
    el("karte-unter").textContent = "deine Hallen als Stempel";
    var box = document.createElement("div"); box.className = "stempelheft"; box.appendChild(skelettKarte(220));
    sek.insertBefore(box, el("karte-div"));
    Promise.all([archivSpiele(slug, false), ladeExtras()]).then(function (r) {
      if (!box.isConnected) return;
      var liste = r[1].stempelListe(r[0], Object.keys(daten.hallen || {}), daten.adressen || {}, Date.now());
      var da = liste.filter(function (x) { return x.n; }), gesehen = null;
      try { gesehen = JSON.parse(lesen("stempel-gesehen") || "null"); } catch (e) {}
      // Beim ersten Mal faellt nur der juengste Stempel, sonst haemmert das
      // ganze Heft auf einmal
      var frisch = (gesehen ? da.filter(function (x) { return gesehen.indexOf(x.name) < 0; }) : da.slice(-1)).map(function (x) { return x.name; });
      box.innerHTML = "";
      box.appendChild(da.length ? r[1].stempelheft({ liste: liste, frisch: frisch, ziel: function (n) { return "#halle/" + hallenSlug(n); } })
        : leerZustand("Noch kein Stempel. Den ersten gibt es nach deinem ersten Spiel im Archiv.", null));
      schreiben("stempel-gesehen", JSON.stringify(da.map(function (x) { return x.name; })));
    }).catch(function () {
      if (!box.isConnected) return;
      box.innerHTML = ""; box.appendChild(leerZustand("Das Stempelheft ließ sich gerade nicht laden.", { label: "Noch einmal", fn: function () { zeigeKarte("stempel"); } }));
    });
  }
  function zeigeKarte(modus) {
    ansicht("karte"); aktuell = null; window.scrollTo(0, 0);
    kartenReiter(modus);
    var altRang = el("karte").querySelector(".karten-rang"); if (altRang) altRang.remove();
    var altHeft = el("karte").querySelector(".stempelheft"); if (altHeft) altHeft.remove();
    el("karte").classList.toggle("nur-stempel", modus === "stempel");
    if (modus === "stempel") { zeigeStempelheft(); return; }
    var wertungHolen = modus === "pucks" && sitzungVorhanden() && funktion("hallen")
      ? ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
          .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.hallenWertungen ? window.Mitglieder.hallenWertungen() : null; })
          .catch(function () { return null; })
      : Promise.resolve(null);
    if (modus === "pucks" && !sitzungVorhanden()) toast("Die Bewertungen der Kollegen gibt es nach der Anmeldung.", "");
    var ich = profil && personMit(profil.slug), st = ich && ich.statistik;
    var besucht = null;
    if (modus === "meine") {
      besucht = {};
      ((st && (st.hallen_alle || st.hallen)) || []).forEach(function (x) { besucht[x[0]] = x[1]; });
      if (!Object.keys(besucht).length) { toast("Noch keine Hallen im Archiv.", ""); besucht = null; }
    }
    el("karte-unter").textContent = besucht ? "deine Hallen aus dem Archiv" : "alle Hallen aus den Einteilungen";
    var div = el("karte-div");
    Promise.all([ladeLeaflet(), wertungHolen]).then(function (lw) {
      var L = lw[0], wertung = lw[1];
      kartenReiter(modus);
      if (wertung) el("karte-unter").textContent = "Hallen nach Pucks, bewertet von Kollegen";
      if (karteObjekt) { karteObjekt.remove(); karteObjekt = null; }
      div.innerHTML = "";
      // Oben links erreicht ein Daumen auf einem langen Telefon nicht.
      var m = L.map(div, { scrollWheelZoom: false, zoomControl: false });
      L.control.zoom({ position: "bottomright" }).addTo(m);
      karteObjekt = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(m);
      var meine = {};
      if (profil && personMit(profil.slug)) personMit(profil.slug).spiele.forEach(function (s) { if (!s.vergangen && s.halle) meine[s.halle] = (meine[s.halle] || 0) + 1; });
      var anzahl = {};
      (daten.spiele || []).forEach(function (s) { if (!s.vergangen && s.halle) anzahl[s.halle] = (anzahl[s.halle] || 0) + 1; });
      var punkte = [];
      // Blau: da hast du Spiele. Grau: Halle mit Spielen von Kollegen.
      // Hell: Halle ohne kommende Spiele. Orange: zu Hause.
      var MEIN = "#1d5a99", ANDERE = "#6b7280", LEER = "#c3c8d2", GEPFIFFEN = "#1d8a4a";
      var hallenNamen = Object.keys(daten.hallen || {});
      // Fassung 348: Orte ohne Halle ("in Soest") - grau gestrichelt, damit
      // die Luecke auffaellt, nicht nur in der Pflege
      var orte = {};
      if (!wertung && !besucht) (daten.spiele || []).forEach(function (s) {
        if (!s.vergangen && !s.halle && s.ort_hinweis) (orte[s.ort_hinweis] = orte[s.ort_hinweis] || []).push(s);
      });
      if (besucht) {
        var dabei = hallenNamen.filter(function (n) { return besucht[n]; }).length;
        el("karte-unter").textContent = "du warst in " + dabei + " von " + hallenNamen.length + " Hallen";
      }
      hallenNamen.forEach(function (name) {
        var k = daten.hallen[name]; if (!k) return;
        if (wertung) {
          var w = wertung[name];
          var pc = L.circleMarker([k[0], k[1]], { radius: w ? 9 : 4, color: "#ffffff", fillColor: w ? puckFarbe(w.gesamt) : LEER,
            fillOpacity: w ? .95 : .6, weight: 2 }).addTo(m);
          var pi = document.createElement("div");
          var pb = document.createElement("b"); pb.textContent = name; pi.appendChild(pb);
          var pt = document.createElement("div");
          pt.textContent = w ? ["kabine", "parken", "eis"].filter(function (x) { return w[x] != null; }).map(function (x) {
            return { kabine: "Kabine", parken: "Parken", eis: "Eis" }[x] + " " + w[x].toFixed(1).replace(".", ",");
          }).join(" · ") + " (" + w.n + ")" : "noch nicht bewertet";
          pi.appendChild(pt);
          var pa = document.createElement("a"); pa.href = "#halle/" + hallenSlug(name); pa.textContent = "Hallen-Seite ›"; pi.appendChild(pa);
          pc.bindPopup(pi);
          punkte.push([k[0], k[1]]);
          return;
        }
        if (besucht) {
          var n = besucht[name] || 0;
          var bc = L.circleMarker([k[0], k[1]], { radius: n ? Math.min(15, 6 + Math.round(Math.sqrt(n) * 2)) : 4, color: "#ffffff",
            fillColor: n ? GEPFIFFEN : LEER, fillOpacity: n ? .95 : .7, weight: 2 }).addTo(m);
          var bi = document.createElement("div");
          var bb = document.createElement("b"); bb.textContent = name; bi.appendChild(bb);
          var bp = document.createElement("div"); bp.textContent = n ? n + (n === 1 ? " Spiel" : " Spiele") + " hier gepfiffen" : "hier noch nicht"; bi.appendChild(bp);
          var ba = document.createElement("a"); ba.href = "#halle/" + hallenSlug(name); ba.textContent = "Hallen-Seite ›"; bi.appendChild(ba);
          bc.bindPopup(bi);
          if (n) punkte.push([k[0], k[1]]);
          return;
        }
        var mein = !!meine[name], belegt = !!anzahl[name];
        var farbe = mein ? MEIN : belegt ? ANDERE : LEER;
        var c = L.circleMarker([k[0], k[1]], { radius: mein ? 10 : belegt ? 7 : 5, color: "#ffffff", fillColor: farbe, fillOpacity: .95, weight: 2 }).addTo(m);
        var inhalt = document.createElement("div");
        var b = document.createElement("b"); b.textContent = name; inhalt.appendChild(b);
        var p = document.createElement("div"); p.textContent = (anzahl[name] || 0) + " kommende Spiele" + (mein ? " · " + meine[name] + " eigene" : ""); inhalt.appendChild(p);
        var a = document.createElement("a"); a.href = "#halle/" + hallenSlug(name); a.textContent = "Hallen-Seite ›"; inhalt.appendChild(a);
        var adr = (daten.adressen || {})[name];
        var rl = document.createElement("a"); rl.href = kartenLink(adr || name); rl.target = "_blank"; rl.rel = "noopener";
        rl.textContent = "Route ›"; rl.style.marginLeft = "10px"; inhalt.appendChild(rl);
        c.bindPopup(inhalt);
        punkte.push([k[0], k[1]]);
      });
      if (wertung) {
        kartenLegende(null, null, null, [["#1d8a4a", "gut (ab 4)"], ["#d99a00", "mittel (3 bis 4)"], ["#c0392b", "schwach (unter 3)"],
          [LEER, "nicht bewertet"], ["#d97706", "zu Hause"]], null);
        puckRangliste(wertung);
      } else if (besucht) kartenLegende(null, null, null, [[GEPFIFFEN, "schon gepfiffen (größer = öfter)"], [LEER, "noch nicht"], ["#d97706", "zu Hause"]], null);
      else kartenLegende(MEIN, ANDERE, LEER, null, null);
      if (Object.keys(orte).length) {
        var lgo = el("karte").querySelector(".karten-legende");
        if (lgo) {
          var so = document.createElement("span"); var io = document.createElement("i"); io.className = "ort-offen";
          so.appendChild(io); so.appendChild(document.createTextNode("Ort ohne Halle")); lgo.insertBefore(so, lgo.querySelector(".karten-wechsel"));
        }
        Object.keys(orte).forEach(function (ort) {
          ortKoordinaten(ort).then(function (ko) {
            if (!ko || karteObjekt !== m) return;
            var om = L.circleMarker(ko, { radius: 9, color: "#6b7280", weight: 2, dashArray: "3 3", fillColor: "#ffffff", fillOpacity: .9 }).addTo(m);
            var oi = document.createElement("div");
            var ob = document.createElement("b"); ob.textContent = ort + ": Halle offen"; oi.appendChild(ob);
            var ot = document.createElement("div"); ot.textContent = orte[ort].length + (orte[ort].length === 1 ? " Spiel" : " Spiele") + ", esrw.de nennt nur den Ort"; oi.appendChild(ot);
            var oa = document.createElement("a"); oa.href = "#spiel/" + encodeURIComponent(kennungVon(orte[ort][0])); oa.textContent = "Zum Spiel ›"; oi.appendChild(oa);
            om.bindPopup(oi);
            // Fassung 349: gleich hier zuordnen (Pflege) oder den Hinweis
            // schicken (Kollegen) - geladen erst, wenn das Popup aufgeht
            if (sitzungVorhanden()) {
              var oz = document.createElement("div"); oz.className = "karte-ort-zuordnen"; oi.appendChild(oz);
              var geladen = false;
              om.on("popupopen", function () {
                if (geladen) return; geladen = true;
                ladeMitglieder().then(function (M) {
                  return M.bereit(mitgliederKontext()).then(function () {
                    if (M.ortZuordnenFeld) return M.ortZuordnenFeld(ort, oz, function () { ortErledigt(m, om, ko); }, kennungVon(orte[ort][0]));
                  });
                }).then(function () { if (om.getPopup()) om.getPopup().update(); }).catch(function () {});
              });
            }
          });
        });
      }
      function fertig(heim) {
        // Die Heimat kommt aus einem Promise. Wer bis dahin weitergeblaettert
        // hat (Karte -> Pucks), hat diese Karte schon entfernt; fitBounds
        // warf dann in Leaflet, und das .catch unten rief fertig() gleich
        // noch einmal (Fassung 352, Hash-Durchlauf).
        if (karteObjekt !== m) return;
        if (heim) {
          var hm = L.circleMarker([heim.lat, heim.lon], { radius: 8, color: "#fff", fillColor: "#d97706", fillOpacity: 1, weight: 3 }).addTo(m).bindPopup("Zuhause");
          [25, 50].forEach(function (km) { L.circle([heim.lat, heim.lon], { radius: km * 1000, color: "#d97706", weight: 1, fill: false, dashArray: "4 6" }).addTo(m); });
          punkte.push([heim.lat, heim.lon]);
          // Hier stand danach dauerhaft nur noch "Ringe: 25 und 50 km von
          // zu Hause". Die Unterzeile sagte dann nicht mehr, was die Seite
          // zeigt, sondern was einmal dazukam - und zurueckgesetzt hat sie
          // niemand. Die Ringe sind ein Zusatz, kein Thema der Seite.
          el("karte-unter").textContent = amStueck((besucht || wertung ? el("karte-unter").textContent : "alle Hallen") + " · Ringe 25 und 50 km von zu Hause");
        }
        // Nah ranzoomen: mit Heimat die Hallen im Umkreis von 120 km, sonst der
        // Kern der Hallen. Ohne das zieht ein einzelnes Auswaertsspiel (Berlin)
        // den Ausschnitt auf halb Europa.
        var nah = heim ? punkte.filter(function (pt) { return kmZwischen(pt, [heim.lat, heim.lon]) <= 120; }) : kernPunkte(punkte);
        if (nah.length < 2) nah = punkte;
        // Erst Groesse melden, dann einpassen - sonst rechnet Leaflet mit einem
        // Kasten von 0 Pixeln und zeigt halb Europa.
        function einpassen() {
          if (karteObjekt !== m) return;
          kartenHoeheSetzen(div);
          m.invalidateSize();
          if (nah.length) m.fitBounds(nah, { padding: [24, 24], maxZoom: 11 }); else m.setView([51.4, 7.3], 8);
        }
        einpassen();
        setTimeout(einpassen, 250);
        // Drehen des Telefons oder die ein- und ausfahrende Adresszeile
        // aendern die freie Hoehe - sonst bliebe die Karte auf dem alten Mass.
        if (!div._hoehenLauscher) {
          div._hoehenLauscher = true;
          window.addEventListener("resize", function () {
            if (el("karte").classList.contains("versteckt") || !karteObjekt) return;
            if (kartenHoeheSetzen(div)) karteObjekt.invalidateSize();
          });
        }
      }
      if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) { return st.eingerichtet && st.session ? window.Mitglieder.heimat() : null; }).then(fertig).catch(function () { fertig(null); });
      else fertig(null);
    }).catch(function (e) { div.textContent = "Karte konnte nicht geladen werden: " + e.message; });
  }

  // Fassung 349: zugeordnet - die graue Marke wird gruen, ein Haken springt
  // auf, dann ist sie weg. Die Halle selbst steht ja schon auf der Karte.
  function ortErledigt(m, om, ko) {
    m.closePopup();
    om.setStyle({ color: "#1d8a4a", dashArray: null, fillColor: "#1d8a4a", fillOpacity: 1 });
    var hk = L.marker(ko, { interactive: false, icon: L.divIcon({ className: "ort-erledigt", html: "<span>✓</span>", iconSize: [30, 30] }) }).addTo(m);
    setTimeout(function () { if (m.hasLayer(om)) m.removeLayer(om); if (m.hasLayer(hk)) m.removeLayer(hk); }, 1600);
  }
  // Fassung 348: Lage eines Orts fuer die Karte, einmal je Ort und Geraet
  // bei OpenStreetMap gefragt (wie "Adresse suchen" in der Pflege)
  function ortKoordinaten(ort) {
    var schl = "ortkoord:" + ort;
    try { var g = JSON.parse(lesen(schl) || "null"); if (g && g.length === 2) return Promise.resolve(g); } catch (e) {}
    return fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de,nl,be&q=" + encodeURIComponent(ort))
      .then(function (r) { return r.json(); })
      .then(function (t) {
        if (!t || !t.length) return null;
        var k = [parseFloat(t[0].lat), parseFloat(t[0].lon)];
        schreiben(schl, JSON.stringify(k));
        return k;
      }).catch(function () { return null; });
  }

  // ------------------------------------------- Kalenderdatei mit Abfahrtsalarm

  function icsText(t) { return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  function icsZeit(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function icsHerunterladen(zeilen, dateiname) {
    var blob = new Blob([zeilen.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = dateiname;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }
  // Ein einzelnes Spiel als Kalenderdatei (mit Abfahrt, wenn die Strecke bekannt ist)
  function einzelIcs(s) {
    var lauf = sitzungVorhanden() && s.halle ? ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); }).then(function (st) { return st.eingerichtet && st.session ? wegZumSpiel(s) : null; }).catch(function () { return null; }) : Promise.resolve(null);
    lauf.then(function (sk) {
      var zeilen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Einteilungen//Einzel//DE", "CALSCALE:GREGORIAN"];
      zeilen = zeilen.concat(icsEvent(s, sk)); zeilen.push("END:VCALENDAR");
      icsHerunterladen(zeilen, "spiel-" + s.beginn.slice(0, 10) + ".ics");
      toast("Kalenderdatei erzeugt, öffnen und in den Kalender übernehmen.", "gut");
    });
  }
  // Wie viele Minuten vor dem Kalenderbeginn der Abfahrtswecker klingelt.
  // Bis Fassung 288 stand der Termin hier immer zum Treffpunkt und mit
  // festem Wecker "-PT1H" - wer im Kalender "zum Anpfiff" und andere
  // Wecker eingestellt hatte, bekam in der Datei trotzdem das Alte.
  var ABFAHRT_VORWARNUNG = 10;
  // Spielende wie im Kalender (spieldauer_minuten ab Anpfiff) plus die
  // reine Fahrzeit ohne Reserve: zurueck drängt nichts.
  function zuhauseUm(s, minuten) {
    return new Date(new Date(s.beginn).getTime() + ((daten.spieldauer_minuten || 150) + (minuten || 0)) * 60000);
  }
  // Fassung 368: zwei Spiele an einem Tag. Zum zweiten faehrt man von der
  // ersten Halle, nicht noch einmal von zuhause; in derselben Halle gar
  // nicht. Gerechnet wird wie in spiel_davor() (push_senden.py).
  function spielAmTag(spiele, s, danach) {
    var b = new Date(s.beginn), tag = b.toDateString();
    return (spiele || []).filter(function (x) {
      var d = new Date(x.beginn);
      return (danach ? d > b : d < b) && d.toDateString() === tag && !istAbgesagt(kennungVon(x));
    }).sort(function (x, y) { return (x.beginn < y.beginn ? -1 : 1) * (danach ? 1 : -1); })[0] || null;
  }
  // { minuten, km, von: Spiel davor oder null, heim: Minuten nach Hause }.
  // Ohne minuten gibt es nichts zu fahren oder der Weg ist nicht bekannt.
  function wegZumSpiel(s) {
    var M = window.Mitglieder, ich = profil && personMit(profil.slug);
    var vor = ich ? spielAmTag(ich.spiele, s) : null, nach = ich ? spielAmTag(ich.spiele, s, true) : null;
    return Promise.all([M.abfahrt(s.halle), vor && vor.halle && vor.halle !== s.halle ? M.weiterfahrt(vor.halle, s.halle) : null]).then(function (r) {
      var heim = r[0], weg = vor ? r[1] : heim;
      if (!heim && !weg) return null;
      return { minuten: weg ? weg.minuten : null, km: weg ? weg.km : null, art: weg ? weg.art : null,
               von: vor, heim: heim && !nach ? heim.minuten : null };
    });
  }
  // Was vor der Uhrzeit steht. Endet das erste Spiel erst, wenn man schon
  // fahren muesste, hilft keine Uhrzeit.
  function abfahrtText(weg, ab) {
    if (!weg.von) return "Losfahren um " + uhr(ab);
    var ende = new Date(weg.von.beginn).getTime() + (daten.spieldauer_minuten || 150) * 60000;
    return ab.getTime() < ende ? "Gleich nach dem ersten Spiel weiter" : "Weiterfahrt um " + uhr(ab);
  }
  function kalenderZeiten(s, sk, w) {
    var treff = new Date(s.treffpunkt), anpfiff = new Date(s.beginn);
    var start = w.beginn === "anstoss" ? anpfiff : treff;
    var g = mitPuffer(sk);
    var abfahrt = g && g.minuten ? new Date(treff.getTime() - g.minuten * 60000) : null;
    return { treff: treff, anpfiff: anpfiff, start: start,
      ende: w.ende === "zuhause" && sk && (sk.heim || (!sk.von && sk.minuten)) ? zuhauseUm(s, sk.heim || sk.minuten) : new Date(anpfiff.getTime() + (daten.spieldauer_minuten || 150) * 60000),
      abfahrt: abfahrt, gepuffert: g,
      // Relativ zum Beginn des Termins - steht er zum Anpfiff, liegt die
      // Abfahrt um den Vorlauf weiter davor.
      weckerVor: abfahrt ? Math.round((start - abfahrt) / 60000) + ABFAHRT_VORWARNUNG : null };
  }
  // Dieselben Texte wie alarm_text() in esrw_ical.py
  function alarmText(wann, anpfiff) {
    var spanne = { "-PT30M": ["eine halbe Stunde", "einer halben Stunde"], "-PT1H": ["eine Stunde", "einer Stunde"],
                   "-PT2H": ["zwei Stunden", "zwei Stunden"], "-PT3H": ["drei Stunden", "drei Stunden"] };
    if (spanne[wann]) return anpfiff ? "Noch " + spanne[wann][0] + " bis zum Bully" : "In " + spanne[wann][1] + " an der Halle";
    if (wann === "-P1D") return "Morgen Spiel";
    return "Erinnerung";
  }
  function icsEvent(s, sk) {
    var w = kalenderEinst(), z = kalenderZeiten(s, sk, w), zeilen = [];
    var titel = kalTitelRolle(s.rolle, w) + (w.liga && s.liga ? s.liga + ": " : "") + s.paarung + (w.halle && s.halle ? " · " + s.halle : "");
    zeilen.push("BEGIN:VEVENT", "UID:abfahrt-" + icsZeit(z.treff) + "-" + s.paarung.replace(/[^a-z0-9]/gi, "").slice(0, 30) + "@einteilungen",
      "DTSTAMP:" + icsZeit(new Date()), "DTSTART:" + icsZeit(z.start), "DTEND:" + icsZeit(z.ende),
      "SUMMARY:" + icsText(titel),
      "LOCATION:" + icsText(s.ort || s.halle || ""),
      "DESCRIPTION:" + icsText("Treffpunkt " + uhr(z.treff) + " Uhr, Bully " + uhr(z.anpfiff) + " Uhr" + (z.abfahrt ? "\n" + (sk.von ? "Weiterfahrt" : "Abfahrt") + " ca. " + uhr(z.abfahrt) + " Uhr (" + kmDeutsch(sk.km) + " km, " + z.gepuffert.minuten + " Min., " + verkehrText() + ")" : "")));
    if (z.abfahrt) zeilen.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText("In " + ABFAHRT_VORWARNUNG + " Min. losfahren (" + uhr(z.abfahrt) + " Uhr): " + s.paarung), "TRIGGER:-PT" + z.weckerVor + "M", "END:VALARM");
    w.alarme.forEach(function (a) {
      if (!/^-P(?=[0-9T])(?:[0-9]+[WD])*(?:T(?:[0-9]+[HMS])+)?$/.test(a)) return;
      zeilen.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(alarmText(a, w.beginn === "anstoss") + " – " + titel), "TRIGGER:" + a, "END:VALARM");
    });
    zeilen.push("END:VEVENT");
    return zeilen;
  }
  function abfahrtIcs(p) {
    var kommend = p.spiele.filter(function (s) { return !s.vergangen; });
    if (!kommend.length) { toast("Keine kommenden Spiele.", ""); return; }
    var knopf = el("abfahrt-ics"); knopf.disabled = true; knopf.textContent = "berechne Strecken …";
    var zeilen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Einteilungen//Abfahrt//DE", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Einteilungen mit Abfahrt"];
    var kette = Promise.resolve();
    kommend.forEach(function (s) {
      kette = kette.then(function () { return s.halle ? wegZumSpiel(s) : null; }).then(function (sk) {
        zeilen = zeilen.concat(icsEvent(s, sk)); return;
      });
    });
    kette.then(function () {
      zeilen.push("END:VCALENDAR");
      icsHerunterladen(zeilen, "einteilungen-abfahrt.ics");
      knopf.disabled = false; knopf.textContent = "Kalenderdatei mit Abfahrtsalarm laden";
      toast("Kalenderdatei erzeugt. Beim Öffnen in einen eigenen Kalender importieren, sonst stehen die Spiele doppelt drin.", "gut");
    }).catch(function (e) { knopf.disabled = false; knopf.textContent = "Kalenderdatei mit Abfahrtsalarm laden"; toast("Nicht möglich: " + (e.message || e), "warn"); });
  }

  // ------------------------------------------------------- Spieltag-Checkliste
  //
  // Privat und offline: Vorlage und Haken liegen im Geraet.

  var CHECK_STANDARD = ["Pfeife und Ersatzpfeife", "Lizenz / Ausweis", "Trikot, Hose, Helm", "Schlittschuhe geschliffen", "Spielbericht vorbereitet", "Anfahrt geprüft, Treffpunkt im Kopf"];
  function checkVorlage() { try { var v = JSON.parse(lesen("check-vorlage") || "null"); return Array.isArray(v) && v.length ? v : CHECK_STANDARD; } catch (e) { return CHECK_STANDARD; } }
  function checkStand(kennung) { try { return JSON.parse(lesen("check:" + kennung) || "{}"); } catch (e) { return {}; } }
  function checkliste(box, s) {
    var kennung = kennungVon(s), vorlage = checkVorlage(), stand = checkStand(kennung);
    var wrap = document.createElement("div"); wrap.className = "checkliste";
    var fort = document.createElement("div"); fort.className = "fortschritt"; var fi = document.createElement("i"); fort.appendChild(fi);
    var zaehler = document.createElement("div"); zaehler.className = "meta";
    function aktualisieren() {
      var n = vorlage.filter(function (t) { return stand[t]; }).length;
      // Die Zahl steht schon im Titel - darunter nur, wenn alles gepackt ist
      fi.style.width = Math.round(n / vorlage.length * 100) + "%"; zaehler.textContent = n === vorlage.length ? "Alles gepackt ✓" : "";
      zaehler.classList.toggle("versteckt", n !== vorlage.length);
      box.querySelector("h4").lastChild.textContent = "Spieltag-Checkliste " + n + "/" + vorlage.length;
    }
    wrap.appendChild(fort); wrap.appendChild(zaehler);
    vorlage.forEach(function (t) {
      var l = document.createElement("label"), c = document.createElement("input"); c.type = "checkbox"; c.className = "check"; c.checked = !!stand[t];
      l.className = c.checked ? "erledigt" : "";
      c.addEventListener("change", function () { if (c.checked) ruckeln(); stand[t] = c.checked; if (!c.checked) delete stand[t]; schreiben("check:" + kennung, JSON.stringify(stand)); l.className = c.checked ? "erledigt" : ""; aktualisieren(); });
      var tx = document.createElement("span"); tx.textContent = t;
      l.appendChild(c); l.appendChild(tx); wrap.appendChild(l);
    });
    var bearb = document.createElement("button"); bearb.type = "button"; bearb.className = "textknopf"; bearb.textContent = "Vorlage bearbeiten";
    bearb.addEventListener("click", function () {
      eingabeFrage({ titel: "Checkliste bearbeiten", text: "Ein Punkt je Zeile. Gilt für alle Spiele; leer heißt: zurück zur Vorgabe.",
        eingabe: { wert: vorlage.join("\n"), mehrzeilig: true, zeilen: Math.min(10, vorlage.length + 2) }, ja: "Speichern" }).then(function (neu) {
        if (neu === null) return;
        var liste = neu.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        schreiben("check-vorlage", liste.length ? JSON.stringify(liste) : null); toast("Vorlage gespeichert, gilt für alle Spiele.", "gut");
        box.innerHTML = ""; var hh = document.createElement("h4"); hh.appendChild(ikone("i-check")); hh.appendChild(document.createTextNode("Spieltag-Checkliste")); box.appendChild(hh); checkliste(box, s);
      });
    });
    wrap.appendChild(bearb); box.appendChild(wrap); aktualisieren();
  }

  // ------------------------------------------------------------ Saisonziel

  function saisonziel(p, ziel) {
    var s = p.statistik; if (!s) return;
    // Im Sommer zaehlt das Ziel der Saison, die gerade zu Ende ging
    s = Object.assign({}, s, { saison: saisonZahl(s, laufendeSaison(new Date(), daten.saison, p.spiele, s.je_saison)) });
    var meins = !!(profil && profil.slug === p.slug);
    var zielWert = parseInt(lesen("ziel") || "0", 10);
    if (meins && zielWert > 0) {
      var falte = statZeile("Saisonziel", s.saison + " von " + zielWert + " Spielen"), box = falte._inhalt; box.classList.add("ziel-innen");
      var rahmen = document.createElement("div"); rahmen.className = "balkenrahmen"; var i = document.createElement("i"); i.style.width = Math.min(100, Math.round(s.saison / zielWert * 100)) + "%"; rahmen.appendChild(i); box.appendChild(rahmen);
      var rest = zielWert - s.saison;
      var t = document.createElement("div"); t.className = "meta"; t.textContent = rest > 0 ? "Noch " + rest + (rest === 1 ? " Spiel" : " Spiele") + " bis zum Ziel." : "Ziel erreicht, stark!";
      var zm = document.createElement("a"); zm.href = "#einstellungen/ziel"; zm.textContent = "Ziel ändern";
      t.appendChild(document.createTextNode(" ")); t.appendChild(zm); box.appendChild(t);
      ziel.appendChild(falte);
    } else if (meins) {
      ziel.appendChild(statZeile("Saisonziel", "setzen", function () { location.hash = "einstellungen/ziel"; }));
    }
  }

  // Zwei Rechte, nicht eins (Fassung 368): das Archiv aller Kollegen sieht,
  // wer "Alle Spiele sehen" hat. Die Statistik eines anderen sehen nur der
  // Betreiber und der Obmann. Bis Fassung 320 versteckte die App nur den
  // Schalter - #statistik/<kollege> und #archiv/alle oeffnete jeder ueber
  // den Link. Durchgesetzt wird beides in der Datenbank (v63, v64, v87).
  var fremdeErlaubt = false, archivErlaubt = false, statLauf = null;
  function fremdeRechtPruefen() {
    if (!sitzungVorhanden()) { fremdeErlaubt = archivErlaubt = false; return Promise.resolve(false); }
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) {
        var M = window.Mitglieder;
        if (!st.eingerichtet || !st.session || !M.darfFremdeStatistik) return [false, false];
        return Promise.all([M.darfFremdeStatistik(), M.darfAlleSpiele()]);
      })
      .then(function (r) { fremdeErlaubt = !!r[0]; archivErlaubt = !!r[1]; return fremdeErlaubt; },
            function () { fremdeErlaubt = archivErlaubt = false; return false; });
  }
  function istEigen(slug) { return !!(profil && profil.slug && slug === profil.slug); }
  function zeigeStatSeite(slug) {
    // Fremde Seite: erst fragen, dann zeigen. Gezeigt wird nichts, bevor
    // die Antwort da ist - auch nicht aus einem alten Zwischenstand.
    if (slug && !istEigen(slug) && personMit(slug)) {
      var lauf = statLauf = {};
      fremdeRechtPruefen().then(function (ja) {
        if (statLauf !== lauf) return;
        if (ja) statSeiteZeichnen(slug);
        else { toast("Die Statistik anderer sehen nur Betreiber und Obmann.", "warn"); location.hash = "statistik"; }
      });
      return;
    }
    statLauf = null;
    statSeiteZeichnen(slug);
    // Beim Start ist das Recht noch nicht geprueft: die eigene Seite steht
    // dann ohne Links zu den Gespannpartnern. Kommt das Ja, einmal neu.
    if (!fremdeErlaubt && sitzungVorhanden()) {
      var gezeigt = aktuell;
      fremdeRechtPruefen().then(function (ja) {
        if (ja && aktuell === gezeigt && !el("statseite").classList.contains("versteckt")) statSeiteZeichnen(slug);
      });
    }
  }
  // Betreiber und Obmann waehlen hier die Person. Ein Obmann pfeift meist
  // selbst nicht und hat keine eigene Statistik: ohne das Feld kam er nur
  // ueber "Einsaetze je Schiedsrichter" im Adminbereich hierher.
  function statPersonWahl(p) {
    var w = el("stat-person");
    w.classList.toggle("versteckt", !fremdeErlaubt);
    if (!fremdeErlaubt) return;
    w.innerHTML = "";
    if (!p) w.appendChild(new Option("Person wählen …", ""));
    (daten.personen || []).filter(function (q) { return q.statistik && q.statistik.gesamt || istEigen(q.slug) || q === p; })
      .sort(function (a, b) { return istEigen(b.slug) - istEigen(a.slug) || a.name.localeCompare(b.name, "de"); })
      .forEach(function (q) { w.appendChild(new Option(q.name + (istEigen(q.slug) ? " (du)" : ""), q.slug)); });
    w.value = p ? p.slug : "";
  }
  el("stat-person").addEventListener("change", function () {
    if (this.value) location.hash = istEigen(this.value) ? "statistik" : "statistik/" + encodeURIComponent(this.value);
  });
  function statSeiteZeichnen(slug) {
    var p = personMit(slug) || (profil && personMit(profil.slug));
    if (!p && !fremdeErlaubt) return zeigeAuswahl(false);
    ansicht("statseite"); aktuell = p;
    statPersonWahl(p);
    if (!p) {
      el("statistik").innerHTML = ""; el("saison").classList.add("versteckt");
      el("statistik").appendChild(leerZustand("Wähle oben, wessen Statistik du sehen willst.", null, "i-balken"));
      return;
    }
    zeigeStatistik(p); zeigeSaison(p);
    if (!p.statistik) el("statistik").appendChild(leerZustand("Noch keine Statistik, das Archiv füllt sich mit jedem Lauf."));
    if (sprungZiel === null) window.scrollTo(0, 0);
  }

  // Pins: bis zu drei Kollegen als Avatare auf Start
  function pinsLesen() { try { return JSON.parse(lesen("pins") || "[]"); } catch (e) { return []; } }
  function zeigePins(p) {
    var box = el("pins"); box.innerHTML = "";
    var pins = pinsLesen().filter(function (s) { return personMit(s) && !(profil && profil.slug === s); });
    box.classList.toggle("versteckt", !startEinstellung("pins") || !(profil && profil.slug === p.slug) || !pins.length);
    pins.forEach(function (s) {
      var q = personMit(s), b = document.createElement("button"); b.type = "button";
      var av = document.createElement("i"); av.className = "avatar"; av.textContent = initialen(q.name); av.style.backgroundColor = farbeFuer(q.slug);
      // data-slug fehlte: bilderAnwenden() geht ueber [data-slug], und ohne
      // das blieben hier die Initialen stehen, auch wenn der Kollege ein
      // Bild eingestellt hat - ueberall sonst in der App ersetzt es sie.
      av.setAttribute("data-slug", q.slug); bildAnwenden(av, q.slug);
      var n = q.spiele.filter(function (x) { return !x.vergangen; }).length;
      b.appendChild(av); b.appendChild(document.createTextNode(q.name.split(",")[1] ? q.name.split(",")[1].trim() : q.name));
      var z = document.createElement("span"); z.className = "anzahl"; z.textContent = n ? " · " + n : ""; b.appendChild(z);
      b.title = q.name; b.addEventListener("click", function () { location.hash = q.slug; });
      box.appendChild(b);
    });
  }
  function pinKnopf(p) {
    var b = el("pin"), meins = !!(profil && profil.slug === p.slug);
    b.classList.toggle("versteckt", meins);
    var pins = pinsLesen(), drin = pins.indexOf(p.slug) >= 0;
    b.textContent = drin ? "Lospinnen" : "Anpinnen";
    b.onclick = function () {
      var l = pinsLesen().filter(function (s) { return s !== p.slug; });
      if (!drin) { if (l.length >= 3) { toast("Höchstens drei Pins, erst einen lösen.", "warn"); return; } l.unshift(p.slug); }
      schreiben("pins", JSON.stringify(l)); pinKnopf(p);
      toast(drin ? "Pin gelöst." : p.name + " ist auf Start angepinnt.", "gut");
    };
  }

  // Fassung 331: auf breiten Bildschirmen stand rechts nur der Kalender,
  // links eine lange Spalte. Die rechte nimmt jetzt auch "Diese Woche"
  // und die Hinweiskarten (Meilenstein, Rueckblick) auf; auf dem Handy
  // kehren sie an ihren Platz zurueck - eine Marke merkt ihn sich.
  var SEITE_TEILE = ["wochenkarte", "nachtrag"], seitePlatz = {};
  function seitenTeile() {
    var seite = el("spalte-seite"); if (!seite) return;
    var breit = window.innerWidth >= 900;
    SEITE_TEILE.forEach(function (id) {
      var e = el(id); if (!e || !e.parentNode) return;
      if (!seitePlatz[id]) { seitePlatz[id] = document.createComment(id); e.parentNode.insertBefore(seitePlatz[id], e); }
      if (breit && e.parentNode !== seite) seite.appendChild(e);
      else if (!breit && e.parentNode === seite && seitePlatz[id].parentNode) seitePlatz[id].parentNode.insertBefore(e, seitePlatz[id].nextSibling);
    });
  }
  window.addEventListener("resize", seitenTeile);
  // Kalender-Box: auf breiten Bildschirmen in die rechte Spalte

  // Fassung 343: "App neu laden" unter Mehr. Wer etwas Altes sieht, musste
  // bisher die App schliessen oder den Browser-Speicher leeren. Hier: Service
  // Worker abmelden, Zwischenspeicher leeren, Seite frisch holen. Anmeldung
  // und Einstellungen liegen im localStorage und bleiben.
  function appNeuLaden() {
    try { history.replaceState(null, "", "#mehr"); } catch (e) {}
    if (!navigator.onLine) { toast("Ohne Netz geht das nicht - sonst stünde die App offline leer da.", "warn"); ausHash(); return; }
    toast("Lade die neueste Version …", "");
    var sw = navigator.serviceWorker && navigator.serviceWorker.getRegistrations
      ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })
      : Promise.resolve();
    var ca = window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
    Promise.all([sw, ca]).catch(function () {})
      .then(function () { return fetch("./", { cache: "reload" }).catch(function () {}); })
      .then(function () { location.reload(); });
  }
  // Neu zeichnen, ohne dass die Seite nach oben springt (1.40). Die
  // zeige*-Funktionen beginnen mit scrollTo(0, 0) - richtig beim Wechsel der
  // Seite, falsch, wenn ein Lauf im Hintergrund dieselbe Seite frisch
  // zeichnet. Danach wird die Stelle ein paar Mal zurueckgesetzt, weil
  // Karten erst nach und nach nachladen. Wer inzwischen selbst scrollt oder
  // die Seite wechselt, gewinnt.
  function ruhigNeu(fn) {
    var y = window.scrollY, h = location.hash, selbst = false, arten = ["touchstart", "wheel", "keydown", "mousedown"];
    function weg() { selbst = true; }
    if (y > 0) arten.forEach(function (a) { window.addEventListener(a, weg, { passive: true }); });
    fn();
    if (y <= 0) return;
    [0, 150, 450, 900, 1600].forEach(function (t, i, l) {
      setTimeout(function () {
        if (!selbst && location.hash === h && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
        if (i === l.length - 1) arten.forEach(function (a) { window.removeEventListener(a, weg); });
      }, t);
    });
  }
  // Holt das Betriebssystem die App aus dem Speicher und laedt sie neu
  // (iOS tut das mit Heim-Bildschirm-Apps gern), stand man danach oben.
  // Die Stelle merkt sie sich beim Verlassen und nimmt sie beim Start
  // wieder ein - nur fuer dieselbe Seite und nur eine halbe Stunde lang.
  function stelleMerken() {
    try { sessionStorage.setItem("stelle", JSON.stringify({ h: location.hash, y: window.scrollY, t: Date.now() })); } catch (e) {}
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stelleMerken(); });
  window.addEventListener("pagehide", stelleMerken);
  function stelleZurueck() {
    var st = null;
    try { st = JSON.parse(sessionStorage.getItem("stelle") || "null"); sessionStorage.removeItem("stelle"); } catch (e) {}
    if (!st || st.h !== location.hash || !(st.y > 0) || Date.now() - st.t > 1800000) return false;
    ruhigNeu(function () { window.scrollTo(0, st.y); });
    return true;
  }
  function ausHash() {
    if (location.hash === "#neu-laden") { appNeuLaden(); return; }
    // Ohne geladene Daten gibt es nur den Anmeldeschirm. Steht er schon da,
    // bleibt er stehen - sonst ginge beim Tippen die Eingabe verloren.
    if (!daten) { if (el("mitglieder").classList.contains("versteckt")) anmeldeschirm(); return; }
    var slug = location.hash.replace(/^#/, "");
    // Ziel des Schnellzugriffs am App-Symbol (manifest, Fassung 327)
    if (slug === "naechstes") {
      var ichN = profil && profil.slug ? personMit(profil.slug) : null;
      var naechstes = ichN && (ichN.spiele || []).filter(function (s) { return !s.vergangen; })[0];
      if (!naechstes) toast("Zurzeit keine Einteilung.", "");
      location.replace(naechstes ? "#spiel/" + encodeURIComponent(kennungVon(naechstes)) : "#start");
      return;
    }
    var gesperrt = { "mitglieder/tausch": "tausch", "mitglieder/frei": "frei", "mitglieder/abrechnung": "abrechnung", "mitglieder/info": "info", "mitglieder/notizen": "notizen", "karte": "hallen", "karte/meine": "hallen", "karte/pucks": "hallen", "karte/stempel": "hallen", "statistik": "statistik" };
    var schl = gesperrt[slug] || (slug.indexOf("statistik/") === 0 ? "statistik" : null) || (slug.indexOf("mitglieder/notizen/") === 0 ? "notizen" : null);
    if (schl && !funktion(schl)) { toast("Zurzeit abgeschaltet: " + FUNKTIONEN.filter(function (f) { return f[0] === schl; })[0][1] + ".", "warn"); location.hash = slug.indexOf("mitglieder") === 0 ? "mitglieder" : "mehr"; return; }
    if (gesperrtFuerMich(slug)) { zeigeSperre(slug); return; }
    if (slug === "status") { zeigeStatus(); return; }
    if (slug === "versionen") { zeigeVersionen(); return; }
    if (slug.indexOf("statistik") === 0) { zeigeStatSeite(slug.split("/")[1] || (profil && profil.slug) || ""); return; }
    if (slug === "mehr") { zeigeMehr(); return; }
    // Fassung 346: Ziel der Sammelnachricht - der Verlauf in den Einstellungen
    if (slug === "mitteilungen") { zeigeEinstellungen("falt-mitteilungen"); return; }
    if (slug === "einstellungen" || slug.indexOf("einstellungen/") === 0) { zeigeEinstellungen(slug.split("/")[1] || null); return; }
    if (slug === "mitglieder/konto") { location.hash = "einstellungen"; return; }
    if (slug === "aenderungen") { if (!funktion("aenderungen")) { nichtDa(); return; } zeigeAenderungen(); return; }
    if (slug === "archiv" || slug.indexOf("archiv/") === 0) {
      if (!funktion("archiv")) { nichtDa(); return; }
      var aModus = slug.split("/")[1] || "";
      if (aModus === "alle") {
        fremdeRechtPruefen().then(function () {
          if (archivErlaubt) zeigeArchiv("alle");
          else { toast("Das Archiv aller Kollegen siehst du nur mit dem Recht „Alle Spiele sehen“.", "warn"); location.hash = "archiv"; }
        });
        return;
      }
      zeigeArchiv(aModus); return;
    }
    // Ohne Kennung: das leere Formular. Der Weg dahin fuehrte sonst nur
    // ueber das Menue am Ende der Abrechnungsliste - bei vierzig Spielen
    // eine lange Rolle, bevor man ihn sieht.
    if (slug === "rechnung") {
      if (!funktion("abrechnung") || !sitzungVorhanden()) { location.hash = "mitglieder"; return; }
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function () { return window.Mitglieder.rechnungOeffnen(); }).catch(function () {});
      location.hash = "mitglieder/abrechnung"; return;
    }
    if (slug.indexOf("rechnung/") === 0) {
      var rk = decodeURIComponent(slug.slice(9));
      ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function () { return window.Mitglieder.rechnungSprung(rk); }).catch(function () {});
      location.hash = "mitglieder/abrechnung"; return;
    }
    // Fassung 343: #mitglieder/admin/<bereich> - der Pflege-Push oeffnet
    // gleich den Bereich, um den es geht, statt der Admin-Startseite
    if (slug.indexOf("mitglieder/admin/") === 0) {
      // Fassung 347: wer einen Admin-Push antippt, will den Admin-Bereich
      // sehen - mit Modus aus stand dort nur die Ansicht der Kollegen
      if (!adminModusAn()) {
        schreiben("adminaus", null); adminKnopfStand(); zaehlerHolen();
        toast("Admin-Modus eingeschaltet.", "gut");
      }
      var ab = slug.slice(17);
      ladeMitglieder().then(function (M) { if (M.adminSprung) M.adminSprung(ab); }).catch(function () {});
      location.replace("#mitglieder/admin");
      return;
    }
    if (slug.indexOf("abrechnen/") === 0) { var kz = decodeURIComponent(slug.slice(10)); ladeMitglieder().then(function (M) { M.abrechnungSprung(kz); }).catch(function () {}); location.hash = "mitglieder/abrechnung"; return; }
    if (slug === "mitfahren") { if (!funktion("mitfahren")) { nichtDa(); return; } zeigeMitfahren(); return; }
    if (slug === "portal" || slug.indexOf("portal/") === 0) { zeigePortal(slug.split("/")[1]); return; }
    if (slug === "anleitung") { location.hash = "mehr"; tourOeffnen("alles"); return; }
    if (slug === "suche") { zeigeAuswahl("suche"); return; }
    if (slug === "karte") { zeigeKarte(); return; }
    if (slug === "karte/meine") { zeigeKarte("meine"); return; }
    if (slug === "karte/pucks") { zeigeKarte("pucks"); return; }
    if (slug === "karte/stempel") {
      if (extraAn("stempel") && profil && personMit(profil.slug)) zeigeKarte("stempel"); else location.replace("#karte");
      return;
    }
    // Die Reihe zum Blaettern gilt nur, solange man aus der Liste kommt
    if (slug.indexOf("bericht/") !== 0) berichtReihe = null;
    if (slug === "regeln") { if (!funktion("regeln")) { nichtDa(); return; } zeigeRegeln(); return; }
    if (slug === "rechner") { if (!funktion("rechner")) { nichtDa(); return; } zeigeRechner(); return; }
    if (slug === "strafen") {
      if (!strafStatistikAn()) { nichtDa(); return; }
      zeigeStrafStatistik(); return;
    }
    if (slug === "spiele") {
      if (!gesamtplanAn()) { nichtDa(); return; }
      zeigeGesamtplan(); return;
    }
    if (slug === "rekorde") {
      if (!rekordeAn()) { nichtDa(); return; }
      zeigeRekorde(); return;
    }
    if (slug.indexOf("bericht/") === 0) {
      if (!funktion("spielbericht") || !sitzungVorhanden()) { nichtDa(); return; }
      zeigeBerichtSeite(decodeURIComponent(slug.slice(8))); return;
    }
    if (slug === "liga" || slug.indexOf("liga/") === 0) {
      if (!ligaSeiteAn()) { nichtDa(); return; }
      zeigeLiga(slug.length > 5 ? decodeURIComponent(slug.slice(5).split("?")[0]) : null); return;
    }
    if (slug.indexOf("spiel/") === 0) { zeigeSpiel(decodeURIComponent(slug.slice(6))); return; }
    if (slug.indexOf("halle/") === 0) { zeigeHalle(slug.slice(6)); return; }
    if (slug === "plan") { aktuell = null; ansicht("plan"); zeigePlan(); if (sprungZiel === null) window.scrollTo(0, 0); return; }
    if (slug === "mitglieder" || slug.indexOf("mitglieder/") === 0) { zeigeMitglieder(slug.split("/")[1] || null); return; }
    // Links aus Supabase-Mails (Bestaetigung, Passwort vergessen) landen mit
    // Token in der Adresse - die verarbeitet der Mitgliederbereich
    if (/access_token=|type=recovery|error=|error_description=/.test(location.hash) || /[?&]code=/.test(location.search)) { zeigeMitglieder(); return; }
    if (slug) { var p = personMit(slug); if (p) { zeigePerson(p); return; } }
    if (profil && profil.slug && personMit(profil.slug)) { zeigePerson(personMit(profil.slug)); return; }
    zeigeAuswahl(false);
  }

  // ----------------------------------------------------------------- Start

  el("wechseln").addEventListener("click", function () { el("suche").value = ""; zeigeListe(""); zeigeAuswahl(true); });
  el("abbrechen").addEventListener("click", function () { if (profil && personMit(profil.slug)) zeigePerson(personMit(profil.slug)); });
  el("suche").addEventListener("input", function (e) { zeigeListe(e.target.value); });
  el("suche").addEventListener("change", function (e) { suchVerlaufMerken(e.target.value); });
  el("suche").addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    var erster = el("namen").querySelector("li button");
    if (erster) { e.preventDefault(); erster.click(); }
  });

  // Nach dem Login im Mitgliederbereich: "Meine Spiele" auf den dort
  // gewaehlten Namen stellen, damit niemand zweimal gefragt wird.
  var START_BAUSTEINE = [
    ["ruhig", "Nur nächstes Spiel", "ganz ruhige Startseite: Kopfkarte und deine Spiele, sonst nichts", false],
    ["schnell", "Schnellzugriff", "eine Reihe Knöpfe unter der Kopfkarte, ohne das, was unten schon in der Leiste steht", false],
    ["vollbild", "Spieltag-Modus", "ist heute ein Spiel, füllt die Kopfkarte den Bildschirm, der Rest kommt auf Tipp. Ohne diesen Schalter bleibt die Startseite, wie sie ist", false],
    ["einrichtung", "„Erste Schritte“", "unter „Zu erledigen“, was noch fehlt: Kalender, Push, Heimatadresse", true],
    ["danach", "„Danach“ auf der Karte oben", "das übernächste Spiel in einer Zeile", false],
    ["wetter", "Wetter auf der Karte oben", "zum Treffpunkt, mit Glättehinweis", true, "wetter"],
    ["abfahrt", "Abfahrtszeit auf der Karte oben", "braucht die Heimatadresse im Konto", true],
    ["wochenkarte", "Diese Woche", "Montag bis Sonntag mit deinen Spielen und wer dabei ist, zum Blättern", true],
    ["termine", "Nächste Termine", "Ankündigungen mit Datum", true, "info"],
    ["radar", "Vertretungs-Radar", "offene Spiele und Gesuche in der Nähe (Login)", false, "tausch"],
    ["pins", "Angepinnte Kollegen", "Avatare unter dem Profil", true],
    ["kalender", "Kalender", "ganz unten: Abo, Link und Mitteilungen. Ohne Abo steht die Zeile immer da", true],
    ["vergangene", "Vergangene Spiele", "ganz unten, zum Aufklappen", true]
  ];
  // Gibt es den Spieltag-Modus auf dieser Karte ueberhaupt? Eine
  // Stelle fuer Knopf und Ansicht, sonst laufen die beiden
  // auseinander: frueher zeigte der Knopf den Modus auch dann, wenn
  // der Schalter aus war.
  function spieltagErlaubt(heuteModus, meins) {
    return !!(heuteModus && meins && startEinstellung("vollbild"));
  }
  // Und steht er gerade offen? Zugeklappt gilt nur fuer diesen einen
  // Spieltag - morgen faengt es wieder von vorn an.
  function spieltagOffen(schluessel, heuteModus, meins) {
    if (!spieltagErlaubt(heuteModus, meins)) return false;
    if (lesen("vollbild-an") === schluessel) return true;
    return lesen("vollbild-zu") !== schluessel;
  }
  function startEinstellung(k) {
    try { var st = JSON.parse(lesen("start") || "{}"); if (st[k] !== undefined) return !!st[k]; } catch (e) {}
    var std = START_BAUSTEINE.filter(function (b) { return b[0] === k; })[0]; return std ? std[3] : true;
  }
  // Reihenfolge der Bloecke auf Start (die uebrigen sitzen fest in der Kopfkarte)
  // Seit Fassung 370 stehen "Erste Schritte" und Kalender fest: oben unter
  // "Zu erledigen" und unten in der Liste. Wer sie sortiert hatte, behaelt
  // die Reihenfolge der uebrigen.
  var START_ORDNUNG = ["schnellzugriff", "pins", "uebersicht", "radar", "nachtrag", "wochenkarte", "spiele"];
  var START_NAMEN = { schnellzugriff: "Schnellzugriff", pins: "Angepinnte Kollegen", uebersicht: "Nächste Termine", radar: "Vertretungs-Radar", nachtrag: "Meilensteine und Rückblick", wochenkarte: "Diese Woche", spiele: "Deine Spiele" };
  function startVorgabe() {
    return ["nachtrag", "wochenkarte", "schnellzugriff", "pins", "uebersicht", "radar", "spiele"];
  }
  function startOrdnung() {
    var o = []; try { o = JSON.parse(lesen("start-ordnung") || "[]") || []; } catch (e) {}
    o = o.filter(function (x) { return START_ORDNUNG.indexOf(x) >= 0; });
    startVorgabe().forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); });
    return o;
  }
  function startOrdnungAnwenden() {
    var haupt = el("detail").querySelector(".spalte-haupt"); if (!haupt) return;
    var anker = el("start-liste");
    startOrdnung().forEach(function (id) {
      var e = el(id);
      if (e && e.parentNode === haupt) haupt.insertBefore(e, anker);
    });
    // Profilzeile bleibt ganz unten
    var pz = haupt.querySelector(":scope > .profilzeile");
    if (pz && profil && aktuell && profil.slug === aktuell.slug) haupt.insertBefore(pz, anker);
  }
  function startOrdnungRendern() {
    var box = el("start-ordnung"); if (!box) return; box.innerHTML = "";
    var o = startOrdnung();
    o.forEach(function (id, i) {
      var z = document.createElement("div"); z.className = "ordnung-zeile";
      var t = document.createElement("span"); t.textContent = START_NAMEN[id] || id; z.appendChild(t);
      var kn = document.createElement("span"); kn.className = "knoepfe";
      [["↑", -1], ["↓", 1]].forEach(function (p) {
        var b = document.createElement("button"); b.type = "button"; b.className = "rund klein"; b.textContent = p[0];
        b.setAttribute("aria-label", (p[1] < 0 ? "nach oben" : "nach unten") + ": " + (START_NAMEN[id] || id));
        b.disabled = (p[1] < 0 && i === 0) || (p[1] > 0 && i === o.length - 1);
        b.addEventListener("click", function () {
          var neu = o.slice(), j = i + p[1];
          neu.splice(j, 0, neu.splice(i, 1)[0]);
          schreiben("start-ordnung", JSON.stringify(neu)); einstellungenSync(); startOrdnungRendern();
          if (aktuell && !el("detail").classList.contains("versteckt")) startOrdnungAnwenden();
        });
        kn.appendChild(b);
      });
      z.appendChild(kn); box.appendChild(z);
    });
    var zur = document.createElement("button"); zur.type = "button"; zur.className = "textknopf"; zur.textContent = "Standard-Reihenfolge";
    zur.addEventListener("click", function () { schreiben("start-ordnung", null); einstellungenSync(); startOrdnungRendern(); if (aktuell) startOrdnungAnwenden(); });
    box.appendChild(zur);
  }
  // ---- Extras (Fassung 356) --------------------------------------
  //
  // Zum Spass und von Haus aus aus; jedes hat seinen eigenen Schalter.
  // [Schluessel, Name, Erklaerung, Funktion, ohne die es nichts zu sehen
  // gibt, wo man es findet]. Der Wert steht als "extra-<schluessel>".
  var EXTRAS = [
    ["tafel", "Anzeigetafel", "Dein nächstes Spiel steht auf Start wie auf dem Hallenwürfel, mit Leuchtziffern bis zum Treffpunkt", null, "auf Start"],
    ["eis", "Eismaschine", "Sind alle gespielten Spiele abgerechnet, zieht sie oben in der Abrechnung einmal das Eis glatt", "abrechnung", "in der Abrechnung"],
    ["tickets", "Ticketabrisse", "Gepfiffene Spiele liegen im Archiv als entwertete Eintrittskarten in der Ligafarbe", "archiv", "im Archiv"],
    ["zeichen", "Handzeichen", "Unter Regeln steht an jeder Strafe eine Zeichnung, wie du sie anzeigst", "regeln", "unter Regeln"],
    ["lampe", "Torlampe", "Kommt eine neue Einteilung, geht auf Start das rote Licht an und dreht sich ein paar Sekunden", "aenderungen", "bei deiner nächsten neuen Einteilung"],
    ["stempel", "Stempelheft", "In der Hallenkarte bekommt jede Halle, in der du gepfiffen hast, ihren Stempel, die anderen warten als leeres Feld", "hallen", "unter Mehr → Hallenkarte"],
    ["tuer", "Kabinentür", "Auf der Spielseite steht das Gespann auf Klebeband an der Tür der Schiedsrichterkabine", null, "auf jeder Spielseite"],
    ["striche", "Strichliste", "Die Spiele dieser Saison stehen Monat für Monat als Kreidestriche an der Tafel", "statistik", "unter Mehr → Statistik"],
    ["bogen", "Spielbogen", "Dein Saison-Rückblick ist ein ausgefüllter Spielberichtsbogen, mit Ergebnis je Drittel, Aufstellung und Strafen", "statistik", "unter Mehr → Statistik → Saison-Rückblick"],
    ["karte", "Sammelkarte", "Du als Eishockeykarte: vorn dein Bild auf dem gestreiften Trikot, hinten deine Zahlen Saison für Saison, antippen dreht sie um", "statistik", "unter Mehr → Statistik"],
    // Der sechste Wert: nur fuer Admins, die anderen haben die Seite nicht
    ["geschrieben", "„Angeschrieben am …“", "„Wer fehlt noch?“ merkt sich, wem du wann geschrieben hast, und stellt die anderen nach oben", null, "unter Admin → Wer fehlt noch?", true],
    ["kufen", "Kufenspuren", "Jedes Spiel dieser Saison zieht eine Kufenspur über die Karte deines nächsten Spiels auf Start", null, "auf Start"]
  ];
  // Spiele dieser Saison fuer die Kufenspuren: aus der Statistik, sonst
  // aus dem Datenfenster (dann nur die letzten 30 Tage)
  function saisonGepfiffen(p) {
    var n = (saisonDetail(statistikVon(p)).monate || []).reduce(function (a, b) { return a + (b || 0); }, 0);
    if (n) return n;
    return (p.spiele || []).filter(function (x) { return x.vergangen && (!x.saison || !daten.saison || x.saison === daten.saison); }).length;
  }
  // Welche Extras eigene Zeichnungen aus extras.js brauchen
  var EXTRAS_OHNE_DATEI = ["tickets", "geschrieben"];
  function extraAn(k) { return lesen("extra-" + k) === "1"; }
  var extrasGeladen = null;
  function ladeExtras() {
    if (window.Extras) return Promise.resolve(window.Extras);
    if (!extrasGeladen) {
      extrasGeladen = new Promise(function (ok, nein) {
        var s = document.createElement("script"); s.src = "extras.js?v=" + APP_VERSION;
        s.onload = function () { window.Extras ? ok(window.Extras) : nein(new Error("extras.js leer")); };
        s.onerror = function () { nein(new Error("extras.js nicht ladbar")); };
        document.head.appendChild(s);
      });
      // Ohne Netz gescheitert heisst nicht fuer immer gescheitert
      extrasGeladen.catch(function () { extrasGeladen = null; });
    }
    return extrasGeladen;
  }
  // Ist die Datei schon da, laeuft fn sofort - sonst spraenge die
  // Kopfkarte bei jedem Wechsel auf Start einmal um. Ohne Datei bleibt
  // alles, wie es ohne das Extra aussieht.
  function mitExtra(k, fn) {
    if (!extraAn(k)) return;
    if (window.Extras) { fn(window.Extras); return; }
    ladeExtras().then(fn).catch(function () {});
  }
  function extrasRendern() {
    var box = el("extras-wahl"); if (!box) return; box.innerHTML = "";
    EXTRAS.forEach(function (x) {
      if (x[3] && !funktion(x[3])) return;
      var l = document.createElement("label"), t = document.createElement("span");
      if (x[5]) {
        l.className = "versteckt";
        if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
          .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.istAdmin ? window.Mitglieder.istAdmin() : false; })
          .then(function (ja) { if (ja) l.classList.remove("versteckt"); }).catch(function () {});
      }
      var b = document.createElement("b"); b.textContent = x[1]; t.appendChild(b);
      var sm = document.createElement("small"); sm.textContent = x[2]; t.appendChild(sm);
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = extraAn(x[0]);
      c.addEventListener("change", function () {
        schreiben("extra-" + x[0], c.checked ? "1" : null); einstellungenSync();
        if (c.checked && EXTRAS_OHNE_DATEI.indexOf(x[0]) < 0) ladeExtras().then(function (E) {
          // Die Lampe zeigt sich gleich einmal: bis zur naechsten neuen
          // Einteilung saehe man sonst nicht, was man eingeschaltet hat
          if (x[0] !== "lampe" || !l.isConnected || l.querySelector(".lampe-probe")) return;
          var probe = document.createElement("span"); probe.className = "aend-ikone lampe-probe"; l.insertBefore(probe, t);
          E.lampe(l, probe, { schluessel: "probe" + Date.now(), frisch: true, aus: function () { probe.remove(); } });
        }).catch(function () {});
        toast(x[1] + (c.checked ? " an, zu sehen " + x[4] : " aus"), c.checked ? "gut" : "");
      });
      l.appendChild(t); l.appendChild(c); box.appendChild(l);
    });
  }
  function startBausteineRendern() {
    var box = el("start-bausteine"); if (!box) return; box.innerHTML = "";
    START_BAUSTEINE.forEach(function (b) {
      if (b[4] && !funktion(b[4])) return;
      var l = document.createElement("label"); var t = document.createElement("span");
      var bb = document.createElement("b"); bb.textContent = b[1]; bb.style.display = "block"; var sm = document.createElement("small"); sm.textContent = b[2]; sm.style.color = "var(--dim)"; sm.style.fontWeight = "500";
      t.appendChild(bb); t.appendChild(sm);
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = startEinstellung(b[0]);
      c.addEventListener("change", function () {
        var st = {}; try { st = JSON.parse(lesen("start") || "{}"); } catch (e) {}
        st[b[0]] = c.checked; schreiben("start", JSON.stringify(st)); einstellungenSync();
      });
      l.appendChild(t); l.appendChild(c); box.appendChild(l);
    });
  }
  // Sicherung: alles, was nur hier liegt und nach einem verlorenen Konto
  // oder einem neuen Handy sonst neu getippt werden muesste.
  var SICHER_SCHLUESSEL = ["karten", "schrift", "akzent", "kompakt", "ziel", "start", "bereiche",
    "pushwoche", "pushabrechnung", "pushvorlauf", "pushgespann", "pushfreischaltung", "pushmarken", "pushpflege", "pushtage", "kalender", "schnell-aus", "start-ordnung", "tab2", "tab3", "tab4", "thema", "funktionen", "verkehr", "verkehrmin",
    "extra-tafel", "extra-eis", "extra-tickets", "extra-zeichen", "extra-lampe", "extra-stempel", "extra-tuer", "extra-striche", "extra-bogen", "extra-karte", "extra-geschrieben",
    "frueher"];
  function sicherungBauen() {
    var app = {};
    SICHER_SCHLUESSEL.forEach(function (k) { var w = lesen(k); if (w !== null && w !== undefined) app[k] = w; });
    var aus = { art: "esrw-sicherung", fassung: 1, stand: new Date().toISOString(), app: app,
                profil: profil ? { slug: profil.slug, name: profil.name } : null };
    try { aus.rechnung = JSON.parse(localStorage.getItem("mg_rechnung") || "null"); } catch (e) {}
    return aus;
  }
  function sicherungLaden() {
    var daten2 = sicherungBauen();
    var text = JSON.stringify(daten2, null, 1);
    var blob = new Blob([text], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "esrw-sicherung-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast("Sicherung geladen.", "gut");
  }
  function sicherungEinlesen(datei) {
    var leser = new FileReader();
    leser.onerror = function () { toast("Datei nicht lesbar.", "warn"); };
    leser.onload = function weiter() {
      var d = null;
      try { d = JSON.parse(leser.result); } catch (e) {}
      if (!d || d.art !== "esrw-sicherung") { toast("Das ist keine Sicherung dieser App.", "warn"); return; }
      var wann = d.stand ? new Date(d.stand) : null;
      if (!gefragt(weiter, this, arguments)("Sicherung" + (wann ? " vom " + datumKurz(wann) : "") + " einlesen? Deine jetzigen Einstellungen werden überschrieben.")) return;
      Object.keys(d.app || {}).forEach(function (k) {
        if (SICHER_SCHLUESSEL.indexOf(k) >= 0) schreiben(k, d.app[k]);
      });
      if (d.rechnung && window.Mitglieder && window.Mitglieder.rechnungEinlesen) window.Mitglieder.rechnungEinlesen(d.rechnung);
      einstellungenLaden(true); themaAnwenden(); tabsAnwenden();
      funktionenAnwenden(funktionenLesen()); einstellungenSync();
      toast("Sicherung eingelesen.", "gut");
      setTimeout(function () { location.reload(); }, 900);
    };
    leser.readAsText(datei);
  }
  (function () {
    var raus = el("sicherung-raus"), rein = el("sicherung-rein"), feld = el("sicherung-datei");
    if (!raus || !rein || !feld) return;
    raus.addEventListener("click", sicherungLaden);
    rein.addEventListener("click", function () { feld.click(); });
    feld.addEventListener("change", function () {
      var f = feld.files && feld.files[0];
      if (f) sicherungEinlesen(f);
      feld.value = "";
    });
  })();

  // Der Routendienst rechnet ohne Verkehr - eine Live-Auskunft gibt es
  // nur gegen Geld. Statt zu tun, als wuessten wir es, gibt es einen
  // Aufschlag, den jeder fuer seine Gegend selbst einstellt.
  //
  // Zwei Stellschrauben, weil Stau zwei Gestalten hat: auf langer Strecke
  // waechst er mit (Prozent), vor der Halle ist er fest (Parkplatz,
  // Baustelle am Ortseingang - Minuten). Mit nur 0/10/20/30 % kam man
  // bei 15 Min. Fahrt nie auf eine sinnvolle Reserve.
  var PUFFER_MAX = 100, RESERVE_MAX = 60;
  function verkehrPuffer() {
    var v = parseInt(lesen("verkehr") || "0", 10);
    return isNaN(v) || v < 0 || v > PUFFER_MAX ? 0 : v;
  }
  function verkehrReserve() {
    var v = parseInt(lesen("verkehrmin") || "0", 10);
    return isNaN(v) || v < 0 || v > RESERVE_MAX ? 0 : v;
  }
  // Rein rechnend, damit der Test sie ohne Einstellungen pruefen kann.
  function pufferRechnen(minuten, prozent, reserve) {
    return Math.round(minuten * (1 + (prozent || 0) / 100)) + (reserve || 0);
  }
  function mitPuffer(sk) {
    if (!sk || !sk.minuten) return sk;
    var p = verkehrPuffer(), r = verkehrReserve();
    if (!p && !r) return sk;
    return { minuten: pufferRechnen(sk.minuten, p, r), km: sk.km, art: sk.art };
  }
  // "ohne Verkehr" las sich wie "gerade ist frei". Gemeint ist das
  // Gegenteil: Stau steckt nicht drin. Der Puffer steht in den
  // Einstellungen unter "Verkehr".
  function pufferText(p, r) {
    if (!p && !r) return "Stau nicht eingerechnet";
    return "inkl. " + (p ? p + " %" : "") + (p && r ? " + " : "") + (r ? r + " Min." : "") + " Puffer";
  }
  function verkehrText() { return pufferText(verkehrPuffer(), verkehrReserve()); }

  // Zwei Regler mit - und +, dazu ein Rechenbeispiel. Die Seite dahinter
  // wird erst neu gezeichnet, wenn man aufhoert zu tippen - jeder Schritt
  // einzeln liess die Startkarte flackern.
  var verkehrNeuTimer = null;
  function verkehrLaden() {
    var box = el("verkehr"); if (!box) return;
    box.innerHTML = "";
    var beispiel = document.createElement("p"); beispiel.className = "meta vr-beispiel";
    function beispielSetzen() {
      var p = verkehrPuffer(), r = verkehrReserve();
      beispiel.textContent = !p && !r
        ? "Abfahrt nach reiner Fahrzeit, ohne Reserve."
        : "Beispiel: 40 Min. Fahrt → " + pufferRechnen(40, p, r) + " Min. eingeplant, 15 Min. Fahrt → " + pufferRechnen(15, p, r) + " Min.";
    }
    function regler(titel, erkl, schluessel, holen, max, schritt, einheit) {
      var z = document.createElement("div"); z.className = "vr-zeile";
      var t = document.createElement("span");
      var b = document.createElement("b"); b.textContent = titel; t.appendChild(b);
      var sm = document.createElement("small"); sm.textContent = erkl; t.appendChild(sm);
      z.appendChild(t);
      var rg = document.createElement("span"); rg.className = "vr-regler";
      var minus = document.createElement("button"); minus.type = "button"; minus.className = "schrittknopf"; minus.textContent = "−";
      minus.setAttribute("aria-label", titel + " verringern");
      var wert = document.createElement("output"); wert.setAttribute("aria-live", "polite");
      var plus = document.createElement("button"); plus.type = "button"; plus.className = "schrittknopf"; plus.textContent = "+";
      plus.setAttribute("aria-label", titel + " erhöhen");
      function zeigen() {
        var v = holen();
        wert.textContent = v + " " + einheit;
        minus.disabled = v <= 0; plus.disabled = v >= max;
      }
      function setzen(d) {
        // Auf das Raster einrasten: wer frueher 12 % hatte, landet nicht
        // dauerhaft zwischen den Stufen.
        var v = Math.max(0, Math.min(max, Math.round((holen() + d) / schritt) * schritt));
        schreiben(schluessel, v ? String(v) : null);
        zeigen(); beispielSetzen(); einstellungenSync();
        clearTimeout(verkehrNeuTimer);
        verkehrNeuTimer = setTimeout(function () {
          if (aktuell && !el("detail").classList.contains("versteckt")) zeigePerson(aktuell, true);
        }, 700);
      }
      minus.addEventListener("click", function () { setzen(-schritt); });
      plus.addEventListener("click", function () { setzen(schritt); });
      rg.appendChild(minus); rg.appendChild(wert); rg.appendChild(plus);
      z.appendChild(rg);
      zeigen();
      return z;
    }
    box.appendChild(regler("Aufschlag", "wächst mit der Strecke", "verkehr", verkehrPuffer, PUFFER_MAX, 5, "%"));
    box.appendChild(regler("Reserve", "feste Minuten, z. B. Parkplatz", "verkehrmin", verkehrReserve, RESERVE_MAX, 5, "Min."));
    beispielSetzen();
    box.appendChild(beispiel);
  }

  // Was mit dem Konto auf jedes Geraet wandert. Eine Liste, nicht drei:
  // frueher stand sie einmal hier und einmal beim Anwenden, und was man
  // nur an einer Stelle eintrug, wurde nie gespeichert (so ging es
  // "pushvorlauf", "pushgespann" und den Kalenderwuenschen).
  var SYNC_SCHLUESSEL = ["verkehr", "verkehrmin", "karten", "schrift", "akzent", "kompakt",
    "ziel", "start", "bereiche", "pushwoche", "pushabrechnung", "pushvorlauf", "pushgespann", "pushfreischaltung", "pushmarken", "pushpflege", "pushtage",
    "kalender", "schnell-aus", "start-ordnung", "tab2", "tab3", "tab4",
    "extra-tafel", "extra-eis", "extra-tickets", "extra-zeichen", "extra-lampe", "extra-stempel", "extra-tuer", "extra-striche", "extra-bogen", "extra-karte", "extra-geschrieben",
    // Spiele frueherer Saisons, selbst nachgetragen (Fassung 365)
    "frueher",
    // Admin -> "Wer fehlt noch?": wem man schon geschrieben hat
    "angeschrieben",
    // Die Anleitung lief einmal, die Einrichtungsliste ist weggetippt - das
    // gilt fuer alle Geraete desselben Kontos, sonst steht beides nach jedem
    // Abmelden wieder da.
    "tour-start", "tour-konto", "einrichtung-weg",
    // Abzeichen: verborgene, ausgestellte und schon gefeierte
    "abz-aus", "abz-vitrine", "abz-gesehen"];

  function einstellungenSammeln() {
    var o = {};
    SYNC_SCHLUESSEL.forEach(function (k) { o[k] = lesen(k) || null; });
    return o;
  }
  var syncTimer = null;
  // ---- Kalender: was im Termin steht, wann der Wecker klingelt
  //
  // Die ICS-Dateien baut der Workflow, nicht der Browser - jeder hat
  // seine eigene Adresse. Die Wuensche stehen deshalb im Konto
  // (profile.einstellungen.kalender) und esrw_ical.py liest sie beim
  // naechsten Lauf. Sichtbar wird eine Aenderung also erst, wenn der
  // Kalender das naechste Mal nachsieht.
  var KAL_STANDARD = { rolle: true, binde: true, liga: true, halle: false, gespann: false,
                       beginn: "treffpunkt", ende: "spiel", alarme: ["-PT1H"] };
  // Fassung 352: die Rolle als Binde, wie an den Gespann-Chips. Dieselbe
  // Tafel steht als BINDE in esrw_ical.py - das Abo baut der Workflow.
  var KAL_BINDE = { HSR: "🟥", SR: "▦", LSR: "▦", "(L)SR": "▦" };
  function kalTitelRolle(rolle, w) {
    if (!w.rolle || !rolle) return "";
    if (w.binde && KAL_BINDE[rolle]) return KAL_BINDE[rolle] + " ";
    return rolle + " · ";
  }
  // Fassung 353: die Vorschau in den Kalendereinstellungen als kleines
  // Kalenderblatt. Gerechnet an einem Beispielspiel (Samstag, Anpfiff
  // 17:00); "zuhause" mit 40 Min. Heimweg, weil das Beispiel keine echte
  // Strecke hat. Ohne DOM, damit der Spielplantest es rechnen kann.
  var KAL_BEISPIEL_ANPFIFF = 17 * 60, KAL_BEISPIEL_HEIMWEG = 40;
  function kalAlarmMinuten(a) {
    var m = /^-P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(String(a || ""));
    if (!m || (!m[1] && !m[2] && !m[3])) return null;
    return Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  }
  function kalUhr(min) {
    min = ((min % 1440) + 1440) % 1440;
    return ("0" + Math.floor(min / 60)).slice(-2) + ":" + ("0" + (min % 60)).slice(-2);
  }
  function kalBlatt(w, vorlauf, dauer) {
    var anpfiff = KAL_BEISPIEL_ANPFIFF;
    var von = w.beginn === "anstoss" ? anpfiff : anpfiff - vorlauf;
    var bis = anpfiff + dauer + (w.ende === "zuhause" ? KAL_BEISPIEL_HEIMWEG : 0);
    var teile = [(w.liga ? "U13 RLB: " : "") + "Herforder EV – Krefelder EV"];
    if (w.halle) teile.push("Eishalle Herford");
    if (w.gespann) teile.push("mit Menzel, Hofer");
    var wecker = [], vortag = [];
    (w.alarme || []).forEach(function (a) {
      var m = kalAlarmMinuten(a);
      if (m == null) return;
      var t = von - m;
      if (t < 0) vortag.push("Fr " + kalUhr(t)); else wecker.push({ min: t, uhr: kalUhr(t) });
    });
    wecker.sort(function (x, y) { return x.min - y.min; });
    var frueh = wecker.length ? Math.min(von, wecker[0].min) : von;
    return { von: von, bis: bis, ab: Math.floor(frueh / 60), ende: Math.ceil(bis / 60),
      titel: kalTitelRolle("HSR", w) + teile.join(" · "), ort: "Eishalle Herford",
      zeit: kalUhr(von) + "–" + kalUhr(bis) + (w.ende === "zuhause" ? " (ca.)" : ""),
      wecker: wecker, vortag: vortag };
  }
  function kalenderEinst() {
    var g = {};
    try { g = JSON.parse(lesen("kalender") || "{}") || {}; } catch (e) {}
    var w = {};
    Object.keys(KAL_STANDARD).forEach(function (k) { w[k] = g[k] === undefined ? KAL_STANDARD[k] : g[k]; });
    if (!Array.isArray(w.alarme)) w.alarme = KAL_STANDARD.alarme.slice();
    return w;
  }
  function kalenderMerken(w) {
    schreiben("kalender", JSON.stringify(w));
    einstellungenSync();
    kalenderEinstRendern();
  }

  var KAL_ALARME = [["-PT30M", "30 Min."], ["-PT1H", "1 Std."], ["-PT2H", "2 Std."],
                    ["-PT3H", "3 Std."], ["-P1D", "1 Tag"]];

  // In einem Satz, was im Kalender landet - steht direkt beim Abo-Knopf,
  // wo man an den Kalender denkt, und fuehrt zu den Einstellungen.
  function kalenderKurzRendern() {
    var box = el("kalender-kurz"); if (!box) return;
    box.innerHTML = "";
    var w = kalenderEinst();
    var teile = [];
    if (w.rolle) teile.push(w.binde ? "Rolle als Binde" : "Rolle");
    if (w.liga) teile.push("Liga");
    if (w.halle) teile.push("Halle");
    if (w.gespann) teile.push("Gespann");
    var text = "Im Titel: " + (teile.length ? teile.join(" · ") : "nur die Paarung")
      + " · Beginn " + (w.beginn === "anstoss" ? "zum Bully" : "zum Treffpunkt")
      + " · " + (w.alarme.length ? w.alarme.length + " Erinnerung" + (w.alarme.length === 1 ? "" : "en") : "kein Wecker");
    var p = document.createElement("p"); p.className = "meta"; p.style.margin = "0 0 8px";
    p.textContent = text;
    box.appendChild(p);
    // Ein richtiger Knopf wie "Link kopieren" daneben - als Textlink neben
    // der Zeile uebersah man ihn, genau das war die Klage.
    var reihe = document.createElement("div"); reihe.className = "zweit";
    var k = document.createElement("button"); k.type = "button";
    k.textContent = "Kalender anpassen";
    k.addEventListener("click", function () { location.hash = "einstellungen/kalender"; });
    reihe.appendChild(k);
    box.appendChild(reihe);
  }

  function kalenderEinstRendern() {
    kalenderKurzRendern();
    var box = el("kalender-einst"); if (!box) return;
    box.innerHTML = "";
    var w = kalenderEinst();

    // Vorschau als kleines Kalenderblatt (Fassung 353): Beginn, Ende und
    // Wecker so, wie sie im Kalender stehen. Die Textzeile davor nannte
    // nur den Titel - was "zum Treffpunkt" oder "1 Tag" heisst,
    // musste man sich vorstellen.
    var vorschau = document.createElement("div");
    vorschau.className = "kal-blatt";
    function vorschauBauen() {
      vorschau.innerHTML = "";
      function neu(tag, klasse, text) {
        var e = document.createElement(tag);
        if (klasse) e.className = klasse;
        if (text != null) e.textContent = text;
        return e;
      }
      var b = kalBlatt(w, (daten && daten.vorlauf_minuten) || 60, (daten && daten.spieldauer_minuten) || 150);
      var sa = new Date(); sa.setDate(sa.getDate() + ((6 - sa.getDay() + 7) % 7 || 7));
      var kopf = neu("div", "kal-blatt-kopf"), tag = neu("span", "kal-blatt-tag");
      tag.appendChild(neu("small", null, "Sa")); tag.appendChild(neu("b", null, String(sa.getDate())));
      kopf.appendChild(tag);
      kopf.appendChild(neu("span", null, "So steht ein Spiel in deinem Kalender. Beispiel: Bully 17:00"));
      vorschau.appendChild(kopf);
      var STUNDE = 18, raster = neu("div", "kal-blatt-raster");
      raster.style.height = ((b.ende - b.ab) * STUNDE) + "px";
      function y(min) { return ((min - b.ab * 60) / 60 * STUNDE) + "px"; }
      for (var s = b.ab; s <= b.ende; s++) {
        var linie = neu("div", "kal-stunde"); linie.style.top = ((s - b.ab) * STUNDE) + "px";
        linie.appendChild(neu("span", null, ("0" + (s % 24)).slice(-2) + ":00"));
        raster.appendChild(linie);
      }
      b.wecker.forEach(function (x) {
        var wl = neu("div", "kal-wecker"); wl.style.top = y(x.min); wl.appendChild(ikone("i-bell"));
        raster.appendChild(wl);
      });
      var t = neu("div", "kal-termin");
      t.style.top = y(b.von); t.style.height = ((b.bis - b.von) / 60 * STUNDE - 2) + "px";
      t.appendChild(neu("b", null, b.titel)); t.appendChild(neu("small", null, b.zeit + " · " + b.ort));
      raster.appendChild(t);
      vorschau.appendChild(raster);
      var fuss = neu("div", "kal-blatt-fuss");
      var weckerTexte = b.vortag.concat(b.wecker.map(function (x) { return x.uhr; }));
      if (!weckerTexte.length) fuss.appendChild(neu("span", "ohne", "kein Wecker"));
      weckerTexte.forEach(function (x) { var c = neu("span"); c.appendChild(ikone("i-bell")); c.appendChild(document.createTextNode(x)); fuss.appendChild(c); });
      vorschau.appendChild(fuss);
      vorschau.setAttribute("role", "img");
      vorschau.setAttribute("aria-label", "Vorschau im Kalender: " + b.titel + ", " + b.zeit
        + (weckerTexte.length ? ", Wecker " + weckerTexte.join(", ") : ", kein Wecker"));
    }

    function schalter(schluessel, titel, erklaerung) {
      var l = document.createElement("label");
      var sp = document.createElement("span");
      var b = document.createElement("b"); b.textContent = titel; sp.appendChild(b);
      if (erklaerung) { var sm = document.createElement("small"); sm.textContent = erklaerung; sp.appendChild(sm); }
      l.appendChild(sp);
      var c = document.createElement("input"); c.type = "checkbox"; c.checked = !!w[schluessel];
      c.addEventListener("change", function () { w[schluessel] = c.checked; kalenderMerken(w); });
      l.appendChild(c);
      box.appendChild(l);
    }

    var kopf = document.createElement("p"); kopf.className = "listen-kopf"; kopf.style.margin = "0 0 2px";
    kopf.textContent = "Was im Titel steht";
    // Das Blatt zeigt mehr als den Titel (Beginn, Ende, Wecker) - es steht
    // deshalb ueber allen Schaltern, nicht unter "Was im Titel steht".
    vorschauBauen();
    box.appendChild(vorschau);
    box.appendChild(kopf);
    schalter("rolle", "Deine Rolle", "vorneweg im Titel");
    schalter("binde", "Rolle als Binde", "🟥 Hauptschiedsrichter, ▦ Schiedsrichter und Linienrichter – statt „HSR“ oder „SR“");
    schalter("liga", "Liga", "„U13 RLB:“ vor der Paarung");
    schalter("halle", "Halle", "hinten am Titel, auch ohne Ortsangabe sichtbar");
    schalter("gespann", "Gespann", "die Nachnamen der Kollegen");

    // Beginn
    var l2 = document.createElement("label");
    var s2 = document.createElement("span");
    var b2 = document.createElement("b"); b2.textContent = "Termin beginnt"; s2.appendChild(b2);
    var sm2 = document.createElement("small"); sm2.textContent = "Treffpunkt ist " + (daten && daten.vorlauf_minuten || 60) + " Min. vor dem Bully"; s2.appendChild(sm2);
    l2.appendChild(s2);
    var wahl = document.createElement("select"); wahl.className = "mg-select";
    [["treffpunkt", "zum Treffpunkt"], ["anstoss", "zum Bully"]].forEach(function (o) {
      var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1];
      if (w.beginn === o[0]) op.selected = true; wahl.appendChild(op);
    });
    wahl.addEventListener("change", function () { w.beginn = wahl.value; kalenderMerken(w); });
    l2.appendChild(wahl);
    box.appendChild(l2);

    // Ende (Fassung 338). Nur die Kalenderdatei mit Abfahrtsalarm kennt
    // die Fahrzeit - das Abo nicht, aus demselben Grund wie unten.
    var l3 = document.createElement("label");
    var s3 = document.createElement("span");
    var b3 = document.createElement("b"); b3.textContent = "Termin endet"; s3.appendChild(b3);
    var sm3 = document.createElement("small"); sm3.textContent = "„Zuhause“ gilt nur in der Kalenderdatei mit Abfahrtsalarm"; s3.appendChild(sm3);
    l3.appendChild(s3);
    var wahl3 = document.createElement("select"); wahl3.className = "mg-select";
    [["spiel", "nach dem Spiel"], ["zuhause", "wenn du zuhause bist"]].forEach(function (o) {
      var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1];
      if (w.ende === o[0]) op.selected = true; wahl3.appendChild(op);
    });
    wahl3.addEventListener("change", function () { w.ende = wahl3.value; kalenderMerken(w); });
    l3.appendChild(wahl3);
    box.appendChild(l3);

    // Erinnerungen
    var kopf2 = document.createElement("p"); kopf2.className = "listen-kopf"; kopf2.style.margin = "12px 0 2px";
    kopf2.textContent = "Erinnerungen";
    box.appendChild(kopf2);
    var hin = document.createElement("p"); hin.className = "meta"; hin.style.margin = "0 0 6px";
    hin.textContent = (w.alarme.length
      ? "Dein Kalender weckt dich " + w.alarme.length + "× vor " + (w.beginn === "anstoss" ? "dem Bully." : "dem Treffpunkt.")
      : "Kein Wecker. Der Termin steht nur im Kalender.")
      // Die Fahrzeit kommt von deiner Heimatadresse. Im abonnierten
      // Kalender steht sie nicht: der liegt offen im Netz, und aus den
      // Fahrzeiten zu drei Hallen liesse sich die Adresse zurueckrechnen.
      + " Einen Wecker zur Abfahrt gibt es über „Kalenderdatei mit Abfahrtsalarm“ auf deiner Seite.";
    box.appendChild(hin);
    var reihe = document.createElement("div"); reihe.className = "stufen kal-alarme";
    KAL_ALARME.forEach(function (a) {
      var k = document.createElement("button"); k.type = "button"; k.textContent = a[1];
      if (w.alarme.indexOf(a[0]) >= 0) k.classList.add("aktiv");
      k.addEventListener("click", function () {
        var i = w.alarme.indexOf(a[0]);
        if (i >= 0) w.alarme.splice(i, 1);
        else if (w.alarme.length >= 4) { toast("Mehr als vier Wecker nimmt der Kalender nicht.", "warn"); return; }
        else w.alarme.push(a[0]);
        kalenderMerken(w);
      });
      reihe.appendChild(k);
    });
    box.appendChild(reihe);

    var fuss = document.createElement("p"); fuss.className = "meta"; fuss.style.margin = "10px 0 0";
    fuss.textContent = "Die Kalenderdatei baut der Server, deine Änderung steht spätestens in einer "
      + "Stunde darin. Wann dein Kalender sie abholt, entscheidet er selbst. " + aboTaktText();
    box.appendChild(fuss);
  }

  function einstellungenSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      if (!sitzungVorhanden() || !window.Mitglieder) return;
      // Ein stilles false liess Kalenderwuensche und Push-Vorlauf auf dem
      // Geraet, wo der Server sie braucht
      var gescheitert = function () { toast("Einstellungen ließen sich nicht im Konto speichern. Auf diesem Gerät gelten sie trotzdem.", "warn"); };
      window.Mitglieder.einstellungenSpeichern(einstellungenSammeln())
        .then(function (ok) { if (!ok) gescheitert(); }).catch(gescheitert);
    }, 800);
  }
  var kontoEinstellungenDa = false;
  function einstellungenAnwenden(e) {
    kontoEinstellungenDa = true;
    if (!e) return;
    var geaendert = false, sichtbar = false;
    SYNC_SCHLUESSEL.forEach(function (k) {
      // Was das Konto nicht kennt, bleibt auf dem Geraet. Bis Fassung 284
      // galt "fehlt" wie "leer": eine neu eingefuehrte Einstellung wurde
      // beim naechsten Start geloescht, und die Anleitung kam wieder.
      if (!(k in e)) return;
      if ((lesen(k) || null) === (e[k] || null)) return;
      schreiben(k, e[k] || null); geaendert = true;
      // Dass die Anleitung schon lief, ist keine Meldung wert
      if (k.indexOf("tour-") !== 0 && k !== "einrichtung-weg" && k !== "angeschrieben") sichtbar = true;
    });
    if (geaendert) { einstellungenLaden(true); themaAnwenden(); tabsAnwenden(); funktionenAnwenden(funktionenLesen()); if (sichtbar) toast("Einstellungen vom Konto übernommen", ""); if (aktuell && !el("detail").classList.contains("versteckt")) zeigePerson(aktuell, true); }
  }
  // Das eigene Bild liegt zusaetzlich auf dem Geraet, damit die Kopfzeile
  // beim naechsten Start sofort stimmt - start.js liest es von dort.
  document.addEventListener("mg-bild", function (e) {
    var b = e.detail && e.detail.bild;
    schreiben("mein-bild", b || null);
    if (b && profil) { bilder[profil.slug] = { bild: b }; }
    avatarKopf();
  });
  // Steht im Konto ein Name, ist das Profil dieses Geraets daran gebunden.
  // Gewaehlt wird er einmal bei der Registrierung, aendern kann ihn danach
  // nur der Betreiber. Der Slug liegt auch auf dem Geraet: beim Start sind
  // die Einteilungen noch verschluesselt, und ohne ihn stand solange die
  // Namensliste da - auf jedem neuen Geraet aufs Neue.
  var kontoName = lesen("konto-slug") || null;
  function kontoGebunden() { return !!(kontoName && sitzungVorhanden()); }
  function kontoNamenMerken(slug) {
    kontoName = slug || null;
    schreiben("konto-slug", kontoName);
    return kontoNamenAnwenden();
  }
  // true, sobald das Profil dieses Geraets auf dem Namen aus dem Konto steht
  function kontoNamenAnwenden() {
    if (!kontoName || !daten) return false;
    var p = personMit(kontoName);
    if (!p) return false;
    if (profil && profil.slug === p.slug) {
      // Auch eine korrigierte Schreibweise uebernehmen ("Kaltenbrook
      // Christian" -> "Kaltenbrook, Christian"), nicht nur einen leeren Namen
      if (profil.name !== p.name) { profil.name = p.name; profilSchreiben(); }
      return true;
    }
    profil = { slug: p.slug, name: p.name, gesehen: {}, begonnen: false };
    profilSchreiben(); schreiben("person", null); avatarKopf(); meineVorgabe();
    // Stand gerade die Namensliste da, gehoert jetzt die eigene Seite hin
    if (!el("auswahl").classList.contains("versteckt")) zeigePerson(p);
    return true;
  }
  var kontoObmann = false;
  document.addEventListener("mg-profil", function (e) {
    if (e.detail && e.detail.slug) kontoNamenMerken(e.detail.slug);
    if (e.detail && e.detail.obmann) {
      kontoObmann = true;
      // Ohne eigene Einteilung ist die Namensliste der falsche Startpunkt
      if (!profil || !profil.slug) {
        obmannHinweis();
        if (!location.hash || location.hash === "#" || location.hash === "#meine") location.hash = "plan";
      }
    }
    if (e.detail && e.detail.einstellungen) einstellungenAnwenden(e.detail.einstellungen);
    // Ohne Einstellungen im Konto gilt, was auf dem Geraet steht - und das
    // wandert jetzt hinauf. Gewartet werden muss darauf also nicht mehr.
    else if (e.detail && sitzungVorhanden()) { kontoEinstellungenDa = true; einstellungenSync(); }
    var slug = e.detail && e.detail.slug, p = slug && personMit(slug);
    if (!p || (profil && profil.slug === slug)) return;
    profil = { slug: p.slug, name: p.name, gesehen: {}, begonnen: false };
    profilSchreiben(); schreiben("person", null); avatarKopf(); meineVorgabe();
    toast("„Start“ zeigt jetzt " + p.name, "gut");
  });
  document.addEventListener("mg-zaehler", function (e) {
    leisteZaehler(e.detail || {});
    var rolle = (e.detail || {}).portal || "";
    if (rolle === portalRolle) return;
    portalRolle = rolle;
    if (letzteAnsicht === "mehr") zeigeMehr();
  });
  document.addEventListener("mg-reiter", function () { if (!el("mitglieder").classList.contains("versteckt")) ansicht("mitglieder"); });

  // Punkt/Zahl am Reiter "Mitglieder": angemeldet, offene Gesuche, wartende Konten
  // Nicht gespeicherte Abrechnungseintraege: eine Marke an dem Platz, der
  // zur Abrechnung fuehrt. Steht die Abrechnung nicht in der Leiste, kommt
  // sie an "Mehr" - dort geht es auch hin.
  var wartetOffen = 0;
  document.addEventListener("mg-wartet", function (e) {
    wartetOffen = (e.detail && e.detail.offen) || 0;
    warteMarke();
  });
  function warteMarke() {
    var ziel = null;
    PLAETZE.forEach(function (p) {
      var t = tabFuerPlatz(p);
      if (t && t[0] === "mitglieder/abrechnung") ziel = el(p.knopf);
    });
    if (!ziel) ziel = el("tab-mitglieder");
    [].forEach.call(document.querySelectorAll(".leiste .wartet"), function (x) { x.remove(); });
    if (!wartetOffen || !ziel) return;
    var m = document.createElement("span"); m.className = "punkt zahl wartet";
    m.textContent = wartetOffen > 9 ? "9+" : String(wartetOffen);
    m.title = wartetOffen === 1 ? "Eine Änderung ist noch nicht gespeichert"
                                : wartetOffen + " Änderungen sind noch nicht gespeichert";
    ziel.appendChild(m);
  }
  // Fassung 348: der Platz der Leiste, auf dem ein Ziel liegt - oder null
  function platzMit(ziel) {
    var b = null;
    PLAETZE.forEach(function (p) { var t = tabFuerPlatz(p); if (t && t[0] === ziel) b = el(p.knopf); });
    return b;
  }
  // Fassung 348: an "Mehr" stand immer ein Punkt, sobald man angemeldet
  // war - gemeint als "angemeldet", gruen. Eine spaetere Schicht faerbt
  // jeden Leistenpunkt rot, und so sah er aus wie eine Nachricht, zu der
  // es nichts gab. Dazu zaehlte er offene Tauschgesuche und gemeldete
  // Probleme mit, die "Mehr" gar nicht zeigt. Jetzt: eine Zahl nur, wo
  // das Gezaehlte auch steht - Gesuche am Tausch-Platz (oder an "Mehr",
  // wenn dort die Tauschboerse steht), Admin-Sachen an "Mehr".
  function leisteZaehler(z) {
    [].forEach.call(document.querySelectorAll(".leiste .punkt.zaehl-punkt"), function (x) { x.remove(); });
    var b = el("tab-mitglieder"), alt = b.querySelector(".punkt:not(.wartet)");
    if (alt) alt.remove();
    if (z.offen !== undefined) { wartetOffen = z.offen; warteMarke(); }
    if (!z.angemeldet) return;
    var tausch = platzMit("mitglieder/tausch");
    var admin = (z.wartend || 0) + (z.probleme || 0), gesuche = z.gesuche || 0;
    try { if (navigator.setAppBadge) { if ((z.info || 0) + admin + gesuche > 0) navigator.setAppBadge((z.info || 0) + admin + gesuche); else if (navigator.clearAppBadge) navigator.clearAppBadge(); } } catch (e) {}
    function marke(knopf, n, titel) {
      if (!knopf || !n) return;
      var p = document.createElement("span"); p.className = "punkt zahl zaehl-punkt";
      p.textContent = n > 9 ? "9+" : String(n); p.title = titel;
      knopf.appendChild(p);
    }
    var teile = [];
    if (!tausch && gesuche) teile.push(gesuche + (gesuche === 1 ? " offenes Gesuch" : " offene Gesuche"));
    if (z.wartend) teile.push(z.wartend + " warten auf Freischaltung");
    if (z.probleme) teile.push(z.probleme + (z.probleme === 1 ? " gemeldetes Problem offen" : " gemeldete Probleme offen"));
    marke(b, admin + (tausch ? 0 : gesuche), teile.join(", "));
    marke(tausch, gesuche, gesuche + (gesuche === 1 ? " offenes Gesuch" : " offene Gesuche"));
  }
  // Ohne Konto sind nur die Namensauswahl, die Startseite einer Person, der
  // Spielplan und die Detailseiten dazu (Spiel, Halle) zu sehen. Alles
  // andere - Archiv, Statistik, Aenderungen, Zusammen fahren, Hallenkarte
  // und der ganze Mitgliederbereich - erst nach der Anmeldung.
  // Das ist die Anzeige; die Daten selbst schuetzen die Regeln in Supabase.
  var NUR_MITGLIEDER = { archiv: 1, statistik: 1, aenderungen: 1, mitfahren: 1, karte: 1 };
  function nurFuerMitglieder(ziel) {
    var slug = String(ziel || "").replace(/^#/, "").split("/")[0];
    return !!NUR_MITGLIEDER[slug];
  }
  // Fuer die Menues zaehlen auch die Unterseiten des Mitgliederbereichs dazu -
  // "Notizen" oder "Info" anzubieten, wenn daraus nur ein Anmeldefenster wird,
  // fuehrt in die Irre. Die Seite selbst bleibt erreichbar: dort steht das
  // Anmeldeformular.
  function gesperrtFuerMich(ziel) {
    if (sitzungVorhanden()) return false;
    var s = String(ziel || "").replace(/^#/, "");
    if (nurFuerMitglieder(s)) return true;
    return s.indexOf("mitglieder/") === 0;
  }
  function sitzungVorhanden() {
    try {
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k) || k === "mock_session") return true; }
    } catch (e) {}
    return false;
  }
  function zaehlerHolen() {
    if (!sitzungVorhanden()) return;
    ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { if (st.eingerichtet && st.session) return window.Mitglieder.zaehler(); })
      .then(function (z) { if (z) leisteZaehler(z); }).catch(function () {});
  }
  el("melde-knopf").addEventListener("click", meldeAnfragen);
  el("kopieren").addEventListener("click", function () {
    if (!aktuell) return;
    var slug = aktuell.slug, knopf = el("kopieren");
    var fertig = function () { toast("Link kopiert ✓", "gut"); knopf.textContent = "Kopiert ✓"; setTimeout(function () { knopf.textContent = "Link kopieren"; }, 2000); };
    feedBereit(slug).then(function () {
      var url = feedUrl(slug, location.protocol);
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(fertig, function () { kopierBlatt("Link", url); }); else kopierBlatt("Link", url);
    });
  });
  // Wie auf dem iPhone ueblich: ein zweiter Tipp auf den Platz, auf dem man
  // schon steht, scrollt die Seite nach oben.
  function tabTipp(knopf, fn) {
    knopf.addEventListener("click", function () {
      if (knopf.classList.contains("aktiv") && window.scrollY > 40) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
      fn();
    });
  }
  tabTipp(el("tab-plan"), function () { location.hash = el("tab-plan")._ziel || "plan"; });
  // Wer die App ueber einen Link in einem Tab oeffnet, der schon etwas
  // anderes gezeigt hat, verliess sie mit "Zurueck" ganz: history.length
  // zaehlt auch die Seiten davor. Wo der Browser es weiss (Navigation
  // API), fragen wir ihn; sonst zaehlt, was seit dem Start dazukam.
  var verlaufAnfang = history.length;
  function seiteZurueck(ersatz) {
    var n = window.navigation;
    var geht = n && typeof n.canGoBack === "boolean" ? n.canGoBack : history.length > verlaufAnfang;
    if (geht) history.back(); else location.hash = ersatz;
  }
  el("gesperrt-zurueck").addEventListener("click", function () { seiteZurueck(""); });
  el("aenderungen-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("regeln-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("liga-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("rechner-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("archiv-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  ["archiv-suche", "archiv-saison", "archiv-liga", "archiv-rolle", "archiv-halle", "archiv-person"].forEach(function (id) { el(id).addEventListener(id === "archiv-suche" ? "input" : "change", function () { archivRendern(); }); });
  el("archiv-suche").addEventListener("change", function () { archivSucheMerken(el("archiv-suche").value); });
  el("archiv-alle").addEventListener("change", function () { el("archiv-person").classList.toggle("versteckt", !el("archiv-alle").checked); zeigeArchiv(el("archiv-alle").checked ? "alle" : ""); });
  el("mitfahren-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("portal-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  tabTipp(el("tab-tausch"), function () { location.hash = el("tab-tausch")._ziel || "mitglieder/tausch"; });
  tabTipp(el("tab-abrechnung"), function () { location.hash = el("tab-abrechnung")._ziel || "mitglieder/abrechnung"; });
  tabTipp(el("tab-mitglieder"), function () { location.hash = "mehr"; });
  el("spiel-zurueck").addEventListener("click", function () { seiteZurueck(""); });
  el("einstellungen-zurueck").addEventListener("click", function () { location.hash = "mehr"; });
  el("stat-zurueck").addEventListener("click", function () { seiteZurueck(""); });
  el("karte-zurueck").addEventListener("click", function () { seiteZurueck("mehr"); });
  el("abfahrt-ics").addEventListener("click", function () { if (aktuell) abfahrtIcs(aktuell); });
  // Kalender fuer die Familie (Fassung 324): ein eigenes Abo nur mit
  // Uhrzeit und Ort - ohne Liga, Paarung, Gespann und Erinnerungen. Die
  // Adresse ist so unratbar wie die eigene (HMAC ueber "familie:<slug>").
  function familieTeilen() {
    if (!profil || !profil.slug) return;
    var zweck = "familie:" + profil.slug;
    feedBereit(zweck).then(function () {
      var url = feedUrl(zweck, location.protocol);
      var text = "Meine Schiedsrichter-Termine zum Abonnieren, nur Uhrzeit und Ort. "
        + "iPhone: Einstellungen → Kalender → Accounts → Account hinzufügen → Andere → Kalenderabo. "
        + "Google Kalender: „Andere Kalender“ → „Per URL“.";
      if (navigator.share) {
        navigator.share({ title: "Meine Schiri-Termine", text: text, url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { toast("Familien-Link kopiert ✓", "gut"); }, function () { kopierBlatt("Link", url); });
      } else kopierBlatt("Link", url);
    });
  }
  el("familie-kalender").addEventListener("click", familieTeilen);
  el("ziel").addEventListener("change", function (e) { var v = parseInt(e.target.value, 10); schreiben("ziel", v > 0 ? String(v) : null); toast(v > 0 ? "Saisonziel: " + v + " Spiele" : "Saisonziel entfernt", "gut"); einstellungenSync(); });
  el("halle-zurueck").addEventListener("click", function () { seiteZurueck(""); });
  el("tab-meine").addEventListener("click", function () { if (location.hash === "" || location.hash === "#") ausHash(); else location.hash = ""; });
  el("plan-filter").addEventListener("input", zeigePlan);
  el("plan-vergangene").addEventListener("change", zeigePlan);
  el("plan-hallen").addEventListener("change", zeigePlan);
  el("plan-offen").addEventListener("change", zeigePlan);
  Array.prototype.forEach.call(el("plan-schnell").querySelectorAll(".chip"), function (c) {
    chipAlsKnopf(c, false);
    c.addEventListener("click", function () { var w = c.getAttribute("data-schnell"); schnellWahl = schnellWahl === w ? null : w; zeigePlan(); });
  });
  // Fassung 327: Ist der grosse Kopf weggescrollt, gleitet oben eine
  // schmale Leiste mit dem Seitentitel herein; antippen fuehrt nach oben.
  // Seit Fassung 329 auf jeder Seite: wo oben etwas klebt (Filter im
  // Spielplan und Archiv, Listenkoepfe), rueckt es um die Leiste nach
  // unten (index.html, "Fassung 329"). Bis 328 fehlte sie dort ganz.
  var miniKopf = document.createElement("div"); miniKopf.className = "mini-kopf"; miniKopf.setAttribute("aria-hidden", "true");
  var miniLogo = document.createElement("img"); miniLogo.src = "logo-96.png"; miniLogo.alt = ""; miniLogo.width = 24; miniLogo.height = 24;
  var miniTitel = document.createElement("b");
  // Fassung 330: auf Unterseiten ein Zurueck-Pfeil links - er tippt den
  // "Zurueck"-Knopf der Seite an, damit beide dasselbe tun.
  var miniZurueck = document.createElement("button"); miniZurueck.type = "button"; miniZurueck.className = "mini-zurueck";
  miniZurueck.setAttribute("aria-label", "Zurück"); miniZurueck.hidden = true; miniZurueck.appendChild(ikone("i-back"));
  miniZurueck.addEventListener("click", function (e) { e.stopPropagation(); if (miniZurueck._weg) miniZurueck._weg(); });
  miniKopf.appendChild(miniZurueck); miniKopf.appendChild(miniLogo); miniKopf.appendChild(miniTitel);
  miniKopf.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  document.body.appendChild(miniKopf);
  var MINI_NICHT = { gesperrt: 1 };
  function miniKopfStand() {
    var r = document.documentElement;
    var an = !MINI_NICHT[r.getAttribute("data-ansicht")] && window.scrollY > 90 && !r.classList.contains("abgemeldet");
    if (an) {
      miniTitel.textContent = (el("titel") && el("titel").textContent) || "ESRW App";
      miniZurueck._weg = el("kopf-zurueck")._weg;
      miniZurueck.hidden = !miniZurueck._weg;
    }
    if (r.classList.contains("kopf-klein") !== an) r.classList.toggle("kopf-klein", an);
  }
  window.addEventListener("scroll", miniKopfStand, { passive: true });
  // Fassung 330: Speichern klebt unten, sobald man in einem langen
  // Formular etwas aendert - im Profil stand der Knopf drei Bildschirme
  // tiefer, und wer oben den Rufnamen aenderte, suchte ihn.
  function formularGeaendert(e) {
    var f = e.target && e.target.closest ? e.target.closest("form.mg-form") : null;
    if (!f || f.classList.contains("ungespeichert")) return;
    if (!f.querySelector(":scope > button[type=submit]") || f.offsetHeight < window.innerHeight * 0.9) return;
    f.classList.add("ungespeichert");
  }
  document.addEventListener("input", formularGeaendert, true);
  document.addEventListener("change", formularGeaendert, true);
  document.addEventListener("submit", function (e) { if (e.target && e.target.classList) e.target.classList.remove("ungespeichert"); }, true);

  // Fassung 330: Suchfeld ueber den Einstellungen. Seit 368 sind die Zeilen
  // zugeklappt: was passt, geht auf, der Rest verschwindet.
  (function () {
    var sek = el("einstellungen");
    var box = document.createElement("div"); box.className = "einst-suche";
    var feld = document.createElement("input"); feld.type = "search"; feld.autocomplete = "off";
    feld.placeholder = "Suchen: Push, Kalender, Farbe";
    feld.setAttribute("aria-label", "Einstellungen durchsuchen");
    box.appendChild(feld);
    var leer = document.createElement("p"); leer.className = "meta einst-leer versteckt"; leer.textContent = "Keine Einstellung gefunden.";
    box.appendChild(leer);
    sek.insertBefore(box, el("konto-bereich"));
    function norm(t) { return ohneZeichen(String(t || "")); }
    function text(e) {
      return e.textContent + " " + [].map.call(e.querySelectorAll("[aria-label],[title]"), function (x) {
        return (x.getAttribute("aria-label") || "") + " " + (x.getAttribute("title") || ""); }).join(" ");
    }
    feld.addEventListener("input", function () {
      var q = norm(feld.value.trim()), treffer = 0;
      if (q.length < 2) q = "";
      sek.classList.toggle("sucht", !!q);
      [].forEach.call(sek.querySelectorAll(".falt-gruppe"), function (g) {
        var sichtbar = 0;
        [].forEach.call(g.children, function (f) {
          var kopf = f.querySelector(":scope > .falt-kopf b");
          var imNamen = !q || !!(kopf && norm(text(kopf)).indexOf(q) >= 0);
          var ja = imNamen || norm(text(f)).indexOf(q) >= 0;
          // Steht es nur in einer Zeile, bleiben die anderen weg
          [].forEach.call(f.querySelectorAll(".einstellungen-liste > *"), function (e) {
            e.classList.toggle("such-weg", !imNamen && norm(text(e)).indexOf(q) < 0);
          });
          f.classList.toggle("such-weg", !ja);
          if (ja && !f.classList.contains("versteckt")) sichtbar++;
          if (f.tagName !== "DETAILS") return;
          if (q && ja && !f.open) { f.open = true; f._vonSuche = true; }
          else if ((!q || !ja) && f._vonSuche) { f.open = false; f._vonSuche = false; }
        });
        g.classList.toggle("such-weg", !sichtbar);
        if (q) treffer += sichtbar;
      });
      leer.classList.toggle("versteckt", !q || treffer > 0);
    });
  })();
  // Fassung 329: eine Pille hinter dem aktiven Reiter, die beim Wechsel
  // hinueber gleitet, statt dass der Hintergrund springt; das neue
  // Symbol huepft kurz.
  (function () {
    var tabs = el("tabs"), reihe = tabs && tabs.firstElementChild; if (!reihe) return;
    var pille = document.createElement("span"); pille.className = "leiste-pille ohne"; pille.setAttribute("aria-hidden", "true");
    reihe.insertBefore(pille, reihe.firstChild);
    var letzter = null, geplant = false;
    function setzen() {
      var b = reihe.querySelector("button.aktiv"), i = b && b.querySelector("svg.i");
      if (!i || !b.offsetParent) { pille.style.opacity = "0"; letzter = null; return; }
      var rr = reihe.getBoundingClientRect(), ri = i.getBoundingClientRect();
      if (!ri.width) return;
      pille.style.width = ri.width + "px"; pille.style.height = ri.height + "px";
      pille.style.transform = "translate(" + Math.round(ri.left - rr.left) + "px," + Math.round(ri.top - rr.top) + "px)";
      pille.style.opacity = "1";
      document.documentElement.classList.add("mit-pille");
      document.documentElement.style.setProperty("--leiste-h", tabs.offsetHeight + "px");
      if (pille.classList.contains("ohne")) { void pille.offsetWidth; pille.classList.remove("ohne"); }
      if (letzter && letzter !== b) { i.classList.remove("hupf"); void i.getBoundingClientRect(); i.classList.add("hupf"); }
      letzter = b;
    }
    function bald() { if (geplant) return; geplant = true; requestAnimationFrame(function () { geplant = false; setzen(); }); }
    new MutationObserver(bald).observe(reihe, { subtree: true, attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", bald);
    bald();
  })();
  // Nach oben
  el("hoch").addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  window.addEventListener("scroll", function () { el("hoch").classList.toggle("versteckt", window.scrollY < 700); }, { passive: true });
  // Sprung-Merker: zurueck von der Spielseite landet wieder an der alten Stelle
  var scrollMerker = {}, sprungZiel = null;
  window.addEventListener("hashchange", function (e) {
    try { var alt = new URL(e.oldURL).hash; if (alt) { scrollMerker[alt] = window.scrollY; if (alt.indexOf("#spiel/") === 0) schreiben("zuletzt-spiel", alt); } } catch (x) {}
    var neu = location.hash;
    if (scrollMerker[neu] !== undefined) {
      var ziel = scrollMerker[neu]; delete scrollMerker[neu]; sprungZiel = ziel;
      // Listen laden teils nach - deshalb mehrere Anlaeufe, bis die Hoehe reicht
      [30, 300, 900].forEach(function (ms, i) { setTimeout(function () { if (sprungZiel === null && i) return; if (document.documentElement.scrollHeight - window.innerHeight >= ziel - 4 || i === 2) { window.scrollTo(0, ziel); sprungZiel = null; } }, ms); });
    }
  });
  // Welche Ziele zuletzt benutzt wurden - der Schnellzugriff sortiert danach
  window.addEventListener("hashchange", function () {
    var h = location.hash; if (!h || h.indexOf("#spiel/") === 0 || h === "#") return;
    var basis = h.split("/").slice(0, 2).join("/");
    var l = []; try { l = JSON.parse(lesen("zuletzt-ziele") || "[]"); } catch (e) {}
    l = [basis].concat(l.filter(function (x) { return x !== basis; })).slice(0, 6);
    schreiben("zuletzt-ziele", JSON.stringify(l));
  });
  // Fassung 327: Seitenwechsel als Uebergang (View Transitions). Eine
  // angetippte Spielkarte waechst dabei in den Kopf der Spielseite.
  // Browser ohne die Schnittstelle und "weniger Bewegung" wechseln wie
  // bisher.
  var letzterTipp = null, uebergangLaeuft = false;
  document.addEventListener("click", function (e) {
    var k = e.target && e.target.closest ? e.target.closest(".spiel, .held") : null;
    letzterTipp = k ? { el: k, zeit: Date.now() } : null;
  }, true);
  function uebergangMoeglich() {
    if (!document.startViewTransition || document.hidden) return false;
    try { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false; } catch (e) {}
    return true;
  }
  function ausHashMitUebergang() {
    // Die alte Scrollstelle setzt der Sprung-Merker in drei Anlaeufen nach
    // (bis 900 ms) - faellt das in den Uebergang, kam kein Scroll-Ereignis
    // an, und die schmale Kopfleiste fehlte, bis man selbst scrollte.
    [120, 450, 1000].forEach(function (ms) { setTimeout(miniKopfStand, ms); });
    if (!uebergangMoeglich() || uebergangLaeuft) { ausHash(); miniKopfStand(); return; }
    var quelle = null, ziel = null, vt;
    if (location.hash.indexOf("#spiel/") === 0 && letzterTipp && Date.now() - letzterTipp.zeit < 1500 && letzterTipp.el.isConnected) {
      quelle = letzterTipp.el; quelle.style.viewTransitionName = "spiel-flaeche";
    }
    letzterTipp = null;
    uebergangLaeuft = true;
    try {
      vt = document.startViewTransition(function () {
        if (quelle) quelle.style.viewTransitionName = "";
        ausHash(); miniKopfStand();
        if (quelle) { ziel = document.querySelector("#spiel-kopf .spiel-kopf"); if (ziel) ziel.style.viewTransitionName = "spiel-flaeche"; }
      });
    } catch (e) {
      uebergangLaeuft = false; if (quelle) quelle.style.viewTransitionName = "";
      ausHash(); return;
    }
    // Ein Fehler beim Aufbau der Seite soll laut bleiben wie ohne Uebergang;
    // ein uebersprungener Uebergang dagegen ist keiner.
    vt.updateCallbackDone.catch(function (e) { setTimeout(function () { throw e; }); });
    vt.ready.catch(function () {});
    vt.finished.catch(function () {}).then(function () {
      uebergangLaeuft = false;
      if (ziel) ziel.style.viewTransitionName = "";
    });
  }
  window.addEventListener("hashchange", ausHashMitUebergang);
  // Das Blatt liegt im Markup in der Filterleiste; deren backdrop-filter wuerde ein
  // position:fixed-Kind einfangen (verschwommen, falsch positioniert) - also an den Body haengen
  document.body.appendChild(el("plan-filter-blatt"));
  function filterBlatt(offen) {
    var b = el("plan-filter-blatt"), hg = el("blatt-hintergrund");
    if (offen) { b.classList.remove("versteckt"); hg.classList.remove("versteckt"); setTimeout(function () { b.classList.add("offen"); }, 20); scrollSperre("filter", true); blattFokus(b, true); }
    else { blattFokus(b, false); b.classList.remove("offen"); hg.classList.add("versteckt"); scrollSperre("filter", false); setTimeout(function () { if (!b.classList.contains("offen")) b.classList.add("versteckt"); }, 300); }
    filterHoehe();
  }
  el("plan-filter-knopf").addEventListener("click", function () { filterBlatt(el("plan-filter-blatt").classList.contains("versteckt")); });
  // Suchfeld im Spielplan spart Platz: nur auf Wunsch (oder wenn etwas drinsteht)
  function planSucheZeigen(an) {
    var z = el("plan-suchzeile"); z.classList.toggle("versteckt", !an);
    el("plan-suche-knopf").classList.toggle("aktiv", !!an);
    // Sofort, nicht per Zeitgeber: nur so oeffnet iOS die Tastatur
    if (an) el("plan-filter").focus();
    filterHoehe();
  }
  el("plan-suche-knopf").addEventListener("click", function () { planSucheZeigen(el("plan-suchzeile").classList.contains("versteckt")); });
  el("plan-filter").addEventListener("blur", function () { if (!el("plan-filter").value.trim()) planSucheZeigen(false); });
  el("plan-filter").addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); el("plan-filter").blur(); } });
  el("plan-filter-zu").addEventListener("click", function () { filterBlatt(false); });
  el("plan-filter-fertig").addEventListener("click", function () { filterBlatt(false); });
  el("plan-filter-blatt").querySelector(".blatt-griff").addEventListener("click", function () { filterBlatt(false); });
  el("blatt-hintergrund").addEventListener("click", function () { filterBlatt(false); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !el("plan-filter-blatt").classList.contains("versteckt")) filterBlatt(false); });
  // Blatt nach unten wischen schliesst
  (function () { var y0 = null; var b = el("plan-filter-blatt");
    b.addEventListener("touchstart", function (ev) { if (b.scrollTop <= 0 && ev.touches.length === 1) y0 = ev.touches[0].clientY; }, { passive: true });
    b.addEventListener("touchend", function (ev) { if (y0 !== null && ev.changedTouches[0].clientY - y0 > 80) filterBlatt(false); y0 = null; }, { passive: true });
  })();
  // 1) Leichte Vibration bei Schaltern (Android)
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.type === "checkbox" && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} } });
  el("plan-teilen").addEventListener("click", function () {
    var liste = planGefiltert(false).filter(function (s) { return !s.vergangen; }).slice(0, 40);
    if (!liste.length) { toast("Nichts zu teilen.", ""); return; }
    var tag = null, zeilen = [];
    liste.forEach(function (s) {
      var d = new Date(s.beginn), k = d.toDateString();
      if (k !== tag) { tag = k; zeilen.push(""); zeilen.push(datumKurz(d).toUpperCase()); }
      zeilen.push(uhr(d) + " " + (s.liga ? s.liga + " " : "") + s.paarung + " · " + (s.halle || "?") + (s.besetzung.length ? " · " + s.besetzung.map(function (b) { return b.name.split(",")[0]; }).join("/") : " · OFFEN"));
    });
    var text = "Spielplan" + (filterAktiv() ? " (gefiltert)" : "") + ":" + zeilen.join("\n") + "\n\n" + basis + "#plan";
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("Spielplan kopiert ✓", "gut"); }, function () { kopierBlatt("Spielplan", text); });
    else kopierBlatt("Spielplan", text);
  });
  // Der Knopf sass im Filter-Blatt und war damit genau dort versteckt, wo
  // man ihn sucht, wenn die Liste leer ist. Jetzt ist es eine Funktion, die
  // auch der leere Zustand anbietet - und sie raeumt den gewaehlten Tag der
  // Monatsansicht mit weg, den sie bisher stehen liess.
  function planFilterLeeren() {
    meineVonHand = true;
    ["plan-vergangene", "plan-offen", "plan-hallen", "plan-meine"].forEach(function (id) { el(id).checked = false; });
    ligenWahl = {}; schnellWahl = null; planTag = null; el("plan-filter").value = "";
    zeigePlan();
  }
  el("plan-filter-leeren").addEventListener("click", planFilterLeeren);
  el("plan-meine").addEventListener("change", function () { meineVonHand = true; schreiben("plan-meine-aus", el("plan-meine").checked ? null : "1"); zeigePlan(); });
  // Wischen zwischen den Wochen (Wochenansicht) und Monaten (Monatsansicht)
  (function () {
    var x0 = null, y0 = null;
    el("plan").addEventListener("touchstart", function (ev) { if (!ev.touches || ev.touches.length !== 1) return; x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
    el("plan").addEventListener("touchend", function (ev) {
      if (x0 === null || !ev.changedTouches) return;
      var dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = y0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
      var modus = planModus();
      if (modus === "woche" && planWocheStart) { planWocheStart = tagePlus(planWocheStart, dx < 0 ? 7 : -7); zeigeWochenansicht(); }
      else if (modus === "monat" && planMonatStart) { planMonatStart = new Date(planMonatStart.getFullYear(), planMonatStart.getMonth() + (dx < 0 ? 1 : -1), 1); planTag = null; zeigeMonat(); }
    }, { passive: true });
  })();
  el("plan-drucken").addEventListener("click", function () {
    if (planModus() === "monat") { toast("Drucken geht in der Karten- oder Listenansicht.", ""); return; }
    document.body.classList.add("druck-plan");
    var weg = function () { document.body.classList.remove("druck-plan"); window.removeEventListener("afterprint", weg); };
    window.addEventListener("afterprint", weg);
    window.print();
  });
  Array.prototype.forEach.call(el("plan-modus").querySelectorAll("button"), function (b) {
    b.addEventListener("click", function () { planModusEinmal = null; schreiben("plan-modus", b.getAttribute("data-modus")); schreiben("plan-kompakt", null); zeigePlan(); });
  });
  (function () {
    // Fassung 368: im Filterblatt statt in der Werkzeugzeile. Das Blatt geht
    // dabei zu, sonst laege die Legende darunter bzw. es bliebe offen stehen.
    el("plan-legende").addEventListener("click", function () { filterBlatt(false); farbLegende(); });
    el("plan-aenderungen").addEventListener("click", function () { filterBlatt(false); });
  })();
  el("plan-heute").addEventListener("click", function () {
    planFertig();
    var h = el("plan-ab-heute"); if (h) window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 120, behavior: "smooth" });
  });
  if (navigator.share) {
    el("teilen").classList.remove("versteckt");
    el("teilen").addEventListener("click", function () { if (aktuell) navigator.share({ title: "Einteilungen " + aktuell.name, url: basis + "#" + aktuell.slug }).catch(function () {}); });
  }
  // Kurz zu WhatsApp und zurueck ist kein Grund, nachzufragen.
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && daten && Date.now() - letzteFrage > 30000) neuLaden(); });

  // Der Kern einer Punktwolke: alles im Umkreis von 150 km um die Mitte.
  // Einzelne weit entfernte Hallen bleiben sichtbar, bestimmen aber nicht,
  // wie weit die Karte herauszoomt.
  function kernPunkte(punkte) {
    if (punkte.length < 3) return punkte;
    function mitte(i) { var w = punkte.map(function (p) { return p[i]; }).sort(function (a, b) { return a - b; }); return w[Math.floor(w.length / 2)]; }
    var m = [mitte(0), mitte(1)];
    var kern = punkte.filter(function (p) { return kmZwischen(p, m) <= 150; });
    return kern.length >= 2 ? kern : punkte;
  }
  // Legende unter der Hallenkarte - sonst raet man, was die Punkte bedeuten
  // eintraege: eigene Liste [[farbe, text]] statt der drei festen.
  // wechsel: "meine" oder "alle" - ein Knopf zur anderen Ansicht.
  function kartenLegende(mein, andere, leer, eintraege, wechsel) {
    var alt = el("karte").querySelector(".karten-legende"); if (alt) alt.remove();
    var box = document.createElement("div"); box.className = "karten-legende";
    (eintraege || [[mein, "deine Spiele"], [andere, "Spiele von Kollegen"], [leer, "keine Spiele"], ["#d97706", "zu Hause"]]).forEach(function (p) {
      var s = document.createElement("span"); var i = document.createElement("i"); i.style.background = p[0];
      s.appendChild(i); s.appendChild(document.createTextNode(p[1])); box.appendChild(s);
    });
    if (wechsel) {
      var w = document.createElement("a"); w.className = "karten-wechsel"; w.href = wechsel === "meine" ? "#karte/meine" : "#karte";
      w.textContent = wechsel === "meine" ? "Meine Hallen zeigen ›" : "Alle Hallen zeigen ›";
      box.appendChild(w);
    }
    var k = el("karte-div");
    if (k && k.parentNode) k.parentNode.insertBefore(box, k.nextSibling); else el("karte").appendChild(box);
  }
  // Ueber einen ResizeObserver statt offsetHeight beim Zeichnen: das Lesen
  // erzwang mitten in zeigePlan() ein Layout ueber die alte Liste mit
  // tausenden Knoten - gemessen bis 90 ms.
  var filterBeobachter = null;
  function filterHoehe() {
    var f = document.querySelector("#plan .filterleiste");
    if (!f) return;
    if (window.ResizeObserver) {
      if (filterBeobachter) return;
      filterBeobachter = new ResizeObserver(function () {
        var hh = f.offsetHeight;
        if (hh) document.documentElement.style.setProperty("--filter-hoehe", hh + "px");
      });
      filterBeobachter.observe(f);
      return;
    }
    document.documentElement.style.setProperty("--filter-hoehe", f.offsetHeight + "px");
  }
  window.addEventListener("resize", filterHoehe);

  // Tastatur am Desktop: / Suche, 1-5 Reiter, Pfeile Woche/Monat, Esc schliesst
  document.addEventListener("keydown", function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var t = ev.target, tippt = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    if (ev.key === "Escape") {
      if (!el("tour").classList.contains("versteckt")) return;           // Tour hat eigenen Escape
      if (!el("plan-filter-blatt").classList.contains("versteckt")) return; // Blatt ebenso
      if (tippt && t.value !== undefined && t.value !== "") { t.value = ""; t.dispatchEvent(new Event("input", { bubbles: true })); return; }
      if (tippt) t.blur();
      return;
    }
    if (tippt) return;
    if (ev.key === "/") { ev.preventDefault(); sucheOeffnen(); return; }
    if (ev.key === "?") { ev.preventDefault(); location.hash = "anleitung"; return; }
    var reiter = { "1": "tab-meine", "2": "tab-plan", "3": "tab-tausch", "4": "tab-abrechnung", "5": "tab-mitglieder" }[ev.key];
    if (reiter) { var k = el(reiter); if (k && getComputedStyle(k).display !== "none") { ev.preventDefault(); k.click(); } return; }
    if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && !el("plan").classList.contains("versteckt")) {
      var vor = ev.key === "ArrowRight", modus = planModus();
      if (modus === "woche" && planWocheStart) { ev.preventDefault(); planWocheStart = tagePlus(planWocheStart, vor ? 7 : -7); zeigeWochenansicht(); }
      else if (modus === "monat" && planMonatStart) { ev.preventDefault(); planMonatStart = new Date(planMonatStart.getFullYear(), planMonatStart.getMonth() + (vor ? 1 : -1), 1); planTag = null; zeigeMonat(); }
    }
  });

  // Hinweis, die Seite als App abzulegen: iOS zeigt keinen eigenen Dialog,
  // Android liefert ein beforeinstallprompt-Ereignis, das wir aufheben.
  var installEreignis = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEreignis = e; zeigeInstallHinweis(); });
  function zeigeInstallHinweis() {
    var box = el("install");
    if (alsApp() || lesen("install-weg") === "1") { box.classList.add("versteckt"); return; }
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;
    if (!ios && !installEreignis) { box.classList.add("versteckt"); return; }
    box.classList.remove("versteckt");
    el("install-text").textContent = ios
      ? "In Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. Dann gibt es auch Mitteilungen."
      : "Als App auf den Startbildschirm legen, startet schneller und kann Mitteilungen.";
    var knopf = el("install-knopf");
    knopf.classList.toggle("versteckt", !installEreignis);
    knopf.onclick = function () { if (installEreignis) { installEreignis.prompt(); installEreignis = null; box.classList.add("versteckt"); } };
    el("install-weg").onclick = function () { schreiben("install-weg", "1"); box.classList.add("versteckt"); };
  }

  var ladeZaehler = 0;
  // Beim Start dauert es einen Moment, bis die Einteilungen da sind: erst
  // der Schluessel aus der Datenbank, dann die Datei, dann das Entschluesseln.
  // Solange sagt der Platzhalter, woran es gerade liegt.
  var startStufen = ["Anmeldung prüfen", "Schlüssel holen", "Einteilungen laden", "Entschlüsseln", "Fast fertig"];
  // Ein Satz je Schritt - sonst steht da eine Zahl, die niemandem sagt,
  // worauf gerade gewartet wird.
  var startHinweise = [
    "Wir sehen nach, ob du angemeldet bist.",
    "Die Einteilungen liegen verschlüsselt. Den Schlüssel liefert dein Konto.",
    "Der aktuelle Stand wird geholt.",
    "Gleich sind die Spiele lesbar.",
    "Deine Seite wird aufgebaut."
  ];
  if (!navigator.onLine) {
    var st = el("start-stufe-text");
    if (st) st.textContent = "Offline, gespeicherter Stand wird geladen";
  }
  var startFertig = false;
  function startStufe(nr) {
    var d = el("detail");
    if (startFertig || !d || !d.classList.contains("start-laedt")) return;
    if (nr >= startStufen.length) startFertig = true;
    var t = el("start-stufe-text"), b = el("start-fortschritt");
    var z = el("start-stufe-zahl"), hw = el("start-stufe-hinweis");
    if (t) t.textContent = startStufen[nr - 1] || "";
    if (z) z.textContent = Math.min(nr, startStufen.length) + " von " + startStufen.length;
    if (hw) hw.textContent = startHinweise[nr - 1] || "";
    if (b) b.style.width = Math.round(nr / startStufen.length * 100) + "%";
  }
  // Dauert es ungewoehnlich lange, lieber sagen warum, als still warten
  setTimeout(function () {
    var d = el("detail"), t = el("start-stufe-text");
    if (d && d.classList.contains("start-laedt") && t) t.textContent = "Das dauert länger als sonst, die Verbindung ist langsam";
  }, 8000);

  function ladeAnzeige(an) {
    ladeZaehler = Math.max(0, ladeZaehler + (an ? 1 : -1));
    var b = el("ladebalken"); if (!b) return;
    b.classList.toggle("laeuft", ladeZaehler > 0);
  }
  window.ladeAnzeige = ladeAnzeige;
  // Mit Marke aus stand.json bleibt die Adresse gleich, solange sich die
  // Datei nicht aendert - Browser und Pages-Zwischenspeicher duerfen sie
  // dann behalten. Ohne Marke wie frueher mit der Uhrzeit.
  function adresseMit(name, marke) { return name + "?" + (marke ? "m=" + marke : Date.now()); }
  // Auch fuer die Saisondateien ("archiv/2025-26.json", Fassung 316)
  function markeAus(lauf, name) { return (lauf && lauf.marken && lauf.marken[name]) || null; }
  function holeKlartext(name, marke) {
    return fetch(adresseMit(name, marke)).then(function (r) { if (!r.ok) throw 0; return r.json(); });
  }
  function hole(name, marke) {
    ladeAnzeige(true);
    var lauf = istArchivDatei(name) ? holeArchiv(name, marke) : imTresor(name) ? holeTresor(name, marke)
      : name === "stand.json" ? holeDatei(name).then(function (r) { if (!r.ok) throw 0; return r.json(); }) : holeKlartext(name, marke);
    return lauf.then(function (d) { ladeAnzeige(false); return d; }, function (e) { ladeAnzeige(false); throw e; });
  }
  // ---- Geschuetzter Speicher (Version 1.73) -----------------------------
  // Einteilungen, Archiv, Protokoll und stand.json liegen bei Supabase in
  // der Ablage "daten" (ablage.py, schema.sql v97): ohne Anmeldung gibt es
  // sie nicht einmal verschluesselt. Der Service Worker sieht diese Abrufe
  // nicht, deshalb merkt sich die App jede Datei selbst - weiter nur
  // verschluesselt - fuer den Sofortstart und ohne Netz.
  // Reihenfolge: gemerkt mit gleicher Marke, Speicher, zuletzt gemerkt,
  // Server. Der Server bleibt, bis die Dateien dort verschwunden sind.
  var DATEN_CACHE = "esrw-daten";
  function datenCache() {
    if (!("caches" in window)) return Promise.resolve(null);
    return caches.open(DATEN_CACHE).catch(function () { return null; });
  }
  function gemerktAdresse(datei, marke) { return new URL("ablage/" + datei, location.href.split(/[?#]/)[0]).href + (marke ? "?m=" + marke : ""); }
  function gemerkteDatei(datei, marke) {
    return datenCache().then(function (c) {
      return c ? c.match(gemerktAdresse(datei, marke), marke ? {} : { ignoreSearch: true }) : null;
    }).then(function (r) { return r || null; }).catch(function () { return null; });
  }
  function dateiMerken(datei, marke, antwort) {
    return datenCache().then(function (c) {
      if (!c) return null;
      return c.delete(gemerktAdresse(datei), { ignoreSearch: true })
        .then(function () { return c.put(gemerktAdresse(datei, marke), antwort); });
    }).catch(function () {});
  }
  function ausAblage(datei, marke) {
    return holeCfg().then(function (cfg) {
      if (!cfg || cfg.mock || !cfg.url || !cfg.anon_key) return null;
      return zugangKopf(cfg).then(function (kopf) {
        if (!kopf) return null;
        return fetch(cfg.url.replace(/\/+$/, "") + "/storage/v1/object/authenticated/daten/" + datei + "?" + (marke ? "m=" + marke : Date.now()),
          { headers: kopf, cache: "no-store" })
          // Den Service Worker fragt hier niemand: "Offline" meldet die App selbst
          .then(function (r) { netzStand(true); return r; }, function (e) { netzStand(false); throw e; });
      });
    }).then(function (r) {
      if (!r || !r.ok) return null;
      return dateiMerken(datei, marke, r.clone()).then(function () { return r; });
    }).catch(function () { return null; });
  }
  function holeDatei(datei, marke) {
    return (marke ? gemerkteDatei(datei, marke) : Promise.resolve(null)).then(function (r) {
      return r || ausAblage(datei, marke);
    }).then(function (r) {
      return r || gemerkteDatei(datei);
    }).then(function (r) {
      return r || fetch(adresseMit(datei, marke));
    });
  }
  // Erst den Tresor versuchen, dann - falls die Umstellung noch nicht gelaufen
  // ist - die alte Klartextdatei.
  function holeTresor(name, marke) {
    return tresorAufschliessen().then(function (k) {
      if (!k) return holeKlartext(name, marke).catch(function () {
        // Kein Schluessel und kein Klartext: das Konto ist noch nicht
        // freigeschaltet - das soll die App auch so sagen.
        throw new Error(sitzungVorhanden()
          ? "Dein Konto ist noch nicht freigeschaltet. Das macht der Betreiber von Hand."
          : "Bitte anmelden.");
      });
      startStufe(3);
      return holeDatei(name + ".bin", marke).then(function (r) {
        if (!r.ok) return holeKlartext(name, marke);
        return r.arrayBuffer()
          .then(function (buf) { startStufe(4); return tresorOeffnen(buf); })
          .then(function (t) { return JSON.parse(t); })
          .catch(function (e) {
            // Kann der Browser nicht entpacken, hilft ein neuer Schluessel nicht
            if (e && e.altBrowser) throw e;
            // Schluessel gewechselt? Einmal frisch holen, dann aufgeben.
            schreiben("tresor", null); tresorKey = null; tresorHmac = null; tresorMarken = {};
            return tresorAufschliessen(true).then(function (k2) {
              if (!k2) throw new Error("Die Daten sind verschlüsselt. Bitte die Freischaltung abwarten.");
              return holeDatei(name + ".bin").then(function (r2) { return r2.arrayBuffer(); })
                .then(tresorOeffnen).then(function (t) { return JSON.parse(t); });
            });
          });
      });
    });
  }
  // ---- Archiv aller Kollegen: eigener Schluessel (Fassung 322) ----------
  // archiv.json und die Saisondateien tragen die Spiele ALLER Kollegen.
  // Liegt der Archivschluessel in Supabase (tresor_archiv, v64), bekommt
  // ihn nur, wer alle Spiele sehen darf. Alle anderen lesen ihre eigenen
  // Spiele aus spiele_archiv - dort gibt die Regel (v63) nur die eigenen
  // heraus. Solange der Betreiber den Schluessel nicht eingerichtet hat,
  // liegen die Dateien mit dem gewohnten Schluessel, und alles bleibt, wie
  // es war.
  var archivKey = null, archivKeyLauf = null;
  function istArchivDatei(name) { return name === "archiv.json" || String(name).indexOf("archiv/") === 0; }
  function archivSchluesselHolen() {
    if (archivKey) return Promise.resolve(archivKey);
    if (archivKeyLauf) return archivKeyLauf;
    archivKeyLauf = (sitzungVorhanden() ? ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.tresorArchivSchluessel ? window.Mitglieder.tresorArchivSchluessel() : null; })
      : Promise.resolve(null))
      .then(function (b64) {
        if (!b64) return null;
        var roh = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); });
        return crypto.subtle.importKey("raw", roh, { name: "AES-GCM" }, false, ["decrypt"])
          .then(function (k) { archivKey = k; return k; });
      }).catch(function () { return null; });
    return archivKeyLauf;
  }
  function holeArchiv(name, marke) {
    return Promise.all([tresorAufschliessen(), archivSchluesselHolen()]).then(function (ks) {
      var versuche = [ks[1], ks[0]].filter(Boolean);
      if (!versuche.length) return holeKlartext(name, marke);
      return holeDatei(name + ".bin", marke).then(function (r) {
        if (!r.ok) return holeKlartext(name, marke);
        return r.arrayBuffer().then(function (buf) {
          function naechster(i) {
            if (i >= versuche.length) return Promise.reject(new Error("Archiv nicht lesbar"));
            return tresorOeffnen(buf, versuche[i]).catch(function (e) { if (e && e.altBrowser) throw e; return naechster(i + 1); });
          }
          return naechster(0).then(function (t) { return JSON.parse(t); });
        });
      });
    }).catch(function (e) {
      if (e && e.altBrowser) throw e;
      // Ohne passenden Schluessel: die eigenen Spiele aus der Datenbank,
      // in der Form von archiv.json - so laufen alle Leser unveraendert.
      if (name === "archiv.json") return archivAusDbDatei();
      throw e;
    });
  }
  function archivAusDbDatei() {
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.archivAusDb ? window.Mitglieder.archivAusDb(false) : null; })
      .then(function (zeilen) {
        var slug = profil && profil.slug, liste = [], saisons = {};
        (zeilen || []).forEach(function (z) {
          var ich = (z.besetzung || []).filter(function (b) { return b.slug === slug; })[0];
          if (!ich) return;
          if (z.saison) saisons[z.saison] = 1;
          liste.push({ id: z.kennung, saison: z.saison, beginn: z.beginn, liga: z.liga || "", paarung: z.paarung || "",
                       halle: z.halle || "", rolle: ich.rolle, system: z.system });
        });
        liste.sort(function (a, b) { return a.beginn < b.beginn ? 1 : -1; });
        var pers = {}; if (slug) pers[slug] = liste;
        return { saison: daten && daten.saison, saisons: Object.keys(saisons).sort().reverse(), personen: pers, dateien: {}, ausDb: true };
      }).catch(function () { return { personen: {}, saisons: [], dateien: {}, ausDb: true }; });
  }

  // ---- Statistik je Person aus der Datenbank (Fassung 322) -------------
  // daten.json traegt sie nicht mehr, sobald der Workflow sie in
  // statistik_person schreiben konnte. Gemischt wird sie dort ein, wo sie
  // immer stand (p.statistik) - so bleibt jeder Leser, wie er ist.
  var statistikDb = null;
  function statistikEinmischen() {
    if (!daten || !statistikDb) return;
    (daten.personen || []).forEach(function (p) { var st = statistikDb[p.slug]; if (st) p.statistik = st; });
  }
  function statistikHolen() {
    if (!sitzungVorhanden()) return Promise.resolve(false);
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.statistikLaden ? window.Mitglieder.statistikLaden() : null; })
      .then(function (m) {
        if (!m || !Object.keys(m).length) return false;
        statistikDb = m; statistikEinmischen();
        // Die Startseite steht beim Start schon, bevor die Statistik da
        // ist - die Meilenstein-Karte kaeme sonst erst beim naechsten Mal.
        var nt = el("nachtrag"), ich = profil && personMit(profil.slug);
        if (nt && ich && funktion("statistik") && !nt.querySelector(".meilenstein")) {
          var mk = meilensteinKarte(ich); if (mk) nt.insertBefore(mk, nt.firstChild);
        }
        return true;
      })
      .catch(function () { return false; });
  }

  // ================================================================
  // Tresor: die Daten in docs/ sind verschluesselt
  // ================================================================
  // daten.json, archiv.json, protokoll.json und die Saison-Dateien liegen
  // als .bin auf dem Server - AES-256-GCM. Den Schluessel gibt Supabase nur
  // freigeschalteten Mitgliedern heraus (Tabelle "tresor"). Damit nuetzt die
  // Adresse einer Datei allein niemandem etwas.
  var tresorKey = null, tresorHmac = null, tresorMarken = {}, tresorLauf = null;
  var TRESOR_DATEIEN = { "daten.json": 1, "archiv.json": 1, "protokoll.json": 1 };
  function imTresor(name) { return !!TRESOR_DATEIEN[name] || String(name).indexOf("archiv/") === 0; }

  function schluesselSetzen(b64) {
    var roh = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); });
    return Promise.all([
      crypto.subtle.importKey("raw", roh, { name: "AES-GCM" }, false, ["decrypt"]),
      crypto.subtle.importKey("raw", roh, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
    ]).then(function (k) { tresorKey = k[0]; tresorHmac = k[1]; return tresorKey; });
  }
  function tresorAufschliessen(nochmal) {
    if (tresorKey && !nochmal) return Promise.resolve(tresorKey);
    if (tresorLauf && !nochmal) return tresorLauf;
    var gemerkt = nochmal ? null : lesen("tresor");
    tresorLauf = (gemerkt ? Promise.resolve(gemerkt) : holeSchluessel())
      .then(function (b64) {
        if (!b64) { tresorLauf = null; return null; }
        schreiben("tresor", b64);
        return schluesselSetzen(b64);
      })
      .catch(function () { tresorLauf = null; return null; });
    return tresorLauf;
  }
  // Der Schluessel kommt ueber den angemeldeten Zugang - der anonyme
  // Schluessel darf die Tabelle nicht lesen.
  function holeSchluessel() {
    if (!sitzungVorhanden()) return Promise.resolve(null);
    startStufe(1);
    return ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
      .then(function (st) {
        startStufe(2);
        return st && st.session && window.Mitglieder.tresorSchluessel ? window.Mitglieder.tresorSchluessel() : null;
      })
      .catch(function () { return null; });
  }
  // ESRW2 ist vor dem Verschluesseln gepackt (tresor.py): Geheimtext laesst
  // sich nicht komprimieren, daten.json.bin kam mit 792 kB an.
  function tresorOeffnen(buf, schl) {
    var b = new Uint8Array(buf);
    var kopf = String.fromCharCode(b[0], b[1], b[2], b[3], b[4]);
    if (b.length < 18 || (kopf !== "ESRW1" && kopf !== "ESRW2")) return Promise.reject(new Error("keine Tresordatei"));
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(5, 17) }, schl || tresorKey, b.slice(17))
      .then(function (p) { return kopf === "ESRW2" ? entpacken(p) : new TextDecoder().decode(p); });
  }
  function entpacken(p) {
    if (typeof DecompressionStream === "function") {
      return new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }
    return Promise.resolve().then(function () { return new TextDecoder().decode(gunzip(new Uint8Array(p))); })
      .catch(function () {
        var e = new Error("Dieser Browser kann die Daten nicht entpacken. Bitte das Handy aktualisieren.");
        e.altBrowser = true; throw e;
      });
  }
  // Fuer Browser ohne DecompressionStream (iOS vor 16.4): Inflate nach
  // RFC 1951, Zeile fuer Zeile wie puff.c. Langsamer als der Browser,
  // aber es laeuft nur dort, wo der es nicht selbst kann.
  function gunzip(b) {
    if (b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) throw new Error("kein gzip");
    var flg = b[3], p = 10;
    if (flg & 4) p += 2 + (b[p] | (b[p + 1] << 8));
    if (flg & 8) while (b[p++]) { /* Dateiname */ }
    if (flg & 16) while (b[p++]) { /* Kommentar */ }
    if (flg & 2) p += 2;
    return inflate(b.subarray(p));
  }
  var INF_LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var INF_LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var INF_DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var INF_DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var INF_REIHE = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function inflate(q) {
    var aus = new Uint8Array(Math.max(q.length * 6, 1024)), n = 0, pos = 0, bit = 0, puffer = 0;
    function bits(k) {
      while (bit < k) { if (pos >= q.length) throw new Error("zu kurz"); puffer |= q[pos++] << bit; bit += 8; }
      var v = puffer & ((1 << k) - 1); puffer >>>= k; bit -= k; return v;
    }
    function platz(k) {
      if (n + k <= aus.length) return;
      var neu = new Uint8Array(Math.max(aus.length * 2, n + k)); neu.set(aus); aus = neu;
    }
    function baum(laengen, anzahl) {
      var zahl = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(anzahl), i;
      for (i = 0; i < anzahl; i++) zahl[laengen[i]]++;
      zahl[0] = 0;
      for (i = 1; i < 16; i++) off[i] = off[i - 1] + zahl[i - 1];
      for (i = 0; i < anzahl; i++) if (laengen[i]) sym[off[laengen[i]]++] = i;
      return { zahl: zahl, sym: sym };
    }
    function lies(t) {
      var code = 0, erst = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1);
        var c = t.zahl[len];
        if (code - c < erst) return t.sym[index + (code - erst)];
        index += c; erst += c; erst <<= 1; code <<= 1;
      }
      throw new Error("kaputter Code");
    }
    function bloecke(lt, dt) {
      for (;;) {
        var sy = lies(lt);
        if (sy < 256) { platz(1); aus[n++] = sy; continue; }
        if (sy === 256) return;
        sy -= 257;
        if (sy >= 29) throw new Error("kaputte Laenge");
        var len = INF_LBASE[sy] + bits(INF_LEXT[sy]);
        var d = lies(dt);
        if (d >= 30) throw new Error("kaputter Abstand");
        var ab = INF_DBASE[d] + bits(INF_DEXT[d]);
        if (ab > n) throw new Error("Abstand zu gross");
        platz(len);
        for (var j = 0; j < len; j++) { aus[n] = aus[n - ab]; n++; }
      }
    }
    var fest = null;
    function festeBaeume() {
      if (fest) return fest;
      var l = new Uint8Array(288), dl = new Uint8Array(30), i;
      for (i = 0; i < 144; i++) l[i] = 8;
      for (; i < 256; i++) l[i] = 9;
      for (; i < 280; i++) l[i] = 7;
      for (; i < 288; i++) l[i] = 8;
      for (i = 0; i < 30; i++) dl[i] = 5;
      fest = [baum(l, 288), baum(dl, 30)];
      return fest;
    }
    function dynamisch() {
      var nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, i;
      var cl = new Uint8Array(19);
      for (i = 0; i < nc; i++) cl[INF_REIHE[i]] = bits(3);
      var ct = baum(cl, 19), l = new Uint8Array(nl + nd);
      for (i = 0; i < nl + nd;) {
        var sy = lies(ct);
        if (sy < 16) { l[i++] = sy; continue; }
        var wert = 0, k;
        if (sy === 16) { if (!i) throw new Error("Wiederholung ohne Vorgaenger"); wert = l[i - 1]; k = 3 + bits(2); }
        else if (sy === 17) k = 3 + bits(3);
        else k = 11 + bits(7);
        if (i + k > nl + nd) throw new Error("zu viele Laengen");
        while (k--) l[i++] = wert;
      }
      return [baum(l.subarray(0, nl), nl), baum(l.subarray(nl), nd)];
    }
    var letzter;
    do {
      letzter = bits(1);
      var typ = bits(2);
      if (typ === 0) {
        puffer = 0; bit = 0;
        var roh = q[pos] | (q[pos + 1] << 8); pos += 4;
        if (pos + roh > q.length) throw new Error("zu kurz");
        platz(roh); aus.set(q.subarray(pos, pos + roh), n); n += roh; pos += roh;
      } else if (typ === 1) { var f = festeBaeume(); bloecke(f[0], f[1]); }
      else if (typ === 2) { var dy = dynamisch(); bloecke(dy[0], dy[1]); }
      else throw new Error("kaputter Block");
    } while (!letzter);
    return aus.subarray(0, n);
  }
  // Name der Kalenderdatei: derselbe HMAC wie kalender_datei() in esrw_ical.py
  function feedMarke(zweck) {
    if (tresorMarken[zweck]) return Promise.resolve(tresorMarken[zweck]);
    if (!tresorHmac) return Promise.resolve(null);
    return crypto.subtle.sign("HMAC", tresorHmac, new TextEncoder().encode("kalender:" + zweck))
      .then(function (sig) {
        var hex = Array.prototype.map.call(new Uint8Array(sig), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
        tresorMarken[zweck] = hex.slice(0, 32);
        return tresorMarken[zweck];
      });
  }
  function feedBereit(slug) {
    return Promise.all([tresorAufschliessen(), holeCfg().catch(function () { return null; })]).then(function (r) {
      var c = r[1];
      if (c && c.url && !c.mock) kalenderOrt = c.url.replace(/^https?:\/\//, "").replace(/\/+$/, "") + "/storage/v1/object/public/kalender/";
      return feedMarke(slug);
    });
  }

  var letzterLauf = null;
  function standAnzeigen(d, lauf) {
    letzterLauf = lauf;
    // Fuer den Sofortstart: welcher Stand zu den gemerkten Daten gehoert
    if (lauf) schreiben("stand-zuletzt", JSON.stringify(lauf));
    if (lauf && lauf.stand) letzterStand = new Date(lauf.stand).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    if (fassungWartet) { fassungWartetZeigen(); return; }
    var s = el("stand"); s.className = "stand"; s.innerHTML = "";
    var zahlen = d.spiele_gesamt + " Spiele · " + d.personen.length + " SR";
    if (lauf && lauf.stand) {
      var stand = new Date(lauf.stand), alter = (Date.now() - stand.getTime()) / 3600000, min = Math.round(alter * 60);
      var relativ = min < 1 ? "gerade eben" : min < 60 ? "vor " + min + " Min." : alter < 24 ? "vor " + Math.round(alter) + " Std." : stand.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      // "Stand" hat auf 375 px keinen Platz mehr - die Zeile war sonst
      // immer abgeschnitten. Der ganze Text steht im title.
      var wort = document.createElement("span"); wort.className = "stand-wort"; wort.textContent = "Stand ";
      s.appendChild(wort);
      s.appendChild(document.createTextNode(relativ));
      var mehr = document.createElement("span"); mehr.className = "stand-mehr"; mehr.textContent = " · " + zahlen; s.appendChild(mehr);
      s.title = "Letzter Lauf: " + stand.toLocaleString("de-DE") + " · " + zahlen;
      if (alter > 6) { s.className = "stand alt"; var w = document.createElement("span"); w.className = "stand-mehr"; w.textContent = ", lange nicht aktualisiert"; s.appendChild(w); }
    } else s.textContent = zahlen;
    // Der Stand kann aus dem Gemerkten stammen - dann gilt weiter "Offline"
    if (!netzDa()) netzAnzeigen();
  }
  // Ziehen zum Aktualisieren: nur ganz oben und nur in den Listen. Der
  // Griff bleibt passiv, damit das Rollen nicht ruckelt.
  function ziehenEinrichten() {
    var band = el("ziehen");
    if (!band || !("ontouchstart" in window)) return;
    var start = -1, weg = 0, laeuft = false;
    function erlaubt() {
      if (laeuft || window.scrollY > 4) return false;
      return ["detail", "plan", "auswahl", "archiv", "aenderungen"].some(function (id) {
        var k = el(id); return k && !k.classList.contains("versteckt");
      });
    }
    document.addEventListener("touchstart", function (e) {
      start = (e.touches.length === 1 && erlaubt()) ? e.touches[0].clientY : -1;
      weg = 0;
    }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      if (start < 0) return;
      var roh = e.touches[0].clientY - start;
      if (roh <= 0) { weg = 0; band.style.transform = ""; band.classList.remove("da", "bereit"); return; }
      weg = Math.min(roh * 0.5, 90);
      band.classList.add("da");
      band.classList.toggle("bereit", weg >= 55);
      band.style.transform = "translateY(" + weg + "px)";
      band.textContent = weg >= 55 ? "Loslassen, dann wird geladen" : "Zum Aktualisieren ziehen";
    }, { passive: true });
    document.addEventListener("touchend", function () {
      if (start < 0) return;
      var los = weg >= 55;
      start = -1; weg = 0;
      band.style.transform = "";
      if (!los) { band.classList.remove("da", "bereit"); return; }
      laeuft = true;
      band.classList.remove("bereit");
      band.style.transform = "translateY(0)";
      band.textContent = "Wird geladen \u2026";
      neuLaden().then(function () {
        laeuft = false;
        band.style.transform = "";
        band.classList.remove("da", "bereit");
        band.textContent = "Zum Aktualisieren ziehen";
        toast("Aktualisiert", "gut");
      });
    }, { passive: true });
  }
  ziehenEinrichten();

  // Erst die winzige stand.json, dann nur, was sich geaendert hat.
  // Gemessen bis Fassung 310: jede Rueckkehr in die App (WhatsApp, Karte,
  // zurueck) holte daten.json und protokoll.json neu - zusammen ueber
  // ein Megabyte - und zeichnete die offene Seite komplett neu.
  var datenMarke = null, letzteFrage = 0;
  function neuLaden() {
    letzteFrage = Date.now();
    return hole("stand.json").catch(function () { return null; }).then(function (lauf) {
      var m = markeAus(lauf, "daten.json");
      if (m && m === datenMarke && daten) {
        if (lauf) standAnzeigen(daten, lauf);
        betreiberLaden(false).then(function () { korrekturenLaden(false); });
        funktionenLaden();
        return null;
      }
      return hole("daten.json", m).then(function (d) { return [d, lauf]; });
    })
      .then(function (b) {
        if (!b) return;
        protokollDaten = null; datenMarke = markeAus(b[1], "daten.json");
        daten = b[0]; statistikEinmischen(); statistikHolen();
        standAnzeigen(daten, b[1]); betreiberAnwenden(); korrekturenAnwenden(); betreiberLaden(false).then(function () { korrekturenLaden(false); });
        funktionenLaden();
        // Nur die gerade sichtbare Ansicht neu zeichnen - nie die Seite wechseln
        var sichtbar = function (id) { return !el(id).classList.contains("versteckt"); };
        ruhigNeu(function () {
          if (aktuell && sichtbar("detail")) { var frisch = personMit(aktuell.slug); if (frisch) zeigePerson(frisch, true); }
          else if (aktuell && sichtbar("statseite")) zeigeStatSeite(aktuell.slug);
          else if (sichtbar("plan")) zeigePlan();
        });
      }).catch(function () {});
  }

  // ----------------------------------------------------------------
  // Ohne Anmeldung passiert hier gar nichts: keine Daten, keine Seiten.
  // Die Einteilungen liegen verschluesselt auf dem Server, und der
  // Schluessel kommt erst nach der Anmeldung aus Supabase.
  // ----------------------------------------------------------------
  function anmeldeschirm(grund) {
    // Auch hier die Leiste setzen - ohne Konto fuehrt der vierte Platz
    // zur Anmeldung, der dritte bleibt leer.
    tabsAnwenden();
    document.documentElement.classList.add("abgemeldet");
    aktuell = null; daten = null;
    ansicht("mitglieder");
    if (grund) toast(grund, "warn");
    ladeMitglieder().then(function (M) { M.oeffnen(el("mitglieder"), mitgliederKontext(), null); })
      .catch(function (e) { el("mitglieder").textContent = "Anmeldung konnte nicht geladen werden: " + e.message; });
    el("stand").textContent = "nur für Mitglieder";
  }
  // Sofortstart: der zuletzt geladene Stand liegt (verschluesselt) im
  // Zwischenspeicher des Service Workers. Mit ihm steht die App da,
  // bevor das Netz geantwortet hat - in der Halle mit einem Strich
  // Empfang waren das bis hierhin mehrere Sekunden Ladebalken.
  // Danach fragt neuLaden() die winzige stand.json und zieht nur nach,
  // wenn sich die Marke geaendert hat. Hoechstens 1,2 s warten, dann
  // geht es den gewohnten Weg.
  function zwischenstand() {
    if (!("caches" in window)) return Promise.resolve(null);
    var marke = null;
    var lauf = Promise.all([tresorAufschliessen(), caches.keys()]).then(function (r) {
      var k = r[0], name = k ? "daten.json.bin" : "daten.json";
      // Nur der neueste Speicher des Service Workers: caches.match()
      // durchsucht alle, und ein alter, noch nicht geloeschter haelt
      // einen alten Stand. Bis 1.70 passte das Muster nur auf "v375":
      // seit es 1.01 heisst, gab es keinen Sofortstart mehr.
      var neuster = r[1].filter(function (n) { return /^einteilungen-v\d+(\.\d+)?$/.test(n); })
        .sort(function (a, b) { return parseFloat(b.slice(14)) - parseFloat(a.slice(14)); })[0];
      return (k ? gemerkteDatei(name) : Promise.resolve(null))
        .then(function (da) {
          if (da || !neuster) return da;
          return caches.open(neuster).then(function (c) { return c.match(new URL(name, location.href).href, { ignoreSearch: true }); });
        })
        .then(function (antwort) {
          if (!antwort) return null;
          return antwort.arrayBuffer().then(function (buf) {
            // Die Marke aus den Bytes selbst, wie tresor.datei_marke():
            // so gilt der gespeicherte Stand nie als neuer, als er ist.
            return crypto.subtle.digest("SHA-256", buf).then(function (h) {
              marke = Array.prototype.map.call(new Uint8Array(h), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("").slice(0, 12);
              return k ? tresorOeffnen(buf) : new TextDecoder().decode(buf);
            });
          }).then(function (t) { return JSON.parse(t); });
        });
    }).then(function (d) {
      if (!d || !d.spiele || !d.personen) return null;
      var st = null; try { st = JSON.parse(lesen("stand-zuletzt") || "null"); } catch (e) {}
      st = Object.assign({}, st || {}, { marken: Object.assign({}, (st && st.marken) || {}, { "daten.json": marke }) });
      return [d, st];
    }).catch(function () { return null; });
    return Promise.race([lauf, new Promise(function (ok) { setTimeout(function () { ok(null); }, 1200); })]);
  }
  var sofortGestartet = false;
  function startLaden() {
    document.documentElement.classList.remove("abgemeldet");
    // Nicht erst nach daten.json: sonst gilt keine Korrektur, wenn die
    // Datei einmal nicht kommt - und am wenigsten dort, wo es weh tut
    // (Archiv und Abrechnung bauen ihre Liste aus eigenen Dateien).
    korrekturenLaden(false);
    return zwischenstand().then(function (z) {
      if (z) {
        sofortGestartet = true;
        datenStarten(z);
        return neuLaden();
      }
      return Promise.all([hole("daten.json"), hole("stand.json").catch(function () { return null; })])
        .then(datenStarten, startFehler);
    });
  }
  function startFehler(e) {
    anmeldeschirm((e && e.message) || "Daten konnten nicht geladen werden.");
    el("stand").className = "stand alt";
  }
  function datenStarten(b) {
      startStufe(5);
      daten = b[0]; profil = profilLesen(); statistikEinmischen();
      datenMarke = markeAus(b[1], "daten.json"); letzteFrage = Date.now();
      document.title = daten.titel || "ESRW App"; titelAnpassen(); setTimeout(titelAnpassen, 800); el("quelle").href = daten.quelle;
      standAnzeigen(daten, b[1]);
      el("fuss").textContent = "Termine beginnen " + daten.vorlauf_minuten + " Minuten vor dem Bully, damit du rechtzeitig an der Halle bist.";
      einstellungenLaden();
      // Der gemerkte Name aus dem Konto gilt, sobald die Einteilungen offen
      // sind - vor dem Routen, sonst zeigt die App kurz die Namensliste.
      kontoNamenAnwenden();
      // Fassung 342: nach dem Namen - "nur meine Spiele" haengt am Profil,
      // und auf einem neuen Geraet setzt es erst kontoNamenAnwenden().
      filterLaden();
      avatarKopf(); zeigeListe("");
      // Erst die Funktions-Schalter (Cache sofort, Server kurz danach), dann routen - sonst
      // landet ein Direktlink auf "Tausch" beim ersten Besuch faelschlich auf "abgeschaltet"
      var geroutet = false, routen = function () { if (geroutet) return; geroutet = true; ausHash(); stelleZurueck(); tourWennNeu(); };
      funktionenLaden().then(routen); setTimeout(routen, 1500);
      betreiberLaden(true).then(function () { korrekturenLaden(true); }); zeigeInstallHinweis(); zeigeNeu(); filterHoehe(); netzAnzeigen(); adminKnopfZeigen(); testBalken(); glockeHolen();
      setTimeout(zaehlerHolen, 1500);
      setTimeout(bilderLaden, 1200); setTimeout(vitrineLaden, 1500);
      // Gehoert das Konto einem Obmann, fragt die App nicht nach einem Namen
      if (sitzungVorhanden()) ladeMitglieder().then(function (M) { return M.bereit(mitgliederKontext()); })
        .then(function (st) { return st.eingerichtet && st.session && window.Mitglieder.kontoKurz ? window.Mitglieder.kontoKurz() : null; })
        .then(function (k) {
          if (!k) return;
          // Freischaltung entzogen: der Server gibt nichts mehr heraus, der
          // letzte Stand laege aber noch hier. Danach sagt der Start Bescheid.
          var weg = null; try { weg = sessionStorage.getItem("entzogen"); } catch (x) {}
          if (k.freigeschaltet === false && !weg) {
            try { sessionStorage.setItem("entzogen", "1"); } catch (x) {}
            return window.Mitglieder.geraetLeeren(false).then(function () { location.reload(); });
          }
          if (k.slug) kontoNamenMerken(k.slug);
          // Die Einstellungen des Kontos gelten auch, wenn man den
          // Mitgliederbereich nie oeffnet - frueher kamen sie erst dort an.
          if (k.einstellungen) einstellungenAnwenden(k.einstellungen);
          else kontoEinstellungenDa = true;
          if (!k.obmann) return;
          kontoObmann = true;
          if (profil && profil.slug) return;
          obmannHinweis();
          if (!el("auswahl").classList.contains("versteckt")) location.hash = "plan";
        }).catch(function () {});
  }
  if (sitzungVorhanden()) startLaden(); else anmeldeschirm();
  // An- und Abmelden: einmal sauber neu aufbauen, statt halbe Zustaende zu flicken
  // Nur ein echter Wechsel (an -> aus oder aus -> an) baut die App neu auf.
  // Beim Start meldet der Mitgliederbereich die wiederhergestellte Sitzung -
  // das ist kein Wechsel, sonst laedt die Seite sich endlos selbst neu.
  var angemeldetStand = sitzungVorhanden();
  document.addEventListener("mg-sitzung", function (e) {
    var an = !!(e.detail && e.detail.angemeldet);
    if (an === angemeldetStand) return;
    angemeldetStand = an;
    if (!an) {
      try { localStorage.removeItem("tresor"); } catch (x) {}
      schreiben("konto-slug", null);
      // Ein Anmeldeschluessel, zu dem es keine Sitzung (mehr) gibt, muss
      // vor dem Neuladen weg: sitzungVorhanden() sieht nur den Schluessel,
      // haelt die App beim naechsten Start wieder fuer angemeldet, die
      // Anmeldung meldet "aus" - und die Seite lud sich endlos neu
      // (gefunden im Pane mit einer liegengebliebenen mock_session).
      try {
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (/^sb-.*-auth-token$/.test(k) || k === "mock_session") localStorage.removeItem(k);
        }
      } catch (x) {}
    }
    // Notbremse: hoechstens zweimal in zehn Sekunden neu laden.
    var neu = [];
    try { neu = JSON.parse(sessionStorage.getItem("sitzung-neu") || "[]").filter(function (t) { return Date.now() - t < 10000; }); } catch (x) {}
    if (neu.length >= 2) return;
    neu.push(Date.now());
    try { sessionStorage.setItem("sitzung-neu", JSON.stringify(neu)); } catch (x) {}
    location.reload();
  });

  // Wischen zwischen den Reitern unten, wie in einer App. Nur auf den
  // Hauptseiten, nur bei klar waagrechter, zuegiger Bewegung, nicht vom
  // Bildschirmrand (dort liegt die Zurueck-Geste des Systems) und nie in
  // Bereichen, die selbst waagrecht wischen: Karten der Abrechnung
  // (data-eigenes-wischen), Wochenstreifen, Tabellen, Karte, Eingaben.
  (function () {
    if (!("ontouchstart" in window)) return;
    var x0 = null, y0 = 0, t0 = 0;
    function eigeneBewegung(n) {
      for (; n && n !== document.body; n = n.parentElement) {
        if (n.hasAttribute && n.hasAttribute("data-eigenes-wischen")) return true;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || (n.classList && n.classList.contains("leaflet-container"))) return true;
        if (n.scrollWidth > n.clientWidth + 4) {
          var ox = getComputedStyle(n).overflowX;
          if (ox === "auto" || ox === "scroll") return true;
        }
      }
      return false;
    }
    document.addEventListener("touchstart", function (e) {
      x0 = null;
      if (e.touches.length !== 1 || document.documentElement.classList.contains("spieltag")) return;
      if (!el("spiel").classList.contains("versteckt") || !el("tour").classList.contains("versteckt") || berichtOffen()) return;
      var x = e.touches[0].clientX;
      if (x < 24 || x > window.innerWidth - 24 || eigeneBewegung(e.target)) return;
      x0 = x; y0 = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Date.now() - t0 > 600 || Math.abs(dx) < 90 || Math.abs(dy) > 45) return;
      var reiter = [].filter.call(document.querySelectorAll("#tabs button"), function (b) { return !b.classList.contains("versteckt"); });
      var i = -1;
      reiter.forEach(function (b, k) { if (b.classList.contains("aktiv")) i = k; });
      if (i < 0) return;
      var ziel = reiter[i + (dx < 0 ? 1 : -1)];
      if (ziel) ziel.click();
    }, { passive: true });
    // Fassung 350: auf der Spielseite blaettert Wischen durch die eigenen
    // Spiele (dort ruht das Reiter-Wischen ohnehin)
    var sx = null, sy = 0, st = 0;
    document.addEventListener("touchstart", function (e) {
      sx = null;
      if (e.touches.length !== 1 || (el("spiel").classList.contains("versteckt") && !berichtOffen()) || !el("tour").classList.contains("versteckt")) return;
      var x = e.touches[0].clientX;
      if (x < 24 || x > window.innerWidth - 24 || eigeneBewegung(e.target)) return;
      sx = x; sy = e.touches[0].clientY; st = Date.now();
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (sx === null) return;
      var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      sx = null;
      if (Date.now() - st > 600 || Math.abs(dx) < 80 || Math.abs(dy) > 45) return;
      (berichtOffen() ? berichtBlaettern : spielBlaettern)(dx < 0 ? 1 : -1);
    }, { passive: true });
  })();
  document.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if ((el("spiel").classList.contains("versteckt") && !berichtOffen()) || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) return;
    (berichtOffen() ? berichtBlaettern : spielBlaettern)(e.key === "ArrowRight" ? 1 : -1);
  });

  // Fassung 355: zwei Formularhilfen fuer die ganze App, einmal hier statt
  // an jedem Feld - die Formulare entstehen an Dutzenden Stellen in beiden
  // Dateien, und ein neues Feld soll beides von selbst koennen.
  (function formularHilfen() {
    var TEXTARTIG = /^(|text|email|tel|url|number|password)$/;
    function textartig(e) {
      if (!e || e.disabled || e.readOnly) return false;
      if (e.tagName === "TEXTAREA") return true;
      return e.tagName === "INPUT" && TEXTARTIG.test((e.getAttribute("type") || "").toLowerCase());
    }
    // Reihenfolge innerhalb dessen, was zusammengehoert: das Formular, sonst
    // die Spielkarte, das Blatt, die Karte. Datum und Auswahllisten bleiben
    // aussen vor - iOS oeffnet sie per focus() nicht, die Taste taete nichts.
    function naechstes(e) {
      var g = e.form || e.closest(".mg-eintrag, .blatt, .mg-panel, .karte, .mg-form");
      if (!g) return null;
      var l = [].slice.call(g.querySelectorAll("input, textarea")).filter(function (f) {
        return textartig(f) && f.offsetParent !== null;
      });
      var i = l.indexOf(e);
      return i >= 0 ? l[i + 1] || null : null;
    }
    // "Weiter" auf der Handytastatur springt ins naechste Feld, "Fertig" am
    // letzten schliesst sie (im Formular schickt der Browser ab). Felder mit
    // eigenem Sinn fuer Enter (Suche, Adresse) setzen enterkeyhint selbst
    // oder verhindern den Standard - beides bleibt unangetastet.
    document.addEventListener("focusin", function (ev) {
      var e = ev.target;
      if (!textartig(e) || e.tagName === "TEXTAREA") return;
      if (e.hasAttribute("enterkeyhint") && !e.hasAttribute("data-weiter")) return;
      e.setAttribute("enterkeyhint", naechstes(e) ? "next" : "done");
      e.setAttribute("data-weiter", "");
    });
    document.addEventListener("keydown", function (ev) {
      var e = ev.target;
      if (ev.key !== "Enter" || ev.defaultPrevented || ev.isComposing || ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (!e || !e.hasAttribute || !e.hasAttribute("data-weiter") || !textartig(e) || e.tagName === "TEXTAREA") return;
      var n = naechstes(e);
      if (n) { ev.preventDefault(); n.focus(); return; }
      if (!e.form) { ev.preventDefault(); e.blur(); }
    });

    // Textfelder wachsen mit dem Text, bis 60 % der Fensterhoehe - darueber
    // scrollen sie wieder innen, sonst schoebe ein langer Bericht das Feld
    // unter die Tastatur.
    function passen(ta) {
      if (!ta || ta.tagName !== "TEXTAREA" || ta.offsetParent === null) return;
      var cs = getComputedStyle(ta);
      var rand = cs.boxSizing === "border-box"
        ? (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0)
        : -((parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0));
      // height:auto laesst die Seite kurz schrumpfen; ohne das Zurueckstellen
      // sprang sie beim Tippen am Seitenende nach oben.
      var y = window.scrollY;
      ta.style.height = "auto";
      var soll = ta.scrollHeight + rand, grenze = Math.round(window.innerHeight * 0.6);
      ta.style.height = Math.min(soll, grenze) + "px";
      ta.style.overflowY = soll > grenze ? "auto" : "hidden";
      ta.classList.add("waechst");
      if (window.scrollY !== y) window.scrollTo(0, y);
    }
    document.addEventListener("input", function (ev) { passen(ev.target); }, true);
    document.addEventListener("focusin", function (ev) { passen(ev.target); });
    document.addEventListener("toggle", function (ev) {
      if (ev.target && ev.target.open && ev.target.querySelectorAll) [].forEach.call(ev.target.querySelectorAll("textarea"), passen);
    }, true);
    // Neue Felder, auch die mit gespeichertem Text: die Notiz stand sonst
    // in vier Zeilen mit Rollbalken da, bis man hineintippte.
    var alle = document.getElementsByTagName("textarea");
    if (window.MutationObserver) new MutationObserver(function (liste) {
      if (!alle.length) return;
      liste.forEach(function (m) {
        [].forEach.call(m.addedNodes, function (k) {
          if (k.nodeType !== 1) return;
          if (k.tagName === "TEXTAREA") passen(k);
          else if (k.querySelector && k.querySelector("textarea")) [].forEach.call(k.querySelectorAll("textarea"), passen);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", function () { [].forEach.call(alle, function (ta) { if (ta.classList.contains("waechst")) passen(ta); }); });
  })();

  // Luke fuer die Tests - dieselbe wie window.Mitglieder.pruefstand in
  // mitglieder.js. Die Datei ist eine geschlossene IIFE; ohne das hier
  // laesst sich keine ihrer Rechenfunktionen pruefen, ausser von Hand
  // im Browser. Beim Spielschluessel hat das dreimal nicht gereicht.
  //
  // Hier steht nur, was ohne DOM auskommt. planGefiltert() und
  // Verwandte lesen die Filterfelder direkt - die gehoeren in den
  // Browser-Durchgang, nicht an eine Attrappe.
  // Fuer "Problem melden": die Seite, auf der man war, nicht "Mehr"
  var letzteSeite = /^#(mehr|mitglieder\/melden)?$/.test(location.hash) ? "#start" : location.hash;
  window.addEventListener("hashchange", function () {
    if (!/^#(mehr|mitglieder\/melden)?$/.test(location.hash)) letzteSeite = location.hash;
  });
  window.ESRW = {
    fassung: APP_VERSION,
    letzteSeite: function () { return letzteSeite; },
    ruckeln: ruckeln,
    pruefstand: { paarungTeile: paarungTeile, vornamen: vornamen, strafPasst: strafPasst,
      setze: function (o) {
        if (o.daten !== undefined) daten = o.daten;
        if (o.profil !== undefined) profil = o.profil;
        if (o.korrekturen !== undefined) korrekturen = o.korrekturen;
        if (o.rechner !== undefined) rechner = o.rechner;
      },
      zuordnungFuer: zuordnungFuer, vereinSchluessel: vereinSchluessel,
      mitteilungIkone: mitteilungIkone, mitteilungGruppe: mitteilungGruppe, mitteilungGruppeArt: mitteilungGruppeArt,
      aendRolle: aendRolle, aendOhneRolle: aendOhneRolle, aendName: aendName, aendFeldText: aendFeldText,
      aendUeberschrift: aendUeberschrift, aendAbstand: aendAbstand, aendZusammenfassung: aendZusammenfassung, abstandText: abstandText, nachbarIn: nachbarIn, rangFolge: rangFolge, rollenErklaerung: rollenErklaerung, rollenLegende: rollenLegende, kalTitelRolle: kalTitelRolle, kalBlatt: kalBlatt, kalAlarmMinuten: kalAlarmMinuten,
      istVerlegung: istVerlegung, letzteVerlegung: letzteVerlegung, gesehenStand: gesehenStand,
      kennungVon: kennungVon, spielNr: spielNr, istSpielNr: istSpielNr, istAusgeblendet: istAusgeblendet, istGeloescht: istGeloescht,
      istAbgesagt: istAbgesagt, doppelteAuflosen: doppelteAuflosen,
      ligaHeute: ligaHeute, ligaAlle: ligaAlle, ligaAngleichen: ligaAngleichen, ligaPaare: ligaPaare, vereinPaare: vereinPaare, vereinAngleichen: vereinAngleichen, ligaFrage: ligaFrage, tabellenAngleichen: tabellenAngleichen,
      ligaSeite: ligaSeite, ligaListe: ligaListe, strafProfil: strafProfil, tabelleVerband: tabelleVerband, strafStatistik: strafStatistik, rekorde: rekorde, gesamtplan: gesamtplan, gesamtplanFiltern: gesamtplanFiltern, restAusFeldern: restAusFeldern, drittelJeLiga: drittelJeLiga, saisonReihe: saisonReihe, saisonFilter: saisonFilter, saisonVergleich: saisonVergleich, zeitleisteText: zeitleisteText, strafArt: strafArt, altersKlasse: altersKlasse, altersSortiert: altersSortiert, siegerSeite: siegerSeite, zeitleiste: zeitleiste, spielMinute: spielMinute, profilLeerText: profilLeerText, berichtFehltText: berichtFehltText,
      strafRegel: strafRegel, ligaTabelle: ligaTabelle, vorgeschichte: vorgeschichte, meineZahlen: meineZahlen, betriebBefund: betriebBefund, strafSumme: strafSumme,
      endstandText: endstandText, berichtName: berichtName, berichtKurz: berichtKurz, drittelName: drittelName, strafName: strafName, strafSuche: strafSuche, startSaison: startSaison, torMarken: torMarken,
      versionPunkte: versionPunkte, istBeta: istBeta, FUNKTIONEN: FUNKTIONEN, hinweisAbgelaufen: hinweisAbgelaufen,
      ersatzPruefen: ersatzPruefen, ersatzFolge: ersatzFolge, ersatzKurz: ersatzKurz, ersatzInfo: ersatzInfo, ersatzKmText: ersatzKmText, abgabeVonMir: abgabeVonMir,
      ersatzTag: ersatzTag, ersatzSpielSatz: ersatzSpielSatz,
      ersatzAnfrageText: ersatzAnfrageText, ersatzMerken: ersatzMerken, ersatzStaende: ersatzStaende,
      ersatzSumme: ersatzSumme, ersatzStandText: ersatzStandText, VERSIONEN: VERSIONEN, FUNKTIONEN: FUNKTIONEN, BETA_PAKETE: BETA_PAKETE, funktionBraucht: funktionBraucht,
      archivMerge: archivMerge, archivKorrigieren: archivKorrigieren, saisonZeilen: saisonZeilen,
      gemeinsamArchiv: gemeinsamArchiv,
      archivSaisonAus: archivSaisonAus,
      zeitraum: zeitraum, tagTitel: tagTitel, ligaGruppe: ligaGruppe, saisonMotiv: saisonMotiv,
      planFilter: planFilter, aboAdresse: aboAdresse, tourBauen: tourBauen,
      istAndroid: istAndroid, appAblegen: appAblegen, kalenderName: kalenderName,
      suchHallen: suchHallen, suchVereine: suchVereine,
      suchSpiele: suchSpiele, suchSeiten: suchSeiten,
      rechnerErgebnis: rechnerErgebnis, restSekunden: restSekunden,
      restText: restText, rArt: rArt, R_ARTEN: R_ARTEN,
      ohneZeichen: ohneZeichen, ausgeschrieben: ausgeschrieben, suchtextVon: suchtextVon,
      datumKurz: datumKurz, uhr: uhr, farbeFuer: farbeFuer, spielAmTag: spielAmTag, abfahrtText: abfahrtText, mitPuffer: mitPuffer, pufferRechnen: pufferRechnen, pufferText: pufferText,
      kalenderZeiten: kalenderZeiten, icsEvent: icsEvent, seitText: seitText, bildUrl: bildUrl,
      spieltagErlaubt: spieltagErlaubt, spieltagOffen: spieltagOffen, startEinstellung: startEinstellung,
      aendZerlegen: aendZerlegen, aendArt: aendArt, tourAngebote: tourAngebote,
      titelDoppelt: titelDoppelt, einrichtungSichtbar: einrichtungSichtbar, ligaKurz: ligaKurz, pausenLage: pausenLage,
      laufendeSaison: laufendeSaison, saisonAuswahl: saisonAuswahl, saisonZahl: saisonZahl, vorsaisonBisHeute: vorsaisonBisHeute,
      saisonDetail: saisonDetail, saisonVonJahr: saisonVonJahr, frueherAus: frueherAus, abzeichenFuer: abzeichenFuer,
      naechstesEigenes: naechstesEigenes, saisonKennung: saisonKennung, regelnFuerSpiel: regelnFuerSpiel, wocheDaten: wocheDaten, grussText: grussText, gemeinsamGepfiffen: gemeinsamGepfiffen, autoText: autoText, kalenderwoche: kalenderwoche, mitText: mitText, gunzip: gunzip, markeAus: markeAus, adresseMit: adresseMit, schluesselSetzen: schluesselSetzen, feedMarke: feedMarke
    }
  };

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    var hatteController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      // Erster Worker ueberhaupt: nichts zu ersetzen.
      if (!hatteController) { hatteController = true; return; }
      var schon = false;
      try { schon = sessionStorage.getItem("sw-neu") === "1"; } catch (e) {}
      // Wer gerade tippt, verliert sonst die Eingabe.
      var a = document.activeElement;
      var tippt = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
      if (schon || tippt) {
        // Die Meldung lag ueber der Liste und verdeckte die naechste
        // Karte. Jetzt sagt es die Stand-Pille oben - antippen laedt neu.
        fassungWartetZeigen();
        return;
      }
      try { sessionStorage.setItem("sw-neu", "1"); } catch (e) {}
      location.reload();
    });
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
