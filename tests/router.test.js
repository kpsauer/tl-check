import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erstelleRouter, route } from '../app/js/router.js';

function aufbau() {
  const u = { hash: '#/grundlisten', gezeigt: [], fragen: 0 };
  u.router = erstelleRouter({ lies: () => u.hash, setze: h => { u.hash = h; }, zeige: h => u.gezeigt.push(h) });
  u.wache = antwort => u.router.verlassenErlaubt(async () => { u.fragen++; return antwort; });
  u.gehe = h => { u.hash = h; return u.router.wechsel(); };
  return u;
}

test('ohne Wache wird gezeigt', async () => {
  const u = aufbau(); await u.gehe('#/kurse');
  assert.deepEqual(u.gezeigt, ['#/kurse']);
});
test('lehnt pruefe ab, bleibt die alte Route', async () => {
  const u = aufbau(); u.wache(false); await u.gehe('#/kurse');
  assert.equal(u.hash, '#/grundlisten');
  assert.deepEqual(u.gezeigt, []);
  await u.router.wechsel(); // das hashchange vom Zurücksetzen
  assert.equal(u.fragen, 1);
});
test('stimmt pruefe zu, wird gewechselt und die Wache ist weg', async () => {
  const u = aufbau(); u.wache(true); await u.gehe('#/kurse');
  assert.deepEqual(u.gezeigt, ['#/kurse']);
  await u.gehe('#/neu');
  assert.equal(u.fragen, 1);
});
test('während der Rückfrage wird nicht doppelt gefragt', async () => {
  const u = aufbau(); let antworte;
  u.router.verlassenErlaubt(() => { u.fragen++; return new Promise(r => { antworte = r; }); });
  const erste = u.gehe('#/kurse'); await u.gehe('#/neu');
  antworte(false); await erste;
  assert.equal(u.fragen, 1);
  assert.equal(u.hash, '#/grundlisten');
});
test('Meine Kurstypen hat eine eigene Adresse', () => {
  assert.deepEqual(route('#/kurstypen'), { screen: 'kurstypen', id: null });
});
test('Kennzahlen hat eine eigene Adresse', () => {
  assert.deepEqual(route('#/kennzahlen'), { screen: 'kennzahlen', id: null });
});
