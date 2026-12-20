"""Generische AHB-Formular-Meta: je Prüf-ID die geordnete Liste aller Segmentinstanzen
mit Datenelementen, Codelisten und AHB-Ausdrücken. Grundlage für universelle
Generator-Formulare (ORDERS, ORDRSP, ...).

28.07.2026 (S. Haense): Der Ausdruck des Segmentgruppen-Status und die zugehörigen
Bedingungstexte werden mitgeführt (`sgExpr`, `bedingungen`). Ohne sie geht genau die
Information verloren, die eine Segmentgruppe von einer alternativen unterscheidet --
etwa SG5 "Marktlokation" (Muss [2061] wedge [67]) gegenüber SG5 "Ruhende Marktlokation"
(Muss [2061] wedge [96]). Erst damit kann das Formular abhängige Felder schalten.
"""
import glob
import json
import re
import sys

# Werden automatisch erzeugt (UNH/UNS teilweise). Der UNB bleibt in der Meta, wenn der AHB
# ihn je Prüf-ID regelt (MSCONS: Anwendungsreferenz DE0026, Codevergabestelle DE0007):
# Generator (Auswahl DE0026) und Validator (EG-R22/R23) werten ihn aus; 18.12.2026.
RAHMEN = {"UNZ", "UNT"}

CODE_RE = re.compile(r"^[A-Za-z0-9_.\-]{1,18}$")

# Segmentaufbau laut MIG (Datenelement -> Stelle [Element, Komponente]) für die Segmente,
# in denen ein Datenelement mehrfach vorkommt. Quelle: MIG UTILMD S2.2/G1.2, ORDERS 1.4c,
# ORDRSP 1.4c, QUOTES 1.3c, REQOTE 1.3c, PARTIN 1.1, PRICAT 2.1, COMDIS 1.0g, UTILTS 1.1e,
# IFTSTA 2.1 (Segmentlayouts). STS führt werkzeuge/teile_sts_positionen.py.
def _c(el, *des):
    return [(de, el, k) for k, de in enumerate(des)]
AUFBAU = {
    "PIA": _c(0, "4347") + sum((_c(e, "7140", "7143", "1131", "3055") for e in range(1, 6)), []),
    "FTX": _c(0, "4451") + _c(1, "4453") + _c(2, "4441", "1131", "3055")
           + _c(3, "4440", "4440", "4440", "4440", "4440") + _c(4, "3453") + _c(5, "4447"),
    "CAV": _c(0, "7111", "1131", "3055", "7110", "7110"),
    "CCI": _c(0, "7059") + _c(1, "6313", "6321", "6155", "6154") + _c(2, "7037", "1131", "3055", "7036", "7036")
           + _c(3, "4051"),
    "FII": _c(0, "3035") + _c(1, "3194", "3192", "3192", "6345")
           + _c(2, "3433", "1131", "3055", "3434", "1131", "3055", "3432", "3436", "3207"),
    "IMD": _c(0, "7077") + _c(1, "7081", "1131", "3055") + _c(2, "7009", "1131", "3055", "7008", "7008", "3453"),
}
# Codes, die laut MIG zum ZWEITEN Vorkommen eines Datenelements gehören, wenn die
# AHB-Tabelle beide Codelisten ohne Trennung hintereinander führt.
# MIG UTILMD S2.2: CAV+Z91 C889 — 1. DE7110 Art des MSB (Z39/Z40/Z41),
# 2. DE7110 Art der Leistungserbringung (Z19/Z20).
ZWEITES_VORKOMMEN = {("CAV", "7110"): {"Z19", "Z20"}}


def setze_stellen(inst):
    """Stelle [pos, sub] je Datenelement, wenn ein DE in der Instanz mehrfach vorkommt.

    Die AHB-Tabelle listet die Datenelemente in der Reihenfolge des MIG; jedes DE
    wird der nächsten passenden Stelle hinter der vorigen zugeordnet. Gelingt das
    nicht vollständig, bleibt die Instanz ohne Stellenangabe (bisheriges Verhalten).
    """
    des = [d for d in inst["des"] if not d.get("ergaenzt")]
    if des and all(d.get("pos") is not None for d in des):
        return  # Stellen kommen bereits aus den Zwischendaten
    aufbau = AUFBAU.get(inst["seg"])
    nrn = [d["de"] for d in des]
    if not aufbau or len(set(nrn)) == len(nrn):
        return
    i, stellen = 0, []
    for d in des:
        while i < len(aufbau) and aufbau[i][0] != d["de"]:
            i += 1
        if i >= len(aufbau):
            return
        stellen.append((aufbau[i][1], aufbau[i][2]))
        i += 1
    for d, (pos, sub) in zip(des, stellen):
        d["pos"], d["sub"] = pos, sub


