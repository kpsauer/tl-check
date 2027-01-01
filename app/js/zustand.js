// Der ganze Gerätestand ist ein Objekt
export function neuerZustand(repoTypen) {
  return { schema: 1, kurse: [], typen: structuredClone(repoTypen), basis: structuredClone(repoTypen),
    berechtigt: {}, status: {}, geloescht: [], quellen: {},
    einstellungen: { von: '06-01', bis: '09-15', thema: 'system', nurMeine: true, filter: 'alle', jahr: null } };
}

// Kennung eines eingelesenen Kurses. Jahr aus dem Webtermin, nicht aus dem selbst geänderten.
export function schluessel(kurs) {
  const erster = Object.values(kurs.web).filter(Boolean).sort()[0];
  return kurs.artikel && erster ? `${kurs.typ}|${erster.slice(0, 4)}|${kurs.artikel}` : null;
}

export function loescheKurs(zustand, kursId) {
  const kurs = zustand.kurse.find(k => k.id === kursId);
  const s = kurs && schluessel(kurs);
  return { ...zustand, kurse: zustand.kurse.filter(k => k.id !== kursId),
    geloescht: s ? [...new Set([...zustand.geloescht, s])] : zustand.geloescht };
}

// Löschen lässt sich nur ein selbst angelegter Typ ohne Kurse
export const loeschStand = (zustand, typId) => !zustand.typen.some(t => t.id === typId) ? 'fehlt'
  : zustand.basis.some(t => t.id === typId) ? 'repo'
  : zustand.kurse.some(k => k.typ === typId) ? 'kurse' : 'ok';

export function loescheTyp(zustand, typId) {
  if (loeschStand(zustand, typId) !== 'ok') return zustand;
  const { [typId]: s, ...status } = zustand.status ?? {}, { [typId]: b, ...berechtigt } = zustand.berechtigt;
  return { ...zustand, typen: zustand.typen.filter(t => t.id !== typId), status, berechtigt };
}

// Status je Kurstyp. Fehlt er, gilt der frühere Schalter: nur ausdrücklich aus heißt Aus.
export const STATUS = ['abnahme', 'assistenz', 'aus'];
export const statusVon = (zustand, typId) =>
  zustand.status?.[typId] ?? (zustand.berechtigt[typId] === false ? 'aus' : 'abnahme');

// Meine Rolle in einem Kurs: festgehalten, sonst nach dem Status des Typs
export const rolleVon = (zustand, kurs) =>
  (kurs.tl && kurs.rolle) || (statusVon(zustand, kurs.typ) === 'assistenz' ? 'assistenz' : 'tl');

// Vor dem Wechsel wird die Rolle der Kurse festgehalten, bei denen ich dabei bin
export function setzeStatus(zustand, typId, status) {
  const kurse = zustand.kurse.map(k => k.typ === typId && k.tl ? { ...k, rolle: rolleVon(zustand, k) } : k);
  return { ...zustand, kurse, status: { ...zustand.status, [typId]: status } };
}

// Schalter auf der Kurskarte. Wer aussteigt, verliert auch die festgehaltene Rolle.
export function setzeDabei(kurs, an) {
  const { rolle, ...rest } = kurs;
  return an ? { ...kurs, tl: true } : { ...rest, tl: false };
}

// Von Hand gewählt in den Kursdetails, gilt nur für diesen Kurs
export const setzeRolle = (kurs, rolle) => ({ ...kurs, rolle });
