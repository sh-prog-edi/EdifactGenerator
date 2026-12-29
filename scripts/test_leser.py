#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
test_leser.py — Tests der Leser, aus denen die Zwischendaten entstehen (Audit CQ-05).

Ohne BDEW-Dokumente: Die Tests prüfen an kleinen, selbst gebauten Zwischendaten genau die Fälle,
an denen die Leser in der Vergangenheit Fehler hatten:

  T5  Pakettabelle: Voraussetzung und aneinandergereihte Bedingungstexte
  T6  ahb_form_meta mit Stellenangabe: wiederholtes DE (zweites C556) bleibt getrennt
  T7  ahb_form_meta ohne Stellenangabe: derselbe Code erneut = neues Vorkommen
  T8  ahb_form_meta: über zwei Zeilen umbrochener Gruppenausdruck
  T10 ahb_form_meta ohne Stellenangabe: Stellen aus dem MIG-Aufbau (N-01)
  T11 Vorrang gegen Bestände aus Tabellenfassungen: nur ein jüngerer Stand ersetzt (N-01)
  T12 baue_erlaubte_codes: AHB-Ausdruck als Menge
  T13 lies_bdew_pdf: Auswahl der PDF, Manifest, Bericht bei unlesbarem PDF
  T14 Ablage der Zwischendaten
  T15 baue_ebd_daten: Entscheidungsbäume und Codelisten
  T16 APERAK und CONTRL
  T17 MIG-Leser: Ausgabe aus den Zwischendaten, ohne sie bleibt der bisherige Eintrag
  T18 Anwendungsübersicht: Bezeichnungen, Abschnitte ohne Sequenzdiagramm, Folge- und Antwortnachrichten
  T19 Folgenachrichten anderer Nachrichtentypen und ihre Verweise laut AHB-Hinweis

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

import ahb_form_meta  # noqa: E402
import lies_pakete  # noqa: E402
import spiegel  # noqa: E402
from baue_form_meta import als_zeilenformat  # noqa: E402

gesamt = fehler = 0


def ok(bedingung: bool, text: str) -> None:
    global gesamt, fehler
    gesamt += 1
    if not bedingung:
        fehler += 1
    print(("  OK  " if bedingung else " FAIL ") + text)


# ---------------------------------------------------------------- Tests
with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)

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
bisher = spiegel.herkunft({"quelle": strukt, "vorrang": True})
ok(spiegel.behalte_vorrang(spiegel.herkunft({"quelle": xoxx}), bisher), "Formular-Meta: Vorrang bleibt")
ok(not spiegel.behalte_vorrang(spiegel.herkunft({"quelle": neuer}), bisher), "Formular-Meta: Korrektur gilt")
ok(not spiegel.behalte_vorrang(spiegel.herkunft({"quelle": strukt, "vorrang": True}), bisher),
   "Formular-Meta: neue Zwischendaten gelten")

print("T12 Zulässige Codes: AHB-Ausdruck als Menge")
import baue_erlaubte_codes as ec  # noqa: E402

M = {nr: frozenset(codes) for nr, codes in {40: "AB", 41: "BC", 42: "D"}.items()}


def menge(ausdruck):
    codes, formate, _ = ec.menge_des_ausdrucks(ausdruck, M, {957: "n1-n2-n1-n8"})
    return None if codes is None else "".join(sorted(codes)) + "".join(f"|{f}" for f in sorted(formate))


for ausdruck, soll in [("X [40]", "AB"), ("X [941] ∧ [40]", "AB"), ("X [40] ∧ [41]", "B"), ("X [40] [41]", "B"),
                       ("X [40] ⊻ [42]", "ABD"), ("X [40] ∨ [99]", None), ("X", None), ("X [1P0..1]", None),
                       ("X [42] ∧ ([40] ⊻ [41])", ""), ("X ([6] ∧ [40]) ⊻ ([7] ∧ [41])", "ABC"),
                       ("X ([942] [42] ∧ ([67] ⊻ [68])) ⊻ [40]", "ABD"), ("M [40] S [42]", "ABD"),
                       ("X [UB1] ∧ [40]", "AB"), ("X [40] ⊻ [957]", "AB|n1-n2-n1-n8"), ("X [957] ∧ [40]", "AB"),
                       ("X [40] ⊻ [957] ⊻ [6]", None)]:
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
                                 "AHB_APERAK_1.1_20261001_99991231_20261001_oooo_12371.pdf",
                                 "anwendungsbersichtderprfidentifikatoren_4.0_20261119_99991231_20261119_xoxo_12349.pdf",
                                 "codelistederstandardlastprofile_1.1_20151001_99991231_20150522_xoxo_9089.pdf",
                                 "codelistederstandardlastprofile_1.1_20151001_99991231_20151001_oooo_9092.pdf",
                                 "regelungen_1.1_20251001_99991231_20251001_oooo_11563.pdf"]}.items():
        (Path(t) / fv).mkdir()
        for n in namen:
            (Path(t) / fv / n).write_bytes(n.encode())
    manifest = bp.baue_manifest()["formatstaende"]
    spiegel.SPIEGEL = alt_spiegel
