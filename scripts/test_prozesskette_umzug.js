// test_prozesskette_umzug.js — Prozesskette „Ein- und Auszug Strom“ (prozesskette.html?kette=einauszug) im Browser:
//   - die vier fertigen Ausgangslagen: Reihenfolge, Absender und Empfänger der Nachrichten, jede fehlerfrei auf der Validatorseite
//   - Inhalt: Transaktionsgrund E01, Termine von Auszug und Einzug, befristete und unbefristete Zuordnung des E/G, Zuordnung ohne Antwort
//   - der E/G an der Stelle des LFA: Aufgabe, Postfach, Diagramm, Marktpartner in den Nachrichten
//   - alle Verläufe je Ausgangslage: ohne Fehler im Validator, Fristen gehalten, keine Aktion bleibt offen
//   - abgeschaltete Felder dürfen leer sein; Wechsel des Anwendungsfalls
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = 'file://' + path.join(__dirname, '..') + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}
const EINZUG = ['55002 NB LFN', '55616 NB LFN', '55175 NB LFN', '55620 NB LFN', '55622 LFN NB', '55180 LFN NB', '55626 LFN NB'];
const FOLGE = {
  leerstand: ['55004 LFA NB', '55005 NB LFA', '55001 LFN NB', ...EINZUG, '55013 NB EG', '55014 EG NB'],
  nahtlos: ['55004 LFA NB', '55005 NB LFA', '55001 LFN NB', ...EINZUG],
  spaeter: ['55004 LFA NB', '55005 NB LFA', '55013 NB EG', '55014 EG NB', '55001 LFN NB', '55036 NB LFN', '55010 NB EG', '55011 EG NB', EINZUG[0], '55037 NB EG', ...EINZUG.slice(1)],
  nurAuszug: ['55004 LFA NB', '55005 NB LFA', '55013 NB EG', '55014 EG NB']
};

