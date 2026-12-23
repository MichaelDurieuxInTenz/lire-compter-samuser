// La barrière de l'espace parents : code parental (ou Face ID, Touch ID : biometrie.js), calcul d'adulte, code
// oublié (règles dans code-parental.js).

import { topBar } from '../barre.js';
import {
  activerBiometrie, biometrieActive, biometrieAProposer, biometriePossible, couperBiometrie, noterProposee, verifierBiometrie,
} from '../biometrie.js';
import {
  apresErreur, attente, ATTENTE_OUBLI_MS, calculDifficile, calculOubli, CODE_LENGTH, dureeEnClair, etapeOubli, problemeCode,
} from '../code-parental.js';
import { show } from '../ecran.js';
import { homeScreen } from '../ecrans/accueil.js';
import { profileScreen } from '../ecrans/profils.js';
import { rng, save, store } from '../etat.js';
import { h } from '../render-base.js';
import { dateEnClair } from '../sauvegarde.js';

// Le verrou de la barrière (3 erreurs de suite : 30 secondes d'attente), gardé sur l'appareil :
// relancer l'app ne le lève pas
const GATE_KEY = 'lire-et-compter:barriere';
function gateState() {
  try {
    return JSON.parse(localStorage.getItem(GATE_KEY)) || {};
  } catch {
    return {};
  }
}
function setGateState(state) {
  try {
    localStorage.setItem(GATE_KEY, JSON.stringify(state));
  } catch {
    // navigation privée : le verrou ne dure que le temps de l'écran
  }
}

const BIOMETRIE_CONSEIL = 'Pour ouvrir l’espace parents sans taper le code. À éviter si votre enfant déverrouille cet appareil avec son visage, son doigt ou le code de l’appareil : il pourrait entrer aussi.';
// iOS demande où ranger la clé, et propose parfois d'abord une autre app que Mots de passe
const BIOMETRIE_CLE = 'L’appareil propose alors d’enregistrer une « clé d’accès » : choisissez « Mots de passe », puis validez.';
const REFUSEE = 'Rien n’a changé : la demande a été refusée ou annulée. Réessayez en choisissant « Mots de passe ».';

/**
 * La barrière de l'espace parents (et du temps de jeu en plus) : le code parental, à chaque fois.
 * Pas encore de code : d'abord un calcul d'adulte, pour qu'un enfant ne puisse pas choisir le code ;
 * puis on choisit le code (deux fois). Code oublié : un calcul plus dur, puis 5 minutes d'attente avant
 * de choisir le nouveau. Trois erreurs de suite : une attente (30 s, puis 2 min, 10 min, 30 min).
 * Face ID ou Touch ID, s'il est activé, ouvre à la place du code, même pendant une attente. Il est proposé une seule
 * fois, juste après le code ; ensuite, il se trouve dans les Réglages.
 * `mode` : 'code', 'calcul' ou 'nouveau' ; `why` : 'premier' (pas encore de code) ou 'oubli'.
 */
