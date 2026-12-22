// Vérifier l'affichage de chaque jeu sur cet appareil (mesures dans verif-affichage.js).

import { a11y } from '../a11y.js';
import { topBar } from '../barre.js';
import { app } from '../commun.js';
import { APP } from '../config.js';
import { show } from '../ecran.js';
import { child, store } from '../etat.js';
import { findGame } from '../jeux.js';
import { avecTousLesJeux } from '../partie/lancer.js';
import { nextQuestion } from '../partie/partie.js';
import { levelRange } from '../programs.js';
import { h } from '../render-base.js';
import { historique } from '../repetition.js';
import { GRADES } from '../storage.js';
import { cetAppareil, ecransAVerifier, mesurerEcran, rapportTexte } from '../verif-affichage.js';
import { settingsPage } from './reglages.js';

/** Deux images affichées : l'écran est mis en page. */
const apresAffichage = () => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });

/** Attend que la taille de l'écran ne bouge plus (une rotation finie), 2 s au plus. */
async function ecranStable() {
  let avant = `${innerWidth}×${innerHeight}`;
  for (let n = 0; n < 20; n++) {
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    const maintenant = `${innerWidth}×${innerHeight}`;
    if (maintenant === avant) return;
    avant = maintenant;
  }
}

const sensEcran = () => (innerWidth > innerHeight ? 'paysage' : 'portrait');

/** Les réglages de l'enfant qui changent la mise en page (pour le rapport, sans son prénom). */
function aidesAffichage(kid) {
  const s = a11y(kid);
  return [
    s.textSize > 1 ? (s.textSize > 1.2 ? 'texte très grand' : 'texte grand') : '', s.spacing ? 'texte espacé' : '',
    s.bigTargets ? 'grandes cibles' : '', s.captions ? 'sous-titres' : '', s.tapOnly ? 'toucher plutôt que glisser' : '',
    kid?.easyRead ? 'lecture facilitée' : '',
  ].filter(Boolean);
}

/**
 * Fait défiler chaque niveau des jeux de ces classes sur cet écran et note ce qui dépasse
 * (verif-affichage.js). Les questions s'affichent comme dans une partie, avec le prénom et les
 * réglages d'affichage d'un enfant, mais rien n'est dit ni enregistré (session.verif).
 */
async function verifierAffichage(classes) {
  const liste = ecransAVerifier(classes);
  const avant = store.active;
  store.active = store.profiles[avant] ? avant : store.order[0];
  const aides = aidesAffichage(child());
  const etat = { arret: false };
  const avancement = h('span', {}, 'Vérification…');
  // « Arrêter » répond au toucher lui-même (touchend), pas seulement au clic : un écran nouveau, et
  // ses boutons, s'affiche toutes les 30 ms environ, et Safari sur iPhone prend alors le toucher pour
  // un survol, sans envoyer le clic. Le clic reste pour la souris et le clavier.
  const stop = (e) => {
    if (e.type === 'touchend') e.preventDefault(); // pas de clic, plus tard, sur l'écran du résultat
    etat.arret = true;
    avancement.textContent = 'Arrêt…';
  };
  // un voile transparent sur l'écran : un toucher pendant la vérification ne répond à aucune question
  const arreter = h('button', { class: 'verif-stop', type: 'button', onclick: stop, ontouchend: stop }, 'Arrêter');
  const voile = h('div', { class: 'verif-shield' }, h('div', { class: 'verif-band' }, avancement, arreter));
  document.body.append(voile);
  app.inert = true;
  arreter.focus(); // au clavier, « Arrêter » est à portée (le reste de l'écran est inerte)
  const debut = Date.now();
  const parNiveau = new Map(); // « jeu:niveau:sens » → le problème, ses phrases réunies
  const sensDepart = sensEcran();
  let tourne = false; // l'appareil a tourné pendant la vérification
  let ecrans = 0;
  try {
    for (const [i, e] of liste.entries()) {
      if (etat.arret) break;
      avancement.textContent = `Vérification : ${i + 1} / ${liste.length}`;
      const game = findGame(e.jeu);
      const { min, max, levels } = levelRange(e.classe, game.id);
      for (let k = 0; k < e.questions && !etat.arret; k++) {
        let trouve;
        try {
          nextQuestion({
            game, min, max, levels, back: () => {}, index: k, total: 10, correct: 0, asked: historique(), briefed: new Set(), startedAt: Date.now(),
            levelState: { level: e.niveau, streak: 0, recent: [] }, formatOffset: 0, chrono: false, verif: true,
          });
          await apresAffichage();
          trouve = mesurerEcran();
          // un dépassement vu pendant une rotation (mise en page d'un sens, taille de l'autre) : le
          // même écran est mesuré à nouveau une fois la taille stable
          if (trouve.length) {
            await ecranStable();
            await apresAffichage();
            trouve = mesurerEcran();
          }
        } catch (err) {
          trouve = [`erreur : ${err.message}`];
        }
        ecrans++;
        const sens = sensEcran();
        if (sens !== sensDepart) tourne = true;
        if (!trouve.length) continue;
        const cle = `${e.jeu}:${e.niveau}:${sens}`;
        const deja = parNiveau.get(cle) || { ...e, titre: game.title, problemes: [], sens };
        for (const p of trouve) if (!deja.problemes.includes(p)) deja.problemes.push(p);
        parNiveau.set(cle, deja);
      }
    }
  } finally {
    voile.remove();
    app.inert = false;
    store.active = avant;
  }
  verifScreen({
    classes, ecrans, secondes: Math.round((Date.now() - debut) / 1000), interrompu: etat.arret,
    problemes: [...parNiveau.values()], appareil: cetAppareil(), aides, tourne,
  });
}

