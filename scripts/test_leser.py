#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_leser.py — Tests der Leser, aus denen die Zwischendaten entstehen (Audit CQ-05).

Ohne BDEW-Dokumente: Die Tests bauen kleine DOCX-Tabellen in den Layouts der AHB
(klassisch mit Tabstops, verschachtelt, Pakettabelle) und prüfen genau die Fälle,
an denen die Leser in der Vergangenheit Fehler hatten:

  T1  klassisches Layout: Codes und Ausdrücke in den richtigen Prüf-ID-Spalten
  T2  Seitenumbruch mitten in einer Bedingungszelle (REMADV [537])
  T3  über den Zeilenumbruch getrennter Codewert („GABi-" + „RLMmT")
  T4  verschachteltes Layout: Code- und Namensspalte, Gruppenstatus
  T5  Pakettabelle: Voraussetzung und aneinandergereihte Bedingungstexte
  T6  ahb_form_meta mit Stellenangabe: wiederholtes DE (zweites C556) bleibt getrennt
  T7  ahb_form_meta ohne Stellenangabe: derselbe Code erneut = neues Vorkommen
  T8  ahb_form_meta: über zwei Zeilen umbrochener Gruppenausdruck
  T9  extrahiere_alle: Zwischendaten mit Vorrang werden nicht überschrieben
  T10 ahb_form_meta ohne Stellenangabe: Stellen aus dem MIG-Aufbau (N-01)
  T11 Vorrang gegen Tabellenfassung: nur eine jüngere Fehlerkorrektur ersetzt (N-01)

Aufruf:  python3 scripts/test_leser.py   (Exit 0 = alles grün)
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(WURZEL / "werkzeuge"))
sys.path.insert(0, str(WURZEL / "scripts"))

try:
    import docx
    from docx.enum.text import WD_TAB_ALIGNMENT
    from docx.shared import Emu
except ImportError:  # pragma: no cover
    # In CI (GitHub Actions setzt CI=true) sind die Pakete installiert; fehlen sie dort,
    # ist das ein Fehler und kein stilles Überspringen (Audit N-02).
    print("python-docx fehlt (pip install -r werkzeuge/requirements.txt) — Lesertests "
          + ("nicht ausführbar" if os.environ.get("CI") else "übersprungen"))
    sys.exit(1 if os.environ.get("CI") else 0)

import ahb_form_meta  # noqa: E402
import extrahiere_alle  # noqa: E402
import lies_pakete  # noqa: E402
import nested_ahb_reader  # noqa: E402
import spiegel  # noqa: E402
import tabs_ahb_reader  # noqa: E402
from baue_form_meta import als_zeilenformat  # noqa: E402

gesamt = fehler = 0


def ok(bedingung: bool, text: str) -> None:
    global gesamt, fehler
    gesamt += 1
    if not bedingung:
        fehler += 1
    print(("  OK  " if bedingung else " FAIL ") + text)


# ---------------------------------------------------------------- Hilfen DOCX
NAME_TAB = 400_000          # Bezeichnungsspalte (EMU)
SPALTEN = [2_000_000, 2_600_000]   # zwei Prüf-ID-Spalten


def absatz(zelle, text: str, tabs: list[int], erster: bool = False):
    p = zelle.paragraphs[0] if erster else zelle.add_paragraph()
    for t in tabs:
        p.paragraph_format.tab_stops.add_tab_stop(Emu(t), WD_TAB_ALIGNMENT.LEFT)
    p.add_run(text)
    return p


def tabs_dokument(pfad: Path) -> None:
    d = docx.Document()
    t = d.add_table(rows=0, cols=3)
    kopf = t.add_row().cells
    kopf[0].text = "EDIFACT Struktur"
    absatz(kopf[1], "Beschreibung\tAnmeldung\tAbmeldung", SPALTEN, erster=True)
    absatz(kopf[1], "Prüfidentifikator\t11001\t11002", SPALTEN)
    kopf[2].text = "Bedingung"

    def zeile(struktur: str, inhalt: list[tuple[str, list[int]]], bedingung: str = ""):
        z = t.add_row().cells
        z[0].text = struktur
        for k, (text, tabs) in enumerate(inhalt):
            absatz(z[1], text, tabs, erster=(k == 0))
        z[2].text = bedingung

    zeile("Nachrichten-Kopfsegment", [])
    zeile("UNH\t00001", [("\tMuss\tMuss", [NAME_TAB] + SPALTEN)])
    zeile("BGM\t00002", [("\tMuss\tMuss", [NAME_TAB] + SPALTEN)])
    zeile("BGM\t1001", [("E01\tAnmeldung\tX\t", [NAME_TAB] + SPALTEN),
                        ("E02\tAbmeldung\t\tX [1]", [NAME_TAB] + SPALTEN)],
          "[1] Wenn die Abmeldung zum Monats-")
    # Seitenumbruch: Folgezeile trägt nur den Rest der Bedingung
    zeile("", [], "ende erfolgt")
    zeile("Referenzen", [])
    zeile("SG1\tRFF\t00003", [("\tMuss\tMuss", [NAME_TAB] + SPALTEN)])
    zeile("SG1\tRFF\t1153", [("GABi-\tBilanzkreis\tX\tX", [NAME_TAB] + SPALTEN),
                             ("RLMmT", [NAME_TAB] + SPALTEN)])
    d.save(str(pfad))


