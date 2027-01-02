import { captureException, dedupeIntegration, eventFiltersIntegration, init, linkedErrorsIntegration } from '@sentry/browser';
import type { ErrorEvent } from '@sentry/browser';

// Loaded only after the first unexpected error, so it does not weigh on the first visit.
// Schools hold data of minors: only the error, its stack, the browser and the route pattern are sent,
// never the address, what was typed or clicked, or who the person is.
export function startSentry(dsn: string): void {
  init({
    dsn,
    environment: 'production',
    defaultIntegrations: false,
    integrations: [eventFiltersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false }, // userInfo false: Sentry does not keep the IP
    maxBreadcrumbs: 0,
    beforeSend: removePrivateData,
  });
}

export function sendError(error: unknown, route: string): void {
  // The browser name and version, without which many failures cannot be reproduced
  captureException(error, { tags: { route, browser: navigator.userAgent.slice(0, 200) } });
}

export function removePrivateData(event: ErrorEvent): ErrorEvent {
  delete event.request;
  delete event.user;
  delete event.extra;
  delete event.breadcrumbs;
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = hidePrivateValues(exception.value);
  }
  return event;
}

export function hidePrivateValues(text: string): string {
  return text
    .replace(/\?[^\s"']*=[^\s"']*/g, '?[oculto]')
    .replace(/[^\s@"'<>(]+@[^\s@"'<>)]+\.[a-z]{2,}/gi, '[correo]')
    .replace(/\d{5,}[a-z]?/gi, '[número]');
}
