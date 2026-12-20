// analyse_seiten_pflichtgruppen.js — Werkzeug (kein Regressionstest, läuft mehrere Minuten):
// Befüllt auf den Engine-Generatorseiten jede Prüf-ID wie test_engine_pages.js, erzeugt die
// Nachricht und prüft sie mit dem Validator (EdiImportPruefung). Ausgegeben werden ganz
// fehlende Pflichtgruppen (EG-A11) und sonstige fehlende Muss-Segmente.
// Aufruf: node scripts/analyse_seiten_pflichtgruppen.js
//   STAND=202604,202610   Formatstände (Vorgabe 202610)
//   SEITEN=Pfad,Pfad      eigene Seitenliste (z. B. Stammdaten/UTILMD/Gas/vollformular.html)
//   FM=1                  fehlende Muss-Segmente je Prüf-ID auflisten
//   LEER=1                ohne Befüllung erzeugen
const { chromium } = require('playwright');const path=require('path');const fs=require('fs');
// Befüllung wie scripts/test_engine_pages.js (Funktion befuelle von dort übernommen).
const quelle = fs.readFileSync(path.join(__dirname, 'test_engine_pages.js'), 'utf8');
eval(quelle.slice(quelle.indexOf('async function befuelle'), quelle.indexOf('(async () =>')));
const ROOT=path.join(__dirname,'..');
const SEITEN=process.env.SEITEN?process.env.SEITEN.split(','):['Berichte/IFTSTA','Berichte/INSRPT','Rechnungsstellung/COMDIS','Rechnungsstellung/INVOIC','Rechnungsstellung/PRICAT','Rechnungsstellung/REMADV','Stammdaten/PARTIN','Stammdaten/UTILTS','Bestellvorgang/ORDERS','Bestellvorgang/ORDRSP','Bestellvorgang/ORDCHG','Bestellvorgang/QUOTES','Bestellvorgang/REQOTE','Bewegungsdaten/MSCONS'];
const ZUSATZ=['_engine/daten/codelisten.js','_engine/daten/af-regeln.js','_engine/daten/bedingung-eval.js','_engine/daten/ahb-ergaenzungen.js','_engine/ahb-validator.js','_engine/import-pruefung.js'];
(async()=>{const b=await chromium.launch();const page=await b.newPage();const erg={};
for(const stand of (process.env.STAND||require('./formatstaende.js').JUENGSTER).split(',')) for(const s of SEITEN){
  await page.goto('file://'+path.join(ROOT,s.endsWith('.html')?s:s+'/index.html')+'?stand='+stand);
  for(const z of ZUSATZ) await page.addScriptTag({path:path.join(ROOT,z)});
  const pruefis=await page.evaluate(()=>Array.from(document.getElementById('pruefi').options).map(o=>o.value).filter(Boolean));
  for(const p of pruefis){
    await page.selectOption('#pruefi',p);await page.evaluate(()=>onPruefi());
    if(!process.env.LEER) await befuelle(page);
    await page.evaluate(()=>erzeuge());
    const r=await page.evaluate(async()=>{const edi=document.getElementById('ediOut').value; if(!edi) return {leer:true};
       const e=await EdiImportPruefung.pruefe(edi); if(e.fehler) return {fehler:e.fehler};
       return {a11:(e.res.fehlendeMuss||[]).filter(m=>/fehlt vollständig/.test(m)), fm:(e.res.fehlendeMuss||[]).filter(m=>!/fehlt vollständig/.test(m)), meta:!!e.meta};});
    if(r.leer||r.fehler){console.log(s,p,JSON.stringify(r));continue;}
    if(!r.meta) console.log(s,p,'ohne Meta'); global.n=(global.n||0)+1; global.fmz=(global.fmz||0)+r.fm.length; if(r.fm.length && process.env.FM) console.log(s,p,r.fm.join(' | '));
    r.a11.forEach(m=>{const k=s.split('/')[1]+' '+m.replace(/ — .*/,'');erg[k]=(erg[k]||[]).concat(p)});
  }
}
console.log('geprüft',global.n,'fehlende Muss-Segmente (sonst):',global.fmz);Object.entries(erg).forEach(([k,v])=>console.log(v.length,k,v.slice(0,6).join(',')));
await b.close();})();