export function parentGate(next, mode = store.settings.parentCode ? 'code' : 'calcul', why = 'premier', onCancel = null) {
  const back = onCancel || (() => (store.active ? homeScreen() : profileScreen()));
  const again = (m = mode, w = why) => parentGate(next, m, w, onCancel);
  const error = h('p', { class: 'gate-error', role: 'alert' });
  const codeInput = (label) => h('input', {
    type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: CODE_LENGTH, class: 'gate-input gate-code',
    'aria-label': label, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
  });
  // chaque écran a son titre (le titre de la page, lu par les lecteurs d'écran)
  const titles = {
    code: 'Espace parents : code parental', calcul: 'Espace parents : calcul', nouveau: 'Espace parents : choix du code',
    attente: 'Espace parents : attente', patience: 'Espace parents : code oublié', biometrie: 'Espace parents : Face ID ou Touch ID',
  };
  // le code oublié abandonné (retour, ou « J'ai retrouvé le code ») : tout sera à refaire
  const cancelOubli = () => setGateState({ ...gateState(), oubli: 0 });
  const screen = (state, ...content) => show(h('main', { class: 'screen gate', 'data-gate': state, 'data-title': titles[state] },
    topBar({ onBack: state === 'patience' ? () => { cancelOubli(); back(); } : back, title: 'Espace parents' }), ...content));
  // une erreur : un essai de moins avant l'attente
  const wrong = (message, retry) => {
    const state = apresErreur(gateState(), Date.now());
    setGateState(state);
    if (attente(state, Date.now())) return again();
    error.textContent = message;
    retry();
    return null;
  };

  // Face ID ou Touch ID : un bouton, touché tout de suite à la place du parent sur l'écran du code (`seul`)
  const boutonBiometrie = (seul = false) => {
    if (!store.settings.parentCode || !biometrieActive()) return null;
    const bouton = h('button', { type: 'button', class: 'big-btn gate-bio', onclick: () => demander() }, 'Face ID ou Touch ID');
    const quitte = new AbortController();
    async function demander(aLaMain = true) {
      if (bouton.disabled) return;
      bouton.disabled = true;
      const reconnu = await verifierBiometrie(quitte.signal);
      bouton.disabled = false;
      if (!bouton.isConnected) return; // retour touché entre-temps
      if (reconnu) {
        setGateState({});
        next();
      } else if (aLaMain) error.textContent = 'Pas reconnu. Réessayez, ou tapez le code.';
    }
    if (seul) setTimeout(() => bouton.isConnected && demander(false), 50);
    const veille = setInterval(() => {
      if (bouton.isConnected) return;
      clearInterval(veille);
      quitte.abort();
    }, 500);
    return bouton;
  };

  // le bon code : on entre, après avoir proposé Face ID ou Touch ID la première fois
  let aProposer = false;
  biometrieAProposer().then((oui) => { aProposer = oui; });
  const entrer = () => {
    setGateState({});
    if (!aProposer) return next();
    noterProposee();
    const activer = h('button', {
      type: 'button', class: 'big-btn primary', 'data-biometrie-bouton': 'activer',
      onclick: async () => {
        activer.disabled = true;
        const fait = await activerBiometrie();
        activer.disabled = false;
        if (!activer.isConnected) return; // retour touché entre-temps
        if (fait) next();
        else error.textContent = REFUSEE;
      },
    }, 'Activer');
    screen('biometrie', h('div', { class: 'gate-form' },
      h('h2', {}, 'Entrer avec Face ID ou Touch ID ?'),
      h('p', { class: 'gate-intro' }, BIOMETRIE_CONSEIL),
      h('p', { class: 'gate-intro' }, BIOMETRIE_CLE),
      h('div', { class: 'gate-actions' }, activer, h('button', { type: 'button', class: 'big-btn', 'data-biometrie-bouton': 'plus-tard', onclick: () => next() }, 'Non merci')),
      error,
      h('p', { class: 'muted small' }, 'Le code reste valable. Pour changer d’avis : Réglages → Cet appareil.')));
    return null;
  };

  // trop d'erreurs : on attend, puis on peut réessayer
  const wait = attente(gateState(), Date.now());
  if (wait) {
    const left = h('b', {}, dureeEnClair(wait));
    screen('attente', h('div', { class: 'gate-form' },
      h('p', {}, 'Trop d’erreurs.'),
      h('p', {}, 'Réessayez dans ', left, '.'),
      boutonBiometrie(), error));
    const timer = setInterval(() => {
      const ms = attente(gateState(), Date.now());
      if (!left.isConnected) clearInterval(timer);
      else if (!ms) {
        clearInterval(timer);
        again();
      } else left.textContent = dureeEnClair(ms);
    }, 500);
    return;
  }

  // code oublié : le nouveau code se choisit 5 minutes après le calcul. L'attente est gardée sur
  // l'appareil (relancer l'app ne la raccourcit pas) ; le retour l'annule.
  const oubli = etapeOubli(gateState(), Date.now());
  if (!oubli && gateState().oubli) cancelOubli(); // trop tard pour choisir : tout est à refaire
  if (oubli === 'choix' && mode !== 'nouveau') return again('nouveau', 'oubli');
  if (oubli === 'attente') {
    const left = h('b', {}, dureeEnClair(gateState().oubli - Date.now()));
    screen('patience', h('div', { class: 'gate-form' },
      h('p', { class: 'gate-intro' }, 'Calcul juste. Par sécurité, le nouveau code se choisit 5 minutes plus tard : restez sur cet écran.'),
      h('p', {}, 'Encore ', left, '.'),
      h('button', { type: 'button', class: 'link-action gate-found', onclick: () => { cancelOubli(); again('code'); } }, 'J’ai retrouvé le code')));
    const timer = setInterval(() => {
      if (!left.isConnected) clearInterval(timer);
      else if (etapeOubli(gateState(), Date.now()) !== 'attente') {
        clearInterval(timer);
        again();
      } else left.textContent = dureeEnClair(gateState().oubli - Date.now());
    }, 500);
    return;
  }

  if (mode === 'code') {
    const input = codeInput('Code parental');
    const check = (e) => {
      e.preventDefault();
      if (input.value === store.settings.parentCode) entrer();
      else {
        wrong('Ce n’est pas le bon code.', () => { input.value = ''; input.focus(); });
      }
    };
    const biometrie = boutonBiometrie(true);
    screen('code', h('form', { class: 'gate-form', onsubmit: check },
      biometrie,
      h('p', {}, biometrie ? 'Ou tapez le code parental :' : 'Pour entrer, tapez le code parental :'),
      input,
      h('button', { class: 'big-btn primary', type: 'submit' }, 'Entrer'),
      error,
      h('button', { type: 'button', class: 'link-action gate-forgot', onclick: () => again('calcul', 'oubli') }, 'Code oublié ?')));
    if (!biometrie) setTimeout(() => input.focus(), 50); // sinon, le clavier cacherait la demande d'iOS
    return;
  }

  if (mode === 'calcul') {
    const newCalc = () => (why === 'oubli' ? calculOubli(rng) : calculDifficile(rng));
    let calc = newCalc();
    const question = h('p', { class: 'gate-question' }, calc.texte);
    const input = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', class: 'gate-input', 'aria-label': 'Réponse', autocomplete: 'off' });
    const check = (e) => {
      e.preventDefault();
      if (input.value.trim() !== '' && Number(input.value) === calc.reponse) {
        // code oublié : d'abord l'attente ; la première fois, le code tout de suite
        setGateState(why === 'oubli' ? { oubli: Date.now() + ATTENTE_OUBLI_MS } : {});
        again(why === 'oubli' ? 'code' : 'nouveau', why);
      } else {
        // un autre calcul à chaque erreur : on ne devine pas la réponse en essayant
        wrong('Ce n’est pas la bonne réponse. Voici un autre calcul.', () => {
          calc = newCalc();
          question.textContent = calc.texte;
          input.value = '';
          input.focus();
        });
      }
    };
    screen('calcul', h('form', { class: 'gate-form', onsubmit: check },
      h('p', {}, why === 'oubli' ? 'Code oublié : pour en choisir un nouveau, calculez :' : 'Pour choisir le code parental, calculez d’abord :'),
      question,
      input,
      h('button', { class: 'big-btn primary', type: 'submit' }, 'Valider'),
      error));
    setTimeout(() => input.focus(), 50);
    return;
  }

  // mode 'nouveau' : on choisit le code, deux fois
  const form = parentCodeForm({
    submitLabel: 'Enregistrer le code',
    onSaved: () => {
      if (why === 'oubli') aProposer = false; // l'ancien code n'a pas été donné : on ne propose rien
      entrer(); // et le code oublié est réglé
    },
  });
  screen('nouveau', h('div', { class: 'gate-form' },
    h('p', { class: 'gate-intro' }, 'Choisissez un code parental à 4 chiffres. Il sera demandé pour entrer dans l’espace parents et pour donner du temps de jeu en plus.'),
    form));
  setTimeout(() => form.querySelector('input')?.focus(), 50);
}

