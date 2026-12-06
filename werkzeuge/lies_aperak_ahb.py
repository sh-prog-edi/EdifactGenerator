#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_aperak_ahb.py — liest die Fehlercodes und Auswertungsregeln der APERAK aus
dem BDEW-AHB APERAK und erzeugt `_engine/daten/aperak-ahb.js`.

Hintergrund (Protokoll Abschnitt 78): Die negative APERAK meldet einen
Verarbeitbarkeitsfehler über SG4 ERC DE9321 (Codes Z10…Z44) und beschreibt den
Fehlerort über Freitextsegmente. Anders als bei der CONTRL gibt es keinen
numerischen Segment-/DE-Zeiger — der AHB definiert dafür aber ein AUSWERTBARES
Format der „Ortsangabe des AHB-Fehlers":

  FTX+Z02, erstes DE4440 : Bezeichnung des Segments, genau wie in der Spalte
                           „Name" der Nachrichtenbeschreibung.
  FTX+Z02, zweites DE4440: das fehlerhafte Segment aus dem Geschäftsvorfall —
                           „beginnt immer mit der Segmentbezeichnung und umfasst
                           alle Zeichen bis ausschließlich dem Segment-Endezeichen"
                           (MIG APERAK zu SG5 FTX+Z02).

Das zweite DE4440 ist damit roher Segmenttext und lässt sich unmittelbar in der
Ursprungsnachricht wiederfinden — die Grundlage für eine echte Positionsanzeige.

Der AHB nennt außerdem die sieben Fehlercodes, bei denen die Ortsangabe Pflicht
ist (Z21, Z29, Z35, Z38, Z39, Z40, Z41), und verknüpft über Bedingungen, welches
FTX bei welchem ERC-Code erwartet wird.

Je Formatstand (seit 06.12.2026): Für jeden Formatstand wird die dort gültige,
jüngste Fassung gelesen (spiegel.py, höchste fileId) — FV2604 AHB APERAK 1.0,
FV2610 AHB APERAK 1.1. Codes, Bezeichnungen und Bedingungen kommen aus der
Formularstruktur desselben Formatstands (_form-meta.js der APERAK-Fehlermeldung,
die die Pipeline aus demselben AHB baut); die Bezeichnungen der sieben Codes mit
Pflicht-Ortsangabe und die Liste selbst liest dieses Skript aus dem Fließtext des
AHB. Die frühere Tabellenauswertung (lies_erc_codes) kannte nur das Layout von 1.0.

Aufruf:  python3 werkzeuge/lies_aperak_ahb.py
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

try:
    import docx  # python-docx
except ImportError:  # pragma: no cover
    sys.exit("python-docx fehlt: pip install python-docx")

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import ARBEITSORDNER, STAENDE, juengste_fassung  # noqa: E402
from ergaenze_bedingungstexte import vorhandene_texte  # noqa: E402
ZIEL = REPO / "_engine" / "daten" / "aperak-ahb.js"

# Zeilenkennung der Strukturtabelle: "SG4\tERC\t9321" bzw. "SG5\tFTX\t00017".
# Die Kennung steht am ZEILENANFANG, gefolgt vom Inhalt der weiteren Spalten.
KENNUNG = re.compile(r"^(SG\d\t)?([A-Z]{3})\t(\d{4,5})(?:\t|$)")
# Ein Codeeintrag der ERC-Liste: "Z29\tErforderliche Angabe für\tX [500]" —
# Code, Bezeichnung (ggf. über Folgezeilen umbrochen), Verwendungsmarke.
# Der erste Code folgt unmittelbar auf die DE-Nummer ("…9321\tZ10\t…"), die
# weiteren stehen nach einem Zeilenumbruch — beide Trenner zulassen.
CODE = re.compile(r"(?:^|\n|\t)(Z\d{2})\t")
BEDINGUNG = re.compile(r"\[(\d+)\]\s*([^\[]+)")


def zeilentext(row) -> str:
    return "\t".join(dict.fromkeys(c.text for c in row.cells))


def finde_ahb(pfad_arg: str | None) -> Path:
    if pfad_arg:
        p = Path(pfad_arg)
        if not p.is_file():
            sys.exit(f"AHB nicht gefunden: {p}")
        return p
    treffer = sorted(ARBEITSORDNER.rglob("AHB_APERAK*.docx"))
    if not treffer:
        sys.exit(
            "AHB_APERAK*.docx nicht im Arbeitsordner gefunden.\n"
            f"  Gesucht unter: {ARBEITSORDNER}\n"
            "  Abhilfe: EDIGEN_ARBEITSORDNER setzen oder --pfad angeben."
        )
    return treffer[-1]


def entzeilen(text: str) -> str:
    """Layout-Umbrüche zu einer Zeile. Bindestriche werden NICHT zusammengezogen —
    im AHB stehen echte Bindestriche mitten in Bezeichnungen ("Segment- bzw.
    Segmentgruppenwiederholbarkeit"), die dabei verstümmelt würden."""
    text = re.sub(r"\s*\n\s*", " ", text)
    return re.sub(r"\s{2,}", " ", text).strip(" \t")


