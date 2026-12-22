// h(), qui crée tous les éléments de l'app : des boutons qui n'envoient pas de formulaire par erreur, des étiquettes
// (aria-label) lues par VoiceOver et TalkBack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './aides-dom.js';
import { h } from '../app/js/render-base.js';
import { sourceApp, stylesApp } from './aides-source.js';

const attr = (el, nom) => el.attributes[nom] ?? el[nom];

test('h : un bouton est de type « button », sauf demande contraire', () => {
  assert.equal(attr(h('button', {}, 'Oui'), 'type'), 'button');
  assert.equal(attr(h('button', { type: 'submit' }, 'Entrer'), 'type'), 'submit');
});

test('h : un élément sans rôle qui porte une étiquette en reçoit un, une image ou un groupe', () => {
  assert.equal(attr(h('span', { 'aria-label': '12 étoiles' }, '⭐ 12'), 'role'), 'img');
  assert.equal(attr(h('div', { 'aria-label': 'Payer' }, h('p', {}, h('button', {}, '2 €'))), 'role'), 'group');
  assert.equal(attr(h('div', { 'aria-label': 'Joueurs' }, h('b', { 'aria-label': '3 bonnes réponses' }, '3')), 'role'), 'group');
  assert.equal(attr(h('div', { 'aria-label': 'Vide pour l’instant' }), 'role'), 'group');
  assert.equal(attr(h('div', { role: 'status', 'aria-label': 'x' }, 'y'), 'role'), 'status');
  assert.equal(attr(h('div', {}, 'y'), 'role'), undefined);
  assert.equal(attr(h('nav', { 'aria-label': 'Onglets' }, 'y'), 'role'), undefined);
});

test('styles : chaque variable utilisée est définie, ou a une valeur de secours', () => {
  const css = stylesApp().replace(/\/\*[\s\S]*?\*\//g, '');
  const definies = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  // posées par le code de l'app sur l'élément
  const code = sourceApp();
  const inconnues = [...new Set([...css.matchAll(/var\((--[\w-]+)\s*\)/g)].map((m) => m[1]))].filter((v) => !definies.has(v) && !code.includes(v));
  assert.deepEqual(inconnues, []);
});
