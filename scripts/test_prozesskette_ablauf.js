// test_prozesskette_ablauf.js — Fristenrechnung (_engine/fristen.js) und Ablaufdaten der Prozesskette
// (_engine/daten/ablauf-lieferbeginn.js):
//   - Feiertage und Werktage nach GPKE Teil 1, Kap. 7; Beispiele der Anwendungshilfe zum Lieferantenwechsel in 24 Stunden
//   - Zeitumrechnung unabhängig von der Zeitzone des Rechners
//   - jede Aktion mit eigener Nachricht steht so in der Anwendungsübersicht (Prüf-ID, Richtung, Sequenzdiagramm, Schritt)
//   - Entscheidungsbäume: Jeder freie Prüfschritt hat eine übliche Antwort, jedes erreichbare Ergebnis eine Option, und der
//     Antwortcode passt zur Nachricht (Zustimmung oder Ablehnung)
//   - jede Nachricht hält in den Beispieldaten ihre Frist ein
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');
const wurzel = path.join(__dirname, '..');
const F = require('../_engine/fristen.js'), A = require('../_engine/daten/ablauf-lieferbeginn.js');
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}

// ---- Kalender ----
gleich(Object.keys(F.feiertage(2026)).sort(), ['2026-01-01', '2026-01-06', '2026-03-08', '2026-04-03', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-14', '2026-05-24', '2026-05-25', '2026-06-04', '2026-08-15', '2026-09-20', '2026-10-03', '2026-10-31',
  '2026-11-01', '2026-11-18', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31'], 'Feiertage 2026');
gleich([2024, 2025, 2027, 2038].map(j => Object.keys(F.feiertage(j)).find(t => F.feiertage(j)[t] === 'Ostersonntag')),
  ['2024-03-31', '2025-04-20', '2027-03-28', '2038-04-25'], 'Ostersonntage');
gleich(['2026-08-08', '2026-08-10', '2026-12-24', '2026-12-28'].map(F.istWerktag), [false, true, false, true], 'Werktage');
gleich(F.tagVorLetztemWerktag('2025-10-07'), '2025-10-05', 'Anmeldefrist für den 07.10.2025');
gleich(F.tagVorLetztemWerktag('2025-10-05'), '2025-10-01', 'Anmeldefrist für den 05.10.2025 (03.10. Feiertag)');
gleich([F.werktag('2027-02-01', -13), F.werktag('2026-12-23', 1), F.werktag('2026-12-23', 0)], ['2027-01-13', '2026-12-28', '2026-12-23'], 'n-ter Werktag');
gleich([F.ausDatum('1.2.2027'), F.ausDatum('30.02.2027'), F.ausDatum('')], ['2027-02-01', null, null], 'Datum lesen');

// ---- Zeitumrechnung, in fremden Zeitzonen ----
if (!process.env.KETTE_TZ) for (const tz of ['UTC', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo']) {
  const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { TZ: tz, KETTE_TZ: '1' }), encoding: 'utf8' });
  gleich(r.status, 0, `Lauf mit TZ=${tz}${r.status ? '\n' + r.stdout : ''}`);
}
gleich([F.zeitpunkt('2026-10-01'), F.zeitpunkt('2027-02-01'), F.zeitpunkt('2027-03-28', '03:00'), F.zeitpunkt('2027-10-31'), F.zeitpunkt('2027-10-31', '06:00')]
  .map(d => d.toISOString().slice(0, 16)), ['2026-09-30T22:00', '2027-01-31T23:00', '2027-03-28T01:00', '2027-10-30T22:00', '2027-10-31T05:00'], 'deutsche Zeit in UTC');
gleich(F.deutsch(new Date('2026-07-01T05:00:00Z')), { tag: '2026-07-01', uhr: '07:00' }, 'UTC in deutsche Zeit');

