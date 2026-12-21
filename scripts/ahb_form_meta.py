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
import os
import re
import sys

# Werden automatisch erzeugt (UNH/UNS teilweise). Der UNB bleibt in der Meta, wenn der AHB
# ihn je Prüf-ID regelt (MSCONS: Anwendungsreferenz DE0026, Codevergabestelle DE0007):
# Generator (Auswahl DE0026) und Validator (EG-R22/R23) werten ihn aus; 18.12.2026.
RAHMEN = {"UNZ", "UNT"}

CODE_RE = re.compile(r"^[A-Za-z0-9_.\-]{1,18}$")

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "werkzeuge"))
import baue_mig_aufbau  # noqa: E402

# Segmentaufbau laut MIG (Datenelement -> Stelle [Element, Komponente]) aus der erzeugten
# Datei _engine/daten/mig-aufbau.js (werkzeuge/baue_mig_aufbau.py). Gebraucht, wenn die
# Zwischendaten keine Stelle führen. STS ordnet werkzeuge/teile_sts_positionen.py zu.
_MIG = baue_mig_aufbau.lade()
AUFBAU = {tag: baue_mig_aufbau.stellen(tag, _MIG) for tag in (_MIG.get("segmente") or {}) if tag != "STS"}
# Codes, die laut MIG zum späteren Vorkommen eines Datenelements gehören, wenn die
# AHB-Tabelle beide Codelisten ohne Trennung hintereinander führt (CAV+Z91 C889 —
# 1. DE7110 Art des MSB Z39/Z40/Z41, 2. DE7110 Art der Leistungserbringung Z19/Z20).
ZWEITES_VORKOMMEN = {k: v for k, v in baue_mig_aufbau.zweites_vorkommen(_MIG).items() if k[0] != "STS"}


def setze_stellen(inst):
    """Stelle [pos, sub] je Datenelement aus dem MIG-Aufbau (_engine/daten/mig-aufbau.js).

    Die AHB-Tabelle listet die Datenelemente in der Reihenfolge des MIG; jedes DE wird
    der nächsten passenden Stelle hinter der vorigen zugeordnet. Ein DE ohne passende
    Stelle bleibt ohne Angabe (der Validator nimmt dann den Decoder). So führen die
    Metas auch ohne Zwischendaten mit Stellenangabe (Tabellen-Leser, Formatwache) die
    Stellen aller Datenelemente (Audit N-01). STS ordnet teile_sts_positionen zu.
    """
    des = [d for d in inst["des"] if not d.get("ergaenzt")]
    if des and all(d.get("pos") is not None for d in des):
        return  # Stellen kommen bereits aus den Zwischendaten
    aufbau = AUFBAU.get(inst["seg"])
    if not aufbau:
        return
    i = 0
    for d in des:
        j = next((k for k in range(i, len(aufbau)) if aufbau[k][0] == d["de"]), None)
        if j is None:
            continue
        if d.get("pos") is None:
            d["pos"], d["sub"] = aufbau[j][1], aufbau[j][2]
        i = j + 1


def _beginne_instanz(z, seg, zustand, instanzen):
    """Schließt die laufende Segmentinstanz ab und eröffnet eine neue; ein vorher
    gelesener Gruppenausdruck und Gruppenbedingungen gehen auf sie über."""
    if zustand["cur"]:
        instanzen.append(zustand["cur"])
    cur = {"sg": z.get("segment_group_key"), "seg": seg,
           "expr": (z.get("ahb_expression") or "").strip() if z["zeilentyp"] == "segment_status"
           else zustand["expr"] or "",
           "section": zustand["section"], "des": []}
    if z["zeilentyp"] == "segment_status" and zustand["expr"]:
        cur["sgExpr"] = zustand["expr"]
    if zustand["cond"]:
        cur["bedingungen"] = zustand["cond"]
    zustand["cur"] = cur
    zustand["expr"] = zustand["cond"] = None
    return cur


