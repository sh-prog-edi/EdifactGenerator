// test_daten_escaping.js — Texte aus den generierten Datendateien werden nur als Text
// angezeigt (Sicherheitsaudit SEC-01, 07.12.2026).
//
// Die Datendateien (_form-meta.js, ebd-antwortcodes.js, antwort-mappings-generiert.js)
// entstehen maschinell aus BDEW-Dokumenten, auch automatisch durch die Formatwache.
// Ein manipuliertes Dokument dürfte keine Skripte in die Seiten bringen. Der Test legt
// eine Kopie des Projekts an, setzt in alle längeren Texte dieser Dateien eine
// Nutzlast <img src=x onerror=__x(n)> ein und bedient dann Engine-Seite,
// UTILMD-Vollformular und Validator. Erwartet: keine einzige Ausführung.
// Aufruf: node scripts/test_daten_escaping.js
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const KOPIE = fs.mkdtempSync(path.join(os.tmpdir(), 'edigen-daten-'));
fs.cpSync(ROOT, KOPIE, { recursive: true,
  filter: q => !/[\\/](node_modules|\.git)([\\/]|$)/.test(q.slice(ROOT.length)) });

const VERGIFTEN = [
  '202610/Bestellvorgang/ORDERS/pruef-ids/_form-meta.js',
  '202610/Stammdaten/UTILMD/Strom/pruef-ids/_form-meta.js',
  '_engine/daten/ebd-antwortcodes.js',
  '_engine/daten/antwort-mappings-generiert.js',
];
const STR = /"(?:[^"\\\n]|\\.)*"/g;
let nr = 0;
VERGIFTEN.forEach(rel => {
  const f = path.join(KOPIE, rel);
  // nur Werte, keine Objektschlüssel (auf das Literal folgt kein Doppelpunkt)
  const t = fs.readFileSync(f, 'utf8').replace(STR, (s, off, alles) =>
    (s.length < 8 || !/[a-zäöü]{3}/i.test(s) || /^\s*:/.test(alles.slice(off + s.length, off + s.length + 4)))
      ? s : '"<img src=x onerror=__x(' + (++nr) + ')>' + s.slice(1));
  fs.writeFileSync(f, t, 'utf8');
});

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => { window.__treffer = []; window.__x = n => window.__treffer.push(n); });
  const treffer = async () => page.evaluate(() =>
    window.__treffer.length + document.querySelectorAll('body img[src="x"]').length);

  // Engine-Seite ORDERS: alle Prüf-IDs anzeigen und erzeugen
  await page.goto('file://' + path.join(KOPIE, 'Bestellvorgang/ORDERS/index.html') + '?stand=202610');
  const orders = await page.evaluate(() => Array.from(document.getElementById('pruefi').options).map(o => o.value).filter(Boolean));
  for (const p of orders) {
    await page.selectOption('#pruefi', p);
    await page.evaluate(() => { onPruefi(); try { erzeuge(); } catch (e) {} });
  }
  ok(nr > 1000, `Nutzlast in ${nr} Texte eingesetzt`);
  ok(await treffer() === 0, `ORDERS (${orders.length} Prüf-IDs): keine Skriptausführung aus der Formular-Meta`);

  // UTILMD-Vollformular: Prüf-IDs mit Antwortcode (STS, EBD-Antwortcodes)
  await page.goto('file://' + path.join(KOPIE, 'Stammdaten/UTILMD/Strom/vollformular.html') + '?stand=202610');
  for (const p of ['55001', '55002', '55003', '55007', '55040']) {
    await page.selectOption('#pruefi', p).catch(() => {});
    await page.evaluate(() => { onPruefi(); });
  }
  ok(await treffer() === 0, 'UTILMD-Vollformular: keine Skriptausführung aus Meta/EBD-Antwortcodes');

  // Validator: Anwendungsfall-Beschreibung und Antwort-Vorschläge
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, '202610/Stammdaten/UTILMD/Strom/golden/messages.json'), 'utf8'));
  await page.goto('file://' + path.join(KOPIE, 'validator.html'));
  await page.fill('#eingabe', golden['55001'].replace(/\n/g, ''));
  await page.click("button.go[onclick='starte()']");
  await page.waitForTimeout(1500);
  const beschreibung = await page.evaluate(() => (document.getElementById('erkennung') || {}).textContent || '');
  ok(/<img src=x/.test(beschreibung), 'Validator zeigt die Nutzlast als Text (Anwendungsfall)');
  ok(await treffer() === 0, 'Validator: keine Skriptausführung aus Meta/Antwort-Mappings');

  await browser.close();
  fs.rmSync(KOPIE, { recursive: true, force: true });
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
