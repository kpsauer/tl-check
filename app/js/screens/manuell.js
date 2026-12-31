// Kurs von Hand anlegen
import { nav } from '../ui/html.js';
import { datumsPicker } from '../ui/datumsrad.js';
import { typwahl } from '../ui/typwahl.js';
import { frage, melde } from '../ui/popup.js';
import { kurz } from '../datum.js';
import { vorschlag, verschiebeTheorie, startDatum } from '../termine.js';
import { neuerKurs, naechsteNr, aendereTitel, kursJahr, filterNach, istMittwoch } from '../kurs.js';
import { statusVon } from '../zustand.js';

const ARTEN = { sommer: 'Sommer: Pool am Mittwoch.', winter: 'Winter: Pool am Freitag.', ferien: 'Ferienkurs: Theorie und Pool am selben Tag.' };

export function zeige(host, ctx) {
  host.innerHTML = `${nav({ zurueck: { href: '#/kurse', text: 'Kurse' } })}
    <div class="kopf"><h1>Neuer Kurs</h1></div>
    <div id="typ"></div>
    <div class="karte">
      <label class="titelfeld"><span>Nummer</span><input type="text" inputmode="numeric" maxlength="4" id="nr"></label>
      <label class="titelfeld"><span>Zusatz</span><input type="text" maxlength="30" id="zusatz"></label>
    </div>
    <div class="karte" id="termine"></div>
    <div class="karte hinweis" id="warn" hidden>Achtung: Ein Praxistermin liegt vor der Theorie.</div>
    <div class="karte" id="badgekarte"><span class="klein">Badges</span>
      <div class="pillen wahlpillen"><button type="button" id="ferien">Ferienkurs</button><button type="button" id="cmas">CMAS 1*</button></div>
      <div class="klein">CMAS 1*: 3. Tauchgang am letzten Tag, plus ABC</div></div>
    <button type="button" class="btn" id="ok">Kurs anlegen</button>`;
  const q = s => host.querySelector(s);
  const hat = (t, s) => statusVon(ctx.zustand, t.id) === s, { typen } = ctx.zustand;
  const start = typen.find(t => t.id === 'owd' && hat(t, 'abnahme'))
    ?? typen.find(t => hat(t, 'abnahme')) ?? typen.find(t => hat(t, 'assistenz')) ?? typen[0];
  let typ, d, hand, vorbelegt;
  // die Vorauswahl folgt dem Theoriedatum, bis die Pille angetippt wurde
  let ferien = null, cmas = false;
  const istFerien = () => ferien ?? istMittwoch(d.theorie);
  function zeigeBadges() {
    for (const [id, an] of [['ferien', istFerien()], ['cmas', cmas]]) {
      q('#' + id).classList.toggle('an', an);
      q('#' + id).setAttribute('aria-pressed', an);
    }
  }
  q('#ferien').onclick = () => { ferien = !istFerien(); zeigeBadges(); };
  q('#cmas').onclick = () => { cmas = !cmas; zeigeBadges(); };

  function neu(id) {
    typ = ctx.zustand.typen.find(t => t.id === id);
    d = {}; hand = false; // hand: andere Termine selbst angepasst
    q('#nr').value = vorbelegt = String(naechsteNr(ctx.zustand.kurse, typ.id, 'manuell'));
    q('#warn').hidden = true;
    q('#badgekarte').hidden = typ.id !== 'owd';
    ferien = null; cmas = false;
    zeigeBadges();
    termine();
  }

  function termine() {
    const bloecke = typ.bloecke.filter(b => b.datum && !b.option), picker = {};
    const feld = q('#termine');
    feld.hidden = !bloecke.length;
    feld.innerHTML = bloecke.map(() => '<div></div>').join('') + '<div class="klein info"></div>';
    bloecke.forEach((b, i) => {
      const el = feld.children[i];
      el.dataset.label = b.titel;
      picker[b.id] = datumsPicker(el, d[b.id], async wert => {
        const alt = d[b.id];
        d[b.id] = wert;
        if (b.id === 'theorie' && typ.id === 'owd') await belege(picker, wert, alt);
        else if (b.id !== 'theorie') hand = true;
        zeigeBadges();
        q('#warn').hidden = !(d.theorie && Object.values(d).some(x => x && x < d.theorie));
      }, { start: () => startDatum(typ.id, bloecke, d, ctx.zustand.einstellungen, b.id) });
    });
  }

  async function belege(picker, theorie, alt) {
    const muster = vorschlag(theorie, ctx.zustand.einstellungen);
    if (hand && !await frage('Termine mitverschieben?', 'Du hast Termine angepasst. OK verschiebt die anderen Termine mit.')) return;
    // ohne Muster wandern schon gewählte Termine um gleich viele Tage
    const neue = muster ? Object.entries(muster.termine)
      : verschiebeTheorie({ typ: typ.id, d: { ...d, theorie: alt } }, theorie, ctx.zustand.einstellungen).map(a => [a.blockId, a.neu]);
    for (const [id, wert] of neue) if (picker[id]) { d[id] = wert; picker[id].set(wert); }
    q('.info').textContent = muster ? ARTEN[muster.art] : `Kein Muster für diesen Wochentag, bitte Termine prüfen (Theorie ${kurz(theorie)}).`;
    hand = false;
  }

  typwahl(q('#typ'), { typen: () => ctx.zustand.typen, status: id => statusVon(ctx.zustand, id), wert: start.id, waehle: neu });
  neu(start.id);

  q('#ok').onclick = async () => {
    // ein anderes Fenster kann den Typ inzwischen entfernt haben
    if (!ctx.zustand.typen.some(t => t.id === typ.id)) {
      await melde('Kurstyp fehlt', 'Diesen Kurstyp gibt es nicht mehr. Bitte wähle neu.');
      return ctx.neuLaden();
    }
    if (q('.raeder.offen')) return melde('Datum noch offen', 'Bitte das Datum erst mit OK bestätigen oder abbrechen.');
    if (typ.bloecke.some(b => b.datum && !b.option) && !Object.values(d).some(Boolean)) return melde('Datum fehlt', 'Bitte mindestens einen Termin wählen.');
    const roh = neuerKurs(typ, { nr: naechsteNr(ctx.zustand.kurse, typ.id, 'manuell'), herkunft: 'manuell', d, tl: true });
    // eine unberührte Vorbelegung nimmt die jetzt freie Nummer, auch wenn inzwischen ein Kurs dazukam
    const nr = q('#nr').value.trim() === vorbelegt ? String(roh.nr) : q('#nr').value;
    const r = aendereTitel([...ctx.zustand.kurse, roh], roh.id, { nr, zusatz: q('#zusatz').value });
    if (!r.ok) return melde('Nicht angelegt', r.grund === 'doppelt'
      ? 'Diese Nummer hat schon ein manueller Kurs dieses Typs.' : 'Die Nummer muss eine ganze Zahl ab 1 sein.');
    const kurs = r.kurs;
    kurs.cmas = typ.id === 'owd' && cmas;
    kurs.badges = typ.id === 'owd' && istFerien() ? ['Ferienkurs'] : [];
    ctx.aendere(z => {
      z.kurse.push(kurs);
      z.einstellungen.filter = filterNach(z.einstellungen.filter, kurs.typ);
      z.einstellungen.jahr = kursJahr(kurs, ctx.heute());
      z.einstellungen.jahrIm = Number(ctx.heute().slice(0, 4));
    });
    location.hash = '#/kurse';
  };
}
