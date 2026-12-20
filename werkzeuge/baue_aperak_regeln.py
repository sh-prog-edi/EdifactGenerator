#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_aperak_regeln.py — erzeugt die Prüfgrundlagen der beiden APERAK-Anwendungsfälle
je Formatstand spaltengetreu aus dem AHB APERAK:

  <Stand>/Servicenachrichten/APERAK/pruef-ids/_form-meta.js        (Validator)
  <Stand>/Servicenachrichten/APERAK/pruef-ids/APERAK_Anerkennungsmeldung.js
  <Stand>/Servicenachrichten/APERAK/pruef-ids/APERAK_Fehlermeldung.js  (AHB-Übersicht der Seite)

Hintergrund (15.12.2026): Der AHB APERAK führt die beiden Anwendungsfälle in zwei
nebeneinanderliegenden Statusspalten („Fehlermeldung“, „Anerkennungsmeldung“). Der
allgemeine Tabellenleser hat sie nicht getrennt; die Prüfgrundlagen stammten noch aus
dem Erststand (04.08.2026) und waren falsch:
  - 202604: beide Anwendungsfälle identisch, SG2 RFF+AGO/RFF+TN als „Muss“ auch in der
    Fehlermeldung;
  - 202610: alle Statusangaben leer, die Anerkennungsmeldung ohne NAD+MR und SG2 RFF+TN,
    dafür mit SG4/SG5-Fehlersegmenten.
Laut AHB (1.0 und 1.1 gleich) gilt u. a.:
  Anerkennungsmeldung  SG2 RFF+AGO Muss; SG2 RFF+TN Soll [16]
                       [16] Wenn der referenzierte Nachrichtentyp IFTSTA, INSRPT, UTILMD
                            oder UTILTS ist.
  Fehlermeldung        SG2 nur RFF+ACE/DTM+171; SG5 RFF+ACW/RFF+AGO Muss; SG5 RFF+TN
                       Soll [6]; SG5 RFF+Z08 Muss [8] (ERC+Z16).

Zwei Tabellenlayouts:
  AHB 1.0 (FV2604)  Spalten über Tabstopps im Absatz (Fehlermeldung ≈3233, Anerkennung ≈4543)
  AHB 1.1 (FV2610)  geschachtelte Tabelle je Zeile; Spalte aus der x-Position im Raster
                    (Fehlermeldung ab ≈2600, Anerkennungsmeldung ab ≈3900)

Gruppenstatus: Die Zeile „SGn“ vor einem Segment trägt den Status der Gruppe; er wird
als sgExpr an jede Instanz derselben Gruppenwiederholung geschrieben (der Validator
wertet „Soll [16]“ dann als bedingt statt als unbedingtes Muss).

Aufruf:  python3 werkzeuge/baue_aperak_regeln.py [--pruefen] [--ahb STAND=PFAD ...]
         --pruefen: nichts schreiben, nur melden, ob die Dateien aktuell sind (Exit 1 sonst)
         Ohne --ahb: jüngste Fassung je Formatstand aus dem Spiegel (spiegel.py).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

try:
    import docx  # python-docx
except ImportError:  # pragma: no cover
    sys.exit("python-docx fehlt: pip install python-docx")

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import STAENDE, juengste_fassung  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

#: Anwendungsfall -> (Spalte, Prüfidentifikator/Datei, Variablenname der Regeldatei)
FAELLE = {
    "Anerkennungsmeldung": ("A", "APERAK_Anerkennungsmeldung", "ahbRulesAPERAK_Anerkennungsmeldung"),
    "Fehlermeldung": ("F", "APERAK_Fehlermeldung", "ahbRulesAPERAK_Fehlermeldung"),
}

# AHB 1.0: Tabstopps der Statusspalten
TAB_F, TAB_A, TAB_TOL = (3233, 3247), 4543, 40
# AHB 1.1: x-Grenzen im Raster der geschachtelten Tabelle (Twips)
X_F, X_A = 2550, 3880


def _t(el) -> str:
    return "".join((n.text or "") for n in el.iter(W + "t"))


def _norm(s: str) -> str:
    return " ".join(s.split())


# ---- AHB 1.0: Tabstopps ----------------------------------------------------
def _absatz_teile(p) -> list[tuple[int | None, str]]:
    stops = [int(s.get(W + "pos")) for s in p.findall(f"{W}pPr/{W}tabs/{W}tab")
             if s.get(W + "val") != "clear"]
    teile = [""]
    for n in p.iter():
        if n.tag == W + "t":
            teile[-1] += n.text or ""
        elif n.tag == W + "tab" and n.getparent().tag == W + "r":
            teile.append("")
    return [(None if i == 0 else (stops[i - 1] if i - 1 < len(stops) else None), t.strip())
            for i, t in enumerate(teile)]


