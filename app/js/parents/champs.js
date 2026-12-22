// Les champs des réglages : interrupteur, choix, section repliable.

import { syncSoundControls } from '../barre.js';
import { h } from '../render-base.js';

export function toggle(label, value, onChange, setting) {
  // `setting` : le réglage suivi aussi par les boutons du son et de la voix (voir syncSoundControls)
  const box = h('input', { type: 'checkbox', checked: value, role: 'switch', 'data-setting': setting });
  box.addEventListener('change', () => {
    onChange(box.checked);
    if (setting) syncSoundControls();
  });
  return h('label', { class: 'setting' }, h('span', {}, label), box);
}

/** Un réglage à choix (boutons côte à côte). */
export function choiceSetting(label, key, options, value, onChange) {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const draw = (current) => group.replaceChildren(...options.map(([v, text]) => h('button', {
    class: v === current ? 'seg on' : 'seg', role: 'radio', 'aria-checked': String(v === current), [`data-${key}`]: v,
    onclick: () => { onChange(v); draw(v); },
  }, text)));
  draw(value);
  return h('div', { class: 'setting setting-choice' }, h('span', {}, label), group);
}

/**
 * Une section repliable de l'espace parents : son titre et, dessous, son état en une ligne ; le détail
 * au toucher. `state()` donne cet état : il est récrit après chaque réglage changé dans la section
 * (les réglages s'enregistrent tout de suite).
 */
export function fold({ id, title, state, open = false }, ...content) {
  const sub = h('span', { class: 'fold-sub' });
  const refresh = () => {
    sub.textContent = state?.() || '';
    sub.hidden = !sub.textContent;
  };
  const details = h('details', { class: 'card fold', 'data-fold': id, open },
    h('summary', {}, h('span', { class: 'fold-title' }, title), sub),
    ...content);
  // l'évènement arrive ici après le gestionnaire du bouton touché, qui a déjà changé le réglage
  details.addEventListener('change', refresh);
  details.addEventListener('click', refresh);
  refresh();
  return details;
}
