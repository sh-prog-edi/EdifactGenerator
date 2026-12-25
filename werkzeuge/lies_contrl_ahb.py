#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_contrl_ahb.py — Anwendungsfälle, Status und Codes des BDEW-AHB CONTRL;
erzeugt `_engine/daten/contrl-ahb.js`.

Hintergrund (Protokoll Abschnitt 75): Die Codelisten selbst stehen im MIG und
werden von `lies_contrl_fehlercodes.py` gelesen (Abschnitt 74). Der AHB liefert
darüber hinaus die Angaben, die der MIG NICHT enthält:

  1. **Zulässigkeit je Anwendungsfall.** Der AHB führt drei Anwendungsfälle
     nebeneinander — „Empfangsbestätigung", „Syntaxfehlermeldung in der
     Übertragungsdatei" und „Syntaxfehlermeldung in der Nachricht" — und markiert
     je Code mit „X", in welchem davon er verwendet werden darf. Beispiel:
     UCI DE0083 = 7 gilt nur für die Empfangsbestätigung, = 4 nur für die beiden
     Fehlermeldungen. Die DE0085-Codes des UCI gehören ausschließlich zur
     Syntaxfehlermeldung in der ÜBERTRAGUNGSDATEI, die von UCM/UCS/UCD
     ausschließlich zur Syntaxfehlermeldung in der NACHRICHT.
  2. **AHB-Status samt Bedingungen** je Segment/Segmentgruppe/Datenelement
     (z. B. SG2 „Muss [9]", SG2 UCD „Soll [6]", SG1 UCM DE0085 „S [2] ∨ [3]")
     mitsamt den Bedingungstexten ([9] = „Wenn SG1 UCM DE0013 nicht vorhanden.").
  3. Die Bedingungstexte selbst.
  4. **Aussagen des Fließtexts zu einzelnen Fehlercodes** — etwa das ausdrückliche
     Verbot, Code 26 zu senden, wenn der Empfänger die Übertragungsdatei aus selbst
     verursachtem Grund erneut einspielt. Die Anwendung zeigt sie am Befund an.

Grundlage sind die Zwischendaten des jüngsten Formatstands (service_ahb.py; BDEW_Reader,
PDF); beide Formatstände führen denselben AHB CONTRL 1.0. Ohne sie bleibt die Datei.

Aufruf:  python3 werkzeuge/lies_contrl_ahb.py
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
import service_ahb  # noqa: E402

ZIEL = REPO / "_engine" / "daten" / "contrl-ahb.js"


def _fuege_ein(codes: list[dict], neu: list[list[str]], fall: int, anzahl: int) -> None:
    """Codes eines Anwendungsfalls in die gemeinsame Liste, in der Reihenfolge des Dokuments."""
    stelle = 0
    for code, text, _status in neu:
        k = next((i for i, c in enumerate(codes) if c["code"] == code), None)
        if k is None:
            codes.insert(stelle, {"code": code, "text": text, "af": [False] * anzahl})
            k = stelle
        codes[k]["af"][fall] = True
        stelle = k + 1


def lies(ahb: dict) -> dict:
    """Struktur je Segmentgruppe, Segment und Datenelement mit den Angaben aller Anwendungsfälle.

    `af`: Status je Anwendungsfall („Muss [9]", „S [2] ∨ [3]"); bei einem Datenelement, dessen Status
    das AHB nur an den Codes nennt, „X", wenn der Fall mindestens einen Code zulässt."""
    faelle = ahb["anwendungsfaelle"]
    n = len(faelle)
    struktur: dict[tuple, dict] = {}

    def eintrag(sg: str, segment: str = "", de: str = "", nr: int = 0) -> dict:
        return struktur.setdefault((sg, segment, de, nr), {
            "sg": sg, "segment": segment, "de": de, "af": [""] * n, "codes": []})

    for i, fall in enumerate(faelle):
        for s in service_ahb.instanzen(fall):
            sg = s["sg"] or ""
            if sg and s["sgExpr"]:
                eintrag(sg)["af"][i] = s["sgExpr"]
            eintrag(sg, s["seg"])["af"][i] = s["expr"]
            vorkommen: dict[str, int] = {}
            for d in s["des"]:
                nr = vorkommen[d["de"]] = vorkommen.get(d["de"], -1) + 1
                e = eintrag(sg, s["seg"], d["de"], nr)
                e["af"][i] = d["expr"]
                _fuege_ein(e["codes"], d["codes"], i, n)
    hinweise: dict[str, list[str]] = {}
    for h in ahb["fehlercode_hinweise"]:
        hinweise.setdefault(h["code"], []).append(h["text"])
    return {"anwendungsfaelle": [f["name"] for f in faelle], "struktur": list(struktur.values()),
            "bedingungen": ahb["bedingungen"], "hinweise": hinweise, "quelle": ahb["meta"]["quelle"]}


def schreibe(daten: dict) -> None:
    af = daten["anwendungsfaelle"]
    # Nur die Einträge mit Codes sind für das Programm interessant; die reinen
    # Struktur-/Statuszeilen werden separat als Statusliste geführt.
    codelisten: dict[str, dict[str, list]] = {}
    # Codelisten je Vorkommen eines mehrfach geführten DE (UCI DE0007 Absender /
    # Empfänger): die vereinte Liste oben kennt nicht, dass Code 500 beim Empfänger
    # der Empfangsbestätigung nicht vorgesehen ist (AHB CONTRL 1.0, 18.12.2026).
    vorkommen: dict[str, dict[str, list]] = {}
    status: dict[str, dict] = {}
    for eintrag in daten["struktur"]:
        pfad = " ".join(x for x in (eintrag["sg"], eintrag["segment"]) if x)
        if not pfad:
            continue
        schluessel = pfad + (" " + eintrag["de"] if eintrag["de"] else "")
        if any(eintrag["af"]):
            status[schluessel] = [a or b for a, b in zip(status.get(schluessel, [""] * len(af)), eintrag["af"])]
        if eintrag["de"] and eintrag["codes"]:
            vorkommen.setdefault(pfad, {}).setdefault(eintrag["de"], []).append(
                [[c["code"], c["text"], c["af"]] for c in eintrag["codes"]])
        for c in eintrag["codes"]:
            if not eintrag["de"]:
                continue
            ziel = codelisten.setdefault(pfad, {}).setdefault(eintrag["de"], [])
            # Dasselbe DE kann mehrfach vorkommen (UCI DE0007 einmal für den
            # Absender, einmal für den Empfänger). Zulässigkeiten dann vereinen,
            # statt den Code doppelt zu führen.
            vorhanden = next((z for z in ziel if z[0] == c["code"]), None)
            if vorhanden:
                vorhanden[2] = [a or b for a, b in zip(vorhanden[2], c["af"])]
                continue
            ziel.append([c["code"], c["text"], list(c["af"])])

    zeilen = [
        "// _engine/daten/contrl-ahb.js",
        "// " + "-" * 66,
        "// AHB-Angaben zur CONTRL: Zulässigkeit der Codes JE ANWENDUNGSFALL sowie",
        "// AHB-Status und Bedingungen je Segment/Datenelement.",
        "//",
        "// MASCHINELL ERZEUGT aus dem BDEW-AHB CONTRL durch",
        "// werkzeuge/lies_contrl_ahb.py — nicht von Hand pflegen.",
        f"// Quelle: {daten['quelle']}",
        "//",
        "// Ergänzt _engine/daten/uci-fehlercodes.js (Codelisten aus dem MIG): Der MIG",
        "// sagt, WELCHE Codes es je Segment gibt; der AHB sagt, in welchem",
        "// ANWENDUNGSFALL sie verwendet werden dürfen. Beispiel UCI DE0083 — Code 7",
        "// nur in der Empfangsbestätigung, Code 4 nur in den Fehlermeldungen.",
        "// " + "-" * 66,
        "var contrlAhb = {",
        '  "anwendungsfaelle": ' + json.dumps(af, ensure_ascii=False) + ",",
        '  // Codelisten je Segmentpfad und Datenelement:',
        '  //   [code, Bezeichnung, [zulässig je Anwendungsfall …]]',
        '  "codes": {',
    ]
    pfade = sorted(codelisten)
    for pi, pfad in enumerate(pfade):
        zeilen.append(f'    "{pfad}": {{')
        des = codelisten[pfad]
        for di, de in enumerate(sorted(des)):
            eintraege = ",\n".join(
                "        " + json.dumps(e, ensure_ascii=False) for e in des[de]
            )
            komma = "," if di + 1 < len(des) else ""
            zeilen.append(f'      "{de}": [')
            zeilen.append(eintraege)
            zeilen.append(f"      ]{komma}")
        zeilen.append("    }" + ("," if pi + 1 < len(pfade) else ""))
    zeilen.append("  },")
    zeilen.append('  // AHB-Status je Segment/DE UND Anwendungsfall (Muss/Soll/M/S/X,')
    zeilen.append('  // ggf. mit Bedingung; leer = in diesem Anwendungsfall nicht verwendet).')
    zeilen.append('  "status": {')
    schluessel = sorted(status)
    for si, s in enumerate(schluessel):
        komma = "," if si + 1 < len(schluessel) else ""
        zeilen.append(f'    "{s}": ' + json.dumps(status[s], ensure_ascii=False) + komma)
    zeilen.append("  },")
    mehrfach = {p: {d: l for d, l in des.items() if len(l) > 1} for p, des in vorkommen.items()}
    mehrfach = {p: des for p, des in mehrfach.items() if des}
    zeilen.append('  // Codelisten je Vorkommen, wo ein DE im Segment mehrfach steht (Reihenfolge wie im AHB).')
    zeilen.append('  "codesJeVorkommen": ' + json.dumps(mehrfach, ensure_ascii=False) + ",")
    zeilen.append('  // Aussagen des AHB-Fließtexts zu einzelnen Fehlercodes.')
    zeilen.append('  "hinweise": {')
    hin = daten.get("hinweise", {})
    hnum = sorted(hin, key=int)
    for hi, nr in enumerate(hnum):
        komma = "," if hi + 1 < len(hnum) else ""
        zeilen.append(f'    "{nr}": ' + json.dumps(hin[nr], ensure_ascii=False) + komma)
    zeilen.append("  },")
    zeilen.append('  "bedingungen": {')
    bed = daten["bedingungen"]
    nummern = sorted(bed, key=int)
    for bi, nr in enumerate(nummern):
        komma = "," if bi + 1 < len(nummern) else ""
        zeilen.append(f'    "{nr}": ' + json.dumps(bed[nr], ensure_ascii=False) + komma)
    zeilen.append("  }")
    zeilen.append("};")
    zeilen.append("")
    zeilen.append("// Ist `code` an dieser Stelle laut AHB vorgesehen? Rückgabe:")
    zeilen.append("//   { bekannt, anwendungsfaelle: [Namen], text }")
    zeilen.append("// bekannt === false heißt: Der AHB führt den Code an dieser Ebene")
    zeilen.append("// nicht — entweder falsche Ebene oder im Marktprozess nicht vorgesehen.")
    zeilen.append("function contrlAhbZulaessig(code, segmentPfad, de) {")
    zeilen.append('  var liste = ((contrlAhb.codes || {})[segmentPfad] || {})[de || "0085"] || [];')
    zeilen.append("  for (var i = 0; i < liste.length; i++) {")
    zeilen.append("    if (liste[i][0] !== String(code)) continue;")
    zeilen.append("    var namen = [];")
    zeilen.append("    (liste[i][2] || []).forEach(function (ja, k) {")
    zeilen.append("      if (ja && contrlAhb.anwendungsfaelle[k]) namen.push(contrlAhb.anwendungsfaelle[k]);")
    zeilen.append("    });")
    zeilen.append("    return { bekannt: true, anwendungsfaelle: namen, text: liste[i][1] };")
    zeilen.append("  }")
    zeilen.append('  return { bekannt: false, anwendungsfaelle: [], text: "" };')
    zeilen.append("}")
    zeilen.append("")
    zeilen.append('if (typeof module !== "undefined")')
    zeilen.append("  module.exports = { contrlAhb: contrlAhb, contrlAhbZulaessig: contrlAhbZulaessig };")
    zeilen.append("")
    ZIEL.write_text("\n".join(zeilen), encoding="utf-8", newline="\n")


def main() -> int:
    argparse.ArgumentParser(description=__doc__,
                            formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    ahb = service_ahb.juengstes("CONTRL")
    if ahb is None:
        print(f"Keine Zwischendaten zum AHB CONTRL — {ZIEL.name} bleibt unverändert")
        return 0
    daten = lies(ahb)
    mit_codes = [e for e in daten["struktur"] if e["codes"]]
    if len(daten["anwendungsfaelle"]) != 3 or not mit_codes:
        sys.exit(f"FEHLER: AHB CONTRL unvollständig gelesen ({daten['quelle']})")
    schreibe(daten)
    print(f"{daten['quelle']}: {len(daten['anwendungsfaelle'])} Anwendungsfälle, {len(mit_codes)} Datenelemente mit Codes, "
          f"{len(daten['bedingungen'])} Bedingungen, Hinweise zu Code {', '.join(sorted(daten['hinweise'], key=int)) or '—'}")
    print(f"Ziel: {ZIEL.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
