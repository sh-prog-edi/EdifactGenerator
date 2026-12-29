// regression_alle.js — Regressionstreiber über alle Ziele.
//
// Ersetzt die manuelle Aufruf-Liste (export EDIGEN_TARGET=… je Ziel) aus der Übergabe.
// Aufrufe:
//   node scripts/regression_alle.js              volle Regression (inkl. Playwright-Tests)
//   node scripts/regression_alle.js --schnell    nur Node-Kern (ohne Browser, < 1 Minute)
//   node scripts/regression_alle.js --golden-update   Golden-Snapshots NEU setzen (nur bei
//                                                     GEWOLLTER Änderung — mit Bedacht!)
//   node scripts/regression_alle.js --typ MSCONS      TEILregression: nur was diesen
//                                                     Nachrichtentyp berührt (auch
//                                                     "--typ UTILMD,QUOTES"; über npm:
//                                                     npm run regression -- --typ MSCONS)
//   node scripts/regression_alle.js --typen           verfügbare Nachrichtentypen auflisten
//
// Zu --typ: Gedacht als schnelle Rückmeldung während der Arbeit an EINER
// AHB-MIG-Konstellation (Protokoll Abschnitt 83). Ausgewählt werden die
// Golden-Ziele des Typs, der typunabhängige KERN und jede Testdatei, die den
// Typnamen nennt. Das ist eine Heuristik: Ein Test, der einen Typ generisch
// mitprüft, ohne ihn zu nennen, fällt heraus. Eine Teilregression ist deshalb
// KEINE Liefergrundlage — dafür bleibt der volle Lauf verbindlich. Die Ausgabe
// sagt das am Ende auch ausdrücklich.
// Exit-Code 0 nur, wenn alle harten Prüfungen bestehen. Die Selbstvalidierung ist
// informativ (dokumentierte Befunde, siehe docs/OFFENE_ASPEKTE.md Punkt D) und wird
// mit ihrer Fehlerzahl gemeldet, bricht die Regression aber nicht.
const { spawnSync } = require('child_process');
const path = require('path');
const wurzel = path.join(__dirname, '..');

const fs = require('fs');
const schnell = process.argv.includes('--schnell');
const goldenUpdate = process.argv.includes('--golden-update');
const typenAuflisten = process.argv.includes('--typen');

// --typ MSCONS | --typ=MSCONS | --typ UTILMD,QUOTES  (mehrfach angebbar)
const typen = [];
for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--typ' && process.argv[i + 1]) typen.push(...process.argv[++i].split(','));
    else if (a.startsWith('--typ=')) typen.push(...a.slice('--typ='.length).split(','));
}
const TYPEN = typen.map(t => t.trim().toUpperCase()).filter(Boolean);

// Vorhandene Nachrichtentypen aus der Ordnerstruktur ableiten (<Thema>/<Typ>/),
// damit die Liste nicht neben neuen Generatorseiten veraltet.
function vorhandeneTypen() {
    const nichtThema = new Set(['_engine', 'scripts', 'werkzeuge', 'docs', 'node_modules']);
    const gefunden = new Set();
    for (const thema of fs.readdirSync(wurzel, { withFileTypes: true })) {
        if (!thema.isDirectory() || nichtThema.has(thema.name)) continue;
        if (!/^[A-Za-zÄÖÜ]/.test(thema.name)) continue;      // 202604/202610 sind Datenordner
        if (thema.name.startsWith('.')) continue;
        for (const typ of fs.readdirSync(path.join(wurzel, thema.name), { withFileTypes: true })) {
            if (typ.isDirectory()) gefunden.add(typ.name.toUpperCase());
        }
    }
    return [...gefunden].sort();
}

if (typenAuflisten) {
    console.log('Nachrichtentypen für --typ:\n  ' + vorhandeneTypen().join('  '));
    process.exit(0);
}

if (TYPEN.length) {
    const bekannt = vorhandeneTypen();
    const unbekannt = TYPEN.filter(t => !bekannt.includes(t));
    if (unbekannt.length) {
        console.error(`Unbekannte(r) Nachrichtentyp: ${unbekannt.join(', ')}\n` +
                      `Verfügbar: ${bekannt.join('  ')}`);
        process.exit(2);
    }
}

// Typunabhängige Prüfungen — laufen bei --typ IMMER mit: Paket- und
// Datenwächter sowie die Engine-Kerntests, die keinen Typ nennen.
const KERN = new Set([
    'scripts/pruefe_paket.js',
    'scripts/pruefe_pid_konsistenz.js',
    'scripts/test_edi_zerlegung.js',
    'scripts/test_bedingung_hart.js',
    'scripts/test_muss_validierung.js',
    'scripts/test_html_escaping.js',
    'scripts/test_grundlagen.js',
]);

