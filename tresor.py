#!/usr/bin/env python3
"""Verschluesselt die Daten, die die App braucht.

Warum: docs/ liegt auf GitHub Pages, und wer die Adresse kennt, kann jede
Datei darin abrufen. Ein Riegel in der App aendert daran nichts. Also liegen
die Einteilungen dort nur noch als Geheimtext; den Schluessel bekommt die App
aus Supabase, und den gibt es nur fuer freigeschaltete Mitglieder.

Format einer Tresordatei (.bin):

    "ESRW2"  5 Bytes Kennung
    Nonce   12 Bytes Zufall
    Rest         AES-256-GCM (Geheimtext samt Pruefsumme) ueber den
                 gzip-gepackten Klartext

"ESRW1" ist dasselbe ohne gzip. Gelesen wird beides; geschrieben wird
nur noch ESRW2. Warum packen: Geheimtext ist Zufall und laesst sich
nicht mehr komprimieren - GitHub Pages lieferte daten.json.bin mit
792 kB aus, bei jedem Start der App. Gepackt vor dem Verschluesseln
sind es rund ein Zwanzigstel.

Der Schluessel sind 32 zufaellige Bytes, in base64 in der Umgebungsvariablen
DATEN_SCHLUESSEL (im Workflow: Repository -> Settings -> Secrets). Fehlt er,
schreibt das Skript wie frueher Klartext - dann ist nur nichts geschuetzt.

Einen Schluessel erzeugen:

    python tresor.py --neu

Selbsttest (verschluesseln, entschluesseln, vergleichen):

    python tresor.py --test
"""
import base64
import gzip
import hashlib
import hmac
import io
import json
import os
import sys

KENNUNG = b"ESRW2"
KENNUNG_ALT = b"ESRW1"
NONCE_LAENGE = 12


def schluessel(name="DATEN_SCHLUESSEL"):
    """Die 32 Bytes aus der Umgebung - oder None, wenn keiner gesetzt ist.

    name: seit Fassung 322 gibt es einen zweiten, ARCHIV_SCHLUESSEL. Mit ihm
    liegen archiv.json und die Saisondateien - die Spiele aller Kollegen -
    und den gibt Supabase nur heraus, wer alle Spiele sehen darf."""
    roh = (os.environ.get(name) or "").strip()
    if not roh:
        return None
    try:
        k = base64.b64decode(roh, validate=True)
    except Exception:
        raise SystemExit("%s ist kein base64 - bitte mit "
                         "'python tresor.py --neu' einen neuen erzeugen." % name)
    if len(k) != 32:
        raise SystemExit("%s muss 32 Bytes sein (base64), ist %d." % (name, len(k)))
    return k


def schluessel_sicherung():
    """Der Schluessel fuer die Sicherungen (Version 1.71) - und dahinter der
    alte, damit aeltere Dateien lesbar bleiben.

    Bis 1.70 lagen sie mit DATEN_SCHLUESSEL im oeffentlichen Repository. Den
    bekommt aber jedes freigeschaltete Mitglied auf sein Geraet, weil die App
    damit die Einteilungen liest: wer wollte, konnte damit die ganze
    Datenbank oeffnen. SICHERUNG_SCHLUESSEL steht nur als Secret bei GitHub,
    nie in der Datenbank. Fehlt er, bleibt es beim alten - eine Sicherung mit
    dem schwaecheren Schluessel ist besser als gar keine."""
    reihe = [k for k in (schluessel("SICHERUNG_SCHLUESSEL"), schluessel()) if k]
    return reihe or None


def verschluesseln(klartext, k):
    """bytes -> bytes. Braucht das Paket 'cryptography'.
    k darf eine Liste sein: geschrieben wird mit dem ersten."""
    if isinstance(k, list):
        k = k[0]
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    nonce = os.urandom(NONCE_LAENGE)
    # mtime=0: sonst steckt die Uhrzeit im gzip-Kopf, und derselbe Text
    # ergaebe jedes Mal andere Bytes
    gepackt = gzip.compress(klartext, compresslevel=9, mtime=0)
    return KENNUNG + nonce + AESGCM(k).encrypt(nonce, gepackt, None)


