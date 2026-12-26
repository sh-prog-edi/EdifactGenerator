// test_audit_befunde.js — Regressionstests zu den Befunden des Audits vom 07.12.2026
// (Vorbereitung 0.11.0-beta). Je Befund ein Abschnitt; Browser-Teile stehen in
// scripts/test_seiten_pflichtgruppen.js bzw. test_pruefbericht_export.js.
// Aufruf: node scripts/test_audit_befunde.js
const path = require('path');
const { ladeGenerator } = require('../_engine/tests/harness');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const ROOT = path.resolve(__dirname, '..');
const ZIELE = ['202604/Stammdaten/UTILMD/Strom', '202604/Stammdaten/UTILMD/Gas',
               '202610/Stammdaten/UTILMD/Strom', '202610/Stammdaten/UTILMD/Gas'];
const lade = z => ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, z),
                                { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });

// ---- W1: kein zweites Feld für ein Datenelement, das ein kuratiertes Feld bedient --------
console.log('W1 — doppelte Felder (kuratiert + Pflichtgruppe)');
for (const z of ZIELE) {
  const G = lade(z);
  let kollisionen = 0;
  const beispiele = [];
  for (const pid of G.pids) {
    G.generiere(pid);
    const zaehler = {};
    G.sandbox.window.EdiUtilmdMaske.feldListe().forEach(f => {
      if (!f.pfad || f.k < 0 || f.wdh2) return;
      const key = f.pfad + '_' + f.k;
      (zaehler[key] = zaehler[key] || []).push(f);
    });
    Object.values(zaehler).forEach(l => {
      if (l.length > 1 && l.some(f => f.pflichtgruppe)) { kollisionen++; beispiele.push(pid + ' ' + l.map(f => f.domId).join('/')); }
    });
  }
  ok(kollisionen === 0, `${z}: keine Doppelfelder${kollisionen ? ' — ' + beispiele.slice(0, 3).join(', ') : ''}`);
}
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  G.generiere('55043');
  G.store['RFF_Z31'].value = 'KURATIERT';
  G.sandbox.window.generateEdifact();
  ok(/RFF\+Z31:KURATIERT'/.test(G.get('edifactOutput').value), '55043: Wert des kuratierten Feldes RFF+Z31 kommt in der Nachricht an');
}

// ---- W2: SG10-CCI mit Code in DE7037 gelten nicht gegenseitig als „bedient" ---------------
console.log('W2 — fehlende SG10-Gruppen unter SEQ+Z03 (Gas 44043)');
{
  const G = lade('202610/Stammdaten/UTILMD/Gas');
  const basis = G.generiere('44043').replace(/\n/g, '');
  const mit = teil => basis.replace(/UNT\+/, teil + 'UNT+');
  const mlo = "RFF+Z19:DE0001234567890123456789012345678'";
  const a11 = msg => G.validiere(msg, '44043').res.fehlendeMuss.filter(m => /SG10 fehlt vollständig/.test(m));
  const nurZ28 = a11(mit("SEQ+Z03'" + mlo + "CCI+++Z28'CAV+Z31'"));
  ok(nurZ28.some(m => /Zählertyp/.test(m)) && nurZ28.some(m => /Messwerterfassung/.test(m)),
     'nur CCI+++Z28 vorhanden → Zählertyp und Messwerterfassung als fehlend gemeldet');
  ok(!nurZ28.some(m => /Befestigungsart/.test(m)), 'vorhandene Befestigungsart wird nicht gemeldet');
  const komplett = a11(mit("SEQ+Z03'" + mlo + "CCI+++E13'CAV+BGZ'CAV+:::G4'CAV+Z30:::12345'CCI+++Z28'CAV+Z31'CCI+++E12'CAV+MMR'"));
  ok(!komplett.some(m => /Zählertyp|Befestigungsart|Messwerterfassung/.test(m)), 'vollständige SEQ+Z03 → kein SG10-Befund');
}

