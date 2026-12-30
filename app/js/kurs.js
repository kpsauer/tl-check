// Fachlogik eines Kurses. Alle Funktionen liefern neue Objekte und ändern nichts an den Eingaben.
import { lies } from './datum.js';

export function neuerKurs(typ, { nr, herkunft, d = {}, artikel = null, tl = false }) {
  return { id: 'k-' + crypto.randomUUID(), typ: typ.id, nr, herkunft, artikel, d: { ...d }, web: { ...d }, vonHand: {},
    tl, cmas: false, haken: {}, eigen: null, ignoriert: [], erledigt: [], fehltAufSeite: false };
}

// Nur diese Funktion blendet den CMAS-Block aus
export const bloeckeVon = (kurs, typ) =>
  (kurs.eigen?.bloecke ?? typ.bloecke).filter(b => b.option !== 'cmas' || kurs.cmas);

export function friereEin(kurs, typ) {
  if (kurs.eigen) return kurs;
  return { ...kurs, eigen: { bloecke: structuredClone(typ.bloecke), start: structuredClone(typ.bloecke) } };
}

export function setzeHaken(kurs, typ, blockId, punktId, an) {
  const k = an ? friereEin(kurs, typ) : kurs;
  const block = { ...k.haken[blockId] };
  if (an) block[punktId] = true; else delete block[punktId];
  return { ...k, haken: { ...k.haken, [blockId]: block } };
}

export function alleHaken(kurs, typ, blockId, an) {
  const punkte = bloeckeVon(kurs, typ).find(b => b.id === blockId)?.punkte ?? [];
  const k = an && punkte.length ? friereEin(kurs, typ) : kurs;
  const block = an ? Object.fromEntries(punkte.map(p => [p.id, true])) : {};
  return { ...k, haken: { ...k.haken, [blockId]: block } };
}

// [abgehakt, alle] eines Blocks
export const stand = (kurs, block) => [block.punkte.filter(p => kurs.haken[block.id]?.[p.id]).length, block.punkte.length];

export const fortschritt = (kurs, typ) =>
  bloeckeVon(kurs, typ).reduce((summe, b) => { const [ok, alle] = stand(kurs, b); return [summe[0] + ok, summe[1] + alle]; }, [0, 0]);

export const komplett = (ok, alle) => alle > 0 && ok === alle;

// Gruppe in der Kursliste. Fertig ist nur, wer Punkte hat und alle abgehakt hat.
export function gruppe(kurs, typ, heute) {
  const [ok, alle] = fortschritt(kurs, typ), erster = ersterTermin(kurs);
  if (komplett(ok, alle)) return 'fertig';
  return alle && erster && erster <= heute ? 'laufend' : 'geplant';
}

// Als Nächstes nach Datum, dazu die älteren offenen Teile
export function naechsterTeil(kurs, typ, heute) {
  const bloecke = bloeckeVon(kurs, typ);
  const offene = bloecke.filter(b => { const [ok, alle] = stand(kurs, b); return ok < alle; });
  const wert = b => (b.datum && kurs.d[b.id]) || '';
  const erster = bloecke.map(wert).filter(Boolean).sort()[0] ?? '';
  const erstes = bloecke.findIndex(b => b.datum);
  const davor = b => !b.datum && bloecke.indexOf(b) < erstes;
  let teil = !erster || heute < erster ? offene.find(davor) : null;
  teil ||= offene.filter(b => wert(b) && wert(b) >= heute).sort((a, b) => wert(a).localeCompare(wert(b)))[0];
  teil ||= offene.find(b => !davor(b) && !wert(b)) || offene[0];
  if (!teil) return { teil: null, aeltere: [] };
  const aeltere = offene.filter(b => b !== teil && (wert(b) ? wert(b) < heute : davor(b) && erster && heute >= erster));
  return { teil, aeltere };
}

// Termine gelöschter oder datumsloser Blöcke bleiben gespeichert, zählen aber nirgends mit
export function nurSichtbareTermine(kurs, typ) {
  const mitDatum = new Set(bloeckeVon(kurs, typ).filter(b => b.datum).map(b => b.id));
  return { ...kurs, d: Object.fromEntries(Object.entries(kurs.d).filter(([id]) => mitDatum.has(id))) };
}

// Der Filter der Kursliste darf einen neu angelegten Kurs nicht verstecken
export const filterNach = (filter, typId) => filter === typId ? filter : 'alle';

export const ersterTermin = kurs => Object.values(kurs.d).filter(Boolean).sort()[0] ?? '';
export const kursJahr = (kurs, heute) => Number((ersterTermin(kurs) || heute).slice(0, 4));
export const istOffen = (kurs, heute) => Object.values(kurs.d).some(d => d && d >= heute);

