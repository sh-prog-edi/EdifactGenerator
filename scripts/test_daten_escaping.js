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
  const liste = ['_engine/daten', '_engine/daten/vergleich'].flatMap(d => fs.readdirSync(path.join(wurzel, d))
    .filter(f => f.endsWith('.js')).map(f => path.join(wurzel, d, f)));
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

// Kurze Werte an gezielten Stellen (Sicherheitsaudit 3, ASEC-02): Seitenpfade der
// Registry, PDF-ID und Höchst-ID im Dokumentenstand, AHB-Tabellen von CONTRL/APERAK,
// Produktdaten 55001 — diese erreicht die allgemeine Vergiftung (≥ 8 Zeichen mit
// Leerzeichen) nicht.
const NUTZ = n => '<img src=x onerror=__x(' + n + ')>';
function ersetze(rel, fn) { const f = path.join(KOPIE, rel); fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8')), 'utf8'); }
ersetze('_engine/daten/validator-registry.js', s => s
  .replace('"seite":"Servicenachrichten/CONTRL/index.html?stand=202610"', '"seite":' + JSON.stringify('x">' + NUTZ(901)))
  .replace('"seite":"Servicenachrichten/APERAK/index.html?stand=202610"', '"seite":' + JSON.stringify('x">' + NUTZ(902)))
  .replace('"seite":"Stammdaten/UTILMD/Strom/vollformular.html?stand=202610"', '"seite":' + JSON.stringify('x">' + NUTZ(903) + 'vollformular.html')));
ersetze('_engine/daten/dokumentenstand.js', s => s
  .replace(/pdf: \d+/g, 'pdf: ' + JSON.stringify('1">' + NUTZ(904)))
  .replace(/hoechsteMakoFileId: \d+/, 'hoechsteMakoFileId: ' + JSON.stringify(NUTZ(905))));
const kurzVergiften = (rel, n0) => {
  const f = path.join(KOPIE, rel);
  const text = fs.readFileSync(f, 'utf8');
  const { werte } = analysiere(text);
  let aus = '', pos = 0, n = n0;
  for (const w of werte.filter(w => /[a-zäöü]/.test(w.wert) && w.wert.length >= 3)) {
    aus += text.slice(pos, w.a) + JSON.stringify(NUTZ(n++) + w.wert); pos = w.e;
  }
  fs.writeFileSync(f, aus + text.slice(pos), 'utf8');
};
fs.readdirSync(path.join(KOPIE, '202610/Servicenachrichten/CONTRL/pruef-ids')).filter(f => /^CONTRL_/.test(f))
  .forEach(f => kurzVergiften('202610/Servicenachrichten/CONTRL/pruef-ids/' + f, 910));
fs.readdirSync(path.join(KOPIE, '202610/Servicenachrichten/APERAK/pruef-ids')).filter(f => /^APERAK_/.test(f))
  .forEach(f => kurzVergiften('202610/Servicenachrichten/APERAK/pruef-ids/' + f, 920));
kurzVergiften('202610/Stammdaten/UTILMD/Strom/pruef-ids/_produkte-55001.js', 930);
// Die CONTRL-Regeldateien führen (noch) keine Segmente — für den Test eine Zeile einsetzen,
// damit die AHB-Tabelle überhaupt etwas ausgibt.
ersetze('202610/Servicenachrichten/CONTRL/pruef-ids/CONTRL_Syntaxfehlermeldung_in_der_Nachricht.js', s =>
  s.replace(/segments: \[\s*\]/, 'segments: [' + JSON.stringify({ name: NUTZ(941), status: NUTZ(942), rule: NUTZ(943) }) + ']'));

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

  // Startseite: Dokumentenstand mit PDF-Links und Höchst-ID
  await page.goto('file://' + path.join(KOPIE, 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.getElementById('netzPruefBtn'); if (b) b.click(); });
  await page.waitForTimeout(500);
  ok(await treffer() === 0, 'Startseite: keine Skriptausführung aus dem Dokumentenstand');

  // Versionsvergleich: alle Ansichten und der gespeicherte Bericht
  await page.goto('file://' + path.join(KOPIE, 'versionsvergleich.html') + '#format=ORDERS');
  await page.waitForSelector('#inhalt td');
  await page.check('#redaktionell');
  let zeigtText = false;
  for (const a of ['uebersicht', 'pruefi', 'aenderungen', 'bedingungen', 'schritte', 'mig', 'codelisten', 'ebd']) {
    await page.click(`[data-ansicht=${a}]`);
    zeigtText = zeigtText || /<img src=x/.test(await page.textContent('#inhalt'));
  }
  ok(zeigtText && await treffer() === 0, 'Versionsvergleich: Nutzlast steht als Text da, keine Skriptausführung');
  const [bericht] = await Promise.all([page.waitForEvent('download'), page.click('#speichern')]);
  // „ebd“ ist die letzte Ansicht; der Bericht über das Format enthält alle übrigen
  const berichtDatei = path.join(KOPIE, 'bericht.html');
  await bericht.saveAs(berichtDatei);
  await page.goto('file://' + berichtDatei);
  ok(await page.locator('td').count() > 100 && await treffer() === 0, 'Versionsvergleich: gespeicherter Bericht ohne Skriptausführung');

  // Auswahlblatt der Codelisten (Sicherheitsaudit 7, ESEC-06)
  {
    let blaetter = 0, alsText = 0, einschub = 0;
    for (const [rel, pruefis] of [['Rechnungsstellung/INVOIC', ['31001', '31009']], ['Bestellvorgang/ORDERS', ['17128']], ['Bewegungsdaten/MSCONS', ['13017']]]) {
      await page.goto('file://' + path.join(KOPIE, rel, 'index.html') + '?stand=202610');
      for (const p of pruefis) {
        await page.selectOption('#pruefi', p);
        const r = await page.evaluate(() => {
          const aus = { blaetter: 0, alsText: 0, einschub: 0 };
          for (const k of [...document.querySelectorAll('[data-code-knopf]')].slice(0, 4)) {
            k.click();
            const blatt = document.querySelector('.edi-code');
            if (!blatt) continue;
            aus.blaetter++;
            if (/<img src=x/.test(blatt.textContent)) aus.alsText++;
            aus.einschub += blatt.querySelectorAll('img').length;
          }
          return aus;
        });
        blaetter += r.blaetter; alsText += r.alsText; einschub += r.einschub;
      }
    }
    ok(alsText > 0 && einschub === 0 && await treffer() === 0,
      `Codeauswahl: ${blaetter} Auswahlblätter, Nutzlast steht als Text da, keine Skriptausführung`);
  }

  // CONTRL/APERAK: AHB-Tabelle aller Anwendungsfälle
  for (const rel of ['Servicenachrichten/CONTRL/index.html', 'Servicenachrichten/APERAK/index.html']) {
    await page.goto('file://' + path.join(KOPIE, rel) + '?stand=202610');
    const ucs = await page.evaluate(() => Array.from(document.getElementById('usecase').options).map(o => o.value));
    let zellen = 0;
    for (const uc of ucs) {
      await page.selectOption('#usecase', uc);
      await page.evaluate(() => onUsecase());
      zellen += await page.evaluate(() => document.querySelectorAll('#ahbTabelle td').length);
    }
    ok(zellen > 0 && await treffer() === 0, `${rel}: AHB-Tabelle (${ucs.length} Anwendungsfälle, ${zellen} Zellen) ohne Skriptausführung`);
  }

  // UTILMD-Maske 55001: Produktpaket-Block mit allen Produkten
  await page.goto('file://' + path.join(KOPIE, 'Stammdaten/UTILMD/Strom/index.html') + '?stand=202610');
  await page.selectOption('#prufId', '55001').catch(() => {});
  await page.evaluate(() => { try { renderForm(); } catch (e) {} });
  await page.waitForTimeout(500);
  const pp = await page.evaluate(() => {
    try {
      if (typeof fuegePaketHinzu !== 'function') return -1;
      fuegePaketHinzu();
      const pi = produktpaketState.pakete.length - 1;
      produkte55001.forEach((p, k) => { if (k) fuegeProduktHinzu(pi); produktpaketState.pakete[pi].produkte[k].code = p.code; });
      produktpaketState.pakete[pi].produkte.forEach((x, k) => { x.wert = '"><img src=x onerror=__x(999)>'; });
      regenProduktpaket(true);
      return document.querySelectorAll('#produktpaketContainer option').length;
    } catch (e) { return -2; }
  });
  ok(pp > 0, `UTILMD 55001: Produktpaket-Block aufgebaut (${pp} Optionen)`);
  ok(await treffer() === 0, 'UTILMD 55001: keine Skriptausführung aus Produktdaten und Wertedetail');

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
