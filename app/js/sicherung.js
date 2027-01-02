// Export und Import aller Gerätedaten. Ein Import wird nur übernommen, wenn die App damit starten kann.
import { STATUS } from './zustand.js';
import { tageZwischen, fmt } from './datum.js';

const objekt = x => !!x && typeof x === 'object' && !Array.isArray(x);
const liste = (x, pruefe) => Array.isArray(x) && x.every(pruefe);
const text = x => typeof x === 'string';
const bloecke = x => liste(x, b => objekt(b) && text(b.id) && text(b.titel) && liste(b.punkte, p => objekt(p) && text(p.id) && text(p.text)));
const typ = t => objekt(t) && text(t.id) && text(t.kurz) && text(t.name) && ['Kurse', 'Intro', 'Specialties'].includes(t.gruppe) && objekt(t.info) && text(t.info.text) && bloecke(t.bloecke);
const datumsFelder = x => objekt(x) && Object.values(x).every(d => text(d) && (d === '' || /^\d{4}-\d{2}-\d{2}$/.test(d)));
const kurs = (k, typIds) => objekt(k) && text(k.id) && typIds.has(k.typ) && Number.isFinite(k.nr)
  && datumsFelder(k.d) && datumsFelder(k.web) && objekt(k.vonHand) && objekt(k.haken) && Object.values(k.haken).every(objekt)
  && (k.eigen === null || (objekt(k.eigen) && bloecke(k.eigen.bloecke) && bloecke(k.eigen.start)))
  && (k.rolle === undefined || k.rolle === 'tl' || k.rolle === 'assistenz')
  && (k.zusatz === undefined || text(k.zusatz))
  && (k.webNr === undefined || Number.isFinite(k.webNr))
  && [k.badges, k.webBadges].every(b => b === undefined || liste(b, text))
  && liste(k.ignoriert, text) && liste(k.erledigt, text);

function formStimmt(z) {
  if (!objekt(z) || z.schema !== 1 || !liste(z.typen, typ) || !z.typen.length || !liste(z.basis, typ)) return false;
  const ids = new Set(z.typen.map(t => t.id)), e = z.einstellungen;
  return liste(z.kurse, k => kurs(k, ids)) && new Set(z.kurse.map(k => k.id)).size === z.kurse.length && objekt(z.berechtigt)
    && (z.status === undefined || (objekt(z.status) && Object.values(z.status).every(s => STATUS.includes(s)))) && liste(z.geloescht, text) && objekt(z.quellen)
    && objekt(e) && [e.von, e.bis].every(x => text(x) && /^\d\d-\d\d$/.test(x)) && text(e.thema) && text(e.filter)
    && (e.stil === undefined || ['klassisch', 'meerblau'].includes(e.stil))
    && (e.export === undefined || (objekt(e.export) && /^\d{4}-\d{2}-\d{2}$/.test(e.export.am) && Number.isFinite(e.export.abdruck)));
}

// test: die Datei stammt aus der Testumgebung. Die echte App nimmt sie nicht an.
export const exportiere = (zustand, jetzt, { test = false } = {}) =>
  JSON.stringify({ app: 'tl-check', ...(test && { test: true }), schema: 1, erstellt: jetzt.toISOString(), zustand }, null, 1);

export function importiere(inhalt, { test = false } = {}) {
  let d;
  try { d = JSON.parse(inhalt); } catch { return { ok: false, grund: 'json' }; }
  if (d?.app !== 'tl-check') return { ok: false, grund: 'fremd' };
  if (d.test && !test) return { ok: false, grund: 'testdatei' };
  if (d.schema !== 1) return { ok: false, grund: 'schema' };
  return formStimmt(d.zustand) ? { ok: true, zustand: d.zustand } : { ok: false, grund: 'form' };
}

// ---- Erinnerung an den Export ----
const TAGE = 14;
// Prüfsumme über das, was bei einem Verlust fehlen würde
function abdruck(z) {
  let h = 0;
  for (const c of JSON.stringify([z.kurse, z.typen, z.status ?? {}])) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}
export const merkeExport = (zustand, heute) =>
  ({ ...zustand, einstellungen: { ...zustand.einstellungen, export: { am: heute, abdruck: abdruck(zustand) } } });

export function erinnern(zustand, heute) {
  // auch geänderte Grundlisten und Kurstypen sind Arbeit, die verloren gehen kann
  const leer = !zustand.kurse.length && !Object.keys(zustand.status ?? {}).length && JSON.stringify(zustand.typen) === JSON.stringify(zustand.basis);
  if (leer) return false;
  const e = zustand.einstellungen.export;
  return !e || (e.abdruck !== abdruck(zustand) && tageZwischen(e.am, heute) >= TAGE);
}

// Was aus einer Datei kommt, ist in dieser Datei gesichert
export function ausDatei(zustand, erstellt) {
  const d = new Date(erstellt);
  return Number.isNaN(d.getTime()) ? zustand : merkeExport(zustand, fmt(d));
}
