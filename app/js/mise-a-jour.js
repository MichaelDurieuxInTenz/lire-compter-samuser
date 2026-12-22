// Une mise à jour de l'app en cours (service worker) : le chargement en arrière-plan lui laisse la place.

/**
 * Attend qu'une version de l'app en cours d'installation ait pris la main (une minute au plus). Un fichier demandé
 * juste à ce moment réveille l'ancien service worker, et la mise à jour attendrait : le chargement en arrière-plan
 * (jeux, voix) passe donc par ici avant chaque fichier.
 */
export async function laisserPasserLaMiseAJour() {
  for (let i = 0; i < 120; i++) {
    const app = await navigator.serviceWorker?.getRegistration().catch(() => null);
    if (!app?.installing && !app?.waiting) return;
    await new Promise((suite) => { setTimeout(suite, 500); });
  }
}