def _spalte_tab(pos: int | None) -> str | None:
    if pos is None:
        return None
    if any(abs(pos - x) <= TAB_TOL for x in TAB_F):
        return "F"
    if abs(pos - TAB_A) <= TAB_TOL:
        return "A"
    return None


def _posten_10(tc) -> list[dict]:
    """Posten einer Beschreibungszelle (AHB 1.0): je Absatz Code/Name und Status je Spalte.
    Absätze ohne Statusangabe setzen den Namen des vorigen Postens fort."""
    posten: list[dict] = []
    for p in tc.findall(W + "p"):
        teile = _absatz_teile(p)
        rest, st = [], {"F": "", "A": ""}
        for pos, t in teile:
            s = _spalte_tab(pos)
            if s:
                st[s] = _norm(st[s] + " " + t)
            elif t:
                rest.append(t)
        if not rest and not st["F"] and not st["A"]:
            continue
        if posten and not rest:             # umbrochener Statusausdruck („X (([939][14]) ∨“ …)
            for s in ("F", "A"):
                posten[-1][s] = _norm(posten[-1][s] + " " + st[s])
            continue
        if posten and not st["F"] and not st["A"]:
            posten[-1]["name"] = _norm(posten[-1]["name"] + " " + " ".join(rest))
            continue
        posten.append({"text": rest, "F": st["F"], "A": st["A"], "name": ""})
    for po in posten:
        po["code"], po["name"] = _code_und_name(po.pop("text"), po["name"])
    return posten


def _code_und_name(teile: list[str], fortsetzung: str) -> tuple[str, str]:
    if len(teile) >= 2 and re.fullmatch(r"[A-Z0-9]{1,6}", teile[0]):
        return teile[0], _norm(" ".join(teile[1:]) + " " + fortsetzung)
    return "", _norm(" ".join(teile) + " " + fortsetzung)


# ---- AHB 1.1: geschachtelte Tabelle --------------------------------------
def _posten_11(inner) -> list[dict]:
    grid = [int(g.get(W + "w")) for g in inner.find(W + "tblGrid").findall(W + "gridCol")]
    posten = []
    for tr in inner.findall(W + "tr"):
        x, gi = 0, 0
        code, name, st = "", "", {"F": "", "A": ""}
        for tc in tr.findall(W + "tc"):
            gs = tc.find(f"{W}tcPr/{W}gridSpan")
            span = int(gs.get(W + "val")) if gs is not None else 1
            breite = sum(grid[gi:gi + span])
            text = _norm(" ".join(_t(p) for p in tc.iter(W + "p")))
            if text:
                if x >= X_A:
                    st["A"] = _norm(st["A"] + " " + text)
                elif x >= X_F:
                    st["F"] = _norm(st["F"] + " " + text)
                elif 0 < x < 200 and breite <= 700:     # schmale Codespalte
                    code = text
                else:
                    name = _norm(name + " " + text)
            x += breite
            gi += span
        if code or name or st["F"] or st["A"]:
            posten.append({"code": code, "name": name, "F": st["F"], "A": st["A"]})
    return posten


def _links_teile(tc) -> list[str]:
    inner = tc.find(W + "tbl")
    if inner is not None:
        return [_t(c).strip() for c in inner.find(W + "tr").findall(W + "tc") if _t(c).strip()]
    p = tc.find(W + "p")
    if p is None:
        return []
    return [t for _, t in _absatz_teile(p) if t]


def lies_zeilen(pfad: Path) -> list[dict]:
    """Zeilen der Strukturtabelle: art (titel/gruppe/segment/de/fortsetzung) mit Posten."""
    d = docx.Document(str(pfad))
    aus: list[dict] = []
    for t in d.tables:
        if not _t(t._tbl).startswith("EDIFACT Struktur"):
            continue
        for r in t.rows:
            tcs = r._tr.findall(W + "tc")
            if len(tcs) < 2:
                continue
            links = _links_teile(tcs[0])
            if links[:1] == ["EDIFACT Struktur"]:
                continue
            inner = tcs[1].find(W + "tbl")
            posten = _posten_11(inner) if inner is not None else _posten_10(tcs[1])
            beding = _norm(" ".join(_t(p) for p in tcs[2].iter(W + "p"))) if len(tcs) > 2 else ""
            kennung = " ".join(links)
            m = re.fullmatch(r"(?:(SG\d+) )?([A-Z]{3}) (\d{4,5})", kennung)
            if m:
                art = "segment" if len(m.group(3)) == 5 else "de"
                aus.append({"art": art, "sg": m.group(1), "seg": m.group(2), "nr": m.group(3),
                            "posten": posten, "beding": beding})
            elif re.fullmatch(r"SG\d+", kennung):
                aus.append({"art": "gruppe", "sg": kennung, "posten": posten, "beding": beding})
            elif not kennung and posten:
                aus.append({"art": "fortsetzung", "posten": posten})
            elif kennung:                      # Abschnittstitel, ggf. über mehrere Absätze
                aus.append({"art": "titel", "text": _norm(" ".join(_t(p) for p in tcs[0].iter(W + "p")))})
    return aus


