import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerKurs, bloeckeVon, setzeHaken, alleHaken, friereEin, fortschritt, naechsterTeil,
  istOffen, standardJahr, naechsteNr, setzeDatum, gruppe, folgeSatz } from '../app/js/kurs.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const grund = () => structuredClone(typen.find(t => t.id === 'owd'));
const D = { theorie: '2027-02-14', pool: '2027-02-19', fw12: '2027-02-20', fw34: '2027-02-21' };
const kurs = (extra = {}) => neuerKurs(grund(), { nr: 1, herkunft: 'web', d: D, ...extra });
const mitNeu = () => { const t = grund(); t.bloecke[0].punkte.push({ id: 'neu1', text: 'neu' }); return t; };
// hakt alle Blöcke außer den genannten ab
const bis = (k, offen) => bloeckeVon(k, grund()).filter(b => !offen.includes(b.id))
  .reduce((x, b) => alleHaken(x, grund(), b.id, true), k);

test('neuer Kurs merkt sich die Termine auch als Webtermine', () => {
  const k = kurs();
  assert.deepEqual(k.web, D);
  assert.equal(k.eigen, null);
  assert.notEqual(k.d, k.web);
  assert.notEqual(k.id, kurs().id);
});
test('ohne Haken folgt der Kurs der Grundliste', () => {
  assert.equal(bloeckeVon(kurs(), mitNeu())[0].punkte.at(-1).id, 'neu1');
});
test('erster Haken friert ein', () => {
  const k = setzeHaken(kurs(), grund(), 'vor', 'owd-vor-1', true);
  assert.ok(!bloeckeVon(k, mitNeu())[0].punkte.some(p => p.id === 'neu1'));
});
test('alle Haken entfernen taut nicht auf', () => {
  let k = setzeHaken(kurs(), grund(), 'vor', 'owd-vor-1', true);
  k = setzeHaken(k, grund(), 'vor', 'owd-vor-1', false);
  assert.notEqual(k.eigen, null);
});
test('Haken entfernen allein friert nicht ein', () => {
  assert.equal(setzeHaken(kurs(), grund(), 'vor', 'owd-vor-1', false).eigen, null);
  assert.equal(alleHaken(kurs(), grund(), 'vor', false).eigen, null);
});
test('Eingaben bleiben unverändert', () => {
  const k = kurs(), t = grund(), vorher = JSON.stringify([k, t]);
  setzeHaken(k, t, 'vor', 'owd-vor-1', true); alleHaken(k, t, 'pool', true); friereEin(k, t); setzeDatum(k, 'pool', '2027-03-01');
  assert.equal(JSON.stringify([k, t]), vorher);
});
test('CMAS-Block nur mit Option', () => {
  assert.ok(!bloeckeVon(kurs(), grund()).some(b => b.id === 'cmas'));
  assert.ok(bloeckeVon({ ...kurs(), cmas: true }, grund()).some(b => b.id === 'cmas'));
});
test('CMAS nach dem Einfrieren einschalten', () => {
  const k = setzeHaken(kurs(), grund(), 'vor', 'owd-vor-1', true);
  assert.ok(bloeckeVon({ ...k, cmas: true }, grund()).some(b => b.id === 'cmas'));
});
test('Fortschritt zählt sichtbare Punkte', () => {
  const alle = grund().bloecke.filter(b => !b.option).flatMap(b => b.punkte).length;
  const k = alleHaken(kurs(), grund(), 'vor', true);
  assert.deepEqual(fortschritt(k, grund()), [6, alle]);
  assert.deepEqual(fortschritt({ ...k, cmas: true }, grund()), [6, alle + 3]);
});
test('vor dem ersten Termin: Teil ohne Datum davor', () => {
  assert.equal(naechsterTeil(kurs(), grund(), '2027-02-01').teil.id, 'vor');
});
test('sonst der nächste Teil nach Datum', () => {
  const r = naechsterTeil(kurs(), grund(), '2027-02-19');
  assert.equal(r.teil.id, 'pool');
  assert.deepEqual(r.aeltere.map(b => b.id), ['vor', 'theorie']);
});
test('nach dem letzten Termin der Abschluss', () => {
  assert.equal(naechsterTeil(kurs(), grund(), '2027-02-22').teil.id, 'ende');
});
test('nur noch Älteres offen', () => {
  assert.equal(naechsterTeil(bis(kurs(), ['pool']), grund(), '2027-02-22').teil.id, 'pool');
});
test('alles abgehakt', () => {
  assert.deepEqual(naechsterTeil(bis(kurs(), []), grund(), '2027-02-22'), { teil: null, aeltere: [] });
});
test('offen zählt nur Termine ab heute', () => {
  assert.equal(istOffen(kurs(), '2027-02-21'), true);
  assert.equal(istOffen(kurs(), '2027-02-22'), false);
});
test('Standardjahr', () => {
  const alt = kurs({ d: { theorie: '2026-03-01' } });
  assert.equal(standardJahr([alt, kurs()], '2026-12-27'), 2027);
  assert.equal(standardJahr([alt, kurs()], '2026-02-01'), 2026);
  assert.equal(standardJahr([alt], '2026-12-27'), 2026);
  assert.equal(standardJahr([], '2026-12-27'), 2026);
});
test('manuelle Kurse zählen getrennt', () => {
  const kurse = [kurs({ nr: 13 })];
  assert.equal(naechsteNr(kurse, 'owd', 'manuell'), 1);
  assert.equal(naechsteNr(kurse, 'owd', 'web'), 14);
});
test('zurück auf den Webtermin löscht vonHand', () => {
  const k = setzeDatum(kurs(), 'pool', '2027-02-20');
  assert.equal(k.vonHand.pool, true);
  assert.equal(setzeDatum(k, 'pool', '2027-02-19').vonHand.pool, false);
});
test('Gruppe: ab dem ersten Termin laufend, davor geplant', () => {
  assert.equal(gruppe(kurs(), grund(), '2027-02-13'), 'geplant');
  assert.equal(gruppe(kurs(), grund(), '2027-02-14'), 'laufend');
});
test('Gruppe: frühe Haken machen den Kurs nicht laufend', () => {
  assert.equal(gruppe(alleHaken(kurs(), grund(), 'vor', true), grund(), '2027-02-01'), 'geplant');
});
test('Gruppe: vergangen mit offenen Punkten bleibt laufend', () => {
  assert.equal(gruppe(kurs(), grund(), '2027-03-01'), 'laufend');
});
test('Gruppe: ohne Termin geplant', () => {
  assert.equal(gruppe(kurs({ d: {} }), grund(), '2027-03-01'), 'geplant');
});
test('Gruppe: alles abgehakt ist abgeschlossen, auch vor dem letzten Termin', () => {
  assert.equal(gruppe(bis(kurs(), []), grund(), '2027-02-15'), 'fertig');
});
test('Gruppe: CMAS dazu öffnet den Kurs wieder', () => {
  assert.equal(gruppe({ ...bis(kurs(), []), cmas: true }, grund(), '2027-03-01'), 'laufend');
});
test('Gruppe: ohne Punkte nie abgeschlossen', () => {
  const leer = { ...grund(), bloecke: [] };
  assert.equal(gruppe(kurs(), leer, '2027-03-01'), 'geplant');
});
test('Folgesatz zählt nur Kurse des Typs ohne eigene Liste', () => {
  const frei = kurs(), eigen = setzeHaken(kurs(), grund(), 'vor', 'owd-vor-1', true), fremd = { ...kurs(), typ: 'nx' };
  assert.equal(folgeSatz([eigen, fremd], 'owd'), 'Kein angelegter Kurs ist betroffen.');
  assert.equal(folgeSatz([frei, eigen, fremd], 'owd'), '1 Kurs ohne eigene Liste folgt der Änderung.');
  assert.equal(folgeSatz([frei, kurs(), eigen], 'owd'), '2 Kurse ohne eigene Liste folgen der Änderung.');
});

test('Listenstand: ohne Punkte leer, sonst vorläufig oder komplett', async () => {
  const { listenstand } = await import('../app/js/kurs.js');
  const mitPunkt = [{ punkte: [{ id: 'p' }] }];
  assert.equal(listenstand({ bloecke: [] }), 'leer');
  assert.equal(listenstand({ bloecke: [{ punkte: [] }], vorlaeufig: true }), 'leer');
  assert.equal(listenstand({ bloecke: mitPunkt, vorlaeufig: true }), 'vor');
  assert.equal(listenstand({ bloecke: mitPunkt }), 'ok');
});

test('erkennt, ob sich die Grundliste seit dem Öffnen des Editors geändert hat', async () => {
  const { abdruckListe } = await import('../app/js/kurs.js');
  const typ = { bloecke: [{ id: 'b', punkte: [] }], info: { an: false, text: '' } }, start = abdruckListe(typ);
  assert.equal(abdruckListe(structuredClone(typ)), start);
  assert.notEqual(abdruckListe({ ...typ, bloecke: [] }), start);
  assert.notEqual(abdruckListe({ ...typ, info: { an: true, text: '' } }), start);
  assert.notEqual(abdruckListe(undefined), start);
});
