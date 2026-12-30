import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gleicheAb, loese, lokaleAenderungen, verwerf, pruefeAbgleich } from '../app/js/abgleich.js';

const p = (id, text = 'a') => ({ id, text });
const block = (punkte = [p('p')], extra = {}) => ({ id: 'vor', titel: 'Vor', datum: false, punkte, ...extra });
const typ = (bloecke = [block()], extra = {}) => ({ id: 'owd', kurz: 'OWD', name: 'Open Water', gruppe: 'Kurse', info: { an: false, text: '' }, bloecke, ...extra });
const mit = (...punkte) => [typ([block(punkte)])];
const punkte = typen => typen[0].bloecke[0].punkte.map(x => x.id + ':' + x.text);
const B = mit(p('p'));

test('neu im Repo kommt dazu', () => {
  const r = gleicheAb(B, B, mit(p('p'), p('q')));
  assert.deepEqual(punkte(r.typen), ['p:a', 'q:a']);
  assert.deepEqual(r.konflikte, []);
});
test('Repo geändert, bei mir unverändert', () => assert.deepEqual(punkte(gleicheAb(B, B, mit(p('p', 'b'))).typen), ['p:b']));
test('Repo gelöscht, bei mir unverändert', () => assert.deepEqual(punkte(gleicheAb(B, B, mit()).typen), []));
test('bei mir geändert, Repo unverändert', () => assert.deepEqual(punkte(gleicheAb(B, mit(p('p', 'c')), B).typen), ['p:c']));
test('bei mir gelöscht, Repo unverändert: bleibt gelöscht', () => {
  const r = gleicheAb(B, mit(), B);
  assert.deepEqual([punkte(r.typen), r.konflikte.length], [[], 0]);
});
test('beide verschieden: Konflikt, beide Seiten wählbar', () => {
  const r = gleicheAb(B, mit(p('p', 'c')), mit(p('p', 'b')));
  assert.equal(r.konflikte.length, 1);
  assert.equal(r.konflikte[0].meine, 'c');
  assert.equal(r.konflikte[0].repo, 'b');
  for (const [seite, text] of [['repo', 'b'], ['meine', 'c']]) {
    const g = loese(r, r.konflikte[0].key, seite);
    assert.deepEqual([punkte(g.typen), g.konflikte.length], [['p:' + text], 0]);
  }
});
test('beide gleich: kein Konflikt, keine lokale Änderung', () => {
  const R = mit(p('p', 'b')), r = gleicheAb(B, mit(p('p', 'b')), R);
  assert.deepEqual(r.konflikte, []);
  assert.deepEqual(lokaleAenderungen(R, r.typen), []);
});
test('bei mir geändert, im Repo gelöscht: Konflikt', () => {
  const r = gleicheAb(B, mit(p('p', 'c')), mit());
  assert.equal(r.konflikte.length, 1);
  assert.equal(r.konflikte[0].repo, null);
  assert.deepEqual(punkte(loese(r, r.konflikte[0].key, 'repo').typen), []);
  assert.deepEqual(punkte(loese(r, r.konflikte[0].key, 'meine').typen), ['p:c']);
});
test('bei mir gelöscht, im Repo geändert: Konflikt', () => {
  const r = gleicheAb(B, mit(), mit(p('p', 'b')));
  assert.equal(r.konflikte[0].meine, null);
  assert.deepEqual(punkte(loese(r, r.konflikte[0].key, 'repo').typen), ['p:b']);
  assert.deepEqual(punkte(loese(r, r.konflikte[0].key, 'meine').typen), []);
});
test('Repo löscht Block, in dem ich nur einen Punkt ergänzt habe: Konflikt statt stillem Verlust', () => {
  const r = gleicheAb(B, mit(p('p'), p('neu')), [typ([])]);
  assert.equal(r.konflikte.length, 1);
  assert.equal(r.typen[0].bloecke.length, 1);
  assert.equal(loese(r, r.konflikte[0].key, 'repo').typen[0].bloecke.length, 0);
});
test('ich lösche einen Block, in dem das Repo etwas ergänzt: Konflikt', () => {
  const r = gleicheAb(B, [typ([])], mit(p('p'), p('q')));
  assert.equal(r.konflikte.length, 1);
  assert.equal(loese(r, r.konflikte[0].key, 'repo').typen[0].bloecke[0].punkte.length, 2);
});
test('Repo löscht einen Kurstyp, den ich geändert habe: Konflikt', () => {
  assert.equal(gleicheAb(B, mit(p('p', 'c')), []).konflikte.length, 1);
});
test('Kurstyp mit Kursen wird nie entfernt', () => {
  const r = gleicheAb(B, B, [], { benutzt: ['owd'] });
  assert.deepEqual([r.typen.length, r.konflikte.length], [1, 0]);
  const g = gleicheAb(B, mit(p('p', 'c')), [], { benutzt: ['owd'] });
  assert.deepEqual([g.typen.length, g.konflikte.length], [1, 0]);
});
test('Kurstyp ohne Kurse, bei mir unverändert, verschwindet mit dem Repo', () => assert.deepEqual(gleicheAb(B, B, []).typen, []));
test('vorläufig folgt dem Repo in beide Richtungen', () => {
  const V = [typ([block()], { vorlaeufig: true })], meine = [typ([block([p('p', 'c')])])];
  assert.equal(gleicheAb(B, meine, V).typen[0].vorlaeufig, true);
  const abgenommen = gleicheAb(V, [typ([block([p('p', 'c')])], { vorlaeufig: true })], B);
  assert.equal('vorlaeufig' in abgenommen.typen[0], false);
  assert.deepEqual(abgenommen.konflikte, []);
});
test('vorläufig allein macht eine Löschung nicht zum Konflikt', () => {
  const V = [typ([block()], { vorlaeufig: true })];
  assert.equal(gleicheAb(V, B, []).konflikte.length, 0);
});
test('nur datum im Repo geändert wird übernommen', () => {
  const r = gleicheAb(B, B, [typ([block([p('p')], { datum: true })])]);
  assert.equal(r.typen[0].bloecke[0].datum, true);
});
test('mein Titel und das Datum aus dem Repo stehen nebeneinander', () => {
  const r = gleicheAb(B, [typ([block([p('p')], { titel: 'Mein' })])], [typ([block([p('p')], { datum: true })])]);
  assert.deepEqual([r.typen[0].bloecke[0].titel, r.typen[0].bloecke[0].datum, r.konflikte.length], ['Mein', true, 0]);
});
test('Kurs-Infos werden abgeglichen', () => {
  const R = [typ([block()], { info: { an: true, text: 'neu' } })];
  assert.deepEqual(gleicheAb(B, B, R).typen[0].info, { an: true, text: 'neu' });
  assert.equal(gleicheAb(B, [typ([block()], { info: { an: true, text: 'mein' } })], R).konflikte.length, 1);
});
test('gleiche Block-ID in zwei Typen ergibt getrennte Schlüssel', () => {
  const zwei = text => ['owd', 'nx'].map(id => typ([block([p(id + '-1', text)], { titel: text })], { id }));
  const r = gleicheAb(zwei('a'), zwei('c'), zwei('b'));
  assert.equal(new Set(r.konflikte.map(k => k.key)).size, r.konflikte.length);
  assert.equal(r.konflikte.length, 4);
});
test('Reihenfolge: meine umsortierte bleibt, sonst gilt die vom Repo', () => {
  const basis = mit(p('p'), p('q')), repo = mit(p('p'), p('q'), p('r'));
  assert.deepEqual(punkte(gleicheAb(basis, mit(p('q'), p('p')), repo).typen), ['q:a', 'p:a', 'r:a']);
  assert.deepEqual(punkte(gleicheAb(basis, basis, mit(p('q'), p('r'), p('p'))).typen), ['q:a', 'r:a', 'p:a']);
});
test('eigener Punkt und eigener Kurstyp bleiben an ihrem Platz', () => {
  const eigen = typ([block([p('x')])], { id: 't-1' });
  const r = gleicheAb(B, [...mit(p('p'), p('mein')), eigen], mit(p('p'), p('q')));
  assert.deepEqual(punkte(r.typen), ['p:a', 'mein:a', 'q:a']);
  assert.equal(r.typen[1].id, 't-1');
});
test('ohne eigene Änderungen sieht das Ergebnis zeichengleich wie das Repo aus', () => {
  const R = [typ([block([p('q'), p('p', 'b')], { datum: true, option: 'cmas' })], { vorlaeufig: true }), typ([], { id: 'nx' })];
  assert.equal(JSON.stringify(gleicheAb(B, structuredClone(B), R).typen), JSON.stringify(R));
});
test('Eingaben bleiben unverändert, Kurse kennt der Abgleich nicht', () => {
  const m = mit(p('p', 'c')), r = mit(p('p', 'b')), vorher = JSON.stringify([B, m, r]);
  loese(gleicheAb(B, m, r), 'owd/vor/p', 'repo').typen[0].bloecke[0].punkte.push(p('z'));
  assert.equal(JSON.stringify([B, m, r]), vorher);
});

