// Grafiken der Kennzahlen als SVG und HTML. Kein DOM beim Laden. Das Markup zeigt den Endzustand.
import { lies, plus, tageZwischen } from '../datum.js';
import { esc } from './html.js';

const MON = 'JFMAMJJASOND'.split('');
const ROLLE = { tl: 'var(--kz-tl)', assistenz: 'var(--kz-as)' };
export const legende = paare => `<div class="kz-legende">${paare.map(([t, f]) => `<span><i style="background:${f}"></i>${esc(t)}</span>`).join('')}</div>`;
const rollenLegende = () => legende([['TL', ROLLE.tl], ['Assistenz', ROLLE.assistenz]]);
const achse = () => `<div class="kz-achse">${MON.map(m => `<span>${m}</span>`).join('')}</div>`;

// Bogen: teile als [Anteil 0..1, Farbe, "Name: Zahl"], sweep in Grad
export function bogen(teile, { g = 150, dicke = 14, sweep = 230, mitte = '', unter = '', klein = '', zahlen = false } = {}) {
  const r = (g - dicke) / 2, c = g / 2, vis = sweep / 3.6, rot = sweep === 360 ? -90 : 90 + (360 - sweep) / 2;
  const kreis = (len, start, farbe, extra = '') => `<circle class="seg" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${farbe}" stroke-width="${dicke}" pathLength="100" stroke-dasharray="${len} 100" data-d="${len} 100" stroke-dashoffset="${-start}" transform="rotate(${rot} ${c} ${c})" ${extra}/>`;
  // Runde Enden: je ein Punkt an Anfang und Ende der Füllung, innen bleiben die Übergänge gerade
  const kappe = (pos, farbe, extra) => `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${farbe}" stroke-width="${dicke}" stroke-linecap="round" pathLength="100" stroke-dasharray="0.01 200" stroke-dashoffset="${-pos}" transform="rotate(${rot} ${c} ${c})" ${extra}/>`;
  let s = 0, segs = '', erste, letzte, werte = '';
  for (const [anteil, farbe, titel = ''] of teile) {
    const len = anteil * vis, zeig = s + len > vis - .01 && sweep < 360 ? len : Math.max(len - 1, .5);
    if (len > 0) {
      segs += kreis(zeig, s, farbe, sweep === 360 ? 'stroke-linecap="round"' : '').replace('/>', `><title>${esc(titel)}</title></circle>`);
      erste ??= [s, farbe];
      letzte = [s + zeig, farbe, s];
      if (zahlen) {
        const w = (rot + (s + len / 2) * 3.6) * Math.PI / 180;
        werte += `<text class="in-farbe kappe" x="${c + r * Math.cos(w)}" y="${c + r * Math.sin(w) + 4.5}" text-anchor="middle" font-size="13" font-weight="800">${esc(String(titel).split(': ')[1] ?? '')}</text>`;
      }
    }
    s += len;
  }
  if (erste && sweep < 360) segs = kappe(erste[0], erste[1], 'class="kappe"') + segs + kappe(letzte[0], letzte[1], `class="ende" data-von="${letzte[2]}" data-bis="${letzte[0]}"`);
  const hoehe = sweep === 360 ? g : sweep <= 180 ? g * .72 : g * .88;
  return `<svg width="${g}" height="${hoehe}" viewBox="0 0 ${g} ${hoehe}">${kreis(vis, 0, 'var(--rand)', 'stroke-linecap="round"')}${segs}${werte}<text x="${c}" y="${c + 4}" text-anchor="middle" font-size="${g * .24}" font-weight="800">${esc(mitte)}</text><text class="leise" x="${c}" y="${c + g * .16}" text-anchor="middle" font-size="${Math.min(14, Math.max(11, g * .085))}">${esc(unter)}</text><text class="leise" x="${c}" y="${hoehe}" text-anchor="middle" font-size="12" font-weight="600">${esc(klein)}</text></svg>`;
}

