// Test de bout en bout : un « enfant robot » choisit son profil, joue une partie de
// chaque jeu sur un écran d'iPhone (en se trompant une fois), puis visite l'album et
// l'espace parents. Vérifie aussi la mise en page de chaque niveau sur un petit iPhone.
// Usage : npm run test:e2e   (SCREENSHOTS=dossier pour enregistrer des captures)
//         ONLY=memory,points npm run test:e2e   (seulement la mise en page de ces jeux, sur tous les appareils)
//         ONLY=hors-ligne npm run test:e2e      (seulement le mode avion : chaque jeu sans réseau)
//         ONLY=mise-a-jour npm run test:e2e     (seulement la mise à jour d'une app déjà ouverte : nouvelle version publiée)
//         ONLY=ecrans npm run test:e2e          (seulement la mise en page des écrans fixes : accueil, listes, duo, parents)
//         PLAY=memory,points npm run test:e2e   (seulement une partie de ces jeux, sur iPhone)
//         PLAY=compter,sauvegarde npm run test:e2e   (… puis la sauvegarde : fichier, effacement, restauration)
//         PLAY=compter,retour npm run test:e2e   (… puis le bouton Retour du navigateur, écran par écran)
//         PLAY=compter,apres-jeux npm run test:e2e   (… puis tout ce qui suit les jeux : album, défis, à deux, espace parents, voix, hors ligne)
//         PLAY=compter,verif npm run test:e2e   (… puis « Vérifier l'affichage » de l'espace parents, sur iPhone)
//         PARTS=scenario | PARTS=layout SHARD=1/4 | PARTS=a11y   (une partie du test, comme dans la CI)
//         A11Y=1 PARTS=layout npm run test:e2e   (mise en page avec un profil d'accessibilité : texte très grand,
//                  grandes cibles, texte espacé ; sur tous les appareils (SHARD=1/4 : un quart), pour tous
//                  les jeux, au premier niveau, à celui du milieu et au dernier ; A11Y=contrast,calm… ajoute
//                  d'autres réglages)
//         ONLY=a11y   (seulement toucher sans glisser, clavier, sous-titres ; PARTS=a11y y ajoute contrastes et axe-core)
//         ONLY=secours (seulement : jamais de page vide, si un fichier n'arrive pas)
//         ONLY=biometrie (seulement : Face ID ou Touch ID à la place du code parental)
//         ONLY=geste  (seulement : glisser depuis le bord gauche, dans l'app installée sur iPhone)
//         ONLY=demo   (seulement la main qui montre le geste au premier lancement)
//         ONLY=fiches   (seulement les fiches à imprimer : aperçu, plusieurs jeux, impression A4 en PDF)
//         ECHANTILLON=1 PARTS=layout npm run test:e2e   (contrôle rapide de chaque pull request : 6 écrans types,
//                  un niveau sur trois sur chacun, chaque niveau étant vu sur deux écrans ; avec A11Y=1 aussi)
//         A11Y=captions,textSize=1.15 DEVICES=375x667,667x375 PARTS=layout   (ces réglages en plus, sur ces écrans seulement)
//         PORT=8124 pour lancer plusieurs tests en même temps
//         CHROMIUM_PATH=/chemin/vers/chrome pour un Chromium déjà installé

import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { auditSource } from './a11y-audit.mjs';
import { startServer } from './serve.mjs';
import { DOMAINS, GAMES, findGame } from '../app/js/games/index.js';
import { CALC_PALIERS } from '../app/js/games/paliers.js';
import { formatChrono } from '../app/js/games/chrono.js';
import { lineX, NL } from '../app/js/games/nombres-plus.js';
import { STORY_DATA } from '../app/js/games/histoires.js';
import { PROGRAMS } from '../app/js/programs.js';
import { starsFor } from '../app/js/progress.js';
import { stickersUnlocked } from '../app/js/rewards.js';
import { addChild, defaultStore, STORAGE_KEY, storeSnapshot } from '../app/js/storage.js';
import { canMove } from '../app/js/games/labyrinthes.js';
import { APP } from '../app/js/config.js';
import { seasonOf } from '../app/js/themes.js';
import { planLecture } from '../app/js/voix-cles.js';
import { DRAG_WORDS } from '../app/js/a11y-jeux.js';
import { explain } from '../app/js/explications.js';
import { OUTILS, trouverOutil } from '../app/js/outils.js';

const PORT = Number(process.env.PORT) || 8123;
const BASE = `http://localhost:${PORT}/`;
const SHOTS = process.env.SCREENSHOTS;
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PLAY = process.env.PLAY ? process.env.PLAY.split(',') : null;
// En CI, le test est découpé : PARTS=scenario (le parcours complet), PARTS=layout avec SHARD=2/4
// (la mise en page sur un quart des appareils) ou PARTS=a11y (accessibilité). Sans rien, tout est fait.
const PARTS = process.env.PARTS ? process.env.PARTS.split(',') : process.env.A11Y ? ['layout'] : ['scenario', 'layout', 'a11y'];
const SHARD = process.env.SHARD ? process.env.SHARD.split('/').map(Number) : null;
const ONLY_DEVICES = process.env.DEVICES ? process.env.DEVICES.split(',') : null; // DEVICES=375x667,667x375
// SPEECH_LOG=fichier.json : tout ce que l'application dit est noté (avec le nombre de fois et les
// écrans où c'est dit), pour choisir les phrases de la voix naturelle (scripts/voix/phrases.mjs) et
// vérifier écran par écran comment elles sont dites (scripts/voix/rapport.mjs)
const SPEECH_LOG = process.env.SPEECH_LOG;
// A11Y : chaque profil reçoit un profil d'accessibilité exigeant pour la mise en page (voir app/js/a11y.js)
const A11Y = process.env.A11Y
  ? {
    textSize: 1.3, bigTargets: true, spacing: true,
    // A11Y=contrast,captions,textSize=1.15 : d'autres réglages en plus (ou à la place de ceux-là)
    ...Object.fromEntries(process.env.A11Y.split(',').filter((k) => k && k !== '1').map((item) => {
      const [key, value] = item.split('=');
      return [key, value === undefined ? true : Number(value)];
    })),
  }
  : null;
// A11Y : tous les jeux sont vérifiés (premier niveau, celui du milieu et le dernier) ; la partie à six,
// elle, tire sa question parmi cet échantillon de chaque rubrique (les plus chargés en texte, et chaque
// façon de répondre), pour que le test ne dépende pas du tirage
const A11Y_SAMPLE = [
  'lettres', 'bon-mot', 'phrase', 'conjugaison', 'dictee', 'ecrire',
  'histoires', 'petits-textes', 'ordre-histoire',
  'compter', 'trous', 'relie-calculs', 'tables-chrono', 'problemes', 'schemas', 'droite-numerique',
  'memory', 'sudoku', 'labyrinthe', 'intrus', 'picross', 'tableau-logique',
  'heure', 'regle-horloge', 'monnaie',
  'pays', 'drapeaux', 'vivre-ensemble',
  'vivant', 'matiere',
  'ecoute', 'mot-anglais', 'relie-anglais', 'epelle-anglais', 'phrase-anglais',
];
// ECHANTILLON : les six écrans les plus différents (petit iPhone, téléphone en paysage, Android étroit,
// tablette dans les deux sens, ordinateur) ; la série complète passe avant chaque mise en production
const ECHANTILLON = process.env.ECHANTILLON ? ['375x667', '667x375', '360x740', '820x1180', '1133x744', '1366x768'] : null;
const spokenLog = new Map();
const spokenScreens = new Map();
if (SPEECH_LOG) {
  // écrit à la fin, même si un test échoue : rien de ce qui a été noté n'est perdu
  process.on('exit', () => {
    const entries = [...spokenLog].map(([key, count]) => {
      const [text, lang, rate] = JSON.parse(key);
      return { text, lang, rate, count, ecrans: [...spokenScreens.get(key)] };
    });
    writeFileSync(SPEECH_LOG, `${JSON.stringify(entries.sort((a, b) => b.count - a.count), null, 1)}\n`);
    console.log(`✔ paroles notées : ${entries.length} phrases différentes → ${SPEECH_LOG}`);
  });
}
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const server = await startServer(PORT);
// CHROMIUM_PATH : utiliser un Chromium déjà installé (sinon celui téléchargé par Playwright)
// Micro factice (un bip), autorisé sans question : pour enregistrer les voix des parents.
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const errors = [];

function fail(message) {
  throw new Error(message);
}

/** Voix factice : la vraie synthèse vocale n'existe pas dans Chromium sans tête (ce qui est dit va dans __spoken). */
async function newContext(viewport) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', permissions: ['microphone'],
  });
  if (SPEECH_LOG) {
    await context.exposeBinding('__parole', (_source, text, lang, rate, screen) => {
      const key = JSON.stringify([text, lang, rate]);
      spokenLog.set(key, (spokenLog.get(key) || 0) + 1);
      if (!spokenScreens.has(key)) spokenScreens.set(key, new Set());
      spokenScreens.get(key).add(screen);
    });
  }
  await context.addInitScript(() => {
    const fake = {
      speaking: false, pending: false,
      speak(u) {
        (window.__spoken = window.__spoken || []).push(u.text);
        // l'écran où c'est dit : « play compter », « welcome », « parents voices »…
        const main = document.querySelector('main.screen');
        const screen = main ? [...main.classList].filter((c) => c !== 'screen' && !c.startsWith('domain-theme') && !c.startsWith('play-')).join(' ') : '';
        window.__parole?.(u.text, u.lang, u.rate, main?.dataset.game ? `${screen} ${main.dataset.game}` : screen);
        setTimeout(() => u.onend && u.onend(), 5);
      },
      cancel() {}, addEventListener() {},
      getVoices: () => [{ name: 'Test', lang: 'fr-FR', voiceURI: 'test-fr', localService: true }, { name: 'Test', lang: 'en-GB', voiceURI: 'test-en', localService: true }],
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake });
    // le vrai navigateur refuserait une voix factice
    Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', { value: null, writable: true });
    // Voix naturelle : ses sons ne sont pas joués (la voix factice prend le relais et note ce qui est dit),
    // sauf quand window.__voixNaturelle est vrai : le son est alors noté dans __clips et se termine aussitôt.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function playForTests() {
      if (this.dataset?.voix !== 'naturelle') return play.call(this);
      if (!window.__voixNaturelle) return Promise.reject(new DOMException('test', 'NotAllowedError'));
      (window.__clips = window.__clips || []).push(this.src);
      setTimeout(() => this.dispatchEvent(new Event('ended')), 5);
      return Promise.resolve();
    };
    // tout ce que la règle de sécurité (CSP) bloque est une erreur
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  // une page rechargée par js/secours.js : pas une erreur, mais dit dans le journal du test
  context.on('console', (msg) => { if (msg.text().startsWith('Secours : ')) console.log(`ℹ ${msg.text()}`); });
  context.on('console', (msg) => { if (msg.text().startsWith('CSP ')) errors.push(msg.text()); });
  return context;
}

/** Première classe où le jeu est au programme (avec ce niveau, si précisé). */
function gradeFor(gameId, level = null) {
  for (const [grade, domains] of Object.entries(PROGRAMS)) {
    for (const entries of Object.values(domains)) {
      const entry = entries.find(([id, min, max]) => id === gameId && (level === null || (level >= min && level <= max)));
      if (entry) return grade;
    }
  }
  return null;
}

/** Modifie les données enregistrées de l'app (le code reçoit l'objet `store`). */
async function setStore(page, code) {
  await page.evaluate(([key, body, a11y]) => {
    const store = JSON.parse(localStorage.getItem(key) || '{}');
    store.profiles = store.profiles || {};
    store.profiles['alice'] = store.profiles['alice'] || {};
    store.profiles['alice'].games = store.profiles['alice'].games || {};
    new Function('store', body)(store);
    // A11Y : le profil d'accessibilité est posé sur chaque enfant avant chaque vérification
    if (a11y) for (const kid of Object.values(store.profiles)) kid.a11y = a11y;
    localStorage.setItem(key, JSON.stringify(store));
  }, [STORAGE_KEY, code, A11Y]);
}

/** Ouvre l'app sur l'écran « Qui joue ? ». */
async function goProfiles(page, url = BASE) {
  const rates = []; // les fichiers qui n'arrivent pas : dits si l'écran ne s'affiche pas
  const noter = (r) => rates.push(`${new URL(r.url()).pathname} (${r.failure()?.errorText})`);
  page.on('requestfailed', noter);
  await page.goto(url);
  await page.waitForSelector('.profiles, .home').catch(() => fail(`« Qui joue ? » ne s'affiche pas ; fichiers en échec : ${rates.join(', ') || 'aucun'} ; erreurs : ${errors.join(' ; ') || 'aucune'}`));
  page.off('requestfailed', noter);
  if (await page.locator('.home').count()) await page.click('.profile-chip');
  await page.waitForSelector('.profiles');
}

/** Ouvre l'app puis choisit un profil. */
async function goProfile(page, id = 'alice', url = BASE) {
  await goProfiles(page, url);
  await page.click(`[data-profile="${id}"]`);
  await page.waitForSelector('.home');
}

// Le code parental des tests : choisi la première fois (après le calcul), puis tapé à chaque entrée
const TEST_CODE = '2580';

/** La réponse du calcul d'adulte de la barrière : « 17 × 6 − 28 = ? ». */
function gateAnswer(text) {
  const [a, b, c] = text.match(/\d+/g).map(Number);
  return a * b - c;
}

/**
 * Choisit le code parental (le code, puis encore une fois), puis l'enregistre. L'app met le curseur
 * dans le premier champ 50 ms après l'écran : si cela tombe pendant la saisie du second champ, le
 * second code finit dans le premier (Playwright tape dans le champ qui a le curseur), et l'app répond,
 * à juste titre, que les deux codes ne sont pas les mêmes (CI de la PR #31). On relit donc les deux
 * champs, et on les retape une fois si besoin : le curseur n'est posé qu'une fois par écran.
 */
async function chooseCode(page, code, again = code) {
  const fields = page.locator('.gate-new-code input');
  for (let k = 0; ; k++) {
    await fields.nth(0).fill(code);
    await fields.nth(1).fill(again);
    const typed = await fields.evaluateAll((els) => els.map((el) => el.value));
    if (typed[0] === code && typed[1] === again) break;
    if (k) fail(`choix du code : « ${typed.join(' », « ')} » au lieu de « ${code} », « ${again} »`);
  }
  await page.click('[data-save-code]');
}

/**
 * Franchit la barrière de l'espace parents, quel que soit son écran : le calcul puis le choix du code
 * (la première fois), ou le code. `done` : l'écran attendu derrière la barrière.
 */
async function passGate(page, done = '.parents') {
  for (let k = 0; k < 4; k++) {
    await page.waitForSelector(`${done}, .gate`);
    if (!(await page.locator('.gate').count())) return;
    const state = await page.getAttribute('.gate', 'data-gate');
    if (state === 'calcul') {
      await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question'))));
      await page.click('.gate-form button[type="submit"]');
    } else if (state === 'nouveau') {
      await chooseCode(page, TEST_CODE);
    } else if (state === 'code') {
      await page.fill('.gate-code', TEST_CODE);
      await page.click('.gate-form button[type="submit"]');
    } else fail(`barrière de l’espace parents : écran « ${state} »`);
    await page.waitForFunction((was) => document.querySelector('.gate')?.dataset.gate !== was, state);
  }
  fail('barrière de l’espace parents : toujours là après le code');
}

/** Ouvre l'espace parents depuis l'écran affiché (bouton des parents, puis la barrière). */
async function enterParents(page) {
  await page.click('.parent-btn');
  await passGate(page);
}

/** Ouvre l'espace parents (en passant la barrière : le code parental, choisi la première fois). */
async function openParents(page) {
  await goProfiles(page);
  await enterParents(page);
}

/**
 * La barrière de l'espace parents (code parental), depuis « Qui joue ? » : la première fois, un calcul
 * d'adulte (un autre calcul après une erreur), puis le choix du code (pas trop facile, tapé deux fois
 * pareil) ; ensuite le code à chaque entrée (plus de passage valable toute la séance) ; trois erreurs
 * de suite : 30 s d'attente, même en relançant l'app, puis 2 min ; « Code oublié ? » : un calcul plus
 * dur, 5 minutes d'attente, puis un nouveau code. Finit dans l'espace parents.
 */
async function checkParentCode(page) {
  const gate = (state) => page.waitForSelector(`.gate[data-gate="${state}"]`);
  const solve = async () => {
    await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question'))));
    await page.click('.gate-form button[type="submit"]');
  };
  const choose = (code, again) => chooseCode(page, code, again);
  const errorSays = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.gate .gate-error')?.textContent || ''), re.source);
  // comme sur un appareil où le code n'a pas encore été choisi (le parcours a pu en choisir un avant)
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key));
    delete store.settings.parentCode;
    delete store.settings.parentCodeDate;
    localStorage.setItem(key, JSON.stringify(store));
    localStorage.removeItem('lire-et-compter:barriere');
  }, STORAGE_KEY);
  await goProfiles(page);
  await page.click('.parent-btn');
  await gate('calcul');
  if (!/^\d+ × \d+ − \d+ = \?$/.test((await page.textContent('.gate-question')).trim())) fail('barrière : le calcul n’est pas un calcul d’adulte');
  await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question')) + 1));
  await page.click('.gate-form button[type="submit"]');
  await errorSays(/autre calcul/);
  await solve();
  await gate('nouveau');
  await choose('1234', '1234');
  await errorSays(/trop facile/);
  await choose(TEST_CODE, '2581');
  await errorSays(/pas les mêmes/);
  await choose(TEST_CODE, TEST_CODE);
  await page.waitForSelector('.parents');
  // le code, à chaque entrée (les chiffres tapés sont cachés)
  await goProfiles(page);
  await page.click('.parent-btn');
  await gate('code');
  if (!(await page.$eval('.gate-code', (el) => getComputedStyle(el).webkitTextSecurity === 'disc'))) fail('barrière : les chiffres du code se voient');
  for (let k = 1; k <= 2; k++) {
    await page.fill('.gate-code', '1357');
    await page.click('.gate-form button[type="submit"]');
    await errorSays(/bon code/);
  }
  await page.fill('.gate-code', '1357');
  await page.click('.gate-form button[type="submit"]');
  await gate('attente');
  const seconds = Number(/^(\d+) s$/.exec(await page.textContent('.gate[data-gate="attente"] b'))?.[1]);
  if (!(seconds > 20 && seconds <= 30)) fail(`barrière : « ${await page.textContent('.gate[data-gate="attente"] b')} » d’attente après trois erreurs au lieu de 30 s`);
  await page.reload();
  await goProfiles(page);
  await page.click('.parent-btn');
  await gate('attente');
  // la fin de l'attente : le code est redemandé, sans rien toucher ; trois erreurs de plus : 2 minutes
  const gateKey = 'lire-et-compter:barriere';
  const endWait = () => page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...state, jusqua: 0 }));
  }, gateKey);
  await endWait();
  await gate('code');
  for (let k = 1; k <= 3; k++) {
    await page.fill('.gate-code', '1357');
    await page.click('.gate-form button[type="submit"]');
  }
  await gate('attente');
  const longer = await page.textContent('.gate[data-gate="attente"] b');
  if (!/^(2 min|1 min [0-5]\d s)$/.test(longer)) fail(`barrière : « ${longer} » d’attente à la deuxième série d’erreurs au lieu de 2 min`);
  await endWait();
  await gate('code');
  // code oublié : un calcul plus dur, puis 5 minutes d'attente (le retour annule ; une relance, non)
  const forgot = async () => {
    await page.click('.gate-forgot');
    await gate('calcul');
    if (!(await page.textContent('.gate-form')).includes('Code oublié')) fail('barrière : « Code oublié » ne le dit pas');
    const [a, b] = (await page.textContent('.gate-question')).match(/\d+/g).map(Number);
    if (a < 23 || b < 13) fail(`barrière : calcul du code oublié trop facile (${await page.textContent('.gate-question')})`);
    await solve();
    await gate('patience');
    const left = await page.textContent('.gate[data-gate="patience"] b');
    if (!/^(5 min|4 min [0-5]\d s)$/.test(left)) fail(`barrière : code oublié, « ${left} » d’attente au lieu de 5 min`);
  };
  await forgot();
  await page.click('.top-bar .icon-btn'); // retour : le code oublié est abandonné
  await goProfiles(page);
  await page.click('.parent-btn');
  await gate('code');
  await forgot();
  await page.reload(); // relancer l'app ne raccourcit pas l'attente
  await goProfiles(page);
  await page.click('.parent-btn');
  await gate('patience');
  // les 5 minutes passées : le choix du nouveau code, sans rien toucher
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...state, oubli: Date.now() - 1 }));
  }, gateKey);
  await gate('nouveau');
  await choose(TEST_CODE, TEST_CODE);
  await page.waitForSelector('.parents');
  if (await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '{}').oubli, gateKey)) fail('barrière : le code oublié reste en cours après le nouveau code');
  console.log('✔ code parental : calcul puis choix du code la première fois, le code à chaque entrée, attente de plus en plus longue après 3 erreurs (30 s, 2 min), code oublié (calcul plus dur, 5 minutes d’attente, annulée par le retour, gardée à la relance)');
}

/** Une rubrique des Réglages (son, acces, sauvegarde, appareil, apropos) : Espace parents → Réglages → la rubrique. */
async function openSettings(page, id) {
  await openParents(page);
  await page.click('[data-tab="reglages"]');
  await page.click(`[data-settings-page="${id}"]`);
  await page.waitForSelector(`.settings-page[data-page="${id}"]`);
}

// longueur maximale de chaque écran de l'espace parents, en hauteurs d'écran (sections repliées) : l'essentiel
// d'abord, le détail en un toucher. Avant la version 1.17, le Suivi d'un enfant de CP faisait 19 écrans.
const PARENTS_MAX_SCREENS = { suivi: 3, enfants: 1.3, fiche: 2, reglages: 1.3, son: 1.6, acces: 1.2, sauvegarde: 1.6, appareil: 2, apropos: 1.3 };

/** Longueur de l'écran affiché, en hauteurs d'écran ; échec au-delà de PARENTS_MAX_SCREENS[name]. */
async function checkParentsLength(page, name, lengths) {
  await page.waitForTimeout(100);
  const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  lengths.push(`${name} ${screens.toFixed(1)}`);
  if (screens > PARENTS_MAX_SCREENS[name]) fail(`espace parents, ${name} : ${screens.toFixed(1)} écrans de haut (au plus ${PARENTS_MAX_SCREENS[name]})`);
}

/** Ouvre une section repliée de la fiche d'un enfant (profil, temps, a11y, sons, jeux, donnees). */
async function openFold(page, id) {
  if (!(await page.locator(`[data-fold="${id}"][open]`).count())) await page.click(`[data-fold="${id}"] > summary`);
}

/**
 * Vérifier l'affichage (Espace parents → Réglages → Cet appareil) : l'app fait défiler chaque niveau des jeux des
 * classes des enfants sur cet écran. Tout doit tenir ; rien n'est dit ni enregistré, un toucher
 * pendant la vérification ne répond à aucune question, et le rapport ne contient aucun prénom.
 */
async function checkVerif(page) {
  await openSettings(page, 'appareil');
  // « Arrêter » au toucher, même sans clic : pendant la vérification, un écran nouveau (et ses
  // boutons) s'affiche toutes les 30 ms environ, et Safari sur iPhone prend alors le toucher pour un
  // survol, sans envoyer le clic. Ici, le clic sur « Arrêter » est retenu, comme sur l'iPhone.
  await page.evaluate(() => {
    window.__sansClic = (e) => { if (e.target.closest?.('.verif-stop')) e.stopImmediatePropagation(); };
    document.addEventListener('click', window.__sansClic, true);
  });
  await page.click('[data-verif="toutes"]');
  await page.waitForSelector('.verif-band');
  await page.waitForFunction(() => /Vérification : \d/.test(document.querySelector('.verif-band')?.textContent || '')); // elle tourne
  await page.tap('.verif-stop', { force: true });
  await page.waitForSelector('.verif-result', { timeout: 5000 }).catch(() => fail('vérifier l’affichage : « Arrêter » touché, la vérification continue'));
  if (!(await page.textContent('.verif-result')).includes('arrêtée avant la fin')) fail('vérifier l’affichage : arrêtée, mais le résultat ne le dit pas');
  await page.evaluate(() => document.removeEventListener('click', window.__sansClic, true));
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.settings-page[data-page="appareil"]');
  const before = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  const spoken = await page.evaluate(() => (window.__spoken || []).length);
  await page.click('[data-verif="enfants"]');
  await page.waitForSelector('.verif-band');
  const { width, height } = page.viewportSize();
  await page.mouse.click(width / 2, height * 0.7); // un toucher sur l'écran vérifié
  await page.waitForSelector('.verif-result', { timeout: 10 * 60 * 1000 });
  const count = Number(await page.getAttribute('.verif-result', 'data-problemes'));
  if (count) fail(`vérifier l’affichage : ${count} niveaux à revoir : ${(await page.$$eval('.verif-list li', (els) => els.map((e) => e.textContent))).join(' ; ')}`);
  if ((await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)) !== before) fail('vérifier l’affichage : les données de l’app ont changé');
  if ((await page.evaluate(() => (window.__spoken || []).length)) !== spoken) fail('vérifier l’affichage : la voix a parlé pendant la vérification');
  const report = await page.inputValue('.verif-report');
  const names = await page.evaluate((key) => Object.values(JSON.parse(localStorage.getItem(key)).profiles).map((p) => p.name), STORAGE_KEY);
  if (names.some((name) => report.includes(name))) fail('vérifier l’affichage : un prénom est dans le rapport');
  const screens = /(\d+) écrans vérifiés/.exec(report)?.[1];
  if (!screens || Number(screens) < 100) fail(`vérifier l’affichage : trop peu d’écrans vérifiés (${screens})`);
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.settings-page[data-page="appareil"]');
  console.log(`✔ vérifier l’affichage : « Arrêter » au toucher (sans clic) ; ${screens} écrans des classes des enfants, tout tient ; rien n’est dit ni enregistré, rapport sans prénom`);
}

/**
 * Sauvegarde (Espace parents → Réglages → Sauvegarde) : le fichier téléchargé contient les enfants, leurs progrès
 * et les histoires enregistrées ; après un effacement complet (autre navigateur, données effacées),
 * il les restaure dès le premier lancement.
 */
