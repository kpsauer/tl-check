import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zeige } from '../app/js/screens/einlesen.js';
import { icon } from '../app/js/icons.js';

// nav() liest nur das Thema vom Dokument
globalThis.document = { documentElement: { dataset: {} } };

async function screen() {
  globalThis.fetch = async () => ({ ok: true, json: async () => [] });
  const host = { innerHTML: '', querySelector: () => ({}), addEventListener: () => {} };
  zeige(host, { zustand: { typen: [], quellen: {} } });
  return host.innerHTML;
}

test('Link zum GitHub-Lauf steht fest unter den Quellen', async () => {
  const html = await screen();
  const link = html.match(/<a [^>]*actions\/workflows\/pages\.yml[^>]*>.*?<\/a>/s)?.[0];
  assert.ok(link, 'Link fehlt');
  assert.ok(link.includes('href="https://github.com/kpsauer/tl-check/actions/workflows/pages.yml"'));
  assert.ok(link.includes('target="_blank"') && link.includes('rel="noopener"'));
  assert.ok(link.includes(icon('extern', 14)), 'SVG-Icon fehlt');
  assert.ok(!link.includes('data-lesen'), 'darf nicht als Lese-Knopf zählen');
  assert.ok(html.indexOf('id="quellen"') < html.indexOf(link));
});