// ---- W4: kein verwaistes Gruppensegment, keine Folgemeldungen zu fremden Gruppen ---------
console.log('W4 — verwaistes SG12-RFF (Gas 44043)');
{
  const G = lade('202610/Stammdaten/UTILMD/Gas');
  const msg = G.generiere('44043').replace(/\n/g, '');
  // Das RFF+Z19 der SG8 (direkt hinter SEQ+Z18) ist eine andere Verwendung und darf stehen.
  ok(!/(^|')(?!SEQ\+Z18')[^']*'RFF\+Z19/.test(msg), 'Maske 44043 ohne Eingaben: kein RFF+Z19 ohne sein NAD');
  ok(/RFF\+Z19:REF-Z19 wurde nicht übernommen/.test(G.get('errorBox').innerHTML), 'Hinweis „nicht übernommen" erscheint');
  ok(!/Pflichtgruppe fehlt:<\/b> CCI/.test(G.get('errorBox').innerHTML), 'keine Pflichtgruppen-Meldungen zu SG10-CCI');
  // Validator: ein verwaistes RFF+Z19 hinter SEQ+Z19 wird nicht der fehlenden SEQ+Z03 zugeordnet
  const verwaist = msg.replace("SEQ+Z19'", "SEQ+Z19'RFF+Z19:REF-Z19'");
  ok(!G.validiere(verwaist, '44043').res.fehlendeMuss.some(m => /SG10 fehlt vollständig/.test(m)),
     'Validator: verwaistes RFF+Z19 erzeugt keine SG10-Folgemeldungen');
}

// ---- W5: „Vor- und Nachkommastellen des Zählwerks" = zwei DE7110 (CAV+:::8:3) ------------
console.log('W5 — Vor- und Nachkommastellen (Gas 44043, SEQ+Z20)');
{
  const G = lade('202610/Stammdaten/UTILMD/Gas');
  const basis = G.generiere('44043').replace(/\n/g, '');
  const mit = cav => basis.replace(/UNT\+/, "SEQ+Z20'RFF+Z19:DE0001234567890123456789012345678'PIA+5+1-1?:1.8.0:SRW'"
    + "CCI+++ZE4'CAV+ZD9'CCI+11++Z33'" + cav + "'UNT+");
  const cavMeld = cav => G.validiere(mit(cav), '44043').res.zeilen
    .filter(z => /^CAV\+:::/.test(z.raw || '')).map(z => z.meldungen.join(' | ')).join(' ');
  ok(!/Nachkommastellen|Vorkommastellen/.test(cavMeld('CAV+:::8:3')), 'CAV+:::8:3 ist in Ordnung');
  ok(/Nachkommastellen, 2\. Merkmalswert\) fehlt/.test(cavMeld('CAV+:::8')), 'CAV+:::8 → zweites DE7110 fehlt');
  ok(/müssen Zahlen sein/.test(cavMeld('CAV+:::x:3')), 'CAV+:::x:3 → keine Zahl');
  ok(G.sandbox.window.AhbFormEngine.zweiWerteCav({ seg: 'CAV', section: 'Vor- und Nachkommastellen des Zählwerks' }),
     'Engine erkennt die CAV mit zwei Merkmalswerten');
}

// ---- W6: CSV-Export entschärft Formelanfänge ---------------------------------------------
console.log('W6 — CSV-Export ohne Formel-Injection');
{
  const vm = require('vm'), fs = require('fs');
  const sb = { window: {} }; sb.self = sb.window; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, '_engine/pruefbericht.js'), 'utf8'), sb);
  const PB = sb.window.EdiPruefbericht || sb.EdiPruefbericht;
  const csv = PB.alsCsv([{ label: '=1+1', format: 'UTILMD', pruefi: '55001', stand: '202610', res: {} }],
    () => [{ id: 'EG-X00', titel: 'sonstiger Befund', stufe: 'Fehler', segment: 3,
             roh: '=HYPERLINK("http://example.invalid","x")', text: '@SUMME(A1)' },
           { id: 'EG-X00', titel: 't', stufe: 'Hinweis', segment: 4, roh: "-2+3", text: 'normaler Text' }]);
  const zellen = csv.split('\r\n').slice(1).filter(Boolean).map(z => z.split(';'));
  const alle = [].concat(...zellen).map(c => c.replace(/^"|"$/g, ''));
  ok(!alle.some(c => /^[=+\-@]/.test(c)), 'keine Zelle beginnt mit = + - @');
  ok(alle.includes("'=1+1") && alle.some(c => c.startsWith("'=HYPERLINK")) && alle.includes("'@SUMME(A1)"),
     'Formelanfänge mit Apostroph als Text');
  ok(alle.includes('normaler Text'), 'normale Werte unverändert');
}

