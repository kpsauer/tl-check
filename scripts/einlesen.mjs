// Liest alle Quellen und schreibt app/data/termine.json. Aufruf: node scripts/einlesen.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseKurse, parseVerweise } from './parser.mjs';

// Die Termine kommen aus der verwiesenen Quelle, gesucht wird nach der Kursnummer
function ausVerweis(html, { siehe, verweis }, quelle) {
  if (!quelle || quelle.fehler) throw new Error(`Quelle ${siehe} konnte nicht gelesen werden`);
  const { nummern, fehler } = parseVerweise(html, verweis);
  const kurse = nummern.map(nr => {
    const k = quelle.kurse.find(x => x.nr === nr);
    if (!k) fehler.push(`Kurs ${nr}: bei ${siehe} nicht gefunden`);
    return k;
  });
  return { kurse, fehler };
}

// Eine Quelle zählt nur ganz. Bei jedem Fehler bleibt ihr alter Stand stehen.
export async function lauf(quellen, alt, holen, jetzt) {
  const neu = { quellen: {} };
  for (const { typ, url, zuordnung, badges, ...optionen } of quellen) {
    const bisher = alt.quellen[typ] ?? { gelesen: null, fehler: null, kurse: [] };
    try {
      const html = await holen(url);
      const r = optionen.siehe ? ausVerweis(html, optionen, neu.quellen[optionen.siehe]) : parseKurse(html, zuordnung, badges, optionen);
      if (r.fehler.length) throw new Error(r.fehler.join('; '));
      neu.quellen[typ] = { gelesen: jetzt.toISOString(), fehler: null, kurse: r.kurse };
    } catch (e) {
      neu.quellen[typ] = { ...bisher, fehler: e.message };
    }
  }
  return neu;
}

async function holen(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Terminleser/1.0)' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const datei = name => new URL(`../app/data/${name}`, import.meta.url);
  const json = async (name, sonst) => {
    try { return JSON.parse(await readFile(datei(name), 'utf8')); } catch (e) { if (sonst && e.code === 'ENOENT') return sonst; throw e; }
  };
  const neu = await lauf(await json('quellen.json'), await json('termine.json', { quellen: {} }), holen, new Date());
  await writeFile(datei('termine.json'), JSON.stringify(neu, null, 1) + '\n');
  for (const [typ, q] of Object.entries(neu.quellen)) {
    console.log(`${typ}: ${q.kurse.length} Kurse, Stand ${q.gelesen ?? 'nie'}${q.fehler ? `, FEHLER ${q.fehler}` : ''}`);
    if (q.fehler) process.exitCode = 1;
  }
}
