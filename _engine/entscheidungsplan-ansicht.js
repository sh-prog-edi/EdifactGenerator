// entscheidungsplan-ansicht.js - Bedienung des Prozessablauf-Entscheidungsplans (global EdiPlanAnsicht):
// Plan wählen, zoomen, als Bild speichern. Dieselbe Ansicht steht ausklappbar in prozesskette.html und
// für sich in entscheidungsplan.html.
//
//   neu(element, { stand, ablauf, alle, plan }) -> { zeige(lauf, { brille, pruefung }), plan() }
//   alle: auch Entscheidungsbäume anbieten, die in der Prozesskette nicht vorkommen
(function (global) {
  "use strict";
  var doc = global.document, P = global.EdiProzesskette, E = global.EdiEntscheidungsplan, esc = global.EdiGrund.esc;
  var TITEL = "Prozessablauf-Entscheidungsplan aus den Daten der Prozesskette";

  function neu(el, o) {
    var A = o.ablauf, pfade = global.ebdPfade[o.stand], codes = global.ebdAntwortcodes[o.stand].ebds;
    var lauf = null, sicht = {}, plan = "kette", zoom = 0, letzte = "", bild = null;
    var eigene = Object.keys(A.ebd).concat([].concat.apply([], A.aufgaben.map(function (a) {
      return [].concat.apply([], a.optionen.map(function (x) { return (x.pruefung || []).map(function (p) { return p.ebd; }); })); })))
      .filter(function (e, i, l) { return pfade[e] && l.indexOf(e) === i; }).sort();
    var name = function (e) { return e + (codes[e] && codes[e].titel ? " " + codes[e].titel : ""); };
    var wahl = function (l) { return l.map(function (e) { return '<option value="' + esc(e) + '">' + esc(name(e)) + "</option>"; }).join(""); };
    if (o.plan && pfade[o.plan]) plan = o.plan;

    el.classList.add("planansicht");
    el.innerHTML = '<div class="planleiste"><label>Plan <select data-was="plan"><option value="kette">Ganze Kette: ' + esc(A.titel) + '</option><optgroup label="Entscheidungsbäume dieser Kette">'
      + wahl(eigene) + "</optgroup>" + (o.alle ? '<optgroup label="Alle Entscheidungsbäume">' + wahl(Object.keys(pfade).filter(function (e) { return eigene.indexOf(e) < 0; }).sort()) + "</optgroup>" : "") + "</select></label>"
      + '<span class="zoom" role="group" aria-label="Größe"><button type="button" data-was="kleiner" aria-label="kleiner">−</button><button type="button" data-was="breite">Einpassen</button><button type="button" data-was="groesser" aria-label="größer">+</button></span>'
      + '<button type="button" data-was="png">Als PNG speichern</button><button type="button" data-was="svg">Als SVG speichern</button><span class="planhinweis" role="status"></span></div>'
      + '<p class="planlegende"></p><div class="planrahmen" tabindex="0" role="region" aria-label="Plan, scrollbar"></div>';
    var rahmen = el.querySelector(".planrahmen"), auswahl = el.querySelector("select"), hinweis = el.querySelector(".planhinweis");
    if (plan !== "kette" && o.alle || eigene.indexOf(plan) >= 0) auswahl.value = plan; else plan = "kette";

    // Gegangener Weg durch einen Entscheidungsbaum; nur mit der Brille dessen, der prüft
    function weg(ebd) {
      if (!lauf) return null;
      var darf = function (a) { return sicht.brille === "ALLE" || sicht.brille === a.rolle; };
      var a = P.naechste(lauf);
      if (a && darf(a) && (a.baeume || []).some(function (b) { return b.ebd === ebd && P.trifftZu(lauf.merkmale, b.wenn) === true; })) {
        // Ohne eigene Antworten nur, was der Ablauf vorgibt: Der Rest ist noch nicht entschieden
        var e = P.pruefe(lauf, a, sicht.pruefung || {}, false), s = e.schritte.filter(function (x) { return x.ebd === ebd; });
        if (s.length || e.offen && e.offen.ebd === ebd) return { schritte: s, offen: e.offen && e.offen.ebd === ebd ? e.offen.nr : "" };
      }
      var treffer = null;
      lauf.entscheidungen.forEach(function (x) {
        var b = P.aufgabe(lauf, x.aufgabe);
        if (darf(b)) P.pruefweg(lauf, P.bisherige(lauf, b)).forEach(function (w) { if (w.ebd === ebd) treffer = { schritte: w.schritte, offen: "" }; });
      });
      return treffer;
    }
    function baue(fest) {
      var kette = plan === "kette", l = lauf || P.neu(A, o.stand, Object.assign(P.beispiellage(o.stand, global.EdiFristen.deutsch(new Date()).tag), { mitLFZ: true }));
      var p = kette ? E.kette(P.ablaufgraph(l)) : E.baum(pfade[plan], (codes[plan] || {}).codes, weg(plan));
      if (kette && !lauf) p.knoten.forEach(function (k) { k.stand = ""; });
      var unter = (kette ? A.titel + ", " + A.umfang : name(plan)) + ", Formatstand " + o.stand;
      return E.zeichne(p, fest ? { fest: true, titel: TITEL, unter: unter } : { name: unter });
    }
    function male() {
      bild = baue(false);
      var links = rahmen.scrollLeft, oben = rahmen.scrollTop;
      rahmen.innerHTML = bild.svg;
      if (!zoom) passeEin(); else setze();
      var w = plan === "kette" ? null : weg(plan);
      el.querySelector(".planlegende").textContent = plan === "kette"
        ? (lauf ? "Grün: gegangener Weg, unabhängig von der Brille. Blass: in diesem Lauf nicht mehr erreichbar. " : "") + "Kästen mit Prüfschritten öffnen ihren Entscheidungsbaum."
        : w ? "Grün: beantwortete Prüfschritte. Blass: nicht mehr erreichbar." : lauf && eigene.indexOf(plan) >= 0 ? "Den gegangenen Weg zeigt die Brille der Rolle, die prüft." : "";
      // Zum aktuellen Schritt nur, wenn er sich geändert hat; sonst bleibt der Ausschnitt stehen
      var jetzt = rahmen.querySelector("[data-aktuell]"), k = plan + "|" + (jetzt ? jetzt.dataset.knoten : "");
      if (k !== letzte) {
        letzte = k;
        var r = rahmen.getBoundingClientRect(), z = (jetzt || rahmen.querySelector(".start")).getBoundingClientRect();
        rahmen.scrollLeft += z.left + z.width / 2 - r.left - r.width / 2;
        rahmen.scrollTop = jetzt ? rahmen.scrollTop + z.top - r.top - r.height * 0.3 : 0;
      } else { rahmen.scrollLeft = links; rahmen.scrollTop = oben; }
    }
    function setze() {
      var s = rahmen.querySelector("svg"); s.setAttribute("width", Math.round(bild.breite * zoom)); s.setAttribute("height", Math.round(bild.hoehe * zoom)); }
    // Anfangs auf die Breite, aber nicht so klein, dass die Schrift unlesbar wird
    function passeEin(ganz) { zoom = Math.min(1, Math.max(ganz ? 0.05 : 0.75, (rahmen.clientWidth - 4) / bild.breite)); setze(); }
    function aendere(f) {
      var alt = zoom, mx = rahmen.scrollLeft + rahmen.clientWidth / 2, my = rahmen.scrollTop + rahmen.clientHeight / 2;
      zoom = Math.min(2.5, Math.max(0.05, zoom * f)); setze();
      rahmen.scrollLeft = mx * zoom / alt - rahmen.clientWidth / 2; rahmen.scrollTop = my * zoom / alt - rahmen.clientHeight / 2;
    }
    function waehle(neuer) { plan = neuer; auswahl.value = neuer; zoom = 0; hinweis.textContent = ""; male(); }

    function speichere(art) {
      var b = baue(true), datei = "Entscheidungsplan_" + (plan === "kette" ? A.id : plan.replace(/\W/g, "_")) + "_" + o.stand + "." + art;
      var bytes = new Blob([(art === "svg" ? '<?xml version="1.0" encoding="UTF-8"?>\n' : "") + b.svg], { type: "image/svg+xml" });
      var fertig = function (blob, name) { global.EdiSpeichern.lade(name, blob, blob.type); hinweis.textContent = "Gespeichert: " + name; };
      if (art === "svg") return fertig(bytes, datei);
      // Doppelte Auflösung, begrenzt auf das, was Browser als Zeichenfläche zulassen
      var f = Math.min(2, 16000 / Math.max(b.breite, b.hoehe), Math.sqrt(1.2e8 / (b.breite * b.hoehe)));
      var url = URL.createObjectURL(bytes), img = new Image(), nein = function () { URL.revokeObjectURL(url); hinweis.textContent = "Das PNG ließ sich nicht erzeugen. Bitte als SVG speichern."; };
      img.onerror = nein;
      img.onload = function () {
        var c = doc.createElement("canvas"); c.width = Math.round(b.breite * f); c.height = Math.round(b.hoehe * f);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (x) { if (!x) return nein(); URL.revokeObjectURL(url); fertig(x, datei); }, "image/png");
      };
      img.src = url;
    }

    el.addEventListener("click", function (ev) {
      var k = ev.target.closest(".k[data-ebd]"), b = ev.target.closest("button[data-was]"), was = b && b.dataset.was;
      if (k) return waehle(k.dataset.ebd);
      if (was === "kleiner") aendere(0.8); else if (was === "groesser") aendere(1.25); else if (was === "breite") passeEin(true);
      else if (was) speichere(was);
    });
    auswahl.addEventListener("change", function () { waehle(auswahl.value); });
    el.addEventListener("keydown", function (ev) {
      var k = ev.target.closest(".k[data-ebd]");
      if (k && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); waehle(k.dataset.ebd); rahmen.focus(); }
    });
    return { zeige: function (l, s) { lauf = l; sicht = s || {}; male(); }, plan: function () { return plan; } };
  }

  global.EdiPlanAnsicht = { neu: neu, TITEL: TITEL };
})(window);
