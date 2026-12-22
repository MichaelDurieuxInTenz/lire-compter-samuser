// La rubrique « Outils » de l'accueil, sans les outils eux-mêmes (outils.js), chargés quand on l'ouvre.

export const RUBRIQUE_OUTILS = { id: 'outils', title: 'Outils', icon: '🧰' };

/** Toutes les classes ont des outils (vérifié par un test) : la rubrique est là, sauf si les parents l'ont masquée. */
export function outilsVisibles(child) {
  return !(child?.hiddenDomains || []).includes(RUBRIQUE_OUTILS.id);
}
