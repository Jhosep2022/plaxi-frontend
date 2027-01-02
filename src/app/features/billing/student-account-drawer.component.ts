import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of, type Observable } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { getErrorMessage } from '../management/academics/academics.ui';
import { BillingAssignmentDrawerComponent } from './assignment-drawer.component';
import type { BillingService, ServiceSubscription, StudentAccount } from './billing.models';
import { BillingService as BillingApiService } from './billing.service';
import { accountLists } from './account-lists';
import {
  CHARGE_STATUS,
  PAYMENT_METHOD_LABELS,
  REPORT_STATUS,
  SERVICE_LABELS,
  SUBSCRIPTION_STATUS,
  formatDate,
  formatDateTime,
  money,
  serviceListLabel,
  todayInBolivia,
} from './billing.ui';

// Student account drawer shared by the students, lockers and transport screens.
@Component({
  selector: 'app-billing-student-account',
  imports: [ListSearchComponent, PaginationComponent, DrawerComponent, ApiLoadStateComponent, BillingAssignmentDrawerComponent],
  styleUrls: ['./billing.css'],
  template: `
    <app-drawer
      [abierto]="open()"
      [titulo]="account()?.student?.name || studentName() || 'Cuenta del estudiante'"
      [subtitulo]="account()?.student?.course ? 'Cuenta de servicios · ' + account()!.student.course : 'Cuenta de servicios del estudiante'"
      (cerrar)="close.emit()"
    >
      <app-api-load-state [resources]="[accountRes]" />
      @if (account(); as data) {
        <div class="apilado">
          <div class="chips">
            <span class="ui-badge tono-azul">{{ data.student.name }}</span>
            @if (data.student.ci) {
              <span class="chica">CI {{ data.student.ci }}</span>
            }
            <span class="chica">{{ data.student.course }}</span>
            @if (data.student.status === 'retirado') {
              <span class="ui-badge tono-rojo">Retirado</span>
            }
          </div>

          <div class="indicadores">
            <div class="indicador tono-crema">
              <small>Saldo pendiente</small>
              <strong>{{ money(data.totals.balanceCents) }}</strong>
              @if (data.totals.overdueCents > 0) {
                <span class="debe">Vencido: {{ money(data.totals.overdueCents) }}</span>
              }
            </div>
            <div class="indicador tono-lima">
              <small>Pagado</small>
              <strong>{{ money(data.totals.paidCents) }}</strong>
              <span>Total cobrado {{ money(data.totals.totalCents) }}</span>
            </div>
          </div>

          @if (canManage()) {
            <div class="acciones acciones-izq">
              @if (!data.totals.activeServices.includes('locker')) {
                <button type="button" class="ui-btn ui-btn--secundario" (click)="startAssign('locker')">Asignar casillero</button>
              }
              @if (!data.totals.activeServices.includes('transport')) {
                <button type="button" class="ui-btn ui-btn--secundario" (click)="startAssign('transport')">Asignar bus</button>
              }
            </div>
          }

          @if (actionError()) {
            <p class="ui-error" role="alert">{{ actionError() }}</p>
          }

          <section>
            <h3 class="seccion-titulo">Servicios asignados</h3>
            @if (!data.subscriptions.length) {
              <p class="chica">Todavía no tiene casillero ni bus asignados.</p>
            } @else {
              <app-list-search
                label="Buscar servicio"
                [(value)]="subscriptionsView.query"
                [count]="subscriptionsView.filtered().length"
                [total]="data.subscriptions.length"
                units="servicios"
              />
              @if (!subscriptionsView.visible().length) {
                <p class="chica">Nada coincide con la búsqueda.</p>
              }
            }
            <ul class="lista-limpia">
              @for (subscription of subscriptionsView.visible(); track subscription.id) {
                <li>
                  <div>
                    <strong>
                      {{ serviceLabels[subscription.service] }} ·
                      {{ subscription.lockerCode || subscription.routeName || '—' }}
                    </strong>
                    <span class="ui-badge" [class]="subscriptionStatus[subscription.status].tone">
                      {{ subscriptionStatus[subscription.status].label }}
                    </span>
                    <div class="chica">
                      Desde {{ formatDate(subscription.startsOn) }}
                      @if (subscription.endsOn) {
                        · {{ subscription.status === 'active' ? 'termina el' : 'hasta' }} {{ formatDate(subscription.endsOn) }}
                      }
                      · {{ money(subscription.monthlyAmountCents) }} / mes
                    </div>
                    @if (subscription.service === 'transport' && subscription.stopName) {
                      <div class="chica">Parada: {{ subscription.stopName }}</div>
                    }
                    @if (subscription.service === 'locker' && subscription.depositAmountCents > 0) {
                      <div class="chica">
                        Depósito {{ money(subscription.depositAmountCents) }}
                        {{ subscription.depositCharged ? 'cobrado' : 'pendiente' }} (no reembolsable)
                      </div>
                    }
                    @if (subscription.endReason) {
                      <div class="chica">Motivo de fin: {{ subscription.endReason }}</div>
                    }
                  </div>
                  <div class="derecha">
                    @if (subscription.status === 'active' && canManage()) {
                      <button type="button" class="ui-btn ui-btn--secundario" (click)="startEnd(subscription)">{{ subscription.endsOn ? 'Cambiar fin' : 'Finalizar' }}</button>
                    }
                    @if (subscription.status === 'active' && canCancel()) {
                      <button type="button" class="ui-btn ui-btn--texto" (click)="startCancel(subscription.id)">Cancelar asignación</button>
                    }
                  </div>

                  @if (endingId() === subscription.id) {
                    <div class="ui-card apilado" style="grid-column: 1 / -1">
                      <strong>Finalizar asignación</strong>
                      <p class="ui-aviso">
                        Se cobra el mes completo aunque termine antes de fin de mes. Los cargos de meses posteriores se
                        cancelan. Con una fecha futura, el lugar sigue ocupado hasta ese día y todavía puedes cambiarla. Con la fecha
                        de hoy o una anterior queda libre ahora mismo y no se puede deshacer.
                      </p>
                      <div class="ui-campo">
                        <label [for]="'end-date-' + subscription.id">Fecha de fin</label>
                        <input
                          [id]="'end-date-' + subscription.id"
                          class="ui-input"
                          type="date"
                          [value]="endDate()"
                          (input)="endDate.set($any($event.target).value)"
                        />
                      </div>
                      <div class="ui-campo">
                        <label [for]="'end-reason-' + subscription.id">Motivo</label>
                        <input
                          [id]="'end-reason-' + subscription.id"
                          class="ui-input"
                          maxlength="300"
                          [value]="endReason()"
                          (input)="endReason.set($any($event.target).value)"
                          placeholder="Ej. retiro del estudiante o cambio de servicio"
                        />
                      </div>
                      <div class="acciones">
                        <button type="button" class="ui-btn ui-btn--secundario" (click)="endingId.set(null)">Cancelar</button>
                        <button type="button" class="ui-btn" [disabled]="actionSaving()" (click)="submitEnd(subscription)">
                          {{ actionSaving() ? 'Guardando…' : 'Confirmar fin' }}
                        </button>
                      </div>
                    </div>
                  }

                  @if (cancellingId() === subscription.id) {
                    <div class="ui-card apilado" style="grid-column: 1 / -1">
                      <strong>Cancelar asignación (ajuste)</strong>
                      <p class="ui-aviso">
                        Solo para asignaciones creadas por error y sin pagos. Se anulan todos sus cargos. Si ya tiene pagos,
                        anula primero el pago en Pagos y recibos.
                      </p>
                      <div class="ui-campo">
                        <label [for]="'cancel-reason-' + subscription.id">Motivo</label>
                        <input
                          [id]="'cancel-reason-' + subscription.id"
                          class="ui-input"
                          maxlength="300"
                          [value]="cancelReason()"
                          (input)="cancelReason.set($any($event.target).value)"
                          placeholder="Ej. asignación duplicada"
                        />
                      </div>
                      <div class="acciones">
                        <button type="button" class="ui-btn ui-btn--secundario" (click)="cancellingId.set(null)">Volver</button>
                        <button type="button" class="ui-btn" [disabled]="actionSaving()" (click)="submitCancel(subscription)">
                          {{ actionSaving() ? 'Guardando…' : 'Cancelar asignación' }}
                        </button>
                      </div>
                    </div>
                  }
                </li>
              }
            </ul>
            <app-pagination label="Páginas de servicios" [pageCount]="subscriptionsView.pageCount()" [(page)]="subscriptionsView.page" />
          </section>

          <section>
            <h3 class="seccion-titulo">Cargos</h3>
            @if (!data.charges.length) {
              <p class="chica">Sin cargos registrados.</p>
            } @else {
              <app-list-search
                label="Buscar cargo"
                [(value)]="chargesView.query"
                [count]="chargesView.filtered().length"
                [total]="data.charges.length"
                units="cargos"
              />
              @if (!chargesView.visible().length) {
                <p class="chica">Nada coincide con la búsqueda.</p>
              }
              <div class="ui-tabla-contenedor">
                <table class="ui-tabla">
                  <thead>
                    <tr>
                      <th>Concepto</th>
                      <th>Vence</th>
                      <th class="monto">Monto</th>
                      <th class="monto">Saldo</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (charge of chargesView.visible(); track charge.id) {
                      <tr [class.anulado]="charge.status === 'cancelled'">
                        <td>
                          {{ serviceLabels[charge.service] }} · {{ charge.period }}
                          @if (charge.cancellationReason) {
                            <div class="motivo-anulado">{{ charge.cancellationReason }}</div>
                          }
                        </td>
                        <td>{{ formatDate(charge.dueDate) }}</td>
                        <td class="monto">{{ money(charge.amountCents) }}</td>
                        <td class="monto" [class.debe]="charge.balanceCents > 0">{{ money(charge.balanceCents) }}</td>
                        <td>
                          <span class="ui-badge" [class]="chargeStatus[charge.status].tone">
                            {{ chargeStatus[charge.status].label }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <app-pagination label="Páginas de cargos" [pageCount]="chargesView.pageCount()" [(page)]="chargesView.page" />
            }
          </section>

          <section>
            <h3 class="seccion-titulo">Pagos</h3>
            @if (!data.payments.length) {
              <p class="chica">Sin pagos registrados.</p>
            } @else {
              <app-list-search
                label="Buscar pago"
                [(value)]="paymentsView.query"
                [count]="paymentsView.filtered().length"
                [total]="data.payments.length"
                units="pagos"
              />
              @if (!paymentsView.visible().length) {
                <p class="chica">Nada coincide con la búsqueda.</p>
              }
              <div class="ui-tabla-contenedor">
                <table class="ui-tabla">
                  <thead>
                    <tr>
                      <th>Recibo</th>
                      <th>Fecha</th>
                      <th class="monto">Monto</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (payment of paymentsView.visible(); track payment.id) {
                      <tr [class.anulado]="payment.cancelled">
                        <td>
                          {{ payment.receipt }}
                          <div class="chica">{{ serviceListLabel(payment.services) }}</div>
                        </td>
                        <td>{{ formatDate(payment.paidOn) }}</td>
                        <td class="monto">{{ money(payment.amountCents) }}</td>
                        <td>
                          @if (payment.cancelled) {
                            <span class="ui-badge tono-rojo">Anulado</span>
                            @if (payment.cancellationReason) {
                              <div class="motivo-anulado">{{ payment.cancellationReason }}</div>
                            }
                          } @else {
                            <span class="ui-badge tono-lima">Vigente</span>
                            <div class="chica">{{ paymentMethodLabels[payment.method] }}</div>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <app-pagination label="Páginas de pagos" [pageCount]="paymentsView.pageCount()" [(page)]="paymentsView.page" />
            }
          </section>

          @if (data.reports.length) {
            <section>
              <h3 class="seccion-titulo">Reportes de pago</h3>
              <app-list-search
                label="Buscar reporte"
                [(value)]="reportsView.query"
                [count]="reportsView.filtered().length"
                [total]="data.reports.length"
                units="reportes"
              />
              @if (!reportsView.visible().length) {
                <p class="chica">Nada coincide con la búsqueda.</p>
              }
              <ul class="lista-limpia">
                @for (report of reportsView.visible(); track report.id) {
                  <li>
                    <div>
                      <strong>{{ money(report.amountCents) }} · {{ paymentMethodLabels[report.method] }}</strong>
                      <div class="chica">{{ formatDate(report.paidOn) }} · {{ formatDateTime(report.createdAt) }}</div>
                      @if (report.note) {
                        <div class="chica">{{ report.note }}</div>
                      }
                      @if (report.response) {
                        <div class="chica">Respuesta: {{ report.response }}</div>
                      }
                    </div>
                    <div class="derecha">
                      <span class="ui-badge" [class]="reportStatus[report.status].tone">
                        {{ reportStatus[report.status].label }}
                      </span>
                      @if (report.receipt) {
                        <span class="chica">{{ report.receipt }}</span>
                      }
                    </div>
                  </li>
                }
              </ul>
              <app-pagination label="Páginas de reportes" [pageCount]="reportsView.pageCount()" [(page)]="reportsView.page" />
            </section>
          }
        </div>
      }

      <ng-container pie>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="close.emit()">Cerrar</button>
      </ng-container>
    </app-drawer>

    <app-billing-assignment-drawer
      [open]="assigning()"
      [service]="assignService()"
      [schoolYearId]="schoolYearId()"
      [initialStudentId]="studentId()"
      (close)="assigning.set(false)"
      (assigned)="onAssigned()"
    />
  `,
})
export class BillingStudentAccountComponent {
  private readonly billing = inject(BillingApiService);
  private readonly notifications = inject(NotificationService);
  private readonly session = inject(SessionService);

