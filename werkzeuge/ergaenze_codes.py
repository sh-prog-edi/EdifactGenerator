#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ergaenze_codes.py — fehlende Code-Werte aus der AHB-DOCX in die Prüfgrundlage.

Nachbearbeitungsskript nach dem Vorbild `teile_sts_positionen.py`: Es ergänzt in
`_form-meta.js` einzelne Code-Werte und in `_bedingungen.js` die dazugehörigen
Bedingungstexte. Der Generator (`baue_form_meta.py`) wird NICHT angefasst — er
überschreibt alle 36 Formular-Metas und hat dabei schon einmal
Zeitscheiben-Ergänzungen gelöscht (Fallstrick-Liste der Übergabe).

### Anlass

Die Fehlerkorrektur-Konsolidierung vom 19.11.2026 bringt mit Änd-ID 27452/27453/
27454 neue Zählertyp-Codes des iMS-Rollouts. In der Prüfgrundlage fehlten sie,
waren also im Formular nicht auswählbar (Protokoll Abschnitt 85).

### Was das Skript tut — und was bewusst nicht

Ergänzt werden ausschliesslich Codes, die das Dokument an einer Stelle führt, die
in der Prüfgrundlage schon existiert und dort schon eine Wertemenge hat. Also:
**nur hinzufügen, nie entfernen und nie neue Stellen anlegen.**

Warum nicht entfernen: Ein Code, den die Extraktion an einer Stelle nicht findet,
kann dort tatsächlich entfallen sein — oder die Extraktion hat ihn übersehen. Im
ersten Fall kostet ein überzähliger Code nichts (er wird nur angeboten), im
zweiten Fall nimmt ein Löschen dem Anwender eine gültige Angabe weg. Das Risiko
ist also einseitig. Konkretes Beispiel aus dem ersten Lauf: Z64 (Kraft/Licht)
fehlte in der Extraktion an sieben Stellen, steht aber im Dokument an sechs
anderen — kein Wegfall, sondern eine Zuordnungsfrage. Solche Fälle kommen in den
Bericht, nicht in die Datei.

**Der Abschnitt gehört in den Schlüssel.** SG10 CAV 7111 trägt je Abschnitt
verschiedene Wertemengen (Zählertyp, Verbrauchsart, Verwendungszweck). Ohne den
Abschnitt vermischen sie sich, und man hält Verwendungszweck-Codes für fehlende
Zählertypen.

### Aufrufe

    python3 werkzeuge/ergaenze_codes.py <AHB.docx> <_form-meta.js> <_bedingungen.js> \\
            --extrakt zwischen.json --bericht bericht.md --trocken
    python3 werkzeuge/ergaenze_codes.py --selbsttest

`--extrakt` legt die Extraktion ab bzw. nutzt sie wieder — das Lesen der DOCX
dauert mehrere Minuten.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))


# ------------------------------------------------------------------ Dateien

def lade_meta(pfad: Path) -> tuple[str, dict, str]:
    text = pfad.read_text(encoding="utf-8")
    m = re.search(r"^var (\w+) = (\{.*\});$", text, re.M | re.S)
    if not m:
        raise SystemExit(f"{pfad}: unerwarteter Aufbau")
    return m.group(1), json.loads(m.group(2)), text


def schreibe_meta(pfad: Path, text: str, name: str, daten: dict) -> None:
    rumpf = json.dumps(daten, ensure_ascii=False, separators=(",", ":"))
    # Ersatz als Funktion: sonst deutete re.sub die Maskierungen im JSON
    # (\n, \\) als Rückverweise und schriebe echte Steuerzeichen in die Datei.
    neu = re.sub(r"^var \w+ = \{.*\};$", lambda _: f"var {name} = {rumpf};",
                 text, count=1, flags=re.M | re.S)
    pfad.write_text(neu, encoding="utf-8")


def extrakt_laden(docx: Path | None, zwischen: Path | None) -> dict:
    if zwischen and zwischen.exists():
        return json.loads(zwischen.read_text(encoding="utf-8"))
    if not docx:
        raise SystemExit("ohne --extrakt-Datei muss die DOCX angegeben werden")
    from nested_ahb_reader import read_document
    daten = read_document(docx)
    if zwischen:
        zwischen.write_text(json.dumps(daten, ensure_ascii=False), encoding="utf-8")
    return daten


# ------------------------------------------------------------------ Vergleich

def _norm(t: object) -> str:
    return re.sub(r"\s+", " ", str(t or "")).strip().lower()


def schluessel(sg, seg, de, abschnitt) -> str:
    return f"{sg or '-'}|{seg or '-'}|{de or '-'}|{_norm(abschnitt)}"


