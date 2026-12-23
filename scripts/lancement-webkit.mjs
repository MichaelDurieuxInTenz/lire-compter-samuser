// Lancement de l'app avec le moteur de Safari (WebKitGTK, sous Linux) et toute la voix sur l'appareil. Avec la
// 1.27.0, l'écran restait blanc plusieurs secondes : WebKit relit tout ce que l'app a gardé avant de rendre le
// premier fichier, et les 36 000 sons étaient gardés un par un. Chrome ne le montre pas.
//
// L'app est ouverte une première fois sans la voix (la référence), puis la voix se télécharge en entier ; elle est
// ensuite relancée plusieurs fois, à froid. Échec si elle garde trop de fichiers, ou s'ouvre bien plus lentement.
//
// Usage : npm run test:webkit   (Ubuntu 24.04 : apt-get install webkit2gtk-driver xvfb imagemagick dbus-x11)
//   APP=/chemin/vers/app : une autre version de l'app ; CAPTURE=image.png : l'écran du dernier lancement
//
// Ce n'est pas un iPhone : même façon de ranger les fichiers, mais un disque et un processeur bien plus rapides.

import { execFile, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';

const NAVIGATEUR = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const APP = join(process.env.APP || new URL('../app/', import.meta.url).pathname, '/');
const PORT = Number(process.env.PORT) || 8135;
const ECRAN = `:${process.env.ECRAN || 78}`;
const LANCEMENTS = 5;
const FICHIERS_MAX = 600; // l'app et ses paquets de sons : environ 460 (deux fichiers par paquet)
const RETARD_MAX = 1000; // ms de plus que sans la voix (la 1.27.0 : environ 3 s)

const pause = (ms) => new Promise((suite) => { setTimeout(suite, ms); });
const lancer = promisify(execFile);
const maison = mkdtempSync(join(tmpdir(), 'lancement-webkit-'));
const env = {
  ...process.env, HOME: maison, XDG_RUNTIME_DIR: maison, DISPLAY: ECRAN, no_proxy: 'localhost,127.0.0.1',
  WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', // le bac à sable de WebKit ne démarre pas dans un conteneur ; seule notre app est ouverte
  WEBKIT_DISABLE_COMPOSITING_MODE: '1', LIBGL_ALWAYS_SOFTWARE: '1',
};

/** Combien de couleurs sous la barre du navigateur : une seule tant que la page est vide. */
async function couleurs() {
  const { stdout } = await lancer('import', ['-silent', '-window', 'root', '-crop', '460x730+20+150', '-format', '%k', 'info:'], { env });
  return Number(stdout);
}

const nbFichiers = () => readdirSync(maison, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length;

/** Ouvre l'app ; renvoie le temps avant qu'elle s'affiche (ms) et de quoi la fermer. */
async function ouvrir() {
  const debut = Date.now();
  const fenetre = spawn('dbus-run-session', [NAVIGATEUR, '--geometry=500x900', `http://localhost:${PORT}/`], { env, detached: true, stdio: 'ignore' });
  const fermer = async () => {
    try { process.kill(-fenetre.pid); } catch { /* déjà fermée */ }
    await pause(1000);
  };
  while (await couleurs() < 20) {
    if (Date.now() - debut > 60_000) {
      await fermer();
      throw new Error('l’app ne s’affiche pas en 60 secondes');
    }
    await pause(50);
  }
  return { temps: Date.now() - debut, fermer };
}

/** Rien n'est plus en mémoire : la lecture vient du disque, comme au réveil d'un téléphone (si l'on en a le droit). */
const vider = () => spawnSync('sudo', ['-n', 'sh', '-c', 'sync; echo 3 > /proc/sys/vm/drop_caches'], { stdio: 'ignore' }).status === 0;

async function mesurer() {
  const temps = [];
  for (let i = 0; i < LANCEMENTS; i++) {
    vider();
    const { temps: t, fermer } = await ouvrir();
    temps.push(t);
    if (i === LANCEMENTS - 1 && process.env.CAPTURE) await lancer('import', ['-silent', '-window', 'root', process.env.CAPTURE], { env });
    await fermer();
  }
  return { temps, milieu: [...temps].sort((a, b) => a - b)[LANCEMENTS >> 1] };
}

/** Attend que le nombre de fichiers gardés ne bouge plus pendant 5 secondes (3 minutes au plus). */
async function toutEstGarde() {
  let avant = -1;
  for (let stable = 0, i = 0; stable < 5 && i < 180; i++) {
    await pause(1000);
    const n = nbFichiers();
    stable = n === avant ? stable + 1 : 0;
    avant = n;
  }
}

if (!existsSync(NAVIGATEUR)) {
  console.error('WebKitGTK manque (Ubuntu 24.04) : sudo apt-get install webkit2gtk-driver xvfb imagemagick dbus-x11');
  process.exit(1);
}
const paquets = JSON.parse(readFileSync(join(APP, 'voix/manifest.json'), 'utf8')).paquets.map(({ nom }) => nom);
let avecVoix = false;
const donnes = new Set();
const serveur = await startServer(PORT, APP, {
  replaced: new Map(paquets.map((nom) => [`/voix/${nom}`, () => {
    if (!avecVoix) throw new Error('pas encore de voix');
    donnes.add(nom);
    return readFileSync(join(APP, 'voix', nom));
  }])),
});
const xvfb = spawn('Xvfb', [ECRAN, '-screen', '0', '520x950x24'], { stdio: 'ignore' });
const problemes = [];
try {
  await pause(1500);
  const premiere = await ouvrir();
  await toutEstGarde();
  await premiere.fermer();
  const sans = await mesurer();
  console.log(`sans la voix : ${nbFichiers()} fichiers, ${sans.milieu} ms (${sans.temps.join(', ')})`);

  avecVoix = true;
  const suivante = await ouvrir();
  await toutEstGarde();
  await suivante.fermer();
  if (donnes.size < paquets.length) problemes.push(`la voix n’est pas arrivée en entier : ${donnes.size} paquets sur ${paquets.length}`);
  const gardes = nbFichiers();
  const avec = await mesurer();
  console.log(`avec toute la voix : ${gardes} fichiers, ${avec.milieu} ms (${avec.temps.join(', ')})`);

  if (gardes > FICHIERS_MAX) problemes.push(`${gardes} fichiers gardés sur l’appareil (${FICHIERS_MAX} au plus) : Safari les relit tous avant d’afficher l’app`);
  if (avec.milieu - sans.milieu > RETARD_MAX) problemes.push(`avec toute la voix, l’app s’affiche ${avec.milieu - sans.milieu} ms plus tard (${RETARD_MAX} au plus)`);
} catch (erreur) {
  problemes.push(erreur.message);
} finally {
  xvfb.kill();
  serveur.close();
  rmSync(maison, { recursive: true, force: true });
}
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, problemes.length ? problemes.map((p) => `- ❌ ${p}\n`).join('') : '✔ l’app s’ouvre sans attendre, toute la voix sur l’appareil\n', { flag: 'a' });
for (const p of problemes) console.error(`✘ ${p}`);
if (!problemes.length) console.log('✔ moteur de Safari : l’app s’ouvre sans attendre, toute la voix sur l’appareil');
process.exit(problemes.length ? 1 : 0);
