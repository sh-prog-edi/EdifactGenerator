#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
mako_wache.py — automatische Erkennung und Übernahme neuer Dokumentfassungen der
BDEW-MaKo-Plattform (Fehlerkorrekturen UND Formatwechsel). Grundlage des Workflows
`.github/workflows/format-wache.yml`; läuft genauso lokal.

Warum ein Lock statt „alles von der Plattform holen":
    Die Pipeline wählt je Dokument aus dem, was im Spiegel LIEGT
    (spiegel.aktuelle_dokumente). Ein Spiegel mit anderer Dateimenge
    ergibt eine andere Extraktion — die Golden-Abweichungen kämen dann nicht aus der
    Fehlerkorrektur, sondern aus der Dateiauswahl. Deshalb hält
    `werkzeuge/quellen.lock.json` den Spiegel exakt fest (Ordner, Dateiname,
    fileId, SHA-256). Die CI baut genau diesen Spiegel nach (`spiegel`), nimmt
    neue Fassungen dazu (`uebernehmen`) und schreibt sie ins Lock — der Pull Request
    enthält damit die Begründung jeder Änderung in einer Datei.

    Die Dokumente selbst kommen NIE ins Repository (Lizenzlage BDEW, .gitignore):
    der Spiegel entsteht im Runner-Arbeitsordner und verschwindet mit ihm.

