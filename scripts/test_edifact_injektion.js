// test_edifact_injektion.js — EDIFACT-Trennzeichen aus Eingaben und Antwort-Links dürfen
// die Struktur erzeugter oder gespeicherter Nachrichten nicht verändern
// (Sicherheitsaudit 4, BSEC-01 und BSEC-05).
//
//  1. Engine-Seiten: Alle Textfelder erhalten einen Wert mit ' + : ? und einem
//     eingeschleusten „UNH+EVIL“. Erzeugt die Seite eine Nachricht, muss sie genau eine
//     UNH enthalten; sonst muss die Fehlerbox den Grund nennen.
//  2. Antwortkette: Eine INVOIC mit maskierten Trennzeichen im Betrag (MOA+9) geht in
//     den Validator, von dort über den REMADV-Link in die REMADV-Maske. Die REMADV darf
//     keine eingeschleusten Segmente enthalten.
//  3. Speichern: Ein freigestelltes typografisches Apostroph („?’“) bleibt beim Sichern
//     freigestellt; die gespeicherte Datei hat dieselbe Segmentfolge wie die Eingabe.
//     Die Zerleger von Speichern und Folgenachrichten trennen „??'“ wie der Validator.
// Aufruf: node scripts/test_edifact_injektion.js
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const url = (rel, q = '') => 'file://' + path.join(ROOT, rel) + q;
let fails = 0, oks = 0;
const ok = (b, text) => { if (b) oks++; else { fails++; console.log('  FAIL ' + text); } };

const INJ = "X'UNH+EVIL+X:Y?Z+";
const SEITEN = ['Berichte/IFTSTA', 'Berichte/INSRPT', 'Rechnungsstellung/COMDIS', 'Rechnungsstellung/INVOIC',
  'Rechnungsstellung/PRICAT', 'Rechnungsstellung/REMADV', 'Stammdaten/PARTIN', 'Stammdaten/UTILTS',
  'Bestellvorgang/ORDERS', 'Bestellvorgang/ORDRSP', 'Bestellvorgang/ORDCHG', 'Bestellvorgang/QUOTES',
  'Bestellvorgang/REQOTE', 'Bewegungsdaten/MSCONS'];

// Zerlegung mit Freigabezeichen (wie AhbValidator.parse): Segment-Tags in Reihenfolge
function tags(text) {
  const roh = String(text).replace(/\r?\n/g, '').replace(/^UNA.{6}/, '');
  const aus = []; let akt = '', f = false;
  for (const z of roh) {
    if (f) { akt += z; f = false; continue; }
    if (z === '?') { akt += z; f = true; continue; }
    if (z === "'") { if (akt.trim()) aus.push(akt.trim()); akt = ''; continue; }
    akt += z;
  }
  if (akt.trim()) aus.push(akt.trim());
  return aus.map(s => s.split(/\+/)[0]);
}

