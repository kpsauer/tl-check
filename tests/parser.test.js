import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKurse } from '../scripts/parser.mjs';

const daten = p => JSON.parse(readFileSync(new URL('../app/data/' + p, import.meta.url), 'utf8'));
const OWD = { 'Theorie': ['theorie'], 'Theorie & Pool': ['theorie', 'pool'], 'Pool': ['pool'], 'Freiwasser': ['fw12', 'fw34'] };

// Selbst gebaute Schnipsel im Aufbau der Kursseiten, erfundene Inhalte
const knopf = (artikel, sku) => `<a href="?add-to-cart=${artikel}" data-product_id="${artikel}" data-product_sku="${sku}" aria-label="Kursnummer 99“" data-success_message="Kursnummer 99">Kurs Buchen</a>`;
const kurs = (nr, zeilen, artikel = '350', sku = 'OWD 1') =>
  `<p><span>OWD:<br>Kursnummer ${nr}</span></p><div><p><span>${zeilen.join('</span></p><p><span>')}</span></p></div><p>${knopf(artikel, sku)}</p>`;
const lies = (...kurse) => parseKurse(`<html><body>${kurse.join('')}<p>Fußzeile 01.01.2030</p></body></html>`, OWD);
const termine = zeilen => lies(kurs(1, zeilen)).kurse[0].termine;

test('Doppeltermin ohne Punkt', () => {
  assert.deepEqual(termine(['Sa. 20.03&nbsp;&amp; So. 21.03.2027 (Freiwasser, von 08:30 - 15:00 Uhr)']), { fw12: '2027-03-20', fw34: '2027-03-21' });
});

test('Theorie & Pool an einem Tag', () => {
  assert.deepEqual(termine(['Mi. 19.05.2027 (Theorie &amp; Pool, von 13:00 - 21:00 Uhr)']), { theorie: '2027-05-19', pool: '2027-05-19' });
});

test('zwei einzelne Freiwasser-Zeilen, eine ohne Komma', () => {
  assert.deepEqual(termine(['Do. 20.05.2027 (Freiwasser&nbsp;von 08:30 Uhr)', 'Fr. 21.05.2027 (Freiwasser, von 08:30 Uhr)']),
    { fw12: '2027-05-20', fw34: '2027-05-21' });
});

test('zerteiltes Datum', () => {
  assert.deepEqual(termine(['Do. 18.11</span><span>.2027 (Pool, von 17:30 Uhr)']), { pool: '2027-11-18' });
});

test('Doppeltermin über den Jahreswechsel', () => {
  assert.deepEqual(termine(['Fr. 31.12. &amp; Sa. 01.01.2028 (Freiwasser, von 08:30 Uhr)']), { fw12: '2027-12-31', fw34: '2028-01-01' });
});

test('Kursnummer, Artikel und SKU, Knopftexte zählen nicht mit', () => {
  const r = lies(kurs('&nbsp;12', ['So. 14.02.2027 (Theorie, von 9 Uhr)']));
  assert.deepEqual(r, { kurse: [{ nr: 12, artikel: '350', sku: 'OWD 1', termine: { theorie: '2027-02-14' } }], fehler: [] });
});

test('bekannte Badges werden übernommen, andere Zeilen nicht', () => {
  const zeilen = ['Single Edit', 'Ferienkurs', 'So. 14.02.2027 (Theorie, von 9 Uhr)'];
  const html = kurs(5, zeilen);
  assert.deepEqual(parseKurse(html, OWD, ['Ferienkurs']).kurse[0].badges, ['Ferienkurs']);
  assert.equal('badges' in parseKurse(html, OWD).kurse[0], false);
});

test('Zeile unter der Kursnummer stört nicht', () => {
  assert.deepEqual(termine(['Ferienkurs', 'So. 14.02.2027 (Theorie, von 9 Uhr)']), { theorie: '2027-02-14' });
});

test('leere Seite', () => {
  const r = lies();
  assert.deepEqual(r.kurse, []);
  assert.equal(r.fehler.length, 1);
});

test('ein kaputter Kurs', () => {
  const r = lies(kurs(1, ['So. 14.02.2027 (Theorie, von 9 Uhr)']), kurs(2, ['Termin folgt'], '352', 'OWD 2'));
  assert.equal(r.kurse.length, 1);
  assert.equal(r.fehler.length, 1);
  assert.match(r.fehler[0], /2/);
});

test('unbekannte Bezeichnung, falsche Anzahl, unmögliches Datum, Datum ohne Bezeichnung', () => {
  for (const zeilen of [
    ['So. 14.02.2027 (Theorie, von 9)', 'So. 21.02.2027 (Nachttauchen, von 9)'],
    ['Do. 20.05.2027 (Freiwasser, von 9)', 'Fr. 21.05.2027 (Freiwasser, von 9)', 'Sa. 22.05.2027 (Freiwasser, von 9)'],
    ['So. 31.02.2027 (Theorie, von 9)'],
    ['So. 14.02.2027 (Theorie, von 9)', 'Ersatztermin 21.02.2027'],
  ]) {
    const r = lies(kurs(7, zeilen));
    assert.deepEqual(r.kurse, [], zeilen.at(-1));
    assert.equal(r.fehler.length, 1, zeilen.at(-1));
  }
});

test('bekannte Bezeichnung ohne lesbares Datum ist ein Fehler, nie ein halber Kurs', () => {
  for (const zeile of ['Termin folgt (Pool, von 9)', '19. Februar 2027 (Pool, von 9)', 'Sa. 20. &amp; So. 21.02.2027 (Freiwasser, von 9)']) {
    const r = lies(kurs(3, ['So. 14.02.2027 (Theorie, von 9)', zeile]));
    assert.deepEqual(r.kurse, [], zeile);
    assert.equal(r.fehler.length, 1, zeile);
  }
});

test('Kursnummern und Artikel ungleich', () => {
  const r = lies(kurs(1, ['So. 14.02.2027 (Theorie, von 9)']), '<p>Kursnummer 2</p><p>So. 21.02.2027 (Theorie, von 9)</p>');
  assert.ok(r.fehler.length >= 1);
});

test('derselbe Artikel zweimal im selben Jahr ist ein Fehler', () => {
  const zeile = ['So. 14.02.2027 (Theorie, von 9)'];
  assert.equal(lies(kurs(1, zeile), kurs(2, zeile)).fehler.length, 1);
});

test('quellen.json passt zu den Vorlagen', () => {
  const typen = daten('kurstypen.json').typen ?? daten('kurstypen.json');
  const quellen = daten('quellen.json');
  assert.deepEqual(quellen.map(q => q.typ), ['owd', 'nx']);
  for (const q of quellen) {
    assert.match(q.url, /^https:\/\/www\.divesport\.de\/kurs\//);
    const bloecke = typen.find(t => t.id === q.typ).bloecke.filter(b => b.datum).map(b => b.id);
    for (const id of Object.values(q.zuordnung).flat()) assert.ok(bloecke.includes(id), `${q.typ}: ${id}`);
  }
});