// Aktuelles Jahr, wenn dort etwas offen ist, sonst das nächste Jahr mit offenen Kursen
export function standardJahr(kurse, heute) {
  const jetzt = Number(heute.slice(0, 4));
  const offen = kurse.filter(k => istOffen(k, heute)).map(k => kursJahr(k, heute)).sort();
  if (offen.includes(jetzt)) return jetzt;
  return offen.find(j => j > jetzt) ?? kurse.map(k => kursJahr(k, heute)).sort().at(-1) ?? jetzt;
}

export const naechsteNr = (kurse, typId, herkunft) =>
  Math.max(0, ...kurse.filter(k => k.typ === typId && k.herkunft === herkunft).map(k => k.nr)) + 1;

export function setzeDatum(kurs, blockId, datum) {
  const web = kurs.web[blockId];
  return { ...kurs, d: { ...kurs.d, [blockId]: datum }, vonHand: { ...kurs.vonHand, [blockId]: !!web && datum !== web } };
}

// Speichern aus "Bearbeiten" im Kurs. Was seit dem Öffnen unberührt blieb, behält den jetzigen Stand,
// damit eine Änderung aus einem anderen Fenster nicht verloren geht.
export function speichereBearbeitung({ kurse, kurs, typ, entwurf, grund, listeStart, titel, titelStart }) {
  let r = JSON.stringify([entwurf, grund]) === listeStart ? { kurs, typ } : speichereKursliste(kurs, typ, entwurf, grund);
  const neu = f => titel[f] !== titelStart[f];
  // Badges und CMAS machen die Liste nicht eigen
  const anders = f => JSON.stringify(titel[f]) !== JSON.stringify(titelStart[f]);
  r = { ...r, kurs: { ...r.kurs, ...(anders('badges') && { badges: [...titel.badges] }), ...(anders('cmas') && { cmas: titel.cmas }) } };
  if (!neu('nr') && !neu('zusatz')) return { ok: true, ...r };
  const t = aendereTitel(kurse, kurs.id, { nr: neu('nr') ? titel.nr : String(kurs.nr), zusatz: neu('zusatz') ? titel.zusatz : kurs.zusatz ?? '' });
  if (!t.ok) return t;
  const { zusatz, ...rest } = r.kurs;
  return { ok: true, typ: r.typ, kurs: { ...rest, nr: t.kurs.nr, ...(t.kurs.zusatz && { zusatz: t.kurs.zusatz }) } };
}

// Speichern aus dem Kurs-Editor. Eingefroren wird mit dem alten Typ, erst dann gilt die neue Grundliste.
export function speichereKursliste(kurs, typ, entwurf, grundEntwurf) {
  grundEntwurf = zieheNach(typ.bloecke, entwurf, grundEntwurf);
  const neu = { ...typ, bloecke: structuredClone(grundEntwurf) };
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const selbst = !gleich(entwurf, kurs.eigen?.bloecke ?? typ.bloecke) && !gleich(entwurf, grundEntwurf);
  if (!kurs.eigen && !selbst) return { kurs, typ: neu };
  const k = friereEin(kurs, typ);
  return { kurs: { ...k, eigen: { ...k.eigen, bloecke: structuredClone(entwurf) } }, typ: neu };
}

// Was in dieser Sitzung neu in die Grundliste kam, folgt dem Entwurf: gelöscht bleibt gelöscht, neuer Text gilt.
function zieheNach(bisher, entwurf, grund) {
  const punkte = bloecke => new Map(bloecke.flatMap(b => b.punkte.map(p => [p.id, p])));
  const alt = punkte(bisher), jetzt = punkte(entwurf), bloecke = structuredClone(grund);
  const finde = (liste, id) => liste.find(b => b.id === id);
  // neue Blöcke folgen dem Entwurf ebenso: gelöscht heißt weg, umbenannt heißt neuer Titel
  const bleiben = bloecke.filter(b => finde(bisher, b.id) || finde(entwurf, b.id));
  for (const b of bleiben) {
    if (!finde(bisher, b.id)) b.titel = finde(entwurf, b.id).titel;
    b.punkte = b.punkte.filter(p => alt.has(p.id) || jetzt.has(p.id))
      .map(p => alt.has(p.id) ? p : { ...p, text: jetzt.get(p.id).text });
  }
  return bleiben;
}

export const GRUPPEN = ['Kurse', 'Intro', 'Specialties'];
// Vorschlag beim Anlegen: die Gruppe der Vorlage
export const gruppeFuer = vorlage => vorlage?.gruppe ?? 'Specialties';

