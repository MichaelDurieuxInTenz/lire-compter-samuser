// Prépare les fichiers de l'app qui se déduisent des autres. À lancer après tout changement dans app/
// (npm run preparer) ; un test vérifie que c'est fait. Ce n'est pas une compilation : app/ est publié tel quel.
//
//  1. app/js/catalogue.js : la fiche de chaque jeu (titre, rubrique, niveaux…) sans son contenu. L'accueil
//     s'ouvre avec elle ; le contenu d'un jeu est chargé quand on y joue (jeux.js).
//  2. app/index.html : la liste des modules du premier écran (modulepreload). Le navigateur les demande
//     ensemble, au lieu de les découvrir l'un après l'autre.
//  3. app/sw.js : la liste des fichiers gardés sur l'appareil, avec leur empreinte, et la version du cache,
//     tirée de ces empreintes. Un fichier changé change la version : les appareils se mettent à jour.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelListenOnly } from '../app/js/a11y-jeux.js';
import { DOMAINS } from '../app/js/games/index.js';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const GAMES_DIR = join(APP, 'js/games');
/** Ce que l'app ne garde pas : le service worker, ce que lisent l'hébergeur ou les robots, les licences, et l'index complet des jeux (scripts et tests). */
const HORS_CACHE = new Set(['sw.js', '_headers', 'robots.txt', '404.html', 'fonts/OFL.txt', 'fonts/TWEMOJI.txt', 'js/games/index.js']);

function lister(dir) {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    return statSync(chemin).isDirectory() ? lister(chemin) : [relative(APP, chemin)];
  });
}

/** Les fichiers à garder sur l'appareil ; les sons de la voix naturelle ont leur propre cache. */
export function fichiersDeLApp() {
  return lister(APP).filter((f) => !HORS_CACHE.has(f) && !/^voix\/((fr|en)\/|paquet-)/.test(f)).sort();
}

/** Le fichier de games/ qui exporte chaque jeu. */
async function fichiersDesJeux() {
  const de = new Map();
  for (const f of readdirSync(GAMES_DIR).filter((n) => n.endsWith('.js') && n !== 'index.js')) {
    for (const jeu of Object.values(await import(join(GAMES_DIR, f))).flat()) {
      if (jeu?.id && typeof jeu.generate === 'function') de.set(jeu.id, f.replace('.js', ''));
    }
  }
  return de;
}

export async function catalogue() {
  const fichiers = await fichiersDesJeux();
  const rubriques = DOMAINS.map(({ games, ...rubrique }) => ({
    ...rubrique,
    games: games.map((jeu) => {
      const fiche = Object.fromEntries(Object.entries(jeu).filter(([, v]) => typeof v !== 'function'));
      const ecoute = jeu.levels.map((_, i) => i + 1).filter((niveau) => levelListenOnly(jeu, niveau));
      return { ...fiche, ...(ecoute.length ? { ecoute } : {}), fichier: fichiers.get(jeu.id) };
    }),
  }));
  const lignes = rubriques.map(({ games, ...r }) => `  {\n    ...${JSON.stringify(r)},\n    games: [\n${games.map((g) => `      ${JSON.stringify(g)},\n`).join('')}    ],\n  },\n`);
  return `// La fiche de chaque jeu, sans son contenu. Fichier écrit par scripts/preparer.mjs (npm run preparer) :\n// ne pas le modifier à la main, les jeux sont décrits dans games/.\n\nexport const CATALOGUE = [\n${lignes.join('')}];\n`;
}

/** Les modules chargés dès le premier écran : ce que main.js importe, de proche en proche. */
export function modulesDuDemarrage() {
  const vus = new Set();
  const suivre = (fichier) => {
    if (vus.has(fichier)) return;
    vus.add(fichier);
    const code = readFileSync(join(APP, fichier), 'utf8');
    for (const [, source] of code.matchAll(/^(?:import|export)\s[^;]*?from '(\.[^']+)';/gm)) suivre(normalize(join(dirname(fichier), source)));
  };
  suivre('js/main.js');
  return [...vus].slice(1).sort();
}

export function pageAvecModules(html) {
  const liens = modulesDuDemarrage().map((f) => `  <link rel="modulepreload" href="${f}">\n`).join('');
  return html.replace(/( {2}<!-- modules du premier écran[^\n]*-->\n)(?: {2}<link rel="modulepreload"[^\n]*\n)*/, `$1${liens}`);
}

/** sw.js avec l'empreinte de chaque fichier et la version qui en découle. */
export function serviceWorker(code) {
  const empreinte = (contenu, n) => createHash('sha256').update(contenu).digest('hex').slice(0, n);
  const empreintes = fichiersDeLApp().map((f) => [f, empreinte(readFileSync(join(APP, f)), 12)]);
  const sansListe = code.replace(/const VERSION = '[^']*';/, '').replace(/const FICHIERS = \{[\s\S]*?\n\};/, '');
  const version = empreinte(sansListe + JSON.stringify(empreintes), 12);
  return code
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
    .replace(/const FICHIERS = \{[\s\S]*?\n\};/, `const FICHIERS = {\n${empreintes.map(([f, e]) => `  '${f}': '${e}',\n`).join('')}};`);
}

/** Écrit un fichier s'il a changé. */
function ecrire(fichier, contenu) {
  const chemin = join(APP, fichier);
  let avant = '';
  try { avant = readFileSync(chemin, 'utf8'); } catch { /* nouveau fichier */ }
  if (avant === contenu) return;
  writeFileSync(chemin, contenu);
  console.log(`✔ app/${fichier} mis à jour`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  ecrire('js/catalogue.js', await catalogue());
  ecrire('index.html', pageAvecModules(readFileSync(join(APP, 'index.html'), 'utf8')));
  ecrire('sw.js', serviceWorker(readFileSync(join(APP, 'sw.js'), 'utf8')));
}
