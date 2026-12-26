// pruefe_datenstruktur.js — Strukturwächter der Formatwache (Sicherheitsaudit 2,
// NSEC-01/NSEC-02, 08.12.2026).
//
// Ein Vorschlag der Formatwache entsteht im Job „aufbereiten“, der fremde BDEW-Dokumente
// verarbeitet. Die erlaubten Dateien sind JavaScript, das jede Seite lädt. Eine Prüfung
// nur der Dateinamen oder eine Mustersuche im Quelltext lässt deshalb ausführbaren Code
// durch. Dieser Wächter prüft stattdessen die STRUKTUR:
//
//  1. Jede geänderte Datei muss im Index den Status M haben und Modus 100644 behalten
//     (keine neuen, gelöschten, umbenannten, kopierten Dateien, keine Symlinks, keine
//     Modusänderung). Umbenennungen werden mit --no-renames als Löschung sichtbar.
//  2. Jede geänderte .js-Datei wird in Tokens zerlegt. Daten-Bereiche sind reine
//     Literale (Objekt/Array aus Strings, Zahlen, true/false/null) direkt nach „=“ auf
//     oberster Ebene. Alles AUSSERHALB der Daten-Bereiche (Tokens samt Zeilenumbrüchen)
//     muss mit dem Stand vor dem Patch (HEAD) übereinstimmen. Damit ändert ein Vorschlag
//     nur Werte, nie Code.
//  3. Die Werte werden dekodiert (\x3c, < …) und auf HTML-/Skriptmuster geprüft.
//     Gemeldet wird jeder NEUE Text mit Muster (der schon vorhandene Bestand enthält
//     bewusst HTML-Vorlagen, z. B. in _produktpaket.js) sowie jeder Schlüssel __proto__.
//  4. .json-Dateien müssen gültiges JSON sein, ebenfalls ohne neue Muster-Texte.
//
// Aufruf (nach git apply --index, im Repository-Wurzelordner):
//   node scripts/pruefe_datenstruktur.js
// Exportiert die Zerlegung für pruefe_daten_html.js und die Tests.
'use strict';
const { execFileSync } = require('child_process');

// „//“ und „\\“ (Audit 5, CSEC-02): protokollrelative Adressen („//host/x.html“), Adressen
// mit Schema („https://…“) und UNC-Pfade („\\host\x“). Kein Datentext enthält sie (Stand
// 10.12.2026: 0 von 1,38 Mio. Texten); als Seitenpfad führten sie auf fremde Rechner.
const MUSTER = /<[a-z!\/?]|javascript\s*:|data\s*:\s*text\/html|\bon[a-z]{3,}\s*=|[\/\\]{2}/i;
// Browser entfernen beim Auswerten einer URL Tabulator und Zeilenumbrüche („java<TAB>script:“
// wird zu „javascript:“), andere Stellen übergehen Steuer- und unsichtbare Zeichen. Die
// Muster werden deshalb zusätzlich auf den bereinigten Text angewandt (Audit 4, BSEC-02).
const UNSICHTBAR = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u2060\ufeff]/g;
function gefaehrlich(s) { return MUSTER.test(s) || MUSTER.test(String(s).replace(UNSICHTBAR, '')); }
const SCHLUESSELWORTE_VOR_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new',
  'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

class Zerlegungsfehler extends Error {}