def lies_erc_codes(rows: list[str]) -> list[list[str]]:
    """ERC-Codes DE9321 samt Bezeichnung; Fortsetzung über Seitenumbrüche hinweg."""
    # Der Block beginnt an der Zeile "SG4 ERC 9321" und läuft über die
    # Folgezeilen weiter (dazwischen wiederholte Spaltenköpfe), bis die nächste
    # Segment-/DE-Kennung erscheint.
    start = next((i for i, t in enumerate(rows)
                  if KENNUNG.match(t) and "ERC\t9321" in t), None)
    if start is None:
        return []
    teile = [rows[start]]
    for i in range(start + 1, len(rows)):
        if KENNUNG.match(rows[i]):
            break
        # Nur Fortsetzungszeilen der Codeliste übernehmen. Zwischen den Blöcken
        # stehen Spaltenköpfe (Seitenumbruch) und Strukturzeilen ("Freier Text",
        # "SG4"), die sonst als Bezeichnung des letzten Codes anhängen würden.
        if not re.search(r"Z\d{2}\t", rows[i]):
            continue
        teile.append(rows[i])
    block = "\n".join(teile)

    treffer = list(CODE.finditer(block))
    codes: list[list[str]] = []
    for k, m in enumerate(treffer):
        ende = treffer[k + 1].start() if k + 1 < len(treffer) else len(block)
        roh = block[m.end():ende]
        # Verwendungsmarke ("X", ggf. mit Bedingung) abtrennen — sie steht in
        # einer eigenen Spalte hinter der Bezeichnung.
        marke = ""
        mm = re.search(r"\tX(\s*\[\d+\])?", roh)
        if mm:
            marke = ("X" + (mm.group(1) or "")).strip()
            roh = roh[:mm.start()] + roh[mm.end():]
        # Die Bedingungsspalte ("[500] Hinweis: Für Folgeprozesse.") steht als
        # eigene Zelle MITTEN im Eintrag — sie muss herausgeschnitten werden,
        # nicht abgeschnitten, sonst geht die Fortsetzung der Bezeichnung
        # dahinter verloren (betraf Z14 „Objekt im IT-System nicht gefunden").
        roh = re.sub(r"\[\d+\]\s*Hinweis:[^\[]*?\.", " ", roh, flags=re.S)
        text = entzeilen(roh)
        if text:
            codes.append([m.group(1), text, marke])
    gesehen: dict[str, list[str]] = {}
    for c in codes:
        gesehen.setdefault(c[0], c)
    return [gesehen[k] for k in sorted(gesehen)]


def lies_bedingungen(rows: list[str]) -> dict[str, str]:
    bed: dict[str, str] = {}
    for t in rows:
        for nr, txt in BEDINGUNG.findall(t):
            sauber = entzeilen(txt).rstrip(". ")
            if sauber:
                bed.setdefault(nr, sauber + ".")
    return bed


def lies_ortsangabe_codes(dokument) -> tuple[list[str], dict[str, str]]:
    """Codes mit Pflicht-Ortsangabe — und ihre Bezeichnung aus dem Fließtext.

    Der Fließtext führt dieselben Codes noch einmal als Aufzählung, dort aber
    ohne die Layout-Umbrüche der Tabellenzelle. Er dient deshalb als
    Korrekturquelle für Bezeichnungen, die in der Tabelle mitten im Wort
    umbrechen (z. B. „Segmentgruppenwiederh olbarkeit").
    """
    codes: list[str] = []
    texte: dict[str, str] = {}
    sammeln = False
    for p in dokument.paragraphs:
        t = p.text.strip()
        if not t:
            continue
        if "müssen im FTX-Segment" in t or "Ortsangabe des AHB-Fehlers" in t:
            sammeln = True
            continue
        if sammeln:
            m = re.match(r"^(Z\d{2})\s+(.+)$", t)
            if m:
                code = m.group(1)
                if code not in codes:
                    codes.append(code)
                # "… überschritten oder" — das Aufzählungs-"oder" gehört nicht dazu.
                texte.setdefault(code, re.sub(r"\s+oder$", "", m.group(2)).strip())
                continue
            if codes:            # Aufzählung zu Ende
                sammeln = False
    return codes, texte


def aus_form_meta(stand: str) -> tuple[list[list[str]], dict[str, str]]:
    """ERC-Codes [Code, Bezeichnung, Verwendung] und Bedingungen der APERAK-Fehlermeldung."""
    datei = REPO / stand / "Servicenachrichten" / "APERAK" / "pruef-ids" / "_form-meta.js"
    m = re.search(r"^var\s+\w+\s*=\s*(\{.*\});", datei.read_text(encoding="utf-8"), re.S | re.M)
    meta = json.loads(m.group(1))
    eintrag = next(v for k, v in meta.items() if "Fehler" in k)
    codes: list[list[str]] = []
    # Bedingungstexte aus dem Katalog desselben Ordners (Pipeline: ergaenze_bedingungstexte)
    katalog = datei.with_name("_bedingungen.js")
    bedingungen = vorhandene_texte(katalog.read_text(encoding="utf-8")) if katalog.exists() else {}
    bedingungen = {k: " ".join(v.split()) for k, v in bedingungen.items() if re.fullmatch(r"\d+", k)}
    for inst in eintrag["instanzen"]:
        if inst.get("seg") != "ERC":
            continue
        for de in inst.get("des", []):
            if de.get("de") == "9321":
                codes = [[c[0], " ".join(c[1].split()), c[2]] for c in de.get("codes", [])]
    return sorted(codes), bedingungen