def _gruppenzeile(z, zustand):
    """Segmentstatus ohne Segment = Zeile der Segmentgruppe (Ausdruck, Bedingungen)."""
    e = (z.get("ahb_expression") or "").split("\t")[0].strip()
    if e:
        # Über zwei Tabellenzeilen umbrochener Gruppenausdruck („Muss [517] ⊻“ /
        # „[518] ⊻ … ⊻ [537]“, REMADV 33003 SG7): zusammensetzen statt den
        # ersten Teil zu verwerfen.
        bisher = zustand["expr"]
        if bisher and (re.search(r"[⊻∧∨(]\s*$", bisher) or re.match(r"^[⊻∧∨)\[]", e)):
            zustand["expr"] = bisher + " " + e
        else:
            zustand["expr"] = e
    c = (z.get("conditions") or "").strip()
    if c:
        zustand["cond"] = c


def _vorkommen(cur, de, v, stelle):
    """Bisheriger DE-Eintrag, den die Zeile fortsetzt — oder None für ein neues Vorkommen.

    Wiederholtes Datenelement (PIA DE7143 Verwendungszweck NB/LF/ÜNB, FTX DE4440,
    FII DE3192 …): ein neues Vorkommen beginnt, wenn das DE schon geführt wird und
    die Zeile nicht die Codeliste der unmittelbar vorangehenden Zeile fortsetzt.
    Bis 18.12.2026 wurden alle Vorkommen in den ersten Eintrag gelegt."""
    if stelle is not None:
        # Stelle aus den Zwischendaten: dasselbe Vorkommen genau dann, wenn
        # DE und Stelle übereinstimmen — keine Ableitung aus der Zeilenfolge.
        return next((e for e in reversed(cur["des"])
                     if e["de"] == de and [e.get("pos"), e.get("sub")] == list(stelle)), None)
    ist_code = bool(v and CODE_RE.match(v))
    eintrag = next((e for e in reversed(cur["des"]) if e["de"] == de), None)
    if not (eintrag is not None and cur["des"][-1] is eintrag
            and cur.get("_letztes_de") == de and ist_code):
        return None
    # Derselbe Code ein zweites Mal im selben DE: neues Vorkommen (UTILMD STS+7
    # DE9013 E01/E03 als Transaktionsgrund und erneut „für Lieferende bei
    # befristeter Anmeldung", MIG S2.2 dritte C556-Wiederholung).
    if any(c[0] == v for c in eintrag["codes"]):
        return None
    zweites = ZWEITES_VORKOMMEN.get((cur["seg"], de), set())
    if v in zweites and not any(c[0] in zweites for c in eintrag["codes"]):
        return None
    return eintrag


def _trage_ein(eintrag, v, n, expr):
    """Code, Pseudo-Code oder Freitext-Charakteristik in den DE-Eintrag übernehmen."""
    if v and CODE_RE.match(v):
        if not any(c[0] == v for c in eintrag["codes"]):
            eintrag["codes"].append([v, n, expr])
        return
    # Pseudo-Code (Namensfragment aus der Extraktion) -> als Name führen;
    # Zeile ohne Code = Freitext-Charakteristik des DE
    if not eintrag["name"]:
        eintrag["name"] = v or n
    if not eintrag["expr"]:
        eintrag["expr"] = expr


def _datenzeile(z, zustand, instanzen):
    seg = z.get("segment_code")
    cur = zustand["cur"]
    if seg and (cur is None or seg != cur["seg"]):
        # Verwaiste Datenzeile (Segmentstatus durch Tabellensplit verloren):
        # neue Instanz aus den Zeilenangaben selbst eröffnen
        cur = _beginne_instanz(z, seg, zustand, instanzen)
    if cur is None:
        return
    de = z["data_element"]
    v, n = z.get("value_pool_entry"), (z.get("name") or "").strip()
    expr = (z.get("ahb_expression") or "").strip()
    if (z.get("conditions") or "").strip() and z["conditions"] not in (cur.get("bedingungen") or ""):
        cur["bedingungen"] = ((cur.get("bedingungen", "") + "\n" + z["conditions"]).strip())
    stelle = z.get("stelle")
    eintrag = _vorkommen(cur, de, v, stelle)
    if eintrag is None:
        eintrag = {"de": de, "name": n, "expr": expr, "codes": []}
        if stelle is not None:
            eintrag["pos"], eintrag["sub"] = stelle[0], stelle[1]
        cur["des"].append(eintrag)
    cur["_letztes_de"] = de
    _trage_ein(eintrag, v, n, expr)


