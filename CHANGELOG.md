# Änderungshistorie (jüngste zuerst)

Diese Historie wird bei jeder Änderung am Projekt mitgepflegt. Der jeweils aktuelle
Umsetzungsstand steht in der [README](README.md), die ausführliche Arbeitschronik in
`docs/Pruefid-Abgleich_20260728.md`.

- **29.12.2026** – **Prozesskette: Werte nach Typ 2 und ESA.** Neue Kette nach WiM Strom Teil 2, Kap. 3.2 und 4.1 bis 4.4. Ein Energieserviceanbieter
  fragt Werte beim MSB an (35003), erhält ein Angebot (15003) oder eine Absage (21033), bestellt als Abo oder einmalig (17007) und kann vor
  dem Beginn stornieren (39002). Es folgen die Werte (13027) und auf Wunsch die Beendigung durch den ESA (17008) oder den MSB (21042). Bei
  Messprodukten direkt aus dem Smart-Meter-Gateway nennt die Anfrage Zieladresse und Zertifikate, eine 13027 entfällt. Dazu Werte nach Typ 2 an
  NB und LF. Antwortcodes nach E_0252, E_0254, E_0256 und E_0257.
- **29.12.2026** – **Abrechnung Messstellenbetrieb: auch an den ESA** (WiM Strom Teil 2, Kap. 4.5). Einrichtung, Betrieb oder einmalige
  Übermittlung mit der Artikel-ID des Messprodukts (31009, Rechnungstyp KON, Bezug auf die Bestellung), mit Ablehnung, Widerspruch (29001),
  Storno und neuer Rechnung nach E_0264 bis E_0267.
- **29.12.2026** – **Angebot 15003: Zeitspannen in Wochen und Tagen.** Die Maske kannte für die Bindungsfrist und die Einrichtungsdauer nur
  Monate und schrieb sie mit führender Null. Jetzt gehen „1 Monat“, „2 Wochen“ oder „10 Tage“, in der Nachricht wie im Beispiel der MIG
  (DTM+273:1:802).
- **29.12.2026** – **Prozesskette: Werte übermitteln, anfordern und reklamieren.** Drei neue Ketten nach WiM Strom Teil 2, Kap. 2.4 bis 2.9:
  - **Werte übermitteln:** Turnusablesung, Lastgang des Vortags, Monatswerte, Lieferbeginn und Lieferende (13016 bis 13019, 13025), mit den
    Fristen der Tabelle in Kap. 2.5.5. Betreibt ein anderer MSB eine zweite Messlokation, schickt er seine Werte zuerst dem MSB der
    Marktlokation. Dazu Ersatzwerte, vorläufige Werte im Lastgang und Zählerstände, die LF oder NB ablesen, auch mit Stornierung (13006).
  - **Werte anfordern:** Zwischenablesung und Abgrenzung durch NB, LF oder den MSB der Marktlokation (17004), Ablehnung (19007). Bei einer
    Abgrenzung zeigen die Kennzeichen Z38 und Z39 die geteilte Menge.
  - **Werte reklamieren:** zu hohe, zu niedrige oder fehlende Werte (17113), Ablehnung (19114). Zählerstände und Energiemengen werden
    storniert und neu gesendet, Lastgänge überschrieben, jeweils mit Korrekturgrund.
- **29.12.2026** – **Geschäftsdatenanfrage: 13019 vollständig.** In der Antwort des MSB fehlte die Angabe, ob zu Beginn und Ende der
  Energiemenge ein Zählerstand vorliegt (STS+10, laut MSCONS AHB Pflicht).
- **29.12.2026** – **Storno 13006 mit passender Anwendungsreferenz.** Eine Prozesskette konnte die Anwendungsreferenz im UNB (DE 0026) nicht
  vorgeben, es blieb immer „EM“. Der Storno eines Zählerstands nennt jetzt „VL“ wie die stornierte Nachricht.

- **29.12.2026** – **Prozesskette: Störungsbehebung.** Neue Kette nach WiM Strom Teil 2, Kap. 1: LF, NB oder der MSB der Marktlokation melden
  dem MSB der Messlokation eine Störung (23001), er bestätigt sie oder lehnt ab (23004, 23003). Bei einer Störung gehen Information und
  Ergebnis über den MSB der Marktlokation (23005, 23009) an NB, LF und ÜNB (23011, 23012), der Melder erhält das Ergebnis (23008). Die
  Fristen richten sich nach Messtechnik und Spannungsebene. Meldet ein Kunde oder stellt der MSB die Störung selbst fest, entfallen die
  Nachrichten mit dem Melder.
- **29.12.2026** – **Prozesskette: Berechnungsformel.** Neue Kette nach WiM Strom Teil 2, Kap. 2.3: Der NB schickt die Formel an MSB und LF
  (25001), mit zwei Messlokationen und auf Wunsch mit Verlustfaktor, ohne Rechenoperation oder mit dem Hinweis auf eine bilaterale Anfrage. Der MSB
  antwortet nach E_0218 (25010) oder lässt die Frist verstreichen. Nach einer Ablehnung schickt der NB die Formel neu.
- **29.12.2026** – **Ergebnisbericht 23008 ohne falsche Meldung.** Die Maske verlangte in der 23008 zum Beginn (DTM+163) immer auch
  ein Ende (DTM+164). Diese Regel gilt nur für Messperioden, ein störungsfreies Gerät hat laut AHB nur einen Beginn.

- **29.12.2026** – **Prozesskette: Rechnungsabwicklung des Messstellenbetriebs über den LF.** Neue Kette nach WiM Strom Teil 1,
  Kap. 3.6.3.4 bis 3.6.3.7: Der MSB bietet dem LF an, das Entgelt für mME oder iMS zu zahlen, auf Basis des Preisblatts oder
  individuell (15002), oder der LF fragt an (35002, Ablehnung 21033 nach E_0207). Der LF nimmt an (17005) oder lehnt ab (21032 nach
  E_0205 und E_0208). Später beenden MSB oder LF die Abwicklung (17006, 19009, 19010 nach E_0206 und E_0209).

- **29.12.2026** – **Prozesskette: Abrechnung des Messstellenbetriebs.** Neue Kette nach WiM Strom Teil 1, Kap. 3.6, 3.7, 5 und 6: Preisblatt
  des MSB an LF oder NB (27002), Rechnung an LF oder NB (31009) und zwischen MSBA und MSBN für überlassene Geräte (31003). Der Empfänger
  zahlt oder lehnt ab (33001, 33003, 33004 nach E_0210, E_0566 und E_0259), der MSB widerspricht dem NB (29001 nach E_0567) oder
  storniert (31004) und stellt eine neue Rechnung.
- **29.12.2026** – **Preisblatt 27002 ohne „ANN“.** Die Maßeinheit Jahr am Preis (PRI, DE 6411) gilt laut AHB nur für Preisblätter vor dem
  01.01.2024. Die Maske setzte sie immer, jetzt nur noch auf Wunsch.

- **29.12.2026** – **Prozesskette: Messlokationsänderung und Ersteinbau von mME und iMS.** Zwei neue Ketten nach WiM Strom Teil 1.
  „Messlokationsänderung Strom“ (Kap. 3.3): NB oder LF beauftragen die Änderung (17011), der MSB bestätigt sie, bei Bedarf zum
  nächstmöglichen Termin, oder lehnt ab (19005, 19006 nach E_0249 und E_0250) und meldet ein Scheitern (21027, 21025 nach E_0286).
  Bestellbar sind die Produkte der Codeliste der Konfigurationen, Kap. 7, auch an Steuerbarer Ressource und Netzlokation.
  „Ersteinbau mME und iMS Strom“ (Kap. 3.4 und 3.5): Vorabinformationen des gMSB (21029), Bestandsschutz oder eigener Einbau des wMSB
  (21030, 21031 nach E_0233), Scheitern, neuer Zeitpunkt, Übernahme oder Absage (21027, 21025).
- **29.12.2026** – **Kein Ansprechpartner ohne Beteiligten.** In der 17011 (202604 auch 17003) stand der Ansprechpartner des
  Kunden (CTA, COM) auch dann, wenn der Kunde selbst (NAD+Z09) fehlte, und gehörte damit zum falschen Beteiligten. Er entfällt jetzt.

- **29.12.2026** – **Prozesskette: Der LF erfährt den neuen Messstellenbetreiber.** In der Kette „Messstellenbetreiberwechsel Strom“
  schickt der NB dem LF nach der Zuordnung die geänderten Stammdaten der Marktlokation (55616) und der Messlokation (55620), gültig ab
  dem Tag der Zuordnung (WiM Strom Teil 1, Kap. 2.3, Nr. 9; GPKE Teil 4, Kap. 1.4.2). Der LF meldet zurück (55622, 55626), auch mit dem
  bisherigen MSB als erwartetem Inhalt; dann folgt der Bearbeitungsstand des NB (21047). Das gilt auch für neue Messlokationen, bei
  denen es keine Vorankündigung (21007) gibt.

- **29.12.2026** – **Prozesskette: Wechsel und Ende des Messstellenbetriebs Strom (WiM Teil 1).**
  - **Messstellenbetreiberwechsel (Kap. 2.2 bis 2.4, 3.1 und 3.2):** Kündigung (55039 bis 55041), Abmeldung durch den MSBA (55051 bis
    55053), Anmeldung (55042 bis 55044) mit allen Stammdaten der Messlokation, Information an MSBA und LF (21007), Gerätewechsel (17009,
    19015, 19016, 21010, 13017, 21036), Geräteübernahme (35001, 15001, 17001, 19001, 19002) und Ergebnis des Gesamtvorgangs (21009 bis
    21013). Ausgangslagen: Wechsel, Ein- oder Auszug, neue Messlokation, Übernahme durch den gMSB für den iMS-Einbau.
  - **Ende des Messstellenbetriebs (Kap. 2.4 und 2.5):** Abmeldung, Verpflichtungsanfrage an den gMSB (55168 bis 55170),
    Weiterverpflichtung mit Verlängerung (17002, 19003, 19004), Übernahme durch den gMSB (21010, 21018), Stilllegung und Aufhebung einer
    künftigen Zuordnung.
  - **Antwortcodes:** Die Entscheidungsbäume dieser Prozesse bestehen nur aus Codelisten (S_0054 bis S_0068, S_0090). Jede Antwort steht
    deshalb mit ihrem Code zur Wahl.
  - **Grenzen:** eine Marktlokation mit einer Messlokation, Verbrauch. Die Wiederinbetriebnahme ist nicht enthalten.
  - **Offene Punkte in den Dokumenten:** Verlangt der gMSB die Weiterverpflichtung, lehnt er die Anfrage ab (55170), S_0064 nennt dafür
    aber keinen passenden Code. Worauf sich die 21011 an MSBA und LF bezieht, lässt das AHB offen; die Kette nennt die 21007, die beide kennen.
  - **Generator UTILMD 55052:** Die Bestätigung der Abmeldung trug immer die Ergänzung ZZB („Stilllegung incl. Stilllegung MaLo“) und
    ließ damit das Ende weg. ZZB und ZZC stehen jetzt nur noch bei einer Stilllegung (Maske) oder auf Wunsch (Vollformular) in der
    Nachricht. Die Maske 55053 schlägt für die Ablehnung Z09 vor statt E17, das nur für aufgehobene Zuordnungen gilt.
  - **Seite:** Die Auswahl der Anwendungsfälle ist nach GPKE und WiM Strom geordnet.

- **29.12.2026** – **Prozesskette: Erzeugende Marktlokationen Strom.**
  - **Lieferantenwechsel (GPKE Teil 2, Kap. 1.2, 2.5.1 und 2.1):** Anmeldung (55077, 55078, 55080) in den Geschäftsvorfällen 1 (ganze
    Marktlokation), 2 (bestehende Tranche) und 3 (neue Tranche), mit Wechsel aus der Einspeise- oder Ausfallvergütung und den Fristen je
    Veräußerungsform. Stammdaten mit Technischer Ressource (55617) und Tranche (55619).
  - **Neuanlage (Kap. 2.2):** Anmeldung (55601, 55603, 55605) für die ganze Marktlokation oder eine Tranche, mit der täglichen Suche.
  - **100-%-LF-Zuordnung (Kap. 2.4):** alle vier Fälle (55607, 55608, 55609, 55037), auch nur für den Rest und rückwirkend.
  - **Grenzen:** Vor dem Wechsel gibt es einen LFA; Tranchen werden prozentual gebildet. Steuerbare Ressource und
    Netzlokation sind nicht enthalten.
  - **Offener Widerspruch in den Dokumenten:** Bleibt die Marktprämie, erlaubt die GPKE einen untermonatlichen Beginn mit kurzer Frist.
    E_0622 verlangt auch dann den Monatsersten und einen Monat Vorlauf (A27, A28). Die Kette folgt dem Entscheidungsbaum.
  - **Generator UTILMD 55080:** STS+Z35 stand auch ohne Antwort des LFA in der Nachricht, nur mit der vorausgewählten Lokationsart.

- **29.12.2026** – **Prozesskette: Stammdatenänderung, Bilanzkreistreue und Geschäftsdatenanfrage Strom.**
  - **Stammdatenänderung (GPKE Teil 4, Kap. 1.4 und 1.5):** NB, LF oder MSB ändert ein Stammdatum, die Berechtigten prüfen und melden
    zurück (21047 bei Abweichung). Zur Wahl stehen Messstellenbetreiber, Anschrift, Prognose, Kundenname, Zählerwechsel und
    OBIS-Daten, von selbst oder auf Bestellung eines Berechtigten, auch rückwirkend.
  - **Stammdaten zur Bilanzkreistreue (Kap. 2):** NB an ÜNB (55670, 55671) bei neuem Bilanzkreis, neuer Marktlokation, Wechsel zwischen
    Profil und Viertelstundenwerten und Stilllegung.
  - **Geschäftsdatenanfrage (Kap. 3):** Stammdaten beim NB (LF, MSB, MSB Gas zum Smartmeter-Gateway) und fünf Arten von Werten beim MSB.
  - **Nicht enthalten:** Übermittlung von Informationen (Kap. 4, je eine Nachricht ohne Antwort); Tranche, Netzlokation, Technische und
    Steuerbare Ressource, Lokationsbündel. Der ÜNB verantwortet laut Anwendungsübersicht kein Stammdatum dieser Kapitel.
  - **Offener Widerspruch in den Dokumenten:** Die Ablehnung an einen MSB der Sparte Strom (19101) nennt laut EBD und
    Anwendungsübersicht E_0443, das ORDRSP AHB erlaubt es nur bei einem MSB der Sparte Gas. Die Kette erzeugt sie deshalb nicht.
  - **Validator, EG-A17:** Fehlte ein Muss-Segment nur in einer von mehreren Wiederholungen einer Segmentgruppe (etwa RFF+Z46 nach dem
    ersten von zwei NAD+DP), blieb das unbemerkt. „Segmentgruppe ohne übergeordnete Gruppe“ hat jetzt die eigene Kennung EG-A16.
  - **Generator UTILMD 55066, 55196 und 55224 (Antwort auf eine Liste):** Der Antwortcode stand immer bei der Liste (IDE+Z01), auch wenn
    er eine einzelne Marktlokation betrifft. Jetzt steht er beim Vorgang (IDE+24). Codes „der gesamten Liste“ stehen bei der Liste, die
    Nachricht nennt dann keinen Vorgang ([238]).
  - **Generator UTILMD 55194:** Der Empfänger ist ein MSB der Sparte Gas und stand mit der Codevergabestelle für Strom in der Nachricht.

- **29.12.2026** – **Prozesskette: Konfigurationen und Steuerung Strom.**
  - **Konfiguration bestellen (GPKE Teil 3, Kap. 1.3.2, 1.3.3, 1.3.5.4 und 1.3.6):** Bilanzierungsverfahren (17120) und Zählzeit des
    NB (17123) über den NB, Bestellung des NB beim MSB (17121), Zählzeit des LF direkt beim MSB, einrichten oder abbestellen. Mit
    weiterem MSB (17118, 19127), Antworten (21043) und Beendigung durch den MSB oder den weiteren MSB (21044, 17129).
  - **Steuerung bestellen und beenden (Kap. 1.3.3 bis 1.3.6):** Schaltzeit, Leistungskurve oder Ad-hoc-Steuerkanal für LF oder NB,
    kostenfrei (17130) oder mit Anfrage und Angebot (35004, 15004, 17131), Reklamation (17128, 19130) und Beendigung (17129, 19131).
  - **Nicht enthalten:** Werte nach Typ 2, Austausch der Definitionen (UTILTS), Preisblatt A mit Abrechnung und der Steuerbefehl
    selbst (Kap. 1.2, 2 und 3). Die Reklamation beim weiteren MSB (Kap. 1.3.4.4) entfällt, weil 17128 nur Produkte einer Lokation führt.
  - **Generator ORDERS 17118:** Das freigestellte IMD+Z60 (Zählzeit des LF abbestellen) stand immer in der Nachricht, die Produkte
    ließen sich deshalb nicht bestellen. Jetzt hat es einen Haken; ohne ihn stehen die Produkte zur Wahl. Denselben Haken haben alle
    Segmente, die nur aus festen Codes bestehen und „Soll“ sind.
  - **Generator ORDERS 17118, 17121 und 17123:** CCI+Z41 (keine Zählzeit) verlangte trotzdem den Code einer Zählzeitdefinition.
  - **Validator:** Eine Untergruppe ohne ihre übergeordnete Gruppe (SG30 ohne LIN der SG29) und fehlende Produkte der 17118 blieben
    unbemerkt.
  - **Sperren und Entsperren, 19117 zum Entsperrauftrag:** Die Nachricht nannte bei jeder Ablehnung A01 statt des Codes aus den
    Prüfschritten.
  - **Abrechnungsdaten, 21047 mit A06:** Der NB ändert nichts, schickt aber seine Daten erneut. Die Nachricht nannte den Status Z48
    mit falschem Code; nun steht Z47 mit A06 darin und die Abrechnungsdaten folgen. Die Wege „NB bleibt bei seinen Daten“ und „NB
    schickt seine Daten erneut“ stehen jetzt zur Wahl.
  - **Tests:** Jeder Verlauf aller Ketten vergleicht den Antwortcode der Nachricht mit dem Ergebnis der Prüfschritte.

- **29.12.2026** – **Prozesskette: Sperren und Entsperren Strom.**
  - **Neuer Anwendungsfall (GPKE Teil 2, Kap. 3.5):** Sperrauftrag des LF (17115) mit Antwort nach E_0470 (19116, 19117), Anfrage beim
    MSB (17116, Antwort 19118 oder 19119 nach E_0488), Ergebnis an LF, MSB und ÜNB (21039), Entsperrauftrag (17117) mit Information
    an den MSB (21040), Stornierung (39000, 19128, 19129, 39001) und Entsperren bei Lieferbeginn.
  - **Sechs fertige Ausgangslagen:** Sperrauftrag, Termin mit Gerichtsvollzieher, Sperren und wieder entsperren, Sperrauftrag
    stornieren, Entsperrauftrag, Lieferbeginn an einer gesperrten Marktlokation.
  - **Nicht enthalten:** die Abrechnung der Sperrkosten und die Übermittlung der Zählerstände, beide stehen als Verweis in der Zeitleiste.
  - **Validator und Formular (IFTSTA 21025, 21027, 21033, 21039, 21047):** Einen Freitext verlangt das AHB hier je Antwortcode und
    Entscheidungsbaum. Geprüft wurde nur der Code: 21039 mit A01 nach E_0472 brauchte fälschlich den Freitext, den das AHB für A01
    nach E_0501 vorsieht. Jetzt zählt beides zusammen.

- **29.12.2026** – **Prozesskette: Lieferschein und Netznutzungsabrechnung Strom.**
  - **Neuer Anwendungsfall (GPKE Teil 2, Kap. 3.2 und 3.3):** Messwerte vor dem Lieferbeginn (13015), Lieferschein (13019, 13016) mit
    Rückmeldung nach E_0456 (21035), Widerspruch (29002) oder Storno (13006), Rechnung (31001, 31002), Zahlungsavis und Ablehnung
    (33001, 33003, 33004), Widerspruch des NB (29001), Storno der Rechnung (31004) mit Antwort nach E_0459 und neue Rechnung.
  - **Drei Rechnungen:** Jahresrechnung mit Grund- und Arbeitspreis, Monatsrechnung mit Leistungspreis nach einem Lieferbeginn im
    laufenden Jahr, Abschlagsrechnung. Mengen und Preise sind änderbar, Beträge und Umsatzsteuer werden gerechnet.
  - **Fehler des NB:** Eine falsche Menge im Lieferschein oder ein falscher Preis in der Rechnung lässt sich einbauen. Der LF kann ihn
    bemerken oder übersehen, der NB korrigiert mit Storno und neuer Rechnung.
  - **Prüfweg der Rechnung:** Der Weg durch E_0406 und E_0407 steht mit allen Prüfschritten je Position bei der Antwort.
  - **Nicht enthalten:** Konzessionsabgabe, Umlagen, bezahlte Abschläge in der Jahresrechnung, Sonderrechnung, 13. Rechnung.
  - **Seite:** Prüf-IDs einer möglichen Wiederholung stehen im Diagramm erst, wenn es sie gibt.

- **29.12.2026** – **Prozesskette: Abrechnungsdaten Strom.**
  - **Neuer Anwendungsfall (GPKE Teil 2, Kap. 3.1):** geänderte Abrechnungsdaten für Netznutzung (55218, 55220) und
    Bilanzkreisabrechnung (55126, 55156, an den ÜNB 55613, 55614), mit Rückmeldung je Verwendungszeitraum und Bearbeitungsstand (21047).
  - **Neun Auslöser:** Der LF bestellt per ORDERS (17133, Antwort 19133 nach E_0595), LF oder ÜNB melden einen Datenschiefstand
    (Kategorie Z88), oder der NB ändert von sich aus. Bestellungen ohne die nötige Vorlauffrist lehnt der NB ab.
  - **Nachrichten:** bisherige Daten bis zum Änderungsdatum und neue danach, je Zeitraum mit eigenen Gruppen.
  - **Nicht enthalten:** Konzessionsabgabe, spezifische Arbeit und erzeugende Marktlokationen.
  - **Generator-Engine:** Nach einem Wechsel des Nachrichtentyps auf derselben Seite galten noch Feldformate und Segmentgruppen des
    vorigen. Gruppen mit Bezug und folgenden Terminen (Turnus der Netznutzungsabrechnung) lassen sich je Zeitraum wiederholen.

- **29.12.2026** – **Prozesskette: Lieferende von NB an LF Strom.**
  - **Neuer Anwendungsfall (GPKE Teil 2, Kap. 2.5.2):** Der NB beendet die Zuordnung des LF: 55007, Antwort 55008 oder 55009 nach
    E_0609, ohne Antwort eine zweite 55007 mit der Kategorie Z90.
  - **Stilllegung (Z33):** Danach enden die Zuordnungen des MSB (55611 für Marktlokation und Messlokation), künftige Zuordnungen von
    LFZ (55038) und MSBZ (55611 mit ZH1) hebt der NB auf. Auch ohne LF, wenn dessen Zuordnung schon endet.
  - **Fehlende Zuordnungsermächtigung (ZQ7, ZT0):** mit der eigenen Frist bei einer Deaktivierung durch den BKV. Danach folgt die
    Ersatz-/Grundversorgung (Grund ZC7), befristet bei einem späteren LFZ und gar nicht, wenn er nahtlos anschließt.
  - **Vier fertige Ausgangslagen:** Stilllegung, Stilllegung mit künftigem LF und MSB, Zuordnungsermächtigung deaktiviert,
    Zeitreihentyp geändert.
  - **Seite:** MSB und MSBZ als Brillen, Auswahlliste für den Grund, abgeschaltete Felder sind blasser. Die Ordner im ZIP heißen wie
    die angezeigten Rollen. Bei Lieferantenwechsel und Einzug steht, dass der LFN eine fehlende ID der Marktlokation vorher per
    API-Webdienst beim NB abfragt (Kap. 1.1).

- **28.12.2026** – **Prozesskette: Neuanlage Strom.**
  - **Neuer Anwendungsfall (GPKE Teil 2, Kap. 2.2):** Der Lieferant meldet eine neue verbrauchende Marktlokation an (55600), ohne ihre
    ID zu kennen. Der NB sucht sie mit Zählernummer, Kunde und Anschrift und antwortet nach E_0608 mit 55602 oder 55604.
  - **Täglicher Prüflauf:** Findet der NB die Marktlokation nicht gleich, sucht er bis zu 60 Werktage weiter. Eine Ablehnung wegen
    Nichtidentifikation gibt es erst danach (A07).
  - **Beginn:** Der LF nennt den voraussichtlichen Beginn, zugeordnet wird er zum Tag der Inbetriebnahme, auch rückwirkend.
  - **Ersatz-/Grundversorgung:** Bleibt die neue Marktlokation ohne Lieferanten, ordnet der NB sie dem E/G zu (Grund Z37). Liegt der
    Beginn nicht in der Zukunft, gelten die Fristen II aus Kap. 2.3.2.
  - **Vier fertige Ausgangslagen:** sofort gefunden, erst später angelegt, nicht gefunden, kein Lieferant meldet an.
  - **Seite:** Hat die gewählte Brille in einer Ausgangslage keine Rolle, wechselt sie zu der Rolle, die beginnt.

- **28.12.2026** – **Prozesskette: Ein- und Auszug Strom.**
  - **Neuer Anwendungsfall:** Der LFA meldet den Auszug ab, der LFN den Einzug an, beides mit dem Transaktionsgrund E01. Weiß der LFA
    nichts vom Auszug, fragt ihn der NB beim Einzug an.
  - **Ersatz-/Grundversorgung (GPKE Teil 2, Kap. 2.3.2):** Steht die Marktlokation leer, ordnet der NB sie dem E/G zu: 55013, Antwort
    55014 oder 55015 nach E_0615, ohne Antwort eine zweite 55013 mit der Kategorie Z89. Ist der Einzug schon bekannt, ist die
    Zuordnung befristet. Sonst fragt der NB beim Einzug den E/G statt des LFA an.
  - **Vier fertige Ausgangslagen:** Leerstand bis zum Einzug, Einzug direkt nach dem Auszug, Einzug erst nach dem Auszug gemeldet, nur
    Auszug.
  - **Entscheidungsplan:** auch für den neuen Anwendungsfall, im eigenen Fenster je Ausgangslage. Lange Beschriftungen neben einem
    Kasten verdecken keine anderen mehr.

- **28.12.2026** – **Prozessablauf-Entscheidungsplan aus den Daten der Prozesskette (`entscheidungsplan.html`).**
  - **Ganze Kette:** alle Wege des Lieferantenwechsels als Plan, mit Rolle, Bedingung, Prüf-IDs und Antwortcodes. Er entsteht aus den
    Ablaufdaten und gilt für die gewählte Ausgangslage. Der aktuelle Schritt ist markiert, der gegangene Weg grün, nicht mehr
    Erreichbares blass.
  - **Entscheidungsbäume:** jeder Baum beider Formatstände als Plan. Ein Klick auf eine Entscheidung der Kette öffnet ihren Baum mit den
    beantworteten Prüfschritten. Rücksprünge stehen als Verweis („zurück zu 100“).
  - **Ausklappbar oder eigenes Fenster:** auf der Seite der Prozesskette eingeklappt. Im eigenen Fenster folgt der Plan der Simulation.
  - **Speichern** als PNG oder SVG.

- **28.12.2026** – **Prozesskette: LFZ, abweichende Stammdaten und Speichern als ZIP.**
  - **LFZ:** Die Ausgangslage kennt jetzt einen Lieferanten, der erst für später zugeordnet ist. Der NB hebt dessen Zuordnung mit
    55038 auf (Aktion 13), und die Brille LFZ hat ein eigenes Postfach.
  - **Abweichende Stammdaten:** Erwartet der LFN eine andere Anschrift, schickt er die 55622 mit A02 und seinen erwarteten Daten.
    Der NB antwortet mit dem Bearbeitungsstand 21047 (IFTSTA, E_0626): Änderung ja oder nein. Die erneute Stammdatenänderung
    danach ist nicht simuliert.
  - **Rückmeldungen:** nennen jeden Verwendungszeitraum der beantworteten Nachricht, auch wenn sie erst am Tag des Lieferbeginns
    gesendet werden.
  - **ZIP:** Postfach oder ganze Kette als ZIP, je Nachricht die Übertragungsdatei in einem nummerierten Ordner, dazu eine
    Übersicht als CSV.

- **28.12.2026** – **Prozesskette: Ablehnungen, ausbleibende Antwort und früheres Zuordnungsende.**
  - **Prüfschritte selbst beantworten:** Bei Kündigung, Abmeldung, Anmeldung und Anfrage führt die Seite durch den
    Entscheidungsbaum (E_0614, E_0607, E_0622, E_0623, E_0624). Der Antwortcode ergibt sich daraus. Was der Ablauf vorgibt, steht
    fest, etwa die Vorlauffrist. Ohne eigene Antworten gelten die üblichen.
  - **Neue Nachrichten:** 55018, 55006, 55012 und 55003 mit den Angaben, die das AHB zum jeweiligen Code verlangt: nächster
    Kündigungstermin und Frist, Vertragsende, Begründung, nicht umsetzbares Produkt, Code des LFA.
  - **Anfrage an den LFA:** Er kann bestätigen, zu einem früheren Termin bestätigen, widersprechen oder schweigen. Ohne Antwort bis
    09:00 Uhr gilt die Beendigung als bestätigt.
  - **Zu späte Anmeldung:** ist jetzt eingebbar. Der NB lehnt sie mit A07 ab.
  - **Nach abgelehnter Kündigung** entscheidet der LFN, ob er trotzdem anmeldet.
  - **Vollformular 55035, 55060, 55616 und 55622 (202610):** CCI+Z69 „Art und Nutzung der technischen Einrichtung“ entsteht nur, wenn eine technische
    Einrichtung vorhanden ist [82].
  - **Vollformular 55003:** Der Antwortcode des LFA (STS+Z35) war immer vorausgewählt. Laut [356] gehört er nur zum Code A50.

- **28.12.2026** – **Neue Seite „Prozesskette simulieren“ (`prozesskette.html`): Lieferantenwechsel Strom, verbrauchende Marktlokation.**
  - **Brillen:** LFN, NB und LFA haben je ein Postfach mit den eigenen Nachrichten. Der Absender sieht, welche Antwort er bis wann
    erwarten kann, der Empfänger den lesbaren Inhalt und die Prüfschritte des Entscheidungsbaums. „Alle“ zeigt die Zeitleiste mit
    Kündigung, Lieferende und den 21 Aktionen des Sequenzdiagramms Lieferbeginn.
  - **Prozessdiagramm:** Kündigung, Lieferende und Lieferbeginn als Sequenzdiagramm in der Form der GPKE, mit Rollen, Aktionsnummern
    und den Rahmen opt, alt und par. Der aktuelle Schritt ist markiert, Erledigtes grün, Entfallendes blass. Ein Klick auf eine
    erzeugte Prüf-ID öffnet die Nachricht.
  - **Zwei Wege:** Der LFA meldet nach der Kündigung selbst ab (12 Nachrichten), oder der NB fragt ihn an, und er bestätigt
    (14 Nachrichten). Aktion 9 umfasst 55616, 55175 und 55620 mit den Rückmeldungen 55622, 55180 und 55626.
  - **Fristen:** Werktage und Feiertage nach GPKE Teil 1, Kap. 7. Eine zu späte Anmeldung weist die Seite mit dem letzten
    möglichen Tag ab.
  - Ablehnungen, ausbleibende Antworten und der LFZ sind noch nicht umgesetzt. CONTRL und APERAK sind ausgeblendet.
  - **Vollformular, befristete Anmeldung:** In 55001, 55002, 55013 bis 55015, 55607 und 55608 war der Transaktionsgrund für das
    Lieferende bei befristeter Anmeldung vorausgewählt („STS+7++E03+ZW4+E01“). Er bleibt jetzt ohne Auswahl weg.
  - **Vollformular, Lokationsbündel:** RFF+Z31 und RFF+Z33 verlangten eine laufende Nummer (DE1156), die laut [32] und [242] nur
    bei mehreren Lokationsbündeln anzugeben ist. Ohne Eingabe entfällt sie.

- **27.12.2026** – **Version 0.12.0-beta. Befunde des siebten Sicherheitsaudits behoben (ESEC-01 bis ESEC-08, `docs/SICHERHEIT.md`).**
  - **Formatwache:** Findet der Leser in einem PDF nichts, bleiben die Daten auf dem bisherigen Stand, und ein Issue nennt das
    Dokument. Bisher wäre ein Pull Request entstanden, der die zugehörigen Daten löscht. Der Lauf bricht auch ab, wenn einem Format
    alle oder mehr als ein Zehntel der Prüf-IDs fehlen. BDEW_Reader 0.26.0, mit Zeit- und Speichergrenze je Dokument.
  - **Antwort-Links:** Antworten mit vielen Positionen öffnen sich zügig (IFTSTA mit 200 Positionen in 2 statt 90 Sekunden).
    Übernommen werden höchstens 500 Positionen, ein Hinweis nennt die Zahl im Link.
  - **Validator:** Ein Segment mit sehr vielen Trennzeichen hält die Seite nicht mehr an.
  - **Bedingungstexte UTILMD Strom 202604:** [20], [244], [405], [407], [414] und [416] waren mit Text aus der Änderungshistorie
    vermischt. Sie entsprechen jetzt dem PDF.
  - **README:** Die Daten dieses Projekts stammen ausschließlich aus den frei verfügbaren PDF.