def schreibe(daten: dict[str, dict]) -> None:
    neuester = max(daten)
    zeilen = [
        "// _engine/daten/aperak-ahb.js",
        "// " + "-" * 66,
        "// Fehlercodes und Auswertungsregeln der APERAK (SG4 ERC DE9321) aus dem",
        "// BDEW-AHB APERAK, je Formatstand.",
        "//",
        "// MASCHINELL ERZEUGT durch werkzeuge/lies_aperak_ahb.py — nicht von Hand pflegen.",
    ]
    for stand, d in sorted(daten.items()):
        zeilen.append(f"// Quelle {stand}: {d['quelle']}")
    zeilen += [
        "//",
        "// Anders als die CONTRL kennt die APERAK keinen numerischen Segment-/DE-Zeiger.",
        "// Der Fehlerort steht als Freitext im FTX+Z02 (Ortsangabe des AHB-Fehlers):",
        "//   erstes DE4440  = Segmentbezeichnung laut Nachrichtenbeschreibung,",
        "//   zweites DE4440 = das fehlerhafte Segment im Rohtext (ohne Endezeichen).",
        "// Das zweite DE4440 ist damit unmittelbar in der Ursprungsnachricht auffindbar.",
        "// " + "-" * 66,
        "// Je Formatstand: fehlercodes [code, Bezeichnung, Verwendungsmarke laut AHB],",
        "// mitOrtsangabe (Codes, bei denen der AHB FTX+Z02 verlangt), bedingungen.",
        "var aperakAhbStaende = " + json.dumps(daten, ensure_ascii=False, indent=1) + ";",
        "",
        f"// Ohne Formatstand gilt der jüngste ({neuester}).",
        f"var aperakAhb = aperakAhbStaende[\"{neuester}\"];",
        "",
        "function _aperakDaten(stand) {",
        "  return (stand && aperakAhbStaende[stand]) || aperakAhb || {};",
        "}",
        "",
        "// Klartext zu einem ERC-Fehlercode; leer, wenn der AHB ihn nicht führt.",
        "function aperakFehlertext(code, stand) {",
        "  var liste = _aperakDaten(stand).fehlercodes || [];",
        "  for (var i = 0; i < liste.length; i++)",
        "    if (liste[i][0] === String(code)) return liste[i][1];",
        '  return "";',
        "}",
        "",
        "// Verlangt der AHB zu diesem Code eine Ortsangabe (FTX+Z02)?",
        "function aperakBrauchtOrtsangabe(code, stand) {",
        "  return (_aperakDaten(stand).mitOrtsangabe || []).indexOf(String(code)) >= 0;",
        "}",
        "",
        'if (typeof module !== "undefined")',
        "  module.exports = {",
        "    aperakAhb: aperakAhb,",
        "    aperakAhbStaende: aperakAhbStaende,",
        "    aperakFehlertext: aperakFehlertext,",
        "    aperakBrauchtOrtsangabe: aperakBrauchtOrtsangabe,",
        "  };",
        "",
    ]
    ZIEL.write_text("\n".join(zeilen), encoding="utf-8")


def main() -> None:
    argparse.ArgumentParser(description=__doc__,
                            formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    daten: dict[str, dict] = {}
    for stand, fv in STAENDE.items():
        ahb = juengste_fassung(fv, "AHB_APERAK_*.docx")
        if not ahb:
            print(f"{stand}: kein AHB APERAK im Spiegel — übersprungen")
            continue
        codes, bedingungen = aus_form_meta(stand)
        if not codes:
            sys.exit(f"{stand}: keine ERC-Codes in der Formularstruktur — Pipeline-Lauf prüfen")
        ortsangabe, fliesstexte = lies_ortsangabe_codes(docx.Document(str(ahb)))
        # Fließtextfassung bevorzugen, wo vorhanden (siehe lies_ortsangabe_codes).
        for c in codes:
            if fliesstexte.get(c[0]):
                c[1] = fliesstexte[c[0]]
        daten[stand] = {"quelle": ahb.name, "fehlercodes": codes, "mitOrtsangabe": ortsangabe,
                        "bedingungen": dict(sorted(bedingungen.items(), key=lambda kv: int(kv[0])))}
        print(f"{stand}: {ahb.name} — {len(codes)} ERC-Codes, Ortsangabe bei "
              f"{', '.join(ortsangabe) or '—'}, {len(bedingungen)} Bedingungen")
    if not daten:
        sys.exit("Kein AHB APERAK gefunden")
    schreibe(daten)
    print(f"Ziel: {ZIEL.relative_to(REPO)}")


if __name__ == "__main__":
    main()
