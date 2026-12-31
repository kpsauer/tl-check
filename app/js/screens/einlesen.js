// Einlesen: veröffentlichte Termine holen, Änderungen prüfen und übernehmen
import { esc, nav, PFAD_EINSTELLUNGEN, zahl } from '../ui/html.js';
import { icon } from '../icons.js';
import { kurz, laufStunde } from '../datum.js';
import { frage, melde } from '../ui/popup.js';
import { kursName } from '../kurs.js';
import { vergleiche, wendeAn, merkeStand, pruefeTermine, nichtGeprueft, nrText } from '../einlesen.js';
import { kopieVorher } from './einstellungen.js';

// Workflow im öffentlichen Repo, dort "Run workflow" (GitHub-Login nötig)
const LAUF = 'https://github.com/kpsauer/tl-check/actions/workflows/pages.yml';
const SCHALTBAR = ['neu', 'termin', 'nummer', 'verknuepfen'];

const zwei = n => String(n).padStart(2, '0');
const zeit = iso => {
  const d = new Date(iso);
  return !iso || Number.isNaN(d.getTime()) ? 'ohne Datum' : `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}. ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
};
const hole = async pfad => {
  const r = await fetch(pfad, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

export function zeige(host, ctx) {
  host.innerHTML = `${nav({ zurueck: PFAD_EINSTELLUNGEN })}
    <div class="kopf"><h1>Einlesen</h1></div>
    <div id="quellen"></div>
    <p class="klein lauf">GitHub liest die Webseite montags ab etwa ${laufStunde()} Uhr.<br><a href="${LAUF}" target="_blank" rel="noopener">Jetzt lesen lassen ${icon('extern', 14)}</a></p>
    <div id="ergebnis"></div>
    <div class="leiste" id="leiste" hidden><button type="button" class="btn leise" id="abbrechen">Abbrechen</button><button type="button" class="btn" id="uebernehmen">Übernehmen</button></div>`;
  const q = s => host.querySelector(s);
  let typen = [], termine = null, liste = [], angefragt = [], gewaehlt = new Set(), laeuft = false;

  const typ = id => ctx.zustand.typen.find(t => t.id === id);
  const name = id => { const t = typ(id); return !t ? id : id === 'owd' ? 'OWD' : t.name; };

  function zeigeQuellen() {
    q('#quellen').innerHTML = typen.length ? `<div class="karte">${typen.map(id => {
      const s = ctx.zustand.quellen[id];
      const stand = !s?.gelesen ? 'noch nie gelesen' : `${s.fehler ? 'Stand' : 'gelesen'} ${zeit(s.gelesen)} · ${s.anzahl ?? 0} ${s.anzahl === 1 ? 'Kurs' : 'Kurse'}`;
      return `<div class="zeile quelle"><span><b>${esc(name(id))}</b><br><span class="klein">${esc(stand)}</span>${s?.fehler ? '<br><span class="hinw">Letzter Abruf fehlgeschlagen, alter Stand bleibt</span>' : ''}</span><button type="button" class="lesen" data-lesen="${esc(id)}" aria-label="${esc(name(id))} einlesen" ${laeuft ? 'disabled' : ''}>${icon('neuladen')}</button></div>`;
    }).join('')}</div><button type="button" class="btn alle-lesen" data-lesen="" ${laeuft ? 'disabled' : ''}>Alle einlesen</button>` : '';
  }

  const meldung = (art, bild, titel, text) =>
    `<div class="karte meld rand-${art}">${icon(bild, 22)}<span><b>${esc(titel)}</b><span class="klein">${esc(text)}</span></span></div>`;

  const zeile = (text, klein = '', a) => `<label class="z"><span>${text}${klein ? `<br>${klein}` : ''}</span>${a
    ? `<input type="checkbox" class="schalter klein-s" data-key="${esc(a.key)}" data-typ="${esc(a.typ)}" ${gewaehlt.has(a.key) ? 'checked' : ''}>` : ''}</label>`;
  const karte = (titel, zeilen) => `<div class="karte aenderung"><b>${titel}</b>${zeilen}</div>`;
  const klein = t => `<span class="klein">${esc(t)}</span>`;

  const termineText = (t, werte) => t.bloecke.filter(b => b.datum && werte[b.id]).map(b => kurz(werte[b.id])).join(' · ');
  const badgeText = l => (l ?? []).map(b => ` <span class="pill">${esc(b)}</span>`).join('');
  const blockName = (kurs, t, id) => (kurs.eigen?.bloecke ?? t.bloecke).find(b => b.id === id)?.titel ?? id;

  // Zeilen einer Änderung an einem vorhandenen Kurs
  function kursZeilen(a, kurs, t) {
    if (a.art === 'termin') return zeile(`${esc(blockName(kurs, t, a.blockId))}: ${a.alt ? kurz(a.alt) : 'offen'} → ${kurz(a.neu)}`,
      a.vonHandAuf ? `<span class="hinw">Von dir auf ${kurz(a.vonHandAuf)} gesetzt, bleibt ohne Haken so</span>` : '', a);
    if (a.art === 'nummer') return zeile(`Heißt auf der Seite jetzt Nr. ${a.neu}`, kurs.zusatz ? klein('Dein Zusatz bleibt') : '', a);
    if (a.art === 'verknuepfen') return zeile(`Passt zum Web-Kurs${nrText(a.web)}`,
      klein(a.web.nr === undefined ? 'Verknüpfen: Haken bleiben' : `Verknüpfen: wird zu ${name(a.typ)} Nr. ${a.web.nr}, Haken bleiben`), a);
    if (a.art === 'badges') return [...a.neu.filter(b => !a.alt.includes(b)).map(b => zeile(`Badge "${esc(b)}" ist auf der Seite dazugekommen`)),
      ...a.alt.filter(b => !a.neu.includes(b)).map(b => zeile(`Badge "${esc(b)}" ist auf der Seite entfallen`))].join('');
    if (a.art === 'verschwunden') return zeile('Steht nicht mehr auf der Seite', klein('Wird markiert, nicht gelöscht'));
    return zeile('Steht wieder auf der Seite', klein('Die Markierung entfällt'));
  }

  function gruppe(id) {
    const t = typ(id), eigene = liste.filter(a => a.typ === id);
    if (!eigene.length) return '';
    const neue = eigene.filter(a => a.art === 'neu'), schalter = eigene.filter(a => SCHALTBAR.includes(a.art));
    const jeKurs = new Map();
    for (const a of eigene.filter(a => a.kursId)) jeKurs.set(a.kursId, [...(jeKurs.get(a.kursId) ?? []), a]);
    const karten = [...jeKurs].map(([kursId, l]) => {
      const kurs = ctx.zustand.kurse.find(k => k.id === kursId);
      return kurs ? karte(esc(kursName(kurs, t)), l.map(a => kursZeilen(a, kurs, t)).join('')) : '';
    }).join('');
    const unklar = eigene.filter(a => a.art === 'unklar').map(a => karte(`${esc(name(id))}${nrText(a.web)} auf der Seite`,
      zeile(a.mehrere ? 'Nicht eindeutig: mehrere deiner Kurse haben diese Termine' : 'Nicht eindeutig: mehrere Kurse der Seite passen zu deinem', klein('Bitte selbst prüfen')))).join('');
    const alle = schalter.length ? `<label class="alle-wahl"><span class="t">alle</span> <input type="checkbox" class="schalter klein-s" data-alle="${esc(id)}" ${schalter.every(a => gewaehlt.has(a.key)) ? 'checked' : ''}></label>` : '';
    return `<h2 class="gruppe"><span class="t">${esc(name(id))}</span>${neue.length ? zahl(`${neue.length} neu`) : ''}${alle}</h2>`
      + (neue.length ? `<div class="karte">${neue.map(a => zeile(`${nrText(a.web).trim() || 'Neuer Kurs'}${badgeText(a.web.badges)}`, klein(termineText(t, a.web.termine)), a)).join('')}</div>` : '')
      + karten + unklar;
  }

  function zeigeErgebnis() {
    const feld = q('#ergebnis');
    // nur Unklares: da gibt es nichts zu übernehmen
    q('#leiste').hidden = liste.every(a => a.art === 'unklar');
    if (!termine) { feld.innerHTML = ''; return; }
    const kaputt = nichtGeprueft(angefragt, termine).map(name);
    const fehlt = kaputt.length ? `${kaputt.join(' und ')} konnte nicht geprüft werden.` : '';
    if (!liste.length) {
      feld.innerHTML = meldung(fehlt ? 'fehl' : 'gut', fehlt ? 'warnung' : 'haken', 'Keine Änderungen', fehlt || 'Alles ist auf dem Stand der Seite.');
      return;
    }
    const hilfe = liste.some(a => SCHALTBAR.includes(a.art)) ? '<div class="klein hilfe">An wird übernommen, aus bleibt wie bisher.</div>' : '';
    feld.innerHTML = (fehlt ? meldung('fehl', 'warnung', 'Nicht alles geprüft', fehlt) : '') + hilfe
      + ctx.zustand.typen.map(t => gruppe(t.id)).join('');
  }

  const zeichne = () => { zeigeQuellen(); zeigeErgebnis(); };

  // nur: Kurstyp einer Zeile, leer für alle
  async function lies(nur) {
    if (laeuft) return;
    laeuft = true; termine = null; liste = []; zeichne();
    let daten = null, offline = false;
    try {
      daten = await hole('data/termine.json');
      if (!pruefeTermine(daten)) daten = null;
    } catch (e) { offline = e instanceof TypeError; }
    laeuft = false;
    if (!host.isConnected) return;
    if (!daten) {
      zeigeQuellen();
      const staende = Object.values(ctx.zustand.quellen).map(s => s.gelesen).filter(Boolean).sort();
      const bleibt = staende.length ? `Es bleibt beim Stand vom ${zeit(staende[0])}.` : 'Es wurde noch nichts eingelesen.';
      q('#ergebnis').innerHTML = offline ? meldung('fehl', 'keinnetz', 'Kein Netz', bleibt) : meldung('fehl', 'warnung', 'Termine nicht lesbar', bleibt);
      return;
    }
    termine = { quellen: Object.fromEntries(Object.entries(daten.quellen).filter(([id]) => (!nur || id === nur) && typ(id))) };
    angefragt = nur ? [nur] : [...new Set([...typen, ...Object.keys(termine.quellen)])];
    await ctx.aendere(z => merkeStand(z, termine));
    liste = vergleiche(ctx.zustand, termine, ctx.heute());
    gewaehlt = new Set(liste.filter(a => a.vorausgewaehlt).map(a => a.key));
    zeichne();
  }

  async function uebernehmen() {
    const n = gewaehlt.size;
    const was = !n ? 'Deine Termine und Nummern bleiben. Hinweise gelten als gesehen.'
      : `${n === 1 ? '1 Änderung wird' : `${n} Änderungen werden`} übernommen. Haken und "Ich bin TL" bleiben.`;
    if (!await frage('Termine übernehmen?', `${was} Vorher wird eine Kopie angelegt.`, { ok: 'Übernehmen' })) return;
    if (!await kopieVorher(ctx, 'vor Einlesen', 'Einlesen abgebrochen')) return;
    let veraltet = false;
    await ctx.aendere(z => {
      // ein anderes Fenster kann den Stand inzwischen geändert haben, dann gilt die gezeigte Liste nicht mehr
      if (JSON.stringify(vergleiche(z, termine, ctx.heute())) !== JSON.stringify(liste)) { veraltet = true; return z; }
      return wendeAn(z, liste, gewaehlt);
    });
    if (veraltet) await melde('Nicht übernommen', 'Dein Stand hat sich inzwischen geändert. Bitte neu einlesen.');
    ctx.neuLaden();
  }

  host.addEventListener('click', e => {
    const knopf = e.target.closest('[data-lesen]');
    if (knopf) lies(knopf.dataset.lesen);
  });
  host.addEventListener('change', e => {
    const { key, alle } = e.target.dataset;
    const setze = k => e.target.checked ? gewaehlt.add(k) : gewaehlt.delete(k);
    if (key) setze(key);
    else if (alle) liste.filter(a => a.typ === alle && SCHALTBAR.includes(a.art)).forEach(a => setze(a.key));
    else return;
    zeigeErgebnis();
  });
  q('#abbrechen').onclick = () => { termine = null; liste = []; zeichne(); };
  q('#uebernehmen').onclick = uebernehmen;

  // welche Quellen es gibt, steht im Repo
  fetch('data/quellen.json').then(r => r.json()).then(l => {
    typen = l.map(x => x.typ).filter(typ);
    zeigeQuellen();
  }).catch(() => {
    typen = Object.keys(ctx.zustand.quellen).filter(typ);
    zeigeQuellen();
  });
}
