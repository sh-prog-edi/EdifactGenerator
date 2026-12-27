#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
korrigiere_prozess_meta.py — gleicht `pruef-ids/_prozess-meta.js` gegen AHB und EBD ab.

Die Prozess-Meta steuert die Vorbelegung der UTILMD-Masken: Transaktionsgrund,
EBD-Nummer und der vorgeschlagene Antwortcode je Prüf-ID. Sie ist von Hand
angelegt worden und veraltet, sobald ein AHB oder ein Entscheidungsbaum
nachzieht. Maßgeblich sind:

  * der AHB der Prüf-ID  (`_form-meta.js`: STS+7 DE 9013 für den Grund,
    STS+E01 DE 1131 für die EBD-Nummer)
  * die Entscheidungsbaum-Diagramme (`_engine/daten/ebd-antwortcodes.js`:
    welche Codes ein EBD führt und zu welchem Cluster sie gehören)

Korrigiert werden nur Angaben, die den Quellen widersprechen:

  transaktionsgrund   nicht in der AHB-Codeliste  -> erster Code des AHB
  ebd                 nicht unter den AHB-EBD     -> passendes AHB-EBD
  antwortcluster      „zustimmung“, obwohl die   -> null (alle Codes wählbar)
                      Prüf-ID auch ablehnt
  antwortcode         im EBD nicht vorhanden oder -> erster Code des
                      im falschen Cluster            richtigen Clusters

Aufruf:  python3 werkzeuge/korrigiere_prozess_meta.py [--pruefen]
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from spiegel import UTILMD_ZIELE  # noqa: E402

GENERATOR = Path("edigen/EdifactGenerator")
EBD_DATEI = GENERATOR / "_engine/daten/ebd-antwortcodes.js"
ORDNER = UTILMD_ZIELE


def lade_js_objekt(pfad: Path) -> dict:
    return jsdaten.lies_daten(pfad)


def lade_prozessmeta(pfad: Path) -> dict:
    """`_prozess-meta.js` ist handgeschriebenes JavaScript — über node einlesen."""
    return jsdaten.lies_modul(pfad, fenster=False) or {}


def folge_verweis(ebds: dict, key: str) -> tuple[str, dict | None]:
    e, tiefe = ebds.get(key), 0
    while e and e.get("verweistAuf") and tiefe < 3:
        key, e, tiefe = e["verweistAuf"], ebds.get(e["verweistAuf"]), tiefe + 1
    return key, e


def ahb_angaben(instanzen: list) -> tuple[list[str], list[str]]:
    """(Transaktionsgründe, EBD-Nummern) laut AHB dieser Prüf-ID."""
    gruende: list[str] = []
    ebds: list[str] = []
    for inst in instanzen:
        if inst.get("seg") != "STS":
            continue
        kategorie = [c[0] for d in inst.get("des", []) if d["de"] == "9015" for c in d.get("codes", [])]
        if "7" in kategorie:
            for d in inst.get("des", []):
                if d["de"] == "9013" and d.get("pos", 2) == 2:
                    gruende += [c[0] for c in d.get("codes", [])]
        if "E01" in kategorie:
            for d in inst.get("des", []):
                if d["de"] == "1131":
                    ebds += [c[0] for c in d.get("codes", []) if re.fullmatch(r"(E|S|G|GS)_\d{3,4}", c[0])]
    return gruende, list(dict.fromkeys(ebds))


def ersetze_feld(text: str, pruefi: str, feld: str, wert: str | None) -> tuple[str, bool]:
    """Setzt ein Feld innerhalb des Eintrags einer Prüf-ID (JS-Objektliteral)."""
    muster = re.compile(r'("%s"\s*:\s*\{)((?:[^{}]|\{[^{}]*\})*?)(\b%s\s*:\s*)("[^"]*"|null)' % (pruefi, feld), re.S)
    m = muster.search(text)
    if not m:
        return text, False
    neu = f'{m.group(1)}{m.group(2)}{m.group(3)}{"null" if wert is None else chr(34) + wert + chr(34)}'
    return text[:m.start()] + neu + text[m.end():], True


def ist_sammelantwort(ebds: dict, ahbEbds: list[str], beschreibung: str) -> bool:
    """Trägt die Prüf-ID Zustimmung und Ablehnung („Antwort auf Anmeldung“, 55239)?

    Nennt der AHB den Ausgang, steht er in der Bezeichnung des Anwendungsfalls
    („Bestätigung Anmeldung“). Sonst sind alle Codes der EBD zulässig (DE9013 „X“ ohne
    Bedingung), auch die des Clusters Ablehnung (Fachaudit 3, F3-20)."""
    if re.search(r"bestätigung|zustimmung|ablehn?ung", beschreibung, re.I):
        return False
    return any(c.get("cluster") == "Ablehnung" for nr in ahbEbds
               for c in (folge_verweis(ebds, nr)[1] or {}).get("codes", {}).values())


