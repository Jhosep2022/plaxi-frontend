import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type { BillingService, Locker, TransportRoute } from './billing.models';
import { BillingService as BillingApiService, BillingYearStore } from './billing.service';
import { money, monthsToCharge, todayInBolivia } from './billing.ui';

// Reusable assignment drawer for a locker or a bus place (secretaría). It creates the subscription and its first charges.
@Component({
  selector: 'app-billing-assignment-drawer',
  imports: [DrawerComponent, ApiLoadStateComponent, ...SELECT],
  styleUrls: ['./billing.css'],
  template: `
    <app-drawer
      [abierto]="open()"
      [titulo]="service() === 'locker' ? 'Asignar casillero' : 'Asignar bus'"
      subtitulo="La secretaría registra la asignación. Se cobra desde el mes de inicio, completo."
      (cerrar)="close.emit()"
    >
      <app-api-load-state [resources]="[studentsRes, catalogResource()]" />
      <form id="billing-assignment-form" class="ui-form" (submit)="$event.preventDefault(); save()">
        <div class="ui-campo">
          <label for="assignment-student">Estudiante</label>
          <app-select
            inputId="assignment-student"
            [value]="studentId() !== null ? '' + studentId() : ''"
            [disabled]="!!initialStudentId()"
            placeholder="Elige un estudiante"
            (valueChange)="studentId.set(+$event || null)"
          >
            @for (student of students(); track student.studentId) {
              <app-option [value]="'' + student.studentId" [label]="student.name" [hint]="student.course" />
            }
          </app-select>
          @if (studentsRes.hasValue() && !students().length) {
            <span class="ui-ayuda">No hay estudiantes activos sin este servicio.</span>
          }
        </div>

        @if (service() === 'locker') {
          <div class="ui-campo">
            <label for="assignment-locker">Casillero disponible</label>
            <app-select
              inputId="assignment-locker"
              [value]="lockerId() !== null ? '' + lockerId() : ''"
              [disabled]="!!initialLockerId()"
              placeholder="Elige un casillero"
              (valueChange)="lockerId.set(+$event || null)"
            >
              @for (locker of lockers(); track locker.id) {
                <app-option [value]="'' + locker.id" [label]="locker.code" [hint]="money(locker.monthlyFeeCents) + (locker.location ? ' · ' + locker.location : '')" />
              }
            </app-select>
            @if (selectedLocker(); as locker) {
              <span class="ui-ayuda">
                Mensualidad {{ money(locker.monthlyFeeCents) }} · depósito {{ money(locker.depositCents) }} (no reembolsable)
              </span>
            }
          </div>
        } @else {
          <div class="ui-campo">
            <label for="assignment-route">Ruta de transporte</label>
            <app-select
              inputId="assignment-route"
              [value]="routeId() !== null ? '' + routeId() : ''"
              [disabled]="!!initialRouteId()"
              placeholder="Elige una ruta"
              (valueChange)="chooseRoute(+$event || null)"
            >
              @for (route of routes(); track route.id) {
                <app-option
                  [value]="'' + route.id"
                  [label]="route.name"
                  [hint]="money(route.monthlyFeeCents) + (route.availableCapacity !== null ? ' · ' + route.availableCapacity + ' cupos' : '')"
                  [disabled]="route.availableCapacity === 0"
                />
              }
            </app-select>
            @if (selectedRoute(); as route) {
              @if (route.availableCapacity === 0) {
                <span class="ui-error">La ruta está llena.</span>
              } @else if (route.availableCapacity !== null) {
                <span class="ui-ayuda">Cupos disponibles: {{ route.availableCapacity }} de {{ route.capacity }}.</span>
              }
            }
          </div>
          <div class="ui-campo">
            <label for="assignment-stop">Parada <span class="ui-ayuda">(opcional, sin costo adicional)</span></label>
            <app-select
              inputId="assignment-stop"
              [value]="stopId() !== null ? '' + stopId() : '0'"
              placeholder="Sin parada específica"
              [disabled]="!selectedRoute()"
              (valueChange)="stopId.set(+$event || null)"
            >
              <app-option value="0" label="Sin parada específica" />
              @for (stop of activeStops(); track stop.id) {
                <app-option [value]="'' + stop.id" [label]="stop.name" [hint]="stop.pickupTime ?? ''" />
              }
            </app-select>
          </div>
        }

        <div class="ui-campo">
          <label for="assignment-starts">Fecha de inicio</label>
          <input
            id="assignment-starts"
            class="ui-input"
            type="date"
            [min]="year() ? year()!.anio + '-01-01' : ''"
            [value]="startsOn()"
            (input)="startsOn.set($any($event.target).value)"
          />
        </div>

        <p class="ui-aviso">
          Si la asignación empieza después del día 1 del mes, se cobra el mes completo. Si el estudiante cambia de servicio o
          casillero, finaliza la asignación actual y crea una nueva.
          @if (service() === 'locker') {
            El depósito del casillero no es reembolsable y se cobra una sola vez.
          }
        </p>

        <div class="ui-campo">
          <label for="assignment-notes">Notas <span class="ui-ayuda">(opcional)</span></label>
          <input
            id="assignment-notes"
            class="ui-input"
            maxlength="300"
            [value]="notes()"
            (input)="notes.set($any($event.target).value)"
            placeholder="Ej. asignado por secretaría"
          />
        </div>

        @if (estimatedTotalCents() > 0) {
          <div class="ui-card">
            <div class="chips">
              <strong>Al guardar se cobrará</strong>
              <span class="ui-badge tono-lima">{{ money(estimatedTotalCents()) }}</span>
            </div>
            <p class="chica">Incluye {{ chargedMonths() === 1 ? 'la mensualidad del mes de inicio' : chargedMonths() + ' mensualidades, desde el mes de inicio hasta hoy' }}{{ service() === 'locker' ? ' y el depósito no reembolsable' : '' }}.</p>
          </div>
        }
        @if (errorMessage()) {
          <p class="ui-error" role="alert">{{ errorMessage() }}</p>
        }
      </form>

      <ng-container pie>
        <button type="button" class="ui-btn ui-btn--secundario" [disabled]="saving()" (click)="close.emit()">Cancelar</button>
        <button type="submit" form="billing-assignment-form" class="ui-btn" [disabled]="saving() || !canSubmit()">
          {{ saving() ? 'Guardando…' : 'Asignar' }}
        </button>
      </ng-container>
    </app-drawer>
  `,
})
export class BillingAssignmentDrawerComponent {
  private readonly billing = inject(BillingApiService);
  private readonly notifications = inject(NotificationService);
  private readonly years = inject(BillingYearStore);

