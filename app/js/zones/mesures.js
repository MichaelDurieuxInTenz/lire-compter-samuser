// Façons de répondre : horloge à régler, droite numérique, part à colorier, monnaie, ranger dans l'ordre.

import { keyButton, SVG_NS } from '../commun.js';
import { access } from '../etat.js';
import {
  clockAdvice, dragHourHand, dragMinuteHand, fromClockMinutes, handAngles, pickHand, pointerAngle, shiftClock, toClockMinutes,
} from '../games/horloge.js';
import { clockLabel } from '../games/maths-extra.js';
import { lineValueAt, lineX } from '../games/nombres-plus.js';
import { markCorrect, markWrong, nudge } from '../partie/reponses.js';
import { clockSvg, fractionElement, moneyItem, numberLineElement } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';

// ---- Règle l'horloge : déplacer les aiguilles au doigt (ou avec les boutons), puis valider

export function setClockZone(ctx) {
  const { q } = ctx;
  const target = toClockMinutes(q.target);
  let time = toClockMinutes(q.stage.start);
  const dial = h('div', { class: 'setclock-dial', role: 'img' });
  dial.innerHTML = clockSvg(q.stage.start.h, q.stage.start.m);
  const svg = dial.querySelector('svg');
  const svgEl = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  // l'heure attendue en pointillés, montrée en indice après deux erreurs (sous les vraies aiguilles)
  const goal = handAngles(target);
  const hourHand = svg.querySelector('.hand-hour');
  const minuteHand = svg.querySelector('.hand-minute');
  hourHand.before(
    svgEl('line', { class: 'ghost-hand ghost-hour', x1: 50, y1: 50, x2: 50, y2: 29, transform: `rotate(${goal.hour} 50 50)` }),
    svgEl('line', { class: 'ghost-hand ghost-minute', x1: 50, y1: 50, x2: 50, y2: 13, transform: `rotate(${goal.minute} 50 50)` }));
  // une poignée au bout de chaque aiguille : on voit qu'on peut les attraper
  const hourKnob = svgEl('circle', { class: 'hand-knob knob-hour', cx: 50, cy: 29, r: 4 });
  const minuteKnob = svgEl('circle', { class: 'hand-knob knob-minute', cx: 50, cy: 13, r: 3.4 });
  hourHand.after(hourKnob);
  minuteHand.after(minuteKnob);

  const render = () => {
    const { hour, minute } = handAngles(time);
    for (const el of [hourHand, hourKnob]) el.setAttribute('transform', `rotate(${hour} 50 50)`);
    for (const el of [minuteHand, minuteKnob]) el.setAttribute('transform', `rotate(${minute} 50 50)`);
    const shown = fromClockMinutes(time);
    dial.dataset.h = shown.h;
    dial.dataset.m = shown.m;
    dial.setAttribute('aria-label', `Horloge à régler : elle montre ${clockLabel(shown.h, shown.m)}`);
  };
  const setTime = (next) => {
    if (ctx.session.locked || next === time) return;
    time = next;
    playSound('tap');
    render();
  };

  // au doigt (ou à la souris) : on attrape l'aiguille la plus proche et on la fait tourner
  let grabbed = null;
  const pointer = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { angle: pointerAngle(p.x - 50, p.y - 50), radius: Math.hypot(p.x - 50, p.y - 50) };
  };
  const follow = (p) => setTime(grabbed === 'minute' ? dragMinuteHand(time, p.angle) : dragHourHand(time, p.angle));
  svg.addEventListener('pointerdown', (e) => {
    if (ctx.session.locked) return;
    const p = pointer(e);
    if (p.radius > 50 || p.radius < 4) return; // hors du cadran, ou au centre (pas de direction)
    e.preventDefault();
    grabbed = pickHand(time, p.angle, p.radius);
    dial.classList.add(`grab-${grabbed}`);
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // sans capture, le glisser marche tant que le doigt reste sur le cadran
    }
    follow(p);
  });
  svg.addEventListener('pointermove', (e) => {
    if (grabbed && !access().tapOnly) follow(pointer(e)); // toucher plutôt que glisser : l'aiguille va là où l'on touche
  });
  const release = () => {
    grabbed = null;
    dial.classList.remove('grab-minute', 'grab-hour');
  };
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);

  const validate = () => {
    if (ctx.session.locked) return;
    if (time === target) {
      dial.classList.add('right');
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    dial.classList.add('shake');
    setTimeout(() => dial.classList.remove('shake'), 400);
    // après deux erreurs, l'heure attendue est montrée (aiguilles en pointillés et texte)
    const hint = ctx.session.attempts >= 1;
    if (hint) dial.classList.add('show-hint');
    const advice = clockAdvice(time, target);
    const shown = fromClockMinutes(time);
    markWrong(ctx, {
      message: hint ? `Il faut ${q.answer} : suis les pointillés !` : advice,
      speech: hint ? `Il faut ${q.answerSpeech}. Mets les aiguilles sur les pointillés.` : advice,
      given: clockLabel(shown.h, shown.m),
    });
  };
  // les boutons, pour les petits doigts (et l'accessibilité) : l'heure et les minutes séparément
  const shiftButton = (minutes, label, aria) => h('button', {
    class: `clock-btn ${Math.abs(minutes) === 60 ? 'clock-btn-hour' : 'clock-btn-minute'}`,
    'data-shift': minutes,
    'aria-label': `${label} : ${aria}`,
    onclick: () => setTime(shiftClock(time, minutes)),
  }, label);
  const zone = h('div', { class: 'choices setclock-zone' },
    h('div', { class: 'clock-btns' },
      shiftButton(-60, '−1 h', 'Reculer d’une heure'), shiftButton(60, '+1 h', 'Avancer d’une heure'),
      shiftButton(-5, '−5 min', 'Reculer de 5 minutes'), shiftButton(5, '+5 min', 'Avancer de 5 minutes')),
    h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ C’est l’heure'));
  render();
  return { stage: h('div', { class: 'stage stage-setclock' }, dial), zone };
}

// ---- La droite numérique : toucher (ou glisser) pour poser la flèche, puis « C'est ici »

export function numberLineZone(ctx) {
  const { q } = ctx;
  const st = q.stage;
  const wrap = numberLineElement(st, { place: true, target: q.target });
  wrap.classList.add('nl-place');
  const svg = wrap.querySelector('svg');
  const cursor = svg.querySelector('.nl-cursor');
  let value = null; // pas encore de flèche posée
  const setValue = (v) => {
    if (ctx.session.locked || v === value) return;
    value = v;
    playSound('tap');
    cursor.setAttribute('transform', `translate(${lineX(st, value).toFixed(2)} 0)`);
    wrap.classList.add('placed');
    wrap.dataset.value = value;
  };
  // la flèche se cale sur la graduation la plus proche du doigt
  const pointerValue = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return lineValueAt(st, pt.matrixTransform(svg.getScreenCTM().inverse()).x);
  };
  let dragging = false;
  svg.addEventListener('pointerdown', (e) => {
    if (ctx.session.locked) return;
    e.preventDefault();
    dragging = true;
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // sans capture, le glisser marche tant que le doigt reste sur la droite
    }
    setValue(pointerValue(e));
  });
  svg.addEventListener('pointermove', (e) => {
    if (dragging && !access().tapOnly) setValue(pointerValue(e));
  });
  const release = () => { dragging = false; };
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  // les boutons ◀ ▶ : une graduation de plus ou de moins (petits doigts, accessibilité)
  const move = (dir) => setValue(value === null ? st.min : Math.min(st.max, Math.max(st.min, value + dir * st.snap)));

  const validate = () => {
    if (ctx.session.locked) return;
    if (value === null) {
      nudge(ctx, 'Touche la droite pour placer la flèche.');
      return;
    }
    if (Math.abs(value - q.target) <= (q.tolerance || 0)) {
      wrap.classList.add('right');
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    wrap.classList.add('shake');
    setTimeout(() => wrap.classList.remove('shake'), 400);
    // après deux erreurs, la bonne place est montrée en pointillés
    const hint = ctx.session.attempts >= 1;
    if (hint) wrap.classList.add('show-hint');
    const message = hint ? 'Mets la flèche sur les pointillés.'
      : value < q.target ? 'C’est plus loin : va vers la droite.' : 'C’est moins loin : reviens vers la gauche.';
    markWrong(ctx, { message, given: value });
  };
  const zone = h('div', { class: 'choices numberline-zone' },
    h('button', { class: 'nl-btn', 'data-move': '-1', 'aria-label': 'Reculer la flèche', onclick: () => move(-1) }, '◀'),
    h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ C’est ici'),
    h('button', { class: 'nl-btn', 'data-move': '1', 'aria-label': 'Avancer la flèche', onclick: () => move(1) }, '▶'));
  return { stage: h('div', { class: 'stage stage-nl' }, wrap), zone };
}

