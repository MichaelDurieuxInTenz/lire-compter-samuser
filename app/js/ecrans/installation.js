// L'invitation à installer l'app sur l'écran d'accueil.

import { isStandalone } from '../commun.js';
import { save, store } from '../etat.js';
import { ceNavigateur, etapesInstallation, pourquoiInstaller } from '../installation.js';
import { h } from '../render-base.js';
import { profileScreen } from './profils.js';

// Android et ordinateur (Chrome, Edge, Brave, Samsung Internet) : le navigateur propose lui-même
// l'installation, parfois après l'affichage de « Qui joue ? » : l'invitation montre alors son bouton.
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  refreshInstallHint();
});
addEventListener('appinstalled', () => {
  installPrompt = null;
  store.settings.installHintDone = true;
  save();
  refreshInstallHint();
});

/** L'invitation à installer, refaite sur place (bouton du navigateur arrivé, app installée). */
function refreshInstallHint() {
  const card = document.querySelector('[data-install-hint]');
  if (!card) return;
  const fresh = installHint();
  if (fresh) card.replaceWith(fresh);
  else card.remove();
}

/** Les étapes pour mettre l'icône sur l'écran d'accueil, selon l'appareil et le navigateur. */
export function installSteps() {
  return h('ol', { class: 'plain-list install-steps' }, etapesInstallation(ceNavigateur()).map((step) => h('li', {}, step)));
}

/**
 * Sous « Qui joue ? » : inviter à installer l'icône. Sur iPhone et iPad, le navigateur peut effacer
 * les données d'un site qu'on n'a pas ouvert depuis 7 jours ; l'app installée est protégée.
 */
export function installHint() {
  const settings = store.settings;
  if (isStandalone() || settings.installHintDone || Date.now() < (settings.installHintUntil || 0)) return null;
  const hide = (patch) => {
    Object.assign(store.settings, patch);
    save();
    profileScreen();
  };
  const install = installPrompt
    ? h('button', {
      class: 'big-btn primary', 'data-install': '',
      onclick: async () => {
        const prompt = installPrompt;
        installPrompt = null; // l'invite du navigateur ne sert qu'une fois
        prompt.prompt();
        const { outcome } = await prompt.userChoice.catch(() => ({}));
        if (outcome === 'accepted') hide({ installHintDone: true });
        else refreshInstallHint();
      },
    }, '📲 Installer l’app')
    : null;
  return h('section', { class: 'card install-hint', 'data-install-hint': '' },
    h('h2', {}, '📲 Mettez l’icône sur l’écran d’accueil'),
    h('p', {}, pourquoiInstaller(ceNavigateur())),
    install || h('details', { class: 'install-how' }, h('summary', {}, 'Comment faire ?'), installSteps()),
    h('div', { class: 'install-actions' },
      h('button', { class: 'link-action', 'data-install-later': '', onclick: () => hide({ installHintUntil: Date.now() + 14 * 24 * 3600 * 1000 }) }, 'Plus tard'),
      h('button', { class: 'link-action', 'data-install-done': '', onclick: () => hide({ installHintDone: true }) }, 'J’ai déjà l’icône')));
}
