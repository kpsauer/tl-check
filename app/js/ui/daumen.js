// Gleitende Pille unter dem gewählten Wert eines Umschalters (.wahl)
export function lage(wahl) {
  const label = wahl.querySelector('input:checked')?.parentElement;
  // ausgeblendet hat es keine Breite
  return label?.offsetWidth ? { breite: label.offsetWidth, links: label.offsetLeft } : null;
}

// Einmal beim Start. Screens und Rückfragen müssen davon nichts wissen.
export function starteDaumen() {
  const groesse = new ResizeObserver(eintraege => eintraege.forEach(e => setze(e.target)));
  function setze(wahl) {
    let d = wahl.querySelector('.daumen');
    if (!d) {
      d = document.createElement('i');
      d.className = 'daumen';
      wahl.prepend(d);
      groesse.observe(wahl);
    }
    const l = lage(wahl);
    // nur style ändern: das löst den Beobachter unten nicht wieder aus
    d.style.opacity = l ? 1 : 0;
    if (!l) return;
    d.style.width = `${l.breite}px`;
    d.style.transform = `translateX(${l.links}px)`;
    // erst nach dem ersten Platzieren gleiten, sonst fährt sie beim Öffnen von links ein
    if (!d.classList.contains('gleitet')) requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('gleitet')));
  }
  const alle = () => document.querySelectorAll('.wahl').forEach(setze);
  document.addEventListener('change', alle);
  new MutationObserver(alle).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  alle();
}
