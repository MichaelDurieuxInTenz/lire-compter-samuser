// Les barres du haut et du bas, communes à tous les écrans : retour, titre, son, voix, étoiles, version.

import { stopStoryAudio } from './audio-histoires.js';
import { app, SVG_NS } from './commun.js';
import { APP, CHANGELOG } from './config.js';
import { musicForScreen, navigation } from './ecran.js';
import { applySettings, child, me, save, say, store } from './etat.js';
import { h } from './render-base.js';

export function starCounter() {
  return h('div', { class: 'star-counter', 'aria-label': `${child().stars} étoiles` }, '⭐ ', child().stars);
}

// Le son (musique et petits sons) et la voix : allumés ou non, d'après les réglages
const SOUND_ON = {
  sound: () => store.settings.sounds !== false || Boolean(store.settings.music),
  voice: () => store.settings.voice !== false,
};

/**
 * Met à jour les boutons du son et de la voix, et les interrupteurs des réglages des parents,
 * après un changement fait par l'un ou par l'autre.
 */
export function syncSoundControls() {
  for (const btn of app.querySelectorAll('.sound-toggle')) {
    const on = SOUND_ON[btn.dataset.kind]();
    btn.classList.toggle('off', !on);
    btn.setAttribute('aria-pressed', String(on));
  }
  for (const box of app.querySelectorAll('input[data-setting]')) {
    const value = store.settings[box.dataset.setting];
    box.checked = box.dataset.setting === 'music' ? Boolean(value) : value !== false;
  }
}

/**
 * Le son (musique et petits sons) et la voix, à couper ou remettre d'un geste sur chaque écran
 * (les mêmes réglages que dans l'espace parents). Coupé : l'icône est barrée, pas seulement plus pâle.
 * Le son coupé coupe la musique et les petits sons ; remis, il remet les deux.
 */
function soundToggles() {
  const button = (kind, label, emoji, onToggle) => {
    const btn = h('button', { class: 'sound-toggle', 'data-kind': kind, [`data-toggle-${kind}`]: '', 'aria-label': label },
      h('span', { 'aria-hidden': 'true' }, emoji));
    btn.addEventListener('click', () => {
      onToggle(!SOUND_ON[kind]());
      save();
      syncSoundControls();
    });
    btn.classList.toggle('off', !SOUND_ON[kind]());
    btn.setAttribute('aria-pressed', String(SOUND_ON[kind]()));
    return btn;
  };
  return [
    button('sound', 'Musique et sons', '🎵', (on) => {
      store.settings.sounds = on;
      store.settings.music = on;
      applySettings();
      musicForScreen();
    }),
    // pas 🔊 : dans les jeux, 🔊 fait réécouter la consigne
    button('voice', 'Voix', '🗣️', (on) => {
      store.settings.voice = on;
      applySettings();
      stopStoryAudio();
      if (!on) return;
      // la voix revient : pendant un jeu, la consigne est redite ; ailleurs, bonjour (pas chez les parents)
      const instruction = app.querySelector('.screen.play .bubble');
      if (instruction) instruction.click();
      else if (child() && !app.querySelector('.screen.parents, .screen.gate')) say(me(), `Bonjour ${me().spoken} !`);
    }),
  ];
}

/** Le son et la voix, puis ce qui est déjà à droite de la barre (les étoiles…). */
export function barActions(right) {
  return h('div', { class: 'bar-actions' }, ...soundToggles(), right);
}

/**
 * Croix (quitter) ou flèche (retour) de la barre du haut, dessinées en SVG : certains navigateurs
 * (écran de voiture, Linux sans polices) n'ont pas le caractère « ✕ » et laissaient un rond vide.
 */
export function barIcon(kind) {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('class', 'bar-icon');
  el.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', kind === 'close' ? 'M6 6 L18 18 M18 6 L6 18' : 'M19 12 H6 M11 6 L5 12 L11 18');
  el.append(path);
  return el;
}

/** La flèche (retour) ou la croix (quitter). Le Retour du navigateur fait la même chose (data-retour, navigation.js). */
function backButton(onBack, label) {
  return h('button', { type: 'button', class: 'icon-btn', onclick: () => navigation.reculer(onBack), 'data-retour': '', 'aria-label': label },
    barIcon(label === 'Quitter' ? 'close' : 'back'));
}

export function topBar({ onBack, backLabel = 'Retour', title, right }) {
  const text = title && !(title instanceof Node);
  // un titre écrit passe sous la barre sur un téléphone en portrait (voir .top-bar.has-title)
  return h('header', { class: text ? 'top-bar has-title' : 'top-bar' },
    onBack ? backButton(onBack, backLabel) : h('span'),
    text ? h('h1', { class: 'top-title' }, title) : title || h('span'),
    barActions(right));
}

/** Les mêmes boutons dans les coins du haut, sur les écrans sans barre (résultats, bienvenue) : retour, son et voix. */
export function cornerActions(onBack) {
  return [
    onBack ? h('div', { class: 'corner corner-back' }, backButton(onBack, 'Retour')) : null,
    h('div', { class: 'bar-actions corner' }, ...soundToggles()),
  ];
}

/** Le journal des modifications, replié (Réglages, et en bas de « Qui joue ? »). */
export function changelog() {
  return h('details', { class: 'changelog' },
    h('summary', {}, 'Journal des modifications'),
    CHANGELOG.map((entry) => h('div', { class: 'changelog-entry' },
      h('h3', {}, `Version ${entry.version}`, h('span', { class: 'muted small' }, ` · ${new Date(entry.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`)),
      h('ul', { class: 'plain-list' }, entry.changes.map((c) => h('li', {}, c))))));
}

/** En bas de « Qui joue ? » : le son, la voix, la version, le contact et le journal, en petit. */
export function appFooter() {
  return h('footer', { class: 'app-footer' },
    h('div', { class: 'bar-actions' }, ...soundToggles()),
    h('p', {}, h('span', { 'data-version': APP.version }, `Version ${APP.version}`), ' · Contact : ',
      h('a', { href: `mailto:${APP.contact}` }, APP.author)),
    changelog());
}
