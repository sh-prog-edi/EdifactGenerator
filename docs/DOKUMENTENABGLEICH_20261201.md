# Dokumentenabgleich BDEW-MaKo-Plattform — Stand 01.12.2026

Auftrag: „es gibt neue Dokumente auf https://bdew-mako.de/documents — bitte mit den
derzeit Dir vorliegenden vergleichen und Änderungen herausarbeiten"

Verglichen wurde der eigene Bestand (`docs/QUELLEN_MANIFEST.json`, Stand 04.08.2026,
und `_engine/daten/dokumentenstand.js`, `aktualisiert: 2026-08-12`,
`hoechsteMakoFileId: 12277`) gegen die Dokument-API der Plattform
(`/api/documents`, absteigend nach `fileId`).

## Das Wichtigste in drei Sätzen

**Es gibt keinen neuen Formatstand.** Alle 18 Nachrichtentypen führen unverändert
dieselben Versionsnummern — die Datenbasis des Generators ist strukturell nicht
überholt. **Neu ist eine Fehlerkorrektur-Konsolidierung vom 19.11.2026**, die 13
Dokumente betrifft, davon 12 aus unserer Datenbasis; sie gilt ab 19.11.2026 und
hat die bisherigen Fassungen zum 18.11.2026 auslaufen lassen. **Der dringlichste
Punkt ist die Anwendungsübersicht der Prüfidentifikatoren 4.0**, weil aus ihr die
Prüf-ID-Liste und die Bezeichnungen je Prüf-ID stammen.

## Wie erhoben

Die Plattform liefert ihre Dokumentliste erst per JavaScript nach; die Seite
`/documents` ist ohne Skriptausführung leer. Gelesen wurde deshalb die
dahinterliegende API — derselbe Weg, den `werkzeuge/mako_plattform.py` beschreibt:

```
https://bdew-mako.de/api/documents?skip=<N>&take=30&sort=[{"selector":"fileId","desc":true}]
```

Erfasst und zeichengenau geprüft wurde der Bereich **fileId 12245 bis 12370** in
drei Seiten à 30 Einträgen (90 Einträge). Die höchste fileId der Plattform ist
**12370**, die höchste des Manifests **12277** — der erfasste Bereich deckt damit
alles ab, was seit unserem Stand hinzugekommen ist. `totalCount` liefert die API
als `-1`, eine Gesamtzahl ist daraus nicht ablesbar.

**Grenze der Erhebung:** Für Fassungen mit fileId unter 12245 wurde das Feld
`validTo` nicht erneut gelesen. Ein Dokument, das ohne neue Fassung
zurückgezogen worden wäre, bliebe hier also unentdeckt. Für alle Dokumente, die
unten eine neue Fassung haben, ist das Auslaufen der alten dagegen direkt belegt.

## 1. Fehlerkorrektur-Konsolidierung vom 19.11.2026 (33 Dateien, 13 Dokumente)

Alle Einträge: `validFrom = 2026-11-19`, `validTo = null`, also **aktuell gültig**.
Je Dokument liegen PDF, DOCX (informatorische Lesefassung) und teils XML vor; für
uns zählt die **DOCX** — sie ist die maschinell auswertbare Fassung.

| Dokument | unser Stand | neuer Stand | fileId DOCX | für uns |
|---|---|---|---|---|
| **Anwendungsübersicht der Prüfidentifikatoren 4.0** | 12.08.2026 | **19.11.2026** | 12350 (XLSX) | **hoch** |
| **Entscheidungsbaum-Diagramme und Codelisten 4.3** | 23.06.2026 | **19.11.2026** | 12370 | **hoch** |
| UTILMD AHB Strom 2.2 | 06.08.2026 (siehe 4.) | **19.11.2026** | 12362 | hoch |
| UTILMD AHB Gas 1.2 | 06.08.2026 | **19.11.2026** | 12358 | hoch |
| UTILMD MIG Strom S2.2 | 06.08.2026 | **19.11.2026** | 12367 | mittel |
| UTILMD MIG Gas G1.2 | 06.08.2026 (siehe 4.) | **19.11.2026** | 12364 | mittel |
| QUOTES AHB 1.1a | 01.10.2026 (Ursprung) | **19.11.2026** | 12352 | mittel |
| QUOTES MIG 1.3c | 01.10.2026 (Ursprung) | **19.11.2026** | 12355 | mittel |
| ORDERS AHB 1.1b | 01.10.2026 (Ursprung) | **19.11.2026** | 12347 | mittel |
| MSCONS AHB 3.2 | 01.10.2026 (Ursprung) | **19.11.2026** | 12345 | mittel |
| Codeliste der Konfigurationen 1.4 | Ursprung (12157) | **19.11.2026** | 12343 | niedrig |
| Codeliste der Artikelnummern und Artikel-ID 5.6 | 11908 | **19.11.2026** | 12341 | niedrig |
| API-Guideline 1.0b | — | 19.11.2026 | 12339 | außerhalb |