// Eine Testdatei gilt als für den Typ zuständig, wenn ihr Quelltext ihn nennt.
function betrifftTyp(skript) {
    if (!TYPEN.length || KERN.has(skript)) return true;
    let quelle = '';
    try { quelle = fs.readFileSync(path.join(wurzel, skript), 'utf8').toUpperCase(); }
    catch { return true; }   // im Zweifel laufen lassen
    return TYPEN.some(t => quelle.includes(t));
}

// Die vier Ziele mit Golden-Snapshot (kuratierte UTILMD-Masken).
const GOLDEN_ZIELE = require('./formatstaende.js').UTILMD_ZIELE;

// Globale Node-Tests ohne Browser.
const NODE_TESTS = [
    'scripts/test_marktabgleich.js',
    'scripts/pruefe_paket.js',
    'scripts/pruefe_pid_konsistenz.js',
    'scripts/test_bedingung_hart.js',
    'scripts/test_muss_validierung.js',
    'scripts/test_sts_aufbau.js',
    'scripts/test_de_muss_praesenz.js',
    'scripts/test_edi_zerlegung.js',
    'scripts/test_contrl_codelisten.js',
    'scripts/test_contrl_ahb.js',
    'scripts/test_aperak_ahb.js',
    'scripts/test_ub_zeitpunkt.js',
    'scripts/test_seq_bindung.js',
    'scripts/test_ketten_aktivierung.js',
    'scripts/test_audit_befunde.js',
    'scripts/pruefe_daten_html.js',
    'scripts/test_formatwache_waechter.js',
    'scripts/test_aenderungsliste.js',
    'scripts/test_mako_wache.js',
    'scripts/test_contrl_regeln.js',
    'scripts/test_zeichensatz.js',
    'scripts/test_befund_ids.js',
    'scripts/test_ebd_codelisten.js',
    'scripts/test_werkzeug_inventar.js',
    'scripts/test_grundlagen.js',
    'scripts/test_formatstaende.js',
    'scripts/test_datenformat.js',
    'scripts/test_leser.js',
    'scripts/test_mig_aufbau.js',
    'scripts/test_seiten_vorlage.js',
    'scripts/test_stellenquote.js',
    'scripts/test_seitenhilfe.js',
    'scripts/test_reihenfolge_kalender.js',
    'scripts/test_pflicht_hinweis.js',
    'scripts/test_pflicht_de.js',
    'scripts/test_mig_laenge.js',
    'scripts/test_erlaubte_codes.js',
    'scripts/test_prozesskette_ablauf.js',
];

// Browser-Tests (Playwright; Reihenfolge wie in der Übergabe dokumentiert).
const BROWSER_TESTS = [
    'scripts/test_utilmd_seiten.js',
    'scripts/test_engine_pages.js',
    'scripts/test_marktabgleich_seiten.js',
    'scripts/test_aperak_referenz.js',
    'scripts/test_html_escaping.js',
    'scripts/test_edi_escaping.js',
    'scripts/test_edifact_injektion.js',
    'scripts/test_folgenachrichten.js',
    'scripts/test_antwort_angebote.js',
    'scripts/test_servicenachrichten.js',
    'scripts/test_validator_inhalt.js',
    'scripts/test_vorgangsnummer.js',
    'scripts/test_abhaengige_segmente.js',
    'scripts/test_antwortcodes.js',
    'scripts/test_antwortregeln.js',
    'scripts/test_ebd_schritte.js',
    'scripts/test_antwortketten.js',
    'scripts/test_bedingung_hilfe.js',
    'scripts/test_ebd_abhaengigkeiten.js',
    'scripts/test_version_zustaendigkeit.js',
    'scripts/test_zeitscheiben.js',
    'scripts/test_versionsvergleich.js',
    'scripts/test_prozesskette.js',
    'scripts/test_prozesskette_umzug.js',
    'scripts/test_prozesskette_neuanlage.js',
    'scripts/test_prozesskette_lieferende.js',
    'scripts/test_prozesskette_abrechnungsdaten.js',
    'scripts/test_prozesskette_netznutzung.js',
    'scripts/test_prozesskette_sperren.js',
    'scripts/test_prozesskette_konfigurationen.js',
    'scripts/test_prozesskette_stammdaten.js',
    'scripts/test_prozesskette_erzeugung.js',
    'scripts/test_prozesskette_messstelle.js',
    'scripts/test_prozesskette_technik.js',
    'scripts/test_prozesskette_abrechnung.js',
    'scripts/test_prozesskette_stoerung.js',
    'scripts/test_prozesskette_werte.js',
    'scripts/test_prozesskette_esa.js',
    'scripts/test_entscheidungsplan.js',
    'scripts/test_codeauswahl.js',
    'scripts/test_layout_kalender.js',        // läuft rund 4 Minuten
    'scripts/test_nachricht_speichern.js',    // läuft rund 2 Minuten
    'scripts/test_umbau.js',
    'scripts/test_umbau_pidzerlegung.js',
    'scripts/test_validator_komponenten.js',
    'scripts/test_validator_mehrfach.js',
    'scripts/test_pruefbericht_export.js',
    'scripts/test_ablehnung_abgleich.js',
    'scripts/test_seiten_pflichtgruppen.js',
    'scripts/test_masken_pflicht.js',
    'scripts/test_daten_escaping.js',
    'scripts/test_proto_schluessel.js',
    'scripts/test_sicherheit_seiten.js',
    'scripts/test_fach_ausgabe.js',
    'scripts/test_validator_standwahl.js',
];

