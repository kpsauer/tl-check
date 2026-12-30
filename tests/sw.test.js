import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const app = new URL('../app/', import.meta.url);
const lies = p => readFileSync(new URL(p, app), 'utf8');
const ORIGIN = 'https://kpsauer.github.io';
const version = () => lies('js/version.js').match(/APP_VERSION = '(\d+\.\d+\.\d+)'/)[1];
const shell = () => [...lies('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const dateien = (ordner, endung) => !existsSync(new URL(ordner, app)) ? [] :
  readdirSync(new URL(ordner, app), { recursive: true })
    .map(p => ordner + String(p).replaceAll('\\', '/'))
    .filter(p => p.endsWith(endung));

// Führt sw.js mit Attrappen aus und liefert die Ereignis-Handler
function starteWorker(vorhandeneCaches = [], { cache, netz } = {}) {
  const handler = {}, geloescht = [], abgelegt = [];
  let antwort = { ok: true, clone() { return this; } };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (name, fn) => { handler[name] = fn; },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  const caches = {
    keys: async () => vorhandeneCaches,
    delete: async k => { geloescht.push(k); return true; },
    open: async () => ({ put: async req => { abgelegt.push(req.url); }, addAll: async () => {} }),
    match: async (req, opt) => typeof cache === 'function' ? cache(req, opt) : cache,
  };
  const kontext = vm.createContext({
    self, caches, URL, console, Request: class { constructor(url) { this.url = url; } },
    fetch: netz ?? (async () => antwort), setTimeout: fn => setImmediate(fn),
    importScripts: () => { self.APP_VERSION = version(); },
  });
  vm.runInContext(lies('sw.js'), kontext);
  return { handler, geloescht, abgelegt, setzeAntwort: a => { antwort = a; } };
}
function holeAb(worker, request) {
  let versprochen = null;
  worker.handler.fetch({ request, respondWith: p => { versprochen = p; } });
  return { respondWithGerufen: versprochen !== null, versprochen };
}
const tick = () => new Promise(r => setImmediate(r));

test('BUILD in sw.js und APP_VERSION sind gleich', () => {
  assert.equal(lies('sw.js').match(/const BUILD = '(\d+\.\d+\.\d+)'/)[1], version());
});

test('SHELL enthält jedes Modul aus app/js und jede Datei aus app/data', () => {
  const s = shell();
  assert.deepEqual([...dateien('js/', '.js'), ...dateien('data/', '.json')].filter(p => !s.includes(p)), []);
});

test('SHELL listet nur Dateien, die es gibt, und keine doppelt', () => {
  const s = shell();
  assert.deepEqual(s.filter(p => p !== '.' && !existsSync(new URL(p, app))), []);
  assert.equal(new Set(s).size, s.length);
});

test('Abruf mit cache no-store geht am Service Worker vorbei', () => {
  const r = holeAb(starteWorker(), { method: 'GET', cache: 'no-store', url: ORIGIN + '/data/termine.json' });
  assert.equal(r.respondWithGerufen, false);
});

test('normaler Abruf wird beantwortet und abgelegt', async () => {
  const w = starteWorker();
  await holeAb(w, { method: 'GET', cache: 'default', url: ORIGIN + '/index.html' }).versprochen;
  await tick();
  assert.deepEqual(w.abgelegt, [ORIGIN + '/index.html']);
});

test('Fehlerantworten landen nicht im Cache', async () => {
  const w = starteWorker();
  w.setzeAntwort({ ok: false, clone() { return this; } });
  await holeAb(w, { method: 'GET', cache: 'default', url: ORIGIN + '/index.html' }).versprochen;
  await tick();
  assert.deepEqual(w.abgelegt, []);
});

test('activate löscht nur alte eigene Caches', async () => {
  const w = starteWorker(['tracking-shell-v81', 'tlcheck-shell-v0', 'tlcheck-shell-v' + version()]);
  let fertig;
  w.handler.activate({ waitUntil: p => { fertig = p; } });
  await fertig;
  assert.deepEqual(w.geloescht, ['tlcheck-shell-v0']);
});

const GET = { method: 'GET', cache: 'default', url: ORIGIN + '/index.html' };
test('hängt das Netz, antwortet der Cache', { timeout: 1000 }, async () => {
  const w = starteWorker([], { cache: 'alt', netz: () => new Promise(() => {}) });
  assert.equal(await holeAb(w, GET).versprochen, 'alt');
});
test('bei Serverfehler antwortet der Cache', async () => {
  const w = starteWorker([], { cache: 'alt' });
  w.setzeAntwort({ ok: false, clone() { return this; } });
  assert.equal(await holeAb(w, GET).versprochen, 'alt');
});
test('nach einem Hänger wartet die nächste Anfrage nicht mehr', async () => {
  let abrufe = 0;
  const w = starteWorker([], { cache: 'alt', netz: () => { abrufe++; return new Promise(() => {}); } });
  await holeAb(w, GET).versprochen;
  assert.equal(await holeAb(w, GET).versprochen, 'alt');
  assert.equal(abrufe, 1);
});
test('nach einer schnellen Antwort geht die nächste Anfrage weiter ans Netz', async () => {
  let abrufe = 0;
  const gut = { ok: true, clone() { return this; } };
  const w = starteWorker([], { cache: 'alt', netz: async () => { abrufe++; return gut; } });
  await holeAb(w, GET).versprochen; await tick();
  assert.equal(await holeAb(w, GET).versprochen, gut);
  assert.equal(abrufe, 2);
});
test('ohne Netz findet der Cache auch eine Adresse mit ?', async () => {
  const w = starteWorker([], { cache: (req, opt) => opt?.ignoreSearch ? 'alt' : undefined, netz: async () => { throw new Error('offline'); } });
  assert.equal(await holeAb(w, { ...GET, url: GET.url + '?x=1' }).versprochen, 'alt');
});
test('der genaue Treffer geht vor dem ohne ?', async () => {
  const w = starteWorker([], { cache: (req, opt) => opt?.ignoreSearch ? 'ungefaehr' : 'genau', netz: async () => { throw new Error('offline'); } });
  assert.equal(await holeAb(w, GET).versprochen, 'genau');
});
