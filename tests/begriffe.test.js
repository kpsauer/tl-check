// Sichtbare Texte: "Vorlage" statt "Grundliste", im Dialog "Auf Basis"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ordner = new URL('../app/js/', import.meta.url);
const dateien = readdirSync(ordner, { recursive: true }).filter(d => d.endsWith('.js'));
// ohne Kommentare, die sieht niemand in der App
const code = d => readFileSync(new URL(d.replaceAll('\\', '/'), ordner), 'utf8')
  .split('\n').map(z => z.replace(/(^|\s)\/\/ .*$/, '')).join('\n');

test('kein sichtbarer Text sagt noch "Grundliste"', () => {
  assert.deepEqual(dateien.filter(d => /\bGrundliste/.test(code(d))), []);
});

test('Dialog "Neuer Kurstyp": Auf Basis, leer heißt "Leere Liste"', () => {
  const popup = code('ui/popup.js');
  assert.match(popup, /Auf Basis: <b>Leere Liste<\/b>/);
  assert.match(popup, /Basis wählen/);
  assert.match(popup, /zeile\('', 'Leere Liste'\)/);
  assert.doesNotMatch(popup, /Leer beginnen|Vorlage wählen|Vorlage: </);
});

test('sichtbar heißt es "Abschnitt", nicht "Block" oder "Teile"', () => {
  assert.deepEqual(dateien.filter(d => /\bBl(o|ö)ck(e|en|s)?\b|Alle Teile/.test(code(d))), []);
  assert.match(code('screens/kurs.js'), /<h2>Alle Abschnitte<\/h2>/);
});

test('unter der Kopienliste steht die Grenze', () => {
  assert.match(code('screens/einstellungen.js'), /Höchstens \$\{HOECHSTENS\} Kopien, die älteste fällt zuerst weg\./);
});
