// Le déroulement d'une partie : une question après l'autre, et le niveau à changer en cours de jeu.

import { playableQuestion, tapQuestion } from '../a11y-jeux.js';
import { a11y } from '../a11y.js';
import { barIcon, topBar } from '../barre.js';
import { app, frenchSpacing } from '../commun.js';
import { hasDemo, playDemo, stillDemo, stopDemo } from '../demo.js';
import { auChangement, currentSeason, show } from '../ecran.js';
import { pauseScreen } from '../ecrans/accueil.js';
import { duoScoreboard } from '../ecrans/duo.js';
import { domainScreen, palierMap } from '../ecrans/rubrique.js';
import { access, child, me, rng, save, say, store } from '../etat.js';
import { chronoOn, questionsPerSession, untimedQuestion } from '../games/chrono.js';
import { findGame } from '../jeux.js';
import { contexteSons } from '../graphemes.js';
import { levelRange, nearestLevel } from '../programs.js';
import { readable, renderStage, setAides } from '../render.js';
import { avatar, h } from '../render-base.js';
import { historique, noter, questionSuivante } from '../repetition.js';
import { suivreQuestion } from '../sous-titres.js';
import { demoSeen, gameStats, markDemoSeen } from '../storage.js';
import { timeIsUp } from '../suivi.js';
import { syllabesPermises } from '../syllabes.js';
import { bodyZone, mapZone } from '../zones/cartes.js';
import { choiceZone, fillZone, keypadZone, matchZone } from '../zones/choix.js';
import { fluenceZone } from '../zones/fluence.js';
import { picrossZone, sudokuZone, symmetryZone } from '../zones/grilles.js';
import { colorbyZone, memoryZone, swapZone } from '../zones/images.js';
import { mazeZone, pathZone, roundMazeZone } from '../zones/labyrinthes.js';
import { numberLineZone, orderZone, payZone, setClockZone, shadeZone } from '../zones/mesures.js';
import { buildZone, columnZone, lassoZone, shareZone } from '../zones/quantites.js';
import { dotsZone, traceZone } from '../zones/trace.js';
import { runChrono } from './chrono.js';
import { finishSession } from './fin.js';
import { readStory } from './histoire.js';
import { enableCounting } from './reponses.js';

auChangement.add(stopDemo); // la main qui montre le geste ne reste pas sur l'écran suivant

export function startSession(game, { level, back, total, duo } = {}) {
  if (!duo && timeIsUp()) return pauseScreen(); // à deux, le temps de chacun est vérifié avant (tryDuo)
  const { min, max } = game.range || levelRange(child().grade, game.id);
  const levels = game.range ? [min] : levelRange(child().grade, game.id).levels;
  const stats = gameStats(child(), game.id, min);
  const startLevel = level || nearestLevel(levels, stats.level);
  const session = {
    game,
    min,
    max,
    levels, // les niveaux de la classe (un niveau d'une autre classe peut manquer entre min et max)
    back: back || (() => domainScreen(game.domain)),
    index: 0,
    total: questionsPerSession(game, total, store.settings.sessionLength), // défi chrono : toujours 10
    correct: 0,
    asked: historique(), // les questions déjà posées dans la partie (repetition.js)
    briefed: new Set(), // consignes déjà dites en entier pendant cette partie
    startedAt: Date.now(),
    // un niveau choisi à la main repart d'une série vierge
    levelState: { level: startLevel, streak: game.paliers || level ? 0 : stats.streak, recent: game.paliers || level ? [] : stats.recent },
    formatOffset: Number(new URLSearchParams(location.search).get('format') || 0),
    duo, // partie à deux : { players, plan, scores }
    // défi chrono : le temps compte, sauf pour un enfant qui joue « sans chrono » (accessibilité)
    chrono: chronoOn(game, a11y(child())),
  };
  nextQuestion(session);
}

function newQuestion(session) {
  const { skipListening, tapOnly } = access();
  // contexte : le prénom de l'enfant, la saison (histoires et textes de saison) et les sons vus en classe (textes déchiffrables)
  const generate = (level, index) => session.game.generate(level, rng, index, { name: me().name, season: currentSeason().id, sons: contexteSons(child()) });
  const index = session.index + session.formatOffset;
  // pas deux fois la même question dans la partie (ni la même avec les choix dans un autre ordre),
  // tant que le niveau en propose d'autres (repetition.js)
  let level = session.levelState.level;
  const levelOf = new Map(); // le niveau de chaque question tirée
  const q = questionSuivante((i) => {
    if (!skipListening) return generate(level, index);
    // niveaux d'écoute facultatifs : une autre question du même niveau, ou le niveau jouable le plus proche
    const found = playableQuestion(generate, { level, levels: session.levels, index: index + i * PLAYABLE_STEP });
    level = found.level;
    levelOf.set(found.q, found.level);
    return found.q;
  }, session.asked);
  if (levelOf.has(q) && levelOf.get(q) !== session.levelState.level) session.levelState = { ...session.levelState, level: levelOf.get(q) };
  noter(session.asked, q);
  return tapOnly ? tapQuestion(q) : q;
}

