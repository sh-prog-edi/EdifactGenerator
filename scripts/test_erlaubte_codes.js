// test_erlaubte_codes.js — zulässige Codes der Codelisten je Prüf-ID.
//
//  - Daten (_engine/daten/erlaubte-codes.js), beide Formatstände: jede Regel passt zu einem Datenelement der
//    Formular-Meta, jede Menge und jeder Beleg ist vorhanden.
//  - Validator: Fehler bei einem Code, den das AHB der Prüf-ID nicht zulässt; nur Hinweis, wenn
//    die Bedingung zum Teil offen ist; Platzhalter der Codelisten; Befristung; Schreibweise
//    ohne Leerzeichen; mehrere Instanzen mit gleichem Qualifier.
'use strict';
const path = require('path');
const V = require('../_engine/ahb-validator.js');
const E = require('../_engine/daten/erlaubte-codes.js');
const REG = require('../_engine/daten/validator-registry.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const STAND = '202610';
const D = E[STAND];
const ladeMeta = stand => {
  const meta = {};
  REG.filter(r => r.stand === stand).forEach(r => {
    const m = require(path.join('..', r.metaPfad));
    r.pruefis.forEach(p => { meta[p] = m[p]; });
  });
  return meta;
};
const metaJe = { 202604: ladeMeta('202604'), 202610: ladeMeta('202610') };
const meta = metaJe[STAND];

// ---- Daten ---------------------------------------------------------------
for (const [stand, mindestens] of [['202604', 100], ['202610', 200]]) {
const D = E[stand], meta = metaJe[stand];
let ohneInstanz = 0, ohneMenge = 0, ohneBeleg = 0, n = 0;
for (const [p, regeln] of Object.entries(D.pruefis)) for (const r of regeln) {
  n++;
  if (!((meta[p] || {}).instanzen || []).some(i => i.seg === r.seg && i.des.some(d => d.de === r.de && d.expr === r.expr)))
    { ohneInstanz++; console.log('   ohne Datenelement:', p, r.seg, r.de, r.expr); }
  if (!Array.isArray(D.mengen[r.menge])) ohneMenge++;
  if (!r.beleg.length || r.beleg.some(b => !D.listen[b[1]] || !r.expr.includes(`[${b[0]}]`))) ohneBeleg++;
}
ok(n > mindestens && !ohneInstanz, `${stand}: ${n} Regeln, jede passt zu einem Datenelement der Formular-Meta`);
ok(!ohneMenge && !ohneBeleg, stand + ': jede Regel mit Codemenge und Beleg');
ok(!D.mengen.some(m => m.some(c => /\s/.test(c))), stand + ': Codes ohne Leerzeichen (9990001000053, nicht „9990001 00005 3“)');
}

// ---- Validator -----------------------------------------------------------
const zeilen = (pruefi, segs, vergabe, stand = STAND) => {
  const e = REG.find(r => r.stand === stand && r.pruefis.includes(pruefi));
  const msg = [`UNB+UNOC:3+9900000000001:500+9900000000002:${vergabe || '500'}+261214:0800+REF'`, `UNH+1+${e.unh}'`,
    ...segs, `UNT+${segs.length + 2}+1'`, "UNZ+1+REF'"].join('');
  const r = V.validiere(V.parse(msg), { meta: metaJe[stand][pruefi], pruefi, stand, format: e.format, erlaubteCodes: E[stand] });
  return r.zeilen.filter(z => ['LIN', 'PIA'].includes(z.tag));
};
const alles = (feld, z) => z.flatMap(x => x[feld]).filter(t => ['EG-C07', 'EG-C08', 'EG-C09'].includes(V.befundId(t).id));
const F = (p, s, v, st) => alles('meldungen', zeilen(p, s, v, st));
const H = (p, s, v, st) => alles('hinweise', zeilen(p, s, v, st));
const kennung = t => V.befundId(t[0] || '').id;

const lin = c => [`LIN+1++${c}:Z01'`];
ok(F('31002', lin('9990001000615')).length === 0, 'INVOIC 31002: Artikelnummer der Prüf-ID zulässig');
const falsch = F('31002', lin('9990001000764'));
ok(falsch.length === 1 && kennung(falsch) === 'EG-C07' && /\[67\] Codeliste der Artikelnummern und Artikel-ID 5\.6, Kap\. 2/.test(falsch[0]),
   'INVOIC 31002: Artikelnummer der MMM-Rechnung (31005) — Fehler mit Beleg');
ok(F('31005', lin('9990001000764')).length === 0, 'INVOIC 31005: dieselbe Artikelnummer zulässig');
ok(F('31002', lin('1-01-1-001')).length === 0 && F('31002', lin('9-99-9-999')).length === 1,
   'INVOIC 31002: Artikel-ID der Codeliste zulässig, unbekannte nicht');
const falsch04 = F('31002', lin('9990001000764'), '500', '202604');
ok(F('31002', lin('9990001000615'), '500', '202604').length === 0 && falsch04.length === 1 && kennung(falsch04) === 'EG-C07',
   '202604, INVOIC 31002: Artikelnummer zulässig bzw. Fehler');

// Bildungsvorschrift der Artikel-ID
ok(F('31002', lin('1-08-1-09162000-03')).length === 0, 'Artikel-ID mit Gemeindeschlüssel und Kundengruppe zulässig');
ok(F('31002', lin('1-08-1-9162000-03')).length === 1 && F('31002', lin('1-08-1-09162000-04')).length === 1,
   'Gemeindeschlüssel 7-stellig bzw. Kundengruppe 04: Fehler');
ok(F('31009', lin('9991000000044-01')).length === 0, 'INVOIC 31009: Messprodukt-Code mit Merkmal 01 zulässig');

// Alternativen mit und ohne Codeliste (Fachaudit 3, F3-30)
ok(F('27002', lin('4-02-0-001')).length === 0 && F('27002', lin('9991000003030-01')).length === 0 && F('27002', lin('9-99-9-999')).length === 1,
   'PRICAT 27002: Artikel-ID außerhalb der Kapitel für den Messstellenbetrieb — Fehler');
ok(E['202610'].pruefis['55218'].some(r => (r.formate || []).includes('n1-n2-n1-n8')), 'UTILMD 55218: Regel mit Codemenge und Format n1-n2-n1-n8');

// Schreibweise
const leer = F('31002', lin('9990001 00061 5'));
ok(leer.length === 1 && kennung(leer) === 'EG-C09' && leer[0].includes('9990001000615'),
   'Artikelnummer mit Leerzeichen: ein Fehler, der die richtige Schreibweise nennt');

// Befristung
const mit = (c, ende) => [...lin(c), `DTM+156:${ende}?+00:303'`];
ok(H('31002', mit('9990001000417', '202612312300')).length === 1, 'Befristete Artikelnummer, Zeitraum 2026, Strom: Hinweis');
ok(H('31002', mit('9990001000417', '202212312300')).length === 0, 'Zeitraum bis 31.12.2022: kein Hinweis');
ok(H('31002', mit('9990001000417', '202612312300'), '502').length === 0, 'Sparte Gas („nur GPKE“): kein Hinweis');

// Mehrere Instanzen mit gleichem Qualifier; teilweise auswertbare Bedingung
const pia = c => [`LIN+1'`, `PIA+5+${c}:Z11'`];
ok(F('17128', pia('9991000000713')).length === 0 && F('17128', pia('9991000000812')).length === 0,
   'ORDERS 17128: Codes verschiedener Produktarten zulässig');
ok(F('17128', pia('9991000000044')).length === 1, 'ORDERS 17128: Messprodukt außerhalb der Kapitel 4.1–4.5 — Fehler');
const obis = c => [`LIN+1'`, `PIA+5+${c.replace(':', '?:')}:SRW'`];
ok(H('13017', obis('1-1:99.99.99')).length + F('13017', obis('1-1:99.99.99')).length === 1 && F('13017', obis('1-1:99.99.99')).length === 0,
   'MSCONS 13017: OBIS-Kennzahl außerhalb der Liste — nur Hinweis');
ok(H('13017', obis('1-1:1.8.1')).length === 0, 'MSCONS 13017: Platzhalter „1-b:1.8.e“ passt auf 1-1:1.8.1');
ok(H('13003', obis('1-1:2.29.0')).length === 0, 'MSCONS 13003: 1-1:2.29.0 zulässig (Codeliste schreibt „1-1:2:29.0“)');
ok(F('31002', lin('1-08-1-AGS-KG')).length === 1, 'stehengebliebener Platzhalter der Codeliste: Fehler');
ok(F('31001', ["LIN+1++:Z01'"]).length === 0, 'ohne Code keine Meldung (C02 meldet das Fehlen)');

// ---- Einträge und Formate sind keine freien regulären Ausdrücke (Sicherheitsaudit 7, ESEC-05) ----
{
  const G = require('../_engine/grundlagen.js');
  ok(!G.formatPasst('beliebig', '.*') && G.formatPasst('1-08-1-12345678', 'n1-n2-n1-n8') && !G.formatPasst('1-08-1-1234', 'n1-n2-n1-n8'),
     'Format: nur Angaben der Form n1-n2-n1-n8');
  ok(!G.codeErlaubt('1-1:irgendwas', ['1-b:.*x?'], []) && G.codeErlaubt('1-1:1.8.1', ['1-b:1.8.e'], []), 'Eintrag mit fremden Zeichen gilt wörtlich');
  const alle = [...new Set(Object.values(E).flatMap(d => Object.values(d.mengen).flat()))];
  ok(alle.every(c => /^[\w:.-]+$/.test(c)), `alle ${alle.length} Einträge der Codelisten nur aus Buchstaben, Ziffern und : . - _`);
  const formate = [...new Set(Object.values(E).flatMap(d => Object.values(d.pruefis).flat()).flatMap(r => r.formate || []))];
  ok(formate.length > 0 && formate.every(f => /^n\d{1,2}(?:-n\d{1,2})*$/.test(f)), `alle Formate der Daten haben diese Form (${formate.join(', ')})`);
}

// ---- Generator: Beispiel-Artikelnummer ist bei der Prüf-ID zulässig -------
{
  const quelle = require('fs').readFileSync(path.join(__dirname, '../_engine/ahb-form-engine.js'), 'utf8');
  const text = ['aktiverStand', 'beispielArtikel'].map(f => new RegExp(`  function ${f}\\([\\s\\S]*?\\n  \\}\\n`).exec(quelle)[0]).join('');
  const beispiel = stand => new Function('CFG', 'global', `${text}; return beispielArtikel;`)({ formatConfig: { stand } }, { erlaubteCodes: E });
  const bei = (p, stand) => beispiel(stand)(p, (metaJe[stand] || meta)[p].instanzen.find(i => i.seg === 'LIN' && i.des.some(d => d.de === '7140')));
  // Nur wo DE7143 unbedingt verlangt ist, setzt der Generator eine Beispielnummer ein
  for (const stand of ['202604', '202610']) {
  const meta = metaJe[stand];
  const mitVorgabe = Object.keys(E[stand].pruefis).filter(p => (meta[p].instanzen.find(i => i.seg === 'LIN') || { des: [] }).des
    .some(d => d.de === '7143' && /^[XxM]$/.test(String(d.expr).trim()) && d.codes.some(c => /^[XxM]$/.test(String(c[2]).trim()))));
  const falsche = mitVorgabe.filter(p => F(p, lin(bei(p, stand)), '500', stand).length);
  ok(mitVorgabe.length > 3, `Generator ${stand}: ${mitVorgabe.length} Prüf-IDs mit Beispielnummer (${mitVorgabe.join(', ')})`);
  ok(!falsche.length, `Generator ${stand}: Beispiel-Artikelnummer je Prüf-ID zulässig` + (falsche.length ? ': ' + falsche : ''));
  }
  ok(F('31001', lin(bei('31001', '209904'))).length === 0, 'Generator: Stand ohne Angaben nutzt die jüngsten');
}

console.log(fails ? `ERLAUBTE CODES: ${fails} FEHLER` : 'ERLAUBTE CODES: ALLE TESTS OK');
process.exit(fails ? 1 : 0);