// ---------------------------------------------------------------------------------------
// Zerlegung in Tokens. Jedes Token: {t: Art, v: Text, nl: Zeilenumbruch davor, a: Anfang,
// e: Ende}. Arten: str, tpl, num, id, re, p (Satzzeichen). Kommentare und Leerraum
// erzeugen kein Token, setzen aber nl.
// ---------------------------------------------------------------------------------------
function zerlege(text) {
  const tokens = [];
  let i = 0, nl = false;
  const n = text.length;
  const istZeilenende = c => c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029';
  const vorher = () => tokens.length ? tokens[tokens.length - 1] : null;
  const regexErlaubt = () => {
    const t = vorher();
    if (!t) return true;
    if (t.t === 'num' || t.t === 'str' || t.t === 'tpl' || t.t === 're') return false;
    if (t.t === 'id') return SCHLUESSELWORTE_VOR_REGEX.has(t.v);
    return !(t.v === ')' || t.v === ']' || t.v === '}');
  };
  const push = (t, a, e) => { tokens.push({ t, v: text.slice(a, e), nl, a, e }); nl = false; };

  // Template-Literal ab Position a (auf dem Backtick); liefert Ende hinter dem Backtick.
  function template(a) {
    let j = a + 1;
    while (j < n) {
      const c = text[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return j + 1;
      if (c === '$' && text[j + 1] === '{') {
        // eingebetteten Ausdruck rekursiv bis zur passenden Klammer zerlegen
        const innen = zerlegeBis(j + 2);
        j = innen;
        continue;
      }
      j++;
    }
    throw new Zerlegungsfehler('Template-Literal ohne Ende');
  }
  // Zerlegt ab Position a bis zur schließenden „}“ auf eigener Ebene (für ${…}).
  function zerlegeBis(a) {
    const sub = zerlegeAb(text, a, true);
    return sub;
  }
  function zerlegeAb(src, start, bisKlammer) {
    // eigene, kleine Schleife; teilt sich die Logik über rekursiven Aufruf von schritt()
    let tiefe = 0;
    i = start;
    while (i < n) {
      const vorI = i;
      const t = schritt();
      if (t === null) { if (i === vorI) throw new Zerlegungsfehler('Stillstand'); continue; }
      if (bisKlammer) {
        if (t.v === '{' && t.t === 'p') tiefe++;
        else if (t.v === '}' && t.t === 'p') {
          if (tiefe === 0) { tokens.pop(); return i; }
          tiefe--;
        }
      }
    }
    if (bisKlammer) throw new Zerlegungsfehler('${…} ohne Ende');
    return i;
  }
  // Liest ein Token ab i; liefert das Token oder null (Leerraum/Kommentar).
  function schritt() {
    const c = text[i];
    if (istZeilenende(c)) { nl = true; i++; return null; }
    if (c === ' ' || c === '\t' || c === '\v' || c === '\f' || c === ' ' || c === '﻿' || /\s/.test(c)) { i++; return null; }
    if (c === '/' && text[i + 1] === '/') {
      while (i < n && !istZeilenende(text[i])) i++;
      return null;
    }
    if (c === '/' && text[i + 1] === '*') {
      const e = text.indexOf('*/', i + 2);
      if (e < 0) throw new Zerlegungsfehler('Blockkommentar ohne Ende');
      if (/[\n\r\u2028\u2029]/.test(text.slice(i, e))) nl = true;
      i = e + 2;
      return null;
    }
    if (c === '<' && text.startsWith('<!--', i)) throw new Zerlegungsfehler('HTML-Kommentar im Skript');
    if (c === '-' && text.startsWith('-->', i) && (nl || tokens.length === 0)) throw new Zerlegungsfehler('HTML-Kommentar im Skript');
    const a = i;
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && text[j] !== c) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '\n' || text[j] === '\r') throw new Zerlegungsfehler('Zeilenumbruch im String');
        j++;
      }
      if (j >= n) throw new Zerlegungsfehler('String ohne Ende');
      i = j + 1; push('str', a, i); return vorher();
    }
    if (c === '`') {
      const e = template(i);
      // template() hat Tokens des ${…}-Inhalts angehängt; diese wieder entfernen und das
      // ganze Literal als ein undurchsichtiges Token führen (wird nur exakt verglichen).
      while (tokens.length && tokens[tokens.length - 1].a >= a) tokens.pop();
      i = e; push('tpl', a, i); return vorher();
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text[i + 1] || ''))) {
      const m = /^(?:0[xX][0-9a-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)n?/.exec(text.slice(i, i + 64));
      i += m[0].length; push('num', a, i); return vorher();
    }
    if (/[A-Za-z_$À-￿\\]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$À-￿\\]/.test(text[j])) {
        if (text[j] === '\\') throw new Zerlegungsfehler('Unicode-Escape im Bezeichner');
        j++;
      }
      i = j; push('id', a, i); return vorher();
    }
    if (c === '/' && regexErlaubt()) {
      let j = i + 1, klasse = false;
      while (j < n) {
        const d = text[j];
        if (d === '\\') { j += 2; continue; }
        if (istZeilenende(d)) throw new Zerlegungsfehler('Regex mit Zeilenumbruch');
        if (d === '[') klasse = true;
        else if (d === ']') klasse = false;
        else if (d === '/' && !klasse) break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/.test(text[j])) j++;
      i = j; push('re', a, i); return vorher();
    }
    const ops = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=',
      '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=',
      '%=', '&=', '|=', '^=', '<<', '>>', '**'];
    for (const o of ops) if (text.startsWith(o, i)) { i += o.length; push('p', a, i); return vorher(); }
    if ('{}()[];,<>+-*/%&|^!~?:=.@#'.includes(c)) { i++; push('p', a, i); return vorher(); }
    throw new Zerlegungsfehler(`unerwartetes Zeichen U+${c.codePointAt(0).toString(16)}`);
  }

  zerlegeAb(text, 0, false);
  return tokens;
}

