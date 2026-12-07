# EdifactGenerator – offene Aspekte

Stand: 06.12.2026 · Bezug: beide Formatstände `202604` und `202610`

Dieser Merker hält fest, was **erledigt** ist und welche **Aspekte offen** bleiben. Die
Arbeitschronik steht in `Pruefid-Abgleich_20260728.md` (fortlaufend) und
`AHB-Abgleich_202607.md` (Juli 2026).

---

## Erledigt

- **Alle 18 Nachrichtentypen in beiden Formatständen**: UTILMD (Strom + Gas), MSCONS,
  ORDERS, ORDRSP, ORDCHG, QUOTES, REQOTE, INVOIC, REMADV, COMDIS, PRICAT, IFTSTA,
  INSRPT, PARTIN, UTILTS, APERAK, CONTRL — zusammen **975 Prüf-ID-Formulare** in
  36 Formular-Metas.
- **Zwei Formatstände parallel** (202604 bis 30.09.2026, 202610 ab 01.10.2026), jeder
  mit eigener Datengrundlage und eigenem Golden-Snapshot; die Engine bleibt zentral.
- **Zentrale Engine** für Formular, Erzeugung und Prüfung (`_engine/`): eine
  Datenhaltung (`_form-meta.js`), eine Prüflogik (`ahb-validator.js` über
  `import-pruefung.js`), ein Antwortcode-Modul (`antwortcode-auswahl.js`).
- **Prüfgrundlagen maschinell aus den Originaldokumenten**: AHB-Struktur je Prüf-ID,
  MIG-Feldformate und Segmentaufbau (u. a. `sts-struktur.js`), EBD mit Antwortcodes,
  Clustern und Prüfschritten, Codelisten, Allgemeine Festlegungen.
- **Bedingungslogik**: 638 (Strom 202604) bzw. 614 (202610) und 147/146 (Gas)
  AHB-Bedingungen mit Klartext; auswertbare Bedingungen schalten Formularblöcke,
  die übrigen erscheinen als Hilfetext am Fragezeichen-Symbol.
- **Antwortcodes nach Entscheidungsbaum**: Auswahl je EBD, gefiltert nach Cluster und
  nach den Prüfschritten, die der Geschäftsvorfall bereits beantwortet.
- **Folgenachrichten**: aus einer erzeugten Nachricht die nächsten Schritte des
  Geschäftsprozesses vorbefüllen (355 bzw. 342 Prozessketten).
- **Regression**: Golden-Master je Ziel, domsim, Selbstvalidierung, dazu über 30 Testskripte
  unter `scripts/` — darunter der Vollabgleich `pruefe_pid_konsistenz.js` (0 Befunde).

---

## Offen

### A. Unabhängige Validierungs-Absicherung
Generator und Validator teilen dieselbe Prüfgrundlage. „Validator-clean" belegt damit
*interne* Konsistenz, nicht die Konformität gegen eine **externe Referenz**. Ein
Abgleich mit echten Beispielnachrichten oder einem fremden Validator (edi@energy,
Marktpartner-Software) bleibt der wirksamste nächste Schritt.

### B. Interchange-Ebene — GESCHLOSSEN (06.12.2026)
Geprüft gegen die Allgemeinen Festlegungen 6.1d: Die Segmente UNG..UNE finden
marktweit **keine Verwendung** (Kap. 2.9 und 5); eine Übertragungsdatei enthält 1-n
Nachrichten **desselben Typs**, eine UTILMD-Übertragungsdatei **genau eine**
UTILMD-Nachricht (mehrere Vorgänge als SG4 IDE in dieser Nachricht). Der Validator
liest mehrere Nachrichten je Datei schon und prüft jede gegen ihre Prüf-ID; neu meldet
er UNG/UNE (`EG-R19`), gemischte Nachrichtentypen (`EG-R20`) und mehr als eine
UTILMD-Nachricht je Datei (`EG-R21`). Mehrere Nachrichten je Datei im Generator (z. B.
INVOIC-Sammeldatei) bleiben eine mögliche Erweiterung, kein Mangel.

### C. Vollständige Nutzdatentiefe
Die Merkmalsmatrix je Objektart (SG8 SEQ + SG10 CCI/CAV) deckt die geführten
Anwendungsfälle ab, nicht den vollständigen optionalen Attributkatalog des AHB. Für
Testnachrichten ausreichend, für eine Vollabdeckung ausbaubar über
`_nutzdaten-katalog.js`.