ok([(d["art"], d["name"].rsplit("_", 1)[1]) for d in manifest["FV2610"]["dokumente"]]
   == [("ahb", "20261001.pdf"), ("ahb", "20261119.pdf"), ("pid", "12349.pdf"), ("codeliste", "9089.pdf")],
   "je Dokument die maßgebliche Fassung, Fehlerkorrektur vor höherer fileId, fremde Dokumente nicht")
ok(manifest["FV2604"]["ebd_je_schritt_aus"] == "FV2610" and "ebd_je_schritt_aus" not in manifest["FV2610"],
   "Anwendungsübersicht 3.3: EBD je Prozessschritt aus dem nächsten Formatstand")
md = bp.bericht_md({"formatstaende": {}, "dokumente": [
    {"formatstand": fv, "name": n, "ergebnis": e, "befunde": b} for fv, n, e, b in (
        ("FV2604", "a.pdf", "nicht lesbar", ["a.pdf: nicht lesbar (PdfiumError: …)"]), ("FV2610", "a.pdf", "nicht lesbar", []),
        ("FV2610", "b.pdf", "Befunde", ["S. 3: …"]), ("FV2610", "c.pdf", "in Ordnung", []))]}, "0.24.0")
ok(md.startswith("## PDF nicht lesbar — Daten bleiben auf dem bisherigen Stand\n\n* a.pdf") and md.count("a.pdf\n") == 1
   and "b.pdf: Befunde" in md and "c.pdf" not in md, "unlesbares PDF steht oben im Bericht, einmal je Dokument")

reg = [{"stand": "202610", "format": "IFTSTA", "sparte": "", "pruefis": ["21000", "21001"]},
       {"stand": "202610", "format": "UTILMD", "sparte": "Gas", "pruefis": [str(44000 + i) for i in range(40)]},
       {"stand": "202610", "format": "CONTRL", "sparte": "", "pruefis": ["Syntaxfehlermeldung"]},
       {"stand": "202604", "format": "ORDERS", "sparte": "", "pruefis": ["17001"]}]
fehlt = bp.fehlende_pruefis(reg, "202610", {str(44000 + i) for i in range(1, 40)})
ok(fehlt == {"IFTSTA": (["21000", "21001"], 2), "UTILMD Gas": (["44000"], 40)},
   "fehlende Prüf-IDs je Format, nur dieser Formatstand, ohne CONTRL")
ok([bp.zu_viele(*x) for x in ((2, 2), (1, 40), (2, 11), (3, 40), (5, 40), (1, 1))] == [True, False, False, False, True, True],
   "Abbruch, wenn alle oder mehr als ein Zehntel der Prüf-IDs fehlen")
ok(bp.ahb_name("UTILMD Gas", [{"art": "ahb", "name": "UTILMD_AHB_Strom_2_2.pdf"}, {"art": "ahb", "name": "UTILMD_AHB_Gas_1_2.pdf"}])
   == "UTILMD_AHB_Gas_1_2.pdf", "Dokument zum Format")
md = bp.bericht_md({"formatstaende": {}, "dokumente": []}, "0.26.0", {"FV2610": fehlt})
ok("* FV2610, IFTSTA: 2 von 2 bisherigen Prüf-IDs fehlen — **Lauf abgebrochen** (21000, 21001)" in md
   and "UTILMD Gas: 1 von 40 bisherigen Prüf-IDs fehlen (44000)" in md, "Bericht nennt die fehlenden Prüf-IDs")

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

# ---------------------------------------------------------------- MIG-Leser
print("T17 MIG-Leser aus den Zwischendaten")
import lies_nad_aufbau  # noqa: E402
import lies_sts_struktur  # noqa: E402
import mig_formate_extractor  # noqa: E402


