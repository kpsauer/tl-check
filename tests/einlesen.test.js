import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vergleiche, wendeAn, merkeStand, pruefeTermine, nichtGeprueft } from '../app/js/einlesen.js';
import { neuerKurs, badgesVon, speichereBearbeitung } from '../app/js/kurs.js';
import { neuerZustand, setzeStatus } from '../app/js/zustand.js';
import { importiere, exportiere } from '../app/js/sicherung.js';

const owd = { id: 'owd', kurz: 'OWD', name: 'Open Water Diver', gruppe: 'Kurse', info: { an: false, text: '' },
  bloecke: ['theorie', 'pool', 'fw12', 'fw34'].map(id => ({ id, titel: id, datum: true, punkte: [{ id: 'p-' + id, text: id }] })) };
const D = { theorie: '2027-02-14', pool: '2027-02-17', fw12: '2027-02-20', fw34: '2027-02-21' };
const HEUTE = '2027-01-01';
const web = (mehr = {}) => ({ nr: 1, artikel: '350', termine: { ...D }, ...mehr });
const t = (...kurse) => ({ quellen: { owd: { gelesen: '2027-01-01T05:00:00.000Z', fehler: null, kurse } } });
const eingelesen = (mehr = {}) => ({ ...neuerKurs(owd, { nr: 1, herkunft: 'web', d: D, artikel: '350' }), ...mehr });
const manuell = (d = D, mehr = {}) => ({ ...neuerKurs(owd, { nr: 3, herkunft: 'manuell', d }), ...mehr });
const z = (...kurse) => ({ ...neuerZustand([owd]), kurse });
const arten = l => l.map(a => a.art);
const vorgewaehlt = l => new Set(l.filter(a => a.vorausgewaehlt).map(a => a.key));
const alles = (stand, termine, heute = HEUTE) => { const l = vergleiche(stand, termine, heute); return wendeAn(stand, l, vorgewaehlt(l)); };

test('Erkennung über Typ, Jahr, Artikel', () => {
  const l = vergleiche(z(eingelesen()), t(web({ nr: 2 })), HEUTE);
  assert.deepEqual(arten(l), ['nummer']);
  assert.equal(l[0].vorausgewaehlt, true);
});
test('neue Nummer: Zusatz bleibt, verglichen wird gegen die zuletzt gelesene', () => {
  const stand = z(eingelesen({ zusatz: 'Abend' }));
  const neu = alles(stand, t(web({ nr: 2 })));
  assert.equal(neu.kurse[0].nr, 2);
  assert.equal(neu.kurse[0].zusatz, 'Abend');
  const abgewaehlt = wendeAn(stand, vergleiche(stand, t(web({ nr: 2 })), HEUTE), new Set());
  assert.equal(abgewaehlt.kurse[0].nr, 1);
  assert.deepEqual(vergleiche(abgewaehlt, t(web({ nr: 2 })), HEUTE), []);
});
test('nur geändert gegenüber web', () => {
  const k = eingelesen();
  k.d.pool = '2027-02-19'; k.vonHand.pool = true;
  assert.deepEqual(vergleiche(z(k), t(web()), HEUTE), []);
});
test('selbst geändert nicht vorausgewählt', () => {
  const k = eingelesen();
  k.d.pool = '2027-02-19'; k.vonHand.pool = true;
  const [a] = vergleiche(z(k), t(web({ termine: { ...D, pool: '2027-02-18' } })), HEUTE);
  assert.deepEqual([a.art, a.blockId, a.alt, a.neu, a.vonHandAuf, a.vorausgewaehlt], ['termin', 'pool', D.pool, '2027-02-18', '2027-02-19', false]);
});
test('selbst schon auf den neuen Termin gesetzt: vorausgewählt', () => {
  const k = eingelesen();
  k.d.pool = '2027-02-18'; k.vonHand.pool = true;
  const [a] = vergleiche(z(k), t(web({ termine: { ...D, pool: '2027-02-18' } })), HEUTE);
  assert.equal(a.vorausgewaehlt, true);
  assert.equal(a.vonHandAuf, undefined);
});
test('abgewählt', () => {
  const stand = z(eingelesen()), termine = t(web({ termine: { ...D, pool: '2027-02-18' } }));
  const neu = wendeAn(stand, vergleiche(stand, termine, HEUTE), new Set());
  assert.equal(neu.kurse[0].d.pool, D.pool);
  assert.equal(neu.kurse[0].web.pool, '2027-02-18');
  assert.equal(neu.kurse[0].vonHand.pool, true);
  assert.deepEqual(vergleiche(neu, termine, HEUTE), []);
  assert.equal(stand.kurse[0].web.pool, D.pool, 'Eingabe bleibt unverändert');
});
test('ein fehlender Block löscht nie ein Datum', () => {
  const { pool, ...ohne } = D;
  const neu = alles(z(eingelesen()), t(web({ termine: ohne })));
  assert.equal(neu.kurse[0].d.pool, D.pool);
  assert.equal(neu.kurse[0].web.pool, D.pool);
});
test('neuer Kurs: Daten, Nummer, Artikel, Badges, ohne TL', () => {
  const l = vergleiche(z(), t(web({ nr: 5, badges: ['Ferienkurs'] })), HEUTE);
  assert.deepEqual(arten(l), ['neu']);
  const [k] = wendeAn(z(), l, vorgewaehlt(l)).kurse;
  assert.deepEqual([k.nr, k.webNr, k.herkunft, k.artikel, k.tl, k.webBadges], [5, 5, 'web', '350', false, ['Ferienkurs']]);
  assert.deepEqual(k.d, D);
  assert.deepEqual(k.web, D);
  assert.deepEqual(wendeAn(z(), l, new Set()).kurse, []);
});
test('neu nicht angeboten: alles vorbei, Typ Aus, unbekannter Typ', () => {
  assert.deepEqual(vergleiche(z(), t(web()), '2027-03-01'), []);
  assert.deepEqual(arten(vergleiche(z(), t(web()), D.fw34)), ['neu']);
  assert.deepEqual(vergleiche(setzeStatus(z(), 'owd', 'aus'), t(web()), HEUTE), []);
  assert.deepEqual(vergleiche(z(), { quellen: { xx: t(web()).quellen.owd } }, HEUTE), []);
});
test('Typ Aus: angelegte Kurse werden weiter aktualisiert', () =>
  assert.deepEqual(arten(vergleiche(setzeStatus(z(eingelesen()), 'owd', 'aus'), t(web({ nr: 2 })), HEUTE)), ['nummer']));
