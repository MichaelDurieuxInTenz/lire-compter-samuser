import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coup4, coupMorpion, gagnant4, gagnantMorpion, grilleVide4, JEUX_BONUS, joue4, niveauBonus, NIVEAUX_BONUS, paquetPaires,
  PHRASES_BONUS, phrasesBonus, prochainTrou, REGLAGES_BONUS, reglages, suiteMusique, taquinBouge, taquinMelange, taquinRange,
  taquinResolu, TOUCHES_MUSIQUE,
} from '../app/js/bonus.js';
import { createRng } from '../app/js/random.js';

test('chaque jeu bonus a ses trois difficultés', () => {
  assert.equal(NIVEAUX_BONUS.length, 3);
  assert.equal(new Set(JEUX_BONUS.map((j) => j.id)).size, JEUX_BONUS.length);
  for (const [id, liste] of Object.entries(REGLAGES_BONUS)) {
    assert.ok(JEUX_BONUS.some((j) => j.id === id), id);
    assert.equal(liste.length, 3, id);
  }
  assert.equal(reglages('taquin', 9), REGLAGES_BONUS.taquin[2]);
});

test('la difficulté : celle choisie, sinon d’après la classe', () => {
  assert.equal(niveauBonus({ grade: 'MS' }), 1);
  assert.equal(niveauBonus({ grade: 'CP' }), 2);
  assert.equal(niveauBonus({ grade: 'CM2' }), 3);
  assert.equal(niveauBonus({ grade: 'MS', bonusLevel: 3 }), 3);
  assert.equal(niveauBonus({ grade: 'CP', bonusLevel: 7 }), 2);
});

test('les phrases des jeux bonus sont des phrases entières', () => {
  for (const p of phrasesBonus()) assert.match(p, /[.!?]$/, p);
  assert.equal(PHRASES_BONUS.menu, 'Choisis ton jeu bonus !'); // déjà enregistrée
});

test('paires : chaque image deux fois', () => {
  const rng = createRng(3);
  for (const { paires } of REGLAGES_BONUS.paires) {
    const cartes = paquetPaires(rng, paires);
    assert.equal(cartes.length, paires * 2);
    const compte = {};
    for (const c of cartes) compte[c] = (compte[c] || 0) + 1;
    assert.ok(Object.values(compte).every((n) => n === 2));
  }
});

test('taupes : jamais deux fois le même trou de suite', () => {
  const rng = createRng(5);
  let avant = -1;
  for (let k = 0; k < 500; k++) {
    const i = prochainTrou(rng, 9, avant);
    assert.ok(i >= 0 && i < 9 && i !== avant);
    avant = i;
  }
});

test('taquin : une pièce glisse vers la case vide (avec celles entre les deux)', () => {
  const g = taquinRange(3); // 1 2 3 / 4 5 6 / 7 8 _
  assert.ok(taquinResolu(g));
  assert.equal(taquinBouge(g, 3, 0), null); // ni sur la ligne ni sur la colonne
  assert.deepEqual(taquinBouge(g, 3, 6), [1, 2, 3, 4, 5, 6, 0, 7, 8]); // deux pièces glissent
  assert.deepEqual(taquinBouge(g, 3, 5), [1, 2, 3, 4, 5, 0, 7, 8, 6]);
});

test('taquin : mélangé, jamais rangé, toujours faisable', () => {
  const rng = createRng(11);
  for (const { n, melange } of REGLAGES_BONUS.taquin) {
    const g = taquinMelange(rng, n, melange);
    assert.equal(g.length, n * n);
    assert.ok(!taquinResolu(g));
    assert.deepEqual([...g].sort((a, b) => a - b), taquinRange(n).sort((a, b) => a - b));
    // faisable : parité des inversions (taille impaire) ou inversions + ligne de la case vide (taille paire)
    const nums = g.filter(Boolean);
    let inv = 0;
    for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] > nums[j]) inv++;
    const ligneVideDuBas = n - Math.floor(g.indexOf(0) / n);
    assert.ok(n % 2 ? inv % 2 === 0 : (inv + ligneVideDuBas) % 2 === 1, `taquin ${n} infaisable`);
  }
});

