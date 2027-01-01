// Rückfrage vor dem Austragen, für Kursliste und Kursdetails
import { rolleVon, setzeDabei } from '../zustand.js';
import { frage } from './popup.js';

const NAME = { tl: 'TL', assistenz: 'Assistenz' };

// Austragen vergisst eine festgehaltene Rolle. Nachfragen nur, wenn sie nicht von selbst wiederkäme.
export async function darfAustragen(zustand, id) {
  const k = zustand.kurse.find(x => x.id === id), dann = rolleVon(zustand, setzeDabei(k, false));
  return !k.rolle || k.rolle === dann || frage('Rolle vergessen?',
    `Bei diesem Kurs ist "${NAME[k.rolle]}" gespeichert. Trägst du dich aus und wieder ein, gilt "${NAME[dann]}".`, { ok: 'Austragen' });
}
