// La fiche d'un enfant : photo, classe, objectifs, accessibilité, jeux masqués ou conseillés.

import { a11y, applyA11y, cleanA11y } from '../a11y.js';
import { topBar } from '../barre.js';
import { show } from '../ecran.js';
import { childForm, welcomeScreen } from '../ecrans/bienvenue.js';
import { applySettings, save, store } from '../etat.js';
import { outilsDeLEnfant, RUBRIQUE_OUTILS } from '../outils.js';
import { squarePhoto } from '../photo.js';
import { featuredGames, MAX_FEATURED, programFor } from '../programs.js';
import { avatar, h } from '../render-base.js';
import { etatSons, sonsCard } from '../sons-vus.js';
import { GRADES, removeChild, resetChild } from '../storage.js';
import { choiceSetting, fold } from './champs.js';
import { parentsScreen } from './espace.js';
import { compte } from '../texte.js';

/** La photo d'un enfant ; `again(message)` redessine sa fiche. */
function photoRow(id, again) {
  const kid = store.profiles[id];
  const status = h('p', { class: 'photo-status muted small', 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', 'data-photo-input': id });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    status.textContent = 'Enregistrement…';
    try {
      const previous = kid.photo;
      kid.photo = await squarePhoto(file);
      if (!save()) {
        kid.photo = previous;
        status.textContent = 'Photo trop lourde pour l’appareil. Essayez une autre photo.';
        return;
      }
      applySettings();
      again(`Photo de ${kid.name} enregistrée ✓`);
    } catch {
      status.textContent = 'Impossible de lire cette image.';
    }
  });
  return h('div', { class: 'photo-row', 'data-photo-row': id },
    avatar(id, 'avatar-md'),
    h('div', { class: 'photo-actions' },
      h('label', { class: 'big-btn primary photo-btn' }, '📷 Choisir une photo', input),
      kid.photo
        ? h('button', {
          class: 'link-action',
          onclick: () => {
            kid.photo = null;
            save();
            applySettings();
            again(`${kid.name} retrouve son dessin.`);
          },
        }, 'Revenir au dessin')
        : null,
      status));
}

/** « Objectif : 3 parties · 20 min par jour au plus ». */
function playTimeState(kid) {
  const parts = kid.goals?.parts || 0;
  const limit = kid.goals?.limit || 0;
  const list = [parts && `objectif : ${parts} parties`, limit && `${limit} min par jour au plus`].filter(Boolean);
  const text = list.join(' · ') || 'sans objectif ni limite de temps';
  return text[0].toUpperCase() + text.slice(1);
}

/** « 2 conseillés ⭐ · 1 rubrique masquée · 3 jeux masqués » (seulement les jeux de sa classe). */
function kidGamesState(kid) {
  const domains = programFor(kid.grade);
  const ids = new Set(domains.flatMap((d) => d.games.map(({ game }) => game.id)));
  // la boîte à outils compte comme une rubrique (outils.js)
  const outilsMasques = (kid.hiddenDomains || []).includes(RUBRIQUE_OUTILS.id) && outilsDeLEnfant({ ...kid, hiddenDomains: [] }).length ? 1 : 0;
  const hiddenDomains = domains.filter((d) => (kid.hiddenDomains || []).includes(d.id)).length + outilsMasques;
  const hiddenGames = (kid.hiddenGames || []).filter((g) => ids.has(g)).length;
  const featured = featuredGames(kid).length;
  const list = [
    featured && `${compte(featured, 'conseillé', 'conseillés')} ⭐`,
    hiddenDomains && compte(hiddenDomains, 'rubrique masquée', 'rubriques masquées'),
    hiddenGames && compte(hiddenGames, 'jeu masqué', 'jeux masqués'),
  ].filter(Boolean);
  return list.join(' · ') || 'Tous ses jeux sont affichés';
}

/**
 * La fiche d'un enfant : le profil déplié, le reste replié avec son état en une ligne. `from` : l'onglet
 * de l'espace parents où revenir (suivi, enfants, reglages) ; `section: 'a11y'` ouvre l'accessibilité.
 */
