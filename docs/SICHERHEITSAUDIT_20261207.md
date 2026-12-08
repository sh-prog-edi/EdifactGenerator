# Sicherheitsaudit EdiGen / EdifactGenerator

| | |
|---|---|
| **Prüfgegenstand** | Repository `sh-prog-edi/EdifactGenerator`, Stand `main` = `248e039` |
| **Prüfdatum** | 07.12.2026 |
| **Art** | Unabhängiges IT-Sicherheitsaudit (statische Analyse und dynamische Verifikation) |
| **Testobjekt** | Unveränderter Export per `git archive 248e039` nach `/tmp/secaudit/EdifactGenerator`. Das Repository wurde nicht verändert. Die Arbeitskopie `/tmp/arbeit_ci/…` steht auf `b4541a2` mit lokalen Änderungen und wurde deshalb **nicht** als Testobjekt verwendet. |
| **Werkzeuge** | grep/Lesen, Playwright 1.56/Chromium (headless, `file://`), Node 22, Python 3 (python-docx 1.2.0, lxml 6.1.3, openpyxl 3.1.5), `npm audit` |
| **Hilfsskripte** | alle unter `/tmp/secaudit/` (siehe Anhang) |

---

## 1. Kurzfazit

**Gesamtbewertung: niedrig bis mittel.** Es gibt keinen kritischen und keinen hohen Befund.

Der wichtigste Angriffsweg ist gut abgesichert: Eine präparierte EDIFACT-Datei eines Marktpartners wird in Validator, Ablehnungs-Abgleich, Umbau oder der Importprüfung einer Maske eingefügt. Dafür wurden rund **26 000 feldweise XSS-Mutationen** aus 98 echten Nachrichten (11 Formate) sowie 14 CONTRL/APERAK-Paaren getestet. Ergebnis: **kein einziger Treffer.** Eine Positivkontrolle mit abgeschaltetem `esc()` schlug zu 100 % an. Der Parser arbeitet linear, ReDoS wurde nicht gefunden. Im Repository und in der Historie liegen keine Geheimnisse und keine Originaldokumente.

Die verbleibenden Risiken liegen an zwei anderen Stellen. Erstens wird den **eigenen, maschinell erzeugten Datendateien** blind vertraut. Zweitens verarbeitet die **Formatwache-Pipeline** Inhalte aus dem Netz mit Schreibrechten.

### Top-Risiken

1. **SEC-01 (mittel): Gespeicherte XSS über die generierten Datendateien.** Texte aus den BDEW-AHB (Feldnamen, Segmentbeschreibungen, Code-Bezeichnungen, Anwendungsfall, EBD-Antwortcodes, Antwort-Mappings) landen ohne Escaping per `innerHTML` in **allen 14 Engine-Generatorseiten, den UTILMD-Vollformularen und im Validator** (verifiziert). Diese Texte kommen über die Formatwache automatisch aus dem Netz ins Repository. Wer ein BDEW-Dokument manipulieren oder einen präparierten PR durchbringen kann, bringt Skript in die ausgelieferte Seite.
2. **SEC-02 (mittel): Die Formatwache verarbeitet Fremddokumente mit Schreib-Token.** Dazu kommen ein optionales PAT, ungepinnte `pip install`, ungepinnte Drittanbieter-Action und auf Wunsch automatisches Zusammenführen ohne Review. In dieser Kombination ist SEC-01 eine Lieferkette bis in die ausgelieferte Seite.
3. **SEC-03 (mittel): Absturz durch Werte wie `toString`/`__proto__`.** Danach bleibt das **vorherige Ergebnis stehen**, und das ohne Warnung (verifiziert). Im Validator wird so eine präparierte Nachricht als „fehlerfrei“ angezeigt, wenn vorher eine fehlerfreie geprüft wurde. Der Ablehnungs-Abgleich bleibt nach einem Absturz bis zum Neuladen „hängen“.

---

## 2. Methodik und Prüfumfang

### Bedrohungsmodell

| Angreifer | Weg | Ziel |
|---|---|---|
| Marktpartner | präparierte EDIFACT-, CONTRL- oder APERAK-Datei, die der Anwender einfügt | Skriptausführung, verfälschte Prüfaussage, DoS im Browser |
| beliebiger Dritter | Link auf die Seiten (`#pruefe=`, `#antwort=`, `?stand=`) | reflektierte XSS, Inhaltsfälschung |
| beliebiger Dritter | PR oder Issue im öffentlichen Repository | CI-Missbrauch, Täuschung des Maintainers |
| Upstream (BDEW-Plattform kompromittiert oder Fehler) | manipuliertes DOCX/XLSX/PDF oder manipulierte API-Antwort | Code im Runner, Schadinhalt in den Datendateien, Auslieferung über Pages |
| Paketquellen | kompromittiertes PyPI-/npm-Paket oder umgehängter Action-Tag | Code im Runner mit Schreib-Token |

### Geprüft

1. **Web-Frontend.** Alle 24 HTML-Seiten und die Engine `_engine/*.js`. Systematische Suche nach DOM-Senken (`innerHTML` 119×, `outerHTML`, `document.write`, `eval`, `new Function`, `setTimeout(String)`, `postMessage`, Storage, `fetch`, `target=_blank`, `Object.assign`, `JSON.parse`, Blob-Downloads).
   - Dynamisch per Playwright: feldweises XSS-Fuzzing in `validator.html`, `ablehnung-abgleich.html` (links und rechts), `umbau.html` und der Importprüfung der UTILMD-Maske.
   - Generatorfelder mit Nutzlast.
   - Daten-Vergiftung aller 102 Datendateien.
   - URL-Fragmente.
