// Blätter von unten und die ESC-Reihenfolge.
// Offene Dialoge schließt der Browser selbst, sonst gilt der zuletzt geöffnete Eintrag.
const escStapel = [];
export const beiEsc = fn => escStapel.push(fn);
export const leereEsc = () => { escStapel.length = 0; };
if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  while (escStapel.length) if (escStapel.pop()()) { e.preventDefault(); return; }
});

export function blatt(html) {
  const d = document.createElement('dialog');
  d.className = 'blatt';
  d.innerHTML = `<div>${html}</div>`;
  d.onclick = e => { if (e.target === d) d.close(); };
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