def nested_dokument(pfad: Path) -> None:
    d = docx.Document()
    t = d.add_table(rows=0, cols=3)

    def innen(zelle, zeilen: list[list[str]]):
        zelle.text = ""
        it = zelle.add_table(rows=0, cols=len(zeilen[0]))
        for werte in zeilen:
            r = it.add_row().cells
            for c, w in zip(r, werte):
                c.text = w

    kopf = t.add_row().cells
    innen(kopf[0], [["EDIFACT Struktur"]])
    innen(kopf[1], [["Beschreibung", "Lieferbeginn", "Lieferende"],
                    ["Kommunikation von", "NB an LF", "LF an NB"],
                    ["Prüfidentifikator", "22001", "22002"]])
    kopf[2].text = "Bedingung"

    z = t.add_row().cells
    z[0].text = "Vorgang"
    z = t.add_row().cells
    z[0].text = "SG4"
    innen(z[1], [["", "Muss", "Kann"]])
    z = t.add_row().cells
    innen(z[0], [["SG4", "IDE", "00010"]])
    innen(z[1], [["", "Muss", "Muss"]])
    z = t.add_row().cells
    innen(z[0], [["SG4", "IDE", "7495"]])
    innen(z[1], [["24", "Vorgang", "X", "X [5]"]])
    z[2].text = "[5] Wenn vorhanden"
    d.save(str(pfad))


