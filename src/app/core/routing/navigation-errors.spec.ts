import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NavigationError, RedirectCommand, Router, provideRouter } from '@angular/router';
import { handleNavigationError, reloadOnceForNewVersion } from './navigation-errors';

describe('handleNavigationError', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  const redirectFor = (error: unknown, url = '/colegio/direccion/inicio') =>
    TestBed.runInInjectionContext(() => handleNavigationError(new NavigationError(1, url, error)));
  const target = (result: RedirectCommand | undefined) => TestBed.inject(Router).serializeUrl((result as RedirectCommand).redirectTo as never);

  it('after a deploy, an old page code reloads the new version once instead of saying there is no connection', () => {
    const guardado = new Map<string, string>();
    const almacen = { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) };
    const destinos: string[] = [];
    expect(reloadOnceForNewVersion('/colegio/direccion/academico/horarios', almacen, 1_000, (url) => destinos.push(url))).toBeTrue();
    expect(destinos).toEqual(['/colegio/direccion/academico/horarios']);
    // Failing again right after: the connection is really down, no reload loop
    expect(reloadOnceForNewVersion('/colegio/direccion/academico/horarios', almacen, 5_000, (url) => destinos.push(url))).toBeFalse();
    expect(destinos).toHaveSize(1);
  });

  it('when the reload already happened, a page whose code could not download goes to "sin conexión"', () => {
    // A reload a moment ago: this one is a real cut connection (and the test browser is never reloaded)
    sessionStorage.setItem('aulix-recarga-version', String(Date.now()));
    expect(target(redirectFor(new Error('ChunkLoadError: Loading chunk 12 failed')))).toBe('/sin-conexion?volver=%2Fcolegio%2Fdireccion%2Finicio');
    sessionStorage.removeItem('aulix-recarga-version');
  });

  it('a server error goes to the 500 page with the support reference', () => {
    const error = new HttpErrorResponse({ status: 503, error: { reference: 'K7Q2M9XA' } });
    expect(target(redirectFor(error))).toContain('/error?volver=');
    expect(target(redirectFor(error))).toContain('ref=K7Q2M9XA');
  });

  it('too many requests goes to the 429 page with the seconds to wait', () => {
    const error = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '30' }) });
    expect(target(redirectFor(error))).toContain('/demasiados-intentos?volver=');
    expect(target(redirectFor(error))).toContain('segundos=30');
  });

  it('leaves other errors alone and never loops on a status page', () => {
    expect(redirectFor(new HttpErrorResponse({ status: 404 }))).toBeUndefined();
    expect(redirectFor(new Error('ChunkLoadError'), '/sin-conexion')).toBeUndefined();
  });
});
