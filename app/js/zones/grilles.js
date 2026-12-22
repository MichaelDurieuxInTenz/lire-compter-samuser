// Façons de répondre sur une grille : sudoku, symétrie, dessin caché.

import { access } from '../etat.js';
import { markCorrect, markWrong } from '../partie/reponses.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';

// ---- Sudoku : toucher une case vide, puis une image ou un chiffre

export function sudokuZone(ctx) {
  const { q } = ctx;
  const { size, box: [br, bc], puzzle, solution, symbols } = q.stage;
  const grid = [...puzzle];
  const misses = grid.map(() => 0);
  let selected = grid.indexOf(null);
  const label = (i) => `Ligne ${Math.floor(i / size) + 1}, colonne ${(i % size) + 1}${grid[i] === null ? ', vide' : ` : ${symbols[grid[i]]}`}`;
  const cells = grid.map((v, i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    const classes = ['sudoku-cell'];
    if (v !== null) classes.push('given');
    if (c % bc === bc - 1 && c < size - 1) classes.push('box-right');
    if (r % br === br - 1 && r < size - 1) classes.push('box-bottom');
    const el = h('button', { class: classes.join(' '), 'data-cell': i, 'aria-label': label(i) }, v === null ? '' : symbols[v]);
    el.addEventListener('click', () => {
      if (ctx.session.locked || grid[i] !== null) return;
      selected = i;
      refresh();
    });
    return el;
  });
  // la ligne, la colonne et le carré de la case choisie sont teintés (repère pour le 9 × 9)
  const sameBox = (a, b) => Math.floor(Math.floor(a / size) / br) === Math.floor(Math.floor(b / size) / br)
    && Math.floor((a % size) / bc) === Math.floor((b % size) / bc);
  const isPeer = (i) => selected >= 0 && i !== selected
    && (Math.floor(i / size) === Math.floor(selected / size) || i % size === selected % size || sameBox(i, selected));
  const refresh = () => cells.forEach((el, i) => {
    el.classList.toggle('selected', i === selected);
    el.classList.toggle('peer', isPeer(i));
    el.setAttribute('aria-label', label(i));
  });
  // pourquoi c'est faux : la même image est déjà dans la ligne, la colonne ou le carré
  const conflict = (cell, v) => {
    const r = Math.floor(cell / size);
    const c = cell % size;
    if (grid.some((x, i) => x === v && Math.floor(i / size) === r)) return 'cette ligne';
    if (grid.some((x, i) => x === v && i % size === c)) return 'cette colonne';
    if (grid.some((x, i) => x === v && sameBox(i, cell))) return 'ce carré';
    return null;
  };
  const choose = (v) => {
    if (ctx.session.locked || selected < 0) return;
    const i = selected;
    if (solution[i] === v) {
      grid[i] = v;
      cells[i].textContent = symbols[v];
      cells[i].classList.add('found');
      palette.forEach((p) => p.classList.remove('hint'));
      playSound('tap');
      // case vide suivante (en continuant après celle-ci)
      const order = [...grid.keys()].slice(i + 1).concat([...grid.keys()].slice(0, i + 1));
      selected = order.find((k) => grid[k] === null) ?? -1;
      refresh();
      if (selected === -1) {
        zone.classList.add('answered');
        markCorrect(ctx);
      }
      return;
    }
    misses[i]++;
    cells[i].classList.add('shake');
    setTimeout(() => cells[i].classList.remove('shake'), 400);
    const where = conflict(i, v);
    markWrong(ctx, { message: where ? `Il y en a déjà dans ${where} !` : 'Essaie encore !', given: `${symbols[v]} (case ${i + 1})` });
    if (misses[i] >= 2) palette[solution[i]].classList.add('hint');
  };
  const palette = symbols.map((sym, v) => h('button', { class: 'sudoku-symbol', 'data-symbol': v, onclick: () => choose(v) }, sym));
  const board = h('div', { class: `sudoku size-${size}`, style: { '--size': size } }, cells);
  const zone = h('div', { class: `choices sudoku-palette size-${size}`, style: { '--n': size } }, palette);
  refresh();
  return { stage: h('div', { class: 'stage stage-sudoku' }, board), zone };
}

