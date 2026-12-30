// Funde aus den Reviews, entschieden am 2026-12-29
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as abgleich from '../app/js/abgleich.js';
import * as kurs from '../app/js/kurs.js';
import * as datum from '../app/js/datum.js';
import * as speicher from '../app/js/speicher.js';
import { setzeZurueck } from '../app/js/abweichung.js';
import { exportiere, importiere } from '../app/js/sicherung.js';
import { neuerZustand } from '../app/js/zustand.js';
import { route } from '../app/js/router.js';

const { gleicheAb, loese, lokaleAenderungen, pruefeAbgleich } = abgleich;
const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const p = (id, text = 'a') => ({ id, text });
const block = (id, punkte, extra = {}) => ({ id, titel: id, datum: false, punkte, ...extra });
const typ = (bloecke, extra = {}) => ({ id: 't', kurz: 'T', name: 'Typ', gruppe: 'Kurse', info: { an: false, text: '' }, bloecke, ...extra });
const wo = typen => typen[0].bloecke.map(b => b.id + ':' + b.punkte.map(x => x.id + '=' + x.text).join(','));

// ---- verschobener Punkt ----
const B = [typ([block('a', [p('x'), p('y')]), block('b', [p('z')])])];
const R = [typ([block('a', [p('y')]), block('b', [p('z'), p('x')])])];
test('verschoben, bei mir unverändert', () => {
  const r = gleicheAb(B, B, R);
  assert.deepEqual([wo(r.typen), r.konflikte.length], [['a:y=a', 'b:z=a,x=a'], 0]);
});
test('verschoben, von mir gelöscht: bleibt gelöscht', () => {
  const r = gleicheAb(B, [typ([block('a', [p('y')]), block('b', [p('z')])])], R);
  assert.deepEqual([wo(r.typen), r.konflikte.length], [['a:y=a', 'b:z=a'], 0]);
});
test('verschoben, von mir geändert: mein Text wandert mit, nichts doppelt', () => {
  const meine = [typ([block('a', [p('x', 'mein'), p('y')]), block('b', [p('z')])])];
  const r = gleicheAb(B, meine, R);
  assert.deepEqual([wo(r.typen), r.konflikte.length], [['a:y=a', 'b:z=a,x=mein'], 0]);
  assert.equal(meine[0].bloecke[0].punkte.length, 2);
});
test('verschoben und im Repo geändert, bei mir auch: ein Konflikt am neuen Ort', () => {
  const repo = [typ([block('a', [p('y')]), block('b', [p('z'), p('x', 'repo')])])];
  const r = gleicheAb(B, [typ([block('a', [p('x', 'mein'), p('y')]), block('b', [p('z')])])], repo);
  assert.equal(r.konflikte.length, 1);
  assert.deepEqual(wo(loese(r, r.konflikte[0].key, 'meine').typen), ['a:y=a', 'b:z=a,x=mein']);
  assert.deepEqual(wo(loese(r, r.konflikte[0].key, 'repo').typen), ['a:y=a', 'b:z=a,x=repo']);
});
test('verschoben in einen neuen Block: mein Text bleibt, gelöscht bleibt gelöscht', () => {
  const repo = [typ([block('a', [p('y')]), block('neu', [p('x')]), block('b', [p('z')])])];
  const geaendert = gleicheAb(B, [typ([block('a', [p('x', 'mein'), p('y')]), block('b', [p('z')])])], repo);
  assert.deepEqual([wo(geaendert.typen), geaendert.konflikte.length], [['a:y=a', 'neu:x=mein', 'b:z=a'], 0]);
  const weg = gleicheAb(B, [typ([block('a', [p('y')]), block('b', [p('z')])])], repo);
  assert.deepEqual(wo(weg.typen), ['a:y=a', 'neu:', 'b:z=a']);
});
test('verschoben in einen Block, den ich gelöscht habe: mein Punkt geht nicht verloren', () => {
  const r = gleicheAb(B, [typ([block('a', [p('x', 'mein'), p('y')])])], R);
  const alle = r.typen[0].bloecke.flatMap(b => b.punkte.map(x => x.id));
  assert.equal(alle.filter(id => id === 'x').length, 1);
});

// ---- Export mit Position ----
test('neue Punkte und Blöcke sagen, wonach sie stehen', () => {
  const basis = [typ([block('a', [p('x'), p('y')])])];
  const meine = [typ([block('n', [p('n1')]), block('a', [p('x'), p('m'), p('y')])])];
  const nach = Object.fromEntries(lokaleAenderungen(basis, meine).filter(a => a.art === 'neu').map(a => [a.id, a.nach]));
  assert.deepEqual(nach, { n: null, n1: null, m: 'x' });
});

// ---- Rückfragetext ----
test('Rückfrage nennt Kurs-Infos für alle Kurse', () => {
  const alt = [typ([])], neu = [typ([], { info: { an: true, text: 'i' } })];
  const kurse = [{ typ: 't', eigen: {} }];
  assert.match(abgleich.abgleichFolge(kurse, alt, neu), /Kurs-Infos gelten für alle Kurse/);
  assert.doesNotMatch(abgleich.abgleichFolge(kurse, alt, neu), /Kein angelegter/);
  assert.match(abgleich.abgleichFolge([{ typ: 't', eigen: null }], alt, [typ([block('a', [p('x')])])]), /1 Kurs ohne eigene Liste folgt/);
  const info = abgleich.verwerfFolge({ was: 'kurs-infos', art: 'geändert', wo: 'X', typ: 't' }, kurse);
  assert.match(info, /Kurs-Infos gelten für alle Kurse/);
  assert.doesNotMatch(info, /Kein angelegter/);
});

