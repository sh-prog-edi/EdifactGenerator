#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
entferne_prozessschritt.py — eine Folgenachricht aus prozessketten.js nehmen.

Nachbearbeitungsskript für den Fall, dass die Anwendungsübersicht einen
Prozessschritt streicht. `_engine/daten/prozessketten.js` wird von
`baue_prozessketten.py` aus der Anwendungsübersicht erzeugt; ein Neulauf braucht
aber die vollständige `ahbdaten/`-Extraktion aller Nachrichtentypen. Dieses
Skript nimmt den einzelnen Eintrag heraus — und der nächste vollständige
Pipeline-Lauf erzeugt dasselbe Ergebnis aus der neuen Anwendungsübersicht, weil
die Zeile dort nicht mehr steht.

### Anlass

Änd-ID 27777 (Anwendungsübersicht 4.0, Fehlerkorrektur 19.11.2026, Tabelle 1
Lfd. Nr. 39490): Die Zeile „Gasbeschaffenheit, Prüf-ID 13007, MSBN an MSBA"
entfällt — „Die Gasbeschaffenheit zwischen zwei MSBs wird nicht ausgetauscht."
In `prozessketten.js` stand sie als Folgenachricht und wurde dem Anwender
angeboten (Protokoll Abschnitt 86).

### Warum hier ausnahmsweise entfernt wird

Bei Code-Wertemengen gilt die Regel „nur hinzufügen" (siehe `ergaenze_codes.py`):
Ein überzähliger Code wird nur angeboten. Bei einem Prozessschritt ist es
umgekehrt — ein angebotener Schritt, den der Prozess nicht kennt, führt zu einer
Nachricht, die der Empfänger zurückweist. Hier ist das Stehenlassen das Risiko.

Entfernt wird nur, was der Aufruf ausdrücklich benennt (Prüf-ID, Sequenz,
Richtung), und nur wenn genau ein Eintrag passt. Trifft keiner oder mehr als
einer, bricht das Skript ab, statt zu raten.

Aufruf:
    python3 werkzeuge/entferne_prozessschritt.py <prozessketten.js> \\
            --pruefid 13007 --sequenz Gerätewechsel --von MSBN --an MSBA [--trocken]
    python3 werkzeuge/entferne_prozessschritt.py --selbsttest
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


def lade(pfad: Path, variable: str | None = None) -> tuple[str, dict, str]:
    """Einen `var X = {…};`-Block lesen.

    Die Datei kann MEHRERE solche Bloecke fuehren (prozessketten.js hat
    `prozessRollen` und `prozessketten`). Zeilenweise suchen, nicht ueber
    Zeilengrenzen — ein DOTALL-Muster fasst sonst alle Bloecke zu einem
    zusammen und das JSON laesst sich nicht lesen. Ohne `variable` gewinnt der
    groesste Block.
    """
    text = pfad.read_text(encoding="utf-8")
    treffer = list(re.finditer(r"^var (\w+) = (\{.*\});$", text, re.M))
    if not treffer:
        raise SystemExit(f"{pfad}: unerwarteter Aufbau")
    if variable:
        treffer = [m for m in treffer if m.group(1) == variable]
        if not treffer:
            raise SystemExit(f"{pfad}: kein Block namens {variable}")
    m = max(treffer, key=lambda x: len(x.group(2)))
    return m.group(1), json.loads(m.group(2)), text


def schreibe(pfad: Path, text: str, name: str, daten: dict) -> None:
    rumpf = json.dumps(daten, ensure_ascii=False, separators=(",", ":"))
    # Ersatz als Funktion, sonst deutete re.sub Maskierungen im JSON als
    # Rueckverweise (dieselbe Falle wie in teile_sts_positionen.py).
    neu = re.sub(rf"^var {re.escape(name)} = \{{.*\}};$",
                 lambda _: f"var {name} = {rumpf};", text, count=1, flags=re.M)
    pfad.write_text(neu, encoding="utf-8")


def passt(eintrag: dict, pruefid: str, sequenz: str, von: str, an: str) -> bool:
    if not isinstance(eintrag, dict):
        return False
    return (str(eintrag.get("seq", "")).strip() == sequenz
            and str(eintrag.get("quelleVon", "")).strip() == von
            and str(eintrag.get("quelleAn", "")).strip() == an)


