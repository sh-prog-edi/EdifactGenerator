# Erzeugt _engine/daten/antwort-mappings-generiert.js aus der EDI@Energy
# "Anwendungsübersicht der Prüfidentifikatoren" (Tabelle 1, Zwischendaten aus dem PDF).
#
# Logik: Jede Zeile, deren Spalte "Reaktion auf Prüfidentifikator" eine konkrete
# Prüf-ID nennt, ist eine Antwortnachricht. Die Referenz-Vorbelegung ergibt sich
# aus dem ZG-Tupel (Spalte "Zuordnung zu einem Geschäftsvorfall", Definition im
# Tabelle "Tupel-Übersicht"):
#   ZG-T1  SG6 RFF+TN   <- Vorgangsnummer (IDE DE7402) je Vorgang (UTILMD->UTILMD)
#   ZG-T2  SG6 RFF+AAV  <- Dokumentennummer der Anfrage (BGM DE1004, ORDERS->UTILMD)
#   ZG-T14 SG1 RFF+ON   <- Auftragsnummer der ORDERS (BGM DE1004, ORDERS->ORDRSP)
#   ZG-T42 SG1 RFF+AGI  <- Beantragungsnummer (BGM DE1004, ORDERS->MSCONS)
#   ZG-T43 SG15 RFF+ACW <- Vorgangsnummer (IDE DE7402, UTILMD->IFTSTA)
#   ZG-T45 SG15 RFF+ACW <- BGM DE1004 + RFF+ADY <- CNI DE1490 (IFTSTA->IFTSTA)
# Bereits kuratierte Paare (antwort-mappings.js) werden übersprungen.
import json
import re
from collections import OrderedDict
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "werkzeuge"))
from spiegel import STAENDE  # noqa: E402
from zwischendaten import anwendungsuebersicht  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ZIEL = ROOT / "_engine/daten/antwort-mappings-generiert.js"

# ZG-Tupel -> Vorbelegungs-Rezept (Feldadressierung wie in antwort-mappings.js)
TUPEL = {
    "ZG-T1": {
        "positionen": {"quelleSeg": "IDE", "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "TN", "de": "1154",
             "quelle": {"de": "7402"}},
        ]},
    },
    "ZG-T2": {
        "positionen": {"einzeln": True, "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "AAV", "de": "1154",
             "quelle": {"seg": "BGM", "de": "1004"}},
        ]},
    },
    "ZG-T14": {
        "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "ON", "de": "1154",
             "bereich": "kopf", "quelle": {"seg": "BGM", "de": "1004"}},
        ],
    },
    "ZG-T42": {
        "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "AGI", "de": "1154",
             "bereich": "kopf", "quelle": {"seg": "BGM", "de": "1004"}},
        ],
    },
    "ZG-T43": {
        # IFTSTA 21047, Hinweis [535]: „Aus UTILMD IDE DE7402“
        "positionen": {"quelleSeg": "IDE", "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "ACW", "de": "1154",
             "quelle": {"de": "7402"}},
        ]},
    },
    "ZG-T45": {
        "positionen": {"einzeln": True, "felder": [
            {"seg": "RFF", "qualDe": "1153", "qual": "ACW", "de": "1154",
             "quelle": {"seg": "BGM", "de": "1004"}},
            {"seg": "RFF", "qualDe": "1153", "qual": "ADY", "de": "1154",
             "quelle": {"seg": "CNI", "de": "1490"}},
        ]},
    },
}

# AHB-Spalte -> Format im validator-registry
AHB_FORMAT = {
    "UTILMD AHB Strom": "UTILMD", "UTILMD AHB Gas": "UTILMD",
    "ORDRSP AHB": "ORDRSP", "IFTSTA AHB": "IFTSTA", "MSCONS AHB": "MSCONS",
    "ORDERS AHB": "ORDERS", "REMADV AHB": "REMADV", "INVOIC AHB": "INVOIC",
    "UTILTS AHB": "UTILTS", "PARTIN AHB": "PARTIN", "INSRPT AHB": "INSRPT",
    "COMDIS AHB": "COMDIS", "PRICAT AHB": "PRICAT", "QUOTES AHB": "QUOTES",
    "REQOTE AHB": "REQOTE", "ORDCHG AHB": "ORDCHG",
}