  readonly open = input(false);
  readonly studentId = input<number | null>(null);
  readonly studentName = input('');
  readonly schoolYearId = input.required<number>();
  readonly close = output<void>();
  readonly changed = output<void>();

  readonly money = money;
  readonly formatDate = formatDate;
  readonly formatDateTime = formatDateTime;
  readonly serviceLabels = SERVICE_LABELS;
  readonly serviceListLabel = serviceListLabel;
  readonly chargeStatus = CHARGE_STATUS;
  readonly subscriptionStatus = SUBSCRIPTION_STATUS;
  readonly reportStatus = REPORT_STATUS;
  readonly paymentMethodLabels = PAYMENT_METHOD_LABELS;

  private readonly refresh = signal(0);
  readonly assigning = signal(false);
  readonly assignService = signal<BillingService>('locker');
  readonly endingId = signal<number | null>(null);
  readonly endDate = signal(todayInBolivia());
  readonly endReason = signal('');
  readonly cancellingId = signal<number | null>(null);
  readonly cancelReason = signal('');
  readonly actionSaving = signal(false);
  readonly actionError = signal('');

  readonly canManage = computed(() => this.session.activeRole() === 'secretaria');
  readonly canCancel = computed(() => this.session.activeRole() === 'direccion');

  readonly accountRes = rxResource({
    params: () => {
      const studentId = this.studentId();
      const yearId = this.schoolYearId();
      if (!this.open() || studentId === null || !yearId) return undefined;
      return { studentId, yearId, refresh: this.refresh() };
    },
    stream: ({ params }): Observable<StudentAccount | null> =>
      params ? this.billing.account(params.studentId, params.yearId) : of(null),
  });

