# D'où viennent les données des jeux, et comment les vérifier

Trois niveaux de confiance :

- **Recalculé** : un test refait le calcul, sans se servir du code du jeu.
- **Comparé** : un test compare la donnée à une source extérieure et reconnue. Si l'une des deux change, le test échoue.
- **À relire** : écrit à la main, relu, mais aucun test ne peut dire si c'est vrai. À faire relire par un adulte,
  si possible un enseignant, avant une diffusion large.

| Données | Niveau | Source | Où |
| --- | --- | --- | --- |
| Calculs, tables, opérations posées, mesures, monnaie, fractions, horloge | Recalculé | Arithmétique | `tests/contenu-maths.test.js`, `tests/operations.test.js`, `tests/cm.test.js` |
| Sudokus, labyrinthes, picross, tableaux logiques : une seule solution | Recalculé | Résolution complète | `tests/sudoku-difficile.test.js`, `tests/logique-plus.test.js` |
| Conjugaisons du CP au CM2 | Comparé | Lefff, lexique des formes du français (Inria) | `tests/sources.test.js` |
| Capitales, continents, voisins et noms des pays | Comparé | world-countries (données ouvertes) | `tests/sources.test.js` |
| Dessin des drapeaux | À relire | Sites officiels des pays, Wikipédia | `app/js/games/drapeaux.js` |
| Contours de la carte | À relire | Volontairement simplifiés | `app/js/data/carte-data.js` |
| Syllabes, sons, lettres muettes | À relire | Lexique 3 (lexique.org), Manulex | `app/js/syllabes.js`, `app/js/graphemes.js` |
| Genres, pluriels, homophones, synonymes | À relire | Dictionnaire de l'Académie, Morphalou (ATILF) | `app/js/games/grammaire.js`, `vocabulaire.js` |
| Dates d'histoire | À relire | Programmes de cycle 3, BnF, Archives nationales | `app/js/games/cm-monde.js` |
| République et institutions | À relire | vie-publique.fr, elysee.fr | `app/js/games/cm-monde.js` |
| Planètes, Lune, saisons | À relire | Observatoire de Paris, NASA | `app/js/games/ciel.js` |
| Durée de vie des déchets, tri | À relire | ADEME (ordres de grandeur, les sources varient) | `app/js/games/planete.js` |
| Corps humain, dents, besoins | À relire | Santé publique France, manuels | `app/js/games/corps.js` |
| Repères de lecture à voix haute (mots par minute) | À relire | Eduscol, évaluations nationales | `app/js/games/fluence.js` |
| Programmes de chaque classe | À relire | Bulletin officiel de l'Éducation nationale | `app/js/programs.js` |

## Ce qui peut changer dans le temps

À revoir une fois par an : programmes scolaires (BO), consignes de tri, nombre de pays de l'Union européenne,
institutions, repères de fluence.

## Ajouter une donnée

1. Si elle se calcule, écrire un test qui la recalcule autrement que le jeu.
2. Si une source ouverte existe, l'ajouter à `tests/sources.test.js`.
3. Sinon, l'inscrire ici avec sa source, dans « À relire ».