def de(nr, status="M", codes=(), fmt="an..3"):
    return {"art": "D", "id": nr, "name": f"DE {nr}", "status": status, "format": fmt, "codes": [[c, f"Text {c}"] for c in codes]}


def gruppe(nr, *komponenten, status="R"):
    return {"art": "C", "id": nr, "name": f"Gruppe {nr}", "status": status, "komponenten": list(komponenten)}


mig = {"quelle": "UTILMD MIG Strom S2.2", "gruppen": {"SG4": {"status": "M"}}, "segmente": [
    {"tag": "STS", "nummer": "00035", "name": "Transaktionsgrund", "status": "M", "maxWdh": "1", "gruppen": ["SG4"],
     "beispiel": "STS+7++E01+ZW4'", "elemente": [gruppe("C601", de("9015", codes=["7"])), gruppe("C555", de("4405", "N"), status="N"),
                                                 gruppe("C556", de("9013", codes=["E01"])), gruppe("C556", de("9013", codes=["ZW4"]))]},
    {"tag": "NAD", "nummer": "00040", "name": "Anschrift", "status": "M", "maxWdh": "1", "gruppen": ["SG4"], "beispiel": "NAD+DP'",
     "elemente": [de("3035", codes=["DP", "Z63"]), gruppe("C058", de("3124", fmt="an..35"), status="D")]}]}
with tempfile.TemporaryDirectory() as t:
    alt_ordner, zd.ORDNER = zd.ORDNER, Path(t)
    datei = zd.mig_datei("FV2610", "UTILMD_STROM")
    datei.parent.mkdir(parents=True)
    datei.write_text(json.dumps(mig), encoding="utf-8", newline="\n")
    sts = lies_sts_struktur.aus_zwischendaten("FV2610", "UTILMD_STROM")
    nad = lies_nad_aufbau.aus_zwischendaten("202610", "UTILMD_STROM")
    _, felder, wdh, gruppen, _ = mig_formate_extractor.aus_zwischendaten("202610", "UTILMD_STROM")
    fehlt = [lies_sts_struktur.aus_zwischendaten("FV2604", "UTILMD_STROM"), lies_nad_aufbau.aus_zwischendaten("202604", "UTILMD_STROM"),
             mig_formate_extractor.aus_zwischendaten("202604", "UTILMD_STROM")]
    # ohne Zwischendaten behält die Ausgabe den bisherigen Eintrag
    ziel = Path(t) / "sts-struktur.js"
    bisher_sts = {"202604": {"UTILMD_STROM": {"quelle": "bisher", "segmente": []}}}
    ziel.write_text("var stsStruktur = " + json.dumps(bisher_sts) + ";\n", encoding="utf-8", newline="\n")
    alt_argv, alt_cwd = sys.argv, os.getcwd()
    sys.argv = ["lies_sts_struktur.py", "--ziel", str(ziel)]
    os.chdir(t)
    with contextlib.redirect_stdout(io.StringIO()):
        lies_sts_struktur.main()
    os.chdir(alt_cwd)
    sys.argv, zd.ORDNER = alt_argv, alt_ordner
    neu_sts = lies_sts_struktur.jsdaten.lies_daten(ziel, name="stsStruktur")
ok([[d["codes"] for d in k["des"] if d["de"] == "9013"] for k in sts["segmente"][0]["komposita"]]
   == [[], [], [{"E01": "Text E01"}], [{"ZW4": "Text ZW4"}]], "STS: Wiederholungen des C556 getrennt")
ok(set(nad) == {"DP", "Z63"} and nad["DP"]["1"]["gruppe"] == "C058" and nad["DP"]["1"]["st"] == "D", "NAD: Aufbau je Qualifier")
ok(felder["NAD 3124"] == {"st": "M", "fmt": "an..35"} and felder["STS 4405"] == {"st": "N"} and wdh["STS"] == 1
   and gruppen["SG4"] == {"ebene": 1, "st": "M"}, "MIG-Formate je Segment und Datenelement")
ok(fehlt == [None, None, None], "ohne Zwischendaten kein Ergebnis")
ok(neu_sts["202604"] == bisher_sts["202604"] and neu_sts["202610"]["UTILMD_STROM"]["quelle"] == mig["quelle"],
   "fehlende Zwischendaten: bisheriger Eintrag bleibt")

# ---------------------------------------------------------------- Anwendungsübersicht
print("T18 Anwendungsübersicht")
import baue_antwort_mappings as bam  # noqa: E402
import baue_prozessketten as bpk  # noqa: E402
import saeubere_beschreibungen as sbe  # noqa: E402