- **27.12.2026** – **„Antwort erzeugen“ und Folgenachrichten nach den Prozessbeschreibungen abgeglichen (GPKE Teil 2 bis 4, GeLi Gas).**
  Ob eine Nachricht eine Antwort ist, sagt die Prozessbeschreibung; die Spalte „Reaktion auf Prüfidentifikator“ der
  Anwendungsübersicht ist oft leer.
  - **Existierende Zuordnung:** 55036 und 44036 sind keine Antwort auf die Anmeldung (55001, 55077, 44001), sondern
    Folgenachricht. Beantwortet wird sie mit Bestätigung oder Ablehnung.
  - **Fehlende Antwort:** 55007, 55013 und 55607 folgen in Schritt 3 nur, wenn die Antwort ausbleibt. Nach 55008/55009, 55014/55015
    und 55608/55609 entfallen sie als Antwort und als Folgenachricht.
  - **Bestellung einer Konfiguration:** Auf 17118, 17121, 17123 und 17130 folgen zwei Antworten: die Mitteilung zum weiteren
    Vorgehen (19127, 19120, 19124, 19132) und die „Antwort auf Bestellung“ (21043). 17120 erhält die zweite nur weitergeleitet.
  - **Störungsmeldung:** 23003, 23004 und 23008 sind Folgenachrichten zu 23001.
  - **Richtung:** Steht eine Prüf-ID in mehreren Schritten, zählt die Antwort an den Absender der Quelle. Betroffen waren 21043
    (Schritt 9 an den NB statt Schritt 8 zwischen den MSB), 19101 nach 17132 und 19127/19131 bei der Beendigung.

- **27.12.2026** – **Validator, Antworten und Servicenachrichten nach dem dritten Fachaudit berichtigt (F3-22, F3-27, F3-28, F3-30, F3-35 bis F3-38).**
  - **CONTRL:** Der Fehlercode steht jetzt auf der Ebene des Fehlers: im UCM nur bei Fehlern in UNH oder UNT, sonst im UCS
    (Segment) oder UCD (Datenelement). Das Formular bietet je Ebene nur die Codes an, die der AHB dort zulässt. Der Validator
    meldet Codes auf der falschen Ebene (neue Kennung EG-A15).
  - **APERAK:** In der Sparte Gas gibt es keine Anerkennungsmeldung mehr. Zu einer empfangenen Gas-APERAK bietet der
    Validator die CONTRL an, zu APERAK und CONTRL keine APERAK.
  - **Antwort erzeugen:** Neu sind rund 125 Antworten je Formatstand aus den Prozessabläufen der Anwendungsübersicht, etwa
    55010 → 55011/55012, 44001 → 44002/44003/44036, 35001 → 15001, 23001 → 23003/23004 und 17102 → 13016 bis 13019. Voraussetzung
    ist der Verweis auf die Quelle laut AHB; Abläufe der anderen Sparte entfallen.
  - **Codelisten im Validator:** Geprüft werden jetzt auch die Artikel-ID in PRICAT 27002 und UTILMD 55035/55218/55220,
    Zeitreihentypen (EG-C10; Liste von 32 auf 60 Codes ergänzt), Lastprofile Gas (EG-C11) und Verwendungszwecke in der zweiten bis
    vierten Kennzahl.
  - **Formate:** Geprüft wird jede Stelle, die der AHB nennt: MP-ID im CAV (13 Ziffern), Kennzahlen im PIA, Lokations-ID im
    STS+Z35 und die Positionsnummer der ORDERS-Konfiguration (LIN+1).
  - **Leere Pflichtangaben:** „X [22]“ sagt nur, was einzutragen ist, nicht ob. Fehlt die Angabe, meldet der Validator einen
    Fehler; bisher blieb sie unbemerkt. Die UTILMD-Masken setzen dazu die Zeitraum-ID im SEQ, und LOC trägt in den Nachrichten zum
    Lokationsbündel (55173 …) erstmals die Zeitraum-ID (DE3224).
  - **EBD „A**“:** Der Platzhalter ist kein Antwortcode mehr. In E_0574 und E_0612 gelten die Codes der Prüfschritte, in E_0043,
    E_0055, E_0058, E_0061, E_0077 und E_0084 die dort genannten Codes des Datenstatus. Bisher war jeder Code zulässig.
  - **Bedingungen:** „Wenn GEI+…“, „Wenn BGM+…“ und „Wenn IMD+…“ prüft der Validator am richtigen Datenelement.

- **26.12.2026** – **UTILMD-Masken und Vollformulare nach dem dritten Fachaudit berichtigt (F3-01, F3-15 bis F3-20, F3-31, F3-32).**
  - **UTILMD-Masken:** Sie bieten jetzt zu jeder Prüf-ID alle Pflichtangaben an. Segmentgruppen, die der AHB erst wegen einer
    Eingabe verlangt (55017 QTY+Z09 bei ZW4), erscheinen unter „Weitere Pflichtangaben zu diesen Eingaben“ und verschwinden
    wieder, wenn der Grund entfällt; die Eingabe bleibt erhalten. Fehlt der Nachricht noch ein Pflichtsegment, ist das
    zugehörige Feld rot und das Speichern gesperrt.
  - **Vollformular:** Eine Segmentgruppe entsteht nur, wenn der AHB sie unbedingt verlangt oder etwas eingetragen ist. INVOIC
    31011 verlangt RFF+ACE bei Z43 und RFF+OI bei Z44, nicht mehr beide; PARTIN braucht keine Ansprechpartner aus „Soll [4]“.
    Weggelassene Gruppen mit bedingtem Muss nennt ein Hinweis. IFTSTA 21000 enthält nicht mehr STS+Z01 und STS+Z02 zugleich.
    „(optional)“ steht nur noch an Eingabefeldern, die leer bleiben dürfen, und die Überschrift nennt auch „Kann“ und „Soll“ der Gruppe.
  - **Bedingungen im Formular:** Alle Codes einer Aufzählung zählen („ZW4 / ZAP“), die Bedingung einer Gruppe gilt auch für ihre
    Untergruppen, und die Rechnungsart im Kopf (IMD++SOR) steuert mit. Falsche Umkehrungen sind entfernt: 55010 NAD+VY,
    55109 SEQ+Z01 und 55670 LOC+Z16 entfallen nicht mehr. Der Validator wertet dieselben Regeln aus.
  - **Listen:** Die Listennummer (IDE+Z01) endet auf „-L“ und unterscheidet sich so von der Vorgangsnummer. Doppelte Nummern
    meldet der Validator (neue Befundkennung EG-R26). Weitere Positionen im Vollformular sind weitere Vorgänge derselben
    Liste; bisher entstand je Position ein eigenes IDE+Z01.
  - **Sammelantworten:** 55064, 55239, 44121 und 15 weitere bieten auch die Ablehnungscodes an.
  - **Einzelne Segmente:** Das Lastprofil trägt die codepflegende Stelle (CAV+HK3::293); GEI entsteht nur mit Indikator (31002).
  - **Prüfskript:** `pruefe_pid_konsistenz.js` las die Formulardaten seit deren Umstellung auf mehrere Zeilen nicht mehr und
    schlägt jetzt bei jedem Befund fehl.

- **26.12.2026** – **Folgenachrichten und Antworten nach dem dritten Fachaudit berichtigt (F3-05 bis F3-14, F3-21, F3-23 bis F3-26).**
  - **Verweise:** Die Nummer der Quelle steht nur noch in Nachrichten, die sich laut Anwendungsübersicht auf sie beziehen:
    55011 nennt die Vorgangsnummer der 55010, nicht der Anmeldung 55001; die Bearbeitungsstandsmeldung 21047 die der
    Rückmeldung. Neu sind RFF+AAV (17101 → 44035), RFF+ACW/ADY der IFTSTA, RFF+ON der ORDRSP ohne Hinweis im AHB und die
    Verweise der INSRPT; deren eigene Vorgangsnummer (DOC) wird nicht mehr kopiert. Antworten auf Listen nennen im Kopf
    die Listennummer (IDE+Z01) und im Vorgang die Vorgangsnummer.
  - **Marktpartner:** Übernommen wird eine MP-ID nur noch bei genau gleicher Rolle. „LF (entspricht LFN)“ und
    „LF (entspricht LFA)“ oder die Messstellenbetreiber zweier Lokationen gelten nicht mehr als derselbe Partner;
    das Feld bleibt leer. Nach dem Lieferbeginn ist der „LF“ der nachgelagerten Use-Cases der LFN.
  - **Werte:** Sie werden nur bei gleichem Qualifier und gleicher Bedeutung laut AHB übernommen (Rechnungsbetrag statt
    Positionsbetrag, keine OBIS-Kennzahl als Artikel-ID, kein Altlieferant als Neulieferant). Termine des Vorgangs
    gehen nur an die Partner der Quelle.
  - **Antwort erzeugen:** REMADV 33001 zu selbst ausgestellten Rechnungen (BGM+389, Z25) trägt den Überweisungsbetrag mit
    umgekehrtem Vorzeichen. Angebote richten sich nach der Sparte (33003/33004 nur Strom, 33002 zu 31001–31003 nur Gas).
    21009/21010 → 21011/21012 nennen BGM DE1004 und CNI DE1490. QUOTES 15002–15004 → ORDERS bleibt nicht mehr hängen.
  - **Validator:** Er prüft das Vorzeichen des Überweisungsbetrags in der REMADV. Neue Befundkennung EG-R25.

- **26.12.2026** – **Validator: Lücken aus dem dritten Fachaudit geschlossen (F3-02, F3-03, F3-04, F3-29).**
  - **Pflicht trotz Hinweis oder Wiederholbarkeit:** „Muss [2061]“ (genau einmal je Vorgang) und „Muss [567]“ (Hinweis)
    sind unbedingte Pflicht; bisher galt jede Klammer als Bedingung, und fehlende Segmente blieben unbemerkt. „Für jede
    ID im SG5 LOC+Z17 …“ und „für jede Zeitraum-ID der SG6 RFF+Z49“ verlangen die Gruppe, sobald der Vorgang das
    genannte Segment enthält. Hinweise, die die Pflicht selbst einschränken, lösen keine Meldung aus.
  - **Mehrere Vorgänge:** Fehlt NAD+MS oder NAD+MR, meldet es der Validator auch ab zwei Vorgängen.
  - **Reihenfolge:** Steht ein Segment vor dem ersten Segment seiner Gruppe (DTM vor IDE, CAV vor CCI), wird es gemeldet.
  - **Codevergabestelle:** Dieselbe MP-ID muss im UNB und im NAD zur gleichen Stelle gehören (500/293, 502/332, 14/9).
    Neue Befundkennung EG-R24.
  - **UTILMD-Masken:** Sie bieten Felder für weitere Pflichtgruppen an (55001 NAD+Z04, 55062 SEQ+Z22). Fehlt eine Gruppe,
    für die es noch kein Feld gibt, bleibt das Speichern gesperrt und die Maske verweist auf das Vollformular.
  - **Beispiel-MP-IDs** (F3-33): Prüf-IDs der Sparte Gas beginnen in den Formularen mit 98…, auch ohne UNB-Angabe im AHB.

- **26.12.2026** – **Folgenachrichten auch aus anderen Nachrichtentypen.**
  - Zur Anfrage Sperrung (ORDERS 17116) erscheinen jetzt die Bestätigung 19118 und die Ablehnung 19119 (ORDRSP)
    sowie der Auftragsstatus 21039 (IFTSTA), zur Rechnung (INVOIC) die REMADV, zur REMADV COMDIS und Stornorechnung.
    Der abweichende Nachrichtentyp steht vor den Marktrollen. In 202610 haben 351 statt 261 Prüf-IDs Folgenachrichten.
  - **Verweise laut AHB:** Das AHB sagt im Hinweis, woher eine Nummer stammt („Dokumentennummer aus BGM DE1004 der
    ORDERS“). Danach wird RFF+ON, RFF+AGI, RFF+AAV, DOC usw. vorbelegt, aus der Nachricht selbst oder aus einem
    Verweis in ihr (Rechnungsnummer der REMADV → RFF+OI der Stornorechnung). Das gilt nur zwischen denselben beiden
    Marktpartnern und gleichem BGM-Code. Auch im selben Nachrichtentyp ersetzt es die bisherige Übernahme gleicher RFF.
  - Beträge, Mengen, Positionen und Freitext werden über Nachrichtentypen hinweg nicht einfach kopiert. Für Rechnung →
    REMADV und Angebot → Bestellung gelten die Vorlagen, die „Antwort erzeugen“ im Validator nutzt.
  - „Antwort erzeugen“ im Validator korrigiert: RFF+ACW der IFTSTA 21047 ist die Vorgangsnummer der UTILMD ([535]),
    nicht die Nachrichtenreferenz aus dem UNH; RFF+ACW der ORDERS 17011 verweist auf die PRICAT ([578]) und kommt aus
    dem gleichen Segment der QUOTES 15005.

- **26.12.2026** – **Folgenachrichten: nur spätere Schritte, alle Abläufe zur Auswahl.**
  - Angeboten wird nur noch, was im Ablauf nach der Nachricht liegt. Bisher erschien zu 44168
    „Verpflichtungsanfrage / Aufforderung“ (Schritt 3) auch 44051 „Ende MSB“ (Schritt 1). Schritte mit gleicher
    Nummer sind Alternativen (3a Ablehnung, 3b Bestätigung) und zählen nicht als Folge, außer der spätere läuft
    in Gegenrichtung (5a Änderung, 5b Antwort).
  - Kommt eine Prüf-ID in mehreren Abläufen vor, wählt man den Ablauf im Feld „Ablauf“, gruppiert nach
    Prozessbeschreibung; bisher galt stillschweigend der letzte. Er bestimmt auch die Marktrollen von Absender und
    Empfänger. In 202610 betrifft das 70 Prüf-IDs, die Zahlungsbestätigung 33001 (REMADV) hat 17 Abläufe.
  - Gleichnamige Sequenzdiagramme verschiedener Prozesse (Sperren: GPKE Teil 2 und AWH Sperrprozesse Gas) sind getrennt.
  - Am Ende eines Ablaufs gibt es keine Folgenachrichten mehr: 75 Prüf-IDs in 202604 und 81 in 202610, meist
    Antworten wie „Bestätigung Kündigung MSB“.

- **26.12.2026** – **Anwendungsübersicht aus dem PDF, XLSX entfällt.** Braucht BDEW_Reader ab 0.25.0.
  - Bezeichnungen, Folgenachrichten und Antwortnachrichten entstehen aus den Zwischendaten
    (`ahbdaten/<FV>/anwendungsuebersicht.json`). Damit kommt die gesamte Datenbasis aus den PDF. Beide Quellen
    stimmen in allen 1.371 und 1.351 Zeilen überein; nur einige Texte sind sauberer („Verpflichtungsanfrage“).
  - **Folgenachrichten ohne Sequenzdiagramm korrigiert.** Nennt die Übersicht nur ein Kapitel, galten bisher alle
    solchen Zeilen eines AHB als ein Ablauf; zu „Anfrage nach Stornierung“ (55022) erschien „Stammdaten auf eine
    ORDERS“ (55074). Jetzt gehören Nachrichten desselben Kapitels zusammen („WiM Gas, Kap. B 3.3“), die Nummer
    dahinter ist der Schritt. Betroffen sind 39 Prüf-IDs in 202604 und 9 in 202610; 15 und 2 davon haben keine
    Folgenachrichten mehr.
  - „nicht-tranchiert“ (Prozessschritte, Versionsvergleich) und in 202604 „nicht-unterbrechbare
    Verbrauchseinrichtung“ stehen wie im Dokument mit Bindestrich.
  - Die Formatwache lädt nur noch PDF, das Lock lässt nichts anderes zu. Die Prüfung auf Zip-Bomben und drei
    Python-Pakete entfallen. `openpyxl` braucht nur noch `baue_gpke_uebersicht.py`, das eine Excel-Datei schreibt.

- **26.12.2026** – **Änd-IDs aus dem PDF, DOCX entfällt.** Braucht BDEW_Reader ab 0.24.0.
  - Die Formatwache nennt zu jeder übernommenen Fassung die Änd-IDs, jetzt auch bei MIG, Codelisten und
    Allgemeinen Festlegungen. Einträge über einen Seitenwechsel sind vollständig; beim DOCX fehlte dann der Rest.
  - `lies_aenderungshistorie.py` liest aus den Zwischendaten (`ahbdaten/<FV>/aenderungen.json`) statt aus Dateien,
    mit Auswahl nach Dokument, Stand und Formatstand.
  - Das DOCX wird weder geladen noch gelesen. Entfallen sind sechs Werkzeuge (`extrahiere_alle.py`,
    `tabs_ahb_reader.py`, `nested_ahb_reader.py`, `ergaenze_codes.py`, `ziehe_bedingungstexte_nach.py`,
    `bedingungs_delta_live.py`), die DOCX-Wege in drei MIG-Lesern, 156 Einträge im Lock und drei Python-Pakete.
    Die XLSX der Anwendungsübersicht bleibt für Bezeichnungen und Prozessketten.
  - Ist ein PDF nicht lesbar, bleiben alle Daten auf dem bisherigen Stand; die Formatwache legt ein Issue mit
    dem Dateinamen an, einmal je Ursache.
  - `mako_wache.py lock-pdf` nimmt zu einem neuen Formatstand auch AHB und MIG in neuer Version auf.

- **25.12.2026** – **APERAK und CONTRL aus dem PDF.**
  Prüfgrundlagen, Fehlercodes und Bedingungen beider Servicenachrichten entstehen aus den Zwischendaten
  (`ahb_dokument.json`, `mig_dokument.json`) statt aus dem DOCX. Braucht BDEW_Reader ab 0.23.0.
  - Segmente, Status und Codes je Anwendungsfall sind gleich geblieben. Behoben sind zerrissene Wörter in
    202604 („Anwendungssystemfehle rmeldung“), der Versionscode 2.1i im UNH der APERAK (stand im Namen) und
    der Fehlertext zu CONTRL UCS Code 36 (enthielt die Bemerkung des Segments).
  - Bedingungskatalog der APERAK nach dem AHB: In 202610 entfallen [1], [14], [15], [502], [939] und [940],
    die AHB 1.1 nicht mehr nennt; in beiden Formatständen [901], [906] und [999], Bruchstücke aus
    Beispielen des Fließtexts. Kein Formular hat sie verwendet.
  - Die AHB-Übersicht der CONTRL-Seite führt jetzt alle Datenelemente, auch die mit fester Codeliste
    (z. B. UCI DE0083 und DE0085).
  - Versionsvergleich: Trennstriche in den Namen von 55076, 55195 und 55196 behoben („Stammdatenänderung“).
  - Die festen Codes der CONTRL (UNH, UCM) stehen nicht mehr im Werkzeug, sondern kommen aus dem AHB.

- **25.12.2026** – **Entscheidungsbäume und Antwortcodes aus dem PDF.**
  `baue_ebd_daten.py` erzeugt `ebd-antwortcodes.js` und `ebd-pfade.js` aus den Zwischendaten des
  EBD-Dokuments. Die frühere Kette (sechs Werkzeuge, DOCX) entfällt, mit ihr `ebdamame` und 15 weitere
  Python-Pakete der Formatwache. Braucht BDEW_Reader ab 0.22.0.
  - 202604: Prüfschritte jetzt für 238 statt 154 EBD, Nutzung und Bedingung in allen Codelisten;
    E_0574 und E_0612 schränken die Codeauswahl erstmals ein.
  - Schritte mit Stern (E_0004, „6*“ und acht weitere EBD je Formatstand) stehen wie im Dokument:
    ein Schritt mit allen Fragen statt fortlaufender Nummern, die es dort nicht gibt.
  - Trennstriche mitten im Wort („Beginn-datum“, „Zeit-raum“) sind behoben, Aufzählungen haben „•“.
  - Kein Antwortcode entfällt. Der Zusatz „(Basiert auf EBD …)“ steht nicht mehr im Titel.

- **25.12.2026** – **Paketdefinitionen aus dem PDF.**
  `lies_pakete.py` nimmt die Pakettabelle des AHB aus den Zwischendaten (`pakete`, `paket_texte`) statt aus
  dem DOCX; damit folgt sie derselben Fassung wie die Formulare. Braucht BDEW_Reader ab 0.21.0.
  - Voraussetzungen und Texte aller 158 Pakete sind gleich geblieben, bis auf fünf Texte in 202604
    UTILMD Strom: „refe-renziert“ (Trennstrich im DOCX) heißt jetzt „referenziert“.

- **25.12.2026** – **Zwischendaten nach Formatstand, Gruppierung und Nachricht.**
  `ahbdaten/` ist jetzt gegliedert wie die Datenordner des Repositorys, z. B.
  `FV2610/Stammdaten/UTILMD/Strom/ahb/55001.json` mit `mig.json` und `mig_dokument.json` daneben,
  Codelisten und EBD unter `FV2610/Codelisten/`. Bisher lagen alle Prüf-IDs in einem Ordner.
  - `werkzeuge/zwischendaten.py` kennt die Ablage als einzige Stelle; die elf Werkzeuge, die Zwischendaten
    lesen oder schreiben, greifen darüber zu. Ein vorhandener Bestand wird beim nächsten Lauf umgestellt.
  - Braucht BDEW_Reader ab 0.20.0; mit einer älteren Fassung bricht `lies_bdew_pdf.py` mit Hinweis ab.
    Workflow `format-wache.yml` entsprechend angehoben.
  Die Daten der Anwendung sind unverändert (nur der Quellhinweis im Kopf der `_form-meta.js`).

- **24.12.2026** – **Formatwache liest die PDF.**
  Bei einer Fehlerkorrektur entstehen die Zwischendaten jetzt aus den PDF, gelesen mit dem BDEW_Reader
  (Kommando `formatstand`, ab 0.19.0), statt aus den DOCX. Zulässige Codes, Prozessschritte und
  Versionsvergleich folgen damit jeder Korrektur; bisher blieben sie auf dem alten Stand.
  - `werkzeuge/lies_bdew_pdf.py` (neuer erster Schritt der Pipeline) wählt je Formatstand die
    maßgeblichen Fassungen und erzeugt `ahbdaten/`; ohne BDEW_Reader wird der Schritt übersprungen.
  - `quellen.lock.json` führt zusätzlich 94 PDF (je Formatstand 47). `mako_wache.py`: `lock-pdf`,
    `spiegel --nur-pdf`; Korrekturen werden als PDF und DOCX übernommen.
  - Unter neuer fileId erneut veröffentlichte Fassungen (APERAK AHB 1.1) gelten nicht mehr als neue Version.
  - Pfadwächter: Änderungen bestehender Dateien unter `_engine/daten/vergleich/` erlaubt.
  - `_bedingungen.js`: Nachträge, geänderte Texte und Pakete stehen in jeder Datei in einem festen Block
    als reine Daten (`_ahbNachtrag`, `_ahbAktualisierung`, `_ahbPakete`). Bisher lagen sie im Code; der
    Strukturwächter hätte jede Fehlerkorrektur mit geändertem Bedingungstext abgelehnt. Inhalt unverändert.
  - Workflow `format-wache.yml`: BDEW_Reader mit festem Commit, eigener Schritt „PDF lesen“.
  Erprobt: Nulllauf ohne Änderung; Austausch einer Fassung des UTILMD AHB Strom durch alle Wächter.

- **24.12.2026** – **Versionsvergleich: MIG und Codelisten.**
  Ansicht „MIG“: Segmente und Segmentgruppen, Status, Wiederholbarkeit, Datenelemente, Formate, Codes
  und Bemerkungen aller 18 MIG alt und neu, dazu UNA, UNB und UNZ aus den Allgemeinen Festlegungen
  (MSCONS: aus dem MIG). Damit stehen auch APERAK und CONTRL zur Wahl. Unveränderte Zeilen eines
  geänderten Segments werden nur gezählt; andere Segmentnummern und Beispiele gelten als redaktionell.
  Ansicht „Codelisten“: acht (202604) bzw. neun (202610) eigenständige Codelisten, je Code die
  geänderten Spalten samt Fußnoten, dazu neue Spalten, umgezogene Codes und Kapiteltexte.
  Ergebnis 202604 → 202610: Der Verwendungszweck der Werte steht im PIA (weitere C212 nach der neuen
  Codeliste der Verwendungszwecke) statt in eigenen CCI/CAV. Artikelnummern 5.6 ändert Kapitel 3.5.1
  und 3.5.2, Konfigurationen 1.4 Kapitel 4.2, 6 und 7; sechs Codelisten sind unverändert.
  Der gespeicherte Bericht über ein Format enthält auch das MIG; aus den Ansichten MIG, EBD und
  Codelisten entsteht je ein eigener Bericht. Im Wortvergleich bleiben reine Schreibweisen
  unmarkiert, wenn es daneben andere Unterschiede gibt.

- **24.12.2026** – **Neu: Versionsvergleich zweier Formatstände (`versionsvergleich.html`).**
  Stellt zwei Formatstände nebeneinander, derzeit 202604 und 202610: 16 Formate, 484 bzw. 481
  Prüf-IDs. Je Prüf-ID stehen Segmente, Status, Codes, Datenelemente und Bedingungstexte alt und neu
  in zwei Spalten, mit den Seiten beider PDF; dazu die Prozessschritte und die EBD der Prüf-ID.
  Weitere Ansichten: Übersicht aller Prüf-IDs, Änderungen (jede einmal, mit den betroffenen
  Prüf-IDs), Bedingungen und Pakete, Prozessschritte, EBD und Codelisten.
  Zuordnung: Die Segmentnummern ändern sich von Fassung zu Fassung. Segmente werden deshalb nach
  Gruppe, Qualifier, Abschnitt und übergeordnetem Segment einander zugeordnet.
  Bewertung: Ausdrücke werden mit ihren Bedingungstexten verglichen. Eine nur umnummerierte
  Bedingung, dieselbe Bedingung als Paket, Satzzeichen und Bezeichnungen gelten als redaktionell und
  sind zunächst ausgeblendet; ein geänderter Text hinter gleicher Nummer ist eine Änderung.
  Bericht: Eine Prüf-ID oder das ganze Format lässt sich als eigenständige HTML-Datei speichern.
  Das EBD je
  Prozessschritt wird nicht verglichen, weil die Anwendungsübersicht 3.3 es nicht nennt.
  Bedingungstext UTILMD Gas 202604 [651] berichtigt (enthielt den Text von [2061]).
  Neu: `_engine/versionsvergleich.js`, `_engine/versionsvergleich-ansicht.js`,
  `_engine/daten/vergleich/`, `werkzeuge/baue_vergleichsdaten.py` (Schritt `vergleichsdaten`),
  `scripts/test_versionsvergleich.js`.

- **24.12.2026** – **Formatstand 202604: zulässige Codes und Prozessschritte.**
  Was bisher nur 202610 konnte, gilt jetzt auch für 202604:
  - Auswahl der zulässigen Codes mit Klartext in 121 Feldern (74 Prüf-IDs) und die Prüfung im
    Validator (`EG-C07`, `EG-C08`, Befristung) nach den Codelisten Artikelnummern 5.6 (Stand
    30.09.2025), Konfigurationen 1.3c und OBIS-Kennzahlen 2.5c. Es sind weniger Felder als in
    202610, weil die AHB dort zusätzliche Bedingungen führen (Verwendungszwecke, Kap. 6.1).
  - Auswahlfeld „Prozessschritt“ (60 Prüf-IDs, 279 Schritte) und Vorwahl bei Antworten aus einer
    Nachricht (132 Paare).
  Die Anwendungsübersicht 3.3 nennt anders als 4.0 kein EBD je Schritt. Das EBD ist deshalb aus 4.0
  übernommen, aber nur, wenn der Schritt in beiden Übersichten gleich ist (Prüf-ID,
  Sequenzdiagramm, Schritt, Rollen, Sparte) und das EBD in den EBD-Dokumenten 4.2 und 4.3 dasselbe
  ist. Schritte ohne Sequenzdiagramm (15, Gas) stehen nicht zur Wahl.
  Die Formulardaten 202604 kommen jetzt ebenfalls aus den veröffentlichten PDF. Dabei berichtigt:
  IFTSTA 21025 und 21027 bieten im STS das EBD E_0286 (DE1131) an, die Bedingungen IFTSTA [155] und
  [538] haben ihren Text, PRICAT [2] den richtigen; bei UTILMD 55553 entfällt ein LOC, das das AHB
  nicht führt, bei 55669 entfallen zwei leere Segmente. UNB/UNZ folgen wie in 202610 den
  Allgemeinen Festlegungen, bei MSCONS der MIG (DE0026 in REMADV: abhängig statt erforderlich).

- **24.12.2026** – **Antwort aus einer Nachricht: Prozessschritt und EBD vorgewählt (202610).**
  Entsteht eine Antwort aus einer Nachricht (Validator „Antwort erzeugen“, Folgenachrichten im
  Generator), stellt das Formular den Prozessschritt ein, der laut Anwendungsübersicht auf diese
  Nachricht antwortet, und damit das EBD bzw. die Codeliste. Eingegrenzt wird nach der Sparte des
  Empfängers, dem EBD der Ausgangsnachricht (REMADV → COMDIS) und den AHB-Bedingungen am Verweis.
  Bleiben Schritte mit verschiedenen EBD, ist keiner vorgewählt; sie stehen in der Auswahl vorn
  unter „Antwort auf …“. Eine Wahl von Hand bleibt stehen.
  Aus der Ausgangsnachricht übernommen werden jetzt auch BGM- und IMD-Code sowie Transaktionsgrund
  und Ergänzung (STS+7) je Vorgang, soweit das AHB der Antwort sie führt.
  Validator: zu INVOIC 31001, 31002, 31003 und 31009 auch die Abweisungen Strom REMADV 33003 und
  33004; bisher nur 33002, das die Anwendungsübersicht für diese Rechnungen nur für Gas bzw. (31009)
  gar nicht vorsieht.
  Behoben: Die Abweisung einer INVOIC trug in RFF+ACW die Referenz der Rechnung. Das Segment
  verweist auf eine abgelehnte COMDIS (Bedingung [510]) und bleibt jetzt leer.
  Behoben: Zu REMADV 33002, Mehr-/Mindermengenabrechnung zwischen NB und LF (Strom), fehlte der
  Prozessschritt mit der Codeliste GS_002.
  Daten: `ebdAntwortAuf` in `_engine/daten/ebd-schritte.js` (`werkzeuge/baue_ebd_schritte.py`).

- **23.12.2026** – **Mehrere EBD an einer Stelle: passend zu Nachricht und Prozessschritt.**
  In 60 Prüf-IDs nennt das AHB an einer Stelle mehrere EBD oder Codelisten (REMADV 33002: 27); das
  Formular nahm das erste.
  Formular: EBD, deren Bedingung der Nachrichteninhalt nicht erfüllt, sind ausgeblendet — nach
  Sparte des Empfängers (Codevergabestelle der MP-ID), BGM, IMD und Transaktionsgrundergänzung;
  auch über Paketverweise (`[8P0..1]`). Ändert sich die Angabe, folgt die Liste.
  Neu ist das Auswahlfeld „Prozessschritt“ (202610, Prüf-IDs mit mehreren Schritten): Es stellt das
  EBD ein, das die Anwendungsübersicht zum Schritt mit seinen Marktrollen nennt. Es schließt nichts
  aus, denn die Übersicht nennt nicht alle im AHB erlaubten Verweise (33004 E_0406). Passt das EBD
  nicht zum Nachrichteninhalt, nennt das Feld die Bedingung.
  Validator: `EG-S07`, wenn der Nachrichteninhalt den Verweis ausschließt (Strom-EBD an einen
  Gas-Empfänger). Marktrollen und GS1-Nummern sagen nichts über die Sparte bzw. Rolle — dazu gibt
  es keine Meldung.
  Paketdefinitionen werden im Validator je AHB geladen; bisher mischten sich die Nummern
  verschiedener Formate (Bedingungs-Hilfe).
  Neu: `werkzeuge/baue_ebd_schritte.py` (Schritt `ebd_schritte`), `_engine/daten/ebd-schritte.js`,
  `scripts/test_ebd_schritte.js`.

