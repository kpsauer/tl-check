// Abweichungen: nur Änderungen IM Kurs, die die Grundliste nicht hat. Eingaben bleiben unverändert.
const finde = (liste, id) => liste.find(x => x.id === id);

export function abweichungen(kurs, typ) {
  if (!kurs.eigen) return [];
  const { bloecke, start } = kurs.eigen, grund = typ.bloecke, r = [];
  const reihe = (art, id, name, jetzt, alt, basis) => {
    const a = alt.filter(x => finde(jetzt, x.id)).map(x => x.id), b = jetzt.filter(x => finde(alt, x.id)).map(x => x.id);
    const g = basis.filter(x => b.includes(x.id)).map(x => x.id), h = b.filter(x => finde(basis, x));
    if (a.join() !== b.join() && g.join() !== h.join()) r.push({ art, key: `${art}:${id}:${b.join()}`, block: id, ids: b, text: name });
  };
  for (const b of bloecke) {
    const alt = finde(start, b.id), g = finde(grund, b.id);
    if (!alt) { if (!g) r.push({ art: 'block-neu', key: `block-neu:${b.id}`, block: b.id, text: `Neuer Abschnitt: ${b.titel}` }); }
    else if (alt.titel !== b.titel && g && g.titel !== b.titel) r.push({ art: 'block-name', key: `block-name:${b.id}:${b.titel}`, block: b.id, text: `Abschnitt umbenannt: ${b.titel}` });
    for (const p of b.punkte) {
      const a = alt && finde(alt.punkte, p.id), gp = g && finde(g.punkte, p.id);
      if (!a) { if (!gp || gp.text !== p.text) r.push({ art: 'neu', key: `neu:${p.id}:${p.text}`, block: b.id, punkt: p.id, text: `Neu: ${p.text}` }); }
      else if (a.text !== p.text && gp && gp.text !== p.text) r.push({ art: 'text', key: `text:${p.id}:${p.text}`, block: b.id, punkt: p.id, text: `Geändert: ${p.text}` });
    }
    if (!alt) continue;
    for (const a of alt.punkte) if (!finde(b.punkte, a.id) && g && finde(g.punkte, a.id)) r.push({ art: 'weg', key: `weg:${a.id}`, block: b.id, punkt: a.id, text: `Gelöscht: ${a.text}` });
    if (g) reihe('reihe', b.id, `Reihenfolge in ${b.titel}`, b.punkte, alt.punkte, g.punkte);
  }
  for (const a of start) if (!finde(bloecke, a.id) && finde(grund, a.id)) r.push({ art: 'block-weg', key: `block-weg:${a.id}`, block: a.id, text: `Abschnitt gelöscht: ${a.titel}` });
  reihe('block-reihe', 'alle', 'Reihenfolge der Abschnitte', bloecke, start, grund);
  return r.filter(x => !kurs.erledigt.includes(x.key));
}

export const warnungen = (kurs, typ) => abweichungen(kurs, typ).filter(x => !kurs.ignoriert.includes(x.key));
export const ignoriere = (kurs, typ) => ({ ...kurs, ignoriert: abweichungen(kurs, typ).map(x => x.key) });

// sortiert die gemeinsamen Einträge von ziel in die Reihenfolge ids, andere bleiben an ihrem Platz
function ordne(ziel, ids) {
  const neu = ids.map(id => finde(ziel, id)).filter(Boolean);
  let i = 0;
  ziel.forEach((x, n) => { if (ids.includes(x.id)) ziel[n] = neu[i++]; });
}
// fügt hinter dem nächsten Vorgänger ein, den ziel auch kennt
function einfuegen(ziel, quelle, eintrag) {
  const davor = quelle.slice(0, quelle.indexOf(eintrag)).reverse().find(x => finde(ziel, x.id));
  ziel.splice(davor ? ziel.findIndex(y => y.id === davor.id) + 1 : 0, 0, structuredClone(eintrag));
}

export function uebernimm(kurs, typ) {
  const neuerTyp = structuredClone(typ), grund = neuerTyp.bloecke, erledigt = [...kurs.erledigt];
  for (const x of warnungen(kurs, typ)) {
    const b = finde(kurs.eigen.bloecke, x.block);
    // fehlt der Block inzwischen in der Grundliste, wird er für den Punkt wieder angelegt
    if (x.art === 'neu' && !finde(grund, x.block)) {
      einfuegen(grund, kurs.eigen.bloecke, b);
      finde(grund, x.block).punkte = [];
    }
    const g = finde(grund, x.block);
    if (x.art === 'block-neu') einfuegen(grund, kurs.eigen.bloecke, b);
    if (x.art === 'block-name' && g) g.titel = b.titel;
    if (x.art === 'block-weg' && g) grund.splice(grund.indexOf(g), 1);
    if (x.art === 'block-reihe') ordne(grund, x.ids);
    if (g && x.art === 'neu') {
      const p = finde(b.punkte, x.punkt), gp = finde(g.punkte, x.punkt);
      if (gp) gp.text = p.text; else einfuegen(g.punkte, b.punkte, p);
    }
    if (g && x.art === 'text') finde(g.punkte, x.punkt).text = finde(b.punkte, x.punkt).text;
    if (g && x.art === 'weg') g.punkte = g.punkte.filter(y => y.id !== x.punkt);
    if (g && x.art === 'reihe') ordne(g.punkte, x.ids);
    erledigt.push(x.key);
  }
  return { kurs: { ...kurs, erledigt }, typ: neuerTyp };
}

export function setzeZurueck(kurs, typ) {
  // Haken an Punkten, die es danach nicht mehr gibt, halten den Kurs nicht fest
  const hatHaken = typ.bloecke.some(b => b.punkte.some(p => kurs.haken[b.id]?.[p.id]));
  const eigen = hatHaken ? { bloecke: structuredClone(typ.bloecke), start: structuredClone(typ.bloecke) } : null;
  const haken = Object.fromEntries(typ.bloecke.map(b => [b.id, Object.fromEntries(b.punkte.filter(p => kurs.haken[b.id]?.[p.id]).map(p => [p.id, true]))])
    .filter(([, h]) => Object.keys(h).length));
  return { ...kurs, haken, eigen, ignoriert: [], erledigt: [] };
}

export const weichtAb = (kurs, typ) => !!kurs.eigen && JSON.stringify(kurs.eigen.bloecke) !== JSON.stringify(typ.bloecke);
