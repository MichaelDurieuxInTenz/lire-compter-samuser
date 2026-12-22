// À importer dans un test qui tire des questions en passant par l'app (programs.js, picks.js, fiches.js) :
// l'app ne charge le contenu d'un jeu que lorsqu'on y joue (app/js/jeux.js).
import { chargerJeux } from '../app/js/jeux.js';

await chargerJeux();
