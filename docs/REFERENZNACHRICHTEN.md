# Referenznachrichten — externe Validierungs-Absicherung (offener Punkt A)

Stand: 04.08.2026 · Werkzeug: `scripts/referenz_validierung.js` (`npm run referenz`)

Alle Prüfgrundlagen des EdifactGenerators sind maschinell aus den BDEW-Dokumenten
gelesen; die Selbstvalidierung prüft nur „Generator gegen eigene Extraktion".
Die wirksamste Gegenprobe sind **echte, im Markt gelaufene Nachrichten**: Befunde
an ihnen zeigen, ob die Extraktion, der Validator — oder die Nachricht — abweicht.
Die Referenz-Testsuite dafür ist gebaut und wartet auf Material.

## Was gebraucht wird (Beschaffung: Auftraggeber)

1. **Echte EDIFACT-Dateien** aus der Marktpartner-Kommunikation, als Roh-Text
   (`.txt`/`.edi`/`.edifact`, eine Übertragungsdatei je Datei, Zeilenumbrüche egal).
   - **Anonymisiert ist ausdrücklich in Ordnung** (Namen, Adressen, MaLo/MeLo,
     Zählernummern fiktiv): Geprüft wird die Struktur, nicht der Inhalt. Beim
     Ersetzen die Feldformate einhalten (MaLo 11-stellig numerisch, MeLo
     33-stellig, MP-ID 13-stellig mit plausiblem Präfix 99/98/4), keine Segmente
     löschen (UNT-Zähler!) und `RFF+Z13` unverändert lassen (Prüf-ID-Erkennung).
   - **Eine Teilmenge genügt** — es braucht NICHT je Prüf-ID eine Nachricht.
     Jede echte Nachricht eicht die gemeinsame Mechanik (Segmentaufbau,
     MIG-Formate, Rahmen, Codelisten); die PID-Vollständigkeit sichern weiter
     die Golden-Nachrichten. Aus **Lieferantensicht** zählen beide Richtungen:
     Gesendetes (An-/Abmeldung, Kündigung, LF-Stammdatenänderungen) UND
     Empfangenes (Antworten des NB, MSCONS, Netznutzungs-INVOIC/REMADV,
     APERAK/CONTRL). Kommunikation ohne LF-Beteiligung bleibt damit ein
     dokumentierter blinder Fleck: NB↔MSB (Messstellenbetrieb, GDA Kap. 9.5),
     MSB↔MSB (z. B. Geräteübernahme/Bestellprozesse) und NB↔ÜNB
     (Bilanzierung/Aggregation, MaBiS-Listen) — Material dazu ist willkommen,
     sobald verfügbar.
   - Bevorzugt **UTILMD Strom/Gas** (Kerngeschäft des Werkzeugs), gern beide
     Formatstände; dazu jede andere verfügbare Art.
   - Auch fachlich „langweilige" Bestätigungen sind wertvoll — sie decken die
     Antwortstrukturen ab.
2. Alternativ oder ergänzend: Zugang zu einem **Fremdvalidator** (kommerzieller
   MaKo-Prüfdienst o. Ä.) — dann werden dieselben Testnachrichten des Generators
   dort gegengeprüft und die Abweichungen verglichen.

## Öffentliche Testsammlung: conuti-gmbh/maco-edi-testfiles