def lade_registry():
    """pruefi -> format aus validator-registry.js (beide Stände identisch genug)."""
    txt = (ROOT / "_engine/daten/validator-registry.js").read_text(encoding="utf-8")
    m = re.search(r"=\s*(\[.*\]);", txt, re.S)
    reg = json.loads(m.group(1))
    pruefi_format = {}
    format_pruefis = {}
    for e in reg:
        format_pruefis.setdefault((e["format"], e["stand"]), set()).update(e["pruefis"])
        for p in e["pruefis"]:
            pruefi_format[p] = e["format"]
    return pruefi_format, format_pruefis


def kuratierte_paare():
    """(zielFormat, zielPruefi)-Paare aus antwort-mappings.js (Dublettenschutz)."""
    txt = (ROOT / "_engine/daten/antwort-mappings.js").read_text(encoding="utf-8")
    paare = set()
    for m in re.finditer(r'"zielFormat":?\s*"?(\w+)"?', txt.replace("zielFormat:", '"zielFormat":')):
        pass  # Struktur ist JS, kein JSON - unten robust über Regex je Block
    # pruefiFest
    for fmt, pf in re.findall(r'zielFormat:\s*"(\w+)",\s*pruefiFest:\s*"(\d+)"', txt):
        paare.add((fmt, pf))
    # pruefiMap-Werte
    for fmt, mp in re.findall(r'zielFormat:\s*"(\w+)",[^{]*pruefiMap:\s*\{([^}]*)\}', txt, re.S):
        for ziel in re.findall(r':\s*"(\d{5})"', mp):
            paare.add((fmt, ziel))
    return paare


def sparten(zeile):
    """Sparten einer Zeile: {"Strom", "Gas"}"""
    return {s.capitalize() for s in ("strom", "gas") if zeile.get(f"sparte_{s}")}


ANTWORT_RE = re.compile(r"^(Antwort|Bestätigung|Ablehnung|Zustimmung|Abweisung|Rückmeldung)", re.I)


class _Paarleser:
    """Gemeinsamer Zustand für die expliziten und die heuristischen Antwortpaare."""

    def __init__(self, stand, pruefi_format, format_pruefis, protokoll):
        self.stand, self.pruefi_format = stand, pruefi_format
        self.format_pruefis, self.protokoll = format_pruefis, protokoll

    def ziel_ok(self, ahb, antwort, zg, quellen_txt):
        ziel_fmt = AHB_FORMAT.get(ahb)
        if ziel_fmt is None:
            self.protokoll.append(f"{self.stand}: AHB '{ahb}' unbekannt ({antwort})")
            return None
        if antwort not in self.format_pruefis.get((ziel_fmt, self.stand), set()):
            self.protokoll.append(f"{self.stand}: Ziel-Prüf-ID {antwort} ({ziel_fmt}) nicht im Generator")
            return None
        if zg not in TUPEL:
            self.protokoll.append(f"{self.stand}: Tupel '{zg}' ohne Übersetzung ({quellen_txt} -> {antwort})")
            return None
        return ziel_fmt

    def quellformat(self, q, antwort, zusatz=""):
        q_fmt = self.pruefi_format.get(q)
        if q_fmt is None:
            self.protokoll.append(f"{self.stand}: Quell-Prüf-ID {q} nicht im Generator ({antwort}{zusatz})")
        return q_fmt

    def explizit(self, rows, paare, explizite_ziele):
        """Explizite Paare (Spalte 'Reaktion auf Prüfidentifikator')."""
        for r in rows:
            antwort = r["pruefi"]                   # Prüfidentifikator (der Antwortzeile)
            quellen = re.findall(r"\b\d{5}\b", r["reaktion_auf"])
            if not quellen or not re.fullmatch(r"\d{5}", antwort):
                continue
            zg = r["zuordnung_geschaeftsvorfall"]
            ziel_fmt = self.ziel_ok(r["ahb"], antwort, zg, ", ".join(quellen))
            if ziel_fmt is None:
                continue
            explizite_ziele.add(antwort)
            for q in quellen:
                q_fmt = self.quellformat(q, antwort)
                if q_fmt is not None:
                    paare.append((q_fmt, ziel_fmt, q, antwort, zg, r["beschreibung"], self.stand, "explizit"))

    def heuristisch(self, grp, paare):
        """Antwortzeile in Schritt n antwortet auf die Zeile in Schritt n-1 mit
        gespiegelter Kommunikationsrichtung."""
        for r in grp:
            antwort, beschr, aktion, zg, schritt = (r["pruefi"], r["beschreibung"], r["aktion"],
                                                    r["zuordnung_geschaeftsvorfall"], r["prozessschritt"])
            if not re.fullmatch(r"\d{5}", antwort) or not schritt.isdigit() or zg not in TUPEL:
                continue
            if not (aktion.startswith("Antwort") or ANTWORT_RE.match(beschr)):
                continue
            ziel_fmt = self.ziel_ok(r["ahb"], antwort, zg, "Schrittfolge")
            if ziel_fmt is None:
                continue
            von, an = r["von"], r["an"]
            for r2 in grp:
                q, s2 = r2["pruefi"], r2["prozessschritt"]
                if not re.fullmatch(r"\d{5}", q) or not s2.isdigit() or int(s2) != int(schritt) - 1:
                    continue
                if r2["von"] != an or r2["an"] != von:
                    continue  # Kommunikationsrichtung muss gespiegelt sein
                q_fmt = self.quellformat(q, antwort, ", Heuristik")
                if q_fmt is not None:
                    paare.append((q_fmt, ziel_fmt, q, antwort, zg, beschr, self.stand, "heuristik"))


