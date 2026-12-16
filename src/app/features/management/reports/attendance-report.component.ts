import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faClock, faFileCsv, faFileMedical, faPrint, faUserCheck, faUserXmark } from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../core/auth/session.service';
import { classGroupLabel, compararParalelos } from '../../../core/models/academics.model';
import { RegistroAsistencia } from '../../../core/models/attendance.model';
import { contar, formatShortDate, todayIso, addDays } from '../../../core/utils/attendance';
import { downloadCsv } from '../../../core/utils/reports';
import { AcademicsService } from '../../../services/academics.service';
import { AttendanceService } from '../../../services/attendance.service';
import { BarChartComponent, ColumnChartComponent, ChartItem } from '../../../shared/reports/charts.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { injectPrintMode } from '../../../shared/reports/print-mode';
import { ListSearchComponent } from '../../../shared/ui/list-search.component';
import { createListView } from '../../../shared/ui/list-view';
import { PaginationComponent } from '../../../shared/ui/pagination.component';

const META = 90; // % de asistencia esperado; por debajo se marca en tono de advertencia

// Reporte de asistencia de estudiantes en un rango de fechas: por curso, por día y estudiantes con más faltas
@Component({
  selector: 'app-attendance-report',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, PageHeaderComponent, EmptyStateComponent, BarChartComponent, ColumnChartComponent, ListSearchComponent, PaginationComponent, ApiLoadStateComponent],
  templateUrl: './attendance-report.component.html',
  styleUrls: ['./reports.css'],
})
export class AttendanceReportComponent {
  private academico = inject(AcademicsService);
  private asistencia = inject(AttendanceService);
  private readonly espacioId = inject(SessionService).activeSpace()!.id;
  private readonly printing = injectPrintMode();

  readonly META = META;
  readonly faClock = faClock;
  readonly faFileCsv = faFileCsv;
  readonly faFileMedical = faFileMedical;
  readonly faPrint = faPrint;
  readonly faUserCheck = faUserCheck;
  readonly faUserXmark = faUserXmark;

  readonly hoy = todayIso();
  readonly desde = signal(addDays(this.hoy, -14));
  readonly hasta = signal(this.hoy);

  readonly datos = rxResource({
    params: () => ({ desde: this.desde(), hasta: this.hasta() }),
    stream: ({ params }) =>
      forkJoin({
        registros: this.asistencia.getRecordsBetween(this.espacioId, params.desde, params.hasta),
        estudiantes: this.asistencia.getStudents(),
        paralelos: this.academico.getActiveClassGroups(this.espacioId),
        materias: this.academico.getSubjects(this.espacioId),
      }),
  });

  private readonly registros = computed(() => this.datos.value()?.registros ?? []);
  readonly general = computed(() => contar(this.registros()));
  readonly diasConClases = computed(() => new Set(this.registros().map((r) => r.fecha)).size);

  readonly porCurso = computed<ChartItem[]>(() => {
    const d = this.datos.value();
    if (!d) return [];
    return [...d.paralelos].sort(compararParalelos).flatMap((p) => {
      const c = contar(this.registros().filter((r) => r.paraleloId === p.id));
      return c.total ? [{ etiqueta: classGroupLabel(p), valor: c.porcentaje, texto: `${c.porcentaje}%`, detalle: `${c.ausente} faltas · ${c.atraso} atrasos`, alerta: c.porcentaje < META }] : [];
    });
  });

  readonly porDia = computed<ChartItem[]>(() => {
    const porFecha = new Map<string, RegistroAsistencia[]>();
    for (const r of this.registros()) porFecha.set(r.fecha, [...(porFecha.get(r.fecha) ?? []), r]);
    return [...porFecha.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, rs]) => {
      const c = contar(rs);
      return { etiqueta: formatShortDate(fecha).split(', ').at(-1)!, valor: c.porcentaje, texto: `${c.porcentaje}%`, alerta: c.porcentaje < META };
    });
  });

  readonly porMateria = computed<ChartItem[]>(() => {
    const d = this.datos.value();
    if (!d) return [];
    const nombres = new Map(d.materias.map((m) => [m.id, m.nombre]));
    const grupos = new Map<string, RegistroAsistencia[]>();
    for (const r of this.registros()) {
      const nombre = nombres.get(r.materiaId) ?? 'Materia';
      grupos.set(nombre, [...(grupos.get(nombre) ?? []), r]);
    }
    return [...grupos.entries()]
      .map(([materia, rs]) => {
        const c = contar(rs);
        return { etiqueta: materia, valor: c.porcentaje, texto: `${c.porcentaje}%`, detalle: `${c.total} registros`, alerta: c.porcentaje < META };
      })
      .sort((a, b) => a.valor - b.valor);
  });

  // Estudiantes con faltas o atrasos, de más a menos faltas
  readonly estudiantes = computed(() => {
    const d = this.datos.value();
    if (!d) return [];
    const cursos = new Map(d.paralelos.map((p) => [p.id, classGroupLabel(p)]));
    const porEstudiante = new Map<number, RegistroAsistencia[]>();
    for (const r of this.registros()) porEstudiante.set(r.estudianteId, [...(porEstudiante.get(r.estudianteId) ?? []), r]);
    return d.estudiantes
      .filter((e) => porEstudiante.has(e.id))
      .map((e) => ({ id: e.id, nombre: e.nombre, curso: cursos.get(e.paraleloId) ?? 'Sin curso', conteo: contar(porEstudiante.get(e.id)!) }))
      .filter((x) => x.conteo.ausente || x.conteo.atraso)
      .sort((a, b) => b.conteo.ausente - a.conteo.ausente || b.conteo.atraso - a.conteo.atraso || a.conteo.porcentaje - b.conteo.porcentaje);
  });

  readonly courses = createListView(this.porCurso, { pageSize: 8, searchText: (course) => course.etiqueta, showAll: this.printing });
  readonly days = createListView(this.porDia, { pageSize: 12, showAll: this.printing });
  readonly subjects = createListView(this.porMateria, { pageSize: 8, searchText: (subject) => subject.etiqueta, showAll: this.printing });
  readonly studentsWithAbsences = createListView(this.estudiantes, {
    pageSize: 10,
    searchText: (student) => student.nombre + ' ' + student.curso,
    showAll: this.printing,
  });

  cambiarDesde(valor: string): void {
    if (valor && valor <= this.hasta()) this.desde.set(valor);
  }

  cambiarHasta(valor: string): void {
    if (valor && valor >= this.desde() && valor <= this.hoy) this.hasta.set(valor);
  }

  exportar(): void {
    downloadCsv(`asistencia-${this.desde()}-a-${this.hasta()}`, ['Estudiante', 'Curso', 'Clases', 'Faltas', 'Atrasos', 'Licencias', '% asistencia'],
      this.studentsWithAbsences.filtered().map((e) => [e.nombre, e.curso, e.conteo.total, e.conteo.ausente, e.conteo.atraso, e.conteo.licencia, e.conteo.porcentaje]));
  }

  imprimir(): void {
    window.print();
  }
}
