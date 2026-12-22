// Service worker : l'app est gardée sur l'appareil. Elle s'ouvre donc tout de suite, même sans Internet ou avec
// un réseau très lent ; une nouvelle version est téléchargée à côté, puis prend la suite d'un coup.
//
// VERSION et FICHIERS (chaque fichier de l'app et son empreinte) sont écrits par « npm run preparer » : dès
// qu'un fichier change, ce fichier-ci change aussi, et les navigateurs voient qu'il y a une mise à jour.

const VERSION = 'ee6afa66dbf7';
const CACHE = `lire-et-compter-${VERSION}`;
// Sons de la voix naturelle (voix/fr/…, voix/en/…) : leurs noms changent avec leur contenu, on les
// garde donc d'une version à l'autre (seuls ceux qui ne sont plus dans voix/manifest.json sont retirés).
// Ils ne sont pas dans FICHIERS. Sur le site, ils sont rangés dans des paquets (voix/paquet-….mp3) :
// l'app télécharge les paquets et les redécoupe (voir prefetchVoices dans voix-telechargement.js) ; un son demandé
// avant est pris directement dans son paquet (une partie du fichier seulement).
// nouveau nom quand toute la voix change (1.23.0, nouveau modèle) : l'ancien cache est effacé d'un coup à
// l'activation, sans avoir à le lister (au-delà d'environ 20 000 sons, Chrome refuse cache.keys())
const VOICE_CACHE = 'lire-et-compter-voix-2';
const isVoiceClip = (url) => /\/voix\/(fr|en)\/[0-9a-f]+\.mp3$/.test(url.pathname);
const isVoicePack = (url) => /\/voix\/paquet-[0-9a-f]+\.mp3$/.test(url.pathname);

