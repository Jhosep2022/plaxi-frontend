import { Component } from '@angular/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';

@Component({
  selector: 'app-pensions',
  imports: [PageHeaderComponent],
  host: { class: 'ui-pagina' },
  template: `
    <app-page-header miga="Administración" titulo="Pensiones" descripcion="Control de mensualidades de estudiantes" />
    <section class="ui-card" style="padding: 1.5rem">
      <h2>Configuración de pensiones</h2>
      <p>Los montos y las cuotas de esta gestión se configuran desde dirección.</p>
    </section>
  `,
})
export class PensionsComponent {}
