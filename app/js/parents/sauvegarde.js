// Enregistrer une sauvegarde, ou en restaurer une (format dans sauvegarde.js).

import { APP } from '../config.js';
import { save, store } from '../etat.js';
import { icon } from '../icones.js';
import { ceNavigateur } from '../installation.js';
import * as recordings from '../recordings.js';
import { h } from '../render.js';
import { creerSauvegarde, dateEnClair, exporterEnregistrements, importerEnregistrements, lireSauvegarde, nomFichier } from '../sauvegarde.js';
import { saveStore, storeSnapshot } from '../storage.js';

/**
 * Enregistre le fichier de sauvegarde : sur iPhone et iPad, par le partage (« Enregistrer dans
 * Fichiers », AirDrop, e-mail…), car un téléchargement y est mal rangé ; ailleurs, téléchargé
 * (dossier Téléchargements). Renvoie 'partagée', 'téléchargée' ou 'annulée'.
 */
async function saveBackupFile(text, name) {
  const blob = new Blob([text], { type: 'application/json' });
  if (ceNavigateur().os === 'ios' && typeof File === 'function') {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'partagée';
      } catch (error) {
        if (error?.name === 'AbortError') return 'annulée';
        // partage refusé : le fichier est téléchargé
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'téléchargée';
}

function lastBackupText() {
  const when = dateEnClair(store.settings.lastBackup);
  return when ? `Dernière sauvegarde : le ${when}.` : 'Pas encore de sauvegarde sur cet appareil.';
}

/** Le bouton « Restaurer une sauvegarde » (et son choix de fichier caché) ; `status` dit ce qui se passe. */
function restoreButton(status) {
  const input = h('input', { type: 'file', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': 'Fichier de sauvegarde' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch {
      // illisible : lireSauvegarde le dira
    }
    const backup = lireSauvegarde(text);
    if (!backup.ok) {
      status.textContent = backup.raison;
      return;
    }
    const when = dateEnClair(backup.date);
    const replaced = store.order.length ? ' Les profils, les progrès et les réglages de cet appareil seront remplacés.' : '';
    if (!confirm(`Restaurer la sauvegarde${when ? ` du ${when}` : ''} (${backup.enfants.join(', ')}) ?${replaced}`)) return;
    status.textContent = 'Restauration…';
    await importerEnregistrements(recordings, backup.enregistrements);
    backup.store.active = null; // on repart de « Qui joue ? »
    // le code parental n'est jamais dans une sauvegarde : celui de l'appareil est gardé
    const { parentCode, parentCodeDate } = store.settings;
    if (parentCode) Object.assign(backup.store.settings, { parentCode, parentCodeDate });
    backup.store.settings.lastBackup = backup.date || new Date().toISOString();
    if (!saveStore(backup.store)) {
      status.textContent = 'La sauvegarde n’a pas pu être enregistrée sur cet appareil. Libérez de la place, puis réessayez.';
      return;
    }
    location.reload();
  });
  return [input, h('button', { class: 'big-btn backup-restore', onclick: () => input.click() }, icon('restaurer'), 'Restaurer une sauvegarde')];
}

/** Réglages : enregistrer une sauvegarde de tout ce que l'app garde sur l'appareil, ou en restaurer une. */
export function backupCard() {
  const status = h('p', { class: 'backup-status', role: 'status' }, lastBackupText());
  const saveBtn = h('button', { class: 'big-btn primary backup-save', disabled: true }, icon('sauvegarder'), 'Enregistrer une sauvegarde');
  // les histoires enregistrées sont lues tout de suite : au toucher, le fichier est prêt aussitôt
  // (le partage doit suivre le geste de près)
  let enregistrements = null;
  exporterEnregistrements(recordings).catch(() => []).then((list) => {
    enregistrements = list;
    saveBtn.disabled = false;
  });
  saveBtn.addEventListener('click', async () => {
    if (!enregistrements) return;
    const date = new Date();
    const name = nomFichier(date);
    const text = JSON.stringify(creerSauvegarde(storeSnapshot(store), { version: APP.version, date, enregistrements }));
    const how = await saveBackupFile(text, name);
    if (how === 'annulée') {
      status.textContent = 'Sauvegarde annulée.';
      return;
    }
    store.settings.lastBackup = date.toISOString();
    save();
    status.textContent = `Sauvegarde ${how === 'partagée' ? 'prête' : 'téléchargée'} : ${name}. Gardez ce fichier en lieu sûr.`;
  });
  return h('section', { class: 'card backup' },
    h('h2', {}, 'Sauvegarder la progression'),
    h('p', { class: 'muted small' }, 'Les prénoms, les photos, les étoiles, les niveaux, les réglages et les histoires enregistrées, dans un fichier à garder en lieu sûr (Fichiers, Drive, e-mail…). Il permet de tout retrouver dans un autre navigateur, sur un autre appareil, ou si les données de l’app ont été effacées.'),
    h('div', { class: 'backup-actions' }, saveBtn, restoreButton(status)),
    status);
}

/** Premier lancement : retrouver les enfants d'une sauvegarde au lieu de les recréer. */
export function restoreCard() {
  const status = h('p', { class: 'backup-status', role: 'status' });
  return h('section', { class: 'card backup' },
    h('h2', {}, 'Déjà une sauvegarde ?'),
    h('p', { class: 'muted small' }, 'Retrouvez les enfants et leurs progrès, enregistrés depuis un autre navigateur ou un autre appareil.'),
    h('div', { class: 'backup-actions' }, restoreButton(status)),
    status);
}
