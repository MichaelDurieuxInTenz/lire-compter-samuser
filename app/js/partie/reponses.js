// Bonne ou mauvaise réponse : ce qui est montré, dit et noté.

import { app, sleep } from '../commun.js';
import { child, me, rng, save, say, store } from '../etat.js';
import { explanationBox, fitExplanation } from '../explications-rendu.js';
import { explain } from '../explications.js';
import { recordAnswer } from '../progress.js';
import { pick } from '../random.js';
import { revealWord } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';
import { gameStats, logMistake } from '../storage.js';
import { advanceReview, scheduleReview } from '../suivi.js';
import { nextQuestion } from './partie.js';

const PRAISES = ['Bravo !', 'Super !', 'Génial !', 'Très bien !', 'Excellent !', 'Bien joué !', 'Parfait !'];

/** Toucher les objets pour les compter un par un : la voix dit « un, deux, trois… ». */
export function enableCounting(stageEl, guide) {
  let counted = 0;
  const reset = h('button', { class: 'count-reset', 'aria-label': 'Recommencer à compter', hidden: true }, '↺');
  reset.addEventListener('click', (e) => {
    e.stopPropagation();
    counted = 0;
    stageEl.querySelectorAll('.object.counted').forEach((el) => { el.classList.remove('counted'); el.removeAttribute('data-n'); });
    reset.hidden = true;
  });
  stageEl.append(reset);
  stageEl.addEventListener('click', (e) => {
    const obj = e.target.closest('.object');
    if (!obj || obj.classList.contains('counted') || obj.classList.contains('removed') || obj.closest('.flash.hidden')) return;
    counted++;
    obj.classList.add('counted');
    obj.dataset.n = counted;
    reset.hidden = false;
    say(guide, { text: String(counted), rate: 1.1 });
  });
}

// ---- Réponses : bonne ou mauvaise, quelle que soit la forme de l'exercice

export function markWrong(ctx, { message = 'Essaie encore !', speech, given } = {}) {
  const { session, q, feedback } = ctx;
  // corriger en expliquant : après la première erreur, une courte explication (explications.js) ;
  // après la deuxième, la bonne réponse brille, comme avant (pas pendant un défi chrono)
  const ex = session.attempts === 0 && message === 'Essaie encore !' && !session.chrono ? explain(q) : null;
  session.attempts++;
  playSound('error');
  feedback.replaceChildren(ex ? explanationBox(ex) : h('p', { class: 'try-again' }, message));
  if (ex) fitExplanation(feedback.firstChild);
  say(session.guide, ex ? ['Essaie encore !', ex.say, ...(q.replay || [])] : speech || message);
  if (given !== undefined) {
    logMistake(child(), { at: new Date().toISOString(), game: q.from || session.game.id, question: q.text, expected: q.answer, given });
  }
  scheduleReview(q.from || session.game.id, q.fromLevel || session.levelState.level);
  save();
}

export async function markCorrect(ctx) {
  const { session, q, feedback } = ctx;
  if (session.locked) return;
  session.locked = true;
  const { game } = session;
  const firstTry = session.attempts === 0;
  playSound('success');
  app.querySelector('.guide-btn .avatar')?.classList.add('cheer');
  if (firstTry) session.correct++;
  if (firstTry && session.duo) session.duo.scores[store.active]++;
  if (firstTry && game.id === 'revision') advanceReview(q.from);

  let change = null;
  // défi chrono : le niveau ne change pas pendant la partie (le record est celui du niveau joué)
  if (!game.fixedLevel && !game.timed) {
    const result = recordAnswer(session.levelState, firstTry, session.max, session.min, session.levels);
    session.levelState = result.state;
    change = result.change;
  }
  const stats = gameStats(child(), game.id, session.min);
  child().games[game.id] = {
    ...stats,
    ...(game.fixedLevel ? {} : session.levelState),
    answered: stats.answered + 1,
    correct: stats.correct + (firstTry ? 1 : 0),
    lastPlayed: new Date().toISOString(),
  };
  save();
  session.index++;
  if (session.chrono && session.index >= session.total) session.chronoEnd = Date.now(); // dernière bonne réponse : le chrono s'arrête

  const name = me().name;
  const praise = firstTry ? (rng() < 0.3 ? `Bravo ${name} !` : pick(rng, PRAISES)) : 'Oui, c’est ça !';
  // replaceChildren(null) afficherait le texte « null » : on ne passe que de vrais éléments
  feedback.replaceChildren(...[
    h('p', { class: 'praise' }, praise),
    q.success?.reveal ? revealWord(q.success.reveal, q.success.highlight) : null,
  ].filter(Boolean));
  const toSay = [praise];
  if (q.success?.speak) toSay.push(...(Array.isArray(q.success.speak) ? q.success.speak : [q.success.speak]));
  if (change === 'up') {
    feedback.append(h('p', { class: 'level-up' }, '🚀 Niveau suivant !'));
    toSay.push('Tu passes au niveau suivant !');
    setTimeout(() => playSound('levelUp'), 300);
  }
  if (session.chrono) {
    // défi chrono : on enchaîne vite, le temps tourne
    say(session.guide, praise);
    await sleep(800);
  } else {
    await Promise.all([sleep(1300), Promise.race([say(session.guide, toSay), sleep(4500)])]);
  }
  if (app.contains(feedback)) nextQuestion(session);
}

/** Message court sous l'exercice, sans compter d'erreur. */
export function nudge(ctx, message) {
  ctx.feedback.replaceChildren(h('p', { class: 'try-again' }, message));
  say(ctx.session.guide, message);
}
