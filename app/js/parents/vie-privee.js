// « Vie privée » : ce que l'app garde et où, pour les parents et pour les enfants, les mentions légales, et
// « Tout effacer ». Lu avant d'écrire un prénom (premier lancement) et depuis les réglages.
// Toute donnée nouvelle gardée ou envoyée par l'app doit être décrite ici.

import { topBar } from '../barre.js';
import { frenchSpacing } from '../commun.js';
import { APP } from '../config.js';
import { show } from '../ecran.js';
import { effacerTout } from '../effacement.js';
import { store } from '../etat.js';
import { h } from '../render-base.js';

const carte = (titre, ...contenu) => h('section', { class: 'card texte-suivi' }, h('h2', {}, titre), ...contenu);
const p = (...contenu) => h('p', {}, ...contenu.map((c) => (typeof c === 'string' ? frenchSpacing(c) : c)));
const liste = (...lignes) => h('ul', {}, lignes.map((ligne) => h('li', {}, ligne)));
const externe = (href, texte) => h('a', { class: 'link-action', href, rel: 'noopener noreferrer', target: '_blank' }, texte);
const ecrire = () => h('a', { class: 'link-action', href: `mailto:${APP.contact}?subject=${encodeURIComponent('Vie privée')}` }, APP.contact);

function pourLesEnfants() {
  return carte('À lire avec votre enfant',
    p('Ton prénom, ton personnage et tes étoiles restent dans cet appareil. Ils ne partent pas sur Internet.'),
    p('Une photo ? Demande d’abord à un adulte.'),
    p('Tu veux tout effacer ? Un adulte peut le faire avec toi, quand tu veux.'));
}

function pourLesParents() {
  return [
    carte('Ce qui reste sur votre appareil',
      liste(
        'Le prénom ou un surnom, le personnage, la classe et, si vous le voulez, une photo.',
        'Les étoiles, les niveaux, les réponses à revoir, la date et la durée des parties.',
        'Vos réglages, dont le code parental et les aides d’accessibilité. Ces aides peuvent révéler un besoin particulier : elles restent elles aussi sur l’appareil.',
        'Les histoires que vous enregistrez avec votre voix.'),
      p('Face ID ou Touch ID, si vous l’activez : iOS vérifie votre visage ou votre empreinte, et l’app ne les reçoit jamais. Elle garde seulement un identifiant, et le fait de vous l’avoir déjà proposé. iOS range la clé d’accès « Espace parents », sans aucun prénom, dans l’app que vous choisissez : Mots de passe, ou une autre. Dans Mots de passe, si le trousseau iCloud est activé, Apple la synchronise entre vos appareils.'),
      p('L’app n’envoie rien de tout cela. Son auteur ne peut ni le voir, ni le retrouver. Ces données servent seulement à faire jouer votre enfant à son niveau et à vous montrer ses progrès.'),
      p('Pas de compte, pas de publicité, pas de mesure d’audience, pas de cookie déposé par l’app.')),
    carte('Ce qui passe par Internet',
      p('Pour ouvrir l’app ou la mettre à jour, votre appareil demande ses fichiers à l’hébergeur, Cloudflare. Comme pour tout site, l’hébergeur reçoit alors l’adresse IP, l’heure et le type de navigateur, pour fournir le service, le protéger des attaques et repérer les pannes de réseau. Cloudflare est une société américaine : ',
        externe('https://www.cloudflare.com/fr-fr/privacypolicy/', 'sa politique de confidentialité'), '.'),
      p('Si vous nous écrivez, votre adresse e-mail et votre message servent seulement à vous répondre.')),
    carte('Le micro, la photo et les sauvegardes',
      p('Le micro ne sert qu’à enregistrer vos histoires, quand vous touchez « Enregistrer ». L’app n’écoute jamais votre enfant.'),
      p('Une sauvegarde contient les prénoms, les photos et les progrès. Une fois enregistré, ce fichier est sous votre garde : protégez-le par un mot de passe si vous l’envoyez ou le rangez en ligne.')),
    carte('Vos droits',
      p('Tout est entre vos mains : vous voyez, corrigez et effacez les données dans l’espace parents. Elles restent sur l’appareil jusqu’à ce que vous les effaciez.'),
      p('Pour vos messages et pour toute question : ', ecrire(), '. Vous pouvez aussi vous adresser à la ', externe('https://www.cnil.fr/fr/plaintes', 'CNIL'), '.')),
    carte('Mentions légales',
      p(h('b', {}, 'Éditeur et directeur de la publication : '), APP.author, ', à titre personnel et non commercial. Contact : ', ecrire(), '.'),
      p(h('b', {}, 'Hébergeur : '), 'Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis, ',
        externe('https://www.cloudflare.com/fr-fr/', 'cloudflare.com'), '.'),
      h('p', { class: 'muted small' }, `Dernière mise à jour de cette page : ${APP.viePrivee}.`)),
  ];
}

/** « Tout effacer » : demandé deux fois, car rien ne permet de revenir en arrière sans sauvegarde. */
function effacerCard() {
  const etat = h('p', { class: 'backup-status', role: 'status' });
  const bouton = h('button', {
    type: 'button', class: 'big-btn danger effacer-tout',
    onclick: async () => {
      if (!confirm('Effacer tous les profils, les photos, les progrès, les réglages et les histoires enregistrées de cet appareil ?')) return;
      if (!confirm('Sans sauvegarde, rien ne pourra être retrouvé. Tout effacer maintenant ?')) return;
      bouton.disabled = true;
      etat.textContent = 'Effacement…';
      if (await effacerTout()) return location.reload();
      bouton.disabled = false;
      etat.textContent = 'Tout n’a pas pu être effacé. Fermez les autres onglets de l’app, puis réessayez.';
    },
  }, 'Tout effacer');
  return carte('Tout effacer',
    p('Efface de cet appareil les profils, les photos, les progrès, les réglages et les histoires enregistrées. Les sauvegardes que vous avez gardées ailleurs ne sont pas touchées. Si vous utilisiez Face ID ou Touch ID, la clé « Espace parents » peut rester dans l’app Mots de passe d’iOS, ou dans celle que vous aviez choisie : vous pouvez l’y supprimer.'),
    bouton, etat);
}

/** L'écran « Vie privée » ; `effacer` : depuis l'espace parents seulement (derrière la barrière). */
export function viePriveeScreen(onBack) {
  show(h('main', { class: 'screen parents settings vie-privee', 'data-title': 'Vie privée' },
    topBar({ onBack, title: 'Vie privée' }),
    ...viePriveeContenu({ effacer: false })));
}

export function viePriveeContenu({ effacer = true } = {}) {
  return [pourLesEnfants(), ...pourLesParents(), effacer && store.order.length ? effacerCard() : null];
}