async function checkBackup(page) {
  const storyId = STORY_DATA[0].id;
  const sound = [1, 2, 3, 250, 251, 252];
  await openParents(page);
  await page.evaluate(async ([id, bytes]) => {
    const rec = await import('./js/recordings.js');
    await rec.save(id, new Blob([new Uint8Array(bytes)], { type: 'audio/mp4' }), { mime: 'audio/mp4', duration: 2 });
  }, [storyId, sound]);
  await page.click('[data-tab="reglages"]');
  await page.click('[data-settings-page="sauvegarde"]');
  await page.waitForSelector('.backup-save:not([disabled])');
  if (!(await page.textContent('.backup-status')).includes('Pas encore de sauvegarde')) fail('sauvegarde : « Pas encore de sauvegarde » absent');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('.backup-save')]);
  const name = download.suggestedFilename();
  if (!/^lire-compter-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(name)) fail(`sauvegarde : fichier nommé « ${name} »`);
  const text = readFileSync(await download.path(), 'utf8');
  const file = JSON.parse(text);
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  if (file.app !== 'lire-et-compter' || JSON.stringify(file.donnees.order) !== JSON.stringify(before.order)) fail('sauvegarde : les enfants ne sont pas dans le fichier');
  if (!file.enregistrements?.some((e) => e.id === storyId)) fail('sauvegarde : l’histoire enregistrée n’est pas dans le fichier');
  await page.waitForFunction(() => document.querySelector('.backup-status')?.textContent.includes('téléchargée'));
  // tout est perdu (données effacées, autre navigateur…) : au premier lancement, on restaure
  await page.evaluate(async (key) => {
    localStorage.removeItem(key);
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('lire-et-compter-voix');
      request.onsuccess = resolve;
      request.onerror = resolve;
    });
  }, STORAGE_KEY);
  await page.goto(BASE);
  await page.waitForSelector('.welcome .backup-restore');
  if (!page.listenerCount('dialog')) page.once('dialog', (dialog) => dialog.accept());
  await page.setInputFiles('.welcome .backup input[type=file]', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.waitForSelector('.profiles', { timeout: 15000 });
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  for (const id of before.order) {
    const [a, b] = [before.profiles[id], after.profiles[id]];
    if (!b || a.name !== b.name || a.stars !== b.stars || JSON.stringify(a.games) !== JSON.stringify(b.games)) fail(`sauvegarde : ${a.name} n’est pas revenu à l’identique`);
  }
  if (!after.settings.lastBackup) fail('sauvegarde : la date de la dernière sauvegarde n’est pas gardée');
  const restored = await page.evaluate(async (id) => {
    const record = await (await import('./js/recordings.js')).get(id);
    return record && [...new Uint8Array(await record.blob.arrayBuffer())];
  }, storyId);
  if (JSON.stringify(restored) !== JSON.stringify(sound)) fail('sauvegarde : l’histoire enregistrée n’est pas revenue');
  // un fichier qui n'est pas une sauvegarde : refusé avec un message, rien n'est changé
  await openSettings(page, 'sauvegarde');
  await page.setInputFiles('.settings .backup input[type=file]', { name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await page.waitForFunction(() => document.querySelector('.backup-status')?.textContent.includes('pas une sauvegarde'));
  // protégée par un mot de passe : rien en clair dans le fichier, mauvais mot de passe refusé, le bon rend tout
  await page.click('.backup .setting input[type=checkbox]');
  await page.click('.backup-save');
  await page.waitForFunction(() => document.querySelector('.backup-status')?.textContent.includes('au moins 8'));
  await page.fill('.backup-secret input[autocomplete="new-password"]', 'soleil et lune');
  const [locked] = await Promise.all([page.waitForEvent('download'), page.click('.backup-save')]);
  const lockedText = readFileSync(await locked.path(), 'utf8');
  if (/profiles|settings|donnees/.test(lockedText)) fail('sauvegarde protégée : des données en clair dans le fichier');
  await page.setInputFiles('.settings .backup input[type=file]', { name, mimeType: 'application/json', buffer: Buffer.from(lockedText) });
  await page.fill('.backup-protege input', 'mauvais mot');
  await page.click('.backup-protege button');
  await page.waitForFunction(() => document.querySelector('.backup-status')?.textContent.includes('ne correspond pas'));
  if (!page.listenerCount('dialog')) page.once('dialog', (dialog) => dialog.accept());
  await page.fill('.backup-protege input', 'soleil et lune');
  await Promise.all([page.waitForNavigation(), page.click('.backup-protege button')]);
  await page.waitForSelector('.profiles');
  // « Tout effacer » : deux confirmations, puis plus rien sur l'appareil ; la sauvegarde rend tout
  await openSettings(page, 'vieprivee');
  let asked = 0;
  const count = (dialog) => { asked += 1; if (page.listenerCount('dialog') === 1) dialog.accept(); };
  page.on('dialog', count);
  await Promise.all([page.waitForNavigation(), page.click('.effacer-tout')]);
  page.off('dialog', count);
  await page.waitForSelector('.welcome .child-form');
  const left = await page.evaluate(async () => [...Object.keys(localStorage).filter((k) => !k.endsWith('voix-complete')), ...(await (await import('./js/recordings.js')).list())]);
  if (asked !== 2 || left.length) fail(`tout effacer : ${asked} confirmations, il reste ${left.join(', ') || 'rien'}`);
  await page.click('[data-vie-privee]');
  await page.waitForSelector('.vie-privee');
  if (await page.$('.effacer-tout')) fail('vie privée : « Tout effacer » au premier lancement');
  await page.click('.top-bar .icon-btn');
  if (!page.listenerCount('dialog')) page.once('dialog', (dialog) => dialog.accept());
  await page.setInputFiles('.welcome .backup input[type=file]', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.waitForSelector('.profiles', { timeout: 15000 });
  console.log('✔ sauvegarde protégée par un mot de passe, « Tout effacer », page « Vie privée » au premier lancement');
  await page.evaluate(async (id) => (await import('./js/recordings.js')).remove(id), storyId);
  console.log(`✔ sauvegarde : ${name} (${before.order.length} enfants, ${file.enregistrements.length} histoire enregistrée), tout restauré au premier lancement ; mauvais fichier refusé`);
}

/** Le bouton Retour du navigateur : écran par écran, comme la flèche, jusqu'à « Qui joue ? ». */
async function checkRetour(page) {
  const back = async (selector, from) => {
    await page.evaluate(() => history.back());
    await page.waitForSelector(selector, { timeout: 5000 }).catch(async () => {
      fail(`Retour depuis ${from} : ${selector} attendu, ${await page.evaluate(() => `${location.href} ${document.querySelector('main')?.className}`)} affiché`);
    });
    await page.waitForTimeout(80); // l'historique reprend sa place
  };
  await setStore(page, "store.profiles['alice'].grade = 'CP';");
  await goProfile(page);
  await page.click('[data-domain="maths"]');
  await page.click('[data-levels="compter"]');
  await page.click('.level-row[data-level="4"]');
  await page.waitForSelector('.play .choices');
  // la fenêtre du niveau : Retour la ferme, sans quitter le jeu
  await page.click('.level-badge');
  await page.waitForSelector('dialog[open]');
  await back('.play:not(:has(dialog[open]))', 'la fenêtre du niveau');
  if (await page.$('dialog[open]')) fail('Retour : la fenêtre du niveau reste ouverte');
  await back('.levels, .domain', 'un jeu');
  await back('.home, .domain', 'les niveaux');
  if (!(await page.$('.home'))) await back('.home', 'la rubrique');
  await back('.profiles', 'l’accueil');
  // l'espace parents : la rubrique des réglages, la liste, puis la sortie
  await goProfile(page);
  await openSettings(page, 'sauvegarde');
  await back('.settings-list', 'une rubrique des réglages');
  await back('.home, .profiles', 'l’espace parents');
  // la flèche de l'app et le bouton Retour se mélangent sans se perdre
  await goProfile(page);
  await page.click('[data-domain="maths"]');
  await page.click('.top-bar [data-retour]');
  await page.waitForSelector('.home');
  await page.waitForTimeout(80);
  await back('.profiles', 'l’accueil, après la flèche');
  // chaque écran avec une barre a son bouton de retour à la même place
  if (await page.$('.profiles [data-retour]')) fail('« Qui joue ? » : un bouton de retour, alors que c’est le premier écran');
  console.log('✔ bouton Retour du navigateur : comme la flèche de l’écran, fenêtre du niveau fermée, jamais hors de l’app');
}

/** Écran « Vos voix » : Espace parents → Réglages → Son et voix → Vos voix pour les histoires. */
async function openVoices(page) {
  await openSettings(page, 'son');
  await page.click('[data-voices]');
  await page.waitForSelector('.voices');
}

async function openGame(page, game, { palier, format = 0 } = {}) {
  await goProfile(page, 'alice', format ? `${BASE}?format=${format}` : BASE);
  await page.click(`[data-domain="${game.domain}"]`);
  await page.click(`[data-game="${game.id}"]`);
  // la tuile conseillée est animée en continu : clic forcé
  if (game.paliers) await page.click(palier ? `[data-palier="${palier}"]` : '.palier-tile.recommended', { force: true });
}

/** L'enfant actif et les étoiles de chacun, tels qu'enregistrés sur l'appareil. */
async function savedState(page) {
  return page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key));
    return { active: store.active, stars: Object.fromEntries(Object.entries(store.profiles).map(([id, kid]) => [id, kid.stars])) };
  }, STORAGE_KEY);
}

/** Ajoute des enfants (prénom, personnage, classe) aux données de l'app, ou les retire (ids). */
async function addKids(page, kids) {
  await page.evaluate(async ([key, list]) => {
    const { addChild } = await import('./js/storage.js');
    const store = JSON.parse(localStorage.getItem(key));
    for (const [name, look, grade] of list) addChild(store, { name, look, grade });
    localStorage.setItem(key, JSON.stringify(store));
  }, [STORAGE_KEY, kids]);
}
async function removeKids(page, ids) {
  await page.evaluate(async ([key, list]) => {
    const { removeChild } = await import('./js/storage.js');
    const store = JSON.parse(localStorage.getItem(key));
    for (const id of list) removeChild(store, id);
    localStorage.setItem(key, JSON.stringify(store));
  }, [STORAGE_KEY, ids]);
}
const MORE_KIDS = [['Lou', 'fille', 'CE1'], ['Zoé', 'fille', 'GS'], ['Noé', 'garcon', 'PS'], ['Inès', 'fille', 'CM2']];
const MORE_IDS = ['lou', 'zoe', 'noe', 'ines'];

/** Ouvre « Jouer à deux » (ou « Jouer ensemble ») depuis « Qui joue ? » et choisit les joueurs (le premier commence). */
async function pickDuo(page, players) {
  await goProfiles(page);
  await page.click('[data-duo]');
  await page.waitForSelector('.duo-pick');
  for (const id of players) await page.click(`[data-pick="${id}"]`);
}

/** Aucun « null », « undefined » ou « NaN » ne doit apparaître à l'écran. */
async function assertNoJunk(page, label) {
  const junk = await page.evaluate(() => document.body.innerText.match(/\b(?:null|undefined|NaN)+\b|\[object \w+\]/)?.[0]);
  if (junk) fail(`${label} : « ${junk} » affiché à l'écran`);
}

async function typeNumber(page, n) {
  for (const digit of String(n)) await page.click(`.key[data-key="${digit}"]`);
  await page.click('.key[data-key="✔"]');
}

/** Dessine une boucle au doigt (souris) passant par ces points de la page. */
async function drawLoop(page, points) {
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (const p of [...points.slice(1), points[0]]) await page.mouse.move(...p, { steps: 3 });
  await page.mouse.up();
}

// Les patates : une boucle autour d'un seul objet est refusée, une boucle autour des
// deux objets les plus proches fait un paquet de 2.
let lassoTested = false;
let dragTested = false;
let dragMatchTested = false;
async function testLasso(page, q) {
  lassoTested = true;
  const centers = await page.$$eval('.lasso-object', (els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }));
  const box = await page.$eval('.lasso-field', (el) => el.getBoundingClientRect().width);
  const radius = (box / q.stage.cols) * 0.32;
  const circle = ([x, y]) => Array.from({ length: 16 }, (_, k) => [x + radius * Math.cos((k * Math.PI) / 8), y + radius * Math.sin((k * Math.PI) / 8)]);
  await drawLoop(page, circle(centers[0]));
  await page.waitForSelector('.try-again');
  if (!(await page.textContent('.try-again')).includes('entouré 1')) fail('patates : boucle autour d’un objet mal comptée');
  if (q.stage.group !== 2) return;
  let best = null;
  for (let i = 0; i < centers.length; i++) {
    for (let j = i + 1; j < centers.length; j++) {
      const d = Math.hypot(centers[i][0] - centers[j][0], centers[i][1] - centers[j][1]);
      if (!best || d < best.d) best = { i, j, d };
    }
  }
  // gélule autour du segment qui relie les deux objets
  const [a, b] = [centers[best.i], centers[best.j]];
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const arc = ([x, y], from) => Array.from({ length: 9 }, (_, k) => {
    const t = from + (k * Math.PI) / 8;
    return [x + radius * Math.cos(t), y + radius * Math.sin(t)];
  });
  await drawLoop(page, [...arc(b, angle - Math.PI / 2), ...arc(a, angle + Math.PI / 2)]);
  await page.waitForFunction(() => document.querySelectorAll('.lasso-object.grouped').length === 2, null, { timeout: 3000 })
    .catch(() => fail('patates : la boucle autour de deux objets n’a pas fait de paquet'));
  console.log('  ✔ patates : boucle dessinée au doigt (refusée autour d’un objet, acceptée autour de deux)');
}

/** Positions à l'écran des points d'un trait (carré 0–100 du dessin, avec sa marge de 8). */
async function tracePoints(page, points) {
  return page.$eval('.trace-drawing', (svg, pts) => {
    const r = svg.getBoundingClientRect();
    const scale = Math.min(r.width, r.height) / 116;
    const left = r.left + (r.width - 116 * scale) / 2;
    const top = r.top + (r.height - 116 * scale) / 2;
    return pts.map(([x, y]) => [left + (x + 8) * scale, top + (y + 8) * scale]);
  }, points);
}

/** Glisse le doigt (souris) par ces positions de la page. */
async function drag(page, points, steps = 2) {
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...p, { steps });
  await page.mouse.up();
}

// Écris au doigt : tracer à l'envers ne compte pas, s'éloigner du chemin donne un petit mot.
let traceTested = false;
async function testTrace(page, q) {
  traceTested = true;
  const first = q.stage.strokes[0];
  await drag(page, await tracePoints(page, [...first].reverse()));
  const state = await page.evaluate(() => ({
    finished: document.querySelector('.trace-drawing.finished') !== null,
    number: document.querySelector('.trace-start-num').textContent,
  }));
  if (state.finished || state.number !== '1') fail('écris au doigt : un trait tracé à l’envers a été accepté');
  // hors du chemin : dans le coin du dessin le plus loin du premier trait (l'escalier part d'en bas à gauche)
  const corner = [[-5, 104], [105, 104], [-5, -4], [105, -4]]
    .map((c) => ({ c, d: Math.min(...first.map(([x, y]) => Math.hypot(x - c[0], y - c[1]))) }))
    .sort((a, b) => b.d - a.d)[0].c;
  const far = await tracePoints(page, [[-1, 2], [1, 0], [-1, -2], [2, 1]].map(([dx, dy]) => [corner[0] + dx, corner[1] + dy]));
  await page.mouse.move(...far[0]);
  await page.mouse.down();
  for (const p of far.slice(1)) {
    await page.waitForTimeout(150);
    await page.mouse.move(...p);
  }
  await page.mouse.up();
  await page.waitForSelector('.try-again');
  if (!(await page.textContent('.try-again')).includes('chemin gris')) fail('écris au doigt : pas de message hors du chemin');
  console.log('  ✔ écris au doigt : trait à l’envers refusé, « Reste sur le chemin gris ! » hors du chemin');
}

// Règle l'horloge : l'heure montrée par le cadran (attributs data-h et data-m du cadran).
let clockDragTested = false;
let numberLineButtonsTested = false; // la droite numérique : les boutons ◀ ▶ (une fois)
const clockMinutes = ({ h, m }) => (h % 12) * 60 + m;
async function clockTime(page) {
  return page.$eval('.setclock-dial', (el) => ({ h: Number(el.dataset.h), m: Number(el.dataset.m) }));
}

/** Règle l'horloge avec les boutons « +1 h », « −5 min »… (par le chemin le plus court). */
async function setClockWithButtons(page, target) {
  let diff = (((clockMinutes(target) - clockMinutes(await clockTime(page))) % 720) + 720) % 720;
  if (diff > 360) diff -= 720;
  const sign = diff < 0 ? -1 : 1;
  for (let k = 0; k < Math.floor(Math.abs(diff) / 60); k++) await page.click(`[data-shift="${sign * 60}"]`);
  for (let k = 0; k < (Math.abs(diff) % 60) / 5; k++) await page.click(`[data-shift="${sign * 5}"]`);
  const now = await clockTime(page);
  if (clockMinutes(now) !== clockMinutes(target)) fail(`régler l’horloge : ${now.h} h ${now.m} au lieu de ${target.h} h ${target.m}`);
}

/** Glisser la grande aiguille à la souris de 2 h 50 jusqu'à 3 h 10 : elle passe le 12 et l'heure avance. */
async function testClockDrag(page) {
  clockDragTested = true;
  await setClockWithButtons(page, { h: 2, m: 50 });
  const box = await page.locator('.setclock-dial svg').boundingBox();
  const [cx, cy, r] = [box.x + box.width / 2, box.y + box.height / 2, box.width * 0.3];
  const at = (deg) => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];
  await page.mouse.move(...at(300));
  await page.mouse.down();
  for (const deg of [315, 330, 345, 360, 15, 30, 45, 60]) await page.mouse.move(...at(deg), { steps: 3 });
  await page.mouse.up();
  const now = await clockTime(page);
  if (now.h !== 3 || now.m !== 10) fail(`régler l’horloge : après le glisser de la grande aiguille, ${now.h} h ${now.m} au lieu de 3 h 10`);
  console.log('  ✔ règle l’horloge : grande aiguille glissée à la souris (elle passe le 12, l’heure avance)');
}

/**
 * Un détour par une impasse (labyrinthes) : le bon chemin jusqu'à une case d'où part une impasse, le
 * bout de l'impasse, le retour, puis la suite du bon chemin. null si aucune impasse ne part du bon
 * chemin. `keep` : départ, arrivée et clés (le bout d'une impasse n'en est jamais une).
 */
function deadEndDetour(solution, neighbours, keep) {
  const onPath = new Set(solution);
  for (let i = 0; i < solution.length - 1; i++) {
    for (const first of neighbours(solution[i])) {
      if (onPath.has(first) || keep.has(first)) continue;
      const seen = new Set([...onPath, first]);
      const branch = [first];
      const explore = (c) => {
        if (neighbours(c).length === 1) return true;
        for (const n of neighbours(c)) {
          if (seen.has(n) || keep.has(n)) continue;
          seen.add(n);
          branch.push(n);
          if (explore(n)) return true;
          branch.pop();
        }
        return false;
      };
      if (explore(first)) {
        return { route: [...solution.slice(0, i + 1), ...branch, ...branch.slice(0, -1).reverse(), ...solution.slice(i)], deadEnd: branch.at(-1), back: i + 2 * branch.length };
      }
    }
  }
  return null;
}

// les labyrinthes où le robot est passé par une impasse (une ligne du résumé)
const deadEndsSeen = new Set();

