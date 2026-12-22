import test from 'node:test';
import assert from 'node:assert/strict';
import { laisserPasserLaMiseAJour } from '../app/js/mise-a-jour.js';

/** Remplace le service worker du navigateur le temps d'un essai ; renvoie le temps d'attente. */
async function attente(t, etats) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const avant = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let vus = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: etats && { getRegistration: async () => etats[Math.min(vus++, etats.length - 1)] } } });
  let fini = false;
  let ms = 0;
  laisserPasserLaMiseAJour().then(() => { fini = true; });
  for (; ms < 200000; ms += 500) {
    for (let i = 0; i < 10; i++) await Promise.resolve();
    if (fini) break;
    t.mock.timers.tick(500);
  }
  Object.defineProperty(globalThis, 'navigator', avant);
  return ms;
}

test('chargement en arrière-plan : pas d’attente sans mise à jour', async (t) => {
  assert.equal(await attente(t, null), 0, 'navigateur sans service worker');
  t.mock.timers.reset();
  assert.equal(await attente(t, [undefined]), 0, 'pas encore installé');
  t.mock.timers.reset();
  assert.equal(await attente(t, [{ active: {} }]), 0, 'installé, à jour');
});

test('chargement en arrière-plan : il attend que la nouvelle version ait pris la main, jamais plus d’une minute', async (t) => {
  assert.equal(await attente(t, [{ active: {}, installing: {} }, { active: {}, waiting: {} }, { active: {} }]), 1000);
  t.mock.timers.reset();
  assert.equal(await attente(t, [{ active: {}, waiting: {} }]), 60000);
});