2. **Fremde Dateien.** DoS-Messungen mit bis zu 3 MB (50 000 Segmente, 2 MB in einem Element, 1 MB Freigabezeichen, 200 000 Trenner, 2 000 Nachrichten, manipuliertes UNA, Müll). Dazu Fuzzing mit Prototyp-Schlüsseln (`__proto__`, `constructor`, `toString`, `hasOwnProperty`): rund 37 000 Läufe.
3. **Python-Werkzeuge.** Alle `subprocess`-Aufrufe, Netzwerkzugriffe, XML/ZIP-Verarbeitung und Schreibpfade. Praktischer Test von XXE, Billion Laughs und Zip-Slip gegen python-docx mit selbst gebauten DOCX.
4. **GitHub Actions.** `ci.yml`, `format-wache.yml`, `release.yml`: Rechte, Auslöser, Ausdrucks-Injection, Pinning, Secrets, Auto-Merge.
5. **Abhängigkeiten.** `npm audit` auf einem Lockfile, das aus `package.json` erzeugt wurde. Python-Pakete aus dem Workflow nach Kenntnisstand.
6. **Windows-Skripte.** `github_status.bat` und `werkzeuge/github_status.ps1`.
7. **Geheimnisse und Datenschutz.** `git log --all -p` über alle 48 Commits mit Mustern (`ghp_`, `github_pat_`, `gho_`, `ghs_`, `AKIA…`, `-----BEGIN … PRIVATE`, `xox?-`, `sk-…`, `AIza…`, `password|token|secret = "…"`). Dazu gelöschte Dateien in der Historie, größte Blobs, Dateitypen, conuti-Spuren und Lizenzlage.
8. **Auslieferung.** Externe Ressourcen, CSP, Anfragen an Dritte.

### Nicht geprüft

- Einstellungen des GitHub-Repositorys: Branch-Schutz, Standardrechte des `GITHUB_TOKEN`, Wert der Variable `FORMATWACHE_AUTOMERGE`, vorhandene Secrets, Pages-Konfiguration. Diese sind nicht einsehbar. Es gab bewusst keine Abfrage gegen GitHub.
- Live-Auslieferung (HTTP-Header von GitHub Pages) und die Konfiguration bei cron-job.org.
- Andere Browser als Chromium. Echte Läufe der Formatwache, denn es gab keine Netzwerkzugriffe auf bdew-mako.de.
- Speichersicherheit von poppler/`pdftotext`.
- Eine vollständige Prüfung aller Python-Extraktoren auf fachliche Robustheit. Geprüft wurden nur sicherheitsrelevante Muster.

---

## 3. Befunde

Übersicht:

| Kennung | Schwere | Titel | Status |
|---|---|---|---|
| SEC-01 | mittel | Gespeicherte XSS über generierte Datendateien (AHB/EBD-Texte → `innerHTML`) | verifiziert |
| SEC-02 | mittel | Formatwache: Fremddokumente mit Schreib-Token, ungepinnte Pakete, optionales Auto-Merge | aus Code abgeleitet |
| SEC-03 | mittel | Absturz durch Prototyp-Namen als Datenwert; veraltetes Ergebnis bleibt stehen | verifiziert |
| SEC-04 | niedrig | Workflow-Härtung: Actions nicht SHA-gepinnt, Rechte zu breit oder nicht gesetzt | aus Code abgeleitet |
| SEC-05 | niedrig | `github_status.ps1`: fremde PRs erscheinen als Formatwache-PR; Steuerzeichen ungefiltert | aus Code abgeleitet |
| SEC-06 | niedrig | `#antwort=` auf CONTRL/APERAK-Seiten setzt beliebige Felder, auch die Ausgabe | verifiziert |
| SEC-07 | niedrig | DOM-Verstärkung in `umbau.html`: Tab-Absturz bei 3 MB | verifiziert |
| SEC-08 | niedrig | Keine Content-Security-Policy; Inline-Skripte und Inline-Handler | aus Code abgeleitet |
| SEC-09 | Info | `${{ … }}`-Ausdrücke in `run:` (derzeit nicht ausnutzbar) | aus Code abgeleitet |
| SEC-10 | Info | Netzprüfung in `index.html`: Anfrage an Dritte, Escaping-Helfer unvollständig | aus Code abgeleitet |
| SEC-11 | Info | XML-Parser der Pipeline: Schutz hängt von Bibliotheksvorgaben ab | teilweise verifiziert |
| SEC-12 | Info | Kleinere Punkte: `target=_blank` ohne `rel`, `.gitignore`-Lücken, Dritt-Token, Autor-E-Mail, Lizenzlage | aus Code abgeleitet |

---

### SEC-01 — Gespeicherte XSS über die generierten Datendateien (mittel)

| | |
|---|---|
| **CWE** | CWE-79 (Stored XSS), CWE-116 (fehlende Ausgabekodierung) |
| **Dateien** | `_engine/ahb-form-engine.js:236-238` (Antwortcode-Optionen `${o.t}`, Label `${deE.name}`), `:266`, `:271`, `:274` (`<code>${codes[0][0]}</code> … ${codes[0][1]}`), `:281`, `:304`, `:315`, `:374` (`${inst.section}`), `:388`, `:400`; `validator.html:600` (`${b}` = `meta.beschreibung`, `meta.kommunikation`), `validator.html:650`, `validator.html:810-811` (`${ziel.label}`, `${ziel.hinweis}` aus `antwort-mappings-generiert.js`) |
| **Quelle der Daten** | `*/pruef-ids/_form-meta.js`, `_engine/daten/ebd-antwortcodes.js`, `_engine/daten/antwort-mappings-generiert.js`. Sie werden maschinell aus BDEW-DOCX/XLSX erzeugt, auch automatisch durch die Formatwache. |

**Beschreibung.** Fremddaten aus Nachrichten werden in validator/ablehnung/umbau/import konsequent über `esc()` geführt. Die **Formular-Engine** (`ahb-form-engine.js`) hat dagegen gar keine allgemeine Escape-Funktion. Sie baut Labels, Segmentköpfe, feste Codes und Select-Optionen per Template-String und `innerHTML`. Auch der Validator gibt Texte aus der Prüfgrundlage roh aus. Diese Texte stammen wörtlich aus den BDEW-Dokumenten. Die echten Daten enthalten bereits HTML-Metazeichen, z. B. `"POG bei verbrauchender Marktlokation > 100.000 kWh/a mit iMS"` in `202610/Rechnungsstellung/PRICAT/pruef-ids/_form-meta.js`. Die Generatoren schreiben die Texte korrekt per `json.dumps` als JS-Literal. Das verhindert JS-Injection in die Datei, aber nicht HTML-Injection bei der Anzeige.

