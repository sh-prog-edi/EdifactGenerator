// formatstaende.js — Formatstände für die Node-Skripte, aus werkzeuge/formatstaende.json
// (dieselbe Quelle wie werkzeuge/spiegel.py für die Python-Werkzeuge).
'use strict';
const F = require('../werkzeuge/formatstaende.json');

const STAENDE = F.staende.map(e => e.stand);
module.exports = {
  STAENDE,
  JUENGSTER: STAENDE.slice().sort().pop(),
  // Kuratierte UTILMD-Ziele je Formatstand: '202604/Stammdaten/UTILMD/Strom', …
  UTILMD_ZIELE: STAENDE.flatMap(st => F.utilmdZiele.map(z => `${st}/${z}`)),
  EINTRAEGE: F.staende,
};