# ---------------------------------------------------------------- Tests
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)

    print("T1–T3 klassisches Layout (tabs_ahb_reader)")
    tabs_dokument(tmp / "tabs.docx")
    erg = tabs_ahb_reader.read_document(tmp / "tabs.docx")
    ok(set(erg) == {"11001", "11002"}, f"beide Prüf-IDs gelesen ({sorted(erg)})")
    a = erg.get("11001", {"lines": [], "meta": {}})
    b = erg.get("11002", {"lines": [], "meta": {}})
    ok(a["meta"].get("description") == "Anmeldung" and b["meta"].get("description") == "Abmeldung",
       "Beschreibung je Prüf-ID")
    codes_a = [z["value_pool_entry"] for z in a["lines"] if z["data_element"] == "1001"]
    codes_b = [z["value_pool_entry"] for z in b["lines"] if z["data_element"] == "1001"]
    ok(codes_a == ["E01"] and codes_b == ["E02"], f"Codes in der richtigen Spalte ({codes_a} / {codes_b})")
    e02 = next((z for z in b["lines"] if z["value_pool_entry"] == "E02"), {})
    ok(e02.get("ahb_expression") == "X [1]" and e02.get("name") == "Abmeldung", "Ausdruck und Name zu E02")
    ok("Monats-\nende erfolgt" in e02.get("conditions", ""),
       f"T2 Seitenumbruch: Bedingungsrest angehängt ({e02.get('conditions')!r})")
    ok(all(z["section_name"] == "Nachrichten-Kopfsegment" for z in a["lines"] if z["segment_code"] == "BGM"),
       "Abschnittsname übernommen")
    ok(next((z["segment_id"] for z in a["lines"] if z["data_element"] == "1001"), None) == "00002",
       "Datenelement erbt die Segment-ID")
    rff = next((z for z in a["lines"] if z["data_element"] == "1153"), {})
    ok(rff.get("value_pool_entry") == "GABi-RLMmT",
       f"T3 umbrochener Code zusammengesetzt ({rff.get('value_pool_entry')!r})")
    ok(rff.get("segment_group_key") == "SG1", "Segmentgruppe zum Datenelement")

    print("T4 verschachteltes Layout (nested_ahb_reader)")
    nested_dokument(tmp / "nested.docx")
    erg = nested_ahb_reader.read_document(tmp / "nested.docx")
    ok(set(erg) == {"22001", "22002"}, f"beide Prüf-IDs gelesen ({sorted(erg)})")
    c = erg.get("22001", {"lines": [], "meta": {}})
    e = erg.get("22002", {"lines": [], "meta": {}})
    ok(c["meta"].get("direction") == "NB an LF" and e["meta"].get("direction") == "LF an NB",
       "Kommunikationsrichtung je Prüf-ID")
    sg = [z for z in e["lines"] if z["segment_code"] is None and z["segment_group_key"] == "SG4"]
    ok(len(sg) == 1 and sg[0]["ahb_expression"] == "Kann", "Gruppenstatus SG4 je Prüf-ID")
    code = next((z for z in e["lines"] if z["data_element"] == "7495"), {})
    ok(code.get("value_pool_entry") == "24" and code.get("name") == "Vorgang"
       and code.get("ahb_expression") == "X [5]", f"Code-, Namens- und Ausdrucksspalte ({code})")
    ok(code.get("section_name") == "Vorgang" and code.get("segment_id") == "00010",
       "Abschnitt und geerbte Segment-ID")

    print("T5 Paketdefinitionen (lies_pakete)")
    pk = lies_pakete.pakete_aus({"pakete": {"1P": "--", "2P": "[301] ⊻ [315]"},
                                 "paket_texte": {"1P": "Hinweis: Standardpaket", "2P": "[301] Wenn A\n[315] Wenn B"}})
    ok(pk == {"1": {"voraussetzung": "", "text": "Hinweis: Standardpaket"},
              "2": {"voraussetzung": "[301] ⊻ [315]", "text": "[301] Wenn A\n[315] Wenn B"}},
       f"Voraussetzung („--“ = keine) und Texte ({pk})")
    ok(lies_pakete.pakete_aus({"pakete": {}}) is None and lies_pakete.pakete_aus({"pakete": {}, "paket_texte": {}}) == {},
       "ohne PDF-Stand unverändert, AHB ohne Pakete leer")
    ok(lies_pakete.quellname({"format": "UTILMD", "version": "2.2", "stand_mig": "S2.2"}) == "AHB UTILMD S2.2"
       and lies_pakete.quellname({"format": "ORDERS", "version": "1.1b", "stand_mig": "1.4c"}) == "AHB ORDERS 1.1b",
       "Quellenangabe")

    # ------------------------------------------------------------ ahb_form_meta
    def meta_aus(zeilen: list[dict]) -> list[dict]:
        ordner = tmp / "meta"
        ordner.mkdir(exist_ok=True)
        for f in ordner.glob("*.json"):
            f.unlink()
        daten = {"meta": {"pruefidentifikator": "99001", "description": "Test"}, "lines": zeilen}
        (ordner / "99001.json").write_text(json.dumps(als_zeilenformat(daten)), encoding="utf-8", newline="\n")
        return ahb_form_meta.sammle(str(ordner))["99001"]["instanzen"]

    def z(seg, de, code, expr, stelle=None, sg="SG4", name=""):
        zeile = {"segment_code": seg, "segment_group_key": sg, "data_element": de,
                 "value_pool_entry": code, "ahb_expression": expr, "name": name,
                 "section_name": "Vorgang", "conditions": "", "segment_id": "00035"}
        if stelle is not None:
            zeile["stelle"] = stelle
        return zeile

    print("T6 ahb_form_meta mit Stellenangabe")
    sts = [z("STS", None, None, "Muss"),
           z("STS", "9015", "7", "X", [0, 0]),
           z("STS", "9013", "E01", "X", [2, 0]), z("STS", "9013", "E03", "X", [2, 0]),
           z("STS", "9013", "ZW6", "X", [3, 0]), z("STS", "9013", "ZAP", "X [519]", [3, 0]),
           z("STS", "9013", "E01", "S [9P0..1]", [4, 0])]
    inst = [i for i in meta_aus(sts) if i["seg"] == "STS"]
    des = inst[0]["des"] if inst else []
    stellen = [(d["de"], d.get("pos"), [c[0] for c in d["codes"]]) for d in des]
    ok(stellen == [("9015", 0, ["7"]), ("9013", 2, ["E01", "E03"]), ("9013", 3, ["ZW6", "ZAP"]),
                   ("9013", 4, ["E01"])], f"drei C556-Vorkommen getrennt nach Stelle ({stellen})")
    cav = [z("CAV", None, None, "Muss", sg="SG10"),
           z("CAV", "7111", "Z91", "X", [0, 0], sg="SG10"),
           z("CAV", "1131", None, "X", [0, 1], sg="SG10", name="MP-ID"),
           z("CAV", "7110", "Z39", "X", [0, 3], sg="SG10"),
           z("CAV", "7110", "Z19", "X", [0, 4], sg="SG10")]
    des = next((i["des"] for i in meta_aus(cav) if i["seg"] == "CAV"), [])
    ok([(d["de"], d.get("pos"), d.get("sub")) for d in des]
       == [("7111", 0, 0), ("1131", 0, 1), ("7110", 0, 3), ("7110", 0, 4)],
       "CAV: Komponenten-Stellen aus den Zwischendaten übernommen")

    print("T7 ahb_form_meta ohne Stellenangabe")
    ohne = [dict(x) for x in sts]
    for x in ohne:
        x.pop("stelle", None)
    des = next((i["des"] for i in meta_aus(ohne) if i["seg"] == "STS"), [])
    ok([[c[0] for c in d["codes"]] for d in des if d["de"] == "9013"][-1:] == [["E01"]],
       "erneuter Code E01 eröffnet ein neues Vorkommen")
    ok(not any("pos" in d for d in des),
       "STS ohne Stellenangabe bleibt ohne pos (teile_sts_positionen ordnet zu)")

    print("T8 umbrochener Gruppenausdruck")
    gruppe = [{"segment_code": None, "segment_group_key": "SG7", "data_element": None,
               "value_pool_entry": None, "ahb_expression": "Muss [517] ⊻", "name": "",
               "section_name": "Zahlung", "conditions": ""},
              {"segment_code": None, "segment_group_key": "SG7", "data_element": None,
               "value_pool_entry": None, "ahb_expression": "[518]", "name": "",
               "section_name": "Zahlung", "conditions": ""},
              z("DOC", None, None, "Muss", sg="SG7")]
    inst = next((i for i in meta_aus(gruppe) if i["seg"] == "DOC"), {})
    ok(inst.get("sgExpr") == "Muss [517] ⊻ [518]", f"Gruppenausdruck zusammengesetzt ({inst.get('sgExpr')!r})")

    print("T9 Vorrang der Zwischendaten")
    datei = tmp / "vorrang.json"
    datei.write_text(json.dumps({"meta": {"vorrang": True}, "lines": []}), encoding="utf-8", newline="\n")
    ok(extrahiere_alle.hat_vorrang(datei), "meta.vorrang erkannt")
    datei.write_text(json.dumps({"meta": {}, "lines": []}), encoding="utf-8", newline="\n")
    ok(not extrahiere_alle.hat_vorrang(datei), "ohne Vorrang überschreibbar")
    ok(not extrahiere_alle.hat_vorrang(tmp / "fehlt.json"), "fehlende Datei: kein Vorrang")

    print("T10 Stellen aus dem MIG-Aufbau ohne Stellenangabe")
    cav_ohne = [dict(x) for x in cav]
    for x in cav_ohne:
        x.pop("stelle", None)
    des = next((i["des"] for i in meta_aus(cav_ohne) if i["seg"] == "CAV"), [])
    ok([(d["de"], d.get("pos"), d.get("sub")) for d in des]
       == [("7111", 0, 0), ("1131", 0, 1), ("7110", 0, 3), ("7110", 0, 4)],
       f"CAV: Stellen aus mig-aufbau.js ({[(d['de'], d.get('pos'), d.get('sub')) for d in des]})")
    dtm = [z("DTM", None, None, "Muss"), z("DTM", "2005", "137", "X"), z("DTM", "2380", None, "X"),
           z("DTM", "2379", "303", "X")]
    des = next((i["des"] for i in meta_aus(dtm) if i["seg"] == "DTM"), [])
    ok([(d["de"], d.get("pos"), d.get("sub")) for d in des] == [("2005", 0, 0), ("2380", 0, 1), ("2379", 0, 2)],
       "DTM: Stellen aus mig-aufbau.js")

