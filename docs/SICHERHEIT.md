# Sicherheit

Stand: 27.12.2026 (siebtes Audit, siehe unten) · Grundlage: unabhängiges Sicherheitsaudit vom 07.12.2026
([Bericht](SICHERHEITSAUDIT_20261207.md), Stand des Codes `248e039`) und Nachaudit vom
08.12.2026 (Stand `0d1bee2`) sowie drittes Audit vom 08.12.2026 (Stand `5027758`). Die Berichte
der Nachaudits werden nach Abschluss aller Befunde veröffentlicht.

Gesamtbewertung des Audits: **niedrig bis mittel**, kein kritischer oder hoher Befund. Der
wichtigste Angriffsweg — eine präparierte EDIFACT-, CONTRL- oder APERAK-Datei eines
Marktpartners — führt in keinem Werkzeug zur Skriptausführung.

## Umsetzung der Befunde

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| SEC-01 | Texte aus den Datendateien ungeschützt als HTML | behoben | `escHtml` in `ahb-form-engine.js`, `esc` in `validator.html`; Wächter `scripts/pruefe_daten_html.js` (Regression, Formatwache); Test `scripts/test_daten_escaping.js` |
| SEC-02 | Formatwache verarbeitet Fremddokumente mit Schreib-Token | behoben (Wächter nachgeschärft: NSEC-01/02) | Pakete mit Hashes `werkzeuge/requirements-formatwache.txt`; Workflow trennt Aufbereitung (nur Lesen) und PR (Schreiben), eingespielt mit `0d1bee2` |
| SEC-03 | `toString`/`__proto__` bricht die Auswertung ab, altes Ergebnis bleibt stehen | behoben | Tabellen ohne Prototyp, `try/catch` mit sichtbarer Meldung; Test `scripts/test_proto_schluessel.js` |
| SEC-04 | Actions nicht gepinnt, Rechte zu weit | behoben (`0d1bee2`) | SHA-Pins, `permissions` je Job, `persist-credentials: false` — Vorlagen für `ci.yml`, `release.yml`, `format-wache.yml` |
| SEC-05 | `github_status.ps1` hält fremde PRs für Formatwache-PRs | behoben | Herkunft (eigenes Repository + Label) geprüft, fremde PRs rot gewarnt; Steuerzeichen gefiltert |
| SEC-06 | `#antwort=` setzt beliebige Felder | behoben | Positivliste, Länge und Zeichen begrenzt; Test `scripts/test_sicherheit_seiten.js` |
| SEC-07 | Umbau: Tab-Absturz bei 3 MB | behoben | Obergrenze 5 Mio. Zeichen / 300 000 Datenfelder; Test wie oben |
| SEC-08 | keine Content-Security-Policy | behoben (Stufe 1) | CSP per Meta-Tag auf allen 25 Seiten (`'unsafe-inline'` bleibt nötig); Test wie oben |
| SEC-09 | `${{ … }}` in `run:` | behoben (`0d1bee2`) | Ausdrücke nur noch über `env:` |
| SEC-10 | `index.html`: Escaping unvollständig, Anfrage an Dritte | behoben | vollständiges `esc`, Datenschutzhinweis am Knopf |
| SEC-11 | XML-Schutz hängt von Bibliotheken ab | behoben | seit 26.12.2026 gegenstandslos: Die Formatwache liest nur noch PDF, im Job ohne Schreib-Token (SEC-02) |
| SEC-12 | Kleinigkeiten | teilweise | `.gitignore` um `*.xlsx`, `*.edi` ergänzt; `rel="noopener"` an allen `target="_blank"` |

## Nachaudit (08.12.2026)

