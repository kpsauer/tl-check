import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportiere, importiere, merkeExport, erinnern, ausDatei } from '../app/js/sicherung.js';
import { starte } from '../app/js/speicher.js';
import { neuerZustand } from '../app/js/zustand.js';
import { neuerKurs, setzeHaken } from '../app/js/kurs.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const voll = () => {
  const z = neuerZustand(typen);
  z.kurse.push(setzeHaken(neuerKurs(typen[0], { nr: 1, herkunft: 'manuell', d: { theorie: '2027-02-14' } }), typen[0], 'vor', 'owd-vor-1', true));
  return z;
};
const datei = aendere => { const d = JSON.parse(exportiere(voll(), new Date(2027, 0, 1))); aendere(d); return JSON.stringify(d); };

test('Rundlauf ergibt denselben Zustand', () => {
  const z = voll();
  assert.deepEqual(importiere(exportiere(z, new Date())), { ok: true, zustand: z });
});
test('kein JSON', () => assert.deepEqual(importiere('x{'), { ok: false, grund: 'json' }));
test('fremde Datei', () => {
  assert.equal(importiere('{"app":"weightlog"}').grund, 'fremd');
  assert.equal(importiere('null').grund, 'fremd');
});
test('neueres Schema', () => assert.equal(importiere(datei(d => { d.schema = 2; })).grund, 'schema'));
for (const [name, kaputt] of [
  ['kurse kein Array', z => { z.kurse = {}; }],
  ['typen fehlt', z => { delete z.typen; }],
  ['basis fehlt', z => { delete z.basis; }],
  ['einstellungen fehlen', z => { delete z.einstellungen; }],
  ['Kurs ohne Haken-Objekt', z => { delete z.kurse[0].haken; }],
  ['Kurs ohne Termine', z => { z.kurse[0].d = null; }],
  ['Kurs mit unbekanntem Typ', z => { z.kurse[0].typ = 'gibtsnicht'; }],
  ['eigene Liste kaputt', z => { z.kurse[0].eigen = { bloecke: 1 }; }],
  ['Block ohne Punkte', z => { delete z.typen[0].bloecke[0].punkte; }],
  ['Typ ohne Kurs-Infos', z => { delete z.typen[0].info; }],
  ['unbekannter Status', z => { z.status = { owd: 'vielleicht' }; }],
  ['Status kein Objekt', z => { z.status = 'aus'; }],
  ['unbekannte Rolle', z => { z.kurse[0].rolle = 'chef'; }],
  ['Exportvermerk leer', z => { z.einstellungen.export = {}; }],
  ['Exportvermerk ohne Datum', z => { z.einstellungen.export = { am: 'gestern', abdruck: 1 }; }],
]) test(`kaputte Form: ${name}`, () => {
  assert.deepEqual(importiere(datei(d => kaputt(d.zustand))), { ok: false, grund: 'form' });
});
test('alte Sicherung ohne Status bleibt lesbar', () => {
  assert.equal(importiere(datei(d => { delete d.zustand.status; })).ok, true);
});
test('echte App lehnt Test-Datei ab', () =>
  assert.deepEqual(importiere(exportiere(voll(), new Date(), { test: true })), { ok: false, grund: 'testdatei' }));
test('Test-App nimmt Test-Datei und echte Datei', () => {
  assert.equal(importiere(exportiere(voll(), new Date(), { test: true }), { test: true }).ok, true);
  assert.equal(importiere(exportiere(voll(), new Date()), { test: true }).ok, true);
});
const geaendert = z => { const n = structuredClone(z); n.kurse[0].haken.vor = {}; return n; };
test('ohne Kurse keine Erinnerung', () => assert.equal(erinnern(neuerZustand(typen), '2027-01-01'), false));
test('mit Kursen und ohne Export wird erinnert', () => assert.equal(erinnern(voll(), '2027-01-01'), true));
test('nach dem Export 14 Tage Ruhe', () => {
  const z = geaendert(merkeExport(voll(), '2027-01-01'));
  assert.equal(erinnern(z, '2027-01-14'), false);
  assert.equal(erinnern(z, '2027-01-15'), true);
});
test('ohne Änderung seit dem Export keine Erinnerung', () =>
  assert.equal(erinnern(merkeExport(voll(), '2027-01-01'), '2027-04-11'), false));
test('Sicherung aus Version 1 wird gelesen und gestartet', async () => {
  const r = importiere(readFileSync(new URL('daten/sicherung-v1.json', import.meta.url), 'utf8'));
  assert.equal(r.ok, true);
  let wert = r.zustand;
  const s = await starte({ lies: async k => k ? null : wert, schreibe: async (w, k) => { if (!k) wert = w; } }, typen, { version: '2' });
  assert.equal(s.fehler, undefined);
  assert.deepEqual(s.zustand.kurse[0].haken, { vor: { 'owd-vor-1': true } });
});
test('nach dem Import gilt die Datei als Sicherung von ihrem Tag', () => {
  const z = ausDatei(voll(), new Date(2027, 0, 1, 12).toISOString());
  assert.equal(z.einstellungen.export.am, '2027-01-01');
  assert.equal(erinnern(z, '2027-06-01'), false);
  assert.equal(ausDatei(voll(), 'kaputt').einstellungen.export, undefined);
});
test('geänderte Grundlisten ohne Kurse werden auch erinnert', () => {
  const z = neuerZustand(typen);
  z.typen[0].bloecke[0].punkte[0].text = 'geändert';
  assert.equal(erinnern(z, '2027-01-01'), true);
  const s = neuerZustand(typen); s.status = { nx: 'aus' };
  assert.equal(erinnern(s, '2027-01-01'), true);
});