**Angriffsszenario.**
1. Ein manipuliertes BDEW-Dokument wird veröffentlicht. Möglich sind eine kompromittierte Plattform oder ein Dokument mit `<img src=x onerror=…>` in einer Bedingungs- oder Bezeichnungszelle.
2. Die Formatwache übernimmt es automatisch und legt einen PR an. Mit `FORMATWACHE_AUTOMERGE=immer` wird er ohne Review zusammengeführt.
3. Der Diff einer Fehlerkorrektur umfasst oft mehrere MB erzeugter Daten. Eine einzelne Nutzlast fällt im Review kaum auf.
4. Nach dem Merge läuft das Skript bei jedem Nutzer, der die Maske oder den Validator öffnet. Bei GitHub Pages geschieht das im Ursprung `sh-prog-edi.github.io`, den sich alle Pages-Projekte dieses Kontos teilen.

Derselbe Weg steht einem externen PR offen, der „nur Datendateien“ ändert.

**Reproduktion (verifiziert).**
- `python3 -I /tmp/secaudit/vergifte.py <Kopie>` setzt in alle String-Literale der Datendateien eine Nutzlast `<img src=x onerror=__x(ID)>` ein. Die Syntax bleibt gültig, geprüft mit `node --check`.
- `node /tmp/secaudit/daten_test.js` lädt danach alle Seiten und bedient sie.
- Ergebnis: Skriptausführung auf **49 Seiten/Stand-Kombinationen**. Betroffen sind die `_form-meta.js` aller 14 Engine-Formate × 2 Stände, beider UTILMD-Vollformulare, `ebd-antwortcodes.js` (UTILMD-Vollformular) und `antwort-mappings-generiert.js` (Validator).
- Nicht betroffen: `_bedingungen.js`-Texte, `codelisten.js`, `ablehnung-abgleich.html`, `umbau.html`, die UTILMD-Masken `index.html`, CONTRL/APERAK und `index.html`.
- Feldweise eingegrenzt mit `/tmp/secaudit/sink_test.py` und `sink_test.js` am Beispiel ORDERS 202610:

```
beschreibung  Generator: 0 Treffer   | Validator: 1 Treffer (dl#erkennung, validator.html:600)
section       Generator: 10 Treffer (span.expr, ahb-form-engine.js:374)
name          Generator: 10 Treffer (label, ahb-form-engine.js:238/266/271/315)
codetext      Generator:  9 Treffer (div.fix,  ahb-form-engine.js:274)
```

**Empfehlung.**
1. In `ahb-form-engine.js` einen zentralen `esc()` einführen, wie in `validator.html`, und **jeden** Wert aus Meta- oder Datendateien in Text und Attributen darüber führen. Das betrifft `name`, `section`, `expr`, Codes und Codetexte, `o.t`, `o.code`, `o.ebd`, `a.hinweis`, `gruppenAusdruck`, `restBedingungen`.
2. In `validator.html:600/650/810-811` `esc()` ergänzen.
3. Den bestehenden Test `scripts/test_html_escaping.js` um eine Variante mit „vergifteter“ Meta erweitern. `vergifte.py` und `daten_test.js` können als Vorlage dienen.
4. Zusätzlich in der Pipeline prüfen: Erzeugte Texte, die `<` gefolgt von einem Buchstaben, `/` oder `!` enthalten oder `javascript:`/`on…=`, brechen den Lauf ab oder werden im PR markiert.

---

### SEC-02 — Formatwache: Fremddokumente mit Schreib-Token, ungepinnte Pakete, optionales Auto-Merge (mittel)

| | |
|---|---|
| **CWE** | CWE-829 (Einbindung aus nicht vertrauenswürdiger Quelle), CWE-494 (Download ohne Integritätsprüfung), CWE-250 (zu hohe Rechte) |
| **Datei** | `.github/workflows/format-wache.yml:44-47, 118-120, 148-150, 215-233`; `werkzeuge/mako_wache.py:226-236, 412-425, 450-460` |

**Beschreibung.** Der Job `aktualisieren` führt nacheinander aus:
1. `actions/checkout` mit `secrets.FORMATWACHE_TOKEN || github.token`. Das Token bleibt in `.git/config` gespeichert (`persist-credentials` ist standardmäßig `true`).
2. `pip install python-docx openpyxl ebdamame`, **ohne Versionspin und ohne Hashes**.
3. Den Download **neuer, noch unbekannter** Fassungen von `bdew-mako.de`. Für neue fileIds gibt es naturgemäß keinen erwarteten SHA-256-Wert.
4. Das Parsen dieser Dateien mit python-docx, openpyxl, ebdamame und poppler.
5. `node scripts/regression_alle.js`.
6. PR-Erstellung mit der Drittanbieter-Action `peter-evans/create-pull-request@v8` (Tag, kein SHA).
7. Optional `gh pr merge` ohne menschliches Review.

Alle Schritte laufen mit `contents: write`, `pull-requests: write` und `issues: write`, gegebenenfalls mit einem PAT. Ein PAT löst zudem Folge-Workflows aus.

Gut gelöst ist bereits: Der Spiegel bekannter Fassungen wird per SHA-256 gegen `quellen.lock.json` geprüft, TLS wird von `urllib` verifiziert, und Auto-Merge steht standardmäßig auf „aus“.

**Angriffsszenario.**
- Ein kompromittiertes PyPI-Release eines der drei Pakete oder ihrer transitiven Abhängigkeiten läuft im Runner. Es liest das Token aus `.git/config` oder der Umgebung und pusht direkt auf Zweige. Mit einem PAT mit `contents`-Recht und ohne Branch-Schutz geht das auch auf `main`.
- Ein umgehängter Tag `v8` von `create-pull-request` hätte dieselbe Wirkung.
- Ein manipuliertes Upstream-Dokument wirkt über SEC-01. Mit `FORMATWACHE_AUTOMERGE=immer` landet es ohne Review in der Auslieferung. `ohne-golden` schützt dagegen nicht, denn reine Text- und Labeländerungen ändern die Golden-Nachrichten nicht.

**Reproduktion (aus Code abgeleitet).** Siehe die genannten Zeilen. Nicht ausgeführt, weil es keine Netzwerkzugriffe gab.

