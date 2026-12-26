#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_form_meta.py — erzeugt aus der neuen AHB-Datenbasis für jeden Generator-Ordner
die Datei `pruef-ids/_form-meta.js` (Formular-Meta der zentralen Engine).

Ablauf je Ordner:
  1. Prüf-IDs des Ordners aus der vorhandenen `_form-meta.js` ermitteln (seit dem
     Feldauswahl-Umbau gibt es keine einzelnen <PID>.js mehr)
  2. zugehörige AHB-Daten laden und in das Zeilenformat überführen, das
     `scripts/ahb_form_meta.py` erwartet (Feld `zeilentyp`)
  3. das Projektwerkzeug `ahb_form_meta.py` unverändert aufrufen
  4. Ergebnis als `_form-meta.js` schreiben

So bleibt die Aufbereitung in der Hand des vorhandenen Projektskripts; neu ist allein
die vollständige und korrigierte Datengrundlage.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import bedingungen

from spiegel import behalte_vorrang, herkunft, REPO, STAENDE
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from zwischendaten import pruefi_datei, pruefi_dateien, uebersicht_datei  # noqa: E402

GENERATOR = REPO
SKRIPT = GENERATOR / "scripts" / "ahb_form_meta.py"


def lies_form_meta(datei: Path) -> tuple[str, dict]:
    """Variablenname und Inhalt einer vorhandenen `_form-meta.js`."""
    if not datei.exists():
        return "formMeta", {}
    try:
        name, daten, _ = jsdaten.lies(datei)
    except SystemExit:
        return "formMeta", {}
    return name, daten


def pruefids_des_ordners(ordner: Path) -> list[str]:
    """Die Prüf-IDs, die der Ordner bereits führt (Schlüssel der `_form-meta.js`).

    Neue Prüf-IDs werden bewusst nicht automatisch aufgenommen: Ein neuer
    Anwendungsfall braucht mehr als Formular-Meta (Prozessbeschreibung, Verweise,
    Tests). Sie werden in `neue_pruefids` gemeldet.
    """
    _, meta = lies_form_meta(ordner / "_form-meta.js")
    return sorted(k for k in meta if re.fullmatch(r"\d{5}", k))


def ordnerkennung(ordner: Path) -> tuple[str, str | None]:
    """Format und ggf. Sparte (S/G) eines pruef-ids-Ordners, z. B. ('UTILMD', 'S')."""
    teile = ordner.parent.parts
    if teile[-2] == "UTILMD":
        return "UTILMD", {"Strom": "S", "Gas": "G"}[teile[-1]]
    return teile[-1], None


def neue_pruefids(ordner: Path, formatstand: str) -> list[str]:
    """Prüf-IDs, die die AHB-Daten für dieses Format führen, der Ordner aber nicht."""
    fmt, sparte = ordnerkennung(ordner)
    muster = re.compile(rf"^AHB_{fmt}_{sparte or ''}")
    vorhanden = set(pruefids_des_ordners(ordner))
    neu = []
    for datei in pruefi_dateien(STAENDE[formatstand]):
        if datei.stem in vorhanden or not re.fullmatch(r"\d{5}", datei.stem):
            continue
        quelle = json.loads(datei.read_text(encoding="utf-8"))["meta"].get("quelle", "")
        if muster.match(quelle):
            neu.append(datei.stem)
    return neu


UNH_NAMEN = {"0052": "Entwurfs-Version", "0051": "UN/CEFACT",
             "0057": "Versionsnummer der zugrundeliegenden BDEW-Nachrichtenbeschreibung"}


def repariere_unh(z: dict, fmt: str | None) -> dict:
    """UNH-Codezeilen, die beim Lesen der AHB-Tabelle zerfallen sind (18.12.2026):
    - Code in die Namensspalte umgebrochen: „COMDI“ / „Handelsunstimmigkeit S“ (COMDIS),
      „REMAD“ / „… V“ (REMADV) — die Codespalte ist für sechs Zeichen zu schmal;
    - Code nur in der Namensspalte: DE0057 „2.8e“ (INVOIC) ohne Codeeintrag."""
    if z.get("segment_code") != "UNH" or not z.get("data_element"):
        return z
    de, v, name = z["data_element"], z.get("value_pool_entry"), (z.get("name") or "").strip()
    if de == "0065" and fmt and v and v != fmt and fmt.startswith(v):
        rest = fmt[len(v):]
        if name.endswith(" " + rest) or name.endswith(rest):
            z = dict(z, value_pool_entry=fmt, name=name[: -len(rest)].strip())
    elif de in UNH_NAMEN and not v and re.fullmatch(r"[A-Z0-9][A-Za-z0-9.]{0,5}", name or "") \
            and name != UNH_NAMEN[de]:
        z = dict(z, value_pool_entry=name, name=UNH_NAMEN[de])
    return z


