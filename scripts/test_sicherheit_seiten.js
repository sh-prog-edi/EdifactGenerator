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
    await page.close();
  }

  // ---- SEC-06: #antwort= nur für erlaubte Felder ---------------------------------------
  const page = await browser.newPage();
  for (const [rel, erlaubt] of [['Servicenachrichten/CONTRL/index.html', 'origAbs'],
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
  const r7b = await page.evaluate(() => {
    document.getElementById('eingabe').value = "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+260801:0800+REF1'UNH+1+UTILMD:D:11A:UN:S2.2'BGM+E01+X'UNT+3+1'UNZ+1+REF1'";
    einlesen();
    return document.getElementById('segmentEditor').getElementsByTagName('*').length;
  });
  ok(r7b > 0, 'Umbau: normale Nachricht wird weiterhin bearbeitet');

  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