test('pruefeAbgleich: gleich, still und offen', () => {
  const z = (basis, typen, kurse = []) => ({ basis, typen, kurse });
  assert.equal(pruefeAbgleich(z(B, B), structuredClone(B)).stand, 'gleich');
  const R = mit(p('p', 'b'));
  assert.equal(pruefeAbgleich(z(B, mit(p('p', 'b'))), R).stand, 'still');
  assert.equal(pruefeAbgleich(z(B, B), R).stand, 'offen');
  assert.equal(pruefeAbgleich(z(B, B, [{ typ: 'owd' }]), []).ergebnis.typen.length, 1);
});

test('Export enthält datum, kurz, gruppe, an, ids', () => {
  const meine = [typ([block([p('q'), p('p')], { datum: true })], { kurz: 'OW', info: { an: true, text: 't' } }),
    typ([], { id: 't-1', gruppe: 'Intro' })];
  const basis = mit(p('p'), p('q'));
  const l = lokaleAenderungen(basis, meine);
  const finde = (was, art) => l.find(a => a.was === was && a.art === art);
  assert.equal(finde('kurstyp', 'geändert').wert.kurz, 'OW');
  assert.equal(finde('kurstyp', 'neu').wert.gruppe, 'Intro');
  assert.equal(finde('block', 'geändert').wert.datum, true);
  assert.equal(finde('kurs-infos', 'geändert').wert.an, true);
  assert.deepEqual(finde('punkt', 'reihenfolge').ids, ['q', 'p']);
});
test('neuer Block geht mit seinen Punkten in den Export', () => {
  const l = lokaleAenderungen([typ([])], B);
  assert.deepEqual(l.map(a => [a.was, a.art, a.id]), [['block', 'neu', 'vor'], ['punkt', 'neu', 'p']]);
  assert.equal(l[1].block, 'vor');
});
test('Verwerfen stellt jede Art von Änderung zurück', () => {
  const basis = [typ([block([p('p'), p('q'), p('r')]), block([p('s')], { id: 'ende', titel: 'Ende' })])];
  const meine = [typ([block([p('q', 'x'), p('p'), p('neu')], { titel: 'T' })], { kurz: 'K', info: { an: true, text: 'i' } }), typ([], { id: 't-1' })];
  let stand = meine;
  for (let n = 0; n < 20 && lokaleAenderungen(basis, stand).length; n++)
    stand = verwerf(basis, stand, lokaleAenderungen(basis, stand)[0]);
  assert.equal(JSON.stringify(stand), JSON.stringify(basis));
  assert.equal(meine.length, 2);
});
test('eigener Kurstyp mit Kursen lässt sich nicht verwerfen', () => {
  const meine = [...B, typ([], { id: 't-1' })];
  const a = lokaleAenderungen(B, meine).find(x => x.was === 'kurstyp');
  assert.equal(verwerf(B, meine, a, ['t-1']).length, 2);
  assert.equal(verwerf(B, meine, a, []).length, 1);
});

