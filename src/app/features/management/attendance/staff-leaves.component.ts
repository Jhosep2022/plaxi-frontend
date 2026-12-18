import { fechaHoraBolivia } from '../../../core/utils/bolivia-time';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { ListSearchComponent } from '../../../shared/ui/list-search.component';
import { PaginationComponent } from '../../../shared/ui/pagination.component';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, forkJoin, map } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCalendarXmark, faCheck, faPaperclip, faPlus, faTriangleExclamation, faUserGroup, faXmark } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../../environments/environment';
import { SessionService } from '../../../core/auth/session.service';
import { FileUploadService } from '../../../core/api/file-upload.service';
import { PeopleService } from '../../../services/people.service';
import { ESTADO_PERMISO, type Permiso, rangoPermiso, StaffLeaveService } from '../../../services/staff-leave.service';
import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { AvatarComponent } from '../../../shared/ui/avatar.component';
import { DrawerComponent } from '../../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { NotificationService } from '../../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SELECT } from '../../../shared/ui/select.component';
import { type FormularioPermiso, type OpcionPersona, StaffLeaveFormComponent } from '../../staff-leave/staff-leave-form.component';
import { getErrorMessage } from '../academics/academics.ui';

// Permissions of the staff for the direction: answer the pending ones, naming who covers a teacher's classes,
// and register one for someone who called in
@Component({
  selector: 'app-staff-leaves',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, PageHeaderComponent, DrawerComponent, EmptyStateComponent, ApiLoadStateComponent, ListSearchComponent, PaginationComponent, AvatarComponent, StaffLeaveFormComponent, ...SELECT],
  styleUrls: ['../../staff-leave/staff-leave.css'],
  template: `
    <app-page-header miga="Asistencia" titulo="Permisos del personal" descripcion="Docentes y secretaría piden permiso por días o por horas. Al aprobarlo puedes asignar quién cubre las clases; esos días no cuentan como falta ni atraso.">
      <button type="button" class="ui-btn" (click)="abrirRegistro()"><fa-icon [icon]="faPlus" /> Registrar permiso</button>
    </app-page-header>
    <app-api-load-state [resources]="[permisos]" />

    <div class="ui-tabs pestanas" role="tablist">
      <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'pendientes'" (click)="vista.set('pendientes')">Pendientes ({{ pendientes().length }})</button>
      <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'historial'" (click)="vista.set('historial')">Historial</button>
    </div>

    <app-list-search label="Buscar por nombre, motivo o fecha" [(value)]="buscar" [count]="filtrados().length" [total]="visibles().length" units="permisos" />
    <div class="permisos">
      @for (p of enPagina(); track p.id) {
        <article class="ui-card permiso">
          <header>
            <div class="persona">
              <app-avatar [avatar]="null" [name]="p.persona.nombre" [size]="36" />
              <div>
                <strong>{{ p.persona.nombre }}</strong>
                <small>{{ p.persona.tipo === 'secretaria' ? 'Secretaría' : 'Docente' }} · {{ rango(p) }}</small>
                <small class="enviada">Enviado el {{ enviado(p.creado) }}</small>
              </div>
            </div>
            <span class="ui-badge" [class]="estado[p.estado].tono">{{ estado[p.estado].label }}</span>
          </header>
          <p class="motivo">{{ p.motivo }}</p>
          @if (p.archivoId) {
            <button type="button" class="respaldo-ver" (click)="verRespaldo(p.archivoId)"><fa-icon [icon]="faPaperclip" /> <span class="archivo-nombre" [title]="p.archivo">{{ p.archivo }}</span> <span class="archivo-ver">Ver</span></button>
          }
          @if (p.reemplazo) {
            <p class="reemplazo"><fa-icon [icon]="faUserGroup" /> Lo reemplaza <strong>{{ p.reemplazo.nombre }}</strong></p>
            @if (p.choquesReemplazo) {
              <p class="aviso-choque"><fa-icon [icon]="faTriangleExclamation" /> {{ p.reemplazo.nombre }} tiene sus propias clases a la misma hora en {{ p.choquesReemplazo }} {{ p.choquesReemplazo === 1 ? 'clase' : 'clases' }}: busca otro reemplazo para esas.</p>
            }
          }
          @if (p.respuesta) { <p class="respuesta">Respuesta: {{ p.respuesta }}</p> }
          @if (p.estado === 'pendiente') {
            <div class="acciones">
              <button type="button" class="ui-btn ui-btn--secundario" [disabled]="trabajando() === p.id" (click)="responder(p, 'rechazado')"><fa-icon [icon]="faXmark" /> Rechazar</button>
              <button type="button" class="ui-btn" [disabled]="trabajando() === p.id" (click)="abrirAprobar(p)"><fa-icon [icon]="faCheck" /> Aprobar</button>
            </div>
          }
        </article>
      } @empty {
        @if (!permisos.isLoading()) {
          <div class="ui-card"><app-empty-state [icono]="faCalendarXmark" [titulo]="buscar() ? 'Ningún permiso coincide con «' + buscar() + '»' : vista() === 'pendientes' ? 'No hay permisos por responder' : 'Todavía no hay permisos'" texto="Cuando un docente o la secretaría pida permiso, aparecerá aquí." /></div>
        }
      }
    </div>
    @if (paginas() > 1) {
      <app-pagination label="Páginas de permisos" [pageCount]="paginas()" [(page)]="pagina" />
    }

    <!-- Aprobar, con reemplazo -->
    <app-drawer [abierto]="!!aprobando()" [titulo]="'Aprobar el permiso de ' + (aprobando()?.persona?.nombre ?? '')" [subtitulo]="aprobando() ? rango(aprobando()!) : ''" (cerrar)="!trabajando() && aprobando.set(null)">
      @if (aprobando(); as p) {
        <div class="ui-form">
          @if (p.persona.tipo === 'docente') {
            <div class="ui-campo">
              <label for="apr-reemplazo">Reemplazo <span class="ui-ayuda">(quién cubre sus clases)</span></label>
              <app-select inputId="apr-reemplazo" placeholder="Sin reemplazo" [value]="reemplazoId() ? '' + reemplazoId() : ''" (valueChange)="reemplazoId.set(+$event || null)">
                <app-option value="" label="Sin reemplazo" />
                @for (d of docentes(); track d.id) {
                  @if (d.id !== p.persona.id) { <app-option [value]="'' + d.id" [label]="d.nombre" /> }
                }
              </app-select>
            </div>
          }
          <div class="ui-campo">
            <label for="apr-respuesta">Mensaje <span class="ui-ayuda">(opcional)</span></label>
            <textarea id="apr-respuesta" class="ui-input area" rows="3" [value]="respuesta()" (input)="respuesta.set($any($event.target).value)"></textarea>
          </div>
        </div>
      }
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="aprobando.set(null)">Cancelar</button>
        <button type="button" class="ui-btn" [disabled]="!!trabajando()" (click)="aprobar()"><fa-icon [icon]="faCheck" /> Aprobar</button>
      </ng-container>
    </app-drawer>

    <!-- Registrar por alguien -->
    <app-drawer [abierto]="registrando()" titulo="Registrar permiso" subtitulo="Por ejemplo, cuando avisan por teléfono. Queda aprobado." (cerrar)="!trabajando() && registrando.set(false)">
      <app-staff-leave-form [personas]="personal()" [reemplazos]="docentes()" [docentesIds]="docentesIds()" (listo)="registrar($event)" />
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="registrando.set(false)">Cancelar</button>
        <button type="submit" form="form-permiso" class="ui-btn" [disabled]="!!trabajando()">{{ trabajando() ? 'Guardando…' : 'Registrar' }}</button>
      </ng-container>
    </app-drawer>
  `,
})
export class StaffLeavesComponent {
  private readonly servicio = inject(StaffLeaveService);
  private readonly personas = inject(PeopleService);
  private readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly espacio = inject(SessionService).activeSpace()!;

