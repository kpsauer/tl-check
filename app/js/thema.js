// Hell, Dunkel oder wie das Gerät
export function effektivesThema(wahl, prefersDark) {
  if (wahl === 'hell' || wahl === 'dunkel') return wahl;
  return prefersDark ? 'dunkel' : 'hell';
}

export const effektiverStil = wahl => wahl === 'meerblau' ? 'meerblau' : 'klassisch';

// Statusleiste des Handys, liest beide Attribute, so ist die Reihenfolge der Aufrufe egal
function faerbeLeiste() {
  const { theme, stil } = document.documentElement.dataset;
  const leiste = document.querySelector('meta[name=theme-color]');
  if (leiste) leiste.content = stil !== 'meerblau' ? '#0f2233' : theme === 'dunkel' ? '#03111c' : '#edf6f9';
}

export function wendeStilAn(wahl) {
  const s = effektiverStil(wahl);
  document.documentElement.dataset.stil = s;
  // Spiegel für den ersten Anstrich
  try { s === 'meerblau' ? localStorage.setItem('tlc-stil', s) : localStorage.removeItem('tlc-stil'); } catch {}
  faerbeLeiste();
  return s;
}

export function wendeThemaAn(wahl) {
  const t = effektivesThema(wahl, matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = t;
  // Spiegel für den ersten Anstrich, bevor der Zustand geladen ist
  try { wahl === 'system' ? localStorage.removeItem('tlc-thema') : localStorage.setItem('tlc-thema', t); } catch {}
  faerbeLeiste();
  return t;
}
