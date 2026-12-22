// Les réglages, une rubrique par écran.

import { changelog, topBar } from '../barre.js';
import { makeCharacter } from '../characters.js';
import { isStandalone } from '../commun.js';
import { APP } from '../config.js';
import { show } from '../ecran.js';
import { installSteps } from '../ecrans/installation.js';
import { applySettings, save, say, store } from '../etat.js';
import { avatar, h } from '../render-base.js';
import { dateEnClair } from '../sauvegarde.js';
import { stopMusic } from '../sounds.js';
import { GRADES } from '../storage.js';
import { listFrenchVoices, naturalVoiceFiles } from '../speech.js';
import { listeEt } from '../texte.js';
import { prefetchVoices, reseauCompte, toutTelecharger, voiceDownload } from '../voix-telechargement.js';
import { parentCodeCard } from './barriere.js';
import { choiceSetting, toggle } from './champs.js';
import { a11yState, childEditScreen } from './enfant.js';
import { openFiches, parentsScreen } from './espace.js';
import { backupCard } from './sauvegarde.js';
import { verifCard } from './verif.js';
import { viePriveeContenu } from './vie-privee.js';
import { voicesCard } from './voix-histoires.js';

/** Réglages : « Voix naturelle » et l'état du téléchargement des sons. */
function naturalVoiceRow() {
  const state = h('p', { class: 'muted small natural-voice-state', 'aria-live': 'polite' });
  const draw = () => {
    // l'écran des réglages a été quitté : on ne suit plus le téléchargement
    if (state.isConnected) state.dataset.seen = '1';
    else if (state.dataset.seen) {
      voiceDownload.listeners.delete(draw);
      return;
    }
    const total = naturalVoiceFiles().length;
    if (!total) state.textContent = 'Les sons de la voix naturelle ne sont pas encore disponibles : la voix de l’appareil est utilisée.';
    else if (store.settings.naturalVoice === false) state.textContent = 'Coupée : la voix de l’appareil est utilisée.';
    else if (voiceDownload.total && voiceDownload.done < voiceDownload.total) {
      state.textContent = `Téléchargement pour jouer sans Internet : ${voiceDownload.done.toLocaleString('fr-FR')} sons sur ${voiceDownload.total.toLocaleString('fr-FR')}.`;
    } else if (voiceDownload.total && voiceDownload.portee === 'tout') state.textContent = 'Toute la voix est sur l’appareil : elle marche aussi sans Internet, dans toutes les classes.';
    else if (voiceDownload.total) state.textContent = `La voix marche sans Internet pour ${classes()}. Le reste vient du réseau au moment d’être dit.`;
    else if (reseauCompte()) state.textContent = 'Données mobiles ou économiseur de données : la voix n’est pas téléchargée d’avance.';
    else state.textContent = 'La voix de chaque classe se télécharge toute seule, en arrière-plan.';
    // d'avance : la classe (sur un réseau compté, seulement si on le demande), puis tout, avant un voyage
    const libre = Boolean(total) && store.settings.naturalVoice !== false && !voiceDownload.running;
    classeBtn.hidden = !(libre && reseauCompte() && !voiceDownload.total);
    toutBtn.hidden = !libre || (toutTelecharger() && voiceDownload.done >= voiceDownload.total && voiceDownload.total > 0);
  };
  const classeBtn = h('button', { type: 'button', class: 'big-btn', 'data-voix': 'classe', hidden: true, onclick: () => prefetchVoices({ demande: true }).then(draw) }, 'Télécharger maintenant');
  const toutBtn = h('button', {
    type: 'button', class: 'big-btn', 'data-voix': 'tout', hidden: true,
    onclick: () => {
      store.settings.toutesLesVoix = true;
      save();
      prefetchVoices({ demande: true }).then(draw);
    },
  }, 'Tout télécharger avant un voyage (155 Mo)');
  voiceDownload.listeners.add(draw);
  draw();
  return h('div', { class: 'natural-voice' },
    toggle('Voix naturelle (Estelle)', store.settings.naturalVoice !== false, (v) => {
      store.settings.naturalVoice = v;
      applySettings();
      save();
      draw();
      if (v) prefetchVoices();
      say(makeCharacter('voix', { name: 'Léa' }), 'Bravo ! Tu as trouvé la bonne réponse.');
    }),
    state, classeBtn, toutBtn);
}

/** « la petite section et le CP » : les classes des enfants. */
function classes() {
  const nom = (classe) => (/section/.test(GRADES[classe]) ? `la ${GRADES[classe].toLowerCase()}` : `le ${GRADES[classe]}`);
  return listeEt([...new Set(store.order.map((id) => nom(store.profiles[id].grade)))]);
}

