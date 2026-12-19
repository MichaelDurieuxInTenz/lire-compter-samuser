// Les écrans des jeux bonus : le menu (avec sa difficulté) et chaque jeu. La logique est dans bonus.js.
// main.js passe ses aides (deps) : show, topBar, say (la voix de l'enfant qui joue), child, save,
// avatar, keyButton, rng, starCounter, shuffle, calme (mode calme ou sans chrono : jeux de rapidité plus lents),
// quitter (ce qu'il faut arrêter en quittant l'écran), back (retour après le jeu bonus).

import { h } from './render.js';
import { pick } from './random.js';
import { playNote, playSound } from './sounds.js';
import {
  COLONNES_4, coup4, coupMorpion, gagnant4, gagnantMorpion, grilleVide4, JEUX_BONUS, joue4, LIGNES_4, niveauBonus, NIVEAUX_BONUS,
  paquetPaires, PHRASES_BONUS, prochainTrou, reglages, suiteMusique, taquinBouge, taquinMelange, taquinResolu, TOUCHES_MUSIQUE,
} from './bonus.js';

const JEUX = {
  bulles: bullesJeu, paires: pairesJeu, taupes: taupesJeu, puzzle: puzzleJeu, taquin: taquinJeu,
  musique: musiqueJeu, morpion: morpionJeu, aligne4: aligne4Jeu, coloriage: coloriageJeu,
};

/** Le menu : la difficulté (facile, moyen, difficile), puis les jeux. */
export function menuBonus(deps) {
  const { show, topBar, say, child, save, back, starCounter } = deps;
  const niveau = niveauBonus(child());
  const choix = h('div', { class: 'bonus-levels', role: 'group', 'aria-label': 'Difficulté' },
    NIVEAUX_BONUS.map(({ id, nom, etoiles }) => h('button', {
      class: id === niveau ? 'bonus-level on' : 'bonus-level',
      type: 'button',
      'data-bonus-level': id,
      'aria-pressed': String(id === niveau),
      onclick: () => {
        child().bonusLevel = id;
        save();
        for (const b of choix.children) {
          const on = Number(b.dataset.bonusLevel) === id;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
        }
        playSound('tap');
      },
    }, h('span', { class: 'bonus-level-stars', 'aria-hidden': 'true' }, etoiles), h('span', {}, nom))));
  show(h('main', { class: 'screen bonus' },
    topBar({ onBack: back, title: '🎁 Jeu bonus', right: starCounter() }),
    choix,
    h('div', { class: 'bonus-grid' },
      JEUX_BONUS.map(({ id, icone, titre }) => h('button', { class: 'game-card bonus-card', 'data-bonus': id, onclick: () => lancer(deps, id) },
        h('span', { class: 'game-icon', 'aria-hidden': 'true' }, icone), h('span', { class: 'game-title' }, titre))))));
  say(PHRASES_BONUS.menu);
}

function lancer(deps, id) {
  JEUX[id](deps, niveauBonus(deps.child()));
}

/** L'écran d'un jeu bonus : la barre (quitter, titre ou score), puis le jeu. */
function ecran(deps, { id, titre, hud, contenu, aide }) {
  const { show, topBar, back } = deps;
  const info = JEUX_BONUS.find((j) => j.id === id);
  show(h('main', { class: `screen bonus-play bonus-${id}`, 'data-bonus-game': id },
    topBar({ onBack: back, backLabel: 'Quitter', title: hud || titre || `${info.icone} ${info.titre}` }),
    aide ? h('p', { class: 'album-info bonus-aide' }, aide) : null,
    contenu));
}

/**
 * La fin d'un jeu : le résultat, puis « Rejouer », « Plus difficile » (une victoire avant le niveau
 * difficile) et « Continuer ».
 */