print("T11 Vorrang gegen Tabellenfassung")
xoxx = "AHB_UTILMD_S2.2_20261119_99991231_20261119_xoxx_12362.docx"
neuer = "AHB_UTILMD_S2.2_20261119_99991231_20270115_xoxx_12999.docx"
ooox = "AHB_ORDCHG_1.1_20261001_99991231_20261001_ooox_12179.docx"
strukt = "UTILMD AHB Strom 2.2 Fehlerkorrektur Stand 19.11.2026"
ok(spiegel.fassung(xoxx) == ("20261119", False) and spiegel.fassung(ooox) == ("", False)
   and spiegel.fassung(strukt) == ("20261119", True), "Stand aus Dateiname bzw. „Stand TT.MM.JJJJ“")
ok(not spiegel.tabellenfassung_gilt(xoxx, strukt), "gleich alte Fehlerkorrektur ersetzt nicht")
ok(not spiegel.tabellenfassung_gilt(ooox, "ORDCHG AHB 1.1 Stand 01.04.2026"), "reguläre Fassung ersetzt nicht")
ok(spiegel.tabellenfassung_gilt(neuer, strukt), "jüngere Fehlerkorrektur ersetzt")
ok(spiegel.tabellenfassung_gilt(xoxx, xoxx) and spiegel.tabellenfassung_gilt(xoxx, None),
   "ohne strukturierte Fassung gilt die Tabellenfassung")
bisher = spiegel.herkunft({"quelle": strukt, "vorrang": True})
ok(spiegel.behalte_vorrang(spiegel.herkunft({"quelle": xoxx}), bisher), "Formular-Meta: Vorrang bleibt")
ok(not spiegel.behalte_vorrang(spiegel.herkunft({"quelle": neuer}), bisher), "Formular-Meta: Korrektur gilt")
ok(not spiegel.behalte_vorrang(spiegel.herkunft({"quelle": strukt, "vorrang": True}), bisher),
   "Formular-Meta: neue Zwischendaten gelten")

print("T12 Zulässige Codes: AHB-Ausdruck als Menge")
import baue_erlaubte_codes as ec  # noqa: E402