test('musique : des notes des touches en jeu, jamais trois fois la même de suite', () => {
  const rng = createRng(2);
  const s = suiteMusique(rng, 200, 3);
  assert.ok(s.every((t) => t >= 0 && t < 3));
  for (let i = 2; i < s.length; i++) assert.ok(!(s[i] === s[i - 1] && s[i] === s[i - 2]));
  assert.ok(TOUCHES_MUSIQUE.every((t) => t.image && t.nom && t.note));
});

test('morpion : gagnant, nul, et l’ordinateur malin gagne ou bloque', () => {
  assert.deepEqual(gagnantMorpion(['X', 'X', 'X', null, null, null, null, null, null]).ligne, [0, 1, 2]);
  assert.equal(gagnantMorpion(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), 'nul');
  const rng = createRng(1);
  assert.equal(coupMorpion(['O', 'O', null, 'X', 'X', null, null, null, null], 'malin', rng), 2); // gagne
  assert.equal(coupMorpion(['X', null, null, 'X', 'O', null, null, null, null], 'parfait', rng), 6); // bloque
});

/** Toutes les parties possibles de l'enfant (X, qui commence) contre l'ordinateur parfait. */
function enfantGagneParfois(grille) {
  for (let i = 0; i < 9; i++) {
    if (grille[i]) continue;
    const g = [...grille];
    g[i] = 'X';
    const fin = gagnantMorpion(g);
    if (fin?.pion === 'X') return true;
    if (fin) continue;
    g[coupMorpion(g, 'parfait', () => 0)] = 'O';
    if (gagnantMorpion(g)) continue;
    if (enfantGagneParfois(g)) return true;
  }
  return false;
}

test('morpion difficile : l’ordinateur est imbattable', () => {
  assert.equal(enfantGagneParfois(Array(9).fill(null)), false);
});

test('aligne 4 : les pions tombent, quatre alignés gagnent', () => {
  let g = grilleVide4();
  for (let k = 0; k < 6; k++) g = joue4(g, 0, 1 + (k % 2)).grille;
  assert.equal(joue4(g, 0, 1), null); // colonne pleine
  g = grilleVide4();
  for (const c of [0, 1, 2]) g = joue4(g, c, 1).grille;
  assert.equal(gagnant4(g), null);
  g = joue4(g, 3, 1).grille;
  assert.deepEqual(gagnant4(g).cases, [35, 36, 37, 38]);
  // diagonale
  g = grilleVide4();
  for (const [c, n] of [[0, 0], [1, 1], [2, 2], [3, 3]]) {
    for (let k = 0; k < n; k++) g = joue4(g, c, 2).grille;
    g = joue4(g, c, 1).grille;
  }
  assert.equal(gagnant4(g).pion, 1);
});

test('aligne 4 : l’ordinateur gagne quand il peut, et bloque (moyen et difficile)', () => {
  const rng = createRng(4);
  let g = grilleVide4();
  for (const c of [0, 1, 2]) g = joue4(g, c, 2).grille; // l'ordinateur a trois pions en bas
  for (const c of [0, 1]) g = joue4(g, c, 1).grille;
  assert.equal(coup4(g, 2, rng), 3);
  g = grilleVide4();
  for (const c of [2, 3, 4]) g = joue4(g, c, 1).grille; // l'enfant menace des deux côtés
  for (const c of [2, 3]) g = joue4(g, c, 2).grille;
  assert.ok([1, 5].includes(coup4(g, 6, rng)));
});

test('aligne 4 difficile : l’ordinateur bat un joueur au hasard', () => {
  const rng = createRng(9);
  let victoires = 0;
  for (let partie = 0; partie < 6; partie++) {
    let g = grilleVide4();
    let fin = null;
    while (!fin) {
      const libres = [0, 1, 2, 3, 4, 5, 6].filter((c) => joue4(g, c, 1));
      g = joue4(g, libres[Math.floor(rng() * libres.length)], 1).grille;
      fin = gagnant4(g);
      if (fin) break;
      g = joue4(g, coup4(g, 6, rng), 2).grille;
      fin = gagnant4(g);
    }
    if (fin?.pion === 2) victoires++;
  }
  assert.equal(victoires, 6);
});
