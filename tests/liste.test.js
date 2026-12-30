import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerKurs, setzeHaken, speichereKursliste, neuerTyp } from '../app/js/kurs.js';
import { warnungen } from '../app/js/abweichung.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const typ = () => structuredClone(typen.find(t => t.id === 'owd'));
const roh = () => neuerKurs(typ(), { nr: 1, herkunft: 'manuell' });
const mit = (bloecke, punkt) => { const b = structuredClone(bloecke); b[0].punkte.push(punkt); return b; };
const P = { id: 'x1', text: 'x' };

test('eigene Änderung friert mit dem alten Stand ein und warnt', () => {
  const r = speichereKursliste(roh(), typ(), mit(typ().bloecke, P), typ().bloecke);
  assert.ok(!r.kurs.eigen.start[0].punkte.some(p => p.id === 'x1'));
  assert.equal(warnungen(r.kurs, r.typ).length, 1);
});
test('auch in die Grundliste: Kurs folgt weiter, keine Warnung', () => {
  const r = speichereKursliste(roh(), typ(), mit(typ().bloecke, P), mit(typ().bloecke, P));
  assert.equal(r.kurs.eigen, null);
  assert.ok(r.typ.bloecke[0].punkte.some(p => p.id === 'x1'));
});
test('gemischt: nur die reine Kursänderung warnt', () => {
  const entwurf = mit(mit(typ().bloecke, P), { id: 'x2', text: 'y' });
  const r = speichereKursliste(roh(), typ(), entwurf, mit(typ().bloecke, P));
  assert.deepEqual(warnungen(r.kurs, r.typ).map(w => w.punkt), ['x2']);
});
test('ohne Änderung bleibt der Kurs unverändert', () => {
  assert.equal(speichereKursliste(roh(), typ(), typ().bloecke, typ().bloecke).kurs.eigen, null);
});
test('eingefrorener Kurs behält seinen Ausgangsstand', () => {
  const k = setzeHaken(roh(), typ(), 'vor', 'owd-vor-1', true);
  const r = speichereKursliste(k, typ(), mit(k.eigen.bloecke, P), typ().bloecke);
  assert.deepEqual(r.kurs.eigen.start, k.eigen.start);
  assert.equal(r.kurs.eigen.bloecke[0].punkte.at(-1).id, 'x1');
});
test('neuer Kurstyp aus Vorlage bekommt neue Punkt-IDs, Block-IDs bleiben', () => {
  const v = typ(), t = neuerTyp('Eisbär Spezial', v);
  assert.equal(t.kurz, 'EISB');
  // Gruppe der Vorlage (entschieden 2026-12-29)
  assert.equal(t.gruppe, v.gruppe);
  assert.notEqual(t.id, v.id);
  // ohne CMAS-Block (entschieden 2026-12-29)
  assert.deepEqual(t.bloecke.map(b => b.id), v.bloecke.filter(b => b.option !== 'cmas').map(b => b.id));
  const alt = new Set(v.bloecke.flatMap(b => b.punkte.map(p => p.id)));
  assert.ok(t.bloecke.flatMap(b => b.punkte).every(p => !alt.has(p.id)));
  assert.deepEqual(t.info, v.info);
});
test('neuer Kurstyp ohne Vorlage ist leer', () => {
  const t = neuerTyp('Neu', null);
  assert.deepEqual(t.bloecke, []);
  assert.deepEqual(t.info, { an: false, text: '' });
});
