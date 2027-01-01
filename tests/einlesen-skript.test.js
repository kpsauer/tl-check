import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lauf } from '../scripts/einlesen.mjs';

const QUELLEN = [{ typ: 'owd', url: 'https://example.invalid/owd', zuordnung: { Theorie: ['theorie'] } }];
const seite = (...nrn) => nrn.map(nr =>
  `<p>Kursnummer ${nr}</p><p>So. 1${nr}.02.2027 (Theorie, von 9)</p><a data-product_id="35${nr}">x</a>`).join('');
const JETZT = new Date('2027-01-02T10:00:00Z');
const ALT = { quellen: { owd: { gelesen: '2027-01-01T06:00:00.000Z', fehler: null, kurse: [{ nr: 9 }] } } };
const lies = (holen, alt = ALT) => lauf(QUELLEN, alt, holen, JETZT).then(r => r.quellen.owd);

test('Erfolg schreibt gelesen neu, auch ohne Änderung', async () => {
  const erst = await lauf(QUELLEN, { quellen: {} }, async () => seite(1), JETZT);
  const q = await lies(async () => seite(1), { quellen: { owd: { ...erst.quellen.owd, gelesen: '2026-12-01T00:00:00.000Z' } } });
  assert.equal(q.gelesen, '2027-01-02T10:00:00.000Z');
  assert.equal(q.fehler, null);
  assert.deepEqual(q.kurse.map(k => k.nr), [1]);
});

test('Abruf schlägt fehl: alte Kurse und altes gelesen bleiben, fehler gesetzt', async () => {
  const q = await lies(async () => { throw new Error('HTTP 503'); });
  assert.deepEqual(q, { ...ALT.quellen.owd, fehler: 'HTTP 503' });
});

test('null Kurse gelten als Fehler', async () => {
  const q = await lies(async () => '<p>Wartung</p>');
  assert.equal(q.gelesen, ALT.quellen.owd.gelesen);
  assert.deepEqual(q.kurse, ALT.quellen.owd.kurse);
  assert.ok(q.fehler);
});

test('Teilfehler: Quelle wird nicht übernommen, alter Stand bleibt', async () => {
  const q = await lies(async () => seite(1) + '<p>Kursnummer 2</p><a data-product_id="352">x</a>');
  assert.deepEqual(q.kurse, ALT.quellen.owd.kurse);
  assert.match(q.fehler, /2/);
});

test('nie gelesen und Fehler: leer, ohne Zeitstempel', async () => {
  const q = await lies(async () => { throw new Error('weg'); }, { quellen: {} });
  assert.deepEqual(q, { gelesen: null, fehler: 'weg', kurse: [] });
});

test('Badges der Quelle kommen beim Parser an', async () => {
  const quellen = [{ ...QUELLEN[0], badges: ['Ferienkurs'] }];
  const html = '<p>Kursnummer 1</p><p>Ferienkurs</p><p>So. 14.02.2027 (Theorie, von 9)</p><a data-product_id="351">x</a>';
  const r = await lauf(quellen, { quellen: {} }, async () => html, JETZT);
  assert.deepEqual(r.quellen.owd.kurse[0].badges, ['Ferienkurs']);
});

test('Optionen der Quelle gehen an den Parser', async () => {
  const quellen = [{ typ: 'dry', url: 'https://example.invalid/dry', ohneNummer: true, zuordnung: { See: ['theorie'] } }];
  const r = await lauf(quellen, { quellen: {} }, async () => '<p>So. 10.01.2027 (See)</p><a data-product_id="1">x</a>', JETZT);
  assert.equal(r.quellen.dry.fehler, null);
  assert.equal(r.quellen.dry.kurse.length, 1);
});

// S&R hat keine eigenen Termine, die Seite verweist auf den Master Diver
const VERWEIS = [
  { typ: 'md', url: 'md', zuordnung: { Theorie: ['theorie'] } },
  { typ: 'sr', url: 'sr', siehe: 'md', verweis: 'Master Diver' },
];
const srSeite = (...nrn) => nrn.map(nr => `<p>Kursnummer ${nr}</p><p>siehe Master Diver</p>`).join('');
const srAlt = { gelesen: '2027-01-01T06:00:00.000Z', fehler: null, kurse: [{ nr: 9 }] };
const verweisLauf = (md, sr) => lauf(VERWEIS, { quellen: { sr: srAlt } }, async url => url === 'md' ? md : sr, JETZT).then(r => r.quellen.sr);

test('Verweis: gleiche Nummer bekommt Termine und Artikel der anderen Quelle', async () => {
  const q = await verweisLauf(seite(1, 2), srSeite(2));
  assert.equal(q.fehler, null);
  assert.deepEqual(q.kurse, [{ nr: 2, artikel: '352', sku: '', termine: { theorie: '2027-02-12' } }]);
});

test('Verweis: Fehler der anderen Quelle lässt den alten Stand stehen', async () => {
  const q = await verweisLauf('<p>Wartung</p>', srSeite(1));
  assert.deepEqual(q.kurse, srAlt.kurse);
  assert.match(q.fehler, /md/);
});

test('Verweis: unbekannte Nummer ist ein Fehler', async () => {
  const q = await verweisLauf(seite(1), srSeite(1, 3));
  assert.deepEqual(q.kurse, srAlt.kurse);
  assert.match(q.fehler, /Kurs 3: bei md/);
});
