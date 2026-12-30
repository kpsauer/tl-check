// Hell, Dunkel oder wie das Gerät
export function effektivesThema(wahl, prefersDark) {
  if (wahl === 'hell' || wahl === 'dunkel') return wahl;
  return prefersDark ? 'dunkel' : 'hell';
}

export function wendeThemaAn(wahl) {
  const t = effektivesThema(wahl, matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = t;
  // Spiegel für den ersten Anstrich, bevor der Zustand geladen ist
  try { wahl === 'system' ? localStorage.removeItem('tlc-thema') : localStorage.setItem('tlc-thema', t); } catch {}
  return t;
}
