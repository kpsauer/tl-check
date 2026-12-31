// Kalendertage sind lokale Strings JJJJ-MM-TT, nie toISOString (UTC verschiebt den Tag).
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const lies = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const plus = (s, tage) => { const d = lies(s); d.setDate(d.getDate() + tage); return fmt(d); };
export const tageZwischen = (a, b) => Math.round((lies(b) - lies(a)) / 864e5);
export const kurz = s => s ? `${WT[lies(s).getDay()]} ${s.slice(8)}.${s.slice(5, 7)}.` : 'offen';
export const heute = (jetzt = new Date()) => fmt(jetzt);

// Zeichnet nach einem Tageswechsel einmal neu. Während einer Eingabe wartet er bis zum nächsten Mal.
export function tagWaechter(heute, beschaeftigt, zeige) {
  let tag = heute();
  return () => {
    if (heute() === tag || beschaeftigt()) return;
    tag = heute();
    zeige();
  };
}

// Stunde in Ortszeit, zu der GitHub das nächste Mal liest (montags 05:00 UTC, siehe pages.yml)
export function laufStunde(jetzt = new Date()) {
  const d = new Date(jetzt);
  d.setUTCHours(5, 0, 0, 0);
  while (d.getUTCDay() !== 1 || d < jetzt) d.setUTCDate(d.getUTCDate() + 1);
  return d.getHours();
}
