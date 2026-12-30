// Laden und Speichern. Ein Stand, der sich nicht lesen lässt, wird nie überschrieben.
import { neuerZustand } from './zustand.js';
import { legeKopieAn } from './kopien.js';

export const ladeZustand = async adapter => (await adapter.lies()) ?? null;
export const speichereZustand = (adapter, zustand) => adapter.schreibe(zustand);

// null statt Fehler: mit einem gespeicherten Stand soll die App auch ohne Grundlisten starten
export async function ladeGrundlisten(holen) {
  try {
    const antwort = await holen();
    const daten = antwort.ok ? await antwort.json() : null;
    return Array.isArray(daten) ? daten : null;
  } catch { return null; }
}

const brauchbar = z => z && z.schema === 1 && Array.isArray(z.kurse) && Array.isArray(z.typen) && !!z.einstellungen;

// version: weicht sie von der gemerkten ab, wird vor allem anderen eine Kopie angelegt
export async function starte(adapter, repoTypen, { version, jetzt = new Date() } = {}) {
  try {
    const alt = await ladeZustand(adapter);
    if (alt === null) {
      if (!repoTypen) return { fehler: 'Die Vorlagen fehlen.' };
      const zustand = neuerZustand(repoTypen);
      await speichereZustand(adapter, zustand);
      if (version) await adapter.schreibe(version, 'version');
      return { zustand };
    }
    if (!brauchbar(alt)) return { fehler: 'Der gespeicherte Stand hat ein unbekanntes Format.' };
    if (version && await adapter.lies('version') !== version) {
      try {
        await legeKopieAn(adapter, alt, `Update auf v${version}`, jetzt);
        await adapter.schreibe(version, 'version');
      } catch (e) {
        return { fehler: 'Vor dem Update ließ sich keine Kopie anlegen. ' + e.message };
      }
    }
    return { zustand: alt };
  } catch (e) {
    return { fehler: 'Der gespeicherte Stand lässt sich nicht lesen. ' + e.message };
  }
}

// aendere(fn): fn bekommt eine Kopie und ändert sie oder liefert einen neuen Stand.
// Geschrieben wird strikt nacheinander.
// melden: andere Fenster informieren. neuLesen: deren Stand übernehmen, statt ihn später zu überschreiben.
export function erstelleAblage(adapter, anfang, beiFehler = () => {}, melden = () => {}) {
  let zustand = anfang, kette = Promise.resolve();
  return {
    get zustand() { return zustand; },
    aendere(fn) {
      const kopie = structuredClone(zustand);
      zustand = fn(kopie) ?? kopie;
      const stand = zustand;
      kette = kette.then(() => speichereZustand(adapter, stand)).then(melden).catch(beiFehler);
      return kette;
    },
    // tue schreibt selbst. Scheitert das, bleibt der Stand im Speicher, und der Fehler geht an den Aufrufer.
    tausche(tue) {
      const lauf = kette.then(async () => { zustand = await tue(zustand); melden(); });
      kette = lauf.catch(() => {});
      return lauf;
    },
    neuLesen() {
      kette = kette.then(async () => {
        const alt = await ladeZustand(adapter);
        if (brauchbar(alt)) zustand = alt;
      }).catch(() => {});
      return kette;
    },
  };
}

export function idbAdapter(name = 'tlcheck') {
  let db;
  const oeffne = () => db ??= new Promise((ok, nein) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('stand');
    r.onsuccess = () => {
      // getrennte oder veraltete Verbindung vergessen, beim nächsten Zugriff neu öffnen
      r.result.onclose = () => { db = undefined; };
      r.result.onversionchange = () => { r.result.close(); db = undefined; };
      ok(r.result);
    };
    r.onerror = () => { db = undefined; nein(r.error); };
  });
  const einmal = async (modus, tue) => {
    const d = await oeffne();
    return new Promise((ok, nein) => {
      const t = d.transaction('stand', modus);
      const r = tue(t.objectStore('stand'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => nein(t.error);
    });
  };
  const lauf = (modus, tue) => einmal(modus, tue).catch(() => { db = undefined; return einmal(modus, tue); });
  return {
    lies: (schluessel = 'zustand') => lauf('readonly', s => s.get(schluessel)),
    schreibe: (wert, schluessel = 'zustand') => lauf('readwrite', s => s.put(wert, schluessel)),
    // alles oder nichts: eine Transaktion
    schreibeZusammen: werte => lauf('readwrite', s => Object.entries(werte).map(([k, w]) => s.put(w, k)).at(-1)),
  };
}