M = {nr: frozenset(codes) for nr, codes in {40: "AB", 41: "BC", 42: "D"}.items()}


def menge(ausdruck):
    codes, _ = ec.menge_des_ausdrucks(ausdruck, M)
    return None if codes is None else "".join(sorted(codes))


for ausdruck, soll in [("X [40]", "AB"), ("X [941] ∧ [40]", "AB"), ("X [40] ∧ [41]", "B"), ("X [40] [41]", "B"),
                       ("X [40] ⊻ [42]", "ABD"), ("X [40] ∨ [99]", None), ("X", None), ("X [1P0..1]", None),
                       ("X [42] ∧ ([40] ⊻ [41])", ""), ("X ([6] ∧ [40]) ⊻ ([7] ∧ [41])", "ABC"),
                       ("X ([942] [42] ∧ ([67] ⊻ [68])) ⊻ [40]", "ABD"), ("M [40] S [42]", "ABD"),
                       ("X [UB1] ∧ [40]", "AB")]:
    ok(menge(ausdruck) == soll, f"{ausdruck}: {soll if soll is not None else 'keine Einschränkung'}")
for falsch in ("X ([40]", "X [40] ∧", "X [40] ? [41]"):
    try:
        ec.menge_des_ausdrucks(falsch, M)
        ok(False, f"{falsch}: Fehler erwartet")
    except ec.AusdruckFehler:
        ok(True, f"{falsch}: als fehlerhaft erkannt")
ok(ec.befristung("auslaufend – Nur GPKE: Nur anzuwenden für Leistungszeiträume bis einschließlich 31.12.2022")
   == {"bis": "20221231", "nur": "GPKE"}, "Befristung mit Prozess")
ok(ec.befristung("nur für Zeiträume (Messperiode) bis einschließlich 01.01.2024, 00:00 Uhr anwendbar.") == {"bis": "20240101"}
   and ec.befristung("Wirkleistung") is None, "Befristung ohne Prozess, Text ohne Frist")

print("T13 Auswahl der PDF und Manifest für BDEW_Reader")
import lies_bdew_pdf as bp  # noqa: E402

for name, soll in [("AHB_UTILMD_S2.2_20261119_99991231_20261119_xoxo_12361.pdf", "UTILMD_AHB_Strom_2_2_Fehlerkorrektur_20261119.pdf"),
                   ("MIG_UTILMD_G1.1_20260401_20260930_20251211_oxoo_12021.pdf", "UTILMD_MIG_Gas_1_1_ausserordentliche_20251211.pdf"),
                   ("MIG_INVOIC_2.8e_20251001_99991231_20251001_oooo_11590.pdf", "INVOIC_MIG_2_8e_20251001.pdf"),
                   ("EBD_4.3_20261119_99991231_20261119_xoxo_12369.pdf", "EBD_4.3_20261119_99991231_20261119_xoxo_12369.pdf")]:
    ok(bp.dokumentname(name) == soll, f"Dokumentname {soll}")
with tempfile.TemporaryDirectory() as t:
    alt_spiegel, spiegel.SPIEGEL = spiegel.SPIEGEL, Path(t)
    for fv, namen in {"FV2604": ["AHB_ORDERS_1.1a_20260401_20260930_20260401_oooo_11932.pdf",
                                 "anwendungsbersichtderprfidentifikatoren_3.3_20260629_20260930_20260629_xoxo_12257.pdf"],
                      "FV2610": ["AHB_ORDERS_1.1b_20261001_99991231_20261001_oooo_12185.pdf",
                                 "AHB_ORDERS_1.1b_20261119_99991231_20261119_xoxo_12346.pdf",
                                 "AHB_ORDERS_1.1b_20261119_99991231_20261119_xoxx_12347.docx",
                                 "AHB_UTILTS_1.1_20261001_99991231_20261001_ooox_12231.docx",
                                 "AHB_APERAK_1.1_20261001_99991231_20261001_oooo_12371.pdf",
                                 "AHB_APERAK_1.1_20270201_99991231_20270201_xoxx_12999.docx",
                                 "anwendungsbersichtderprfidentifikatoren_4.0_20261119_99991231_20261119_xoxo_12349.pdf",
                                 "codelistederstandardlastprofile_1.1_20151001_99991231_20150522_xoxo_9089.pdf",
                                 "codelistederstandardlastprofile_1.1_20151001_99991231_20151001_oooo_9092.pdf",
                                 "regelungen_1.1_20251001_99991231_20251001_oooo_11563.pdf"]}.items():
        (Path(t) / fv).mkdir()
        for n in namen:
            (Path(t) / fv / n).write_bytes(n.encode())
    manifest = bp.baue_manifest()["formatstaende"]
    abweichend = bp.abweichende_fassungen()
    spiegel.SPIEGEL = alt_spiegel
