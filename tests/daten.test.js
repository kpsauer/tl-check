import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const owd = typen.find(t => t.id === 'owd');
const doppelt = l => l.filter((x, i) => l.indexOf(x) !== i);

test('alle IDs sind eindeutig', () => {
  assert.deepEqual(doppelt(typen.map(t => t.id)), []);
  for (const t of typen) assert.deepEqual(doppelt(t.bloecke.map(b => b.id)), [], t.id);
  assert.deepEqual(doppelt(typen.flatMap(t => t.bloecke.flatMap(b => b.punkte.map(p => p.id)))), []);
});
test('jeder Typ hat die Pflichtfelder, keine Mockup-Reste', () => {
  for (const t of typen) {
    assert.ok(t.kurz && t.name && ['Kurse', 'Intro', 'Specialties'].includes(t.gruppe), t.id);
    assert.equal(typeof t.info.an, 'boolean');
    assert.ok(!('berechtigt' in t) && !('quelle' in t), t.id);
  }
});
test('OWD hat die erwarteten Blöcke, CMAS optional hinter TG 3+4', () => {
  assert.deepEqual(owd.bloecke.map(b => b.id), ['vor', 'theorie', 'pool', 'fw12', 'fw34', 'cmas', 'ende']);
  const cmas = owd.bloecke.find(b => b.id === 'cmas');
  assert.equal(cmas.option, 'cmas');
  assert.equal(cmas.datum, false);
  assert.deepEqual(cmas.punkte.map(p => p.id), ['owd-cmas-1', 'owd-cmas-3', 'owd-cmas-2']);
});
test('sichtbare Texte ohne Gedankenstriche', () => {
  assert.doesNotMatch(JSON.stringify(typen), /[–—]| - /);
});