  readonly open = input(false);
  readonly service = input<BillingService>('locker');
  readonly schoolYearId = input.required<number>();
  readonly initialStudentId = input<number | null>(null);
  readonly initialLockerId = input<number | null>(null);
  readonly initialRouteId = input<number | null>(null);
  readonly close = output<void>();
  readonly assigned = output<void>();

  readonly money = money;
  readonly year = computed(() => this.years.years().find((year) => year.id === this.schoolYearId()));
  private readonly refresh = signal(0);

  readonly studentId = signal<number | null>(null);
  readonly lockerId = signal<number | null>(null);
  readonly routeId = signal<number | null>(null);
  readonly stopId = signal<number | null>(null);
  readonly startsOn = signal(todayInBolivia());
  readonly notes = signal('');
  readonly saving = signal(false);
  readonly errorMessage = signal('');

  readonly studentsRes = rxResource({
    params: () =>
      this.open() && this.schoolYearId()
        ? { open: this.open(), schoolYearId: this.schoolYearId(), service: this.service(), refresh: this.refresh() }
        : undefined,
    stream: ({ params }) =>
      params
        ? this.billing.students({ schoolYearId: params.schoolYearId, service: params.service, status: 'none' })
        : of([]),
  });

  readonly lockersRes = rxResource({
    params: () =>
      this.open() && this.service() === 'locker' ? { refresh: this.refresh() } : undefined,
    stream: ({ params }) => (params ? this.billing.lockers({ status: 'available' }) : of([])),
  });

