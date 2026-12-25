# Extraktionswerkzeuge

Stand: 01.12.2026

Diese Python-Skripte erzeugen die Datenbasis des EdifactGenerators **maschinell aus den
Originaldokumenten** des BDEW (AHB, MIG, EBD, Codelisten, Allgemeine Festlegungen,
Anwendungsübersicht). Sie laufen nicht im Browser und werden für die Benutzung des
Generators nicht gebraucht — sie liegen hier, damit jede Angabe im Werkzeug bis zu ihrer
Quelle nachvollziehbar bleibt und eine neue Dokumentfassung ohne Handarbeit einfließen kann.

## Voraussetzungen

* Python 3.11
* Python-Pakete laut `werkzeuge/requirements.txt` (`pip install -r werkzeuge/requirements.txt`)
* `pdftotext` (Paket `poppler-utils`) für die Codelisten-PDF
* Die BDEW-Dokumente im Spiegel `eem/edi_energy_de/<FV>/` bzw. in der Wissensdatenbank.
  **Die Dokumente selbst gehören nicht in dieses Repository** (siehe `.gitignore`) — sie
  sind beim BDEW zu beziehen.

## Arbeitsordner

Die Skripte erwarten **den Ordner oberhalb des Repositorys** als Arbeitsverzeichnis und
sprechen von dort aus mehrere Geschwisterordner an:

```
<Arbeitsordner>/
├── eem/edi_energy_de/<FV>/     Spiegel der Originaldokumente (DOCX/PDF)
├── ahbdaten/                   Zwischenergebnisse der Extraktion (JSON)
└── edigen/EdifactGenerator/    dieses Repository
    └── werkzeuge/              diese Skripte
```

### Zwischendaten `ahbdaten/`

Gegliedert nach Formatstand, Gruppierung und Nachricht, wie die Datenordner des Repositorys. Alle
Werkzeuge greifen über `zwischendaten.py` zu; BDEW_Reader (ab 0.20.0) legt seine Ausgabe genauso ab.

```
ahbdaten/
├── FV2610/
│   ├── Stammdaten/UTILMD/Strom/
│   │   ├── ahb/55001.json          je Prüfidentifikator
│   │   ├── mig.json                Segmentaufbau des Formats
│   │   └── mig_dokument.json       MIG, wie es im Dokument steht
│   └── Codelisten/
│       ├── codelisten.json         eigenständige Codelisten
│       └── EBD/ebd.json            EBD-Dokument
├── FV2604/ …
└── sts_struktur.json, extraktionsbericht.json, bdew_pdf_stand.json    übergreifend
```

Einen Bestand in der Ablage bis 25.12.2026 (`ahbdaten/<FV>/<Prüfi>.json`, `mig/`, `ebd/` … daneben)
stellen Pipeline und `lies_bdew_pdf.py` selbst um; einzeln: `python3 werkzeuge/zwischendaten.py`.

Je Prüfidentifikator eine Datei:
`meta` (Quelle, Layout) und `lines` (eine Zeile je Gruppe, Segment, Datenelement
oder Code mit `ahb_expression`, `conditions`, `data_element`, `index`, `name`,
`section_name`, `segment_code`, `segment_group_key`, `segment_id`,
`value_pool_entry`). Ergänzend gilt:

- `stelle: [element, komponente]` (optional) — die Position des Datenelements im
  Segment, 0-basiert hinter dem Segmentkennzeichen. Ist sie gesetzt, übernimmt
  `ahb_form_meta` sie als `pos`/`sub`; sonst ermittelt der Aufbau die Stelle wie
  bisher. So bleiben gleichnamige Datenelemente (C556, C240, C889 …) getrennt.
- `meta.vorrang: true` — die Datei stammt aus einer strukturierten Vorlage und hat
  Vorrang vor der Tabellenextraktion: `extrahiere_alle` überschreibt sie nicht. Solche Dateien
  schreibt `lies_bdew_pdf.py` aus den PDF; die DOCX-Leser ergänzen nur, was dort fehlt.
