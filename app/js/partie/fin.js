// La fin d'une partie : étoiles, niveau suivant, record, lecture à voix haute.

import { cornerActions } from '../barre.js';
import { frenchSpacing } from '../commun.js';
import { confetti, show } from '../ecran.js';
import { finishDuo } from '../ecrans/duo.js';
import { bonusMenu } from '../ecrans/recompenses.js';
import { child, me, save, say } from '../etat.js';
import { chronoLevelAfter, formatChrono, recordAfter, spokenChrono } from '../games/chrono.js';
import { FLUENCE_SECONDS, fluenceBenchmark, fluenceEntry, fluenceLevelAfter, fluenceStars, fluenceTime } from '../games/fluence.js';
import { CALC_PALIERS } from '../games/paliers.js';
import { nearestLevel } from '../programs.js';
import { PALIER_MAX_STARS, palierStarsAfter, starsFor } from '../progress.js';
import { avatar, h } from '../render-base.js';
import { newStickers } from '../rewards.js';
import { playSound } from '../sounds.js';
import { gameStats, logFluence, logSession } from '../storage.js';
import { dayKey } from '../suivi.js';
import { chronoNow } from './chrono.js';
import { levelChangeable, startSession } from './partie.js';

/** Le niveau d'après une partie : un cran vers `next`, en sautant les niveaux qui ne sont pas de la classe. */
function stepLevel(session, level, next) {
  if (next === level) return level;
  const i = session.levels.indexOf(level);
  if (i < 0) return nearestLevel(session.levels, next);
  return session.levels[next > level ? i + 1 : i - 1] ?? level;
}

/** Une lecture terminée : le score est gardé (child.fluence), le niveau suit, et la partie compte pour les étoiles. */
export function endFluence(session, score, { timed, kind }) {
  const { game } = session;
  const kid = child();
  const level = session.levelState.level;
  const next = stepLevel(session, level, fluenceLevelAfter(level, score, session.min, session.max));
  const stats = gameStats(kid, game.id, session.min);
  kid.games[game.id] = {
    ...stats, level: next, streak: 0, recent: [],
    answered: stats.answered + score.read, correct: stats.correct + score.correct, lastPlayed: new Date().toISOString(),
  };
  logFluence(kid, fluenceEntry({ at: new Date().toISOString(), level, kind, timed, score }));
  session.fluence = { score, timed, kind, level, next };
  session.correct = 1; // une lecture faite : la partie ne pénalise jamais l'enfant
  session.index = session.total;
  save();
  finishSession(session);
}

// ---- Fin de partie

