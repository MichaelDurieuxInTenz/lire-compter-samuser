import test from 'node:test';
import assert from 'node:assert/strict';
import { creerNavigation } from '../app/js/navigation.js';

/** Un faux navigateur : l'historique se déplace plus tard (attendre), comme le vrai. */
function navigateur(etats = [null]) {
  const file = [];
  const nav = {
    pile: etats, i: etats.length - 1, parti: false,
    get state() { return this.pile[this.i]; },
    pushState(state) { this.pile = [...this.pile.slice(0, this.i + 1), state]; this.i += 1; },
    go(n) { file.push(n); },
    attendre() {
      while (file.length) {
        const n = file.shift();
        if (this.i + n < 0) { this.parti = true; return; }
        if (this.i + n >= this.pile.length) continue;
        this.i += n;
        this.popstate();
      }
    },
    appuyer(n = -1) { this.go(n); this.attendre(); },
  };
  return nav;
}

/** Une petite app : profils → accueil → rubrique → jeu, chacun avec son bouton de retour. */
function app(etats) {
  const histoire = navigateur(etats);
  const parent = { accueil: 'profils', rubrique: 'accueil', jeu: 'rubrique', parents: 'accueil' };
  const etat = { ecran: '', fenetre: false, refuse: false };
  const nav = creerNavigation({
    histoire,
    retour: () => fleche(),
    fermer: () => { const ouverte = etat.fenetre; etat.fenetre = false; return ouverte; },
  });
  const aller = (ecran) => { etat.ecran = ecran; nav.affiche(ecran, { profils: 0, accueil: 1 }[ecran]); };
  const fleche = () => nav.reculer(() => { if (!etat.refuse && parent[etat.ecran]) aller(parent[etat.ecran]); });
  histoire.popstate = () => nav.historiqueBouge();
  return { histoire, etat, aller, fleche };
}

test('navigation : le Retour du navigateur suit la flèche de l’écran, puis quitte l’app', () => {
  const { histoire, etat, aller } = app();
  for (const ecran of ['profils', 'accueil', 'rubrique', 'jeu', 'jeu', 'jeu']) aller(ecran); // trois questions : un seul écran
  assert.equal(histoire.state.etape, 3);
  for (const attendu of ['rubrique', 'accueil', 'profils']) {
    histoire.appuyer();
    assert.equal(etat.ecran, attendu);
  }
  histoire.appuyer();
  assert.ok(histoire.parti, 'depuis « Qui joue ? », Retour quitte l’app');
});

test('navigation : la flèche de l’app et l’historique restent d’accord, sans appui pour rien', () => {
  const { histoire, etat, aller, fleche } = app();
  for (const ecran of ['profils', 'accueil', 'rubrique', 'jeu']) aller(ecran);
  fleche();
  histoire.attendre();
  assert.deepEqual([etat.ecran, histoire.state.etape], ['rubrique', 2]);
  aller('jeu');
  aller('accueil'); // un bouton « Accueil » qui saute plusieurs étapes
  histoire.attendre();
  assert.deepEqual([etat.ecran, histoire.state.etape], ['accueil', 1]);
  histoire.appuyer();
  assert.equal(etat.ecran, 'profils');
});

test('navigation : deux écrans affichés avant que l’historique ait bougé', () => {
  const { histoire, etat, aller, fleche } = app();
  for (const ecran of ['profils', 'accueil', 'rubrique', 'jeu']) aller(ecran);
  fleche();
  aller('jeu');
  aller('parents');
  histoire.attendre();
  assert.equal(etat.ecran, 'parents');
  assert.equal(histoire.state.etape, 4);
  histoire.appuyer();
  assert.equal(etat.ecran, 'accueil');
});

test('navigation : une fenêtre ouverte se ferme, un retour refusé ne bouge rien, « Suivant » non plus', () => {
  const { histoire, etat, aller } = app();
  for (const ecran of ['profils', 'accueil', 'jeu']) aller(ecran);
  etat.fenetre = true;
  histoire.appuyer();
  assert.deepEqual([etat.ecran, etat.fenetre, histoire.state.etape], ['jeu', false, 2]);
  etat.refuse = true;
  histoire.appuyer();
  assert.deepEqual([etat.ecran, histoire.state.etape], ['jeu', 2]);
  etat.refuse = false;
  histoire.appuyer();
  histoire.appuyer(1);
  assert.deepEqual([etat.ecran, histoire.state.etape], ['rubrique', 1]);
});

test('navigation : page rechargée au milieu d’un jeu, l’historique d’avant est repris', () => {
  const { histoire, etat, aller } = app([null, { etape: 1 }, { etape: 2 }, { etape: 3 }]);
  aller('accueil');
  histoire.attendre();
  assert.equal(histoire.state.etape, 1);
  histoire.appuyer();
  assert.equal(etat.ecran, 'profils');
});
