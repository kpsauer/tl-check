// Grafiken sind Text: prüfbar ohne Browser
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profil, erledigt } from '../app/js/kennzahlen.js';
import { bogen, profilSvg, ringeHtml, kalenderHtml, zeitbandSvg } from '../app/js/ui/grafik.js';
import { kennzeile } from '../app/js/ui/kennzeile.js';

const HEUTE = '2027-06-15';
const p = (monat, art = 'laufend', n = 0) => ({ art, monat, jetzt: n, gesamt: n, kurve: Array(12).fill(n) });

test('leere Liste ohne NaN', () => {
  for (const html of [bogen([[0, 'x', 'vorbei: 0']], { mitte: 0, unter: 'von 0' }), profilSvg(profil([], 2027, HEUTE)),
    ringeHtml(erledigt([])), kalenderHtml([], 2027, HEUTE), zeitbandSvg([], 2027, HEUTE)])
    assert.doesNotMatch(html, /NaN|undefined/);
});

test('Bogen ohne fuelle gefüllt', () => {
  const svg = bogen([[0.5, 'x', 'vorbei: 1']], {});
  assert.match(svg, /data-d="[\d.]+ 100"/);
  assert.doesNotMatch(svg, /stroke-dasharray="0 100"/);
});

test('Kalender bis Silvester', () => {
  const html = kalenderHtml([], 2027, HEUTE);
  assert.match(html, /data-tag="2027-01-01"/);
  assert.match(html, /data-tag="2027-12-31"/);
});

test('Profil Beschriftung', () => {
  assert.match(profilSvg(p(0)), /y="134"[^>]*>jetzt 0</);
  assert.doesNotMatch(profilSvg(p(9)), /Grund/);
  assert.match(profilSvg(p(11, 'vergangen', 3)), />gesamt 3</);
  const kuenftig = profilSvg(p(0, 'kuenftig', 3));
  assert.match(kuenftig, />Grund: 3</);
  assert.doesNotMatch(kuenftig, /jetzt|gesamt/);
});

test('Kürzel maskiert', () => {
  const svg = zeitbandSvg([{ typ: 'x', kurz: '<x>', rolle: 'tl', status: 'kommt', von: '2027-07-04', bis: '2027-07-04', tage: ['2027-07-04'] }], 2027, HEUTE);
  assert.ok(svg.includes('&lt;x&gt;') && !svg.includes('<x>'));
});

test('Zeile über der Kursliste', () => {
  const e = (status, rolle = 'tl') => ({ status, rolle });
  const leer = kennzeile([], false);
  assert.match(leer, />0\/0</);
  assert.match(leer, /href="#\/kennzahlen"/);
  assert.doesNotMatch(leer, /NaN|<details[^>]* open/);
  const voll = kennzeile([e('vorbei'), e('vorbei', 'assistenz'), e('kommt')], true);
  assert.match(voll, />2\/3</);
  assert.equal(voll.match(/<i style="flex:/g).length, 2);
  assert.match(voll, /<details class="karte kzeile" open>/);
});

test('Dezember mit ausstehendem Kurs: senkrecht bis zum Grund', () => {
  const offen = { art: 'laufend', monat: 11, jetzt: 5, gesamt: 6, kurve: [0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 5, 5] };
  const svg = profilSvg(offen);
  assert.match(svg, /<line class="kz-rest" x1="296" x2="296" y1="102" y2="124"[^>]*stroke-dasharray/);
  assert.match(svg, /<text x="288" y="128" text-anchor="end"[^>]*>Grund: 6</);
  // die zwei Beschriftungen stehen nebeneinander, nicht übereinander
  assert.match(svg, /<text x="226" y="120"[^>]*>jetzt 5</);
  // ein Kurs von vielen: die Linie bleibt trotzdem sichtbar, große Abstände bleiben maßstäblich
  assert.match(profilSvg({ ...offen, jetzt: 20, gesamt: 21, kurve: Array(12).fill(20) }), /class="kz-rest"[^>]*y2="135\.4/);
  assert.match(profilSvg({ ...offen, jetzt: 1, gesamt: 4, kurve: Array(12).fill(1) }), /class="kz-rest"[^>]*y1="46" y2="118"/);
  // ab Oktober bleibt der Grund, solange etwas aussteht, ohne senkrechte Linie
  const oktober = profilSvg({ ...offen, monat: 9 });
  assert.match(oktober, />Grund: 6</);
  assert.doesNotMatch(oktober, /kz-rest/);
  const alles = profilSvg({ ...offen, gesamt: 5 });
  assert.doesNotMatch(alles, /Grund|kz-rest/);
});
