#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ziehe_bedingungstexte_nach.py — Bedingungstexte aus der AHB-DOCX nachziehen.

Nachbearbeitungsskript (kein Generator-Neubau): Es tauscht in `_bedingungen.js`
AUSSCHLIESSLICH die Textwerte einzelner Bedingungen aus und laesst Aufbau,
Kopfkommentar und das Pruefllogik-Overlay unberuehrt.

### Anlass

Die Texte in `_bedingungen.js` stammen aus dem PDF-Klartext
(scripts/extract_bedingungen.py, spaltentreue Rekonstruktion). Der Abgleich der
Korrekturfassung UTILMD AHB Strom 2.2 vom 19.11.2026 (Protokoll Abschnitt 84)
hat gezeigt, dass davon 82 von 614 Texten abweichen — und zwar weit mehr wegen
Extraktionsfehlern als wegen der Fehlerkorrektur. Der schwerste Befund ist ein
systematischer **Versatz um eins**: Bei 40 Bedingungen steht der Text der
VORHERGEHENDEN Nummer ([3] traegt den Text von [2], [13] den von [12], [53] den
von [52] …). Die DOCX-Strecke ueber `nested_ahb_reader` hat diesen Fehler nicht.

### Warum nicht alle Abweichungen blind ersetzt werden

Weil auch die DOCX-Seite Fehler hat: Bei Bedingungen mit Pruefllogik-Overlay
standen dort Satzfragmente. Ersetzt wird deshalb nur, was sich BEWEISEN laesst:

  zeichen      Texte sind bis auf Leerraum/Trennstriche/kombinierendes Trema
               gleich -> die DOCX-Schreibweise ist die des Dokuments.
  live_kurz    Der Live-Text ist (normalisiert) ein Teilstueck des DOCX-Textes
               -> die Datenbasis ist abgeschnitten.
  verschoben   Der Live-Text steht im Dokument unter einer ANDEREN Nummer
               -> nachweislicher Versatz in der Datenbasis.

Alles andere bleibt stehen und kommt in den Bericht. Bedingungen MIT
Pruefllogik-Overlay werden nie automatisch ersetzt — dort wurde die Logik aus dem
Text abgeleitet, eine Textaenderung muss also einzeln beurteilt werden. Einzelne
offene Faelle lassen sich mit `--auch <nr>` ausdruecklich freigeben (so wurde
[215] uebernommen, belegt durch Aend-ID 27545).

### Aufrufe

    python3 werkzeuge/ziehe_bedingungstexte_nach.py <AHB.docx> <_bedingungen.js> \\
            --bericht bericht.md --trocken
    python3 werkzeuge/ziehe_bedingungstexte_nach.py <AHB.docx> <_bedingungen.js> \\
            --bericht bericht.md --auch 215
    python3 werkzeuge/ziehe_bedingungstexte_nach.py --selbsttest

Der Leser `nested_ahb_reader` traegt fuer das verschachtelte Layout (UTILMD Strom
FV2604/FV2610). Liefert er unplausibel wenige Bedingungen, bricht das Skript ab,
statt eine halbe Datenbasis zu schreiben.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

# Plausibilitaetsschwelle, RELATIV zum Ziel: Die Dokumente sind sehr
# verschieden gross (UTILMD Strom 616 Bedingungen, UTILMD Gas 146). Ein
# absoluter Wert war auf Strom geeicht und liess Gas zu Unrecht abbrechen.
MINDESTANTEIL = 0.5       # mindestens die Haelfte des Bestands der Datenbasis
MINDESTZAHL = 20          # und ein kleiner Boden gegen voelliges Scheitern


# ------------------------------------------------------------------ Lesen

