// Face ID ou Touch ID à la place du code parental, sur iPhone et iPad. C'est iOS qui vérifie le visage ou
// l'empreinte (WebAuthn) : l'app ne les voit jamais, elle reçoit seulement « c'est bien la personne ».
//
// L'app n'a pas de serveur : la réponse est vérifiée ici. Elle doit répondre à la question posée à l'instant
// (défi au hasard), pour cette clé, et dire que la personne a été reconnue (bit « UV »). Le code parental reste
// toujours valable. Ce qui est gardé ici : l'identifiant de la clé, sous sa propre clé de stockage, donc jamais
// dans une sauvegarde. La clé elle-même est rangée par iOS dans Mots de passe,
// ou dans une autre app de mots de passe si le parent la choisit.

import { ceNavigateur } from './installation.js';

const CLE = 'lire-et-compter:biometrie';
const PROPOSEE = 'lire-et-compter:biometrie-proposee'; // déjà proposé à la barrière : on ne le redemande pas
const DELAI_MS = 60_000;

const auHasard = (n) => crypto.getRandomValues(new Uint8Array(n));
const enTexte = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enOctets = (texte) => Uint8Array.from(atob(texte.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function lireCle() {
  try { return localStorage.getItem(CLE) || ''; } catch { return ''; }
}

/** Face ID ou Touch ID remplace-t-il le code sur cet appareil ? */
export const biometrieActive = () => Boolean(lireCle());

/** Peut-on le proposer ? Seulement sur iPhone et iPad, avec Face ID, Touch ID ou un code de verrouillage. */
export async function biometriePossible() {
  if (ceNavigateur().os !== 'ios' || !globalThis.PublicKeyCredential || !navigator.credentials) return false;
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

/** Faut-il le proposer après le code ? Une seule fois par appareil ; ensuite, c'est dans les Réglages. */
export async function biometrieAProposer() {
  try { if (localStorage.getItem(CLE) || localStorage.getItem(PROPOSEE)) return false; } catch { return false; }
  return biometriePossible();
}

/** C'est proposé, ou le parent l'a trouvé tout seul : on n'en parle plus. */
export function noterProposee() {
  try { localStorage.setItem(PROPOSEE, '1'); } catch { /* navigation privée : rien n'est gardé */ }
}

/**
 * La réponse d'iOS est-elle bonne ? `type` : 'webauthn.create' ou 'webauthn.get' ; `defi` : la question posée ;
 * `donnees` : les octets de l'authentificateur (32 d'empreinte du site, puis les drapeaux : 1 présent, 4 reconnu).
 */
export function reponseValable({ client, donnees, type, defi, origine }) {
  try {
    const dit = JSON.parse(new TextDecoder().decode(client));
    const drapeaux = new Uint8Array(donnees)[32];
    return dit.type === type && dit.challenge === enTexte(defi) && dit.origin === origine && (drapeaux & 5) === 5;
  } catch {
    return false;
  }
}

/** Active Face ID ou Touch ID (iOS demande le visage ou l'empreinte). Renvoie false si c'est refusé ou annulé. */
export async function activerBiometrie() {
  const defi = auHasard(32);
  try {
    const cle = await navigator.credentials.create({
      publicKey: {
        challenge: defi,
        rp: { name: 'Lire, compter et s’amuser !' },
        user: { id: auHasard(16), name: 'Espace parents', displayName: 'Espace parents' }, // aucun prénom
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        attestation: 'none',
        timeout: DELAI_MS,
      },
    });
    const { clientDataJSON: client, getAuthenticatorData } = cle.response;
    const donnees = getAuthenticatorData.call(cle.response);
    if (!reponseValable({ client, donnees, type: 'webauthn.create', defi, origine: location.origin })) return false;
    localStorage.setItem(CLE, enTexte(cle.rawId));
    noterProposee();
    return true;
  } catch {
    return false;
  }
}

/** Demande Face ID ou Touch ID. Renvoie true si le parent est reconnu. `signal` : l'écran a été quitté. */
export async function verifierBiometrie(signal) {
  const id = lireCle();
  if (!id) return false;
  const defi = auHasard(32);
  try {
    const cle = await navigator.credentials.get({
      signal,
      publicKey: {
        challenge: defi, userVerification: 'required', timeout: DELAI_MS,
        allowCredentials: [{ type: 'public-key', id: enOctets(id), transports: ['internal'] }],
      },
    });
    const { clientDataJSON: client, authenticatorData: donnees } = cle.response;
    return enTexte(cle.rawId) === id && reponseValable({ client, donnees, type: 'webauthn.get', defi, origine: location.origin });
  } catch {
    return false;
  }
}

/** Revient au code seul. La clé rangée par iOS est retirée si l'appareil sait le faire (iOS 26 et suivants). */
export async function couperBiometrie() {
  const id = lireCle();
  try { localStorage.removeItem(CLE); } catch { return; }
  if (!id) return;
  try { await globalThis.PublicKeyCredential?.signalUnknownCredential?.({ rpId: location.hostname, credentialId: id }); } catch { /* elle reste dans Mots de passe, sans effet */ }
}
