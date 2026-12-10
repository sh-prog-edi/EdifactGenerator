// aenderungsliste.js — geänderte WERTE eines Formatwache-Vorschlags, lesbar für das Review
// (Sicherheitsaudit 5, CSEC-04).
//
// Viele Datendateien bestehen aus wenigen, sehr langen Zeilen (validator-registry.js: eine
// Zeile mit über 16 000 Zeichen). Im Pull Request erscheint eine Änderung darin als „eine
// geänderte Zeile“ — was sich geändert hat, sieht man kaum. Dieses Skript zerlegt die
// Daten-Literale vor und nach dem Patch (ohne Code auszuführen, mit dem Zerleger des
// Strukturwächters) und listet je Datei die geänderten, neuen und entfernten Werte mit
// ihrem Pfad auf, zum Beispiel:
//
//   _engine/daten/validator-registry.js — 1 Wert geändert
//     ~ validatorRegistry[3].seite
//         alt: "Rechnungsstellung/INVOIC/index.html?stand=202604"
//         neu: "Rechnungsstellung/INVOIC/index.html?stand=202610"
//
// Die Ausgabe ist ein fertiger Markdown-Codeblock (Zaun länger als jede Backtick-Folge
// im Inhalt, „@“ entschärft): Die Werte stammen aus dem Patch und gelten als
// unvertrauenswürdig — im Codeblock wirken weder Links noch Erwähnungen noch HTML.
//
// Aufruf (im Job „vorschlagen“ nach git apply --index, Wächter vom Stand main):
//   node aenderungsliste.js [--max-zeichen N]   → Markdown auf stdout
'use strict';
const { execFileSync } = require('child_process');
const { zerlege, dekodiereString, ZAHL } = require('./pruefe_datenstruktur.js');

// Zahl nur in der zulässigen Schreibweise als Zahl werten. Jede andere Schreibweise
// („010“, „1e3“, „12371.0“) bleibt als Rohtext mit Warnzeichen stehen — so erscheint sie
// als Änderung, auch wenn Number() denselben Wert liefert (Audit 6, DSEC-02).
const zahl = v => ZAHL.test(v) ? Number(v) : `⚠ Zahl-Schreibweise ${v}`;

// ---- Daten-Literale einer JS-Datei als Werte (ohne Ausführung) -------------------------
// Gleiche Grammatik wie leseLiteral() im Strukturwächter: Strings, Zahlen, true/false/null,
// Arrays, Objekte. Bereiche: „Name = {…}“ bzw. „Name = […]“ auf oberster Klammerebene.
function literalWert(tokens, j) {
  const t = tokens[j];
  if (!t) throw new Error('Ende im Literal');
  if (t.t === 'str') return [dekodiereString(t.v), j + 1];
  if (t.t === 'num') return [zahl(t.v), j + 1];
  if (t.t === 'p' && t.v === '-' && tokens[j + 1] && tokens[j + 1].t === 'num') {
    const w = zahl(tokens[j + 1].v);
    return [typeof w === 'number' ? -w : `⚠ Zahl-Schreibweise -${tokens[j + 1].v}`, j + 2];
  }
  if (t.t === 'id' && (t.v === 'true' || t.v === 'false' || t.v === 'null'))
    return [t.v === 'null' ? null : t.v === 'true', j + 1];
  const ist = (k, v) => tokens[k] && tokens[k].t === 'p' && tokens[k].v === v;
  if (ist(j, '[')) {
    const aus = []; j++;
    while (!ist(j, ']')) {
      const [w, n] = literalWert(tokens, j); aus.push(w); j = n;
      if (ist(j, ',')) j++; else if (!ist(j, ']')) throw new Error('Array unvollständig');
    }
    return [aus, j + 1];
  }
  if (ist(j, '{')) {
    const aus = Object.create(null); j++;
    while (!ist(j, '}')) {
      const s = tokens[j];
      let name = s.t === 'str' ? dekodiereString(s.v) : s.v;
      if (!ist(j + 1, ':')) throw new Error('Objekt unvollständig');
      // doppelter Schlüssel: beide Einträge sichtbar halten (Audit 6, DSEC-01)
      let n2 = 2;
      while (name in aus) name = `${s.t === 'str' ? dekodiereString(s.v) : s.v} ⚠doppelt#${n2++}`;
      const [w, n] = literalWert(tokens, j + 2); aus[name] = w; j = n;
      if (ist(j, ',')) j++; else if (!ist(j, '}')) throw new Error('Objekt unvollständig');
    }
    return [aus, j + 1];
  }
  throw new Error(`unerwartetes Token ${t.t}:${String(t.v).slice(0, 20)}`);
}

