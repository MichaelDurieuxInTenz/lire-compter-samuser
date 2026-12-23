// Le premier chargement de l'app dans Safari, sur un simulateur tout juste démarré (scripts/ios.mjs).
//
// Safari peut dépasser le délai, puis répondre « c'est ouvert » alors que sa page est encore vide : le parcours
// partait trop tôt, et ses premières étapes échouaient (iPad mini, iOS 26.2, version 1.28.1). On attend donc
// que la page ait l'adresse de l'app. Ce que l'app affiche ensuite n'est pas regardé ici : une page blanche à la
// bonne adresse reste un échec du parcours.

const pauseVraie = (ms) => new Promise((suite) => { setTimeout(suite, ms); });

/** `ouvrir` : demande la page ; `adresse` : l'adresse affichée par Safari. Erreur si l'app ne s'ouvre pas en 3 essais. */
export async function premierChargement({ ouvrir, adresse, base, essais = 3, attente = 30, pause = pauseVraie, dire = console.log }) {
  let vue = '';
  for (let essai = 1; essai <= essais; essai++) {
    try {
      await ouvrir();
    } catch (e) {
      if (!/timeout/i.test(e.message)) throw e;
      dire(`premier chargement, essai ${essai} : ${e.message}`);
    }
    for (let s = 0; s < attente; s++) {
      vue = await adresse().catch(() => '');
      if (vue.startsWith(base)) return;
      await pause(1000);
    }
    dire(`premier chargement, essai ${essai} : la page est restée à « ${vue || 'aucune adresse'} »`);
  }
  throw new Error(`l’app ne s’ouvre pas dans Safari (page : « ${vue || 'aucune adresse'} »)`);
}