// ---- Ablaufdaten gegen Anwendungsübersicht, Formular-Meta und EBD ----
const w = { console }; w.window = w; w.globalThis = w; vm.createContext(w);
const lade = f => vm.runInContext(fs.readFileSync(path.join(wurzel, f), 'utf8'), w, { filename: f });
['stand.js', 'fristen.js', 'prozesskette.js', 'daten/prozessketten.js', 'daten/ebd-pfade.js', 'daten/ebd-antwortcodes.js'].forEach(f => lade('_engine/' + f));
const P = w.EdiProzesskette, alle = Object.keys(A.nachrichten);
gleich(A.aktionen.filter(a => a.teil === 'B' && !a.zusatz).map(a => a.nr), Array.from({ length: 21 }, (_, i) => String(i + 1)), 'SD Lieferbeginn: 21 Aktionen');
A.aktionen.forEach(a => { if (a.wenn) gleich(!!a.ohne, true, `Aktion ${a.teil}${a.nr}: Grund für „entfällt“`); });
// Das Diagramm führt jede Aktion genau einmal, in der Reihenfolge der GPKE, und nur mit gezeichneten Rollen
A.teile.forEach(t => {
  const nummern = [], sammle = e => typeof e === 'string' ? nummern.push(e) : e.zweige.forEach(z => z.inhalt.forEach(sammle));
  t.diagramm.inhalt.forEach(sammle);
  const eigene = A.aktionen.filter(a => a.teil === t.id && !a.zusatz);
  gleich(nummern, eigene.map(a => a.nr), `Diagramm ${t.titel}: Aktionen`);
  gleich(eigene.filter(a => !a.ref).every(a => [a.von, a.an].every(r => t.diagramm.rollen.includes(r))), true, `Diagramm ${t.titel}: Rollen`);
});
const erzeugt = A.aufgaben.flatMap(a => a.optionen.flatMap(o => o.nachrichten || []));
gleich([...new Set(erzeugt)].sort(), [...alle].sort(), 'jede Nachricht entsteht in einer Aufgabe');

const SD = { K: ['Kündigung'], E: ['Lieferende von LF an NB'], B: ['Lieferbeginn'] };
for (const stand of w.EdiStand.staende()) {
  lade(`${stand}/Berichte/IFTSTA/pruef-ids/_form-meta.js`);
  const iftsta = w.formMeta;
  lade(`${stand}/${A.seite}/pruef-ids/_form-meta.js`);
  w.formMeta = Object.assign({}, w.formMeta, { 21047: iftsta['21047'] });
  // Sequenzdiagramme der Anwendungsübersicht: alle Schritte, die eine Prüf-ID führen
  const schritte = {};
  Object.values(w.prozessketten[stand]).forEach(q => (q.ablaeufe || []).forEach(ab => ab.schritte.forEach(s =>
    (schritte[s.pid] = schritte[s.pid] || []).push({ sd: ab.seq, schritt: s.schritt, von: s.vonRolle, an: s.anRolle }))));
  A.aktionen.forEach(a => a.pids.forEach(pid => {
    if (a.ref || pid === '55016' || pid === '55004' || pid === '55001') return;   // Auslöser stehen als Quelle, nicht als Schritt
    gleich((schritte[pid] || []).some(s => SD[a.teil].includes(s.sd) && s.schritt === a.nr && s.von.startsWith(a.von.slice(0, 2)) && s.an.startsWith(a.an.slice(0, 2))),
      true, `${stand} ${pid}: ${SD[a.teil]}, Schritt ${a.nr}, ${a.von} an ${a.an} laut Anwendungsübersicht`);
  }));
  A.aktionen.forEach(a => a.pids.filter(p => /^55/.test(p)).forEach(p => gleich(!!w.formMeta[p], true, `${stand} ${p} im AHB`)));
  alle.forEach(pid => gleich(!!P.aktionZu(A, pid), true, `${pid}: Aktion in der Zeitleiste`));

  const lage = P.beispiellage(stand, '2026-12-28');
  gleich(P.pruefeLage(lage, A, stand), [], `${stand}: Beispieldaten ohne Einwand`);
  alle.forEach(pid => {
    const z = P.planzeit(A, lage, pid), f = P.frist(A, lage, P.aktionZu(A, pid));
    gleich(P.fristGehalten(f, z) !== false, true, `${stand} ${pid}: Frist ${f && f.text}, gesendet ${z.toISOString()}`);
    const b = A.nachrichten[pid].bezug;
    if (b) gleich(P.planzeit(A, lage, b) < z, true, `${stand} ${pid}: nach ${b}`);
  });

  // Entscheidungsbäume: alle Antworten auf die freien Prüfschritte durchgehen
  const lauf = P.neu(A, stand, lage), codes = w.ebdAntwortcodes[stand].ebds;
  Object.keys(A.ebd).forEach(e => ['fest', 'normal'].forEach(art => Object.keys(A.ebd[e][art]).forEach(nr =>
    gleich(!!w.ebdPfade[stand][e].verzweigungen[nr], true, `${stand} ${e} ${nr}: Prüfschritt vorhanden`))));
  A.aufgaben.filter(a => a.baeume).forEach(a => {
    const erreicht = new Set(), wo = `${stand} ${a.id}`;
    [true, false].forEach(rechtzeitig => [true, false].forEach(frei => ['ja', 'nein', 'A30', 'schweigt'].forEach(lfa => {
      lauf.merkmale = { kuendigung: true, abmeldungRechtzeitig: rechtzeitig, anmeldungRechtzeitig: rechtzeitig, frei, angefragt: !frei,
        lfaSchweigt: lfa === 'schweigt', lfaWiderspruch: lfa === 'nein' || lfa === 'A30', lfaA30: lfa === 'A30' };
      const geh = antworten => {
        const erg = P.pruefe(lauf, a, antworten, false);
        if (!erg.offen) { erreicht.add(erg.code); gleich(P.moeglich(a, erg).some(o => o.codes), true, `${wo}: Option zu ${erg.ebd} ${erg.code || 'ohne Code'}`); return; }
        gleich(erg.offen.nr in A.ebd[erg.offen.ebd].normal, true, `${wo}: übliche Antwort auf ${erg.offen.ebd} ${erg.offen.nr}`);
        [true, false].forEach(v => geh(Object.assign({}, antworten, { [erg.offen.ebd]: Object.assign({}, antworten[erg.offen.ebd], { [erg.offen.nr]: v }) })));
      };
      geh({});
      gleich(P.pruefe(lauf, a, null, true).offen, null, `${wo}: mit den üblichen Antworten vollständig`);
    })));
    gleich([...new Set(a.optionen.flatMap(o => o.codes || []))].sort(), [...erreicht].sort(), `${wo}: genau die erreichbaren Codes`);
    a.optionen.forEach(o => (o.codes || []).filter(Boolean).forEach(c => {
      const ebd = a.baeume.map(b => b.ebd).find(e => codes[e].codes[c]), meta = pid => w.formMeta[pid].beschreibung;
      o.nachrichten.forEach(pid => gleich((codes[ebd].codes[c].cluster === 'Ablehnung') === /Ablehnung/.test(meta(pid)), true, `${wo} ${c}: ${pid} ${meta(pid)}`));
    }));
  });
}

