// Funde aus der Abschlussprüfung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportiere, importiere } from '../app/js/sicherung.js';
import { neuerZustand } from '../app/js/zustand.js';
import { neuerKurs, speichereKursliste, angezeigtesJahr } from '../app/js/kurs.js';
import { uebernimm, warnungen } from '../app/js/abweichung.js';
import { erstelleAblage, idbAdapter } from '../app/js/speicher.js';
import { erstelleRouter } from '../app/js/router.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const typ = () => structuredClone(typen.find(t => t.id === 'owd'));
const roh = (d = {}) => neuerKurs(typ(), { nr: 1, herkunft: 'manuell', d });
const P = { id: 'neu-1', text: 'x' };
const mit = (bloecke, punkt) => { const b = structuredClone(bloecke); b[0].punkte.push(punkt); return b; };

for (const [name, kaputt] of [
  ['Datum als Liste', z => { z.kurse[0].d = { pool: ['2027-02-19'] }; }],
  ['Sommerhalbjahr als Liste', z => { z.einstellungen.von = ['06-01']; }],
  ['keine Kurstypen', z => { z.typen = []; z.kurse = []; }],
]) test(`Import lehnt ab: ${name}`, () => {
  const z = neuerZustand(typen); z.kurse.push(roh({ pool: '2027-02-19' }));
  const d = JSON.parse(exportiere(z, new Date())); kaputt(d.zustand);
  assert.equal(importiere(JSON.stringify(d)).grund, 'form');
});

test('neu in Kurs und Grundliste, dann gelöscht: kommt nicht zurück', () => {
  const r = speichereKursliste(roh(), typ(), typ().bloecke, mit(typ().bloecke, P));
  assert.ok(!r.typ.bloecke[0].punkte.some(p => p.id === P.id));
});
test('neu in Kurs und Grundliste, dann umbenannt: Grundliste zieht mit', () => {
  const r = speichereKursliste(roh(), typ(), mit(typ().bloecke, { ...P, text: 'besser' }), mit(typ().bloecke, P));
  assert.equal(r.typ.bloecke[0].punkte.at(-1).text, 'besser');
});
test('Übernehmen, wenn der Block in der Grundliste fehlt, legt ihn an', () => {
  const k = speichereKursliste(roh(), typ(), mit(typ().bloecke, P), typ().bloecke).kurs;
  const ohne = typ(); ohne.bloecke.shift();
  const r = uebernimm(k, ohne);
  assert.ok(r.typ.bloecke.find(b => b.id === 'vor')?.punkte.some(p => p.id === P.id));
  assert.equal(warnungen(r.kurs, r.typ).length, 0);
});

test('gewähltes Jahr gilt nur im Kalenderjahr der Wahl', () => {
  const kurse = [roh({ theorie: '2027-03-01' }), roh({ theorie: '2028-03-01' })];
  const e = { jahr: 2027, jahrIm: 2027 };
  assert.equal(angezeigtesJahr(kurse, e, '2027-05-01'), 2027);
  assert.equal(angezeigtesJahr(kurse, e, '2028-01-10'), 2028);
  assert.equal(angezeigtesJahr(kurse, { jahr: 2031, jahrIm: 2027 }, '2027-02-01'), 2027);
});

test('Stand aus einem anderen Fenster wird nachgeladen statt überschrieben', async () => {
  const a = { wert: null, lies: async () => a.wert, schreibe: async w => { a.wert = w; } };
  let gemeldet = 0;
  const eins = erstelleAblage(a, neuerZustand(typen)), zwei = erstelleAblage(a, neuerZustand(typen), undefined, () => gemeldet++);
  await zwei.aendere(z => { z.geloescht.push('von-zwei'); });
  assert.equal(gemeldet, 1);
  await eins.neuLesen();
  await eins.aendere(z => { z.einstellungen.filter = 'owd'; });
  assert.deepEqual(a.wert.geloescht, ['von-zwei']);
});

test('nach verlorener Datenbankverbindung wird neu geöffnet', async () => {
  let geoeffnet = 0, tot = false;
  const spaeter = fn => setImmediate(fn);
  globalThis.indexedDB = { open() {
    const nr = ++geoeffnet, anfrage = {};
    anfrage.result = { close() {}, transaction() {
      if (tot && nr === 1) throw new Error('InvalidStateError');
      const t = { objectStore: () => ({ put: () => ({}), get: () => ({ result: 'da' }) }) };
      spaeter(() => t.oncomplete());
      return t;
    } };
    spaeter(() => anfrage.onsuccess());
    return anfrage;
  } };
  const a = idbAdapter();
  await a.schreibe(1);
  tot = true;
  await a.schreibe(2);
  assert.equal(geoeffnet, 2);
  delete globalThis.indexedDB;
});

test('Router kennt ungespeicherte Änderungen', () => {
  const r = erstelleRouter({ lies: () => '', setze() {}, zeige() {} });
  assert.equal(r.ungespeichert(), false);
  let dreckig = false;
  r.verlassenErlaubt(async () => true, () => dreckig);
  assert.equal(r.ungespeichert(), false);
  dreckig = true;
  assert.equal(r.ungespeichert(), true);
  r.verlassenErlaubt(null);
  assert.equal(r.ungespeichert(), false);
});

const BLOCK = { id: 'b-neu', titel: 'Neu', datum: true, punkte: [{ id: 'neu-2', text: 'y' }] };
const mitBlock = (bloecke, block) => [...structuredClone(bloecke), structuredClone(block)];
test('neuer Block auch in der Grundliste, dann gelöscht: bleibt nicht leer zurück', () => {
  const r = speichereKursliste(roh(), typ(), typ().bloecke, mitBlock(typ().bloecke, BLOCK));
  assert.ok(!r.typ.bloecke.some(b => b.id === BLOCK.id));
});
test('neuer Block auch in der Grundliste, dann umbenannt: Titel zieht mit', () => {
  const r = speichereKursliste(roh(), typ(), mitBlock(typ().bloecke, { ...BLOCK, titel: 'Anders' }), mitBlock(typ().bloecke, BLOCK));
  assert.equal(r.typ.bloecke.at(-1).titel, 'Anders');
});