def codes_aus_dokument(eintrag: dict) -> dict[str, dict[str, tuple[str, str]]]:
    """Je Stelle die Codes des Dokuments.

    Der Leser liefert eine Zeile je Code; Segmentgruppe, Segment, Datenelement
    und Abschnitt stehen nur in der Zeile, die sie einführt — fehlt die Angabe,
    gilt die letzte. So liest sich die AHB-Tabelle.
    """
    raus: dict[str, dict[str, tuple[str, str]]] = {}
    sg = seg = de = None
    abschnitt = ""
    for z in eintrag.get("lines", []):
        sg = z.get("segment_group_key") or sg
        seg = z.get("segment_code") or seg
        de = z.get("data_element") or de
        abschnitt = z.get("section_name") or abschnitt
        code = z.get("value_pool_entry")
        if not code:
            continue
        raus.setdefault(schluessel(sg, seg, de, abschnitt), {})[code] = (
            re.sub(r"\s+", " ", str(z.get("name") or "")).strip(),
            str(z.get("ahb_expression") or "").strip())
    return raus


def wertemengen_aus_meta(eintrag: dict) -> dict[str, list[list]]:
    """Je Stelle die `codes`-Listen der Prüfgrundlage — als Referenz, damit
    direkt angefügt werden kann. Eine Stelle kann in mehreren Instanzen
    vorkommen (wiederholte Segmentgruppen); alle werden gleich behandelt."""
    raus: dict[str, list[list]] = {}
    for inst in eintrag.get("instanzen", []):
        for d in inst.get("des", []):
            if not d.get("codes"):
                continue        # keine Wertemenge -> hier wird nichts angelegt
            raus.setdefault(schluessel(inst.get("sg"), inst.get("seg"),
                                       d.get("de"), inst.get("section")), []
                            ).append(d["codes"])
    return raus


def ermittle(extrakt: dict, meta: dict) -> tuple[list[dict], list[dict]]:
    """(zu ergänzen, nur-in-der-Prüfgrundlage) — letzteres nur als Bericht."""
    ergaenzen, ueberzaehlig = [], []
    for pid in sorted(extrakt):
        if pid not in meta:
            continue
        dok = codes_aus_dokument(extrakt[pid])
        mengen = wertemengen_aus_meta(meta[pid])
        for stelle, codes in dok.items():
            if stelle not in mengen:
                continue
            vorhanden = {c[0] for liste in mengen[stelle] for c in liste}
            for code, (name, expr) in codes.items():
                if code not in vorhanden:
                    ergaenzen.append({"pid": pid, "stelle": stelle, "code": code,
                                      "name": name, "expr": expr})
        for stelle, listen in mengen.items():
            if stelle not in dok:
                continue
            for liste in listen:
                for c in liste:
                    if c[0] not in dok[stelle]:
                        ueberzaehlig.append({"pid": pid, "stelle": stelle,
                                             "code": c[0], "name": c[1]})
    return ergaenzen, ueberzaehlig


def anfuegen(meta: dict, ergaenzen: list[dict]) -> int:
    """Codes an JEDE passende Wertemenge anhängen. Angehängt, nicht einsortiert:
    Die Reihenfolge der Wertemenge bestimmt die Vorbelegung des Formulars — ein
    neuer Code vorne drin würde die erzeugten Nachrichten verändern."""
    getroffen = 0
    for e in ergaenzen:
        for liste in wertemengen_aus_meta(meta[e["pid"]]).get(e["stelle"], []):
            if any(c[0] == e["code"] for c in liste):
                continue
            liste.append([e["code"], e["name"], e["expr"]])
            getroffen += 1
    return getroffen


# -------------------------------------------------------------- Bedingungen

def bedingungen_ergaenzen(text: str, neue: dict[str, str]) -> tuple[str, list[str]]:
    """Fehlende Bedingungstexte in `bedingungTexte` einsortieren (nach Nummer)."""
    vorhanden = set(re.findall(r'^\s*"(\d{1,4})"\s*:', text, re.M))
    offen = {n: t for n, t in neue.items() if n not in vorhanden}
    if not offen:
        return text, []
    zeilen = text.split("\n")
    # Einfügepunkt: vor der ersten Nummer, die groesser ist; sonst am Ende des Blocks
    for nr in sorted(offen, key=int):
        satz = f'    "{nr}": {json.dumps(offen[nr], ensure_ascii=False)},'
        ziel = None
        in_block = False
        for i, z in enumerate(zeilen):
            if re.match(r"^var bedingungTexte = \{", z):
                in_block = True
                continue
            if in_block and re.match(r"^\};", z):
                ziel = i
                break
            m = re.match(r'^\s*"(\d{1,4})"\s*:', z) if in_block else None
            if m and int(m.group(1)) > int(nr):
                ziel = i
                break
        if ziel is None:
            raise SystemExit("bedingungTexte-Block nicht gefunden")
        zeilen.insert(ziel, satz)
    return "\n".join(zeilen), sorted(offen, key=int)


