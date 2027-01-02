// Zweites Theme Meerblau: data-stil neben data-theme
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effektiverStil, wendeStilAn, wendeThemaAn } from '../app/js/thema.js';
import { exportiere, importiere } from '../app/js/sicherung.js';
import { neuerZustand } from '../app/js/zustand.js';

const typen = JSON.parse(readFileSync(new URL('../app/data/kurstypen.json', import.meta.url), 'utf8'));
const mit = stil => { const z = neuerZustand(typen); if (stil !== undefined) z.einstellungen.stil = stil; return z; };
const rund = z => importiere(exportiere(z, new Date(2027, 0, 2)));

// Browser-Ersatz
const leiste = { content: '' }, ablage = new Map();
globalThis.document = { documentElement: { dataset: {} }, querySelector: () => leiste };
globalThis.localStorage = { setItem: (k, v) => ablage.set(k, v), removeItem: k => ablage.delete(k) };
globalThis.matchMedia = () => ({ matches: false });

test('ohne oder mit fremdem Wert gilt Klassisch', () => {
  for (const w of [undefined, '', 'gruen', 'klassisch']) assert.equal(effektiverStil(w), 'klassisch');
  assert.equal(effektiverStil('meerblau'), 'meerblau');
});
test('alte Sicherung ohne stil lässt sich importieren', () => assert.equal(rund(mit()).ok, true));
test('Sicherung mit meerblau behält den Wert', () => assert.equal(rund(mit('meerblau')).zustand.einstellungen.stil, 'meerblau'));
test('unbekannter stil wird abgelehnt', () => assert.equal(rund(mit('gruen')).grund, 'form'));

test('Stil und Statusleiste, auch beim Wechsel hell und dunkel', () => {
  wendeThemaAn('hell'); wendeStilAn('meerblau');
  assert.equal(document.documentElement.dataset.stil, 'meerblau');
  assert.equal(ablage.get('tlc-stil'), 'meerblau');
  assert.equal(leiste.content, '#edf6f9');
  wendeThemaAn('dunkel');
  assert.equal(leiste.content, '#03111c');
  wendeStilAn('klassisch');
  assert.equal(leiste.content, '#0f2233');
  assert.equal(ablage.has('tlc-stil'), false);
});

test('der erste Anstrich kennt den Stil', () =>
  assert.match(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'), /localStorage\.getItem\('tlc-stil'\)[\s\S]*dataset\.stil/));

test('Einstellungen haben die Pille Darstellung', () => {
  const s = readFileSync(new URL('../app/js/screens/einstellungen.js', import.meta.url), 'utf8');
  assert.match(s, /<h2>Darstellung<\/h2>/);
  assert.match(s, /name="stil"/);
  assert.match(s, /host\.className = 'einst'/);
  assert.match(s, /wendeStilAn\(/);
});

// Review 1.7.0: im zweiten Fenster wechselte nur die Einstellung, nicht die Optik
test('ein anderes Fenster übernimmt auch die Darstellung', () => {
  const s = readFileSync(new URL('../app/js/main.js', import.meta.url), 'utf8');
  assert.match(s, /kanal\.onmessage = async \(\) => \{ await ablage\.neuLesen\(\); wendeDarstellungAn\(\);/);
});

// 1.7.1: das Skript im Kopf läuft vor main.js, hier mit eigenem Browser-Ersatz
function ersterAnstrich(speicher, dunkel) {
  const code = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const doc = { documentElement: { dataset: {} }, querySelector: () => meta }, meta = { content: '#0f2233' };
  new Function('document', 'localStorage', 'matchMedia', code)(doc, { getItem: k => speicher[k] ?? null }, () => ({ matches: dunkel }));
  return { ...doc.documentElement.dataset, leiste: meta.content };
}

test('erster Anstrich: wie das Gerät ist bei dunklem Gerät sofort dunkel', () => {
  assert.equal(ersterAnstrich({}, true).theme, 'dunkel');
  assert.equal(ersterAnstrich({}, false).theme, 'hell');
  assert.equal(ersterAnstrich({ 'tlc-thema': 'hell' }, true).theme, 'hell');
});

test('erster Anstrich: die Statusleiste passt zum Stil', () => {
  const meer = { 'tlc-stil': 'meerblau' };
  assert.equal(ersterAnstrich(meer, false).leiste, '#edf6f9');
  assert.equal(ersterAnstrich(meer, true).leiste, '#03111c');
  assert.equal(ersterAnstrich({ ...meer, 'tlc-thema': 'hell' }, true).leiste, '#edf6f9');
  assert.equal(ersterAnstrich({}, true).leiste, '#0f2233');
});

test('Je Kurstyp: zwischen den beiden Gittern derselbe Abstand wie innen', () => {
  const css = readFileSync(new URL('../app/css/app.css', import.meta.url), 'utf8');
  const innen = css.match(/\.kz-gitter\{[^}]*gap:([^;}]+)/)[1];
  assert.equal(css.match(/\.kz-gitter\+#weitere\{margin-top:([^;}]+)/)?.[1], innen);
});
