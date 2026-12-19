// Les jeux bonus (proposés après une partie réussie) : leur liste, leurs trois difficultés et leur
// logique, sans DOM. Les écrans sont dans bonus-ecran.js.

/** Les trois difficultés, choisies en haut du menu des jeux bonus (gardées dans le profil : child.bonusLevel). */
export const NIVEAUX_BONUS = [
  { id: 1, nom: 'Facile', etoiles: '⭐' },
  { id: 2, nom: 'Moyen', etoiles: '⭐⭐' },
  { id: 3, nom: 'Difficile', etoiles: '⭐⭐⭐' },
];

/** La difficulté de l'enfant : celle qu'il a choisie, sinon d'après sa classe. */
export function niveauBonus(child) {
  if ([1, 2, 3].includes(child?.bonusLevel)) return child.bonusLevel;
  if (['PS', 'MS', 'GS'].includes(child?.grade)) return 1;
  if (['CP', 'CE1'].includes(child?.grade)) return 2;
  return 3;
}

/** Les jeux bonus, dans l'ordre du menu. */
export const JEUX_BONUS = [
  { id: 'bulles', icone: '🫧', titre: 'Les bulles' },
  { id: 'paires', icone: '🃏', titre: 'Les paires' },
  { id: 'taupes', icone: '🐹', titre: 'Les taupes' },
  { id: 'puzzle', icone: '🧩', titre: 'Le puzzle' },
  { id: 'taquin', icone: '🔢', titre: 'Le taquin' },
  { id: 'musique', icone: '🎶', titre: 'La musique' },
  { id: 'morpion', icone: '❌', titre: 'Le morpion' },
  { id: 'aligne4', icone: '🔴', titre: 'Aligne 4' },
  { id: 'coloriage', icone: '🎨', titre: 'Le coloriage' },
];

/** Les réglages de chaque jeu pour chaque difficulté (index 0 : facile, 1 : moyen, 2 : difficile). */
export const REGLAGES_BONUS = {
  bulles: [
    { duree: 20, intervalle: 900, montee: [5.5, 7.5], taille: 92 },
    { duree: 20, intervalle: 650, montee: [4, 6], taille: 76 },
    { duree: 25, intervalle: 480, montee: [2.8, 4.2], taille: 62 },
  ],
  paires: [{ paires: 3, colonnes: 3 }, { paires: 6, colonnes: 4 }, { paires: 10, colonnes: 5 }],
  taupes: [
    { colonnes: 3, visible: 1600, duree: 30, herissons: false },
    { colonnes: 3, visible: 1100, duree: 30, herissons: true },
    { colonnes: 4, visible: 800, duree: 30, herissons: true },
  ],
  puzzle: [{ n: 2 }, { n: 3 }, { n: 4 }],
  taquin: [{ n: 3, melange: 12 }, { n: 3, melange: 80 }, { n: 4, melange: 160 }],
  musique: [{ touches: 3, but: 4, tempo: 800 }, { touches: 4, but: 6, tempo: 600 }, { touches: 4, but: 9, tempo: 430 }],
  morpion: [{ ordi: 'hasard' }, { ordi: 'malin' }, { ordi: 'parfait' }],
  aligne4: [{ profondeur: 0 }, { profondeur: 2 }, { profondeur: 6 }],
};

export function reglages(jeu, niveau) {
  const liste = REGLAGES_BONUS[jeu];
  return liste[Math.min(Math.max(niveau, 1), liste.length) - 1];
}

