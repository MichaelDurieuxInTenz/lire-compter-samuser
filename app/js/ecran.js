// L'écran affiché : tout changement d'écran passe par show().

import { a11y, applyA11y } from './a11y.js';
import { stopStoryAudio } from './audio-histoires.js';
import { app, isStandalone } from './commun.js';
import { APP } from './config.js';
import { child, rng, store } from './etat.js';
import { ecouterGesteRetour } from './geste-retour.js';
import { ceNavigateur } from './installation.js';
import { creerNavigation } from './navigation.js';
import { pick, randInt } from './random.js';
import { h } from './render-base.js';
import { setSoundsSoft, startMusic, stopMusic } from './sounds.js';
import { clearCaption } from './sous-titres.js';
import { stopSpeaking } from './speech.js';
import { seasonOf } from './themes.js';

/** L'historique du navigateur suit les écrans : son bouton Retour touche la flèche de l'écran. */
export const navigation = creerNavigation({
  histoire: historique(),
  retour: () => app.querySelector('[data-retour]')?.click(),
  fermer: () => {
    const ouverte = document.querySelector('dialog[open]');
    ouverte?.close();
    return Boolean(ouverte);
  },
});
window.addEventListener('popstate', () => navigation.historiqueBouge());
if (installeeSurIos()) ecouterGesteRetour({ possible: () => Boolean(app.querySelector('[data-retour]')), retour: () => navigation.geste() });

function installeeSurIos() {
  return isStandalone() && ceNavigateur().os === 'ios';
}

/**
 * L'app installée sur iPhone ou iPad fait elle-même le geste « précédent » (geste-retour.js), pour ne pas
 * quitter un jeu où l'enfant trace ou fait glisser. L'historique n'y est pas touché : celui d'iOS s'y ajouterait.
 */
function historique() {
  if (!installeeSurIos()) return window.history;
  return { state: null, go() {}, pushState(state) { this.state = state; } };
}

/** L'écran affiché, pour savoir si l'on en change ; « Qui joue ? » est la première étape, l'accueil la deuxième. */
function suivreNavigation() {
  const main = app.querySelector('main');
  const niveau = !app.querySelector('[data-retour]') ? 0 : main.classList.contains('home') ? 1 : undefined;
  const { title = '', page = '', game = '' } = main.dataset;
  navigation.affiche([main.classList[1], title, page, game].join(' '), niveau);
}

/** À arrêter à chaque changement d'écran, quel qu'il soit : la main qui montre le geste (demo.js)… */
export const auChangement = new Set();

let leaveScreen = null; // ce qu'il faut arrêter en quittant l'écran affiché (le micro…)

/** Ce qu'il faut arrêter en quittant l'écran affiché : le micro, un minuteur… */
export function quandOnQuitte(stop) {
  leaveScreen = stop;
}

/**
 * Une nouvelle version de l'app a pris la main (service worker) : la page se recharge sur « Qui joue ? »
 * ou sur l'accueil d'un enfant (on y revient au même endroit), jamais pendant une partie ni dans
 * l'espace parents : alors, dès qu'on revient à l'un de ces deux écrans.
 */
let reloadPending = false;
/** Une nouvelle version a pris la suite : les fichiers pas encore chargés viendraient d'elle, pas de celle-ci. */
export const versionDepassee = () => reloadPending;
const safeToReload = () => Boolean(app.querySelector(':scope > main.screen.profiles:not(.duo-pick), :scope > main.screen.home'));

export function reloadWhenSafe() {
  reloadPending = true;
  if (safeToReload()) location.reload();
}

export function show(...children) {
  stopSpeaking();
  stopStoryAudio();
  for (const arreter of auChangement) arreter();
  if (leaveScreen) {
    const leave = leaveScreen;
    leaveScreen = null;
    leave();
  }
  document.body.classList.toggle('easy-read', Boolean(child()?.easyRead));
  applyA11y(child());
  // réglage du système « augmenter le contraste » : le fort contraste, même sans réglage du profil
  if (globalThis.matchMedia?.('(prefers-contrast: more)').matches) document.body.classList.add('a11y-contrast');
  setSoundsSoft(a11y(child()).calm); // mode calme : petits sons plus doux
  clearCaption();
  document.body.dataset.season = seasonsShown() ? currentSeason().id : '';
  app.replaceChildren(...children.filter(Boolean));
  screenAccess();
  suivreNavigation();
  window.scrollTo(0, 0);
  musicForScreen();
  if (reloadPending && safeToReload()) location.reload();
}

/**
 * Accessibilité de chaque écran : le titre de la page nomme l'écran (lu par les lecteurs d'écran),
 * et un bouton « Aller au contenu », visible seulement au clavier, saute la barre du haut.
 */
function screenAccess() {
  const main = app.querySelector('main');
  const name = main?.dataset.title || main?.querySelector('h1')?.textContent.trim();
  document.title = name ? `${name} – ${APP.name}` : APP.name;
  const content = main?.querySelector(':scope > header.top-bar')?.nextElementSibling;
  if (!content) return;
  app.prepend(h('button', {
    class: 'skip-link',
    onclick: () => {
      content.setAttribute('tabindex', '-1');
      content.focus();
    },
  }, 'Aller au contenu'));
}

export function currentSeason() {
  return seasonOf(new Date());
}

/** Décors de saison : coupés par les parents, ou par le mode calme de l'enfant. */
function seasonsShown() {
  return store.settings.seasonal !== false && !a11y(child()).calm;
}

export function seasonDecor() {
  if (!seasonsShown()) return null;
  return h('div', { class: 'season-decor', 'aria-hidden': 'true' }, currentSeason().deco.map((e) => h('span', {}, e)));
}

/**
 * Un téléphone dans son navigateur, l'app pas installée : les barres prennent de la hauteur (iPhone SE
 * dans Safari : 547 points au lieu de 667). L'accueil et les écrans de jeu sont réduits (transform, voir
 * .ecran-court dans css/) pour garder la mise en page de l'app installée : les réponses restent
 * au-dessus de la barre du bas. Les outils ont leur propre mise en page resserrée (outils.css).
 */
const HAUTEUR_PREVUE = 667;
function fitShortScreen() {
  const { innerWidth: w, innerHeight: h } = window;
  const court = h > w && w < 700 && h < HAUTEUR_PREVUE;
  document.documentElement.classList.toggle('ecran-court', court);
  document.documentElement.style.setProperty('--fit', court ? Math.max(0.75, h / HAUTEUR_PREVUE).toFixed(4) : '1');
}
window.addEventListener('resize', fitShortScreen);
fitShortScreen();

/** La musique douce joue sur l'accueil et les menus, jamais pendant un jeu ni chez les parents. */
export function musicForScreen() {
  const calm = app.querySelector('.screen.play, .screen.parents, .screen.gate') || a11y(child()).calm; // mode calme : jamais de musique
  if (store.settings.music && !calm) startMusic();
  else stopMusic();
}

export function confetti(stars) {
  const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#b980f0'];
  return h('div', { class: 'confetti', 'aria-hidden': 'true' },
    Array.from({ length: stars * 12 }, () => h('span', {
      style: {
        left: `${randInt(rng, 0, 100)}%`,
        background: pick(rng, colors),
        animationDelay: `${rng() * 0.8}s`,
        animationDuration: `${1.8 + rng() * 1.5}s`,
      },
    })));
}