def schritt(pruefi, text, von, an, nr="", seq="", kapitel="", prozess="WiM Gas", reaktion="", aktion="", zg="", ahb="UTILMD AHB Gas"):
    return {"ahb": ahb, "beschreibung": text, "pruefi": pruefi, "reaktion_auf": reaktion, "prozessbeschreibung": prozess,
            "kapitel": kapitel, "sequenzdiagramm": seq, "prozessschritt": nr, "aktion": aktion, "von": von, "an": an,
            "zuordnung_geschaeftsvorfall": zg, "sparte_strom": "", "sparte_gas": ""}


for prozess, kapitel, soll in [("WiM Gas", "Kap. B 3.3 Nr. 11a", ("WiM Gas, Kap. B 3.3", "11a")),
                               ("HKN-R", "Kap. 2.4 Fall 2 Nr. 4", ("HKN-R, Kap. 2.4 Fall 2", "4")),
                               ("Marktraumumstellung", "Teil II 2.2.3 10a", ("Marktraumumstellung, Teil II 2.2.3", "10a")),
                               ("WiM Gas", "Kap. A 8", ("WiM Gas, Kap. A 8", "")),
                               ("GPKE Teil 4", "GPKE Teil 4 Kap. 5", ("GPKE Teil 4 Kap. 5", "")), ("Marktraumumstellung", "", ("", ""))]:
    ok(bpk.abschnitt(prozess, kapitel) == soll, f"Abschnitt {kapitel or '(ohne Kapitel)'}: {soll}")
uebersicht = [
    schritt("44042", "Anmeldung MSB", "MSBN", "NB", kapitel="Kap. B 3.3 Nr. 1"),
    schritt("44112", "Änderung vom NB", "NB", "LF", kapitel="Kap. B 3.3 Nr. 12"),
    schritt("44043", "Bestätigung Anmeldung MSB", "NB", "MSBN", kapitel="Kap. B 3.3 Nr. 3b"),
    schritt("44044", "Ablehnung Anmeldung MSB", "NB", "MSBN", kapitel="Kap. B 3.3 Nr. 3a"),
    schritt("44051", "Ende MSB", "MSBA", "NB", kapitel="Kap. B 4.3 Nr. 1"),
    schritt("44142", "Antwort auf Anfrage", "NB", "LF", prozess="Marktraumumstellung"),
    schritt("44140", "Anfrage an NB", "LF", "NB", prozess="Marktraumumstellung"),
    schritt("44016", "Kündigung", "LFN", "LFA", nr="1", seq="Kündigung"),
    schritt("44017", "Bestätigung Kündigung", "LFA", "LFN", nr="2", seq="Kündigung", zg="ZG-T1"),
    schritt("", "API-Aufruf", "LF", "NB", nr="1", seq="Kündigung"),
    schritt("44022", "Anfrage nach Stornierung", "Beteiligte", "Beteiligte", kapitel="GeLi Kap. 1.8", prozess="GeLi"),
    schritt("44023", "Bestätigung Stornierung", "Empfänger", "Sender", kapitel="GeLi Kap. 1.8", prozess="GeLi"),
    schritt("44024", "Ablehnung Stornierung", "Empfänger", "Sender", kapitel="GeLi Kap. 1.8", prozess="GeLi"),
    schritt("44112", "Änderung vom NB", "NB", "MSB", nr="2", seq="Stammdaten"),
    schritt("44112", "Änderung vom NB", "NB", "LF", nr="1", seq="Stammdaten"),
    schritt("44115", "Antwort auf Änderung", "LF", "NB", nr="1b", seq="Stammdaten"),
    schritt("44120", "Änderung vom LF", "LF", "NB", nr="3", seq="Stammdaten"),
    schritt("44120", "Änderung vom LF", "LF", "NB", nr="3", seq="Stammdaten", prozess="anderer Prozess")]


def folgen(pid, nr=0):
    return [(s["pid"], s["schritt"]) for s in ketten[pid]["ablaeufe"][nr]["schritte"]]


alt_ordner, alt_meta = zd.ORDNER, bpk.lade_meta
with tempfile.TemporaryDirectory() as t:
    zd.ORDNER = Path(t)
    bpk.lade_meta = lambda stand: {z["pruefi"]: {"instanzen": []} for z in uebersicht if z["pruefi"]}
    datei = zd.uebersicht_datei("FV2610")
    datei.parent.mkdir()
    datei.write_text(json.dumps({"dokument": {"version": "4.0"}, "prozessschritte": uebersicht}), encoding="utf-8", newline="\n")
    with contextlib.redirect_stdout(io.StringIO()):
        umgestellt = zd.stelle_um()
    namen, ohne = sbe.lade_bezeichnungen("202610"), sbe.lade_bezeichnungen("202604")
    ketten = bpk.baue("202610", zd.anwendungsuebersicht("FV2610")["prozessschritte"])