/** Ce que dit Estelle dans les jeux bonus (enregistré entier : scripts/voix/phrases.mjs). */
export const PHRASES_BONUS = {
  menu: 'Choisis ton jeu bonus !',
  bulles: 'Éclate les bulles !',
  paires: 'Retourne les cartes et trouve les paires !',
  pairesFin: 'Bravo, tu as trouvé toutes les paires !',
  taupes: 'Touche les taupes avant qu’elles se cachent !',
  taupesHerissons: 'Touche les taupes, mais pas les hérissons !',
  puzzle: 'Remets ton portrait dans l’ordre ! Touche deux pièces pour les échanger.',
  puzzleFin: 'Bravo, le puzzle est terminé !',
  taquin: 'Range les nombres dans l’ordre ! Touche une pièce à côté de la case vide.',
  taquinFin: 'Bravo, les nombres sont rangés !',
  musique: 'Écoute bien, puis répète la musique !',
  musiqueRate: 'Oups ! Ce n’était pas la bonne note.',
  musiqueFin: 'Bravo, tu as une super mémoire !',
  morpion: 'Aligne trois croix pour gagner !',
  aligne4: 'Aligne quatre pions pour gagner !',
  gagne: 'Bravo, tu as gagné !',
  perdu: 'Perdu ! Essaie encore.',
  nul: 'Match nul !',
  coloriage: 'Choisis une couleur, puis touche le dessin pour colorier.',
  coloriageFin: 'Quel joli dessin !',
};

/** Toutes les phrases fixes des jeux bonus (pour la voix naturelle). */
export function phrasesBonus() {
  return Object.values(PHRASES_BONUS);
}

// ---------------------------------------------------------------- Mélanges

