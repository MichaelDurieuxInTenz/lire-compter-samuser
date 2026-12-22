import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effacerTout } from '../app/js/effacement.js';
import { addChild, defaultStore, loadStore, saveStore } from '../app/js/storage.js';
import { sourceApp } from './aides-source.js';

/** Un faux localStorage, qu'on peut parcourir comme le vrai. */
function magasin(contenu = {}) {
  const data = new Map(Object.entries(contenu));
  return {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    cles: () => [...data.keys()],
  };
}

test('tout effacer : profils, code parental, séance et histoires ; pas ce qui n’est pas à l’app', async () => {
  const local = magasin({ 'lire-et-compter:barriere': '{}', 'lire-et-compter:voix-complete': 'x', autre: 'gardé' });
  const session = magasin({ playing: '1' });
  const store = defaultStore();
  addChild(store, { name: 'Alice', look: 'fille', grade: 'CP' });
  saveStore(store, local);
  let voix = 0;
  assert.equal(await effacerTout({ local, session, voix: async () => { voix += 1; return true; } }), true);
  assert.deepEqual(local.cles(), ['autre']);
  assert.deepEqual(session.cles(), []);
  assert.equal(voix, 1);
  assert.equal(loadStore(local).order.length, 0);
});

test('tout effacer : un échec est dit, jamais caché', async () => {
  assert.equal(await effacerTout({ local: magasin(), session: magasin(), voix: async () => false }), false);
});

test('vie privée : l’app ne parle qu’à son propre site', () => {
  const page = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const csp = page.match(/Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'self'/);
  assert.doesNotMatch(csp, /https?:/);
  // seules adresses d'autres sites dans le code : les liens de la page « Vie privée » (et les espaces de noms SVG)
  const adresses = [...sourceApp().matchAll(/https?:\/\/([\w.-]+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(adresses)].sort(), ['www.cloudflare.com', 'www.cnil.fr', 'www.w3.org']);
  assert.doesNotMatch(sourceApp(), /document\.cookie|sendBeacon|XMLHttpRequest|new WebSocket/);
});
