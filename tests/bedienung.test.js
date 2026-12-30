import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { komplett, filtereTypen, kursName, aendereTitel, neuerKurs, speichereBearbeitung } from '../app/js/kurs.js';
import { neuerZustand, loeschStand, loescheTyp } from '../app/js/zustand.js';
import { exportiere, importiere } from '../app/js/sicherung.js';

test('komplett nur mit Punkten und allen Haken', () => {
  assert.equal(komplett(3, 3), true);
  assert.equal(komplett(2, 3), false);
  assert.equal(komplett(0, 0), false);
});

const T = (id, extra = {}) => ({ id, kurz: id.toUpperCase(), name: 'Kurs ' + id, gruppe: 'Kurse', info: { an: false, text: '' },
  bloecke: [{ id: 'theorie', titel: 'Theorie', datum: true, punkte: [] }], ...extra });
const voll = [{ id: 'theorie', titel: 'Theorie', datum: true, punkte: [{ id: 'x', text: 'x' }] }];
const liste = [T('ok', { bloecke: voll }), T('vor', { bloecke: voll, vorlaeufig: true }), T('leer')];
const ids = o => filtereTypen(liste, { suche: '', filter: 'alle', status: () => 'abnahme', aktiv: 'ok', ...o }).map(t => t.id);

test('Chips filtern nach Listenstand', () => {
  assert.deepEqual(ids(), ['ok', 'vor', 'leer']);
  assert.deepEqual(ids({ filter: 'ok' }), ['ok']);
  assert.deepEqual(ids({ filter: 'vor' }), ['vor']);
  assert.deepEqual(ids({ filter: 'leer' }), ['leer']);
});
test('Suche und Chip wirken zusammen', () => {
  assert.deepEqual(ids({ suche: 'VOR', filter: 'vor' }), ['vor']);
  assert.deepEqual(ids({ suche: 'vor', filter: 'ok' }), []);
});
test('Aus fehlt, außer beim gewählten Typ, der Chip gilt trotzdem', () => {
  const status = () => 'aus';
  assert.deepEqual(ids({ status }), ['ok']);
  assert.deepEqual(ids({ status, filter: 'vor' }), []);
});

const owd = { id: 'owd', name: 'Open Water Diver' };
const K = (id, nr, extra = {}) => ({ id, typ: 'owd', nr, herkunft: 'manuell', ...extra });
const kurse = [K('a', 1), K('b', 2), K('w', 7, { herkunft: 'web' })];
const neu = (id, nr, zusatz = '') => aendereTitel(kurse, id, { nr, zusatz });

test('Titel mit Zusatz', () => {
  assert.equal(kursName(K('a', 3, { zusatz: 'Ferienkurs' }), owd), 'OWD Nr. 3 manuell · Ferienkurs');
  assert.equal(kursName(K('a', 3), owd), 'OWD Nr. 3 manuell');
});
test('manuell: Nummer und Zusatz', () => {
  const r = neu('a', '5', '  Abend  ');
  assert.equal(r.kurs.nr, 5);
  assert.equal(r.kurs.zusatz, 'Abend');
});
test('Zusatz aus Leerzeichen entfällt, höchstens 30 Zeichen', () => {
  assert.equal('zusatz' in neu('a', '1', '   ').kurs, false);
  assert.equal(neu('a', '1', 'x'.repeat(40)).kurs.zusatz.length, 30);
});
test('ungültige Nummern', () => {
  for (const nr of ['', '0', '-1', '1.5', 'abc']) assert.deepEqual(neu('a', nr), { ok: false, grund: 'zahl' });
});
test('doppelt nur unter manuellen Kursen des Typs', () => {
  assert.deepEqual(neu('a', '2'), { ok: false, grund: 'doppelt' });
  assert.equal(neu('a', '7').ok, true);
});
test('Webkurs behält seine Nummer', () => assert.equal(neu('w', '99', 'See').kurs.nr, 7));
test('unveränderte doppelte Nummer blockiert den Zusatz nicht', () =>
  assert.equal(aendereTitel([K('a', 1), K('b', 1)], 'a', { nr: '1', zusatz: 'x' }).ok, true));
