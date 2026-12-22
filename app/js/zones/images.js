// Façons de répondre avec des images : puzzle, memory, coloriage magique.

import { keyButton } from '../commun.js';
import { rng, say } from '../etat.js';
import { markCorrect, markWrong, nudge } from '../partie/reponses.js';
import { shuffle } from '../random.js';
import { colorName, emojiColorName } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';

// ---- Le puzzle : toucher deux pièces pour les échanger

/** Un morceau de l'image : le même dessin, recadré sur la case (x, y). */
function puzzlePiece({ cols, rows, picture, colors }, piece) {
  const w = 100 / cols;
  const hh = 100 / rows;
  const x = (piece % cols) * w;
  const y = Math.floor(piece / cols) * hh;
  const el = h('span', { class: 'pz-piece', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="${x} ${y} ${w} ${hh}" preserveAspectRatio="none">
    <defs><linearGradient id="pz${piece}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
      <stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>
    <rect x="0" y="0" width="100" height="100" fill="url(#pz${piece})"/>
    <circle cx="14" cy="14" r="7" fill="#fff" opacity="0.7"/><circle cx="86" cy="86" r="10" fill="#fff" opacity="0.35"/>
    <text x="50" y="54" font-size="${Math.min(cols, rows) / Math.max(cols, rows) * 78}" text-anchor="middle" dominant-baseline="middle">${picture}</text>
  </svg>`;
  return el;
}

export function swapZone(ctx) {
  const { q } = ctx;
  const { cols, rows } = q.stage;
  const order = [...q.stage.order];
  let selected = null;
  const board = h('div', { class: 'pz-board', style: { '--cols': cols, '--rows': rows } });
  const draw = () => {
    // au clavier, la pièce qui avait le focus le garde après l'échange
    const focused = board.contains(document.activeElement) ? document.activeElement.dataset.pos : null;
    board.replaceChildren(...order.map((piece, pos) => {
      const tile = h('button', {
        class: `pz-tile${selected === pos ? ' selected' : ''}${piece === pos ? ' placed' : ''}`,
        'data-pos': pos,
        'data-piece': piece,
        'aria-label': `Pièce ${pos + 1}${piece === pos ? ', bien placée' : ''}${selected === pos ? ', choisie' : ''}`,
      }, puzzlePiece(q.stage, piece));
      tile.addEventListener('click', () => {
        if (ctx.session.locked) return;
        if (selected === null) selected = pos;
        else if (selected === pos) selected = null;
        else {
          [order[selected], order[pos]] = [order[pos], order[selected]];
          selected = null;
          playSound('tap');
        }
        draw();
        checkSolved();
      });
      return tile;
    }));
    if (focused !== null) board.querySelector(`[data-pos="${focused}"]`)?.focus();
  };
  const checkSolved = () => {
    if (!order.every((v, i) => v === i)) return;
    board.classList.add('solved');
    zone.classList.add('answered');
    markCorrect(ctx);
  };
  // l'aide place une pièce ; elle compte comme une aide (pas d'étoile du premier coup)
  const help = () => {
    if (ctx.session.locked) return;
    const pos = order.findIndex((v, i) => v !== i);
    const from = order.indexOf(pos);
    [order[pos], order[from]] = [order[from], order[pos]];
    ctx.session.attempts++;
    selected = null;
    playSound('tap');
    draw();
    checkSolved();
  };
  draw();
  // le modèle, en petit, pour comparer
  const model = h('div', { class: 'pz-model', style: { '--cols': cols, '--rows': rows } },
    Array.from({ length: cols * rows }, (_, i) => puzzlePiece(q.stage, i)));
  const zone = h('div', { class: 'choices pz-zone' },
    h('span', { class: 'pz-model-label' }, 'Le modèle :'), model,
    h('button', { class: 'pz-hint', onclick: help, 'aria-label': 'Aide : placer une pièce' }, '💡'));
  return { stage: h('div', { class: 'stage stage-puzzle' }, board), zone };
}

// ---- Le memory : retourner deux cartes, retrouver les paires

export function memoryZone(ctx) {
  const { q } = ctx;
  const n = q.cards.length;
  const cols = n <= 4 ? 2 : n <= 6 ? 3 : n <= 16 ? 4 : 5;
  const rows = Math.ceil(n / cols);
  const open = [];
  const found = new Set();
  let misses = 0;
  let busy = false;
  const count = h('span', { class: 'memory-count', 'aria-live': 'polite' }, `0 / ${n / 2}`);
  const cards = q.cards.map((card, i) => {
    const el = h('button', { class: 'memory-card', 'data-card': i, 'aria-label': 'Carte retournée' },
      h('span', { class: `memory-face${card.small ? ' small' : ''}${card.word ? ' word' : ''}`, lang: card.lang },
        card.label, card.word ? null : emojiColorName(card.label)));
    el.addEventListener('click', () => {
      if (ctx.session.locked || busy || found.has(i) || open.includes(i)) return;
      open.push(i);
      el.classList.add('open');
      el.setAttribute('aria-label', card.small ? `${card.pair} objets` : String(card.label));
      playSound('tap');
      if (open.length < 2) return;
      const [a, b] = open;
      if (q.cards[a].pair === q.cards[b].pair) {
        found.add(a).add(b);
        open.length = 0;
        cards[a].classList.add('found');
        cards[b].classList.add('found');
        count.textContent = `${found.size / 2} / ${n / 2}`;
        if (q.cards[a].say && found.size < n) say(ctx.session.guide, q.cards[a].say);
        if (found.size === n) {
          // beaucoup d'essais ratés : pas d'étoile du premier coup
          if (misses > n) ctx.session.attempts = 1;
          zone.classList.add('answered');
          markCorrect(ctx);
        }
        return;
      }
      misses++;
      busy = true;
      setTimeout(() => {
        for (const k of open) {
          cards[k].classList.remove('open');
          cards[k].setAttribute('aria-label', 'Carte retournée');
        }
        open.length = 0;
        busy = false;
      }, 900);
    });
    return el;
  });
  const grid = h('div', { class: 'memory-grid', style: { '--cols': cols, '--rows': rows } }, cards);
  const zone = h('div', { class: 'choices memory-zone' }, h('span', {}, 'Paires trouvées : '), count);
  return { stage: h('div', { class: 'stage stage-memory' }, grid), zone };
}

// ---- Le coloriage magique : la couleur de chaque zone dépend du nombre écrit dedans

export function colorbyZone(ctx) {
  const { q } = ctx;
  const { zones, legend } = q.stage;
  let color = null;
  const done = new Set();
  const misses = zones.map(() => 0);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('class', 'magic-drawing');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Dessin à colorier');
  const zoneLabel = (i) => `Zone ${i + 1} : ${zones[i].label}${done.has(i) ? ', coloriée' : ''}`;
  const shapes = zones.map((z, i) => {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', z.d);
    path.setAttribute('fill', '#ffffff');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('class', 'magic-zone');
    path.dataset.zone = i;
    path.addEventListener('click', () => paint(i));
    keyButton(path); // au clavier : Tab jusqu'à la zone, puis Entrée
    svg.append(path);
    return path;
  });
  shapes.forEach((path, i) => path.setAttribute('aria-label', zoneLabel(i)));
  // les nombres par-dessus (ils ne captent pas le doigt)
  zones.forEach((z) => {
    const t = document.createElementNS(ns, 'text');
    t.setAttribute('x', z.at[0]);
    t.setAttribute('y', z.at[1]);
    t.setAttribute('class', `magic-label${z.label.length > 3 ? ' long' : ''}`);
    t.textContent = z.label;
    svg.append(t);
  });
  const paint = (i) => {
    if (ctx.session.locked || done.has(i)) return;
    if (color === null) {
      buttons.forEach((b) => b.classList.add('hint'));
      nudge(ctx, 'Choisis d’abord une couleur en bas !');
      return;
    }
    if (zones[i].c === color) {
      done.add(i);
      shapes[i].setAttribute('aria-label', zoneLabel(i));
      shapes[i].setAttribute('fill', legend[color].hex);
      shapes[i].classList.add('painted');
      playSound('tap');
      if (done.size === zones.length) {
        zone.classList.add('answered');
        markCorrect(ctx);
      }
      return;
    }
    misses[i]++;
    shapes[i].classList.add('shake');
    setTimeout(() => shapes[i].classList.remove('shake'), 400);
    const right = legend[zones[i].c];
    markWrong(ctx, {
      message: misses[i] >= 2 ? `Ici, c’est ${right.n} : le ${right.name} !` : 'Regarde bien le nombre !',
      given: `${legend[color].name} pour ${zones[i].label}`,
    });
    if (misses[i] >= 2) buttons[zones[i].c].classList.add('hint');
  };
  // en anglais : la légende dit « 1 red, 2 blue… » et les pots de peinture n'ont pas de nom
  const words = legend.some((c) => c.word);
  const buttons = legend.map((c, i) => {
    const btn = h('button', {
      class: 'magic-color', 'data-color': i, style: { '--paint': c.hex },
      'aria-label': words ? c.name : `${c.n} : ${c.name}`, 'aria-pressed': 'false',
    }, h('span', { class: 'magic-swatch', 'aria-hidden': 'true' }), words ? null : h('span', { class: 'magic-n' }, c.n), colorName(c.name));
    btn.addEventListener('click', () => {
      color = i;
      buttons.forEach((b, k) => {
        b.classList.toggle('on', k === i);
        b.classList.remove('hint');
        b.setAttribute('aria-pressed', String(k === i));
      });
      playSound('tap');
    });
    return btn;
  });
  const zone = h('div', { class: `choices magic-palette${words ? ' with-legend' : ''}` },
    words ? h('div', { class: 'magic-legend' }, legend.map((c) => h('span', { class: 'magic-key' }, h('b', {}, c.n), ' ', h('span', { lang: 'en' }, c.word)))) : null,
    h('div', { class: 'magic-buttons', style: { '--n': legend.length } }, words ? shuffle(rng, buttons) : buttons));
  return { stage: h('div', { class: 'stage stage-magic' }, svg), zone };
}