test('gelöschter Kurs', () =>
  assert.deepEqual(vergleiche({ ...z(), geloescht: ['owd|2027|350'] }, t(web()), HEUTE), []));
test('verknuepfen', () => {
  const k = manuell(D, { haken: { pool: { 'p-pool': true } }, zusatz: 'Abend' });
  const l = vergleiche(z(k), t(web()), HEUTE);
  assert.deepEqual(arten(l), ['verknuepfen']);
  const [neu] = wendeAn(z(k), l, vorgewaehlt(l)).kurse;
  assert.deepEqual([neu.artikel, neu.herkunft, neu.nr, neu.webNr, neu.zusatz], ['350', 'web', 1, 1, 'Abend']);
  assert.deepEqual(neu.haken, k.haken);
  assert.deepEqual(neu.web, D);
  assert.deepEqual(vergleiche(z(neu), t(web()), HEUTE), []);
});
test('ohne Artikel mehrdeutig', () => {
  assert.deepEqual(arten(vergleiche(z(manuell(), manuell(D, { nr: 4 })), t(web()), HEUTE)), ['unklar']);
  // zwei Web-Kurse mit denselben Terminen passen auf einen Kurs: auch das ist unklar
  assert.deepEqual(arten(vergleiche(z(manuell()), t(web(), web({ nr: 2, artikel: '351' })), HEUTE)), ['unklar', 'unklar']);
});
test('verschwunden', () => {
  const stand = z(eingelesen()), termine = t(web({ artikel: '999', termine: { ...D, theorie: '2027-03-07' } }));
  const l = vergleiche(stand, termine, HEUTE);
  assert.deepEqual(arten(l), ['neu', 'verschwunden']);
  const neu = wendeAn(stand, l, new Set());
  assert.equal(neu.kurse.length, 1);
  assert.equal(neu.kurse[0].fehltAufSeite, true);
  assert.deepEqual(arten(vergleiche(neu, termine, HEUTE)), ['neu']);
});
test('wieder auf der Seite', () => {
  const stand = z(eingelesen({ fehltAufSeite: true }));
  assert.deepEqual(arten(vergleiche(stand, t(web()), HEUTE)), ['wieder']);
  assert.equal(alles(stand, t(web())).kurse[0].fehltAufSeite, false);
});
test('vergangen nicht verschwunden', () =>
  assert.deepEqual(vergleiche(z(eingelesen()), t(web({ artikel: '999' })), '2027-03-01'), []));
