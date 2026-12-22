import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROGRAMS } from '../app/js/programs.js';
import { economiseur, planDesPaquets, sonsVoulus } from '../app/js/voix-telechargement.js';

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

test('ordre du téléchargement : les paquets les plus utiles aux enfants d’abord, puis tous les autres', () => {
  const paquets = [{ nom: 'p1', sons: [['a', 10], ['b', 30]] }, { nom: 'p2', sons: [['c', 10], ['d', 10]] }, { nom: 'p3', sons: [['e', 10]] }];
  const plan = planDesPaquets(paquets, new Set(['p3']), new Set(['a', 'c', 'e']));
  assert.deepEqual(plan.map(({ nom, octets, voulus }) => [nom, octets, voulus]), [['p2', 20, 1], ['p1', 40, 1]], 'un paquet déjà gardé n’est pas redemandé');
  // les vrais paquets, pour chaque classe : tous, une fois chacun, et bien plus de sons de la classe dans la première moitié
  for (const classe of repartition.classes) {
    const voulus = sonsVoulus({ paquets: manifeste.paquets, repartition, classes: [classe] });
    const vrais = planDesPaquets(manifeste.paquets, new Set(), voulus);
    assert.equal(new Set(vrais.map((p) => p.nom)).size, manifeste.paquets.length);
    const compte = (liste) => liste.reduce((n, { sons }) => n + sons.filter(([f]) => voulus.has(f)).length, 0);
    assert.ok(compte(vrais.slice(0, 24)) > compte(vrais) * 0.6, `${classe} : ${compte(vrais.slice(0, 24))} sur ${compte(vrais)}`);
  }
});

test('économiseur de données : rien d’avance ; sinon, tout, quel que soit le réseau', () => {
  assert.equal(economiseur(undefined), false, 'iPhone : le navigateur ne le dit pas');
  assert.equal(economiseur({ type: 'cellular' }), false);
  assert.equal(economiseur({ type: 'wifi', saveData: true }), true);
});
