// Liest die Termine aus dem HTML einer Kursseite. Reine Textarbeit, ohne DOM und ohne Netz.
// Aufbau je Kurs: "Kursnummer N", Zeilen "Sa. 20.02. & So. 21.02.2027 (Freiwasser, von ...", Buchen-Knopf mit Artikel.

const NAMEN = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>' };
const entschluessle = s => s.replace(/&(#\d+|[a-z]+);/gi, (ganz, n) =>
  n[0] === '#' ? String.fromCodePoint(Number(n.slice(1))) : NAMEN[n] ?? ganz);

// Aus dem HTML werden Textzeilen, jeder Buchen-Knopf wird zur Zeile ##Artikel##
function zeilenVon(html) {
  const skus = {};
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<a\b[^>]*?\sdata-product_id="(\d+)"[^>]*>[\s\S]*?<\/a>/g, (knopf, id) => {
      skus[id] = entschluessle(knopf.match(/data-product_sku="([^"]*)"/)?.[1] ?? '');
      return `\n##${id}##\n`;
    })
    .replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]*>/g, '');
  const zeilen = entschluessle(text).split('\n').map(z => z.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { zeilen, skus };
}

const DATUM = /(\d{1,2})\.(\d{1,2})\b\.?(\d{4})?/g;
const BEZEICHNUNG = /\(\s*([^,()]+?)\s*(?:,|\svon\b|\))/;

// Die Daten einer Zeile. Das Jahr steht nur beim letzten, die früheren erben es.
function datenDer(zeile) {
  const treffer = [...zeile.matchAll(DATUM)];
  let jahr = null, monatDanach = 0;
  return treffer.reverse().map(([, t, m, j]) => {
    const tag = Number(t), monat = Number(m);
    if (j) jahr = Number(j);
    else if (jahr && monat > monatDanach) jahr--; // 31.12. und 01.01.2028
    monatDanach = monat;
    const d = new Date(jahr, monat - 1, tag);
    if (!jahr || d.getMonth() !== monat - 1 || d.getDate() !== tag) return null;
    return `${jahr}-${String(monat).padStart(2, '0')}-${String(tag).padStart(2, '0')}`;
  }).reverse();
}

// Erst alle Daten je Bezeichnung über alle Zeilen sammeln, dann auf die Blöcke verteilen
function termineAus(zeilen, zuordnung) {
  const gesammelt = new Map();
  for (const zeile of zeilen) {
    const name = zeile.match(BEZEICHNUNG)?.[1];
    const daten = datenDer(name ? zeile.slice(0, zeile.indexOf('(')) : zeile);
    // Preis, "Ferienkurs" und ähnliches. Eine bekannte Bezeichnung ohne Datum wäre aber ein halber Kurs.
    const unvollstaendig = Object.hasOwn(zuordnung, name ?? '') && (!daten.length || (daten.length < 2 && zeile.slice(0, zeile.indexOf('(')).includes('&')));
    if (unvollstaendig) return { fehler: `Datum nicht lesbar: ${zeile}` };
    if (!daten.length) continue;
    if (!name) return { fehler: `Datum ohne Bezeichnung: ${zeile}` };
    if (daten.includes(null)) return { fehler: `Datum nicht lesbar: ${zeile}` };
    gesammelt.set(name, [...(gesammelt.get(name) ?? []), ...daten]);
  }
  if (!gesammelt.size) return { fehler: 'kein Termin gefunden' };
  const termine = {};
  for (const [name, daten] of gesammelt) {
    if (!Object.hasOwn(zuordnung, name)) return { fehler: `unbekannte Bezeichnung "${name}"` };
    const bloecke = zuordnung[name];
    if (daten.length !== bloecke.length && daten.length !== 1) return { fehler: `${daten.length} Daten für "${name}"` };
    bloecke.forEach((id, i) => { termine[id] = daten[daten.length === 1 ? 0 : i]; });
  }
  return { termine };
}

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONATSNAME = new RegExp(`(\\d{1,2})\\.\\s*(${MONATE.join('|')})`, 'g');

// Zeilen ohne Bezeichnung, "22. & 23. Januar 2027": die Daten gehen der Reihe nach auf die Blöcke in folge
function folgeAus(zeilen, folge) {
  const daten = zeilen.flatMap(z => {
    // "22. & 23. Januar": der erste Tag erbt den Monat des zweiten
    const voll = z.replace(new RegExp(`(\\d{1,2})\\.\\s*&\\s*(\\d{1,2}\\.\\s*(${MONATE.join('|')}))`, 'g'), '$1. $3 & $2');
    return datenDer(voll.replace(MONATSNAME, (_, t, m) => `${t}.${MONATE.indexOf(m) + 1}.`).replace(/\.\s+(\d{4})/g, '.$1'));
  });
  if (!daten.length) return { fehler: 'kein Termin gefunden' };
  if (daten.includes(null)) return { fehler: 'Datum nicht lesbar' };
  if (daten.length !== folge.length) return { fehler: `${daten.length} Daten statt ${folge.length}` };
  return { termine: Object.fromEntries(folge.map((id, i) => [id, daten[i]])) };
}

