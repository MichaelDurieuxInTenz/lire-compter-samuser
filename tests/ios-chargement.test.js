import test from 'node:test';
import assert from 'node:assert/strict';
import { premierChargement } from '../scripts/ios-chargement.mjs';

const base = 'http://localhost:8080/';

/** Un faux Safari : `ouvertures`, ce que fait chaque demande (une erreur, ou les adresses vues ensuite, une par seconde). */
function essai(ouvertures) {
  const vu = { demandes: 0, secondes: 0, journal: [] };
  let suite = ['about:blank'];
  return [vu, premierChargement({
    base,
    ouvrir: async () => {
      const o = ouvertures[Math.min(vu.demandes++, ouvertures.length - 1)];
      if (o.adresses) suite = [...o.adresses];
      if (o.erreur) throw new Error(o.erreur);
    },
    adresse: async () => (suite.length > 1 ? suite.shift() : suite[0]),
    pause: async () => { vu.secondes++; },
    dire: (texte) => vu.journal.push(texte),
  })];
}

test('simulateur iOS : l’app ouverte du premier coup, le parcours part tout de suite', async () => {
  const [vu, fin] = essai([{ adresses: [base] }]);
  await fin;
  assert.deepEqual(vu, { demandes: 1, secondes: 0, journal: [] });
});

test('simulateur iOS : délai dépassé, puis page vide annoncée ouverte (iPad mini, 1.28.1) : on attend l’app', async () => {
  const [vu, fin] = essai([{ erreur: 'POST /url : timeout' }, { adresses: ['about:blank'] }, { adresses: ['about:blank', 'about:blank', base] }]);
  await fin;
  assert.equal(vu.demandes, 3);
  assert.equal(vu.secondes, 30 + 30 + 2);
});

test('simulateur iOS : délai dépassé, mais l’app arrive : pas de nouvelle demande', async () => {
  const [vu, fin] = essai([{ erreur: 'POST /url : timeout', adresses: ['about:blank', base] }]);
  await fin;
  assert.equal(vu.demandes, 1);
});

test('simulateur iOS : l’app qui ne s’ouvre jamais, ou une autre erreur, reste un échec', async () => {
  await assert.rejects(essai([{ adresses: ['about:blank'] }])[1], /ne s’ouvre pas dans Safari \(page : « about:blank »\)/);
  const [vu, fin] = essai([{ erreur: 'invalid session id' }]);
  await assert.rejects(fin, /invalid session id/);
  assert.equal(vu.demandes, 1);
});
