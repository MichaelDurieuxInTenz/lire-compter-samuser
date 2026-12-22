import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceDuRetour, suivreGeste } from '../app/js/geste-retour.js';

/** Un doigt qui passe par ces points, sur un iPhone (390 points de large). */
function glisser(points) {
  const geste = suivreGeste();
  const [[x, y], ...suite] = points;
  geste.debut({ x, y, t: 100, largeur: 390 });
  for (const [a, b, t = 110] of suite) geste.bouge({ x: a, y: b, t });
  return geste.fin();
}

test('glisser depuis le bord gauche vers la droite : écran précédent', () => {
  assert.equal(glisser([[5, 400], [60, 405], [130, 410]]), true);
  assert.equal(glisser([[28, 400], [80, 380], [200, 370]]), true, 'un peu de travers');
});

test('un point du geste d’avant, livré en retard, ne compte pas', () => {
  assert.equal(glisser([[5, 60], [40, 60], [380, 300, 50], [130, 60]]), true);
  assert.equal(glisser([[5, 60], [130, 60, 50]]), false);
});

test('ce qui n’est pas un retour', () => {
  assert.equal(glisser([[120, 400], [200, 400], [320, 400]]), false, 'pas depuis le bord');
  assert.equal(glisser([[5, 400], [40, 400]]), false, 'trop court');
  assert.equal(glisser([[5, 400], [130, 400], [30, 400]]), false, 'revenu au bord : annulé');
  assert.equal(glisser([[5, 400], [10, 460], [130, 470]]), false, 'vers le bas : la page défile');
  assert.equal(glisser([[385, 400], [200, 400], [20, 400]]), false, 'dans l’autre sens');
});

test('la distance suit la largeur de l’écran, sans excès', () => {
  assert.deepEqual([320, 390, 1366].map(distanceDuRetour), [80, 97.5, 160]);
});
