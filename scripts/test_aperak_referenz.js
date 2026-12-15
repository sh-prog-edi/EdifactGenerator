// test_aperak_referenz.js — APERAK-Vorgangsbezug RFF+TN nach AHB-Bedingung [16]/[6]
// und Lage der Referenzen (15.12.2026).
//
// AHB APERAK 1.0/1.1, Spalten getrennt:
//   Anerkennungsmeldung  SG2 RFF+ACE/DTM+171, SG2 RFF+AGO (Muss), SG2 RFF+TN (Soll [16])
//   Fehlermeldung        SG2 RFF+ACE/DTM+171; SG5 RFF+ACW, RFF+AGO (Muss),
//                        SG5 RFF+TN (Soll [6]), SG5 RFF+Z08 (Muss [8], ERC+Z16)
//   [16]/[6]: nur bei IFTSTA, INSRPT, UTILMD oder UTILTS.
// MIG APERAK: RFF+ACE = UNB DE0020, DTM+171 = UNB S004, RFF+ACW = UNH DE0062.
//
// Geprüft: Prüfgrundlagen beider Stände, APERAK-Generatorseite, Übergabe aus dem
// Validator, Validator-Lageprüfung (EG-A12…A14), Ablehnungs-Abgleich.
// Aufruf: node scripts/test_aperak_referenz.js
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { ladeGenerator } = require('../_engine/tests/harness.js');
const R = require('../_engine/aperak-referenz.js');

const ROOT = path.join(__dirname, '..');
const url = rel => 'file://' + path.join(ROOT, rel);
let fehler = 0, n = 0;
const ok = (b, t) => { n++; console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fehler++; };

// ---- 1. Prüfgrundlagen ---------------------------------------------------------------
function meta(stand) {
  const t = fs.readFileSync(path.join(ROOT, stand, 'Servicenachrichten/APERAK/pruef-ids/_form-meta.js'), 'utf8');
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}
const sig = inst => {
  const q = (inst.des.find(d => ['1153', '1001', '3035'].includes(d.de)) || { codes: [] }).codes;
  return `${inst.sg || '-'} ${inst.seg}${q.length === 1 ? '+' + q[0][0] : ''}`;
};
for (const stand of ['202604', '202610']) {
  const m = meta(stand);
  const A = m.APERAK_Anerkennungsmeldung.instanzen, F = m.APERAK_Fehlermeldung.instanzen;
  const tnA = A.find(i => sig(i) === 'SG2 RFF+TN');
  ok(tnA && tnA.sgExpr === 'Soll [16]', `${stand} Anerkennung: SG2 RFF+TN mit Gruppenstatus „Soll [16]“`);
  ok(A.some(i => sig(i) === 'SG2 RFF+AGO' && i.sgExpr === 'Muss'), `${stand} Anerkennung: SG2 RFF+AGO Muss`);
  ok(!A.some(i => ['SG4', 'SG5'].includes(i.sg)), `${stand} Anerkennung: keine SG4/SG5`);
  ok(!F.some(i => ['SG2 RFF+TN', 'SG2 RFF+AGO'].includes(sig(i))), `${stand} Fehlermeldung: kein SG2 RFF+AGO/TN`);
  ok(F.some(i => sig(i) === 'SG5 RFF+TN' && i.sgExpr === 'Soll [6]'), `${stand} Fehlermeldung: SG5 RFF+TN „Soll [6]“`);
  ok(F.some(i => sig(i) === 'SG5 RFF+AGO' && i.sgExpr === 'Muss'), `${stand} Fehlermeldung: SG5 RFF+AGO Muss`);
  ok(F.some(i => sig(i) === 'SG5 RFF+Z08' && i.sgExpr === 'Muss [8]'), `${stand} Fehlermeldung: SG5 RFF+Z08 „Muss [8]“`);
  ok(Object.keys(m).join() === 'APERAK_Anerkennungsmeldung,APERAK_Fehlermeldung', `${stand}: Prüf-IDs ohne Silbentrennungsrest`);
}

