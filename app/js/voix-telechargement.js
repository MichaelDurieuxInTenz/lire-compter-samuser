// Voix naturelle : tous les sons sont téléchargés en arrière-plan dès le premier lancement, ceux des classes des
// enfants d'abord. Ils sont ensuite joués sans attendre le réseau, et hors connexion.

import { store } from './etat.js';
import { laisserPasserLaMiseAJour } from './mise-a-jour.js';
import { h } from './render-base.js';
import { clipsFor, isNaturalVoiceOn, naturalVoiceFiles, naturalVoicePacks } from './speech.js';

const VOICE_CACHE = 'lire-et-compter-voix-2'; // le même que dans sw.js
// total, done : sons ; bytes, received : octets à télécharger cette fois-ci, et déjà reçus
export const voiceDownload = { total: 0, done: 0, bytes: 0, received: 0, running: false, listeners: new Set() };

let voiceDownloadFrame = 0;
export function voiceDownloadChanged() {
  // au plus une mise à jour de l'écran par image, même si les morceaux arrivent très vite
  if (voiceDownloadFrame) return;
  voiceDownloadFrame = requestAnimationFrame(() => {
    voiceDownloadFrame = 0;
    voiceDownload.listeners.forEach((fn) => fn());
  });
}

/**
 * Un morceau d'un paquet, de `debut` à `fin` (exclue), en suivant les octets reçus (barre de progression).
 * Renvoie { octets, partiel } : un serveur qui ne sait pas envoyer un morceau envoie le paquet entier.
 */
async function downloadBytes(url, { debut, fin, entier }, onBytes) {
  const response = await fetch(url, entier ? {} : { headers: { Range: `bytes=${debut}-${fin - 1}` } });
  if (!response.ok) throw new Error(`${url} : ${response.status}`);
  const partiel = response.status === 206;
  const chunks = [];
  let recus = 0;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      recus += value.length;
      onBytes(value.length);
    }
  } else {
    chunks.push(new Uint8Array(await response.arrayBuffer()));
    recus = chunks[0].length;
    onBytes(recus);
  }
  const body = new Uint8Array(recus);
  let at = 0;
  for (const chunk of chunks) {
    body.set(chunk, at);
    at += chunk.length;
  }
  if ((partiel || entier) && recus !== fin - debut) throw new Error(`${url} : ${recus} octets sur ${fin - debut}`);
  return { octets: body, partiel };
}

/**
 * Les sons déjà gardés sur l'appareil. Au-delà d'environ 20 000 sons, Chrome refuse de lister le
 * cache d'un coup (cache.keys() : « Operation too large ») : on cherche alors les sons un par un,
 * par lots.
 */
async function cachedVoiceFiles(cache, files) {
  try {
    return new Set((await cache.keys()).map((r) => new URL(r.url).pathname.split('/voix/')[1]));
  } catch {
    const have = new Set();
    for (let i = 0; i < files.length; i += 200) {
      const batch = files.slice(i, i + 200);
      const hits = await Promise.all(batch.map((file) => cache.match(new Request(`voix/${file}`))));
      batch.forEach((file, j) => { if (hits[j]) have.add(file); });
    }
    return have;
  }
}

// ---- Dans quel ordre : les sons des classes des enfants d'abord, puis tous les autres

const ECART = 16000; // deux sons voulus à moins de 16 ko l'un de l'autre : une seule demande, ce qu'il y a entre les deux est gardé aussi
let classesDesSons = null; // voix/classes.json (scripts/voix/classes.mjs)

const classesDesEnfants = () => [...new Set(store.order.map((id) => store.profiles[id].grade))].sort();

/** Les sons de ces classes, à télécharger d'abord ; `prenoms` : ceux des enfants, dits à part. */
export function sonsVoulus({ paquets, repartition, classes, prenoms = [] }) {
  const masque = classes.reduce((bits, classe) => {
    const i = repartition.classes.indexOf(classe);
    return i < 0 ? bits : bits | (1 << i);
  }, 0);
  const voulus = new Set(prenoms);
  for (const { nom, sons } of paquets) {
    const code = repartition.paquets[nom];
    // un paquet inconnu de la répartition (plus récent qu'elle) est pris en entier
    sons.forEach(([file], i) => { if (!code || parseInt(code.slice(i * 2, i * 2 + 2), 16) & masque) voulus.add(file); });
  }
  return voulus;
}

