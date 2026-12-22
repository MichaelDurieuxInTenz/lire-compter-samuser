// Voix naturelle : tous les sons sont téléchargés en arrière-plan dès le premier lancement, ceux des classes des
// enfants d'abord. Ils sont ensuite joués sans attendre le réseau, et hors connexion.

import { store } from './etat.js';
import { laisserPasserLaMiseAJour } from './mise-a-jour.js';
import { h } from './render-base.js';
import { clipsFor, isNaturalVoiceOn, naturalVoicePacks } from './speech.js';

// Le même que dans sw.js. Les paquets y sont gardés entiers, jamais redécoupés : Safari relit tout ce que l'app a
// gardé avant de rendre son premier fichier ; avec un fichier par son (36 000), l'écran restait blanc (1.27.0).
const VOICE_CACHE = 'lire-et-compter-voix-3';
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

/** Un paquet entier, en suivant les octets reçus (barre de progression). */
async function downloadPack({ nom, octets }, onBytes) {
  const response = await fetch(`voix/${nom}`);
  if (!response.ok) throw new Error(`${nom} : ${response.status}`);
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
    chunks.push(await response.arrayBuffer());
    recus = chunks[0].byteLength;
    onBytes(recus);
  }
  if (recus !== octets) throw new Error(`${nom} : ${recus} octets sur ${octets}`);
  return new Response(new Blob(chunks), { headers: { 'Content-Type': 'audio/mpeg' } });
}

/** Les paquets déjà gardés sur l'appareil. */
async function cachedPacks(cache) {
  return new Set((await cache.keys()).map((r) => new URL(r.url).pathname.split('/voix/')[1]));
}

// ---- Dans quel ordre : les paquets les plus utiles aux classes des enfants d'abord, puis tous les autres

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

/** Les paquets qui manquent, ceux qui apportent le plus de sons voulus d'abord : { nom, sons, octets, voulus }. */
export function planDesPaquets(paquets, gardes, voulus) {
  return paquets.filter(({ nom }) => !gardes.has(nom)).map(({ nom, sons }) => ({
    nom, sons,
    octets: sons.reduce((somme, [, taille]) => somme + taille, 0),
    voulus: sons.filter(([file]) => voulus.has(file)).length,
  })).sort((a, b) => b.voulus / b.octets - a.voulus / a.octets);
}

/** Économiseur de données allumé sur l'appareil : rien n'est téléchargé sans qu'on le demande. */
export function economiseur(connexion = navigator.connection) {
  return Boolean(connexion?.saveData);
}

/**
 * Télécharge les paquets de sons qui manquent (4 Mo chacun, quatre à la fois), pour jouer sans attendre et hors
 * connexion. `demande` : un parent l'a demandé (même avec l'économiseur de données).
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
    const cache = await caches.open(VOICE_CACHE);
    const gardes = await cachedPacks(cache);
    classesDesSons ||= await fetch('voix/classes.json').then((r) => r.json()).catch(() => ({ classes: [], paquets: {} })); // sans elle, l'ordre des paquets
    const plan = planDesPaquets(packs, gardes, sonsVoulus({
      paquets: packs, repartition: classesDesSons, classes,
      prenoms: store.order.flatMap((id) => (clipsFor({ text: store.profiles[id].name }) || []).map((clip) => clip.file)),
    }));
    const total = packs.reduce((somme, { sons }) => somme + sons.length, 0);
    Object.assign(voiceDownload, {
      total,
      done: total - plan.reduce((somme, { sons }) => somme + sons.length, 0),
      bytes: plan.reduce((somme, { octets }) => somme + octets, 0),
      received: 0,
    });
    voiceDownloadChanged();
    const worker = async () => {
      while (plan.length && isNaturalVoiceOn() && navigator.onLine !== false && memesClasses()) {
        await laisserPasserLaMiseAJour();
        const paquet = plan.shift();
        if (!paquet) return;
        await cache.put(`voix/${paquet.nom}`, await downloadPack(paquet, (n) => {
          voiceDownload.received += n;
          voiceDownloadChanged();
        }));
        voiceDownload.done += paquet.sons.length;
        voiceDownloadChanged();
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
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
