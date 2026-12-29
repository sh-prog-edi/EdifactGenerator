// test_masken_pflicht.js — Regression zum Fachaudit 3 (F3-01, F3-15 bis F3-20, F3-31, F3-32):
//   - Jede UTILMD-Maske bietet alle Pflichtangaben an, auch solche, die erst durch die Eingaben
//     entstehen. Was sich speichern lässt, führt im Validator kein fehlendes Pflichtsegment.
//   - Das Vollformular verlangt keine Segmente aus Gruppen, die der AHB nur unter einer Bedingung
//     oder als Soll/Kann führt.
// Aufruf: node scripts/test_masken_pflicht.js
const { chromium } = require('playwright');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const url = (seite, stand) => 'file://' + path.join(ROOT, seite) + '?stand=' + stand;
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };

// Im Browser: füllt nur die rot markierten Felder, bis sich die Nachricht speichern lässt.
function fuelleMasken() {
  const V = window.AhbValidator, stand = window.EdiStand.aktiv(), $ = id => document.getElementById(id);
  const mig = migFormate[stand][/\/Gas\//.test(location.pathname) ? 'UTILMD_GAS' : 'UTILMD_STROM'];
  const beispiel = e => {
    const p = e.placeholder || '';
    if (/MP-ID/.test(p) || /^NAD_M/.test(e.id)) return /MR/.test(e.id) ? '9900000000002' : '9900000000001';
    return /TT\.MM/.test(p) ? '01.11.2026' : /11-stellig/.test(p) ? '51238696781' : /Vorkomma/.test(p) ? '8:3'
      : /n\d|n\.\./.test(p) && !/an/.test(p) ? '1' : 'DE';
  };
  const aus = { zahl: 0, gesperrt: [], luecken: [] };
  [...$('prufId').options].map(o => o.value).filter(Boolean).forEach(pid => {
    aus.zahl++;
    $('prufId').value = pid; renderForm();
    // Regeln mit Wahlmöglichkeit (LOC+Z16 oder LOC+Z21, DTM+93 oder DTM+471) markieren kein Feld
    ['LOC_Z16', 'DTM_92', 'DTM_93'].forEach(id => { const e = $(id); if (e && !e.value && !e.readOnly) e.value = beispiel(e); });
    generateEdifact();
    for (let i = 0; i < 8 && !EdiUtilmdMaske.speicherFrei(); i++) {
      document.querySelectorAll('#dynamicForm .feld-fehler').forEach(e => {
        e.value = e.tagName === 'SELECT' ? ([...e.options].find(o => o.value) || {}).value : beispiel(e);
      });
      generateEdifact();
    }
    if (!EdiUtilmdMaske.speicherFrei()) { aus.gesperrt.push(`${pid}: ${$('errorBox').innerText.split('\n')[0]}`); return; }
    const r = V.validiere(V.parse($('edifactOutput').value), { meta: formMeta[pid], pruefi: pid, stand, format: 'UTILMD',
      migFormat: mig, codelisten, condTree: window.EdiCondTree || {}, bedingungen: window.EdiBedingungen || {} });
    r.fehlendeMuss.concat(r.zeilen.flatMap(z => z.meldungen.filter(m => /fehlt/.test(m)))).forEach(m => aus.luecken.push(`${pid}: ${m}`));
  });
  return aus;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ timezoneId: 'Europe/Berlin' });
  const jsFehler = [];
  page.on('pageerror', e => jsFehler.push(e.message));

  // ---- UTILMD-Masken -------------------------------------------------------------------------
  for (const stand of ['202604', '202610']) for (const sparte of ['Strom', 'Gas']) {
    await page.goto(url(`Stammdaten/UTILMD/${sparte}/index.html`, stand));
    const r = await page.evaluate(fuelleMasken);
    ok(r.zahl > 80 && !r.gesperrt.length, `${stand} ${sparte}: ${r.zahl} Masken lassen sich vollständig ausfüllen`
      + r.gesperrt.slice(0, 5).map(x => `\n        ${x}`).join(''));
    ok(!r.luecken.length, `${stand} ${sparte}: keine speicherbare Nachricht ohne Pflichtangabe`
      + r.luecken.slice(0, 5).map(x => `\n        ${x}`).join(''));
  }

  await page.goto(url('Stammdaten/UTILMD/Strom/index.html', '202610'));
  const stufe = await page.evaluate(() => {
    const $ = id => document.getElementById(id), sel = $('prufId');
    sel.value = '55017'; renderForm();
    const setze = v => { $('STS_7').value = v; generateEdifact(); };
    const feld = () => [...document.querySelectorAll('#pflichtNachgeladen input')]
      .find(e => /QTY\+Z09/.test((document.querySelector(`label[for="${e.id}"]`) || {}).textContent || ''));
    const sicht = () => { const f = feld(); return !!f && !!f.offsetParent; };
    setze('ZW4'); const an = sicht(); if (feld()) feld().value = '4711'; generateEdifact();
    const mit = /QTY\+Z09:4711:KWH'/.test($('edifactOutput').value);
    setze('ZW3'); const aus = !sicht() && !/QTY\+Z09/.test($('edifactOutput').value);
    setze('ZW4');
    return { an, mit, aus, wieder: sicht() && /QTY\+Z09:4711:KWH'/.test($('edifactOutput').value) };
  });
  ok(stufe.an && stufe.mit, '55017: ZW4 bringt das Feld für QTY+Z09 (Vorjahresverbrauch)');
  ok(stufe.aus && stufe.wieder, '55017: bei ZW3 entfällt es, die Eingabe bleibt für ZW4 erhalten');

  const antworten = pid => page.evaluate(p => {
    document.getElementById('prufId').value = p; renderForm();
    return [...document.querySelectorAll('#dynamicForm option')].map(o => o.value).filter(v => /^[A-Z0-9]+:(E|G)_/.test(v));
  }, pid);
  ok((await antworten('55239')).includes('A99:E_0513') && (await antworten('55204')).includes('A01:E_0071'),
     'Sammelantworten 55239 und 55204: auch die Codes des Clusters Ablehnung');
  const cluster = await page.evaluate(paare => paare.map(p => p.split(':')).map(([c, e]) => ebdAntwortcodes['202610'].ebds[e].codes[c].cluster), await antworten('55002'));
  ok(cluster.length && !cluster.includes('Ablehnung'), 'Bestätigung 55002: weiterhin keine Ablehnungscodes');

  // Antwort auf eine Liste: Der Antwortcode steht beim Vorgang, bei „der gesamten Liste“ ohne Vorgang bei der Liste ([238])
  const listenantwort = (pid, code) => page.evaluate(([pid, code]) => {
    const $ = id => document.getElementById(id);
    $('prufId').value = pid; renderForm();
    const s = $('STS_E01'); s.value = code; generateEdifact();
    const kopf = $('LOC_Z15'), vorgang = $('LOC_Z16');
    return [($('edifactOutput').value.match(/(IDE|STS)\+[^+]+(\+\+[^:']+)?/g) || []).join(' '), [kopf, vorgang].map(e => !!e && !!e.offsetParent).join()];
  }, [pid, code]);
  for (const [pid, ebd, alles, einzeln] of [['55066', 'E_0004', 'A01', 'A04'], ['55196', 'E_0017', 'A01', 'A04'], ['55224', 'E_0070', 'A01', 'A02']]) {
    const g = await listenantwort(pid, `${alles}:${ebd}`), e = await listenantwort(pid, `${einzeln}:${ebd}`);
    ok(g[0] === `IDE+Z01 STS+E01++${alles}` && e[0] === `IDE+Z01 IDE+24 STS+E01++${einzeln}`, `${pid}: ${alles} zur gesamten Liste ohne Vorgang, ${einzeln} beim Vorgang (${g[0]} / ${e[0]})`);
    if (pid === '55224') ok(g[1] === 'true,false' && e[1] === 'true,true', `${pid}: Felder des Vorgangs nur, wenn die Nachricht einen nennt (${g[1]} / ${e[1]})`);
  }

  // ---- Listennummer --------------------------------------------------------------------------
  const nummern = t => [...t.matchAll(/IDE\+(Z01|24)\+([^']*)'/g)].map(m => m[1] + ' ' + m[2]);
  const liste = await page.evaluate(() => { document.getElementById('prufId').value = '55065'; renderForm(); return document.getElementById('edifactOutput').value; });
  const [z01, i24] = nummern(liste);
  ok(/^Z01 EDIGEN\{\d+-L$/.test(z01) && i24 === z01.replace('Z01', '24').replace(/-L$/, ''), `55065: Listennummer ≠ Vorgangsnummer (${z01} / ${i24})`);

  await page.goto(url('Stammdaten/UTILMD/Strom/vollformular.html', '202610'));
  const zwei = await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    $('pruefi').value = '55223'; onPruefi(); AhbFormEngine.addPos();
    document.querySelectorAll('.field input:not(.dtm-kalender-input)').forEach(e => {
      if (!e.value) e.value = /TT\.MM/.test(e.placeholder) ? '01.11.2026' : /MM\.JJJJ/.test(e.placeholder) ? '11.2026' : '1';
    });
    document.querySelectorAll('.field select').forEach(e => { if (!e.value) e.value = ([...e.options].find(o => o.value) || {}).value || ''; });
    erzeuge();
    return $('ediOut').value;
  });
  const n = nummern(zwei);
  ok(n.map(x => x.split(' ')[0]).join() === 'Z01,24,24' && new Set(n.map(x => x.split(' ')[1])).size === 3,
     `55223 mit zwei Positionen: eine Liste mit zwei Vorgängen (${n.join(', ')})`);

  // ---- Vollformular ----------------------------------------------------------------------------
  // wahl { Überschrift: Code } und werte { Überschrift: Text } füllen Auswahl- und Eingabefelder,
  // alle: alle Eingabefelder ohne den Zusatz „(optional)“
  const erzeuge = async (seite, stand, pid, { wahl = {}, werte = {}, alle = false } = {}) => {
    await page.goto(url(seite, stand));
    return page.evaluate(({ pid, wahl, werte, alle }) => {
      const $ = id => document.getElementById(id);
      $('pruefi').value = pid; onPruefi();
      const melde = e => ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true })));
      const bloecke = () => [...document.querySelectorAll('#kopfFelder .segblock, #posListe .segblock')].filter(b => b.offsetParent);
      const je = (angaben, tu) => Object.entries(angaben).forEach(([titel, wert]) =>
        bloecke().filter(b => b.querySelector('h3').textContent.includes(titel)).forEach(b => tu(b, wert)));
      je(wahl, (b, code) => b.querySelectorAll('select').forEach(s => { if ([...s.options].some(o => o.value === code)) { s.value = code; melde(s); } }));
      if (alle) bloecke().forEach(b => b.querySelectorAll('.field').forEach(f => {
        const e = f.querySelector('input:not(.dtm-kalender-input)'), p = (e && e.placeholder) || '';
        if (!e || e.value || /\(optional\)/.test(f.querySelector('label').textContent)) return;
        e.value = /TT\.MM\.JJJJ/.test(p) ? '01.11.2026' : /MM\.JJJJ/.test(p) ? '11.2026' : /^\s*MM\s*$/.test(p) ? '11' : /ZZRB/.test(p) ? '30TM' : '1';
        melde(e);
      }));
      je(werte, (b, wert) => b.querySelectorAll('input').forEach(e => { e.value = wert; melde(e); }));
      $('ediOut').value = ''; $('errorBox').textContent = '';
      erzeuge();
      return { edi: $('ediOut').value, meldung: $('errorBox').innerText };
    }, { pid, wahl, werte, alle });
  };
  const INVOIC = 'Rechnungsstellung/INVOIC/index.html';
  for (const stand of ['202604', '202610']) {
    const z43 = await erzeuge(INVOIC, stand, '31011', { wahl: { IMD: 'Z43' } }), z44 = await erzeuge(INVOIC, stand, '31011', { wahl: { IMD: 'Z44' } });
    ok(/RFF\+ACE: Referenz/.test(z43.meldung) && !/RFF\+OI: Referenz/.test(z43.meldung), `${stand} INVOIC 31011 mit Z43: nur RFF+ACE verlangt`);
    ok(/RFF\+OI: Referenz/.test(z44.meldung) && !/RFF\+ACE: Referenz/.test(z44.meldung), `${stand} INVOIC 31011 mit Z44: nur RFF+OI verlangt`);
    const sor = await erzeuge(INVOIC, stand, '31002', { alle: true, wahl: { Rechnungstyp: 'SOR', GEI: 'Z02' }, werte: { Ursprungsrechnung: 'R1', Referenzdatum: '01.10.2026' } });
    const abr = await erzeuge(INVOIC, stand, '31002', { alle: true });
    ok(/GEI\+Z01\+Z02'/.test(sor.edi) && abr.edi && !/GEI\+/.test(abr.edi), `${stand} INVOIC 31002: GEI mit Indikator nur in der Sonderrechnung` + (sor.edi && abr.edi ? '' : ` (${sor.meldung} | ${abr.meldung})`));
    for (const [seite, pid, frei] of [['Stammdaten/PARTIN', '37000', /NAD\+(SU|Z1\d)/], ['Bewegungsdaten/MSCONS', '13002', /RFF\+AGI/], ['Stammdaten/UTILTS', '25005', null]]) {
      const r = await erzeuge(seite + '/index.html', stand, pid, { alle: true });
      ok(r.edi && !(frei && frei.test(r.edi)), `${stand} ${seite.split('/')[1]} ${pid}: entsteht ohne die Gruppen aus Soll/Kann` + (r.edi ? '' : ` (${r.meldung})`));
    }
    const slp = await erzeuge('Stammdaten/UTILMD/Gas/vollformular.html', stand, '44001', { alle: true, wahl: { 'CCI Muss · Lastprofil': 'E01', 'CAV Muss · Lastprofil': '293' }, werte: { 'CAV Muss · Lastprofil': 'HK3' } });
    ok(/SEQ\+Z35'\s*CCI\+Z12\+\+E01'\s*CAV\+HK3::293'/.test(slp.edi), `${stand} UTILMD Gas 44001: Lastprofil mit codepflegender Stelle` + (slp.edi ? '' : ` (${slp.meldung})`));
    const summe = await erzeuge('Berichte/IFTSTA/index.html', stand, '21000', { alle: true, wahl: { 'Prüfstatus Antwort': 'Z07' } });
    ok(!(/STS\+Z01/.test(summe.edi) && /STS\+Z02/.test(summe.edi)), `${stand} IFTSTA 21000: nicht STS+Z01 und STS+Z02 zugleich`);
  }
  ok(!jsFehler.length, `keine Skriptfehler (${jsFehler.slice(0, 3).join('; ')})`);
  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
