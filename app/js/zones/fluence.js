// Lire à voix haute : l'enfant lit, l'adulte touche les mots mal lus.

import { frenchSpacing, sleep } from '../commun.js';
import { access, say } from '../etat.js';
import { formatChrono, spokenChrono } from '../games/chrono.js';
import { FLUENCE_SECONDS, fluenceScore, fluenceSeconds } from '../games/fluence.js';
import { endFluence } from '../partie/fin.js';
import { readable } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';

// ---- Lire à voix haute (fluence) : un adulte assis à côté de l'enfant lance la lecture d'une minute
// (sans chrono : lecture libre), touche les mots ratés (barrés en rouge), puis le dernier mot lu.
// Estelle ne lit pas les mots : elle dit la consigne, « À toi ! » au départ et « C'est fini ! » à la fin.

export function fluenceZone(ctx) {
  const { q, session } = ctx;
  const { kind, title, tokens } = q.stage;
  const timed = !access().noTimer;
  const syll = kind === 'syllabes';
  const words = {
    one: syll ? 'syllabe' : 'mot',
    many: syll ? 'syllabes' : 'mots',
    missed: syll ? 'mal lue ou sautée' : 'mal lu ou sauté',
    crossed: syll ? 'barrée' : 'barré',
    last: syll ? 'la dernière syllabe lue' : 'le dernier mot lu',
  };
  const missed = new Set();
  let phase = 'brief'; // brief → read → last
  let last = -1;
  let startedAt = 0;
  let stoppedAt = 0;
  let timer = null;
  const elapsed = () => ((stoppedAt || Date.now()) - startedAt) / 1000;

  const label = (i) => `${tokens[i]}${missed.has(i) ? `, ${syll ? 'ratée' : 'raté'}` : ''}${i === last ? `, ${syll ? 'dernière lue' : 'dernier lu'}` : ''}`;
  const buttons = tokens.map((token, i) => h('button', {
    class: 'fl-word', 'data-word': i, 'aria-pressed': 'false', 'aria-label': token, onclick: () => touch(i),
  }, syll ? token : readable(token)));
  const sheet = h('div', { class: `fl-sheet fl-${kind}`, hidden: true },
    title ? h('h2', { class: 'fl-title' }, title) : null,
    kind === 'texte'
      ? h('p', { class: 'fl-para' }, buttons.flatMap((b, i) => (i ? [' ', b] : [b])))
      : h('div', { class: 'fl-list', style: { '--fl-chars': String(Math.max(...tokens.map((t) => t.length))) } }, buttons));
  const brief = h('div', { class: 'fl-brief' },
    h('h2', {}, frenchSpacing('👋 Pour l’adulte')),
    h('p', {}, timed ? 'Asseyez-vous à côté de l’enfant : il lit à voix haute pendant 1 minute.'
      : 'Asseyez-vous à côté de l’enfant : il lit à voix haute, à son rythme.'),
    h('ul', {},
      h('li', {}, frenchSpacing(`Touchez chaque ${words.one} ${words.missed} : ${syll ? 'elle' : 'il'} est ${words.crossed} en rouge.`)),
      h('li', {}, 'S’il bloque, invitez-le à passer à la suite.'),
      h('li', {}, `À la fin, touchez ${words.last}.`)));

  const clock = h('span', { class: 'fl-clock', role: 'timer' });
  const hint = h('p', { class: 'fl-hint' });
  const startBtn = h('button', { class: 'big-btn primary fl-start', onclick: () => start() }, frenchSpacing('▶ C’est parti !'));
  const stopBtn = h('button', { class: 'big-btn fl-stop', onclick: () => stop() }, '⏹ Arrêter');
  const allBtn = h('button', { class: 'big-btn fl-all', onclick: () => finish(tokens.length - 1) }, '✔ Tout lu');
  const okBtn = h('button', { class: 'big-btn primary fl-ok', disabled: true, onclick: () => finish(last) }, '✔ Valider');
  const zone = h('div', { class: 'choices fluence-zone', 'data-phase': phase });

  const render = () => {
    zone.dataset.phase = phase;
    if (phase === 'brief') zone.replaceChildren(startBtn);
    else if (phase === 'read') {
      hint.textContent = frenchSpacing(`Touchez les ${words.many} ${syll ? 'mal lues' : 'mal lus'} ; encore une fois pour annuler.`);
      zone.replaceChildren(...[timed ? clock : null, hint, h('div', { class: 'fl-actions' }, stopBtn, allBtn)].filter(Boolean));
    } else {
      hint.textContent = frenchSpacing(`Touchez ${words.last}, ou « Tout lu ».`);
      zone.replaceChildren(hint, h('div', { class: 'fl-actions' }, allBtn, okBtn));
    }
  };

  const tick = () => {
    if (!zone.isConnected) {
      clearInterval(timer); // écran quitté
      return;
    }
    const left = Math.max(0, FLUENCE_SECONDS - elapsed());
    clock.textContent = `⏱ ${formatChrono(Math.ceil(left))}`;
    clock.setAttribute('aria-label', `Il reste ${spokenChrono(Math.ceil(left))}`);
    clock.classList.toggle('ending', left <= 10);
    if (left <= 0) timeUp();
  };

  async function start() {
    if (phase !== 'brief') return;
    phase = 'go';
    startBtn.disabled = true;
    // « À toi, Léa ! » : les mots n'apparaissent (et le temps ne court) qu'ensuite
    await Promise.race([say(session.guide, `À toi, ${session.guide.spoken} !`), sleep(2500)]);
    if (!zone.isConnected) return;
    phase = 'read';
    brief.hidden = true;
    sheet.hidden = false;
    startedAt = Date.now();
    render();
    if (timed) {
      tick();
      timer = setInterval(tick, 250);
    }
    buttons[0].focus({ preventScroll: true });
  }

  /** Fin de la lecture (temps écoulé, ou « Arrêter ») : l'adulte touche le dernier mot lu. */
  function endReading() {
    clearInterval(timer);
    phase = 'last';
    render();
    say(session.guide, 'C’est fini !');
  }

  function timeUp() {
    if (phase !== 'read') return;
    stoppedAt = startedAt + FLUENCE_SECONDS * 1000;
    clock.textContent = `⏱ ${formatChrono(0)}`;
    playSound('levelUp');
    endReading();
  }

  function stop() {
    if (phase !== 'read') return;
    stoppedAt = Date.now();
    endReading();
  }

  function touch(i) {
    if (session.locked) return;
    const b = buttons[i];
    if (phase === 'read') {
      // un mot raté : barré et rouge (pas seulement rouge) ; touché encore, il redevient normal
      if (missed.has(i)) missed.delete(i);
      else missed.add(i);
      b.classList.toggle('missed', missed.has(i));
      b.setAttribute('aria-pressed', String(missed.has(i)));
      playSound('tap');
    } else if (phase === 'last') {
      last = i;
      buttons.forEach((other, j) => {
        other.classList.toggle('unread', j > i);
        other.classList.toggle('last', j === i);
        if (j === i) other.setAttribute('aria-current', 'true');
        else other.removeAttribute('aria-current');
      });
      okBtn.disabled = false;
      playSound('tap');
    } else return;
    buttons.forEach((other, j) => other.setAttribute('aria-label', label(j)));
  }

  function finish(lastIndex) {
    if (session.locked || (phase !== 'read' && phase !== 'last') || lastIndex < 0) return;
    if (phase === 'read') stoppedAt = Date.now(); // « Tout lu » avant la fin de la minute
    clearInterval(timer);
    session.locked = true;
    zone.classList.add('answered');
    const allRead = lastIndex === tokens.length - 1;
    const score = fluenceScore({ total: tokens.length, missed: [...missed], last: lastIndex, seconds: fluenceSeconds({ timed, allRead, elapsed: elapsed() }) });
    endFluence(session, score, { timed, kind });
  }

  render();
  return { stage: h('div', { class: `stage stage-fluence fl-kind-${kind}` }, brief, sheet), zone };
}
