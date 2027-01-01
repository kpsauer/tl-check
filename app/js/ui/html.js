// Kleine Helfer für die Screens
import { icon } from '../icons.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Unterseiten der Einstellungen: beide Stufen sind direkt erreichbar
export const PFAD_EINSTELLUNGEN = [{ href: '#/kurse', text: 'Kurse' }, { href: '#/einstellungen', text: 'Einstellungen' }];

// Jede Stufe ist ein eigener Zurück-Link, der Pfeil ist mit antippbar
const pfad = stufen => stufen.map(s => `<a class="klein" href="${s.href}">${icon('zurueck', 18)}${esc(s.text)}</a>`).join('');

// Kopfzeile mit Zurück-Link oder Pfad, Einstellungen und Hell/Dunkel
export const nav = ({ zurueck, zahnrad, extra = '' } = {}) => `<div class="nav">
  ${zurueck ? `<div class="pfad">${pfad([zurueck].flat())}</div>` : '<span></span>'}
  <div class="nav-rechts">${extra}${zahnrad ? `<a class="rund" href="#/einstellungen" aria-label="Einstellungen">${icon('zahnrad', 22)}</a>` : ''}<button type="button" id="theme" aria-label="Darstellung wechseln">${icon(document.documentElement.dataset.theme === 'dunkel' ? 'sonne' : 'mond', 22)}</button></div></div>`;

// Ein Chip für alle Anzahlen und den Fortschritt. Stand: laufend, geplant, fertig, grau oder voll, teil, offen
export const zahl = (text, stand = 'grau') => `<span class="zahl ${['voll', 'teil', 'offen'].includes(stand) ? stand : `s-${stand}`}"><b>${esc(text)}</b></span>`;

// Vor jeder aufklappbaren Zeile, derselbe Pfeil wie in der Navigation
export const chevron = () => `<span class="chev">${icon('rechts', 18)}</span>`;