/** Au bout d'une impasse : la croix est là, la voix et le texte le disent. */
async function checkDeadEnd(page, cross, game) {
  await page.waitForSelector(cross);
  if (!(await page.textContent('.feedback')).includes('Impasse')) fail(`${game} : l’impasse n’est pas dite`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/impasse-${game.replace(/\W+/g, '-')}.png` });
  deadEndsSeen.add(game);
}

/** Revenu sur le bon chemin : le message de l'impasse s'en va ; aucune case du bon chemin n'est marquée. */
async function checkBackOnPath(page, deadCells, solution, game) {
  await page.waitForFunction(() => !document.querySelector('.maze-dead-note'));
  const marked = await page.$$eval(deadCells, (els) => els.map((el) => Number(el.dataset.cell)));
  if (marked.some((c) => solution.includes(c))) fail(`${game} : une case du bon chemin est marquée comme impasse`);
  if (!marked.length) fail(`${game} : la branche fausse n’est pas marquée`);
}

async function answer(page, q, wrongFirst) {
  switch (q.interaction) {
    case 'keypad':
      if (wrongFirst) {
        await typeNumber(page, q.answer + 1);
        await page.waitForSelector('.try-again');
      }
      await typeNumber(page, q.answer);
      break;
    case 'match':
      if (!dragMatchTested && !wrongFirst) {
        // tracer un trait au doigt de la 1re étiquette jusqu'à son résultat
        dragMatchTested = true;
        const from = await page.locator('[data-left="0"]').boundingBox();
        const to = await page.locator(`[data-right="${q.pairs[0].right}"]`).boundingBox();
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
        await page.mouse.up();
        if (!(await page.locator('[data-left="0"].matched').count())) fail('relier au doigt : la paire n’a pas été reliée');
        for (let i = 1; i < q.pairs.length; i++) {
          await page.click(`[data-left="${i}"]`);
          await page.click(`[data-right="${q.pairs[i].right}"]:not([disabled])`);
        }
        console.log('  ✔ relier : trait tracé au doigt');
        break;
      }
      if (wrongFirst) {
        const wrong = q.rights.find((v) => v !== q.pairs[0].right);
        await page.click('[data-left="0"]');
        await page.click(`[data-right="${wrong}"]`);
        await page.waitForSelector('.try-again');
      }
      for (let i = 0; i < q.pairs.length; i++) {
        await page.click(`[data-left="${i}"]`);
        await page.click(`[data-right="${q.pairs[i].right}"]:not([disabled])`);
        if (q.pairs[i].swatch) {
          // relier des couleurs : la paire prend la couleur reliée
          const pair = await page.$eval(`[data-left="${i}"]`, (el) => el.style.getPropertyValue('--pair'));
          if (pair !== q.pairs[i].swatch) fail(`relier les couleurs : ${pair} au lieu de ${q.pairs[i].swatch}`);
        }
      }
      break;
    case 'fill':
      if (wrongFirst) {
        // deux étiquettes qui ne donnent pas le bon résultat : la ligne tremble et se vide
        const eq = q.equations[0];
        const pairs = q.tiles.flatMap((x, i) => q.tiles.map((y, j) => [i, j, x, y]));
        const [i, j] = pairs.find(([a, b, x, y]) => a !== b && (eq.op === '+' ? x + y : x - y) !== eq.result);
        await page.click('.fill-box[data-row="0"][data-col="0"]');
        await page.click(`.tile[data-tile="${i}"]`);
        await page.click('.fill-box[data-row="0"][data-col="1"]');
        await page.click(`.tile[data-tile="${j}"]`);
        await page.waitForSelector('.try-again');
        await page.waitForFunction(() => !document.querySelector('.fill-box.filled'));
      }
      for (let r = 0; r < q.equations.length; r++) {
        for (let c = 0; c < 2; c++) {
          if (!dragTested && r === 0 && c === 0) {
            // glisser-déposer au doigt d'une étiquette dans la première case
            dragTested = true;
            const from = await page.locator(`.tile[data-value="${q.equations[0].solution[0]}"]:not(.used)`).first().boundingBox();
            const to = await page.locator('.fill-box[data-row="0"][data-col="0"]').boundingBox();
            await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
            await page.mouse.down();
            await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
            await page.mouse.up();
            if ((await page.textContent('.fill-box[data-row="0"][data-col="0"]')) !== String(q.equations[0].solution[0])) {
              fail('glisser-déposer : l’étiquette n’est pas arrivée dans la case');
            }
            console.log('  ✔ calculs à trous : glisser-déposer au doigt');
            continue;
          }
          await page.click(`.fill-box[data-row="${r}"][data-col="${c}"]`);
          await page.click(`.tile[data-value="${q.equations[r].solution[c]}"]:not(.used)`);
        }
      }
      break;
    case 'build': {
      for (const [i, item] of q.stage.items.entries()) {
        const bags = q.stage.tens && i === 0 ? Math.floor(item.target / 10) : 0;
        for (let k = 0; k < bags; k++) await page.click('[data-add="10"]');
        for (let k = 0; k < item.target - 10 * bags; k++) await page.click(`[data-add="1"][data-fruit="${i}"]`);
      }
      if (wrongFirst) {
        await page.click('[data-add="1"][data-fruit="0"]');
        await page.click('.validate-btn');
        await page.waitForSelector('.try-again');
        await page.click('.basket-item[data-fruit="0"]');
      }
      await page.click('.validate-btn');
      break;
    }
    case 'maze': {
      // l'indice compte comme une aide : la question n'est plus « du premier coup » ; en se trompant,
      // le robot passe aussi par une impasse (marquée en rouge, une croix au bout)
      if (wrongFirst) await page.click('.maze-hint');
      const { cols, open, start, goal, items = [], solution } = q.stage;
      const neighbours = (c) => [c - cols, c + 1, c + cols, c - 1].filter((n) => n >= 0 && n < open.length && canMove(open, cols, c, n));
      const detour = wrongFirst ? deadEndDetour(solution, neighbours, new Set([start, goal, ...items])) : null;
      const route = detour ? detour.route : solution;
      for (const [k, cell] of route.entries()) {
        if (!k) continue;
        await page.click(`.maze-cell[data-cell="${cell}"]`);
        if (detour && cell === detour.deadEnd && k < detour.back) await checkDeadEnd(page, `.maze-cell.dead-end[data-cell="${cell}"]`, 'labyrinthe');
        if (detour && k === detour.back) await checkBackOnPath(page, '.maze-cell.dead', solution, 'labyrinthe');
      }
      break;
    }
    case 'roundmaze': {
      // labyrinthe rond : on glisse le doigt de case en case (centre de chaque case, d'après le dessin) ;
      // en se trompant, le robot passe aussi par une impasse
      if (wrongFirst) await page.click('.maze-hint');
      const { sectors, links, start, goal, items = [] } = q.stage;
      const detour = wrongFirst ? deadEndDetour(q.stage.solution, (c) => links[c], new Set([start, goal, ...items])) : null;
      const solution = detour ? detour.route : q.stage.solution;
      const box = await page.locator('.rmaze-svg').boundingBox();
      const V = sectors.length * 10 + 2; // comme dans main.js : centre et anneaux de 10, marge de 2
      const centre = (cell) => {
        let ring = 0;
        let first = 0;
        while (first + sectors[ring] <= cell) first += sectors[ring++];
        const a = 2 * Math.PI * ((cell - first + 0.5) / sectors[ring]);
        const rho = ring ? (ring + 0.5) * 10 : 0;
        return [box.x + ((rho * Math.sin(a) + V) / (2 * V)) * box.width, box.y + ((V - rho * Math.cos(a)) / (2 * V)) * box.height];
      };
      await page.mouse.move(...centre(solution[0]));
      await page.mouse.down();
      for (const [k, cell] of solution.entries()) {
        if (!k) continue;
        await page.mouse.move(...centre(cell), { steps: 2 });
        if (detour && cell === detour.deadEnd && k < detour.back) await checkDeadEnd(page, `.rmaze-dead text[data-cell="${cell}"]`, 'labyrinthe rond');
        if (detour && k === detour.back) await checkBackOnPath(page, '.rmaze-dead-dot', q.stage.solution, 'labyrinthe rond');
      }
      await page.mouse.up();
      break;
    }
    case 'path': {
      const { path, cells } = q.stage;
      if (wrongFirst) {
        await page.click(`.path-cell[data-cell="${cells.findIndex((_, i) => !path.includes(i))}"]`);
        await page.waitForSelector('.try-again');
      }
      for (const cell of path.slice(1)) await page.click(`.path-cell[data-cell="${cell}"]`);
      break;
    }
    case 'order': {
      const sorted = q.items.filter((it) => it.value !== null)
        .sort((a, b) => (q.order === 'desc' ? b.value - a.value : a.value - b.value));
      if (wrongFirst) {
        // une lettre piège s'il y en a, sinon un élément différent du premier attendu
        const wrong = q.items.find((it) => it.value === null)
          || sorted.find((it) => (q.byLabel ? it.label !== sorted[0].label : it !== sorted[0]));
        await page.click(wrong.value === null ? `.order-item[data-value="null"][data-label="${wrong.label}"]` : `.order-item[data-value="${wrong.value}"]`);
        await page.waitForSelector('.try-again');
      }
      for (const item of sorted) await page.click(`.order-item[data-value="${item.value}"]:not([disabled])`);
      break;
    }
    case 'pay': {
      if (wrongFirst) {
        await page.click('[data-pay="1"]');
        if (q.answer === 1) await page.click('[data-pay="1"]');
        await page.click('.pay .validate-btn');
        await page.waitForSelector('.try-again');
        while (await page.locator('.pay-coin').count()) await page.click('.pay-coin >> nth=0');
      }
      let rest = q.answer;
      for (const v of [...q.values].sort((a, b) => b - a)) {
        while (rest >= v) {
          await page.click(`[data-pay="${v}"]`);
          rest -= v;
        }
      }
      await page.click('.pay .validate-btn');
      break;
    }
    case 'symmetry': {
      if (wrongFirst) {
        await page.click('.sym-zone .validate-btn'); // rien de colorié : il manque des cases
        await page.waitForSelector('.try-again');
      }
      for (const cell of q.stage.solution) await page.click(`.sym-cell[data-cell="${cell}"]`);
      await page.click('.sym-zone .validate-btn');
      break;
    }
    case 'picross': {
      const { solution, given, cols } = q.stage;
      if (wrongFirst) {
        await page.click('.picross-zone .validate-btn'); // rien de colorié : il manque des cases
        await page.waitForSelector('.try-again');
      }
      // une ligne d'un seul geste (le doigt glisse sur les cases), le reste case par case
      const todo = solution.filter((c) => !given.includes(c));
      const run = todo.filter((c) => Math.floor(c / cols) === Math.floor(todo[0] / cols));
      const contiguous = run.every((c, k) => !k || c === run[k - 1] + 1);
      if (!wrongFirst && run.length >= 2 && contiguous) {
        const box = async (c) => {
          const r = await page.locator(`.pc-cell[data-cell="${c}"]`).boundingBox();
          return [r.x + r.width / 2, r.y + r.height / 2];
        };
        await page.mouse.move(...await box(run[0]));
        await page.mouse.down();
        await page.mouse.move(...await box(run.at(-1)), { steps: 3 * run.length });
        await page.mouse.up();
        const painted = await page.locator('.pc-cell.on').count();
        if (painted !== given.length + run.length) fail(`dessin caché : ${painted - given.length} cases coloriées d’un geste au lieu de ${run.length}`);
      }
      for (const cell of todo) {
        if (!(await page.locator(`.pc-cell[data-cell="${cell}"].on`).count())) await page.click(`.pc-cell[data-cell="${cell}"]`);
      }
      break;
    }
    case 'sudoku': {
      const { puzzle, solution } = q.stage;
      const empty = puzzle.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (wrongFirst) {
        await page.click(`.sudoku-cell[data-cell="${empty[0]}"]`);
        await page.click(`.sudoku-symbol[data-symbol="${(solution[empty[0]] + 1) % q.stage.size}"]`);
        await page.waitForSelector('.try-again');
      }
      for (const cell of empty) {
        await page.click(`.sudoku-cell[data-cell="${cell}"]`);
        await page.click(`.sudoku-symbol[data-symbol="${solution[cell]}"]`);
      }
      break;
    }
    case 'lasso': {
      if (!lassoTested) await testLasso(page, q);
      const needed = Math.floor(q.stage.count / q.stage.group);
      while ((await page.locator('.lasso-object.grouped').count()) < needed * q.stage.group) {
        await page.click('.lasso-object:not(.grouped):not(.picked) >> nth=0');
      }
      await page.waitForSelector('.lasso-zone .choice');
      if (wrongFirst) {
        const wrong = q.choices.find((c) => c.value !== q.answer);
        await page.click(`.choice[data-value="${wrong.value}"]`);
        await page.waitForSelector('.choice.wrong');
      }
      await page.click(`.choice[data-value="${q.answer}"]`);
      break;
    }
    case 'swap': {
      // l'aide place une pièce (elle compte comme une aide), puis on échange les pièces
      if (wrongFirst) await page.click('.pz-hint');
      for (;;) {
        const order = await page.$$eval('.pz-tile', (els) => els.map((el) => Number(el.dataset.piece)));
        const pos = order.findIndex((v, i) => v !== i);
        if (pos < 0) break;
        await page.click(`.pz-tile[data-pos="${pos}"]`);
        await page.click(`.pz-tile[data-pos="${order.indexOf(pos)}"]`);
      }
      break;
    }
    case 'memory': {
      const { cards } = q;
      const first = (pair) => cards.findIndex((c) => c.pair === pair);
      if (wrongFirst) {
        // beaucoup de cartes retournées pour rien : pas d'étoile du premier coup
        const other = cards.findIndex((c) => c.pair !== cards[0].pair);
        for (let k = 0; k <= cards.length; k++) {
          await page.click('.memory-card[data-card="0"]');
          await page.click(`.memory-card[data-card="${other}"]`);
          await page.waitForFunction(() => !document.querySelector('.memory-card.open:not(.found)'));
        }
      }
      for (const pair of new Set(cards.map((c) => c.pair))) {
        const a = first(pair);
        const b = cards.findIndex((c, i) => i !== a && c.pair === pair);
        await page.click(`.memory-card[data-card="${a}"]`);
        await page.click(`.memory-card[data-card="${b}"]`);
        await page.waitForSelector(`.memory-card[data-card="${b}"].found`);
      }
      break;
    }
    case 'colorby': {
      const { zones } = q.stage;
      if (wrongFirst) {
        await page.click(`.magic-color[data-color="${(zones[0].c + 1) % q.stage.legend.length}"]`);
        await page.locator('.magic-zone[data-zone="0"]').dispatchEvent('click');
        await page.waitForSelector('.try-again');
      }
      for (const [i, z] of zones.entries()) {
        await page.click(`.magic-color[data-color="${z.c}"]`);
        await page.locator(`.magic-zone[data-zone="${i}"]`).dispatchEvent('click');
      }
      break;
    }
    case 'map': {
      // la carte du monde : une autre zone d'abord (son nom s'affiche), puis la bonne
      const zone = (id) => page.locator(`.world-map [data-zone="${id}"] >> nth=0`);
      if (wrongFirst) {
        await zone(q.choices.find((c) => c.value !== q.answer).value).dispatchEvent('click');
        await page.waitForSelector('.try-again');
      }
      await zone(q.answer).dispatchEvent('click');
      break;
    }
    case 'body': {
      // le corps humain : une autre partie d'abord (son nom est dit), puis la bonne, ou les bonnes dans l'ordre
      const part = (id) => page.locator(`.body-drawing [data-zone="${id}"] >> nth=0`).dispatchEvent('click');
      const steps = q.sequence || [q.answer];
      if (wrongFirst) {
        await part(q.choices.find((c) => c.value !== steps[0]).value);
        await page.waitForSelector('.try-again');
      }
      for (const id of steps) await part(id);
      break;
    }
    case 'dots': {
      const centers = await page.$$eval('.dot .dot-point', (els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      }));
      if (wrongFirst) {
        await page.mouse.click(...centers[2]);
        await page.waitForSelector('.try-again');
      }
      // un seul trait au doigt, d'un point au suivant
      await page.mouse.move(...centers[0]);
      await page.mouse.down();
      for (const c of centers.slice(1)) await page.mouse.move(...c, { steps: 4 });
      await page.mouse.up();
      break;
    }
    case 'trace': {
      // l'aide (💡) compte comme une aide : la question n'est plus « du premier coup »
      if (wrongFirst) await page.click('.trace-hint');
      else if (!traceTested) await testTrace(page, q);
      // chaque trait, en passant par ses points, dans l'ordre et dans le bon sens
      for (const st of q.stage.strokes) await drag(page, await tracePoints(page, st));
      break;
    }
    case 'setclock': {
      if (wrongFirst) {
        // une mauvaise heure : un conseil ; une deuxième : l'heure attendue est montrée
        if (clockMinutes(await clockTime(page)) === clockMinutes(q.target)) await page.click('[data-shift="5"]');
        await page.click('.setclock-zone .validate-btn');
        await page.waitForSelector('.try-again');
        if (!(await page.textContent('.try-again')).includes('aiguille')) fail('régler l’horloge : pas de conseil après une erreur');
        await page.click('.setclock-zone .validate-btn');
        await page.waitForSelector('.setclock-dial.show-hint');
        if (!(await page.textContent('.try-again')).includes(q.answer)) fail(`régler l’horloge : l’heure attendue (${q.answer}) n’est pas montrée`);
      } else if (!clockDragTested) {
        await testClockDrag(page);
      }
      await setClockWithButtons(page, q.target);
      await page.click('.setclock-zone .validate-btn');
      break;
    }
    case 'numberline': {
      // la droite numérique : toucher la droite à l'endroit du nombre (la flèche se cale sur la graduation)
      const touch = async (v) => {
        const box = await page.locator('.stage-nl .nl-svg').boundingBox();
        await page.mouse.click(box.x + (lineX(q.stage, v) / NL.width) * box.width, box.y + box.height * 0.6);
      };
      const placed = async () => Number(await page.getAttribute('.nl-place', 'data-value'));
      if (wrongFirst) {
        // trop loin (au-delà de l'écart accepté) : un conseil, puis encore : les pointillés
        const off = (q.tolerance || 0) + q.stage.snap;
        await touch(q.target + off <= q.stage.max ? q.target + off : q.target - off);
        await page.click('.numberline-zone .validate-btn');
        await page.waitForSelector('.try-again');
        if (!(await page.textContent('.try-again')).includes('C’est')) fail('droite numérique : pas de conseil après une erreur');
        await page.click('.numberline-zone .validate-btn');
        await page.waitForSelector('.nl-place.show-hint');
      } else if (!numberLineButtonsTested) {
        // les boutons ◀ ▶ déplacent la flèche d'une graduation
        numberLineButtonsTested = true;
        await touch(q.stage.min);
        await page.click('[data-move="1"]');
        if ((await placed()) !== q.stage.min + q.stage.snap) fail(`droite numérique : ▶ mène à ${await placed()}`);
      }
      await touch(q.target);
      if (Math.abs((await placed()) - q.target) > (q.tolerance || 0)) fail(`droite numérique : flèche sur ${await placed()} au lieu de ${q.target}`);
      await page.click('.numberline-zone .validate-btn');
      break;
    }
    case 'shade': {
      // colorier : une part de trop d'abord, puis exactement le bon nombre de parts
      const part = (i) => page.locator(`.fraction-shade [data-part="${i}"]`).dispatchEvent('click');
      if (wrongFirst) {
        for (let i = 0; i <= q.target; i++) await part(i);
        await page.click('.shade-zone .validate-btn');
        await page.waitForSelector('.try-again');
        await part(q.target);
      } else {
        for (let i = 0; i < q.target; i++) await part(i);
      }
      const count = Number(await page.getAttribute('.fraction-shade', 'data-count'));
      if (count !== q.target) fail(`fractions : ${count} parts coloriées au lieu de ${q.target}`);
      await page.click('.shade-zone .validate-btn');
      break;
    }
    case 'share': {
      // le partage : toucher les enfants (ou le paquet ouvert), puis dire combien il en reste / de paquets
      const { total, groups, size } = q.stage;
      const plate = (i) => `.share-plate[data-plate="${i}"]`;
      const inPlate = (i) => page.locator(`${plate(i)} .share-item`).count();
      if (size) {
        for (let k = 0; k < Math.floor(total / size) * size; k++) await page.click('.share-bag.open');
      } else {
        const per = Math.floor(total / groups);
        if (wrongFirst) {
          // un de trop pour le premier enfant : les parts ne sont pas égales
          for (let k = 0; k <= per; k++) await page.click(plate(0));
          for (let i = 1; i < groups; i++) for (let k = 0; k < per && (await page.locator('.share-object').count()); k++) await page.click(plate(i));
          await page.waitForSelector('.try-again');
          await page.click(`${plate(0)} .share-back`); // on le reprend (la flèche)
        }
        for (let i = 0; i < groups; i++) while ((await inPlate(i)) < per) await page.click(plate(i));
      }
      if (q.ask) {
        await page.waitForSelector('.share-zone .choice');
        if (wrongFirst && size) {
          await page.click(`.choice[data-value="${q.choices.find((c) => c.value !== q.answer).value}"]`);
          await page.waitForSelector('.choice.wrong');
        }
        await page.click(`.choice[data-value="${q.answer}"]`);
      }
      break;
    }
    case 'column': {
      // l'opération posée : chaque chiffre du résultat et chaque retenue, de droite à gauche
      const key = (d) => page.click(`.column-zone .key[data-digit="${d}"]`);
      if (wrongFirst) {
        await key((q.stage.steps[0].digit + 1) % 10);
        await page.waitForSelector('.try-again');
      }
      for (const step of q.stage.steps) {
        if (!(await page.locator(`.column-sum [data-cell="${step.kind === 'carry' ? 'c' : 'r'}${step.col}"].active`).count())) {
          fail(`opération posée : la case ${step.kind} ${step.col} n’est pas la case active`);
        }
        await key(step.digit);
      }
      break;
    }
    default:
      if (wrongFirst) {
        const wrong = q.choices.find((c) => c.value !== q.answer);
        await page.click(`.choice[data-value="${wrong.value}"]`);
        await page.waitForSelector('.choice.wrong');
      }
      await page.click(`.choice[data-value="${q.answer}"]`);
  }
}

// ---------------------------------------------------------------- Défi chrono

/** Le record enregistré sur le profil pour ce jeu : { niveau: secondes }. */
async function savedRecords(page, gameId) {
  return page.evaluate(([key, id]) => JSON.parse(localStorage.getItem(key)).profiles['alice'].records?.[id] || {}, [STORAGE_KEY, gameId]);
}

/** Pendant la partie : 10 points de progression, le chronomètre (mm:ss) dans le badge en haut à droite. */
async function checkChronoBadge(page, game, i) {
  const steps = await page.locator('.progress .step').count();
  if (steps !== game.questions) fail(`${game.id} : ${steps} questions au lieu de ${game.questions}`);
  const shown = (await page.textContent('.level-badge .chrono-clock')).trim();
  if (!/^⏱ \d{2}:\d{2}$/.test(shown)) fail(`${game.id} : chronomètre « ${shown} »`);
  if (i > 0 && shown === '⏱ 00:00') fail(`${game.id} : le chronomètre ne tourne pas`);
}

/** À la fin : le temps (mm:ss), le record du niveau (battu ou non), et ce qui est enregistré. */
async function checkChronoResults(page, game, { level = null, record = null } = {}) {
  const time = (await page.textContent('.chrono-time b')).trim();
  if (!/^\d{2}:\d{2}$/.test(time)) fail(`${game.id} : temps affiché « ${time} »`);
  const line = (await page.textContent('.chrono-record')).replace(/\s+/g, ' ');
  const saved = await savedRecords(page, game.id);
  if (record === null) {
    // premier défi : c'est un record, enregistré en secondes pour le niveau joué
    if (!line.includes('Nouveau record')) fail(`${game.id} : « Nouveau record » absent (${line})`);
    const levels = Object.keys(saved);
    if (levels.length !== 1 || formatChrono(saved[levels[0]]) !== time) fail(`${game.id} : record enregistré ${JSON.stringify(saved)} pour un temps de ${time}`);
    return Number(levels[0]);
  }
  // record imbattable : il est affiché et conservé
  if (line.includes('Nouveau') || !line.includes(`Ton record : ${formatChrono(record)}`)) fail(`${game.id} : record non conservé (${line})`);
  if (saved[level] !== record) fail(`${game.id} : record ${saved[level]} au lieu de ${record}`);
  return level;
}

/**
 * L'histoire à enregistrer pour le test : celle que le jeu tire le plus souvent aujourd'hui
 * (une histoire de la saison, seule de sa saison à son niveau, sort une fois sur deux).
 */
function storyToRecord() {
  const season = seasonOf(new Date()).id;
  const odds = (story) => {
    if (story.season && story.season !== season) return 0;
    const same = STORY_DATA.filter((s) => s.level === story.level);
    const seasonal = same.filter((s) => s.season === season);
    const common = same.filter((s) => !s.season);
    if (story.season) return (common.length ? 0.5 : 1) / seasonal.length;
    return (seasonal.length ? 0.5 : 1) / common.length;
  };
  return [...STORY_DATA].sort((a, b) => odds(b) - odds(a))[0];
}

/**
 * Histoires lues par un parent : Espace parents → Réglages → Vos voix → enregistrer une histoire
 * au micro (factice) → la garder ; puis, dans le jeu « Histoires », c'est l'enregistrement qui est
 * joué (élément audio, source blob:), les phrases s'allument, et la question est posée ensuite.
 */
async function checkRecordings(page) {
  const story = storyToRecord();
  await openVoices(page);
  if ((await page.locator('.voice-story').count()) !== STORY_DATA.length) fail('voix : toutes les histoires ne sont pas listées');
  if (!(await page.textContent('.voices-intro')).includes('restent sur cet appareil')) fail('voix : il manque le rappel « restent sur cet appareil »');
  await page.click(`[data-record="${story.id}"]`);
  await page.waitForSelector('[data-rec-start]');
  if (!(await page.textContent('.record-text')).replace(/\s+/g, ' ').includes(story.sentences[0].split(' ')[0])) fail('voix : le texte de l’histoire n’est pas affiché');
  // micro refusé une fois : un message clair, rien ne casse, et on peut réessayer
  await page.evaluate(() => {
    const devices = navigator.mediaDevices;
    const real = devices.getUserMedia.bind(devices);
    devices.getUserMedia = () => {
      devices.getUserMedia = real;
      return Promise.reject(new DOMException('Permission refusée', 'NotAllowedError'));
    };
  });
  await page.click('[data-rec-start]');
  await page.waitForSelector('.record-status.problem');
  if (!(await page.textContent('.record-status')).includes('micro est refusé')) fail('voix : pas de message clair quand le micro est refusé');
  await page.click('[data-rec-start]'); // « Réessayer »
  await page.waitForSelector('[data-rec-stop]');
  await page.waitForTimeout(1500);
  await page.click('[data-rec-stop]');
  await page.waitForSelector('[data-rec-keep]', { timeout: 5000 });
  if (!(await page.locator('[data-rec-listen]').count()) || !(await page.locator('[data-rec-redo]').count())) fail('voix : Écouter et Recommencer absents');
  await page.click('[data-rec-listen]');
  await page.waitForFunction(() => document.querySelector('.record-screen audio.story-audio')?.getAttribute('src')?.startsWith('blob:'), null, { timeout: 5000 });
  await page.click('[data-rec-keep]');
  await page.waitForSelector(`[data-story="${story.id}"][data-recorded]`);
  if (!(await page.textContent(`[data-story="${story.id}"]`)).includes('Enregistrée')) fail('voix : l’histoire n’apparaît pas comme enregistrée');
  if (!(await page.locator(`[data-listen="${story.id}"]`).count()) || !(await page.locator(`[data-delete="${story.id}"]`).count())) fail('voix : Écouter et Supprimer absents');
  const saved = await page.evaluate(async (id) => {
    const record = await (await import('./js/recordings.js')).get(id);
    return record && { duration: record.duration, size: record.size, mime: record.mime };
  }, story.id);
  if (!saved || !(saved.duration >= 1 && saved.duration <= 3) || !saved.size) fail(`voix : enregistrement inattendu ${JSON.stringify(saved)}`);
  console.log(`✔ voix des parents : « ${story.title} » enregistrée au micro (${saved.duration.toFixed(1)} s, ${saved.mime}), gardée sur l’appareil`);

  // dans le jeu : la voix enregistrée remplace la voix de synthèse pour l'histoire
  // (les phrases allumées sont relevées dès le chargement : une phrase courte ne reste allumée qu'un instant)
  await page.addInitScript(() => {
    window.__lit = [];
    new MutationObserver((records) => {
      for (const { target } of records) {
        if (target.classList?.contains('k-sentence') && target.classList.contains('on')) window.__lit.push(Number(target.dataset.s));
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await setStore(page, `store.profiles['alice'].grade = '${gradeFor('histoires', story.level)}'; store.profiles['alice'].games.histoires = { level: ${story.level} };`);
  let q = null;
  for (let tries = 0; tries < 40 && q?.stage.storyId !== story.id; tries++) {
    await openGame(page, findGame('histoires'));
    await page.waitForSelector('.choices');
    q = await page.evaluate(() => globalThis.__lc.question);
  }
  if (q.stage.storyId !== story.id) fail(`voix : l’histoire « ${story.title} » n’a pas été tirée en 40 essais`);
  await page.waitForSelector('.stage-karaoke audio.story-audio[src^="blob:"]', { state: 'attached', timeout: 5000 })
    .catch(() => fail('voix : l’enregistrement n’est pas joué dans le jeu'));
  await page.waitForFunction((text) => (globalThis.__spoken || []).includes(text), q.instruction[0], { timeout: 15000 })
    .catch(() => fail('voix : la question n’est pas posée après l’enregistrement'));
  const spoken = await page.evaluate(() => globalThis.__spoken);
  if (spoken.some((text) => story.sentences.includes(text))) fail('voix : l’histoire a aussi été lue par la voix de synthèse');
  // les phrases se sont allumées une à une, dans l'ordre, pendant la lecture ; plus rien ensuite
  const order = await page.evaluate(() => globalThis.__lit.filter((s, i, all) => s !== all[i - 1]));
  if (order.join() !== story.sentences.map((_, i) => i).join()) fail(`voix : phrases allumées ${order.join(', ') || 'jamais'} au lieu d’une à une`);
  if (await page.locator('.k-sentence.on').count()) fail('voix : une phrase reste allumée après la lecture');
  // 🔊 Relire l'histoire : l'enregistrement est rejoué
  await page.click('.karaoke-replay');
  await page.waitForFunction(() => {
    const audio = document.querySelector('.stage-karaoke audio.story-audio');
    return audio && !audio.paused && audio.getAttribute('src').startsWith('blob:');
  }, null, { timeout: 5000 }).catch(() => fail('voix : « Relire l’histoire » ne rejoue pas l’enregistrement'));
  console.log('✔ voix des parents : dans « Histoires », l’enregistrement est joué, les phrases s’allument, puis la question est posée');

  // 🗑 Supprimer : l'histoire revient à la voix de synthèse
  if (!page.listenerCount('dialog')) page.once('dialog', (dialog) => dialog.accept());
  await openVoices(page);
  await page.click(`[data-delete="${story.id}"]`);
  await page.waitForSelector(`[data-story="${story.id}"]:not([data-recorded])`);
  if (await page.locator('.voice-story[data-recorded]').count()) fail('voix : l’enregistrement supprimé est toujours là');
  console.log('✔ voix des parents : enregistrement supprimé');
}

// ---------------------------------------------------------------- Lire à voix haute

/**
 * Lire à voix haute (fluence), sur un onglet à part dont l'horloge est factice (la minute passe d'un
 * coup) : la consigne pour l'adulte, puis la lecture ; le robot touche des mots ratés (barrés en rouge),
 * puis, la minute écoulée, le dernier mot lu ; le score (mots correctement lus par minute) est affiché
 * et gardé sur le profil. Ensuite une lecture « sans chrono » (accessibilité), lue en entier, et le
 * suivi des parents. Renvoie les étoiles de la seconde lecture (la première en donne 2, comme les autres jeux).
 */
async function checkFluence(context, game) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${game.id} : ${e.message}`));
  await page.clock.install();
  const said = () => page.evaluate(() => globalThis.__spoken || []);
  const plain = (t) => t.replace(/[  ]/g, ' ').replace(/‑/g, '-').replace(/\s+/g, ' ').trim();
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles['alice'], STORAGE_KEY);
  await page.goto(BASE);
  await setStore(page, `store.profiles['alice'].games['${game.id}'] = { level: 3 };`);
  await openGame(page, game);
  await page.waitForSelector('.fluence-zone[data-phase="brief"] .fl-start');
  const q = await page.evaluate(() => globalThis.__lc.question);
  const tokens = q.stage.tokens;
  const shown = plain(await page.textContent('.instruction .bubble'));
  if (shown !== plain(q.text)) fail(`${game.id} : bulle « ${shown} » au lieu de « ${q.text} »`);
  const brief = plain(await page.textContent('.fl-brief'));
  if (!brief.includes('Asseyez-vous à côté de l’enfant') || !brief.includes('1 minute')) fail(`${game.id} : consigne pour l'adulte « ${brief} »`);
  if (await page.locator('.fl-sheet').isVisible()) fail(`${game.id} : les mots sont visibles avant le départ`);
  await page.waitForFunction((text) => (globalThis.__spoken || []).includes(text), q.instruction[0], { timeout: 5000 })
    .catch(() => fail(`${game.id} : la consigne n'est pas dite`));
  await page.click('.fl-start');
  await page.waitForSelector('.fluence-zone[data-phase="read"] .fl-clock');
  if (!(await said()).includes('À toi, Alice !')) fail(`${game.id} : « À toi, Alice ! » n'est pas dit au départ`);
  const clockAt = async () => (await page.textContent('.fl-clock')).trim();
  if (await clockAt() !== '⏱ 01:00') fail(`${game.id} : chronomètre « ${await clockAt()} » au départ`);
  await page.clock.fastForward(20000);
  await page.waitForFunction(() => document.querySelector('.fl-clock')?.textContent.trim() === '⏱ 00:40', null, { timeout: 5000 })
    .catch(async () => fail(`${game.id} : chronomètre « ${await clockAt()} » après 20 secondes`));
  // trois mots ratés, dont un touché une seconde fois (annulé)
  for (const i of [1, 3, 5, 5]) await page.click(`.fl-word[data-word="${i}"]`);
  for (const [i, on] of [[1, true], [3, true], [5, false], [0, false]]) {
    const state = await page.$eval(`.fl-word[data-word="${i}"]`, (el) => ({
      missed: el.classList.contains('missed'), pressed: el.getAttribute('aria-pressed'),
      line: getComputedStyle(el).textDecorationLine, color: getComputedStyle(el).color,
    }));
    if (state.missed !== on || state.pressed !== String(on)) fail(`${game.id} : mot ${i} ${on ? 'non marqué raté' : 'marqué raté'} (${JSON.stringify(state)})`);
    if (on && (!state.line.includes('line-through') || state.color !== 'rgb(179, 38, 30)')) fail(`${game.id} : un mot raté doit être barré ET rouge (${JSON.stringify(state)})`);
  }
  // la minute est écoulée : « C'est fini ! », et l'adulte touche le dernier mot lu
  await page.clock.fastForward(41000);
  await page.waitForSelector('.fluence-zone[data-phase="last"]', { timeout: 5000 }).catch(() => fail(`${game.id} : la lecture ne s'arrête pas après une minute`));
  await page.waitForFunction(() => (globalThis.__spoken || []).includes('C’est fini !'), null, { timeout: 5000 })
    .catch(() => fail(`${game.id} : « C’est fini ! » n'est pas dit`));
  if (!(await page.locator('.fl-ok').isDisabled())) fail(`${game.id} : « Valider » avant d'avoir touché le dernier mot lu`);
  await page.click('.fl-word[data-word="9"]');
  if (!(await page.locator('.fl-word[data-word="9"].last').count()) || !(await page.locator('.fl-word[data-word="10"].unread').count())) fail(`${game.id} : dernier mot lu non marqué`);
  await page.click('.fl-ok');
  await page.waitForSelector('.results');
  await assertNoJunk(page, `${game.id} résultats`);
  const result = plain(await page.textContent('.fluence-result'));
  if (!result.includes('8 mots bien lus en 1 minute') || !result.includes('10 lus, 2 ratés') || !result.includes('environ 50 mots par minute en fin de CP')) {
    fail(`${game.id} : résultat « ${result} »`);
  }
  let stars = await page.locator('.big-star.on').count();
  if (stars !== 2) fail(`${game.id} : ${stars} étoiles au lieu de 2 (8 mots bien lus sur 10)`);
  const first = (await saved()).fluence?.at(-1);
  if (!first || first.read !== 10 || first.errors !== 2 || first.correct !== 8 || first.mclm !== 8 || first.seconds !== 60 || first.timed !== true || first.level !== 3) {
    fail(`${game.id} : lecture enregistrée ${JSON.stringify(first)}`);
  }
  // Estelle n'a lu aucun mot de la feuille (c'est l'enfant qui lit)
  const readAloud = (await said()).filter((t) => tokens.includes(t));
  if (readAloud.length) fail(`${game.id} : Estelle a lu des mots de la feuille (${readAloud.join(', ')})`);
  console.log(`  ✔ ${game.id} : consigne pour l'adulte, minute chronométrée, mots ratés barrés en rouge, dernier mot lu → 8 mots bien lus, gardé sur le profil`);

  // sans chrono (accessibilité) : lecture libre, le temps est donné à la fin ; tout lu sans erreur
  await setStore(page, "store.profiles['alice'].a11y = { noTimer: true };");
  await openGame(page, game);
  await page.waitForSelector('.fl-start');
  if (!plain(await page.textContent('.fl-brief')).includes('à son rythme')) fail(`${game.id} sans chrono : consigne pour l'adulte`);
  await page.click('.fl-start');
  await page.waitForSelector('.fluence-zone[data-phase="read"]');
  if (await page.locator('.fl-clock').count()) fail(`${game.id} sans chrono : le chronomètre est affiché`);
  const total = (await page.evaluate(() => globalThis.__lc.question)).stage.tokens.length;
  await page.clock.fastForward(30000);
  await page.click('.fl-all');
  await page.waitForSelector('.results');
  const free = plain(await page.textContent('.fluence-result'));
  if (!free.includes(`${total * 2} mots bien lus par minute`) || !free.includes('temps de lecture : 30 s')) fail(`${game.id} sans chrono : résultat « ${free} »`);
  stars = await page.locator('.big-star.on').count();
  if (stars !== 3) fail(`${game.id} sans chrono : ${stars} étoiles au lieu de 3 (tout lu sans erreur)`);
  const kid = await saved();
  if (kid.fluence.length !== 2 || kid.fluence[1].timed !== false || kid.games[game.id].level !== 4) {
    fail(`${game.id} sans chrono : ${JSON.stringify(kid.fluence)}, niveau ${kid.games[game.id].level}`);
  }
  await setStore(page, "delete store.profiles['alice'].a11y;");
  console.log(`  ✔ ${game.id} sans chrono : pas de chronomètre, tout lu en 30 s → ${total * 2} mots par minute, niveau suivant`);

  // suivi des parents : dernier et meilleur score, la semaine avec sa valeur écrite
  await openParents(page);
  const card = plain(await page.textContent('.fluence-card'));
  if (!card.includes(`Dernier score${total * 2} / min`) || !card.includes(`Meilleur score${total * 2} / min`) || !card.includes("2 lectures · dernière lecture : aujourd'hui")) fail(`${game.id} : suivi « ${card} »`);
  if ((await page.locator('.fluence-card .fl-week').count()) !== 1 || (await page.textContent('.fluence-card .fl-week-value')).trim() !== String(total * 2)) {
    fail(`${game.id} : évolution par semaine absente du suivi`);
  }
  console.log(`  ✔ ${game.id} : suivi des parents (dernier score, meilleur score, la semaine)`);
  await page.close();
  return stars;
}

// ---------------------------------------------------------------- Parcours complet (iPhone 13)

async function scenario() {

const context = await newContext({ width: 390, height: 844 });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(e.message));
// un son de la voix naturelle pas encore téléchargé (mode avion) : la voix de l'appareil prend le relais
const voiceClip = (m) => /\/voix\/(fr|en)\/[0-9a-f]+\.mp3$/.test(m.location()?.url || '');
page.on('console', (m) => m.type() === 'error' && !voiceClip(m) && errors.push(m.text()));
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

// premier lancement : la famille crée les profils (prénom, dessin, classe). Les en-têtes de sécurité
// (app/_headers, comme sur Cloudflare Pages) sont servis : pas dans le cadre d'un autre site, micro seulement
const firstLoad = await page.goto(BASE);
const securityHeaders = firstLoad.headers();
if (securityHeaders['x-frame-options'] !== 'DENY' || !/frame-ancestors 'none'/.test(securityHeaders['content-security-policy'] || '')
  || !/microphone=\(self\)/.test(securityHeaders['permissions-policy'] || '')) fail('en-têtes de sécurité absents (app/_headers)');
await page.waitForSelector('.welcome');
await shot('00-bienvenue');
await page.click('.child-submit');
await page.waitForSelector('.form-error:not(:empty)'); // prénom obligatoire
await page.fill('[data-field="name"]', 'Alice');
await page.click('[data-look="fille"]');
await page.click('[data-grade="CP"]');
if ((await page.textContent('.look-option.on svg text')) !== 'Alice') fail('le prénom n’est pas écrit sur le tee-shirt');
await page.click('.child-submit');
await page.click('.add-another');
await page.fill('[data-field="name"]', 'Lucas');
await page.click('[data-look="garcon"]');
await page.click('[data-grade="MS"]');
await page.click('.child-submit');
await page.click('.start-btn');
await page.waitForSelector('.profiles');
if ((await page.locator('.profile-card').count()) !== 2) fail('il faut deux profils après la création');
if (!(await page.locator('[data-profile="alice"]').count()) || !(await page.locator('[data-profile="lucas"]').count())) fail('identifiants de profil inattendus');
if ((await page.locator('.parent-btn').count()) !== 1) fail('un seul bouton pour les parents');
console.log('✔ premier lancement : profils créés (prénom, dessin, classe)');
await setStore(page, 'store.settings = { sessionLength: 5 };');
await page.reload();
await shot('01-qui-joue');
// inviter à installer l'icône : visible dans le navigateur, « Plus tard » le cache (et c'est retenu)
if (!(await page.locator('[data-install-hint]').count())) fail('installer l’icône : l’invitation est absente');
if (!(await page.textContent('[data-install-hint]')).includes('7 jours') && (await page.evaluate(() => /iPhone|iPad/.test(navigator.userAgent)))) fail('installer l’icône : explication des 7 jours absente');
await page.click('[data-install-later]');
await page.reload();
await page.waitForSelector('.profiles');
if (await page.locator('[data-install-hint]').count()) fail('installer l’icône : « Plus tard » n’est pas retenu');
console.log('✔ invitation à installer l’icône (masquée avec « Plus tard »)');
await page.click('[data-profile="alice"]');
await page.waitForSelector('.home');
if (!(await page.textContent('.home-title')).replace('\u2011', '-').includes('Alice')) fail('prénom absent de l’accueil');
await shot('02-accueil');

const bubbleText = (t) => t.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2011/g, '-').replace(/\s+/g, ' ').trim();

// la boîte à outils : la liste de la classe, le cadre de dix manipulé, un défi raté puis réussi
{
  await page.click('[data-domain="outils"]');
  await page.waitForSelector('.screen.outils');
  const ids = await page.$$eval('[data-outil]', (els) => els.map((e) => e.dataset.outil));
  const attendus = OUTILS.filter((o) => o.classes.includes('CP')).map((o) => o.id);
  if ([...ids].sort().join() !== [...attendus].sort().join()) fail(`outils du CP : ${ids.join(', ')} au lieu de ${attendus.join(', ')}`);
  await shot('60-outils');
  await page.click('[data-outil="cadre-dix"]');
  await page.waitForSelector('.screen.outil .cadre');
  // trois jetons rouges, un jaune ; un jeton touché s'enlève
  for (const i of [0, 1, 2]) await page.click(`[data-case="${i}"]`);
  await page.click('[data-couleur="jaune"]');
  await page.click('[data-case="3"]');
  await page.click('[data-case="2"]');
  if ((await page.getAttribute('[data-case="3"]', 'aria-label')) !== 'Case 4 : jeton jaune') fail('cadre de dix : le jeton jaune n’est pas posé');
  if ((await page.getAttribute('[data-case="2"]', 'aria-label')) !== 'Case 3 : vide') fail('cadre de dix : le jeton touché n’est pas enlevé');
  await page.click('[data-voir-nombre]');
  if ((await page.textContent('.outil-nombre')).trim() !== '2 + 1 = 3') fail(`cadre de dix : « ${await page.textContent('.outil-nombre')} » au lieu de « 2 + 1 = 3 »`);
  await shot('61-cadre-dix');
  // un défi : la consigne écrite et dite, le nombre caché, un indice sur le cadre vide
  await page.click('[data-defi]');
  const { defi } = await page.evaluate(() => globalThis.__lc);
  const cadre = trouverOutil('cadre-dix');
  if (bubbleText(await page.textContent('.outil-consigne')) !== bubbleText(defi.consigne)) fail('défi : la consigne n’est pas écrite');
  await page.waitForFunction((c) => (globalThis.__spoken || []).some((t) => t.includes(c.slice(0, 12))), defi.consigne, { timeout: 15000 })
    .catch(() => fail('défi : la consigne n’est pas dite'));
  if (await page.locator('.outil-nombre:visible').count()) fail('défi : le nombre reste affiché');
  await page.click('[data-verifier]');
  const indice = bubbleText(await page.textContent('.outil-retour'));
  if (!cadre.indices.map(bubbleText).includes(indice)) fail(`défi : indice inattendu « ${indice} »`);
  // la réponse : des rouges, puis des jaunes
  const etat = cadre.solution(defi);
  await page.click('[data-couleur="rouge"]');
  for (let i = 0; i < etat.rouge; i++) await page.click(`[data-case="${i}"]`);
  await page.click('[data-couleur="jaune"]');
  for (let i = etat.rouge; i < etat.total; i++) await page.click(`[data-case="${i}"]`);
  await page.click('[data-verifier]');
  await page.waitForSelector('.outil-retour.bien');
  await shot('62-cadre-dix-defi');
  // un autre défi, puis « Arrêter » : l'outil redevient libre
  await page.click('[data-defi]');
  await page.click('[data-arreter]');
  if (await page.locator('.outil-defi:not([hidden])').count()) fail('défi : « Arrêter » ne cache pas la consigne');
  if (!(await page.locator('[data-defi]').count())) fail('défi : plus de bouton « Un défi » après « Arrêter »');
  await goProfile(page);
  console.log('✔ boîte à outils (liste du CP, cadre de dix, défi raté puis réussi, arrêter)');
}

