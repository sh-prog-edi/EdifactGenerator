// test_validator_inhalt.js — Validator nach dem Fachaudit 3, Block 4: Codelisten ohne Bedingung im AHB
// (F3-30), Bedingungen an GEI, BGM und IMD (F3-35), Formate je Stelle (F3-36), Antwortcode „A**“ (F3-37)
// und leere Pflichtangaben, zu denen das AHB nur den Inhalt vorgibt („X [22]“).
// Aufruf: node scripts/test_validator_inhalt.js
const { chromium } = require('playwright');
const path = require('path');
const G = require('../_engine/grundlagen.js');
const ebd = require('../_engine/daten/ebd-antwortcodes.js');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const STAND = '202610';
const golden = (s, stand = STAND) => require(`../${stand}/Stammdaten/UTILMD/${s}/golden/messages.json`);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ timezoneId: 'Europe/Berlin' });
  page.on('pageerror', e => ok(false, 'JS-Fehler ' + e.message));
  await page.goto('file://' + path.join(ROOT, 'validator.html'));
  // Meldungen am ersten Segment, das mit `segment` beginnt
  const befunde = (text, segment) => page.evaluate(async ([t, s]) => {
    const { res } = await pruefeEinText(t);
    return res.zeilen.filter(z => String(z.raw || '').trim().startsWith(s)).flatMap(z => z.meldungen);
  }, [text, segment]);
  const pruefe = async (text, alt, neu, soll, titel) => {
    if (!text.includes(alt)) return ok(false, `${titel}: „${alt}“ fehlt in der Vorlage`);
    const ist = await befunde(text.replace(alt, neu), neu);
    const treffer = soll ? ist.some(m => soll.test(m)) : !ist.length;
    ok(treffer, titel + (treffer ? '' : ` (ist ${JSON.stringify(ist)})`));
  };

  // ---- F3-30: Zeitreihentyp und Lastprofil -----------------------------------------------------
  const gas = golden('Gas'), strom = golden('Strom');
  const slp = gas['44001'].replace(/UNT\+/, "SEQ+Z35'\nCCI+Z12++E01'\nCAV+HK3::293'\nUNT+");
  for (const [cav, soll, t] of [['HK3::293', null, 'HK3 der TU München zulässig'], ['1D3::293', null, '1D3 zulässig'], ['QQQ::293', /Standardlastprofile/, 'QQQ gibt es nicht'],
    ['X12::89', null, 'eigenes Profil X12 des Netzbetreibers zulässig'], ['E12::89', /netzbetreiberindividuell/, 'eigenes Profil darf nicht mit E beginnen']])
    await pruefe(slp, 'CAV+HK3::293', `CAV+${cav}`, soll, `Lastprofil: ${t}`);

  const zrt = strom['55062'].replace("CCI+15++Z21'", "CCI+15++Z21'\nCAV+SLS'");
  await pruefe(zrt, "CAV+SLS'", "CAV+WAP'", null, 'Zeitreihentyp WAP zulässig');
  await pruefe(zrt, "CAV+SLS'", "CAV+QQQ'", /Zeitreihentypen/, 'Zeitreihentyp QQQ gibt es nicht');

  // ---- F3-36: MP-ID im CAV, Verwendungszweck in der zweiten Kennzahl ------------------------------
  const cav = Object.values(strom).find(m => /CAV\+Z91:\d{13}::Z39/.test(m)), mp = /CAV\+Z91:(\d{13})/.exec(cav)[1];
  await pruefe(cav, `CAV+Z91:${mp}`, 'CAV+Z91:9900000000003', null, 'CAV+Z91 mit 13-stelliger MP-ID');
  await pruefe(cav, `CAV+Z91:${mp}`, 'CAV+Z91:990000000000', /13 Ziffern/, 'CAV+Z91 mit zwölf Stellen: Fehler');
  await pruefe(cav, `CAV+Z91:${mp}`, 'CAV+Z91:ABC', /13 Ziffern/, 'CAV+Z91 mit Buchstaben: Fehler');
  const pia = zweck => strom['55649'].replace(/UNT\+/, `SEQ+Z57+1'\nPIA+5+1-1?:1.8.0:SRW+:${zweck}:Z16'\nUNT+`);
  ok(!(await befunde(pia('V08'), 'PIA')).some(m => /Codeliste der Verwendungszwecke \(/.test(m)) && (await befunde(pia('Q99'), 'PIA')).some(m => /Codeliste der Verwendungszwecke \(/.test(m)),
    'PIA: V08 zulässig, Q99 kein Verwendungszweck');

  // ---- F3-37: „A**“ -------------------------------------------------------------------------------
  for (const stand of ['202604', '202610']) {
    const e = ebd[stand].ebds;
    ok(!Object.values(e).some(x => 'A**' in (x.codes || {})), `${stand}: kein EBD führt „A**“ als Antwortcode`);
    ok(['A01', 'A02', 'A03', 'A04'].every(c => c in e.E_0043.codes) && 'A03' in e.E_0574.codes && 'A13' in e.E_0574.codes,
      `${stand}: E_0043 nennt die Codes des Datenstatus, E_0574 die der Prüfschritte`);
  }
  const antwort = golden('Strom')['55614'], sts = /STS\+Z35[^']*'|STS\+E01[^']*'/.exec(antwort);
  if (!sts) ok(false, '55614: STS mit Antwortcode fehlt in der Vorlage');
  else {
    const mit = code => sts[0].slice(0, -1).replace(/\b[A-Z]\d\d(?=:E_)/, code);
    ok(!(await befunde(antwort.replace(sts[0], mit('A05') + "'"), mit('A05'))).some(m => /Antwortcode/.test(m)), `55614: ${mit('A05')} zulässig`);
    ok((await befunde(antwort.replace(sts[0], mit('A77') + "'"), mit('A77'))).some(m => /Antwortcode "A77"/.test(m)), `55614: ${mit('A77')} ist kein Code des EBD`);
  }

  // ---- „X [22]“: Zeitraum-ID ----------------------------------------------------------------------
  for (const stand of ['202604', '202610']) {
    const m = golden('Strom', stand)['55615'];
    ok(/SEQ\+Z51\+1'/.test(m), `${stand}: Maske 55615 setzt die Zeitraum-ID im SEQ`);
    ok((await befunde(m.replace("SEQ+Z51+1'", "SEQ+Z51'"), "SEQ+Z51")).some(x => /Pflichtangabe DE1050/.test(x)), `${stand}: SEQ+Z51 ohne Zeitraum-ID: Fehler`);
  }
  for (const [text, soll] of [
    ['Es ist die Zeitraum-ID vom DE1156 aus einem passenden SG6 RFF+Z47/ Z48/ Z49 einzutragen', true],
    ['Nur MP-ID aus Sparte Strom', true], ['MP-ID mit Rolle MSB', true], ['Es sind nur die Messprodukte erlaubt, die in der Codeliste enthalten sind.', true],
    ['Das hier genannte Datum muss der Zeitpunkt sein, zu dem das Dokument erstellt wurde, oder ein Zeitpunkt, der davor liegt', true],
    ['Wenn BGM+E03 (Änderungsmeldung) vorhanden', false], ['Wenn für Datenclearing erforderlich', false],
    ['Zulässig sind ausschließlich Codes aus der Spalte „Code“, sofern in derselben Zeile ein „X“ gesetzt ist', false],
    ['Der Zeitpunkt muss angegeben werden, wenn SG4 STS+7 vorhanden', false], ['', false]])
    ok(G.nurInhalt(22, text) === soll, `„${text.slice(0, 60)}…“: ${soll ? 'nur Inhalt' : 'Voraussetzung'}`);
  ok(!G.nurInhalt(501, 'Nur MP-ID aus Sparte Strom'), 'Nummern ab 500 regelt ohneVoraussetzung');

  // ---- LOC DE3224 (Lokationsbündel) in Maske und Validator ------------------------------------------
  const maske = await browser.newPage({ timezoneId: 'Europe/Berlin' });
  maske.on('pageerror', e => ok(false, 'JS-Fehler ' + e.message));
  await maske.goto(`file://${ROOT}/Stammdaten/UTILMD/Strom/index.html?stand=${STAND}`);
  const loc = await maske.evaluate(() => {
    document.getElementById('prufId').value = '55173'; renderForm();
    document.getElementById('LOC_Z16').value = '51238696781'; generateEdifact();
    return document.getElementById('edifactOutput').value;
  });
  ok(/LOC\+Z16\+51238696781:::1'/.test(loc), 'Maske 55173: LOC+Z16 mit Zeitraum-ID (DE3224)');
  await pruefe(loc, "LOC+Z16+51238696781:::1'", "LOC+Z16+51238696781'", /Pflichtangabe DE3224/, '55173: LOC ohne Zeitraum-ID: Fehler');

  // ---- F3-35: Bedingungen an BGM, IMD, GEI ---------------------------------------------------------
  const seg = (raw, chk) => page.evaluate(([r, c]) => {
    const p = AhbValidator.parse(r);
    return AhbValidator.segCheck({ segs: p.segmente, a: 0, b: p.segmente.length - 1, parsed: p }, c);
  }, [raw, chk]);
  for (const [raw, tag, qual, soll] of [["BGM+Z70+1'", 'BGM', 'Z70', true], ["BGM+Z70+1'", 'BGM', 'Z32', false], ["IMD++SOR'", 'IMD', 'SOR', true],
    ["IMD+X'", 'IMD', 'X', true], ["GEI+Z01+Z08'", 'GEI', 'Z08', true], ["GEI+Z01+Z08'", 'GEI', 'Z09', false]])
    ok(await seg(raw, { tag, qual, neg: false }) === soll, `${raw} und „Wenn ${tag}+${qual} vorhanden“: ${soll}`);

  await browser.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nVALIDATOR-INHALT: alle OK');
  process.exit(fails ? 1 : 0);
})();
