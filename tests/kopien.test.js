import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { legeKopieAn, kopien, wiederherstellen, rette, behalteExport } from '../app/js/kopien.js';
import { starte, erstelleAblage } from '../app/js/speicher.js';
import { neuerZustand } from '../app/js/zustand.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const attrappe = (anfang = {}) => {
  const a = { daten: { ...anfang }, geschrieben: [],
    lies: async (s = 'zustand') => structuredClone(a.daten[s]) ?? null,
    schreibe: async (w, s = 'zustand') => { a.geschrieben.push(s); a.daten[s] = structuredClone(w); },
    schreibeZusammen: async werte => { for (const [s, w] of Object.entries(werte)) { a.geschrieben.push(s); a.daten[s] = structuredClone(w); } } };
  return a;
};
const z = filter => { const s = neuerZustand(typen); s.einstellungen.filter = filter; s.quellen = { marke: filter }; return s; };
const um = n => new Date(2027, 0, 1, 12, n);
const mit = async (...namen) => {
  const a = attrappe();
  for (const [i, n] of namen.entries()) await legeKopieAn(a, z(n), n, um(i));
  return a;
};

test('neueste zuerst, höchstens 5', async () => {
  const l = await kopien(await mit('a', 'b', 'c', 'd', 'e', 'f'));
  assert.deepEqual(l.map(k => k.anlass), ['f', 'e', 'd', 'c', 'b']);
  assert.equal(l[0].zustand.einstellungen.filter, 'f');
});
test('zwei Kopien in derselben Millisekunde bleiben unterscheidbar', async () => {
  const a = attrappe();
  await legeKopieAn(a, z('a'), 'a', um(0)); await legeKopieAn(a, z('b'), 'b', um(0));
  assert.equal(new Set((await kopien(a)).map(k => k.zeit)).size, 2);
});
test('Update legt vor allem anderen eine Kopie an', async () => {
  const a = attrappe({ zustand: z('x'), version: '1' });
  await starte(a, typen, { version: '2', jetzt: um(0) });
  assert.deepEqual(a.geschrieben, ['kopien', 'version']);
  assert.equal((await kopien(a))[0].anlass, 'Update auf v2');
});
test('Stand ohne gemerkte Version zählt als Update', async () => {
  const a = attrappe({ zustand: z('x') });
  await starte(a, typen, { version: '1' });
  assert.equal((await kopien(a)).length, 1);
});
test('gleiche Version: keine Kopie', async () => {
  const a = attrappe({ zustand: z('x'), version: '2' });
  await starte(a, typen, { version: '2' });
  assert.deepEqual(a.geschrieben, []);
});
test('erster Start: keine Kopie, Version wird gemerkt', async () => {
  const a = attrappe();
  await starte(a, typen, { version: '2' });
  assert.equal(a.daten.version, '2');
  assert.deepEqual(await kopien(a), []);
});
test('scheitert die Kopie, gibt es fehler und keinen weiteren Schreibzugriff', async () => {
  const a = attrappe({ zustand: z('x'), version: '1' });
  a.schreibe = async (w, s = 'zustand') => { a.geschrieben.push(s); throw new Error('voll'); };
  const r = await starte(a, typen, { version: '2' });
  assert.match(r.fehler, /Kopie/);
  assert.equal(r.zustand, undefined);
  assert.deepEqual(a.geschrieben, ['kopien']);
});
test('unlesbarer Stand: vorhandene Kopien bleiben', async () => {
  const a = await mit('a');
  a.daten.zustand = { schema: 9 }; a.geschrieben.length = 0;
  assert.ok((await starte(a, typen, { version: '2' })).fehler);
  assert.deepEqual(a.geschrieben, []);
  assert.equal((await kopien(a)).length, 1);
});
test('Wiederherstellen liefert den Stand der Kopie und hebt den jetzigen auf', async () => {
  const a = await mit('a'), [kopie] = await kopien(a);
  const neu = await wiederherstellen(a, z('jetzt'), kopie.zeit, um(9));
  assert.equal(neu.einstellungen.filter, 'a');
  const l = await kopien(a);
  assert.equal(l[0].anlass, 'vor Wiederherstellen');
  assert.equal(l[0].zustand.einstellungen.filter, 'jetzt');
});
test('die älteste von 3 lässt sich wiederherstellen', async () => {
  const a = await mit('a', 'b', 'c'), alt = (await kopien(a)).at(-1);
  assert.equal((await wiederherstellen(a, z('jetzt'), alt.zeit, um(9))).einstellungen.filter, 'a');
});
test('unbekannte Zeit wirft und legt keine Kopie an', async () => {
  const a = await mit('a'); a.geschrieben.length = 0;
  await assert.rejects(wiederherstellen(a, z('jetzt'), 1, um(9)));
  assert.deepEqual(a.geschrieben, []);
});
test('gleicher Stand wird nicht doppelt aufgehoben, er rückt nach vorn', async () => {
  const a = await mit('a', 'b', 'c');
  const s = z('egal'); s.status = { nx: 'aus' };
  await legeKopieAn(a, s, 'neu', um(5));
  s.einstellungen.filter = 'anders';
  await legeKopieAn(a, s, 'nochmal', um(6));
  const l = await kopien(a);
  assert.equal(l.filter(k => k.zustand.status.nx === 'aus').length, 1);
  // die gleiche wird ersetzt, die übrigen bleiben liegen
  assert.deepEqual(l.map(k => k.anlass), ['nochmal', 'c', 'b', 'a']);
});
test('scheitert das Merken der Version, verdrängen Neustarts keine älteren Kopien', async () => {
  const unterschied = n => { const s = z('x'); s.status = { [n]: 'aus' }; return s; };
  const a = attrappe({ zustand: unterschied('jetzt'), version: '1' });
  for (const n of ['a', 'b']) await legeKopieAn(a, unterschied(n), n, um(1));
  const schreibe = a.schreibe;
  a.schreibe = async (w, s = 'zustand') => { if (s === 'version') throw new Error('voll'); return schreibe(w, s); };
  for (let i = 0; i < 3; i++) await starte(a, typen, { version: '2', jetzt: um(9 + i) });
  assert.deepEqual((await kopien(a)).map(k => Object.keys(k.zustand.status)[0]), ['jetzt', 'b', 'a']);
});
test('Rettung aus unlesbarem Stand: Kopie wird Stand, der defekte bleibt erhalten', async () => {
  const a = await mit('a'), [kopie] = await kopien(a);
  a.daten.zustand = { schema: 9 };
  await rette(a, kopie.zeit);
  assert.equal(a.daten.zustand.einstellungen.filter, 'a');
  assert.deepEqual(a.daten.defekt, { schema: 9 });
  assert.equal((await kopien(a)).length, 1);
});
test('scheitert das Schreiben beim Wiederherstellen, bleiben alle Kopien und der Stand', async () => {
  const a = await mit('a', 'b', 'c'), alt = (await kopien(a)).at(-1);
  a.daten.zustand = z('jetzt'); a.schreibeZusammen = async () => { throw new Error('voll'); };
  const ablage = erstelleAblage(a, z('jetzt'));
  await assert.rejects(ablage.tausche(s => wiederherstellen(a, s, alt.zeit, um(9))));
  assert.equal(ablage.zustand.einstellungen.filter, 'jetzt');
  assert.equal(a.daten.zustand.einstellungen.filter, 'jetzt');
  assert.deepEqual((await kopien(a)).map(k => k.anlass), ['c', 'b', 'a']);
  await ablage.aendere(n => { n.einstellungen.filter = 'geht weiter'; });
  assert.equal(a.daten.zustand.einstellungen.filter, 'geht weiter');
});
test('Wiederherstellen schreibt Stand und Kopien selbst', async () => {
  const a = await mit('a'), [kopie] = await kopien(a);
  await wiederherstellen(a, z('jetzt'), kopie.zeit, um(9));
  assert.equal(a.daten.zustand.einstellungen.filter, 'a');
});
// Punkt 2: Vermerk über den letzten Export
test('Wiederherstellen behält den jetzigen Exportvermerk', () => {
  const jetzt = z('jetzt'); jetzt.einstellungen.export = { am: '2027-03-01', abdruck: 1 };
  assert.deepEqual(behalteExport(jetzt, z('alt')).einstellungen.export, { am: '2027-03-01', abdruck: 1 });
  const alt = z('alt'); alt.einstellungen.export = { am: '2027-01-01', abdruck: 2 };
  assert.deepEqual(behalteExport(z('jetzt'), alt).einstellungen.export, { am: '2027-01-01', abdruck: 2 });
});

test('nur neu eingelesener Stand einer Quelle verdrängt keine Kopie', async () => {
  const speicher = {};
  const adapter = { lies: async k => speicher[k], schreibe: async (w, k) => { speicher[k] = w; } };
  const stand = gelesen => ({ kurse: [], typen: [], basis: [], quellen: { owd: { gelesen } }, einstellungen: {} });
  await legeKopieAn(adapter, stand('a'), 'x', new Date(1));
  await legeKopieAn(adapter, stand('b'), 'y', new Date(2));
  assert.equal(speicher.kopien.length, 1);
});
