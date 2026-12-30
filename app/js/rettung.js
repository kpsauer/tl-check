// Fehlerseite mit Ausweg: gespeicherten Stand als Datei retten oder eine Kopie zurückholen
import { esc } from './ui/html.js';
import { frage, melde } from './ui/popup.js';
import { exportiere } from './sicherung.js';
import { kopien, rette } from './kopien.js';
import { UMGEBUNG } from './umgebung.js';
import { fmt } from './datum.js';

export async function zeigeRettung(karte, adapter) {
  const stand = await adapter.lies().catch(() => null);
  const liste = await kopien(adapter).catch(() => []);
  if (!stand && !liste.length) return;
  const box = document.createElement('div');
  box.className = 'karte';
  box.innerHTML = `${stand ? '<button type="button" class="btn leise" data-datei>Stand als Datei retten</button>' : ''}${liste.map(k => `<div class="zeile"><span>${esc(new Date(k.zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }))}<br><span class="klein">${esc(k.anlass)}</span></span><button type="button" class="kopfknopf" data-zeit="${k.zeit}">Wiederherstellen</button></div>`).join('')}`;
  karte.after(box);
  box.onclick = async e => {
    if (e.target.closest('[data-datei]')) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([exportiere(stand, new Date(), UMGEBUNG)], { type: 'application/json' }));
      a.download = `${UMGEBUNG.test ? 'TEST-' : ''}tl-check-rettung-${fmt(new Date())}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    const zeit = Number(e.target.closest('[data-zeit]')?.dataset.zeit);
    if (!zeit || !await frage('Stand wiederherstellen?', 'Der gespeicherte Stand wird durch die Kopie ersetzt. Er bleibt zusätzlich im Browser liegen.', { ok: 'Wiederherstellen' })) return;
    try { await rette(adapter, zeit); location.reload(); }
    catch { await melde('Wiederherstellen nicht möglich', 'Dein Stand bleibt unverändert.'); }
  };
}