**Empfehlung.**
1. `FORMATWACHE_AUTOMERGE=immer` nicht verwenden. `ohne-golden` nur zusammen mit der Prüfung aus SEC-01 (HTML-Muster in erzeugten Texten) erlauben. Branch-Schutz auf `main` mit Pflicht-Review aktivieren, für Bot-PRs mindestens den Smoke-Check als Pflicht.
2. Python-Abhängigkeiten in einer `werkzeuge/requirements.txt` mit `==` und `--require-hashes` pinnen.
3. Actions auf Commit-SHA pinnen (siehe SEC-04).
4. Jobs trennen: Parsen und Pipeline ohne Schreib-Token (`permissions: contents: read`, `persist-credentials: false`), das Ergebnis als Artefakt übergeben. Nur ein kleiner Folge-Job mit Schreibrechten legt den PR an.
5. Ein PAT als fine-grained Token anlegen, nur für dieses Repository, nur `contents` und `pull-requests`, mit kurzer Laufzeit.
6. Optional die Plausibilität der heruntergeladenen Dokumente prüfen: Content-Type, Größe, ZIP-Struktur.

---

### SEC-03 — Absturz durch Prototyp-Namen als Datenwert; veraltetes Ergebnis bleibt stehen (mittel)

| | |
|---|---|
| **CWE** | CWE-1321-nah (Lookup über Objekt-Prototyp), CWE-754 (fehlende Behandlung von Ausnahmefällen), CWE-451 (irreführende Darstellung) |
| **Dateien** | `_engine/ahb-validator.js:1105` (`DTM_FORMATE[fmt].test(v)`), `ablehnung-abgleich.html:1265-1268` (`CODE_STICHWORT[d.code]` → `stichwort.test`), `ablehnung-abgleich.html:642` (`aktuell.rff[q] = aktuell.rff[q] \|\| []` → `.push`); fehlendes `try/catch` in `validator.html:283` (`starte`) und `ablehnung-abgleich.html:248` (`pruefeAlles`) |

**Beschreibung.** Lookups in einfachen Objekt-Literalen mit Schlüsseln aus der Nachricht liefern bei `toString`, `constructor`, `__proto__` oder `hasOwnProperty` geerbte Funktionen oder Objekte statt `undefined`. Der Folgeaufruf `.test()` bzw. `.push()` wirft eine Ausnahme. Diese wird nirgends abgefangen. Die Auswertung bricht mitten im Aufbau ab, eine Meldung an den Anwender gibt es nicht. Die zuletzt angezeigten Ergebnisse bleiben stehen.

Im Ablehnungs-Abgleich ist der Zustand danach **dauerhaft** kaputt: Die zerstörte `contrlErgebnis` führt schon in `pruefeLinks()` zum Absturz. Danach wird auch eine korrekte CONTRL nicht mehr ausgewertet, bis die Seite neu geladen wird.

Eine echte Prototype Pollution von `Object.prototype` wurde **nicht** festgestellt (geprüft nach jedem Lauf). Prototyp-Namen als Code führen außerdem nicht zu falsch-negativen Ergebnissen: Sie erzeugen mehr Fehler als ein ungültiger Code, getestet mit `/tmp/secaudit/val_codes.js`.

**Angriffsszenario.** Ein Marktpartner liefert eine Nachricht mit `DTM+137:202612070816?+00:toString'`. Der Anwender hat vorher eine fehlerfreie Nachricht geprüft. Nach dem Einfügen der präparierten Nachricht zeigt der Validator weiter **„fehlerfrei“** an. Der Text im Eingabefeld ist aber bereits die neue Nachricht. Im Ablehnungs-Abgleich zeigt der Kasten „3. Abgleich“ nach einer CONTRL mit `UCD+toString+…` weiter das Ergebnis einer **anderen** CONTRL, z. B. „bestätigt“. Genau diese Fehlerklasse hatte das Audit vom 13.08.2026 (B2) als „gefährlichere Hälfte“ eingestuft.

**Reproduktion (verifiziert).**
- `node /tmp/secaudit/fuzz_proto_val.js validator`: 492 von 17 673 Läufen werfen `TypeError: DTM_FORMATE[fmt].test is not a function`. Alle Fälle betreffen den DTM-Formatcode (DE2379). Für `ablehnung` (links) gilt dasselbe, `umbau` hat 0 Treffer.
- `node /tmp/secaudit/val_stale2.js`:

```
frisch, präpariert : {"err":"TypeError: DTM_FORMATE[fmt].test is not a function","ampel":"","seg":0}
danach fehlerfrei  : {"err":null,"ampel":"fehlerfrei","seg":515}
danach präpariert  : {"err":"TypeError: …","ampel":"fehlerfrei","seg":515}   <- veraltete Anzeige
```

- `node /tmp/secaudit/fuzz_proto_abl.js`: Abstürze bei UCD-Code (`stichwort.test is not a function`) und APERAK-RFF-Qualifier (`aktuell.rff[q].push is not a function`).
- `node /tmp/secaudit/proto_folge2.js`: Nach `UCD+toString` liefert auch die gültige `CONTRL_OK` weiter die Ausnahme. Die rechte Anzeige bleibt auf „Fehlerhafte Nachrichten 1“.

**Empfehlung.**
1. Lookup-Tabellen mit Fremdschlüsseln als `Object.create(null)` oder `Map` anlegen, oder vor dem Zugriff mit `Object.prototype.hasOwnProperty.call(T, k)` prüfen. Betroffen sind `DTM_FORMATE`, `CODE_STICHWORT`, `aktuell.rff` und gleichartige Tabellen, z. B. Code- und Fehlertext-Tabellen in `uci-fehlercodes.js` und `ahb-validator.js`.
2. `starte()`, `pruefeAlles()`, `pruefeLinks()`, `pruefeRechts()` und `EdiImportPruefung.pruefeUndZeige()` in `try/catch` kapseln. **Vor** der Auswertung die Ergebnisbereiche leeren. Im Fehlerfall eine sichtbare Meldung „Auswertung abgebrochen“ zeigen und den Zustand (`contrlErgebnis`, `aperakErgebnis`) zurücksetzen.
3. Einen Regressionstest mit den Werten `__proto__`, `constructor`, `toString` in allen Feldern ergänzen.

---

### SEC-04 — Workflow-Härtung: Pinning und Rechte (niedrig)