- Die Formular-Meta führt je Prüf-ID `quelle`, `stand` und ggf. `vorrang`. Läuft die
  Pipeline ohne Zwischendaten mit Vorrang (frischer Klon ohne BDEW_Reader), bleiben solche
  Einträge – ebenso `mig-formate.js`, `sts-struktur.js`, `nad-aufbau.js` und die
  Bedingungstexte – erhalten, solange die Tabellenfassung nicht jünger ist. Eine
  Fehlerkorrektur mit jüngerem Stand ersetzt sie (`spiegel.tabellenfassung_gilt`,
  `spiegel.behalte_vorrang`). Ohne Stellenangabe setzt `ahb_form_meta` die Stellen
  aus `_engine/daten/mig-aufbau.js`; `scripts/test_stellenquote.js` verlangt ≥ 99 %.
- Fehlt die Anwendungsübersicht, behält `baue_form_meta` die bisherigen Bezeichnungen.
- `erlaubte_codes` (optional) — je Bedingung die Codes der Codeliste, auf die sie verweist
  („nur die Artikelnummern …, die mit dem entsprechenden Prüfidentifikator versehen sind“),
  mit Kapitel, offenen Punkten und Einschränkungen; Grundlage für `baue_erlaubte_codes`.
- `prozessschritte` (optional) — Schritte der Anwendungsübersicht mit ihrem EBD; Grundlage für
  `baue_ebd_schritte`. Führt die Übersicht keine EBD-Spalte (3.3), stammt das EBD aus der
  nächsten Fassung, sofern Schritt und EBD dort dieselben sind; `ebd_aus` nennt sie dann.
- `Codelisten/EBD/ebd.json` (optional) — Prüfschritte, Antwortcodes und Codelisten des EBD-Dokuments;
  Grundlage für `baue_vergleichsdaten`.
- `mig_dokument.json` (optional) — das MIG, wie es im Dokument steht, mit
  Bemerkungen, Beispielen und Erläuterungen, samt UNA/UNB/UNZ aus den Allgemeinen Festlegungen, und
  `Codelisten/codelisten.json` (optional) — Tabellen und Kapiteltexte der eigenständigen
  Codelisten; beide nur für `baue_vergleichsdaten`.
- `bedingungen`, `pakete`, `paket_texte` (optional) — Bedingungskatalog, Paketvoraussetzungen und der Wortlaut
  der Pakettabelle; Grundlage für `lies_pakete` und `baue_vergleichsdaten`.
- `mig.json` (optional) — der Segmentaufbau des Formats: je
  Segment Kennzeichen, Status, Wiederholbarkeit, Beispiel, Gruppenpfad und die Elemente
  mit Komponenten (Status, Format, Codes). Liegt er vor, lesen `baue_mig_aufbau`,
  `lies_sts_struktur`, `lies_nad_aufbau` und `mig_formate_extractor` daraus; sonst
  lesen die drei letzten die MIG-DOCX, und `mig-aufbau.js` bleibt unverändert.

Aufruf also z. B. `python3 edigen/EdifactGenerator/werkzeuge/extrahiere_alle.py`
bzw. — wie in der Chronik notiert — `python3 werkzeuge/…` aus einem Ordner, in dem
`werkzeuge/` verlinkt ist.

## Reihenfolge — als Pipeline (Umbauplan Phase 4)

Der komplette Extraktionslauf fährt über **`werkzeuge/pipeline.py`** am Stück und in
erzwungener Reihenfolge; dahinter läuft der Registry-Neubau und die Regression:

```bash
python3 werkzeuge/pipeline.py                    # kompletter Lauf + Smoke
python3 werkzeuge/pipeline.py --volle-regression # … mit voller Regression
python3 werkzeuge/pipeline.py --ab ergaenze_zeitscheiben   # Teil-Lauf ab Schritt
python3 werkzeuge/pipeline.py --nur-pruefen      # nur Zeitscheiben-Bestand + Smoke
```

Die Einzelschritte in Pipeline-Reihenfolge (weiterhin auch einzeln lauffähig):

