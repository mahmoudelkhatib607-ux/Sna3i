import { Routes, UrlMatcher, UrlSegment } from '@angular/router';
import { authGuard, roleGuard } from './core/guards/auth.guard';
import { t } from './core/i18n/i18n';

/** /messages et /messages/:id : une seule page, rien n'est recréé quand on passe de la liste à une discussion. */
const messagesUrl: UrlMatcher = s => s[0]?.path === 'messages' && s.length <= 2
  ? { consumed: s, posParams: (s[1] ? { id: s[1] } : {}) as Record<string, UrlSegment> } : null;

/** Rubriques de l'administration fermées aux modérateurs. */
const ADMIN = { role: 'Admin' };

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'feed' },
  { path: 'login', title: () => t('Se connecter'), loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'register', title: () => t('Créer un compte'), loadComponent: () => import('./features/auth/register.component').then(m => m.RegisterComponent) },
  { path: 'mot-de-passe-oublie', title: () => t('Mot de passe oublié'), loadComponent: () => import('./features/auth/forgot-password.component').then(m => m.ForgotPasswordComponent) },
  { path: 'reinitialiser-mot-de-passe', title: () => t('Nouveau mot de passe'), loadComponent: () => import('./features/auth/reset-password.component').then(m => m.ResetPasswordComponent) },
  { path: 'publications/:id', title: () => t('Publication'), loadComponent: () => import('./features/feed/post-page.component').then(m => m.PostPageComponent) },
  { path: 'hashtag/:tag', loadComponent: () => import('./features/feed/hashtag-page.component').then(m => m.HashtagPageComponent) },
  { path: 'enregistrements', title: () => t('Enregistrements'), canActivate: [authGuard], loadComponent: () => import('./features/feed/saved.component').then(m => m.SavedComponent) },
  { path: 'parametres/blocages', title: () => t('Personnes bloquées'), canActivate: [authGuard], loadComponent: () => import('./features/settings/blocked.component').then(m => m.BlockedComponent) },
  { path: 'demandes', title: () => t('Demandes de travaux'), canActivate: [authGuard], loadComponent: () => import('./features/jobs/jobs.component').then(m => m.JobsComponent) },
  { path: 'demandes/:id', title: () => t('Demandes de travaux'), canActivate: [authGuard], loadComponent: () => import('./features/jobs/jobs.component').then(m => m.JobsComponent) },
  { path: 'marketplace', title: () => t('Marketplace'), loadComponent: () => import('./features/marketplace/marketplace.component').then(m => m.MarketplaceComponent) },
  { path: 'marketplace/vendre', title: () => t('Créer une annonce'), canActivate: [authGuard], loadComponent: () => import('./features/marketplace/listing-form.component').then(m => m.ListingFormComponent) },
  { path: 'marketplace/mes-annonces', title: () => t('Mes annonces'), canActivate: [authGuard], loadComponent: () => import('./features/marketplace/my-listings.component').then(m => m.MyListingsComponent) },
  { path: 'marketplace/enregistrees', title: () => t('Annonces enregistrées'), canActivate: [authGuard], data: { saved: true }, loadComponent: () => import('./features/marketplace/my-listings.component').then(m => m.MyListingsComponent) },
  { path: 'marketplace/:id', title: () => t('Marketplace'), loadComponent: () => import('./features/marketplace/listing-page.component').then(m => m.ListingPageComponent) },
  { path: 'marketplace/:id/modifier', title: () => t('Modifier l’annonce'), canActivate: [authGuard], loadComponent: () => import('./features/marketplace/listing-form.component').then(m => m.ListingFormComponent) },
  { path: 'aide', title: () => t('Contacter YedPro'), loadComponent: () => import('./features/support/help.component').then(m => m.HelpComponent) },
  { path: 'agenda', title: () => t('Agenda'), canActivate: [authGuard], loadComponent: () => import('./features/agenda/agenda.component').then(m => m.AgendaComponent) },
  { path: 'tableau-de-bord', title: () => t('Tableau de bord'), canActivate: [roleGuard], data: { role: 'Artisan' }, loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
  { path: 'verification', title: () => t('Vérification'), canActivate: [authGuard], loadComponent: () => import('./features/settings/verification.component').then(m => m.VerificationComponent) },
  { path: 'metiers/:trade', loadComponent: () => import('./features/trades/trade-page.component').then(m => m.TradePageComponent) },
  { path: 'metiers/:trade/:governorate', loadComponent: () => import('./features/trades/trade-page.component').then(m => m.TradePageComponent) },
  { path: 'feed', title: () => t('Accueil'), loadComponent: () => import('./features/feed/feed.component').then(m => m.FeedComponent) },
  { path: 'search', title: () => t('Rechercher un artisan'), loadComponent: () => import('./features/search/search.component').then(m => m.SearchComponent) },
  { path: 'artisans/:id', title: () => t('Artisan'), loadComponent: () => import('./features/artisan/artisan-detail.component').then(m => m.ArtisanDetailComponent) },
  { path: 'profile', title: () => t('Profil professionnel'), canActivate: [authGuard], loadComponent: () => import('./features/artisan/profile-edit.component').then(m => m.ProfileEditComponent) },
  { matcher: messagesUrl, title: () => t('Messages'), canActivate: [authGuard], loadComponent: () => import('./features/messages/messages.component').then(m => m.MessagesComponent) },
  { path: 'notifications', title: () => t('Notifications'), canActivate: [authGuard], loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent) },
  { path: 'admin', title: () => t('Administration'), canActivate: [roleGuard], data: { role: 'Staff' }, loadComponent: () => import('./features/admin/admin-shell.component').then(m => m.AdminShellComponent), children: [
    { path: '', pathMatch: 'full', title: () => t('Tableau de bord'), loadComponent: () => import('./features/admin/admin-dashboard.component').then(m => m.AdminDashboardComponent) },
    { path: 'annonces', title: () => t('Annonces'), loadComponent: () => import('./features/admin/admin-listings.component').then(m => m.AdminListingsComponent) },
    { path: 'utilisateurs', title: () => t('Utilisateurs'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-users.component').then(m => m.AdminUsersComponent) },
    { path: 'utilisateurs/:id', title: () => t('Fiche utilisateur'), loadComponent: () => import('./features/admin/admin-user-sheet.component').then(m => m.AdminUserSheetComponent) },
    { path: 'historique', title: () => t('Historique'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-history.component').then(m => m.AdminHistoryComponent) },
    { path: 'signalements', title: () => t('Signalements'), loadComponent: () => import('./features/admin/admin-reports.component').then(m => m.AdminReportsComponent) },
    { path: 'verifications', title: () => t('Vérifications'), loadComponent: () => import('./features/admin/admin-verifications.component').then(m => m.AdminVerificationsComponent) },
    { path: 'aide', title: () => t('Demandes d’aide'), loadComponent: () => import('./features/admin/admin-support.component').then(m => m.AdminSupportComponent) },
    { path: 'message', title: () => t('Message à tous'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-broadcast.component').then(m => m.AdminBroadcastComponent) },
    { path: 'catalogue', title: () => t('Métiers et catégories'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-catalog.component').then(m => m.AdminCatalogComponent) },
    { path: 'equipe', title: () => t('Équipe'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-team.component').then(m => m.AdminTeamComponent) },
    { path: 'mots-interdits', title: () => t('Mots interdits'), canActivate: [roleGuard], data: ADMIN, loadComponent: () => import('./features/admin/admin-words.component').then(m => m.AdminWordsComponent) }
  ] },
  { path: '**', redirectTo: 'feed' }
];