def entschluesseln(daten, k):
    if isinstance(k, list):
        for einer in k[:-1]:
            try:
                return entschluesseln(daten, einer)
            except Exception:
                pass
        k = k[-1]
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not (daten.startswith(KENNUNG) or daten.startswith(KENNUNG_ALT)):
        raise ValueError("keine Tresordatei")
    nonce = daten[len(KENNUNG):len(KENNUNG) + NONCE_LAENGE]
    roh = AESGCM(k).decrypt(nonce, daten[len(KENNUNG) + NONCE_LAENGE:], None)
    return gzip.decompress(roh) if daten.startswith(KENNUNG) else roh


def _ohne_schluessel(pfad):
    """Kein Schluessel, aber die verschluesselte Fassung liegt da.

    Weitermachen hiesse: json_lesen gibt den Standardwert zurueck, der Lauf
    haelt sich fuer einen ersten Lauf, json_schreiben legt alles im Klartext
    daneben und loescht die .bin - und der Workflow committet beides. Namen
    und Einteilungen stuenden offen im Repository. Ein lauter Abbruch ist
    hier das sichere Ende: ein fehlgeschlagener Lauf faellt auf, ein stiller
    Klartext nicht.
    """
    raise SystemExit(
        "DATEN_SCHLUESSEL fehlt, aber %s.bin liegt da. Ohne Schluessel wuerden "
        "die Daten im Klartext geschrieben und die verschluesselte Fassung "
        "geloescht - deshalb Abbruch. Secret setzen, oder die .bin wegnehmen, "
        "wenn wirklich im Klartext gearbeitet werden soll." % pfad)


def _steht_schon_da(pfad, roh, k):
    """Liegt genau dieser Inhalt schon verschluesselt da?

    AES-GCM bekommt jedes Mal einen frischen Nonce, gleicher Text ergibt
    also jedes Mal ein anderes Chiffrat. Ohne diesen Vergleich schreibt
    jeder Lauf alle Dateien neu, und der Workflow committet viermal die
    Stunde vier Binaerdateien, in denen sich nichts geaendert hat.
    """
    try:
        with open(pfad + ".bin", "rb") as f:
            alt = f.read()
        # Eine alte, ungepackte Fassung gilt als veraltet: sonst bliebe
        # jede Datei, deren Inhalt sich nie mehr aendert (die Saisons im
        # Archiv), fuer immer gross.
        if not alt.startswith(KENNUNG):
            return False
        return entschluesseln(alt, k) == roh
    except Exception:
        return False


def json_schreiben(pfad, inhalt, k, **json_args):
    """Schreibt <pfad>.bin verschluesselt - oder <pfad> im Klartext, wenn kein
    Schluessel da ist. Die jeweils andere Fassung wird geloescht, damit nie
    beides nebeneinander liegt."""
    if not k and os.path.exists(pfad + ".bin"):
        _ohne_schluessel(pfad)
    text = json.dumps(inhalt, ensure_ascii=False, **json_args)
    if k:
        roh = text.encode("utf-8")
        if not _steht_schon_da(pfad, roh, k):
            with open(pfad + ".bin", "wb") as f:
                f.write(verschluesseln(roh, k))
        if os.path.exists(pfad):
            os.remove(pfad)
    else:
        with io.open(pfad, "w", encoding="utf-8") as f:
            f.write(text)
        if os.path.exists(pfad + ".bin"):
            os.remove(pfad + ".bin")


def json_lesen(pfad, k, standard=None):
    """Liest <pfad>.bin (verschluesselt) oder <pfad> (Klartext)."""
    if not k and os.path.exists(pfad + ".bin"):
        _ohne_schluessel(pfad)
    if k and os.path.exists(pfad + ".bin"):
        with open(pfad + ".bin", "rb") as f:
            return json.loads(entschluesseln(f.read(), k).decode("utf-8"))
    if os.path.exists(pfad):
        with io.open(pfad, encoding="utf-8") as f:
            return json.load(f)
    return standard


def text_schreiben(pfad, text, k):
    """Wie json_schreiben, aber fuer fertigen Text (Kalenderdateien bleiben
    Klartext - ein Kalender kann nicht entschluesseln)."""
    if not k and os.path.exists(pfad + ".bin"):
        _ohne_schluessel(pfad)
    if k:
        roh = text.encode("utf-8")
        if not _steht_schon_da(pfad, roh, k):
            with open(pfad + ".bin", "wb") as f:
                f.write(verschluesseln(roh, k))
        if os.path.exists(pfad):
            os.remove(pfad)
    else:
        with io.open(pfad, "w", encoding="utf-8", newline="") as f:
            f.write(text)