/** Ce qu'il faut demander d'un paquet pour avoir les sons qui manquent : des morceaux { debut, fin, sons }, ou tout. */
export function morceauxDuPaquet(sons, manque) {
  const morceaux = [];
  let debut = 0;
  let attente = []; // sons non voulus depuis le dernier son voulu
  for (const [file, size] of sons) {
    const son = { file, debut, fin: debut + size };
    debut += size;
    if (!manque(file)) {
      attente.push(son);
      continue;
    }
    const dernier = morceaux.at(-1);
    if (dernier && son.debut - dernier.fin <= ECART) {
      dernier.sons.push(...attente, son);
      dernier.fin = son.fin;
    } else morceaux.push({ debut: son.debut, fin: son.fin, sons: [son] });
    attente = [];
  }
  const octets = morceaux.reduce((somme, m) => somme + m.fin - m.debut, 0);
  if (octets < debut * 0.8) return morceaux;
  let at = 0;
  return [{ debut: 0, fin: debut, entier: true, sons: sons.map(([file, size]) => ({ file, debut: at, fin: at += size })) }];
}

/** Ce qu'il faut demander, dans l'ordre : les sons qui manquent parmi les premiers, puis tous les autres. */
export function planDesPaquets(paquets, manque, premiers) {
  const plan = (veut) => paquets.flatMap(({ nom, sons }) => morceauxDuPaquet(sons, veut).map((m) => ({ nom, paquet: sons, ...m })));
  const dAbord = plan((file) => manque(file) && premiers.has(file));
  const pris = new Set(dAbord.flatMap((m) => m.sons.map(({ file }) => file)));
  return [...dAbord, ...plan((file) => manque(file) && !pris.has(file))];
}

/** Économiseur de données allumé sur l'appareil : rien n'est téléchargé sans qu'on le demande. */
export function economiseur(connexion = navigator.connection) {
  return Boolean(connexion?.saveData);
}

// Une fois les sons voulus sur l'appareil, on le note : aux lancements suivants, inutile de vérifier les
// milliers de sons un par un. La 1.26.0 notait aussi les classes (« …|CP ») : cette note-là ne vaut pas pour tout.
const VOICE_COMPLETE_KEY = 'lire-et-compter:voix-complete';
const voiceSignature = (packs, files) => `${files.length}:${packs.map((p) => p.nom).join(',')}`;
function voiceMarkedComplete(signature) {
  try { return [signature, `${signature}|tout`].includes(localStorage.getItem(VOICE_COMPLETE_KEY)); } catch { return false; }
}
function markVoiceComplete(signature) {
  try { localStorage.setItem(VOICE_COMPLETE_KEY, `${signature}|tout`); } catch { /* stockage indisponible : on revérifiera */ }
}

/**
 * Télécharge les sons qui manquent, pour jouer sans attendre et hors connexion. `demande` : un parent l'a demandé
 * (même avec l'économiseur de données). Les sons sont rangés dans des paquets de 4 Mo : d'abord les morceaux
 * utiles aux classes des enfants, puis le reste, plusieurs à la fois.
 */
