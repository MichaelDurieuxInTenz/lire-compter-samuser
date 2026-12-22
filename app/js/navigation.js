// Le bouton Retour du navigateur ou du téléphone fait la même chose que la flèche (ou la croix) de l'écran.
//
// L'app n'a qu'une page : chaque écran affiché en plus ajoute une étape à l'historique du navigateur
// (history), « Qui joue ? » étant la première et l'accueil d'un enfant la deuxième. Quand l'utilisateur
// revient en arrière, le bouton marqué data-retour de l'écran est touché à sa place. Un écran sans
// data-retour est un point de départ : Retour y quitte l'app, comme partout.

/**
 * `histoire` : window.history ; `retour()` : touche le bouton de retour de l'écran ; `fermer()` : ferme la
 * fenêtre ouverte par-dessus l'écran, et renvoie true s'il y en avait une.
 */
export function creerNavigation({ histoire, retour, fermer = () => false }) {
  let voulu = 0; // le nombre d'étapes que l'historique devrait compter pour l'écran affiché
  let derniere = ''; // l'écran affiché
  let recule = false; // l'écran suivant est affiché par le bouton de retour
  let enRoute = false; // un déplacement demandé à l'historique, pas encore fait
  const etapes = () => histoire.state?.etape || 0;

  function accorder() {
    if (enRoute) return; // refait à l'arrivée (popstate)
    const ecart = voulu - etapes();
    if (ecart < 0) {
      enRoute = true;
      histoire.go(ecart);
      return;
    }
    for (let i = 0; i < ecart; i += 1) histoire.pushState({ etape: etapes() + 1 }, '');
  }

  return {
    /** Le bouton de retour vient d'être touché : l'écran affiché ensuite est une étape en arrière. */
    reculer(faire) {
      recule = true;
      try { faire(); } finally { recule = false; }
    },

    /** Un écran est affiché. `cle` : quel écran ; `niveau` : son étape, si elle ne dépend pas du chemin. */
    affiche(cle, niveau) {
      if (niveau !== undefined) voulu = niveau;
      else if (recule) voulu = Math.max(1, voulu - 1);
      else if (cle !== derniere) voulu += 1;
      voulu = Math.max(niveau ?? 1, voulu);
      derniere = cle;
      accorder();
    },

    /** Le geste « précédent » fait par l'app (geste-retour.js) : ferme la fenêtre ouverte, sinon touche le bouton. */
    geste() {
      if (!fermer()) retour();
    },

    /** L'historique a bougé (popstate) : à notre demande, ou parce que l'utilisateur est revenu en arrière. */
    historiqueBouge() {
      if (enRoute) enRoute = false;
      else if (etapes() < voulu && !fermer()) {
        voulu = etapes() + 1; // plusieurs étapes d'un coup : un seul retour, le bon
        retour();
      }
      accorder(); // l'écran n'a pas changé (réponse « Annuler »…), ou « Suivant » : l'historique reprend sa place
    },
  };
}
