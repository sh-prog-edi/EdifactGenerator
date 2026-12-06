// Erzeugt docs/BEFUNDKENNUNGEN.md aus dem Katalog in _engine/ahb-validator.js.
// Aufruf: node scripts/baue_befundkennungen.js
const fs = require('fs'), path = require('path');
const V = require('../_engine/ahb-validator.js');
const GRUPPEN = { R: 'Rahmen (UNA, UNB, UNH, UNT, UNZ, Marktpartner-ID)', M: 'MIG-Aufbau und Datenelementformate',
  S: 'STS und Antwortcodes (Entscheidungsbäume)', C: 'Codelisten', A: 'AHB (Segmente, Codes, Pflichtangaben)',
  Z: 'Zeitangaben (DTM)' };
const zus = { A: [['A10', 'Muss-Segment fehlt (Liste „Fehlende Muss-Segmente")']] };
let md = `# Befundkennungen des Validators

Jeder Befund des Validators trägt eine feste Kennung \`EG-…\`. Sie bleibt gleich, auch wenn
sich der Wortlaut der Meldung ändert, und wird nie für eine andere Befundart wiederverwendet.
Die Kennungen stehen in der Anzeige vor jeder Meldung und im Prüfbericht (Export CSV/JSON).

Maschinell erzeugt aus \`BEFUND_KATALOG\` in \`_engine/ahb-validator.js\`
(\`node scripts/baue_befundkennungen.js\`) — nicht von Hand pflegen.

`;
for (const [g, titel] of Object.entries(GRUPPEN)) {
  md += `## ${g} — ${titel}\n\n| Kennung | Befundart |\n|---|---|\n`;
  const zeilen = V.BEFUND_KATALOG.filter(k => k[0][0] === g).map(k => [k[0], k[2]]).concat(zus[g] || [])
    .sort((a, b) => a[0].localeCompare(b[0]));
  for (const [id, t] of zeilen) md += `| \`EG-${id}\` | ${t} |\n`;
  md += '\n';
}
md += `## Sonstige\n\n| Kennung | Befundart |\n|---|---|\n| \`EG-R00\` | Nachricht nicht erkannt (nur im Prüfbericht) |\n| \`EG-X00\` | Befund ohne eigene Kennung (Katalog ergänzen) |\n`;
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'BEFUNDKENNUNGEN.md'), md);
console.log('docs/BEFUNDKENNUNGEN.md geschrieben');