export function childEditScreen(id, message = '', { section, from = 'enfants' } = {}) {
  const kid = store.profiles[id];
  if (!kid) return parentsScreen({ tab: 'enfants' });
  const again = (text) => childEditScreen(id, text, { from });
  show(h('main', { class: 'screen parents child-edit', 'data-title': `Espace parents : ${kid.name}` },
    topBar({ onBack: () => parentsScreen({ tab: from, childId: id }), title: kid.name }),
    message ? h('p', { class: 'toast', role: 'status' }, message) : null,
    fold({ id: 'profil', title: 'Profil', open: section !== 'a11y', state: () => `${GRADES[kid.grade]}${kid.photo ? ' · avec sa photo' : ''}` },
      photoRow(id, again),
      h('p', { class: 'muted small photo-help' }, 'Photothèque ou appareil photo : enregistrée tout de suite, elle reste sur l’appareil.'),
      childForm({
        initial: kid,
        submitLabel: 'Enregistrer',
        onSubmit: ({ name, look, grade }) => {
          if (name !== kid.name) delete kid.spoken; // la prononciation suit le nouveau prénom
          Object.assign(kid, { name, look, grade });
          save();
          applySettings();
          again('Enregistré ✓');
        },
      })),
    fold({ id: 'temps', title: 'Temps de jeu', state: () => playTimeState(kid) },
      choiceSetting('Objectif du jour', 'goal', [[0, 'Aucun'], [2, '2 parties'], [3, '3'], [5, '5']], kid.goals?.parts || 0,
        (v) => { kid.goals = { ...(kid.goals || {}), parts: v }; save(); }),
      choiceSetting('Temps maximum par jour', 'limit', [[0, 'Sans'], [10, '10 min'], [15, '15'], [20, '20'], [30, '30']], kid.goals?.limit || 0,
        (v) => { kid.goals = { ...(kid.goals || {}), limit: v }; save(); }),
      h('p', { class: 'muted small' }, 'Quand le temps est écoulé, la partie en cours se termine, puis une pause est proposée. Vous pouvez accorder 10 minutes de plus.')),
    fold({ id: 'a11y', title: 'Accessibilité', open: section === 'a11y', state: () => a11yState(kid) }, a11yCard(id)),
    fold({ id: 'sons', title: 'Sons vus en classe', state: () => etatSons(kid) }, sonsCard(kid, save)),
    fold({ id: 'jeux', title: 'Ses jeux', state: () => kidGamesState(kid) }, kidGamesCard(id)),
    fold({ id: 'donnees', title: 'Effacer ou supprimer', state: () => 'Sa progression, ou tout son profil' },
      h('div', { class: 'danger-zone' },
        h('button', {
          class: 'big-btn danger reset-child',
          onclick: () => {
            if (confirm(`Effacer toute la progression de ${kid.name} ? Le prénom et la photo sont conservés.`)) {
              resetChild(store, id);
              save();
              again('Progression effacée.');
            }
          },
        }, 'Effacer la progression'),
        h('button', {
          class: 'big-btn danger delete-child',
          onclick: () => {
            if (confirm(`Supprimer le profil de ${kid.name} et toute sa progression ?`)) {
              removeChild(store, id);
              save();
              applySettings();
              if (store.order.length) parentsScreen({ tab: 'enfants', message: 'Profil supprimé.' });
              else welcomeScreen();
            }
          },
        }, 'Supprimer ce profil')))));
}

// ---- Accessibilité : les réglages de chaque enfant (profil kid.a11y, voir a11y.js)