| | |
|---|---|
| **CWE** | CWE-829, CWE-250 |
| **Dateien** | `.github/workflows/ci.yml` (kein `permissions:`-Block); `format-wache.yml:44-47` (Schreibrechte auf Workflow-Ebene, also auch für den Job `pruefen`, der nur liest); alle `uses:` auf Tags (`actions/checkout@v6`, `setup-node@v6`, `setup-python@v6`, `upload-artifact@v7`, `download-artifact@v8`, `peter-evans/create-pull-request@v8`) |

**Beschreibung und Szenario.**
- Ein umgehängter oder kompromittierter Tag führt fremden Code mit den Job-Rechten aus. Bei `release.yml` sind das `contents: write`, bei der Formatwache siehe SEC-02.
- `ci.yml` erbt die Standardrechte des Repositorys. Bei älteren Repositorys oder geänderter Einstellung ist das `write-all`. Für PRs aus Forks bleibt das Token unabhängig davon nur lesend, und es wird kein `pull_request_target` genutzt. Positiv.

**Reproduktion (aus Code abgeleitet).**

**Empfehlung.**
- `ci.yml` mit `permissions: contents: read` versehen.
- In `format-wache.yml` die Rechte je Job vergeben: `pruefen` nur `contents: read`, `formatwechsel` nur `issues: write`.
- Actions auf volle Commit-SHA pinnen, mit Versionskommentar, und Dependabot für `github-actions` aktivieren.
- Optional `persist-credentials: false` in allen Checkouts, die nicht pushen.

---

### SEC-05 — `github_status.ps1`: fremde PRs erscheinen als Formatwache-PR; Steuerzeichen ungefiltert (niedrig)

| | |
|---|---|
| **CWE** | CWE-451 (irreführende Darstellung), CWE-150 (Escape-Sequenzen nicht neutralisiert) |
| **Datei** | `werkzeuge/github_status.ps1:162-168` |

**Beschreibung.** Offene PRs gelten als „Formatwache“, wenn `head.ref -like "formatwache/*"` zutrifft. `head.ref` ist aber nur der **Zweigname**. Jeder GitHub-Nutzer kann aus einem Fork einen PR mit dem Zweig `formatwache/fk-12999` und dem Titel `Formatwache: Fehlerkorrektur übernommen (bis fileId 12999)` öffnen. Das Skript zeigt ihn dann unter „Offen (Label formatwache)“ als automatisch erzeugten PR an. Titel und URL werden unverändert per `Write-Host` ausgegeben. ANSI- oder VT-Steuersequenzen in Titeln würden im Terminal interpretiert. Ob GitHub solche Zeichen in PR-Titeln zulässt, wurde nicht geprüft.

**Angriffsszenario.** Social Engineering: Der Maintainer hält einen fremden PR für ein Ergebnis der eigenen Formatwache und führt ihn zusammen. Der PR kann dann z. B. eine Nutzlast nach SEC-01 oder geänderte Werkzeuge enthalten.

**Reproduktion (aus Code abgeleitet).**

**Empfehlung.**
- Zusätzlich `$_.head.repo.full_name -eq $Repo` und `$_.user.login -in @('github-actions[bot]', '<PAT-Inhaber>')` prüfen. Hilfsweise auf `labels.name -contains 'formatwache'` filtern, denn Labels können nur Berechtigte setzen.
- Ausgaben aus der API vor `Write-Host` von Steuerzeichen befreien (`-replace '[\x00-\x1F\x7F]', ''`).

Positiv:
- Das optionale `GITHUB_TOKEN` wird nur als Header über HTTPS gesendet und nie ausgegeben (nur `[bool]`).
- Die Ausführungsrichtlinie wird nur für den einzelnen Aufruf umgangen.
- Das Skript liest nur.

---

### SEC-06 — `#antwort=` auf den CONTRL/APERAK-Seiten setzt beliebige Felder (niedrig)

| | |
|---|---|
| **CWE** | CWE-20, CWE-451 (Inhaltsfälschung über Link) |
| **Dateien** | `Servicenachrichten/CONTRL/index.html:312-322`, `Servicenachrichten/APERAK/index.html:279-289` |

**Beschreibung.** Die Vorbelegung setzt `document.getElementById(id).value = wert` für **jede** ID aus dem JSON im Fragment. Eine Positivliste fehlt. Damit lässt sich auch das Ausgabefeld `ediOut` mit beliebigem Text füllen. Es gibt keine Skriptausführung (nur `.value`), und `JSON.parse` ohne Merge erzeugt keine Prototype Pollution. Die Engine-Seiten (`ahb-form-engine.js:524-530, 574-580`) sind enger gefasst: nur `absender`, `empfaenger`, `offen[]` und Felder über die Meta.

**Angriffsszenario.** Ein Link zeigt eine angeblich vom Werkzeug erzeugte CONTRL/APERAK mit untergeschobenem Inhalt. Der Anwender speichert oder versendet sie.

**Reproduktion (verifiziert).** `node /tmp/secaudit/antwort_link.js`. Der Link `…/CONTRL/index.html?stand=202610#antwort={"felder":{"ediOut":"UNA…GEFAELSCHT…"}}` ergibt:

```
{ ediOut: "UNA:+.? 'UNB+UNOC:3+GEFAELSCHT:500+X:500+260101:0000+1'UNH+1", sichtbar: 'block' }
```

**Empfehlung.** Eine Positivliste der Felder führen, die die Vorbelegung setzen darf, entsprechend `baueServiceAntworten` in `validator.html`: `absender`, `empfaenger`, `refDar`, `origAbs`, `origEmp`, `docnum`, `refAce`, `refAgo`, `refDatum`, `refTn`, `refTn5`. Ausgabe- und Steuerfelder gehören nicht dazu. Werte auf Länge und Zeichensatz begrenzen.

---

### SEC-07 — DOM-Verstärkung in `umbau.html`: Tab-Absturz bei 3 MB (niedrig)

| | |
|---|---|
| **CWE** | CWE-400 (unkontrollierter Ressourcenverbrauch) |
| **Datei** | `umbau.html:273-330` (`zeigeEditor`: ein Element mit Span je Trenner und je Komponente) |