def finde(daten, pruefid: str, sequenz: str, von: str, an: str,
          pfad: tuple = ()) -> list[tuple]:
    """Alle Stellen, an denen der Eintrag unter `pruefid` passt."""
    treffer = []
    if isinstance(daten, dict):
        for k, v in daten.items():
            if k == pruefid and passt(v, pruefid, sequenz, von, an):
                treffer.append(pfad + (k,))
            else:
                treffer += finde(v, pruefid, sequenz, von, an, pfad + (k,))
    elif isinstance(daten, list):
        for i, v in enumerate(daten):
            treffer += finde(v, pruefid, sequenz, von, an, pfad + (i,))
    return treffer


def entferne(daten, stelle: tuple) -> None:
    ziel = daten
    for teil in stelle[:-1]:
        ziel = ziel[teil]
    del ziel[stelle[-1]]


def selbsttest() -> int:
    fehler = 0

    def pruefe(b: bool, t: str) -> None:
        nonlocal fehler
        print(("  OK  " if b else " FAIL ") + t)
        if not b:
            fehler += 1

    daten = {
        "A": {"13007": {"seq": "Turnusmäßige", "quelleVon": "MSB", "quelleAn": "NB"}},
        "B": {"13007": {"seq": "Gerätewechsel", "quelleVon": "MSBN", "quelleAn": "MSBA"},
              "13008": {"seq": "Gerätewechsel", "quelleVon": "MSBN", "quelleAn": "MSBA"}},
    }
    t = finde(daten, "13007", "Gerätewechsel", "MSBN", "MSBA")
    pruefe(t == [("B", "13007")], f"genau die eine Stelle gefunden (ist {t})")
    entferne(daten, t[0])
    pruefe("13007" not in daten["B"], "Eintrag entfernt")
    pruefe("13007" in daten["A"], "die andere Richtung bleibt unberuehrt")
    pruefe("13008" in daten["B"], "Nachbareintrag bleibt unberuehrt")
    pruefe(finde(daten, "13007", "Gerätewechsel", "MSBN", "MSBA") == [],
           "zweiter Lauf findet nichts mehr (idempotent)")

    roh = ('var andere = {"x":1};\n'
           'var p = {"B":{"13007":{"seq":"X"}}};\n')
    name, d, text = "p", json.loads('{"B":{"13007":{"seq":"X"}}}'), roh
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp) / "p.js"
        f.write_text(roh, encoding="utf-8")
        n2, d2, t2 = lade(f, "p")
        pruefe(n2 == "p", "bei mehreren var-Bloecken den benannten gewaehlt")
        pruefe(n2 == "p" and "B" in d2, "Datei gelesen")
        del d2["B"]["13007"]
        schreibe(f, t2, n2, d2)
        pruefe('"13007"' not in f.read_text(encoding="utf-8"), "Datei geschrieben")

    print(f"\n{'SELBSTTEST OK' if fehler == 0 else str(fehler) + ' FEHLER'}")
    return 1 if fehler else 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.split("###")[0].strip())
    p.add_argument("datei", nargs="?", type=Path)
    p.add_argument("--pruefid")
    p.add_argument("--sequenz")
    p.add_argument("--von")
    p.add_argument("--an")
    p.add_argument("--variable", help="Name des var-Blocks, falls mehrere")
    p.add_argument("--trocken", action="store_true")
    p.add_argument("--selbsttest", action="store_true")
    a = p.parse_args()
    if a.selbsttest:
        return selbsttest()
    if not (a.datei and a.pruefid and a.sequenz and a.von and a.an):
        p.error("Datei, --pruefid, --sequenz, --von und --an angeben")

    name, daten, text = lade(a.datei, a.variable)
    treffer = finde(daten, a.pruefid, a.sequenz, a.von, a.an)
    print(f"{a.datei.name}: {len(treffer)} passende Stelle(n) für "
          f"Prüf-ID {a.pruefid}, Sequenz „{a.sequenz}“, {a.von} an {a.an}")
    for t in treffer:
        print("   ", " / ".join(str(x) for x in t))
    if len(treffer) != 1:
        print("ABBRUCH: es muss genau eine Stelle passen — sonst wird geraten.")
        return 2
    if a.trocken:
        print("(Trockenlauf — nichts geschrieben)")
        return 0
    entferne(daten, treffer[0])
    schreibe(a.datei, text, name, daten)
    print(f"-> {a.datei} geschrieben")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
