// Les données des jeux comparées à des sources extérieures, reconnues et indépendantes de l'app :
//  - conjugaisons : Lefff, lexique des formes du français (Inria), par le paquet french-verbs-lefff ;
//  - pays (capitale, continent, voisins, nom en français) : world-countries (données ouvertes, ODbL).
// Ce sont des dépendances des tests seulement : rien n'en est publié avec l'app. Voir docs/sources-des-donnees.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { COUNTRIES } from '../app/js/data/carte-data.js';
import { imparfait } from '../app/js/games/ce2.js';
import { AVEC_ETRE, conjuguer, participe } from '../app/js/games/cm-conjugaison.js';
import { FLAGS } from '../app/js/games/drapeaux.js';
import { conjugate } from '../app/js/games/grammaire.js';

const require = createRequire(import.meta.url);
const LEFFF = require('french-verbs-lefff/dist/conjugations.json');
const PAYS = new Map(require('world-countries').map((p) => [p.cca2.toLowerCase(), p]));
const code = (jeu) => readFileSync(new URL(`../app/js/games/${jeu}.js`, import.meta.url), 'utf8');

/** Les verbes écrits à l'infinitif dans le code d'un jeu (« 'manger' ») et que le jeu sait conjuguer. */
function verbesDe(jeu, conjugue) {
  const mots = new Set([...code(jeu).matchAll(/['"]([a-zéèêâîôûç]+(?:er|ir|re|oir))['"]/g)].map((m) => m[1]).filter((v) => LEFFF[v]));
  for (const [, v] of code(jeu).matchAll(/(?:^|[\s{,])([a-zéèêâîôûç]+(?:er|ir|re|oir)):/gm)) if (LEFFF[v]) mots.add(v);
  return [...mots].filter((v) => { try { return Boolean(conjugue(v)); } catch { return false; } });
}

// « je peux » et « je puis » sont justes ; Lefff ne donne que la seconde
const VARIANTES = { peux: 'puis' };

function comparer(verbes, temps, forme) {
  const ecarts = [];
  let formes = 0;
  for (const verbe of verbes) {
    for (const [nom, cle] of Object.entries(temps)) {
      for (let personne = 0; personne < 6; personne++) {
        let ici;
        try { ici = forme(verbe, nom, personne); } catch { continue; } // un temps que ce jeu ne demande pas pour ce verbe
        const la = LEFFF[verbe][cle]?.[personne];
        formes++;
        if (ici !== la && VARIANTES[ici] !== la) ecarts.push(`${verbe}, ${nom}, personne ${personne + 1} : « ${ici} » ici, « ${la} » dans Lefff`);
      }
    }
  }
  assert.deepEqual(ecarts, []);
  return formes;
}

test('conjugaisons du CM : chaque forme est celle de Lefff (présent, futur, imparfait, passé simple)', () => {
  const verbes = verbesDe('cm-conjugaison', (v) => conjuguer(v, 'present', 0) && conjuguer(v, 'futur', 0));
  assert.ok(verbes.length > 40, `${verbes.length} verbes`);
  assert.ok(comparer(verbes, { present: 'P', futur: 'F', imparfait: 'I', simple: 'J' }, conjuguer) > 900);
  for (const v of verbes) assert.equal(participe(v), LEFFF[v].K[0], `participe passé de ${v}`);
  // les verbes conjugués avec être, dans l'app comme dans les grammaires (les autres du jeu prennent avoir)
  const etre = new Set(['aller', 'arriver', 'décéder', 'devenir', 'entrer', 'monter', 'mourir', 'naître', 'partir', 'passer', 'rentrer', 'rester', 'retourner', 'revenir', 'sortir', 'tomber', 'venir']);
  for (const v of verbes) assert.equal(AVEC_ETRE.has(v), etre.has(v), `auxiliaire de ${v}`);
});

test('conjugaisons du CP au CE2 : chaque forme est celle de Lefff', () => {
  const verbes = verbesDe('grammaire', (v) => conjugate(v, 'present', 0));
  assert.ok(verbes.length > 15, `${verbes.length} verbes`);
  assert.ok(comparer(verbes, { present: 'P', futur: 'F' }, conjugate) > 180);
  const ce2 = verbesDe('ce2', (v) => imparfait(v, 0));
  assert.ok(ce2.length > 10, `${ce2.length} verbes à l’imparfait`);
  comparer(ce2, { imparfait: 'I' }, (v, _, personne) => imparfait(v, personne));
});

// le nom français des capitales que la source écrit en anglais
const EN_FRANCAIS = {
  Lisbon: 'Lisbonne', London: 'Londres', Brussels: 'Bruxelles', Bern: 'Berne', Vienna: 'Vienne', Warsaw: 'Varsovie', Copenhagen: 'Copenhague',
  Athens: 'Athènes', Moscow: 'Moscou', 'Washington D.C.': 'Washington', 'Mexico City': 'Mexico', Beijing: 'Pékin', Cairo: 'Le Caire', Rome: 'Rome',
};
const CONTINENT = { europe: ['Europe'], afrique: ['Africa'], asie: ['Asia'], oceanie: ['Oceania'], 'amerique-nord': ['Americas'], 'amerique-sud': ['Americas'] };

test('carte du monde : capitale, continent et voisins de chaque pays, comme dans la source', () => {
  for (const [id, pays] of Object.entries(COUNTRIES)) {
    const source = PAYS.get(id);
    assert.ok(source, id);
    assert.ok(source.capital.map((c) => EN_FRANCAIS[c] || c).includes(pays.capital[0]), `${pays.label} : ${pays.capital[0]} ici, ${source.capital} dans la source`);
    assert.ok(CONTINENT[pays.continent].includes(source.region), `${pays.label} : ${pays.continent}, ${source.region}`);
    const frontieres = new Set(source.borders);
    for (const voisin of pays.neighbours) assert.ok(frontieres.has(PAYS.get(voisin).cca3), `${pays.label} et ${COUNTRIES[voisin].label} se touchent-ils ?`);
    // un voisin dessiné sur la carte n'est pas oublié
    for (const autre of Object.keys(COUNTRIES)) {
      if (frontieres.has(PAYS.get(autre).cca3)) assert.ok(pays.neighbours.includes(autre) || pays.others, `${pays.label} : ${COUNTRIES[autre].label} est aussi un voisin`);
    }
  }
});

test('drapeaux : chaque pays a son nom français et son continent, comme dans la source', () => {
  const continents = { Europe: 'Europe', Africa: 'Afrique', Asia: 'Asie', Americas: 'Amérique', Oceania: 'Océanie' };
  for (const [id, pays] of Object.entries(FLAGS)) {
    const source = PAYS.get(id);
    assert.ok(source, id);
    assert.equal(pays.continent, continents[source.region], pays.label);
    const autres = { Nigeria: 'Nigéria' }; // les deux s'écrivent
    assert.equal(autres[pays.label] || pays.label, source.translations.fra.common.replace('\'', '’'), id);
  }
});

test('capitales et voisins demandés au CM et au CE1, comme dans la source', () => {
  const parNom = new Map([...PAYS.values()].map((p) => [p.translations.fra.common, p]));
  const questions = [...code('cm-monde').matchAll(/Quelle est la capitale (?:de la |de l’|du |des )([^?]+) \?', answer: '([^']+)'/g)];
  assert.ok(questions.length >= 10);
  for (const [, nom, capitale] of questions) {
    const source = parNom.get(nom);
    if (nom === 'France' || source) assert.ok(source.capital.map((c) => EN_FRANCAIS[c] || c).includes(capitale), `${nom} : ${capitale}`);
    else assert.fail(`pays inconnu de la source : ${nom}`);
  }
  const bloc = code('monde');
  const voisins = [...bloc.match(/const FRANCE_NEIGHBOURS = \[([\s\S]*?)\];/)[1].matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  const autres = [...bloc.match(/const NOT_NEIGHBOURS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const deLaFrance = new Set(parNom.get('France').borders);
  assert.deepEqual(voisins.filter((n) => !deLaFrance.has(parNom.get(n).cca3)), []);
  assert.equal(voisins.length, deLaFrance.size, 'les huit voisins de la France');
  assert.deepEqual(autres.filter((n) => deLaFrance.has(parNom.get(n).cca3)), []);
});
