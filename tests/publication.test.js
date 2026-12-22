import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (nom) => readFileSync(new URL(`../${nom}`, import.meta.url), 'utf8');

test('publication : une série complète déjà verte est reconnue par le même nom des deux côtés', () => {
  const nom = 'série complète verte';
  const ci = lire('.github/workflows/ci.yml');
  const preuve = ci.slice(ci.indexOf(`name: ${nom}`));
  assert.ok(ci.includes(`name: ${nom}`));
  assert.match(preuve, /^name: .+\n\s+needs: tests\n\s+if: \$\{\{ inputs\.complet \}\}/, 'seulement après une série complète, si tout a passé');
  assert.ok(lire('scripts/deja-teste.sh').includes(`.name == "${nom}" and .conclusion == "success"`));
});

test('publication : jamais sans tests, sauf un contenu identique déjà testé', () => {
  const production = lire('.github/workflows/production.yml');
  assert.match(production, /needs: \[deja-teste, tests\]/);
  assert.match(production, /needs\.tests\.result == 'success' \|\| \(needs\.tests\.result == 'skipped' && needs\.deja-teste\.outputs\.fait == 'true'\)/);
  assert.match(production, /if: \$\{\{ !cancelled\(\) && needs\.deja-teste\.outputs\.fait != 'true' \}\}/, 'au moindre doute, tout est refait');
});
