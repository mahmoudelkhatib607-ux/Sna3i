import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'feed' },
  { path: 'login', loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'register', loadComponent: () => import('./features/auth/register.component').then(m => m.RegisterComponent) },
  { path: 'mot-de-passe-oublie', loadComponent: () => import('./features/auth/forgot-password.component').then(m => m.ForgotPasswordComponent) },
  { path: 'reinitialiser-mot-de-passe', loadComponent: () => import('./features/auth/reset-password.component').then(m => m.ResetPasswordComponent) },
  { path: 'publications/:id', loadComponent: () => import('./features/feed/post-page.component').then(m => m.PostPageComponent) },
  { path: 'enregistrements', canActivate: [authGuard], loadComponent: () => import('./features/feed/saved.component').then(m => m.SavedComponent) },
  { path: 'parametres/blocages', canActivate: [authGuard], loadComponent: () => import('./features/settings/blocked.component').then(m => m.BlockedComponent) },
  { path: 'demandes', canActivate: [authGuard], loadComponent: () => import('./features/jobs/jobs.component').then(m => m.JobsComponent) },
  { path: 'demandes/:id', canActivate: [authGuard], loadComponent: () => import('./features/jobs/jobs.component').then(m => m.JobsComponent) },
  { path: 'agenda', canActivate: [authGuard], loadComponent: () => import('./features/agenda/agenda.component').then(m => m.AgendaComponent) },
  { path: 'tableau-de-bord', canActivate: [roleGuard], data: { role: 'Artisan' }, loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
  { path: 'verification', canActivate: [authGuard], loadComponent: () => import('./features/settings/verification.component').then(m => m.VerificationComponent) },
  { path: 'feed', loadComponent: () => import('./features/feed/feed.component').then(m => m.FeedComponent) },
  { path: 'search', loadComponent: () => import('./features/search/search.component').then(m => m.SearchComponent) },
  { path: 'artisans/:id', loadComponent: () => import('./features/artisan/artisan-detail.component').then(m => m.ArtisanDetailComponent) },
  { path: 'profile', canActivate: [authGuard], loadComponent: () => import('./features/artisan/profile-edit.component').then(m => m.ProfileEditComponent) },
  { path: 'messages', canActivate: [authGuard], loadComponent: () => import('./features/messages/messages.component').then(m => m.MessagesComponent) },
  { path: 'messages/:id', canActivate: [authGuard], loadComponent: () => import('./features/messages/messages.component').then(m => m.MessagesComponent) },
  { path: 'notifications', canActivate: [authGuard], loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent) },
  { path: 'admin', canActivate: [roleGuard], data: { role: 'Admin' }, loadComponent: () => import('./features/admin/admin.component').then(m => m.AdminComponent) },
  { path: '**', redirectTo: 'feed' }
];