const PLAYABLE_STEP = 13; // essais suivants : d'autres index (les jeux qui alternent leurs formes de questions)

export function nextQuestion(session) {
  if (session.index >= session.total) return finishSession(session);
  // à deux : la question est celle de l'enfant dont c'est le tour (son prénom, son personnage, sa voix)
  if (session.duo) store.active = session.duo.plan[session.index].player;
  // sans chrono : la consigne d'un défi chrono ne parle plus de vitesse
  const q = session.game.timed && !session.chrono ? untimedQuestion(newQuestion(session)) : newQuestion(session);
  session.question = q;
  session.attempts = 0;
  session.locked = false;
  suivreQuestion(session);
  globalThis.__lc = { question: q }; // utilisé par les tests de bout en bout

  const { game } = session;
  // aides de lecture de l'enfant qui joue : syllabes colorées (sauf dans les jeux de sons et de
  // syllabes, où elles donneraient la réponse) et couleurs nommées ; la question d'une révision
  // suit les règles de son jeu d'origine
  const aids = a11y(child());
  const origin = (q.from && findGame(q.from)) || game;
  setAides({ syllables: aids.syllables && syllabesPermises(origin.id, origin.domain), namedColors: aids.namedColors, domain: origin.domain });
  const guide = me(); // seul l'enfant qui joue apparaît, avec sa photo ou son dessin et sa voix
  session.guide = guide;
  // La consigne complète est dite la première fois ; ensuite, une version courte
  // (q.short) évite de répéter la même phrase à chaque question (à deux : pour chaque enfant).
  const shortKey = q.short && (q.short.key ?? q.short.text);
  const briefKey = session.duo && q.short ? `${store.active}:${shortKey}` : shortKey;
  const brief = Boolean(q.short) && session.briefed.has(briefKey);
  if (q.short) session.briefed.add(briefKey);
  const replay = () => say(guide, q.replay || q.instruction);
  const progress = h('div', { class: 'progress', role: 'img', 'aria-label': `Question ${session.index + 1} sur ${session.total}` },
    Array.from({ length: session.total }, (_, i) =>
      h('span', { class: i < session.index ? 'step done' : i === session.index ? 'step current' : 'step' })));
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const ctx = { session, q, feedback };

  let stage = null;
  let zone;
  const custom = {
    build: buildZone, maze: mazeZone, roundmaze: roundMazeZone, path: pathZone, lasso: lassoZone, sudoku: sudokuZone, symmetry: symmetryZone,
    swap: swapZone, memory: memoryZone, colorby: colorbyZone, dots: dotsZone, trace: traceZone, setclock: setClockZone,
    picross: picrossZone,
    map: mapZone, numberline: numberLineZone, shade: shadeZone,
    share: shareZone,
    column: columnZone,
    body: bodyZone,
    fluence: fluenceZone,
  }[q.interaction];
  if (custom) {
    ({ stage, zone } = custom(ctx));
  } else {
    if (q.stage.type !== 'none') stage = h('div', { class: 'stage' }, renderStage(q.stage, { replay, speak: (parts) => say(guide, parts), readAlong: () => readAlong() }));
    if (q.interaction === 'keypad') zone = keypadZone(ctx);
    else if (q.interaction === 'match') zone = matchZone(ctx);
    else if (q.interaction === 'fill') zone = fillZone(ctx);
    else if (q.interaction === 'order') zone = orderZone(ctx);
    else if (q.interaction === 'pay') zone = payZone(ctx);
    else zone = choiceZone(ctx);
  }
  if (stage) enableCounting(stage, guide);

  // démonstration du geste (demo.js) : d'elle-même la première fois que l'enfant ouvre le jeu, puis
  // avec le bouton « ? » (pas pour les choix multiples simples ni pendant un défi chrono)
  const runDemo = () => playDemo(app.querySelector('.screen.play'), q, { tapOnly: access().tapOnly, still: stillDemo(access().calm) });
  const demoBtn = hasDemo(q) && !session.chrono
    ? h('button', { class: 'demo-btn', type: 'button', onclick: runDemo, 'aria-label': 'Montre-moi comment jouer', title: 'Montre-moi' }, '?')
    : null;
  // le bouton « ? » est posé dans le coin du personnage, sans rien déplacer
  const withDemoButton = (guideBtn, btn) => (btn ? h('span', { class: 'guide-wrap' }, guideBtn, btn) : guideBtn);

  const levelText = game.badge ? game.badge(session.levelState.level) : `Niv. ${session.levels.indexOf(session.levelState.level) + 1}`;
  // défi chrono : le chronomètre (mm:ss) s'affiche sous le niveau, en haut à droite
  const clock = session.chrono ? h('span', { class: 'chrono-clock', role: 'timer' }) : null;
  const badge = clock
    ? h('span', { class: 'level-badge chrono-badge' }, h('span', { class: 'chrono-level' }, levelText), clock)
    : h('span', { class: 'level-badge' }, levelText);
  // le niveau se touche pour en changer (pas pendant une partie à deux, un défi du jour ni une révision)
  const levelBadge = levelChangeable(session) ? levelButton(session, badge) : badge;
  show(h('main', {
    class: `screen play domain-theme-${game.domain} play-${q.interaction || 'choice'}${session.duo ? ' duo-play' : ''}`, 'data-game': game.id, 'data-title': game.title,
  },
    h('h1', { class: 'visually-hidden' }, game.title),
    session.duo
      ? topBar({ onBack: session.back, backLabel: 'Quitter', title: duoScoreboard(session, progress) })
      : topBar({ onBack: session.back, backLabel: 'Quitter', title: progress, right: levelBadge }),
    h('div', { class: 'instruction' },
      withDemoButton(h('button', { class: 'guide-btn', onclick: replay, 'aria-label': `Réécouter ${guide.name}` },
        avatar(guide.id, 'avatar-sm'), h('span', { class: 'speak-badge', 'aria-hidden': 'true' }, '🔊')), demoBtn),
      // une longue question (histoire, sciences du CM) : plus petite en paysage (css/paysage.css), pour laisser la place aux réponses
      h('button', { class: `bubble bubble-left${(brief ? q.short.text : q.text).length > 70 ? ' long' : ''}`, onclick: replay },
        readable(frenchSpacing(brief ? q.short.text : q.text)))),
    stage,
    zone,
    feedback));
  // vérification de l'affichage (espace parents) : l'écran seulement, sans voix, chrono ni démonstration
  if (session.verif) return;
  if (clock) runChrono(session, clock);
  const demoKey = q.from || game.id; // une révision : la démonstration de son jeu d'origine
  if (demoBtn && !demoSeen(child(), demoKey)) {
    markDemoSeen(child(), demoKey);
    save();
    setTimeout(() => { if (demoBtn.isConnected) runDemo(); }, 700);
  }
  // histoire en karaoké : la voix d'un parent (si l'histoire est enregistrée) ou la voix de
  // synthèse lit l'histoire pendant que le texte s'allume, puis la question est posée
  const readAlong = (before = []) => (q.karaoke ? readStory(stage, guide, q, before) : null);
  const turn = session.duo ? [`À toi, ${guide.spoken} !`] : []; // à deux : « À toi, Lucas ! »
  if (q.karaoke) readAlong(turn);
  else say(guide, [...turn, ...[brief ? (q.short.speak ?? q.short.text) : q.instruction].flat()]);
}