// Seiten ohne Kursnummer: jeder Buchen-Knopf schließt einen Termin ab, mit kopf zählt erst ab der Überschrift
function ohneNummern({ zeilen, skus }, zuordnung, badges, { kopf, folge }) {
  const kurse = [], fehler = [], start = kopf && new RegExp(kopf);
  let offen = start ? null : [], koepfe = 0, marken = 0;
  for (const zeile of zeilen) {
    const artikel = zeile.match(/^##(\d+)##$/)?.[1];
    if (start?.test(zeile)) { koepfe++; offen = []; }
    else if (artikel) {
      marken++;
      if (!offen) continue;
      const r = folge ? folgeAus(offen, folge) : termineAus(offen, zuordnung);
      if (r.fehler) fehler.push(`Termin ${marken}: ${r.fehler}`);
      else {
        const eigene = badges.filter(b => offen.includes(b));
        kurse.push({ artikel, sku: skus[artikel], ...(eigene.length && { badges: eigene }), termine: r.termine });
      }
      offen = start ? null : [];
    } else offen?.push(zeile);
  }
  if (start && offen) fehler.push('Überschrift ohne Buchen-Knopf: kein Buchen-Knopf');
  if (start && koepfe !== marken) fehler.push(`${koepfe} Überschriften, aber ${marken} Buchen-Knöpfe`);
  if (!marken) fehler.push('Keine Kurse auf der Seite gefunden');
  return { kurse, fehler };
}

function mitNummern({ zeilen, skus }, zuordnung, badges) {
  const kurse = [], fehler = [];
  let offen = null, marken = 0, nummern = 0;
  for (const zeile of zeilen) {
    const nr = zeile.match(/Kursnummer\s*(\d+)/)?.[1];
    const artikel = zeile.match(/^##(\d+)##$/)?.[1];
    if (nr) {
      nummern++;
      if (offen) fehler.push(`Kurs ${offen.nr}: kein Buchen-Knopf`);
      offen = { nr: Number(nr), zeilen: [] };
    } else if (artikel) {
      marken++;
      if (!offen) continue;
      const r = termineAus(offen.zeilen, zuordnung);
      if (r.fehler) fehler.push(`Kurs ${offen.nr}: ${r.fehler}`);
      else {
        const eigene = badges.filter(b => offen.zeilen.includes(b));
        kurse.push({ nr: offen.nr, artikel, sku: skus[artikel], ...(eigene.length && { badges: eigene }), termine: r.termine });
      }
      offen = null;
    } else offen?.zeilen.push(zeile);
  }
  if (offen) fehler.push(`Kurs ${offen.nr}: kein Buchen-Knopf`);
  if (nummern !== marken) fehler.push(`${nummern} Kursnummern, aber ${marken} Buchen-Knöpfe`);
  if (!nummern && !marken) fehler.push('Keine Kurse auf der Seite gefunden');
  return { kurse, fehler };
}

// Seiten ohne eigene Termine: je Kursnummer muss "siehe <ziel>" dastehen
export function parseVerweise(html, ziel) {
  const teile = zeilenVon(html).zeilen.join(' ').split(/Kursnummer\s*(\d+)/);
  const nummern = [], fehler = [];
  for (let i = 1; i < teile.length; i += 2) {
    const nr = Number(teile[i]);
    if (teile[i + 1].includes(`siehe ${ziel}`)) nummern.push(nr);
    else fehler.push(`Kurs ${nr}: "siehe ${ziel}" fehlt`);
  }
  // ein anders beschrifteter Kurs ("Kurstermin 2") darf nicht still im vorigen verschwinden
  const anzahl = (teile.length - 1) / 2, verweise = teile.join(' ').split(`siehe ${ziel}`).length - 1;
  if (anzahl !== verweise) fehler.push(`${anzahl} Kursnummern, aber ${verweise} Verweise`);
  for (const nr of new Set(nummern.filter((nr, i) => nummern.indexOf(nr) !== i))) fehler.push(`Kurs ${nr} doppelt`);
  if (!anzahl) fehler.push('Keine Kurse auf der Seite gefunden');
  return { nummern, fehler };
}

export function parseKurse(html, zuordnung = {}, badges = [], optionen = {}) {
  const seite = zeilenVon(html);
  const { kurse, fehler } = optionen.ohneNummer ? ohneNummern(seite, zuordnung, badges, optionen) : mitNummern(seite, zuordnung, badges);
  // auch: ein Abschnitt ohne eigene Zeile auf der Seite übernimmt das Datum eines anderen
  for (const [id, von] of Object.entries(optionen.auch ?? {})) for (const k of kurse) if (k.termine[von]) k.termine[id] = k.termine[von];
  // Typ, Jahr und Artikel erkennen den Kurs wieder, die Kombination muss eindeutig sein
  const schluessel = kurse.map(k => `${k.artikel} (${Object.values(k.termine).sort()[0].slice(0, 4)})`);
  for (const s of new Set(schluessel.filter((s, i) => schluessel.indexOf(s) !== i))) fehler.push(`Artikel ${s} doppelt`);
  return { kurse, fehler };
}
