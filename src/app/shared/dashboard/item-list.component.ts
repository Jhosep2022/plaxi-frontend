import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { PaginationComponent } from '../ui/pagination.component';
import { ItemActividad, ItemLista } from './dashboard.models';

// Lista de filas con ícono, título, subtítulo y dato a la derecha.
// Sirve para "Mis clases", "Mis cursos" y "Actividad reciente" (variante 'tarjetas').
// Con [porPagina], la lista larga trae buscador y páginas.
@Component({
  selector: 'app-item-list',
  imports: [RouterLink, FaIconComponent, PaginationComponent],
  styles: `
    :host { display: flex; flex-direction: column; }
    .fila { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
    .fila:last-child { border-bottom: none; }
    :host(.tarjetas) { gap: 10px; }
    :host(.tarjetas) .fila { padding: 12px; border: 1px solid var(--line); border-radius: 12px; }
    .icono {
      width: 36px; height: 36px; display: grid; place-items: center; flex-shrink: 0;
      border-radius: 9px; background: var(--tono-bg); color: var(--tono-fg);
    }
    .texto { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .texto strong, .texto small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .texto strong { color: var(--dark-blue); font-size: 14px; }
    .texto small { color: var(--muted); font-size: 12px; }
    .meta { font-size: 13px; font-weight: bold; color: var(--dark-blue); white-space: nowrap; }
    :host(.tarjetas) .meta { color: var(--lime-strong); }
    .ir {
      width: 28px; height: 28px; display: grid; place-items: center; flex-shrink: 0;
      border: 1px solid var(--line); border-radius: 8px; color: var(--dark-blue); font-size: 11px;
    }
    .ir:hover { background: var(--lime-green); border-color: var(--lime-green); }
    .vacio { margin: 0; color: var(--muted); font-size: 13px; }
    .buscar { margin-bottom: 6px; }
    .buscar .ui-input { width: 100%; }
  `,
  template: `
    @if (conBuscador()) {
      <label class="buscar">
        <input class="ui-input" type="search" [placeholder]="'Buscar ' + nombre()" [attr.aria-label]="'Buscar ' + nombre()"
          [value]="buscar()" (input)="buscar.set($any($event.target).value); pagina.set(1)" />
      </label>
    }
    @for (item of visibles(); track $index) {
      <div class="fila" [class]="'tono-' + item.tono">
        <span class="icono"><fa-icon [icon]="item.icono" /></span>
        <span class="texto">
          <strong>{{ item.titulo }}</strong>
          <small>{{ subtitulo(item) }}</small>
        </span>
        <span class="meta">{{ item.meta }}</span>
        @if (link(item); as link) {
          <a class="ir" [routerLink]="link" [attr.aria-label]="'Abrir ' + item.titulo"><fa-icon [icon]="faChevronRight" /></a>
        }
      </div>
    } @empty {
      <p class="vacio">{{ buscar() ? 'Nada coincide con «' + buscar() + '».' : vacio() }}</p>
    }
    @if (porPagina()) {
      <app-pagination [label]="'Páginas de ' + nombre()" [pageCount]="paginas()" [page]="paginaActual()" (pageChange)="pagina.set($event)" />
    }
  `,
})
export class ItemListComponent {
  readonly items = input.required<readonly (ItemLista | ItemActividad)[]>();
  readonly vacio = input('No hay elementos para mostrar.');
  /** Cuántas filas por página; 0 muestra todas, sin buscador ni páginas. */
  readonly porPagina = input(0);
  /** Qué hay en la lista, para el buscador y las páginas («materias», «clases»). */
  readonly nombre = input('en la lista');
  readonly faChevronRight = faChevronRight;

  readonly buscar = signal('');
  readonly pagina = signal(1);
  readonly conBuscador = computed(() => this.porPagina() > 0 && this.items().length > this.porPagina());
  private readonly filtrados = computed(() => {
    const q = comparable(this.buscar());
    if (!q) return this.items();
    return this.items().filter((item) => comparable(`${item.titulo} ${this.subtitulo(item)}`).includes(q));
  });
  readonly paginas = computed(() => (this.porPagina() ? Math.max(1, Math.ceil(this.filtrados().length / this.porPagina())) : 1));
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas()));
  readonly visibles = computed(() => {
    const n = this.porPagina();
    if (!n) return this.filtrados();
    const desde = (this.paginaActual() - 1) * n;
    return this.filtrados().slice(desde, desde + n);
  });

  subtitulo(item: ItemLista | ItemActividad): string {
    return 'subtitulo' in item ? item.subtitulo : item.detalle;
  }

  link(item: ItemLista | ItemActividad): string | undefined {
    return 'link' in item ? item.link : undefined;
  }
}

const comparable = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
