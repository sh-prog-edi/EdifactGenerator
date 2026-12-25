#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_aperak_regeln.py — erzeugt die Prüfgrundlagen der beiden APERAK-Anwendungsfälle
je Formatstand spaltengetreu aus dem AHB APERAK:

  <Stand>/Servicenachrichten/APERAK/pruef-ids/_form-meta.js        (Validator)
  <Stand>/Servicenachrichten/APERAK/pruef-ids/APERAK_Anerkennungsmeldung.js
  <Stand>/Servicenachrichten/APERAK/pruef-ids/APERAK_Fehlermeldung.js  (AHB-Übersicht der Seite)

Grundlage sind die Zwischendaten des AHB APERAK (service_ahb.py; BDEW_Reader, PDF). Ohne
sie bleiben die Dateien des Formatstands unverändert. Laut AHB (1.0 und 1.1 gleich) gilt u. a.:
  Anerkennungsmeldung  SG2 RFF+AGO Muss; SG2 RFF+TN Soll [16]
                       [16] Wenn der referenzierte Nachrichtentyp IFTSTA, INSRPT, UTILMD
                            oder UTILTS ist.
  Fehlermeldung        SG2 nur RFF+ACE/DTM+171; SG5 RFF+ACW/RFF+AGO Muss; SG5 RFF+TN
                       Soll [6]; SG5 RFF+Z08 Muss [8] (ERC+Z16).

Gruppenstatus: Die Zeile „SGn“ vor einem Segment trägt den Status der Gruppe; er wird
als sgExpr an jede Instanz derselben Gruppenwiederholung geschrieben (der Validator
wertet „Soll [16]“ dann als bedingt statt als unbedingtes Muss).

Aufruf:  python3 werkzeuge/baue_aperak_regeln.py [--pruefen]
         --pruefen: nichts schreiben, nur melden, ob die Dateien aktuell sind (Exit 1 sonst)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import STAENDE  # noqa: E402
import service_ahb  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

#: Anwendungsfall -> (Prüfidentifikator/Datei, Variablenname der Regeldatei)
FAELLE = {
    "Anerkennungsmeldung": ("APERAK_Anerkennungsmeldung", "ahbRulesAPERAK_Anerkennungsmeldung"),
    "Fehlermeldung": ("APERAK_Fehlermeldung", "ahbRulesAPERAK_Fehlermeldung"),
}


def form_meta(stand: str, ahb: dict) -> dict:
    faelle = {f["name"]: f for f in ahb["anwendungsfaelle"]}
    if fehlend := [label for label in FAELLE if label not in faelle]:
        sys.exit(f"FEHLER {stand}: Anwendungsfall fehlt im AHB: {', '.join(fehlend)} (vorhanden: {', '.join(faelle)})")
    return {datei: {"beschreibung": label, "instanzen": service_ahb.instanzen(faelle[label])}
            for label, (datei, _) in FAELLE.items()}


def _qual(inst: dict) -> str:
    for de in inst["des"]:
        if len(de["codes"]) == 1 and de["de"] in ("1153", "2005", "3035", "4451", "1001", "0065"):
            return "+" + de["codes"][0][0]
    return ""


def regel_segmente(insts: list[dict]) -> list[dict]:
    segs, ids = [], {}
    for inst in insts:
        wirksam = inst["expr"]
        g = inst.get("sgExpr") or ""
        if g and re.match(r"^(Soll|Kann|Muss \[)", g) and inst["expr"] == "Muss":
            wirksam = g                     # Gruppe bestimmt die Pflicht
        kopf = wirksam.split(" ")[0]
        status = {"Muss": "Muss" if wirksam == "Muss" else "Muss-bedingt",
                  "Soll": "Bedingt", "Kann": "Kann"}.get(kopf, kopf)
        q = _qual(inst)
        basis = inst["seg"] + q.replace("+", "_")
        ids[basis] = ids.get(basis, 0) + 1
        eintrag = {"id": basis + (f"_{ids[basis]}" if ids[basis] > 1 else ""),
                   "name": f"{(inst['sg'] + ' ') if inst['sg'] else ''}{inst['seg']}{q}: {inst['section']}",
                   "status": status}
        if wirksam != "Muss":
            eintrag["rule"] = wirksam
            nrn = re.findall(r"\[(\d+)\]", wirksam)
            if nrn:
                eintrag["bedingungen"] = nrn
        segs.append(eintrag)
    return segs