// ---- G1: Nutzerwerte in Engine-Meldungen werden escaped ----------------------------------
console.log('G1 — Escaping der Engine-Meldungen');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  G.generiere('55066');
  if (G.store['RFF_Z20']) {
    G.store['RFF_Z20'].value = '<img src=x onerror=alert(1)>';
    G.sandbox.window.generateEdifact();
    const box = G.get('errorBox').innerHTML;
    ok(!/<img/i.test(box), 'kein <img> in der Hinweisbox');
    ok(/&lt;img/.test(box), 'Wert erscheint escaped (&lt;img …)');
  } else ok(false, '55066: Feld RFF_Z20 vorhanden');
}

// ---- G2: Feldstatus passt zur Speichersperre ---------------------------------------------
console.log('G2 — Feldstatus der Maske');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  const status = (pid, re) => {
    G.generiere(pid);
    const h = G.get('dynamicForm').innerHTML;
    return [...h.matchAll(/<div class="form-group status-(\w+)"[^>]*><label for="([^"]+)">([^<]*)/g)]
      .filter(x => re.test(x[2] + ' ' + x[3])).map(x => x[1]);
  };
  ok(status('55070', /^LOC_Z15 /).every(s => s === 'Muss') && status('55070', /^LOC_Z15 /).length === 1,
     '55070: kuratiertes LOC+Z15 (Muss-Gruppe) ist als Muss gekennzeichnet');
  const q = status('55035', /SG9 QTY: Menge/);
  ok(q.length && q.every(s => s === 'Muss'), '55035: Menge der Muss-Gruppe „Zuschlag oder Abschlag" ist Muss');
}

// ---- G3: PLZ nach [268] (Land mit PLZ) -----------------------------------------------------
console.log('G3 — Postleitzahl [268]');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  G.generiere('55042');
  const h = G.get('dynamicForm').innerHTML;
  const plz = ([...h.matchAll(/<label for="(pg_[^"]+)">SG12 NAD\+Z08: Postleitzahl/g)][0] || [])[1];
  ok(!!plz, '55042: PLZ-Feld für NAD+Z08 vorhanden');
  if (plz) {
    const land = plz.replace(/_\d+$/, '_' + G.sandbox.window.EdiUtilmdMaske.feldListe()
      .filter(f => f.domId.startsWith(plz.replace(/_\d+$/, '_'))).map(f => f.k)
      .find(k => G.store[plz.replace(/_\d+$/, '_' + k)] && G.store[plz.replace(/_\d+$/, '_' + k)].value === 'DE'));
    const rot = () => /feld-fehler/.test(G.store[plz].className || '') ||
      (G.store[plz].classList && G.store[plz].classList.contains && G.store[plz].classList.contains('feld-fehler'));
    G.sandbox.window.generateEdifact();
    ok(/NAD\+Z08: Postleitzahl/.test(G.get('errorBox').innerHTML), 'Land DE, PLZ leer → „Pflichtangaben fehlen: … Postleitzahl"');
    if (G.store[land]) {
      G.store[land].value = 'MD';
      G.sandbox.window.generateEdifact();
      ok(!/NAD\+Z08: Postleitzahl/.test(G.get('errorBox').innerHTML), 'Land MD (ohne PLZ) → PLZ nicht verlangt');
    } else ok(false, '55042: Länderfeld gefunden');
  }
  // Validator
  const V = G.sandbox.window.AhbValidator || G.sandbox.AhbValidator;
  const basis = G.generiere('55042').replace(/\n/g, '');
  const mitNad = nad => basis.replace(/UNT\+/, nad + "'UNT+");
  const plzMeld = nad => G.validiere(mitNad(nad), '55042').res.zeilen
    .filter(z => /^NAD\+Z08/.test(z.raw || '')).map(z => z.meldungen.join(' ')).join(' ');
  ok(/DE3251 \(Postleitzahl\) fehlt/.test(plzMeld('NAD+Z08+++Name:::::Z01+Straße 1+Ort+++DE')), 'Validator: NAD+Z08 in DE ohne PLZ gemeldet');
  ok(!/DE3251 \(Postleitzahl\) fehlt/.test(plzMeld('NAD+Z08+++Name:::::Z01+Straße 1+Ort++12345+DE')), 'Validator: mit PLZ kein Befund');
  ok(!/DE3251 \(Postleitzahl\) fehlt/.test(plzMeld('NAD+Z08+++Name:::::Z01+Straße 1+Ort+++MD')), 'Validator: MD ohne PLZ kein Befund');
  ok(!/kein Code der Codeliste/.test(plzMeld('NAD+Z08+++Name:::::Z01+Straße 1+Ort+++MD')), 'Validator: MD ist ein bekannter Ländercode');
}

