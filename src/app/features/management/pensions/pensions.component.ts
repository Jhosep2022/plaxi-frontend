import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { SessionService } from '../../../core/auth/session.service';
import { AcademicsService } from '../../../services/academics.service';
import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { PensionConfigComponent } from './pension-config.component';

@Component({
  selector: 'app-pensions',
  imports: [PageHeaderComponent, ApiLoadStateComponent, PensionConfigComponent],
  host: { class: 'ui-pagina' },
  template: `
    <app-page-header miga="Administración" titulo="Pensiones" descripcion="Control de mensualidades de estudiantes" />
    <app-api-load-state [resources]="[years]" />
    @if (activeYear(); as year) {
      @if (isDirection) {
        <app-pension-config [gestionId]="year.id" />
      } @else {
        <section class="ui-card"><p>Dirección configura los montos y las cuotas de esta gestión.</p></section>
      }
    } @else if (years.hasValue()) {
      <section class="ui-card"><p>Activa una gestión académica para configurar las pensiones.</p></section>
    }
  `,
})
export class PensionsComponent {
  private readonly session = inject(SessionService);
  private readonly academics = inject(AcademicsService);
  readonly isDirection = this.session.activeRole() === 'direccion';
  readonly years = rxResource({ stream: () => this.academics.getAcademicYears(this.session.activeSpace()!.id), defaultValue: [] });
  readonly activeYear = computed(() => this.years.value().find((year) => year.estado === 'activa') ?? null);
}