  readonly routesRes = rxResource({
    params: () =>
      this.open() && this.service() === 'transport' && this.schoolYearId()
        ? { schoolYearId: this.schoolYearId(), refresh: this.refresh() }
        : undefined,
    stream: ({ params }) => (params ? this.billing.transportRoutes(params.schoolYearId, true) : of([])),
  });

  readonly catalogResource = computed(() => (this.service() === 'locker' ? this.lockersRes : this.routesRes));
  readonly students = computed(() =>
    this.studentsRes.hasValue() ? (this.studentsRes.value() ?? []).filter((student) => student.enrollmentStatus === 'activo') : [],
  );
  readonly lockers = computed<Locker[]>(() => (this.lockersRes.hasValue() ? (this.lockersRes.value() ?? []) : []));
  readonly routes = computed<TransportRoute[]>(() => (this.routesRes.hasValue() ? (this.routesRes.value() ?? []) : []));
  readonly selectedLocker = computed(() => this.lockers().find((locker) => locker.id === this.lockerId()) ?? null);
  readonly selectedRoute = computed(() => this.routes().find((route) => route.id === this.routeId()) ?? null);
  readonly activeStops = computed(() => (this.selectedRoute()?.stops ?? []).filter((stop) => stop.active));

  readonly chargedMonths = computed(() => {
    const startsOn = this.startsOn();
    return startsOn ? monthsToCharge(startsOn, todayInBolivia(), this.year()) : 1;
  });

  readonly estimatedTotalCents = computed(() => {
    if (this.service() === 'locker') {
      const locker = this.selectedLocker();
      return locker ? locker.monthlyFeeCents * this.chargedMonths() + locker.depositCents : 0;
    }
    return (this.selectedRoute()?.monthlyFeeCents ?? 0) * this.chargedMonths();
  });

  readonly canSubmit = computed(() => {
    if (this.studentId() === null || !this.startsOn()) return false;
    if (this.service() === 'locker') return this.lockerId() !== null;
    const route = this.selectedRoute();
    return !!route && route.availableCapacity !== 0;
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.studentId.set(this.initialStudentId());
      this.lockerId.set(this.initialLockerId());
      this.routeId.set(this.initialRouteId());
      this.stopId.set(null);
      this.startsOn.set(todayInBolivia());
      this.notes.set('');
      this.errorMessage.set('');
      this.refresh.update((value) => value + 1);
    });
  }

  chooseRoute(routeId: number | null): void {
    this.routeId.set(routeId);
    this.stopId.set(null);
  }

  async save(): Promise<void> {
    this.errorMessage.set('');
    const studentId = this.studentId();
    const startsOn = this.startsOn();
    if (studentId === null) {
      this.errorMessage.set('Elige un estudiante.');
      return;
    }
    if (!startsOn) {
      this.errorMessage.set('Escribe la fecha de inicio.');
      return;
    }
    const service = this.service();
    let payload: Parameters<BillingApiService['createSubscription']>[0];
    if (service === 'locker') {
      const lockerId = this.lockerId();
      if (lockerId === null) {
        this.errorMessage.set('Elige un casillero disponible.');
        return;
      }
      payload = { schoolYearId: this.schoolYearId(), studentId, service, lockerUnitId: lockerId, startsOn };
    } else {
      const route = this.selectedRoute();
      if (!route) {
        this.errorMessage.set('Elige una ruta de transporte.');
        return;
      }
      if (route.availableCapacity === 0) {
        this.errorMessage.set('La ruta está llena. Elige otra o amplía su capacidad.');
        return;
      }
      payload = {
        schoolYearId: this.schoolYearId(),
        studentId,
        service,
        transportRouteId: route.id,
        ...(this.stopId() !== null ? { transportStopId: this.stopId()! } : {}),
        startsOn,
      };
    }
    const notes = this.notes().trim();
    if (notes) payload.notes = notes;
    this.saving.set(true);
    try {
      await firstValueFrom(this.billing.createSubscription(payload));
      this.notifications.success(service === 'locker' ? 'Casillero asignado.' : 'Cupo de bus asignado.');
      this.assigned.emit();
      this.close.emit();
    } catch (error) {
      this.errorMessage.set(getErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