def aus_dokument(pfad: str | Path) -> dict[str, str]:
    """Bedingungstexte aus der Bedingungsspalte aller Pruef-ID-Tabellen.

    Je Nummer gewinnt die laengste Fundstelle: Die Spalte wiederholt sich ueber
    die Anwendungsfaelle, einzelne Fundstellen sind durch Zellumbrueche
    verkuerzt. Dasselbe Konsensprinzip nutzt scripts/extract_bedingungen.py.
    """
    from nested_ahb_reader import read_document
    best: dict[str, str] = {}
    for eintrag in read_document(pfad).values():
        for zeile in eintrag["lines"]:
            zelle = " ".join(str(zeile.get("conditions") or "").split())
            marken = list(re.finditer(r"\[(\d{1,4})\]", zelle))
            for i, m in enumerate(marken):
                nr = m.group(1)
                ende = marken[i + 1].start() if i + 1 < len(marken) else len(zelle)
                text = zelle[m.end():ende].strip()
                if len(text) >= 4 and (nr not in best or len(text) > len(best[nr])):
                    best[nr] = text
    return best


# Zwei Aufbauformen kommen vor, je nachdem womit extrahiert wurde:
#   UTILMD (eigene Strecke):   "215": "Wenn …",
#   QUOTES/ORDERS/MSCONS (kohlrahbi):  "8": { text: "Wenn …", art: "…" },
# Beide muessen gelesen UND geschrieben werden koennen.
MUSTER_TEXT = re.compile(r'("(\d{1,4})"\s*:\s*)("(?:[^"\\]|\\.)*")')
MUSTER_OBJ = re.compile(
    r'"(\d{1,4})"\s*:\s*\{(?P<rumpf>[^{}]*(?:\{[^{}]*\}[^{}]*)*)\}')
MUSTER_OBJ_TEXT = re.compile(r'(text\s*:\s*)("(?:[^"\\]|\\.)*")')


def aus_js(quelle: str) -> dict[str, str]:
    """Textwerte je Nummer, aus beiden Aufbauformen."""
    raus: dict[str, str] = {}
    for m in MUSTER_TEXT.finditer(quelle):
        raus[m.group(2)] = " ".join(json.loads(m.group(3)).split())
    for m in MUSTER_OBJ.finditer(quelle):
        t = MUSTER_OBJ_TEXT.search(m.group("rumpf"))
        if t:
            raus[m.group(1)] = " ".join(json.loads(t.group(2)).split())
    return raus


def overlay_nummern(quelle: str) -> set[str]:
    """Nummern mit maschineller Pruefllogik — dort wird nie automatisch ersetzt.

    In der UTILMD-Form ist jeder Objekteintrag Overlay (er traegt keinen Text).
    In der kohlrahbi-Form traegt der Eintrag Text UND ggf. Logik; Overlay ist er
    erst, wenn im Rumpf mehr steht als `text` und `art`.
    """
    raus: set[str] = set()
    for m in MUSTER_OBJ.finditer(quelle):
        rumpf = m.group("rumpf")
        schluessel = set(re.findall(r'(?:^|,)\s*(\w+)\s*:', rumpf))
        # Overlay ist der Eintrag, wenn er KEINEN Text traegt (UTILMD-Form: dort
        # steht im Objekt nur Logik) oder wenn er neben text/art noch etwas
        # anderes fuehrt (kohlrahbi-Form mit Logik, z. B. `check`).
        if "text" not in schluessel or schluessel - {"text", "art"}:
            raus.add(m.group(1))
    return raus


# --------------------------------------------------------------- Vergleich

