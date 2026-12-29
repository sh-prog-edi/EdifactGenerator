# EdifactGenerator – Deutscher Energiemarkt (MaKo)

[![CI](https://github.com/sh-prog-edi/EdifactGenerator/actions/workflows/ci.yml/badge.svg)](https://github.com/sh-prog-edi/EdifactGenerator/actions/workflows/ci.yml)
[![Formatwache](https://github.com/sh-prog-edi/EdifactGenerator/actions/workflows/format-wache.yml/badge.svg)](https://github.com/sh-prog-edi/EdifactGenerator/actions/workflows/format-wache.yml)

## Wozu das Projekt gut ist

Die Marktkommunikation im deutschen Energiemarkt läuft über EDIFACT-Nachrichten, deren
Aufbau der BDEW in Anwendungshandbüchern (AHB), Nachrichtenbeschreibungen (MIG),
Entscheidungsbäumen (EBD), Codelisten und den Allgemeinen Festlegungen regelt — mehrere
tausend Seiten, die sich halbjährlich ändern und laufend Fehlerkorrekturen erhalten.

Der EdifactGenerator hilft allen, die solche Nachrichten **testen, prüfen oder verstehen**
müssen — Fachbereiche von Lieferanten, Netzbetreibern und Messstellenbetreibern,
Software-Entwicklung, Test und Support:

- **Testnachrichten erzeugen**, die formal korrekt sind, ohne das AHB Zeile für Zeile
  abzuarbeiten,
- **eingehende oder eigene Nachrichten prüfen** und genau sehen, welches Segment gegen
  welche Regel verstößt,
- **Ablehnungen von Marktpartnern verstehen** (CONTRL/APERAK) und auf die Stelle in der
  eigenen Nachricht zurückführen,
- **Produktivnachrichten zu Testnachrichten umbauen**, ohne sie von Hand zu verändern.

Alles läuft im Browser — reines HTML/JS/CSS ohne Build-Tools, ohne Server und ohne
Datenübertragung: Nachrichten verlassen den eigenen Rechner nicht. Formulare und Prüfregeln
sind **maschinell aus den Originaldokumenten** des BDEW-MaKo-Portals gelesen, und eine
GitHub-Action („Formatwache") hält sie bei Fehlerkorrekturen des BDEW automatisch aktuell.

## Was das Projekt kann

- **Generator** je Nachrichtentyp und Prüf-ID: Formular ausfüllen, gültige EDIFACT-Nachricht
  erzeugen (zentrale Engine `_engine/ahb-form-engine.js`). Einheitliche 12-stellige
  Nachrichtenreferenz (UNB/UNH/UNT/UNZ), Tagesdatum, Kalender-Button an allen Datumsfeldern,
  MIG-Feldformat-Hinweise je Freitextfeld, Prozesstermine automatisch als Tagesbeginn
  deutscher Zeit in UTC (Sommer-/Winterzeit), Speichern als marktkonforme Übertragungsdatei
  (ISO 8859-1, Dateiname nach Allgemeinen Festlegungen 2.12).
- **Universeller Validator** (`validator.html`): Nachricht per Drag-&-Drop/Einfügen,
  automatische Erkennung von Typ, Formatstand und Prüf-ID (UNH + RFF+Z13), auch mehrere
  Nachrichten/Vorgänge je Datei. Geprüft wird gegen
  - AHB: Segmente, Qualifier, Codes, Pflichtangaben, bedingte Muss-Segmente (dreiwertige
    Auswertung der Bedingungen), Zuordnung der Segmente zu ihrer Segmentgruppe (SEQ),
  - MIG: Feldformate, Aufbau von STS und NAD, Wiederholungen,
  - EBD: Antwortcodes und ihr Cluster (Zustimmung/Ablehnung),
  - Codelisten (Konfigurationen, Artikel-IDs, OBIS, Verwendungszwecke, Ländercodes),
  - Allgemeine Festlegungen: Rahmen (UNA/UNB/UNZ), MP-ID mit Prüfziffer, Tagesgrenzen
    UB1/UB2/UB3 (Strom 00:00, Gas 06:00 Uhr deutscher Zeit).

  Jeder Befund trägt eine feste Kennung (`EG-…`, siehe
  [`docs/BEFUNDKENNUNGEN.md`](docs/BEFUNDKENNUNGEN.md)); der Prüfbericht lässt sich als
  **CSV (Excel) oder JSON exportieren**.
- **Antworten und Folgenachrichten**: aus einer geprüften Nachricht die passende Antwort
  vorbefüllen (z. B. UTILMD 55016 → 55017) sowie CONTRL/APERAK erzeugen; Folgenachrichten
  über Use-Case-Grenzen (GPKE Teil 2: Kündigung → Anmeldung → Abrechnungsdaten →
  Stammdatenänderungen) mit Übernahme von Marktpartnern, Marktlokation, Terminen und
  Zeitscheiben. Nennt das AHB der Antwort mehrere EBD, stellt das Formular den Prozessschritt
  ein, der laut Anwendungsübersicht auf die Ausgangsnachricht antwortet; bleiben mehrere
  möglich, stehen sie in der Auswahl vorn.
- **Ablehnungs-Abgleich** (`ablehnung-abgleich.html`): eigene Nachricht und Ablehnung des
  Marktpartners nebeneinander. Negative CONTRL: Zeiger (UCS/UCD) auf Segment, Datenelement
  und Zeichen zurückgerechnet; negative APERAK: Ortsangabe (FTX+Z02) im Rohtext gefunden —
  je Formatstand mit den Fehlercodes aus MIG/AHB CONTRL und AHB APERAK. Zuerst wird
  geprüft, ob die Antwort überhaupt zur Datei gehört.
- **Prozesskette** (`prozesskette.html`): Lieferantenwechsel, Ein- und Auszug, Neuanlage, Lieferende von NB an LF, Änderung der Abrechnungsdaten, Netznutzungsabrechnung, Sperren und Entsperren, Konfigurationen sowie Steuerung (Strom) nach GPKE, dazu Wechsel und Ende des Messstellenbetriebs, Messlokationsänderung, Ersteinbau von mME und iMS, die Abrechnung des Messstellenbetriebs, die Störungsbehebung, die Berechnungsformel die Werte (übermitteln, anfordern, reklamieren) und die Bestellung von Werten durch einen Energieserviceanbieter (ESA) nach WiM Strom als Simulation. Mit der Brille einer
  Marktrolle entscheiden, senden und empfangen; die Nachrichten entstehen aus einer gemeinsamen Ausgangslage, mit
  Bezug, Termin, Frist und Prüfergebnis. Ein Prozessdiagramm in der
  Form der GPKE zeigt den aktuellen Schritt, „Alle“ dazu die Zeitleiste mit den 21 Aktionen des Lieferbeginns. Antwortcodes ergeben
  sich aus den Prüfschritten der Entscheidungsbäume, die man auch selbst beantworten kann: mit Ablehnungen, ausbleibender
  Antwort, früherem Zuordnungsende, Aufhebung einer künftigen Zuordnung und abweichenden Stammdaten. Beim Ein-
  und Auszug gehört die Ersatz-/Grundversorgung für die Zeit des Leerstands dazu, bei der Neuanlage der tägliche Prüflauf des NB über
  60 Werktage, beim Lieferende auch die Nachrichten an den MSB nach einer Stilllegung.
  Abrechnungsdaten ändern LF, NB oder ÜNB, mit Bestellung per ORDERS oder Meldung eines Datenschiefstands.
  Die Netznutzungsabrechnung reicht vom Lieferschein über die Rechnung bis zu Reklamation, Storno und neuer Rechnung, auf Wunsch mit einem Fehler des NB. Das Postfach einer Rolle und die ganze Kette lassen sich als ZIP speichern.
- **Entscheidungsplan** (`entscheidungsplan.html`, in der Prozesskette ausklappbar): „Prozessablauf-Entscheidungsplan aus den
  Daten der Prozesskette“ mit allen Wegen, Bedingungen, Prüf-IDs und Antwortcodes. Er folgt dem Lauf der Simulation, auch im eigenen
  Fenster. Dazu jeder Entscheidungsbaum beider Formatstände als Plan. Speichern als PNG oder SVG.
- **Versionsvergleich** (`versionsvergleich.html`): zwei Formatstände nebeneinander — Segmente,
  Status, Codes und Bedingungstexte je Prüf-ID, dazu Prozessschritte, MIG (auch APERAK und CONTRL),
  EBD und Codelisten, mit den Seiten der veröffentlichten PDF. Fachliche und redaktionelle Änderungen sind getrennt; eine Änderung,
  die viele Prüf-IDs betrifft, steht einmal. Der Bericht lässt sich als HTML-Datei speichern.
- **Umbau Produktivnachricht → Testnachricht** (`umbau.html`): Segmente als editierbare
  Felder; der Umbau setzt Test-Kennzeichen, aktuellen Zeitpunkt, neue Referenzen und die
  erste Zeitscheibe je Vorgang; Vorgänge einzeln wählbar, Zähler neu berechnet.
- **Formatwache** (GitHub-Action, täglich): vergleicht das BDEW-MaKo-Portal mit dem
  eingefrorenen Quellenstand (`werkzeuge/quellen.lock.json`, AHB, MIG, EBD,
  Anwendungsübersicht, Codelisten, Allgemeine Festlegungen). Eine **Fehlerkorrektur** wird
  vollautomatisch übernommen — Dokumente laden, PDF mit dem
  [BDEW_Reader](https://github.com/sh-prog-edi/BDEW_Reader) lesen, gesamte Datenbasis neu erzeugen,
  Regression, Pull Request mit Änderungsübersicht je Prüf-ID. Eine **neue Formatversion**
  meldet sie als Issue. Einzelheiten:
  [`docs/AUTOMATISCHE_AKTUALISIERUNG.md`](docs/AUTOMATISCHE_AKTUALISIERUNG.md).
- **Einheitliches Design** (`_engine/edigen.css`) mit gespeicherter Hell-/Dunkel-Wahl.

## Aktueller Stand

**Stand: 27.12.2026 · Version 0.12.0-beta · Testphase**

| Formatstand | gültig | Stand der Daten |
|---|---|---|
| `202610` | ab 01.10.2026 (aktuell) | inkl. Fehlerkorrekturen vom 19.11.2026 (u. a. AHB UTILMD S2.2, EBD 4.3) |
| `202604` | 01.04.–30.09.2026 | abgeschlossen, bleibt für Altfälle erhalten |

| Thema | Nachrichtentypen |
|-------|------------------|
| Berichte | IFTSTA, INSRPT |
| Bestellvorgang | ORDCHG, ORDERS, ORDRSP, QUOTES, REQOTE |
| Bewegungsdaten | MSCONS |
| Rechnungsstellung | COMDIS, INVOIC, PRICAT, REMADV |
| Servicenachrichten | APERAK, CONTRL |
| Stammdaten | PARTIN, UTILMD (Strom + Gas), UTILTS |

**18 Nachrichtentypen je Formatstand** in **36 Formular-Metas mit zusammen 975
Prüf-ID-Formularen** (UTILMD Strom 187/189, UTILMD Gas 88/89). Der Validator deckt
dieselben Formatstände über die zentrale Registry ab (`_engine/daten/validator-registry.js`).

- **Regression grün**: 89 Läufe (`npm run regression`) — alle Prüf-IDs erzeugen fehlerfrei,
  Golden-Snapshots unverändert, Abgleich gegen AHB, MIG, EBD und Prozess-Meta ohne Befund,
  Node- und Browser-Tests (Playwright).
- **Formatwache in Betrieb** seit Dezember 2026: täglich per externem Auslöser plus zwei
  Zeitplänen; Nullläufe ohne Abweichung. Den Stand aller Workflows zeigt
  **`github_status.bat`** (Doppelklick, siehe unten).
- **Zuletzt hinzugekommen** (Dezember 2026, Einzelheiten im [`CHANGELOG.md`](CHANGELOG.md)):
  Prüfung der Tagesgrenzen UB1–UB3 auch in Alternativ-Ausdrücken, Zuordnung der Segmente
  zu ihrer SEQ-Gruppe (Validator und Generator), feste Befundkennungen und
  Prüfbericht-Export, EBD-Codelisten (S_/G_) automatisch aus dem EBD-Dokument, Codelisten und
  Allgemeine Festlegungen unter Beobachtung der Formatwache, APERAK je Formatstand,
  EBD-Prüfschritte auch für E_0406/E_0407, Regeln zur Übertragungsdatei (EG-R19–R21),
  ganz fehlende Pflicht-Segmentgruppen (EG-A11, je Vorgang) mit Eingabefeldern und
  Speichersperre in den UTILMD-Masken, PLZ-Pflicht nach Ländercode [268], Versionsvergleich
  zweier Formatstände, Auswahl der zulässigen Codes je Codeliste, Folgenachrichten und Antworten
  aus den Prozessabläufen, alle Daten über den BDEW_Reader aus den PDF.
  Vor Version 0.12.0-beta liefen drei fachliche und sieben Sicherheitsaudits; ihre Befunde
  sind behoben oder als offene Punkte dokumentiert (`docs/SICHERHEIT.md`).

Offene Punkte stehen in [`docs/OFFENE_ASPEKTE.md`](docs/OFFENE_ASPEKTE.md) — u. a. die
Prüfung gegen echte Marktnachrichten (Referenz), ein Marktpartner-Verzeichnis
(MP-ID → Marktrolle) und ein BO4E-Export. Wer neu einsteigt, beginnt mit
[`docs/UEBERGABE.md`](docs/UEBERGABE.md).

> Bekannte Grenzen: Ganz fehlende Pflichtgruppen mit Bedingung („Muss [n]") werden nur
> gemeldet, wenn die Bedingung sicher erfüllt ist. Bedingungen, die an der Marktrolle
> eines Partners hängen (z. B. IFTSTA 21010), bleiben offen, bis ein
> Marktpartner-Verzeichnis vorliegt.

## Stand der GitHub-Workflows abfragen

`github_status.bat` im Projektordner per Doppelklick starten (Windows). Das Skript liest
über die öffentliche GitHub-API, ohne Anmeldung und ohne etwas zu verändern:

- letzter Commit auf `main`,
- die letzten Läufe von **Formatwache**, **CI** und **Release** mit Auslöser und Ergebnis,
  bei der Formatwache zusätzlich, ob sie etwas gefunden hat,
- offene Pull Requests und Issues der Formatwache,
- Warnungen: fehlgeschlagener Lauf, Formatwache seit über 26 Stunden nicht gelaufen,
  CI seit über einer Woche nicht gelaufen, Termine in weniger als 30 Tagen
  (Token des Auslösers, Umstellung der API-Version).

Ohne Doppelklick: `powershell -NoProfile -ExecutionPolicy Bypass -File werkzeuge\github_status.ps1`.
Optional erhöht eine Umgebungsvariable `GITHUB_TOKEN` (nur Leserechte) das
Abfragekontingent von 60 auf 5000 Abfragen je Stunde.

## Schnellstart

```bash
git clone https://github.com/sh-prog-edi/EdifactGenerator.git
cd EdifactGenerator
# Entweder direkt öffnen …
xdg-open index.html            # macOS: open index.html
# … oder über einen lokalen Webserver
python3 -m http.server 8000    # dann http://localhost:8000/
```

Kein Build, keine Abhängigkeiten zur Laufzeit. `index.html` führt über Formatstand, Thema
und Nachrichtentyp zum passenden Generator; `validator.html` prüft eine beliebige
Nachricht ohne Vorauswahl.

Die Skripte unter `scripts/` und `_engine/tests/` (Regression) benötigen Node.js und
Playwright. Die Playwright-Version ist in der `package.json` **fest gepinnt** (passend
zum mitgelieferten Browser) — deshalb `npm install` ohne Paketnamen:
`npm install && npx playwright install chromium`.

Die Extraktionswerkzeuge unter `werkzeuge/` (Python) werden nur gebraucht, wenn die
Datenbasis aus einer neuen Fassung der BDEW-Dokumente neu erzeugt werden soll — siehe
[`werkzeuge/LIESMICH.md`](werkzeuge/LIESMICH.md). Die Dokumente selbst sind nicht Teil
dieses Repositorys.

## Änderungshistorie

Die vollständige Historie (jüngste zuerst) steht in [`CHANGELOG.md`](CHANGELOG.md)
und wird bei jeder Änderung am Projekt mitgepflegt.

## Ordnerstruktur

Angelehnt an das BDEW-Marktkommunikations-Portal, mit einer zentralen Engine und
formatspezifischen Daten je Regulierungsstand und Sparte:

```
EdifactGenerator/
├── index.html                     Startseite: Formatstand → Thema → Nachrichtentyp → Sparte
├── validator.html                 Universeller Import/Validator + Antwort-Panel
├── umbau.html                     Produktivnachricht -> Testnachricht (generischer Umbau)
├── ablehnung-abgleich.html        Eigene Nachricht gegen die Ablehnung (neg. CONTRL / APERAK)
├── prozesskette.html             Simulation einer Prozesskette mit der Brille der Marktrollen
├── entscheidungsplan.html        Prozessablauf-Entscheidungsplan im eigenen Fenster, alle Entscheidungsbäume
├── versionsvergleich.html        Vergleich zweier Formatstände (AHB je Prüf-ID, Bedingungen, Prozessschritte, MIG, EBD, Codelisten)
├── github_status.bat             Stand der GitHub-Workflows abfragen (werkzeuge/github_status.ps1)
├── _vorlagen/                     Vorlagen der Generatorseiten und UTILMD-Vollformulare (werkzeuge/baue_seiten.py)
├── _engine/                       ZENTRALE Engine (formatübergreifend, einmal gepflegt)
│   ├── ahb-form-engine.js         Formular-Engine: Formular + EDIFACT-Nachricht aus Formular-Meta
│   ├── ahb-validator.js           Parser + Validierung (AHB / MIG / EBD / Codelisten / AF)
│   ├── pruefbericht.js            Export des Prüfberichts (CSV/JSON, Befundkennungen EG-…)
│   ├── umbau.js                   Zerlegen/Serialisieren, Nachrichten- und Vorgangsgrenzen
│   ├── import-pruefung.js         Gemeinsame Importprüfung für Masken und Validator
│   ├── utilmd-maske.js            Kuratierte UTILMD-Masken: Feldauswahl-Sicht auf die Engine
│   ├── antwortcode-auswahl.js     EBD-Antwortcodes: Cluster- und Prüfschritt-gerechte Auswahl
│   ├── folgenachrichten.js        Folgeschritte des Geschäftsprozesses vorbefüllen
│   ├── bedingung-hilfe.js         Fragezeichen-Symbol mit Klartext zu jeder AHB-Bedingung
│   ├── stand.js                   Formatstand aus URL-Parameter bzw. Kalender-Zuständigkeit
│   ├── version.js                 Versions-/Standanzeige im Seitenkopf
│   ├── kapitel-sort.js            Kapitelreihenfolge des AHB für Auswahllisten
│   ├── edigen.css / theme.js      Gemeinsames Design, globales Theme (hell/dunkel)
│   ├── kalender.js                Kalenderblatt der Datumsfelder (selbst positioniert)
│   ├── codeauswahl.js             Auswahl der zulässigen Codes je Prüf-ID mit Klartext und Suche
│   ├── versionsvergleich.js       Versionsvergleich: Zuordnung und Bewertung; -ansicht.js: Anzeige und Bericht
│   ├── prozesskette.js            Prozesskette: Ausgangslage, Ablauf, Fristen, Nachrichten
│   ├── prozessdiagramm.js         Sequenzdiagramm der Prozesskette (SVG) mit dem aktuellen Schritt
│   ├── entscheidungsplan.js       Entscheidungsplan: Aufbau, Anordnung, SVG; -ansicht.js: Bedienung; .css: Leiste und Rahmen
│   ├── fristen.js                 Werktage, Feiertage und Zeitumrechnung nach GPKE
│   ├── layout.js                  Spaltenhöhe an den sichtbaren Bildschirm binden
│   ├── nachricht-speichern.js     Übertragungsdatei nach den Allgemeinen Festlegungen 2.12
│   ├── zip.js                     Mehrere Übertragungsdateien als ZIP bündeln
│   ├── daten/                     Formatübergreifende Datenbasis:
│   │   ├── validator-registry.js  Registry (Typ/Formatstand/Prüf-ID → Meta-Pfad + Seite)
│   │   ├── mig-aufbau.js          Segmentaufbau (Element -> Datenelementfolge) aus dem MIG
│   │   ├── mig-formate.js         Feldformate je Segment + Datenelement
│   │   ├── sts-struktur.js        Aufbau des STS-Segments je Nachricht (Gruppen C601/C555/C556)
│   │   ├── nad-aufbau.js          Qualifierabhängiger NAD-Aufbau laut MIG-Segmentlayout
│   │   ├── codelisten.js          Codelisten
│   │   ├── erlaubte-codes.js      Zulässige Codes der Codelisten je Prüf-ID, mit Klartext (AHB-Bedingungen)
│   │   ├── ebd-schritte.js        Prozessschritte je Prüf-ID mit ihrem EBD und den Nachrichten, auf die sie antworten
│   │   ├── vergleich/             Inhalt der AHB, MIG, EBD und Codelisten je Formatstand für den Versionsvergleich
│   │   ├── ebd-antwortcodes.js    EBD-Antwortcodes mit Cluster (EBD 4.2/4.3)
│   │   ├── ebd-pfade.js           Prüfschritte der Entscheidungsbäume und zwingende Antworten
│   │   ├── ablauf-lieferbeginn.js Ablaufdaten der Prozesskette „Lieferantenwechsel Strom“ (von Hand gepflegt)
│   │   ├── ablauf-einauszug.js    dasselbe für „Ein- und Auszug Strom“, baut auf dem Lieferantenwechsel auf
│   │   ├── ablauf-neuanlage.js    dasselbe für „Neuanlage Strom“
│   │   ├── ablauf-lieferende.js   dasselbe für „Lieferende von NB an LF Strom“
│   │   ├── ablauf-abrechnungsdaten.js dasselbe für „Abrechnungsdaten Strom“ (Netznutzung und Bilanzkreis)
│   │   ├── ablauf-netznutzung.js  dasselbe für „Lieferschein und Netznutzungsabrechnung Strom“
│   │   ├── ablauf-sperren.js      dasselbe für „Sperren und Entsperren Strom“
│   │   ├── ablauf-konfigurationen.js  dasselbe für „Konfiguration bestellen Strom“
│   │   ├── ablauf-stammdaten.js  dasselbe für „Stammdatenänderung Strom“
│   │   ├── ablauf-bilanzkreistreue.js  dasselbe für „Stammdaten zur Bilanzkreistreue Strom“
│   │   ├── ablauf-geschaeftsdaten.js  dasselbe für „Geschäftsdatenanfrage Strom“
│   │   ├── ablauf-erzeugung.js   dasselbe für „Lieferantenwechsel Strom, Erzeugung“
│   │   ├── ablauf-neuanlage-erzeugung.js  dasselbe für „Neuanlage Strom, Erzeugung“
│   │   ├── ablauf-zuordnung.js   dasselbe für „100-%-LF-Zuordnung Strom, Erzeugung“
│   │   ├── ablauf-msb-wechsel.js  dasselbe für „Messstellenbetreiberwechsel Strom“
│   │   ├── ablauf-msb-ende.js    dasselbe für „Ende des Messstellenbetriebs Strom“
│   │   ├── ablauf-melo-aenderung.js  dasselbe für „Messlokationsänderung Strom“
│   │   ├── ablauf-ersteinbau.js  dasselbe für „Ersteinbau mME und iMS Strom“
│   │   ├── ablauf-rechnungsabwicklung.js  dasselbe für „Rechnungsabwicklung Messstellenbetrieb Strom“
│   │   ├── ablauf-msb-abrechnung.js  dasselbe für „Abrechnung Messstellenbetrieb Strom“
│   │   ├── ablauf-stoerung.js    dasselbe für „Störungsbehebung Strom“
│   │   ├── ablauf-berechnungsformel.js  dasselbe für „Berechnungsformel Strom“
│   │   ├── ablauf-werte.js       dasselbe für „Werte übermitteln Strom“
│   │   ├── ablauf-werte-anforderung.js  dasselbe für „Werte anfordern Strom“
│   │   ├── ablauf-werte-reklamation.js  dasselbe für „Werte reklamieren Strom“
│   │   ├── ablauf-werte-typ2.js  dasselbe für „Werte nach Typ 2 und ESA Strom“
│   │   ├── ablauf-messwerte.js   Baustein für die Abläufe rund um Werte: MSCONS-Nachrichten, Beispielwerte, Fristen
│   │   ├── ablauf-messstelle.js  Baustein für die Abläufe zum Messstellenbetrieb: Gerätewechsel, Geräteübernahme, Stammdaten der Messlokation
│   │   ├── ablauf-steuerung.js    dasselbe für „Steuerung bestellen und beenden Strom“
│   │   ├── ablauf-versorgung.js   Baustein „Beginn der Ersatz-/Grundversorgung“ für die drei
│   │   ├── prozessketten.js       Geschäftsprozesse für die Folgenachrichten
│   │   ├── af-regeln.js           Allgemeine Festlegungen (GLN-Prüfziffer, UNB↔NAD, Zählungen)
│   │   ├── ahb-ergaenzungen.js    Regeln aus dem AHB-Fließtext, die nicht in der Tabelle stehen
│   │   ├── bedingung-eval.js      Auswertbare Form der AHB-Bedingungen (ohne JS-Interpreter)
│   │   ├── uci-fehlercodes.js     CONTRL-Codelisten DE0083/DE0085 je Segment (MIG CONTRL)
│   │   ├── contrl-ahb.js          AHB CONTRL: Zulässigkeit je Anwendungsfall, Status, Coderegeln
│   │   ├── aperak-ahb.js          AHB APERAK: Fehlercodes SG4 ERC, Pflicht-Ortsangaben, Bedingungen
│   │   ├── dokumentenstand.js     Fassung und Gültigkeit der zugrunde liegenden BDEW-Dokumente
│   │   ├── antwort-mappings.js    Kuratierte Antwort-Zuordnungen
│   │   └── antwort-mappings-generiert.js   Aus der Anwendungsübersicht generierte Zuordnungen
│   └── tests/                     Versionsfähige Regression (harness, domsim, selfvalidate, golden)
├── scripts/                       Regression (Node) und Hilfsskripte
├── werkzeuge/                     Extraktion aus den BDEW-Dokumenten (Python, siehe werkzeuge/LIESMICH.md)
├── docs/                          Dokumentation (Übersicht in docs/README.md)
├── .github/workflows/             CI (ci.yml) und Veröffentlichung (release.yml)
├── <Thema>/<Typ>[/Sparte]/        GENERATOR-SEITEN — je Nachrichtentyp genau EINE Seite;
│   ├── index.html                 der Formatstand kommt als URL-Parameter (?stand=JJJJMM,
│   └── vollformular.html          Auflösung in _engine/stand.js). Nur UTILMD Strom und Gas
│                                  führen zusätzlich ein Vollformular (alle AHB-Felder ohne
│                                  kuratierte Feldauswahl). Themen: Berichte (IFTSTA,
│                                  INSRPT), Bestellvorgang (ORDCHG, ORDERS, ORDRSP, QUOTES,
│                                  REQOTE), Bewegungsdaten (MSCONS), Rechnungsstellung (COMDIS,
│                                  INVOIC, PRICAT, REMADV), Servicenachrichten (APERAK, CONTRL),
│                                  Stammdaten (PARTIN, UTILMD Strom + Gas, UTILTS)
├── 202604/                        DATEN des Formatstands 202604 (gültig 01.04.–30.09.2026)
└── 202610/                        DATEN des Formatstands 202610 (gültig ab 01.10.2026)
    └── <Thema>/<Typ>[/Sparte]/
        ├── pruef-ids/             Formatspezifische Daten:
        │   ├── _format.js             Nachrichtentyp, UNH-Kennung, Codevergabestellen
        │   ├── _form-meta.js          AHB-Struktur je Prüf-ID (Prüfgrundlage für alles)
        │   ├── _bedingungen.js        AHB-Bedingungen mit Klartext und auswertbarer Logik
        │   ├── _prozess-meta.js       nur UTILMD: Vorbelegung je Prüf-ID (Grund, EBD, Antwortcode)
        │   └── _regeln.js             nur UTILMD: Feldauswahl-Daten der kuratierten Maske
        └── golden/                Golden-Master-Snapshot der erzeugten Nachrichten
```

Warum diese Trennung: **Formatanpassungen** (halbjährlich) betreffen fast nur *Daten*
(Segmentstrukturen, Bedingungen, Codes, PIDs) – die liegen pro Version/Sparte getrennt. Die
**Engine** (Parsing, Erzeugung, generische Prüfmechanik) ist formatübergreifend und wird einmal
zentral gepflegt. Sparte Strom/Gas ist getrennt, da MIG und AHB getrennt vorliegen und sich die
Bedingungen unterscheiden.

## Nutzung

Startseite `index.html` über einen lokalen Webserver öffnen (VS Code „Live Server" oder
`python3 -m http.server`), dann Formatstand → Thema → Nachrichtentyp → Sparte wählen und den
Generator öffnen. Alternativ direkt eine Generator-Seite laden, z. B.
`Stammdaten/UTILMD/Strom/index.html?stand=202610`, oder den `validator.html` zum
Prüfen/Beantworten vorhandener Nachrichten. Ohne `?stand=…` gilt die Kalender-Zuständigkeit
der Formatstände (202604 bis 30.09.2026, 202610 ab 01.10.2026). Die Seiten laden die Engine
relativ aus `_engine/` und ihre formatspezifischen Daten aus dem Datenordner des gewählten
Stands.

## Regression (versionsfähig)

Die Engine bleibt zentral, jede Version prüft sich mit ihren eigenen Daten. Der
Regressionstreiber `scripts/regression_alle.js` fährt alles am Stück — alle vier
Golden-Ziele plus sämtliche Testskripte:

```bash
npm install            # einmalig: Playwright (Version passend zum Browser gepinnt)
npm run smoke          # Node-Kern ohne Browser (< 1 Minute)
npm run regression     # volle Regression: 89 Läufe, rund 15 Minuten
npm run golden:update  # Golden-Snapshots NEU einfrieren — nur bei GEWOLLTER Änderung
npm run paket          # Paketprüfung: nichts im Repo, was nicht hineingehört
npm run referenz       # echte (lokale) Referenznachrichten prüfen, siehe docs/REFERENZNACHRICHTEN.md
```

**Teilregression je Nachrichtentyp** — für die Arbeit an einer einzelnen
AHB-MIG-Konstellation. Ausgewählt werden die Golden-Ziele des Typs, der
typunabhängige Kern und jede Testdatei, die den Typnamen nennt:

```bash
npm run regression -- --typ MSCONS            # nur was MSCONS berührt
npm run regression -- --typ UTILMD,QUOTES     # mehrere Typen
npm run smoke -- --typ MSCONS                 # dasselbe ohne Browser, Sekunden
node scripts/regression_alle.js --typen       # verfügbare Nachrichtentypen
```

Die Auswahl ist eine Heuristik über den Testquelltext: Ein Test, der einen Typ
generisch mitprüft, ohne ihn zu nennen, fällt heraus. Eine Teilregression ist
deshalb **keine Liefergrundlage** — die Ausgabe sagt das auch ausdrücklich, und
vor dem Ausliefern gilt weiterhin der volle Lauf.

Einzelläufe wie bisher:

```bash
# Ziel wählen (Standard: 202610 UTILMD Strom)
export EDIGEN_TARGET=202604/Stammdaten/UTILMD/Strom

# Je Ziel (vier Ziele: 202604/202610 x UTILMD Strom/Gas)
node _engine/tests/domsim.js           # Generator-Regression (UNT-Zähler, Testflag) aller PIDs
node _engine/tests/selfvalidate.js     # Selbstvalidierung (nur leere Muss-Platzhalterfelder erwartet)
node _engine/tests/golden.js           # Golden-Master: erzeugte Nachrichten zeichengenau vs. Snapshot
node _engine/tests/golden.js --update  # Snapshot nach GEWOLLTER Änderung neu einfrieren

# Node-Tests ohne Browser (laufen im smoke mit)
node scripts/pruefe_paket.js           # keine Originaldokumente/Referenznachrichten im Paket
node scripts/pruefe_pid_konsistenz.js  # alle Prüf-IDs gegen AHB, MIG, EBD und Prozess-Meta
node scripts/test_bedingung_hart.js    # harte vs. bedingte Muss-Klassifikation
node scripts/test_muss_validierung.js  # fehlendes Muss -> Fehler, bedingtes Muss -> Warnung
node scripts/test_sts_aufbau.js        # STS-Segment: jeder Code an seiner Stelle laut MIG
node scripts/test_de_muss_praesenz.js  # Muss-Datenelemente innerhalb vorhandener Segmente
node scripts/test_edi_zerlegung.js     # beide Leser zerlegen zeichengleich; Nachricht ohne UNT
node scripts/test_contrl_codelisten.js # CONTRL-Codelisten DE0083/DE0085 gegen das MIG
node scripts/test_contrl_ahb.js        # AHB CONTRL: Zulässigkeit je Anwendungsfall
node scripts/test_aperak_ahb.js        # AHB APERAK: Fehlercodes und Pflicht-Ortsangaben

# Browser-Tests (Playwright)
node scripts/test_utilmd_seiten.js     # kuratierte UTILMD-Masken
node scripts/test_engine_pages.js      # alle Generator-Seiten laden und erzeugen fehlerfrei
node scripts/test_html_escaping.js     # keine unmaskierten Fremdwerte in der Ausgabe
node scripts/test_edi_escaping.js      # Release-Zeichen in freien Eingabefeldern
node scripts/test_folgenachrichten.js  # Folgeschritte über Use-Case-Grenzen
node scripts/test_antwort_angebote.js  # „Antwort erzeugen“: Angebote, Sparte, Vorzeichen, Verweise
node scripts/test_servicenachrichten.js  # APERAK/CONTRL: Sparte, Fehlercodes je Ebene
node scripts/test_validator_inhalt.js  # Validator: Codelisten, Formate, Antwortcodes, leere Pflichtangaben
node scripts/test_masken_pflicht.js    # Pflichtangaben der UTILMD-Masken, Gruppen im Vollformular
node scripts/test_vorgangsnummer.js    # Vorgangsnummer (SG4 IDE): einheitlicher Namensaufbau
node scripts/test_abhaengige_segmente.js  # Segmente, die einander bedingen
node scripts/test_antwortcodes.js      # Antwortcode-Auswahl je Prüfschritt
node scripts/test_antwortketten.js     # Antwortnachricht aus importierter Nachricht
node scripts/test_bedingung_hilfe.js   # Klartext zu jeder angezeigten AHB-Bedingung
node scripts/test_ebd_abhaengigkeiten.js  # Antwortcodes: nur, was der Entscheidungsbaum erreicht
node scripts/test_version_zustaendigkeit.js  # Kalender-Zuständigkeit der Formatstände
node scripts/test_zeitscheiben.js      # Verwendungszeiträume (SG6 RFF + DTM+Z25/Z26)
node scripts/test_antwortregeln.js     # Antwortcodes nach Status und AHB-Bedingung
node scripts/test_ebd_schritte.js      # mehrere EBD: Nachrichteninhalt und Prozessschritt
node scripts/test_prozesskette.js      # Prozesskette im Browser, beide Wege; test_prozesskette_ablauf.js: Fristen und Ablaufdaten
node scripts/test_prozesskette_umzug.js # Prozesskette Ein- und Auszug: alle Ausgangslagen und Verläufe; ebenso test_prozesskette_neuanlage.js, test_prozesskette_lieferende.js, test_prozesskette_abrechnungsdaten.js, test_prozesskette_netznutzung.js, test_prozesskette_sperren.js, test_prozesskette_konfigurationen.js, test_prozesskette_messstelle.js (Wechsel und Ende des Messstellenbetriebs), test_prozesskette_technik.js (Messlokationsänderung, Ersteinbau), test_prozesskette_abrechnung.js (Rechnungsabwicklung und Abrechnung des Messstellenbetriebs), test_prozesskette_stoerung.js (Störungsbehebung, Berechnungsformel), test_prozesskette_werte.js (Werte übermitteln, anfordern, reklamieren), test_prozesskette_esa.js (Werte nach Typ 2, ESA mit Abrechnung), test_prozesskette_stammdaten.js (Stammdatenänderung, Bilanzkreistreue, Geschäftsdatenanfrage) und test_prozesskette_erzeugung.js
node scripts/test_entscheidungsplan.js  # Entscheidungsplan: alle Entscheidungsbäume, ganze Kette, eigenes Fenster
node scripts/test_versionsvergleich.js # Vergleich zweier Formatstände
node scripts/test_codeauswahl.js       # Auswahl der zulässigen Codes im Formular
node scripts/test_layout_kalender.js   # Eingabemaske und Kalender bleiben im Fenster sichtbar
node scripts/test_nachricht_speichern.js  # Übertragungsdatei: Name und Inhalt marktkonform
node scripts/test_umbau.js             # Produktivnachricht -> Testnachricht (umbau.html)
node scripts/test_umbau_pidzerlegung.js   # Vorgangsauswahl bei mehreren Prüf-IDs je Nachricht
node scripts/test_validator_komponenten.js  # Komponentenlage und Segmentzähler im Validator
node scripts/test_validator_mehrfach.js   # mehrere Nachrichten in einer Übertragungsdatei
node scripts/test_ablehnung_abgleich.js   # neg. CONTRL / APERAK gegen die eigene Nachricht
```

**Golden-Master + ältere Versionen:** Jede Version hält einen eingefrorenen Snapshot ihrer
erzeugten Nachrichten (`.../golden/messages.json`, deterministisch über festes Datum +
`Math.random`). Ein Regressionslauf jagt alle Versionen gegen die aktuelle zentrale Engine –
ändert ein Engine-Fix versehentlich die Ausgabe einer (auch älteren) Version, schlägt der Test
sofort an. So bleibt die Engine wartbar, ohne alte Versionen unbemerkt zu verändern.

## Neuen Nachrichtentyp / neue Version ergänzen

1. Version-/Themenordner anlegen (bzw. Platzhalter füllen), Sparte Strom/Gas nach Bedarf.
2. Formatspezifische Daten unter `.../<Sparte>/pruef-ids/` ablegen; Bedingungen mit den Skripten
   unter `scripts/` aus dem jeweiligen AHB erzeugen (siehe `docs/BEDINGUNGEN_EXTRAKTION.md`).
3. Generator-Seite `index.html` mit relativen Engine-Pfaden anlegen.
4. Eintrag im `MANIFEST` der Startseite `index.html` ergänzen (`href` = Pfad zur Generator-Seite).
5. Golden-Snapshot erzeugen: `node _engine/tests/golden.js --update`.

**Arbeitskonventionen** (bitte beibehalten): Beim Anlegen einer neuen Generierungsmöglichkeit
wird im selben Schritt der MANIFEST-Eintrag der Startseite gepflegt – ohne ihn ist der Generator
über die Startseite nicht erreichbar. Es wird immer zuerst die aktuell gültige Formatversion
gebaut, dann die zukünftige; gibt es zum Formatwechsel keine neue Version, werden die Daten der
bisherigen in beide Formatstand-Datenordner übernommen und in beiden Auswahlpfaden registriert
(die Seite selbst existiert seit Phase 3 nur einmal). Die Daten dieses Projekts
stammen ausschließlich aus den frei verfügbaren PDF.

## Lizenz

Veröffentlicht unter der [MIT-Lizenz](LICENSE) – © 2026 Steffen Haense. Kurz gefasst: freie
Nutzung, Änderung und Weitergabe unter Beibehaltung des Copyright- und Lizenzhinweises; ohne
Gewährleistung.

### Inhalte des BDEW

Die Formulare, Bedingungen, Codelisten und Prüfregeln sind maschinell aus den
**Anwendungshandbüchern, Nachrichtenbeschreibungen, Entscheidungsbaum-Diagrammen und
Codelisten des BDEW** abgeleitet, die auf dem MaKo-Portal frei zugänglich sind. Dabei werden auch Textbausteine übernommen —
Bedingungstexte, Codebezeichnungen und die Fragen der Entscheidungsbäume.

Diese Inhalte unterliegen den Rechten des BDEW und stehen **nicht** unter der MIT-Lizenz;
sie ist die Lizenz des Codes dieses Repositorys. Die Original-Dokumente selbst
(PDF) sind nicht Teil des Repositorys. Die Daten dieses Projekts stammen ausschließlich aus
den frei verfügbaren PDF. Wer das Repository nachnutzt oder weiterverbreitet, sollte die
Nutzungsbedingungen des BDEW für die jeweilige Fassung prüfen.

### Abhängigkeit von der Zugänglichkeit der BDEW-Dokumente

Dieses freie Projekt **steht und fällt mit der Zugänglichkeit der vom BDEW frei
bereitgestellten PDF**, aus denen der
[BDEW_Reader](https://github.com/sh-prog-edi/BDEW_Reader) die gesamte Datenbasis (Formulare, Bedingungen,
Feldformate, Entscheidungsbäume, Codelisten, Prozessketten) liest. Ändert sich der Aufbau der PDF so, dass sie nicht mehr verlässlich
auszulesen sind, bleibt die Datenbasis auf dem letzten Stand, und die Formatwache meldet es. Lässt sich
der Leser nicht nachziehen, wäre dieser Stand **im schlechtesten Fall**
der Endstand des Projekts.

Die **kostenpflichtigen XML-/JSON-Fassungen** des BDEW sind kein selbstverständlicher
Ausweg: Vor einer etwaigen Nutzung wäre zu prüfen, ob deren Erwerbs- und
Nutzungsbedingungen mit der **MIT-Lizenz** dieses Repositorys vereinbar sind — also ob
aus einem kostenpflichtigen, lizenzrechtlich gebundenen Werk abgeleitete Daten überhaupt
frei nutzbar, veränderbar und weiterverbreitbar bereitgestellt werden dürften. Ist das
nicht der Fall, scheidet dieser Weg für das Projekt in seiner jetzigen, offenen Form aus.

### Erzeugung mit KI-Unterstützung

Code, Datenextraktion und Dokumentation dieses Projekts sind in Zusammenarbeit mit
**Claude (Anthropic)** entstanden: Die fachlichen Vorgaben, die Auswahl der Quellen, die
Prüfung der Ergebnisse und alle Entscheidungen liegen beim Autor, die Umsetzung
überwiegend beim Modell. Jede Änderung ist durch die Regression unter `scripts/` und
`_engine/tests/` abgesichert und in `docs/` protokolliert.

Der Hinweis erfolgt freiwillig, zur Einordnung der Herkunft: Die Transparenzpflichten des
EU-KI-Gesetzes (Art. 50, anwendbar ab 02.08.2026) gelten für Inhalte, die Menschen
unmittelbar wahrnehmen — Text, Bild, Ton, Video — sowie für Systeme, die mit Menschen
interagieren. Quellcode fällt nicht darunter, und die Art der Entstehung eines Programms
ist nicht kennzeichnungspflichtig. Zu beachten bleibt die andere Seite: Ein rein
maschinell erzeugter Output ist nach deutschem und europäischem Urheberrecht mangels
persönlicher geistiger Schöpfung nicht schutzfähig; Schutz kann nur entstehen, soweit
menschliche Auswahl, Anordnung und Bearbeitung prägend sind. Die MIT-Lizenz oben regelt
deshalb vor allem Haftungsausschluss und Nutzungserlaubnis — sie ist keine Zusicherung
darüber, welche Teile urheberrechtlich geschützt sind.

## Mitwirkung

Fehlermeldungen und Beiträge sind willkommen. Zwei Bitten:

1. **Nichts von Hand nachpflegen, was aus den Quellen kommt.** Formulare, Bedingungen und
   Codelisten entstehen aus den BDEW-Dokumenten über die Werkzeuge; Korrekturen gehören in
   die Extraktion, nicht in die erzeugten Dateien (Kopfzeile „Maschinell erzeugt").
2. **Regression mitlaufen lassen.** Vor einem Beitrag `_engine/tests/golden.js`,
   `scripts/pruefe_pid_konsistenz.js` und die betroffenen Testskripte ausführen; eine
   gewollte Änderung der Ausgabe wird mit `golden.js --update` bewusst neu eingefroren und
   in `docs/` begründet.