(async () => {
  const browser = await chromium.launch();
  const oeffne = async (stand, adresse) => {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}${adresse}`);
    await p.waitForSelector('[data-weg]');
    return p;
  };
  const spiele = async (p, weg) => {
    await p.click(`[data-weg="${weg}"]`);
    await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
    return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), vorgang: n.vorgang, fehler: n.pruefung.res.zusammenfassung.fehler })));
  };
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');

  for (const stand of ['202604', '202610']) {
    const p = await oeffne(stand, '&kette=einauszug');
    for (const fall of Object.keys(FOLGE)) {
      const wo = `${stand} ${fall}`;
      await p.click(`[data-fall="${fall}"]`);
      gleich(await p.$$eval('#faelle [aria-pressed="true"]', b => b.map(x => x.dataset.fall)), [fall], `${wo}: Fall markiert`);
      const n = await spiele(p, 'gemeldet'), t = Object.fromEntries(n.map(x => [x.pid, x.text]));
      gleich(n.map(x => x.weg), FOLGE[fall], `${wo}: Reihenfolge`);
      const z = await p.evaluate(() => Object.fromEntries(['auszug', 'beginn'].map(k => [k, F.zeitpunkt(lauf.lage[k]).toISOString().replace(/\D/g, '').slice(0, 12) + '?+00:303\''])));
      const hat = (pid, ...teile) => gleich(teile.filter(x => !(t[pid] || '').includes(x)), [], `${wo} ${pid}: Inhalt`);
      hat('55004', `DTM+93:${z.auszug}`, "STS+7++E01+ZW4'"); hat('55005', `DTM+93:${z.auszug}`, "STS+7++E01'", "STS+E01++A11:E_0607'");
      if (fall !== 'nurAuszug') { hat('55001', `DTM+92:${z.beginn}`, "STS+7++E01+ZW4'"); hat('55002', `DTM+92:${z.beginn}`, "STS+7++E01+ZW7'"); }
      if (t['55013']) {
        // Ist der Einzug bekannt, endet die Zuordnung des E/G mit ihm (Grund E01); sonst hat sie kein Ende
        const ende = fall === 'leerstand';
        hat('55013', "BGM+E01+", `DTM+92:${z.auszug}`, ende ? "STS+7++Z36+ZW7+E01'" : "STS+7++Z36+ZW7'", 'NAD+MR+9900000000606');
        gleich(['55013', '55014'].map(k => t[k].includes(`DTM+93:${z.beginn}`)), [ende, ende], `${wo}: Ende der Zuordnung des E/G`);
        hat('55014', "STS+E01++A09:E_0615'", "CCI+Z36++ZC9'", "CAV+ZV4:::11XMUSTER-EG---U'", `RFF+TN:${n.find(x => x.pid === '55013').vorgang}'`);
        gleich((t['55014'].match(/SEQ\+Z79/g) || []).length, 1, `${wo} 55014: nur der Bilanzkreis als Produkt`);
      }
      if (fall === 'spaeter') {
        hat('55036', 'NAD+VY+9900000000606'); hat('55010', "STS+7++E01+ZW4'", `DTM+93:${z.beginn}`, "NAD+Z09+++Mustermann:Erika::::Z01'"); hat('55011', "STS+E01++A34:E_0624'"); hat('55037', 'NAD+MR+9900000000606', `DTM+93:${z.beginn}`);
        await p.click('[data-brille="EG"]');
        gleich(await p.$$eval('ol.post [data-pid]', b => b.map(x => x.dataset.pid)), ['55013', '55014', '55010', '55011', '55037'], `${wo}: Postfach E/G`);
        await p.click('[data-teil="B"]');
        gleich(await p.$$eval('#rechts .drolle text', x => x.map(k => k.textContent)), ['LFN', 'NB', 'E/G = LFA', 'LFZ'], `${wo}: E/G an der Lebenslinie des LFA`);
        await p.click('[data-brille="LFA"]');
        gleich(await p.$$eval('ol.post [data-pid]', b => b.map(x => x.dataset.pid)), ['55004', '55005'], `${wo}: der LFA ist beim Einzug nicht mehr beteiligt`);
      }
      for (const x of n) {
        const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
        gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
      }
    }
    // Nur Auszug: Der LFN hat keine Rolle, geleerte Felder des Einzugs stören nicht
    await p.click('[data-brille="LFN"]');
    gleich(/Keine Rolle/.test(await p.textContent('#links')) || /abgeschlossen/.test(await p.textContent('#links')), true, `${stand}: LFN ohne Einzug`);
    await p.click('details.lage summary'); await p.check('#l_mitEinzug');
    for (const f of ['anmeldung', 'beginn', 'LFN', 'bilanzkreis']) await p.fill('#l_' + f, '');
    await p.uncheck('#l_mitEinzug'); await p.click('#uebernehmen');
    gleich([await p.isVisible('#lageFehler'), await p.evaluate(() => P.naechste(lauf).id)], [false, 'abmelden'], `${stand}: leere Felder ohne Einzug`);

    // E/G antwortet nicht: zweite 55013 mit Z89 und Bezug, eigener Ordner im ZIP
    const s = await spiele(p, 'egSchweigt'), z3 = s.find(x => x.pid === '55013_3');
    gleich([s.map(x => x.weg).slice(2), z3.text.includes('BGM+Z89+'), z3.text.includes(`RFF+TN:${s.find(x => x.pid === '55013').vorgang}'`), /RFF\+TN/.test(s.find(x => x.pid === '55013').text)],
      [['55013 NB EG', '55013 NB EG'], true, true, false], `${stand}: Zuordnung ohne Antwort`);
    await p.click('[data-brille="ALLE"]');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-zip]')]);
    const py = spawnSync('python3', ['-I', '-c', 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nprint(json.dumps([z.namelist(), z.read("Uebersicht.csv").decode("utf-8-sig")]))', await d.path()], { encoding: 'utf8' });
    const [namen, csv] = py.status === 0 ? JSON.parse(py.stdout) : [[], ''];
    gleich([namen.slice(3).map(x => x.split('/')[0]), (csv.match(/"55013"[^\n]*"NB";"E\/G"/g) || []).length], [['03_55013_NB_an_EG', '04_55013_NB_an_EG'], 2], `${stand}: ZIP mit beiden 55013 ${py.stderr}`);

    // Alle Verläufe
    for (const fall of Object.keys(FOLGE)) {
      await p.click(`[data-fall="${fall}"]`);
      const r = await p.evaluate(async () => {
        const maengel = new Set(), codes = new Set(); let verlaeufe = 0;
        const geh = async lf => {
          const a = P.naechste(lf);
          if (!a) {
            verlaeufe++;
            const wie = lf.entscheidungen.map(e => e.option).join(' ');
            A.aktionen.forEach(x => { const s = P.aktionsstand(lf, x);
              if (s === 'offen') maengel.add(`${x.teil}${x.nr} offen nach ${wie}`);
              if (s === 'entfaellt' && !P.grund(lf, x)) maengel.add(`${x.teil}${x.nr} ohne Grund nach ${wie}`); });
            lf.nachrichten.forEach(n => {
              if (P.aktionsstand(lf, P.aktionZu(A, n.pid)) !== 'fertig') maengel.add(`${n.pid}: Aktion nicht erledigt nach ${wie}`);
              if (P.fristGehalten(P.frist(A, P.stichtage(lf), P.aktionZu(A, n.pid)), n.zeit) === false) maengel.add(`${n.pid}: Frist versäumt nach ${wie}`); });
            if (!P.schluss(lf)) maengel.add(`kein Schluss nach ${wie}`);
            // Wer beliefert ab dem Auszug? Entweder schließt jemand an, oder der Schluss nennt die offene Zuordnung
            const m = lf.merkmale;
            if (m.auszugOk && !m.egZugeordnet && !/abgelehnt/.test(P.schluss(lf).titel) && !(m.zugeordnet && !m.leerstand)) maengel.add(`Lücke ohne E/G nach ${wie}`);
            return;
          }
          const gesehen = new Set(), wege = [];
          const frage = ant => { const e = P.pruefe(lf, a, ant, false); if (!e.offen) return wege.push([ant, e]);
            [true, false].forEach(v => frage(Object.assign({}, ant, { [e.offen.ebd]: Object.assign({}, ant[e.offen.ebd], { [e.offen.nr]: v }) }))); };
          frage({});
          for (const [antworten, e] of wege) for (const o of P.moeglich(a, e)) {
            if (gesehen.has(o.id + e.code) || (o.termin && !P.fruehesEnde(lf))) continue;
            gesehen.add(o.id + e.code);
            const k = Object.assign({}, lf, { entscheidungen: lf.entscheidungen.slice(), nachrichten: lf.nachrichten.slice() });
            const neu = await P.entscheide(k, a.id, { option: o.id, antworten }, umgebung).catch(x => { maengel.add(`${a.id}/${o.id} ${e.code}: ${x.message}`); return null; });
            if (!neu) continue;
            neu.forEach(n => { if (n.code) codes.add(n.pid + n.code); if (n.pruefung.res.zusammenfassung.fehler) maengel.add(`${n.pid} ${n.code}: Fehler im Validator`); });
            await geh(k);
          }
        };
        await geh(P.neu(A, STAND, lauf.lage));
        return { verlaeufe, maengel: [...maengel].slice(0, 5), codes: [...codes].filter(c => /^550(06|11|12|15)/.test(c)).sort().join(' ') };
      });
      gleich(r.maengel, [], `${stand} ${fall}: ${r.verlaeufe} Verläufe`);
      gleich(r.verlaeufe > 20, true, `${stand} ${fall}: Verläufe durchlaufen`);
      gleich(r.codes, '55006A10 55006A99 ' + (fall === 'nurAuszug' ? '' : '55011A31 55011A34 55012A30 55012A32 55012A33 ') + '55015A02 55015A04 55015A05 55015A99', `${stand} ${fall}: Antwortcodes`);
    }

    // Früheres Ende beim LFA: Der E/G beginnt mit diesem Tag; A31 nimmt den Termin der eigenen Abmeldung
    await p.click('[data-fall="leerstand"]');
    const frueh = await p.evaluate(async () => {
      const aus = [];
      for (const antwort of [{ option: 'frueher', ende: F.plusTage(lauf.lage.auszug, 1) }, { antworten: { E_0624: { 20: false, 30: false } } }]) {
        const l = P.neu(A, STAND, lauf.lage);
        for (let a; (a = P.naechste(l));) await P.entscheide(l, a.id, Object.assign({ ueblich: true }, a.id === 'abmelden' ? { option: 'nein' } : a.id === 'anfrageAntwort' ? antwort : {}), umgebung);
        const t = pid => P.nachricht(l, pid).text, tag = (pid, q) => (new RegExp('DTM\\+' + q + ':(\\d{12})').exec(t(pid)) || [])[1];
        aus.push([P.nachricht(l, '55011').code, ...[['55011', 93], ['55037', 93], ['55013', 92]].map(x => tag(...x))]);
      }
      const z = s => F.zeitpunkt(s).toISOString().replace(/\D/g, '').slice(0, 12);
      return { aus, soll: [['A34', ...Array(3).fill(z(F.plusTage(lauf.lage.auszug, 1)))], ['A31', ...Array(3).fill(z(lauf.lage.auszug))]] };
    });
    gleich(frueh.aus, frueh.soll, `${stand}: früheres Ende in 55011, 55037 und 55013`);

    // Anwendungsfall wechseln
    await p.selectOption('#kette', 'lieferbeginn'); await p.waitForSelector('[data-brille="LFZ"]'); await p.waitForSelector('[data-weg]');
    gleich([await p.textContent('#untertitel'), await p.$$eval('#faelle button', b => b.length)], ['Lieferantenwechsel Strom, verbrauchende Marktlokation, ohne Umzug.', 0], `${stand}: zurück zum Lieferantenwechsel`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-UMZUG: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-UMZUG: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
