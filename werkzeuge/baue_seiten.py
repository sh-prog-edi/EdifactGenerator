#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_seiten.py — erzeugt die Generatorseiten der AHB-Formular-Engine aus einer Vorlage
(Audit CQ-03).

Ebenso die beiden UTILMD-Vollformulare (Strom/Gas, `_vorlagen/vollformular.vorlage`) und die
kuratierten UTILMD-Masken (`_vorlagen/utilmd.vorlage` als gemeinsamer Rahmen, der Formularteil
je Sparte in `_vorlagen/utilmd-<sparte>-inhalt.vorlage`).

Die vierzehn Seiten (IFTSTA, INSRPT, ORDCHG, ORDERS, ORDRSP, QUOTES, REQOTE, MSCONS,
COMDIS, INVOIC, PRICAT, REMADV, PARTIN, UTILTS) unterscheiden sich nur in Format,
Fachbereich, AHB-Bezeichnung und Nachrichtenkennung je Formatstand, dem Präfix der
Vorgangsnummern und den Positionsgruppen. Diese Angaben stehen in
`_vorlagen/generatorseiten.json`, der gemeinsame Aufbau (Sicherheitskopf, Formular,
Skripte) in `_vorlagen/generator.vorlage`. Sicherheits- und Layoutkorrekturen werden damit
einmal in der Vorlage gemacht.

Aufruf:
    python3 werkzeuge/baue_seiten.py            # Seiten schreiben
    python3 werkzeuge/baue_seiten.py --pruefen  # nur prüfen, ob die Seiten der Vorlage entsprechen (Exit 1 sonst)

Bearbeiter: Claude — 20.12.2026
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
VORLAGE = REPO / "_vorlagen" / "generator.vorlage"
VORLAGE_VOLL = REPO / "_vorlagen" / "vollformular.vorlage"
VORLAGE_UTILMD = REPO / "_vorlagen" / "utilmd.vorlage"
TABELLE = REPO / "_vorlagen" / "generatorseiten.json"
STAENDE = [s["stand"] for s in json.loads((REPO / "werkzeuge" / "formatstaende.json").read_text(encoding="utf-8"))["staende"]]


def spannen(seite: dict, text) -> str:
    """Je Formatstand der Seite eine <span class="nur-<stand>">, jüngster zuerst; bei einer
    Fassung für alle Stände („einheitlich“, kein neuer Stand) der Text ohne Span."""
    if "einheitlich" in seite:
        e = seite["einheitlich"]
        return text(e["stand"], e)
    return "".join(f'<span class="nur-{st}">{text(st, seite["staende"][st])}</span>'
                   for st in sorted(seite["staende"], reverse=True))


def baue(seite: dict, vorlage: str) -> str:
    fmt, bereich = seite["format"], seite["pfad"].split("/")[0]
    je_stand = seite.get("staende") or {seite["einheitlich"]["stand"]: seite["einheitlich"]}
    juengster = max(je_stand)
    # ahbKurz: kürzere Bezeichnung für Titel und Pfadleiste, wo die Seite sie führt
    kurz = lambda s: s.get("ahbKurz", s["ahb"])
    titel = lambda st: f'{fmt} EDIFACT Test-Generator (AHB {kurz(je_stand[st])})'
    werte = {
        "FORMAT": fmt,
        "PFAD": seite["pfad"],
        "TITEL": titel(juengster),
        "CRUMBS": spannen(seite, lambda st, s: f'<a href="../../index.html">Startseite</a> / {st} / {bereich} / '
                                               f'<strong>{fmt} (AHB {kurz(s)})</strong>'),
        "SUB": spannen(seite, lambda st, s: f'{s["beschreibung"]} ({s["unh"]}) &middot; {fmt} AHB {s["ahb"]} &middot;'),
        "QUELLE": spannen(seite, lambda st, s: f'Datenquelle: {fmt} AHB {s["ahb"]}, BDEW-MAKO. Erzeugt '
                                               f'Testnachrichten (UNB-Testkennzeichen&nbsp;1).'),
        "META": seite.get("metaVariable", "formMeta"),
        "DAR": seite["darPrefix"],
        "POSSG": seite["posSgRegex"],
        "BESCHRIFTE": json.dumps({st: {"titel": titel(st)} for st in sorted(je_stand)}, ensure_ascii=False,
                                 separators=(",", ":")),
    }
    html = vorlage
    if "einheitlich" in seite:      # eine Fassung: keine Beschriftung je Stand
        html = html.replace("<script>EdiStand.beschrifte({{BESCHRIFTE}});</script>\n", "")
    for k, v in werte.items():
        html = html.replace("{{" + k + "}}", v)
    if "{{" in html:
        raise SystemExit(f"{seite['pfad']}: Platzhalter ohne Wert: {html[html.index('{{'):][:40]}")
    return html