zd.ORDNER, bpk.lade_meta = alt_ordner, alt_meta
ok(umgestellt == 0 and namen["44042"] == "Anmeldung MSB" and ohne == {}, "Bezeichnungen aus den Zwischendaten, ohne Datei keine")
a = ketten["44042"]["ablaeufe"][0]
ok([(s["pid"], s["schritt"], s["herkunft"]) for s in a["schritte"]]
   == [("44044", "3a", "Anwendungsübersicht: WiM Gas, Kap. B 3.3, Schritt 3a"), ("44043", "3b", "Anwendungsübersicht: WiM Gas, Kap. B 3.3, Schritt 3b"),
       ("44112", "12", "Anwendungsübersicht: WiM Gas, Kap. B 3.3, Schritt 12")]
   and a["seq"] == "WiM Gas, Kap. B 3.3", "ohne Sequenzdiagramm: nur Nachrichten desselben Abschnitts, Schritte als Zahl sortiert")
ok("44051" not in ketten and "44142" not in ketten, "allein im Abschnitt oder ohne Kapitel: keine Folgenachrichten")
ok(ketten["44016"]["ablaeufe"][0]["schritte"][0]["herkunft"] == "Anwendungsübersicht: Sequenzdiagramm „Kündigung“, Schritt 2",
   "Sequenzdiagramm wie bisher")
ok(folgen("44043") == [("44112", "12")] and folgen("44044") == [("44112", "12")], "nur spätere Schritte, 3a und 3b sind Alternativen")
ok(folgen("44022") == [("44023", ""), ("44024", "")] and "44023" not in ketten and "44024" not in ketten,
   "ohne Schrittnummer gilt die Reihenfolge der Übersicht")
ok([(x["seq"], x["quelleAn"]) for x in ketten["44112"]["ablaeufe"]] == [("Stammdaten", "MSB"), ("Stammdaten", "LF")]
   and folgen("44112", 0) == [("44120", "3")] and folgen("44112", 1) == [("44115", "1b"), ("44120", "3")],
   "mehrere Abläufe je Empfänger; 1b in Gegenrichtung ist die Antwort auf 1")
ok(folgen("44115") == [("44112", "2"), ("44120", "3")] and "44120" not in ketten, "gleichnamiges Diagramm eines anderen Prozesses zählt nicht mit")
ok(set(ketten["44112"]["ziele"]) == {"44115", "44120"}, "Felder je Zielnachricht einmal, nicht je Ablauf")
paare = bam.lies_paare(uebersicht, "202610", {"44016": "UTILMD"}, {("UTILMD", "202610"): {"44016", "44017"}}, [])
ok(paare == [("UTILMD", "UTILMD", "44016", "44017", "ZG-T1", "Bestätigung Kündigung", "202610", "heuristik")],
   "Antwortnachricht aus der Schrittfolge")

print("T19 Verweise und Folgenachrichten anderer Nachrichtentypen")


def rff(qual, hinweis="", seg="RFF"):
    return {"seg": seg, "bedingungen": hinweis, "des": ([{"de": "1153", "codes": [[qual, "", "X"]]}] if seg == "RFF" else [])
            + [{"de": "1154" if seg == "RFF" else "1004", "codes": []}]}


def bgm(*codes):
    return {"seg": "BGM", "des": [{"de": "1001", "codes": [[c, "", "X"] for c in codes]}, {"de": "1004", "codes": []}]}


for hinweis, soll in [
        ("[529] Hinweis: Dokumentennummer aus BGM DE1004 der ORDERS", {("ORDERS", "BGM"): set()}),
        ("Hinweis: Wert aus BGM+7/Z28 DE1004 der ORDERS, mit der …", {("ORDERS", "BGM"): {"7", "Z28"}}),
        ("Hinweis: Wert aus BGM+Z93 (Bestellung eines Angebots) DE1004 der QUOTES mit der …", {("QUOTES", "BGM"): {"Z93"}}),
        ("Hinweis: Aus UTILMD IDE DE7402", {("UTILMD", "IDE"): set()}),
        ("Hinweis: BGM DE1004 aus der vorher per REMADV abgelehnten INVOIC-Nachricht", {("INVOIC", "BGM"): set()}),
        ("Hinweis: Dokumentennummer der PRICAT", {("PRICAT", "BGM"): set()}),
        ("Hinweis: Wert aus SG4 IDE+24 DE7402 der UTILMD mit dem der Sender der MSCONS die vorherigen Stammdaten …", {}),
        ("[950] Format: Marktlokations-ID", {})]:
    ok(bpk.herkunft(rff("ON", hinweis)) == soll, f"Herkunft „{hinweis[:60]}“")
