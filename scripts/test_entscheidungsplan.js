// test_entscheidungsplan.js — Prozessablauf-Entscheidungsplan (_engine/entscheidungsplan.js, entscheidungsplan.html):
//   - jeder Entscheidungsbaum beider Formatstände: alle Prüfschritte, Antworten und Codes stehen im Plan, kein Kasten und keine
//     Beschriftung überdeckt eine andere, kein Pfeil läuft durch einen fremden Kasten
//   - ganze Kette: alle Aufgaben, jede Mehrdeutigkeit mit Bedingung, Wege und Codes stimmen mit den Ablaufdaten überein
//   - Seite: eingeklappt, folgt dem Lauf, öffnet Entscheidungsbäume, eigenes Fenster bleibt gleichauf, PNG und SVG
//   - das Planfenster nimmt nur Nachrichten des öffnenden Fensters an
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { chromium } = require('playwright');
const wurzel = path.join(__dirname, '..'), ROOT = 'file://' + wurzel + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}
['ebd-pfade.js', 'ebd-antwortcodes.js'].forEach(d => vm.runInThisContext(fs.readFileSync(path.join(wurzel, '_engine/daten', d), 'utf8')));
const E = require('../_engine/entscheidungsplan.js'), P = require('../_engine/prozesskette.js'), A = require('../_engine/daten/ablauf-lieferbeginn.js'), U = require('../_engine/daten/ablauf-einauszug.js'),
  N = require('../_engine/daten/ablauf-neuanlage.js'), Z = require('../_engine/daten/ablauf-lieferende.js'), D = require('../_engine/daten/ablauf-abrechnungsdaten.js'),
  R = require('../_engine/daten/ablauf-netznutzung.js'), S = require('../_engine/daten/ablauf-sperren.js'),
  K = require('../_engine/daten/ablauf-konfigurationen.js'), T = require('../_engine/daten/ablauf-steuerung.js'),
  M = require('../_engine/daten/ablauf-stammdaten.js'), B = require('../_engine/daten/ablauf-bilanzkreistreue.js'), G = require('../_engine/daten/ablauf-geschaeftsdaten.js'),
  EZ = require('../_engine/daten/ablauf-erzeugung.js'), J = require('../_engine/daten/ablauf-neuanlage-erzeugung.js'), H = require('../_engine/daten/ablauf-zuordnung.js'),
  MW = require('../_engine/daten/ablauf-msb-wechsel.js'), ME = require('../_engine/daten/ablauf-msb-ende.js'),
  MA = require('../_engine/daten/ablauf-melo-aenderung.js'), EE = require('../_engine/daten/ablauf-ersteinbau.js'), RA = require('../_engine/daten/ablauf-rechnungsabwicklung.js'), MR = require('../_engine/daten/ablauf-msb-abrechnung.js'),
  ST = require('../_engine/daten/ablauf-stoerung.js'), BF = require('../_engine/daten/ablauf-berechnungsformel.js'),
  VU = require('../_engine/daten/ablauf-werte.js'), VA = require('../_engine/daten/ablauf-werte-anforderung.js'), VR = require('../_engine/daten/ablauf-werte-reklamation.js'),
  T2 = require('../_engine/daten/ablauf-werte-typ2.js');

// Überdeckungen: Kästen und Beschriftungen als Rechtecke, Pfeile als ihre senkrechten Strecken
function ueberdeckt(z) {
  const flaechen = z.lage.knoten.map(k => [k.x - k.w / 2, k.y - k.h / 2, k.x + k.w / 2, k.y + k.h / 2, k.id])
    .concat(...z.lage.kanten.map(e => e.punkte.filter(p => p.schild).map(p => [p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2, e.von + '>' + e.nach])));
  z.lage.knoten.filter(k => k.neben).forEach(k => { const n = k.neben, x = k.x + k.w / 2, r = n.b.x - n.b.w / 2;
    flaechen.push([x + 1, k.y - 4 - n.text.length * 16, r - 1, k.y, k.id + '>' + n.b.id]); });
  const strecken = [].concat(...z.lage.kanten.map(e => e.punkte.filter(p => !p.schild).map(p => [p.x, p.oben, p.x, p.unten, e.von + '>' + e.nach])));
  const treffer = [], schneidet = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
  flaechen.sort((a, b) => a[1] - b[1]);
  flaechen.forEach((a, i) => { for (let j = i + 1; j < flaechen.length && flaechen[j][1] < a[3]; j++) if (schneidet(a, flaechen[j])) treffer.push(a[4] + ' / ' + flaechen[j][4]); });
  strecken.forEach(s => flaechen.forEach(f => { if (s[0] > f[0] && s[0] < f[2] && s[1] < f[3] - 0.5 && f[1] < s[3] - 0.5) treffer.push(s[4] + ' durch ' + f[4]); }));
  return treffer;
}

