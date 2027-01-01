import { AdminAction, AdminListing } from '../../core/models/models';
import { t } from '../../core/i18n/i18n';

interface Kind { icon: string; red?: boolean; full: string; short: string; }

/** Ce que l'administrateur a fait ; l'ordre suit AdminActionKind (serveur). `full` : dans l'historique ; `short` : sur la fiche d'un compte. */
const KINDS: readonly Kind[] = [
  { icon: 'block', red: true, get full() { return t('{admin} a suspendu le compte de {name}'); }, get short() { return t('Compte suspendu'); } },
  { icon: 'checkCircle', get full() { return t('{admin} a réactivé le compte de {name}'); }, get short() { return t('Compte réactivé'); } },
  { icon: 'campaign', red: true, get full() { return t('{admin} a averti {name}'); }, get short() { return t('Avertissement'); } },
  { icon: 'checkCircle', get full() { return t('{admin} a donné le badge vérifié à {name}'); }, get short() { return t('Badge vérifié'); } },
  { icon: 'dismissCircle', red: true, get full() { return t('{admin} a refusé la vérification de {name}'); }, get short() { return t('Vérification refusée'); } },
  { icon: 'eyeOff', get full() { return t('{admin} a masqué un avis de {name}'); }, get short() { return t('Avis masqué'); } },
  { icon: 'flag', get full() { return t('{admin} a rejeté un signalement sur {name}'); }, get short() { return t('Signalement rejeté'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé une publication de {name}'); }, get short() { return t('Publication supprimée'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé un commentaire de {name}'); }, get short() { return t('Commentaire supprimé'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé une annonce de {name}'); }, get short() { return t('Annonce supprimée'); } },
  { icon: 'market', red: true, get full() { return t('{admin} a retiré une annonce de {name}'); }, get short() { return t('Annonce retirée'); } },
  { icon: 'market', get full() { return t('{admin} a remis en ligne une annonce de {name}'); }, get short() { return t('Annonce remise en ligne'); } },
  { icon: 'trophy', get full() { return t('{admin} a mis en avant {name}'); }, get short() { return t('Mis en avant'); } },
  { icon: 'trophy', get full() { return t('{admin} a arrêté la mise en avant de {name}'); }, get short() { return t('Mise en avant arrêtée'); } },
  { icon: 'campaign', get full() { return t('{admin} a envoyé un message à tous'); }, get short() { return t('Message à tous'); } },
  { icon: 'wrench', get full() { return t('{admin} a ajouté un métier ou une catégorie'); }, get short() { return t('Ajouté'); } },
  { icon: 'wrench', get full() { return t('{admin} a modifié un métier ou une catégorie'); }, get short() { return t('Modifié'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé un métier ou une catégorie'); }, get short() { return t('Supprimé'); } },
  { icon: 'shield', get full() { return t('{admin} a donné un accès à {name}'); }, get short() { return t('Accès donné'); } },
  { icon: 'shield', red: true, get full() { return t('{admin} a retiré l’accès de {name}'); }, get short() { return t('Accès retiré'); } },
  { icon: 'eyeOff', get full() { return t('{admin} a ajouté un mot interdit'); }, get short() { return t('Mot ajouté'); } },
  { icon: 'eyeOff', get full() { return t('{admin} a retiré un mot interdit'); }, get short() { return t('Mot retiré'); } },
  { icon: 'download', get full() { return t('{admin} a téléchargé une liste Excel'); }, get short() { return t('Liste Excel'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé une demande de travaux de {name}'); }, get short() { return t('Demande supprimée'); } },
  { icon: 'trash', red: true, get full() { return t('{admin} a supprimé une story de {name}'); }, get short() { return t('Story supprimée'); } }
];

export const actionKind = (a: AdminAction): Kind => KINDS[a.kind] ?? { icon: 'info', full: '{admin} — {name}', short: '' };
export const actionText = (a: AdminAction): string =>
  actionKind(a).full.replace('{admin}', () => a.adminName).replace('{name}', () => a.userName || '—');

/** État d'une annonce, avec la couleur de sa pastille. */
export function listingState(l: AdminListing): { text: string; tone: string } {
  if (l.withdrawnAt) return { text: t('Retirée'), tone: 'red' };
  if (l.reports) return { text: t('Signalée'), tone: 'red' };
  return l.status === 2 ? { text: t('Vendue'), tone: 'gray' } : l.status === 1 ? { text: t('Réservée'), tone: 'warm' } : { text: t('Publiée'), tone: '' };
}

/** Motifs proposés (le texte part tel quel à la personne). */
export const withdrawReasons = () => [t('Article interdit'), t('Annonce trompeuse'), t('Photo prise sur un autre site'), t('Annonce en double')];
export const warnReasons = () => [t('Propos insultants'), t('Photo prise sur un autre site'), t('Annonce trompeuse'), t('Publicité répétée')];
export const suspendReasons = () => [t('Faux profil'), t('Arnaque signalée'), t('Insultes répétées')];
