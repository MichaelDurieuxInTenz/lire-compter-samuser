// Quels sons pour quelle classe ? Écrit app/voix/classes.json : l'app ne télécharge à l'avance que les sons
// des classes des enfants (de 17 à 74 Mo selon la classe, au lieu de 154), le reste à la demande.
//
// Les jeux du programme de chaque classe sont tirés au hasard à leurs niveaux (comme phrases.mjs), et l'on
// note les sons qui disent leurs phrases. Ce qui est dit hors des jeux (menus, félicitations, outils, jeux
// bonus) sert à toutes les classes. Un son rare qu'aucun tirage n'a demandé n'est rattaché à aucune classe :
// il est pris sur le réseau au moment d'être dit, ou téléchargé avec « Tout télécharger ».
//
// Format : { classes: ['PS', …], paquets: { '<nom du paquet>': '<deux chiffres hexadécimaux par son, dans
// l'ordre du paquet ; un bit par classe, dans l'ordre de `classes`>' } }
//
// Usage : node scripts/voix/classes.mjs   (à la fin de recuperer.sh, ou après un changement de programme)

import { readFileSync, writeFileSync } from 'node:fs';
import { findGame } from '../../app/js/games/index.js';
import { PROGRAMS } from '../../app/js/programs.js';
import { createRng } from '../../app/js/random.js';
import { planLecture } from '../../app/js/voix-cles.js';
import { autresUtterances, PLACEHOLDER, SCENARIO_NAMES, SEASONS, spoken } from './phrases.mjs';

const VOIX = new URL('../../app/voix/', import.meta.url);
const TIRAGES = 300;
const { clips, paquets } = JSON.parse(readFileSync(new URL('manifest.json', VOIX), 'utf8'));
const CLASSES = Object.keys(PROGRAMS);
const masques = new Map(); // fichier du son → un bit par classe
const deja = new Map(); // phrase → ses sons

function noter(part, names, masque) {
  const id = `${part.lang}|${part.rate}|${part.text}`;
  if (!deja.has(id)) {
    const plan = planLecture(part.text, (key) => Object.hasOwn(clips, key), { lang: part.lang, rate: part.rate, names });
    deja.set(id, (plan || []).map((etape) => clips[etape.key]));
  }
  for (const fichier of deja.get(id)) masques.set(fichier, (masques.get(fichier) || 0) | masque);
}

for (const [i, classe] of CLASSES.entries()) {
  for (const [id, min, max] of Object.values(PROGRAMS[classe]).flat()) {
    const jeu = findGame(id);
    for (let niveau = min; niveau <= Math.min(max, jeu.levels.length); niveau++) {
      for (let t = 0; t < TIRAGES; t++) {
        const q = jeu.generate(niveau, createRng(t * 7919 + niveau * 31), t % 10, { name: PLACEHOLDER, season: SEASONS[t % SEASONS.length] });
        for (const part of spoken(q)) noter(part, [PLACEHOLDER], 1 << i);
      }
    }
  }
}
const toutes = (1 << CLASSES.length) - 1;
for (const u of autresUtterances()) noter(u, u.names?.length ? u.names : SCENARIO_NAMES, toutes);

const taille = new Map(paquets.flatMap((p) => p.sons));
const Mo = (test) => ([...taille].reduce((somme, [fichier, n]) => somme + (test(masques.get(fichier) || 0) ? n : 0), 0) / 1e6).toFixed(1);
console.log(CLASSES.map((c, i) => `${c} ${Mo((m) => m & (1 << i))} Mo`).join(', '), `; sans classe ${Mo((m) => !m)} Mo ; en tout ${Mo(() => true)} Mo`);
writeFileSync(new URL('classes.json', VOIX), `${JSON.stringify({
  classes: CLASSES,
  paquets: Object.fromEntries(paquets.map((p) => [p.nom, p.sons.map(([f]) => (masques.get(f) || 0).toString(16).padStart(2, '0')).join('')])),
})}\n`);
