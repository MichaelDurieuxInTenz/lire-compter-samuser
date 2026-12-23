# Lire, compter et s’amuser !

Web app iPhone et iPad (PWA) de jeux éducatifs, de la petite section au CM2, à partager entre familles :
chaque famille crée ses profils au premier lancement (prénom, personnage, classe, photo), stockés sur l'appareil.
Aucun prénom en dur dans les jeux : utiliser le prénom du profil (`me().name`, 4e argument de `generate`).
Interface et commentaires en français.

- Pas de build : `app/` est servi tel quel (modules ES). Pas de dépendance à l'exécution.
- Architecture : `main.js` ne fait que démarrer. `etat.js` (données), `ecran.js`, `barre.js`, `navigation.js`
  (affichage, retour), `ecrans/` (profils, accueil, rubriques, duo, récompenses), `partie/` (déroulement d'un jeu),
  `zones/` (façons de répondre), `parents/` (espace parents), `games/` (les jeux). Un fichier par rôle, pas de fourre-tout.
- Chargement : le premier écran ne charge ni jeu, ni espace parents, ni outil ; `toutPreparer` (`partie/lancer.js`) charge
  ensuite tout en arrière-plan, pour ne jamais attendre pendant qu'on joue. Depuis `ecrans/`, passer par
  `partie/lancer.js` (`startSession`, `parentGate`…), jamais par un import direct. L'app lit la fiche des jeux dans
  `jeux.js` / `catalogue.js` ; `games/index.js` (tous les jeux) ne sert qu'aux scripts et aux tests.
- Jamais de page vide : `secours.js` (script à part, sans import) recharge la page si un fichier du démarrage n'arrive
  pas, puis affiche un message ; le service worker lit chaque fichier en entier avant de le donner (`ONLY=secours`).
- Jamais deux versions mélangées : le service worker n'installe une version que si chaque fichier a la bonne empreinte
  (`ONLY=mise-a-jour`). Ne donc activer chez Cloudflare aucune option qui modifie les fichiers (minification, Rocket Loader…).
- `npm run preparer` après tout changement dans `app/` : il écrit `catalogue.js`, les `modulepreload` de `index.html`,
  et dans `sw.js` la liste des fichiers, leurs empreintes et `VERSION`. Ne rien y changer à la main (les tests vérifient).
- Publication : une fusion sur `master` lance la série complète de tests (`production.yml`) ; si tout passe, la branche
  `production` avance et Cloudflare Pages la publie (https://fun.ermdx.app). Ne jamais pousser sur `production`.
  La série complète (environ 420 minutes de machine) ne se paie qu'une fois : lancée avant la fusion (`ci.yml`, « complet »)
  sur une branche à jour avec `master`, elle n'est pas refaite après, si le contenu est identique (`scripts/deja-teste.sh`).
- Navigation : chaque écran a son bouton Retour en haut à gauche (`topBar({ onBack })` ou `cornerActions`), marqué
  `data-retour` ; le bouton Retour du navigateur et le geste d'Android font la même chose (`navigation.js`).
  Dans l'app installée sur iPhone, glisser depuis le bord gauche aussi (`geste-retour.js`, `ONLY=geste`).
- Espace parents : code parental, ou Face ID / Touch ID sur iPhone et iPad (`biometrie.js`, `ONLY=biometrie`), au choix du parent ;
  le code reste toujours valable, et l'identifiant de la clé n'entre jamais dans une sauvegarde.
- Vie privée : toute donnée nouvelle, gardée ou envoyée, se décrit dans `parents/vie-privee.js` (et la date
  `APP.viePrivee`), et s'efface avec « Tout effacer » (`effacement.js`). Rien ne part de l'appareil.
- Styles : `css/`, un fichier par sujet, chargés dans l'ordre de `index.html` (l'ordre compte). Couleurs et arrondis
  communs : variables de `css/socle.css` ; en réutiliser une avant d'en inventer une.
- Données des jeux : `docs/sources-des-donnees.md` dit ce qui est vérifié et comment (`tests/sources.test.js`).
- Un jeu = un objet `{ id, domain, section, title, icon, skill, levels, generate(level, rng, index) }`.
  `generate` renvoie des données pures (pas de DOM) ; `interaction` vaut `undefined` (choix multiple),
  `keypad`, `match`, `fill` ou `build`. Le rendu est dans `render.js` et `main.js`.
- Programme par classe dans `programs.js` : `[idDuJeu, niveauMin, niveauMax]`.
- Nouvelle version : mettre à jour `version` dans `package.json` et `APP.version` dans `app/js/config.js`,
  et ajouter une entrée en tête de `CHANGELOG` dans ce même fichier (les tests vérifient la cohérence).
- Vérifier avant de pousser : `npm test` (ESLint, puis tests unitaires) puis `npm run test:e2e` (mise en page sur 14 iPhone (dont 3 en paysage),
  l'iPhone Duo (5 tailles), 12 iPad, 8 Android et 5 grands écrans (voitures, ordinateur 1080p, portable), portrait et paysage).
  Un écran en paysage de 640 points de haut ou moins a la mise en page du téléphone couché (`max-height: 640px`).
- Couleurs : texte courant ≥ 4,5:1, gros texte (24 px, ou 18,66 px en gras) ≥ 3:1, bords des champs et
  contour de focus ≥ 3:1 ; texte blanc sur une couleur de rubrique ≥ 4,5:1. Jamais d'information portée par
  la couleur seule. Contrôlé par `PARTS=a11y npm run test:e2e` (contrastes, axe-core, clavier).
- Accessibilité : profil de chaque enfant dans `a11y.js` (classes `a11y-…` sur `<body>`, `a11y(child).clé`
  dans le code) ; une consigne qui dit de glisser ou de tracer doit avoir sa version « touche… »
  (`TAP_WORDING` dans `a11y-jeux.js`) ; une question qui ne se joue qu'à l'oreille porte `listenOnly: true`.
- Voix naturelle : une seule voix, « Estelle » (Pocket TTS de Kyutai), en français et en anglais, enregistrée à
  l'avance dans `app/voix/` (`manifest.json`, `fr/*.mp3`, `en/*.mp3`) et jouée par `speech.js`. Chaque énoncé est
  dit phrase par phrase, chaque phrase d'un seul son ; une phrase absente est dite par propositions, autour du
  prénom, des nombres, puis mot à mot (`voix-cles.js`, `planLecture`), jamais par une autre voix. Les sons d'une
  consigne sont mis bout à bout (MP3 sans en-tête, 32 kbit/s, débit constant) et joués d'un trait.
  Écrire les consignes en phrases entières : pas `['Écris la lettre', lettre, '!']` mais `` `Écris la lettre ${nom}.` ``
  (un mot à écouter seul reste à part : `['Touche le mot :', mot]`).
  Les sons ont leur propre cache, par paquets entiers, découpés par `sw.js` au moment de jouer. Ne jamais garder des
  milliers de fichiers sur l'appareil : Safari les relit tous avant d'afficher l'app (écran blanc, 1.27.0), ce que Chrome
  ne montre pas (`npm run test:webkit`, moteur de Safari sous Linux). L'app
  télécharge tout dès le premier lancement, les paquets les plus utiles aux classes des enfants d'abord (`app/voix/classes.json`, écrit par `scripts/voix/classes.mjs` ; `voix-telechargement.js`).
  Après avoir ajouté ou changé des phrases : `node scripts/voix/phrases.mjs`, pousser (le workflow « Voix
  naturelle » fabrique et contrôle les sons sur GitHub : hauteur, débit, diction vérifiée par Whisper,
  prononciation phonème par phonème par `phonemes.py`), puis
  `bash scripts/voix/recuperer.sh` et committer `app/voix/`. Vérifier écran par écran : `node scripts/voix/rapport.mjs`.
  Changer toute la voix (nouveau modèle, comme pocket-tts 4 pour la 1.23.0) : `NOUVELLE_VOIX: '1'` dans
  `voix.yml`, relancer le workflow jusqu'à ce qu'il ne reste rien, `bash scripts/voix/recuperer.sh --nouvelle-voix`,
  remettre `'0'`, et renommer le cache des voix (`VOICE_CACHE` dans `sw.js` et `voix-telechargement.js`).
  Pour mettre à jour ce que dit l'app hors des jeux : `SPEECH_LOG=scripts/voix/parole-e2e.json PARTS=scenario npm run test:e2e`.

L'affiche foot, longtemps dans `affiche/`, vit désormais dans son propre dépôt (`affiche-foot`). Sa dernière
version dans ce dépôt est conservée dans la branche `archive/affiche-avant-separation`.
