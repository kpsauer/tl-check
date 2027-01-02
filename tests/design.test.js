// Farben und Maße stehen je einmal als Variable, Chip und Chevron kommen aus ui/html.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zahl, chevron } from '../app/js/ui/html.js';
import { typenKarte } from '../app/js/screens/kennzahlen.js';

const code = f => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');
const css = code('css/app.css').replace(/\/\*[\s\S]*?\*\//g, '');
const block = kopf => css.slice(css.indexOf(`${kopf}{`), css.indexOf('}', css.indexOf(`${kopf}{`)) + 1);
const HELL = block(':root'), DUNKEL = block('[data-theme=dunkel]');
// alle Regeln ohne die beiden Variablenblöcke; der Testbalken bleibt, wie er ist
const regeln = [...css.replace(HELL, '').replace(DUNKEL, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, s, d]) => [s.trim(), d]).filter(([s]) => !s.startsWith('.testleiste'));

test('jede Chip-Farbe gibt es hell und dunkel', () => {
  for (const farbe of ['gelb', 'blau', 'gruen', 'grau']) for (const teil of ['bg', 'fg']) {
    assert.match(HELL, new RegExp(`--chip-${farbe}-${teil}:#`), `hell ${farbe} ${teil}`);
    assert.match(DUNKEL, new RegExp(`--chip-${farbe}-${teil}:#`), `dunkel ${farbe} ${teil}`);
  }
});

