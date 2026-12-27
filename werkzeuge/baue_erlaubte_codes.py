#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_erlaubte_codes.py — welche Codes einer Codeliste lässt das AHB je Prüf-ID zu?

Bedingungen wie „Es sind nur die Artikelnummern erlaubt, die in der Codeliste … mit dem
entsprechenden Prüfidentifikator versehen sind" ([40] INVOIC) stehen am Datenelement, die
Codes in einem anderen Dokument. Die Zwischendaten `ahbdaten/` führen sie
unter `erlaubte_codes` aufgelöst. Dieses Werkzeug wertet damit den AHB-Ausdruck des
Datenelements aus und schreibt je Prüf-ID die zulässigen Codes nach
`_engine/daten/erlaubte-codes.js`:

    var erlaubteCodes = { "202610": {
      "listen":  [{ "name": "Codeliste der Artikelnummern und Artikel-ID", "version": "5.6", … }],
      "mengen":  [["9990001000053", …], …],
      "pruefis": { "31002": [{ "seg": "LIN", "de": "7140", "expr": "X ([50] ∧ …", "menge": 0,
                               "hart": true, "beleg": [[67, 0, "2"], …], "befristet": {…} }] },
      "gruppen": [["2", "Codeliste der Artikelnummern"], …],
      "texte":   { "9990001000053": ["Leistung", 0], … } } };

Auswertung als Mengen: ∧ = Schnitt, ∨ und ⊻ = Vereinigung; eine Bedingung ohne Codeliste
schränkt nicht ein. Hat eine Alternative keine Codeliste, aber ein Format („[957] Format:
n1-n2-n1-n8“), steht es unter `formate`: Zulässig ist, was in der Menge steht oder einem dieser
Formate entspricht (UTILMD 55218, Artikel-ID mit Gemeindeschlüssel). Das Ergebnis ist stets die Obermenge des Zulässigen — ein Code außerhalb
ist unter keiner Annahme über die übrigen Bedingungen erlaubt.

- `hart: false`: Die Bedingung verlangt mehr, als ausgewertet ist (Bezug auf ein anderes
  Segment, Marktrolle, Erläuterungstext), oder die Liste enthält OBIS-Kennzahlen. Der
  Validator meldet dann nur einen Hinweis.
- `befristet`: Codes, die laut Codeliste nur für Leistungszeiträume bis zu einem Datum
  anzuwenden sind (`bis`, JJJJMMTT), ggf. nur in einem Prozess (`nur`: GPKE = Strom, WiM).

- `texte`: Klartext und Kapitel (Nummer in `gruppen`) je Code, für die Auswahl im Formular; aus
  `codebezeichnungen` der Zwischendaten. Fehlt das Feld dort, bleiben die bisherigen Texte stehen.

Formatstände ohne `erlaubte_codes` in den Zwischendaten bleiben unverändert.