def sammle(json_dir):
    meta = {}
    for f in sorted(glob.glob(f"{json_dir}/*.json")):
        d = json.load(open(f))
        p = d["meta"]["pruefidentifikator"]
        instanzen = []
        cur = None
        section = None
        pending_expr = None
        pending_cond = None
        for z in d["lines"]:
            zt = z["zeilentyp"]
            if zt == "segmentname":
                s = (z.get("section_name") or "").replace("\n", " ").strip()
                if s and not s.startswith("EDIFACT Struktur"):
                    section = s
            elif zt == "segment_status" and z.get("segment_code"):
                if cur: instanzen.append(cur)
                cur = {"sg": z.get("segment_group_key"), "seg": z["segment_code"],
                       "expr": (z.get("ahb_expression") or "").strip(),
                       "section": section, "des": []}
                if pending_expr:
                    cur["sgExpr"] = pending_expr
                if pending_cond:
                    cur["bedingungen"] = pending_cond
                if (z.get("conditions") or "").strip():
                    cur["bedingungen"] = ((cur.get("bedingungen", "") + "\n" +
                                           z["conditions"]).strip())
                pending_expr = None
                pending_cond = None
            elif zt == "segment_status":
                e = (z.get("ahb_expression") or "").split("\t")[0].strip()
                if e:
                    # Über zwei Tabellenzeilen umbrochener Gruppenausdruck („Muss [517] ⊻“ /
                    # „[518] ⊻ … ⊻ [537]“, REMADV 33003 SG7): zusammensetzen statt den
                    # ersten Teil zu verwerfen.
                    if pending_expr and (re.search(r"[⊻∧∨(]\s*$", pending_expr) or re.match(r"^[⊻∧∨)\[]", e)):
                        pending_expr = pending_expr + " " + e
                    else:
                        pending_expr = e
                c = (z.get("conditions") or "").strip()
                if c:
                    pending_cond = c
            elif zt == "datenelement" and z.get("data_element"):
                seg = z.get("segment_code")
                if seg and (cur is None or seg != cur["seg"]):
                    # Verwaiste Datenzeile (Segmentstatus durch Tabellensplit verloren):
                    # neue Instanz aus den Zeilenangaben selbst eröffnen
                    if cur: instanzen.append(cur)
                    cur = {"sg": z.get("segment_group_key"), "seg": seg,
                           "expr": pending_expr or "", "section": section, "des": []}
                    if pending_cond:
                        cur["bedingungen"] = pending_cond
                    pending_expr = None
                    pending_cond = None
                if cur is None:
                    continue
                de = z["data_element"]
                v, n = z.get("value_pool_entry"), (z.get("name") or "").strip()
                expr = (z.get("ahb_expression") or "").strip()
                if (z.get("conditions") or "").strip() and z["conditions"] not in (cur.get("bedingungen") or ""):
                    cur["bedingungen"] = ((cur.get("bedingungen", "") + "\n" + z["conditions"]).strip())
                # Wiederholtes Datenelement (PIA DE7143 Verwendungszweck NB/LF/ÜNB, FTX DE4440,
                # FII DE3192 …): ein neues Vorkommen beginnt, wenn das DE schon geführt wird und
                # die Zeile nicht die Codeliste der unmittelbar vorangehenden Zeile fortsetzt.
                # Bis 18.12.2026 wurden alle Vorkommen in den ersten Eintrag gelegt.
                ist_code = bool(v and CODE_RE.match(v))
                stelle = z.get("stelle")
                if stelle is not None:
                    # Stelle aus den Zwischendaten: dasselbe Vorkommen genau dann, wenn
                    # DE und Stelle übereinstimmen — keine Ableitung aus der Zeilenfolge.
                    eintrag = next((e for e in reversed(cur["des"])
                                    if e["de"] == de and [e.get("pos"), e.get("sub")] == list(stelle)), None)
                    fortsetzung = eintrag is not None
                else:
                    eintrag = next((e for e in reversed(cur["des"]) if e["de"] == de), None)
                    fortsetzung = (eintrag is not None and cur["des"][-1] is eintrag
                                   and cur.get("_letztes_de") == de and ist_code)
                # Derselbe Code ein zweites Mal im selben DE: neues Vorkommen (UTILMD STS+7
                # DE9013 E01/E03 als Transaktionsgrund und erneut „für Lieferende bei
                # befristeter Anmeldung", MIG S2.2 dritte C556-Wiederholung).
                if stelle is None and fortsetzung and ist_code and any(c[0] == v for c in eintrag["codes"]):
                    fortsetzung = False
                zweites = ZWEITES_VORKOMMEN.get((cur["seg"], de), set())
                if (stelle is None and fortsetzung and ist_code and v in zweites
                        and not any(c[0] in zweites for c in eintrag["codes"])):
                    fortsetzung = False
                if eintrag is not None and not fortsetzung:
                    eintrag = None
                if eintrag is None:
                    eintrag = {"de": de, "name": n, "expr": expr, "codes": []}
                    if stelle is not None:
                        eintrag["pos"], eintrag["sub"] = stelle[0], stelle[1]
                    cur["des"].append(eintrag)
                cur["_letztes_de"] = de
                if v and CODE_RE.match(v):
                    if not any(c[0] == v for c in eintrag["codes"]):
                        eintrag["codes"].append([v, n, expr])
                elif v:
                    # Pseudo-Code (Namensfragment aus der Extraktion) -> als Name führen
                    if not eintrag["name"]:
                        eintrag["name"] = v
                    if not eintrag["expr"]:
                        eintrag["expr"] = expr
                else:
                    # Zeile ohne Code = Freitext-Charakteristik des DE
                    if not eintrag["name"]:
                        eintrag["name"] = n
                    if not eintrag["expr"]:
                        eintrag["expr"] = expr
        if cur: instanzen.append(cur)
        for i in instanzen:
            i.pop("_letztes_de", None)
            setze_stellen(i)
        # LOC ohne DE3225: ID-Feld als Eingabemöglichkeit ergänzen, aber OHNE Pflicht
        # und als ergänzt markiert. Manche AHB sehen die Lokationsangabe wirklich ohne
        # Objekt-ID vor (MSCONS 13006 „Messwert Storno“: nur LOC+172, AHB 3.2 vom 01.10.
        # und 19.11.2026; Abgleich mit Marktnachrichten 14.12.2026). Als Pflicht („X“)
        # verlangte der Generator eine ID und der Validator meldete sie als fehlend.
        for i in instanzen:
            if i["seg"] == "LOC" and not any(e["de"] == "3225" for e in i["des"]):
                i["des"].append({"de": "3225", "name": "Objekt-ID (Bezeichnung)", "expr": "",
                                 "codes": [], "ergaenzt": True})
        for i in instanzen:
            if i["seg"] == "PRI" and not any(e["de"] == "5118" for e in i["des"]):
                # Wie bei LOC: Eingabefeld ohne Pflicht, als ergänzt markiert — z. B. QUOTES
                # 15005 führt im PRI+CAL keinen Preis (AHB QUOTES 1.1a).
                i["des"].append({"de": "5118", "name": "Preis, Betrag", "expr": "", "codes": [],
                                 "ergaenzt": True})
        # Rahmensegmente entfernen (werden vom Generator erzeugt)
        instanzen = [i for i in instanzen if i["seg"] not in RAHMEN]
        meta[p] = {"beschreibung": (d["meta"].get("beschreibung") or "").strip(),
                   "instanzen": instanzen}
    return meta


if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    meta = sammle(src)
    json.dump(meta, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
    n_inst = sum(len(m["instanzen"]) for m in meta.values())
    print(f"{out}: {len(meta)} Prüfis, {n_inst} Segmentinstanzen")