const FICHIERS = {
  'css/a11y.css': '910272d8a25d',
  'css/acces.css': 'dfb303805d86',
  'css/accueil.css': 'c992540a26e1',
  'css/aides.css': 'c70f0a9b1e72',
  'css/bonus.css': 'fede2af408f8',
  'css/demo.css': '3b077156a19d',
  'css/duo.css': '7814fbca50db',
  'css/explications.css': '57e8292b1949',
  'css/fiches.css': '57d991838521',
  'css/fluence.css': '64e8cbe22d25',
  'css/geste-retour.css': '090a913f4c11',
  'css/grand-ecran.css': '8922d314b7a7',
  'css/jeux-dessin.css': '293dbcd632cd',
  'css/jeux-monde.css': '1ecdf0403dce',
  'css/jeux-parcours.css': 'c3d20a1aae68',
  'css/jeux-schemas.css': 'f386a3d56a07',
  'css/outils-comptage.css': 'b6e6a94611f8',
  'css/outils-formes.css': 'a47f8493625d',
  'css/outils-numeration.css': '654bb86a87f1',
  'css/outils-temps.css': '190d1c941b7b',
  'css/outils.css': '21e42c431ae3',
  'css/parents.css': '4bc17c7fdb32',
  'css/partie.css': 'e1ee9d9c23df',
  'css/paysage.css': 'e58a5d93557c',
  'css/profils.css': '346ed8bebb5a',
  'css/reponses.css': '427d1ae4eccd',
  'css/secours.css': 'e654c39c32d4',
  'css/socle.css': 'da27eda895d7',
  'css/tablettes.css': 'facba80aabf6',
  'css/vie-privee.css': '22430ad3b285',
  'fonts/andika-400.woff2': '50841fc9db96',
  'fonts/andika-700.woff2': '6b73917d10ed',
  'fonts/twemoji.woff2': '19d30cd80508',
  'icons/apple-touch-icon.png': 'c30c6f1a4f65',
  'icons/icon-192.png': '4a399a42aa38',
  'icons/icon-512.png': '927cfa11ee2b',
  'index.html': '88ab83c8e040',
  'js/a11y-jeux.js': 'adb79530ee83',
  'js/a11y.js': '213733f98352',
  'js/audio-histoires.js': 'c61bdc912915',
  'js/barre.js': 'c2f167028cf7',
  'js/bonus-ecran.js': 'e90290bba9af',
  'js/bonus.js': '8829a781ab28',
  'js/catalogue.js': '886cc4070f16',
  'js/characters.js': '440039dba2be',
  'js/code-parental.js': '0b5db95cb31e',
  'js/commun.js': 'aef15320005a',
  'js/config.js': '272bddeea465',
  'js/couleurs.js': '9459fec7535f',
  'js/dashboard.js': 'b95af180abb5',
  'js/data/anglais-data.js': 'fd0d376b75cf',
  'js/data/carte-data.js': 'e92f141605c9',
  'js/data/ecriture-data.js': 'aca9167531ba',
  'js/data/lecture-data.js': 'a888d85c7033',
  'js/demo.js': '5d08e7d8597f',
  'js/ecran.js': '2e749624d0dd',
  'js/ecrans/accueil.js': '7bfd087e5e07',
  'js/ecrans/bienvenue.js': '9babb0b5de70',
  'js/ecrans/duo.js': '4d0850c8884d',
  'js/ecrans/installation.js': '9c7cd6d0ce4a',
  'js/ecrans/profils.js': 'dd36624b1846',
  'js/ecrans/recompenses.js': '2548588fedbf',
  'js/ecrans/rubrique.js': '274aee4cda8d',
  'js/effacement.js': 'bb45895bee0e',
  'js/emoji.js': '7d3d3200bf1a',
  'js/etat.js': 'dc7e9631c08d',
  'js/explications-rendu.js': '879115002c10',
  'js/explications.js': 'e84964e2e5fc',
  'js/fiches-ecran.js': '8915b2d99a79',
  'js/fiches.js': 'b5ba83ee2f92',
  'js/games/anglais-plus.js': '0e3579142c08',
  'js/games/anglais.js': '5623d2bf7823',
  'js/games/carte.js': '35e20e9b6e5f',
  'js/games/ce2.js': 'aef86886b90f',
  'js/games/cherche.js': '34c5fd3419ae',
  'js/games/chrono.js': 'ba60a199ec04',
  'js/games/ciel.js': 'c6d82ee1fb4f',
  'js/games/cm-anglais.js': '8879733139be',
  'js/games/cm-conjugaison.js': '043c27913a4c',
  'js/games/cm-grammaire.js': 'd8d9a249e275',
  'js/games/cm-lecture.js': '7182e310b830',
  'js/games/cm-mesures.js': '9dc75b0563d6',
  'js/games/cm-monde.js': '3aacc0f1a08a',
  'js/games/cm-nombres.js': '12708eb07b77',
  'js/games/cm-operations.js': 'ddffaef234a6',
  'js/games/cm-vocabulaire.js': 'efad8bceb33d',
  'js/games/comprendre.js': 'ddada3addadc',
  'js/games/corps.js': '7cd09d4795ef',
  'js/games/dictee.js': 'edd2e06f34fa',
  'js/games/donnees.js': '5f48433232a7',
  'js/games/drapeaux.js': '14aeb78eba12',
  'js/games/ecriture.js': 'f2f9a1f9ce06',
  'js/games/emotions.js': '0e715694f9c9',
  'js/games/fluence.js': 'd47e799f3d2d',
  'js/games/francais-extra.js': '72ebbe58871f',
  'js/games/gauche-droite.js': '473112a97bf0',
  'js/games/grammaire.js': '982583e996cd',
  'js/games/helpers.js': 'e426850283aa',
  'js/games/histoires.js': '3133ad12f460',
  'js/games/horloge.js': '71234157e03d',
  'js/games/jeux.js': 'aefe1d8b1615',
  'js/games/labyrinthes.js': 'feba0164475a',
  'js/games/lecture.js': 'f4eeef37114f',
  'js/games/logique-plus.js': '6ab7d942e960',
  'js/games/logique.js': 'ff59ed6fa0b3',
  'js/games/maths-extra.js': '592d00e3e788',
  'js/games/maths.js': 'e4c6209f7ea5',
  'js/games/mesures.js': '6a41f8b11568',
  'js/games/monde.js': '5e3586ebe21c',
  'js/games/nombres-plus.js': '5a3bb859f9ec',
  'js/games/operations.js': '42cddd1c6b1f',
  'js/games/paliers.js': '9a91677980c9',
  'js/games/planete.js': '1440ec9bf510',
  'js/games/sciences.js': '79c78c22ad43',
  'js/games/techno.js': 'c74b974d63e6',
  'js/games/textes.js': '379ae0879bfd',
  'js/games/vivre.js': 'd372d302a4ca',
  'js/games/vocabulaire.js': '6d4ec904f1e2',
  'js/geste-retour.js': '2144a38553ff',
  'js/graphemes.js': '47c7baf275b5',
  'js/icones.js': 'c2c2a37a047d',
  'js/installation.js': '07d412ad4b1d',
  'js/jeux.js': '8b3c8cf83a50',
  'js/main.js': '52d951bc5b09',
  'js/mise-a-jour.js': '8988bb76293f',
  'js/navigation.js': 'a59321768cfa',
  'js/outils-ecran.js': '80ca9ffa17e2',
  'js/outils-rubrique.js': '090cd2baf405',
  'js/outils.js': 'ec3249ce64f7',
  'js/outils/comptage.js': 'af730b94a95f',
  'js/outils/formes.js': 'd91264718b8b',
  'js/outils/numeration.js': '0fcad6fdc80d',
  'js/outils/temps.js': 'bb3809cfda1e',
  'js/parents/barriere.js': '1d30fdcf3448',
  'js/parents/champs.js': 'b5405d7451f8',
  'js/parents/enfant.js': '9ce95fcf036c',
  'js/parents/espace.js': '4fe750486f2e',
  'js/parents/reglages.js': '60f851d64e9e',
  'js/parents/sauvegarde.js': '57aa45713f50',
  'js/parents/verif.js': 'fc3863265cef',
  'js/parents/vie-privee.js': '07d0b3d5860f',
  'js/parents/voix-histoires.js': 'f3a93890240c',
  'js/partie/chrono.js': '57c577d109c2',
  'js/partie/fin.js': 'b9d27f9438f0',
  'js/partie/histoire.js': '338592541934',
  'js/partie/lancer.js': '54d8bf36bf3a',
  'js/partie/partie.js': 'b508ec46b854',
  'js/partie/reponses.js': 'b8e18d9129a4',
  'js/photo.js': 'd65fcfcff3ef',
  'js/picks.js': 'a9105e05167c',
  'js/programs.js': '4868473ad79c',
  'js/progress.js': '6fd60ac15897',
  'js/random.js': '0952369f0db6',
  'js/recordings.js': '419d411362d0',
  'js/render-base.js': '9109fd6b49c2',
  'js/render.js': '484a4262fcb8',
  'js/repetition.js': 'a776dd28c221',
  'js/rewards.js': '3a720bd41ff6',
  'js/sauvegarde.js': '7989c16d27ea',
  'js/secours.js': '5f29f3f384da',
  'js/sons-vus.js': 'abb992a0d525',
  'js/sounds.js': '03fc626a27c2',
  'js/sous-titres.js': '2fc23a0988df',
  'js/speech.js': '287806ab300b',
  'js/storage.js': 'f9e9dc7033c4',
  'js/suivi.js': 'a1dc7d3164e3',
  'js/syllabes.js': 'cf840aca71f4',
  'js/texte.js': '1bdb332f45a4',
  'js/themes.js': '6d20d8d460f9',
  'js/verif-affichage.js': '495661b09e7c',
  'js/voix-cles.js': '8908de3438c5',
  'js/voix-telechargement.js': '8a19f2852e10',
  'js/zones/cartes.js': '839318c3f177',
  'js/zones/choix.js': 'f0802cb98bae',
  'js/zones/fluence.js': '51309324b741',
  'js/zones/grilles.js': 'ae890299ed7c',
  'js/zones/images.js': 'b6f26e519a33',
  'js/zones/labyrinthes.js': '813295dfee1d',
  'js/zones/mesures.js': '90fea7dbdf2e',
  'js/zones/quantites.js': '0f91f83f6c3f',
  'js/zones/trace.js': '9a3ff2342c19',
  'manifest.webmanifest': '72cd3af09f8e',
  'voix/classes.json': '4179dfd05ab8',
  'voix/manifest.json': 'eee4a08fa5d8',
  'voix/pause-phrase.mp3': 'cb7752d3eba8',
  'voix/pause-virgule.mp3': '2e95e53116ce',
  'voix/silence.mp3': 'bc5f43750333',
};

