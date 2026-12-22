// Les récompenses : l'album, le personnage et les jeux bonus.

import { a11y } from '../a11y.js';
import { starCounter, topBar } from '../barre.js';
import { ACCESSORIES, SHIRTS } from '../characters.js';
import { frenchSpacing, keyButton } from '../commun.js';
import { quandOnQuitte, show } from '../ecran.js';
import { applySettings, child, me, rng, save, say, store } from '../etat.js';
import { menuBonus } from '../partie/lancer.js';
import { shuffle } from '../random.js';
import { avatar, h } from '../render-base.js';
import { starsToNextSticker, STICKERS, stickersUnlocked } from '../rewards.js';
import { playSound } from '../sounds.js';
import { speak } from '../speech.js';
import { homeScreen } from './accueil.js';

export function albumScreen() {
  const unlocked = stickersUnlocked(child().stars);
  const remaining = starsToNextSticker(child().stars);
  show(h('main', { class: 'screen album' },
    topBar({ onBack: homeScreen, title: '🏆 Mon album', right: starCounter() }),
    h('button', { class: 'big-btn dress-btn', onclick: () => characterScreen() }, '🎨 Habiller mon personnage'),
    h('p', { class: 'album-info' }, remaining === null
      ? 'Bravo, ton album est complet !'
      : frenchSpacing(`Encore ${remaining} ⭐ !`)),
    h('div', { class: 'sticker-grid' },
      STICKERS.map((s, i) => (i < unlocked
        ? h('button', { class: 'sticker', onclick: () => speak(s.name), 'aria-label': s.name }, s.emoji)
        : h('span', { class: 'sticker locked', 'aria-label': 'À gagner' }, '?'))))));
  speak(remaining === null ? 'Bravo, ton album est complet !' : `Encore ${remaining} étoile${remaining > 1 ? 's' : ''} pour le prochain autocollant.`);
}

/** Couleurs de tee-shirt et accessoires : l'enfant choisit librement, sans attendre d'avoir des étoiles. */
export function characterScreen() {
  const kid = child();
  const style = kid.style || {};
  const choose = (patch) => {
    kid.style = { ...style, ...patch };
    save();
    applySettings();
    characterScreen();
    playSound('success');
  };
  show(h('main', { class: 'screen dress' },
    topBar({ onBack: homeScreen, title: '🎨 Mon personnage', right: starCounter() }),
    h('div', { class: 'dress-preview' }, avatar(store.active, 'avatar-xl')),
    kid.photo ? h('p', { class: 'muted small dress-note' }, 'Avec une photo, seuls les accessoires se voient.') : null,
    h('section', { class: 'card' },
      h('h2', {}, 'Mon tee-shirt'),
      h('div', { class: 'shirt-row' }, SHIRTS.map((shirt) => h('button', {
        class: `shirt-btn${style.shirt === shirt.id ? ' on' : ''}`,
        'data-shirt': shirt.id,
        'aria-label': `Tee-shirt ${shirt.id}`,
        'aria-pressed': String(style.shirt === shirt.id),
        onclick: () => choose({ shirt: shirt.id }),
      }, h('span', { class: 'shirt-swatch', style: { background: shirt.color } }, style.shirt === shirt.id ? '✓' : ''))))),
    h('section', { class: 'card' },
      h('h2', {}, 'Mes accessoires'),
      h('div', { class: 'accessory-grid' },
        h('button', { class: `accessory-btn${!style.accessory ? ' on' : ''}`, onclick: () => choose({ accessory: null }), 'aria-pressed': String(!style.accessory) },
          h('span', { class: 'accessory-emoji' }, '🚫'), h('span', {}, 'Rien')),
        ACCESSORIES.map((item) => h('button', {
          class: `accessory-btn${style.accessory === item.id ? ' on' : ''}`,
          'data-accessory': item.id,
          'aria-pressed': String(style.accessory === item.id),
          onclick: () => choose({ accessory: item.id }),
        }, h('span', { class: 'accessory-emoji' }, item.emoji), h('span', {}, item.label)))))));
  speak('Choisis ton tee-shirt et tes accessoires !');
}

export function bonusMenu(back) {
  menuBonus({
    show, topBar, child, save, keyButton, rng, back, starCounter,
    say: (parts) => say(me(), parts),
    avatar: () => avatar(store.active, 'puzzle-img'),
    shuffle: (list) => shuffle(rng, list),
    // mode calme ou sans chrono : les jeux de rapidité (bulles, taupes, musique) vont plus lentement
    calme: () => Boolean(a11y(child()).calm || a11y(child()).noTimer),
    quitter: quandOnQuitte, // les minuteurs s'arrêtent quand on quitte le jeu
  });
}
