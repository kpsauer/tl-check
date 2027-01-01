// Kennzahlen: alles rechnet auf Einträgen, nur Kurse mit mir
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerKurs, bloeckeVon, alleHaken } from '../app/js/kurs.js';
import { neuerZustand, setzeStatus } from '../app/js/zustand.js';
import * as kz from '../app/js/kennzahlen.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const HEUTE = '2027-06-15';
const basis = () => neuerZustand(typen);
const typ = id => typen.find(t => t.id === id);
let nr = 0;
const kurs = (d = {}, { id = 'owd', tl = true, ...rest } = {}) => ({ ...neuerKurs(typ(id), { nr: ++nr, herkunft: 'web', d, tl }), ...rest });
const liste = (...kurse) => kz.eintraege({ ...basis(), kurse }, HEUTE);
const tag = s => ({ theorie: s });

test('nur Kurse mit mir', () => {
  assert.equal(liste(kurs(tag('2027-07-04'), { tl: false })).length, 0);
});

test('Status nach Datum', () => {
  const status = d => liste(kurs(d))[0].status;
  assert.equal(status(tag('2027-06-14')), 'vorbei');
  assert.equal(status(tag('2027-06-15')), 'laeuft');
  assert.equal(status({ theorie: '2027-06-01', pool: '2027-06-15' }), 'laeuft');
  assert.equal(status(tag('2027-06-16')), 'kommt');
  assert.equal(status({}), 'kommt');
});

test('Eintrag ohne Termin', () => {
  const e = liste(kurs({}))[0];
  assert.deepEqual([e.von, e.bis, e.tage, e.jahr], ['', '', [], 2027]);
});

test('Rolle wie rolleVon', () => {
  const z = setzeStatus({ ...basis(), kurse: [] }, 'owd', 'assistenz');
  assert.equal(kz.eintraege({ ...z, kurse: [kurs(tag('2027-07-04'))] }, HEUTE)[0].rolle, 'assistenz');
  assert.equal(kz.eintraege({ ...z, kurse: [kurs(tag('2027-07-04'), { rolle: 'tl' })] }, HEUTE)[0].rolle, 'tl');
});

test('ausgeblendete Termine zählen nicht', () => {
  // ein Termin an einem Abschnitt ohne Datum bleibt gespeichert, zählt aber nirgends
  const e = liste(kurs({ theorie: '2027-07-04', vor: '2027-08-01' }))[0];
  assert.deepEqual(e.tage, ['2027-07-04']);
});

test('nächster Kurs überspringt Kurse ohne Termin', () => {
  const r = kz.naechsterKurs(liste(kurs({}), kurs(tag('2027-06-27'))), HEUTE);
  assert.deepEqual([r.eintrag.von, r.tage], ['2027-06-27', 12]);
  assert.equal(kz.naechsterKurs(liste(kurs({})), HEUTE), null);
});

test('Profil laufend', () => {
  const p = kz.profil(liste(kurs(tag('2027-02-07')), kurs(tag('2027-03-07')), kurs(tag('2027-07-04')), kurs({})), 2027, HEUTE);
  assert.deepEqual(p.kurve, [0, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4]);
  assert.deepEqual([p.art, p.monat, p.jetzt, p.gesamt], ['laufend', 5, 2, 4]);
});

test('Profil vergangen und künftig', () => {
  const l = liste(kurs(tag('2027-02-07')));
  assert.deepEqual([kz.profil(l, 2027, '2028-01-01').art, kz.profil(l, 2027, '2028-01-01').monat], ['vergangen', 11]);
  assert.deepEqual([kz.profil(l, 2027, '2026-12-01').art, kz.profil(l, 2027, '2026-12-01').monat], ['kuenftig', 0]);
});

test('Profil Jahreswechsel', () => {
  const p = kz.profil(liste(kurs({ theorie: '2027-12-27', pool: '2028-01-03' })), 2027, HEUTE);
  assert.equal(p.kurve[10], 0);
  assert.equal(p.kurve[11], 1);
});

