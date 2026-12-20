"""Bedingungs-Delta: Neuextraktion der Korrekturfassung gegen die Live-Daten.

Warum so und nicht Fassung gegen Fassung: Die beiden AHB-Fassungen liegen in
UNTERSCHIEDLICHEN Tabellenlayouts vor. Die Korrekturfassung vom 19.11.2026
nutzt die verschachtelten Tabellen (nested_ahb_reader liefert 189 Pruef-IDs),
die Ursprungsfassung vom 01.04.2026 nicht (0 Pruef-IDs, sie braucht
tabs_ahb_reader). Ein Vergleich beider Fassungen mit EINEM Leser ist damit
unmoeglich, und zwei verschiedene Leser gegeneinanderzustellen hiesse,
Leserunterschiede als Dokumentaenderungen zu lesen.

Die Live-Daten (_bedingungen.js) sind die bessere Vergleichsseite: Sie stammen
aus der Fassung, auf der die Datenbasis tatsaechlich steht, und genau sie soll
nachgezogen werden.

Aufruf: python3 bedingungs_delta_live.py <korrekturfassung.docx> <_bedingungen.js> [ziel.json]
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[0]))
from nested_ahb_reader import read_document          # noqa: E402  (Projektleser)


def aus_dokument(pfad: str) -> dict[str, str]:
    """Bedingungstexte aus der Bedingungsspalte aller Pruef-ID-Tabellen.

    Je Nummer gewinnt die laengste Fundstelle: Die Bedingungsspalte wiederholt
    sich ueber die Anwendungsfaelle, einzelne Fundstellen sind durch
    Zellumbrueche verkuerzt. Dasselbe Konsensprinzip nutzt
    scripts/extract_bedingungen.py.
    """
    daten = read_document(pfad)
    best: dict[str, str] = {}
    for eintrag in daten.values():
        for zeile in eintrag["lines"]:
            zelle = " ".join(str(zeile.get("conditions") or "").split())
            if "[" not in zelle:
                continue
            marken = list(re.finditer(r"\[(\d{1,4})\]", zelle))
            for i, m in enumerate(marken):
                nr = m.group(1)
                ende = marken[i + 1].start() if i + 1 < len(marken) else len(zelle)
                text = zelle[m.end():ende].strip()
                if len(text) < 4:
                    continue
                if nr not in best or len(text) > len(best[nr]):
                    best[nr] = text
    return best


def aus_js(pfad: str) -> dict[str, str]:
    """Bedingungstexte aus _bedingungen.js (nur das Textfeld je Nummer)."""
    s = Path(pfad).read_text(encoding="utf-8")
    raus: dict[str, str] = {}
    # Die Texte stehen als  "215": "Wenn …",  — die 20 Eintraege der Form
    # "nnn": { … } sind das Pruiflogik-Overlay und tragen keinen Text.
    # Beide Formen werden eingesammelt; ein Overlay-Treffer darf den Textzweig
    # NICHT abschalten (das war der Fehler der ersten Fassung: ein einziger
    # Overlay-Treffer liess alle 614 Texte unter den Tisch fallen).
    for m in re.finditer(r'"(\d{1,4})"\s*:\s*("(?:[^"\\]|\\.)*")', s):
        raus[m.group(1)] = " ".join(json.loads(m.group(2)).split())
    return raus


def kern(t: str) -> str:
    """Vergleichsform: ohne Leerraum. Die DOCX enthaelt Worttrennungs-Artefakte
    ("Uebermittlungsfolgenumme r"), die sonst als Aenderung durchgingen."""
    return re.sub(r"\s+", "", t)


def main() -> int:
    dokument, js = sys.argv[1], sys.argv[2]
    neu, live = aus_dokument(dokument), aus_js(js)
    print(f"Korrekturfassung 19.11.2026 : {len(neu)} Bedingungen")
    print(f"Datenbasis _bedingungen.js  : {len(live)} Bedingungen")
    if len(neu) < 300:
        print("\n!! Unplausibel wenige — Extraktion pruefen, Ergebnis NICHT verwenden.")
        return 2

    nur_live = sorted(set(live) - set(neu), key=int)
    nur_neu = sorted(set(neu) - set(live), key=int)
    geaendert = [n for n in sorted(set(live) & set(neu), key=int)
                 if kern(live[n]) != kern(neu[n])]

    print(f"\nnur in der Datenbasis ({len(nur_live)}): {nur_live or '—'}")
    print(f"nur im Dokument ({len(nur_neu)}): {nur_neu or '—'}")
    print(f"\ninhaltlich abweichend: {len(geaendert)}")
    for n in geaendert:
        print(f"\n[{n}]\n   Datenbasis: {live[n][:280]}\n   Dokument  : {neu[n][:280]}")

    if len(sys.argv) > 3:
        Path(sys.argv[3]).write_text(json.dumps(
            {"dokument": neu, "live": live, "geaendert": geaendert,
             "nurLive": nur_live, "nurDokument": nur_neu},
            ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"\n-> {sys.argv[3]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
