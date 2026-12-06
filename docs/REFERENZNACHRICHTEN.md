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

> **Seit 06.12.2026 nicht mehr als Referenz verwenden** (Entscheidung Auftraggeber). Die
> Sammlung ist in Teilen fehlerhaft oder nicht auf dem aktuellen Formatstand: falsche
> Tagesgrenzen, S2.1-Aufbau in FV2610-Dateien (SEQ+ZE4, SEQ+Z27-Messprodukt, technische
> Einrichtungen unter SEQ+ZF0), veraltete UNH-Version (IFTSTA 2.0f), fehlerhafte MP-IDs.
> Befunde an diesen Dateien sind kein Maßstab für Validator oder Extraktion. Der Abschnitt
> bleibt als Dokumentation der Läufe vom 05./06.12.2026 stehen; die daraus gewonnenen
> Validator-Korrekturen (Gruppenblöcke, AGR, STS-Codelisten, SEQ-Bindung) sind jeweils an
> AHB/MIG belegt und gelten unabhängig davon. Als Referenz zählen nur echte, im Markt
> gelaufene Nachrichten (oben) und die BDEW-Dokumente selbst.

Vom 05. bis 06.12.2026 als erste Quelle genutzt: https://github.com/conuti-gmbh/maco-edi-testfiles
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
| CCI+Z05 „DE7037 fehlt" | 55628, 55634 (beide Stände) | **Validator** (06.12.2026, Erstbewertung „Nachricht" korrigiert) — das `CCI+Z05'` steht unter SEQ+Z38/Z89 (Referenzprofildaten); dort führt der AHB DE7059 ohne Codeliste und kein DE7037. Der Validator ordnete es dem Normierten Profil unter SEQ+Z08 zu | behoben (SEQ-Bindung) |
| CAV+ZE1/Z47/Z64 „DE7110 fehlt" unter SEQ+Z27 | 55168, 55169 (FV2610) | **Nachricht** (06.12.2026) — gleiche Ursache wie 55043: CCI+++ZA8/ZA7 mit CAV im alten Aufbau (Änd-ID 27313 nennt 55168/55169 ausdrücklich) | Befund bleibt; Meldetext jetzt „unter SEQ+Z27 nicht vorgesehen" |
| CCI+Z63/CAV+ZH8 bzw. CAV+Z64 „unter SEQ+ZF0 nicht vorgesehen" | 55035, 55060 (FV2610) | **Nachricht** (06.12.2026, neu durch die SEQ-Bindung) — S2.2 führt „Information zu technischen Einrichtungen" (CCI Z63, CAV ZH8) und die Verbrauchsart Kraft/Licht (CAV Z64) unter der neuen SEQ+ZH9 „Daten der technischen Einrichtungen"; in S2.1 stand Z64 unter SEQ+ZF0. Testdateien im alten Aufbau | Befund bleibt, Validator korrekt |

Als Fehler der Testdateien eingeordnet, mit Einzelbeleg vom 06.12.2026:

* **QUOTES 15005** (3 Dateien): `PRI+CAL'` ohne Betrag; das AHB führt DE5118 im Muss-Segment mit „X".
* **MSCONS 13006**: `LOC+172'` ohne Objekt-ID; DE3225 ist im Muss-Segment „X" (beide Stände).
* **PARTIN 37000/37001/37002**: UNB-Empfänger `4400321000005` — GLN-Prüfziffer nach GS1 ist 4, nicht 5.
* **ORDERS 17103**: UNB `44234565499` / `44442345654` sind 11-stellig; MP-IDs sind 13-stellig.
* **IFTSTA 21024** (FV2604): UNH-Version 2.0f; hinterlegt sind 2.0g (202604) und 2.1 (202610).
  Die Referenzsuite nennt jetzt bei nicht registrierter Kennung die hinterlegten Versionen.

Damit sind alle Befunde der conuti-Läufe bewertet (Stand 06.12.2026, nach der SEQ-Bindung:
FV2604 501 fehlerfrei, 17 Fehler-Befunde, 1 nicht erkannt; FV2610 349 fehlerfrei,
40 Fehler-Befunde — mehr Befunde je Datei, weil jedes falsch geschachtelte Segment jetzt
einzeln gemeldet wird).

**SEQ-Bindung (06.12.2026).** SG9/SG10-Segmente gehören zu der SG8-SEQ, unter der sie
stehen. Die Gruppenzugehörigkeit steckt bereits in der Reihenfolge der `_form-meta.js`-
Instanzen (sie folgt dem AHB: SEQ, ihre SG8-Segmente, dann SG9/SG10 bis zur nächsten SEQ;
gegen `ahbdaten` geprüft). Der Validator wählt die Instanz deshalb zuerst im Block der
aktuellen SEQ. Passt dort keine (kein Codetreffer, oder es fehlt ein Qualifier, den die
Instanz verlangt) und passt eine Instanz einer anderen SEQ, lautet der Befund „unter SEQ+…
sieht der AHB dieses Segment nicht vor". Eine SEQ, die der AHB nicht führt, beendet den
Block. Der Generator erzeugt Gruppensegmente nur noch zusammen mit ihrer SEQ (vorher stand
bei 55639/55649/55659 ein vorbelegtes `CCI+++ZB3` der SEQ+Z60 unter SEQ+Z51, und bei rund
50 Prüf-IDs SG8-Referenzen wie `RFF+Z19` ohne ihre SEQ). Test: `scripts/test_seq_bindung.js`.