let hart = 0, weich = 0;
const protokoll = [];

function lauf(name, skript, opts = {}) {
    const t0 = Date.now();
    const r = spawnSync('node', [skript, ...(opts.args || [])], {
        cwd: wurzel,
        env: { ...process.env, ...(opts.env || {}) },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
    });
    const dauer = ((Date.now() - t0) / 1000).toFixed(1);
    const out = (r.stdout || '') + (r.stderr || '');
    let status;
    if (opts.informativ) {
        const m = /Gesamt Fehler über alle PIDs:\s*(\d+)/.exec(out);
        status = m ? `informativ (${m[1]} dokumentierte Befunde)` : 'informativ';
        weich += 0;
    } else if (r.status === 0) {
        status = 'OK';
    } else {
        status = `FEHLER (Exit ${r.status})`;
        hart++;
        // Bei Fehlern die letzten Zeilen der Ausgabe zeigen.
        console.log(`\n----- Ausgabe ${name} (Ende) -----`);
        console.log(out.split('\n').slice(-25).join('\n'));
        console.log('----------------------------------');
    }
    protokoll.push({ name, status, dauer });
    console.log(`${status.padEnd(38)} ${dauer.padStart(7)}s  ${name}`);
}

// Auswahl bei --typ: Golden-Ziele des Typs, KERN und jeder Test, der ihn nennt.
const zieleLauf = TYPEN.length
    ? GOLDEN_ZIELE.filter(z => TYPEN.some(t => z.toUpperCase().includes(t)))
    : GOLDEN_ZIELE;
const nodeLauf = NODE_TESTS.filter(betrifftTyp);
const browserLauf = BROWSER_TESTS.filter(betrifftTyp);
const uebersprungen = (GOLDEN_ZIELE.length - zieleLauf.length) * 3
    + (NODE_TESTS.length - nodeLauf.length)
    + (schnell ? 0 : BROWSER_TESTS.length - browserLauf.length);

const art = TYPEN.length ? `TEILregression ${TYPEN.join('+')}` : 'Regression';
console.log(`${art} ${schnell ? '(schnell, ohne Browser)' : '(voll)'} — ${new Date().toISOString()}\n`);
if (TYPEN.length) {
    console.log(`Ausgewählt: ${zieleLauf.length} Golden-Ziel(e), ${nodeLauf.length} Node-Test(s)`
        + (schnell ? '' : `, ${browserLauf.length} Browser-Test(s)`)
        + ` — ${uebersprungen} Lauf/Läufe übersprungen.`);
    if (!zieleLauf.length) console.log('(Keine Golden-Ziele für diesen Typ — die gibt es nur für UTILMD.)');
    console.log('');
}

// 1. Je Golden-Ziel: domsim, golden, selfvalidate.
for (const ziel of zieleLauf) {
    const env = { EDIGEN_TARGET: ziel };
    lauf(`domsim ${ziel}`, '_engine/tests/domsim.js', { env });
    lauf(`golden ${ziel}`, '_engine/tests/golden.js',
        { env, args: goldenUpdate ? ['--update'] : [] });
    lauf(`selfvalidate ${ziel}`, '_engine/tests/selfvalidate.js', { env, informativ: true });
}

// 2. Globale Node-Tests (pruefe_pid_konsistenz deckt alle 32 Ziele ab).
for (const t of nodeLauf) lauf(path.basename(t), t);

// 3. Browser-Tests.
if (!schnell) {
    for (const t of browserLauf) lauf(path.basename(t), t);
} else {
    console.log('\n(Browser-Tests übersprungen — volle Regression: npm run regression)');
}

console.log('\n================ Zusammenfassung ================');
for (const p of protokoll) console.log(`${p.status.padEnd(38)} ${p.dauer.padStart(7)}s  ${p.name}`);
if (hart !== 0) {
    console.log(`\n${TYPEN.length ? 'TEILREGRESSION' : 'REGRESSION'} ROT: ${hart} harte(r) Fehler.`);
} else if (TYPEN.length) {
    // Bewusst anderer Wortlaut als beim vollen Lauf: Eine Teilregression darf
    // nicht mit einer Liefergrundlage verwechselt werden.
    console.log(`\nTEILREGRESSION ${TYPEN.join('+')} GRÜN (${protokoll.length} Läufe, `
        + `${uebersprungen} übersprungen).`);
    console.log('KEINE Liefergrundlage — vor dem Ausliefern: npm run regression');
} else {
    console.log(`\nREGRESSION GRÜN (${protokoll.length} Läufe).`);
}
process.exit(hart === 0 ? 0 : 1);
