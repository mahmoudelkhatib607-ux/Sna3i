import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isLoggedIn()) return true;
  router.navigate(['/login']);
  return false;
};

/** Guard de rôle : data { role: 'Artisan' } ou { role: 'Staff' } (administrateur ou modérateur). */
export const roleGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const role = route.data?.['role'] as string;
  const allowed = () => auth.isLoggedIn() && (role === 'Staff' ? auth.isStaff : auth.hasRole(role));
  if (allowed()) return true;
  // Le rôle vient peut-être d'être donné : on le demande au serveur avant de refuser.
  const elsewhere = () => router.parseUrl(auth.isStaff && state.url.startsWith('/admin/') ? '/admin' : '/');
  return auth.isLoggedIn() ? auth.refreshRoles().pipe(map(() => allowed() || elsewhere())) : elsewhere();
};
