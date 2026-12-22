// Façons de répondre en touchant une carte du monde ou le corps humain.

import { keyButton } from '../commun.js';
import { zoneName } from '../data/carte-data.js';
import { bodySvg, voiciPartie } from '../games/corps.js';
import { markCorrect, markWrong, nudge } from '../partie/reponses.js';
import { flagElement, mapElement } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';

// ---- La carte du monde : toucher un continent, un océan, un pays, une capitale

/** Ce que montre la carte sous la consigne : le nom à trouver, le drapeau, l'animal, le voyage. */
function mapClue(clue) {
  if (clue.flag) return [flagElement(clue.flag, null, 'map-clue-flag'), h('span', { class: 'map-clue-text' }, '?')];
  if (clue.trip) {
    return [h('span', { class: 'map-clue-text' }, `🚩 ${clue.trip.from}`), h('span', { class: 'map-clue-arrow', 'aria-hidden': 'true' }, clue.trip.arrow),
      h('span', { class: 'map-clue-text' }, clue.trip.dir)];
  }
  return [h('span', { class: 'map-clue-emoji', 'aria-hidden': 'true' }, clue.emoji || clue.icon),
    h('span', { class: 'map-clue-text' }, clue.text, clue.sub ? h('small', {}, clue.sub) : null)];
}

export function mapZone(ctx) {
  const { q } = ctx;
  const st = q.stage;
  const map = mapElement(st);
  const named = new Set(q.choices.map((c) => c.value));
  const parts = (id) => [...map.querySelectorAll(`[data-zone="${CSS.escape(id)}"]`)];
  const labels = (id) => [...map.querySelectorAll(`.map-label[data-for="${CSS.escape(id)}"]`)];
  const water = st.layer === 'oceans' || st.layer === 'seas';
  const zone = h('div', { class: 'choices map-clue' }, mapClue(q.clue));
  // au clavier : Tab de zone en zone (sans dire son nom : c'est lui qu'on cherche), puis Entrée
  map.setAttribute('role', 'group');
  [...named].forEach((id, k) => {
    const first = parts(id)[0];
    if (first) keyButton(first, `Zone ${k + 1} de la carte`);
  });
  map.addEventListener('click', (e) => {
    if (ctx.session.locked) return;
    const target = e.target.closest('[data-zone], [data-kind]');
    const id = target?.dataset.zone;
    if (id === q.answer) {
      parts(id).forEach((el) => { el.classList.remove('hint'); el.classList.add('found'); });
      labels(id).forEach((el) => el.classList.add('show'));
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    if (id && id === st.start) {
      nudge(ctx, 'C’est le pays de départ. Touche son voisin !');
      return;
    }
    if (id && named.has(id)) {
      // une autre zone : son nom s'affiche un instant
      parts(id).forEach((el) => {
        el.classList.remove('missed');
        el.getBoundingClientRect(); // relance l'animation
        el.classList.add('missed');
      });
      labels(id).forEach((el) => el.classList.add('show'));
      setTimeout(() => labels(id).forEach((el) => el.classList.remove('show')), 1800);
      const name = zoneName(id);
      if (ctx.session.attempts >= 1) {
        parts(q.answer).forEach((el) => el.classList.add('hint'));
        markWrong(ctx, { message: `Ça, c’est ${name}. Touche celle qui brille !`, given: id });
      } else {
        markWrong(ctx, { message: `Ça, c’est ${name}. Essaie encore !`, given: id });
      }
      return;
    }
    // ailleurs : la mer, ou une terre sans nom sur cette carte
    const kind = target?.dataset.kind;
    if (st.layer === 'capitals') nudge(ctx, 'Touche une étoile sur la carte !');
    else if (water) nudge(ctx, kind === 'land' ? 'Là, c’est la terre. Touche la mer !' : 'Essaie encore !');
    else if (kind === 'sea') nudge(ctx, st.layer === 'continents' ? 'Là, c’est la mer. Touche un continent !' : 'Là, c’est la mer. Touche un pays !');
    else markWrong(ctx, { message: 'Ce n’est pas ce pays. Essaie encore !', given: 'autre pays' });
  });
  return { stage: h('div', { class: 'stage stage-map' }, map), zone };
}

// ---- Le corps humain : toucher une partie du dessin (un os, une articulation, un organe), ou
// plusieurs dans l'ordre (le trajet des aliments). Une partie trouvée se remplit et reçoit une
// coche ou son numéro (pas seulement une couleur) ; après une erreur, la bonne partie brille.

export function bodyZone(ctx) {
  const { q } = ctx;
  const pic = h('div', { class: `body-drawing body-${q.stage.view}`, role: 'group', 'aria-label': q.stage.label });
  pic.innerHTML = bodySvg(q.stage.view);
  const names = Object.fromEntries(q.choices.map((c) => [c.value, c.name]));
  const steps = q.sequence || [q.answer];
  let next = 0;
  const parts = (id) => [...pic.querySelectorAll(`[data-zone="${CSS.escape(id)}"]`)];
  const progress = h('span', { class: 'body-clue-text' }, q.sequence ? `0 / ${steps.length}` : names[q.answer]);
  const zone = h('div', { class: 'choices map-clue body-clue' }, h('span', { class: 'map-clue-emoji', 'aria-hidden': 'true' }, '👆'), progress);
  const touch = (id) => {
    if (ctx.session.locked) return;
    if (!names[id]) {
      nudge(ctx, 'Essaie encore !');
      return;
    }
    if (id === steps[next]) {
      parts(id).forEach((el) => { el.classList.remove('hint'); el.classList.add('found'); });
      const badge = pic.querySelector(`[data-badge="${CSS.escape(id)}"]`);
      if (badge) {
        badge.querySelector('text').textContent = q.sequence ? String(next + 1) : '✔';
        badge.classList.add('show');
      }
      next++;
      if (q.sequence) progress.textContent = `${next} / ${steps.length}`;
      if (next === steps.length) {
        zone.classList.add('answered');
        markCorrect(ctx);
      } else {
        playSound('tap');
      }
      return;
    }
    if (parts(id)[0].classList.contains('found')) return; // déjà touchée
    parts(id).forEach((el) => {
      el.classList.remove('missed');
      el.getBoundingClientRect(); // relance l'animation
      el.classList.add('missed');
    });
    const hint = ctx.session.attempts >= 1;
    if (hint) parts(steps[next]).forEach((el) => el.classList.add('hint'));
    const said = voiciPartie(names[id]);
    const then = hint ? 'Touche la partie qui brille !' : 'Essaie encore !';
    markWrong(ctx, { message: `${said} ${then}`, speech: [said, then], given: names[id] });
  };
  pic.addEventListener('click', (e) => touch(e.target.closest('[data-zone]')?.dataset.zone));
  pic.addEventListener('keydown', (e) => {
    const target = e.target.closest('[data-zone]');
    if (!target || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    touch(target.dataset.zone);
  });
  return { stage: h('div', { class: 'stage stage-body' }, pic), zone };
}
