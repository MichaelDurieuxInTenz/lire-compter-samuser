// Jouer à deux ou plus, chacun son tour.

import { topBar } from '../barre.js';
import { clearSessionFlag, frenchSpacing, sessionFlag } from '../commun.js';
import { confetti, show } from '../ecran.js';
import { me, rng, save, store } from '../etat.js';
import { startSession } from '../partie/lancer.js';
import { duoPlan, PARTY_MAX } from '../picks.js';
import { starsFor } from '../progress.js';
import { avatar, h } from '../render-base.js';
import { newStickers } from '../rewards.js';
import { playSound } from '../sounds.js';
import { speak } from '../speech.js';
import { beginDuo, endDuo, gameStats, GRADES, logSession } from '../storage.js';
import { timeIsUp } from '../suivi.js';
import { profileScreen } from './profils.js';
import { listeEt } from '../texte.js';

const PARTY_NUMBERS = ['deux', 'trois', 'quatre', 'cinq', 'six'];
/** « Jouer à deux », « Jouer à trois »… selon le nombre de joueurs de la partie. */
const partyName = (n) => `Jouer à ${PARTY_NUMBERS[n - 2]}`;

/** Sur « Qui joue ? », dès qu'il y a deux enfants : une partie où chacun joue à son tour. */
export function duoButton() {
  if (store.order.length < 2) return h('span');
  return h('button', { class: 'duo-btn', 'data-duo': '', onclick: () => duoPickScreen() },
    h('span', { class: 'duo-btn-icon', 'aria-hidden': 'true' }, '👫'), h('span', {}, store.order.length > 2 ? 'Jouer ensemble' : partyName(2)));
}

/** On touche les portraits des joueurs, de 2 à 6, dans l'ordre où ils joueront, puis « C'est parti ! ». */
function duoPickScreen({ picked = [], message = '', speech = message } = {}) {
  if (store.order.length < 2) return profileScreen();
  const max = Math.min(PARTY_MAX, store.order.length);
  const many = max > 2; // trois enfants ou plus : on choisit qui joue, de deux à tous
  let chosen = picked.filter((id) => store.profiles[id]).slice(0, max);
  const hint = h('p', { class: 'duo-hint', 'aria-live': 'polite' });
  const go = h('button', { class: 'big-btn primary duo-go', onclick: () => tryDuo(chosen) }, 'C’est parti !');
  const cards = store.order.map((id, i) => {
    const kid = store.profiles[id];
    return h('button', { class: `profile-card duo-card tint-${i % 6}`, 'data-pick': id, onclick: () => choose(id) },
      h('span', { class: 'duo-order', 'aria-hidden': 'true' }),
      avatar(id, 'avatar-xl'),
      h('span', { class: 'profile-name' }, frenchSpacing(kid.name)),
      h('span', { class: 'profile-grade' }, GRADES[kid.grade]));
  });
  const draw = (text = '') => {
    for (const card of cards) {
      const n = chosen.indexOf(card.dataset.pick);
      card.classList.toggle('picked', n >= 0);
      card.setAttribute('aria-pressed', String(n >= 0));
      card.querySelector('.duo-order').textContent = n >= 0 ? `✓ ${n + 1}` : '';
    }
    go.disabled = chosen.length < 2;
    hint.classList.toggle('warning', Boolean(text));
    const ready = chosen.length < max ? 'Prêts ? Touchez « C’est parti ! », ou un autre portrait' : 'Prêts ? Touchez « C’est parti ! »';
    hint.textContent = frenchSpacing(text || [many ? 'Touchez les portraits des joueurs' : 'Touchez deux portraits', 'Et le deuxième joueur ?'][chosen.length]
      || (many ? ready : 'Prêts ? Touchez « C’est parti ! »'));
  };
  // toucher un portrait le choisit (il jouera après ceux déjà choisis) ou le retire
  const choose = (id) => {
    if (chosen.includes(id)) chosen = chosen.filter((x) => x !== id);
    else if (chosen.length < max) chosen = [...chosen, id];
    draw();
  };
  show(h('main', { class: 'screen profiles duo-pick' },
    topBar({ onBack: profileScreen, title: `👫 ${many ? 'Jouer ensemble' : partyName(2)}` }),
    hint,
    h('div', { class: `profile-list n${store.order.length}` }, cards),
    go));
  draw(message);
  speak(speech || (many ? 'Qui joue ensemble ? Touchez les portraits des joueurs.' : 'Qui joue ensemble ? Touchez deux portraits.'));
}