Bemerkenswert an dieser Liste ist, **wer fehlt**: QUOTES, ORDERS und MSCONS
bekommen hier ihre **erste** Fehlerkorrektur seit der Ursprungsveröffentlichung
zum 01.10.2026 — bei diesen drei arbeitet die Datenbasis also auf einer Fassung,
die der BDEW inzwischen selbst korrigiert hat. Bei UTILMD war von Anfang an mit
Nachkorrekturen zu rechnen; bei den übrigen zwölf Nachrichtentypen ist seit dem
01.10.2026 nichts nachgeschoben worden.

## 2. Unverändert — kein Handlungsbedarf

Für diese Dokumente liegt auf der Plattform **keine neuere Fassung** als die
unserer Datenbasis vor:

* **Servicenachrichten:** APERAK AHB 1.1 / MIG 2.2, CONTRL AHB 1.0 / MIG 2.0b.
  Damit bleibt die Grundlage der neu gebauten Ablehnungs-Abgleich-Auswertung
  (Protokoll 74–78) unberührt — die gelesenen Fehlercodes sind weiter gültig.
* **Berichte:** IFTSTA AHB 2.1 / MIG 2.1, INSRPT 1.1g / 1.1a.
* **Rechnungsstellung:** COMDIS 1.0h / 1.0g, INVOIC 1.0b / 2.8e, PRICAT 2.1 / 2.1,
  REMADV 1.0a / 2.9e.
* **Bestellvorgang:** ORDCHG AHB 1.1 / MIG 1.2, ORDRSP AHB 1.1b / MIG 1.4c,
  REQOTE AHB 1.2 (Stand 29.06.2026, weiterhin ohne `validTo`) / MIG 1.3c.
* **Stammdaten:** PARTIN 1.1 / 1.1, UTILTS AHB 1.1 / MIG 1.1e.
* **Regelwerk:** Allgemeine Festlegungen 6.1d; Codeliste der Verwendungszwecke 1.0
  (Stand 29.06.2026, weiterhin gültig); OBIS-Kennzahlen 2.5c,
  Lokationsbündelstrukturen 1.0, SLP/TUM 1.1, Temperaturanbieter 1.0i,
  Zeitreihentypen 1.1d, Ländercodes 1.0.

## 3. Der nächste Formatstand ist in Arbeit — aber noch nicht da

**Es sind keine EDIFACT-Dokumente mit Gültigkeit ab 01.04.2027 veröffentlicht.**
Die einzigen Einträge mit `validFrom = 2027-04-01` betreffen den Redispatch 2.0
(ActivationDocument AWT 1.1g, Regelungen zum Übertragungsweg 1.11) und liegen
außerhalb des Projektumfangs.

Sichtbar ist der kommende Stand nur über **Konsultationsfassungen vom 31.07.2026**,
deren Konsultationsfrist am **31.08.2026 abgelaufen** ist (12288–12299). Sie zeigen,
welche Versionen zu erwarten sind:

| Nachrichtentyp | AHB | MIG |
|---|---|---|
| UTILMD Strom | 2.3 | S2.3 |
| QUOTES | 1.2 | 1.4 |
| ORDERS | 1.1c | — |
| ORDRSP | 1.1c | — |
| IFTSTA | 2.1a | 2.1a |
| **CONTRL** | **1.0a** | **2.0c** |
| **APERAK** | **1.1a** | **2.2a** |

Zwei Dinge dazu. Erstens liegen diese Fassungen **ausschließlich als XML** vor —
also im kostenpflichtigen Format, das nach der Projektvorgabe nicht verwendet wird;
sie sind hier reine Vorschau, keine Arbeitsgrundlage. Zweitens stehen **CONTRL und
APERAK** auf der Liste: Genau die beiden Handbücher, auf denen der Ablehnungs-
Abgleich aufbaut, werden zum nächsten Formatstand angefasst. Das ist der Punkt, an
dem die Extraktionswerkzeuge `lies_contrl_ahb.py`, `lies_contrl_fehlercodes.py` und
`lies_aperak_ahb.py` erneut laufen müssen — sie sind dafür gebaut, aber die
Fehlercode-Listen sind dann zu prüfen, nicht blind zu übernehmen.

## 4. Zwei Unstimmigkeiten in unseren eigenen Aufzeichnungen

Beim Abgleich aufgefallen, unabhängig von den neuen Dokumenten:

**`dokumentenstand.js` datiert UTILMD AHB Strom 2.2 und UTILMD MIG Gas G1.2 auf
Stand 06.08.2026 — eine solche Fassung gibt es auf der Plattform für diese beiden
Dokumente nicht.** Die Konsolidierung vom 06.08.2026 umfasste nur UTILMD AHB Gas 1.2
(12302–12304), UTILMD MIG Strom S2.2 (12305–12307) und die Anwendungsübersicht 4.0
(12308–12309, Stand 12.08.2026). Für UTILMD AHB Strom 2.2 und UTILMD MIG Gas G1.2
führt die Plattform die Kette Ursprung → **29.06.2026** → 19.11.2026. Vermutlich
trägt unser Eintrag das Datum des Arbeitslaufs statt des Dokumentstands. Beim
Nachziehen auf den 19.11.2026 erledigt sich das von selbst; es ist aber ein Hinweis
darauf, dass `stand` dort als „zuletzt bearbeitet" und nicht als Dokumentstand
gepflegt wurde.

