import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type { BillingCharge, BillingService as BillingServiceKind } from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import {
  CHARGE_STATUS,
  CONCEPT_LABELS,
  MONTH_OPTIONS,
  PAGE_SIZE,
  SERVICE_LABELS,
  currentPeriod,
  formatDate,
  money,
  monthOptionLabel,
} from './billing.ui';

@Component({
  selector: 'app-billing-charges',
  imports: [
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    ListSearchComponent,
    DrawerComponent,
    ...SELECT,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Cuentas por cobrar" descripcion="Cargos de casilleros y transporte, pagos aplicados y saldos.">
        <app-select
          class="compacto"
          inputId="billing-charges-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        <button type="button" class="ui-btn" (click)="openGenerate()">Generar cargos del mes</button>
      </app-page-header>

      @if (generationMessage()) {
        <p class="ui-aviso" role="status">{{ generationMessage() }}</p>
      }

      <app-api-load-state [resources]="[chargesRes]" />

      <div class="filtros">
        <div class="ui-campo">
          <label for="charges-service">Servicio</label>
          <app-select inputId="charges-service" [value]="serviceFilter()" (valueChange)="serviceFilter.set($any($event))">
            <app-option value="" label="Todos los servicios" />
            <app-option value="locker" label="Casillero" />
            <app-option value="transport" label="Bus" />
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="charges-status">Estado</label>
          <app-select inputId="charges-status" [value]="statusFilter()" (valueChange)="statusFilter.set($any($event))">
            <app-option value="all" label="Todos los estados" />
            <app-option value="pending" label="Pendiente" />
            <app-option value="partial" label="Parcial" />
            <app-option value="paid" label="Pagado" />
            <app-option value="cancelled" label="Cancelado" />
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="charges-from">Vence desde</label>
          <input id="charges-from" class="ui-input" type="date" [value]="fromDate()" (input)="fromDate.set($any($event.target).value)" />
        </div>
        <div class="ui-campo">
          <label for="charges-to">Vence hasta</label>
          <input id="charges-to" class="ui-input" type="date" [value]="toDate()" (input)="toDate.set($any($event.target).value)" />
        </div>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="clearFilters()">Limpiar filtros</button>
      </div>

      <app-list-search
        label="Buscar por estudiante, CI, curso, periodo o concepto"
        [value]="search()"
        [count]="charges().length"
        [total]="charges().length"
        units="cargos"
        (valueChange)="search.set($event)"
      />

      @if (chargesRes.hasValue() && !charges().length) {
        <div class="ui-card">
          <app-empty-state titulo="No hay cargos para los filtros elegidos" texto="Genera los cargos del mes o amplía los filtros." />
        </div>
      } @else if (charges().length) {
        <div class="ui-card ui-tabla-contenedor">
          <table class="ui-tabla">
            <thead>
              <tr>
                <th>Estudiante</th>
                <th>Servicio</th>
                <th>Concepto</th>
                <th>Periodo</th>
                <th>Vencimiento</th>
                <th class="monto">Monto</th>
                <th class="monto">Pagado</th>
                <th class="monto">Saldo</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (charge of view.visible(); track charge.id) {
                <tr [class.anulado]="charge.status === 'cancelled'">
                  <td>
                    <strong>{{ charge.studentName }}</strong>
                    <div class="chica">
                      @if (charge.studentCi) {
                        CI {{ charge.studentCi }}
                      }
                      @if (charge.course) {
                        · {{ charge.course }}
                      }
                    </div>
                  </td>
                  <td>{{ serviceLabels[charge.service] }}</td>
                  <td>{{ conceptLabels[charge.concept] }}</td>
                  <td>{{ charge.period }}</td>
                  <td>{{ formatDate(charge.dueDate) }}</td>
                  <td class="monto">{{ money(charge.amountCents) }}</td>
                  <td class="monto">{{ money(charge.paidCents) }}</td>
                  <td class="monto" [class.debe]="charge.balanceCents > 0">{{ money(charge.balanceCents) }}</td>
                  <td>
                    <span class="ui-badge" [class]="chargeStatus[charge.status].tone">
                      {{ chargeStatus[charge.status].label }}
                    </span>
                    @if (charge.status === 'cancelled' && charge.cancellationReason) {
                      <div class="motivo-anulado">{{ charge.cancellationReason }}</div>
                    }
                  </td>
                  <td>
                    <div class="tabla-acciones">
                      @if (isDirection() && charge.status !== 'cancelled' && charge.paidCents === 0) {
                        <button type="button" class="ui-btn ui-btn--texto" (click)="openCancel(charge)">Anular cargo</button>
                      } @else if (isDirection() && charge.status !== 'cancelled' && charge.paidCents > 0) {
                        <span class="chica">Con pagos</span>
                      } @else {
                        <span class="chica">—</span>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <app-pagination label="Páginas de cargos" [pageCount]="view.pageCount()" [(page)]="view.page" />
        </div>
      }

      <app-drawer
        [abierto]="generateOpen()"
        titulo="Generar cargos del mes"
        subtitulo="Se crean las mensualidades de los servicios habilitados. Si ya existen, no se duplican."
        (cerrar)="generateOpen.set(false)"
      >
        <form class="ui-form" (submit)="$event.preventDefault(); generateCharges()">
          <div class="mitad">
            <div class="ui-campo">
              <label for="generate-month">Mes</label>
              <app-select inputId="generate-month" [value]="'' + generateMonth()" (valueChange)="generateMonth.set(+$event)">
                @for (month of months; track month; let index = $index) {
                  <app-option [value]="'' + (index + 1)" [label]="monthOptionLabel(index + 1)" />
                }
              </app-select>
            </div>
            <div class="ui-campo">
              <label for="generate-year">Año</label>
              <input
                id="generate-year"
                class="ui-input"
                type="number"
                min="2000"
                max="2100"
                [value]="generateYear()"
                (input)="generateYear.set(+$any($event.target).value)"
              />
            </div>
          </div>
          <p class="ui-aviso">
            La generación es idempotente: puedes repetirla sin duplicar cargos. Los estudiantes que entren a mitad de mes reciben
            el mes completo.
          </p>
          @if (generateError()) {
            <p class="ui-error" role="alert">{{ generateError() }}</p>
          }
        </form>
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" (click)="generateOpen.set(false)">Cancelar</button>
          <button type="button" class="ui-btn" [disabled]="generating()" (click)="generateCharges()">
            {{ generating() ? 'Generando…' : 'Generar cargos' }}
          </button>
        </ng-container>
      </app-drawer>

      <app-drawer
        [abierto]="cancelTarget() !== null"
        titulo="Anular cargo"
        subtitulo="Solo se pueden anular cargos sin pagos activos. El cargo queda registrado como anulado."
        (cerrar)="cancelTarget.set(null)"
      >
        @if (cancelTarget(); as charge) {
          <form class="ui-form" (submit)="$event.preventDefault(); cancelCharge()">
            <div class="ui-card">
              <strong>{{ charge.studentName }}</strong>
              <div class="chica">
                {{ serviceLabels[charge.service] }} · {{ conceptLabels[charge.concept] }} · {{ charge.period }} ·
                {{ money(charge.amountCents) }}
              </div>
            </div>
            <div class="ui-campo">
              <label for="charge-cancel-reason">Motivo de anulación</label>
              <input
                id="charge-cancel-reason"
                class="ui-input"
                maxlength="300"
                [value]="cancelReason()"
                (input)="cancelReason.set($any($event.target).value)"
                placeholder="Ej. beca, exoneración o error de asignación"
              />
            </div>
            <p class="ui-aviso">Esta acción no se puede deshacer. Si el estudiante ya pagó, primero anula el pago.</p>
            @if (cancelError()) {
              <p class="ui-error" role="alert">{{ cancelError() }}</p>
            }
          </form>
        }
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" (click)="cancelTarget.set(null)">Volver</button>
          <button type="button" class="ui-btn" [disabled]="cancelling()" (click)="cancelCharge()">
            {{ cancelling() ? 'Anulando…' : 'Anular cargo' }}
          </button>
        </ng-container>
      </app-drawer>
    </section>
  `,
})
export class BillingChargesComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly notifications = inject(NotificationService);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly serviceLabels = SERVICE_LABELS;
  readonly conceptLabels = CONCEPT_LABELS;
  readonly chargeStatus = CHARGE_STATUS;
  readonly months = MONTH_OPTIONS;
  readonly monthOptionLabel = monthOptionLabel;
  readonly yearId = computed(() => this.years.yearId());
  readonly isDirection = computed(() => this.session.activeRole() === 'direccion');

  readonly serviceFilter = signal<BillingServiceKind | ''>('');
  readonly statusFilter = signal('all');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly search = signal('');
  private readonly refresh = signal(0);

  readonly generationMessage = signal('');
  readonly generateOpen = signal(false);
  readonly generateYear = signal(currentPeriod().year);
  readonly generateMonth = signal(currentPeriod().month);
  readonly generating = signal(false);
  readonly generateError = signal('');

  readonly cancelTarget = signal<BillingCharge | null>(null);
  readonly cancelReason = signal('');
  readonly cancelError = signal('');
  readonly cancelling = signal(false);

  readonly chargesRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (!yearId) return undefined;
      return {
        yearId,
        service: this.serviceFilter(),
        status: this.statusFilter(),
        from: this.fromDate(),
        to: this.toDate(),
        q: this.search().trim(),
        refresh: this.refresh(),
      };
    },
    stream: ({ params }) =>
      params
        ? this.billing.charges({
            schoolYearId: params.yearId,
            service: params.service || undefined,
            status: params.status,
            from: params.from || undefined,
            to: params.to || undefined,
            q: params.q || undefined,
          })
        : of([]),
  });
  readonly charges = computed<BillingCharge[]>(() =>
    this.chargesRes.hasValue() ? (this.chargesRes.value() ?? []) : [],
  );
  readonly view = createListView(this.charges, { pageSize: PAGE_SIZE });

  reload(): void {
    this.refresh.update((value) => value + 1);
  }

  clearFilters(): void {
    this.serviceFilter.set('');
    this.statusFilter.set('all');
    this.fromDate.set('');
    this.toDate.set('');
    this.search.set('');
  }

  openGenerate(): void {
    this.generateError.set('');
    this.generateOpen.set(true);
  }

  async generateCharges(): Promise<void> {
    this.generateError.set('');
    const yearId = this.yearId();
    const periodYear = this.generateYear();
    const periodMonth = this.generateMonth();
    if (!yearId) {
      this.generateError.set('Elige una gestión.');
      return;
    }
    if (!Number.isInteger(periodYear) || periodYear < 2000 || periodYear > 2100) {
      this.generateError.set('Escribe un año válido.');
      return;
    }
    if (!Number.isInteger(periodMonth) || periodMonth < 1 || periodMonth > 12) {
      this.generateError.set('Elige un mes válido.');
      return;
    }
    this.generating.set(true);
    try {
      const result = await firstValueFrom(
        this.billing.generateCharges({ schoolYearId: yearId, periodYear, periodMonth }),
      );
      this.generationMessage.set(
        `Cargos de ${monthOptionLabel(periodMonth).toLowerCase()} ${periodYear}: ${result.created} nuevos, ${result.existing} ya existían.`,
      );
      this.notifications.success(
        result.created > 0 ? `Se generaron ${result.created} cargos nuevos.` : 'No hubo cargos nuevos por generar.',
      );
      this.generateOpen.set(false);
      this.reload();
    } catch (error) {
      this.generateError.set(getErrorMessage(error));
    } finally {
      this.generating.set(false);
    }
  }

  openCancel(charge: BillingCharge): void {
    this.cancelError.set('');
    this.cancelReason.set('');
    this.cancelTarget.set(charge);
  }

  async cancelCharge(): Promise<void> {
    this.cancelError.set('');
    const charge = this.cancelTarget();
    if (!charge) return;
    const reason = this.cancelReason().trim();
    if (!reason) {
      this.cancelError.set('Escribe el motivo de la anulación.');
      return;
    }
    this.cancelling.set(true);
    try {
      await firstValueFrom(this.billing.cancelCharge(charge.id, reason));
      this.notifications.success('Cargo anulado.');
      this.cancelTarget.set(null);
      this.reload();
    } catch (error) {
      this.cancelError.set(getErrorMessage(error));
    } finally {
      this.cancelling.set(false);
    }
  }
}
