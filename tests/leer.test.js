import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leer } from '../app/js/ui/leer.js';

const fall = { icon: 'kalender', titel: 'Noch keine Kurse', text: 'Leg los.', knopf: 'Kurs anlegen' };

test('Platzhalter hat Icon, Titel, Text und Knopf', () => {
  const h = leer(fall);
  assert.match(h, /class="leer"/);
  assert.match(h, /<svg[^>]*>.*<\/svg>/);
  assert.ok(!h.includes('undefined'));
  assert.match(h, /<h3>Noch keine Kurse<\/h3><p>Leg los\.<\/p>/);
  assert.match(h, /<button type="button" class="btn" data-tun>Kurs anlegen<\/button>/);
});
test('alle vier Icons gibt es', () => {
  for (const icon of ['kalender', 'niemand', 'klemmbrett', 'blatt']) assert.ok(!leer({ ...fall, icon }).includes('undefined'), icon);
});
test('Namen aus eigenen Kurstypen werden maskiert', () =>
  assert.ok(leer({ ...fall, text: 'Für <b>"x"</b>' }).includes('Für &lt;b&gt;&quot;x&quot;&lt;/b&gt;')));
