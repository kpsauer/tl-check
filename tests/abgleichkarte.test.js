import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abgleichKarte } from '../app/js/ui/abgleichkarte.js';
import { pruefeAbgleich } from '../app/js/abgleich.js';

// Rückfragen werden sofort mit "ok" beantwortet
const dialog = () => ({
  querySelector: () => ({}),
  showModal() { this.returnValue = 'ok'; queueMicrotask(() => this.onclose()); },
  remove() {},
});
globalThis.document = { createElement: dialog, body: { append() {} } };

const liste = (a, b) => [{ id: 'owd', kurz: 'OWD', name: 'Open Water Diver', gruppe: 'Kurse', info: { an: false, text: '' },
  bloecke: [{ id: 'vor', titel: 'Vor dem Kurs', datum: false, punkte: [{ id: 'p1', text: a }, { id: 'p2', text: b }] }] }];
const P1 = 'owd/vor/p1', P2 = 'owd/vor/p2';

// beide: auch der zweite Punkt ist auf beiden Seiten geändert
function karte({ beide = false } = {}) {
  const repo = liste('repo 1', beide ? 'repo 2' : 'zwei');
  const zustand = { basis: liste('alt 1', beide ? 'alt 2' : 'zwei'), typen: liste('meine 1', beide ? 'meine 2' : 'zwei'), kurse: [] };
  const host = { innerHTML: '', hidden: false };
  const ctx = { repo, zustand, aendere: async fn => fn(zustand), kopiere: async () => {}, neuLaden() {} };
  abgleichKarte(host, ctx)();
  return {
    host,
    zustand,
    waehle: (name, value) => host.onchange({ target: { name, value } }),
    gesperrt: () => /data-a="uebernehmen" disabled/.test(host.innerHTML),
    async uebernimm() {
      host.onclick({ target: { closest: () => ({}) } });
      await new Promise(fertig => setTimeout(fertig, 0));
    },
    // so prüfen Kursliste und Vorlagen nach dem Neuladen, ob es etwas zu zeigen gibt
    standDanach: () => pruefeAbgleich(structuredClone(zustand), repo).stand,
    texte: () => zustand.typen[0].bloecke[0].punkte.map(p => p.text),
  };
}

test('nur "Meine Fassung": die Karte bleibt, Übernehmen erledigt den Konflikt', async () => {
  const k = karte();
  k.waehle(P1, 'meine');
  assert.equal(k.host.hidden, false, 'Karte ist vor "Übernehmen" verschwunden');
  assert.equal(k.gesperrt(), false);
  await k.uebernimm();
  assert.deepEqual(k.texte(), ['meine 1', 'zwei']);
  assert.equal(k.standDanach(), 'gleich');
});

test('zwei Konflikte, beide "Meine Fassung": erst nach der zweiten Wahl frei', async () => {
  const k = karte({ beide: true });
  k.waehle(P1, 'meine');
  assert.equal(k.host.hidden, false);
  assert.equal(k.gesperrt(), true);
  k.waehle(P2, 'meine');
  assert.equal(k.host.hidden, false);
  assert.equal(k.gesperrt(), false);
  await k.uebernimm();
  assert.deepEqual(k.texte(), ['meine 1', 'meine 2']);
  assert.equal(k.standDanach(), 'gleich');
});

test('gemischt: je Punkt die gewählte Fassung', async () => {
  const k = karte({ beide: true });
  k.waehle(P1, 'meine');
  k.waehle(P2, 'repo');
  await k.uebernimm();
  assert.deepEqual(k.texte(), ['meine 1', 'repo 2']);
  assert.equal(k.standDanach(), 'gleich');
});

test('nur "Aus dem Repo"', async () => {
  const k = karte();
  k.waehle(P1, 'repo');
  assert.equal(k.host.hidden, false);
  await k.uebernimm();
  assert.deepEqual(k.texte(), ['repo 1', 'zwei']);
  assert.equal(k.standDanach(), 'gleich');
});
