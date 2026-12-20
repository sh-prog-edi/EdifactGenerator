#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
jsdaten.py — EINE Stelle zum Lesen und Schreiben der erzeugten Daten-Dateien
(`_form-meta.js`, `prozessketten.js`, `mig-formate.js`, `validator-registry.js` …).

Schreiben:
  * Je Schlüssel der obersten Ebene eine Zeile. Ein Pull Request zeigt so, welche
    Prüf-ID / welcher Eintrag sich geändert hat, statt „1 Zeile geändert" bei 3 MB.
  * Immer „js-sicher": U+2028/U+2029 und „</" maskiert — die Dateien werden per
    <script> geladen; ein „</script>" in einem AHB-Text darf das Tag nicht schließen.
  * Ohne Zeitstempel o. Ä.: Ein zweiter Lauf mit denselben Eingaben ändert nichts.

Lesen:
  * `lies(pfad)` für Dateien der Form `var name = {…};` (auch mehrzeilig),
  * `lies_modul(pfad)` über Node für Dateien mit mehreren Blöcken (z. B.
    `_bedingungen.js` mit Aktualisierungs- und Paketblock).
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

RE_VAR = re.compile(r"^(?:var|const|let) (\w+) = (\{.*?\n?\}|\[.*?\n?\]);$", re.M | re.S)


def js_sicher(text: str) -> str:
    return text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")


def kompakt(wert) -> str:
    return json.dumps(wert, ensure_ascii=False, separators=(",", ":"))


def _zeilen(daten, tiefe: int) -> str:
    if tiefe > 0 and isinstance(daten, dict) and daten:
        teile = [f"{json.dumps(str(k), ensure_ascii=False)}:{_zeilen(v, tiefe - 1)}" for k, v in daten.items()]
        return "{\n" + ",\n".join(teile) + "\n}"
    if tiefe > 0 and isinstance(daten, list) and daten:
        return "[\n" + ",\n".join(_zeilen(v, tiefe - 1) for v in daten) + "\n]"
    return kompakt(daten)


def rumpf(daten, tiefe: int = 1) -> str:
    """JSON-Text mit einem Eintrag je Zeile bis zur Ebene `tiefe` (1: je Prüf-ID,
    2: je Formatstand und darin je Prüf-ID …), darunter kompakt."""
    return js_sicher(_zeilen(daten, tiefe))


def block(name: str, daten, schluesselwort: str = "var", tiefe: int = 1) -> str:
    return f"{schluesselwort} {name} = {rumpf(daten, tiefe)};"


def schreibe(pfad: Path, name: str, daten, kopf: str = "", nachsatz: str = "",
             schluesselwort: str = "var", tiefe: int = 1) -> bool:
    """Schreibt `kopf + var name = …; + nachsatz`. Gibt zurück, ob sich die Datei ändert."""
    inhalt = ((kopf.rstrip("\n") + "\n" if kopf else "")
              + block(name, daten, schluesselwort, tiefe) + "\n" + nachsatz)
    pfad = Path(pfad)
    if pfad.exists() and pfad.read_text(encoding="utf-8") == inhalt:
        return False
    pfad.parent.mkdir(parents=True, exist_ok=True)
    pfad.write_text(inhalt, encoding="utf-8", newline="\n")
    return True


def _treffer(text: str, name: str | None = None):
    for m in RE_VAR.finditer(text):
        if name is None or m.group(1) == name:
            try:
                return m, json.loads(m.group(2))
            except json.JSONDecodeError:
                continue
    return None, None


def lies(pfad: Path, name: str | None = None) -> tuple[str, dict, str]:
    """(Name, Daten, Dateitext) des (benannten) Blocks `var name = {…};`.
    Bricht ab, wenn die Datei keinen solchen Block enthält."""
    text = Path(pfad).read_text(encoding="utf-8")
    m, daten = _treffer(text, name)
    if m is None:
        raise SystemExit(f"{pfad}: kein Block 'var {name or '…'} = {{…}};'")
    return m.group(1), daten, text


def lies_daten(pfad: Path, leer=None, name: str | None = None):
    """Nur die Daten; `leer` (Standard {}), wenn die Datei fehlt oder keinen Block hat."""
    pfad = Path(pfad)
    if not pfad.exists():
        return {} if leer is None else leer
    _, daten = _treffer(pfad.read_text(encoding="utf-8"), name)
    return daten if daten is not None else ({} if leer is None else leer)


def ersetze(text: str, name: str, daten, tiefe: int = 1) -> str:
    """Ersetzt den Block `var name = …;` im Dateitext (übrige Zeilen bleiben)."""
    m, _ = _treffer(text, name)
    if m is None:
        raise ValueError(f"kein Block 'var {name} = …;'")
    return text[:m.start()] + block(name, daten, text[m.start():].split(" ", 1)[0], tiefe) + text[m.end():]


def schreibe_zurueck(pfad: Path, text: str, name: str, daten, tiefe: int = 1) -> bool:
    """Ersetzt den Block in der Datei; gibt zurück, ob sich etwas geändert hat."""
    neu = ersetze(text, name, daten, tiefe)
    if neu == text:
        return False
    Path(pfad).write_text(neu, encoding="utf-8", newline="\n")
    return True


def lies_modul(pfad: Path, ausdruck: str = "m", fenster: bool = True):
    """Lädt eine Daten-Datei in Node und gibt `ausdruck` als Python-Objekt zurück.
    `m` ist module.exports, `w` das window-Objekt (für Blöcke, die window.X setzen)."""
    skript = (
        ("global.window = {}; " if fenster else "")
        + f"const m = require({json.dumps(str(Path(pfad).resolve()))}); "
        + "const w = global.window || {}; "
        + f"process.stdout.write(JSON.stringify({ausdruck}) || 'null');"
    )
    ergebnis = subprocess.run(["node", "-e", skript], capture_output=True, text=True, encoding="utf-8")
    if ergebnis.returncode != 0:
        raise SystemExit(f"{pfad}: nicht ladbar ({ergebnis.stderr.strip()[:200]})")
    return json.loads(ergebnis.stdout or "null")


if __name__ == "__main__":
    # Selbsttest ohne BDEW-Dokumente: python3 werkzeuge/jsdaten.py
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "x.js"
        d = {"13002": {"a": "</script>", "z": "\u2028"}, "13003": [1, 2]}
        assert schreibe(p, "formMeta", d, kopf="// Kopf", nachsatz="if (typeof module!=='undefined') module.exports = formMeta;\n")
        assert not schreibe(p, "formMeta", d, kopf="// Kopf", nachsatz="if (typeof module!=='undefined') module.exports = formMeta;\n")
        text = p.read_text(encoding="utf-8")
        assert "<\\/script>" in text and "\\u2028" in text and text.count("\n") == 6, text
        name, gelesen, _ = lies(p)
        assert name == "formMeta" and gelesen == d
        assert lies_modul(p) == d
        gelesen["13004"] = {}
        assert schreibe_zurueck(p, text, "formMeta", gelesen) and lies_daten(p)["13004"] == {}
    print("jsdaten: Selbsttest OK")