// ---- G4: Ketten-Aktivierung je Vorgang ---------------------------------------------------
console.log('G4 — fehlende Pflichtgruppen je Vorgang (55042)');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  const s = G.generiere('55042').split('\n').filter(Boolean);
  const i = s.findIndex(x => x.startsWith('IDE')), u = s.findIndex(x => x.startsWith('UNT'));
  const vg = s.slice(i, u);
  const v1 = vg.concat(["NAD+Z07+++Mustermann:::::Z01'"]);
  const msg = [...s.slice(0, i), ...v1, ...vg, ...s.slice(u)].join('');
  const f = G.validiere(msg, '55042').res.fehlendeMuss.filter(m => /^NAD\+Z07/.test(m));
  ok(f.some(m => /\(Vorgang 2\).*SG12 fehlt vollständig/.test(m)), 'NAD+Z07 fehlt nur in Vorgang 2 → gemeldet (Vorgang 2)');
  ok(!f.some(m => /\(Vorgang 1\)/.test(m)), 'Vorgang 1 mit NAD+Z07 → kein Befund');
}

// ---- G5: [UB3] nach Sparte des Empfängers ------------------------------------------------
console.log('G5 — UB3 nach Sparte');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  const V = G.sandbox.window.AhbValidator || G.sandbox.AhbValidator;
  const strom = '202606142200+00', gas = '202606150400+00';   // 00:00 bzw. 06:00 MESZ
  ok(!V.ub.pruefeUb('3', strom) && !V.ub.pruefeUb('3', gas), 'ohne Sparte: beide Grenzen zulässig');
  ok(!V.ub.pruefeUb('3', strom, 'Strom') && !!V.ub.pruefeUb('3', gas, 'Strom'), 'Sparte Strom: nur 00:00');
  ok(!V.ub.pruefeUb('3', gas, 'Gas') && !!V.ub.pruefeUb('3', strom, 'Gas'), 'Sparte Gas: nur 06:00');
}

// ---- G6: scheitert der Pflichtgruppen-Abgleich, bleibt Speichern gesperrt ------------------
console.log('G6 — kein stilles Freigeben bei Prüffehler');
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  const V = G.sandbox.window.AhbValidator || G.sandbox.AhbValidator;
  const echt = V.validiere;
  const fehlerAlt = console.error; console.error = () => {};
  V.validiere = () => { throw new Error('Testausnahme'); };
  try {
    G.generiere('55017');
    ok(/Prüfung nicht möglich:<\/b>.*Testausnahme/.test(G.get('errorBox').innerHTML), 'Meldung „Prüfung nicht möglich"');
    ok(G.sandbox.window.EdiUtilmdMaske.speicherFrei() === false, 'Speichern gesperrt');
  } finally { V.validiere = echt; console.error = fehlerAlt; }
}

console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
process.exit(fails ? 1 : 0);
