// Les modules de l'app : chaque nom importé existe bien dans le fichier d'où il vient. Le navigateur
// refuserait sinon de démarrer l'app, ce que les autres tests (sans navigateur) ne verraient pas.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const JS = new URL('../app/js/', import.meta.url);
const fichiers = readdirSync(JS, { recursive: true }).filter((f) => f.endsWith('.js'));
const sansCommentaires = (code) => code.replace(/^\s*\/\/.*$/gm, '');

function exportes(code) {
  const noms = new Set([...code.matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)].map((m) => m[1]));
  for (const [, liste] of code.matchAll(/^export \{([^}]*)\}/gm)) {
    for (const nom of liste.split(',').map((n) => n.trim()).filter(Boolean)) noms.add(nom.split(/\s+as\s+/).pop());
  }
  return noms;
}

test('modules : chaque import désigne un fichier et un nom qui existent', () => {
  const exportsDe = new Map();
  const lire = (url) => {
    if (!exportsDe.has(url.href)) exportsDe.set(url.href, exportes(sansCommentaires(readFileSync(url, 'utf8'))));
    return exportsDe.get(url.href);
  };
  let vus = 0;
  for (const fichier of fichiers) {
    const code = sansCommentaires(readFileSync(new URL(fichier, JS), 'utf8'));
    for (const [, noms, source] of code.matchAll(/^(?:import|export) \{([^}]*)\} from '([^']+)';/gm)) {
      const url = new URL(source, new URL(fichier, JS));
      assert.ok(existsSync(url), `${fichier} : ${source} n’existe pas`);
      for (const nom of noms.split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        vus += 1;
        assert.ok(lire(url).has(nom), `${fichier} : ${source} n’exporte pas « ${nom} »`);
      }
    }
  }
  assert.ok(vus > 500, 'les imports ont bien été lus');
});