test('Quelle mit fehler', () => {
  const termine = t(web({ nr: 2 }));
  termine.quellen.owd.fehler = 'x';
  assert.deepEqual(vergleiche(z(eingelesen()), termine, HEUTE), []);
});
test('Badges von der Seite: dazu und entfallen werden gemeldet', () => {
  const termine = t(web({ badges: ['Ferienkurs'] }));
  const [dazu] = vergleiche(z(eingelesen()), termine, HEUTE);
  assert.deepEqual([dazu.art, dazu.alt, dazu.neu], ['badges', [], ['Ferienkurs']]);
  const mit = alles(z(eingelesen()), termine);
  assert.deepEqual(mit.kurse[0].webBadges, ['Ferienkurs']);
  assert.deepEqual(vergleiche(mit, t(web()), HEUTE)[0].neu, []);
});
test('Haken und tl bleiben', () => {
  const k = eingelesen({ tl: true, haken: { pool: { 'p-pool': true } } });
  const neu = alles(z(k), t(web({ termine: { ...D, pool: '2027-02-18' } })));
  assert.equal(neu.kurse[0].d.pool, '2027-02-18');
  assert.equal(neu.kurse[0].tl, true);
  assert.deepEqual(neu.kurse[0].haken, k.haken);
});
test('Schlüssel nimmt das Jahr aus web', () => {
  const k = eingelesen();
  k.d = { theorie: '2028-01-09', pool: '2028-01-12', fw12: '2028-01-15', fw34: '2028-01-16' };
  assert.deepEqual(vergleiche(z(k), t(web()), HEUTE), []);
});
test('Stand je Quelle: gelesen, fehler und Anzahl', () => {
  const stand = merkeStand(z(), t(web()));
  assert.deepEqual(stand.quellen.owd, { gelesen: '2027-01-01T05:00:00.000Z', fehler: null, anzahl: 1 });
});
test('nur brauchbare Termin-Dateien', () => {
  assert.equal(pruefeTermine(t(web({ badges: ['Ferienkurs'] }))), true);
  for (const x of [null, {}, { quellen: { owd: {} } }, t({ nr: 1, artikel: '1' }), t(web({ nr: '1' })),
    t(web({ termine: { pool: '17.02.' } })), t(web({ termine: {} })), t(web({ badges: 'x' }))])
    assert.equal(pruefeTermine(x), false, JSON.stringify(x));
});

test('Badges eines Kurses: Seite fest, eigene dazu, CMAS am Ende', () => {
  const k = eingelesen({ webBadges: ['Ferienkurs'], badges: ['Ferienkurs'], cmas: true });
  assert.deepEqual(badgesVon(k), [{ name: 'Ferienkurs', fest: true }, { name: 'CMAS 1*', fest: false }]);
});
test('Bestandskurs ohne Feld: Ferienkurs nur manuell aus dem Mittwoch', () => {
  const mi = { ...D, theorie: '2027-02-17' };
  assert.deepEqual(badgesVon(manuell(mi)).map(b => b.name), ['Ferienkurs']);
  assert.deepEqual(badgesVon(manuell(mi, { badges: [] })), []);
  assert.deepEqual(badgesVon(manuell(D)), []);
  assert.deepEqual(badgesVon(eingelesen({ d: mi })), []);
  assert.deepEqual(badgesVon(manuell(mi, { typ: 'nx' })), []);
});
test('Bearbeiten speichert Badges und CMAS ohne die Liste eigen zu machen', () => {
  const k = manuell(), titelStart = { nr: '3', zusatz: '', badges: [], cmas: false };
  const listeStart = JSON.stringify([owd.bloecke, owd.bloecke]);
  const r = speichereBearbeitung({ kurse: [k], kurs: k, typ: owd, entwurf: owd.bloecke, grund: owd.bloecke, listeStart,
    titelStart, titel: { ...titelStart, badges: ['Ferienkurs'], cmas: true } });
  assert.deepEqual([r.ok, r.kurs.badges, r.kurs.cmas, r.kurs.eigen], [true, ['Ferienkurs'], true, null]);
});
test('Sicherung nimmt die neuen Felder mit und prüft sie', () => {
  const k = eingelesen({ webNr: 2, webBadges: ['Ferienkurs'], badges: [] });
  const lade = x => importiere(exportiere(z(x), new Date())).ok;
  assert.equal(lade(k), true);
  assert.equal(lade(eingelesen()), true);
  for (const falsch of [{ webNr: '2' }, { webBadges: 'Ferienkurs' }, { badges: [1] }]) assert.equal(lade({ ...k, ...falsch }), false);
});

test('nicht geprüft: Quelle fehlt, hat einen Fehler oder keine Kurse', () => {
  const termine = t(web());
  termine.quellen.nx = { gelesen: null, fehler: 'x', kurse: [web()] };
  termine.quellen.ice = { gelesen: null, fehler: null, kurse: [] };
  assert.deepEqual(nichtGeprueft(['owd', 'nx', 'ice', 'neu'], termine), ['nx', 'ice', 'neu']);
});

