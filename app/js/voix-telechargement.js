// Voix naturelle : les sons sont téléchargés peu à peu, pour être joués hors connexion.

import { h } from './render.js';
import { isNaturalVoiceOn, naturalVoiceFiles, naturalVoicePacks } from './speech.js';

// ---- Voix naturelle : les sons sont téléchargés peu à peu, pour être joués hors connexion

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

/** Le contenu d'un fichier, en suivant les octets reçus (pour la barre de progression). */
async function downloadBytes(url, size, onBytes) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : ${response.status}`);
  if (!response.body?.getReader) {
    const body = new Uint8Array(await response.arrayBuffer());
    onBytes(body.length);
    return body;
  }
  const reader = response.body.getReader();
  const body = new Uint8Array(size);
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > body.length) throw new Error(`${url} : taille inattendue`);
    body.set(value, at);
    at += value.length;
    onBytes(value.length);
  }
  if (at !== size) throw new Error(`${url} : ${at} octets sur ${size}`);
  return body;
}

/**
 * Télécharge les sons qui manquent, pour jouer aussi hors connexion : ils sont rangés dans une
 * quinzaine de paquets (les plus entendus d'abord), téléchargés deux à la fois puis redécoupés,
 * bien plus vite que des milliers de petits fichiers. Un paquet dont il manque peu de sons n'est
 * pas retéléchargé : ces sons sont demandés un par un (le service worker les prend dans le paquet).
 */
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

// Une fois tous les sons d'une version de la voix sur l'appareil, on le note : aux lancements
// suivants, inutile de vérifier les milliers de sons un par un.
const VOICE_COMPLETE_KEY = 'lire-et-compter:voix-complete';
const voiceSignature = (packs, files) => `${files.length}:${packs.map((p) => p.nom).join(',')}`;
function voiceMarkedComplete(signature) {
  try { return localStorage.getItem(VOICE_COMPLETE_KEY) === signature; } catch { return false; }
}
function markVoiceComplete(signature) {
  try { localStorage.setItem(VOICE_COMPLETE_KEY, signature); } catch { /* stockage indisponible : on revérifiera */ }
}

export async function prefetchVoices() {
  const packs = naturalVoicePacks();
  // navigateur piloté par un test automatique : pas de téléchargement en arrière-plan (sauf si le test le demande)
  if (voiceDownload.running || !packs.length || !isNaturalVoiceOn() || !('caches' in window)) return;
  if ((navigator.webdriver && !window.__telechargerVoix) || !navigator.serviceWorker?.controller || navigator.onLine === false) return;
  voiceDownload.running = true;
  try {
    const files = naturalVoiceFiles();
    const signature = voiceSignature(packs, files);
    const wanted = new Set(files);
    if (voiceMarkedComplete(signature)) {
      Object.assign(voiceDownload, { total: wanted.size, done: wanted.size, bytes: 0, received: 0 });
      return;
    }
    const cache = await caches.open(VOICE_CACHE);
    const have = await cachedVoiceFiles(cache, files);
    const plans = packs.map((pack) => {
      const size = pack.sons.reduce((sum, [, n]) => sum + n, 0);
      const missing = pack.sons.filter(([file]) => wanted.has(file) && !have.has(file));
      const missingBytes = missing.reduce((sum, [, n]) => sum + n, 0);
      return { pack, size, missing, whole: missingBytes > size * 0.3, bytes: missingBytes > size * 0.3 ? size : missingBytes };
    }).filter((p) => p.missing.length);
    Object.assign(voiceDownload, {
      total: wanted.size,
      done: [...wanted].filter((f) => have.has(f)).length,
      bytes: plans.reduce((sum, p) => sum + p.bytes, 0),
      received: 0,
    });
    voiceDownloadChanged();
    const keep = (file, bytes) => cache.put(new Request(`voix/${file}`), new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } }));
    let next = 0;
    const worker = async () => {
      while (next < plans.length && isNaturalVoiceOn() && navigator.onLine !== false) {
        const { pack, size, missing, whole } = plans[next++];
        if (whole) {
          const body = await downloadBytes(`voix/${pack.nom}`, size, (n) => {
            voiceDownload.received += n;
            voiceDownloadChanged();
          });
          let start = 0;
          const wantedHere = new Set(missing.map(([file]) => file));
          await Promise.all(pack.sons.map(([file, n]) => {
            const part = body.slice(start, start + n);
            start += n;
            return wantedHere.has(file) ? keep(file, part) : null;
          }));
        } else {
          for (const [file, n] of missing) {
            await fetch(`voix/${file}`);
            voiceDownload.received += n;
            voiceDownloadChanged();
          }
        }
        voiceDownload.done += missing.length;
        voiceDownloadChanged();
      }
    };
    await Promise.all([worker(), worker()]);
    if (voiceDownload.done >= voiceDownload.total) markVoiceComplete(signature);
  } catch {
    // réseau coupé, place insuffisante… : on reprendra plus tard (au retour du réseau, au prochain lancement)
  } finally {
    voiceDownload.running = false;
    voiceDownloadChanged();
  }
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