export async function prefetchVoices({ demande = false } = {}) {
  const packs = naturalVoicePacks();
  // navigateur piloté par un test automatique : pas de téléchargement en arrière-plan (sauf si le test le demande)
  if (voiceDownload.running || !packs.length || !isNaturalVoiceOn() || !('caches' in window)) return;
  if ((navigator.webdriver && !window.__telechargerVoix) || !navigator.serviceWorker?.controller || navigator.onLine === false) return;
  if (!demande && economiseur()) return;
  voiceDownload.running = true;
  const classes = classesDesEnfants();
  const memesClasses = () => classes.join() === classesDesEnfants().join();
  try {
    const files = naturalVoiceFiles();
    const signature = voiceSignature(packs, files);
    if (voiceMarkedComplete(signature)) {
      Object.assign(voiceDownload, { total: 1, done: 1, bytes: 0, received: 0 });
      return;
    }
    classesDesSons ||= await fetch('voix/classes.json').then((r) => r.json()).catch(() => ({ classes: [], paquets: {} })); // sans elle, l'ordre des paquets
    const wanted = new Set(files);
    const premiers = sonsVoulus({
      paquets: packs, repartition: classesDesSons, classes,
      prenoms: store.order.flatMap((id) => (clipsFor({ text: store.profiles[id].name }) || []).map((clip) => clip.file)),
    });
    const cache = await caches.open(VOICE_CACHE);
    const have = await cachedVoiceFiles(cache, files);
    const manque = (file) => wanted.has(file) && !have.has(file);
    const plans = planDesPaquets(packs, manque, premiers);
    Object.assign(voiceDownload, {
      total: wanted.size,
      done: [...wanted].filter((f) => have.has(f)).length,
      bytes: plans.reduce((sum, p) => sum + p.fin - p.debut, 0),
      received: 0,
    });
    voiceDownloadChanged();
    const keep = (file, bytes) => cache.put(new Request(`voix/${file}`), new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } }));
    let next = 0;
    const worker = async () => {
      while (next < plans.length && isNaturalVoiceOn() && navigator.onLine !== false && memesClasses()) {
        await laisserPasserLaMiseAJour();
        if (next >= plans.length) return;
        const plan = plans[next++];
        if (!plan.sons.some(({ file }) => manque(file))) continue; // arrivés avec un paquet entier
        const { octets: body, partiel } = await downloadBytes(`voix/${plan.nom}`, plan, (n) => {
          voiceDownload.received += n;
          voiceDownloadChanged();
        });
        if (!partiel && !plan.entier) Object.assign(plan, morceauxDuPaquet(plan.paquet, () => true)[0]);
        await Promise.all(plan.sons.filter(({ file }) => !have.has(file)).map(({ file, debut, fin }) => {
          have.add(file);
          if (wanted.has(file)) voiceDownload.done += 1;
          return keep(file, body.slice(debut - plan.debut, fin - plan.debut));
        }));
        voiceDownloadChanged();
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    if (voiceDownload.done >= voiceDownload.total) markVoiceComplete(signature);
  } catch {
    // réseau coupé, place insuffisante… : on reprendra plus tard (au retour du réseau, au prochain lancement)
  } finally {
    voiceDownload.running = false;
    voiceDownloadChanged();
  }
  // un profil créé ou une classe changée entre-temps : on reprend, avec les sons de cette classe d'abord
  if (!memesClasses() && voiceDownload.done < voiceDownload.total) prefetchVoices({ demande });
}

/**
 * Barre en haut de l'écran pendant le téléchargement des sons : « Voix d’Estelle : 45 % ».
 * Pendant un jeu, seule la fine barre reste (le texte ne cache rien) ; à la fin, elle s'efface.
 */
export function voiceProgressBar() {
  let bar = null;
  let fill = null;
  let label = null;
  let hide = 0;
  voiceDownload.listeners.add(() => {
    const { bytes, received, running } = voiceDownload;
    if (running && bytes > 0 && received < bytes) {
      clearTimeout(hide);
      if (!bar) {
        fill = h('div', { class: 'voice-progress-fill' });
        label = h('span', { class: 'voice-progress-text' });
        bar = h('div', { class: 'voice-progress', role: 'progressbar', 'aria-label': 'Téléchargement de la voix', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill, label);
        document.body.append(bar);
      }
      const percent = Math.min(99, Math.floor((received / bytes) * 100));
      fill.style.width = `${percent}%`;
      label.textContent = `Voix d’Estelle : ${percent} %`;
      bar.setAttribute('aria-valuenow', String(percent));
    } else if (bar && !running && !hide) {
      const complete = voiceDownload.done >= voiceDownload.total;
      fill.style.width = complete ? '100%' : fill.style.width;
      label.textContent = complete ? 'Voix d’Estelle prête ✓' : 'Voix d’Estelle : la suite plus tard';
      bar.setAttribute('aria-valuenow', complete ? '100' : bar.getAttribute('aria-valuenow'));
      bar.classList.add('done');
      hide = setTimeout(() => {
        bar.remove();
        bar = null;
        hide = 0;
      }, 2500);
    }
  });
}