function voiceRow(voiceList) {
  const sample = makeCharacter('voix', { name: 'Léa' });
  const select = h('select', { class: 'select', 'aria-label': 'Voix de l’application' },
    h('option', { value: '' }, 'Automatique (la plus naturelle)'),
    voiceList.map((v) => h('option', { value: v.id, selected: (store.settings.voices.main || store.settings.voices.female) === v.id }, `${v.name} (${v.lang})`)));
  const test = () => say(sample, 'Bravo ! Tu as trouvé la bonne réponse.');
  select.addEventListener('change', () => {
    store.settings.voices = { main: select.value || undefined };
    save();
    applySettings();
    test();
  });
  return h('div', { class: 'setting voice-row' },
    h('span', {}, 'Voix'),
    h('div', { class: 'voice-ctrl' }, select,
      h('button', { class: 'mini-btn', 'aria-label': 'Écouter la voix', onclick: test }, '▶')));
}

/** Réglages → Accessibilité : une ligne par enfant (ses réglages en bref), qui ouvre sa section Accessibilité. */
function a11yShortcuts() {
  return [
    h('p', { class: 'muted settings-intro' }, 'Taille du texte, contraste, grands boutons, sous-titres… se règlent pour chaque enfant.'),
    h('nav', { class: 'card settings-list', 'aria-label': 'Accessibilité de chaque enfant' }, store.order.map((id) => {
      const portrait = avatar(id, 'avatar-xs');
      portrait.setAttribute('aria-hidden', 'true'); // le prénom est écrit à côté
      return h('button', {
        type: 'button', class: 'settings-row a11y-shortcut', 'data-a11y-shortcut': id,
        onclick: () => childEditScreen(id, '', { section: 'a11y', from: 'reglages' }),
      },
      portrait,
      h('span', { class: 'settings-row-text' }, h('b', {}, store.profiles[id].name), h('span', { class: 'settings-row-sub' }, a11yState(store.profiles[id]))),
      h('span', { class: 'settings-row-chevron', 'aria-hidden': 'true' }));
    })),
  ];
}

/** Réglages → Son et voix : la voix des consignes, les petits sons, la musique. */
function soundCard() {
  const voiceList = listFrenchVoices();
  return h('section', { class: 'card' },
    h('h2', {}, 'Voix et sons'),
    toggle('Consignes lues à voix haute', store.settings.voice, (v) => { store.settings.voice = v; applySettings(); save(); }, 'voice'),
    naturalVoiceRow(),
    voiceList.length ? voiceRow(voiceList) : null,
    toggle('Petits sons', store.settings.sounds, (v) => { store.settings.sounds = v; applySettings(); save(); }, 'sounds'),
    toggle('Musique douce (accueil et menus)', Boolean(store.settings.music), (v) => { store.settings.music = v; save(); if (!v) stopMusic(); }, 'music'),
    h('p', { class: 'muted small' }, 'Voix de l’appareil (phrases rares, ou voix naturelle coupée) : pour qu’elle soit plus naturelle, Réglages de l’iPhone → Accessibilité → Contenu énoncé → Voix → Français, puis téléchargez une voix « Premium » ou « améliorée ».'));
}

/** Réglages → Cet appareil : installer l'icône (sauf dans l'app installée). */
function installCard() {
  return h('section', { class: 'card install-card' },
    h('h2', {}, 'Installer sur l’écran d’accueil'),
    installSteps(),
    h('p', { class: 'muted small' }, 'Les prénoms et les progrès sont gardés sur cet appareil, dans ce navigateur, d’une version de l’app à l’autre. Sur iPhone et iPad, l’app installée est en plus protégée : le navigateur ne peut pas effacer ses données. Mais elle a ses propres données : pour y retrouver les profils créés dans le navigateur, enregistrez une sauvegarde (Réglages → Sauvegarde), puis restaurez-la dans l’app.'));
}

/** Réglages → À propos : la version, le journal des modifications, le contact et les crédits. */
function aboutCard() {
  return h('section', { class: 'card about' },
    h('div', { class: 'setting' }, h('span', {}, 'Version'), h('b', { 'data-version': APP.version }, APP.version)),
    changelog(),
    h('div', { class: 'credits' },
      h('p', {}, h('b', {}, APP.name), ' · conçue par ', h('b', {}, APP.author)),
      h('p', { class: 'contact' }, 'Une remarque, un bug, une idée ? Écrivez à ',
        h('a', { class: 'link-action', href: `mailto:${APP.contact}?subject=${encodeURIComponent(APP.name)}`, 'data-contact': '' }, APP.contact), '.'),
      h('p', { class: 'muted small' }, 'Police Andika © SIL International (licence OFL).'),
      h('p', { class: 'muted small' }, 'Emoji de secours (quand l’appareil n’en a pas en couleur) : Twemoji © Twitter, licence CC-BY 4.0.'),
      h('p', { class: 'muted small' }, 'Voix naturelle : Pocket TTS © Kyutai, voix « Estelle » (corpus CML-TTS, licence CC-BY 4.0).')));
}