# ---- Instanzen je Anwendungsfall ------------------------------------------
def instanzen(zeilen: list[dict], spalte: str) -> list[dict]:
    aus: list[dict] = []
    titel, gruppe, akt = "", {}, None      # gruppe: sg -> aktueller Gruppenstatus
    letzte_de = None
    for z in zeilen:
        if z["art"] == "titel":
            titel = z["text"]
            continue
        if z["art"] == "gruppe":
            st = (z["posten"][0][spalte] if z["posten"] else "")
            if st:
                gruppe[z["sg"]] = st           # neue Gruppenwiederholung
            continue
        if z["art"] == "segment":
            st = z["posten"][0][spalte] if z["posten"] else ""
            akt = None
            letzte_de = None
            if not st:
                continue
            akt = {"sg": z["sg"], "seg": z["seg"], "expr": st, "section": titel, "des": []}
            if z["sg"]:
                akt["sgExpr"] = gruppe.get(z["sg"], "")
            aus.append(akt)
            continue
        if z["art"] in ("de", "fortsetzung") and akt is not None:
            if z["art"] == "de":
                letzte_de = {"de": z["nr"], "name": "", "expr": "", "codes": []}
                akt["des"].append(letzte_de)
            if letzte_de is None:
                continue
            for po in z["posten"]:
                st = po[spalte]
                # Seitenumbruch in einer Codeliste: Namensrest ohne Code und Status
                if (z["art"] == "fortsetzung" and not po["code"] and not po["F"] and not po["A"]
                        and letzte_de["codes"]):
                    letzte_de["codes"][-1][1] = _norm(letzte_de["codes"][-1][1] + " " + po["name"])
                    continue
                if po["code"]:
                    if st:
                        letzte_de["codes"].append([po["code"], po["name"], st])
                        if not letzte_de["expr"]:
                            letzte_de["expr"] = st
                    if not letzte_de["name"]:
                        letzte_de["name"] = po["name"]
                elif z["art"] == "de":
                    letzte_de["name"] = letzte_de["name"] or po["name"]
                    if st:
                        letzte_de["expr"] = st
            # Datenelement ohne Eintrag in dieser Spalte (z. B. BGM 1001 mit nur 312/313)
            if z["art"] == "de" and not letzte_de["expr"] and not letzte_de["codes"]:
                akt["des"].pop()
                letzte_de = None
    # Codes mit genau einem Wert: Name des DE wie in den übrigen Formular-Metas
    for inst in aus:
        for de in inst["des"]:
            if len(de["codes"]) == 1:
                de["name"] = de["codes"][0][1]
    return aus


def form_meta(zeilen: list[dict]) -> dict:
    return {datei: {"beschreibung": label, "instanzen": instanzen(zeilen, spalte)}
            for label, (spalte, datei, _) in FAELLE.items()}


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
    """Grobe Plausibilität — bricht ab, wenn das Layout nicht (mehr) erkannt wird."""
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
        sys.exit(f"FEHLER {stand}: Layout nicht erkannt — " + "; ".join(fehler))


def ziele(ahb_pfade: dict[str, Path]) -> dict[Path, str]:
    aus: dict[Path, str] = {}
    for stand, pfad in ahb_pfade.items():
        zeilen = lies_zeilen(pfad)
        meta = form_meta(zeilen)
        pruefe_kern(stand, meta)
        ordner = REPO / stand / "Servicenachrichten" / "APERAK" / "pruef-ids"
        aus[ordner / "_form-meta.js"] = meta_inhalt(meta, pfad.name)
        for label, (_, datei, variable) in FAELLE.items():
            aus[ordner / f"{datei}.js"] = regel_inhalt(
                stand, label, datei, variable, regel_segmente(meta[datei]["instanzen"]), pfad.name)
    return aus


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pruefen", action="store_true", help="nur prüfen, nichts schreiben")
    ap.add_argument("--ahb", action="append", default=[], metavar="STAND=PFAD",
                    help="AHB-Datei je Formatstand vorgeben (sonst jüngste Fassung im Spiegel)")
    args = ap.parse_args()
    pfade: dict[str, Path] = {}
    for eintrag in args.ahb:
        stand, _, p = eintrag.partition("=")
        pfade[stand] = Path(p)
    for stand in STAENDE:
        if stand not in pfade:
            p = juengste_fassung(stand, "AHB_APERAK_*.docx")
            if p:
                pfade[stand] = p
    if not pfade:
        print("Kein AHB APERAK im Spiegel — übersprungen")
        return 0
    veraltet = 0
    for pfad, text in ziele(pfade).items():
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