def passendes_ebd(ebds: dict, ahbEbds: list[str], antwortcode: str | None, cluster: str) -> str:
    """Bevorzugt das AHB-EBD, das den Antwortcode im richtigen Cluster führt; sonst
    eines mit Codes des Clusters, sonst das erste des AHB."""
    treffer = None
    for kandidat in ahbEbds:
        _, e = folge_verweis(ebds, kandidat)
        if not e:
            continue
        codes = e.get("codes", {})
        if antwortcode in codes and (not cluster or codes[antwortcode].get("cluster") == cluster):
            return kandidat
        if treffer is None and cluster and any(c.get("cluster") == cluster for c in codes.values()):
            treffer = kandidat
    return treffer or ahbEbds[0]


def ersatzcodes(codes: dict, code: str, cluster: str) -> list[str]:
    """Mögliche Antwortcodes, wenn der bisherige nicht zum EBD passt.

    Vorrang: Codes des geforderten Clusters. Viele Entscheidungsbäume kennzeichnen
    nur die Ablehnungen — die übrigen Codes tragen kein Cluster und kommen für eine
    Bestätigung sehr wohl infrage."""
    moeglich = [c for c in sorted(codes)
                if c != "A**" and cluster and codes[c].get("cluster") == cluster]
    if not moeglich:
        moeglich = [c for c in sorted(codes) if c != "A**" and not codes[c].get("cluster")]
    if not moeglich and code not in codes:
        moeglich = [c for c in sorted(codes) if c != "A**"]
    return moeglich


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--pruefen", action="store_true", help="nur berichten, nichts schreiben")
    args = p.parse_args()

    alleEbd = lade_js_objekt(EBD_DATEI)
    bericht: list[str] = []
    zaehler = {"cluster": 0, "grund": 0, "ebd": 0, "code": 0}

    for stand, rel in ORDNER:
        pd = GENERATOR / rel / "pruef-ids"
        meta = lade_js_objekt(pd / "_form-meta.js")
        datei = pd / "_prozess-meta.js"
        prozess = lade_prozessmeta(datei)
        ebds = alleEbd.get(stand, {}).get("ebds", {})
        text = datei.read_text(encoding="utf-8")

        for pruefi, pm in prozess.items():
            eintrag = meta.get(pruefi)
            if not eintrag:
                continue
            gruende, ahbEbds = ahb_angaben(eintrag.get("instanzen", []))
            cluster = {"ablehnung": "Ablehnung", "zustimmung": "Zustimmung"}.get(pm.get("antwortcluster") or "", "")

            # 0. Cluster
            if cluster == "Zustimmung" and ist_sammelantwort(ebds, ahbEbds, eintrag.get("beschreibung", "")):
                text, ok = ersetze_feld(text, pruefi, "antwortcluster", None)
                if ok:
                    cluster = ""
                    zaehler["cluster"] += 1
                    bericht.append(f"{stand} {rel.split('/')[-1]} {pruefi}: Cluster Zustimmung -> offen")

            # 1. Transaktionsgrund
            grund = pm.get("transaktionsgrund")
            if grund and gruende and grund not in gruende:
                text, ok = ersetze_feld(text, pruefi, "transaktionsgrund", gruende[0])
                if ok:
                    zaehler["grund"] += 1
                    bericht.append(f"{stand} {rel.split('/')[-1]} {pruefi}: Grund {grund} -> {gruende[0]}")

            # 2. EBD-Nummer: bevorzugt das AHB-EBD, das den Antwortcode im richtigen
            #    Cluster führt; sonst das erste des AHB.
            ebd = pm.get("ebd")
            if ahbEbds and ebd and ebd not in ahbEbds:
                neu = passendes_ebd(ebds, ahbEbds, pm.get("antwortcode"), cluster)
                text, ok = ersetze_feld(text, pruefi, "ebd", neu)
                if ok:
                    zaehler["ebd"] += 1
                    bericht.append(f"{stand} {rel.split('/')[-1]} {pruefi}: EBD {ebd} -> {neu}")
                    ebd = neu

            # 3. Antwortcode gegen das (ggf. korrigierte) EBD
            code = pm.get("antwortcode")
            if code:
                quelle = ebd or (ahbEbds[0] if ahbEbds else None)
                _, e = folge_verweis(ebds, quelle) if quelle else (None, None)
                if e:
                    codes = e.get("codes", {})
                    passt = code in codes and (not cluster or not codes[code].get("cluster")
                                               or codes[code]["cluster"] == cluster)
                    moeglich = [] if passt else ersatzcodes(codes, code, cluster)
                    if moeglich:
                        text, ok = ersetze_feld(text, pruefi, "antwortcode", moeglich[0])
                        if ok:
                            zaehler["code"] += 1
                            bericht.append(f"{stand} {rel.split('/')[-1]} {pruefi}: Antwortcode {code} -> {moeglich[0]}"
                                           f" (aus {quelle}{', Cluster ' + cluster if cluster else ''})")

        if not args.pruefen:
            datei.write_text(text, encoding="utf-8", newline="\n")

    print(f"Prozess-Meta abgeglichen: {zaehler['grund']} Transaktionsgründe, "
          f"{zaehler['ebd']} EBD-Nummern, {zaehler['cluster']} Cluster, {zaehler['code']} Antwortcodes korrigiert")
    for zeile in bericht[:40]:
        print("   ", zeile)
    if len(bericht) > 40:
        print(f"    … und {len(bericht) - 40} weitere")


if __name__ == "__main__":
    main()