/** Les réglages, rangés par besoin : [titre, [clé, libellé, explication]…]. */
const A11Y_GROUPS = [
  ['Lire', [
    ['spacing', 'Texte espacé', 'Plus d’espace entre les lettres, les mots et les lignes.'],
    ['syllables', 'Syllabes colorées', 'Dans les mots à lire, une syllabe sur deux change de couleur.'],
  ]],
  ['Voir', [
    ['contrast', 'Fort contraste', 'Texte noir sur fond blanc, bordures épaisses, sans dégradés.'],
    ['namedColors', 'Couleurs nommées (daltonisme)', 'Chaque couleur est aussi écrite ou marquée d’un motif.'],
  ]],
  ['Toucher', [
    ['bigTargets', 'Grands boutons', 'Boutons et cases plus grands et plus espacés, plus faciles à toucher.'],
    ['tapOnly', 'Toucher plutôt que glisser', 'Ce qui se fait en glissant le doigt ou en traçant se fait aussi en touchant.'],
  ]],
  ['Entendre', [
    ['captions', 'Sous-titres', 'Tout ce que dit la voix est aussi écrit à l’écran.'],
    ['skipListening', 'Écoute facultative (surdité)', 'Les questions qui se jouent seulement à l’oreille sont mises de côté.'],
  ]],
  ['Rester concentré', [
    ['calm', 'Mode calme', 'Sans décor de saison, sans musique ni animations ; sons plus doux.'],
    ['noTimer', 'Sans chrono', 'Les défis chronométrés se jouent sans le temps qui court, et sans record.'],
  ]],
];
const TEXT_SIZE_CHOICES = [[1, 'Normale'], [1.15, 'Grande'], [1.3, 'Très grande']];
/** Le nom court de chaque réglage (« Couleurs nommées », sans la parenthèse). */
const A11Y_LABELS = Object.fromEntries(A11Y_GROUPS.flatMap(([, rows]) => rows.map(([key, label]) => [key, label.replace(/ \(.*\)$/, '')])));
/** Réglages tout prêts : [nom, libellé, réglages qu'il allume]. */
const A11Y_PRESETS = [
  ['dyslexie', 'Dyslexie', { spacing: true, syllables: true }],
  ['vue', 'Vue basse', { textSize: 1.3, contrast: true, bigTargets: true }],
  ['daltonisme', 'Daltonisme', { namedColors: true }],
  ['motricite', 'Motricité', { bigTargets: true, tapOnly: true, noTimer: true }],
  ['surdite', 'Surdité', { captions: true, skipListening: true }],
  ['attention', 'Attention', { calm: true, noTimer: true }],
];
const presetOn = (settings, values) => Object.entries(values).every(([key, v]) => (key === 'textSize' ? settings.textSize >= v : settings[key]));
const textSizeLabel = (size) => ({ 1.15: 'Texte grand', 1.3: 'Texte très grand' })[size];

/** « Texte espacé, syllabes colorées » : ce qu'allume un réglage tout prêt. */
function presetText(values) {
  const list = Object.keys(values).map((key) => (key === 'textSize' ? textSizeLabel(values.textSize) : A11Y_LABELS[key]));
  return [list[0], ...list.slice(1).map((text) => text[0].toLowerCase() + text.slice(1))].join(', ');
}

/** L'état en une ligne : « Texte très grand · Fort contraste · Grands boutons », ou « Aucun réglage ». */
export function a11yState(kid) {
  const settings = a11y(kid);
  const list = [textSizeLabel(settings.textSize), kid.easyRead && 'Lecture facilitée',
    ...Object.keys(A11Y_LABELS).filter((key) => settings[key]).map((key) => A11Y_LABELS[key])].filter(Boolean);
  if (!list.length) return 'Aucun réglage';
  return list.length > 3 ? `${list.slice(0, 2).join(' · ')} et ${list.length - 2} autres` : list.join(' · ');
}

/**
 * Accessibilité : la taille du texte, des réglages tout prêts (un toucher allume ceux d'un besoin, un
 * second les éteint), puis, dans un volet, un interrupteur expliqué par réglage. Enregistré tout de suite.
 */