def als_zeilenformat(daten: dict, fmt: str | None = None) -> dict:
    """Wandelt die eigene AHB-Struktur in das vom Projektskript erwartete Format."""
    zeilen: list[dict] = []
    letzter_abschnitt = None
    for z in daten["lines"]:
        z = repariere_unh(z, fmt)
        abschnitt = (z.get("section_name") or "").strip()
        if abschnitt and abschnitt != letzter_abschnitt:
            zeilen.append({"zeilentyp": "segmentname", "section_name": abschnitt})
            letzter_abschnitt = abschnitt
        eintrag = {
            "zeilentyp": "datenelement" if z.get("data_element") else "segment_status",
            "section_name": abschnitt,
            "segment_group_key": z.get("segment_group_key"),
            "segment_code": z.get("segment_code"),
            "data_element": z.get("data_element"),
            "value_pool_entry": z.get("value_pool_entry"),
            "name": " ".join((z.get("name") or "").split()),
            # Zeilenumbrüche und doppelte Leerzeichen aus der Tabellenzelle tragen keine
            # Bedeutung („Muss [52]\nSoll [53]", „[505]  ∧ [565]").
            "ahb_expression": " ".join((z.get("ahb_expression") or "").split()),
            "conditions": z.get("conditions") or "",
        }
        # Stelle im Segment [Element, Komponente], wenn die Zwischendaten sie führen
        # (Quelle mit Segmentaufbau); sonst bestimmt ahb_form_meta sie aus dem Aufbau.
        if z.get("stelle") is not None:
            eintrag["stelle"] = list(z["stelle"])
        zeilen.append(eintrag)
    meta = dict(daten["meta"])
    meta["beschreibung"] = meta.get("description", "")
    return {"meta": meta, "lines": zeilen}


#: Segmentgruppen innerhalb einer SEQ-Gruppe der UTILMD
UNTERGRUPPEN = {"SG8": {"SG9", "SG10", "SG11"}}


def ergaenze_schalter(instanzen: list[dict]) -> None:
    """Trägt je Segmentinstanz die maschinell auswertbaren Bedingungen ein (`bedingungen.schaltregeln`).

    Die Bedingung einer Segmentgruppe gilt für die ganze Gruppe: Entfällt das CCI, entfällt auch sein CAV
    (Fachaudit 3, F3-19). Umkehrungen („LOC+Z22 bei ZAP, also LOC+Z16 ohne ZAP“) entstehen nur für die
    Lokation im SG5 und nur, wenn deren eigener Ausdruck eine nicht deutbare Voraussetzung trägt
    (55001 LOC+Z16 [67]). Ohne eigene Voraussetzung ist die Lokation immer anzugeben (55670 „Muss [2061]“, F3-18).
    """
    offen: set[int] = set()
    for inst in instanzen:
        texte = bedingungen.zerlege_bedingungstexte(inst.get("bedingungen", ""))
        regeln, ungedeutet = bedingungen.schaltregeln(inst.get("sgExpr") or inst.get("expr") or "", texte)
        if regeln:
            inst["schalter"] = regeln
        elif ungedeutet:
            offen.add(id(inst))

    lokationen = [i for i in instanzen if i.get("sg") == "SG5" and i["seg"] == "LOC"]
    mit = [i for i in lokationen if i.get("schalter")]
    ohne = [i for i in lokationen if id(i) in offen]
    if len(lokationen) == 2 and len(mit) == len(ohne) == 1 \
            and [r["art"] for r in mit[0]["schalter"]] == ["code_vorhanden"]:
        ohne[0]["schalter"] = [{**mit[0]["schalter"][0], "art": "code_fehlt", "abgeleitet": True}]

    kopf: dict[str, list[dict]] = {}     # Segmentgruppe -> Regeln ihres ersten Segments
    for inst in instanzen:
        sg, eigene = inst.get("sg"), inst.get("schalter", [])
        if inst.get("sgExpr"):
            eltern = next((g for g, unter in UNTERGRUPPEN.items() if sg in unter), None)
            kopf[sg] = kopf.get(eltern, []) + eigene
            kopf.update({unter: kopf[sg] for unter in UNTERGRUPPEN.get(sg, ())})
        else:
            eigene = [r for r in eigene if r not in kopf.get(sg, [])]
            kopf.setdefault(sg, [])
        alle = kopf[sg] if inst.get("sgExpr") else kopf[sg] + eigene
        if alle:
            inst["schalter"] = list(alle)