ok([(d["art"], d["name"].rsplit("_", 1)[1]) for d in manifest["FV2610"]["dokumente"]]
   == [("ahb", "20261001.pdf"), ("ahb", "20261119.pdf"), ("pid", "12349.pdf"), ("codeliste", "9089.pdf")],
   "je Dokument die maßgebliche Fassung, Fehlerkorrektur vor höherer fileId, fremde Dokumente nicht")
ok(manifest["FV2604"]["ebd_je_schritt_aus"] == "FV2610" and "ebd_je_schritt_aus" not in manifest["FV2610"],
   "Anwendungsübersicht 3.3: EBD je Prozessschritt aus dem nächsten Formatstand")
ok(len(abweichend) == 2 and "AHB_APERAK: DOCX 1.1 Stand 20270201" in abweichend[0] and "AHB_UTILTS: kein PDF" in abweichend[1],
   "Hinweis, wenn PDF und DOCX nicht dieselbe Fassung sind")

# ---------------------------------------------------------------- Ablage der Zwischendaten
print("T14 Ablage der Zwischendaten")
import contextlib  # noqa: E402
import io  # noqa: E402

import zwischendaten as zd  # noqa: E402

for quelle, soll in [("UTILMD AHB Strom 2.2 Fehlerkorrektur Stand 19.11.2026", "UTILMD_STROM"),
                     ("AHB_UTILMD_G1.2_20261119_99991231_20261119_xoxx_12358.docx", "UTILMD_GAS"),
                     ("AHB_ORDERS_1.1b_20261119_99991231_20261119_xoxx_12347.docx", "ORDERS"),
                     ("COMDIS AHB 1.0h Stand 01.10.2025", "COMDIS"), ("unbekannt.docx", None)]:
    ok(zd.formatname(quelle) == soll, f"Format aus der Quelle: {soll}")
with tempfile.TemporaryDirectory() as t:
    alt_ordner, zd.ORDNER = zd.ORDNER, Path(t)
    for name, inhalt in {"FV2610/55001.json": {"meta": {"quelle": "UTILMD AHB Strom 2.2 Stand 01.04.2026"}},
                         "FV2610/17001.json": {"meta": {"quelle": "ORDERS AHB 1.1b Stand 01.04.2026"}},
                         "FV2610/99999.json": {"meta": {}}, "mig/FV2610/UTILMD_GAS.json": {}, "mig/FV2610/APERAK.json": {},
                         "mig_dokument/FV2610/ORDERS.json": {}, "ebd/FV2610.json": {}, "codelisten/FV2604.json": {},
                         "sts_struktur.json": {}}.items():
        (Path(t) / name).parent.mkdir(parents=True, exist_ok=True)
        (Path(t) / name).write_text(json.dumps(inhalt), encoding="utf-8", newline="\n")
    ausgabe = io.StringIO()
    with contextlib.redirect_stdout(ausgabe):
        anzahl, danach = zd.stelle_um(), zd.stelle_um()
    dateien = sorted(p.relative_to(t).as_posix() for p in Path(t).rglob("*.json"))
    ok(dateien == ["FV2604/Codelisten/codelisten.json", "FV2610/99999.json", "FV2610/Bestellvorgang/ORDERS/ahb/17001.json",
                   "FV2610/Bestellvorgang/ORDERS/mig_dokument.json", "FV2610/Codelisten/EBD/ebd.json",
                   "FV2610/Servicenachrichten/APERAK/mig.json", "FV2610/Stammdaten/UTILMD/Gas/mig.json",
                   "FV2610/Stammdaten/UTILMD/Strom/ahb/55001.json", "sts_struktur.json"],
       "früherer Bestand umgestellt, nicht Zuzuordnendes bleibt")
    ok((anzahl, danach) == (7, 0) and "FV2610/99999.json" in ausgabe.getvalue(), "Umstellung wiederholbar, Rest wird genannt")
    ok(not (Path(t) / "mig").exists() and not (Path(t) / "ebd").exists(), "leere frühere Ordner entfallen")
    ok([p.stem for p in zd.pruefi_dateien("FV2610")] == ["17001", "55001"], "Prüf-IDs über alle Nachrichten sortiert")
    ok(zd.pruefi_datei("FV2610", "55001").parent.parent.name == "Strom" and zd.pruefi_datei("FV2610", "55002") is None,
       "Prüf-ID bei jeder Nachricht gefunden")
    ok(list(zd.mig_dateien("FV2610")) == ["APERAK", "UTILMD_GAS"], "MIG je Format")
    ok(zd.neue_pruefi_datei("FV2610", "AHB_REMADV_1.0a_x.docx", "33001").relative_to(t).as_posix()
       == "FV2610/Rechnungsstellung/REMADV/ahb/33001.json", "Ort einer neuen Prüf-ID")
    zd.ORDNER = alt_ordner

# ---------------------------------------------------------------- EBD-Dokument
print("T15 Entscheidungsbäume und Codelisten (baue_ebd_daten)")
import baue_ebd_daten as bed  # noqa: E402


