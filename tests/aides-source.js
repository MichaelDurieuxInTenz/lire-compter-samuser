// Le code de l'app, tous fichiers réunis : pour les tests qui vérifient qu'une règle y est écrite,
// sans dépendre du fichier où elle est rangée.

import { readdirSync, readFileSync } from 'node:fs';

const JS = new URL('../app/js/', import.meta.url);

export function sourceApp() {
  return readdirSync(JS, { recursive: true }).filter((f) => f.endsWith('.js')).sort()
    .map((f) => readFileSync(new URL(f, JS), 'utf8')).join('\n');
}

/** Tous les styles de l'app, dans l'ordre de index.html. */
export function stylesApp() {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  return [...html.matchAll(/rel="stylesheet" href="(css\/[^"]+)"/g)]
    .map(([, f]) => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8')).join('');
}
