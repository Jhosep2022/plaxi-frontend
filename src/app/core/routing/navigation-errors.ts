import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { NavigationError, RedirectCommand, Router } from '@angular/router';
import { readApiError } from '../api/api-error';

// When a page cannot open (its code or its data failed to load), show the right status page instead of
// leaving the screen blank: no connection, too many requests or a server error. Other errors stay as they are.
export function handleNavigationError(navigationError: NavigationError): RedirectCommand | undefined {
  const router = inject(Router);
  const url = navigationError.url;
  if (url.startsWith('/error') || url.startsWith('/sin-conexion') || url.startsWith('/demasiados-intentos')) return undefined;
  // A tab opened before a deploy asks for page code that no longer exists: load the new version once
  if (isNewVersionError(navigationError.error) && reloadOnceForNewVersion(url)) return undefined;
  const target = statusPageFor(navigationError.error);
  if (!target) return undefined;
  const params: Record<string, string> = { volver: url, ...target.params };
  return new RedirectCommand(router.createUrlTree([target.path], { queryParams: params }), { skipLocationChange: false });
}

function statusPageFor(error: unknown): { path: string; params?: Record<string, string> } | null {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  // The page code did not download: almost always a cut connection (or a new version deployed meanwhile)
  if (offline || isChunkLoadError(error)) return { path: '/sin-conexion' };
  if (!(error instanceof HttpErrorResponse)) return null;
  if (error.status === 0) return { path: '/sin-conexion' };
  if (error.status === 429) {
    const segundos = readApiError(error).retryAfterSeconds;
    return { path: '/demasiados-intentos', params: segundos ? { segundos: String(segundos) } : {} };
  }
  if (error.status >= 500) {
    const ref = readApiError(error).reference;
    return { path: '/error', params: ref ? { ref } : {} };
  }
  return null;
}

// After each deploy the page code changes its file names. A tab that was already open still asks for the old
// names; the server answers with the home page instead of code and the browser cannot load it. That is not a
// lost connection: reloading brings the new version.
const RELOAD_KEY = 'aulix-recarga-version';
const RELOAD_WINDOW_MS = 20_000;

function isNewVersionError(error: unknown): boolean {
  const online = typeof navigator === 'undefined' || navigator.onLine;
  return online && isChunkLoadError(error);
}

// Reloads into the page that failed, at most once every 20 seconds (if it fails again right after, the
// connection is really down and the offline page is shown)
export function reloadOnceForNewVersion(url: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeSession(), now = Date.now(), go: (target: string) => void = (target) => window.location.assign(target)): boolean {
  try {
    const last = Number(storage?.getItem(RELOAD_KEY) ?? 0);
    if (last && now - last < RELOAD_WINDOW_MS) return false;
    storage?.setItem(RELOAD_KEY, String(now));
  } catch {
    // Without storage, reload anyway: the next failure will show the offline page through the browser itself
  }
  go(url);
  return true;
}

function safeSession(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|is not a valid JavaScript MIME type/i.test(text);
}