Gesamtbewertung: **niedrig, ein Punkt mittel**. SEC-01, 03, 04, 06, 08, 09, 10, 11 bestätigt
(Angriffe gegen den neuen Stand wiederholt), SEC-05 laut Code.

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| NSEC-01 | Wächter der Formatwache prüfen nur Pfade und Muster, nicht die Struktur | behoben (`5b9ee2a`, Workflow `1ceed01`; Oktal-Lücke erst mit ASEC-01 geschlossen) | Strukturwächter `scripts/pruefe_datenstruktur.js`: außerhalb der Daten-Literale muss jede Datei exakt dem Stand `main` entsprechen; Texte werden dekodiert geprüft. `pruefe_daten_html.js` prüft alle Datendateien dekodiert. Golden-Signal und Zweig bestimmt der Schreib-Job selbst. Test `scripts/test_formatwache_waechter.js` |
| NSEC-02 | Umbenennungen verbergen Löschungen; Symlinks, Modi | behoben (`5b9ee2a`) | `pruefe_aenderungspfade.js` mit `--no-renames --raw`: nur Status M, nur Modus 100644; Test wie oben |
| NSEC-03 | Attribut in der Bedingungshilfe unkodiert | behoben | Art nur aus fester Liste (`hasOwnProperty`), sonst „sonstige“; Test `scripts/test_daten_escaping.js` |
| NSEC-04 | Umbau-Grenze mit leeren Segmenten umgehbar | behoben | Segmente zählen mit; Test `scripts/test_sicherheit_seiten.js` |
| NSEC-05 | `#antwort=`-Felder ohne Formatprüfung | behoben | MP-IDs per Link nur als 13 Ziffern; CONTRL, APERAK und Engine weisen MP-IDs ohne 13 Ziffern ab; Test `scripts/test_sicherheit_seiten.js` |
| NSEC-06 | Lücken in den Sicherheitstests | teilweise, ergänzt durch ASEC-07 | `test_daten_escaping.js` vergiftet alle längeren Text-Werte (≥ 8 Zeichen mit Leerzeichen) aller Datendateien, prüft Validator mit allen UTILMD-Golden und die Bedingungshilfe; Gegenproben (Kodierung zurückgedreht) schlagen an. Wächter-Test `test_formatwache_waechter.js`. Offen: Browser-Sicherheitstests laufen nur in der vollen Regression, nicht bei PRs |
| NSEC-07 | `vorschlagen` ohne `persist-credentials: false` | behoben (`1ceed01`) | |
| NSEC-08 | `quellen.lock.json` ungeprüft | behoben | `mako_wache.py`: Ordner, Dateiname, fileId, sha256 je Eintrag geprüft, Ablageorte aus Plattformdaten ebenso; Downloads höchstens 200 MB |
| NSEC-09 | Doku/Hygiene | teilweise | diese Übersicht aktualisiert |

## Drittes Audit (08.12.2026)