### D. Muss-Segmente optionaler Untergruppen — GESCHLOSSEN (06.12.2026)
Der Validator meldet jetzt auch Pflicht-Segmentgruppen, die vollständig fehlen
(„Ketten-Aktivierung", Kennung `EG-A11`). Die Schachtelung der Gruppen liest
`scripts/mig_formate_extractor.py` aus der MIG-Strukturtabelle (Spalte „Ebene",
`mig-formate.js` → `gruppen`). Gemeldet wird eine Gruppe nur, wenn ihre Elterngruppe
in der Nachricht vorhanden ist (Ebene 1: immer), und zwar
- bei „Muss" als fehlendes Muss-Segment,
- bei „Muss [n]" nur, wenn die Bedingung sicher erfüllt ist. Nicht entscheidbare
  Bedingungen bleiben bewusst stumm, damit optionale Zweige keine Warnflut auslösen.

Die UTILMD-Masken ziehen nach (06.12.2026): Für Pflichtgruppen ohne kuratierte Felder
entstehen Eingabefelder unter „Weitere Pflichtangaben laut AHB" (`utilmd-maske.js`,
`bauePflichtgruppen`), und jede erzeugte Nachricht wird mit dem Validator abgeglichen —
fehlt eine Pflichtgruppe, erscheint „Pflichtgruppe fehlt: …" und das Speichern ist
gesperrt. Bedingte Gruppen („Muss [n]") bekommen keine eigenen Felder; fehlen sie bei
erfüllter Bedingung, greift die Meldung samt Sperre.

### E. Zwei Entscheidungsbäume ohne Baumstruktur — GESCHLOSSEN (06.12.2026)
E_0406/E_0407 (Netznutzungsrechnung prüfen, REMADV) haben jetzt ihre Prüfschritte in
`ebd-pfade.js` (211 bzw. 212 Schritte, Wege und notwendige Antworten je Code). Ursache
der Lücke war zweierlei: ebdamame blieb an der Fassung für 202604 hängen, und die
EBD-Kette speicherte Wege nur für EBD aus STS/AJT DE1131 — die REMADV nennt E_0406/E_0407
aber in AJT DE1082. Die Kette berücksichtigt jetzt auch DE1082 (82 weitere EBD mit
Wegen), und für Bäume, an denen ebdamame scheitert, liest `werkzeuge/ebd_baum_leser.py`
die Tabellen selbst (gegen ebdamame geprüft: identisches Ergebnis für E_0406/E_0407 der
Fassung 4.3). Formatstand 202604 bleibt ohne diese Wege (keine EBD-DOCX im Spiegel;
der Formatstand ist abgelaufen).

### F. Kuratierte Masken und Engine — GESCHLOSSEN (04.08.2026)
Aufgelöst mit dem Feldauswahl-Umbau (Protokoll Abschnitte 38–40): Die vier
UTILMD-Masken sind eine Sicht auf die zentrale Engine (`_engine/utilmd-maske.js`
auf Basis der Datenschicht `pruef-ids/_regeln.js` + Formular-Meta); erzeugt wird
ausschließlich über `AhbFormEngine.generate`, `generator.js` ist entfernt.
`scripts/pruefe_pid_konsistenz.js` prüft seither die Feldauswahl-Datenschicht
gegen die Meta (Meta-Vollständigkeits-Check der Sicht). Fachliche Folgearbeit
daraus: vollständige GDA-Testnachrichten (Kap. 9.5) über die inhaltliche
`nutzdaten`-Neubelegung je Prüf-ID — exemplarisch mit 55194 umgesetzt.

### G. Marktpartner-Verzeichnis (MP-ID → Marktrolle) — Todo Steffen (06.12.2026)
Steffen kümmert sich um Listen der Codenummern mit Marktrolle vom BDEW (bdew-codes.de,
Strom, 99…) und vom DVGW (Gas, 98…). Hintergrund: Einige Bedingungen hängen an der Rolle
eines Marktpartners, die nicht in der Nachricht steht — z. B. IFTSTA 21010 DTM
`X ([UB3] [26] ∧ ([521] ⊻ [522])) ⊻ ([931] [117])` ([26] Empfänger NB, [117] MSB); die
Tagesgrenze ist dort deshalb noch nicht prüfbar. Mit einer Liste ließen sich außerdem
prüfen: MP-ID vergeben, Rolle von NAD+MS/MR passend zur Prüf-ID.
Randbedingungen: Nutzungsbedingungen der Vergabestelle (Daten nur für die
Marktkommunikation, nicht für andere Zwecke) — deshalb **nicht ins Repository**, sondern
als lokale Datei im Arbeitsordner (Vorschlag `mpid-rollen.json`), die der Validator
nutzt, wenn sie vorhanden ist. Der automatische Abruf ist über den kostenpflichtigen
Webservice der Vergabestelle vorgesehen (für Inhaber einer BDEW-Codenummer/EIC).

### H. BO4E-Export — zurückgestellt (07.12.2026)
Erzeugte bzw. geprüfte Nachrichten zusätzlich als BO4E-Objekte (Business Objects for
Energy, JSON) ausgeben. Von Steffen bewusst nach hinten gestellt; Grundlage wären die
BO4E-Schemata (z. B. über dokumentation.macoapp.de).