Aufruf (Arbeitsordner mit `ahbdaten/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/baue_erlaubte_codes.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jsdaten import lies_daten, schreibe  # noqa: E402
from spiegel import REPO, STAENDE  # noqa: E402
from zwischendaten import pruefi_dateien  # noqa: E402

ZIEL = REPO / "_engine" / "daten" / "erlaubte-codes.js"
VARIABLE = "erlaubteCodes"
KOPF = """// erlaubte-codes.js - zulässige Codes der Codelisten je Prüf-ID und Datenelement.
// MASCHINELL ERZEUGT durch werkzeuge/baue_erlaubte_codes.py - nicht von Hand pflegen.
// Obermenge des Zulässigen: Ein Code außerhalb der Menge ist laut AHB nicht erlaubt.
// Platzhalter der Codelisten (b, ee, AGS, KG, Messprodukt-Code …) löst der Validator auf."""
NACHSATZ = "if (typeof module !== 'undefined') module.exports = erlaubteCodes;\n"

#: Offene Punkte ohne Einfluss auf die Obermenge: Die Bildungsvorschrift der Artikel-ID löst der
#: Validator auf; „für die jeweilige Marktrolle“ (PRICAT 27002 [45]) umfasst die Codes aller Rollen.
AUFGELOEST = {"bildungsvorschrift", "marktrolle"}
RE_BEFRISTET = re.compile(r"\bbis einschließlich\s+(\d{2})\.(\d{2})\.(\d{4})")
RE_NUR = re.compile(r"\bNur (GPKE|WiM|GeLi Gas):")
#: Schreibfehler der Codeliste: OBIS-Kennzahl „1-1:2:29.0“ statt „1-1:2.29.0“ (Kap. 3.2, Mengenbilanzierung)
RE_OBIS_DOPPELPUNKT = re.compile(r"^(\d+-\w+:\w+):(\w+\.\w+)$")
#: „[942] Format: n1-n2-n1-n3“, „[941] Format: Artikelnummer“, „[71] Es muss der Code 9991000003030-01 sein“
RE_FORMAT = re.compile(r"^\[(\d+)\] Format: (n\d+(?:-n\d+)*|Artikelnummer)\s*$", re.M)
RE_EIN_CODE = re.compile(r"^\[(\d+)\] Es muss der Code (\d[\d-]+\d) sein\s*$", re.M)
RE_TOKEN = re.compile(r"\[(\d+)\]|\[[^\]]*\]|([()∧∨⊻])|(Muss|Soll|Kann|X|M|S|K|O)\b|(\S)")


def bereinigt(code: str) -> str:
    return RE_OBIS_DOPPELPUNKT.sub(r"\1.\2", code)


class AusdruckFehler(ValueError):
    pass


def zerlege(ausdruck: str) -> list:
    tokens: list = []
    for m in RE_TOKEN.finditer(ausdruck):
        nr, zeichen, status, rest = m.groups()
        if rest:
            raise AusdruckFehler(f"unerwartetes Zeichen {rest!r} in {ausdruck!r}")
        tokens.append(("bed", int(nr)) if nr else ("op", zeichen) if zeichen else ("status", status) if status else ("frei", None))
    return tokens


#: Zulässige Werte eines Teilausdrucks: Codes und Formate, dazu die beteiligten Bedingungen.
#: None statt der ersten beiden: keine Einschränkung.
OHNE = (None, None, frozenset())


def menge_des_ausdrucks(ausdruck: str, mengen: dict[int, frozenset[str]], formate: dict[int, str] | None = None
                        ) -> tuple[frozenset[str] | None, frozenset[str] | None, frozenset[int]]:
    """(zulässige Codes, zulässige Formate, beteiligte Bedingungen); (None, None, …) = keine Einschränkung.

    Bindung wie im AHB: nebeneinander stehende Teile und ∧ binden stärker als ⊻ und ∨.
    Mehrere Statusangaben („M [2] S [3]") sind Alternativen."""
    formate = formate or {}
    tokens, i = zerlege(ausdruck), 0

    def oder(a, b):
        return OHNE if a[0] is None or b[0] is None else (a[0] | b[0], a[1] | b[1], a[2] | b[2])

    def und(a, b):
        if a[0] is None or b[0] is None:
            return b if a[0] is None else a
        # Ein Format neben einer Codeliste grenzt nur weiter ein und bleibt außer Betracht (Obermenge).
        codes = (a[0] & b[0]) | (a[0] if b[1] else frozenset()) | (b[0] if a[1] else frozenset())
        return codes, a[1] if b[1] else frozenset(), a[2] | b[2]

    def alternativen():
        nonlocal i
        wert = verkettung()
        while i < len(tokens) and tokens[i] in (("op", "∨"), ("op", "⊻")):
            i += 1
            wert = oder(wert, verkettung())
        return wert

    def verkettung():
        nonlocal i
        wert = teil()
        while i < len(tokens) and (tokens[i] in (("op", "∧"), ("op", "(")) or tokens[i][0] in ("bed", "frei")):
            if tokens[i] == ("op", "∧"):
                i += 1
            wert = und(wert, teil())
        return wert

    def teil():
        nonlocal i
        if i >= len(tokens):
            raise AusdruckFehler(f"Ausdruck endet unerwartet: {ausdruck!r}")
        art, wert = tokens[i]
        i += 1
        if art == "bed":
            if wert in mengen:
                return mengen[wert], frozenset(), frozenset({wert})
            return (frozenset(), frozenset({formate[wert]}), frozenset()) if wert in formate else OHNE
        if art == "frei":
            return OHNE
        if (art, wert) == ("op", "("):
            inhalt = alternativen()
            if i >= len(tokens) or tokens[i] != ("op", ")"):
                raise AusdruckFehler(f"Klammer nicht geschlossen: {ausdruck!r}")
            i += 1
            return inhalt
        raise AusdruckFehler(f"unerwartet {wert!r} in {ausdruck!r}")

    ergebnis = None
    while i < len(tokens):
        if tokens[i][0] == "status":
            i += 1
            wert = OHNE if i >= len(tokens) or tokens[i][0] == "status" else alternativen()
        else:
            wert = alternativen()
        ergebnis = wert if ergebnis is None else oder(ergebnis, wert)
    return ergebnis if ergebnis is not None else OHNE


def befristung(text: str) -> dict | None:
    """„Nur GPKE: Nur anzuwenden für Leistungszeiträume bis einschließlich 31.12.2022“
    → {"bis": "20221231", "nur": "GPKE"}"""
    m = RE_BEFRISTET.search(text)
    if not m:
        return None
    nur = RE_NUR.search(text)
    return {"bis": m[3] + m[2] + m[1]} | ({"nur": nur[1]} if nur else {})


def regeln_der_pruefi(daten: dict, liste_nr) -> list[dict]:
    """Regeln einer Prüf-ID; `liste_nr(name)` liefert die Nummer der Codeliste."""
    zeilen = {z["index"]: z for z in daten["lines"]}
    je_bedingung: dict[int, list[dict]] = {}
    for e in daten.get("erlaubte_codes") or []:
        if e["bedeutung"] == "erlaubte_codes":
            je_bedingung.setdefault(e["bedingung"], []).append(e)
    mengen = {nr: frozenset(bereinigt(c) for e in liste for c in e["codes"]) for nr, liste in je_bedingung.items()
              if all(e["codes"] is not None for e in liste)}
    regeln: dict[tuple, dict] = {}
    for z in sorted({i for liste in je_bedingung.values() for e in liste for i in e["zeilen"]}):
        zeile = zeilen[z]
        if not zeile.get("data_element") or zeile.get("value_pool_entry"):
            continue
        ausdruck = " ".join((zeile["ahb_expression"] or "").split())
        schluessel = (zeile["segment_code"], zeile["data_element"], ausdruck)
        if schluessel in regeln:
            continue
        texte = zeile.get("conditions") or ""
        einzeln = {int(nr): frozenset({code}) for nr, code in RE_EIN_CODE.findall(texte)}
        muster = {int(nr): "n13" if f == "Artikelnummer" else f for nr, f in RE_FORMAT.findall(texte)}
        menge, frei, beteiligt = menge_des_ausdrucks(ausdruck, einzeln | mengen, muster)
        beteiligt = sorted(nr for nr in beteiligt if nr in je_bedingung)
        if menge is None or not beteiligt:
            continue
        quellen = [e for nr in beteiligt for e in je_bedingung[nr]]
        offen = {o for e in quellen for o in e["offen"]} - AUFGELOEST
        befristet = {c: b for e in quellen for g in e["einschraenkungen"] if (b := befristung(g["text"]))
                     for c in map(bereinigt, g["codes"]) if c in menge}
        regel = {"seg": schluessel[0], "de": schluessel[1], "expr": ausdruck, "menge": sorted(menge), "hart": not offen,
                 "beleg": [[e["bedingung"], liste_nr(e["codeliste"]), ", ".join(e["kapitel"])] for e in quellen]}
        if frei:
            regel["formate"] = sorted(frei)
        if befristet:
            regel["befristet"] = dict(sorted(befristet.items()))
        regeln[schluessel] = regel
    return list(regeln.values())


def _kapitel(nummer: str) -> tuple:
    return tuple(int(t) if t.isdigit() else 0 for t in nummer.split("."))


def texte_und_gruppen(namen: dict[str, dict], listen: list[dict]) -> dict:
    """{"gruppen": [[Kapitel, Titel], …], "texte": {Code: [Klartext, Gruppe]}}, Gruppen je Codeliste nach Kapitel."""
    rang = {l["name"]: i for i, l in enumerate(listen)}
    schluessel = lambda b: (rang.get(b["liste"], len(rang)), _kapitel(b["kapitel"]), b["kapitel"], b["titel"])
    gruppen = sorted({schluessel(b) for b in namen.values()})
    return {"gruppen": [[g[2], g[3]] for g in gruppen],
            "texte": {c: [b["text"], gruppen.index(schluessel(b))] for c, b in sorted(namen.items())}}


def baue_stand(fv: str, bisher: dict | None = None) -> dict | None:
    """Regeln eines Formatstands aus den Zwischendaten; None ohne Angaben zu erlaubten Codes.
    Klartexte ohne `codebezeichnungen` in den Zwischendaten aus dem bisherigen Stand."""
    namen: dict[str, dict] = {}
    listen: list[dict] = []
    nummern: dict[str, int] = {}
    mengen: dict[tuple, int] = {}
    pruefis: dict[str, list] = {}
    for datei in pruefi_dateien(fv):
        daten = json.loads(datei.read_text(encoding="utf-8"))
        if not daten.get("erlaubte_codes"):
            continue
        quellen = {q["datei"]: q for q in daten["quellen"]["codelisten"]}

        def liste_nr(name: str) -> int:
            if name not in nummern:
                q = quellen[name]
                nummern[name] = len(listen)
                listen.append({"name": q["titel"], "version": q["version"], "stand": q["stand"]})
            return nummern[name]

        regeln = regeln_der_pruefi(daten, liste_nr)
        for r in regeln:
            r["menge"] = mengen.setdefault(tuple(r["menge"]), len(mengen))
        if regeln:
            pruefis[datei.stem] = regeln
        for c, b in (daten.get("codebezeichnungen") or {}).items():
            namen.setdefault(bereinigt(c), {**b, "liste": quellen[b["codeliste"]]["titel"]})
    if not pruefis:
        return None
    benutzt = {c for m in mengen for c in m}
    if namen:
        texte = texte_und_gruppen({c: b for c, b in namen.items() if c in benutzt}, listen)
    else:
        texte = {k: v for k, v in (bisher or {}).items() if k in ("gruppen", "texte")}
    return {"listen": listen, "mengen": [list(m) for m in mengen], "pruefis": pruefis} | texte


def main() -> int:
    ergebnis = lies_daten(ZIEL, leer={}, name=VARIABLE)
    for stand, fv in STAENDE.items():
        neu = baue_stand(fv, ergebnis.get(stand))
        if neu is None:
            print(f"{stand}: keine Angaben zu erlaubten Codes in ahbdaten/{fv} — unverändert")
            continue
        ergebnis[stand] = neu
        alle = [r for liste in neu["pruefis"].values() for r in liste]
        print(f"{stand}: {len(neu['pruefis'])} Prüf-IDs, {len(alle)} Regeln ({sum(r['hart'] for r in alle)} verbindlich), "
              f"{len(neu['mengen'])} Codemengen, {len(neu['listen'])} Codelisten")
        codes = {c for m in neu["mengen"] for c in m}
        ohne = sorted(codes - set(neu.get("texte", {})))
        print(f"  Klartext zu {len(codes) - len(ohne)} von {len(codes)} Codes" + (f", ohne: {', '.join(ohne[:8])}" if ohne else ""))
    if not ergebnis:
        return 0
    geaendert = schreibe(ZIEL, VARIABLE, dict(sorted(ergebnis.items())), KOPF, NACHSATZ, tiefe=3)
    print(f"-> {ZIEL.relative_to(REPO)}{'' if geaendert else ' (unverändert)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
