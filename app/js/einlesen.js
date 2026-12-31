// Abgleich der eingelesenen Termine mit meinen Kursen. Ohne DOM.
// Verglichen wird gegen den zuletzt gelesenen Seitenwert (web, webNr, webBadges), nie gegen meinen Termin.
import { neuerKurs, bloeckeVon, eigeneBadges, naechsteNr } from './kurs.js';
import { lies, fmt, tageZwischen } from './datum.js';
import { statusVon, schluessel } from './zustand.js';

const datum = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && fmt(lies(d)) === d;
// Seiten ohne feste Nummer: die App vergibt sie erst beim Anlegen
export const nrText = w => w.nr === undefined ? '' : ` Nr. ${w.nr}`;

const objekt = x => !!x && typeof x === 'object' && !Array.isArray(x);

// Was aus der Datei kommt, landet im Gerätestand und muss dort die Sicherung überstehen
export const pruefeTermine = x => objekt(x) && objekt(x.quellen) && Object.values(x.quellen).every(q => objekt(q)
  && Array.isArray(q.kurse) && q.kurse.every(k => objekt(k) && (k.nr === undefined || Number.isFinite(k.nr)) && typeof k.artikel === 'string' && k.artikel
    && objekt(k.termine) && Object.values(k.termine).length > 0 && Object.values(k.termine).every(datum)
    && (k.badges === undefined || (Array.isArray(k.badges) && k.badges.every(b => typeof b === 'string')))));

// Für welche angeforderten Typen sagt die Datei nichts aus?
export const nichtGeprueft = (typIds, termine) => typIds.filter(id => {
  const q = termine.quellen[id];
  return !q || !!q.fehler || !q.kurse.length;
});

export function merkeStand(zustand, termine) {
  const quellen = { ...zustand.quellen };
  for (const [typ, q] of Object.entries(termine.quellen))
    quellen[typ] = { gelesen: q.gelesen ?? null, fehler: q.fehler ?? null, anzahl: q.kurse.length };
  return { ...zustand, quellen };
}

const letzter = werte => Object.values(werte).filter(Boolean).sort().at(-1) ?? '';
const erster = werte => Object.values(werte).filter(Boolean).sort()[0] ?? '';
const schluesselVon = (typ, w) => `${typ}|${erster(w.termine).slice(0, 4)}|${w.artikel}`;
// Rückt ein Termin über Silvester, wechselt das Jahr im Schlüssel, der Kurs bleibt derselbe
const NAH = 180;
function geloeschtIst(zustand, typId, w) {
  const d = erster(w.termine), jahr = Number(d.slice(0, 4)), monat = d.slice(5, 7);
  const jahre = [jahr, ...(monat === '12' ? [jahr + 1] : monat === '01' ? [jahr - 1] : [])];
  return jahre.some(j => zustand.geloescht.includes(`${typId}|${j}|${w.artikel}`));
}
function bekannterKurs(eigene, w, vergeben) {
  const abstand = k => Math.abs(tageZwischen(erster(k.web), erster(w.termine)));
  return eigene.filter(k => k.artikel === w.artikel && erster(k.web) && !vergeben.has(k) && abstand(k) <= NAH)
    .sort((a, b) => abstand(a) - abstand(b))[0];
}
const gleich = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

const datumsBloecke = (kurs, typ) => new Set(bloeckeVon(kurs, typ).filter(b => b.datum).map(b => b.id));

// Passt ein Kurs ohne Artikel in Typ und Terminen zum Web-Kurs?
function passt(kurs, typ, w) {
  if (kurs.typ !== typ.id || kurs.artikel) return false;
  const sichtbar = datumsBloecke(kurs, typ);
  const seite = Object.entries(w.termine).filter(([id]) => sichtbar.has(id));
  // verglichen wird mit meinem Termin und mit dem ursprünglich geplanten, leere Felder zählen nicht
  return [kurs.d, kurs.web].some(werte => {
    const gefuellt = seite.filter(([id]) => werte[id]);
    return gefuellt.length > 0 && gefuellt.every(([id, d]) => werte[id] === d);
  });
}

function vergleicheKurs(kurs, typ, w) {
  const basis = { typ: typ.id, kursId: kurs.id }, liste = [];
  const sichtbar = datumsBloecke(kurs, typ);
  for (const [blockId, neu] of Object.entries(w.termine)) {
    if (!sichtbar.has(blockId) || kurs.web[blockId] === neu) continue;
    const d = kurs.d[blockId] ?? '';
    // selbst gesetzt: von Hand geändert oder ein Termin, den die Seite noch nie genannt hat
    const selbst = !!d && d !== neu && (!!kurs.vonHand[blockId] || !kurs.web[blockId]);
    liste.push({ ...basis, key: `${kurs.id}|termin|${blockId}`, art: 'termin', blockId,
      alt: kurs.web[blockId] || d, neu, ...(selbst && { vonHandAuf: d }), vorausgewaehlt: !selbst });
  }
  const nr = kurs.webNr ?? kurs.nr;
  if (w.nr !== undefined && w.nr !== nr) liste.push({ ...basis, key: `${kurs.id}|nummer`, art: 'nummer', alt: nr, neu: w.nr, vorausgewaehlt: true });
  if (!gleich(kurs.webBadges ?? [], w.badges ?? []))
    liste.push({ ...basis, key: `${kurs.id}|badges`, art: 'badges', alt: kurs.webBadges ?? [], neu: w.badges ?? [] });
  if (kurs.fehltAufSeite) liste.push({ ...basis, key: `${kurs.id}|wieder`, art: 'wieder' });
  return liste;
}

