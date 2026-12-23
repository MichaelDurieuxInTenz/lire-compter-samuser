// Informations affichées dans Réglages → À propos.
// La version doit être la même que dans package.json, et la première entrée du
// journal des modifications doit la décrire (vérifié par les tests).

export const APP = {
  name: 'Lire, compter et s’amuser\u00a0!',
  version: '1.28.1',
  author: 'Michaël Durieux',
  viePrivee: '23\u00a0décembre\u00a02026', // date de la page « Vie privée » (parents/vie-privee.js)
  contact: 'Michael.Durieux@gmail.com', // remarques, bugs, idées d'évolution
};

/** Journal des modifications, de la plus récente à la plus ancienne. */
export const CHANGELOG = [
  {
    version: '1.28.1',
    date: '2026-12-23',
    changes: [
      'iPhone et iPad : après le code parental, l’app propose une fois d’utiliser Face ID ou Touch ID. C’est vous qui choisissez, et le code reste valable.',
      'Avant d’activer Face ID, l’app explique où enregistrer la « clé d’accès » que demande l’appareil : dans « Mots de passe ».',
    ],
  },
  {
    version: '1.28.0',
    date: '2026-12-23',
    changes: [
      'iPhone et iPad : ouvrez l’espace parents avec Face ID ou Touch ID à la place du code (Réglages → Cet appareil). Le code parental reste valable.',
      'iPhone Duo ouvert, voiture et télévision : les réponses et les dessins ne sortent plus de l’écran quand il est large et peu haut.',
    ],
  },
  {
    version: '1.27.2',
    date: '2026-12-22',
    changes: [
      'iPhone et iPad : l’app ne reste plus sur un écran blanc au lancement. La voix d’Estelle est rangée autrement sur l’appareil ; elle se télécharge donc une nouvelle fois, en arrière-plan (de préférence en Wi-Fi).',
    ],
  },
  {
    version: '1.27.1',
    date: '2026-12-22',
    changes: [
      'Mise à jour plus sûre : une app ouverte au moment où une nouvelle version est publiée ne peut plus garder des morceaux de l’ancienne.',
      'Très grands caractères sur petit téléphone : dans une dizaine de niveaux, les réponses ou le dessin ne sortent plus de l’écran.',
    ],
  },
  {
    version: '1.27.0',
    date: '2026-12-22',
    changes: [
      'Tout se télécharge dès le premier lancement, en arrière-plan : les jeux et toute la voix d’Estelle, la classe de vos enfants d’abord. Plus d’attente pendant qu’on joue.',
      'App installée sur iPhone et iPad : glissez le doigt depuis le bord gauche de l’écran pour revenir à l’écran précédent.',
    ],
  },
  {
    version: '1.26.1',
    date: '2026-12-22',
    changes: [
      'Toute première visite : Estelle parle dès la première consigne, sans attendre la fin de l’installation.',
      'Si un fichier n’arrive pas au démarrage, l’app se recharge toute seule au lieu de laisser une page vide.',
      '« Relie en anglais » avec les très grands caractères, téléphone en paysage : les mots longs ne sont plus coupés et tout tient dans l’écran.',
    ],
  },
  {
    version: '1.26.0',
    date: '2026-12-22',
    changes: [
      'L’app s’ouvre plus vite, surtout sur un réseau lent : elle vient de l’appareil, et chaque jeu se charge quand on y joue.',
      'Voix d’Estelle : l’app ne télécharge d’avance que la voix utile aux classes de vos enfants (17 à 74 Mo au lieu de 154), et rien sur les données mobiles quand le téléphone le signale. Réglages → Son et voix : « Tout télécharger » avant un voyage.',
      'Le bouton Retour est à la même place sur chaque écran ; celui du navigateur et le geste d’Android font la même chose.',
      'Une page « Vie privée » (premier lancement et Réglages) : ce que garde l’app, où, et comment tout effacer.',
      'La sauvegarde peut être protégée par un mot de passe.',
      'Les voix en ligne de Google et de Microsoft ne servent plus jamais : aucune phrase ne quitte l’appareil.',
      'Lecteurs d’écran : les étoiles, les progrès et les dessins sont annoncés correctement partout.',
      'Texte très grand sur téléphone : un long calcul (« 2 h 30 min = ? min ») reste sur une ligne, et le pavé numérique dans l’écran.',
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-19',
    changes: [
      'Pendant un jeu, la barre du haut (quitter, questions, son, voix, niveau) reste en haut de l’écran quand on fait défiler.',
      'Le niveau (« Niv. 2 ») se touche pour en changer sans quitter le jeu.',
      'Fin de partie : un bouton « Niveau suivant » ; au dernier niveau, l’écran l’indique et Estelle le dit.',
      'Jeux bonus : six nouveaux jeux (les paires, les taupes, le taquin, la musique à répéter, le morpion et Aligne 4 contre l’ordinateur), et trois difficultés pour chacun (facile, moyen, difficile), choisies en haut du menu.',
      'Jeux bonus : les bulles et le puzzle (2 × 2, 3 × 3 ou 4 × 4) suivent la difficulté ; deux dessins plus détaillés à colorier ; après une victoire, « Plus difficile » propose le niveau au-dessus.',
    ],
  },
  {
    version: '1.24.3',
    date: '2026-12-15',
    changes: [
      'Texte très grand ou grandes cibles : quinze jeux de plus tiennent dans l’écran, sur téléphone, tablette et ordinateur (coloriage en anglais, tableaux de données, lecture du CM, corps humain, calendrier, chemins…).',
      'Lecture du CM sur téléphone en paysage : le texte à lire défile dans sa boîte, sous la consigne.',
    ],
  },
  {
    version: '1.24.2',
    date: '2026-12-15',
    changes: [
      'Tableau logique, texte très grand ou grandes cibles, téléphone en paysage : la grille tient entière dans l’écran.',
    ],
  },
  {
    version: '1.24.1',
    date: '2026-12-15',
    changes: [
      'Nouvel accueil : les rubriques en cartes claires, trois par ligne, chacune avec son dessin dans une pastille de sa couleur ; « Mon album » et « Mon personnage » écrits en entier.',
      'Texte très grand et grandes cibles (accessibilité) : tout tient dans l’écran sur chaque téléphone, tablette et grand écran, en portrait comme en paysage.',
      'Voix d’Estelle : trois phrases de plus dites d’un seul trait (« des canaux », « tu bâilles », « je voyais »).',
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-12',
    changes: [
      'Grand écran en paysage (écran de voiture, ordinateur) : l’app utilise toute la surface. L’accueil et les listes de jeux s’étalent sur la largeur, et dans les jeux le dessin est à gauche, la consigne et les réponses à droite.',
      'Le dessin caché est plus clair : la consigne explique les nombres de gauche (lignes) et du haut (colonnes), un exemple sous les petites grilles montre « 3 » et « 1 1 », une ligne qui a trop de cases coloriées est signalée par « ! », et après « Vérifier » les cases coloriées en trop restent marquées jusqu’à ce qu’on les efface.',
    ],
  },
  {
    version: '1.23.6',
    date: '2026-11-29',
    changes: [
      'Monnaie : des pièces et des billets plus gros, le montant bien au milieu.',
      'Coloriage magique : les pastilles de couleur restent dans leur bouton.',
      'Jouer à plusieurs, téléphone en portrait : seulement la photo et le score de chacun (plus de prénoms coupés), bien alignés avec les boutons du son et de la voix.',
    ],
  },
  {
    version: '1.23.5',
    date: '2026-11-26',
    changes: [
      'Supprimer ou modifier un profil est plus simple : sur « Qui joue ? », un parent reste appuyé sur le profil, tape son code, puis choisit « Modifier » ou « Supprimer ». Un toucher bref choisit toujours le profil.',
    ],
  },
  {
    version: '1.23.4',
    date: '2026-11-26',
    changes: [
      'Plus de rose pour les filles ni de bleu pour les garçons : chaque enfant a sa couleur selon sa place (vert, abricot, turquoise…), et les personnages dessinés ont des couleurs neutres (le tee-shirt se change toujours dans les réglages).',
    ],
  },
  {
    version: '1.23.3',
    date: '2026-11-26',
    changes: [
      'Le bouton pour quitter un jeu (✕) et la flèche de retour sont dessinés : ils s’affichent aussi sur les navigateurs qui n’ont pas ces caractères (écran de voiture, par exemple), au lieu d’un rond vide.',
    ],
  },
  {
    version: '1.23.2',
    date: '2026-11-18',
    changes: [
      'Vite vu ! : le « ? » tient dans son cadre, même sur un téléphone en paysage.',
      'Recolle les syllabes : une consigne plus claire (« Écoute les morceaux du mot, puis touche son image. ») et le bouton 🔊 pour réécouter, à la place d’une image de puzzle qui pouvait passer pour une réponse.',
    ],
  },
  {
    version: '1.23.1',
    date: '2026-11-18',
    changes: [
      'Les derniers mots courts passent eux aussi à la nouvelle voix d’Estelle (« phoque », « trait », « chut »…).',
    ],
  },
  {
    version: '1.23.0',
    date: '2026-11-17',
    changes: [
      'Nouvelle voix d’Estelle : toutes les phrases ont été réenregistrées avec le nouveau modèle de Pocket TTS (Kyutai), plus clair et plus régulier, en français comme en anglais.',
      'Les sons sont retéléchargés une fois, en arrière-plan (environ 170 Mo) ; l’ancienne voix est effacée de l’appareil.',
    ],
  },
  {
    version: '1.22.3',
    date: '2026-11-16',
    changes: [
      'Le panier à plusieurs fruits : le mot « null » ne s’affiche plus dans le panier à la place d’un fruit pas encore posé.',
    ],
  },
  {
    version: '1.22.2',
    date: '2026-11-01',
    changes: [
      'Sur un petit téléphone, dans Safari ou Chrome (app pas installée) : l’accueil et les jeux se font un peu plus petits pour que les réponses restent au-dessus de la barre du navigateur, avec la même mise en page que l’app installée.',
    ],
  },
  {
    version: '1.22.1',
    date: '2026-11-01',
    changes: [
      'Boîte à outils dans Safari ou Chrome (app pas installée) sur un petit téléphone : la balance, l’horloge du CM1 et la roue des dés tiennent dans l’écran pendant un défi ; la consigne et les boutons se resserrent quand les barres du navigateur prennent de la place.',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-10-21',
    changes: [
      'Nouvelle rubrique 🧰 Outils : 14 outils de classe à manipuler librement, inspirés des « Teacher Tools » de Toy Theater, choisis selon la classe de l’enfant.',
      'Compter : le cadre de dix, les jetons, le tableau de cent, les dés et la roue. Les nombres : les blocs de base dix, la droite numérique, la balance des nombres.',
      'Le temps et la monnaie : l’horloge, les pièces et les billets, le minuteur. Formes et fractions : le géoplan, les blocs de formes, les réglettes de fractions, l’ardoise.',
      'Un bouton « 🎯 Un défi » propose une consigne courte, dite par Estelle et adaptée à la classe ; « Vérifier » répond sans note ni étoiles, avec un indice quand ce n’est pas encore ça.',
      'Espace parents : la rubrique Outils se masque comme les autres, dans « Ses jeux ».',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-10-13',
    changes: [
      'Beaucoup plus de questions dans les niveaux qui en avaient peu, dans toutes les classes : de 2 à 9 questions possibles, ils passent à 12 ou plus. Une partie ne repose plus une question déjà vue.',
      'Histoires : 75 histoires lues, 34 suites d’images et 87 petits textes de plus ; « Lire à voix haute » : 12 textes par niveau au lieu de 3 ; lecture du CM : 7 nouveaux textes.',
      'Sciences, monde, anglais et maths : nouvelles situations, devinettes, pays, conversations, comptines, mélanges de couleurs, faits du calendrier et du hasard.',
      'Jeux à dessins : 10 coloriages magiques, 28 points à relier et 31 dessins cachés de plus ; 12 dessins à colorier en anglais.',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-10-12',
    changes: [
      'Tous les jeux : plus deux fois la même question dans une partie, même avec les réponses dans un autre ordre, tant que le niveau en propose d’autres.',
      'Les formes autour de moi : plus de gaufre (ronde sur iPhone et iPad, carrée ailleurs) ; quatre nouveaux objets, le disque, le calendrier, le panneau et la carte bancaire.',
    ],
  },
  {
    version: '1.19.2',
    date: '2026-10-12',
    changes: [
      'Code parental, code oublié : un calcul plus dur, puis 5 minutes d’attente avant de choisir le nouveau code. Un enfant qui aurait trouvé le calcul se lasse ; le retour annule tout.',
      'Code parental, erreurs : après chaque série de trois erreurs, l’attente s’allonge (30 secondes, 2 minutes, 10 minutes, puis 30 minutes), jusqu’au bon code.',
      'Sécurité : l’app ne peut plus s’afficher dans le cadre d’un autre site, et le navigateur sait qu’elle ne se sert que du micro (pas de la caméra ni de la position).',
    ],
  },
  {
    version: '1.19.1',
    date: '2026-10-12',
    changes: [
      'Vérifier l’affichage (Réglages → Cet appareil) : « Arrêter » arrête la vérification dès qu’on le touche, aussi sur iPhone et iPad, où le toucher pouvait rester sans effet.',
      'Mon personnage : les lunettes sont sur les yeux. Elles tombaient sur la bouche.',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-10-12',
    changes: [
      'Espace parents : un code parental à 4 chiffres, demandé à chaque entrée et pour donner 10 minutes de jeu en plus. Il se choisit la première fois, après un calcul d’adulte, pour qu’un enfant ne puisse pas le choisir à votre place ; un code trop facile (1234, 0000…) est refusé. Code oublié : le même calcul, puis un nouveau code. Après trois erreurs, il faut attendre 30 secondes. Le code se change dans Réglages → Cet appareil.',
      'Labyrinthes (carré et rond) : au bout d’une impasse, la branche fausse se colore en rouge, avec une croix au bout, et l’app dit « Impasse ! Reviens en arrière. ». Le bon chemin n’est jamais montré.',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-10-11',
    changes: [
      'Fiches à imprimer : plusieurs jeux d’un coup. On coche les jeux, rangés par matière, chacun au niveau de l’enfant (ou à un autre). Un seul document : une feuille d’exercices par jeu, puis les corrigés, à la suite, sur le moins de pages possible. « Imprimer ou PDF » ouvre la fenêtre d’impression, d’où l’on peut aussi enregistrer un PDF (sur iPhone et iPad : le bouton de partage, puis « Enregistrer dans Fichiers »).',
    ],
  },
  {
    version: '1.17.3',
    date: '2026-10-11',
    changes: [
      'Mises à jour : l’app installée sur l’écran d’accueil se met à jour toute seule. À chaque retour dans l’app, elle demande s’il y a une nouvelle version, et se recharge sur « Qui joue ? » ou l’accueil, jamais pendant une partie. Elle ne reprend plus d’anciens fichiers gardés par le téléphone : une app installée pouvait rester des heures sur l’ancienne version. Une app installée avant cette version reçoit la nouvelle, en principe, à sa deuxième ouverture.',
      'Anglais du CM, sur un téléphone en paysage et sur iPad mini en paysage : les réponses en phrases restent dans l’écran. Elles prennent plus de largeur, et l’horloge rapetisse un peu.',
    ],
  },
  {
    version: '1.17.2',
    date: '2026-10-11',
    changes: [
      'Fiches à imprimer : seulement des exercices qui se font sans le son. « Le premier son », « Les rimes », « Frappe les syllabes » et les questions anglaises à écouter ne s’impriment plus : sur le papier, sans la voix, le dessin ne dit pas sûrement le mot. « Calcule en anglais » dit « Lis le calcul en anglais ».',
    ],
  },
  {
    version: '1.17.1',
    date: '2026-10-11',
    changes: [
      'Calcul, avec un texte très grand ou de grandes cibles, sur un petit téléphone (iPhone SE) : « Essaie encore ! », « Bravo ! » et la bonne réponse après deux erreurs restent dans l’écran sous le pavé, et le pavé aussi, même sous un dessin de deux rangées. Les chiffres et les touches gardent leur taille.',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-10-11',
    changes: [
      'Espace parents plus simple à parcourir : chaque écran montre l’essentiel, le détail s’ouvre d’un toucher, et les onglets Suivi, Enfants et Réglages restent en haut de l’écran.',
      'Suivi : la semaine en quatre chiffres, puis une ligne par matière (jeux commencés et acquis), qui se déplie en une ligne par jeu ; le niveau d’un jeu se choisit en le touchant. Pour un enfant de CP, deux écrans de haut au lieu de dix-neuf.',
      'Fiche d’un enfant : le profil, avec « Enregistrer » toujours visible, puis des sections repliées, chacune avec son état en une ligne (temps de jeu, accessibilité, sons vus en classe, ses jeux, effacer ou supprimer).',
      'Accessibilité : des réglages tout prêts (dyslexie, vue basse, daltonisme, motricité, surdité, attention) allument d’un toucher ceux qui vont ensemble ; la lecture facilitée y rejoint les autres réglages.',
      'Réglages : une ligne par rubrique (son et voix, accessibilité, fiches à imprimer, sauvegarde, cet appareil, à propos), chacune sur son propre écran.',
      'Jouer ensemble : de deux à six enfants jouent chacun leur tour sur le même appareil, chacun à son niveau, dans l’ordre où l’on a touché leurs portraits (une dizaine de questions en tout, au moins deux chacun).',
      'Texte très grand ou espacé, sur un petit téléphone : un long titre de jeu se coupe au lieu de sortir de sa carte, et les étoiles des paliers de calcul tiennent dans leur case.',
      'Très grands nombres (CM), sur un téléphone en paysage : les trois réponses écrites en lettres (« huit cent six millions… ») tiennent dans l’écran.',
      'Cherche et trouve : les images du bord restent dans la carte ; sur iPad mini en portrait, l’une d’elles pouvait sortir de l’écran.',
      'Suivi : la lecture à voix haute tient sur une ligne (dernier et meilleur score) ; son détail et son évolution s’ouvrent d’un toucher.',
    ],
  },
  {
    version: '1.16.1',
    date: '2026-10-11',
    changes: [
      '« Qui joue ? » : le son, la voix, la version et le journal des modifications tout en bas de l’écran.',
      'Vérifier l’affichage : un écran mesuré pendant que l’appareil tourne est revu une fois la rotation finie, et le rapport dit dans quel sens chaque problème a été vu.',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-10-10',
    changes: [
      'Deux nouvelles classes, le CM1 et le CM2, avec 19 nouveaux jeux en dix niveaux : la conjugaison, la phrase et ses fonctions, accords et homophones, les mots et la lecture du CM ; les très grands nombres, les décimaux, les fractions, le calcul mental, les opérations, les problèmes, données et hasard, les mesures et la géométrie du CM ; l’histoire, la géographie, vivre en République, les sciences et l’anglais du CM.',
      'Chaque classe a maintenant son programme, d’après les textes officiels en vigueur : seuls les jeux et les niveaux de l’année sont proposés, de la petite section au CM2.',
      'Nouveau jeu « Gauche ou droite ? » (Le monde), de la moyenne section au CE2 : l’image de gauche ou de droite, lire de gauche à droite, sa main gauche, les flèches, le robot qui tourne, la voiture au carrefour, la droite d’une personne de face.',
      'Sauvegarder la progression (Espace parents → Réglages) : prénoms, photos, étoiles, niveaux, réglages et histoires enregistrées dans un fichier, à restaurer dans un autre navigateur, sur un autre appareil ou dans l’app installée, dès le premier lancement.',
      'Vérifier l’affichage sur cet appareil (Espace parents → Réglages) : l’app fait défiler chaque niveau des jeux sur l’écran du téléphone ou de la tablette et signale ce qui dépasse, avec un rapport sans prénom à partager.',
      'Mettre l’icône sur l’écran d’accueil : les étapes suivent le navigateur (Safari et iOS 26, Chrome, Samsung Internet, Firefox, Brave, Edge…), et le bouton « Installer l’app » apparaît même quand le navigateur le propose après l’ouverture.',
      'Emoji en couleur sur les navigateurs qui ne les montrent qu’en noir et blanc (écran des voitures Tesla, Chromium sous Linux).',
      'Pictogrammes plus grands : les images à remettre dans l’ordre (deux fois plus grandes sur téléphone), les groupes d’objets à compter (l’un sous l’autre, chacun sur sa ligne), les suites, les dessins à toucher, les calculs illustrés et les balances.',
      'Cherche et trouve : sur iPhone et iPad, la page ne glisse plus de côté quand une image tournée touche le bord de la carte.',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-10-08',
    changes: [
      'Nouveau jeu « Les émotions » (Le monde) : reconnaître six émotions sur un visage, les nommer, les relier à une situation et à ce que l’on sent dans son corps, petites ou grandes émotions, émotions plus fines (fier, jaloux, déçu…), savoir se calmer et aider un copain.',
      'Nouveau jeu « Cherche et trouve » (Jeux et logique) : retrouver une image parmi beaucoup d’autres, de plus en plus petites, tournées et ressemblantes, un visage, ou celle qui n’est pas comme les autres.',
    ],
  },
  {
    version: '1.14.2',
    date: '2026-10-08',
    changes: [
      'Les fractions : sur un petit téléphone en paysage, la tablette dessinée dans les réponses tient dans son bouton.',
    ],
  },
  {
    version: '1.14.1',
    date: '2026-10-08',
    changes: [
      'Voix d’Estelle pour les nouveautés de la 1.14.0 : lecture à voix haute, correction expliquée, CE2 (imparfait, grands nombres) et petite section.',
      'Points à relier : le point suivant ne s’allume plus à chaque fois, seulement au départ et après une erreur.',
      'iPad mini en paysage : le pavé numérique et l’accueil tiennent dans l’écran, aussi avec le texte agrandi ou les grandes cibles.',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-10-08',
    changes: [
      'Deux nouvelles classes : la petite section (des jeux sans lecture, aux niveaux les plus faciles) et le CE2, avec cinq nouveaux jeux : les grands nombres jusqu’à 10 000, la multiplication (de tête puis posée), la division, périmètres et longueurs, l’imparfait.',
      'Textes déchiffrables (CP) : dans la fiche de l’enfant, les parents cochent les sons déjà vus en classe ; les jeux de lecture n’utilisent alors que des mots lisibles avec ces sons (et les mots-outils choisis).',
      'Nouveau jeu « Lire à voix haute » (CP, CE1, CE2) : l’enfant lit le plus de mots possible en une minute, un adulte touche les mots ratés ; le score (mots lus par minute) et son évolution semaine par semaine sont dans le Suivi.',
      'Corriger en expliquant : après une première erreur en calcul, tables, doubles, comparer, dizaines, monnaie, homophones, accords ou conjugaison, une courte explication dessinée et dite aide à comprendre avant de réessayer.',
      'Démonstration : la première fois qu’un enfant ouvre un jeu au geste pas évident (tracer, relier, entourer, glisser…), une main montre le geste ; le bouton « ? » la remontre.',
      'Fiches à imprimer : depuis l’espace parents, une feuille A4 d’exercices au niveau de l’enfant, avec son corrigé, pour les jours sans écran.',
      'Sous-titres : ce qu’il faut trouver à l’oreille (le mot de la dictée, le mot anglais entendu…) n’est plus écrit dans le bandeau.',
    ],
  },
  {
    version: '1.13.0',
    date: '2026-10-08',
    changes: [
      'Français : nouveaux jeux « Conjugaison » (être, avoir, verbes en -er au présent, futur, passé composé), « Les accords » (pluriel, féminin, le verbe s’accorde, la lettre ajoutée soulignée), « Ponctuation et majuscules » (choisir . ? ou ! d’après l’intonation d’Estelle) et « Les mots » (catégories, contraires, synonymes, familles de mots).',
      'Histoires : nouveau jeu « Dans l’ordre » (remettre 3 à 5 images d’une histoire dans l’ordre, avant, ensuite), et deux niveaux de plus dans les petits textes : « Pourquoi ? » et « Ce que pense le personnage ».',
      'Maths : nouveaux jeux « La droite numérique » (placer et lire un nombre sur une ligne graduée), « Les fractions » (moitié, tiers, quart d’une pizza ou d’une quantité), « Tableaux et graphiques », « Problèmes en schémas » (le schéma en barres avant le calcul), « Le partage » (distribuer au doigt, restes, paquets) et « L’addition posée » (en colonnes, avec la retenue).',
      'Nouvelle rubrique « Sciences » 🔬 : dix jeux, du vivant à la planète. « Le vivant » (corps, cinq sens, cycles de vie, hygiène, sommeil, bien manger), « Le corps humain » (squelette, articulations, organes, dents : toucher la partie sur le dessin), « Les animaux et leur milieu » (classer, qui mange qui, l’hiver des animaux), « La matière » (eau, glace, vapeur, flotter ou couler, aimant, matériaux), « Les mélanges » (dissoudre, filtrer, évaporer, mener une expérience), « L’électricité » (dangers, circuit, interrupteur, conducteurs), « Objets et machines » (roue, levier, poulie, engrenages), « Le ciel et la Terre » (jour et nuit, Lune, planètes, saisons), « La météo » (symboles, thermomètre, s’habiller) et « Prendre soin de la planète » (trier, économiser l’eau et l’énergie).',
      'Le monde : nouveaux jeux « Sécurité et vivre ensemble » (émotions, politesse, traverser la rue, numéros d’urgence 15, 17, 18, 112) et « Se repérer » (devant, derrière, gauche, droite, plan, flèches) ; la rubrique est rangée en sections.',
      'Accessibilité, réglée pour chaque enfant dans l’espace parents : texte plus grand ou plus espacé, fort contraste, grandes cibles, mode calme (sans musique ni décor, animations réduites), sans chrono, syllabes colorées dans les textes à lire (dyslexie), couleurs nommées ou à motifs (daltonisme), sous-titres de tout ce que dit Estelle, niveaux d’écoute facultatifs (surdité) et « toucher plutôt que glisser » (chaque geste glissé ou tracé se fait aussi en touchers).',
      'Accessibilité pour tous : les jeux se jouent aussi au clavier (Tab, Entrée, flèches), dessins et labyrinthes compris, avec un contour de focus bien visible, les dessins sont décrits aux lecteurs d’écran, les contrastes des couleurs sont contrôlés automatiquement, et une déclaration d’accessibilité (RGAA) est jointe.',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-10-08',
    changes: [
      'Chaque jeu a maintenant de 7 à 10 niveaux : près de 120 niveaux nouveaux, ajoutés à la fin de chaque jeu (les niveaux déjà atteints ne changent pas).',
      'Français : recoller les syllabes, sons proches (p/b, f/v…), syllabe de la fin, lettres muettes, mots qui regroupent, qui/où/quand/pourquoi, il/elle/ils/elles, phrases à remettre en ordre, phrase négative, la/là, ce/se, c’est/s’est, pluriel et accords.',
      'Écrire au doigt : nombres à 2 chiffres, syllabes et petits mots attachés. Dictée : lettres muettes et accents. Histoires : le sens des mots, vrai/faux/on ne sait pas. Petits textes documentaires et recettes.',
      'Maths et logique : compléter à 100, un de moins, la moitié, formes de la vie courante, devinettes, ombres tournées, fois 10 et fois 100, durées, « moins dix ». Puzzles de 30 et 36 pièces, coins coupés, rétrécir un dessin.',
      'Nouveau jeu « Le labyrinthe rond » : des anneaux à traverser au doigt jusqu’au trésor du centre (ou du centre vers la sortie), avec des clés à ramasser. Le labyrinthe carré gagne un niveau « Les trois clés ».',
      'Nouveau jeu « La carte du monde » : toucher les continents, les océans, la France, les pays d’Europe et du monde, le pays d’un drapeau, le continent d’un animal, les capitales, et voyager chez le voisin avec la rose des vents.',
      'Trois nouveaux jeux de logique : « Le tableau logique » (trouver le dessin qui manque, jusqu’à trois règles à la fois), « Les balances » (combien pèse l’animal ?) et « Le dessin caché » (picross de 4 × 4 à 8 × 8).',
      'Sudoku plus difficiles : grilles 6 × 6 très dures, puis un vrai sudoku 9 × 9 en trois niveaux, toujours avec une seule solution (les niveaux faciles sont regroupés, le niveau atteint est conservé).',
      'Le monde : les voisins de la France, les océans, lire les couleurs d’un drapeau, le drapeau effacé.',
      'Anglais : thèmes regroupés deux par deux (10 niveaux au lieu de 13, le niveau atteint est conservé), phrases croisées, l’ordre des mots, histoires « Who is…? », politesse, nombres jusqu’à 100, calculs jusqu’à 20, mélanges de couleurs, nouveaux memory, intrus et contraires, questions.',
    ],
  },
  {
    version: '1.11.0',
    date: '2026-10-07',
    changes: [
      'Le son 🎵 et la voix 🗣️ se coupent ou se remettent d’un geste sur chaque écran, même pendant un jeu : deux boutons en haut à droite (sur « Qui joue ? », en bas). Le son regroupe la musique et les petits sons.',
      'Voix remise pendant un jeu : la consigne est redite tout de suite.',
      'En bas de « Qui joue ? », en petit : le numéro de version, le contact et le journal des modifications.',
      '« Qui joue ? » : avec une photo, le prénom n’est plus écrit deux fois (il reste en gros sous la photo).',
      'Nouveau nom : « Lire, compter et s’amuser ! » (titre de la page, nom de l’app et crédits ; l’icône garde « Lire&Compter », plus court).',
    ],
  },
  {
    version: '1.10.1',
    date: '2026-10-07',
    changes: [
      'Préparation du déménagement de l’application vers sa nouvelle adresse : le mode hors ligne ne garde plus jamais une page de redirection à la place de l’application.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-10-07',
    changes: [
      'Accueil : deux boutons à côté des étoiles pour couper ou remettre la musique 🎵 et la voix 🔊, d’un seul geste (les mêmes réglages que dans l’Espace parents). Coupé, le bouton est barré.',
      'Voix coupée : plus aucune voix, même pas les histoires enregistrées par un parent ; l’enfant lit seul. En remettant la voix, Estelle dit bonjour.',
      'Un prénom très long se termine par « … » dans le bouton du joueur, en haut de l’accueil (il reste écrit en entier dans « Bonjour … ! »).',
    ],
  },
  {
    version: '1.9.1',
    date: '2026-10-07',
    changes: [
      'Mots dits seuls mieux prononcés : chaque mot a été réécouté son par son, et refait s’il était mal dit (« souris » sans le « s » final, « chat » sans le « t », « singe » qui ne sonne plus comme l’anglais « sing »…) : près de 1 000 mots refaits.',
      'Seuls les sons corrigés sont téléchargés à nouveau : un petit paquet, pas toute la voix.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-10-06',
    changes: [
      'Une seule voix, celle d’Estelle, partout : en anglais aussi, et plus jamais la voix de l’appareil au milieu d’une consigne (sauf pour un prénom rare, ou un son pas encore téléchargé).',
      'Chaque phrase est dite d’un seul tenant, et les phrases d’une consigne s’enchaînent sans trou, avec une petite pause naturelle entre elles.',
      'Voix plus égale : même volume d’un son à l’autre, même hauteur (les exclamations ne montent plus dans les aigus), et des mots moins ralentis.',
      'Chaque son est vérifié par une reconnaissance vocale (la diction doit être claire), et refait s’il le faut.',
      'Consignes réécrites en phrases entières (écrire les lettres, chemins de lettres, calendrier, rimes…).',
      'Premier lancement : la voix se télécharge bien plus vite (une quinzaine de paquets au lieu de milliers de petits fichiers), avec une barre en haut de l’écran qui montre l’avancement.',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-10-06',
    changes: [
      'La voix naturelle arrive vraiment : environ 7 400 sons enregistrés avec la voix d’Estelle (consignes, félicitations, histoires, nombres de 0 à 1000, prénoms courants). Ils se téléchargent en arrière-plan, puis marchent sans Internet.',
      'Les pauses trop longues de la voix sont raccourcies.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-10-04',
    changes: [
      'Voix naturelle : les consignes, les histoires et les félicitations sont dites par une voix enregistrée bien plus naturelle (Estelle, et Alba pour l’anglais). Elle marche aussi sans Internet, une fois les sons téléchargés (automatiquement, en arrière-plan).',
      'Les phrases rares et les prénoms peu courants restent dits par la voix de l’appareil. Réglages → « Voix naturelle » pour revenir à la voix de l’appareil.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-10-03',
    changes: [
      'Nouveaux jeux : « Écris au doigt » (traits, chiffres, capitales, lettres attachées, puis son prénom), « La dictée de mots », « Règle l’horloge » et « Défi chrono des tables ».',
      'Jouer à deux : deux enfants jouent chacun leur tour sur le même appareil, chacun à son niveau.',
      'Vos voix pour les histoires : un parent enregistre une histoire (Espace parents → Réglages), et l’enfant l’entend avec sa voix pendant que les phrases s’allument. Les enregistrements restent sur l’appareil.',
      'Histoires et petits textes de saison (Halloween, Noël, hiver, printemps, été, automne) : ils reviennent plus souvent pendant leur saison.',
      'Espace parents : choisir les jeux de chaque enfant (masquer une rubrique ou un jeu, en conseiller jusqu’à 3 en haut de son accueil).',
      '« Qui joue ? » explique comment ajouter l’icône sur l’écran d’accueil.',
      'Les prénoms peuvent faire jusqu’à 30 caractères.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-03',
    changes: [
      'Nouveaux jeux : le puzzle (de 4 à 25 pièces), le memory (de 2 à 10 paires, chiffres et quantités), le coloriage magique (la couleur dépend du nombre ou du calcul) et les points à relier au doigt (un dessin apparaît).',
      'Les drapeaux : 46 pays dessinés, les reconnaître, les drapeaux qui se ressemblent, les continents, compléter un drapeau.',
      'Anglais : 8 nouveaux jeux pour les nombres jusqu’à 100, calculer en anglais, mélanger les couleurs, colorier en lisant les couleurs, le memory, l’intrus, les contraires et les petites phrases.',
      'Trois niveaux de plus dans chaque jeu, de plus en plus difficiles.',
      'Rubriques « Jeux et logique » et « Anglais » rangées en sections.',
      'Mon personnage : tous les tee-shirts et accessoires sont disponibles tout de suite, sans attendre les étoiles.',
      'Mode avion vérifié : tous les jeux s’ouvrent sans réseau ; hors connexion, la voix passe sur une voix installée sur l’appareil.',
      'Sécurité renforcée : la page n’accepte que ses propres fichiers.',
    ],
  },
  {
    version: '1.5.1',
    date: '2026-10-03',
    changes: [
      'Correction : l’écran « Mon personnage » affichait un message incompréhensible ([object PointerEvent]).',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-10-03',
    changes: [
      'Nouvel accueil en rubriques : Lire et écrire, Histoires, Nombres et calcul, Jeux de logique, Temps et mesures, Le monde, Anglais.',
      'Histoires lues en karaoké : chaque mot s’allume quand il est lu, puis une question.',
      'Monnaie (compter, payer le bon prix, rendre la monnaie), mesures (règle, balance, unités) et calendrier.',
      'Géométrie : reproduire un dessin sur quadrillage, les pièces du carré (tangram).',
      'Anglais parlé : saluer, petites conversations avec le prénom de l’enfant, comptines.',
      'Je révise : les jeux ratés reviennent, puis de plus en plus espacés (1, 3 et 7 jours).',
      'Objectif du jour et temps maximum par enfant, avec une pause douce.',
      'Habiller son personnage avec les étoiles gagnées ; jeux bonus (bulles, puzzle, coloriage) après une bonne partie.',
      'Lecture facilitée (dyslexie), décors de saison et musique douce (à activer).',
      'Relier des couleurs : la paire reliée prend sa propre couleur.',
      'Une seule voix pour toute l’app, réglable ; contact pour les remarques dans « À propos ».',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-10-03',
    changes: [
      'Défi du jour : 5 questions de jeux variés, une étoile bonus et une série de jours 🔥.',
      'Nouvelle matière « Le monde » : les animaux (où ils vivent, leurs bébés, ce qu’ils mangent), le temps qui passe (saisons, moments de la journée, jours, mois), les pays et les continents.',
      'Logique : la symétrie sur quadrillage et « Compte les cubes » (empilements en 3D, avec des cubes cachés).',
      'Téléphone en paysage : le dessin à gauche, la consigne et les réponses à droite.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-10-03',
    changes: [
      'Premier lancement : chaque famille crée ses profils (prénom, personnage fille ou garçon, classe, photo).',
      'Le prénom est écrit sur le tee-shirt du personnage et sert à féliciter l’enfant dans les jeux.',
      'Partager l’app : un lien à envoyer à d’autres familles ; chaque appareil garde ses propres enfants.',
      'Espace parents réorganisé : un seul bouton « Parents », trois onglets (Suivi, Enfants, Réglages).',
      'Ajouter, renommer ou supprimer un enfant (jusqu’à 6 profils).',
      'Nouvelle icône, sans prénom.',
      'Vérifiée aussi sur les principaux téléphones et tablettes Android (Chrome).',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-10-03',
    changes: [
      'Labyrinthes de 4 × 4 à 9 × 9 cases, chemins des nombres (de 1 en 1, de 2 en 2, de 5 en 5, de 10 en 10, à rebours) et des lettres.',
      'Fais des patates : entourer au doigt des paquets de 2, de 5 ou de 10, puis compter le tout.',
      'Les calculs à trous : glisser les nombres dans les cases, chaque calcul juste devient vert (6 niveaux).',
      'Relie les calculs : tracer un trait au doigt jusqu’au résultat ; la paire juste devient verte puis disparaît.',
      'Sudoku pour enfants : 4 × 4 avec des images, puis avec des chiffres, jusqu’au 6 × 6.',
      'Le panier : listes de courses avec plusieurs fruits (6 bananes, 3 pommes et 2 fraises).',
      'Nouveaux jeux de maths : relie les quantités, range dans l’ordre, petits problèmes avec le prénom de l’enfant, doubles et moitiés, l’heure, l’intrus, les ombres.',
      'Petits textes à lire, avec des questions de compréhension.',
      'Anglais : relie en anglais, compte en anglais, « Where is the cat? », épelle en anglais, et deux thèmes (émotions, famille).',
      'Chaque jeu permet de choisir directement son niveau.',
      'Consigne complète à la première question, puis une consigne courte pour ne pas répéter.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-10-03',
    changes: [
      'Menu Réglages : photo de chaque enfant (photothèque ou appareil photo), enregistrée automatiquement.',
      'Voix plus naturelles : choix automatique des voix « Premium » ou « améliorées », voix réglable pour chaque personnage.',
      'Fonctionne sur tous les iPad, en portrait comme en paysage.',
      'Version, journal des modifications et crédits dans les Réglages.',
      'Correction : le mot « null » ne s’affiche plus après une bonne réponse.',
      'Accueil plus simple, sans les deux portraits.',
      'Pendant le jeu, seul l’enfant qui joue apparaît, avec sa photo ou son dessin et sa voix.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-10-03',
    changes: [
      'Un profil par enfant, programme de la moyenne section au CE1.',
      '24 jeux de français, maths et anglais, dont 4 séries de dénombrement.',
      'Calcul en 36 paliers : pavé numérique, « Relie » et « Complète ».',
      'Espace parents : suivi de la semaine, compétences, erreurs fréquentes.',
      'Fonctionne sans Internet une fois installée.',
    ],
  },
];
