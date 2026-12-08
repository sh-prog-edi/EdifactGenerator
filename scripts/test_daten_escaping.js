// test_daten_escaping.js — Texte aus den generierten Datendateien werden nur als Text
// angezeigt (Sicherheitsaudit SEC-01, 07.12.2026).
//
// Die Datendateien entstehen maschinell aus BDEW-Dokumenten, auch automatisch durch die
// Formatwache. Ein manipuliertes Dokument dürfte keine Skripte in die Seiten bringen.
// Der Test legt eine Kopie des Projekts an, setzt in alle Text-Werte aller Datendateien
// eine Nutzlast <img src=x onerror=__x(n)> ein und bedient dann Engine-Seite,
// UTILMD-Vollformular, Validator (alle UTILMD-Golden) und Bedingungshilfe.
// Erwartet: keine einzige Ausführung.
// Aufruf: node scripts/test_daten_escaping.js
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const KOPIE = fs.mkdtempSync(path.join(os.tmpdir(), 'edigen-daten-'));
fs.cpSync(ROOT, KOPIE, { recursive: true,
  filter: q => !/[\\/](node_modules|\.git)([\\/]|$)/.test(q.slice(ROOT.length)) });

// Vergiftet werden ALLE Datendateien (Sicherheitsaudit 2, NSEC-06): jeder Text-Wert
// (mindestens 8 Zeichen, mit Leerzeichen — also Beschreibungen, nicht Codes) in den
// Daten-Literalen. Die Zerlegung stammt aus dem Strukturwächter der Formatwache.
const { analysiere } = require('./pruefe_datenstruktur.js');
function datenDateien(wurzel) {
  const liste = fs.readdirSync(path.join(wurzel, '_engine/daten')).filter(f => f.endsWith('.js'))
    .map(f => path.join(wurzel, '_engine/daten', f));
  const laufe = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(e => {
    const q = path.join(dir, e.name);
    if (e.isDirectory()) laufe(q);
    else if (/[\\/]pruef-ids[\\/][^\\/]+\.js$/.test(q)) liste.push(q);
  });
  fs.readdirSync(wurzel).filter(d => /^20\d{4}$/.test(d)).forEach(d => laufe(path.join(wurzel, d)));
  return liste;
}
let nr = 0, dateienVergiftet = 0;
datenDateien(KOPIE).forEach(f => {
  const text = fs.readFileSync(f, 'utf8');
  const { werte } = analysiere(text);
  const ziele = werte.filter(w => w.wert.length >= 8 && /\s/.test(w.wert) && /[a-zäöü]{3}/i.test(w.wert));
  if (!ziele.length) return;
  let aus = '', pos = 0;
  for (const w of ziele) {
    aus += text.slice(pos, w.a) + JSON.stringify('<img src=x onerror=__x(' + (++nr) + ')>' + w.wert);
    pos = w.e;
  }
  fs.writeFileSync(f, aus + text.slice(pos), 'utf8');
  dateienVergiftet++;
});
// Bedingungsart (kurzer Code, landet in einem class-Attribut; NSEC-03): mit \x-Escapes
{
  const f = path.join(KOPIE, '202610/Bestellvorgang/ORDERS/pruef-ids/_bedingungen.js');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/art: "[a-z]+"/g,
    'art: "x\\x22\\x3e\\x3cimg src\\x3dx onerror\\x3d__x(0)\\x3e"'), 'utf8');
}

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
  ok(nr > 1000, `Nutzlast in ${nr} Texte aus ${dateienVergiftet} Dateien eingesetzt`);
  ok(await treffer() === 0, `ORDERS (${orders.length} Prüf-IDs): keine Skriptausführung aus der Formular-Meta`);

  // UTILMD-Vollformular: Prüf-IDs mit Antwortcode (STS, EBD-Antwortcodes)
  await page.goto('file://' + path.join(KOPIE, 'Stammdaten/UTILMD/Strom/vollformular.html') + '?stand=202610');
  for (const p of ['55001', '55002', '55003', '55007', '55040']) {
    await page.selectOption('#pruefi', p).catch(() => {});
    await page.evaluate(() => { onPruefi(); });
  }
  ok(await treffer() === 0, 'UTILMD-Vollformular: keine Skriptausführung aus Meta/EBD-Antwortcodes');

  // Validator: Anwendungsfall-Beschreibung und Antwort-Vorschläge, mit allen
  // Golden-Nachrichten der UTILMD Strom 202610 (verschiedene Antwortziele je Prüf-ID)
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, '202610/Stammdaten/UTILMD/Strom/golden/messages.json'), 'utf8'));
  await page.goto('file://' + path.join(KOPIE, 'validator.html'));
  let beschreibungText = false, vorschlaege = 0;
  for (const pid of Object.keys(golden)) {
    await page.fill('#eingabe', golden[pid].replace(/\n/g, ''));
    await page.click("button.go[onclick='starte()']");
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      text: (document.getElementById('erkennung') || {}).textContent || '',
      links: document.querySelectorAll('a[href*="#antwort="]').length,
    }));
    if (/<img src=x/.test(r.text)) beschreibungText = true;
    vorschlaege += r.links;
  }
  ok(beschreibungText, 'Validator zeigt die Nutzlast als Text (Anwendungsfall)');
  ok(vorschlaege > 0, `Validator: ${vorschlaege} Antwort-Vorschläge angezeigt`);
  ok(await treffer() === 0, `Validator (${Object.keys(golden).length} Nachrichten): keine Skriptausführung aus Meta/Antwort-Mappings`);

  // Bedingungshilfe (ORDERS): Popover mit Bedingungstexten und -arten öffnen
  await page.goto('file://' + path.join(KOPIE, 'Bestellvorgang/ORDERS/index.html') + '?stand=202610');
  await page.evaluate(() => { onPruefi(); });
  const knoepfe = await page.$$('.edi-bh-btn, [data-expr]');
  for (const k of knoepfe.slice(0, 60)) await k.click().catch(() => {});
  ok(knoepfe.length > 0, `Bedingungshilfe: ${Math.min(60, knoepfe.length)} Popover geöffnet`);
  ok(await treffer() === 0, 'Bedingungshilfe: keine Skriptausführung aus _bedingungen.js');

  await browser.close();
  fs.rmSync(KOPIE, { recursive: true, force: true });
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