def wortnaht_schaeden(t: str) -> int:
    """Vergleichsmass fuer ZWEI Varianten DESSELBEN Textes.

    ACHTUNG, als absolute Artefaktzahl ist das Mass untauglich: Das Muster
    Kleinbuchstabe-Leerzeichen-Kleinbuchstabe trifft auch jede normale
    Wortgrenze ("in der"). Ueber eine ganze Datei summiert waechst es deshalb
    einfach mit der Textlaenge — wer das als Artefaktzahl liest, haelt
    vollstaendigere Texte fuer schlechtere. Fuer zwei Varianten desselben
    Textes ist die Wortzahl nahezu gleich, und dann zeigt die Differenz genau
    die Umbrueche an. Nur so wird es hier benutzt.

    Gezaehlt werden Leerzeichen MITTEN im Wort, Umbrueche am Bindestrich und
    kombinierende Diakritika.

    Beide Strecken haben hier Fehler, in verschiedene Richtungen: Die
    DOCX-Zellen brechen Woerter um ("tagesparameterabhaengig e",
    "Gruppenartikel- ID", "Uëbertragungsweg"), die PDF-Strecke hatte dafuer
    eine Wortnaht-Reparatur. Bei rein orthografischen Unterschieden gewinnt
    deshalb nicht die Quelle, sondern der sauberere Text.
    """
    inwort = re.findall(r"[a-z\u00e4\u00f6\u00fc\u00df]\s[a-z\u00e4\u00f6\u00fc\u00df]", t)
    # Umbruch am Bindestrich: "Gruppenartikel- ID", "1-08- 1/2/3"
    bindestrich = re.findall(r"[\w\u00e4\u00f6\u00fc\u00df]-\s", t)
    return len(inwort) + len(bindestrich) + t.count("\u0308")


WORT = re.compile(r"[A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df]{6,}")


def vokabular(*mengen: dict[str, str]) -> set[str]:
    """Woerter ab sechs Zeichen aus allen vorliegenden Texten.

    Grundlage der Wortnaht-Reparatur: Ein Leerzeichen mitten im Wort wird nur
    dann geschlossen, wenn die zusammengezogene Form im Korpus VORKOMMT. Damit
    entscheiden Daten und nicht eine Heuristik — dasselbe Prinzip wie in
    scripts/extract_bedingungen.py.
    """
    v: set[str] = set()
    for m in mengen:
        for t in m.values():
            v.update(WORT.findall(t))
    return v


def repariere_wortnaht(t: str, v: set[str]) -> str:
    """Umbrueche der DOCX-Zellen schliessen, wo das Korpus es belegt.

    Zwei Formen: Leerzeichen zwischen Wortteilen ("tagesparameterabhaengig e")
    und Leerzeichen nach einem Bindestrich ("Gruppenartikel- ID"). Unveraendert
    bleibt alles, was sich nicht belegen laesst — ein falsch geschlossener
    Wortzwischenraum waere schlimmer als ein sichtbarer Umbruch.
    """
    t = unicodedata.normalize("NFC", t)

    def zu(m: re.Match) -> str:
        ganz = m.group(1) + m.group(2)
        return ganz if ganz in v else m.group(0)

    t = re.sub(r"(\w{2,})\s(\w{1,})", lambda m: zu(m) if (m.group(1) + m.group(2)) in v
               else m.group(0), t)
    # "Gruppenartikel- ID" -> "Gruppenartikel-ID" (Bindestrich bleibt erhalten)
    t = re.sub(r"(\w)-\s(\w)", r"\1-\2", t)
    return t


def norm(t: str) -> str:
    """Vergleichsform: ohne Leerraum, kombinierendes Trema und Satzzeichen."""
    t = unicodedata.normalize("NFC", t)
    t = re.sub(r"[\s̈]+", "", t)
    return re.sub(r"[-/()„“\"'.,:]", "", t)


def einordnen(live: dict[str, str], dok: dict[str, str],
              overlay: set[str]) -> dict[str, list[str]]:
    dok_norm = {n: norm(t) for n, t in dok.items()}
    gruppen: dict[str, list[str]] = {
        "zeichen": [], "live_kurz": [], "verschoben": [], "offen": [],
        "overlay": [], "schreibweise_live_besser": []}
    for nr in sorted(set(live) & set(dok), key=int):
        a, b = norm(live[nr]), norm(dok[nr])
        if a == b:
            continue                                   # identisch, nichts zu tun
        if nr in overlay:
            gruppen["overlay"].append(nr)
        elif a and a in b:
            gruppen["live_kurz"].append(nr)
        elif a and any(m != nr and a in t for m, t in dok_norm.items()):
            gruppen["verschoben"].append(nr)
        else:
            gruppen["offen"].append(nr)
    # „zeichen" faellt oben schon durch a == b heraus; getrennt erfassen:
    for nr in sorted(set(live) & set(dok), key=int):
        if live[nr] == dok[nr] or norm(live[nr]) != norm(dok[nr]):
            continue
        if nr in overlay:
            gruppen["overlay"].append(nr)
        elif wortnaht_schaeden(dok[nr]) <= wortnaht_schaeden(live[nr]):
            gruppen["zeichen"].append(nr)
        else:
            gruppen["schreibweise_live_besser"].append(nr)
    return gruppen