  readonly account = computed<StudentAccount | null>(() =>
    this.accountRes.hasValue() ? (this.accountRes.value() ?? null) : null,
  );

  private readonly lists = accountLists(this.account);
  readonly subscriptionsView = this.lists.subscriptions;
  readonly chargesView = this.lists.charges;
  readonly paymentsView = this.lists.payments;
  readonly reportsView = this.lists.reports;

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.assigning.set(false);
      this.endingId.set(null);
      this.cancellingId.set(null);
      this.actionError.set('');
      this.actionSaving.set(false);
      this.refresh.update((value) => value + 1);
    });
  }

  startAssign(service: BillingService): void {
    this.assignService.set(service);
    this.assigning.set(true);
  }

  onAssigned(): void {
    this.accountRes.reload();
    this.changed.emit();
  }

  startEnd(subscription: ServiceSubscription): void {
    this.actionError.set('');
    this.cancellingId.set(null);
    this.endingId.set(subscription.id);
    this.endDate.set(subscription.endsOn ?? todayInBolivia());
    this.endReason.set(subscription.endReason ?? '');
  }

  startCancel(id: number): void {
    this.actionError.set('');
    this.endingId.set(null);
    this.cancellingId.set(id);
    this.cancelReason.set('');
  }

  async submitEnd(subscription: ServiceSubscription): Promise<void> {
    this.actionError.set('');
    const reason = this.endReason().trim();
    if (!this.endDate()) {
      this.actionError.set('Escribe la fecha de fin.');
      return;
    }
    if (!reason) {
      this.actionError.set('Escribe el motivo para finalizar la asignación.');
      return;
    }
    this.actionSaving.set(true);
    try {
      const result = await firstValueFrom(this.billing.endSubscription(subscription.id, { endsOn: this.endDate(), reason }));
      const done = result.status === 'active' ? `La asignación termina el ${formatDate(result.endsOn)}.` : 'Asignación finalizada.';
      this.notifications.success(result.cancelledCharges > 0 ? `${done} Cargos posteriores cancelados: ${result.cancelledCharges}.` : done);
      this.endingId.set(null);
      this.accountRes.reload();
      this.changed.emit();
    } catch (error) {
      this.actionError.set(getErrorMessage(error));
    } finally {
      this.actionSaving.set(false);
    }
  }

  async submitCancel(subscription: ServiceSubscription): Promise<void> {
    this.actionError.set('');
    const reason = this.cancelReason().trim();
    if (!reason) {
      this.actionError.set('Escribe el motivo de la cancelación.');
      return;
    }
    this.actionSaving.set(true);
    try {
      await firstValueFrom(this.billing.cancelSubscription(subscription.id, reason));
      this.notifications.success('Asignación cancelada.');
      this.cancellingId.set(null);
      this.accountRes.reload();
      this.changed.emit();
    } catch (error) {
      this.actionError.set(getErrorMessage(error));
    } finally {
      this.actionSaving.set(false);
    }
  }
}