/**
 * Le choix du code parental : le code, puis encore une fois. Enregistre le code (et sa date) quand
 * il convient. `onCancel` : un bouton « Annuler » (dans les Réglages).
 */
function parentCodeForm({ submitLabel, onSaved, onCancel = null }) {
  const field = (label) => {
    const input = h('input', {
      type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: CODE_LENGTH, class: 'gate-input gate-code',
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    });
    return [h('label', { class: 'gate-field' }, h('span', {}, label), input), input];
  };
  const [first, code] = field('Code (4 chiffres)');
  const [second, confirmation] = field('Encore une fois');
  const error = h('p', { class: 'gate-error', role: 'alert' });
  const submit = (e) => {
    e.preventDefault();
    const problem = problemeCode(code.value, confirmation.value);
    if (problem) {
      error.textContent = problem;
      code.value = '';
      confirmation.value = '';
      code.focus();
      return;
    }
    store.settings.parentCode = code.value;
    store.settings.parentCodeDate = new Date().toISOString();
    save();
    onSaved();
  };
  return h('form', { class: 'gate-new-code', onsubmit: submit },
    first, second,
    h('div', { class: 'gate-actions' },
      h('button', { class: 'big-btn primary', type: 'submit', 'data-save-code': '' }, submitLabel),
      onCancel ? h('button', { class: 'big-btn', type: 'button', onclick: onCancel }, 'Annuler') : null),
    error);
}