SICHER = ("zeichen", "live_kurz", "verschoben")


# ----------------------------------------------------------------- Schreiben

def ersetze(quelle: str, neu: dict[str, str]) -> tuple[str, int]:
    """Nur die Textwerte der genannten Nummern austauschen, in beiden Formen."""
    zahl = 0

    def tausch(m: re.Match) -> str:
        nonlocal zahl
        nr = m.group(2)
        if nr not in neu:
            return m.group(0)
        zahl += 1
        return m.group(1) + json.dumps(neu[nr], ensure_ascii=False)

    quelle = MUSTER_TEXT.sub(tausch, quelle)

    def tausch_obj(m: re.Match) -> str:
        nonlocal zahl
        nr = m.group(1)
        if nr not in neu:
            return m.group(0)
        rumpf, n = MUSTER_OBJ_TEXT.subn(
            lambda t: t.group(1) + json.dumps(neu[nr], ensure_ascii=False),
            m.group("rumpf"), count=1)
        if not n:
            return m.group(0)
        zahl += 1
        return m.group(0).replace(m.group("rumpf"), rumpf, 1)

    return MUSTER_OBJ.sub(tausch_obj, quelle), zahl


def bericht_schreiben(pfad: Path, gruppen: dict[str, list[str]],
                      live: dict[str, str], dok: dict[str, str],
                      uebernommen: set[str], quelle_name: str) -> None:
    z = [f"# Bedingungstexte nachgezogen — {quelle_name}", ""]
    z.append(f"Übernommen: **{len(uebernommen)}** · offen gelassen: "
             f"**{len(gruppen['offen']) + len(gruppen['overlay']) - len(uebernommen & (set(gruppen['offen']) | set(gruppen['overlay'])))}**")
    z.append("")
    titel = {"zeichen": "Nur Schreibweise (Leerraum, Trennstrich, Trema)",
             "live_kurz": "Datenbasis war abgeschnitten",
             "verschoben": "Datenbasis trug den Text einer anderen Nummer (Versatz)",
             "offen": "Offen — nicht übernommen, Einzelprüfung nötig",
             "overlay": "Bedingung MIT Prüflogik-Overlay — nie automatisch ersetzt",
             "schreibweise_live_besser": "Nur Schreibweise, aber die Datenbasis ist "
                                         "sauberer (DOCX bricht Wörter um) — nicht ersetzt"}
    for schluessel, kopf in titel.items():
        nummern = gruppen[schluessel]
        if not nummern:
            continue
        z.append(f"## {kopf} ({len(nummern)})")
        z.append("")
        for nr in nummern:
            marke = " **[übernommen]**" if nr in uebernommen else ""
            z.append(f"### [{nr}]{marke}")
            z.append("")
            z.append(f"* Datenbasis: {live[nr]}")
            z.append(f"* Dokument&nbsp;&nbsp;: {dok[nr]}")
            z.append("")
    pfad.write_text("\n".join(z) + "\n", encoding="utf-8", newline="\n")


# ----------------------------------------------------------------- Selbsttest