Seit 05.12.2026 als erste Quelle genutzt: https://github.com/conuti-gmbh/maco-edi-testfiles
(Testdateien zur MACO APP, Doku https://dokumentation.macoapp.de/). Eingehende
Nachrichten liegen je Formatstand und Prüf-ID unter `inbound/v<Formatstand>/<format>/<PID>/*.edi`
(Stand 19.08.2026: FV2604 517 Dateien/365 Prüf-IDs, FV2610 372/266). Die Dateien sind
**konstruiert**, nicht im Markt gelaufen — Befunde können auch an der Testdatei liegen.

- **Keine Lizenzdatei im Repository** → nur lokal verwenden, nicht ins Repo kopieren.
- Ablage: `<Arbeitsordner>/referenznachrichten/conuti/` (Git-Klon, mit `git pull` aktuell halten).
- `{{date}}`/`{{time}}` im UNB ersetzt die Suite selbst (fester Wert 261001:0800).
- Aufruf je Formatstand, z. B. PowerShell:
  `$env:EDIGEN_REFERENZEN="E:\EdiGen\referenznachrichten\conuti\inbound\v202610"; node scripts/referenz_validierung.js`
- Erster Lauf (05.12.2026): FV2604 516/517 erkannt, 483 fehlerfrei, 44 Fehler-Befunde;
  FV2610 372/372 erkannt, 346 fehlerfrei, 48 Fehler-Befunde.
- Nach Korrektur der Gruppenblöcke im Validator (05.12.2026): FV2604 497 fehlerfrei,
  25 Fehler-Befunde; FV2610 349 fehlerfrei, 35 Fehler-Befunde. Weggefallen sind nur
  Fehlalarme (Pflichtsegmente bedingter Gruppen, die in der Nachricht nicht vorkommen).

### Bewertete Befunde (conuti, Stand 05.12.2026)

| Befund | Prüf-ID | Bewertung | Ergebnis |
|---|---|---|---|
| Fehlendes Muss-Segment in bedingter Gruppe (RFF+Z20, RFF+Z32, DTM+171 …) | UTILMD, IFTSTA, INVOIC | Validator | behoben (Gruppenblöcke) |
| AGR „DE7433 '9' nicht zulässig" | 55042, 44042 | Validator + Generator | behoben (C543 = 7431:7433) |
| STS+Z15 „E_0286 fehlt" zu Z74/Z75 | 21025, 21027 | Validator | behoben ([103] „DE1131 nicht vorhanden") |
| STS-Code Z66 / A99 „nicht vorgesehen" | 21011, 21025, 21027 | Validator | behoben (Codeliste/EBD aus DE1131) |
| NAD+MS „2× in der Nachricht" | 23001 | Validator — INSRPT führt NAD+MS zweimal (SG2 MP-ID, SG5 Ansprechpartner) | behoben (Anzahl laut AHB) |
| DTM „20250901" passt nicht zu Formatcode 610 | 13016 | **Nachricht** — 610 = CCYYMM, richtig wäre `DTM+306:202509:610` oder `:102` mit TT (fachlich bestätigt) | Befund bleibt, Validator korrekt |
| IMD „Wert an Komponente 4, DE7009 leer" | 27002 | Validator + Generator — DE7008 (Freitext, C273 Komp. 4) fehlte im Decoder; Generator ließ DE7077/DE7008 weg | behoben |
| Antwortcode A01 nicht im EBD E_0218 | 25010 | **Nachricht** — E_0218 führt A01 nicht (fachlich bestätigt) | Befund bleibt, Validator korrekt |
| SEQ+ZE4 „Qualifier nicht vorgesehen" | 55035, 55095 (FV2610) | **Nachricht** — ZE4 ist der FV2604-Code (S2.1); S2.2 führt in 55035 ZH9, in 55095 keinen (fachlich bestätigt) | Befund bleibt, Validator korrekt |
| CCI „DE7059 fehlt", CAV+Z84/Z85 „DE7110 fehlt" unter SEQ+Z27 | 55043 (FV2610) | **Nachricht** — AHB S2.2 Änd-ID 27313 (Fehler, 29.06.2026): SG10 „Messprodukt für Netzbetreiber/Lieferant/ÜNB relevant" (CCI ZA8/ZA7/ZA9) in SEQ+Z27 gelöscht für 55043/55060/55168/55169, Verwendungszweck jetzt im PIA. Testdatei nutzt den alten Aufbau | Befund bleibt; Meldetext irreführend (ordnet CCI+++ZA8 der Aggregationsverantwortung zu) |

| DTM „Zeitpunkt muss der Tagesbeginn … sein [UB1/UB2/UB3]" | ORDERS 17001/17002, ORDRSP 19003/19004/19006, UTILMD Gas 44016 | **Nachricht** (06.12.2026) — 17001/17002: `2200` am 27.10./05.11.2026, nach der Umstellung gilt MEZ → `2300`; 19003/19004: verschobener Abmeldetermin 12:31 UTC bei `X [UB3]`; 19006: 06:09 UTC bei `X [UB1]`; 44016: Gas-Vertragsende `202612312300` (Strom-Grenze) statt `…0500` bei `X [UB2]` | Befund bleibt, Validator korrekt (neue UB-Prüfung) |
| CCI+Z05 „DE7037 fehlt" | 55628, 55634 (beide Stände) | **Nachricht** (06.12.2026) — AHB S2.2/S2.1 „Normiertes Profil": CCI DE7037 E01/Z10 mit „X"; die Testdateien senden `CCI+Z05'` ohne Verfahren (andere conuti-Dateien: `CCI+Z05++E01'`) | Befund bleibt, Validator korrekt |
| CAV+ZE1/Z47/Z64 „DE7110 fehlt" unter SEQ+Z27 | 55168, 55169 (FV2610) | **Nachricht** (06.12.2026) — gleiche Ursache wie 55043: CCI+++ZA8/ZA7 mit CAV im alten Aufbau (Änd-ID 27313 nennt 55168/55169 ausdrücklich) | Befund bleibt; Meldetext irreführend (siehe unten) |

Als Fehler der Testdateien eingeordnet, mit Einzelbeleg vom 06.12.2026:

* **QUOTES 15005** (3 Dateien): `PRI+CAL'` ohne Betrag; das AHB führt DE5118 im Muss-Segment mit „X".
* **MSCONS 13006**: `LOC+172'` ohne Objekt-ID; DE3225 ist im Muss-Segment „X" (beide Stände).
* **PARTIN 37000/37001/37002**: UNB-Empfänger `4400321000005` — GLN-Prüfziffer nach GS1 ist 4, nicht 5.
* **ORDERS 17103**: UNB `44234565499` / `44442345654` sind 11-stellig; MP-IDs sind 13-stellig.
* **IFTSTA 21024** (FV2604): UNH-Version 2.0f; hinterlegt sind 2.0g (202604) und 2.1 (202610).
  Die Referenzsuite nennt jetzt bei nicht registrierter Kennung die hinterlegten Versionen.

Damit sind alle Befunde der conuti-Läufe bewertet (Stand 06.12.2026: FV2604 499 fehlerfrei,
21 Fehler-Befunde, 1 nicht erkannt; FV2610 348 fehlerfrei, 34 Fehler-Befunde).

**Offener Validator-Punkt — irreführender Meldetext bei 55043/55168/55169.** Der Validator
ordnet Segmente den AHB-Instanzen ohne Bindung an die umgebende SEQ zu. Ein `CCI+++ZA8`
unter SEQ+Z27 landet so bei der gleichnamigen Instanz einer anderen SEQ, und gemeldet wird
eine fehlende Pflichtangabe statt „unter SEQ+Z27 nicht vorgesehen". Ein erster Versuch
(06.12.2026), die Kandidaten auf den SEQ-Block der Formularstruktur zu beschränken, erzeugte
Fehlalarme (Segmente der AHB-Ergänzungen, z. B. Produktpaket-Block, und Steuerkanal 55639/
55649/55659) und wurde zurückgenommen. Saubere Lösung: Gruppenzugehörigkeit aus der
AHB-Extraktion (Segmentgruppen-Schachtelung) in `_form-meta.js` übernehmen.

## Vertraulichkeit — Ablage strikt außerhalb des Repositorys

Echte Nachrichten enthalten Marktpartner- und ggf. Endkundendaten. Sie gehören
**nie** ins Repository, in einen Chat oder in die CI:

- Standard-Ablage: `<Arbeitsordner>/referenznachrichten/` (Geschwisterordner des
  Repos, wie die Wissensdatenbank), Unterordner frei (z. B. je Absender/Monat).
- Abweichender Ort: Umgebungsvariable `EDIGEN_REFERENZEN` setzen.
- Sicherheitsnetz: `.gitignore` blockt `referenznachrichten/` und `referenz/`
  auch innerhalb des Repos.
- Die Suite läuft nur lokal; fehlt der Ordner, meldet sie das und endet grün —
  Regression und CI bleiben unabhängig davon.

## Verwendung

```bash
npm run referenz                       # Bericht je Nachricht + Zusammenfassung
node scripts/referenz_validierung.js --streng   # Exit 1 bei Befunden (für lokale Gates)
EDIGEN_REFERENZEN=/pfad node scripts/referenz_validierung.js
```

Die Suite erkennt je Datei Nachrichtentyp und Formatstand über die UNH-Kennung
(Validator-Registry) und die Prüf-ID über `RFF+Z13`, lädt die zugehörige
Prüfgrundlage und validiert mit demselben zentralen Validator wie Masken und
`validator.html`. Optional je Nachricht eine Erwartungsdatei
`<datei>.erwartung.json`:

```json
{ "pruefi": "55001", "fehlerfrei": true }
```

Abweichungen von der Erwartung zählen auch im informativen Modus als harte
Befunde.

## Arbeitsweise mit Befunden

Jeder Befund an einer echten Nachricht wird zuerst **fachlich bewertet** und im
Arbeitsprotokoll (`Pruefid-Abgleich_20260728.md`) festgehalten: Liegt die
Abweichung an der Extraktion (Prüfgrundlage nachziehen), am Validator (Prüfung
präzisieren) oder an der Nachricht selbst (dokumentieren)? Pauschales
Wegfiltern ist ausgeschlossen — genau diese Fälle sind der Zweck der Suite.
Aus stabilen, bewerteten Nachrichten entsteht mit `erwartung.json`-Dateien
schrittweise die dauerhafte Referenz-Testsuite.

## Kein eingecheckter Nachrichten-/Erwartungsbestand — nur ein Prüfnachweis

Die echten Nachrichten und etwaige `erwartung.json`-Dateien bleiben **strikt
lokal** und werden nicht ins Repository übernommen: Sie können (auch anonymisiert)
noch echte Zähler-/Rechnungsdaten enthalten, und ihre Relevanz ist durch die
wiederkehrenden Formatumstellungen zeitlich begrenzt. Dauerhaft im Repo steht
stattdessen nur der **Prüfnachweis** `docs/REFERENZ_PRUEFNACHWEIS.md`: welche
realen Prüf-IDs mit welchem Ergebnis gegengeprüft wurden — ohne Nachrichteninhalt.
