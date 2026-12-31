// Grundlisten: neue Fassung aus dem Repo übernehmen, eigene Änderungen verwerfen oder exportieren
import { esc, zahl, chevron } from './html.js';
import { frage, melde } from './popup.js';
import { pruefeAbgleich, lokaleAenderungen, verwerf, verwerfFolge, abgleichFolge, exportiereAenderungen } from '../abgleich.js';
import { kopieVorher } from '../screens/einstellungen.js';
import { UMGEBUNG } from '../umgebung.js';
import { fmt } from '../datum.js';

const ART = { neu: 'Neu', 'geändert': 'Geändert', 'gelöscht': 'Gelöscht', reihenfolge: 'Umsortiert' };
const zeile = a => `<span>${esc(a.wo)}<br><span class="klein">${ART[a.art]}</span></span>`;

export function abgleichKarte(host, ctx) {
  const wahl = {};
  const offen = () => pruefeAbgleich(ctx.zustand, ctx.repo, wahl);

  function zeichne() {
    // sichtbar ohne Wahl: wer überall "Meine Fassung" wählt, muss das noch übernehmen können
    const { stand, ergebnis: { konflikte: alle } } = pruefeAbgleich(ctx.zustand, ctx.repo);
    host.hidden = stand !== 'offen';
    if (host.hidden) return;
    const { ergebnis } = offen();
    const aendert = lokaleAenderungen(ctx.zustand.typen, ergebnis.typen);
    const seite = (k, wert, name, text) => `<label class="fassung"><input type="radio" name="${esc(k.key)}" value="${wert}" ${wahl[k.key] === wert ? 'checked' : ''}><span><b>${name}</b><br>${esc(text ?? 'Gelöscht')}</span></label>`;
    host.innerHTML = `<div class="karte warnkarte"><b>Neue Vorlagen aus dem Repo</b>
      ${alle.map(k => `<fieldset class="konflikt"><legend>${esc(k.wo)}</legend>${seite(k, 'meine', 'Meine Fassung', k.meine)}${seite(k, 'repo', 'Aus dem Repo', k.repo)}</fieldset>`).join('')}
      ${aendert.length ? `<details class="aendert"><summary class="klein">${chevron()}<span class="t">Das ändert sich</span>${zahl(aendert.length)}</summary>${aendert.map(a => `<div class="zeile">${zeile(a)}</div>`).join('')}</details>` : ''}
      <button type="button" class="btn" data-a="uebernehmen" ${ergebnis.konflikte.length ? 'disabled' : ''}>Übernehmen</button></div>`;
  }

  async function uebernehmen() {
    const { ergebnis } = offen();
    if (!await frage('Neue Vorlagen übernehmen?', `${abgleichFolge(ctx.zustand.kurse, ctx.zustand.typen, ergebnis.typen)} Vorher wird eine Kopie angelegt.`, { ok: 'Übernehmen' })) return;
    if (!await kopieVorher(ctx, 'vor Abgleich', 'Abgleich abgebrochen')) return;
    await ctx.aendere(z => {
      // der Stand kann sich inzwischen in einem anderen Fenster geändert haben
      const r = pruefeAbgleich(z, ctx.repo, wahl).ergebnis;
      if (r.konflikte.length) return;
      z.typen = r.typen;
      z.basis = structuredClone(ctx.repo);
    });
    ctx.neuLaden();
  }

  host.onchange = e => { wahl[e.target.name] = e.target.value; zeichne(); };
  host.onclick = e => { if (e.target.closest('[data-a=uebernehmen]')) uebernehmen(); };
  return zeichne;
}

export function aenderungsKarte(host, ctx) {
  let auf = false;
  const liste = () => lokaleAenderungen(ctx.zustand.basis, ctx.zustand.typen);

  function zeichne() {
    const l = liste();
    host.hidden = !l.length;
    host.innerHTML = l.length ? `<details class="karte" ${auf ? 'open' : ''}><summary>${chevron()}<span class="t">Meine Änderungen</span>${zahl(l.length)}</summary>
      ${l.map(a => `<div class="zeile">${zeile(a)}<button type="button" class="kopfknopf" data-key="${esc(a.key)}">Verwerfen</button></div>`).join('')}
      <button type="button" class="btn leise" data-a="export">Änderungen exportieren</button></details>` : '';
    if (l.length) host.firstElementChild.ontoggle = e => { auf = e.target.open; };
  }

  async function exportieren() {
    const n = liste().length;
    if (!await frage('Änderungen exportieren?', `Es entsteht eine neue Datei mit ${n} ${n === 1 ? 'Änderung' : 'Änderungen'} an den Vorlagen. In der App ändert sich nichts.`, { ok: 'Exportieren' })) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportiereAenderungen(liste(), new Date(), UMGEBUNG)], { type: 'application/json' }));
    a.download = `${UMGEBUNG.test ? 'TEST-' : ''}tl-check-aenderungen-${fmt(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function verwerfen(key) {
    const a = liste().find(x => x.key === key);
    if (!a) return;
    const benutzt = [...new Set(ctx.zustand.kurse.map(k => k.typ))];
    if (a.was === 'kurstyp' && a.art === 'neu' && benutzt.includes(a.id))
      return melde('Verwerfen nicht möglich', 'Zu diesem Kurstyp gibt es Kurse. Lösche zuerst die Kurse.');
    if (!await frage('Änderung verwerfen?', verwerfFolge(a, ctx.zustand.kurse), { ok: 'Verwerfen' })) return;
    // beim Löschen eines ganzen Typs oder Blocks geht viel auf einmal weg
    if (a.art === 'neu' && (a.was === 'kurstyp' || a.was === 'block') && !await kopieVorher(ctx, 'vor Verwerfen', 'Verwerfen abgebrochen')) return;
    await ctx.aendere(z => { z.typen = verwerf(z.basis, z.typen, a, [...new Set(z.kurse.map(k => k.typ))]); });
    ctx.neuLaden();
  }

  host.onclick = e => {
    const knopf = e.target.closest('button');
    if (knopf?.dataset.a === 'export') exportieren();
    else if (knopf?.dataset.key) verwerfen(knopf.dataset.key);
  };
  return zeichne;
}
