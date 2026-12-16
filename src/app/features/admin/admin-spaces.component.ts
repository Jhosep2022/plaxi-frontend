import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBan, faChalkboardTeacher, faCircleCheck, faClockRotateLeft, faHourglassHalf, faMagnifyingGlass, faPen, faSchool } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from 'primeng/tooltip';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { readApiError } from '../../core/api/api-error';
import { spacePlanLabel, spaceStatusLabel, type AdminSpacePlan, type AdminSpaceStatus } from './admin.service';
import { type DeletionCertificate, AdminSpacesApiService, toPlatformSpace } from './admin-spaces-api.service';
import { spaceStatusTone } from './admin-ui';
import { SELECT } from '../../shared/ui/select.component';

type StatusFilter = AdminSpaceStatus | '';

@Component({
  selector: 'app-admin-spaces',
  host: { class: 'ui-pagina' },
  imports: [EmptyStateComponent, ...SELECT, FaIconComponent, Tooltip, DrawerComponent, PageHeaderComponent, RouterLink],
  template: `
    <app-page-header [miga]="'Plataforma · Espacios'" [titulo]="title()" [descripcion]="description()" />
    @if (spaces.error()) { <p role="alert">No pudimos cargar los espacios. <button type="button" class="ui-btn ui-btn--secundario" (click)="spaces.reload()">Reintentar</button></p> }

    <div class="indicadores">
      <div class="ui-card indicador destacado">
        <span class="ui-icono tono-lima"><fa-icon [icon]="isSchool() ? faSchool : faChalkboardTeacher" /></span>
        <div><strong>{{ count().all }}</strong><small>{{ isSchool() ? 'colegios' : 'academias' }} en total</small></div>
      </div>
      <div class="ui-card indicador">
        <span class="ui-icono tono-azul"><fa-icon [icon]="faCircleCheck" /></span>
        <div><strong>{{ count().active }}</strong><small>activos</small></div>
      </div>
      <div class="ui-card indicador">
        <span class="ui-icono tono-rojo"><fa-icon [icon]="faBan" /></span>
        <div><strong>{{ count().blocked }}</strong><small>suspendidos o solo lectura</small></div>
      </div>
    </div>

    <div class="filtros">
      <label class="buscar">
        <fa-icon [icon]="faMagnifyingGlass" />
        <input class="ui-input" [placeholder]="'Buscar ' + (isSchool() ? 'colegio' : 'academia') + ' por nombre'" [value]="search()" (input)="search.set($any($event.target).value)" aria-label="Buscar espacios" />
      </label>
      <div class="ui-tabs" role="tablist" aria-label="Filtrar por estado">
        @for (tab of tabs; track tab.id) {
          <button type="button" class="ui-tab" role="tab" [class.activa]="statusFilter() === tab.id" [attr.aria-selected]="statusFilter() === tab.id" (click)="statusFilter.set(tab.id)">
            {{ tab.label }} <span class="contador">{{ countFor(tab.id) }}</span>
          </button>
        }
      </div>
    </div>

    <div class="ui-card">
      <div class="ui-tabla-contenedor">
        <table class="ui-tabla">
          <thead><tr><th>{{ isSchool() ? 'Colegio' : 'Academia' }}</th><th>Estado</th><th>Miembros</th><th>Pagado hasta</th><th>Límites</th><th></th></tr></thead>
          <tbody>
            @for (space of visible(); track space.id) {
              <tr [class.inactivo]="space.status === 'suspended'">
                <td>
                  <div class="persona">
                    <span class="ui-icono" [class.tono-lima]="isSchool()" [class.tono-azul]="!isSchool()"><fa-icon [icon]="isSchool() ? faSchool : faChalkboardTeacher" /></span>
                    <div><strong>{{ space.name }}</strong><small>aulix.alclick.dev/{{ space.slug }}</small></div>
                  </div>
                </td>
                <td>
                  <div class="chips">
                    <span [class]="statusTone(space.status)">{{ statusLabel(space.status) }}</span>
                    @if (!isSchool()) {
                      <span class="ui-badge" [class.tono-azul]="space.plan === 'paid'" [pTooltip]="space.plan === 'free' ? 'Gratis para siempre: hasta 3 cursos, 10 estudiantes y 1 GB' : 'Plan pagado: 10 GB y sin tope de estudiantes'" tooltipPosition="top">{{ planLabel(space.plan) }}</span>
                    }
                  </div>
                </td>
                <td>{{ space.memberCount }}</td>
                <td>{{ space.paidUntil || '—' }}</td>
                <td>
                  <div class="chips">
                    <span class="ui-badge" pTooltip="Estudiantes como máximo" tooltipPosition="top">{{ space.limits.students ?? 'Sin límite de' }} est.</span>
                    @if (!isSchool()) { <span class="ui-badge" pTooltip="Cursos como máximo" tooltipPosition="top">{{ space.limits.courses ?? 'Sin límite de' }} cursos</span> }
                    <span class="ui-badge" pTooltip="Almacenamiento máximo" tooltipPosition="top">{{ space.limits.storageGb }} GB</span>
                  </div>
                </td>
                <td>
                  <div class="acciones">
                    <button type="button" class="ui-btn ui-btn--icono" (click)="openDetails(space.id)" [attr.aria-label]="'Administrar ' + space.name" pTooltip="Estado, plan y límites" tooltipPosition="left"><fa-icon [icon]="faPen" /></button>
                    <a class="ui-btn ui-btn--icono" [routerLink]="['/admin/spaces', space.id, 'payments']" [attr.aria-label]="'Ver pagos e historial de ' + space.name" pTooltip="Pagos e historial" tooltipPosition="left"><fa-icon [icon]="faClockRotateLeft" /></a>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="vacio"><app-empty-state [compact]="true" titulo="No encontramos espacios" texto="Prueba otro nombre o cambia el filtro de estado." /></td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="paginas"><button type="button" class="ui-btn ui-btn--secundario" [disabled]="page() === 1" (click)="changePage(-1)">Anterior</button><span>Página {{ page() }}</span><button type="button" class="ui-btn ui-btn--secundario" [disabled]="ofType().length < 50" (click)="changePage(1)">Siguiente</button></div>
    </div>

    <app-drawer [abierto]="!!details()" [titulo]="details()?.name ?? ''" [subtitulo]="(isSchool() ? 'Colegio' : 'Academia') + ' · ' + (details()?.memberCount ?? 0) + ' miembros'" (cerrar)="selectedId.set(null)">
      @if (details(); as space) {
        <dl class="ficha">
          <div><dt>Estado actual</dt><dd><span [class]="statusTone(space.status)">{{ statusLabel(space.status) }}</span></dd></div>
          <div><dt>Pagado hasta</dt><dd>{{ space.paidUntil || 'Sin pago registrado' }}</dd></div>
          <div class="ancho"><dt>Dirección en Aulix</dt><dd>aulix.alclick.dev/{{ space.slug }}</dd></div>
          <div class="ancho"><dt>Almacenamiento</dt><dd>@if (extra.value(); as e) { {{ gb(e.storage.usedBytes) }} de {{ gb(e.storage.limitBytes) }} GB usados } @else { Cargando… }</dd></div>
        </dl>
        @if (extra.value()?.seats; as seats) {
          <section class="bloque">
            <h3>Cupos de la gestión {{ seats.year }}</h3>
            <p>Se cobran los activos y los que se retiraron después de 30 días. Un retiro dentro de los 30 días libera el cupo.</p>
            <dl class="ficha">
              <div><dt>Contratados</dt><dd>{{ seats.contracted ?? 'Sin tope' }}</dd></div>
              <div><dt>Usados (se cobran)</dt><dd><strong>{{ seats.used }}</strong>@if (seats.contracted) { · {{ seats.contracted - seats.used }} libres }</dd></div>
              <div><dt>Activos</dt><dd>{{ seats.active }}</dd></div>
              <div><dt>Retirados</dt><dd><span pTooltip="Retirados después de 30 días: su cupo sigue pagado hasta fin de gestión" tooltipPosition="top">{{ seats.withdrawnBilled }} con cupo pagado</span> · <span pTooltip="Retirados dentro de los 30 días: el cupo se liberó y no se cobra" tooltipPosition="top">{{ seats.withdrawnFree }} liberados</span></dd></div>
              <div class="ancho"><dt>Últimos 30 días</dt><dd>{{ seats.last30Days.enrolled }} altas · {{ seats.last30Days.withdrawn }} bajas</dd></div>
            </dl>
          </section>
        }
        <div class="botones"><a class="ui-btn ui-btn--secundario" [routerLink]="['/admin/spaces', space.id, 'payments']">Pagos e historial</a></div>

        <section class="bloque">
          <h3>Motivo del cambio</h3>
          <p>Cada cambio queda en el registro de acciones con este motivo.</p>
          <input id="motivo-admin" class="ui-input" [value]="reason()" (input)="reason.set($any($event.target).value)" placeholder="Ej. Pagó la cuota de noviembre" aria-label="Motivo del cambio" />
        </section>

        <section class="bloque">
          <h3>Estado</h3>
          <p>Solo lectura deja ver sin modificar; suspendido corta el acceso.</p>
          <app-select inputId="estado-admin" [value]="newStatus()" (valueChange)="newStatus.set($any($event))" ariaLabel="Nuevo estado">
            <app-option [value]="'active'" [label]="'Activo'" /><app-option [value]="'read_only'" [label]="'Solo lectura'" /><app-option [value]="'suspended'" [label]="'Suspendido'" />
          </app-select>
          <div class="botones"><button class="ui-btn" type="button" (click)="saveStatus()">Guardar estado</button></div>
        </section>

        @if (isSchool()) {
          <section class="bloque">
            <h3>Tipo de colegio</h3>
            <p>Privado y de convenio pueden usar Pensiones. Fiscal no muestra el módulo; los datos existentes se conservan.</p>
            <app-select inputId="tipo-colegio-admin" [value]="newSchoolType()" (valueChange)="newSchoolType.set($any($event))" ariaLabel="Tipo de colegio">
              <app-option [value]="'fiscal'" [label]="'Fiscal'" /><app-option [value]="'privado'" [label]="'Privado'" /><app-option [value]="'convenio'" [label]="'De convenio'" />
            </app-select>
            <div class="botones"><button class="ui-btn ui-btn--secundario" type="button" [disabled]="newSchoolType() === space.schoolType" (click)="saveSchoolType()">Guardar tipo</button></div>
          </section>
        }

        <section class="bloque" [hidden]="isSchool()">
          <h3>Plan</h3>
          <p>Gratis: hasta 10 estudiantes y 1 GB, para siempre. Pagado: 10 GB y sin tope de estudiantes.</p>
          <app-select inputId="plan-admin" [value]="newPlan()" (valueChange)="newPlan.set($any($event))" ariaLabel="Plan de la academia">
            <app-option [value]="'free'" [label]="'Gratis'" /><app-option [value]="'paid'" [label]="'Pagado'" />
          </app-select>
          <div class="botones"><button class="ui-btn ui-btn--secundario" type="button" [disabled]="newPlan() === space.plan" (click)="savePlan()">Cambiar plan</button></div>
        </section>

        <section class="bloque">
          <h3>Límites del plan</h3>
          <div class="ui-fila">
            <div class="ui-campo" [hidden]="isSchool()"><label for="cursos-admin">Cursos</label><input id="cursos-admin" class="ui-input" type="number" min="0" [value]="space.limits.courses ?? ''" placeholder="Sin límite" #courses /></div>
            <div class="ui-campo"><label for="estudiantes-admin">Estudiantes</label><input id="estudiantes-admin" class="ui-input" type="number" min="1" [value]="space.limits.students ?? ''" placeholder="Sin límite" #students /></div>
            <div class="ui-campo"><label for="almacen-admin">Almacenamiento (GB)</label><input id="almacen-admin" class="ui-input" type="number" min="1" [value]="space.limits.storageGb" #storage /></div>
          </div>
          <div class="botones">
            <button class="ui-btn ui-btn--secundario" type="button" (click)="saveLimits(+courses.value, +students.value, +storage.value)">Guardar límites</button>
          </div>
        </section>

        <section class="bloque peligro">
          <h3>Borrar los datos del espacio</h3>
          @if (extra.value()?.dataDeletedAt; as when) {
            <p>Los datos se borraron el {{ when.slice(0, 10) }}. Se conservan sus pagos y el registro de acciones.</p>
          } @else if (space.status === 'active') {
            <p>Al terminar el contrato: primero pásalo a <strong>solo lectura</strong> para que descargue sus datos (30 días). Después de 90 días se borran desde aquí.</p>
          } @else {
            <p>Borra personas, notas, asistencia, aulas, archivos y comunicados, y las cuentas que no tienen otro espacio. <strong>No se puede deshacer.</strong> Se conservan los pagos y se entrega una constancia.</p>
            <input class="ui-input" [value]="deleteConfirm()" (input)="deleteConfirm.set($any($event.target).value)" [placeholder]="'Escribe ' + space.slug + ' para confirmar'" aria-label="Confirmación de borrado" />
            <div class="botones">
              <button class="ui-btn ui-btn--peligro" type="button" [disabled]="deleting() || deleteConfirm().trim() !== space.slug" (click)="deleteData(space.slug)">
                {{ deleting() ? 'Borrando…' : 'Borrar los datos' }}
              </button>
            </div>
            <span class="ui-ayuda">Usa el motivo de arriba (ej. «Terminó el contrato el 30/11/2026»).</span>
          }
        </section>
      }
    </app-drawer>

    <app-drawer [abierto]="!!certificate()" titulo="Constancia de borrado" [subtitulo]="certificate()?.espacio?.nombre ?? ''" (cerrar)="certificate.set(null)">
      @if (certificate(); as c) {
        <div class="constancia">
          <p>Alclick borró los datos de <strong>{{ c.espacio.nombre }}</strong> (aulix.alclick.dev/{{ c.espacio.slug }}) el {{ c.borradoEl.slice(0, 10) }}.</p>
          <p><strong>Motivo:</strong> {{ c.motivo }}</p>
          <h4>Registros borrados</h4>
          <ul>@for (row of certificateRows(); track row.tabla) { <li>{{ row.tabla }}: {{ row.filas }}</li> }</ul>
          <p>Cuentas eliminadas (sin otro colegio o academia): {{ c.cuentasEliminadas }}</p>
          <p>Archivos borrados del almacenamiento: {{ c.archivos.borrados }}@if (c.archivos.pendientes.length) { · <strong>{{ c.archivos.pendientes.length }} pendientes de borrar a mano</strong> }</p>
          <h4>Se conserva</h4>
          <ul>@for (item of c.conservado; track item) { <li>{{ item }}</li> }</ul>
        </div>
      }
      <ng-container pie><button type="button" class="ui-btn" (click)="printCertificate()">Imprimir o guardar PDF</button></ng-container>
    </app-drawer>
  `,
  styleUrl: './admin-pages.css',
})
export class AdminSpacesComponent {
  private readonly api = inject(AdminSpacesApiService);
  protected readonly statusLabel = spaceStatusLabel;
  protected readonly statusTone = spaceStatusTone;
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly routeData = toSignal(this.route.data, { initialValue: { type: 'school' } });

