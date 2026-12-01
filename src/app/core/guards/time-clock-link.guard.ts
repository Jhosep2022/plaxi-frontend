import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { rememberReturnUrl, SessionService } from '../auth/session.service';
import { puntoYCodigo } from '../utils/time-tracking';

// /marcar/:espacio?p=punto&c=código es el enlace del QR de la pantalla de marcación: se abre con la cámara
// normal del celular. Sin sesión, primero entra y vuelve; con sesión de docente en ese colegio, abre
// Marcación con el punto y el código ya puestos.
export const timeClockLinkGuard: CanActivateFn = (route) => {
  const session = inject(SessionService);
  const router = inject(Router);
  const slug = route.paramMap.get('espacio') ?? '';
  const datos = puntoYCodigo(route.queryParamMap.get('p'), route.queryParamMap.get('c'));
  const self = `/marcar/${encodeURIComponent(slug)}${datos ? `?p=${datos.puntoId}&c=${datos.codigo}` : ''}`;
  if (!session.isAuthenticated()) {
    rememberReturnUrl(self);
    return router.createUrlTree(['/auth/login']);
  }
  const pending = session.pendingStep();
  if (pending) {
    rememberReturnUrl(self);
    return router.parseUrl(pending);
  }
  const esDocente = session.memberships().some((m) => m.espacio.slug === slug && m.rol === 'docente');
  if (!esDocente) return router.parseUrl(session.postLoginRoute());
  return router.createUrlTree(['/', slug, 'docente', 'marcacion'], {
    queryParams: datos ? { p: datos.puntoId, c: datos.codigo } : {},
  });
};