const shotsWanted = {
  compter: '10-compter', 'vite-vu': '11-vite-vu', panier: '12-panier', dizaines: '13-dizaines', ecoute: '18-anglais',
  patates: '20-patates', labyrinthe: '21-labyrinthe', 'chemin-nombres': '22-chemin', ranger: '23-ranger',
  problemes: '24-probleme', heure: '25-heure', 'petits-textes': '26-texte', 'ou-est': '27-where', intrus: '28-intrus',
  ombres: '29-ombres', 'epelle-anglais': '30-epelle', relier: '31-relier', trous: '32-trous',
  sudoku: '33-sudoku', 'relie-calculs': '34-relie-calculs', symetrie: '36-symetrie', cubes: '37-cubes',
  'animaux-monde': '38-animaux', saisons: '39-saisons', pays: '40-pays', histoires: '44-histoire', monnaie: '45-monnaie',
  mesures: '46-mesures', calendrier: '47-calendrier', tangram: '48-tangram', reproduire: '49-reproduire', 'parle-anglais': '50-parle',
};
let extraStars = 0; // étoiles gagnées en plus des 2 étoiles par jeu (deuxième défi chrono)
for (const game of GAMES.filter((g) => !PLAY || PLAY.includes(g.id))) {
  const grade = gradeFor(game.id);
  await setStore(page, `store.profiles['alice'].grade = '${grade}';`);
  if (game.adult) {
    // lire à voix haute : un adulte écoute et touche les mots ratés (onglet à part, horloge factice)
    extraStars += await checkFluence(context, game);
    console.log(`✔ ${game.id} (${grade}) : deux lectures complètes`);
    continue;
  }
  if (game.id === 'calcul') {
    await goProfile(page);
    await page.click('[data-domain="maths"]');
    await shot('03-maths');
    await page.click('[data-game="calcul"]');
    await page.waitForSelector('.palier-grid');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('04-paliers');
    await page.click('.palier-tile.recommended', { force: true });
  } else {
    await openGame(page, game);
  }
  const briefed = new Set();
  // une partie de 5 questions (réglage) avec une erreur : 2 étoiles ; le défi chrono a toujours
  // 10 questions : deux erreurs pour garder 2 étoiles (8 sur 10)
  const count = game.questions || 5;
  const wrongAt = game.questions ? [1, 6] : [1];
  for (let i = 0; i < count; i++) {
    const zone = await page.waitForSelector('.choices:not(.answered)');
    const q = await page.evaluate(() => globalThis.__lc.question);
    // consigne complète la première fois, puis la consigne courte
    const briefKey = q.short && (q.short.key ?? q.short.text);
    const expectedText = q.short && briefed.has(briefKey) ? q.short.text : q.text;
    if (q.short) briefed.add(briefKey);
    const shown = bubbleText(await page.textContent('.instruction .bubble'));
    if (shown !== bubbleText(expectedText)) fail(`${game.id} question ${i + 1} : bulle « ${shown} » au lieu de « ${expectedText} »`);
    if (i === 0 && shotsWanted[game.id]) await shot(shotsWanted[game.id]);
    if (game.id === 'calcul' && i === 0) await shot('14-calcul');
    if (game.id === 'calcul' && i === 1) await shot('15-relie');
    if (game.id === 'calcul' && i === 3) await shot('16-complete');
    if (!(await page.locator('.guide-btn .avatar-alice').count())) fail(`${game.id} : la question n’est pas posée par Alice`);
    if (game.timed && (i === 0 || i === count - 1)) await checkChronoBadge(page, game, i);
    await answer(page, q, wrongAt.includes(i));
    await assertNoJunk(page, `${game.id} question ${i + 1}`);
    await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
  }
  await page.waitForSelector('.results');
  await assertNoJunk(page, `${game.id} résultats`);
  if ((await page.locator('.results .bar-actions [data-toggle-voice]').count()) !== 1) fail(`${game.id} : pas de bouton pour la voix sur les résultats`);
  const stars = await page.locator('.big-star.on').count();
  if (stars !== 2) fail(`${game.id} : ${stars} étoiles au lieu de 2 (${count - wrongAt.length} bonnes sur ${count})`);
  if (game.timed) {
    const level = await checkChronoResults(page, game);
    await shot('51-chrono');
    // deuxième défi avec un record imbattable (1 seconde) : il n'est pas battu, il est conservé
    await setStore(page, `const kid = store.profiles['alice']; kid.records = { '${game.id}': { ${level}: 1 } };
      kid.games['${game.id}'] = { ...kid.games['${game.id}'], level: ${level} };`);
    await openGame(page, game);
    for (let i = 0; i < count; i++) {
      const zone = await page.waitForSelector('.choices:not(.answered)');
      await answer(page, await page.evaluate(() => globalThis.__lc.question), wrongAt.includes(i));
      await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
    }
    await page.waitForSelector('.results');
    await checkChronoResults(page, game, { level, record: 1 });
    extraStars += await page.locator('.big-star.on').count();
    console.log(`  ✔ ${game.id} : 10 questions, chronomètre, temps et record (battu, puis conservé)`);
  }
  if (game.id === 'calcul') {
    await page.waitForTimeout(2500);
    await shot('17-resultats');
  }
  console.log(`✔ ${game.id} (${grade}) : partie complète, ${stars} étoiles`);
}
// le panier à plusieurs fruits (liste de courses) : un fruit pas encore posé n'écrit rien (« null »
// s'affichait à sa place, 1.22.3)
if (!PLAY || PLAY.includes('panier')) {
  await setStore(page, "store.profiles['alice'].grade = 'CP'; store.profiles['alice'].games.panier = { level: 4 };");
  await openGame(page, findGame('panier'));
  await page.waitForSelector('.build-buttons');
  await assertNoJunk(page, 'panier à 3 fruits, vide');
  await page.click('.add-btn[data-fruit="0"]');
  await page.click('.add-btn[data-fruit="1"]');
  await assertNoJunk(page, 'panier à 3 fruits, deux fruits posés');
  if ((await page.locator('.basket .basket-singles').count()) !== 2) fail('panier à 3 fruits : deux sortes de fruits posées attendues');
  console.log('✔ panier à 3 fruits : rien d’écrit pour le fruit pas encore posé');
}
if (deadEndsSeen.size) console.log(`✔ impasses : branche fausse marquée, croix et « Impasse ! Reviens en arrière. » (${[...deadEndsSeen].join(', ')})`);

if (PLAY && !PLAY.includes('apres-jeux')) {
  if (PLAY.includes('histoires')) await checkRecordings(page);
  if (PLAY.includes('sauvegarde')) await checkBackup(page);
  if (PLAY.includes('verif')) await checkVerif(page);
  if (PLAY.includes('retour')) await checkRetour(page);
  return;
}

if (PLAY) await setStore(page, "store.profiles['alice'].stars = 400; store.profiles['alice'].history.push({ ...store.profiles['alice'].history.at(-1), seconds: 300 });"); // les parties qu'on n'a pas jouées
// choisir directement son niveau
await setStore(page, "store.profiles['alice'].grade = 'CP';");
await goProfile(page);
await page.click('[data-domain="maths"]');
await page.click('[data-levels="compter"]');
await page.waitForSelector('.level-list');
const [, compterMin, compterMax] = PROGRAMS.CP.maths.find(([id]) => id === 'compter');
if ((await page.locator('.level-row').count()) !== compterMax - compterMin + 1) fail(`compter (CP) : ${compterMax - compterMin + 1} niveaux attendus`);
await shot('19-niveaux');
await page.click('.level-row[data-level="4"]');
await page.waitForSelector('.choices');
// les niveaux sont numérotés dans la classe : le niveau 4 du jeu est le 2e du CP (qui commence au 3)
const chosenBadge = `Niv. ${4 - compterMin + 1}`;
if ((await page.textContent('.level-badge')) !== chosenBadge) fail(`le niveau choisi n’est pas celui de la partie (« ${await page.textContent('.level-badge')} » au lieu de « ${chosenBadge} »)`);
if ((await page.evaluate(() => globalThis.__lc.question.stage.count)) < 10) fail('compter niveau 4 : moins de 10 objets');
console.log('✔ choix direct du niveau');

// album : 2 étoiles par partie, un autocollant toutes les 5 étoiles (l'album en compte 30 au plus)
await goProfile(page);
await page.click('.domain-album');
const expected = stickersUnlocked(GAMES.length * 2 + extraStars);
const unlocked = await page.locator('.sticker:not(.locked)').count();
if (unlocked !== expected) fail(`${unlocked} autocollants au lieu de ${expected}`);
console.log(`✔ album : ${unlocked} autocollants`);

// défi du jour : 5 questions de jeux variés, une série de jours et une étoile bonus
await goProfile(page);
await page.click('[data-defi]');
const fromGames = new Set();
for (let i = 0; i < 5; i++) {
  const zone = await page.waitForSelector('.choices:not(.answered)');
  const q = await page.evaluate(() => globalThis.__lc.question);
  fromGames.add(q.from);
  await answer(page, q, false);
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
}
await page.waitForSelector('.daily-result');
if (!(await page.textContent('.daily-result')).includes('1 jour')) fail('défi du jour : série de jours absente');
if (fromGames.size < 3) fail(`défi du jour : seulement ${fromGames.size} jeux différents`);
await shot('35-defi');
await goProfile(page);
if (!(await page.textContent('[data-defi] .pill')).includes('fait')) fail('défi du jour : non marqué comme fait');
console.log(`✔ défi du jour (${fromGames.size} jeux différents, série de jours)`);

// révisions : les jeux où l'enfant s'est trompé reviennent, puis s'espacent
await goProfile(page);
if (!(await page.locator('[data-revision]').count())) fail('révisions : bouton absent après des erreurs');
await page.click('[data-revision]');
const revised = new Set();
for (let i = 0; i < 5; i++) {
  const zone = await page.waitForSelector('.choices:not(.answered)');
  const q = await page.evaluate(() => globalThis.__lc.question);
  revised.add(q.from);
  await answer(page, q, false);
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
}
await page.waitForSelector('.results');
const reviewSteps = await page.evaluate(([key, ids]) => {
  const kid = JSON.parse(localStorage.getItem(key)).profiles['alice'];
  return ids.map((id) => kid.review[id]?.step ?? 'fini');
}, [STORAGE_KEY, [...revised]]);
if (reviewSteps.some((st) => st === 0)) fail(`révisions : pas espacées après une bonne réponse (${reviewSteps})`);
console.log(`✔ révisions (${revised.size} jeux revus, prochaines dans 1 jour ou plus)`);

// jeux bonus : après une partie à 2 étoiles ou plus
await page.click('[data-bonus-open]');
await page.click('[data-bonus="bulles"]');
await page.waitForSelector('.pop-bubble');
await page.click('.pop-bubble >> nth=0', { force: true });
await page.waitForFunction(() => document.querySelector('.bubble-score')?.textContent !== '0');
await shot('41-bulles');
await goProfile(page);
console.log('✔ jeu bonus : les bulles');

// habiller son personnage
await page.click('[data-dress]');
await assertNoJunk(page, 'personnage'); // l'écran ne doit pas afficher l'événement du toucher
if (await page.locator('.dress [disabled], .dress .lock').count()) fail('personnage : des tee-shirts ou accessoires sont encore verrouillés');
await page.click('[data-shirt="vert"]');
await page.click('[data-accessory="couronne"]');
if (!(await page.locator('.dress-preview svg text').allTextContents()).includes('👑')) fail('personnage : la couronne n’apparaît pas');
await shot('42-personnage');
console.log('✔ personnage habillé (tee-shirt vert, couronne)');

// objectif du jour et temps maximum (réglés par les parents)
await setStore(page, "store.profiles['alice'].goals = { parts: 2, limit: 1 };");
await goProfile(page);
if (!(await page.textContent('.goal-bar')).includes('atteint')) fail('objectif du jour : non atteint malgré les parties jouées');
await page.click('[data-domain="maths"]');
await page.click('[data-game="compter"]');
await page.waitForSelector('.pause-card');
await shot('43-pause');
// « Parents : 10 minutes de plus » passe par la barrière de l'espace parents
await page.click('.pause-more');
await page.waitForSelector('.gate');
await page.click('.top-bar .icon-btn');
await page.waitForSelector('.pause-card, .home');
await setStore(page, "store.profiles['alice'].goals = {};");
console.log('✔ objectif du jour et pause quand le temps est écoulé');

// lecture facilitée et décors de saison
await setStore(page, "store.profiles['alice'].easyRead = true;");
await goProfile(page);
if (!(await page.evaluate(() => document.body.classList.contains('easy-read')))) fail('lecture facilitée non appliquée');
if (!(await page.evaluate(() => document.body.dataset.season))) fail('décor de saison absent');
await setStore(page, "store.profiles['alice'].easyRead = false;");
console.log('✔ lecture facilitée et décor de saison');

// le son et la voix : deux boutons sur chaque écran (les mêmes réglages que dans l'espace parents)
await goProfile(page);
const soundState = (where = '.top-bar') => page.evaluate(([key, scope]) => {
  const { settings } = JSON.parse(localStorage.getItem(key));
  const button = (kind) => document.querySelector(`${scope} [data-toggle-${kind}]`);
  return {
    sounds: settings.sounds !== false, music: Boolean(settings.music), voice: settings.voice !== false,
    soundBtn: button('sound').getAttribute('aria-pressed'), voiceBtn: button('voice').getAttribute('aria-pressed'),
    soundOff: button('sound').classList.contains('off'), voiceOff: button('voice').classList.contains('off'),
  };
}, [STORAGE_KEY, where]);
let sound = await soundState();
if (!sound.sounds || sound.soundBtn !== 'true' || sound.soundOff) fail(`son : coupé par défaut ? ${JSON.stringify(sound)}`);
if (!sound.voice || sound.voiceBtn !== 'true' || sound.voiceOff) fail(`voix : coupée par défaut ? ${JSON.stringify(sound)}`);
await page.click('.top-bar [data-toggle-sound]');
sound = await soundState();
if (sound.sounds || sound.music || sound.soundBtn !== 'false' || !sound.soundOff) fail(`son : le bouton ne coupe pas les petits sons et la musique ${JSON.stringify(sound)}`);
await page.click('.top-bar [data-toggle-sound]');
sound = await soundState();
if (!sound.sounds || !sound.music || sound.soundBtn !== 'true') fail(`son : le bouton ne remet pas les petits sons et la musique ${JSON.stringify(sound)}`);
await setStore(page, 'store.settings.music = false;');
// sur les autres écrans aussi : liste des jeux, niveaux, espace parents, « Qui joue ? » (en bas)
await goProfile(page);
await page.click('[data-domain="maths"]');
if (!(await page.locator('.top-bar [data-toggle-sound]').count())) fail('son : pas de bouton dans la liste des jeux');
await page.click('.top-bar .icon-btn');
await goProfiles(page);
const footer = await page.evaluate(() => {
  const f = document.querySelector('.app-footer');
  return f && {
    text: f.textContent, mail: f.querySelector('a')?.getAttribute('href'),
    toggles: f.querySelectorAll('[data-toggle-sound], [data-toggle-voice]').length,
    changelog: f.querySelector('details.changelog .changelog-entry h3')?.textContent,
  };
});
if (!footer || !footer.text.includes(`Version ${APP.version}`) || !footer.text.includes(`Contact : ${APP.author}`) || footer.mail !== `mailto:${APP.contact}`
  || footer.toggles !== 2 || !footer.changelog?.startsWith(`Version ${APP.version}`)) {
  fail(`« Qui joue ? » : version, contact, journal ou boutons absents en bas ${JSON.stringify(footer)}`);
}
// voix coupée pendant un jeu : la consigne n'est plus dite ; remise : elle est redite
await goProfile(page);
await page.click('[data-domain="maths"]');
await page.click('[data-game="compter"]');
await page.waitForSelector('.choices');
await page.click('.top-bar [data-toggle-voice]');
sound = await soundState();
if (sound.voice || sound.voiceBtn !== 'false' || !sound.voiceOff) fail(`voix : le bouton du jeu ne la coupe pas ${JSON.stringify(sound)}`);
await page.evaluate(() => { window.__spoken = []; });
await page.click('.bubble');
await page.waitForTimeout(300);
if ((await page.evaluate(() => window.__spoken)).length) fail('voix coupée, mais la consigne est redite');
await page.click('.top-bar [data-toggle-voice]');
await page.waitForFunction(() => (window.__spoken || []).length > 0, null, { timeout: 5000 })
  .catch(() => fail('voix remise pendant le jeu : la consigne n’est pas redite'));
// voix coupée (et gardée au prochain lancement) : la consigne d'un jeu n'est pas dite
await page.click('.top-bar [data-toggle-voice]');
await goProfile(page);
await page.evaluate(() => { window.__spoken = []; });
await page.click('[data-domain="maths"]');
await page.click('[data-game="compter"]');
await page.waitForSelector('.choices');
await page.waitForTimeout(400);
const saidMuted = await page.evaluate(() => window.__spoken);
if (saidMuted.length) fail(`voix coupée, mais « ${saidMuted[0]} » est dit`);
// remise depuis l'accueil : Estelle dit bonjour
await goProfile(page);
await page.click('.top-bar [data-toggle-voice]');
await page.waitForFunction(() => (window.__spoken || []).some((t) => t.includes('Bonjour')), null, { timeout: 5000 })
  .catch(() => fail('voix remise : pas de « Bonjour »'));
if (!(await soundState()).voice) fail('voix : le bouton ne la remet pas');
console.log('✔ son et voix : boutons sur chaque écran ; version, contact et journal en bas de « Qui joue ? »');

// profils séparés : Lucas n'a pas les étoiles d'Alice
await goProfiles(page);
const lucasStars = await page.textContent('[data-profile="lucas"] .profile-stars');
if (lucasStars.replace(/\D/g, '') !== '0') fail(`Lucas a des étoiles qui ne sont pas à lui : ${lucasStars}`);
await page.click('[data-profile="lucas"]');
await page.waitForSelector('.home');
await shot('05-accueil-lucas');
console.log('✔ profils séparés');

// jouer à deux : Alice et Lucas, chacun son tour, 10 questions
const beforeDuo = await savedState(page);
await pickDuo(page, []);
if (!(await page.locator('.duo-go').isDisabled())) fail('duo : « C’est parti ! » possible sans avoir choisi deux enfants');
await page.click('[data-pick="alice"]');
await page.click('[data-pick="lucas"]');
if (await page.locator('.duo-go').isDisabled()) fail('duo : « C’est parti ! » impossible avec deux enfants choisis');
await shot('51-duo-choix');
await page.click('.duo-go');
const programOf = (grade) => new Set(Object.values(PROGRAMS[grade]).flat().map(([id]) => id));
const duoPrograms = { 'alice': programOf('CP'), lucas: programOf('MS') };
for (let i = 0; i < 10; i++) {
  const zone = await page.waitForSelector('.choices:not(.answered)');
  const q = await page.evaluate(() => globalThis.__lc.question);
  const turn = i % 2 === 0 ? 'alice' : 'lucas';
  if (!(await page.locator(`.guide-btn .avatar-${turn}`).count())) fail(`duo question ${i + 1} : la question n’est pas posée par ${turn}`);
  if ((await page.locator('.duo-player').count()) !== 2) fail(`duo question ${i + 1} : les deux portraits ne sont pas en haut`);
  if (!(await page.locator(`.duo-player.turn[data-duo-player="${turn}"]`).count())) fail(`duo question ${i + 1} : le tour de ${turn} n’est pas mis en avant`);
  if (!duoPrograms[turn].has(q.from)) fail(`duo question ${i + 1} : ${q.from} n’est pas au programme de ${turn}`);
  if (i === 0) await shot('52-duo');
  await answer(page, q, false);
  await assertNoJunk(page, `duo question ${i + 1}`);
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
}
await page.waitForSelector('.duo-end');
await assertNoJunk(page, 'duo résultats');
await shot('53-duo-resultats');
if (!(await page.textContent('.duo-team')).includes('équipe')) fail('duo : pas de message pour l’équipe');
const afterDuo = await savedState(page);
const duoLines = [];
for (const id of ['alice', 'lucas']) {
  const card = page.locator(`[data-duo-result="${id}"]`);
  const text = (await card.textContent()).replace(/\u2011/g, '-');
  const good = Number(text.match(/(\d+) bonnes? réponses?/)?.[1]);
  if (!text.includes(id === 'lucas' ? 'Lucas' : 'Alice') || Number.isNaN(good)) fail(`duo : résultats de ${id} absents`);
  const won = afterDuo.stars[id] - beforeDuo.stars[id];
  if (won < 1 || won !== starsFor(good, 5) || (await card.locator('.big-star.on').count()) !== won) {
    fail(`duo : ${id} gagne ${won} étoile(s) pour ${good} bonnes réponses sur 5`);
  }
  duoLines.push(`${id} ${good}/5, +${won} ⭐`);
}
if (afterDuo.active !== beforeDuo.active) fail(`duo : enfant actif « ${afterDuo.active} » au lieu de « ${beforeDuo.active} » après la partie`);
// rechargement au milieu d'une partie, puis abandon : « Qui joue ? » et l'enfant actif d'avant
await page.click('[data-duo-again]');
await page.waitForSelector('.duo-play');
await page.reload();
await page.waitForSelector('.profiles');
if ((await savedState(page)).active !== beforeDuo.active) fail('duo : enfant actif non restauré après un rechargement');
await pickDuo(page, ['lucas', 'alice']);
await page.click('.duo-go');
await page.waitForSelector('.duo-play');
if (!(await page.locator('.guide-btn .avatar-lucas').count())) fail('duo : le premier enfant choisi ne commence pas');
await page.click('.top-bar .icon-btn');
await page.waitForSelector('.profiles');
if ((await savedState(page)).active !== beforeDuo.active) fail('duo : enfant actif non restauré après un abandon');
// temps du jour écoulé pour l'un des deux : on le dit, et la partie ne commence pas
await setStore(page, "store.profiles.lucas.goals = { limit: 10 }; store.profiles.lucas.history.push({ at: new Date().toISOString(), game: 'saisons', level: 1, correct: 5, total: 5, stars: 3, seconds: 900 });");
await pickDuo(page, ['alice', 'lucas']);
await page.click('.duo-go');
await page.waitForSelector('.duo-hint.warning');
if (!(await page.textContent('.duo-hint')).includes('Lucas') || await page.locator('.duo-play').count()) fail('duo : lancé alors que Lucas a fini son temps du jour');
await setStore(page, 'store.profiles.lucas.goals = {}; store.profiles.lucas.history.pop();');
console.log(`✔ jouer à deux (10 questions en alternance, ${duoLines.join(', ')} ; enfant actif rendu ; temps du jour respecté)`);

// jouer à plusieurs : avec Lou (CE1), le bouton dit « Jouer ensemble » ; à trois, 9 questions, chacun son tour
await addKids(page, MORE_KIDS.slice(0, 1));
await goProfiles(page);
if ((await page.textContent('[data-duo]')).trim() !== '👫Jouer ensemble') fail(`jouer à plusieurs : bouton « ${(await page.textContent('[data-duo]')).trim()} »`);
const trio = ['lou', 'alice', 'lucas'];
await pickDuo(page, trio.slice(0, 2));
if (await page.locator('.duo-go').isDisabled()) fail('jouer à plusieurs : « C’est parti ! » impossible à deux');
if (!(await page.textContent('.duo-hint')).includes('un autre portrait')) fail('jouer à plusieurs : on ne propose pas d’ajouter un joueur');
await page.click(`[data-pick="${trio[2]}"]`);
if ((await page.textContent(`[data-pick="${trio[2]}"] .duo-order`)) !== '✓ 3') fail('jouer à plusieurs : le troisième joueur n’a pas son numéro');
await shot('56-plusieurs-choix');
await page.click('.duo-go');
const trioPrograms = { ...duoPrograms, lou: programOf('CE1') };
for (let i = 0; i < 9; i++) {
  const zone = await page.waitForSelector('.choices:not(.answered)');
  const q = await page.evaluate(() => globalThis.__lc.question);
  const turn = trio[i % 3];
  if ((await page.locator('.duo-player').count()) !== 3) fail(`à trois, question ${i + 1} : les trois portraits ne sont pas en haut`);
  if (!(await page.locator(`.duo-player.turn[data-duo-player="${turn}"]`).count())) fail(`à trois, question ${i + 1} : le tour de ${turn} n’est pas mis en avant`);
  if (!(await page.locator(`.guide-btn .avatar-${turn}`).count())) fail(`à trois, question ${i + 1} : la question n’est pas posée par ${turn}`);
  if (!trioPrograms[turn].has(q.from)) fail(`à trois, question ${i + 1} : ${q.from} n’est pas au programme de ${turn}`);
  if (i === 0) await shot('57-plusieurs');
  await answer(page, q, false);
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
}
await page.waitForSelector('.duo-end');
await assertNoJunk(page, 'à trois, résultats');
await checkLayout(page, 'à trois, résultats (390×844)', { reachable: false });
await shot('58-plusieurs-resultats');
if (!(await page.textContent('.duo-end .top-title')).includes('Jouer à trois')) fail('à trois : le titre ne dit pas « Jouer à trois »');
if ((await page.textContent('[data-duo-again]')).trim() !== '🔁 Rejouer à trois') fail('à trois : bouton « Rejouer à trois » absent');
if ((await page.locator('[data-duo-result]').count()) !== 3) fail('à trois : les résultats des trois enfants ne sont pas tous là');
for (const id of trio) {
  const line = (await page.textContent(`[data-duo-result="${id}"] .duo-final-detail`)).replace(/\u202f/g, ' ');
  if (!line.endsWith('✓ 3 sur 3')) fail(`à trois : « ${line} » pour ${id} au lieu de « ✓ 3 sur 3 »`);
}
await removeKids(page, ['lou']);
console.log('✔ jouer à plusieurs (« Jouer ensemble » dès trois enfants ; à trois, 9 questions chacun son tour, titre et résultats)');

// espace parents : barrière (code parental), tableau de bord, changement de classe
await goProfiles(page);
await checkParentCode(page);
await page.waitForSelector('.parents');
await page.click('[data-child="alice"]');
if ((await page.locator('.stat-tile').count()) !== 4) fail('chiffres clés absents');
const rows = await page.locator('.game-row').count();
const programGames = Object.values(PROGRAMS.CP).flat().length;
if (rows !== programGames) fail(`${rows} jeux suivis au lieu de ${programGames}`);
if ((await page.locator('.chart-col').count()) !== 7) fail('graphique de la semaine absent');
await shot('06-parents');
// chaque écran de l'espace parents tient en peu d'écrans, et chacun s'ouvre en un toucher
const lengths = [];
await checkParentsLength(page, 'suivi', lengths);
if (await page.locator('.game-row-body .level-select:visible').count()) fail('suivi : le choix du niveau est déplié d’emblée');
await page.click('.skill-domain > summary');
await page.click('.skill-domain[open] .game-row > summary');
if (!(await page.locator('.skill-domain[open] .game-row[open] .level-select').isVisible())) fail('suivi : le choix du niveau ne s’ouvre pas');
await page.click('[data-tab="enfants"]');
await checkParentsLength(page, 'enfants', lengths);
await page.click('[data-edit="alice"]');
await checkParentsLength(page, 'fiche', lengths);
// « Enregistrer » reste visible en bas de l'écran (le profil est plus haut qu'un petit téléphone)
await page.setViewportSize({ width: 375, height: 667 });
if (!(await page.evaluate(() => {
  const r = document.querySelector('.child-submit').getBoundingClientRect();
  return r.top >= 0 && r.bottom <= window.innerHeight;
}))) fail('fiche d’un enfant : « Enregistrer » n’est pas visible sur un petit téléphone');
await page.setViewportSize({ width: 390, height: 844 });
await page.click('.top-bar .icon-btn');
await page.click('[data-tab="reglages"]');
await checkParentsLength(page, 'reglages', lengths);
for (const id of ['son', 'acces', 'sauvegarde', 'appareil', 'vieprivee', 'apropos']) {
  await page.click(`[data-settings-page="${id}"]`);
  await page.waitForSelector(`.settings-page[data-page="${id}"]`);
  await checkParentsLength(page, id, lengths);
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.settings-list');
}
console.log(`✔ espace parents en peu d’écrans de haut (390×844) : ${lengths.join(', ')}`);
await page.click('[data-tab="suivi"]');
await page.click('[data-child="alice"]');
const gamesBefore = await page.$$eval('.game-row', (els) => els.map((el) => el.textContent).join('|'));
// onglet Enfants : changer la classe et le prénom
await page.click('[data-tab="enfants"]');
await shot('06b-enfants');
await page.click('[data-edit="alice"]');
await page.click('[data-grade="CE1"]');
await page.fill('[data-field="name"]', 'Lou');
await page.click('.child-submit');
await page.waitForSelector('.toast');
await shot('06c-modifier');
await page.click('.top-bar .icon-btn');
await page.click('[data-tab="suivi"]');
await page.click('[data-child="alice"]');
await page.waitForFunction((before) => [...document.querySelectorAll('.game-row')].map((el) => el.textContent).join('|') !== before, gamesBefore);
await goProfiles(page);
if (!(await page.textContent('[data-profile="alice"] .profile-name')).includes('Lou')) fail('nouveau prénom absent de « Qui joue ? »');
if ((await page.textContent('[data-profile="alice"] svg text')) !== 'Lou') fail('nouveau prénom absent du tee-shirt');
await page.click('[data-profile="alice"]');
await page.waitForSelector('.home');
if (!(await page.textContent('.home-title')).includes('Lou')) fail('nouveau prénom absent de l’accueil');
// ajouter puis supprimer un enfant, avec un prénom long tapé au clavier (gardé en entier)
const LONG_NAME = 'Paris Saint-Germain Féminines';
page.on('dialog', (dialog) => dialog.accept());
await goProfiles(page);
await enterParents(page);
await page.click('[data-tab="enfants"]');
await page.click('.add-child');
await page.locator('[data-field="name"]').pressSequentially(LONG_NAME);
await page.click('.child-submit');
const longId = 'paris-saint-germain-feminines';
await page.waitForSelector(`[data-child-card="${longId}"]`);
const longName = await page.evaluate(([key, id]) => JSON.parse(localStorage.getItem(key)).profiles[id]?.name, [STORAGE_KEY, longId]);
if (longName !== LONG_NAME) fail(`prénom long coupé : « ${longName} » au lieu de « ${LONG_NAME} »`);
await page.click('[data-edit="' + longId + '"]');
await openFold(page, 'donnees');
await page.click('.delete-child');
await page.waitForSelector('[data-child-card="lucas"]');
if (await page.locator(`[data-child-card="${longId}"]`).count()) fail('le profil supprimé est toujours là');
// petite section et CE2 : un enfant de chaque classe, son programme et ses attendus dans le Suivi
for (const [name, grade, id] of [['Noé', 'PS', 'noe'], ['Inès', 'CE2', 'ines']]) {
  await page.click('.add-child');
  await page.fill('[data-field="name"]', name);
  await page.click(`[data-grade="${grade}"]`);
  if ((await page.getAttribute(`[data-grade="${grade}"]`, 'aria-checked')) !== 'true') fail(`classe ${grade} : le bouton n’est pas coché`);
  await page.click('.child-submit');
  await page.waitForSelector(`[data-child-card="${id}"]`);
  const savedGrade = await page.evaluate(([key, kid]) => JSON.parse(localStorage.getItem(key)).profiles[kid]?.grade, [STORAGE_KEY, id]);
  if (savedGrade !== grade) fail(`${name} : classe « ${savedGrade} » au lieu de « ${grade} »`);
  if (!(await page.textContent(`[data-child-card="${id}"]`)).includes(grade === 'PS' ? 'Petite section' : 'CE2')) fail(`${name} : classe absente de la liste des enfants`);
  await page.click('[data-tab="suivi"]');
  await page.click(`[data-child="${id}"]`);
  await page.waitForSelector(`[data-grade-goals="${grade}"]`);
  const gradeRows = await page.locator('.game-row').count();
  const gradeGames = Object.values(PROGRAMS[grade]).flat().length;
  if (gradeRows !== gradeGames) fail(`${grade} : ${gradeRows} jeux suivis au lieu de ${gradeGames}`);
  await assertNoJunk(page, `suivi ${grade}`);
  await shot(`06d-suivi-${grade}`);
  await page.click('[data-tab="enfants"]');
}
for (const id of ['noe', 'ines']) {
  await page.click(`[data-edit="${id}"]`);
  await openFold(page, 'donnees');
  await page.click('.delete-child');
  await page.waitForSelector('[data-child-card="lucas"]');
  if (await page.locator(`[data-child-card="${id}"]`).count()) fail(`le profil ${id} supprimé est toujours là`);
}
console.log('✔ petite section et CE2 : profils créés, programme et attendus dans le Suivi, puis supprimés');
// « Qui joue ? » : un appui long sur un profil, puis le code parent, permet de le supprimer
await addKids(page, [['Lou', 'fille', 'CE1']]);
await goProfiles(page);
await page.hover('[data-profile="lou"]');
await page.mouse.down();
await page.waitForTimeout(900);
await page.mouse.up();
await passGate(page, '.profile-actions');
if ((await page.locator('.screen.profiles').count())) fail('appui long : le toucher qui le termine a aussi choisi le profil');
await page.click('.profile-actions .delete-child');
await page.waitForSelector('.screen.profiles');
if (await page.locator('[data-profile="lou"]').count()) fail('appui long : le profil supprimé est toujours dans « Qui joue ? »');
// un toucher bref choisit toujours le profil (pas de code parent)
await page.click('[data-profile="alice"]');
await page.waitForSelector('.screen.home');
console.log('✔ « Qui joue ? » : appui long + code parent → profil supprimé ; un toucher bref choisit');
await openParents(page);
await page.click('[data-tab="enfants"]');
// remettre le prénom d'origine
await page.click('[data-edit="alice"]');
await page.fill('[data-field="name"]', 'Alice');
await page.click('.child-submit');
await page.waitForSelector('.toast');
console.log('✔ espace parents (barrière, suivi, classe et prénom modifiés, enfant ajouté puis supprimé)');