// ---- Ausgangslage: Einwände ----
const gut = P.beispiellage('202610', '2026-12-28'), einwand = aend => P.pruefeLage(Object.assign({}, gut, aend), A, '202610').map(e => e.feld);
gleich(einwand({ anmeldung: '2027-02-01' }), ['anmeldung'], 'Anmeldung am Tag des Lieferbeginns');
const rechtzeitig = tag => P.neu(A, '202610', Object.assign({}, gut, { anmeldung: tag })).merkmale.anmeldungRechtzeitig;
gleich([rechtzeitig('2027-01-28'), rechtzeitig('2027-01-29')], [true, false], 'Vorlauffrist: letzter Tag und ein Tag danach');
const ende = P.fruehesEnde(P.neu(A, '202610', gut));
gleich([ende.von, ende.bis, ende.vorschlag], ['2027-01-19', '2027-01-31', '2027-01-22'], 'früheres Zuordnungsende');
gleich(einwand({ anmeldung: '2027-01-14' }), ['anmeldung'], 'Anmeldung vor der Antwort auf die Abmeldung');
gleich(einwand({ anmeldung: '2027-01-14', mitKuendigung: false }), [], 'ohne Kündigung ist derselbe Tag möglich');
gleich(einwand({ LFA: gut.LFN }), ['LFA'], 'LFA und LFN gleich');
gleich(einwand({ malo: '51238696782' }), ['malo'], 'Prüfziffer der Marktlokation');
gleich(einwand({ bilanzkreis: '11XMUSTER-LFN--9' }), ['bilanzkreis'], 'Prüfzeichen des Bilanzkreises');
gleich(einwand({ nachname: 'A|B' }), ['nachname'], 'Trennzeichen im Namen');
gleich(einwand({ beginn: '' }), ['beginn'], 'fehlendes Datum');
gleich(einwand({ beginn: '2026-07-01', anmeldung: '2026-06-15', kuendigung: '2026-06-10' }), ['beginn'], 'Termine außerhalb des Formatstands');

if (!process.env.KETTE_TZ || fehler) console.log(fehler ? `PROZESSKETTE-ABLAUF: ${fehler} von ${gesamt} FEHLER` : `PROZESSKETTE-ABLAUF: ALLE ${gesamt} TESTS OK`);
process.exit(fehler ? 1 : 0);
