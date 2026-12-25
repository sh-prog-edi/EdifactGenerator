"""Extrahiert aus den BDEW-MIG-docx je (Segment, Datenelement) den BDEW-Status und
das Feldformat (an..35, n..17, ...) sowie je Segment die maximale Wiederholung.
Ergebnis: _engine/daten/mig-formate.js für den universellen Validator."""
import json
import re
import sys
from pathlib import Path

import docx

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import ARBEITSORDNER as BASIS, MIG_MUSTER, STAENDE, mig, tabellenfassung_gilt  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from zwischendaten import mig_datei  # noqa: E402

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
    block: dict[str, dict] = {}   # DE-Formate des laufenden Segment-Detailblocks
    je_qual: dict[str, dict] = {} # "SEG QUAL" -> {DE: eintrag}
    beispiel_folgt = False

    def block_abschliessen(qual):
        # Ein Detailblock gilt einem Segment mit festem Qualifier (MIG-Beispiel
        # „LOC+Z16+…"). Seine Formate werden zusätzlich je Qualifier abgelegt.
        if cur_seg and qual and block:
            ziel = je_qual.setdefault(f"{cur_seg} {qual}", {})
            for de, e in block.items():
                ziel[de] = vereinige(ziel.get(de), e)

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
            if beispiel_folgt:
                beispiel_folgt = False
                m_bsp = re.match(r"^([A-Z]{3})\+([A-Z0-9]{1,3})[+:']", c0)
                if m_bsp and m_bsp.group(1) == cur_seg:
                    block_abschliessen(m_bsp.group(2))
                continue
            if c0 == "Beispiel:":
                beispiel_folgt = True
                continue
            # Segment-Detailblock beginnt: Zelle nur mit Segmentcode
            if SEG_RE.match(c0) and len(cells) <= 2:
                cur_seg = c0
                block = {}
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
                if not sts and not fms:
                    continue  # Zählerzeile der Strukturtabelle („0090 SG2 …"), kein DE
                st_bdew = sts[-1] if sts else None
                if st_bdew == "N":
                    eintrag = {"st": "N"}
                else:
                    fmt = fms[-1] if fms else None
                    eintrag = {"st": st_bdew, "fmt": fmt}
                key = f"{cur_seg} {c0}"
                formate[key] = vereinige(formate.get(key), eintrag)
                # zweites Vorkommen desselben DE im Block (CAV DE7110, FII DE3192): das
                # Segmentformat oben fasst beide zusammen; je Qualifier gilt dasselbe
                block[c0] = vereinige(block.get(c0), eintrag)
    # Formate je Qualifier nur dort führen, wo sie vom zusammengefassten Format abweichen
    felder_q = {}
    for seg_q, des in sorted(je_qual.items()):
        seg = seg_q.split()[0]
        for de, e in sorted(des.items()):
            if e != formate.get(f"{seg} {de}"):
                felder_q[f"{seg_q} {de}"] = e
    return formate, maxwdh, gruppen, felder_q


def vereinige(vorh, eintrag):
    """Mehrere Vorkommen eines DE: großzügigste Variante (gemeinsames Format)."""
    if not vorh:
        return eintrag
    if vorh.get("st") == "N" and eintrag.get("st") != "N":
        return eintrag
    if eintrag.get("fmt") and vorh.get("fmt") and eintrag["fmt"] != vorh["fmt"]:
        def zerlege(f):
            m2 = re.match(r"^(an|a|n)(\.\.)?(\d+)$", f)
            return (m2.group(1), bool(m2.group(2)), int(m2.group(3)))
        t1, o1, b1 = zerlege(vorh["fmt"])
        t2, o2, b2 = zerlege(eintrag["fmt"])
        typ = "an" if "an" in (t1, t2) or t1 != t2 else t1
        # unterschiedliche Festlängen bzw. gemischt -> offenes Format
        offen = o1 or o2 or (b1 != b2)
        return {"st": eintrag.get("st") or vorh.get("st"),
                "fmt": f"{typ}{'..' if offen else ''}{max(b1, b2)}"}
    return vorh


