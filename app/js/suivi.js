// Le suivi dans le temps : temps joué aujourd'hui, limite des parents, révisions à venir.

import { child } from './etat.js';
import { findGame } from './games/index.js';
import { dueReviews as reviewsDue } from './picks.js';

/** Date du jour (ou d'un autre jour, en décalage), au format AAAA-MM-JJ, à l'heure locale. */
export function dayKey(offset = 0, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const REVIEW_STEPS = [1, 3, 7]; // jours avant la révision suivante

/** Une erreur dans un jeu : on le révisera dès aujourd'hui, au niveau où l'erreur a eu lieu (sauf calcul et défis chrono). */
export function scheduleReview(gameId, level) {
  const kid = child();
  if (!kid || !findGame(gameId) || findGame(gameId).paliers || findGame(gameId).timed) return;
  kid.review = { ...(kid.review || {}), [gameId]: { level, due: dayKey(), step: 0 } };
}

/** Réussi du premier coup pendant une révision : on espace (1, 3, puis 7 jours), puis c'est acquis. */
export function advanceReview(gameId) {
  const kid = child();
  const item = kid.review?.[gameId];
  if (!item) return;
  if (item.step >= REVIEW_STEPS.length - 1) delete kid.review[gameId];
  else kid.review[gameId] = { ...item, step: item.step + 1, due: dayKey(REVIEW_STEPS[item.step + 1]) };
}

/** Les révisions du jour (sans les jeux masqués par les parents). */
export function dueReviews() {
  return reviewsDue(child(), dayKey());
}

export function todayStats(kid = child()) {
  const today = dayKey();
  const sessions = kid.history.filter((e) => e.at && dayKey(0, new Date(e.at)) === today);
  const extra = kid.extraTime?.day === today ? kid.extraTime.minutes : 0;
  return { parts: sessions.length, minutes: sessions.reduce((sum, e) => sum + (e.seconds || 0), 0) / 60, extra };
}

/** Temps maximum atteint ? (réglé par les parents, avec du temps en plus possible) */
export function timeIsUp(kid = child()) {
  const limit = kid.goals?.limit || 0;
  if (!limit) return false;
  const { minutes, extra } = todayStats(kid);
  return minutes >= limit + extra;
}