// ---- 2. Gemeinsames Modul -------------------------------------------------------------
ok(['UTILMD', 'IFTSTA', 'INSRPT', 'UTILTS'].every(R.mitVorgang) && !R.mitVorgang('MSCONS') && !R.mitVorgang(''),
  'AperakReferenz.mitVorgang: genau IFTSTA, INSRPT, UTILMD, UTILTS');
const seg = (tag, ...el) => ({ tag, elemente: el.map(e => [].concat(e)) });
ok(R.vorgangsnummern([seg('IDE', '24', 'V1'), seg('IDE', '24', 'V2')], 'UTILMD').join() === 'V1,V2', 'Vorgangsnummern UTILMD aus IDE DE7402');
ok(R.vorgangsnummern([seg('DOC', 'Z01', 'D9')], 'INSRPT').join() === 'D9', 'Vorgangsnummer INSRPT aus DOC DE1004');
ok(R.vorgangsnummern([seg('CNI', '7')], 'IFTSTA').join() === '7', 'Vorgangsnummer IFTSTA aus CNI DE1490');
ok(R.vorgangsnummern([seg('IDE', '24', 'V1')], 'MSCONS').length === 0, 'keine Vorgangsnummer bei MSCONS');

// ---- 3. Validator-Lageprüfung -----------------------------------------------------------
const KOPF = "UNA:+.? 'UNB+UNOC:3+9900000000010:500+9900000000003:500+261215:0651+APK1++++++1'UNH+1+APERAK:D:07B:UN:2.2'";
const FUSS = "UNZ+1+APK1'";
const fehlerV = (G, msg, pid) => G.validiere(msg, pid).findings.filter(f => f.level === 'FEHLER').map(f => f.msg);
{
  const G = ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, '202610/Servicenachrichten/APERAK'));
  const richtig313 = KOPF + "BGM+313+AP1'DTM+137:202612150651?+00:303'RFF+ACE:DAR1'DTM+171:202612011000?+00:303'" +
    "NAD+MS+9900000000010::293'NAD+MR+9900000000003::293'ERC+Z29'RFF+ACW:MSG001'RFF+AGO:DOK1'RFF+TN:VORG001'" +
    "FTX+Z02+++Prozessdaten:STS?+7??+E01'UNT+13+1'" + FUSS;
  const richtig312 = KOPF + "BGM+312+AP1'DTM+137:202612150651?+00:303'RFF+ACE:DAR1'DTM+171:202612011000?+00:303'" +
    "RFF+AGO:DOK1'RFF+TN:VORG001'NAD+MS+9900000000010::293'NAD+MR+9900000000003::293'UNT+10+1'" + FUSS;
  const alt313 = KOPF + "BGM+313+AP1'DTM+137:202612150651?+00:303'RFF+ACE:MSG001'DTM+171:202612011000?+00:303'" +
    "RFF+AGO:DOK1'NAD+MS+9900000000010::293'NAD+MR+9900000000003::293'ERC+Z29'RFF+ACW:MSG001'RFF+TN:VORG001'" +
    "RFF+Z08:9900000000010'UNT+13+1'" + FUSS;
  let f = fehlerV(G, richtig313, 'APERAK_Fehlermeldung');
  ok(f.length === 0, `Validator: AHB-gerechte Fehlermeldung ohne Fehler (${f.join(' | ')})`);
  f = fehlerV(G, richtig312, 'APERAK_Anerkennungsmeldung');
  ok(f.length === 0, `Validator: Anerkennungsmeldung mit SG2 RFF+TN ohne Fehler (${f.join(' | ')})`);
  f = fehlerV(G, alt313, 'APERAK_Fehlermeldung');
  ok(f.some(m => /RFF\+AGO steht vor dem ersten ERC/.test(m)), 'Validator: SG2 RFF+AGO in der Fehlermeldung erkannt (EG-A12)');
  ok(f.some(m => /Pflichtreferenz SG5 RFF\+AGO fehlt/.test(m)), 'Validator: fehlendes SG5 RFF+AGO erkannt (EG-A14)');
  ok(f.some(m => /RFF\+Z08 zu ERC Z29/.test(m)), 'Validator: RFF+Z08 ohne ERC Z16 erkannt (EG-A13)');
  const tnKopf313 = richtig313.replace("DTM+171:202612011000?+00:303'", "DTM+171:202612011000?+00:303'RFF+TN:VORG001'");
  f = fehlerV(G, tnKopf313, 'APERAK_Fehlermeldung');
  ok(f.some(m => /RFF\+TN steht vor dem ersten ERC/.test(m)), 'Validator: SG2 RFF+TN in der Fehlermeldung erkannt');
}

