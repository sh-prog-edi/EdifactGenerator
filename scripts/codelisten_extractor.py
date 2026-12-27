"""Extrahiert die EDI@Energy-Codelisten (PDF) in maschinenlesbare JS-Codetabellen
für den universellen Validator: _engine/daten/codelisten.js"""
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "werkzeuge"))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

REPO = Path(__file__).resolve().parents[1]
# Arbeitsordner (Ordner oberhalb des Repositorys, siehe werkzeuge/LIESMICH.md),
# überschreibbar per Umgebungsvariable EDIGEN_ARBEITSORDNER.
BASIS = Path(os.environ.get("EDIGEN_ARBEITSORDNER", REPO.parent.parent))
# Ablage wie im Spiegel der Formatwache (quellen.lock.json); der frühere Ort
# <Arbeitsordner>/regelwerk/codelisten wird weiter gefunden.
CL = next((p for p in (BASIS / "wdb/Wissensdatenbank/Wissensdatenbank/regelwerk/codelisten",
                       BASIS / "regelwerk/codelisten") if p.is_dir()),
          BASIS / "wdb/Wissensdatenbank/Wissensdatenbank/regelwerk/codelisten")
ZIEL = REPO / "_engine/daten"
GELESEN = {}   # Präfix -> Dateiname der gelesenen Fassung (für die Quellenangaben)


def _file_id(pfad: Path) -> int:
    m = re.search(r"_(\d+)\.(?:pdf|txt)$", pfad.name)
    return int(m.group(1)) if m else -1


def text(praefix):
    """Text der jüngsten Fassung (höchste fileId) zu „CL_<Liste>_<Version>".

    Die Leser arbeiten auf dem Satz von `pdftotext -layout` (byte-gleich mit den
    bisherigen .txt). Fehlt die .txt zur jüngsten PDF — etwa nach einer Übernahme durch
    die Formatwache —, wird sie hier erzeugt.
    """
    kandidaten = list(CL.glob(f"{praefix}_*.pdf")) + list(CL.glob(f"{praefix}_*.txt"))
    if not kandidaten:
        sys.exit(f"FEHLER: {praefix}_*.pdf/.txt fehlt unter {CL}")
    juengste = max(kandidaten, key=lambda p: (_file_id(p), p.suffix == ".txt"))
    txt = juengste.with_suffix(".txt")
    if not txt.exists():
        if not shutil.which("pdftotext"):
            sys.exit(f"FEHLER: pdftotext fehlt (Paket poppler-utils) — {juengste.name} nicht lesbar")
        subprocess.run(["pdftotext", "-layout", str(juengste), str(txt)], check=True)
    GELESEN[praefix] = txt.stem
    return txt.read_text(encoding="utf-8")


def quelle(name, praefix):
    """„Codeliste der Konfigurationen 1.4 (fileId 12342)"."""
    return f"{name} (fileId {GELESEN[praefix].rsplit('_', 1)[-1]})"

def umbrochene_codes(txt, praefix="9991"):
    """13-stellige Codes, die im PDF-Satz über zwei Zeilen umbrochen sind:
    „9991 00000" am Ende einer Tabellenzelle, „204 0" in der Zeile darunter an derselben
    Spalte (Codeliste der Konfigurationen, Spalte „Produkt-Code"). dreizehner() sieht sie
    nicht — 35 Produkt-Codes der Fassung 1.4 fehlten deshalb (05.12.2026)."""
    kopf = praefix[:4] + " " + "00000"
    zeilen = txt.split("\n")
    codes = set()
    for i in range(len(zeilen) - 1):
        for m in re.finditer(r"(?<!\d)(?<!\d )" + re.escape(kopf) + r"(?=\s{2,}|$)", zeilen[i]):
            spalte = m.start()
            rest = re.match(r"\s{0,3}(\d{3}) (\d)(?!\d)", zeilen[i + 1][max(0, spalte - 1):spalte + 12])
            if rest:
                codes.add(praefix[:4] + "00000" + rest.group(1) + rest.group(2))
    return codes


def dreizehner(txt, praefix):
    """Alle 13-stelligen Codes (ggf. mit Einzel-Leerzeichen gruppiert) mit Präfix."""
    codes = set()
    for m in re.finditer(r"\d(?:\d| \d)*", txt):
        s = m.group().replace(" ", "")
        if len(s) == 13 and s.startswith(praefix):
            codes.add(s)
    return codes

ergebnis = {}