**Die `pdf`-Datei-IDs in `dokumentenstand.js` zeigen für die UTILMD-Dokumente auf
die Ursprungsfassungen** (12221, 12227, 12218, 12224), nicht auf die
konsolidierten Fassungen, deren Stand in derselben Zeile steht. Der Deep-Link
führt also auf eine andere Fassung als die genannte. Beim Nachziehen mitkorrigieren.

## 5. Nicht in unserem Bestand: Anwendungshilfen

Keine normative Prüfgrundlage, inhaltlich aber einschlägig:

* **„BDEW-Anwendungshilfe Einführungsszenario zu den neuen Segmenten und Codes zum
  01. Oktober 2026 in der UTILMD" 1.2** (12323, gültig ab 22.09.2026) — ersetzt
  Version 1.0 (12314, ausgelaufen 17.08.2026). Wir haben keine der beiden. Sie
  beschreibt die Einführung genau der Segmente und Codes, die den Sprung von
  202604 auf 202610 ausmachen, und wäre damit eine gute Gegenprobe zur eigenen
  Änderungsbewertung (`docs/AENDERUNGSBEWERTUNG_202610.md`).
* Anwendungshilfe Lokationsbündel 1.0 (12315) und Berechnungsformeln in
  API-Webdiensten 1.0 (12311) — beide zum 30.09.2026 ausgelaufen.

## 6. Was zu tun ist, in dieser Reihenfolge

Die Dokumente selbst werden bewusst **von Hand** geladen
(`https://bdew-mako.de/api/downloadFile/<fileId>`) und gehören nicht in das
Repository. Nach Ablage in der Wissensdatenbank:

1. **Anwendungsübersicht der Prüfidentifikatoren 4.0, Stand 19.11.2026** (12350,
   XLSX) zuerst. Sie bestimmt, welche Prüf-IDs es überhaupt gibt und wie sie heißen.
   Zu klären ist als Erstes, ob sich der **Bestand der Prüf-IDs geändert hat** —
   das ist genau die Zahl, um die es in der Abweichung 489/533 ging. Werkzeuge:
   `saeubere_beschreibungen.py`, danach `scripts/pruefe_pid_konsistenz.js`.
2. **UTILMD AHB Strom 2.2 und AHB Gas 1.2, Stand 19.11.2026** (12362, 12358).
   Sie tragen die Prüfgrundlage der 189 + 89 UTILMD-Prüf-IDs. Werkzeug:
   `extrahiere_alle.py` → `baue_form_meta.py` → Nachbearbeitungsskripte, und zwar
   über `werkzeuge/pipeline.py`, **nicht** einzeln — der Zeitscheiben-Schutz hängt
   daran (Fallstrick-Liste der Übergabe).
3. **Entscheidungsbaum-Diagramme und Codelisten 4.3, Stand 19.11.2026** (12370).
   Werkzeuge: `ebd_docx_leser.py` blockweise mit Zeitgrenze, `fuege_ebd_teile.py`,
   `baue_ebd_daten.py`. Betrifft Antwortcodes und Prüfschritte.
4. **QUOTES, ORDERS, MSCONS** (12352, 12355, 12347, 12345) — erste Korrektur seit
   der Ursprungsfassung, deshalb nicht überspringen.
5. **UTILMD MIG Strom S2.2 / MIG Gas G1.2** (12367, 12364) sowie die beiden
   Codelisten (12343, 12341). MIG-Änderungen waren bisher überwiegend
   MIG-intern (BDEW-Status R→D) und ohne Einfluss auf die Prüfgrundlage — das ist
   je Änd-ID erneut zu beurteilen, nicht zu unterstellen.
6. **`QUELLEN_MANIFEST.json` und `dokumentenstand.js` nachführen**, dabei die
   beiden Unstimmigkeiten aus Abschnitt 4 bereinigen und `hoechsteMakoFileId` von
   12277 auf 12370 setzen. Danach volle Regression; Golden-Abweichungen zuerst
   lesen, dann bewusst neu einfrieren.

Für eine inhaltliche Bewertung der einzelnen Korrekturen fehlen die Dokumente —
welche Änd-IDs die Konsolidierung vom 19.11.2026 umfasst, steht in der
Änderungshistorie der jeweiligen Datei und ist von hier aus nicht lesbar. Dieser
Abgleich bleibt deshalb bewusst auf der Ebene „welche Fassung ist überholt"; die
Pflege von `dokumentenstand.js aenderungen[]` je Änd-ID folgt nach dem Download.