function a11yCard(id) {
  const kid = store.profiles[id];
  const card = h('div', { class: 'a11y-card', 'data-a11y-card': id, id: `accessibilite-${id}` });
  const set = (patch) => {
    kid.a11y = cleanA11y({ ...a11y(kid), ...patch });
    save();
    // l'enfant actif voit tout de suite le changement (taille du texte, contraste…)
    if (id === store.active) applyA11y(kid);
  };
  // éteint, il allume ses réglages ; allumé, il les éteint, sauf ceux qu'un autre réglage tout prêt allumé demande aussi
  const usePreset = (name, values) => {
    const settings = a11y(kid);
    if (!presetOn(settings, values)) return set(values);
    const kept = new Set(A11Y_PRESETS.filter(([other, , v]) => other !== name && presetOn(settings, v)).flatMap(([, , v]) => Object.keys(v)));
    return set(Object.fromEntries(Object.keys(values).filter((key) => !kept.has(key)).map((key) => [key, key === 'textSize' ? 1 : false])));
  };
  const presets = h('div', { class: 'a11y-presets' });
  const drawPresets = () => presets.replaceChildren(...A11Y_PRESETS.map(([name, label, values]) => {
    const on = presetOn(a11y(kid), values);
    return h('button', {
      type: 'button', class: on ? 'a11y-preset on' : 'a11y-preset', 'data-a11y-preset': name, 'aria-pressed': String(on),
      onclick: () => {
        usePreset(name, values);
        draw();
        card.querySelector(`[data-a11y-preset="${name}"]`)?.focus(); // le bouton touché a été redessiné
      },
    },
    h('span', { class: 'a11y-preset-check', 'aria-hidden': 'true' }, on ? '✓' : ''),
    h('span', { class: 'a11y-preset-text' }, h('b', {}, label), h('span', {}, presetText(values))));
  }));
  const switchRow = ([key, label, help], checked = a11y(kid)[key], onChange = (v) => set({ [key]: v })) => {
    const helpId = `a11y-help-${key}`;
    // nom court (le libellé) et description (l'explication), lus séparément par VoiceOver
    const box = h('input', {
      type: 'checkbox', role: 'switch', checked, 'data-a11y': key, 'aria-labelledby': `a11y-label-${key}`, 'aria-describedby': helpId,
    });
    box.addEventListener('change', () => {
      onChange(box.checked);
      drawPresets();
    });
    return h('label', { class: 'setting a11y-setting' },
      h('span', { class: 'a11y-setting-text' }, h('b', { id: `a11y-label-${key}` }, label), h('span', { class: 'muted small', id: helpId }, help)),
      box);
  };
  // la lecture facilitée est gardée à part sur le profil (kid.easyRead), appliquée quand l'enfant joue
  const easyReadRow = () => switchRow(['easyRead', 'Lecture facilitée', 'Consignes et histoires espacées, un mot sur deux en couleur.'],
    Boolean(kid.easyRead), (v) => { kid.easyRead = v; save(); });
  let detailsOpen = false; // « Réglage par réglage » déplié (gardé quand la section se redessine)
  const draw = () => {
    drawPresets();
    const details = h('details', { class: 'a11y-details', open: detailsOpen },
      h('summary', {}, 'Réglage par réglage'),
      A11Y_GROUPS.map(([title, rows]) => h('div', { class: 'a11y-group' }, h('h3', {}, title), rows.map((row) => switchRow(row)),
        title === 'Lire' ? easyReadRow() : null)));
    details.addEventListener('toggle', () => { detailsOpen = details.open; });
    card.replaceChildren(
      h('p', { class: 'muted small' }, `Pour adapter l’app aux besoins de ${kid.name} : chaque réglage ne concerne que son profil.`),
      choiceSetting('Taille du texte', 'text-size', TEXT_SIZE_CHOICES, a11y(kid).textSize, (v) => {
        set({ textSize: v });
        drawPresets();
      }),
      h('h2', {}, 'Réglages tout prêts'),
      presets,
      details);
  };
  draw();
  return card;
}

/**
 * « Ses jeux » : les parents masquent une rubrique entière ou un jeu, et conseillent jusqu'à
 * MAX_FEATURED jeux (bloc « ⭐ Conseillé pour toi » en haut de l'accueil, badge dans la rubrique).
 * Enregistré sur le profil : child.hiddenDomains, child.hiddenGames, child.featured.
 */
