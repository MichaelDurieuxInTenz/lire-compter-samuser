// Met à jour la liste PRECACHE de app/sw.js : tous les fichiers de l'app, dans l'ordre alphabétique.
// Usage : npm run precache   (après avoir ajouté, renommé ou retiré un fichier de app/)

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const APP = new URL('../app/', import.meta.url).pathname;
/** Ce que l'app ne met pas dans son cache : le service worker, ce que lisent l'hébergeur ou les robots, les licences. */
export const HORS_CACHE = new Set(['sw.js', '_headers', 'robots.txt', '404.html', 'fonts/OFL.txt', 'fonts/TWEMOJI.txt']);

function lister(dir) {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    return statSync(chemin).isDirectory() ? lister(chemin) : [relative(APP, chemin)];
  });
}

/** Les fichiers à mettre en cache ; les sons de la voix naturelle ont leur propre cache. */
export function fichiersDeLApp() {
  return lister(APP).filter((f) => !HORS_CACHE.has(f) && !/^voix\/((fr|en)\/|paquet-)/.test(f)).sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sw = join(APP, 'sw.js');
  const liste = ['', ...fichiersDeLApp()].map((f) => `  './${f}',\n`).join('');
  writeFileSync(sw, readFileSync(sw, 'utf8').replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = [\n${liste}];`));
  console.log(`✔ PRECACHE : ${fichiersDeLApp().length} fichiers`);
}
