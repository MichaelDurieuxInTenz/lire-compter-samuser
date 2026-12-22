// Lancer ce qui n'est pas chargé au premier écran : une partie, l'espace parents, les outils, les jeux bonus.
// Chaque fonction d'ici a le nom de la vraie ; elle charge le fichier qui la contient, puis l'appelle. Une fois
// l'app installée sur l'appareil (service worker), ces fichiers y sont déjà : rien n'attend le réseau.

import { app } from '../commun.js';
import { versionDepassee } from '../ecran.js';
import { chargerJeux, estCharge, GAMES } from '../jeux.js';
import { h } from '../render-base.js';

const MODULES = {
  partie: () => import('./partie.js'),
  barriere: () => import('../parents/barriere.js'),
  espace: () => import('../parents/espace.js'),
  enfant: () => import('../parents/enfant.js'),
  viePrivee: () => import('../parents/vie-privee.js'),
  outils: () => import('../outils-ecran.js'),
  bonus: () => import('../bonus-ecran.js'),
};
const charges = {}; // les modules déjà là

async function charger(nom) {
  charges[nom] ||= await MODULES[nom]();
}

/**
 * Attend un chargement, puis fait `suite`. L'écran reste en place ; s'il a changé entre-temps (l'enfant a
 * touché autre chose), on n'y revient pas. Sans réseau, un message le dit. Si l'app vient d'être mise à jour,
 * la page est rechargée (sur l'accueil) plutôt que de mélanger deux versions.
 */
function attendre(charge, suite) {
  if (versionDepassee()) return location.reload();
  const ecran = app.querySelector('main');
  document.body.classList.add('chargement');
  // un chargement interrompu est tenté une deuxième fois
  return charge().catch(charge).then(() => true, () => false).then((ok) => {
    document.body.classList.remove('chargement');
    if (app.querySelector('main') !== ecran) return;
    if (ok) suite();
    else prevenir();
  });
}

function prevenir() {
  document.querySelector('.hors-ligne')?.remove();
  const message = h('p', { class: 'hors-ligne', role: 'alert' }, 'Pas de connexion. Réessayez dans un moment.');
  document.body.append(message);
  setTimeout(() => message.remove(), 5000);
}

const aLaDemande = (module, fonction) => (...args) => {
  if (charges[module]) charges[module][fonction](...args);
  else attendre(() => charger(module), () => charges[module][fonction](...args));
};

export const parentGate = aLaDemande('barriere', 'parentGate');
export const parentsScreen = aLaDemande('espace', 'parentsScreen');
export const childEditScreen = aLaDemande('enfant', 'childEditScreen');
export const viePriveeScreen = aLaDemande('viePrivee', 'viePriveeScreen');
export const outilsScreen = aLaDemande('outils', 'outilsScreen');
export const menuBonus = aLaDemande('bonus', 'menuBonus');

/** Lance une partie. `jeu.jeux` : les jeux dont viennent ses questions, s'il en mélange (défi du jour, à deux…). */
export function startSession(jeu, options) {
  const ids = jeu.jeux || [jeu.id];
  const lancer = () => charges.partie.startSession(jeu, options);
  if (charges.partie && ids.every(estCharge)) lancer();
  else attendre(() => Promise.all([charger('partie'), chargerJeux(ids)]), lancer);
}

/** Fait `suite` une fois le contenu de tous les jeux chargé (fiches à imprimer, vérification de l'affichage). */
export function avecTousLesJeux(suite) {
  if (GAMES.every((jeu) => estCharge(jeu.id))) suite();
  else attendre(() => chargerJeux(), suite);
}

/** D'avance, une fois l'écran affiché et l'appareil tranquille : de quoi commencer une partie sans attendre. */
export function preparerPartie() {
  const tranquille = globalThis.requestIdleCallback || ((faire) => setTimeout(faire, 800));
  tranquille(() => charger('partie').catch(() => {}));
}
