// Le chronomètre des défis.

import { elapsedSeconds, formatChrono } from '../games/chrono.js';

// ---- Défi chrono : le temps court de l'affichage de la 1re question à la dernière bonne réponse

let chronoTimer = null;

export function chronoNow(session) {
  return elapsedSeconds(session.chronoStart, session.chronoEnd || Date.now());
}

/** Démarre le chrono à la 1re question, puis met à jour l'affichage (il s'arrête seul quand l'écran change). */
export function runChrono(session, el) {
  if (!session.chronoStart) session.chronoStart = Date.now();
  clearInterval(chronoTimer);
  const tick = () => {
    if (!el.isConnected) {
      clearInterval(chronoTimer); // partie finie ou quittée
      return;
    }
    el.textContent = `⏱ ${formatChrono(chronoNow(session))}`;
  };
  tick();
  chronoTimer = setInterval(tick, 250);
}