- **23.12.2026** – **Antwortcodes: AJT, Status und Bedingungen (202604 und 202610).**
  Formular: Der Code des Prüfschritts im AJT (DE4465; ORDRSP, REMADV, COMDIS) ist eine Auswahl aus
  den Codes des EBD bzw. der Codeliste in DE1082, ebenso IFTSTA 21003/21004 STS+Z04 (DE4405) und
  ORDERS 17211 FTX (DE4441). Bisher waren es Textfelder; ohne Eingabe stand die EBD-Nummer an der
  Stelle des Codes (`AJT+E_0210'` statt `AJT+A01+E_0210'`).
  Angeboten werden nur Codes, die die Bedingungen des AHB zulassen: Cluster je Status (z. B.
  IFTSTA [45], [48]; auch Abweisung, gescheitert, erfolgreich, Änderung und keine Änderung der
  Daten), Kopf-, Positions- und Summenebene (REMADV [14]–[16]), einzelne Codes (ORDRSP [38], [39])
  und ausgenommene (UTILMD [366], [368]). Die Vorgabe passt damit zum Status; bei neun IFTSTA-
  Prüf-IDs und UTILMD 55003 (A30) tat sie das nicht. Ändert sich der Status, folgt die Liste.
  Mehrere EBD: Auswahl nach EBD gegliedert; wird die EBD-Nummer gewählt, folgt der Code.
  Validator: Antwortcodes auch im AJT, im FTX, in DE4405 und zu den Codelisten G_, S_ und GS_
  (`EG-S04`, bisher nur E_ im STS). Neu `EG-S06`: Code passt laut AHB-Bedingung nicht (Status,
  Ebene, ausgenommener Code).
  Daten 202604: In 14 Codelisten fehlten Codes, vor allem die rein numerischen (5, 9, 14, 28, 53),
  S_0108 und G_0079 ganz; S_0109 führte Codes aus der Bedingungsspalte. Alle Codelisten S_/G_/GS_
  aus dem PDF 4.2 neu übernommen, dabei 94 Texte bereinigt.
  Neu: `scripts/test_antwortregeln.js`; `test_antwortketten.js` prüft die erzeugten Codes jetzt
  unverändert (bisher setzte der Test selbst passende ein).

- **23.12.2026** – **Formular: Auswahl der zulässigen Codes mit Klartext (202610).**
  Felder, deren Codes das AHB über eine Codeliste vorgibt (Artikelnummer, Artikel-ID, Messprodukt,
  Produkt-Code, OBIS-Kennzahl, Verwendungszweck), waren leere Textfelder. Der Knopf „Auswahl“ öffnet
  jetzt die bei der Prüf-ID zulässigen Codes mit Klartext, nach Kapiteln gegliedert und mit Suche
  (Code, auch gegliedert geschrieben, oder Klartext) — 254 Felder in 94 Prüf-IDs, in den
  Generatorseiten und den UTILMD-Vollformularen.
  Unter dem Feld steht der Klartext des eingegebenen Codes, seine Befristung oder dass er bei der
  Prüf-ID nicht zulässig ist. Freie Eingabe bleibt möglich.
  Bildungsvorschriften (`1-08-1-AGS-KG`, `1-b:1.8.e`): Der Platzhalter wird markiert, die Zeile
  darunter nennt seine Bedeutung. Lässt DE7143 nur Artikelnummern (Z01) oder nur Artikel-ID (Z09)
  zu, enthält die Auswahl nur diese; sonst stellt die Wahl DE7143 passend ein.
  Validator: Ein stehengebliebener Platzhalter gilt nicht mehr als zulässiger Code. MSCONS 13003:
  `1-1:2.29.0` ohne Hinweis — die Codeliste 2.5c schreibt in Kap. 3.2 „1-1:2:29.0“.
  Neu: `_engine/codeauswahl.js`, `scripts/test_codeauswahl.js`; Muster der Platzhalter in
  `_engine/grundlagen.js`.

- **23.12.2026** – **Validator: zulässige Codes je Prüf-ID (202610).**
  Bedingungen wie INVOIC [40] „nur die Artikelnummern …, die in der Codeliste … mit dem
  entsprechenden Prüfidentifikator versehen sind“ werden geprüft: Artikelnummern und
  Artikel-ID (INVOIC, PRICAT, QUOTES, UTILMD), Konfigurationen, Verwendungszwecke und
  OBIS-Kennzahlen — 94 Prüf-IDs, 254 Datenelemente. Bisher zählte nur, ob ein Code überhaupt
  in einer Codeliste steht.
  `EG-C07`: Code bei dieser Prüf-ID nicht zulässig, mit Bedingung, Codeliste und Kapitel. Ist
  die Bedingung nur zum Teil auswertbar (Bezug auf ein anderes Segment, Marktrolle) oder geht es
  um OBIS-Kennzahlen, erscheint ein Hinweis statt eines Fehlers.
  `EG-C08`: Code laut Codeliste nur bis zu einem Datum anzuwenden (z. B. GPKE-Artikelnummern bis
  31.12.2022), wenn der Zeitraum der Position danach endet; „nur GPKE“ gilt nicht für Gas.
  `EG-C09`: Artikelnummer oder Artikel-ID mit Leerzeichen („9990001 00005 3“ aus der
  Codeliste übernommen) — die Meldung nennt die richtige Schreibweise.
  Generator: Positionen ohne Artikelnummer erhalten als Beispiel eine bei der Prüf-ID
  zulässige; bisher stand dort immer 9990001000053, die z. B. bei QUOTES 15001 und INVOIC
  31001 nicht zulässig ist.
  Neu: `werkzeuge/baue_erlaubte_codes.py` (Pipeline-Schritt `erlaubte_codes`),
  `_engine/daten/erlaubte-codes.js`, `scripts/test_erlaubte_codes.js`.

- **21.12.2026** – **Fachaudit 2: Feldformate, DVGW-Codevergabe, IFTSTA 21025, UTILMD Gas IMD.**
  Formular: Hinweis und maxlength folgen dem Format des Qualifiers auch bei mehreren
  zulässigen Qualifiern (gemeinsames Format direkt, sonst je Code genannt) und für STS, PRI,
  QTY, MOA u. a. (gleiche Zuordnung wie im Validator); z. B. UTILTS STS+Z23 DE9013 n1, ORDERS
  CCI+Z39 DE7037 an..3, QUOTES CAV+MBW DE7110 n..35.
  Codevergabe: DVGW-MP-IDs (98…) erhalten in den Formaten mit Gas-Prüf-IDs (MSCONS, INVOIC,
  REMADV, COMDIS, PRICAT, PARTIN, ORDERS, ORDCHG, ORDRSP, QUOTES, REQOTE, IFTSTA, INSRPT,
  APERAK) die Codevergabestelle 502 im UNB und 332 im NAD; bisher 500/293.
  IFTSTA 21025 (202610): DE9013 bietet die Antwortcodes des EBD E_0286 und die AHB-Codes
  Z74/Z75 an; DE1131 = E_0286 steht nur bei einem EBD-Antwortcode (laut AHB Z74/Z75 nur ohne
  DE1131). Bisher entstand stets `STS+Z15+Z13+Z74:E_0286`.
  UTILMD-Masken: Unbedingte Code-Datenelemente ohne Feld erhalten eine Auswahl mit dem ersten
  Code als Vorgabe — UTILMD Gas 44001/44016 `IMD++Z36+Z12` statt `IMD++Z36`.
  Feldformate nach einem weiteren DE: PIA nach DE7143 (Z11 → DE7140 n13 bzw. n..13), PRI nach
  DE5387 (Z01/Z02/Z03 → DE5284 n1); Formular und Validator nutzen sie.
  Validator: FTX DE4441 wird auf das MIG-Format geprüft.
  Formular: Datum-/Uhrzeitfelder mit [UB1]/[UB2] nennen die Tagesgrenze (Strom 00:00, Gas
  06:00 deutscher Zeit).
  Tests erweitert: `scripts/test_fach_ausgabe.js`, `scripts/test_mig_laenge.js`.

- **21.12.2026** – **Fachliche Korrekturen: Stand-Wahl, Pflicht-Datenelemente, Formate.**
  Stand-Wahl (Validator): Ist der Nachrichtenkopf in mehreren Formatständen gleich, gilt der
  Stand, der am Nachrichtendatum (DTM+137, deutsche Zeit) gültig ist; bisher gewann der Stand
  mit den wenigsten Meldungen, sodass z. B. UTILTS-Nachrichten vom Dezember 2026 mit CTA/COM
  nach dem älteren Stand als fehlerfrei galten. Neuer Browser-Test
  `scripts/test_validator_standwahl.js`.
  Pflicht-Datenelemente (Generator): FTX und CCI werden nach den MIG-Stellen aufgebaut; im
  Testmodus erhält ein Pflicht-Code-DE ohne Eingabe den ersten zulässigen Code
  (z. B. `FTX+ABO++Z03`); RFF gibt DE1056, LIN DE7143 und LOC DE3223 aus. Die UTILMD-Maske
  bietet CCI DE7037 als Textfeld und FTX DE4441 an.
  Pflicht-Datenelemente (Validator): Leere Pflicht-DE werden an ihrer MIG-Stelle gemeldet,
  auch bei Ausdrücken wie „X [911]" oder „X [UB1]"; ein Codestatus „X [560]" macht ein DE
  nicht zur Pflicht, NAD-Anschriften werden nur bei genutztem Anschriftblock verlangt. Neuer
  Test `scripts/test_pflicht_de.js`.
  UTILMD 55001: kein `RFF+Z60` mehr (laut AHB Strom 2.2 Kap. 8.2 nur in 55002; Prüfdokument
  `docs/PRUEFUNG_KAP_8.2.md` angepasst).
  Format 501 (Zeitspanne HHMMHHMM): Ausgabe ohne Zonenanhang (`DTM+Z36:08001700:501`); der
  Validator prüft acht Ziffern mit gültigen Uhrzeiten.
  Formular: Hinweis und maxlength folgen dem Feldformat des jeweiligen Qualifiers
  (RFF+Z30 an..35 statt an..70). MSCONS Gas (UNB nur GS1/DVGW): Beispiel-MP-IDs 98… statt 99…;
  eigene Eingaben bleiben unverändert.
  Feldformate: Qualifier, die nicht im MIG-Beispiel stehen, erhalten ihr Format aus dem
  gemeinsamen Segmentlayout (z. B. PARTIN NAD+DEB DE3036 an..35); `_engine/daten/mig-formate.js`
  neu erzeugt (546 zusätzliche Einträge, UTILMD RFF+Z18 jetzt n11). Der Validator prüft jede
  Wiederholung einer Datenelementgruppe (2. bis 4. Straßenzeile, Namenszeilen, Freitext,
  Kontoinhaber) sowie die MP-ID in CAV. Neuer Test `scripts/test_mig_laenge.js`.

- **21.12.2026** – **Validator: Segmentreihenfolge und Kalendergültigkeit.**
  Der Validator prüft jetzt die Reihenfolge der Segmente gegen die Prüfgrundlage (AHB-/MIG-
  Reihenfolge). Erlaubt sind die Wiederholung einer Segmentgruppe und die freie Folge der
  Qualifier-Varianten einer MIG-Stelle (z. B. DTM+164 vor DTM+163); alles andere ist ein
  Fehler („Reihenfolge: … steht laut AHB/MIG vor …"). Nach einem Segment, das der AHB nicht
  vorsieht, und bei Ersatzzuordnungen ohne passenden Qualifier setzt die Prüfung aus — so
  entstehen bei Nachrichten nach älterem AHB keine Folgemeldungen. Bisher blieb etwa ein UNS
  hinter dem Lokationsteil (MSCONS) oder ein BGM am Nachrichtenende unbemerkt.
  DTM-Werte werden auf Kalendergültigkeit geprüft (Monat, Tag mit Monatslänge und Schaltjahr,
  Stunde, Minute, Sekunde) für die Formate 102, 203, 303, 304, 610, 106 und 104; bisher galt
  z. B. ein Monat 13 als gültig.
  Neuer Test `scripts/test_reihenfolge_kalender.js`.

- **21.12.2026** – **Fachliche Korrekturen der Generatorausgabe (MSCONS, Datumsformat 304,
  CONTRL).**
  MSCONS: `UNS+D` steht jetzt an seiner Stelle laut AHB und MIG — nach dem Kopf (SG1/SG2) und
  vor SG5 NAD+DP, SG6 LOC, SG7 RFF und SG8 CCI. Bisher folgte es erst unmittelbar vor den
  Positionen (SG9 LIN); betroffen waren alle Prüf-IDs außer 13006 in beiden Formatständen.
  Datumsformat 304 (CCYYMMDDHHMMSSZZZ) wird mit Sekunden ausgegeben
  (`DTM+293:20260930220000?+00:304`); bisher fehlten sie (IFTSTA DTM+334, UTILTS und MSCONS
  DTM+293). CONTRL „Syntaxfehlermeldung in der Nachricht": UCI DE0083 = 4 statt 7 (AHB CONTRL
  1.0); der Validator meldete die eigene Ausgabe bisher als fehlerhaft.
  Neuer Browser-Test `scripts/test_fach_ausgabe.js`.

- **21.12.2026** – **Code-Qualität: Befunde N-01 bis N-06 der Nachprüfung vom 21.12.2026
  abgearbeitet.**
  Herkunft und Vorrang (N-01): Jeder Eintrag der Formular-Meta führt `quelle`, `stand` und
  bei Bedarf `vorrang`. Ein Neuaufbau aus der Tabellenextraktion ersetzt einen Eintrag mit
  Vorrang nur, wenn das Dokument eine jüngere Korrekturfassung ist; das gilt ebenso für
  STS-Aufbau, NAD-Aufbau, Feldformate und Bedingungstexte. Die Stellen aller Datenelemente
  kommen aus dem MIG-Segmentaufbau (`_engine/daten/mig-aufbau.js`), nicht mehr nur aus den
  Zwischendaten; neuer Test `scripts/test_stellenquote.js` verlangt mindestens 99 % DE mit
  Stelle je Formular-Meta. Beschreibungen bleiben erhalten, wenn keine
  Anwendungsübersicht vorliegt. Ein Lauf der Format-Wache ohne Zwischendaten ändert die
  Daten damit nicht mehr.
  Tests in der CI (N-02): `test_leser.py`/`test_leser.js` brechen in der CI ab, statt still
  zu überspringen, wenn Python oder python-docx fehlen; die CI richtet Python ein.
  Gemeinsamer Seitencode (N-03): `_engine/seitenhilfe.js` (EdiSeite: Registry-Pfad,
  Skriptladen, Meta und Bedingungen laden, AHB-Tabelle) ersetzt die Kopien in Validator,
  Ablehnungsabgleich, Importprüfung, APERAK- und CONTRL-Seite; Codevergabe einheitlich über
  `EdiGrund.codevergabe`. Neuer Test `scripts/test_seitenhilfe.js`.
  Große Funktionen (N-04): Validator ohne Funktion über 200 Zeilen (innere Funktionen auf
  Modulebene), Form-Engine, UTILMD-Maske und die Python-Werkzeuge `ahb_form_meta`,
  `aktualisiere_utilmd_regeln`, `tabs_ahb_reader`, `ebd_pdf_leser`, `ebd_kette`,
  `korrigiere_prozess_meta`, `baue_antwort_mappings` in Teilfunktionen zerlegt —
  Ausgaben nachweislich unverändert.
  Kleinigkeiten (N-05/N-06): Duplikatsmessung in `scripts/LIESMICH.md` beschrieben;
  `spiegel.JUENGSTER` entfernt, `lies_sts_struktur` ohne festen Formatstand im Rückfall,
  `baue_prozessketten` zeigt eine Beispielkette nur auf Wunsch (Prüf-ID als Argument),
  doppelte `sys.path`-Einträge entfernt.

- **20.12.2026** – **Code-Qualität: Befunde CQ-01 bis CQ-11 des Code-Qualitäts-Audits
  vom 20.12.2026 abgearbeitet.**
  Aufräumen (CQ-10/11): nicht mehr verwendete Werkzeuge entfernt (`extract_pdf_tables`,
  `neues_layout_extractor`, `style_transform`, `vergleich`, `pruef_tabs`, `verifikation`),
  ungenutzte Imports, Variablen und Funktionen entfernt, breite `except` melden den
  Dateinamen, `werkzeuge/requirements.txt` für die ganze Pipeline; `scripts/LIESMICH.md`
  neu, `test_werkzeug_inventar.js` verlangt für jedes Werkzeug eine Beschreibung.
  Gemeinsame Bausteine (CQ-02/06/07/09): `_engine/grundlagen.js` (EdiGrund: Zerlegen mit
  UNA und Freigabezeichen, HTML-Escaping) ersetzt die eigenen Zerleger und Escaper aller
  Seiten und Module; `werkzeuge/jsdaten.py` liest und schreibt alle Daten-Dateien, ein
  Eintrag je Zeile (lesbare Diffs; Inhalt unverändert); `werkzeuge/formatstaende.json` ist
  die eine Stelle für die Formatstände.
  Zwischendaten (CQ-05): AHB-Zeilen dürfen ihre Stelle im Segment (`stelle`) und
  `meta.vorrang` führen — dann übernimmt die Formular-Meta die Stellen direkt, und die
  Tabellenextraktion überschreibt die Datei nicht. Pflichtprüfung positionsgenau nur bei
  mehrfach vorkommenden Datenelementen. Neue Lesertests `scripts/test_leser.py` (DOCX-Leser
  beider Layouts, Seitenumbruch in Bedingungszellen, umbrochene Codes, Pakettabelle,
  `ahb_form_meta` mit und ohne Stellenangabe).
  Segmentaufbau (CQ-01): `werkzeuge/baue_mig_aufbau.py` schreibt den Aufbau aller Segmente
  aus den MIG nach `_engine/daten/mig-aufbau.js`; daraus leiten der Decoder des Validators,
  `ahb_form_meta` (Stellen wiederholter DE, Codes späterer Vorkommen) und
  `baue_contrl_regeln` ab — keine Stellenlisten mehr von Hand. Dabei korrigiert: FTX DE1131
  lag im Decoder auf der Stelle von DE4441. `lies_sts_struktur`, `lies_nad_aufbau` und
  `mig_formate_extractor` lesen die MIG-Zwischendaten, wenn vorhanden (Ergebnis gleich).
  Das ungenutzte `_engine/_segment-struktur.js` entfällt.
  Engine (CQ-04): Segmentbau der Formular-Engine als Tabelle je Segment statt `switch`
  (Komplexität 313 → je Segment klein), Prüfschritte des Validators je Segment als
  benannte Funktionen, `feldHtml`, `ordneRegelZu` und `generateEdifact` zerlegt.
  Seiten und Pipeline (CQ-03/08): `werkzeuge/baue_seiten.py` erzeugt die vierzehn
  Generatorseiten, die UTILMD-Vollformulare und die UTILMD-Masken aus `_vorlagen/`;
  `test_seiten_vorlage.js` prüft den Gleichlauf. Die Pipeline überspringt Schritte, deren
  Eingaben außerhalb des Repositorys fehlen, und listet sie am Ende auf.
  Regression: 72 Läufe (neu: Grundlagen, Formatstände, Datenformat, Werkzeuginventar,
  Leser, MIG-Aufbau, Seitenvorlage); Golden-Nachrichten unverändert.

- **18.12.2026** – **AHB/MIG-Korrekturen: wiederholte Datenelemente, Bedingungstexte,
  Pakete, Formate je Qualifier.** Grundlage: die AHB/MIG-Fassungen der edi@energy-Pakete
  vom 01.12.2026 und die Fehlerkorrekturen vom 19.11.2026.
  Wiederholte Datenelemente: `scripts/ahb_form_meta.py` legt ein zweites Vorkommen
  desselben DE als eigenen Eintrag an (PIA DE7143 ×5, FTX DE4440 ×5, FII DE3192 ×2,
  CAV DE7110 ×2, CCI DE7036 ×2, IMD DE7008 ×2; auch ein wiederholter Code beginnt ein
  neues Vorkommen) und vergibt die Stellen `pos`/`sub` laut MIG. Validator und Generator
  (`baueNachStellen`) lesen und schreiben positionsgenau. STS: dritte C556-Wiederholung
  (UTILMD STS+7 „für Lieferende bei befristeter Anmeldung", IFTSTA STS+Z41 fünf DE9013)
  wird über alle Vorkommen fortlaufend verteilt (`teile_sts_positionen.py`). CAV+Z91:
  zweites DE7110 (Z19/Z20) in der Testnachricht. Einzelkorrekturen: UNH DE0065 COMDIS,
  DE0057 2.8e, über zwei Zeilen umbrochene Gruppenausdrücke (REMADV 33003 SG7), PRI
  DE5118 ergänzt statt Muss. MSCONS UNB in der Formular-Meta; Validator prüft UNB DE0026
  (EG-R22) und DE0007 (EG-R23). CONTRL: Formular-Meta je Anwendungsfall mit Codes je
  Vorkommen. Die Empfangsbestätigung (positive CONTRL) gibt es nur noch am Gasmarkt (am
  Strommarkt: APERAK-Verarbeitbarkeitsmeldung); laut AHB trägt der Empfänger der
  geprüften Datei (UCI, 2. DE0007) dort nur 14 oder 502. CONTRL-Seite: DVGW-Codenummern
  (98…) mit 502, Empfangsbestätigung mit BDEW-Codenummer beim Empfänger abgewiesen;
  Validator je Sparte: Gas (14/502) Empfangsbestätigung und Syntaxfehlermeldung; Strom
  (500) nur die Syntaxfehlermeldung und nur bei fehlerhafter Datei; auf eine CONTRL keine
  CONTRL. Beispiel-IDs der CONTRL-Seite: Gasmarkt (98…).
  Bedingungstexte: Tabellenleser setzt nach Seitenumbruch fortgesetzte Bedingungszellen
  zusammen (REMADV [517]/[529]/[537]/[538]); abgeschnittene Texte ersetzen keinen
  vollständigen mehr (`ergaenze_bedingungstexte.py`). APERAK [8]/[500]/[501] und CONTRL
  [1]/[3] aus dem AHB (`werkzeuge/korrigiere_service_bedingungen.py`). Pakete: neues
  Werkzeug `werkzeuge/lies_pakete.py` übernimmt die Pakettabelle [nP] des AHB nach
  `window.EdiPakete`; die Bedingungs-Hilfe zeigt Paketvoraussetzung und Texte.
  MIG-Formate: `scripts/mig_formate_extractor.py` führt Formate je Qualifier (`felderQ`,
  z. B. LOC+Z16 DE3225 n11, LOC+Z18 an11, STS+Z35 DE9012 n11) und keine Zählerzeilen
  mehr als Datenelement; der Validator prüft zuerst das Format des Qualifiers.
  Golden UTILMD Strom: 5 Prüf-IDs mit CAV+Z91 (zweites DE7110).

- **15.12.2026** – **APERAK: Vorgangsbezug RFF+TN nach AHB-Bedingung [16]/[6], Referenzen laut
  MIG.** Der AHB APERAK (1.0 und 1.1) führt Fehlermeldung und Anerkennungsmeldung in zwei
  Statusspalten; die Prüfgrundlagen stammten noch aus dem Erststand und vermischten sie
  (202604 beide gleich, 202610 ohne Status). Neues Werkzeug `werkzeuge/baue_aperak_regeln.py`
  (Pipeline-Schritt `aperak_regeln`) baut sie spaltengetreu: Anerkennung SG2 RFF+AGO (Muss)
  und SG2 RFF+TN (Soll [16] — nur bei IFTSTA, INSRPT, UTILMD, UTILTS), Fehlermeldung SG5
  RFF+ACW/RFF+AGO (Muss), SG5 RFF+TN (Soll [6]), SG5 RFF+Z08 (Muss [8], ERC+Z16).
  APERAK-Seite: neues Pflichtfeld „Nachrichtentyp der referenzierten Nachricht“; SG2 RFF+TN
  in der Anerkennung nach [16], SG5 RFF+TN nach [6]; Fehlermeldung ohne SG2 RFF+AGO, dafür
  SG5 RFF+AGO; FTX+AAO/Z02 hinter RFF+TN bzw. RFF+AGO ([4]); FTX+Z02 bei ERC
  Z21/Z29/Z35/Z38/Z39/Z40/Z41; RFF+Z08 nur bei ERC Z16. Validator-Übergabe: beide
  Meldungsarten; RFF+ACE = UNB DE0020 und DTM+171 = UNB S004 (statt UNH-Referenz und
  DTM+137), RFF+ACW = UNH DE0062, Vorgangsnummer je Typ laut MIG (gemeinsames Modul
  `_engine/aperak-referenz.js`). Validator: Lage der APERAK-Referenzen (EG-A12 bis EG-A14).
  Ablehnungs-Abgleich: Hinweise zu [16]/[6] und zu fremden Vorgangsnummern. Prüf-ID
  `APERAK_Anerkennungs_meldung` (202610) heißt wie in 202604 `APERAK_Anerkennungsmeldung`.
  Test `test_aperak_referenz.js` (63 Prüfungen, Gegenproben je Teil).

- **14.12.2026** – **Abgleich mit pseudonymisierten Marktnachrichten (V1, V2/G1, V3, E1).**
  Die Nachrichten bleiben lokal; Tests nur mit nachgebauten Segmenten.
  V1: Das Dezimalzeichen aus dem UNA gilt für die ganze Nachricht (AF 6.1d Kap. 2.18/5),
  ohne UNA der Punkt. Numerische Formate prüfen gegen das geltende Zeichen, der Hinweis
  „UNA weicht vom Standard ab“ (R02) entfällt. Das Zerlegen in Einheiten
  (`EdiUmbau.zerlege`/`serialisiere`: Validator, Ablehnungs-Abgleich, Umbau, Referenzlauf)
  behält das Dezimalzeichen. V2/G1: PRI-Gruppe C509 vollständig dekodiert
  (5125:5118:5375:5387:5284:6411); der Generator schreibt Basis und Einheit in dieselbe
  Gruppe (`PRI+CAL::::1:H87`), der Preis ist nur noch Pflicht, wo das AHB ihn verlangt.
  V3: „DE7140 fehlt“ nur, wo das AHB DE7140 führt. E1: Ergänztes LOC-DE3225 ist keine
  Pflicht mehr (`ergaenzt`), MSCONS 13006 erzeugt `LOC+172`. Neue Tests
  `test_marktabgleich.js` und `test_marktabgleich_seiten.js`, je mit Gegenprobe.
  Ergebnis im lokalen Abgleich: Fehler bei korrekten Nachrichten von 9461 auf 308.

- **10.12.2026** – **Sechstes Sicherheitsaudit: DSEC-01 bis -04.** Strukturwächter:
  Zahlen in Datendateien nur als Ganzzahl ohne führende Null, Komma oder Exponent,
  doppelte Schlüssel abgelehnt (auch in JSON), `hoechsteMakoFileId` über die Token und
  genau einmal (DSEC-01/02). Änderungsliste: andere Zahl-Schreibweise und doppelte
  Schlüssel sichtbar, Hinweis bei Datei ohne Wertänderung, Änderungen vor Ergänzungen,
  eigener Anteil je Datei, Kürzung oben gemeldet (DSEC-02/04). Funktionale Tests für die
  Abschlussprüfung beim Speichern und die Seitenprüfung in Importprüfung und
  Folgenachrichten (DSEC-03). Jede Korrektur mit Gegenprobe (Test wird ohne sie rot).

- **10.12.2026** – **Fünftes Sicherheitsaudit: CSEC-04 bis -08.** Neues Skript
  `scripts/aenderungsliste.js`: listet für die PR-Beschreibung der Formatwache jeden
  geänderten, neuen und entfernten Datenwert mit Pfad (auch in einzeiligen Dateien),
  ausgeführt vom Stand `main` im Schreib-Job (CSEC-04; Test `test_aenderungsliste.js`).
  Folgenachrichten und Importprüfung bestimmen die Projektwurzel aus der Lage des eigenen
  Skripts statt aus dem Ordnernamen „EdifactGenerator“ (CSEC-06). `github_status.ps1`
  filtert Steuerzeichen auch in der Commit-Nachricht (CSEC-07). Workflow-Vorlagen (vom
  Inhaber einzuspielen): Änderungsliste in der PR-Beschreibung, `package-manager-cache:
  false`, `concurrency` im Release (CSEC-04, CSEC-08).

- **10.12.2026** – **Fünftes Sicherheitsaudit: CSEC-01 bis -03.** Seitenpfade aus den
  Datendateien dürfen nicht mit „/“ beginnen und kein „//“ enthalten (Validator,
  Importprüfung, Folgenachrichten); die Wächter der Formatwache lehnen `//` und `\\` in
  Datentexten ab (CSEC-02). „Speichern“ zerlegt wie der Validator, liest Freigabe- und
  Trennzeichen aus der UNA und speichert nur, wenn die Datei denselben Segmentaufbau hat wie
  die Nachricht; ein freigestellter Zeilenumbruch wird abgewiesen (CSEC-03). Formatwache:
  gemeldete Fehlerkorrekturen als Job-Ausgabe `korrekturen`, Strukturwächter mit
  `--korrekturen` (CSEC-01; Workflow-Vorlage vom Inhaber einzuspielen); `fileId` der
  Plattform nur als Ganzzahl (CSEC-08). Tests in `test_sicherheit_seiten.js`,
  `test_formatwache_waechter.js`, `test_edifact_injektion.js`, `mako_wache.py --selbsttest`.

- **09.12.2026** – **Einbettschutz, Abschluss Audit 4.** Alle 24 Seiten bleiben in einem
  fremden Rahmen (iframe) unsichtbar und öffnen sich als Hauptfenster (BSEC-07, Schutz gegen
  Clickjacking; Test in `test_sicherheit_seiten.js`). `docs/SICHERHEIT.md`: Pages-Quelle,
  Tag-Schutz `release-tags`, Actions-Einstellungen, bewusst zurückgestellte Punkte und das
  Vorhaben „CSP ohne `'unsafe-inline'`“.

- **09.12.2026** – **Viertes Sicherheitsaudit, Teil 3 (BSEC-04, -08, -09): Workflows und
  Einstellungen.** Vorlagen (vom Inhaber einzuspielen): schreibende Jobs der Formatwache nur
  auf `main`; Befund mit Plattformtiteln in Issue und Job-Zusammenfassung nur als Codeblock;
  `pr.md` vor der Zaun-Schleife gekürzt; `pip --only-binary :all:`, `apt-get update` mit
  poppler-Version im Log; Release hängt `EdiGen_<Datum>.zip.sha256` an. Im Repository:
  Dependabot wartet 7 Tage auf neue Versionen (`cooldown`). Einstellungen laut
  `docs/SICHERHEIT.md`.

- **09.12.2026** – **Viertes Sicherheitsaudit, Teil 2 (BSEC-02, -03, -06, -11).**
  - **BSEC-02** Validator, Abgleich und Importprüfung laden Prüfgrundlagen nur von Pfaden
    `<Formatstand>/…/pruef-ids/_name.js` mit schlichtem Variablennamen; alle Links aus
    Registry-Seiten laufen über eine Pfadprüfung (eine Stelle im Validator fehlte). Die
    Wächter wenden ihre Muster auch nach Entfernen von Tab- und unsichtbaren Zeichen an
    (`java<TAB>script:`).
  - **BSEC-03** Mit `--befund` (Workflow-Vorlage) nimmt der Strukturwächter nur Lock-Einträge
    und `hoechsteMakoFileId` an, die der Job „pruefen“ als Fehlerkorrektur gemeldet hat.
  - **BSEC-06** `mako_wache.py` lehnt DOCX/XLSX über 2 GiB entpackt oder 300:1 ab
    (`zip-pruefen` kontrolliert die Grenzen am eigenen Spiegel); Importprüfung der Masken
    höchstens 5 Mio. Zeichen; Formatwache-Job „vorschlagen“ mit Zeitlimit (Vorlage).
  - **BSEC-11** Tests für die Gegenproben-Lücken (Importprüfung, `sichereSeite`,
    `javascript:`, PDF-ID); Abgleich-Test mit eigenem Temp-Ordner.

- **09.12.2026** – **Viertes Sicherheitsaudit, Teil 1 (BSEC-01, BSEC-05): EDIFACT-Struktur
  erzeugter und gespeicherter Nachrichten.**
  - **BSEC-01** Die Formular-Engine gab einige Werte ohne Freigabezeichen aus (u. a. MOA-Betrag,
    AJT-Grund, CCI-Code, Qualifier und Codes in QTY, CUX, ALC, GEI, PGI, EFI, AGR, TAX, FII,
    IMD, PIA, PRI, BGM, DTM). Ein Apostroph in einem solchen Feld — auch über einen
    `#antwort=`-Link aus einer fremden Nachricht — schleuste ganze Segmente oder Nachrichten
    ein. Jetzt werden alle Werte mit `edi()` maskiert, der MOA-Betrag wie QTY/PRI als Zahl
    geprüft, und eine Abschlussprüfung verweigert die Ausgabe, wenn ein Segment ein nicht
    freigestelltes Segmentende enthält.
  - **BSEC-05** „Speichern“ machte aus einem bereits freigestellten typografischen Apostroph
    (`?’`) die Folge `??'` — ein echtes Segmentende. Jetzt wird nur freigestellt, wenn davor
    eine gerade Zahl von `?` steht. Die Zerleger in Speichern und Folgenachrichten arbeiten
    mit Zustand statt Lookbehind und trennen `??'` wie der Validator.
  - Test `test_edifact_injektion.js` (Engine-Seiten mit Trennzeichen in allen Textfeldern,
    Antwortkette INVOIC → Validator → REMADV, Speichern); Regression 59 Läufe.

- **09.12.2026** – **CONTRL/APERAK: Silbentrennung aus Namen entfernt.** Der AHB trennt
  Kopfzellen („Empfangs-bestätigung“, „Syntaxfehler-meldung“, „Übertra-gung“); diese
  Trennungen standen in Prüfidentifikatoren, Dateinamen, Variablennamen und Beschreibungen.
  Neu: `CONTRL_Empfangsbestätigung`, `CONTRL_Syntaxfehlermeldung_in_der_Übertragung`,
  `CONTRL_Syntaxfehlermeldung_in_der_Nachricht` (Dateien, Formular-Meta, Validator-Registry,
  `baue_contrl_regeln.py`, CONTRL-Seite; Variablen jeweils `ahbRules…`), Beschreibungen
  „Empfangsbestätigung“, „Syntaxfehlermeldung in der …“, APERAK „Anerkennungsmeldung“.