def bedingungen_aus_dokument(extrakt: dict) -> dict[str, str]:
    """Bedingungstexte der Korrekturfassung (längste Fundstelle je Nummer)."""
    best: dict[str, str] = {}
    for eintrag in extrakt.values():
        for z in eintrag.get("lines", []):
            zelle = " ".join(str(z.get("conditions") or "").split())
            marken = list(re.finditer(r"\[(\d{1,4})\]", zelle))
            for i, m in enumerate(marken):
                nr = m.group(1)
                ende = marken[i + 1].start() if i + 1 < len(marken) else len(zelle)
                t = zelle[m.end():ende].strip()
                if len(t) >= 4 and (nr not in best or len(t) > len(best[nr])):
                    best[nr] = t
    return best


# ----------------------------------------------------------------- Bericht

def bericht_schreiben(pfad: Path, ergaenzen: list[dict], ueberzaehlig: list[dict],
                      bedingungen: list[str], quelle: str) -> None:
    z = [f"# Codes ergänzt — {quelle}", ""]
    nach_code: dict[str, list[dict]] = {}
    for e in ergaenzen:
        nach_code.setdefault(e["code"], []).append(e)
    z.append(f"## Ergänzt: {len(nach_code)} Code(s), {len(ergaenzen)} Nennung(en)")
    z.append("")
    for code, liste in sorted(nach_code.items()):
        e = liste[0]
        z += [f"### {code} — {e['name']}", "",
              f"* Stelle: `{e['stelle']}`",
              f"* AHB-Ausdruck: `{e['expr']}`",
              f"* Prüf-IDs ({len(liste)}): {', '.join(sorted(x['pid'] for x in liste))}", ""]
    if bedingungen:
        z += [f"## Bedingungstexte ergänzt: {', '.join(bedingungen)}", ""]
    nach2: dict[str, list[dict]] = {}
    for e in ueberzaehlig:
        nach2.setdefault(e["code"], []).append(e)
    z += [f"## Nur in der Prüfgrundlage — NICHT entfernt ({len(nach2)} Code(s))", "",
          "Siehe Kopfkommentar des Skripts: Das Risiko ist einseitig. Ein "
          "überzähliger Code wird nur angeboten; ein zu Unrecht entfernter nimmt "
          "dem Anwender eine gültige Angabe weg.", ""]
    for code, liste in sorted(nach2.items()):
        z.append(f"* `{code}` ({liste[0]['name']}) — {len(liste)} Nennung(en), "
                 f"Prüf-IDs {', '.join(sorted({x['pid'] for x in liste}))}")
    pfad.write_text("\n".join(z) + "\n", encoding="utf-8")


# --------------------------------------------------------------- Selbsttest

def selbsttest() -> int:
    fehler = 0

    def pruefe(b: bool, t: str) -> None:
        nonlocal fehler
        print(("  OK  " if b else " FAIL ") + t)
        if not b:
            fehler += 1

    meta = {"55001": {"instanzen": [
        {"sg": "SG10", "seg": "CAV", "section": "Zählertyp",
         "des": [{"de": "7111", "codes": [["MME", "moderne Messeinrichtung", "X"]]}]},
        {"sg": "SG10", "seg": "CAV", "section": "Verbrauchsart",
         "des": [{"de": "7111", "codes": [["Z64", "Kraft/Licht", "X"]]}]},
        {"sg": "SG10", "seg": "CAV", "section": "Zählertyp",
         "des": [{"de": "7111", "codes": [["MME", "moderne Messeinrichtung", "X"]]}]},
    ]}}
    extrakt = {"55001": {"lines": [
        {"segment_group_key": "SG10", "segment_code": "CAV", "data_element": "7111",
         "section_name": "Zählertyp", "value_pool_entry": "MME",
         "name": "moderne Messeinrichtung", "ahb_expression": "X", "conditions": ""},
        {"value_pool_entry": "MRL", "name": "Messeinrichtung RLM",
         "ahb_expression": "X [600]", "conditions": "[600] Hinweis: erst ab 2027"},
        {"section_name": "Verbrauchsart", "value_pool_entry": "ZZZ",
         "name": "Neuer Verbrauchscode", "ahb_expression": "X", "conditions": ""},
    ]}}

    erg, ueb = ermittle(extrakt, meta)
    pruefe({e["code"] for e in erg} == {"MRL", "ZZZ"},
           f"beide neuen Codes erkannt (sind {sorted({e['code'] for e in erg})})")
    mrl = [e for e in erg if e["code"] == "MRL"][0]
    pruefe("zählertyp" in mrl["stelle"], f"MRL im Abschnitt Zählertyp ({mrl['stelle']})")
    zzz = [e for e in erg if e["code"] == "ZZZ"][0]
    pruefe("verbrauchsart" in zzz["stelle"],
           f"ZZZ im Abschnitt Verbrauchsart ({zzz['stelle']}) — Abschnitte nicht vermischt")
    pruefe(not any(e["code"] == "Z64" for e in erg), "Z64 nicht als fehlend gemeldet")

    getroffen = anfuegen(meta, erg)
    pruefe(getroffen == 3, f"MRL in BEIDE Zählertyp-Instanzen, ZZZ in eine (sind {getroffen})")
    zaehl = meta["55001"]["instanzen"][0]["des"][0]["codes"]
    pruefe(zaehl[0][0] == "MME" and zaehl[-1][0] == "MRL",
           "neuer Code ANGEHAENGT, Vorbelegung unveraendert")
    pruefe(anfuegen(meta, erg) == 0, "idempotent — zweiter Lauf aendert nichts")

    txt = 'var bedingungTexte = {\n    "215": "alt",\n    "700": "spaeter",\n};\n'
    neu, erg_b = bedingungen_ergaenzen(txt, {"600": "Hinweis: erst ab 2027", "215": "x"})
    pruefe(erg_b == ["600"], f"nur die fehlende Bedingung ergaenzt (ist {erg_b})")
    pruefe(neu.index('"600"') > neu.index('"215"') and neu.index('"600"') < neu.index('"700"'),
           "nach Nummer einsortiert")
    pruefe('"215": "alt"' in neu, "bestehender Text unberuehrt")

    bed = bedingungen_aus_dokument(extrakt)
    pruefe(bed.get("600", "").startswith("Hinweis: erst ab 2027"),
           f"Bedingungstext aus dem Dokument gelesen ({bed.get('600')!r})")

    print(f"\n{'SELBSTTEST OK' if fehler == 0 else str(fehler) + ' FEHLER'}")
    return 1 if fehler else 0


