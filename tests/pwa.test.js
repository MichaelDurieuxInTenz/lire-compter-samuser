import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as app from '../app/js/jeux.js';
import { catalogue, fichiersDeLApp, modulesDuDemarrage, pageAvecModules, serviceWorker } from '../scripts/preparer.mjs';
import { sourceApp } from './aides-source.js';

const APP = new URL('../app/', import.meta.url).pathname;
const lire = (nom) => readFileSync(join(APP, nom), 'utf8');
const relancer = 'lancer npm run preparer';

test('le service worker garde tous les fichiers de l’app (et seulement eux), avec leur empreinte à jour', () => {
  const sw = lire('sw.js');
  const cached = [...sw.match(/const FICHIERS = \{([\s\S]*?)\n\};/)[1].matchAll(/'([^']+)': '[0-9a-f]{12}'/g)].map((m) => m[1]);
  // les sons de la voix naturelle sont téléchargés à part, en paquets (cache des voix, voir voix.test.js)
  assert.deepEqual(cached.sort(), fichiersDeLApp(), relancer);
  assert.ok(serviceWorker(sw) === sw, relancer);
});

test('une ligne changée dans sw.js change aussi la version', () => {
  const version = (code) => serviceWorker(code).match(/const VERSION = '([^']+)'/)[1];
  assert.notEqual(version(lire('sw.js')), version(`${lire('sw.js')}\n// autre`));
});

test('catalogue et modules du premier écran à jour ; le contenu des jeux n’est pas chargé au démarrage', async () => {
  assert.ok(await catalogue() === lire('js/catalogue.js'), relancer);
  assert.ok(pageAvecModules(lire('index.html')) === lire('index.html'), relancer);
  const modules = modulesDuDemarrage();
  assert.ok(modules.includes('js/catalogue.js') && modules.includes('js/ecrans/accueil.js'));
  const jeux = modules.filter((f) => f.startsWith('js/games/') || f.startsWith('js/outils/') || f.startsWith('js/parents/'));
  assert.deepEqual(jeux, ['js/games/paliers.js', 'js/parents/champs.js', 'js/parents/sauvegarde.js']);
  assert.ok(modules.length < 60, `${modules.length} modules au démarrage`);
});

test('catalogue : mêmes jeux et mêmes fiches que games/index.js, contenu chargé à la demande', async () => {
  const complet = await import('../app/js/games/index.js');
  assert.deepEqual(app.GAMES.map((j) => j.id), complet.GAMES.map((j) => j.id));
  const [a, b] = app.GAMES;
  assert.equal(app.estCharge(a.id), false);
  await app.chargerJeux([a.id]);
  assert.equal(app.findGame(a.id).generate, complet.findGame(a.id).generate);
  assert.ok(b.fichier);
  await app.chargerJeux();
  for (const jeu of complet.GAMES) {
    assert.equal(app.findGame(jeu.id).generate, jeu.generate, jeu.id);
    assert.equal(app.findGame(jeu.id).badge, jeu.badge, jeu.id);
  }
});

test('hors ligne : un fichier de l’app est cherché dans le cache de l’app seul', () => {
  const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
  // caches.match(…, { ignoreSearch: true }) parcourt tous les caches, dont celui des voix, en entier :
  // 23 ms par fichier au lieu de 0,4 ms, et l'app mettait des dizaines de secondes à s'ouvrir hors ligne
  assert.doesNotMatch(sw, /caches\.match\([^)]*ignoreSearch/);
});