// ---- Changer de niveau pendant la partie

/** Le niveau se change pendant une partie d'un jeu à plusieurs niveaux (pas un défi du jour, une révision, ni à deux). */
export function levelChangeable(session) {
  return !session.verif && !session.duo && !session.game.range && session.levels.length > 1;
}

/** Le badge « Niv. 2 » devient un bouton qui ouvre le choix du niveau (les paliers : la carte des paliers). */
function levelButton(session, badge) {
  const label = `${badge.querySelector('.chrono-level')?.textContent || badge.textContent} : changer de niveau`;
  const btn = h('button', { class: `${badge.className} level-change`, type: 'button', 'data-level-menu': '', 'aria-label': label, 'aria-haspopup': session.game.paliers ? null : 'dialog' },
    ...badge.childNodes);
  btn.addEventListener('click', () => (session.game.paliers ? palierMap(session.min, session.max) : levelMenu(session)));
  return btn;
}

/** Choisir un autre niveau sans quitter le jeu : la liste des niveaux de la classe, par-dessus la partie. */
function levelMenu(session) {
  const { game } = session;
  stopDemo();
  const current = session.levelState.level;
  const dialog = h('dialog', { class: `level-menu domain-theme-${game.domain}`, 'aria-labelledby': 'level-menu-title' });
  const close = () => dialog.close();
  const rows = session.levels.map((level, i) => {
    const state = level < current ? 'passed' : level === current ? 'current' : 'next';
    return h('button', {
      class: `level-row ${state}`,
      'data-level': level,
      onclick: () => {
        close();
        startSession(game, { level, back: session.back });
      },
    },
    h('span', { class: 'level-num', 'aria-hidden': 'true' }, i + 1),
    h('span', { class: 'level-label' }, h('b', {}, `Niveau ${i + 1}`), h('span', {}, game.levels[level - 1])),
    h('span', { class: 'level-state' }, state === 'current' ? '▶ Ici' : ''));
  });
  dialog.append(
    h('div', { class: 'level-menu-head' },
      h('h2', { id: 'level-menu-title' }, 'Choisis ton niveau :'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fermer', 'data-level-close': '', onclick: close }, barIcon('close'))),
    h('div', { class: 'level-list' }, rows));
  // toucher à côté de la fenêtre la ferme
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => dialog.remove());
  app.querySelector('.screen.play').append(dialog);
  dialog.showModal();
  dialog.querySelector('.level-row.current')?.scrollIntoView({ block: 'nearest' });
  say(me(), 'Choisis ton niveau !');
}