test('Änderungsdatei: Kennung, Test-Vermerk und Inhalt', async () => {
  const { exportiereAenderungen } = await import('../app/js/abgleich.js');
  const l = lokaleAenderungen(B, mit(p('p', 'c'))), jetzt = new Date('2027-01-02T10:00:00Z');
  const d = JSON.parse(exportiereAenderungen(l, jetzt, { test: true }));
  assert.deepEqual([d.app, d.art, d.test, d.erstellt], ['tl-check', 'aenderungen', true, jetzt.toISOString()]);
  assert.equal(d.aenderungen[0].wert.text, 'c');
  assert.equal('test' in JSON.parse(exportiereAenderungen(l, jetzt)), false);
});

test('Verwerfen: eine inzwischen erledigte Änderung ändert nichts', () => {
  const basis = mit(p('p'), p('q'));
  // gelöscht, dann hat das Repo den Punkt auch gestrichen
  const weg = lokaleAenderungen(basis, B)[0];
  assert.deepEqual(punkte(verwerf(B, B, weg)), ['p:a']);
  // geändert, dann ist der Punkt ganz verschwunden
  const text = lokaleAenderungen(B, mit(p('p', 'c')))[0];
  assert.deepEqual(punkte(verwerf(mit(), mit(), text)), []);
  // neu bei mir, dann kam er ins Repo: nicht mehr löschen
  const neu = lokaleAenderungen(B, basis)[0];
  assert.deepEqual(punkte(verwerf(basis, basis, neu)), ['p:a', 'q:a']);
});

