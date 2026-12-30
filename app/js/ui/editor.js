// Blöcke und Punkte bearbeiten. holen() liefert die Blöcke des Entwurfs.
// grund(): Grundliste, nur im Kurs, für "auch in die Grundliste". datumSchalter: nur in den Grundlisten.
import { esc } from './html.js';
import { frage, eingabe } from './popup.js';
import { icon } from '../icons.js';

const knopf = (akt, name, titel, aus) => `<button type="button" class="ib ${akt}" data-akt="${akt}" aria-label="${titel}" title="${titel}" ${aus ? 'disabled' : ''}>${icon(name)}</button>`;
const html = (bloecke, datumSchalter) => bloecke.map((b, n) => `<div class="karte" data-b="${esc(b.id)}">
  <div class="blockkopf">${knopf('b-weg', 'weg', 'Abschnitt löschen')}<button type="button" class="blockname" data-akt="b-name">${esc(b.titel)}</button>${knopf('b-hoch', 'hoch', 'Abschnitt nach oben', !n)}${knopf('b-runter', 'runter', 'Abschnitt nach unten', n === bloecke.length - 1)}</div>
  ${datumSchalter ? `<label class="zeile klein"><span>hat ein Datum</span><input type="checkbox" class="schalter klein-s" data-datum ${b.datum ? 'checked' : ''}></label>` : ''}
  <div class="zeilen">${b.punkte.map((p, i) => `<div class="edit" data-id="${esc(p.id)}">${knopf('weg', 'weg', 'Löschen')}<button type="button" class="text" data-akt="text">${esc(p.text)}</button>${knopf('hoch', 'hoch', 'Nach oben', !i)}${knopf('runter', 'runter', 'Nach unten', i === b.punkte.length - 1)}<span class="griff" title="Ziehen">${icon('griff')}</span></div>`).join('')}</div>
  <button type="button" class="plus" data-akt="neu">${icon('plus', 18)} Punkt</button></div>`).join('') + `<button type="button" class="btn leise" data-akt="b-neu">${icon('plus', 18)} Abschnitt</button>`;

const schiebe = (l, i, j) => { if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; };

export function editor(host, holen, nachher, { grund, datumSchalter } = {}) {
  const zeichne = () => { host.innerHTML = html(holen(), datumSchalter); };
  host.onclick = async e => {
    const k = e.target.closest('[data-akt]');
    if (!k) return;
    const akt = k.dataset.akt, bl = holen(), karte = k.closest('[data-b]');
    const bi = karte ? bl.findIndex(b => b.id === karte.dataset.b) : -1, b = bl[bi];
    const zeile = k.closest('.edit'), i = zeile ? b.punkte.findIndex(p => p.id === zeile.dataset.id) : -1;
    if (akt === 'neu') {
      const r = await eingabe('Neuer Punkt', '', grund ? { schalter: 'auch in die Vorlage' } : {});
      if (!r) return;
      const p = { id: 'p-' + crypto.randomUUID(), text: r.text };
      b.punkte.push(p);
      if (r.an) {
        let g = grund().find(x => x.id === b.id);
        if (!g) grund().push(g = { ...b, punkte: [] });
        g.punkte.push({ ...p });
      }
    }
    if (akt === 'text') { const r = await eingabe('Punkt ändern', b.punkte[i].text); if (r) b.punkte[i].text = r.text; }
    if (akt === 'weg' && await frage('Punkt löschen?', b.punkte[i].text)) b.punkte.splice(i, 1);
    if (akt === 'hoch') schiebe(b.punkte, i, i - 1);
    if (akt === 'runter') schiebe(b.punkte, i, i + 1);
    if (akt === 'b-neu') { const r = await eingabe('Neuer Abschnitt', ''); if (r) bl.push({ id: 'b-' + crypto.randomUUID(), titel: r.text, datum: true, punkte: [] }); }
    if (akt === 'b-name') { const r = await eingabe('Abschnitt umbenennen', b.titel); if (r) b.titel = r.text; }
    if (akt === 'b-weg' && await frage('Abschnitt löschen?', `"${b.titel}" mit ${b.punkte.length} Punkten.`)) bl.splice(bi, 1);
    if (akt === 'b-hoch') schiebe(bl, bi, bi - 1);
    if (akt === 'b-runter') schiebe(bl, bi, bi + 1);
    nachher(); zeichne();
  };
  host.onchange = e => {
    if (!('datum' in e.target.dataset)) return;
    holen().find(b => b.id === e.target.closest('[data-b]').dataset.b).datum = e.target.checked;
    nachher();
  };
  // Ziehen am Griff, mit Finger und Maus
  host.onpointerdown = e => {
    const griff = e.target.closest('.griff');
    if (!griff) return;
    e.preventDefault();
    const zeile = griff.closest('.edit'), box = zeile.parentElement, b = holen().find(x => x.id === box.closest('[data-b]').dataset.b);
    zeile.classList.add('zieht');
    const bewege = ev => {
      const vor = [...box.children].filter(x => x !== zeile).find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (vor) { if (zeile.nextElementSibling !== vor) box.insertBefore(zeile, vor); }
      else if (box.lastElementChild !== zeile) box.append(zeile);
    };
    const ende = () => {
      removeEventListener('pointermove', bewege); removeEventListener('pointerup', ende); removeEventListener('pointercancel', ende);
      const ids = [...box.children].map(x => x.dataset.id);
      b.punkte.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
      nachher(); zeichne();
    };
    addEventListener('pointermove', bewege); addEventListener('pointerup', ende); addEventListener('pointercancel', ende);
  };
  zeichne();
}
