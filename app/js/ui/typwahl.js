// Kurstyp-Auswahl als Liste (Variante C)
import { esc } from './html.js';
import { blatt } from './blatt.js';
import { eingabe } from './popup.js';
import { icon } from '../icons.js';
import { listenstand, LISTENHINWEIS, filtereTypen } from '../kurs.js';

const CHIPS = [['alle', 'Alle'], ['ok', 'Komplett'], ['vor', 'Vorläufig'], ['leer', 'Ohne Liste']];

// typen: Funktion, die die aktuellen Kurstypen liefert. status(id): abnahme, assistenz oder aus. neu(name, vorlageId, gruppe) legt an und liefert die ID oder null.
export function typwahl(host, { typen, status, wert, waehle, neu }) {
  let aktiv = wert;
  const finde = id => typen().find(t => t.id === id);
  const marke = id => status(id) === 'assistenz' ? ' <span class="pill">Assistenz</span>' : '';
  const unter = t => { const h = LISTENHINWEIS[listenstand(t)]; return h ? `<span class="unter">${h}</span>` : ''; };
  function zeichne() {
    const t = finde(aktiv);
    host.innerHTML = `<button type="button" class="typknopf stand s-${listenstand(t)}"><span>${esc(t.kurz)}${t.kurz === t.name ? '' : ` <span class="klein">${esc(t.name)}</span>`}${marke(t.id)}${unter(t)}</span>${icon('runter')}</button>`;
  }
  // waehle() darf ablehnen (false), dann bleibt die bisherige Auswahl stehen
  const nimm = async id => { if (await waehle(id) !== false) aktiv = id; zeichne(); };
  const neuTyp = async () => {
    const r = await eingabe('Neuer Kurstyp', '', { vorlagen: typen() });
    if (!r) return;
    const id = await neu(r.text, r.vorlage, r.gruppe);
    if (id) await nimm(id);
  };
  function oeffne() {
    const d = blatt(`<h3>Kurstyp wählen</h3><input type="search" class="suche" placeholder="Suchen"><div class="pillen chips">${CHIPS.map(([f, n]) => `<button type="button" data-f="${f}">${n}</button>`).join('')}</div><div class="inhalt"></div><div class="fuss"></div>`);
    const inhalt = d.querySelector('.inhalt'), such = d.querySelector('.suche');
    let filter = 'alle';
    const fuelle = () => {
      d.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('an', b.dataset.f === filter));
      const sicht = filtereTypen(typen(), { suche: such.value, filter, status, aktiv });
      inhalt.innerHTML = ['Kurse', 'Intro', 'Specialties'].map(g => {
        const l = sicht.filter(t => t.gruppe === g);
        return l.length ? `<h2>${g}</h2>` + l.map(t => `<button type="button" data-typ="${esc(t.id)}" class="typzeile stand s-${listenstand(t)} ${t.id === aktiv ? 'an' : ''}"><span>${esc(t.name)}${marke(t.id)}${unter(t)}</span><span class="klein">${esc(t.kurz)}</span></button>`).join('') : '';
      }).join('') || '<p class="klein">Nichts gefunden.</p>';
    };
    d.querySelector('.fuss').innerHTML = neu ? `<button type="button" class="plus" data-neu>${icon('plus', 18)} Kurstyp</button>` : '';
    such.oninput = fuelle;
    d.addEventListener('click', e => {
      const el = e.target.closest('button');
      if (!el) return;
      if (el.dataset.f) { filter = el.dataset.f; fuelle(); }
      else if (el.dataset.typ) { d.close(); nimm(el.dataset.typ); }
      else if ('neu' in el.dataset) { d.close(); neuTyp(); }
    });
    fuelle();
  }
  host.onclick = e => { if (e.target.closest('.typknopf')) oeffne(); };
  zeichne();
}