bestellung = {"instanzen": [bgm("Z51"), rff("Z18")]}
antwort = {"instanzen": [bgm("Z51"), rff("ON", "Dokumentennummer aus BGM DE1004 der ORDERS")]}
verweis_on = {"seg": "RFF", "de": "1154", "qualDe": "1153", "qual": "ON"}
ok(bpk.bezuege(bestellung, "ORDERS", antwort, "ORDRSP") == [{**verweis_on, "quelle": {"seg": "BGM", "de": "1004"}, "eigen": True}], "ORDERS → ORDRSP: RFF+ON aus BGM")
ok(bpk.bezuege(bestellung, "ORDCHG", antwort, "ORDRSP") == [], "anderer Nachrichtentyp als im Hinweis: kein Verweis")
ok(bpk.bezuege(bestellung, "ORDERS", {"instanzen": [rff("ON", "Wert aus BGM+Z10 DE1004 der ORDERS")]}, "ORDRSP") == [], "anderer BGM-Code: kein Verweis")
ok(bpk.bezuege(antwort, "ORDRSP", antwort, "ORDRSP") == [{**verweis_on, "quelle": verweis_on}], "Verweis der Quelle auf dieselbe Nachricht wird weitergegeben")
ok(bpk.bezuege({"instanzen": [bgm("239"), rff("", "BGM DE1004 aus der abgelehnten INVOIC-Nachricht", "DOC")]}, "REMADV",
               {"instanzen": [rff("OI", "BGM DE1004 aus INVOIC-Nachricht, die storniert werden soll")]}, "INVOIC")
   == [{**verweis_on, "qual": "OI", "quelle": {"seg": "DOC", "de": "1004"}}], "REMADV → Stornorechnung: Rechnungsnummer aus DOC")
menge = {"instanzen": [{"seg": "FTX", "des": [{"de": "4440"}]}, rff("Z18")]}
ok(len(bpk.feldzuordnung(menge, menge, "UTILMD")) == 2 and len(bpk.feldzuordnung(menge, menge, "UTILMD", True)) == 1, "Freitext nur im selben Nachrichtentyp")

print("T20 Folgenachrichten: Bezug und Bedeutung (Fachaudit 3)")


def ein(seg, qual="", section="", hinweis="", sg="", expr="Muss"):
    q, w = bpk.QUAL_DE.get(seg), bpk.WERT_DE[seg]
    return {"seg": seg, "sg": sg, "section": section, "bedingungen": hinweis, "expr": expr,
            "des": ([{"de": q, "codes": [[qual, "", "X"]]}] if qual else []) + [{"de": w, "codes": []}]}


def uebernimmt(quelle, ziel):
    return [(f["seg"], f.get("qual")) for f in bpk.feldzuordnung({"instanzen": quelle}, {"instanzen": ziel}, "UTILMD")]


ok(uebernimmt([ein("MOA", "203"), ein("MOA", "77")], [ein("MOA", "77")]) == [("MOA", "77")], "F3-09: Betrag nur bei gleichem Qualifier")
ok(uebernimmt([ein("QTY", "31", "Jahresmenge")], [ein("QTY", "Z16", "Gemeinderabatt")]) == [], "F3-11: Jahresmenge ist kein Gemeinderabatt")
obis, artikel = ein("PIA", "5", "OBIS-Kennzahl der Marktlokation"), ein("PIA", "5", "Artikel-ID")
ok(uebernimmt([artikel], [obis]) == [] and uebernimmt([obis, artikel], [obis]) == [] and uebernimmt([obis], [obis, artikel]) == [("PIA", "5")],
   "F3-11: PIA nur bei gleicher Bezeichnung und wenn die Quelle nur diese führt")