(async () => {
  const browser = await chromium.launch();
  const neueSeite = async () => { const p = await browser.newPage(); p.on('pageerror', e => jsFehler.push(e.message)); return p; };
  const jsFehler = [];
  const segmente = text => text.split(/'\s*/).filter(Boolean);

  // ---- 4. APERAK-Generatorseite ------------------------------------------------------
  async function erzeuge(stand, felder) {
    const p = await neueSeite();
    await p.goto(url(`Servicenachrichten/APERAK/index.html?stand=${stand}`));
    await p.evaluate(f => {
      if (f.usecase) { document.getElementById('usecase').value = f.usecase; onUsecase(); }
      Object.entries(f).forEach(([id, w]) => {
        const el = document.getElementById(id);
        if (id !== 'usecase' && el) el.value = w;
      });
      generateAperak();
    }, felder);
    const r = await p.evaluate(() => ({ edi: document.getElementById('ediOut').value,
      err: document.getElementById('errorBox').style.display === 'block' ? document.getElementById('errorBox').textContent : '' }));
    await p.close();
    return r;
  }
  const basis = { refAce: 'DAR1', refAgo: 'DOK1', refDatum: '01.12.2026 11:00' };
  for (const stand of ['202604', '202610']) {
    let r = await erzeuge(stand, { usecase: 'anerkennung', ...basis, refTyp: 'UTILMD', refTn: 'VORG001' });
    let s = segmente(r.edi);
    const iAgo = s.indexOf('RFF+AGO:DOK1'), iTn = s.indexOf('RFF+TN:VORG001'), iNad = s.findIndex(x => x.startsWith('NAD+MS'));
    ok(!r.err && iAgo > 0 && iTn === iAgo + 1 && iTn < iNad, `${stand} Seite: Anerkennung UTILMD → SG2 RFF+AGO, RFF+TN vor NAD (${r.err})`);
    r = await erzeuge(stand, { usecase: 'anerkennung', ...basis, refTyp: 'UTILMD', refTn: '' });
    ok(!r.edi && /\[16\]/.test(r.err), `${stand} Seite: Anerkennung UTILMD ohne Vorgangsnummer → Hinweis auf [16]`);
    r = await erzeuge(stand, { usecase: 'anerkennung', ...basis, refTyp: 'MSCONS', refTn: '' });
    ok(r.edi && !/RFF\+TN/.test(r.edi), `${stand} Seite: Anerkennung MSCONS ohne RFF+TN`);
    r = await erzeuge(stand, { usecase: 'anerkennung', ...basis, refTyp: 'MSCONS', refTn: 'X1' });
    ok(!r.edi && /\[16\]/.test(r.err), `${stand} Seite: RFF+TN bei MSCONS wird nach [16] abgelehnt`);
    r = await erzeuge(stand, { usecase: 'anerkennung', ...basis, refTyp: '', refTn: 'X1' });
    ok(!r.edi && /Nachrichtentyp/.test(r.err), `${stand} Seite: ohne Nachrichtentyp keine Nachricht`);

    const fehlerFelder = { usecase: 'fehler', ...basis, refTyp: 'UTILMD', refAcw: 'MSG001', ercCode: 'Z29',
      ftxZ02: 'Prozessdaten:STS+7++E01', refTn5: 'VORG001' };
    r = await erzeuge(stand, fehlerFelder);
    s = segmente(r.edi);
    const iErc = s.indexOf('ERC+Z29');
    const sg5 = s.slice(iErc + 1, s.findIndex(x => x.startsWith('UNT')));
    ok(!r.err && iErc > 0 && !s.slice(0, iErc).some(x => /^RFF\+(AGO|TN)/.test(x)),
      `${stand} Seite: Fehlermeldung ohne SG2 RFF+AGO/TN (${r.err})`);
    ok(sg5.slice(0, 4).map(x => (/^[A-Z]{3}\+\w+/.exec(x) || [''])[0]).join(' ') === 'RFF+ACW RFF+AGO RFF+TN FTX+Z02',
      `${stand} Seite: SG5-Folge ACW, AGO, TN, FTX+Z02 (${sg5.join(' ')})`);
    r = await erzeuge(stand, { ...fehlerFelder, refTn5: '' });
    ok(r.edi && !/RFF\+TN/.test(r.edi) && /RFF\+AGO:DOK1'\s*FTX\+Z02/.test(r.edi),
      `${stand} Seite: Fehler auf Nachrichtenebene ohne RFF+TN, FTX+Z02 hinter RFF+AGO`);
    r = await erzeuge(stand, { ...fehlerFelder, refTyp: 'MSCONS' });
    ok(!r.edi && /\[6\]/.test(r.err), `${stand} Seite: SG5 RFF+TN bei MSCONS wird nach [6] abgelehnt`);
    r = await erzeuge(stand, { ...fehlerFelder, ftxZ02: '' });
    ok(!r.edi && /FTX\+Z02/.test(r.err), `${stand} Seite: ERC Z29 ohne Ortsangabe abgelehnt`);
    r = await erzeuge(stand, { ...fehlerFelder, refZ08: '9900000000010' });
    ok(!r.edi && /\[8\]/.test(r.err), `${stand} Seite: RFF+Z08 ohne ERC Z16 abgelehnt`);
    r = await erzeuge(stand, { ...fehlerFelder, ercCode: 'Z16', ftxZ02: '', refZ08: '9900000000010' });
    ok(/RFF\+Z08:9900000000010/.test(r.edi), `${stand} Seite: ERC Z16 mit RFF+Z08 (${r.err})`);
    r = await erzeuge(stand, { ...fehlerFelder, refAcw: '' });
    ok(!r.edi && /RFF\+ACW/.test(r.err), `${stand} Seite: RFF+ACW ohne Rückfall auf RFF+ACE`);
  }

  // ---- 5. Übergabe aus dem Validator ---------------------------------------------------
  const UTILMD = "UNA:+.? 'UNB+UNOC:3+9900000000003:500+9900000000010:500+261201:1000+DAR1++++++1'" +
    "UNH+MSG001+UTILMD:D:11A:UN:S2.2'BGM+E01+DOK1'DTM+137:202612011000?+00:303'NAD+MS+9900000000003::293'" +
    "NAD+MR+9900000000010::293'IDE+24+VORG001'DTM+92:202701010000?+00:303'STS+7++E01'RFF+Z13:55001'UNT+10+MSG001'UNZ+1+DAR1'";
  const MSCONS = "UNA:+.? 'UNB+UNOC:3+9900000000003:500+9900000000010:500+261201:1000+DAR2++++++1'" +
    "UNH+MSG002+MSCONS:D:04B:UN:2.5'BGM+7+DOK2+9'DTM+137:202612011000?+00:303'RFF+Z13:13002'" +
    "NAD+MS+9900000000003::293'NAD+MR+9900000000010::293'UNS+D'UNT+8+MSG002'UNZ+1+DAR2'";
  async function links(text) {
    const p = await neueSeite();
    await p.goto(url('validator.html'));
    await p.fill('#eingabe', text);
    await p.evaluate(() => starte());
    await p.waitForTimeout(1200);
    const l = await p.$$eval('a.go.secondary', as => as.filter(a => /APERAK/.test(a.textContent))
      .map(a => ({ t: a.textContent.trim(), h: a.getAttribute('href') })));
    await p.close();
    return l.map(x => ({ t: x.t, h: x.h, d: JSON.parse(decodeURIComponent(x.h.split('#antwort=')[1])) }));
  }
  let l = await links(UTILMD);
  const an = l.find(x => /Anerkennung/.test(x.t)), fe = l.find(x => /313/.test(x.t));
  ok(an && fe, `Validator: beide APERAK-Links (${l.map(x => x.t).join(' | ')})`);
  if (an) {
    const f = an.d.felder;
    ok(f.refAce === 'DAR1' && f.refAcw === 'MSG001' && f.refTyp === 'UTILMD' && f.refTn === 'VORG001'
      && /^01\.12\.2026 1[01]:00$/.test(f.refDatum),   // UNB S004 261201:1000 (UTC) in Ortszeit
      `Validator-Übergabe UTILMD: ACE=UNB-Referenz, ACW=UNH-Referenz, Typ, TN, DTM+171 aus UNB (${JSON.stringify(f)})`);
    const p = await neueSeite();
    await p.goto(url(an.h));
    await p.waitForTimeout(300);
    const s = await p.evaluate(() => { generateAperak(); return document.getElementById('ediOut').value; });
    ok(/RFF\+AGO:DOK1'\s*RFF\+TN:VORG001'/.test(s), 'Validator → APERAK-Seite: Anerkennung enthält SG2 RFF+TN (AHB [16])');
    await p.close();
  }
  l = await links(MSCONS);
  const anM = l.find(x => /Anerkennung/.test(x.t));
  ok(anM && anM.d.felder.refTyp === 'MSCONS' && anM.d.felder.refTn === '', 'Validator-Übergabe MSCONS: keine Vorgangsnummer');

  // ---- 6. Ablehnungs-Abgleich --------------------------------------------------------
  async function abgleich(links, rechts) {
    const p = await neueSeite();
    await p.goto(url('ablehnung-abgleich.html'));
    await p.fill('#eingabeLinks', links);
    await p.fill('#eingabeRechts', rechts);
    await p.click('text=neg. CONTRL gegen Nachricht prüfen');
    await p.waitForTimeout(900);
    const t = await p.evaluate(() => document.getElementById('abgleichErgebnis').innerText);
    await p.close();
    return t;
  }
  const ap = (bgm, kopf, rest) => "UNA:+.? 'UNB+UNOC:3+9900000000010:500+9900000000003:500+261215:0651+APK1++++++1'" +
    `UNH+1+APERAK:D:07B:UN:2.2'BGM+${bgm}+AP1'DTM+137:202612150651?+00:303'RFF+ACE:DAR1'DTM+171:202612011000?+00:303'` +
    kopf + "NAD+MS+9900000000010::293'NAD+MR+9900000000003::293'" + rest + "UNT+12+1'UNZ+1+APK1'";
  let t = await abgleich(UTILMD, ap('312', "RFF+AGO:DOK1'", ''));
  ok(/\[16\]: SG2 RFF\+TN mit der Vorgangsnummer fehlt/.test(t), 'Abgleich: Anerkennung auf UTILMD ohne SG2 RFF+TN → Hinweis [16]');
  t = await abgleich(UTILMD, ap('312', "RFF+AGO:DOK1'RFF+TN:VORG001'", ''));
  ok(!/\[16\]/.test(t), 'Abgleich: Anerkennung mit passender SG2 RFF+TN ohne Hinweis');
  t = await abgleich(UTILMD, ap('312', "RFF+AGO:DOK1'RFF+TN:FALSCH'", ''));
  ok(/passt zu keiner Vorgangsnummer/.test(t), 'Abgleich: SG2 RFF+TN mit fremder Vorgangsnummer erkannt');
  t = await abgleich(MSCONS.replace(/DAR2/g, 'DAR1'), ap('312', "RFF+AGO:DOK2'RFF+TN:X1'", ''));
  ok(/nur bei IFTSTA, INSRPT, UTILMD oder UTILTS/.test(t), 'Abgleich: SG2 RFF+TN auf MSCONS als Abweichung gemeldet');
  t = await abgleich(MSCONS.replace(/DAR2/g, 'DAR1'),
    ap('313', '', "ERC+Z14'RFF+ACW:MSG002'RFF+AGO:DOK2'RFF+TN:X1'"));
  ok(/\[6\]: SG5 RFF\+TN ist nur bei/.test(t), 'Abgleich: SG5 RFF+TN auf MSCONS als Abweichung [6] gemeldet');

  ok(jsFehler.length === 0, `keine JS-Fehler (${jsFehler.slice(0, 2).join(' | ')})`);
  await browser.close();
  console.log(`\nAPERAK-REFERENZ: ${n - fehler}/${n}`);
  process.exit(fehler ? 1 : 0);
})();