# --- Artikelnummern / Artikel-ID (INVOIC/PRICAT/ORDERS: PIA/LIN 7140) ---------
t = text("CL_Artikelnummern_5.6")
artikel = {}
for line in t.split("\n"):
    m = re.match(r"^(\S.{0,60}?)\s{2,}\d{1,3}\s+(99[79]\d{4}) (\d{5}) (\d)\b", line)
    if m:
        artikel.setdefault(m.group(2) + m.group(3) + m.group(4), m.group(1).strip())
for c in sorted(dreizehner(t, "999") | dreizehner(t, "997")):  # sortiert: stabile Ausgabe
    artikel.setdefault(c, "")
ergebnis["artikelnummern"] = {"quelle": quelle("Codeliste der Artikelnummern und Artikel-ID 5.6", "CL_Artikelnummern_5.6"),
                              "codes": artikel}

# Hierarchische Artikel-IDs ("1-01-1-001 Bezeichnung ... Einheit ... X/--"-Tabellen)
artikel_ids = {}
for line in t.split("\n"):
    # Ab der Fassung vom 19.11.2026 hängen Fußnotenziffern direkt an der ID
    # („4-02-0-01216" = 4-02-0-012, Fußnote 16); ohne (?:\d{1,2})? fehlten diese IDs,
    # und der Validator hätte sie als unbekannt (Fehler) gemeldet.
    m = re.match(r"^\s{0,4}(\d-\d{2}-\d(?:-\d{3})?)(?:\d{1,2})?\s{2,}(\S.*?)(?:\s{2,}(\S.*))?$", line)
    if not m:
        continue
    aid, name, rest = m.group(1), m.group(2).strip(), (m.group(3) or "")
    einheit = ""
    em = re.match(r"^(€/\S+|ct/\S+|%\S*)", rest.strip())
    if em:
        einheit = em.group(1)
    flags = re.findall(r"(?<![\w€/*()])(X|--)(?![\w€/*()])", rest)
    artikel_ids.setdefault(aid, {"name": name, "einheit": einheit, "flags": flags})
ergebnis["artikelIds"] = {"quelle": quelle("Codeliste der Artikelnummern und Artikel-ID 5.6", "CL_Artikelnummern_5.6"),
                          "hinweis": "flags = Codeverwendung/Preisangabe je UTILMD, PRICAT, INVOIC (Spaltenreihenfolge)",
                          "codes": artikel_ids}

# --- OBIS-Kennzahlen (MSCONS/UTILMD/UTILTS: PIA 7140 / RFF) -------------------
t = text("CL_OBIS_2.5c")
obis = sorted(set(re.findall(r"\b\d-(?:\d{1,2}|b):\d{1,3}\.(?:\d{1,3}|[a-z])\.(?:\d{1,3}|[a-z])\b", t)))
ergebnis["obis"] = {"quelle": quelle("Codeliste der OBIS-Kennzahlen und Medien 2.5c", "CL_OBIS_2.5c"),
                    "hinweis": "Platzhalter: b=Bilanzierungsgebiet, e/y=variable Ziffer",
                    "codes": obis}

# --- Konfigurationen (UTILMD: Messprodukte, 9991xxxxxxxxx) --------------------
for name, praefix, titel in [("konfigurationen_202604", "CL_Konfigurationen_1.3c", "Codeliste der Konfigurationen 1.3c"),
                             ("konfigurationen_202610", "CL_Konfigurationen_1.4", "Codeliste der Konfigurationen 1.4")]:
    t = text(praefix)
    ergebnis[name] = {"quelle": quelle(titel, praefix),
                      "codes": sorted(dreizehner(t, "9991") | umbrochene_codes(t, "9991"))}

# --- Lokationsbündelstrukturen (UTILMD: 9992xxxxxxxxx) ------------------------
t = text("CL_Lokationsbuendel_1.0")
ergebnis["lokationsbuendel"] = {"quelle": quelle("Codeliste der Lokationsbündelstrukturen 1.0", "CL_Lokationsbuendel_1.0"),
                                "codes": sorted(dreizehner(t, "9992"))}

# --- Verwendungszwecke (ab 202610, ORDERS/UTILMD PIA DE7143 mit 1131=Z16) -----
t = text("CL_Verwendungszwecke_1.0")
vwz = {}
for line in t.split("\n"):
    m = re.match(r"^\s{1,8}(V\d{2})\s{2,}(\S.*?)(\s{2,}|$)", line)
    if m:
        vwz.setdefault(m.group(1), m.group(2).strip())
ergebnis["verwendungszwecke"] = {"quelle": quelle("Codeliste der Verwendungszwecke 1.0 (gültig ab 202610)", "CL_Verwendungszwecke_1.0"),
                                 "codes": vwz}