const EMPREINTES = './empreintes.json'; // rangé dans le cache : ce que contenait cette version

/** Les fichiers des versions déjà sur l'appareil : empreinte → sa copie. */
async function copiesDejaLa() {
  const copies = new Map();
  for (const nom of await caches.keys()) {
    if (nom === CACHE || nom === VOICE_CACHE || !nom.startsWith('lire-et-compter-')) continue;
    const cache = await caches.open(nom);
    const empreintes = await (await cache.match(EMPREINTES))?.json();
    for (const [fichier, empreinte] of Object.entries(empreintes || {})) copies.set(empreinte, () => cache.match(`./${fichier}`));
  }
  return copies;
}

/**
 * Un fichier demandé au serveur ; « index.html » par « ./ », car l'hébergeur renvoie l'un vers l'autre. `frais` : à une
 * adresse jamais demandée, car Cloudflare garde une copie de chaque adresse, parfois celle de la version d'avant.
 */
async function telecharger(fichier, frais) {
  const adresse = `${fichier === 'index.html' ? './' : `./${fichier}`}${frais ? `?v=${Date.now()}` : ''}`;
  const response = await fetch(new Request(adresse, { cache: frais ? 'reload' : 'no-cache' }));
  if (!response.ok || response.redirected) throw new Error(`${fichier} : ${response.status}`);
  return response;
}

