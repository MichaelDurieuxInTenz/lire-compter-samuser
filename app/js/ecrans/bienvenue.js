// Premier lancement : la création des profils.

import { cornerActions } from '../barre.js';
import { LOOKS } from '../characters.js';
import { show } from '../ecran.js';
import { applySettings, save, store } from '../etat.js';
import { icon } from '../icones.js';
import { restoreCard } from '../parents/sauvegarde.js';
import { avatar, h } from '../render.js';
import { addChild, cleanName, GRADES, MAX_CHILDREN, NAME_MAX } from '../storage.js';
import { profileScreen } from './profils.js';
import { viePriveeScreen } from '../parents/vie-privee.js';

/**
 * Formulaire d'un enfant : prénom, dessin (fille ou garçon, avec le prénom sur le tee-shirt)
 * et classe. Le prénom sert ensuite partout : « Bravo Léa ! », les petits problèmes…
 */
export function childForm({ initial = {}, submitLabel, onSubmit }) {
  const state = { name: initial.name || '', look: initial.look || 'fille', grade: initial.grade || 'CP' };
  const input = h('input', {
    type: 'text', class: 'text-input', 'data-field': 'name', maxlength: NAME_MAX, value: state.name,
    autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', placeholder: 'Prénom', 'aria-label': 'Prénom de l’enfant',
  });
  const looks = h('div', { class: 'look-picker', role: 'radiogroup', 'aria-label': 'Dessin' });
  const grades = h('div', { class: 'segmented grade-picker', role: 'radiogroup', 'aria-label': 'Classe' });
  const error = h('p', { class: 'form-error', 'aria-live': 'polite' });
  const draw = () => {
    looks.replaceChildren(...Object.entries(LOOKS).map(([look, { label }]) => h('button', {
      type: 'button', class: state.look === look ? 'look-option on' : 'look-option', 'data-look': look,
      role: 'radio', 'aria-checked': String(state.look === look), onclick: () => { state.look = look; draw(); },
    }, avatar(`apercu-${look}`, 'avatar-md', { name: cleanName(state.name), look }), h('span', {}, label))));
    grades.replaceChildren(...Object.keys(GRADES).map((g) => h('button', {
      type: 'button', class: state.grade === g ? 'seg on' : 'seg', 'data-grade': g,
      role: 'radio', 'aria-checked': String(state.grade === g), onclick: () => { state.grade = g; draw(); },
    }, g)));
  };
  input.addEventListener('input', () => { state.name = input.value; error.textContent = ''; draw(); });
  draw();
  const submit = (e) => {
    e.preventDefault();
    if (!cleanName(state.name)) {
      error.textContent = 'Écrivez le prénom de l’enfant.';
      input.focus();
      return;
    }
    onSubmit({ ...state, name: cleanName(state.name) });
  };
  return h('form', { class: 'child-form', onsubmit: submit },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Prénom'), input),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Son personnage'), looks),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Classe'), grades),
    error,
    h('button', { type: 'submit', class: 'big-btn primary child-submit' }, submitLabel));
}

/** Premier lancement (ou lien partagé à une autre famille) : on crée les profils des enfants. */
export function welcomeScreen(adding = !store.order.length) {
  const added = store.order.map((id) => h('span', { class: 'child-chip', 'data-child': id }, avatar(id, 'avatar-xs'), store.profiles[id].name));
  show(h('main', { class: 'screen welcome' },
    cornerActions(added.length ? profileScreen : null),
    h('div', { class: 'welcome-hero' },
      h('div', { class: 'welcome-avatars', 'aria-hidden': 'true' },
        avatar('apercu-fille', 'avatar-md', { look: 'fille' }), avatar('apercu-garcon', 'avatar-md', { look: 'garcon' })),
      h('h1', { class: 'welcome-title' }, 'Bienvenue !'),
      h('p', { class: 'welcome-text' }, 'Des jeux pour apprendre à lire, à compter et à parler anglais, de la petite section au CM2.')),
    added.length ? h('section', { class: 'card' }, h('h2', {}, 'Ils vont jouer'), h('div', { class: 'child-chips' }, added)) : null,
    adding
      ? h('section', { class: 'card' },
        h('h2', {}, added.length ? 'Ajouter un autre enfant' : 'Qui va jouer ?'),
        h('p', { class: 'muted small' }, 'Le prénom est écrit sur le tee-shirt du personnage et sert à féliciter l’enfant. Tout reste sur cet appareil. ',
          h('button', { type: 'button', class: 'link-action', 'data-vie-privee': '', onclick: () => viePriveeScreen(() => welcomeScreen()) }, 'Vie privée')),
        childForm({
          submitLabel: 'Ajouter',
          onSubmit: (data) => {
            addChild(store, data);
            save();
            applySettings();
            welcomeScreen(false);
          },
        }))
      : null,
    added.length ? null : restoreCard(),
    added.length
      ? h('div', { class: 'welcome-actions' },
        !adding && store.order.length < MAX_CHILDREN
          ? h('button', { class: 'big-btn add-another', onclick: () => welcomeScreen(true) }, icon('plus'), 'Ajouter un autre enfant')
          : null,
        h('button', { class: 'big-btn primary start-btn', onclick: () => profileScreen() }, 'C’est parti !'))
      : null));
}
