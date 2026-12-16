import { type Permiso, StaffLeaveService } from '../../../services/staff-leave.service';
import { catchError } from 'rxjs/operators';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faClock, faFileCsv, faHourglassHalf, faMagnifyingGlass, faPrint, faUserClock, faUserXmark } from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../core/auth/session.service';
import { todayIso, addDays } from '../../../core/utils/attendance';
import { downloadCsv, datesBetween, calculatePercentage } from '../../../core/utils/reports';
import { AcademicsService } from '../../../services/academics.service';
import { TimeTrackingService } from '../../../services/time-tracking.service';
import { BarChartComponent, ChartItem } from '../../../shared/reports/charts.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { injectPrintMode } from '../../../shared/reports/print-mode';
import { ListSearchComponent } from '../../../shared/ui/list-search.component';
import { createListView } from '../../../shared/ui/list-view';
import { PaginationComponent } from '../../../shared/ui/pagination.component';

const META = 90; // % de puntualidad esperado

interface FilaDocente {
  id: number;
  nombre: string;
  esperados: number; // días que tenía que marcar
  aTiempo: number;
  atrasos: number;
  minutosAtraso: number;
  faltas: number; // días pasados sin marcar entrada
  salidasAnticipadas: number;
  conPermiso: number; // días con un permiso aprobado: no cuentan como falta ni atraso
  puntualidad: number; // % de días a tiempo sobre los días que ya pasaron
}

// Reporte de puntualidad del personal a partir de las marcaciones con QR + GPS
@Component({
  selector: 'app-punctuality-report',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, PageHeaderComponent, EmptyStateComponent, BarChartComponent, ListSearchComponent, PaginationComponent],
  templateUrl: './punctuality.component.html',
  styleUrls: ['./reports.css'],
})
export class PunctualityComponent {
  private academico = inject(AcademicsService);
  private marcacion = inject(TimeTrackingService);
  private permisos = inject(StaffLeaveService);
  private readonly espacioId = inject(SessionService).activeSpace()!.id;
  private readonly printing = injectPrintMode();

  readonly META = META;
  readonly faClock = faClock;
  readonly faFileCsv = faFileCsv;
  readonly faHourglassHalf = faHourglassHalf;
  readonly searchIcon = faMagnifyingGlass;
  readonly faPrint = faPrint;
  readonly faUserClock = faUserClock;
  readonly faUserXmark = faUserXmark;

  readonly hoy = todayIso();
  readonly desde = signal(addDays(this.hoy, -14));
  readonly hasta = signal(this.hoy);

  readonly datos = rxResource({
    params: () => ({ desde: this.desde(), hasta: this.hasta() }),
    stream: ({ params }) =>
      forkJoin({
        marcaciones: this.marcacion.getEntriesBetween(this.espacioId, params.desde, params.hasta),
        docentes: this.academico.getTeachers(this.espacioId),
        permisos: this.permisos.all().pipe(catchError(() => of([] as Permiso[]))),
      }),
  });

  readonly filas = computed<FilaDocente[]>(() => {
    const d = this.datos.value();
    if (!d) return [];
    const filas = new Map<number, FilaDocente>();
    const fila = (docenteId: number) => {
      if (!filas.has(docenteId)) {
        const nombre = d.docentes.find((x) => x.id === docenteId)?.nombre ?? `Docente ${docenteId}`;
        filas.set(docenteId, { id: docenteId, nombre, esperados: 0, aTiempo: 0, atrasos: 0, minutosAtraso: 0, faltas: 0, salidasAnticipadas: 0, conPermiso: 0, puntualidad: 0 });
      }
      return filas.get(docenteId)!;
    };
    for (const fecha of datesBetween(this.desde(), this.hasta())) {
      for (const { docenteId } of this.marcacion.getExpectedTeachers(this.espacioId, fecha)) {
        const f = fila(docenteId);
        f.esperados++;
        const delDia = d.marcaciones.filter((m) => m.docenteId === docenteId && m.fecha === fecha);
        const entrada = delDia.find((m) => m.tipo === 'entrada');
        // Approved permission: a whole day is never an absence; some hours cover a missing or late entry
        const permiso = d.permisos.find((p) => p.estado === 'aprobado' && p.persona.id === docenteId && p.desde <= fecha && fecha <= p.hasta);
        if (permiso && (!permiso.horaDesde || !entrada || entrada.estado === 'atraso')) {
          if (fecha < this.hoy || entrada) f.conPermiso++;
          continue;
        }
        if (!entrada) {
          if (fecha < this.hoy) f.faltas++;
        } else if (entrada.estado === 'atraso') {
          f.atrasos++;
          f.minutosAtraso += entrada.minutos;
        } else {
          f.aTiempo++;
        }
        if (delDia.some((m) => m.estado === 'salida-anticipada')) f.salidasAnticipadas++;
      }
    }
    return [...filas.values()]
      .map((f) => ({ ...f, puntualidad: calculatePercentage(f.aTiempo, f.aTiempo + f.atrasos + f.faltas) }))
      .sort((a, b) => a.puntualidad - b.puntualidad || a.nombre.localeCompare(b.nombre));
  });

  readonly teachers = createListView(this.filas, { pageSize: 10, searchText: (teacher) => teacher.nombre, showAll: this.printing });

  readonly resumen = computed(() => {
    const fs = this.teachers.filtered();
    const suma = (k: keyof FilaDocente) => fs.reduce((s, f) => s + (f[k] as number), 0);
    const aTiempo = suma('aTiempo');
    return {
      puntualidad: calculatePercentage(aTiempo, aTiempo + suma('atrasos') + suma('faltas')),
      atrasos: suma('atrasos'),
      minutos: suma('minutosAtraso'),
      faltas: suma('faltas'),
    };
  });

  readonly grafico = computed<ChartItem[]>(() =>
    this.teachers.visible().map((f) => ({ etiqueta: f.nombre, valor: f.puntualidad, texto: `${f.puntualidad}%`, detalle: `${f.aTiempo} de ${f.aTiempo + f.atrasos + f.faltas} días a tiempo`, alerta: f.puntualidad < META }))
  );

  cambiarDesde(valor: string): void {
    if (valor && valor <= this.hasta()) this.desde.set(valor);
  }

  cambiarHasta(valor: string): void {
    if (valor && valor >= this.desde() && valor <= this.hoy) this.hasta.set(valor);
  }

  exportar(): void {
    downloadCsv(`puntualidad-${this.desde()}-a-${this.hasta()}`, ['Docente', 'Días con clases', 'A tiempo', 'Atrasos', 'Minutos de atraso', 'Faltas', 'Salidas anticipadas', '% puntualidad'],
      this.teachers.filtered().map((f) => [f.nombre, f.esperados, f.aTiempo, f.atrasos, f.minutosAtraso, f.faltas, f.salidasAnticipadas, f.puntualidad]));
  }

  imprimir(): void {
    window.print();
  }
}