// ---- Mitternacht ----
test('Tageswechsel zeichnet einmal neu, aber nie während einer Eingabe', () => {
  let tag = '2027-01-01', beschaeftigt = false, gezeichnet = 0;
  const pruefe = datum.tagWaechter(() => tag, () => beschaeftigt, () => gezeichnet++);
  pruefe(); tag = '2027-01-02'; beschaeftigt = true; pruefe();
  assert.equal(gezeichnet, 0);
  beschaeftigt = false; pruefe(); pruefe();
  assert.equal(gezeichnet, 1);
});

// ---- Filter ----
test('Filter springt auf alle, wenn er den neuen Kurs verstecken würde', () => {
  assert.equal(kurs.filterNach('owd', 'nx'), 'alle');
  assert.equal(kurs.filterNach('nx', 'nx'), 'nx');
  assert.equal(kurs.filterNach('alle', 'nx'), 'alle');
});

// ---- Kopie ----
test('Kopie eines Typs nimmt den CMAS-Block nicht mit', () => {
  const vorlage = typ([block('a', [p('x')]), block('cmas', [p('c')], { option: 'cmas' })]);
  assert.deepEqual(kurs.neuerTyp('Neu', vorlage).bloecke.map(b => b.id), ['a']);
  assert.equal(vorlage.bloecke.length, 2);
});

// ---- Zurücksetzen ----
test('Zurücksetzen friert nicht ein, wenn nur ein eigener Punkt abgehakt war', () => {
  const t = typ([block('a', [p('x')])]);
  const k = { haken: { a: { mein: true } }, eigen: { bloecke: [], start: [] }, ignoriert: [], erledigt: [] };
  assert.equal(setzeZurueck(k, t).eigen, null);
  assert.notEqual(setzeZurueck({ ...k, haken: { a: { x: true } } }, t).eigen, null);
});

// ---- Import ----
test('Import lehnt doppelte Kurs-IDs und unbekannte Gruppen ab', () => {
  const z = neuerZustand(typen);
  const k = kurs.neuerKurs(typen[0], { nr: 1, herkunft: 'manuell', d: { theorie: '2027-02-14' } });
  const ein = stand => importiere(exportiere(stand, new Date())).ok;
  assert.equal(ein({ ...z, kurse: [k] }), true);
  assert.equal(ein({ ...z, kurse: [k, structuredClone(k)] }), false);
  const fremd = structuredClone(z); fremd.typen[0].gruppe = 'Sonstiges';
  assert.equal(ein(fremd), false);
});

// ---- Adresse ----
test('verstümmelte Adresse führt zur Kursliste', () => assert.deepEqual(route('#/kurs/%'), { screen: 'kurse', id: null }));

// ---- alte Termine ----
test('Termine gelöschter oder datumsloser Blöcke zählen nicht', () => {
  const t = typ([block('a', [p('x')], { datum: true }), block('b', [p('y')])]);
  const k = { d: { a: '2027-05-01', b: '2026-01-01', weg: '2028-01-01' }, cmas: false, eigen: null };
  const s = kurs.nurSichtbareTermine(k, t);
  assert.deepEqual(s.d, { a: '2027-05-01' });
  assert.equal(kurs.ersterTermin(s), '2027-05-01');
  assert.equal(Object.keys(k.d).length, 3);
});

// ---- Start ohne Grundlisten ----
test('ladeGrundlisten liefert null statt zu scheitern', async () => {
  const ok = d => async () => ({ ok: true, json: async () => d });
  assert.deepEqual(await speicher.ladeGrundlisten(ok([1])), [1]);
  assert.equal(await speicher.ladeGrundlisten(ok({})), null);
  assert.equal(await speicher.ladeGrundlisten(async () => ({ ok: false })), null);
  assert.equal(await speicher.ladeGrundlisten(async () => { throw new Error('offline'); }), null);
  assert.equal(await speicher.ladeGrundlisten(async () => ({ ok: true, json: async () => { throw new SyntaxError(); } })), null);
});
test('ohne Grundlisten startet der gespeicherte Stand, ohne Stand gibt es einen Fehler', async () => {
  const alt = neuerZustand(typen);
  const adapter = wert => ({ lies: async () => wert, schreibe: async () => assert.fail('darf nicht schreiben') });
  assert.equal((await speicher.starte(adapter(alt), null)).zustand, alt);
  assert.match((await speicher.starte(adapter(undefined), null)).fehler, /Vorlagen fehlen/);
  assert.equal(pruefeAbgleich(alt, null).stand, 'gleich');
});

test('verschoben in einen Block, den ich gelöscht habe: auch mit "Block aus dem Repo" nie doppelt', () => {
  const meine = [typ([block('a', [p('x', 'mein'), p('y')])])];
  let r = gleicheAb(B, meine, R);
  r = loese(loese(r, 't/a/x', 'meine'), 't/b', 'repo');
  assert.equal(r.konflikte.length, 0);
  assert.deepEqual(wo(r.typen), ['a:y=a', 'b:z=a,x=mein']);
});
test('Zurücksetzen nimmt Haken an Punkten mit, die es nicht mehr gibt', () => {
  const t = typ([block('a', [p('x')])]);
  const k = { haken: { a: { x: true, weg: true }, alt: { q: true } }, eigen: { bloecke: [], start: [] }, ignoriert: [], erledigt: [] };
  assert.deepEqual(setzeZurueck(k, t).haken, { a: { x: true } });
});