/** Réglages : lancer la vérification, pour les classes des enfants ou pour toutes. */
export function verifCard() {
  const classesEnfants = [...new Set(store.order.map((id) => store.profiles[id].grade))];
  return h('section', { class: 'card verif-card' },
    h('h2', {}, 'Vérifier l’affichage sur cet appareil'),
    h('p', { class: 'muted small' }, 'L’app fait défiler chaque niveau des jeux sur cet écran et signale ce qui dépasse (un texte trop large, une réponse sous le bas de l’écran). Rien n’est dit ni enregistré. Tournez l’appareil puis recommencez pour vérifier l’autre sens.'),
    h('div', { class: 'backup-actions' },
      h('button', { class: 'big-btn primary', type: 'button', 'data-verif': 'enfants', onclick: () => avecTousLesJeux(() => verifierAffichage(classesEnfants)) },
        `Classes des enfants (${classesEnfants.map((c) => GRADES[c]).join(', ')})`),
      h('button', { class: 'big-btn', type: 'button', 'data-verif': 'toutes', onclick: () => avecTousLesJeux(() => verifierAffichage(Object.keys(GRADES))) }, 'Toutes les classes')));
}

/** Le résultat de la vérification, et le rapport à partager (sans aucun prénom). */
function verifScreen(resultat) {
  const texte = rapportTexte({ version: APP.version, ...resultat });
  const { appareil, problemes } = resultat;
  const statut = h('p', { class: 'backup-status', role: 'status' });
  const rapport = h('textarea', { class: 'verif-report', readonly: true, rows: 6, 'aria-label': 'Rapport de la vérification' }, texte);
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte);
      statut.textContent = 'Rapport copié : collez-le dans un message.';
    } catch {
      rapport.focus();
      rapport.select();
      statut.textContent = 'Le rapport est sélectionné ci-dessous : copiez-le.';
    }
  };
  const partager = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Vérification de l’affichage', text: texte });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    copier();
  };
  show(h('main', { class: 'screen parents verif', 'data-title': 'Vérifier l’affichage' },
    topBar({ onBack: () => settingsPage('appareil'), title: 'Vérifier l’affichage' }),
    h('section', { class: 'card verif-result', 'data-problemes': String(problemes.length) },
      h('h2', {}, problemes.length ? `⚠ ${problemes.length} niveau${problemes.length > 1 ? 'x' : ''} à revoir` : '✓ Tout tient dans l’écran'),
      h('p', {}, `${resultat.ecrans} écrans vérifiés en ${resultat.secondes} s${resultat.interrompu ? ' (arrêtée avant la fin)' : ''} : ${appareil.appareil}, ${appareil.navigateur}, ${appareil.ecran}, ${appareil.sens}.`),
      appareil.installee ? null : h('p', { class: 'muted small' }, 'Dans le navigateur, ses barres prennent une partie de l’écran : une réponse « sous le bas de l’écran » peut tenir dans l’app installée sur l’écran d’accueil.'),
      resultat.tourne ? h('p', { class: 'muted small' }, 'L’appareil a tourné pendant la vérification : chaque problème dit dans quel sens il a été vu.') : null,
      problemes.length ? h('ul', { class: 'verif-list' }, problemes.map((p) => h('li', {},
        h('b', {}, `${p.titre}, niveau ${p.niveau}`), ` (${GRADES[p.classe]}${resultat.tourne ? `, en ${p.sens}` : ''}) : ${p.problemes.join(' ; ')}`))) : null,
      h('div', { class: 'backup-actions' },
        h('button', { class: 'big-btn primary', type: 'button', onclick: partager }, 'Partager le rapport'),
        h('button', { class: 'big-btn', type: 'button', onclick: copier }, 'Copier'),
        h('a', { class: 'big-btn', href: `mailto:${APP.contact}?subject=${encodeURIComponent(`Affichage : ${appareil.appareil}`)}&body=${encodeURIComponent(texte.slice(0, 1800))}` }, 'Envoyer par e-mail')),
      statut,
      rapport,
      h('p', { class: 'muted small' }, 'Le rapport ne contient aucun prénom : l’appareil, les classes, les jeux et les niveaux.'))));
}