// ---------------------------------------------------------------------------------------
// JS-String-Literal dekodieren — nur mit JSON-Escapes (Sicherheitsaudit 3, ASEC-01).
// Eigene Dekodierung aller JS-Escapes ist fehleranfällig: Legacy-Oktal-Escapes wie \74
// („<“) wurden als Ziffern gelesen, der Browser macht daraus HTML. Deshalb positiv:
// erlaubt sind nur die Escapes, die JSON kennt (\" \\ \/ \b \f \n \r \t \uXXXX);
// alles andere (\0, \74, \x3c, \u{…}, \v, Zeilenfortsetzung …) wird abgelehnt.
// Die Dekodierung übernimmt JSON.parse. Strings in einfachen Anführungszeichen (in
// handgeschriebenen Dateien) werden vorher in die JSON-Form gebracht: \' → ', " → \".
// ---------------------------------------------------------------------------------------
const JSON_STRING = /^"(?:[^"\\\n\r]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"$/;
function dekodiereString(lit) {
  let json = lit;
  if (lit[0] === "'") {
    const innen = lit.slice(1, -1);
    json = '"';
    for (let k = 0; k < innen.length; k++) {
      const c = innen[k];
      if (c === '\\') {
        if (innen[k + 1] === "'") { json += "'"; k++; }
        else { json += c + (innen[k + 1] === undefined ? '' : innen[k + 1]); k++; }
      } else if (c === '"') json += '\\"';
      else json += c;
    }
    json += '"';
  } else if (lit[0] !== '"') throw new Zerlegungsfehler('kein String');
  if (!JSON_STRING.test(json)) throw new Zerlegungsfehler('String mit unzulässiger Escape-Sequenz (nur JSON-Escapes erlaubt)');
  return JSON.parse(json);
}

// ---------------------------------------------------------------------------------------
// Reines Literal ab Token-Index k lesen. Liefert {ende, texte[]} oder null, wenn der
// Ausdruck kein reines Literal ist. texte enthält alle dekodierten Strings (Schlüssel
// und Werte); schluesselProto meldet einen Schlüssel __proto__.
// ---------------------------------------------------------------------------------------
// Zahl-Schreibweise (Audit 6, DSEC-01/02): nur Ganzzahlen ohne führende Null, ohne
// Komma, Exponent, Hex/Oktal/Binär und Trennstriche. Alle Zahlen in den Datendateien
// halten sich daran (Stand 10.12.2026: 6 044 von 6 044). „010“ ist im Browser 8 (alte
// Oktalschreibweise), „12370e3“ ist 12 370 000, „12371.0“ liest Python als Kommazahl —
// solche Schreibweisen täuschten Wächter, Änderungsliste und Review über den Wert.
const ZAHL = /^(0|[1-9][0-9]*)$/;