function datenAusJs(text) {
  const tokens = zerlege(text);
  const daten = Object.create(null);
  let tiefe = 0, nr = 0;
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (tiefe === 0 && t.t === 'p' && t.v === '=' && tokens[k + 1] && tokens[k + 1].t === 'p' &&
        (tokens[k + 1].v === '{' || tokens[k + 1].v === '[')) {
      let wert, ende;
      try { [wert, ende] = literalWert(tokens, k + 1); } catch (e) { wert = undefined; }
      if (wert !== undefined) {
        // Name: Bezeichner bzw. Eigenschaftskette vor dem „=“ (window.x, var x, x.y)
        let a = k - 1; const teile = [];
        while (a >= 0 && (tokens[a].t === 'id' || (tokens[a].t === 'p' && tokens[a].v === '.'))) { teile.unshift(tokens[a].v); a--; }
        let name = teile.join('').replace(/^(var|let|const)(?=[A-Za-z_$])/, '') || `daten${nr}`;
        if (name in daten) name += `#${nr}`;
        daten[name] = wert; nr++;
        k = ende - 1;
        continue;
      }
    }
    if (t.t === 'p') {
      if (t.v === '{' || t.v === '(' || t.v === '[') tiefe++;
      else if (t.v === '}' || t.v === ')' || t.v === ']') tiefe--;
    }
  }
  return daten;
}

