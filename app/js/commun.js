// Petites fonctions partagées par tous les écrans, sans rien savoir de l'enfant ni des jeux.

export const app = document.getElementById('app');
export const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Typographie française : espace insécable avant ? ! : ; et trait d'union insécable
 * (« Zoé-Lou » ne se coupe jamais en fin de ligne, « sera-t-il » non plus : la lettre qui
 * suit le trait d'union n'est pas consommée, pour traiter aussi le trait d'union suivant).
 */
export function frenchSpacing(text) {
  return text.replace(/ ([?!:;])/g, '\u00a0$1').replace(/(\p{L})-(?=\p{L})/gu, '$1\u2011');
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Au clavier (Tab, Entrée, Espace) : un élément qui n'est pas un bouton (un morceau de dessin,
 * un objet) se comporte comme un bouton. `label` dit ce qu'il est (et son état).
 */
export function keyButton(el, label) {
  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'button');
  if (label) el.setAttribute('aria-label', label);
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  });
  return el;
}

/** Les flèches du clavier, tant que `el` est à l'écran (labyrinthes). `move(dx, dy)`. */
export function arrowKeys(el, move) {
  const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const onKey = (e) => {
    if (!el.isConnected) {
      window.removeEventListener('keydown', onKey);
      return;
    }
    const dir = DIRS[e.key];
    if (!dir || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, select, textarea')) return;
    e.preventDefault();
    move(...dir);
  };
  window.addEventListener('keydown', onKey);
}

export function isStandalone() {
  return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
}

export function sessionFlag(key, set = false) {
  try {
    if (set) sessionStorage.setItem(key, '1');
    return sessionStorage.getItem(key);
  } catch {
    return null; // navigation privée
  }
}

export function clearSessionFlag(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // navigation privée
  }
}
