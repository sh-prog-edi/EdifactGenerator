// test_sicherheit_seiten.js — Seitenweite Sicherheitsprüfungen (Sicherheitsaudit
// SEC-06/07/08, 08.12.2026):
//   SEC-08  Jede Seite trägt eine Content-Security-Policy und lädt unter file:// ohne
//           CSP-Verletzung und ohne Seitenfehler.
//   SEC-06  #antwort= auf den CONTRL/APERAK-Seiten setzt nur die erlaubten Felder.
//   SEC-07  umbau.html lehnt übergroße Eingaben ab, statt den Tab abstürzen zu lassen.
// Aufruf: node scripts/test_sicherheit_seiten.js
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const url = (rel, rest = '') => 'file://' + path.join(ROOT, rel) + rest;

let seiten;
try { seiten = execFileSync('git', ['ls-files', '*.html'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean); }
catch (e) {   // ohne Git (ausgepacktes ZIP): Seiten selbst suchen
  seiten = [];
  const laufe = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => {
    const r = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!/^(node_modules|\.git|20\d{4}|_engine|docs|scripts|werkzeuge)$/.test(e.name)) laufe(r); }
    else if (r.endsWith('.html')) seiten.push(r);
  });
  laufe('');
}

(async () => {
  const browser = await chromium.launch();

  // ---- SEC-08: CSP auf allen Seiten, keine Verletzung beim Laden --------------------
  for (const rel of seiten) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    ok(/http-equiv="Content-Security-Policy"/.test(html) && /object-src 'none'/.test(html) && /base-uri 'none'/.test(html),
       `${rel}: Content-Security-Policy vorhanden`);
    const page = await browser.newPage();
    const probleme = [];
    page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) probleme.push(m.text().slice(0, 140)); });
    page.on('pageerror', e => probleme.push('Seitenfehler: ' + e.message.slice(0, 140)));
    await page.goto(url(rel, rel.includes('/') && rel !== 'index.html' ? '?stand=202610' : ''));
    await page.waitForTimeout(400);
    ok(probleme.length === 0, `${rel}: lädt ohne CSP-Verletzung${probleme.length ? ' — ' + probleme[0] : ''}`);
    // Einbettschutz (Audit 4, BSEC-07): im Hauptfenster sichtbar
    ok(/id="edigenEinbettschutz"/.test(html) && await page.evaluate(() =>
         getComputedStyle(document.documentElement).display !== 'none' && !document.getElementById('edigenEinbettschutz')),
       `${rel}: Einbettschutz vorhanden, Seite im Hauptfenster sichtbar`);
    await page.close();
  }

  // ---- SEC-06: #antwort= nur für erlaubte Felder ---------------------------------------
  const page = await browser.newPage();
  for (const [rel, erlaubt] of [['Servicenachrichten/CONTRL/index.html', 'refDar'],
                                ['Servicenachrichten/APERAK/index.html', 'refAgo']]) {
    const nutz = { usecase: 'gibtsnicht', felder: { ediOut: "UNA:+.? 'UNB+UNOC:3+GEFAELSCHT", [erlaubt]: '9900000000003\u001b[31m',
                   __proto__x: 'x' } };
    await page.goto(url(rel, '?stand=202610#antwort=' + encodeURIComponent(JSON.stringify(nutz))));
    await page.waitForTimeout(300);
    const r = await page.evaluate(id => ({ aus: (document.getElementById('ediOut') || {}).value || '',
                                           feld: (document.getElementById(id) || {}).value || '' }), erlaubt);
    ok(!/GEFAELSCHT/.test(r.aus), `${rel}: Ausgabefeld lässt sich per Link nicht füllen`);
    ok(r.feld === '9900000000003[31m', `${rel}: erlaubtes Feld gesetzt, Steuerzeichen entfernt (ist „${r.feld}“)`);
  }

  // ---- CONTRL: AHB-Übersicht je Anwendungsfall gefüllt (Variablennamen der Regeldateien,
  //      Übersicht aus contrl-ahb.js) — funktional, mit Stichproben je Spalte -----------
  for (const stand of ['202604', '202610']) {
    await page.goto(url('Servicenachrichten/CONTRL/index.html', '?stand=' + stand));
    const r = await page.evaluate(() => ['empfang', 'fehlerdatei', 'fehlernachricht'].map(uc => {
      document.getElementById('usecase').value = uc; onUsecase();
      return { uc, regel: typeof USECASE_RULES[uc] === 'object' && USECASE_RULES[uc] !== null,
               text: document.getElementById('ahbTabelle').innerText };
    }));
    ok(r.every(x => x.regel), `CONTRL ${stand}: Regeldateien aller drei Anwendungsfälle geladen`);
    ok(/UCI/.test(r[0].text) && !/SG1 UCM/.test(r[0].text), `CONTRL ${stand}: Empfangsbestätigung ohne SG1 UCM`);
    ok(/UCI DE0098/.test(r[1].text), `CONTRL ${stand}: Fehler in der Übertragungsdatei mit UCI DE0098`);
    ok(/SG1 UCM DE0085/.test(r[2].text) && /SG2 UCS/.test(r[2].text), `CONTRL ${stand}: Fehler in der Nachricht mit SG1 UCM/SG2`);
  }
  await page.goto('about:blank');   // folgende #antwort=-Aufrufe sonst nur Hash-Wechsel ohne Neuladen

  // ---- NSEC-05: MP-ID-Felder nur mit gültiger MP-ID; Generator weist Trennzeichen ab ----
  const INJ = "9900000000001:500+X'FTX+AAO+++EINGESCHLEUST'UNB+Y";
  for (const rel of ['Servicenachrichten/CONTRL/index.html', 'Servicenachrichten/APERAK/index.html']) {
    const nutz = { felder: { absender: INJ, empfaenger: '9900000000004' } };
    await page.goto(url(rel, '?stand=202610#antwort=' + encodeURIComponent(JSON.stringify(nutz))));
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ abs: document.getElementById('absender').value,
                                           emp: document.getElementById('empfaenger').value }));
    ok(!/EINGESCHLEUST/.test(r.abs) && r.emp === '9900000000004',
       `${rel}: Link setzt nur gültige MP-IDs (absender „${r.abs}“, empfaenger „${r.emp}“)`);
    const aus = await page.evaluate(inj => {
      document.getElementById('absender').value = inj;
      try { (window.generateContrl || window.generateAperak || function () {})(); } catch (e) {}
      return { aus: (document.getElementById('ediOut') || {}).value || '',
               fehler: (document.getElementById('errorBox') || {}).textContent || '' };
    }, INJ);
    ok(!/EINGESCHLEUST/.test(aus.aus) && /13 Ziffern/.test(aus.fehler),
       `${rel}: Generator weist MP-ID mit Trennzeichen ab`);
  }
  {
    const nutz = { absender: INJ, empfaenger: '9900000000004', felder: [] };
    await page.goto(url('Bestellvorgang/ORDERS/index.html', '?stand=202610#antwort=' + encodeURIComponent(JSON.stringify(nutz))));
    await page.waitForTimeout(500);
    const r = await page.evaluate(inj => {
      const vorher = document.getElementById('absender').value;
      document.getElementById('absender').value = inj;
      try { onPruefi(); erzeuge(); } catch (e) {}
      const out = document.getElementById('ediOut') || document.querySelector('textarea');
      return { vorher, aus: out ? out.value : '', text: document.body.innerText };
    }, INJ);
    ok(!/EINGESCHLEUST/.test(r.vorher), `Engine (ORDERS): Link setzt keine ungültige MP-ID (ist „${r.vorher}“)`);
    ok(!/EINGESCHLEUST/.test(r.aus) && /13 Ziffern/.test(r.text), 'Engine (ORDERS): Generator weist MP-ID mit Trennzeichen ab');
  }

  // ---- SEC-07: übergroße Eingabe im Umbau ----------------------------------------------
  await page.goto(url('umbau.html'));
  const t0 = Date.now();
  const r7 = await page.evaluate(() => {
    document.getElementById('eingabe').value = "UNA:+.? 'UNB+" + '+'.repeat(3000000) + "'";
    einlesen();
    return { erkennung: document.getElementById('erkennung').innerText,
             knoten: document.getElementById('segmentEditor').getElementsByTagName('*').length };
  });
  ok(/zu groß/.test(r7.erkennung) && r7.knoten === 0, `Umbau: 3 MB „+" abgelehnt (${Date.now() - t0} ms, ${r7.knoten} Knoten)`);
  // NSEC-04: leere Segmente zählen mit (400 000 × „AB'“ = 1,2 MB, unter der Zeichengrenze)
  const r7a = await page.evaluate(() => {
    document.getElementById('eingabe').value = "UNA:+.? '" + "AB'".repeat(400000);
    einlesen();
    return { erkennung: document.getElementById('erkennung').innerText,
             knoten: document.getElementById('segmentEditor').getElementsByTagName('*').length };
  });
  ok(/zu groß/.test(r7a.erkennung) && r7a.knoten === 0, `Umbau: 400 000 leere Segmente abgelehnt (${r7a.knoten} Knoten)`);
  const r7b = await page.evaluate(() => {
    document.getElementById('eingabe').value = "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+260801:0800+REF1'UNH+1+UTILMD:D:11A:UN:S2.2'BGM+E01+X'UNT+3+1'UNZ+1+REF1'";
    einlesen();
    return document.getElementById('segmentEditor').getElementsByTagName('*').length;
  });
  ok(r7b > 0, 'Umbau: normale Nachricht wird weiterhin bearbeitet');

  // ---- ASEC-06: lange Trennzeichenfolgen ohne quadratische Laufzeit, Eingabegrenzen ------
  const r6 = await page.evaluate(() => {
    const t0 = performance.now();
    EdiUmbau.serialisiere([{ tag: 'FTX', elemente: [['ACB'], [], [], [':'.repeat(200000).split(':').concat(['x', ''])]] }]);
    return Math.round(performance.now() - t0);
  });
  ok(r6 < 1000, `Umbau: Serialisieren von 200 000 Trennzeichen dauert ${r6} ms`);
  for (const [rel, feld, start] of [['validator.html', '#eingabe', 'starte'],
                                     ['ablehnung-abgleich.html', '#eingabeLinks', 'pruefeLinks']]) {
    await page.goto(url(rel));
    await page.evaluate(([f]) => { document.querySelector(f).value = 'A'.repeat(5000001); }, [feld]);
    await page.evaluate(fn => window[fn](), start);
    await page.waitForTimeout(500);
    const text = await page.evaluate(() => document.body.textContent);
    ok(/Eingabe zu groß/.test(text), `${rel}: Eingabe über 5 Mio. Zeichen wird abgewiesen`);
  }

  // ---- Audit 4, BSEC-07: Einbetten in eine fremde Seite ----------------------------
  {
    const os = require('os');
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'edigen-rahmen-'));
    const fremd = path.join(ordner, 'fremd.html');
    fs.writeFileSync(fremd, `<!DOCTYPE html><html><body><h1>Fremde Seite</h1>
      <iframe id="f" src="${url('validator.html')}" width="800" height="600"></iframe></body></html>`);
    const p = await browser.newPage();
    await p.goto('file://' + fremd);
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      if (!/fremd\.html$/.test(location.pathname)) return { umgeleitet: true };
      const f = document.getElementById('f');
      let unsichtbar = null;
      try { unsichtbar = getComputedStyle(f.contentDocument.documentElement).display === 'none'; } catch (e) { unsichtbar = 'unzugänglich'; }
      return { umgeleitet: false, unsichtbar };
    });
    let frameUnsichtbar = r.unsichtbar === true;
    if (r.unsichtbar === 'unzugänglich') {
      const fr = p.frames().find(x => /validator\.html/.test(x.url()));
      frameUnsichtbar = !!fr && await fr.evaluate(() => getComputedStyle(document.documentElement).display === 'none');
    }
    ok(r.umgeleitet || frameUnsichtbar,
       `Einbettschutz: validator.html in fremder Seite ${r.umgeleitet ? 'öffnet sich als Hauptfenster' : 'bleibt unsichtbar'}`);
    await p.close();
    fs.rmSync(ordner, { recursive: true, force: true });
  }

  // ---- Audit 4, BSEC-02: Registry-Pfade, Seitenlinks -------------------------------
  for (const rel of ['validator.html', 'ablehnung-abgleich.html']) {
    await page.goto(url(rel));
    const r = await page.evaluate(() => {
      const wirft = (p, v) => { try { EdiSeite.pruefeRegistryPfad(p, v); return false; } catch (e) { return true; } };
      return { gut: !wirft('202610/Rechnungsstellung/REMADV/pruef-ids/_form-meta.js', 'formMeta'),
               boese: ['../../../../tmp/evil.js', '/etc/x.js', 'https://evil.example/x.js',
                       '202610/x/../../evil/pruef-ids/_form-meta.js'].every(p => wirft(p, 'formMeta')),
               variable: wirft('202610/Rechnungsstellung/REMADV/pruef-ids/_form-meta.js', 'alert(1)') };
    });
    ok(r.gut && r.boese && r.variable, `${rel}: Registry-Pfade und -Variablen nur aus der Positivliste`);
  }
  await page.goto(url('validator.html'));
  ok(await page.evaluate(() => ['java\tscript:alert(1)', 'javascript:alert(1)', '../../x.html', 'https://x/y.html',
      // Audit 5, CSEC-02: protokollrelativ, absolut, UNC, „//“ mittendrin
      '//x/y.html', '//x/y.html?stand=202604', '/x.html', '\\\\x\\y.html', 'a//b.html']
      .every(s => sichereSeite(s) === '#') && sichereSeite('Rechnungsstellung/REMADV/index.html?stand=202604') !== '#'),
    'validator.html: sichereSeite() lässt nur relative .html-Pfade zu');
  // Importprüfung und Folgenachrichten prüfen Seitenpfade ebenso (Audit 5, CSEC-02) —
  // funktional geprüft: Registry-Seiten mit fremden Adressen dürfen keinen Link ergeben
  // (Audit 6, DSEC-03; vorher nur Quelltextmuster).
  {
    const BOESE = ['//angreifer.example/x.html', '/angreifer.html', 'https://angreifer.example/x.html',
      '\\\\angreifer\\x.html', 'a//angreifer.html', '../angreifer.html'];
    const GUT = 'Stammdaten/UTILMD/Strom/vollformular.html?stand=202604';
    const golden = JSON.parse(fs.readFileSync(path.join(ROOT, '202604/Stammdaten/UTILMD/Strom/golden/messages.json'), 'utf8'));
    await page.goto(url('Stammdaten/UTILMD/Strom/index.html', '?stand=202604'));
    const r = await page.evaluate(({ BOESE, GUT, nachricht }) => {
      const echt = JSON.parse(JSON.stringify(window.validatorRegistry));
      const folge = seite => {
        window.validatorRegistry = echt.map(e => Object.assign({}, e, { seite }));
        const b = EdiFolgenachrichten.baueEintraege('202604', '55001', nachricht);
        return (b && b.eintraege || []).map(e => e.href.split('#')[0]);
      };
      // Der Kopf (mit dem Link) steht vor der Meldungsliste; das gekürzte Ergebnisobjekt
      // trägt keine Meldungen, daher darf die Anzeige danach abbrechen.
      const importLink = seite => {
        document.getElementById('validationSummary').innerHTML = '';
        try { EdiImportPruefung.zeigeErgebnis({
          det: { kennung: 'UTILMD', pruefi: '13002' }, eintrag: { format: 'MSCONS', sparte: '', stand: '202604' },
          res: { zusammenfassung: { fehler: 0, hinweise: 0 }, bedingteMuss: [], zeilen: [], meldungen: [] },
          fremd: { seite }, parsed: {}, meta: null }); } catch (e) { /* nach dem Kopf */ }
        const a = document.querySelector('#validationSummary a');
        return a ? a.getAttribute('href') : null;
      };
      const aus = { folgeBoese: [], importBoese: [] };
      for (const s of BOESE) {
        aus.folgeBoese.push(...folge(s).filter(h => h !== '#' && h !== ''));
        try { const h = importLink(s); if (h) aus.importBoese.push(h); } catch (e) { aus.importBoese.push('Fehler: ' + e.message); }
      }
      aus.folgeGut = folge(GUT);
      try { aus.importGut = importLink(GUT); } catch (e) { aus.importGut = 'Fehler: ' + e.message; }
      window.validatorRegistry = echt;
      return aus;
    }, { BOESE, GUT, nachricht: golden['55001'] });
    ok(r.folgeGut.length > 0 && r.folgeGut.every(h => h.endsWith('/' + GUT)) && r.folgeBoese.length === 0,
      `Folgenachrichten: nur gültige Registry-Seiten ergeben Links (${r.folgeGut.length} gültig, fremd: ${r.folgeBoese.slice(0, 2).join(', ') || 'keine'})`);
    ok(typeof r.importGut === 'string' && r.importGut.endsWith(GUT) && r.importBoese.length === 0,
      `Importprüfung: nur gültige Seiten ergeben den Link „zuständige Maske öffnen“ (gültig: ${r.importGut}, fremd: ${r.importBoese.slice(0, 2).join(', ') || 'keine'})`);
  }
  {
    const quelle = fs.readFileSync(path.join(ROOT, 'validator.html'), 'utf8');
    const ohne = quelle.split('\n').filter(z => /href/.test(z) && /\.seite\b/.test(z) && !/sichereSeite\(/.test(z));
    ok(ohne.length === 0, `validator.html: jeder Link aus einer Registry-Seite läuft über sichereSeite() (${ohne.length} ohne)`);
  }

  // ---- Audit 4: Importprüfung der Masken — Kodierung (BSEC-11/G02) und Größengrenze ---
  {
    const golden = JSON.parse(fs.readFileSync(path.join(ROOT, '202610/Stammdaten/UTILMD/Strom/golden/messages.json'), 'utf8'));
    const nachricht = Object.values(golden)[0].replace(/(IDE\+24\+)([^'+]+)/, '$1<img src=x onerror=__x(1)>');
    await page.goto(url('Stammdaten/UTILMD/Strom/index.html', '?stand=202610'));
    await page.evaluate(() => { window.__treffer = 0; window.__x = () => { window.__treffer++; }; });
    await page.evaluate(n => EdiImportPruefung.pruefeUndZeige(n), nachricht);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ treffer: window.__treffer,
      text: (document.getElementById('coloredOutput') || {}).textContent || '' }));
    ok(/<img src=x/.test(r.text) && r.treffer === 0, `Importprüfung: Nachrichtenwerte als Text, keine Skriptausführung (${r.treffer})`);
    const gross = await page.evaluate(() => EdiImportPruefung.pruefeUndZeige('A'.repeat(5000001))
      .then(() => document.getElementById('validationSummary').textContent));
    ok(/Eingabe zu groß/.test(gross), 'Importprüfung: Eingabe über 5 Mio. Zeichen wird abgewiesen');
  }

  // ---- Audit 7: Links mit vielen Positionen bzw. falschem Aufbau (ESEC-02), sehr viele Trennzeichen (ESEC-04) ---
  {
    const link = v => '?stand=202610#antwort=' + encodeURIComponent(JSON.stringify(v));
    const fehler = [];
    const seite = await browser.newPage();
    seite.on('pageerror', e => fehler.push(e.message));
    const felder = [{ seg: 'STS', de: '4405', wert: 'Z08' }, { seg: 'STS', de: '1131', wert: 'E_0007' }];
    const beginn = Date.now();
    await seite.goto(url('Berichte/IFTSTA/index.html', link({ pruefi: '21000', positionen: Array(200).fill(felder) })));
    const r = await seite.evaluate(() => ({ n: document.querySelectorAll('#posListe .posblock').length,
      ebd: [...document.querySelectorAll('#posListe select')].filter(s => s.value === 'E_0007').length }));
    const dauer = Date.now() - beginn;
    ok(r.n === 200 && r.ebd === 200 && dauer < 20000, `IFTSTA: 200 Positionen aus einem Link in ${dauer} ms (vorher über 90 s)`);
    await seite.goto('about:blank');
    await seite.goto(url('Bestellvorgang/ORDERS/index.html', link({ positionen: Array(5000).fill([]) })));
    const text = await seite.textContent('#posListe .hint');
    ok(await seite.locator('#posListe .posblock').count() === 500 && /5000 Positionen/.test(text), `Obergrenze mit Hinweis: „${text}“`);
    for (const v of [null, 5, [], { felder: 5 }, { felder: [null] }, { positionen: 7 }, { positionen: [5, null] }, { positionen: { length: 1e6 } },
      { zeitscheiben: [null] }, { quelle: { grund: [[null]] } }]) {
      await seite.goto('about:blank');
      await seite.goto(url('Stammdaten/UTILMD/Strom/vollformular.html', link(v)));
    }
    ok(!fehler.length, 'Links mit falschem Aufbau lösen keinen Skriptfehler aus' + (fehler.length ? ': ' + fehler[0] : ''));
    await seite.goto(url('validator.html'));
    const ms = await seite.evaluate(async () => {
      document.getElementById('eingabe').value = "UNH+1+ORDERS:D:09B:UN:1.4c'BGM+7+1'FTX+" + '+'.repeat(1500000) + "'RFF+Z13:17001'UNT+5+1'";
      const t = performance.now(); await starte(); return Math.round(performance.now() - t);
    });
    ok(ms < 8000, `Validator: Segment mit 1,5 Mio. Trennzeichen in ${ms} ms`);
    await seite.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
