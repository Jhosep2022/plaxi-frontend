import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  FormField,
  form,
  minLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faBell,
  faCalendarCheck,
  faClock,
  faFileMedical,
  faPaperclip,
  faPlus,
  faUserCheck,
  faUserXmark,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../core/auth/session.service';
import {
  ESTADO_DIA_LABEL,
  EstadoDia,
  EstadoLicencia,
} from '../../core/models/attendance.model';
import {
  contar,
  getDailyStatus,
  formatShortDate,
  todayIso,
} from '../../core/utils/attendance';
import { AcademicsService } from '../../services/academics.service';
import { AttendanceService } from '../../services/attendance.service';
import { SchedulesService } from '../../services/schedules.service';
import { SelectedChildService } from '../../services/selected-child.service';
import { ChildSelectorComponent } from '../../shared/ui/child-selector.component';
import { AccountProfileService } from '../../services/account-profile.service';
import { NotificationService } from '../../shared/ui/notification.service';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { subjectIcon } from '../../shared/ui/academic-icons';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { AcademyStudentAttendanceComponent } from '../academy/academy-attendance.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import { FileUploadService } from '../../core/api/file-upload.service';
import { createListView } from '../../shared/ui/list-view';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';

const LICENCIA_VACIA = { desde: '', hasta: '', motivo: '' };

// "Mi asistencia" del estudiante y "Asistencia" del padre (sobre su hijo).
// El padre además ve avisos de faltas/atrasos y puede solicitar licencias.
@Component({
  selector: 'app-my-attendance',
  host: { class: 'ui-pagina' },
  imports: [
    FaIconComponent,
    FormField,
    ApiLoadStateComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    DrawerComponent,
    ChildSelectorComponent,
    AcademyStudentAttendanceComponent,
    ListSearchComponent,
    PaginationComponent,
  ],
  templateUrl: './my-attendance.component.html',
  styleUrls: ['./my-attendance.component.css'],
})
export class MyAttendanceComponent {
  private session = inject(SessionService);
  private asistencia = inject(AttendanceService);
  private readonly schedules = inject(SchedulesService);
  private academico = inject(AcademicsService);
  private perfiles = inject(AccountProfileService);
  private avisos = inject(NotificationService);
  private archivos = inject(FileUploadService);
  private hijoActivo = inject(SelectedChildService);

  readonly estadoDiaLabel = ESTADO_DIA_LABEL;
  readonly formatShortDate = formatShortDate;
  readonly subjectIcon = subjectIcon;
  readonly faUserCheck = faUserCheck;
  readonly faUserXmark = faUserXmark;
  readonly faClock = faClock;
  readonly faFileMedical = faFileMedical;
  readonly faBell = faBell;
  readonly faPlus = faPlus;
  readonly faPaperclip = faPaperclip;
  readonly faCalendarCheck = faCalendarCheck;
  readonly faXmark = faXmark;

  readonly espacio = this.session.activeSpace()!;
  readonly esPadre = this.session.activeRole() === 'padre';
  private readonly usuarioId = this.session.userId()!;

  // Estudiante del que se muestra la asistencia (el propio o el hijo)
  readonly estudiante = rxResource({
    params: () => (this.esPadre ? this.hijoActivo.elegidoId() : 0),
    stream: () => {
      if (this.espacio.tipo !== 'colegio') return of(null);
      if (this.esPadre)
        return this.hijoActivo
          .activo()
          .pipe(map((h) => (h ? { id: h.id, nombre: h.nombre } : null)));
      return this.perfiles
        .myProfile()
        .pipe(map((p) => ({ id: this.usuarioId, nombre: p.nombre })));
    },
  });

  readonly datos = rxResource({
    params: () => this.estudiante.value()?.id ?? 0,
    stream: ({ params }) =>
      params
        ? forkJoin({
            registros: this.asistencia.getStudentRecords(params),
            licencias: this.asistencia.getStudentLeaveRequests(params),
            materias: this.schedules
              .getScheduleData(this.espacio.id)
              .pipe(map((data) => data.materias)),
          })
        : of(null),
  });

  readonly conteo = computed(() => contar(this.datos.value()?.registros ?? []));

  // Asistencia por materia
  readonly porMateria = computed(() => {
    const d = this.datos.value();
    if (!d) return [];
    return d.materias
      .map((m) => ({
        materia: m,
        conteo: contar(d.registros.filter((r) => r.materiaId === m.id)),
      }))
      .filter((x) => x.conteo.total > 0)
      .sort((a, b) => a.conteo.porcentaje - b.conteo.porcentaje);
  });

  // Resumen diario de los últimos días con clases
  readonly dias = computed(() => {
    const d = this.datos.value();
    if (!d) return [];
    const porFecha = new Map<string, typeof d.registros>();
    for (const r of d.registros)
      porFecha.set(r.fecha, [...(porFecha.get(r.fecha) ?? []), r]);
    const nombreMateria = new Map(d.materias.map((m) => [m.id, m.nombre]));
    return [...porFecha.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 10)
      .map(([fecha, registros]) => ({
        fecha,
        estado: getDailyStatus(registros) as EstadoDia,
        detalle: registros
          .filter((r) => r.estado !== 'presente')
          .map(
            (r) =>
              `${nombreMateria.get(r.materiaId) ?? 'Clase'}: ${r.estado === 'atraso' ? `atraso de ${r.minutosTarde} min` : r.estado}`,
          ),
      }));
  });

