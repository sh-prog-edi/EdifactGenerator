// test_seq_bindung.js — Regression: SG9/SG10-Segmente gehören zu der SEQ, unter der
// sie stehen (Validator), und ohne ihre SEQ entstehen sie nicht (Generator).
//
// Anlass (06.12.2026): conuti 55043/55168/55169 senden CCI+++ZA8/ZA7 mit CAV unter
// SEQ+Z27 — ein Aufbau, den AHB S2.2 (Änd-ID 27313) dort gestrichen hat. Der Validator
// ordnete die Segmente gleichnamigen Instanzen ANDERER SEQ zu und meldete „Pflicht-
// angabe fehlt" statt „unter SEQ+Z27 nicht vorgesehen". Umgekehrt verwarf er ein
// zulässiges „CCI+Z05'" unter SEQ+Z38 (Referenzprofil), weil er es dem Normierten
// Profil unter SEQ+Z08 zuordnete.
// Aufruf: node scripts/test_seq_bindung.js
const path = require('path');
const { ladeGenerator } = require('../_engine/tests/harness');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const ROOT = path.resolve(__dirname, '..');
const G = ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, '202610/Stammdaten/UTILMD/Strom'),
                        { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });
const fehler = (msg, pid) => G.validiere(msg, pid).findings
  .filter(f => f.level === 'FEHLER').map(f => f.msg);
const einfuegen = (msg, nach, neu) => msg.replace(nach + "'", nach + "'" + neu);

// ---- Validator: Segment unter der falschen SEQ --------------------------------
const basis = G.generiere('55628').replace(/\n/g, '');
ok(/SEQ\+Z01\+1'/.test(basis), 'Golden 55628 enthält SEQ+Z01 mit Zeitraum-ID');
ok(fehler(basis, '55628').every(m => !/sieht der AHB/.test(m)), 'Golden 55628 ohne SEQ-Bindungsbefund');

// CCI+Z05++E01 (Normiertes Profil) gehört unter SEQ+Z08, nicht unter SEQ+Z01
const falsch = einfuegen(basis, 'SEQ+Z01+1', "CCI+Z05++E01'");
const f1 = fehler(falsch, '55628');
ok(f1.some(m => /CCI\+Z05\+\+E01: unter SEQ\+Z01 .* nicht vor/.test(m)),
   'CCI+Z05++E01 unter SEQ+Z01 → „unter SEQ+Z01 … nicht vorgesehen"');

// Referenzprofil: CCI+Z05 ohne Verfahren unter SEQ+Z38 ist zulässig (DE7059 ohne Codeliste)
const ref = basis.replace(/UNT\+/, "SEQ+Z38'CCI+Z05'CAV+ABC'UNT+");
ok(!fehler(ref, '55628').some(m => /CCI\+Z05/.test(m)), 'CCI+Z05 unter SEQ+Z38 (Referenzprofil) ohne Befund');

// Derselbe CCI unter SEQ+Z08 (Normiertes Profil) verlangt das Verfahren DE7037
const norm = basis.replace(/UNT\+/, "SEQ+Z08'CCI+Z05'CAV+ABC'UNT+");
ok(fehler(norm, '55628').some(m => /CCI\+Z05: Pflichtangabe DE7037/.test(m)),
   'CCI+Z05 unter SEQ+Z08 (Normiertes Profil) → DE7037 fehlt');

// ---- Generator: keine Gruppensegmente ohne ihre SEQ ---------------------------
for (const pid of ['55639', '55649', '55659']) {
  const m = G.generiere(pid).replace(/\n/g, '');
  const teile = m.split("'");
  const i = teile.findIndex(s => /^SEQ\+Z51/.test(s));
  ok(i < 0 || !/^CCI\+\+\+ZB3/.test(teile[i + 1] || ''),
     `${pid}: kein CCI+++ZB3 (Gruppe SEQ+Z60) unter SEQ+Z51`);
}

console.log(`\n${fails === 0 ? 'ALLE TESTS OK' : fails + ' FEHLER'}`);
process.exit(fails ? 1 : 0);
