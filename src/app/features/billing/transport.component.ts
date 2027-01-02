import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import { BillingAssignmentDrawerComponent } from './assignment-drawer.component';
import type {
  BillingSettings,
  ServiceSubscription,
  TransportRoute,
  TransportStop,
  TransportSummary,
} from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import { PAGE_SIZE, SHORT_PAGE_SIZE, amountForInput, formatDate, money, toCents } from './billing.ui';
import { BillingStudentAccountComponent } from './student-account-drawer.component';

@Component({
  selector: 'app-billing-transport',
  imports: [
    ListSearchComponent,
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    DrawerComponent,
    BillingAssignmentDrawerComponent,
    BillingStudentAccountComponent,
    ...SELECT,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Transporte escolar" descripcion="Rutas por gestión, tarifas mensuales, capacidad y paradas.">
        <app-select
          class="compacto"
          inputId="billing-transport-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        @if (isDirection() && transportEnabled()) {
          <button type="button" class="ui-btn" (click)="openRouteEditor()">Nueva ruta</button>
        } @else if (isSecretary() && transportEnabled()) {
          <button type="button" class="ui-btn" (click)="openAssign(null)">Asignar bus</button>
        }
      </app-page-header>

      <app-api-load-state [resources]="[settingsRes, routesRes, summaryRes, subscriptionsRes]" />

      @if (settingsLoaded() && !transportEnabled()) {
        <p class="ui-aviso">
          El servicio de transporte está deshabilitado en Ajustes. Habilítalo para crear rutas, asignar estudiantes y generar
          cargos.
        </p>
      } @else if (transportEnabled()) {
        @if (summary(); as s) {
          <div class="chips" style="margin-bottom: 14px">
            <span class="ui-badge tono-lima">Rutas activas: {{ s.routes }} de {{ s.totalRoutes }}</span>
            <span class="ui-badge tono-azul">Estudiantes asignados: {{ s.activeSubscriptions }}</span>
            <span class="ui-badge tono-crema">Paradas activas: {{ s.stops }}</span>
            <span class="ui-badge tono-gris">
              Capacidad: {{ s.capacity === null ? 'sin límite' : s.capacity }}
            </span>
          </div>
        }

        @if (routesRes.hasValue() && !routes().length) {
          <div class="ui-card">
            <app-empty-state
              titulo="No hay rutas en esta gestión"
              [texto]="isDirection() ? 'Crea la primera ruta para empezar a asignar estudiantes.' : 'La dirección todavía no creó rutas.'"
            />
          </div>
        }

        @if (routes().length) {
          <app-list-search
            label="Buscar por ruta o parada"
            [(value)]="routesView.query"
            [count]="routesView.filtered().length"
            [total]="routes().length"
            units="rutas"
          />
          @if (!routesView.visible().length) {
            <p class="chica">Nada coincide con la búsqueda.</p>
          }
        }
        @for (route of routesView.visible(); track route.id) {
          <div class="ui-card" style="margin-bottom: 12px">
            <div class="ruta-cabecera">
              <div>
                <h3>
                  {{ route.name }}
                  <span class="ui-badge" [class]="route.active ? 'tono-lima' : 'tono-gris'">
                    {{ route.active ? 'Activa' : 'Inactiva' }}
                  </span>
                  @if (route.availableCapacity === 0) {
                    <span class="ui-badge tono-rojo">Ruta llena</span>
                  }
                </h3>
                <p class="chica">
                  Mensualidad {{ money(route.monthlyFeeCents) }} · Asignados {{ route.activeSubscriptions }} ·
                  @if (route.capacity > 0) {
                    Capacidad {{ route.capacity }}
                    @if (route.availableCapacity !== null) {
                      ({{ route.availableCapacity }} cupos disponibles)
                    }
                  } @else {
                    Sin límite de capacidad
                  }
                </p>
                @if (route.notes) {
                  <p class="chica">{{ route.notes }}</p>
                }
              </div>
              <div class="tabla-acciones">
                <button type="button" class="ui-btn ui-btn--secundario" (click)="toggleStops(route.id)">
                  {{ expandedRouteId() === route.id ? 'Ocultar paradas' : 'Paradas (' + route.stops.length + ')' }}
                </button>
                @if (isDirection()) {
                  <button type="button" class="ui-btn ui-btn--texto" (click)="openRouteEditor(route)">Editar ruta</button>
                  <button type="button" class="ui-btn ui-btn--texto" (click)="toggleRouteActive(route)">
                    {{ route.active ? 'Desactivar' : 'Reactivar' }}
                  </button>
                }
                @if (isSecretary() && route.active) {
                  @if (route.availableCapacity === 0) {
                    <span class="chica debe">Sin cupos</span>
                  } @else {
                    <button type="button" class="ui-btn ui-btn--texto" (click)="openAssign(route.id)">Asignar estudiante</button>
                  }
                }
              </div>
            </div>

            @if (expandedRouteId() === route.id) {
              <div class="paradas">
                @if (!route.stops.length) {
                  <p class="chica">Esta ruta no tiene paradas registradas.</p>
                } @else {
                  @for (stop of route.stops; track stop.id) {
                    <div class="ruta-parada">
                      <span>
                        <strong>{{ stop.name }}</strong>
                        <span class="ui-badge" [class]="stop.active ? 'tono-lima' : 'tono-gris'">
                          {{ stop.active ? 'Activa' : 'Inactiva' }}
                        </span>
                      </span>
                      <span>{{ stop.pickupTime || 'Sin hora' }}</span>
                      <span>Orden {{ stop.sortOrder }}</span>
                      <span class="tabla-acciones">
                        @if (isDirection()) {
                          <button type="button" class="ui-btn ui-btn--texto" (click)="editStop(stop)">Editar</button>
                          <button type="button" class="ui-btn ui-btn--texto" (click)="toggleStop(stop)">
                            {{ stop.active ? 'Desactivar' : 'Activar' }}
                          </button>
                        } @else {
                          <span class="chica">Solo logística</span>
                        }
                      </span>
                    </div>
                  }
                }

                @if (isDirection()) {
                  @if (!route.active) {
                    <p class="ui-aviso">Reactivar la ruta para agregar o editar paradas.</p>
                  } @else {
                    <div class="ui-card apilado" style="margin-top: 12px">
                      <strong>{{ editingStopId() === null ? 'Agregar parada' : 'Editar parada' }}</strong>
                      <span class="chica">Las paradas son solo logísticas: no tienen precio propio.</span>
                      <div class="mitad">
                        <div class="ui-campo">
                          <label [for]="'stop-name-' + route.id">Nombre de la parada</label>
                          <input
                            [id]="'stop-name-' + route.id"
                            class="ui-input"
                            maxlength="80"
                            [value]="stopName()"
                            (input)="stopName.set($any($event.target).value)"
                            placeholder="Ej. Plaza principal"
                          />
                        </div>
                        <div class="ui-campo">
                          <label [for]="'stop-time-' + route.id">Hora de recogida <span class="ui-ayuda">(opcional)</span></label>
                          <input
                            [id]="'stop-time-' + route.id"
                            class="ui-input"
                            type="time"
                            [value]="stopTime()"
                            (input)="stopTime.set($any($event.target).value)"
                          />
                        </div>
                      </div>
                      <div class="mitad">
                        <div class="ui-campo">
                          <label [for]="'stop-order-' + route.id">Orden</label>
                          <input
                            [id]="'stop-order-' + route.id"
                            class="ui-input"
                            type="number"
                            min="0"
                            max="10000"
                            [value]="stopOrder()"
                            (input)="stopOrder.set(+$any($event.target).value)"
                          />
                        </div>
                        <div class="ui-campo">
                          <label class="check" style="margin-top: 28px">
                            <input type="checkbox" [checked]="stopActive()" (change)="stopActive.set($any($event.target).checked)" />
                            Parada activa
                          </label>
                        </div>
                      </div>
                      @if (stopError()) {
                        <p class="ui-error" role="alert">{{ stopError() }}</p>
                      }
                      <div class="acciones">
                        @if (editingStopId() !== null) {
                          <button type="button" class="ui-btn ui-btn--secundario" (click)="resetStopForm()">Cancelar edición</button>
                        }
                        <button type="button" class="ui-btn" [disabled]="savingStop()" (click)="saveStop(route.id)">
                          {{ savingStop() ? 'Guardando…' : editingStopId() === null ? 'Agregar parada' : 'Guardar parada' }}
                        </button>
                      </div>
                    </div>
                  }
                }
              </div>
            }
          </div>
        }

        <app-pagination label="Páginas de rutas" [pageCount]="routesView.pageCount()" [(page)]="routesView.page" />

        @if (subscriptions().length) {
          <div class="ui-card" style="margin-top: 16px">
            <h3>Estudiantes asignados al transporte</h3>
            <app-list-search
              label="Buscar por estudiante, curso, ruta o parada"
              [(value)]="subscriptionsView.query"
              [count]="subscriptionsView.filtered().length"
              [total]="subscriptions().length"
              units="estudiantes"
            />
            @if (!subscriptionsView.visible().length) {
              <p class="chica">Nada coincide con la búsqueda.</p>
            }
            <div class="ui-tabla-contenedor">
              <table class="ui-tabla">
                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Curso</th>
                    <th>Ruta</th>
                    <th>Parada</th>
                    <th>Inicio</th>
                    <th class="monto">Mensualidad</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  @for (subscription of subscriptionsView.visible(); track subscription.id) {
                    <tr>
                      <td><strong>{{ subscription.studentName || '—' }}</strong></td>
                      <td>{{ subscription.course || '—' }}</td>
                      <td>{{ subscription.routeName || '—' }}</td>
                      <td>{{ subscription.stopName || 'Sin parada específica' }}</td>
                      <td>
                        {{ formatDate(subscription.startsOn) }}
                        @if (subscription.endsOn) {
                          <div class="chica">Termina el {{ formatDate(subscription.endsOn) }}</div>
                        }
                      </td>
                      <td class="monto">{{ money(subscription.monthlyAmountCents) }}</td>
                      <td>
                        @if (subscription.studentId) {
                          <button type="button" class="ui-btn ui-btn--texto" (click)="openAccount(subscription.studentId)">
                            {{ isSecretary() ? 'Ver cuenta / Finalizar' : 'Ver cuenta' }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-pagination label="Páginas de estudiantes asignados" [pageCount]="subscriptionsView.pageCount()" [(page)]="subscriptionsView.page" />
          </div>
        }
      }

      <app-drawer
        [abierto]="routeEditorOpen()"
        [titulo]="editingRouteId() === null ? 'Nueva ruta' : 'Editar ruta'"
        subtitulo="La tarifa mensual se cobra por estudiante asignado. La capacidad 0 significa sin límite."
        (cerrar)="routeEditorOpen.set(false)"
      >
        <form class="ui-form" (submit)="$event.preventDefault(); saveRoute()">
          <div class="ui-campo">
            <label for="route-name">Nombre de la ruta</label>
            <input id="route-name" class="ui-input" maxlength="80" [value]="routeName()" (input)="routeName.set($any($event.target).value)" placeholder="Ej. Ruta Norte" />
          </div>
          <div class="mitad">
            <div class="ui-campo">
              <label for="route-fee">Mensualidad en Bs</label>
              <input id="route-fee" class="ui-input" type="number" min="0" step="0.01" [value]="routeFee()" (input)="routeFee.set($any($event.target).value)" />
            </div>
            <div class="ui-campo">
              <label for="route-capacity">Capacidad de estudiantes</label>
              <input id="route-capacity" class="ui-input" type="number" min="0" max="10000" step="1" [value]="routeCapacity()" (input)="routeCapacity.set($any($event.target).value)" />
              <span class="ui-ayuda">0 = sin límite.</span>
            </div>
          </div>
          <div class="ui-campo">
            <label for="route-notes">Notas <span class="ui-ayuda">(opcional)</span></label>
            <input id="route-notes" class="ui-input" maxlength="300" [value]="routeNotes()" (input)="routeNotes.set($any($event.target).value)" />
          </div>
          @if (editingRouteId() !== null) {
            <div class="ui-campo">
              <label class="check">
                <input type="checkbox" [checked]="routeActive()" (change)="routeActive.set($any($event.target).checked)" />
                Ruta activa
              </label>
            </div>
          }
          @if (routeEditorError()) {
            <p class="ui-error" role="alert">{{ routeEditorError() }}</p>
          }
        </form>
        <ng-container pie>
          <button type="button" class="ui-btn ui-btn--secundario" (click)="routeEditorOpen.set(false)">Cancelar</button>
          <button type="button" class="ui-btn" [disabled]="savingRoute()" (click)="saveRoute()">
            {{ savingRoute() ? 'Guardando…' : 'Guardar ruta' }}
          </button>
        </ng-container>
      </app-drawer>

      <app-billing-assignment-drawer
        [open]="assigning()"
        service="transport"
        [schoolYearId]="yearId()"
        [initialRouteId]="assignRouteId()"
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
export class TransportComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly notifications = inject(NotificationService);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly yearId = computed(() => this.years.yearId());
  readonly isDirection = computed(() => this.session.activeRole() === 'direccion');
  readonly isSecretary = computed(() => this.session.activeRole() === 'secretaria');

  private readonly refresh = signal(0);
  readonly expandedRouteId = signal<number | null>(null);

  readonly routeEditorOpen = signal(false);
  readonly editingRouteId = signal<number | null>(null);
  readonly routeName = signal('');
  readonly routeFee = signal('');
  readonly routeCapacity = signal('0');
  readonly routeNotes = signal('');
  readonly routeActive = signal(true);
  readonly savingRoute = signal(false);
  readonly routeEditorError = signal('');

  readonly editingStopId = signal<number | null>(null);
  readonly stopName = signal('');
  readonly stopTime = signal('');
  readonly stopOrder = signal(0);
  readonly stopActive = signal(true);
  readonly savingStop = signal(false);
  readonly stopError = signal('');

  readonly assigning = signal(false);
  readonly assignRouteId = signal<number | null>(null);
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
  readonly transportEnabled = computed(() => this.settings()?.transportEnabled === true);

  readonly routesRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      return yearId && this.transportEnabled() ? { yearId, refresh: this.refresh() } : undefined;
    },
    stream: ({ params }) => (params ? this.billing.transportRoutes(params.yearId) : of([])),
  });
  readonly routes = computed<TransportRoute[]>(() =>
    this.routesRes.hasValue() ? (this.routesRes.value() ?? []) : [],
  );

  readonly routesView = createListView(this.routes, {
    pageSize: SHORT_PAGE_SIZE,
    searchText: (route) => `${route.name} ${route.notes} ${route.stops.map((stop) => stop.name).join(' ')}`,
  });

  readonly summaryRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      return yearId && this.transportEnabled() ? { yearId, refresh: this.refresh() } : undefined;
    },
    stream: ({ params }) => (params ? this.billing.transportSummary(params.yearId) : of(null)),
  });
  readonly summary = computed<TransportSummary | null>(() =>
    this.summaryRes.hasValue() ? (this.summaryRes.value() ?? null) : null,
  );

  readonly subscriptionsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      return yearId && this.transportEnabled() ? { yearId, refresh: this.refresh() } : undefined;
    },
    stream: ({ params }) =>
      params ? this.billing.subscriptions({ schoolYearId: params.yearId, service: 'transport', status: 'active' }) : of([]),
  });
  readonly subscriptions = computed<ServiceSubscription[]>(() =>
    this.subscriptionsRes.hasValue() ? (this.subscriptionsRes.value() ?? []) : [],
  );
  readonly subscriptionsView = createListView(this.subscriptions, {
    pageSize: PAGE_SIZE,
    searchText: (row) => `${row.studentName ?? ''} ${row.studentCi ?? ''} ${row.course ?? ''} ${row.routeName ?? ''} ${row.stopName ?? ''}`,
  });

  reload(): void {
    this.refresh.update((value) => value + 1);
  }

  toggleStops(routeId: number): void {
    if (this.expandedRouteId() === routeId) {
      this.expandedRouteId.set(null);
      this.resetStopForm();
    } else {
      this.expandedRouteId.set(routeId);
      this.resetStopForm();
    }
  }

  openRouteEditor(route?: TransportRoute): void {
    this.routeEditorError.set('');
    this.editingRouteId.set(route?.id ?? null);
    this.routeName.set(route?.name ?? '');
    this.routeFee.set(route ? amountForInput(route.monthlyFeeCents) : '');
    this.routeCapacity.set(route ? String(route.capacity) : '0');
    this.routeNotes.set(route?.notes ?? '');
    this.routeActive.set(route?.active ?? true);
    this.routeEditorOpen.set(true);
  }

  async saveRoute(): Promise<void> {
    this.routeEditorError.set('');
    const name = this.routeName().trim();
    if (!name) {
      this.routeEditorError.set('Escribe el nombre de la ruta.');
      return;
    }
    const monthlyFeeCents = toCents(this.routeFee());
    if (monthlyFeeCents === null) {
      this.routeEditorError.set('Escribe una mensualidad válida.');
      return;
    }
    const capacity = Number(this.routeCapacity());
    if (!Number.isInteger(capacity) || capacity < 0 || capacity > 10_000) {
      this.routeEditorError.set('La capacidad debe ser un número entero entre 0 y 10000.');
      return;
    }
    const notes = this.routeNotes().trim();
    this.savingRoute.set(true);
    try {
      const editingId = this.editingRouteId();
      if (editingId === null) {
        await firstValueFrom(
          this.billing.createRoute({ schoolYearId: this.yearId(), name, monthlyFeeCents, capacity, notes }),
        );
        this.notifications.success('Ruta creada.');
      } else {
        await firstValueFrom(
          this.billing.updateRoute(editingId, { name, monthlyFeeCents, capacity, notes, active: this.routeActive() }),
        );
        this.notifications.success('Ruta actualizada.');
      }
      this.routeEditorOpen.set(false);
      this.reload();
    } catch (error) {
      this.routeEditorError.set(getErrorMessage(error));
    } finally {
      this.savingRoute.set(false);
    }
  }

  async toggleRouteActive(route: TransportRoute): Promise<void> {
    try {
      await firstValueFrom(
        this.billing.updateRoute(route.id, {
          name: route.name,
          monthlyFeeCents: route.monthlyFeeCents,
          capacity: route.capacity,
          notes: route.notes,
          active: !route.active,
        }),
      );
      this.notifications.success(route.active ? 'Ruta desactivada.' : 'Ruta reactivada.');
      this.reload();
    } catch (error) {
      this.notifications.error(getErrorMessage(error));
    }
  }

  editStop(stop: TransportStop): void {
    this.stopError.set('');
    this.editingStopId.set(stop.id);
    this.stopName.set(stop.name);
    this.stopTime.set(stop.pickupTime ?? '');
    this.stopOrder.set(stop.sortOrder);
    this.stopActive.set(stop.active);
  }

  resetStopForm(): void {
    this.editingStopId.set(null);
    this.stopName.set('');
    this.stopTime.set('');
    this.stopOrder.set(0);
    this.stopActive.set(true);
    this.stopError.set('');
  }

  async saveStop(routeId: number): Promise<void> {
    this.stopError.set('');
    const name = this.stopName().trim();
    if (!name) {
      this.stopError.set('Escribe el nombre de la parada.');
      return;
    }
    if (this.stopTime() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(this.stopTime())) {
      this.stopError.set('La hora debe tener formato HH:MM.');
      return;
    }
    const sortOrder = this.stopOrder();
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10_000) {
      this.stopError.set('El orden debe ser un número entero entre 0 y 10000.');
      return;
    }
    const payload = {
      name,
      pickupTime: this.stopTime().trim(),
      sortOrder,
      active: this.stopActive(),
    };
    this.savingStop.set(true);
    try {
      const editingStopId = this.editingStopId();
      if (editingStopId === null) {
        await firstValueFrom(this.billing.createStop(routeId, payload));
        this.notifications.success('Parada agregada.');
      } else {
        await firstValueFrom(this.billing.updateStop(editingStopId, payload));
        this.notifications.success('Parada actualizada.');
      }
      this.resetStopForm();
      this.reload();
    } catch (error) {
      this.stopError.set(getErrorMessage(error));
    } finally {
      this.savingStop.set(false);
    }
  }

  async toggleStop(stop: TransportStop): Promise<void> {
    try {
      await firstValueFrom(
        this.billing.updateStop(stop.id, {
          name: stop.name,
          pickupTime: stop.pickupTime ?? '',
          sortOrder: stop.sortOrder,
          active: !stop.active,
        }),
      );
      this.notifications.success(stop.active ? 'Parada desactivada.' : 'Parada activada.');
      this.reload();
    } catch (error) {
      this.notifications.error(getErrorMessage(error));
    }
  }

  openAssign(routeId: number | null): void {
    this.assignRouteId.set(routeId);
    this.assigning.set(true);
  }

  openAccount(studentId: number): void {
    this.accountStudentId.set(studentId);
    this.accountOpen.set(true);
  }
}
