// Datumsräder mit Abbrechen und OK. Der Wert gilt erst mit OK.
import { MONATE, lies, fmt, kurz, heute } from '../datum.js';
import { icon } from '../icons.js';
import { esc } from './html.js';
import { blatt, beiEsc } from './blatt.js';

function fuelleRad(el, von, bis, sel, f) {
  el.innerHTML = '';
  for (let v = von; v <= bis; v++) el.insertAdjacentHTML('beforeend', `<div data-v="${v}" class="${v === sel ? 'sel' : ''}">${f(v)}</div>`);
  const s = el.querySelector('.sel');
  if (s) el.scrollTop = s.offsetTop - 58;
}

// ohneJahr: nur Tag und Monat (Sommerhalbjahr)
export function datumsPicker(host, wert, onChange, { ohneJahr = false, start } = {}) {
  let gilt = wert, y, m, d;
  const teile = s => [y, m, d] = (s || heute()).split('-').map(Number);
  host.innerHTML = `<div class="zeile"><span>${esc(host.dataset.label)}</span><button type="button" class="datum"></button></div>
    <div class="raeder"><div class="rad"></div><div class="rad"></div><div class="rad" ${ohneJahr ? 'hidden' : ''}></div></div>
    <div class="pickerknoepfe" hidden><button type="button" class="btn leise" data-p="nein">${icon('x', 18)} Abbrechen</button><button type="button" class="btn" data-p="ok">OK</button></div>`;
  const k = host.querySelector('.datum'), box = host.querySelector('.raeder'), leiste = host.querySelector('.pickerknoepfe'), raeder = [...box.children];
  const zeige = s => k.textContent = !s ? 'Datum wählen' : ohneJahr ? `${s.slice(8)}.${s.slice(5, 7)}.` : kurz(s) + s.slice(0, 4);
  const tageIm = () => new Date(y, m, 0).getDate();
  function fuelle() {
    d = Math.min(d, tageIm());
    const jetzt = new Date().getFullYear();
    fuelleRad(raeder[0], 1, tageIm(), d, v => v);
    fuelleRad(raeder[1], 1, 12, m, v => MONATE[v - 1]);
    fuelleRad(raeder[2], Math.min(jetzt - 1, y), Math.max(jetzt + 3, y), y, v => v);
  }
  const zu = () => { const war = box.classList.contains('offen'); box.classList.remove('offen'); leiste.hidden = true; zeige(gilt); return war; };
  k.onclick = () => {
    if (box.classList.contains('offen')) return zu();
    teile(gilt || start?.()); box.classList.add('offen'); leiste.hidden = false; fuelle(); beiEsc(zu);
  };
  box.onclick = e => {
    const v = Number(e.target.dataset.v);
    if (!v) return;
    const i = raeder.indexOf(e.target.parentElement);
    [y, m, d] = gescrollt(); // bereits gescrollte Räder nicht zurücksetzen
    if (i === 0) d = v; else if (i === 1) m = v; else y = v;
    fuelle(); zeige(fmt(new Date(y, m - 1, d)));
  };
  const mitte = r => r.children[Math.max(0, Math.min(r.children.length - 1, Math.round(r.scrollTop / 44)))];
  // das versteckte Jahresrad lässt sich nicht scrollen und behält seinen Wert
  const gescrollt = () => {
    const [t, mo] = raeder.map(r => Number(mitte(r).dataset.v));
    const j = ohneJahr ? y : Number(mitte(raeder[2]).dataset.v);
    return [j, mo, Math.min(t, new Date(j, mo, 0).getDate())];
  };
  raeder.forEach(r => r.onscroll = () => {
    if (!box.classList.contains('offen')) return;
    [...r.children].forEach(c => c.classList.toggle('sel', c === mitte(r)));
    const [j, mo, t] = gescrollt();
    zeige(fmt(new Date(j, mo - 1, t)));
    // Zahl der Tage folgt Monat und Jahr
    const tage = new Date(j, mo, 0).getDate();
    if (raeder[0].children.length !== tage) fuelleRad(raeder[0], 1, tage, t, v => v);
  });
  leiste.onclick = e => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (!p) return;
    if (p !== 'ok') return zu();
    [y, m, d] = gescrollt();
    gilt = fmt(new Date(y, m - 1, d));
    zu(); onChange(gilt);
  };
  zeige(gilt);
  return { set: s => { gilt = s; zu(); } };
}

// Datum in einem Blatt: neues Datum oder null (Abbrechen, ESC, daneben tippen)
export function datumsBlatt(titel, wert, zurueck) {
  return new Promise(fertig => {
    let neu = null;
    const d = blatt(`<h3>${esc(titel)}</h3><div class="karte"><div class="feld" data-label="Datum"></div></div>${zurueck ? `<button type="button" class="btn leise" data-zurueck>${esc(zurueck.text)}</button>` : ''}`);
    d.classList.add('datumblatt');
    const host = d.querySelector('.feld');
    datumsPicker(host, wert || heute(), s => { neu = s; d.close(); });
    d.addEventListener('click', e => {
      if (e.target.closest('[data-p="nein"]')) d.close();
      if (e.target.closest('[data-zurueck]')) { neu = zurueck.wert; d.close(); }
    });
    d.addEventListener('close', () => fertig(neu));
    host.querySelector('.datum').click();
  });
}
