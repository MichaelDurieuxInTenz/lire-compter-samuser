import test from 'node:test';
import assert from 'node:assert/strict';
import { reponseValable } from '../app/js/biometrie.js';

const origine = 'https://exemple.fr';
const defi = new Uint8Array(32).fill(7);
const enTexte = (octets) => Buffer.from(octets).toString('base64url');
const donnees = (drapeaux) => { const d = new Uint8Array(37); d[32] = drapeaux; return d.buffer; };
const client = (champs = {}) => new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: enTexte(defi), origin: origine, ...champs }));
const essai = (champs, drapeaux = 5) => reponseValable({ client: client(champs), donnees: donnees(drapeaux), type: 'webauthn.get', defi, origine });

test('Face ID ou Touch ID : la réponse d’iOS est acceptée seulement si la personne est reconnue', () => {
  assert.equal(essai(), true);
  assert.equal(essai({}, 0x1d), true, 'une clé synchronisée a des drapeaux en plus');
  assert.equal(essai({}, 1), false, 'présent, mais pas reconnu');
  assert.equal(essai({}, 0), false);
});

test('Face ID ou Touch ID : une ancienne réponse, ou celle d’un autre site, est refusée', () => {
  assert.equal(essai({ challenge: enTexte(new Uint8Array(32)) }), false);
  assert.equal(essai({ origin: 'https://ailleurs.fr' }), false);
  assert.equal(essai({ type: 'webauthn.create' }), false);
  assert.equal(reponseValable({ client: new Uint8Array([1]), donnees: donnees(5), type: 'webauthn.get', defi, origine }), false);
});
