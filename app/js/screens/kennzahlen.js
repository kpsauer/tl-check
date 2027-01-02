// Seite "Kennzahlen": meine Kurse eines Jahres, darunter die Erfahrung über alle Jahre
import { esc, nav, chevron } from '../ui/html.js';
import { beiEsc } from '../ui/blatt.js';
import { icon } from '../icons.js';
import { leer } from '../ui/leer.js';
import { kurz, MONATE } from '../datum.js';
import { kursJahr, angezeigtesJahr, nurSichtbareTermine } from '../kurs.js';
import * as kz from '../kennzahlen.js';
import { beispiel, waehleJahr } from '../beispiel.js';
import { bogen, profilSvg, ringeHtml, kalenderHtml, zeitbandSvg, legende, fuelle } from '../ui/grafik.js';

const OFFEN = 'tlc-kz-offen';
const liesOffen = () => {
  try { return { saison: true, erfahrung: true, ...JSON.parse(localStorage.getItem(OFFEN)) }; } catch { return { saison: true, erfahrung: true }; }
};
const merkeOffen = offen => { try { localStorage.setItem(OFFEN, JSON.stringify(offen)); } catch {} };

const karte = (titel, inhalt) => `<div class="karte"><h4>${titel}</h4>${inhalt}</div>`;
const sektion = (id, titel, inhalt, offen) => `<details class="kz-sektion" data-s="${id}" ${offen[id] ? 'open' : ''}><summary>${chevron()}${titel}</summary>${inhalt}</details>`;

function naechsterKarte({ eintrag: e, tage }) {
  const ring = bogen([[e.ok / (e.alle || 1), 'var(--fg)', `abgehakt: ${e.ok}`]], { g: 130, sweep: 360, dicke: 12, mitte: `${e.ok}/${e.alle}`, unter: 'Punkte abgehakt' });
  return karte('Nächster Kurs', `<div class="kz-naechst">${ring}<div><b>${esc(e.titel)}</b><div class="klein">in ${tage === 1 ? '1 Tag' : `${tage} Tagen`}<br>ab ${kurz(e.von)}${e.von.slice(0, 4)}<br>${e.rolle === 'assistenz' ? 'Ich assistiere' : 'Ich bin TL'}</div></div></div>`);
}

const SYM = {
  offen: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
  frei: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  vielfalt: '<polygon points="12 3 21 8 12 13 3 8"/><polyline points="3 14 12 19 21 14"/>',
  monat: '<polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/>',
};
const zeile = (sym, titel, wert, text, klasse = '') => `<div class="kz-zeile ${klasse}"><span class="kz-sym"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SYM[sym]}</svg></span><div><b>${titel}</b><div class="klein">${text}</div></div><span class="kz-zahl">${wert}</span></div>`;

function zeilenKarte(liste, jahr, heute, alle) {
  const offen = kz.liegengeblieben(liste), top = kz.staerksterMonat(liste), frei = kz.freieWochenenden(liste, heute, alle);
  const zweite = jahr === Number(heute.slice(0, 4))
    ? zeile('frei', 'Freie Wochenenden', frei.anzahl, frei.bis ? `bis ${frei.bis.slice(8)}.${frei.bis.slice(5, 7)}.` : 'kein Kurs mehr geplant')
    : zeile('frei', 'Kurse', liste.length, 'in diesem Jahr');
  return `<div class="karte">${zeile('offen', 'Liegengeblieben', offen, 'offene Punkte aus vergangenen Kursen', offen ? 'warnt' : '')}${zweite}
    ${zeile('vielfalt', 'Vielfalt', kz.vielfalt(liste), 'Kurstypen in diesem Jahr')}
    ${zeile('monat', 'Stärkster Monat', top.monat === null ? 'keiner' : MONATE[top.monat], `${top.anzahl} ${top.anzahl === 1 ? 'Kursstart' : 'Kursstarts'}`)}</div>`;
}

const miniBogen = t => {
  const n = t.tl + t.assistenz, voll = Math.max(2, n);
  return bogen([[t.tl / voll, 'var(--kz-tl)', `TL: ${t.tl}`], [t.assistenz / voll, 'var(--kz-as)', `Assistenz: ${t.assistenz}`]], { g: 90, dicke: 9, mitte: n, klein: t.kurz });
};
const gitter = l => `<div class="kz-gitter">${l.map(miniBogen).join('')}</div>`;
export function typenKarte({ sofort, weitere }, alleAuf) {
  const erklaerung = `${legende([['TL', 'var(--kz-tl)'], ['Assistenz', 'var(--kz-as)']])}<div class="klein kz-mitte">Ziel: 2 Kurse je Typ</div>`;
  // ohne vergangenen Kurs erklärt die Legende nur die aufgeklappten Bögen
  const oben = sofort.length ? gitter(sofort) : leer({ icon: 'klemmbrett', titel: 'Noch keine Erfahrung', text: 'Nach deinem ersten Kurs siehst du hier die Bögen je Kurstyp.' });
  return karte('Je Kurstyp', `${oben}<div id="weitere" ${alleAuf ? '' : 'hidden'}>${gitter(weitere)}${sofort.length ? '' : erklaerung}</div>${sofort.length ? erklaerung : ''}
    ${weitere.length ? `<button type="button" class="kz-alle" data-n="${weitere.length}">${alleAuf ? 'Weniger anzeigen' : `Alle anzeigen (${weitere.length} weitere)`}</button>` : ''}`);
}

function passKarte({ voll, geplant }) {
  const stempel = kl => s => `<div><div class="kz-stempel ${kl}">${esc(s.kurz)}</div>${s.text}</div>`;
  return karte('Tauchlehrer-Tauchpass', voll.length || geplant.length
    ? `<div class="kz-pass">${voll.map(stempel('voll')).join('')}${geplant.map(stempel('plan')).join('')}</div><p class="klein">${voll.length} gestempelt, ${geplant.length} geplant</p>`
    : '<p class="klein">Dein erster Stempel kommt mit dem ersten Kurs.</p>');
}

