#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
korrigiere_service_bedingungen.py — gleicht die Bedingungstexte der Servicenachrichten
(APERAK, CONTRL) mit dem AHB ab.

Die beiden `_bedingungen.js` stammen aus einem früheren Lauf mit einem fremden
Zellenleser. Bei einigen Bedingungen hat er den Text abgeschnitten oder Inhalt aus der
Nachbartabelle übernommen (APERAK [500]/[501] trugen Teile der Fehlercodeliste, [8]
endete vor „vorhanden."; CONTRL [1]/[3] trugen Spaltenköpfe). Dieses Werkzeug liest die
Bedingungszellen der jüngsten AHB-Fassung je Formatstand und ersetzt NUR den Text
abweichender Einträge; Art und Prüflogik bleiben unverändert.

Aufruf (Arbeitsordner mit `eem/edi_energy_de/<FV>/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/korrigiere_service_bedingungen.py
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

import docx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import ARBEITSORDNER, REPO, file_id  # noqa: E402

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
STAENDE = {"202604": "FV2604", "202610": "FV2610"}
NACHRICHTEN = ("APERAK", "CONTRL")
RE_KOPF = re.compile(r"^\[(\d+)\]\s+(\S.*)$")


def juengstes_ahb(fv: str, typ: str) -> Path | None:
    ordner = ARBEITSORDNER / "eem" / "edi_energy_de" / fv
    kandidaten = sorted(ordner.glob(f"AHB_{typ}_*.docx"))
    return max(kandidaten, key=lambda p: (file_id(p), p.name)) if kandidaten else None


def bedingungen_aus_docx(pfad: Path) -> dict[str, str]:
    """Bedingungstexte aus allen Tabellenzellen: eine Bedingung beginnt mit einem
    Absatz „[nn] …" und läuft bis zum nächsten solchen Absatz oder zum Zellenende."""
    zaehler: dict[str, Counter] = {}
    d = docx.Document(str(pfad))
    for tc in d.element.body.iter(W + "tc"):
        if tc.find(".//" + W + "tbl") is not None:
            continue                                   # nur innerste Zellen
        absaetze = ["".join(t.text or "" for t in p.iter(W + "t")).strip()
                    for p in tc.findall(W + "p")]
        aktuell: list[str] | None = None
        eintraege: list[list[str]] = []
        for a in absaetze:
            m = RE_KOPF.match(a)
            if m:
                aktuell = [m.group(1), m.group(2)]
                eintraege.append(aktuell)
            elif aktuell is not None and a:
                aktuell[1] += " " + a
        for nr, text in eintraege:
            zaehler.setdefault(nr, Counter())[" ".join(text.split())] += 1
    return {nr: max(c.items(), key=lambda kv: (kv[1], len(kv[0])))[0] for nr, c in zaehler.items()}


RE_EINTRAG = re.compile(r'^(\s*"(\d+)":\s*\{\s*text:\s*)("(?:[^"\\]|\\.)*")', re.M)


def korrigiere(datei: Path, texte: dict[str, str]) -> list[str]:
    inhalt = datei.read_text(encoding="utf-8")
    geaendert: list[str] = []

    def ersetze(m: re.Match) -> str:
        nr, alt = m.group(2), json.loads(m.group(3))
        neu = texte.get(nr)
        if not neu or " ".join(alt.split()) == neu:
            return m.group(0)
        geaendert.append(nr)
        return m.group(1) + json.dumps(neu, ensure_ascii=False)

    neu_inhalt = RE_EINTRAG.sub(ersetze, inhalt)
    if geaendert:
        datei.write_text(neu_inhalt, encoding="utf-8")
    return geaendert


def main() -> int:
    for stand, fv in STAENDE.items():
        for typ in NACHRICHTEN:
            ahb = juengstes_ahb(fv, typ)
            datei = REPO / stand / "Servicenachrichten" / typ / "pruef-ids" / "_bedingungen.js"
            if ahb is None or not datei.exists():
                print(f"{stand} {typ}: übersprungen (AHB oder Bedingungsdatei fehlt)")
                continue
            geaendert = korrigiere(datei, bedingungen_aus_docx(ahb))
            print(f"{stand} {typ}: {len(geaendert)} Texte korrigiert {geaendert} (Quelle {ahb.name})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
