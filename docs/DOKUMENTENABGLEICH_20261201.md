# Dokumentenabgleich BDEW-MaKo-Plattform — Stand 01.12.2026

> **Nachtrag vom selben Tag:** Die Dokumente lagen nach dem ersten Abgleich vor
> (Drive-Ablage und Ordnerfreigabe `E:\BDEW-Mako`). Abschnitt 7 löst die
> Konsolidierung deshalb **inhaltlich** auf — 53 Änd-IDs, drei Sachstränge — und
> beantwortet die Prüf-ID-Frage mit Zahlen. Die Abschnitte 1–6 bleiben als
> Fassungsabgleich stehen; Abschnitt 6 (Reihenfolge) gilt unverändert, hat aber
> mit 7.5 eine begründete Priorität bekommen.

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


---

# 7. Inhaltliche Auflösung der Konsolidierung vom 19.11.2026

Grundlage: die Änderungshistorien der Dokumente selbst. **53 Änd-IDs** über zwölf
Dokumente (die API-Guideline 1.0b ist nicht Teil der Datenbasis und blieb außen vor).

## 7.1 Wie die Historien zu lesen sind

Eine Eigenheit, die bei der Auswertung Arbeit spart und bei Unkenntnis Fehler
erzeugt: **Die Änderungshistorien verhalten sich nicht gleich.** Beim MSCONS-AHB
enthält die Korrekturfassung *nur* das Delta — die Basisfassung führt elf Änd-IDs,
die Korrekturfassung genau eine. Bei der Anwendungsübersicht ist die Historie
dagegen **kumulativ**: Sie listet auch die Korrekturen vom 29.06.2026 und
12.08.2026 mit.

Maßgeblich ist deshalb allein das Feld **Status**, nicht die Anwesenheit in der
Tabelle: `Fehler (19.11.2026)` kennzeichnet die neue Korrektur. Wer stattdessen
Zeilen zählt, schreibt sich alte Korrekturen als neue an.

## 7.2 Die drei Sachstränge

Die 53 Änd-IDs sind keine Sammlung von Einzelfällen — sie gehören zu drei Themen.

### Strang 1: iMS-Rollout für größere Energiemengen und höhere Spannungsebenen

Der mengenmäßig größte Strang, quer über fünf Dokumente. Durchgehend geht es um
**neue Zählertyp-Codes** und die Abgrenzung der bisherigen:

| Änd-ID | Dokument | Ort |
|---|---|---|
| 27453, 27454 | UTILMD AHB Strom 2.2 | SG4 Vorgangs-Identifikation, SG8 Zähleinrichtungsdaten, SG10 CAV Zähleinrichtung — Codes **samt Bedingungen** |
| 27452 | UTILMD MIG Strom S2.2 | dieselben Segmente, MIG-Seite |
| 26313, 27479 | QUOTES AHB 1.1a | Kapitel 3 Pakete; Kapitel 4.1.2 Geräteübernahmeangebot, Prüf-ID 15001, SG4 |
| 27478 | QUOTES MIG 1.3c | SG27 Positionsteil, SG28 Zähleinrichtung, CAV Zähleinrichtung/Zählertyp, DE7111 |
| 27455, 27459 | Codeliste Artikelnummern 5.6 | Kapitel 3.5.1/3.5.2 Abrechnung Messstellenbetrieb: zusätzliche Codes |
| 27456, 27457, 27460, 27461 | Codeliste Artikelnummern 5.6 | dieselben Kapitel: die **bisherigen** Codes werden ausdrücklich auf mME in der Niederspannung begrenzt |

Die letzten vier sind der unauffällige, aber wichtige Teil: Es werden nicht nur
Codes ergänzt, sondern vorhandene inhaltlich **eingeschränkt**. Eine Codeliste,
die bisher allgemein galt, gilt künftig nur für einen Teilfall.

### Strang 2: Smart-Meter-Gateway auch jenseits der mME

Zwei Änd-IDs, und darunter **die folgenschwerste der ganzen Konsolidierung**:

* **27545 — UTILMD AHB Strom 2.2, „Alle Anwendungsfälle mit [215]".** Auch wenn
  ein Zähler des Typs *intelligenter Lastgangzähler nach MsbG* verbaut ist, ist
  das Smart-Meter-Gateway anzugeben.
* **27562 — UTILMD MIG Strom S2.2.** Dasselbe für die *Messeinrichtung zur
  registrierenden Leistungsmessung nach MsbG*, SG8/SG10 CAV Messtechnische
  Einordnung.

Warum das heraussticht, zeigt der Blick in die eigene Datenbasis. Bedingung [215]
lautet dort heute:

> „Wenn in derselben SG8 (Zähleinrichtungsdaten) SG10 CCI+++E13 CAV+MME
> (Zählertyp: **mME**) vorhanden"

Diese Bedingung steuert Felder in **172 der 189 Prüf-IDs** von UTILMD Strom 202610.
Die Korrektur weitet ihren Anwendungsbereich über die mME hinaus — es ist also
keine Einzelfallkorrektur, sondern eine Änderung an einer Bedingung, die fast das
gesamte Formularwerk des Nachrichtentyps schaltet. **Das ist der Grund, mit
UTILMD AHB Strom anzufangen.**

