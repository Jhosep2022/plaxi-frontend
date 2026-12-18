import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import type { BillingSummary } from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import { money, monthLabel } from './billing.ui';

@Component({
  selector: 'app-billing-summary',
  imports: [PageHeaderComponent, ApiLoadStateComponent, ...SELECT],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Cobros" descripcion="Casilleros y transporte escolar. La pensión se gestiona en su propio módulo.">
        <app-select
          class="compacto"
          inputId="billing-summary-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="refresh.update((value) => value + 1)">Actualizar</button>
      </app-page-header>

      <app-api-load-state [resources]="[summaryRes]" />

      @if (summary(); as s) {
        <div class="indicadores">
          <div class="indicador tono-lima">
            <small>Recaudado en {{ monthLabel(s.month) }}</small>
            <strong>{{ money(s.collectedThisMonthCents) }}</strong>
            <span>Solo casilleros y bus</span>
          </div>
          <div class="indicador tono-crema">
            <small>Saldo pendiente</small>
            <strong>{{ money(s.pendingBalanceCents) }}</strong>
            @if (s.overdueBalanceCents > 0) {
              <span class="debe">Vencido: {{ money(s.overdueBalanceCents) }}</span>
            }
          </div>
          <div class="indicador tono-azul">
            <small>Reportes de padres por confirmar</small>
            <strong>{{ s.pendingReports }}</strong>
            @if (s.pendingReports > 0) {
              <button type="button" class="ui-btn ui-btn--texto" (click)="go('reports')">Revisar reportes</button>
            }
          </div>
          @if (s.services.lockersEnabled) {
            <div class="indicador tono-azul">
              <small>Casilleros</small>
              <strong>{{ s.lockers.assigned }} / {{ s.lockers.total }} asignados</strong>
              <span>
                {{ s.lockers.available }} disponibles · {{ s.lockers.maintenance }} en mantenimiento · {{ s.lockers.retired }} retirados
              </span>
            </div>
          } @else {
            <div class="indicador tono-gris">
              <small>Casilleros</small>
              <strong>Deshabilitado</strong>
              <span>Actívalo en Ajustes</span>
            </div>
          }
          @if (s.services.transportEnabled) {
            <div class="indicador tono-lima">
              <small>Transporte</small>
              <strong>{{ s.transport.students }} estudiantes</strong>
              <span>
                {{ s.transport.activeRoutes }} de {{ s.transport.totalRoutes }} rutas activas · capacidad {{ s.transport.capacity }}
              </span>
            </div>
          } @else {
            <div class="indicador tono-gris">
              <small>Transporte</small>
              <strong>Deshabilitado</strong>
              <span>Actívalo en Ajustes</span>
            </div>
          }
        </div>

        <div class="bloques">
          <div class="ui-card">
            <h3>Operación</h3>
            <p class="chica">Asignaciones, cuentas por cobrar, pagos y recibos.</p>
            <div class="acciones acciones-izq">
              @if (isSecretary()) {
                <button type="button" class="ui-btn" (click)="go('students')">Asignar casillero o bus</button>
              }
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('payments')">Registrar pago</button>
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('students')">Alumnos y servicios</button>
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('charges')">Cuentas por cobrar</button>
            </div>
          </div>
          <div class="ui-card">
            <h3>Configuración</h3>
            <p class="chica">Precios, casilleros, rutas y paradas.</p>
            <div class="acciones acciones-izq">
              @if (isDirection()) {
                <button type="button" class="ui-btn" (click)="go('settings')">Configurar servicios</button>
              }
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('lockers')">Casilleros</button>
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('transport')">Transporte</button>
            </div>
          </div>
          <div class="ui-card">
            <h3>Reportes y caja</h3>
            <p class="chica">Movimientos, deudores, ocupación y caja del día (solo lectura).</p>
            <div class="acciones acciones-izq">
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('reports')">Reportes</button>
              <button type="button" class="ui-btn ui-btn--secundario" (click)="go('cash')">Caja</button>
            </div>
          </div>
        </div>
      }
    </section>
  `,
})
export class BillingSummaryComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly monthLabel = monthLabel;
  readonly refresh = signal(0);
  readonly isDirection = computed(() => this.session.activeRole() === 'direccion');
  readonly isSecretary = computed(() => this.session.activeRole() === 'secretaria');

  readonly summaryRes = rxResource({
    params: () => {
      const yearId = this.years.yearId();
      return yearId ? { yearId, refresh: this.refresh() } : undefined;
    },
    stream: ({ params }) => (params ? this.billing.summary(params.yearId) : of(null)),
  });

  readonly summary = computed<BillingSummary | null>(() =>
    this.summaryRes.hasValue() ? (this.summaryRes.value() ?? null) : null,
  );

  go(path: string): void {
    const slug = this.session.activeSpace()?.slug;
    const role = this.session.activeRole();
    if (!slug || !role) return;
    void this.router.navigate(['/', slug, role, 'billing', path]);
  }
}
