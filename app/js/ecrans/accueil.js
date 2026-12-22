// L'accueil de l'enfant : défi du jour, révisions, rubriques, jeux conseillés, pause.

import { gameListenOnly } from '../a11y-jeux.js';
import { barActions, starCounter, topBar } from '../barre.js';
import { frenchSpacing } from '../commun.js';
import { navigation, quandOnQuitte, seasonDecor, show } from '../ecran.js';
import { access, child, childProgram, me, save, say, store } from '../etat.js';
import { findGame } from '../jeux.js';
import { rubriqueIcon } from '../icones.js';
import { outilsVisibles, RUBRIQUE_OUTILS } from '../outils-rubrique.js';
import { outilsScreen, parentGate, startSession } from '../partie/lancer.js';
import { dailyPicks, drawPool } from '../picks.js';
import { featuredGames, MAX_FEATURED, nearestLevel } from '../programs.js';
import { avatar, h } from '../render-base.js';
import { STICKERS, stickersUnlocked } from '../rewards.js';
import { gameStats } from '../storage.js';
import { dayKey, dueReviews, todayStats } from '../suivi.js';
import { profileScreen } from './profils.js';
import { albumScreen, characterScreen } from './recompenses.js';
import { domainScreen, palierMap } from './rubrique.js';

/** Barre du haut de l'accueil : qui joue, puis le son, la voix et les étoiles. */
function homeBar() {
  return h('header', { class: 'top-bar' }, profileChip(), h('span'), barActions(starCounter()));
}

function profileChip() {
  const c = me();
  const portrait = avatar(c.id, 'avatar-xs');
  portrait.setAttribute('aria-hidden', 'true');
  return h('button', { class: 'profile-chip', onclick: () => navigation.reculer(profileScreen), 'data-retour': '' },
    portrait, h('span', {}, c.name), h('span', { class: 'visually-hidden' }, ' : changer de joueur'));
}

export function homeScreen() {
  const c = me();
  const domains = childProgram();
  const featured = featuredBlock();
  // la boîte à outils (outils.js) : une rubrique de plus, après les autres
  const outils = outilsVisibles(child())
    ? h('button', { class: `domain-tile domain-${RUBRIQUE_OUTILS.id}`, 'data-domain': RUBRIQUE_OUTILS.id, onclick: () => outilsScreen(outilsDeps()) },
      rubriqueIcon(RUBRIQUE_OUTILS.id, RUBRIQUE_OUTILS.icon), h('span', { class: 'domain-name' }, RUBRIQUE_OUTILS.title))
    : null;
  const tiles = domains.length + (outils ? 1 : 0);
  show(h('main', { class: `screen home${featured ? ' has-featured' : ''}` },
    homeBar(),
    h('div', { class: 'home-hero' },
      seasonDecor(),
      h('h1', { class: 'home-title' }, frenchSpacing(`Bonjour ${c.name} !`)),
      goalBar()),
    h('nav', { class: 'home-menu' },
      featured,
      h('div', { class: 'home-top' }, dailyButton(), reviewButton()),
      tiles
        ? h('div', { class: `home-grid n${tiles}` },
          domains.map((d) => h('button', { class: `domain-tile domain-${d.id}`, 'data-domain': d.id, onclick: () => domainScreen(d.id) },
            rubriqueIcon(d.id, d.icon), h('span', { class: 'domain-name' }, d.title))),
          outils)
        : h('p', { class: 'muted home-empty' }, 'Pas de jeux pour le moment : demande à un parent.'),
      h('div', { class: 'home-bottom' },
        h('button', { class: 'domain-btn domain-album', onclick: albumScreen },
          h('span', { class: 'domain-icon', 'aria-hidden': 'true' }, '🏆'),
          h('span', {}, 'Mon album'),
          h('span', { class: 'pill' }, `${stickersUnlocked(child().stars)}/${STICKERS.length}`)),
        h('button', { class: 'domain-btn domain-dress', 'data-dress': '', onclick: () => characterScreen() },
          h('span', { class: 'domain-icon', 'aria-hidden': 'true' }, '🎨'),
          h('span', {}, 'Mon personnage'))))));
}

/** Ce que les écrans de la boîte à outils (outils-ecran.js) empruntent à l'app. */
function outilsDeps() {
  return {
    show, topBar, say, me, child, frenchSpacing, onBack: homeScreen,
    quitter: quandOnQuitte, // un minuteur s'arrête quand on quitte l'outil
  };
}

/** « ⭐ Conseillé pour toi » : les jeux choisis par les parents, en haut de l'accueil. */
function featuredBlock() {
  const list = featuredGames(child())
    .filter(({ game, levels }) => !access().skipListening || !gameListenOnly(game, levels)).slice(0, MAX_FEATURED);
  if (!list.length) return null;
  return h('section', { class: 'home-featured', 'aria-labelledby': 'featured-label' },
    h('h2', { class: 'featured-label', id: 'featured-label' }, '⭐ Conseillé pour toi'),
    h('div', { class: `featured-list n${list.length}` },
      list.map(({ game, min, max }) => h('button', {
        class: `featured-game domain-theme-${game.domain}`,
        'data-featured': game.id,
        onclick: () => (game.paliers ? palierMap(min, max) : startSession(game, { back: homeScreen })),
      },
      h('span', { class: 'featured-icon', 'aria-hidden': 'true' }, game.icon),
      h('span', { class: 'featured-title' }, game.title)))));
}

