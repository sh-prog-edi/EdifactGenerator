#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_ebd_daten.py — Entscheidungsbäume und Codelisten der Antwortnachrichten für Formular und Validator.

Grundlage ist das EBD-Dokument des BDEW, gelesen mit BDEW_Reader aus dem PDF
(`ahbdaten/<FV>/Codelisten/EBD/ebd.json`). Erzeugt werden:

  _engine/daten/ebd-antwortcodes.js   je EBD und Codeliste die Antwortcodes mit Hinweistext und Cluster
  _engine/daten/ebd-pfade.js          je EBD, das ein AHB nennt, Prüfschritte, Verzweigungen und die
                                      Antworten, die zwingend zu einem Code gehören

- Kapitel ohne Tabelle verweisen auf ein anderes: „Es ist das EBD E_0527 zu nutzen." wird zu
  `verweistAuf`, „Es ist die Codeliste G_0079 zu nutzen." zu `alias`.
- Schritte mit Stern („6*": mehrere Prüfungen, die alle auszuführen sind) bleiben ein Schritt mit
  allen Fragen, wie im Dokument.
- „A**" ist kein Code, sondern ein Platzhalter: Nennt der Hinweis die möglichen Codes (E_0043 ff.:
  Datenstatus des BIKO), stehen sie an seiner Stelle; „alle gemerkten Antwortcodes der
  vorhergehenden Prüfschritte" (E_0574, E_0612) stehen schon in diesen Schritten.
- Was die bisherigen Daten führen, das Dokument aber nicht mehr (S_0080 seit EBD 4.3), bleibt
  stehen, weil ein AHB noch darauf verweisen kann; `quelle` nennt diese Kapitel.

Ohne Zwischendaten bleibt der Formatstand unverändert (bis 25.12.2026 las eine eigene Kette das DOCX).

Aufruf:  python3 werkzeuge/baue_ebd_daten.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402
from spiegel import REPO, STAENDE  # noqa: E402
from zwischendaten import ebd_datei  # noqa: E402

DATEN = REPO / "_engine" / "daten"
ZIEL_CODES = DATEN / "ebd-antwortcodes.js"
ZIEL_PFADE = DATEN / "ebd-pfade.js"

_CLUSTER = re.compile(r"^\s*Cluster:\s*(Zustimmung|Ablehnung|Hinweis)\b\s*[:\-]?\s*", re.I)
_CLUSTER_NAME = re.compile(r"^(Zustimmung|Ablehnung)\b", re.I)
_VERWEIS_EBD = re.compile(r"\bEBD\s+((?:E|S|G|GS)_\d{3,4})")
_VERWEIS_LISTE = re.compile(r"Es ist (?:die Codeliste|das EBD)\s+((?:S|G|E)_\d{4}|GS_\d{3})\s+zu nutzen")
_MOEGLICH = re.compile(r"\b([A-Z]\d{2})\s+(Datenstatus\s+„[^“]+“)")
PLATZHALTER = "A**"
_SCHLUESSEL = re.compile(r"^(?:E|S|G|GS)_\d{3,4}$")

#: je Prüfschritt die Kanten (Antwort ja/nein, Folgeschritt, Antwortcode)
Folge = dict[str, list[tuple[bool, str, str]]]


def referenzierte_ebd() -> set[str]:
    """EBD-Nummern, die ein AHB nennt — nur für sie Prüfschritt-Wege.

    STS/AJT DE1131 (Prüfschritt) und AJT DE1082 (REMADV: „Wenn in diesem AJT DE1082 =
    E_0407", Netznutzungsrechnung E_0406/E_0407)."""
    treffer: set[str] = set()
    for datei in REPO.rglob("_form-meta.js"):
        if "node_modules" in datei.parts:
            continue
        for eintrag in jsdaten.lies_daten(datei).values():
            for inst in eintrag.get("instanzen", []):
                if inst.get("seg") not in ("STS", "AJT"):
                    continue
                for de in inst.get("des", []):
                    if de.get("de") in ("1131", "1082"):
                        treffer |= {c[0] for c in de.get("codes", []) if _SCHLUESSEL.match(c[0])}
    return treffer


