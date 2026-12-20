#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_contrl_regeln.py — erzeugt die Segmentregeln der drei CONTRL-Anwendungsfälle
(`<Formatstand>/Servicenachrichten/CONTRL/pruef-ids/CONTRL_*.js`) aus
`_engine/daten/contrl-ahb.js`.

Hintergrund: Der allgemeine AHB-Tabellenleser (extrahiere_alle.py) erkennt die
CONTRL-Tabelle nicht; die Regeldateien blieben deshalb leer, und die AHB-Übersicht
der CONTRL-Seite zeigte „Keine AHB-Daten geladen“. Die CONTRL-Struktur liest
`werkzeuge/lies_contrl_ahb.py` (Pipeline-Schritt contrl_ahb) — dieser Schritt
(contrl_regeln) setzt direkt dahinter auf und baut daraus die Regeldateien. Beide
Formatstände führen denselben CONTRL-AHB (1.0).

Je Anwendungsfall: Segmente, Segmentgruppen und Datenelemente mit Status in der
Reihenfolge der Nachricht (UNH, UCI, SG1 UCM, SG2 UCS/UCD, UNT); Bedingungen als
Nummernliste wie bei den APERAK-Regeldateien.

Dateinamen und Prüfidentifikatoren bleiben, wie Validator-Registry und Formular-Meta
sie führen. Die Variablennamen sind fest vergeben (VARIABLE) — die CONTRL-Seite lädt
die Dateien und greift über diese Namen zu.

Aufruf:  python3 werkzeuge/baue_contrl_regeln.py [--pruefen]
         --pruefen: nichts schreiben, nur melden, ob die Dateien aktuell sind (Exit 1 sonst)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from spiegel import STAENDE  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
QUELLE = REPO / "_engine" / "daten" / "contrl-ahb.js"

#: Anwendungsfall laut AHB (Spalte in contrlAhb) -> (Datei/Prüfidentifikator, Variablenname)
ANWENDUNGSFAELLE = {
    "Empfangsbestätigung":
        ("CONTRL_Empfangsbestätigung", "ahbRulesCONTRL_Empfangsbestätigung"),
    "Syntaxfehlermeldung in der Übertragungsdatei":
        ("CONTRL_Syntaxfehlermeldung_in_der_Übertragung", "ahbRulesCONTRL_Syntaxfehlermeldung_in_der_Übertragung"),
    "Syntaxfehlermeldung in der Nachricht":
        ("CONTRL_Syntaxfehlermeldung_in_der_Nachricht", "ahbRulesCONTRL_Syntaxfehlermeldung_in_der_Nachricht"),
}

#: Reihenfolge der Segmente in der Nachricht
REIHE = ["UNH", "UCI", "SG1", "SG1 UCM", "SG2", "SG2 UCS", "SG2 UCD", "UNT"]


def lies_contrl_ahb(pfad: Path = QUELLE) -> dict:
    """Das Objekt contrlAhb aus der erzeugten JS-Datei (JSON mit Kommentarzeilen)."""
    text = pfad.read_text(encoding="utf-8")
    anfang = text.index("var contrlAhb = ") + len("var contrlAhb = ")
    ende = text.index("\n};", anfang) + 2
    rumpf = "\n".join(z for z in text[anfang:ende].split("\n") if not z.strip().startswith("//"))
    return json.loads(rumpf)


def rang(schluessel: str) -> tuple[int, int]:
    m = re.fullmatch(r"(.*?)(?: (\d{4}))?", schluessel)
    pfad, de = m.group(1), m.group(2)
    return (REIHE.index(pfad) if pfad in REIHE else 99, int(de) if de else -1)


def segmente(ahb: dict, spalte: int) -> list[dict]:
    status = ahb.get("status", {})
    aus: list[dict] = []
    for schluessel in sorted(status, key=lambda s: (rang(s), s)):
        ausdruck = " ".join(str(status[schluessel][spalte] or "").split())
        if not ausdruck:
            continue
        kopf, _, rest = ausdruck.partition(" ")
        eintrag = {
            "id": re.sub(r"\W+", "_", schluessel).strip("_"),
            "name": re.sub(r" (\d{4})$", r" DE\1", schluessel),
            "status": kopf,
        }
        if rest:
            eintrag["rule"] = ausdruck
            eintrag["bedingungen"] = re.findall(r"\[(\d+)\]", rest)
        aus.append(eintrag)
    return aus


