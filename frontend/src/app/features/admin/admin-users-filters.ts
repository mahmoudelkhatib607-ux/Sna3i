import { t } from '../../core/i18n/i18n';

/** Filtres de la liste des comptes : noms des paramètres de l'API, gardés tels quels dans l'adresse de la page. */
export type UserFilter = 'q' | 'role' | 'governorate' | 'cityId' | 'tradeId' | 'status' | 'sort' | 'badge' | 'content' | 'joined' | 'visit' | 'rating';
export type UserFilters = Record<UserFilter, string>;
export interface Option { value: string; label: string; }
/** `any` : libellé quand rien n'est choisi. */
export interface Choice { key: UserFilter; label: string; any: string; options: Option[]; }

export const FILTER_KEYS: readonly UserFilter[] = ['q', 'role', 'governorate', 'cityId', 'tradeId', 'status', 'sort', 'badge', 'content', 'joined', 'visit', 'rating'];
/** N'ont de sens que pour un artisan. */
export const ARTISAN_ONLY: readonly UserFilter[] = ['tradeId', 'badge', 'rating'];
export const noFilters = (): UserFilters => Object.fromEntries(FILTER_KEYS.map(k => [k, ''])) as UserFilters;

const options = (o: Record<string, string>): Option[] => Object.entries(o).map(([value, label]) => ({ value, label }));

export const roleChoice = (): Choice => ({
  key: 'role', label: t('Rôle'), any: t('Tous les rôles'), options: options({ Artisan: t('Artisans'), Client: t('Clients'), Admin: t('Administrateurs'), Moderator: t('Modérateurs') })
});
export const statusChoice = (): Choice => ({
  key: 'status', label: t('État du compte'), any: t('Tous les comptes'),
  options: options({ Active: t('Actifs'), Suspended: t('Suspendus'), Warned: t('Déjà avertis'), Reported: t('Signalement à traiter') })
});
export const sortChoice = (): Choice => ({
  key: 'sort', label: t('Trier par'), any: t('Derniers inscrits'),
  options: options({ MostActive: t('Plus actifs'), MostReported: t('Plus signalés'), BestRated: t('Mieux notés'), LastSeen: t('Dernière visite') })
});
export const moreChoices = (): Choice[] => [
  { key: 'badge', label: t('Badge'), any: t('Avec ou sans badge'), options: options({ Verified: t('Vérifiés'), NotVerified: t('Non vérifiés'), Pending: t('Pièces à contrôler'), Featured: t('Mis en avant') }) },
  { key: 'content', label: t('Contenu'), any: t('Avec ou sans contenu'), options: options({ Posts: t('Avec des publications'), Listings: t('Avec des annonces'), None: t('N’a rien publié') }) },
  { key: 'joined', label: t('Inscription'), any: t('N’importe quand'), options: [{ value: '7', label: t('Inscrits en 7 jours') }, { value: '30', label: t('Inscrits en 30 jours') }, { value: '365', label: t('Inscrits en 12 mois') }] },
  { key: 'visit', label: t('Dernière visite'), any: t('N’importe quand'), options: options({ Week: t('Venus cette semaine'), Old: t('Pas venus depuis 30 jours'), Never: t('Jamais venus') }) },
  { key: 'rating', label: t('Note'), any: t('Toutes les notes'), options: options({ High: t('Note de 4 et plus'), Low: t('Note de moins de 3'), None: t('Sans avis') }) }
];
