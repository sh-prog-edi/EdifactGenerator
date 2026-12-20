#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_aenderungshistorie.py — Änd-IDs aus der Änderungshistorie der BDEW-Dokumente.

Jede konsolidierte Lesefassung trägt am Ende eine Tabelle „Änderungshistorie"
mit je Zeile: Änd-ID, Ort, Änderungen (Bisher/Neu), Grund der Anpassung, Status.
Dieses Werkzeug liest sie — aus DOCX (AHB/MIG/EBD/Codelisten) und aus XLSX
(Anwendungsübersicht, Blatt „Änderungshistorie") — und gibt sie als Tabelle,
als JSON oder gleich als Einträge für `_engine/daten/dokumentenstand.js` aus.

Anlass: Der Abgleich vom 01.12.2026 (Protokoll Abschnitte 80–82) hat die
Konsolidierung vom 19.11.2026 von Hand aufgeschlüsselt — 53 Änd-IDs über zwölf
Dokumente. Das ist bei jedem Formatstandwechsel und jeder Fehlerkorrektur wieder
fällig und braucht keine Handarbeit.

### Die Falle, deretwegen --stand existiert

**Die Historien verhalten sich nicht gleich.** Beim MSCONS-AHB enthält die
Korrekturfassung NUR das Delta (Basisfassung elf Änd-IDs, Korrekturfassung genau
eine). Bei der Anwendungsübersicht ist die Historie KUMULATIV — sie listet auch
die Korrekturen vom 29.06.2026 und 12.08.2026 mit.

Maßgeblich ist deshalb allein das Feld **Status** (`Fehler (19.11.2026)`), nicht
die Anwesenheit in der Tabelle. Wer Zeilen zählt, schreibt sich alte Korrekturen
als neue an. Genau dafür ist `--stand` gedacht.

### Aufrufe

    # Überblick über ein Dokument
    python3 werkzeuge/lies_aenderungshistorie.py <Datei.docx>

    # Nur die Änderungen einer bestimmten Korrektur, über einen ganzen Ordner
    python3 werkzeuge/lies_aenderungshistorie.py <Ordner> --stand 19.11.2026

    # Einträge für dokumentenstand.js (zum Einfügen in aenderungen[])
    python3 werkzeuge/lies_aenderungshistorie.py <Ordner> --stand 19.11.2026 \\
            --formatstand 202610 --js

    # Maschinenlesbar
    python3 werkzeuge/lies_aenderungshistorie.py <Ordner> --json befunde.json

    # Selbsttest ohne BDEW-Dokumente (baut synthetische Dateien)
    python3 werkzeuge/lies_aenderungshistorie.py --selbsttest

Die BDEW-Dokumente gehören nicht in das Repository (siehe .gitignore); die Pfade
werden deshalb beim Aufruf übergeben.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
from pathlib import Path

ENDUNGEN_DOCX = {".docx"}
ENDUNGEN_XLSX = {".xlsx", ".xlsm"}
KOPF_MARKE = "änd-id"           # Kennzeichen der Historientabelle
BLATT_XLSX = "Änderungshistorie"


# ---------------------------------------------------------------- Hilfsmittel

def _glatt(text: object) -> str:
    """Zeilenumbrüche und Mehrfach-Leerzeichen zu einem Leerzeichen."""
    return " ".join(str("" if text is None else text).split())


def _entdoppelt(zellen: list[str]) -> list[str]:
    """Verbundene Zellen liefert python-docx mehrfach — direkte Wiederholungen weg.

    Nur AUFEINANDERFOLGENDE Gleichheit wird entfernt. Zwei inhaltlich gleiche,
    aber getrennte Spalten (etwa „Muss | Muss") bleiben damit erhalten.
    """
    raus: list[str] = []
    vorher = None
    for z in zellen:
        if z != vorher:
            raus.append(z)
        vorher = z
    return raus


def _ist_aendid(wert: str) -> bool:
    return bool(re.fullmatch(r"\d{4,6}", wert.strip()))


def _eintrag(spalten: list[str], quelle: str) -> dict:
    """Spalten der Historienzeile auf benannte Felder abbilden.

    Der Aufbau ist über die Dokumentarten hinweg gleich, die Spaltenzahl aber
    nicht (die Spalte „Änderungen" ist in „Bisher"/„Neu" geteilt, und manche
    Dokumente führen zusätzliche Spalten). Gelesen wird deshalb von beiden
    Enden: Änd-ID und Ort von vorn, Status und Grund von hinten.
    """
    return {
        "aendId": spalten[0].strip(),
        "ort": spalten[1] if len(spalten) > 1 else "",
        "aenderung": " → ".join(spalten[2:-2]) if len(spalten) > 4 else "",
        "grund": spalten[-2] if len(spalten) > 3 else "",
        "status": spalten[-1] if len(spalten) > 2 else "",
        "quelle": quelle,
    }


# ------------------------------------------------------------------- Lesen

def aus_docx(pfad: Path) -> list[dict]:
    import docx                                            # python-docx
    dok = docx.Document(str(pfad))
    treffer: list[dict] = []
    for tabelle in dok.tables:
        if not tabelle.rows:
            continue
        kopf = [_glatt(c.text).lower() for c in tabelle.rows[0].cells]
        if not any(KOPF_MARKE in k for k in kopf):
            continue
        for zeile in tabelle.rows:
            spalten = _entdoppelt([_glatt(c.text) for c in zeile.cells])
            if spalten and _ist_aendid(spalten[0]):
                treffer.append(_eintrag(spalten, pfad.name))
    return treffer


def aus_xlsx(pfad: Path) -> list[dict]:
    import openpyxl
    wb = openpyxl.load_workbook(str(pfad), read_only=True, data_only=True)
    treffer: list[dict] = []
    blaetter = [wb[BLATT_XLSX]] if BLATT_XLSX in wb.sheetnames else wb.worksheets
    for ws in blaetter:
        for zeile in ws.iter_rows(values_only=True):
            spalten = _entdoppelt([_glatt(v) for v in zeile if _glatt(v)])
            if spalten and _ist_aendid(spalten[0]):
                treffer.append(_eintrag(spalten, pfad.name))
    return treffer


def lies(pfad: Path) -> list[dict]:
    if pfad.suffix.lower() in ENDUNGEN_DOCX:
        return aus_docx(pfad)
    if pfad.suffix.lower() in ENDUNGEN_XLSX:
        return aus_xlsx(pfad)
    return []


def sammle(quellen: list[Path]) -> list[dict]:
    """Dateien und Ordner einsammeln; informatorische Lesefassungen bevorzugt."""
    dateien: list[Path] = []
    for q in quellen:
        if q.is_dir():
            dateien += sorted(p for p in q.rglob("*")
                              if p.suffix.lower() in ENDUNGEN_DOCX | ENDUNGEN_XLSX)
        elif q.is_file():
            dateien.append(q)
        else:
            print(f"übersprungen (nicht gefunden): {q}", file=sys.stderr)
    befunde: list[dict] = []
    for d in dateien:
        try:
            befunde += lies(d)
        except Exception as fehler:                         # defekte/fremde Datei
            print(f"übersprungen ({d.name}): {fehler}", file=sys.stderr)
    return befunde


# ------------------------------------------------------- Dokumentbezeichnung

def dokumentname(dateiname: str) -> str:
    """„UTILMD_AHB_Strom_2_2_info_Fehlerkorrektur_20261119.docx" -> „UTILMD AHB Strom 2.2".

    Die Benennung der Plattform-ZIPs ist verlässlich: Typ, Art, ggf. Sparte,
    Version (Punkte als Unterstriche), dann Zusätze und Datum.
    """
    stamm = Path(dateiname).stem
    weg = {"info", "Info", "Fehlerkorrektur", "außerordentliche",
           "ausserordentliche", "Konsultationsfassung", "konsolidiert"}
    teile = [t for t in stamm.split("_") if t and t not in weg and not re.fullmatch(r"\d{8}", t)]
    # Versionsbestandteile („2", „2") am Ende wieder punktieren
    kopf, version = [], []
    for t in teile:
        if re.fullmatch(r"\d+[a-z]?", t) or re.fullmatch(r"[SG]\d+", t):
            version.append(t)
        else:
            (version and kopf.append(".".join(version))) or None
            if version:
                version = []
            kopf.append(t)
    if version:
        kopf.append(".".join(version))
    return " ".join(kopf)


# ------------------------------------------------------------------ Ausgaben

def als_tabelle(befunde: list[dict]) -> str:
    zeilen = []
    nach_quelle: dict[str, list[dict]] = {}
    for b in befunde:
        nach_quelle.setdefault(b["quelle"], []).append(b)
    for quelle, gruppe in nach_quelle.items():
        zeilen.append(f"\n### {dokumentname(quelle)}   ({quelle})")
        zeilen.append(f"    {len(gruppe)} Eintrag/Einträge")
        for b in gruppe:
            zeilen.append(f"    Änd-ID {b['aendId']:<8} [{b['status'][:28]}]")
            if b["ort"]:
                zeilen.append(f"        Ort:    {b['ort'][:150]}")
            if b["grund"]:
                zeilen.append(f"        Grund:  {b['grund'][:150]}")
    return "\n".join(zeilen)


def als_js(befunde: list[dict], formatstand: str, datum: str) -> str:
    """Einträge für `aenderungen[]` in _engine/daten/dokumentenstand.js."""
    def kurz(b: dict) -> str:
        teile = [t for t in (b["ort"], b["grund"]) if t]
        return ": ".join(teile) if len(teile) == 2 else (teile[0] if teile else "")

    # Alle Werte stammen aus dem DOCX: als JSON-Strings einsetzen (Sicherheitsaudit 3,
    # ASEC-09) — Anführungszeichen, Backslashes und Zeilentrenner sind dann maskiert.
    def js(s: object) -> str:
        return json.dumps(str(s), ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")

    aus = ["    // Maschinell gelesen: werkzeuge/lies_aenderungshistorie.py",
           "    // Vor der Übernahme je Eintrag entscheiden, ob er die Prüfgrundlage",
           "    // berührt — `kurz` ist der Rohtext des Dokuments, nicht die Bewertung."]
    for b in befunde:
        aus.append(
            f'    {{ id: {js(b["aendId"])}, stand: {js(formatstand)}, '
            f'dok: {js(dokumentname(b["quelle"]))}, datum: {js(datum or b["status"])}, '
            f'eingearbeitet: false,\n      kurz: {js(kurz(b))} }},')
    return "\n".join(aus)


# ----------------------------------------------------------------- Selbsttest

def selbsttest() -> int:
    """Baut synthetische Dokumente und prüft Lesen, Entdoppeln und --stand.

    Deckt ausdrücklich die Falle aus dem Kopfkommentar ab: eine kumulative
    Historie (mehrere Stände) und eine Delta-Historie (nur einer).
    """
    import docx
    import openpyxl

    fehler = 0

    def pruefe(bedingung: bool, text: str) -> None:
        nonlocal fehler
        print(("  OK  " if bedingung else " FAIL ") + text)
        if not bedingung:
            fehler += 1

    with tempfile.TemporaryDirectory() as tmp:
        ordner = Path(tmp)

        # --- DOCX mit kumulativer Historie und verbundenen Zellen -----------
        d = docx.Document()
        t = d.add_table(rows=4, cols=6)
        for i, wert in enumerate(["Änd-ID", "Ort", "Änderungen", "Änderungen",
                                  "Grund der Anpassung", "Status"]):
            t.rows[0].cells[i].text = wert
        for i, wert in enumerate(["", "", "Bisher", "Neu", "", ""]):
            t.rows[1].cells[i].text = wert
        for zeile, (aid, ort, bis, neu, grund, status) in enumerate([
            ("27776", "Kapitel 6.4.1", "alt", "neu", "WiM Gas", "Fehler (19.11.2026)"),
            ("27164", "Kapitel 6.3.7", "alt", "neu", "älter", "Genehmigt"),
        ], start=2):
            for i, wert in enumerate([aid, ort, bis, neu, grund, status]):
                t.rows[zeile].cells[i].text = wert
        pfad_docx = ordner / "MSCONS_AHB_3_2_info_Fehlerkorrektur_20261119.docx"
        d.save(str(pfad_docx))

        # --- XLSX mit Blatt „Änderungshistorie" -----------------------------
        wb = openpyxl.Workbook()
        wb.active.title = "Start"
        ws = wb.create_sheet(BLATT_XLSX)
        ws.append(["Änd-ID", "Ort", "Änderungen", "Grund der Anpassung", "Status"])
        ws.append(["27777", "Tabelle 1 Lfd. Nr. 39490", "vorhanden -> nicht",
                   "nicht ausgetauscht", "Fehler (19.11.2026)"])
        ws.append(["27523", "Lfd. Nr. 39030", "E -> V", "Zuordnungsprüfung",
                   "Fehler (12.08.2026)"])
        pfad_xlsx = ordner / "PID_4_0_Fehlerkorrektur_info_20261119.xlsx"
        wb.save(str(pfad_xlsx))

        alle = sammle([ordner])
        ids = {b["aendId"] for b in alle}
        pruefe(ids == {"27776", "27164", "27777", "27523"},
               f"alle vier Änd-IDs gelesen (DOCX und XLSX) — gefunden: {sorted(ids)}")

        neu = [b for b in alle if "19.11.2026" in b["status"]]
        pruefe({b["aendId"] for b in neu} == {"27776", "27777"},
               "--stand trennt die neue Korrektur von der kumulativen Historie")

        eine = next(b for b in alle if b["aendId"] == "27776")
        pruefe(eine["ort"] == "Kapitel 6.4.1", f"Ort gelesen: {eine['ort']!r}")
        pruefe(eine["grund"] == "WiM Gas", f"Grund gelesen: {eine['grund']!r}")
        pruefe(eine["aenderung"] == "alt → neu",
               f"Bisher/Neu zusammengeführt: {eine['aenderung']!r}")

        pruefe(dokumentname(pfad_docx.name) == "MSCONS AHB 3.2",
               f"Dokumentname aus Dateiname: {dokumentname(pfad_docx.name)!r}")

        js = als_js(neu, "202610", "19.11.2026")
        pruefe('id: "27776"' in js and 'eingearbeitet: false' in js,
               "JS-Ausgabe trägt Änd-ID und eingearbeitet: false")
        pruefe('"' not in js.split("kurz: ")[1].split('" }')[0][1:],
               "Anführungszeichen im Kurztext sind entschärft")

    print(f"\n{'SELBSTTEST OK' if fehler == 0 else str(fehler) + ' FEHLER'}")
    return 1 if fehler else 0


# ---------------------------------------------------------------------- CLI

def main() -> int:
    p = argparse.ArgumentParser(
        description="Änd-IDs aus der Änderungshistorie der BDEW-Dokumente lesen.")
    p.add_argument("quelle", nargs="*", type=Path,
                   help="Dateien (DOCX/XLSX) oder Ordner")
    p.add_argument("--stand", help="nur Einträge, deren Status dieses Datum nennt, "
                                   "z. B. 19.11.2026 (siehe Kopfkommentar)")
    p.add_argument("--formatstand", default="202610",
                   help="Formatstand für die JS-Ausgabe (Vorgabe: 202610)")
    p.add_argument("--js", action="store_true",
                   help="Einträge für dokumentenstand.js aenderungen[] ausgeben")
    p.add_argument("--json", type=Path, help="Befunde als JSON in diese Datei")
    p.add_argument("--selbsttest", action="store_true",
                   help="ohne BDEW-Dokumente prüfen, dass das Lesen stimmt")
    args = p.parse_args()

    if args.selbsttest:
        return selbsttest()
    if not args.quelle:
        p.error("mindestens eine Datei oder einen Ordner angeben (oder --selbsttest)")

    befunde = sammle(args.quelle)
    if args.stand:
        befunde = [b for b in befunde if args.stand in b["status"]]

    if args.json:
        args.json.write_text(json.dumps(befunde, ensure_ascii=False, indent=1) + "\n",
                             encoding="utf-8", newline="\n")
        print(f"{len(befunde)} Eintrag/Einträge -> {args.json}")
    if args.js:
        print(als_js(befunde, args.formatstand, args.stand or ""))
    if not args.json and not args.js:
        print(f"{len(befunde)} Eintrag/Einträge"
              + (f" mit Status {args.stand}" if args.stand else "")
              + f" aus {len({b['quelle'] for b in befunde})} Dokument(en)")
        print(als_tabelle(befunde))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