export function finishSession(session) {
  if (session.duo) return finishDuo(session);
  const { game } = session;
  const kid = child();
  // lecture à voix haute : 2 étoiles pour l'effort, 3 sans presque aucune erreur (jamais 1)
  const stars = session.fluence ? fluenceStars(session.fluence.score) : starsFor(session.correct, session.total);
  const before = kid.stars;
  kid.stars += stars;
  const stats = gameStats(kid, game.id, session.min);
  kid.games[game.id] = { ...stats, sessions: stats.sessions + 1, bestStars: Math.max(stats.bestStars, stars) };
  let palierLine = null;
  let dailyLine = null;
  if (game.id === 'defi') {
    const firstToday = kid.daily?.last !== dayKey();
    if (firstToday) {
      const streak = kid.daily?.last === dayKey(-1) ? (kid.daily.streak || 0) + 1 : 1;
      kid.daily = { last: dayKey(), streak, best: Math.max(streak, kid.daily?.best || 0) };
      kid.stars += 1; // une étoile bonus par jour
    }
    dailyLine = h('p', { class: 'daily-result' }, `🔥 ${kid.daily.streak} jour${kid.daily.streak > 1 ? 's' : ''} d’affilée`,
      firstToday ? h('b', {}, ' · +1 ⭐') : null);
  }
  if (game.paliers) {
    const palier = CALC_PALIERS[session.levelState.level - 1];
    const previous = kid.paliers[palier.id]?.stars || 0;
    const now = palierStarsAfter(previous, session.correct, session.total);
    kid.paliers[palier.id] = { stars: now, sessions: (kid.paliers[palier.id]?.sessions || 0) + 1 };
    palierLine = h('p', { class: 'palier-result' },
      `Palier ${palier.op}${palier.max} : `,
      h('span', { class: 'palier-stars' }, Array.from({ length: PALIER_MAX_STARS }, (_, i) => h('span', { class: i < now ? 'pstar on' : 'pstar' }, '★'))),
      now > previous ? h('b', {}, ' +1 !') : null);
  }
  // défi chrono : le temps, le record du niveau (battu ou non) et le niveau du prochain défi
  let chronoLine = null;
  let chronoSpeech = [];
  let newRecord = false;
  if (game.timed && !session.chronoStart) {
    // sans chrono (accessibilité) : ni temps ni record, mais le niveau suit les réussites comme d'habitude
    const level = session.levelState.level;
    const next = stepLevel(session, level, chronoLevelAfter(level, session.correct, session.total, session.min, session.max));
    kid.games[game.id] = { ...kid.games[game.id], level: next, streak: 0, recent: [] };
    if (next > level) chronoLine = h('div', { class: 'chrono-result' }, h('p', { class: 'chrono-next' }, frenchSpacing('🚀 Prêt pour le niveau suivant !')));
  } else if (game.timed) {
    const level = session.levelState.level;
    const seconds = Math.max(1, chronoNow(session));
    const record = recordAfter(kid.records, game.id, level, seconds);
    kid.records = record.records;
    newRecord = record.isNew;
    const next = stepLevel(session, level, chronoLevelAfter(level, session.correct, session.total, session.min, session.max));
    kid.games[game.id] = { ...kid.games[game.id], level: next, streak: 0, recent: [] };
    chronoLine = h('div', { class: 'chrono-result' },
      h('p', { class: 'chrono-time' }, frenchSpacing('⏱ Ton temps : '), h('b', {}, formatChrono(seconds))),
      record.isNew
        ? h('p', { class: 'chrono-record new' }, frenchSpacing('🏆 Nouveau record !'))
        : h('p', { class: 'chrono-record' }, frenchSpacing('🏅 Ton record : '), h('b', {}, formatChrono(record.best))),
      record.isNew && record.previous ? h('p', { class: 'chrono-before' }, frenchSpacing(`Ancien record : ${formatChrono(record.previous)}`)) : null,
      next > level ? h('p', { class: 'chrono-next' }, frenchSpacing('🚀 Prêt pour le niveau suivant !')) : null);
    chronoSpeech = [`Ton temps : ${spokenChrono(seconds)}.`, record.isNew ? 'Nouveau record !' : `Ton record : ${spokenChrono(record.best)}.`];
  }
  const fluenceLine = session.fluence ? fluenceResult(session.fluence, kid.grade) : null;
  logSession(kid, {
    at: new Date().toISOString(),
    game: game.id,
    level: session.levelState.level,
    correct: session.correct,
    total: session.total,
    stars,
    seconds: Math.round((Date.now() - session.startedAt) / 1000),
  });
  save();
  const unlocked = newStickers(before, kid.stars);
  const title = stars === 3 ? `Bravo ${me().name} !` : stars === 2 ? `Très bien ${me().name} !` : `Bien joué ${me().name} !`;
  // le niveau suivant (celui d'après le niveau où la partie s'est finie), ou « c'est le dernier niveau »
  const levelPos = session.levels.indexOf(session.levelState.level);
  const hasLevels = levelChangeable(session) && levelPos >= 0;
  const nextLevel = hasLevels ? session.levels[levelPos + 1] : undefined;
  const lastLevelText = hasLevels && nextLevel === undefined ? (game.paliers ? 'C’est le dernier palier !' : 'C’est le dernier niveau !') : null;
  const lastLevelLine = lastLevelText ? h('p', { class: 'last-level' }, frenchSpacing(`🏁 ${lastLevelText}`)) : null;
  const nextFirst = nextLevel !== undefined && stars >= 2; // bien réussi : le niveau suivant est proposé en premier
  const nextButton = nextLevel !== undefined
    ? h('button', {
      class: `big-btn${nextFirst ? ' primary' : ''}`,
      'data-next-level': nextLevel,
      onclick: () => startSession(game, { level: nextLevel, back: session.back }),
    }, game.paliers ? '➡️ Palier suivant' : '➡️ Niveau suivant')
    : null;

  show(h('main', { class: `screen results domain-theme-${game.domain}` },
    cornerActions(session.back),
    confetti(newRecord ? 3 : stars),
    h('div', { class: 'duo duo-results' }, avatar(me().id, 'avatar-md cheer')),
    h('div', { class: 'result-stars', 'aria-label': `${stars} étoiles sur 3` },
      [1, 2, 3].map((i) => h('span', { class: i <= stars ? 'big-star on' : 'big-star', style: { animationDelay: `${i * 0.25}s` } }, '⭐'))),
    h('h1', {}, frenchSpacing(title)),
    fluenceLine || h('p', { class: 'result-detail' }, `${session.correct} sur ${session.total} du premier coup`),
    chronoLine,
    palierLine,
    dailyLine,
    unlocked.length
      ? h('div', { class: 'new-sticker' }, h('span', { class: 'sticker-big' }, unlocked.at(-1).emoji), h('p', {}, 'Nouvel autocollant !'))
      : null,
    lastLevelLine,
    h('div', { class: 'result-actions' },
      nextFirst ? nextButton : null,
      // Rejouer : le même palier, ou le même niveau du défi chrono (pour battre son record)
      h('button', { class: nextFirst ? 'big-btn' : 'big-btn primary', 'data-replay': '', onclick: () => startSession(game, { level: game.paliers || game.timed ? session.levelState.level : undefined, back: session.back, total: game.id === 'defi' ? session.total : undefined }) }, '🔁 Rejouer'),
      nextFirst ? null : nextButton,
      stars >= 2 ? h('button', { class: 'big-btn bonus-btn', 'data-bonus-open': '', onclick: () => bonusMenu(session.back) }, '🎁 Jeu bonus') : null,
      h('button', { class: 'big-btn', onclick: session.back }, game.paliers ? '🗺️ Les paliers' : '🎲 Autres jeux'))));
  playSound(newRecord ? 'record' : 'fanfare'); // une fanfare plus longue pour un record battu
  say(me(), [
    `${title} ${stars} étoile${stars > 1 ? 's' : ''} !`,
    ...chronoSpeech,
    ...(lastLevelText ? [lastLevelText] : []),
    ...(unlocked.length ? [`Nouvel autocollant : ${unlocked.at(-1).name} !`] : []),
  ]);
}

