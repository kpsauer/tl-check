// Einstellungen: Wege zu Grundlisten und Kurstypen, Sommerhalbjahr, Sicherung, Version
import { HOECHSTENS } from '../kopien.js';
import { esc, nav } from '../ui/html.js';
import { datumsPicker } from '../ui/datumsrad.js';
import { frage, melde } from '../ui/popup.js';
import { icon } from '../icons.js';
import { fmt } from '../datum.js';
import { exportiere, importiere, merkeExport, ausDatei } from '../sicherung.js';
import { UMGEBUNG } from '../umgebung.js';
import { effektiverStil, wendeStilAn } from '../thema.js';

const anzahl = n => `${n} ${n === 1 ? 'Kurs' : 'Kurse'}`;
const wann = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'ohne Datum' : `vom ${d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}`;
};

const GRUENDE = {
  json: 'Die Datei ist keine gültige Sicherung.',
  testdatei: 'Das ist eine Test-Datei. Sie lässt sich nur in der Testumgebung laden.',
  fremd: 'Die Datei stammt nicht von TL-Check.',
  schema: 'Die Sicherung stammt aus einer anderen Version der App.',
  form: 'Die Sicherung ist unvollständig oder beschädigt.',
};

// false: keine Kopie, also wird nicht überschrieben
export async function kopieVorher(ctx, anlass, titel = 'Import abgebrochen') {
  try { await ctx.kopiere(anlass); return true; } catch {
    await melde(titel, 'Vor dem Überschreiben ließ sich keine Kopie anlegen. Dein Stand bleibt unverändert.');
    return false;
  }
}

export function zeige(host, ctx) {
  const z = ctx.zustand;
  host.className = 'einst';
  host.innerHTML = `${nav({ zurueck: { href: '#/kurse', text: 'Kurse' } })}
    <div class="kopf"><h1>Einstellungen</h1></div>
    <div class="karte menuekarte">${[['grundlisten', 'Vorlagen je Kurstyp'], ['kurstypen', 'Meine Kurstypen'], ['einlesen', 'Kurse einlesen']]
      .map(([ziel, name]) => `<a class="zeile menue" href="#/${ziel}"><span>${name}</span>${icon('rechts', 18)}</a>`).join('')}</div>
    <h2>Darstellung</h2>
    <div class="karte"><div class="wahl segmente" role="radiogroup" aria-label="Darstellung">${[['klassisch', 'Klassisch'], ['meerblau', 'Meerblau']]
      .map(([wert, name]) => `<label><input type="radio" name="stil" value="${wert}" ${effektiverStil(z.einstellungen.stil) === wert ? 'checked' : ''}><span>${name}</span></label>`).join('')}</div></div>
    <h2>Sommerhalbjahr (Pool mittwochs)</h2>
    <div class="karte sommer"><div id="von" data-label="Ab"></div><div id="bis" data-label="Bis"></div><div class="klein hinweistext">Gilt für neu vorbelegte Termine. Bestehende Kurse bleiben.</div></div>
    <h2>Sicherung</h2>
    <div class="karte"><div class="klein">Alle Kurse, Haken und eigenen Listen dieses Geräts.</div>
      <button type="button" class="btn leise" id="export">Daten exportieren</button>
      <button type="button" class="btn leise" id="import">Daten importieren</button>
      <input type="file" id="datei" accept=".json,application/json" hidden></div>
    <div class="karte" id="kopien" hidden></div>
    <div class="version">TL-Check v${esc(globalThis.APP_VERSION)}</div>`;
  const q = s => host.querySelector(s);

  ctx.kopien().then(liste => {
    const feld = q('#kopien');
    feld.hidden = !liste.length;
    feld.innerHTML = `<b>Automatische Kopien</b>${liste.map(k => `<div class="zeile"><span>${esc(new Date(k.zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }))}<br><span class="klein">${esc(k.anlass)}, ${anzahl(k.zustand.kurse.length)}</span></span><button type="button" class="kopfknopf" data-zeit="${k.zeit}">Wiederherstellen</button></div>`).join('')}<div class="klein">Höchstens ${HOECHSTENS} Kopien, die älteste fällt zuerst weg. Diese Kopien liegen nur in diesem Browser. Gegen Verlust hilft der Export.</div>`;
    feld.onclick = async e => {
      const zeit = Number(e.target.closest('[data-zeit]')?.dataset.zeit);
      const weg = liste.length >= HOECHSTENS ? ` Es gibt höchstens ${HOECHSTENS} Kopien, die älteste (${new Date(liste.at(-1).zeit).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}) kann dabei wegfallen.` : '';
      if (!zeit || !await frage('Stand wiederherstellen?', `Dein jetziger Stand wird durch die Kopie ersetzt. Vorher wird er selbst als Kopie aufgehoben.${weg}`, { ok: 'Wiederherstellen' })) return;
      try {
        await ctx.wiederherstelle(zeit);
        ctx.neuLaden();
      } catch {
        await melde('Wiederherstellen nicht möglich', 'Dein Stand bleibt unverändert.');
      }
    };
  }).catch(() => {});

  for (const radio of host.querySelectorAll('[name=stil]'))
    radio.onchange = () => { ctx.aendere(n => { n.einstellungen.stil = radio.value; }); wendeStilAn(radio.value); };

  const jahr = ctx.heute().slice(0, 4);
  for (const feld of ['von', 'bis'])
    datumsPicker(q('#' + feld), `${jahr}-${z.einstellungen[feld]}`, s => ctx.aendere(n => { n.einstellungen[feld] = s.slice(5); }), { ohneJahr: true });


  q('#export').onclick = async () => {
    if (!await frage('Daten exportieren?', `Gesichert werden ${anzahl(ctx.zustand.kurse.length)} mit Haken, Vorlagen und Einstellungen. Es entsteht eine neue Datei, in der App ändert sich nichts.`, { ok: 'Exportieren' })) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportiere(ctx.zustand, new Date(), UMGEBUNG)], { type: 'application/json' }));
    a.download = `${UMGEBUNG.test ? 'TEST-' : ''}tl-check-sicherung-${fmt(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    // der Browser meldet nicht, ob die Datei wirklich gespeichert wurde
    if (await frage('Ist die Datei gespeichert?', 'Erst dann gilt dein Stand als gesichert. Sie liegt meist im Ordner Downloads.', { nein: 'Nein', ok: 'Ja, gespeichert' }))
      ctx.aendere(n => merkeExport(n, ctx.heute()));
  };
  q('#import').onclick = () => q('#datei').click();
  q('#datei').onchange = async e => {
    const datei = e.target.files[0];
    e.target.value = '';
    if (!datei) return;
    const inhalt = await datei.text().catch(() => '');
    const r = importiere(inhalt, UMGEBUNG);
    if (!r.ok) return melde('Import nicht möglich', `${GRUENDE[r.grund]} Dein Stand bleibt unverändert.`);
    if (!await frage('Alle Daten ersetzen?', `Die Sicherung ${wann(JSON.parse(inhalt).erstellt)} enthält ${anzahl(r.zustand.kurse.length)}. Dein jetziger Stand mit ${ctx.zustand.kurse.length} ${ctx.zustand.kurse.length === 1 ? 'Kurs' : 'Kursen'} wird überschrieben.`, { ok: 'Ersetzen' })) return;
    if (!await kopieVorher(ctx, 'vor Import')) return;
    await ctx.aendere(() => ausDatei(r.zustand, JSON.parse(inhalt).erstellt));
    ctx.neuLaden();
  };
}
