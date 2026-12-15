# Lire, compter et s’amuser !

Web app iPhone et iPad (PWA) de jeux éducatifs, conçue pour Eva-Rose (CP/CE1) et Matteo (MS/GS) et partageable :
chaque famille crée ses profils au premier lancement (prénom, personnage, classe, photo), stockés sur l'appareil.
Aucun prénom en dur dans les jeux : utiliser le prénom du profil (`me().name`, 4e argument de `generate`).
Interface et commentaires en français.

- Pas de build : `app/` est servi tel quel (modules ES). Pas de dépendance à l'exécution.
- Publication : Cloudflare Pages publie `app/` à chaque fusion sur `master`, à l'adresse https://fun.ermdx.app
  (plus de GitHub Pages).
- Un jeu = un objet `{ id, domain, section, title, icon, skill, levels, generate(level, rng, index) }`.
  `generate` renvoie des données pures (pas de DOM) ; `interaction` vaut `undefined` (choix multiple),
  `keypad`, `match`, `fill` ou `build`. Le rendu est dans `render.js` et `main.js`.
- Programme par classe dans `programs.js` : `[idDuJeu, niveauMin, niveauMax]`.
- Tout nouveau fichier dans `app/` doit être ajouté à `PRECACHE` dans `app/sw.js` (un test le vérifie)
  et `VERSION` doit être incrémentée à chaque mise en production.
- Nouvelle version : mettre à jour `version` dans `package.json` et `APP.version` dans `app/js/config.js`,
  et ajouter une entrée en tête de `CHANGELOG` dans ce même fichier (les tests vérifient la cohérence).
- Vérifier avant de pousser : `npm test` puis `npm run test:e2e` (mise en page sur 14 iPhone (dont 3 en paysage), 12 iPad, 8 Android
  et 3 grands écrans (voiture, ordinateur 1080p, portable), portrait et paysage).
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
  Les sons ne sont pas dans `PRECACHE` (cache des voix séparé, téléchargé en arrière-plan).
  Après avoir ajouté ou changé des phrases : `node scripts/voix/phrases.mjs`, pousser (le workflow « Voix
  naturelle » fabrique et contrôle les sons sur GitHub : hauteur, débit, diction vérifiée par Whisper,
  prononciation phonème par phonème par `phonemes.py`), puis
  `bash scripts/voix/recuperer.sh` et committer `app/voix/`. Vérifier écran par écran : `node scripts/voix/rapport.mjs`.
  Changer toute la voix (nouveau modèle, comme pocket-tts 4 pour la 1.23.0) : `NOUVELLE_VOIX: '1'` dans
  `voix.yml`, relancer le workflow jusqu'à ce qu'il ne reste rien, `bash scripts/voix/recuperer.sh --nouvelle-voix`,
  remettre `'0'`, et renommer le cache des voix (`VOICE_CACHE` dans `sw.js` et `main.js`).
  Pour mettre à jour ce que dit l'app hors des jeux : `SPEECH_LOG=scripts/voix/parole-e2e.json PARTS=scenario npm run test:e2e`.

L'affiche foot, longtemps dans `affiche/`, vit désormais dans son propre dépôt (`affiche-foot`). Sa dernière
version dans ce dépôt est conservée dans la branche `archive/affiche-avant-separation`.