def notwendige_antworten(start: str, folge: Folge) -> dict[str, list]:
    """Je Antwortcode die Antworten (Schritt, ja/nein), die auf JEDEM Weg dorthin liegen.

    Für die Auswahl im Formular ist entscheidend, welche Antworten zwingend zu einem Code gehören:
    In E_0614 (Kündigung Vertrag prüfen) verneint jeder Weg zu A12 den Schritt 10 („… verbrauchende
    Marktlokation …?"); wer eine verbrauchende Marktlokation meldet, kann A12 also nicht erhalten.

    Eine Antwort ist notwendig, wenn der Code unerreichbar wird, sobald man genau diese Kante aus dem
    Baum nimmt: je Code und Kante eine Erreichbarkeitssuche, linear in der Baumgröße."""
    kanten = [(nr, antwort, weiter, code) for nr, eintraege in folge.items() for antwort, weiter, code in eintraege]

    def erreichbar(code: str, ohne: tuple[str, bool] | None) -> bool:
        gesehen, offen = {start}, [start]
        while offen:
            nr = offen.pop()
            for antwort, weiter, c in folge.get(nr, []):
                if ohne == (nr, antwort):
                    continue
                if c == code:
                    return True
                if weiter in folge and weiter not in gesehen:
                    gesehen.add(weiter)
                    offen.append(weiter)
        return False

    ergebnis: dict[str, list] = {}
    for code in sorted({c for _, _, _, c in kanten if c}):
        notwendig: list = []
        if erreichbar(code, None):
            for nr, antwort, _, _ in kanten:
                if [nr, antwort] not in notwendig and not erreichbar(code, (nr, antwort)):
                    notwendig.append([nr, antwort])
        # Reihenfolge wie auf dem Weg: nach Schrittnummer
        ergebnis[code] = sorted(notwendig, key=lambda x: _nummer(x[0]))
    return ergebnis


def _nummer(schritt: str) -> int:
    """„6*" → 6"""
    return int(re.match(r"\d+", schritt)[0])


def ohne_platzhalter(schritte: list[dict]) -> list[dict]:
    """Prüfschritte ohne „A**": durch die im Hinweis genannten Codes ersetzt, sonst ohne Code
    (Fachaudit 3, F3-37 — mit „A**" im Baum galt jeder beliebige Code als zulässig)."""
    neu = []
    for s in schritte:
        ergebnisse = []
        for r in s["ergebnisse"]:
            if r["code"] != PLATZHALTER:
                ergebnisse.append(r)
            elif codes := _MOEGLICH.findall(r["hinweis"].split("Mögliche Codes sind:")[-1]):
                ergebnisse += [r | {"code": c, "hinweis": " ".join(t.split())} for c, t in codes]
            else:
                ergebnisse.append(r | {"code": None})
        neu.append(s | {"ergebnisse": ergebnisse})
    return neu


def antwortcodes(schritte: list[dict]) -> dict[str, dict]:
    """Antwortcodes eines Baums; verschiedene Hinweise zu demselben Code werden aneinandergereiht."""
    codes: dict[str, dict] = {}
    for s in schritte:
        for r in s["ergebnisse"]:
            if not r["code"]:
                continue
            text, cluster = r["hinweis"], ""
            if m := _CLUSTER.match(text):
                text, cluster = text[m.end():].strip(), m[1].capitalize()
            code = codes.setdefault(r["code"], {"cluster": "", "text": ""})
            code["cluster"] = code["cluster"] or cluster
            if code["text"] in text:
                code["text"] = text
            elif text not in code["text"]:
                code["text"] = (code["text"] + " " + text).strip()
    return codes


def wege(schritte: list[dict]) -> dict:
    """Prüfschritte, Verzweigungen und zwingende Antworten eines Baums:

        schritte       {"10": "Wurde im Geschäftsvorfall …?", …}
        verzweigungen  {"10": [[true, "20", ""], [false, "500", ""]], …}   Antwort, Folgeschritt, Code
        bedingungen    {"A12": [["10", false], ["500", true]], …}
    """
    # Folgeschritt „6" meint den Schritt „6*"
    genau = {str(_nummer(s["nr"])): s["nr"] for s in schritte}
    fragen: dict[str, str] = {}
    folge: Folge = {}
    for s in schritte:
        nr = s["nr"]
        fragen[nr] = f"{fragen[nr]} {s['frage']}" if nr in fragen else s["frage"]
        for r in s["ergebnisse"]:
            weiter = r["folge"] or ""
            kante = (r["ergebnis"] == "ja", genau.get(weiter, weiter), r["code"] or "")
            if kante not in folge.setdefault(nr, []) or nr.isdigit():
                folge[nr].append(kante)
    return {"schritte": fragen,
            "verzweigungen": {nr: [list(k) for k in kanten] for nr, kanten in folge.items()},
            "bedingungen": notwendige_antworten(min(fragen, key=_nummer), folge)}


def codeliste(e: dict) -> dict[str, dict]:
    """Einträge einer Codeliste. Steht ein Code in zwei Kapiteln verschieden, gilt das erste."""
    codes: dict[str, dict] = {}
    for z in e["eintraege"]:
        name = z.get("Name", "")
        m = _CLUSTER_NAME.match(name)
        code = {"cluster": m[1].capitalize() if m else "", "text": name}
        if z.get("Nutzung"):
            code["nutzung"] = z["Nutzung"]
        spalten = [s for s in z if s.startswith("Bedingung")]
        if werte := [(s, z[s]) for s in spalten if z[s] not in ("", "--")]:
            code["bedingung"] = " | ".join(w if len(spalten) == 1 else f"{s}: {w}" for s, w in werte)
        codes.setdefault(z["Code"], code)
    return codes