// ---- Symétrie : colorier les cases de l'autre côté du trait

export function symmetryZone(ctx) {
  const { q } = ctx;
  const { cols, rows, axis, model, solution } = q.stage;
  const isTarget = (i) => (axis === 'v' ? i % cols >= cols / 2 : Math.floor(i / cols) >= rows / 2);
  const filled = new Set();
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const target = isTarget(i);
    const el = h(target ? 'button' : 'span', {
      class: `sym-cell ${target ? 'target' : 'model'}${model.includes(i) ? ' on' : ''}`,
      'data-cell': i,
      'aria-label': target ? `Case ${Math.floor(i / cols) + 1}-${(i % cols) + 1}` : undefined,
      'aria-pressed': target ? 'false' : undefined,
    });
    if (target) {
      el.addEventListener('click', () => {
        if (ctx.session.locked) return;
        if (filled.has(i)) filled.delete(i);
        else filled.add(i);
        el.classList.toggle('on', filled.has(i));
        el.classList.remove('wrong', 'hint');
        el.setAttribute('aria-pressed', String(filled.has(i)));
        playSound('tap');
      });
    }
    return el;
  });
  const validate = () => {
    if (ctx.session.locked) return;
    const wrong = [...filled].filter((c) => !solution.includes(c));
    const missing = solution.filter((c) => !filled.has(c));
    if (!wrong.length && !missing.length) {
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    wrong.forEach((c) => cells[c].classList.add('wrong'));
    setTimeout(() => wrong.forEach((c) => cells[c].classList.remove('wrong')), 1600);
    if (ctx.session.attempts >= 1) missing.forEach((c) => cells[c].classList.add('hint'));
    markWrong(ctx, {
      message: wrong.length ? 'Regarde bien dans le miroir !' : `Il manque ${missing.length} case${missing.length > 1 ? 's' : ''} !`,
      given: `${filled.size} cases`,
    });
  };
  const grid = h('div', { class: `sym-grid axis-${axis}`, style: { '--cols': cols, '--rows': rows } }, cells);
  const zone = h('div', { class: 'choices sym-zone' }, h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ J’ai fini'));
  return { stage: h('div', { class: 'stage stage-sym' }, grid), zone };
}

// ---- Le dessin caché (picross) : colorier les cases d'après les nombres ; un dessin apparaît

export function picrossZone(ctx) {
  const { q } = ctx;
  const { cols, rows, rowClues, colClues, solution, given, colors, name, legend } = q.stage;
  const goal = new Set(solution);
  const filled = new Set(given); // les cases données sont déjà coloriées (et ne s'effacent pas)
  const crossed = new Set(); // les croix : des cases que l'enfant sait vides
  let tool = 'fill';
  let painting = null; // glisser le doigt colorie (ou efface) plusieurs cases d'un coup
  const lineOf = (r) => Array.from({ length: cols }, (_, c) => (filled.has(r * cols + c) ? 1 : 0));
  const colOf = (c) => Array.from({ length: rows }, (_, r) => (filled.has(r * cols + c) ? 1 : 0));
  const runs = (line) => line.join('').split('0').filter(Boolean).map((s) => s.length).join(',');
  const clueEl = (clue, cls, label) => h('span', { class: `pc-clue ${cls}`, 'aria-label': `${label} : ${clue.length ? clue.join(', ') : 'aucune case'}` },
    (clue.length ? clue : [0]).map((n) => h('b', {}, n)));
  const rowEls = rowClues.map((clue, r) => clueEl(clue, 'pc-row', `Ligne ${r + 1}`));
  const colEls = colClues.map((clue, c) => clueEl(clue, 'pc-col', `Colonne ${c + 1}`));
  const cellLabel = (i) => `Ligne ${Math.floor(i / cols) + 1}, colonne ${(i % cols) + 1}${filled.has(i) ? ', coloriée' : crossed.has(i) ? ', croix' : ''}`;
  const cells = Array.from({ length: cols * rows }, (_, i) => h('button', { class: `pc-cell${given.includes(i) ? ' given' : ''}`, 'data-cell': i }));
  const draw = (i) => {
    cells[i].classList.toggle('on', filled.has(i));
    cells[i].classList.toggle('crossed', crossed.has(i));
    cells[i].setAttribute('aria-label', cellLabel(i));
  };
  // une ligne (ou une colonne) qui a ses bons nombres est barrée ; celle qui a déjà trop de cases
  // coloriées (plus que ses nombres, ou un groupe plus long que le plus grand) est signalée par « ! »
  const tooMany = (line, clue) => {
    const groups = runs(line).split(',').filter(Boolean).map(Number);
    const sum = clue.reduce((a, b) => a + b, 0);
    return groups.reduce((a, b) => a + b, 0) > sum || groups.some((g) => g > Math.max(0, ...clue));
  };
  // une ligne où « Vérifier » a montré une case en trop n'est pas finie, même si ses nombres y sont
  const hasWrong = (indices) => indices.some((i) => cells[i].classList.contains('wrong'));
  const markClue = (el, line, clue, label, indices) => {
    const done = runs(line) === clue.join(',') && !hasWrong(indices);
    const over = !done && tooMany(line, clue);
    el.classList.toggle('done', done);
    el.classList.toggle('over', over);
    el.setAttribute('aria-label', `${label} : ${clue.length ? clue.join(', ') : 'aucune case'}${done ? ', fini' : over ? ', trop de cases coloriées' : ''}`);
  };
  const refreshClues = () => {
    rowEls.forEach((el, r) => markClue(el, lineOf(r), rowClues[r], `Ligne ${r + 1}`, Array.from({ length: cols }, (_, c) => r * cols + c)));
    colEls.forEach((el, c) => markClue(el, colOf(c), colClues[c], `Colonne ${c + 1}`, Array.from({ length: rows }, (_, r) => r * cols + c)));
  };
  const finished = () => filled.size === goal.size && [...goal].every((i) => filled.has(i));
  const win = () => {
    crossed.clear();
    cells.forEach((el, i) => {
      draw(i);
      el.classList.remove('hint', 'wrong');
      if (goal.has(i)) el.style.background = colors[i];
    });
    board.classList.add('finished');
    zone.replaceChildren(h('span', { class: 'dots-name' }, `C’est ${name} !`));
    zone.classList.add('answered');
    markCorrect(ctx);
  };
  const apply = (i) => {
    if (given.includes(i)) return;
    const { mode } = painting;
    if (mode === 'fill') { filled.add(i); crossed.delete(i); }
    else if (mode === 'erase') filled.delete(i);
    else if (mode === 'cross') { if (!filled.has(i)) crossed.add(i); }
    else crossed.delete(i);
    cells[i].classList.remove('wrong', 'hint');
    draw(i);
    refreshClues();
  };
  const start = (i) => {
    if (ctx.session.locked || given.includes(i)) return;
    painting = { mode: tool === 'fill' ? (filled.has(i) ? 'erase' : 'fill') : (crossed.has(i) ? 'uncross' : 'cross'), last: i };
    apply(i);
    playSound('tap');
  };
  const end = () => {
    if (!painting) return;
    painting = null;
    if (finished()) win();
  };
  const board = h('div', {
    class: 'picross',
    role: 'group',
    'aria-label': 'Grille du dessin caché',
    style: {
      '--cols': cols, '--rows': rows,
      '--rw': Math.max(1, ...rowClues.map((c) => c.length)), '--ch': Math.max(1, ...colClues.map((c) => c.length)),
    },
  }, h('span', { class: 'pc-corner' }), colEls, rowEls.flatMap((el, r) => [el, ...cells.slice(r * cols, (r + 1) * cols)]));
  board.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.pc-cell');
    if (!cell) return;
    e.preventDefault();
    try { board.setPointerCapture(e.pointerId); } catch { /* le doigt peut sortir de la grille et revenir */ }
    start(Number(cell.dataset.cell));
  });
  board.addEventListener('pointermove', (e) => {
    if (!painting || access().tapOnly) return; // toucher plutôt que glisser : une case par toucher
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pc-cell');
    const i = cell && board.contains(cell) ? Number(cell.dataset.cell) : -1;
    if (i < 0 || i === painting.last) return;
    painting.last = i;
    apply(i);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => board.addEventListener(type, end));
  // au clavier (Entrée ou Espace sur une case), un appui = une case
  board.addEventListener('click', (e) => {
    const cell = e.target.closest('.pc-cell');
    if (!cell || e.detail !== 0) return;
    start(Number(cell.dataset.cell));
    end();
  });
  const validate = () => {
    if (ctx.session.locked) return;
    if (finished()) return win();
    const wrong = [...filled].filter((i) => !goal.has(i));
    const missing = solution.filter((i) => !filled.has(i));
    // les cases coloriées en trop restent marquées (« ! ») jusqu'à ce que l'enfant y touche
    wrong.forEach((i) => cells[i].classList.add('wrong'));
    refreshClues();
    // à partir de la deuxième erreur, les cases qui manquent sont entourées (sans leur croix)
    const help = ctx.session.attempts >= 1;
    if (help) {
      missing.forEach((i) => {
        crossed.delete(i);
        cells[i].classList.add('hint');
        draw(i);
      });
    }
    let message;
    if (wrong.length) {
      message = wrong.length === 1
        ? 'Une case est coloriée en trop : touche-la pour l’effacer.'
        : 'Des cases sont coloriées en trop : touche-les pour les effacer.';
    } else {
      message = `Il manque ${missing.length} case${missing.length > 1 ? 's' : ''} !`;
    }
    if (help && missing.length) message += ' Colorie les cases entourées.';
    markWrong(ctx, { message, given: `${filled.size} cases` });
  };
  const tools = [['fill', '✏️ Colorier'], ['cross', '✕ Croix']].map(([id, text]) => h('button', {
    class: `pc-tool${id === tool ? ' on' : ''}`, 'data-tool': id, 'aria-pressed': String(id === tool),
    onclick: () => {
      tool = id;
      tools.forEach((b) => {
        b.classList.toggle('on', b.dataset.tool === id);
        b.setAttribute('aria-pressed', String(b.dataset.tool === id));
      });
    },
  }, text));
  const zone = h('div', { class: 'choices picross-zone' },
    h('div', { class: 'pc-tools', role: 'group', 'aria-label': 'Outil' }, tools),
    h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ Vérifier'));
  cells.forEach((_, i) => draw(i));
  refreshClues();
  // petites grilles : un exemple sous la grille (« 3 » = trois cases à la suite, « 1 1 » = une case,
  // un blanc, une case)
  const square = (on) => h('i', { class: on ? 'on' : '' });
  const example = (clue, line, label) => h('span', { class: 'pc-example', role: 'img', 'aria-label': label },
    h('b', {}, clue), h('span', { class: 'pc-arrow', 'aria-hidden': 'true' }, '→'), h('span', { class: 'pc-squares' }, line.map(square)));
  const legendEl = legend ? h('div', { class: 'pc-legend' },
    example('3', [1, 1, 1], '3 : trois cases coloriées à la suite'),
    example('1 1', [1, 0, 1], '1 1 : une case, un blanc, puis une case')) : null;
  return { stage: h('div', { class: 'stage stage-picross' }, board, legendEl), zone };
}
