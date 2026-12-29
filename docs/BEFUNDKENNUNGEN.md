# Befundkennungen des Validators

Jeder Befund des Validators trägt eine feste Kennung `EG-…`. Sie bleibt gleich, auch wenn
sich der Wortlaut der Meldung ändert, und wird nie für eine andere Befundart wiederverwendet.
Die Kennungen stehen in der Anzeige vor jeder Meldung und im Prüfbericht (Export CSV/JSON).

Maschinell erzeugt aus `BEFUND_KATALOG` in `_engine/ahb-validator.js`
(`node scripts/baue_befundkennungen.js`) — nicht von Hand pflegen.

## R — Rahmen (UNA, UNB, UNH, UNT, UNZ, Marktpartner-ID)

| Kennung | Befundart |
|---|---|
| `EG-R01` | Segment ohne Endezeichen |
| `EG-R02` | UNA abweichend — seit 14.12.2026 nicht mehr gemeldet: andere Trennzeichen per UNA sind zulässig (AF Kap. 2.18 und 5) |
| `EG-R03` | Syntaxkennung/-version |
| `EG-R04` | MP-ID nicht 13-stellig |
| `EG-R05` | MP-ID Prüfziffer falsch |
| `EG-R06` | Codevergabestelle unüblich |
| `EG-R07` | UNB Datum/Zeit |
| `EG-R08` | Datenaustauschreferenz fehlt |
| `EG-R09` | UNB fehlt |
| `EG-R10` | UNZ Nachrichtenzahl |
| `EG-R11` | UNZ Referenz |
| `EG-R12` | UNZ fehlt |
| `EG-R13` | UNT fehlt |
| `EG-R14` | UNH-Kennung/Version |
| `EG-R15` | UNT Segmentzahl |
| `EG-R16` | UNT Referenz |
| `EG-R17` | NAD+MS/MR ≠ UNB |
| `EG-R18` | NAD+MS/MR mehrfach |
| `EG-R19` | UNG/UNE verwendet |
| `EG-R20` | Nachrichtentypen gemischt |
| `EG-R21` | mehrere UTILMD-Nachrichten |
| `EG-R22` | UNB-Anwendungsreferenz (DE0026) laut AHB der Prüf-ID |
| `EG-R23` | UNB-Codevergabestelle (DE0007) laut AHB der Prüf-ID |
| `EG-R24` | NAD-Codevergabestelle passt nicht zum UNB |
| `EG-R25` | REMADV-Überweisungsbetrag mit falschem Vorzeichen |
| `EG-R26` | Vorgangs- oder Listennummer doppelt |

## M — MIG-Aufbau und Datenelementformate

| Kennung | Befundart |
|---|---|
| `EG-M01` | Wert in falscher Wiederholung |
| `EG-M02` | Wert an falscher Komponente |
| `EG-M03` | NAD-Element nicht vorgesehen |
| `EG-M04` | NAD-Gruppe nicht benutzt |
| `EG-M05` | NAD zu viele Angaben |
| `EG-M06` | NAD-Datenelement nicht benutzt |
| `EG-M07` | NAD erste Wiederholung leer |
| `EG-M08` | Datenelement nicht benutzt |
| `EG-M09` | Segment zu oft wiederholt |
| `EG-M10` | Datenelement-Format (MIG) |

## S — STS und Antwortcodes (Entscheidungsbäume)

| Kennung | Befundart |
|---|---|
| `EG-S01` | STS zu viele Gruppen |
| `EG-S02` | STS-Code im falschen Element |
| `EG-S03` | STS-Code nicht vorgesehen |
| `EG-S04` | Antwortcode nicht im EBD |
| `EG-S05` | Antwortcode falscher Cluster |
| `EG-S06` | Antwortcode laut AHB-Bedingung nicht zulässig |
| `EG-S07` | EBD-Verweis passt nicht zum Nachrichteninhalt |

## C — Codelisten

| Kennung | Befundart |
|---|---|
| `EG-C01` | Ländercode unbekannt |
| `EG-C02` | DE7140 fehlt |
| `EG-C03` | OBIS-Kennzahl unbekannt |
| `EG-C04` | Code nicht in Codelisten |
| `EG-C05` | Artikel-ID unbekannt |
| `EG-C06` | Verwendungszweck unbekannt |
| `EG-C07` | Code bei dieser Prüf-ID nicht zulässig |
| `EG-C08` | Code laut Codeliste befristet |
| `EG-C09` | Code mit Leerzeichen |
| `EG-C10` | Zeitreihentyp unbekannt |
| `EG-C11` | Code des Lastprofils unzulässig |

## A — AHB (Segmente, Codes, Pflichtangaben)

| Kennung | Befundart |
|---|---|
| `EG-A01` | AHB-Ergänzung (Hinweis) |
| `EG-A02` | Segment unter falscher SEQ |
| `EG-A03` | Qualifier nicht vorgesehen |
| `EG-A04` | Segment nicht vorgesehen |
| `EG-A05` | Prüf-ID abweichend |
| `EG-A06` | Code laut AHB unzulässig |
| `EG-A07` | Pflicht-Datenelement fehlt |
| `EG-A08` | Muss-Segment fehlt (Bedingung erfüllt) |
| `EG-A09` | Bedingtes Muss-Segment |
| `EG-A10` | Muss-Segment fehlt (Liste „Fehlende Muss-Segmente") |
| `EG-A11` | Muss-Segmentgruppe fehlt |
| `EG-A12` | APERAK-Referenz in falscher Segmentgruppe (SG2 vor dem ersten ERC, SG5 danach) |
| `EG-A13` | APERAK RFF+Z08 ohne ERC Z16 (AHB [8]) |
| `EG-A14` | APERAK-Pflichtreferenz im Fehlerblock fehlt (SG5 RFF+ACW/RFF+AGO) |
| `EG-A15` | CONTRL-Fehlercode auf der falschen Ebene (UCM, UCS, UCD) |
| `EG-A16` | Segmentgruppe ohne ihre übergeordnete Gruppe |
| `EG-A17` | Muss-Segment fehlt in einer Wiederholung der Gruppe |

## Z — Zeitangaben (DTM)

| Kennung | Befundart |
|---|---|
| `EG-Z01` | DTM-Wert passt nicht zum Format |
| `EG-Z02` | DTM ohne UTC-Suffix |
| `EG-Z03` | Tagesgrenze verletzt |
| `EG-Z04` | DTM abweichend vom Bezugsdatum |

## Sonstige

| Kennung | Befundart |
|---|---|
| `EG-R00` | Nachricht nicht erkannt (nur im Prüfbericht) |
| `EG-X00` | Befund ohne eigene Kennung (Katalog ergänzen) |
