import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heute, plus, tageZwischen, kurz } from '../app/js/datum.js';
import { vorschlag, verschiebeTheorie } from '../app/js/termine.js';

const S = { von: '06-01', bis: '09-15' };
const v = d => vorschlag(d, S);

test('Sonntag im Winter: Pool Freitag', () => assert.deepEqual(v('2027-02-14').termine, { pool: '2027-02-19', fw12: '2027-02-20', fw34: '2027-02-21' }));
test('Sonntag im Sommer: Pool Mittwoch', () => { assert.equal(v('2027-06-13').termine.pool, '2027-06-16'); assert.equal(v('2027-06-13').art, 'sommer'); });
test('Ferienkurs', () => assert.deepEqual(v('2027-05-19').termine, { pool: '2027-05-19', fw12: '2027-05-20', fw34: '2027-05-21' }));
test('Grenze 15.9. zählt noch als Sommer', () => assert.equal(v('2027-09-12').termine.pool, '2027-09-15'));
test('danach Winter', () => assert.equal(v('2027-09-19').termine.pool, '2027-09-24'));
test('ohne Muster', () => assert.equal(v('2027-02-15'), null));

const kurs = d => ({ typ: 'owd', d });
const D = { theorie: '2027-02-14', pool: '2027-02-19', fw12: '2027-02-20', fw34: '2027-02-21' };

test('mit Muster wandern Termine nach Muster', () => {
  assert.deepEqual(verschiebeTheorie(kurs(D), '2027-06-13', S).map(a => [a.blockId, a.neu]),
    [['pool', '2027-06-16'], ['fw12', '2027-06-19'], ['fw34', '2027-06-20']]);
});
test('ohne Muster wandern Termine um gleich viele Tage', () => {
  assert.deepEqual(verschiebeTheorie(kurs(D), '2027-02-15', S)[0], { blockId: 'pool', alt: '2027-02-19', neu: '2027-02-20' });
});
test('nur vorhandene Termine, ohne Theorie und ohne Unverändertes', () => {
  assert.deepEqual(verschiebeTheorie(kurs({ theorie: '2027-02-14', pool: '2027-02-19' }), '2027-02-14', S), []);
});
test('ohne bisherigen Theorietag wird nichts verschoben', () => {
  assert.deepEqual(verschiebeTheorie(kurs({ pool: '2027-02-19' }), '2027-02-15', S), []);
});
test('andere Kurstypen kennen kein Muster', () => {
  assert.equal(verschiebeTheorie({ typ: 'nx', d: { theorie: '2027-02-14', praxis: '2027-02-15' } }, '2027-02-21', S)[0].neu, '2027-02-22');
});
test('heute ist der lokale Tag', () => assert.equal(heute(new Date(2027, 0, 1, 0, 30)), '2027-01-01'));
test('Rechnen über Monats- und Zeitumstellung', () => {
  assert.equal(plus('2027-03-27', 2), '2027-03-29');
  assert.equal(tageZwischen('2027-03-27', '2027-03-29'), 2);
});
test('Kurzform', () => { assert.equal(kurz('2027-02-14'), 'So 14.02.'); assert.equal(kurz(''), 'offen'); });
