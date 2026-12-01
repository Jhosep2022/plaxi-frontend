import { Component, input, model } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';

@Component({
  selector: 'app-list-search',
  host: { class: 'no-imprimir' },
  imports: [FaIconComponent],
  styles: `
    :host { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 12px; }
    label { position: relative; flex: 1 1 220px; max-width: 360px; }
    fa-icon { position: absolute; inset-inline-start: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
    input { padding-inline-start: 34px; }
  `,
  template: `
    <label>
      <fa-icon [icon]="searchIcon" aria-hidden="true" />
      <input #search type="search" class="ui-input" [attr.aria-label]="label()" [placeholder]="label()"
        [value]="value()" (input)="value.set(search.value)" />
    </label>
    @if (count() !== null && total() !== null) {
      <span class="ui-ayuda" role="status">{{ count() }} de {{ total() }} {{ units() }}</span>
    }
  `,
})
export class ListSearchComponent {
  readonly label = input.required<string>();
  readonly value = model('');
  readonly count = input<number | null>(null);
  readonly total = input<number | null>(null);
  readonly units = input('resultados');
  protected readonly searchIcon = faMagnifyingGlass;
}