/** « Voix d'Estelle · petits sons · musique » : l'état de Son et voix en une ligne. */
function soundState() {
  const { voice, naturalVoice, sounds, music } = store.settings;
  const list = [voice ? (naturalVoice === false ? 'voix de l’appareil' : 'voix d’Estelle') : 'consignes non lues', sounds && 'petits sons', music && 'musique'];
  const text = list.filter(Boolean).join(' · ');
  return text[0].toUpperCase() + text.slice(1);
}

/** Les rubriques des Réglages : [id, icône, titre, état en une ligne, contenu de son écran]. */
const SETTINGS_PAGES = [
  ['son', '🔊', 'Son et voix', soundState, () => [soundCard(), voicesCard()]],
  ['acces', '♿', 'Accessibilité', () => 'Taille du texte, contraste…', a11yShortcuts],
  ['fiches', '🖨️', 'Fiches à imprimer', () => 'Exercices sur papier et corrigés'],
  ['sauvegarde', '💾', 'Sauvegarde', () => {
    const when = dateEnClair(store.settings.lastBackup);
    return when ? `Dernière : le ${when}` : 'Pas encore de sauvegarde';
  }, () => [backupCard()]],
  ['appareil', '📱', 'Cet appareil', () => (isStandalone() ? 'Code parental, vérifier l’affichage' : 'Installer l’icône, code parental, vérifier l’affichage'),
    () => [isStandalone() ? null : installCard(), parentCodeCard(), verifCard()]],
  ['vieprivee', '🔒', 'Vie privée', () => 'Vos données, vos droits, tout effacer', () => viePriveeContenu()],
  ['apropos', 'ℹ️', 'À propos', () => `Version ${APP.version} · nouveautés · contact`, () => [aboutCard()]],
];

/** Une rubrique des Réglages, sur son propre écran (retour : la liste des Réglages). */
export function settingsPage(id) {
  const [, , title, , content] = SETTINGS_PAGES.find(([page]) => page === id);
  show(h('main', { class: 'screen parents settings settings-page', 'data-page': id, 'data-title': `Réglages : ${title}` },
    topBar({ onBack: () => parentsScreen({ tab: 'reglages' }), title }),
    ...content().filter(Boolean)));
}

/** Réglages : une ligne par rubrique, chacune ouvre son écran ; en dessous, les réglages des parties. */
export function settingsTab() {
  const fichesChild = store.active && store.profiles[store.active] ? store.active : store.order[0];
  const open = (id) => {
    if (id === 'fiches') return openFiches(fichesChild, 'reglages');
    // un seul enfant : directement sa section Accessibilité
    if (id === 'acces' && store.order.length === 1) return childEditScreen(store.order[0], '', { section: 'a11y', from: 'reglages' });
    return settingsPage(id);
  };
  return h('div', { class: 'tab-panel settings' },
    h('nav', { class: 'card settings-list', 'aria-label': 'Rubriques des réglages' },
      SETTINGS_PAGES.map(([id, emoji, title, state]) => h('button', {
        type: 'button', class: 'settings-row', 'data-settings-page': id, ...(id === 'fiches' ? { 'data-fiches': 'reglages' } : {}),
        onclick: () => open(id),
      },
      h('span', { class: 'settings-row-icon', 'aria-hidden': 'true' }, emoji),
      h('span', { class: 'settings-row-text' }, h('b', {}, title), h('span', { class: 'settings-row-sub' }, state())),
      h('span', { class: 'settings-row-chevron', 'aria-hidden': 'true' })))),
    h('section', { class: 'card' },
      h('h2', {}, 'Les parties'),
      // le choix est dit par aria-checked, pas seulement par la couleur du bouton
      choiceSetting('Questions par partie', 'session-length', [[5, '5'], [10, '10'], [15, '15']], store.settings.sessionLength,
        (v) => { store.settings.sessionLength = v; save(); }),
      toggle('Décors de saison (Noël, Halloween…)', store.settings.seasonal !== false, (v) => { store.settings.seasonal = v; save(); })));
}
