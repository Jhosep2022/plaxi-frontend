import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { BillingAssignmentDrawerComponent } from './assignment-drawer.component';
import type { BillingService as BillingServiceKind, BillingSettings, BillingStudent } from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';
import { PAGE_SIZE, formatDate, money } from './billing.ui';
import { BillingStudentAccountComponent } from './student-account-drawer.component';

@Component({
  selector: 'app-billing-students',
  imports: [
    PaginationComponent,
    PageHeaderComponent,
    ApiLoadStateComponent,
    EmptyStateComponent,
    ListSearchComponent,
    BillingAssignmentDrawerComponent,
    BillingStudentAccountComponent,
    ...SELECT,
  ],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Alumnos y servicios" descripcion="Estudiantes inscritos con su casillero y transporte activos.">
        <app-select
          class="compacto"
          inputId="billing-students-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
        @if (isSecretary()) {
          @if (lockersEnabled()) {
            <button type="button" class="ui-btn ui-btn--secundario" (click)="openAssign(null, 'locker')">Asignar casillero</button>
          }
          @if (transportEnabled()) {
            <button type="button" class="ui-btn" (click)="openAssign(null, 'transport')">Asignar bus</button>
          }
        }
      </app-page-header>

      <app-api-load-state [resources]="[settingsRes, studentsRes]" />

      <div class="filtros">
        <div class="ui-campo">
          <label for="billing-students-service">Servicios</label>
          <app-select
            inputId="billing-students-service"
            [value]="serviceFilter()"
            (valueChange)="serviceFilter.set($any($event))"
          >
            <app-option value="all" label="Todos los estudiantes" />
            <app-option value="locker" label="Con casillero" />
            <app-option value="transport" label="Con bus" />
            <app-option value="none" label="Sin servicios" />
          </app-select>
        </div>
      </div>

      <app-list-search
        label="Buscar por nombre, CI o curso"
        [value]="search()"
        [count]="students().length"
        [total]="students().length"
        units="estudiantes"
        (valueChange)="search.set($event)"
      />

      @if (studentsRes.hasValue() && !students().length) {
        <div class="ui-card">
          <app-empty-state titulo="No se encontraron estudiantes" texto="Prueba con otro filtro o con otra búsqueda." />
        </div>
      } @else if (students().length) {
        <div class="ui-card ui-tabla-contenedor">
          <table class="ui-tabla">
            <thead>
              <tr>
                <th>Estudiante</th>
                <th>Curso</th>
                <th>Casillero</th>
                <th>Transporte</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (student of view.visible(); track student.studentId) {
                <tr>
                  <td>
                    <strong>{{ student.name }}</strong>
                    <div class="chica">
                      @if (student.ci) {
                        CI {{ student.ci }}
                      }
                      @if (student.enrollmentStatus === 'retirado') {
                        · <span class="ui-badge tono-rojo">Retirado</span>
                      }
                    </div>
                  </td>
                  <td>{{ student.course }}</td>
                  <td>
                    @if (student.locker; as locker) {
                      <span class="ui-badge tono-azul">{{ locker.code }}</span>
                      <div class="chica">
                        {{ money(locker.monthlyAmountCents) }} / mes · desde {{ formatDate(locker.startsOn) }}
                      </div>
                      @if (locker.endsOn) {
                        <div class="chica">Termina el {{ formatDate(locker.endsOn) }}</div>
                      }
                    } @else {
                      <span class="chica">Sin casillero</span>
                    }
                  </td>
                  <td>
                    @if (student.transport; as transport) {
                      <span class="ui-badge tono-lima">{{ transport.routeName }}</span>
                      <div class="chica">
                        {{ transport.stopName || 'Sin parada específica' }} · {{ money(transport.monthlyAmountCents) }} / mes
                      </div>
                      @if (transport.endsOn) {
                        <div class="chica">Termina el {{ formatDate(transport.endsOn) }}</div>
                      }
                    } @else {
                      <span class="chica">Sin bus</span>
                    }
                  </td>
                  <td>
                    <div class="tabla-acciones">
                      <button type="button" class="ui-btn ui-btn--texto" (click)="openAccount(student)">
                        {{ isSecretary() ? 'Ver cuenta / Finalizar' : 'Ver cuenta' }}
                      </button>
                      @if (isSecretary() && student.enrollmentStatus === 'activo') {
                        @if (!student.locker && lockersEnabled()) {
                          <button type="button" class="ui-btn ui-btn--texto" (click)="openAssign(student.studentId, 'locker')">
                            Asignar casillero
                          </button>
                        }
                        @if (!student.transport && transportEnabled()) {
                          <button type="button" class="ui-btn ui-btn--texto" (click)="openAssign(student.studentId, 'transport')">
                            Asignar bus
                          </button>
                        }
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <app-pagination label="Páginas de estudiantes" [pageCount]="view.pageCount()" [(page)]="view.page" />
        </div>
      }

      <app-billing-assignment-drawer
        [open]="assigning()"
        [service]="assignService()"
        [schoolYearId]="yearId()"
        [initialStudentId]="assignStudentId()"
        (close)="assigning.set(false)"
        (assigned)="reload()"
      />

      <app-billing-student-account
        [open]="accountOpen()"
        [studentId]="accountStudentId()"
        [studentName]="accountStudentName()"
        [schoolYearId]="yearId()"
        (close)="accountOpen.set(false)"
        (changed)="reload()"
      />
    </section>
  `,
})
export class BillingStudentsComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  protected readonly years = inject(BillingYearStore);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly yearId = computed(() => this.years.yearId());
  readonly isSecretary = computed(() => this.session.activeRole() === 'secretaria');

  readonly search = signal('');
  readonly serviceFilter = signal<'all' | 'locker' | 'transport' | 'none'>('all');
  private readonly refresh = signal(0);

  readonly assigning = signal(false);
  readonly assignService = signal<BillingServiceKind>('locker');
  readonly assignStudentId = signal<number | null>(null);
  readonly accountOpen = signal(false);
  readonly accountStudentId = signal<number | null>(null);
  readonly accountStudentName = signal('');

  readonly settingsRes = rxResource({
    params: () => (this.yearId() ? { yearId: this.yearId(), refresh: this.refresh() } : undefined),
    stream: ({ params }) => (params ? this.billing.settings(params.yearId) : of(null)),
  });
  readonly settings = computed<BillingSettings | null>(() =>
    this.settingsRes.hasValue() ? (this.settingsRes.value() ?? null) : null,
  );
  readonly lockersEnabled = computed(() => this.settings()?.lockersEnabled === true);
  readonly transportEnabled = computed(() => this.settings()?.transportEnabled === true);

  readonly studentsRes = rxResource({
    params: () => {
      const yearId = this.yearId();
      if (!yearId) return undefined;
      return {
        yearId,
        q: this.search().trim(),
        filter: this.serviceFilter(),
        refresh: this.refresh(),
      };
    },
    stream: ({ params }) => {
      if (!params) return of([]);
      if (params.filter === 'locker') {
        return this.billing.students({ schoolYearId: params.yearId, service: 'locker', q: params.q || undefined });
      }
      if (params.filter === 'transport') {
        return this.billing.students({ schoolYearId: params.yearId, service: 'transport', q: params.q || undefined });
      }
      if (params.filter === 'none') {
        return this.billing.students({ schoolYearId: params.yearId, status: 'none', q: params.q || undefined });
      }
      return this.billing.students({ schoolYearId: params.yearId, q: params.q || undefined });
    },
  });
  readonly students = computed<BillingStudent[]>(() =>
    this.studentsRes.hasValue() ? (this.studentsRes.value() ?? []) : [],
  );
  readonly view = createListView(this.students, { pageSize: PAGE_SIZE });

  reload(): void {
    this.refresh.update((value) => value + 1);
  }

  openAssign(studentId: number | null, service: BillingServiceKind): void {
    this.assignService.set(service);
    this.assignStudentId.set(studentId);
    this.assigning.set(true);
  }

  openAccount(student: BillingStudent): void {
    this.accountStudentId.set(student.studentId);
    this.accountStudentName.set(student.name);
    this.accountOpen.set(true);
  }
}