def ergebnis(antwort, folge=None, code=None, hinweis=""):
    return {"ergebnis": antwort, "folge": folge, "code": code, "hinweis": hinweis}


ebds, pfade = bed.baue({"ebd": {
    "E_0004": {"name": "Abgleichen", "rolle": "NB, entspricht NB der Sparte Strom", "text": ["* Alle Prüfungen …"], "schritte": [
        {"nr": "1", "frage": "Abo?", "ergebnisse": [ergebnis("nein", code="A01", hinweis="Cluster: Ablehnung Kein Abo"), ergebnis("ja", "6")]},
        {"nr": "6*", "frage": "Gebiet gleich?", "ergebnisse": [ergebnis("nein", code="A06", hinweis="Cluster: Ablehnung Daten")]},
        {"nr": "6*", "frage": "Bilanzkreis gleich?", "ergebnisse": [ergebnis("nein", code="A06", hinweis="Cluster: Ablehnung Daten")]}]},
    "E_0528": {"name": "Prüfen", "rolle": "", "text": ["Es ist das EBD E_0527 zu nutzen."], "schritte": []},
    "E_2017": {"name": "Ohne", "rolle": "", "text": ["Derzeit ist kein Entscheidungsbaum notwendig."], "schritte": []}},
    "codelisten": {
        "G_0005": {"name": "Ablehnung", "text": ["Hinweis: zuerst A03."], "eintraege": [
            {"Code": "E17", "Nutzung": "X [7]", "Bedingung": "[7] Wenn", "Name": "Ablehnung Frist"},
            {"Code": "14", "Nutzung": "O", "Bedingung": "--", "Name": "Unbekannt"}, {"Code": "14", "Nutzung": "O", "Name": "Zweites Kapitel"}]},
        "G_0088": {"name": "Storno", "eintraege": [], "text": ["Es ist die Codeliste G_0079 zu nutzen."]}}})
ok(ebds["E_0004"] == {"titel": "Abgleichen", "rolle": "NB", "codes": {"A01": {"cluster": "Ablehnung", "text": "Kein Abo"},
                                                                     "A06": {"cluster": "Ablehnung", "text": "Daten"}}},
   "Antwortcodes mit Cluster, gleicher Hinweis nur einmal, Rolle ohne Zusatz")
ok(pfade == {"E_0004": {"schritte": {"1": "Abo?", "6*": "Gebiet gleich? Bilanzkreis gleich?"},
                        "verzweigungen": {"1": [[False, "", "A01"], [True, "6*", ""]], "6*": [[False, "", "A06"]]},
                        "bedingungen": {"A01": [["1", False]], "A06": [["1", True], ["6*", False]]}}},
   "Schritt mit Stern: ein Schritt mit allen Fragen, Folgeschritt „6“ führt dorthin")
ok(ebds["E_0528"]["verweistAuf"] == "E_0527" and ebds["G_0088"]["alias"] == "G_0079" and "E_2017" not in ebds,
   "Verweise aufgelöst, Kapitel ohne Baum entfallen")
ok(ebds["G_0005"] == {"titel": "Ablehnung", "rolle": "", "hinweis": "Hinweis: zuerst A03.", "codes": {
    "E17": {"cluster": "Ablehnung", "text": "Ablehnung Frist", "nutzung": "X [7]", "bedingung": "[7] Wenn"},
    "14": {"cluster": "", "text": "Unbekannt", "nutzung": "O"}}}, "Codeliste mit Nutzung, Bedingung und Hinweis")
ok(bed.notwendige_antworten("1", {"1": [(True, "2", ""), (False, "2", "")], "2": [(True, "", "A1")]}) == {"A1": [["2", True]]},
   "zwingend ist nur, was auf jedem Weg liegt")

# ---------------------------------------------------------------- Servicenachrichten
print("T16 APERAK und CONTRL aus den Zwischendaten (service_ahb)")
import korrigiere_service_bedingungen as ksb  # noqa: E402
import lies_aperak_ahb  # noqa: E402
import lies_contrl_ahb  # noqa: E402
import lies_contrl_fehlercodes  # noqa: E402
import service_ahb  # noqa: E402


def zeile(art, status="", **k):
    return {"art": art, "seite": 1, **k, "status": status}


def segment(sg, seg, status, *des, gruppe=None):
    """Zeilen eines Segments; des: (DE, Code, Text, Status), ohne DE = weiterer Code."""
    ergebnis = [zeile("abschnitt", abschnitt=f"Abschnitt {seg}")]
    if sg:
        ergebnis.append(zeile("segmentgruppe", gruppe or "", gruppe=sg))
    ergebnis.append(zeile("segment", status, gruppe=sg, segment=seg))
    de = ""
    for d, code, text, st in des:
        de = d or de
        ergebnis.append(zeile("datenelement" if d else "code", st, segment=seg, de=de, beschreibung=text,
                              **({"code": code} if code else {})))
    return ergebnis


