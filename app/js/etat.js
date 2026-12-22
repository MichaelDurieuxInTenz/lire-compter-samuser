// L'état de l'app : les données des enfants (storage.js), l'enfant qui joue, et ses réglages appliqués à la voix,
// aux sons et aux portraits.

import { withoutListenOnly } from './a11y-jeux.js';
import { a11y } from './a11y.js';
import { stopStoryAudio } from './audio-histoires.js';
import { makeCharacter } from './characters.js';
import { programForChild } from './programs.js';
import { createRng } from './random.js';
import { setProfiles } from './render-base.js';
import { setSoundsEnabled } from './sounds.js';
import { setNaturalVoice, setSpeechEnabled, setSpeechNames, setVoicePreferences, speak } from './speech.js';
import { loadStore, saveStore } from './storage.js';

export const rng = createRng();
export const store = loadStore();
applySettings();

export function child() {
  return store.profiles[store.active];
}

/** Le personnage de l'enfant qui joue : son prénom, son dessin, sa voix. */
export function me(id = store.active) {
  return makeCharacter(id, store.profiles[id]);
}

export function applySettings() {
  setSpeechEnabled(store.settings.voice);
  setSoundsEnabled(store.settings.sounds);
  setVoicePreferences(store.settings.voices);
  setNaturalVoice(store.settings.naturalVoice !== false);
  // les prénoms des enfants sont dits avec leur propre son (s'ils sont dans la liste des prénoms enregistrés)
  setSpeechNames(Object.values(store.profiles).flatMap((p) => [p.name, p.spoken]));
  setProfiles(store.profiles);
}

export function save() {
  return saveStore(store);
}

/** Fait parler le personnage de l'enfant, avec sa voix (fille ou garçon). */
export function say(who, parts) {
  stopStoryAudio(); // comme la voix de synthèse, une voix enregistrée s'arrête quand on parle
  return speak(parts, who?.voice);
}

/** Le profil d'accessibilité de l'enfant qui joue (réglé par les parents). */
export function access() {
  return a11y(child());
}

/** Une rubrique de l'enfant qui joue (absente si les parents l'ont masquée). */
export function domainById(id) {
  return childProgram().find((d) => d.id === id);
}

/** Les rubriques de l'enfant qui joue (sans les jeux qui ne se jouent qu'à l'oreille, si les parents l'ont choisi). */
export function childProgram() {
  const domains = programForChild(child());
  return access().skipListening ? withoutListenOnly(domains) : domains;
}