// ---- Pfade und Vergleich ---------------------------------------------------------------
function pfadTeil(k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`; }
function flach(wert, pfad, aus) {
  if (Array.isArray(wert)) wert.forEach((w, i) => flach(w, `${pfad}[${i}]`, aus));
  else if (wert && typeof wert === 'object') {
    const schluessel = Object.keys(wert);
    if (!schluessel.length) aus.set(pfad, '{}');
    schluessel.forEach(k => flach(wert[k], pfad + pfadTeil(k), aus));
  } else aus.set(pfad, wert);
  return aus;
}

// Lange Texte (Golden-Nachrichten, Bedingungstexte): nur die geänderte Stelle mit Umfeld
function zeige(w) { return JSON.stringify(w); }
function unterschied(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || (a.length <= 160 && b.length <= 160))
    return [zeige(a), zeige(b)];
  let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  const umfeld = 30, kurz = (x) => x.length > 240 ? x.slice(0, 240) + '…' : x;
  const aus = (x) => {
    const von = Math.max(0, p - umfeld), bis = Math.min(x.length, x.length - s + umfeld);
    return `[Zeichen ${p + 1}] ` + (von > 0 ? '…' : '') + kurz(JSON.stringify(x.slice(von, bis)).slice(1, -1)) + (bis < x.length ? '…' : '');
  };
  return [aus(a), aus(b)];
}

// Reihenfolge (Audit 6, DSEC-04): erst geänderte, dann entfernte, zuletzt neue Werte —
// viele neue Einträge (neue Prüf-IDs) dürfen eine Änderung an Bestehendem nicht aus der
// gekürzten Liste schieben. Die Obergrenze zählt Einträge, nicht Zeilen.
function vergleiche(alt, neu, maxEintraege) {
  const fa = flach(alt, '', new Map()), fn = flach(neu, '', new Map());
  const kurz = p => p.replace(/^\./, '');
  const geaendert = [], weg = [], neuL = [];
  for (const [p, w] of fn) {
    if (!fa.has(p)) neuL.push(`  + ${kurz(p)} = ${unterschied('', w)[1]}`);
    else if (fa.get(p) !== w) {
      const [x, y] = unterschied(fa.get(p), w);
      geaendert.push(`  ~ ${kurz(p)}\n      alt: ${x}\n      neu: ${y}`);
    }
  }
  for (const [p, w] of fa) if (!fn.has(p)) weg.push(`  - ${kurz(p)} (war ${unterschied(w, '')[0]})`);
  const alle = [...geaendert, ...weg, ...neuL];
  return { eintraege: alle.slice(0, maxEintraege), gesamt: alle.length,
           geaendert: geaendert.length, neuN: neuL.length, weg: weg.length };
}

function lese(text, pfad) {
  if (pfad.endsWith('.json')) return JSON.parse(text);
  return datenAusJs(text);
}

// ---- Hauptprogramm ---------------------------------------------------------------------
function hauptprogramm() {
  const im = process.argv.indexOf('--max-zeichen');
  const maxZeichen = im > 0 ? Number(process.argv[im + 1]) || 25000 : 25000;
  const git = args => execFileSync('git', ['-c', 'core.quotepath=off', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const pfade = git(['diff', '--cached', '--name-only', '--no-renames', '-z', 'HEAD']).split('\0').filter(Boolean);
  // Jede Datei bekommt ihren eigenen Anteil an der Obergrenze (Audit 6, DSEC-04): Viele
  // Änderungen in einer Datei dürfen eine andere Datei nicht aus der Liste schieben.
  const anteil = Math.max(1500, Math.floor(maxZeichen / Math.max(1, pfade.length)));
  const bloecke = [];
  let summe = { geaendert: 0, neuN: 0, weg: 0 }, gekuerzt = 0, ohneWert = 0;
  for (const pfad of pfade) {
    let alt, neu;
    try { alt = lese(git(['show', `HEAD:${pfad}`]), pfad); } catch (e) { alt = null; }
    try { neu = lese(git(['show', `:${pfad}`]), pfad); } catch (e) { neu = null; }
    if (alt === null || neu === null) { bloecke.push(`${pfad} — nicht als Daten lesbar (siehe Wächter)`); continue; }
    const r = vergleiche(alt, neu, 400);
    summe = { geaendert: summe.geaendert + r.geaendert, neuN: summe.neuN + r.neuN, weg: summe.weg + r.weg };
    const zeilen = [`${pfad} — ${r.geaendert} geändert, ${r.neuN} neu, ${r.weg} entfernt`];
    // Datei geändert, aber kein Wert verschieden: nur Schreibweise/Formatierung — oder ein
    // Trick, den der Zerleger nicht als Wertänderung sieht. Rohdiff ansehen (DSEC-02).
    if (r.gesamt === 0) { ohneWert++; zeilen.push('  ⚠ Datei geändert, aber kein Wert verschieden — bitte den Rohdiff dieser Datei prüfen'); }
    let laenge = zeilen[0].length, gezeigt = 0;
    for (const e of r.eintraege) {
      if (laenge + e.length + 1 > anteil) break;
      zeilen.push(e); laenge += e.length + 1; gezeigt++;
    }
    const rest = r.gesamt - gezeigt;
    if (rest > 0) { gekuerzt++; zeilen.push(`  … ${rest} weitere nicht gezeigt — Rohdiff dieser Datei prüfen`); }
    bloecke.push(zeilen.join('\n'));
  }
  let inhalt = bloecke.join('\n\n') || 'keine Datendateien geändert';
  if (inhalt.length > maxZeichen) { gekuerzt++; inhalt = inhalt.slice(0, maxZeichen) + `\n… gekürzt (insgesamt ${inhalt.length} Zeichen)`; }
  inhalt = inhalt.replace(/@/g, '@\u200b');
  let zaun = '````';
  while (inhalt.includes(zaun)) zaun += '`';
  const warnungen = [
    gekuerzt ? `⚠ Liste gekürzt (${gekuerzt}×) — nicht alle Werte sind hier zu sehen.` : '',
    ohneWert ? `⚠ ${ohneWert} Datei(en) geändert ohne erkennbare Wertänderung.` : '',
  ].filter(Boolean).join(' ');
  process.stdout.write(
    `Geänderte Werte: ${summe.geaendert} geändert, ${summe.neuN} neu, ${summe.weg} entfernt ` +
    `(${pfade.length} Datei(en); vom Schreib-Job mit dem Zerleger vom Stand main ermittelt)` +
    (warnungen ? `\n\n**${warnungen}**` : '') + '\n\n' +
    `${zaun}text\n${inhalt}\n${zaun}\n`);
}

module.exports = { datenAusJs, vergleiche, flach };
if (require.main === module) hauptprogramm();