test('Sicherung prüft den Typ von zusatz', () => {
  const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
  const z = neuerZustand(typen);
  z.kurse = [neuerKurs(typen.find(t => t.id === 'owd'), { nr: 1, herkunft: 'manuell' })];
  const laden = () => importiere(exportiere(z, new Date())).ok;
  assert.equal(laden(), true);
  z.kurse[0].zusatz = 'See';
  assert.equal(laden(), true);
  z.kurse[0].zusatz = 5;
  assert.equal(laden(), false);
});

const stand = () => ({ typen: [{ id: 'owd' }, { id: 't-1' }], basis: [{ id: 'owd' }], kurse: [], status: { 't-1': 'aus' }, berechtigt: {} });

test('nur eigene Typen ohne Kurse', () => {
  assert.equal(loeschStand(stand(), 'owd'), 'repo');
  assert.equal(loeschStand(stand(), 't-1'), 'ok');
  assert.equal(loeschStand({ ...stand(), kurse: [{ typ: 't-1' }] }, 't-1'), 'kurse');
});
test('Typ und Status verschwinden', () => {
  const z = loescheTyp(stand(), 't-1');
  assert.deepEqual(z.typen.map(t => t.id), ['owd']);
  assert.deepEqual(z.status, {});
});
test('mit Kurs bleibt der Typ', () => {
  const z = { ...stand(), kurse: [{ typ: 't-1' }] };
  assert.deepEqual(loescheTyp(z, 't-1'), z);
});

// Zwei Fenster: offen() ist der Stand beim Öffnen von "Bearbeiten", danach ändert das andere Fenster den Kurs
const vorlage = { id: 'owd', name: 'Open Water Diver', bloecke: [{ id: 'vor', titel: 'Vor', datum: false, punkte: [{ id: 'p1', text: 'eins' }] }] };
const offen = (kurs, aenderung = {}) => {
  const entwurf = structuredClone(kurs.eigen?.bloecke ?? vorlage.bloecke), grund = structuredClone(vorlage.bloecke);
  const titelStart = { nr: String(kurs.nr), zusatz: kurs.zusatz ?? '' };
  return { typ: vorlage, entwurf, grund, listeStart: JSON.stringify([entwurf, grund]), titelStart, titel: { ...titelStart, ...aenderung } };
};
const sichern = (auf, jetzt, andere = []) => speichereBearbeitung({ ...auf, kurs: jetzt, kurse: [jetzt, ...andere] });

test('nur Zusatz: die Nummer aus dem anderen Fenster bleibt, ohne falsche Meldung', () => {
  const r = sichern(offen(K('a', 3), { zusatz: 'See' }), K('a', 5), [K('b', 3)]);
  assert.equal(r.ok, true);
  assert.deepEqual([r.kurs.nr, r.kurs.zusatz], [5, 'See']);
});
test('nur Nummer: der Zusatz aus dem anderen Fenster bleibt', () => {
  const r = sichern(offen(K('a', 3), { nr: '4' }), K('a', 3, { zusatz: 'See' }));
  assert.deepEqual([r.kurs.nr, r.kurs.zusatz], [4, 'See']);
});
test('nur der Titel: die Liste aus dem anderen Fenster bleibt', () => {
  const eigen = { bloecke: structuredClone(vorlage.bloecke), start: structuredClone(vorlage.bloecke) };
  const auf = offen(K('a', 3, { eigen }), { zusatz: 'See' });
  const jetzt = K('a', 3, { eigen: structuredClone(eigen) });
  jetzt.eigen.bloecke[0].punkte.push({ id: 'p2', text: 'zwei' });
  const r = sichern(auf, jetzt);
  assert.equal(r.kurs.eigen.bloecke[0].punkte.length, 2);
  assert.equal(r.typ, vorlage);
});

test('ein schon gelöschter Typ wird als fehlend gemeldet', () => assert.equal(loeschStand(stand(), 't-weg'), 'fehlt'));
test('eine unveränderte ungültige Nummer blockiert den Zusatz nicht', () => {
  for (const nr of [0, 1.5]) {
    const r = aendereTitel([K('a', nr)], 'a', { nr: String(nr), zusatz: 'x' });
    assert.deepEqual([r.ok, r.kurs?.nr, r.kurs?.zusatz], [true, nr, 'x']);
  }
});
