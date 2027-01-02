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
import { BillingAssignmentDrawerComponent } from './assignment-drawer.component';
import type { BillingSettings, Locker, LockerStatus, LockerSummary } from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import { LOCKER_STATUS, PAGE_SIZE, amountForInput, formatDate, money, toCents } from './billing.ui';
import { BillingStudentAccountComponent } from './student-account-drawer.component';

@Component({
  selector: 'app-billing-lockers',
  imports: [
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    ListSearchComponent,
    DrawerComponent,
    BillingAssignmentDrawerComponent,
    BillingStudentAccountComponent,
    ...SELECT,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Casilleros" descripcion="Catálogo de casilleros, tarifas, depósitos y ocupación.">
        <app-select
          class="compacto"
          inputId="billing-lockers-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        @if (isDirection()) {
          <button type="button" class="ui-btn" (click)="openEditor()">Nuevo casillero</button>
        } @else if (lockersEnabled()) {
          <button type="button" class="ui-btn" (click)="openAssign(null)">Asignar casillero</button>
        }
      </app-page-header>

      <app-api-load-state [resources]="[settingsRes, lockersRes, summaryRes]" />

      @if (settingsLoaded() && !lockersEnabled()) {
        <p class="ui-aviso">
          El servicio de casilleros está deshabilitado en Ajustes. Puedes revisar el catálogo, pero no asignar estudiantes ni
          generar cargos hasta habilitarlo.
        </p>
      }

      @if (lockerSummary(); as sum) {
        <div class="chips" style="margin-bottom: 14px">
          <span class="ui-badge tono-azul">Total: {{ sum.total }}</span>
          <span class="ui-badge tono-lima">Disponibles: {{ sum.available }}</span>
          <span class="ui-badge tono-azul">Asignados: {{ sum.assigned }}</span>
          <span class="ui-badge tono-crema">Mantenimiento: {{ sum.maintenance }}</span>
          <span class="ui-badge tono-gris">Retirados: {{ sum.retired }}</span>
        </div>
      }

      <div class="filtros">
        <div class="ui-campo">
          <label for="locker-status-filter">Estado</label>
          <app-select
            inputId="locker-status-filter"
            [value]="statusFilter()"
            (valueChange)="statusFilter.set($any($event))"
          >
            <app-option value="" label="Todos los estados" />
            <app-option value="available" label="Disponible" />
            <app-option value="assigned" label="Asignado" />
            <app-option value="maintenance" label="Mantenimiento" />
            <app-option value="retired" label="Retirado" />
          </app-select>
        </div>
      </div>

      <app-list-search
        label="Buscar por código, ubicación o estudiante"
        [value]="search()"
        [count]="lockers().length"
        [total]="lockers().length"
        units="casilleros"
        (valueChange)="search.set($event)"
      />

      @if (lockersRes.hasValue() && !lockers().length) {
        <div class="ui-card">
          <app-empty-state
            titulo="No hay casilleros para mostrar"
            texto="Cambia los filtros o crea el primer casillero del colegio."
          />
        </div>
      } @else if (lockers().length) {
        <div class="ui-card ui-tabla-contenedor">
          <table class="ui-tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th>Ubicación</th>
                <th class="monto">Mensualidad</th>
                <th class="monto">Depósito</th>
                <th>Estado</th>
                <th>Estudiante actual</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (locker of view.visible(); track locker.id) {
                <tr>
                  <td>
                    <strong>{{ locker.code }}</strong>
                    @if (locker.notes) {
                      <div class="chica">{{ locker.notes }}</div>
                    }
                  </td>
                  <td>{{ locker.location || '—' }}</td>
                  <td class="monto">{{ money(locker.monthlyFeeCents) }}</td>
                  <td class="monto">{{ money(locker.depositCents) }}</td>
                  <td>
                    <span class="ui-badge" [class]="lockerStatus[locker.status].tone">
                      {{ lockerStatus[locker.status].label }}
                    </span>
                  </td>
                  <td>
                    @if (locker.studentName) {
                      <strong>{{ locker.studentName }}</strong>
                      @if (locker.course) {
                        <div class="chica">{{ locker.course }}</div>
                      }
                      @if (locker.endsOn) {
                        <div class="chica">Ocupado hasta {{ formatDate(locker.endsOn) }}</div>
                      }
                    } @else {
                      <span class="chica">—</span>
                    }
                  </td>
                  <td>
                    <div class="tabla-acciones">
                      @if (locker.studentId) {
                        <button type="button" class="ui-btn ui-btn--texto" (click)="openAccount(locker.studentId)">Ver cuenta</button>
                      }
                      @if (isDirection()) {
                        <button type="button" class="ui-btn ui-btn--texto" (click)="openEditor(locker)">Editar</button>
                        @if (locker.status === 'assigned') {
                          <span class="chica">Ocupado</span>
                        } @else {
                          @if (locker.status !== 'available') {
                            <button type="button" class="ui-btn ui-btn--texto" (click)="changeStatus(locker, 'available')">
                              {{ locker.status === 'retired' ? 'Reactivar' : 'Disponible' }}
                            </button>
                          }
                          @if (locker.status !== 'maintenance') {
                            <button type="button" class="ui-btn ui-btn--texto" (click)="changeStatus(locker, 'maintenance')">Mantenimiento</button>
                          }
                          @if (locker.status !== 'retired') {
                            <button type="button" class="ui-btn ui-btn--texto" (click)="changeStatus(locker, 'retired')">Retirar</button>
                          }
                        }
                      } @else if (isSecretary() && lockersEnabled()) {
                        @if (locker.status === 'available') {
                          <button type="button" class="ui-btn ui-btn--texto" (click)="openAssign(locker.id)">Asignar</button>
                        }
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <app-pagination label="Páginas de casilleros" [pageCount]="view.pageCount()" [(page)]="view.page" />
        </div>
      }

      <app-drawer
        [abierto]="editorOpen()"
        [titulo]="editingId() ? 'Editar casillero' : 'Nuevo casillero'"
        subtitulo="La tarifa se guarda por casillero. El depósito se cobra una sola vez al asignar y no se reembolsa."
        (cerrar)="editorOpen.set(false)"
      >
        <form class="ui-form" (submit)="$event.preventDefault(); saveLocker()">
          <div class="ui-campo">
            <label for="locker-code">Código</label>
            <input id="locker-code" class="ui-input" maxlength="30" [value]="code()" (input)="code.set($any($event.target).value)" placeholder="Ej. C-01" />
          </div>
          <div class="ui-campo">
            <label for="locker-location">Ubicación <span class="ui-ayuda">(opcional)</span></label>
            <input id="locker-location" class="ui-input" maxlength="120" [value]="location()" (input)="location.set($any($event.target).value)" placeholder="Ej. Pasillo planta baja" />
          </div>
          <div class="mitad">
            <div class="ui-campo">
              <label for="locker-fee">Mensualidad en Bs</label>
              <input id="locker-fee" class="ui-input" type="number" min="0" step="0.01" [value]="monthlyFee()" (input)="monthlyFee.set($any($event.target).value)" />
            </div>
            <div class="ui-campo">
              <label for="locker-deposit">Depósito en Bs <span class="ui-ayuda">(opcional)</span></label>
              <input id="locker-deposit" class="ui-input" type="number" min="0" step="0.01" [value]="deposit()" (input)="deposit.set($any($event.target).value)" />
            </div>
          </div>
          <div class="ui-campo">
            <label for="locker-notes">Notas <span class="ui-ayuda">(opcional)</span></label>
            <input id="locker-notes" class="ui-input" maxlength="300" [value]="notes()" (input)="notes.set($any($event.target).value)" />
          </div>
          @if (editorError()) {
            <p class="ui-error" role="alert">{{ editorError() }}</p>
          }
        </form>
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" (click)="editorOpen.set(false)">Cancelar</button>
          <button type="button" class="ui-btn" [disabled]="saving()" (click)="saveLocker()">
            {{ saving() ? 'Guardando…' : 'Guardar casillero' }}
          </button>
        </ng-container>
      </app-drawer>

      <app-billing-assignment-drawer
        [open]="assigning()"
        service="locker"
        [schoolYearId]="yearId()"
        [initialLockerId]="assignLockerId()"
        (close)="assigning.set(false)"
        (assigned)="reload()"
      />

      <app-billing-student-account
        [open]="accountOpen()"
        [studentId]="accountStudentId()"
        [schoolYearId]="yearId()"
        (close)="accountOpen.set(false)"
        (changed)="reload()"
      />
    </section>
  `,
})
export class LockersComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly notifications = inject(NotificationService);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly lockerStatus = LOCKER_STATUS;
  readonly yearId = computed(() => this.years.yearId());
  readonly isDirection = computed(() => this.session.activeRole() === 'direccion');
  readonly isSecretary = computed(() => this.session.activeRole() === 'secretaria');

  readonly statusFilter = signal<LockerStatus | ''>('');
  readonly search = signal('');
  private readonly refresh = signal(0);

  readonly editorOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly code = signal('');
  readonly location = signal('');
  readonly monthlyFee = signal('');
  readonly deposit = signal('');
  readonly notes = signal('');
  readonly saving = signal(false);
  readonly editorError = signal('');

  readonly assigning = signal(false);
  readonly assignLockerId = signal<number | null>(null);
  readonly accountOpen = signal(false);
  readonly accountStudentId = signal<number | null>(null);

  readonly settingsRes = rxResource({
    params: () => (this.yearId() ? { yearId: this.yearId(), refresh: this.refresh() } : undefined),
    stream: ({ params }) => (params ? this.billing.settings(params.yearId) : of(null)),
  });
  readonly settings = computed<BillingSettings | null>(() =>
    this.settingsRes.hasValue() ? (this.settingsRes.value() ?? null) : null,
  );
  readonly settingsLoaded = computed(() => this.settingsRes.hasValue());
  readonly lockersEnabled = computed(() => this.settings()?.lockersEnabled === true);

  readonly lockersRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (!yearId) return undefined;
      return { yearId, status: this.statusFilter(), q: this.search().trim(), refresh: this.refresh() };
    },
    stream: ({ params }) =>
      params
        ? this.billing.lockers({
            schoolYearId: params.yearId,
            status: params.status || undefined,
            q: params.q || undefined,
          })
        : of([]),
  });
  readonly lockers = computed<Locker[]>(() =>
    this.lockersRes.hasValue() ? (this.lockersRes.value() ?? []) : [],
  );
  readonly view = createListView(this.lockers, { pageSize: PAGE_SIZE });

  readonly summaryRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      return yearId && this.lockersEnabled() ? { yearId, refresh: this.refresh() } : undefined;
    },
    stream: ({ params }) => (params ? this.billing.lockerSummary(params.yearId) : of(null)),
  });
  readonly lockerSummary = computed<LockerSummary | null>(() =>
    this.summaryRes.hasValue() ? (this.summaryRes.value() ?? null) : null,
  );

  reload(): void {
    this.refresh.update((value) => value + 1);
  }

  openEditor(locker?: Locker): void {
    this.editorError.set('');
    this.editingId.set(locker?.id ?? null);
    this.code.set(locker?.code ?? '');
    this.location.set(locker?.location ?? '');
    this.monthlyFee.set(locker ? amountForInput(locker.monthlyFeeCents) : '');
    this.deposit.set(locker ? amountForInput(locker.depositCents) : '0.00');
    this.notes.set(locker?.notes ?? '');
    this.editorOpen.set(true);
  }

  async saveLocker(): Promise<void> {
    this.editorError.set('');
    const code = this.code().trim();
    if (!code) {
      this.editorError.set('Escribe el código del casillero.');
      return;
    }
    const monthlyFeeCents = toCents(this.monthlyFee());
    if (monthlyFeeCents === null) {
      this.editorError.set('Escribe una mensualidad válida.');
      return;
    }
    const depositCents = this.deposit().trim() === '' ? 0 : toCents(this.deposit());
    if (depositCents === null) {
      this.editorError.set('Escribe un depósito válido.');
      return;
    }
    const payload = {
      code,
      location: this.location().trim(),
      monthlyFeeCents,
      depositCents,
      notes: this.notes().trim(),
    };
    this.saving.set(true);
    try {
      const editingId = this.editingId();
      if (editingId === null) {
        await firstValueFrom(this.billing.createLocker(payload));
        this.notifications.success('Casillero creado.');
      } else {
        await firstValueFrom(this.billing.updateLocker(editingId, payload));
        this.notifications.success('Casillero actualizado.');
      }
      this.editorOpen.set(false);
      this.reload();
    } catch (error) {
      this.editorError.set(getErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async changeStatus(locker: Locker, status: 'available' | 'maintenance' | 'retired'): Promise<void> {
    try {
      await firstValueFrom(this.billing.setLockerStatus(locker.id, status));
      this.notifications.success(`Casillero ${locker.code}: ${LOCKER_STATUS[status].label.toLowerCase()}.`);
      this.reload();
    } catch (error) {
      this.notifications.error(getErrorMessage(error));
    }
  }

  openAssign(lockerId: number | null): void {
    this.assignLockerId.set(lockerId);
    this.assigning.set(true);
  }

  openAccount(studentId: number): void {
    this.accountStudentId.set(studentId);
    this.accountOpen.set(true);
  }
}