// ses jeux : masquer un jeu et en conseiller un autre pour Alice (CE1), masquer une rubrique
await openFold(page, 'jeux');
if (!(await page.textContent('[data-fold="jeux"] .fold-sub')).includes('Tous ses jeux')) fail('ses jeux : état replié faux');
await page.click('[data-domain-games="maths"] summary');
await page.click('[data-show-game="tables"]');
await page.waitForSelector('[data-show-game="tables"][aria-pressed="false"]');
if (!(await page.locator('[data-feature-game="tables"]').isDisabled())) fail('ses jeux : un jeu masqué peut être conseillé');
await page.click('[data-feature-game="problemes"]');
await page.waitForSelector('[data-feature-game="problemes"][aria-pressed="true"]');
await page.click('[data-domain-switch="monde"]');
await page.waitForSelector('[data-kid-domain="monde"].off');
await page.click('[data-domain-switch="outils"]');
await page.waitForSelector('[data-kid-domain="outils"].off');
await shot('54-ses-jeux');
const gamesState = await page.textContent('[data-fold="jeux"] .fold-sub');
if (gamesState !== '1 conseillé ⭐ · 2 rubriques masquées · 1 jeu masqué') fail(`ses jeux : état replié « ${gamesState} »`);
const kidSettings = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles['alice'], STORAGE_KEY);
if (!kidSettings.hiddenGames.includes('tables') || !kidSettings.featured.includes('problemes') || !kidSettings.hiddenDomains.includes('monde')
  || !kidSettings.hiddenDomains.includes('outils')) {
  fail(`ses jeux : réglages non enregistrés (${JSON.stringify([kidSettings.hiddenGames, kidSettings.featured, kidSettings.hiddenDomains])})`);
}
await goProfile(page, 'alice');
if (!(await page.textContent('.home-featured')).includes('Conseillé pour toi')) fail('accueil : bloc « Conseillé pour toi » absent');
if (!(await page.locator('.home-featured [data-featured="problemes"]').count())) fail('accueil : le jeu conseillé est absent');
if (await page.locator('[data-domain="monde"]').count()) fail('accueil : la rubrique masquée est affichée');
if (await page.locator('[data-domain="outils"]').count()) fail('accueil : la boîte à outils masquée est affichée');
await shot('55-accueil-conseille');
await page.click('[data-domain="maths"]');
if (await page.locator('[data-game="tables"]').count()) fail('rubrique : le jeu masqué est affiché');
if (!(await page.locator('.game-card.featured [data-game="problemes"] .featured-badge').count())) fail('rubrique : pas de badge ⭐ sur le jeu conseillé');
await goProfile(page, 'alice');
await page.click('[data-featured="problemes"]');
await page.waitForSelector('.choices');
if (!(await page.evaluate(() => globalThis.__lc.question.key))) fail('accueil : le jeu conseillé ne s’ouvre pas');
// on remet le jeu et la rubrique (le jeu conseillé reste) pour la suite du parcours
await goProfiles(page);
await enterParents(page);
await page.click('[data-tab="enfants"]');
await page.click('[data-edit="alice"]');
await openFold(page, 'jeux');
await page.click('[data-domain-games="maths"] summary');
await page.click('[data-show-game="tables"]');
await page.click('[data-domain-switch="monde"]');
await page.click('[data-domain-switch="outils"]');
await page.waitForSelector('[data-show-game="tables"][aria-pressed="true"]');
await page.waitForSelector('[data-kid-domain="monde"]:not(.off)');
await page.waitForSelector('[data-kid-domain="outils"]:not(.off)');
console.log('✔ ses jeux (jeu masqué, jeu conseillé en haut de l’accueil et avec un badge, rubrique masquée)');

// accessibilité : un réglage tout prêt allume les siens ; éteint, il garde ceux qu'un autre, allumé, demande aussi
await openFold(page, 'a11y');
await page.click('[data-a11y-preset="vue"]');
await page.click('[data-a11y-preset="motricite"]');
await page.click('[data-a11y-preset="vue"]');
const presetSaved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles['alice'].a11y, STORAGE_KEY);
if (presetSaved.textSize !== 1 || presetSaved.contrast || !presetSaved.bigTargets || !presetSaved.tapOnly || !presetSaved.noTimer) {
  fail(`accessibilité : réglages tout prêts mal enregistrés (${JSON.stringify(presetSaved)})`);
}
if ((await page.getAttribute('[data-a11y-preset="motricite"]', 'aria-pressed')) !== 'true'
  || (await page.getAttribute('[data-a11y-preset="vue"]', 'aria-pressed')) !== 'false') fail('accessibilité : état des réglages tout prêts faux');
const a11yLine = await page.textContent('[data-fold="a11y"] .fold-sub');
if (a11yLine !== 'Grands boutons · Toucher plutôt que glisser · Sans chrono') fail(`accessibilité : état replié « ${a11yLine} »`);
await page.click('[data-a11y-preset="motricite"]'); // remis comme avant
console.log('✔ accessibilité : réglages tout prêts (allumés d’un toucher, éteints sans toucher à ceux d’un autre), état en une ligne');

// réglages : photo depuis l'iPhone (enregistrée automatiquement), version, journal, crédits
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
await page.click('.top-bar .icon-btn');
await page.click('[data-tab="reglages"]');
await page.waitForSelector('.settings');
await shot('07-reglages');
// une ligne par rubrique, avec son état ; chacune ouvre son écran, d'où l'on revient à la liste
const settingsRows = await page.$$eval('.settings-row', (els) => els.map((el) => [el.dataset.settingsPage, el.querySelector('.settings-row-sub')?.textContent]));
if (settingsRows.map(([id]) => id).join() !== 'son,acces,fiches,sauvegarde,appareil,vieprivee,apropos') fail(`réglages : rubriques ${settingsRows.map(([id]) => id).join()}`);
if (settingsRows.some(([, sub]) => !sub?.trim())) fail('réglages : une rubrique sans son état');
// Cet appareil : le code parental (la date où il a été choisi ; on le change, deux fois le nouveau)
await page.click('[data-settings-page="appareil"]');
await page.waitForSelector('[data-parent-code]');
if (!/Choisi le \d/.test(await page.textContent('[data-parent-code]'))) fail('code parental : la date du choix manque');
for (const code of ['2468', TEST_CODE]) {
  await page.click('[data-change-code]');
  await chooseCode(page, code);
  await page.waitForSelector('[data-parent-code] .toast');
  if ((await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).settings.parentCode, STORAGE_KEY)) !== code) fail(`code parental : ${code} non enregistré`);
}
await page.click('.top-bar .icon-btn');
await page.waitForSelector('.settings-list');
await page.click('[data-settings-page="apropos"]');
await page.waitForSelector('.settings-page[data-page="apropos"]');
if ((await page.textContent('[data-version]')) !== pkg.version) fail('version affichée différente de package.json');
if (!(await page.textContent('.credits')).includes('Michaël Durieux')) fail('crédits absents');
if (!(await page.getAttribute('[data-contact]', 'href')).startsWith('mailto:')) fail('contact absent des crédits');
if (!(await page.locator('.changelog-entry').count())) fail('journal des modifications absent');
if (!(await page.textContent('.credits')).includes('Pocket TTS')) fail('crédits de la voix naturelle absents');
await page.click('.top-bar .icon-btn');
await page.click('[data-settings-page="son"]');
await page.waitForSelector('.settings-page[data-page="son"]');
// le bouton du son (en haut) et les interrupteurs des réglages restent d'accord, dans les deux sens
const soundsSwitch = '.settings input[data-setting="sounds"]';
const musicSwitch = '.settings input[data-setting="music"]';
if (!(await page.isChecked(soundsSwitch)) || await page.isChecked(musicSwitch)) fail('réglages : petits sons coupés ou musique allumée par défaut');
await page.click('.top-bar [data-toggle-sound]');
if (await page.isChecked(soundsSwitch) || await page.isChecked(musicSwitch)) fail('réglages : le bouton du son en haut ne met pas à jour les interrupteurs');
await page.click(soundsSwitch);
if ((await page.getAttribute('.top-bar [data-toggle-sound]', 'aria-pressed')) !== 'true') fail('réglages : l’interrupteur des petits sons ne met pas à jour le bouton du son en haut');
await page.click('.settings input[data-setting="voice"]');
if ((await page.getAttribute('.top-bar [data-toggle-voice]', 'aria-pressed')) !== 'false') fail('réglages : l’interrupteur de la voix ne met pas à jour le bouton en haut');
await page.click('.top-bar [data-toggle-voice]');
if (!(await page.isChecked('.settings input[data-setting="voice"]'))) fail('réglages : le bouton de la voix en haut ne met pas à jour l’interrupteur');
// voix naturelle (Estelle) : allumée par défaut ; la phrase d'essai vient de ses sons (sinon, voix de l'appareil)
const VOICE_TEST = 'Bravo ! Tu as trouvé la bonne réponse.';
const voiceManifest = JSON.parse(readFileSync(new URL('../app/voix/manifest.json', import.meta.url), 'utf8'));
if (!(await page.locator('.natural-voice input[type=checkbox]').isChecked())) fail('voix naturelle coupée par défaut');
if (!(await page.textContent('.natural-voice-state')).trim()) fail('état de la voix naturelle absent');
await page.evaluate(() => { window.__spoken = []; window.__clips = []; window.__voixNaturelle = true; });
await page.click('.natural-voice input'); // coupée : la voix de l'appareil dit la phrase d'essai
await page.waitForFunction((text) => window.__spoken.includes(text), VOICE_TEST);
await page.click('.natural-voice input'); // rallumée
if (planLecture(VOICE_TEST, (key) => Object.hasOwn(voiceManifest.clips, key))?.length) {
  await page.waitForFunction(() => (window.__clips || []).some((src) => src.startsWith('blob:')));
  await page.waitForTimeout(300);
  if ((await page.evaluate(() => window.__spoken)).filter((t) => t === VOICE_TEST).length !== 1) fail('voix naturelle : la phrase a aussi été dite par la voix de l’appareil');
  console.log(`✔ voix naturelle : réglage, phrase jouée depuis ses sons (${voiceManifest.sons} sons)`);
} else {
  await page.waitForFunction((text) => window.__spoken.filter((t) => t === text).length === 2, VOICE_TEST);
  console.log('✔ voix naturelle : réglage ; sons pas encore générés, la voix de l’appareil prend le relais');
}
await page.evaluate(() => { window.__voixNaturelle = false; });
// téléchargement des sons pour le mode avion : en paquets, avec une barre en haut de l'écran
if (voiceManifest.paquets?.length) {
  const started = Date.now();
  let demandes = 0; // les paquets demandés
  const noter = (request) => { if (/\/paquet-/.test(request.url())) demandes++; };
  page.on('request', noter);
  await page.evaluate(() => { window.__telechargerVoix = true; window.dispatchEvent(new Event('online')); });
  await page.waitForSelector('.voice-progress', { timeout: 15000 });
  const during = await page.textContent('.voice-progress-text');
  if (!/^Voix d’Estelle : \d+ %$/.test(during)) fail(`barre de téléchargement : « ${during} »`);
  await page.waitForSelector('.voice-progress.done', { timeout: 180000 });
  const after = await page.textContent('.voice-progress-text');
  if (after !== 'Voix d’Estelle prête ✓') fail(`barre de téléchargement à la fin : « ${after} »`);
  await page.waitForSelector('.voice-progress', { state: 'detached', timeout: 5000 });
  // tout, sans rien demander
  const files = new Set(Object.values(voiceManifest.clips));
  await page.waitForFunction(() => /Toute la voix est sur l’appareil/.test(document.querySelector('.natural-voice-state')?.textContent || ''), null, { timeout: 180000 });
  // les paquets entiers, et rien d'autre : trop de fichiers gardés, et l'app reste blanche au lancement sur iPhone
  const gardes = await page.evaluate(async () => {
    const out = {};
    for (const nom of await caches.keys()) out[nom] = (await (await caches.open(nom)).keys()).map((r) => new URL(r.url).pathname.split('/').pop());
    return out;
  });
  const paquets = Object.entries(gardes).filter(([nom]) => nom.includes('-voix-'));
  if (paquets.length !== 1 || [...paquets[0][1]].sort().join() !== voiceManifest.paquets.map((p) => p.nom).sort().join()) fail(`voix : ce qui est gardé n’est pas la liste des paquets (${paquets.map(([nom, l]) => `${nom} : ${l.length}`)})`);
  const nombre = Object.values(gardes).flat().length;
  if (nombre > 600) fail(`${nombre} fichiers gardés sur l’appareil : l’app resterait blanche au lancement sur iPhone`);
  // lancement suivant : tout est là, rien à retélécharger
  demandes = 0;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(1500);
  if (demandes || await page.locator('.voice-progress').count()) fail('voix : des sons retéléchargés alors qu’ils sont déjà là');
  // des sons lus dans les paquets gardés, sans réseau : le début, la fin, et chacun à sa taille
  const tailles = voiceManifest.paquets.flatMap(({ sons }) => [sons[0], sons[Math.floor(sons.length / 2)], sons.at(-1)]);
  const mauvais = await page.evaluate(async (list) => {
    const out = [];
    for (const [file, taille] of list) {
      const octets = new Uint8Array(await (await fetch(`voix/${file}`)).arrayBuffer());
      if (octets.length !== taille || octets[0] !== 0xff || (octets[1] & 0xe0) !== 0xe0) out.push(file);
    }
    return out;
  }, tailles);
  if (mauvais.length) fail(`sons mal découpés : ${mauvais.slice(0, 3).join(', ')} (${mauvais.length})`);
  if (demandes) fail(`voix : ${demandes} paquets redemandés au site alors qu’ils sont gardés`);
  page.off('request', noter);
  await page.evaluate(() => { window.__telechargerVoix = false; });
  console.log(`✔ voix : ${files.size} sons téléchargés en ${voiceManifest.paquets.length} paquets (${(voiceManifest.octets / 1e6).toFixed(0)} Mo) en ${((Date.now() - started) / 1000).toFixed(0)} s, barre « ${during} » puis « ${after} »`);
}
await page.click('.top-bar .icon-btn'); // Son et voix → la liste des Réglages
await page.click('[data-tab="enfants"]');
await page.click('[data-edit="alice"]');
await page.setInputFiles('[data-photo-input="alice"]', 'app/icons/icon-512.png');
await page.waitForSelector('.toast');
if (!(await page.locator('[data-photo-row="alice"] .avatar-photo img').count())) fail('photo non affichée');
await page.reload();
await goProfiles(page);
if (!(await page.locator('[data-profile="alice"] .avatar-photo img').count())) fail('photo non conservée après rechargement');
if (await page.locator('[data-profile="lucas"] .avatar-photo').count()) fail('la photo d’Alice est apparue chez Lucas');
await shot('08-qui-joue-photo');
await enterParents(page); // le code, à chaque entrée
await page.click('[data-tab="enfants"]');
await page.click('[data-edit="alice"]');
await page.click('[data-photo-row="alice"] .link-action');
await page.waitForSelector('.toast');
if (await page.locator('[data-photo-row="alice"] .avatar-photo').count()) fail('le dessin n’est pas revenu');
console.log('✔ réglages (photo enregistrée automatiquement, version, journal, crédits)');

// vos voix pour les histoires : enregistrer une histoire, puis l'entendre dans le jeu
await checkRecordings(page);

// sauvegarde de la progression : un fichier, puis tout retrouvé après un effacement complet
await checkBackup(page);
await checkRetour(page);

// vérifier l'affichage : chaque niveau des jeux des enfants sur cet écran
await checkVerif(page);

// hors ligne (mode avion) : le service worker doit servir l'app et tous les jeux sans réseau
await checkOffline(context, page);
await context.close();
}

/**
 * En pleine publication, Cloudflare donne encore d'anciens fichiers à leur adresse habituelle : une première visite
 * finit sur la version entière, et une app installée ne prend la nouvelle que si tous ses fichiers sont les bons.
 */
async function checkPublication() {
  const port = PORT + 13;
  const config = readFileSync(new URL('../app/js/config.js', import.meta.url), 'utf8');
  const version = (numero) => config.replace(`version: '${APP.version}',`, `version: '${numero}',`);
  let anciens = 0;
  const replaced = new Map([['/js/config.js', (url) => {
    if (url.includes('?v=')) return config;
    anciens++;
    return version('0.0.1');
  }]]);
  const server = await startServer(port, undefined, { cacheControl: 'public, max-age=14400', replaced });
  const context = await newContext({ width: 390, height: 844 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`publication : ${e.message}`));
  // un enfant déjà là : « Qui joue ? » dès l'arrivée, où la page peut se recharger
  const enfants = defaultStore();
  addChild(enfants, { name: 'Lou', look: 'fille', grade: 'CP' });
  await context.addInitScript(([cle, valeur]) => localStorage.setItem(cle, valeur), [STORAGE_KEY, JSON.stringify(storeSnapshot(enfants))]);
  let ouvertures = 0;
  page.on('framenavigated', () => { ouvertures++; });
  await page.goto(`http://localhost:${port}/`);
  const attendre = (numero, quoi) => page.waitForFunction((n) => document.querySelector('.profiles [data-version]')?.dataset.version === n, numero, { timeout: 20000 })
    .catch(async () => fail(`publication : ${quoi} : version ${numero} attendue, ${await page.getAttribute('[data-version]', 'data-version').catch(() => 'aucune')} affichée`));
  await attendre(APP.version, 'première visite avec un ancien fichier');
  if (!anciens || ouvertures !== 2) fail(`publication : ${anciens} anciens fichiers donnés, page ouverte ${ouvertures} fois (2 attendues)`);

  // une nouvelle version dont un fichier reste ancien, quelle que soit l'adresse : rien ne change
  const nouveau = version('9.9.3');
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8').replace(/const VERSION = '[^']+';/, "const VERSION = 'v-essai-3';")
    .replace(/'js\/config\.js': '[^']+'/, `'js/config.js': '${createHash('sha256').update(nouveau).digest('hex').slice(0, 12)}'`);
  replaced.set('/sw.js', sw);
  let demandes = 0;
  replaced.set('/js/config.js', () => { demandes++; return config; });
  const revenir = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await revenir();
  // l'installation commence, puis échoue
  const installe = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return Boolean(r.installing || r.waiting); });
  for (let i = 0; i < 50 && !(await installe()); i++) await page.waitForTimeout(100);
  for (let i = 0; i < 200 && (await installe()); i++) await page.waitForTimeout(100);
  if (demandes < 4) fail(`publication : l'ancien fichier n'a été redemandé que ${demandes} fois`);
  await page.reload();
  await attendre(APP.version, 'mise à jour avec un fichier de la version d’avant');
  // le serveur a fini : la nouvelle version arrive, entière
  replaced.set('/js/config.js', nouveau);
  await revenir();
  await attendre('9.9.3', 'publication terminée');
  await context.close();
  server.close();
  console.log('✔ publication en cours : première visite rechargée sur la version entière ; une mise à jour incomplète n’est pas installée, puis reprise');
}

/** Mode avion : après une première visite avec réseau, chaque jeu s'ouvre sans connexion. */
async function checkOffline(context, page) {
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // la page est maintenant servie par le service worker
  const failed = [];
  let clipsMissing = 0;
  // un son de la voix naturelle pas encore téléchargé : la voix de l'appareil le remplace (vérifié plus bas)
  const onFail = (request) => {
    if (/\/voix\/(fr|en)\/[0-9a-f]+\.mp3$/.test(request.url())) clipsMissing++;
    // blob: : en mémoire, pas un fichier ; ERR_ABORTED : requête coupée par le changement de page
    else if (!request.url().startsWith('blob:') && request.failure()?.errorText !== 'net::ERR_ABORTED') failed.push(request.url());
  };
  page.on('requestfailed', onFail);
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.welcome, .profiles, .home');
  for (const game of GAMES) {
    await setStore(page, `store.profiles['alice'].grade = '${gradeFor(game.id)}';`);
    await page.evaluate(() => { window.__spoken = []; });
    await openGame(page, game).catch(async (error) => {
      // ce qu'affiche la page à ce moment-là, pour comprendre sans pouvoir rejouer
      const seen = await page.evaluate(() => `${document.querySelector('main')?.className || '(aucun écran)'} : ${document.body.innerText.slice(0, 200)}`).catch(() => '?');
      fail(`hors ligne : ${game.id} ne s'ouvre pas (${page.url()} ; ${seen.replace(/\s+/g, ' ')}) : ${error.message.split('\n')[0]}`);
    });
    await page.waitForSelector('.choices');
    if (await page.locator('.choices').count() !== 1) fail(`hors ligne : ${game.id} ne s'affiche pas`);
    // la consigne est dite : par la voix naturelle si ses sons sont là, sinon par la voix de l'appareil
    await page.waitForFunction(() => (window.__spoken || []).length > 0 || (window.__clips || []).length > 0, null, { timeout: 15000 })
      .catch(() => fail(`hors ligne : ${game.id}, la consigne n'est pas dite`));
  }
  await context.setOffline(false);
  page.off('requestfailed', onFail);
  if (failed.length) fail(`hors ligne, fichiers introuvables : ${[...new Set(failed)].join(', ')}`);
  console.log(`✔ mode avion : l'app et les ${GAMES.length} jeux s'ouvrent sans réseau, consignes dites`
    + (clipsMissing ? ` (${clipsMissing} sons pas encore téléchargés : voix de l'appareil)` : ''));
}

/**
 * Mise à jour : une app installée (iPhone, écran d'accueil) reçoit une nouvelle version sans être
 * réinstallée, même si le serveur laisse le navigateur garder ses fichiers 4 heures (comme un CDN :
 * Cache-Control: max-age=14400) ; au retour dans l'app, elle se recharge sur « Qui joue ? » ou
 * l'accueil, jamais au milieu d'une partie.
 */
async function checkUpdate() {
  const port = PORT + 11;
  const base = `http://localhost:${port}/`;
  const replaced = new Map();
  const server = await startServer(port, undefined, { cacheControl: 'public, max-age=14400', replaced });
  // une nouvelle version publiée : le service worker et le numéro de version changent
  const publish = (tag, version) => {
    const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
    const config = readFileSync(new URL('../app/js/config.js', import.meta.url), 'utf8');
    const nouveau = config.replace(`version: '${APP.version}',`, `version: '${version}',`);
    const empreinte = createHash('sha256').update(nouveau).digest('hex').slice(0, 12);
    replaced.set('/js/config.js', nouveau);
    replaced.set('/sw.js', sw.replace(/const VERSION = '[^']+';/, `const VERSION = '${tag}';`).replace(/'js\/config\.js': '[^']+'/, `'js/config.js': '${empreinte}'`));
  };
  const context = await newContext({ width: 390, height: 844 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`mise à jour : ${e.message}`));
  await page.goto(base);
  await page.evaluate(async (key) => {
    const { defaultStore, addChild, storeSnapshot } = await import('./js/storage.js');
    const store = defaultStore();
    addChild(store, { name: 'Lou', look: 'fille', grade: 'CP' });
    localStorage.setItem(key, JSON.stringify(storeSnapshot(store)));
  }, STORAGE_KEY);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // la page est maintenant servie par le service worker
  await page.waitForSelector('.profiles');
  const shown = () => page.getAttribute('.profiles [data-version]', 'data-version');
  if ((await shown()) !== APP.version) fail(`mise à jour : version ${await shown()} au lieu de ${APP.version}`);
  // retour dans l'app (elle était en arrière-plan) : elle demande au serveur s'il y a du nouveau
  const backInApp = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  // 1. sur « Qui joue ? » : la nouvelle version s'affiche toute seule
  publish('v-essai-1', '9.9.1');
  await backInApp();
  await page.waitForFunction(() => document.querySelector('.profiles [data-version]')?.dataset.version === '9.9.1', null, { timeout: 20000 })
    .catch(async () => fail(`mise à jour : au retour dans l'app, toujours la version ${await shown()} (9.9.1 publiée)`));

  // 2. pendant une partie : pas de rechargement ; il attend le retour à l'accueil
  await page.click('.profile-card, [data-profile]');
  await page.waitForSelector('.home');
  await page.click('[data-domain="maths"]');
  await page.click('[data-game="compter"]');
  await page.waitForSelector('.screen.play');
  await page.evaluate(() => { window.__avantMiseAJour = true; });
  const changed = page.evaluate(() => new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })));
  publish('v-essai-2', '9.9.2');
  await backInApp();
  await changed;
  await page.waitForTimeout(1500);
  if (!(await page.evaluate(() => window.__avantMiseAJour === true && Boolean(document.querySelector('.screen.play'))))) {
    fail('mise à jour : l’app s’est rechargée au milieu d’une partie');
  }
  await page.click('.top-bar .icon-btn'); // fin de la partie : la liste des jeux, toujours pas rechargée
  await page.waitForSelector('.screen:not(.play) .game-card, [data-game]');
  if (!(await page.evaluate(() => window.__avantMiseAJour === true))) fail('mise à jour : l’app s’est rechargée sur la liste des jeux');
  await page.click('.top-bar .icon-btn'); // puis l'accueil, où l'app se recharge (et y revient)
  await page.waitForFunction(() => !window.__avantMiseAJour && document.querySelector('.home'), null, { timeout: 20000 })
    .catch(() => fail('mise à jour : l’app ne s’est pas rechargée au retour à l’accueil'));
  const version = await page.evaluate(async () => (await import('./js/config.js')).APP.version);
  if (version !== '9.9.2') fail(`mise à jour : version ${version} après le retour à l'accueil (9.9.2 publiée)`);
  await context.close();
  server.close();
  console.log('✔ mise à jour : une nouvelle version publiée est prise au retour dans l’app (fichiers gardés 4 h par le navigateur), jamais pendant une partie');
}

// ---------------------------------------------------------------- Accessibilité (PARTS=a11y)

// Sur les écrans principaux : contrastes de chaque texte et des champs (scripts/a11y-audit.mjs),
// règles WCAG 2.1 A et AA d'axe-core, titre de la page, zoom permis, et au clavier : chaque
// élément atteint par Tab a un contour de focus visible, et on n'est jamais coincé.
// A11Y_DETAILS=1 : liste aussi les textes non mesurables (sur image, dans un dessin).
const require = createRequire(import.meta.url);
const AUDIT_SOURCE = auditSource(readFileSync(new URL('./a11y-audit.mjs', import.meta.url), 'utf8'));
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Un écran par forme d'exercice (et un jeu d'anglais, une histoire, un jeu de sciences). */
const A11Y_GAMES = [
  ['syllabes-rythme', 1], ['rimes', 1], ['ecrire', 1], ['panier', 1], ['patates', 1], ['relier', 1], ['calcul', null],
  ['trous', 1], ['droite-numerique', 2], ['fractions', 2], ['partage', 1], ['addition-posee', 1], ['puzzle', 1],
  ['memory', 1], ['coloriage-magique', 1], ['points', 1], ['sudoku', 1], ['picross', 1], ['symetrie', 1],
  ['labyrinthe', 1], ['labyrinthe-rond', 1], ['chemin-nombres', 1], ['regle-horloge', 1], ['monnaie', 3],
  ['carte-monde', 1], ['ranger', 1], ['dictee', 1], ['fluence', 3],
  ...['histoires', 'anglais', 'sciences'].map((domain) => [GAMES.find((g) => g.domain === domain && !g.paliers)?.id, 1]),
].filter(([id]) => id && findGame(id));