def qualifier_codes(seg):
    """Codes des führenden Datenelements (bzw. der ersten Komponente des ersten
    Composite) — der Segment-Qualifier, z. B. NAD DE3035, RFF DE1153, DTM DE2005."""
    elemente = seg.get("elemente") or []
    if not elemente:
        return []
    erstes = elemente[0]
    if erstes.get("art") == "C":
        erstes = (erstes.get("komponenten") or [{}])[0]
    return [c[0] for c in (erstes.get("codes") or []) if re.fullmatch(r"[A-Z0-9]{1,3}", c[0] or "")]


# DE, dessen Code das Segmentlayout neben dem Qualifier unterscheidet; „-" = ohne Code
UNTERSCHEIDER = {"PIA": "7143", "PRI": "5387"}


def unterscheider_codes(seg, de):
    """Codes des ersten Vorkommens von `de` im Segmentlayout ([] ohne Codeliste)."""
    for e in seg.get("elemente") or []:
        for k in (e.get("komponenten") if e.get("art") == "C" else [e]) or []:
            if k.get("id") == de:
                return [c[0] for c in (k.get("codes") or []) if re.fullmatch(r"[A-Z0-9]{1,3}", c[0] or "")]
    return []


def aus_zwischendaten(stand, fmt):
    """Dieselbe Auswertung aus den MIG-Zwischendaten (zwischendaten.mig_datei),
    wenn vorhanden. Liefert (quelle, formate, maxwdh, gruppen, felder_q) oder None."""
    datei = mig_datei(STAENDE[stand], fmt)
    if not datei.exists():
        return None
    mig_ = json.loads(datei.read_text(encoding="utf-8"))
    formate, maxwdh, gruppen, je_qual, je_unter = {}, {}, {}, {}, {}
    for seg in mig_.get("segmente", []):
        tag = seg["tag"]
        if tag == "UNA":
            continue            # Servicezeichen, keine Datenelemente
        if seg.get("status") != "N" and str(seg.get("maxWdh", "")).isdigit():
            maxwdh[tag] = max(maxwdh.get(tag, 0), int(seg["maxWdh"]))
        for ebene, sg in enumerate(seg.get("gruppen") or [], start=1):
            info = (mig_.get("gruppen") or {}).get(sg, {})
            eintrag = {"ebene": ebene, "st": info.get("status", "")}
            if sg not in gruppen or gruppen[sg]["st"] == "N":
                gruppen[sg] = eintrag
        block = {}
        for e in seg.get("elemente", []):
            for k in (e.get("komponenten") if e.get("art") == "C" else [e]) or []:
                eintrag = {"st": "N"} if k.get("status") == "N" else {"st": k.get("status"), "fmt": k.get("format")}
                schluessel = f"{tag} {k['id']}"
                formate[schluessel] = vereinige(formate.get(schluessel), eintrag)
                block[k["id"]] = vereinige(block.get(k["id"]), eintrag)
        # Qualifier des Segments: alle Codes des führenden Datenelements (z. B. PARTIN SG4
        # NAD mit SU, DDM, DEB, Z31 … in EINEM Segmentlayout), dazu der Qualifier des
        # MIG-Beispiels. Bis 21.12.2026 galt nur das Beispiel — für NAD+DEB fehlte damit
        # das Format an..35, und das zusammengefasste an..70 griff (Fachaudit N-03).
        # Das Beispiel-Qualifier und ein Segment mit nur einem Qualifier-Code sind
        # „eigene" Layouts dieses Qualifiers; gemeinsame Layouts mehrerer Qualifier gelten
        # für einen Qualifier nur, wenn er kein eigenes hat (UTILMD RFF+Z32: eigenes an11,
        # nicht das an..33 des gemeinsamen Layouts mit Z18/Z19/Z37).
        codes = qualifier_codes(seg)
        m_bsp = re.match(r"^([A-Z]{3})\+([A-Z0-9]{1,3})[+:']", seg.get("beispiel") or "")
        bsp = m_bsp.group(2) if m_bsp and m_bsp.group(1) == tag else None
        if len(codes) == 1:
            eigen = set(codes)
        elif not codes and bsp:
            eigen = {bsp}
        else:
            eigen = set()
        for q in set(codes) | eigen | ({bsp} if bsp else set()):
            art = "eigen" if q in eigen else "gemeinsam"
            ziel = je_qual.setdefault(f"{tag} {q}", {}).setdefault(art, {})
            for de, e in block.items():
                ziel[de] = vereinige(ziel.get(de), e)
            # Unterscheider: Code eines weiteren DE bestimmt das Layout (PIA DE7143:
            # Z11 → DE7140 n13, SRW → an..35; PRI DE5387: Z01 → DE5284 n1, ohne → n..9).
            # Schlüssel „<Seg> <Qualifier>#<Code> <DE>" (Fachaudit 2, F2-05).
            ude = UNTERSCHEIDER.get(tag)
            for uc in (unterscheider_codes(seg, ude) if ude else []) or (["-"] if ude else []):
                ziel_u = je_unter.setdefault(f"{tag} {q}#{uc}", {})
                for de, e in block.items():
                    ziel_u[de] = vereinige(ziel_u.get(de), e)
    felder_q = {}
    for seg_q, arten in sorted(je_qual.items()):
        tag = seg_q.split()[0]
        des = dict(arten.get("gemeinsam", {}))
        des.update(arten.get("eigen", {}))
        for de, e in sorted(des.items()):
            if e != formate.get(f"{tag} {de}"):
                felder_q[f"{seg_q} {de}"] = e
    for seg_u, des in sorted(je_unter.items()):
        tag, qu = seg_u.split()
        q = qu.split("#")[0]
        for de, e in sorted(des.items()):
            basis = felder_q.get(f"{tag} {q} {de}") or formate.get(f"{tag} {de}")
            if e != basis:
                felder_q[f"{seg_u} {de}"] = e
    return mig_.get("quelle", datei.name), formate, maxwdh, gruppen, felder_q


