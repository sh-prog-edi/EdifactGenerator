// 202604_ORDCHG.js - Grundlage des Versionsvergleichs: ORDCHG AHB 1.0a Stand 01.10.2024.
// MASCHINELL ERZEUGT durch werkzeuge/baue_vergleichsdaten.py (Aufbau siehe dort) - nicht von Hand pflegen.
var vergleichsdaten = {
"quellen":{
"ahb":"ORDCHG AHB 1.0a Stand 01.10.2024",
"mig":"ORDCHG MIG 1.1 Stand 26.07.2024",
"pid":"Anwendungsübersicht 3.3 Stand 29.06.2026"
},
"bedingungen":{
"1":"MP-ID nur aus Sparte Strom",
"2":"Wenn BGM+Z51 (Sperrung) vorhanden",
"3":"Wenn BGM+Z52 (Entsperrung) vorhanden",
"4":"wenn im DE3155 in demselben COM der Code EM vorhanden ist",
"5":"wenn im DE3155 in demselben COM der Code TE / FX / AJ / AL vorhanden ist",
"494":"Das hier genannte Datum muss der Zeitpunkt sein, zu dem das Dokument erstellt wurde, oder ein Zeitpunkt, der davor liegt.",
"500":"Hinweis: Dokumentennummer aus BGM DE1004 der ORDERS",
"501":"Hinweis: Wert aus BGM+Z33 DE1004 der IFTSTA mit der die Information über den Entsperrauftrag übermittelt wurde",
"502":"Hinweis: Vorgangsnummer aus CNI DE1490 der IFTSTA mit BGM+Z33 mit der die Information über den Entsperrauftrag übermittelt wurde",
"503":"Hinweis: Es darf nur eine Information im DE3148 übermittelt werden",
"931":"Format: ZZZ = +00",
"939":"Format: Die Zeichenkette muss die Zeichen @ und . enthalten",
"940":"Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen"
},
"pakete":{
"1P":"--"
},
"segmente":[
["","UNH","00001","Nachrichten-Kopfsegment","","Muss","M",1,[["0062","0.0","Nachrichten-Referenznummer","X","an..14",[]],["0065","1.0","Nachrichtentyp-Kennung","","an..6",[["ORDCHG","Bestelländerung","X"]]],["0052","1.1","Versionsnummer des Nachrichtentyps","","an..3",[["D","Entwurfs-Version","X"]]],["0054","1.2","Freigabenummer des Nachrichtentyps","","an..3",[["20B","Ausgabe 2020 - B","X"]]],["0051","1.3","Verwaltende Organisation","","an..2",[["UN","UN/CEFACT","X"]]],["0057","1.4","Anwendungscode der zuständigen Organisation","","an..6",[["1.1","Versionsnummer der zugrundeliegenden BDEW-Nachrichtenbeschreibung","X"]]]]],
["","BGM","00002","Beginn der Nachricht","","Muss","M",1,[["1001","0.0","Dokumentenname, Code","","an..3",[["Z51","Sperrung","X"],["Z52","Entsperrung","X"]]],["1004","1.0","Dokumentennummer","X","an..70",[]],["1225","2.0","Nachrichtenfunktion, Code","","an..3",[["1","Aufhebung/Stornierung","X"]]]]],
["","DTM","00003","Nachrichtendatum","","Muss","M",1,[["2005","0.0","Datums- oder Uhrzeit- oder Zeitspannen-Funktion, Qualifier","","an..3",[["137","Dokumenten-/Nachrichtendatum/-zeit","X"]]],["2380","0.1","Datum oder Uhrzeit oder Zeitspanne, Wert","X [931] [494]","an..35",[]],["2379","0.2","Datums- oder Uhrzeit- oder Zeitspannen-Format, Code","","an..3",[["303","CCYYMMDDHHMMZZZ","X"]]]]],
["SG1","RFF","00004","Nachrichtennummer der Anfrage/Bestellung","Muss","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..3",[["ON","Auftragsnummer (Einkauf)","X"]]],["1154","0.1","Nachrichtennummer","X [500]","an..35",[]]]],
["SG1","RFF","00006","Prüfidentifikator","Muss","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..3",[["Z13","Prüfidentifikator","X"]]],["1154","0.1","Prüfidentifikator","","n5",[["39000","Stornierung Sperr-/Entsperrauftrag","X"]]]]],
["SG3","NAD","00007","MP-ID Absender","Muss","Muss","M",1,[["3035","0.0","Beteiligter, Qualifier","","an..3",[["MS","Dokumenten-/Nachrichtenaussteller bzw. -absender","X"]]],["3039","1.0","MP-ID","X","an..35",[]],["3055","1.2","Verantwortliche Stelle für die Codepflege, Code","","an..3",[["9","GS1","X"],["293","DE, BDEW (Bundesverband der Energie- und Wasserwirtschaft e.V.)","X"],["332","DE, DVGW Service & Consult GmbH","X"]]]]],
["SG6","CTA","00008","Ansprechpartner","Kann","Muss","M",1,[["3139","0.0","Funktion des Ansprechpartners, Code","","an..3",[["IC","Informationskontakt","X"]]],["3412","1.1","Kontakt","X","an..256",[]]]],
["SG6","COM","00009","Kommunikationsverbindung","","Muss","R",5,[["3148","0.0","Kommunikationsadresse, Identifikation","X (([939] [4]) ∨ ([940] [5])) ∧ [503]","an..512",[]],["3155","0.1","Art des Kommunikationsmittels, Code","","an..3",[["EM","Elektronische Post","X [1P0..1]"],["FX","Telefax","X [1P0..1]"],["TE","Telefon","X [1P0..1]"],["AJ","weiteres Telefon","X [1P0..1]"],["AL","Handy","X [1P0..1]"]]]]],
["SG3","NAD","00010","MP-ID Empfänger","Muss","Muss","M",1,[["3035","0.0","Beteiligter, Qualifier","","an..3",[["MR","Nachrichtenempfänger","X"]]],["3039","1.0","MP-ID","X","an..35",[]],["3055","1.2","Verantwortliche Stelle für die Codepflege, Code","","an..3",[["9","GS1","X"],["293","DE, BDEW (Bundesverband der Energie- und Wasserwirtschaft e.V.)","X"],["332","DE, DVGW Service & Consult GmbH","X"]]]]],
["","UNS","00011","Abschnitts-Kontrollsegment","","Muss","M",1,[["0081","0.0","Abschnittskennung, codiert","","a1",[["S","Trennung von Positions- und Summenteil","X"]]]]],
["","UNT","00012","Nachrichten-Endesegment","","Muss","M",1,[["0074","0.0","Anzahl der Segmente in einer Nachricht","X","n..6",[]],["0062","1.0","Nachrichten-Referenznummer","X","an..14",[]]]],
["SG1","RFF","00004","Nachrichtennummer der Anfrage/Bestellung","Muss","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..3",[["ON","Auftragsnummer (Einkauf)","X"]]],["1154","0.1","Nachrichtennummer","X ([2] ∧ [500]) ⊻ ([3] ∧ [501])","an..35",[]]]],
["SG1","RFF","00005","Vorgangsnummer der Anfrage/Bestellung","Muss [3]","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..2",[["TN","Transaktions-Referenznummer","X"]]],["1154","0.1","Vorgangsnummer","X [502]","n..5",[]]]],
["SG1","RFF","00006","Prüfidentifikator","Muss","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..3",[["Z13","Prüfidentifikator","X"]]],["1154","0.1","Prüfidentifikator","","n5",[["39001","Weiterleitung der Stornierung","X"]]]]],
["","BGM","00002","Beginn der Nachricht","","Muss","M",1,[["1001","0.0","Dokumentenname, Code","","an..3",[["Z57","Übermittlung von Werten an ESA","X"]]],["1004","1.0","Dokumentennummer","X","an..70",[]],["1225","2.0","Nachrichtenfunktion, Code","","an..3",[["1","Aufhebung/Stornierung","X"]]]]],
["SG1","RFF","00006","Prüfidentifikator","Muss","Muss","M",1,[["1153","0.0","Referenz, Qualifier","","an..3",[["Z13","Prüfidentifikator","X"]]],["1154","0.1","Prüfidentifikator","","n5",[["39002","Stornierung der Bestellung für ESA","X"]]]]],
["SG3","NAD","00007","MP-ID Absender","Muss","Muss","M",1,[["3035","0.0","Beteiligter, Qualifier","","an..3",[["MS","Dokumenten-/Nachrichtenaussteller bzw. -absender","X"]]],["3039","1.0","MP-ID","X [1]","an..35",[]],["3055","1.2","Verantwortliche Stelle für die Codepflege, Code","","an..3",[["9","GS1","X"],["293","DE, BDEW (Bundesverband der Energie- und Wasserwirtschaft e.V.)","X"]]]]],
["SG3","NAD","00010","MP-ID Empfänger","Muss","Muss","M",1,[["3035","0.0","Beteiligter, Qualifier","","an..3",[["MR","Nachrichtenempfänger","X"]]],["3039","1.0","MP-ID","X [1]","an..35",[]],["3055","1.2","Verantwortliche Stelle für die Codepflege, Code","","an..3",[["9","GS1","X"],["293","DE, BDEW (Bundesverband der Energie- und Wasserwirtschaft e.V.)","X"]]]]]
],
"pruefis":{
"39000":["Stornierung Sperr-/Entsperrauftrag","LF an NB",[0,1,2,3,4,5,6,7,8,9,10],[6,6,6,6,7,7,7,7,8,8,8],[["Stornieren der Unterbrechung und Wiederherstellung der Anschlussnutzung auf Anweisung des LF","1","Stornierung","LF","NB","Gas","","","ZG-T51","",""],["Stornieren der Unterbrechung und Wiederherstellung der Anschlussnutzung auf Anweisung des LF","1","Stornierung","LF","NB","Strom","","","ZG-T51","",""]]],
"39001":["Weiterleitung der Stornierung","NB an MSB",[0,1,2,11,12,13,5,6,7,8,9,10],[6,6,6,6,6,7,7,7,7,8,8,8],[["Stornieren der Unterbrechung und Wiederherstellung der Anschlussnutzung auf Anweisung des LF","3","Weiterleitung der Stornierung","NB","MSB","Gas","","","Wenn BGM+Z51 vorh.: ZG-T51, Wenn BGM+Z52 vorh.: ZG-T53","",""],["Stornieren der Unterbrechung und Wiederherstellung der Anschlussnutzung auf Anweisung des LF","3","Weiterleitung der Stornierung","NB","MSB","Strom","","","Wenn BGM+Z51 vorh.: ZG-T51, Wenn BGM+Z52 vorh.: ZG-T53","",""]]],
"39002":["Stornierung der Bestellung","ESA an MSB",[0,14,2,3,15,16,6,7,17,9,10],[9,9,9,9,9,9,10,10,10,10,10],[["Anfrage und Bestellung von Werten durch den ESA","5","Stornierung einer bestätigten Bestellung","ESA","MSB","Strom","","","ZG-T51","",""]]]
}
};
if (typeof module !== 'undefined') module.exports = vergleichsdaten;