**Beschreibung.** Der Umbau-Editor erzeugt je Element und Komponente eigene DOM-Knoten. 1 MB `+`-Zeichen ergeben 2 Mio. Knoten und 96 MB HTML in 3,8 s. 3 MB bringen den Tab zum Absturz. Validator und Ablehnungs-Abgleich verstärken nicht: Bei 0,2 MB `+` entstehen rund 0,25 MB DOM.

**Angriffsszenario.** Eine präparierte Datei legt das Werkzeug lahm. Die Auswirkung ist gering: kein Datenverlust, ein Neuladen genügt.

**Reproduktion (verifiziert).** `node /tmp/secaudit/dos3.js`:

```
1000000 {"ms":3808,"dom":95803745,"knoten":2000217}
TAB ABGESTÜRZT
3000000 {"err":"page.evaluate: Target crashed "}
```

Weitere Messwerte stehen unter „Positive Feststellungen“.

**Empfehlung.** Eingaben über z. B. 1 MB oder 20 000 Segmente bzw. Elemente mit Hinweis ablehnen. Alternativ den Editor nur für den sichtbaren Bereich oder bis zu einer Höchstzahl Elemente je Segment rendern.

---

### SEC-08 — Keine Content-Security-Policy; Inline-Skripte und Inline-Handler (niedrig)

| | |
|---|---|
| **CWE** | CWE-1021 / CWE-693 (fehlender Schutzmechanismus) |
| **Dateien** | alle HTML-Seiten (kein `<meta http-equiv="Content-Security-Policy">`), Inline-`onclick`-Handler z. B. in `validator.html:452-456`, Inline-`<script>` in allen Seiten |

**Beschreibung.** GitHub Pages erlaubt keine eigenen Header. Eine CSP per Meta-Tag fehlt. Da die Seiten Inline-Skripte und `onclick`-Attribute nutzen, wäre eine sofort wirksame CSP nur mit `'unsafe-inline'` möglich. Die schützt nicht vor SEC-01, begrenzt aber Folgeschäden: Abfluss nach außen, Nachladen fremder Skripte, `<base>`-Manipulation. Clickjacking ist mangels zustandsändernder Aktionen ohne praktische Bedeutung, und `frame-ancestors` wirkt ohnehin nicht per Meta.

**Empfehlung.**
- **Kurzfristig** in alle Seiten einfügen:
  `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://bdew-mako.de; object-src 'none'; base-uri 'none'; form-action 'none'">`
  Der Eintrag `connect-src` ist nur für `index.html` nötig.
- **Mittelfristig** Inline-Handler durch `addEventListener` ersetzen, Inline-Skripte auslagern und `'unsafe-inline'` bei `script-src` entfernen. Erst dann würde SEC-01 auch technisch blockiert.

---

### SEC-09 — `${{ … }}`-Ausdrücke in `run:` (Info)

| | |
|---|---|
| **CWE** | CWE-78 / CWE-94 (Ausdrucks-Injection in Shell) |
| **Datei** | `format-wache.yml:220` (Commit-Nachricht, Action-Eingabe, unkritisch), `:233` (`steps.pr.outputs.pull-request-number`), `:242` (`needs.pruefen.outputs.kennung` direkt im Shell-Skript), `:163` (`inputs.nulllauf`, Typ boolean) |

**Beschreibung.** `kennung` entsteht in `mako_wache.py:404` als `str(max(ids))` über `fileId`-Werte aus der BDEW-API. Mit nicht-numerischen fileIds bricht `einordnen()` schon beim Vergleich mit `TypeError` ab. Eine Injection ist daher derzeit nicht möglich, aber nur zufällig ausgeschlossen. Der Job `formatwechsel` macht es bereits richtig und reicht den Wert über `env:` weiter.

**Empfehlung.** Auch in `:242` und `:233` über `env:` übergeben. In `mako_wache.py` `fileId` ausdrücklich mit `int()` prüfen und nicht-ganzzahlige Einträge verwerfen.

---

### SEC-10 — Netzprüfung in `index.html`: Anfrage an Dritte, Escaping-Helfer unvollständig (Info)

| | |
|---|---|
| **Datei** | `index.html:609-688` |

**Beschreibung.**
- Ein Klick auf „Auf neue BDEW-Dokumente prüfen“ fragt `https://bdew-mako.de/api/documents` ab. Das geschieht nur auf Nutzeraktion. IP-Adresse und Referer gehen dabei an den BDEW. Es ist die einzige Anfrage an einen Fremdhost im ganzen Frontend.
- Der lokale `esc()` maskiert nur `&` und `<` und wird nur im Textkontext verwendet. Das ist korrekt, aber fragil.
- `(d.fileId||'')` und `maxId` werden unmaskiert ausgegeben. Sie gelangen nur in die Ausgabe, wenn sie numerisch vergleichbar sind (`fid > recorded`). Eine HTML-Nutzlast ist damit nicht möglich, auch das aber nur zufällig.

**Empfehlung.** Einen kurzen Datenschutzhinweis am Knopf anbringen. `esc()` vervollständigen (`>` und `"`) und auch auf `fileId` anwenden. `fileId` mit `Number.isInteger` prüfen.

---

### SEC-11 — XML-Parser der Pipeline: Schutz hängt von Bibliotheksvorgaben ab (Info)

| | |
|---|---|
| **Dateien** | alle DOCX-Leser über python-docx/ebdamame; XLSX über `openpyxl.load_workbook` (`werkzeuge/lies_aenderungshistorie.py:130`, `baue_prozessketten.py:137`, `saeubere_beschreibungen.py:43`, `scripts/baue_antwort_mappings.py:144`, `scripts/baue_gpke_uebersicht.py:92`); PDF über `pdftotext` (`scripts/codelisten_extractor.py:44`) |

**Beschreibung und Reproduktion.**

*Teilweise verifiziert:* Mit `/tmp/secaudit/baue_docx.py` und `lies_docx.py` wurden selbst gebaute DOCX mit python-docx 1.2.0 und lxml 6.1.3 gelesen:

```
xxe.docx  -> Länge 0 (externe Entität NICHT aufgelöst)
lol.docx  -> XMLSyntaxError "Maximum entity amplification factor exceeded"
slip.docx -> keine Wirkung (es wird nichts entpackt)
```

