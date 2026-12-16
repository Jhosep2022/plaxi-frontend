import { Component, inject, input, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { InboxComponent } from './inbox.component';
import { SentComponent } from './sent.component';

// Show the appropriate inbox and sent announcements for each role.
@Component({
  selector: 'app-announcements',
  host: { class: 'ui-pagina' },
  imports: [PageHeaderComponent, InboxComponent, SentComponent],
  template: `
    <app-page-header [miga]="role === 'direccion' ? 'Comunicación' : 'Seguimiento'" titulo="Comunicados" [descripcion]="description">
      @if (role === 'docente' || role === 'direccion') {
        <div class="ui-tabs" role="tablist">
          @if (role === 'direccion') {
            <button type="button" role="tab" class="ui-tab" [class.activa]="selectedTab() === 'enviados'" (click)="selectedTab.set('enviados')">Todos</button>
            <button type="button" role="tab" class="ui-tab" [class.activa]="selectedTab() === 'recibidos'" (click)="selectedTab.set('recibidos')">Recibidos</button>
          } @else {
            <button type="button" role="tab" class="ui-tab" [class.activa]="selectedTab() === 'recibidos'" (click)="selectedTab.set('recibidos')">Recibidos</button>
            <button type="button" role="tab" class="ui-tab" [class.activa]="selectedTab() === 'enviados'" (click)="selectedTab.set('enviados')">Enviados</button>
          }
        </div>
      }
    </app-page-header>

    @if (role !== 'padre' && role !== 'estudiante' && selectedTab() === 'enviados') {
      <app-sent-announcements [esDireccion]="role === 'direccion'" />
    } @else {
      <app-announcements-inbox [abrirId]="c()" />
    }
  `,
})
export class AnnouncementsComponent {
  // ?c= of a shared link (/comunicado/:espacio/:id): the notice to open
  readonly c = input<string>();
  // La secretaría envía y ve comunicados como la dirección
  private readonly activo = inject(SessionService).activeRole();
  readonly role = this.activo === 'secretaria' ? 'direccion' : this.activo;
  // Direction and secretary start on all the school's announcements; a shared or notice link (?c=) opens their inbox.
  // They also receive what goes to the whole school (Recibidos), so they read and confirm it like everyone else.
  readonly selectedTab = signal<'recibidos' | 'enviados'>(this.role === 'direccion' ? 'enviados' : 'recibidos');

  constructor() {
    queueMicrotask(() => {
      if (this.c()) this.selectedTab.set('recibidos');
    });
  }

  readonly description = {
    direccion: 'Envía avisos a padres, estudiantes y docentes, y revisa quién los leyó.',
    secretaria: 'Envía avisos a padres, estudiantes y docentes, y revisa quién los leyó.',
    docente: 'Avisos de la dirección y los que envías a las familias de tus cursos.',
    padre: 'Avisos de la dirección y de los docentes de tus hijos.',
    estudiante: 'Avisos de la dirección y de tus docentes.',
  }[this.role ?? 'estudiante'];
}
