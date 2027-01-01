// Startseite: Kurse eines Jahres
import { esc, nav, zahl, chevron } from '../ui/html.js';
import { beiEsc } from '../ui/blatt.js';
import { icon } from '../icons.js';
import { kurz } from '../datum.js';
import { bloeckeVon, fortschritt, kursJahr, angezeigtesJahr, ersterTermin, kursName, gruppe, komplett, nurSichtbareTermine, badgesVon } from '../kurs.js';
import { warnungen } from '../abweichung.js';
import { rolleVon, setzeDabei } from '../zustand.js';
import { frage } from '../ui/popup.js';
import { erinnern } from '../sicherung.js';
import { leer } from '../ui/leer.js';
import { pruefeAbgleich } from '../abgleich.js';
import { eintraege, imJahr as nurJahr } from '../kennzahlen.js';
import { kennzeile } from '../ui/kennzeile.js';
import { fuelle } from '../ui/grafik.js';

// bleibt beim Neuzeichnen und beim Zurückkommen aus einem Kurs so, wie zuletzt gesetzt
let fertigAuf = false, kennAuf = false;

export function zeige(host, ctx) {
  host.innerHTML = `${nav({ zahnrad: true })}
    <div class="kopf"><div class="titelzeile"><h1>Kurse</h1><button type="button" class="jahr"></button></div><label class="klein" style="display:flex;gap:8px;align-items:center;min-height:44px">nur meine <input type="checkbox" class="schalter klein-s" id="nur"></label></div>
    <a class="karte hinweis klein" id="sichern-hinweis" href="#/einstellungen" hidden></a>
    <a class="karte hinweis klein" id="listen-hinweis" href="#/grundlisten" hidden>Neue Vorlagen aus dem Repo. Ansehen</a>
    <div class="raeder" id="jahrrad"><div class="rad"></div></div>
    <div id="kennzeile"></div>
    <div class="pillen"></div><div class="liste"></div>
    <a class="btn" id="neu" href="#/neu">${icon('plus', 18)} Kurs manuell</a>`;
  const q = s => host.querySelector(s);
  const nur = q('#nur'), box = q('#jahrrad'), rad = box.firstElementChild;

  const alleKurse = () => ctx.zustand.kurse.map(k => nurSichtbareTermine(k, ctx.zustand.typen.find(t => t.id === k.typ)));
  const jahre = () => [...new Set(alleKurse().map(k => kursJahr(k, ctx.heute())))].sort();
  const jahr = () => angezeigtesJahr(alleKurse(), ctx.zustand.einstellungen, ctx.heute());
  const setze = (feld, wert) => ctx.aendere(z => { z.einstellungen[feld] = wert; });

  function zeichne() {
    const z = ctx.zustand, { nurMeine } = z.einstellungen, j = jahr();
    nur.checked = nurMeine;
    const hinweis = q('#sichern-hinweis');
    hinweis.hidden = !erinnern(z, ctx.heute());
    hinweis.textContent = z.einstellungen.export ? 'Seit 14 Tagen nicht gesichert. Zur Sicherung' : 'Noch nie gesichert. Zur Sicherung';
    q('#listen-hinweis').hidden = pruefeAbgleich(z, ctx.repo).stand !== 'offen';
    // bei nur einem Jahr gibt es nichts zu wählen
    const waehlbar = jahre().length > 1;
    q('.jahr').innerHTML = j + (waehlbar ? icon('runter', 16) : '');
    q('.jahr').disabled = !waehlbar;
    if (!waehlbar) box.classList.remove('offen');
    const imJahr = alleKurse().filter(k => kursJahr(k, ctx.heute()) === j && (!nurMeine || k.tl));
    // Filter und "nur meine" wirken hier nicht
    q('#kennzeile').innerHTML = kennzeile(nurJahr(eintraege(z, ctx.heute()), j), kennAuf);
    const typen = z.typen.filter(t => imJahr.some(k => k.typ === t.id));
    // ein Filter, zu dem es gerade nichts gibt, zeigt alles, bleibt aber gemerkt
    const filter = typen.some(t => t.id === z.einstellungen.filter) ? z.einstellungen.filter : 'alle';
    q('.pillen').innerHTML = [['alle', 'Alle'], ...typen.map(t => [t.id, t.kurz])].map(([id, n]) => `<button type="button" data-f="${esc(id)}" class="${filter === id ? 'an' : ''}">${esc(n)}</button>`).join('');
    const sicht = imJahr.filter(k => filter === 'alle' || k.typ === filter).sort((a, b) => ersterTermin(a).localeCompare(ersterTermin(b)));
    // ganz ohne Kurse ersetzt der Knopf im Platzhalter den unteren
    q('#neu').hidden = !z.kurse.length;
    q('.liste').innerHTML = gruppen(z, sicht) || platzhalter(z, j);
  }

  function platzhalter(z, j) {
    if (!z.kurse.length) return leer({ icon: 'kalender', titel: 'Noch keine Kurse', text: 'Leg deinen ersten Kurs an. Die Termine werden passend vorgeschlagen.', knopf: 'Kurs anlegen' });
    const n = alleKurse().filter(k => kursJahr(k, ctx.heute()) === j).length;
    return leer({ icon: 'niemand', titel: `Keine Kurse mit dir in ${j}`, knopf: 'Alle Kurse zeigen',
      text: n === 1 ? 'Es gibt 1 Kurs, dort bist du weder TL noch Assistenz.' : `Es gibt ${n} Kurse, bei keinem bist du TL oder Assistenz.` });
  }

  function gruppen(z, sicht) {
    const je = { laufend: [], geplant: [], fertig: [] };
    for (const k of sicht) je[gruppe(k, z.typen.find(t => t.id === k.typ), ctx.heute())].push(k);
    const karten = liste => liste.map(k => karte(z, k)).join('');
    return (je.laufend.length ? `<h2><span class="t">Laufend</span>${zahl(je.laufend.length, 'laufend')}</h2>${karten(je.laufend)}` : '')
      + (je.geplant.length ? `<h2><span class="t">Geplant</span>${zahl(je.geplant.length, 'geplant')}</h2>${karten(je.geplant)}` : '')
      + (je.fertig.length ? `<details class="fertig" ${fertigAuf ? 'open' : ''}><summary>${chevron()}<span class="t">Abgeschlossen</span>${zahl(je.fertig.length, 'fertig')}</summary>${karten(je.fertig)}</details>` : '');
  }

  function karte(z, k) {
    const typ = z.typen.find(t => t.id === k.typ);
    const [ok, alle] = fortschritt(k, typ);
    return `<div class="karte"><a href="#/kurs/${encodeURIComponent(k.id)}" style="color:var(--fg);display:block"><div class="kurstitel"><b>${esc(kursName(k, typ))}</b> ${badgesVon(k).map(b => `<span class="pill">${esc(b.name)}</span>`).join(' ')} ${alle && ok === alle ? `<span class="haken" title="Alles abgehakt">${icon('haken', 20)}</span>` : ''} ${warnungen(k, typ).length ? `<span class="warnbadge" title="Liste weicht von der Vorlage ab">${icon('warnung', 20)}</span>` : ''}</div>
      <div class="klein">${bloeckeVon(k, typ).filter(b => b.datum).map(b => `<span class="${k.vonHand[b.id] ? 'vonhand' : ''}">${kurz(k.d[b.id] || '')}</span>`).join(' · ')}</div>${ok ? `<div class="balken ${komplett(ok, alle) ? 'komplett' : ''}"><i style="width:${100 * ok / alle}%"></i></div>` : ''}</a>
      <label class="tl"><span>${rolleVon(z, k) === 'assistenz' ? 'Ich assistiere' : 'Ich bin TL'}</span><input type="checkbox" class="schalter" data-id="${esc(k.id)}" ${k.tl ? 'checked' : ''}></label></div>`;
  }

  q('#kennzeile').addEventListener('toggle', e => { kennAuf = e.target.open; if (kennAuf) fuelle(e.target); }, true);
  // toggle steigt nicht auf, deshalb in der Capture-Phase
  q('.liste').addEventListener('toggle', e => { fertigAuf = e.target.open; }, true);
  q('.liste').addEventListener('click', e => {
    if (!e.target.closest('[data-tun]')) return;
    if (!ctx.zustand.kurse.length) location.hash = '#/neu';
    else { setze('nurMeine', false); zeichne(); }
  });
  q('.jahr').onclick = () => {
    if (!box.classList.toggle('offen')) return;
    beiEsc(() => box.classList.contains('offen') && !box.classList.remove('offen'));
    rad.innerHTML = jahre().map(j => `<div data-v="${j}" class="${j === jahr() ? 'sel' : ''}">${j}</div>`).join('');
  };
  rad.onclick = e => {
    const v = Number(e.target.dataset.v);
    if (v) { setze('jahr', v); setze('jahrIm', Number(ctx.heute().slice(0, 4))); box.classList.remove('offen'); zeichne(); }
  };
  q('.pillen').onclick = e => { const f = e.target.closest('button')?.dataset.f; if (f) { setze('filter', f); zeichne(); } };
  const NAME = { tl: 'TL', assistenz: 'Assistenz' };
  // Austragen vergisst eine festgehaltene Rolle. Nachfragen nur, wenn sie nicht von selbst wiederkäme.
  async function darfAustragen(id) {
    const z = ctx.zustand, k = z.kurse.find(x => x.id === id), dann = rolleVon(z, setzeDabei(k, false));
    return !k.rolle || k.rolle === dann || frage('Rolle vergessen?',
      `Bei diesem Kurs ist "${NAME[k.rolle]}" gespeichert. Trägst du dich aus und wieder ein, gilt "${NAME[dann]}".`, { ok: 'Austragen' });
  }
  host.onchange = async e => {
    if (e.target === nur) setze('nurMeine', nur.checked);
    else if (e.target.dataset.id && (e.target.checked || await darfAustragen(e.target.dataset.id))) ctx.aendere(z => { z.kurse = z.kurse.map(k => k.id === e.target.dataset.id ? setzeDabei(k, e.target.checked) : k); });
    zeichne();
  };
  zeichne();
}