// Tiefenprofil: je gehaltenem Kurs tiefer
export function profilSvg({ art, kurve, monat, gesamt }) {
  const x = m => 10 + m * 26, y = v => 22 + v / (gesamt || 1) * 96;
  const weg = (a, b) => kurve.slice(a, b + 1).map((v, i) => `${x(a + i)},${y(v)}`).join(' ');
  const text = (tx, ty, anker, inhalt, fett = '') => `<text x="${tx}" y="${ty}" text-anchor="${anker}" font-size="12"${fett}>${inhalt}</text>`;
  const punktwert = kurve[monat];
  const steht = art === 'laufend' && gesamt > punktwert;
  // im Dezember ist rechts kein Platz mehr: der Rest geht senkrecht nach unten, "jetzt" rückt neben "Grund"
  const dezember = steht && monat === 11;
  // mindestens 22 lang, sonst verschwindet sie hinter dem Punkt
  const restEnde = Math.max(y(gesamt), y(punktwert) + 22);
  const rest = dezember ? `<line class="kz-rest" x1="${x(11)}" x2="${x(11)}" y1="${y(punktwert)}" y2="${restEnde}" stroke="var(--fg)" stroke-width="2" stroke-dasharray="4 5"/>` : '';
  // Anfang des Jahres läuft die gestrichelte Linie neben dem Punkt durch, deshalb links unten
  const stand = art === 'kuenftig' ? '' : art === 'laufend' && monat < 2
    ? text(10, 134, 'start', `jetzt ${punktwert}`, ' font-weight="700"')
    : text(x(monat) - (dezember ? 70 : 8), y(punktwert) + 18, 'end', `${art === 'vergangen' ? 'gesamt' : 'jetzt'} ${punktwert}`, ' font-weight="700"');
  const grund = art === 'vergangen' || (art === 'laufend' && monat >= 9 && !steht) ? '' : text(x(11) - (dezember ? 8 : 0), dezember ? restEnde + 4 : y(gesamt) + 16, 'end', `Grund: ${gesamt}`);
  return `<svg class="kz-profil" width="100%" viewBox="0 0 306 144"><line x1="6" x2="300" y1="22" y2="22" stroke="var(--fg)" stroke-opacity=".5" stroke-dasharray="2 4"/>
    <polygon points="10,22 ${weg(0, monat)} ${x(monat)},22" fill="var(--fg)" opacity=".22"/>
    <polyline points="10,22 ${weg(0, monat)}" fill="none" stroke="var(--fg)" stroke-width="2.5" stroke-linejoin="round"/>
    <polyline points="${weg(monat, 11)}" fill="none" stroke="var(--fg)" stroke-width="2" stroke-dasharray="4 5" stroke-linejoin="round"/>${rest}
    <circle cx="${x(monat)}" cy="${y(punktwert)}" r="6" fill="var(--fg)" stroke="var(--surface)" stroke-width="2"/>${stand}${grund}
    ${MON.map((m, i) => `<text class="leise" x="${x(i)}" y="12" text-anchor="middle" font-size="10">${m}</text>`).join('')}</svg>`;
}

// Ringe wie eine Sportuhr
export function ringeHtml({ tl, assistenz, punkte }) {
  const werte = [['TL', tl.vorbei, tl.alle, ROLLE.tl], ['Assistenz', assistenz.vorbei, assistenz.alle, ROLLE.assistenz], ['Punkte abgehakt', punkte.ok, punkte.alle, 'var(--kz-punkte)']];
  const ring = ([n, ok, alle, f], i) => {
    const r = 66 - i * 18, d = `${ok / (alle || 1) * 100} 100`;
    return `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${f}" stroke-opacity=".18" stroke-width="15"/><circle class="seg" cx="75" cy="75" r="${r}" fill="none" stroke="${f}" stroke-width="15" stroke-linecap="${ok ? 'round' : 'butt'}" pathLength="100" stroke-dasharray="${d}" data-d="${d}" transform="rotate(-90 75 75)"><title>${n}: ${ok} von ${alle}</title></circle>`;
  };
  return `<div class="kz-ringe"><svg width="150" height="150">${werte.map(ring).join('')}</svg><div>${werte.map(([n, ok, alle, f]) => `<div class="kz-wert"><div class="klein"><i style="background:${f}"></i>${n}</div><b>${ok}</b> <span class="klein">von ${alle}</span></div>`).join('')}</div></div>`;
}