# --- Zeitreihentypen (UTILMD CAV DE7111, MSCONS CCI DE7037) --------------------
# Der Code steht in der ersten Spalte, oft allein in der Zeile, und endet teils auf eine Ziffer
# (Überführungszeitreihen SO1, BI2). Bis 27.12.2026 fehlten deshalb 28 Codes.
t = text("CL_Zeitreihentypen_1.1d")
zrt = sorted({m.group(1) for m in re.finditer(r"^ {1,12}([A-ZÄÖÜ]{2}[A-ZÄÖÜ\d])(?= |$)", t[:t.rindex("Änderungshistorie")], re.M)})
ergebnis["zeitreihentypen"] = {"quelle": quelle("Codeliste der Zeitreihentypen 1.1d", "CL_Zeitreihentypen_1.1d"), "codes": zrt}

# --- Temperaturanbieter (UTILMD DE1131) ---------------------------------------
t = text("CL_Temperaturanbieter_1.0i")
temp = {}
for line in t.split("\n"):
    m = re.match(r"^\s{0,4}(ZT\d)\s{2,}(\S.*?)(\s{2,}|$)", line)
    if m:
        temp.setdefault(m.group(1), m.group(2).strip())
ergebnis["temperaturanbieter"] = {"quelle": quelle("Codeliste der Temperaturanbieter 1.0i", "CL_Temperaturanbieter_1.0i"), "codes": temp}

# --- Europäische Ländercodes (NAD DE3207) -------------------------------------
t = text("CL_Laendercodes_1.0")
laender = {}
ohne_plz = set()
for line in t.split("\n"):
    # Spalte „PLZ vorhanden": X oder „-" (Moldawien, Montenegro, Mazedonien). Zeilen mit
    # „-" passten bisher nicht ins Muster — diese drei Länder fehlten in der Liste, und
    # der Validator meldete sie als unbekannten Ländercode (Audit G3, 07.12.2026).
    m = re.match(r"^\s{1,8}([A-Z]{2})\s{2,}(\S.*?)\s{2,}(X|-)\s*$", line)
    if m and m.group(1) not in ("ID",):
        laender.setdefault(m.group(1), m.group(2).strip())
        if m.group(3) == "-":
            ohne_plz.add(m.group(1))
ergebnis["laendercodes"] = {"quelle": quelle("Codeliste der europäischen Ländercodes 1.0", "CL_Laendercodes_1.0"),
                            "codes": laender,
                            "hinweis": "ohnePlz = Länder ohne Postleitzahl (Spalte „PLZ vorhanden“ = „-“), "
                                       "Grundlage der AHB-Bedingung [268]",
                            "ohnePlz": sorted(ohne_plz)}

# --- Standardlastprofile TU München: REGELN (Codes sind NB-individuell) -------
# Die Codes der TU München und des BDEW (SigLinDe) stehen in der letzten Spalte der Tabellen.
t = text("CL_SLP_TUM_1.1")
slp = sorted({m.group(1) for m in re.finditer(r" ([A-Z\d][A-Z\d]\d)[ ]*(?:DE_[A-Z]{3}\d\d[ ]*)?$", t, re.M)}
             & {m.group(0) for m in re.finditer(r"\b(?:[A-Z]{1,2}\d{1,2}|\d[A-Z]\d)\b", t)})
ergebnis["slpRegeln"] = {
    "codes": slp,
    "quelle": "Codeliste der Standardlastprofile nach TU München-Verfahren 1.1 (kons. 22.05.2015)",
    "regeln": {"feld": "SG7 CAV DE7111", "codepflege": {"BDEW": "293", "NB-individuell": "89"},
               "nbCode": {"maxLaenge": 3, "verboteneAnfangszeichen": ["E", "Z", "Y"]}}}

js = ("// codelisten.js - EDI@Energy-Codelisten, maschinell extrahiert\n"
      "// (scripts/codelisten_extractor.py) - nicht von Hand pflegen.\n"
      + jsdaten.block("codelisten", ergebnis, schluesselwort="const") +
      "\nif (typeof module !== 'undefined') module.exports = codelisten;\n")
ZIEL.mkdir(parents=True, exist_ok=True)
(ZIEL / "codelisten.js").write_text(js, encoding="utf-8", newline="\n")
for k, v in ergebnis.items():
    c = v.get("codes", v.get("regeln"))
    n = len(c) if hasattr(c, "__len__") else "-"
    print(f"{k}: {n}")
print("->", ZIEL / "codelisten.js", f"({len(js)//1024} KB)")
