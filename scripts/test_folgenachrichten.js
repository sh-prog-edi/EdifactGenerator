// End-to-End-Test der Folgenachrichten: aus einer im Generator erzeugten Anmeldung
// 55001 werden die Nachrichten des Use-Cases „Lieferbeginn" angeboten; die Bestätigung
// 55002 wird geöffnet und geprüft, ob die Übernahme stimmt:
//   - Absender und Empfänger sind getauscht,
//   - die Marktlokation ist übernommen,
//   - die Vorgangsnummer der Anmeldung steht als Referenz RFF+TN,
//   - die Bestätigung trägt eine eigene, andere Vorgangsnummer,
//   - Dokumentennummer und Erstellungsdatum sind NICHT übernommen.
// Dazu die Auswahl des Ablaufs, wenn eine Prüf-ID in mehreren vorkommt (REMADV 33001), und
// Folgenachrichten anderer Nachrichtentypen mit den Verweisen, die das AHB verlangt.
const { chromium } = require('playwright');

const ROOT = require('path').join(__dirname, '..');
const MALO = '51238696781';

(async () => {
  const browser = await chromium.launch();
  const fehler = [];
  let geprueft = 0, ok = 0;

  for (const stand of ['202604', '202610']) {
    const page = await browser.newPage();
    page.on('pageerror', e => fehler.push(`${stand}: JS-Fehler ${e.message}`));
    await page.goto(`file://${ROOT}/Stammdaten/UTILMD/Strom/index.html?stand=${stand}`, { waitUntil: 'load' });

    const quelle = await page.evaluate(async ([malo]) => {
      document.getElementById('prufId').value = '55001';
      renderForm();
      // MP-IDs sind nicht mehr vorbelegt - Beispiel-IDs wie fruehere Vorgabe setzen
      ['NAD_MS','NAD_MR'].forEach((id, i) => { const mp = document.getElementById(id); if (mp && !mp.value) mp.value = '990000000000' + (i + 1); });
      document.querySelectorAll('#dynamicForm input[id^="DTM_"]').forEach(el => { if (!el.readOnly) el.value = '01.10.2026'; });
      const loc = document.getElementById('LOC_Z16'); if (loc) loc.value = malo;
      generateEdifact();
      await new Promise(r => setTimeout(r, 80));
      const bereich = document.getElementById('folgeNachrichten');
      const links = Array.from(bereich ? bereich.querySelectorAll('.edi-fn-link') : [])
        .map(a => ({ text: a.textContent, href: a.getAttribute('href') }));
      const nachricht = document.getElementById('edifactOutput').value;
      const ide = (/IDE\+24\+([^']+)'/.exec(nachricht) || [])[1] || '';
      const bgm = (/BGM\+[^+]+\+([^'+]+)/.exec(nachricht) || [])[1] || '';
      return { links, ide, bgm, nachricht };
    }, [MALO]);

    geprueft++;
    if (quelle.links.length >= 8) ok++;
    else fehler.push(`${stand}: nur ${quelle.links.length} Folgenachrichten angeboten (erwartet: mindestens 8)`);

    // Die Stammdatenänderungen des Netzbetreibers an den Lieferanten gehören laut
    // GPKE zum Lieferbeginn und müssen mit angeboten werden.
    const STAMMDATEN = ['55615', '55616', '55617', '55618', '55619', '55620', '55691', '55175', '55225'];
    for (const pid of STAMMDATEN) {
      geprueft++;
      if (quelle.links.some(l => l.text.startsWith(pid))) ok++;
      else fehler.push(`${stand}: Stammdatenänderung ${pid} wird nicht angeboten`);
    }

    // Rollenzuordnung: Nachrichten an den alten Lieferanten kennen dessen MP-ID
    // nicht — der Empfänger muss leer bleiben und als offen gekennzeichnet sein.
    const rollen = await page.evaluate(([n]) => {
      const e = EdiFolgenachrichten.baueEintraege(
        EdiStand.aktiv(), '55001', n);
      return e.eintraege.map(x => ({
        pid: x.pid, an: x.anRolle, von: x.vonRolle,
        abs: x.absender, emp: x.empfaenger, offen: x.offen,
      }));
    }, [quelle.nachricht]);
    const rolleFuer = p => rollen.find(r => r.pid === p) || {};
    const rollenPruefungen = [
      ['55002 an LFN mit bekannter MP-ID', rolleFuer('55002').emp === '9900000000001' && rolleFuer('55002').abs === '9900000000002'],
      ['55010 an LFA ohne MP-ID', rolleFuer('55010').an === 'LFA' && rolleFuer('55010').emp === '' && (rolleFuer('55010').offen || []).indexOf('empfaenger') >= 0],
      ['55011 vom LFA ohne Absender', rolleFuer('55011').abs === '' && rolleFuer('55011').emp === '9900000000002'],
      ['55038 an LFZ ohne MP-ID', rolleFuer('55038').emp === ''],
      ['55616 an LF = LFN aufgelöst', rolleFuer('55616').emp === '9900000000001'],
      ['55616 vom NB als Absender', rolleFuer('55616').abs === '9900000000002'],
    ];
    for (const [name, gut] of rollenPruefungen) {
      geprueft++;
      if (gut) ok++; else fehler.push(`${stand}: Rollenzuordnung – ${name}`);
    }

    for (const pid of ['55002', '55003', '55616']) {
      const treffer = quelle.links.find(l => l.text.startsWith(pid));
      geprueft++;
      if (!treffer) { fehler.push(`${stand}: ${pid} wird nicht angeboten`); continue; }

      const zielSeite = new URL(treffer.href, `file://${ROOT}/Stammdaten/UTILMD/Strom/`).href;
      const zp = await browser.newPage();
      const zFehler = [];
      zp.on('pageerror', e => zFehler.push(e.message));
      await zp.goto(zielSeite, { waitUntil: 'load' });
      await zp.waitForTimeout(400);

      const ergebnis = await zp.evaluate(async () => {
        // Vorbelegte Werte festhalten, bevor die restlichen Pflichtfelder gefüllt werden
        const vorbelegt = {};
        document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
          if (el.value) vorbelegt[el.id] = el.value;
        });
        // Angaben, die aus der Quellnachricht nicht ableitbar sind, übernimmt sonst der
        // Anwender — für den Testlauf werden sie generisch gefüllt.
        document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
          if (el.value || el.readOnly) return;
          const ph = el.placeholder || '';
          el.value = /TT\.MM\.JJJJ HH:MM/.test(ph) ? '01.10.2026 00:00'
                   : /TT\.MM\.JJJJ/.test(ph) ? '01.10.2026'
                   : /ZZRB/.test(ph) ? '30TM' : '51238696781';
        });
        document.querySelectorAll('#kopfFelder select, #posListe select').forEach(el => {
          if (el.value || el.multiple) return;
          const opt = Array.from(el.options).find(o => o.value);
          if (opt) el.value = opt.value;
        });
        document.querySelectorAll('#kopfFelder select[multiple], #posListe select[multiple]').forEach(el => {
          if (Array.from(el.selectedOptions).length) return;
          if (el.options.length) el.options[0].selected = true;
        });
        if (typeof erzeuge === 'function') erzeuge();
        else {
          const btn = Array.from(document.querySelectorAll('button')).find(b => /erzeug/i.test(b.textContent));
          if (btn) btn.click();
        }
        await new Promise(r => setTimeout(r, 120));
        return {
          absender: (document.getElementById('absender') || {}).value || '',
          empfaenger: (document.getElementById('empfaenger') || {}).value || '',
          nachricht: (document.getElementById('ediOut') || {}).value || '',
          vorbelegt,
        };
      });

      const n = ergebnis.nachricht;
      const zielIde = (/IDE\+24\+([^']+)'/.exec(n) || [])[1] || '';
      // Die Ablehnung 55003 führt laut AHB kein LOC-Segment — sie verweist über
      // RFF+TN auf den Vorgang. Die Marktlokation wird dort also zu Recht nicht erwartet.
      const erwarteLoc = ergebnis.nachricht.includes('LOC+Z16') || pid !== '55003';
      // Die Stammdatenänderung 55616 führt laut AHB kein RFF+TN — sie ist keine
      // Antwort auf einen Vorgang, sondern eine eigenständige Mitteilung.
      const erwarteRff = pid !== '55616';
      const pruefungen = [
        ['Absender/Empfänger gemäß Rolle', ergebnis.absender === '9900000000002' && ergebnis.empfaenger === '9900000000001'],
        ['Marktlokation übernommen', !erwarteLoc || n.includes(`LOC+Z16+${MALO}`)],
        ['Vorgangsnummer als RFF+TN übernommen', erwarteRff ? n.includes(`RFF+TN:${quelle.ide}`) : !n.includes('RFF+TN')],
        ['eigene neue Vorgangsnummer', !!zielIde && zielIde !== quelle.ide],
        ['Dokumentennummer nicht übernommen', !n.includes(`+${quelle.bgm}'`) || quelle.bgm === ''],
        ['keine JS-Fehler auf der Zielseite', zFehler.length === 0],
      ];
      const schlecht = pruefungen.filter(p => !p[1]).map(p => p[0]);
      if (schlecht.length) fehler.push(`${stand} ${pid}: ${schlecht.join(', ')}`);
      else ok++;

      // Bestätigungs-Anker (GPKE „Nachbedingung im Erfolgsfall"): Aus der soeben
      // erzeugten Bestätigung 55002 müssen die nachgelagerten Use-Cases angeboten
      // werden — Abrechnungsdaten (55218/55126) und die Stammdatenänderungen des NB.
      if (pid === '55002' && n) {
        const anker = await zp.evaluate(([nachricht]) => {
          const stand2 = EdiFolgenachrichten.standAusPfad();
          const e = EdiFolgenachrichten.baueEintraege(stand2, '55002', nachricht);
          const pk = window.prozessketten[stand2];
          return {
            eintraege: e ? e.eintraege.map(x => ({
              pid: x.pid, abs: x.absender, emp: x.empfaenger,
              uebernommen: x.uebernommen,
              zeiten: (x.zeitscheiben || []).map(z => z.code),
            })) : [],
            ablehnungOhneKette: !EdiFolgenachrichten.schritteFuer(stand2, '55003'),
          };
        }, [n]);
        const ankerFuer = p => anker.eintraege.find(x => x.pid === p);
        for (const zielPid of ['55218', '55126', '55175', '55615', '55616', '55617', '55618', '55620']) {
          geprueft++;
          if (ankerFuer(zielPid)) ok++;
          else fehler.push(`${stand}: 55002 bietet ${zielPid} nicht an`);
        }
        const abr = ankerFuer('55218') || {};
        const ankerPruefungen = [
          ['55218 vom NB an den LFN', abr.abs === '9900000000002' && abr.emp === '9900000000001'],
          ['55218 übernimmt Felder der Bestätigung', (abr.uebernommen || 0) >= 1],
          ['55218 mit Verwendungszeitraum ab Lieferbeginn', (abr.zeiten || []).indexOf('Z49') >= 0],
          ['Ablehnung 55003 löst keine Folge-Use-Cases aus', anker.ablehnungOhneKette],
        ];
        for (const [name, gut] of ankerPruefungen) {
          geprueft++;
          if (gut) ok++; else fehler.push(`${stand}: Bestätigungs-Anker – ${name}`);
        }
      }
      await zp.close();
    }

    // Kündigungsbrücke (GPKE Teil 2, UC „Kündigung", Weitere Anforderungen): Aus der
    // Bestätigung der Kündigung 55017 muss die Anmeldung 55001/55077 angeboten werden —
    // mit dem LFN (Empfänger der 55017) als Absender und dem NB als offenem Empfänger.
    const kuendigung = await page.evaluate(async () => {
      document.getElementById('prufId').value = '55017';
      renderForm();
      // MP-IDs sind nicht mehr vorbelegt - Beispiel-IDs wie fruehere Vorgabe setzen
      ['NAD_MS','NAD_MR'].forEach((id, i) => { const mp = document.getElementById(id); if (mp && !mp.value) mp.value = '990000000000' + (i + 1); });
      document.querySelectorAll('#dynamicForm input[id^="DTM_"]').forEach(el => { if (!el.readOnly) el.value = '15.09.2026'; });
      generateEdifact();
      await new Promise(r => setTimeout(r, 80));
      const n = document.getElementById('edifactOutput').value;
      const stand2 = EdiFolgenachrichten.standAusPfad();
      const e = EdiFolgenachrichten.baueEintraege(stand2, '55017', n);
      const pk = window.prozessketten[stand2];
      const bietet = (p, ziel) => ((pk[p] || {}).ablaeufe || []).some(a => a.schritte.some(s => s.pid === ziel));
      const ohne = p => !bietet(p, '55001');
      return {
        nachricht: n,
        eintraege: e ? e.eintraege.map(x => ({
          pid: x.pid, abs: x.absender, emp: x.empfaenger, offen: x.offen,
          uebernommen: x.uebernommen, herkunft: x.herkunft,
        })) : [],
        kuendigungOhneBruecke: ohne('55016'),
        ablehnungOhneBruecke: ohne('55018'),
        gasBruecke: bietet('44017', '44001'),
      };
    });
    const brueckeFuer = p => kuendigung.eintraege.find(x => x.pid === p) || {};
    const b55001 = brueckeFuer('55001');
    const brueckenPruefungen = [
      ['55001 wird aus der 55017 angeboten', !!b55001.pid],
      ['55077 wird aus der 55017 angeboten', !!brueckeFuer('55077').pid],
      ['55001 mit GPKE-Beleg', /GPKE/.test(b55001.herkunft || '')],
      ['55001: LFN (Empfänger der 55017) wird Absender', b55001.abs === '9900000000002'],
      ['55001: Netzbetreiber unbekannt, Empfänger offen', b55001.emp === '' && (b55001.offen || []).indexOf('empfaenger') >= 0],
      ['55001 übernimmt das Vertragsende (DTM+93) nicht als Ende der befristeten Anmeldung', b55001.uebernommen === 0 && kuendigung.nachricht.includes('DTM+93')],
      ['keine Brücke aus der Kündigung selbst (55016)', kuendigung.kuendigungOhneBruecke],
      ['keine Brücke aus der Ablehnung (55018)', kuendigung.ablehnungOhneBruecke],
      ['Gas: 44017 bietet die Anmeldung 44001 an', kuendigung.gasBruecke],
    ];
    for (const [name, gut] of brueckenPruefungen) {
      geprueft++;
      if (gut) ok++; else fehler.push(`${stand}: Kündigungsbrücke – ${name}`);
    }

    // Mehrere Abläufe: Auswahlfeld; der Ablauf bestimmt Folgenachrichten und Marktrollen,
    // die Wahl übersteht das erneute Erzeugen der Nachricht.
    const auswahl = await page.evaluate(() => {
      const stand2 = EdiFolgenachrichten.standAusPfad();
      const nachricht = "UNH+1+REMADV:D:05A:UN:2.9e'BGM+239+1'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'UNT+5+1'";
      const div = document.body.appendChild(document.createElement('div'));
      const zeige = pruefi => EdiFolgenachrichten.zeige(div, { stand: stand2, pruefi, nachricht });
      const lage = () => ({
        kopf: div.querySelector('.edi-fn-kopf').textContent,
        rollen: (div.querySelector('.edi-fn-rollen') || {}).textContent || '',
        links: Array.from(div.querySelectorAll('.edi-fn-link')).map(a => a.textContent.slice(0, 5)),
      });
      zeige('33001');
      const wahl = div.querySelector('select.edi-fn-ablauf');
      const optionen = Array.from(wahl.options);
      const vorher = lage();
      const ziel = optionen.find(o => o.textContent === 'Netznutzungsabrechnung');
      wahl.value = ziel.value;
      wahl.dispatchEvent(new Event('change'));
      const nachher = lage();
      zeige('33001');
      const erneut = lage();
      const texte = optionen.map(o => o.parentNode.label + '|' + o.textContent);
      const e = { n: EdiFolgenachrichten.ablaeufeFuer(stand2, '33001').length, optionen: texte.length,
                  eindeutig: new Set(texte).size, gruppen: div.querySelectorAll('optgroup').length, vorher, nachher, erneut };
      zeige('55001');
      e.einzeln = !div.querySelector('select');
      div.remove();
      return e;
    });
    for (const [name, gut] of [
      ['33001 bietet jeden Ablauf an', auswahl.n > 10 && auswahl.optionen === auswahl.n && auswahl.gruppen > 3],
      ['jede Auswahl ist unterscheidbar', auswahl.eindeutig === auswahl.n],
      ['Wahl ändert Ablauf und Marktrollen', /Netznutzungsabrechnung/.test(auswahl.nachher.kopf) && auswahl.vorher.kopf !== auswahl.nachher.kopf
        && /LF \(Lieferant\) = 9900000000001/.test(auswahl.nachher.rollen)],
      ['Wahl bleibt beim erneuten Erzeugen', JSON.stringify(auswahl.nachher) === JSON.stringify(auswahl.erneut)],
      ['ein Ablauf: kein Auswahlfeld', auswahl.einzeln],
    ]) {
      geprueft++;
      if (gut) ok++; else fehler.push(`${stand}: Ablaufauswahl – ${name}`);
    }

    // Anderer Nachrichtentyp: [Quelle, Prüf-ID, Ziel, erwartete Vorbelegung (Segment, Wert), darf nirgends stehen]
    const kopf = (typ, bgm, rest) => `UNH+1+${typ}:D:09B:UN:1'BGM+${bgm}'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'${rest}UNT+9+1'`;
    const MELO = 'DE00014545768S0000000000000003054';
    for (const [quelltext, von, nach, soll, nicht] of [
      [kopf('ORDERS', 'Z51+AUFTRAG1', `LOC+172+${MELO}'`), '17116', '19118', [['RFF', 'AUFTRAG1']]],
      // Die Bestätigung des MSB an den NB verweist auf dessen Anfrage, nicht auf den Auftrag des LF
      [kopf('ORDERS', 'Z51+AUFTRAG1', ''), '17115', '19118', [], 'AUFTRAG1'],
      [kopf('ORDERS', '7+ANFRAGE1', `LOC+172+${MELO}'`), '17102', '13018', [['RFF', 'ANFRAGE1'], ['LOC', MELO]]],
      [kopf('INVOIC', '380+RECHNUNG1', "MOA+77:119'MOA+9:100.5'"), '31001', '33001', [['DOC', 'RECHNUNG1'], ['MOA', '100.5']], '119'],
      [kopf('REMADV', '239+AVIS1', "DOC+380+RECHNUNG1'MOA+9:100.5'"), '33002', '29001', [['DOC', 'RECHNUNG1']], 'AVIS1'],
      [kopf('REMADV', '239+AVIS1', "DOC+380+RECHNUNG1'"), '33002', '31004', [['RFF', 'RECHNUNG1']], 'AVIS1'],
      [kopf('QUOTES', '310+ANGEBOT1', "LIN+1++9990001000649:Z01'LIN+2++9990001000649:Z01'"), '15001', '17001', [['RFF', 'ANGEBOT1'], ['RFF', '2']]],
      [kopf('UTILMD', 'E03+MELDUNG1', "IDE+24+VORGANG1'"), '55555', '21047', [['RFF', 'VORGANG1']], 'MELDUNG1'],
      // Fachaudit 3: Bezug nur auf die beantwortete Nachricht (F3-05, F3-06, F3-08), Betrag nach Qualifier (F3-09)
      [kopf('UTILMD', 'E01+MELDUNG1', "IDE+24+VORGANG1'"), '55001', '55011', [], 'VORGANG1'],
      [kopf('UTILMD', 'E02+MELDUNG1', "IDE+24+VORGANG1'"), '55010', '55011', [['RFF', 'VORGANG1']], 'MELDUNG1'],
      [kopf('UTILMD', 'E03+MELDUNG1', "IDE+24+VORGANG1'"), '55615', '21047', [], 'VORGANG1'],
      [kopf('INSRPT', 'Z40', "DOC+293+STOERUNG1'"), '23001', '23004', [['RFF', 'STOERUNG1']]],
      [kopf('INSRPT', 'Z40', "DOC+293+STOERUNG1'"), '23001', '23008', [], 'STOERUNG1'],
      [kopf('INVOIC', '380+RECHNUNG1', "MOA+203:580'MOA+77:33'"), '31005', '31004', [['RFF', 'RECHNUNG1'], ['MOA', '33']], '580'],
      // F3-10: selbst ausgestellte Rechnung, F3-14: Listen- und Vorgangsnummer, F3-23, F3-25
      [kopf('INVOIC', '389+RECHNUNG1', "MOA+77:33'MOA+9:33'"), '31006', '33001', [['DOC', 'RECHNUNG1'], ['MOA', '33'], ['MOA', '-33']]],
      [kopf('UTILMD', 'Z05+MELDUNG1', "IDE+Z01+LISTE1'IDE+24+VORGANG1'"), '55065', '55066', [['Referenzangaben', 'LISTE1'], ['Referenz Vorgangsnummer', 'VORGANG1']]],
      [kopf('IFTSTA', 'Z10+MELDUNG1', "CNI+7'"), '21029', '21030', [['Nachrichtennummer', 'MELDUNG1'], ['Vorgangsnummer', '7']]],
      [kopf('IFTSTA', 'Z10+MELDUNG1', "CNI+1'RFF+ACW:MSCONS1'"), '21038', '21037', [['Referenzangaben', 'MSCONS1']], 'MELDUNG1'],
    ]) {
      const eintrag = await page.evaluate(([t, p, z]) => {
        const st = EdiFolgenachrichten.standAusPfad();
        const alle = EdiFolgenachrichten.ablaeufeFuer(st, p)
          .map((_, i) => EdiFolgenachrichten.baueEintraege(st, p, t, i).eintraege.find(e => e.pid === z)).filter(Boolean);
        const e = alle.find(x => !x.offen.length) || alle[0];
        return e && { href: new URL(e.href, location.href).href, format: e.format };
      }, [quelltext, von, nach]);
      geprueft++;
      if (!eintrag) { fehler.push(`${stand}: ${von} → ${nach} wird nicht angeboten`); continue; }
      const seite = await browser.newPage();
      seite.on('pageerror', e => fehler.push(`${stand} ${nach}: JS-Fehler ${e.message}`));
      await seite.goto(eintrag.href, { waitUntil: 'load' });
      const felder = await seite.evaluate(() => Array.from(document.querySelectorAll('#kopfFelder input, #kopfFelder select, #posListe input, #posListe select'))
        .filter(el => el.value).map(el => [(el.closest('.segblock') || el).textContent.replace(/\s+/g, ' ').trim(), el.value]));
      const mp = await seite.evaluate(() => ['absender', 'empfaenger'].map(id => document.getElementById(id).value));
      await seite.close();
      const fehlt = soll.filter(([seg, wert]) => !felder.some(([t, w]) => t.includes(seg) && w === wert));
      if (!fehlt.length && (mp.includes('9900000000001') || mp.includes('9900000000002')) && !(nicht && felder.some(f => f[1] === nicht))) ok++;
      else fehler.push(`${stand}: ${von} → ${nach}: fehlt ${JSON.stringify(fehlt)}, MP-ID ${mp}, Felder ${JSON.stringify(felder.map(f => [f[0].slice(0, 30), f[1]])).slice(0, 600)}`);
    }
    await page.close();
  }

  await browser.close();
  console.log(`\nFOLGENACHRICHTEN: ${ok}/${geprueft}`);
  fehler.forEach(f => console.log(' -', f));
  process.exit(fehler.length ? 1 : 0);
})();