async function a11yPart() {
  const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const context = await newContext({ width: 390, height: 844 });
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' }); // pas de texte mesuré au milieu d'un fondu
  page.on('pageerror', (e) => errors.push(`accessibilité : ${e.message}`));
  const problems = [];
  const skipped = new Set();
  const titles = new Map();
  let texts = 0;
  let tabs = 0;

  const contrasts = async (name) => {
    const result = await page.evaluate(`(() => { ${AUDIT_SOURCE}\nreturn auditPage(); })()`);
    texts += result.checked;
    for (const f of result.failures) {
      problems.push(`${name} : ${f.kind} ${f.label} ${f.ratio}:1 < ${f.need}:1 (${f.color} sur ${f.background}${f.size ? `, ${f.size} px ${f.weight >= 700 ? 'gras' : ''}` : ''})`);
    }
    for (const s of result.skipped) skipped.add(`${name} : ${s}`);
  };
  const audit = async (name) => {
    await page.waitForTimeout(250);
    // 1. contrastes
    await contrasts(name);
    // 2. axe-core, règles WCAG 2.1 A et AA
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(AXE_SOURCE);
    const violations = await page.evaluate(async (tags) => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
      return r.violations.map((v) => `${v.id} (${v.impact}) : ${v.help} → ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`
        + (v.nodes.length > 4 ? ` (+${v.nodes.length - 4})` : ''));
    }, AXE_TAGS);
    for (const v of violations) problems.push(`${name} : axe ${v}`);
    // 3. titre de la page : il nomme l'écran
    const title = await page.title();
    if (!title.includes(' – ')) problems.push(`${name} : le titre de la page ne nomme pas l'écran (« ${title} »)`);
    titles.set(name, title);
    // 4. clavier : Tab parcourt l'écran, chaque élément montre son focus, et on ressort (pas de piège)
    const positive = await page.$$eval('[tabindex]', (els) => els.filter((el) => el.tabIndex > 0).map((el) => el.outerHTML.slice(0, 60)));
    if (positive.length) problems.push(`${name} : tabindex positif (ordre de tabulation forcé) : ${positive.join(', ')}`);
    await page.evaluate(() => document.activeElement?.blur());
    const seen = [];
    let stuck = 0;
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      tabs++;
      const id = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        el.dataset.a11yTab = el.dataset.a11yTab || String(Math.random());
        return el.dataset.a11yTab;
      });
      if (id === null) break; // sorti de la page : retour au début
      if (seen.includes(id)) {
        if (id === seen[0]) break; // un tour complet
        if (id === seen[seen.length - 1] && ++stuck >= 2) {
          problems.push(`${name} : piège au clavier (Tab reste sur le même élément)`);
          break;
        }
        continue;
      }
      seen.push(id);
      const focus = await page.evaluate(`(() => { ${AUDIT_SOURCE}\nreturn focusProblem(); })()`);
      if (focus) problems.push(`${name} : ${focus}`);
    }
    await page.evaluate(() => document.activeElement?.blur());
  };

  // zoom du navigateur permis
  await page.goto(BASE);
  const viewport = await page.getAttribute('meta[name=viewport]', 'content');
  if (/maximum-scale|user-scalable\s*=\s*(no|0)/i.test(viewport)) problems.push(`zoom bloqué : <meta name="viewport" content="${viewport}">`);
  if ((await page.getAttribute('html', 'lang')) !== 'fr') problems.push('la langue de la page n’est pas « fr »');

  // premier lancement : création des profils (avec le message d'erreur du prénom manquant)
  await page.waitForSelector('.welcome');
  await audit('bienvenue');
  await page.click('.child-submit');
  await page.waitForSelector('.form-error:not(:empty)');
  await audit('bienvenue, prénom manquant');
  await page.fill('[data-field="name"]', 'Alice');
  await page.click('[data-grade="CP"]');
  await page.click('.child-submit');
  await audit('bienvenue, un enfant ajouté');
  await page.click('.add-another');
  await page.fill('[data-field="name"]', 'Lucas');
  await page.click('[data-look="garcon"]');
  await page.click('[data-grade="MS"]');
  await page.click('.child-submit');
  await page.click('.start-btn');
  await page.waitForSelector('.profiles');
  await setStore(page, 'store.settings = { sessionLength: 5 };');
  await page.reload();
  await page.waitForSelector('.profiles');
  await audit('Qui joue ?');
  await pickDuo(page, ['alice', 'lucas']);
  await audit('jouer à deux');
  // jouer ensemble : trois joueurs, le choix puis une question (portraits, pastilles des scores)
  await addKids(page, MORE_KIDS.slice(0, 1));
  await pickDuo(page, ['alice', 'lucas', 'lou']);
  await audit('jouer ensemble');
  await page.click('.duo-go');
  await page.waitForSelector('.duo-play .choices');
  await audit('jouer ensemble, une question');
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.profiles');
  await removeKids(page, ['lou']);

  // accueil et rubriques
  await goProfile(page, 'alice');
  await audit('accueil');
  for (const domain of DOMAINS) {
    await goProfile(page, 'alice');
    if (!(await page.locator(`[data-domain="${domain.id}"]`).count())) continue;
    await page.click(`[data-domain="${domain.id}"]`);
    await audit(`rubrique ${domain.title}`);
  }
  // la boîte à outils : la liste, puis chaque outil (une de ses classes), en libre et pendant un défi
  await goProfile(page, 'alice');
  await page.click('[data-domain="outils"]');
  await audit('rubrique Outils');
  for (const outil of OUTILS) {
    await setStore(page, `store.profiles['alice'].grade = '${outil.classes.includes('CP') ? 'CP' : outil.classes[0]}';`);
    await goProfile(page, 'alice');
    await page.click('[data-domain="outils"]');
    await page.click(`[data-outil="${outil.id}"]`);
    await page.waitForSelector('.screen.outil');
    await audit(`outil ${outil.titre}`);
    if (await page.locator('[data-defi]').count()) {
      await page.click('[data-defi]');
      await page.click('[data-verifier]');
      await audit(`outil ${outil.titre}, défi`);
    }
  }
  await setStore(page, "store.profiles['alice'].grade = 'CP';");
  // sur les petits écrans, les textes rapetissent : le texte blanc des tuiles doit rester lisible
  for (const size of [{ width: 375, height: 667 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(size);
    await goProfile(page, 'alice');
    await audit(`accueil ${size.width}×${size.height}`);
    await page.click('[data-domain="maths"]');
    await audit(`rubrique Nombres et calcul ${size.width}×${size.height}`);
  }
  // zoom à 400 % d'un écran d'ordinateur (320 points de large) : rien ne déborde en largeur (RGAA 10.11)
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [name, open] of [
    ['accueil', () => goProfile(page, 'alice')],
    ['rubrique', async () => { await goProfile(page, 'alice'); await page.click('[data-domain="francais"]'); }],
    ['jeu', async () => { await openGame(page, findGame('compter')); await page.waitForSelector('.choices'); }],
    ['outil', async () => { await goProfile(page, 'alice'); await page.click('[data-domain="outils"]'); await page.click('[data-outil="cadre-dix"]'); }],
    ['suivi', async () => { await openParents(page); await page.click('.skill-domain > summary'); await page.click('.skill-domain[open] .game-row > summary'); }],
    ['fiche d’un enfant', async () => {
      await openParents(page);
      await page.click('[data-tab="enfants"]');
      await page.click('[data-edit="alice"]');
      for (const id of ['temps', 'a11y', 'sons', 'jeux', 'donnees']) await openFold(page, id);
    }],
    ['réglages', async () => { await openParents(page); await page.click('[data-tab="reglages"]'); await page.waitForSelector('.settings'); }],
    ['réglages, son et voix', () => openSettings(page, 'son')],
  ]) {
    await open();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 1) problems.push(`${name} 320×568 : la page déborde en largeur de ${wide} px (zoom 400 %)`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // « Aller au contenu » : premier arrêt de Tab, il saute la barre du haut
  await goProfile(page, 'alice');
  await page.keyboard.press('Tab');
  if (!(await page.evaluate(() => document.activeElement?.matches('.skip-link')))) problems.push('accueil : « Aller au contenu » n’est pas le premier arrêt de Tab');
  await page.keyboard.press('Enter');
  if (!(await page.evaluate(() => document.activeElement?.matches('.home-hero')))) problems.push('accueil : « Aller au contenu » ne mène pas au contenu');
  await page.keyboard.press('Tab');
  if (await page.evaluate(() => Boolean(document.activeElement?.closest('.top-bar')))) problems.push('accueil : après « Aller au contenu », Tab revient dans la barre du haut');
  await goProfile(page, 'alice');
  await page.click('[data-domain="maths"]');
  await page.click('[data-levels="calcul"], [data-levels="compter"]');
  await page.waitForSelector('.level-list');
  await audit('choix du niveau');
  await goProfile(page, 'alice');
  await page.click('[data-domain="maths"]');
  await page.click('[data-game="calcul"]');
  await page.waitForSelector('.palier-tile');
  await audit('carte des paliers');

  // un écran de jeu par forme d'exercice
  for (const [id, level] of A11Y_GAMES) {
    const game = findGame(id);
    const grade = gradeFor(id, level) || gradeFor(id) || 'CE1';
    await setStore(page, `store.profiles['alice'].grade = '${grade}';`
      + (level ? ` store.profiles['alice'].games['${id}'] = { level: ${level} };` : ''));
    await openGame(page, game);
    await page.waitForSelector('.choices');
    const kind = await page.evaluate(() => globalThis.__lc?.question?.interaction || 'choix');
    await audit(`jeu ${id} (${kind})`);
  }
  // corriger en expliquant : l'encart affiché après une première erreur (boîtes de 10, phrase à tester)
  for (const [id, level] of [['faire-dix', 4], ['homophones', 5]]) {
    await setStore(page, `store.profiles['alice'].grade = '${gradeFor(id, level) || 'CE1'}'; store.profiles['alice'].games['${id}'] = { level: ${level} };`);
    await openGame(page, findGame(id));
    await page.waitForSelector('.choices');
    await page.evaluate(() => {
      const q = globalThis.__lc.question;
      [...document.querySelectorAll('.choice')].find((b) => b.dataset.value !== String(q.answer)).click();
    });
    await page.waitForSelector('.explain');
    await audit(`jeu ${id}, explication après une erreur`);
  }
  // une mauvaise réponse (message « Essaie encore ! », bouton barré), puis la partie jusqu'au bout
  const compter = findGame('compter');
  await setStore(page, `store.profiles['alice'].grade = 'CP'; store.profiles['alice'].games.compter = { level: 1 };`);
  await openGame(page, compter);
  await page.waitForSelector('.choices');
  const wrong = await page.evaluate(() => {
    const q = globalThis.__lc.question;
    return q.choices.find((c) => c.value !== q.answer).value;
  });
  await page.click(`.choice[data-value="${wrong}"]`);
  await page.waitForSelector('.try-again');
  await audit('jeu, mauvaise réponse');
  for (let i = 0; i < 10 && !(await page.locator('.screen.results').count()); i++) {
    const answer = await page.evaluate(() => globalThis.__lc.question.answer);
    await page.click(`.choice[data-value="${answer}"]`);
    await page.waitForSelector('.screen.results, .feedback .praise');
    // la bonne réponse ne reste qu'un instant : seulement ses contrastes (« Bravo ! », bouton vert)
    if (i === 0) await contrasts('jeu, bonne réponse');
    await page.waitForSelector(`.screen.results, .choices:not(.answered)`, { timeout: 8000 });
  }
  await page.waitForSelector('.screen.results');
  await audit('fin de partie');
  // lire à voix haute : la feuille de lecture (un mot raté, barré), le dernier mot lu, puis le résultat (après la fin de partie : même titre de page)
  await setStore(page, `store.profiles['alice'].grade = 'CP'; store.profiles['alice'].games.fluence = { level: 3 };`);
  await openGame(page, findGame('fluence'));
  await page.click('.fl-start');
  await page.waitForSelector('.fluence-zone[data-phase="read"]');
  await page.click('.fl-word[data-word="1"]');
  await audit('jeu fluence, lecture');
  await page.click('.fl-stop');
  await page.click('.fl-word[data-word="5"]');
  await audit('jeu fluence, dernier mot lu');
  await page.click('.fl-ok');
  await page.waitForSelector('.screen.results');
  await audit('jeu fluence, résultat');

  // album, personnage
  await goProfile(page, 'alice');
  await page.click('.domain-album');
  await page.waitForSelector('.album');
  await audit('album');
  await goProfile(page, 'alice');
  await page.click('[data-dress]');
  await audit('personnage');

  // espace parents : la barrière (le calcul et le choix du code la première fois, puis le code),
  // puis chaque onglet
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key));
    delete store.settings.parentCode;
    localStorage.setItem(key, JSON.stringify(store));
  }, STORAGE_KEY);
  await goProfiles(page); // l'app rechargée, sur « Qui joue ? »
  await page.click('.parent-btn');
  await page.waitForSelector('.gate[data-gate="calcul"]');
  await audit('espace parents, calcul');
  await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question'))));
  await page.click('.gate-form button[type="submit"]');
  await page.waitForSelector('.gate[data-gate="nouveau"]');
  await audit('espace parents, choix du code');
  await passGate(page);
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForSelector('.gate[data-gate="code"]');
  await audit('espace parents, code parental');
  // code oublié : l'attente de 5 minutes (le retour l'annule)
  await page.click('.gate-forgot');
  await page.waitForSelector('.gate[data-gate="calcul"]');
  await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question'))));
  await page.click('.gate-form button[type="submit"]');
  await page.waitForSelector('.gate[data-gate="patience"]');
  await audit('espace parents, code oublié');
  await page.click('.top-bar .icon-btn');
  await goProfiles(page);
  await page.click('.parent-btn');
  await passGate(page);
  // une matière et un de ses jeux dépliés (le choix du niveau)
  await page.click('.skill-domain > summary');
  await page.click('.skill-domain[open] .game-row > summary');
  await audit('espace parents, suivi');
  await page.click('[data-tab="enfants"]');
  await audit('espace parents, enfants');
  await page.click('[data-edit="alice"]');
  // toutes les sections dépliées, et leurs volets
  for (const id of ['temps', 'a11y', 'sons', 'jeux', 'donnees']) await openFold(page, id);
  await page.click('.a11y-details > summary');
  await page.click('[data-a11y-preset="dyslexie"]');
  await page.click('[data-domain-games="maths"] summary');
  await page.click('[data-sons-panel="sons"] summary'); // « Sons vus en classe » : les sons et les mots-outils dépliés
  await page.click('[data-son="ou"]');
  await page.click('[data-sons-panel="outils"] summary');
  await audit('espace parents, modifier un enfant');
  await page.click('[data-a11y-preset="dyslexie"]'); // remis comme avant
  await page.click('.top-bar .icon-btn');
  await page.click('[data-tab="reglages"]');
  await page.waitForSelector('.settings');
  await audit('espace parents, réglages');
  for (const [id, name] of [['son', 'son et voix'], ['acces', 'accessibilité'], ['sauvegarde', 'sauvegarde'], ['vieprivee', 'vie privée'], ['apropos', 'à propos']]) {
    await page.click(`[data-settings-page="${id}"]`);
    await page.waitForSelector(`.settings-page[data-page="${id}"]`);
    await audit(`espace parents, réglages, ${name}`);
    await page.click('.top-bar .icon-btn');
    await page.waitForSelector('.settings-list');
  }
  await page.click('[data-settings-page="appareil"]');
  await page.waitForSelector('.settings-page[data-page="appareil"]');
  await audit('espace parents, réglages, cet appareil');
  // vérifier l'affichage, arrêtée aussitôt lancée : l'écran du résultat et son rapport
  await page.click('[data-verif="enfants"]');
  await page.waitForSelector('.verif-band');
  if (!(await page.evaluate(() => document.activeElement?.matches('.verif-stop')))) problems.push('vérifier l’affichage : « Arrêter » n’a pas le focus');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.verif-result');
  await audit('espace parents, vérifier l’affichage');
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.settings-page[data-page="appareil"]');
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.settings-list');
  await page.click('[data-fiches="reglages"]');
  await page.waitForSelector('.fiche-page');
  await audit('espace parents, fiches à imprimer');
  await page.click('[data-fiche-back]');
  await page.waitForSelector('.settings-list');
  await page.click('[data-settings-page="son"]');
  await page.click('[data-voices]');
  await page.waitForSelector('.voices');
  await audit('espace parents, vos voix');

  // chaque écran a son propre titre
  // (un outil pendant un défi reste le même écran : il garde son titre)
  const sameTitle = [...titles].filter(([, t], i, all) => all.findIndex(([, u]) => u === t) !== i && !/^jeu |^bienvenue|×|^outil .*, défi$/.test(all[i][0]));
  if (sameTitle.length) problems.push(`titres de page identiques : ${sameTitle.map(([n, t]) => `${n} (« ${t} »)`).join(', ')}`);

  await context.close();
  if (process.env.A11Y_DETAILS) console.log(`textes non mesurables :\n${[...skipped].join('\n')}`);
  if (problems.length) fail(`accessibilité :\n${problems.join('\n')}`);
  console.log(`✔ accessibilité : ${titles.size} écrans, ${texts} textes et champs contrastés, axe-core WCAG 2.1 A et AA sans erreur, `
    + `${tabs} appuis sur Tab sans piège, chaque focus visible (${skipped.size} textes sur image ou dessin, non mesurables)`);
}

if (PARTS.includes('a11y') && !ONLY && !PLAY) await a11yPart();

// ---------------------------------------------------------------- Accessibilité : toucher, clavier, sous-titres

/** Le centre d'un élément à l'écran. */
async function centreOf(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) fail(`accessibilité : ${selector} introuvable`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

/**
 * Toucher plutôt que glisser : répond à la question avec des clics simples seulement (jamais
 * bouton enfoncé en bougeant). Les jeux à glisser ont chacun leur façon de jouer par touchers.
 */
async function answerByTaps(page, q) {
  switch (q.interaction) {
    case 'match':
      for (let i = 0; i < q.pairs.length; i++) {
        await page.click(`[data-left="${i}"]`);
        await page.click(`[data-right="${q.pairs[i].right}"]:not([disabled])`);
      }
      return;
    case 'fill':
      for (let r = 0; r < q.equations.length; r++) {
        for (let c = 0; c < 2; c++) {
          await page.click(`.fill-box[data-row="${r}"][data-col="${c}"]`);
          await page.click(`.tile[data-value="${q.equations[r].solution[c]}"]:not(.used)`);
        }
      }
      return;
    case 'roundmaze': {
      // une case touchée à la fois, le long du chemin
      const { sectors, solution } = q.stage;
      const box = await page.locator('.rmaze-svg').boundingBox();
      const V = sectors.length * 10 + 2;
      for (const cell of solution.slice(1)) {
        let ring = 0;
        let first = 0;
        while (first + sectors[ring] <= cell) first += sectors[ring++];
        const a = 2 * Math.PI * ((cell - first + 0.5) / sectors[ring]);
        const rho = ring ? (ring + 0.5) * 10 : 0;
        await page.mouse.click(box.x + ((rho * Math.sin(a) + V) / (2 * V)) * box.width, box.y + ((V - rho * Math.cos(a)) / (2 * V)) * box.height);
      }
      return;
    }
    case 'lasso': {
      const needed = Math.floor(q.stage.count / q.stage.group) * q.stage.group;
      while ((await page.locator('.lasso-object.grouped').count()) < needed) await page.click('.lasso-object:not(.grouped):not(.picked) >> nth=0');
      await page.waitForSelector('.lasso-zone .choice');
      await page.click(`.choice[data-value="${q.answer}"]`);
      return;
    }
    case 'trace':
      // les points de passage, un par un : le suivant brille
      for (let k = 0; k < 300 && !(await page.locator('.trace-drawing.finished').count()); k++) {
        await page.mouse.click(...await centreOf(page, '.trace-stop.next'));
      }
      if (!(await page.locator('.trace-drawing.finished').count())) fail('toucher plutôt que glisser : écris au doigt, le tracé n’est pas fini');
      return;
    case 'dots':
      for (let i = 0; i < q.stage.points.length; i++) await page.mouse.click(...await centreOf(page, `.dot[data-dot="${i}"] .dot-point`));
      return;
    case 'setclock':
      await setClockWithButtons(page, q.target);
      await page.click('.setclock-zone .validate-btn');
      return;
    case 'picross':
      for (const cell of q.stage.solution.filter((c) => !q.stage.given.includes(c))) await page.click(`.pc-cell[data-cell="${cell}"]`);
      return;
    default:
      await answer(page, q, false); // des touchers seulement (boutons, cases, pièces…)
  }
}

// Un échantillon de jeux qui se jouent en glissant ou en traçant (et l'ordre, le partage, le puzzle…)
const TAP_GAMES = [
  ['relie-calculs', 1], ['trous', 1], ['labyrinthe', 1], ['labyrinthe-rond', 1], ['patates', 1], ['ecrire', 1], ['ecrire', 4],
  ['points', 1], ['regle-horloge', 1], ['droite-numerique', 2], ['picross', 1], ['partage', 1], ['puzzle', 1],
  ['coloriage-magique', 1], ['relier', 1],
];

/** Passe les touches Tab jusqu'à cet élément (comme un clavier ou un contacteur). */
async function tabTo(page, selector, label) {
  for (let k = 0; k < 150; k++) {
    if (await page.evaluate((sel) => document.activeElement?.matches(sel), selector)) return;
    await page.keyboard.press('Tab');
  }
  fail(`clavier : ${label} — impossible d’atteindre ${selector} avec Tab`);
}

/** L'élément qui a le focus clavier se voit (contour, ou trait pour un morceau de dessin). */
async function assertFocusVisible(page, label) {
  const style = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return { outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, stroke: s.strokeWidth };
  });
  if (!style.outline && !(parseFloat(style.stroke) >= 2)) fail(`clavier : ${label}, le focus ne se voit pas`);
}

async function a11yChecks() {
  const context = await newContext({ width: 375, height: 667 });
  // un doigt (ou une souris) qui bouge bouton enfoncé : c'est un glisser, interdit dans ce passage
  await context.addInitScript(() => {
    window.__drags = 0;
    window.addEventListener('pointermove', (e) => { if (e.buttons) window.__drags++; }, true);
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`accessibilité : ${e.message}`));
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  const profile = (a11y, extra = '') => setStore(page, `store.settings = { sessionLength: 5 }; store.profiles['alice'].a11y = ${JSON.stringify(a11y)}; ${extra}`);

  // 1. Toucher plutôt que glisser : chaque jeu de l'échantillon, deux questions, des clics simples seulement
  for (const [id, level] of TAP_GAMES) {
    const game = findGame(id);
    await profile({ tapOnly: true }, `store.profiles['alice'].grade = '${gradeFor(id, level)}'; store.profiles['alice'].games['${id}'] = { level: ${level} };`);
    await openGame(page, game);
    for (let i = 0; i < 2; i++) {
      const zone = await page.waitForSelector('.choices:not(.answered)');
      const q = await page.evaluate(() => globalThis.__lc.question);
      const said = await page.evaluate(() => [document.querySelector('.instruction .bubble')?.textContent || '', document.querySelector('.dots-help, .lasso-help')?.textContent || '', ...(window.__spoken || [])].join(' '));
      if (DRAG_WORDS.test(said)) fail(`toucher plutôt que glisser : ${id}, la consigne dit « ${said.match(DRAG_WORDS)[0]} »`);
      await answerByTaps(page, q);
      await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 })
        .catch(() => fail(`toucher plutôt que glisser : ${id} niveau ${level}, la question ${i + 1} n’est pas réussie avec des touchers`));
    }
    const drags = await page.evaluate(() => window.__drags);
    if (drags) fail(`toucher plutôt que glisser : ${id}, ${drags} mouvements bouton enfoncé`);
  }
  console.log(`✔ toucher plutôt que glisser : ${TAP_GAMES.length} jeux à glisser ou à tracer joués avec des clics simples seulement`);

  // 2. Au clavier, sans réglage : le labyrinthe (flèches), écris au doigt et le coloriage magique (Tab, Entrée)
  await profile({}, "store.profiles['alice'].grade = 'CP'; store.profiles['alice'].games = { labyrinthe: { level: 1 }, ecrire: { level: 3 }, 'coloriage-magique': { level: 1 } };");
  await openGame(page, findGame('labyrinthe'));
  let zone = await page.waitForSelector('.choices:not(.answered)');
  let q = await page.evaluate(() => globalThis.__lc.question);
  const { cols, solution } = q.stage;
  for (let k = 1; k < solution.length; k++) {
    const d = solution[k] - solution[k - 1];
    await page.keyboard.press(d === 1 ? 'ArrowRight' : d === -1 ? 'ArrowLeft' : d === cols ? 'ArrowDown' : 'ArrowUp');
  }
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 }).catch(() => fail('clavier : le labyrinthe ne se joue pas avec les flèches'));
  await openGame(page, findGame('ecrire'));
  zone = await page.waitForSelector('.choices:not(.answered)');
  await tabTo(page, '.trace-drawing', 'écris au doigt');
  await assertFocusVisible(page, 'écris au doigt');
  if (!/à tracer/.test(await page.getAttribute('.trace-drawing', 'aria-label'))) fail('clavier : le dessin à tracer n’a pas d’étiquette');
  for (let k = 0; k < 300 && !(await page.locator('.trace-drawing.finished').count()); k++) await page.keyboard.press('Enter');
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 }).catch(() => fail('clavier : écris au doigt ne se joue pas avec Entrée'));
  await openGame(page, findGame('coloriage-magique'));
  zone = await page.waitForSelector('.choices:not(.answered)');
  q = await page.evaluate(() => globalThis.__lc.question);
  for (const [i, z] of q.stage.zones.entries()) {
    await tabTo(page, `.magic-color[data-color="${z.c}"]`, 'coloriage magique');
    await page.keyboard.press('Enter');
    await tabTo(page, `.magic-zone[data-zone="${i}"]`, 'coloriage magique');
    if (i === 0) await assertFocusVisible(page, 'coloriage magique');
    await page.keyboard.press(' ');
  }
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 }).catch(() => fail('clavier : le coloriage magique ne se joue pas au clavier'));
  console.log('✔ clavier : labyrinthe aux flèches, écris au doigt et coloriage magique avec Tab et Entrée (focus visible)');

  // 3. Sous-titres (avec le texte très grand) : ce que dit Estelle est écrit, sans cacher les réponses
  const captionText = () => page.evaluate(() => (document.querySelector('.caption-band:not([hidden]) .caption-band-text')?.textContent || '').replace(/[  ]/g, ' ').replace(/‑/g, '-'));
  const lastSaid = () => page.evaluate(() => (window.__spoken || []).at(-1) || '');
  await profile({ captions: true, textSize: 1.3 }, "store.profiles['alice'].grade = 'CP';");
  await goProfile(page);
  await page.click('[data-domain="maths"]');
  await page.waitForFunction(() => document.querySelector('.caption-band:not([hidden]) .caption-band-text')?.textContent.includes('Choisis un jeu'), null, { timeout: 5000 })
    .catch(() => fail('sous-titres : la phrase dite sur la liste des jeux n’est pas écrite'));
  for (const [w, hgt] of [[375, 667], [667, 375], [360, 740]]) {
    await page.setViewportSize({ width: w, height: hgt });
    for (const id of ['compter', 'trous', 'labyrinthe', 'regle-horloge', 'ecrire']) {
      await openGame(page, findGame(id));
      await page.waitForSelector('.choices');
      await page.waitForFunction(() => document.querySelector('.caption-band-text')?.textContent.trim(), null, { timeout: 5000 });
      const problem = await page.evaluate(() => {
        const band = document.querySelector('.caption-band').getBoundingClientRect();
        const side = band.width < window.innerWidth - 1;
        if (document.documentElement.scrollHeight > window.innerHeight + 1) return 'la page défile';
        for (const el of document.querySelectorAll('.choices, .stage, .instruction')) {
          const r = el.getBoundingClientRect();
          if (side ? r.right > band.left + 1 : r.bottom > band.top + 1) return `${el.className} sous le bandeau`;
        }
        const text = document.querySelector('.caption-band-text');
        if (text.scrollHeight > text.clientHeight + 2) return 'texte coupé dans le bandeau';
        return null;
      });
      if (problem) fail(`sous-titres : ${id} (${w}×${hgt}) : ${problem}`);
    }
  }
  await page.setViewportSize({ width: 375, height: 667 });
  // une bonne réponse : les félicitations sont écrites
  await openGame(page, findGame('compter'));
  await page.waitForSelector('.choices:not(.answered)');
  q = await page.evaluate(() => globalThis.__lc.question);
  await page.click(`.choice[data-value="${q.answer}"]`);
  await page.waitForFunction(() => document.querySelector('.feedback .praise'));
  await page.waitForTimeout(100);
  const praise = await lastSaid();
  if (!(await captionText()).includes(praise.split(' ')[0])) fail(`sous-titres : « ${praise} » n’est pas écrit (${await captionText()})`);
  console.log('✔ sous-titres : phrases des menus, consignes et félicitations écrites ; le bandeau ne cache rien (portrait, paysage, texte très grand)');

  // 4. Niveaux d'écoute facultatifs : « Écoute et touche » disparaît, les questions d'écoute sont remplacées
  await profile({ skipListening: true }, "store.profiles['alice'].grade = 'GS'; store.profiles['alice'].games = { lettres: { level: 1 } };");
  await goProfile(page);
  await page.click('[data-domain="anglais"]');
  if (await page.locator('[data-game="ecoute"]').count()) fail('niveaux d’écoute facultatifs : « Écoute et touche » est encore proposé');
  await page.click('.top-bar .icon-btn');
  await page.click('[data-domain="francais"]');
  await page.click('[data-game="lettres"]');
  for (let i = 0; i < 3; i++) {
    zone = await page.waitForSelector('.choices:not(.answered)');
    q = await page.evaluate(() => globalThis.__lc.question);
    if (q.listenOnly || q.stage.type === 'listen') fail('niveaux d’écoute facultatifs : une question à écouter est posée');
    await answer(page, q, false);
    await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 });
  }
  console.log('✔ niveaux d’écoute facultatifs : jeu d’écoute masqué, niveaux d’écoute passés');
  await context.close();
}

// ---------------------------------------------------------------- Démonstration au premier lancement (demo.js)

/**
 * La main qui montre le geste : elle apparaît la première fois qu'un enfant ouvre un jeu au geste
 * pas évident, pas la deuxième ; le bouton « ? » la remontre ; le moindre toucher la fait partir
 * (et sert au jeu) ; des touchers seulement avec « toucher plutôt que glisser » ; sans mouvement en
 * mode calme ou avec « réduire les animations » ; rien pour un choix multiple simple.
 * (Le parcours de tous les jeux, PARTS=scenario, se joue aussi avec la main au premier lancement.)
 */
/**
 * Jamais de page vide (js/secours.js) : un fichier du démarrage qui n'arrive pas fait recharger la page ; s'il
 * n'arrive jamais, un message et un bouton. Même chose pour un fichier demandé en route : tenté deux fois.
 */
