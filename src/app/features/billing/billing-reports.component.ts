import { Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { FileUploadService } from '../../core/api/file-upload.service';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type {
  ChargeStatus,
  Debtor,
  OccupancyReport,
  PendingReport,
  TransactionRow,
  TransactionsReport,
} from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import {
  CHARGE_STATUS,
  PAGE_SIZE,
  REPORT_STATUS,
  SHORT_PAGE_SIZE,
  exportCsv,
  formatDate,
  formatDateTime,
  money,
  selectedServices,
  serviceListLabel,
} from './billing.ui';

type ReportTab = 'movements' | 'debtors' | 'occupancy' | 'parents';
type ParentReportFilter = 'pending' | 'all';

@Component({
  selector: 'app-billing-reports',
  imports: [PaginationComponent, PageHeaderComponent, ApiLoadStateComponent, EmptyStateComponent, ListSearchComponent, ...SELECT],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Reportes de cobros" descripcion="Movimientos, deudores, ocupación y reportes de pago de padres. Solo casilleros y transporte.">
        <app-select
          class="compacto"
          inputId="billing-reports-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        <button type="button" class="ui-btn ui-btn--secundario" [disabled]="!canExport()" (click)="exportCurrent()">Exportar CSV</button>
      </app-page-header>

      <div class="ui-tabs pestanas" role="tablist" aria-label="Reportes de cobros">
        @for (item of tabs; track item.id) {
          <button type="button" class="ui-tab" role="tab" [class.activa]="tab() === item.id" [attr.aria-selected]="tab() === item.id" (click)="tab.set(item.id)">
            {{ item.label }}
          </button>
        }
      </div>

      <div class="ui-card" style="margin-bottom: 14px">
        <div class="ui-campo">
          <label>Servicios incluidos</label>
          <div class="metodos">
            <label class="check">
              <input type="checkbox" [checked]="markBus()" (change)="markBus.set($any($event.target).checked)" />
              Bus
            </label>
            <label class="check">
              <input type="checkbox" [checked]="markLocker()" (change)="markLocker.set($any($event.target).checked)" />
              Casillero
            </label>
            <span class="chica">Ambos marcados por defecto. Los reportes nunca incluyen pensión.</span>
          </div>
        </div>
      </div>

      @switch (tab()) {
        @case ('movements') {
          <div class="filtros">
            <div class="ui-campo">
              <label for="movements-from">Desde</label>
              <input id="movements-from" class="ui-input" type="date" [value]="movementFrom()" (input)="movementFrom.set($any($event.target).value)" />
            </div>
            <div class="ui-campo">
              <label for="movements-to">Hasta</label>
              <input id="movements-to" class="ui-input" type="date" [value]="movementTo()" (input)="movementTo.set($any($event.target).value)" />
            </div>
            <div class="ui-campo">
              <label for="movements-type">Tipo</label>
              <app-select inputId="movements-type" [value]="movementType()" (valueChange)="movementType.set($any($event))">
                <app-option value="all" label="Cargos y pagos" />
                <app-option value="charges" label="Solo cargos" />
                <app-option value="payments" label="Solo pagos" />
              </app-select>
            </div>
            <div class="ui-campo">
              <label for="movements-status">Estado</label>
              <app-select inputId="movements-status" [value]="movementStatus()" (valueChange)="movementStatus.set($any($event))">
                <app-option value="all" label="Todos los estados" />
                <app-option value="pending" label="Pendiente" />
                <app-option value="partial" label="Parcial" />
                <app-option value="paid" label="Pagado" />
                <app-option value="cancelled" label="Cancelado" />
                <app-option value="active" label="Activo (pago)" />
              </app-select>
            </div>
            <button type="button" class="ui-btn ui-btn--secundario" (click)="clearMovementFilters()">Limpiar filtros</button>
          </div>

          <app-list-search
            label="Buscar por estudiante, CI, periodo o recibo"
            [value]="query()"
            [count]="transactions()?.rows?.length ?? 0"
            [total]="transactions()?.rows?.length ?? 0"
            units="movimientos"
            (valueChange)="query.set($event)"
          />

          @if (!servicesSelected().length) {
            <p class="ui-aviso">Marca Bus o Casillero para ver el reporte de movimientos.</p>
          } @else {
            <app-api-load-state [resources]="[transactionsRes]" />
            @if (transactions(); as report) {
              <div class="chips" style="margin-bottom: 12px">
                <span class="ui-badge tono-azul">Cargos: {{ report.totals.chargesCount }} · {{ money(report.totals.chargesCents) }}</span>
                <span class="ui-badge tono-lima">Pagos: {{ report.totals.paymentsCount }} · {{ money(report.totals.paymentsCents) }}</span>
              </div>
              @if (!report.rows.length) {
                <div class="ui-card">
                  <app-empty-state titulo="Sin movimientos" texto="No hay cargos ni pagos con los filtros elegidos." />
                </div>
              } @else {
                <div class="ui-card ui-tabla-contenedor">
                  <table class="ui-tabla">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Tipo</th>
                        <th>Estudiante</th>
                        <th>Descripción</th>
                        <th>Servicios</th>
                        <th class="monto">Monto</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of movementsView.visible(); track row.type + '-' + row.id) {
                        <tr [class.anulado]="row.status === 'cancelled'">
                          <td>{{ formatDate(row.date) }}</td>
                          <td>
                            <span class="ui-badge" [class]="row.type === 'charge' ? 'tono-crema' : 'tono-azul'">
                              {{ row.type === 'charge' ? 'Cargo' : 'Pago' }}
                            </span>
                          </td>
                          <td>
                            <strong>{{ row.studentName }}</strong>
                            <div class="chica">{{ row.course || '' }}</div>
                          </td>
                          <td>{{ row.description }}</td>
                          <td>{{ serviceListLabel(row.services) }}</td>
                          <td class="monto">
                            {{ money(row.amountCents) }}
                            @if (row.type === 'charge') {
                              <div class="chica">Pagado {{ money(row.paidCents ?? 0) }} · Saldo {{ money(row.balanceCents ?? 0) }}</div>
                            } @else if (row.methodLabel) {
                              <div class="chica">{{ row.methodLabel }}</div>
                            }
                          </td>
                          <td>
                            <span class="ui-badge" [class]="transactionTone(row)">{{ row.statusLabel }}</span>
                            @if (row.cancellationReason) {
                              <div class="motivo-anulado">{{ row.cancellationReason }}</div>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                  <app-pagination label="Páginas de movimientos" [pageCount]="movementsView.pageCount()" [(page)]="movementsView.page" />
                </div>
              }
            }
          }
        }

        @case ('debtors') {
          <div class="filtros">
            <div class="ui-campo">
              <label for="debtors-min-months">Meses vencidos mínimos</label>
              <input
                id="debtors-min-months"
                class="ui-input"
                type="number"
                min="0"
                max="36"
                [value]="minMonths()"
                (input)="minMonths.set(+$any($event.target).value || 0)"
              />
              <span class="ui-ayuda">0 muestra todos los saldos pendientes.</span>
            </div>
          </div>

          @if (!servicesSelected().length) {
            <p class="ui-aviso">Marca Bus o Casillero para ver el reporte de deudores.</p>
          } @else {
            <app-api-load-state [resources]="[debtorsRes]" />
            @if (debtorsRes.hasValue()) {
              <div class="chips" style="margin-bottom: 12px">
                <span class="ui-badge tono-crema">Deudores: {{ debtors().length }}</span>
                <span class="ui-badge tono-rojo">Saldo: {{ money(debtorTotals().balanceCents) }}</span>
                <span class="ui-badge tono-rojo">Vencido: {{ money(debtorTotals().overdueCents) }}</span>
              </div>
              @if (!debtors().length) {
                <div class="ui-card">
                  <app-empty-state titulo="Sin deudores" texto="No hay estudiantes con saldo pendiente para los servicios y filtros elegidos." />
                </div>
              } @else {
                <app-list-search
                  label="Buscar por estudiante, CI o curso"
                  [(value)]="debtorsView.query"
                  [count]="debtorsView.filtered().length"
                  [total]="debtors().length"
                  units="deudores"
                />
                @if (!debtorsView.visible().length) {
                  <p class="chica">Nada coincide con la búsqueda.</p>
                }
                <div class="ui-card ui-tabla-contenedor">
                  <table class="ui-tabla">
                    <thead>
                      <tr>
                        <th>Estudiante</th>
                        <th>Curso</th>
                        <th>Servicios</th>
                        <th class="monto">Cargos</th>
                        <th class="monto">Saldo</th>
                        <th class="monto">Vencido</th>
                        <th class="monto">Meses vencidos</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (debtor of debtorsView.visible(); track debtor.studentId) {
                        <tr>
                          <td>
                            <strong>{{ debtor.studentName }}</strong>
                            @if (debtor.studentCi) {
                              <div class="chica">CI {{ debtor.studentCi }}</div>
                            }
                          </td>
                          <td>{{ debtor.course || '—' }}</td>
                          <td>{{ serviceListLabel(debtor.services) }}</td>
                          <td class="monto">{{ debtor.charges }}</td>
                          <td class="monto debe">{{ money(debtor.balanceCents) }}</td>
                          <td class="monto" [class.debe]="debtor.overdueBalanceCents > 0">{{ money(debtor.overdueBalanceCents) }}</td>
                          <td class="monto">{{ debtor.monthsOverdue }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                  <app-pagination label="Páginas de deudores" [pageCount]="debtorsView.pageCount()" [(page)]="debtorsView.page" />
                </div>
              }
            }
          }
        }

        @case ('occupancy') {
          <app-api-load-state [resources]="[occupancyRes]" />
          @if (occupancy(); as data) {
            <div class="indicadores">
              <div class="indicador tono-azul">
                <small>Casilleros</small>
                <strong>{{ data.lockers.assigned }} / {{ data.lockers.total }} asignados</strong>
                <span>
                  {{ data.lockers.available }} disponibles · {{ data.lockers.maintenance }} mantenimiento · {{ data.lockers.retired }} retirados
                </span>
              </div>
              <div class="indicador tono-lima">
                <small>Transporte</small>
                <strong>{{ data.transport.activeSubscriptions }} estudiantes</strong>
                <span>
                  Capacidad total: {{ data.transport.capacity > 0 ? data.transport.capacity : 'sin límite' }}
                  @if (data.transport.unlimitedRoutes > 0) {
                    · {{ data.transport.unlimitedRoutes }} rutas sin límite
                  }
                </span>
              </div>
            </div>

            <div class="ui-card ui-tabla-contenedor">
              <h3 class="seccion-titulo">Ocupación por ruta</h3>
              @if (!data.routes.length) {
                <p class="chica">No hay rutas de transporte en esta gestión.</p>
              } @else {
                <app-list-search
                  label="Buscar por ruta"
                  [(value)]="occupancyView.query"
                  [count]="occupancyView.filtered().length"
                  [total]="data.routes.length"
                  units="rutas"
                />
                @if (!occupancyView.visible().length) {
                  <p class="chica">Nada coincide con la búsqueda.</p>
                }
                <table class="ui-tabla">
                  <thead>
                    <tr>
                      <th>Ruta</th>
                      <th>Estado</th>
                      <th class="monto">Mensualidad</th>
                      <th class="monto">Capacidad</th>
                      <th class="monto">Asignados</th>
                      <th class="monto">Cupos libres</th>
                      <th>Ocupación</th>
                      <th class="monto">Paradas</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (route of occupancyView.visible(); track route.id) {
                      <tr>
                        <td><strong>{{ route.name }}</strong></td>
                        <td>
                          <span class="ui-badge" [class]="route.active ? 'tono-lima' : 'tono-gris'">
                            {{ route.active ? 'Activa' : 'Inactiva' }}
                          </span>
                        </td>
                        <td class="monto">{{ money(route.monthlyFeeCents) }}</td>
                        <td class="monto">{{ route.capacity > 0 ? route.capacity : 'Sin límite' }}</td>
                        <td class="monto">{{ route.activeSubscriptions }}</td>
                        <td class="monto">{{ route.availableCapacity === null ? '—' : route.availableCapacity }}</td>
                        <td>
                          @if (route.occupancyPercent !== null) {
                            <div class="ui-barra tono-lima"><span [style.width.%]="route.occupancyPercent"></span></div>
                            <span class="chica">{{ route.occupancyPercent }}%</span>
                          } @else {
                            <span class="chica">Sin límite</span>
                          }
                        </td>
                        <td class="monto">{{ route.stops }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
                <app-pagination label="Páginas de rutas" [pageCount]="occupancyView.pageCount()" [(page)]="occupancyView.page" />
              }
            </div>
          }
        }

        @case ('parents') {
          <div class="filtros">
            <div class="ui-campo">
              <label for="parents-report-filter">Reportes</label>
              <app-select
                inputId="parents-report-filter"
                [value]="parentReportFilter()"
                (valueChange)="parentReportFilter.set($any($event))"
              >
                <app-option value="pending" label="Por confirmar" />
                <app-option value="all" label="Todos (por confirmar y respondidos)" />
              </app-select>
            </div>
          </div>

          <app-api-load-state [resources]="[parentReportsRes]" />
          @if (parentReportsRes.hasValue()) {
            @if (!parentReports().length) {
              <div class="ui-card">
                <app-empty-state titulo="Sin reportes de padres" texto="No hay comprobantes de pago en el estado seleccionado." />
              </div>
            } @else {
              <app-list-search
                label="Buscar por estudiante, CI, curso o recibo"
                [(value)]="parentReportsView.query"
                [count]="parentReportsView.filtered().length"
                [total]="parentReports().length"
                units="reportes"
              />
              @if (!parentReportsView.visible().length) {
                <p class="chica">Nada coincide con la búsqueda.</p>
              }
              <div class="apilado">
                @for (report of parentReportsView.visible(); track report.id) {
                  <div class="ui-card tarjeta-reporte">
                    <header>
                      <div>
                        <strong>{{ report.studentName }}</strong>
                        <div class="chica">
                          @if (report.course) {
                            {{ report.course }}
                          }
                          @if (report.studentCi) {
                            · CI {{ report.studentCi }}
                          }
                        </div>
                        <div>
                          {{ money(report.amountCents) }} · {{ report.methodLabel }} · pagado el {{ formatDate(report.paidOn) }}
                        </div>
                        <div class="chica">Reportado {{ formatDateTime(report.createdAt) }}</div>
                      </div>
                      <span class="ui-badge" [class]="reportStatus[report.status].tone">
                        {{ reportStatus[report.status].label }}
                      </span>
                    </header>
                    @if (report.note) {
                      <p>Nota del padre: {{ report.note }}</p>
                    }
                    @if (report.response) {
                      <p class="chica">Respuesta del colegio: {{ report.response }}</p>
                    }
                    @if (report.status === 'confirmed' && report.receipt) {
                      <p class="ui-aviso">Pago confirmado · Recibo {{ report.receipt }}</p>
                    }
                    <div class="acciones acciones-izq">
                      @if (report.fileId) {
                        <button type="button" class="ui-btn ui-btn--secundario" (click)="openProof(report.fileId)">Ver comprobante</button>
                      }
                      @if (report.paymentId) {
                        <button type="button" class="ui-btn ui-btn--secundario" (click)="viewReportReceipt(report.paymentId)">Ver recibo</button>
                      }
                      @if (report.status === 'pending') {
                        <button type="button" class="ui-btn ui-btn--secundario" (click)="openAnswer(report, false)">Rechazar</button>
                        <button type="button" class="ui-btn" (click)="openAnswer(report, true)">Confirmar pago</button>
                      }
                    </div>

                    @if (answerTarget(); as target) {
                      @if (target.report.id === report.id) {
                        <div class="ui-card apilado">
                          <strong>{{ target.accept ? 'Confirmar pago reportado' : 'Rechazar reporte de pago' }}</strong>
                          <p class="ui-aviso">
                            @if (target.accept) {
                              Se registrará el pago por {{ money(report.amountCents) }} con método {{ report.methodLabel }}. El monto
                              no puede superar la deuda pendiente del estudiante.
                            } @else {
                              El padre verá el reporte como rechazado. Explica brevemente el motivo.
                            }
                          </p>
                          <div class="ui-campo">
                            <label [for]="'answer-response-' + report.id">
                              {{ target.accept ? 'Mensaje para el padre (opcional)' : 'Motivo del rechazo' }}
                            </label>
                            <input
                              [id]="'answer-response-' + report.id"
                              class="ui-input"
                              maxlength="300"
                              [value]="answerResponse()"
                              (input)="answerResponse.set($any($event.target).value)"
                              [placeholder]="target.accept ? 'Ej. pago verificado en cuenta' : 'Ej. el comprobante no corresponde a este estudiante'"
                            />
                          </div>
                          @if (answerError()) {
                            <p class="ui-error" role="alert">{{ answerError() }}</p>
                          }
                          <div class="acciones">
                            <button type="button" class="ui-btn ui-btn--secundario" (click)="answerTarget.set(null)">Cancelar</button>
                            <button type="button" class="ui-btn" [disabled]="answerSaving()" (click)="submitAnswer()">
                              {{ answerSaving() ? 'Guardando…' : target.accept ? 'Confirmar pago' : 'Rechazar reporte' }}
                            </button>
                          </div>
                        </div>
                      }
                    }
                  </div>
                }
              </div>
              <app-pagination label="Páginas de reportes de padres" [pageCount]="parentReportsView.pageCount()" [(page)]="parentReportsView.page" />
            }
          }
        }
      }
    </section>
  `,
})
export class BillingReportsComponent {
  private readonly billing = inject(BillingService);
  private readonly files = inject(FileUploadService);
  private readonly notifications = inject(NotificationService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly formatDateTime = formatDateTime;
  readonly serviceListLabel = serviceListLabel;
  readonly reportStatus = REPORT_STATUS;
  readonly tabs: Array<{ id: ReportTab; label: string }> = [
    { id: 'movements', label: 'Movimientos' },
    { id: 'debtors', label: 'Deudores' },
    { id: 'occupancy', label: 'Ocupación' },
    { id: 'parents', label: 'Reportes de padres' },
  ];

  readonly tab = signal<ReportTab>(this.initialTab());
  readonly markBus = signal(this.route.snapshot.queryParamMap.get('bus') !== '0');
  readonly markLocker = signal(this.route.snapshot.queryParamMap.get('locker') !== '0');
  readonly movementFrom = signal(this.route.snapshot.queryParamMap.get('from') ?? '');
  readonly movementTo = signal(this.route.snapshot.queryParamMap.get('to') ?? '');
  readonly movementType = signal<'all' | 'charges' | 'payments'>(this.initialMovementType());
  readonly movementStatus = signal(this.initialMovementStatus());
  readonly query = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  readonly minMonths = signal(this.initialMinMonths());
  readonly parentReportFilter = signal<ParentReportFilter>(
    this.route.snapshot.queryParamMap.get('reports') === 'all' ? 'all' : 'pending',
  );
  private readonly refresh = signal(0);

  readonly answerTarget = signal<{ report: PendingReport; accept: boolean } | null>(null);
  readonly answerResponse = signal('');
  readonly answerError = signal('');
  readonly answerSaving = signal(false);

  readonly yearId = computed(() => this.years.yearId());
  readonly servicesSelected = computed(() => selectedServices(this.markLocker(), this.markBus()));

  readonly transactionsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      const services = this.servicesSelected();
      if (this.tab() !== 'movements' || !yearId || !services.length) return undefined;
      return {
        yearId,
        services,
        from: this.movementFrom(),
        to: this.movementTo(),
        type: this.movementType(),
        status: this.movementStatus(),
        q: this.query().trim(),
        refresh: this.refresh(),
      };
    },
    stream: ({ params }) =>
      params
        ? this.billing.transactions({
            schoolYearId: params.yearId,
            services: params.services,
            from: params.from || undefined,
            to: params.to || undefined,
            type: params.type === 'all' ? undefined : params.type,
            status: params.status === 'all' ? undefined : params.status,
            q: params.q || undefined,
          })
        : of(null),
  });
  readonly transactions = computed<TransactionsReport | null>(() =>
    this.transactionsRes.hasValue() ? (this.transactionsRes.value() ?? null) : null,
  );
  private readonly movements = computed(() => this.transactions()?.rows ?? []);
  readonly movementsView = createListView(this.movements, { pageSize: PAGE_SIZE });

  readonly debtorsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      const services = this.servicesSelected();
      if (this.tab() !== 'debtors' || !yearId || !services.length) return undefined;
      return { yearId, services, minMonths: this.minMonths(), refresh: this.refresh() };
    },
    stream: ({ params }) =>
      params
        ? this.billing.debtors({
            schoolYearId: params.yearId,
            services: params.services,
            minMonths: params.minMonths,
          })
        : of([]),
  });
  readonly debtors = computed<Debtor[]>(() =>
    this.debtorsRes.hasValue() ? (this.debtorsRes.value() ?? []) : [],
  );
  readonly debtorsView = createListView(this.debtors, {
    pageSize: PAGE_SIZE,
    searchText: (debtor) => `${debtor.studentName} ${debtor.studentCi} ${debtor.course ?? ''}`,
  });
  readonly debtorTotals = computed(() =>
    this.debtors().reduce(
      (totals, debtor) => ({
        balanceCents: totals.balanceCents + debtor.balanceCents,
        overdueCents: totals.overdueCents + debtor.overdueBalanceCents,
      }),
      { balanceCents: 0, overdueCents: 0 },
    ),
  );

  readonly occupancyRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (this.tab() !== 'occupancy' || !yearId) return undefined;
      return { yearId, marks: this.servicesSelected().join(','), refresh: this.refresh() };
    },
    stream: ({ params }) => (params ? this.billing.occupancy(params.yearId) : of(null)),
  });
  readonly occupancy = computed<OccupancyReport | null>(() =>
    this.occupancyRes.hasValue() ? (this.occupancyRes.value() ?? null) : null,
  );
  private readonly occupancyRoutes = computed(() => this.occupancy()?.routes ?? []);
  readonly occupancyView = createListView(this.occupancyRoutes, { pageSize: PAGE_SIZE, searchText: (route) => route.name });

  readonly parentReportsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (this.tab() !== 'parents' || !yearId) return undefined;
      return {
        yearId,
        filter: this.parentReportFilter(),
        marks: this.servicesSelected().join(','),
        refresh: this.refresh(),
      };
    },
    stream: ({ params }) => (params ? this.billing.pendingReports(params.yearId, params.filter) : of([])),
  });
  readonly parentReports = computed<PendingReport[]>(() =>
    this.parentReportsRes.hasValue() ? (this.parentReportsRes.value() ?? []) : [],
  );
  readonly parentReportsView = createListView(this.parentReports, {
    pageSize: SHORT_PAGE_SIZE,
    searchText: (report) => `${report.studentName} ${report.studentCi} ${report.course ?? ''} ${report.receipt ?? ''}`,
  });

  readonly canExport = computed(() => {
    switch (this.tab()) {
      case 'movements':
        return this.transactions() !== null;
      case 'debtors':
        return this.debtorsRes.hasValue();
      case 'occupancy':
        return this.occupancy() !== null;
      case 'parents':
        return this.parentReportsRes.hasValue();
    }
  });

  constructor() {
    effect(() => {
      const queryParams = {
        tab: this.tab() === 'movements' ? null : this.tab(),
        bus: this.markBus() ? null : '0',
        locker: this.markLocker() ? null : '0',
        from: this.movementFrom() || null,
        to: this.movementTo() || null,
        type: this.movementType() === 'all' ? null : this.movementType(),
        status: this.movementStatus() === 'all' ? null : this.movementStatus(),
        q: this.query().trim() || null,
        minMonths: this.minMonths() > 0 ? String(this.minMonths()) : null,
        reports: this.parentReportFilter() === 'all' ? 'all' : null,
      };
      const nextUrl = this.router.serializeUrl(
        this.router.createUrlTree([], { relativeTo: this.route, queryParams }),
      );
      if (nextUrl !== this.router.url) {
        void this.router.navigateByUrl(nextUrl, { replaceUrl: true });
      }
    });
  }

  private initialTab(): ReportTab {
    const value = this.route.snapshot.queryParamMap.get('tab');
    return value === 'debtors' || value === 'occupancy' || value === 'parents' ? value : 'movements';
  }

  private initialMovementType(): 'all' | 'charges' | 'payments' {
    const value = this.route.snapshot.queryParamMap.get('type');
    return value === 'charges' || value === 'payments' ? value : 'all';
  }

  private initialMovementStatus(): string {
    const value = this.route.snapshot.queryParamMap.get('status') ?? 'all';
    return ['all', 'pending', 'partial', 'paid', 'cancelled', 'active'].includes(value) ? value : 'all';
  }

  private initialMinMonths(): number {
    const value = Number(this.route.snapshot.queryParamMap.get('minMonths') ?? 0);
    return Number.isInteger(value) && value > 0 ? Math.min(value, 36) : 0;
  }

  clearMovementFilters(): void {
    this.movementFrom.set('');
    this.movementTo.set('');
    this.movementType.set('all');
    this.movementStatus.set('all');
    this.query.set('');
  }

  transactionTone(row: TransactionRow): string {
    if (row.type === 'payment') {
      return row.status === 'cancelled' ? 'tono-rojo' : 'tono-lima';
    }
    return CHARGE_STATUS[row.status as ChargeStatus]?.tone ?? 'tono-gris';
  }

  openProof(fileId: number): void {
    this.files.openInNewTab(fileId);
  }

  viewReportReceipt(paymentId: number): void {
    const slug = this.session.activeSpace()?.slug;
    const role = this.session.activeRole();
    if (!slug || !role) return;
    void this.router.navigate(['/', slug, role, 'billing', 'payments', 'receipt', paymentId]);
  }

  openAnswer(report: PendingReport, accept: boolean): void {
    this.answerError.set('');
    this.answerResponse.set('');
    this.answerTarget.set({ report, accept });
  }

  async submitAnswer(): Promise<void> {
    this.answerError.set('');
    const target = this.answerTarget();
    if (!target) return;
    const response = this.answerResponse().trim();
    if (!target.accept && !response) {
      this.answerError.set('Escribe el motivo del rechazo.');
      return;
    }
    this.answerSaving.set(true);
    try {
      const result = await firstValueFrom(
        this.billing.answerReport(target.report.id, target.accept, response || undefined),
      );
      if (target.accept) {
        this.notifications.success(
          result.receipt ? `Reporte confirmado. Pago registrado con recibo ${result.receipt}.` : 'Reporte confirmado.',
        );
      } else {
        this.notifications.success('Reporte rechazado.');
      }
      this.answerTarget.set(null);
      this.refresh.update((value) => value + 1);
    } catch (error) {
      this.answerError.set(getErrorMessage(error));
    } finally {
      this.answerSaving.set(false);
    }
  }

  exportCurrent(): void {
    const yearId = this.yearId();
    switch (this.tab()) {
      case 'movements': {
        const report = this.transactions();
        if (!report) return;
        exportCsv(
          `cobros-movimientos-${yearId}.csv`,
          ['Fecha', 'Tipo', 'Estudiante', 'CI', 'Curso', 'Descripción', 'Servicios', 'Monto', 'Estado'],
          report.rows.map((row) => [
            row.date,
            row.type === 'charge' ? 'Cargo' : 'Pago',
            row.studentName,
            row.studentCi,
            row.course ?? '',
            row.description,
            serviceListLabel(row.services),
            money(row.amountCents),
            row.statusLabel,
          ]),
        );
        return;
      }
      case 'debtors':
        exportCsv(
          `cobros-deudores-${yearId}.csv`,
          ['Estudiante', 'CI', 'Curso', 'Servicios', 'Cargos', 'Saldo', 'Vencido', 'Meses vencidos'],
          this.debtors().map((debtor) => [
            debtor.studentName,
            debtor.studentCi,
            debtor.course ?? '',
            serviceListLabel(debtor.services),
            debtor.charges,
            money(debtor.balanceCents),
            money(debtor.overdueBalanceCents),
            debtor.monthsOverdue,
          ]),
        );
        return;
      case 'occupancy': {
        const data = this.occupancy();
        if (!data) return;
        exportCsv(
          `cobros-ocupacion-${yearId}.csv`,
          ['Ruta', 'Activa', 'Mensualidad', 'Capacidad', 'Asignados', 'Cupos libres', 'Ocupación %', 'Paradas'],
          data.routes.map((route) => [
            route.name,
            route.active ? 'Sí' : 'No',
            money(route.monthlyFeeCents),
            route.capacity > 0 ? route.capacity : 'Sin límite',
            route.activeSubscriptions,
            route.availableCapacity ?? '',
            route.occupancyPercent ?? '',
            route.stops,
          ]),
        );
        return;
      }
      case 'parents':
        exportCsv(
          `cobros-reportes-padres-${yearId}.csv`,
          ['Estudiante', 'CI', 'Curso', 'Monto', 'Método', 'Fecha pagada', 'Estado', 'Recibo', 'Respuesta', 'Nota'],
          this.parentReports().map((report) => [
            report.studentName,
            report.studentCi ?? '',
            report.course ?? '',
            money(report.amountCents),
            report.methodLabel,
            report.paidOn,
            this.reportStatus[report.status].label,
            report.receipt ?? '',
            report.response ?? '',
            report.note,
          ]),
        );
        return;
    }
  }
}
