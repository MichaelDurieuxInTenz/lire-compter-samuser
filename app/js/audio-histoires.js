// Lecture des histoires enregistrées par les parents (recordings.js).

import * as recordings from './recordings.js';
import { h } from './render-base.js';

// ---- Histoires lues par papa ou maman (enregistrées sur l'appareil, voir recordings.js)

export let recordedIds = null; // identifiants des histoires enregistrées (null : pas encore lus)

/** Une histoire vient d'être enregistrée. */
export function noterEnregistree(id) {
  recordedIds = new Set([...(recordedIds || []), id]);
}

let storyAudioEl = null;
export let storyRun = 0; // chaque lecture a son numéro : une nouvelle lecture ou une parole annule la précédente
let stopCurrentAudio = null;
let audioUnlocked = false;

export function refreshRecorded() {
  return recordings.list().then((ids) => {
    recordedIds = new Set(ids);
    return recordedIds;
  });
}

/** Un seul élément <audio> pour toute l'app (caché, sans commandes), placé là où il joue. */
function storyAudio() {
  if (!storyAudioEl) storyAudioEl = h('audio', { class: 'story-audio', preload: 'auto' });
  return storyAudioEl;
}

/**
 * Sur iPhone et iPad, un élément audio ne peut jouer après une attente (lecture de la base)
 * que s'il a déjà été lancé pendant un toucher : on le « débloque » au premier toucher.
 */
export function unlockStoryAudio() {
  if (audioUnlocked || stopCurrentAudio || !recordedIds?.size) return;
  audioUnlocked = true;
  const audio = storyAudio();
  audio.load();
  audio.play()?.catch(() => {});
  audio.pause();
}

/** Arrête la voix enregistrée en cours (nouvel écran, nouvelle parole, réécoute…). */
export function stopStoryAudio() {
  storyRun++;
  stopCurrentAudio?.();
}

/**
 * Joue un son enregistré avec l'élément audio de l'app, placé (caché) dans `into`.
 * `onTime(t, durée)` suit la lecture. Se termine par 'ended', 'stopped' ou 'failed'.
 */
export function playAudio(blob, { into = null, duration = 0, onTime = null } = {}) {
  stopStoryAudio();
  const audio = storyAudio();
  if (into && audio.parentNode !== into) into.append(audio);
  const url = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    let ticker = null;
    let safety = null;
    // un son WebM enregistré par Chrome n'annonce pas sa durée : on prend celle mesurée
    const length = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration);
    const finish = (outcome) => {
      if (stopCurrentAudio !== stop) return;
      stopCurrentAudio = null;
      clearInterval(ticker);
      clearTimeout(safety);
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      URL.revokeObjectURL(url);
      resolve(outcome);
    };
    const stop = () => finish('stopped');
    stopCurrentAudio = stop;
    audio.onended = () => finish('ended');
    audio.onerror = () => finish('failed');
    audio.src = url;
    if (onTime) ticker = setInterval(() => onTime(audio.currentTime, length()), 100);
    // filet de sécurité : certains navigateurs n'émettent jamais « ended »
    if (duration > 0) safety = setTimeout(() => finish('ended'), (duration + 4) * 1000);
    audio.play()?.catch(() => finish('failed'));
  });
}
