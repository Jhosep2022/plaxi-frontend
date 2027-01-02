import { Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom, of, type Observable } from 'rxjs';
import { FileUploadService } from '../../core/api/file-upload.service';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { FilePickerComponent } from '../../shared/ui/file-picker.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type {
  BillingPayment,
  BillingPaymentMethod,
  BillingService as BillingServiceKind,
  BillingStudent,
  StudentAccount,
} from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import {
  PAGE_SIZE,
  amountForInput,
  formatDate,
  money,
  selectedServices,
  serviceListLabel,
  todayInBolivia,
  toCents,
  validatePaymentServices,
} from './billing.ui';

@Component({
  selector: 'app-billing-payments',
  imports: [
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    ListSearchComponent,
    DrawerComponent,
    FilePickerComponent,
    ...SELECT,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Pagos y recibos" descripcion="Registro de pagos de casilleros y transporte, recibos y anulaciones.">
        <app-select
          class="compacto"
          inputId="billing-payments-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        <button type="button" class="ui-btn" (click)="openPayment()">Registrar pago</button>
      </app-page-header>

      <app-api-load-state [resources]="[studentsRes, paymentsRes]" />

      <div class="filtros">
        <div class="ui-campo ancho">
          <label for="payments-student-filter">Estudiante</label>
          <app-select
            inputId="payments-student-filter"
            [value]="studentFilter() !== null ? '' + studentFilter() : ''"
            (valueChange)="studentFilter.set(+$event || null)"
          >
            <app-option value="" label="Todos los estudiantes" />
            @for (student of students(); track student.studentId) {
              <app-option [value]="'' + student.studentId" [label]="student.name" [hint]="student.course" />
            }
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="payments-service-filter">Servicio</label>
          <app-select inputId="payments-service-filter" [value]="serviceFilter()" (valueChange)="serviceFilter.set($any($event))">
            <app-option value="" label="Todos los servicios" />
            <app-option value="locker" label="Casillero" />
            <app-option value="transport" label="Bus" />
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="payments-method-filter">Método</label>
          <app-select inputId="payments-method-filter" [value]="methodFilter()" (valueChange)="methodFilter.set($any($event))">
            <app-option value="" label="Todos los métodos" />
            <app-option value="cash" label="Efectivo" />
            <app-option value="qr" label="QR" />
            <app-option value="transfer" label="Transferencia" />
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="payments-status-filter">Estado</label>
          <app-select inputId="payments-status-filter" [value]="statusFilter()" (valueChange)="statusFilter.set($any($event))">
            <app-option value="all" label="Todos" />
            <app-option value="active" label="Vigentes" />
            <app-option value="cancelled" label="Anulados" />
          </app-select>
        </div>
        <div class="ui-campo">
          <label for="payments-from">Pagado desde</label>
          <input id="payments-from" class="ui-input" type="date" [value]="fromDate()" (input)="fromDate.set($any($event.target).value)" />
        </div>
        <div class="ui-campo">
          <label for="payments-to">Pagado hasta</label>
          <input id="payments-to" class="ui-input" type="date" [value]="toDate()" (input)="toDate.set($any($event.target).value)" />
        </div>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="clearFilters()">Limpiar filtros</button>
      </div>

      <app-list-search
        label="Buscar por estudiante, CI, recibo o curso"
        [value]="search()"
        [count]="payments().length"
        [total]="payments().length"
        units="pagos"
        (valueChange)="search.set($event)"
      />

      @if (paymentsRes.hasValue() && !payments().length) {
        <div class="ui-card">
          <app-empty-state titulo="No hay pagos para los filtros elegidos" texto="Registra un pago o amplía los filtros de búsqueda." />
        </div>
      } @else if (payments().length) {
        <div class="ui-card ui-tabla-contenedor">
          <table class="ui-tabla">
            <thead>
              <tr>
                <th>Recibo</th>
                <th>Estudiante</th>
                <th>Fecha</th>
                <th>Servicios</th>
                <th>Método</th>
                <th class="monto">Monto</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (payment of view.visible(); track payment.id) {
                <tr [class.anulado]="payment.cancelled">
                  <td>
                    <strong>{{ payment.receipt }}</strong>
                    @if (payment.cancelled) {
                      <div><span class="ui-badge tono-rojo">ANULADO</span></div>
                    }
                  </td>
                  <td>
                    <strong>{{ payment.studentName }}</strong>
                    <div class="chica">
                      @if (payment.studentCi) {
                        CI {{ payment.studentCi }}
                      }
                      @if (payment.course) {
                        · {{ payment.course }}
                      }
                    </div>
                  </td>
                  <td>{{ formatDate(payment.paidOn) }}</td>
                  <td>{{ serviceListLabel(payment.services) }}</td>
                  <td>{{ payment.methodLabel }}</td>
                  <td class="monto">{{ money(payment.amountCents) }}</td>
                  <td>
                    @if (payment.cancelled) {
                      <span class="ui-badge tono-rojo">Anulado</span>
                      @if (payment.cancellationReason) {
                        <div class="motivo-anulado">{{ payment.cancellationReason }}</div>
                      }
                      @if (payment.cancelledByName) {
                        <div class="chica">por {{ payment.cancelledByName }}</div>
                      }
                    } @else {
                      <span class="ui-badge tono-lima">Vigente</span>
                    }
                  </td>
                  <td>
                    <div class="tabla-acciones">
                      <button type="button" class="ui-btn ui-btn--texto" (click)="viewReceipt(payment.id)">Ver recibo</button>
                      @if (isDirection() && !payment.cancelled) {
                        <button type="button" class="ui-btn ui-btn--texto" (click)="openCancel(payment)">Anular pago</button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <app-pagination label="Páginas de pagos" [pageCount]="view.pageCount()" [(page)]="view.page" />
        </div>
      }

      <app-drawer
        [abierto]="paymentOpen()"
        titulo="Registrar pago"
        subtitulo="Pago de casilleros y transporte. La pensión se registra en su propio módulo."
        (cerrar)="paymentOpen.set(false)"
      >
        <form class="ui-form" (submit)="$event.preventDefault(); registerPayment()">
          <div class="ui-campo">
            <label for="payment-student">Estudiante</label>
            <app-select
              inputId="payment-student"
              [value]="selectedStudentId() !== null ? '' + selectedStudentId() : ''"
              placeholder="Elige un estudiante"
              (valueChange)="chooseStudent(+$event || null)"
            >
              @for (student of students(); track student.studentId) {
                <app-option [value]="'' + student.studentId" [label]="student.name" [hint]="student.course" />
              }
            </app-select>
          </div>

          @if (selectedStudentId() !== null) {
            <app-api-load-state [resources]="[accountRes]" />
            @if (selectedAccount(); as account) {
              <div class="ui-card">
                <div class="chips">
                  <strong>{{ account.student.name }}</strong>
                  <span class="ui-badge tono-crema">Saldo total {{ money(account.totals.balanceCents) }}</span>
                </div>
                @if (account.totals.overdueCents > 0) {
                  <p class="chica debe">Vencido: {{ money(account.totals.overdueCents) }}</p>
                }
              </div>
            }
          }

          <div class="ui-campo">
            <label>Servicios que cubre el pago</label>
            <div class="metodos">
              <label class="check">
                <input type="checkbox" [checked]="markBus()" (change)="setBus($any($event.target).checked)" />
                Bus
              </label>
              <label class="check">
                <input type="checkbox" [checked]="markLocker()" (change)="setLocker($any($event.target).checked)" />
                Casillero
              </label>
            </div>
            <span class="ui-ayuda">Marca al menos uno. Un mismo pago puede cubrir Bus y Casillero.</span>
          </div>

          @if (selectedStudentId() !== null && accountRes.hasValue()) {
            <div class="ui-aviso">
              @if (!paymentServices().length) {
                Marca Bus y/o Casillero para calcular la deuda pendiente.
              } @else if (outstandingCents() > 0) {
                Deuda pendiente de los servicios marcados:
                <strong>{{ money(outstandingCents()) }}</strong>. Se aplica primero a los cargos más antiguos.
              } @else {
                No hay deuda pendiente para los servicios marcados.
              }
            </div>
          }

          <div class="mitad">
            <div class="ui-campo">
              <label for="payment-amount">Monto en Bs</label>
              <input
                id="payment-amount"
                class="ui-input"
                type="number"
                min="0.01"
                step="0.01"
                [value]="amount()"
                (input)="setAmount($any($event.target).value)"
              />
              <span class="ui-ayuda">No se aceptan montos mayores a la deuda ni saldos a favor.</span>
            </div>
            <div class="ui-campo">
              <label for="payment-method">Método de pago</label>
              <app-select inputId="payment-method" [value]="method()" (valueChange)="method.set($any($event))">
                <app-option value="cash" label="Efectivo" />
                <app-option value="qr" label="QR" />
                <app-option value="transfer" label="Transferencia" />
              </app-select>
            </div>
          </div>

          <div class="mitad">
            <div class="ui-campo">
              <label for="payment-date">Fecha de pago</label>
              <input
                id="payment-date"
                class="ui-input"
                type="date"
                [max]="today"
                [value]="paidOn()"
                (input)="paidOn.set($any($event.target).value)"
              />
            </div>
            <div class="ui-campo">
              <label for="payment-note">Nota <span class="ui-ayuda">(opcional)</span></label>
              <input
                id="payment-note"
                class="ui-input"
                maxlength="300"
                [value]="note()"
                (input)="note.set($any($event.target).value)"
                placeholder="Ej. pago de marzo"
              />
            </div>
          </div>

          <div class="ui-campo">
            <label>Comprobante <span class="ui-ayuda">(opcional)</span></label>
            <app-file-picker
              inputId="payment-proof"
              label="Adjuntar comprobante"
              hint="Imagen o PDF del comprobante de pago"
              [selectedName]="proofFile()?.name ?? ''"
              (filesSelected)="pickProof($event)"
              (remove)="proofFile.set(null)"
            />
          </div>

          @if (paymentWarning()) {
            <p class="ui-error" role="alert">{{ paymentWarning() }}</p>
          }
          @if (paymentError()) {
            <p class="ui-error" role="alert">{{ paymentError() }}</p>
          }
        </form>
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" [disabled]="saving()" (click)="paymentOpen.set(false)">Cancelar</button>
          <button type="button" class="ui-btn" [disabled]="saving() || !canSubmit()" (click)="registerPayment()">
            {{ saving() ? 'Registrando…' : 'Registrar pago' }}
          </button>
        </ng-container>
      </app-drawer>

      <app-drawer
        [abierto]="cancelTarget() !== null"
        titulo="Anular pago"
        subtitulo="El pago no se borra: queda marcado como ANULADO y los cargos vuelven a quedar pendientes."
        (cerrar)="cancelTarget.set(null)"
      >
        @if (cancelTarget(); as payment) {
          <form class="ui-form" (submit)="$event.preventDefault(); cancelPayment()">
            <div class="ui-card">
              <strong>{{ payment.receipt }} · {{ money(payment.amountCents) }}</strong>
              <div class="chica">{{ payment.studentName }} · {{ formatDate(payment.paidOn) }} · {{ payment.methodLabel }}</div>
            </div>
            <div class="ui-campo">
              <label for="payment-cancel-reason">Motivo de anulación</label>
              <input
                id="payment-cancel-reason"
                class="ui-input"
                maxlength="300"
                [value]="cancelReason()"
                (input)="cancelReason.set($any($event.target).value)"
                placeholder="Ej. pago duplicado o monto equivocado"
              />
            </div>
            <p class="ui-aviso">El recibo anulado seguirá disponible para consulta y auditoría.</p>
            @if (cancelError()) {
              <p class="ui-error" role="alert">{{ cancelError() }}</p>
            }
          </form>
        }
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" (click)="cancelTarget.set(null)">Volver</button>
          <button type="button" class="ui-btn" [disabled]="cancelling()" (click)="cancelPayment()">
            {{ cancelling() ? 'Anulando…' : 'Anular pago' }}
          </button>
        </ng-container>
      </app-drawer>
    </section>
  `,
})
export class BillingPaymentsComponent {
  private readonly billing = inject(BillingService);
  private readonly files = inject(FileUploadService);
  private readonly session = inject(SessionService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly serviceListLabel = serviceListLabel;
  readonly today = todayInBolivia();
  readonly yearId = computed(() => this.years.yearId());
  readonly isDirection = computed(() => this.session.activeRole() === 'direccion');

  readonly studentFilter = signal<number | null>(null);
  readonly serviceFilter = signal<BillingServiceKind | ''>('');
  readonly methodFilter = signal<BillingPaymentMethod | ''>('');
  readonly statusFilter = signal<'all' | 'active' | 'cancelled'>('all');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly search = signal('');
  private readonly refresh = signal(0);

  readonly paymentOpen = signal(false);
  readonly selectedStudentId = signal<number | null>(null);
  readonly markBus = signal(false);
  readonly markLocker = signal(false);
  readonly amount = signal('');
  readonly method = signal<BillingPaymentMethod>('cash');
  readonly paidOn = signal(todayInBolivia());
  readonly note = signal('');
  readonly proofFile = signal<File | null>(null);
  readonly saving = signal(false);
  readonly paymentError = signal('');

  readonly cancelTarget = signal<BillingPayment | null>(null);
  readonly cancelReason = signal('');
  readonly cancelError = signal('');
  readonly cancelling = signal(false);

  readonly studentsRes = rxResource({
    params: () => (this.yearId() ? { yearId: this.yearId(), refresh: this.refresh() } : undefined),
    stream: ({ params }) => (params ? this.billing.students({ schoolYearId: params.yearId }) : of([])),
  });
  readonly students = computed<BillingStudent[]>(() =>
    this.studentsRes.hasValue() ? (this.studentsRes.value() ?? []) : [],
  );

  readonly paymentsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (!yearId) return undefined;
      return {
        yearId,
        studentId: this.studentFilter(),
        service: this.serviceFilter(),
        method: this.methodFilter(),
        status: this.statusFilter(),
        from: this.fromDate(),
        to: this.toDate(),
        q: this.search().trim(),
        refresh: this.refresh(),
      };
    },
    stream: ({ params }) =>
      params
        ? this.billing.payments({
            schoolYearId: params.yearId,
            studentId: params.studentId ?? undefined,
            service: params.service || undefined,
            method: params.method || undefined,
            status: params.status,
            from: params.from || undefined,
            to: params.to || undefined,
            q: params.q || undefined,
          })
        : of([]),
  });
  readonly payments = computed<BillingPayment[]>(() =>
    this.paymentsRes.hasValue() ? (this.paymentsRes.value() ?? []) : [],
  );
  readonly view = createListView(this.payments, { pageSize: PAGE_SIZE });

  readonly accountRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      const studentId = this.selectedStudentId();
      if (!this.paymentOpen() || yearId === 0 || studentId === null) return undefined;
      return { schoolYearId: yearId, studentId };
    },
    stream: ({ params }): Observable<StudentAccount | null> =>
      params ? this.billing.account(params.studentId, params.schoolYearId) : of(null),
  });
  readonly selectedAccount = computed<StudentAccount | null>(() =>
    this.accountRes.hasValue() ? (this.accountRes.value() ?? null) : null,
  );
  readonly paymentServices = computed<BillingServiceKind[]>(() => selectedServices(this.markLocker(), this.markBus()));
  readonly outstandingCents = computed(() => {
    const account = this.selectedAccount();
    const services = this.paymentServices();
    if (!account || !services.length) return 0;
    return account.charges
      .filter((charge) => charge.status !== 'cancelled' && services.includes(charge.service))
      .reduce((total, charge) => total + Math.max(charge.balanceCents, 0), 0);
  });

  readonly paymentWarning = computed(() => {
    if (this.selectedStudentId() === null) return '';
    if (!this.accountRes.hasValue()) return '';
    const services = this.paymentServices();
    if (!services.length) return '';
    const outstanding = this.outstandingCents();
    if (outstanding <= 0) return 'No hay deuda pendiente para los servicios marcados.';
    const cents = toCents(this.amount());
    if (cents === null || cents <= 0) return 'Escribe un monto mayor a cero.';
    if (cents > outstanding) {
      return `El monto supera la deuda pendiente (${money(outstanding)}). No se permiten saldos a favor.`;
    }
    if (!this.paidOn()) return 'Elige la fecha de pago.';
    if (this.paidOn() > todayInBolivia()) return 'La fecha de pago no puede ser futura.';
    return '';
  });

  readonly canSubmit = computed(
    () =>
      this.selectedStudentId() !== null &&
      this.accountRes.hasValue() &&
      this.selectedAccount() !== null &&
      this.paymentServices().length > 0 &&
      !this.paymentWarning(),
  );

  constructor() {
    effect(() => {
      const total = this.outstandingCents();
      this.amount.set(total > 0 ? amountForInput(total) : '');
    });
  }

  reload(): void {
    this.refresh.update((value) => value + 1);
  }

  clearFilters(): void {
    this.studentFilter.set(null);
    this.serviceFilter.set('');
    this.methodFilter.set('');
    this.statusFilter.set('all');
    this.fromDate.set('');
    this.toDate.set('');
    this.search.set('');
  }

  openPayment(): void {
    this.paymentError.set('');
    this.selectedStudentId.set(null);
    this.markBus.set(false);
    this.markLocker.set(false);
    this.amount.set('');
    this.method.set('cash');
    this.paidOn.set(todayInBolivia());
    this.note.set('');
    this.proofFile.set(null);
    this.paymentOpen.set(true);
  }

  chooseStudent(studentId: number | null): void {
    if (this.selectedStudentId() !== studentId) {
      this.proofFile.set(null);
    }
    this.paymentError.set('');
    this.selectedStudentId.set(studentId);
  }

  setBus(checked: boolean): void {
    this.paymentError.set('');
    this.markBus.set(checked);
  }

  setLocker(checked: boolean): void {
    this.paymentError.set('');
    this.markLocker.set(checked);
  }

  setAmount(value: string): void {
    this.paymentError.set('');
    this.amount.set(value);
  }

  pickProof(files: File[]): void {
    this.paymentError.set('');
    this.proofFile.set(files[0] ?? null);
  }

  async registerPayment(): Promise<void> {
    this.paymentError.set('');
    const yearId = this.yearId();
    const studentId = this.selectedStudentId();
    const services = this.paymentServices();
    const serviceError = validatePaymentServices(services);
    if (!yearId || studentId === null || serviceError) {
      this.paymentError.set(serviceError ?? 'Elige un estudiante y una gestión.');
      return;
    }
    const amountCents = toCents(this.amount());
    if (amountCents === null || amountCents <= 0) {
      this.paymentError.set('Escribe un monto mayor a cero.');
      return;
    }
    if (amountCents > this.outstandingCents()) {
      this.paymentError.set('El monto supera la deuda pendiente. No se permiten saldos a favor.');
      return;
    }
    if (!this.paidOn()) {
      this.paymentError.set('Elige la fecha de pago.');
      return;
    }
    if (this.paidOn() > todayInBolivia()) {
      this.paymentError.set('La fecha de pago no puede ser futura.');
      return;
    }
    this.saving.set(true);
    try {
      let fileId: number | undefined;
      const file = this.proofFile();
      if (file) {
        fileId = await firstValueFrom(this.files.upload('billing_proof', file, studentId));
      }
      const payment = await firstValueFrom(
        this.billing.createPayment({
          schoolYearId: yearId,
          studentId,
          amountCents,
          method: this.method(),
          paidOn: this.paidOn(),
          services,
          ...(this.note().trim() ? { note: this.note().trim() } : {}),
          ...(fileId !== undefined ? { fileId } : {}),
        }),
      );
      this.notifications.success(`Pago registrado. Recibo ${payment.receipt}.`);
      this.paymentOpen.set(false);
      this.reload();
    } catch (error) {
      this.paymentError.set(getErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  viewReceipt(paymentId: number): void {
    const slug = this.session.activeSpace()?.slug;
    const role = this.session.activeRole();
    if (!slug || !role) return;
    void this.router.navigate(['/', slug, role, 'billing', 'payments', 'receipt', paymentId]);
  }

  openCancel(payment: BillingPayment): void {
    this.cancelError.set('');
    this.cancelReason.set('');
    this.cancelTarget.set(payment);
  }

  async cancelPayment(): Promise<void> {
    this.cancelError.set('');
    const payment = this.cancelTarget();
    if (!payment) return;
    const reason = this.cancelReason().trim();
    if (!reason) {
      this.cancelError.set('Escribe el motivo de la anulación.');
      return;
    }
    this.cancelling.set(true);
    try {
      const result = await firstValueFrom(this.billing.cancelPayment(payment.id, reason));
      this.notifications.success(`Pago anulado. Se recalcularon ${result.cancelledCharges} cargos.`);
      this.cancelTarget.set(null);
      this.reload();
    } catch (error) {
      this.cancelError.set(getErrorMessage(error));
    } finally {
      this.cancelling.set(false);
    }
  }
}