function leseLiteral(tokens, k) {
  const texte = [];
  const werte = [];   // String-Tokens in Wert-Position (für Tests: gezielt ersetzen)
  const zahlen = [];  // Zahl-Tokens mit unzulässiger Schreibweise (DSEC-01/02)
  const doppelt = []; // doppelte Schlüssel in einem Objekt (DSEC-01)
  let proto = false;
  function wert(j) {
    const t = tokens[j];
    if (!t) return -1;
    if (t.t === 'str') { const w = dekodiereString(t.v); texte.push(w); werte.push({ a: t.a, e: t.e, wert: w }); return j + 1; }
    if (t.t === 'num') { if (!ZAHL.test(t.v)) zahlen.push(t.v); return j + 1; }
    if (t.t === 'p' && t.v === '-' && tokens[j + 1] && tokens[j + 1].t === 'num') {
      if (!ZAHL.test(tokens[j + 1].v)) zahlen.push('-' + tokens[j + 1].v);
      return j + 2;
    }
    if (t.t === 'id' && (t.v === 'true' || t.v === 'false' || t.v === 'null')) return j + 1;
    if (t.t === 'p' && t.v === '[') {
      j++;
      while (tokens[j] && !(tokens[j].t === 'p' && tokens[j].v === ']')) {
        j = wert(j); if (j < 0) return -1;
        if (tokens[j] && tokens[j].t === 'p' && tokens[j].v === ',') j++;
        else if (!(tokens[j] && tokens[j].t === 'p' && tokens[j].v === ']')) return -1;
      }
      return tokens[j] ? j + 1 : -1;
    }
    if (t.t === 'p' && t.v === '{') {
      j++;
      const namen = new Set();
      while (tokens[j] && !(tokens[j].t === 'p' && tokens[j].v === '}')) {
        const s = tokens[j];
        let name;
        if (s.t === 'str') name = dekodiereString(s.v);
        else if (s.t === 'id' || s.t === 'num') name = s.v;
        else return -1;
        if (s.t === 'num' && !ZAHL.test(s.v)) zahlen.push(s.v);
        // Ein Objekt mit zwei gleichen Schlüsseln: Es gilt der letzte — der erste täuscht.
        if (namen.has(name)) doppelt.push(name);
        namen.add(name);
        if (name === '__proto__') proto = true;
        texte.push(name);
        j++;
        if (!(tokens[j] && tokens[j].t === 'p' && tokens[j].v === ':')) return -1;
        j = wert(j + 1); if (j < 0) return -1;
        if (tokens[j] && tokens[j].t === 'p' && tokens[j].v === ',') j++;
        else if (!(tokens[j] && tokens[j].t === 'p' && tokens[j].v === '}')) return -1;
      }
      return tokens[j] ? j + 1 : -1;
    }
    return -1;
  }
  const ende = wert(k);
  return ende < 0 ? null : { ende, texte, werte, proto, zahlen, doppelt };
}