/** Résultat d'une lecture à voix haute : mots correctement lus par minute, détail et repère de la classe. */
function fluenceResult({ score, timed, kind, level, next }, grade) {
  const syll = kind === 'syllabes';
  const unit = (n) => `${syll ? 'syllabe' : 'mot'}${n > 1 ? 's' : ''} bien ${syll ? 'lue' : 'lu'}${n > 1 ? 's' : ''}`;
  const fullMinute = timed && score.seconds === FLUENCE_SECONDS;
  const benchmark = syll ? null : fluenceBenchmark(grade, { short: true });
  return h('div', { class: 'fluence-result' },
    fullMinute
      ? h('p', { class: 'fluence-mclm' }, h('b', {}, String(score.correct)), ` ${unit(score.correct)} en 1\u00a0minute`)
      : h('p', { class: 'fluence-mclm' }, h('b', {}, String(score.mclm)), ` ${unit(score.mclm)} par minute`),
    h('p', { class: 'fluence-detail' },
      `${score.read} ${syll ? 'lue' : 'lu'}${score.read > 1 ? 's' : ''}, ${score.errors} ${syll ? 'ratée' : 'raté'}${score.errors > 1 ? 's' : ''}`,
      fullMinute ? '' : ` · ${frenchSpacing(`temps de lecture : ${fluenceTime(score.seconds)}`)}`),
    benchmark ? h('p', { class: 'fluence-benchmark' }, frenchSpacing(benchmark)) : null,
    next > level ? h('p', { class: 'fluence-next' }, frenchSpacing('🚀 Prêt pour le niveau suivant !')) : null);
}
