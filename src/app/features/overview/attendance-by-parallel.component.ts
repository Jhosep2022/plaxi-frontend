import { Component, input } from '@angular/core';
import { ItemLista } from '../../shared/dashboard/dashboard.models';
import { ItemListComponent } from '../../shared/dashboard/item-list.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { createListView } from '../../shared/ui/list-view';
import { PaginationComponent } from '../../shared/ui/pagination.component';

@Component({
  selector: 'app-attendance-by-parallel',
  imports: [ItemListComponent, ListSearchComponent, PaginationComponent],
  template: `
    @if (items().length) {
      <app-list-search label="Buscar por paralelo o nivel" [(value)]="attendance.query" />
    }
    <app-item-list
      [items]="attendance.visible()"
      [vacio]="items().length ? 'No encontramos paralelos que coincidan con tu búsqueda.' : 'Aún no hay registros de asistencia por paralelo.'"
    />
    <app-pagination label="Páginas de asistencia por paralelo" [pageCount]="attendance.pageCount()" [(page)]="attendance.page" />
  `,
})
export class AttendanceByParallelComponent {
  readonly items = input.required<ItemLista[]>();
  protected readonly attendance = createListView(this.items, { pageSize: 5, searchText: (item) => item.titulo });
}
