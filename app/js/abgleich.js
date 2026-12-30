// Drei-Wege-Abgleich: basis = zuletzt erhaltener Repo-Stand, meine = Gerätestand, repo = neu.
// Verglichen wird je ID. Alle Funktionen liefern neue Objekte und ändern nichts an den Eingaben.
import { folgeSatz } from './kurs.js';

// Aufbau eines Kurstyps: eigene Felder, Kurs-Infos und Kinder. "vorlaeufig" ist kein Feld, es folgt immer dem Repo.
const PUNKT = { was: 'punkt', felder: ['text'] };
const BLOCK = { was: 'block', felder: ['titel', 'datum', 'option'], kinder: 'punkte', kind: PUNKT };
const TYP = { was: 'kurstyp', felder: ['kurz', 'name', 'gruppe'], kinder: 'bloecke', kind: BLOCK, info: true };
const INFO = ['an', 'text'];

const finde = (liste, id) => liste?.find(x => x.id === id);
const ids = liste => (liste ?? []).map(x => x.id);
// Vergleich unabhängig von der Schlüsselreihenfolge
const fest = x => JSON.stringify(x, (k, v) => k === 'vorlaeufig' ? undefined
  : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
const gleich = (a, b) => fest(a) === fest(b);

function ordnung(basis, meine, repo, drin) {
  const meinUmsortiert = ids(meine).filter(id => finde(basis, id)).join() !== ids(basis).filter(id => finde(meine, id)).join();
  const [fuehrt, andere] = meinUmsortiert ? [ids(meine), ids(repo)] : [ids(repo), ids(meine)];
  const r = fuehrt.filter(id => drin.has(id));
  andere.forEach((id, n) => {
    if (!drin.has(id) || r.includes(id)) return;
    if (meinUmsortiert) { // Neues aus dem Repo vor den nächsten Nachfolger, sonst ans Ende
      const danach = andere.slice(n + 1).find(x => r.includes(x));
      r.splice(danach ? r.indexOf(danach) : r.length, 0, id);
    } else { // Eigenes hinter den nächsten Vorgänger
      const davor = andere.slice(0, n).reverse().find(x => r.includes(x));
      r.splice(davor ? r.indexOf(davor) + 1 : 0, 0, id);
    }
  });
  return r;
}

function beschreibe(x, art) {
  if (!x) return null;
  if (art === 'punkt') return x.text;
  if (art === 'kurs-infos') return `${x.an ? 'eingeschaltet' : 'ausgeschaltet'}: ${x.text || 'ohne Text'}`;
  if (art === 'block') return [`${x.titel} (${x.datum ? 'mit' : 'ohne'} Datum)`, ...x.punkte.map(p => p.text)].join('\n');
  return [`${x.name} (${x.kurz}, ${x.gruppe})`, ...x.bloecke.map(b => `${b.titel}: ${b.punkte.length} Punkte`)].join('\n');
}

// Feld für Feld. Haben beide Seiten dasselbe Feld verschieden geändert, ist es ein Konflikt.
function felderAb(namen, b, m, r, seite) {
  const werte = {};
  let streit = false;
  for (const f of namen) {
    if (m[f] === r[f] || (b && m[f] === b[f])) werte[f] = r[f];
    else if (b && r[f] === b[f]) werte[f] = m[f];
    else { streit = true; werte[f] = (seite === 'repo' ? r : m)[f]; }
  }
  return { werte, streit: streit && !seite };
}
function setze(ziel, werte) {
  for (const [f, w] of Object.entries(werte)) if (w === undefined) delete ziel[f]; else ziel[f] = w;
  return ziel;
}

// Hat das Repo einen Punkt in einen anderen Block verschoben, wandert er vor dem Vergleich auch in Basis und
// meiner Liste dorthin. Sonst gälte er dort als neu: gelöscht käme er zurück, geändert stünde er doppelt da.
function folgeVerschiebungen(basis, meine, repo) {
  const b = structuredClone(basis), m = structuredClone(meine);
  for (const rt of repo) {
    const bt = finde(b, rt.id), mt = finde(m, rt.id);
    if (!bt || !mt) continue;
    const ort = new Map(rt.bloecke.flatMap(x => x.punkte.map(p => [p.id, x.id])));
    for (const von of [...bt.bloecke]) for (const p of [...von.punkte]) {
      const ziel = ort.get(p.id);
      if (!ziel || ziel === von.id) continue;
      // den Zielblock habe ich gelöscht: dann bleibt mein Punkt, wo er ist
      if (!finde(mt.bloecke, ziel) && finde(bt.bloecke, ziel)) continue;
      for (const t of [bt, mt]) if (!finde(t.bloecke, ziel)) einfuegen(t.bloecke, rt.bloecke, ziel), finde(t.bloecke, ziel).punkte = [];
      von.punkte = von.punkte.filter(x => x.id !== p.id);
      finde(bt.bloecke, ziel).punkte.push(p);
      for (const block of mt.bloecke) {
        const meiner = block.id !== ziel && finde(block.punkte, p.id);
        if (!meiner) continue;
        block.punkte = block.punkte.filter(x => x !== meiner);
        finde(mt.bloecke, ziel).punkte.push(meiner);
      }
    }
  }
  return [b, m];
}

// Eine Punkt-ID steht je Typ nur einmal. Doppelt wird sie, wenn ich für den Punkt "meine Fassung" und für den
// Zielblock "aus dem Repo" wähle: dann gilt mein Punkt, und zwar dort, wo das Repo ihn führt.
function ohneDoppelte(typen, repo) {
  for (const t of typen) {
    for (const rb of finde(repo, t.id)?.bloecke ?? []) for (const { id } of rb.punkte) {
      const ziel = finde(t.bloecke, rb.id);
      const anderswo = t.bloecke.find(b => b !== ziel && finde(b.punkte, id));
      if (!ziel || !finde(ziel.punkte, id) || !anderswo) continue;
      const meiner = finde(anderswo.punkte, id);
      ziel.punkte = ziel.punkte.map(p => p.id === id ? meiner : p);
      for (const b of t.bloecke) if (b !== ziel) b.punkte = b.punkte.filter(p => p.id !== id);
    }
  }
  return typen;
}

export function gleicheAb(basis, meine, repo, { benutzt = [], wahl = {} } = {}) {
  const konflikte = [];
  const streit = (key, wo, art, m, r) => konflikte.push({ key, wo, meine: beschreibe(m, art), repo: beschreibe(r, art) });

  function liste(bl, ml, rl, ebene, pfad, wo) {
    const fertig = new Map();
    for (const id of new Set([...ids(rl), ...ids(ml)])) {
      const b = finde(bl, id), m = finde(ml, id), r = finde(rl, id);
      const key = pfad ? `${pfad}/${id}` : id, ort = [...wo, (r ?? m).name ?? (r ?? m).titel ?? 'Punkt'];
      // Ein Kurstyp mit Kursen bleibt, sonst stehen die Kurse ohne Liste da
      const gebraucht = ebene === TYP && benutzt.includes(id);
      let x;
      if (m && r) x = knoten(b, m, r, ebene, key, ort);
      else if (r) { // bei mir nicht vorhanden: neu im Repo oder von mir gelöscht
        if (!b) x = r;
        else if (!gleich(b, r)) {
          if (wahl[key] === 'repo') x = r;
          else if (!wahl[key]) streit(key, ort.join(' › '), ebene.was, null, r);
        }
      } else if (!b || gebraucht) x = m;
      else if (!gleich(b, m)) {
        if (wahl[key] !== 'repo') x = m;
        if (!wahl[key]) streit(key, ort.join(' › '), ebene.was, m, null);
      }
      if (x) fertig.set(id, structuredClone(x));
    }
    return ordnung(bl, ml, rl, fertig).map(id => fertig.get(id));
  }

  function knoten(b, m, r, ebene, key, ort) {
    const x = structuredClone(r); // Schlüsselreihenfolge und "vorlaeufig" wie im Repo
    const f = felderAb(ebene.felder, b, m, r, wahl[key]);
    setze(x, f.werte);
    if (f.streit) streit(key, ort.join(' › '), ebene.was, m, r);
    if (ebene.info) {
      const k = `${key}#info`, i = felderAb(INFO, b?.info, m.info, r.info, wahl[k]);
      setze(x.info, i.werte);
      if (i.streit) streit(k, [...ort, 'Kurs-Infos'].join(' › '), 'kurs-infos', m.info, r.info);
    }
    if (ebene.kinder) x[ebene.kinder] = liste(b?.[ebene.kinder], m[ebene.kinder], r[ebene.kinder], ebene.kind, key, ort);
    return x;
  }

  const [b, m] = folgeVerschiebungen(basis, meine, repo);
  const typen = ohneDoppelte(liste(b, m, repo, TYP, '', []), repo);
  return { typen, konflikte, eingabe: { basis, meine, repo, benutzt, wahl } };
}

// Ungelöste Konflikte stehen bis dahin mit meiner Fassung im Ergebnis
export function loese({ eingabe: e }, key, seite) {
  return gleicheAb(e.basis, e.meine, e.repo, { benutzt: e.benutzt, wahl: { ...e.wahl, [key]: seite } });
}

// gleich: nichts Neues. still: meine Listen bleiben wie sie sind, nur die Basis rückt nach. offen: ich muss zustimmen.
export function pruefeAbgleich(zustand, repo, wahl = {}) {
  const { basis, typen, kurse } = zustand;
  // ohne geladene Grundlisten gibt es nichts abzugleichen
  if (!repo) return { stand: 'gleich', ergebnis: { typen, konflikte: [] } };
  const ergebnis = gleicheAb(basis, typen, repo, { benutzt: [...new Set(kurse.map(k => k.typ))], wahl });
  const stand = fest(basis) === fest(repo) && JSON.stringify(basis.map(t => t.vorlaeufig)) === JSON.stringify(repo.map(t => t.vorlaeufig)) ? 'gleich'
    : !ergebnis.konflikte.length && fest(ergebnis.typen) === fest(typen) ? 'still' : 'offen';
  return { stand, ergebnis };
}

// Gibt es für meine Listen nichts zu tun, rückt nur die Basis nach. Nie als Antwort auf ein anderes Fenster:
// zwei Fenster mit verschiedenem Repo-Stand würden sich sonst ohne Ende gegenseitig überschreiben.
export function zieheBasisNach(ablage, repo, vonAussen = false) {
  if (vonAussen || pruefeAbgleich(ablage.zustand, repo).stand !== 'still') return;
  // "vorläufig" kommt mit, sonst bliebe der Streifen nach der Abnahme gelb
  ablage.aendere(z => { z.typen = pruefeAbgleich(z, repo).ergebnis.typen; z.basis = structuredClone(repo); });
}

export const verwerfFolge = (a, kurse = []) => (a.art === 'neu'
  ? `${a.wo} gibt es nur bei dir und wird gelöscht${a.was === 'kurstyp' || a.was === 'block' ? ', samt allen Punkten. Vorher wird eine Kopie angelegt' : ''}.`
  : `${a.wo} wird auf den Stand aus dem Repo zurückgesetzt.`)
  + ' ' + (a.was === 'kurs-infos' ? 'Kurs-Infos gelten für alle Kurse dieses Typs.'
  // am Kurstyp selbst hängen nur Name, Kürzel und Gruppe, keine Liste
  : a.was === 'kurstyp' && a.art === 'geändert' ? 'Kurse ändern sich dadurch nicht.' : folgeSatz(kurse, a.typ));

// Was die Rückfrage vor dem Abgleich über die Folgen sagt
export function abgleichFolge(kurse, alt, neu) {
  const geaendert = neu.filter(t => JSON.stringify(t) !== JSON.stringify(finde(alt, t.id)));
  const namen = [...geaendert, ...alt.filter(t => !finde(neu, t.id))].map(t => t.name).join(', ');
  const info = geaendert.some(t => finde(alt, t.id) && !gleich(finde(alt, t.id).info, t.info));
  // Kurse folgen nur geänderten Blöcken und Punkten
  const listen = geaendert.filter(t => !gleich(finde(alt, t.id)?.bloecke ?? [], t.bloecke));
  const folgen = kurse.filter(k => listen.some(t => t.id === k.typ) && !k.eigen).map(k => ({ ...k, typ: '*' }));
  return [namen && `Überschrieben: ${namen}.`, (folgen.length || !info) && folgeSatz(folgen, '*'),
    info && 'Kurs-Infos gelten für alle Kurse des jeweiligen Typs.'].filter(Boolean).join(' ');
}

// ---- Meine Änderungen gegenüber der Basis ----
const wertVon = (x, felder) => Object.fromEntries(felder.filter(f => x[f] !== undefined).map(f => [f, x[f]]));
const LEERE_INFO = { an: false, text: '' };

export function lokaleAenderungen(basis, meine) {
  const r = [];
  const melde = (was, art, wo, pfad, rest) => r.push({ key: `${was}:${art}:${pfad.typ}/${pfad.block ?? ''}/${rest.id}`, was, art, wo, ...pfad, ...rest });

  function liste(bl = [], ml = [], ebene, pfad, wo) {
    const name = x => x.name ?? x.titel ?? x.text;
    for (const [n, m] of ml.entries()) {
      const b = finde(bl, m.id), ort = [...wo, name(m)];
      const hier = ebene === TYP ? { typ: m.id } : ebene === BLOCK ? { ...pfad, block: m.id } : pfad;
      // nach: hinter welchem Eintrag er steht, damit er sich im Repo richtig einsortieren lässt
      if (!b) melde(ebene.was, 'neu', ort.join(' › '), hier, { id: m.id, wert: wertVon(m, ebene.felder), ...(ebene !== TYP && { nach: ml[n - 1]?.id ?? null }) });
      else if (ebene.felder.some(f => b[f] !== m[f])) melde(ebene.was, 'geändert', ort.join(' › '), hier, { id: m.id, wert: wertVon(m, ebene.felder) });
      if (ebene.info && !gleich(b?.info ?? LEERE_INFO, m.info)) melde('kurs-infos', b ? 'geändert' : 'neu', [...ort, 'Kurs-Infos'].join(' › '), hier, { id: m.id, wert: wertVon(m.info, INFO) });
      if (ebene.kinder) liste(b?.[ebene.kinder], m[ebene.kinder], ebene.kind, hier, ort);
    }
    for (const b of bl) if (!finde(ml, b.id)) {
      const hier = ebene === TYP ? { typ: b.id } : ebene === BLOCK ? { ...pfad, block: b.id } : pfad;
      melde(ebene.was, 'gelöscht', [...wo, name(b)].join(' › '), hier, { id: b.id, wert: wertVon(b, ebene.felder) });
    }
    // die Reihenfolge der Kurstypen lässt sich nicht ändern
    if (ebene === TYP) return;
    const jetzt = ids(ml).filter(id => finde(bl, id)), davor = ids(bl).filter(id => finde(ml, id));
    if (jetzt.join() !== davor.join()) {
      const block = ebene === PUNKT;
      melde(ebene.was, 'reihenfolge', [...wo, block ? 'Reihenfolge der Punkte' : 'Reihenfolge der Abschnitte'].join(' › '), pfad, { id: block ? pfad.block : pfad.typ, ids: ids(ml) });
    }
  }

  liste(basis, meine, TYP, {}, []);
  return r;
}

// Fügt hinter dem nächsten Vorgänger ein, den ziel auch kennt
function einfuegen(ziel, quelle, id) {
  const davor = quelle.slice(0, quelle.findIndex(x => x.id === id)).reverse().find(x => finde(ziel, x.id));
  ziel.splice(davor ? ziel.findIndex(y => y.id === davor.id) + 1 : 0, 0, structuredClone(finde(quelle, id)));
}

export function verwerf(basis, meine, a, benutzt = []) {
  const typen = structuredClone(meine);
  // zwischen Antippen und Bestätigen kann ein anderes Fenster den Stand geändert haben
  if (!lokaleAenderungen(basis, meine).some(x => x.key === a.key)) return typen;
  const bt = finde(basis, a.typ), mt = finde(typen, a.typ);
  const bb = finde(bt?.bloecke, a.block), mb = finde(mt?.bloecke, a.block);
  // [Liste bei mir, Liste in der Basis, Felder]
  const [ziel, quelle, felder] = a.was === 'kurstyp' ? [typen, basis, TYP.felder]
    : a.was === 'block' ? [mt?.bloecke, bt?.bloecke, BLOCK.felder]
    : [mb?.punkte, bb?.punkte, PUNKT.felder];

  if (a.was === 'kurs-infos') { if (mt) mt.info = structuredClone(bt?.info ?? LEERE_INFO); }
  else if (!ziel) return typen;
  else if (a.art === 'neu') {
    const i = ziel.findIndex(x => x.id === a.id);
    if (i >= 0 && !(a.was === 'kurstyp' && benutzt.includes(a.id))) ziel.splice(i, 1);
  } else if (a.art === 'gelöscht') { if (!finde(ziel, a.id)) einfuegen(ziel, quelle, a.id); }
  else if (a.art === 'geändert') { const x = finde(ziel, a.id); if (x) setze(x, Object.fromEntries(felder.map(f => [f, finde(quelle, a.id)[f]]))); }
  else {
    const reihe = ids(quelle).filter(id => finde(ziel, id)).map(id => finde(ziel, id));
    let i = 0;
    ziel.forEach((x, n) => { if (finde(quelle, x.id)) ziel[n] = reihe[i++]; });
  }
  return typen;
}

export const exportiereAenderungen = (aenderungen, jetzt, { test = false } = {}) =>
  JSON.stringify({ app: 'tl-check', art: 'aenderungen', ...(test && { test: true }), erstellt: jetzt.toISOString(), aenderungen }, null, 1);
