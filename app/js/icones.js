// Les pictogrammes de l'interface et des rubriques, dessinés en SVG.

import { h } from './render-base.js';

// Petits pictogrammes (traits fins, couleur du texte).
const ICONS = {
  parents: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>',
  suivi: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  enfants: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.6c2.3.2 4 1.8 4.6 4.4"/>',
  reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.2l2.1 2.1M17.7 15.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.8l2.1-2.1M17.7 8.3l2.1-2.1"/>',
  partager: '<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sauvegarder: '<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  restaurer: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
};

// Accueil : le dessin au trait de chaque rubrique, blanc dans une pastille de sa couleur (l'emoji
// de la rubrique reste dans sa liste de jeux)
const RUBRIQUE_ICONS = {
  francais: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
  histoires: '<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z"/><path d="M12 6v14"/>',
  maths: '<path d="M5 8h6M8 5v6M14 8h5M5 17h6M14 15h5M14 19h5"/>',
  jeux: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01" stroke-width="3"/>',
  temps: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  monde: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  sciences: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10"/>',
  anglais: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h4M8 12h7"/>',
  outils: '<path d="M3 9h18v10H3zM9 9V6h6v3M3 13h18"/>',
};

export function rubriqueIcon(id, emoji) {
  const el = h('span', { class: 'domain-icon', 'aria-hidden': 'true' });
  if (RUBRIQUE_ICONS[id]) {
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${RUBRIQUE_ICONS[id]}</svg>`;
  } else {
    el.textContent = emoji;
  }
  return el;
}

export function icon(name) {
  const el = h('span', { class: `icon icon-${name}`, 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return el;
}