function kidGamesCard(id) {
  const kid = store.profiles[id];
  const open = new Set(); // rubriques dépliées (gardées ouvertes quand la carte se redessine)
  const card = h('div', { class: 'kid-games', 'data-kid-games': id });
  const setIn = (key, value, on) => {
    const list = new Set(kid[key] || []);
    if (on) list.add(value);
    else list.delete(value);
    kid[key] = [...list];
  };
  const change = (fn) => () => {
    // le bouton touché est redessiné : on lui rend le focus (clavier, VoiceOver)
    const focused = ['data-domain-switch', 'data-show-game', 'data-feature-game']
      .map((attr) => document.activeElement?.hasAttribute?.(attr) && `[${attr}="${document.activeElement.getAttribute(attr)}"]`).find(Boolean);
    fn();
    save();
    draw();
    if (focused) card.querySelector(focused)?.focus();
  };
  const draw = () => {
    const hiddenDomains = new Set(kid.hiddenDomains || []);
    const hiddenGames = new Set(kid.hiddenGames || []);
    const featured = new Set(featuredGames(kid).map(({ game }) => game.id));
    const full = featured.size >= MAX_FEATURED;
    // replaceChildren(null) afficherait « null » : on ne passe que de vrais éléments
    card.replaceChildren(...[
      h('p', { class: 'muted small' }, `Masquez une rubrique ou un jeu. Conseillez jusqu’à ${MAX_FEATURED} jeux ⭐ : ils apparaissent en haut de son accueil.`),
      ...programFor(kid.grade).map((domain) => {
        const domainHidden = hiddenDomains.has(domain.id);
        const nHidden = domain.games.filter(({ game }) => hiddenGames.has(game.id)).length;
        const nFeatured = domain.games.filter(({ game }) => featured.has(game.id)).length;
        const allHidden = nHidden === domain.games.length;
        const toggleBox = h('input', {
          type: 'checkbox', role: 'switch', checked: !domainHidden, 'data-domain-switch': domain.id, 'aria-label': `Afficher la rubrique ${domain.title}`,
        });
        toggleBox.addEventListener('change', change(() => setIn('hiddenDomains', domain.id, !toggleBox.checked)));
        const summary = domainHidden ? 'Rubrique masquée'
          : [`${domain.games.length} jeu${domain.games.length > 1 ? 'x' : ''}`, nHidden ? `${nHidden} masqué${nHidden > 1 ? 's' : ''}` : '',
            nFeatured ? `${nFeatured} ⭐` : ''].filter(Boolean).join(' · ');
        const details = h('details', { class: 'kid-domain-games', 'data-domain-games': domain.id, open: open.has(domain.id) },
          h('summary', {}, summary),
          domain.games.map(({ game }) => {
            const hidden = hiddenGames.has(game.id);
            const star = featured.has(game.id);
            return h('div', { class: hidden ? 'kid-game off' : 'kid-game', 'data-kid-game': game.id },
              h('span', { class: 'kid-game-title' }, h('span', { 'aria-hidden': 'true' }, game.icon), ' ', game.title),
              h('span', { class: 'kid-game-ctrls' },
                h('button', {
                  class: hidden ? 'kid-toggle' : 'kid-toggle on', 'data-show-game': game.id, 'aria-pressed': String(!hidden),
                  'aria-label': `${hidden ? 'Masqué' : 'Affiché'} : ${game.title}`, disabled: domainHidden,
                  // un jeu masqué n'est plus conseillé
                  onclick: change(() => { setIn('hiddenGames', game.id, !hidden); if (!hidden) setIn('featured', game.id, false); }),
                }, hidden ? '🚫 Masqué' : '👁 Affiché'),
                h('button', {
                  class: star ? 'kid-toggle star on' : 'kid-toggle star', 'data-feature-game': game.id, 'aria-pressed': String(star),
                  'aria-label': `${star ? 'Conseillé' : 'Conseiller'} : ${game.title}`, disabled: domainHidden || hidden || (!star && full),
                  onclick: change(() => setIn('featured', game.id, !star)),
                }, star ? '⭐ Conseillé' : '☆ Conseiller')));
          }));
        details.addEventListener('toggle', () => (details.open ? open.add(domain.id) : open.delete(domain.id)));
        return h('div', { class: domainHidden || allHidden ? 'kid-domain off' : 'kid-domain', 'data-kid-domain': domain.id },
          h('label', { class: 'setting kid-domain-head' },
            h('span', { class: 'kid-domain-title' }, h('span', { 'aria-hidden': 'true' }, domain.icon), ' ', domain.title),
            h('span', { class: 'kid-domain-state', 'aria-hidden': 'true' }, domainHidden ? 'Masquée' : allHidden ? 'Aucun jeu' : 'Affichée'),
            toggleBox),
          details);
      }),
      outilsSwitch(kid, hiddenDomains, change, setIn),
      full ? h('p', { class: 'muted small kid-games-full' }, `${MAX_FEATURED} jeux conseillés : retirez-en un pour en choisir un autre.`) : null,
    ].filter(Boolean));
  };
  draw();
  return card;
}

/** « Ses jeux » : la rubrique Outils (outils.js) s'affiche ou se masque comme les autres. */
function outilsSwitch(kid, hiddenDomains, change, setIn) {
  const { id, icon, title } = RUBRIQUE_OUTILS;
  if (!outilsDeLEnfant({ ...kid, hiddenDomains: [] }).length) return null;
  const hidden = hiddenDomains.has(id);
  const toggleBox = h('input', { type: 'checkbox', role: 'switch', checked: !hidden, 'data-domain-switch': id, 'aria-label': `Afficher la rubrique ${title}` });
  toggleBox.addEventListener('change', change(() => setIn('hiddenDomains', id, !toggleBox.checked)));
  return h('div', { class: hidden ? 'kid-domain off' : 'kid-domain', 'data-kid-domain': id },
    h('label', { class: 'setting kid-domain-head' },
      h('span', { class: 'kid-domain-title' }, h('span', { 'aria-hidden': 'true' }, icon), ' ', title),
      h('span', { class: 'kid-domain-state', 'aria-hidden': 'true' }, hidden ? 'Masquée' : 'Affichée'),
      toggleBox),
    h('p', { class: 'muted small kid-domain-note' }, `${outilsDeLEnfant({ ...kid, hiddenDomains: [] }).length} outils à manipuler, avec des défis sans note`));
}