async function secoursChecks() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', serviceWorkers: 'block' });
  const page = await context.newPage();
  let echecs = 0; // combien de fois encore le fichier est interrompu
  let demandes = 0;
  const couper = (fichier) => context.route(`**/${fichier}`, (route) => {
    demandes++;
    return echecs-- > 0 ? route.abort('aborted') : route.continue();
  });
  for (const fichier of ['js/navigation.js', 'js/main.js', 'css/socle.css']) {
    await couper(fichier);
    [echecs, demandes] = [1, 0];
    await page.goto(BASE);
    await page.waitForSelector('.welcome', { timeout: 10000 }).catch(() => fail(`secours : ${fichier} interrompu une fois, la page reste vide`));
    await page.waitForFunction(() => !sessionStorage.getItem('lire-et-compter:secours'));
    if (demandes < 2) fail(`secours : ${fichier} interrompu, la page n'a pas été rechargée`);
    if (fichier.endsWith('.css')) continue;
    [echecs, demandes] = [Infinity, 0];
    await page.goto(BASE);
    await page.waitForSelector('.secours button', { timeout: 10000 }).catch(() => fail(`secours : ${fichier} n'arrive jamais, pas de message`));
    if (demandes > 6) fail(`secours : ${demandes} demandes de ${fichier}, la page se recharge sans fin`);
    await checkLayout(page, 'secours');
    echecs = 0;
    await page.click('.secours button');
    await page.waitForSelector('.welcome');
  }
  // une partie : son fichier est interrompu une fois
  await couper('js/parents/vie-privee.js');
  [echecs, demandes] = [1, 0];
  await page.click('[data-vie-privee]');
  await page.waitForSelector('.screen.vie-privee, [data-title="Vie privée"]', { timeout: 8000 }).catch(() => fail('secours : un écran interrompu une fois ne s’ouvre pas'));
  await context.close();
  console.log('✔ secours : un fichier interrompu fait recharger la page ; s’il n’arrive jamais, un message et « Réessayer »');
}

/**
 * Face ID ou Touch ID à la place du code parental (biometrie.js), avec un faux lecteur dans Chromium : proposé
 * seulement sur iPhone et iPad, une fois après le code ou dans les Réglages, puis demandé tout seul ; le code reste valable.
 */
async function biometrieChecks() {
  const ouvrir = async (userAgent) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', userAgent });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`Face ID : ${e.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    await page.goto(BASE);
    await setStore(page, `store.profiles['alice'].grade = 'CP'; store.settings = { ...store.settings, parentCode: '${TEST_CODE}' };`);
    await goProfiles(page);
    const reconnu = (oui) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: oui });
    const reglages = async () => {
      await page.click('[data-tab="reglages"]');
      await page.click('[data-settings-page="appareil"]');
      await page.waitForSelector('[data-parent-code]');
      await page.waitForTimeout(200);
    };
    return { context, page, reconnu, reglages };
  };
  const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3.1 Mobile/15E148 Safari/604.1';
  const iphone = await ouvrir(UA_IPHONE);
  const { page } = iphone;
  await page.click('.parent-btn');
  await page.waitForSelector('.gate[data-gate="code"]');
  if (await page.locator('.gate-bio').count()) fail('Face ID : demandé à la barrière sans avoir été activé');
  // après le code, l'app le propose, une seule fois ; « Non merci » entre, et la fois d'après, le code seul suffit
  const parLeCode = async () => {
    await page.fill('.gate-code', TEST_CODE);
    await page.click('.gate-form button[type="submit"]');
  };
  await page.waitForTimeout(300);
  await parLeCode();
  await page.waitForSelector('.gate[data-gate="biometrie"]');
  await page.click('[data-biometrie-bouton="plus-tard"]');
  await page.waitForSelector('.parents');
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForTimeout(300);
  await parLeCode();
  await page.waitForSelector('.parents');
  // proposé : refusé par iOS, on reste sur l'écran et on le dit ; accepté, on entre, et Face ID sert ensuite
  await page.evaluate(() => localStorage.removeItem('lire-et-compter:biometrie-proposee'));
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForTimeout(300);
  await parLeCode();
  await page.waitForSelector('.gate[data-gate="biometrie"]');
  await iphone.reconnu(false);
  await page.click('[data-biometrie-bouton="activer"]');
  await page.waitForFunction(() => /refusée ou annulée/.test(document.querySelector('.gate-error')?.textContent || ''));
  await iphone.reconnu(true);
  await page.click('[data-biometrie-bouton="activer"]');
  await page.waitForSelector('.parents');
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForSelector('.parents');
  // coupé, puis activé de nouveau dans les réglages
  await iphone.reglages();
  await page.click('[data-biometrie-bouton="couper"]');
  await page.waitForSelector('[data-biometrie-bouton="activer"]');
  await page.click('[data-biometrie-bouton="activer"]');
  await page.waitForSelector('[data-biometrie-bouton="couper"]');
  if ((await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).includes('biometrie')) fail('Face ID : la clé ne doit pas être dans les données sauvegardées');
  // reconnu : l'espace parents s'ouvre sans code
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForSelector('.parents');
  // pas reconnu : la barrière reste, le bouton le dit, le code marche encore
  await iphone.reconnu(false);
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForSelector('.gate[data-gate="code"] .gate-bio:not([disabled])');
  await page.click('.gate-bio');
  await page.waitForFunction(() => /Pas reconnu/.test(document.querySelector('.gate-error')?.textContent || ''));
  // trois mauvais codes : l'attente, que Face ID peut lever
  for (let k = 0; k < 3; k++) {
    await page.fill('.gate-code', '1357');
    await page.click('.gate-form button[type="submit"]');
  }
  await page.waitForSelector('.gate[data-gate="attente"] .gate-bio');
  await iphone.reconnu(true);
  await page.click('.gate-bio');
  await page.waitForSelector('.parents');
  // coupé : le code seul
  await iphone.reglages();
  await page.click('[data-biometrie-bouton="couper"]');
  await page.waitForSelector('[data-biometrie-bouton="activer"]');
  await goProfiles(page);
  await page.click('.parent-btn');
  await page.waitForSelector('.gate[data-gate="code"]');
  if (await page.locator('.gate-bio').count()) fail('Face ID : encore proposé après « Revenir au code seul »');
  await passGate(page);
  await iphone.context.close();
  // une famille qui commence : proposé dès que le code est choisi
  const nouveau = await ouvrir(UA_IPHONE);
  await setStore(nouveau.page, "store.settings = { ...store.settings, parentCode: '' };");
  await goProfiles(nouveau.page);
  await nouveau.page.click('.parent-btn');
  await nouveau.page.waitForSelector('.gate[data-gate="calcul"]');
  await nouveau.page.fill('.gate-input', String(gateAnswer(await nouveau.page.textContent('.gate-question'))));
  await nouveau.page.click('.gate-form button[type="submit"]');
  await nouveau.page.waitForSelector('.gate[data-gate="nouveau"]');
  await nouveau.page.waitForTimeout(300);
  await chooseCode(nouveau.page, TEST_CODE);
  await nouveau.page.waitForSelector('.gate[data-gate="biometrie"]');
  await nouveau.page.click('[data-biometrie-bouton="activer"]');
  await nouveau.page.waitForSelector('.parents');
  await nouveau.context.close();
  // ailleurs que sur iPhone et iPad : rien n'est proposé
  const android = await ouvrir('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
  await android.page.click('.parent-btn');
  await passGate(android.page);
  await android.reglages();
  if (await android.page.locator('[data-biometrie]').isVisible()) fail('Face ID : proposé sur Android');
  await android.context.close();
  console.log('✔ Face ID ou Touch ID : proposé une fois après le code, activé là ou dans les réglages, ouvre l’espace parents, le code reste valable, iPhone et iPad seulement');
}

/**
 * L'app installée sur iPhone : glisser le doigt depuis le bord gauche touche le bouton de retour de l'écran
 * (js/geste-retour.js) ; pas ailleurs, ni sur ce qu'on fait glisser dans un jeu.
 */
async function gesteChecks() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`geste retour : ${e.message}`));
  const cdp = await context.newCDPSession(page);
  const glisser = async ([x0, y0], [x1, y1]) => {
    const doigt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await doigt('touchStart', x0, y0);
    for (let i = 1; i <= 6; i++) {
      await doigt('touchMove', x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6);
      await page.waitForTimeout(20); // un point par image, comme un vrai doigt
    }
    const fleche = await page.locator('.geste-retour.pret').count();
    await doigt('touchEnd');
    await page.waitForTimeout(150);
    return fleche === 1;
  };
  const ecran = () => page.evaluate(() => document.querySelector('main').className);
  const attendu = async (selecteur, quoi) => { if (!(await page.locator(selecteur).count())) fail(`geste retour : ${quoi} (${await ecran()} affiché)`); };
  await page.goto(BASE);
  await setStore(page, "store.profiles['alice'].grade = 'CP';");
  await goProfile(page);
  const etapes = await page.evaluate(() => history.length);
  await page.click('[data-domain="maths"]');
  await page.click('[data-levels="compter"]');
  await page.click('.level-row[data-level="4"]');
  await page.waitForSelector('.play .choices');
  await glisser([200, 300], [380, 300]);
  await attendu('.play', 'un geste au milieu de l’écran a quitté le jeu');
  await page.click('.level-badge');
  await page.waitForSelector('dialog[open]');
  await glisser([4, 60], [200, 60]);
  await attendu('.play:not(:has(dialog[open]))', 'la fenêtre du niveau devait se fermer, sans quitter le jeu');
  if (!(await glisser([4, 120], [200, 130]))) fail('geste retour : la flèche ne s’est pas affichée');
  await attendu('.levels, .domain', 'depuis un jeu, la liste était attendue');
  if (!(await page.locator('.home').count())) await glisser([4, 300], [200, 300]);
  if (!(await page.locator('.home').count())) await glisser([4, 300], [200, 300]);
  await attendu('.home', 'l’accueil était attendu');
  await glisser([4, 300], [200, 300]);
  await attendu('.profiles', '« Qui joue ? » était attendu');
  await glisser([4, 300], [200, 300]);
  await attendu('.profiles', '« Qui joue ? » est le premier écran');
  if (await page.evaluate(() => history.length) !== etapes) fail('geste retour : l’historique d’iOS est touché, son propre geste s’ajouterait');
  // une étiquette à relier, amenée contre le bord : la faire glisser n'est pas un retour
  await setStore(page, "store.profiles['alice'].grade = 'MS';");
  await openGame(page, findGame('relier'));
  await page.waitForSelector('.match-item');
  await page.addStyleTag({ content: '.match-item { position: fixed !important; left: 0; top: 300px; width: 120px; }' });
  await glisser([10, 320], [220, 320]);
  await attendu('.play', 'faire glisser une étiquette a quitté le jeu');
  await context.close();
  console.log('✔ geste « précédent » dans l’app installée sur iPhone : depuis le bord gauche, écran par écran, jamais en faisant glisser une étiquette');
}

async function demoChecks() {
  const context = await newContext({ width: 375, height: 667 });
  // ce que la main a dessiné (touchers, glissés, étapes numérotées), noté au fil de l'eau
  await context.addInitScript(() => {
    window.__demo = [];
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          const cls = n.getAttribute?.('class') || '';
          if (/\bdemo-(layer|trail|ring|step|path)\b/.test(cls)) window.__demo.push(cls);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`démonstration : ${e.message}`));
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  const profile = (a11y, games = '{}') => setStore(page, `store.settings = { sessionLength: 5 };
    const kid = store.profiles['alice']; kid.grade = 'CP'; kid.a11y = ${JSON.stringify(a11y)}; kid.games = ${games}; kid.demos = [];`);
  const demoShown = (timeout = 2500) => page.waitForSelector('.demo-layer', { timeout }).then(() => true).catch(() => false);
  const demoGone = (timeout = 5000) => page.waitForSelector('.demo-layer', { state: 'detached', timeout }).then(() => true).catch(() => false);
  const handAt = () => page.$eval('.demo-hand', (el) => el.style.transform).catch(() => null);
  const drawn = () => page.evaluate(() => window.__demo.join(' '));
  const seen = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles['alice'].demos || [], STORAGE_KEY);

  // 1. Premier lancement du labyrinthe : la main glisse sur le chemin, puis s'en va d'elle-même
  await profile({}, '{ labyrinthe: { level: 1 } }');
  await openGame(page, findGame('labyrinthe'));
  await page.waitForSelector('.choices:not(.answered)');
  if (!(await demoShown())) fail('démonstration : la main n’apparaît pas au premier lancement du labyrinthe');
  if (!(await page.locator('.demo-btn').count())) fail('démonstration : pas de bouton « ? » pour la revoir');
  const pointer = await page.$eval('.demo-layer', (el) => getComputedStyle(el).pointerEvents);
  if (pointer !== 'none') fail(`démonstration : la main capte le doigt (pointer-events ${pointer})`);
  const a = await handAt();
  await page.waitForTimeout(700);
  const b = await handAt();
  if (!a || a === b) fail('démonstration : la main ne bouge pas (labyrinthe)');
  if (!(await demoGone())) fail('démonstration : la main ne disparaît pas d’elle-même');
  if (!(await drawn()).includes('demo-trail')) fail('démonstration : le labyrinthe n’est pas montré en glissant');
  if (!(await seen()).includes('labyrinthe')) fail('démonstration : « déjà vue » n’est pas retenu avec l’enfant');
  // la consigne n'est pas cachée par le bouton « ? » (il est dans le coin du personnage)
  const overlap = await page.evaluate(() => {
    const btn = document.querySelector('.demo-btn').getBoundingClientRect();
    const bubble = document.querySelector('.instruction .bubble').getBoundingClientRect();
    return btn.right > bubble.left + 1 && btn.bottom > bubble.top && btn.top < bubble.bottom;
  });
  if (overlap) fail('démonstration : le bouton « ? » cache la consigne');
  // 2. La deuxième fois : pas de main ; le bouton « ? » la remontre ; un toucher la fait partir et joue
  await openGame(page, findGame('labyrinthe'));
  const zone = await page.waitForSelector('.choices:not(.answered)');
  if (await demoShown(1800)) fail('démonstration : la main revient au deuxième lancement');
  await page.click('.demo-btn');
  if (!(await demoShown(1000))) fail('démonstration : le bouton « ? » ne remontre pas la main');
  const q = await page.evaluate(() => globalThis.__lc.question);
  await answer(page, q, false); // on joue pendant que la main montre : elle s'en va, la question est réussie
  if (!(await demoGone(300))) fail('démonstration : la main reste après un toucher');
  await page.waitForFunction((el) => !el.isConnected, zone, { timeout: 15000 })
    .catch(() => fail('démonstration : la main empêche de jouer (labyrinthe)'));
  // au clavier : le bouton « ? » est atteint avec Tab et a un nom ; une touche fait partir la main
  await page.waitForSelector('.choices:not(.answered)');
  await tabTo(page, '.demo-btn', 'bouton « ? »');
  await assertFocusVisible(page, 'bouton « ? »');
  if (!(await page.getAttribute('.demo-btn', 'aria-label'))?.includes('Montre-moi')) fail('démonstration : le bouton « ? » n’a pas de nom');
  await page.keyboard.press('Enter');
  if (!(await demoShown(1000))) fail('démonstration : le bouton « ? » ne marche pas au clavier');
  if (!(await page.textContent('.demo-layer [role="status"]').catch(() => '')).length) await page.waitForTimeout(150);
  if (!/Regarde/.test(await page.textContent('.demo-layer [role="status"]'))) fail('démonstration : rien n’est dit aux lecteurs d’écran');
  await page.keyboard.press('ArrowRight');
  if (!(await demoGone(300))) fail('démonstration : la main reste après une touche du clavier');

  // 3. Toucher plutôt que glisser : relier, des touchers seulement (pas de trait qui glisse)
  await profile({ tapOnly: true }, "{ 'relie-calculs': { level: 1 } }");
  await openGame(page, findGame('relie-calculs'));
  await page.waitForSelector('.choices:not(.answered)');
  if (!(await demoShown())) fail('démonstration : pas de main avec « toucher plutôt que glisser »');
  await demoGone();
  const tapDrawn = await drawn();
  if (tapDrawn.includes('demo-trail') || !tapDrawn.includes('demo-ring')) fail(`démonstration : toucher plutôt que glisser, la main glisse (${tapDrawn})`);

  // 4. Mode calme, puis « réduire les animations » : la main ne bouge pas, les étapes sont numérotées
  for (const [label, a11y, motion] of [['mode calme', { calm: true }, 'no-preference'], ['réduire les animations', {}, 'reduce']]) {
    await page.emulateMedia({ reducedMotion: motion });
    await profile(a11y, '{ patates: { level: 1 } }');
    await openGame(page, findGame('patates'));
    await page.waitForSelector('.choices:not(.answered)');
    if (!(await demoShown())) fail(`démonstration : pas de main en ${label}`);
    const still = await page.locator('.demo-layer.still').count();
    const steps = await page.locator('.demo-step').count();
    const h1 = await handAt();
    await page.waitForTimeout(800);
    if (!still || !steps || h1 !== (await handAt())) fail(`démonstration : en ${label}, la main bouge ou les étapes ne sont pas numérotées`);
    if (!(await demoGone())) fail(`démonstration : en ${label}, la main ne disparaît pas`);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 5. Un choix multiple simple : ni main ni bouton
  await profile({}, '{ compter: { level: 1 } }');
  await openGame(page, findGame('compter'));
  await page.waitForSelector('.choices:not(.answered)');
  if (await demoShown(1500) || await page.locator('.demo-btn').count()) fail('démonstration : une main sur un choix multiple simple');
  console.log('✔ démonstration : la main au premier lancement (pas au deuxième), « ? » la remontre, un toucher la fait partir, touchers seuls, sans mouvement en mode calme');
  await context.close();
}

// ---------------------------------------------------------------- Fiches à imprimer

// Jeux dont on vérifie la fiche imprimée (une forme d'exercice chacun) : [jeu, classe]
const FICHE_SAMPLE = [
  ['calcul', 'CP'], ['trous', 'CP'], ['relie-calculs', 'CE1'], ['ranger', 'CP'], ['heure', 'CP'], ['regle-horloge', 'CE1'],
  ['addition-posee', 'CE1'], ['sudoku', 'CE1'], ['labyrinthe', 'CE1'], ['ecrire', 'CP'], ['points', 'CP'], ['symetrie', 'CE2'],
  ['picross', 'CE1'], ['petits-textes', 'CE1'], ['vivant', 'CP'], ['drapeaux', 'CE1'], ['graphiques', 'CE1'], ['bon-mot', 'CP'],
];

/** Fiches : l'aperçu est prêt (le document en préparation a remplacé l'ancien). */
async function fichesReady(page) {
  await page.waitForFunction(() => document.querySelector('.fiche-preview:not([aria-busy]) .fiche-sheets:not(.fiche-building) > .fiche-page'));
}

/** Fiches : coche ou décoche un jeu, en ouvrant sa rubrique s'il le faut. */
async function toggleFiche(page, gameId) {
  const chip = page.locator(`[data-fiche-pick="${gameId}"]`);
  if (!(await chip.isVisible())) await page.click(`.fiche-domain:has([data-fiche-pick="${gameId}"]) > summary`);
  await chip.click();
}

/** Fiches : coche ce seul jeu, puis décoche les autres. */
async function pickOnlyFiche(page, gameId) {
  if ((await page.getAttribute(`[data-fiche-pick="${gameId}"]`, 'aria-pressed')) !== 'true') await toggleFiche(page, gameId);
  for (const id of await page.$$eval('[data-fiche-pick][aria-pressed="true"]', (bs) => bs.map((b) => b.dataset.fichePick))) {
    if (id !== gameId) await toggleFiche(page, id);
  }
  await fichesReady(page);
}

/** Les fiches imprimées : des feuilles A4 (deux pour une fiche), rien d'autre de l'écran, et rien qui dépasse. */
async function checkPrintedFiche(page, label, sheets = 2) {
  // à l'impression, la « fenêtre » a la taille de la feuille A4 (794 × 1123 points) : les règles
  // de l'écran pour les grandes tablettes (agrandissement) ne doivent rien changer
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: 'print' });
  const problem = await page.evaluate((expected) => {
    const mm = 96 / 25.4;
    const visible = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    if (visible(document.querySelector('.top-bar')) || visible(document.querySelector('.fiche-form'))) return 'les boutons de l’écran sont imprimés';
    const pages = [...document.querySelectorAll('.fiche-page')];
    if (pages.length !== expected) return `${pages.length} feuilles au lieu de ${expected}`;
    for (const [i, p] of pages.entries()) {
      const r = p.getBoundingClientRect();
      if (Math.abs(r.width - 210 * mm) > 2 || r.height > 297 * mm + 1) return `feuille ${i + 1} : ${Math.round(r.width / mm)} × ${Math.round(r.height / mm)} mm au lieu de 210 × 297 mm`;
      if (p.scrollHeight > p.clientHeight + 1) return `feuille ${i + 1} : le contenu dépasse de ${Math.round((p.scrollHeight - p.clientHeight) / mm)} mm`;
      if (r.left < -1 || r.left > 2) return `feuille ${i + 1} décalée (${Math.round(r.left)} px)`;
      for (const el of p.querySelectorAll('.ex, .ans')) {
        if (el.scrollWidth > el.clientWidth + 1) return `feuille ${i + 1} : exercice trop large (« ${el.textContent.trim().slice(0, 30)} »)`;
        const box = el.getBoundingClientRect();
        if (box.bottom > r.bottom - 4 * mm) return `feuille ${i + 1} : exercice sous la marge du bas`;
      }
    }
    if (getComputedStyle(document.querySelector('.fiche-sheets')).transform !== 'none') return 'l’aperçu réduit est imprimé réduit';
    return null;
  }, sheets);
  // le vrai PDF A4 de Chromium : une page par feuille
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
  if (process.env.FICHE_PDF) writeFileSync(`${process.env.FICHE_PDF}/${label.replace(/\W+/g, '-')}.pdf`, pdf);
  const pdfPages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize(viewport);
  if (problem) fail(`fiche ${label} : ${problem}`);
  if (pdfPages !== sheets) fail(`fiche ${label} : le PDF A4 a ${pdfPages} pages au lieu de ${sheets}`);
}

async function checkFiches() {
  const context = await newContext({ width: 390, height: 844 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`fiches : ${e.message}`));
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  // au CE1 (au CP, « Quelle heure est-il ? » n'a que l'heure pile, son 1er niveau)
  await setStore(page, "store.profiles['alice'].grade = 'CE1'; store.profiles['alice'].games = { heure: { level: 2 } }; store.profiles.lucas = store.profiles.lucas || { grade: 'MS', games: {} };");
  await openParents(page);
  // depuis le Suivi d'Alice
  await page.click('[data-child="alice"]');
  await page.click('[data-fiches="suivi"]');
  await fichesReady(page);
  if ((await page.getAttribute('main.screen', 'data-title')) !== 'Fiches à imprimer') fail('fiches : titre de l’écran');
  const info = async () => page.evaluate(() => ({
    exercises: document.querySelectorAll('.fiche-exercices .fiche-list > li').length,
    answers: document.querySelectorAll('.fiche-corrige .corrige-list > li').length,
    name: document.querySelector('.fiche-name')?.textContent,
    date: document.querySelector('.fiche-who')?.textContent,
    consigne: document.querySelector('.fiche-consigne')?.textContent,
    text: document.querySelector('.fiche-exercices')?.textContent,
    picks: [...document.querySelectorAll('[data-fiche-pick][aria-pressed="true"]')].map((b) => b.dataset.fichePick),
    level: document.querySelector('[data-fiche-level]:not([hidden])')?.value,
    scale: Number(getComputedStyle(document.querySelector('.fiche-scale')).getPropertyValue('--scale')),
  }));
  let sheet = await info();
  // à l'ouverture : le premier jeu de la liste, coché ; les rubriques fermées
  if (sheet.picks.length !== 1) fail(`fiches : ${sheet.picks.length} jeux cochés à l’ouverture au lieu d’un`);
  if (await page.locator('.fiche-domain[open]').count()) fail('fiches : une rubrique est ouverte à l’ouverture');
  if (sheet.exercises < 6 || sheet.exercises > 12) fail(`fiches : ${sheet.exercises} exercices au lieu de 6 à 12`);
  if (sheet.answers !== sheet.exercises) fail(`fiches : ${sheet.answers} corrigés pour ${sheet.exercises} exercices`);
  if (sheet.name !== 'Alice') fail(`fiches : prénom « ${sheet.name} » au lieu d’Alice`);
  if (!/Date : \S+ \d+ \S+ \d{4}/.test(sheet.date)) fail(`fiches : date absente (${sheet.date})`);
  if (!(sheet.consigne || '').replace('Consigne :', '').trim()) fail('fiches : consigne vide');
  if (!(sheet.scale > 0.3 && sheet.scale < 0.6)) fail(`fiches : l’aperçu n’est pas réduit à la largeur de l’écran (${sheet.scale})`);
  await checkLayout(page, 'fiches à imprimer (390×844)', { reachable: false });
  // le niveau proposé est celui de l'enfant (le 2e niveau de « Quelle heure est-il ? » au CE1)
  await pickOnlyFiche(page, 'heure');
  await page.waitForFunction(() => document.querySelector('.fiche-exercices .ex-stage .stage-clock'));
  sheet = await info();
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles['alice'].games.heure.level, STORAGE_KEY);
  if (sheet.picks.join() !== 'heure') fail(`fiches : jeux cochés ${sheet.picks.join()} au lieu de heure`);
  if (sheet.level !== String(saved)) fail(`fiches : niveau ${sheet.level} proposé au lieu du niveau de l’enfant (${saved})`);
  // « Autres exercices » : un nouveau tirage
  const before = sheet.text;
  await page.click('[data-fiche-new]');
  await page.waitForFunction((t) => document.querySelector('.fiche-exercices').textContent !== t, before);
  // « Imprimer ou PDF » ouvre l'impression du navigateur ; le nom du PDF dit l'enfant et le jour
  await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; window.__printTitle = document.title; }; });
  await page.click('[data-fiche-print]');
  const printed = await page.evaluate(() => [window.__printed, window.__printTitle]);
  if (printed[0] !== 1) fail('fiches : « Imprimer » n’ouvre pas l’impression');
  if (!/^Alice – fiches du \d+ \S+ \d{4}$/.test(printed[1] || '')) fail(`fiches : nom du PDF « ${printed[1]} »`);
  await checkPrintedFiche(page, 'heure');
  // plusieurs jeux : une feuille d'exercices par jeu, dans l'ordre de la liste, puis les corrigés
  // à la suite, sur aussi peu de pages que possible (des petits et des grands corrigés)
  const several = ['calcul', 'heure', 'labyrinthe', 'sudoku'];
  for (const id of several) {
    if ((await page.getAttribute(`[data-fiche-pick="${id}"]`, 'aria-pressed')) !== 'true') await toggleFiche(page, id);
    await fichesReady(page);
  }
  const doc = async () => page.evaluate(() => {
    const pages = [...document.querySelectorAll('.fiche-sheets:not(.fiche-building) > .fiche-page')];
    return {
      kinds: pages.map((p) => (p.matches('.fiche-exercices') ? `ex:${p.dataset.fiche}` : 'corrige')),
      sheets: pages.filter((p) => p.matches('.fiche-exercices')).map((p) => [p.dataset.fiche, p.querySelectorAll('.fiche-list > li').length, p.textContent]),
      parts: [...document.querySelectorAll('.fiche-corrige .corrige-part')].map((c) => [c.dataset.corrige, c.querySelectorAll('.corrige-list > li').length]),
      picks: [...document.querySelectorAll('[data-fiche-pick][aria-pressed="true"]')].map((b) => b.dataset.fichePick),
      chosen: document.querySelector('.fiche-domain:has([data-fiche-pick="calcul"]) .fiche-chosen')?.textContent,
      status: document.querySelector('.fiche-status').textContent,
    };
  });
  let all = await doc();
  const order = all.picks;
  if (order.length !== several.length || several.some((id) => !order.includes(id))) fail(`fiches : jeux cochés ${order.join()} au lieu de ${several.join()}`);
  const corrigePages = all.kinds.filter((k) => k === 'corrige').length;
  if (all.kinds.join() !== [...order.map((id) => `ex:${id}`), ...Array(corrigePages).fill('corrige')].join()) fail(`fiches : document dans le désordre (${all.kinds.join()})`);
  if (!corrigePages || corrigePages >= order.length) fail(`fiches : ${corrigePages} pages de corrigés pour ${order.length} fiches`);
  if (all.parts.map(([id]) => id).join() !== order.join()) fail(`fiches : corrigés dans le désordre (${all.parts.map(([id]) => id).join()})`);
  for (const [id, n] of all.sheets) {
    const part = all.parts.find(([pid]) => pid === id);
    if (n < 6 || !part || part[1] !== n) fail(`fiches : ${id}, ${n} exercices et ${part?.[1]} corrigés`);
  }
  // une rubrique fermée dit ses jeux cochés
  if (all.chosen !== `✓ ${findGame('calcul').title}`) fail(`fiches : la rubrique du calcul dit « ${all.chosen} »`);
  if (!all.status.includes(`${order.length} fiches`) || !all.status.includes(`${all.kinds.length} pages`)) fail(`fiches : état « ${all.status} »`);
  await checkLayout(page, 'fiches à imprimer, plusieurs jeux (390×844)', { reachable: false });
  await checkPrintedFiche(page, 'plusieurs jeux', all.kinds.length);
  // décocher un jeu ne refait pas les autres fiches
  const kept = all.sheets.filter(([id]) => id !== 'labyrinthe');
  await toggleFiche(page, 'labyrinthe');
  await fichesReady(page);
  all = await doc();
  if (all.sheets.map(([id, , text]) => `${id}${text}`).join() !== kept.map(([id, , text]) => `${id}${text}`).join()) fail('fiches : les autres fiches ont changé quand un jeu a été décoché');
  // plus aucun jeu : rien à imprimer
  for (const id of all.picks) await toggleFiche(page, id);
  await page.waitForFunction(() => !document.querySelector('.fiche-page') && document.querySelector('[data-fiche-print]').disabled);
  if (!(await page.textContent('.fiche-status')).includes('Cochez au moins un jeu')) fail('fiches : aucun jeu coché, sans explication');
  // une forme d'exercice par jeu, à l'impression (classe où le jeu est au programme)
  const kinds = [];
  for (const [gameId, grade] of FICHE_SAMPLE) {
    await setStore(page, `store.profiles['alice'].grade = '${grade}';`);
    await page.goto(BASE);
    await openParents(page);
    await page.click('[data-child="alice"]');
    await page.click('[data-fiches="suivi"]');
    await fichesReady(page);
    await pickOnlyFiche(page, gameId);
    // le plus haut niveau proposé (le plus chargé)
    const last = await page.$$eval(`[data-fiche-level="${gameId}"] option`, (opts) => opts.at(-1).value);
    await page.selectOption(`[data-fiche-level="${gameId}"]`, last);
    await fichesReady(page);
    await page.waitForTimeout(50);
    kinds.push(await page.$eval('.fiche-list > li', (li) => [...li.classList].find((c) => c.startsWith('exk-')).slice(4)));
    await checkPrintedFiche(page, `${gameId} niveau ${last}`);
  }
  // « Retour » : l'espace parents
  await page.click('[data-fiche-back]');
  await page.waitForSelector('.parents');
  // depuis les Réglages, sur un petit téléphone en paysage
  await page.setViewportSize({ width: 667, height: 375 });
  await page.click('[data-tab="reglages"]');
  await page.click('[data-fiches="reglages"]');
  await fichesReady(page);
  await checkLayout(page, 'fiches à imprimer (667×375)', { reachable: false });
  if ((await page.locator('[data-fiche-child]').count()) !== 2) fail('fiches : le choix de l’enfant manque');
  await page.click('[data-fiche-child="lucas"]');
  await page.waitForFunction(() => document.querySelector('.fiche-name')?.textContent === 'Lucas');
  await context.close();
  console.log(`✔ fiches à imprimer : aperçu, niveau de l’enfant, nouveau tirage, impression ; ${FICHE_SAMPLE.length + 1} fiches A4 de 2 pages (${[...new Set(kinds)].join(', ')}) ; ${several.length} jeux en un document (${corrigePages} page${corrigePages > 1 ? 's' : ''} de corrigés)`);
}

