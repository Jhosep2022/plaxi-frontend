import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FileUploadService } from '../../core/api/file-upload.service';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { FilePickerComponent } from '../../shared/ui/file-picker.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type {
  BillingCharge,
  BillingReportMethod,
  ParentOverview,
  StudentAccount,
} from './billing.models';
import { accountLists } from './account-lists';
import { BillingService } from './billing.service';
import {
  CHARGE_STATUS,
  CONCEPT_LABELS,
  REPORT_STATUS,
  SERVICE_LABELS,
  formatDate,
  formatDateTime,
  money,
  serviceListLabel,
  todayInBolivia,
  toCents,
} from './billing.ui';

@Component({
  selector: 'app-parent-billing',
  imports: [
    ListSearchComponent,
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    DrawerComponent,
    FilePickerComponent,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header
        miga="Familia"
        titulo="Cobros"
        descripcion="Casilleros y transporte escolar de tus hijos: saldos, vencimientos, recibos y reportes de pago."
      />

      <app-api-load-state [resources]="[overviewRes]" />

      @if (overview(); as data) {
        @if (!data.children.length) {
          <div class="ui-card">
            <app-empty-state
              titulo="Todavía no hay cobros para mostrar"
              texto="Cuando el colegio asigne un casillero o transporte a tus hijos, aparecerán aquí. Las pensiones se consultan en Pagos."
            />
          </div>
        } @else {
          @if (data.children.length > 1) {
            <div class="ui-tabs pestanas ui-desliza" role="tablist" aria-label="Elegir hijo">
              @for (option of data.children; track option.student.id) {
                <button
                  type="button"
                  role="tab"
                  class="ui-tab"
                  [class.activa]="activeChild()?.student?.id === option.student.id"
                  [attr.aria-selected]="activeChild()?.student?.id === option.student.id"
                  (click)="selectedChildId.set(option.student.id)"
                >
                  {{ option.student.name }} · {{ option.student.course }}
                </button>
              }
            </div>
          }

          @if (activeChild(); as child) {
            <div class="apilado">
              <div class="chips">
                <strong>{{ child.student.name }}</strong>
                <span class="ui-badge tono-azul">{{ child.student.course }}</span>
                @if (child.student.ci) {
                  <span class="chica">CI {{ child.student.ci }}</span>
                }
                @if (child.student.status === 'retirado') {
                  <span class="ui-badge tono-rojo">Retirado</span>
                }
              </div>

              <div class="indicadores">
                <div class="indicador tono-crema">
                  <small>Saldo pendiente</small>
                  <strong>{{ money(child.totals.balanceCents) }}</strong>
                  <span>{{ child.totals.pendingCount }} {{ child.totals.pendingCount === 1 ? 'cargo pendiente' : 'cargos pendientes' }}</span>
                </div>
                <div class="indicador" [class]="child.totals.overdueCents > 0 ? 'tono-rojo' : 'tono-gris'">
                  <small>Vencido</small>
                  <strong>{{ money(child.totals.overdueCents) }}</strong>
                </div>
                <div class="indicador tono-lima">
                  <small>Pagado</small>
                  <strong>{{ money(child.totals.paidCents) }}</strong>
                </div>
              </div>

              <div class="bloques">
                <div class="ui-card">
                  <h3 class="seccion-titulo">Servicios activos</h3>
                  @if (!activeSubscriptions().length) {
                    <p class="chica">No tiene casillero ni bus asignados actualmente.</p>
                  } @else {
                    <ul class="lista-limpia">
                      @for (subscription of activeSubscriptions(); track subscription.id) {
                        <li>
                          <div>
                            <strong>
                              {{ serviceLabels[subscription.service] }} ·
                              {{ subscription.lockerCode || subscription.routeName || '—' }}
                            </strong>
                            <div class="chica">
                              @if (subscription.service === 'locker') {
                                {{ subscription.lockerLocation || 'Sin ubicación' }}
                              } @else {
                                {{ subscription.stopName || 'Sin parada específica' }}
                              }
                              · desde {{ formatDate(subscription.startsOn) }}
                              @if (subscription.endsOn) {
                                · termina el {{ formatDate(subscription.endsOn) }}
                              }
                            </div>
                            <div class="chica">{{ money(subscription.monthlyAmountCents) }} / mes</div>
                          </div>
                          <span class="ui-badge tono-lima">Activo</span>
                        </li>
                      }
                    </ul>
                  }
                </div>

                <div class="ui-card">
                  <h3 class="seccion-titulo">Próximos vencimientos</h3>
                  @if (!upcomingCharges().length) {
                    <p class="chica">No tienes cargos pendientes.</p>
                  } @else {
                    <ul class="lista-limpia">
                      @for (charge of upcomingCharges(); track charge.id) {
                        <li>
                          <div>
                            <strong>{{ serviceLabels[charge.service] }} · {{ conceptLabels[charge.concept] }}</strong>
                            <div class="chica">{{ charge.period }} · vence {{ formatDate(charge.dueDate) }}</div>
                          </div>
                          <div class="derecha">
                            <strong>{{ money(charge.balanceCents) }}</strong>
                            @if (charge.overdue) {
                              <span class="chica debe">Vencido</span>
                            }
                          </div>
                        </li>
                      }
                    </ul>
                  }

                  @if (child.student.status === 'activo') {
                    <div class="acciones acciones-izq">
                      <button type="button" class="ui-btn" (click)="openReport()">Reportar un pago</button>
                    </div>
                  } @else {
                    <p class="ui-aviso">El estudiante figura retirado; no se pueden enviar nuevos reportes de pago.</p>
                  }
                </div>
              </div>

              <section class="ui-card ui-tabla-contenedor">
                <h3 class="seccion-titulo">Cargos</h3>
                @if (!child.charges.length) {
                  <p class="chica">No hay cargos registrados.</p>
                } @else {
                  <app-list-search
                    label="Buscar cargo"
                    [(value)]="lists.charges.query"
                    [count]="lists.charges.filtered().length"
                    [total]="child.charges.length"
                    units="cargos"
                  />
                  @if (!lists.charges.visible().length) {
                    <p class="chica">Nada coincide con la búsqueda.</p>
                  }
                  <table class="ui-tabla">
                    <thead>
                      <tr>
                        <th>Servicio</th>
                        <th>Concepto</th>
                        <th>Periodo</th>
                        <th>Vencimiento</th>
                        <th class="monto">Monto</th>
                        <th class="monto">Pagado</th>
                        <th class="monto">Saldo</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (charge of lists.charges.visible(); track charge.id) {
                        <tr [class.anulado]="charge.status === 'cancelled'">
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
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                  <app-pagination label="Páginas de cargos" [pageCount]="lists.charges.pageCount()" [(page)]="lists.charges.page" />
                }
              </section>

              <section class="ui-card ui-tabla-contenedor">
                <h3 class="seccion-titulo">Historial de pagos</h3>
                @if (!child.payments.length) {
                  <p class="chica">Todavía no hay pagos registrados.</p>
                } @else {
                  <app-list-search
                    label="Buscar pago"
                    [(value)]="lists.payments.query"
                    [count]="lists.payments.filtered().length"
                    [total]="child.payments.length"
                    units="pagos"
                  />
                  @if (!lists.payments.visible().length) {
                    <p class="chica">Nada coincide con la búsqueda.</p>
                  }
                  <table class="ui-tabla">
                    <thead>
                      <tr>
                        <th>Recibo</th>
                        <th>Fecha</th>
                        <th>Servicios</th>
                        <th>Método</th>
                        <th class="monto">Monto</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (payment of lists.payments.visible(); track payment.id) {
                        <tr [class.anulado]="payment.cancelled">
                          <td><strong>{{ payment.receipt }}</strong></td>
                          <td>{{ formatDate(payment.paidOn) }}</td>
                          <td>{{ serviceListLabel(payment.services) }}</td>
                          <td>{{ payment.methodLabel }}</td>
                          <td class="monto">{{ money(payment.amountCents) }}</td>
                          <td>
                            @if (payment.cancelled) {
                              <span class="ui-badge tono-rojo">ANULADO</span>
                              @if (payment.cancellationReason) {
                                <div class="motivo-anulado">{{ payment.cancellationReason }}</div>
                              }
                            } @else {
                              <span class="ui-badge tono-lima">Vigente</span>
                            }
                          </td>
                          <td>
                            <button type="button" class="ui-btn ui-btn--texto" (click)="viewReceipt(payment.id)">
                              Ver recibo
                            </button>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                  <app-pagination label="Páginas de pagos" [pageCount]="lists.payments.pageCount()" [(page)]="lists.payments.page" />
                }
              </section>

              <section class="ui-card">
                <h3 class="seccion-titulo">Pagos reportados</h3>
                @if (!child.reports.length) {
                  <p class="chica">Todavía no reportaste pagos.</p>
                } @else {
                  <app-list-search
                    label="Buscar reporte"
                    [(value)]="lists.reports.query"
                    [count]="lists.reports.filtered().length"
                    [total]="child.reports.length"
                    units="reportes"
                  />
                  @if (!lists.reports.visible().length) {
                    <p class="chica">Nada coincide con la búsqueda.</p>
                  }
                  <div class="apilado">
                    @for (report of lists.reports.visible(); track report.id) {
                      <div class="tarjeta-reporte">
                        <header>
                          <div>
                            <strong>{{ money(report.amountCents) }} · {{ report.methodLabel }}</strong>
                            <div class="chica">
                              Pagado el {{ formatDate(report.paidOn) }} · enviado el {{ formatDateTime(report.createdAt) }}
                            </div>
                            @if (report.note) {
                              <div class="chica">Nota: {{ report.note }}</div>
                            }
                          </div>
                          <span class="ui-badge" [class]="reportStatus[report.status].tone">
                            {{ reportStatus[report.status].label }}
                          </span>
                        </header>
                        @if (report.response) {
                          <p class="ui-aviso">Respuesta del colegio: {{ report.response }}</p>
                        }
                        @if (report.receipt) {
                          <p class="chica">Pago confirmado con recibo {{ report.receipt }}.</p>
                        }
                        @if (report.paymentId) {
                          <div class="acciones acciones-izq">
                            <button type="button" class="ui-btn ui-btn--secundario" (click)="viewReceipt(report.paymentId)">
                              Ver recibo
                            </button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                  <app-pagination label="Páginas de reportes" [pageCount]="lists.reports.pageCount()" [(page)]="lists.reports.page" />
                }
              </section>

              <app-drawer
                [abierto]="reportOpen()"
                titulo="Reportar un pago"
                subtitulo="Sube el comprobante de tu pago por QR o transferencia. El colegio lo revisará y confirmará."
                (cerrar)="!reportSaving() && reportOpen.set(false)"
              >
                <form class="ui-form" (submit)="$event.preventDefault(); submitReport()">
                  <div class="ui-card">
                    <strong>{{ child.student.name }}</strong>
                    <div class="chica">{{ child.student.course }}</div>
                  </div>

                  <div class="ui-aviso">
                    @if (child.paymentInstructions.qr) {
                      <p><strong>QR:</strong> {{ child.paymentInstructions.qr }}</p>
                    }
                    @if (child.paymentInstructions.transfer) {
                      <p><strong>Transferencia:</strong> {{ child.paymentInstructions.transfer }}</p>
                    }
                  </div>

                  <div class="mitad">
                    <div class="ui-campo">
                      <label for="parent-billing-amount">Monto pagado en Bs</label>
                      <input
                        id="parent-billing-amount"
                        class="ui-input"
                        type="number"
                        min="0.01"
                        step="0.01"
                        [value]="reportAmount()"
                        (input)="reportAmount.set($any($event.target).value)"
                      />
                    </div>
                    <div class="ui-campo">
                      <label for="parent-billing-date">Fecha del pago</label>
                      <input
                        id="parent-billing-date"
                        class="ui-input"
                        type="date"
                        [max]="today"
                        [value]="reportPaidOn()"
                        (input)="reportPaidOn.set($any($event.target).value)"
                      />
                    </div>
                  </div>

                  <div class="ui-campo">
                    <span class="ui-etiqueta">¿Cómo pagaste?</span>
                    <div class="metodos">
                      <label class="check">
                        <input
                          type="radio"
                          name="parent-billing-method"
                          [checked]="reportMethod() === 'qr'"
                          (change)="reportMethod.set('qr')"
                        />
                        QR
                      </label>
                      <label class="check">
                        <input
                          type="radio"
                          name="parent-billing-method"
                          [checked]="reportMethod() === 'transfer'"
                          (change)="reportMethod.set('transfer')"
                        />
                        Transferencia
                      </label>
                    </div>
                  </div>

                  <div class="ui-campo">
                    <label>Comprobante</label>
                    <app-file-picker
                      inputId="parent-billing-proof"
                      label="Adjuntar comprobante"
                      hint="Foto o PDF, hasta 5 MB"
                      accept="image/*,application/pdf"
                      [selectedName]="reportFile()?.name ?? ''"
                      (filesSelected)="pickReportFile($event)"
                      (remove)="reportFile.set(null)"
                    />
                  </div>

                  <div class="ui-campo">
                    <label for="parent-billing-note">Nota <span class="ui-ayuda">(opcional)</span></label>
                    <input
                      id="parent-billing-note"
                      class="ui-input"
                      maxlength="300"
                      placeholder="Ej. pago de casillero de mayo"
                      [value]="reportNote()"
                      (input)="reportNote.set($any($event.target).value)"
                    />
                  </div>

                  @if (reportError()) {
                    <p class="ui-error" role="alert">{{ reportError() }}</p>
                  }
                </form>
                <ng-container pie>
                  <button
                    type="button"
                    class="ui-btn ui-btn--secundario"
                    [disabled]="reportSaving()"
                    (click)="reportOpen.set(false)"
                  >
                    Cancelar
                  </button>
                  <button type="button" class="ui-btn" [disabled]="reportSaving()" (click)="submitReport()">
                    {{ reportSaving() ? 'Enviando…' : 'Enviar reporte' }}
                  </button>
                </ng-container>
              </app-drawer>
            </div>
          }
        }
      }
    </section>
  `,
})
export class ParentBillingComponent {
  private readonly billing = inject(BillingService);
  private readonly files = inject(FileUploadService);
  private readonly notifications = inject(NotificationService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly formatDateTime = formatDateTime;
  readonly serviceListLabel = serviceListLabel;
  readonly serviceLabels = SERVICE_LABELS;
  readonly conceptLabels = CONCEPT_LABELS;
  readonly chargeStatus = CHARGE_STATUS;
  readonly reportStatus = REPORT_STATUS;
  readonly today = todayInBolivia();

  readonly selectedChildId = signal<number | null>(null);

  readonly reportOpen = signal(false);
  readonly reportSaving = signal(false);
  readonly reportAmount = signal('');
  readonly reportPaidOn = signal(todayInBolivia());
  readonly reportMethod = signal<BillingReportMethod>('qr');
  readonly reportNote = signal('');
  readonly reportFile = signal<File | null>(null);
  readonly reportError = signal('');

  readonly overviewRes = rxResource({
    stream: () => this.billing.parentOverview(),
  });
  readonly overview = computed<ParentOverview | null>(() =>
    this.overviewRes.hasValue() ? (this.overviewRes.value() ?? null) : null,
  );
  readonly activeChild = computed<StudentAccount | null>(() => {
    const children = this.overview()?.children ?? [];
    return children.find((child) => child.student.id === this.selectedChildId()) ?? children[0] ?? null;
  });
  readonly lists = accountLists(this.activeChild);
  readonly activeSubscriptions = computed(() =>
    (this.activeChild()?.subscriptions ?? []).filter((subscription) => subscription.status === 'active'),
  );
  readonly upcomingCharges = computed<BillingCharge[]>(() =>
    [...(this.activeChild()?.charges ?? [])]
      .filter((charge) => charge.status !== 'cancelled' && charge.balanceCents > 0)
      .sort((left, right) => left.dueDate.localeCompare(right.dueDate))
      .slice(0, 3),
  );

  openReport(): void {
    this.reportError.set('');
    this.reportAmount.set('');
    this.reportPaidOn.set(todayInBolivia());
    this.reportMethod.set('qr');
    this.reportNote.set('');
    this.reportFile.set(null);
    this.reportOpen.set(true);
  }

  pickReportFile(files: File[]): void {
    const file = files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      this.notifications.error('El comprobante debe pesar menos de 5 MB.');
      return;
    }
    this.reportError.set('');
    this.reportFile.set(file);
  }

  async submitReport(): Promise<void> {
    this.reportError.set('');
    const child = this.activeChild();
    if (!child) {
      this.reportError.set('No se encontró al estudiante.');
      return;
    }
    if (child.student.status !== 'activo') {
      this.reportError.set('El estudiante no está activo; no se puede reportar un pago.');
      return;
    }
    const amountCents = toCents(this.reportAmount());
    if (amountCents === null || amountCents <= 0) {
      this.reportError.set('Escribe el monto que pagaste.');
      return;
    }
    if (amountCents > 100_000_000) {
      this.reportError.set('El monto es demasiado alto.');
      return;
    }
    if (!this.reportPaidOn()) {
      this.reportError.set('Elige la fecha del pago.');
      return;
    }
    if (this.reportPaidOn() > todayInBolivia()) {
      this.reportError.set('La fecha del pago no puede ser futura.');
      return;
    }
    const file = this.reportFile();
    if (!file) {
      this.reportError.set('Adjunta el comprobante del pago.');
      return;
    }
    this.reportSaving.set(true);
    try {
      const fileId = await firstValueFrom(this.files.upload('billing_proof', file, child.student.id));
      await firstValueFrom(
        this.billing.createParentReport({
          studentId: child.student.id,
          amountCents,
          method: this.reportMethod(),
          paidOn: this.reportPaidOn(),
          ...(this.reportNote().trim() ? { note: this.reportNote().trim() } : {}),
          fileId,
        }),
      );
      this.notifications.success('Reporte enviado. El colegio revisará el comprobante.');
      this.reportOpen.set(false);
      this.overviewRes.reload();
    } catch (error) {
      this.reportError.set(getErrorMessage(error));
    } finally {
      this.reportSaving.set(false);
    }
  }

  viewReceipt(paymentId: number): void {
    const slug = this.session.activeSpace()?.slug;
    if (!slug) return;
    void this.router.navigate(['/', slug, 'padre', 'billing', 'receipt', paymentId]);
  }
}
