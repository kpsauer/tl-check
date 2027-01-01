// Vorschau: feste Beispieldaten, nie in der Ablage
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beispiel, waehleJahr } from '../app/js/beispiel.js';
import * as kz from '../app/js/kennzahlen.js';
import { lies } from '../app/js/datum.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const jahrVon = y => { const b = beispiel(`${y}-01-10`, typen); return { ...b, liste: kz.imJahr(b.eintraege, y) }; };
const zahlen = ({ liste }) => [kz.erledigt(liste), kz.liegengeblieben(liste)];

test('Zahlen wie im Mockup', () => {
  assert.deepEqual(zahlen(jahrVon(2027)), [{ tl: { vorbei: 3, alle: 7 }, assistenz: { vorbei: 3, alle: 6 }, punkte: { ok: 118, alle: 240 } }, 5]);
  assert.equal(jahrVon(2027).heute, '2027-06-15');
});

test('spätere Jahre', () => {
  const tage = b => b.eintraege.map(e => lies(e.von).getDay());
  for (let y = 2028; y <= 2032; y++) {
    assert.deepEqual(zahlen(jahrVon(y)), zahlen(jahrVon(2027)), String(y));
    assert.deepEqual(tage(jahrVon(y)), tage(jahrVon(2027)), String(y));
  }
});

test('Kurstage', () => {
  const { liste, heute } = jahrVon(2027), tage = [...new Set(liste.flatMap(e => e.tage))];
  assert.equal(tage.length, 30);
  assert.equal(tage.filter(t => t < heute).length, 14);
});

test('Jahreswahl in der Vorschau', () => {
  waehleJahr(2026, { vorschau: true, ctx: { aendere: () => { throw new Error('geschrieben'); } } });
  const z = { einstellungen: {} };
  waehleJahr(2026, { vorschau: false, ctx: { heute: () => '2027-01-10', aendere: fn => fn(z) } });
  assert.deepEqual(z.einstellungen, { jahr: 2026, jahrIm: 2027 });
});

test('Ablage bleibt unberührt', () => {
  assert.doesNotMatch(readFileSync(new URL('../app/js/beispiel.js', import.meta.url), 'utf8'), /speicher\.js|zustand\.js/);
});
