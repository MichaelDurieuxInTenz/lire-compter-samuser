// La lecture d'une histoire, phrase après phrase (karaoké), par Estelle ou par la voix d'un parent.

import { playAudio, recordedIds, stopStoryAudio, storyRun } from '../audio-histoires.js';
import { say, store } from '../etat.js';
import * as recordings from '../recordings.js';
import { sentenceAt, sentenceTimeline } from '../recordings.js';
import { speak, stopSpeaking } from '../speech.js';

/** Lit des phrases en allumant chaque mot ; repli au rythme moyen si le navigateur ne suit pas les mots. */
function karaoke(stageEl, guide, sentences, after = [], before = []) {
  const sentenceEls = [...stageEl.querySelectorAll('.k-sentence')];
  const clear = () => stageEl.querySelectorAll('.w.on').forEach((w) => w.classList.remove('on'));
  let timer = null;
  const parts = sentences.map((text, si) => {
    const words = [...sentenceEls[si].querySelectorAll('.w')];
    let tracked = false;
    const light = (w) => { clear(); w?.classList.add('on'); };
    return {
      text,
      rate: 0.85,
      onStart: () => {
        light(words[0]);
        clearInterval(timer);
        let i = 0;
        timer = setInterval(() => {
          if (tracked || ++i >= words.length) return clearInterval(timer);
          light(words[i]);
        }, 420);
      },
      onWord: (charIndex) => {
        tracked = true;
        clearInterval(timer);
        light(words.find((w) => charIndex >= Number(w.dataset.start) && charIndex <= Number(w.dataset.end)));
      },
    };
  });
  return say(guide, [...before, ...parts, ...(Array.isArray(after) ? after : [after])]).then(() => {
    clearInterval(timer);
    clear();
  });
}

/**
 * Lit l'histoire puis pose la question. Si un parent a enregistré l'histoire sur cet appareil,
 * c'est sa voix qu'on entend, et les phrases s'allument une à une au prorata de leur longueur ;
 * la question reste posée par la voix de synthèse. Sinon, karaoké avec la voix de synthèse.
 */
export async function readStory(stageEl, guide, q, before = []) {
  const id = q.stage.storyId;
  // histoire non enregistrée, ou voix coupée (l'enfant lit seul) : la voix de synthèse tout de suite
  if (!id || store.settings.voice === false || (recordedIds && !recordedIds.has(id))) return karaoke(stageEl, guide, q.stage.sentences, q.instruction, before);
  stopSpeaking();
  stopStoryAudio();
  const run = storyRun;
  const saved = await recordings.get(id);
  if (run !== storyRun || !stageEl.isConnected) return undefined; // une autre lecture a commencé, ou l'écran a changé
  let intro = before;
  if (saved) {
    // à deux : « À toi, Lucas ! » avant l'histoire enregistrée (speak et non say, qui arrêterait cette lecture)
    if (intro.length) {
      await speak(intro, guide?.voice);
      intro = [];
      if (run !== storyRun || !stageEl.isConnected) return undefined;
    }
    const sentenceEls = [...stageEl.querySelectorAll('.k-sentence')];
    const light = (index) => sentenceEls.forEach((el, i) => el.classList.toggle('on', i === index));
    const outcome = await playAudio(saved.blob, {
      into: stageEl.querySelector('.stage-karaoke') || stageEl,
      duration: saved.duration,
      onTime: (t, length) => light(sentenceAt(sentenceTimeline(q.stage.sentences, length), t)),
    });
    light(-1);
    if (outcome === 'stopped' || !stageEl.isConnected) return undefined;
    if (outcome === 'ended') return say(guide, q.instruction);
    // son illisible sur cet appareil : la voix de synthèse prend le relais
  }
  return karaoke(stageEl, guide, q.stage.sentences, q.instruction, intro);
}
