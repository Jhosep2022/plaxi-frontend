import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { SpaceRole, SpaceType } from '../models/space.model';
import { SessionService } from '../auth/session.service';

// Require an authenticated session.
export const authGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  const pending = session.pendingStep();
  if (pending) return inject(Router).parseUrl(pending);
  return session.isAuthenticated() || inject(Router).createUrlTree(['/auth/login']);
};

export const temporaryPasswordGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  if (!session.isAuthenticated()) return inject(Router).createUrlTree(['/auth/login']);
  return session.passwordChangeRequired() || inject(Router).parseUrl(session.postLoginRoute());
};

// Only while the account still has to accept the current terms (after its temporary password, if any)
export const termsGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  if (!session.isAuthenticated()) return inject(Router).createUrlTree(['/auth/login']);
  return session.pendingStep() === '/aceptar-terminos' || inject(Router).parseUrl(session.postLoginRoute());
};

// Redirect authenticated users away from sign-in pages.
export const guestGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  return !session.isAuthenticated() || inject(Router).parseUrl(session.postLoginRoute());
};

// Match a space only when the user belongs to it.
export const spaceGuard: CanMatchFn = (_route, segments) => {
  const session = inject(SessionService);
  const membership = session.membershipBySlug(segments[0]?.path);
  if (!membership) return false;
  session.activateSpace(membership);
  return true;
};

// Require a role in the active space.
export const roleGuard = (...roles: SpaceRole[]): CanActivateFn => () => {
  const role = inject(SessionService).activeRole();
  return (role !== null && roles.includes(role)) || inject(Router).createUrlTree(['/no-autorizado']);
};

// What only management decides (closing periods, scale, staff clock-in, institution, continuity, payments):
// the secretaría uses the management screens but not these ones.
export const notSecretaryGuard: CanActivateFn = () =>
  inject(SessionService).activeRole() !== 'secretaria' || inject(Router).createUrlTree(['/no-autorizado']);

// Require a space type for role-specific features.
export const spaceTypeGuard = (type: SpaceType): CanActivateFn => () => {
  return inject(SessionService).activeSpace()?.tipo === type || inject(Router).createUrlTree(['/no-autorizado']);
};

export const pensionsEnabledGuard: CanActivateFn = () => {
  const space = inject(SessionService).activeSpace();
  return (space?.tipo === 'colegio' && (space.tipoGestion === 'privado' || space.tipoGestion === 'convenio'))
    || inject(Router).createUrlTree(['/no-autorizado']);
};

export const billingEnabledGuard: CanActivateFn = () => {
  const space = inject(SessionService).activeSpace();
  return (space?.tipo === 'colegio' && (space.tipoGestion === 'privado' || space.tipoGestion === 'convenio'))
    || inject(Router).createUrlTree(['/no-autorizado']);
};

// Redirect the empty root and space routes.
export const redirectHomeGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (!session.isAuthenticated()) return router.createUrlTree(['/auth/login']);
  const pending = session.pendingStep();
  if (pending) return router.parseUrl(pending);
  const membership = session.activeMembership();
  return router.parseUrl(membership ? session.homeRoute(membership) : session.postLoginRoute());
};

// Platform admins are not members of a space.
export const platformAdminGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  if (!session.isAuthenticated()) return inject(Router).createUrlTree(['/auth/login']);
  const pending = session.pendingStep();
  if (pending) return inject(Router).parseUrl(pending);
  return session.isPlatformAdmin() || inject(Router).createUrlTree(['/no-autorizado']);
};

// Platform accounts cannot use member screens.
export const spaceMemberGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  const pending = session.pendingStep();
  if (pending) return inject(Router).parseUrl(pending);
  return !session.isPlatformAdmin() || inject(Router).createUrlTree(['/admin']);
};
