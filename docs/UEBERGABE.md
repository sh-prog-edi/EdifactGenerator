# Arbeitsstand / Übergabe

Stand: 01.12.2026 (Phasen 2–4 abgeschlossen; zuletzt: Ablehnungs-Abgleich CONTRL-
UND APERAK-Modus Abschnitte 71–78, Code-Audit Abschnitt 79 — 12 Befunde behoben,
davon einer sicherheitsrelevant —, **Dokumentenabgleich Abschnitte 80/81**: die
Fehlerkorrektur-Konsolidierung vom 19.11.2026 ist ausgewertet und zu übernehmen) ·
Projekt: **EdifactGenerator** · Auftraggeber: Steffen Haense

**Quelle der Wahrheit ist das Git-Repository**
(<https://github.com/sh-prog-edi/EdifactGenerator>). Der Einstieg in eine neue Sitzung:
`git log --oneline -15`, dann [`CHANGELOG.md`](../CHANGELOG.md), dann dieses Dokument.
Die fachliche Chronik steht in [`Pruefid-Abgleich_20260728.md`](Pruefid-Abgleich_20260728.md)
(nummerierte Abschnitte je Auftrag), die offenen Punkte in
[`OFFENE_ASPEKTE.md`](OFFENE_ASPEKTE.md), der Umbauplan in
[`NEUSTRUKTURIERUNG_PLAN_20260804.md`](NEUSTRUKTURIERUNG_PLAN_20260804.md).

---

## 1. Was das Projekt ist

Ein **browserbasiertes Werkzeug ohne Bauwerkzeug** (reines HTML/JS/CSS, per `file://`
lauffähig) zum Erzeugen und Validieren von EDIFACT-Testnachrichten des deutschen
Energiemarkts (BDEW-MaKo): 18 Nachrichtentypen in zwei Formatständen (`202604` bis
30.09.2026, `202610` ab 01.10.2026), 975 Prüf-ID-Formulare, universeller Validator,
Antwort- und Folgenachrichten, Umbau Produktivnachricht → Testnachricht, sowie ein
Ablehnungs-Abgleich (abgelehnte Nachricht gegen negative CONTRL, `ablehnung-
abgleich.html`, und negative APERAK, Abschnitte 71–78). Alle Prüfgrundlagen sind **maschinell aus den frei
verfügbaren Originaldokumenten** gelesen; kostenpflichtige XML-/JSON-Fassungen werden
nicht verwendet.

## 2. Verbindliche Konventionen des Auftraggebers

- **„Beispielhaft" heißt „alle Prüf-IDs" (13.08.2026, wichtig).** Wenn eine Anfrage
  Formulierungen wie „z. B.", „beispielhaft", „etc." oder „usw." verwendet — meist an
  einer EINEN konkreten Nachricht/PID/Segment aufgehängt —, bezieht sich der Auftrag
  IMMER auf ALLE betroffenen Prüf-IDs, nicht nur auf das genannte Beispiel. Eine
  gemeldete Syntaxprüfungslücke an einem Segment (z. B. „PIA+5+:SRW fehlt die
  OBIS-Kennzahl") ist als Auftrag zu lesen: das zugrundeliegende Muster über ALLE
  Nachrichten/Segmente/Prüf-IDs suchen und dort ebenfalls beheben — nicht nur den
  geschilderten Einzelfall patchen. Ziel: kein Flickenteppich, keine Insellösungen.
  Vorgehen bei einem gemeldeten Einzelfund: (1) Ursache im Code lokalisieren (meist
  eine zu enge Bedingung wie „nur prüfen, wenn Wert vorhanden"), (2) die Korrektur auf
  Ebene der zugrundeliegenden Regel/Funktion ansetzen (nicht PID-spezifisch), (3) mit
  einem Mutations-/Sweep-Lauf über alle Prüf-IDs bzw. der Referenz-Suite bestätigen,
  dass die Korrektur nicht nur den gemeldeten Fall, sondern das ganze Muster abdeckt
  (Vorbild: NAD+MS/MR-Duplikatprüfung und PIA/LIN-DE7140-Fix, Abschnitte 70/72 —
  beide mit 553/553-Sweep bzw. 23/23-Dateien-Referenzlauf nachgewiesen).
- **Kommunikation vollständig auf Deutsch**, einschließlich der internen Überlegungen.
- **Web-Inhalte ausschließlich über WebFetch/WebSearch** abrufen — niemals über curl,
  wget oder HTTP-Bibliotheken.
- **Arbeitsprotokoll fortschreiben**: je Auftrag ein neuer nummerierter Abschnitt in
  `docs/Pruefid-Abgleich_20260728.md` (Befund, Quellenlage, Umsetzung, Nachweis) und
  ein Eintrag in `CHANGELOG.md`.
- **Kostenpflichtige BDEW-Fassungen bleiben außen vor**; Originaldokumente
  (PDF/DOCX/XLSX) gehören nie ins Repository — maschinell erzwungen durch `.gitignore`
  und `scripts/pruefe_paket.js`.
- **Jede Auslieferung ist ein Commit** mit nachgeführter Doku (CHANGELOG, Protokoll,
  dieses Dokument). Ein Release entsteht über einen Git-Tag — die früheren
  ZIP-Konventionen (Namensschema `EdiGen_JJJJMMTT.zip`, Zeitstempel, README-Pflicht,
  GitHub-Fertigkeit) erfüllt jetzt der Release-Workflow automatisch.
- **Echte, anonymisierte Marktnachrichten bleiben strikt lokal**: Ordner
  `/home/claude/referenznachrichten/` (bzw. `EDIGEN_REFERENZEN`) — niemals ins
  Repository committen. Gegenprobe für Validator-Änderungen:
  `EDIGEN_REFERENZEN=/home/claude/referenznachrichten node scripts/referenz_validierung.js --streng`
  (Stand 13.08.2026: 23/23 Dateien, 1491/1491 Einheiten fehlerfrei).

## 3. Aufbau in Kurzform

```
_engine/            zentrale Engine + daten/ (Prüfgrundlagen) + tests/ (Golden, domsim, selfvalidate)
<Thema>/<Typ>[/Sparte]/        je Nachrichtentyp EINE Seite; Formatstand als Parameter
                               (?stand=JJJJMM, Auflösung in _engine/stand.js)
<Formatstand>/<Thema>/<Typ>/   DATEN je Stand: pruef-ids/ (Prüfgrundlagen) + golden/
scripts/            Regression (Node/Playwright), Paket-Prüfung, Hilfsskripte
werkzeuge/          Extraktion aus den BDEW-Dokumenten (Python) — werkzeuge/LIESMICH.md
docs/               Arbeitsprotokoll, Statusdokumente, offene Punkte, Umbauplan, dieses Dokument
.github/workflows/  CI (Smoke je Push, volle Regression auf main/wöchentlich) und Release (Tag → ZIP)
```

Die **Wissensdatenbank** (Originaldokumente, Spiegel `mirror/…`, `regelwerk/`) liegt
außerhalb des Repositorys — **chatübergreifend erreichbar in Google Drive**:
Ordner „Meine Ablage → EdifactGenerator" (Unterordner `Wissensdatenbank/` mit
Inhaltsverzeichnis `Wissensdatenbank_20260802_INHALT.md`, daneben `toolbox/` mit den
modifizierten Hochfrequenz-Werkzeugen und `VERSIONEN.txt` der Basisversionen). Zugriff
per Google-Drive-Connector; große DOCX per `download_file_content` vollständig laden
(der Lese-Weg liefert bei sehr großen Dateien nur einen Ausschnitt). Für lokale
Extraktionsläufe erwarten die Skripte den Bestand im Arbeitsordner oberhalb des Repos
(übersteuerbar per `EDIGEN_ARBEITSORDNER`). Reproduktionsweg der FV2610-Quellen:
Protokoll Abschnitt 7.

**Ein Formularweg** (offener Punkt F, aufgelöst): Die vier kuratierten
UTILMD-Masken sind seit dem Engine-Schritt eine **Sicht auf die zentrale Engine**
(`_engine/utilmd-maske.js`): Die Feldauswahl (welche Felder, Reihenfolge,
Beschriftung) kommt als Datenschicht aus `pruef-ids/_regeln.js`, die Prüfgrundlage
aus `pruef-ids/_form-meta.js`; erzeugt wird ausschließlich über
`AhbFormEngine.generate` — derselbe Weg wie in den Vollformularen. Den früheren
eigenen Erzeugungsweg (`generator.js`) gibt es nicht mehr (Abschnitt 40).

## 4. Regression

```bash
npm install            # einmalig (Playwright 1.56.1, exakt gepinnt)
npm run smoke          # Node-Kern ohne Browser (< 1 Minute)
npm run regression     # volle Regression: 42 Läufe, rund 11 Minuten
npm run regression -- --typ MSCONS   # TEILregression: nur was den Typ berührt
node scripts/regression_alle.js --typen   # verfügbare Nachrichtentypen
npm run paket          # nur die Paket-/Repo-Prüfung
npm run golden:update  # Golden-Snapshots NEU einfrieren — nur bei GEWOLLTER Änderung
```

**`--typ` ist eine Heuristik** über den Testquelltext und damit **keine Liefergrundlage** — die Ausgabe sagt das auch; vor dem Ausliefern gilt der volle
Lauf (Protokoll Abschnitt 83.3).

Die vier Golden-Ziele sind `2026{04,10}/Stammdaten/UTILMD/{Strom,Gas}`. Die CI fährt
Smoke bei jedem Push/PR und die volle Suite auf `main`, per Hand (workflow_dispatch)
und wöchentlich. Die Selbstvalidierung ist informativ (dokumentierte Befunde, offener
Punkt D) und bricht die Regression nicht.

## 5. Auslieferung

1. Regression grün (`npm run regression`); Golden-Abweichungen erst lesen, dann bewusst
   aktualisieren.
2. Doku nachziehen: `CHANGELOG.md`, Protokoll-Abschnitt, dieses Dokument.
3. Committen (aussagekräftige Nachricht, Deutsch) und pushen.
4. Für ein Release: `git tag -a vX.Y.Z -m "…" && git push origin vX.Y.Z` — der
   Release-Workflow prüft (Paket + Smoke), baut `EdiGen_JJJJMMTT.zip` per `git archive`
   und hängt es an das GitHub-Release.

**Sitzungen ohne Push-Zugriff (Cloud-Sandbox ohne GitHub-Token):** Kann eine Sitzung
nicht direkt auf `origin` pushen, ist die Auslieferung ein Git-Bundle statt eines
direkten Pushs: `git bundle create <pfad>.bundle <letzter-bekannter-commit>..HEAD`,
per Datei-Zustellung an den Auftraggeber übergeben. Einspielen beim Auftraggeber:
`git pull <bundle>.bundle HEAD && git push`. Commit-Nachrichten dieser Sitzungen tragen
zusätzlich die Trailer `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>` und
`Claude-Session: <Sitzungs-URL>`.

## 6. Offene Punkte

**Ablehnungs-Abgleich (Abschnitte 71–78) — Stand.** Die Seite
`ablehnung-abgleich.html` wertet eine abgelehnte Nachricht sowohl gegen eine
**negative CONTRL** (strukturierter Fehlerzeiger SG1 UCM/SG2 UCS/UCD) als auch
gegen eine **negative APERAK** aus (Abschnitt 78). Beide Wege prüfen ZUERST die
Zuordnung zur Übertragungsdatei (CONTRL: UCI DE0020, APERAK: SG2 RFF+ACE) und
brechen bei fremder Referenz mit einer klaren Aussage ab. Bei der APERAK wird der
Fehlerort aus der „Ortsangabe des AHB-Fehlers" (SG5 FTX+Z02, zweites DE4440 =
fehlerhaftes Segment im Rohtext) in der Nachricht wiedergefunden und markiert;
der eigene Validator dient als Gegenprobe — unterstützend, nie abschließend
bestätigend, weil eine APERAK einen fachlichen Fehler meldet, der über die
AHB-/Syntaxprüfung hinausgehen kann.

**Wichtigster fachlicher Folgepunkt: AHB-Extraktion der Servicenachrichten
(Abschnitte 74/75).** Für APERAK und CONTRL ist die Prüfgrundlage unvollständig: Der
Segmentgruppen-Status (`sgExpr`) fehlt in allen Varianten beider Formatstände, die
Anwendungsfall-Spalten des AHB sind nicht getrennt (202604 APERAK: beide Varianten
identisch extrahiert; CONTRL beide Stände und APERAK 202610: `expr` durchgehend
leer). Der Validator prüft diese vier Nachrichtentypen deshalb nur strukturell,
nicht gegen den AHB — sichtbar als Hinweis „Pflicht nicht entscheidbar: Der
AHB-Status der Segmentgruppe … ist in der Prüfgrundlage nicht hinterlegt". Das ist
bewusst so gebaut (statt falscher harter Fehler, siehe 74.2) und verschwindet von
selbst, sobald die Extraktion nachgezogen ist. Zu beachten: Der
Servicenachrichten-AHB nutzt ein anderes Tabellenlayout als die übrigen Formate,
und Formular-Metas dürfen nach der Fallstrick-Liste (Abschnitt 7) nur über ein
**Nachbearbeitungsskript** geändert werden, nie über den Generator.
Für **CONTRL** ist die Vorarbeit inzwischen erledigt: `werkzeuge/lies_contrl_ahb.py`
liest den AHB-Status samt Bedingungen je Segment/Segmentgruppe/DE (u. a. SG2
„Muss [9]", SG2 UCD „Soll [6]") nach `_engine/daten/contrl-ahb.js` (Abschnitt 75).
Es fehlt nur noch das Nachbearbeitungsskript, das diese Werte als `sgExpr`/`expr`
in die CONTRL-Formular-Metas überträgt. Für APERAK steht die AHB-Auswertung noch aus.

**Stand der Übernahme (Abschnitt 84): UTILMD AHB Strom ist nachgezogen.**
81 Bedingungstexte berichtigt, darunter **40 Versatzfehler** der bisherigen
PDF-Klartext-Strecke (die Datenbasis trug den Text einer anderen Nummer) und
Änd-ID **27545** ([215] jetzt `CAV+MME/ MRL`). Golden unverändert — die Texte
sind Anzeigeschicht. Werkzeug dafür war `ziehe_bedingungstexte_nach.py`
(entfallen am 26.12.2026, die Texte kommen seither aus dem PDF).

**Beim Weiterarbeiten drei Fallstricke aus 84.1–84.3 beachten:**

* **Die Fassungen EINES Dokuments haben verschiedene Tabellenlayouts.** UTILMD AHB
  Strom 2.2 liegt als Korrekturfassung 19.11.2026 verschachtelt vor
  (`nested_ahb_reader`: 189 Prüf-IDs), als Ursprungsfassung 01.04.2026 nicht
  (0 Prüf-IDs, `tabs_ahb_reader`). Zwei Fassungen mit zwei Lesern zu vergleichen
  heißt, Leserunterschiede für Dokumentänderungen zu halten. Verglichen wird
  deshalb Neuextraktion gegen die Live-Daten.
* **kohlrahbi 1.13.0 liest diese Dokumente nicht** (beide Fassungen scheitern,
  mit verschiedenen Fehlern). Das Patch-README unter `E:\hf_tools_pkg` löst die
  Datei-/Namensebene, nicht die Tabellenstruktur.
* **Beide Quellen haben Fehler, in verschiedene Richtungen.** Die DOCX bricht
  Wörter um, die PDF-Strecke hatte dafür eine Reparatur. Bei Orthografie gewinnt
  nicht die Quelle, sondern der sauberere Text.

**Stand der Übernahme (Abschnitte 85/86): 8 von 22 Änd-IDs eingearbeitet.**
Nachgezogen sind die Bedingungstexte aller vier AHB (Strom 81, Gas 10, QUOTES 15,
ORDERS 2), die iMS-Codes MRL/Z44/Z45 in UTILMD Strom und QUOTES, und der von
27777 gestrichene Prozessschritt. Golden alle vier Ziele unverändert.

**Was offen ist, steht mit Grund in Protokoll 86.6** — nicht als Liste von
Versäumnissen, sondern je Eintrag mit dem Befund, der gegen eine schnelle
Übernahme sprach. Die drei wichtigsten:

* **UTILMD Gas 27498–27501**: Der Leser verliert bei Prüf-ID 44140 zwei
  SG6-Instanzen. Extraktionslücke wahrscheinlicher als doppelte Streichung —
  hier zuerst den Leser prüfen, nicht die Daten ändern.
* **Die Ausdrucksebene** (27785/27786, 27531, teils Gas) braucht eine eigene
  sorgfältige Runde. Ein schnell gebautes Vergleichswerkzeug dafür wurde
  **verworfen**, weil es 12258 Scheinbefunde erzeugte (Zeilenmodell: das
  Datenelement der Vorzeile wurde mitgeschleppt).
* **EBD 70387/70411** braucht die EBD-Strecke (ebdamame, blockweise).

**Nächster konkreter Arbeitsschritt: die restlichen Änd-IDs nach Protokoll 86.6.**
Die Konsolidierung ist **inhaltlich ausgewertet** (Abschnitt 81): 53 Änd-IDs über
zwölf Dokumente, drei Sachstränge, alle in `dokumentenstand.js` mit
`eingearbeitet: false` hinterlegt und im Manifest unter `offeneFassungen` samt
`makoFileId`. Die Prüfgrundlage selbst ist **unverändert** — extrahiert ist noch
nichts.

Anfangen bei **UTILMD AHB Strom 2.2** (fileId 12362), und zwar wegen **Änd-ID
27545**: Das Smart-Meter-Gateway ist künftig auch bei intelligentem Lastgangzähler
nach MsbG anzugeben, also wird Bedingung **[215]** über die mME hinaus erweitert —
sie steuert Felder in **172 der 189 Prüf-IDs**. Keine andere Änderung der
Konsolidierung hat diese Reichweite. Reihenfolge danach: Abgleich Abschnitt 7.5.
Über `werkzeuge/pipeline.py` fahren, nie `baue_form_meta.py` einzeln.

Zum Beschaffungsweg der Dokumente (Abschnitt 81.1): WebFetch liefert bei
`/api/downloadFile/<id>` nur `[binary data]` und legt nichts ab — für Dokumente
unbrauchbar. Der Google-Drive-Connector lädt nur bis **10 MB je Datei**. Tragfähig
ist die **Ordnerfreigabe** auf dem Rechner des Auftraggebers (`device_stage_files`);
dort laufen Dateien über ~30 MB in ein Zeitlimit, Themen-ZIPs also vorher entpacken.
`device_bash` ist dort nicht verfügbar (Hardware-Virtualisierung im BIOS aus).

**Frühere Fassung dieses Punkts (Abschnitt 80, vollständig in
[`DOKUMENTENABGLEICH_20261201.md`](DOKUMENTENABGLEICH_20261201.md)).** Der
Abgleich gegen die MaKo-Plattform vom 01.12.2026 zeigt **keinen neuen
Formatstand** — alle 18 Nachrichtentypen führen unveränderte Versionsnummern —,
aber eine **Fehlerkorrektur-Konsolidierung vom 19.11.2026** über 13 Dokumente, die
unsere Datenbasis überholt: Anwendungsübersicht der Prüfidentifikatoren 4.0, EBD
und Codelisten 4.3, UTILMD AHB Strom 2.2 / AHB Gas 1.2 / MIG Strom S2.2 / MIG Gas
G1.2, QUOTES AHB 1.1a / MIG 1.3c, ORDERS AHB 1.1b, MSCONS AHB 3.2, Codeliste der
Konfigurationen 1.4, Codeliste der Artikelnummern 5.6. APERAK und CONTRL sind
unverändert — der Ablehnungs-Abgleich ist nicht betroffen. Reihenfolge der
Übernahme und die beiden dabei aufgefallenen Unstimmigkeiten in
`dokumentenstand.js` stehen in Abschnitt 80.5 bzw. 80.4. Dokumente weiter von Hand
laden (`/api/downloadFile/<fileId>`), nie ins Repository.

Zum Erhebungsweg: `/documents` ist ohne JavaScript leer, gelesen wird die API
(`werkzeuge/mako_plattform.py`). Dabei **`take=30` verwenden, nicht `take=100`** —
bei 100 Einträgen kürzt der Abruf die Antwort und liefert den Rest nur noch
zusammengefasst, was für einen zeichengenauen Abgleich nicht taugt.

**Code-Audit vom 13.08.2026 (Abschnitt 79, vollständig in
[`SICHERHEITSAUDIT_20260813.md`](SICHERHEITSAUDIT_20260813.md)).** 12 Befunde,
alle behoben — kein offener Punkt daraus. Zwei Dinge bleiben für die Weiterarbeit
wichtig:

* **`ablehnung-abgleich.html` baut ihre Ausgabe aus Template-Strings mit
  `innerHTML`.** Die Sicherheit hängt damit vollständig an der lückenlosen
  Anwendung von `esc()` auf jeden Fremdwert; eine einzige vergessene
  Interpolation genügte für einen nachweisbaren DOM-XSS über die
  CONTRL-Positionszeiger. Bei jeder neuen Ausgabezeile gegen die Nachbarzeile
  gegenlesen. `scripts/test_html_escaping.js` deckt die Ausgabewege ab.
* **Zwei Leser für dasselbe Format.** `EdiUmbau.zerlege` und
  `AhbValidator.parse` lösen dieselbe Aufgabe; sie waren in der Release-Logik
  auseinandergelaufen (Segment nach `??` verschluckt → verschobene
  Segmentzählung gegenüber der CONTRL). Beide sind jetzt zeichengleich und über
  `scripts/test_edi_zerlegung.js` aneinander gebunden. Der saubere Ausweg wäre,
  `EdiUmbau.zerlege` mittelfristig auf `AhbValidator.parse` zurückzuführen —
  **nicht** die Logik ein drittes Mal zu schreiben.

**Ablehnungs-Abgleich, kleiner technischer Folgepunkt (Abschnitt 73):** Die
zeichengenaue Markierung der Fehlerposition (bisher nur im Kasten
"3. Abgleich") zusätzlich direkt im linken Segmentbaum — auf ausdrücklichen
Wunsch des Auftraggebers zurückgestellt, da dafür zuerst die Zeichen-Offset-
Logik aus `positionInSegment()` (`ablehnung-abgleich.html`) in den zentralen
Parser `AhbValidator.parse()` gehoben werden sollte, statt sie ein zweites Mal
nur für diese eine Seite zu pflegen.

Fachlich: [`OFFENE_ASPEKTE.md`](OFFENE_ASPEKTE.md) (A–E; F ist mit dem Engine-Schritt
geschlossen), als GitHub-Issues vorbereitet in [`ISSUES_VORLAGEN.md`](ISSUES_VORLAGEN.md)
— der wirksamste nächste fachliche Schritt ist **A (externe Validierungs-Absicherung)**:
Die Referenz-Testsuite dafür steht bereit (`npm run referenz`, Abschnitt 43); es fehlen
die echten Beispielnachrichten oder ein Fremdvalidator (Beschaffung: Auftraggeber,
Checkliste in [`REFERENZNACHRICHTEN.md`](REFERENZNACHRICHTEN.md)). Strukturell: **Phasen 2–4 sind abgeschlossen** (Abschnitte 37–42:
Befunde behoben, Regel-Datenschicht, Engine-Schritt samt 55194-Neubelegung und
Golden-Neubewertung, Formatstand als Parameter, Datenpipeline
`werkzeuge/pipeline.py` samt Zeitscheiben-Schutz und Quellen-Manifest
`docs/QUELLEN_MANIFEST.json`). Es verbleiben die fachlichen Punkte A–E
([Umbauplan](NEUSTRUKTURIERUNG_PLAN_20260804.md), Phase 5). Fachliche Folgearbeit aus
Abschnitt 40: vollständige GDA-Testnachrichten (Kap. 9.5) über
`nutzdaten`-Neubelegung je Prüf-ID — exemplarisch mit 55194 begonnen.

## 7. Fallstricke aus der bisherigen Arbeit

- **Browser-Tests laufen auf der echten Uhr — Zeitbomben.** Die Node-Tests binden ihr
  „jetzt" über `harness.js` (`fixedNow`), die Golden-Regression ist nur deshalb
  reproduzierbar. Von 19 Browser-Tests hatte bis 01.12.2026 **keiner** eine feste Uhr.
  `test_zeitscheiben.js` schlug deshalb ab dem 01.10.2026 fehl, ohne Programmänderung
  (Protokoll 82) — behoben mit `ctx.clock.setFixedTime(...)`. **`test_folgenachrichten`
  ist die nächste**: heute grün, bricht nach dem 01.04.2027. Bei jedem neuen
  Browser-Test die Uhr festnageln; bei einem unerklärlichen Fehlschlag zuerst die
  Gegenprobe mit fester Uhr fahren, bevor man im Programm sucht.

- **Formular-Metas nicht neu generieren.** `baue_form_meta.py` hat einmal alle 36
  `_form-meta.js` überschrieben und Zeitscheiben-Ergänzungen in 31 Prüf-IDs gelöscht.
  Strukturänderungen als **Nachbearbeitungsskript** fahren, nie im Generator-Werkzeug.
- **Golden-Snapshots vor `--update` inhaltlich prüfen** (Zeilenvergleich alt/neu), sonst
  friert man einen Fehler ein.
- **Bibliotheken binden im Test-Harness an `window`**, nicht an den globalen Bereich —
  `EdiAntwortcodes` und Verwandte deshalb doppelt binden.
- **Feld-IDs in der Engine tragen das Präfix `f_`** (`f_${pfad}_${k}`); ohne das Präfix
  greifen die Aktualisierungen nicht mehr.
- **`re.sub` in Python** interpretiert `\n` in Ersetzungstexten als Rückverweis — Ersatz
  als Lambda übergeben.
- **EBD lesen** ist teuer: blockweise mit Zeitgrenze je Block, sonst läuft die
  Konvertierung fest.
- **Keine absoluten Pfade in Skripten** — immer relativ zum Skriptort (`__dirname`,
  `Path(__file__)`); `scripts/pruefe_paket.js` wacht darüber.
