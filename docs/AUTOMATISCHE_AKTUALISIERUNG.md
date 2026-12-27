# Automatische Aktualisierung bei neuen BDEW-Fassungen (Formatwache)

Stand: 26.12.2026

Ziel: Jede neue Fassung auf der BDEW-MaKo-Plattform wird **ohne Zutun** erkannt.
Das gilt für eine Fehlerkorrektur derselben Version (z. B. UTILMD AHB Strom 2.2,
Stand 19.11.2026) genauso wie für eine neue Version. Eine Fehlerkorrektur wird bis
zum fertigen Pull Request automatisch eingearbeitet, auf Wunsch auch bis zum
Zusammenführen.

## Ablauf

```
täglich 04:23 UTC                         .github/workflows/format-wache.yml
  │
  ├─ pruefen        mako_wache.py pruefen   /api/documents  ⟷  werkzeuge/quellen.lock.json
  │                   ├─ Fehlerkorrektur  (gleiche Familie, z. B. AHB_UTILMD_S2.2)  → aktualisieren
  │                   ├─ neue Version     (gleiche Linie, andere Version)            → Issue
  │                   └─ Konsultation / XML / fremde Dokumente                       → nur Bericht
  │
  └─ aktualisieren  mako_wache.py spiegel        Spiegel exakt nach Lock im Runner (SHA-256)
                    mako_wache.py uebernehmen    neue PDF laden, ins Lock,
                                                 dokumentenstand.js (hoechsteMakoFileId)
                    lies_bdew_pdf.py             alle PDF mit BDEW_Reader lesen → ahbdaten/
                    mako_wache.py aenderungen    Änd-IDs der übernommenen Fassungen in den Bericht
                    pipeline.py --ohne-regression
                    npm run golden:update + mako_wache.py golden-bericht
                    Smoke-Regression (muss grün sein)
                    Pull Request: Änd-IDs, Golden-Abweichungen je Prüf-ID, Checkliste
```

**Erkennung.** Die API-Felder `isErrorCorrection`, `version` usw. sind auf der
Plattform nicht gepflegt. Das Skript liest deshalb alles aus dem **Titel**, mit
derselben Logik wie `edi_energy_scraper`, der den vorhandenen Spiegel erzeugt hat.
Das ergibt dieselben Dateinamen; der Selbsttest prüft das an vier realen
Spiegel-Dateien. Eine Fassung, die zwischenzeitlich schon wieder abgelöst wurde
(z. B. Stand 06.08. → 19.11.), wird übersprungen.

