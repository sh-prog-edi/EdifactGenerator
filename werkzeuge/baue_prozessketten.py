#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_prozessketten.py — leitet je Quell-Prüf-ID die Folgenachrichten eines
Geschäftsprozesses samt übernehmbarer Felder ab.

Zwei Quellen:

1. **Anwendungsübersicht der Prüfidentifikatoren** (Zwischendaten aus dem PDF, Tabelle 1):
   Spalte „Reaktion auf Prüfidentifikator" liefert die unmittelbare Antwort, die
   Spalte „Bezeichnung aus Sequenzdiagramm" das gemeinsame Sequenzdiagramm — daraus
   ergeben sich die weiteren Nachrichten desselben Use-Cases. Nennt eine Zeile kein
   Sequenzdiagramm, gilt der Abschnitt der Prozessbeschreibung („WiM Gas, Kap. B 3.3");
   die Nummer dahinter („Nr. 3a") ist der Schritt. Zeilen ohne beides haben keine
   Folgenachrichten: Sie gehören zu keinem erkennbaren Ablauf.
   Folgenachrichten sind nur Schritte, die im Ablauf NACH der Quellnachricht liegen
   (`folgt_auf`). Steht eine Prüf-ID in mehreren Abläufen, führt die Kette alle
   (`ablaeufe`), je Paar aus Absender und Empfänger; das Formular bietet sie zur Auswahl an.
   Der Nachrichtentyp spielt keine Rolle: Auf die Anfrage zur Sperrung (ORDERS 17116) folgen
   die Bestätigung (ORDRSP 19118) und der Auftragsstatus (IFTSTA 21039).

2. **GPKE-Auslöser**: Einige Use-Cases folgen einem anderen, ohne dass die
   Anwendungsübersicht sie verknüpft. Der Use-Case „Abrechnungsdaten
   Netznutzungsabrechnung" etwa nennt als Auslöser ausdrücklich „Durchführung nach
   dem Prozessschritt zur Zuordnung des LFN zur Marktlokation im Rahmen des
   Use-Cases 'Lieferbeginn'". Solche Bezüge stehen nur im Fließtext und sind hier
   als benannte Nachfolge-Use-Cases hinterlegt.

Die Feldzuordnung wird aus den AHB-Daten abgeleitet: Ein Feld wird übernommen, wenn
Quelle und Ziel dasselbe Segment mit demselben Qualifier führen. Ausgenommen sind
Angaben, die je Nachricht neu zu vergeben sind (Nachrichten- und Dokumentennummer,
Erstellungsdatum, Vorgangsnummer) — die Vorgangsnummer der Quelle wird stattdessen
zur Referenz RFF+TN in der Antwort.
"""

from __future__ import annotations

import re
from collections import defaultdict
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from spiegel import STAENDE  # noqa: E402
from zwischendaten import anwendungsuebersicht  # noqa: E402

GENERATOR = Path("edigen/EdifactGenerator")

#: Segmente, deren Werte je Nachricht neu vergeben werden.
NEU_JE_NACHRICHT = {"UNH", "UNB", "UNT", "UNZ", "BGM"}

#: Einzelne (Segment, Qualifier)-Paare, die ebenfalls nicht übernommen werden:
#: das Erstellungsdatum gehört zur neuen Nachricht, und die Marktpartner werden
#: über den Richtungstausch gesetzt, nicht als Feld kopiert.
NICHT_UEBERNEHMEN = {("DTM", "137"), ("NAD", "MS"), ("NAD", "MR")}

#: Nur innerhalb desselben Nachrichtentyps: Beträge, Mengen und Positionen gehören zu ihrer Position, Freitext
#: zur Nachricht, und DTM+9 ist in der MSCONS das Ablesedatum, in der INVOIC das Bearbeitungsdatum.
NUR_GLEICHES_FORMAT = {"MOA", "QTY", "LIN", "PIA", "PRI", "FTX", ("DTM", "9"), ("RFF", "ACW"), ("RFF", "AFL")}

#: Datenelement, das in einem Segment den eigentlichen Wert trägt (kein Qualifier).
WERT_DE = {
    "LOC": "3225", "DTM": "2380", "RFF": "1154", "NAD": "3039", "IDE": "7402",
    "QTY": "6060", "MOA": "5004", "PIA": "7140", "SEQ": "1050", "FTX": "4440",
    "AGR": "7365", "CCI": "7036", "CAV": "7111", "LIN": "1082", "PRI": "5118",
    "DOC": "1004",
}

#: Qualifier-Datenelement je Segment.
QUAL_DE = {
    "LOC": "3227", "DTM": "2005", "RFF": "1153", "NAD": "3035", "IDE": "7495",
    "STS": "9015", "SEQ": "1229", "CCI": "7059", "CAV": "7111", "AJT": "4465",
}

#: Nachgelagerte Use-Cases, die die GPKE im Fließtext an einen Prozessschritt bindet.
#: Schlüssel: Sequenzdiagramm -> Liste (Folge-Sequenzdiagramm, Beleg, Auslöser).
#:
#: Der **Auslöser** bestimmt, an welchen Zeilen des auslösenden Diagramms die Folge
#: erscheint:
#:   - "start":        an den Startschritten (bisheriges Verhalten) — dort liegen
#:                     die Daten des Prozesses zuerst vor.
#:   - "bestaetigung": an den Bestätigungsschritten (Beschreibung beginnt mit
#:                     „Bestätigung“) — auch wenn sie in der Anwendungsübersicht als
#:                     „Reaktion auf“ geführt sind; fachlich ist die Bestätigung der
#:                     Auslöser („Nachbedingung im Erfolgsfall“).
GPKE_FOLGEN = {
    "Kündigung": [
        ("Lieferbeginn",
         "GPKE Teil 2, UC „Kündigung“ (Weitere Anforderungen): Der Use-Case „Kündigung“ ist "
         "einem Use-Case „Lieferbeginn“ vorzuschalten — nach der bestätigten Kündigung meldet "
         "der LFN die Zuordnung beim NB an (UC „Lieferbeginn“, Auslöser „Lieferantenwechsel“).",
         ("bestaetigung",)),
    ],
    "Lieferbeginn": [
        ("Abrechnungsdaten Netznutzungsabrechnung",
         "GPKE Teil 2, UC „Abrechnungsdaten Netznutzungsabrechnung“: Auslöser ist die "
         "Zuordnung des LFN zur Marktlokation im Rahmen des Use-Cases „Lieferbeginn“ (Fall a); "
         "UC „Lieferbeginn“, Nachbedingung im Erfolgsfall.",
         ("start", "bestaetigung")),
        ("Abrechnungsdaten Bilanzkreisabrechnung",
         "GPKE Teil 2, UC „Abrechnungsdaten Bilanzkreisabrechnung“: Auslöser ist die "
         "Zuordnung des LFN zur Marktlokation im Rahmen des Use-Cases „Lieferbeginn“ (Fall a); "
         "UC „Lieferbeginn“, Nachbedingung im Erfolgsfall.",
         ("start", "bestaetigung")),
        ("Stammdatenänderung vom NB (verantwortlich) ausgehend",
         "GPKE Teil 2, UC „Stammdatenänderung vom NB (verantwortlich) ausgehend“: Nach der "
         "Bestätigung der Anmeldung übermittelt der NB dem LFN die von ihm verantworteten "
         "Stammdaten (Sequenzdiagramm-Schritt 1 „Änderung vom NB an LF“).",
         ("start", "bestaetigung")),
    ],
}

#: Rollen-Basiskürzel der Anwendungsübersicht, die auf dieselbe Marktpartner-ID
#: zeigen können. „LF“ ist der Sammelbegriff; in welcher Ausprägung er auftritt,
#: entscheidet der Prozess, aus dem die Quellnachricht stammt. Die Auflösung greift
#: erst, wenn die Quelle genau eine passende Rolle führt — sonst bleibt das Feld leer.
ROLLEN_SYNONYME = {
    "LF": ["LF", "LFN", "LFA", "LFZ"],
    "LFN": ["LFN", "LF"],
    "LFA": ["LFA", "LF"],
    "LFZ": ["LFZ", "LF"],
    "NB": ["NB", "VNB"],
    "VNB": ["VNB", "NB"],
}


def rolle(text: str) -> str:
    """Rollenbezeichnung aus der Spalte „Kommunikation von/an“.

    Der erläuternde Zusatz in Klammern bleibt erhalten: „NB (entspricht NBA)“ und
    „NB (entspricht NBN)“ sind zwei verschiedene Marktpartner. Zusammengeführt wird
    erst bei der Auflösung — und nur dann, wenn sie eindeutig ist.
    """
    return " ".join(str(text or "").split())


#: Schrittangabe am Ende des Kapitels: „Kap. B 3.3 Nr. 11a“, „Teil II 2.2.3 10a“
_SCHRITT_IM_KAPITEL = re.compile(r"(?:\s+Nr\.|(?<=\d\.\d))\s+(\d+[a-z]?)$")


def abschnitt(prozess: str, kapitel: str) -> tuple[str, str]:
    """(Abschnitt, Schritt) einer Zeile ohne Sequenzdiagramm; ("", "") ohne Kapitel.

    „WiM Gas“, „Kap. B 3.3 Nr. 11a“ → („WiM Gas, Kap. B 3.3“, „11a“)."""
    if not kapitel:
        return "", ""
    m = _SCHRITT_IM_KAPITEL.search(kapitel)
    if m:
        kapitel = kapitel[:m.start()]
    return (kapitel if kapitel.startswith(prozess) else f"{prozess}, {kapitel}"), (m[1] if m else "")


def lies_uebersicht(schritte: list[dict]) -> list[dict]:
    """Zeilen der Anwendungsübersicht mit fünfstelligem Prüfidentifikator; `seq` ist das Sequenzdiagramm
    oder ersatzweise der Abschnitt der Prozessbeschreibung, `bezug` dasselbe für die Herkunftsangabe."""
    daten = []
    for nr, z in enumerate(schritte):
        if not re.fullmatch(r"\d{5}", z["pruefi"]):
            continue
        seq, schritt = z["sequenzdiagramm"], z["prozessschritt"]
        bezug = f"Sequenzdiagramm „{seq}“"
        if not seq:
            seq, nummer = abschnitt(z["prozessbeschreibung"], z["kapitel"])
            schritt, bezug = schritt or nummer, seq
        daten.append({
            "pid": z["pruefi"], "reaktion": z["reaktion_auf"], "seq": seq, "schritt": schritt, "bezug": bezug,
            "bez": z["beschreibung"], "von": z["von"], "an": z["an"], "aktion": z["aktion"], "ahb": z["ahb"],
            "prozess": z["prozessbeschreibung"], "zeile": nr,
            "sparten": {s for s in ("strom", "gas") if z[f"sparte_{s}"]},
        })
    return daten


def schrittnummer(z: dict) -> tuple[int, str] | None:
    """„3a“ → (3, "a"); None ohne Nummer."""
    m = re.match(r"(\d+)(.*)", z["schritt"])
    return (int(m[1]), m[2]) if m else None


def reihenfolge(z: dict) -> tuple:
    """Schritte in der Reihenfolge des Ablaufs: 1, 3a, 3b, 10; Zeilen ohne Schritt zuerst, wie gedruckt."""
    return (*(schrittnummer(z) or (0, "")), z["zeile"])


def folgt_auf(z: dict, quelle: dict) -> bool:
    """Liegt der Schritt `z` im Ablauf nach `quelle`?

    Gleiche Nummer mit Buchstaben heißt meist Alternative (3a Ablehnung, 3b Bestätigung); läuft der spätere
    Buchstabe in Gegenrichtung, ist er die Antwort (5a Änderung, 5b Antwort auf Änderung). Ohne Nummern
    (Stornierung, Bestandsliste) gilt die Reihenfolge der Übersicht, ebenfalls ohne Alternativen."""
    parallel = z["von"] == quelle["von"] and z["an"] == quelle["an"]
    a, b = schrittnummer(quelle), schrittnummer(z)
    if a is None or b is None:
        return z["zeile"] > quelle["zeile"] and not parallel
    return b[0] > a[0] or (b[0] == a[0] and b[1] > a[1] and z["von"] != quelle["von"])


def lade_meta(formatstand: str) -> dict[str, dict]:
    """Alle Formular-Metas eines Formatstands, Prüf-ID -> Instanzen."""
    gesamt: dict[str, dict] = {}
    for datei in (GENERATOR / formatstand).rglob("pruef-ids/_form-meta.js"):
        daten = jsdaten.lies_daten(datei)
        if not daten:
            continue
        for pruefi, eintrag in daten.items():
            gesamt[pruefi] = eintrag
    return gesamt


def qualifier_von(inst: dict) -> str | None:
    de = QUAL_DE.get(inst["seg"])
    if not de:
        return None
    eintrag = next((d for d in inst["des"] if d["de"] == de), None)
    if not eintrag or not eintrag.get("codes"):
        return None
    return eintrag["codes"][0][0]


def wertfeld(inst: dict) -> str | None:
    """Das Datenelement, das den eigentlichen Wert trägt — sofern es frei befüllbar ist."""
    de = WERT_DE.get(inst["seg"])
    if not de:
        return None
    eintrag = next((d for d in inst["des"] if d["de"] == de), None)
    if not eintrag or eintrag.get("codes"):
        return None
    return de


#: Nummern, auf die ein AHB verweist: Dokumentennummer (BGM) und Vorgangsnummer (IDE, IFTSTA: CNI)
NUMMERN = {"1004": "BGM", "7402": "IDE", "1490": "CNI"}
FORMATE = r"(?:COMDIS|IFTSTA|INVOIC|MSCONS|ORDCHG|ORDERS|ORDRSP|PRICAT|QUOTES|REMADV|REQOTE|UTILMD|UTILTS)\b"


def bgm_codes(eintrag: dict) -> set[str]:
    return {c[0] for i in eintrag["instanzen"] if i["seg"] == "BGM"
            for d in i["des"] if d["de"] == "1001" for c in d.get("codes") or []}


def herkunft(inst: dict) -> dict[tuple[str, str], set[str]]:
    """Woher die Nummer in einem Bezugssegment stammt, laut Hinweis im AHB:
    „Wert aus BGM+Z10 DE1004 der ORDERS, …“ -> {("ORDERS", "BGM"): {"Z10"}}; leere Menge: jeder BGM-Code."""
    ergebnis: dict[tuple[str, str], set[str]] = {}
    if inst["seg"] not in ("RFF", "DOC"):
        return ergebnis
    for text in (inst.get("bedingungen") or "").splitlines():
        if "vorherigen Stammdaten" in text:
            continue   # irgendeine frühere UTILMD, nicht die des Ablaufs
        text = re.sub(r"vorher per \w+ ", "", text)       # „… aus der vorher per REMADV abgelehnten INVOIC-Nachricht“
        m = re.search(rf"\bAus ({FORMATE}) (?:BGM|IDE|CNI) DE ?(1004|7402|1490)", text)
        if m:
            fmt, de = m[1], m[2]
        elif m := re.search(rf"\bDE ?(1004|7402|1490)\b.*? ({FORMATE})", text):
            fmt, de = m[2], m[1]
        elif m := re.search(rf"Dokumentennummer der ({FORMATE})", text):
            fmt, de = m[1], "1004"
        else:
            continue
        codes = re.search(r"BGM\+([A-Z0-9/]+)", text)
        ergebnis.setdefault((fmt, NUMMERN[de]), set()).update(codes[1].split("/") if codes else ())
    return ergebnis


def bezuege(quelle: dict, quellformat: str, ziel: dict) -> list[dict]:
    """Verweise auf die Quellnachricht oder auf eine Nachricht, die auch die Quelle nennt.

    RFF+ON der ORDRSP ist die Dokumentennummer der ORDERS; die REMADV nennt in DOC die Rechnung, auf die sich
    dann auch COMDIS und Stornorechnung beziehen. Beides sagt der Hinweis im AHB (`herkunft`)."""
    vorhanden: list[tuple[tuple[str, str], set[str], dict]] = []
    for seg, de in (("BGM", "1004"), ("IDE", "7402"), ("CNI", "1490")):
        if any(i["seg"] == seg and any(d["de"] == de for d in i["des"]) for i in quelle["instanzen"]):
            vorhanden.append(((quellformat, seg), bgm_codes(quelle), {"seg": seg, "de": de}))
    for inst in quelle["instanzen"]:
        woher = herkunft(inst)
        if len(woher) == 1:   # mehrere mögliche Quellen: Die Nummer ist nicht eindeutig
            (nummer, codes), = woher.items()
            vorhanden.append((nummer, codes, wertadresse(inst)))

    felder: list[dict] = []
    gesehen: set[tuple] = set()
    for inst in ziel["instanzen"]:
        adresse = wertadresse(inst) if inst["seg"] in ("RFF", "DOC") else None
        if not adresse or (schluessel := tuple(adresse.values())) in gesehen:
            continue
        for nummer, codes in herkunft(inst).items():
            treffer = next((a for n, c, a in vorhanden if n == nummer and (not c or not codes or c & codes)), None)
            if treffer:
                gesehen.add(schluessel)
                felder.append({**adresse, "quelle": treffer})
                break
    return felder


def wertadresse(inst: dict) -> dict:
    """Adresse des Wertfelds: {seg, de} und, soweit vorhanden, Qualifier."""
    adresse = {"seg": inst["seg"], "de": WERT_DE[inst["seg"]]}
    if q := qualifier_von(inst):
        adresse.update({"qualDe": QUAL_DE[inst["seg"]], "qual": q})
    return adresse


def feldzuordnung(quelle: dict, ziel: dict, anderes_format: bool = False) -> list[dict]:
    """Felder, die sich aus der Quellnachricht übernehmen lassen (ohne Verweise, siehe `bezuege`)."""
    quell_index: dict[tuple, dict] = {}
    for inst in quelle["instanzen"]:
        q = qualifier_von(inst)
        w = wertfeld(inst)
        if not w:
            continue
        quell_index.setdefault((inst["seg"], q, w), inst)

    felder: list[dict] = []
    gesehen: set[tuple] = set()
    for inst in ziel["instanzen"]:
        if inst["seg"] in NEU_JE_NACHRICHT:
            continue
        q = qualifier_von(inst)
        w = wertfeld(inst)
        if not w:
            continue
        schluessel = (inst["seg"], q, w)

        # Vorgangsnummer der Quelle wird zur Referenz in der Antwort
        if inst["seg"] == "RFF" and q == "TN":
            if ("IDE", "24", "7402") in quell_index and schluessel not in gesehen:
                felder.append({
                    "seg": "RFF", "qualDe": "1153", "qual": "TN", "de": "1154",
                    "quelle": {"seg": "IDE", "qualDe": "7495", "qual": "24", "de": "7402"},
                    "grund": "Vorgangsnummer der Quellnachricht wird zur Referenz",
                })
                gesehen.add(schluessel)
            continue

        # Die eigene Vorgangsnummer wird neu vergeben, nicht übernommen
        if inst["seg"] == "IDE":
            continue

        if (inst["seg"], q) in NICHT_UEBERNEHMEN or herkunft(inst):
            continue
        if anderes_format and (inst["seg"] in NUR_GLEICHES_FORMAT or (inst["seg"], q) in NUR_GLEICHES_FORMAT):
            continue

        if schluessel in quell_index and schluessel not in gesehen:
            felder.append({**wertadresse(inst), "quelle": wertadresse(inst)})
            gesehen.add(schluessel)
    return felder


#: Qualitätsangaben des Verwendungszeitraums (SG6 RFF DE1153). Die Übermittlung von
#: Daten führt Z49 „Gültige Daten" / Z53 „Keine Daten"; die Rückmeldungen des
#: Datenclearings führen Z47 „Im System vorhandene Daten", Z54 „Im System keine Daten
#: vorhanden", Z48 „Erwartete Daten", Z55 „Keine Daten erwartet".
ZEITRAUM_CODES = ("Z47", "Z48", "Z49", "Z53", "Z54", "Z55")


def zeitraum_merkmale(eintrag: dict) -> tuple[list[str], bool]:
    """Welche Zeitraum-Qualitäten führt die Nachricht — und gibt es ein DTM+Z26 („bis")?

    Ohne „bis" lässt sich nur ein offener Verwendungszeitraum abbilden; dann kann
    die Vorbelegung keine zwei Zeitscheiben anlegen (etwa Prüf-ID 55691).
    """
    codes: list[str] = []
    hat_bis = False
    for inst in eintrag.get("instanzen", []):
        for de in inst.get("des", []):
            vorhanden = [c[0] for c in (de.get("codes") or [])]
            if inst["seg"] == "RFF" and de["de"] == "1153":
                for c in vorhanden:
                    if c in ZEITRAUM_CODES and c not in codes:
                        codes.append(c)
            if inst["seg"] == "DTM" and de["de"] == "2005" and "Z26" in vorhanden:
                hat_bis = True
    return sorted(codes), hat_bis


def baue_ablauf(zeilen: list[dict], nach_seq: dict[str, list[dict]], ziele: dict) -> dict | None:
    """Ein Ablauf der Quellnachricht. `zeilen`: ihre Zeilen mit gleichem Diagramm, Absender und Empfänger;
    `ziele`: die im Generator vorhandenen Prüf-IDs. None ohne Folgenachrichten."""
    zeile = zeilen[0]
    quelle, seq = zeile["pid"], zeile["seq"]
    # Startschritte bekommen die späteren Schritte des Ablaufs; Reaktionszeilen nur dann eine (reine
    # GPKE-)Kette, wenn ein GPKE-Folgen-Eintrag sie als Auslöser nennt (etwa die Bestätigung der
    # Anmeldung 55002 — „Nachbedingung im Erfolgsfall“).
    starts = [z for z in zeilen if z["reaktion"] in ("", "x")]
    ist_bestaetigung = any(z["bez"].startswith("Bestätigung") for z in zeilen)
    schritte: list[dict] = []
    gesehen: set[str] = {quelle}

    def ergaenze(z: dict, herkunft: str) -> None:
        if z["pid"] in gesehen or z["pid"] not in ziele:
            return
        gesehen.add(z["pid"])
        schritte.append({
            "pid": z["pid"], "label": z["bez"], "von": z["von"], "an": z["an"],
            "vonRolle": rolle(z["von"]), "anRolle": rolle(z["an"]),
            "schritt": z["schritt"], "aktion": z["aktion"], "herkunft": herkunft,
            # Rückfallebene für den Fall, dass die Rollen nicht auflösbar sind:
            # Antworten auf die Quelle laufen in Gegenrichtung.
            "tauscheRichtung": rolle(z["von"]) != rolle(zeile["von"]),
        })

    if starts:
        start = min(starts, key=reihenfolge)
        for z in sorted(nach_seq[seq], key=reihenfolge):
            if z["prozess"] != zeile["prozess"]:
                continue   # gleichnamiges Diagramm eines anderen Prozesses (Sperren: Strom und Gas)
            if z["sparten"] and zeile["sparten"] and not z["sparten"] & zeile["sparten"]:
                continue   # Diagramm für beide Sparten (Mehr-/Mindermengen), Schritt der anderen
            if z["reaktion"] == quelle:
                ergaenze(z, f"Anwendungsübersicht: Reaktion auf {quelle}")
                continue
            # Antwort auf eine *andere* Nachricht des Diagramms — gehört nicht in diese Kette
            if re.fullmatch(r"\d{5}", z["reaktion"] or ""):
                continue
            if folgt_auf(z, start):
                ergaenze(z, f"Anwendungsübersicht: {z['bezug']}" + (f", Schritt {z['schritt']}" if z["schritt"] else ""))

    for folge_seq, beleg, ausloeser in GPKE_FOLGEN.get(seq, []):
        if not ("start" in ausloeser and starts or "bestaetigung" in ausloeser and ist_bestaetigung):
            continue
        for z in sorted(nach_seq.get(folge_seq, []), key=reihenfolge):
            if z["ahb"] == zeile["ahb"] and z["schritt"] == "1":
                ergaenze(z, beleg)

    if not schritte:
        return None
    return {
        "seq": seq, "prozess": zeile["prozess"],
        # Rollen der Quellnachricht: daraus wird die Marktpartner-Zuordnung
        # der Folgenachrichten abgeleitet (NAD+MS -> von, NAD+MR -> an).
        "quelleVon": rolle(zeile["von"]), "quelleAn": rolle(zeile["an"]),
        "schritte": schritte,
    }


def baue(formatstand: str, zeilen: list[dict]) -> dict:
    """{Prüf-ID: {label, ahb, ablaeufe, ziele}}; `ziele` hält je Folgenachricht, was nicht vom Ablauf abhängt."""
    uebersicht = lies_uebersicht(zeilen)
    meta = lade_meta(formatstand)
    nach_seq: dict[str, list[dict]] = defaultdict(list)
    formate = {z["pid"]: z["ahb"].split()[0] for z in uebersicht}   # „UTILMD AHB Strom“ -> UTILMD
    je_quelle: dict[str, dict[tuple, list[dict]]] = defaultdict(lambda: defaultdict(list))
    for z in uebersicht:
        if z["seq"]:
            nach_seq[z["seq"]].append(z)
            if z["pid"] in meta:
                je_quelle[z["pid"]][(z["ahb"], z["prozess"], z["seq"], z["von"], z["an"])].append(z)

    ketten: dict[str, dict] = {}
    for quelle, gruppen in je_quelle.items():
        ablaeufe = [a for g in gruppen.values() if (a := baue_ablauf(g, nach_seq, meta))]
        if not ablaeufe:
            continue
        ziele: dict[str, dict] = {}
        for ziel in dict.fromkeys(s["pid"] for a in ablaeufe for s in a["schritte"]):
            codes, hat_bis = zeitraum_merkmale(meta[ziel])
            von, nach = (formate[p] for p in (quelle, ziel))
            ziele[ziel] = {"zeitraum": bool(codes), "zeitraumCodes": codes, "zeitraumBis": hat_bis,
                           "felder": feldzuordnung(meta[quelle], meta[ziel], von != nach)}
            if verweise := bezuege(meta[quelle], von, meta[ziel]):
                ziele[ziel]["bezuege"] = verweise
        erste = next(iter(gruppen.values()))[0]
        ketten[quelle] = {"label": erste["bez"], "ahb": erste["ahb"], "ablaeufe": ablaeufe, "ziele": ziele}
    return ketten


if __name__ == "__main__":
    ziel = GENERATOR / "_engine" / "daten" / "prozessketten.js"
    bisher = jsdaten.lies_daten(ziel, name="prozessketten")
    alles = {}
    for stand, fv in STAENDE.items():
        uebersicht = anwendungsuebersicht(fv)
        if uebersicht is None:
            print(f"{stand}: keine Anwendungsübersicht in den Zwischendaten, beibehalten")
        alles[stand] = baue(stand, uebersicht["prozessschritte"]) if uebersicht else bisher.get(stand, {})
    jsdaten.schreibe(
        ziel, "prozessketten", alles, tiefe=2,
        kopf="// prozessketten.js - Folgenachrichten je Quell-Prüf-ID mit übernehmbaren Feldern.\n"
             "// Maschinell erzeugt (werkzeuge/baue_prozessketten.py) aus der Anwendungsübersicht\n"
             "// der Prüfidentifikatoren, den GPKE-Auslösern und der AHB-Datenbasis.\n"
             "// prozessRollen: Rollenbezeichnungen, die auf dieselbe Marktpartner-ID zeigen können.\n"
             + jsdaten.block("prozessRollen", ROLLEN_SYNONYME),
        nachsatz="if (typeof module !== 'undefined') module.exports = prozessketten;\n"
                 "if (typeof module !== 'undefined') module.exports.rollen = prozessRollen;\n")
    for stand, ketten in alles.items():
        ablaeufe = [a for k in ketten.values() for a in k["ablaeufe"]]
        print(f"{stand}: {len(ketten)} Ketten, {len(ablaeufe)} Abläufe, {sum(len(a['schritte']) for a in ablaeufe)} Folgenachrichten")
    # Beispielausgabe einer Kette nur auf Wunsch: python baue_prozessketten.py 55001
    beispiel = sys.argv[1] if len(sys.argv) > 1 else None
    juengster = max(alles)
    k = alles[juengster].get(beispiel) if beispiel else None
    for a in (k or {}).get("ablaeufe", []):
        print(f"\n{beispiel} ({juengster}): {a['prozess']}, {a['seq']}, {a['quelleVon']} -> {a['quelleAn']}")
        for s in a["schritte"]:
            z = k["ziele"][s["pid"]]
            print(f"   {s['schritt']:4s} {s['pid']} {s['label'][:36]:38s} {s['von']}->{s['an']:6s} "
                  f"Felder: {len(z['felder'])}, Verweise: {len(z.get('bezuege', []))}")
