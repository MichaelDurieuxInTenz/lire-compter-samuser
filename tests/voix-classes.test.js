import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROGRAMS } from '../app/js/programs.js';
import { morceauxDuPaquet, reseauCompte, sonsVoulus } from '../app/js/voix-telechargement.js';

const lire = (nom) => JSON.parse(readFileSync(new URL(`../app/voix/${nom}`, import.meta.url), 'utf8'));
const manifeste = lire('manifest.json');
const repartition = lire('classes.json');
const relancer = 'relancer node scripts/voix/classes.mjs';

test('voix par classe : chaque son de chaque paquet est réparti, pour toutes les classes', () => {
  assert.deepEqual(repartition.classes, Object.keys(PROGRAMS));
  assert.deepEqual(Object.keys(repartition.paquets).sort(), manifeste.paquets.map((p) => p.nom).sort(), relancer);
  for (const { nom, sons } of manifeste.paquets) assert.match(repartition.paquets[nom], new RegExp(`^[0-9a-f]{${sons.length * 2}}$`), relancer);
});

test('voix par classe : bien moins que tout, deux classes en demandent plus qu’une, le prénom est compris', () => {
  const voulus = (classes, prenoms) => sonsVoulus({ paquets: manifeste.paquets, repartition, classes, prenoms });
  const [ps, cp, deux] = [voulus(['PS']), voulus(['CP']), voulus(['PS', 'CP'])];
  assert.ok(ps.size > 2000 && ps.size < manifeste.sons * 0.25, `PS : ${ps.size} sons`);
  assert.ok(cp.size > ps.size && cp.size < manifeste.sons * 0.6, `CP : ${cp.size} sons`);
  assert.equal(deux.size, new Set([...ps, ...cp]).size);
  assert.ok(ps.has(manifeste.clips['fr|1|Essaie encore !']), 'les encouragements servent à toutes les classes');
  assert.ok(voulus(['PS'], ['fr/prenom.mp3']).has('fr/prenom.mp3'));
});

test('voix par classe : un paquet plus récent que la répartition est pris en entier', () => {
  const paquets = [{ nom: 'nouveau', sons: [['fr/a.mp3', 10], ['fr/b.mp3', 10]] }];
  assert.deepEqual([...sonsVoulus({ paquets, repartition: { classes: ['PS'], paquets: {} }, classes: ['PS'] })], ['fr/a.mp3', 'fr/b.mp3']);
});

test('morceaux d’un paquet : les sons proches ensemble, les autres à part, tout si presque tout manque', () => {
  const sons = [['a', 1000], ['b', 1000], ['c', 90000], ['d', 1000], ['e', 1000]];
  const deux = morceauxDuPaquet(sons, (f) => 'ade'.includes(f));
  assert.deepEqual(deux.map(({ debut, fin }) => [debut, fin]), [[0, 1000], [92000, 94000]]);
  assert.deepEqual(deux[1].sons.map((s) => [s.file, s.debut, s.fin]), [['d', 92000, 93000], ['e', 93000, 94000]]);
  const colle = morceauxDuPaquet([['a', 1000], ['b', 1000], ['c', 1000], ['z', 90000]], (f) => 'ac'.includes(f));
  assert.deepEqual(colle.map((m) => m.sons.map((s) => s.file)), [['a', 'b', 'c']]);
  assert.equal(morceauxDuPaquet(sons, () => true)[0].entier, true);
  assert.deepEqual(morceauxDuPaquet(sons, () => false), []);
});

test('réseau compté : rien d’avance sur les données mobiles', () => {
  assert.equal(reseauCompte(undefined), false, 'iPhone : le navigateur ne le dit pas');
  assert.equal(reseauCompte({ type: 'wifi' }), false);
  assert.equal(reseauCompte({ type: 'cellular' }), true);
  assert.equal(reseauCompte({ type: 'wifi', saveData: true }), true);
});