alt, neu = (ein("NAD", "VY", "Beteiligter Marktpartner", f"[{n}] Hinweis: {t}") for n, t in ((566, "Altlieferant"), (567, "Neulieferant")))
ok(uebernimmt([alt], [neu]) == [] and uebernimmt([neu], [neu]) == [("NAD", "VY")], "F3-12: Altlieferant wird nicht Neulieferant")
malo, melo = (ein("LOC", "172", "Meldepunkt", f"[{n}] Hinweis: Verwendung der ID der {t}") for n, t in ((504, "Marktlokation"), (505, "Messlokation")))
ok(uebernimmt([malo], [melo]) == [] and uebernimmt([malo], [ein("LOC", "172")]) == [("LOC", "172")], "LOC+172: Marktlokation wird nicht Messlokation")
ok(uebernimmt([ein("DOC"), ein("IDE", "24"), ein("DTM", "171")], [ein("DOC"), ein("IDE", "24"), ein("DTM", "171")]) == [], "F3-08: eigene Nummern werden neu vergeben")
ok(bpk.feldzuordnung({"instanzen": [ein("DTM", "93", sg="SG4")]}, {"instanzen": [ein("DTM", "93", sg="SG4")]}, "UTILMD")[0]["nurPartner"],
   "F3-24: Termine des Vorgangs nur zwischen denselben Partnern")
liste = {"instanzen": [bgm("Z05"), ein("IDE", "Z01"), ein("IDE", "24")]}
antwort_liste = {"instanzen": [ein("IDE", "Z01"), {**rff("TN", "[631] Hinweis: Es ist die Listennummer aus der Clearingliste zu verwenden"), "section": "Liste"},
                               ein("IDE", "24"), {**rff("TN"), "section": "Vorgang"}]}
ok([(f["abschnitt"], f["quelle"]["qual"]) for f in bpk.bezuege(liste, "UTILMD", antwort_liste, "UTILMD")] == [("Liste", "Z01"), ("Vorgang", "24")],
   "F3-14: Listennummer aus IDE+Z01, Vorgangsnummer aus IDE+24")
ok(bpk.herkunft(rff("ACE", "[514] Hinweis: Dokumentennummer der Lieferschein-MSCONS")) == {("MSCONS", "BGM"): {"270"}}
   and bpk.herkunft(rff("ACE", "[524] Hinweis: Wert aus BGM DE1004 der MSCONS, die den Gegenvorschlag enthält")) == {}, "Lieferschein; F3-25: Gegenvorschlag")
utilmd = {"instanzen": [bgm("E01"), ein("IDE", "24"), rff("TN")]}
ablauf = [schritt(p, "", von, an, nr=n, seq="Lieferbeginn", ahb="UTILMD AHB") for p, von, an, n in
          [("55001", "LFN", "NB", "1"), ("55010", "NB", "LFA", "3"), ("55011", "LFA", "NB", "4"), ("55002", "NB", "LFN", "5"), ("21047", "NB", "LFN", "6")]]
bpk.lade_meta = lambda stand: {**{z["pruefi"]: utilmd for z in ablauf[:4]}, "21047": {"instanzen": [bgm("Z33"), rff("ACW", "Aus UTILMD IDE DE7402")]}}
ablauf[4]["ahb"] = "IFTSTA AHB"
ketten = bpk.baue("202610", ablauf)
bpk.lade_meta = alt_meta
ok({(q, s["pid"]): s.get("bezug") for q in ("55001", "55010", "55011", "55002") if q in ketten for a in ketten[q]["ablaeufe"] for s in a["schritte"]}
   == {("55001", "55010"): None, ("55001", "55011"): None, ("55001", "55002"): "antwort", ("55001", "21047"): None,
       ("55010", "55011"): "antwort", ("55010", "55002"): None, ("55010", "21047"): None,
       ("55011", "55002"): None, ("55011", "21047"): None, ("55002", "21047"): "verweis"},
   "F3-05/F3-06: Bezug nur auf die letzte Nachricht zwischen denselben Partnern")

wechsel = [schritt("17115", "Auftrag", "LF", "NB", nr="1", seq="Sperren", ahb="ORDERS AHB"),
           schritt("17116", "Anfrage", "NB", "MSB", nr="2", seq="Sperren", ahb="ORDERS AHB"),
           schritt("19118", "Bestätigung", "MSB", "NB", nr="3", seq="Sperren", ahb="ORDRSP AHB"),
           schritt("31005", "nur Gas", "MSB", "NB", nr="4", seq="Sperren", ahb="INVOIC AHB")]
for zeile, (strom, gas) in zip(wechsel, [("x", "x"), ("x", ""), ("x", ""), ("", "x")]):
    zeile.update(sparte_strom=strom, sparte_gas=gas)