def regel_inhalt(stand: str, label: str, datei: str, variable: str, segs: list[dict], quelle: str) -> str:
    zeilen = [
        f"// {datei}.js - {label}",
        f"// Segmentregeln für Prüf-ID {datei} (APERAK AHB, Formatstand {stand}).",
        f"// MASCHINELL ERZEUGT durch werkzeuge/baue_aperak_regeln.py (Quelle: {quelle}).",
        "// Spalte „" + label + "“ des AHB; nicht von Hand pflegen.",
        f"const {variable} = {{",
        f"    pruefidentifikator: {json.dumps(datei, ensure_ascii=False)},",
        f"    bezeichnung: {json.dumps(label, ensure_ascii=False)},",
        "    segments: [",
        ",\n".join("        " + json.dumps(s, ensure_ascii=False) for s in segs),
        "    ]",
        "};",
        "",
        f"if (typeof module !== 'undefined') module.exports = {variable};",
        "",
    ]
    return "\n".join(zeilen)


def meta_inhalt(meta: dict, quelle: str) -> str:
    return ("// _form-meta.js - Formular-Meta (für den universellen Validator; die\n"
            "// APERAK-Generatorseite nutzt die Regeldateien APERAK_*.js).\n"
            f"// MASCHINELL ERZEUGT durch werkzeuge/baue_aperak_regeln.py (Quelle: {quelle}),\n"
            "// Spalten Fehlermeldung/Anerkennungsmeldung getrennt — nicht von Hand pflegen.\n"
            + jsdaten.block("formMeta", meta) + "\n")


def pruefe_kern(stand: str, meta: dict) -> None:
    """Grobe Plausibilität — bricht ab, wenn das AHB unvollständig gelesen ist."""
    def sig(datei):
        return [(i["sg"], i["seg"] + _qual(i), i["expr"], i.get("sgExpr", ""))
                for i in meta[datei]["instanzen"]]
    a, f = sig("APERAK_Anerkennungsmeldung"), sig("APERAK_Fehlermeldung")
    erwartet = [
        (a, ("SG2", "RFF+TN", "Muss", "Soll [16]"), True),
        (a, ("SG2", "RFF+AGO", "Muss", "Muss"), True),
        (a, (None, "BGM+312", "Muss", ""), False),
        (f, ("SG5", "RFF+TN", "Muss", "Soll [6]"), True),
        (f, ("SG5", "RFF+AGO", "Muss", "Muss"), True),
        (f, ("SG5", "RFF+Z08", "Muss", "Muss [8]"), True),
    ]
    fehler = [f"{e} fehlt" for liste, e, _ in erwartet if e not in liste]
    if any(i[1].startswith("ERC") for i in a):
        fehler.append("Anerkennungsmeldung enthält ERC")
    if any(i[0] == "SG2" and i[1] in ("RFF+TN", "RFF+AGO") for i in f):
        fehler.append("Fehlermeldung enthält SG2 RFF+TN/AGO")
    erc = [i for i in meta["APERAK_Fehlermeldung"]["instanzen"] if i["seg"] == "ERC"]
    if not erc or len(erc[0]["des"][0]["codes"]) < 20:
        fehler.append("ERC-Codeliste unvollständig")
    if fehler:
        sys.exit(f"FEHLER {stand}: AHB unvollständig — " + "; ".join(fehler))


def ziele() -> dict[Path, str]:
    aus: dict[Path, str] = {}
    for stand in STAENDE:
        ahb = service_ahb.lade(stand, "APERAK")
        if ahb is None:
            print(f"{stand}: keine Zwischendaten zum AHB APERAK — bleibt unverändert")
            continue
        quelle = ahb["meta"]["quelle"]
        meta = form_meta(stand, ahb)
        pruefe_kern(stand, meta)
        ordner = REPO / stand / "Servicenachrichten" / "APERAK" / "pruef-ids"
        aus[ordner / "_form-meta.js"] = meta_inhalt(meta, quelle)
        for label, (datei, variable) in FAELLE.items():
            aus[ordner / f"{datei}.js"] = regel_inhalt(
                stand, label, datei, variable, regel_segmente(meta[datei]["instanzen"]), quelle)
    return aus


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pruefen", action="store_true", help="nur prüfen, nichts schreiben")
    args = ap.parse_args()
    veraltet = 0
    for pfad, text in ziele().items():
        alt = pfad.read_text(encoding="utf-8").replace("\r\n", "\n") if pfad.exists() else None
        rel = pfad.relative_to(REPO)
        if alt == text:
            print(f"aktuell     {rel}")
            continue
        veraltet += 1
        if args.pruefen:
            print(f"VERALTET    {rel}")
        else:
            pfad.write_text(text, encoding="utf-8", newline="\n")
            print(f"geschrieben {rel}")
    if args.pruefen and veraltet:
        print("Abhilfe: python3 werkzeuge/baue_aperak_regeln.py")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