// Eine Spalte je Woche, Montag oben, bis Silvester
export function kalenderHtml(liste, jahr, heute) {
  const tage = new Map(liste.flatMap(e => e.tage.filter(t => t.startsWith(String(jahr))).map(t => [t, e])));
  const neujahr = `${jahr}-01-01`, ende = `${jahr}-12-31`;
  let zellen = '';
  for (let t = plus(neujahr, -((lies(neujahr).getDay() + 6) % 7)); t <= ende; t = plus(t, 1)) {
    const e = tage.get(t);
    const stil = !e ? '' : t >= heute ? `opacity:1;background:transparent;box-shadow:inset 0 0 0 1.5px ${ROLLE[e.rolle]}` : `opacity:1;background:${ROLLE[e.rolle]}`;
    zellen += `<i data-tag="${t}"${e ? ` style="${stil}" title="${esc(`${t} ${e.kurz}`)}"` : ''}></i>`;
  }
  const hinter = [...tage.keys()].filter(t => t < heute).length;
  return `<div class="kz-kalender">${zellen}</div>${achse()}<p class="klein">${tage.size} Kurstage im Jahr, davon ${hinter} hinter mir</p>${rollenLegende()}`;
}

export function zeitbandSvg(liste, jahr, heute) {
  const datiert = liste.filter(e => e.von);
  const typen = [...new Map(datiert.map(e => [e.typ, e.kurz]))];
  const x = t => 34 + Math.max(0, tageZwischen(`${jahr}-01-01`, t)) / 365 * 262;
  const zeilen = typen.map(([typ, kurz], i) => `<text class="leise" x="0" y="${i * 22 + 15}" font-size="10">${esc(kurz)}</text>` + datiert.filter(e => e.typ === typ).map(e => {
    const links = Math.min(x(e.von), 288), breite = Math.min(Math.max(8, x(plus(e.bis, 1)) - links), 296 - links);
    return `<rect x="${links}" y="${i * 22 + 6}" width="${breite}" height="12" rx="4" fill="${e.status === 'kommt' ? 'transparent' : ROLLE[e.rolle]}" stroke="${ROLLE[e.rolle]}" stroke-width="1.5"><title>${esc(`${e.kurz} ${e.von}`)}</title></rect>`;
  }).join('')).join('');
  const hoch = typen.length * 22;
  const jetzt = heute.startsWith(String(jahr)) ? `<line x1="${x(heute)}" x2="${x(heute)}" y1="0" y2="${hoch + 6}" stroke="var(--fg)" stroke-width="1.5"/><text x="${x(heute)}" y="${hoch + 18}" text-anchor="middle" font-size="10">heute</text>` : '';
  return `<svg width="100%" viewBox="0 0 300 ${hoch + 22}">${zeilen}${jetzt}</svg>${rollenLegende()}`;
}

// Aufbau: alles auf null und dann auf den Wert fahren
export function fuelle(wurzel) {
  const teile = wurzel.querySelectorAll('[data-d]'), enden = wurzel.querySelectorAll('.ende'), kappen = wurzel.querySelectorAll('.kappe');
  teile.forEach(e => { e.style.transition = 'none'; e.setAttribute('stroke-dasharray', '0 100'); });
  enden.forEach(e => { e.style.transition = 'none'; e.style.opacity = 0; e.setAttribute('stroke-dashoffset', -e.dataset.von); });
  kappen.forEach(e => { e.style.animationName = 'none'; });
  wurzel.getBoundingClientRect();
  kappen.forEach(e => { e.style.animationName = ''; });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    teile.forEach(e => { e.style.transition = ''; e.setAttribute('stroke-dasharray', e.dataset.d); });
    enden.forEach(e => {
      e.style.transition = 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1), opacity .2s .1s';
      e.style.opacity = 1;
      e.setAttribute('stroke-dashoffset', -e.dataset.bis);
    });
  }));
}
