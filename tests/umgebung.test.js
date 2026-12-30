import { test } from 'node:test';
import assert from 'node:assert/strict';
import { umgebung } from '../app/js/umgebung.js';

test('ohne Kennung ist es die echte Umgebung', () => {
  for (const flag of [undefined, false, 'true', 1])
    assert.deepEqual(umgebung(flag), { test: false, db: 'tlcheck', kanal: 'tlc-stand' });
});
test('Testmodus nur bei true', () =>
  assert.deepEqual(umgebung(true), { test: true, db: 'tlcheck-test', kanal: 'tlc-test-stand' }));