def baue_voll(seite: dict, vorlage: str) -> str:
    """UTILMD-Vollformular je Sparte."""
    je_stand = seite["staende"]
    titel = lambda st: f'UTILMD AHB-Vollformular ({je_stand[st]["kennung"]})'
    werte = {
        "SPARTE": seite["sparte"],
        "PFAD": seite["pfad"],
        "TITEL": titel(max(je_stand)),
        "SUB": spannen(seite, lambda st, s: f'{s["unh"]} &middot; UTILMD AHB {s["ahb"]} &middot; '
                                            f'komplette Segmentstruktur je Prüf-ID,'),
        "QUELLE": spannen(seite, lambda st, s: f'Datenquelle: UTILMD AHB {s["ahb"]}, BDEW-MAKO. Erzeugt '
                                               f'Testnachrichten (UNB-Testkennzeichen&nbsp;1).'),
        "DAR": seite["darPrefix"],
        "BESCHRIFTE": json.dumps({st: {"titel": titel(st)} for st in sorted(je_stand)}, ensure_ascii=False,
                                 separators=(",", ":")),
    }
    html = vorlage
    for k, v in werte.items():
        html = html.replace("{{" + k + "}}", v)
    if "{{" in html:
        raise SystemExit(f"{seite['pfad']}: Platzhalter ohne Wert: {html[html.index('{{'):][:40]}")
    return html


def baue_utilmd(seite: dict, vorlage: str) -> str:
    """Kuratierte UTILMD-Maske je Sparte: gemeinsamer Rahmen, Formularinhalt der Sparte."""
    html = vorlage.replace("{{INHALT}}", (VORLAGE_UTILMD.parent / seite["inhalt"]).read_text(encoding="utf-8").rstrip("\n"))
    html = html.replace("{{PFAD}}", seite["pfad"])
    for k, v in seite["texte"].items():
        html = html.replace("{{" + k + "}}", v)
    # Datendateien, die nur eine Sparte lädt (Produktpaket 55001, Nutzdaten-Katalog …)
    html = re.sub(r"\{\{ZUSATZ:([\w.-]+)\}\}\n",
                  lambda m: (f"    <script>EdiStand.lade('pruef-ids/{m.group(1)}');</script>\n"
                             if m.group(1) in seite["zusatzdaten"] else ""), html)
    if "{{" in html:
        raise SystemExit(f"{seite['pfad']}: Platzhalter ohne Wert: {html[html.index('{{'):][:40]}")
    return html


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--pruefen", action="store_true", help="nur prüfen, nichts schreiben")
    args = ap.parse_args()
    tabelle = json.loads(TABELLE.read_text(encoding="utf-8"))
    vorlage, vorlage_voll = VORLAGE.read_text(encoding="utf-8"), VORLAGE_VOLL.read_text(encoding="utf-8")
    vorlage_utilmd = VORLAGE_UTILMD.read_text(encoding="utf-8")
    auftraege = ([(s, "index.html", lambda s: baue(s, vorlage)) for s in tabelle["seiten"]]
                 + [(s, "vollformular.html", lambda s: baue_voll(s, vorlage_voll)) for s in tabelle["vollformulare"]]
                 + [(s, "index.html", lambda s: baue_utilmd(s, vorlage_utilmd)) for s in tabelle["utilmd"]])
    abweichend = 0
    for seite, datei, bauer in auftraege:
        unbekannt = set(seite.get("staende") or [seite.get("einheitlich", {}).get("stand", STAENDE[-1])]) - set(STAENDE)
        if unbekannt:
            print(f"FEHLER {seite['pfad']}: unbekannter Formatstand {sorted(unbekannt)}")
            abweichend += 1
            continue
        ziel = REPO / seite["pfad"] / datei
        html = bauer(seite)
        alt = ziel.read_text(encoding="utf-8") if ziel.exists() else ""
        if alt == html:
            continue
        abweichend += 1
        if args.pruefen:
            print(f"ABWEICHUNG {seite['pfad']}/{datei} — mit werkzeuge/baue_seiten.py neu erzeugen "
                  f"(Änderungen gehören in _vorlagen/)")
        else:
            ziel.write_text(html, encoding="utf-8", newline="\n")
            print(f"geschrieben {seite['pfad']}/{datei}")
    # Erzeugte Seiten sind in der Duplikatsmessung ausgenommen (.jscpd.json) — gemessen
    # wird die Vorlage. Die Liste muss die erzeugten Seiten vollständig nennen.
    jscpd = REPO / ".jscpd.json"
    ignoriert = set(json.loads(jscpd.read_text(encoding="utf-8")).get("ignore", [])) if jscpd.exists() else set()
    for seite, datei, _ in auftraege:
        if f"{seite['pfad']}/{datei}" not in ignoriert:
            print(f"FEHLER .jscpd.json: erzeugte Seite {seite['pfad']}/{datei} fehlt in „ignore“")
            abweichend += 1
    if args.pruefen:
        print("Generatorseiten entsprechen der Vorlage." if not abweichend else f"{abweichend} Seite(n) weichen ab.")
        return 1 if abweichend else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