async function empreinteDe(response) {
  const octets = new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()));
  return [...octets].map((o) => o.toString(16).padStart(2, '0')).join('');
}

const ATTENTES = [0, 0, 2000, 5000]; // avant chaque essai, en millisecondes
let publicationEnCours = false; // le serveur a donné au moins un fichier d'une autre version

/** Le fichier de cette version, reconnu à son empreinte. En pleine publication, le serveur peut donner l'ancien. */
async function bonFichier(fichier, empreinte) {
  for (const [essai, attente] of ATTENTES.entries()) {
    if (attente) await new Promise((resolve) => { setTimeout(resolve, attente); });
    const response = await telecharger(fichier, essai > 0);
    if ((await empreinteDe(response.clone())).startsWith(empreinte)) return response;
    publicationEnCours = true;
  }
  throw new Error(`${fichier} : pas celui de cette version`);
}

/**
 * Installe cette version : un fichier qui n'a pas changé est repris de la version d'avant ; les autres viennent
 * du serveur (cache: 'no-cache' : le navigateur lui demande toujours si sa copie est encore bonne). Un seul
 * fichier manquant, ou d'une autre version, et rien n'est installé : l'app garde la version d'avant, entière, et
 * réessaie au prochain lancement ou retour dans l'app. Deux versions ne sont donc jamais mélangées.
 */
