import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerKurs, friereEin, setzeHaken } from '../app/js/kurs.js';
import { abweichungen, warnungen, ignoriere, uebernimm, setzeZurueck, weichtAb } from '../app/js/abweichung.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const typ = () => structuredClone(typen.find(t => t.id === 'owd'));
const roh = () => neuerKurs(typ(), { nr: 1, herkunft: 'manuell' });
const eingefroren = () => setzeHaken(roh(), typ(), 'vor', 'owd-vor-1', true);
const geaendert = fn => { const k = eingefroren(); fn(k.eigen.bloecke); return k; };
const tausche = l => { [l[0], l[1]] = [l[1], l[0]]; };

test('Änderung in der Grundliste allein warnt nicht', () => {
  const t = typ(); t.bloecke[0].punkte.push({ id: 'g1', text: 'g' });
  assert.equal(warnungen(eingefroren(), t).length, 0);
  assert.equal(weichtAb(eingefroren(), t), true);
});
test('ohne eigene Liste keine Abweichung', () => {
  assert.deepEqual(abweichungen(roh(), typ()), []);
  assert.equal(weichtAb(roh(), typ()), false);
});
for (const [art, fn] of [
  ['neu', b => b[0].punkte.push({ id: 'x1', text: 'x' })],
  ['text', b => { b[0].punkte[0].text = 'anders'; }],
  ['weg', b => b[0].punkte.splice(1, 1)],
  ['reihe', b => tausche(b[0].punkte)],
  ['block-neu', b => b.push({ id: 'bx', titel: 'X', datum: true, punkte: [] })],
  ['block-name', b => { b[0].titel = 'Anders'; }],
  ['block-weg', b => b.splice(1, 1)],
  ['block-reihe', tausche],
]) test(`je Art genau eine Warnung: ${art}`, () => {
  assert.deepEqual(warnungen(geaendert(fn), typ()).map(w => w.art), [art]);
});
test('Ignorieren und neue Änderung', () => {
  let k = geaendert(b => { b[0].punkte[0].text = 'eins'; });
  assert.equal(warnungen(k, typ()).length, 1);
  k = ignoriere(k, typ());
  assert.equal(warnungen(k, typ()).length, 0);
  assert.equal(abweichungen(k, typ()).length, 1);
  k.eigen.bloecke[0].punkte[1].text = 'zwei';
  assert.equal(warnungen(k, typ()).length, 1);
});
test('Übernehmen', () => {
  const k = geaendert(b => b[0].punkte.push({ id: 'x1', text: 'x' })), t = typ(), vorher = JSON.stringify([k, t]);
  const r = uebernimm(k, t);
  assert.ok(r.typ.bloecke[0].punkte.some(p => p.id === 'x1'));
  assert.equal(warnungen(r.kurs, r.typ).length, 0);
  assert.equal(JSON.stringify([k, t]), vorher);
});
test('Übernehmen eines neuen Blocks mit Punkten verdoppelt nichts', () => {
  const r = uebernimm(geaendert(b => b.push({ id: 'bx', titel: 'X', datum: true, punkte: [{ id: 'x1', text: 'a' }, { id: 'x2', text: 'b' }] })), typ());
  assert.deepEqual(r.typ.bloecke.at(-1).punkte.map(p => p.id), ['x1', 'x2']);
});
test('Zurücksetzen behält Haken', () => {
  const k = geaendert(b => b[0].punkte.push({ id: 'x1', text: 'x' }));
  const z = setzeZurueck(k, typ());
  assert.equal(z.haken.vor['owd-vor-1'], true);
  assert.ok(!z.eigen.bloecke[0].punkte.some(p => p.id === 'x1'));
  assert.equal(warnungen(z, typ()).length, 0);
});
test('Zurücksetzen ohne Haken folgt wieder', () => {
  const k = friereEin(roh(), typ());
  k.eigen.bloecke[0].punkte.push({ id: 'x1', text: 'x' });
  assert.equal(setzeZurueck(k, typ()).eigen, null);
});
