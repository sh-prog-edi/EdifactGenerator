// kette_verlaeufe.js — für die Browser-Tests der Prozesskette: spielt auf der geöffneten Seite jeden Verlauf der Ausgangslage durch
// (jede Option mit jedem Antwortcode, den die Prüfschritte ergeben) und sammelt Mängel: Fehler im Validator, versäumte Fristen,
// offene Aktionen, fehlende Gründe und Texte.
//   verlaeufe(seite, luecke, einmal) -> { verlaeufe, maengel, codes }
//   einmal: Führen mehrere Antwortcodes zum selben Stand (Merkmale und Nachrichten), geht es dort nur einmal weiter.
//   luecke(m): Bleibt die Marktlokation bei diesen Merkmalen ohne Lieferanten? Dann muss der Schluss eine Ablehnung nennen.
'use strict';
const alle = async einmal => {
  const staende = new Set();
  const maengel = new Set(), codes = new Set(), enden = {}; let verlaeufe = 0;
  const geh = async lf => {
    const stand = JSON.stringify([lf.merkmale, lf.nachrichten.map(n => n.pid)]);
    if (einmal && staende.has(stand)) return;
    staende.add(stand);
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
      else enden[JSON.stringify([lf.merkmale, P.schluss(lf).titel])] = wie;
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
      neu.forEach(n => { if (n.code) codes.add(n.pid + n.code); if (n.pruefung.res.zusammenfassung.fehler) maengel.add(`${n.pid} ${n.code}: Fehler im Validator`);
        // Der Antwortcode der Nachricht ist der aus den Prüfschritten, mit demselben Entscheidungsbaum
        const verweis = (((window.ebdAntwortcodes[STAND] || {}).ebds || {})[n.ebd] || {}).verweistAuf;
        if (n.code && n.ebd && o.codes && /E_\d{4}/.test(n.text) && ![n.ebd, verweis].some(x => n.text.includes(`${n.code}:${x}`) || n.text.includes(`${n.code}+${x}`))) maengel.add(`${n.pid}: nennt nicht ${n.code} aus ${n.ebd}`); });
      await geh(k);
    }
  };
  await geh(P.neu(A, STAND, lauf.lage));
  return { verlaeufe, maengel: [...maengel], enden, codes: [...codes].sort() };
};
module.exports = async (seite, luecke, einmal) => {
  const r = await seite.evaluate(alle, !!einmal);
  Object.entries(r.enden).forEach(([k, wie]) => { const [m, titel] = JSON.parse(k); if (luecke(m) && !/abgelehnt/.test(titel)) r.maengel.push(`Lücke ohne Hinweis nach ${wie}`); });
  r.maengel = r.maengel.slice(0, 5);
  return r;
};