def baue(daten: dict) -> tuple[dict, dict]:
    """(Antwortcodes je Kapitel, Wege je EBD) aus den Zwischendaten eines Formatstands. Kapitel ohne
    Codes und ohne Verweis („Derzeit ist für diese Entscheidung kein Entscheidungsbaum notwendig") entfallen."""
    ebds: dict[str, dict] = {}
    pfade: dict[str, dict] = {}
    for key, e in daten["ebd"].items():
        e = e | {"schritte": ohne_platzhalter(e["schritte"])}
        # „NB, entspricht NB der Sparte Strom": die Rolle ist der Teil vor dem Komma
        eintrag = {"titel": e["name"], "rolle": e["rolle"].split(",")[0], "codes": antwortcodes(e["schritte"])}
        if e["schritte"]:
            pfade[key] = wege(e["schritte"])
        elif m := _VERWEIS_EBD.search(" ".join(e["text"])):
            eintrag["verweistAuf"] = m[1]
        else:
            continue
        ebds[key] = eintrag
    for key, e in daten["codelisten"].items():
        eintrag = {"titel": e["name"], "rolle": "", "codes": codeliste(e)}
        text = e.get("text", [])
        if not eintrag["codes"]:
            if not (m := _VERWEIS_LISTE.search(" ".join(text))):
                continue
            eintrag["alias"] = m[1]
        elif hinweise := [t for t in text if t.startswith("Hinweis")]:
            eintrag["hinweis"] = " ".join(hinweise)
        ebds[key] = eintrag
    return ebds, pfade


def lade(stand: str) -> tuple[str, dict, dict] | None:
    """(Quelle, Antwortcodes, Wege) eines Formatstands; None ohne Zwischendaten."""
    datei = ebd_datei(STAENDE[stand])
    if not datei.exists():
        return None
    daten = json.loads(datei.read_text(encoding="utf-8"))
    return daten["dokument"]["datei"], *baue(daten)


def schreibe(codes: dict, pfade: dict) -> None:
    ZIEL_PFADE.write_text(
        "// ebd-pfade.js - Prüfschritte der Entscheidungsbaum-Diagramme (EBD) und die\n"
        "// Wege, auf denen ein Antwortcode erreicht wird.\n"
        "// MASCHINELL ERZEUGT durch werkzeuge/baue_ebd_daten.py aus dem PDF des BDEW-Dokuments.\n"
        "// Je EBD: schritte {Nr: Frage}, verzweigungen {Nr: [[Antwort, Folgeschritt,\n"
        "// Code], ...]} und bedingungen {Code: [[Nr, Antwort], ...]} - letztere sind die\n"
        "// Antworten, die auf JEDEM Weg zu diesem Code gegeben werden.\n"
        + jsdaten.block("ebdPfade", pfade, tiefe=2)
        + "\nif (typeof module !== 'undefined') module.exports = ebdPfade;\n", encoding="utf-8", newline="\n")
    ZIEL_CODES.write_text(
        "// ebd-antwortcodes.js - Antwortcodes der Entscheidungsbaum-Diagramme (EBD).\n"
        "// MASCHINELL ERZEUGT durch werkzeuge/baue_ebd_daten.py aus dem PDF des BDEW-Dokuments\n"
        "// „Entscheidungsbaum-Diagramme und Codelisten für die Antwortnachrichten\".\n"
        "// Je Code: Hinweistext und Cluster (Zustimmung/Ablehnung) laut EBD.\n"
        + jsdaten.block("ebdAntwortcodes", codes, tiefe=3)
        + "\nif (typeof module !== 'undefined') module.exports = ebdAntwortcodes;\n", encoding="utf-8", newline="\n")


def main() -> int:
    codes, pfade = jsdaten.lies_daten(ZIEL_CODES), jsdaten.lies_daten(ZIEL_PFADE)
    referenziert = referenzierte_ebd()
    for stand in STAENDE:
        if not (gelesen := lade(stand)):
            print(f"{stand}: keine Zwischendaten des EBD-Dokuments — unverändert")
            continue
        quelle, ebds, wege_neu = gelesen
        bisher = codes.get(stand, {}).get("ebds", {})
        nur_bisher = sorted(set(bisher) - set(ebds))
        ebds |= {k: bisher[k] for k in nur_bisher}
        wege_neu = {k: w for k, w in wege_neu.items() if k in referenziert}
        wege_neu |= {k: w for k, w in pfade.get(stand, {}).items() if k in nur_bisher}
        if nur_bisher:
            quelle += f" + {len(nur_bisher)} Kapitel aus der vorigen Auswertung (nicht mehr im Dokument: {', '.join(nur_bisher)})"
        codes[stand] = {"quelle": quelle, "ebds": dict(sorted(ebds.items()))}
        pfade[stand] = dict(sorted(wege_neu.items()))
        print(f"{stand}: {len(ebds)} EBD und Codelisten, {sum(len(e['codes']) for e in ebds.values())} Codes, "
              f"{len(wege_neu)} Bäume mit Prüfschritten; {quelle}")
    schreibe(codes, pfade)
    return 0


if __name__ == "__main__":
    sys.exit(main())
