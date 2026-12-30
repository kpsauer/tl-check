// Nur in der Testumgebung: Balken mit "Heute" und "Testdaten laden"
import { frage, melde } from './ui/popup.js';
import { importiere } from './sicherung.js';
import { kopieVorher } from './screens/einstellungen.js';

const HEUTE = 'tlc-test-heute';
export const testHeute = () => sessionStorage.getItem(HEUTE);
const setzeHeute = tag => tag ? sessionStorage.setItem(HEUTE, tag) : sessionStorage.removeItem(HEUTE);

export function zeigeTestleiste(ctx) {
  const leiste = document.createElement('div');
  leiste.className = 'testleiste';
  leiste.innerHTML = `<b>TEST</b><label>Heute <input type="date"></label><button type="button">Testdaten laden</button>`;
  document.body.prepend(leiste);
  const feld = leiste.querySelector('input');
  const zeige = () => { feld.value = ctx.heute(); };
  zeige();
  feld.onchange = () => { setzeHeute(feld.value); zeige(); ctx.neuLaden(); };
  leiste.querySelector('button').onclick = async () => {
    if (!await frage('Teststand ersetzen?', 'Alle Daten der Testumgebung werden durch die Testfälle ersetzt.', { ok: 'Ersetzen' })) return;
    const text = await fetch('TEST-stand.json', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '');
    const r = importiere(text, { test: true });
    if (!r.ok) return melde('Laden nicht möglich', 'Die Testdaten ließen sich nicht lesen. Läuft der Testserver?');
    if (!await kopieVorher(ctx, 'vor Import')) return;
    await ctx.aendere(() => r.zustand);
    setzeHeute(JSON.parse(text).stichtag);
    zeige();
    ctx.neuLaden();
  };
}