// ---- Les fractions : toucher les parts pour les colorier, puis « J'ai fini »

export function shadeZone(ctx) {
  const { q } = ctx;
  const parts = q.stage.sizes.length;
  const pic = fractionElement(q.stage, 'fraction-shade');
  const svg = pic.querySelector('svg');
  const on = new Set();
  // au clavier : chaque part est un bouton (Entrée ou Espace la colorie)
  pic.setAttribute('role', 'group');
  svg.removeAttribute('aria-hidden');
  const partLabel = (i) => `Part ${i + 1} sur ${parts}${on.has(i) ? ', coloriée' : ''}`;
  svg.querySelectorAll('[data-part]').forEach((part) => keyButton(part, partLabel(Number(part.dataset.part))));
  svg.addEventListener('click', (e) => {
    const part = e.target.closest('[data-part]');
    if (!part || ctx.session.locked) return;
    const i = Number(part.dataset.part);
    if (on.has(i)) on.delete(i);
    else on.add(i);
    // la part coloriée est rayée (le motif, pas seulement la couleur)
    part.classList.toggle('on', on.has(i));
    part.setAttribute('aria-label', partLabel(i));
    part.setAttribute('aria-pressed', String(on.has(i)));
    part.setAttribute('fill', on.has(i) ? `url(#${svg.dataset.pattern})` : svg.dataset.base);
    pic.dataset.count = on.size;
    playSound('tap');
  });
  const validate = () => {
    if (ctx.session.locked) return;
    if (on.size === q.target) {
      pic.classList.add('right');
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    if (!on.size) {
      nudge(ctx, 'Touche les parts pour les colorier.');
      return;
    }
    pic.classList.add('shake');
    setTimeout(() => pic.classList.remove('shake'), 400);
    const message = ctx.session.attempts >= 1 ? `Colorie ${q.target} part${q.target > 1 ? 's' : ''} sur ${parts}.`
      : on.size > q.target ? 'Tu as colorié trop de parts.' : 'Il manque des parts à colorier.';
    markWrong(ctx, { message, given: `${on.size}/${parts}` });
  };
  const zone = h('div', { class: 'choices shade-zone' }, h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ J’ai fini'));
  return { stage: h('div', { class: 'stage stage-shade' }, pic), zone };
}

// ---- Payer le bon prix : toucher les pièces et les billets

export function payZone(ctx) {
  const { q } = ctx;
  const given = [];
  const total = () => given.reduce((a, b) => a + b, 0);
  const tray = h('div', { class: 'pay-tray', 'aria-live': 'polite' });
  const render = () => {
    tray.replaceChildren(...(given.length
      ? given.map((v, i) => h('button', {
        class: 'pay-coin',
        'aria-label': `Reprendre ${v} euros`,
        onclick: () => { given.splice(i, 1); render(); },
      }, moneyItem(v)))
      : [h('span', { class: 'pay-empty' }, 'Touche les pièces et les billets ↓')]));
  };
  const add = (v) => {
    if (ctx.session.locked || total() + v > 50) return;
    given.push(v);
    playSound('tap');
    render();
  };
  const validate = () => {
    if (ctx.session.locked) return;
    const t = total();
    if (t === q.answer) {
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    markWrong(ctx, {
      message: t > q.answer ? `C’est trop : tu donnes ${t} €.` : `Il manque de l’argent : tu donnes ${t} €.`,
      given: `${t} €`,
    });
  };
  render();
  const zone = h('div', { class: 'choices pay' },
    tray,
    h('div', { class: 'pay-buttons' }, q.values.map((v) => h('button', { class: 'pay-add', 'data-pay': v, 'aria-label': `Ajouter ${v} euros`, onclick: () => add(v) }, moneyItem(v)))),
    h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ Je paie'));
  return zone;
}

// ---- Ranger dans l'ordre (tailles ou nombres)

export function orderZone(ctx) {
  const { q } = ctx;
  // les éléments à placer ; ceux qui valent null sont des pièges (lettres en trop dans la dictée)
  const sorted = q.items.filter((it) => it.value !== null)
    .sort((a, b) => (q.order === 'desc' ? b.value - a.value : a.value - b.value));
  // dictée : deux lettres identiques sont interchangeables (on compare ce qui est écrit)
  const same = (a, b) => (q.byLabel ? a.label === b.label : a.value === b.value);
  let next = 0;
  const content = (item) => (item.emoji
    ? h('span', { class: 'order-emoji', style: { '--scale': item.scale } }, item.emoji)
    : item.label);
  // une image et sa légende écrite dessous (histoire à remettre dans l'ordre) ; la case ne
  // reçoit que l'image
  const face = (item) => (item.caption ? [content(item), h('span', { class: 'order-caption' }, item.caption)] : content(item));
  const captions = q.items.some((it) => it.caption);
  const slots = sorted.map(() => h('span', { class: 'order-slot', ...(q.lang ? { lang: q.lang } : {}) }));
  const sign = q.sign ?? (q.items[0].emoji ? '→' : q.order === 'desc' ? '>' : '<');
  const lang = q.lang ? { lang: q.lang } : {};
  const buttons = q.items.map((item) => {
    const btn = h('button', {
      class: `order-item${item.emoji ? ' order-picture' : ''}`, 'data-value': String(item.value), 'data-label': item.label,
      'aria-label': item.label || `Taille ${item.value + 1}`, ...lang,
    }, face(item));
    btn.addEventListener('click', () => {
      if (ctx.session.locked || btn.disabled) return;
      if (item.value !== null && same(item, sorted[next])) {
        btn.disabled = true;
        btn.classList.add('placed');
        slots[next].replaceChildren(content(item));
        slots[next].classList.add('filled');
        buttons.forEach((b) => b.classList.remove('hint'));
        next++;
        playSound('tap');
        if (next === sorted.length) {
          zone.classList.add('answered');
          markCorrect(ctx);
        }
        return;
      }
      btn.classList.add('shake');
      setTimeout(() => btn.classList.remove('shake'), 400);
      const hint = ctx.session.attempts >= 1;
      if (hint) buttons.find((b, i) => !b.disabled && q.items[i].value !== null && same(q.items[i], sorted[next]))?.classList.add('hint');
      markWrong(ctx, { message: hint ? 'Touche celui qui brille !' : 'Essaie encore !', given: item.label || `taille ${item.value + 1}` });
    });
    return btn;
  });
  // des mots entiers (une phrase à remettre dans l'ordre) : écrits un peu plus petit
  const words = q.items.some((it) => (it.label || '').length > 2);
  const zone = h('div', { class: `choices order center${words ? ' words' : ''}${captions ? ' captions' : ''}` },
    h('div', { class: `order-slots n${slots.length}` }, slots.flatMap((slot, i) => (i && sign ? [h('span', { class: 'order-sign', 'aria-hidden': 'true' }, sign), slot] : [slot]))),
    h('div', { class: `order-items n${q.items.length}` }, buttons));
  return zone;
}
