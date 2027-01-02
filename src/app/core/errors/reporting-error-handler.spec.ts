import { HttpErrorResponse } from '@angular/common/http';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { routePattern, shouldReport } from './reporting-error-handler';
import { hidePrivateValues, removePrivateData } from './sentry-client';

describe('error reporting', () => {
  it('skips failed requests and page code that did not download', () => {
    expect(shouldReport(new HttpErrorResponse({ status: 500 }))).toBeFalse();
    expect(shouldReport(new Error('Loading chunk 12 failed'))).toBeFalse();
    expect(shouldReport(new TypeError('x is not a function'))).toBeTrue();
  });

  it('sends the route pattern instead of the real address', () => {
    const child = { routeConfig: { path: 'estudiantes/:id' }, firstChild: null };
    const root = { routeConfig: null, firstChild: { routeConfig: { path: ':espacio' }, firstChild: child } };
    expect(routePattern(root as unknown as ActivatedRouteSnapshot)).toBe('/:espacio/estudiantes/:id');
  });

  it('removes personal data from the event', () => {
    const event = removePrivateData({
      type: undefined,
      request: { url: 'https://aulix.alclick.dev/colegio?token=abc' },
      user: { email: 'ana@colegio.bo' },
      exception: { values: [{ type: 'Error', value: 'Falla de ana@colegio.bo con 808600372022788A' }] },
    });
    expect(event).toEqual({ type: undefined, exception: { values: [{ type: 'Error', value: 'Falla de [correo] con [número]' }] } });
    expect(hidePrivateValues('GET /activar?token=abc falló')).toBe('GET /activar?[oculto] falló');
  });
});
