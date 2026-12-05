# Bedingungstexte: Aktualisierung aus der AHB-Extraktion (05.12.2026)

Erzeugt von `werkzeuge/ergaenze_bedingungstexte.py` (Schritt 3). Je Ordner die Bedingungen,
deren Wortlaut in der aktuellen AHB-Extraktion wesentlich abweicht (Leerraum, Trennstriche,
Groß-/Kleinschreibung und Schlusspunkt zählen nicht). Der neue Text steht im Block
„Aktualisierung aus der AHB-Extraktion“ am Ende der `_bedingungen.js`; der alte bleibt darüber
unverändert stehen. Zum Prüfen: Liste überfliegen, Auffälliges melden.

## 202604/Berichte/IFTSTA (5)

| Nr. | bisher | neu |
|---|---|---|
| [6] | Wenn für das 3-Tupel (MaBiS-ZP, Betrachtungszeitraum,Version der Summenzeitreihe) dem BIKO der Prüfstatus vorliegt, so ist dieser immer zusammen mit dem Datenstatus zu übertragen. | Wenn für das 3-Tupel (MaBiS-ZP, Betrachtungszeitraum, |
| [23] | Wenn SG15 STS+Z25+Z31+A06 / A09 / A10 /A11 / A13 / A14 / A15 / A16 vorhanden. | Wenn SG15 STS+Z25+Z31+A06 / A09 / A10 / |
| [94] | Wenn STS+Z37+Z14 vorhanden, dann sind nur Codes aus dem EBD-Cluster "erfolgreich"möglich. | Wenn STS+Z37+Z14 vorhanden, dann sind nur Codes aus dem EBD-Cluster "erfolgreich" |
| [130] | Wenn STS+Z20+Z32+A99:E_0531 indieser SG14 vorhanden | Wenn STS+Z20+Z32+A99:E_0531 in |
| [138] | Wenn in diesem STS DE1131= E_1020 | Wenn in diesem STS DE1131 |

## 202604/Berichte/INSRPT (1)

| Nr. | bisher | neu |
|---|---|---|
| [515] | Hinweis: "≤ dem Wert im DE2380 des DTM+137" bedeutet, dass der dort genannte Tag ≥ dem in diesem DTM genannten Tag sein muss, wenn in DE2379 der Code 102 steht. zu entfernen. | Hinweis: "≤ dem Wert im DE2380 des DTM+137" bedeutet, dass der dort genannte Tag ≥ dem in diesem DTM genannten Tag sein muss, wenn in DE2379 der Code 102 steht. |

## 202604/Bestellvorgang/ORDCHG (1)

| Nr. | bisher | neu |
|---|---|---|
| [940] | Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen | Format: Die Zeichenkette muss mit dem |

## 202604/Bestellvorgang/ORDERS (2)

| Nr. | bisher | neu |
|---|---|---|
| [60] | MP-ID nur aus Sparte Gas DE3055: 9 GS1 X 332 DE, DVGW Service & Consult GmbH X | MP-ID nur aus Sparte Gas |
| [76] | Wenn in derselben SG29 mit Z54 in LIN DE1229 (Erforderliches Produkt der Marktlokation) das PIA+5 DE7140 mit einem Messprodukt aus Codeliste der Konfigurationen, Kapitel 2.1.1 „Standard-Messprodukt der Marktlokation mit der Wahlmöglichkeit der Zuordnung einer Zählzeit“ vorhanden ist | Wenn in derselben SG29 mit Z54 in LIN DE1229 (Erforderliches Produkt der Marktlokation) das PIA+5 DE7140 mit einem Messprodukt aus Codeliste der Konfigurationen Kapitel 2.1.1 "Standard-Messprodukt der Marktlokation mit der Wahlmöglichkeit der Zuordnung einer Zählzeit" vorhanden ist |

## 202604/Bestellvorgang/ORDRSP (1)

| Nr. | bisher | neu |
|---|---|---|
| [7] | Wenn MP-ID in SG3 NAD+MR aus Sparte Strom | Wenn MP-ID in SG3 NAD+MR aus Sparte Strom [13] Wenn MP-ID in SG3 NAD+MR aus Sparte Gas [547] Hinweis: Wenn es sich um die Bestellung eines vorherigen Angebots im Rahmen der BDEW Anwendungshilfe "Prozesse zur Änderung der Technik an Lokationen" handelt. |

## 202604/Bestellvorgang/QUOTES (6)

| Nr. | bisher | neu |
|---|---|---|
| [59] | Es sind nur die Konfigurations-Produkte erlaubt, die in der Codeliste derKonfigurationen im Kapitel 4.1 „Konfigurationsprodukte Schaltzeitdefinition“ enthalten sind. | Es sind nur die Konfigurations-Produkte erlaubt, die in der Codeliste der |
| [71] | Wenn innerhalb derselben SG27 LIN im PIA+5 DE7140 (Erforderliches Produkt Konfigurationserlaubnis für Werte nach Typ 2 aus SMGW) ein Produkt angegeben ist, das in der Codeliste der Konfigurationen im Kapitel 4.4 „Messprodukte mit Konfigurationserlaubnis für Werte nach Typ 2 aus SMGW“ in der Spalte "Auslöser" mit dem Wert "Bei Schwellwertunter- / -überschreitung" gekennzeichnet ist. | Wenn innerhalb derselben SG27 LIN im PIA+5 DE7140 (Erforderliches Produkt Konfigurationserlaubnis für Werte nach Typ 2 aus SMGW) ein Produkt angegeben ist, das in der Codeliste der Konfigurationen im Kapitel 4.4 „Messprodukte mit Konfigurationserlaubnis für Werte nach Typ 2 aus SMGW“ in der Spalte "Auslöser" mit dem Wert "Bei Schwellwertunter- / - |
| [91] | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 7"Produkte zur Bestellung einer Änderung an einer Lokation" die in der Spalte "Ebene" mit dem Wert "Netzlokation" vorhanden sind. | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 7 |
| [503] | Hinweis: Es ist die MP-ID desEigentümers (MSB) zur bilateralen Klärung anzugeben, wenn z. B. der MSBA das Gerät / die Geräte selbst gepachtet hat. | Hinweis: Es ist die MP-ID des |
| [2070] | Pro SG27 LIN ist die SG31 PRI zweimal anzugeben. Dabei muss genau eine SG31 PRI mit Preis- und Mengenangabe und dem Code H87 (Stück) im DE6411 und genau eine SG31 PRI mit Preis- und Mengenangabe unddem Code DAY (Tag) im DE6411 vorhanden sein. | Pro SG27 LIN ist die SG31 PRI zweimal anzugeben. Dabei muss genau eine SG31 PRI mit Preis- und Mengenangabe und dem Code H87 (Stück) im DE6411 und genau eine SG31 PRI mit Preis- und Mengenangabe und |
| [2071] | Diese SG31 PRI (Preisangabe zur Position) ist bis zu dreimal anzugeben. Es ist so oftanzugeben, wie innerhalb derselben SG27 LIN (Erforderliches Messprodukt für Werte nach Typ2 aus Backend) das PIA+Z02 (Artikel-ID) vorhanden ist. | Diese SG31 PRI (Preisangabe zur Position) ist bis zu dreimal anzugeben. Es ist so oft |

## 202604/Bestellvorgang/REQOTE (5)

| Nr. | bisher | neu |
|---|---|---|
| [29] | Es sind nur dieKonfigurations-Produkte erlaubt, die in der Codeliste der Konfigurationen im Kapitel 4.1 „Konfigurationsprodukte Schaltzeitdefinition“ enthalten sind. | Es sind nur die |
| [50] | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 7 "Produkte zur Bestellung einerÄnderung an einer Lokation" die in der Spalte "Ebene" mit dem Wert "Netzlokation" vorhanden sind. | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 7 "Produkte zur Bestellung einer |
| [53] | wenn der LF der Marktlokation der genannten Lokation im gewünschtenUmsetzungszeitraum nicht zugeordnet ist. | wenn der LF der Marktlokation der genannten Lokation im gewünschten |
| [2066] | Diese SG28 ist so oft zu wiederholen, wie zu den unterschiedlichen Messprodukt-Position-Codes zu dem innerhalb derselben SG27 LIN im PIA+5 DE7140 (Erforderliches Produkt Konfigurationserlaubnis für Werte nach Typ 2 aus SMGW) angegebenen Produkt ein Produkt angegeben ist, das in der Codeliste der Konfigurationen im Kapitel 4.6.2 „Werte nach Typ 2 aus SMGW“ in der Spalte "Auslöser" mit dem Wert "Bei Schwellwertunter- / - überschreitung" gekennzeichnet ist. | Diese SG28 ist so oft zu wiederholen, wie zu den unterschiedlichen Messprodukt- |
| [2067] | Die SG12 RFF+Z37 Referenz auf ID der Technischen Ressource ist so oft zu wiederholen, bis alle IDs der Technischen Ressourcenangegeben sind, die der Steuerbaren Ressource in LOC+172 DE3225 (Meldepunkt) mit diesem Vorgang zugeordnet werden sollen, genannt sind. | Die SG12 RFF+Z37 Referenz auf ID der Technischen Ressource ist so oft zu wiederholen, bis alle IDs der Technischen Ressourcen |

## 202604/Bewegungsdaten/MSCONS (3)

| Nr. | bisher | neu |
|---|---|---|
| [127] | wenn ein Korrekturgrund anzugeben ist | wenn ein Korrekturgrund anzugeben ist [541] Hinweis: Ein Korrekturgrund ist anzugeben, wenn: 1. ein bereits an den MP übermittelter vorläufiger Wert nach Stornierung durch einen Ersatzwert ersetzt wird, oder 2. ein bereits an den MP übermittelter Ersatzwert nach Stornierung durch einen Ersatzwert ersetzt wird, oder 3. ein bereits an den MP übermittelter wahrer Wert nach Stornierung durch einen Ersatzwert ersetzt wird, oder 4. ein bereits an den MP übermittelter wahrer Wert nach Stornierung durch einen wahren Wert ersetzt wird. |
| [492] | Wenn MP-ID in NAD+MR (Nachrichtenempfänger) aus Sparte Strom | wenn MP-ID in NAD+MR aus Sparte Strom |
| [581] | : Hinweis: Wenn es sich um die Übermittlung des Monatsmaximums gemäß WiM handelt. | Hinweis: Wenn es sich um die Übermittlung des Monatsmaximum gemäß WiM handelt. |

## 202604/Rechnungsstellung/INVOIC (6)

| Nr. | bisher | neu |
|---|---|---|
| [14] | Wenn in selben SG26 LIN DE7140 ="9990001000748" (Mehrmenge) | Wenn in selben SG26 LIN DE7140 = |
| [67] | Es sind nur die Artikelnummern erlaubt, die im Kapitel 2 „Codeliste der Artikelnummer“ in derCodeliste der Artikelnummern und Artikel-ID ein „X“ für den entsprechenden Prüfidentifikator haben. | Es sind nur die Artikelnummern erlaubt, die im Kapitel 2 „Codeliste der Artikelnummer“ in der |
| [77] | Wenn SG26 DTM+156 (Positionsbezogener Abrechnungszeitraum Ende) ≤ 1.1.2024 0:00 gesetzlicher deutscher Zeit | Wenn SG26 DTM+156 (Positionsbezogener Abrechnungszeitraum Ende) ≤ 1.1.2024 0:00 |
| [516] | Hinweis: Ein Lieferschein zu einerRechnung ist für alle Abrechnungszeiträum e, die erstmals nach dem 1.12.2019 abgerechnet werden und für alle Abrechnungszeiträum e, für die sich nach dem 1.12.2019 geänderte Mengen oder Leistungswerte ergeben, nötig. | Hinweis: Ein Lieferschein zu einer |
| [520] | Hinweis: Es sind nur dieArtikel-IDs aus dem Preisblatt erlaubt | Hinweis: Es sind nur die |
| [940] | Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen | Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch |

## 202604/Rechnungsstellung/PRICAT (15)

| Nr. | bisher | neu |
|---|---|---|
| [2] | Code Z08 Höchstspannung X Z09 Hochspannung X Z10 Mittelspannung X Z11 Niederspannung X | Wenn in dieser SG36 LIN in DE7140 9990001000813 vorhanden |
| [4] | Marktlokation mit unterbrechbaren Verbrauchseinrichtung nach § 14a EnWG mit iMS Z20 POG bei verbrauchender X | Wenn SG36 IMD+C in diesem IMD vorhanden |
| [10] | Wenn in dieser SG36 ein weiteres RNG (d. h. für diese Gruppenartikel-ID eine weitere Zone) vorhanden ist, in der der Wert des DE6162 (Wertebereichsgrenze, untere) größer ist als der Wert des DE6162 in diesem RNG | Wenn eine weitere SG36 vorhanden ist, bei der sich der Inhalt von LIN DE7140 von LIN DE7140 dieser SG36 nur in der Ziffer nach dem letzten "-" unterscheidet und die Ziffer dort größer ist als in dieser SG36 (also eine Artikel-ID zur selben Gruppenartikel-ID vorhanden ist) |
| [31] | wenn BGM DE1001 = Z32 | wenn BGM DE1001 = Z32 (Preisblatt Messstellenbetrieb) |
| [34] | wenn BGM DE1001 = Z77 | wenn BGM DE1001 = Z77 (Preisblatt Konfigurationen) |
| [45] | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Abrechnung Messstellenbetrieb für die Sparte Strom" genannt sind | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Abrechnung Messstellenbetrieb für die Sparte Strom" für die jeweilige Marktrolle genannt sind |
| [46] | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Artikel-ID für den Universalbestellprozess für die Sparte Strom" genannt sind | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Artikel-ID für die Bestellprozesse beim MSB" genannt sind |
| [57] | wenn BGM DE1001 = Z94 | wenn BGM DE1001 = Z94 (Preisblatt Technik) |
| [61] | Wenn in dieser SG36 der Wert der Zahl nach dem - aus LIN DE7140 >01 | Wenn in dieser SG36 der Wert der Zahl nach dem "-" aus LIN DE7140 > 01 |
| [65] | Text im AHB nicht gefunden (bitte prüfen). | wenn in dieser SG36 der Teil des Codes in LIN DE7140 nach dem "-" von "01" abweicht |
| [66] | Text im AHB nicht gefunden (bitte prüfen). | wenn im DE7140 des LIN dieser SG36 der Teil des Codes nach dem "-" den Wert 02 hat, muss dieses DE = 0 sein und in allen anderen RNG zu Artikel-ID, bei denen der Teil des Codes vor dem "-" mit dem DE7140 des LIN dieser SG36 übereinstimmt, muss der Wert dieses DE mit dem Wert des DE6152 eines anderen RNG zu einer Artikel-ID bei dem der Teil des Codes vor dem "-" mit dem DE7140 des LIN dieser SG36 übereinstimmt, identisch sein |
| [67] | Text im AHB nicht gefunden (bitte prüfen). | wenn in dieser SG17 ein weiteres LIN vorhanden ist, in dem der Teil des Codes vor dem "-" des DE7140 mit dem des DE7140 des LIN dieser SG36 identisch ist und in dem der Wert nach dem "-" um eins größer ist, als der Wert nach dem "-" im DE7140 des LIN dieser SG36 |
| [72] | Text im AHB nicht gefunden (bitte prüfen). | Wenn in dieser SG36 die letzte Ziffer von LIN DE7140 >1 ist, dann muss es eine SG36 geben dessen Inhalt von LIN DE7140 sich von dem in dieser SG36 nur in der letzten Ziffer unterscheidet und in der der Wert von RNG DE6152 mit dem Wert dieses DE6162 übereinstimmt |
| [492] | ohne gemeindespezifische Konzessionsabgaben Z67 Preisblatt Blindarbeit X | wenn MP-ID in NAD+MR aus Sparte Strom |
| [511] | Hinweis: 1. Der genannte Wert gehört nicht zum Intervall. 2. Wenn in dieser SG36 die letzte Ziffer von LIN DE7140 >1, dann ist der Wert identisch mit dem Wert des DE6152 im RNG-Segment, in der SG36, in der die letzte Ziffer von LIN DE7140 um 1 kleiner ist, als die letzte Ziffer von LIN DE7140 in dieser SG36. 3. Die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n hat, muss kleiner sein, als die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n+1 hat. | Hinweis: 1. Der genannte Wert gehört nicht zum Intervall. 2. Die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n hat, muss kleiner sein, als die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n+1 hat. |

## 202604/Rechnungsstellung/REMADV (4)

| Nr. | bisher | neu |
|---|---|---|
| [517] | Hinweis: Wenn in dieserSG5 in AJT DE4465 ein Code aus Cluster Ablehnung auf Summenebene verwendet wird, ist diese SG7 so oft zu wiederholen, bis alle Fehler der Summenebene genannt sind. | Hinweis: Wenn in dieser |
| [529] | Hinweis: Wenn in dieser SG7 AJT DE4465 = A75 vorhanden, dann dürfen in den DE4440 dieses FTX- Segments nur Abschlagsrechnungsnummern genannt sein, welche in der Rechnung enthalten sind, deren Nummer in dieser SG7in SG7 RFF+AFL angegeben ist. | Hinweis: Wenn in dieser SG7 AJT DE4465 = A75 vorhanden, dann dürfen in den DE4440 dieses FTX- Segments nur Abschlagsrechnungsnummern genannt sein, welche in der Rechnung enthalten sind, deren Nummer in dieser SG7 |
| [537] | Hinweis: Diese SG7 ist sooft mit AJT DE4465 = AC5 zu wiederholen, bis alle Rechnungsnummern im RFF Segment dieser SG7 genannt sind, die in der INVOIC berücksichtigt werden sollten, die in diesem SG5 DOC DE1004 genannt ist, aber mindestens eine davon offensichtlich nicht berücksichtigt wurde. | Hinweis: Diese SG7 ist so |
| [538] | Hinweis: Jede Positionsnummer eines Angebotes muss in einem separaten DE4440 angegebenwerden. Reichen die fünf DE4440 für die Positionsnummern aller anzugebenden Angebote nicht aus, ist das SG7 FTX+Z16 zu wiederholen. | Hinweis: Jede Positionsnummer eines Angebotes muss in einem separaten DE4440 angegeben |

## 202604/Stammdaten/UTILMD/Gas (11)

| Nr. | bisher | neu |
|---|---|---|
| [26] | Wenn der Meldepunkt im SG5 LOC+172 (Meldepunkt) DE3225 das Format der Zählpunktbezeichnung hat | Wenn der Meldepunkt im SG5 LOC+172 (Meldepunkt) |
| [65] | Wenn Marktgebietsüberlappung besteht, sind alle Bilanzkreise des LF zu melden in denen freie Kapazitäten beim NB bestehen | Wenn Marktgebietsüber- |
| [77] | Wenn SG8 SEQ+Z03 ∧ [584] (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden | Wenn SG8 SEQ+Z03 (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden |
| [203] | Wenn STS+7++E06 / Z39 / ZC6 / ZC7 / ZT6 / ZT7 / Z02 / ZZD | Wenn STS+7++E06 / Z39 / ZC6 / ZC7 / ZT6 / |
| [205] | SEQ+Z01 SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) vorhanden | Wenn SG9 QTY+Y02 (TUM Kundenwert) nicht vorhanden |
| [283] | Wenn Empfänger der Nachricht der zum Nachrichtendatum aktuell zugeordnete Lieferant ist | Wenn Empfänger der Nachricht der zum |
| [362] | IMD++Z36+Z12 (Identifikationslogik: Marktlokations-ID) vorhanden | Wenn STS+E01++A03/ A17 nicht vorhanden |
| [527] | Hinweis: Es ist die ∧ [583] ID der Marktlokation und alle Identifikatoren der Messlokationen anzugeben | Hinweis: Es ist die ID der Marktlokation und alle Identifikatoren der Messlokationen anzugeben |
| [530] | Hinweis: Es sind alle an dem Meldepunkt vorhandenen Daten, die mit dieser Segmentgruppe übermittelt werden und zum Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind. Der Verteiler sowie der Berechtigte übernimmt immer das gesamte Datenpaket der Segmentgruppe einer Stammdatenänderung und überschreibt die bisher hinterlegten Daten zu dieser Segmentgruppe ab dem Datum „Änderung zum“. | Hinweis: Es sind alle an dem Meldepunkt vorhandenen Daten, die mit dieser Segmentgruppe übermittelt werden und zum Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind |
| [573] | Lieferanten) vorhanden | Hinweis: Wenn keine andere Information für „Name und Adresse für die Ablesekarte“ vorliegt, wird das Segment aus dem Kundennamen im NAD+Z09 und der Adresse aus der Korrespondenzanschrift NAD+Z04 zusammengesetzt |
| [583] | Verwendung der ID der Marktlokation | Hinweis: Verwendung der ID der Marktlokation |

## 202604/Stammdaten/UTILMD/Strom (69)

| Nr. | bisher | neu |
|---|---|---|
| [25] | Wenn die Veräußerungsform der Verantwortlichen in der Rolle LF transportiert, und dieses Segment somit nicht vorhanden sein darf. Die Bedingung wurde angepasst Marktlokation) | Wenn die Veräußerungsform der erzeugenden Marktlokation der Marktprämie zugeordnet ist |
| [29] | Wenn in dieser SG4 IDE+24 das entweder keine Daten beim NB vorhanden oder die Daten machen keinen Sinn für eine Position, die nicht in der Liste enthalten sein soll (MaLo zwar bekannt, aber nicht zugehörig zur Liste). Derzeit geht das nicht, weil Detail-Angaben immer erforderlich sind Fehler (11.12.2025) Vorgang fehlt, muss dieser auch angegeben werden können. Derzeit geht das nicht, weil eine Referenz auf eine Transaktionsnummer immer erforderlich ist | Wenn in dieser SG4 IDE+24 das STS+E01++A06: E_0017 bzw. A05: E_0052 (Zu viele Marktlokationen enthalten / entfallene Marktlokation) nicht vorhanden |
| [64] | Wenn mehr als eine SG8 SEQ+ZE1 (Netznutzungsabrechnungsdaten der Marktlokation) sondern das SG8 SEQ+ZE1 (Informative Netznutzungsabrechnungsdaten der Marktlokation) Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden | Wenn mehr als eine SG8 SEQ+ZE1 (Informative Netznutzungsabrechnungsdaten der Marktlokation) mit einer Gruppen-/ Artikel-ID im SG8 PIA+Z02 (Gruppenartikel-ID / Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden |
| [65] | Wenn in derselben SG8 SEQ+ZE1 (Informative Netznutzungsabrechnungsdaten der Marktlokation) eine Gruppen-/Artikel-ID im PIA+Z02 (Gruppenartikel-ID / Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden Fehler (11.12.2025) "gemeinsamer Messung", bei der über ein Register die Energiemenge der Speicherheizung, oder die | Wenn in derselben SG8 SEQ+ZE1 (Informative Netznutzungsabrechnungsdaten der Marktlokation) eine Gruppen-/Artikel-ID im PIA+Z02 (Gruppenartikel-ID / Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden |
| [74] | Wenn in der selben SG8 SEQ+Z59 werden, wenn in dem Anwendungsfall auch ein Konfigurationsprodukt vorhanden ist. Bei einem "löschen" des Konfigurationsproduktes über das SG10 CCI+11++ZF6 (Kein Produkt zugeordnet) kann auch keine zugeordnete Definition angegeben werden. Fehler (13.12.2024) Verbrauchsart an der OBIS-Kennzahl der Marktlokation nur anzugeben ist, wenn keine TR durch den NB vergeben wurden. | Wenn in der selben SG8 SEQ+Z59 (Produkt-Daten der Marktlokation) das PIA+5 (Produkt-Daten der Marktlokation) vorhanden |
| [75] | Wenn in diesem PIA+5 in DE7140 der Code "löschen" des Konfigurationsproduktes über das SG10 CCI+11++ZF6 (Kein Produkt zugeordnet) kann auch keine zugeordnete Definition angegeben werden. Fehler (13.12.2024) Verbrauchsart an der OBIS-Kennzahl der Marktlokation nur anzugeben ist, wenn keine TR durch den NB vergeben wurden. | Wenn in diesem PIA+5 in DE7140 der Code 9991000000721 (vgl.: Kapitel 4.2. Konfigurationsprodukte Leistungskurvendefinition der Codeliste der Konfigurationen) vorhanden |
| [77] | Wenn SG8 SEQ+Z03 ∧ [2061] (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden | Wenn SG8 SEQ+Z03 (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden |
| [89] | Wenn im SG8 SEQ+Z01 (Daten der werden die Daten in Marktlokation) mit identischer Zeitraum-ID im Zeiträumen übertragen. Die DE1050 wie in diesem SG8, das SG10 CCI+++ZA6 Bedingung wurde angepasst, so dass diese nur auf die Prognose auf Basis von Profilen) CAV+E14 (TLP/ jeweiligen Zeiträume wirkt. | Wenn im SG8 SEQ+Z01 (Daten der Marktlokation) mit identischer Zeitraum-ID im DE1050 wie in diesem SG8, das SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+E14 (TLP/TEP) vorhanden |
| [92] | Wenn Wert | Wenn Wert innerhalb SG bzw. Segment geändert wird |
| [97] | Wenn in einem SG10 CAV+ZH9 DE7110 der Marktlokation benötigt Code der Produkteigenschaft (Wertebereich) 9991000002420 (Marktprämie) vorhanden ist Laut der UTILMD-AHB, soll hier Fehler (26.05.2025) zwar die SG8 mit dem Segmentgruppeneröffnenden Segment (SEQ+Z98) aufgebaut werden, aber die untergeordnete Segmentgruppe 10 „Zugeordnete Marktpartner“, die in diesem Anwendungsfall lediglich zur Angabe des MSB verwendet wird, wird entsprechend der Bedingung 483 nur bei gemessener Marktlokationen angeben. Das würde bedeuten, dass die SG8 mit dem SEQ-Segment bei Pauschalanlagen keine weiteren Segmente als das SEQ-Segment enthalten würde und somit keine fachlichen Informationen überträgt und somit auch die SG8 unnötigerweise eröffnet werden würde. In dem Anwendungsfall würde Fehler (13.12.2024) | Wenn in einem SG10 CAV+ZH9 DE7110 der Code der Produkteigenschaft (Wertebereich) 9991000002420 (Marktprämie) vorhanden ist |
| [101] | Wenn SG10 CCI+++ZA6 diesem Segment unbeabsichtigt aufgenommen worden. Diese Bedingung ist hier nicht korrekt und wurde wieder entfernt. Somit wurde der vorherige Zustand an diesem Segment wieder hergestellt. | Wenn SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+E14/ Z36 (TLP/ TEP/ TEP mit Ref.messung) in dieser SG8 vorhanden |
| [108] | Wenn in derselben SG8 (Netznutzungsabrechnungsdaten der Marktlokation) eine Gruppen-/Artikel-ID im PIA+Z02 (Gruppenartikel-ID / Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden Im Anwendungsfall 55035 gibt Fehler (31.01.2025) es kein SG8 SEQ+Z45 (Netznutzungsabrechnungsdaten der Marktlokation) sondern das SG8 SEQ+ZE1 (Informative Netznutzungsabrechnungsdaten der Marktlokation) Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden | Wenn in derselben SG8 (Netznutzungsabrechnungsdaten der Marktlokation) eine Gruppen-/Artikel-ID im PIA+Z02 (Gruppenartikel-ID / Artikel-ID), welche mit 1-08-1/2/3/4/5 beginnt, vorhanden |
| [118] | Wenn in dieser SG8 SEQ+Z98 SG10 angepasst werden. CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+E02 (SLP/SEP) vorhanden | Wenn in dieser SG8 SEQ+Z98 SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+E02 (SLP/ SEP) vorhanden |
| [119] | Wenn in der SG8 SEQ+Z01 SG10 CCI+++ZA6 entfernt, um dem Sender seine Sicht der Daten zu ermöglichen. Die [479] wurde entfernt, da diese immer erfüllt ist, da in diesem Anwendungsfall ausschließlich die Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. Fehler (17.04.2025) werden die Daten in Zeiträumen übertragen. Die Prognose auf Basis von Profilen) CAV+E02 (SLP/ Marktlokation: Prognose auf Basis von Profilen) Bedingungen wurden mit identischer Zeitraum-ID im DE1050 CAV+E02 angepasst, so dass diese nur auf die jeweiligen Zeiträume | Wenn in der SG8 SEQ+Z01/ Z98 SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+E02 (SLP/SEP) vorhanden |
| [122] | Wenn in dieser SG8 SEQ+Z98 SG10 Das aktuell geltende MsbG CCI+++E03 (Spannungsebene der Marktlokation) sieht in den §§60 ff. MsbG vor, dass an allen Marktlokationen mit einem intelligenten Messsystem für die gesetzlich genannten Zwecke standardmäßig Last- oder Zählerstandgänge an die berechtigten Stellen übermittelt werden. Damit der LF auch weiterhin die benötigte Jahresverbrauchsprognose in der Niederspannung (für Zuordnung und Abschlagsplanung) erhält, ist diese Anpassung notwendig. | Wenn in dieser SG8 SEQ+Z98 SG10 CCI+++E03 (Spannungsebene der Marktlokation) CAV+E06 (Niederspannung) vorhanden |
| [133] | Wenn an der übermittelten Marktlokation erfüllt ist. / Messlokation vorhanden | Wenn an der übermittelten Marktlokation / Messlokation vorhanden |
| [148] | Wenn in dieser SG8 im SG8 PIA+Z02 Marktlokation mit 14a Modul 3 (Gruppenartikel-ID / Artikel-ID), die Artikel-ID ist eine Zuordnung der Artikel-ID zu der Zählzeitdefinition und deren zugeordnete Zählzeitregister notwendig, da für diese Energiemengen unterschiedliche Netzentgelte (Gruppenartikel-ID / Artikel-ID), eine SG8 mit 1- anfallen. 02-0-017 und eine mit 1-02-0-018 vorhanden | Wenn in dieser SG8 im SG8 PIA+Z02 (Gruppenartikel-ID / Artikel-ID), die Artikel-ID 1-02-0-017/ 1-02-0-018 vorhanden |
| [190] | Wenn in derselben SG8 SEQ+Z60/ZG8/ Die Bedingung ist auch in Fehler (17.04.2025) Anwendungsfällen enthalten, in welchen Erwartete / Im System vorhandene / Informative Daten angegeben werden Fehler (17.04.2025) Anwendungsfällen enthalten, in welchen Erwartete / Im System vorhandene Daten angegeben werden. Fehler (17.04.2025) (Erforderliches Produkt) DE7140 ein Produkt- nicht angegeben. Diese wurde ergänzt. Konfigurationen im Kapitel 6 "Produkte zur | Wenn in derselben SG8 SEQ+Z60/ ZG8/ ZG9/ ZE0 (Produkt-Daten der Netzlokation) PIA+5+9991000000721:Z12 vorhanden |
| [191] | Wenn im SG4 IDE+Z01 (Identifikation einer Marktlokation kann eine | Wenn im SG4 IDE+Z01 (Identifikation einer Liste) STS+E01 (Status der Antwort der Liste) nicht vorhanden |
| [198] | Wenn SG4 ∧ [570] STS+7++E03(Transaktionsgrund: Wechsel) vorhanden | Wenn SG4 STS+7++E03(Transaktionsgrund: Wechsel) vorhanden |
| [202] | Wenn SG8 SEQ+Z78 RFF+Z39 (Keine RFF+Z18 ist nicht möglich, da dieses Segment nicht in dem betroffenen Anwendungsfall vorhanden ist. Dies ist auch nicht mehr nötig, da in dem Anwendungsfall nur eine Marktlokation genannt werden kann identischer Qualität im DE1229 der SG8 SEQ für die in diesem RFF DE1154 genannte Gerätenummer eines Zählers das RFF+Z14 (Referenz auf das Smartmeter-Gateway) nicht | Wenn SG8 SEQ+Z78 RFF+Z39 (Keine standardisierte Lokationsbündelstruktur vorhanden), mit identischer Zeitraum-ID im DE1050 wie im DE3224 dieses Segments |
| [203] | Wenn STS+7++E06 / Z39 / ZC6 / ZC7 / ZT6 ermittelt, da sich dieser nicht | Wenn STS+7++E06 / Z39 / ZC6 / ZC7/ ZT6/ ZT7 / Z02 / ZZD vorhanden |
| [232] | Wenn SG10 CCI+++Z83 (Messtechnische Bedingungen erfüllt war, das Segmentgruppeneröffnende Segment ohne Stammdaten in der Nachricht vorhanden wäre. | Wenn SG10 CCI+++Z83 (Messtechnische Einordnung der Marktlokation) CAV+Z52 (iMS) vorhanden |
| [253] | Wenn SG4 STS+E01++ZC9 (Ablehnung Zuordnung möglich" abgelehnt werden muss, kann diese Information nicht angegeben werden | Wenn SG4 STS+E01++ZC9 (Ablehnung (keine Zuordnung möglich)) nicht vorhanden |
| [265] | Wenn im SG8 SEQ+Z01 (Daten der Daten zu ermöglichen. Die [479] wurde entfernt, da diese immer erfüllt ist, da in diesem Anwendungsfall ausschließlich die Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. | Wenn im SG8 SEQ+Z01/ Z98 (Daten der Marktlokation) das SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+Z36 (TEP m. Referenzmessung) vorhanden |
| [266] | Wenn im SG8 SEQ+Z01 (Daten der werden die Daten in Zeiträumen übertragen. Die SG8 SEQ+Z01 DE1050 wie in dieser SG8 SEQ, das Bedingung wurde angepasst, so dass diese nur auf die Marktlokation: Prognose auf Basis von Profilen) jeweiligen Zeiträume wirkt. CAV+Z36 (TEP m. Referenzmessung) vorhanden Die [479] wurde entfernt, da | Wenn im SG8 SEQ+Z01 (Daten der Marktlokation) mit identischer Zeitraum-ID im SG8 SEQ+Z01 DE1050 wie in dieser SG8 SEQ, das SG10 CCI+++ZA6 (Prognosegrundlage der Marktlokation: Prognose auf Basis von Profilen) CAV+Z36 (TEP m. Referenzmessung) vorhanden |
| [306] | Wenn SG5 | Wenn SG5 LOC+Z22 (ruhende Marktlokation) mit derselben Zeitraum-ID im DE3224 vorhanden wie in dieser SG8 im DE1050 (Referenz auf Zeitraum-ID) des SEQ+Z58 |
| [327] | Wenn die Zeitraum-ID im DE1050 dieser Marktlokation (RFF+Z18) nicht SG8 SEQ, welche mit der Zeitraum-ID einer SG6 vorhanden ist, ist die Bedingung 390 nie erfüllt und somit nie eine Zählzeitendefinition anzugeben, was falsch wäre. Weiter ist das SG6 DTM+157 in dem Anwendungsfall nicht | Wenn die Zeitraum-ID im DE1050 dieser SG8 SEQ, welche mit der Zeitraum-ID einer SG6 RFF+Z47/Z48/Z49 (Verwendungszeitraum der Daten) identisch ist und in deren SG das SG6 DTM+Z25 (Verwendung der Daten ab) im DE2380 ≥ 202212312300?+00 ist |
| [350] | Wenn SG8 SEQ+Z78/ZD5 RFF+Z31 In den Anwendungsfällen Fehler (20.03.2025) (Referenz auf die Lokationsbündelstruktur) 55035, 55095 und 55060 ist im dem SEQ der Code ZD5 vorhanden. Aus diesem Grund wurde die Bedingung angepasst, damit diese auch bei den genannten Anwendungsfällen passt Fehler (18.02.2025) Anwendungsfällen enthalten, in welchen in dem SEQ (OBIS-Daten der Marktlokation) nicht der Code Z02 genutzt wird. Auch ist bei der Bedingung die | Wenn SG8 SEQ+Z78/ZD5 RFF+Z31 (Referenz auf die Lokationsbündelstruktur) vorhanden |
| [363] | Wenn SG4 ∧ [566] STS+E01++A50 (Status der Antwort) vorhanden | Wenn SG4 STS+E01++A50 (Status der Antwort) vorhanden |
| [367] | Wenn SG4 ∧ [643] STS+E01++A05/ A14 (Status der Antwort) vorhanden | Wenn SG4 STS+E01++A05/ A14 (Status der Antwort) vorhanden |
| [391] | Wenn in derselben SG8 SEQ+Z20 (OBIS Daten der Zähleinrichtung / Smartmeter-Gateway) eine OBIS-Kennzahl für Zählerstand im PIA+5 vorhanden und es sich lt. Codeliste OBIS um eine OBIS mit zugeordneter Zählzeit handelt (Tarif: e = 1 .. 62) Präzisierung, dass nur die SG8 Fehler (25.02.2025) SEQ+Z20 herangezogen | Wenn in derselben SG8 SEQ+Z20 (OBIS Daten der Zähleinrichtung / Smartmeter-Gateway) eine OBIS-Kennzahl für Zählerstand im PIA+5 vorhanden und es sich lt. Codeliste OBIS um eine OBIS mit zugeordneter Zählzeit handelt (Tarif: e = 1 .. 62) |
| [396] | Wenn in derselben SG8 SEQ+Z02/ ZA1/ Die genannten Pakete kommen Fehler (17.04.2025) auch in Anwendungsfällen vor, in welchen im SG8 "OBIS-Daten der Marktlokation" nicht nur | Wenn in derselben SG8 SEQ+Z02/ ZA1/ ZA2 (OBIS-Daten der Marktlokation) eine OBIS-Kennzahl für Wirkarbeit und 1/4 Stunde im PIA+5 vorhanden |
| [399] | Wenn im SG8 SEQ+Z78/ZC7/ZC8 RFF+Z31 (Referenz auf die Lokationsbündelstruktur), mit identischer Zeitraum-ID im DE1050 wie im DE3250 dieses Segments sowie identischen Codes im DE1229 des SG8 SEQ und im DE1153 der Code Z31 (Lokationsbündelstruktur) vorhanden ist und im DE1154 (ID der Lokationsbündelstruktur) der Code 9992 00000 001 8 nicht vorhanden ist. | Wenn im SG8 SEQ+Z78 mit identischer Zeitraum-ID im DE1050 wie im DE3224 dieses Segments, das RFF+Z31 (Lokationsbündelstruktur) im DE1153 der Code Z31 (Lokationsbündelstruktur) vorhanden, und im DE1154 (ID der Lokationsbündelstruktur) ein Code vorhanden ist welcher nicht der Code 9992 00000 001 8 ist. |
| [403] | Wenn nicht dieselbe MP-ID in SG2 gMSB die Verpflichtungsanfrage an den Empfäger NB. Somit kann diese Bedingung nie erfüllt sein, der Empgänger somit ein NB ist und dieser mit der Codenummer als NB nie als MSB zugerodnet sein kann. Bedingung angepasst. | Wenn nicht dieselbe MP-ID in SG2 NAD+MS (Nachrichtensender) und im SG8 SEQ+Z01 (Daten der Marktlokation) SG10 CCI+++ZB3 (Zugeordnete Marktpartner) CAV+Z91 (Messtellenbetreiber) vorhanden |
| [449] | Wenn in derselben SG8 das SG10 CCI+6++ZA9 CAV=ZG3 (Aggreg.verantw. ÜNB und Lokation im Regelbetrieb) vorhanden Fehler (13.12.2024) Festlegungen angepasst. | Wenn in derselben SG8 das SG10 CCI+6++ZA9 CAV=ZG3 (Aggreg.verantw. ÜNB und Lokation im Regelbetrieb) vorhanden |
| [483] | Wenn SG4 STS+7++xxx+ZW7 Marktlokation) vorhanden die in diesem Anwendungsfall lediglich zur Angabe des MSB verwendet wird, wird entsprechend der Bedingung 483 nur bei gemessener Marktlokationen angeben. Das würde bedeuten, dass die SG8 mit dem SEQ-Segment bei Pauschalanlagen keine weiteren Segmente als das SEQ-Segment enthalten würde und somit keine fachlichen Informationen überträgt und somit auch die SG8 unnötigerweise eröffnet werden würde. Im Anwendungsfall 55060 gibt Fehler (31.01.2025) es kein SG8 SEQ+Z01 (Daten der Marktlokation) sondern das SG8 SEQ+Z98 (Informative Daten der Marktlokation) (Marktlokation) referenziert wie dieses SG8 SEQ+Z98 (Informative Daten der Marktlokation) Fehler (13.12.2024) Lokationsbündelstruktur war 14stellig. Dies wurde korrigiert, sodass dieser die korrekten 13 Stellen hat und somit mit dem Code in der Codeliste übereinstimmt. Im weiteren wurde die Bedingung einfacher verständlich forumliert, ohne eine Änderung hervorzurufen. vorhanden ist Fehler (18.08.2025) | Wenn SG4 STS+7++xxx+ZW7 (Transaktionsgrundergänzung Gemessene Marktlokation) vorhanden |
| [523] | Hinweis: Mindestens einmal für jede Bilanzierung eine Marktlokation kann eine Marktlokation mehrfach vorhanden sein kann. | Hinweis: Mindestens einmal für jede Marktlokation bzw. Tranche, die in der DZÜ / BG-CL / LF-SZR berücksichtigt wurde |
| [524] | Hinweis: Mindestens einmal für jede Marktlokation bzw. Tranche, für die der LF nicht die gemeldete Ansicht des NB teilt Ergänzung der Bedingung, da Fehler (11.12.2025) das Ende des Messstellenbetriebs bei einer Stilllegung nur in den Fällen vom NB an den MSB mitgegeben werden darf, wenn die Stilllegung der MeLo keine Stilllegung der MaLo zur Folge hat. In den Fällen, in welchen die Stilllegung einer MeLo eine Stilllegung einer MaLo zur Folge hat, wird das Ende über den UC "Lieferende von NB an LF" an den MSB kommuniziert. Dies gilt für die Zuordnung der MeLo und der MaLo (Transaktionsgrund: Aufhebung einer Achtung diese Fehlerbehebung findet erst zum 1.4.2026 Anwendung, somit ist eine im Markt zeitgleiche Umsetzung möglich. Fehler (13.12.2024) Anwendungsfalls hat das DE2380 gefehlt, in welchem der Zeitpunkt angegeben wird. | Hinweis: Mindestens einmal für jede Marktlokation bzw. Tranche, für die der LF nicht die gemeldete Ansicht des NB teilt |
| [530] | Hinweis: Es sind alle an der Lokation Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind Die Voraussetzung [258] ist an Fehler (02.03.2026) dieser Stelle nicht in einem SG8 | Hinweis: Es sind alle an der Lokation vorhandenen Daten, die mit dieser Segmentgruppe übermittelt werden und zum Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind |
| [534] | Hinweis: Aufgrund der Wiederholbarkeit Segments "SG4 Vorgangsdes SG4 STS Status der Antwort ist die Angabe Identifikation STS Status der von max. acht Verwendungszeiträumen möglich. Antwort" können maximal 8 Verwendungszeiträume formatseitig übermittelt werden, da ansonsten die Bedingung im SG4 Vorgangs-Identifikation STS "Status der Antwort" bei mehr als 8 Verwendungszeiträumen nicht erfüllbar ist. Der Hinweis wird an den genannten Anwendungsfällen ergänzt. | Hinweis: Aufgrund der Wiederholbarkeit des SG4 STS Status der Antwort ist die Angabe von max. acht Verwendungszeiträumen möglich |
| [558] | Segment geändert wird | Hinweis: Diese Information kann freiwillig ausgetauscht werden |
| [570] | STS+7++E03(Transaktionsgrund: Wechsel) vorhanden | Hinweis: Netzbetreiber Alt |
| [572] | STS+7++xxx+ZW4 / ZAP (Transaktionsgrundergänzung verbrauchende Marktlokation / ruhende Marktlokation) vorhanden | Hinweis: Kundenname aus Anmeldung Lieferant neu |
| [579] | STS+7++ZG5 (Transaktionsgrund: Aufhebung der zukünftigen Zuordnung aufgrund § 38 EEG 2014 bzw. § 21b Abs. 1 Nr. 2 EEG 2017) nicht vorhanden | Hinweis: Auslösender Marktpartner (LFN bei STS+7++ZH0/ZG9, NB bei STS+7++ZH1) |
| [594] | ZPB des ZP der NGZ und die ZPB der NZR anzugeben | Hinweis: Es ist der ZPB des ZP der NGZ und die ZPB der NZR anzugeben |
| [606] | IDE+24 das STS+E01++A06: E_0017 bzw. A05: E_0052 (Zu viele Marktlokationen enthalten / entfallene Marktlokation) nicht vorhanden | Hinweis: In diesem Segment bzw. SG sind die Daten aus der Sicht des NB anzugeben |
| [630] | Hinweis: Wenn die Liste abgelehnt wird, ist der Korrkekturliste eine Marktlokation auch mehrfach vorhanden sein. | Hinweis: Wenn die Liste abgelehnt wird, ist kein Vorgang enthalten |
| [643] | STS+E01++A05/ A14 (Status der Antwort) vorhanden | Hinweis: Nachfolgender Netzbetreiber |
| [663] | DE9013 (Status der Antwort) ein Antwortcode aus dem Cluster Zustimmung vorhanden ist | Hinweis: Es ist die ID der Marktlokation und die ZPB des ZP der NGZ anzugeben |
| [678] | Datenclearing erforderlich | Hinweis: Es sind alle Marktlokationen, zu nennen, die aktuell und / oder zukünftig dem gleichen Lokationsbündel angehören |
| [680] | Datenclearing erforderlich | Hinweis: Es sind alle Steuerbaren Ressourcen, zu nennen, die aktuell und / oder zukünftig dem gleichen Lokationsbündel angehören |
| [683] | Datenclearing erforderlich | Hinweis: Es sind alle ID der Netzlokationen, welche der im SG5 LOC+Z16 angegebenen Marktlokation aktuell und / oder zukünftig vorgelagert sind, anzugeben |
| [687] | Hinweis: Es sind alle Messlokationen zu nennen, die für die Energiemengenermittlung aktuell und / oder zukünftig der im LOC+Z16/ Z22 angegebenen Marktlokation notwendig sind Z22 angegebenen Marktlokation notwendig sind Fehler (17.04.2025) werden die Daten in Zeiträumen übertragen. Die Bedingungen wurden angepasst, so dass diese nur auf die jeweiligen Zeiträume wirken. | Hinweis: Es sind alle Messlokationen zu nennen, die für die Energiemengenermittlung aktuell und / oder zukünftig der im LOC+Z16/ Z22 angegebenen Marktlokation notwendig sind |
| [2000] | Je SG5 | Je SG5 LOC+Z16 (Marktlokation) ist genau einmal die Segmentgruppe anzugeben |
| [2001] | STS+7++xxx+ZW5 (Transaktionsgrundergänzung Tranche) vorhanden | Segmentgruppe ist mindestens zweimal je SG4 IDE+24 (Vorgang) anzugeben |
| [2004] | Segmentgruppe ist genau einmal für jede Marktlokationen die Zeitraum-ID aus dem DE1156 der SG6 RFF+Z49 vorliegenden Informationen zur Marktlokationsanschrift zu übermitteln | Segmentgruppe ist genau einmal für jede Zeitraum-ID aus dem DE1156 der SG6 RFF+Z49 (Verwendungszeitraum der Daten: "Gültige Daten") anzugeben |
| [2005] | Segmentgruppe ist mindesten einmal für ein einziges Produkt der Marktlokation angegeben werden. Es kann aber vorkommen, dass in einer Zeitscheibe mehr als ein Produkt der Marktlokation zugeordnet ist. Daher müssen in einer Zeitscheibe mehrere Messprodukte mitteilbar sein. | Segmentgruppe ist mindesten einmal für jede Zeitraum-ID aus dem DE1156 der SG6 RFF+Z49 (Verwendungszeitraum der Daten: "Gültige Daten") anzugeben |
| [2006] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [199] an der Segmentgruppe erfüllt wird. Dabei ist dieselbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben Fehler (17.04.2025) | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [199] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2007] | Segmentgruppe ist genau einmal für jede Die [479] wurde entfernt, da diese immer erfüllt ist, da in diesem Anwendungsfall Segmentgruppe erfüllt wird. Dabei ist dieselbe ausschließlich die Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. Fehler (17.04.2025) Bedingung [119] wurde entfernt, um dem Sender seine Sicht der Daten zu ermöglichen. Die [479] wurde entfernt, da diese immer erfüllt ist, da in diesem Anwendungsfall ausschließlich die Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. Fehler (17.04.2025) werden die Daten in Zeiträumen übertragen. Die | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [199] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2008] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [89] an der Segmentgruppe erfüllt wird. Dabei ist dieselbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben Einschränkung wurde entfernt, Fehler (17.04.2025) um dem Sender seine Sicht der Daten zu ermöglichen. Die [479] wurde entfernt, da diese immer erfüllt ist, da in diesem Anwendungsfall ausschließlich die Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [89] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2009] | Segmentgruppe ist genau einmal für jede diese immer erfüllt ist, da in diesem Anwendungsfall ausschließlich die Segmentgruppe erfüllt wird. Dabei ist dieselbe Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [89] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2010] | Segmentgruppe ist genau einmal für jede anzugeben, bei der die Bedingung [266] an der ausschließlich die Segmentgruppe erfüllt wird. Dabei ist dieselbe Transaktionsgrundergänzung "Erzeugende Marktlokation" vorhanden ist. ist dieselbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben Fehler (13.12.2024) Festlegungen angepasst. | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [266] ∧ [479] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2015] | Einmal für | Einmal für jede ruhende Marktlokation, die der Marktlokation "Kundenanlage" aus dem SG5 LOC+Z16 (Marktlokation) untergeordnet ist |
| [2017] | Je SG5 LOC+Z17 (Messlokation) ist genau einmal die Segmentgruppe anzugeben Muss X | Je SG5 LOC+Z17 (Messlokation) ist genau einmal die Segmentgruppe anzugeben |
| [2018] | Datenclearing erforderlich | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [266] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2121] | Segmentgruppe ist genau einmal je SG8 Der Code Z98 (Informative Fehler (11.12.2025) Daten der Marktlokation) wurde entfernt, da für die Informativen Daten kein Zeitreihentyp bzw. die Angabe der Spannungsebene nicht notwendig ist. | Segmentgruppe ist genau einmal je SG8 SEQ+Z01/ Z80/Z81 (Daten der Marktlokation/ Erwartete Daten der Marktlokation/ Im System vorhandene Daten der Marktlokation) anzugeben |
| [2308] | Für jede ID im SG5 LOC+Z16 (Marktlokation) DE3225, mindestens einmal der Codenummer als NB nie als MSB zugerodnet sein kann. Bedingung angepasst. | Für jede ID im SG5 LOC+Z16 (Marktlokation) DE3225, mindestens einmal anzugeben |
| [2357] | LOC+Z20 (Technische Ressource) vorhanden | Je SG5 LOC+Z20 (Technische Ressource) ist genau einmal die Segmentgruppe anzugeben |

## 202604/Stammdaten/UTILTS (8)

| Nr. | bisher | neu |
|---|---|---|
| [6] | Wenn das SG8 RFF+Z23 (Referenz auf Rechenschritt) in derselben SG8 SEQ+Z37 und der selben Zeitraum-ID nicht vorhanden | Wenn das SG8 RFF+Z23 (Referenz auf Rechenschritt) in derselben SG8 SEQ+Z37 nicht vorhanden |
| [30] | Der Wert von CCYY | Der Wert von CCYY in diesem DE muss genau um eins höher sein, als der Wert CCYY des SG5 DTM+Z34 (Gültigkeitsbeginn) DE2380 |
| [37] | " für SG5 DTM Gültigkeitsende der ausgerollten Definition und wurde entfernt. Zusätzlich wurde die Präzisierung eingeführt, dass alle Codes in diesem DTM-Segment innerhalb eines Vorgangs (IDE+24) den gleichen Code im DE2379 besitzen müssen. | Wenn ein Gültigkeitsende bereits angegeben werden kann. |
| [47] | war der Name des DTM+Z44 Segments als Zählzeitänderungszeitpunkt angegeben, korrekterweise lautet der Name Schaltzeitänderungszeitpunkt. Dieser Fehler wurde behoben. | Wenn in SG8 SEQ+Z73 DTM+Z44 (Schaltzeitänderungszeitpunkt) im DE2379 der Code 401 vorhanden |
| [55] | Es ist der Wert | Es ist der Wert einzutragen, der sich aus der Wiederholungshäufigkeit des SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) ergibt. Bedeutet: Das erste SG6 RFF+Z49/ Z53 hat somit die „1“, das zweite die „2“, das dritte die „3“ usw. |
| [58] | Wenn im selben SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum- | Wenn im selben SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum-ID) eine Zeitraum ID genannt ist, die kleiner ist als in einem anderen SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) DE1156 (Zeitraum-ID) |
| [61] | Wenn in einem STS+E01 im DE9013 (Status der Antwort) ein Antwortcode aus dem Cluster Ablehnung | Wenn in einem STS+E01 im DE9013 (Status der Antwort) ein Antwortcode aus dem Cluster Ablehnung vorhanden ist |
| [2005] | Segment ist genau einmal für jede Zeitraum-ID aus dem DE9012 der SG5 STS+E01 ("Status der Antwort") anzugeben, wenn im selben SG5 STS+E01 im DE9013 der Code A99 ("Sontiges") enthalten ist | Segment ist genau einmal für jede Zeitraum-ID aus dem DE9012 der SG5 STS+E01 ("Status der Antwort") anzugeben, wenn im selben SG5 STS+E01 im DE9013 der Code A99 ("Sonstiges") enthalten ist |

## 202610/Berichte/IFTSTA (2)

| Nr. | bisher | neu |
|---|---|---|
| [155] | Text im AHB nicht gefunden (bitte prüfen). | Wenn dieser Anwendungsfall im Rahmen des Use-Cases "Messlokationsänderung vom NB an MSB" oder "Messlokationsänderung vom LF an MSB" der Anwendungshilfe "Prozesse zur Änderung der Technik an Lokationen" oder der WiM verwendet wird. |
| [538] | Text im AHB nicht gefunden (bitte prüfen). | Hinweis: An dieser Stelle wird der Code aus dem EBD übermittelt |

## 202610/Berichte/INSRPT (1)

| Nr. | bisher | neu |
|---|---|---|
| [515] | Hinweis: "≤ dem Wert im DE2380 des DTM+137" bedeutet, dass der dort genannte Tag ≥ dem in diesem DTM genannten Tag sein muss, wenn in DE2379 der Code 102 steht. zu entfernen. | Hinweis: "≤ dem Wert im DE2380 des DTM+137" bedeutet, dass der dort genannte Tag ≥ dem in diesem DTM genannten Tag sein muss, wenn in DE2379 der Code 102 steht. |

## 202610/Bestellvorgang/ORDERS (7)

| Nr. | bisher | neu |
|---|---|---|
| [60] | MP-ID nur aus Sparte Gas DE3055: 9 GS1 X 332 DE, DVGW Service & Consult GmbH X | MP-ID nur aus Sparte Gas |
| [163] | Wenn innerhalb der Nachricht eine SG30 CCI+++ZA9 (Messprodukt für Übertragungsnetzbetreiber relevant) vorhanden ist. | Wenn innerhalb der Nachricht in einem PIA+5 (Erforderliches Produkt der Marktlokation / Erforderliches Produkt der Tranche) das DE7143 des 4. C212 mit einem Code ungleich V15 "Keine Datenlieferung an Marktrolle" vorhanden ist. |
| [184] | Text im AHB nicht gefunden (bitte prüfen). | Wenn es sich in der Position (SG34 RFF+Z03 DE1154) die innerhalb dieser SG29 LIN bestellt wird, um die Bestellung des Geräteübernahmeangebotes eines Smartmeter-Gateways handelt. |
| [185] | Text im AHB nicht gefunden (bitte prüfen). | Wenn FTX+Z29 (Endpunkt-Adresse (IP:Port)) vorhanden |
| [593] | Text im AHB nicht gefunden (bitte prüfen). | Hinweis: Daten des MSBN |
| [594] | Text im AHB nicht gefunden (bitte prüfen). | Hinweis: Wenn die Aufteilung der Tranche prozentual erfolgt. |
| [595] | Text im AHB nicht gefunden (bitte prüfen). | Hinweis: Wenn die Aufteilung auf Basis eines Aufteilungsfaktors wie z.B. der installierten Leistung auf Basis der Technischen Ressourcen erfolgt. Da die Berechnungsformel (UTILTS) derzeit nur für eine Marktlokation und nicht für eine Tranche ausgetauscht werden kann, ist ein bilateraler Austausch der Berechnungsformel initiiert vom NB an den MSB, notwendig. |

## 202610/Bestellvorgang/REQOTE (1)

| Nr. | bisher | neu |
|---|---|---|
| [52] | wenn im DE3155 in demselben COM der Code TE / AL vorhanden ist | Wenn im DE3155 in demselben COM der Code TE / AL Worhanden ist. |

## 202610/Bewegungsdaten/MSCONS (5)

| Nr. | bisher | neu |
|---|---|---|
| [155] | Text im AHB nicht gefunden (bitte prüfen). | Wenn Übertragungsdatei zu Testzwecken ausgetauscht wird. |
| [492] | Wenn MP-ID in NAD+MR (Nachrichtenempfänger) aus Sparte Strom | wenn MP-ID in NAD+MR aus Sparte Strom |
| [502] | Hinweis: Einmal für die Energiemenge von Beginn des Kalenderjahres bis zum Lieferbeginn und bis zu zweimal für die zwei höchsten Monatsleistungswerte (wegen KAV) von Beginn des Kalenderjahres bis zum Lieferbeginn | Hinweis: Einmal für die Energiemenge von Beginn des Kalenderjahres bis zum Lieferbeginn und mindestens einmal und bis zu zweimal für die zwei höchsten Monatsleistungswerte (wegen KAV) von Beginn des Kalenderjahres bis zum Lieferbeginn. |
| [581] | : Hinweis: Wenn es sich um die Übermittlung des Monatsmaximums gemäß WiM handelt. | Hinweis: Wenn es sich um die Übermittlung des Monatsmaximum gemäß WiM handelt. |
| [2002] | Segmentgruppe ist bis zu drei Mal je SG5 NAD+DP anzugeben | Segmentgruppe ist mindestens zweimal und maximal dreimal je SG5 NAD+DP anzugeben |

## 202610/Rechnungsstellung/INVOIC (6)

| Nr. | bisher | neu |
|---|---|---|
| [5] | Wenn NAD+MR DE3207 <> „DE“ | Wenn NAD+MR DE3207 <> "DE" |
| [6] | Wenn NAD+MR DE3207 = „DE“ | Wenn NAD+MR DE3207 = "DE" |
| [56] | Wenn DTM+137 (Nachrichtendatum ≥ 1.1.2023 0: 00 gesetzlicher deutscher Zeit | Wenn DTM+137 (Nachrichtendatum) ≥ 1.1.2023 0:00 gesetzlicher deutscher Zeit |
| [90] | Text im AHB nicht gefunden (bitte prüfen). | Der Wert muss < 01.01.2027 00:00 Uhr gesetzlicher deutscher Zeit sein |
| [527] | Text im AHB nicht gefunden (bitte prüfen). | Hinweis: Es ist die Umsatzsteuer- bzw. Steuernummer anzugeben, die vorher per PARTIN ausgetauscht wurde. |
| [903] | Text im AHB nicht gefunden (bitte prüfen). | Format: Möglicher Wert: 1 |

## 202610/Rechnungsstellung/PRICAT (15)

| Nr. | bisher | neu |
|---|---|---|
| [2] | Code Z08 Höchstspannung X Z09 Hochspannung X Z10 Mittelspannung X Z11 Niederspannung X | Wenn in dieser SG36 LIN in DE7140 9990001000813 vorhanden |
| [4] | Marktlokation mit unterbrechbaren Verbrauchseinrichtung nach § 14a EnWG mit iMS Z20 POG bei verbrauchender X | Wenn SG36 IMD+C in diesem IMD vorhanden |
| [10] | Wenn in dieser SG36 ein weiteres RNG (d. h. für diese Gruppenartikel-ID eine weitere Zone) vorhanden ist, in der der Wert des DE6162 (Wertebereichsgrenze, untere) größer ist als der Wert des DE6162 in diesem RNG | Wenn eine weitere SG36 vorhanden ist, bei der sich der Inhalt von LIN DE7140 von LIN DE7140 dieser SG36 nur in der Ziffer nach dem letzten "-" unterscheidet und die Ziffer dort größer ist als in dieser SG36 (also eine Artikel-ID zur selben Gruppenartikel-ID vorhanden ist) |
| [31] | wenn BGM DE1001 = Z32 | wenn BGM DE1001 = Z32 (Preisblatt Messstellenbetrieb) |
| [34] | wenn BGM DE1001 = Z77 | wenn BGM DE1001 = Z77 (Preisblatt Konfigurationen) |
| [45] | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Abrechnung Messstellenbetrieb für die Sparte Strom" genannt sind | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Abrechnung Messstellenbetrieb für die Sparte Strom" für die jeweilige Marktrolle genannt sind |
| [46] | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Artikel-ID für den Universalbestellprozess für die Sparte Strom" genannt sind | Es sind nur Werte aus der EDI@Energy Codeliste der Artikelnummern und Artikel-ID erlaubt, die in dieser in Kapitel "Artikel-ID für die Bestellprozesse beim MSB" genannt sind |
| [57] | wenn BGM DE1001 = Z94 | wenn BGM DE1001 = Z94 (Preisblatt Technik) |
| [61] | Wenn in dieser SG36 der Wert der Zahl nach dem - aus LIN DE7140 >01 | Wenn in dieser SG36 der Wert der Zahl nach dem "-" aus LIN DE7140 > 01 |
| [65] | Text im AHB nicht gefunden (bitte prüfen). | wenn in dieser SG36 der Teil des Codes in LIN DE7140 nach dem "-" von "01" abweicht |
| [66] | Text im AHB nicht gefunden (bitte prüfen). | wenn im DE7140 des LIN dieser SG36 der Teil des Codes nach dem "-" den Wert 02 hat, muss dieses DE = 0 sein und in allen anderen RNG zu Artikel-ID, bei denen der Teil des Codes vor dem "-" mit dem DE7140 des LIN dieser SG36 übereinstimmt, muss der Wert dieses DE mit dem Wert des DE6152 eines anderen RNG zu einer Artikel-ID bei dem der Teil des Codes vor dem "-" mit dem DE7140 des LIN dieser SG36 übereinstimmt, identisch sein |
| [67] | Text im AHB nicht gefunden (bitte prüfen). | wenn in dieser SG17 ein weiteres LIN vorhanden ist, in dem der Teil des Codes vor dem "-" des DE7140 mit dem des DE7140 des LIN dieser SG36 identisch ist und in dem der Wert nach dem "-" um eins größer ist, als der Wert nach dem "-" im DE7140 des LIN dieser SG36 |
| [72] | Text im AHB nicht gefunden (bitte prüfen). | Wenn in dieser SG36 die letzte Ziffer von LIN DE7140 >1 ist, dann muss es eine SG36 geben dessen Inhalt von LIN DE7140 sich von dem in dieser SG36 nur in der letzten Ziffer unterscheidet und in der der Wert von RNG DE6152 mit dem Wert dieses DE6162 übereinstimmt |
| [492] | ohne gemeindespezifische Konzessionsabgaben Z67 Preisblatt Blindarbeit X | wenn MP-ID in NAD+MR aus Sparte Strom |
| [511] | Hinweis: 1. Der genannte Wert gehört nicht zum Intervall. 2. Wenn in dieser SG36 die letzte Ziffer von LIN DE7140 >1, dann ist der Wert identisch mit dem Wert des DE6152 im RNG-Segment, in der SG36, in der die letzte Ziffer von LIN DE7140 um 1 kleiner ist, als die letzte Ziffer von LIN DE7140 in dieser SG36. 3. Die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n hat, muss kleiner sein, als die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n+1 hat. | Hinweis: 1. Der genannte Wert gehört nicht zum Intervall. 2. Die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n hat, muss kleiner sein, als die untere Wertegrenze zu der Artikel-ID, deren Zahl an der letzten Stelle den Wert n+1 hat. |

## 202610/Rechnungsstellung/REMADV (4)

| Nr. | bisher | neu |
|---|---|---|
| [517] | Hinweis: Wenn in dieserSG5 in AJT DE4465 ein Code aus Cluster Ablehnung auf Summenebene verwendet wird, ist diese SG7 so oft zu wiederholen, bis alle Fehler der Summenebene genannt sind. | Hinweis: Wenn in dieser |
| [529] | Hinweis: Wenn in dieser SG7 AJT DE4465 = A75 vorhanden, dann dürfen in den DE4440 dieses FTX- Segments nur Abschlagsrechnungsnummern genannt sein, welche in der Rechnung enthalten sind, deren Nummer in dieser SG7in SG7 RFF+AFL angegeben ist. | Hinweis: Wenn in dieser SG7 AJT DE4465 = A75 vorhanden, dann dürfen in den DE4440 dieses FTX- Segments nur Abschlagsrechnungsnummern genannt sein, welche in der Rechnung enthalten sind, deren Nummer in dieser SG7 |
| [537] | Hinweis: Diese SG7 ist sooft mit AJT DE4465 = AC5 zu wiederholen, bis alle Rechnungsnummern im RFF Segment dieser SG7 genannt sind, die in der INVOIC berücksichtigt werden sollten, die in diesem SG5 DOC DE1004 genannt ist, aber mindestens eine davon offensichtlich nicht berücksichtigt wurde. | Hinweis: Diese SG7 ist so |
| [538] | Hinweis: Jede Positionsnummer eines Angebotes muss in einem separaten DE4440 angegebenwerden. Reichen die fünf DE4440 für die Positionsnummern aller anzugebenden Angebote nicht aus, ist das SG7 FTX+Z16 zu wiederholen. | Hinweis: Jede Positionsnummer eines Angebotes muss in einem separaten DE4440 angegeben |

## 202610/Stammdaten/UTILMD/Gas (3)

| Nr. | bisher | neu |
|---|---|---|
| [4] | Wenn MP-ID in SG2 X [241] NAD+MR (Nachrichtenempfänger) in der Rolle LF | Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF |
| [511] | Hinweis: Zu verwenden bei der Abmeldung der Übergangsversorgung X | Hinweis: Zu verwenden bei der Abmeldung der Übergangsversorgung |
| [530] | Hinweis: Es sind alle an dem Meldepunkt vorhandenen Daten, die mit dieser Segmentgruppe übermittelt werden und zum Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind. Der Verteiler sowie der Berechtigte übernimmt immer das gesamte Datenpaket der Segmentgruppe einer Stammdatenänderung und überschreibt die bisher hinterlegten Daten zu dieser Segmentgruppe ab dem Datum „Änderung zum“. | Hinweis: Es sind alle an dem Meldepunkt vorhandenen Daten, die mit dieser Segmentgruppe übermittelt werden und zum Datum „Änderung zum“ Gültigkeit haben, anzugeben. Dies kann zur Folge haben, dass Segmentgruppen bzw. Segmente zu wiederholen sind |

## 202610/Stammdaten/UTILMD/Strom (32)

| Nr. | bisher | neu |
|---|---|---|
| [51] | Wenn die Marktlokations-ID im SG8 RFF+Z18 derselben SG8 SEQ+Z98 (Informative Daten der Marktlokation) mit derselben Zeitraum-ID im DE1050 nicht auf ein SG8 SEQ+Z78 (Referenz auf die Lokationsbündelstruktur) verweist, welches im SG8 RFF+Z31 (Referenz auf die Lokationsbündelstruktur) den Code der Lokationsbündelstruktur mit der ID 9992 00000 001 8 (Verbrauch ohne Messlokation (Pauschal)) vorhanden ist X X X | Wenn die Marktlokations-ID im SG8 RFF+Z18 derselben SG8 SEQ+Z98 (Informative Daten der Marktlokation) mit derselben Zeitraum-ID im DE1050 nicht auf ein SG8 SEQ+Z78 (Referenz auf die Lokationsbündelstruktur) verweist, welches im SG8 RFF+Z31 (Referenz auf die Lokationsbündelstruktur) den Code der Lokationsbündelstruktur mit der ID 9992 00000 001 8 (Verbrauch ohne Messlokation (Pauschal)) vorhanden ist |
| [67] | Wenn in keinem SG8 SEQ+Z79 (Bestandteil eine Produktpakets) CCI+Z66/CAV+ZH9 (Produkteigenschaft/ Code der Produkteigenschaft) der Code 9991000002933 (Ruhende Marktlokation ausprägen) vorhanden ist. | Wenn in keinem SG8 SEQ+Z79 (Bestandteil eine Produktpakets) CCI+Z66/CAV+ZH9 (Produkteigenschaft/ Code der Produkteigenschaft) der Code 9991000002933 (Marktlokation soll als ruhende Marktlokation zu einer Marktlokation „Kundenanlage“ nach §20 Abs. 1d EnWG (welche in diesem Fall neu auszuprägen ist), hinzugefügt werden (Bildung) vorhanden ist. |
| [77] | Wenn SG8 SEQ+Z03 ∧ [2061] (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden | Wenn SG8 SEQ+Z03 (Zähleinrichtungsdaten) CAV+Z30 (Identifikation/Nummer des Gerätes) nicht vorhanden |
| [78] | Wenn SG4 STS+7++E02 (Transaktionsgrund: benötigt, wenn an dieser selbst eine kME/mME vorliegt, nicht an allen Marklokationen eines Lokationsbündels, wenn an einer Marklokation des Lokationsbündels eine kME/ mME vorliegt. (Marktlokation) aus einer SG8 SEQ+Z01 (Daten der Marktlokation), in der SG10 CCI+++Z83 | Wenn SG4 STS+7++E02 (Transaktionsgrund: Einzug in Neuanlage) nicht vorhanden |
| [151] | Wenn bei der Bestellung ein Messprodukt der Codeliste der Konfigurationen aus dem Kapitel 4.4 mit dem Übertragungsweg "aus dem SMGW" bestellt wurde. Der Empfänger der Werte kann dadurch seine Firewall genau Konfigurieren | Wenn bei der Bestellung ein Messprodukt der Codeliste der Konfigurationen aus dem Kapitel 4.4 mit dem Ü̈bertragungsweg "aus dem SMGW" bestellt wurde. Der Empfänger der Werte kann dadurch seine Firewall genau Konfigurieren |
| [198] | Wenn SG4 ∧ [570] STS+7++E03(Transaktionsgrund: Wechsel) vorhanden | Wenn SG4 STS+7++E03(Transaktionsgrund: Wechsel) vorhanden |
| [209] | Wenn im selben Segment im DE2379 der für die Bedingung "Wenn im selben Segment im DE2379 der Code 106 vorhanden ist" anstatt der [158] jedoch die | Wenn im selben Segment im DE2379 der Code 303 vorhanden ist |
| [272] | Wenn im selben Segment im DE2379 der genannten Änderungshistorieneintrag war für die Bedingung "Wenn im selben Segment im DE2379 der Code 106 vorhanden ist" anstatt der [158] jedoch die | Wenn im selben Segment im DE2379 der Code 106 vorhanden ist |
| [276] | Zulässig sind ausschließlich Codes aus der Spalte „Code“ der Codeliste der Verwendungszwecke (Kapitel 2), sofern in derselben Zeile sowohl in der Spalte „Lokation/ Tranche“ als auch in der Spalte „Verwendbar für Marktrolle/ÜNB“ jeweils ein „X“ gesetzt ist und die Aussagen der Spalte „Erläuterung“ zur im DE7140 genannten Produkt-Code desselben PIA passen Löschen wurde im Rahmen des Fehler (29.06.2026) Umbaus in der Version UTILMD MIG S2.2 der Verwendungszwecke von den einzelnen SG10 direkt in das PIA vergessen und nun nachgeholt nicht vorhanden | Zulässig sind ausschließlich Codes aus der Spalte „Code“ der Codeliste der Verwendungszwecke (Kapitel 2), sofern in derselben Zeile sowohl in der Spalte „Lokation/Tranche“ als auch in der Spalte „Verwendbar für Marktrolle/ÜNB“ jeweils ein „X“ gesetzt ist und die Aussagen der Spalte „Erläuterung“ zur im DE7140 genannten Produkt-Code desselben PIA passen |
| [292] | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 6.1 "Anmeldung einer Zuordnung des LFN (UTILMD)" in der Spalte "Anmeldung einer Zuordnung des LFN (UTILMD) " mit dem entsprechenden Prüfidentifikator des Anwendungsfalls gekennzeichnet ist. | Es sind nur die Produkt-Codes erlaubt, die in der Codeliste der Konfigurationen im Kapitel 6.1 "Produkte zur Anmeldung einer Zuordnung des LFN (UTILMD)", durch Nennung des Prüfidentifikators für diesen Anwendungsfall gekennzeichnet sind |
| [328] | Wenn die Marktlokation stillgelegt wird X | Wenn die Marktlokation stillgelegt wird |
| [346] | Wenn SG10 CCI+++E13 (Zählertyp) CAV+MME (mME) in dieser SG8 vorhanden | Wenn SG10 CCI+++E13 (Zählertyp) CAV+MME (moderne Messeinrichtung nach MsbG) in dieser SG8 vorhanden |
| [356] | Wenn SG4 ∧ [2061] STS+E01++A50 (Status der Antwort) vorhanden | Wenn SG4 STS+E01++A50 (Status der Antwort) vorhanden |
| [363] | Wenn SG4 ∧ [566] STS+E01++A50 (Status der Antwort) vorhanden | Wenn SG4 STS+E01++A50 (Status der Antwort) vorhanden |
| [367] | Wenn SG4 ∧ [643] STS+E01++A05/ A14 (Status der Antwort) vorhanden | Wenn SG4 STS+E01++A05/ A14 (Status der Antwort) vorhanden |
| [402] | Wenn in derselben ∧ [420] SG8 (OBIS-Daten der Zähleinrichtung / Smartmeter-Gateway) eine OBIS-Kennzahl der Werteart "Zählerstand" im PIA+5 vorhanden | Wenn in derselben SG8 (OBIS-Daten der Zähleinrichtung / Smartmeter-Gateway) eine OBIS-Kennzahl der Werteart "Zählerstand" im PIA+5 vorhanden |
| [471] | Wenn im selben ⊻ [473] SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum-ID) eine Zeitraum ID genannt ist, die kleiner ist als in einem anderen SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) DE1156 (Zeitraum-ID) | Wenn im selben SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum-ID) eine Zeitraum ID genannt ist, die kleiner ist als in einem anderen SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) DE1156 (Zeitraum-ID) |
| [516] | Hinweis: Es ist der Änderungszeitpunkt anzugeben an dem das Zuordnungsende des NBA und der Zuordnungsbeginn des NBN zu einer Marktlokation fallen X | Hinweis: Es ist der Änderungszeitpunkt anzugeben an dem das Zuordnungsende des NBA und der Zuordnungsbeginn des NBN zu einer Marktlokation fallen |
| [560] | Hinweis: Dies entspricht dem Geschäftsvorfall A X | Hinweis: Dies entspricht dem Geschäftsvorfall A |
| [561] | Geschäftsvorfall A X | Hinweis: Dies entspricht dem Geschäftsvorfall B |
| [572] | STS+7++xxx+ZW4 / ZAP (Transaktionsgrundergänzung verbrauchende Marktlokation / ruhende Marktlokation) vorhanden | Hinweis: Kundenname aus Anmeldung Lieferant neu |
| [618] | Hinweis: Bisheriges Datum des MSBA. Sollte der MSBN ein abweichendes Datum verwenden wollen, so teilt er das neue Datum mit einer Stammdatenänderung mit Fehler (29.06.2026) Marklokation wird nur benötigt, wenn an dieser selbst eine kME/mME vorliegt, nicht an allen Marklokationen eines Lokationsbündels, wenn an (Marktlokation) aus einer SG8 SEQ+Z01 (Daten einer Marklokation des Lokationsbündels eine kME/ (Messtechnische Einordnung der Marktlokation) mME vorliegt. CAV+Z53 (kME/ mME) vorhanden ist, referenziert | Hinweis: Bisheriges Datum des MSBA. Sollte der MSBN ein abweichendes Datum verwenden wollen, so teilt er das neue Datum mit einer Stammdatenänderung mit |
| [640] | (Nachrichtenempfänger) X [233] ∧ in der Rolle NB | Hinweis: Wenn Antwort auf Aktivierung |
| [686] | Hinweis: Zu verwenden bei der Abmeldung der Übergangsversorgung. X | Hinweis: Zu verwenden bei der Abmeldung der Übergangsversorgung. |
| [695] | Hinweis: Verwendung, wenn Rolle LF einem Unternehmen NB zugeordnet ist X [696] | Hinweis: Verwendung, wenn Rolle LF einem Unternehmen NB zugeordnet ist |
| [715] | Hinweis: Dieser Transaktionsgrund darf für die betroffene Lokation nur X [719] angewendet werden, wenn zuvor vom LF eine Anfrage Abr.- Daten BK-Abr. in die Vergangenheit erfolgte oder eine Korrektur zuvor mit dem LF bilateral abgestimmt wurde (darunter fällt auch eine vom LF bestätigte rückwirkende E/G) | Hinweis: Dieser Transaktionsgrund darf für die betroffene Lokation nur angewendet werden, wenn zuvor vom LF eine Anfrage Abr.-Daten BK-Abr. in die Vergangenheit erfolgte oder eine Korrektur zuvor mit dem LF bilateral abgestimmt wurde (darunter fällt auch eine vom LF bestätigte rückwirkende E/G) |
| [2001] | STS+7++xxx+ZW5 (Transaktionsgrundergänzung Tranche) vorhanden | Segmentgruppe ist mindestens zweimal je SG4 IDE+24 (Vorgang) anzugeben |
| [2006] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [199] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2007] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [199] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2008] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingung [89] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2009] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [89] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |
| [2018] | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen | Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 (Daten der Marktlokation) anzugeben, bei der die Bedingungen [266] an der Segmentgruppe erfüllt ist. Dabei ist die selbe Zeitraum-ID im nachfolgenden SEQ DE1050 anzugeben |