```bash
python3 werkzeuge/lies_bdew_pdf.py              # alle PDF beider Formatstände -> ahbdaten/ (BDEW_Reader)
python3 werkzeuge/extrahiere_alle.py            # DOCX der AHB: ergänzt, was in den PDF-Daten fehlt
python3 werkzeuge/baue_mig_aufbau.py            # Segmentaufbau aller Formate -> _engine/daten/mig-aufbau.js
python3 werkzeuge/baue_form_meta.py             # _form-meta.js je Generator-Ordner   (!)
python3 werkzeuge/teile_sts_positionen.py       # STS-Datenelemente auf ihre Position
python3 werkzeuge/saeubere_beschreibungen.py    # Bezeichnungen aus der Anwendungsübersicht
python3 werkzeuge/aktualisiere_utilmd_regeln.py # Feldauswahl (_regeln.js) gegen AHB
python3 werkzeuge/ergaenze_zeitscheiben.py      # Verwendungszeiträume in _regeln.js
python3 werkzeuge/repariere_bedingungen.py      # idempotent
python3 werkzeuge/ergaenze_bedingungstexte.py
python3 werkzeuge/korrigiere_prozess_meta.py    # Prozess-Meta gegen AHB und EBD
python3 werkzeuge/baue_prozessketten.py         # Folgenachrichten
python3 scripts/codelisten_extractor.py         # Codelisten-PDF -> codelisten.js
python3 werkzeuge/baue_aperak_regeln.py         # APERAK-Prüfgrundlagen (Spalten Fehler/Anerkennung) -> pruef-ids/
python3 werkzeuge/lies_aperak_ahb.py            # APERAK je Formatstand -> aperak-ahb.js
python3 werkzeuge/lies_contrl_ahb.py            # -> contrl-ahb.js
python3 werkzeuge/baue_contrl_regeln.py         # -> pruef-ids/CONTRL_*.js (beide Formatstände)
python3 werkzeuge/lies_contrl_fehlercodes.py    # -> uci-fehlercodes.js
python3 scripts/baue_antwort_mappings.py        # -> antwort-mappings-generiert.js
python3 scripts/baue_validator_registry.py      # Registry folgt der neuen Meta
```

> **(!) `baue_form_meta.py` überschreibt alle 36 `_form-meta.js`.** Welche Prüf-IDs ein
> Ordner führt, liest es aus der vorhandenen `_form-meta.js`; Prüf-IDs ohne AHB-Daten
> bleiben unverändert, neue Prüf-IDs der AHB werden nur gemeldet. Es hat einmal die
> Zeitscheiben-Ergänzungen in 31 Prüf-IDs gelöscht. Strukturelle Nachbesserungen deshalb
> immer als eigenes Nachbearbeitungsskript fahren (Vorbild: `teile_sts_positionen.py`),
> nie in den Generator einbauen. Die Pipeline sichert das zusätzlich ab: Sie hält vor
> dem Lauf fest, welche Prüf-IDs Zeitscheiben-Felder führen, und bricht ab, wenn die
> Menge danach geschrumpft ist. Nach jedem Lauf die Regression fahren.

## PDF lesen (BDEW_Reader)