// ---------------------------------------------------------------------------------------
// Gerüst einer JS-Datei: Token-Folge außerhalb der Daten-Bereiche (mit Zeilenumbruch-
// Kennzeichen). Daten-Bereiche: reines Objekt-/Array-Literal direkt nach „=“ auf
// oberster Klammerebene.
// ---------------------------------------------------------------------------------------
function analysiere(text) {
  const tokens = zerlege(text);
  const geruest = [];
  const texte = [], werte = [], zahlen = [], doppelt = [];
  let proto = false, tiefe = 0, bereiche = 0;
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (tiefe === 0 && t.t === 'p' && t.v === '=' && tokens[k + 1] && tokens[k + 1].t === 'p' &&
        (tokens[k + 1].v === '{' || tokens[k + 1].v === '[')) {
      const lit = leseLiteral(tokens, k + 1);
      if (lit) {
        geruest.push((t.nl ? '\n' : '') + '=', (tokens[k + 1].nl ? '\n' : '') + '«DATEN»');
        lit.texte.forEach(s => texte.push(s));
        lit.werte.forEach(w => werte.push(w));
        zahlen.push(...lit.zahlen); doppelt.push(...lit.doppelt);
        if (lit.proto) proto = true;
        bereiche++;
        k = lit.ende - 1;
        continue;
      }
    }
    if (t.t === 'p') {
      if (t.v === '{' || t.v === '(' || t.v === '[') tiefe++;
      else if (t.v === '}' || t.v === ')' || t.v === ']') tiefe--;
      if (tiefe < 0) throw new Zerlegungsfehler('Klammern unausgeglichen');
    }
    geruest.push((t.nl ? '\n' : '') + t.t + ':' + t.v);
  }
  if (tiefe !== 0) throw new Zerlegungsfehler('Klammern unausgeglichen');
  return { geruest, texte, werte, proto, bereiche, zahlen, doppelt };
}

// Alle Strings eines JSON-Werts (Schlüssel und Werte) einsammeln.
function jsonTexte(wert, aus = [], status = { proto: false }) {
  if (typeof wert === 'string') aus.push(wert);
  else if (Array.isArray(wert)) wert.forEach(w => jsonTexte(w, aus, status));
  else if (wert && typeof wert === 'object') {
    for (const k of Object.keys(wert)) {
      if (k === '__proto__') status.proto = true;
      aus.push(k); jsonTexte(wert[k], aus, status);
    }
  }
  return aus;
}
function analysiereJson(text) {
  const status = { proto: false };
  // JSON.parse legt "__proto__" als eigenen Schlüssel an; zusätzlich roh suchen.
  const wert = JSON.parse(text);
  const texte = jsonTexte(wert, [], status);
  if (/"__proto__"\s*:/.test(text)) status.proto = true;
  // Zahl-Schreibweise und doppelte Schlüssel wie bei JS-Daten (Audit 6, DSEC-01):
  // JSON.parse liest „12371.0“ als 12371 und behält bei doppelten Schlüsseln den letzten.
  const lit = leseLiteral(zerlege(text), 0);
  return { texte, proto: status.proto, zahlen: lit ? lit.zahlen : [], doppelt: lit ? lit.doppelt : [] };
}

// Alle Angaben „hoechsteMakoFileId: <Zahl>“ einer Datei, über die Token gelesen (Audit 6,
// DSEC-01; vorher per Regex auf dem Rohtext). null steht für einen Eintrag, dessen Wert
// keine Zahl ist.
function makoFileIds(text) {
  const tokens = zerlege(text), aus = [];
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    const name = t.t === 'str' ? dekodiereString(t.v) : t.t === 'id' ? t.v : null;
    if (name !== 'hoechsteMakoFileId' || !(tokens[k + 1] && tokens[k + 1].t === 'p' && tokens[k + 1].v === ':')) continue;
    const z = tokens[k + 2];
    aus.push(z && z.t === 'num' && ZAHL.test(z.v) ? Number(z.v) : null);
  }
  return aus;
}