test('freie Wochenenden', () => {
  const l = liste(kurs(tag('2027-06-20')), kurs(tag('2027-07-04')));
  assert.deepEqual(kz.freieWochenenden(l, HEUTE), { anzahl: 1, bis: '2027-07-04' });
  assert.deepEqual(kz.freieWochenenden(liste(kurs(tag('2027-03-07'))), HEUTE), { anzahl: 0, bis: '' });
});

test('liegengeblieben nur aus vorbei', () => {
  const alle = bloeckeVon(kurs({}), typ('owd')).reduce((n, b) => n + b.punkte.length, 0);
  assert.equal(kz.liegengeblieben(liste(kurs(tag('2027-03-07')), kurs(tag('2027-07-04')))), alle);
});

test('erledigt und Vielfalt', () => {
  const fertig = bloeckeVon(kurs({}), typ('owd')).reduce((k, b) => alleHaken(k, typ('owd'), b.id, true), kurs(tag('2027-03-07')));
  const l = liste(fertig, kurs(tag('2027-07-04'), { id: 'nx' }));
  const e = kz.erledigt(l);
  assert.deepEqual(e.tl, { vorbei: 1, alle: 2 });
  assert.deepEqual(e.assistenz, { vorbei: 0, alle: 0 });
  assert.equal(e.punkte.ok, l.find(x => x.typ === 'owd').alle);
  assert.equal(kz.vielfalt(l), 2);
  assert.equal(kz.zaehle(l, { rolle: 'tl', status: 'kommt' }), 1);
});

test('stärkster Monat', () => {
  assert.deepEqual(kz.staerksterMonat(liste(kurs(tag('2027-03-07')), kurs(tag('2027-07-04')))), { monat: 2, anzahl: 1 });
  assert.deepEqual(kz.staerksterMonat(liste(kurs({}))), { monat: null, anzahl: 0 });
});

test('Typen', () => {
  const z = setzeStatus(setzeStatus({ ...basis(), kurse: [kurs(tag('2027-03-07'))] }, 'owd', 'aus'), 'ice', 'aus');
  const r = kz.jeTyp(kz.eintraege(z, HEUTE), z);
  assert.deepEqual(r.sofort.map(t => [t.typ, t.tl, t.assistenz]), [['owd', 1, 0]]);
  assert.ok(!r.weitere.some(t => t.typ === 'ice' || t.typ === 'owd'));
  assert.ok(r.weitere.some(t => t.typ === 'nx'));
});

test('Stempel', () => {
  const s = kz.stempel(liste(
    kurs(tag('2027-02-07')), kurs(tag('2027-08-01')),
    kurs(tag('2027-07-04'), { id: 'nx' }), kurs(tag('2027-06-15'), { id: 'dry' }), kurs({}, { id: 'ice' })));
  assert.deepEqual(s.voll.map(x => [x.typ, x.text]), [['owd', 'seit 02/27']]);
  assert.deepEqual(s.geplant.map(x => [x.typ, x.text]), [['dry', 'läuft'], ['nx', 'ab 07/27'], ['ice', 'geplant']]);
});

test('leer', () => {
  assert.deepEqual(kz.erledigt([]), { tl: { vorbei: 0, alle: 0 }, assistenz: { vorbei: 0, alle: 0 }, punkte: { ok: 0, alle: 0 } });
  assert.deepEqual(kz.profil([], 2027, HEUTE).kurve, Array(12).fill(0));
  assert.deepEqual(kz.freieWochenenden([], HEUTE), { anzahl: 0, bis: '' });
  assert.equal(kz.liegengeblieben([]), 0);
  assert.equal(kz.naechsterKurs([], HEUTE), null);
  assert.deepEqual(kz.stempel([]), { voll: [], geplant: [] });
});

test('freie Wochenenden kennen Kurse über den Jahreswechsel', () => {
  // der Kurs zählt zu 2026, belegt aber ein Wochenende in 2027
  const alle = kz.eintraege({ ...basis(), kurse: [kurs({ theorie: '2026-12-28', pool: '2027-01-09' }), kurs(tag('2027-02-06'))] }, '2027-01-01');
  assert.deepEqual(kz.freieWochenenden(kz.imJahr(alle, 2027), '2027-01-01', alle), { anzahl: 4, bis: '2027-02-06' });
});