  readonly faPlus = faPlus;
  readonly faPaperclip = faPaperclip;
  readonly faUserGroup = faUserGroup;
  readonly faCheck = faCheck;
  readonly faXmark = faXmark;
  readonly faCalendarXmark = faCalendarXmark;
  readonly faTriangleExclamation = faTriangleExclamation;
  readonly estado = ESTADO_PERMISO;
  readonly rango = rangoPermiso;
  readonly enviado = fechaHoraBolivia;

  readonly permisos = rxResource({ stream: () => this.servicio.all(), defaultValue: [] });
  private readonly equipo = rxResource({
    stream: () =>
      forkJoin({
        docentes: this.personas.docentes().pipe(map((lista) => lista.filter((d) => d.activo).map((d) => ({ id: d.id, nombre: d.nombre, detalle: 'Docente' })))),
        secretarias: this.http
          .get<{ id: number; nombre: string; activa?: boolean }[]>(`${environment.API_URL}/espacios/${encodeURIComponent(this.espacio.slug)}/secretarias`)
          .pipe(map((lista) => lista.filter((s) => s.activa !== false).map((s) => ({ id: s.id, nombre: s.nombre, detalle: 'Secretaría' })))),
      }),
  });
  readonly docentes = computed<OpcionPersona[]>(() => this.equipo.value()?.docentes ?? []);
  readonly docentesIds = computed(() => this.docentes().map((d) => d.id));
  readonly personal = computed<OpcionPersona[]>(() => [...this.docentes(), ...(this.equipo.value()?.secretarias ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre)));