### Strang 3: WiM/GeLi Gas — Zuständigkeiten zwischen NB, MSB und MSB

Vier Änd-IDs zum Ableseturnus, zwei zur Kommunikation zwischen zwei MSB:

* **27498, 27499, 27500, 27501 — UTILMD AHB Gas 1.2** und **27502 — UTILMD MIG
  Gas G1.2**: In der GeLi Gas gibt **der MSB den Ableseturnus vor**. Folge: SG6
  DTM+752 Turnusablesung wandert vom NB zum MSB, betroffen sind die
  Anwendungsfälle **44140** (nicht bilanzierungsrelevante Änderung) und **44168**
  (Verpflichtungsanfrage), dazu Kapitel 4.1.4 (Tabelle der Verantwortlichen und
  Berechtigten) und 5.10.1; im MIG wird der DTM-Name angepasst.
* **27776 — MSCONS AHB 3.2**, Kapitel 6.4.1: Zählerstände Gas werden **auch
  zwischen MSB** ausgetauscht, weil der WiM-Gas-Use-Case „Gerätewechsel" das
  erfordert.
* **27777 — Anwendungsübersicht 4.0**, Tabelle 1 Lfd. Nr. 39490: die
  **Gasbeschaffenheit** zwischen zwei MSB wird dagegen **nicht** ausgetauscht —
  die Zeile entfällt.

Die beiden letzten sind gegenläufig und tragen benachbarte Änd-IDs (27776/27777):
dieselbe Sitzung, derselbe Gegenstand, einmal ergänzt, einmal gestrichen.

### Außerhalb der Stränge

* **27531 — ORDERS AHB 1.1b**, Kapitel 4.12 Änderung der Technik der Lokation
  (Messlokationsänderung) Strom: Die Angabe des Produktcodes an der Netzlokation
  fehlte im Anwendungsfall.
* **27782 — Codeliste der Konfigurationen 1.4**, Kapitel 6.1 Produkte zur
  Anmeldung einer Zuordnung des LFN (UTILMD): Detaillierung „auf Grund
  unterschiedlicher Interpretationen im Markt".
* **27785, 27786 — UTILMD AHB Strom 2.2**: Kapitelbezeichnung der Codeliste der
  Konfigurationen richtiggestellt (redaktionell) und **Angabe einer Zeitraum-ID**
  in der SG4 Vorgangs-Identifikation. Letztere berührt die Zeitscheiben-Schicht —
  bei der Übernahme gilt der Zeitscheiben-Schutz der Pipeline (Fallstrick-Liste
  der Übergabe).

## 7.3 Das EBD: viele Änderungen, wenig Substanz

Mit **28 Änd-IDs** ist das EBD der größte Posten — inhaltlich aber der kleinste:
**26 sind redaktionell**, begründet mit „Aufräumen der Struktur" oder „Anpassung
an Schreibweise des AD". Sachlich sind nur zwei:

* **70411** — Kapitel 6.17.1 E_0595 Bestellung prüfen: Über den Produkt-Code
  9991 00000 324 6 kann die Änderung der spezifischen Arbeit bestellt werden;
  dieses Produkt war im EBD nicht berücksichtigt.
* **70387** — „viele Kapitel", und der bemerkenswerteste Eintrag der ganzen
  Konsolidierung: Eine in der letzten Konsultation geplante Änderung
  (Änderungs-ID 70375) **wurde nicht umgesetzt** und wird nun über eine
  Fehlerkorrektur nachgeschoben.

Berührt sind 30 EBD-Schlüssel (E_0064, E_0100, E_0211, E_0219, E_0220, E_0251,
E_0253, E_0452, E_0458, E_0595, E_0609, E_0615, E_0619, E_0620, E_0626, E_0801,
E_2000, E_2002–E_2008, E_2010–E_2012, E_2017, E_3003, E_3037). Eine Neuextraktion
ist also fällig — das Risiko echter Logikänderungen ist aber gering, und bei
redaktionellen Umbauten der Struktur lohnt der Zeilenvergleich vor dem Einfrieren
neuer Golden-Stände besonders.

## 7.4 Die Prüf-ID-Frage, mit Zahlen

Ausgewertet wurde das Blatt „Prüf-ID Prozessschritt" beider Fassungen
(Ursprung 01.04.2026 gegen Korrektur 19.11.2026), je 1351 Datenzeilen, 1293 davon
mit Prüf-ID.

| | Prüf-IDs (verschieden) |
|---|---|
| Anwendungsübersicht 4.0, Ursprungsfassung 01.04.2026 | **482** |
| Anwendungsübersicht 4.0, Fassung 19.11.2026 | **483** |

Sechs Zeilen unterscheiden sich. **Vier davon sind Schreibfehler-Korrekturen** in
der Beschreibung des Anwendungsfalls („Ablehung" → „Ablehnung" bei 55015,
„Antowrt" → „Antwort" bei 55194, „zukünfitge" → „zukünftige" bei 44038,
„Aktiveirung" → „Aktivierung" bei 55210). Sachlich sind zwei:

* **Lfd. Nr. 39260: Prüf-ID 44170 „Ablehnung Verpflichtungsanfrage"** (gMSB → NB,
  Gas) ist **neu** — das ist der Zugewinn von 482 auf 483. Er stammt allerdings
  **nicht** aus dieser Korrektur, sondern aus der vom 29.06.2026 (Änd-ID 27363).
* **Lfd. Nr. 39380:** Prüf-ID **44112 → 44113** und Kommunikation **gMSB → NB**
  wird zu **NB → MSBA** (Änd-ID 27370, ebenfalls 29.06.2026).

**Die Korrektur vom 19.11.2026 ändert den Prüf-ID-Bestand nicht.** Sie streicht
eine von fünf Zeilen der Prüf-ID **13007** (MSCONS, Gasbeschaffenheit,
MSBN → MSBA); die Prüf-ID selbst bleibt mit vier Zeilen bestehen.

**Gegenprobe im Repository:** 44170, 44112, 44113, 13007 und 44038 liegen alle
bereits in den Datendateien; für UTILMD Gas 202610 führt die `_form-meta.js` die
441xx-Prüf-IDs einschließlich 44170. Die Extraktion aus der Fassung vom
12.08.2026 hat die Korrekturen vom 29.06.2026 also vollständig mitgenommen —
die Datenbasis ist an dieser Stelle stimmiger, als der reine Fassungsabgleich
(Abschnitt 1) vermuten ließ.

Zum Verhältnis zu den **489** aus der früheren Auswertung: Diese Zahl ist die
entduplizierte Vereinigung der Anwendungsübersichten **3.3 und 4.0**; die 483 hier
betreffen allein die 4.0. Beide Zahlen widersprechen sich nicht.

## 7.5 Begründete Übernahmereihenfolge

Abschnitt 6 bleibt gültig, bekommt aber eine Begründung aus der Sache:

1. **UTILMD AHB Strom 2.2** (12362) — wegen 27545: Bedingung [215] schaltet Felder
   in 172 von 189 Prüf-IDs. Keine andere Änderung hat diese Reichweite.
2. **UTILMD AHB Gas 1.2** (12358) — 27498–27501 verschieben eine Zuständigkeit
   (Ableseturnus NB → MSB) in zwei konkreten Anwendungsfällen, 44140 und 44168.
3. **UTILMD MIG Strom S2.2 / MIG Gas G1.2** (12367, 12364) — 27562 ist das
   MIG-Gegenstück zu 27545 und damit kein rein MIG-internes Thema, anders als die
   MIG-Änderungen vom 06.08.2026 (BDEW-Status R→D).
4. **Codeliste der Artikelnummern 5.6** (12341) und **Konfigurationen 1.4** (12343)
   — die Einschränkung bestehender Codes auf mME/Niederspannung wirkt auf die
   Codelistenprüfung.
5. **QUOTES AHB 1.1a / MIG 1.3c** (12352, 12355) und **ORDERS AHB 1.1b** (12347) —
   erste Korrektur seit der Ursprungsveröffentlichung.
6. **EBD und Codelisten 4.3** (12370) — 28 Änd-IDs, davon 26 redaktionell.
7. **MSCONS AHB 3.2** (12345) und **Anwendungsübersicht 4.0** (12350) — je eine
   Änd-ID mit klar umrissener Wirkung.

Die Anwendungsübersicht steht hier bewusst **hinten**, nicht wie in Abschnitt 6
vorn: Ihre Korrektur ist ausgewertet und ändert den Prüf-ID-Bestand nicht. Die
Frage, um derentwegen sie vorn stand, ist damit beantwortet.

## 7.6 Stand der Nachführung

`_engine/daten/dokumentenstand.js` ist nachgezogen: `aktualisiert` auf
2026-12-01, `hoechsteMakoFileId` von 12277 auf **12370**, und 22 der 53 Änd-IDs
sind als Einzeleinträge mit **`eingearbeitet: false`** hinterlegt (die 26
redaktionellen EBD-Einträge und die fünf Parallelfälle der Artikelnummern-Codeliste
sind dort zusammengefasst statt einzeln geführt). Die beiden Unstimmigkeiten aus
Abschnitt 4 sind bereinigt: UTILMD AHB Strom 2.2 trägt jetzt Stand 29.06.2026
(nicht 06.08.2026) und UTILMD MIG Gas G1.2 ebenso, und die `pdf`-Datei-IDs zeigen
auf die konsolidierten Fassungen (12279, 12305, 12302, 12276) statt auf die
Ursprungsveröffentlichungen.

`docs/QUELLEN_MANIFEST.json` führt die zwölf Fassungen unter **`offeneFassungen`**
samt `makoFileId` und den zugehörigen Änd-IDs. Bewusst **nicht** unter
`dokumente`: Die Dokumente sind gelesen und ausgewertet, aber **noch nicht
extrahiert**. `dokumente` nennt weiterhin die Fassungen, aus denen die Datenbasis
tatsächlich erzeugt wurde — genau die Trennung, deren Verwischen Abschnitt 4 als
Mangel benannt hat.