  protected readonly faSchool = faSchool;
  protected readonly faChalkboardTeacher = faChalkboardTeacher;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faBan = faBan;
  protected readonly faMagnifyingGlass = faMagnifyingGlass;
  protected readonly faPen = faPen;
  protected readonly faClockRotateLeft = faClockRotateLeft;

  protected readonly tabs: { id: StatusFilter; label: string }[] = [
    { id: '', label: 'Todos' },
    { id: 'active', label: 'Activos' },
    { id: 'read_only', label: 'Solo lectura' },
    { id: 'suspended', label: 'Suspendidos' },
  ];

  protected readonly isSchool = computed(() => this.routeData()['type'] === 'school');
  protected readonly title = computed(() => (this.isSchool() ? 'Colegios' : 'Academias'));
  protected readonly description = computed(() =>
    this.isSchool()
      ? 'Colegios con espacio en Aulix. Consulta su estado y sus límites.'
      : 'Academias de docentes independientes. Consulta su estado y sus límites.',
  );
  protected readonly search = signal('');
  protected readonly statusFilter = signal<StatusFilter>('');
  protected readonly selectedId = signal<number | null>(null);
  protected readonly newStatus = signal<AdminSpaceStatus>('active');
  protected readonly newPlan = signal<AdminSpacePlan>('free');
  protected readonly newSchoolType = signal<'fiscal' | 'privado' | 'convenio'>('fiscal');
  protected readonly planLabel = spacePlanLabel;
  protected readonly reason = signal('');