- **09.12.2026** – **Drittes Sicherheitsaudit, Teil 4 (ASEC-09, Hygiene).**
  - `.gitignore`: `*.zip` und `*.xml` (BDEW-Archive, XML-Arbeitsdateien).
  - `package-lock.json` wird versioniert (Playwright 1.56.1 mit Prüfsummen); CI-Vorlage
    mit `npm ci`.
  - `.github/dependabot.yml`: monatliche Sammel-PRs für die gepinnten Actions und npm.
  - Release-Vorlage: Paket-Prüfung und Smoke in eigenem Job ohne Schreibrecht.
  - `lies_aenderungshistorie.py --js` schreibt alle Werte als JSON-Strings.
  - Export-Dateiname: Prüf-ID nur mit Buchstaben, Ziffern, `_`, `-`.
  - `docs/SICHERHEIT.md`: Status NSEC-01/06 korrigiert, Hinweise zu Pages-Ursprung,
    Python-Paketen und apt.

- **09.12.2026** – **Drittes Sicherheitsaudit, Teil 3 (ASEC-03, ASEC-05): Formatwache ohne
  Auto-Merge.** Workflow-Vorlage `format-wache.yml` (vom Inhaber einzuspielen): Der Schritt
  „Automatisch zusammenführen“ entfällt, `FORMATWACHE_AUTOMERGE` wird nicht mehr ausgewertet.
  Die PR-Beschreibung besteht aus einem Kopf und der Dateiliste aus dem Schreib-Job; der
  Bericht aus „aufbereiten“ steht nur noch eingeklappt als Codeblock (kein Markdown/HTML,
  keine wirksamen „Closes #n“ oder Erwähnungen). Doku: SICHERHEIT.md,
  AUTOMATISCHE_AKTUALISIERUNG.md.

- **08.12.2026** – **CONTRL-Regeldateien aus der Pipeline, AHB-Übersicht wieder sichtbar.**
  Die AHB-Tabelle der CONTRL-Seite zeigte in allen Anwendungsfällen „Keine AHB-Daten
  geladen“: Die Regeldateien `pruef-ids/CONTRL_*.js` stammten aus dem ersten Import, führten
  keine Segmente (der allgemeine Tabellenleser erkennt die CONTRL-Tabelle nicht), und zwei
  Variablennamen passten nicht zur Seite. Neu:
  - `werkzeuge/baue_contrl_regeln.py` (Pipeline-Schritt `contrl_regeln`, direkt nach
    `contrl_ahb`) erzeugt die drei Regeldateien beider Formatstände aus
    `_engine/daten/contrl-ahb.js`: Segmente, Gruppen und Datenelemente mit Status und
    Bedingungen je Anwendungsfall, in Nachrichtenreihenfolge.
  - Variablennamen fest vergeben: `ahbRulesCONTRL_Empfangs_bestätigung`,
    `ahbRulesCONTRL_Syntaxfehlermeldung_in_der_Übertragung`,
    `ahbRulesCONTRL_Syntaxfehler_meldung_in_der_Nachricht`.
  - Tests: `test_contrl_regeln.js` (Dateien aktuell zu `contrl-ahb.js`),
    `test_sicherheit_seiten.js` (Tabelle je Anwendungsfall und Formatstand gefüllt).

- **08.12.2026** – **Drittes Sicherheitsaudit, Teil 2 (ASEC-02, ASEC-06, ASEC-08).**
  - **ASEC-02** Restliche Ausgaben von Datenwerten kodiert: Validator (Seitenpfade aus der
    Registry nur als relativer `.html`-Pfad, Stand/Variante/Fehlermeldung), CONTRL/APERAK
    (AHB-Tabelle, Fehlermeldungen), Startseite (PDF-ID und Höchst-ID nur als Zahl),
    Produktpaket 55001, Umbau.
  - **ASEC-06** Endzeichen werden per Schleife statt mit `/:+$/` bzw. `/'+$/` entfernt;
    Befund-Klassifikation nur auf den ersten 2 000 Zeichen; Validator und Ablehnungs-Abgleich
    nehmen höchstens 5 Mio. Zeichen an.
  - **ASEC-08** Wertedetail im Produktpaket-Block kodiert; in CAV+ZV4 mit Freigabezeichen.
  - Tests: `test_daten_escaping.js` vergiftet gezielt kurze Werte (Registry-Seiten, PDF-ID,
    AHB-Tabellen, Produktdaten) und bedient Startseite, CONTRL/APERAK und Produktpaket;
    `test_sicherheit_seiten.js` prüft Laufzeit und Eingabegrenzen.

- **08.12.2026** – **Drittes Sicherheitsaudit, Teil 1 (ASEC-01, ASEC-04, ASEC-07).**
  - **ASEC-01** Die Wächter der Formatwache lasen Oktal-Escapes (`\74` = „<“) anders als der
    Browser. Jetzt sind in Daten-Strings nur JSON-Escapes erlaubt; dekodiert wird mit
    `JSON.parse`, alles andere wird abgelehnt.
  - **ASEC-04** `quellen.lock.json` lässt sich in einem Vorschlag nur um neue Einträge erweitern
    (fileId höchstens 5 000 über dem bisherigen Höchstwert); `mako_wache.py pruefen` bricht ab,
    wenn das Lock fileIds über der höchsten der Plattform enthält.
  - **ASEC-07** Wächter-Test um Oktal-, Lock- und Positivproben erweitert (29 Fälle); neuer Lauf
    `test_mako_wache.js` führt `mako_wache.py --selbsttest` (inkl. Lock-Prüfung) in der Regression aus.

- **08.12.2026** – **Nachaudit: restliche Befunde NSEC-03 bis NSEC-08.**
  - **NSEC-03** Bedingungshilfe übernimmt die Bedingungsart nur aus der festen Liste.
  - **NSEC-04** Umbau zählt für die Größengrenze auch leere Segmente.
  - **NSEC-05** MP-IDs aus `#antwort=`-Links nur als 13 Ziffern; CONTRL, APERAK und alle
    Engine-Seiten weisen MP-IDs ab, die nicht aus 13 Ziffern bestehen (vorher gelangten
    Trennzeichen als fremde Segmente in die Datei).
  - **NSEC-06** `test_daten_escaping.js` vergiftet alle Text-Werte aller Datendateien
    (134 000 Texte) und prüft Validator (alle 189 UTILMD-Golden) und Bedingungshilfe;
    `test_sicherheit_seiten.js` um NSEC-04/05 ergänzt.
  - **NSEC-08** `mako_wache.py` prüft die Einträge von `quellen.lock.json` und die Ablageorte
    neuer Fassungen (Ordner, Dateiname, fileId, sha256); Downloads höchstens 200 MB.

- **08.12.2026** – **Nachaudit: Wächter der Formatwache strukturell.** Ein zweites
  Sicherheitsaudit bestätigte die Korrekturen und fand, dass die Wächter der Formatwache nur
  Dateinamen und HTML-Muster prüften (NSEC-01/02). Neu:
  - `scripts/pruefe_datenstruktur.js` zerlegt jede geänderte Datendatei in Tokens: Außerhalb
    der Daten-Literale (Objekte/Arrays aus Strings, Zahlen, true/false/null) muss sie exakt dem
    Stand vor dem Patch entsprechen — ein Vorschlag ändert damit nur Werte, nie Code. Neue Texte
    werden dekodiert (`\x3c`, `\u003c`) auf HTML-/Skriptmuster geprüft, `__proto__` abgelehnt.
  - `scripts/pruefe_aenderungspfade.js`: nur Status M und Modus 100644 (keine neuen, gelöschten,
    umbenannten Dateien, keine Symlinks); Umbenennungen werden mit `--no-renames` sichtbar.
  - `scripts/pruefe_daten_html.js` prüft alle 151 Datendateien mit dekodierten Werten.
  - Workflow-Vorlage `format-wache.yml`: Strukturwächter in beiden Jobs, Golden-Signal und Zweig
    im Schreib-Job ermittelt, geprüfter Kopf der PR-Beschreibung, `persist-credentials: false`
    (vom Inhaber einzuspielen).
  - Test `scripts/test_formatwache_waechter.js` (19 Fälle: 3 harmlose, 16 Angriffe).

- **08.12.2026** – **Sicherheitsaudit: Befunde behoben (Teil von 0.11.0-beta).** Ein eigener
  Agent prüfte das Projekt aus Sicht der IT-Sicherheit (`docs/SICHERHEITSAUDIT_20261207.md`):
  Gesamtbewertung niedrig bis mittel, kein kritischer oder hoher Befund; präparierte
  Partnerdateien führen nirgends zu Skriptausführung. Behoben (Übersicht `docs/SICHERHEIT.md`):
  - **SEC-01** Texte aus den Datendateien (BDEW-Dokumente) werden in Engine-Formularen und
    Validator kodiert ausgegeben; neuer Wächter `scripts/pruefe_daten_html.js` in der Regression
    (stoppt die Formatwache bei HTML-/Skriptmustern); Test `scripts/test_daten_escaping.js`.
  - **SEC-02/11** Python-Pakete der Formatwache mit Hashes (`werkzeuge/requirements-formatwache.txt`,
    inkl. `defusedxml`); Patch-Wächter `scripts/pruefe_aenderungspfade.js`. Die Workflow-Vorlage
    trennt Aufbereitung ohne Schreibrechte und PR-Anlage (vom Inhaber einzuspielen).
  - **SEC-03** Nachschlagetabellen ohne Objekt-Prototyp; Validator, Ablehnungs-Abgleich und
    Importprüfung zeigen „Auswertung abgebrochen“ statt eines alten Ergebnisses;
    Test `scripts/test_proto_schluessel.js`.
  - **SEC-05** `github_status.ps1` erkennt fremde PRs mit Formatwache-Zweignamen und filtert
    Steuerzeichen.
  - **SEC-06** `#antwort=` auf CONTRL/APERAK setzt nur noch erlaubte Felder.
  - **SEC-07** Umbau lehnt übergroße Eingaben ab (5 Mio. Zeichen / 300 000 Felder).
  - **SEC-08** Content-Security-Policy auf allen Seiten; Test `scripts/test_sicherheit_seiten.js`.
  - **SEC-10/12** vollständiges Escaping in `index.html`, Datenschutzhinweis zur BDEW-Abfrage,
    `rel="noopener"`, `.gitignore` um `*.xlsx`/`*.edi`.

- **07.12.2026** – **Version 0.11.0-beta: Befunde des unabhängigen Audits behoben.** Vor dem
  Release prüfte ein eigener Agent (ohne Kenntnis der Umsetzung) die Änderungen seit 0.10.0:
  volle Regression grün, kein kritischer Befund, 6 wichtige und 7 geringe. Alle sind behoben,
  je Befund mit Test (`scripts/test_audit_befunde.js`, dazu `test_validator_mehrfach.js`,
  `test_seiten_pflichtgruppen.js`):
  - **W1** UTILMD-Maske: kein zweites Pflichtgruppen-Feld mehr für ein Datenelement, das ein
    kuratiertes Feld bedient — dessen Eingabe ging verloren (z. B. 55043 RFF+Z31).
  - **W2** Validator: Die „gleichwertige Variante" berücksichtigt alle festen Codes; vorher
    galten alle SG10-CCI mit Code in DE7037 als gegenseitig erfüllt, fehlende Gruppen blieben stumm.
  - **W3** validator.html: Die Ampel der Mehrfachansicht zählt die Dateibefunde EG-R19–R21 mit.
  - **W4** Engine: Ohne eröffnendes Segment entstehen keine Folgesegmente derselben Gruppe
    (kein RFF+Z19 ohne NAD+Z03); der Validator ordnet SG8-Segmente nicht mehr einer fremden SEQ zu.
  - **W5** „Vor- und Nachkommastellen des Zählwerks": Eingabe „8:3", Ausgabe `CAV+:::8:3`;
    der Validator prüft beide DE7110.
  - **W6** Prüfbericht-CSV: Werte mit = + - @ am Anfang werden als Text exportiert (Formel-Injection).
  - **G1** Engine-Meldungen werden vor der Anzeige escaped.
  - **G2** Feldstatus: kuratierte Felder einer unbedingten Muss-Gruppe zeigen „Muss";
    „X (…) ⊻ (…)" gilt als Pflichtwert.
  - **G3** PLZ nach [268]: Pflicht, wenn das Land laut Ländercode-Codeliste eine PLZ führt
    (Maske und Validator); MD/ME/MK fehlten bisher in der Codeliste.
  - **G4** EG-A11 wird je Vorgang ausgewertet („(Vorgang 2)").
  - **G5** [UB3]: Ist die Sparte des Empfängers bekannt (UNB 500/502, NAD+MR 293/332), gilt
    nur deren Tagesgrenze.
  - **G6** Scheitert der Pflichtgruppen-Abgleich, bleibt Speichern gesperrt (Meldung,
    Konsolenausgabe); validator.html protokolliert Ausnahmen.
  - **G7** README, OFFENE_ASPEKTE (neu: H BO4E), Version 0.11.0-beta (`version.js`, `package.json`).
  Golden-Nachrichten der UTILMD-Ziele aktualisiert (nur verwaiste Gruppensegmente entfallen).
  Nachtrag: Die Test-Harness legt die Zeitzone fest (UTC wie die Golden-Snapshots und die CI).
  Unter Windows in deutscher Zeitzone wich sonst jede Golden-Nachricht ab (DTM+137).


- **06.12.2026** – **Generatorseiten gegen fehlende Pflichtsegmente geprüft.** Alle Prüf-IDs
  der Engine-Seiten (14 Nachrichtentypen + UTILMD-Vollformular, beide Formatstände, 961
  Erzeugungen) wurden befüllt, erzeugt und mit dem Validator gegengeprüft
  (Werkzeug `scripts/analyse_seiten_pflichtgruppen.js`). Ergebnis: keine ganz fehlenden
  Pflichtgruppen; behoben wurden drei Lücken der Engine:
  - **COMDIS 29001/29002:** Ansprechpartner (CTA+IC/COM) fehlte, obwohl der AHB ihn als
    „Muss" führt — der Gruppenstatus steht am NAD+MS, nicht am CTA.
  - **MSCONS 13006 (Storno):** Ohne Positionsgruppe entstand „UNS+S" statt „UNS+D"; jetzt
    entscheidet der AHB-Code am UNS.
  - **UTILMD:** Merkmalswerte, die der AHB nur mit DE7110 führt (Gas „Zählergröße",
    Strom „Vor- und Nachkommastellen des Zählwerks", „Empfänger der Vergütung"), fielen
    weg; jetzt `CAV+:::<Wert>`. *Korrektur 07.12.2026 (Audit W5):* Für „Vor- und
    Nachkommastellen" reicht ein Wert nicht — das MIG verlangt zwei DE7110 (`CAV+:::8:3`),
    siehe Eintrag 0.11.0-beta.
  Die Vollformulare selbst lassen keine Lücke durch: Fehlen Pflichtangaben, entsteht keine
  Nachricht. Außerdem nutzt die UTILMD-Maske für die Antwortcode-Auswahl jetzt denselben
  Formatstand wie für Validierung und MIG-Formate (vorher nur über einen Rückfall richtig).
  Test `scripts/test_seiten_pflichtgruppen.js`.

- **06.12.2026** – **UTILMD-Masken: keine stillen Lücken bei Pflichtgruppen mehr.** Bisher
  ließ die Maske Segmentgruppen ohne kuratiertes Feld beim Erzeugen weg — auch AHB-Pflicht-
  gruppen (z. B. 55001 NAD+Z09 „Kunde des Lieferanten", 55017 QTY+Z09) —, ohne Hinweis und
  mit freigegebenem Speichern.
  - **Prüfung:** Jede erzeugte Nachricht wird mit dem Validator abgeglichen; fehlt eine
    Pflichtgruppe (`EG-A11`), erscheint „Pflichtgruppe fehlt: …" und Speichern ist gesperrt.
  - **Felder:** Für Pflichtgruppen (SG5/SG6 und SG8–SG12, Status „Muss", Elterngruppe
    vorhanden) ohne kuratierte Felder baut die Maske Eingabefelder direkt aus der
    Formular-Meta (Abschnitt „Weitere Pflichtangaben laut AHB", Platzhalter mit MIG-Format,
    Ländercode mit DE vorbelegt). Feste Codes setzt die Engine selbst; bedingte Segmente
    entstehen nur mit Eingabe.
  - **Engine:** Reine Anschriften (NAD+Z63, NAD+DP, NAD+Z03 …) entstehen jetzt auch ohne
    Namen; im Namen steht die Namensstruktur DE3045 an 6. Stelle (`Name:::::Z01`).
  - **Produktpaket 55001:** CCI+Z66 steht unter jedem SEQ+Z79 (AHB „Muss"), nicht nur mit
    gewählter Eigenschaft; CAV+ZV4 hing vorher ohne sein CCI unter der SEQ.
  - **Validator:** Bei ganz fehlenden Gruppen zählt auch der Status des eröffnenden
    Segments (Gas 44002: SG6 „Muss", RFF+Z18 „Muss [636]" — kein Befund ohne erfüllte
    Bedingung).
  - Golden-Nachrichten der UTILMD-Ziele aktualisiert (nur zusätzliche Pflichtsegmente);
    Harness setzt den Formatstand (EdiStand); Tests in `scripts/test_ketten_aktivierung.js`.

- **06.12.2026** – **Ganz fehlende Pflicht-Segmentgruppen (Ketten-Aktivierung).** Bisher
  prüfte der Validator Muss-Segmente nur in Gruppen, die in der Nachricht vorkommen; fehlte
  eine Pflichtgruppe vollständig (z. B. SG9 QTY+Z09 unter SEQ+Z01 in 55017), blieb das
  stumm. `scripts/mig_formate_extractor.py` liest jetzt die Gruppenschachtelung aus der
  MIG-Strukturtabelle (`mig-formate.js` → `gruppen`: SGn → Ebene). Gemeldet wird das
  eröffnende Segment einer fehlenden Gruppe, wenn die Elterngruppe vorhanden ist — bei
  „Muss" immer, bei „Muss [n]" nur mit sicher erfüllter Bedingung. Neue Kennung `EG-A11`.
  Test `scripts/test_ketten_aktivierung.js`. `docs/OFFENE_ASPEKTE.md` Punkt D geschlossen.
  Die Selbstvalidierung zeigt dadurch mehr dokumentierte Befunde (fehlende Beispieldaten
  im Generator, siehe Punkt C).

- **06.12.2026** – **EBD-Prüfschritte vollständig (E_0406/E_0407).** Die Netznutzungsrechnung
  (REMADV) hatte nur Antwortcodes, keine Prüfschritte: Die EBD-Kette speicherte Wege nur
  für EBD aus DE1131, die REMADV nennt E_0406/E_0407 aber in AJT DE1082. Die Kette
  berücksichtigt jetzt auch DE1082 (Wege für 236 statt 154 EBD, darunter E_0406 mit 211
  und E_0407 mit 212 Prüfschritten). Neu `werkzeuge/ebd_baum_leser.py` als Rückfall für
  Bäume, an denen ebdamame scheitert (früher E_0406/E_0407 in 202604) — gegen ebdamame
  geprüft, identisches Ergebnis. Antwortcodes unverändert. Tests in
  `scripts/test_ebd_codelisten.js`. `docs/OFFENE_ASPEKTE.md` Punkt E geschlossen.

- **06.12.2026** – **Übertragungsdatei-Regeln (Allg. Festlegungen 2.9/5).** UNG/UNE werden im
  deutschen Energiemarkt nicht verwendet — bestätigt aus den Allgemeinen Festlegungen 6.1d.
  Der Validator meldet jetzt UNG/UNE in einer Datei (`EG-R19`), verschiedene
  Nachrichtentypen in einer Datei (`EG-R20`) und mehr als eine UTILMD-Nachricht je Datei
  (`EG-R21`); in der Mehrfachansicht als Befund zur ganzen Übertragungsdatei, auch im
  Prüfbericht. `docs/OFFENE_ASPEKTE.md` Punkt B geschlossen.

- **06.12.2026** – **README überarbeitet; `github_status.bat`.** Die README beschreibt jetzt
  zuerst, wozu das Projekt gut ist, was es kann und wie der Stand ist (Formatstände,
  Regression, Formatwache, Neuerungen Dezember 2026). Neu `github_status.bat` (Doppelklick,
  Windows) mit `werkzeuge/github_status.ps1`: liest über die öffentliche GitHub-API die
  letzten Läufe von Formatwache, CI und Release, ob die Formatwache etwas gefunden hat,
  offene Pull Requests/Issues der Formatwache und warnt bei Fehlschlägen, ausbleibenden
  Läufen und nahen Terminen (Token des Auslösers 04.01.2027, API-Version 10.03.2028).

- **06.12.2026** – **EBD-Codelisten automatisch aus der DOCX.** Neues Werkzeug
  `werkzeuge/ebd_codelisten_leser.py` liest die ~100 reinen Codelisten-Kapitel (S_/G_/GS_),
  die ebdamame nicht liefert, aus der EBD-DOCX; `ebd_kette.py` nutzt es, die Formatwache
  ist damit für das EBD vollständig. Bisher stammten diese Kapitel aus einer
  PDF-Auswertung und wurden unverändert übernommen. Neu gegenüber dem bisherigen Stand
  (FV2610, EBD 4.3 vom 19.11.2026): die numerischen Antwortcodes 5/9/14/28/53 in 13
  Kapiteln (z. B. G_0080, S_0103 — die PDF-Auswertung verlor sie), S_0109 genau wie im
  Dokument (Z59 ergänzt; A01/A02/A13/A14/A15/A34 waren aus dem Nachbarbaum E_0406
  hineingeraten), neue Kapitel S_0108 und G_0079, G_0088 als Verweis auf G_0079,
  Seitenkopf-Reste in Texten entfernt. Zusätzlich je Code, wo belegt: Nutzung („X [7]"),
  Bedingung, Hinweis unter der Tabelle. Entscheidungsbäume (E_) und Prüfschritt-Wege
  unverändert; FV2604 unverändert (keine EBD-DOCX im Spiegel). Neu
  `scripts/test_ebd_codelisten.js`.

- **06.12.2026** – **Feste Befundkennungen und Export des Prüfberichts** (Anregung aus dem
  Vergleich mit edi-converter.de). Jede Meldung des Validators trägt eine Kennung `EG-…`
  (R Rahmen, M MIG, A AHB, S STS/EBD, C Codelisten, Z Zeitangaben; 56 Befundarten), die
  unabhängig vom Wortlaut bleibt und nie wiederverwendet wird — Katalog
  `BEFUND_KATALOG` in `_engine/ahb-validator.js`, Übersicht `docs/BEFUNDKENNUNGEN.md`
  (erzeugt von `scripts/baue_befundkennungen.js`). `validator.html` zeigt die Kennung vor
  jeder Meldung (Tooltip mit Befundart) und exportiert den Prüfbericht als CSV (Semikolon,
  BOM, für Excel) oder JSON — Einzel- und Mehrfachansicht; Modul `_engine/pruefbericht.js`.
  Tests: `scripts/test_befund_ids.js` (ohne Browser, Beispieltext je Kennung, Doku
  vollständig, CSV/JSON-Aufbau), `scripts/test_pruefbericht_export.js` (Browser, Anzeige
  und Download). Merkliste: neuer Punkt G (Marktpartner-Verzeichnis, Todo Steffen) in
  `docs/OFFENE_ASPEKTE.md`.

- **06.12.2026** – **Tagesgrenzen auch in Alternativen geprüft.** Die 35 DE-Ausdrücke, in
  denen UB1/UB2/UB3 nicht an erster Stelle steht (z. B. `X ([UB2] ∧ [209]) ⊻ [44]`,
  `X [931] [506] ∧ [UB1]`, MSCONS `X ((([UB1] ∧ [119]) ⊻ ([931] [38]) …) ∧ [495])`), werden
  jetzt als Ausdruck ausgewertet (dreiwertig wie die Muss-Prüfung). Gemeldet wird nur, wenn
  der Ausdruck mit der verletzten Tagesgrenze sicher nicht erfüllt ist. Auswertbar sind
  Hinweise (immer wahr), „Format: ZZZ = +00", der Formatcode im selben Segment ([209]/[44]),
  die Art der ID in LOC+172 (Markt- oder Messlokation, [119]/[38]) und die vorhandenen
  Segmentprüfungen. Damit greifen 33 der 35; offen bleibt nur IFTSTA 21010 (Rolle des
  Empfängers in NAD+MR, nicht aus der Nachricht ablesbar). UTILMD 55018 DTM+Z10
  (`X ([UB1] ∧ [88] ∧ [209]) ⊻ [272]`): [158]/[272] sind „Code 106 im selben Segment"
  und waren damit schon auswertbar; neu ist [88] „Wert muss identisch mit DE2380 aus dem
  SG4 DTM+157" — gesucht im selben Vorgang (zwischen den IDE), bei Abweichung eigener
  Befund „Wert muss identisch mit DTM+157 des Vorgangs sein [88]". Harness: Die Bedingungstexte kamen in den
  Node-Tests nicht an (falsche Variable, `sandbox.EdiBedingungen` statt
  `window.EdiBedingungen`) — korrigiert; Ergebnisse der Regression unverändert.

- **06.12.2026** – **Browser-Tests unabhängig von der Zeitzone; Testeingaben UB-konform.**
  `test_antwortketten.js` füllte Zeitpunktfelder mit 10:30 Uhr — seit der UB-Prüfung zu
  Recht rot (Prozesstermine sind Tagesbeginn); jetzt 00:00 Uhr. `test_umbau.js` rechnete
  den erwarteten „Folgetag 00:00" in der Zeitzone des Node-Prozesses, die Seite in der des
  Browsers — unter Windows mit `$env:TZ="UTC"` liefen beide auseinander. Beide Tests legen
  den Browser jetzt auf Europe/Berlin fest, die Erwartung wird in deutscher Zeit berechnet.

- **06.12.2026** – **Testumgebung unter Windows: Format/Sparte aus dem Pfad.** Der Harness
  (`_engine/tests/harness.js`) las Formatstand, Format und Sparte mit „/"-Mustern aus dem
  Zielpfad. Unter Windows trennt `path.join` mit „\\" — Format und Sparte blieben leer, und
  der Validator prüfte in den Node-Tests ohne MIG- und STS-Struktur. Sichtbar wurde das nur an
  `test_sts_aufbau.js` (falscher STS-Aufbau nicht gemeldet). Der Pfad wird jetzt vor der
  Auswertung normalisiert; die Masken im Browser waren nicht betroffen.

- **06.12.2026** – **Speichern: typografische Apostrophe werden freigestellt.** Die Wandlung
  nach ISO 8859-1 (`_engine/nachricht-speichern.js`) machte aus „’", „‘" und „‚" ein rohes
  „'" — das EDIFACT-Segmentende. Ein Freitext wie „Müller’s Anschluss" erzeugte so in der
  gespeicherten Datei ein zusätzliches Segment, der Rest der Nachricht war verschoben, im
  Editor war nichts zu sehen. Jetzt „?'". Das Freistellungszeichen „?" entstand schon
  bisher nie als Ersatzzeichen (offener Punkt aus dem Ablehnungs-Abgleich damit erledigt).
  Neu `scripts/test_zeichensatz.js` (ohne Browser, in der schnellen Regression).

- **06.12.2026** – **conuti-Testsammlung nicht mehr als Referenz.** Die Dateien aus
  conuti-gmbh/maco-edi-testfiles sind in Teilen fehlerhaft oder nicht auf dem aktuellen
  Formatstand; sie werden nicht mehr zur Bewertung von Validator oder Extraktion
  herangezogen (`docs/REFERENZNACHRICHTEN.md`). Maßstab bleiben die BDEW-Dokumente und
  echte Marktnachrichten.

- **06.12.2026** – **SEQ-Bindung in Validator und Generator; Referenzbefunde vollständig belegt.**
  Validator: CCI/CAV/QTY … einer SG9/SG10 werden der SEQ zugeordnet, unter der sie stehen
  (Block aus der Instanzreihenfolge der `_form-meta.js`, die dem AHB folgt). Falsch
  geschachtelte Segmente heißen jetzt „unter SEQ+Z27 sieht der AHB … nicht vor" statt einer
  irreführenden „Pflichtangabe fehlt" (conuti 55043/55168/55169); ein Fehlalarm fällt weg
  (`CCI+Z05'` unter SEQ+Z38 Referenzprofil, 55628/55634 — die Erstbewertung „Nachricht" war
  falsch). Neu erkannt: 55035/55060 nutzen den S2.1-Aufbau (Z63/ZH8/Z64 gehören in S2.2
  unter SEQ+ZH9). Generator: Unterdrückt die Maske eine SEQ, entfallen auch deren
  Gruppensegmente (vorher z. B. `CCI+++ZB3` unter der falschen SEQ, SG8-Referenzen ohne SEQ);
  Golden-Snapshots UTILMD angepasst (nur entfallene Segmente), Selbstvalidierung Strom
  111 → 75 dokumentierte Befunde. Referenzsuite nennt bei unbekannter UNH-Version die
  hinterlegten Versionen. Alle conuti-Befunde mit Einzelbeleg in
  `docs/REFERENZNACHRICHTEN.md`. Neu `scripts/test_seq_bindung.js`.

- **06.12.2026** – **Validator prüft die Tagesgrenzen UB1/UB2/UB3.** Prozessuale Termine
  (Allgemeine Festlegungen Kap. 3.8) müssen der Tagesbeginn gesetzlicher deutscher Zeit
  sein: Strom 00:00 (UTC 2200 MESZ / 2300 MEZ), Gas 06:00 (0400/0500), UB3 je nach Sparte.
  Der Generator hielt das schon ein, der Validator prüfte es nicht. Geprüft wird, wenn die
  UB-Bedingung an erster Stelle des DE-2380-Ausdrucks steht (1 185 Fundstellen); in
  Alternativen mit ⊻/∨ (35 Fälle) nicht. MESZ nach der gesetzlichen Regel (letzter
  Sonntag März/Oktober, 01:00 UTC). Neu `scripts/test_ub_zeitpunkt.js` (in der Regression).
  Referenzlauf conuti: 9 (FV2604) bzw. 6 (FV2610) neue Befunde, alle fachlich berechtigt —
  ORDERS 17001/17002 mit 2200 nach der Zeitumstellung am 25.10. (richtig 2300), ORDRSP
  19003/19004 (12:31) und 19006 (06:09 UTC) ohne Tagesgrenze, UTILMD Gas 44016 Vertragsende
  mit der Strom-Tagesgrenze 2300 statt 0500. Anregung aus dokumentation.macoapp.de
  (UB1-Formel `([931] ∧ [932] [490]) ⊻ ([931] ∧ [933] [491])`).

- **06.12.2026** – **Formatwache beobachtet Codelisten und Allgemeine Festlegungen; abgeleitete
  Daten in der Pipeline.** `werkzeuge/mako_wache.py` ordnet jetzt auch PDF-Dokumente ein
  (Familie/Linie je Dateiendung, damit eine Codeliste als PDF nicht mit einem gleichnamigen
  DOCX verwechselt wird) und übernimmt Korrekturen unter dem vorhandenen Namensschema;
  `quellen.lock.json` um 10 Codelisten und 2 Fassungen der Allgemeinen Festlegungen ergänzt
  (158 → 170 Einträge, `pruefen` gegen die Plattform: 0/0/0). Bei den Allgemeinen
  Festlegungen weist der Pull Request auf die Handprüfung von `af-regeln.js` hin.
  `scripts/codelisten_extractor.py` liest die jüngste Fassung je Liste aus
  `wdb/…/regelwerk/codelisten/` und erzeugt die Textfassung selbst (`pdftotext -layout`);
  Ausgabe jetzt stabil sortiert. Neue Pipeline-Schritte: `codelisten`, `aperak_ahb`,
  `contrl_ahb`, `contrl_fehlercodes`, `antwort_mappings`. `lies_aperak_ahb.py` scheiterte
  am Layout des AHB APERAK 1.1 (FV2610, 12148) — liest jetzt je Formatstand (Codes und
  Bedingungen aus der Formularstruktur, Pflicht-Ortsangaben aus dem Fließtext);
  `aperak-ahb.js` führt `aperakAhbStaende`, `aperakFehlertext(code, stand)` und
  `aperakBrauchtOrtsangabe(code, stand)` (ohne Stand: jüngster). Der Ablehnungs-Abgleich
  bestimmt den Stand der APERAK aus dem UNH. CONTRL-Leser wählen die Fassung nach fileId
  statt nach Dateiname. `baue_antwort_mappings.py` liest die Anwendungsübersicht aus der
  Wissensdatenbank (jüngste Fassung) — mit 4.0 (12350) korrigiert sich ein Tippfehler im
  Label „Ablehnung EOG Anmeldung (UTILMD 55015)“. Nulllauf lokal: keine weiteren
  Abweichungen; Regression grün; Referenzlauf conuti unverändert.

- **06.12.2026** – **Änderungen vom 19.11.2026 vollständig geprüft; Codelisten nachgezogen.**
  Codeliste der Artikelnummern 5.6 und der Konfigurationen 1.4 auf die Fassungen vom
  19.11.2026 (PDF 12340/12342). Dabei zwei Lesefehler in `scripts/codelisten_extractor.py`
  behoben: (1) Artikel-IDs mit direkt angehängter Fußnotenziffer („4-02-0-01216“) wurden
  übersprungen — schon in der alten Fassung fehlten so 32 IDs, in der neuen hätte der
  Validator u. a. die iMS-Codes als unbekannt (Fehler) gemeldet; (2) über zwei Zeilen
  umbrochene Produkt-Codes („9991 00000“ / „204 0“) fehlten seit 1.3c (27 bzw. 35 Codes).
  Neu: Artikel-IDs 271 → 317 (u. a. 4-02-0-025…028, 4-03-0-016…019, Änd-ID 27455),
  Konfigurationen FV2610 230 → 264, FV2604 213 → 240. Referenzlauf conuti: Hinweise
  „nicht in den hinterlegten Codelisten“ 36 → 4 (FV2604) bzw. 32 → 7 (FV2610), Fehler
  unverändert. Übrige offene Änd-IDs geprüft: 27786 (LOC+Z20 DE3224 in 55693/55694
  entfallen) und 70387 (Nutzungsmöglichkeit Ende 01.10.2027, 97 Codes) waren mit
  Formularstruktur bzw. EBD-Kette schon umgesetzt; 27498/27500/27502/27562/27776 ohne eigene
  Datenwirkung bzw. über 27499/27501 und die Anwendungsübersicht abgebildet. Alle 22
  Änderungen vom 19.11. im Dokumentenstand als eingearbeitet markiert. Regression grün.

- **06.12.2026** – **AGR: kein unvollständiges `AGR+9'` mehr.** UTILMD 55042/44042
  (Anmeldung MSB), Abschnitt „Beauftragung oder Beendigung liegt vor" (Kann): DE7431 „9"
  steht immer fest, die Aussage trägt DE7433 — Z04 „Vertrag zwischen AN und MSB" oder Z06
  „Vertragsbeendigung liegt vor". Eine Vorbelegung träfe eine fachliche Aussage, die
  niemand gewählt hat; daher keine. Ohne gewählten DE7433 entfällt das Segment jetzt,
  statt als `AGR+9'` ohne den von der MIG geforderten DE7433 erzeugt zu werden; wäre es
  Muss, käme ein Fehler „Vereinbarungsart wählen". Golden: 55042/44042 in FV2604/FV2610
  ohne `AGR+9'` (UNT 10 → 9). Regression grün, Referenzlauf conuti unverändert.

- **05.12.2026** – **EBD-Kette automatisch (`werkzeuge/ebd_kette.py`, Pipeline-Schritt
  `ebd_kette`).** Bisher von Hand und bei E_0406/E_0407 stundenlang hängend. Ursache war
  nicht ebdamame, sondern die Wegesuche in `ebd_docx_leser.py`: Sie zählte alle Wege durch
  den Baum auf und suchte auch nach Erreichen der Obergrenze weiter (exponentiell). Neu:
  notwendige Antworten je Code über Kanten-Entfernung (linear, exakt). Die Kette liest
  blockweise in eigenen Prozessen (~3 min für 362 Schlüssel), nur wenn eine neuere
  EBD-DOCX im Spiegel liegt. Erster Lauf: FV2610 von EBD 4.3 (01.10.2026, fileId 12141)
  auf die Fassung vom 19.11.2026 (12370) — damit auch die Korrektur vom 23.06.2026.
  251 Bäume gelesen (E_0406 jetzt mit 124 Codes aus der DOCX), 99 Codelisten-Kapitel
  übernommen. 89 Hinweistexte geändert (u. a. „Nutzungsmöglichkeit Ende" 01.04.2027 →
  01.10.2027), E_0264 A96 Cluster Zustimmung → Ablehnung, E_0595 Schritt 90 (+ spezifische
  Arbeit, Änd-ID 70411), E_0622 Schritt 630; 9 Antwortcodes mit jetzt exakten
  Pflichtantworten (vorher wegen >400 Wegen unbeschränkt). Regression grün,
  Referenzlauf conuti unverändert. Formatwache: `pip install ebdamame` im Workflow nötig.

- **05.12.2026** – **AHB/EBD: jüngste Fassung = höchste fileId.** `extrahiere_alle.py` und
  `ebd_docx_leser.py` wählten nach dem Stand-Datum im Dateinamen und übersahen
  Fehlerkorrekturen, die vor Gültigkeitsbeginn erscheinen (ihr Stand-Datum ist älter als
  das der Originalfassung). Jetzt gilt dieselbe Regel wie für die MIG (`spiegel.py`).
  Neu gelesen: FV2604 APERAK 1.0 (Stand 30.09.2025), IFTSTA 2.0h (23.06.2025), MSCONS
  3.1g (02.03.2026), ORDRSP 1.1a (27.03.2026), PARTIN 1.0f (02.03.2026), UTILMD G1.1
  (27.03.2026); FV2610 REQOTE 1.2 (29.06.2026). Wirkung in der Formularstruktur:
  UTILMD Gas FV2604 (Bezeichnungen und Bedingungen vollständiger, Abschnittsnamen ohne
  Seitenumbruch-Bruchstücke), IFTSTA 21029 (Aufbau laut Korrektur), MSCONS 13008/13018
  (Ausdrücke), PARTIN (Gruppenstatus „Kann" der SG RFF), REQOTE (ein Ausdruck). Golden
  unverändert, Regression grün, Referenzlauf conuti unverändert. Dokumentenstand für
  FV2604 und REQOTE auf die gelesenen Fassungen nachgeführt; INSRPT MIG 1.1a zeigt auf die PDF der außerordentlichen Veröffentlichung vom 26.07.2024 (9352), die zur gelesenen DOCX 9355 gehört.

- **05.12.2026** – **Bedingungstexte: geänderter Wortlaut wird übernommen.**
  `werkzeuge/ergaenze_bedingungstexte.py` ergänzte bisher nur fehlende Bedingungen; ein
  geänderter Wortlaut (Fehlerkorrektur, z. B. UTILMD [292], Änd-ID 27785) kam nie im
  Katalog an. Neu (Schritt 3): Weicht der AHB-Text wesentlich ab, steht er im Block
  „Aktualisierung aus der AHB-Extraktion“ am Ende der `_bedingungen.js`; der Block wird bei
  jedem Lauf neu geschrieben, Art und Prüflogik bleiben. Dazu liest das Werkzeug die
  Bedingungszellen sauberer: Eine neue Bedingung beginnt nur am Zeilenanfang (bzw. nach
  einem Satzende), nicht bei jedem „[nn]“ im Text — vorher wurde aus „Bedingungen [266] ∧
  [479] an der …“ eine falsche Bedingung [479]; bei mehreren Fassungen gewinnt die häufigste.
  Erster Lauf: 221 Texte in 25 Ordnern, überwiegend Reparaturen alter PDF-Lesefehler
  (eingestreute Ausdrücke wie „∧ [2061]“, angehängte „X“, „Text im AHB nicht gefunden“ bei
  PRICAT) und Korrekturfassungen. Liste: `docs/BEDINGUNGSTEXTE_AKTUALISIERUNG_20261205.md`.
  Regression grün, Referenzlauf conuti unverändert.

- **05.12.2026** – **Dokumentenstand nachgeführt (Einstiegsseite).**
  `_engine/daten/dokumentenstand.js` nennt für FV2610 jetzt die verarbeiteten Fassungen
  vom 19.11.2026: UTILMD AHB Strom 2.2 (PDF 12361), MIG S2.2 (12366), AHB Gas 1.2 (12357),
  MIG G1.2 (12363), MSCONS AHB 3.2 (12344), ORDERS AHB 1.1b (12346), QUOTES AHB 1.1a
  (12351), QUOTES MIG 1.3c (12354). CONTRL/INSRPT verweisen auf die PDF der außerordentlichen
  Veröffentlichung, die auch gelesen wird; UTILTS MIG 1.1e auf die Fassung vom 13.12.2024.
  Änderungen 27499, 27501 (UTILMD Gas DTM+752), 27531 (ORDERS 17011) und 27785 ([292]) als
  eingearbeitet markiert — sie kamen mit dem Neubau der Formularstruktur. Offen: REQOTE AHB
  1.2 Korrektur 29.06.2026 (PDF 12261) wird wegen der Auswahlregel nach Stand-Datum noch
  nicht gelesen; `_bedingungen.js` führt bei [292] den alten Wortlaut.

- **05.12.2026** – **IMD: Freitext DE7008 und Beschreibungsformat DE7077.** Befund aus
  dem Referenzlauf conuti (PRICAT 27002): `IMD+F++:::Einbau kME / rLM` meldete der
  Validator als „Wert an Komponente 4 ohne beschriebenes Datenelement" — der Decoder
  kannte DE7008 (4. Komponente von C273) nicht. Der Generator schrieb `IMD++<7081>+<7009>'`
  und ließ DE7077 und den Freitext weg. Beides ergänzt. Regression grün (Golden betrifft
  nur UTILMD; IMD-Formate laufen in der vollen Browser-Regression).

- **05.12.2026** – **Validator: NAD+MS/MR mehrfach, wenn das AHB es vorsieht.** Befund
  aus dem Referenzlauf conuti (INSRPT 23001): Das AHB führt neben der MP-ID des Absenders
  (SG2) den „Ansprechpartner beim Nachrichtenabsender" erneut als NAD+MS (SG5, Muss); der
  Validator meldete das zweite NAD+MS als Verstoß gegen die Allg. Festlegungen. Jetzt
  sind so viele NAD+MS/MR zulässig, wie das AHB der Prüf-ID führt (mindestens eins).
  Ein Duplikat in UTILMD wird weiter gemeldet. Regression grün.

- **05.12.2026** – **Validator: STS-Code gegen die referenzierte Codeliste bzw. das
  EBD prüfen.** Befund aus dem Referenzlauf conuti: `STS+Z10+Z13+Z66:S_0057` (IFTSTA
  21011) und `STS+Z15+Z13+A99:E_0286` (21025/21027) wurden als „Code nicht vorgesehen"
  gemeldet, weil der Validator nur die Beispielcodes aus dem MIG kannte (E17/ZI1/ZI2 bzw.
  Z74/Z75). Steht der Code in der Liste, auf die DE1131 verweist (Codeliste S_0057:
  Z66; EBD E_0286: A01/A02/A03/A99), ist er jetzt zulässig. Referenzlauf FV2604:
  20 → 17 Fehler-Befunde. Regression grün.

- **05.12.2026** – **Validator: Pflicht-DE darf fehlen, wenn der gewählte Code es so
  verlangt.** Befund aus dem Referenzlauf conuti (IFTSTA 21025/21027): Zu
  `STS+Z15+Z13+Z74` („kein Zugang") verlangte der Validator die EBD-Nummer E_0286
  (DE1131, im AHB „X"). Z74/Z75 gelten aber laut [103] gerade „wenn in diesem STS DE1131
  nicht vorhanden"; E_0286 gehört nur zu den Prüfschritt-Codes ([153]). Neu: Bezieht sich
  die Bedingung des im Segment gewählten Codes auf „DE<n> nicht vorhanden", wird das
  Fehlen von DE<n> nicht gemeldet. Referenzlauf FV2604: 24 → 20 Fehler-Befunde.
  Regression grün.

- **05.12.2026** – **AGR: Vereinbarungsart-Code (DE7433) richtig gelesen und geschrieben.**
  Befund aus dem Referenzlauf conuti (UTILMD 55042, Gas 44042): Der Validator las DE7433
  an der Position von DE7431 und meldete an korrektem `AGR+9:Z04` „DE7433 '9' nicht
  zulässig". Der Generator schrieb nur einen Code (`AGR+9'`); ein im Formular gewählter
  Code Z04/Z06 ging verloren. Jetzt C543 = 7431:7433 in beiden Richtungen. Golden
  unverändert (DE7433 ist dort nicht vorbelegt). Regression grün.

- **05.12.2026** – **Validator: jede Segmentgruppe ist ein eigener Block.** Der
  AHB-Validator fasste aufeinanderfolgende Gruppen gleicher Nummer zu einem Block
  zusammen (z. B. SG8 SEQ+Z02 und SG8 SEQ+Z15 „Tranche"). War eine davon in der
  Nachricht, galten die Muss-Segmente aller als verlangt — Fehlalarme wie „Fehlendes
  Muss-Segment RFF+Z20" ohne Tranche. Jetzt beginnt ein Block auch bei jedem Segment mit
  eigenem Gruppenstatus. Referenzlauf conuti: Fehler-Befunde FV2604 44 → 25, FV2610
  48 → 35; Selbstvalidierung UTILMD 130/105/130/107 → 103/89/103/90 Befunde. Regression grün.

- **05.12.2026** – **Referenz-Testsuite mit öffentlichen Testnachrichten.**
  `scripts/referenz_validierung.js` ersetzt die Platzhalter `{{date}}`/`{{time}}` im UNB,
  wie sie die Testsammlung conuti-gmbh/maco-edi-testfiles verwendet (sonst ein
  Formatfehler je Datei). Ablage und Aufruf in `docs/REFERENZNACHRICHTEN.md`. Erster Lauf:
  FV2604 483 von 516 erkannten Nachrichten fehlerfrei, FV2610 346 von 372.

- **05.12.2026** – **Formularstruktur wieder automatisch aus den AHB.**
  `werkzeuge/baue_form_meta.py` suchte seit dem Feldauswahl-Umbau Einzeldateien `<PID>.js`,
  fand keine und baute nichts — AHB-Korrekturen an Status, Codes und Bedingungen kamen nie
  im Formular an. Jetzt liest es die Prüf-IDs aus der vorhandenen `_form-meta.js`
  (965 Prüf-IDs in 36 Ordnern); Prüf-IDs ohne AHB-Daten behalten ihren Eintrag, neue werden
  gemeldet. AHB-Ausdrücke und Bezeichnungen werden von Zeilenumbrüchen/Doppel-Leerzeichen
  bereinigt. `extrahiere_alle.py` liest jedes Dokument in einem eigenen Prozess (vorher
  > 6 GB Speicher, Abbruch auf 8-GB-Rechnern; jetzt Spitze ≈ 2,4 GB bei UTILMD Strom).
  `tabs_ahb_reader.py`: über den Zeilenumbruch getrennter Code („E_028" + „6") wird
  zusammengesetzt (IFTSTA 2.0h, 21025/21027). Ergebnis des ersten Laufs: FV2610 übernimmt
  die Fehlerkorrekturen vom 19.11.2026 (UTILMD S2.2/G1.2, ORDERS 1.1b, QUOTES 1.1a);
  UTILMD Strom FV2610 verliert dabei 53 Bruchstück-Instanzen aus Seitenumbrüchen
  (z. B. „Muss [131] ⊻" + „[401]" als zwei Segmente) und erhält [2061] u. a. zurück.
  Golden: 6 UTILMD-Gas-Prüf-IDs (SG6 RFF+Z19 laut G1.2 vom 19.11. von 44113/44140/44142
  nach 44159/44166/44167 verschoben). Smoke-Regression grün.

- **05.12.2026** – **MIG-Leser lesen die jüngste Fassung aus dem Spiegel.** Neu ist
  `werkzeuge/spiegel.py`: ein gemeinsamer Ort für „welche Fassung gilt?" — Regel: höchste
  fileId im Ordner `eem/edi_energy_de/FV…` (nicht das Stand-Datum: Fehlerkorrekturen, die
  vor Gültigkeitsbeginn erscheinen, tragen ein älteres Stand-Datum als das Original).
  `scripts/mig_formate_extractor.py` (bisher feste Pfade auf `mirror/` und `fv2610-migs/`,
  die es seit dem Umzug nicht mehr gibt) und `werkzeuge/lies_nad_aufbau.py` nutzen die
  Regel und laufen jetzt in `pipeline.py` mit; `lies_sts_struktur.py` ebenso. Ergebnis:
  `mig-formate.js` und `nad-aufbau.js` inhaltlich unverändert (nur Quellnamen; FV2610 liest
  jetzt QUOTES/UTILMD Strom/Gas vom 19.11.2026), `sts-struktur.js` mit den
  Korrekturfassungen UTILMD G1.1 (12022: neuer Code ZZD „Übergangsversorgung") und UTILTS
  1.1e (11171: Codes der STS-Segmente jetzt vollständig statt als Name gelesen).
  Smoke-Regression grün.

- **04.12.2026** – **Formatwache: neue BDEW-Fassungen automatisch erkennen und
  übernehmen.** Neu sind `werkzeuge/mako_wache.py` und `.github/workflows/format-wache.yml`.
  Der Workflow gleicht täglich die Plattform gegen das neue Spiegel-Lock
  (`werkzeuge/quellen.lock.json`) ab. Bei einer **Fehlerkorrektur** baut er den Spiegel im
  Runner nach, übernimmt die neue Fassung, fährt Pipeline, Golden-Update und Smoke und legt
  einen Pull Request an, mit Änd-IDs und Golden-Abweichungen je Prüf-ID. Bei einer **neuen
  Version** legt er ein Issue an. `saeubere_beschreibungen.py` und `baue_prozessketten.py`
  lesen die jüngste Anwendungsübersicht je Version statt der festen fileIds 12258/12260.
  Einrichtung und offene Lücken (EBD-Kette, MIG-Leser): `docs/AUTOMATISCHE_AKTUALISIERUNG.md`.

- **03.12.2026** – **Konsolidierung der Reihe nach durchgearbeitet: 8 von 22 Änd-IDs
  eingearbeitet.** Fortsetzung über die übrigen Dokumente. Vorab die Machbarkeit geprüft:
  Der projekteigene `nested_ahb_reader` trägt **alle vier** AHB-Korrekturfassungen, und die
  Prüf-ID-Zahlen stimmen genau (Strom 189, Gas 89, ORDERS 44, MSCONS 25, QUOTES 5) —
  deutlich mehr als das Patch-README für kohlrahbi erwarten lässt. Nachgezogen:
  Bedingungstexte in UTILMD Gas (10, davon **6 Versatzfehler**), QUOTES (15) und ORDERS (2);
  die iMS-Codes **MRL, Z44, Z45** auch in QUOTES Prüf-ID 15001 (SG28 CAV); und der von
  Änd-ID 27777 gestrichene Prozessschritt „Gasbeschaffenheit MSBN an MSBA" (Prüf-ID 13007)
  aus `prozessketten.js`.
  **Der Versatzfehler ist ein UTILMD-Problem:** Strom 40, Gas 6, QUOTES/ORDERS/MSCONS 0 —
  er stammt aus der eigenen PDF-Klartext-Strecke, nicht aus den Dokumenten; die mit
  kohlrahbi extrahierten Bedingungen sind in Ordnung.
  Zwei Werkzeuge verallgemeinert: die Plausibilitätsschwelle ist jetzt **relativ** zum
  Bestand (sie war auf Strom geeicht und liess Gas zu Unrecht abbrechen), und
  `_bedingungen.js` wird in **beiden** Aufbauformen gelesen und geschrieben (UTILMD
  `"215": "…"` gegen kohlrahbi `"8": { text: …, art: … }`).
  Neu: `werkzeuge/entferne_prozessschritt.py`. Anders als bei Codes wird hier entfernt —
  ein angebotener Schritt, den der Prozess nicht kennt, führt zu einer zurückgewiesenen
  Nachricht; Stehenlassen ist das Risiko.
  **Bewusst nicht angefasst**, mit Befund: UTILMD Gas 27498–27501 (der Leser verliert bei
  Prüf-ID 44140 zwei SG6-Instanzen — Extraktionslücke wahrscheinlicher als doppelte
  Streichung), sowie 27785/27786, 27502/27562, 27531, 27776, 27782, 27455ff und die
  EBD-Änderungen; Gründe je Eintrag in Protokoll 86.6. Ein dafür gebautes Werkzeug zur
  Ausdrucksebene wurde **verworfen**: Es meldete 12258 Abweichungen, weil mein Zeilenmodell
  das Datenelement der Vorzeile mitschleppte — Rauschen statt Information, dieselbe Falle
  wie beim ersten Bedingungsvergleich.
  Golden alle vier Ziele unverändert, Prüf-ID-Konsistenz 0 Befunde, volle Regression grün.
  → Protokoll Abschnitt 86.


- **03.12.2026** – **iMS-Codes in die Prüfgrundlage übernommen: MRL, Z44, Z45.**
  Auf die Frage, ob die Konsolidierung vom 19.11.2026 schon im Coding steckt: Sie steckte
  es nicht — von 22 verfolgten Änd-IDs war genau eine eingearbeitet, und `MRL` kam in der
  UTILMD-Strom-Prüfgrundlage **0 mal** vor (`MME` 15 mal), der neue Zählertyp war im
  Formular also nicht auswählbar. Jetzt ergänzt: **MRL** (SG10 CAV DE7111 Zählertyp,
  Ausdruck `X [600]`, 15 Prüf-IDs), **Z44** „Zähler mit CLS-Modul" und **Z45** „Zähler mit
  LMN-Modul" (DE7110, `X [400]`, je 12 Prüf-IDs) — 39 Nennungen — samt den beiden
  Bedingungen, die es bis dahin nur im Dokument gab: **[400]** (Z44/Z45 nur bei Zählertyp
  MRL) und **[600]** (MRL ist **vorausdatiert** und erst ab `DTM+137 ≥ 202703312200+00`,
  also ab 01.04.2027, anzuwenden). Damit schliesst sich der Kreis zu Abschnitt 84, wo [400]
  und [600] als „nur im Dokument" auffielen.
  Zwei Entscheidungen im neuen Werkzeug `werkzeuge/ergaenze_codes.py`: Es hängt Codes **an**
  statt sie einzusortieren (die Reihenfolge bestimmt die Vorbelegung — Golden 189 Prüf-IDen
  unverändert), und es **entfernt grundsätzlich nichts**, weil das Risiko einseitig ist: Ein
  überzähliger Code wird nur angeboten, ein zu Unrecht entfernter nimmt eine gültige Angabe
  weg. Konkreter Fall: Z64 (Kraft/Licht) fehlte in der Extraktion an sieben Stellen, steht
  aber im Dokument an sechs anderen — kein Wegfall, sondern eine Zuordnungsfrage.
  Beim Vergleich war der **Abschnitt** entscheidend: SG10 CAV 7111 trägt je Abschnitt
  verschiedene Wertemengen (Zählertyp, Verbrauchsart, Verwendungszweck); ohne ihn meldete der
  erste Durchgang 49 fehlende und 28 überzählige Codes, mit ihm 39 und 7.
  `dokumentenstand.js` führt 27452/27453/27454 jetzt als eingearbeitet (4 von 22). Volle
  Regression grün.
  → Protokoll Abschnitt 85.


- **01.12.2026** – **Erste Übernahme der Konsolidierung: Bedingungstexte UTILMD AHB
  Strom 2.2 — und 40 Versatzfehler in der Datenbasis gefunden.** Gesucht war eine Bedingung
  (Änd-ID 27545, [215]), gefunden wurden **82 abweichende Texte von 614**, der größere Teil
  Fehler der bisherigen PDF-Klartext-Strecke. Schwerster Posten: ein **Versatz um eins** —
  bei **40** Bedingungen trug die Datenbasis den Text einer anderen, meist der
  vorhergehenden Nummer ([3] den von [2], [13] den von [12], [53] den von [52] …), also
  zeigte die Hilfe im Programm dort die falsche Bedingung an. Dazu 6 abgeschnittene und 34
  Schreibweisen. Nachgezogen wurden **81 Texte** mit dem neuen Nachbearbeitungsskript
  `werkzeuge/ziehe_bedingungstexte_nach.py`, das nur beweisbare Fälle ersetzt. Vier
  Abweichungen blieben bewusst stehen, weil die DOCX dort Wörter umbricht — beide Quellen
  haben Fehler, in verschiedene Richtungen, deshalb gewinnt bei Orthografie nicht die
  Quelle, sondern der sauberere Text (datengetriebene Wortnaht-Reparatur wie im Vorbild
  `extract_bedingungen.py`; echte Artefakte 32 → 8 über die Datei, 24 → 0 in den geänderten
  Texten). Unangetastet: 26 offene Fälle und die 3 Bedingungen mit Prüflogik-Overlay.
  **[215]** lautet jetzt `CAV+MME/ MRL` statt `CAV+MME` und ist als `eingearbeitet`
  geführt; da [215] kein Overlay trägt, ist die Änderung auf der modellierten Ebene
  vollständig. Nachweis: Golden 189 Prüf-IDs **unverändert** (die Texte sind Anzeigeschicht),
  2965 Bedingungsverweise weiterhin mit Klartext, 614 Texte und 20 Overlay-Einträge erhalten.
  Nebenbefund: kohlrahbi 1.13.0 liest beide Fassungen nicht — das projekteigene
  `nested_ahb_reader.py` schon, aber nur die Korrekturfassung; die Fassungen eines Dokuments
  haben verschiedene Tabellenlayouts.
  → Protokoll Abschnitt 84.


- **01.12.2026** – **Zwei Werkzeuge gegen die Komplexität statt eines Architekturschnitts.**
  Zur Erwägung, das Projekt in Einzel-Tools je Nachrichtentyp zu zerlegen: Dagegen sprach,
  dass die Änderungseinheiten des BDEW quer zu den Nachrichtentypen schneiden (die
  Konsolidierung vom 19.11.2026 läuft in drei Strängen über je mehrere Typen, während die
  folgenschwerste Einzeländerung mit 172 von 189 Prüf-IDs *innerhalb* eines Typs breit
  ist), dass sich die Konstellation nicht zerlegt (EBD, Codelisten und
  Anwendungsübersicht sind konstruktiv typübergreifend) und dass die geteilte Schicht mit
  5,4 MB größer ist als die typgebundene — `prozessketten.js` allein 3,4 MB über 11 Typen.
  Umgesetzt wurden dafür die beiden Werkzeuge, die den eigentlichen Druck nehmen:
  **`werkzeuge/lies_aenderungshistorie.py`** liest die Änderungshistorie konsolidierter
  Lesefassungen (DOCX und XLSX) und gibt Änd-ID, Ort, Bisher/Neu, Grund und Status als
  Tabelle, JSON oder fertige Einträge für `dokumentenstand.js aenderungen[]` aus — mit
  `--stand` gegen die Falle, dass manche Historien kumulativ und andere Delta sind;
  Selbsttest ohne BDEW-Dokumente, und die Gegenprobe an den echten Dokumenten
  reproduziert die Handauswertung zeichengenau (53 Änd-IDs über 12 Dokumente).
  **`scripts/regression_alle.js --typ`** fährt nur, was einen Nachrichtentyp berührt:
  MSCONS 12 statt 42 Läufe (rund 4 statt 11 Minuten), mit `--schnell` 5 Läufe in unter
  einer Sekunde. Die Auswahl ist eine Heuristik über den Testquelltext, deshalb heißt der
  Abschluss bewusst „TEILREGRESSION“ samt dem Hinweis, dass das keine Liefergrundlage ist.
  → Protokoll Abschnitt 83.


- **01.12.2026** – **Zeitbombe in der Regression entschärft.**
  `scripts/test_zeitscheiben.js` schlug fehl, ohne dass sich am Programm etwas geändert
  hatte: Der Test setzt voraus, dass der Lieferbeginn der Quellnachricht (01.10.2026) in
  der Zukunft liegt — die erste Zeitscheibe läuft von heute bis zum Lieferbeginn, die
  zweite ab dem Lieferbeginn. Seit dem 01.10.2026 liegt er in der Vergangenheit, also
  erzeugt die Engine zu Recht nur noch eine Scheibe. Nachgewiesen durch Gegenprobe:
  echtes Datum 10/12, mit `ctx.clock.setFixedTime('2026-08-13')` 12/12. Das Programm ist
  richtig, der Test hatte eine Annahme eingebacken, die die Zeit entwertet hat. Behoben
  durch feste Uhr im Browser-Kontext, mit Begründung im Test; Datum bewusst vor dem
  Formatstandwechsel, damit beide Zuständigkeiten geprüft bleiben. Als Muster geprüft:
  Keiner der 19 Browser-Tests hatte eine feste Uhr, obwohl die Node-Tests ihr „jetzt"
  über `harness.js`/`fixedNow` längst binden. Gegenprobe mit einer Uhr im Juni 2027
  zeigt **`test_folgenachrichten`** als nächste Zeitbombe (heute grün, bricht nach dem
  01.04.2027) — bewusst nicht mitbehoben, Empfehlung in Protokoll 82.4. Kein
  Produktfehler: `_engine/stand.js` liefert auch 2027 korrekt 202610.
  → Protokoll Abschnitt 82.


- **01.12.2026** – **Konsolidierung vom 19.11.2026 inhaltlich aufgelöst: 53 Änd-IDs,
  drei Sachstränge.** Nachdem die Dokumente bereitstanden (Drive-Ablage, dann
  Ordnerfreigabe auf dem Rechner des Auftraggebers), sind die Änderungshistorien aller
  zwölf betroffenen Dokumente ausgewertet. **Folgenschwerste Änderung: Änd-ID 27545**
  (UTILMD AHB Strom 2.2, „Alle Anwendungsfälle mit [215]") — das Smart-Meter-Gateway
  ist auch bei intelligentem Lastgangzähler nach MsbG anzugeben; [215] gilt in unserer
  Datenbasis bisher nur für mME und steuert Felder in **172 der 189 Prüf-IDs**. Die
  drei Stränge: iMS-Rollout für größere Energiemengen (neue Zählertyp-Codes in UTILMD,
  QUOTES, Codeliste Artikelnummern — und Begrenzung der bisherigen Codes auf mME in der
  Niederspannung), Smart-Meter-Gateway jenseits der mME (27545, 27562), sowie WiM/GeLi
  Gas (der MSB gibt den Ableseturnus vor, 27498–27502, Anwendungsfälle 44140 und 44168;
  MSCONS ergänzt den Austausch zwischen zwei MSB, 27776, während die Anwendungsübersicht
  die Gasbeschaffenheit zwischen MSB streicht, 27777). Das EBD ist mit 28 Änd-IDs der
  größte Posten, davon aber **26 redaktionell**; sachlich nur 70411 (E_0595) und 70387 —
  eine Änderung der letzten Konsultation, die nicht umgesetzt wurde und per
  Fehlerkorrektur nachkommt. **Prüf-ID-Frage beantwortet:** Die Anwendungsübersicht 4.0
  führt 483 statt 482 verschiedene Prüf-IDs, der Zugewinn (44170) stammt aber aus der
  Korrektur vom 29.06.2026; die neue Korrektur ändert den Bestand nicht, sie streicht
  nur eine von fünf Zeilen der Prüf-ID 13007. Gegenprobe: alle betroffenen Prüf-IDs
  liegen bereits im Repository. Nachgeführt: `dokumentenstand.js` (`hoechsteMakoFileId`
  12277 → 12370, 22 Änd-IDs mit `eingearbeitet: false`, die zwei Unstimmigkeiten aus
  Abschnitt 80.4 bereinigt) und `QUELLEN_MANIFEST.json` (zwölf Fassungen unter
  `offeneFassungen` — bewusst nicht unter `dokumente`, denn extrahiert ist noch nichts).
  **Die Prüfgrundlage ist unverändert**, die Regression unberührt.
  → Protokoll Abschnitt 81.


- **01.12.2026** – **Dokumentenabgleich gegen die MaKo-Plattform: kein neuer Formatstand,
  aber eine Fehlerkorrektur-Konsolidierung vom 19.11.2026.** Die Seite `/documents` ist
  ohne JavaScript leer; gelesen wurde die API (`/api/documents`, absteigend nach fileId,
  Seiten à 30 Einträgen — bei `take=100` kürzt der Abruf die Antwort und der Rest kommt
  nur zusammengefasst). Erfasst fileId 12245–12370; höchste fileId der Plattform 12370,
  des Manifests 12277. Befund: Alle 18 Nachrichtentypen führen unveränderte
  Versionsnummern. Neu sind 33 Dateien / 13 Dokumente mit Stand 19.11.2026 (gültig ab
  19.11.2026, die bisherigen Fassungen laufen zum 18.11.2026 aus): Anwendungsübersicht
  der Prüfidentifikatoren 4.0, Entscheidungsbaum-Diagramme und Codelisten 4.3, UTILMD
  AHB Strom 2.2 / AHB Gas 1.2 / MIG Strom S2.2 / MIG Gas G1.2, QUOTES AHB 1.1a / MIG
  1.3c, ORDERS AHB 1.1b, MSCONS AHB 3.2, Codeliste der Konfigurationen 1.4, Codeliste
  der Artikelnummern 5.6. QUOTES, ORDERS und MSCONS bekommen damit ihre erste Korrektur
  seit der Ursprungsveröffentlichung zum 01.10.2026. APERAK und CONTRL sind unverändert
  — die Grundlage des Ablehnungs-Abgleichs bleibt gültig. Für den nächsten Formatstand
  ist noch nichts veröffentlicht; die Konsultationsfassungen vom 31.07.2026 (Frist
  abgelaufen, nur XML) nennen u. a. CONTRL AHB 1.0a / MIG 2.0c und APERAK AHB 1.1a /
  MIG 2.2a. Nebenbefund: `dokumentenstand.js` datiert UTILMD AHB Strom 2.2 und MIG Gas
  G1.2 auf einen Stand 06.08.2026, den die Plattform für diese beiden nicht führt, und
  seine `pdf`-IDs zeigen auf die Ursprungs- statt die konsolidierten Fassungen.
  Abgleich in `docs/DOKUMENTENABGLEICH_20261201.md`.
  → Protokoll Abschnitt 80.


- **13.08.2026** – **Code-Audit: 12 Befunde behoben, davon einer sicherheitsrelevant.**
  Geprüft wurden der Ablehnungs-Abgleich und die von ihm benutzten Engine-Bausteine;
  jeder gemeldete Befund wurde vor der Aufnahme einzeln nachgestellt. **Sicherheit:**
  Die Positionszeiger einer CONTRL (UCD DE0098/DE0104) gingen an einer Stelle
  unmaskiert über `innerHTML` in die Seite — eine präparierte CONTRL führte
  nachweislich Code aus (DOM-XSS, nachgestellt und gemessen); behoben mit `esc()`.
  **Engine:** `EdiUmbau.zerlege` trennte über ein Lookbehind und verschluckte nach
  einem freigestellten Freistellungszeichen (`??`) das folgende Segmentende — im
  Umbau ging ein Segment verloren, im Abgleich verschob sich die Segmentzählung
  gegenüber der CONTRL, der Zeiger der Ablehnung landete auf dem falschen Segment;
  jetzt zeichenweises Scannen wie in `AhbValidator.parse`. Eine Nachricht ohne UNT
  verschwand aus `EdiUmbau.nachrichten()` — also genau die abgelehnte, kaputte
  Datei; sie wird jetzt am nächsten UNH, am UNZ oder am Dateiende geschlossen und
  als unvollständig gekennzeichnet. **Abgleich:** fehlendes UNB links hebelte die
  Referenzprüfung aus (eine fremde CONTRL wurde voll ausgewertet), ein Absturz bei
  unbekanntem Nachrichtentyp ließ das vorherige Ergebnis stehen, mehrfache RFF unter
  einem ERC gingen bis auf den letzten verloren, unplausible Positionszeiger
  erzeugten erfundene Fundstellen, zwei asynchrone Prüfläufe konnten sich
  überholen. Neuer Test `scripts/test_edi_zerlegung.js`, neue Fälle K/L/M im
  Ablehnungs-Abgleich-Test; volle Regression grün (42 Läufe), Golden-Master
  unverändert. Audit in `docs/SICHERHEITSAUDIT_20260813.md`; README und
  `docs/README.md` auf den aktuellen Stand gebracht.
  → Protokoll Abschnitt 79.


- **13.08.2026** – **Ablehnungs-Abgleich wertet jetzt auch die negative APERAK aus.**
  Bisher nur CONTRL. Der APERAK-Weg war zurückgestellt, weil sie „keinen
  strukturierten Fehlerzeiger" habe — tatsächlich schreibt der AHB für die
  „Ortsangabe des AHB-Fehlers" (SG5 FTX+Z02) ein auswertbares Format vor: erstes
  DE4440 = Segmentbezeichnung laut Nachrichtenbeschreibung, **zweites DE4440 = das
  fehlerhafte Segment im Rohtext**. Damit lässt sich die Fehlerstelle in der
  Ursprungsnachricht wiederfinden und markieren. Neu: Zuordnungsprüfung über
  RFF+ACE gegen die Datenaustauschreferenz (der MIG bezeichnet RFF+ACE ausdrücklich
  als „Datenaustauschreferenz (UNB DE0020) der Übertragungsdatei") — passt sie
  nicht, nur die klare Aussage wie bei der CONTRL; Fehlercode SG4 ERC im Klartext
  (neues Werkzeug `werkzeuge/lies_aperak_ahb.py` liest **27 Codes** Z10…Z44 samt
  den sieben Codes mit Pflicht-Ortsangabe aus dem AHB APERAK); Vorgangs-Eingrenzung
  über RFF+TN; Gegenprobe des eigenen Validators am gefundenen Segment; und eine
  Auflösung von Bedingungsnummern `[nn]` aus den Freitexten gegen die
  `_bedingungen.js` der erkannten Prüf-ID. Neuer Test `scripts/test_aperak_ahb.js`,
  Fall J im Ablehnungs-Abgleich-Test; volle Regression grün (41 Läufe).
  → Protokoll Abschnitt 78.


- **13.08.2026** – **Ablehnungs-Abgleich: Auswertung als dritte Spalte.** `3. Abgleich`
  stand bisher unterhalb der zweispaltigen Reihe und rutschte mit wachsender
  Nachrichtenlänge beliebig weit nach unten. Das Panel liegt jetzt in derselben Reihe
  wie Nachricht und CONTRL: ohne Abgleich zwei Spalten, mit Abgleich drei
  (Seitenbreite dafür 1520 → 1820 px). Unter 1400 px rückt der Abgleich unter die
  CONTRL in die zweite Spalte — die Nachricht spannt dafür über beide Zeilen, sonst
  landete er wieder am Ende der langen Spalte. → Protokoll Abschnitt 77.


- **13.08.2026** – **Referenzprüfung: Gehört die CONTRL überhaupt zur
  Ursprungsnachricht?** Die Prüfung fehlte bislang vollständig: Aus dem UCI-Segment
  wurden nur DE0083/DE0085 gelesen, die Datenaustauschreferenz DE0020 der geprüften
  Datei gar nicht. Eine CONTRL zu einer **fremden Übertragungsdatei** lief damit
  unbemerkt in den vollen Positionsabgleich, und bei einer Ablehnung auf Datei-Ebene
  ohne SG1 UCM fand überhaupt keine Zuordnungsprüfung statt. Jetzt wird UCI DE0020
  gegen UNB DE0020 der linken Datei geprüft, **bevor** irgendetwas ausgewertet wird.
  Passt sie nicht, erscheint nur eine klare Aussage mit der referenzierten
  Datenaustauschreferenz — kein Positionsabgleich, keine Fehlerkarten, keine
  Segmentmarkierung. Passt sie, läuft der Abgleich wie bisher, ohne zusätzliche
  Anzeige. Fall I im Regressionstest (8 Prüfungen); volle Regression grün
  (40 Läufe). → Protokoll Abschnitt 76.


- **13.08.2026** – **AHB CONTRL gelesen: Fehlercodes je Anwendungsfall,
  AHB-Status, Coderegeln.** Neues Werkzeug `werkzeuge/lies_contrl_ahb.py` liest die
  tabellarische Darstellung des AHB CONTRL (verschachtelte Tabellen, die
  python-docx über `cell.text` als leer liefert) → `_engine/daten/contrl-ahb.js`.
  **Der AHB bestätigt die MIG-Codelisten aus Abschnitt 74 vollständig** (UCI 13,
  UCM 9, UCS 6, UCD 10 Codes — identisch); der Abgleich beider Quellen ist als
  harte Zusicherung in der Regression verankert. Neu hinzu kommen drei Angaben,
  die der MIG nicht enthält: (1) in welchem der drei **Anwendungsfälle**
  (Empfangsbestätigung / Syntaxfehlermeldung in der Übertragungsdatei / … in der
  Nachricht) ein Code verwendet werden darf — UCI DE0083 = 7 etwa nur in der
  Empfangsbestätigung, = 4 nur in den Fehlermeldungen; (2) der **AHB-Status samt
  Bedingungen** je Segment/Segmentgruppe/DE (u. a. SG2 „Muss [9]", SG2 UCD
  „Soll [6]", SG1 UCM DE0085 „S [2] ∨ [3]") — genau die Angaben, die den
  CONTRL-Formular-Metas fehlen; (3) **Regeln aus dem Fließtext**, darunter das
  ausdrückliche Verbot, Fehlercode 26 zu senden, wenn der Empfänger die
  Übertragungsdatei aus selbst verursachtem Grund erneut einspielt. Der
  Ablehnungs-Abgleich zeigt jetzt den AHB-Anwendungsfall des gemeldeten Codes, warnt,
  wenn ein Code an dieser Ebene laut AHB nicht vorgesehen ist, und blendet die
  AHB-Regeln zum Code ein. Neuer Test `scripts/test_contrl_ahb.js`; volle
  Regression grün (40 Läufe). → Protokoll Abschnitt 75.


- **13.08.2026** – **CONTRL-Codelisten maschinell aus dem MIG; Falschbefund
  „RFF+TN fehlt" an positiver APERAK behoben.** Die Fehlercodeliste war von Hand
  kuratiert (12 Codes) und teils sachlich falsch — Code 28 stand als „Ungültige
  Segmentreihenfolge", der MIG sagt „Referenzen stimmen nicht überein"; Code 26
  („Duplikat gefunden") fehlte ganz. Neues Werkzeug
  `werkzeuge/lies_contrl_fehlercodes.py` liest sie jetzt maschinell aus dem MIG
  CONTRL, **je Segment getrennt** (UCI 13, UCM 9, UCS 6, UCD 10 Codes; Code 26
  meint im UCI ein Duplikat der Übertragungsdatei, im UCM eines der Nachricht),
  samt MIG-Erläuterung. Ein Code, den die MIG nicht führt, wird jetzt ausdrücklich
  benannt statt stumm leer zu bleiben. Zweiter, schwerwiegenderer Punkt: Der
  Validator meldete an einer gültigen positiven APERAK „Fehlende Muss-Segmente
  laut AHB: RFF+TN" — Ursache war der Rückfall „Segmentgruppen-Status fehlt ⇒
  Gruppe ist Muss", der auch dort griff, wo der Gruppenstatus gar nicht extrahiert
  wurde. Korrektur auf Regelebene: Fehlt einer Prüfgrundlage der Gruppenstatus
  vollständig, gilt die Pflicht als *nicht entscheidbar* (weicher Hinweis) statt
  als verletzt. Sweep über alle 925 Varianten: 923 bit-identisch, nur die zwei
  betroffenen APERAK-Varianten ändern sich — echte Muss-Prüfungen bleiben scharf.
  Bedingte Muss-Segmente werden im Ablehnungs-Abgleich jetzt überhaupt angezeigt
  (fehlte bisher ganz). Neuer Test `scripts/test_contrl_codelisten.js`, Fall H im
  Ablehnungs-Abgleich-Test. Offen bleibt die Wurzel: die AHB-Extraktion der
  Servicenachrichten APERAK/CONTRL. → Protokoll Abschnitt 74.


- **13.08.2026** – **Ablehnungs-Abgleich: Segmentbaum ohne Flächenfarbe, exakte
  Fehlerposition markiert.** Fehlerfreie Segmente im linken Baum zeigen jetzt
  normale Text-/Hintergrundfarbe statt Grün-Fill; fehlerhaft erkannte Segmente
  (eigener Validator-Befund oder von der CONTRL benanntes Ziel) bekommen einen
  dickeren roten Rahmen (3px statt Flächenfarbe) statt Rot-Fill mit roter
  Schrift — Fehlermeldungen selbst bleiben rot, das ist die eigentliche
  Information. Im Kasten "3. Abgleich" wird die von der CONTRL benannte
  Element-/Komponentenposition jetzt zeichengenau mit `<mark>` rot markiert
  statt nur das ganze Segment anzuzeigen; ist die Stelle leer (Regelfall bei
  fehlender Pflichtangabe), werden die beiden umschließenden Trennzeichen
  markiert, damit die Fehlstelle sichtbar wird. Regressionstest um 9 Prüfungen
  auf 34/34 erweitert, volle Regression grün (38 Läufe). Die zusätzliche
  Positionsmarkierung direkt im Segmentbaum (erfordert eine Erweiterung des
  zentralen Parsers um Zeichen-Offsets) bleibt bewusst offen. → Protokoll
  Abschnitt 73.


- **13.08.2026** – **`docs/UEBERGABE.md` aktualisiert.** Neue verbindliche Konvention
  aufgenommen: Formulierungen wie „z. B."/„beispielhaft"/„etc."/„usw." in Anfragen
  beziehen sich immer auf ALLE Prüf-IDs, nicht nur auf das genannte Beispiel — ein
  gemeldeter Einzelfund ist als Auftrag zu lesen, das zugrundeliegende Muster über alle
  Nachrichten/Segmente zu prüfen und zu beheben. Außerdem ergänzt: Vorgehen bei
  Sitzungen ohne Push-Zugriff (Git-Bundle statt direktem Push), Ablage-Konvention für
  echte Referenznachrichten, aktueller Stand (Sicherheitsaudit Abschnitt 70,
  Ablehnungs-Abgleich Abschnitte 71–72) und nächster geplanter Schritt (APERAK-Modus
  des Ablehnungs-Abgleichs).


- **13.08.2026** – **Ablehnungs-Abgleich: Nutzer-Feedback nach erster
  Erprobung.** Ein Prüfen-Schalter statt zwei (rechts: "neg. CONTRL gegen
  Nachricht prüfen", prüft beide Seiten inkl. Abgleich; Datei-Import auf
  beiden Seiten löst denselben kombinierten Ablauf aus). Von der CONTRL
  benanntes Segment wird im linken Segmentbaum jetzt dauerhaft mit rotem
  Rahmen markiert (unabhängig von seiner Grün/Rot-Einfärbung durch den
  Validator) und bekommt eine sprechende Zusatzzeile mit Fehlercode und
  Ursache direkt am Segment. Neue generische (AHB-unabhängige)
  Positionsprüfung als Rückfallebene: liest den Rohwert an der von UCS/UCD
  benannten Element-/Komponentenposition und meldet eine Leerstelle auch dort,
  wo der Validator keine eigene Geschäftsregel kennt. Dabei eine echte
  Validatorlücke geschlossen: PIA/LIN DE7140 (Kennzahl/Artikelnummer) wurde
  nicht als fehlend gemeldet, wenn DE7143 (Kennzahlart, z. B. "SRW" =
  OBIS-Kennzahl) belegt, DE7140 selbst aber leer war (`PIA+5+:SRW`) — jetzt
  eigene Meldung im Kernvalidator. Regressionstest auf 26/26 erweitert, volle
  Regression grün (38 Läufe), Referenz-Suite an echten Marktnachrichten
  weiterhin 23/23 · 1491/1491 fehlerfrei. → Protokoll Abschnitt 72.


- **13.08.2026** – **Neue Seite `ablehnung-abgleich.html`: Ablehnung gegen neg.
  CONTRL abgleichen.** Zwei Spalten — links die abgelehnte Original-Nachricht,
  rechts die erhaltene negative CONTRL. Liest den strukturierten Fehlerzeiger
  der CONTRL aus (SG1 UCM, SG2 UCS/UCD: Segment- und Datenelementposition),
  findet die betroffene Stelle in der links geprüften Nachricht und stellt sie
  dem unabhängigen Validator-Befund an genau dieser Position gegenüber
  ("bestätigt" / "unklar, nicht nachvollziehbar"), mit Sprung/Hervorhebung im
  Segmentbaum. Deckt bewusst nur CONTRL ab — negative APERAK hat keinen
  strukturierten Fehlerzeiger (nur Freitext in FTX+Z02) und ist als
  eigenständiger, unterstützender Folgeschritt vorgesehen. DE0085-Fehlercode-
  liste aus dem CONTRL-Generator nach `_engine/daten/uci-fehlercodes.js`
  ausgelagert (gemeinsame Quelle). Verlinkt von Startseite und CONTRL-
  Generator. Neuer Regressionstest `scripts/test_ablehnung_abgleich.js`
  (16/16), volle Regression grün (38 Läufe). → Protokoll Abschnitt 71.
- **13.08.2026** – **Sicherheits- und Vollständigkeitsaudit: Code, alle 553 PIDs.**
  Drei Befunde, alle behoben. (1) DOM-XSS in `validator.html`/`umbau.html`: die
  Erkennungs-/Meldungsboxen bauten UNH-Typ/-Kennung, RFF+Z13-Prüf-ID, BGM-
  Dokumentennummer und das unvollständige Rest-Segment ungeschützt per
  `innerHTML` aus Nachrichteninhalt zusammen — eine präparierte Nachricht
  (`UNH+1+<img src=x onerror=…>:…'`) führte beim Prüfen/Einlesen zu
  Skriptausführung; mit Playwright bestätigt (`alert()` real ausgelöst).
  `import-pruefung.js`/`folgenachrichten.js` (die 19 Generatorseiten) waren
  bereits durchgehend escaped. Behoben mit zentraler `esc()` an jeder
  Einfügestelle. (2) Fehlendes Release-Zeichen-Escaping bei RNG (QUOTES/PRICAT
  Mengenangaben) und MEA: ein Apostroph im Eingabefeld (z. B. als
  Tausendertrenner getippt) zerlegte die erzeugte Nachricht in Fragmente
  (`RNG+Z03+H87:123'999'` → zwei Segmente); mit PID 15005 nachgestellt. Über
  `edi()` escaped, PRI (Basis/Einheit) vorsorglich ergänzt. (3) Dupliziertes
  NAD+MS/NAD+MR (Marktpartner-Identität, vor jeder Vorgangsschleife) wurde nicht
  erkannt — die bestehende Wiederholungsprüfung lässt gruppierte Instanzen
  bewusst außen vor (ihre Wiederholung kann die eines Vorgangs sein), NAD+MS/MR
  sind davon aber ausgenommen; ein Mutationslauf über alle 553 PIDs zeigte
  553/553 unerkannt, nach der Korrektur 553/553 erkannt. Zwei neue
  Regressionstests (`test_html_escaping.js`, `test_edi_escaping.js`); volle
  Regression grün (37 Läufe), Referenz-Suite 23/23 Dateien · 1491/1491 Einheiten
  · 0 Fehler. → Protokoll Abschnitt 70.
- **11.08.2026** – **Prüfnachweis der Gegenprobe an echten Nachrichten.** Neuer
  Vermerk `docs/REFERENZ_PRUEFNACHWEIS.md` hält dauerhaft fest, gegen welche
  realen Prüf-IDs (23 Marktnachrichten-Dateien, Formatstand 202604, 1491
  Einheiten, alle fehlerfrei) gegengeprüft wurde. Die Nachrichten und
  Erwartungsdateien selbst bleiben bewusst NICHT im Repo (echte Zähler-/
  Rechnungsdaten möglich; zeitlich begrenzte Formatrelevanz) — nur der
  PID-Abdeckungsnachweis wird versioniert.
- **13.08.2026** – **Leeres NAD+Z46 (55658) wird rot: Fallback-Grenze korrigiert.**
  Ein Nutzerauszug zeigte ein leeres `NAD+Z46'` (zweiter Verwendungszeitraum ohne
  Kunden-Namen) — grün trotz Abschnitt 68, weil die Verlässlichkeitsgrenze des
  DECODER-Fallbacks den Namen (C080/DE3036, Element 3) mit ausschloss. Grenze auf
  „bis einschließlich Element 3" präzisiert: nur die Anschrift-Elemente (ab C059)
  bleiben vom flachen X/M der Extraktion ausgenommen. Name-ohne-Anschrift
  (Z66–Z70) bleibt gültig. → Protokoll Abschnitt 69.
- **12.08.2026** – **PID 55658: drei Validatorlücken geschlossen.** Fuzz-Analyse
  (15 Syntaxfehler-Mutationen) deckte auf: (1) Die Muss-DE-Prüfung griff nur bei
  STS (`pos` fehlt sonst) — `IDE+24'` ohne Vorgangsnummer oder `NAD+MS:…`
  (Doppelpunkt statt Plus) blieben grün; jetzt DECODER-Fallback + Instanzwahl mit
  Vorrang positiver Codetreffer. (2) af-Regeln/Codelisten waren im Test-Harness
  und der Referenz-Suite still abgeschaltet (`const` bindet im VM-Kontext nicht
  ans Sandbox-Objekt); dadurch entfallen ~88 falsche „nicht in Codelisten"-
  Hinweise an echten INVOIC. (3) Doppelte Nachrichtenebene-Segmente (BGM 2×)
  werden jetzt gegen MIG maxWdh=1 gemeldet. 15/15 Mutationen erkannt; 23 echte
  Nachrichten weiterhin 0 Fehler. Folgefunde an den eigenen Erzeugern behoben:
  NAD+MS/MR mit Beispiel-Name/Anschrift und LIN mit Artikelnummer, wo der AHB
  sie als Muss führt; APERAK-Seite maskierte `+00` in DTM-Werten nicht (`?+00`).
  → Protokoll Abschnitt 68.
- **12.08.2026** – **Einstiegsseite: PDF-Links zu den BDEW-Lesefassungen.** Jede
  Zeile der Dokumentenstand-Liste verlinkt die konsolidierte Lesefassung (PDF) per
  Deep-Link auf die BDEW-MaKo-Plattform (`bdew-mako.de/api/downloadFile/<id>`, neuer
  Tab, `noopener`). Datenfeld `pdf` je Dokument ergänzt (72/72). Lizenz: reiner
  Deep-Link auf die frei zugängliche Originalquelle des Rechteinhabers (isFree=true,
  ohne Login) — kein Spiegeln/Kopieren; rechtlich unbedenklich (BGH „Paperboy"),
  Details in Protokoll Abschnitt 67. → Protokoll Abschnitt 67.
- **12.08.2026** – **Änderungsbewertung 202610 über alle Nachrichtentypen.**
  Übergang 202604→202610 für alle 14 geänderten Formate (AHB/MIG) bewertet:
  Änderungshistorien aus den edi_energy-DOCX extrahiert und gegen die
  Prüfgrundlage abgeglichen. Ergebnis: die Prüfgrundlage 202610 ist bereits
  durchgängig aus den neuen Fassungen gebaut (MIG-Felder je Format aus neuer
  Datei-ID, EBD 4.3, UTILMD S2.2/G1.2, standspezifische Codelisten) — kein
  Nachtrag am Prüf-Code nötig. Bericht: `docs/AENDERUNGSBEWERTUNG_202610.md`.
  → Protokoll Abschnitt 66.
- **12.08.2026** – **Dokumentenstand 202610: fehlende MIG-Versionen ergänzt
  („None" behoben).** Die FV2610-MIG waren im Quellen-Manifest nur per
  Download-ID erfasst (`version: null`), der Übersichts-Generator gab das als
  „None" aus — ein Label-Problem, kein Verarbeitungsproblem (MSCONS 202610 ist in
  `mig-formate.js` mit 92 Feldern hinterlegt). Die maßgeblichen Versionen aus dem
  konsolidierten edi_energy-Spiegel nachgetragen: u. a. **MSCONS MIG 2.5**,
  IFTSTA 2.1, APERAK 2.2, ORDCHG 1.2, ORDERS/ORDRSP 1.4c, PARTIN 1.1, PRICAT 2.1,
  QUOTES 1.3c (gültig ab 01.10.2026). Manifest und `dokumentenstand.js` enthalten
  keine „None"-Versionen mehr. → Protokoll Abschnitt 65.
- **12.08.2026** – **Verfeinerung: fehlendes Muss-DE mit Abhängigkeiten;
  Dokumentenstand einklappbar.** Die Meldung zum fehlenden Muss-Datenelement
  nennt jetzt konkret die zulässigen Codes mit Klartext und je Code die
  aufgelöste `[nnn]`-Abhängigkeit („… ZAP (ruhende Marktlokation) — nur wenn
  [519] … ∧ [520] …") bzw. bei freien Wert-DE das MIG-Feldformat — statt nur auf
  den AHB zu verweisen. Die Übersicht „Stand der verarbeiteten Dokumente" ist nun
  einklappbar (`<details>`, standardmäßig zugeklappt). → Protokoll Abschnitt 64.
- **12.08.2026** – **Einstiegsseite: vollständiger Dokumentenstand + Netzprüf-
  Schalter.** Die Übersicht „Stand der verarbeiteten Dokumente" listet jetzt
  **alle 18 Nachrichtentypen** beider Formatstände (AHB/MIG mit Version und
  Standdatum), erzeugt aus `docs/QUELLEN_MANIFEST.json` (Feld `zuordnung` +
  `dokumente`); die kuratierten UTILMD-Fassungen der Fehlerkorrektur 06.08.2026
  bleiben erhalten. Neuer Schalter „Auf neue BDEW-Dokumente prüfen" fragt
  `bdew-mako.de/api/documents` ab und vergleicht die höchste `fileId` mit der
  verarbeiteten (`hoechsteMakoFileId` = 12277); bei lokalem `file://`-Aufruf
  degradiert er sichtbar (CORS) und nennt den lokalen Weg
  `werkzeuge/mako_plattform.py --dokumente`. → Protokoll Abschnitt 63.
- **12.08.2026** – **Validator: fehlendes Muss-Datenelement wird rot.** Bisher
  prüfte der Validator nur Codes vorhandener DE und fehlende Muss-Segmente, nicht
  aber, ob ein als Muss geführtes Datenelement einer genutzten Segmentinstanz
  belegt ist. Dadurch blieb z. B. `STS+7++ZC8'` grün, obwohl die Muss-Ergänzung
  (Transaktionsgrundergänzung, C556 3. Gruppe) fehlte. Neu: positionsgenaue
  Muss-Präsenzprüfung je DE (`pos`/`sub`), maßgeblich sind unbedingtes DE-„X"/„M"
  und — bei codierten DE — mindestens ein unbedingter Muss-Code; bedingte Marker
  („X [nnn]", optionale Codes wie „S [9P0..1]") lösen bewusst keinen harten
  Fehler aus. Nachweis über alle 553 Prüf-IDs (`scripts/test_de_muss_praesenz.js`):
  0 Fehlalarme, 76/76 entfernte Muss-Ergänzungen erkannt, 18/18 optionale still;
  23 echte Nachrichten weiterhin fehlerfrei. → Protokoll Abschnitt 62.
- **12.08.2026** – **Einstiegsseite: Stand der verarbeiteten Dokumente + Änd-ID-
  Liste.** Die Startseite zeigt jetzt je Formatstand die verarbeiteten AHB/MIG-
  Versionen (UTILMD Strom/Gas; aktiver Formatstand hervorgehoben) und eine
  aufklappbare Liste der eingearbeiteten bzw. bewerteten Änderungen (Änd-IDs mit
  Status). Neue Datenschicht `_engine/daten/dokumentenstand.js`. → Protokoll
  Abschnitt 61.
- **12.08.2026** – **Fehlerkorrektur 06.08.2026 eingearbeitet (UTILMD Gas AHB 1.2 /
  Strom MIG S2.2, Formatstand 202610).** Neue konsolidierte Lesefassungen über den
  Hochfrequenz-Spiegel edi_energy_mirror geholt, Änderungshistorie extrahiert und
  bewertet. Generator-relevant war die AHB-Änderung **27512** (Gas): Bedingung der
  DTM Kündigungstermin DE2380 in den Ablehnungen 44018/44041 auf
  `X ([UB2] ∧ [209]) ⊻ [44]` erweitert (neue Bedingung [44] „Wenn DE2379 Code 106").
  Die Strom-MIG-Änderungen (BDEW-Status R→D, DE7140-Format, Beschreibung) sind
  MIG-intern/redaktionell und ändern die AHB-getriebene Prüfung nicht. Regression
  grün. → Protokoll Abschnitt 60.
- **11.08.2026** – **Validator: universelles Suchfeld + durchgehend sichtbare
  Werkzeugleiste.** Neues Suchfeld findet beliebige Text-Strings in der Nachricht
  (z. B. RFF+Z13 oder eine Melo) über alle Nachrichtenblöcke, hebt jede Fundstelle
  hervor, zählt die Treffer und springt mit ◀/▶ (bzw. Enter) Treffer für Treffer
  samt Fundstelle (Nachricht/Segment). Such- und Befund-Navigation sitzen jetzt in
  einer sticky Werkzeugleiste, die beim Scrollen oben bleibt (vorher lief die
  Navigation aus dem Bild). → Protokoll Abschnitt 59.
- **11.08.2026** – **Validator: Hinweis/Link zur Codenummern-Prüfung bei den
  Vergabestellen.** Das Ergebnis listet die Marktpartner-Codenummern aus UNB und
  NAD mit der zuständigen Vergabestelle (BDEW/Strom bei DE3055=293 bzw. UNB=500,
  DVGW/Gas bei 332/502, GS1 bei 9) und je einem Prüf-Link; der Seitenfuß führt die
  Links dauerhaft. Klarstellung: Der Validator prüft nur Format/Konsistenz, nicht
  die tatsächliche Vergabe. → Protokoll Abschnitt 58.
- **11.08.2026** – **Validator: Bezug auf die Ursprungs-/Bezugsnachricht bei
  offenen Bedingungen.** Nicht maschinell auflösbare bedingte Muss, die auf eine
  andere Nachricht verweisen, nennen jetzt die Bezugsnachricht: RFF+OI/ACW/TN
  (Ursprungsrechnung/vorherige Nachricht/Vorgang) samt Belegdatum aus dem
  folgenden DTM (z. B. „→ Ursprungsrechnung MMM… , Belegdatum 23.02.2026").
  Nennt die Bedingung ein Segment dieser Nachricht (NAD+MR, MOA+113), wird dessen
  Wert bzw. Fehlen gezeigt. → Protokoll Abschnitt 57.
- **11.08.2026** – **Validator: konditionale Muss-Bedingungen werden jetzt
  ausgewertet + Sprungnavigation.** Drei Ursachen behoben, warum bedingte Muss
  nie aufgelöst wurden: (1) `validator.html` baute den Bedingungspfad ohne
  Stand-Verzeichnis (aus `seite` statt `metaPfad`); (2) der Harness/die
  Referenzsuite bekamen die Bedingungen nicht in den VM-Kontext (jetzt via
  module.exports); (3) gemischte „Muss […] Soll […]"-Ausdrücke wurden nicht
  geparst. INVOIC 31004: 7 → 4 bedingte Muss (drei über IMD-Präsenz maschinell
  aufgelöst); die verbleibenden echten Abhängigkeiten (Ursprungs-/Stornorechnung,
  Rolle MGV) tragen nun ihren Klartext. Zusätzlich: In der Mehr-PID-Ansicht führt
  eine sticky Navileiste per „nächster/voriger Befund" zu den Rahmen mit Fehlern/
  Hinweisen (grün/amber/rot). Referenzsuite weiter 1491/1491 fehlerfrei,
  Regression grün. → Protokoll Abschnitte 55–56.
- **11.08.2026** – **Validator: Rahmen je Nachricht/Prüf-ID in der Mehrfach-
  Ansicht.** Bei Sammel-/Mehr-PID-Dateien wird jeder Nachrichten-/Vorgangs-
  abschnitt optisch in einen eigenen Kasten (`.msgblock`) gefasst — mit
  statusabhängigem Akzentbalken (grün = fehlerfrei, orange = Fehler) und
  Kopfzeile (Nachricht k/N · Dokumentnummer — Typ · Prüf-ID · Status). Ersetzt
  die bisherigen Trennlinien; erleichtert die Zuordnung in großen Dateien.
- **11.08.2026** – **Prüf-ID-Zerlegung für alle Nachrichtentypen geprüft; INSRPT
  ergänzt.** Systematisch bestimmt, welche Typen mehrere unterschiedliche
  Prüf-IDs je UNH-Nachricht führen können (RFF+Z13 in einer je Vorgang
  wiederholten Gruppe): UTILMD/UTILTS (SG6/IDE), IFTSTA (SG4 EQD / SG15 CNI) und
  INSRPT (SG4/DOC). Die Kopf-Typen (ORDERS-Familie, MSCONS, INVOIC, PRICAT,
  PARTIN, REMADV, COMDIS) tragen eine Prüf-ID je UNH — mehrere nur über mehrere
  UNH (typunabhängig zerlegt). Fehlend war nur INSRPT: `VORGANG_TRIGGER` um DOC
  ergänzt. Neuer Matrixtest `scripts/test_umbau_pidzerlegung.js` (Regression nun
  34 Läufe). → Protokoll Abschnitt 54.
- **11.08.2026** – **Validator-Seite prüft Sammel-/Mehr-PID-Dateien je
  Nachricht.** `validator.html` zerlegt eine Übertragungsdatei jetzt wie die
  Referenzsuite in Einheiten (je UNH-Nachricht, bei UTILMD je Vorgang) und
  prüft jede gegen IHRE eigene Prüf-ID — statt die ganze Datei gegen die erste.
  Behebt Falschmeldungen bei INVOIC-Dateien mit mehreren Prüf-IDs (z. B. 31006
  gefolgt von 31005). Mehrere Nachrichten werden als eigene Ergebnis-Blöcke mit
  Gesamt-Ampel dargestellt; die Einzel-Ansicht bleibt unverändert. Neuer Test
  `scripts/test_validator_mehrfach.js` (Regression nun 33 Läufe). → Protokoll
  Abschnitt 53.
- **11.08.2026** – **Validator: zweiter Merkmalswert (DE7110) im CAV-Composite.**
  Das CAV-Composite C889 trägt am Ende zwei Merkmalswerte DE7110; der Decoder
  kannte nur den ersten, sodass ein belegter zweiter Wert (z. B. `CAV+:::6:1`)
  fälschlich als unbeschriebene Komponente gemeldet wurde. Kleine Whitelist für
  belegbare Composite-Wiederholungen behebt das. Damit validiert der gesamte
  Referenzkorpus (23 echte Marktnachrichten-Dateien, 1491 Einheiten) **0 Fehler-
  Befunde** — über die Serie 2310 → 0. Regression grün. → Protokoll Abschnitt 52.
- **11.08.2026** – **Validator: DTM-Formatcodes 104/304 und CAV-Gruppenpflicht
  aus dem CCI.** `304` lässt Sekunden zu (echte MSCONS-Zeitstempel), `104`
  akzeptiert zwei MMDD-Grenzen ohne Bindestrich (jahreszeitenabhängige
  Zeiträume); kein Golden nutzt diese Codes, daher regressfrei. Zudem leitet
  der Validator die Gruppenpflicht eines CAV aus dem vorangehenden CCI ab (ein
  Merkmalswert ist nie pflichtiger als sein Merkmal) — behebt die
  Extraktionslücke bei 55218 CAV+Z22 reproduzierbar. Referenzkorpus: Fehler-
  Befunde 5 → 1 (1490/1491 Einheiten fehlerfrei; Rest ein MIG-Einzelfall bei
  55653). Regression grün. → Protokoll Abschnitt 51.
- **11.08.2026** – **Validator: Segment-Muss an der Segmentgruppen-Pflicht
  ausgerichtet.** Der universelle Validator meldete Segmente als „fehlendes Muss",
  die der AHB im konkreten Anwendungsfall nicht verlangt: Ein Segment mit
  `expr = "Muss"` wurde als harte Pflicht gewertet, obwohl die Einschränkung an
  der Segmentgruppe (`sgExpr`, z. B. `Soll […]`/`Muss [Bedingung]`) hängt. Jetzt
  ist ein Segment nur unbedingte Pflicht, wenn Segment UND Gruppe unbedingt Muss
  sind; sonst entscheidet die Gruppenbedingung (erfüllt → hart, nicht erfüllt →
  entfällt, unentscheidbar → Warnung). Wirkung am Referenzkorpus (23 echte
  Dateien): Fehler-Befunde 2310 → 5, fehlerfreie Einheiten 336 → 1487 von 1491;
  informative Selbstvalidierung 280/154/259/155 → 135/103/135/104. Golden
  unverändert, Regression grün, Vertragstests grün. Offen bleiben DTM-Formatcodes
  104/304 und ein CAV-Einzelfall. → Protokoll Abschnitt 50.
- **11.08.2026** – **Referenz-Testsuite: Einheiten-Zerlegung und erste Auswertung
  an echten Nachrichten.** `npm run referenz` zerlegt jede Übertragungsdatei mit
  der Umbau-Engine (`EdiUmbau`) in einzeln prüfbare Einheiten — je Nachricht
  (UNH…UNT) und, bei UTILMD mit mehreren Prüf-IDs, je Vorgang — und bündelt
  Befunde je Datei. Damit lösen sich Sammel-Übertragungen sauber auf (eine
  APERAK-Datei mit 224 Nachrichten validiert vollständig fehlerfrei; eine
  MSCONS-Datei mit 1143 Nachrichten statt 2286 Scheinbefunden). Erstlauf an 18
  anonymisierten Marktnachrichten (Lieferantensicht, 202604): 18/18 erkannt, 1384
  Einheiten, 230 fehlerfrei. Alle Rest-Befunde sind Validator-Präzisierungen
  (Segment-Muss ohne Segmentgruppen-Begrenzung; DTM-Formatcodes 104/304 zu eng) —
  keine Extraktionslücke, kein Nachrichtenfehler; Auswertung in
  `docs/REFERENZ_BEFUNDE_20260811.md`, die Korrekturen folgen als eigener Schritt.
  → Protokoll Abschnitt 49.
- **05.08.2026** – **Umbau: Dokument- und Vorgangsauswahl für alle aggregierenden
  Nachrichtentypen.** Die Anhak-Auswahl des Umbau-Werkzeugs (bisher nur UTILMD,
  IDE+24) deckt jetzt beide Aggregationsebenen ab: je **Nachricht** bei
  Sammel-Dateien (mehrere UNH je UNB, z. B. INVOIC-Sammelrechnung — Checkbox an
  der UNH-Zeile mit Typ und Rechnungsnummer aus dem BGM) und je **Einheit**
  innerhalb einer Nachricht gemäß Trigger-Tabelle (UTILMD/UTILTS IDE, ORDERS-
  Familie LIN, MSCONS NAD-Lieferstelle nach UNS, IFTSTA CNI/EQD, REMADV
  DOC-Rechnung, PRICAT PGI-Preisgruppe). INVOIC bewusst ohne inneren Trigger
  (Positionsauswahl bräche die Rechnungssummen). Kopf- und Summenteil bleiben
  erhalten, UNT/UNZ zählen neu; bei Typen mit Summensegmenten warnt die Ausgabe
  vor nicht neu berechneten MOA/CNT. `scripts/test_umbau.js` 45 → 56 Prüfungen.
  → Protokoll Abschnitt 48.
- **05.08.2026** – **MaKo-Plattform angebunden: Dokument-Frühwarnung und
  Q&A-Quelle.** Neues Werkzeug `werkzeuge/mako_plattform.py` (lokal):
  `--dokumente` gleicht das Quellen-Manifest gegen bdew-mako.de/api/documents ab
  (Frühwarnung neuer Fassungen), `--fragen` sammelt die Q&A des BDEW-Forums
  Datenformate. Erstlauf in `docs/MAKO_ABGLEICH_20260805.md`: Manifest für
  202604/202610 aktuell; 12 Konsultationsfassungen des künftigen Formatstands
  (u. a. UTILMD S2.3) und die fehlenden 202610-UTILMD-Spiegeldateien
  identifiziert (fileIds 12279/12281); elf projektrelevante Q&A-Klarstellungen
  als Arbeitsvorrat für Validator und Punkte B/D/E. → Protokoll Abschnitt 47.
- **04.08.2026** – **Version 0.10.0-beta; Versionsanzeige auf allen Seiten.** Neue
  zentrale Pflegestelle `_engine/version.js`: Alle 23 Seiten zeigen unten rechts ein
  dezentes Badge mit Version und (wo vorhanden) aktivem Formatstand. Die
  Paketprüfung wacht über die Übereinstimmung mit package.json. Die Version springt
  auf 0.10.0-beta (Zusammenfassung der heutigen Serie: Phasen 2–4, Phase-5-Einstieg,
  Suchfeld/Sortierung, Feld-Ampel mit Speicherfreigabe); der Release-Tag
  `v0.10.0-beta` löst den Release-Workflow aus. → Protokoll Abschnitt 46.
- **04.08.2026** – **Maske: optische Feldprüfung, MP-IDs ohne Vorbelegung,
  Speicherfreigabe.** Eingabefelder der kuratierten UTILMD-Masken zeigen ihren
  Zustand farblich: grün = befüllt und formatgültig (MIG-Feldformate plus MP-ID
  13-stellig, Marktlokation 11-stellig, Datum TT.MM.JJJJ), rot = Pflichtangabe leer
  (Muss bzw. Muss mit erfüllter Bedingung) oder Formatverstoß — mit Klartext am
  Feld. NAD+MS/NAD+MR sind nicht mehr vorbelegt (Test-Empfangssysteme prüfen auf
  angelegte Marktpartnercodes — negative CONTRL Code 23 bei unbekannten Absendern);
  der Platzhalter nennt das Beispiel nur noch als Hinweis. Die Vorschau entsteht
  weiterhin immer; **Speichern ist erst freigegeben**, wenn keine roten Felder und
  keine Fachregel-Fehler vorliegen (Knopf deaktiviert samt Begründung, keine
  Folgenachrichten aus unvollständigen Quellen). Golden unverändert (Harness/Tests
  setzen die Beispiel-IDs aktiv). → Protokoll Abschnitt 45.
- **04.08.2026** – **Maske: Prüf-ID-Suchfeld und umschaltbare Sortierung.** Die
  kuratierten UTILMD-Masken erhalten über der Auswahlliste ein Suchfeld (Live-Filter
  nach Prüf-ID-Anfang oder Stichwort; der erste Treffer wird sofort gerendert — die
  exakte Prüf-ID eintippen genügt) und einen Umschalter zwischen Kapitel-Gruppierung
  und flacher, numerisch sortierter Prüf-ID-Liste. Zentral im Profil-Modul
  (`_engine/utilmd-maske.js`), wirkt auf Strom/Gas in beiden Formatständen. Nebenbei
  behoben: die standabhängigen Kapitel-Labels der Auswahlgruppen (Phase 3) werden
  jetzt tatsächlich angewandt. → Protokoll Abschnitt 44.
- **04.08.2026** – **Phase 5, Punkt A vorbereitet: Referenz-Testsuite für echte
  Marktnachrichten.** Neue Suite `scripts/referenz_validierung.js` (`npm run referenz`):
  liest echte EDIFACT-Dateien aus dem lokalen Referenzordner (strikt außerhalb des
  Repos; `EDIGEN_REFERENZEN`), erkennt Nachrichtentyp/Formatstand über die
  UNH-Kennung und die Prüf-ID über RFF+Z13, validiert mit dem zentralen Validator
  und berichtet je Nachricht; optionale `erwartung.json` macht bewertete Nachrichten
  zur dauerhaften Testsuite (`--streng` als lokales Gate). Ohne Referenzordner endet
  die Suite grün — CI unabhängig. Beschaffungs-Checkliste (was der Auftraggeber
  liefern muss): `docs/REFERENZNACHRICHTEN.md`. → Protokoll Abschnitt 43.
- **04.08.2026** – **Phase 4: Datenpipeline und Quellen-Manifest.** Neuer Treiber
  `werkzeuge/pipeline.py` fährt den Extraktionslauf am Stück in erzwungener
  Reihenfolge (extrahiere_alle → baue_form_meta → Nachbearbeitungen →
  baue_prozessketten → Registry → Regression) — mit **Zeitscheiben-Schutz**: Vor dem
  Lauf wird je UTILMD-Ziel festgehalten, welche Prüf-IDs Verwendungszeitraum-Felder
  führen; schrumpft die Menge, bricht die Pipeline ab (die bekannte
  baue_form_meta-Falle ist damit maschinell abgesichert). Die Nachbearbeitungsskripte
  `aktualisiere_utilmd_regeln.py`, `ergaenze_zeitscheiben.py` und
  `ergaenze_bedingungstexte.py` sind auf die Feldauswahl-Datenschicht
  (`pruef-ids/_regeln.js`) umgestellt — Lese-/Schreibzugriff über das neue
  `werkzeuge/regeln_io.py` (Node-Serialisierung im Migrator-Format, Roundtrip
  byte-identisch). Neu: `docs/QUELLEN_MANIFEST.json` — 86 BDEW-Dokumente der
  Wissensdatenbank (Name, Version, Gültigkeit, MAKO-fileId, Ablage) plus Zuordnung
  je Formatstand+Nachrichtentyp (AHB-Version, UNH-Kennung, Datenordner). Volle
  Regression grün (32 Läufe). → Protokoll Abschnitt 42.
- **04.08.2026** – **Phase 3: Formatstand als Parameter — ein Seitenbaum statt zwei
  Kopien.** Je Nachrichtentyp gibt es nur noch EINE Generatorseite
  (`<Thema>/<Typ>[/Sparte]/index.html`, 43 → 23 HTML); der Formatstand kommt als
  URL-Parameter `?stand=JJJJMM` (neues Modul `_engine/stand.js`, ohne Parameter gilt
  die Kalender-Zuständigkeit: 202604 bis 30.09.2026, 202610 ab 01.10.2026). Die
  Datenordner bleiben je Stand getrennt; die Seiten laden ihre Daten über
  `EdiStand.lade` (synchron, file://-tauglich, kein Bauwerkzeug). Standabhängige
  Beschriftungen als Textvarianten (`nur-202604`/`nur-202610`), Prüf-ID-Auswahl der
  UTILMD-Masken dynamisch auf den geladenen Stand gefiltert, APERAK mit fachlicher
  Stand-Weiche (SG2-/SG5-RFF+TN). Verweise nachgezogen (Startseite,
  `validator-registry.js` samt Generator — dabei dessen veralteten ORDERS-Eintrag
  `_orders-meta.js` berichtigt —, Folgenachrichten/Antwortcodes/Engine lesen den
  Stand aus `EdiStand`/`formatConfig` statt aus dem Pfad). Alle Browser-Tests auf
  Parameter-URLs umgestellt (inkl. Reparatur zweier dadurch still leerlaufender
  Tests). Golden unverändert, volle Regression grün (32 Läufe). Ein künftiger
  Formatstand ist ein Datenordner + Registry-Lauf + `STAENDE`-Eintrag — keine
  Baumkopie. → Protokoll Abschnitt 41.
- **04.08.2026** – **Phase 2 abgeschlossen (Engine-Schritt): ein Erzeugungsweg für alle
  Masken.** `_engine/generator.js` (der eigene Erzeugungsweg der vier kuratierten
  UTILMD-Masken, 1.037 Zeilen) ist entfernt. Die Masken sind jetzt eine **Sicht auf die
  zentrale Engine**: Das neue Profil-Modul `_engine/utilmd-maske.js` rendert die
  kuratierten Felder aus der Feldauswahl-Datenschicht (`pruef-ids/_regeln.js`), ordnet
  jedes Feld einer Instanz der Formular-Meta zu und meldet die Zuordnung der Engine
  (`AhbFormEngine.setzeSicht`); die Nachricht erzeugt ausschließlich
  `_engine/ahb-form-engine.js` — derselbe Weg wie im Vollformular. Die Engine kennt
  dafür einen Testmodus (fehlende Muss-Eingaben ⇒ Hinweis statt Abbruch, Muss-Referenzen
  mit REF-Platzhalter), die MaKo-Terminumrechnung (Strom 00:00 / Gas 06:00 deutscher
  Zeit, MESZ-Tabelle) und das vollständige CAV-C889 (DE1131). Die 55194-Objektdaten sind
  inhaltlich neu belegt (SEQ+ZF3/ZG0 samt Merkmalen, als Daten in `_regeln.js`).
  **Golden-Neubewertung als eigener Prüfblock:** je Ziel Diff je Prüf-ID erzeugt und den
  Mustern zugeordnet (V1 neue AHB-geführte Muss-Segmente, V2 entfallene
  Pauschal-Platzhalter bedingter Referenzen, V3 komponentenrichtige CAV/RFF/STS-Werte,
  V4 einheitliche REF-\<Qualifier\>-Platzhalter, V5 55194-Neubelegung, V6
  AHB-Segmentreihenfolge); Snapshots danach bewusst neu eingefroren
  (375/553 Nachrichten zeichengleich, 26 nur umsortiert, 152 inhaltlich begründet
  geändert). Informative Selbstvalidierungs-Befunde:
  982 → 848. Volle Regression grün (32 Läufe). → Protokoll Abschnitt 40.
- **04.08.2026** – **Phase 2 (Fortsetzung): Regel-Datenschicht statt 553 Einzeldateien.**
  Die handgepflegten `pruef-ids/<PID>.js` der vier kuratierten UTILMD-Masken (553
  Dateien) und die vier `_pid-registry.js` sind durch je EINE generierte Datendatei
  `pruef-ids/_regeln.js` ersetzt (Migration: `scripts/baue_pid_regeln.js`, mit
  JSON-Roundtrip-Garantie — die Regeln sind reine Daten, kein Code mehr). Seiten,
  Test-Harness und `pruefe_pid_konsistenz.js` laden die Datenschicht; die
  UTILMD-Seiten schrumpfen von bis zu 221 auf 32 Script-Tags.
  **Äquivalenznachweis: alle vier Golden-Snapshots blieben OHNE Update unverändert**
  — die Umstellung ist nachweislich rein strukturell. Meta-Abgleich als Vorarbeit für
  den Engine-Schritt: 93–99 % der Regel-Felder sind einer Meta-Instanz zuordenbar
  (Strom 2672/2866 bzw. 2702/2900, Gas 1043/1048 bzw. 1045/1050).
  `pruefe_paket.js` überspringt jetzt gelöschte, noch nicht committete Dateien.
  Verbleibt aus Phase 2: `generator.js` durch Engine-Sicht ersetzen (inkl.
  55194-Objektdaten ZF3/ZG0). → Protokoll Abschnitt 39.
- **04.08.2026** – **Phase 2.2: Maske an die AHB-Meta gekoppelt — alle 224 fachlichen
  Befunde behoben.** Nach Freigabe der Entscheidungsliste erzeugt die kuratierte Maske
  die betroffenen Segmente jetzt datengetrieben aus der Formular-Meta: FTX mit dem
  AHB-Qualifier (ACB) und nur, wo der AHB es führt (E1/E2); Objektdaten-Blöcke
  SEQ/CCI/CAV nur mit AHB-geführten Qualifiern je Prüf-ID (E3/E9); BGM-Dokumentenname
  und STS+7 nach AHB (E7/E8); MP-ID-Vorbelegung folgt der zulässigen Codevergabestelle
  (Modell 2: GS1-Beispiel-GLN statt 293, E6). Die Quellen-Prüfung am Original-AHB S2.1
  (Wissensdatenbank in Google Drive) entschied E4/E5: Die Meta war korrekt, die Maske
  belegte falsch — das Zugeordnete-Marktpartner-CAV heißt jetzt
  `CAV+Z91:<MP-ID>::Z39` (MP-ID in DE1131, MSB-Art in DE7110). Nachmessung: 224 → 0;
  informative Muss-Befunde 1.100 → 982. Golden-Neubewertung: 149 Nachrichten gewollt
  geändert, jede Diff-Signatur einem beschlossenen Muster zugeordnet (keine
  unerwarteten Abweichungen), Snapshots neu eingefroren. Volle Regression grün
  (32 Läufe). → Protokoll Abschnitt 38.
- **04.08.2026** – **Phase 2.1: Entscheidungsliste der fachlichen Befunde.** Neues
  Analysewerkzeug `scripts/analyse_selbstvalidierung.js` erhebt die Selbstvalidierungs-
  Befunde aller vier Golden-Ziele vollständig und klassifiziert sie: 1.100 informative
  „Muss nicht befüllt" (offener Punkt D, erwartbar) und **224 fachlich zu prüfende**
  Befunde, gebündelt in 9 Muster (E1–E9) — von falschen Platzhalter-Qualifiern
  (FTX ABO→ACB) über pauschal erzeugte Objektdaten-Blöcke ohne AHB-Grundlage bis zu
  zwei Mustern, die nur am Original-AHB entscheidbar sind (E4/E5). Ergebnis als
  `docs/ENTSCHEIDUNGSLISTE_PHASE2.md` (je Muster: Befund, Quellenlage, Empfehlung,
  Entscheidungsfeld) und `.csv` (alle 224 Einzelbefunde) — zur fachlichen Durchsicht
  durch den Auftraggeber vor dem Phase-2-Umbau. → Protokoll Abschnitt 37.
- **04.08.2026** – **CI und automatische Releases (Phase 1 der Neustrukturierung).**
  Die Auslieferungs-Konventionen sind jetzt Code statt Prosa: `scripts/pruefe_paket.js`
  prüft maschinell, dass keine BDEW-Originaldokumente versioniert sind, jede Seite mit
  `_bedingungen.js` auch die Bedingungs-Hilfe lädt, alle vier Golden-Snapshots vorhanden
  sind, keine absoluten Container-Pfade zurückkehren und Playwright exakt gepinnt bleibt
  (`npm run paket`; auch Teil der Regression). GitHub Actions: `ci.yml` fährt die
  Smoke-Regression bei jedem Push/PR und die volle Browser-Suite auf `main`, per Hand
  und wöchentlich; `release.yml` baut aus einem Git-Tag `vX.Y.Z` automatisch das
  Auslieferungs-ZIP (`EdiGen_JJJJMMTT.zip` per `git archive`, nach Paket-Prüfung und
  Smoke als Wächter) und hängt es an das GitHub-Release — die manuellen ZIP-Konventionen
  entfallen. `docs/UEBERGABE.md` ist zum kompakten Arbeitsstand-Dokument umgebaut
  (Git-Workflow statt ZIP-Staffellauf); die offenen Punkte A–F liegen als fertige
  GitHub-Issue-Texte in `docs/ISSUES_VORLAGEN.md`. README mit CI-Badge.
  → Protokoll Abschnitt 36.
- **04.08.2026** – **Git-Fundament (Phase 0 der Neustrukturierung).** Das Projekt ist
  jetzt ein Git-Repository (Ausgangs-Tag `v0.9.0-beta` = unveränderter Stand 03.08.2026);
  GitHub wird die Quelle der Wahrheit, der ZIP-Staffellauf zwischen Chats endet. Neu:
  `package.json` (`npm run smoke` / `npm run regression` / `npm run golden:update`) und der
  Regressionstreiber `scripts/regression_alle.js`, der alle vier Golden-Ziele und sämtliche
  Testskripte am Stück fährt (ersetzt die manuelle `EDIGEN_TARGET`-Aufrufliste). Playwright
  ist exakt gepinnt (1.56.1, passend zu Chromium-Build 1194). Portabilität: In 11 Test-
  skripten und 5 Python-Skripten waren absolute Container-Pfade (`/mnt/user-data/working/…`)
  verdrahtet — jetzt überall relativ zum Skriptort, Arbeitsordner der Extraktion per
  `EDIGEN_ARBEITSORDNER` übersteuerbar. `test_antwortketten`: Grün-Kriterium liest jetzt
  „keine Fehler" statt exakt `fehlerfrei` — das Warn-Badge „fehlerfrei · N bedingte Muss
  offen" (ausdrücklich „bitte fachlich prüfen"-Hinweise, z. B. [492]) ist kein Fehler;
  vorher scheiterten 4 von 35 Kettenläufen daran. Die Änderungshistorie ist aus der README
  in dieses `CHANGELOG.md` ausgelagert. Volle Regression grün (35 Läufe).
  → Protokoll Abschnitt 35.
- **03.08.2026** – **Qualifierabhängige NAD-Aufbauprüfung für alle NAD-Varianten.**
  Konsequenz aus der DE3124-Richtigstellung: Die Belegung der NAD-Gruppen hängt am
  Qualifier (Marktlokationsanschrift: C058 benutzt, C080 „Nicht benutzt" — Kunden-
  Segmente umgekehrt; MS/MR nur C082). Neues Werkzeug `werkzeuge/lies_nad_aufbau.py`
  extrahiert die Segmentlayouts der vier UTILMD-MIG (Strom 44, Gas 14 Qualifier je
  Formatstand) nach `_engine/daten/nad-aufbau.js`; der Validator prüft damit je
  NAD-Segment: benutzte/nicht benutzte Gruppen, Wiederholungszahl (etwa max 5×3124)
  und die Muss-Erstwiederholung — quellenbelegt (MIG + AF 2.17/6.10). Ein Name in
  der falschen Gruppe (C082 statt C080) oder eine Adresse am NAD+MS wird jetzt
  beanstandet; korrekt belegte NADs aller Qualifier bleiben grün. Test auf
  20 Prüfungen erweitert; Selbstvalidierung und Golden unverändert.
  → Protokoll Abschnitt 34.
- **03.08.2026** – **Richtigstellung: DE3124-Wiederholungen im NAD (C058).** Einwand des
  Auftraggebers, bestätigt durch die Quellen: Laut Allg. Festlegungen Kap. 2.17/6.10
  darf DE3124 in C058 bis zu 5-mal wiederholt werden — die zweite Komponente in
  `NAD+Z63++:LADEN !++…` ist eine vorgesehene Position, die frühere Meldung („dort ist
  kein Datenelement vorgesehen") war falsch. Der formale Mangel ist die **leere
  1. Wiederholung** (laut MIG Muss, sobald C058 genutzt wird) bei belegter zweiter —
  auf Entscheidung des Auftraggebers weiterhin als Fehler (rot) eingestuft, jetzt mit
  quellenbelegter Meldung (MIG + AF 2.17/6.10). Neue Tabelle `WIEDERHOLUNGS_DE`
  (C058/3124, C080/3036, C059/3042, FTX/4440); Lücken nach belegter 1. Wiederholung
  bleiben unbeanstandet — bei der Straße (C059: `Weg::3Lusan`) sind sie laut AF 2.17
  der Normalfall. Test auf 10 Prüfungen erweitert. → Protokoll Abschnitt 33.
- **03.08.2026** – **Validator: Werte an nicht vorgesehenen Komponenten + Segmentzähler.**
  Anlass war eine geprüfte 55013: Der Validator meldete korrekt die fehlenden
  Muss-Segmente, übersah aber den eigentlichen Fehler — in
  `NAD+Z63++:LADEN !++…` steht der Wert durch ein überzähliges „:" in der zweiten
  Komponente von C058, während das benutzte DE3124 leer bleibt; Werte an nicht
  dekodierten Komponenten waren für alle Prüfungen unsichtbar (Segment blieb grün).
  Neue Prüfung `pruefeKomponenten` in `_engine/ahb-validator.js`: erste Komponente
  eines Elements bekannt und leer + Wert an späterer, nicht vorgesehener Komponente →
  Fehler mit Wert, Position und leerem DE — das Segment wird rot. Keine Fehlalarme bei
  bekannten späteren Positionen (CTA DE3412, NAD DE3055, STS-Gruppen); Selbstvalidierung
  aller erzeugten Nachrichten unverändert. Zusätzlich zeigt die Ergebnisliste jetzt
  einen **Segmentzähler** je Segment (ab UNH = 1 wie die CONTRL-Referenz UCS DE0096;
  UNA/UNB/UNZ ohne Nummer) — Fehlerpositionen aus negativen CONTRLs sind damit direkt
  auffindbar. Neuer Test `scripts/test_validator_komponenten.js` (9 Prüfungen).
  → Protokoll Abschnitt 32.
- **03.08.2026** – **Umbau-Werkzeug: auch die Uhrzeit im UNB als ersetzt markiert.**
  Nach dem Umbau war im UNB-S004 nur das Datum (DE0017) als ersetztes Feld markiert,
  die ebenso ersetzte Uhrzeit (DE0019) nicht — beide Komponenten werden jetzt einzeln
  an den Ersetzungsbericht gemeldet, der Markierung und Auflistung steuert. Test um
  zwei Prüfungen erweitert (45/45). → Protokoll Abschnitt 31.
- **03.08.2026** – **Umbau-Werkzeug: Bedienleiste über dem Segment-Editor.** Die
  Schalter „alle Haken setzen"/„alle Haken entfernen" tragen jetzt dieselbe gelbe
  Markierungsfarbe wie die Vorgangszeilen; „Umbau zu Testnachricht" steht daneben in
  einer gemeinsamen Leiste **über** dem Editor, ebenso die Legende „beim Umbau
  ersetztes Feld …". Die Erfolgsmeldung („n Felder ersetzt") und die Auflistung der
  Ersetzungen bleiben unterhalb des Editors. → Protokoll Abschnitt 30.
- **03.08.2026** – **Umbau-Werkzeug: Vorgangsauswahl per Checkbox statt Auswahlpunkt.**
  Die Auswahl „nur diesen Vorgang" (Radio) ließ sich nicht wieder abwählen — nur auf
  einen anderen Vorgang umlenken. Jetzt trägt jede Vorgangszeile eine **vorbelegte
  Checkbox**: Abwahl und Wieder-Anwahl einzelner Vorgänge sind jederzeit möglich, auch
  **Teilmengen** (etwa 2 von 3 Vorgängen) — versehentliche Klicks sind damit umkehrbar.
  Zwei Knöpfe setzen bzw. entfernen alle Haken auf einmal; ohne einen einzigen Haken
  erscheint ein Hinweis statt einer leeren Nachrichtenhülle. Nachrichten einer
  Übertragungsdatei, deren Vorgänge sämtlich abgewählt sind, entfallen ganz; UNT-/
  UNZ-Zähler werden weiterhin an den verkürzten Umfang angepasst
  (`EdiUmbau.filterVorgaenge` löst `filterVorgang` ab). Test auf 43 Prüfungen
  erweitert. → Protokoll Abschnitt 29.
- **03.08.2026** – **Umbau-Werkzeug: Vorgangs-Markierung und Einzelvorgang-Ausgabe.**
  Eine Nachricht kann mehrere Vorgänge tragen, auch zu unterschiedlichen Prüf-IDs.
  Im Segment-Editor sind deshalb alle Zeilen mit Vorgangs-Segment (SG4 IDE) **gelb
  hinterlegt**, ebenso das **Prüf-ID-Feld** des Vorgangs (RFF+Z13, DE1154). Bei mehr als
  einem Vorgang bietet jede Vorgangszeile die Auswahl **„nur diesen Vorgang"**
  (mit Nachrichts- und Prüf-ID-Angabe): Die Testnachricht enthält dann den Kopfteil und
  genau den gewählten Vorgang; der **Segmentzähler im UNT** (DE0074) und der
  **Nachrichtenzähler im UNZ** (DE0036) werden an den verkürzten Umfang angepasst
  (`EdiUmbau.vorgaenge`/`filterVorgang`). Die Umschaltung wirkt live, „alle Vorgänge"
  stellt die volle Ausgabe wieder her. Test `scripts/test_umbau.js` auf 41 Prüfungen
  erweitert. → Protokoll Abschnitt 28.
- **03.08.2026** – **Umbau Produktivnachricht → Testnachricht** (`umbau.html`, Logik in
  `_engine/umbau.js`). Import wie im Validator (Drag & Drop / Einfügen); die Segmente der
  importierten Nachricht werden als editierbare Felder gelistet — zunächst ohne
  Vorbelegung. Erst die Schaltfläche **„Umbau zu Testnachricht"** überträgt die Werte und
  ersetzt dabei: Test-Kennzeichen UNB DE0035 = 1; UNB S004 und DTM+137 = aktueller
  Zeitpunkt; Datenaustauschreferenz, Nachrichten- und Dokumentennummer (UNB, UNH, BGM,
  UNT, UNZ) neu als 12-stellige Referenz wie in der Engine; Vorgangsnummer
  `EDIGEN{<DAR>` (je Vorgang `-02` …); erste Zeitscheibe der Verwendungszeiträume je
  Vorgang (DTM+Z25) auf das Ende des aktuellen Tages (Folgetag 00:00 deutscher Zeit,
  Regel wie Bedingung [131]); UNT-/UNZ-Zähler neu gezählt. Ersetzte Felder sind markiert,
  alle Werte bleiben editierbar; Speichern als marktkonforme Datei
  (`_engine/nachricht-speichern.js`). Der Umbau arbeitet **generisch auf der
  Segmentstruktur** — auch Nachrichten mit unbekannter Prüf-ID oder fremdem
  Nachrichtentyp werden umgebaut (Vorgangsnummer/Zeitscheiben nur, wo vorhanden), damit
  das Werkzeug wechselnde Prüf-ID-Bestände übersteht. Mehrere Nachrichten je
  Übertragungsdatei werden unterstützt (fortlaufende Referenzen je UNH). Startseite um
  den Einstieg ergänzt; neuer Test `scripts/test_umbau.js` (29 Prüfungen), Gegenprobe:
  eine umgebaute Golden-55016 validiert fehlerfrei. → Protokoll Abschnitt 27.
- **02.08.2026** – **Prozessketten über Use-Case-Grenzen: Kündigung → Lieferbeginn →
  Folge-Use-Cases.** Zwei neue Absprünge nach GPKE Teil 2: (1) Die **Bestätigung der
  Kündigung** (55017, Gas 44017) bietet jetzt die **Anmeldung** des Lieferbeginns
  (55001/55077, Gas 44001) an — der LFN (Empfänger der Bestätigung) wird Absender, das
  Vertragsende (DTM+93) wird übernommen, der Netzbetreiber bleibt bewusst offen (UC
  „Kündigung", Weitere Anforderungen: Kündigung ist dem Lieferbeginn vorzuschalten).
  (2) Die **Bestätigung der Anmeldung** (55002/55078) erhält eine eigene Kette mit den
  nachgelagerten Use-Cases — Abrechnungsdaten Netznutzungs- und Bilanzkreisabrechnung
  (55218, 55126, 55672) und die Stammdatenänderungen des NB (55175, 55225, 55615–55620,
  55691) — samt Marktlokation, Lokationsbündel und Verwendungszeitraum ab Lieferbeginn
  (UC „Lieferbeginn", **Nachbedingung im Erfolgsfall**). Die Kündigung selbst (55016)
  und Ablehnungen (55018, 55003) lösen keine Folge-Use-Cases aus. Umgesetzt im
  Werkzeug `werkzeuge/baue_prozessketten.py` (GPKE-Folgen mit Auslöser „start" /
  „bestaetigung"), Daten neu erzeugt (`_engine/daten/prozessketten.js`, 357/344 Ketten),
  Test `scripts/test_folgenachrichten.js` von 38 auf 80 Prüfungen erweitert.
  → Protokoll Abschnitt 26.
- **02.08.2026** – **Lizenzabschnitt: Abhängigkeit von der Zugänglichkeit der
  BDEW-Dokumente.** Neuer Hinweis unter [Lizenz](#lizenz): Das Projekt steht und fällt
  mit den frei zugänglichen BDEW-Lesefassungen (vor allem den auswertbaren DOCX); sind
  künftige Fassungen nur noch als schlecht auslesbare PDF verfügbar, kann die Datenbasis
  im schlechtesten Fall nicht mehr nachgeführt werden. Die kostenpflichtigen
  XML-/JSON-Fassungen wären zuvor auf Vereinbarkeit ihrer Nutzungsbedingungen mit der
  MIT-Lizenz zu prüfen und scheiden andernfalls aus.
- **02.08.2026** – **Nachricht speichern auf allen Seiten.** Die erzeugte Nachricht ließ
  sich bisher nur in den kuratierten UTILMD-Masken als Datei sichern; in den übrigen
  17 Nachrichtentypen, in den Antwort- und Folgeformularen und im Validator fehlte die
  Möglichkeit. `_engine/nachricht-speichern.js` stellt sie jetzt überall bereit und bildet
  den Dateinamen nach den **Allgemeinen Festlegungen, Abschnitt 2.12**:
  `Nachrichtentyp_Anwendungsreferenz_von_an_yyyymmdd_DAR.txt`. Alle Angaben werden aus der
  Nachricht selbst gelesen (UNH DE0065, UNB DE0026/DE0004/DE0010/DE0020) — deshalb gilt
  dieselbe Funktion für jeden Typ, für Antwortnachrichten und für eine im Validator
  eingelesene Datei. Die Datei trägt die Segmente ohne Zeilenumbrüche und ist nach
  **ISO 8859-1** kodiert, passend zum Zeichensatz UNOC aus UNB DE0001; zuvor wurde UTF-8
  geschrieben, womit Umlaute in Freitexten beim Empfänger falsch angekommen wären.
  Mitbehoben: Die **Anwendungsreferenz (UNB DE0026)** stand in der Engine an zehnter statt
  an siebter Stelle des UNB — solange kein AHB das Element führt, war die Ausgabe
  zeichengleich, mit der ersten Fassung, die es füllt, wäre der Fehler durchgeschlagen.
  Nachweis: `scripts/test_nachricht_speichern.js` (Namensbildung gegen beide Beispiele des
  Dokuments, 42 gespeicherte Nachrichten über alle 40 Generatorseiten, den Validator und
  den Weg über eine Folgenachricht).

- **02.08.2026** – **Extraktionswerkzeuge im Repository.** Der Ordner `werkzeuge/`
  (22 Python-Skripte) liegt jetzt im Paket — README und Arbeitsprotokoll verwiesen an
  vielen Stellen darauf, ohne dass er beilag. Damit ist der Weg vom BDEW-Dokument zur
  Datendatei durchgängig nachvollziehbar und mit einer neuen Dokumentfassung
  wiederholbar: AHB-Leser für beide Tabellenlayouts, Bedingungsauswertung, STS-Struktur
  aus dem MIG, Prozessketten und der EBD-Leser samt Aufschlüsselung der
  Entscheidungsbäume. `werkzeuge/LIESMICH.md` beschreibt Voraussetzungen, Arbeitsordner,
  Reihenfolge und die Fallstricke (insbesondere: `baue_form_meta.py` überschreibt alle
  Formular-Metas). Die BDEW-Dokumente selbst bleiben außen vor.

- **02.08.2026** – **Bildschirmaufteilung und Kalender.** Die Eingabemaske endet jetzt am
  unteren Fensterrand statt bei starren `85vh`: `_engine/layout.js` rechnet ihre Höhe aus
  dem tatsächlich sichtbaren Bereich (Fensterhöhe abzüglich Seitenkopf und Fußzeile) und
  führt sie bei Größenänderung, Bildlauf und Formularaufbau nach. Damit ist die
  Bildlaufleiste samt unterem Pfeil vollständig sichtbar — auf einem 13-Zoll-Laptop wie
  auf einem 24-Zoll-Monitor; stehen die Spalten untereinander, bleibt die Seite selbst der
  Scrollbereich. Der Datumskalender ist kein nativer Browser-Picker mehr, sondern ein
  eigenes Blatt (`_engine/kalender.js`): rechtsbündig zum Datumsfeld, unterhalb der
  Eingabezeile in der oberen Bildschirmhälfte, oberhalb in der unteren, in beiden
  Richtungen an den Fensterrand geklemmt. Er trägt Monats- und Jahresnavigation, bei
  Zeitfeldern eine Uhrzeit und die Schaltflächen Heute/Leeren/Schließen, folgt der
  Hell-/Dunkel-Wahl und ersetzt zugleich die zweite Kalender-Umsetzung in der kuratierten
  Maske. Nachweis: `scripts/test_layout_kalender.js` (60 Höhenmessungen in drei
  Fenstergrößen, 120 Kalenderöffnungen über 20 Generatorseiten, Klapprichtung je
  Bildschirmhälfte).

- **02.08.2026** – **Vorgangsnummer mit einheitlichem Namensaufbau.** Die Vorgangsnummer
  (SG4 IDE DE7402) lautet jetzt durchgängig `EDIGEN{<Datenaustauschreferenz>` — vorher
  trug nur die kuratierte UTILMD-Maske ein Präfix (`TEST{`), während die zentrale Engine
  die Referenz mit angehängter Positionsnummer vorbelegte. Damit tragen Anfrage und
  Antwortnachricht denselben, als EdifactGenerator-Vorgang erkennbaren Aufbau; bei
  mehreren Vorgängen je Nachricht zählt ein Zusatz `-02`, `-03` … durch. Der neue Test
  `scripts/test_vorgangsnummer.js` prüft 1.140 Vorgangsnummern über alle Generatorseiten
  beider Formatstände und hält die beiden Definitionsstellen (`_engine/generator.js`,
  `_engine/ahb-form-engine.js`) zusammen. Dabei aufgefallen und mitbehoben:
  - **Drei Prüf-IDs aus dem Formatstand 202604 entfernt** (Strom 55693/55694, Gas 44183):
    Sie standen in der Auswahl der kuratierten Masken und in der Prozess-Meta, obwohl der
    AHB sie erst ab 202610 führt. Ohne Regeldatei erzeugte die Maske eine Nachricht aus
    reinen Platzhaltern (`ABSENDER`, `DOC-NUM`, `VORGANG`).
  - **Keine Platzhalter-Nachrichten mehr:** Fehlt die Regeldatei einer Prüf-ID, bricht
    `generateEdifact()` mit einem Hinweis ab, statt eine unbrauchbare Nachricht
    auszugeben, die wie eine gültige Testnachricht aussieht.

- **02.08.2026** – **Vollständiger Abgleich aller Prüf-ID-Nachrichten.** Ein neues
  Werkzeug (`scripts/pruefe_pid_konsistenz.js`) prüft jede Prüf-ID gegen ihre Quellen:
  Auswahllisten und Formularfelder gegen den AHB, Abhängigkeiten auf erreichbare Codes,
  Prozess-Meta (Transaktionsgrund, EBD-Nummer, Antwortcode, Cluster) gegen AHB und
  Entscheidungsbäume, STS-Codes gegen die MIG-Struktur, EBD-Referenzen gegen die
  gelesenen Diagramme. Der erste Lauf meldete **1.020 Befunde**, nach der Bereinigung
  sind es **null**:
  - **416 ungenutzte Regeldateien entfernt.** Außerhalb der vier kuratierten
    UTILMD-Masken band keine Seite ihre `<PID>.js` mehr ein — die Engine arbeitet seit
    der Konsolidierung mit `_form-meta.js`. Die Altdateien wichen inzwischen an 403
    Stellen vom AHB ab; das Paket schrumpft von 24 auf 22 MB.
  - **90 Formularfelder ohne AHB-Grundlage entfernt** (LOC+Z16/Z21, DTM+93, RFF+ACW …
    in Prüf-IDs, deren AHB diese Segmente nicht führt), 4 Platzhalter-Auswahlfelder
    („Zustimmung"/„Ablehnung") durch die EBD-Auswahl ersetzt.
  - **143 Angaben der Prozess-Meta korrigiert** (`werkzeuge/korrigiere_prozess_meta.py`):
    11 Transaktionsgründe, 54 EBD-Nummern und 78 Antwortcodes, die im jeweiligen
    Entscheidungsbaum nicht vorkamen oder zum falschen Cluster gehörten.
  - **Drei hart kodierte Prozessregeln an die Feldexistenz gebunden** — die
    Lokationsregel [348] schlug auch in Antwortnachrichten an, die gar kein LOC führen.
  - **Ein Extraktionsfehler behoben:** „EBD Nr. E_0286" war in IFTSTA als Code „E_028"
    gelesen worden.
  - **Entscheidungsbäume vollständig gelesen:** Ein Prüfschritt kann einen Antwortcode
    *und* einen Folgeschritt tragen (E_0043 Schritt 11) — bisher endete die Auswertung
    dort, wodurch Codes dahinter unerreichbar schienen. Statt aller Wege speichert der
    Leser jetzt je Code die zwingenden Antworten, ermittelt über eine
    Dominator-Analyse (linear statt kombinatorisch; ein Zwischenstand mit vollständiger
    Wegaufzählung erzeugte 1,6 GB).

  Beigelegt ist ein eigenes Paket mit dem EBD-Leser und der aufgeschlüsselten
  Baumstruktur: je Kapitel eine Datei (357 bzw. 350, gruppiert nach E/S/G/GS), dazu
  Übersicht, Sammelfassungen und die maschinenlesbare Gesamtfassung.

- **30.07.2026** – **Antwortcodes folgen den Prüfschritten des Entscheidungsbaums.**
  Drei Punkte:
  1. **Startseite aufgeräumt.** Das Themenfeld führt nur noch Themen mit
     Nachrichtentypen. Die reinen Verzeichniskategorien des BDEW (Codelisten,
     API-Webdienste, Formatübergreifende Dokumente, Redispatch, Regelungen zum
     Übertragungsweg) enthalten keine EDIFACT-Nachricht und sind daher nicht mehr
     wählbar — sie erscheinen automatisch wieder, sobald ein Generator dazukommt.
  2. **Alle Formularblöcke tragen ihre Statusfarbe.** „Muss-bedingt" und „Soll" hatten
     keine CSS-Regel und blieben ungefärbt — betroffen war unter anderem SG5 LOC+Z16
     („ID der Marktlokation"). Beide sind jetzt wie „bedingt" gekennzeichnet, mit
     Zusatz „(MUSS, bedingt)" bzw. „(SOLL)" am Feld.
  3. **Antwortcodes nach dem Entscheidungsbaum gefiltert.** Bisher wurden alle Codes des
     EBD zum passenden Cluster angeboten. Ein EBD führt aber über Prüfschritte zu seinen
     Codes, und manche Schritte fragen nach etwas, das in der Nachricht bereits steht.
     In E_0614 (Kündigung Vertrag prüfen) fragt Schritt 10 „Wurde im Geschäftsvorfall
     angegeben, dass es sich um eine verbrauchende Marktlokation handelt?" — nur der
     Nein-Zweig führt zu A12/A17. Wer im STS+7 die Ergänzung ZW4 meldet, bekommt sie
     jetzt nicht mehr angeboten (55017: A03/A09 statt A03/A09/A12/A17), beim Wechsel auf
     ZW3 dreht sich die Liste um. Die Prüfschritte und die Wege zu jedem Code stehen in
     `_engine/daten/ebd-pfade.js` (154 Entscheidungsbäume je Formatstand, gelesen mit
     ebdamame); welche Fragen sich aus dem Formular beantworten lassen, regelt eine
     kuratierte Tabelle in `_engine/antwortcode-auswahl.js` — Lokationsart
     (verbrauchend/erzeugend/Tranche/ruhend), Geschäftsvorfall 1–3 und die pauschale
     Marktlokation. Alle übrigen Fragen (Fristen, Vertragslage, Vollmacht, Systemstände
     des Empfängers) kann nur der Absender beantworten; sie bleiben unbewertet und ihre
     Codes wählbar. Der Filter räumt die Auswahl nie leer: Bliebe nichts übrig, bleiben
     alle Codes stehen. Wirkung: 88 Konstellationen, 454 nicht erreichbare Codes.
     Nachweis: `scripts/test_ebd_abhaengigkeiten.js` (267 Antwortnachrichten).
     Nebenbei: Vier Prüf-IDs (55017/55018 und ihre 202610-Zwillinge) führten im Feld
     „Status der Antwort" noch die Platzhalter „Zustimmung"/„Ablehnung" — sie zeigen
     jetzt ebenfalls die EBD-Auswahl.

- **30.07.2026** – **Formular: Zeitangaben, Vorbelegungen, Antwortcodes, Ansprechpartner.**
  Vier Verbesserungen aus der Anwendung:
  1. **Zeitangabe sichtbar.** Unter jedem Datumsfeld steht jetzt der Wert, der in die
     Nachricht geht, samt Lesart: `EDIFACT: 202608312200?+00:303 · 01.09.2026 00:00 MESZ
     = Tagesende 31.08.2026 24:00`. EDIFACT führt Termine in UTC, ein Termin „zum
     01.09." ist das Tagesende des Vortages — ohne den Hinweis wirkte die erzeugte
     Zeile wie ein anderer Tag als die Eingabe. Beim Gas wird der Beginn des Gastages
     (06:00) ausgewiesen, beim Nachrichtendatum die Uhrzeit der Erstellung.
  2. **Transaktionsgrundergänzung sinnvoll vorbelegt.** Regelfall ist die verbrauchende
     Marktlokation (ZW4); nennt der Anwendungsfall eine Erzeugung oder eine Tranche,
     gilt ZW3 bzw. ZW5. Bisher stand dort der erste Code der AHB-Liste.
  3. **Antwortcodes auch in den Vollformularen und allen übrigen Nachrichtentypen.**
     Das Feld „Code des Prüfschritts" (STS+E01/Z35) ist jetzt überall ein Auswahlfeld
     aus dem im AHB genannten EBD, gefiltert nach Cluster — die Bedingung am
     Datenelement sagt, welches gilt ([360] Zustimmung, [359] Ablehnung), ersatzweise
     die Prozess-Meta oder die Bezeichnung des Anwendungsfalls. Die EBD-Nummer (DE1131)
     zieht bei mehreren zulässigen EBD automatisch nach. Die Auswahl steht jetzt in
     `_engine/antwortcode-auswahl.js` — dieselbe Logik für kuratierte Masken und Engine.
  4. **Ansprechpartner (CTA/COM) nicht mehr vorbelegt.** Der AHB führt die
     Segmentgruppe überwiegend als „Kann"; ohne Eingabe entfallen die Segmente. Neu
     sind zwei optionale Felder (Name, E-Mail). Wo der AHB die Gruppe als „Muss" führt
     (87 Prüf-IDs, u. a. PARTIN, ORDERS/ORDRSP SG5, QUOTES/REQOTE), entstehen weiterhin
     Beispielangaben — mit Hinweis.

  Nebenbei bereinigt: Die ORDERS-Seiten luden noch eine zweite, veraltete Formular-Meta
  (`_orders-meta.js` ohne Segmentgruppen-Ausdrücke); sie nutzen jetzt wie alle anderen
  `_form-meta.js`. Die verwaiste `_mscons-meta.js` ist entfernt. Golden-Snapshots Strom
  bewusst neu gesetzt (21 Nachrichten mit ZW4 statt ZW3).

- **30.07.2026** – **Aufbau des STS-Segments (Transaktionsgrund und Ergänzung).** Das
  STS-Segment führt die Gruppe C556 („Statusanlaß") mehrfach — in UTILMD Strom dreimal,
  jede mit dem Datenelement 9013:
  `STS+7++<Transaktionsgrund>+<Ergänzung>+<Ergänzung für Lieferende bei befristeter
  Anmeldung>` (MIG-Beispiel `STS+7++E01+ZW4+E03'`). Weil die AHB-Tabelle alle drei
  „DE 9013" nennt, lagen ihre Codes bisher in einem einzigen Mehrfachauswahlfeld und der
  Generator schrieb nur den ersten Wert — aus E03 + ZW4 wurde `STS+7++E03'` ohne
  Ergänzung. Neu gelesen wird der Segmentaufbau jetzt direkt aus den MIG
  (`werkzeuge/lies_sts_struktur.py` → `_engine/daten/sts-struktur.js`); jedes
  Datenelement der Formular-Meta trägt seine Stelle im Segment
  (`werkzeuge/teile_sts_positionen.py`, 96 Instanzen zerlegt). Formular, Generator und
  Validator arbeiten damit positionsgenau:
  - eigenes Auswahlfeld je Wiederholung (Transaktionsgrund, Ergänzung, Ergänzung für
    befristetes Lieferende) statt einer vermengten Mehrfachauswahl;
  - die Zeitraum-ID (DE 9012) steht als viertes Unterelement derselben Gruppe:
    `STS+E01++A01:E_0004::2'` statt bisher `…+2'`; ebenso die ID der betroffenen
    Lokation in `STS+Z35++A32:E_0624+ZW5:::20072281644'`;
  - die kuratierten UTILMD-Masken unterscheiden Grund und Ergänzung nicht mehr am
    Codemuster, sondern an der MIG-Codeliste (ZX6 „Änderung Daten der MaLo" ist ein
    Grund, ZX0 „Fall 3" eine Ergänzung) und bieten für 55013/55014/55015/55600/55602 das
    neue Feld „Ergänzung für Lieferende bei befristeter Anmeldung" an;
  - der Validator meldet einen Code an falscher Stelle als Fehler („Code ZW3 steht in
    Element 3, gehört laut MIG aber als Transaktionsgrundergänzung in Element 4").
  Fachlich korrigiert: In 55013/55014/55015 waren E01/E03 als Transaktionsgrund
  gelistet, obwohl der AHB sie dort nur als Ergänzung für das befristete Lieferende
  führt; Vorgabe ist jetzt E06 (Ersatzbelieferung). Golden-Snapshots Strom bewusst neu
  gesetzt (47 bzw. 48 Nachrichten). Nachweis: `scripts/test_sts_aufbau.js`
  (748 STS-Segmente, 94 mit Ergänzung, 89 mit Zeitraum-/Lokations-ID).

- **30.07.2026** – **Bildschirmaufteilung.** Das Ausgabefeld ist jetzt 112 Zeichen breit
  (Maßstab: längste reguläre Segmente wie UNB und Adress-NAD) — ein Segment je Zeile,
  nur Freitexte brechen um. Die Folgenachrichten stehen in einer festen, schmalen
  Spalte (320 px) mit Prüf-ID und Kurzbeschreibung; sie hängt sich als dritte Spalte
  ins Raster und rutscht erst unter rund 1.660 px Fensterbreite darunter. Die
  Engine-Seiten nutzen bis 2.000 px Seitenbreite.

- **30.07.2026** – **Antwortcodes aus den Entscheidungsbaum-Diagrammen.** Grundlage ist
  jetzt das Hochfrequenz-Werkzeug **ebdamame** auf der DOCX-Fassung des EBD-Dokuments
  (`werkzeuge/ebd_docx_leser.py`, Spiegel `eem/edi_energy_de`, je Formatstand die
  Fassung mit dem jüngsten Dokumentstand: EBD 4.2 vom 23.06.2026 und EBD 4.3 vom
  01.10.2026). Die reinen Codelisten-Kapitel (S_/G_-Schlüssel mit den Antwortcodes der
  Servicenachrichten), die ebdamame nicht konvertiert, liefert `ebd_pdf_leser.py` aus
  der PDF-Fassung; beide Quellen werden zusammengeführt. Zusammen: 357 bzw. 350 EBD mit
  2.194 bzw. 2.180 Codes, davon rund 1.450 mit Cluster. Das Feld „Status der Antwort" ist jetzt ein Auswahlfeld: Die
  gültigen EBD kommen aus dem AHB (STS+E01 DE1131), die Codes aus dem EBD — gefiltert
  nach Cluster, also Zustimmungscodes in Bestätigungen und Ablehnungscodes in
  Ablehnungen. Der Validator beanstandet Codes des falschen Clusters. Korrigiert:
  10 Prüf-IDs trugen einen Code des falschen Clusters (55064: A01 ist in E_0009
  Ablehnung), 12 verwiesen auf ein EBD, das der AHB nicht führt, und 32 Gas-Antworten
  trugen Codes fremder Listen. Golden-Snapshots bewusst neu gesetzt. Nachweis:
  `scripts/test_antwortcodes.js` 12/12.

- **30.07.2026** – **Konsolidierung: eine Datenhaltung, eine Prüflogik.** Die zweite
  Kopie der AHB-Struktur (`pruef-ids/ahb-vollform/`, 553 Dateien) ist abgeschafft —
  Vollformular und Validator lesen `pruef-ids/_form-meta.js` wie alle anderen
  Nachrichtentypen; das Paket schrumpft von 32 auf 24 MB. Die eigene Importprüfung der
  UTILMD-Masken (`_engine/validator.js`, 548 Zeilen) ist durch
  `_engine/import-pruefung.js` ersetzt, die den zentralen `ahb-validator.js` nutzt:
  Jede Maske prüft jede Nachricht gegen deren eigenes AHB/MIG und weist die Herkunft
  aus. Dabei behoben: kontextabhängiges Feldformat für STS DE9012, Artikelnummern-
  Codeliste als Auszug gekennzeichnet, neue Schicht `daten/ahb-ergaenzungen.js` für
  Segmente aus AHB-Kapiteln außerhalb der Prüf-ID-Tabellen (Produktpaket-Block), und
  ein Parser-Unterschied in `folgenachrichten.js`, der alle Feldübernahmen hätte leer
  laufen lassen. Prüf-ID-Bezeichnungen kommen projektweit aus der Anwendungsübersicht.
  Testlage unverändert grün; Selbstvalidierung jetzt 475 Befunde (andere, strengere
  Grundlage — nicht mit den früheren 253 vergleichbar).

- **29.07.2026** – **Verwendungszeitraum über alle Nachrichten abgeglichen.** Der AHB
  führt ihn in 90 (202604) bzw. 92 (202610) Prüf-IDs — UTILMD Strom und UTILTS — mit
  sechs Qualitäten: Z49/Z53 (gültige/keine Daten) bei der Datenübermittlung sowie
  Z47/Z54 (im System vorhanden/nicht vorhanden) und Z48/Z55 (erwartet/nicht erwartet)
  bei den Rückmeldungen des Datenclearings. Die Engine erkannte nur Z49/Z53 und konnte
  die Gruppe für 43 bzw. 44 Prüf-IDs nicht wiederholen; die kuratierte Maske ließ die
  SG6-Gruppe in 48 Prüf-IDs ganz weg, weil sie an eine feste Liste von
  Transaktionsgründen gebunden war statt an den AHB der Prüf-ID — Rückmeldungen
  verwiesen in STS+E01 auf eine Zeitraum-ID, die die Nachricht nicht führte. Beides ist
  behoben, die Qualitätsauswahl kommt je Prüf-ID aus der AHB-Datenbasis. Golden-
  Snapshots Strom bewusst neu gesetzt (47 bzw. 48 Prüf-IDs mit zusätzlichem
  RFF+Z47::1/RFF+Z49::1), Gas unverändert. Nachweis: `scripts/test_zeitscheiben.js`
  12/12 inklusive Abdeckung aller betroffenen Prüf-IDs.

- **29.07.2026** – **Verwendungszeitraum der Daten in zwei Zeitscheiben.** Nach einem
  Lieferbeginn meldet der Netzbetreiber die Stammdaten mit zwei Zeiträumen: bis zum
  Lieferbeginn „Keine Daten" (SG6 RFF+Z53), ab dem Lieferbeginn „Gültige Daten"
  (RFF+Z49). Die Formular-Engine kann die SG6-Gruppe jetzt wiederholen
  („+ weiterer Verwendungszeitraum") und vergibt die Zeitraum-ID nach Bedingung [126];
  die Folgenachrichten einer 55001 belegen beide Scheiben aus DTM+137 und DTM+92 vor
  ([131] Beginn frühestens am Folgetag, [471] letzte Scheibe ohne Ende). Dabei behoben:
  die Engine gab das DE1156 nie aus (`RFF+Z49::1`), und übernommene Zeitpunkte wurden
  nicht in Ortszeit zurückgerechnet — in der Sommerzeit zwei Stunden Versatz. Die
  kuratierte Maske bietet die zweite Zeitscheibe über eigene Felder an. Nachweis:
  `scripts/test_zeitscheiben.js` 8/8 (Zeitzone Europe/Berlin), Golden 189 unverändert.

- **29.07.2026** – **Prüfgrundlage folgt der Nachrichtenversion.** Die Importprüfung der
  UTILMD-Masken hatte die erwartete UNH-Kennung fest als `UTILMD:D:11A:UN:S2.2`
  verdrahtet: Eine S2.1-Nachricht wurde auch auf der 202604-Seite als „Version
  unerwartet" gemeldet, auf den Gas-Seiten galt ohnehin G1.1/G1.2. Die Sollkennung
  kommt jetzt aus `formatConfig.unhKennung`, ebenso die Sparte für die
  Sommer-/Winterzeitprüfung. Trägt eine Nachricht eine fremde Kennung, benennt die
  Maske die zuständige Stelle aus der Validator-Registry, unterlässt alle AHB-/MIG-
  abhängigen Prüfungen (nur noch Syntax) und bietet die Übergabe an den universellen
  Validator an (`validator.html#pruefe=…`), der Formatstand, Sparte und Prüf-ID aus
  der UNH-Kennung selbst bestimmt. Nachweis: `scripts/test_version_zustaendigkeit.js`
  40/40.

- **29.07.2026** – **Bedingungs-Hilfe auch in den AHB-Vollformularen.** Die vier
  `vollformular.html` banden weder `bedingung-hilfe.js` noch die Bedingungstexte ein —
  dort fehlten die Fragezeichen-Symbole, was beim Absprung aus einer Folgenachricht
  auffiel. Beide Skripte sind ergänzt, `scripts/test_bedingung_hilfe.js` prüft die
  Vollformulare jetzt mit (Vollnachweis über alle 553 Prüf-IDs: 11.732 Ausdrücke,
  alle mit Symbol, kein Verweis ohne Klartext). Nebenbefund behoben: Das Auswahlfeld
  zeigte nur die Nummer ohne Bezeichnung; die Bezeichnungen kommen jetzt aus der
  Anwendungsübersicht statt aus der AHB-Extraktion, deren Texte Trennartefakte aus
  dem DOCX-Zeilenumbruch tragen („Bestätigun g Anmeldung", 52 Fälle).

- **29.07.2026** – **Marktpartnerrollen und Stammdatenänderungen.** Die
  Folgenachrichten ordnen Absender und Empfänger jetzt über die Rolle im
  Prozessschritt zu statt über einen pauschalen Richtungstausch. Jede Kette führt die
  Rollen der Quellnachricht (`quelleVon`/`quelleAn`), jeder Schritt seine eigenen; die
  Auflösung erfolgt in vier Stufen (gleiche Bezeichnung · gleiches Basiskürzel · Bezug
  auf die Ursprungsnachricht · verwandte Rolle wie LF/LFN) und nur bei Eindeutigkeit.
  Rollen, die die Quellnachricht nicht führt — etwa der alte Lieferant bei einer
  Anmeldung des neuen —, bleiben leer, orange markiert und mit Hinweistext; geraten
  wird nichts. Der Bereich bündelt die Nachrichten nach Empfänger. Neu angeboten
  werden die Stammdatenänderungen des Netzbetreibers an den Lieferanten: 55615 (NeLo),
  55616 (MaLo), 55617 (TR), 55618 (SR), 55619 (Tranche), 55620 (MeLo), 55691
  (Paket-ID), 55175 (Lokationsbündelstruktur) und 55225 (Blindarbeits-Abrechnungsdaten)
  — für 55001 damit 20 Folgenachrichten. Nachweis: `scripts/test_folgenachrichten.js`
  38/38.

- **29.07.2026** – **Folgenachrichten eines Geschäftsprozesses.** Aus einer vorliegenden
  Nachricht lassen sich die weiteren Nachrichten ihres Use-Cases als vorbefüllte
  Testnachrichten erzeugen — im Generator, im Vollformular und im Validator. Für 55001
  sind das elf Nachrichten des Use-Cases „Lieferbeginn" (55002/55003, 55036, 55010–55012,
  55037/55038) samt der nachgelagerten Abrechnungsdaten 55218/55126/55672. Übernommen
  werden getauschte Marktpartner, Marktlokation, Termine und Transaktionsgrund; die
  Vorgangsnummer der Quelle wird zur Referenz RFF+TN, die Antwort erhält eine eigene.
  Nicht ableitbare Angaben bleiben leer. Grundlage: `_engine/daten/prozessketten.js`
  (697 Ketten, 3.959 Folgenachrichten). Dabei behoben: die UTILMD-Vollformulare beruhten
  auf veralteten Extraktionsdaten (553 Dateien neu erzeugt), die Vollformularseiten
  brachen mit „ahbVollformMeta is not defined" ab, und der Validator verlangte
  Muss-Segmente, deren Bedingung an der Segmentgruppe hängt (jetzt berücksichtigt).

- **28.07.2026** – **Bedingungs-Hilfe vollständig.** Das Fragezeichen-Symbol erscheint
  jetzt an jedem Feld, für das der AHB eine Bedingung führt: an der Segmentgruppe
  (deren Ausdruck bisher gar nicht angezeigt wurde), am Segment, an jedem Datenelement
  in allen Feldarten, an Bedingungen einzelner Codewerte und am Format-Datenelement
  DE2379. Auf den vier UTILMD-Seiten gab es zuvor kein einziges Symbol — der Generator
  gab keinen Ausdruck aus und die dortigen Bedingungsdateien stellten ihre Texte nicht
  unter `window.EdiBedingungen` bereit. Neu erklärt werden außerdem die übergreifenden
  Zeitpunktbedingungen [UB1]/[UB2]/[UB3] und die Paketangaben [1P0..1]. Nachweis über
  alle 968 Prüf-IDs: 7.212 Ausdrücke, alle mit Symbol; 13.123 Verweise aufgelöst, keiner
  ohne Klartext; 0 AHB-Bedingungen unerreichbar (`scripts/test_bedingung_hilfe.js`).

- **28.07.2026** – **Vollständiger AHB-Abgleich aller 965 Prüf-IDs beider Formatstände.**
  Zwei eigene AHB-Leser (`nested`/`tabs`) erschließen jetzt auch die DOCX mit
  verschachtelten Tabellen, an denen kohlrahbi scheitert — die Datenbasis deckt alle
  Nachrichtentypen ab (vorher 544 von 965 Prüf-IDs). Je Prüf-ID sind sämtliche
  Datenelemente mit Muss/Kann/X-Status, Bedingungsausdrücken und Codewerten in
  `pruef-ids/_form-meta.js` hinterlegt (23.311 Segmentinstanzen, 55.929 Datenelemente,
  50.521 Codewerte). Neu: Segmentgruppen tragen ihren eigenen Bedingungsausdruck
  (`sgExpr`), und eindeutig auswertbare Bedingungen schalten abhängige Felder im
  Formular (`schalter` bzw. `abhaengig`) — etwa SG5 LOC+Z16 gegenüber LOC+Z22 je
  nach Transaktionsgrundergänzung ZW4/ZAP in Prüf-ID 55001. Der Generator übernimmt
  ausgeschlossene Segmente nicht mehr in die Nachricht und meldet fehlende
  Pflichtangaben bedingter Segmente als Fehler. Korrigiert außerdem: 52 Codelisten in
  den UTILMD-Regeldateien (u. a. die Platzhalterliste ZW4/ZW3/ZW5 im STS+7),
  2.497 im AHB geführte, bisher fehlende Segmente ergänzt, 14 `_bedingungen.js` mit
  ungültigem JavaScript repariert (unmaskierte Zeilenumbrüche — die Bedingungs-Hilfe
  war auf diesen Seiten ohne Funktion), Bedingungs-Hilfe jetzt in allen 36
  Generator-Seiten eingebunden. Protokoll: `docs/Pruefid-Abgleich_20260728.md` und
  `docs/Pruefid-Abgleich_20260728.csv`.
- **28.07.2026** – Hochfrequenz-Toolchain für die neuen edi_energy-Formatversionen nutzbar
  gemacht: **migmose** (MIG-Reader) und **kohlrahbi** (AHB-Scraper) lesen die neue
  Dateibenennung und bevorzugen die frei lesbare konsolidierte Fassung (`_ooox_`). Beide
  Formatstände komplett extrahiert (FV2604: 349 Prüf-IDs / 11 Typen; FV2610: 195 Prüf-IDs) als
  Segment-Muss/Kann/Soll-Rohdaten für die laufende Neu-Validierung. Patches, Daten und
  Statusbericht liegen außerhalb des Repos im Übergabepaket. Offener Punkt: einige neue DOCX
  (u. a. UTILMD Gas 1.2 in FV2610) nutzen eine unregelmäßige Zell-Verschmelzung im Tabellenkopf,
  an der python-docx' Grid-Rekonstruktion scheitert – die Prüf-IDs sind vorhanden, brauchen aber
  einen Roh-XML-Zellenleser (siehe `Übergabe.md`).
- **28.07.2026** – Startseite: „gültig bis"-Hinweis aus der Formatversions-Auswahl entfernt.
- **~26.07.2026** – Bedingungs-Hilfe: pro AHB ausgelagerte Bedingungstexte (`_bedingungen.js`),
  Hilfesymbol (Fragezeichen im Kreis) mit Symbolerklärung (∧/∨/⊻) und referenzierten
  Bedingungstexten in Generator- und Validator-Masken; ahbicht-gestützte harte „Muss [nn]"-Prüfung.
- **~26.07.2026** – UTILMD-Prüf-ID-Auswahl nach AHB-Kapitel aufsteigend sortiert (`kapitel-sort.js`).
- **~25.07.2026** – Validator-Fix: fehlende MUSS-Angaben werden nicht mehr als korrekt gewertet.
- **~24.07.2026** – GitHub-Pages-Fix (`.nojekyll`), README + MIT-Lizenz.
