// _format.js - Format-Konfiguration CONTRL (Formatstand 202610), automatisch generiert.
const formatConfig = {
    format: "CONTRL",
    unhKennung: "CONTRL:D:3:UN:2.0b",
    defaultAbsender: '9800000000001',
    defaultEmpfanger: '9800000000002',
    codevergabe: [
        { prefix: '99', unb: '500', nad: '293', name: 'BDEW' },
        // DVGW-vergebene Codenummern (98…): UNB/UCI DE0007 = 502 (DVGW Service & Consult)
        { prefix: '98', unb: '502', nad: '332', name: 'DVGW' },
        { prefix: '4',  unb: '14',  nad: '9',   name: 'GS1' }
    ]
};
if (typeof module !== 'undefined') module.exports = formatConfig;
