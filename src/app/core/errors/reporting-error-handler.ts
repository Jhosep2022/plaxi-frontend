import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { type ActivatedRouteSnapshot, Router } from '@angular/router';
import { SENTRY_DSN } from '../../../environments/sentry';
import { isChunkLoadError } from '../routing/navigation-errors';

// Every unexpected error still goes to the console; with SENTRY_DSN (production) it also reaches Sentry
@Injectable()
export class ReportingErrorHandler extends ErrorHandler {
  private readonly injector = inject(Injector);
  private client?: Promise<typeof import('./sentry-client')>;

  override handleError(error: unknown): void {
    super.handleError(error);
    if (!SENTRY_DSN || !shouldReport(error)) return;
    const route = routePattern(this.injector.get(Router).routerState.snapshot.root);
    this.client ??= import('./sentry-client').then((client) => {
      client.startSentry(SENTRY_DSN);
      return client;
    });
    // Without a connection the client does not download: try again on the next error
    this.client.then((client) => client.sendError(error, route)).catch(() => (this.client = undefined));
  }
}

// Failed requests are already reported by the API, and page code that did not download is a cut
// connection or a new version: neither is a bug of the page
export function shouldReport(error: unknown): boolean {
  const cause = (error as { rejection?: unknown } | null)?.rejection ?? error;
  return !(cause instanceof HttpErrorResponse) && !isChunkLoadError(cause);
}

// "colegio/:espacio/estudiantes/:id": the pattern, never the real address (it may carry ids or codes)
export function routePattern(root: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let route: ActivatedRouteSnapshot | null = root; route; route = route.firstChild) {
    if (route.routeConfig?.path) parts.push(route.routeConfig.path);
  }
  return '/' + parts.join('/');
}