test('Basis nachziehen: nie als Antwort auf ein anderes Fenster', async () => {
  const { zieheBasisNach } = await import('../app/js/abgleich.js');
  const R = mit(p('p', 'b'));
  let geschrieben = 0;
  const ablage = { zustand: { basis: B, typen: mit(p('p', 'b')), kurse: [] }, aendere(fn) { geschrieben++; fn(this.zustand); } };
  zieheBasisNach(ablage, R, true);
  assert.equal(geschrieben, 0);
  zieheBasisNach(ablage, R);
  assert.deepEqual([geschrieben, ablage.zustand.basis], [1, R]);
  zieheBasisNach(ablage, R);
  assert.equal(geschrieben, 1);
});

test('Verwerfen-Rückfrage sagt, wenn gelöscht wird', async () => {
  const { verwerfFolge } = await import('../app/js/abgleich.js');
  assert.match(verwerfFolge({ was: 'kurstyp', art: 'neu', wo: 'Eigen' }), /Eigen.*gelöscht.*allen Punkten/);
  assert.match(verwerfFolge({ was: 'punkt', art: 'neu', wo: 'X' }), /gelöscht/);
  assert.match(verwerfFolge({ was: 'punkt', art: 'geändert', wo: 'X' }), /Stand aus dem Repo/);
});

test('Abnahme im Repo (nur "vorläufig" weg) oder andere Schlüsselreihenfolge braucht keine Zustimmung', async () => {
  const { zieheBasisNach } = await import('../app/js/abgleich.js');
  const V = [typ([block()], { vorlaeufig: true })];
  const gedreht = [Object.fromEntries(Object.entries(typ()).reverse())];
  for (const [basis, typen, repo] of [[V, structuredClone(V), B], [V, gedreht.map(t => ({ ...t, vorlaeufig: true })), B]]) {
    const ablage = { zustand: { basis, typen, kurse: [] }, aendere(fn) { fn(this.zustand); } };
    assert.equal(pruefeAbgleich(ablage.zustand, repo).stand, 'still');
    zieheBasisNach(ablage, repo);
    assert.equal('vorlaeufig' in ablage.zustand.typen[0], false);
    assert.equal(pruefeAbgleich(ablage.zustand, repo).stand, 'gleich');
  }
});
