import { Component, input, model } from '@angular/core';

@Component({
  selector: 'app-pagination',
  host: { class: 'no-imprimir' },
  styles: `
    :host { display: block; }
    nav {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
      margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px;
    }
    .ui-btn { height: 32px; padding: 0 10px; font-size: 12px; }
  `,
  template: `
    @if (pageCount() > 1) {
      <nav [attr.aria-label]="label()">
        <button type="button" class="ui-btn ui-btn--secundario" [disabled]="page() <= 1" (click)="page.set(page() - 1)">
          Anterior
        </button>
        <span aria-live="polite">Página {{ page() }} de {{ pageCount() }}</span>
        <button type="button" class="ui-btn ui-btn--secundario" [disabled]="page() >= pageCount()" (click)="page.set(page() + 1)">
          Siguiente
        </button>
      </nav>
    }
  `,
})
export class PaginationComponent {
  readonly label = input.required<string>();
  readonly pageCount = input.required<number>();
  readonly page = model(1);
}
