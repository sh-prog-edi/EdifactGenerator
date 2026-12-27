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
Quelle und Ziel dasselbe Segment mit demselben Qualifier führen und es dort dasselbe
bedeutet (`bedeutung`: Bezeichnung und Hinweise im AHB). Ausgenommen sind Angaben, die je
Nachricht neu zu vergeben sind (Nachrichten- und Dokumentennummer, Erstellungsdatum,
Vorgangsnummer). Die Nummer der Quelle wird zum Verweis (RFF+TN, RFF+ON …), wenn die
Folgenachricht sich auf die Quelle bezieht (`bezugsnachrichten`).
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
NEU_JE_NACHRICHT = {"UNH", "UNB", "UNT", "UNZ", "BGM", "IDE", "DOC"}   # DOC siehe `bezuege`

#: Einzelne (Segment, Qualifier)-Paare, die ebenfalls nicht übernommen werden:
#: das Erstellungsdatum gehört zur neuen Nachricht, die Marktpartner werden über ihre
#: Rolle gesetzt, und das Referenzdatum einer Rechnung ist das Datum der Rechnung, auf die sie sich bezieht.
NICHT_UEBERNEHMEN = {("DTM", "137"), ("DTM", "171"), ("NAD", "MS"), ("NAD", "MR")}

#: Nur innerhalb desselben Nachrichtentyps: Beträge, Mengen und Positionen gehören zu ihrer Position, Freitext
#: zur Nachricht, und DTM+9 ist in der MSCONS das Ablesedatum, in der INVOIC das Bearbeitungsdatum.
NUR_GLEICHES_FORMAT = {"MOA", "QTY", "LIN", "PIA", "PRI", "FTX", ("DTM", "9"), ("RFF", "ACW"), ("RFF", "AFL")}

#: Datenelement, das in einem Segment den eigentlichen Wert trägt (kein Qualifier).
WERT_DE = {
    "LOC": "3225", "DTM": "2380", "RFF": "1154", "NAD": "3039", "IDE": "7402",
    "QTY": "6060", "MOA": "5004", "PIA": "7140", "FTX": "4440", "LIN": "1082", "PRI": "5118",
    "DOC": "1004",
}

#: Qualifier-Datenelement je Segment.
QUAL_DE = {
    "LOC": "3227", "DTM": "2005", "RFF": "1153", "NAD": "3035", "IDE": "7495",
    "STS": "9015", "SEQ": "1229", "CCI": "7059", "CAV": "7111", "AJT": "4465",
    "MOA": "5025", "QTY": "6063", "PIA": "4347", "PRI": "5125", "FTX": "4451",
}

#: Segmente, deren Bedeutung erst ihre Segmentgruppe ergibt (PIA: OBIS-Kennzahl oder Artikel-ID).
GRUPPENABHAENGIG = {"PIA", "QTY", "LIN", "PRI", "FTX"}

#: Termine eines Vorgangs gelten zwischen den beiden Partnern der Quelle: Das Ende einer befristeten
#: Anmeldung (LFN an NB) ist nicht das Ende der Belieferung durch den alten Lieferanten.
VORGANGSTERMINE = {"76", "92", "93", "157", "158", "159", "471"}

#: Verschieden bezeichnet, aber dieselbe Angabe (Qualifier gleich)
GLEICHE_ANGABE = [
    {"Datum zum geplanten Leistungsbeginn", "Datum/Uhrzeit/Zeitspanne"},
    {"Beginn Zeitraum für Wertanfrage", "Beginn Messperiode", "Beginn Messperiode Übertragungszeitraum"},
    {"Ende Zeitraum für Wertanfrage", "Ende Messperiode", "Ende Messperiode Übertragungszeitraum"},
    {"Zeitpunkt für Wertanfrage", "Nutzungszeitpunkt"},
    {"Betrachtungszeitintervall", "Bilanzierungsmonat"},
]