Gesamtbewertung: **niedrig bis mittel**, kein kritischer oder hoher Befund. Der Strukturwächter
hält gegen eingeschleusten Code (Abgleich mit einem echten JS-Parser über alle Datendateien,
Fuzzing ohne Treffer).

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| ASEC-01 | Oktal-Escapes (`\74` = „<“) umgingen die Wächter | behoben | Wächter lassen in Daten-Strings nur JSON-Escapes zu, Dekodierung über `JSON.parse`; Test `test_formatwache_waechter.js` (Oktal-, `\0`-, `\8`-Fälle, auch in einfachen Anführungszeichen) |
| ASEC-02 | Weitere unkodierte Ausgaben von Datenwerten | behoben | Validator (Registry-Seiten nur als relativer `.html`-Pfad, alle Texte kodiert), CONTRL/APERAK-Tabelle und Fehlermeldungen, Startseite (PDF-ID und Höchst-ID nur als Zahl), Produktpaket, Umbau; Test `test_daten_escaping.js` vergiftet zusätzlich kurze Werte an diesen Stellen |
| ASEC-03 | Golden-Signal aus dem Patch, Auto-Merge | behoben (**Workflow: Steffen**) | Auto-Merge aus `format-wache.yml` entfernt; jeder Vorschlag wartet auf Review. Die Golden-Zahl steht nur noch als Hinweis im PR-Kopf |
| ASEC-04 | Lock-Eintrag mit hoher fileId macht die Wache blind | behoben | Strukturwächter: Lock nur um neue Einträge mit fileId knapp über dem Höchstwert erweiterbar; `mako_wache.py pruefen` bricht ab, wenn das Lock fileIds über der Plattform enthält; Test wie oben und `--selbsttest` |
| ASEC-05 | PR-Beschreibung aus dem unvertrauenswürdigen Job | behoben (**Workflow: Steffen**) | Bericht aus „aufbereiten“ nur noch als Codeblock (Zaun länger als jede Backtick-Folge, `@` entschärft, 50 000 Byte); Kopf und Dateiliste aus dem Schreib-Job |
| ASEC-06 | Quadratische reguläre Ausdrücke (Validator, Ablehnungs-Abgleich) | behoben | Endzeichen per Schleife statt `/x+$/`, Befund-Klassifikation auf den Textanfang begrenzt, Validator und Ablehnungs-Abgleich höchstens 5 Mio. Zeichen; Test `test_sicherheit_seiten.js` |
| ASEC-07 | Testlücken | weitgehend behoben | Oktal-Fälle, Positivprobe für den Datenwächter, Lock-Fälle; `mako_wache.py --selbsttest` in der Regression (`test_mako_wache.js`); `test_daten_escaping.js` deckt Startseite, CONTRL/APERAK und Produktpaket ab. Offen: Browser-Tests nicht bei PRs |
| ASEC-08 | Self-XSS im Produktpaket | behoben | Wertedetail kodiert (HTML) bzw. mit Freigabezeichen (EDIFACT) |
| ASEC-09 | Hygiene | weitgehend behoben (Workflow und Konto: Steffen) | `.gitignore` um `*.zip`/`*.xml`; `package-lock.json` versioniert, CI mit `npm ci`; `.github/dependabot.yml` (Actions, npm; monatlich); Release: Prüfung in eigenem Job ohne Schreibrecht; `lies_aenderungshistorie.py --js` schreibt JSON-Strings; Prüf-ID im Export-Dateinamen bereinigt. Commit-E-Mail: GitHub-noreply-Adresse (Inhaber). Pages-Ursprung: siehe unten |

## Einstellungen auf GitHub (nur durch den Repository-Inhaber)

1. **Branch-Schutz für `main`** (Settings → Branches → Add rule bzw. Rulesets):
   Pull Request vor dem Zusammenführen verlangen, Status-Check „Smoke (Node-Kern)“
   verlangen, Force-Push und Löschen verbieten.
2. **`FORMATWACHE_AUTOMERGE`** (Settings → Secrets and variables → Actions → Variables):
   wird seit ASEC-03 nicht mehr ausgewertet — Variable löschen. Die Formatwache führt
   nie selbst zusammen.
3. **Standardrechte des Tokens** (Settings → Actions → General → Workflow permissions):
   „Read repository contents and packages permissions“. Die Workflows fordern Schreibrechte
   selbst an, wo sie sie brauchen. „Allow GitHub Actions to create and approve pull
   requests“ muss für die Formatwache eingeschaltet bleiben.
4. **Fork-PRs** (Settings → Actions → General): „Require approval for all outside collaborators“.

## Viertes Audit (09.12.2026, unabhängig, Stand `12db0c1`)