function vergleicheQuelle(zustand, typ, q, heute) {
  const eigene = zustand.kurse.filter(k => k.typ === typ.id);
  const gesehen = new Set(), liste = [], offen = [];
  for (const w of q.kurse) {
    const s = schluesselVon(typ.id, w);
    const kurs = bekannterKurs(eigene, w, gesehen);
    if (kurs) { gesehen.add(kurs); liste.push(...vergleicheKurs(kurs, typ, w)); }
    else if (!geloeschtIst(zustand, typ.id, w)) offen.push({ s, w, passend: eigene.filter(k => passt(k, typ, w)) });
  }
  for (const { s, w, passend } of offen) {
    const basis = { typ: typ.id, web: w };
    const eindeutig = passend.length === 1 && offen.filter(o => o.passend.includes(passend[0])).length === 1;
    if (eindeutig) liste.push({ ...basis, key: `${passend[0].id}|verknuepfen|${s}`, art: 'verknuepfen', kursId: passend[0].id, vorausgewaehlt: true });
    else if (letzter(w.termine) < heute || statusVon(zustand, typ.id) === 'aus') continue;
    else if (passend.length) liste.push({ ...basis, key: `unklar|${s}`, art: 'unklar', mehrere: passend.length > 1 });
    else liste.push({ ...basis, key: `neu|${s}`, art: 'neu', vorausgewaehlt: true });
  }
  for (const k of eigene) {
    if (!schluessel(k) || gesehen.has(k) || k.fehltAufSeite || [letzter(k.web), letzter(k.d)].sort()[1] < heute) continue;
    liste.push({ typ: typ.id, kursId: k.id, key: `${k.id}|verschwunden`, art: 'verschwunden' });
  }
  return liste;
}

// Eine Quelle mit Fehler oder ohne Kurse sagt nichts aus
export function vergleiche(zustand, termine, heute) {
  return Object.entries(termine.quellen).flatMap(([typId, q]) => {
    const typ = zustand.typen.find(t => t.id === typId);
    return typ && !q.fehler && q.kurse.length ? vergleicheQuelle(zustand, typ, q, heute) : [];
  });
}

// Der Seitenwert wird immer gemerkt, mein Stand nur bei gewählten Änderungen. Hinweise gelten als gesehen.
export function wendeAn(zustand, aenderungen, gewaehlt) {
  const neu = structuredClone(zustand);
  for (const a of aenderungen) {
    const an = gewaehlt.has(a.key), k = neu.kurse.find(x => x.id === a.kursId);
    if (a.art === 'neu') {
      if (!an) continue;
      const w = a.web, nr = w.nr ?? naechsteNr(neu.kurse, a.typ, 'web');
      neu.kurse.push({ ...neuerKurs({ id: a.typ }, { nr, herkunft: 'web', d: w.termine, artikel: w.artikel }),
        ...(w.nr !== undefined && { webNr: w.nr }), webBadges: [...(w.badges ?? [])] });
    } else if (!k) continue;
    else if (a.art === 'termin') {
      k.web[a.blockId] = a.neu;
      if (an) k.d[a.blockId] = a.neu;
      k.vonHand[a.blockId] = !!k.d[a.blockId] && k.d[a.blockId] !== a.neu;
    } else if (a.art === 'nummer') {
      k.webNr = a.neu;
      if (an) k.nr = a.neu;
    } else if (a.art === 'verknuepfen' && an) {
      const w = a.web;
      // der abgeleitete Ferienkurs gilt nur für manuelle Kurse, also jetzt festschreiben
      k.badges = eigeneBadges(k);
      const nr = w.nr ?? naechsteNr(neu.kurse, k.typ, 'web');
      if (w.nr === undefined) delete k.webNr; else k.webNr = w.nr;
      Object.assign(k, { artikel: w.artikel, herkunft: 'web', nr, webBadges: [...(w.badges ?? [])],
        web: { ...w.termine }, d: { ...k.d }, vonHand: {} });
      // ein Block, den die Liste nicht zeigt, bekommt den Termin der Seite
      for (const [id, d] of Object.entries(w.termine)) {
        if (!k.d[id]) k.d[id] = d;
        else if (k.d[id] !== d) k.vonHand[id] = true;
      }
    } else if (a.art === 'badges') k.webBadges = [...a.neu];
    else if (a.art === 'verschwunden') k.fehltAufSeite = true;
    else if (a.art === 'wieder') k.fehltAufSeite = false;
  }
  return neu;
}