// Prüft eine Datei: alter und neuer Inhalt. Liefert Liste von Befundtexten.
// quellen.lock.json (Sicherheitsaudit 3, ASEC-04): Die Formatwache hängt nur Einträge für
// neue Fassungen an. Bestehende Einträge bleiben unverändert, neue haben eine fileId über
// dem bisherigen Höchstwert (höchstens 5 000 darüber) und gültige Ordner/Dateinamen.
// Ein Eintrag mit sehr hoher fileId machte die Wache sonst dauerhaft blind.
const LOCK_ORDNER = /^(?:eem\/edi_energy_de\/FV\d{4}|wdb\/Wissensdatenbank\/Wissensdatenbank(?:\/[a-z0-9-]+)*)$/;
// Nur PDF: Archive (DOCX, XLSX) lädt die Formatwache nicht, damit entfällt auch die Prüfung auf Zip-Bomben
const LOCK_DATEI = /^[A-Za-z0-9_()+,&-][A-Za-z0-9._()+,&-]{0,195}\.pdf$/;
// erlaubt: Menge der fileIds, die der vertrauenswürdige Job „pruefen“ als Fehlerkorrektur
// gemeldet hat (befund.json, Audit 4, BSEC-03). Ist sie angegeben, darf jeder neue
// Eintrag nur eine dieser fileIds tragen, und der Dateiname endet auf _<fileId>.<Endung>.
// Ohne Angabe (Job „aufbereiten“, Tests) gilt nur die Spanne über dem Höchstwert.
function pruefeLock(alt, neu, erlaubt) {
  const befunde = [];
  const kanon = e => JSON.stringify(Object.keys(e).sort().map(k => [k, e[k]]));
  if (!alt || !Array.isArray(alt.dateien) || !neu || !Array.isArray(neu.dateien)) return ['Lock ohne Liste „dateien“'];
  const ka = Object.keys(alt).sort().join(), kn = Object.keys(neu).sort().join();
  if (ka !== kn || alt.hinweis !== neu.hinweis || alt.erzeugt !== neu.erzeugt) befunde.push('Lock-Kopf geändert');
  const neuSet = new Map();
  neu.dateien.forEach(e => { const k = kanon(e); neuSet.set(k, (neuSet.get(k) || 0) + 1); });
  for (const e of alt.dateien) {
    const k = kanon(e);
    if (!neuSet.get(k)) { befunde.push(`Lock-Eintrag entfernt oder geändert: fileId ${e.fileId}`); continue; }
    neuSet.set(k, neuSet.get(k) - 1);
  }
  const maxAlt = Math.max(0, ...alt.dateien.map(e => e.fileId));
  for (const [k, n] of neuSet) {
    if (!n) continue;
    const e = Object.fromEntries(JSON.parse(k));
    const felder = Object.keys(e).sort().join();
    if (felder !== 'datei,fileId,ordner,sha256' && felder !== 'datei,fileId,ordner,sha256,uebernommen') { befunde.push(`neuer Lock-Eintrag mit Feldern ${felder}`); continue; }
    if (!Number.isInteger(e.fileId) || e.fileId <= maxAlt || e.fileId > maxAlt + 5000)
      befunde.push(`neuer Lock-Eintrag: fileId ${JSON.stringify(e.fileId)} nicht im Bereich ${maxAlt + 1}…${maxAlt + 5000}`);
    else if (erlaubt && !erlaubt.has(e.fileId))
      befunde.push(`neuer Lock-Eintrag: fileId ${e.fileId} ist keine gemeldete Fehlerkorrektur`);
    if (erlaubt && typeof e.datei === 'string' && !new RegExp(`_${e.fileId}\\.[a-z]+$`).test(e.datei))
      befunde.push(`neuer Lock-Eintrag: Dateiname ${JSON.stringify(e.datei)} endet nicht auf _${e.fileId}.<Endung>`);
    if (typeof e.ordner !== 'string' || !LOCK_ORDNER.test(e.ordner)) befunde.push(`neuer Lock-Eintrag: Ordner ${JSON.stringify(e.ordner)}`);
    if (typeof e.datei !== 'string' || !LOCK_DATEI.test(e.datei)) befunde.push(`neuer Lock-Eintrag: Datei ${JSON.stringify(e.datei)}`);
    if (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256)) befunde.push('neuer Lock-Eintrag: sha256 ungültig');
    if ('uebernommen' in e && !(typeof e.uebernommen === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.uebernommen)))
      befunde.push('neuer Lock-Eintrag: uebernommen kein Datum');
  }
  return befunde;
}

