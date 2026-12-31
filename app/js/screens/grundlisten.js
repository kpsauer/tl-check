// Grundlisten je Kurstyp ansehen und bearbeiten
import { esc, nav, PFAD_EINSTELLUNGEN, zahl, chevron } from '../ui/html.js';
import { beiEsc } from '../ui/blatt.js';
import { frage, melde, gruppenWahl } from '../ui/popup.js';
import { typwahl } from '../ui/typwahl.js';
import { editor } from '../ui/editor.js';
import { neuerTyp, folgeSatz, abdruckListe, nurGruppe } from '../kurs.js';
import { statusVon, loeschStand, loescheTyp } from '../zustand.js';
import { kopieVorher } from './einstellungen.js';
import { leer } from '../ui/leer.js';
import { abgleichKarte, aenderungsKarte } from '../ui/abgleichkarte.js';

export function zeige(host, ctx) {
  host.innerHTML = `${nav({ zurueck: PFAD_EINSTELLUNGEN })}
    <div class="kopf"><h1>Vorlagen</h1><button type="button" class="kopfknopf" id="edit">Bearbeiten</button></div>
    <div id="abgleich"></div>
    <div id="typ"></div>
    <div class="karte" id="gruppekarte" hidden>${gruppenWahl('gruppe')}</div>
    <div class="leiste" id="leiste" hidden><button type="button" class="btn leise" id="abbrechen">Abbrechen</button><button type="button" class="btn" id="sichern">Speichern</button></div>
    <p class="klein">Gilt für Kurse ohne Haken und ohne eigene Änderung. Die anderen behalten ihre Liste.</p>
    <div id="liste"></div>
    <div class="karte" id="infokarte"></div>
    <div id="aenderungen"></div>
    <button type="button" class="btn gefahr" id="typweg" hidden>Kurstyp löschen</button>`;
  const q = s => host.querySelector(s);
  const sichtbar = ctx.zustand.typen.filter(t => statusVon(ctx.zustand, t.id) !== 'aus');
  let typId = (sichtbar.find(t => t.id === 'owd') ?? sichtbar[0] ?? ctx.zustand.typen[0]).id, entwurf = null, start = '';
  const aktuell = () => ctx.zustand.typen.find(t => t.id === typId);
  const geaendert = () => !!entwurf && abdruckListe(entwurf) !== start;
  const verwerfen = async () => !geaendert() || await frage('Änderungen verwerfen?', 'Deine Änderungen an diesem Kurstyp gehen verloren.');

  const abgleich = abgleichKarte(q('#abgleich'), ctx), aenderungen = aenderungsKarte(q('#aenderungen'), ctx);

  function zeichne() {
    const info = entwurf ? entwurf.info : aktuell().info, liste = q('#liste');
    q('#leiste').hidden = !entwurf;
    q('#edit').hidden = !!entwurf;
    q('#gruppekarte').hidden = !entwurf;
    q('#typweg').hidden = !entwurf || loeschStand(ctx.zustand, typId) === 'repo';
    if (entwurf) q(`#gruppekarte [value="${entwurf.gruppe}"]`).checked = true;
    // beim Bearbeiten ausgeblendet, sonst überschreibt "Speichern" das Ergebnis
    if (entwurf) q('#abgleich').hidden = q('#aenderungen').hidden = true;
    else { abgleich(); aenderungen(); }
    if (entwurf) editor(liste, () => entwurf.bloecke, () => {}, { datumSchalter: true });
    else {
      liste.onpointerdown = liste.onchange = null;
      const bloecke = aktuell().bloecke;
      // leere Blöcke bleiben unter dem Platzhalter sichtbar
      const hinweis = bloecke.some(b => b.punkte.length) ? '' : bloecke.length
        ? leer({ icon: 'blatt', titel: 'Noch keine Punkte', text: 'Die Vorlage ist noch leer.', knopf: 'Punkte anlegen' })
        : leer({ icon: 'blatt', titel: 'Noch keine Abschnitte', text: 'Ein Abschnitt ist ein Teil des Kurses, zum Beispiel Theorie oder Pool.', knopf: 'Abschnitt anlegen' });
      liste.onclick = e => { if (e.target.closest('[data-tun]')) q('#edit').click(); };
      liste.innerHTML = hinweis + bloecke.map(b => `<details class="karte"><summary>${chevron()}<span class="t">${esc(b.titel)}</span>${zahl(b.punkte.length)}</summary>${b.punkte.map(p => `<div class="zeile">${esc(p.text)}</div>`).join('') || '<p class="klein">Noch keine Punkte.</p>'}</details>`).join('');
    }
    q('#infokarte').innerHTML = entwurf
      ? `<label class="zeile"><span><b>Kurs-Infos anzeigen</b></span><input type="checkbox" class="schalter klein-s" id="infoan" ${info.an ? 'checked' : ''}></label><textarea id="infotext" rows="5" placeholder="Grenzen, Briefing, Merkpunkte">${esc(info.text)}</textarea>`
      : `<b>Kurs-Infos</b> <span class="klein">${info.an ? 'eingeschaltet' : 'ausgeschaltet'}</span>${info.text ? `<p class="klein" style="white-space:pre-line">${esc(info.text)}</p>` : ''}`;
  }
  q('#infokarte').addEventListener('input', () => { if (entwurf) entwurf.info = { an: q('#infoan').checked, text: q('#infotext').value }; });

  q('#gruppekarte').onchange = e => { if (entwurf) entwurf.gruppe = e.target.value; };

  // ist der Typ inzwischen entfernt, wird der Screen neu aufgebaut
  const ende = () => { entwurf = null; ctx.verlassenErlaubt(null); if (aktuell()) zeichne(); else ctx.neuLaden(); };
  async function abbrechen() { if (await verwerfen()) ende(); else beiEsc(escEdit); }
  const escEdit = () => { if (!entwurf) return false; abbrechen(); return true; };
  q('#edit').onclick = () => {
    entwurf = structuredClone({ bloecke: aktuell().bloecke, info: aktuell().info, gruppe: aktuell().gruppe });
    start = abdruckListe(aktuell());
    zeichne(); beiEsc(escEdit); ctx.verlassenErlaubt(verwerfen, geaendert);
  };
  q('#abbrechen').onclick = abbrechen;
  q('#sichern').onclick = async () => {
    if (!geaendert()) return ende();
    const fremd = () => abdruckListe(aktuell()) !== start;
    const stopp = () => melde('Nicht gespeichert', 'Die Vorlage wurde inzwischen in einem anderen Fenster geändert. Brich ab und bearbeite sie neu.');
    if (fremd()) return stopp();
    if (!nurGruppe(entwurf, aktuell()) && !await frage('Vorlage ändern?', `Die Vorlage ${aktuell().name} wird überschrieben. ${folgeSatz(ctx.zustand.kurse, typId)} Kurs-Infos gelten für alle Kurse dieses Typs.`, { ok: 'Ändern' })) return;
    if (fremd()) return stopp();
    ctx.aendere(z => { Object.assign(z.typen.find(t => t.id === typId), entwurf); });
    ende();
  };

  q('#typweg').onclick = async () => {
    const nurOhneKurse = () => melde('Löschen nicht möglich', 'Lösche zuerst die Kurse.');
    // ein anderes Fenster kann den Typ schon gelöscht haben, dann baut ende() den Screen neu auf
    if (loeschStand(ctx.zustand, typId) === 'fehlt') return ende();
    if (loeschStand(ctx.zustand, typId) === 'kurse') return nurOhneKurse();
    if (!await frage('Kurstyp löschen?', `"${aktuell().name}" wird mit Vorlage und Kurs-Infos gelöscht.`, { ok: 'Löschen' })) return;
    if (!await kopieVorher(ctx, 'vor Löschen', 'Löschen abgebrochen')) return;
    // während der Rückfrage kann ein anderes Fenster einen Kurs angelegt haben
    if (loeschStand(ctx.zustand, typId) === 'fehlt') return ende();
    if (loeschStand(ctx.zustand, typId) !== 'ok') return nurOhneKurse();
    await ctx.aendere(z => { Object.assign(z, loescheTyp(z, typId)); });
    entwurf = null; ctx.verlassenErlaubt(null); ctx.neuLaden();
  };

  typwahl(q('#typ'), {
    typen: () => ctx.zustand.typen, status: id => statusVon(ctx.zustand, id), wert: typId,
    waehle: async id => {
      if (!await verwerfen()) return false;
      typId = id; ende();
    },
    neu: async (name, vorlageId, gruppe) => {
      // erst fragen, dann anlegen: sonst entsteht bei "Abbrechen" trotzdem ein Typ
      if (!await verwerfen()) return null;
      entwurf = null;
      const t = neuerTyp(name, ctx.zustand.typen.find(x => x.id === vorlageId), gruppe);
      ctx.aendere(z => { z.typen.push(t); });
      return t.id;
    },
  });
  zeichne();
}