function melanger(rng, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- Les paires

const IMAGES_PAIRES = ['🐶', '🐱', '🦊', '🐸', '🐵', '🐼', '🦁', '🐷', '🐰', '🐻', '🐢', '🐙', '🦋', '🐞', '🍓', '🍌'];

/** Les cartes des paires : chaque image deux fois, mélangées. */
export function paquetPaires(rng, paires) {
  const images = melanger(rng, IMAGES_PAIRES).slice(0, paires);
  return melanger(rng, [...images, ...images]);
}

// ---------------------------------------------------------------- Les taupes

/** Le prochain trou où sort une taupe (jamais deux fois de suite le même). */
export function prochainTrou(rng, trous, precedent = -1) {
  let i = Math.floor(rng() * trous);
  if (i === precedent) i = (i + 1 + Math.floor(rng() * (trous - 1))) % trous;
  return i;
}

// ---------------------------------------------------------------- Le taquin

/** La grille rangée : 1, 2, 3… puis la case vide (0). */
export function taquinRange(n) {
  return [...Array.from({ length: n * n - 1 }, (_, i) => i + 1), 0];
}

export function taquinResolu(grille) {
  return grille.every((v, i) => v === (i === grille.length - 1 ? 0 : i + 1));
}

/** Les cases voisines de la case `i` (haut, bas, gauche, droite). */
function voisins(i, n) {
  const r = Math.floor(i / n);
  const c = i % n;
  const out = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

/**
 * Toucher la pièce de la case `i` : si elle est sur la ligne ou la colonne de la case vide, elle
 * glisse vers elle (avec les pièces entre les deux). Renvoie la nouvelle grille, ou null.
 */
export function taquinBouge(grille, n, i) {
  const vide = grille.indexOf(0);
  if (i === vide || i < 0 || i >= grille.length) return null;
  const [rv, cv, ri, ci] = [Math.floor(vide / n), vide % n, Math.floor(i / n), i % n];
  if (rv !== ri && cv !== ci) return null;
  const pas = rv === ri ? (ci > cv ? 1 : -1) : (ri > rv ? n : -n);
  const g = [...grille];
  for (let k = vide; k !== i; k += pas) g[k] = g[k + pas];
  g[i] = 0;
  return g;
}

/** Une grille mélangée par des glissements au hasard (toujours faisable), jamais déjà rangée. */
export function taquinMelange(rng, n, coups) {
  let g = taquinRange(n);
  let avant = -1;
  for (let k = 0; k < coups || taquinResolu(g); k++) {
    const vide = g.indexOf(0);
    const choix = voisins(vide, n).filter((v) => v !== avant);
    const i = choix[Math.floor(rng() * choix.length)];
    g = taquinBouge(g, n, i);
    avant = vide;
  }
  return g;
}

// ---------------------------------------------------------------- La musique (répéter une suite de notes)

/** Les touches de la musique : une note, un animal et une couleur (jamais la couleur seule). */
export const TOUCHES_MUSIQUE = [
  { note: 392, image: '🐥', couleur: '#ffb020', nom: 'le poussin' },
  { note: 523, image: '🐸', couleur: '#2fbf5b', nom: 'la grenouille' },
  { note: 659, image: '🐳', couleur: '#3d7dff', nom: 'la baleine' },
  { note: 784, image: '🦄', couleur: '#c45cff', nom: 'la licorne' },
];

/** La musique à répéter : `longueur` notes parmi `touches` (jamais trois fois la même de suite). */
export function suiteMusique(rng, longueur, touches) {
  const out = [];
  while (out.length < longueur) {
    const t = Math.floor(rng() * touches);
    if (out.length >= 2 && out.at(-1) === t && out.at(-2) === t) continue;
    out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- Le morpion (l'enfant : X, l'ordinateur : O)

const LIGNES_MORPION = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

/** Le gagnant : { pion, ligne }, 'nul' si la grille est pleine, sinon null. */
export function gagnantMorpion(grille) {
  for (const ligne of LIGNES_MORPION) {
    const [a, b, c] = ligne;
    if (grille[a] && grille[a] === grille[b] && grille[a] === grille[c]) return { pion: grille[a], ligne };
  }
  return grille.every(Boolean) ? 'nul' : null;
}

const libres = (grille) => grille.flatMap((v, i) => (v ? [] : [i]));

/** Un coup qui gagne tout de suite pour `pion`, ou -1. */
function coupGagnant(grille, pion) {
  return libres(grille).find((i) => {
    const g = [...grille];
    g[i] = pion;
    return gagnantMorpion(g)?.pion === pion;
  }) ?? -1;
}

function minimaxMorpion(grille, tour) {
  const fin = gagnantMorpion(grille);
  if (fin === 'nul') return { score: 0 };
  if (fin) return { score: fin.pion === 'O' ? 10 : -10 };
  let best = null;
  for (const i of libres(grille)) {
    const g = [...grille];
    g[i] = tour;
    const { score } = minimaxMorpion(g, tour === 'O' ? 'X' : 'O');
    const s = score - Math.sign(score) * 0.01; // gagner vite, perdre tard
    if (!best || (tour === 'O' ? s > best.score : s < best.score)) best = { score: s, coup: i };
  }
  return best;
}

/** Le coup de l'ordinateur (O) : au hasard, « malin » (gagne ou bloque) ou parfait (imbattable). */
export function coupMorpion(grille, ordi, rng) {
  const choix = libres(grille);
  if (!choix.length) return -1;
  const auHasard = () => choix[Math.floor(rng() * choix.length)];
  if (ordi === 'hasard') {
    // il voit quand même une fois sur deux qu'il peut gagner
    const gagne = coupGagnant(grille, 'O');
    return gagne >= 0 && rng() < 0.5 ? gagne : auHasard();
  }
  if (ordi === 'malin') {
    const gagne = coupGagnant(grille, 'O');
    if (gagne >= 0) return gagne;
    const bloque = coupGagnant(grille, 'X');
    if (bloque >= 0 && rng() < 0.85) return bloque;
    if (!grille[4]) return 4;
    return auHasard();
  }
  return minimaxMorpion(grille, 'O').coup;
}

// ---------------------------------------------------------------- Aligne 4 (7 colonnes, 6 lignes ; l'enfant : 1, l'ordinateur : 2)

export const COLONNES_4 = 7;
export const LIGNES_4 = 6;

export const grilleVide4 = () => Array(COLONNES_4 * LIGNES_4).fill(0);

/** La ligne où tombe un pion dans la colonne `c` (la plus basse libre), ou -1 si elle est pleine. */
export function ligneLibre4(grille, c) {
  for (let r = LIGNES_4 - 1; r >= 0; r--) if (!grille[r * COLONNES_4 + c]) return r;
  return -1;
}

/** Pose un pion : la nouvelle grille et la case, ou null si la colonne est pleine. */
export function joue4(grille, c, pion) {
  const r = ligneLibre4(grille, c);
  if (r < 0) return null;
  const g = [...grille];
  g[r * COLONNES_4 + c] = pion;
  return { grille: g, case: r * COLONNES_4 + c };
}

const DIRECTIONS_4 = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** Le gagnant : { pion, cases } (les quatre pions alignés), 'nul' si la grille est pleine, sinon null. */
export function gagnant4(grille) {
  for (let r = 0; r < LIGNES_4; r++) {
    for (let c = 0; c < COLONNES_4; c++) {
      const p = grille[r * COLONNES_4 + c];
      if (!p) continue;
      for (const [dr, dc] of DIRECTIONS_4) {
        const cases = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
        if (cases.every(([rr, cc]) => rr >= 0 && rr < LIGNES_4 && cc >= 0 && cc < COLONNES_4 && grille[rr * COLONNES_4 + cc] === p)) {
          return { pion: p, cases: cases.map(([rr, cc]) => rr * COLONNES_4 + cc) };
        }
      }
    }
  }
  return grille.every(Boolean) ? 'nul' : null;
}

const colonnesJouables = (grille) => Array.from({ length: COLONNES_4 }, (_, c) => c).filter((c) => ligneLibre4(grille, c) >= 0);

/** La valeur d'une position pour l'ordinateur (2) : les alignements de 2 et 3 pions encore possibles, et le centre. */
function valeur4(grille) {
  let score = 0;
  for (let r = 0; r < LIGNES_4; r++) if (grille[r * COLONNES_4 + 3] === 2) score += 3; else if (grille[r * COLONNES_4 + 3] === 1) score -= 3;
  for (let r = 0; r < LIGNES_4; r++) {
    for (let c = 0; c < COLONNES_4; c++) {
      for (const [dr, dc] of DIRECTIONS_4) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= LIGNES_4 || ec < 0 || ec >= COLONNES_4) continue;
        let moi = 0;
        let lui = 0;
        for (let k = 0; k < 4; k++) {
          const v = grille[(r + dr * k) * COLONNES_4 + c + dc * k];
          if (v === 2) moi++;
          else if (v === 1) lui++;
        }
        if (moi && lui) continue;
        score += [0, 1, 5, 50][moi] || 0;
        score -= [0, 1, 6, 80][lui] || 0;
      }
    }
  }
  return score;
}

function alphaBeta4(grille, profondeur, alpha, beta, tour) {
  const fin = gagnant4(grille);
  if (fin === 'nul') return 0;
  if (fin) return fin.pion === 2 ? 100000 + profondeur : -100000 - profondeur;
  if (profondeur === 0) return valeur4(grille);
  const ordre = colonnesJouables(grille).sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));
  if (tour === 2) {
    let best = -Infinity;
    for (const c of ordre) {
      best = Math.max(best, alphaBeta4(joue4(grille, c, 2).grille, profondeur - 1, alpha, beta, 1));
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const c of ordre) {
    best = Math.min(best, alphaBeta4(joue4(grille, c, 1).grille, profondeur - 1, alpha, beta, 2));
    beta = Math.min(beta, best);
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * La colonne jouée par l'ordinateur (2). Profondeur 0 : presque au hasard (il gagne s'il le peut une
 * fois sur deux) ; 2 : il gagne ou bloque ; davantage : il prévoit plusieurs coups à l'avance.
 */
export function coup4(grille, profondeur, rng) {
  const choix = colonnesJouables(grille);
  if (!choix.length) return -1;
  const gagneAvec = (pion) => choix.find((c) => gagnant4(joue4(grille, c, pion).grille)?.pion === pion) ?? -1;
  if (profondeur === 0) {
    const gagne = gagneAvec(2);
    return gagne >= 0 && rng() < 0.5 ? gagne : choix[Math.floor(rng() * choix.length)];
  }
  const gagne = gagneAvec(2);
  if (gagne >= 0) return gagne;
  const bloque = gagneAvec(1);
  if (bloque >= 0) return bloque;
  let best = -Infinity;
  let meilleurs = [];
  for (const c of choix) {
    const v = alphaBeta4(joue4(grille, c, 2).grille, profondeur - 1, -Infinity, Infinity, 1);
    if (v > best) {
      best = v;
      meilleurs = [c];
    } else if (v === best) meilleurs.push(c);
  }
  return meilleurs[Math.floor(rng() * meilleurs.length)];
}