test('Rot steht nur in --gefahr', () => assert.equal(css.match(/#ef4444/g).length, 1));

test('Schriftgrößen kommen aus Variablen', () => {
  assert.deepEqual(regeln.filter(([, d]) => /font-size:\s*[\d.]+px/.test(d)).map(([s]) => s), []);
});

test('Rundungen kommen aus Variablen', () => {
  // unter 4 px sind es Striche, das Blatt ist nur oben rund
  const fest = regeln.filter(([s, d]) => s !== '.blatt' && /border-radius:\s*([4-9]|\d\d+)px/.test(d));
  assert.deepEqual(fest.map(([s]) => s), []);
});

test('antippbare Menüzeilen sind 52 px hoch', () => {
  assert.match(HELL, /--zeile-tipp:52px/);
  assert.match(regeln.find(([s]) => s === '.menue')[1], /min-height:var\(--zeile-tipp\)/);
});

test('zahl baut den Chip', () => {
  assert.equal(zahl(3, 'fertig'), '<span class="zahl s-fertig"><b>3</b></span>');
  assert.equal(zahl('3/8', 'teil'), '<span class="zahl teil"><b>3/8</b></span>');
  assert.equal(zahl('<x>'), '<span class="zahl s-grau"><b>&lt;x&gt;</b></span>');
});

test('chevron ist der Pfeil nach rechts', () => assert.match(chevron(), /^<span class="chev"><svg[^>]*>.*points="9 18 15 12 9 6"/));

test('jede aufklappbare Zeile hat das Chevron', () => {
  for (const f of ['screens/kurse.js', 'screens/kurs.js', 'screens/grundlisten.js', 'ui/abgleichkarte.js', 'screens/kennzahlen.js', 'ui/kennzeile.js']) {
    const alle = code(`js/${f}`).match(/<summary[^>]*>.{0,12}/g) ?? [];
    assert.ok(alle.length, f);
    for (const s of alle) assert.ok(s.includes('${chevron()}'), `${f}: ${s}`);
  }
});

// Funde aus dem Review zu 1.1.0
const regel = sel => regeln.filter(([s]) => s === sel).map(([, d]) => d).join(';');

test('Abschnitte mit Datum kleben nicht am Kartenrand', () => assert.match(regel('details.karte.block summary'), /padding:var\(--abstand-2\) 0/));

test('der Hinweis beim neuen Kurs hat Abstand zur Linie', () => assert.match(regel('.info:not(:empty)'), /margin-top:var\(--abstand-3\)/));
test('mehrzeilige Eingaben haben mindestens 16 px', () => assert.match(regel('textarea'), /font-size:var\(--text-l\)/));
test('Kopfknopf hat die Knopf-Rundung aus Runde 27', () => assert.match(regel('.kopfknopf'), /border-radius:var\(--rund-knopf\)/));
test('die Segmente lassen den Kurstyp-Namen Platz', () => assert.match(regel('.wahl span'), /padding:var\(--abstand-2\) var\(--abstand-1\)/));
test('drei Knöpfe passen auch auf 360 px in die Karte', () => assert.match(regel('.drei .btn'), /font-size:var\(--text-s\)/));

test('die Farben der Kennzahlen gibt es hell und dunkel', () => {
  for (const name of ['verlauf', 'fg', 'tl', 'as', 'punkte', 'warn']) {
    assert.match(HELL, new RegExp(`--kz-${name}:`), `hell ${name}`);
    assert.match(DUNKEL, new RegExp(`--kz-${name}:`), `dunkel ${name}`);
  }
});

test('Kalender und freie Wochenenden bekommen die Kurse aller Jahre', () => {
  const s = code('js/screens/kennzahlen.js');
  assert.match(s, /kalenderHtml\(alle, j, heute\)/);
  assert.match(s, /freieWochenenden\(liste, heute, alle\)/);
});

test('Liegengeblieben sieht bei 0 aus wie die anderen Zeilen', () => {
  assert.doesNotMatch(css, /leer-null/);
  assert.match(code('js/screens/kennzahlen.js'), /offen \? 'warnt' : ''/);
});

test('Je Kurstyp ohne vergangenen Kurs zeigt einen Platzhalter', () => {
  const t = { typ: 'nx', kurz: 'NX', tl: 0, assistenz: 0 };
  const leer = typenKarte({ sofort: [], weitere: [t] }, false);
  assert.match(leer, /class="leer"/);
  assert.match(leer, /Noch keine Erfahrung/);
  // Legende und Ziel gehören zu den Bögen, ohne sie stehen sie nur im zugeklappten Teil
  assert.ok(leer.indexOf('Ziel: 2') > leer.indexOf('id="weitere"'));
  assert.doesNotMatch(typenKarte({ sofort: [{ ...t, tl: 1 }], weitere: [] }, false), /class="leer"/);
});

// .zeile span setzt min-width:0, die Regel für die Pille muss stärker sein
test('die Pille unter TL ist rund, nicht oval', () => assert.match(regel('.wahl label span'), /min-width:32px/));

// 1.6.2, Mockup r32: A und V2
test('in Meine Kurstypen haben die Werte 10 px Luft je Seite', () => assert.match(regel('.typstatus .wahl label span'), /padding-left:10px;padding-right:10px/));
test('die Pille in den Kennzahlen ist durchscheinend wie "Alle anzeigen"', () => assert.match(regel('.kz .wahl'), /--daumen:var\(--kz-hell\)/));

// KP14, Mockup r34: zweites Theme Meerblau
const MEER = block(':root[data-stil=meerblau]'), MEER_D = block(':root[data-stil=meerblau][data-theme=dunkel]');

test('Meerblau hat seine Farben hell und dunkel', () => {
  for (const n of ['bg', 'surface', 'fg', 'fg-2', 'akzent', 'akzent-weich', 'rand', 'spur', 'chip-blau-bg', 'chip-blau-fg']) {
    assert.match(MEER, new RegExp(`--${n}:#`), `hell ${n}`);
    assert.match(MEER_D, new RegExp(`--${n}:#`), `dunkel ${n}`);
  }
});
test('Meerblau lässt die Signalfarben wie sie sind', () => {
  for (const b of [MEER, MEER_D]) assert.doesNotMatch(b, /--(gut|warn|gefahr|chip-gelb-bg|chip-gruen-bg):/);
});
test('die zusätzlichen Kacheln sind nur hell im Verlauf', () => {
  const s = regeln.filter(([s, d]) => /kzeile|#rolle|#info|\.einst \.karte/.test(s) && /background:var\(--kz-verlauf\)/.test(d)).map(([s]) => s);
  assert.ok(s.length);
  for (const sel of s.flatMap(x => x.split(/,(?![^()]*\))/))) assert.match(sel, /data-theme=hell/);
});

const KLASSIK = block(':root:not([data-stil=meerblau]) .kz'), KLASSIK_D = block(':root[data-theme=dunkel]:not([data-stil=meerblau]) .kz');

test('Klassisch hat eigene Kennzahlen-Farben, TL dunkler als Assistenz', () => {
  for (const b of [KLASSIK, KLASSIK_D]) for (const n of ['verlauf', 'fg', 'flaeche', 'tl', 'as', 'zurueck']) assert.match(b, new RegExp(`--kz-${n}:#`), n);
  assert.match(KLASSIK, /--kz-tl:#1e40af;--kz-as:#60a5fa/);
  assert.match(KLASSIK_D, /--kz-tl:#2563eb;--kz-as:#60a5fa/);
});

test('Klassisch: das Symbol der leeren Kennzahlen ist blau', () => assert.match(regel(':root:not([data-stil=meerblau]) .kz .leer .kreis'), /color:var\(--akzent\)/));
