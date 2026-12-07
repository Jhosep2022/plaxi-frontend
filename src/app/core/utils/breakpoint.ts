import { DestroyRef, Signal, inject, signal } from '@angular/core';

// Same breakpoint as the bottom navigation bar: up to 768px Aulix uses the phone layout
export const CONSULTA_CELULAR = '(max-width: 768px)';

// True while the screen has the phone layout; follows rotation and window resizing.
// Must be called in an injection context (a field initializer or the constructor).
export function esPantallaCelular(): Signal<boolean> {
  const consulta = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(CONSULTA_CELULAR) : null;
  const celular = signal(consulta?.matches ?? false);
  if (consulta) {
    const cambiar = (evento: MediaQueryListEvent) => celular.set(evento.matches);
    consulta.addEventListener('change', cambiar);
    inject(DestroyRef).onDestroy(() => consulta.removeEventListener('change', cambiar));
  }
  return celular.asReadonly();
}