Gesamtbewertung: **niedrig bis mittel**, kein kritischer oder hoher Befund. 1 850 XSS-Fuzzing-
Durchläufe ohne Ausführung; Strukturwächter deckungsgleich mit einem echten JS-Parser.

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| BSEC-01 | EDIFACT-Injektion über unmaskierte Generatorfelder und die Antwortkette | behoben | alle Werte mit `edi()`, MOA-Betrag als Zahl geprüft, Abschlussprüfung auf Segmentenden; Test `test_edifact_injektion.js` |
| BSEC-02 | Registry-Werte steuern Links und Skriptpfade im Validator | behoben | `sichereSeite()` an allen Registry-Links (Validator, Importprüfung, Folgenachrichten); `metaPfad`/`metaVar` nur aus Positivliste (Validator, Abgleich, Importprüfung); Wächter prüfen Muster auch nach Entfernen von Tab/Steuer-/unsichtbaren Zeichen; Tests `test_formatwache_waechter.js`, `test_sicherheit_seiten.js` |
| BSEC-03 | Lock-Grenze 5 000 lässt sich zum Blenden nutzen | behoben (**Workflow: Steffen**) | Strukturwächter mit `--befund`: neue Lock-Einträge und `hoechsteMakoFileId` nur für Fehlerkorrekturen, die der Job „pruefen“ gemeldet hat; Dateiname endet auf `_<fileId>`; Test `test_formatwache_waechter.js` |
| BSEC-04 | Alte Formatwache auf Tag `v0.11.0-beta` startbar | behoben (**Workflow und Einstellungen: Steffen**) | `FORMATWACHE_AUTOMERGE` gelöscht, Ruleset verlangt Freigabe (kein Bot-Merge, gleich welche Workflow-Fassung); schreibende Jobs der Formatwache nur auf `main`; Token bei cron-job.org fein-granular (nur dieses Repository, nur „Actions“) |
| BSEC-05 | „Speichern“ verändert die Segmentstruktur bei `?’` | behoben | Freistellung nur bei gerader Zahl vorangehender `?`; Zerleger mit Zustand; Test `test_edifact_injektion.js` |
| BSEC-06 | Zip-Bomben, Importprüfung ohne Größengrenze | behoben | seit 26.12.2026 gegenstandslos, das Lock nimmt nur noch PDF auf (geprüft in `mako_wache.py` und im Strukturwächter); vorher `mako_wache.py`: DOCX/XLSX höchstens 2 GiB entpackt und 300:1, sonst abgelehnt (`zip-pruefen` kontrolliert den Spiegel); Importprüfung höchstens 5 Mio. Zeichen; Formatwache `vorschlagen` mit Zeitlimit; Tests `--selbsttest`, `test_sicherheit_seiten.js` |
| BSEC-07 | CSP `'unsafe-inline'`, kein Clickjacking-Schutz | Einbettschutz behoben; CSP ohne `'unsafe-inline'` zurückgestellt (siehe „Mittelfristig“) | Jede Seite bleibt in einem fremden Rahmen unsichtbar und öffnet sich als Hauptfenster; Test `test_sicherheit_seiten.js` |
| BSEC-08 | Plattformtitel ungefiltert in Issues | behoben (**Workflow: Steffen**) | Befund in Issue und Job-Zusammenfassung nur als Codeblock (`@` entschärft, Backticks entfernt, 50 000 Byte); `pr.md` vor der Zaun-Schleife gekürzt |
| BSEC-09 | Supply-Chain-Härtung | weitgehend behoben (**Workflow: Steffen**) | `pip --only-binary :all:` (alle 8 Pakete als Wheel), `apt-get update` und poppler-Version im Log, Dependabot-Wartezeit 7 Tage, Release mit `.sha256`-Anhang. Offen: PDF-Lesen im Container mit festem Image, Playwright-Browser ungepinnt (Job ohne Schreibrecht) |
| BSEC-10 | Klarname/Gmail in alten Commits | bekannt (noreply ab 09.12.2026) | |
| BSEC-11 | Testlücken | behoben | Gegenproben-Lücken G02 (Importprüfung), G04 (`sichereSeite`), G09 (`javascript:`), G15 (PDF-ID) haben Tests; Temp-Datei im Abgleich-Test per `mkdtemp` |

## Fünftes Audit (10.12.2026, Stand `e466166`)

