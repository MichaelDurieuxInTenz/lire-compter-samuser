// Jamais de page vide : si un fichier du démarrage n'arrive pas (réseau coupé, chargement interrompu par le
// navigateur), le navigateur n'exécute rien de l'app et ne réessaie pas. La page est alors rechargée, deux fois
// au plus ; ensuite, un message et un bouton. Script à part, sans import : il marche même si le reste manque.
(() => {
  const CLE = 'lire-et-compter:secours'; // le nombre de rechargements déjà faits (sessionStorage)
  const MAX = 2;
  let manque = ''; // un fichier de cette page n'est pas arrivé : son adresse
  const vide = () => !document.querySelector('#app main');

  function rechargementsFaits() {
    try { return Number(sessionStorage.getItem(CLE)) || 0; } catch { return MAX; } // sans mémoire, pas de boucle
  }

  function noter(nombre) {
    try {
      if (nombre) sessionStorage.setItem(CLE, String(nombre));
      else sessionStorage.removeItem(CLE);
      return true;
    } catch { return false; }
  }

  function proposer() {
    const main = document.createElement('main');
    main.className = 'secours';
    const titre = document.createElement('h1');
    titre.textContent = 'L’app n’a pas pu s’ouvrir';
    const texte = document.createElement('p');
    texte.textContent = 'Vérifiez la connexion à Internet, puis réessayez. Vos profils sont toujours sur l’appareil.';
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.textContent = 'Réessayer';
    bouton.addEventListener('click', () => { noter(0); location.reload(); });
    main.append(titre, texte, bouton);
    document.getElementById('app').replaceChildren(main);
  }

  // l'échec d'un fichier ne se voit que sur sa balise (phase de capture) ; pour l'app, c'est celle de main.js
  window.addEventListener('error', (event) => {
    if (event.target?.matches?.('script[type="module"], link[rel="stylesheet"]')) manque = event.target.src || event.target.href;
  }, true);

  // tout est arrivé, ou a échoué
  window.addEventListener('load', () => {
    const faits = rechargementsFaits();
    if (manque && navigator.onLine !== false && faits < MAX && noter(faits + 1)) {
      console.warn(`Secours : page rechargée, ${manque} n’est pas arrivé`); // relevé par les tests
      location.reload();
    } else if (vide()) proposer();
    else if (!manque) noter(0);
  });
})();