for (const stand of ['202604', '202610']) {
  let schritte = 0;
  for (const [ebd, daten] of Object.entries(ebdPfade[stand])) {
    const codes = (ebdAntwortcodes[stand].ebds[ebd] || {}).codes, plan = E.baum(daten, codes, null), z = E.zeichne(plan, { fest: true, titel: ebd }), wo = `${stand} ${ebd}`;
    const nr = plan.knoten.filter(k => k.nr).map(k => k.nr);
    schritte += nr.length;
    gleich(nr.slice().sort(), Object.keys(daten.schritte).sort(), `${wo}: alle Prüfschritte`);
    // Jede Antwort führt im Plan dorthin, wohin sie im Baum führt, mit ihrem Code
    const soll = [], ist = [];
    Object.entries(daten.verzweigungen).forEach(([n, l]) => l.forEach(([a, ziel, code]) => soll.push([n, a ? 'ja' : 'nein', daten.schritte[ziel] === undefined ? '' : ziel, code].join('|'))));
    plan.kanten.filter(e => e.von !== 'start').forEach(e => {
      const b = plan.knoten.find(k => k.id === e.nach), rueck = b.art === 'zurueck';
      const c = (e.text.slice(1).join('') || b.kopf || '').split(' oder ');
      c.forEach(x => ist.push([e.von, e.text[0], b.nr || (rueck ? b.text.replace('zurück zu ', '') : ''), x].join('|')));
    });
    gleich(ist.sort(), soll.sort(), `${wo}: Antworten, Ziele und Codes`);
    gleich(ueberdeckt(z).slice(0, 3), [], `${wo}: nichts überdeckt`);
    gleich(/NaN|undefined|Infinity|var\(/.test(z.svg), false, `${wo}: Bild vollständig, ohne Farben der Seite`);
  }
  gleich(schritte > 2000, true, `${stand}: Umfang ${schritte}`);

  // ---- Ganze Kette, alle Ausgangslagen ----
  for (const mitKuendigung of [true, false]) for (const mitLFZ of [true, false]) for (const spaet of [false, true]) {
    const lage = Object.assign(P.beispiellage(stand, '2026-12-28', A), { mitKuendigung, mitLFZ }), wo = `${stand} Kündigung ${mitKuendigung}, LFZ ${mitLFZ}, spät ${spaet}`;
    if (spaet) lage.anmeldung = require('../_engine/fristen.js').werktag(lage.beginn, -1);
    const g = P.ablaufgraph(P.neu(A, stand, lage)), ids = g.knoten.filter(k => k.aufgabe).map(k => k.id);
    const nie = [].concat(mitKuendigung ? [] : ['kuendigen', 'kuendigungAntwort', 'nachAblehnung'], spaet ? ['anfrageAntwort', 'beenden', 'aufheben', 'stammdaten', 'rueckmelden', 'bearbeitungsstand'] : mitLFZ ? [] : ['aufheben']);
    gleich(A.aufgaben.map(a => a.id).filter(id => !ids.includes(id)), A.aufgaben.map(a => a.id).filter(id => nie.includes(id)), `${wo}: Aufgaben`);
    g.kanten.forEach(k => {
      const gleiche = g.kanten.filter(x => x.von === k.von && x.option === k.option);
      gleich(new Set(gleiche.map(x => x.wenn)).size, gleiche.length, `${wo} ${k.von} ${k.option.id}: Bedingung je Ziel`);
      gleich(k.codes.every(c => !k.option.codes || k.option.codes.includes(c)), true, `${wo} ${k.von} ${k.option.id}: Codes`);
    });
    gleich(g.knoten.filter(k => k.schluss && g.kanten.some(e => e.von === k.id)), [], `${wo}: Schluss ohne Folge`);
    gleich(g.knoten.filter(k => k.aufgabe && !g.kanten.some(e => e.von === k.id)).map(k => k.id), [], `${wo}: jede Aufgabe geht weiter`);
    gleich(ueberdeckt(E.zeichne(E.kette(g), {})).slice(0, 3), [], `${wo}: nichts überdeckt`);
  }
  // Ein- und Auszug: dieselben Regeln für jeden Fall; an der Stelle des LFA steht je nach Weg der E/G
  for (const fall of U.faelle) for (const spaet of [false, true]) {
    const lage = P.beispiellage(stand, '2026-12-28', U, fall.id), wo = `${stand} ${fall.id}, spät ${spaet}`, F = require('../_engine/fristen.js');
    if (spaet) { lage.abmeldung = F.werktag(lage.auszug, -1); lage.anmeldung = F.werktag(lage.beginn, -1); }
    const g = P.ablaufgraph(P.neu(U, stand, lage)), rollen = Object.fromEntries(g.knoten.filter(k => k.rollen).map(k => [k.id, k.rollen.join()]));
    g.kanten.forEach(k => {
      const gleiche = g.kanten.filter(x => x.von === k.von && x.option === k.option);
      gleich([new Set(gleiche.map(x => x.wenn)).size, gleiche.length > 1 && !k.wenn], [gleiche.length, false], `${wo} ${k.von} ${k.option.id}: Bedingung je Ziel`);
    });
    gleich(g.knoten.filter(k => k.schluss ? g.kanten.some(e => e.von === k.id) : !g.kanten.some(e => e.von === k.id)).map(k => k.id), [], `${wo}: Aufgaben gehen weiter, Schlüsse nicht`);
    gleich(rollen.anfrageAntwort, spaet || fall.id === 'nurAuszug' ? undefined : fall.id === 'spaeter' ? 'LFA,EG' : 'LFA', `${wo}: wer die Anfrage beantwortet`);
    gleich([!!rollen.ankuendigenVorher, !!rollen.ankuendigen], spaet ? [false, false] : [['spaeter', 'nurAuszug'].includes(fall.id), fall.id !== 'nurAuszug'], `${wo}: E/G vor und nach dem Einzug`);
    gleich(ueberdeckt(E.zeichne(E.kette(g), {})).slice(0, 3), [], `${wo}: nichts überdeckt`);
  }
  // Übrige Abläufe: Aufgaben je Ausgangslage
  const KM = ['nbBestellt', 'msbPruefen'], KL = ['lfBestelltMsb', 'msbPruefenLf'], KW = ['wPruefen', 'wUmsetzen', 'gesamt', 'gesamtNein'];
  const EG = ['ankuendigen', 'egAntwort', 'egZuordnen'], NACH = ['stammdaten', 'rueckmelden', 'bearbeitungsstand'];
  const LE = ['endeAnkuendigen', 'antworten', 'beenden'], DN = ['netzDaten', 'netzMelden', 'netzStand'], DB = ['bilanzDaten', 'bilanzMelden', 'bilanzStand'], SA = ['auftrag', 'auftragPruefen', 'anfragen', 'anfragePruefen', 'ablehnungPruefen'], RG = ['rechnung', 'rechnungPruefen', 'nichtzahlung', 'erneutPruefen'], DU = ['bilanzDaten', 'bilanzMelden', 'uenbMelden', 'bilanzStand', 'uenbStand'];
  const SD = (v, ...r) => [`aendern_${v}`, ...r.flatMap(x => [`rueck_${v}_${x}`, `stand_${v}_${x}`])];
  const WK = ['kuendigen', 'kuendigungAntwort', 'nachAblehnung'], WA = ['abmelden', 'abmeldungPruefen'], WB = ['anmelden', 'anmeldungPruefen'], WW = ['anzeigen', 'anzeigePruefen'], WU = ['anfragen', 'anbieten', 'bestellen', 'bestellungPruefen'], WE = ['melden', 'zuordnen', 'scheitern', 'fristablauf', 'stammdaten', 'rueckmelden', 'bearbeitungsstand'];
  const RE = (t, ...mehr) => ['rechnung' + t, 'pruefen' + t, 'nichtzahlung' + t, ...mehr, 'nachZahlung' + t, 'stornoPruefen' + t, 'neueRechnung' + t, 'neuePruefen' + t];
  const EN = ['nachfolger', 'verpflichtungAntwort', 'verpflichten', 'weiterAntwort', 'verlaengern', 'verlaengerungAntwort', 'auffordern'], EV = ['uebernehmen', 'informieren'];
  for (const [A, fall, soll, mehr] of [[N, 'sofort', ['anmelden', 'pruefen', ...NACH, ...EG]], [N, 'spaeter', ['anmelden', 'pruefen', 'pruefenTaeglich', ...NACH, ...EG]],
    [N, 'nichtGefunden', ['anmelden', 'pruefen', 'pruefenTaeglich']], [N, 'ohneLieferant', EG], [Z, 'stilllegung', [...LE, 'beendenMsb']],
    [Z, 'stilllegungKuenftig', [...LE, 'aufhebenLfz', 'beendenMsb', 'aufhebenMsbz']], [Z, 'ermaechtigung', [...LE, ...EG]], [Z, 'zeitreihentyp', [...LE, ...EG]],
    [D, 'modul1', ['bestellen', 'bestellungPruefen', ...DN]], [D, 'verbrauch', ['bestellen', 'bestellungPruefen', ...DB]], [D, 'nbBk', DB], [D, 'clearingBk', [D.aufgaben[1].id, 'schiefstandPruefen', ...DB]], [D, 'uenb', [D.aufgaben.find(a => a.rolle === 'UENB').id, 'uenbPruefen', ...DU]],
    [R, 'turnus', ['lieferschein', 'lieferscheinPruefen', 'lieferscheinReklamation', ...RG]], [R, 'monat', ['werte', 'lieferschein', 'lieferscheinPruefen', 'lieferscheinReklamation', ...RG]], [R, 'abschlag', RG],
    [R, 'preis', ['lieferschein', 'lieferscheinPruefen', 'lieferscheinReklamation', ...RG, 'nachZahlung', 'stornoPruefen', 'neueRechnung', 'neueRechnungPruefen']],
    [R, 'menge', ['lieferschein', 'lieferscheinPruefen', 'lieferscheinReklamation', 'neuenLieferscheinPruefen', ...RG, 'nachZahlung', 'stornoPruefen', 'lieferscheinKorrektur', 'neueRechnung', 'neueRechnungPruefen']],
    [S, 'sperren', [...SA, 'sperrErgebnis']], [S, 'danach', [...SA, 'sperrErgebnis', 'entsperrAuftragDanach', 'entsperrPruefenDanach', 'entsperrErgebnis']], [S, 'storno', [...SA, 'stornieren', 'stornoPruefen']],
    [S, 'entsperren', ['entsperrAuftrag', 'entsperrPruefen', 'entsperrErgebnis']], [S, 'lieferbeginn', ['informieren', 'lieferbeginnErgebnis']],
    [K, 'prognose', ['lfBestellt', 'nbPruefen', ...KM, 'nbMitteilung', ...KW, 'nbAntwort']], [K, 'nbzeit', ['lfBestellt', 'nbPruefen', ...KM, 'nbMitteilung', 'gesamt', 'nbAntwort']], [K, 'nbselbst', [...KM, ...KW]], [K, 'lfzeit', [...KL, ...KW]], [K, 'lfzeitWeg', [...KL, 'gesamt']],
    [K, 'msbEnde', [...KL, ...KW, 'msbBeendet', 'wBeendigungPruefen']], [K, 'weitererEnde', [...KL, ...KW, 'wBeendet', 'endePruefen', 'wEndeAntwort']],
    [T, 'bestellen', ['bestellen', 'bestellungPruefen', 'einrichten']], [T, 'angebot', ['anfragen', 'anfragePruefen', 'angebotPruefen', 'bestellungPruefen', 'einrichten']], [T, 'nb', ['bestellenNb', 'bestellungPruefenNb', 'einrichtenNb']],
    [T, 'reklamation', ['bestellen', 'bestellungPruefen', 'einrichten', 'reklamieren', 'reklamationPruefen']], [T, 'beenden', ['bestellen', 'bestellungPruefen', 'einrichten', 'beenden', 'endePruefen']], [T, 'msbEnde', ['bestellen', 'bestellungPruefen', 'einrichten', 'msbBeendet']],
    [M, 'msb', SD('N', 'LFN', 'MSB', 'UENB')], [M, 'anschrift', ['bestellen_N_LFN', 'pruefen_N_LFN', 'aendern_N', 'rueck_N_LFN']], [M, 'kunde', SD('L', 'NB', 'MSB')], [M, 'kundeNb', ['bestellen_L_NB', 'pruefen_L_NB', 'aendern_L', 'rueck_L_NB', 'rueck_L_MSB', 'stand_L_MSB']],
    [M, 'zaehler', SD('M', 'NB', 'LFN', 'WMSB')], [M, 'obis', SD('M', 'NB', 'LFN', 'WMSB', 'UENB')],
    [B, 'bilanzkreis', ['senden', 'melden', 'stand']], [B, 'stilllegung', ['senden', 'melden']], [G, 'stammLf', ['anfragenLf', 'pruefenLf']], [G, 'stammMsb', ['anfragenMsb', 'pruefenMsb']], [G, 'smgw', ['anfragenGas', 'pruefenGas']], [G, 'lastgang', ['anfragenWerte', 'pruefenWerte']],
    [EZ, 'praemie', ['kuendigen', 'kuendigungAntwort', 'nachAblehnung', 'abmelden', 'abmeldungAntwort', 'anmelden', 'anfragen', 'anfrageAntwort', 'anmeldungAntwort', 'beenden', ...NACH]], [EZ, 'einspeise', ['anmelden', 'anfragen', 'anfrageAntwort', 'anmeldungAntwort', 'beenden', ...NACH]],
    [J, 'sofort', ['anmelden', 'pruefen', ...NACH]], [J, 'nichtGefunden', ['anmelden', 'pruefen', 'pruefenTaeglich']], [H, 'rest', ['ankuendigen1', 'antworten1', 'zuordnen1']], [H, 'mitPflicht', ['ankuendigen2', 'antworten2', 'zuordnen2', 'beenden2']],
    [MW, 'wechsel', [...WK, ...WA, ...WB, ...WW, 'wechseln', ...WE]], [MW, 'uebernahme', [...WK, ...WA, ...WB, ...WU, 'ablesen', ...WE]], [MW, 'beides', [...WK, ...WA, ...WB, ...WW, ...WU, 'wechseln', ...WE]], [MW, 'einzug', [...WA, ...WB, ...WW, 'wechseln', ...WE]], [MW, 'erstmalig', [...WB, ...WE.slice(0, -1)]], [MW, 'rollout', [...WB, ...WW, 'wechseln', ...WE]],
    [ME, 'vertragsende', [...WA, ...EN, ...WW, 'wechseln', ...EV]], [ME, 'vertragsende', [...WA, ...EN, ...WW, ...WU, 'wechseln', ...EV], { geraete: 'beides' }], [ME, 'auszug', [...WA, ...EN, ...WU, 'ablesen', ...EV]], [ME, 'stilllegung', WA], [ME, 'aufhebung', WA],
    [MA, 'nbWandler', ['beauftragenN', 'pruefenN', 'durchfuehrenN']], [MA, 'lfIms', ['beauftragenL', 'pruefenL', 'durchfuehrenL']], [MA, 'spaet', ['beauftragenN', 'pruefenN']],
    [EE, 'wmsb', ['ankuendigenMsb', 'schutzPruefen', 'ankuendigen', 'einbauMsb', 'uebernehmen']], [EE, 'ims', ['ankuendigen', 'einbauGmsb']], [EE, 'mme', ['ankuendigenMme', 'lfWechsel']],
    [RA, 'angebot', ['anbieten', 'angebotPruefen']], [RA, 'geaendert', ['anbieten', 'angebotPruefen', 'beendenMsb', 'beendenMsbPruefen']], [RA, 'anfrage', ['anfragen', 'anfragePruefen', 'angebotPruefenF']], [RA, 'msbEnde', ['anbieten', 'angebotPruefen', 'beendenMsb', 'beendenMsbPruefen']],
    [RA, 'lfEnde', ['anfragen', 'anfragePruefen', 'angebotPruefenF', 'beendenLf', 'beendenLfPruefen']],
    [MR, 'lf', ['preisblattL', ...RE('L').slice(0, 3)]], [MR, 'lfPreis', ['preisblattL', ...RE('L')]], [MR, 'individuell', RE('L').slice(0, 3)], [MR, 'nb', ['preisblattN', ...RE('N', 'erneutN').slice(0, 4)]], [MR, 'nbPreis', ['preisblattN', ...RE('N', 'erneutN')]], [MR, 'kauf', RE('D').slice(0, 3)], [MR, 'kauf', RE('D'), { fehler: 'preis' }], ...['esa', 'esaEinmalig'].map(f => [MR, f, RE('E', 'erneutE').slice(0, 4)]), [MR, 'esaPreis', RE('E', 'erneutE')],
    ...['lf', 'nb', 'msbm'].map(f => [ST, f, ['melden', 'pruefen', 'informieren', 'beheben', 'ergebnisWeiter']]), [ST, 'kunde', ['pruefen', 'informieren', 'beheben', 'ergebnisWeiter']], [ST, 'selbst', ['pruefen', 'informieren', 'beheben', 'ergebnisWeiter']],
    ...['aenderung', 'eine', 'msb'].map(f => [BF, f, ['senden', 'pruefen', 'klaeren', 'erneutPruefen']]), [BF, 'lf', ['senden']], [BF, 'bilateral', ['senden', 'pruefen']],
    [VU, 'turnus', ['malo']], [VU, 'lf', ['ablesenL', 'nachsehenL', 'malo']], [VU, 'nb', ['ablesenN', 'nachsehenN', 'melo', 'malo']], [VU, 'tag', ['malo', 'maloEnde']], [VU, 'tagGetrennt', ['melo', 'malo', 'meloEnde', 'maloEnde']], ...['monat', 'beginn', 'ende'].map(f => [VU, f, ['malo']]),
    [VA, 'nb', ['anfordernN', 'pruefen', 'malo']], [VA, 'nbZwei', ['anfordernN', 'pruefen', 'liefern', 'weitergeben', 'malo']], [VA, 'lf', ['anfordernL', 'pruefen', 'malo']], [VA, 'lfZwei', ['anfordernL', 'pruefen', 'liefern', 'weitergeben', 'malo']], [VA, 'msbm', ['anfordernM', 'liefern', 'malo']],
    [VR, 'lf', ['reklamierenL', 'pruefen', 'malo']], [VR, 'uenb', ['reklamierenU', 'pruefen', 'malo']], ...['nb', 'gang'].map(f => [VR, f, ['reklamierenN', 'pruefen', 'melo', 'weitergeben', 'malo']]), [VR, 'msbm', ['reklamierenM', 'melo', 'malo']], [VR, 'msb', ['melo', 'malo']],
    ...[['abo', 'liefern'], ['einmalig', 'liefern'], ['smgw'], ['storno', 'stornieren', 'stornoPruefen', 'liefern'], ['esa', 'liefern', 'beenden', 'beendigungPruefen'], ['msb', 'liefern', 'msbBeendet']].map(([f, ...x]) => [T2, f, ['anfragen', 'anfragePruefen', 'bestellen', 'bestellungPruefen', ...x]]), ...['nb', 'lf'].map(f => [T2, f, ['typ2']])]) {
    const g = P.ablaufgraph(P.neu(A, stand, Object.assign(P.beispiellage(stand, '2026-12-28', A, fall), mehr))), wo = `${stand} ${A.titel} ${fall}`, ids = g.knoten.filter(k => k.aufgabe).map(k => k.id);
    gleich(A.aufgaben.map(a => a.id).filter(id => ids.includes(id)), soll, `${wo}: Aufgaben`);
    g.kanten.forEach(k => { const gleiche = g.kanten.filter(x => x.von === k.von && x.option === k.option);
      gleich([new Set(gleiche.map(x => x.wenn)).size, gleiche.length > 1 && !k.wenn], [gleiche.length, false], `${wo} ${k.von} ${k.option.id}: Bedingung je Ziel`); });
    gleich(g.knoten.filter(k => k.schluss ? g.kanten.some(e => e.von === k.id) : !g.kanten.some(e => e.von === k.id)).map(k => k.id), [], `${wo}: Aufgaben gehen weiter, Schlüsse nicht`);
    gleich(ueberdeckt(E.zeichne(E.kette(g), {})).slice(0, 3), [], `${wo}: nichts überdeckt`);
  }
}

(async () => {
  const browser = await chromium.launch(), kontext = await browser.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: 'Europe/Berlin' });
  const beobachte = (s, wo) => { s.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', wo)); s.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', wo); }); };
  const lies = s => s.evaluate(() => { const l = q => [...document.querySelectorAll('.planrahmen .k' + q)].map(k => k.dataset.knoten); return { jetzt: l('.aktuell'), fertig: l('.fertig'), fern: l('.fern') }; });
  for (const stand of ['202604', '202610']) {
    const p = await kontext.newPage(); beobachte(p, stand);
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}`); await p.waitForSelector('[data-weg]');
    gleich(await p.evaluate(() => [document.getElementById('plan').open, !!document.querySelector('.planrahmen')]), [false, false], `${stand}: eingeklappt`);
    await p.click('#plan summary'); await p.waitForSelector('.planrahmen svg');
    gleich((await lies(p)).jetzt, ['kuendigen'], `${stand}: erster Schritt`);
    const [w] = await Promise.all([kontext.waitForEvent('page'), p.click('#planFenster')]); beobachte(w, stand + ' Fenster');
    await w.waitForFunction(() => /^Folgt/.test(document.getElementById('lage').textContent));

    // Weg mit Widerspruch Schritt für Schritt: Plan, Fenster und Lauf bleiben gleichauf
    await p.click('[data-brille="ALLE"]');
    const optionen = ['senden', 'ja', 'nein', 'senden', 'senden', 'nein'];
    for (const o of optionen) {
      const vorher = await p.evaluate(() => P.naechste(lauf).id);
      if (vorher === 'anfrageAntwort') await p.evaluate(() => { pruefung = { E_0624: { 20: true, 70: false, 90: true } }; zeige(); });
      await p.click(`.aufgabe [data-aufgabe="${vorher}"][data-option="${o}"]`);
      await p.waitForFunction(id => !beschaeftigt && (P.naechste(lauf) || {}).id !== id, vorher);
      const soll = await p.evaluate(() => [P.naechste(lauf).id, lauf.entscheidungen.map(e => e.aufgabe)]), ist = await lies(p);
      gleich([ist.jetzt, ist.fertig.filter(x => x !== 'start').sort()], [[soll[0]], soll[1].sort()], `${stand}: Plan nach ${vorher}`);
      await w.waitForFunction(id => (document.querySelector('.planrahmen [data-aktuell]') || { dataset: {} }).dataset.knoten === id, soll[0], { timeout: 3000 }).catch(() => {});
      gleich(await lies(w), ist, `${stand}: Fenster nach ${vorher}`);
    }
    // Nach dem Widerspruch bleibt nur die Ablehnung mit A50; die Stammdaten sind nicht mehr erreichbar
    const rest = await p.evaluate(() => P.ablaufgraph(lauf).kanten.filter(k => k.von === 'anmeldungAntwort' && !k.stand).map(k => [k.option.id, k.codes]));
    gleich(rest, [['nein', ['A50']]], `${stand}: verbleibende Antwort`);
    gleich((await lies(p)).fern.includes('stammdaten'), true, `${stand}: Stammdaten blass`);

    // Entscheidungsbaum aus der Kette: beantwortete Prüfschritte, nur mit der Brille des Prüfenden
    await p.click('.planrahmen [data-knoten="anfrageAntwort"]');
    gleich(await p.$eval('.planleiste select', s => s.value), 'E_0624', `${stand}: Klick öffnet den Baum`);
    gleich((await lies(p)).fertig.filter(x => /^\d+$/.test(x)), await p.evaluate(() => lauf.entscheidungen.find(e => e.aufgabe === 'anfrageAntwort').schritte.map(s => s.nr)), `${stand}: Weg durch E_0624`);
    await p.click('[data-brille="LFN"]');
    gleich((await lies(p)).fertig, [], `${stand}: Prüfweg des LFA für den LFN verdeckt`);

    // Fremde Nachricht: Das Fenster hört nur auf das öffnende Fenster
    await w.evaluate(() => { window.postMessage({ edigenPlan: 'lauf', stand: '<b>', lage: {}, entscheidungen: [], brille: 'fremd' }, '*'); return new Promise(r => setTimeout(r, 100)); });
    gleich(await w.textContent('#lage'), 'Folgt der Prozesskette im anderen Fenster, Brille LFN.', `${stand}: fremde Nachricht bleibt ohne Wirkung`);

    // Speichern
    for (const art of ['svg', 'png']) {
      const [d] = await Promise.all([w.waitForEvent('download'), w.click(`[data-was="${art}"]`)]), b = fs.readFileSync(await d.path());
      gleich(d.suggestedFilename(), `Entscheidungsplan_lieferbeginn_${stand}.${art}`, `${stand}: Dateiname`);
      if (art === 'png') gleich([b.toString('latin1', 1, 4), b.readUInt32BE(16) > 1500], ['PNG', true], `${stand}: PNG`);
      else gleich(await w.evaluate(t => { const x = new DOMParser().parseFromString(t, 'image/svg+xml'); return [!!x.querySelector('parsererror'), x.querySelectorAll('.k').length > 10, /var\(|data-ebd="/.test(t)]; }, b.toString('utf8')), [false, true, false], `${stand}: SVG`);
    }
    await p.reload();
    await w.waitForFunction(() => /letzten Stand/.test(document.getElementById('lage').textContent), null, { timeout: 3000 }).catch(() => {});
    gleich(/letzten Stand/.test(await w.textContent('#lage')), true, `${stand}: Hinweis nach dem Neuladen der Prozesskette`);
    await w.close(); await p.close();

    // Ein- und Auszug: Plan im Fenster übernimmt den Anwendungsfall, Kästen nennen den E/G
    const u = await kontext.newPage(); beobachte(u, stand + ' Umzug');
    await u.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=einauszug`); await u.waitForSelector('[data-weg]');
    await u.click('[data-fall="spaeter"]');
    const [uf] = await Promise.all([kontext.waitForEvent('page'), u.click('#planFenster')]); beobachte(uf, stand + ' Umzug Fenster');
    await uf.waitForFunction(() => /^Folgt/.test(document.getElementById('lage').textContent));
    gleich([(await lies(uf)).jetzt, await uf.$eval('#kette', x => x.value), await uf.$eval('#fall', x => x.disabled)], [['abmelden'], 'einauszug', true], `${stand}: Fenster zeigt den Umzug`);
    gleich(/LFA oder E\/G/.test(await uf.textContent('.planrahmen [data-knoten="anfrageAntwort"]')), true, `${stand}: LFA oder E/G`);
    await uf.close(); await u.close();

    // Seite für sich: alle Entscheidungsbäume zur Auswahl
    const s = await kontext.newPage(); beobachte(s, stand + ' allein');
    await s.goto(`${ROOT}entscheidungsplan.html?stand=${stand}&plan=E_0407`); await s.waitForSelector('.planrahmen svg');
    gleich(await s.$$eval('.planleiste option', o => o.length), Object.keys(ebdPfade[stand]).length + 1, `${stand}: Auswahl vollständig`);
    gleich(await s.$eval('.planleiste select', x => x.value), 'E_0407', `${stand}: Plan aus der Adresse`);
    await s.goto(`${ROOT}entscheidungsplan.html?stand=${stand}&plan=%3Cimg%20src=x%3E`); await s.waitForSelector('.planrahmen svg');
    gleich([await s.$eval('.planleiste select', x => x.value), (await lies(s)).jetzt], ['kette', []], `${stand}: unbekannter Plan`);
    await s.close();
  }
  await browser.close();
  console.log(fehler ? `ENTSCHEIDUNGSPLAN: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `ENTSCHEIDUNGSPLAN: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
