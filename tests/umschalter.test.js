import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lage } from '../app/js/ui/daumen.js';
import { zeige } from '../app/js/screens/kurstypen.js';
import { neuerZustand } from '../app/js/zustand.js';

// nav() liest das Thema
globalThis.document = { documentElement: { dataset: {} } };

const wahl = label => ({ querySelector: () => label && { parentElement: label } });

test('die Pille liegt unter dem gewählten Wert', () =>
  assert.deepEqual(lage(wahl({ offsetWidth: 75, offsetLeft: 36 })), { breite: 75, links: 36 }));

test('ohne Auswahl oder unsichtbar gibt es keine Pille', () => {
  assert.equal(lage(wahl(null)), null);
  assert.equal(lage(wahl({ offsetWidth: 0, offsetLeft: 0 })), null);
});

test('Meine Kurstypen sagt TL statt Abnahme, gespeichert bleibt der alte Wert', () => {
  const typ = { id: 'owd', kurz: 'OWD', name: 'Open Water Diver', gruppe: 'Kurse', info: { an: false, text: '' }, bloecke: [] };
  const host = { innerHTML: '', querySelector: () => ({}) };
  zeige(host, { zustand: neuerZustand([typ]) });
  assert.match(host.innerHTML, /value="abnahme"[^>]*checked><span>TL<\/span>/);
  assert.doesNotMatch(host.innerHTML, /Abnahme/);
});