def selbsttest() -> int:
    fehler = 0

    def pruefe(b: bool, t: str) -> None:
        nonlocal fehler
        print(("  OK  " if b else " FAIL ") + t)
        if not b:
            fehler += 1

    js = ('var X = {\n  texte: {\n'
          '    "1": "Wenn A vorhanden",\n'
          '    "2": "Wenn B vorhanden",\n'
          '    "3": "Wenn B vorhanden",\n'
          '    "4": "Wenn D",\n'
          '    "5": "Wenn E vorhanden",\n'
          '    "6": "voellig anderer Text",\n'
          '    "7": "Wenn tagesparameterabhaengige Marktlokation",\n'
          '  },\n  logik: {\n    "6": { art: "kardinalitaet" },\n  },\n};\n')
    live = aus_js(js)
    pruefe(len(live) == 7, f"sieben Textwerte gelesen (sind {len(live)})")
    pruefe(overlay_nummern(js) == {"6"}, "Overlay-Nummer erkannt")

    dok = {"1": "Wenn A vorhanden", "2": "Wenn B vorhanden",
           "3": "Wenn C vorhanden", "4": "Wenn D vorhanden",
           "5": "Wenn  E vorhanden", "6": "Fragment ohne Anfang",
           "7": "Wenn tagesparameterabhaengig e Marktlokation"}
    g = einordnen(live, dok, overlay_nummern(js))
    pruefe(g["verschoben"] == ["3"], f"Versatz erkannt (ist {g['verschoben']})")
    pruefe(g["live_kurz"] == ["4"], f"Abschneidung erkannt (ist {g['live_kurz']})")
    pruefe(g["zeichen"] == ["5"], f"Schreibweise erkannt (ist {g['zeichen']})")
    pruefe(g["overlay"] == ["6"], f"Overlay nicht automatisch (ist {g['overlay']})")
    pruefe(g["offen"] == [], f"nichts faelschlich offen (ist {g['offen']})")
    pruefe(g["schreibweise_live_besser"] == ["7"],
           "DOCX-Wortumbruch erkannt, Datenbasis behalten "
           f"(ist {g['schreibweise_live_besser']})")

    nehmen = {n: dok[n] for s in SICHER for n in g[s]}
    neu_js, zahl = ersetze(js, nehmen)
    pruefe(zahl == 3, f"genau drei Texte ersetzt (sind {zahl})")
    pruefe(aus_js(neu_js)["7"] == "Wenn tagesparameterabhaengige Marktlokation",
           "Text mit DOCX-Wortumbruch NICHT uebernommen")
    nach = aus_js(neu_js)
    pruefe(nach["3"] == "Wenn C vorhanden", "Versatz berichtigt")
    pruefe(nach["6"] == "voellig anderer Text", "Overlay-Text unberuehrt")
    pruefe('logik: {' in neu_js and 'art: "kardinalitaet"' in neu_js,
           "Aufbau und Overlay-Abschnitt erhalten")
    pruefe(aus_js(ersetze(neu_js, nehmen)[0]) == nach, "idempotent")

    # Zweite Aufbauform (kohlrahbi): "nnn": { text: "…", art: "…" }
    js2 = ('var q = {\n'
           '  "8": { text: "Wenn A vorhanden", art: "voraussetzung" },\n'
           '  "9": { text: "Wenn B vorhanden", art: "voraussetzung" },\n'
           '  "20": { text: "Wenn C", art: "voraussetzung", check: {"tag": "IMD"} },\n'
           '};\n')
    live2 = aus_js(js2)
    pruefe(len(live2) == 3 and live2["8"] == "Wenn A vorhanden",
           f"Objektform gelesen (sind {len(live2)})")
    pruefe(overlay_nummern(js2) == {"20"},
           f"nur der Eintrag MIT Logik gilt als Overlay (ist {overlay_nummern(js2)})")
    neu2_js, z2 = ersetze(js2, {"9": "Wenn B jetzt anders"})
    pruefe(z2 == 1 and aus_js(neu2_js)["9"] == "Wenn B jetzt anders",
           "Text in der Objektform ersetzt")
    pruefe('art: "voraussetzung"' in neu2_js and 'check: {"tag": "IMD"}' in neu2_js,
           "Nebenfelder und Logik der Objektform bleiben erhalten")

    v = vokabular({"a": "tagesparameterabhaengige Marktlokation Gruppenartikel-ID"})
    pruefe(repariere_wortnaht("tagesparameterabhaengig e Marktlokation", v)
           == "tagesparameterabhaengige Marktlokation",
           "Wortnaht geschlossen, weil das Korpus sie belegt")
    pruefe(repariere_wortnaht("Gruppenartikel- ID", v) == "Gruppenartikel-ID",
           "Umbruch am Bindestrich geschlossen")
    pruefe(repariere_wortnaht("in der Marktlokation", v) == "in der Marktlokation",
           "echte Wortgrenzen bleiben unangetastet")
    pruefe(repariere_wortnaht("xyz abc", v) == "xyz abc",
           "unbelegte Zusammenziehung wird NICHT vorgenommen")

    print(f"\n{'SELBSTTEST OK' if fehler == 0 else str(fehler) + ' FEHLER'}")
    return 1 if fehler else 0


