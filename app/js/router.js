// Kleiner Hash-Router. Kein DOM-Zugriff beim Laden, damit node ihn testen kann.
const SCREENS = ['kurse', 'kurs', 'neu', 'grundlisten', 'kurstypen', 'einstellungen', 'einlesen', 'kennzahlen'];

export function route(hash) {
  const [name, id] = String(hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
  if (!SCREENS.includes(name) || (name === 'kurs' && !id)) return { screen: 'kurse', id: null };
  try {
    return { screen: name, id: id ? decodeURIComponent(id) : null };
  } catch { return { screen: 'kurse', id: null }; } // verstümmelte Adresse
}

// Wechsel mit Wache: ungespeicherte Änderungen dürfen den Wechsel ablehnen, auch bei der Zurück-Taste.
export function erstelleRouter({ lies, setze, zeige }) {
  let aktuell = lies(), pruefe = null, dreckig = null, fragt = false;
  return {
    verlassenErlaubt(fn, istGeaendert) { pruefe = fn; dreckig = fn ? istGeaendert : null; },
    ungespeichert: () => !!dreckig?.(),
    async wechsel() {
      // fragt: weitere Wechsel warten auf die Antwort. Gleich: Echo vom Zurücksetzen.
      if (fragt || lies() === aktuell) return;
      if (pruefe) {
        fragt = true;
        const ja = await pruefe();
        fragt = false;
        if (!ja) { if (lies() !== aktuell) setze(aktuell); return; }
        pruefe = dreckig = null;
      }
      aktuell = lies();
      zeige(aktuell);
    },
  };
}
