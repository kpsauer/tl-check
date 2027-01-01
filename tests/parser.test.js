import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKurse, parseVerweise } from '../scripts/parser.mjs';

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
  assert.deepEqual(quellen.map(q => q.typ), ['owd', 'nx', 'dry', 'ice', 'md', 'sr', 'dl']);
  const datumsBloecke = typ => typen.find(t => t.id === typ).bloecke.filter(b => b.datum).map(b => b.id);
  for (const [i, q] of quellen.entries()) {
    assert.match(q.url, /^https:\/\/www\.divesport\.de\/kurs\//);
    const bloecke = datumsBloecke(q.typ);
    const genannt = [...Object.values(q.zuordnung ?? {}).flat(), ...(q.folge ?? []), ...Object.entries(q.auch ?? {}).flat()];
    for (const id of genannt) assert.ok(bloecke.includes(id), `${q.typ}: ${id}`);
    if (!q.siehe) continue;
    // die verwiesene Quelle muss vorher gelesen werden und dieselben Datums-Abschnitte haben
    assert.ok(quellen.slice(0, i).some(x => x.typ === q.siehe), `${q.typ}: ${q.siehe} steht nicht davor`);
    assert.deepEqual(datumsBloecke(q.siehe), bloecke);
  }
});

test('auch: ein Abschnitt ohne eigene Zeile bekommt das Datum eines anderen', () => {
  const html = kurs(1, ['Sa. 10.04.2027 (Freiwasser, von 08:30 Uhr)', 'So. 11.04.2027 (Freiwasser, von 08:30 Uhr)']);
  const r = parseKurse(html, { Freiwasser: ['fw1', 'fw2'] }, [], { auch: { theorie: 'fw1' } });
  assert.deepEqual(r.kurse[0].termine, { fw1: '2027-04-10', fw2: '2027-04-11', theorie: '2027-04-10' });
});

// Seiten, die statt Terminen auf einen anderen Kurs verweisen
const verweis = (nr, text) => `<table><tr><td>Stress+Rescue:<br>Kursnummer ${nr}</td><td>${text}</td></tr></table>`;

test('Verweise: Nummern, bei denen "siehe ..." steht', () => {
  const html = verweis(1, 'siehe Master Diver') + verweis(2, 'siehe&nbsp;Master Diver');
  assert.deepEqual(parseVerweise(html, 'Master Diver'), { nummern: [1, 2], fehler: [] });
});

test('Verweise: eine Nummer ohne Verweis und eine Seite ohne Nummern sind Fehler', () => {
  assert.match(parseVerweise(verweis(1, 'siehe Master Diver') + verweis(2, 'So. 11.04.2027'), 'Master Diver').fehler[0], /Kurs 2/);
  assert.match(parseVerweise('<p>Wartung</p>', 'Master Diver').fehler[0], /Keine Kurse/);
});

// Seiten ohne Kursnummer: jeder Buchen-Knopf schließt einen Termin ab
const block = (zeilen, artikel) => `<p>${zeilen.join('</p><p>')}</p><p>${knopf(artikel, 'X')}</p>`;
const DRY = { 'Theorie und See': ['theorie', 'praxis'] };
const ICE = { ohneNummer: true, kopf: '^Termin \\d+:', folge: ['theorie', 'praxis'] };

test('ohne Kursnummer: ein Termin je Buchen-Knopf, ohne nr', () => {
  const html = block(['Einleitung', 'So. 10.01.2027 (Theorie und See, von 9 Uhr)'], '4680') + block(['Sa. 10.04.2027 (Theorie und See, von 9 Uhr)'], '4682');
  assert.deepEqual(parseKurse(html, DRY, [], { ohneNummer: true }), { fehler: [], kurse: [
    { artikel: '4680', sku: 'X', termine: { theorie: '2027-01-10', praxis: '2027-01-10' } },
    { artikel: '4682', sku: 'X', termine: { theorie: '2027-04-10', praxis: '2027-04-10' } }] });
});

test('Überschrift und Monatsname: nur was ab der Überschrift steht zählt, Daten der Reihe nach', () => {
  const html = '<p>Termin I: 22. Januar 2027 Theorie ab 17:30 Uhr</p><p>23. Januar 2027 Praxis</p>'
    + block(['Termin 1:', '22. &amp; 23. Januar 2027'], '3961') + block(['Text dazwischen 01.01.2027', 'Termin 2:', '05. &amp; 06. Februar 2027'], '4979');
  assert.deepEqual(parseKurse(html, {}, [], ICE).kurse.map(k => k.termine),
    [{ theorie: '2027-01-22', praxis: '2027-01-23' }, { theorie: '2027-02-05', praxis: '2027-02-06' }]);
});

test('ohne Kursnummer: Knopf ohne Datum, falsche Anzahl und fehlender Knopf sind Fehler', () => {
  assert.match(parseKurse(block(['nur Text'], '1'), DRY, [], { ohneNummer: true }).fehler[0], /kein Termin/);
  assert.match(parseKurse(block(['Termin 1:', '22. Januar 2027'], '1'), {}, [], ICE).fehler[0], /1 Daten/);
  assert.match(parseKurse(block(['Termin 1:', '22. & 23. Januar 2027'], '1') + '<p>Termin 2:</p>', {}, [], ICE).fehler[0], /kein Buchen-Knopf/);
  assert.match(parseKurse('<p>leer</p>', DRY, [], { ohneNummer: true }).fehler[0], /Keine Kurse/);
});

test('Verweise: anders beschrifteter Kurs und doppelte Nummer sind Fehler', () => {
  const anders = verweis(1, 'siehe Master Diver') + '<p>Kurstermin 2</p><p>siehe Master Diver</p>';
  assert.match(parseVerweise(anders, 'Master Diver').fehler[0], /1 Kursnummern, aber 2 Verweise/);
  const doppelt = verweis(1, 'siehe Master Diver') + verweis(1, 'siehe Master Diver');
  assert.match(parseVerweise(doppelt, 'Master Diver').fehler[0], /Kurs 1 doppelt/);
});

test('Dive Leader: vier Tage je Termin, Pool am selben Tag wie ABC', () => {
  const q = daten('quellen.json').find(x => x.typ === 'dl');
  const html = block(['DL', 'Termin 1', 'Sa. 29.05. &amp; So. 30.05.2027 (von 08:30 - 16:00 Uhr)', 'Sa. 05.06. &amp; So. 06.06.2027 (von 08:30 - 16:00 Uhr)'], '1000');
  const r = parseKurse(html, q.zuordnung, [], q);
  assert.deepEqual(r.fehler, []);
  assert.deepEqual(r.kurse[0].termine, { theorie: '2027-05-29', abc: '2027-05-30', fw1: '2027-06-05', fw2: '2027-06-06', pool: '2027-05-30' });
});
