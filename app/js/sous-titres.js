// Sous-titres : ce que dit Estelle, écrit dans un bandeau en bas de l'écran (réglage du profil).

import { CAPTION_HIDDEN, captionPart } from './a11y-jeux.js';
import { app, frenchSpacing } from './commun.js';
import { access, child } from './etat.js';
import { h } from './render-base.js';
import { onCaption } from './speech.js';

// ---- Sous-titres : tout ce que dit Estelle est aussi écrit, dans un bandeau en bas de l'écran
// (réduit sur un téléphone en paysage). Le bandeau garde sa place : il ne cache jamais les réponses.

const CAPTION_LONG = 140; // au-delà (une histoire lue), le bandeau suit la lecture morceau par morceau
const captionText = h('p', { class: 'caption-band-text' });
const captionBand = h('div', { class: 'caption-band', 'aria-hidden': 'true', hidden: true },
  h('span', { class: 'caption-band-icon' }, '🔊'), captionText);
document.body.append(captionBand);
let caption = { id: 0, parts: [], long: false };

// la question en cours (tant qu'elle n'est pas résolue) : ce qu'il faut trouver à l'oreille n'est pas écrit
let captionSession = null;

/** La partie dont les questions sont sous-titrées. */
export function suivreQuestion(session) {
  captionSession = session;
}

const captionQuestion = () => (captionSession && !captionSession.locked && app.querySelector('.screen.play') ? captionSession.question : null);

function captionLine(rawParts) {
  const q = captionQuestion();
  const parts = rawParts.map((part) => ({ ...part, text: captionPart(part, q) }));
  // un mot à écouter seul (« écris : », « école »), suivi d'une phrase (« Touche les lettres… ») : un point après le mot
  const glue = (i) => (i >= 2 && /:$/.test(parts[i - 2].text) && (/^[\p{L}\p{N}’'-]+$/u.test(parts[i - 1].text) || parts[i - 1].text === CAPTION_HIDDEN)
    && /^\p{Lu}/u.test(parts[i].text) ? '. ' : ' ');
  return parts.map(({ text, lang }) => (lang && !lang.startsWith('fr') ? h('span', { lang: lang.slice(0, 2) }, text) : text))
    .flatMap((part, i) => (i ? [glue(i), part] : [part]));
}

/** Un nouvel écran : le bandeau est vide jusqu'à la prochaine parole. */
export function clearCaption() {
  const on = Boolean(child()) && access().captions;
  captionBand.hidden = !on;
  captionText.replaceChildren();
  captionBand.classList.remove('said');
  caption = { id: caption.id, parts: [], long: false };
  fitCaptions();
}

/** L'écran est réduit (zoom) de la hauteur du bandeau : la mise en page reste la même, en plus petit. */
function fitCaptions() {
  const height = captionBand.hidden ? 0 : captionBand.getBoundingClientRect().height;
  const fit = height ? Math.max(0.6, (window.innerHeight - height) / window.innerHeight) : 1;
  document.documentElement.style.setProperty('--captions-fit', fit.toFixed(4));
}
window.addEventListener('resize', fitCaptions);

/** Le texte du bandeau, en entier : écrit plus petit s'il est long. */
function showCaption(nodes) {
  captionText.style.fontSize = '';
  captionText.replaceChildren(...nodes.map(frenchNode));
  const base = parseFloat(getComputedStyle(captionText).fontSize) || 18;
  for (let size = base; captionText.scrollHeight > captionText.clientHeight + 1 && size > 11; size -= 1) {
    captionText.style.fontSize = `${size - 1}px`;
  }
}

onCaption((event) => {
  if (!child() || !access().captions) {
    captionBand.hidden = true;
    return;
  }
  if (captionBand.hidden) {
    captionBand.hidden = false;
    fitCaptions();
  }
  if (event.type === 'start') {
    const all = event.parts.map((p) => p.text).join(' ');
    caption = { id: event.id, parts: event.parts, long: all.length > CAPTION_LONG };
    showCaption(captionLine(caption.long ? event.parts.slice(0, 1) : event.parts));
    captionBand.classList.remove('said');
    captionBand.classList.toggle('long', caption.long);
    return;
  }
  if (event.id !== caption.id) return; // une parole déjà remplacée par une autre
  if (event.type === 'part' && caption.long) {
    showCaption(captionLine(caption.parts.slice(event.index, event.index + 1)));
  }
  // fini : le texte reste écrit (un peu plus pâle) jusqu'à la prochaine parole ou au prochain écran
  if (event.type === 'end') captionBand.classList.add('said');
});

function frenchNode(node) {
  if (typeof node === 'string') return frenchSpacing(node);
  node.textContent = frenchSpacing(node.textContent);
  return node;
}