/** Avant de commencer : si l'un d'eux a fini son temps du jour, on le dit simplement. */
function tryDuo(players) {
  const tired = players.filter((id) => timeIsUp(store.profiles[id]));
  if (tired.length) {
    const verb = tired.length > 1 ? 'ont' : 'a';
    const names = (key) => listeEt(tired.map((id) => me(id)[key]));
    return duoPickScreen({
      picked: players,
      message: `${names('name')} ${verb} assez joué aujourd’hui : c’est l’heure de la pause !`,
      speech: `${names('spoken')} ${verb} assez joué aujourd’hui. C’est l’heure de la pause !`,
    });
  }
  const plan = duoPlan(store.profiles, players, rng);
  if (!plan) return duoPickScreen({ picked: players, message: 'Chacun doit avoir au moins un jeu affiché (Espace parents).' });
  beginDuo(store, players);
  sessionFlag('duo', true);
  store.active = players[0];
  startSession(duoGame(plan, players.length), {
    total: plan.length,
    back: quitDuo,
    duo: { players, plan, scores: Object.fromEntries(players.map((id) => [id, 0])) },
  });
}

/** Abandon (ou fin) : l'enfant actif redevient celui d'avant, retour à « Qui joue ? ». */
function quitDuo() {
  endDuo(store);
  clearSessionFlag('duo');
  save();
  profileScreen();
}

/**
 * La partie à plusieurs, sur le modèle du défi du jour : chaque question vient d'un jeu de l'enfant dont
 * c'est le tour, à son niveau (q.from), et les niveaux de ses jeux ne changent pas (fixedLevel).
 */
function duoGame(plan, count) {
  return {
    id: 'duo',
    jeux: plan.map(({ game }) => game.id),
    domain: 'duo',
    title: partyName(count),
    icon: '👫',
    levels: [partyName(count)],
    range: { min: 1, max: 1 },
    fixedLevel: true,
    generate(_level, rng, index, context) {
      const { game, level } = plan[index % plan.length];
      const q = game.generate(level, rng, index, context);
      return { ...q, key: `duo:${q.key}`, from: game.id, fromLevel: level };
    },
  };
}

/**
 * En haut de l'écran : les portraits des joueurs et leurs bonnes réponses ; celui dont c'est le tour est
 * mis en avant. À trois ou plus, les autres sont plus petits, leur score dans une pastille ; à cinq ou
 * six, sur un téléphone, ils se chevauchent sans pastille (les scores sont dans l'étiquette, lue par
 * VoiceOver). Tout tient dans la barre du haut : le jeu garde toute sa place.
 */
export function duoScoreboard(session, progress) {
  const { players, scores } = session.duo;
  const label = players.map((id) => `${store.profiles[id].name} : ${scores[id]}`).join(', ');
  const size = players.length > 4 ? ' many crowd' : players.length > 2 ? ' many' : '';
  return h('div', { class: `duo-score${size}`, 'aria-label': `${label}. À ${me().name} de jouer.` },
    h('div', { class: 'duo-players' }, players.map((id) => {
      const turn = id === store.active;
      return h('span', { class: turn ? 'duo-player turn' : 'duo-player', 'data-duo-player': id, 'aria-current': turn ? 'true' : undefined },
        avatar(id, 'avatar-xs'),
        h('span', { class: 'duo-name' }, store.profiles[id].name),
        h('b', { class: 'duo-points', 'aria-label': `${scores[id]} bonnes réponses` }, h('span', { class: 'duo-check' }, '✓ '), String(scores[id])));
    })),
    progress);
}

