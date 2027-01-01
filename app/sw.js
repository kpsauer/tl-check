// BUILD muss gleich APP_VERSION sein: nur eine geänderte sw.js löst ein Update aus.
const BUILD = '1.6.2';
importScripts('js/version.js');
// Präfix, weil sich alle Apps auf github.io einen Origin teilen können
const PRAEFIX = 'tlcheck-shell-v';
const CACHE = PRAEFIX + self.APP_VERSION;
if (BUILD !== self.APP_VERSION) console.warn('[sw] BUILD != APP_VERSION');

const SHELL = [
  '.',
  'index.html',
  'css/app.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'data/kurstypen.json',
  'data/quellen.json',
  'data/termine.json',
  'js/abgleich.js',
  'js/abweichung.js',
  'js/beispiel.js',
  'js/datum.js',
  'js/einlesen.js',
  'js/icons.js',
  'js/kennzahlen.js',
  'js/kopien.js',
  'js/kurs.js',
  'js/main.js',
  'js/rettung.js',
  'js/router.js',
  'js/screens/einlesen.js',
  'js/screens/einstellungen.js',
  'js/screens/grundlisten.js',
  'js/screens/kennzahlen.js',
  'js/screens/kurs.js',
  'js/screens/kurse.js',
  'js/screens/kurstypen.js',
  'js/screens/manuell.js',
  'js/sicherung.js',
  'js/speicher.js',
  'js/termine.js',
  'js/testleiste.js',
  'js/thema.js',
  'js/umgebung.js',
  'js/ui/austragen.js',
  'js/ui/abgleichkarte.js',
  'js/ui/blatt.js',
  'js/ui/datumsrad.js',
  'js/ui/daumen.js',
  'js/ui/editor.js',
  'js/ui/grafik.js',
  'js/ui/html.js',
  'js/ui/kennzeile.js',
  'js/ui/leer.js',
  'js/ui/popup.js',
  'js/ui/typwahl.js',
  'js/version.js',
  'js/zustand.js',
];

self.addEventListener('install', e => {
  const frisch = SHELL.map(pfad => new Request(pfad, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(frisch)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PRAEFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Netz zuerst. Bei Funkloch, Serverfehler oder ohne Netz hilft der Cache. Nur gute Antworten werden abgelegt.
// Nach einem Hänger gilt das Netz kurz als langsam, sonst wartet jedes Modul nacheinander
const WARTEZEIT = 3000, PAUSE = 30000;
let langsamBis = 0;
// auch eine Adresse mit ?... findet die abgelegte Datei
const ausCache = req => caches.match(req).then(genau => genau || caches.match(req, { ignoreSearch: true }));
function netzZuerst(req) {
  if (Date.now() < langsamBis) return ausCache(req).then(treffer => treffer || holeUndLege(req));
  return mitWartezeit(req);
}

function holeUndLege(req) {
  return fetch(req, { cache: 'no-cache' }).then(antwort => {
    if (antwort.ok) {
      const kopie = antwort.clone();
      caches.open(CACHE).then(c => c.put(req, kopie));
    }
    return antwort;
  });
}

function mitWartezeit(req) {
  let offen = true;
  const netz = holeUndLege(req).finally(() => { offen = false; });
  const ablage = () => ausCache(req);
  const spaet = new Promise(ok => setTimeout(ok, WARTEZEIT)).then(() => {
    if (offen) langsamBis = Date.now() + PAUSE;
    return ablage();
  }).then(treffer => treffer || netz);
  return Promise.race([
    netz.then(antwort => antwort.ok ? antwort : ablage().then(treffer => treffer || antwort)),
    spaet,
  ]).catch(ablage);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  // no-store: die App will wissen, ob das Netz da ist
  if (req.method !== 'GET' || req.cache === 'no-store') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(netzZuerst(req));
});
