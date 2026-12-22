import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROGRAMS } from '../app/js/programs.js';
import { economiseur, morceauxDuPaquet, planDesPaquets, sonsVoulus } from '../app/js/voix-telechargement.js';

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

test('ordre du téléchargement : la classe des enfants d’abord, puis tout le reste', () => {
  const paquets = [{ nom: 'p1', sons: [['a', 50000], ['b', 50000], ['c', 50000]] }, { nom: 'p2', sons: [['d', 50000], ['e', 50000]] }];
  const plan = planDesPaquets(paquets, (f) => f !== 'e', new Set(['b', 'e']));
  assert.deepEqual(plan.map((m) => [m.nom, m.sons.map((s) => s.file).join('')]), [['p1', 'b'], ['p1', 'a'], ['p1', 'c'], ['p2', 'd']]);
  // les vrais paquets, pour le CP : tous les sons, une fois chacun, et ceux du CP avant les autres
  const cp = sonsVoulus({ paquets: manifeste.paquets, repartition, classes: ['CP'] });
  const plans = planDesPaquets(manifeste.paquets, () => true, cp);
  const vrais = [...new Set(plans.flatMap((m) => m.sons.map((s) => s.file)))]; // un son entre deux morceaux peut être repris
  const tous = manifeste.paquets.flatMap((p) => p.sons.map(([f]) => f));
  assert.equal(vrais.length, tous.length);
  assert.ok(plans.reduce((somme, m) => somme + m.fin - m.debut, 0) < manifeste.octets * 1.1, 'presque rien n’est demandé deux fois');
  const dernier = vrais.reduce((max, f, i) => (cp.has(f) ? i : max), 0);
  assert.ok(dernier < tous.length * 0.75, `dernier son du CP : ${dernier} sur ${tous.length}`);
});

test('économiseur de données : rien d’avance ; sinon, tout, quel que soit le réseau', () => {
  assert.equal(economiseur(undefined), false, 'iPhone : le navigateur ne le dit pas');
  assert.equal(economiseur({ type: 'cellular' }), false);
  assert.equal(economiseur({ type: 'wifi', saveData: true }), true);
});