test('écran blanc sur iPhone : la voix est gardée par paquets, jamais son par son', () => {
  // Safari relit tout ce que l'app a gardé avant de rendre son premier fichier : avec 36 000 sons gardés un par un
  // (1.27.0), l'app restait blanche au lancement. Le parcours complet compte aussi ce qui est gardé (scripts/smoke.mjs).
  const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
  const page = lire('js/voix-telechargement.js');
  assert.deepEqual([...page.matchAll(/cache\.put\(([^,]+),/g)].map((m) => m[1]), ['`voix/${paquet.nom}`']);
  assert.doesNotMatch(sw.slice(sw.indexOf('async function voiceFromPack')), /\.put\(/, 'le service worker ne garde aucun son');
  const nom = (texte) => texte.match(/const VOICE_CACHE = '([^']+)'/)[1];
  assert.equal(nom(sw), nom(page));
  assert.notEqual(nom(sw), 'lire-et-compter-voix-2', 'l’ancien cache, son par son, est effacé à la mise à jour');
});

test('mises à jour : chaque fichier de l’app est redemandé au serveur, l’app se recharge au bon moment', () => {
  const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
  // sans « no-cache », le navigateur resservait sa copie (gardée jusqu'à 4 h par le serveur) : une app
  // de l'écran d'accueil restait sur l'ancienne version (scripts/smoke.mjs, checkUpdate, le vérifie aussi)
  assert.match(sw, /cache: frais \? 'reload' : 'no-cache'/);
  // un fichier d'une autre version n'est jamais gardé : l'installation échoue (checkPublication le vérifie aussi)
  assert.match(sw, /throw new Error\(`\$\{fichier\} : pas celui de cette version`\)/);
  assert.match(lire('js/main.js'), /register\('\.\/sw\.js', \{ updateViaCache: 'none' \}\)/);
  assert.match(sw, /self\.skipWaiting\(\)/);
  assert.match(sw, /self\.clients\.claim\(\)/);
  const main = sourceApp();
  assert.match(main, /registration\.update\(\)/, 'au retour dans l’app, une nouvelle version est cherchée');
  assert.match(main, /'controllerchange'/);
  // rechargée seulement sur « Qui joue ? » ou l'accueil d'un enfant, jamais pendant une partie
  assert.match(main, /main\.screen\.profiles:not\(\.duo-pick\), :scope > main\.screen\.home/);
});

test('le manifeste et la page d’accueil pointent vers des fichiers existants', () => {
  const manifest = JSON.parse(readFileSync(join(APP, 'manifest.webmanifest'), 'utf8'));
  for (const icon of manifest.icons) assert.ok(statSync(join(APP, icon.src)).isFile(), icon.src);
  const html = readFileSync(join(APP, 'index.html'), 'utf8');
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
    assert.ok(statSync(join(APP, ref)).isFile(), ref);
  }
});

test('sécurité : la page n’autorise que les fichiers de l’app (CSP)', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/, 'aucun script en ligne ni eval');
  // voix des parents : les enregistrements (blob:) se jouent, rien d'autre ne vient d'ailleurs
  const media = csp.match(/media-src ([^;]+)/)?.[1].trim().split(/\s+/);
  assert.deepEqual(media, ["'self'", 'blob:']);
});

test('en-têtes de sécurité (app/_headers, Cloudflare Pages) : pas dans le cadre d’un autre site, micro seulement', async () => {
  const { headersFor, parseHeaders } = await import('../scripts/serve.mjs');
  const rules = parseHeaders(readFileSync(join(APP, '_headers'), 'utf8'));
  for (const path of ['/', '/index.html', '/js/main.js', '/voix/manifest.json']) {
    const h = headersFor(rules, path);
    assert.equal(h['Content-Security-Policy'], "frame-ancestors 'none'", path);
    assert.equal(h['X-Frame-Options'], 'DENY', path);
    assert.equal(h['X-Content-Type-Options'], 'nosniff', path);
    assert.equal(h['Referrer-Policy'], 'no-referrer', path);
    assert.match(h['Permissions-Policy'], /(^|, )microphone=\(self\)/, `${path} : le micro sert aux histoires enregistrées`);
    assert.match(h['Permissions-Policy'], /camera=\(\)/, path);
    assert.match(h['Strict-Transport-Security'], /max-age=\d{7,}/, path);
    assert.match(h['X-Robots-Tag'], /noindex/, path);
    assert.equal(h['Cross-Origin-Resource-Policy'], 'same-origin', path);
  }
  // la CSP de la page reste dans index.html (scripts du site seulement, sans script en ligne)
  const html = readFileSync(join(APP, 'index.html'), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'self';/);
  assert.doesNotMatch(html, /script-src[^;"]*'unsafe-(inline|eval)'/);
});

test('robots : ni référencé, ni parcouru ; une adresse inexistante répond 404', async () => {
  const html = readFileSync(join(APP, 'index.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex/);
  const robots = readFileSync(join(APP, 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent: \*\nDisallow: \/\n/);
  // un moteur de recherche bloqué ici ne lirait pas « noindex » et pourrait garder l'adresse
  assert.match(robots, /User-agent: Googlebot[\s\S]*?\nAllow: \/\n/);
  const { startServer } = await import('../scripts/serve.mjs');
  const server = await startServer(0);
  try {
    const base = `http://localhost:${server.address().port}`;
    const missing = await fetch(`${base}/js/nexiste-pas.js`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Cette page n’existe pas/);
    assert.equal((await fetch(`${base}/robots.txt`)).status, 200);
  } finally {
    server.close();
  }
});

test('confidentialité : le code publié ne contient aucun prénom d’enfant de la famille (profils d’avant la 1.3)', () => {
  assert.doesNotMatch(readFileSync(join(APP, 'js/storage.js'), 'utf8'), /LEGACY/);
});
