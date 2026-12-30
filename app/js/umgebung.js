// Echt oder Test. Der Testserver setzt TLC_TEST, sonst niemand.
export const umgebung = flag => flag === true
  ? { test: true, db: 'tlcheck-test', kanal: 'tlc-test-stand' }
  : { test: false, db: 'tlcheck', kanal: 'tlc-stand' };

export const UMGEBUNG = umgebung(globalThis.TLC_TEST);
