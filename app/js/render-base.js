// De quoi dessiner n'importe quel écran : créer un élément (h) et le portrait d'un enfant. Le dessin des
// questions des jeux est dans render.js, chargé avec la première partie.

import { ACCESSORIES, avatarSvg } from './characters.js';

// Un aria-label n'est lu que sur un élément qui a un rôle (norme ARIA) : ces balises n'en ont pas.
const SANS_ROLE = new Set(['div', 'span', 'p', 'b', 'i', 'strong', 'em']);
const A_LIRE = 'button, a, input, select, textarea, [role], [aria-label], [tabindex], img[alt]';

/**
 * h('div', {class: 'x', onclick}, enfant1, enfant2…)
 * Un bouton n'envoie un formulaire que s'il est marqué type: 'submit'. Un élément sans rôle qui porte un
 * aria-label en reçoit un : une image (un dessin, « ⭐ 12 ») ou, s'il contient de quoi lire ou toucher, un groupe.
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') {
      for (const [prop, v] of Object.entries(value)) {
        // une valeur absente ne doit pas devenir « undefined » : var(--scale, 1) n'utiliserait plus son 1
        if (v === undefined || v === null) continue;
        if (prop.startsWith('--')) el.style.setProperty(prop, v); // variables CSS (--cols…)
        else el.style[prop] = v;
      }
    }
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  if (tag === 'button' && !el.hasAttribute('type')) el.type = 'button';
  if (SANS_ROLE.has(tag) && el.hasAttribute('aria-label') && !el.hasAttribute('role')) {
    el.setAttribute('role', el.childNodes.length && !el.querySelector(A_LIRE) ? 'img' : 'group');
  }
  return el;
}

// Profils des enfants (prénom, dessin, photo) pour dessiner les portraits.
let profiles = {};
export function setProfiles(map) {
  profiles = { ...map };
}

/** Portrait d'un enfant : sa photo si elle existe, sinon son dessin avec son prénom sur le tee-shirt. */
export function avatar(id, extraClass = '', override = null) {
  const { name = '', look = 'fille', photo = null, style = {} } = override || profiles[id] || {};
  if (photo) {
    const extra = ACCESSORIES.find((a) => a.id === style?.accessory);
    return h('span', { class: `avatar avatar-photo avatar-${id} ${extraClass}` },
      h('img', { src: photo, alt: name }),
      extra ? h('span', { class: 'avatar-extra', 'aria-hidden': 'true' }, extra.emoji) : null,
      h('span', { class: 'avatar-name', 'aria-hidden': 'true' }, name));
  }
  const el = h('span', { class: `avatar avatar-${id} ${extraClass}` });
  el.innerHTML = avatarSvg(look, name, { style: style || {} });
  return el;
}
