// Kopien des Stands vor riskanten Schritten. Sie liegen im selben Browser wie der Stand selbst.
export const HOECHSTENS = 5;
// gleich heißt: gleiche Daten. Unterschiede nur in den Einstellungen zählen nicht, die neuere Fassung gewinnt.
// Auch ein neues "gelesen" einer Quelle allein ist kein neuer Stand.
const daten = z => JSON.stringify([z.kurse, z.typen, z.basis, z.status, z.berechtigt, z.geloescht, z.quellen],
  (name, wert) => name === 'gelesen' ? undefined : wert);

export const kopien = async adapter => (await adapter.lies('kopien')) ?? [];

export async function legeKopieAn(adapter, zustand, anlass, jetzt) {
  await adapter.schreibe(mitNeuer(await kopien(adapter), zustand, anlass, jetzt), 'kopien');
}

function mitNeuer(bisher, zustand, anlass, jetzt) {
  // zeit ist zugleich die Kennung und muss eindeutig sein
  const zeit = Math.max(jetzt.getTime(), (bisher[0]?.zeit ?? 0) + 1);
  const neu = { zeit, anlass, version: globalThis.APP_VERSION ?? '', zustand: structuredClone(zustand) };
  return [neu, ...bisher.filter(k => daten(k.zustand) !== daten(zustand))].slice(0, HOECHSTENS);
}

// Die neue Kopie kann die gewählte aus der Liste schieben. Stand und Liste werden deshalb zusammen geschrieben.
export async function wiederherstellen(adapter, zustand, zeit, jetzt) {
  const bisher = await kopien(adapter), kopie = bisher.find(k => k.zeit === zeit);
  if (!kopie) throw new Error('Diese Kopie gibt es nicht mehr.');
  const neu = behalteExport(zustand, kopie.zustand);
  await adapter.schreibeZusammen({ zustand: neu, kopien: mitNeuer(bisher, zustand, 'vor Wiederherstellen', jetzt) });
  return neu;
}

// Von der Fehlerseite aus: der unlesbare Stand wird beiseitegelegt, nicht in die Kopien geschoben
export async function rette(adapter, zeit) {
  const kopie = (await kopien(adapter)).find(k => k.zeit === zeit);
  if (!kopie) throw new Error('Diese Kopie gibt es nicht mehr.');
  await adapter.schreibe(await adapter.lies(), 'defekt');
  await adapter.schreibe(kopie.zustand);
}

// Der Export liegt als Datei vor, egal welcher Stand gerade in der App ist
export function behalteExport(jetzt, kopie) {
  const vermerk = jetzt.einstellungen?.export;
  return vermerk ? { ...kopie, einstellungen: { ...kopie.einstellungen, export: vermerk } } : kopie;
}
