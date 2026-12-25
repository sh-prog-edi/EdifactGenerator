#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_contrl_fehlercodes.py — Codelisten der CONTRL-Servicesegmente (DE0083 „Aktion,
codiert" und DE0085 „Syntax-Fehler, codiert") aus dem BDEW-MIG CONTRL; erzeugt
`_engine/daten/uci-fehlercodes.js`.

Hintergrund (Protokoll Abschnitt 74): Die Datei enthielt bis dahin eine von Hand
gepflegte Teilliste von 12 „gängigen" Codes. Eine real erhaltene negative CONTRL
mit DE0085 = 26 („Duplikat gefunden") lief deshalb ohne Klartext durch — der
Ablehnungs-Abgleich zeigte nur die nackte Zahl. Nach der Projektkonvention müssen
Prüfgrundlagen maschinell aus den Originaldokumenten gelesen werden, nicht kuratiert.

WICHTIG — die Codeliste ist je Segment verschieden: DE0085 führt im UCI-Segment
(Übertragungsdatei-Ebene) andere Codes und andere Erläuterungen als im UCM
(Nachrichtenebene), UCS (Segmentebene) oder UCD (Datenelementebene). Beispiel
Code 26: im UCI „Duplikat einer früher empfangenen ÜBERTRAGUNGSDATEI", im UCM
„Duplikat einer NACHRICHT in der zugrundeliegenden Übertragungsdatei". Deshalb
wird je Segment eine eigene Liste ausgegeben.

Quelle: Zwischendaten des MIG CONTRL (`mig_dokument.json`; BDEW_Reader, PDF) aus dem
jüngsten Formatstand; beide Formatstände führen CONTRL 2.0b. Ohne sie bleibt die Datei.

Ausgabe: _engine/daten/uci-fehlercodes.js mit
  var contrlCodelisten = { "UCI": { "0083": [[code, text], …], "0085": [ … ] }, … }
  var uciFehlercodes0085 = [ … ]   // Vereinigung über alle Segmente (Kompatibilität)

Aufruf:  python3 werkzeuge/lies_contrl_fehlercodes.py
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
import zwischendaten  # noqa: E402
from spiegel import STAENDE  # noqa: E402

ZIEL = REPO / "_engine" / "daten" / "uci-fehlercodes.js"
DATENELEMENTE = ("0083", "0085")


def lies_codelisten(mig: dict) -> dict[str, dict[str, list[list[str]]]]:
    """{Segment: {Datenelement: [[Code, Bezeichnung, Erläuterung]]}}, Codes numerisch sortiert."""
    ergebnis: dict[str, dict[str, list[list[str]]]] = {}
    for segment in mig["segmente"]:
        for element in segment["elemente"]:
            for de in element.get("komponenten", [element]):
                if de["id"] in DATENELEMENTE and de["codes"]:
                    ergebnis.setdefault(segment["segment"], {})[de["id"]] = sorted(de["codes"], key=lambda c: int(c[0]))
    return ergebnis


def schreibe(codelisten: dict[str, dict[str, list[list[str]]]], quelle: str) -> None:
    # Vereinigung aller DE0085-Listen für die bisherige flache API. Bei
    # segmentabhängig abweichendem Text gewinnt die allgemeinste Fassung (UCI,
    # dann UCM/UCS/UCD) — die segmentgenaue Fassung steht in contrlCodelisten.
    flach: dict[str, list[str]] = {}
    for segment in ("UCI", "UCM", "UCS", "UCD"):
        for eintrag in codelisten.get(segment, {}).get("0085", []):
            flach.setdefault(eintrag[0], eintrag[1:])
    flach_liste = [[c] + t for c, t in sorted(flach.items(), key=lambda x: int(x[0]))]

    def js_liste(eintraege: list[list[str]], einzug: str) -> str:
        breite = max((len(json.dumps(e[0], ensure_ascii=False)) for e in eintraege), default=4)
        zeilen = []
        for e in eintraege:
            felder = [f"{json.dumps(e[0], ensure_ascii=False):<{breite}}"]
            felder += [json.dumps(x, ensure_ascii=False) for x in e[1:]]
            zeilen.append(f"{einzug}[{', '.join(felder)}]")
        return ",\n".join(zeilen)

    teile = [
        "// _engine/daten/uci-fehlercodes.js",
        "// " + "-" * 66,
        "// Codelisten der CONTRL-Servicesegmente (UNTDID 0083 „Aktion, codiert" +
        "\" und",
        "// 0085 „Syntax-Fehler, codiert\").",
        "//",
        "// MASCHINELL ERZEUGT aus dem BDEW-MIG CONTRL durch",
        "// werkzeuge/lies_contrl_fehlercodes.py — nicht von Hand pflegen.",
        f"// Quelle: {quelle}",
        "//",
        "// Die Liste ist JE SEGMENT verschieden: DE0085 führt im UCI-Segment",
        "// (Übertragungsdatei-Ebene) andere Codes und Erläuterungen als im UCM",
        "// (Nachricht), UCS (Segment) oder UCD (Datenelement). Beispiel Code 26 —",
        "// UCI: Duplikat einer früher empfangenen ÜBERTRAGUNGSDATEI; UCM: Duplikat",
        "// einer NACHRICHT in der zugrundeliegenden Übertragungsdatei. Wer die",
        "// Ebene kennt (CONTRL-Generator, Ablehnungs-Abgleich), schlägt deshalb",
        "// segmentgenau über contrlCodelisten nach; uciFehlercodes0085 bleibt als",
        "// Vereinigung für die einfache Textanzeige erhalten.",
        "//",
        "// Eintragsformat: [code, Bezeichnung, Erläuterung aus der MIG].",
        "// " + "-" * 66,
        "var contrlCodelisten = {",
    ]
    for segment in sorted(codelisten):
        teile.append(f'  "{segment}": {{')
        des = codelisten[segment]
        for k, de in enumerate(sorted(des)):
            komma = "," if k + 1 < len(des) else ""
            teile.append(f'    "{de}": [')
            teile.append(js_liste(des[de], "      "))
            teile.append(f"    ]{komma}")
        teile.append("  }," if segment != sorted(codelisten)[-1] else "  }")
    teile.append("};")
    teile.append("")
    teile.append("// Vereinigung aller DE0085-Codes (Reihenfolge: numerisch).")
    teile.append("var uciFehlercodes0085 = [")
    teile.append(js_liste(flach_liste, "  "))
    teile.append("];")
    teile.append("")
    teile.append("// Segmentgenauer Nachschlag mit Rückfall auf die Vereinigung.")
    teile.append("// Rückgabe: { text, erlaeuterung, quelle } — quelle ist das Segment,")
    teile.append('// aus dessen Codeliste der Text stammt, "" wenn der Code in der MIG')
    teile.append("// gar nicht geführt wird (dann ist der Absender selbst auffällig).")
    teile.append("function contrlFehlereintrag(code, segment, de) {")
    teile.append("  var suche = function (liste) {")
    teile.append("    for (var i = 0; i < (liste || []).length; i++)")
    teile.append("      if (liste[i][0] === String(code)) return liste[i];")
    teile.append("    return null;")
    teile.append("  };")
    teile.append('  var deKey = de || "0085";')
    teile.append('  var eigen = suche(((contrlCodelisten || {})[segment || ""] || {})[deKey]);')
    teile.append("  if (eigen)")
    teile.append('    return { text: eigen[1], erlaeuterung: eigen[2] || "", quelle: segment };')
    teile.append('  if (deKey === "0085") {')
    teile.append("    var allg = suche(uciFehlercodes0085);")
    teile.append("    if (allg)")
    teile.append('      return { text: allg[1], erlaeuterung: allg[2] || "", quelle: "" };')
    teile.append("  }")
    teile.append('  return { text: "", erlaeuterung: "", quelle: null };')
    teile.append("}")
    teile.append("")
    teile.append("// Kurzform für die reine Textanzeige (bisherige Aufrufform).")
    teile.append("function contrlFehlertext(code, segment, de) {")
    teile.append("  return contrlFehlereintrag(code, segment, de).text;")
    teile.append("}")
    teile.append("")
    teile.append('if (typeof module !== "undefined")')
    teile.append("  module.exports = {")
    teile.append("    contrlCodelisten: contrlCodelisten,")
    teile.append("    uciFehlercodes0085: uciFehlercodes0085,")
    teile.append("    contrlFehlereintrag: contrlFehlereintrag,")
    teile.append("    contrlFehlertext: contrlFehlertext,")
    teile.append("  };")
    teile.append("")
    ZIEL.write_text("\n".join(teile), encoding="utf-8", newline="\n")


def main() -> int:
    argparse.ArgumentParser(description=__doc__,
                            formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    dateien = [zwischendaten.mig_dateien(fv, "mig_dokument").get("CONTRL") for _, fv in sorted(STAENDE.items(), reverse=True)]
    datei = next((d for d in dateien if d), None)
    if datei is None:
        print(f"Keine Zwischendaten zum MIG CONTRL — {ZIEL.name} bleibt unverändert")
        return 0
    mig = json.loads(datei.read_text(encoding="utf-8"))
    codelisten = lies_codelisten(mig)
    if set(codelisten) != {"UCI", "UCM", "UCS", "UCD"}:
        sys.exit(f"FEHLER: Codelisten nur für {', '.join(sorted(codelisten)) or 'kein Segment'} in {mig['quelle']}")
    schreibe(codelisten, mig["quelle"])
    print(f"Quelle : {mig['quelle']}")
    for segment in sorted(codelisten):
        for de, codes in sorted(codelisten[segment].items()):
            print(f"  {segment} DE{de}: {len(codes):>2} Codes  {', '.join(c[0] for c in codes)}")
    print(f"Ziel   : {ZIEL.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
