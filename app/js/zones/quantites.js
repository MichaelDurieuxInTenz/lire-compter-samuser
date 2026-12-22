// Façons de répondre avec des objets : entourer, remplir un panier, partager, opération posée.

import { app, frenchSpacing, keyButton, SVG_NS } from '../commun.js';
import { access, say } from '../etat.js';
import { markCorrect, markWrong } from '../partie/reponses.js';
import { columnGrid } from '../render.js';
import { h } from '../render-base.js';
import { playSound } from '../sounds.js';
import { choiceZone, PAIR_COLORS } from './choix.js';

// ---- Faire des patates : entourer des paquets au doigt (ou toucher les objets un par un)

function pointInPolygon([x, y], polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function lassoZone(ctx) {
  const { q } = ctx;
  const { emoji, many, count, group, cols, rows, positions } = q.stage;
  const needed = Math.floor(count / group);
  const grouped = new Set();
  let groups = 0;
  let picked = [];
  const guide = ctx.session.guide;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'lasso-lines');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  // une marge de 5 % tout autour : aucun objet ne touche le bord du cadre
  const spot = positions.map((p) => [5 + p.x * 0.9, 5 + p.y * 0.9]);
  const { tapOnly } = access();
  // au clavier : chaque objet est un bouton (Tab, puis Entrée pour le choisir)
  const objects = spot.map(([x, y], i) => keyButton(h('span', {
    class: 'lasso-object', 'data-i': i, style: { left: `${x}%`, top: `${y}%` }, 'aria-pressed': 'false',
  }, emoji), `${q.stage.one || emoji} ${i + 1}`));
  const field = h('div', { class: 'lasso-field', role: 'group', 'aria-label': `${count} ${many}`, style: { '--cols': cols, '--rows': rows } }, svg, objects);
  const help = h('p', { class: 'lasso-help' }, tapOnly
    ? `Touche ${group} ${emoji}, un par un, pour faire un paquet.`
    : `Entoure ${group} ${emoji} avec ton doigt, ou touche-les un par un.`);
  const zone = h('div', { class: 'choices lasso-zone' }, help);

  const newPath = (cls) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', cls);
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(path);
    return path;
  };
  const pathData = (pts, closed) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}${closed ? ' Z' : ''}`;
  const tell = (message) => {
    ctx.feedback.replaceChildren(h('p', { class: 'try-again' }, message));
    say(guide, message);
  };
  const askTotal = () => {
    const rest = count - groups * group;
    field.classList.add('done');
    const summary = `${groups === 1 ? 'Un paquet' : `${groups} paquets`} de ${group}${rest ? ` et ${rest} tout seul${rest > 1 ? 's' : ''}` : ''}.`;
    const bubble = app.querySelector('.instruction .bubble');
    if (bubble) bubble.textContent = 'Combien en tout ?';
    ctx.feedback.replaceChildren();
    zone.replaceChildren(h('p', { class: 'lasso-summary' }, summary), choiceZone(ctx));
    say(guide, `${summary} Combien y en a-t-il en tout ?`);
  };
  const closeGroup = (members, outline) => {
    const color = PAIR_COLORS[groups % PAIR_COLORS.length];
    groups++;
    for (const i of members) {
      grouped.add(i);
      objects[i].classList.remove('picked');
      objects[i].classList.add('grouped');
      objects[i].setAttribute('aria-pressed', 'true');
      objects[i].setAttribute('aria-label', `${q.stage.one || emoji} ${i + 1}, dans le paquet ${groups}`);
      objects[i].style.setProperty('--pair', color);
      objects[i].dataset.group = groups;
      delete objects[i].dataset.n;
    }
    if (outline) {
      outline.setAttribute('class', 'patate done');
      outline.style.stroke = color;
      outline.style.fill = `${color}22`;
    }
    picked = [];
    playSound('tap');
    ctx.feedback.replaceChildren();
    if (groups === needed) askTotal();
    else say(guide, `${groups === 1 ? 'Un paquet' : `${groups} paquets`} !`);
  };
  const togglePick = (i) => {
    if (grouped.has(i)) return;
    if (picked.includes(i)) {
      picked = picked.filter((x) => x !== i);
      objects[i].classList.remove('picked');
      delete objects[i].dataset.n;
    } else {
      picked.push(i);
      objects[i].classList.add('picked');
    }
    objects[i].setAttribute('aria-pressed', String(picked.includes(i)));
    picked.forEach((x, n) => { objects[x].dataset.n = n + 1; });
    if (picked.length === group) closeGroup(picked, null);
  };

  let points = null;
  let live = null;
  const norm = (e) => {
    const r = field.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  // toucher un objet (toucher plutôt que glisser, ou Entrée au clavier) : il est choisi
  field.addEventListener('click', (e) => {
    if ((!tapOnly && e.detail !== 0) || ctx.session.locked || groups === needed) return;
    const target = e.target.closest('.lasso-object');
    if (target && field.contains(target)) togglePick(Number(target.dataset.i));
  });
  field.addEventListener('pointerdown', (e) => {
    if (ctx.session.locked || groups === needed || tapOnly) return;
    e.preventDefault();
    field.setPointerCapture?.(e.pointerId);
    points = [norm(e)];
    live = newPath('patate live');
  });
  field.addEventListener('pointermove', (e) => {
    if (!points) return;
    const p = norm(e);
    const last = points.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return;
    points.push(p);
    live.setAttribute('d', pathData(points, false));
  });
  field.addEventListener('pointerup', (e) => {
    if (!points) return;
    const pts = points;
    points = null;
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (length < 15) {
      // un simple toucher : on choisit l'objet touché
      live.remove();
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.lasso-object');
      if (target && field.contains(target)) togglePick(Number(target.dataset.i));
      return;
    }
    live.setAttribute('d', pathData(pts, true));
    const inside = spot.map((_, i) => i).filter((i) => !grouped.has(i) && pointInPolygon(spot[i], pts));
    if (inside.length === group) {
      picked.forEach((i) => { objects[i].classList.remove('picked'); delete objects[i].dataset.n; });
      picked = [];
      closeGroup(inside, live);
      return;
    }
    live.setAttribute('class', 'patate wrong');
    const wrongPath = live;
    setTimeout(() => wrongPath.remove(), 700);
    tell(inside.length === 0
      ? `Entoure ${group} ${many} avec ton doigt.`
      : `Il en faut ${group} dans une patate. Tu en as entouré ${inside.length}.`);
  });
  field.addEventListener('pointercancel', () => {
    points = null;
    live?.remove();
  });
  return { stage: h('div', { class: 'stage stage-lasso' }, field), zone };
}

// ---- Le panier : fabriquer une collection

export function buildZone(ctx) {
  const { q } = ctx;
  const { items, tens, perRow, limit } = q.stage;
  const mixed = items.length > 1;
  const counts = items.map(() => 0); // fruits posés un par un, par sorte
  let bags = 0; // sachets de 10 (un seul fruit)
  const basket = h('div', { class: `basket per-${perRow}${mixed ? ' mixed' : ''}` });
  const counter = h('p', { class: 'basket-count', hidden: true });
  const amount = (i) => counts[i] + (i === 0 ? 10 * bags : 0);
  const render = () => {
    basket.replaceChildren(
      ...Array.from({ length: bags }, () => h('button', {
        class: 'bag-item',
        'aria-label': 'Enlever un sachet de 10',
        onclick: () => { bags--; render(); },
      }, Array.from({ length: 10 }, () => h('span', {}, items[0].emoji)))),
      ...items.map((item, i) => (counts[i] || !mixed
        ? h('div', { class: 'basket-singles' }, Array.from({ length: counts[i] }, () => h('button', {
          class: 'basket-item',
          'data-fruit': i,
          'aria-label': `Enlever ${item.one}`,
          onclick: () => { counts[i]--; render(); },
        }, item.emoji)))
        : null)).filter(Boolean)); // un fruit pas encore posé : rien (replaceChildren écrirait « null »)
    if (!bags && counts.every((c) => !c)) basket.append(h('span', { class: 'basket-empty' }, '🧺'));
    const parts = items.map((item, i) => `${amount(i)} ${item.emoji}`);
    counter.textContent = `Tu as mis ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0]}.`;
  };
  const add = (i, n = 1) => {
    if (ctx.session.locked || amount(i) + n > limit) return;
    if (n === 10) bags++;
    else counts[i]++;
    render();
  };
  const validate = () => {
    if (ctx.session.locked) return;
    const wrong = items.findIndex((item, i) => amount(i) !== item.target);
    if (wrong === -1) {
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    const item = items[wrong];
    const tooMany = amount(wrong) > item.target;
    let message = tooMany ? 'Il y en a trop !' : 'Il en manque !';
    if (mixed) message = tooMany ? `Il y a trop de ${item.many} !` : `Il manque des ${item.many} !`;
    if (ctx.session.attempts >= 1) counter.hidden = false;
    markWrong(ctx, { message, given: items.map((it, i) => `${amount(i)} ${it.many}`).join(', ') });
  };
  render();
  // la liste de courses en images, pour les enfants qui ne lisent pas encore
  const list = mixed
    ? h('div', { class: 'shopping-list', 'aria-hidden': 'true' },
      items.map((item) => h('span', { class: 'shopping-item' }, h('b', {}, item.target), ' ', item.emoji)))
    : null;
  const zone = h('div', { class: 'choices build' },
    h('div', { class: 'build-buttons' },
      items.map((item, i) => h('button', {
        class: 'add-btn',
        'data-add': '1',
        'data-fruit': i,
        'aria-label': `+1 : ajouter ${item.one}`,
        onclick: () => add(i),
      }, h('span', { class: 'add-emoji' }, item.emoji), '+1')),
      tens ? h('button', { class: 'add-btn bag', 'data-add': '10', onclick: () => add(0, 10) }, h('span', { class: 'add-emoji' }, '🛍️'), '+10') : null),
    h('button', { class: 'big-btn primary validate-btn', onclick: validate }, '✔ J’ai fini'));
  return { stage: h('div', { class: 'stage stage-build' }, list, basket, counter), zone };
}

// ---- Le partage : donner les objets un par un aux enfants (ou les ranger par paquets)

// Objets par ligne dans l'assiette d'un enfant, selon le nombre d'enfants (comme dans css/jeux-schemas.css).
const SHARE_PER_ROW = { 2: 6, 3: 5, 4: 4, 5: 3 };

export function shareZone(ctx) {
  const { q } = ctx;
  const { emoji, total, groups, size, who } = q.stage;
  const packets = Boolean(size);
  const guide = ctx.session.guide;
  let left = total;
  let finished = false;
  let selected = false; // un objet du tas est choisi : le prochain enfant touché le reçoit
  // objets de chaque assiette ; en paquets, objets de chaque paquet (le dernier est ouvert)
  const counts = packets ? [0] : who.map(() => 0);
  // une assiette ne peut pas recevoir beaucoup plus que sa part : le dessin ne déborde jamais
  const cap = packets ? size : Math.ceil(total / groups) + 2;
  const perRow = total > 10 ? 10 : 5;
  const pileEl = h('div', { class: `share-pile per-${perRow}`, style: { '--rows': Math.ceil(total / perRow) } });
  const holders = packets
    ? h('div', { class: 'share-bags', style: { '--rows': Math.ceil(Math.floor(total / size) / 2) } })
    : h('div', { class: `share-plates n${groups}`, style: { '--rows': Math.ceil(cap / SHARE_PER_ROW[groups]) } });
  const help = h('p', { class: 'share-help' }, packets ? `Touche le paquet pour y mettre 1 ${emoji}.` : `Touche un enfant pour lui donner 1 ${emoji}.`);
  const zone = h('div', { class: 'choices share-zone' }, help);

  const plates = packets ? [] : who.map((kid, i) => {
    const dish = h('span', { class: 'share-dish' });
    const count = h('span', { class: 'share-count', 'aria-hidden': 'true' });
    // toucher l'enfant (ou son assiette) lui donne un objet ; la flèche en reprend un, remis sur le tas
    const back = h('button', { class: 'share-back', 'aria-label': `Reprendre à l’enfant ${i + 1}`, hidden: true, onclick: () => takeBack(i) }, '↩');
    const el = h('div', { class: 'share-plate', 'data-plate': i },
      h('button', { class: 'share-give', 'aria-label': `Donner à l’enfant ${i + 1}`, onclick: () => give(i) },
        h('span', { class: 'share-who', 'aria-hidden': 'true' }, kid), dish),
      h('span', { class: 'share-foot' }, count, back));
    return { el, dish, count, back };
  });
  if (!packets) holders.append(...plates.map((p) => p.el));

  // glisser un objet du tas jusqu'à un enfant (ou jusqu'au paquet), ou le toucher
  const targetAt = (ev) => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.share-plate, .share-bag.open');
    return el && holders.contains(el) ? el : null;
  };
  const dropOn = (el) => (packets ? fill() : give(Number(el.dataset.plate)));
  const tapObject = () => {
    if (packets) return fill();
    selected = !selected;
    return render();
  };
  const pileObject = (i) => {
    const el = h('button', { class: `share-object${selected && i === left - 1 ? ' selected' : ''}`, 'aria-label': `Prendre 1 ${emoji}` }, emoji);
    let fromPointer = false; // le toucher est déjà traité au lever du doigt
    el.addEventListener('click', () => {
      if (fromPointer) { fromPointer = false; return; }
      if (!ctx.session.locked && !finished) tapObject(); // clavier, lecteur d'écran
    });
    el.addEventListener('pointerdown', (e) => {
      if (ctx.session.locked || finished) return;
      e.preventDefault();
      const start = [e.clientX, e.clientY];
      const rect = el.getBoundingClientRect();
      let ghost = null;
      let over = null;
      const move = (ev) => {
        if (access().tapOnly) return; // toucher plutôt que glisser : pas de glisser-déposer
        if (!ghost && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > 8) {
          ghost = h('div', { class: 'share-ghost', 'aria-hidden': 'true', style: { width: `${rect.width}px`, height: `${rect.height}px` } }, emoji);
          document.body.append(ghost);
          el.classList.add('dragging');
        }
        if (!ghost) return;
        ghost.style.transform = `translate(${ev.clientX - rect.width / 2}px, ${ev.clientY - rect.height / 2}px)`;
        ghost.hidden = true; // pour trouver l'enfant sous le doigt
        const target = targetAt(ev);
        ghost.hidden = false;
        if (target !== over) {
          over?.classList.remove('drop-target');
          target?.classList.add('drop-target');
          over = target;
        }
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        fromPointer = true;
        setTimeout(() => { fromPointer = false; }, 400);
        over?.classList.remove('drop-target');
        if (!ghost) return tapObject();
        ghost.remove();
        el.classList.remove('dragging');
        const target = ev.type === 'pointerup' ? targetAt(ev) : null;
        return target ? dropOn(target) : undefined;
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    return el;
  };

  const items = (n) => Array.from({ length: n }, () => h('span', { class: 'share-item' }, emoji));
  const render = () => {
    pileEl.replaceChildren(...Array.from({ length: left }, (_, i) => pileObject(i)));
    pileEl.setAttribute('aria-label', String(left));
    if (packets) {
      holders.replaceChildren(...counts.map((c, i) => (i === counts.length - 1 && c < size && !finished
        ? h('button', { class: 'share-bag open', 'data-bag': i, 'aria-label': `Mettre 1 ${emoji} dans le paquet`, onclick: () => fill() },
          items(c), Array.from({ length: size - c }, () => h('span', { class: 'share-slot' })))
        : h('span', { class: 'share-bag full', role: 'img', 'aria-label': `Un paquet de ${size}` }, items(c)))));
      return;
    }
    plates.forEach(({ el, dish, count, back }, i) => {
      dish.replaceChildren(...items(counts[i]));
      count.textContent = counts[i];
      back.hidden = !counts[i] || finished;
      el.classList.remove('hint');
    });
  };
  const finish = () => {
    finished = true;
    render();
    holders.classList.add('done');
    if (!q.ask) {
      zone.classList.add('answered');
      markCorrect(ctx);
      return;
    }
    // il reste à dire combien il en reste (ou combien de paquets) : les réponses apparaissent
    const bubble = app.querySelector('.instruction .bubble');
    if (bubble) bubble.textContent = frenchSpacing(q.ask.text);
    ctx.feedback.replaceChildren();
    zone.replaceChildren(...[q.ask.summary ? h('p', { class: 'share-summary' }, q.ask.summary) : null, choiceZone(ctx)].filter(Boolean));
    say(guide, [q.ask.summary, q.ask.text].filter(Boolean));
  };
  // tout ce qui se partage est donné (il ne reste que le reste) : les parts sont-elles égales ?
  const rest = packets ? 0 : total % groups;
  const check = (gave) => {
    if (left > rest) return;
    if (counts.every((c) => c === counts[0])) return finish();
    if (!gave) return;
    if (ctx.session.attempts >= 1) {
      const most = Math.max(...counts);
      plates.forEach(({ el }, i) => el.classList.toggle('hint', counts[i] === most));
    }
    markWrong(ctx, { message: 'Ils n’en ont pas tous autant. Touche la flèche pour en reprendre.', given: counts.join(', ') });
  };
  const give = (i) => {
    if (ctx.session.locked || finished || !left) return;
    if (counts[i] >= cap) {
      plates[i].el.classList.add('shake');
      setTimeout(() => plates[i].el.classList.remove('shake'), 400);
      return;
    }
    left--;
    counts[i]++;
    selected = false;
    playSound('tap');
    render();
    check(true);
  };
  const takeBack = (i) => {
    if (ctx.session.locked || finished || !counts[i]) return;
    counts[i]--;
    left++;
    render();
    check(false);
  };
  // en paquets : le paquet ouvert se ferme quand il est plein ; un autre s'ouvre s'il reste de quoi le remplir
  const fill = () => {
    if (ctx.session.locked || finished || !left) return;
    counts[counts.length - 1]++;
    left--;
    playSound('tap');
    if (counts.at(-1) === size) {
      if (left < size) return finish();
      counts.push(0);
    }
    render();
  };
  render();
  return { stage: h('div', { class: 'stage stage-share' }, h('div', { class: 'share-scene' }, pileEl, holders)), zone };
}

// ---- L'addition posée : le résultat chiffre par chiffre, de droite à gauche, et la retenue

export function columnZone(ctx) {
  const { q } = ctx;
  const { steps } = q.stage;
  const grid = columnGrid(q.stage);
  const cellOf = (s) => grid.querySelector(`[data-cell="${s.kind === 'carry' ? 'c' : 'r'}${s.col}"]`);
  let current = 0;
  let misses = 0;
  const caption = h('p', { class: 'column-step' });
  const keys = Array.from({ length: 10 }, (_, d) => h('button', { class: 'key', 'data-digit': d, onclick: () => press(d) }, d));
  const show = () => {
    grid.querySelectorAll('.active').forEach((el) => el.classList.remove('active'));
    const s = steps[current];
    if (!s) return;
    cellOf(s).classList.add('active');
    caption.textContent = s.label;
  };
  const press = (d) => {
    const s = steps[current];
    if (ctx.session.locked || !s) return;
    const el = cellOf(s);
    if (d === s.digit) {
      el.textContent = d;
      el.classList.add('filled');
      keys.forEach((k) => k.classList.remove('hint'));
      misses = 0;
      current++;
      playSound('tap');
      show();
      if (current === steps.length) {
        zone.classList.add('answered');
        markCorrect(ctx);
      }
      return;
    }
    misses++;
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 400);
    const hint = misses >= 2;
    if (hint) keys[s.digit].classList.add('hint');
    markWrong(ctx, {
      message: hint ? `C’est ${s.digit} !` : 'Essaie encore !',
      speech: hint ? `C’est ${s.digit}. Tape ${s.digit} !` : 'Essaie encore !',
      given: `${s.label} : ${d}`,
    });
  };
  // pavé de chiffres : 1 à 5, puis 6 à 9 et 0
  const zone = h('div', { class: 'choices column-zone' }, caption,
    h('div', { class: 'column-keys' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => keys[d])));
  show();
  return { stage: h('div', { class: 'stage stage-column' }, grid), zone };
}
