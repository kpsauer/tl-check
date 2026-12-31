// Terminmuster der OWD-Kurse
import { lies, plus, tageZwischen } from './datum.js';

export function vorschlag(theorie, { von, bis }) {
  const wt = lies(theorie).getDay();
  const sommer = s => s.slice(5) >= von && s.slice(5) <= bis;
  if (wt === 0) {
    const mi = plus(theorie, 3), s = sommer(mi);
    return { termine: { pool: s ? mi : plus(theorie, 5), fw12: plus(theorie, 6), fw34: plus(theorie, 7) }, art: s ? 'sommer' : 'winter' };
  }
  if (wt === 3) return { termine: { pool: theorie, fw12: plus(theorie, 1), fw34: plus(theorie, 2) }, art: 'ferien' };
  return null;
}

// Welche anderen Termine wandern mit, wenn der Theorietag auf "neu" rückt
export function verschiebeTheorie(kurs, neu, sommer) {
  const alt = kurs.d.theorie;
  if (!alt || !neu) return [];
  const muster = kurs.typ === 'owd' ? vorschlag(neu, sommer)?.termine : null;
  const tage = tageZwischen(alt, neu);
  return Object.entries(kurs.d)
    .filter(([id, d]) => id !== 'theorie' && d)
    .map(([blockId, d]) => ({ blockId, alt: d, neu: muster?.[blockId] ?? plus(d, tage) }))
    .filter(a => a.neu !== a.alt);
}

// Startwert für ein leeres Datumsrad: beim OWD das Muster, sonst der Tag nach dem letzten Abschnitt davor
export function startDatum(typId, bloecke, d, sommer, blockId) {
  const davor = bloecke.slice(0, bloecke.findIndex(b => b.id === blockId)).filter(b => b.datum && d[b.id]).at(-1);
  const muster = typId === 'owd' && d.theorie ? vorschlag(d.theorie, sommer)?.termine[blockId] : null;
  if (muster && (!davor || muster >= d[davor.id])) return muster;
  return davor ? plus(d[davor.id], 1) : '';
}
