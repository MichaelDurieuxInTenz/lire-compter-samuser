// L'espace parents : ses trois onglets (suivi, enfants, réglages).

import { topBar } from '../barre.js';
import { APP } from '../config.js';
import { dashboard } from '../dashboard.js';
import { show } from '../ecran.js';
import { homeScreen } from '../ecrans/accueil.js';
import { childForm, welcomeScreen } from '../ecrans/bienvenue.js';
import { profileScreen } from '../ecrans/profils.js';
import { applySettings, save, store } from '../etat.js';
import { fichesScreen } from '../fiches-ecran.js';
import { icon } from '../icones.js';
import { avecTousLesJeux } from '../partie/lancer.js';
import { avatar, h } from '../render-base.js';
import { addChild, GRADES, MAX_CHILDREN } from '../storage.js';
import { childEditScreen } from './enfant.js';
import { settingsTab } from './reglages.js';

const PARENT_TABS = [['suivi', 'Suivi'], ['enfants', 'Enfants'], ['reglages', 'Réglages']];
const leaveParents = () => (store.active && store.profiles[store.active] ? homeScreen() : profileScreen());

/** Espace parents : un seul écran, trois onglets (suivi, enfants, réglages). */
export function parentsScreen({ tab = 'suivi', childId, message = '' } = {}) {
  if (!store.order.length) return welcomeScreen();
  const tabs = h('nav', { class: 'parent-tabs', role: 'tablist' }, PARENT_TABS.map(([id, label]) => h('button', {
    class: id === tab ? 'parent-tab on' : 'parent-tab', role: 'tab', 'aria-selected': String(id === tab), 'data-tab': id,
    onclick: () => parentsScreen({ tab: id, childId }),
  }, icon(id), h('span', {}, label))));
  const content = tab === 'enfants' ? childrenTab() : tab === 'reglages' ? settingsTab() : followTab(childId);
  show(h('main', { class: 'screen parents', 'data-title': `Espace parents : ${PARENT_TABS.find(([id]) => id === tab)[1]}` },
    topBar({ onBack: leaveParents, title: 'Espace parents' }),
    tabs,
    message ? h('p', { class: 'toast', role: 'status' }, message) : null,
    content));
}

/** Fiches à imprimer (fiches-ecran.js) : ouvertes depuis le Suivi d'un enfant ou les Réglages. */
export function openFiches(childId, tab = 'suivi') {
  avecTousLesJeux(() => fichesScreen({ store, show, topBar, childId, onBack: () => parentsScreen({ tab, childId }) }));
}

/** Le Suivi d'un enfant : les fiches à imprimer, sur une ligne. */
function fichesCard(childId, tab) {
  const kid = store.profiles[childId];
  return h('section', { class: 'card fiche-card' },
    h('div', { class: 'fiche-row' },
      h('div', {},
        h('h2', {}, '🖨️ Fiches à imprimer'),
        h('p', { class: 'muted small' }, `Des exercices sur papier pour ${kid?.name || 'l’enfant'}, à son niveau, avec le corrigé.`)),
      h('button', { class: 'pill-btn fiche-open', 'data-fiches': tab, onclick: () => openFiches(childId, tab) }, 'Préparer')));
}

function followTab(childId) {
  const selected = store.profiles[childId] ? childId : store.profiles[store.active] ? store.active : store.order[0];
  const kid = store.profiles[selected];
  return h('div', { class: 'tab-panel' },
    store.order.length > 1
      ? h('div', { class: 'segmented tabs child-tabs' }, store.order.map((id) => h('button', {
        class: id === selected ? 'seg on' : 'seg', 'data-child': id, onclick: () => parentsScreen({ tab: 'suivi', childId: id }),
      }, avatar(id, 'avatar-xs'), store.profiles[id].name)))
      : null,
    h('p', { class: 'muted follow-grade' }, `${kid.name} · ${GRADES[kid.grade]} · `,
      h('button', { class: 'link-action', onclick: () => childEditScreen(selected, '', { from: 'suivi' }) }, 'Modifier')),
    dashboard({ kid, grade: kid.grade, onChange: save }),
    fichesCard(selected, 'suivi'),
    h('details', { class: 'card tips fold' },
      h('summary', {}, h('span', { class: 'fold-title' }, '💡 Conseils')),
      h('ul', {},
        h('li', {}, '10 à 15 minutes par jour valent mieux qu’une longue séance.'),
        h('li', {}, 'Le niveau s’adapte seul pour viser 80 % de réussite ; l’enfant peut aussi choisir son niveau.'),
        h('li', {}, 'Dans « Combien ? », faites toucher chaque objet en comptant.'))));
}

function childrenTab() {
  return h('div', { class: 'tab-panel' },
    h('section', { class: 'card child-list' },
      store.order.map((id) => {
        const kid = store.profiles[id];
        return h('div', { class: 'child-row', 'data-child-card': id },
          avatar(id, 'avatar-sm'),
          h('div', { class: 'child-row-text' }, h('b', {}, kid.name), h('span', { class: 'muted small' }, `${GRADES[kid.grade]} · ⭐ ${kid.stars}`)),
          h('button', { class: 'pill-btn', 'data-edit': id, onclick: () => childEditScreen(id) }, 'Modifier'));
      }),
      store.order.length < MAX_CHILDREN
        ? h('button', { class: 'big-btn add-child', onclick: () => childAddScreen() }, icon('plus'), 'Ajouter un enfant')
        : null),
    shareCard());
}

function shareCard() {
  const url = location.href.split(/[?#]/)[0];
  const status = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: APP.name, text: `${APP.name} Des jeux pour apprendre à lire, à compter et l’anglais.`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      status.textContent = 'Lien copié ✓';
    } catch {
      status.textContent = url;
    }
  };
  return h('section', { class: 'card share-card' },
    h('h2', {}, 'Partager l’app'),
    h('p', { class: 'muted small' }, 'Envoyez le lien à une autre famille : chacun crée ses propres profils (prénom, photo) sur son appareil. Rien n’est partagé entre les familles.'),
    h('button', { class: 'big-btn primary share-btn', onclick: share }, icon('partager'), 'Partager le lien'),
    status);
}

function childAddScreen() {
  show(h('main', { class: 'screen parents' },
    topBar({ onBack: () => parentsScreen({ tab: 'enfants' }), title: 'Nouvel enfant' }),
    h('section', { class: 'card' },
      childForm({
        submitLabel: 'Ajouter',
        onSubmit: (data) => {
          const id = addChild(store, data);
          save();
          applySettings();
          parentsScreen({ tab: 'enfants', message: id ? `${data.name} est ajouté·e ✓` : '' });
        },
      }))));
}
