// Glisser le doigt depuis le bord gauche de l'écran : le geste « précédent » de l'iPhone et de l'iPad.
//
// Dans Safari et sur Android, le navigateur le fait lui-même (navigation.js suit). Dans l'app installée sur
// iPhone ou iPad, celui d'iOS a besoin d'un historique, et saute parfois des étapes : l'app le fait donc ici.
// Un geste qui commence sur ce qu'on trace ou qu'on fait glisser dans un jeu n'est jamais un retour.

const BORD = 30; // le geste commence à moins de 30 points du bord gauche

/** La distance à parcourir : un quart de l'écran, entre 80 et 160 points. */
export const distanceDuRetour = (largeur) => Math.min(160, Math.max(80, largeur / 4));

/**
 * Suit un doigt. `debut` renvoie true si le geste peut être un retour ; `bouge`, où il en est (0 à 1), ou null s'il
 * n'en est pas un (vers le haut, vers le bas) ; `fin`, true si c'est un retour.
 */
export function suivreGeste() {
  let depart = null;
  let avance = 0;
  return {
    debut({ x, y, t, largeur }) {
      avance = 0;
      depart = x <= BORD ? { x, y, t, distance: distanceDuRetour(largeur) } : null;
      return Boolean(depart);
    },
    bouge({ x, y, t }) {
      if (!depart) return null;
      if (t < depart.t) return avance; // un point du geste d'avant, livré en retard par le navigateur
      const dx = x - depart.x;
      const dy = Math.abs(y - depart.y);
      if (dy > 24 && dy > dx / 2) {
        depart = null;
        return null;
      }
      avance = Math.min(1, Math.max(0, dx / depart.distance));
      return avance;
    },
    fin() {
      const retour = Boolean(depart) && avance === 1;
      depart = null;
      return retour;
    },
  };
}

/** Ce qu'on trace ou qu'on fait glisser : le navigateur n'y défile pas (touch-action: none). */
function seGlisse(element) {
  for (let el = element; el && el !== document.body; el = el.parentElement) {
    if (getComputedStyle(el).touchAction === 'none' || el.matches('input[type="range"]')) return true;
  }
  return false;
}

/** Écoute le geste ; `possible()` : l'écran a-t-il un retour ; `retour()` : le faire. */
export function ecouterGesteRetour({ possible, retour }) {
  const geste = suivreGeste();
  let fleche = null;
  const effacer = () => { fleche?.remove(); fleche = null; };
  const point = (event) => ({ x: event.touches[0].clientX, y: event.touches[0].clientY, t: event.timeStamp, largeur: window.innerWidth });
  let suivi = false;

  document.addEventListener('touchstart', (event) => {
    effacer();
    suivi = event.touches.length === 1 && geste.debut(point(event)) && possible() && !seGlisse(event.target);
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!suivi) return;
    const avance = event.touches.length === 1 ? geste.bouge(point(event)) : null;
    if (avance === null) {
      suivi = false;
      effacer();
      return;
    }
    if (!fleche && avance > 0.1) {
      fleche = document.createElement('div');
      fleche.className = 'geste-retour';
      fleche.setAttribute('aria-hidden', 'true');
      fleche.textContent = '‹';
      document.body.append(fleche);
    }
    if (fleche) {
      fleche.style.setProperty('--avance', avance.toFixed(2));
      fleche.classList.toggle('pret', avance === 1);
    }
  }, { passive: true });
  document.addEventListener('touchend', () => {
    effacer();
    if (suivi && geste.fin()) retour();
    suivi = false;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { suivi = false; effacer(); }, { passive: true });
}