# ---------------------------------------------------------------------- CLI

def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.split("###")[0].strip())
    p.add_argument("docx", nargs="?", type=Path)
    p.add_argument("formmeta", nargs="?", type=Path)
    p.add_argument("bedingungen", nargs="?", type=Path)
    p.add_argument("--extrakt", type=Path, help="Zwischenspeicher der Extraktion")
    p.add_argument("--bericht", type=Path)
    p.add_argument("--trocken", action="store_true")
    p.add_argument("--selbsttest", action="store_true")
    a = p.parse_args()

    if a.selbsttest:
        return selbsttest()
    if not a.formmeta or not a.bedingungen:
        p.error("_form-meta.js und _bedingungen.js angeben (oder --selbsttest)")

    extrakt = extrakt_laden(a.docx, a.extrakt)
    name, meta, roh = lade_meta(a.formmeta)
    gemeinsam = [p_ for p_ in extrakt if p_ in meta]
    print(f"Dokument: {len(extrakt)} Prüf-IDs · Prüfgrundlage: {len(meta)} · "
          f"gemeinsam: {len(gemeinsam)}")
    if len(gemeinsam) < 0.5 * len(meta):
        print("ABBRUCH: zu wenig Überdeckung — passt die DOCX zu dieser Prüfgrundlage?")
        return 2

    ergaenzen, ueberzaehlig = ermittle(extrakt, meta)
    nach_code = sorted({e["code"] for e in ergaenzen})
    print(f"\nzu ergänzen: {len(ergaenzen)} Nennung(en), Codes {nach_code or '—'}")
    print(f"nur in der Prüfgrundlage (nicht entfernt): {len(ergaenzen and ueberzaehlig)} "
          f"Nennung(en), Codes {sorted({e['code'] for e in ueberzaehlig}) or '—'}")

    getroffen = anfuegen(meta, ergaenzen)
    gebraucht = {n for e in ergaenzen for n in re.findall(r"\[(\d{1,4})\]", e["expr"])}
    btext = a.bedingungen.read_text(encoding="utf-8")
    neu_btext, neue_bed = bedingungen_ergaenzen(
        btext, {n: t for n, t in bedingungen_aus_dokument(extrakt).items()
                if n in gebraucht})
    print(f"\nWertemengen ergänzt: {getroffen}")
    print(f"Bedingungen der neuen Codes: {sorted(gebraucht) or '—'} · "
          f"davon ergänzt: {neue_bed or '—'}")

    if a.bericht:
        bericht_schreiben(a.bericht, ergaenzen, ueberzaehlig, neue_bed,
                          a.docx.name if a.docx else str(a.extrakt))
        print(f"Bericht -> {a.bericht}")

    if a.trocken:
        print("\n(Trockenlauf — nichts geschrieben)")
        return 0
    schreibe_meta(a.formmeta, roh, name, meta)
    a.bedingungen.write_text(neu_btext, encoding="utf-8")
    print(f"\n-> {a.formmeta}\n-> {a.bedingungen}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
