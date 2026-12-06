"""Extrahiert aus den BDEW-MIG-docx je (Segment, Datenelement) den BDEW-Status und
das Feldformat (an..35, n..17, ...) sowie je Segment die maximale Wiederholung.
Ergebnis: _engine/daten/mig-formate.js für den universellen Validator."""
import json
import os
import re
import sys
from pathlib import Path

import docx

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import ARBEITSORDNER as BASIS, MIG_MUSTER, STAENDE, mig  # noqa: E402

# Format+Stand -> MIG-Quelldatei: jeweils die jüngste Fassung im Dokumentspiegel
# (werkzeuge/spiegel.py). Fehlerkorrekturen, die die Formatwache ablegt, greifen so
# ohne Code-Änderung; fehlt ein Format im Spiegel, wird es übersprungen (Meldung).
QUELLEN = {stand: {fmt: mig(stand, fmt) for fmt in MIG_MUSTER} for stand in STAENDE}

SEG_RE = re.compile(r"^(UN[A-Z]|[A-Z]{3})$")
DE_RE = re.compile(r"^\d{4}$")
COMP_RE = re.compile(r"^[CS]\d{3}$")
FMT_RE = re.compile(r"^(an|a|n)(\.\.)?\d+$")
ST_RE = re.compile(r"^[MCRDNOX]$")
# Segmentzeile der Strukturtabelle: "0110\t00006" | "DOC" | "M\t1\tM\t1\t1"
ZAEHLER_RE = re.compile(r"^\d{4}(\s+0\d{4})?$")
WDH_RE = re.compile(r"^([MCRDNOX])\s+(\d+)\s+([MCRDNOX])\s+(\d+)\s+(\d+)$")
# Gruppenzeile der Strukturtabelle: "0410 SG8 C D 99999 1 2 Daten der …"
# Zähler | SGn | Status Standard | Status BDEW | MaxWdh … | Ebene (Schachtelungstiefe)
GRUPPE_RE = re.compile(r"^(\d{4})\s+SG(\d+)\s+([MCRDNOX])\s+([MCRDNOX])\s+(\d+)\s+(\d+)\s+(\d+)\b")


def dedup(cells):
    out = []
    for c in cells:
        c = c.strip()
        if not out or out[-1] != c:
            out.append(c)
    return out


def extrahiere(pfad):
    doc = docx.Document(str(pfad))
    formate = {}      # "SEG DE" -> {"st": ..., "fmt": ...}
    maxwdh = {}       # "SEG" -> max. Wiederholung (BDEW)
    gruppen = {}      # "SGn" -> {"ebene", "st", "wdh"} (Segmentgruppen-Hierarchie)
    cur_seg = None
    for t in doc.tables:
        for r in t.rows:
            cells = dedup(c.text.replace("\n", " ").replace("\t", " ") for c in r.cells)
            cells = [re.sub(r"\s+", " ", c).strip() for c in cells]
            cells = [c for c in cells if c != ""] or [""]
            c0 = cells[0]
            for c in cells:
                g = GRUPPE_RE.match(c)
                if g:
                    sg = "SG" + g.group(2)
                    eintrag = {"ebene": int(g.group(7)), "st": g.group(4)}
                    if sg not in gruppen or gruppen[sg]["st"] == "N":
                        gruppen[sg] = eintrag
                    break
            # Segment-Detailblock beginnt: Zelle nur mit Segmentcode
            if SEG_RE.match(c0) and len(cells) <= 2:
                cur_seg = c0
                continue
            # Strukturzeile: Zähler | SEG | 'M 1 M 1 1'
            if ZAEHLER_RE.match(c0) and len(cells) >= 3 and SEG_RE.match(cells[1]):
                m = WDH_RE.match(cells[2])
                if m:
                    seg = cells[1]
                    st_bdew, wdh_bdew = m.group(3), int(m.group(4))
                    if st_bdew != "N":
                        maxwdh[seg] = max(maxwdh.get(seg, 0), wdh_bdew)
                continue
            # DE-/Kompositzeile im Detailblock
            if cur_seg and (DE_RE.match(c0) or COMP_RE.match(c0)):
                if COMP_RE.match(c0):
                    continue  # Komposit-Kopfzeile: nur Komponenten prüfen
                sts = [c for c in cells[1:] if ST_RE.match(c)]
                fms = [c for c in cells[1:] if FMT_RE.match(c)]
                st_bdew = sts[-1] if sts else None
                if st_bdew == "N":
                    eintrag = {"st": "N"}
                else:
                    fmt = fms[-1] if fms else None
                    eintrag = {"st": st_bdew, "fmt": fmt}
                key = f"{cur_seg} {c0}"
                vorh = formate.get(key)
                if vorh:
                    # mehrere Vorkommen: großzügigste Variante bilden
                    if vorh.get("st") == "N" and eintrag.get("st") != "N":
                        formate[key] = eintrag
                    elif eintrag.get("fmt") and vorh.get("fmt") and eintrag["fmt"] != vorh["fmt"]:
                        def zerlege(f):
                            m2 = re.match(r"^(an|a|n)(\.\.)?(\d+)$", f)
                            return (m2.group(1), bool(m2.group(2)), int(m2.group(3)))
                        t1, o1, b1 = zerlege(vorh["fmt"])
                        t2, o2, b2 = zerlege(eintrag["fmt"])
                        typ = "an" if "an" in (t1, t2) or t1 != t2 else t1
                        # unterschiedliche Festlängen bzw. gemischt -> offenes Format
                        offen = o1 or o2 or (b1 != b2)
                        formate[key] = {"st": eintrag.get("st") or vorh.get("st"),
                                        "fmt": f"{typ}{'..' if offen else ''}{max(b1, b2)}"}
                else:
                    formate[key] = eintrag
    return formate, maxwdh, gruppen


if __name__ == "__main__":
    ergebnis = {}
    for stand, quellen in QUELLEN.items():
        ergebnis[stand] = {}
        for fmt, pfad in quellen.items():
            if pfad is None or not pfad.exists():
                print(f"!! fehlt: {stand} {fmt}")
                continue
            formate, maxwdh, gruppen = extrahiere(pfad)
            ergebnis[stand][fmt] = {"quelle": pfad.name, "felder": formate, "maxWdh": maxwdh,
                                    "gruppen": gruppen}
            print(f"{stand} {fmt}: {len(formate)} Feldformate, {len(maxwdh)} Segmente, "
                  f"{len(gruppen)} Gruppen ({pfad.name})")
    ziel = BASIS / "edigen/EdifactGenerator/_engine/daten"
    ziel.mkdir(parents=True, exist_ok=True)
    js = ("// mig-formate.js - BDEW-Feldformate/-Status je Segment+DE aus den MIGs.\n"
          "// Maschinell erzeugt mit scripts/mig_formate_extractor.py - nicht von Hand pflegen.\n"
          "var migFormate = " + json.dumps(ergebnis, ensure_ascii=False, separators=(",", ":")) +
          ";\nif (typeof module !== 'undefined') module.exports = migFormate;\n")
    (ziel / "mig-formate.js").write_text(js, encoding="utf-8")
    print("->", ziel / "mig-formate.js", f"({len(js)//1024} KB)")
