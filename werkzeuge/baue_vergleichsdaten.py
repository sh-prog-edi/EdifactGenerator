#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_vergleichsdaten.py — Grundlage des Versionsvergleichs (versionsvergleich.html).

Schreibt je Formatstand und Format eine Datei `_engine/daten/vergleich/<Stand>_<Format>.js` mit dem
Inhalt des AHB, wie er im Dokument steht (Segmente, Status, Codes, Bedingungen, Pakete, Seiten) und
den Prozessschritten der Anwendungsübersicht:

    var vergleichsdaten = {
      "quellen":     {"ahb": "UTILMD AHB Strom 2.2 … Stand 19.11.2026", "mig": …, "pid": …},
      "bedingungen": {"1": "Wenn …", "UB1": "([931] ∧ [932] [490]) ⊻ …"},
      "pakete":      {"9P": "[37]"},
      "segmente":    [[Gruppe, Segment, Nr, Abschnitt, Status der Gruppe, Status des Segments,
                       Status im MIG, max. Wiederholung,
                       [[DE, "Element.Komponente", Name, Status, Format, [[Code, Name, Status], …]], …]], …],
      "pruefis":     {"55001": [Name, Richtung, [Nummern in `segmente`], [Seiten], [Prozessschritte]]}
    };

Ein Segment, das in mehreren Prüf-IDs gleich ist, steht einmal in `segmente`. Führt die Zeile des DE
Codes, steht der Status am Code. Prozessschritt: Sequenzdiagramm, Schritt, Aktion, von, an, Sparte,
Reaktion auf, Zuordnungsobjekt, Zuordnung Geschäftsvorfall, erweiterte Zuordnung, Objekteigenschaft.

Dazu `<Stand>_EBD.js` (Prüfschritte, Antwortcodes und Codelisten des EBD-Dokuments) und
`verzeichnis.js` (vorhandene Stände, Formate und Prüf-IDs).

Quelle: `ahbdaten/<FV>/<Prüfi>.json` und `ahbdaten/ebd/<FV>.json`, beide aus den PDF gelesen
(`meta.layout: "pdf"`). Formatstände ohne solche Zwischendaten bleiben unverändert.