// Zahl-Schreibweise und doppelte Schlüssel im Stand NACH dem Patch (Audit 6, DSEC-01/02)
function zahlUndSchluessel(b) {
  const aus = [];
  if (b.zahlen && b.zahlen.length)
    aus.push(`Zahl in unzulässiger Schreibweise (nur Ganzzahlen ohne führende Null, Komma oder Exponent): ` +
      b.zahlen.slice(0, 5).map(z => JSON.stringify(z)).join(', '));
  if (b.doppelt && b.doppelt.length)
    aus.push(`doppelter Schlüssel in einem Objekt: ${b.doppelt.slice(0, 5).map(z => JSON.stringify(z)).join(', ')}`);
  return aus;
}

function pruefeDatei(pfad, alt, neu, erlaubt) {
  const befunde = [];
  if (pfad === 'werkzeuge/quellen.lock.json') {
    let a, b;
    try { a = JSON.parse(alt); b = JSON.parse(neu); } catch (e) { return [`kein gültiges JSON (${e.message})`]; }
    befunde.push(...pruefeLock(a, b, erlaubt));
  }
  // Höchste übernommene fileId der Startseite: darf nur auf eine gemeldete Korrektur
  // steigen (Audit 4, BSEC-03) — sonst meldete die Seite „Prüfgrundlage aktuell“.
  // Über die Token gelesen und genau einmal (Audit 6, DSEC-01).
  if (pfad === '_engine/daten/dokumentenstand.js' && erlaubt) {
    let la, ln;
    try { la = makoFileIds(alt); ln = makoFileIds(neu); } catch (e) { la = ln = []; }
    if (ln.length !== 1 || ln[0] === null)
      befunde.push(`hoechsteMakoFileId ${ln.length}-mal bzw. nicht als einfache Zahl angegeben`);
    else {
      const va = la.length === 1 ? la[0] : null, vn = ln[0];
      if (vn !== va && !(va !== null && vn > va && erlaubt.has(vn)))
        befunde.push(`hoechsteMakoFileId ${va} → ${vn}: keine gemeldete Fehlerkorrektur`);
    }
  }
  if (pfad.endsWith('.json')) {
    let a, b;
    try { b = analysiereJson(neu); } catch (e) { return [`kein gültiges JSON (${e.message})`]; }
    try { a = analysiereJson(alt); } catch (e) { a = { texte: [] }; }
    if (b.proto) befunde.push('Schlüssel __proto__');
    befunde.push(...zahlUndSchluessel(b));
    const bekannt = new Set(a.texte);
    b.texte.filter(s => !bekannt.has(s) && gefaehrlich(s)).slice(0, 5)
      .forEach(s => befunde.push(`neuer Text mit HTML-/Skriptmuster: ${JSON.stringify(s).slice(0, 120)}`));
    return befunde;
  }
  if (!pfad.endsWith('.js')) return ['Dateityp nicht erlaubt'];
  let a, b;
  try { a = analysiere(alt); } catch (e) { return [`Stand vor dem Patch nicht zerlegbar (${e.message})`]; }
  try { b = analysiere(neu); } catch (e) { return [`nicht zerlegbar (${e.message})`]; }
  if (a.geruest.length !== b.geruest.length || a.geruest.some((x, k) => x !== b.geruest[k])) {
    let k = 0;
    while (k < a.geruest.length && a.geruest[k] === b.geruest[k]) k++;
    befunde.push(`Code außerhalb der Daten geändert (erste Abweichung bei Token ${k}: ` +
      `vorher ${JSON.stringify(a.geruest[k] || '–').slice(0, 60)}, ` +
      `jetzt ${JSON.stringify(b.geruest[k] || '–').slice(0, 60)})`);
  }
  if (b.proto && !a.proto) befunde.push('Schlüssel __proto__ in den Daten');
  befunde.push(...zahlUndSchluessel(b));
  const bekannt = new Set(a.texte);
  b.texte.filter(s => !bekannt.has(s) && gefaehrlich(s)).slice(0, 5)
    .forEach(s => befunde.push(`neuer Text mit HTML-/Skriptmuster: ${JSON.stringify(s).slice(0, 120)}`));
  return befunde;
}