**PDF zuerst (seit 24.12.2026).** Maßgeblich ist das PDF. Das Lock führt je Formatstand alle
gültigen PDF: AHB, MIG, EBD, Anwendungsübersicht, Codelisten und Allgemeine Festlegungen.
`lies_bdew_pdf.py` liest sie mit dem [BDEW_Reader](https://github.com/sh-prog-edi/BDEW_Reader)
(fester Commit im Workflow) und erzeugt daraus alle Zwischendaten. Damit folgen auch die zulässigen
Codes, die Prozessschritte und der Versionsvergleich jeder Fehlerkorrektur. Befunde der Leser stehen im
Pull Request. Seit 26.12.2026 lädt und liest die Formatwache nur noch PDF: Auch die Änd-IDs, die
Bezeichnungen, die Prozessketten und die Antwortnachrichten kommen daraus. DOCX und XLSX, die der BDEW
zusätzlich veröffentlicht, zählt sie als „nicht ausgewertet“.

**Ein PDF ist nicht lesbar.** Der Lauf bricht ab, bevor sich Daten ändern: kein Pull Request, alle Daten
bleiben auf dem bisherigen Stand, auch für die übrigen neuen Fassungen. Der Job „fehler“ legt das Issue
„Formatwache: PDF nicht lesbar“ mit dem Dateinamen an (einmal, solange es offen ist); den Grund nennt die
Zusammenfassung des Laufs. Danach den BDEW_Reader nachbessern, `ref` im Workflow anheben, Nulllauf. Der
nächste Lauf übernimmt die Fassung dann.

Als nicht lesbar gilt auch ein PDF, in dem der Leser nichts findet (leere Seiten, unbekannter Aufbau) oder das je
Dokument länger als 20 Minuten braucht. Fehlen einem Format alle oder mehr als ein Zehntel der bisherigen Prüf-IDs
(mindestens drei), bricht der Lauf ebenso ab und nennt das AHB. Einzelne fehlende Prüf-IDs stehen im Pull Request.

**Zurückgezogene Dateien.** Veröffentlicht der BDEW dieselbe Fassung unter neuer fileId (so beim APERAK AHB 1.1
im Dezember 2026), gilt das als Fehlerkorrektur, nicht als neue Version. Der Spiegel meldet die alte Datei
dann als ersetzt.

**Warum ein Lock.** Die Pipeline wählt aus dem, was im Spiegel liegt. Ein
Spiegel mit anderer Dateimenge ergäbe eine andere Extraktion, und der Pull Request
enthielte Änderungen, die nichts mit der Fehlerkorrektur zu tun haben.
`quellen.lock.json` hält den Spiegel deshalb fest: Ordner, Name, fileId und
SHA-256. Die Dokumente selbst kommen nie ins Repository.

## Einmalige Einrichtung

1. **Lock erzeugen** (lokal im Arbeitsordner, einmalig):
   ```bash
   python3 edigen/EdifactGenerator/werkzeuge/mako_wache.py lock-aus-spiegel
   ```
   Das Skript erfasst `eem/edi_energy_de/FV*/` und `wdb/Wissensdatenbank/Wissensdatenbank/**`,
   PDF mit fileId im Namen. Dateien ohne fileId werden aufgelistet und
   bleiben draußen (die CI könnte sie nicht laden).
   Danach `mako_wache.py lock-pdf`: nimmt je Formatstand die gültigen PDF aller Dokumente auf, die das
   Lock in irgendeiner Version kennt (auch nach dem Eintrag eines neuen Formatstands).
   **Vorher** die Korrekturfassungen vom 19.11.2026 in den Spiegel legen, sonst
   erkennt die Wache sie beim ersten Lauf als neu. Das ist auch eine Möglichkeit:
   Dann übernimmt der erste Lauf sie automatisch.
2. `werkzeuge/quellen.lock.json` committen.
3. GitHub → Settings → Actions → General: **„Allow GitHub Actions to create and approve
   pull requests"** einschalten.
4. Optional: Secret `FORMATWACHE_TOKEN` (PAT), damit `ci.yml` auch am Pull Request läuft.
   Automatisch zusammengeführt wird nicht (Sicherheitsaudit 3, ASEC-03): Jeder Vorschlag
   wartet als Pull Request auf ein Review.
5. **Nulllauf** (Actions → Formatwache → Run workflow → „nulllauf"): Er baut den
   Spiegel aus dem Lock nach und fährt die Pipeline **ohne** neue Fassung. Danach
   darf **kein** Pull Request entstehen. Entsteht doch einer, ist der Repo-Stand
   nicht vollständig aus den Dokumenten reproduzierbar (z. B. Änderungen von Hand,
   die `baue_form_meta.py` überschreibt). Dann jede
   automatische Übernahme vermeiden, bis der Nulllauf leer ist.

## Was automatisch läuft — und was noch nicht

| Bereich | automatisch? | Anmerkung |
|---|---|---|
| Erkennen neuer Fassungen | ja | täglich; Formatwechsel → Issue |
| **PDF aller Dokumente → Zwischendaten** | **ja** (seit 24.12.2026) | `lies_bdew_pdf.py` mit dem BDEW_Reader; neuer Stand des Lesers über `ref` im Workflow, danach Nulllauf |
| Zulässige Codes, Prozessschritte, Versionsvergleich (`erlaubte-codes.js`, `ebd-schritte.js`, `vergleich/`) | **ja** (seit 24.12.2026) | aus den PDF-Zwischendaten; vorher blieben sie bei einer Fehlerkorrektur auf dem alten Stand |
| AHB (Formular-Meta, Regeln, Zeitscheiben, Bedingungstexte, Prozess-Meta, Folgenachrichten) | ja | `pipeline.py` |
| Anwendungsübersicht (Bezeichnungen, Prozessschritte, Folge- und Antwortnachrichten) | ja | seit 26.12.2026 aus dem PDF: `saeubere_beschreibungen.py`, `baue_prozessketten.py`, `baue_antwort_mappings.py` |
| Änd-IDs je Dokument | ja (als Bericht) | seit 26.12.2026 aus dem PDF, für alle Dokumente: `mako_wache.py aenderungen`; Auswahl von Hand mit `lies_aenderungshistorie.py --stand` |
| Golden-Abweichungen je Prüf-ID | ja (als Bericht) | Prüfliste: jede Abweichung ↔ eine Änd-ID |
| **EBD** (`ebd-antwortcodes.js`, `ebd-pfade.js`) | **ja** | `baue_ebd_daten.py` in der Pipeline, aus den Zwischendaten (PDF, seit 25.12.2026; vorher eine eigene Kette aus dem DOCX). |
| **Codelisten** (`codelisten.js`: Artikelnummern/Artikel-IDs, Konfigurationen, OBIS …) | **ja** (seit 06.12.2026) | Die Formatwache beobachtet die Codelisten-PDF in `wdb/…/regelwerk/codelisten/` (Lock-Einträge `.pdf`); eine Korrektur wird mit demselben Namensschema `CL_<Name>_<Version>_<fileId>.pdf` daneben gelegt. Pipeline-Schritt `codelisten`: `scripts/codelisten_extractor.py` nimmt je Liste die höchste fileId und erzeugt die Textfassung mit `pdftotext -layout` (Paket **poppler-utils** im Workflow). Eine **neue Version** (z. B. Konfigurationen 1.5) ist ein Formatwechsel-Befund: Präfix im Extractor nachziehen |
| **Allgemeine Festlegungen** (PDF) | **nur Meldung** | Werden beobachtet und übernommen (`regelwerk/af/`); `_engine/daten/af-regeln.js` ist von Hand abgeleitet — der Pull Request enthält dazu den Hinweis „Von Hand prüfen“ |
| Servicenachrichten und Antwortdaten (`aperak-ahb.js`, `contrl-ahb.js`, `uci-fehlercodes.js`, `antwort-mappings-generiert.js`, `validator-registry.js`) | **ja** (seit 06.12.2026) | Pipeline-Schritte `aperak_ahb`, `contrl_ahb`, `contrl_fehlercodes`, `service_bedingungen`, `antwort_mappings`; seit 25.12.2026 aus den Zwischendaten (PDF). `aperak-ahb.js` je Formatstand (FV2604 APERAK 1.0, FV2610 APERAK 1.1) |
| MIG-Leser (`mig-formate.js`, `nad-aufbau.js`, `sts-struktur.js`) | ja | aus den Zwischendaten (`mig.json`); fehlt ein Format dort, bleibt der bisherige Eintrag |
| **Formularstruktur** (`_form-meta.js` aus den AHB) | **ja** | `baue_form_meta.py` liest die Prüf-IDs je Ordner aus der vorhandenen `_form-meta.js` und baut alle 36 Dateien aus `ahbdaten/` neu (Stand 05.12.2026: 965 Prüf-IDs). Prüf-IDs ohne AHB-Daten behalten ihren Eintrag; neue Prüf-IDs der AHB werden nur gemeldet, nicht aufgenommen |
| Auswahl der Fassung (`spiegel.aktuelle_dokumente`) | **ja** | höchste Version, dann Fehlerkorrektur bzw. außerordentliche Fassung vor der Ausgangsfassung, dann höchste fileId |
| Bedingungstexte (Wortlaut geänderter Bedingungen) | **ja** | `ergaenze_bedingungstexte.py` Schritt 3: weicht der AHB-Wortlaut wesentlich ab, steht der neue Text im Block „Aktualisierung aus der AHB-Extraktion“ am Ende der `_bedingungen.js` (bei jedem Lauf neu geschrieben). Der Block steht in jeder Datei, seine Texte als reine Daten — sonst lehnt der Strukturwächter den Vorschlag ab (behoben 24.12.2026). Bisher kamen nur fehlende Bedingungen hinzu |
| Bedingungen mit Prüflogik-Overlay | **nein**, bewusst | Logik-Übersetzung bleibt Review-Sache |
| `dokumentenstand.js aenderungen[]`, `QUELLEN_MANIFEST.json` | teilweise | `hoechsteMakoFileId`/`aktualisiert` automatisch, Rest per Checkliste |
| Formatwechsel (neuer Formatstand-Ordner) | **nein** | Issue mit Befund; Formatstand-Liste steht fest in den Werkzeugen (`FV2604`, `FV2610`) |

## Erprobt am 04.12.2026

* `--selbsttest` bestanden (Namensschema gegen den vorhandenen Spiegel, Einordnung,
  Formatstand-Grenzen).
* `pruefen` gegen die echte Plattform (1610 Dokumente), mit einem Lock aus
  `QUELLEN_MANIFEST.json`: Die Fehlerkorrekturen vom 19.11.2026 werden erkannt,
  dieselben Dokumente wie in `DOKUMENTENABGLEICH_20261201.md`. Die vorzeitig beendeten
  Fassungen 11908, 12242 und 12277 werden gemeldet.
* `uebernehmen` mit Teil-Lock: EBD 4.3 (12370) landet in `FV2610/` unter dem
  Scraper-Namen, die Anwendungsübersicht (12350) neben 12260. Die Änd-IDs werden
  gelesen: 70387, 70411 und 26 redaktionelle, dazu 27777. Das deckt sich mit dem
  manuellen Abgleich.
* `golden-bericht` an einer künstlich veränderten `messages.json` erprobt.
* Smoke-Regression mit den Änderungen grün, **unter `TZ=UTC`**. Unter
  `TZ=Europe/Berlin` ist sie auch ohne diese Änderungen rot (187 Golden-Abweichungen
  in 202604 Strom): Die Snapshots sind zeitzonenabhängig. Der Workflow setzt deshalb
  `TZ: UTC`.
