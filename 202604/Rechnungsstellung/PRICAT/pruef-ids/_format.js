// _format.js - Format-Konfiguration PRICAT (Formatstand 202604), automatisch generiert.
const formatConfig = {
    format: "PRICAT",
    unhKennung: "PRICAT:D:20B:UN:2.0e",
    defaultAbsender: '9900000000001',
    defaultEmpfanger: '9900000000002',
    codevergabe: [
        { prefix: '99', unb: '500', nad: '293', name: 'BDEW' },
        { prefix: '98', unb: '502', nad: '332', name: 'DVGW' },
        { prefix: '4',  unb: '14',  nad: '9',   name: 'GS1' }
    ]
};
if (typeof module !== 'undefined') module.exports = formatConfig;
