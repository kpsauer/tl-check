import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../app/js/router.js';
import { effektivesThema } from '../app/js/thema.js';
import { icon } from '../app/js/icons.js';

test('bekannte Routen', () => {
  assert.deepEqual(route('#/kurs/abc'), { screen: 'kurs', id: 'abc' });
  for (const s of ['kurse', 'neu', 'grundlisten', 'einstellungen', 'einlesen']) assert.equal(route('#/' + s).screen, s);
});
test('Unbekanntes und Kurs ohne ID landen auf der Kursliste', () => {
  for (const h of ['', '#/quatsch', '#/kurs']) assert.deepEqual(route(h), { screen: 'kurse', id: null });
});
test('Thema folgt ohne Wahl dem Gerät', () => {
  assert.equal(effektivesThema('system', true), 'dunkel');
  assert.equal(effektivesThema('system', false), 'hell');
  assert.equal(effektivesThema('hell', true), 'hell');
});
test('icon liefert SVG in der gewünschten Größe', () => {
  assert.match(icon('haken', 18), /^<svg [^>]*width="18"[\s\S]*<polyline/);
});