Aufruf (Arbeitsordner mit `ahbdaten/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/baue_vergleichsdaten.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jsdaten import kompakt, lies_daten, schreibe  # noqa: E402
from spiegel import ARBEITSORDNER, REPO, STAENDE  # noqa: E402

ZIEL = REPO / "_engine" / "daten" / "vergleich"
VARIABLE, VERZEICHNIS = "vergleichsdaten", "vergleichVerzeichnis"
NACHSATZ = "if (typeof module !== 'undefined') module.exports = {};\n"
KOPF = """// {datei} - Grundlage des Versionsvergleichs: {inhalt}.
// MASCHINELL ERZEUGT durch werkzeuge/baue_vergleichsdaten.py (Aufbau siehe dort) - nicht von Hand pflegen.
"""
SCHRITTFELDER = ("sequenzdiagramm", "prozessschritt", "aktion", "von", "an")
ZUORDNUNG = ("zuordnung_objekt", "zuordnung_geschaeftsvorfall", "erweiterte_zuordnung", "objekteigenschaft")


def text(wert) -> str:
    return " ".join(str(wert or "").split())


def formatname(quelle: dict) -> str:
    sparte = re.search(r"_(Strom|Gas)_", quelle["datei"])
    return quelle["format"] + (f"_{sparte[1].upper()}" if sparte else "")


def segmente(zeilen: list[dict]) -> tuple[list[list], list[int]]:
    """Segmente einer Prüf-ID in der Reihenfolge des AHB und ihre Seiten."""
    ergebnis, seiten, gruppe = [], [], ""
    for z in zeilen:
        de, code = z["data_element"], z["value_pool_entry"]
        status = text(z["ahb_expression"])
        if not z["segment_code"]:
            gruppe = status
        elif de is None:
            ergebnis.append([z["segment_group_key"] or "", z["segment_code"], z["segment_id"] or "", text(z["section_name"]),
                             gruppe, status, z.get("status_mig") or "", z.get("max_wdh") or 0, []])
            seiten.append(z["seite"])
            gruppe = ""
        else:
            elemente = ergebnis[-1][8]
            stelle = ".".join(map(str, z.get("stelle") or []))
            if code is None:
                elemente.append([de, stelle, text(z["name"]), status, z.get("format") or "", []])
            else:
                if not elemente or elemente[-1][:2] != [de, stelle]:
                    elemente.append([de, stelle, "", "", "", []])
                elemente[-1][3] = ""
                elemente[-1][5].append([code, text(z["name"]), status])
    return ergebnis, seiten


def prozessschritte(liste: list[dict]) -> list[list[str]]:
    ergebnis: list[list[str]] = []
    for s in liste:
        sparte = "/".join(n for n, k in (("Strom", "sparte_strom"), ("Gas", "sparte_gas")) if s[k])
        zeile = [*(text(s[k]) for k in SCHRITTFELDER), sparte, text(s["reaktion_auf"]).strip("xX- "), *(text(s[k]) for k in ZUORDNUNG)]
        if zeile not in ergebnis:
            ergebnis.append(zeile)
    return ergebnis


def baue_stand(ordner: Path) -> dict[str, dict]:
    formate: dict[str, dict] = {}
    nummern: dict[str, dict[str, int]] = {}
    for datei in sorted(ordner.glob("*.json")):
        d = json.loads(datei.read_text(encoding="utf-8"))
        if not isinstance(d, dict) or (d.get("meta") or {}).get("layout") != "pdf":
            continue
        q = d["quellen"]
        name = formatname(q["ahb"])
        f = formate.setdefault(name, {
            "quellen": {"ahb": d["meta"]["quelle"], "mig": f"{q['mig']['format']} MIG {q['mig']['version']} Stand {q['mig']['stand']}",
                        "pid": f"Anwendungsübersicht {q['pid']['version']} Stand {q['pid']['stand']}" if "pid" in q else ""},
            "bedingungen": {n: text(t) for n, t in d["bedingungen"].items()},
            "pakete": {n: text(t) for n, t in d["pakete"].items()}, "segmente": [], "pruefis": {}})
        for z in d["lines"]:
            for nr, inhalt in re.findall(r"^\[(UB\d)\] (.*)$", z["conditions"], re.M):
                f["bedingungen"].setdefault(nr, text(inhalt))
        teile, seiten = segmente(d["lines"])
        merker = nummern.setdefault(name, {})
        verweise = []
        for t in teile:
            nr = merker.setdefault(kompakt(t), len(f["segmente"]))
            if nr == len(f["segmente"]):
                f["segmente"].append(t)
            verweise.append(nr)
        f["pruefis"][datei.stem] = [text(d["meta"]["description"]), text(d["meta"]["direction"]), verweise, seiten,
                                    prozessschritte(d["prozessschritte"])]
    return formate


def baue_ebd(datei: Path) -> dict | None:
    if not datei.exists():
        return None
    d = json.loads(datei.read_text(encoding="utf-8"))
    q = d["dokument"]

    def codeliste(e: dict) -> list:
        zeilen = []
        for x in e["eintraege"]:
            code = text(x.get("Code"))
            zeilen.append([code, *(text(v) for k, v in x.items() if k != "Code" and text(v))])
        return [text(e["name"]), [text(a) for a in e["abschnitte"]], zeilen]

    return {
        "quellen": {"ebd": f"EBD und Codelisten {q['version']} Stand {q['stand']}"},
        "ebd": {c: [text(e["name"]), text(e["abschnitt"]), text(e["rolle"]), e["seite"], [text(t) for t in e["text"]],
                    [[text(s["nr"]), text(s["frage"]), [[text(r["ergebnis"]), text(r["folge"]), text(r["code"]), text(r["hinweis"])]
                                                        for r in s["ergebnisse"]]] for s in e["schritte"]]]
                for c, e in sorted(d["ebd"].items())},
        "codelisten": {c: codeliste(e) for c, e in sorted(d["codelisten"].items())},
    }


def main() -> int:
    verzeichnis = lies_daten(ZIEL / "verzeichnis.js", leer={}, name=VERZEICHNIS)
    geaendert = 0

    def sichere(stand: str, name: str, inhalt: str, daten: dict) -> None:
        nonlocal geaendert
        datei = f"{stand}_{name}.js"
        geaendert += schreibe(ZIEL / datei, VARIABLE, daten, KOPF.format(datei=datei, inhalt=inhalt),
                              NACHSATZ.format(VARIABLE), tiefe=2)

    for stand, fv in STAENDE.items():
        formate = baue_stand(ARBEITSORDNER / "ahbdaten" / fv)
        if not formate:
            print(f"{stand}: keine Zwischendaten aus den PDF in ahbdaten/{fv} — unverändert")
            continue
        for name, daten in sorted(formate.items()):
            sichere(stand, name, f"{daten['quellen']['ahb']}", daten)
        eintrag = {"formate": {n: {"ahb": d["quellen"]["ahb"], "pruefis": {p: v[0] for p, v in d["pruefis"].items()}}
                               for n, d in sorted(formate.items())}}
        ebd = baue_ebd(ARBEITSORDNER / "ahbdaten" / "ebd" / f"{fv}.json")
        if ebd:
            sichere(stand, "EBD", ebd["quellen"]["ebd"], ebd)
            eintrag["ebd"] = ebd["quellen"]["ebd"]
        elif "ebd" in verzeichnis.get(stand, {}):
            eintrag["ebd"] = verzeichnis[stand]["ebd"]
        verzeichnis[stand] = eintrag
        print(f"{stand}: {len(formate)} Formate, {sum(len(d['pruefis']) for d in formate.values())} Prüf-IDs, "
              f"{sum(len(d['segmente']) for d in formate.values())} verschiedene Segmente"
              + (f", {len(ebd['ebd'])} EBD, {len(ebd['codelisten'])} Codelisten" if ebd else ", ohne EBD"))
    if verzeichnis:
        geaendert += schreibe(ZIEL / "verzeichnis.js", VERZEICHNIS, dict(sorted(verzeichnis.items())),
                              KOPF.format(datei="verzeichnis.js", inhalt="vorhandene Stände, Formate, Prüf-IDs"),
                              NACHSATZ.format(VERZEICHNIS), tiefe=3)
    print(f"-> {ZIEL.relative_to(REPO)}: {geaendert} Datei(en) geändert")
    return 0


if __name__ == "__main__":
    sys.exit(main())