Gesamtbewertung: **niedrig**, kein kritischer, hoher oder mittlerer Befund. Neu geprüft:
Firefox (Sicherheitstests grün), Einbettschutz in vier Rahmenvarianten (bleibt verborgen),
Element-/Komponentenverschiebung über alle Prüf-IDs (308 Nachrichten, kein unmaskierter
Wert), Action-Pins, `pip-audit`, `npm audit` (ohne Befund).

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| CSEC-01 | Gemeldete Fehlerkorrekturen kamen als Artefakt in den Schreib-Job; Artefakte eines Laufs kann jeder seiner Jobs ersetzen | behoben (**Workflow: Steffen**) | `mako_wache.py pruefen` gibt `korrekturen` als Job-Ausgabe aus; Strukturwächter `--korrekturen` (Format geprüft); `--befund` nur noch für ältere Workflow-Fassungen; Test `test_formatwache_waechter.js` |
| CSEC-02 | Seitenpfade wie `//host/x.html` galten als relativ | behoben | Seitenprüfung in Validator, Importprüfung, Folgenachrichten ohne führenden Schrägstrich und ohne `//`; Wächter lehnen `//` und `\\` in Datentexten ab; Tests `test_sicherheit_seiten.js`, `test_formatwache_waechter.js` |
| CSEC-03 | „Speichern“ konnte die Segmentstruktur ändern (freigestellter Zeilenumbruch, UNA mit eigenen Servicezeichen) | behoben | Zerlegung wie im Validator, Servicezeichen aus der UNA, Abschlussprüfung „gleicher Aufbau“ vor dem Speichern; Test `test_edifact_injektion.js` |
| CSEC-04 | Einzeilige Datendateien erschweren das Review von Formatwache-Vorschlägen | behoben (**Workflow: Steffen**) | `scripts/aenderungsliste.js` (Zerleger des Strukturwächters, Stand `main`) listet jeden geänderten, neuen und entfernten Wert mit Pfad als Codeblock in der PR-Beschreibung; Test `test_aenderungsliste.js` |
| CSEC-05 | Direkter Push auf `main` (Admin-Bypass) vor der Smoke-Prüfung | behoben (Prozess, Inhaber) | Änderungen gehen über Zweig und Pull Request (seit 10.12.2026, PR #9/#10) |
| CSEC-06 | Pfadableitung der Folgenachrichten/Importprüfung hängt am Ordnernamen | behoben | Wurzel aus der Lage des eigenen Skripts (`document.currentScript`); ohne Treffer relativ statt absolut; Regression in einem anders benannten Ordner grün |
| CSEC-07 | `github_status.ps1`: eine Ausgabe ohne Steuerzeichenfilter | behoben | Commit-Nachricht über `Sauber()` |
| CSEC-08 | Hygiene: Typprüfung `fileId`, Job `fehler` nur auf `main`, weitere Workflow-Punkte | behoben (**Workflow: Steffen**) | `fileId` der Plattform nur als Ganzzahl (`--selbsttest`); `fehler` nur auf `main`; `package-manager-cache: false` in allen `setup-node`-Schritten; `concurrency` im Release. Offen bewusst: `FORMATWACHE_TOKEN` ohne Environment (kein Secret gesetzt) |

## Sechstes Audit (10.12.2026, Stand `55a824c`, unabhängiger Prüfer)

Gesamtbewertung: **niedrig**, kein kritischer, hoher oder mittlerer Befund. Jede Korrektur
ist mit einer Gegenprobe belegt: Der zugehörige Test wird rot, wenn die Korrektur fehlt.

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| DSEC-01 | `hoechsteMakoFileId` per Regex gelesen; Zahlen wie `12370e3`, `012370`, doppelte Schlüssel oder `12371.0` im Lock täuschten Wächter bzw. legten die Formatwache still | behoben | Zahlen nur als Ganzzahl ohne führende Null, Komma oder Exponent; doppelte Schlüssel abgelehnt (JS- und JSON-Daten); `hoechsteMakoFileId` über die Token, genau einmal; Test `test_formatwache_waechter.js` |
| DSEC-02 | Änderungsliste wertete `010` wie `10` (Browser: 8) | behoben | Zahl in anderer Schreibweise erscheint als Änderung mit Warnzeichen; Datei ohne erkennbare Wertänderung wird gemeldet; Test `test_aenderungsliste.js` |
| DSEC-03 | Tests prüften Abschlussprüfung beim Speichern und Seitenprüfung in Importprüfung/Folgenachrichten nicht wirksam | behoben | Funktionale Tests (unterschobene fehlerhafte Umwandlung; Registry mit fremden Seiten) in `test_edifact_injektion.js`, `test_sicherheit_seiten.js` |
| DSEC-04 | Änderungsliste konnte Änderungen hinter vielen anderen Einträgen abschneiden | behoben | Reihenfolge geändert → entfernt → neu, eigener Anteil je Datei, Kürzung oben deutlich gemeldet; Test `test_aenderungsliste.js` |

## Siebtes Audit (27.12.2026, Stand `afeeec2`, mit BDEW_Reader 0.25.0)

Gesamtbewertung: **niedrig**, kein kritischer, hoher oder mittlerer Befund. 3 000 Prüfungen mit
präparierten Nachrichten und 2 134 präparierte Links ohne Skriptausführung; vergiftete Datendateien
(270 408 Werte) ebenso; EDIFACT-Trennzeichen in 5 803 Formularfeldern immer maskiert.

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| ESEC-01 | Ein AHB, in dem der Leser nichts fand, galt als „gelesen mit Befund“; der Vorschlag der Formatwache hätte die zugehörigen Daten gelöscht, ohne dass ein Wächter anschlägt | behoben (BDEW_Reader 0.26.0) | Dokument ohne Inhalt ist nicht lesbar, Daten bleiben auf dem bisherigen Stand; der Leser meldet Prüf-IDs, die nur die Anwendungsübersicht nennt; `lies_bdew_pdf.py` bricht ab, wenn einem Format alle oder mehr als ein Zehntel der Prüf-IDs fehlen; Tests `test_leser.py`, `test_formatstand.py` (BDEW_Reader) |
| ESEC-02 | Kurzer `#antwort=`-Link mit vielen Positionen hielt die Generatorseite an | behoben | Antwortcodes einmal für alle Positionen, höchstens 500 Positionen mit Hinweis, Aufbau des Links geprüft; Test `test_sicherheit_seiten.js` |
| ESEC-03 | BDEW_Reader ohne Grenze je Dokument | behoben (BDEW_Reader 0.26.0) | eigener Prozess je Dokument mit Zeit- und Speichergrenze; Überschreitung macht nur dieses Dokument nicht lesbar und wird im Issue genannt |
| ESEC-04 | Validator bei Millionen Trennzeichen in einem Segment sehr langsam | behoben | Schleife endet beim letzten bekannten Element; Test `test_sicherheit_seiten.js` |
| ESEC-05 | Formate und Codelisteneinträge ungeprüft als regulärer Ausdruck | behoben | nur Angaben der Form `n1-n2-n1-n8`; Einträge mit anderen Zeichen gelten wörtlich; Test `test_erlaubte_codes.js` |
| ESEC-06 | Codeauswahl und Muster des Pfadwächters ohne wirksamen Test | behoben | `test_daten_escaping.js` öffnet die Auswahlblätter, `test_formatwache_waechter.js` prüft die Muster einzeln |
| ESEC-07 | Pflege: diese Übersicht, BDEW_Reader ohne Tests auf GitHub, Pillow 13.0.0 mit CVE-2026-137940 | behoben bis auf Pillow | Betroffen ist nur `ImageMath`, das hier niemand benutzt; Pillow anheben, sobald eine korrigierte Fassung erscheint |
| ESEC-08 | Versionsvergleich: Nummer einer umnummerierten Bedingung unkodiert | behoben | `esc()`; Test `test_versionsvergleich.js` |

## Hinweise

- **GitHub Pages** liefert aus dem Zweig `main` aus („Deploy from a branch“, eingerichtet
  vom Inhaber, Stand 09.12.2026). Jeder Push auf `main` ist damit sofort öffentlich — deshalb
  Ruleset mit Pflicht-Pull-Request für alle außer dem Inhaber.
- **Release-Tags** `v*` sind per Ruleset `release-tags` geschützt (kein Verschieben, kein
  Löschen, kein Force-Push; ohne Ausnahme, auch nicht für Admins; neue Tags bleiben möglich).
  Getestet am 09.12.2026: Umhängen von `v0.11.0-beta` mit GH013 abgelehnt.
- **Actions-Einstellungen** (09.12.2026): nur Actions von GitHub und
  `peter-evans/create-pull-request`; volle Commit-SHA Pflicht; Standardrechte nur Lesen.

- **Gemeinsamer Pages-Ursprung.** GitHub Pages liefert alle Projekte des Kontos unter
  `sh-prog-edi.github.io` aus. `'self'` in der CSP und `localStorage` (nur `edigenTheme`)
  teilen sich deshalb alle Projekte dieses Kontos. Weitere Projekte unter dem Konto sind
  damit Teil der Vertrauensgrenze. `frame-ancestors` lässt sich per Meta-Tag nicht setzen;
  die Seiten haben keine zustandsändernden Aktionen, Clickjacking wirkt kaum.
- **Python-Pakete der Formatwache** (`werkzeuge/requirements-formatwache.txt`, mit Hashes)
  erneuert Dependabot nicht. Von Hand: `pip-compile --generate-hashes` (pip-tools) mit
  Python 3.13 und dem einen direkten Paket pdfplumber.
- **BDEW_Reader** (eigenes Repository) führt der Job „aufbereiten“ mit festem Commit aus (`ref` im
  Workflow). Er läuft wie die übrigen Leser ohne Schreibrechte und Secrets; ein neuer Stand wirkt erst,
  wenn `ref` geändert wird. Seine Ausgabe geht durch dieselben Wächter.
- **Pfadwächter:** Seit dem 24.12.2026 darf ein Vorschlag auch bestehende Dateien unter
  `_engine/daten/vergleich/` ändern (Versionsvergleich). Struktur- und Datenwächter gelten dort ebenso.
- **`apt-get install poppler-utils`** in der Formatwache ist ungepinnt; die Pakete sind von
  Ubuntu signiert.

## Mittelfristig

- **Bewusst zurückgestellt nach Audit 4 (09.12.2026), Ziel jeweils anders erreicht:**
  - *Formatprüfung jedes Generatorfelds gegen das MIG-Format* (BSEC-01): Struktur-Injektion
    ist durch Maskierung aller Werte und die Abschlussprüfung ausgeschlossen; eine
    vollständige n/an/Längenprüfung wäre eine fachliche Erweiterung.
  - *Feldbezogene Positivlisten im Strukturwächter* (BSEC-02) und *Abgleich neuer
    Lock-Einträge mit den exakten Ablageorten* (BSEC-03): Die Seiten prüfen Pfade und Links
    selbst; neue Lock-Einträge sind an den Befund des Jobs „pruefen“ und das Namensschema
    gebunden.
  - *PDF-Lesen im Container mit festem Image* und *gepinnte Playwright-Browser* (BSEC-09):
    beide nur in Jobs ohne Schreibrecht; Pakete signiert, Versionen im Log; ein festes
    Image bekäme Sicherheitskorrekturen nur bei aktiver Pflege.
  - *Herkunftsnachweis (Attestierung) für Releases* und *Dependabot für pip*: `.sha256`-
    Anhang genügt; Python-Pakete mit Hashes von Hand per `pip-compile`.
- **Eigenes Vorhaben: CSP ohne `'unsafe-inline'`** (BSEC-07): Inline-Handler durch
  `addEventListener` ersetzen, Inline-Skripte auslagern, dann `script-src 'self'`. Zweite
  Schutzschicht hinter der Kodierung (die in 1 850 Fuzzing-Läufen von Audit 4 gehalten hat).

- **`"use strict"` in den Datendateien — bewusst zurückgestellt (09.12.2026).** Der strikte
  Modus würde Legacy-Oktal-Escapes (`\74`) in Datenwerten schon beim Laden ablehnen. Die
  Lücke ist seit ASEC-01 anders geschlossen (Wächter erlauben nur JSON-Escapes), und ohne
  Auto-Merge geht kein Vorschlag ungesehen nach `main`. Der Aufwand (rund ein Dutzend
  Generatoren, Verhaltensänderungen in handgeschriebenen Dateien mit Funktionen) stünde in
  keinem Verhältnis. Bei Bedarf: nur für rein maschinell erzeugte Datendateien einführen.

- Inline-Skripte und `onclick`-Handler auslagern, dann `'unsafe-inline'` aus `script-src`
  streichen (CSP Stufe 2).
- Abhängigkeiten der Formatwache halbjährlich neu kompilieren (Kopf der Requirements-Datei).