bpk.lade_meta = lambda stand: {"17115": bestellung, "17116": bestellung, "19118": antwort, "31005": antwort}
ketten = bpk.baue("202610", wechsel)
bpk.lade_meta = alt_meta
ok(folgen("17116") == [("19118", "3")] and folgen("17115") == [("17116", "2"), ("19118", "3"), ("31005", "4")],
   "Schritte anderer Nachrichtentypen, aber nicht der anderen Sparte")
ok(ketten["17116"]["ziele"]["19118"]["bezuege"][0]["qual"] == "ON" and "bezuege" not in ketten["17115"]["ziele"]["17116"],
   "Verweise je Zielnachricht")

# ---- Schaltregeln (Fachaudit 3, F3-18, F3-19, F3-32) ----
import baue_form_meta as bfm  # noqa: E402
import bedingungen as bdg  # noqa: E402

sts7 = {n: f"Wenn SG4 STS+7++xxx+{c} (Transaktionsgrundergänzung) vorhanden" for n, c in (("96", "ZAP"), ("279", "ZW4 / ZAP"), ("479", "ZW3"), ("480", "ZW4"))}
texte = {**sts7, "41": "Wenn IMD++SOR vorhanden", "50": "Wenn IMD++SOR nicht vorhanden", "167": "Wenn SG5 LOC+Z21 (Tranche) vorhanden"}
def regeln(ausdruck):
    return [(r["art"], r["seg"], r["codes"]) for r in bdg.schaltregeln(ausdruck, texte)[0]]
ok(regeln("Muss [279] ∧ [572]") == [("code_vorhanden", "STS", ["ZW4", "ZAP"])], "F3-32: alle Codes der Aufzählung „ZW4 / ZAP“")
ok(regeln("Muss [2061] ∧ ([479] ⊻ [480])") == [("code_vorhanden", "STS", ["ZW3", "ZW4"])], "Alternativen in Klammern: ZW3 oder ZW4")
ok(regeln("Muss [41]") == [("code_vorhanden", "IMD", ["SOR"])] and regeln("Muss [50]") == [("code_fehlt", "IMD", ["SOR"])], "Rechnungsart IMD++SOR")
sperr = {"83": "Wenn STS+Z37+Z13+A04/ A05/A06:E_0472 in dieser SG14 vorhanden", "85": "Wenn STS+Z37+Z32+A01: E_0501 in dieser SG14 vorhanden"}
ok(bdg.schaltregeln("Muss ([83] ⊻ [85])", sperr)[0][0]["mitEbd"] == ["A04:E_0472", "A05:E_0472", "A06:E_0472", "A01:E_0501"] and "mitEbd" not in bdg.schaltregeln("Muss [480]", texte)[0][0],
   "Code nur zusammen mit seinem Entscheidungsbaum (21039)")
ok(regeln("Muss [96] Soll [46]") == [] and regeln("Muss [167]") == [] and bdg.schaltregeln("Muss [167]", texte)[1], "keine Regel bei zwei Vorgaben oder nicht deutbarer Voraussetzung")
def teil(sg, seg, sg_expr=None, expr="Muss"):
    return {"sg": sg, "seg": seg, "expr": expr, "des": [], **({"sgExpr": sg_expr} if sg_expr else {}),
            "bedingungen": "\n".join(f"[{n}] {t}" for n, t in texte.items() if f"[{n}]" in (sg_expr or "") + expr)}
baum = [teil("SG5", "LOC", "Muss [2061]"), teil("SG5", "LOC", "Muss [2061] ∧ [96]"),
        teil("SG8", "SEQ", "Muss [480]"), teil("SG9", "QTY", "Muss"), teil("SG10", "CCI", "Muss [479]"), teil("SG10", "CAV"),
        teil("SG8", "SEQ", "Muss"), teil("SG10", "CCI", "Muss")]
bfm.ergaenze_schalter(baum)
ok([["/".join(r["codes"]) for r in i.get("schalter", [])] for i in baum] == [[], ["ZAP"], ["ZW4"], ["ZW4"], ["ZW4", "ZW3"], ["ZW4", "ZW3"], [], []],
   "F3-18/F3-19: Regel gilt für Gruppe und Untergruppen, keine Umkehrung für „Muss [2061]“")

print(f"LESER: {gesamt - fehler}/{gesamt} OK" if not fehler else f"LESER: {fehler}/{gesamt} FEHLER")
sys.exit(1 if fehler else 0)
