import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, provideRouter, Router, UrlTree } from '@angular/router';
import { SessionService } from '../auth/session.service';
import { enlaceMarcacion, leerQr } from '../utils/time-tracking';
import { timeClockLinkGuard } from './time-clock-link.guard';

describe('Enlace del QR de marcación', () => {
  it('builds a link any phone camera opens, and reads it back', () => {
    const enlace = enlaceMarcacion('https://aulix.alclick.dev', 'colegio-aurora', 7, '042913');
    expect(enlace).toBe('https://aulix.alclick.dev/marcar/colegio-aurora?p=7&c=042913');
    expect(leerQr(enlace)).toEqual({ puntoId: 7, codigo: '042913' });
  });

  it('still reads the previous QR text and rejects anything else', () => {
    expect(leerQr('aulix-marcacion:7:042913')).toEqual({ puntoId: 7, codigo: '042913' });
    expect(leerQr('https://aulix.alclick.dev/marcar/colegio-aurora?p=7&c=42')).toBeNull();
    expect(leerQr('https://ejemplo.com/otra-cosa?p=7&c=042913')).toBeNull();
    expect(leerQr('hola')).toBeNull();
  });
});

describe('Abrir el enlace del QR', () => {
  let session: jasmine.SpyObj<SessionService>;
  const route = (query: Record<string, string>) =>
    ({ paramMap: convertToParamMap({ espacio: 'colegio-aurora' }), queryParamMap: convertToParamMap(query) }) as ActivatedRouteSnapshot;
  const run = (query: Record<string, string>) => {
    const result = TestBed.runInInjectionContext(() => timeClockLinkGuard(route(query), {} as never));
    return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;
  };

  beforeEach(() => {
    session = jasmine.createSpyObj<SessionService>('SessionService', ['isAuthenticated', 'pendingStep', 'memberships', 'postLoginRoute']);
    session.pendingStep.and.returnValue(null);
    session.postLoginRoute.and.returnValue('/espacios');
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: SessionService, useValue: session }] });
    sessionStorage.removeItem('volverA');
  });

  it('opens Marcación with the point and code for a teacher of that school', () => {
    session.isAuthenticated.and.returnValue(true);
    session.memberships.and.returnValue([{ espacio: { slug: 'colegio-aurora' }, rol: 'docente' }] as never);
    expect(run({ p: '7', c: '042913' })).toBe('/colegio-aurora/docente/marcacion?p=7&c=042913');
  });

  it('signs in first and comes back to the same link', () => {
    session.isAuthenticated.and.returnValue(false);
    expect(run({ p: '7', c: '042913' })).toBe('/auth/login');
    expect(sessionStorage.getItem('volverA')).toBe('/marcar/colegio-aurora?p=7&c=042913');
    sessionStorage.removeItem('volverA');
  });

  it('sends anyone who is not a teacher there to their own home', () => {
    session.isAuthenticated.and.returnValue(true);
    session.memberships.and.returnValue([{ espacio: { slug: 'colegio-aurora' }, rol: 'padre' }] as never);
    expect(run({ p: '7', c: '042913' })).toBe('/espacios');
  });
});
