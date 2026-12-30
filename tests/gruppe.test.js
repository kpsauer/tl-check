// Gruppe eines Kurstyps: beim Anlegen wählbar und in den Grundlisten änderbar
import test from 'node:test';
import assert from 'node:assert/strict';
import { neuerTyp, abdruckListe, nurGruppe, GRUPPEN, gruppeFuer } from '../app/js/kurs.js';

const typ = () => ({ id: 'x', kurz: 'X', name: 'X', gruppe: 'Kurse', info: { an: false, text: '' }, bloecke: [{ id: 'a', titel: 'A', datum: true, punkte: [] }] });

test('die drei Gruppen', () => assert.deepEqual(GRUPPEN, ['Kurse', 'Intro', 'Specialties']));

test('neuer Kurstyp bekommt die gewählte Gruppe', () => {
  assert.equal(neuerTyp('Neu', typ(), 'Intro').gruppe, 'Intro');
});

test('ohne Wahl gilt die Gruppe der Vorlage, ohne Vorlage Specialties', () => {
  assert.equal(neuerTyp('Neu', typ()).gruppe, 'Kurse');
  assert.equal(neuerTyp('Neu', null).gruppe, 'Specialties');
});

test('Vorschlag im Dialog folgt der Vorlage', () => {
  assert.equal(gruppeFuer(typ()), 'Kurse');
  assert.equal(gruppeFuer(undefined), 'Specialties');
});

test('eine andere Gruppe aus einem anderen Fenster fällt beim Speichern auf', () => {
  assert.notEqual(abdruckListe({ ...typ(), gruppe: 'Intro' }), abdruckListe(typ()));
});

test('nurGruppe: Liste und Kurs-Infos unverändert', () => {
  assert.equal(nurGruppe({ ...typ(), gruppe: 'Intro' }, typ()), true);
  assert.equal(nurGruppe({ ...typ(), gruppe: 'Intro', bloecke: [] }, typ()), false);
  assert.equal(nurGruppe({ ...typ(), info: { an: true, text: '' } }, typ()), false);
});

// ---- Rückfragen: die Gruppe ändert keinen Kurs ----
const offen = [{ typ: 'x', eigen: null }];

test('Verwerfen eines geänderten Kurstyps: die Listen der Kurse ändern sich nicht', async () => {
  const { verwerfFolge } = await import('../app/js/abgleich.js');
  const text = verwerfFolge({ was: 'kurstyp', art: 'geändert', wo: 'X', typ: 'x' }, offen);
  assert.match(text, /Kurse ändern sich dadurch nicht\./);
  assert.doesNotMatch(text, /folgt der Änderung/);
});

test('Übernehmen: ändert das Repo nur die Gruppe, folgt kein Kurs', async () => {
  const { abgleichFolge } = await import('../app/js/abgleich.js');
  const text = abgleichFolge(offen, [typ()], [{ ...typ(), gruppe: 'Intro' }]);
  assert.equal(text, 'Überschrieben: X. Kein angelegter Kurs ist betroffen.');
});

test('Gruppenwahl als Segmente: drei Knöpfe, die aktuelle Gruppe ist gewählt', async () => {
  const { gruppenWahl } = await import('../app/js/ui/popup.js');
  const html = gruppenWahl('g', 'Intro');
  assert.equal(html.match(/type="radio" name="g"/g).length, 3);
  assert.match(html, /value="Intro" checked/);
  assert.equal(html.match(/ checked/g).length, 1);
  assert.doesNotMatch(html, /<select/);
});
