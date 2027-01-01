// Schmale Zeile über der Kursliste: vorbei von alle, aufgeklappt TL und Assistenz
import { chevron } from './html.js';
import { zaehle } from '../kennzahlen.js';
import { bogen, legende } from './grafik.js';

const STATUS = [['vorbei', 'vorbei', 'var(--gut)'], ['laeuft', 'läuft', 'var(--warn)'], ['kommt', 'kommt', 'var(--akzent)']];

function rollenBogen(liste, rolle, name) {
  const alle = zaehle(liste, { rolle });
  const teile = STATUS.map(([s, wort, farbe]) => [zaehle(liste, { rolle, status: s }) / (alle || 1), farbe, `${wort}: ${zaehle(liste, { rolle, status: s })}`]);
  return bogen(teile, { g: 140, dicke: 21, mitte: zaehle(liste, { rolle, status: 'vorbei' }), unter: `von ${alle}`, klein: name, zahlen: true });
}

export function kennzeile(liste, offen) {
  const balken = STATUS.map(([s, wort, farbe]) => {
    const n = zaehle(liste, { status: s });
    return n ? `<i style="flex:${n};background:${farbe}" title="${wort}: ${n}">${n}</i>` : '';
  }).join('');
  return `<details class="karte kzeile" ${offen ? 'open' : ''}><summary>${chevron()}<b>${zaehle(liste, { status: 'vorbei' })}/${liste.length}</b><span class="kz-balken">${balken}</span></summary>
    <div class="kz-boegen">${rollenBogen(liste, 'tl', 'TL')}${rollenBogen(liste, 'assistenz', 'Assistenz')}</div>
    ${legende(STATUS.map(([, wort, farbe]) => [wort, farbe]))}<a class="kz-mehr" href="#/kennzahlen">Alle Kennzahlen ›</a></details>`.replace('"karte kzeile" >', '"karte kzeile">');
}