*Nicht abschließend:* Der openpyxl-Test war nicht aussagekräftig, weil die Testdatei schon am Aufbau scheiterte. openpyxl empfiehlt `defusedxml`, das im Workflow nicht installiert wird. Pythons expat löst externe Entitäten seit 3.7.1 standardmäßig nicht auf und begrenzt Billion Laughs ab expat 2.4.

`pdftotext` (poppler) verarbeitet Fremd-PDF im Runner mit Schreib-Token (vgl. SEC-02).

**Empfehlung.** `defusedxml` in die gepinnten Abhängigkeiten aufnehmen. Die Parser-Schritte im Runner ohne Schreib-Token ausführen (SEC-02). Dateigrößen begrenzen.

---

### SEC-12 — Kleinere Punkte (Info)

1. **`target="_blank"` ohne `rel="noopener"`** in `validator.html:810` und `:843`. Ziel sind Seiten desselben Ursprungs, und moderne Browser setzen `noopener` implizit. `rel="noopener"` trotzdem ergänzen, der Einheitlichkeit halber.
2. **`.gitignore`** schließt `*.pdf` und `*.docx` aus, aber nicht `*.xlsx`, `*.xml`, `*.edi` oder `*.zip`. Die Formatwache verarbeitet XLSX. `scripts/pruefe_paket.js` fängt `*.xlsx` in Smoke und Release ab, das ist positiv. Echte Partnernachrichten sind nur über die Ordnernamen `referenznachrichten/` und `referenz/` ausgeschlossen. Empfehlung: `*.xlsx`, `*.xml`, `*.edi`, `*.zip` und `*.json` außerhalb bekannter Pfade ergänzen.
3. **Externes Auslöser-Token bei cron-job.org** (laut Kommentar in `format-wache.yml:24-28` und `github_status.ps1:27`, läuft am 04.01.2027 ab). Ein Token bei einem Drittanbieter kann bei einem Leck `workflow_dispatch` auslösen. Mit `nulllauf` entsteht dabei nur ein leerer Lauf, aber Rechenzeit und Issues lassen sich missbrauchen. Empfehlung: fine-grained PAT nur mit `Actions: write` auf dieses Repository, kurze Laufzeit, Erneuerung im Kalender. Das ist bereits vorgesehen.
4. **Commit-Metadaten.** 6 Commits tragen eine private E-Mail-Adresse als Autor. Das ist kein Sicherheitsproblem, aber für ein öffentliches Repository ist die `…@users.noreply.github.com`-Adresse zu erwägen.
5. **Lizenz- und Datenlage.** Im Repository liegen **maschinell abgeleitete** BDEW-Inhalte: Bedingungstexte, Codebezeichnungen, sieben EDI@Energy-Codelisten in `_engine/daten/codelisten.js`, EBD-Fragen. Die README weist zutreffend darauf hin, dass diese nicht unter der MIT-Lizenz stehen. **Nicht** gefunden wurden:
   - Originaldokumente (PDF/DOCX/XLSX), auch nicht in der Historie
   - conuti-Testdateien. „conuti“ erscheint nur als Erwähnung in CHANGELOG und Kommentaren.
   - die BDEW/DVGW-Codenummern-Verzeichnisse. Laut `docs/OFFENE_ASPEKTE.md` Abschnitt G sind sie ausdrücklich nicht für das Repository vorgesehen.
   - echte personenbezogene Daten. Die Beispieldaten sind fiktiv („Max Muster“, „Meier“, MP-IDs 99000000000xx).

   Die juristische Bewertung der abgeleiteten Inhalte ist nicht Gegenstand dieses Audits.

---

## 4. Positive Feststellungen

**Frontend und fremde Dateien**
- **Konsequentes Escaping aller Nachrichteninhalte.** Geprüft in validator, ablehnung (links und rechts), umbau und der Importprüfung. Es gab 0 Treffer bei 5 891 Mutationen je Seite, 1 156 CONTRL/APERAK-Mutationen und 1 947 Import-Mutationen, jeweils mit einer Nutzlast, die Attribut- und Tag-Ausbrüche testet, auch über `?'`. Die Positivkontrolle schlug zu 100 % an. Der Befund S1 aus dem Audit vom 13.08.2026 ist nachhaltig behoben, und `scripts/test_html_escaping.js` sichert ihn ab.
- **Generator-Masken mit Nutzlast in allen Eingabefeldern** (alle 14 Formate × 2 Stände): keine Skriptausführung.
- **Keine Ausführung dynamischen Codes zur Laufzeit.** `eval` und `new Function` kommen nur in Testskripten unter `scripts/` vor. Es gibt kein `setTimeout` mit String, keine `postMessage`-Empfänger, kein CDN und kein fremdes Skript.
- **`?stand=`** wird per Regex auf 6 Ziffern **und** Positivliste geprüft, bevor es in `document.write` (`stand.js:36-37, 64`) landet. **`localStorage`** speichert nur das Theme, und der Wert wird nur als Attribut gesetzt.
- **Dateinamen beim Speichern** werden auf `[A-Za-z0-9.-]` bereinigt (`nachricht-speichern.js`). Hochgeladene Dateinamen gelangen nie ins DOM.
- **CSV-Export** enthält einen Schutz gegen Formel-Injection (`= + - @ \t \r` mit `'`-Präfix) und korrektes RFC-4180-Quoting (`pruefbericht.js:41-47`).
- **Parser linear, kein ReDoS.** Es gibt keine verschachtelten Quantoren auf Fremdeingaben. UNA-Zeichen werden in `nachricht-speichern.js` vor dem RegExp-Bau maskiert. Messungen im Validator:

  | Eingabe | Laufzeit |
  |---|---|
  | 50 000 Segmente | 0,6 s |
  | 2 MB in einem Element | 0,8 s |
  | 2 000 Nachrichten | 0,9 s |
  | 3 MB Müll | 0,5 s |
  | 1 MB Zeilenumbrüche | 0,1–0,5 s, im ersten Lauf 4,5 s |

  Manipuliertes UNA (gleiche Zeichen, Regex-Metazeichen) führt nicht zum Absturz.