def ist_alt(pfad):
    """Liegt <pfad>.bin noch im ungepackten Format ESRW1? Dateien, die nur
    bei Aenderungen geschrieben werden (protokoll.json), blieben sonst
    gross, bis sich zufaellig etwas tut."""
    try:
        with open(pfad + ".bin", "rb") as f:
            return f.read(len(KENNUNG_ALT)) == KENNUNG_ALT
    except OSError:
        return False


def datei_marke(pfad):
    """Kurzer Fingerabdruck der Datei, die die App laden wird - der .bin,
    sonst des Klartexts. Steht in stand.json; die App haengt ihn an die
    Adresse und muss nur noch laden, wenn er sich aendert. Ohne ihn hing
    an jeder Anfrage die Uhrzeit, und jede Rueckkehr in die App holte
    alles neu."""
    for p in (pfad + ".bin", pfad):
        if os.path.exists(p):
            with open(p, "rb") as f:
                return hashlib.sha256(f.read()).hexdigest()[:12]
    return None


def marke(k, zweck):
    """Unratbarer Name fuer eine Datei, die nicht verschluesselt werden kann -
    die Kalenderdateien. Gleiche Rechnung in der App (HMAC-SHA256, 32 Zeichen),
    damit sie die Adresse selbst ausrechnen kann."""
    return hmac.new(k, zweck.encode("utf-8"), hashlib.sha256).hexdigest()[:32]


# ----------------------------------------------------------------- Werkzeug

def _neu():
    print(base64.b64encode(os.urandom(32)).decode())
    print("\nDamit:", file=sys.stderr)
    print("  1. GitHub -> Settings -> Secrets and variables -> Actions ->", file=sys.stderr)
    print("     New repository secret, Name: DATEN_SCHLUESSEL", file=sys.stderr)
    print("  2. In Supabase (SQL-Editor):", file=sys.stderr)
    print("     insert into public.tresor (id, schluessel) values (1, '<derselbe Wert>')", file=sys.stderr)
    print("       on conflict (id) do update set schluessel = excluded.schluessel;", file=sys.stderr)
    print("  Der Wert gehoert an keine dritte Stelle - auch nicht ins Repository.", file=sys.stderr)


def _test():
    k = base64.b64decode(base64.b64encode(os.urandom(32)))
    for probe in [b"", b"kurz", json.dumps({"a": "äöü", "b": [1, 2, 3]}).encode("utf-8"),
                  os.urandom(200000)]:
        zurueck = entschluesseln(verschluesseln(probe, k), k)
        assert zurueck == probe, "Rueckweg stimmt nicht"
    gross = json.dumps([{"liga": "U17", "paarung": "A - B"}] * 2000).encode("utf-8")
    assert len(verschluesseln(gross, k)) < len(gross) / 10, "gepackt muss es kleiner werden"
    assert verschluesseln(b"x", k).startswith(b"ESRW2"), "geschrieben wird ESRW2"
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    n = os.urandom(NONCE_LAENGE)
    alt = KENNUNG_ALT + n + AESGCM(k).encrypt(n, b"alte Datei", None)
    assert entschluesseln(alt, k) == b"alte Datei", "ESRW1 bleibt lesbar"
    a = verschluesseln(b"gleich", k)
    b = verschluesseln(b"gleich", k)
    assert a != b, "gleicher Text darf nicht gleichen Geheimtext ergeben"
    kaputt = bytearray(verschluesseln(b"heikel", k))
    kaputt[-1] ^= 1
    try:
        entschluesseln(bytes(kaputt), k)
        raise AssertionError("verfaelschter Text haette auffallen muessen")
    except AssertionError:
        raise
    except Exception:
        pass
    assert len(marke(k, "feed:muster-max")) == 32
    assert marke(k, "feed:a") != marke(k, "feed:b")
    print("Tresor ok: Ver- und Entschluesseln, gzip, ESRW1 lesbar, Zufallsnonce, Pruefsumme, Marken.")


if __name__ == "__main__":
    if "--neu" in sys.argv:
        _neu()
    elif "--test" in sys.argv:
        _test()
    else:
        sys.exit(__doc__)
