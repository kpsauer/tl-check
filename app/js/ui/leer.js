// Platzhalter, wo noch nichts da ist: Icon, Titel, ein Satz und ein Knopf, der weiterhilft (data-tun)
import { esc } from './html.js';
import { icon } from '../icons.js';

export const leer = ({ icon: name, titel, text, knopf }) =>
  `<div class="leer"><div class="kreis">${icon(name, 40)}</div><h3>${esc(titel)}</h3><p>${esc(text)}</p>${knopf ? `<button type="button" class="btn" data-tun>${esc(knopf)}</button>` : ''}</div>`;
