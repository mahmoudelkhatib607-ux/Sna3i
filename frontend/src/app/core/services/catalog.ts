import { environment } from '../../../environments/environment';
import { addNames, t } from '../i18n/i18n';

/** Rayon de la marketplace ; `id` = identifiant côté serveur. */
export interface Category { id: number; readonly label: string; icon: string; }
interface Catalog {
  trades: { name: string; nameAr?: string | null }[];
  categories: { id: number; name: string; nameAr?: string | null; icon: string; isArchived: boolean }[];
}

const CACHE = 'yedpro_catalog';

/** Rayons proposés : ceux livrés avec l'application, remplacés sur place par la liste du serveur dès qu'elle arrive. */
export const CATEGORIES: Category[] = [
  { id: 0, get label() { return t('Outils et machines'); }, icon: 'toolbox' },
  { id: 1, get label() { return t('Matériaux de construction'); }, icon: 'layers' },
  { id: 2, get label() { return t('Carrelage et faïence'); }, icon: 'grid' },
  { id: 3, get label() { return t('Peinture et enduits'); }, icon: 'brush' },
  { id: 4, get label() { return t('Plomberie et sanitaires'); }, icon: 'drop' },
  { id: 5, get label() { return t('Électricité et éclairage'); }, icon: 'bulb' },
  { id: 6, get label() { return t('Bois et panneaux'); }, icon: 'tree' },
  { id: 7, get label() { return t('Portes et fenêtres'); }, icon: 'window' },
  { id: 8, get label() { return t('Fer forgé et métal'); }, icon: 'fire' },
  { id: 9, get label() { return t('Meubles et créations d’artisans'); }, icon: 'couch' },
  { id: 10, get label() { return t('Matériel de chantier'); }, icon: 'truck' },
  { id: 11, get label() { return t('Autres'); }, icon: 'box' }
];
/** Rayons masqués par l'administrateur : plus proposés, mais des annonces y sont encore. */
const hidden: Category[] = [];

export const categoryName = (id: number) => (CATEGORIES.find(c => c.id === id) ?? hidden.find(c => c.id === id))?.label ?? '';
/** Rayons proposés, plus celui de l'annonce modifiée s'il est masqué. */
export const categoriesFor = (id: number | null) => [...CATEGORIES, ...hidden.filter(c => c.id === id)];

/**
 * Métiers et rayons gérés par l'administrateur. La liste de la dernière visite sert tout de suite ; celle du serveur la
 * remplace sans retarder l'ouverture de l'application.
 */
export async function loadCatalog(): Promise<void> {
  try {
    const last = localStorage.getItem(CACHE);
    if (last) apply(JSON.parse(last));
  } catch { /* stockage indisponible ou contenu illisible */ }
  try {
    const answer = await fetch(`${environment.apiUrl}/catalog`);
    if (!answer.ok) return;
    const catalog: Catalog = await answer.json();
    apply(catalog);
    localStorage.setItem(CACHE, JSON.stringify(catalog));
  } catch { /* hors ligne : on garde la liste connue */ }
}

function apply(catalog: Catalog) {
  if (!catalog.categories?.length) return;
  addNames([...catalog.trades, ...catalog.categories].filter(x => x.nameAr).map(x => [x.name, x.nameAr!]));
  const all = catalog.categories.map(c => ({ off: c.isArchived, item: { id: c.id, icon: c.icon, get label() { return t(c.name); } } }));
  CATEGORIES.splice(0, CATEGORIES.length, ...all.filter(x => !x.off).map(x => x.item));
  hidden.splice(0, hidden.length, ...all.filter(x => x.off).map(x => x.item));
}