def lies_paare(rows, stand, pruefi_format, format_pruefis, protokoll):
    """Antwortpaare aus einer Anwendungsübersicht.

    Ergebnis: (quelleFmt, zielFmt, quelle, ziel, zg, label, stand, beleg) mit
    beleg 'explizit' (Spalte 'Reaktion auf Prüfidentifikator' nennt die Quelle)
    oder 'heuristik' (aus der Prozessschritt-Abfolge des Sequenzdiagramms
    abgeleitet: Antwortzeile in Schritt n antwortet auf die Zeile in Schritt n-1
    mit vertauschter Kommunikationsrichtung; nur in Gruppen ohne explizite
    Zuordnung).
    """
    paare = []
    explizite_ziele = set()
    leser = _Paarleser(stand, pruefi_format, format_pruefis, protokoll)
    leser.explizit(rows, paare, explizite_ziele)

    # Heuristische Paare aus der Schrittabfolge (nur wo nichts Explizites existiert)
    gruppen = OrderedDict()
    for r in rows:
        pb, seq = r["prozessbeschreibung"], r["sequenzdiagramm"]
        if pb and seq:
            gruppen.setdefault((pb, seq), []).append(r)
    for grp in gruppen.values():
        if any(r["pruefi"] in explizite_ziele for r in grp):
            continue  # Gruppe hat explizite Zuordnungen - Heuristik überspringen
        leser.heuristisch(grp, paare)
    return paare