if __name__ == "__main__":
    ergebnis = {}
    bisher = jsdaten.lies_daten(BASIS / "edigen/EdifactGenerator/_engine/daten/mig-formate.js", name="migFormate")
    for stand, quellen in QUELLEN.items():
        ergebnis[stand] = {}
        for fmt, pfad in quellen.items():
            zwischen = aus_zwischendaten(stand, fmt)
            if zwischen:
                quelle, formate, maxwdh, gruppen, felder_q = zwischen
                ergebnis[stand][fmt] = {"quelle": quelle, "felder": formate, "felderQ": felder_q,
                                        "maxWdh": maxwdh, "gruppen": gruppen}
                print(f"{stand} {fmt}: {len(formate)} Feldformate, {len(felder_q)} je Qualifier, "
                      f"{len(maxwdh)} Segmente, {len(gruppen)} Gruppen (Zwischendaten)")
                continue
            if pfad is None or not pfad.exists():
                print(f"!! fehlt: {stand} {fmt}")
                continue
            alt = bisher.get(stand, {}).get(fmt)
            if alt and not tabellenfassung_gilt(pfad.name, alt.get("quelle")):
                ergebnis[stand][fmt] = alt
                print(f"{stand} {fmt}: beibehalten ({alt.get('quelle')}; {pfad.name} nicht jünger)")
                continue
            formate, maxwdh, gruppen, felder_q = extrahiere(pfad)
            # felderQ: „SEG QUAL DE" -> Format, wo das MIG je Qualifier abweicht
            # (LOC+Z16 DE3225 an11, LOC+Z18 n11 …); felder: zusammengefasst je SEG DE
            ergebnis[stand][fmt] = {"quelle": pfad.name, "felder": formate, "felderQ": felder_q,
                                    "maxWdh": maxwdh, "gruppen": gruppen}
            print(f"{stand} {fmt}: {len(formate)} Feldformate, {len(felder_q)} je Qualifier, "
                  f"{len(maxwdh)} Segmente, {len(gruppen)} Gruppen ({pfad.name})")
    ziel = BASIS / "edigen/EdifactGenerator/_engine/daten"
    ziel.mkdir(parents=True, exist_ok=True)
    js = ("// mig-formate.js - BDEW-Feldformate/-Status je Segment+DE aus den MIGs.\n"
          "// Maschinell erzeugt mit scripts/mig_formate_extractor.py - nicht von Hand pflegen.\n"
          + jsdaten.block("migFormate", ergebnis, tiefe=2) +
          "\nif (typeof module !== 'undefined') module.exports = migFormate;\n")
    (ziel / "mig-formate.js").write_text(js, encoding="utf-8", newline="\n")
    print("->", ziel / "mig-formate.js", f"({len(js)//1024} KB)")