def _ergaenze_felder(instanzen):
    """Eingabefelder ohne Pflicht ergänzen, die der AHB nicht immer führt."""
    for i in instanzen:
        # LOC ohne DE3225: ID-Feld als Eingabemöglichkeit ergänzen, aber OHNE Pflicht
        # und als ergänzt markiert. Manche AHB sehen die Lokationsangabe wirklich ohne
        # Objekt-ID vor (MSCONS 13006 „Messwert Storno“: nur LOC+172, AHB 3.2 vom 01.10.
        # und 19.11.2026; Abgleich mit Marktnachrichten 14.12.2026). Als Pflicht („X“)
        # verlangte der Generator eine ID und der Validator meldete sie als fehlend.
        if i["seg"] == "LOC" and not any(e["de"] == "3225" for e in i["des"]):
            i["des"].append({"de": "3225", "name": "Objekt-ID (Bezeichnung)", "expr": "",
                             "codes": [], "ergaenzt": True})
        # Wie bei LOC: Eingabefeld ohne Pflicht, als ergänzt markiert — z. B. QUOTES
        # 15005 führt im PRI+CAL keinen Preis (AHB QUOTES 1.1a).
        if i["seg"] == "PRI" and not any(e["de"] == "5118" for e in i["des"]):
            i["des"].append({"de": "5118", "name": "Preis, Betrag", "expr": "", "codes": [],
                             "ergaenzt": True})


def lies_instanzen(zeilen):
    """Segmentinstanzen einer Prüf-ID aus den Zeilen der Zwischendaten."""
    instanzen = []
    zustand = {"cur": None, "section": None, "expr": None, "cond": None}
    for z in zeilen:
        zt = z["zeilentyp"]
        if zt == "segmentname":
            s = (z.get("section_name") or "").replace("\n", " ").strip()
            if s and not s.startswith("EDIFACT Struktur"):
                zustand["section"] = s
        elif zt == "segment_status" and z.get("segment_code"):
            cur = _beginne_instanz(z, z["segment_code"], zustand, instanzen)
            if (z.get("conditions") or "").strip():
                cur["bedingungen"] = ((cur.get("bedingungen", "") + "\n" +
                                       z["conditions"]).strip())
        elif zt == "segment_status":
            _gruppenzeile(z, zustand)
        elif zt == "datenelement" and z.get("data_element"):
            _datenzeile(z, zustand, instanzen)
    if zustand["cur"]:
        instanzen.append(zustand["cur"])
    for i in instanzen:
        i.pop("_letztes_de", None)
        setze_stellen(i)
    _ergaenze_felder(instanzen)
    # Rahmensegmente entfernen (werden vom Generator erzeugt)
    return [i for i in instanzen if i["seg"] not in RAHMEN]


def sammle(json_dir):
    meta = {}
    for f in sorted(glob.glob(f"{json_dir}/*.json")):
        with open(f, encoding="utf-8") as fh:
            d = json.load(fh)
        meta[d["meta"]["pruefidentifikator"]] = {
            "beschreibung": (d["meta"].get("beschreibung") or "").strip(),
            "instanzen": lies_instanzen(d["lines"])}
    return meta

if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    meta = sammle(src)
    json.dump(meta, open(out, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, separators=(",", ":"))
    n_inst = sum(len(m["instanzen"]) for m in meta.values())
    print(f"{out}: {len(meta)} Prüfis, {n_inst} Segmentinstanzen")