async function installer() {
  const cache = await caches.open(CACHE);
  const copies = await copiesDejaLa();
  const fichiers = Object.entries(FICHIERS);
  const un = async ([fichier, empreinte]) => {
    await cache.put(`./${fichier}`, (await copies.get(empreinte)?.()) || (await bonFichier(fichier, empreinte)));
  };
  let suivant = 0;
  await Promise.all(Array.from({ length: 12 }, async () => { while (suivant < fichiers.length) await un(fichiers[suivant++]); }));
  await cache.put('./', await cache.match('./index.html'));
  await cache.put(EMPREINTES, new Response(JSON.stringify(FICHIERS), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(installer().then(() => self.skipWaiting()));
});

/**
 * Retire du cache des voix les sons qui ne sont plus dans le manifeste de cette version. Au-delà
 * d'environ 20 000 sons, Chrome refuse de lister le cache (cache.keys()) : le nettoyage est alors
 * sauté (l'erreur est ignorée à l'activation) ; les anciens sons restent, sans gêner.
 */
async function pruneVoices() {
  const manifest = await caches.match('./voix/manifest.json');
  if (!manifest) return;
  const wanted = new Set(Object.values((await manifest.json()).clips || {}));
  const cache = await caches.open(VOICE_CACHE);
  for (const request of await cache.keys()) {
    const file = new URL(request.url).pathname.split('/voix/')[1];
    if (!wanted.has(file)) await cache.delete(request);
  }
}

let packIndex = null; // son → { nom du paquet, début, taille }

async function voiceIndex() {
  if (packIndex) return packIndex;
  const response = (await caches.match('./voix/manifest.json')) || (await fetch('./voix/manifest.json'));
  const index = new Map();
  for (const pack of (await response.json()).paquets || []) {
    let start = 0;
    for (const [file, size] of pack.sons) {
      index.set(file, { pack, start, size });
      start += size;
    }
  }
  packIndex = index;
  return index;
}

/** Un son pas encore sur l'appareil : sa partie du paquet (ou tout le paquet, si le serveur ne sait pas). */
async function voiceFromPack(request, cache) {
  const file = new URL(request.url).pathname.split('/voix/')[1];
  const where = (await voiceIndex()).get(file);
  if (!where) return fetch(request);
  const end = where.start + where.size - 1;
  const response = await fetch(new URL(`voix/${where.pack.nom}`, self.registration.scope), { headers: { Range: `bytes=${where.start}-${end}` } });
  if (!response.ok) return response;
  const body = await response.arrayBuffer();
  const clip = (bytes) => new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } });
  if (response.status === 206) {
    await cache.put(request, clip(body));
    return clip(body);
  }
  // le paquet entier est arrivé : tous ses sons sont gardés
  let start = 0;
  await Promise.all(where.pack.sons.map(([name, size]) => {
    const part = body.slice(start, start + size);
    start += size;
    return cache.put(new URL(`voix/${name}`, self.registration.scope).href, clip(part));
  }));
  return clip(body.slice(where.start, end + 1));
}

/** Une page ouverte pendant la publication a pu recevoir, elle aussi, des fichiers de deux versions (voir main.js). */
async function prevenirLesPages() {
  for (const page of await self.clients.matchAll()) page.postMessage('publication-en-cours');
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICE_CACHE).map((k) => caches.delete(k))))
      .then(() => pruneVoices().catch(() => {}))
      .then(() => self.clients.claim())
      .then(() => publicationEnCours && prevenirLesPages()),
  );
});

/**
 * Un fichier de l'app gardé sur l'appareil, lu en entier avant d'être donné : une lecture interrompue en route
 * laisserait la page vide (vu dans Chrome, rarement). Ici, elle est refaite, puis le réseau prend le relais.
 */
async function depuisLAppareil(request) {
  for (let essai = 0; essai < 2; essai++) {
    try {
      // seulement dans le cache de l'app (petit), jamais dans celui des voix, trop long à parcourir
      const copie = await (await caches.open(CACHE)).match(request, { ignoreSearch: true });
      if (!copie) return null;
      return new Response(await copie.arrayBuffer(), { status: copie.status, headers: copie.headers });
    } catch { /* on relit */ }
  }
  return null;
}

// L'app vient de l'appareil (toute d'une même version) ; ce qui n'en fait pas partie vient du réseau.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  // un paquet de sons : téléchargé par l'app, qui le redécoupe (jamais gardé en entier)
  if (isVoicePack(url)) return;
  // un son de la voix naturelle ne change jamais : le cache d'abord, son paquet s'il n'y est pas encore.
  // Recherche par adresse exacte : avec ignoreSearch, le navigateur parcourt les 14 000 sons à chaque fois.
  if (isVoiceClip(url)) {
    event.respondWith(caches.open(VOICE_CACHE).then(async (cache) => {
      const hit = await cache.match(event.request);
      return hit || voiceFromPack(event.request, cache);
    }));
    return;
  }
  event.respondWith(depuisLAppareil(event.request).then((copie) => copie || fetch(event.request)));
});