/**
 * Le défi du jour : 5 questions tirées des jeux de la classe, au niveau de l'enfant (jamais un
 * jeu masqué par les parents, ni un défi chrono, qui a son propre format). Les mêmes jeux toute
 * la journée ; une étoile bonus et un jour de plus dans la série.
 */
function dailyGame() {
  const picks = dailyPicks(child(), `${dayKey()}:${store.active}`);
  return {
    id: 'defi',
    jeux: picks.map(({ game }) => game.id),
    domain: 'defi',
    title: 'Défi du jour',
    icon: '🔥',
    levels: ['Défi du jour'],
    range: { min: 1, max: 1 },
    fixedLevel: true,
    badge: () => 'Défi 🔥',
    generate(_level, rng, index, context) {
      const { game, min, levels } = picks[index % picks.length];
      const level = nearestLevel(levels, gameStats(child(), game.id, min).level);
      const q = game.generate(level, rng, index, context);
      return { ...q, key: `defi:${q.key}`, from: game.id, fromLevel: level };
    },
  };
}

function reviewGame() {
  const due = dueReviews();
  return {
    id: 'revision',
    jeux: due.map(([gameId]) => gameId),
    domain: 'revision',
    title: 'Je révise',
    icon: '🔁',
    levels: ['Révisions'],
    range: { min: 1, max: 1 },
    fixedLevel: true,
    badge: () => 'Révision',
    generate(_level, rng, index, context) {
      const [gameId, item] = due[index % due.length];
      const q = findGame(gameId).generate(item.level, rng, index, context);
      return { ...q, key: `revision:${q.key}`, from: gameId, fromLevel: item.level };
    },
  };
}

function reviewButton() {
  const due = dueReviews();
  if (!due.length) return null;
  return h('button', { class: 'domain-btn domain-revision', 'data-revision': '', onclick: () => startSession(reviewGame(), { back: homeScreen, total: 5 }) },
    h('span', { class: 'domain-icon', 'aria-hidden': 'true' }, '🔁'),
    h('span', {}, 'Je révise'),
    h('span', { class: 'pill' }, `${due.length} jeu${due.length > 1 ? 'x' : ''}`));
}

function goalBar() {
  const goal = child().goals?.parts || 0;
  if (!goal) return null;
  const { parts } = todayStats();
  const done = Math.min(parts, goal);
  return h('div', { class: `goal-bar${done >= goal ? ' reached' : ''}`, 'aria-label': `Objectif du jour : ${done} partie${done > 1 ? 's' : ''} sur ${goal}` },
    h('span', { class: 'goal-label' }, done >= goal ? '🎯 Objectif du jour atteint !' : `🎯 Objectif : ${done} / ${goal} parties`),
    h('span', { class: 'goal-track' }, Array.from({ length: goal }, (_, i) => h('span', { class: i < done ? 'goal-step on' : 'goal-step' }))));
}

export function pauseScreen() {
  const c = me();
  show(h('main', { class: 'screen pause' },
    homeBar(),
    h('div', { class: 'pause-card' },
      avatar(c.id, 'avatar-md'),
      h('h1', {}, 'C’est l’heure de la pause !'),
      h('p', {}, `Bravo ${c.name}, tu as bien travaillé aujourd’hui. Tu pourras rejouer demain.`),
      h('div', { class: 'pause-ideas', 'aria-hidden': 'true' }, '🌳 🎨 📚 ⚽'),
      h('button', { class: 'big-btn', onclick: albumScreen }, '🏆 Voir mon album'),
      h('button', {
        class: 'link-action pause-more',
        onclick: () => parentGate(() => {
          const kid = child();
          const today = dayKey();
          kid.extraTime = { day: today, minutes: (kid.extraTime?.day === today ? kid.extraTime.minutes : 0) + 10 };
          save();
          homeScreen();
        }),
      }, 'Parents : 10 minutes de plus'))));
  say(c, `C’est l’heure de la pause, ${c.spoken} ! Tu as bien travaillé.`);
}

function dailyButton() {
  if (!drawPool(child()).length) return null; // tous les jeux sont masqués
  const daily = child().daily;
  const done = daily?.last === dayKey();
  const streak = daily && (done || daily.last === dayKey(-1)) ? daily.streak : 0;
  return h('button', {
    class: `domain-btn domain-defi${done ? ' done' : ''}`,
    'data-defi': '',
    onclick: () => startSession(dailyGame(), { back: homeScreen, total: 5 }),
  },
  h('span', { class: 'domain-icon', 'aria-hidden': 'true' }, '🔥'),
  h('span', {}, 'Défi du jour'),
  done || streak ? h('span', { class: 'pill' }, done ? '✓ fait' : `${streak} j.`) : null);
}