fehlermeldung = {"name": "Fehlermeldung", "zeilen": [
    *segment("SG4", "ERC", "Muss", ("9321", "Z29", "Angabe fehlt", "X"), ("", "Z10", "ID unbekannt", "X [500]"), gruppe="Muss"),
    *segment("SG5", "RFF", "Muss", ("1153", "TN", "Referenz", "X"), gruppe="Soll [6]"),
    *segment("SG5", "FTX", "Muss [4] ∧ [5]", ("4451", "Z02", "Ortsangabe", "X"))]}
aperak = {"meta": {"quelle": "APERAK AHB 1.1"}, "anwendungsfaelle": [fehlermeldung], "fehlercode_hinweise": [], "bedingungen": {
    "4": "Wenn in dieser SG4, RFF+TN nicht vorhanden.", "5": "Wenn SG4 ERC+Z29 vorhanden.", "500": "Hinweis: Für Folgeprozesse."}}
inst = service_ahb.instanzen(fehlermeldung)
ok([(i["seg"], i["expr"], i["sgExpr"]) for i in inst] == [("ERC", "Muss", "Muss"), ("RFF", "Muss", "Soll [6]"), ("FTX", "Muss [4] ∧ [5]", "Soll [6]")],
   "Gruppenstatus gilt bis zur nächsten Wiederholung der Gruppe")
daten = lies_aperak_ahb.lies(aperak)
ok(daten["mitOrtsangabe"] == ["Z29"] and [c[0] for c in daten["fehlercodes"]] == ["Z10", "Z29"],
   "Pflicht-Ortsangabe aus den Bedingungen am FTX+Z02")

uci = [("0007", "14", "GS1", "X"), ("", "500", "BDEW", "X"), ("0010", "", "Empfänger", "X"), ("0007", "14", "GS1", "X")]
contrl = lies_contrl_ahb.lies({"meta": {"quelle": "CONTRL AHB 1.0"}, "bedingungen": {"9": "Wenn …"},
    "fehlercode_hinweise": [{"code": "26", "text": "Muss der Empfänger …", "seiten": [20]}], "anwendungsfaelle": [
        {"name": "Empfangsbestätigung", "zeilen": segment(None, "UCI", "Muss", *uci, ("0083", "7", "bestätigt", "X"))},
        {"name": "Syntaxfehlermeldung in der Nachricht", "zeilen": [
            *segment(None, "UCI", "Muss", *uci, ("", "500", "BDEW", "X"), ("0083", "4", "zurückgewiesen", "X"), ("0085", "", "Fehler", "S [2]")),
            *segment("SG2", "UCS", "Muss", gruppe="Muss [9]")]}]})
je = {(e["sg"], e["segment"], e["de"]): e["af"] for e in contrl["struktur"]}
ok(je[("SG2", "", "")] == ["", "Muss [9]"] and je[("", "UCI", "0085")] == ["", "S [2]"], "Status je Anwendungsfall, leer wo nicht verwendet")
ok([[(c["code"], c["af"]) for c in e["codes"]] for e in contrl["struktur"] if e["de"] == "0007"]
   == [[("14", [True, True]), ("500", [True, True])], [("14", [True, True]), ("500", [False, True])]],
   "Datenelement zweimal im Segment: Codes je Vorkommen und Anwendungsfall")
ok(contrl["hinweise"] == {"26": ["Muss der Empfänger …"]}, "Hinweis des Fließtexts zum Fehlercode")
ok(lies_contrl_fehlercodes.lies_codelisten({"segmente": [{"segment": "UCI", "elemente": [
    {"id": "S002", "komponenten": [{"id": "0004", "codes": []}]}, {"id": "0085", "codes": [["12", "Ungültig", "…"], ["2", "Syntax", "…"]]}]}]})
   == {"UCI": {"0085": [["2", "Syntax", "…"], ["12", "Ungültig", "…"]]}}, "Codelisten des MIG je Segment")

katalog = ('// alt\nvar aperakBedingungen = {\n  "5": { text: "Wenn alt", art: "voraussetzung", check: {"tag": "ERC", "neg": false} },\n'
           '  "901": { text: "und", art: "format" },\n};\n// Rest\n')
neu, aenderungen = ksb.katalog(katalog, "APERAK", aperak)
ok(aenderungen == {"geändert": ["5"], "ergänzt": ["4", "500"], "entfernt": ["901"]}
   and '"5": { text: "Wenn SG4 ERC+Z29 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "neg": false} },' in neu
   and '"500": { text: "Hinweis: Für Folgeprozesse.", art: "hinweis" },' in neu and neu.endswith("};\n// Rest\n"),
   "Bedingungskatalog nach dem AHB, Prüflogik bleibt")
ok(ksb.katalog(neu, "APERAK", aperak)[0] == neu, "zweiter Lauf ändert nichts")

print(f"LESER: {gesamt - fehler}/{gesamt} OK" if not fehler else f"LESER: {fehler}/{gesamt} FEHLER")
sys.exit(1 if fehler else 0)
