// Beispieldaten für die Vorschau der Kennzahlen. Nur im Arbeitsspeicher, nie in der Ablage.
import { lies, plus, tageZwischen } from './datum.js';

// [Typ, Start, Ende, Rolle, abgehakt, Punkte], gedacht um den 15.06.2027
const KURSE = [
  ['owd', '2026-08-30', '2026-09-06', 'assistenz', 23, 23], ['dsd', '2026-09-19', '2026-09-19', 'assistenz', 12, 12], ['owd', '2026-10-04', '2026-10-11', 'assistenz', 23, 23],
  ['owd', '2027-02-14', '2027-02-21', 'tl', 23, 23], ['nx', '2027-03-03', '2027-03-03', 'assistenz', 9, 9],
  ['owd', '2027-04-11', '2027-04-18', 'assistenz', 20, 23], ['dsd', '2027-04-24', '2027-04-24', 'tl', 12, 12],
  ['dry', '2027-05-08', '2027-05-09', 'assistenz', 14, 14], ['owd', '2027-05-19', '2027-05-21', 'tl', 21, 23],
  ['aowd', '2027-06-12', '2027-06-20', 'assistenz', 11, 26], ['owd', '2027-06-27', '2027-07-04', 'tl', 8, 23],
  ['nx', '2027-07-14', '2027-07-14', 'tl', 0, 9], ['nav', '2027-08-07', '2027-08-08', 'assistenz', 0, 15],
  ['owd', '2027-08-29', '2027-09-05', 'tl', 0, 23], ['deep', '2027-09-18', '2027-09-19', 'assistenz', 0, 17],
  ['owd', '2027-10-03', '2027-10-10', 'tl', 0, 23],
  ['owd', '2028-04-09', '2028-04-16', 'tl', 0, 23], ['nx', '2028-05-03', '2028-05-03', 'tl', 0, 9], ['aowd', '2028-06-10', '2028-06-18', 'assistenz', 0, 26],
];

// Start, Ende und die Wochenenden dazwischen
function kurstage(von, bis) {
  const tage = [];
  for (let t = von; t <= bis; t = plus(t, 1)) if (t === von || t === bis || lies(t).getDay() % 6 === 0) tage.push(t);
  return tage;
}

export function beispiel(heute, typen) {
  const demo = `${heute.slice(0, 4)}-06-15`;
  // um ganze Wochen verschoben, damit die Wochentage bleiben
  const versatz = Math.round(tageZwischen('2027-06-15', demo) / 7) * 7;
  const eintraege = KURSE.map(([typ, start, ende, rolle, ok, alle]) => {
    const von = plus(start, versatz), bis = plus(ende, versatz);
    const kurz = typen.find(t => t.id === typ)?.kurz ?? typ.toUpperCase();
    const status = bis < demo ? 'vorbei' : von <= demo ? 'laeuft' : 'kommt';
    return { typ, kurz, titel: `${kurz} Nr. 4`, jahr: Number(von.slice(0, 4)), von, bis, tage: kurstage(von, bis), rolle, ok, alle, status };
  });
  return { heute: demo, eintraege };
}

// In der Vorschau merkt sich die Seite das Jahr selbst, der Stand bleibt unberührt
export function waehleJahr(jahr, { vorschau, ctx }) {
  if (!vorschau) ctx.aendere(z => { z.einstellungen.jahr = jahr; z.einstellungen.jahrIm = Number(ctx.heute().slice(0, 4)); });
}
