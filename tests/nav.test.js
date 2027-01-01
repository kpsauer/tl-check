import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nav, PFAD_EINSTELLUNGEN } from '../app/js/ui/html.js';
import { icon } from '../app/js/icons.js';

// nav() liest nur das Thema vom Dokument
globalThis.document = { documentElement: { dataset: {} } };
// [Ziel, sichtbarer Text] aller Links links oben, ohne die runden Knöpfe
const links = html => [...html.matchAll(/<a class="klein" href="([^"]+)">(.*?)<\/a>/gs)]
  .map(([, ziel, inhalt]) => [ziel, inhalt.replace(/<svg.*?<\/svg>/gs, '')]);

test('ein Ziel ergibt genau einen Zurück-Link', () =>
  assert.deepEqual(links(nav({ zurueck: { href: '#/kurse', text: 'Kurse' } })), [['#/kurse', 'Kurse']]));

test('Unterseiten der Einstellungen: Kurse und Einstellungen sind beide antippbar', () =>
  assert.deepEqual(links(nav({ zurueck: PFAD_EINSTELLUNGEN })), [['#/kurse', 'Kurse'], ['#/einstellungen', 'Einstellungen']]));

test('jede Stufe hat ihren eigenen Zurück-Pfeil, dazwischen steht nichts', () => {
  const html = nav({ zurueck: PFAD_EINSTELLUNGEN });
  const [erster, zweiter] = html.match(/<a class="klein".*?<\/a>/gs);
  for (const link of [erster, zweiter]) assert.ok(link.includes(icon('zurueck', 18)), link);
  assert.equal(html.slice(html.indexOf(erster) + erster.length, html.indexOf(zweiter)), '');
});

test('ein zusätzlicher Knopf steht vor Hell/Dunkel', () => {
  const html = nav({ extra: '<i id="x"></i>' });
  assert.ok(html.indexOf('id="x"') > -1 && html.indexOf('id="x"') < html.indexOf('id="theme"'));
});