## 202610/Stammdaten/UTILTS (8)

| Nr. | bisher | neu |
|---|---|---|
| [6] | Wenn das SG8 RFF+Z23 (Referenz auf Rechenschritt) in derselben SG8 SEQ+Z37 und der selben Zeitraum-ID nicht vorhanden | Wenn das SG8 RFF+Z23 (Referenz auf Rechenschritt) in derselben SG8 SEQ+Z37 nicht vorhanden |
| [30] | Der Wert von CCYY | Der Wert von CCYY in diesem DE muss genau um eins höher sein, als der Wert CCYY des SG5 DTM+Z34 (Gültigkeitsbeginn) DE2380 |
| [37] | " für SG5 DTM Gültigkeitsende der ausgerollten Definition und wurde entfernt. Zusätzlich wurde die Präzisierung eingeführt, dass alle Codes in diesem DTM-Segment innerhalb eines Vorgangs (IDE+24) den gleichen Code im DE2379 besitzen müssen. | Wenn ein Gültigkeitsende bereits angegeben werden kann. |
| [47] | war der Name des DTM+Z44 Segments als Zählzeitänderungszeitpunkt angegeben, korrekterweise lautet der Name Schaltzeitänderungszeitpunkt. Dieser Fehler wurde behoben. | Wenn in SG8 SEQ+Z73 DTM+Z44 (Schaltzeitänderungszeitpunkt) im DE2379 der Code 401 vorhanden |
| [55] | Es ist der Wert | Es ist der Wert einzutragen, der sich aus der Wiederholungshäufigkeit des SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) ergibt. Bedeutet: Das erste SG6 RFF+Z49/ Z53 hat somit die „1“, das zweite die „2“, das dritte die „3“ usw. |
| [58] | Wenn im selben SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum- | Wenn im selben SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) im DE1156 (Zeitraum-ID) eine Zeitraum ID genannt ist, die kleiner ist als in einem anderen SG6 RFF+Z49/ Z53 (Verwendungszeitraum der Daten: Gültige Daten/ Keine Daten) DE1156 (Zeitraum-ID) |
| [61] | Wenn in einem STS+E01 im DE9013 (Status der Antwort) ein Antwortcode aus dem Cluster Ablehnung | Wenn in einem STS+E01 im DE9013 (Status der Antwort) ein Antwortcode aus dem Cluster Ablehnung vorhanden ist |
| [2005] | Segment ist genau einmal für jede Zeitraum-ID aus dem DE9012 der SG5 STS+E01 ("Status der Antwort") anzugeben, wenn im selben SG5 STS+E01 im DE9013 der Code A99 ("Sontiges") enthalten ist | Segment ist genau einmal für jede Zeitraum-ID aus dem DE9012 der SG5 STS+E01 ("Status der Antwort") anzugeben, wenn im selben SG5 STS+E01 im DE9013 der Code A99 ("Sonstiges") enthalten ist |