/** Fin de la partie : les résultats de chacun, des étoiles pour chacun selon ses réponses. */
export function finishDuo(session) {
  const { players, plan, scores } = session.duo;
  const seconds = Math.round((Date.now() - session.startedAt) / 1000);
  const results = players.map((id) => {
    const kid = store.profiles[id];
    const total = plan.filter((turn) => turn.player === id).length;
    const correct = scores[id];
    const stars = starsFor(correct, total);
    const before = kid.stars;
    kid.stars += stars;
    const stats = gameStats(kid, 'duo', 1);
    kid.games.duo = { ...stats, sessions: stats.sessions + 1, bestStars: Math.max(stats.bestStars, stars) };
    // une partie pour chacun (objectif du jour) ; le temps compte pour les deux
    logSession(kid, { at: new Date().toISOString(), game: 'duo', level: 1, correct, total, stars, seconds });
    return { id, correct, total, stars, unlocked: newStickers(before, kid.stars) };
  });
  endDuo(store);
  clearSessionFlag('duo');
  save();

  const team = results.reduce((sum, r) => sum + r.correct, 0) / session.total;
  const title = team >= 0.9 ? 'Bravo l’équipe !' : team >= 0.6 ? 'Très bien l’équipe !' : 'Bien joué l’équipe !';
  const answers = (n) => `${n} bonne${n > 1 ? 's' : ''} réponse${n > 1 ? 's' : ''}`;
  const name = partyName(players.length);
  // à trois ou plus, une ligne par enfant : « ✓ 2 sur 3 » et ses étoiles (gagnées, comme le « +2 ⭐ » à deux)
  const many = players.length > 2;
  show(h('main', { class: 'screen results duo-end domain-theme-duo' },
    confetti(Math.max(...results.map((r) => r.stars))),
    topBar({ onBack: profileScreen, backLabel: 'Qui joue ?', title: `👫 ${name}` }),
    h('h2', { class: 'duo-team' }, frenchSpacing(title)),
    h('div', { class: many ? 'duo-final many' : 'duo-final' }, results.map(({ id, correct, total, stars, unlocked }) => h('section', { class: 'duo-final-card', 'data-duo-result': id },
      avatar(id, 'avatar-md cheer'),
      h('h3', { class: 'duo-final-name' }, frenchSpacing(store.profiles[id].name)),
      many
        ? h('p', { class: 'duo-final-detail' }, h('span', { class: 'visually-hidden' }, 'Bonnes réponses : '),
          h('span', { 'aria-hidden': 'true' }, '✓ '), frenchSpacing(`${correct} sur ${total}`))
        : h('p', { class: 'duo-final-detail' }, answers(correct)),
      h('div', { class: 'result-stars', 'aria-label': `${stars} étoile${stars > 1 ? 's' : ''} sur 3` },
        [1, 2, 3].map((i) => h('span', { class: i <= stars ? 'big-star on' : 'big-star', style: { animationDelay: `${i * 0.25}s` } }, '⭐'))),
      many ? null : h('p', { class: 'duo-final-gain' }, `+${stars} ⭐`),
      unlocked.length ? h('p', { class: 'duo-final-sticker' }, unlocked.at(-1).emoji, frenchSpacing(' Nouvel autocollant !')) : null))),
    h('div', { class: 'result-actions duo-actions' },
      h('button', { class: 'big-btn primary', 'data-duo-again': '', onclick: () => tryDuo(players) }, `🔁 Re${name.toLowerCase()}`),
      h('button', { class: 'big-btn', 'data-duo-home': '', onclick: profileScreen }, '👫 Qui joue ?'))));
  playSound('fanfare');
  speak([
    title,
    results.map(({ id, correct }, i) => `${me(id).spoken} : ${i ? correct : answers(correct)}`).join(', ') + '.',
    ...results.filter((r) => r.unlocked.length).map((r) => `Nouvel autocollant pour ${me(r.id).spoken} !`),
  ]);
}
