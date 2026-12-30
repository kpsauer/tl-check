// Kleine Helfer für die Screens
import { icon } from '../icons.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Unterseiten der Einstellungen: beide Stufen sind direkt erreichbar
export const PFAD_EINSTELLUNGEN = [{ href: '#/kurse', text: 'Kurse' }, { href: '#/einstellungen', text: 'Einstellungen' }];

// Jede Stufe ist ein eigener Zurück-Link, der Pfeil ist mit antippbar
const pfad = stufen => stufen.map(s => `<a class="klein" href="${s.href}">${icon('zurueck', 18)}${esc(s.text)}</a>`).join('');

// Kopfzeile mit Zurück-Link oder Pfad, Einstellungen und Hell/Dunkel
export const nav = ({ zurueck, zahnrad } = {}) => `<div class="nav">
  ${zurueck ? `<div class="pfad">${pfad([zurueck].flat())}</div>` : '<span></span>'}
  <div class="nav-rechts">${zahnrad ? `<a class="rund" href="#/einstellungen" aria-label="Einstellungen">${icon('zahnrad', 22)}</a>` : ''}<button type="button" id="theme" aria-label="Darstellung wechseln">${icon(document.documentElement.dataset.theme === 'dunkel' ? 'sonne' : 'mond', 22)}</button></div></div>`;