test('manueller Kurs mit verschobenem Termin wird verknüpft, mein Datum bleibt', () => {
  const k = manuell();
  k.d.pool = '2027-02-19';
  const l = vergleiche(z(k), t(web()), HEUTE);
  assert.deepEqual(arten(l), ['verknuepfen']);
  const [neu] = wendeAn(z(k), l, vorgewaehlt(l)).kurse;
  assert.deepEqual([neu.d.pool, neu.web.pool, neu.vonHand.pool, !!neu.vonHand.theorie], ['2027-02-19', D.pool, true, false]);
});
test('manueller Kurs nur mit Theoriedatum wird verknüpft', () => {
  const k = manuell({ theorie: D.theorie });
  const l = vergleiche(z(k), t(web()), HEUTE);
  assert.deepEqual(arten(l), ['verknuepfen']);
  assert.deepEqual(wendeAn(z(k), l, vorgewaehlt(l)).kurse[0].d, D);
});
test('Verknüpfen behält den Ferienkurs aus dem Mittwoch', () => {
  const mi = { ...D, theorie: '2027-02-17' };
  const neu = alles(z(manuell(mi)), t(web({ termine: mi })));
  assert.deepEqual(badgesVon(neu.kurse[0]).map(b => b.name), ['Ferienkurs']);
});
test('Jahreswechsel auf der Seite: derselbe Kurs, gelöscht bleibt gelöscht', () => {
  const alt = { theorie: '2027-01-03', pool: '2027-01-06' }, frueher = { theorie: '2026-12-30', pool: '2027-01-06' };
  const termine = t(web({ termine: frueher }));
  const stand = z(eingelesen({ d: { ...alt }, web: { ...alt } }));
  assert.deepEqual(arten(vergleiche(stand, termine, '2026-12-01')), ['termin']);
  assert.deepEqual(vergleiche({ ...z(), geloescht: ['owd|2027|350'] }, termine, '2026-12-01'), []);
});
test('gleicher Artikel ein Jahr später ist ein neuer Kurs', () => {
  const naechstes = { theorie: '2028-02-13', pool: '2028-02-16' };
  assert.deepEqual(arten(vergleiche(z(eingelesen()), t(web({ termine: naechstes })), '2027-03-01')), ['neu']);
});
test('unklar nicht für Vergangenes oder Typ Aus', () => {
  const zwei = z(manuell(), manuell(D, { nr: 4 }));
  assert.deepEqual(vergleiche(zwei, t(web()), '2027-03-01'), []);
  assert.deepEqual(vergleiche(setzeStatus(zwei, 'owd', 'aus'), t(web()), HEUTE), []);
});
test('Blöcke ohne Datum werden nicht gemeldet', () => {
  const stand = z(eingelesen());
  stand.typen[0].bloecke[1].datum = false;
  assert.deepEqual(vergleiche(stand, t(web({ termine: { ...D, pool: '2027-02-18' } })), HEUTE), []);
});
test('unmögliches Datum ist nicht brauchbar', () =>
  assert.equal(pruefeTermine(t(web({ termine: { pool: '2027-99-99' } }))), false));

const ohne = (artikel, termine = D) => ({ artikel, termine: { ...termine } });
const D2 = { theorie: '2027-03-14', pool: '2027-03-17', fw12: '2027-03-20', fw34: '2027-03-21' };

test('ohne Seitennummer: Datei ist brauchbar', () => assert.equal(pruefeTermine(t(ohne('1'))), true));
test('ohne Seitennummer: neue Kurse bekommen die nächsten freien Nummern und bleiben stabil', () => {
  const stand = z(eingelesen({ nr: 4, artikel: '900', web: { pool: '2026-01-01' } }));
  const neu = alles(stand, t(ohne('1'), ohne('2', D2)));
  assert.deepEqual(neu.kurse.slice(1).map(k => [k.artikel, k.nr, k.webNr]), [['1', 5, undefined], ['2', 6, undefined]]);
  assert.equal(importiere(exportiere(neu, new Date())).ok, true);
  assert.deepEqual(vergleiche(neu, t(ohne('1'), ohne('2', D2)), HEUTE).filter(a => a.art === 'nummer'), []);
});
test('ohne Seitennummer: verknüpfter manueller Kurs bekommt eine freie Web-Nummer', () => {
  const stand = z(eingelesen({ nr: 3, artikel: '900', web: { pool: '2026-01-01' } }), manuell());
  const k = alles(stand, t(ohne('1'))).kurse[1];
  assert.deepEqual([k.herkunft, k.artikel, k.nr, 'webNr' in k], ['web', '1', 4, false]);
});
test('erneutes Einlesen erhält dabei und Rolle', () => {
  const stand = z(eingelesen({ tl: true, rolle: 'assistenz' }));
  const neu = alles(stand, t(web({ nr: 2, termine: { ...D, pool: '2027-02-18' } })));
  assert.equal(neu.kurse[0].nr, 2);
  assert.equal(neu.kurse[0].tl, true);
  assert.equal(neu.kurse[0].rolle, 'assistenz');
});