  readonly vista = signal<'pendientes' | 'historial'>('pendientes');
  readonly pendientes = computed(() => this.permisos.value().filter((p) => p.estado === 'pendiente'));
  // Buscador y páginas (8 por página, en dos columnas)
  readonly buscar = signal('');
  readonly filtrados = computed(() => {
    const t = sinTildes(this.buscar());
    return this.visibles().filter(
      (p) => !t || sinTildes(`${p.persona.nombre} ${p.motivo} ${this.rango(p)} ${this.estado[p.estado].label} ${p.reemplazo?.nombre ?? ''}`).includes(t),
    );
  });
  readonly pagina = linkedSignal({ source: () => [this.buscar(), this.vista()], computation: () => 1 });
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / 8)));
  readonly enPagina = computed(() => {
    const n = Math.min(this.pagina(), this.paginas());
    return this.filtrados().slice((n - 1) * 8, n * 8);
  });
  readonly visibles = computed(() => (this.vista() === 'pendientes' ? this.pendientes() : this.permisos.value().filter((p) => p.estado !== 'pendiente')));

  readonly trabajando = signal<number | 'nuevo' | null>(null);
  readonly aprobando = signal<Permiso | null>(null);
  readonly reemplazoId = signal<number | null>(null);
  readonly respuesta = signal('');
  readonly registrando = signal(false);
  private readonly formulario = viewChild(StaffLeaveFormComponent);

  verRespaldo(archivoId: number): void {
    this.archivos.openInNewTab(archivoId);
  }

  abrirAprobar(p: Permiso): void {
    this.reemplazoId.set(null);
    this.respuesta.set('');
    this.aprobando.set(p);
  }

  aprobar(): void {
    const p = this.aprobando();
    if (p) void this.responder(p, 'aprobado', this.reemplazoId(), this.respuesta());
  }

  async responder(p: Permiso, estado: 'aprobado' | 'rechazado', reemplazoId: number | null = null, respuesta = ''): Promise<void> {
    if (estado === 'rechazado' && !confirm(`¿Rechazar el permiso de ${p.persona.nombre}?`)) return;
    this.trabajando.set(p.id);
    try {
      const listo = await firstValueFrom(this.servicio.respond(p.id, estado, respuesta, reemplazoId));
      this.avisos.success(estado === 'aprobado' ? `Permiso aprobado${listo.reemplazo ? `: lo reemplaza ${listo.reemplazo.nombre}` : ''}.` : 'Permiso rechazado.');
      if (listo.choquesReemplazo) this.avisos.error(`${listo.reemplazo?.nombre} tiene sus propias clases a la misma hora en ${listo.choquesReemplazo} de ellas.`);
      this.aprobando.set(null);
      this.permisos.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trabajando.set(null);
    }
  }

  abrirRegistro(): void {
    this.formulario()?.reiniciar();
    this.registrando.set(true);
  }

  async registrar(datos: FormularioPermiso): Promise<void> {
    if (!datos.personaId) return;
    this.trabajando.set('nuevo');
    try {
      const archivoId = datos.archivo ? await firstValueFrom(this.archivos.upload('permiso', datos.archivo, datos.personaId)) : null;
      await firstValueFrom(
        this.servicio.request({
          personaId: datos.personaId,
          desde: datos.desde,
          hasta: datos.hasta,
          horaDesde: datos.horaDesde,
          horaHasta: datos.horaHasta,
          motivo: datos.motivo,
          archivoId,
          reemplazoId: datos.reemplazoId,
        }),
      );
      this.avisos.success('Permiso registrado y aprobado.');
      this.registrando.set(false);
      this.vista.set('historial');
      this.permisos.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trabajando.set(null);
    }
  }
}

const sinTildes = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
