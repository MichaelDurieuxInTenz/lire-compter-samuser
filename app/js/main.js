// Point d'entrée : démarrage de l'app, mises à jour, premier écran. Le reste est rangé par rôle :
// etat.js (données), ecran.js et barre.js (affichage), ecrans/ (profils, accueil, rubriques, duo, récompenses),
// partie/ (déroulement d'un jeu), zones/ (façons de répondre) et parents/ (espace parents).

import { refreshRecorded, unlockStoryAudio } from './audio-histoires.js';
import { clearSessionFlag, sessionFlag } from './commun.js';
import { reloadWhenSafe } from './ecran.js';
import { homeScreen } from './ecrans/accueil.js';
import { profileScreen } from './ecrans/profils.js';
import { emojiCouleur } from './emoji.js';
import { store } from './etat.js';
import { toutPreparer } from './partie/lancer.js';
import { playSound, stopMusic, unlockAudio } from './sounds.js';
import { loadNaturalVoice, unlockNaturalVoice } from './speech.js';
import { prefetchVoices, voiceDownloadChanged, voiceProgressBar } from './voix-telechargement.js';

document.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('pointerdown', unlockNaturalVoice, { capture: true });
emojiCouleur(); // emoji en couleur, même sur les navigateurs qui n'en ont qu'en noir et blanc
// voix naturelle : la liste des sons, puis leur téléchargement en arrière-plan (pour le mode avion),
// avec une barre en haut de l'écran
voiceProgressBar();
window.addEventListener('online', () => prefetchVoices());
document.addEventListener('pointerdown', unlockStoryAudio, { capture: true });
refreshRecorded(); // les histoires enregistrées par les parents sur cet appareil
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMusic(); });
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) playSound('tap');
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // la page était déjà servie par un service worker : un nouveau qui prend la main est une mise à jour
  const dejaInstallee = Boolean(navigator.serviceWorker.controller);
  let controlled = dejaInstallee;
  // première visite en pleine publication : la page a pu recevoir un mélange de deux versions ; celle qui vient
  // d'être installée est entière, on la prend dès que possible
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data === 'publication-en-cours' && !dejaInstallee) reloadWhenSafe();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) reloadWhenSafe();
    else prefetchVoices(); // première visite : l'app vient d'être installée, la voix peut suivre
    controlled = true;
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
    // une app de l'écran d'accueil reste souvent ouverte en arrière-plan, sans recharger sa page :
    // à chaque retour dans l'app, on demande au serveur s'il y a une nouvelle version
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  }).catch(() => {});
}
// demander au navigateur de ne pas effacer les données de l'app (profils, progrès) quand il manque de place
if (store.order.length) navigator.storage?.persist?.().catch(() => {});

// Au lancement : « Qui joue ? » (sauf si l'app est rouverte pendant la même séance). Une partie à
// deux interrompue (rechargement) ramène aussi à « Qui joue ? », avec l'enfant actif d'avant la partie.
const duoInterrupted = sessionFlag('duo');
clearSessionFlag('duo');
if (store.active && sessionFlag('playing') && !duoInterrupted) homeScreen();
else profileScreen();
sessionFlag('playing', true);

// une fois l'écran affiché : la voix (sa liste est le plus gros fichier de l'app), puis de quoi jouer sans attendre
loadNaturalVoice().then((ok) => {
  if (!ok) return;
  voiceDownloadChanged();
  setTimeout(prefetchVoices, 1500);
}).finally(toutPreparer);
