// Eigene Rückfragen und Eingaben statt Browsermeldungen. titel und text werden hier escaped.
import { esc } from './html.js';
import { blatt } from './blatt.js';
import { icon } from '../icons.js';
import { GRUPPEN, gruppeFuer } from '../kurs.js';

function popup(inhalt, namen = {}, verdrahte) {
  return new Promise(fertig => {
    const d = document.createElement('dialog');
    d.className = 'popup';
    d.innerHTML = `<form method="dialog">${inhalt}<div class="knoepfe"><button value="nein" type="button">${esc(namen.nein || 'Abbrechen')}</button><button value="ok">${esc(namen.ok || 'OK')}</button></div></form>`;
    d.querySelector('[value=nein]').onclick = () => d.close('nein');
    d.onclose = () => { fertig(d.returnValue === 'ok' ? d : null); d.remove(); };
    verdrahte?.(d);
    document.body.append(d);
    d.showModal();
  });
}

// text: Zeilenumbrüche bleiben erhalten
export const frage = async (titel, text, namen) =>
  !!await popup(`<h3>${esc(titel)}</h3><p style="white-space:pre-line">${esc(text)}</p>`, namen);

export async function melde(titel, text) { await popup(`<h3>${esc(titel)}</h3><p>${esc(text)}</p>`, { nein: 'Schließen' }); }

function vorlagenBlatt(typen, feld, gewaehlt) {
  const d = blatt(`<h3>Basis wählen</h3><input type="search" class="suche" placeholder="Suchen"><div class="inhalt"></div>`);
  const inhalt = d.querySelector('.inhalt'), such = d.querySelector('.suche');
  const zeile = (id, name, kurz = '') => `<button type="button" data-id="${esc(id)}" class="typzeile ${id === feld.dataset.wert ? 'an' : ''}"><span>${esc(name)}</span><span class="klein">${esc(kurz)}</span></button>`;
  const fuelle = () => {
    const s = such.value.toLowerCase();
    const gruppen = ['Kurse', 'Intro', 'Specialties'].map(g => {
      const l = typen.filter(t => t.gruppe === g && (t.kurz + ' ' + t.name).toLowerCase().includes(s));
      return l.length ? `<h2>${g}</h2>` + l.map(t => zeile(t.id, t.name, t.kurz)).join('') : '';
    }).join('');
    inhalt.innerHTML = (s ? '' : '<p></p>' + zeile('', 'Leere Liste')) + (gruppen || (s ? '<p class="klein">Nichts gefunden.</p>' : ''));
  };
  such.oninput = fuelle;
  inhalt.onclick = e => {
    const el = e.target.closest('[data-id]');
    if (!el) return;
    feld.dataset.wert = el.dataset.id;
    feld.querySelector('b').textContent = el.firstElementChild.textContent;
    d.close();
    gewaehlt(typen.find(t => t.id === el.dataset.id));
  };
  fuelle();
}

// Die drei Gruppen als Segmente
export const gruppenWahl = (name, wert) => `<div class="wahl segmente" role="radiogroup" aria-label="Gruppe">${GRUPPEN.map(g => `<label><input type="radio" name="${name}" value="${g}" ${g === wert ? 'checked' : ''}><span>${g}</span></label>`).join('')}</div>`;

// liefert {text, an, vorlage, gruppe} oder null
export async function eingabe(titel, wert, { schalter, vorlagen } = {}) {
  const d = await popup(`<h3>${esc(titel)}</h3><p><input type="text" maxlength="80" value="${esc(wert)}" autofocus></p>
    ${schalter ? `<label class="popzeile"><span>${esc(schalter)}</span><input type="checkbox" class="schalter klein-s"></label>` : ''}
    ${vorlagen ? `<p><button type="button" class="vorlage" data-wert=""><span>Auf Basis: <b>Leere Liste</b></span>${icon('runter')}</button></p>${gruppenWahl('neu-gruppe', gruppeFuer())}` : ''}`,
    {}, d => {
      const k = d.querySelector('.vorlage'), s = d.querySelector('.segmente');
      if (!k) return;
      let vonHand = false; // selbst gewählt bleibt, auch wenn die Vorlage wechselt
      s.onchange = () => { vonHand = true; };
      k.onclick = () => vorlagenBlatt(vorlagen, k, v => { if (!vonHand) s.querySelector(`[value="${gruppeFuer(v)}"]`).checked = true; });
    });
  const text = d?.querySelector('input[type=text]').value.trim();
  return text ? { text, an: !!d.querySelector('.schalter')?.checked, vorlage: d.querySelector('.vorlage')?.dataset.wert || null, gruppe: d.querySelector('.segmente input:checked')?.value } : null;
}