- **Keine Prototype Pollution** von `Object.prototype`, weder durch `#antwort=`-JSON noch durch Nachrichteninhalte. Es gibt keine tiefen Merges mit Fremddaten.

**Python und Pipeline**
- `subprocess` wird überall mit Argumentlisten aufgerufen. Es gibt kein `shell=True`, kein `os.system`, kein `pickle` und kein `yaml.load`.
- Pfade in `node -e`-Aufrufen werden per `json.dumps` eingebettet.
- Erzeugte JS-Datendateien entstehen per `json.dumps`, eine JS-Injection in die Datendateien ist nicht möglich.
- python-docx/lxml blockieren XXE und Billion Laughs (verifiziert). Es wird nichts entpackt, Zip-Slip ist daher ausgeschlossen.
- Downloads laufen nur über HTTPS mit Zertifikatsprüfung (`urllib`-Standard). Der Spiegel wird per **SHA-256-Lock** abgesichert.
- Dateinamen aus API-Titeln werden bereinigt: `ersatzname` nur `[A-Za-z]`, Format `[A-Z]{6}`, Version `\d+\.\d+[a-z]?`. Ein Pfad-Traversal über Plattform-Titel ist nicht möglich.
- `GITHUB_OUTPUT` erhält nur bool- und int-Werte, eine Zeilenumbruch-Injection ist ausgeschlossen.

**CI/CD und Supply Chain**
- Es gibt kein `pull_request_target`. PRs aus Forks fahren nur den Smoke-Test ohne Secrets.
- Release nur über Tag-Push, also nur durch Berechtigte. `GITHUB_REF_NAME` wird gequotet.
- `concurrency` ist gesetzt, Auto-Merge steht standardmäßig auf „aus“, und `formatwechsel` übergibt die Kennung über `env:`.
- `npm audit`: **0 Schwachstellen.** Playwright ist exakt gepinnt (1.56.1), und `pruefe_paket.js` prüft das. npm wird nur für Tests gebraucht, nichts davon wird ausgeliefert.

**Geheimnisse und Datenschutz**
- Kein Token, Schlüssel oder Passwort im Arbeitsstand oder in einem der 48 Commits.
- Keine gelöschten Dateien in der Historie und keine Originaldokumente.
- `ausgabe/` ist nicht versioniert. `pruefe_paket.js` verhindert PDF/DOCX/XLSX im Repository.

---

## 5. Priorisierte Maßnahmenliste

| Prio | Maßnahme | Befund | Aufwand |
|---|---|---|---|
| 1 | `esc()` in `ahb-form-engine.js` einführen und auf alle Meta- und Datentexte anwenden; `validator.html:600/650/810-811` nachziehen; Regressionstest mit „vergifteter“ Meta | SEC-01 | mittel |
| 2 | `FORMATWACHE_AUTOMERGE` nicht auf `immer`; Branch-Schutz mit Review auf `main`; Pipeline-Prüfung auf HTML-Muster in erzeugten Texten | SEC-01/02 | gering |
| 3 | Lookups mit Fremdschlüsseln über `Map`/`Object.create(null)`/`hasOwnProperty`; Auswertungen in `try/catch`, Ergebnisbereiche vorher leeren, Fehler sichtbar melden | SEC-03 | gering |
| 4 | Formatwache aufteilen: Parsen ohne Schreib-Token (`contents: read`, `persist-credentials: false`), PR-Erstellung in eigenem Job; `requirements.txt` mit Hashes (inkl. `defusedxml`) | SEC-02, SEC-11 | mittel |
| 5 | Actions auf SHA pinnen und Dependabot (github-actions, pip) aktivieren; `permissions:` je Job, `ci.yml` nur lesend | SEC-04 | gering |
| 6 | `github_status.ps1`: PR-Filter auf eigenes Repository/Bot-Autor/Label; Steuerzeichen filtern | SEC-05 | gering |
| 7 | Positivliste für `#antwort=` auf CONTRL/APERAK | SEC-06 | gering |
| 8 | CSP-Meta-Tag (zunächst mit `'unsafe-inline'`); mittelfristig Inline-Handler entfernen | SEC-08 | gering / mittel |
| 9 | Größenlimit bzw. begrenztes Rendering in `umbau.html` | SEC-07 | gering |
| 10 | `${{ }}` in `run:` über `env:`; `fileId` als `int` prüfen; `index.html`-`esc()` vervollständigen; `rel="noopener"`; `.gitignore` ergänzen | SEC-09/10/12 | gering |

---

## Anhang: Hilfsskripte und Reproduktion

Alle Skripte liegen unter `/tmp/secaudit/`. Das Testobjekt ist `/tmp/secaudit/EdifactGenerator` (= `git archive 248e039`), `repo` ist ein Symlink darauf. Für die meisten Skripte reicht ein Aufruf mit `node <skript>` bzw. `python3 -I <skript>`. Wo Argumente nötig sind, stehen sie in der Tabelle.

| Skript | Zweck |
|---|---|
| `korpus.js` | erzeugt `korpus.json` (98 Nachrichten aus allen Generatorseiten und UTILMD-Golden); mit Argument `xss` Generatorfelder mit Nutzlast |
| `fuzz_validator.js <validator\|ablehnung\|ablehnungR\|umbau>` | feldweises XSS-Fuzzing |
| `fuzz_kontrolle.js` | Positivkontrolle (`esc` abgeschaltet) |
| `fuzz_ablehnung.js` | CONTRL/APERAK-Paare aus `scripts/test_ablehnung_abgleich.js` feldweise |
| `fuzz_import.js`, `check_import.js` | Importprüfung der UTILMD-Maske |
| `fuzz_proto_val.js`, `fuzz_proto_abl.js`, `proto_einzel.js`, `proto_folge*.js`, `val_stale*.js`, `val_codes.js` | SEC-03 |
| `dos.js <validator\|umbau\|ablehnung>`, `dos2.js`, `dos3.js` | Laufzeit- und Speichermessungen, SEC-07 |
| `vergifte.py <Kopie>`, `daten_test.js`, `sink_test.py`, `sink_test.js` | SEC-01 |
| `antwort_link.js` | SEC-06 |
| `baue_docx.py`, `lies_docx.py`, `xml/` | XXE, Billion Laughs, Zip-Slip |
| `npm/` | `npm audit` |