#: Nachgelagerte Use-Cases, die die GPKE im Fließtext an einen Prozessschritt bindet.
#: Schlüssel: Sequenzdiagramm -> Liste (Folge-Sequenzdiagramm, Beleg, Auslöser). Der „LF“ der Folge-Use-Cases
#: nach „Lieferbeginn“ ist dessen LFN (`LF_IST`).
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

#: Der neue Lieferant heißt in der GPKE „LFN“, in der GeLi Gas „LF (entspricht LFN)“.
LF_IST = {"Lieferbeginn": ("LFN", "LF (entspricht LFN)")}


def rolle(text: str) -> str:
    """Rollenbezeichnung aus der Spalte „Kommunikation von/an“.

    Der erläuternde Zusatz in Klammern bleibt erhalten: „NB (entspricht NBA)“ und
    „NB (entspricht NBN)“ sind zwei verschiedene Marktpartner.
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

#: Verweise ohne Hinweis im AHB: (Format, Qualifier) -> (Format, Segment, BGM-Code) laut Tupel-Übersicht
#: der Anwendungsübersicht (ZG-T1, -T2, -T14, -T16, -T44, -T45, -T55) und MIG. Die INSRPT trägt ihre Vorgangsnummer in DOC.
OHNE_HINWEIS = {
    ("UTILMD", "TN"): ("UTILMD", "IDE", ""), ("UTILMD", "AAV"): ("ORDERS", "BGM", ""),
    ("UTILMD", "Z42"): ("IFTSTA", "BGM", "Z73"), ("UTILMD", "Z43"): ("IFTSTA", "CNI", "Z73"),
    ("IFTSTA", "ACW"): ("IFTSTA", "BGM", ""), ("IFTSTA", "ADY"): ("IFTSTA", "CNI", ""),
    ("INSRPT", "AAV"): ("INSRPT", "DOC", ""), ("INSRPT", "TN"): ("INSRPT", "DOC", ""),
    ("ORDRSP", "ON"): ("ORDERS", "BGM", ""), ("QUOTES", "AAV"): ("REQOTE", "BGM", ""),
    ("UTILTS", "TN"): ("UTILTS", "IDE", ""),
}
FORMATE = r"(?:COMDIS|IFTSTA|INVOIC|MSCONS|ORDCHG|ORDERS|ORDRSP|PRICAT|QUOTES|REMADV|REQOTE|UTILMD|UTILTS)\b"


def bgm_codes(eintrag: dict) -> set[str]:
    return {c[0] for i in eintrag["instanzen"] if i["seg"] == "BGM"
            for d in i["des"] if d["de"] == "1001" for c in d.get("codes") or []}


def herkunft(inst: dict, format_: str = "") -> dict[tuple[str, str], set[str]]:
    """Woher die Nummer in einem Bezugssegment stammt, laut Hinweis im AHB oder `OHNE_HINWEIS`:
    „Wert aus BGM+Z10 DE1004 der ORDERS, …“ -> {("ORDERS", "BGM"): {"Z10"}}; leere Menge: jeder BGM-Code."""
    ergebnis: dict[tuple[str, str], set[str]] = {}
    if inst["seg"] not in ("RFF", "DOC"):
        return ergebnis
    for text in (inst.get("bedingungen") or "").splitlines():
        if "vorherigen Stammdaten" in text or "den Gegenvorschlag enthält" in text:
            continue   # irgendeine frühere UTILMD bzw. eine andere MSCONS, nicht die des Ablaufs
        if "Listennummer aus der" in text:
            return {("UTILMD", "Liste"): set()}
        text = re.sub(r"vorher per \w+ ", "", text)       # „… aus der vorher per REMADV abgelehnten INVOIC-Nachricht“
        m = re.search(rf"\bAus ({FORMATE}) (?:BGM|IDE|CNI) DE ?(1004|7402|1490)", text)
        if m:
            fmt, de = m[1], m[2]
        elif m := re.search(rf"\bDE ?(1004|7402|1490)\b.*? ({FORMATE})", text):
            fmt, de = m[2], m[1]
        elif m := re.search(rf"Dokumentennummer der (?:[\wäöü]+-)?({FORMATE})", text):
            fmt, de = m[1], "1004"
        else:
            continue
        codes = re.search(r"BGM\+([A-Z0-9/]+)", text)
        # „Lieferschein-MSCONS“: BGM+270
        codes = codes[1].split("/") if codes else ["270"] if "Lieferschein-MSCONS" in text else []
        ergebnis.setdefault((fmt, NUMMERN[de]), set()).update(codes)
    if not ergebnis and (q := qualifier_von(inst)) and (vorgabe := OHNE_HINWEIS.get((format_, q))):
        fmt, seg, code = vorgabe
        ergebnis[(fmt, seg)] = {code} if code else set()
    return ergebnis


#: Störungsprozess: Ergebnisbericht und zweite Informationsmeldung nennen die Bestätigung bzw. die erste
#: Informationsmeldung desselben Partners (INSRPT-AHB [500], [508]), nicht die Störungsmeldung.
VERWEIS_AUF = {"23008": "23004", "23009": "23005", "23012": "23011"}


#: Eigene Nummern einer Nachricht: Kennung -> (Adresse, Code im Qualifier)
EIGENE_NUMMERN = {
    "BGM": {"seg": "BGM", "de": "1004"},
    "IDE": {"seg": "IDE", "qualDe": "7495", "qual": "24", "de": "7402"},
    "Liste": {"seg": "IDE", "qualDe": "7495", "qual": "Z01", "de": "7402"},
    "CNI": {"seg": "CNI", "de": "1490"},
    "DOC": {"seg": "DOC", "de": "1004"},
}


def eigene_nummern(eintrag: dict, format_: str) -> list[str]:
    """Kennungen aus `EIGENE_NUMMERN`, die die Nachricht führt (DOC nur in der INSRPT: sonst nennt es ein fremdes Dokument)."""
    def hat(a: dict) -> bool:
        return any(i["seg"] == a["seg"] and ("qual" not in a or qualifier_von(i) == a["qual"]) for i in eintrag["instanzen"])
    return [k for k, a in EIGENE_NUMMERN.items() if hat(a) and (k != "DOC" or format_ == "INSRPT")]


def bezuege(quelle: dict, quellformat: str, ziel: dict, zielformat: str) -> list[dict]:
    """Verweise auf die Quellnachricht oder auf eine Nachricht, die auch die Quelle nennt.

    RFF+ON der ORDRSP ist die Dokumentennummer der ORDERS; die REMADV nennt in DOC die Rechnung, auf die sich
    dann auch COMDIS und Stornorechnung beziehen. Beides sagt der Hinweis im AHB (`herkunft`).
    `eigen`: Nummer der Quelle selbst — nur zu setzen, wenn die Folgenachricht sich auf sie bezieht."""
    vorhanden = [((quellformat, k), bgm_codes(quelle), {**EIGENE_NUMMERN[k]}, True) for k in eigene_nummern(quelle, quellformat)]
    for inst in quelle["instanzen"]:
        woher = herkunft(inst, quellformat)
        if len(woher) == 1:   # mehrere mögliche Quellen: Die Nummer ist nicht eindeutig
            (nummer, codes), = woher.items()
            if not nummer[0] == quellformat == zielformat:   # RFF+TN der Quelle nennt eine noch frühere Nachricht
                vorhanden.append((nummer, codes, wertadresse(inst), False))

    felder: list[dict] = []
    gesehen: set[tuple] = set()
    for inst in ziel["instanzen"]:
        if inst["seg"] not in ("RFF", "DOC"):
            continue
        adresse = wertadresse(inst)
        for nummer, codes in herkunft(inst, zielformat).items():
            if nummer[1] == "Liste" or (nummer == ("UTILMD", "IDE") and "Liste" in eigene_nummern(ziel, zielformat)):
                adresse["abschnitt"] = inst.get("section", "")     # RFF+TN zur Liste und zu ihren Vorgängen
            if (schluessel := (*adresse.values(),)) in gesehen or (inst["seg"] == "DOC" and zielformat == "INSRPT"):
                continue
            treffer = next(((a, e) for n, c, a, e in vorhanden if n == nummer and (not c or not codes or c & codes)), None)
            if treffer:
                gesehen.add(schluessel)
                felder.append({**adresse, "quelle": treffer[0], **({"eigen": True} if treffer[1] else {})})
                break
    return felder


def bezugsnachrichten(z: dict, nachrichten: list[dict], nummern: dict[str, list], herkuenfte: dict[str, list]) -> list[dict]:
    """Zeilen des Ablaufs, auf die sich der Schritt `z` mit seinen Verweisen bezieht.

    Nennt die Anwendungsübersicht die Prüf-ID („Reaktion auf“), gilt sie. Sonst ist es die letzte Nachricht vor `z`
    zwischen denselben beiden Partnern, die eine der verlangten Nummern führt: 55011 (Schritt 4) antwortet auf 55010
    (Schritt 3), nicht auf die Anmeldung 55001 (Schritt 1). `nummern`: Prüf-ID -> [(Format, Nummer, BGM-Codes)],
    `herkuenfte`: Prüf-ID -> [(Format, Nummer, BGM-Codes, nur Gegenrichtung)]."""
    genannt = re.findall(r"\b\d{5}\b", z["reaktion"] or "")
    if genannt:
        return [q for q in nachrichten if q["pid"] in genannt]
    ergebnis: list[dict] = []
    for fmt, nummer, codes, gegenrichtung in herkuenfte.get(z["pid"], []):
        davor = [q for q in nachrichten if folgt_auf(z, q) and {q["von"], q["an"]} == {z["von"], z["an"]}
                 and (q["pid"] == VERWEIS_AUF[z["pid"]] if z["pid"] in VERWEIS_AUF else not (gegenrichtung and q["von"] == z["von"]))
                 and any(f == fmt and n == nummer and (not c or not codes or c & codes) for f, n, c in nummern.get(q["pid"], []))]
        if not davor:
            continue
        if all(schrittnummer(q) for q in davor):
            letzter = max(schrittnummer(q)[0] for q in davor)
            davor = [q for q in davor if schrittnummer(q)[0] == letzter]
        ergebnis += [q for q in davor if q not in ergebnis]
    return ergebnis


def bedeutung(inst: dict) -> tuple[str, frozenset[str]]:
    """(Bezeichnung, Hinweise) einer Verwendung. „Beteiligter Marktpartner“ etwa ist je nach Hinweis der
    Alt- oder der Neulieferant. Hinweise zu Wert und Format unterscheiden die Bedeutung nicht."""
    name = re.sub(r"\bnächstmöglichem\b", "nächstmöglichen", inst.get("section", ""))
    texte = set(re.findall(r"^\[[5-8]\d\d\] (.*)$", inst.get("bedingungen") or "", re.M))
    return name, frozenset(re.sub(r"[\s-]", "", t).replace("wurde", "wird") for t in texte
                           if not re.search(r"DTM\+137|aus der Anfrage zu verwenden|Nummerierung beginnt|iMS ist das RFF", t))


def lokationsarten(hinweise: frozenset[str]) -> set[str]:
    """„Verwendung der ID der Marktlokation“ -> Marktlokation"""
    return {m[1] for t in hinweise if (m := re.search(r"VerwendungderIDde[rs](\w+?lokation|Tranche|\w+Ressource|Netzkoppel\w+)", t))}


def gleiche_bedeutung(quelle: dict, ziel: dict) -> bool:
    (name_q, hinweise_q), (name_z, hinweise_z) = bedeutung(quelle), bedeutung(ziel)
    if quelle["seg"] == "LOC":     # der Qualifier nennt die Art, bei LOC+172 der Hinweis
        arten_q, arten_z = lokationsarten(hinweise_q), lokationsarten(hinweise_z)
        return not arten_q or not arten_z or bool(arten_q & arten_z)
    if quelle["seg"] == "RFF" and qualifier_von(quelle) not in ("AFL", "Z14", "Z16"):
        return True     # der Qualifier nennt Objekt oder Nummer (Messlokation, Kundennummer beim Lieferanten …)
    if name_q != name_z and not any({name_q, name_z} <= g for g in GLEICHE_ANGABE):
        return False
    if quelle["seg"] == "NAD":
        return hinweise_q == hinweise_z
    return not hinweise_q or not hinweise_z or hinweise_q <= hinweise_z


def immer(inst: dict) -> bool:
    return all(re.match(r"Muss( \[20\d\d\])?$", inst.get(k) or "Muss") for k in ("expr", "sgExpr"))


def wertadresse(inst: dict) -> dict:
    """Adresse des Wertfelds: {seg, de} und, soweit vorhanden, Qualifier."""
    adresse = {"seg": inst["seg"], "de": WERT_DE[inst["seg"]]}
    if q := qualifier_von(inst):
        adresse.update({"qualDe": QUAL_DE[inst["seg"]], "qual": q})
    return adresse


def feldzuordnung(quelle: dict, ziel: dict, zielformat: str, anderes_format: bool = False) -> list[dict]:
    """Felder, die sich aus der Quellnachricht übernehmen lassen (ohne Verweise, siehe `bezuege`).

    Beim Übernehmen zählt das erste Segment mit dem Qualifier. Führt die Quelle mehrere Verwendungen mit
    verschiedener Bedeutung, muss die erste deshalb immer vorhanden sein."""
    quell_index: dict[tuple, list[dict]] = defaultdict(list)
    for inst in quelle["instanzen"]:
        if w := wertfeld(inst):
            quell_index[(inst["seg"], qualifier_von(inst), w)].append(inst)

    felder: list[dict] = []
    gesehen: set[tuple] = set()
    for inst in ziel["instanzen"]:
        q, w = qualifier_von(inst), wertfeld(inst)
        schluessel = (inst["seg"], q, w)
        if inst["seg"] in NEU_JE_NACHRICHT or not w or schluessel in gesehen:
            continue
        gesehen.add(schluessel)      # vorbelegt wird die erste Verwendung im Ziel
        if (inst["seg"], q) in NICHT_UEBERNEHMEN or herkunft(inst, zielformat) or "Gegenvorschlag" in inst.get("section", ""):
            continue
        if anderes_format and (inst["seg"] in NUR_GLEICHES_FORMAT or (inst["seg"], q) in NUR_GLEICHES_FORMAT):
            continue
        quellen = quell_index.get(schluessel)
        if not quellen or not gleiche_bedeutung(quellen[0], inst):
            continue
        eindeutig = all(gleiche_bedeutung(i, inst) for i in quellen)
        if not eindeutig and (inst["seg"] in GRUPPENABHAENGIG or not immer(quellen[0])):
            continue
        feld = {**wertadresse(inst), "quelle": wertadresse(inst)}
        if inst["seg"] == "DTM" and inst.get("sg") == "SG4" and q in VORGANGSTERMINE:
            feld["nurPartner"] = True     # siehe VORGANGSTERMINE
        felder.append(feld)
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


def gehoert_dazu(z: dict, zeile: dict) -> bool:
    """Gleicher Ablauf? Diagramme heißen in Strom und Gas gleich (Sperren) oder gelten für beide Sparten
    (Mehr-/Mindermengen) — dann zählen nur die Schritte derselben Sparte."""
    return z["prozess"] == zeile["prozess"] and not (z["sparten"] and zeile["sparten"] and not z["sparten"] & zeile["sparten"])


KEINE_ANTWORT = {
    # „Information über existierende Zuordnung" (Schritt 2) lässt die Anmeldung offen; beantwortet wird sie mit
    # Bestätigung oder Ablehnung (GPKE Teil 2, Kap. 2.1.2, Schritte 5 und 6; GeLi Gas, Kap. 2.5.2, Schritt 5).
    ("55001", "55036"), ("55077", "55036"), ("44001", "44036"),
    # Fachliche Festlegung vom 27.12.2026: Rückmeldungen zur Störungsmeldung sind Folgenachrichten.
    ("23001", "23003"), ("23001", "23004"), ("23001", "23008"),
}


def baue_ablauf(zeilen: list[dict], nach_seq: dict[str, list[dict]], ziele: dict,
                nummern: dict[str, list], herkuenfte: dict[str, list]) -> dict | None:
    """Ein Ablauf der Quellnachricht. `zeilen`: ihre Zeilen mit gleichem Diagramm, Absender und Empfänger;
    `ziele`: die im Generator vorhandenen Prüf-IDs; `nummern` und `herkuenfte` siehe `bezugsnachrichten`.
    None ohne Folgenachrichten."""
    zeile = zeilen[0]
    quelle, seq = zeile["pid"], zeile["seq"]
    # Startschritte bekommen die späteren Schritte des Ablaufs; Reaktionszeilen nur dann eine (reine
    # GPKE-)Kette, wenn ein GPKE-Folgen-Eintrag sie als Auslöser nennt (etwa die Bestätigung der
    # Anmeldung 55002 — „Nachbedingung im Erfolgsfall“).
    starts = [z for z in zeilen if z["reaktion"] in ("", "x")]
    ist_bestaetigung = any(z["bez"].startswith("Bestätigung") for z in zeilen)
    schritte: list[dict] = []
    gesehen: set[str] = {quelle}
    ablauf = [z for z in nach_seq[seq] if gehoert_dazu(z, zeile)]
    gegenrichtung = lambda z: z["von"] == zeile["an"] and z["an"] == zeile["von"]
    direkt = [(z, n) for z in ablauf if quelle in (z["reaktion"] or "") and (n := schrittnummer(z))]

    def ergaenze(z: dict, herkunft: str, lf: str = "", folge_uc: bool = False) -> None:
        if z["pid"] in gesehen or z["pid"] not in ziele:
            return
        # Steht die Antwort an die Quelle in einem anderen Schritt als dem ersten der Prüf-ID, zählt dieser:
        # 21043 geht in Schritt 8 zwischen den MSB, in Schritt 9 als Antwort auf 17121 an den NB.
        if not folge_uc and not gegenrichtung(z) and any(
                q["pid"] == z["pid"] and q["aktion"].startswith("Antwort") and gegenrichtung(q) and folgt_auf(q, zeile)
                for q in ablauf):
            return
        gesehen.add(z["pid"])
        schritt = {
            "pid": z["pid"], "label": z["bez"], "von": z["von"], "an": z["an"],
            "vonRolle": lf if lf and z["von"] == "LF" else rolle(z["von"]),
            "anRolle": lf if lf and z["an"] == "LF" else rolle(z["an"]),
            "schritt": z["schritt"], "aktion": z["aktion"], "herkunft": herkunft,
        }
        # Bezieht sich die Folgenachricht auf die Quelle, und ist sie eine Antwort (Gegenrichtung)?
        if not folge_uc and any(q["pid"] == quelle for q in bezugsnachrichten(z, ablauf, nummern, herkuenfte)):
            schritt["bezug"] = "antwort" if z["von"] != zeile["von"] else "verweis"
            # Was eine Antwort ist, sagt die Prozessbeschreibung. Nennt die Übersicht eine „Reaktion auf" die Quelle,
            # ist eine Nachricht aus einem späteren Schritt nur dann noch eine Antwort, wenn der Schritt so heißt:
            # Auf die Bestellung 17121 folgen die Mitteilung zum weiteren Vorgehen (19120, Schritt 5) und die „Antwort
            # auf Bestellung" (21043, Schritt 9; GPKE Teil 3, Kap. 1.3.3.2). 17120 erhält sie nur weitergeleitet.
            nummer = schrittnummer(z)
            if (quelle not in (z["reaktion"] or "") and nummer and not z["aktion"].startswith("Antwort") and any(
                    q["von"] == z["von"] and q["an"] == z["an"] and n[0] < nummer[0] for q, n in direkt)
                    or (quelle, z["pid"]) in KEINE_ANTWORT):
                schritt["spaeter"] = True
        schritte.append(schritt)

    if starts:
        start = min(starts, key=reihenfolge)
        for z in sorted(ablauf, key=reihenfolge):
            genannt = re.findall(r"\b\d{5}\b", z["reaktion"] or "")
            if quelle in genannt:
                ergaenze(z, f"Anwendungsübersicht: Reaktion auf {quelle}")
                continue
            # Antwort auf eine *andere* Nachricht des Diagramms — gehört nicht in diese Kette
            if genannt:
                continue
            # „… aufgrund fehlender Antwort" (55007, 55013, 55607 in Schritt 3) entfällt, wenn geantwortet wurde
            if "fehlender Antwort" in z["aktion"] and zeile["aktion"].startswith("Antwort"):
                continue
            if folgt_auf(z, start):
                ergaenze(z, f"Anwendungsübersicht: {z['bezug']}" + (f", Schritt {z['schritt']}" if z["schritt"] else ""))

    for folge_seq, beleg, ausloeser in GPKE_FOLGEN.get(seq, []):
        if not ("start" in ausloeser and starts or "bestaetigung" in ausloeser and ist_bestaetigung):
            continue
        beteiligte = {r for z in ablauf for r in (z["von"], z["an"])}
        lf = next((r for r in LF_IST.get(seq, ()) if r in beteiligte), "")
        for z in sorted(nach_seq.get(folge_seq, []), key=reihenfolge):
            if z["ahb"] == zeile["ahb"] and z["schritt"] == "1":
                ergaenze(z, beleg, lf, True)

    if not schritte:
        return None
    sparten = set().union(*(z["sparten"] for z in zeilen))
    return {
        "seq": seq, "prozess": zeile["prozess"],
        # Ablauf nur einer Sparte (17102: „Geschäftsdatenanfrage“ Strom, „… vom LF an NB“ Gas)
        **({"sparte": min(sparten).capitalize()} if len(sparten) == 1 else {}),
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

    nummern = {p: [(formate[p], k, bgm_codes(e)) for k in eigene_nummern(e, formate[p])]
               for p, e in meta.items() if p in formate}
    # Eine Antwort läuft in Gegenrichtung; ohne Hinweis im AHB ist nur sie gemeint (RFF+TN: „aus Anfragenachricht“)
    herkuenfte = {p: [(*nummer, codes, not herkunft(i))
                      for i in meta[p]["instanzen"] for nummer, codes in herkunft(i, formate[p]).items()]
                  for p in nummern}

    ketten: dict[str, dict] = {}
    for quelle, gruppen in je_quelle.items():
        ablaeufe = [a for g in gruppen.values() if (a := baue_ablauf(g, nach_seq, meta, nummern, herkuenfte))]
        if not ablaeufe:
            continue
        ziele: dict[str, dict] = {}
        for ziel in dict.fromkeys(s["pid"] for a in ablaeufe for s in a["schritte"]):
            codes, hat_bis = zeitraum_merkmale(meta[ziel])
            von, nach = (formate[p] for p in (quelle, ziel))
            ziele[ziel] = {"zeitraum": bool(codes), "zeitraumCodes": codes, "zeitraumBis": hat_bis,
                           "felder": feldzuordnung(meta[quelle], meta[ziel], nach, von != nach)}
            if verweise := bezuege(meta[quelle], von, meta[ziel], nach):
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
             "// der Prüfidentifikatoren, den GPKE-Auslösern und der AHB-Datenbasis.\n",
        nachsatz="if (typeof module !== 'undefined') module.exports = prozessketten;\n")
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
