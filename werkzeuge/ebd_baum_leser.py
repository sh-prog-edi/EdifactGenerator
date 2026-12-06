#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ebd_baum_leser.py — liest Entscheidungsbäume (E_xxxx) direkt aus der EBD-DOCX, für
die Kapitel, an denen ebdamame scheitert (E_0406/E_0407 Netznutzungsrechnung: über
200 Zeilen, Tabellen mit wechselnder Spaltenzahl durch verbundene Zellen; die
Konvertierung läuft in die Zeitgrenze).

Aufbau der Tabellen (Dokument, Abschnitt „Wie sind die EBD-Tabellen zu lesen?"):

    Prüfende Rolle: LF
    Nr. | Prüfschritt | Prüfergebnis | Code | Hinweis
    1   | Ist …?      | nein         | A01  | Cluster: Ablehnung auf Kopfebene …
    1   | Ist …?      | ja → 4       |      |

Je Prüfschritt zwei Zeilen (ja/nein); das Prüfergebnis nennt den Folgeschritt
(„ja → 4", auch ohne Pfeilzeichen „ja  430") oder endet („ja → Ende"); ein Code kann
auch auf einer Zeile mit Folgeschritt stehen (die Prüfung läuft weiter, der Code
wird gesammelt). Verbundene Zellen liefert python-docx mehrfach — sie werden über
das zugrunde liegende Zellelement zusammengefasst. Die Tabelle eines Kapitels kann
über Seitenumbrüche in mehrere Tabellen zerfallen.

Ergebnis je Kapitel im Format von ebd_docx_leser.lies():
    {"titel", "rolle", "codes": {Code: {"cluster", "text"}},
     "schritte", "verzweigungen", "bedingungen"}
(Wege und Bedingungen wie ebd_docx_leser.wege/notwendige_antworten.)

Aufruf:  python3 werkzeuge/ebd_baum_leser.py <EBD.docx> E_0406 [E_0407 …]
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import docx
from docx.table import Table
from docx.text.paragraph import Paragraph

sys.path.insert(0, str(Path(__file__).parent))

KAPITEL_RE = re.compile(r"^\s*((?:E|S|G)_\d{4}|GS_\d{3})[_\s]+(.+?)\s*$")
# Pfeil zum Folgeschritt: Symbolschrift (U+F0E0, in manchen Zellen als „à"
# gespeichert), „→", oder ganz ohne Zeichen („ja  430").
ERGEBNIS_RE = re.compile(r"^\s*(ja|nein)\b\s*[\uf0e0\u2192\u00e0>\-\u2013]*\s*(\d+|Ende)?", re.I)
CLUSTER_RE = re.compile(r"^\s*Cluster:\s*(Zustimmung|Ablehnung|Hinweis)\b\s*[:\-]?\s*", re.I)
ROLLE_RE = re.compile(r"Prüfende Rolle:\s*(\S+)")


def _logisch(zeile) -> list[str]:
    """Zellen einer Zeile, verbundene Zellen nur einmal."""
    out, zuletzt = [], None
    for c in zeile.cells:
        if c._tc is zuletzt:
            continue
        zuletzt = c._tc
        out.append(c.text)
    return out


def _text(s: str) -> str:
    return " ".join(s.split())


def lies_baeume(pfad: Path, schluessel: set[str]) -> dict[str, dict]:
    from ebd_docx_leser import notwendige_antworten

    d = docx.Document(str(pfad))
    folge_el = []
    for el in d.element.body.iterchildren():
        tag = el.tag.rsplit("}", 1)[-1]
        if tag == "p":
            folge_el.append(Paragraph(el, d))
        elif tag == "tbl":
            folge_el.append(Table(el, d))

    ergebnis: dict[str, dict] = {}
    for i, el in enumerate(folge_el):
        if not isinstance(el, Paragraph):
            continue
        m = KAPITEL_RE.match(el.text)
        if not m or m.group(1) not in schluessel:
            continue
        key, titel = m.group(1), _text(m.group(2))
        rolle = ""
        schritte: dict[str, str] = {}
        folge: dict[str, list[tuple[bool, str, str]]] = {}
        codes: dict[str, dict] = {}
        im_baum = False
        for nach in folge_el[i + 1:]:
            if isinstance(nach, Paragraph):
                if KAPITEL_RE.match(nach.text):
                    break
                continue
            for zeile in nach.rows:
                zellen = _logisch(zeile)
                erste = _text(zellen[0]) if zellen else ""
                r = ROLLE_RE.search(erste)
                if r:
                    rolle, im_baum = r.group(1), True
                    continue
                if not im_baum or len(zellen) < 4 or erste.lower().startswith("nr"):
                    continue
                if not re.fullmatch(r"\d+", erste):
                    continue
                nr, frage = erste, _text(zellen[1])
                e = ERGEBNIS_RE.match(_text(zellen[2]))
                if not e:
                    continue
                antwort = e.group(1).lower() == "ja"
                weiter = e.group(2) or ""          # „Ende" wie ebdamame
                code = _text(zellen[3]) if len(zellen) > 3 else ""
                hinweis = _text(zellen[4]) if len(zellen) > 4 else ""
                schritte.setdefault(nr, frage)
                folge.setdefault(nr, []).append((antwort, weiter, code))
                if code:
                    cluster = ""
                    c = CLUSTER_RE.match(hinweis)
                    if c:
                        cluster = c.group(1).capitalize()
                        hinweis = CLUSTER_RE.sub("", hinweis).strip()
                    vorhanden = codes.setdefault(code, {"cluster": "", "text": ""})
                    if cluster and not vorhanden["cluster"]:
                        vorhanden["cluster"] = cluster
                    if hinweis and hinweis not in vorhanden["text"]:
                        vorhanden["text"] = (vorhanden["text"] + " " + hinweis).strip()
        if not schritte:
            continue
        start = min(schritte, key=lambda x: (len(x), x))
        ergebnis[key] = {
            "titel": titel, "rolle": rolle, "codes": codes,
            "schritte": schritte,
            "verzweigungen": {nr: [[a, w, c] for a, w, c in e] for nr, e in folge.items()},
            "bedingungen": notwendige_antworten(start, folge),
        }
    return ergebnis


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    daten = lies_baeume(Path(sys.argv[1]), set(sys.argv[2:]))
    for k, e in daten.items():
        print(f"{k}: {len(e['schritte'])} Prüfschritte, {len(e['codes'])} Codes, Rolle {e['rolle']}",
              file=sys.stderr)
    print(json.dumps(daten, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
