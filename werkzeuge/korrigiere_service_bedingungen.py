#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
korrigiere_service_bedingungen.py — Bedingungskatalog der Servicenachrichten (APERAK, CONTRL)
nach dem AHB des Formatstands.

`_bedingungen.js` führt genau die Bedingungen des AHB aus den Zwischendaten (service_ahb.py;
BDEW_Reader, PDF): Texte werden angeglichen, fehlende Nummern ergänzt, Nummern, die das AHB nicht
(mehr) nennt, entfernt. Art und Prüflogik (`check`) vorhandener Einträge bleiben. Ohne Zwischendaten
bleibt die Datei unverändert.

Entfernt wird nur, was kein Formular des Ordners nennt; sonst bricht das Werkzeug ab, weil dann
Formular und Katalog aus verschiedenen Fassungen stammen.

Aufruf:  python3 werkzeuge/korrigiere_service_bedingungen.py      (nach baue_aperak_regeln, baue_contrl_regeln)
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import service_ahb  # noqa: E402
from ergaenze_bedingungstexte import art_aus_nummer, referenzierte_nummern  # noqa: E402
from spiegel import REPO, STAENDE  # noqa: E402

NACHRICHTEN = ("APERAK", "CONTRL")
RE_KATALOG = re.compile(r"^(?P<kopf>//.*\n)*(?P<anfang>var \w+Bedingungen = \{\n)(?P<rumpf>(?:  \".*\n)*)(?P<ende>\};\n)", re.M)
RE_EINTRAG = re.compile(r'^  "(\d+)": \{ text: ("(?:[^"\\]|\\.)*")(.*)$')


def katalog(inhalt: str, nachricht: str, ahb: dict) -> tuple[str, dict[str, list[str]]]:
    """(neuer Dateitext, {"geändert"/"ergänzt"/"entfernt": Nummern})"""
    m = RE_KATALOG.search(inhalt)
    if not m:
        raise ValueError("Katalog „var …Bedingungen = {…};“ nicht gefunden")
    texte = ahb["bedingungen"]
    bisher = {}
    for zeile in m["rumpf"].splitlines():
        e = RE_EINTRAG.match(zeile)
        if not e:
            raise ValueError(f"Eintrag nicht lesbar: {zeile[:80]}")
        bisher[e[1]] = (json.loads(e[2]), e[3])
    aenderungen = {"geändert": [nr for nr in texte if nr in bisher and bisher[nr][0] != texte[nr]],
                   "ergänzt": [nr for nr in texte if nr not in bisher],
                   "entfernt": [nr for nr in bisher if nr not in texte]}
    zeilen = []
    for nr in sorted(texte, key=int):
        art = "hinweis" if texte[nr].startswith("Hinweis:") else art_aus_nummer(nr)
        rest = bisher[nr][1] if nr in bisher else f', art: "{art}" }},'
        zeilen.append(f'  "{nr}": {{ text: {json.dumps(texte[nr], ensure_ascii=False)}{rest}')
    kopf = (f"// _bedingungen.js ({nachricht}) - Bedingungen des AHB, Quelle: {ahb['meta']['quelle']}.\n"
            "// Texte und Nummern durch werkzeuge/korrigiere_service_bedingungen.py; Prüflogik (check) von Hand.\n")
    neu = kopf + m["anfang"] + "".join(z + "\n" for z in zeilen) + m["ende"]
    return inhalt[:m.start()] + neu + inhalt[m.end():], aenderungen


def main() -> int:
    for stand in STAENDE:
        for nachricht in NACHRICHTEN:
            ordner = REPO / stand / "Servicenachrichten" / nachricht / "pruef-ids"
            datei = ordner / "_bedingungen.js"
            ahb = service_ahb.lade(stand, nachricht)
            if ahb is None or not datei.exists():
                print(f"{stand} {nachricht}: keine Zwischendaten zum AHB — bleibt unverändert")
                continue
            inhalt = datei.read_text(encoding="utf-8")
            try:
                neu, aenderungen = katalog(inhalt, nachricht, ahb)
            except ValueError as e:
                sys.exit(f"FEHLER {datei.relative_to(REPO)}: {e}")
            genutzt = sorted(referenzierte_nummern(ordner / "_form-meta.js") & set(aenderungen["entfernt"]), key=int)
            if genutzt:
                sys.exit(f"FEHLER {stand} {nachricht}: Formular nennt {genutzt}, das AHB ({ahb['meta']['quelle']}) nicht")
            if neu != inhalt:
                datei.write_text(neu, encoding="utf-8", newline="\n")
            print(f"{stand} {nachricht}: {len(ahb['bedingungen'])} Bedingungen"
                  + "".join(f", {art} {', '.join(nrn)}" for art, nrn in aenderungen.items() if nrn)
                  + f" ({ahb['meta']['quelle']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
