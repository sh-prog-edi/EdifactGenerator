#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ebd_pdf_leser.py — liest die Entscheidungsbaum-Diagramme (EBD) aus dem
BDEW-Dokument „Entscheidungsbaum-Diagramme und Codelisten für die
Antwortnachrichten" und stellt je EBD-Schlüssel die Antwortcodes bereit.

Warum ein eigener Leser: Das Hochfrequenz-Werkzeug `ebdamame` liest die
**DOCX**-Fassung des Dokuments (`get_ebd_docx_tables`). In der Wissensdatenbank
liegt das EBD nur als PDF (kons_12240 / kons_12242) und als Textauszug vor; die
DOCX-Fassung ist nicht Teil des Spiegels. Der frühere Textauszug-Extraktor
(`scripts/ebd_extractor.py`) arbeitete mit Whitespace-Heuristiken und lieferte
abgeschnittene Hinweise und unvollständige Codelisten.

Dieser Leser wertet die Wortkoordinaten des PDF aus: Die Spaltengrenzen werden aus
der Tabellenkopfzeile („Nr. | Prüfschritt | Prüfergebnis | Code | Hinweis")
bestimmt, danach wird jede Textzeile positionsgenau in die Spalten einsortiert.
Damit bleiben Prüfergebnis, Code und Hinweis sauber getrennt — anders als bei einer
Zellenliste, in der Layout-Leerspalten die Zuordnung verschieben.

Gelesen werden je EBD:
  - Schlüssel (E_xxxx, S_xxxx, G_xxxx, GS_xxx) und Titel,
  - prüfende Rolle,
  - alle Antwortcodes mit vollständigem Hinweistext,
  - das im Hinweis ausgewiesene Cluster („Cluster: Zustimmung" / „Ablehnung").

Aufruf:  python3 werkzeuge/ebd_pdf_leser.py [--stand 202604] [--seiten N]
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import pdfplumber

QUELLEN = {
    "202604": ("wdb/Wissensdatenbank/Wissensdatenbank/regelwerk/ebd/EBD_4.2_kons_12240.pdf",
               "Entscheidungsbaum-Diagramme und Codelisten 4.2 (kons. 23.06.2026)"),
    "202610": ("wdb/Wissensdatenbank/Wissensdatenbank/regelwerk/ebd/EBD_4.3_kons_12242.pdf",
               "Entscheidungsbaum-Diagramme und Codelisten 4.3 (kons. 23.06.2026)"),
}

#: Überschrift eines EBD, etwa „6.6.4 E_0623_Lieferbeginn prüfen"
KOPF_RE = re.compile(r"^\s*\d+(?:\.\d+)+\s+((?:E|S|G|GS)_\d{3,4})_?\s*(.*?)\s*$")
ROLLE_RE = re.compile(r"^\s*Prüfende Rolle:\s*(.+?)\s*$")
CODE_RE = re.compile(r"^(A(?:\d{2}|\*\*))$")
CLUSTER_RE = re.compile(r"^Cluster:\s*(Zustimmung|Ablehnung|Hinweis)\b\s*[:\-]?\s*", re.I)
#: Verweis auf ein anderes EBD („Es ist das EBD E_0527 zu nutzen.")
VERWEIS_RE = re.compile(r"^Es ist das EBD ((?:E|S|G|GS)_\d{3,4})[_ ].*zu nutzen", re.I)
#: Zeilenhöhe, innerhalb derer Wörter zur selben Textzeile gehören
ZEILEN_TOLERANZ = 3.0
KOPFWOERTER = ("Nr.", "Prüfschritt", "Prüfergebnis", "Code", "Hinweis")
#: Zweiter Tabellentyp: reine Codelisten („Code | Nutzung | [Bedingung] | Name"),
#: wie sie die Servicenachrichten-Kapitel (S_xxxx) und Teile der Gas-Kapitel führen.
LISTE_KOPF = ("Code", "Nutzung", "Name")
#: Codes dieser Listen sind nicht A-Codes, sondern Antwortcodes der Codeliste
LISTE_CODE_RE = re.compile(r"^(?:[A-Z]{1,2}\d{2}|Z[A-Z]\d|[A-Z]\d{2})$")


def zeilen_aus_woertern(woerter: list[dict]) -> list[list[dict]]:
    """Wörter einer Seite nach y-Position zu Textzeilen gruppieren."""
    zeilen: list[list[dict]] = []
    for w in sorted(woerter, key=lambda x: (round(x["top"], 1), x["x0"])):
        if zeilen and abs(zeilen[-1][0]["top"] - w["top"]) <= ZEILEN_TOLERANZ:
            zeilen[-1].append(w)
        else:
            zeilen.append([w])
    return zeilen


def spaltengrenzen(zeile: list[dict]) -> dict | None:
    """Aus der Tabellenkopfzeile die x-Startpositionen der Spalten lesen."""
    text = {w["text"]: w["x0"] for w in zeile}
    if not all(k in text for k in KOPFWOERTER):
        return None
    return {k: text[k] for k in KOPFWOERTER}


def spalte_von(w: dict, grenzen: dict) -> str:
    """Spalte eines Wortes anhand seiner x-Position (Zuordnung nach Startspalte)."""
    x = w["x0"] + 1
    treffer = "Nr."
    for name in KOPFWOERTER:
        if x >= grenzen[name] - 6:
            treffer = name
    return treffer


class _Leser:
    """Zustand beim zeilenweisen Lesen der EBD-Datei; je Zeilenart eine Methode,
    die True liefert, wenn sie die Zeile verbraucht hat."""

    def __init__(self) -> None:
        self.ebds: dict[str, dict] = {}
        self.aktuell: str | None = None
        self.letzter_code: str | None = None
        self.grenzen: dict | None = None
        self.liste: dict | None = None

    def zeile(self, zeile: list[dict]) -> None:
        text = " ".join(w["text"] for w in zeile)
        for schritt in (self._ueberschrift, self._rolle, self._spaltenkopf, self._listenkopf,
                        self._listenzeile):
            if schritt(zeile, text):
                return
        if self.aktuell and self.grenzen and not text.startswith("Version:"):
            self._tabellenzeile(zeile, text)

    def _ueberschrift(self, zeile, text) -> bool:
        # Überschrift eines EBD (Verzeichniseinträge tragen Punktführung)
        m = KOPF_RE.match(text)
        if not m or "...." in text:
            return False
        schluessel = m.group(1)
        titel = re.sub(r"\s*\(Basiert auf EBD:.*$", "", m.group(2)).strip()
        self.aktuell = schluessel
        self.letzter_code = None
        self.liste = None
        eintrag = self.ebds.setdefault(schluessel, {"titel": titel, "rolle": "", "codes": {}})
        if titel and not eintrag["titel"]:
            eintrag["titel"] = titel
        return True

    def _rolle(self, zeile, text) -> bool:
        r = ROLLE_RE.match(text)
        if not (r and self.aktuell):
            return False
        self.ebds[self.aktuell]["rolle"] = r.group(1).split(" Kommentar")[0].strip()
        return True

    def _spaltenkopf(self, zeile, text) -> bool:
        neu = spaltengrenzen(zeile)
        if not neu:
            return False
        self.grenzen = neu
        self.liste = None
        self.letzter_code = None
        return True

    def _listenkopf(self, zeile, text) -> bool:
        # Kopfzeile einer Codeliste („Code Nutzung [Bedingung] Name")
        lk = {w["text"]: w["x0"] for w in zeile}
        if not all(k in lk for k in LISTE_KOPF) or "Nr." in lk:
            return False
        self.liste = {k: lk[k] for k in LISTE_KOPF}
        self.grenzen = None
        self.letzter_code = None
        return True

    def _listenzeile(self, zeile, text) -> bool:
        if not (self.aktuell and self.liste and not text.startswith("Version:")):
            return False
        # Erste Spalte = Code, letzte Spalte = Name/Beschreibung
        code_w = [w["text"] for w in zeile if w["x0"] < self.liste["Nutzung"] - 4]
        name_w = [w["text"] for w in zeile if w["x0"] >= self.liste["Name"] - 6]
        kandidat = code_w[0] if code_w else ""
        codes = self.ebds[self.aktuell]["codes"]
        if LISTE_CODE_RE.match(kandidat):
            self.letzter_code = kandidat
            ziel = codes.setdefault(kandidat, {"cluster": "", "text": ""})
            rest = " ".join(name_w).strip()
            if rest:
                c = re.match(r"^(Zustimmung|Ablehnung)\b", rest, re.I)
                if c and not ziel["cluster"]:
                    ziel["cluster"] = c.group(1).capitalize()
                ziel["text"] = (ziel["text"] + " " + rest).strip()
        elif self.letzter_code and name_w:
            ziel = codes[self.letzter_code]
            ziel["text"] = (ziel["text"] + " " + " ".join(name_w)).strip()
        return True

    def _tabellenzeile(self, zeile, text) -> None:
        # Verweis auf ein anderes EBD („Es ist das EBD E_0527 zu nutzen.")
        v = VERWEIS_RE.match(text)
        if v:
            self.ebds[self.aktuell]["verweistAuf"] = v.group(1)
            return
        # Wörter positionsgenau in die Spalten einsortieren. Die Spalte „Code"
        # ist schmal; bei enger Satzbreite rutscht das erste Wort des Hinweises
        # mit hinein. Deshalb gilt nur ein exakt passendes erstes Wort als Code,
        # alles danach gehört zum Hinweistext.
        teile: dict[str, list[str]] = {k: [] for k in KOPFWOERTER}
        for w in zeile:
            teile[spalte_von(w, self.grenzen)].append(w["text"])
        code_spalte = teile["Code"]
        code_text = code_spalte[0] if code_spalte and CODE_RE.match(code_spalte[0]) else ""
        rest = code_spalte[1:] if code_text else code_spalte
        hinweis = " ".join(rest + teile["Hinweis"]).strip()

        codes = self.ebds[self.aktuell]["codes"]
        if code_text:
            self.letzter_code = code_text
            ziel = codes.setdefault(code_text, {"cluster": "", "text": ""})
        elif self.letzter_code and hinweis:
            ziel = codes[self.letzter_code]
        else:
            return
        if hinweis:
            c = CLUSTER_RE.match(hinweis)
            if c:
                ziel["cluster"] = c.group(1).capitalize()
                hinweis = CLUSTER_RE.sub("", hinweis).strip()
            if hinweis:
                ziel["text"] = (ziel["text"] + " " + hinweis).strip()


def lies(pfad: Path, max_seiten: int | None = None) -> dict:
    leser = _Leser()
    with pdfplumber.open(pfad) as pdf:
        seiten = pdf.pages if max_seiten is None else pdf.pages[:max_seiten]
        for seite in seiten:
            woerter = seite.extract_words(use_text_flow=False, keep_blank_chars=False)
            for zeile in zeilen_aus_woertern(woerter):
                leser.zeile(zeile)

    # Trennstriche aus dem Blocksatz zusammenziehen, Leerzeichen normalisieren
    for e in leser.ebds.values():
        for c in e["codes"].values():
            c["text"] = re.sub(r"(\w)- (\w)", r"\1\2", " ".join(c["text"].split()))
    return {k: v for k, v in leser.ebds.items() if v["codes"] or v.get("verweistAuf")}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--seiten", type=int, default=None, help="nur die ersten N Seiten (Probelauf)")
    p.add_argument("--ziel", default="ahbdaten/ebd.json")
    p.add_argument("--stand", default=None, help="nur einen Formatstand lesen")
    args = p.parse_args()

    ergebnis = {}
    for stand, (pfad, quelle) in QUELLEN.items():
        if args.stand and stand != args.stand:
            continue
        datei = Path(pfad)
        if not datei.exists():
            print(f"{stand}: {pfad} fehlt")
            continue
        ebds = lies(datei, args.seiten)
        codes = sum(len(e["codes"]) for e in ebds.values())
        mit_cluster = sum(1 for e in ebds.values() for c in e["codes"].values() if c["cluster"])
        print(f"{stand}: {len(ebds)} EBD, {codes} Codes, davon {mit_cluster} mit Cluster")
        ergebnis[stand] = {"quelle": quelle, "ebds": ebds}

    ziel = Path(args.ziel)
    ziel.parent.mkdir(parents=True, exist_ok=True)
    if ziel.exists() and args.stand:
        alt = json.loads(ziel.read_text(encoding="utf-8"))
        alt.update(ergebnis)
        ergebnis = alt
    ziel.write_text(json.dumps(ergebnis, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print(f"-> {ziel}")


if __name__ == "__main__":
    main()