  protected readonly page = signal(1);
  protected readonly spaces = rxResource({ params: () => ({ type: this.routeData()['type'] as 'school' | 'academy', page: this.page() }), stream: ({ params }) => this.api.list(params.type, params.page).pipe(map((rows) => rows.map(toPlatformSpace))) });
  protected readonly ofType = computed(() => this.spaces.value() ?? []);
  protected readonly count = computed(() => {
    const spaces = this.ofType();
    return {
      all: spaces.length,
      active: spaces.filter((space) => space.status === 'active').length,
      blocked: spaces.filter((space) => space.status === 'suspended' || space.status === 'read_only').length,
    };
  });
  protected readonly visible = computed(() =>
    this.ofType()
      .filter((space) => !this.statusFilter() || space.status === this.statusFilter())
      .filter((space) => space.name.toLowerCase().includes(this.search().trim().toLowerCase())),
  );
  protected readonly details = computed(() => this.ofType().find((space) => space.id === this.selectedId()) ?? null);
  // Cupos y almacenamiento usado: se piden al abrir el detalle
  protected readonly extra = rxResource({ params: () => this.selectedId() ?? undefined, stream: ({ params }) => this.api.get(params) });

  protected gb(bytes: number): string {
    return (bytes / 1024 ** 3).toLocaleString('es-BO', { maximumFractionDigits: 1 });
  }

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = Number(params.get('space'));
      const space = this.ofType().find((item) => item.id === id && item.type === this.routeData()['type']);
      if (space) this.openDetails(space.id);
    });
  }

  countFor(status: StatusFilter): number {
    return status ? this.ofType().filter((space) => space.status === status).length : this.ofType().length;
  }

  openDetails(id: number): void {
    const space = this.ofType().find((row) => row.id === id);
    if (!space) return;
    this.selectedId.set(id);
    this.newStatus.set(space.status);
    this.newPlan.set(space.plan);
    this.newSchoolType.set(space.schoolType ?? 'fiscal');
    this.reason.set('');
  }

  private validate(): boolean {
    if (this.reason().trim()) return true;
    this.notifications.error('Escribe el motivo del cambio.');
    return false;
  }
  async savePlan(): Promise<void> {
    if (!this.validate() || !this.selectedId()) return;
    try {
      await firstValueFrom(this.api.changePlan(this.selectedId()!, this.newPlan(), this.reason()));
      this.spaces.reload();
      this.notifications.success(this.newPlan() === 'paid' ? 'La academia pasó al plan pagado.' : 'La academia volvió al plan gratis.');
    } catch (error) {
      this.notifications.error(readApiError(error).message);
    }
  }

  async saveStatus(): Promise<void> {
    if (this.validate() && this.selectedId()) {
      try { await firstValueFrom(this.api.changeStatus(this.selectedId()!, this.newStatus(), this.reason())); this.spaces.reload(); this.notifications.success('Estado actualizado.'); }
      catch (error) { this.notifications.error(readApiError(error).message); }
    }
  }
  async saveSchoolType(): Promise<void> {
    if (!this.validate() || !this.selectedId()) return;
    try {
      await firstValueFrom(this.api.changeSchoolType(this.selectedId()!, this.newSchoolType(), this.reason()));
      this.spaces.reload();
      this.extra.reload();
      this.notifications.success('Tipo de colegio actualizado.');
    } catch (error) {
      this.notifications.error(readApiError(error).message);
    }
  }
  async saveLimits(courses: number, students: number, storageGb: number): Promise<void> {
    if (!this.validate() || !this.selectedId()) return;
    if (![courses, students, storageGb].every(Number.isInteger) || courses < 0 || students < 1 || storageGb < 1) {
      this.notifications.error('Los límites deben ser números enteros: estudiantes y almacenamiento desde 1.');
      return;
    }
    try { await firstValueFrom(this.api.changeLimits(this.selectedId()!, { courses, students, storageGb }, this.reason())); this.spaces.reload(); this.notifications.success('Límites actualizados.'); }
    catch (error) { this.notifications.error(readApiError(error).message); }
  }
  protected readonly deleteConfirm = signal('');
  protected readonly deleting = signal(false);
  protected readonly certificate = signal<DeletionCertificate | null>(null);
  protected readonly certificateRows = computed(() =>
    Object.entries(this.certificate()?.filas ?? {})
      .map(([tabla, filas]) => ({ tabla, filas }))
      .sort((left, right) => right.filas - left.filas),
  );

  async deleteData(slug: string): Promise<void> {
    if (!this.validate() || !this.selectedId() || this.deleteConfirm().trim() !== slug) return;
    if (!confirm('¿Borrar los datos de este espacio? No se puede deshacer.')) return;
    this.deleting.set(true);
    try {
      const certificate = await firstValueFrom(this.api.deleteData(this.selectedId()!, slug, this.reason()));
      this.certificate.set(certificate);
      this.deleteConfirm.set('');
      this.selectedId.set(null);
      this.spaces.reload();
    } catch (error) {
      this.notifications.error(readApiError(error).message);
    } finally {
      this.deleting.set(false);
    }
  }

  printCertificate(): void {
    window.print();
  }

  changePage(delta: number): void { this.page.update((page) => page + delta); this.selectedId.set(null); }
}
