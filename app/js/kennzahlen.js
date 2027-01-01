// Kennzahlen. Zustand und heute ergeben Einträge, alles andere rechnet nur darauf. Kein DOM.
import { bloeckeVon, fortschritt, kursJahr, nurSichtbareTermine, kursName } from './kurs.js';
import { rolleVon, statusVon } from './zustand.js';
import { lies, plus, tageZwischen } from './datum.js';

const monatVon = s => Number(s.slice(5, 7)) - 1;

export function eintraege(zustand, heute) {
  return zustand.kurse.filter(k => k.tl).map(kurs => {
    const typ = zustand.typen.find(t => t.id === kurs.typ);
    const sicht = nurSichtbareTermine(kurs, typ);
    const tage = [...new Set(Object.values(sicht.d).filter(Boolean))].sort();
    const von = tage[0] ?? '', bis = tage.at(-1) ?? '';
    const [ok, alle] = fortschritt(kurs, typ);
    const status = bis && bis < heute ? 'vorbei' : von && von <= heute ? 'laeuft' : 'kommt';
    return { typ: kurs.typ, kurz: typ.kurz, titel: kursName(kurs, typ), jahr: kursJahr(sicht, heute),
      von, bis, tage, rolle: rolleVon(zustand, kurs), ok, alle, status };
  }).sort((a, b) => a.von.localeCompare(b.von));
}

export const imJahr = (liste, jahr) => liste.filter(e => e.jahr === jahr);
export const zaehle = (liste, { rolle, status } = {}) =>
  liste.filter(e => (!rolle || e.rolle === rolle) && (!status || e.status === status)).length;

// über alle Jahre. Ohne Termin gibt es keine Tage bis Start.
export function naechsterKurs(liste, heute) {
  const eintrag = liste.find(e => e.status === 'kommt' && e.von);
  return eintrag ? { eintrag, tage: tageZwischen(heute, eintrag.von) } : null;
}

export function profil(liste, jahr, heute) {
  const jetztJahr = Number(heute.slice(0, 4));
  const art = jahr < jetztJahr ? 'vergangen' : jahr > jetztJahr ? 'kuenftig' : 'laufend';
  const monat = art === 'vergangen' ? 11 : art === 'kuenftig' ? 0 : monatVon(heute);
  // ohne Termin oder Ende im Folgejahr zählt im Dezember
  const m = e => e.bis.startsWith(String(jahr)) ? monatVon(e.bis) : 11;
  const vorbei = liste.filter(e => e.status === 'vorbei'), offen = liste.filter(e => e.status !== 'vorbei');
  const bis = (l, i) => l.filter(e => m(e) <= i).length;
  const kurve = Array.from({ length: 12 }, (_, i) => art !== 'laufend' ? bis(liste, i)
    : i < monat ? bis(vorbei, i) : i === monat ? vorbei.length : vorbei.length + bis(offen, i));
  return { art, kurve, monat, jetzt: vorbei.length, gesamt: liste.length };
}

const vorbeiUndAlle = (liste, rolle) => ({ vorbei: zaehle(liste, { rolle, status: 'vorbei' }), alle: zaehle(liste, { rolle }) });
export const erledigt = liste => ({
  tl: vorbeiUndAlle(liste, 'tl'), assistenz: vorbeiUndAlle(liste, 'assistenz'),
  punkte: liste.reduce((s, e) => ({ ok: s.ok + e.ok, alle: s.alle + e.alle }), { ok: 0, alle: 0 }),
});

export const liegengeblieben = liste => liste.filter(e => e.status === 'vorbei').reduce((s, e) => s + e.alle - e.ok, 0);
export const vielfalt = liste => new Set(liste.map(e => e.typ)).size;

// Belegt ist ein Wochenende, wenn ein Abschnittstag auf Samstag oder Sonntag fällt
// alle: auch Kurse eines anderen Jahres können ein Wochenende belegen
export function freieWochenenden(liste, heute, alle = liste) {
  const bis = liste.map(e => e.bis).sort().at(-1) ?? '';
  if (!bis || bis < heute) return { anzahl: 0, bis: '' };
  const belegt = new Set(alle.flatMap(e => e.tage));
  let anzahl = 0;
  for (let sa = plus(heute, (6 - lies(heute).getDay() + 7) % 7); sa <= bis; sa = plus(sa, 7))
    if (!belegt.has(sa) && !belegt.has(plus(sa, 1))) anzahl++;
  return { anzahl, bis };
}

export function staerksterMonat(liste) {
  const je = Array(12).fill(0);
  for (const e of liste) if (e.von) je[monatVon(e.von)]++;
  const anzahl = Math.max(...je);
  return { monat: anzahl ? je.indexOf(anzahl) : null, anzahl };
}

export function jeTyp(alle, zustand) {
  const stand = zustand.typen.map(t => {
    const vorbei = rolle => alle.filter(e => e.typ === t.id && e.rolle === rolle && e.status === 'vorbei').length;
    return { typ: t.id, kurz: t.kurz, tl: vorbei('tl'), assistenz: vorbei('assistenz') };
  });
  const gemacht = t => t.tl + t.assistenz > 0;
  return { sofort: stand.filter(gemacht), weitere: stand.filter(t => !gemacht(t) && statusVon(zustand, t.typ) !== 'aus') };
}

const monatJahr = s => `${s.slice(5, 7)}/${s.slice(2, 4)}`;
// ohne Termin ans Ende
const nachDatum = (a, b) => (a.von || '9').localeCompare(b.von || '9');
const jeTypErster = liste => [...liste].sort(nachDatum).filter((e, i, l) => l.findIndex(x => x.typ === e.typ) === i);

export function stempel(alle) {
  const voll = jeTypErster(alle.filter(e => e.status === 'vorbei'));
  const haben = new Set(voll.map(e => e.typ));
  const offen = alle.filter(e => e.status !== 'vorbei' && !haben.has(e.typ));
  const laeuft = new Set(offen.filter(e => e.status === 'laeuft').map(e => e.typ));
  return {
    voll: voll.map(e => ({ typ: e.typ, kurz: e.kurz, text: `seit ${monatJahr(e.von)}` })),
    geplant: jeTypErster(offen).map(e => ({ typ: e.typ, kurz: e.kurz,
      text: laeuft.has(e.typ) ? 'läuft' : e.von ? `ab ${monatJahr(e.von)}` : 'geplant' })),
  };
}
