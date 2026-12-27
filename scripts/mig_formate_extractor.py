"""Ermittelt aus den MIG-Zwischendaten (ahbdaten/) je (Segment, Datenelement) den BDEW-Status und
das Feldformat (an..35, n..17, ...) sowie je Segment die maximale Wiederholung.
Ergebnis: _engine/daten/mig-formate.js für den universellen Validator."""
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import ARBEITSORDNER as BASIS, MIG_FORMATE, STAENDE  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from zwischendaten import mig_datei  # noqa: E402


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
    Composite) — der Segment-Qualifier, z. B. NAD DE3035, RFF DE1153, DTM DE2005.
    LIN beginnt mit der Positionsnummer, dort unterscheidet DE1229 (ORDERS LIN+1+Z79)."""
    elemente = seg.get("elemente") or []
    if seg["tag"] == "LIN":
        elemente = [e for e in elemente if e.get("id") == "1229"]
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
    """Auswertung eines MIG (zwischendaten.mig_datei): (quelle, formate, maxwdh, gruppen, felder_q);
    None, wenn die Zwischendaten fehlen."""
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
    for stand in STAENDE:
        ergebnis[stand] = {}
        for fmt in MIG_FORMATE:
            zwischen = aus_zwischendaten(stand, fmt)
            if zwischen:
                # felderQ: „SEG QUAL DE" -> Format, wo das MIG je Qualifier abweicht
                # (LOC+Z16 DE3225 an11, LOC+Z18 n11 …); felder: zusammengefasst je SEG DE
                quelle, formate, maxwdh, gruppen, felder_q = zwischen
                ergebnis[stand][fmt] = {"quelle": quelle, "felder": formate, "felderQ": felder_q,
                                        "maxWdh": maxwdh, "gruppen": gruppen}
                print(f"{stand} {fmt}: {len(formate)} Feldformate, {len(felder_q)} je Qualifier, "
                      f"{len(maxwdh)} Segmente, {len(gruppen)} Gruppen")
            elif alt := bisher.get(stand, {}).get(fmt):
                ergebnis[stand][fmt] = alt
                print(f"{stand} {fmt}: keine Zwischendaten, beibehalten ({alt.get('quelle')})")
            else:
                print(f"!! fehlt: {stand} {fmt}")
    ziel = BASIS / "edigen/EdifactGenerator/_engine/daten"
    ziel.mkdir(parents=True, exist_ok=True)
    js = ("// mig-formate.js - BDEW-Feldformate/-Status je Segment+DE aus den MIGs.\n"
          "// Maschinell erzeugt mit scripts/mig_formate_extractor.py - nicht von Hand pflegen.\n"
          + jsdaten.block("migFormate", ergebnis, tiefe=2) +
          "\nif (typeof module !== 'undefined') module.exports = migFormate;\n")
    (ziel / "mig-formate.js").write_text(js, encoding="utf-8", newline="\n")
    print("->", ziel / "mig-formate.js", f"({len(js)//1024} KB)")