// Geänderte Dateien des Index mit Status und Modus (ohne Umbenennungserkennung).
function aenderungen() {
  const roh = execFileSync('git', ['-c', 'core.quotepath=off', 'diff', '--cached', '--raw',
    '--no-renames', '--no-ext-diff', '-z', 'HEAD'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const teile = roh.split('\0');
  const liste = [];
  for (let k = 0; k + 1 < teile.length; k += 2) {
    const kopf = teile[k];
    if (!kopf) break;
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(kopf);
    if (!m) throw new Error(`unerwartete git-Ausgabe: ${kopf}`);
    liste.push({ altModus: m[1], neuModus: m[2], status: m[3], pfad: teile[k + 1] });
  }
  return liste;
}

function hauptprogramm() {
  const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  // --korrekturen <id,id,…>: gemeldete Fehlerkorrekturen aus der Job-Ausgabe von „pruefen“
  // (Audit 5, CSEC-01). Eine Job-Ausgabe kann kein anderer Job verändern.
  // --befund <befund.json>: bisheriger Weg über das Artefakt (BSEC-03) — nur noch für
  // ältere Workflow-Fassungen; das Artefakt kann der Job „aufbereiten“ ersetzen.
  let erlaubt = null;
  const ik = process.argv.indexOf('--korrekturen');
  const ib = process.argv.indexOf('--befund');
  if (ik > 0) {
    const liste = process.argv[ik + 1];
    if (typeof liste !== 'string' || !/^(\d{1,9}(,\d{1,9})*)?$/.test(liste)) {
      console.log(`ABGELEHNT  --korrekturen: ungültige Liste ${JSON.stringify(String(liste)).slice(0, 80)}`);
      process.exit(1);
    }
    erlaubt = new Set(liste ? liste.split(',').map(Number) : []);
    console.log(`Gemeldete Fehlerkorrekturen (Job-Ausgabe): ${[...erlaubt].join(', ') || 'keine'}`);
  } else if (ib > 0) {
    const b = JSON.parse(require('fs').readFileSync(process.argv[ib + 1], 'utf8'));
    erlaubt = new Set((b.korrekturen || []).map(e => e.fileId).filter(Number.isInteger));
    console.log(`Gemeldete Fehlerkorrekturen (befund.json, veraltet): ${[...erlaubt].join(', ') || 'keine'}`);
  }
  let fehler = 0, n = 0;
  for (const a of aenderungen()) {
    n++;
    const melde = text => { fehler++; console.log(`ABGELEHNT  ${a.pfad}: ${text}`); };
    if (a.status !== 'M') { melde(`Status ${a.status} (nur Änderungen bestehender Dateien erlaubt)`); continue; }
    if (a.altModus !== '100644' || a.neuModus !== '100644') { melde(`Modus ${a.altModus} → ${a.neuModus}`); continue; }
    const alt = git(['show', `HEAD:${a.pfad}`]);
    const neu = git(['show', `:${a.pfad}`]);
    pruefeDatei(a.pfad, alt, neu, erlaubt).forEach(melde);
  }
  console.log(`${n} geänderte Datei(en) strukturell geprüft, ${fehler} Befund(e).`);
  process.exit(fehler ? 1 : 0);
}

module.exports = { zerlege, analysiere, analysiereJson, pruefeDatei, pruefeLock, gefaehrlich, dekodiereString, MUSTER, ZAHL, makoFileIds, Zerlegungsfehler };
if (require.main === module) hauptprogramm();