export function zeige(host, ctx) {
  host.innerHTML = '<div class="kz"></div>';
  const wurzel = host.firstElementChild;
  // die Vorschau lebt nur hier: wer die Seite verlässt, beendet sie
  let termine = 'kalender', alleAuf = false, vorschau = false, vorschauJahr;

  const kurse = () => ctx.zustand.kurse.map(k => nurSichtbareTermine(k, ctx.zustand.typen.find(t => t.id === k.typ)));
  const demo = () => beispiel(ctx.heute(), ctx.zustand.typen);
  const jahre = () => [...new Set(vorschau ? demo().eintraege.map(e => e.jahr) : kurse().map(k => kursJahr(k, ctx.heute())))].sort();
  const jahr = () => vorschau ? vorschauJahr : angezeigtesJahr(kurse(), ctx.zustand.einstellungen, ctx.heute());

  function zeichne() {
    const daten = vorschau ? demo() : { heute: ctx.heute(), eintraege: kz.eintraege(ctx.zustand, ctx.heute()) };
    const { heute, eintraege: alle } = daten, j = jahr(), liste = kz.imJahr(alle, j);
    const wort = vorschau ? 'ausblenden' : 'ansehen';
    const auge = `<button type="button" class="rund" id="auge" data-an="${vorschau}" aria-label="Beispieldaten ${wort}" title="Beispieldaten ${wort}">${icon(vorschau ? 'augezu' : 'auge', 22)}</button>`;
    const naechster = j === Number(heute.slice(0, 4)) && kz.naechsterKurs(alle, heute), offen = liesOffen(), waehlbar = jahre().length > 1;
    const segment = (wert, name) => `<label><input type="radio" name="termine" value="${wert}" ${termine === wert ? 'checked' : ''}><span>${name}</span></label>`;
    wurzel.innerHTML = `${nav({ zurueck: { href: '#/kurse', text: 'Kurse' }, extra: auge })}
      <div class="kopf"><div class="titelzeile"><h1>Kennzahlen</h1><button type="button" class="jahr" ${waehlbar ? '' : 'disabled'}>${j}${waehlbar ? icon('runter', 16) : ''}</button></div></div>
      <div class="raeder" id="jahrrad"><div class="rad"></div></div>
      ${vorschau ? '<div class="kz-beispiel" role="status"><span><b>Beispieldaten</b><br>So sieht es mitten in der Saison aus</span><button type="button" id="beenden">Beenden</button></div>' : ''}
      ${naechster ? naechsterKarte(naechster) : ''}
      ${karte('Tiefenprofil', profilSvg(kz.profil(liste, j, heute)))}
      ${sektion('saison', `Saison ${j}`, karte('Erledigt', ringeHtml(kz.erledigt(liste)))
        + karte('Termine', `<div class="wahl segmente">${segment('kalender', 'Kalender')}${segment('band', 'Zeitband')}</div>
          <div data-termine="kalender" ${termine === 'kalender' ? '' : 'hidden'}>${kalenderHtml(alle, j, heute)}</div>
          <div data-termine="band" ${termine === 'band' ? '' : 'hidden'}>${zeitbandSvg(liste, j, heute)}</div><div class="klein kz-mitte">umrandet = kommt noch</div>`)
        + zeilenKarte(liste, j, heute, alle), offen)}
      ${sektion('erfahrung', 'Erfahrung, alle Jahre', typenKarte(kz.jeTyp(alle, ctx.zustand), alleAuf) + passKarte(kz.stempel(alle)), offen)}`;
    fuelle(wurzel);
  }

  // toggle steigt nicht auf, deshalb in der Capture-Phase
  wurzel.addEventListener('toggle', e => {
    const id = e.target.dataset.s;
    if (id) merkeOffen({ ...liesOffen(), [id]: e.target.open });
  }, true);
  wurzel.addEventListener('change', e => {
    if (e.target.name !== 'termine') return;
    termine = e.target.value;
    wurzel.querySelectorAll('[data-termine]').forEach(d => { d.hidden = d.dataset.termine !== termine; });
  });
  wurzel.addEventListener('click', e => {
    const box = wurzel.querySelector('#jahrrad');
    if (e.target.closest('#auge, #beenden')) {
      vorschau = !vorschau;
      vorschauJahr = Number(ctx.heute().slice(0, 4));
      zeichne();
    } else if (e.target.closest('.jahr')) {
      if (!box.classList.toggle('offen')) return;
      beiEsc(() => box.classList.contains('offen') && !box.classList.remove('offen'));
      box.firstElementChild.innerHTML = jahre().map(v => `<div data-v="${v}" class="${v === jahr() ? 'sel' : ''}">${v}</div>`).join('');
    } else if (e.target.closest('.rad') && e.target.dataset.v) {
      const v = Number(e.target.dataset.v);
      if (vorschau) vorschauJahr = v;
      waehleJahr(v, { vorschau, ctx });
      // sonst hält der ESC-Stapel das alte Rad noch für offen
      box.classList.remove('offen');
      zeichne();
    } else if (e.target.closest('.kz-alle')) {
      const knopf = e.target.closest('.kz-alle'), rest = wurzel.querySelector('#weitere');
      alleAuf = !alleAuf;
      rest.hidden = !alleAuf;
      if (alleAuf) fuelle(rest);
      knopf.textContent = alleAuf ? 'Weniger anzeigen' : `Alle anzeigen (${knopf.dataset.n} weitere)`;
    }
  });
  zeichne();
}
