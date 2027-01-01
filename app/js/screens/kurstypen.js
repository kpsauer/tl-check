// Meine Kurstypen: je Typ TL (gespeichert als abnahme), Assistenz oder Aus
import { esc, nav, PFAD_EINSTELLUNGEN } from '../ui/html.js';
import { statusVon, setzeStatus } from '../zustand.js';
import { listenstand, LISTENHINWEIS } from '../kurs.js';

const WAHL = [['abnahme', 'TL'], ['assistenz', 'Assistenz'], ['aus', 'Aus']];

const typzeile = (z, t) => `<div class="zeile typstatus stand s-${listenstand(t)}" role="radiogroup" aria-label="${esc(t.name)}"><span>${esc(t.name)}${LISTENHINWEIS[listenstand(t)] ? `<span class="unter">${LISTENHINWEIS[listenstand(t)]}</span>` : ''}</span><div class="wahl">${
  WAHL.map(([w, n]) => `<label><input type="radio" name="s-${esc(t.id)}" value="${w}" data-typ="${esc(t.id)}" ${statusVon(z, t.id) === w ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>`;

const meineTypen = z => ['Kurse', 'Intro', 'Specialties'].map(g => {
  const l = z.typen.filter(t => t.gruppe === g);
  return l.length ? `<h2>${g}</h2>${l.map(t => typzeile(z, t)).join('')}` : '';
}).join('');

export function zeige(host, ctx) {
  host.innerHTML = `${nav({ zurueck: PFAD_EINSTELLUNGEN })}
    <div class="kopf"><h1>Meine Kurstypen</h1></div>
    <div class="karte" id="rechte">${meineTypen(ctx.zustand)}</div>`;
  host.querySelector('#rechte').onchange = e => ctx.aendere(n => setzeStatus(n, e.target.dataset.typ, e.target.value));
}
