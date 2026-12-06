#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ebd_kette.py — die EBD-Kette in einem Schritt, für pipeline.py und die Formatwache.

Bisher lief sie von Hand: ebd_docx_leser.py blockweise, fuege_ebd_teile.py,
baue_ebd_daten.py. Dieses Werkzeug fasst das zusammen:

1. Je Formatstand die jüngste EBD-DOCX im Spiegel (höchste fileId, wie spiegel.py).
   Ist sie schon verarbeitet (fileId steht in der Quelle von ebd-antwortcodes.js),
   bleibt der Formatstand unverändert — außer mit --erzwingen.
2. Lesen in Blöcken, jeder in einem eigenen Prozess: python-docx gibt den Speicher
   je Schlüssel nicht frei; das ganze Dokument in einem Prozess braucht über 6 GB.
3. Kapitel, die ebdamame nicht als Baum liefert (reine Codelisten S_/G_/GS_),
   liest ebd_codelisten_leser.py aus derselben DOCX (seit 06.12.2026; vorher wurden
   sie aus der vorigen Auswertung übernommen und damit von Hand gepflegt). Nur was
   weder als Baum noch als Codeliste im Dokument steht, wird noch aus der bisherigen
   Auswertung übernommen — es steht im Bericht als „übernommen" (z. B. ein Kapitel,
   das die neue Fassung gestrichen hat, auf das ein AHB aber noch verweist).
4. Schreibt _engine/daten/ebd-antwortcodes.js und ebd-pfade.js; andere Formatstände
   bleiben, wie sie sind.

Aufruf:  python3 werkzeuge/ebd_kette.py [--stand 202610] [--erzwingen]
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from spiegel import ARBEITSORDNER, REPO, SPIEGEL, STAENDE, file_id  # noqa: E402

DATEN = REPO / "_engine" / "daten"
ZIEL_CODES = DATEN / "ebd-antwortcodes.js"
ZIEL_PFADE = DATEN / "ebd-pfade.js"
LESER = Path(__file__).parent / "ebd_docx_leser.py"
BLOCK = 30
GRENZE_JE_BLOCK = 900          # Sekunden


def lade_js(datei: Path) -> dict:
    if not datei.exists():
        return {}
    m = re.search(r"^var\s+\w+\s*=\s*(\{.*\});\s*$", datei.read_text(encoding="utf-8"), re.M | re.S)
    return json.loads(m.group(1)) if m else {}


def js_sicher(rumpf: str) -> str:
    return rumpf.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")


def referenzierte_ebd() -> set[str]:
    """EBD-Nummern, die ein AHB nennt — nur für sie Prüfschritt-Wege.

    STS/AJT DE1131 (Prüfschritt) und AJT DE1082 (REMADV: „Wenn in diesem AJT DE1082 =
    E_0407", Netznutzungsrechnung E_0406/E_0407)."""
    treffer: set[str] = set()
    muster = re.compile(r"^(?:E|S|G|GS)_\d{3,4}$")
    for datei in REPO.rglob("_form-meta.js"):
        if "node_modules" in datei.parts:
            continue
        m = re.search(r"^var\s+\w+\s*=\s*(\{.*\});\s*$", datei.read_text(encoding="utf-8"), re.M | re.S)
        if not m:
            continue
        for eintrag in json.loads(m.group(1)).values():
            for inst in eintrag.get("instanzen", []):
                if inst.get("seg") not in ("STS", "AJT"):
                    continue
                for de in inst.get("des", []):
                    if de.get("de") in ("1131", "1082"):
                        treffer |= {c[0] for c in de.get("codes", []) if muster.match(c[0])}
    return treffer


def anzahl_schluessel(pfad: Path) -> int:
    ergebnis = subprocess.run(
        [sys.executable, "-W", "ignore", "-c",
         "import sys; from pathlib import Path; from ebdamame import get_all_ebd_keys; "
         "print(len(get_all_ebd_keys(Path(sys.argv[1]))))", str(pfad)],
        capture_output=True, text=True, check=True)
    return int(ergebnis.stdout.strip().splitlines()[-1])


