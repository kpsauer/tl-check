// Datumsvorschlag, Uhrzeit des Wochenlaufs, Nummer und Zusatz beim Anlegen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDatum } from '../app/js/termine.js';
import { laufStunde } from '../app/js/datum.js';

const SOMMER = { von: '05-01', bis: '09-30' };
const BLOECKE = [{ id: 'vor', datum: false }, { id: 'theorie', datum: true }, { id: 'pool', datum: true },
  { id: 'fw12', datum: true }, { id: 'fw34', datum: true }];
const start = (d, id, typ = 'owd') => startDatum(typ, BLOECKE, d, SOMMER, id);

// 13.06.2027 ist ein Sonntag, 15.06. ein Dienstag, 16.06. ein Mittwoch
test('OWD folgt dem Wochentagsmuster', () => assert.equal(start({ theorie: '2027-06-13' }, 'fw12'), '2027-06-19'));
test('der Ferienkurs schlägt den Pool am Theorietag vor', () => assert.equal(start({ theorie: '2027-06-16' }, 'pool'), '2027-06-16'));
test('liegt das Muster vor dem Abschnitt davor, gilt der Tag danach', () =>
  assert.equal(start({ theorie: '2027-06-13', pool: '2027-06-25' }, 'fw12'), '2027-06-26'));
test('ohne Muster der Tag nach dem Abschnitt davor', () => assert.equal(start({ theorie: '2027-06-15' }, 'pool'), '2027-06-16'));
test('andere Kurstypen haben kein Muster', () => assert.equal(start({ theorie: '2027-06-13' }, 'pool', 'rescue'), '2027-06-14'));
test('ein leerer Abschnitt dazwischen wird übersprungen', () =>
  assert.equal(start({ theorie: '2027-06-15' }, 'fw34'), '2027-06-16'));
test('ohne Datum davor kein Vorschlag', () => {
  assert.equal(start({}, 'pool'), '');
  assert.equal(start({ pool: '2027-06-20' }, 'theorie'), '');
});

test('die Uhrzeit ist die des Montagslaufs um 05:00 UTC, auch im Sommer', () => {
  assert.equal(laufStunde(new Date(2027, 0, 1)), new Date(Date.UTC(2027, 0, 4, 5)).getHours());
  assert.equal(laufStunde(new Date(2027, 6, 1)), new Date(Date.UTC(2027, 6, 5, 5)).getHours());
});

const code = f => readFileSync(new URL(`../app/js/${f}`, import.meta.url), 'utf8');

test('Neuer Kurs hat Nummer und Zusatz und prüft sie wie Bearbeiten', () => {
  const s = code('screens/manuell.js');
  assert.match(s, /id="nr"/);
  assert.match(s, /id="zusatz"/);
  assert.match(s, /aendereTitel\(/);
});
test('beide Datumsstellen nutzen den Vorschlag', () => {
  for (const f of ['screens/manuell.js', 'screens/kurs.js']) assert.match(code(f), /startDatum\(/, f);
});
test('Einlesen nennt die Uhrzeit', () => assert.match(code('screens/einlesen.js'), /montags ab etwa \$\{laufStunde\(\)\} Uhr/));
