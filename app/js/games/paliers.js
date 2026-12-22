// Les paliers du calcul (« +5 », « −10 », « ±100 »…) : dans leur propre fichier, car l'accueil en a besoin
// sans avoir à charger les jeux de maths.

export const CALC_PALIERS = [5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100]
  .flatMap((max) => ['+', '−', '±'].map((op) => ({ id: `${op}${max}`, op, max })));