Maßgeblich ist das PDF. `lies_bdew_pdf.py` liest AHB, MIG, EBD, Anwendungsübersicht, Codelisten und
Allgemeine Festlegungen aller Formatstände mit dem [BDEW_Reader](https://github.com/sh-prog-edi/BDEW_Reader)
und schreibt `ahbdaten/` vollständig neu:

```bash
export BDEW_READER=<Ordner des Repositorys BDEW_Reader>   # PowerShell: $env:BDEW_READER = "…"
python3 werkzeuge/mako_wache.py spiegel --nur-pdf          # PDF laut Lock laden (SHA-256 geprüft)
python3 werkzeuge/lies_bdew_pdf.py                         # rund 80 PDF, 15 bis 30 Minuten
```

* Die PDF liegen je Formatstand vollständig unter `eem/edi_energy_de/<FV>/`, auch die Codelisten.
  Welche Fassung gilt, entscheidet `spiegel.aktuelle_dokumente`: höchste Version, dann Fehlerkorrektur
  bzw. außerordentliche Fassung vor der Ausgangsfassung, dann höchste fileId.
* Sind PDF und BDEW_Reader unverändert, wird nicht neu gelesen (`--erzwingen`).
* `ausgabe/wache/pdf.md` nennt Befunde der Leser und Dokumente, deren DOCX eine andere Fassung ist als
  das PDF. Ist ein PDF nicht lesbar, bricht der Lauf ab und `ahbdaten/` bleibt, wie es war.
* Fehlt der BDEW_Reader, wird der Schritt übersprungen.
* Neuer Formatstand: nach dem Eintrag in `formatstaende.json` einmal `mako_wache.py lock-pdf`.

## Entscheidungsbaum-Diagramme (EBD)

```bash
python3 werkzeuge/ebd_kette.py                  # läuft auch in pipeline.py mit
python3 werkzeuge/ebd_kette.py --erzwingen      # auch wenn die Fassung schon verarbeitet ist
python3 werkzeuge/ebd_baum_bericht.py           # lesbare Aufschlüsselung je Kapitel
```

`ebd_kette.py` wählt je Formatstand die jüngste EBD-DOCX (höchste fileId), liest sie
mit `ebd_docx_leser.py` in Blöcken zu 30 Schlüsseln, jeder in einem eigenen Prozess
(python-docx gibt den Speicher je Schlüssel nicht frei; am Stück über 6 GB), und schreibt
`ebd-antwortcodes.js` und `ebd-pfade.js`. Ist die Fassung schon verarbeitet, passiert
nichts. Die früheren Einzelschritte (`fuege_ebd_teile.py`, `baue_ebd_daten.py`) bleiben
für Sonderfälle.

* **Codelisten-Kapitel.** Kapitel ohne Baum (S_/G_/GS_-Codelisten) liefert ebdamame
  nicht. Seit 06.12.2026 liest sie `ebd_codelisten_leser.py` aus derselben DOCX
  (Überschrift „S_0059_…", Tabelle Code | Nutzung | [Bedingung |] Name; über einen
  Seitenumbruch geteilte Tabellen werden zusammengesetzt, Verweis-Kapitel wie G_0088
  „Es ist die Codeliste G_0079 zu nutzen." werden zu `alias`). Aus der vorigen
  Auswertung übernommen wird nur noch, was die neue Fassung gar nicht mehr führt.
  Einzeln: `python3 werkzeuge/ebd_codelisten_leser.py <EBD.docx> [--ziel x.json]`.
* **Bäume, an denen ebdamame scheitert** (Zeitgrenze, z. B. E_0406/E_0407 mit über 200
  Zeilen und wechselnder Spaltenzahl), liest `ebd_baum_leser.py` direkt aus den Tabellen
  (Nr. | Prüfschritt | Prüfergebnis | Code | Hinweis; verbundene Zellen zusammengefasst,
  Pfeil zum Folgeschritt in allen Schreibweisen). Wege und notwendige Antworten wie bei
  ebdamame. Einzeln: `python3 werkzeuge/ebd_baum_leser.py <EBD.docx> E_0406 E_0407`.
* **Welche Bäume Wege bekommen:** alle, die ein AHB nennt — in STS/AJT DE1131 und in
  AJT DE1082 (REMADV).
* **Zwingende Antworten statt aller Wege.** Je Antwortcode wird nicht jeder Pfad
  gespeichert, sondern die Antworten, die auf JEDEM Weg liegen: Eine Antwort ist
  notwendig, wenn der Code unerreichbar wird, sobald man genau diese Kante entfernt
  (`notwendige_antworten`). Linear statt kombinatorisch und exakt. Die frühere
  Aufzählung aller Wege lief bei E_0406/E_0407 stundenlang — das war der eigentliche
  Grund für die „hängenden" Kapitel, nicht ebdamame.

## Die Skripte im Einzelnen

### AHB lesen

| Datei | Aufgabe |
|---|---|
| `zwischendaten.py` | Ablage der Zwischendaten `ahbdaten/`: Orte je Prüf-ID, MIG, EBD und Codelisten; stellt einen früheren Bestand um. |
| `lies_bdew_pdf.py` | Erster Schritt der Pipeline: wählt je Formatstand die maßgeblichen PDF aus dem Spiegel, schreibt das Manifest und lässt den BDEW_Reader `ahbdaten/` erzeugen; Bericht `ausgabe/wache/pdf.md`. |
| `extrahiere_alle.py` | Klammer: bestimmt je AHB-DOCX das Tabellenlayout und ruft den passenden Leser. |
| `tabs_ahb_reader.py` | Klassisches Layout mit tabulatorgetrennten Spalten. |
| `nested_ahb_reader.py` | Verschachtelte Tabellen (ab FV2604/FV2610), liest über das Roh-XML. **Die Fassungen EINES Dokuments können verschiedene Layouts haben** — UTILMD AHB Strom 2.2 liegt als Korrekturfassung 19.11.2026 verschachtelt vor (189 Prüf-IDs), als Ursprungsfassung 01.04.2026 nicht (0 Prüf-IDs, braucht `tabs_ahb_reader`). Zwei Fassungen mit zwei verschiedenen Lesern zu vergleichen heißt, Leserunterschiede für Dokumentänderungen zu halten (Protokoll 84.1). |

### Generator-Daten erzeugen

| Datei | Aufgabe |
|---|---|
| `baue_form_meta.py` | Formular-Meta je Generator-Ordner (siehe Warnung oben). |
| `saeubere_beschreibungen.py` | Bezeichnungen je Prüf-ID aus der Anwendungsübersicht, ohne Trennartefakte. |
| `teile_sts_positionen.py` | Ordnet die Datenelemente der STS-Segmente ihrer Position zu (C556 mehrfach). |
| `lies_sts_struktur.py` | Liest den Aufbau des STS-Segments aus den MIG-DOCX → `sts-struktur.js`. |
| `baue_seiten.py` | Erzeugt die Generatorseiten (IFTSTA … UTILTS) und die UTILMD-Vollformulare aus `_vorlagen/generator.vorlage` bzw. `_vorlagen/vollformular.vorlage` mit den Angaben aus `_vorlagen/generatorseiten.json`; `--pruefen` meldet Abweichungen (Regression: `test_seiten_vorlage.js`). |
| `baue_mig_aufbau.py` | Segmentaufbau aller Formate (Element → Datenelementfolge, ungenutzte Stellen, Codes späterer Vorkommen) aus den MIG-Zwischendaten → `_engine/daten/mig-aufbau.js`; Grundlage für den Decoder des Validators, `ahb_form_meta` und `baue_contrl_regeln`. |
| `baue_erlaubte_codes.py` | Zulässige Codes der Codelisten je Prüf-ID und Datenelement (Artikelnummern, Artikel-ID, Konfigurationen, Verwendungszwecke, OBIS) aus `erlaubte_codes` der Zwischendaten → `_engine/daten/erlaubte-codes.js`. Wertet den AHB-Ausdruck als Menge aus (∧ Schnitt, ⊻/∨ Vereinigung); Prüfung im Validator (EG-C07, EG-C08). Klartexte aus `codebezeichnungen` der Zwischendaten für die Auswahl im Formular; fehlen sie dort, bleiben die bisherigen stehen. |
| `baue_ebd_schritte.py` | Prozessschritte (Sequenzdiagramm, Schritt, Rollen) mit ihrem EBD je Prüf-ID, aus `prozessschritte` der Zwischendaten nach `_engine/daten/ebd-schritte.js`; für das Auswahlfeld „Prozessschritt“ im Formular. Dazu, auf welche Prüf-ID welcher Schritt antwortet (`ebdAntwortAuf`), für die Vorwahl bei Antworten. |
| `baue_vergleichsdaten.py` | Inhalt der AHB (Segmente, Status, Codes, Bedingungen, Pakete, Seiten), Prozessschritte, MIG, EBD und eigenständige Codelisten je Formatstand nach `_engine/daten/vergleich/`, Grundlage von `versionsvergleich.html`. Nur aus Zwischendaten der PDF (`meta.layout: "pdf"`, `ahbdaten/ebd`, `mig_dokument`, `codelisten`); sonst bleiben die Dateien unverändert. |
| `lies_nad_aufbau.py` | Liest den qualifierabhängigen NAD-Aufbau (benutzte Gruppen, Wiederholungen je DE3035-Qualifier) aus den MIG-Segmentlayouts → `nad-aufbau.js`. |
| `lies_contrl_fehlercodes.py` | Liest die CONTRL-Codelisten DE0083/DE0085 **je Segment** (UCI/UCM/UCS/UCD) aus dem MIG CONTRL → `uci-fehlercodes.js`. Ersetzt die frühere handgepflegte Teilliste (Protokoll Abschnitt 74). |
| `baue_aperak_regeln.py` | Baut die Prüfgrundlagen der APERAK (`_form-meta.js`, `APERAK_Anerkennungsmeldung.js`, `APERAK_Fehlermeldung.js`) je Formatstand aus dem AHB APERAK — die Statusspalten Fehlermeldung/Anerkennungsmeldung getrennt, mit Gruppenstatus (z. B. SG2 RFF+TN „Soll [16]“). Läuft vor `lies_aperak_ahb.py`. |
| `lies_aperak_ahb.py` | Liest die APERAK-Fehlercodes (SG4 ERC DE9321) samt Pflicht-Ortsangaben und Bedingungen aus dem AHB APERAK → `aperak-ahb.js` (Protokoll Abschnitt 78). |
| `entferne_prozessschritt.py` | Nimmt eine Folgenachricht aus `prozessketten.js`, wenn die Anwendungsübersicht den Prozessschritt streicht. Entfernt nur genau benannte Einträge (Prüf-ID, Sequenz, Richtung) und bricht ab, wenn nicht **genau einer** passt. Anders als bei Codes wird hier entfernt: Ein angebotener Schritt, den der Prozess nicht kennt, führt zu einer zurückgewiesenen Nachricht — Stehenlassen ist hier das Risiko (Protokoll Abschnitt 86.5). Zwischenschritt; ein voller Pipeline-Lauf erzeugt dasselbe Ergebnis aus der neuen Anwendungsübersicht. |
| `ergaenze_codes.py` | Ergänzt fehlende Code-Werte aus der AHB-DOCX in `_form-meta.js` und die dazugehörigen Bedingungstexte in `_bedingungen.js`. **Nur hinzufügen, nie entfernen** (Begründung im Kopfkommentar: das Risiko ist einseitig) und **anhängen statt einsortieren**, damit die Vorbelegung und die Golden-Stände unverändert bleiben. Der Abschnitt gehört in den Vergleichsschlüssel — SG10 CAV 7111 trägt je Abschnitt verschiedene Wertemengen. `--extrakt` speichert die Extraktion zwischen (das Lesen der DOCX dauert Minuten), `--bericht`, `--trocken`, `--selbsttest` (Protokoll Abschnitt 85). |
| `ziehe_bedingungstexte_nach.py` | Zieht Bedingungstexte in `_bedingungen.js` aus der AHB-DOCX nach (über `nested_ahb_reader`). Ersetzt **nur beweisbare** Fälle: Versatz (der Live-Text gehört zu einer anderen Nummer), Abschneidung, Schreibweise — letztere nur, wenn die DOCX nicht schlechter ist, denn sie bricht Wörter um. Bedingungen mit Prüflogik-Overlay nie automatisch; einzelne offene Fälle mit `--auch <nr>` freigeben. `--bericht` schreibt die Gegenüberstellung, `--trocken` ändert nichts, `--selbsttest` läuft ohne BDEW-Dokumente (Protokoll Abschnitt 84). |
| `bedingungs_delta_live.py` | Reine Gegenüberstellung: Neuextraktion einer AHB-DOCX gegen die Texte in `_bedingungen.js`, ohne etwas zu ändern. Grundlage für die Beurteilung, bevor nachgezogen wird. |
| `lies_aenderungshistorie.py` | Liest die Tabelle „Änderungshistorie“ einer konsolidierten Lesefassung (DOCX und XLSX) → Änd-ID, Ort, Bisher/Neu, Grund, Status. Gibt Tabelle, JSON oder fertige Einträge für `dokumentenstand.js aenderungen[]` aus (Protokoll Abschnitt 83). **`--stand TT.MM.JJJJ` ist Pflicht, wenn nur die neue Korrektur gemeint ist**: Manche Historien sind kumulativ (Anwendungsübersicht), andere enthalten nur das Delta (MSCONS-AHB) — maßgeblich ist allein das Feld Status. Selbsttest ohne BDEW-Dokumente: `python3 werkzeuge/lies_aenderungshistorie.py --selbsttest`. |
| `lies_contrl_ahb.py` | Liest die tabellarische Darstellung des AHB CONTRL → `contrl-ahb.js`: Zulässigkeit der Codes **je Anwendungsfall**, AHB-Status samt Bedingungen je Segment/Segmentgruppe/DE und die Fließtextregeln zu einzelnen Fehlercodes (Protokoll Abschnitt 75). |
| `baue_contrl_regeln.py` | Baut aus `contrl-ahb.js` die Segmentregeln der drei CONTRL-Anwendungsfälle (`<Formatstand>/Servicenachrichten/CONTRL/pruef-ids/CONTRL_*.js`), die die AHB-Übersicht der CONTRL-Seite anzeigt. Der allgemeine Tabellenleser erkennt die CONTRL-Tabelle nicht. `--pruefen` meldet veraltete Dateien (Regression: `test_contrl_regeln.js`). |
| `ergaenze_zeitscheiben.py` | Verwendungszeitraum (SG6 RFF + DTM+Z25/Z26) in den UTILMD-Regeldateien. |
| `aktualisiere_utilmd_regeln.py` | Gleicht die kuratierten UTILMD-Regeldateien gegen den AHB ab. |
| `korrigiere_prozess_meta.py` | Prozess-Meta (Transaktionsgrund, EBD-Nummer, Antwortcode) gegen AHB und EBD. |
| `baue_prozessketten.py` | Folgenachrichten je Prüf-ID samt übernehmbarer Felder. |

### Bedingungen

| Datei | Aufgabe |
|---|---|
| `bedingungen.py` | Wertet AHB-Bedingungen so weit aus, dass Formularblöcke geschaltet werden können. |
| `repariere_bedingungen.py` | Behebt unmaskierte Zeilenumbrüche in `_bedingungen.js` (Sommer-/Winterzeit-Tabellen). |
| `ergaenze_bedingungstexte.py` | Sorgt dafür, dass zu jedem angezeigten Verweis `[nn]` auch der Klartext vorliegt; abgeschnittene Texte ersetzen keine vollständigen. |
| `lies_pakete.py` | Paketdefinitionen `[nP]` aus der Pakettabelle des AHB (Zwischendaten aus dem PDF) → `window.EdiPakete` in `_bedingungen.js` (Bedingungs-Hilfe). |
| `korrigiere_service_bedingungen.py` | Bedingungstexte APERAK/CONTRL gegen die Bedingungszellen des AHB. |

### Entscheidungsbäume

| Datei | Aufgabe |
|---|---|
| `ebd_docx_leser.py` | EBD aus der DOCX über **ebdamame**: Antwortcodes mit Hinweistext und Cluster, Prüfschritte, Verzweigungen, zwingende Antworten je Code. |
| `ebd_pdf_leser.py` | Ergänzt die Kapitel, die ebdamame nicht konvertiert — die reinen Codelisten der Servicenachrichten. |
| `fuege_ebd_teile.py` | Führt die Teilergebnisse der blockweisen Extraktion zusammen. |
| `baue_ebd_daten.py` | Erzeugt `_engine/daten/ebd-antwortcodes.js` und `ebd-pfade.js`. |
| `ebd_baum_bericht.py` | Lesbare Aufschlüsselung: je Kapitel eine Datei (Markdown und JSON), Sammelfassungen je Gruppe, Übersicht, Gesamtfassung. |

## Nach jedem Lauf

Die Regression fahren — sie deckt genau die Fehler auf, die eine Neuextraktion einschleppt:

```bash
node scripts/pruefe_pid_konsistenz.js
node _engine/tests/golden.js            # Abweichungen zuerst lesen, dann ggf. --update
node scripts/test_utilmd_seiten.js
node scripts/test_engine_pages.js
```

Arbeitet man an EINER AHB-MIG-Konstellation, gibt es die Teilregression als
schnelle Rückmeldung — sie ist aber **keine Liefergrundlage**:

```bash
node scripts/regression_alle.js --typ MSCONS --schnell   # Sekunden
node scripts/regression_alle.js --typ MSCONS             # einige Minuten
node scripts/regression_alle.js --typen                  # verfügbare Typen
```

## Feldauswahl-Datenschicht (seit 04.08.2026)

Die kuratierten Regel-Einzeldateien `pruef-ids/<PID>.js` und die `_pid-registry.js`
existieren nicht mehr — die Regeln liegen je Ziel in `pruef-ids/_regeln.js`
(Datendatei, `ahbRulesByPrufId`). Die Nachbearbeitungsskripte
(`aktualisiere_utilmd_regeln.py`, `ergaenze_zeitscheiben.py`,
`ergaenze_bedingungstexte.py`) sind auf die Datendatei umgestellt; gelesen und
geschrieben wird über **`werkzeuge/regeln_io.py`** — es serialisiert über Node im
Format des Migrators (`scripts/baue_pid_regeln.js`), damit kein Format-Rauschen
in die Git-Historie gerät (Selbsttest: `python3 werkzeuge/regeln_io.py <Repo>`).

## Welche Fassung gilt? (`spiegel.py`)

`werkzeuge/spiegel.py` ist der gemeinsame Ort für die Dokumentauswahl: je Formatstand und
Dateimuster die **jüngste Fassung = höchste fileId** im Spiegel `eem/edi_energy_de/FV…`.
Die MIG-Leser (`mig_formate_extractor.py`, `lies_nad_aufbau.py`, `lies_sts_struktur.py`)
nutzen ihn; `python3 werkzeuge/spiegel.py` zeigt die aktuelle Auswahl je Format.

## Formatwache (automatische Übernahme neuer Fassungen)

`werkzeuge/mako_wache.py` erkennt neue Fassungen auf der Plattform, auch reine
Fehlerkorrekturen derselben Version. Es baut den Spiegel nach
`werkzeuge/quellen.lock.json` nach und übernimmt Korrekturen samt Änd-IDs. Es läuft
täglich über `.github/workflows/format-wache.yml` und endet in einem Pull Request.
Beobachtet werden AHB, MIG, EBD, Anwendungsübersicht, Codelisten und Allgemeine
Festlegungen. Einrichtung, Ablauf und offene Lücken:
[`docs/AUTOMATISCHE_AKTUALISIERUNG.md`](../docs/AUTOMATISCHE_AKTUALISIERUNG.md).

```bash
python3 werkzeuge/mako_wache.py --selbsttest       # ohne Netz
python3 werkzeuge/mako_wache.py lock-aus-spiegel   # einmalig, im Arbeitsordner
python3 werkzeuge/mako_wache.py pruefen            # Exit 0 / 10 Korrektur / 20 Formatwechsel
python3 werkzeuge/mako_wache.py spiegel --nur-pdf  # nur die PDF laut Lock laden und prüfen
python3 werkzeuge/mako_wache.py lock-pdf           # gültige PDF je Formatstand ins Lock (neuer Formatstand)
```

## Hilfsdateien

| Datei | Aufgabe |
|---|---|
| `requirements.txt` | Python-Pakete der ganzen Pipeline. |
| `formatstaende.json` | **Die** Liste der Formatstände (Stand, Spiegelordner, Gültigkeit, Version der Anwendungsübersicht) und der kuratierten UTILMD-Ziele; gelesen über `spiegel.py` bzw. `scripts/formatstaende.js`. |
| `jsdaten.py` | Lesen und Schreiben der erzeugten Daten-Dateien (`var x = {…};`): ein Eintrag je Zeile, js-sicher, ohne Zeitstempel. |
| `requirements-formatwache.txt` | Gehashte Teilmenge für die Format-Wache im CI (`pip install --require-hashes`). |
| `mako_plattform.py` | Lokale Anbindung der BDEW-MaKo-Plattform: Abgleich des Quellen-Manifests mit den dort geführten Dokumenten (`--dokumente`). |
| `github_status.ps1` | Stand der überwachten GitHub-Workflows (Aufruf über `github_status.bat`). |

## Quellen-Manifest

Welche BDEW-Dokumente der Datenbasis zugrunde liegen (Name, Version, Gültigkeit,
BDEW-MAKO-fileId, Ablage in der Wissensdatenbank), steht maschinenlesbar in
**`docs/QUELLEN_MANIFEST.json`** — samt Zuordnung Formatstand+Nachrichtentyp →
AHB-Version/UNH-Kennung/Datenordner. Grundlage für den nächsten
Formatstand-Wechsel; bei neuen Dokumentfassungen mitpflegen.