  // Avisos para el padre: faltas y atrasos de las últimas dos semanas
  readonly alertas = computed(() =>
    this.dias().filter(
      (d) =>
        d.estado === 'ausente' ||
        d.estado === 'parcial' ||
        d.estado === 'atraso',
    ),
  );

  readonly licencias = computed(() => this.datos.value()?.licencias ?? []);
  readonly subjectsView = createListView(this.porMateria, {
    pageSize: 5,
    searchText: (row) => row.materia.nombre,
  });
  readonly daysView = createListView(this.dias, {
    pageSize: 5,
    searchText: (row) => `${row.fecha} ${formatShortDate(row.fecha)} ${this.estadoDiaLabel[row.estado]} ${row.detalle.join(' ')}`,
  });
  readonly alertsView = createListView(this.alertas, {
    pageSize: 5,
    searchText: (row) => `${row.fecha} ${formatShortDate(row.fecha)} ${this.estadoDiaLabel[row.estado]} ${row.detalle.join(' ')}`,
  });
  readonly leavesView = createListView(this.licencias, {
    pageSize: 5,
    searchText: (row) => `${row.desde} ${row.hasta} ${this.rango(row.desde, row.hasta)} ${row.motivo} ${this.estadoLicenciaLabel(row.estado)} ${row.archivo} ${row.respuesta}`,
  });

  // ---------- Solicitar licencia (padre) ----------
  readonly drawerAbierto = signal(false);
  readonly guardando = signal(false);
  // The backing chosen for the request: it is uploaded when the request is sent
  readonly archivo = signal<File | null>(null);
  readonly errorArchivo = signal('');
  private readonly inputArchivo = viewChild<ElementRef<HTMLInputElement>>('inputArchivo');
  readonly hoy = todayIso();
  readonly modelo = signal({ ...LICENCIA_VACIA });
  readonly formulario = form(this.modelo, (s) => {
    required(s.desde, { message: 'Elige desde qué día.' });
    required(s.hasta, { message: 'Elige hasta qué día.' });
    validate(s.hasta, ({ value, valueOf }) =>
      value() && valueOf(s.desde) && value() < valueOf(s.desde)
        ? {
            kind: 'orden',
            message: 'Debe ser igual o posterior a la fecha de inicio.',
          }
        : undefined,
    );
    required(s.motivo, { message: 'Cuéntanos el motivo.' });
    minLength(s.motivo, 10, {
      message: 'Describe el motivo con al menos 10 caracteres.',
    });
  });

  // Every request starts empty: dates of today, no reason and no file (also after another child's request)
  abrirSolicitud(): void {
    this.modelo.set({ desde: this.hoy, hasta: this.hoy, motivo: '' });
    this.quitarArchivo();
    this.formulario().reset();
    this.drawerAbierto.set(true);
  }

  elegirArchivo(event: Event): void {
    const elegido = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!elegido) return;
    if (!RESPALDO_TIPOS.includes(elegido.type)) {
      this.errorArchivo.set('Sube un PDF o una foto (JPG, PNG o WEBP).');
      this.limpiarInput();
      return;
    }
    if (elegido.size > RESPALDO_MAX_BYTES) {
      this.errorArchivo.set('El archivo pesa más de 5 MB. Sube uno más liviano o una foto.');
      this.limpiarInput();
      return;
    }
    this.errorArchivo.set('');
    this.archivo.set(elegido);
  }

  quitarArchivo(): void {
    this.archivo.set(null);
    this.errorArchivo.set('');
    this.limpiarInput();
  }

  private limpiarInput(): void {
    const input = this.inputArchivo()?.nativeElement;
    if (input) input.value = '';
  }

  tamano(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  verRespaldo(archivoId: number): void {
    this.archivos.openInNewTab(archivoId);
  }

  solicitar(): void {
    const est = this.estudiante.value();
    if (!est) return;
    submit(this.formulario, async () => {
      this.guardando.set(true);
      try {
        const elegido = this.archivo();
        const archivoId = elegido ? await firstValueFrom(this.archivos.upload('licencia', elegido, est.id)) : null;
        await firstValueFrom(
          this.asistencia.requestLeave({
            espacioId: this.espacio.id,
            estudianteId: est.id,
            solicitadaPor: this.usuarioId,
            ...this.modelo(),
            motivo: this.modelo().motivo.trim(),
            archivo: elegido?.name ?? '',
            archivoId,
          }),
        );
        this.quitarArchivo();
        this.avisos.success('Licencia solicitada. La dirección la revisará.');
        this.drawerAbierto.set(false);
        this.datos.reload();
      } catch (error) {
        this.avisos.error(getErrorMessage(error));
      } finally {
        this.guardando.set(false);
      }
    });
  }

  estadoLicenciaLabel(estado: EstadoLicencia): string {
    return {
      pendiente: 'Pendiente',
      aprobada: 'Aprobada',
      rechazada: 'Rechazada',
    }[estado];
  }

  rango(desde: string, hasta: string): string {
    return desde === hasta
      ? formatShortDate(desde)
      : `${formatShortDate(desde)} – ${formatShortDate(hasta)}`;
  }
  readonly loadResources = [this.estudiante, this.datos];
  readonly hasLoadError = computed(() =>
    this.loadResources.some((resource) => !!resource.error()),
  );
}

const RESPALDO_TIPOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const RESPALDO_MAX_BYTES = 5 * 1024 * 1024;