def inhalt(stand: str, label: str, datei: str, variable: str, segs: list[dict], quelle: str) -> str:
    zeilen = [
        f"// {datei}.js - {label}",
        f"// Segmentregeln für Prüf-ID {datei} (CONTRL AHB, Formatstand {stand}).",
        "// MASCHINELL ERZEUGT durch werkzeuge/baue_contrl_regeln.py aus",
        f"// _engine/daten/contrl-ahb.js (werkzeuge/lies_contrl_ahb.py; Quelle: {quelle}).",
        "// Nicht von Hand pflegen.",
        f"const {variable} = {{",
        f"    pruefidentifikator: {json.dumps(datei, ensure_ascii=False)},",
        f"    bezeichnung: {json.dumps(label, ensure_ascii=False)},",
        "    segments: [",
    ]
    zeilen.append(",\n".join("        " + json.dumps(s, ensure_ascii=False) for s in segs))
    zeilen += [
        "    ]",
        "};",
        "",
        f"if (typeof module !== 'undefined') module.exports = {variable};",
        "",
    ]
    return "\n".join(zeilen)


# Formular-Meta (Prüfgrundlage des Validators) je Anwendungsfall, 18.12.2026.
# Bis dahin stammte sie aus dem Erststand: ohne Segmentstatus, UCM/UCS/UCD auch in der
# Empfangsbestätigung und der Syntaxfehlermeldung zur Übertragungsdatei, UCI DE0007 nur
# einmal. Aufbau der Segmente laut MIG CONTRL 2.0b: Datenelement -> [Element, Komponente].
AUFBAU = {
    "UNH": [("0062", 0, 0), ("0065", 1, 0), ("0052", 1, 1), ("0054", 1, 2), ("0051", 1, 3), ("0057", 1, 4)],
    "UCI": [("0020", 0, 0), ("0004", 1, 0), ("0007", 1, 1), ("0010", 2, 0), ("0007", 2, 1),
            ("0083", 3, 0), ("0085", 4, 0), ("0013", 5, 0), ("0098", 6, 0), ("0104", 6, 1)],
    "UCM": [("0062", 0, 0), ("0065", 1, 0), ("0052", 1, 1), ("0054", 1, 2), ("0051", 1, 3), ("0057", 1, 4),
            ("0083", 2, 0), ("0085", 3, 0), ("0013", 4, 0), ("0098", 5, 0), ("0104", 5, 1)],
    "UCS": [("0096", 0, 0), ("0085", 1, 0)],
    "UCD": [("0085", 0, 0), ("0098", 1, 0), ("0104", 1, 1)],
}
#: Feste Codes laut MIG CONTRL 2.0b, die die AHB-Tabelle nur mit „X“ führt
MIG_CODES = {("UNH", "0052"): [["D", "Entwurfs-Version"]], ("UNH", "0051"): [["UN", "UN/CEFACT"]],
             ("UNH", "0057"): [["2.0b", "Versionsnummer der zugrundeliegenden BDEW-Nachrichtenbeschreibung"]],
             ("UCM", "0052"): [["D", "Entwurfs-Version"]], ("UCM", "0051"): [["UN", "UN/CEFACT"]]}
#: Segmentpfad in contrl-ahb.js -> (Segmentgruppe, Segment)
PFADE = [("UNH", None, "UNH"), ("UCI", None, "UCI"), ("SG1 UCM", "SG1", "UCM"),
         ("SG2 UCS", "SG2", "UCS"), ("SG2 UCD", "SG2", "UCD")]
SEKTION = {"UNH": "Nachrichten-Kopfsegment", "UCI": "Antwort auf eine Übertragungsdatei",
           "UCM": "Antwort auf eine Nachricht", "UCS": "Fehlermeldung auf Segmentebene",
           "UCD": "Fehlermeldung auf Datenelementebene"}