function fin(deps, id, niveau, message, { gagne = true, parole } = {}) {
  const screen = document.querySelector('.screen.bonus-play');
  if (!screen || screen.querySelector('.bonus-fin')) return;
  const plusDur = gagne && niveau < 3;
  const panneau = h('div', { class: 'bonus-fin', role: 'status' },
    h('div', { class: 'bonus-fin-card' },
      h('p', { class: 'bonus-fin-message' }, message),
      h('div', { class: 'bonus-fin-actions' },
        h('button', { class: 'big-btn primary', type: 'button', 'data-bonus-again': '', onclick: () => JEUX[id](deps, niveau) }, '🔁 Rejouer'),
        plusDur
          ? h('button', {
            class: 'big-btn', type: 'button', 'data-bonus-harder': '',
            onclick: () => {
              deps.child().bonusLevel = niveau + 1;
              deps.save();
              JEUX[id](deps, niveau + 1);
            },
          }, '⬆️ Plus difficile')
          : null,
        h('button', { class: 'big-btn', type: 'button', onclick: deps.back }, 'Continuer'))));
  screen.append(panneau);
  panneau.querySelector('button').focus({ preventScroll: true });
  playSound(gagne ? 'fanfare' : 'error');
  if (parole) deps.say(parole);
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// ---------------------------------------------------------------- Les bulles

function bullesJeu(deps, niveau) {
  const r = reglages('bulles', niveau);
  const lent = deps.calme() ? 1.4 : 1;
  let popped = 0;
  let left = r.duree;
  const field = h('div', { class: 'bubble-field' });
  const score = h('span', { class: 'bubble-score', 'aria-live': 'polite' }, '0');
  const clock = h('span', { class: 'bubble-clock' }, `${left} s`);
  const spawn = () => {
    const [a, b] = r.montee;
    const bulle = h('button', {
      class: 'pop-bubble',
      'aria-label': 'Bulle',
      style: {
        left: `${3 + Math.random() * 82}%`, animationDuration: `${(a + Math.random() * (b - a)) * lent}s`,
        '--hue': Math.floor(Math.random() * 360), '--size': `${r.taille}px`,
      },
    }, pick(deps.rng, ['⭐', '🐟', '🍎', '🌸', '🦋', '']));
    const pop = () => {
      if (bulle.classList.contains('popped')) return;
      bulle.classList.add('popped');
      popped++;
      score.textContent = String(popped);
      playSound('tap');
      setTimeout(() => bulle.remove(), 250);
    };
    bulle.addEventListener('pointerdown', pop);
    bulle.addEventListener('click', (e) => { if (e.detail === 0) pop(); }); // clavier
    bulle.addEventListener('animationend', () => bulle.remove());
    field.append(bulle);
  };
  const stop = () => {
    clearInterval(timer);
    clearInterval(spawner);
  };
  const timer = setInterval(() => {
    left--;
    clock.textContent = `${left} s`;
    if (left > 0) return;
    stop();
    field.replaceChildren();
    fin(deps, 'bulles', niveau, `🫧 ${pluriel(popped, 'bulle')} éclatée${popped > 1 ? 's' : ''} !`, { parole: `Bravo, tu as éclaté ${popped} bulles !` });
  }, 1000);
  const spawner = setInterval(spawn, r.intervalle * lent);
  ecran(deps, { id: 'bulles', hud: h('div', { class: 'bubble-hud' }, '🫧 ', score, ' · ⏱ ', clock), contenu: field });
  deps.quitter(stop);
  deps.say(PHRASES_BONUS.bulles);
}

// ---------------------------------------------------------------- Les paires

function pairesJeu(deps, niveau) {
  const r = reglages('paires', niveau);
  const cartes = paquetPaires(deps.rng, r.paires);
  let ouvertes = [];
  let trouvees = 0;
  let essais = 0;
  let bloque = false;
  const compteur = h('span', { class: 'bonus-count' }, `0 / ${r.paires}`);
  const grille = h('div', { class: 'paires-grid', style: { '--cols': r.colonnes, '--rows': Math.ceil(cartes.length / r.colonnes) } },
    cartes.map((image, i) => {
      const carte = h('button', { class: 'paire-card', type: 'button', 'data-card': i, 'aria-label': `Carte ${i + 1}` },
        h('span', { class: 'paire-face', 'aria-hidden': 'true' }, image));
      carte.addEventListener('click', () => {
        if (bloque || carte.classList.contains('open')) return;
        carte.classList.add('open');
        carte.setAttribute('aria-label', `Carte ${i + 1} : ${image}`);
        playSound('tap');
        ouvertes.push(carte);
        if (ouvertes.length < 2) return;
        essais++;
        const [a, b] = ouvertes;
        ouvertes = [];
        if (a.textContent === b.textContent) {
          a.classList.add('found');
          b.classList.add('found');
          trouvees++;
          compteur.textContent = `${trouvees} / ${r.paires}`;
          playSound('success');
          if (trouvees === r.paires) {
            setTimeout(() => fin(deps, 'paires', niveau, `🃏 Toutes les paires en ${pluriel(essais, 'essai')} !`, { parole: PHRASES_BONUS.pairesFin }), 500);
          }
          return;
        }
        bloque = true;
        setTimeout(() => {
          for (const c of [a, b]) {
            c.classList.remove('open');
            c.setAttribute('aria-label', `Carte ${Number(c.dataset.card) + 1}`);
          }
          bloque = false;
        }, 900);
      });
      return carte;
    }));
  ecran(deps, { id: 'paires', hud: h('div', { class: 'bubble-hud' }, '🃏 ', compteur), contenu: grille });
  deps.say(PHRASES_BONUS.paires);
}

// ---------------------------------------------------------------- Les taupes

function taupesJeu(deps, niveau) {
  const r = reglages('taupes', niveau);
  const visible = r.visible * (deps.calme() ? 1.5 : 1);
  const trous = r.colonnes * r.colonnes;
  let points = 0;
  let left = r.duree;
  let precedent = -1;
  const caches = []; // chaque taupe se cache d'elle-même
  const score = h('span', { class: 'bubble-score', 'aria-live': 'polite' }, '0');
  const clock = h('span', { class: 'bubble-clock' }, `${left} s`);
  const cases = Array.from({ length: trous }, (_, i) => {
    const trou = h('button', { class: 'taupe-hole', type: 'button', 'data-hole': i, 'aria-label': `Trou ${i + 1}` },
      h('span', { class: 'taupe-who', 'aria-hidden': 'true' }));
    const toucher = () => {
      const qui = trou.dataset.who;
      if (!qui) return;
      trou.dataset.who = '';
      trou.querySelector('.taupe-who').textContent = qui === 'taupe' ? '💥' : '😣';
      trou.classList.add(qui === 'taupe' ? 'hit' : 'oops');
      setTimeout(() => {
        trou.classList.remove('hit', 'oops');
        if (!trou.dataset.who) trou.querySelector('.taupe-who').textContent = '';
      }, 300);
      if (qui === 'taupe') {
        points++;
        playSound('tap');
      } else {
        points = Math.max(0, points - 1);
        playSound('error');
      }
      score.textContent = String(points);
    };
    trou.addEventListener('pointerdown', toucher);
    trou.addEventListener('click', (e) => { if (e.detail === 0) toucher(); }); // clavier
    return trou;
  });
  const sortir = () => {
    const i = prochainTrou(deps.rng, trous, precedent);
    precedent = i;
    const trou = cases[i];
    const herisson = r.herissons && deps.rng() < 0.25;
    trou.dataset.who = herisson ? 'herisson' : 'taupe';
    trou.querySelector('.taupe-who').textContent = herisson ? '🦔' : '🐹';
    trou.setAttribute('aria-label', `Trou ${i + 1} : ${herisson ? 'hérisson' : 'taupe'}`);
    caches.push(setTimeout(() => {
      if (trou.dataset.who) {
        trou.dataset.who = '';
        trou.querySelector('.taupe-who').textContent = '';
      }
      trou.setAttribute('aria-label', `Trou ${i + 1}`);
    }, visible * 0.85));
  };
  const stop = () => {
    clearInterval(timer);
    clearInterval(sorties);
    caches.forEach(clearTimeout);
  };
  const timer = setInterval(() => {
    left--;
    clock.textContent = `${left} s`;
    if (left > 0) return;
    stop();
    for (const c of cases) c.disabled = true;
    fin(deps, 'taupes', niveau, `🐹 ${pluriel(points, 'taupe')} attrapée${points > 1 ? 's' : ''} !`, { parole: `Bravo, tu as attrapé ${points} taupes !` });
  }, 1000);
  const sorties = setInterval(sortir, visible);
  ecran(deps, {
    id: 'taupes',
    hud: h('div', { class: 'bubble-hud' }, '🐹 ', score, ' · ⏱ ', clock),
    aide: r.herissons ? 'Pas les hérissons 🦔 !' : null,
    contenu: h('div', { class: 'taupes-grid', style: { '--cols': r.colonnes } }, cases),
  });
  deps.quitter(stop);
  setTimeout(sortir, 600);
  deps.say(r.herissons ? PHRASES_BONUS.taupesHerissons : PHRASES_BONUS.taupes);
}

// ---------------------------------------------------------------- Le puzzle (le portrait de l'enfant)

function puzzleJeu(deps, niveau) {
  const { n } = reglages('puzzle', niveau);
  const order = deps.shuffle(Array.from({ length: n * n }, (_, i) => i));
  if (order.every((v, i) => v === i)) order.reverse();
  let selected = null;
  const board = h('div', { class: 'puzzle-board', style: { '--n': n } });
  const draw = () => {
    board.replaceChildren(...order.map((piece, pos) => {
      const tile = h('button', { class: `puzzle-tile${selected === pos ? ' selected' : ''}`, 'data-pos': pos, 'aria-label': `Pièce ${pos + 1}` });
      const img = deps.avatar();
      img.style.setProperty('--x', piece % n);
      img.style.setProperty('--y', Math.floor(piece / n));
      tile.append(img);
      tile.addEventListener('click', () => {
        if (board.classList.contains('solved')) return;
        if (selected === null) selected = pos;
        else {
          [order[selected], order[pos]] = [order[pos], order[selected]];
          selected = null;
          playSound('tap');
        }
        draw();
        if (order.every((v, i) => v === i)) {
          board.classList.add('solved');
          setTimeout(() => fin(deps, 'puzzle', niveau, '🧩 Le puzzle est terminé !', { parole: PHRASES_BONUS.puzzleFin }), 600);
        }
      });
      return tile;
    }));
  };
  draw();
  ecran(deps, { id: 'puzzle', aide: 'Touche deux pièces pour les échanger.', contenu: board });
  deps.say(PHRASES_BONUS.puzzle);
}

// ---------------------------------------------------------------- Le taquin

function taquinJeu(deps, niveau) {
  const { n, melange } = reglages('taquin', niveau);
  let grille = taquinMelange(deps.rng, n, melange);
  let coups = 0;
  const compteur = h('span', { class: 'bonus-count' }, '0');
  const board = h('div', { class: 'taquin-board', style: { '--n': n } });
  const draw = () => {
    board.replaceChildren(...grille.map((v, i) => (v
      ? h('button', {
        class: `taquin-tile${v === i + 1 ? ' placed' : ''}`, type: 'button', 'data-tile': v,
        onclick: () => {
          const g = taquinBouge(grille, n, i);
          if (!g) return;
          grille = g;
          coups++;
          compteur.textContent = String(coups);
          playSound('tap');
          draw();
          board.querySelector(`[data-tile="${v}"]`)?.focus({ preventScroll: true });
          if (taquinResolu(grille)) {
            board.classList.add('solved');
            setTimeout(() => fin(deps, 'taquin', niveau, `🔢 Rangé en ${pluriel(coups, 'coup')} !`, { parole: PHRASES_BONUS.taquinFin }), 500);
          }
        },
      }, String(v))
      : h('span', { class: 'taquin-empty', 'aria-hidden': 'true' }))));
  };
  draw();
  ecran(deps, {
    id: 'taquin',
    hud: h('div', { class: 'bubble-hud' }, '🔢 Coups : ', compteur),
    aide: 'Range les nombres dans l’ordre.',
    contenu: board,
  });
  deps.say(PHRASES_BONUS.taquin);
}

// ---------------------------------------------------------------- La musique (répéter les notes)

function musiqueJeu(deps, niveau) {
  const r = reglages('musique', niveau);
  const tempo = r.tempo * (deps.calme() ? 1.3 : 1);
  const suite = suiteMusique(deps.rng, r.but, r.touches);
  let longueur = 1;
  let pos = 0;
  let vies = 3;
  let ecoute = true; // pendant que la musique joue, les touches ne répondent pas
  const etat = h('span', { class: 'bonus-count' }, `1 / ${r.but}`);
  const coeurs = h('span', { class: 'musique-vies', 'aria-label': `${vies} vies` }, '❤️'.repeat(vies));
  const message = h('p', { class: 'musique-message', 'aria-live': 'polite' }, 'Écoute…');
  const touches = TOUCHES_MUSIQUE.slice(0, r.touches).map((t, i) => {
    const btn = h('button', { class: 'musique-pad', type: 'button', 'data-pad': i, 'aria-label': t.nom, style: { '--pad': t.couleur } },
      h('span', { 'aria-hidden': 'true' }, t.image));
    btn.addEventListener('click', () => appui(i));
    return btn;
  });
  const allume = (i, ms) => {
    touches[i].classList.add('on');
    playNote(TOUCHES_MUSIQUE[i].note, Math.min(0.5, ms / 1000));
    setTimeout(() => touches[i].classList.remove('on'), ms * 0.7);
  };
  const jouer = () => {
    ecoute = true;
    pos = 0;
    message.textContent = 'Écoute…';
    plateau.classList.add('listening');
    suite.slice(0, longueur).forEach((t, k) => setTimeout(() => { if (plateau.isConnected) allume(t, tempo); }, 500 + k * tempo));
    setTimeout(() => {
      if (!plateau.isConnected) return;
      ecoute = false;
      plateau.classList.remove('listening');
      message.textContent = 'À toi !';
    }, 500 + longueur * tempo);
  };
  const appui = (i) => {
    if (ecoute || plateau.classList.contains('done')) return;
    allume(i, 300);
    if (i !== suite[pos]) {
      vies--;
      coeurs.textContent = '❤️'.repeat(vies) + '🤍'.repeat(3 - vies);
      coeurs.setAttribute('aria-label', `${vies} vie${vies > 1 ? 's' : ''}`);
      playSound('error');
      if (!vies) {
        plateau.classList.add('done');
        fin(deps, 'musique', niveau, `🎶 Tu as retenu ${pluriel(longueur - 1, 'note')} !`, { gagne: false, parole: PHRASES_BONUS.perdu });
        return;
      }
      message.textContent = 'Oups ! Écoute encore.';
      ecoute = true;
      // la musique est rejouée une fois la phrase dite (sans se mélanger à la voix)
      Promise.resolve(deps.say(PHRASES_BONUS.musiqueRate)).catch(() => {})
        .then(() => setTimeout(() => { if (plateau.isConnected) jouer(); }, 400));
      return;
    }
    pos++;
    if (pos < longueur) return;
    if (longueur === r.but) {
      plateau.classList.add('done');
      setTimeout(() => fin(deps, 'musique', niveau, `🎶 ${pluriel(r.but, 'note')} retenues !`, { parole: PHRASES_BONUS.musiqueFin }), 400);
      return;
    }
    longueur++;
    etat.textContent = `${longueur} / ${r.but}`;
    ecoute = true;
    message.textContent = 'Bravo !';
    setTimeout(() => { if (plateau.isConnected) jouer(); }, 900);
  };
  const plateau = h('div', { class: 'musique-board', style: { '--n': r.touches } }, touches);
  ecran(deps, {
    id: 'musique',
    hud: h('div', { class: 'bubble-hud' }, '🎶 ', etat, ' · ', coeurs),
    contenu: h('div', { class: 'musique-wrap' }, message, plateau),
  });
  Promise.resolve(deps.say(PHRASES_BONUS.musique)).catch(() => {}).then(() => { if (plateau.isConnected) jouer(); });
}

// ---------------------------------------------------------------- Le morpion

const SYMBOLE = { X: '✖', O: '⭕' };

function morpionJeu(deps, niveau) {
  const { ordi } = reglages('morpion', niveau);
  const grille = Array(9).fill(null);
  let aMoi = true;
  const tour = h('p', { class: 'jeu-tour', 'aria-live': 'polite' }, 'À toi ! Tu as les ✖.');
  const cases = grille.map((_, i) => {
    const c = h('button', { class: 'morpion-cell', type: 'button', 'data-cell': i, 'aria-label': `Case ${i + 1}` });
    c.addEventListener('click', () => {
      if (!aMoi || grille[i] || plateau.classList.contains('done')) return;
      poser(i, 'X');
      if (finie()) return;
      aMoi = false;
      tour.textContent = 'L’ordinateur réfléchit…';
      setTimeout(() => {
        if (!plateau.isConnected) return;
        poser(coupMorpion(grille, ordi, deps.rng), 'O');
        if (finie()) return;
        aMoi = true;
        tour.textContent = 'À toi !';
      }, 550);
    });
    return c;
  });
  const poser = (i, pion) => {
    grille[i] = pion;
    cases[i].textContent = SYMBOLE[pion];
    cases[i].classList.add(pion === 'X' ? 'p1' : 'p2');
    cases[i].setAttribute('aria-label', `Case ${i + 1} : ${pion === 'X' ? 'croix' : 'rond'}`);
    playSound('tap');
  };
  const finie = () => {
    const g = gagnantMorpion(grille);
    if (!g) return false;
    plateau.classList.add('done');
    if (g !== 'nul') for (const i of g.ligne) cases[i].classList.add('win');
    const gagne = g !== 'nul' && g.pion === 'X';
    const texte = g === 'nul' ? '🤝 Match nul !' : gagne ? '🏆 Tu as gagné !' : '🤖 L’ordinateur a gagné !';
    tour.textContent = texte;
    setTimeout(() => fin(deps, 'morpion', niveau, texte, {
      gagne, parole: g === 'nul' ? PHRASES_BONUS.nul : gagne ? PHRASES_BONUS.gagne : PHRASES_BONUS.perdu,
    }), 900);
    return true;
  };
  const plateau = h('div', { class: 'morpion-board' }, cases);
  ecran(deps, { id: 'morpion', contenu: h('div', { class: 'jeu-wrap' }, tour, plateau) });
  deps.say(PHRASES_BONUS.morpion);
}

// ---------------------------------------------------------------- Aligne 4

function aligne4Jeu(deps, niveau) {
  const { profondeur } = reglages('aligne4', niveau);
  let grille = grilleVide4();
  let aMoi = true;
  const tour = h('p', { class: 'jeu-tour', 'aria-live': 'polite' }, 'À toi ! Tu as les ★ rouges.');
  const cellules = [];
  const colonnes = Array.from({ length: COLONNES_4 }, (_, c) => {
    const col = h('button', { class: 'c4-col', type: 'button', 'data-col': c, 'aria-label': `Colonne ${c + 1}` },
      Array.from({ length: LIGNES_4 }, (__, r) => {
        const cell = h('span', { class: 'c4-cell', 'aria-hidden': 'true' });
        cellules[r * COLONNES_4 + c] = cell;
        return cell;
      }));
    col.addEventListener('click', () => {
      if (!aMoi || plateau.classList.contains('done')) return;
      if (!poser(c, 1)) return;
      if (finie()) return;
      aMoi = false;
      tour.textContent = 'L’ordinateur réfléchit…';
      setTimeout(() => {
        if (!plateau.isConnected) return;
        poser(coup4(grille, profondeur, deps.rng), 2);
        if (finie()) return;
        aMoi = true;
        tour.textContent = 'À toi !';
      }, 500);
    });
    return col;
  });
  const poser = (c, pion) => {
    const coup = joue4(grille, c, pion);
    if (!coup) return false;
    grille = coup.grille;
    const cell = cellules[coup.case];
    cell.classList.add(pion === 1 ? 'p1' : 'p2', 'drop');
    cell.textContent = pion === 1 ? '★' : '▲';
    playSound('tap');
    if (grille[c] && colonnes[c]) colonnes[c].setAttribute('aria-disabled', 'true'); // colonne pleine
    const pleines = colonnes.map((_, k) => Boolean(grille[k]));
    colonnes.forEach((col, k) => col.setAttribute('aria-label', `Colonne ${k + 1}${pleines[k] ? ' (pleine)' : ''}`));
    return true;
  };
  const finie = () => {
    const g = gagnant4(grille);
    if (!g) return false;
    plateau.classList.add('done');
    if (g !== 'nul') for (const i of g.cases) cellules[i].classList.add('win');
    const gagne = g !== 'nul' && g.pion === 1;
    const texte = g === 'nul' ? '🤝 Match nul !' : gagne ? '🏆 Tu as gagné !' : '🤖 L’ordinateur a gagné !';
    tour.textContent = texte;
    setTimeout(() => fin(deps, 'aligne4', niveau, texte, {
      gagne, parole: g === 'nul' ? PHRASES_BONUS.nul : gagne ? PHRASES_BONUS.gagne : PHRASES_BONUS.perdu,
    }), 1100);
    return true;
  };
  const plateau = h('div', { class: 'c4-board' }, colonnes);
  ecran(deps, {
    id: 'aligne4',
    hud: h('div', { class: 'bubble-hud c4-legend' }, h('span', { class: 'c4-mini p1', 'aria-hidden': 'true' }, '★'), ' Toi · ',
      h('span', { class: 'c4-mini p2', 'aria-hidden': 'true' }, '▲'), ' 🤖'),
    contenu: h('div', { class: 'jeu-wrap' }, tour, plateau),
  });
  deps.say(PHRASES_BONUS.aligne4);
}

// ---------------------------------------------------------------- Le coloriage

// Dessins à colorier : chaque zone est un chemin SVG. Facile : peu de zones ; difficile : plus de détails.
const COLORING = {
  maison: `<path data-zone d="M20 70 L60 35 L100 70 Z"/><rect data-zone x="28" y="70" width="64" height="44"/>
    <rect data-zone x="52" y="86" width="16" height="28"/><rect data-zone x="34" y="78" width="13" height="13"/>
    <rect data-zone x="73" y="78" width="13" height="13"/><circle data-zone cx="100" cy="22" r="11"/>
    <path data-zone d="M0 114 H120 V120 H0 Z"/>`,
  poisson: `<path data-zone d="M18 60 Q50 25 86 60 Q50 95 18 60 Z"/><path data-zone d="M86 60 L110 42 L110 78 Z"/>
    <circle data-zone cx="34" cy="55" r="5"/><path data-zone d="M48 40 Q55 60 48 80"/><path data-zone d="M62 38 Q70 60 62 82"/>
    <circle data-zone cx="20" cy="20" r="6"/><circle data-zone cx="30" cy="32" r="4"/>`,
  fleur: `<circle data-zone cx="60" cy="44" r="10"/><circle data-zone cx="60" cy="24" r="12"/><circle data-zone cx="80" cy="44" r="12"/>
    <circle data-zone cx="60" cy="64" r="12"/><circle data-zone cx="40" cy="44" r="12"/><path data-zone d="M57 76 H63 V116 H57 Z"/>
    <path data-zone d="M60 96 Q80 80 92 92 Q78 104 60 98 Z"/><path data-zone d="M0 116 H120 V120 H0 Z"/>`,
  papillon: `<path data-zone d="M55 50 Q20 8 12 38 Q12 64 55 60 Z"/><path data-zone d="M65 50 Q100 8 108 38 Q108 64 65 60 Z"/>
    <path data-zone d="M55 64 Q20 66 24 92 Q38 106 56 76 Z"/><path data-zone d="M65 64 Q100 66 96 92 Q82 106 64 76 Z"/>
    <circle data-zone cx="30" cy="38" r="7"/><circle data-zone cx="90" cy="38" r="7"/><circle data-zone cx="36" cy="86" r="5"/>
    <circle data-zone cx="84" cy="86" r="5"/><ellipse data-zone cx="60" cy="62" rx="5" ry="28"/><circle data-zone cx="60" cy="29" r="6"/>
    <path d="M58 24 Q50 10 44 8 M62 24 Q70 10 76 8" fill="none"/><path data-zone d="M0 112 H120 V120 H0 Z"/>`,
  fusee: `<path data-zone d="M60 8 Q80 30 76 80 H44 Q40 30 60 8 Z"/><circle data-zone cx="60" cy="42" r="9"/>
    <rect data-zone x="44" y="62" width="32" height="7"/><path data-zone d="M44 60 L28 88 L44 82 Z"/>
    <path data-zone d="M76 60 L92 88 L76 82 Z"/><path data-zone d="M48 80 H72 L67 102 L60 93 L53 102 Z"/>
    <circle data-zone cx="18" cy="18" r="4"/><circle data-zone cx="102" cy="28" r="5"/><circle data-zone cx="16" cy="100" r="3"/>
    <circle data-zone cx="104" cy="96" r="5"/><circle data-zone cx="24" cy="58" r="3"/><circle data-zone cx="98" cy="62" r="3"/>`,
};
const DESSINS = [['maison', 'poisson', 'fleur'], ['maison', 'poisson', 'fleur', 'papillon', 'fusee'], ['papillon', 'fusee']];
const PALETTE = [
  ['#ff5c5c', 'rouge'], ['#ffb020', 'orange'], ['#ffe14d', 'jaune'], ['#2fbf5b', 'vert'],
  ['#3d7dff', 'bleu'], ['#9b5cff', 'violet'], ['#ff6fa8', 'rose'], ['#8b5a2b', 'marron'],
];

function coloriageJeu(deps, niveau) {
  const name = pick(deps.rng, DESSINS[niveau - 1]);
  let color = PALETTE[0][0];
  const drawing = h('div', { class: 'coloring' });
  drawing.innerHTML = `<svg viewBox="0 0 120 120">${COLORING[name]}</svg>`;
  drawing.querySelectorAll('[data-zone]').forEach((zone, i) => {
    zone.setAttribute('fill', '#ffffff');
    zone.addEventListener('click', () => { zone.setAttribute('fill', color); playSound('tap'); });
    deps.keyButton(zone, `Zone ${i + 1}`); // au clavier : Tab jusqu'à la zone, puis Entrée
  });
  const palette = h('div', { class: 'palette' }, PALETTE.map(([c, nom], i) => {
    const btn = h('button', { class: i === 0 ? 'paint on' : 'paint', style: { background: c }, 'aria-label': nom, title: nom, 'data-color': c });
    btn.addEventListener('click', () => {
      color = c;
      palette.querySelectorAll('.paint').forEach((p) => p.classList.toggle('on', p === btn));
    });
    return btn;
  }));
  ecran(deps, {
    id: 'coloriage',
    contenu: h('div', { class: 'coloring-wrap' }, drawing, h('div', { class: 'coloring-side' }, palette,
      h('button', {
        class: 'big-btn primary bonus-done',
        onclick: () => fin(deps, 'coloriage', niveau, '🎨 Quel joli dessin !', { parole: PHRASES_BONUS.coloriageFin }),
      }, '✔ J’ai fini'))),
  });
  deps.say(PHRASES_BONUS.coloriage);
}