def lies_bloecke(stand: str, anzahl: int, tmp: Path) -> tuple[dict, list[str]]:
    ebds: dict[str, dict] = {}
    ohne: set[str] = set()
    fehler: list[str] = []
    for von in range(0, anzahl, BLOCK):
        bis = min(von + BLOCK, anzahl)
        ziel = tmp / f"teil_{von:04d}.json"
        try:
            subprocess.run(
                [sys.executable, "-W", "ignore", str(LESER), "--stand", stand,
                 "--von", str(von), "--bis", str(bis), "--ziel", str(ziel)],
                cwd=ARBEITSORDNER, capture_output=True, text=True, check=True,
                timeout=GRENZE_JE_BLOCK)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as e:
            fehler.append(f"Block {von}-{bis}: {type(e).__name__}")
            continue
        teil = json.loads(ziel.read_text(encoding="utf-8")).get(stand, {})
        ebds.update(teil.get("ebds", {}))
        ohne |= set(teil.get("ohneTabelle", []))
        print(f"   Block {von:3d}-{bis:3d}: {len(teil.get('ebds', {})):3d} EBD", flush=True)
    return {"ebds": ebds, "ohneTabelle": sorted(ohne)}, fehler


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stand")
    ap.add_argument("--erzwingen", action="store_true")
    args = ap.parse_args()

    try:
        import ebd_docx_leser
        import ebd_codelisten_leser
        import ebd_baum_leser
    except ImportError as fehler:
        print(f"WARNUNG: EBD-Kette übersprungen, Paket fehlt ({fehler.name}). "
              "Installation: pip install ebdamame — der EBD-Stand bleibt unverändert.")
        return 0
    codes_alt = lade_js(ZIEL_CODES)
    pfade_alt = lade_js(ZIEL_PFADE)
    referenziert = referenzierte_ebd()
    geaendert = False

    for stand, fv in STAENDE.items():
        if args.stand and stand != args.stand:
            continue
        datei = ebd_docx_leser.waehle_docx(SPIEGEL / fv)
        if not datei:
            print(f"{stand}: keine EBD-DOCX im Spiegel — unverändert")
            continue
        quelle_alt = (codes_alt.get(stand) or {}).get("quelle", "")
        m = re.search(r"_(\d+)\.docx", quelle_alt)
        if m and int(m.group(1)) == file_id(datei) and not args.erzwingen:
            print(f"{stand}: {datei.name} bereits verarbeitet — unverändert")
            continue

        print(f"{stand}: {datei.name} (bisher: {m.group(0)[1:] if m else '—'})", flush=True)
        with tempfile.TemporaryDirectory() as tmp:
            daten, fehler = lies_bloecke(stand, anzahl_schluessel(datei), Path(tmp))
        if fehler:
            print("   ABBRUCH, Blöcke ohne Ergebnis: " + "; ".join(fehler))
            return 1

        alt_ebds = (codes_alt.get(stand) or {}).get("ebds", {})
        ebds, pfade = {}, {}
        for key, e in daten["ebds"].items():
            schritte = e.pop("schritte", None)
            verzweigungen = e.pop("verzweigungen", None)
            bedingungen = e.pop("bedingungen", None)
            ebds[key] = e
            if schritte and bedingungen is not None and (not referenziert or key in referenziert):
                pfade[key] = {"schritte": schritte, "verzweigungen": verzweigungen or {},
                              "bedingungen": bedingungen}
        codelisten = ebd_codelisten_leser.lies(datei)
        neu_cl = 0
        for key, e in codelisten.items():
            if key not in ebds:
                ebds[key] = e
                neu_cl += 1
        # Entscheidungsbäume, an denen ebdamame scheitert (E_0406/E_0407: über 200
        # Zeilen, wechselnde Spaltenzahl) — eigener Tabellenleser, gleiche Wegeanalyse.
        offen_baum = {k for k in daten.get("ohneTabelle", []) if k.startswith("E_") and k not in ebds}
        baeume = ebd_baum_leser.lies_baeume(datei, offen_baum) if offen_baum else {}
        for key, e in baeume.items():
            schritte = e.pop("schritte", None)
            verzweigungen = e.pop("verzweigungen", None)
            bedingungen = e.pop("bedingungen", None)
            ebds[key] = e
            if schritte and (not referenziert or key in referenziert):
                pfade[key] = {"schritte": schritte, "verzweigungen": verzweigungen or {},
                              "bedingungen": bedingungen or {}}
        uebernommen = sorted(k for k in alt_ebds if k not in ebds)
        for key in uebernommen:
            ebds[key] = alt_ebds[key]
        # Wege eines übernommenen Kapitels ebenfalls behalten
        for key in uebernommen:
            if key in (pfade_alt.get(stand) or {}):
                pfade[key] = pfade_alt[stand][key]

        n_codes = sum(len(e["codes"]) for e in ebds.values())
        print(f"   {len(daten['ebds'])} EBD gelesen, {neu_cl} Codelisten gelesen, "
              f"{len(baeume)} Bäume mit eigenem Leser ({', '.join(sorted(baeume)) or '—'}), "
              f"{len(uebernommen)} aus der bisherigen Auswertung übernommen"
              + (f" ({', '.join(uebernommen)})" if uebernommen else "")
              + f", {n_codes} Codes, {len(pfade)} Bäume mit Prüfschritt-Wegen")
        codes_alt[stand] = {
            "quelle": f"{datei.name} (ebdamame + Codelisten-/Baum-Leser)"
                      + (f" + {len(uebernommen)} Kapitel aus der vorigen Auswertung "
                         f"(nicht mehr im Dokument: {', '.join(uebernommen)})" if uebernommen else ""),
            "ebds": dict(sorted(ebds.items())),
        }
        pfade_alt[stand] = dict(sorted(pfade.items()))
        geaendert = True

    if not geaendert:
        return 0
    ZIEL_PFADE.write_text(
        "// ebd-pfade.js - Prüfschritte der Entscheidungsbaum-Diagramme (EBD) und die\n"
        "// Wege, auf denen ein Antwortcode erreicht wird.\n"
        "// Maschinell gelesen mit werkzeuge/ebd_kette.py (ebd_docx_leser.py, Hochfrequenz-\n"
        "// Werkzeug ebdamame) aus der DOCX-Fassung des BDEW-Dokuments.\n"
        "// Je EBD: schritte {Nr: Frage}, verzweigungen {Nr: [[Antwort, Folgeschritt,\n"
        "// Code], ...]} und bedingungen {Code: [[Nr, Antwort], ...]} - letztere sind die\n"
        "// Antworten, die auf JEDEM Weg zu diesem Code gegeben werden.\n"
        "var ebdPfade = " + js_sicher(json.dumps(pfade_alt, ensure_ascii=False, separators=(",", ":")))
        + ";\nif (typeof module !== 'undefined') module.exports = ebdPfade;\n", encoding="utf-8")
    ZIEL_CODES.write_text(
        "// ebd-antwortcodes.js - Antwortcodes der Entscheidungsbaum-Diagramme (EBD).\n"
        "// Maschinell gelesen mit werkzeuge/ebd_kette.py aus dem BDEW-Dokument\n"
        "// „Entscheidungsbaum-Diagramme und Codelisten für die Antwortnachrichten\".\n"
        "// Je Code: Hinweistext und Cluster (Zustimmung/Ablehnung) laut EBD.\n"
        "var ebdAntwortcodes = " + js_sicher(json.dumps(codes_alt, ensure_ascii=False, separators=(",", ":")))
        + ";\nif (typeof module !== 'undefined') module.exports = ebdAntwortcodes;\n", encoding="utf-8")
    print(f"-> {ZIEL_CODES.name}, {ZIEL_PFADE.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