# ----------------------------------------------------------------------- CLI

def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.split("###")[0].strip())
    p.add_argument("docx", nargs="?", type=Path, help="AHB-DOCX (Korrekturfassung)")
    p.add_argument("ziel", nargs="?", type=Path, help="_bedingungen.js")
    p.add_argument("--bericht", type=Path, help="Markdown-Bericht je Abweichung")
    p.add_argument("--auch", nargs="*", default=[],
                   help="offene Nummern ausdruecklich freigeben, z. B. --auch 215")
    p.add_argument("--trocken", action="store_true", help="nichts schreiben")
    p.add_argument("--selbsttest", action="store_true")
    a = p.parse_args()

    if a.selbsttest:
        return selbsttest()
    if not a.docx or not a.ziel:
        p.error("DOCX und _bedingungen.js angeben (oder --selbsttest)")

    quelle = a.ziel.read_text(encoding="utf-8")
    live, overlay = aus_js(quelle), overlay_nummern(quelle)
    dok = aus_dokument(a.docx)
    schwelle = max(MINDESTZAHL, int(MINDESTANTEIL * len(live)))
    if len(dok) < schwelle:
        print(f"ABBRUCH: nur {len(dok)} Bedingungen aus {a.docx.name} gelesen, "
              f"die Datenbasis fuehrt {len(live)} (Schwelle {schwelle}). "
              f"Traegt der Leser dieses Layout?")
        return 2
    if not live:
        print(f"ABBRUCH: {a.ziel.name} fuehrt keine Bedingungstexte — hier ist "
              f"nichts nachzuziehen (die Schicht ist fuer dieses Ziel leer).")
        return 2
    g = einordnen(live, dok, overlay)
    print(f"Dokument: {len(dok)} Bedingungen · Datenbasis: {len(live)} Texte, "
          f"{len(overlay)} mit Prüflogik")
    for s in ("zeichen", "live_kurz", "verschoben", "schreibweise_live_besser",
              "offen", "overlay"):
        print(f"  {s:12s} {len(g[s]):3d}  {g[s][:12]}{' …' if len(g[s]) > 12 else ''}")

    v = vokabular(live, dok)
    nehmen = {n: repariere_wortnaht(dok[n], v) for s in SICHER for n in g[s]}
    frei = [n for n in a.auch if n in dok]
    for n in frei:
        nehmen[n] = repariere_wortnaht(dok[n], v)
    if set(a.auch) - set(frei):
        print(f"  (nicht im Dokument, übersprungen: {sorted(set(a.auch) - set(frei))})")

    if a.bericht:
        bericht_schreiben(a.bericht, g, live, dok, set(nehmen), a.docx.name)
        print(f"\nBericht -> {a.bericht}")

    neu_js, zahl = ersetze(quelle, nehmen)
    print(f"\n{zahl} Text(e) zu ersetzen"
          + (f", davon ausdrücklich freigegeben: {frei}" if frei else ""))
    if a.trocken:
        print("(Trockenlauf — nichts geschrieben)")
        return 0
    a.ziel.write_text(neu_js, encoding="utf-8", newline="\n")
    print(f"-> {a.ziel} geschrieben")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
