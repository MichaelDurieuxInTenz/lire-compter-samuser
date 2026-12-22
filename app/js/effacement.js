// « Tout effacer » : retire de l'appareil tout ce que l'app sait de la famille. Les fichiers de l'app et
// les sons d'Estelle, sans donnée personnelle, restent (l'app s'ouvre encore sans Internet).

import { effacerEnregistrements } from './recordings.js';

const PREFIXE = 'lire-et-compter'; // toutes les clés de l'app (storage.js, barriere.js, voix-telechargement.js)

function vider(magasin, garder = () => false) {
  try {
    const cles = Array.from({ length: magasin.length }, (_, i) => magasin.key(i)).filter((cle) => !garder(cle));
    for (const cle of cles) magasin.removeItem(cle);
    return true;
  } catch {
    return !magasin; // stockage refusé par le navigateur : il n'y a rien à effacer
  }
}

/** Renvoie true si tout est effacé (profils, réglages, code parental, histoires enregistrées). */
export async function effacerTout({ local = globalThis.localStorage, session = globalThis.sessionStorage, voix = effacerEnregistrements } = {}) {
  const enregistrements = await voix();
  const profils = vider(local, (cle) => !cle.startsWith(PREFIXE));
  return vider(session) && profils && enregistrements;
}