/** Réglages, Cet appareil : le code parental (changer le code ; la date où il a été choisi). */
export function parentCodeCard() {
  const card = h('section', { class: 'card parent-code-card', 'data-parent-code': '' });
  const draw = (editing = false, message = '') => {
    const when = dateEnClair(store.settings.parentCodeDate);
    card.replaceChildren(...[
      h('h2', {}, '🔒 Code parental'),
      h('p', { class: 'muted small' }, `Il est demandé pour entrer dans l’espace parents et pour donner du temps de jeu en plus.${when ? ` Choisi le ${when}.` : ''}`),
      editing
        ? parentCodeForm({ submitLabel: 'Enregistrer', onSaved: () => draw(false, 'Le nouveau code est enregistré.'), onCancel: () => draw(false) })
        : h('button', { class: 'pill-btn', 'data-change-code': '', onclick: () => draw(true) }, 'Changer le code'),
      message ? h('p', { class: 'toast', role: 'status' }, message) : null,
    ].filter(Boolean));
    if (editing) card.querySelector('input')?.focus();
  };
  draw();
  return card;
}

/** Réglages, Cet appareil : Face ID ou Touch ID à la place du code (iPhone et iPad seulement, sinon rien). */
export function biometrieCard() {
  const card = h('section', { class: 'card parent-code-card biometrie-card', 'data-biometrie': '', hidden: true });
  const draw = (message = '') => {
    const active = biometrieActive();
    const bouton = h('button', {
      class: 'pill-btn', 'data-biometrie-bouton': active ? 'couper' : 'activer',
      onclick: async () => {
        bouton.disabled = true;
        if (active) {
          await couperBiometrie();
          draw('C’est coupé : seul le code ouvre l’espace parents.');
        } else draw(await activerBiometrie() ? 'C’est activé. Le code reste valable.' : REFUSEE);
      },
    }, active ? 'Revenir au code seul' : 'Utiliser Face ID ou Touch ID');
    card.replaceChildren(...[
      h('h2', {}, 'Face ID ou Touch ID'),
      h('p', { class: 'muted small' }, active
        ? 'L’espace parents s’ouvre avec votre visage ou votre empreinte. Le code parental reste valable.'
        : BIOMETRIE_CONSEIL),
      active ? null : h('p', { class: 'muted small' }, BIOMETRIE_CLE),
      bouton,
      message ? h('p', { class: 'toast', role: 'status' }, message) : null,
    ].filter(Boolean));
  };
  draw();
  biometriePossible().then((oui) => { card.hidden = !oui && !biometrieActive(); });
  return card;
}
