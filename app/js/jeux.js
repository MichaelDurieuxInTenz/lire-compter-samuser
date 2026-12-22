// Les jeux, vus par l'app : leur fiche tout de suite (catalogue.js), leur contenu quand on en a besoin.
// Un jeu n'a son `generate` qu'une fois chargé : appeler chargerJeux() avant (partie/lancer.js le fait).

import { CATALOGUE } from './catalogue.js';

export const DOMAINS = CATALOGUE;
export const GAMES = DOMAINS.flatMap((d) => d.games);
const parId = new Map(GAMES.map((jeu) => [jeu.id, jeu]));
const enCours = new Map(); // fichier → son chargement

export function findGame(id) {
  return parId.get(id);
}

export const estCharge = (id) => typeof parId.get(id)?.generate === 'function';

function chargerFichier(fichier) {
  if (!enCours.has(fichier)) {
    const chargement = import(`./games/${fichier}.js`).then((module) => {
      for (const jeu of Object.values(module).flat()) {
        const fiche = jeu?.id && parId.get(jeu.id);
        // ce que la fiche n'a pas : les fonctions du jeu (generate, badge)
        if (fiche) for (const [cle, valeur] of Object.entries(jeu)) if (typeof valeur === 'function') fiche[cle] = valeur;
      }
    });
    enCours.set(fichier, chargement);
    chargement.catch(() => enCours.delete(fichier)); // réseau coupé : on réessaiera
  }
  return enCours.get(fichier);
}

/** Charge le contenu de ces jeux (tous par défaut). */
export async function chargerJeux(ids = GAMES.map((jeu) => jeu.id)) {
  await Promise.all([...new Set(ids.map((id) => parId.get(id)?.fichier).filter(Boolean))].map(chargerFichier));
}
