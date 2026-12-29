# Skripte

Jede Datei in `scripts/` steht in genau einer der Tabellen. `scripts/test_werkzeug_inventar.js`
prüft das in der Regression: Eine Datei, die hier fehlt, oder ein Test, den
`regression_alle.js` nicht startet, macht die Regression rot. So bleiben keine verwaisten
Skripte liegen.

## Regression und Tests

| Datei | Aufgabe |
|---|---|
| `regression_alle.js` | Startet alle Prüfungen (Node-Tests, Golden-Ziele, Browser-Tests); `--schnell` ohne Browser, `--golden-update`. |
| `test_*.js` | Einzeltests; jeder wird von `regression_alle.js` gestartet. |
| `test_leser.py` | Lesertests der Werkzeuge, die aus den Zwischendaten lesen, mit selbst gebauten Beispielen (über `test_leser.js`). |
| `test_stellenquote.js` | Jede Formular-Meta führt für mindestens 99 % der Datenelemente die Stelle im Segment (Audit N-01). |
| `test_seitenhilfe.js` | Gemeinsame Bausteine der Werkzeugseiten (`_engine/seitenhilfe.js`, `EdiGrund.codevergabe`) und Wächter gegen Kopien in Seiten und Engine (Audit N-03). |
| `test_fach_ausgabe.js` | Browser: fachliche Ausgaberegeln der Generatorseiten — MSCONS UNS+D an der AHB-Stelle (vor SG5), Datumsformat 304 mit Sekunden (IFTSTA, UTILTS, MSCONS), CONTRL-Syntaxfehlermeldung in der Nachricht mit UCI DE0083 = 4. |
| `test_reihenfolge_kalender.js` | Validator: Segmentreihenfolge nach AHB/MIG (Gruppenwiederholung und Qualifier-Varianten erlaubt, sonst Fehler) und Kalendergültigkeit der DTM-Werte (Monat, Tag, Schaltjahr, Uhrzeit). |
| `test_pflicht_de.js` | Validator: leere Pflicht-Datenelemente positionsgenau (Stelle aus der Meta), auch bei „X [911]“-Ausdrücken mit Hinweis-/Formatverweisen; bedingte Ausdrücke, Codestatus-Hinweise, ungenutzte NAD-Anschrift und Ersatzzuordnungen bleiben ohne Meldung. |
| `test_mig_laenge.js` | Validator: Feldformate je Qualifier (auch Qualifier außerhalb des MIG-Beispiels, z. B. PARTIN NAD+DEB) und für jede Wiederholung einer Datenelementgruppe (Straße, Name, Freitext, Kontoinhaber); CAV-MP-ID nach Format. |
| `test_validator_standwahl.js` | Browser: Validator wählt bei gleicher UNH-Kennung den Formatstand nach Nachrichtendatum (DTM+137, deutsche Zeit), z. B. UTILTS 25004 CTA/COM ab FV2610 nicht mehr vorgesehen. |
| `pruefe_paket.js` | Paketinhalt und Versionsangaben (auch im Release-Workflow). |
| `pruefe_pid_konsistenz.js` | Prüf-IDs in Meta, Registry und Seiten stimmen überein. |
| `pruefe_daten_html.js` | Erzeugte Daten enthalten kein ausführbares HTML. |
| `pruefe_datenstruktur.js` | Struktur der erzeugten Daten (Format-Wache). |
| `pruefe_aenderungspfade.js` | Format-Wache: nur erlaubte Pfade geändert. |
| `aenderungsliste.js` | Format-Wache: Änderungsliste einer neuen Fassung. |
| `referenz_validierung.js` | Validiert die Referenznachrichten (`npm run referenz`). |
| `analyse_seiten_pflichtgruppen.js` | Hilfsmodul für `test_seiten_pflichtgruppen.js`. |
| `kette_pruefung.js` | Gemeinsamer Ablauf der Browser-Tests zu den Prozessketten: durchspielen, Inhalte vergleichen, auf der Validatorseite prüfen. |
| `kette_verlaeufe.js` | Spielt für die Browser-Tests der Prozesskette alle Verläufe einer Ausgangslage durch. |
| `formatstaende.js` | Formatstände und UTILMD-Ziele für die Node-Skripte (aus `werkzeuge/formatstaende.json`). |

## Datenerzeugung (Pipeline)

| Datei | Aufgabe |
|---|---|
| `ahb_form_meta.py` | Formular-Meta aus den AHB-Zwischendaten (über `werkzeuge/baue_form_meta.py`). |
| `mig_formate_extractor.py` | Feldformate je Segment und Qualifier aus dem MIG → `_engine/daten/mig-formate.js`. |
| `codelisten_extractor.py` | Codelisten aus den BDEW-Codelisten-PDF (Format-Wache). |
| `baue_antwort_mappings.py` | Antwortzuordnungen aus der Anwendungsübersicht. |
| `baue_validator_registry.py` | Registry der Validator-Ziele aus der Formular-Meta. |
| `baue_pid_regeln.js` | Kuratierte UTILMD-Regeldateien `_regeln.js`; Eingaben `logik_strom.json`, `logik_gas.json`, `overrides_strom.json`, `overrides_gas.json`. |
| `logik_strom.json`, `logik_gas.json`, `overrides_strom.json`, `overrides_gas.json` | Eingaben von `baue_pid_regeln.js`. |
| `extract_bedingungen.py`, `generate_bedingungen_js.py` | Grundtabelle der UTILMD-`_bedingungen.js` aus dem AHB-Text (Erststand); laufende Pflege über `werkzeuge/ergaenze_bedingungstexte.py`. |

## Manuell (Doku und Auswertung)

Duplikatsmessung: `npx jscpd --config .jscpd.json .` im Projektordner. Die Konfiguration
nimmt die aus `_vorlagen/` erzeugten Seiten und die erzeugten Daten aus — sie sind keine
Kopien im Sinne der Pflege, gemessen wird die Vorlage. Ohne die Konfiguration zählt jscpd
jede erzeugte Seite als Duplikat ihrer Vorlage und die Quote ist nicht aussagekräftig.

| Datei | Aufgabe |
|---|---|
| `baue_befundkennungen.js` | Erzeugt `docs/BEFUNDKENNUNGEN.md` aus dem Befundkatalog; `--pruefen` läuft in `test_befund_ids.js`. |
| `analyse_selbstvalidierung.js` | Befundliste der Selbstvalidierung über die Golden-Ziele, klassifiziert (JSON-Zeilen). |
| `baue_gpke_uebersicht.py` | GPKE-Übersicht Initial-/Antwortnachrichten als XLSX aus der Anwendungsübersicht. |
