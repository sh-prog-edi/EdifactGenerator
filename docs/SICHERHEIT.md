# Sicherheit

Stand: 08.12.2026 · Grundlage: unabhängiges Sicherheitsaudit vom 07.12.2026
([Bericht](SICHERHEITSAUDIT_20261207.md), Stand des Codes `248e039`).

Gesamtbewertung des Audits: **niedrig bis mittel**, kein kritischer oder hoher Befund. Der
wichtigste Angriffsweg — eine präparierte EDIFACT-, CONTRL- oder APERAK-Datei eines
Marktpartners — führt in keinem Werkzeug zur Skriptausführung.

## Umsetzung der Befunde

| Kennung | Befund | Stand | Umsetzung / Test |
|---|---|---|---|
| SEC-01 | Texte aus den Datendateien ungeschützt als HTML | behoben | `escHtml` in `ahb-form-engine.js`, `esc` in `validator.html`; Wächter `scripts/pruefe_daten_html.js` (Regression, Formatwache); Test `scripts/test_daten_escaping.js` |
| SEC-02 | Formatwache verarbeitet Fremddokumente mit Schreib-Token | Code behoben, **Workflow: Steffen** | Patch-Wächter `scripts/pruefe_aenderungspfade.js`; Pakete mit Hashes `werkzeuge/requirements-formatwache.txt`; neuer Workflow trennt Aufbereitung (nur Lesen) und PR (Schreiben) — Vorlage siehe unten |
| SEC-03 | `toString`/`__proto__` bricht die Auswertung ab, altes Ergebnis bleibt stehen | behoben | Tabellen ohne Prototyp, `try/catch` mit sichtbarer Meldung; Test `scripts/test_proto_schluessel.js` |
| SEC-04 | Actions nicht gepinnt, Rechte zu weit | **Workflow: Steffen** | SHA-Pins, `permissions` je Job, `persist-credentials: false` — Vorlagen für `ci.yml`, `release.yml`, `format-wache.yml` |
| SEC-05 | `github_status.ps1` hält fremde PRs für Formatwache-PRs | behoben | Herkunft (eigenes Repository + Label) geprüft, fremde PRs rot gewarnt; Steuerzeichen gefiltert |
| SEC-06 | `#antwort=` setzt beliebige Felder | behoben | Positivliste, Länge und Zeichen begrenzt; Test `scripts/test_sicherheit_seiten.js` |
| SEC-07 | Umbau: Tab-Absturz bei 3 MB | behoben | Obergrenze 5 Mio. Zeichen / 300 000 Datenfelder; Test wie oben |
| SEC-08 | keine Content-Security-Policy | behoben (Stufe 1) | CSP per Meta-Tag auf allen 24 Seiten (`'unsafe-inline'` bleibt nötig); Test wie oben |
| SEC-09 | `${{ … }}` in `run:` | **Workflow: Steffen** | in den Vorlagen über `env:` |
| SEC-10 | `index.html`: Escaping unvollständig, Anfrage an Dritte | behoben | vollständiges `esc`, Datenschutzhinweis am Knopf |
| SEC-11 | XML-Schutz hängt von Bibliotheken ab | behoben | `defusedxml` in den gepinnten Paketen; Parsen ohne Schreib-Token (SEC-02) |
| SEC-12 | Kleinigkeiten | teilweise | `.gitignore` um `*.xlsx`, `*.edi` ergänzt; `rel="noopener"` an allen `target="_blank"` |

## Einstellungen auf GitHub (nur durch den Repository-Inhaber)

1. **Branch-Schutz für `main`** (Settings → Branches → Add rule bzw. Rulesets):
   Pull Request vor dem Zusammenführen verlangen, Status-Check „Smoke (Node-Kern)“
   verlangen, Force-Push und Löschen verbieten.
2. **`FORMATWACHE_AUTOMERGE`** (Settings → Secrets and variables → Actions → Variables):
   `aus` (empfohlen) oder `ohne-golden`; `immer` gibt es im neuen Workflow nicht mehr.
3. **Standardrechte des Tokens** (Settings → Actions → General → Workflow permissions):
   „Read repository contents and packages permissions“. Die Workflows fordern Schreibrechte
   selbst an, wo sie sie brauchen. „Allow GitHub Actions to create and approve pull
   requests“ muss für die Formatwache eingeschaltet bleiben.
4. **Fork-PRs** (Settings → Actions → General): „Require approval for all outside collaborators“.

## Mittelfristig

- Inline-Skripte und `onclick`-Handler auslagern, dann `'unsafe-inline'` aus `script-src`
  streichen (CSP Stufe 2).
- Abhängigkeiten der Formatwache halbjährlich neu kompilieren (Kopf der Requirements-Datei).
