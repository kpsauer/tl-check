// Ein Kurs: Als Nächstes, alle Teile, Kurs-Infos, CMAS, Abweichungen
import { esc, nav, zahl, chevron } from '../ui/html.js';
import { beiEsc } from '../ui/blatt.js';
import { datumsBlatt } from '../ui/datumsrad.js';
import { frage, melde } from '../ui/popup.js';
import { editor } from '../ui/editor.js';
import { icon } from '../icons.js';
import { leer } from '../ui/leer.js';
import { kurz } from '../datum.js';
import { verschiebeTheorie, startDatum } from '../termine.js';
import { bloeckeVon, stand, fortschritt, naechsterTeil, setzeHaken, alleHaken, setzeDatum, kursName, speichereBearbeitung, komplett, folgeSatz, abdruckListe, badgesVon, eigeneBadges, BADGES } from '../kurs.js';
import { abweichungen, warnungen, ignoriere, uebernimm, setzeZurueck, weichtAb } from '../abweichung.js';
import { loescheKurs, rolleVon, setzeDabei, setzeRolle } from '../zustand.js';
import { darfAustragen } from '../ui/austragen.js';
import { kopieVorher } from './einstellungen.js';

export function zeige(host, ctx, { id }) {
  const kurs = () => ctx.zustand.kurse.find(k => k.id === id);
  if (!kurs()) { location.replace('#/kurse'); return; }
  const typ = () => ctx.zustand.typen.find(t => t.id === kurs().typ);
  host.innerHTML = `${nav({ zurueck: { href: '#/kurse', text: 'Kurse' } })}
    <div class="kopf"><h1></h1><button type="button" class="kopfknopf" id="edit">Bearbeiten</button></div>
    <div class="badges" id="badges"></div>
    <div class="leiste" id="leiste" hidden><button type="button" class="btn leise" id="abbrechen">Abbrechen</button><button type="button" class="btn" id="sichern">Speichern</button></div>
    <div id="abweichung"></div>
    <div class="karte" id="titelkarte" hidden>
      <label class="titelfeld" id="nrfeld"><span>Nummer</span><input type="text" inputmode="numeric" maxlength="4" id="nr"></label>
      <label class="titelfeld"><span>Zusatz</span><input type="text" maxlength="30" id="zusatz"></label>
      <div id="badgefeld"><span class="klein">Badges</span><div class="pillen wahlpillen" id="badgewahl"></div><div class="klein" id="badgehilfe"></div></div>
    </div>
    <div id="editor" hidden></div>
    <div id="ansicht">
      <div class="karte hinweis" id="fehlt" hidden>Dieser Kurs steht nicht mehr auf der Webseite.</div>
      <div class="karte" id="rolle">
        <label class="dabei"><span>Ich bin dabei</span><input type="checkbox" class="schalter klein-s" id="dabei"></label>
        <div class="wahl segmente" role="radiogroup" aria-label="Rolle">${[['tl', 'TL'], ['assistenz', 'Assistenz']].map(([w, n]) => `<label><input type="radio" name="rolle" value="${w}"><span>${n}</span></label>`).join('')}</div>
      </div>
      <div id="naechst"></div>
      <h2>Alle Abschnitte</h2>
      <div id="teile"></div>
      <p class="klein" id="listenstand"></p>
      <h2>Kurs</h2>
      <details class="karte" id="info"><summary>${chevron()}<span class="t">Kurs-Infos</span></summary><p class="klein" style="white-space:pre-line"></p></details>
      <button type="button" class="btn gefahr" id="loeschen">Kurs löschen</button>
    </div>`;
  const q = s => host.querySelector(s);
  const offen = new Set(); // aufgeklappte Teile

  // fn bekommt Kurs und Typ und liefert den neuen Kurs
  const aendere = fn => ctx.aendere(z => {
    const i = z.kurse.findIndex(k => k.id === id);
    z.kurse[i] = fn(z.kurse[i], z.typen.find(t => t.id === z.kurse[i].typ));
  });
  const ersetze = (k, t) => ctx.aendere(z => {
    z.kurse[z.kurse.findIndex(x => x.id === id)] = k;
    if (t) z.typen[z.typen.findIndex(x => x.id === t.id)] = t;
  });

  const status = (k, b) => { const [ok, alle] = stand(k, b); return alle && ok === alle ? 'voll' : ok ? 'teil' : 'offen'; };
  const chip = (k, b) => zahl(stand(k, b).join('/'), status(k, b));
  const alleBox = (k, b) => `<input type="checkbox" class="alle" data-alle="${esc(b.id)}" ${status(k, b) === 'voll' ? 'checked' : ''} aria-label="Alle abhaken" title="Alle abhaken">`;
  const punkte = (k, b) => b.punkte.map(p => `<label class="punkt"><input type="checkbox" data-t="${esc(b.id)}" data-i="${esc(p.id)}" ${k.haken[b.id]?.[p.id] ? 'checked' : ''}><span class="t">${esc(p.text)}</span></label>`).join('');
  const quelle = k => k.herkunft === 'manuell' ? 'geplant' : 'Webseite';
  const wann = (k, b) => {
    if (!b.datum) return '';
    const web = k.vonHand[b.id] && k.web[b.id] ? `<span class="webwert">${quelle(k)}: ${kurz(k.web[b.id])}</span>` : '';
    return `<button type="button" class="datumchip" data-datum="${esc(b.id)}">${k.d[b.id] ? kurz(k.d[b.id]) : 'Datum wählen'}</button>${web}`;
  };
  const gruen = `<span class="haken">${icon('haken', 18)}</span> `;

  function zeigeAbweichung(k, t) {
    const w = warnungen(k, t), ign = abweichungen(k, t).length - w.length;
    q('#abweichung').innerHTML = w.length
      ? `<div class="karte warnkarte"><b>${icon('warnung')} Weicht von der Vorlage ab</b><ul>${w.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul><div class="drei"><button type="button" class="btn leise" data-a="reset">Zurücksetzen</button><button type="button" class="btn leise" data-a="ignorieren">Ignorieren</button><button type="button" class="btn" data-a="uebernehmen">Übernehmen</button></div></div>`
      : ign ? `<div class="karte"><div class="klein">${ign} ${ign === 1 ? 'Abweichung' : 'Abweichungen'} bewusst ignoriert.</div><div class="zwei"><button type="button" class="btn leise" data-a="reset">Zurücksetzen</button><button type="button" class="btn leise" data-a="warnen">Ignorieren aufheben</button></div></div>`
      : weichtAb(k, t) ? `<div class="karte"><div class="klein">Die Vorlage ist inzwischen anders als die Liste dieses Kurses.</div><button type="button" class="btn leise" data-a="reset">Zurücksetzen</button></div>` : '';
  }

  function zeichne() {
    const k = kurs(), t = typ(), bloecke = bloeckeVon(k, t);
    q('h1').textContent = kursName(k, t);
    q('#fehlt').hidden = !k.fehltAufSeite;
    q('#badges').innerHTML = badgesVon(k).map(b => `<span class="pill">${esc(b.name)}</span>`).join('');
    q('#info').hidden = !(t.info.an && t.info.text);
    q('#info p').textContent = t.info.text;
    q('#dabei').checked = !!k.tl;
    q('#rolle .segmente').hidden = !k.tl;
    host.querySelectorAll('[name="rolle"]').forEach(r => r.checked = r.value === rolleVon(ctx.zustand, k));
    const { teil, aeltere } = naechsterTeil(k, t, ctx.heute()), [ok, alle] = fortschritt(k, t);
    const balken = `<div class="balken ${komplett(ok, alle) ? 'komplett' : ''}"><i style="width:${alle ? 100 * ok / alle : 0}%"></i></div><div class="klein" style="margin-top:4px">Kurs: ${ok} von ${alle}</div>`;
    q('#naechst').innerHTML = teil
      ? `<div class="karte block ${status(k, teil)}"><span class="pill">Als Nächstes</span>${balken}<div class="teilkopf"><h3 class="titel t">${esc(teil.titel)}</h3>${chip(k, teil)}${alleBox(k, teil)}</div><div>${wann(k, teil)}</div>${punkte(k, teil)}${aeltere.map(b => { const [o, a] = stand(k, b); return `<button type="button" class="frueher" data-zeige="${esc(b.id)}"><span class="t">Noch offen von früher: ${esc(b.titel)}</span>${zahl(a - o)}</button>`; }).join('')}</div>`
      : alle ? `<div class="karte block voll">${gruen}Kurs komplett abgehakt${balken}</div>`
      : leer({ icon: 'klemmbrett', titel: 'Noch keine Punkte', knopf: 'Punkte anlegen', text: k.eigen ? 'Die Liste dieses Kurses ist leer.' : `Für ${t.name} ist die Vorlage noch leer.` });
    q('#teile').innerHTML = bloecke.map(b => `<details class="karte block ${status(k, b)}" data-id="${esc(b.id)}" ${offen.has(b.id) ? 'open' : ''}><summary>${chevron()}<span class="titel${b.datum ? '' : ' t'}">${status(k, b) === 'voll' ? gruen : ''}${esc(b.titel)}<br>${wann(k, b)}</span>${chip(k, b)}${alleBox(k, b)}</summary>${punkte(k, b)}</details>`).join('');
    host.querySelectorAll('.alle').forEach(c => c.indeterminate = status(k, bloecke.find(b => b.id === c.dataset.alle)) === 'teil');
    host.querySelectorAll('#teile details').forEach(el => el.ontoggle = () => el.open ? offen.add(el.dataset.id) : offen.delete(el.dataset.id));
    q('#listenstand').textContent = k.eigen ? 'Eigene Liste dieses Kurses.' : 'Folgt noch der Vorlage (kein Haken, keine eigene Änderung).';
    zeigeAbweichung(k, t);
  }

  async function aendereDatum(blockId) {
    const k = kurs(), titel = bloeckeVon(k, typ()).find(b => b.id === blockId).titel;
    const alt = k.d[blockId] || '', web = k.web[blockId];
    const neu = await datumsBlatt(titel, alt || startDatum(k.typ, bloeckeVon(k, typ()), k.d, ctx.zustand.einstellungen, blockId), k.vonHand[blockId] && web ? { text: `Zurück auf ${kurz(web)} (${quelle(k)})`, wert: web } : null);
    if (!neu || neu === alt) return;
    const andere = blockId === 'theorie' ? verschiebeTheorie(k, neu, ctx.zustand.einstellungen) : [];
    aendere(x => setzeDatum(x, blockId, neu));
    zeichne();
    const titelVon = bid => bloeckeVon(k, typ()).find(b => b.id === bid)?.titel;
    const sichtbar = andere.filter(a => titelVon(a.blockId));
    if (sichtbar.length && await frage('Andere Termine verschieben?', sichtbar.map(a => `${titelVon(a.blockId)}: ${kurz(a.alt)} wird ${kurz(a.neu)}`).join('\n'), { nein: 'Nur Theorie', ok: 'Alle verschieben' })) {
      aendere(x => sichtbar.reduce((y, a) => setzeDatum(y, a.blockId, a.neu), x));
      zeichne();
    }
  }

  // ---- Bearbeiten ----
  let entwurf = null, grund = null, start = '', titelStart = null, listeStart = '';
  let wahl = { badges: [], cmas: false };
  const titel = () => ({ nr: q('#nr').value, zusatz: q('#zusatz').value, badges: [...wahl.badges], cmas: wahl.cmas });
  // Ferienkurs und CMAS gibt es beim OWD, was von der Seite kommt, ist fest
  function zeigeBadgewahl() {
    const k = kurs(), seite = k.webBadges ?? [], owd = k.typ === 'owd';
    const namen = [...new Set([...seite, ...(owd ? BADGES : []), ...wahl.badges])];
    const pille = (name, an, fest) => `<button type="button" data-badge="${esc(name)}" class="${an ? 'an' : ''} ${fest ? 'fest' : ''}" aria-pressed="${an}" ${fest ? 'disabled' : ''}>${fest ? icon('schloss', 13) : ''}${esc(name)}</button>`;
    q('#badgewahl').innerHTML = namen.map(n => pille(n, seite.includes(n) || wahl.badges.includes(n), seite.includes(n))).join('')
      + (owd ? pille('CMAS 1*', wahl.cmas, false) : '');
    q('#badgehilfe').innerHTML = [seite.length ? `${icon('schloss', 13)} kommt von der Webseite` : '', owd ? 'CMAS 1*: 3. Tauchgang am letzten Tag, plus ABC' : ''].filter(Boolean).join('<br>');
    q('#badgefeld').hidden = !q('#badgewahl').children.length;
  }
  q('#badgewahl').onclick = e => {
    const n = e.target.closest('[data-badge]')?.dataset.badge;
    if (!n) return;
    if (n === 'CMAS 1*') wahl.cmas = !wahl.cmas;
    else wahl.badges = wahl.badges.includes(n) ? wahl.badges.filter(x => x !== n) : [...wahl.badges, n];
    zeigeBadgewahl();
  };
  const titelNeu = () => JSON.stringify(titel()) !== JSON.stringify(titelStart);
  const vorher = () => JSON.stringify([kurs().eigen?.bloecke ?? typ().bloecke, typ().bloecke]);
  const geaendert = () => !!entwurf && (titelNeu() || JSON.stringify([entwurf, grund]) !== vorher());
  const verwerfen = async () => !geaendert() || await frage('Änderungen verwerfen?', 'Deine Änderungen an diesem Kurs gehen verloren.');
  function modus(an) {
    q('#editor').hidden = q('#titelkarte').hidden = !an;
    q('#leiste').hidden = !an;
    q('#ansicht').hidden = q('#abweichung').hidden = q('#edit').hidden = q('#badges').hidden = an;
    if (!an) { entwurf = grund = null; ctx.verlassenErlaubt(null); zeichne(); }
  }
  async function abbrechen() {
    if (await verwerfen()) modus(false); else beiEsc(escEdit);
  }
  const escEdit = () => { if (!entwurf) return false; abbrechen(); return true; };
  q('#edit').onclick = () => {
    entwurf = structuredClone(kurs().eigen?.bloecke ?? typ().bloecke);
    grund = structuredClone(typ().bloecke);
    start = abdruckListe(typ());
    q('#nrfeld').hidden = kurs().herkunft !== 'manuell';
    q('#nr').value = kurs().nr;
    q('#zusatz').value = kurs().zusatz ?? '';
    wahl = { badges: [...eigeneBadges(kurs())], cmas: kurs().cmas };
    zeigeBadgewahl();
    titelStart = titel();
    listeStart = JSON.stringify([entwurf, grund]);
    editor(q('#editor'), () => entwurf, () => {}, { grund: () => grund });
    modus(true); beiEsc(escEdit); ctx.verlassenErlaubt(verwerfen, geaendert);
  };
  q('#abbrechen').onclick = abbrechen;
  // Rückfrage, bevor sich die Grundliste ändert
  const darfGrundliste = (kopf = '') => frage('Vorlage ändern?',
    `${kopf}Die Vorlage ${typ().name} wird überschrieben. ${folgeSatz(ctx.zustand.kurse.filter(k => k.id !== id), kurs().typ)}`, { ok: 'Ändern' });
  q('#sichern').onclick = async () => {
    const fremd = () => abdruckListe(typ()) !== start;
    const stopp = () => melde('Nicht gespeichert', 'Die Vorlage wurde inzwischen in einem anderen Fenster geändert. Brich ab und bearbeite den Kurs neu.');
    // wer nur Nummer oder Zusatz ändert, berührt die Vorlage nicht
    const listeNeu = JSON.stringify([entwurf, grund]) !== listeStart;
    if (listeNeu && fremd()) return stopp();
    const bereite = () => speichereBearbeitung({ kurse: ctx.zustand.kurse, kurs: kurs(), typ: typ(), entwurf, grund, listeStart, titel: titel(), titelStart });
    const abgelehnt = x => melde('Nicht gespeichert', x.grund === 'doppelt'
      ? 'Diese Nummer hat schon ein manueller Kurs dieses Typs.' : 'Die Nummer muss eine ganze Zahl ab 1 sein.');
    let r = bereite();
    if (!r.ok) return abgelehnt(r);
    if (JSON.stringify(r.typ.bloecke) !== JSON.stringify(typ().bloecke) && !await darfGrundliste()) return;
    if (listeNeu && fremd()) return stopp();
    // während der Rückfrage kann ein anderes Fenster die Nummer vergeben haben
    r = bereite();
    if (!r.ok) return abgelehnt(r);
    ersetze(r.kurs, listeNeu ? r.typ : null);
    modus(false);
  };

  q('#abweichung').onclick = async e => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'reset') {
      if (!await frage('Auf Vorlage zurücksetzen?', 'Der Kurs bekommt den aktuellen Stand der Vorlage. Haken an gleichen Punkten bleiben.')) return;
      aendere(setzeZurueck);
    }
    if (a === 'ignorieren') aendere(ignoriere);
    if (a === 'warnen') aendere(k => ({ ...k, ignoriert: [] }));
    if (a === 'uebernehmen') {
      const r = uebernimm(kurs(), typ());
      if (!await darfGrundliste(warnungen(kurs(), typ()).map(x => x.text).join('\n') + '\n\n')) return;
      ersetze(r.kurs, r.typ);
    }
    zeichne();
  };
  q('#ansicht').addEventListener('click', e => {
    const d = e.target.closest('[data-datum]'), z = e.target.closest('[data-zeige]');
    if (d) { e.preventDefault(); aendereDatum(d.dataset.datum); } // Karte soll nicht auf- oder zuklappen
    if (e.target.closest('[data-tun]')) q('#edit').click();
    if (z) {
      offen.add(z.dataset.zeige); zeichne();
      host.querySelector(`#teile [data-id="${CSS.escape(z.dataset.zeige)}"]`).scrollIntoView({ block: 'center' });
    }
  });
  q('#ansicht').addEventListener('change', async e => {
    const el = e.target;
    // in einem anderen Fenster gelöscht, auch während einer Rückfrage
    const weg = () => !kurs() && (location.replace('#/kurse'), true);
    if (weg()) return;
    if (el.id === 'dabei') {
      const ok = el.checked || await darfAustragen(ctx.zustand, id);
      if (weg()) return;
      if (ok) aendere(k => setzeDabei(k, el.checked));
    } else if (el.name === 'rolle') aendere(k => setzeRolle(k, el.value));
    else if (el.dataset.alle) {
      const bid = el.dataset.alle, an = el.checked;
      const titel = bloeckeVon(kurs(), typ()).find(b => b.id === bid).titel;
      const ok = an || await frage('Haken entfernen?', `Alle Haken in "${titel}" werden entfernt.`);
      if (weg()) return;
      if (ok) aendere((k, t) => alleHaken(k, t, bid, an));
    } else if (el.dataset.t) aendere((k, t) => setzeHaken(k, t, el.dataset.t, el.dataset.i, el.checked));
    else return;
    zeichne();
  });
  q('#loeschen').onclick = async () => {
    if (!await frage('Kurs löschen?', `${kursName(kurs(), typ())} mit allen Haken wird gelöscht.`, { ok: 'Löschen' })) return;
    if (!await kopieVorher(ctx, 'vor Löschen', 'Löschen abgebrochen')) return;
    await ctx.aendere(z => loescheKurs(z, id));
    location.hash = '#/kurse';
  };
  zeichne();
}
