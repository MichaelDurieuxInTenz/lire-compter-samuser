// Contrôle du code : `npm run lint` (aussi lancé par `npm test`). Pas de règle de style, seulement ce qui cache un défaut.

import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', ignoreRestSiblings: true, argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-irregular-whitespace': 'off', // espaces insécables de la typographie française
      'no-misleading-character-class': 'off', // emoji composés
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
  { files: ['app/js/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['app/sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['tests/**', 'scripts/**', '*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