// Felder sinnvoll befüllen; mit inj werden alle freien Textfelder zum Angriffswert
async function befuelle(page, inj) {
  await page.evaluate(inj => {
    const wert = (ph, label) => {
      const p = (ph || '') + ' ' + (label || '');
      if (/z\. B\. 8:3/.test(ph || '')) return '8:3';
      if (/MM\.JJJJ/.test(p) && !/TT/.test(p)) return '06.2026';
      if (/TT\.MM\.JJJJ HH:MM/.test(p)) return '15.06.2026 10:30';
      if (/TT\.MM\.JJJJ/.test(p)) return '15.06.2026';
      if (/HH:MM-HH:MM/.test(ph || '')) return '08:00-17:00';
      if (/ZZRB/.test(ph || '')) return '30TM';
      if (/^ *JJJJ *$/.test(ph || '')) return '2026';
      if (/^ *MM *$/.test(ph || '')) return '06';
      if (/MP-ID/.test(p)) return '';
      if (inj) return inj;
      if (/IBAN/i.test(p)) return 'DE89370400440532013000';
      if (/BIC/i.test(p)) return 'MARKDEF1100';
      if (/E-Mail|Mail/i.test(p)) return 'mako@beispiel.de';
      if (/Prozent|rate|Betrag|Preis|Menge|satz/i.test(p)) return '100.00';
      return 'REF001';
    };
    document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
      const lab = el.closest('.field');
      const w = wert(el.placeholder, lab ? lab.textContent : '');
      if (w) el.value = w;
    });
    document.querySelectorAll('#kopfFelder select, #posListe select').forEach(el => {
      if (el.multiple) { if (el.options.length) el.options[0].selected = true; }
      else { const o = Array.from(el.options).find(x => x.value); if (o) el.value = o.value; }
    });
  }, inj || null);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();

  // ---- 1. Engine-Seiten --------------------------------------------------------------
  let erzeugt = 0, abgewiesen = 0;
  for (const s of SEITEN) {
    await page.goto(url(s + '/index.html', '?stand=202610'));
    const pruefis = await page.evaluate(() => Array.from(document.getElementById('pruefi').options).map(o => o.value));
    for (const p of pruefis.slice(0, 3)) {
      await page.selectOption('#pruefi', p);
      await page.evaluate(() => onPruefi());
      await befuelle(page, INJ);
      await page.evaluate(() => { try { erzeuge(); } catch (e) {} });
      const r = await page.evaluate(() => ({ edi: document.getElementById('ediOut').value,
        fehler: (document.getElementById('errorBox') || {}).textContent || '' }));
      if (r.edi.trim()) {
        erzeugt++;
        const t = tags(r.edi);
        ok(t.filter(x => x === 'UNH').length === 1 && t.filter(x => x === 'UNT').length === 1,
          `${s} ${p}: Nachricht mit eingeschleusten Segmenten (${t.join(' ')})`);
      } else {
        abgewiesen++;
        ok(r.fehler.trim().length > 0, `${s} ${p}: keine Ausgabe, aber auch keine Fehlermeldung`);
      }
    }
  }
  ok(erzeugt + abgewiesen > 0, 'Engine-Seiten geprüft');
  console.log(`  Engine-Seiten: ${erzeugt} Nachrichten erzeugt (Werte maskiert), ${abgewiesen} mit Fehlermeldung abgewiesen`);

  // ---- 2. Antwortkette INVOIC -> Validator -> REMADV ---------------------------------
  await page.goto(url('Rechnungsstellung/INVOIC/index.html', '?stand=202604'));
  await page.selectOption('#pruefi', '31001');
  await page.evaluate(() => onPruefi());
  await befuelle(page, null);
  await page.evaluate(() => erzeuge());
  let invoic = await page.evaluate(() => document.getElementById('ediOut').value);
  ok(/MOA\+9:/.test(invoic), 'INVOIC 31001 mit MOA+9 erzeugt');
  invoic = invoic.replace(/MOA\+9:([0-9.]+)'/, "MOA+9:$1?'UNH?+EVIL1?+REMADV?:D?:22A?:UN?:2.9d?'BGM?+EINGESCHLEUST?'UNT?+2?+EVIL1'");
  ok(/EVIL1/.test(invoic), 'INVOIC präpariert');
  await page.goto(url('validator.html'));
  await page.fill('#eingabe', invoic);
  await page.evaluate(() => starte());
  await page.waitForTimeout(1500);
  const link = await page.$$eval('a[href*="#antwort="]', as => as.map(a => ({ t: a.textContent, h: a.href }))
    .find(x => /REMADV/.test(x.t)));
  ok(!!link, 'Validator bietet REMADV als Antwort an');
  if (link) {
    const p2 = await ctx.newPage();
    await p2.goto(link.h);
    await p2.waitForTimeout(800);
    await befuelle(p2, null);
    await p2.evaluate(() => { try { erzeuge(); } catch (e) {} });
    const r = await p2.evaluate(() => ({ edi: document.getElementById('ediOut').value,
      fehler: (document.getElementById('errorBox') || {}).textContent || '' }));
    const t = tags(r.edi);
    ok(!/EVIL|EINGESCHLEUST/.test(r.edi.replace(/\?./g, '')) && t.filter(x => x === 'UNH').length <= 1,
      `REMADV aus präparierter INVOIC ohne eingeschleuste Segmente (${t.join(' ')})`);
    ok(!r.edi.trim() ? /MOA/.test(r.fehler) : true, `REMADV abgewiesen mit Hinweis auf MOA (${r.fehler.slice(0, 80)})`);
    await p2.close();
  }
  // ---- 2b. Speichern im Validator weist veränderten Aufbau ab (Audit 5, CSEC-03) ------
  {
    const umbruch = "UNA:+.? '\nUNB+UNOC:3+9900000000003:500+9900000000010:500+261210:0700+A1'\n" +
      "UNH+1+UTILMD:D:11A:UN:S2.1'\nBGM+E01+DOC1'\nFTX+ACB+++Hinweis?\n?'UNH+2+UTILMD:D:11A:UN:S2.1'\n" +
      "UNT+4+1'\nUNZ+1+A1'";
    await page.goto(url('validator.html'));
    await page.fill('#eingabe', umbruch);
    let geladen = false;
    page.once('download', () => { geladen = true; });
    await page.click('text=Als marktkonforme Datei (.txt) speichern');
    await page.waitForTimeout(800);
    const hinweis = await page.evaluate(() => (document.getElementById('speicherHinweis') || {}).textContent || '');
    ok(!geladen && /Nicht gespeichert/.test(hinweis),
      `Validator: freigestellter Zeilenumbruch wird nicht gespeichert (${hinweis.slice(0, 60)})`);
  }
  // ---- 2c. Abschlussprüfung selbst (Audit 6, DSEC-03): eine Umwandlung, die den Aufbau
  // ändert, wird abgewiesen — unabhängig davon, ob alsLatin1() heute so einen Fehler hat.
  {
    const normal = "UNA:+.? 'UNB+UNOC:3+9900000000003:500+9900000000010:500+261210:0700+A1'" +
      "UNH+1+UTILMD:D:11A:UN:S2.1'BGM+E01+DOC1'FTX+ACB+++Hinweis'UNT+4+1'UNZ+1+A1'";
    await page.goto(url('validator.html'));
    await page.fill('#eingabe', normal);
    let geladen = false;
    page.once('download', () => { geladen = true; });
    await page.click('text=Als marktkonforme Datei (.txt) speichern');
    await page.waitForTimeout(800);
    ok(geladen, 'Validator: unauffällige Nachricht wird gespeichert (Gegenstück)');
    await page.evaluate(() => {
      const echt = window.EdiSpeichern.alsLatin1;
      // fehlerhafte Umwandlung: hängt ein zusätzliches Segment an
      window.EdiSpeichern.alsLatin1 = t => {
        const b = echt(t), zusatz = Array.from("UNH+2+X'", c => c.charCodeAt(0));
        return new Uint8Array([...b, ...zusatz]);
      };
    });
    geladen = false;
    page.once('download', () => { geladen = true; });
    await page.click('text=Als marktkonforme Datei (.txt) speichern');
    await page.waitForTimeout(800);
    const hinweis = await page.evaluate(() => (document.getElementById('speicherHinweis') || {}).textContent || '');
    ok(!geladen && /Segmentaufbau geändert/.test(hinweis),
      `Validator: Abschlussprüfung weist veränderten Aufbau ab (${hinweis.slice(0, 60)})`);
  }
  await browser.close();

  // ---- 3. Speichern und Zerleger -----------------------------------------------------
  global.window = global;
  const S = require(path.join(ROOT, '_engine/nachricht-speichern.js'));
  require(path.join(ROOT, '_engine/ahb-validator.js'));
  const V = global.AhbValidator;
  const vTags = t => V.parse(t).segmente.map(s => s.tag);
  const ein = "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+261209:0910+1++++++1'" +
    "UNH+1+UTILMD:D:11A:UN:S2.2'FTX+ACB+++Firma Müller?’UNH+EVIL+UTILMD:D:11A:UN:S2.2'" +
    "FTX+ACB+++Müller’s Laden'UNT+4+1'UNZ+1+1'";
  const aus = Buffer.from(S.alsLatin1(S.inhalt(ein))).toString('latin1');
  ok(vTags(ein).join(' ') === vTags(aus).join(' '),
    `Speichern erhält die Segmentfolge (vorher ${vTags(ein).join(' ')}, nachher ${vTags(aus).join(' ')})`);
  ok(/Müller\?'s Laden/.test(aus) && /Firma Müller\?'UNH/.test(aus), 'typografische Apostrophe genau einmal freigestellt');
  const doppel = "UNH+1+X'FTX+ACB+++a??'UNH+2+Y'";
  ok(S.segmente(doppel).map(s => s.tag).join(' ') === vTags(doppel).join(' '),
    `Speichern-Zerleger trennt „??'“ wie der Validator (${S.segmente(doppel).map(s => s.tag).join(' ')})`);
  // Audit 5, CSEC-03: (a) freigestellter Zeilenumbruch, (b) UNA mit eigenen Servicezeichen
  const umbruch = "UNA:+.? 'UNB+X'UNH+1+X'FTX+ACB+++Hinweis?\n?'UNH+2+X'UNT+3+1'";
  ok(vTags(S.inhalt(umbruch)).join(' ') === vTags(umbruch).join(' ') && S.freigestellterUmbruch(umbruch),
    `freigestellter Zeilenumbruch: Inhalt behält den Aufbau und wird erkannt (${vTags(S.inhalt(umbruch)).join(' ')})`);
  for (const [name, una] of [['Freigabe „!“', "UNA:+.! '"], ['eigene Trenner', 'UNA*~.\\ |']]) {
    const sz = { k: una[3], e: una[4], f: una[6], s: una[8] };
    const t = `${una}UNB${sz.e}X${sz.s}UNH${sz.e}1${sz.e}X${sz.s}FTX${sz.e}ACB${sz.e}${sz.e}${sz.e}Müller’s ` +
      `UNH${sz.e}EVIL${sz.s}UNT${sz.e}3${sz.e}1${sz.s}`;
    const a = Buffer.from(S.alsLatin1(S.inhalt(t))).toString('latin1');
    ok(V.parse(a).segmente.map(s => s.tag).join(' ') === vTags(t).join(' ') && S.aufbau(a) === S.aufbau(t),
      `UNA ${name}: Speichern erhält den Aufbau (vorher ${vTags(t).join(' ')}, nachher ${V.parse(a).segmente.map(s => s.tag).join(' ')})`);
  }
  // Zerleger von Speichern und Validator sehen denselben Aufbau
  for (const t of [ein, umbruch, doppel, "UNA:+.! 'UNB+X'FTX+A+++a!'b?'UNT+1'"])
    ok(S.aufbau(t) === V.parse(t).segmente.map(s => s.tag + '(' + s.elemente.map(e => e.length).join(',') + ')').join(' '),
      `Aufbau wie Validator: ${t.slice(0, 40)}`);
  const quelle = fs.readFileSync(path.join(ROOT, '_engine/folgenachrichten.js'), 'utf8');
  ok(!/\(\?<!/.test(quelle) && !/\(\?<!/.test(fs.readFileSync(path.join(ROOT, '_engine/nachricht-speichern.js'), 'utf8')),
    'keine Lookbehind-Zerleger mehr in Folgenachrichten/Speichern');

  console.log(`\nEDIFACT-INJEKTION: ${oks}/${oks + fails}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
