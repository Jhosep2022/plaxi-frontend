import { DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, DestroyRef, inject, signal } from '@angular/core';

export function injectPrintMode() {
  const changeDetector = inject(ChangeDetectorRef);
  const destroyRef = inject(DestroyRef);
  const view = inject(DOCUMENT).defaultView;
  const printing = signal(false);

  const update = (value: boolean) => {
    printing.set(value);
    changeDetector.detectChanges();
  };
  const beforePrint = () => update(true);
  const afterPrint = () => update(false);
  view?.addEventListener('beforeprint', beforePrint);
  view?.addEventListener('afterprint', afterPrint);
  destroyRef.onDestroy(() => {
    view?.removeEventListener('beforeprint', beforePrint);
    view?.removeEventListener('afterprint', afterPrint);
  });

  return printing.asReadonly();
}
