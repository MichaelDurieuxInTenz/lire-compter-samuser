// Petites fonctions d'écriture en français, partagées par les jeux et les écrans.

/** « le chat » → « Le chat ». */
export const capitale = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1);

const enumerer = (mots, lien) => (mots.length > 1 ? `${mots.slice(0, -1).join(', ')} ${lien} ${mots.at(-1)}` : mots[0] || '');

/** « Alice, Lucas et Lou ». */
export const listeEt = (mots) => enumerer(mots, 'et');

/** « en bois, en métal ou en verre » : les réponses lues à voix haute. */
export const listeOu = (mots) => enumerer(mots, 'ou');

/** « 3 histoires », « 1 jeu », « 2 jeux » : `pluriel` quand il ne suffit pas d'ajouter un s. */
export const compte = (n, mot, pluriel = `${mot}s`) => `${n} ${n > 1 ? pluriel : mot}`;
