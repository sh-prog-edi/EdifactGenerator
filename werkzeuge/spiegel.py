# -*- coding: utf-8 -*-
"""
spiegel.py — gemeinsamer Zugriff auf den Dokumentspiegel (eem/edi_energy_de/FV…).

Ein Ort für die Frage „welche Fassung eines BDEW-Dokuments gilt?" — statt fester
Dateinamen in jedem Leser. Neue Fassungen (Fehlerkorrekturen), die
werkzeuge/mako_wache.py in den Spiegel legt, werden damit ohne Code-Änderung gelesen.

Auswahlregel: höchste fileId (die letzte Zahl im Dateinamen). Die Plattform vergibt
fileIds fortlaufend; die zuletzt veröffentlichte Fassung hat die höchste. Das
Stand-Datum im Namen taugt NICHT als Schlüssel: Eine Fehlerkorrektur, die vor
Gültigkeitsbeginn erscheint (z. B. MSCONS AHB 3.1g, Stand 02.03.2026, gültig ab
01.04.2026), trägt ein älteres Stand-Datum als die Originalfassung, deren Stand der
Scraper mit dem Gültigkeitsbeginn füllt.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ARBEITSORDNER = Path(os.environ.get("EDIGEN_ARBEITSORDNER", REPO.parent.parent))
SPIEGEL = ARBEITSORDNER / "eem" / "edi_energy_de"

#: Formatstände: EINE Quelle für alle Werkzeuge (werkzeuge/formatstaende.json)
_FORMATSTAENDE = json.loads((Path(__file__).resolve().parent / "formatstaende.json").read_text(encoding="utf-8"))
#: Formatstand des Generators -> Ordner im Spiegel (und in ahbdaten/)
STAENDE = {e["stand"]: e["fv"] for e in _FORMATSTAENDE["staende"]}
#: Formatstand -> Version der Anwendungsübersicht der Prüfidentifikatoren
UEBERSICHT_VERSION = {e["stand"]: e["uebersicht"] for e in _FORMATSTAENDE["staende"]}
#: Kuratierte UTILMD-Ziele (Golden, Regeldateien) je Formatstand: [(stand, "stand/Pfad"), …]
UTILMD_ZIELE = [(st, f"{st}/{z}") for st in STAENDE for z in _FORMATSTAENDE["utilmdZiele"]]


def ahbdaten(stand: str) -> Path:
    """Ordner der AHB-Zwischendaten eines Formatstands (ahbdaten/FV…)."""
    return ARBEITSORDNER / "ahbdaten" / STAENDE[stand]

_FILEID_RE = re.compile(r"_(\d+)\.(?:docx|xlsx|pdf)$", re.I)


def file_id(pfad: Path) -> int:
    m = _FILEID_RE.search(pfad.name)
    return int(m.group(1)) if m else -1


def juengste_fassung(stand: str, muster: str) -> Path | None:
    """Jüngste Fassung (höchste fileId) zu einem glob-Muster im Ordner des Formatstands.

    stand:  „202604" / „202610" oder direkt „FV2610"
    muster: z. B. „MIG_UTILMD_S*.docx"
    """
    fv = STAENDE.get(stand, stand)
    kandidaten = [p for p in (SPIEGEL / fv).glob(muster) if file_id(p) >= 0]
    if not kandidaten:
        return None
    return max(kandidaten, key=lambda p: (file_id(p), p.name))


#: Namensschema der Dokumente in den Formatstand-Ordnern (mako_wache.Dokument.dateiname)
_NAME_RE = re.compile(r"^(?P<linie>.+?)_(?P<version>[SG]?\d+\.\d+[a-z]?|NV)_\d{8}_\d{8}_(?P<stand>\d{8})_"
                      r"(?P<kennung>[ox]{4})_(?P<id>\d+)\.(?P<endung>docx|xlsx|pdf)$", re.I)


def merkmale(name: str) -> dict | None:
    """Linie (Dokument ohne Version, UTILMD mit Sparte), Version, Stand, Korrektur und fileId aus dem Dateinamen."""
    m = _NAME_RE.match(name)
    if not m:
        return None
    v = m["version"]
    sparte = {"S": "_Strom", "G": "_Gas"}.get(v[0], "") if m["linie"].startswith(("AHB_", "MIG_")) else ""
    return {"linie": m["linie"] + sparte, "familie": f"{m['linie']}_{v}", "version": v, "stand": m["stand"],
            "fehlerkorrektur": m["kennung"][0] == "x", "ausserordentlich": m["kennung"][1] == "x",
            "fileId": int(m["id"]), "endung": m["endung"].lower()}


def rang(m: dict) -> tuple:
    """Sortierschlüssel der Fassungen einer Linie: Version, dann Fehlerkorrektur/außerordentliche
    Fassung vor der Ausgangsfassung, dann die höchste fileId. Die fileId allein genügt bei den PDF
    nicht: Die Ausgangsfassung der Standardlastprofile (9092) hat eine höhere als ihre Korrektur (9089)."""
    v = re.fullmatch(r"[SG]?(\d+)\.(\d+)([a-z]?)", m["version"])
    return ((int(v[1]), int(v[2]), v[3]) if v else (0, 0, ""), m["fehlerkorrektur"] or m["ausserordentlich"], m["fileId"])


def aktuelle_dokumente(stand: str, endung: str) -> dict[str, Path]:
    """Je Linie die maßgebliche Fassung im Ordner des Formatstands (z. B. „AHB_UTILMD_Strom“ → Pfad)."""
    beste: dict[str, tuple[tuple, Path]] = {}
    for p in sorted((SPIEGEL / STAENDE.get(stand, stand)).glob(f"*.{endung}")):
        m = merkmale(p.name)
        if m and (m["linie"] not in beste or rang(m) > beste[m["linie"]][0]):
            beste[m["linie"]] = (rang(m), p)
    return {linie: p for linie, (_, p) in sorted(beste.items())}


#: MIG-Dateimuster je Nachrichtenformat (Schlüssel wie in mig-formate.js / sts-struktur.js)
MIG_MUSTER = {
    "APERAK": "MIG_APERAK_*.docx",
    "COMDIS": "MIG_COMDIS_*.docx",
    "CONTRL": "MIG_CONTRL_*.docx",
    "IFTSTA": "MIG_IFTSTA_*.docx",
    "INSRPT": "MIG_INSRPT_*.docx",
    "INVOIC": "MIG_INVOIC_*.docx",
    "MSCONS": "MIG_MSCONS_*.docx",
    "ORDCHG": "MIG_ORDCHG_*.docx",
    "ORDERS": "MIG_ORDERS_*.docx",
    "ORDRSP": "MIG_ORDRSP_*.docx",
    "PARTIN": "MIG_PARTIN_*.docx",
    "PRICAT": "MIG_PRICAT_*.docx",
    "QUOTES": "MIG_QUOTES_*.docx",
    "REMADV": "MIG_REMADV_*.docx",
    "REQOTE": "MIG_REQOTE_*.docx",
    "UTILMD_STROM": "MIG_UTILMD_S*.docx",
    "UTILMD_GAS": "MIG_UTILMD_G*.docx",
    "UTILTS": "MIG_UTILTS_*.docx",
}


def mig(stand: str, format_: str) -> Path | None:
    """Jüngste MIG-Fassung eines Formats im Formatstand (None, wenn keine im Spiegel liegt)."""
    return juengste_fassung(stand, MIG_MUSTER[format_])


if __name__ == "__main__":
    for st in STAENDE:
        for fmt in MIG_MUSTER:
            p = mig(st, fmt)
            print(f"{st} {fmt:13s} {p.name if p else '— fehlt —'}")


#: Regelwerk der Wissensdatenbank (relativ zum Arbeitsordner): Anwendungsübersichten,
#: Codelisten. Fehlt es (Formatwache, frischer Klon), überspringt die Pipeline die
#: abhängigen Schritte, und die Daten im Repository bleiben auf ihrem Stand.
REGELWERK = Path("wdb/Wissensdatenbank/Wissensdatenbank/regelwerk")


def juengste_uebersicht(version: str) -> Path:
    """Jüngste Anwendungsübersicht einer Version (höchste fileId) — so greift eine
    Fehlerkorrektur, ohne dass ein Dateiname nachgezogen werden muss."""
    kandidaten = sorted(REGELWERK.glob(f"Anwendungsuebersicht_{version}_LF_*.xlsx"),
                        key=lambda p: int(p.stem.rsplit("_", 1)[-1]))
    return kandidaten[-1] if kandidaten else REGELWERK / f"Anwendungsuebersicht_{version}_LF_fehlt.xlsx"


def uebersicht_vorhanden() -> bool:
    """Liegt im Arbeitsordner mindestens eine Anwendungsübersicht?"""
    return any((ARBEITSORDNER / REGELWERK).glob("Anwendungsuebersicht_*.xlsx"))


def fassung(quelle: str) -> tuple[str, bool]:
    """(Stand JJJJMMTT, strukturiert) einer Quellangabe.

    Tabellenfassung: Dateiname AHB_/MIG_<Format>_<Version>_<ab>_<bis>_<Stand>_<Kennung>_…;
    nur eine Fehlerkorrektur oder außerordentliche Fassung (Kennung ≠ ooox) trägt einen
    Stand, eine reguläre Veröffentlichung gilt als nie jünger. Strukturierte Fassung:
    „… Stand TT.MM.JJJJ“ (Zwischendaten mit Vorrang)."""
    quelle = str(quelle or "")
    m = re.match(r"[A-Z]+_[A-Z]+_[^_]+_\d{8}_\d{8}_(\d{8})_([ox]{4})_", quelle)
    if m:
        return ("" if m.group(2) == "ooox" else m.group(1)), False
    m = re.search(r"Stand (\d{2})\.(\d{2})\.(\d{4})", quelle)
    return (f"{m.group(3)}{m.group(2)}{m.group(1)}" if m else ""), bool(m)


def tabellenfassung_gilt(neu: str, bisher: str | None) -> bool:
    """Darf eine aus der Tabellenfassung `neu` gelesene Angabe die bisherige ersetzen?
    Nein, wenn die bisherige aus strukturierten Zwischendaten stammt und `neu` nicht
    jünger ist — sonst nähme ein Lauf ohne diese Zwischendaten (Formatwache, frischer
    Klon) die genaueren Daten zurück (Audit N-01)."""
    if not bisher:
        return True
    stand_bisher, strukturiert = fassung(bisher)
    if not strukturiert:
        return True
    return fassung(neu)[0] > stand_bisher


def herkunft(daten_meta: dict) -> dict:
    """Herkunft einer Prüf-ID aus den AHB-Zwischendaten: Quelle, Stand, Vorrang."""
    quelle = str(daten_meta.get("quelle") or "")
    erg = {"quelle": quelle, "stand": fassung(quelle)[0]}
    if daten_meta.get("vorrang"):
        erg["vorrang"] = True
    return erg


def behalte_vorrang(neu: dict, bisher: dict | None) -> bool:
    """Bisherigen Formular-Meta-Eintrag behalten? Ja, wenn er aus Zwischendaten mit
    Vorrang stammt und die neue Grundlage (Tabellen-Leser) nicht jünger ist (N-01)."""
    if neu.get("vorrang") or not bisher or not bisher.get("vorrang"):
        return False
    return (neu.get("stand") or "") <= (bisher.get("stand") or "")


def ahb_herkunft(formatstand: str, pruefi: str) -> dict:
    """Herkunft der AHB-Zwischendaten einer Prüf-ID ({} ohne Datei)."""
    datei = ahbdaten(formatstand) / f"{pruefi}.json"
    if not datei.exists():
        return {}
    return herkunft(json.loads(datei.read_text(encoding="utf-8")).get("meta") or {})
