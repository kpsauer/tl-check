// Start: Stand laden, Screens nach der Route zeigen
import './version.js';
import { UMGEBUNG } from './umgebung.js';
import { route, erstelleRouter } from './router.js';
import { starte, idbAdapter, erstelleAblage, ladeGrundlisten } from './speicher.js';
import { wendeThemaAn, wendeStilAn } from './thema.js';
import { heute, tagWaechter } from './datum.js';
import { zieheBasisNach } from './abgleich.js';
import { legeKopieAn, kopien, wiederherstellen } from './kopien.js';
import { icon } from './icons.js';
import { leereEsc } from './ui/blatt.js';
import { melde } from './ui/popup.js';
import { starteDaumen } from './ui/daumen.js';
import { esc } from './ui/html.js';
import { zeigeRettung } from './rettung.js';
import * as kurse from './screens/kurse.js';
import * as kurs from './screens/kurs.js';
import * as neu from './screens/manuell.js';
import * as grundlisten from './screens/grundlisten.js';
import * as einstellungen from './screens/einstellungen.js';
import * as kurstypen from './screens/kurstypen.js';
import * as einlesen from './screens/einlesen.js';
import * as kennzahlen from './screens/kennzahlen.js';

const SCREENS = { kurse, kurs, neu, grundlisten, kurstypen, einstellungen, einlesen, kennzahlen };
const app = document.getElementById('app');

function fehler(text) {
  app.innerHTML = `<div class="karte fehler"><b>TL-Check kann nicht starten</b><p class="klein">${esc(text)}</p><p class="klein">Es wurde nichts überschrieben.</p></div>`;
}

async function los() {
  const repo = await ladeGrundlisten(() => fetch('data/kurstypen.json'));
  const adapter = idbAdapter(UMGEBUNG.db);
  const r = await starte(adapter, repo, { version: globalThis.APP_VERSION });
  if (r.fehler) {
    fehler(r.fehler);
    return zeigeRettung(app.querySelector('.fehler'), adapter);
  }
  navigator.storage?.persist?.();
  const kanal = 'BroadcastChannel' in self ? new BroadcastChannel(UMGEBUNG.kanal) : null;
  const ablage = erstelleAblage(adapter, r.zustand,
    () => melde('Speichern fehlgeschlagen', 'Die letzte Änderung ist nicht gesichert. Bitte exportiere deine Daten.'),
    () => kanal?.postMessage('neu'));

  const router = erstelleRouter({ lies: () => location.hash, setze: h => { location.hash = h; }, zeige: () => zeigeRoute() });
  starteDaumen();
  const testleiste = UMGEBUNG.test ? await import('./testleiste.js') : null;
  const ctx = {
    repo,
    get zustand() { return ablage.zustand; },
    aendere: fn => ablage.aendere(fn),
    kopiere: anlass => legeKopieAn(adapter, ablage.zustand, anlass, new Date()),
    kopien: () => kopien(adapter),
    wiederherstelle: zeit => ablage.tausche(z => wiederherstellen(adapter, z, zeit, new Date())),
    heute: () => testleiste?.testHeute() || heute(),
    verlassenErlaubt: (fn, istGeaendert) => router.verlassenErlaubt(fn, istGeaendert),
    neuLaden: () => { wendeDarstellungAn(); zeigeRoute(); },
  };
  function wendeDarstellungAn() {
    wendeThemaAn(ablage.zustand.einstellungen.thema);
    wendeStilAn(ablage.zustand.einstellungen.stil);
  }
  function zeigeRoute(vonAussen = false) {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    leereEsc();
    router.verlassenErlaubt(null);
    zieheBasisNach(ablage, repo, vonAussen);
    const { screen, id } = route(location.hash);
    const host = document.createElement('div'); // frisch, damit keine alten Ereignisse hängen
    app.replaceChildren(host);
    (SCREENS[screen] ?? kurse).zeige(host, ctx, { id });
    scrollTo(0, 0);
  }

  app.addEventListener('click', e => {
    const knopf = e.target.closest('#theme');
    if (!knopf) return;
    const t = document.documentElement.dataset.theme === 'dunkel' ? 'hell' : 'dunkel';
    ablage.aendere(z => { z.einstellungen.thema = t; });
    wendeThemaAn(t);
    knopf.innerHTML = icon(t === 'dunkel' ? 'sonne' : 'mond', 22);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => wendeThemaAn(ablage.zustand.einstellungen.thema));
  addEventListener('hashchange', () => router.wechsel());
  // nach Mitternacht soll "heute" stimmen, ohne einen offenen Editor zu verlieren
  addEventListener('beforeunload', e => { if (router.ungespeichert()) e.preventDefault(); });
  // ein offener Dialog, Editor oder neuer Kurs wird nicht neu gezeichnet
  const beschaeftigt = () => document.querySelector('dialog[open], #leiste:not([hidden])') || ['neu', 'einlesen'].includes(route(location.hash).screen);
  if (kanal) kanal.onmessage = async () => { await ablage.neuLesen(); wendeDarstellungAn(); if (!beschaeftigt()) zeigeRoute(true); };
  const pruefeTag = tagWaechter(() => heute(), beschaeftigt, () => zeigeRoute());
  const wennSichtbar = () => { if (!document.hidden) pruefeTag(); };
  document.addEventListener('visibilitychange', wennSichtbar);
  setInterval(wennSichtbar, 60000); // bleibt die App über Mitternacht offen

  testleiste?.zeigeTestleiste(ctx);
  wendeDarstellungAn();
  zeigeRoute();
}

// im Test ohne Service Worker, damit nie eine alte Datei hängen bleibt
if (!UMGEBUNG.test && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
los().catch(e => fehler(e.message));