def baue(ordner: Path, formatstand: str) -> tuple[int, int]:
    name, bisher = lies_form_meta(ordner / "_form-meta.js")
    pruefids = pruefids_des_ordners(ordner)
    if not pruefids:
        return 0, 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp_pfad = Path(tmp)
        gefunden = 0
        herkuenfte: dict[str, dict] = {}
        for pruefi in pruefids:
            datei = pruefi_datei(STAENDE[formatstand], pruefi)
            if datei is None:
                continue
            daten = json.loads(datei.read_text(encoding="utf-8"))
            herkuenfte[pruefi] = herkunft(daten.get("meta") or {})
            (tmp_pfad / f"{pruefi}.json").write_text(
                json.dumps(als_zeilenformat(daten, ordnerkennung(ordner)[0]), ensure_ascii=False),
                encoding="utf-8"
            , newline="\n")
            gefunden += 1
        if not gefunden:
            return len(pruefids), 0
        ziel_json = tmp_pfad / "_meta.json"
        ergebnis = subprocess.run(
            [sys.executable, "-X", "utf8", str(SKRIPT.resolve()), str(tmp_pfad), str(ziel_json)],
            capture_output=True, text=True, encoding="utf-8",
        )
        if ergebnis.returncode != 0:
            print(f"   FEHLER {ordner}: {ergebnis.stderr.strip()[:200]}")
            return len(pruefids), 0
        meta = json.loads(ziel_json.read_text(encoding="utf-8"))

    behalten = []
    for pruefi, eintrag in meta.items():
        ergaenze_schalter(eintrag["instanzen"])
        eintrag.update(herkuenfte.get(pruefi, {}))
        if behalte_vorrang(eintrag, bisher.get(pruefi)):
            meta[pruefi] = bisher[pruefi]
            behalten.append(pruefi)
    if behalten:
        print(f"   Hinweis {ordner.relative_to(GENERATOR)}: {len(behalten)} Prüf-IDs aus Zwischendaten mit "
              f"Vorrang beibehalten (Tabellenfassung nicht jünger)")

    # Prüf-IDs ohne AHB-Daten (Quelle fehlt oder nicht lesbar) behalten ihren
    # bisherigen Eintrag, statt still aus dem Formular zu verschwinden.
    # Ohne Anwendungsübersicht (frischer Klon) setzt saeubere_beschreibungen nichts; dann
    # bleiben die bisherigen Bezeichnungen, statt auf die Spaltenköpfe des AHB zurückzufallen
    # (Audit N-01).
    if not uebersicht_datei(STAENDE[formatstand]).exists():
        for pruefi, eintrag in meta.items():
            if bisher.get(pruefi, {}).get("beschreibung"):
                eintrag["beschreibung"] = bisher[pruefi]["beschreibung"]
    fehlend = [p for p in pruefids if p not in meta]
    for pruefi in fehlend:
        meta[pruefi] = bisher[pruefi]
    if fehlend:
        print(f"   Hinweis {ordner.relative_to(GENERATOR)}: ohne AHB-Daten, unverändert: {', '.join(fehlend)}")
    meta = {k: meta[k] for k in sorted(meta)}

    ziel = ordner / "_form-meta.js"
    # Der bisherige Variablenname bleibt (MSCONS nutzt z. B. msconsFormMeta),
    # sonst finden die Seiten ihre Formular-Meta nicht mehr.
    jsdaten.schreibe(
        ziel, name, meta,
        kopf="// _form-meta.js - Formular-Meta (zentrale AHB-Formular-Engine).\n"
             "// Maschinell erzeugt mit scripts/ahb_form_meta.py - nicht von Hand pflegen.\n"
             "// Datengrundlage: AHB-Zwischendaten (ahbdaten/<FV>/<Gruppierung>/<Nachricht>/ahb/<Prüf-ID>.json).",
        nachsatz=f"if (typeof module !== 'undefined') module.exports = {name};\n")
    instanzen = sum(len(m["instanzen"]) for m in meta.values())
    return len(pruefids), instanzen


if __name__ == "__main__":
    gesamt_pid = gesamt_inst = 0
    neu_gemeldet: list[str] = []
    for formatstand in STAENDE:
        for ordner in sorted((GENERATOR / formatstand).rglob("pruef-ids")):
            n_pid, n_inst = baue(ordner, formatstand)
            for pruefi in neue_pruefids(ordner, formatstand):
                neu_gemeldet.append(f"{ordner.relative_to(GENERATOR)}: {pruefi}")
            if n_pid:
                rel = ordner.relative_to(GENERATOR)
                print(f"{str(rel):58s} {n_pid:4d} Prüf-IDs {n_inst:6d} Segmentinstanzen")
                gesamt_pid += n_pid
                gesamt_inst += n_inst
    print(f"\nGesamt: {gesamt_pid} Prüf-IDs, {gesamt_inst} Segmentinstanzen")
    if neu_gemeldet:
        print(f"\nNeue Prüf-IDs in den AHB-Daten, im Generator noch nicht geführt ({len(neu_gemeldet)}):")
        for zeile in neu_gemeldet:
            print("   ", zeile)
    if gesamt_pid == 0:
        sys.exit("FEHLER: keine Prüf-IDs gebaut — Generatorordner oder AHB-Daten fehlen")