Befehle:
    lock-aus-spiegel   EINMALIG lokal: Lock aus dem vorhandenen Arbeitsordner
                       (eem/edi_energy_de/FV*/ + wdb/Wissensdatenbank/Wissensdatenbank/**,
                       PDF und XLSX mit fileId im Namen) erzeugen.
    pruefen            Plattform gegen Lock: neue Fassungen erkennen und einordnen
                       (Fehlerkorrektur / neue Version = Formatwechsel / unbeachtet).
                       Exit 0 = nichts zu tun, 10 = Fehlerkorrektur, 20 = Formatwechsel.
    spiegel            Den Lock-Bestand in den Arbeitsordner laden (SHA-256 geprüft);
                       mit --nur-pdf nur die PDF.
    lock-pdf           Je behandeltem Formatstand die gültigen PDF laden und ins Lock
                       aufnehmen (einmalig, danach bei jedem neuen Formatstand).
    uebernehmen        Fehlerkorrekturen herunterladen, in den Spiegel legen, ins Lock
                       aufnehmen, dokumentenstand.js (hoechsteMakoFileId) nachführen.
    aenderungen        Nach lies_bdew_pdf.py: Änd-IDs der übernommenen Fassungen in den
                       Bericht ausgabe/wache/uebernahme.md eintragen.
    golden-bericht     Nach `npm run golden:update`: je Prüf-ID, welche Segmente sich in
                       der erzeugten Nachricht geändert haben (Prüfliste fürs Review).
    --selbsttest       Namensschema und Einordnung ohne Netz prüfen.

Nur Standardbibliothek. Dateinamen nach dem Schema von edi_energy_scraper
(Hochfrequenz), mit dem der vorhandene Spiegel erzeugt wurde:
    {ART}_{FORMAT_}{VERSION}_{gültigAb}_{gültigBis}_{Stand}_{Flags}_{fileId}.{ext}
Flags (x/o): Fehlerkorrektur, außerordentlich, konsolidiert, informatorisch — aus dem
TITEL gelesen, weil die API-Felder isErrorCorrection usw. nicht gepflegt sind.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
import zipfile
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import STAENDE, merkmale, rang  # noqa: E402

BASIS = "https://bdew-mako.de/api"
MAX_DOWNLOAD = 200 << 20   # 200 MB je Abruf (NSEC-08)
REPO = Path(__file__).resolve().parents[1]
LOCK = REPO / "werkzeuge" / "quellen.lock.json"
AUSGABE = REPO / "ausgabe" / "wache"
DOKUMENTENSTAND = REPO / "_engine" / "daten" / "dokumentenstand.js"
ARBEITSORDNER = Path(os.environ.get("EDIGEN_ARBEITSORDNER", REPO.parent.parent))
SPIEGEL_REL = "eem/edi_energy_de"
WDB_REL = "wdb/Wissensdatenbank/Wissensdatenbank"          # regelwerk/, fv2610-migs/ …
REGELWERK_REL = f"{WDB_REL}/regelwerk"

EXIT_NICHTS, EXIT_KORREKTUR, EXIT_FORMATWECHSEL = 0, 10, 20

DATEITYPEN = {
    "application/pdf": "pdf",
    # Lesefassungen als Word-Datei: erkannt, aber nicht ausgewertet
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "text/xml": "xml",
    "XSD": "xsd",
}
#: Nur diese Dateiarten verarbeitet die Pipeline; aus der XLSX der Anwendungsübersicht kommen
#: Bezeichnungen und Prozessketten.
AUSWERTBAR = {"xlsx", "pdf"}
# Die PDF sind das maßgebliche Dokument: Aus ihnen liest BDEW_Reader AHB, MIG, EBD,
# Codelisten, Anwendungsübersicht und Allgemeine Festlegungen (werkzeuge/lies_bdew_pdf.py).
# Sie liegen je Formatstand vollständig in eem/edi_energy_de/<FV>/. Codelisten und AF
# stehen zusätzlich unter regelwerk/, dort liest sie der ältere Weg mit `pdftotext`.
PDF_ORDNER = ("regelwerk/codelisten", "regelwerk/af", *(f"{SPIEGEL_REL}/{fv}" for fv in STAENDE.values()))

RE_MIG = re.compile(r".*\b[A-Z]{6}\sMIG\b.*")
RE_AHB = re.compile(r".*\bAHB\b.*")
RE_FORMAT = re.compile(r".*\b(?P<format>[A-Z]{6})\b.*")
RE_VERSION = re.compile(r"^.*?\b(?P<version>(?:Gas |Strom |[GS])?\d+\.\d+[a-z]?)\b.*$")
RE_STAND = re.compile(r".*Stand:\s*(?P<t>\d{1,2})\.(?P<m>\d{1,2})\.(?P<j>\d{4}).*")
RE_ALTNAME = re.compile(r"^(?P<name>\D+).*$")
RE_FILEID = re.compile(r"_(\d{3,6})\.(?:xlsx|pdf)$")


# --------------------------------------------------------------------------- Plattform

def _datum(wert: str | None) -> date | None:
    """API-Zeitpunkte sind mal UTC (22:00/23:00 am Vortag), mal deutsche Ortszeit."""
    if not wert:
        return None
    zeit = datetime.fromisoformat(wert.replace("Z", ""))
    if zeit.hour in (22, 23):
        zeit += timedelta(hours=2)
    return zeit.date()


@dataclass
class Dokument:
    fileId: int
    titel: str
    isFree: bool
    gueltigAb: date
    gueltigBis: date | None
    dateityp: str | None

    @classmethod
    def aus_api(cls, d: dict) -> "Dokument":
        return cls(d["fileId"], " ".join(d["title"].split()), bool(d.get("isFree")),
                   _datum(d["validFrom"]), _datum(d.get("validTo")), d.get("fileType"))

    # --- abgeleitete Merkmale (Logik wie edi_energy_scraper.apidocument) ---
    @property
    def endung(self) -> str | None:
        return DATEITYPEN.get(self.dateityp or "")

    @property
    def art(self) -> str | None:
        t = self.titel
        if RE_MIG.match(t):
            return "MIG"
        if RE_AHB.match(t):
            return "AHB"
        if "entscheidungsbaum" in t.lower():
            return "EBD"
        if self.endung == "xsd":
            return "XSD"
        if self.endung == "xlsx":
            return "EXCEL"
        return None

    @property
    def ersatzname(self) -> str:
        m = RE_ALTNAME.match(self.titel)
        name = (m.group("name") if m else self.titel).replace(" ", "").lower()
        return re.sub("[^A-Za-z]", "", name)

    @property
    def format(self) -> str | None:
        m = RE_FORMAT.match(self.titel)
        return m.group("format") if m else None

    @property
    def version(self) -> str | None:
        m = RE_VERSION.match(self.titel)
        if not m:
            return None
        v = m.group("version")
        return v.replace("Gas ", "G").replace("Strom ", "S")

    @property
    def stand(self) -> date:
        m = RE_STAND.match(self.titel)
        if m:
            return date(int(m["j"]), int(m["m"]), int(m["t"]))
        return self.gueltigAb

    @property
    def flags(self) -> str:
        t = self.titel.lower()
        werte = ["fehler" in t,
                 "außerordentlich" in t or "ausserordentlich" in t,
                 "konsolidierte" in t,
                 "informatorische" in t]
        return "".join("x" if w else "o" for w in werte)

    @property
    def ist_konsultation(self) -> bool:
        return "konsultation" in self.titel.lower()

    @property
    def familie(self) -> str:
        """Dokument + Version, unabhängig von Stand und Dateiart: „AHB_UTILMD_S2.2"."""
        art = self.art if self.art in ("AHB", "MIG", "EBD") else self.ersatzname
        fmt = f"{self.format}_" if self.art in ("AHB", "MIG") and self.format else ""
        return f"{art}_{fmt}{self.version or 'NV'}"

    @property
    def linie(self) -> str:
        """Dokument ohne Version: „AHB_UTILMD_Strom" — erkennt den Formatwechsel."""
        art = self.art if self.art in ("AHB", "MIG", "EBD") else self.ersatzname
        fmt = f"_{self.format}" if self.art in ("AHB", "MIG") and self.format else ""
        v = self.version or ""
        sparte = "_Gas" if v.startswith("G") else "_Strom" if v.startswith("S") else ""
        return f"{art}{fmt}{sparte}"

    def dateiname(self) -> str:
        """Name im Spiegel — identisch mit edi_energy_scraper.get_meaningful_file_name()."""
        bis = self.gueltigBis or date(9999, 12, 31)
        art = self.art or self.ersatzname
        fmt = f"{self.format}_" if self.format and self.art in ("AHB", "MIG") else ""
        return (f"{art}_{fmt}{self.version or 'NV'}_{self.gueltigAb:%Y%m%d}_{bis:%Y%m%d}_"
                f"{self.stand:%Y%m%d}_{self.flags}_{self.fileId}.{self.endung}")

    def formatstaende(self, behandelt: set[str]) -> list[str]:
        """Behandelte Formatstände (FVJJMM), in denen die Fassung gilt."""
        von = formatstand(self.gueltigAb)
        if self.gueltigBis is None:
            bis = None                                   # unbefristet
        elif self.gueltigBis <= self.gueltigAb:
            bis = von                                    # API-Fehler „gültig bis < gültig ab" (wie Scraper)
        else:
            bis = formatstand(self.gueltigBis)
        return sorted(fv for fv in behandelt if fv >= von and (bis is None or fv <= bis))


def formatstand(tag: date) -> str:
    """Formatstände wechseln zum 01.04. und 01.10."""
    if tag.month >= 10:
        return f"FV{tag.year % 100:02d}10"
    if tag.month >= 4:
        return f"FV{tag.year % 100:02d}04"
    return f"FV{(tag.year - 1) % 100:02d}10"


def hole(url: str, versuche: int = 3) -> bytes:
    fehler: Exception | None = None
    for i in range(versuche):
        try:
            anfrage = urllib.request.Request(url, headers={"User-Agent": "EdifactGenerator-Formatwache"})
            with urllib.request.urlopen(anfrage, timeout=300) as antwort:
                # Obergrenze (Sicherheitsaudit 2, NSEC-08): BDEW-Dokumente sind wenige MB groß
                daten = antwort.read(MAX_DOWNLOAD + 1)
                if len(daten) > MAX_DOWNLOAD:
                    raise ValueError(f"Antwort größer als {MAX_DOWNLOAD // (1 << 20)} MB")
                return daten
        except Exception as e:  # noqa: BLE001 — Plattform bricht gelegentlich ab
            fehler = e
            time.sleep(2 ** i * 3)
    raise RuntimeError(f"Abruf fehlgeschlagen: {url}: {fehler}")


def plattform() -> dict[int, Dokument]:
    daten = json.loads(hole(f"{BASIS}/documents"))["data"]
    # fileId nur als echte Ganzzahl (Audit 5, CSEC-08): Text bräche später ab, eine
    # Kommazahl liefe bis in Lock und Job-Ausgaben.
    return {d["fileId"]: Dokument.aus_api(d) for d in daten
            if type(d.get("fileId")) is int and 0 < d["fileId"] < 10**9 and d.get("fileType")}


# --------------------------------------------------------------------------- Lock

def sha256(pfad: Path) -> str:
    h = hashlib.sha256()
    with pfad.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


# Erlaubte Lock-Einträge (Sicherheitsaudit 2, NSEC-08): Das Lock ist ein erlaubter Pfad
# für Vorschläge der Formatwache; seine Einträge werden zu Dateipfaden und Download-URLs.
LOCK_ORDNER = re.compile(r"(?:eem/edi_energy_de/FV\d{4}|wdb/Wissensdatenbank/Wissensdatenbank(?:/[a-z0-9-]+)*)")
LOCK_DATEI = re.compile(r"[A-Za-z0-9_()+,&-][A-Za-z0-9._()+,&-]*")
LOCK_SHA = re.compile(r"[0-9a-f]{64}")


def pruefe_lock(lock: dict) -> list[str]:
    """Liefert Fehlertexte für ungültige Lock-Einträge (leer = in Ordnung)."""
    fehler: list[str] = []
    dateien = lock.get("dateien") if isinstance(lock, dict) else None
    if not isinstance(dateien, list):
        return ["Feld „dateien“ fehlt oder ist keine Liste"]
    for i, e in enumerate(dateien):
        if not isinstance(e, dict) or not ({"ordner", "datei", "fileId", "sha256"} <= set(e)
                                           <= {"ordner", "datei", "fileId", "sha256", "uebernommen"}):
            fehler.append(f"Eintrag {i}: Felder ordner, datei, fileId, sha256 (uebernommen) erwartet")
            continue
        if "uebernommen" in e and not (isinstance(e["uebernommen"], str)
                                       and re.fullmatch(r"\d{4}-\d{2}-\d{2}", e["uebernommen"])):
            fehler.append(f"Eintrag {i}: uebernommen ist kein Datum")
        if not isinstance(e["ordner"], str) or not LOCK_ORDNER.fullmatch(e["ordner"]):
            fehler.append(f"Eintrag {i}: Ordner nicht erlaubt: {e['ordner']!r}")
        if not isinstance(e["datei"], str) or not LOCK_DATEI.fullmatch(e["datei"]) or len(e["datei"]) > 200:
            fehler.append(f"Eintrag {i}: Dateiname nicht erlaubt: {e['datei']!r}")
        if type(e["fileId"]) is not int or not 0 < e["fileId"] < 10**9:
            fehler.append(f"Eintrag {i}: fileId keine positive Ganzzahl: {e['fileId']!r}")
        if not isinstance(e["sha256"], str) or not LOCK_SHA.fullmatch(e["sha256"]):
            fehler.append(f"Eintrag {i}: sha256 ungültig")
    return fehler


def lies_lock() -> dict:
    if not LOCK.exists():
        sys.exit(f"ABBRUCH: {LOCK.relative_to(REPO)} fehlt. Einmalig lokal erzeugen:\n"
                 f"  python3 werkzeuge/mako_wache.py lock-aus-spiegel")
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    fehler = pruefe_lock(lock)
    if fehler:
        sys.exit("ABBRUCH: werkzeuge/quellen.lock.json ungültig:\n  " + "\n  ".join(fehler[:20]))
    return lock


def schreibe_lock(lock: dict) -> None:
    lock["dateien"].sort(key=lambda e: (e["ordner"], e["datei"]))
    LOCK.write_text(json.dumps(lock, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


def cmd_lock_aus_spiegel(_: argparse.Namespace) -> int:
    eintraege, ohne_id = [], []
    for wurzel in (ARBEITSORDNER / SPIEGEL_REL, ARBEITSORDNER / WDB_REL):
        if not wurzel.is_dir():
            print(f"Hinweis: {wurzel} fehlt — übersprungen")
            continue
        for pfad in sorted(wurzel.rglob("*")):
            if not pfad.is_file():
                continue
            rel = pfad.parent.relative_to(ARBEITSORDNER).as_posix()
            pdf_erlaubt = pfad.suffix.lower() == ".pdf" and rel.endswith(PDF_ORDNER)
            if pfad.suffix.lower() != ".xlsx" and not pdf_erlaubt:
                continue
            m = RE_FILEID.search(pfad.name)
            if not m:
                ohne_id.append(str(pfad.relative_to(ARBEITSORDNER)))
                continue
            eintraege.append({
                "ordner": pfad.parent.relative_to(ARBEITSORDNER).as_posix(),
                "datei": pfad.name,
                "fileId": int(m.group(1)),
                "sha256": sha256(pfad),
            })
    lock = {"hinweis": "Erzeugt von werkzeuge/mako_wache.py — Bestand des Dokumentspiegels, "
                       "den die Pipeline liest. Nicht von Hand pflegen.",
            "erzeugt": date.today().isoformat(), "dateien": eintraege}
    schreibe_lock(lock)
    print(f"{len(eintraege)} Dateien ins Lock geschrieben: {LOCK.relative_to(REPO)}")
    if ohne_id:
        print(f"\n{len(ohne_id)} Datei(en) ohne erkennbare fileId — NICHT im Lock (in der CI "
              f"nicht verfügbar; bei Bedarf mit fileId im Namen ablegen):")
        for p in ohne_id:
            print("  ", p)
    return 0


# --------------------------------------------------------------------------- Prüfen

def einordnen(lock: dict, docs: dict[int, Dokument], heute: date | None = None) -> dict:
    heute = heute or date.today()
    gesperrt = {e["fileId"] for e in lock["dateien"]}
    hoechste = max(gesperrt)
    familien, linien = set(), set()
    for e in lock["dateien"]:
        d = docs.get(e["fileId"])
        endung = Path(e["datei"]).suffix.lstrip(".").lower() or (d.endung if d else "")
        if d:
            familien.add((d.familie, endung))
            linien.add((d.linie, endung))
        elif m := merkmale(e["datei"]):
            # Von der Plattform genommen und unter neuer fileId erneut veröffentlicht (APERAK AHB 1.1
            # im Dezember 2026) — ohne den Dateinamen gälte die neue Datei als neue Version.
            familien.add((m["familie"], endung))
            linien.add((m["linie"], endung))

    befund = {"hoechsteGesperrt": hoechste, "korrekturen": [], "formatwechsel": [],
              "konsultation": [], "abgelaufen": [], "unbeachtet": 0}
    for fid, d in sorted(docs.items()):
        if fid <= hoechste or fid in gesperrt:
            continue
        eintrag = {"fileId": fid, "titel": d.titel, "familie": d.familie, "datei": d.dateiname()
                   if d.endung else None, "gueltigAb": d.gueltigAb.isoformat(),
                   "stand": d.stand.isoformat(), "frei": d.isFree, "endung": d.endung}
        if d.endung not in AUSWERTBAR or not d.isFree:
            befund["unbeachtet"] += 1
        elif d.gueltigBis and d.gueltigAb < d.gueltigBis < heute:
            befund["unbeachtet"] += 1          # zwischenzeitliche, schon wieder abgelöste Fassung
        elif d.ist_konsultation:
            befund["konsultation"].append(eintrag)
        elif (d.familie, d.endung) in familien:
            befund["korrekturen"].append(eintrag)
        elif (d.linie, d.endung) in linien:
            befund["formatwechsel"].append(eintrag)
        else:
            befund["unbeachtet"] += 1
    neueste = {}
    for fid in gesperrt:
        if fid in docs:
            neueste[docs[fid].familie] = max(neueste.get(docs[fid].familie, 0), fid)
    for fid in sorted(gesperrt):
        d = docs.get(fid)
        if d and neueste.get(d.familie, 0) > fid:
            continue                       # eine jüngere Fassung derselben Familie liegt schon im Lock
        # Nur VORZEITIG beendete Fassungen melden (abgelöst durch eine Korrektur oder
        # zurückgezogen) — das reguläre Ende eines Formatstands (31.03./30.09.) ist kein Befund.
        regulaer = d is not None and d.gueltigBis is not None and (d.gueltigBis.month, d.gueltigBis.day) in ((3, 31), (9, 30))
        if d and d.gueltigBis and d.gueltigAb < d.gueltigBis < heute and not regulaer:
            befund["abgelaufen"].append({"fileId": fid, "titel": d.titel,
                                         "gueltigBis": d.gueltigBis.isoformat()})
    return befund


def bericht_md(b: dict) -> str:
    z = [f"# Formatwache — {date.today():%d.%m.%Y}", ""]
    z.append(f"Höchste fileId im Lock: {b['hoechsteGesperrt']}")
    z.append("")

    def tabelle(titel: str, eintraege: list[dict]) -> None:
        z.append(f"## {titel} ({len(eintraege)})")
        z.append("")
        if not eintraege:
            z.extend(["keine", ""])
            return
        z.append("| fileId | Dokument | gültig ab | Stand |")
        z.append("|---|---|---|---|")
        for e in eintraege:
            z.append(f"| {e['fileId']} | {e['titel']} | {e['gueltigAb']} | {e['stand']} |")
        z.append("")

    tabelle("Fehlerkorrekturen bestehender Fassungen — werden automatisch übernommen", b["korrekturen"])
    tabelle("Neue Versionen (Formatwechsel) — brauchen einen neuen Formatstand-Ordner", b["formatwechsel"])
    tabelle("Konsultationsfassungen — nur Vorschau", b["konsultation"])
    if b["abgelaufen"]:
        z.append(f"## Im Lock, auf der Plattform vorzeitig beendet ({len(b['abgelaufen'])})")
        z.append("")
        for e in b["abgelaufen"]:
            z.append(f"* {e['fileId']} — {e['titel']} (gültig bis {e['gueltigBis']})")
        z.append("")
    z.append(f"Nicht ausgewertet (DOCX/XML, kostenpflichtig oder nicht im Bestand): {b['unbeachtet']}")
    return "\n".join(z) + "\n"


def github_output(**werte: str) -> None:
    ziel = os.environ.get("GITHUB_OUTPUT")
    if ziel:
        with open(ziel, "a", encoding="utf-8", newline="\n") as f:
            for k, v in werte.items():
                f.write(f"{k}={v}\n")


def pruefe_lock_gegen_plattform(lock: dict, docs: dict[int, "Dokument"]) -> list[int]:
    """fileIds im Lock, die über der höchsten fileId der Plattform liegen (Sicherheitsaudit 3,
    ASEC-04): Ein solcher Eintrag hebt die Sperrgrenze an und macht die Wache blind."""
    if not docs:
        return []
    grenze = max(docs)
    return sorted({e["fileId"] for e in lock["dateien"] if e["fileId"] > grenze})


def cmd_pruefen(_: argparse.Namespace) -> int:
    lock = lies_lock()
    docs = plattform()
    zu_hoch = pruefe_lock_gegen_plattform(lock, docs)
    if zu_hoch:
        sys.exit(f"ABBRUCH: quellen.lock.json enthält fileIds über der höchsten der Plattform "
                 f"({max(docs)}): {zu_hoch[:5]} — Lock prüfen.")
    befund = einordnen(lock, docs)
    AUSGABE.mkdir(parents=True, exist_ok=True)
    (AUSGABE / "befund.json").write_text(json.dumps(befund, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    (AUSGABE / "befund.md").write_text(bericht_md(befund), encoding="utf-8", newline="\n")
    print(bericht_md(befund))
    ids = [e["fileId"] for e in befund["korrekturen"] + befund["formatwechsel"]]
    # korrekturen: gemeldete fileIds für den Strukturwächter im Job „vorschlagen“. Als
    # Job-Ausgabe, nicht als Artefakt: Artefakte kann jeder Job desselben Laufs ersetzen,
    # auch „aufbereiten“, der die fremden Dokumente verarbeitet (Audit 5, CSEC-01).
    github_output(korrektur=str(bool(befund["korrekturen"])).lower(),
                  formatwechsel=str(bool(befund["formatwechsel"])).lower(),
                  kennung=str(max(ids)) if ids else "",
                  korrekturen=",".join(str(e["fileId"]) for e in befund["korrekturen"]))
    if befund["formatwechsel"]:
        return EXIT_FORMATWECHSEL
    return EXIT_KORREKTUR if befund["korrekturen"] else EXIT_NICHTS


# --------------------------------------------------------------------------- Spiegel

# Zip-Bomben (Audit 4, BSEC-06): XLSX sind ZIP-Archive. Die Download-Grenze begrenzt
# nur die gepackte Größe.
# Echte BDEW-Dokumente liegen weit unter beiden Grenzen (prüfbar mit „zip-pruefen“).
ZIP_MAX_ENTPACKT = 2 << 30     # 2 GiB entpackt insgesamt
ZIP_MAX_VERHAELTNIS = 300      # entpackt : gepackt (Deflate-Bomben liegen bei ~1000:1)


def pruefe_zip(pfad: Path) -> tuple[int, float]:
    """Entpackte Größe und Verhältnis eines ZIP-Formats; ValueError über den Grenzen."""
    with zipfile.ZipFile(pfad) as z:
        infos = z.infolist()
        gesamt = sum(i.file_size for i in infos)
        gepackt = sum(i.compress_size for i in infos) or 1
    verhaeltnis = gesamt / gepackt
    if gesamt > ZIP_MAX_ENTPACKT or verhaeltnis > ZIP_MAX_VERHAELTNIS:
        raise ValueError(f"{pfad.name}: entpackt {gesamt >> 20} MB, Verhältnis {verhaeltnis:.0f}:1 — "
                         f"über der Grenze ({ZIP_MAX_ENTPACKT >> 20} MB, {ZIP_MAX_VERHAELTNIS}:1), abgelehnt")
    return gesamt, verhaeltnis


def lade(fid: int, ziel: Path, erwartet: str | None = None) -> str:
    ziel.parent.mkdir(parents=True, exist_ok=True)
    if ziel.exists() and erwartet and sha256(ziel) == erwartet:
        return erwartet
    tmp = ziel.with_suffix(ziel.suffix + ".tmp")
    tmp.write_bytes(hole(f"{BASIS}/downloadFile/{fid}"))
    if ziel.suffix.lower() == ".xlsx":
        try:
            pruefe_zip(tmp)
        except (ValueError, zipfile.BadZipFile) as fehler:
            tmp.unlink()
            raise RuntimeError(f"fileId {fid}: {fehler}") from None
    pruef = sha256(tmp)
    if erwartet and pruef != erwartet:
        tmp.unlink()
        raise RuntimeError(f"SHA-256 weicht ab für {ziel.name} (fileId {fid}) — die Plattform "
                           f"liefert unter derselben ID eine andere Datei. Lock prüfen.")
    tmp.replace(ziel)
    return pruef


def cmd_zip_pruefen(_: argparse.Namespace) -> int:
    """Alle XLSX des Spiegels gegen die Zip-Grenzen prüfen (Kontrolle der Grenzwerte)."""
    fehler = 0
    dateien = sorted(p for p in ARBEITSORDNER.rglob("*") if p.suffix.lower() == ".xlsx")
    groesste = (0, 0.0, "")
    for pfad in dateien:
        try:
            gesamt, verh = pruefe_zip(pfad)
            if gesamt > groesste[0]:
                groesste = (gesamt, verh, pfad.name)
        except (ValueError, zipfile.BadZipFile) as ex:
            print("ÜBER DER GRENZE:", ex)
            fehler += 1
    print(f"{len(dateien)} Dateien geprüft, {fehler} über der Grenze; größte: {groesste[2]} "
          f"({groesste[0] >> 20} MB entpackt, {groesste[1]:.0f}:1)")
    return 1 if fehler else 0


def cmd_spiegel(a: argparse.Namespace) -> int:
    lock = lies_lock()
    eintraege = [e for e in lock["dateien"] if not a.nur_pdf or e["datei"].endswith(".pdf")]
    fehler, zurueckgezogen = 0, 0
    docs: dict[int, Dokument] | None = None
    for e in eintraege:
        try:
            lade(e["fileId"], ARBEITSORDNER / e["ordner"] / e["datei"], e["sha256"])
        except Exception as ex:  # noqa: BLE001
            docs = plattform() if docs is None else docs
            nachfolger = ersetzt_durch(e, docs)
            if nachfolger:
                print(f"Hinweis: {e['datei']} gibt es auf der Plattform nicht mehr, ersetzt durch fileId "
                      f"{nachfolger} — übernimmt der Schritt „uebernehmen“")
                zurueckgezogen += 1
                continue
            print("FEHLER:", ex)
            fehler += 1
    print(f"Spiegel: {len(eintraege) - fehler - zurueckgezogen}/{len(eintraege)} Dateien unter {ARBEITSORDNER}"
          + (f", {zurueckgezogen} zurückgezogen" if zurueckgezogen else ""))
    return 1 if fehler else 0


def ersetzt_durch(eintrag: dict, docs: dict[int, Dokument]) -> int | None:
    """Höhere fileId derselben Familie und Dateiart, wenn die Plattform den Lock-Eintrag nicht mehr führt.
    Steht der Eintrag noch in der Liste, ist ein Ladefehler ein Fehler (z. B. abweichende Prüfsumme)."""
    m = merkmale(eintrag["datei"])
    if eintrag["fileId"] in docs or not m:
        return None
    return max((f for f, d in docs.items() if d.familie == m["familie"] and d.endung == m["endung"]
                and f > eintrag["fileId"]), default=None)


def pdf_bestand(lock: dict, docs: dict[int, Dokument]) -> list[tuple[str, Dokument]]:
    """(Formatstand, Dokument) — je Formatstand die maßgeblichen PDF der beobachteten Dokumente (Linien
    im Lock, gleich in welcher Version: ein neuer Formatstand bringt neue Versionen)."""
    linien = {docs[e["fileId"]].linie for e in lock["dateien"] if e["fileId"] in docs}
    linien |= {m["linie"] for e in lock["dateien"] if (m := merkmale(e["datei"]))}
    beste: dict[tuple[str, str], tuple[tuple, Dokument]] = {}
    for d in docs.values():
        if d.endung != "pdf" or not d.isFree or d.ist_konsultation or d.linie not in linien:
            continue
        m = merkmale(d.dateiname())
        for fv in d.formatstaende(set(STAENDE.values())):
            schluessel = (fv, m["linie"])
            if schluessel not in beste or rang(m) > beste[schluessel][0]:
                beste[schluessel] = (rang(m), d)
    return [(fv, d) for (fv, _), (_, d) in sorted(beste.items(), key=lambda x: x[0])]


def cmd_lock_pdf(_: argparse.Namespace) -> int:
    """Je behandeltem Formatstand die gültigen PDF laden und ins Lock aufnehmen (einmalig bzw. nach
    einem Formatwechsel; laufende Korrekturen übernimmt „uebernehmen“)."""
    lock, docs = lies_lock(), plattform()
    vorhanden = {(e["ordner"], e["fileId"]) for e in lock["dateien"]}
    neu = 0
    for fv, d in pdf_bestand(lock, docs):
        ordner, name = f"{SPIEGEL_REL}/{fv}", d.dateiname()
        if (ordner, d.fileId) in vorhanden:
            continue
        if not LOCK_ORDNER.fullmatch(ordner) or not LOCK_DATEI.fullmatch(name):
            raise RuntimeError(f"Ablageort nicht erlaubt: {ordner!r} / {name!r} (fileId {d.fileId})")
        lock["dateien"].append({"ordner": ordner, "datei": name, "fileId": d.fileId,
                                "sha256": lade(d.fileId, ARBEITSORDNER / ordner / name)})
        print(f"{fv}  {name}")
        neu += 1
    schreibe_lock(lock)
    print(f"{neu} PDF ins Lock aufgenommen")
    return 0


# --------------------------------------------------------------------------- Übernehmen

def zielorte(d: Dokument, lock: dict, docs: dict[int, Dokument]) -> list[tuple[str, str]]:
    """(Ordner, Dateiname) je Ablage — dort, wo die Pipeline die Familie schon sucht."""
    if d.endung == "pdf":
        # für BDEW_Reader in jeden Formatstand, in dem die Fassung gilt …
        orte = [(f"{SPIEGEL_REL}/{fv}", d.dateiname()) for fv in d.formatstaende(set(STAENDE.values()))]
        if d.art not in ("AHB", "MIG", "EBD") and not d.ersatzname.startswith("anwendungs"):
            orte += _neben_bisheriger(d, lock, docs)      # … Codelisten und AF auch unter regelwerk/
        return orte
    return _neben_bisheriger(d, lock, docs)


def _neben_bisheriger(d: Dokument, lock: dict, docs: dict[int, Dokument]) -> list[tuple[str, str]]:
    """Anwendungsübersicht, Codelisten, AF: neben die bisherige Fassung derselben Familie unter regelwerk/."""
    for e in lock["dateien"]:
        alt = docs.get(e["fileId"])
        if alt and alt.familie == d.familie and not e["ordner"].startswith(SPIEGEL_REL):
            if alt.ersatzname.startswith("anwendungs"):
                return [(e["ordner"], f"Anwendungsuebersicht_{d.version}_LF_{d.fileId}.{d.endung}")]
            # Bisheriges Schema fortführen („CL_Konfigurationen_1.4_12342.pdf",
            # „AllgFestlegungen_6.1d_12145.pdf"): Die Leser suchen nach Präfix + Version.
            m = re.match(r"^(?P<praefix>.+)_[^_]+_\d+\.\w+$", e["datei"])
            if m:
                return [(e["ordner"], f"{m['praefix']}_{d.version}_{d.fileId}.{d.endung}")]
            return [(e["ordner"], d.dateiname())]
    return []


def lies_aenderungen(pruefsumme: str, stand: date) -> tuple[list[dict], str]:
    """(Änd-IDs dieses Stands, Hinweis) der Fassung mit dieser Prüfsumme aus ahbdaten/<FV>/aenderungen.json."""
    import lies_aenderungshistorie as lah      # braucht ahbdaten/, das es erst nach dem PDF-Lesen gibt
    dokument = next((d for _, d in lah.dokumente() if d.get("sha256") == pruefsumme), None)
    if dokument is None:
        return [], "Nicht gelesen: Im Formatstand gilt eine andere Fassung."
    treffer = lah.mit_stand(dokument["eintraege"], f"{stand:%d.%m.%Y}")
    if treffer:
        return treffer, ""
    return [], (f"Keine Änd-ID mit Stand {stand:%d.%m.%Y}; die Änderungshistorie des Dokuments hat "
                f"{len(dokument['eintraege'])} Einträge.")


def fuehre_dokumentenstand_nach(hoechste: int) -> None:
    if not DOKUMENTENSTAND.exists():
        return
    text = DOKUMENTENSTAND.read_text(encoding="utf-8")
    text = re.sub(r"hoechsteMakoFileId:\s*\d+", f"hoechsteMakoFileId: {hoechste}", text, count=1)
    text = re.sub(r'aktualisiert:\s*"[\d-]+"', f'aktualisiert: "{date.today().isoformat()}"', text, count=1)
    DOKUMENTENSTAND.write_text(text, encoding="utf-8", newline="\n")


def cmd_uebernehmen(_: argparse.Namespace) -> int:
    lock = lies_lock()
    docs = plattform()
    befund = einordnen(lock, docs)
    AUSGABE.mkdir(parents=True, exist_ok=True)
    protokoll = []
    for e in befund["korrekturen"]:
        d = docs[e["fileId"]]
        orte = zielorte(d, lock, docs)
        if not orte:
            protokoll.append({**e, "status": "kein Ablageort ermittelbar"})
            continue
        for ordner, name in orte:
            # Ablageort aus Plattform-Metadaten: gleiche Regeln wie für das Lock (NSEC-08)
            if not LOCK_ORDNER.fullmatch(ordner) or not LOCK_DATEI.fullmatch(name):
                raise RuntimeError(f"Ablageort nicht erlaubt: {ordner!r} / {name!r} (fileId {d.fileId})")
            ziel = ARBEITSORDNER / ordner / name
            pruef = lade(d.fileId, ziel)
            lock["dateien"].append({"ordner": ordner, "datei": name, "fileId": d.fileId,
                                    "sha256": pruef, "uebernommen": date.today().isoformat()})
        protokoll.append({**e, "status": "übernommen", "ablage": [f"{o}/{n}" for o, n in orte],
                          "sha256": pruef})
        print(f"übernommen: {d.fileId} {d.titel[:70]} -> {len(orte)} Ablage(n)")
    schreibe_lock(lock)
    if befund["korrekturen"]:
        fuehre_dokumentenstand_nach(max(e["fileId"] for e in lock["dateien"]))
    (AUSGABE / "uebernahme.json").write_text(json.dumps(protokoll, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    (AUSGABE / "uebernahme.md").write_text(uebernahme_md(protokoll), encoding="utf-8", newline="\n")
    return 0


def cmd_aenderungen(_: argparse.Namespace) -> int:
    """Änd-IDs der übernommenen PDF in den Bericht eintragen (nach lies_bdew_pdf.py)."""
    datei = AUSGABE / "uebernahme.json"
    if not datei.exists():
        print("Keine Übernahme in diesem Lauf — nichts einzutragen.")
        return 0
    protokoll = json.loads(datei.read_text(encoding="utf-8"))
    for p in protokoll:
        if p["endung"] == "pdf" and p.get("sha256"):
            p["aenderungen"], p["aendHinweis"] = lies_aenderungen(p["sha256"], date.fromisoformat(p["stand"]))
            print(f"{p['fileId']} {p['titel'][:70]}: {len(p['aenderungen'])} Änd-ID(s) {p['aendHinweis']}".rstrip())
    datei.write_text(json.dumps(protokoll, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    (AUSGABE / "uebernahme.md").write_text(uebernahme_md(protokoll), encoding="utf-8", newline="\n")
    return 0


def uebernahme_md(protokoll: list[dict]) -> str:
    z = ["## Übernommene Fassungen", ""]
    for p in protokoll:
        z.append(f"### {p['titel']} (fileId {p['fileId']})")
        z.append(f"Status: {p['status']}; Ablage: {', '.join(p.get('ablage', [])) or '—'}")
        z.append("")
        if p.get("familie", "").startswith("allgemeinefestlegungen"):
            z.append("> **Von Hand prüfen:** `_engine/daten/af-regeln.js` ist aus den Allgemeinen "
                     "Festlegungen von Hand abgeleitet. Die Regeln (Kapitelverweise, MP-ID-Typen, "
                     "Zeichensatz, Zeit) gegen die neue Fassung abgleichen.")
            z.append("")
        elif p.get("familie", "").startswith("codeliste"):
            z.append("Codeliste: Die Pipeline hat `_engine/daten/codelisten.js` neu erzeugt "
                     "(`scripts/codelisten_extractor.py`).")
            z.append("")
        if p.get("endung") == "xlsx":
            z.append("Änd-IDs: siehe das PDF derselben Fassung.")
        elif p.get("aenderungen"):
            z.append("| Änd-ID | Ort | Grund |")
            z.append("|---|---|---|")
            for a in p["aenderungen"]:
                z.append(f"| {a['id'] or 'ohne'} | {a['ort'][:80]} | {a['grund'][:120]} |")
        elif p.get("aendHinweis"):
            z.append(p["aendHinweis"])
        z.append("")
    return "\n".join(z) + "\n"


# --------------------------------------------------------------------------- Golden-Bericht

def _segmente(nachricht: object) -> list[str]:
    text = nachricht if isinstance(nachricht, str) else json.dumps(nachricht, ensure_ascii=False)
    return [s.strip() for s in re.split(r"(?<!\?)'", text) if s.strip()]


def cmd_golden_bericht(_: argparse.Namespace) -> int:
    """Welche Prüf-IDs erzeugen nach der Übernahme eine andere Nachricht — und wo?

    Vergleicht jede geänderte golden/messages.json mit ihrem Stand in HEAD. Ergebnis
    ist die Prüfliste für das Review: Jede Abweichung muss sich einer Änd-ID zuordnen
    lassen, sonst ist es ein Leser- oder Pipeline-Effekt (vgl. Protokoll 84.1).
    """
    lauf = subprocess.run(["git", "diff", "--name-only", "--", "*golden/messages.json"],
                          cwd=REPO, capture_output=True, text=True, check=True, encoding="utf-8")
    dateien = [z for z in lauf.stdout.splitlines() if z.strip()]
    z = ["## Golden-Abweichungen (erzeugte Nachrichten vorher → nachher)", ""]
    gesamt = 0
    for rel in dateien:
        alt_text = subprocess.run(["git", "show", f"HEAD:{rel}"], cwd=REPO,
                                  capture_output=True, text=True, encoding="utf-8").stdout or "{}"
        alt, neu = json.loads(alt_text), json.loads((REPO / rel).read_text(encoding="utf-8"))
        geaendert = sorted(p for p in set(alt) | set(neu) if alt.get(p) != neu.get(p))
        gesamt += len(geaendert)
        z.append(f"### {rel.removesuffix('/golden/messages.json')} — {len(geaendert)} Prüf-ID(s)")
        z.append("")
        for pid in geaendert[:60]:
            a, n = _segmente(alt.get(pid, "")), _segmente(neu.get(pid, ""))
            weg = [s for s in a if s not in n][:3]
            dazu = [s for s in n if s not in a][:3]
            status = "neu" if pid not in alt else "entfallen" if pid not in neu else "geändert"
            z.append(f"* **{pid}** ({status})"
                     + (f" — entfällt: `{' | '.join(weg)}`" if weg else "")
                     + (f" — kommt hinzu: `{' | '.join(dazu)}`" if dazu else ""))
        if len(geaendert) > 60:
            z.append(f"* … und {len(geaendert) - 60} weitere")
        z.append("")
    if not dateien:
        z.append("Keine — die erzeugten Nachrichten sind unverändert (nur Texte/Metadaten betroffen).")
    AUSGABE.mkdir(parents=True, exist_ok=True)
    (AUSGABE / "golden.md").write_text("\n".join(z) + "\n", encoding="utf-8", newline="\n")
    github_output(golden_geaendert=str(gesamt))
    print("\n".join(z))
    return 0


# --------------------------------------------------------------------------- Selbsttest

def selbsttest() -> int:
    """Erwartete Namen stammen aus dem vorhandenen Spiegel (docs/QUELLEN_MANIFEST.json)."""
    faelle = [
        ({"fileId": 11567, "title": "APERAK AHB 1.0 - informatorische Lesefassung ",
          "validFrom": "2025-10-01T00:00:00", "validTo": "2026-09-30T00:00:00"},
         "AHB_APERAK_1.0_20251001_20260930_20251001_ooox_11567.pdf"),
        ({"fileId": 11886, "title": "APERAK AHB 1.0 - informatorische Lesefassung - konsolidierte "
          "Lesefassung mit Fehlerkorrekturen Stand: 30.09.2025",
          "validFrom": "2025-10-01T00:00:00", "validTo": "2026-09-30T00:00:00"},
         "AHB_APERAK_1.0_20251001_20260930_20250930_xoxx_11886.pdf"),
        ({"fileId": 12271, "title": "UTILMD AHB Strom 2.1 - informatorische Lesefassung - konsolidierte "
          "Lesefassung mit Fehlerkorrekturen Stand: 29.06.2026",
          "validFrom": "2026-06-29T00:00:00", "validTo": "2026-09-30T00:00:00"},
         "AHB_UTILMD_S2.1_20260629_20260930_20260629_xoxx_12271.pdf"),
        ({"fileId": 12141, "title": "Entscheidungsbaum-Diagramme und Codelisten 4.3 - informatorische Lesefassung",
          "validFrom": "2026-10-01T00:00:00", "validTo": None},
         "EBD_4.3_20261001_99991231_20261001_ooox_12141.pdf"),
    ]
    docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    pdf = "application/pdf"
    fehler = 0
    for api, erwartet in faelle:
        d = Dokument.aus_api({**api, "isFree": True, "fileType": pdf})
        if d.dateiname() != erwartet:
            print(f"FEHLER Name: {d.dateiname()} != {erwartet}")
            fehler += 1
    assert formatstand(date(2026, 11, 19)) == "FV2610" and formatstand(date(2027, 2, 1)) == "FV2610"
    assert formatstand(date(2026, 4, 1)) == "FV2604" and formatstand(date(2026, 3, 31)) == "FV2510"
    # Einordnung: Korrektur derselben Version vs. neue Version
    lock = {"dateien": [{"ordner": f"{SPIEGEL_REL}/FV2610", "datei": "x.pdf", "fileId": 12141, "sha256": ""}]}
    neu = {
        12141: Dokument.aus_api({**faelle[3][0], "isFree": True, "fileType": pdf}),
        12370: Dokument.aus_api({"fileId": 12370, "isFree": True, "fileType": pdf,
                                 "title": "Entscheidungsbaum-Diagramme und Codelisten 4.3 - informatorische "
                                          "Lesefassung - konsolidierte Lesefassung mit Fehlerkorrekturen Stand: 19.11.2026",
                                 "validFrom": "2026-11-19T00:00:00", "validTo": None}),
        12400: Dokument.aus_api({"fileId": 12400, "isFree": True, "fileType": pdf,
                                 "title": "Entscheidungsbaum-Diagramme und Codelisten 4.4 - informatorische Lesefassung",
                                 "validFrom": "2027-04-01T00:00:00", "validTo": None}),
    }
    b = einordnen(lock, neu, heute=date(2026, 12, 4))
    if [e["fileId"] for e in b["korrekturen"]] != [12370] or [e["fileId"] for e in b["formatwechsel"]] != [12400]:
        print("FEHLER Einordnung:", json.dumps(b, ensure_ascii=False))
        fehler += 1
    # Lesefassungen als DOCX zählen nicht, auch wenn ihr PDF beobachtet wird.
    lock_pdf = {"dateien": [
        {"ordner": f"{REGELWERK_REL}/codelisten", "datei": "CL_Konfigurationen_1.4_12342.pdf",
         "fileId": 12342, "sha256": ""},
        {"ordner": f"{SPIEGEL_REL}/FV2610", "datei": "AHB_UTILMD_S2.2_x_12361.pdf", "fileId": 12361, "sha256": ""}]}
    def api(fid, typ, titel):
        return Dokument.aus_api({"fileId": fid, "isFree": True, "fileType": typ, "title": titel,
                                 "validFrom": "2026-11-19T00:00:00", "validTo": None})
    neu_pdf = {12342: api(12342, pdf, "Codeliste der Konfigurationen 1.4 - konsolidierte Lesefassung mit "
                                      "Fehlerkorrekturen Stand: 19.11.2026"),
               12361: api(12361, pdf, "UTILMD AHB Strom 2.2"),
               12500: api(12500, pdf, "Codeliste der Konfigurationen 1.4 - konsolidierte Lesefassung mit "
                                      "Fehlerkorrekturen Stand: 01.02.2027"),
               12501: api(12501, docx, "Codeliste der Konfigurationen 1.4 - informatorische Lesefassung - "
                                       "konsolidierte Lesefassung mit Fehlerkorrekturen Stand: 01.02.2027"),
               12502: api(12502, pdf, "UTILMD AHB Strom 2.2 - konsolidierte Lesefassung mit Fehlerkorrekturen "
                                      "Stand: 01.02.2027")}
    b = einordnen(lock_pdf, neu_pdf, heute=date(2027, 2, 2))
    if [e["fileId"] for e in b["korrekturen"]] != [12500, 12502] or b["formatwechsel"]:
        print("FEHLER Einordnung PDF-Familien:", json.dumps(b, ensure_ascii=False))
        fehler += 1
    if zielorte(neu_pdf[12500], lock_pdf, neu_pdf) != [
            (f"{SPIEGEL_REL}/FV2610", "codelistederkonfigurationen_1.4_20261119_99991231_20270201_xoxo_12500.pdf"),
            (f"{REGELWERK_REL}/codelisten", "CL_Konfigurationen_1.4_12500.pdf")]:
        print("FEHLER Ablagename Codeliste:", zielorte(neu_pdf[12500], lock_pdf, neu_pdf))
        fehler += 1
    if zielorte(neu_pdf[12502], lock_pdf, neu_pdf) != [
            (f"{SPIEGEL_REL}/FV2610", "AHB_UTILMD_S2.2_20261119_99991231_20270201_xoxo_12502.pdf")]:
        print("FEHLER Ablage AHB-PDF:", zielorte(neu_pdf[12502], lock_pdf, neu_pdf))
        fehler += 1
    # Zurückgezogene Datei, unter neuer fileId erneut veröffentlicht: keine neue Version, und der
    # Spiegel meldet sie als ersetzt statt als Fehler.
    aperak = {"ordner": f"{SPIEGEL_REL}/FV2610", "datei": "AHB_APERAK_1.1_20261001_99991231_20261001_oooo_12147.pdf",
              "fileId": 12147, "sha256": "0" * 64}
    neu_ap = {12371: api(12371, pdf, "APERAK AHB 1.1"), 12372: api(12372, docx, "APERAK AHB 1.1 - informatorische Lesefassung"),
              12373: api(12373, pdf, "APERAK AHB 1.2")}
    b = einordnen({"dateien": [aperak]}, neu_ap, heute=date(2026, 12, 24))
    if ([e["fileId"] for e in b["korrekturen"]], [e["fileId"] for e in b["formatwechsel"]]) != ([12371], [12373]) \
            or ersetzt_durch(aperak, neu_ap) != 12371 or ersetzt_durch(aperak, {**neu_ap, 12147: neu_ap[12371]}) is not None:
        print("FEHLER: zurückgezogene und erneut veröffentlichte Datei:", json.dumps(b, ensure_ascii=False))
        fehler += 1
    # Maßgebliche PDF je Formatstand: Korrektur vor Ausgangsfassung (auch bei kleinerer fileId),
    # jede Version in ihrem Zeitraum, nur beobachtete Dokumente
    def api_pdf(fid, titel, ab, bis=None):
        return Dokument.aus_api({"fileId": fid, "isFree": True, "fileType": pdf, "title": titel, "validFrom": ab, "validTo": bis})
    slp = "Codeliste der Standardlastprofile nach TU München-Verfahren 1.1"
    bestand = {d.fileId: d for d in (
        api_pdf(9092, slp, "2015-10-01T00:00:00"),
        api_pdf(9089, slp + " - konsolidierte Lesefassung mit Fehlerkorrekturen Stand: 22.05.2015", "2015-10-01T00:00:00"),
        api_pdf(12001, "Codeliste der Konfigurationen 1.3c", "2025-12-11T00:00:00", "2026-09-30T00:00:00"),
        api_pdf(12342, "Codeliste der Konfigurationen 1.4", "2026-11-19T00:00:00"),
        api_pdf(11563, "Regelungen zum Verzeichnisdienst 1.1", "2025-10-01T00:00:00"))}
    im_lock = {"dateien": [{**aperak, "datei": f"x_{f}.pdf", "fileId": f} for f in (9089, 12342, 12330)]}
    bestand |= {d.fileId: d for d in (api_pdf(12185, "ORDERS AHB 1.1b", "2026-10-01T00:00:00"),
                                      api_pdf(12330, "ORDERS AHB 1.1a", "2026-04-01T00:00:00", "2026-09-30T00:00:00"))}
    if [(fv, d.fileId) for fv, d in pdf_bestand(im_lock, bestand)] != [
            ("FV2604", 12330), ("FV2604", 12001), ("FV2604", 9089), ("FV2610", 12185), ("FV2610", 12342), ("FV2610", 9089)]:
        print("FEHLER PDF-Bestand:", [(fv, d.fileId) for fv, d in pdf_bestand(im_lock, bestand)])
        fehler += 1
    kaputt = Dokument.aus_api({"fileId": 10442, "isFree": True, "fileType": pdf, "title": "UTILMD AHB 4.0",
                               "validFrom": "2024-10-23T00:00:00", "validTo": "2024-10-23T00:00:00"})
    if kaputt.formatstaende({"FV2604", "FV2610"}) != []:  # Testdaten
        print("FEHLER: gültig-bis <= gültig-ab darf nicht als unbefristet gelten")
        fehler += 1
    if neu[12370].formatstaende({"FV2604", "FV2610"}) != ["FV2610"]:  # Testdaten
        print("FEHLER Formatstand der Korrektur")
        fehler += 1
    # Lock-Prüfung (NSEC-08, ASEC-04)
    gut = {"ordner": f"{SPIEGEL_REL}/FV2610", "datei": "AHB_UTILMD_S2.2_x_12362.pdf", "fileId": 12362,
           "sha256": "0" * 64}
    lock_faelle = [
        ({**gut}, True),
        ({**gut, "uebernommen": "2026-12-08"}, True),
        ({**gut, "datei": "../../x.js"}, False),
        ({**gut, "datei": ".git"}, False),
        ({**gut, "ordner": "/etc"}, False),
        ({**gut, "ordner": f"{SPIEGEL_REL}/../x"}, False),
        ({**gut, "fileId": True}, False),
        ({**gut, "fileId": "12362"}, False),
        ({**gut, "sha256": "x"}, False),
        ({**gut, "extra": 1}, False),
    ]
    for eintrag, erwartet in lock_faelle:
        if (not pruefe_lock({"dateien": [eintrag]})) != erwartet:
            print("FEHLER Lock-Prüfung:", eintrag)
            fehler += 1
    if pruefe_lock_gegen_plattform({"dateien": [{**gut, "fileId": 999999999}]}, neu) != [999999999] \
            or pruefe_lock_gegen_plattform({"dateien": [gut]}, neu) != []:
        print("FEHLER: Lock-fileId über der Plattform nicht erkannt")
        fehler += 1
    # Zip-Grenzen (BSEC-06): normale XLSX besteht, Zip-Bombe wird abgelehnt
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        normal, bombe = Path(tmp) / "normal.xlsx", Path(tmp) / "bombe.xlsx"
        with zipfile.ZipFile(normal, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("xl/workbook.xml", "<workbook>" + os.urandom(20000).hex() + "</workbook>")
        with zipfile.ZipFile(bombe, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("xl/workbook.xml", "A" * (20 << 20))
        try:
            pruefe_zip(normal)
        except ValueError:
            print("FEHLER: normale XLSX als Zip-Bombe abgelehnt")
            fehler += 1
        try:
            pruefe_zip(bombe)
            print("FEHLER: Zip-Bombe nicht erkannt")
            fehler += 1
        except ValueError:
            pass
    # fileId der Plattform nur als Ganzzahl (Audit 5, CSEC-08)
    global hole
    echt_hole = hole
    try:
        roh = [{"fileId": f, "fileType": "xlsx", "isFree": True, "title": "AHB UTILMD", "validFrom": "2026-10-01"}
               for f in (12370, "12371", 12372.5, True, -3, 10**10)]
        hole = lambda url, versuche=3: json.dumps({"data": roh}).encode()  # noqa: E731
        ids = sorted(plattform())
        if ids != [12370]:
            print(f"FEHLER: Plattform-fileIds nicht auf Ganzzahlen begrenzt: {ids}")
            fehler += 1
    finally:
        hole = echt_hole
    # Änd-IDs der übernommenen Fassung: Zuordnung über die Prüfsumme, Auswahl über den Status
    import lies_aenderungshistorie as lah
    echt_dokumente = lah.dokumente
    try:
        lah.dokumente = lambda: [("FV2610", {"name": "a.pdf", "sha256": "1" * 64, "eintraege": [
            {"id": "27360", "status": "Fehler (19.11.2026)"}, {"id": "27009", "status": "Genehmigt"}]})]
        aend = [lies_aenderungen("1" * 64, date(2026, 11, 19)), lies_aenderungen("1" * 64, date(2027, 2, 1)),
                lies_aenderungen("2" * 64, date(2026, 11, 19))]
        if [e["id"] for e in aend[0][0]] != ["27360"] or aend[0][1] or aend[1][0] or "2 Einträge" not in aend[1][1] \
                or aend[2][0] or "andere Fassung" not in aend[2][1]:
            print("FEHLER Änd-IDs:", aend)
            fehler += 1
    finally:
        lah.dokumente = echt_dokumente
    print("Selbsttest", "bestanden" if not fehler else f"mit {fehler} Fehler(n)")
    return 1 if fehler else 0


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Formatwache der BDEW-MaKo-Plattform")
    p.add_argument("befehl", nargs="?", choices=["lock-aus-spiegel", "pruefen", "spiegel", "uebernehmen",
                                                   "aenderungen", "golden-bericht", "zip-pruefen", "lock-pdf"])
    p.add_argument("--nur-pdf", action="store_true", help="bei „spiegel“: nur die PDF laden")
    p.add_argument("--selbsttest", action="store_true")
    a = p.parse_args()
    if a.selbsttest:
        raise SystemExit(selbsttest())
    if not a.befehl:
        p.error("Befehl angeben")
    raise SystemExit({"lock-aus-spiegel": cmd_lock_aus_spiegel, "pruefen": cmd_pruefen,
                      "spiegel": cmd_spiegel, "uebernehmen": cmd_uebernehmen, "aenderungen": cmd_aenderungen,
                      "golden-bericht": cmd_golden_bericht, "zip-pruefen": cmd_zip_pruefen,
                      "lock-pdf": cmd_lock_pdf}[a.befehl](a))