def form_meta(ahb: dict) -> dict:
    status, codes = ahb.get("status", {}), ahb.get("codes", {})
    af = ahb.get("anwendungsfaelle", [])
    meta: dict = {}
    for label, (datei, _) in ANWENDUNGSFAELLE.items():
        sp = af.index(label)
        st = lambda k: " ".join(str((status.get(k) or [""] * 3)[sp] or "").split())
        instanzen, gruppe_offen = [], set()
        for pfad, sg, seg in PFADE:
            expr = st(pfad)
            if not expr:
                continue
            inst = {"sg": sg, "seg": seg, "expr": expr, "section": SEKTION[seg], "des": []}
            if sg and sg not in gruppe_offen:
                inst["sgExpr"] = st(sg)
                gruppe_offen.add(sg)
            zaehler: dict = {}
            for de, pos, sub in AUFBAU[seg]:
                n = zaehler[de] = zaehler.get(de, -1) + 1
                je = ((ahb.get("codesJeVorkommen") or {}).get(pfad) or {}).get(de)
                quelle = je[n] if je and n < len(je) else (codes.get(pfad, {}).get(de) or [])
                liste = [[c[0], c[1], "X"] for c in quelle if c[2][sp]]
                liste = liste or [[c[0], c[1], "X"] for c in MIG_CODES.get((seg, de), [])]
                de_expr = st(f"{pfad} {de}")
                if not de_expr and not liste:
                    continue
                inst["des"].append({"de": de, "name": "", "expr": de_expr or "X", "codes": liste,
                                    "pos": pos, "sub": sub})
            instanzen.append(inst)
        meta[datei] = {"beschreibung": label, "instanzen": instanzen}
    return meta


def meta_inhalt(meta: dict, quelle: str) -> str:
    return ("// _form-meta.js - Formular-Meta (für den universellen Validator; die\n"
            "// CONTRL-Generatorseite nutzt die Regeldateien CONTRL_*.js).\n"
            "// MASCHINELL ERZEUGT durch werkzeuge/baue_contrl_regeln.py aus _engine/daten/contrl-ahb.js\n"
            f"// (werkzeuge/lies_contrl_ahb.py; Quelle: {quelle}) — Spalten je Anwendungsfall getrennt.\n"
            + jsdaten.block("formMeta", meta) + "\n"
            "if (typeof module !== 'undefined') module.exports = formMeta;\n")


def quelle_von(pfad: Path = QUELLE) -> str:
    m = re.search(r"^// Quelle: (.+)$", pfad.read_text(encoding="utf-8"), re.M)
    return m.group(1).strip() if m else "?"


def ziele() -> dict[Path, str]:
    ahb = lies_contrl_ahb()
    quelle = quelle_von()
    af = ahb.get("anwendungsfaelle", [])
    fehlend = [l for l in ANWENDUNGSFAELLE if l not in af]
    if fehlend:
        sys.exit(f"FEHLER: Anwendungsfall nicht in contrl-ahb.js: {fehlend} (vorhanden: {af})")
    aus: dict[Path, str] = {}
    for stand in STAENDE:
        ordner = REPO / stand / "Servicenachrichten" / "CONTRL" / "pruef-ids"
        for label, (datei, variable) in ANWENDUNGSFAELLE.items():
            segs = segmente(ahb, af.index(label))
            if not segs:
                sys.exit(f"FEHLER: keine Segmente für „{label}“ in contrl-ahb.js")
            aus[ordner / f"{datei}.js"] = inhalt(stand, label, datei, variable, segs, quelle)
        aus[ordner / "_form-meta.js"] = meta_inhalt(form_meta(ahb), quelle)
    return aus


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pruefen", action="store_true", help="nur prüfen, nichts schreiben")
    args = ap.parse_args()
    veraltet = 0
    for pfad, text in ziele().items():
        # Zeilenenden vergleichen ohne CR (Git unter Windows checkt ggf. mit CRLF aus)
        alt = pfad.read_text(encoding="utf-8").replace("\r\n", "\n") if pfad.exists() else None
        rel = pfad.relative_to(REPO)
        if alt == text:
            print(f"aktuell    {rel}")
            continue
        veraltet += 1
        if args.pruefen:
            print(f"VERALTET   {rel}")
        else:
            pfad.write_text(text, encoding="utf-8", newline="\n")
            print(f"geschrieben {rel} ({text.count(chr(10) + '        {')} Segmente)")
    if args.pruefen and veraltet:
        print("Abhilfe: python3 werkzeuge/baue_contrl_regeln.py")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