if (!ONLY && PARTS.includes('scenario')) await scenario();
else if (ONLY?.includes('hors-ligne')) {
  const context = await newContext({ width: 390, height: 844 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`hors ligne : ${e.message}`));
  await checkOffline(context, page);
  await context.close();
}
if ((!ONLY && PARTS.includes('scenario')) || ONLY?.includes('mise-a-jour')) {
  await checkUpdate();
  await checkPublication();
}
if ((!ONLY && PARTS.includes('scenario')) || ONLY?.includes('fiches')) await checkFiches();
// accessibilité : avec le parcours complet (PARTS=scenario), ou seule (PARTS=a11y, ou ONLY=a11y)
if ((!ONLY && (PARTS.includes('scenario') || PARTS.includes('a11y'))) || ONLY?.includes('a11y')) await a11yChecks();
// glisser depuis le bord : avec l'accessibilité et le parcours complet, ou seul (ONLY=geste)
if ((!ONLY && (PARTS.includes('scenario') || PARTS.includes('a11y'))) || ONLY?.includes('geste')) await gesteChecks();
// Face ID ou Touch ID : avec l'accessibilité et le parcours complet, ou seul (ONLY=biometrie)
if ((!ONLY && (PARTS.includes('scenario') || PARTS.includes('a11y'))) || ONLY?.includes('biometrie')) await biometrieChecks();
// jamais de page vide : avec l'accessibilité et le parcours complet, ou seul (ONLY=secours)
if ((!ONLY && (PARTS.includes('scenario') || PARTS.includes('a11y'))) || ONLY?.includes('secours')) await secoursChecks();
// la main qui montre le geste : avec le parcours complet, ou seule (ONLY=demo)
if ((!ONLY && !PLAY && PARTS.includes('scenario')) || ONLY?.includes('demo')) await demoChecks();

// ---------------------------------------------------------------- Mise en page : tous les iPhone

// Tailles d'écran (points CSS) de l'iPhone 6 à l'iPhone 17 Pro Max (portrait et paysage),
// des iPad, des principaux Android (le plus étroit : 360 points) et de grands écrans en paysage :
// 14 iPhone (dont 3 en paysage), 5 pour l'iPhone Duo, 12 iPad, 8 Android et 5 grands écrans.
const DEVICES = [
  { name: 'iPhone 6-7-8-SE', width: 375, height: 667 },
  // l'app dans Safari, pas installée : les barres du navigateur ne laissent que 547 points de haut
  // (main.js, fitShortScreen : l'accueil et les jeux sont réduits d'autant)
  { name: 'iPhone 6-7-8-SE dans Safari', width: 375, height: 547 },
  { name: 'iPhone 6-7-8 Plus', width: 414, height: 736 },
  { name: 'iPhone X-XS-11 Pro-12 mini-13 mini', width: 375, height: 812 },
  { name: 'iPhone XR-11-XS Max-11 Pro Max', width: 414, height: 896 },
  { name: 'iPhone 12-13-14', width: 390, height: 844 },
  { name: 'iPhone 12-13 Pro Max-14 Plus', width: 428, height: 926 },
  { name: 'iPhone 14 Pro-15-16', width: 393, height: 852 },
  { name: 'iPhone 14-15 Pro Max-15-16 Plus', width: 430, height: 932 },
  { name: 'iPhone 16-17 Pro-17', width: 402, height: 874 },
  { name: 'iPhone 16-17 Pro Max', width: 440, height: 956 },
  // iPhone Duo (pliant) : tailles publiées par des sites de mesure, pas par Apple (décembre 2026). Plié, puis ouvert ;
  // « dans Safari » : ce que ses barres laissent à la page
  { name: 'iPhone Duo plié', width: 466, height: 678 },
  { name: 'iPhone Duo plié dans Safari', width: 382, height: 580 },
  { name: 'iPhone Duo ouvert', width: 890, height: 626 },
  { name: 'iPhone Duo ouvert portrait', width: 626, height: 890 },
  { name: 'iPhone Duo ouvert dans Safari', width: 951, height: 543 },
  // téléphones en paysage
  { name: 'iPhone 6-7-8-SE paysage', width: 667, height: 375 },
  { name: 'iPhone 12-13-14 paysage', width: 844, height: 390 },
  { name: 'iPhone 16-17 Pro Max paysage', width: 956, height: 440 },
  { name: 'Samsung Galaxy S20-S24 paysage', width: 800, height: 360 },
  // Android (Chrome), téléphones puis tablette
  { name: 'Samsung Galaxy S8-S9, A50', width: 360, height: 740 },
  { name: 'Samsung Galaxy S20-S24, A54', width: 360, height: 800 },
  { name: 'Samsung Galaxy S23-S24 Ultra', width: 384, height: 824 },
  { name: 'Google Pixel 8a, Xiaomi Redmi', width: 393, height: 873 },
  { name: 'Google Pixel 7-8 Pro', width: 412, height: 915 },
  { name: 'Samsung Galaxy Tab S9', width: 800, height: 1280 },
  { name: 'Samsung Galaxy Tab S9 paysage', width: 1280, height: 800 },
  // iPad, en portrait puis en paysage
  { name: 'iPad mini', width: 744, height: 1133 },
  { name: 'iPad mini paysage', width: 1133, height: 744 },
  { name: 'iPad 10,2"', width: 810, height: 1080 },
  { name: 'iPad 10,2" paysage', width: 1080, height: 810 },
  { name: 'iPad 10e-11e gén., iPad Air 11"', width: 820, height: 1180 },
  { name: 'iPad 10e-11e gén., iPad Air 11" paysage', width: 1180, height: 820 },
  { name: 'iPad Pro 11"', width: 834, height: 1194 },
  { name: 'iPad Pro 11" paysage', width: 1194, height: 834 },
  { name: 'iPad Pro 12,9", iPad Air 13"', width: 1024, height: 1366 },
  { name: 'iPad Pro 12,9", iPad Air 13" paysage', width: 1366, height: 1024 },
  { name: 'iPad Pro 13" (M4)', width: 1032, height: 1376 },
  { name: 'iPad Pro 13" (M4) paysage', width: 1376, height: 1032 },
  // grands écrans en paysage (css/grand-ecran.css, fin : accueil sur toute la largeur, jeux en deux colonnes)
  { name: 'Écran de voiture (Tesla)', width: 1600, height: 900 },
  // depuis l'été 2026, le navigateur de la voiture agrandit tout : mesures de conducteurs, voiture garée
  { name: 'Tesla Model Y 2026', width: 1306, height: 735 },
  { name: 'Tesla Model 3 et Y plus anciennes', width: 773, height: 601 },
  { name: 'Ordinateur 1080p', width: 1920, height: 1080 },
  { name: 'Portable', width: 1366, height: 768 },
];

// Jeux dont la hauteur dépend du tirage (nombre de plaques, d'objets, de paquets) :
// plus de questions tirées sur le plus petit écran pour attraper le pire cas.
const STRESS = {
  dizaines: 15, compter: 8, tables: 8, 'vite-vu': 6, panier: 6, patates: 4, 'petits-textes': 8, problemes: 4, relier: 3,
  'relie-calculs': 3, trous: 3, 'ordre-histoire': 6,
};

/**
 * Un outil (outils.js) : rien ne sort de sa zone, entre la consigne et les boutons. checkLayout ne le
 * voit pas toujours : les outils se calent sur la place restante (conteneurs de taille, cqw/cqh), et
 * un contenu centré trop haut sortirait en haut, sous la consigne, sans faire défiler la page.
 */
async function checkOutilZone(page, label) {
  const problem = await page.evaluate(() => {
    const zone = document.querySelector('.outil-zone')?.getBoundingClientRect();
    if (!zone) return 'zone de l’outil absente';
    for (const el of document.querySelectorAll('.outil-zone *')) {
      if (el.closest('svg') && el.tagName !== 'svg') continue; // le dessin compte en entier
      if (el.closest('.visually-hidden, .droite-dessin, .droite-arcs')) continue; // les bonds de la grenouille passent au-dessus
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.top < zone.top - 1 || r.bottom > zone.bottom + 1 || r.left < zone.left - 1 || r.right > zone.right + 1) {
        const name = el.getAttribute('aria-label') || el.className?.baseVal || el.className || el.tagName;
        return `« ${String(name).slice(0, 40)} » sort de la zone de l’outil (${Math.round(r.top)}–${Math.round(r.bottom)} pour ${Math.round(zone.top)}–${Math.round(zone.bottom)})`;
      }
    }
    return null;
  });
  if (problem) layoutProblems.push(`${label} : ${problem}`);
}

async function checkLayout(page, label, { reachable = true } = {}) {
  const problem = await page.evaluate((mustReach) => {
    if (document.documentElement.scrollWidth > window.innerWidth) return 'la page déborde en largeur';
    for (const el of document.querySelectorAll('.choice, .key, .match-item, .tile, .fill-row, .stage > *, .palier-tile, .game-card, .domain-btn, .profile-card, .parent-tab, .look-option, .child-row, .maze-arrow, .path-cell, .order-item, .order-slot, .level-row, .level-pick, .story-text, .text-body, .sudoku-cell, .sudoku-symbol, .sym-cell, .featured-game, .domain-tile, .kid-game, .son-chip, .fiche-chip, .outil-btn, .outil-barre .big-btn, .outil-consigne')) {
      if (el.clientWidth <= 1) continue; // caché à l'écran, gardé pour le clavier (flèches du labyrinthe rond)
      if (el.closest('.choices-seek')) continue; // cherche et trouve : l'image tourne exprès dans son rond
      if (el.scrollWidth > el.clientWidth + 1) return `contenu trop large : « ${el.textContent.trim().slice(0, 30)} »`;
    }
    // cherche et trouve : chaque image de la carte reste dans l'écran. Chromium ne compte pas ce qui
    // sort de la carte (conteneur de taille) dans la largeur de la page, Safari si : la page glissait
    // de côté sur iPhone 17 (simulateur iOS)
    for (const el of document.querySelectorAll('.choices-seek .choice')) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > window.innerWidth + 1) return `image hors de l'écran sur le côté : « ${el.textContent.trim()} »`;
    }
    // sous-titres : le bandeau (en bas, ou à droite sur un téléphone en paysage) ne cache rien
    const band = document.querySelector('.caption-band:not([hidden])')?.getBoundingClientRect();
    const bottom = band && band.width >= window.innerWidth - 1 ? band.top : window.innerHeight;
    if (band && band.width < window.innerWidth - 1) {
      for (const el of document.querySelectorAll('.choices, .stage, .home-menu')) {
        if (el.getBoundingClientRect().right > band.left + 1) return `${el.className.split(' ')[0]} sous les sous-titres`;
      }
    }
    // un outil (outils-ecran.js) : ses boutons (défi, vérifier) sous l'outil
    const zone = document.querySelector('.choices, .home-menu, .profile-list, .outil-barre:not(:empty)');
    if (mustReach && zone && zone.getBoundingClientRect().bottom > bottom + 1) {
      return `boutons hors de l'écran (${Math.round(zone.getBoundingClientRect().bottom)} > ${bottom})`;
    }
    // « Jouer à deux » : le bouton « C'est parti ! » sous les portraits doit aussi être visible
    const go = document.querySelector('.duo-go');
    if (mustReach && go && go.getBoundingClientRect().bottom > window.innerHeight + 1) {
      return `« C’est parti ! » hors de l'écran (${Math.round(go.getBoundingClientRect().bottom)} > ${window.innerHeight})`;
    }
    // en paysage, le dessin est à côté des réponses : il doit aussi tenir dans l'écran
    const stage = document.querySelector('.stage, .outil-zone');
    if (mustReach && stage && stage.getBoundingClientRect().bottom > bottom + 1) {
      return `dessin hors de l'écran (${Math.round(stage.getBoundingClientRect().bottom)} > ${bottom})`;
    }
    return null;
  }, reachable);
  // on note tous les problèmes de mise en page, et on échoue à la fin avec la liste complète
  if (problem) {
    layoutProblems.push(`${label} : ${problem}`);
    // SCREENSHOTS=dossier : une capture de chaque écran fautif
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/probleme-${layoutProblems.length}-${label.replace(/[^\p{L}\d]+/gu, '-')}.png` });
  }
}
const layoutProblems = [];

/**
 * Corriger en expliquant : après une première erreur, l'encart d'explication (s'il y en a un pour
 * cette question) est dans l'écran, et les réponses restent visibles. Renvoie vrai si vérifié.
 */
async function checkExplanation(page, label) {
  const q = await page.evaluate(() => globalThis.__lc?.question);
  if (!q || !explain(q)) return false;
  if (q.interaction === 'keypad') {
    await typeNumber(page, q.answer + 1);
  } else {
    await page.evaluate((answer) => [...document.querySelectorAll('.choice')].find((b) => b.dataset.value !== String(answer))?.click(), q.answer);
  }
  await page.waitForSelector('.explain');
  // après une erreur au pavé, le « ? » tremble 0,4 s (±8 px) : la mise en page se mesure une fois
  // l'égalité immobile (sinon « 22−12=? » paraît trop large, le temps d'un tremblement)
  await page.waitForFunction(() => !document.querySelector('.shake'), null, { timeout: 2000 }).catch(() => {});
  await checkLayout(page, label);
  const problem = await page.evaluate(() => {
    const r = document.querySelector('.explain').getBoundingClientRect();
    return r.top < 0 || r.bottom > window.innerHeight + 1 ? `explication hors de l'écran (${Math.round(r.top)}–${Math.round(r.bottom)})` : null;
  });
  if (problem) layoutProblems.push(`${label} : ${problem}`);
  return true;
}

/** Les boutons de l'écran d'enregistrement restent visibles sans faire défiler. */
async function checkRecordButtons(page, label) {
  const problem = await page.evaluate(() => {
    const r = document.querySelector('.record-buttons').getBoundingClientRect();
    return r.top < 0 || r.bottom > window.innerHeight + 1 ? `boutons d’enregistrement hors de l’écran (${Math.round(r.top)}–${Math.round(r.bottom)})` : null;
  });
  if (problem) layoutProblems.push(`${label} : ${problem}`);
}

/** Vos voix : la liste des histoires, puis l'enregistrement de la plus longue (avant et après). */
async function checkVoicesLayout(page, tag) {
  await openVoices(page);
  await checkLayout(page, tag('vos voix'), { reachable: false });
  const longest = STORY_DATA.reduce((a, b) => (b.sentences.join(' ').length > a.sentences.join(' ').length ? b : a));
  await page.click(`[data-record="${longest.id}"]`);
  await page.waitForSelector('[data-rec-start]');
  await checkLayout(page, tag('enregistrer une histoire'), { reachable: false });
  await checkRecordButtons(page, tag('enregistrer une histoire'));
  await page.click('[data-rec-start]');
  await page.waitForSelector('[data-rec-stop]');
  await page.waitForTimeout(400);
  await page.click('[data-rec-stop]');
  await page.waitForSelector('[data-rec-keep]', { timeout: 5000 });
  await checkLayout(page, tag('enregistrement à garder'), { reachable: false });
  await checkRecordButtons(page, tag('enregistrement à garder'));
  return 3;
}

async function checkDevice(device, repeat, deviceIndex) {
  // découpage en morceaux (SHARD=k/n) : chaque morceau vérifie tous les appareils, mais un jeu sur n
  // (décalé selon l'appareil), et les écrans fixes d'un appareil sur n
  const mine = (key) => !SHARD || key % SHARD[1] === SHARD[0] - 1;
  const ctx = await newContext({ width: device.width, height: device.height });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${device.name} : ${e.message}`));
  const tag = (label) => `${label} (${device.name}, ${device.width}×${device.height})`;
  let checked = 0;
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  await checkLayout(page, tag('bienvenue'), { reachable: false });
  await setStore(page, "store.profiles['alice'].grade = 'CP';");

  // écrans fixes
  const screens = !ONLY || ONLY.includes('ecrans');
  if (screens && mine(deviceIndex)) {
  await goProfiles(page);
  await checkLayout(page, tag('Qui joue ?'));
  // les accueils et les rubriques de chaque classe : petite section et CE2, puis MS et CP (gardés pour la suite)
  for (const [id, grade] of [['lucas', 'PS'], ['alice', 'CE2'], ['lucas', 'MS'], ['alice', 'CP']]) {
    await setStore(page, `store.profiles['${id}'] = store.profiles['${id}'] || {}; store.profiles['${id}'].grade = '${grade}';`);
    await goProfile(page, id);
    await checkLayout(page, tag(`accueil ${id} ${grade}`));
    for (const domain of [...DOMAINS.map((d) => d.id), 'outils']) {
      if (!(await page.locator(`[data-domain="${domain}"]`).count())) continue;
      await page.click(`[data-domain="${domain}"]`);
      await checkLayout(page, tag(`liste ${domain} ${id} ${grade}`), { reachable: false });
      await page.click('.top-bar .icon-btn');
    }
  }
  // accueil avec des jeux conseillés : un seul (Lucas), puis trois aux titres longs (Alice)
  await setStore(page, "store.profiles.lucas.featured = ['coloriage-magique'];");
  await goProfile(page, 'lucas');
  await checkLayout(page, tag('accueil conseillé lucas'));
  await setStore(page, "store.profiles['alice'].featured = ['relie-calculs', 'petits-textes', 'chemin-nombres'];");
  await goProfile(page, 'alice');
  await checkLayout(page, tag('accueil conseillé alice'));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/devices/${device.width}x${device.height}-accueil-conseille.png` });
  await setStore(page, "store.profiles.lucas.featured = []; store.profiles['alice'].featured = [];");
  // jouer à deux : le choix des deux joueurs
  await pickDuo(page, ['alice', 'lucas']);
  await checkLayout(page, tag('choix du duo'));
  // jouer à six : le choix des joueurs (« C'est parti ! » dans l'écran), puis la première question.
  // A11Y : cette question est tirée au hasard parmi les jeux d'Alice ; elle l'est dans l'échantillon
  // vérifié avec ce profil (A11Y_SAMPLE), pour que le test ne dépende pas du tirage
  if (A11Y) await setStore(page, `store.profiles['alice'].hiddenGames = ${JSON.stringify(GAMES.filter((g) => !A11Y_SAMPLE.includes(g.id)).map((g) => g.id))};`);
  await addKids(page, MORE_KIDS);
  await pickDuo(page, ['alice', 'lucas', ...MORE_IDS]);
  await checkLayout(page, tag('choix à six'));
  await page.click('.duo-go');
  await page.waitForSelector('.duo-play .choices');
  await checkLayout(page, tag('partie à six'));
  await page.click('.top-bar .icon-btn');
  await page.waitForSelector('.profiles');
  await removeKids(page, MORE_IDS);
  if (A11Y) await setStore(page, "store.profiles['alice'].hiddenGames = [];");
  checked += 2;
  await goProfile(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/devices/${device.width}x${device.height}-accueil.png` });
  if (A11Y?.noTimer) {
    // défi chrono joué « sans chrono » (A11Y=noTimer) : pas de chronomètre affiché
    await setStore(page, `store.profiles['alice'].grade = '${gradeFor('tables-chrono')}';`);
    await openGame(page, findGame('tables-chrono'));
    await page.waitForSelector('.choices');
    if (await page.locator('.chrono-clock').count()) layoutProblems.push(tag('sans chrono : le chronomètre est affiché'));
    await setStore(page, "store.profiles['alice'].grade = 'CP';");
    await goProfile(page);
  }
  await page.click('[data-domain="maths"]');
  await page.click('[data-levels="calcul"], [data-levels="compter"]');
  await page.waitForSelector('.level-list');
  await checkLayout(page, tag('choix du niveau'), { reachable: false });
  await goProfile(page);
  await page.click('[data-dress]');
  await checkLayout(page, tag('personnage'), { reachable: false });
  checked += 40;
  }

  // chaque niveau de chaque jeu
  for (const [gameIndex, game] of GAMES.entries()) {
    if (game.paliers || ONLY && !ONLY.includes(game.id) || !mine(gameIndex + deviceIndex)) continue;
    // A11Y : le premier niveau, celui du milieu et le dernier
    const n = game.levels.length;
    const every = A11Y ? [...new Set([1, Math.ceil(n / 2), n])] : Array.from({ length: n }, (_, i) => i + 1);
    const levels = ECHANTILLON ? every.filter((_, i) => (i + gameIndex + deviceIndex) % 3 === 0) : every;
    for (const level of levels) {
      const grade = gradeFor(game.id, level);
      await setStore(page, `store.profiles['alice'].grade = '${grade}'; store.profiles['alice'].games['${game.id}'] = { level: ${level} };`);
      // un jeu qui alterne deux formes de questions (game.formats) : chacune est vérifiée
      for (let k = 0; k < (repeat > 1 ? STRESS[game.id] || repeat : repeat) * (game.formats || 1); k++) {
        await openGame(page, game, { format: k % (game.formats || 1) });
        await page.waitForSelector('.choices');
        await checkLayout(page, tag(`${game.id} niveau ${level}`));
        checked++;
        if (game.adult && k === 0) {
          // lire à voix haute : après la consigne pour l'adulte, la feuille de lecture, puis le dernier mot lu
          await page.click('.fl-start');
          await page.waitForSelector('.fluence-zone[data-phase="read"]');
          await page.click('.fl-word[data-word="2"]');
          await checkLayout(page, tag(`${game.id} niveau ${level} (lecture)`));
          await page.click('.fl-stop');
          await page.click('.fl-word[data-word="6"]');
          await checkLayout(page, tag(`${game.id} niveau ${level} (dernier mot lu)`));
          checked += 2;
        }
        if (k === 0 && await checkExplanation(page, tag(`${game.id} niveau ${level}, explication`))) checked++;
      }
    }
  }
  // la boîte à outils (outils.js) : chaque outil pour la première et la dernière de ses classes, en
  // libre, puis pendant un défi après « Vérifier » (la consigne et l'indice au-dessus de l'outil) ;
  // ONLY=outils (ou ONLY=<id d'un outil>) ne vérifie que la boîte à outils
  for (const [k, outil] of OUTILS.entries()) {
    if (ONLY ? !ONLY.includes(outil.id) && !ONLY.includes('outils') : !mine(k + deviceIndex)) continue;
    for (const grade of [...new Set([outil.classes[0], outil.classes.at(-1)])]) {
      await setStore(page, `store.profiles['alice'].grade = '${grade}';`);
      await goProfile(page);
      await page.click('[data-domain="outils"]');
      await page.click(`[data-outil="${outil.id}"]`);
      await page.waitForSelector('.screen.outil');
      await checkLayout(page, tag(`outil ${outil.id} ${grade}`));
      await checkOutilZone(page, tag(`outil ${outil.id} ${grade}`));
      checked++;
      if (await page.locator('[data-defi]').count()) {
        await page.click('[data-defi]');
        await page.click('[data-verifier]');
        await checkLayout(page, tag(`outil ${outil.id} ${grade}, défi`));
        await checkOutilZone(page, tag(`outil ${outil.id} ${grade}, défi`));
        checked++;
      }
    }
  }
  await setStore(page, "store.profiles['alice'].grade = 'CP';");
  if ((ONLY && !screens) || !mine(deviceIndex)) {
    if (ONLY?.includes('histoires')) checked += await checkVoicesLayout(page, tag);
    await ctx.close();
    return checked;
  }
  // calcul : un palier sur trois, les 4 formes d'exercice (pas avec ONLY=ecrans)
  await setStore(page, "store.profiles['alice'].grade = 'CP';");
  for (const palier of ONLY ? [] : CALC_PALIERS.filter((_, i) => i % 3 === 2)) {
    for (let format = 0; format < 4; format++) {
      await openGame(page, findGame('calcul'), { palier: palier.id, format });
      await page.waitForSelector('.choices');
      await checkLayout(page, tag(`calcul ${palier.id} format ${format}`));
      if (format === 0 && await checkExplanation(page, tag(`calcul ${palier.id}, explication`))) checked++;
      if (SHOTS && palier.max === 20 && format === 0) await page.screenshot({ path: `${SHOTS}/devices/${device.width}x${device.height}-calcul.png` });
      checked++;
    }
  }
  await goProfile(page);
  await page.click('[data-domain="maths"]');
  await page.click('[data-game="calcul"]');
  await checkLayout(page, tag('carte des paliers'));
  await page.goto(BASE);
  await goProfiles(page);
  await page.click('.parent-btn');
  // la barrière, la première fois : le calcul, puis le choix du code (deux champs et le bouton dans l'écran)
  await page.waitForSelector('.gate[data-gate="calcul"]');
  await checkLayout(page, tag('barrière, calcul'));
  await page.fill('.gate-input', String(gateAnswer(await page.textContent('.gate-question'))));
  await page.click('.gate-form button[type="submit"]');
  await page.waitForSelector('.gate[data-gate="nouveau"]');
  await checkLayout(page, tag('barrière, choix du code'));
  await passGate(page);
  await checkLayout(page, tag('espace parents'), { reachable: false });
  await page.click('[data-tab="enfants"]');
  await checkLayout(page, tag('enfants'), { reachable: false });
  await page.click('[data-edit="alice"]');
  // toutes les sections dépliées, et leurs volets
  for (const id of ['temps', 'a11y', 'sons', 'jeux', 'donnees']) await openFold(page, id);
  await page.click('.a11y-details > summary');
  await page.click('[data-domain-games="maths"] summary'); // « Ses jeux » : une rubrique dépliée
  await page.click('[data-sons-panel="sons"] summary'); // « Sons vus en classe » : les sons et les mots-outils dépliés
  await page.click('[data-sons-panel="outils"] summary');
  await checkLayout(page, tag('modifier un enfant'), { reachable: false });
  await page.click('.top-bar .icon-btn');
  await page.click('[data-tab="reglages"]');
  await page.waitForSelector('.settings');
  await checkLayout(page, tag('réglages'), { reachable: false });
  for (const id of ['son', 'acces', 'sauvegarde', 'appareil', 'vieprivee', 'apropos']) {
    await page.click(`[data-settings-page="${id}"]`);
    await page.waitForSelector(`.settings-page[data-page="${id}"]`);
    await checkLayout(page, tag(`réglages, ${id}`), { reachable: false });
    await page.click('.top-bar .icon-btn');
    await page.waitForSelector('.settings-list');
  }
  await page.click('[data-fiches="reglages"]');
  await page.waitForSelector('.fiche-page');
  await checkLayout(page, tag('fiches à imprimer'), { reachable: false });
  await page.click('[data-fiche-back]');
  await page.waitForSelector('.settings');
  checked += 12;
  checked += await checkVoicesLayout(page, tag);
  await ctx.close();
  return checked;
}

if (SHOTS) mkdirSync(`${SHOTS}/devices`, { recursive: true });
// 6 appareils à la fois, pour ne pas saturer la machine de test
// A11Y : tous les appareils aussi (un échantillon de jeux sur chacun)
const devices = PLAY || !PARTS.includes('layout') ? [] : DEVICES.filter((d) => !(ONLY_DEVICES || ECHANTILLON) || (ONLY_DEVICES || ECHANTILLON).includes(`${d.width}x${d.height}`));
// plus de tirages sur les deux écrans les plus petits (iPhone SE, Android 360 points)
const smallest = (d) => (d.width === 375 && d.height === 667) || (d.width === 360 && d.height === 740);
const counts = [];
for (let i = 0; i < devices.length; i += 6) {
  counts.push(...await Promise.all(devices.slice(i, i + 6).map((d, k) => checkDevice(d, smallest(d) && !ECHANTILLON ? 3 : 1, i + k))));
}
counts.forEach((n, i) => console.log(`✔ ${devices[i].name} (${devices[i].width}×${devices[i].height}) : ${n} écrans vérifiés`));

/**
 * La boîte à outils dans un navigateur (app pas installée) : ses barres prennent une part de l'écran
 * (Android dans Chrome : 360 × 640 ; l'iPhone SE dans Safari, 375 × 547, est dans DEVICES).
 * Chaque outil y tient quand même, libre et pendant un défi, pour la première et la dernière de ses classes.
 */
async function checkOutilsNavigateur(device) {
  const ctx = await newContext({ width: device.width, height: device.height });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${device.name} : ${e.message}`));
  const tag = (label) => `${label} (${device.name}, ${device.width}×${device.height})`;
  let checked = 0;
  await page.goto(BASE);
  await page.waitForSelector('.welcome');
  for (const outil of OUTILS.filter((o) => !ONLY || ONLY.includes(o.id) || ONLY.includes('outils'))) {
    for (const grade of [...new Set([outil.classes[0], outil.classes.at(-1)])]) {
      await setStore(page, `store.profiles['alice'].grade = '${grade}';`);
      await goProfile(page);
      await page.click('[data-domain="outils"]');
      await page.click(`[data-outil="${outil.id}"]`);
      await page.waitForSelector('.screen.outil');
      await checkLayout(page, tag(`outil ${outil.id} ${grade}`));
      await checkOutilZone(page, tag(`outil ${outil.id} ${grade}`));
      checked++;
      if (await page.locator('[data-defi]').count()) {
        await page.click('[data-defi]');
        await page.click('[data-verifier]');
        await checkLayout(page, tag(`outil ${outil.id} ${grade}, défi`));
        await checkOutilZone(page, tag(`outil ${outil.id} ${grade}, défi`));
        checked++;
      }
    }
  }
  await ctx.close();
  return checked;
}
// (l'iPhone SE dans Safari, 375 × 547, est l'un des appareils : ses outils y sont vérifiés)
const NAVIGATEURS = [{ name: 'Android dans Chrome', width: 360, height: 640 }];
const navigateurs = PLAY || !PARTS.includes('layout') || A11Y || (SHARD && SHARD[0] !== 1) ? []
  : NAVIGATEURS.filter((d) => !ONLY_DEVICES || ONLY_DEVICES.includes(`${d.width}x${d.height}`));
for (const d of navigateurs) console.log(`✔ boîte à outils, ${d.name} (${d.width}×${d.height}) : ${await checkOutilsNavigateur(d)} écrans vérifiés`);
if (layoutProblems.length) fail(`mise en page :\n${layoutProblems.join('\n')}`);

await browser.close();
server.close();
if (errors.length) fail(`erreurs JavaScript :\n${errors.join('\n')}`);
console.log('Tous les scénarios sont passés.');