// Block-IDs bleiben (theorie, cmas tragen Bedeutung und gelten je Typ), Punkt-IDs sind global neu
export function neuerTyp(name, vorlage, gruppe = gruppeFuer(vorlage)) {
  // den CMAS-Block gibt es nur beim OWD, in einer Kopie bliebe er unsichtbar
  const bloecke = structuredClone(vorlage?.bloecke ?? []).filter(b => b.option !== 'cmas');
  for (const b of bloecke) for (const p of b.punkte) p.id = 'p-' + crypto.randomUUID();
  return { id: 't-' + crypto.randomUUID(), kurz: name.slice(0, 4).toUpperCase(), name, gruppe,
    info: structuredClone(vorlage?.info ?? { an: false, text: '' }), bloecke };
}

// Badges am Kurs. Was von der Seite kommt, ist fest. CMAS steht allein in kurs.cmas.
export const BADGES = ['Ferienkurs'];
export const istMittwoch = datum => !!datum && lies(datum).getDay() === 3;
// Bestandskurse ohne Feld leiten den Ferienkurs bei manuellen OWD-Kursen aus dem Mittwoch ab
export const eigeneBadges = kurs =>
  kurs.badges ?? (kurs.typ === 'owd' && kurs.herkunft === 'manuell' && istMittwoch(kurs.d.theorie) ? ['Ferienkurs'] : []);
export function badgesVon(kurs) {
  const seite = kurs.webBadges ?? [];
  return [...seite.map(name => ({ name, fest: true })),
    ...eigeneBadges(kurs).filter(n => !seite.includes(n)).map(name => ({ name, fest: false })),
    ...(kurs.cmas ? [{ name: 'CMAS 1*', fest: false }] : [])];
}

export const kursName = (kurs, typ) =>
  `${kurs.typ === 'owd' ? 'OWD' : typ.name} Nr. ${kurs.nr}${kurs.herkunft === 'manuell' ? ' manuell' : ''}${kurs.zusatz ? ` · ${kurs.zusatz}` : ''}`;

// Nummer und Zusatz aus den Eingabefeldern. Die Nummer ist nur bei manuellen Kursen änderbar.
export function aendereTitel(kurse, kursId, { nr, zusatz }) {
  const { zusatz: alt, ...kurs } = kurse.find(k => k.id === kursId);
  const text = zusatz.trim().slice(0, 30).trim();
  if (text) kurs.zusatz = text;
  // eine unveränderte Nummer wird nicht geprüft, sonst blockiert ein Altbestand auch den Zusatz
  if (kurs.herkunft !== 'manuell' || nr.trim() === String(kurs.nr)) return { ok: true, kurs };
  if (!/^[1-9]\d*$/.test(nr.trim())) return { ok: false, grund: 'zahl' };
  const n = Number(nr.trim());
  if (kurse.some(k => k.id !== kursId && k.typ === kurs.typ && k.herkunft === 'manuell' && k.nr === n)) return { ok: false, grund: 'doppelt' };
  return { ok: true, kurs: { ...kurs, nr: n } };
}

// Die eigene Wahl gilt nur in dem Kalenderjahr, in dem sie getroffen wurde
export function angezeigtesJahr(kurse, { jahr, jahrIm }, heute) {
  const gilt = jahrIm === Number(heute.slice(0, 4)) && kurse.some(k => kursJahr(k, heute) === jahr);
  return gilt ? jahr : standardJahr(kurse, heute);
}

// Für die Rückfrage vor einer Änderung der Grundliste
export function folgeSatz(kurse, typId) {
  const n = kurse.filter(k => k.typ === typId && !k.eigen).length;
  if (!n) return 'Kein angelegter Kurs ist betroffen.';
  return n === 1 ? '1 Kurs ohne eigene Liste folgt der Änderung.' : `${n} Kurse ohne eigene Liste folgen der Änderung.`;
}

// Stand der Grundliste eines Kurstyps: ohne Liste, vorläufig oder komplett
export const listenstand = typ => !typ.bloecke.some(b => b.punkte.length) ? 'leer' : typ.vorlaeufig ? 'vor' : 'ok';
export const LISTENHINWEIS = { leer: 'Ohne Liste', vor: 'Vorläufig' };

// Auswahl im Blatt "Kurstyp wählen". filter: alle oder ein Listenstand
export function filtereTypen(typen, { suche, filter, status, aktiv }) {
  const s = suche.toLowerCase();
  return typen.filter(t => (status(t.id) !== 'aus' || t.id === aktiv)
    && (t.kurz + ' ' + t.name).toLowerCase().includes(s)
    && (filter === 'alle' || listenstand(t) === filter));
}

// Merkt sich beim Öffnen eines Editors die Grundliste. Weicht sie beim Speichern ab, hat ein anderes Fenster sie geändert.
export const abdruckListe = typ => JSON.stringify(typ ? [typ.bloecke, typ.info, typ.gruppe] : null);
// Nur die Gruppe geändert: dann betrifft das Speichern keinen Kurs
export const nurGruppe = (entwurf, typ) => abdruckListe({ ...entwurf, gruppe: typ.gruppe }) === abdruckListe(typ);
