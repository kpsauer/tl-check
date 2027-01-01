import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerZustand, loescheKurs, schluessel, statusVon, setzeStatus, rolleVon, setzeDabei, setzeRolle } from '../app/js/zustand.js';
import { starte, ladeZustand, speichereZustand, erstelleAblage } from '../app/js/speicher.js';
import { neuerKurs } from '../app/js/kurs.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const attrappe = (wert = null) => {
  const a = { wert, geschrieben: [], lies: async () => a.wert, schreibe: async w => { a.wert = w; a.geschrieben.push(w); } };
  return a;
};

test('erster Start legt typen und basis aus dem Repo an', async () => {
  const a = attrappe();
  const { zustand } = await starte(a, typen);
  assert.equal(zustand.schema, 1);
  assert.deepEqual(zustand.typen, typen);
  assert.deepEqual(zustand.basis, typen);
  assert.notEqual(zustand.typen, zustand.basis);
  assert.deepEqual(zustand.einstellungen, { von: '06-01', bis: '09-15', thema: 'system', nurMeine: true, filter: 'alle', jahr: null });
  assert.equal(a.geschrieben.length, 1);
});
test('vorhandener Stand wird geladen und nicht überschrieben', async () => {
  const alt = neuerZustand(typen); alt.einstellungen.nurMeine = false;
  const a = attrappe(alt);
  assert.equal((await starte(a, typen)).zustand.einstellungen.nurMeine, false);
  assert.equal(a.geschrieben.length, 0);
});
test('Lesefehler: fehler statt leerem Stand, schreibe wird nie gerufen', async () => {
  const a = attrappe(); a.lies = async () => { throw new Error('kaputt'); };
  const r = await starte(a, typen);
  assert.ok(r.fehler);
  assert.equal(r.zustand, undefined);
  assert.equal(a.geschrieben.length, 0);
});
test('neueres oder fremdes Format wird nicht überschrieben', async () => {
  for (const wert of [{ schema: 2 }, 'quatsch', { schema: 1 }]) {
    const a = attrappe(wert);
    assert.ok((await starte(a, typen)).fehler);
    assert.equal(a.geschrieben.length, 0);
  }
});
test('Speichern und Laden', async () => {
  const a = attrappe();
  assert.equal(await ladeZustand(a), null);
  await speichereZustand(a, { schema: 1 });
  assert.deepEqual(await ladeZustand(a), { schema: 1 });
});
test('Änderungen werden nacheinander geschrieben, der neueste Stand gewinnt', async () => {
  const a = attrappe(); let erster = true;
  a.schreibe = async w => { const warte = erster ? 20 : 0; erster = false; await new Promise(r => setTimeout(r, warte)); a.wert = w; };
  const ablage = erstelleAblage(a, neuerZustand(typen));
  ablage.aendere(z => { z.einstellungen.filter = 'eins'; });
  await ablage.aendere(z => ({ ...z, einstellungen: { ...z.einstellungen, filter: 'zwei' } }));
  assert.equal(a.wert.einstellungen.filter, 'zwei');
  assert.equal(ablage.zustand.einstellungen.filter, 'zwei');
});
test('Schreibfehler wird gemeldet und sperrt spätere Schreibversuche nicht', async () => {
  const a = attrappe(), fehler = []; let n = 0;
  a.schreibe = async w => { if (!n++) throw new Error('voll'); a.wert = w; };
  const ablage = erstelleAblage(a, neuerZustand(typen), e => fehler.push(e.message));
  await ablage.aendere(() => {});
  await ablage.aendere(z => { z.einstellungen.filter = 'x'; });
  assert.deepEqual(fehler, ['voll']);
  assert.equal(a.wert.einstellungen.filter, 'x');
});
test('gelöschter Web-Kurs landet in geloescht, manueller nicht', () => {
  const owd = typen[0];
  const web = neuerKurs(owd, { nr: 1, herkunft: 'web', artikel: '350', d: { theorie: '2027-02-14' } });
  const man = neuerKurs(owd, { nr: 1, herkunft: 'manuell', d: { theorie: '2027-02-14' } });
  let z = { ...neuerZustand(typen), kurse: [web, man] };
  z = loescheKurs(z, web.id);
  z = loescheKurs(z, man.id);
  assert.deepEqual(z.kurse, []);
  assert.deepEqual(z.geloescht, ['owd|2027|350']);
});
test('Schlüssel nimmt das Jahr aus dem Webtermin', () => {
  const k = neuerKurs(typen[0], { nr: 1, herkunft: 'web', artikel: '7', d: { theorie: '2027-12-30' } });
  assert.equal(schluessel({ ...k, d: { theorie: '2028-01-02' } }), 'owd|2027|7');
  assert.equal(schluessel({ ...k, artikel: null }), null);
});
const mitKurs = (tl = true) => {
  const k = neuerKurs(typen[0], { nr: 1, herkunft: 'manuell', d: { theorie: '2027-02-14' }, tl });
  return { ...neuerZustand(typen), kurse: [k] };
};
test('Status: ohne Angabe Abnahme, alter ausgeschalteter Schalter heißt Aus', () => {
  const z = neuerZustand(typen);
  assert.equal(statusVon(z, 'owd'), 'abnahme');
  assert.equal(statusVon({ ...z, berechtigt: { owd: false } }, 'owd'), 'aus');
  delete z.status;
  assert.equal(statusVon(z, 'owd'), 'abnahme');
});
test('Status setzen gewinnt gegen den alten Schalter und ändert die Eingabe nicht', () => {
  const z = { ...neuerZustand(typen), berechtigt: { owd: false } }, vorher = JSON.stringify(z);
  assert.equal(statusVon(setzeStatus(z, 'owd', 'assistenz'), 'owd'), 'assistenz');
  assert.equal(JSON.stringify(z), vorher);
});
test('Rolle folgt dem Status, solange ich nicht dabei bin', () => {
  const z = setzeStatus(mitKurs(false), 'owd', 'assistenz');
  assert.equal(rolleVon(z, z.kurse[0]), 'assistenz');
  const n = setzeStatus(z, 'owd', 'abnahme');
  assert.equal(rolleVon(n, n.kurse[0]), 'tl');
});
test('Rolle bleibt beim Statuswechsel erhalten', () => {
  let z = setzeStatus(mitKurs(false), 'owd', 'assistenz');
  z.kurse[0] = setzeDabei(z.kurse[0], true);
  z = setzeStatus(z, 'owd', 'abnahme');
  assert.equal(rolleVon(z, z.kurse[0]), 'assistenz');
  assert.equal(rolleVon(setzeStatus(z, 'owd', 'aus'), z.kurse[0]), 'assistenz');
});
test('als TL gehaltener Kurs bleibt TL, auch wenn der Typ auf Assistenz geht', () => {
  const z = setzeStatus(mitKurs(), 'owd', 'assistenz');
  assert.equal(rolleVon(z, z.kurse[0]), 'tl');
});
test('Ausschalten vergisst die Rolle, Einschalten nimmt den jetzigen Status', () => {
  let z = setzeStatus(setzeStatus(mitKurs(), 'owd', 'assistenz'), 'owd', 'abnahme');
  z = setzeStatus(z, 'owd', 'assistenz');
  z.kurse[0] = setzeDabei(setzeDabei(z.kurse[0], false), true);
  assert.equal(z.kurse[0].tl, true);
  assert.equal(rolleVon(z, z.kurse[0]), 'assistenz');
});
test('gewählte Rolle gilt nur für den Kurs und übersteht den Statuswechsel', () => {
  let z = mitKurs();
  const vorher = JSON.stringify(z.kurse[0]);
  const neu = setzeRolle(z.kurse[0], 'assistenz');
  assert.equal(JSON.stringify(z.kurse[0]), vorher);
  z.kurse[0] = neu;
  assert.equal(rolleVon(z, z.kurse[0]), 'assistenz');
  assert.equal(statusVon(z, 'owd'), 'abnahme');
  z = setzeStatus(z, 'owd', 'aus');
  assert.equal(rolleVon(z, z.kurse[0]), 'assistenz');
});
test('Austragen vergisst die gewählte Rolle', () => {
  const k = setzeDabei(setzeRolle(mitKurs().kurse[0], 'assistenz'), false);
  assert.equal('rolle' in k, false);
});