def main():
    pruefi_format, format_pruefis = lade_registry()
    kuratiert = kuratierte_paare()
    protokoll = []
    alle = []
    je_pid = {}      # Prüf-ID -> Sparten, in denen die Anwendungsübersicht sie führt
    quellen = {stand: anwendungsuebersicht(fv) for stand, fv in STAENDE.items()}
    if fehlt := [stand for stand, u in quellen.items() if u is None]:
        # Die Datei fasst alle Formatstände zusammen: ohne einen davon bliebe sie unvollständig
        print(f"Keine Anwendungsübersicht in den Zwischendaten für {', '.join(fehlt)} — {ZIEL.name} bleibt unverändert.")
        return
    for stand, uebersicht in quellen.items():
        alle += lies_paare(uebersicht["prozessschritte"], stand, pruefi_format, format_pruefis, protokoll)
        for r in uebersicht["prozessschritte"]:
            je_pid.setdefault(r["pruefi"], set()).update(sparten(r))

    # Explizite Paare gewinnen: Heuristik-Paare mit gleichem Ziel entfernen
    explizit = {(z_fmt, a) for _, z_fmt, _, a, *_, beleg in alle if beleg == "explizit"}
    alle = [p for p in alle if p[-1] == "explizit" or (p[1], p[3]) not in explizit]

    # Gruppieren: (quelleFmt, zielFmt, zielPruefi, zg) -> {quellen:set, label, staende:set}
    gruppen = OrderedDict()
    for q_fmt, z_fmt, q, a, zg, beschr, stand, beleg in alle:
        if (z_fmt, a) in kuratiert:
            protokoll.append(f"übersprungen (kuratiert): {q} -> {a} ({z_fmt})")
            continue
        k = (q_fmt, z_fmt, a, zg)
        g = gruppen.setdefault(k, {"quellen": OrderedDict(), "label": beschr,
                                   "staende": set(), "beleg": beleg})
        g["quellen"][q] = None
        g["staende"].add(stand)
        if beleg == "explizit":
            g["beleg"] = "explizit"
        if beschr and len(beschr) > len(g["label"]):
            g["label"] = beschr

    # Nach Quellformat bündeln
    nach_quelle = OrderedDict()
    for (q_fmt, z_fmt, a, zg), g in sorted(gruppen.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2])):
        ziel = {
            "label": f"{g['label']} ({z_fmt} {a}) erzeugen",
            "zielFormat": z_fmt,
            "pruefiMap": {q: a for q in g["quellen"]},
            "tauscheRichtung": True,
            "staende": sorted(g["staende"]),
            "tupel": zg,
            "beleg": g["beleg"],
        }
        # Die Anfrage gibt es in beiden Sparten, diese Antwort nur in einer (17102 -> 13008: Gas)
        if len(je_pid[a]) == 1 and (nur := {q: min(je_pid[a]) for q in g["quellen"] if len(je_pid[q]) > 1}):
            ziel["sparten"] = nur
        if g["beleg"] == "heuristik":
            ziel["hinweis"] = "Zuordnung aus Prozessschritt-Abfolge abgeleitet."
        rezept = TUPEL[zg]
        if "felder" in rezept:
            ziel["felder"] = rezept["felder"]
        if "positionen" in rezept:
            ziel["positionen"] = rezept["positionen"]
        nach_quelle.setdefault(q_fmt, []).append(ziel)

    daten = [{"quelleFormat": q, "ziele": z} for q, z in nach_quelle.items()]

    kopf = (
        "// antwort-mappings-generiert.js - AUTOMATISCH ERZEUGT (scripts/baue_antwort_mappings.py).\n"
        "// Quelle: EDI@Energy 'Anwendungsübersicht der Prüfidentifikatoren', Tabelle\n"
        "// 'Prüfidentifikator zu Prozessschritt' (Spalte 'Reaktion auf Prüfidentifikator') und\n"
        "// 'Tupel-Übersicht' (Referenz-Segmente). Stände:\n"
    )
    for stand, uebersicht in quellen.items():
        kopf += (f"//   {stand}: Anwendungsübersicht der Prüfidentifikatoren {uebersicht['dokument']['version']} "
                 f"(Formatstand {stand})\n")
    kopf += (
        "// Feldadressierung wie antwort-mappings.js; zusätzlich staende (nur dort\n"
        "// anbieten) und tupel (Beleg: ZG-Tupel der Anwendungsübersicht).\n"
    )
    js = kopf + "var antwortMappingsGeneriert = " + json.dumps(daten, ensure_ascii=False, indent=2) + ";\n"
    js += "if (typeof module !== 'undefined') module.exports = antwortMappingsGeneriert;\n"
    ZIEL.write_text(js, encoding="utf-8", newline="\n")

    n_ziele = sum(len(d["ziele"]) for d in daten)
    n_paare = sum(len(z["pruefiMap"]) for d in daten for z in d["ziele"])
    print(f"{ZIEL.name}: {len(daten)} Quellformate, {n_ziele} Antwortziele, {n_paare} Prüf-ID-Paare")
    for d in daten:
        zg_stat = {}
        for z in d["ziele"]:
            zg_stat[z["tupel"]] = zg_stat.get(z["tupel"], 0) + len(z["pruefiMap"])
        print(f"  {d['quelleFormat']:8s} -> " + ", ".join(
            sorted({z['zielFormat'] for z in d['ziele']})) + f"  {zg_stat}")
    doppelt = [p for p in protokoll if p.startswith("übersprungen")]
    rest = [p for p in protokoll if not p.startswith("übersprungen")]
    if doppelt:
        print(f"kuratiert übersprungen: {len(doppelt)}")
    if rest:
        print("Hinweise:")
        seen = set()
        for p in rest:
            if p not in seen:
                seen.add(p)
                print("  -", p)


if __name__ == "__main__":
    main()
