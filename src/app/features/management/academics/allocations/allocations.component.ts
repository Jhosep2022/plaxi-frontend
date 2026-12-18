import { ApiLoadStateComponent } from '../../../../shared/ui/api-load-state.component';
import {
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faCalendarDays,
  faChalkboardTeacher,
  faCheck,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../../core/auth/session.service';
import {
  Gestion,
  DIAS_SEMANA,
  NIVELES,
  Paralelo,
  compararParalelos,
  paraleloLabel,
} from '../../../../core/models/academics.model';
import { AcademicsService } from '../../../../services/academics.service';
import { SchedulesService } from '../../../../services/schedules.service';
import { choquesDelParalelo, materiasParaAsignar } from './teacher-clashes';
import { Ajuste, ajusteDocente } from './teacher-fit';
import { NotificationService } from '../../../../shared/ui/notification.service';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { subjectIcon, getErrorMessage } from '../academics.ui';
import { SELECT } from '../../../../shared/ui/select.component';

// Carga horaria semanal de referencia para un docente a tiempo completo
const HORAS_COMPLETAS = 40;

@Component({
  selector: 'app-allocations',
  host: { class: 'ui-pagina' },
  imports: [
    ...SELECT,
    FaIconComponent,
    RouterLink,
    ApiLoadStateComponent,
    PageHeaderComponent,
    EmptyStateComponent,
  ],
  templateUrl: './allocations.component.html',
  styleUrls: ['./allocations.component.css'],
})
export class AllocationsComponent {
  private academico = inject(AcademicsService);
  private avisos = inject(NotificationService);
  private horarios = inject(SchedulesService);
  protected readonly session = inject(SessionService);
  private readonly espacioId = this.session.activeSpace()!.id;

  readonly paraleloLabel = paraleloLabel;
  readonly subjectIcon = subjectIcon;
  readonly horasCompletas = HORAS_COMPLETAS;
  readonly faCheck = faCheck;
  readonly faCalendarDays = faCalendarDays;
  readonly faChalkboardTeacher = faChalkboardTeacher;
  readonly faTriangleExclamation = faTriangleExclamation;

  readonly years = rxResource({
    stream: () => this.academico.getAcademicYears(this.espacioId),
    defaultValue: [],
  });
  readonly yearId = linkedSignal<Gestion[], number | undefined>({
    source: () => this.years.value(),
    computation: (years, previous) =>
      previous && years.some((year) => year.id === previous.value)
        ? previous.value
        : (years.find((year) => year.estado === 'activa')?.id ?? years[0]?.id),
  });
  readonly gestion = rxResource({
    params: () => this.yearId(),
    stream: ({ params }) =>
      of(this.years.value().find((year) => year.id === params)),
  });
  selectYear(value: string): void {
    this.yearId.set(Number(value));
  }
  readonly paralelos = rxResource({
    params: () => this.yearId(),
    stream: ({ params }) =>
      this.academico.getClassGroups(this.espacioId, params),
    defaultValue: [],
  });
  readonly materias = rxResource({
    stream: () => this.academico.getSubjects(this.espacioId),
    defaultValue: [],
  });
  readonly docentes = rxResource({
    stream: () => this.academico.getTeachers(this.espacioId),
    defaultValue: [],
  });
  readonly asignaciones = rxResource({
    params: () => this.yearId(),
    stream: ({ params }) =>
      this.academico.getAllocations(this.espacioId, params),
    defaultValue: [],
  });

  // Clases del horario de la gestión activa (los choques solo se revisan en esa gestión)
  readonly clases = rxResource({
    params: () => (this.gestion.value()?.estado === 'activa' ? this.yearId() : undefined),
    stream: ({ params }) => (params ? this.horarios.getActiveClasses(this.espacioId) : of([])),
    defaultValue: [],
  });

  // Paralelo elegido: por defecto el primero; se mantiene la elección mientras exista
  readonly seleccionadoId = linkedSignal<Paralelo[], number>({
    source: () => this.paralelos.value(),
    computation: (lista, previo) =>
      previo && lista.some((p) => p.id === previo.value)
        ? previo.value
        : ([...lista].sort(compararParalelos)[0]?.id ?? 0),
  });

  readonly seleccionado = computed(
    () =>
      this.paralelos.value().find((p) => p.id === this.seleccionadoId()) ??
      null,
  );
  readonly guardandoMateria = signal(0);

  // Paralelos agrupados por nivel, con su avance de asignación
  readonly grupos = computed(() => {
    const materiasPorNivel = new Map<string, number>();
    for (const m of this.materias.value())
      materiasPorNivel.set(m.nivel, (materiasPorNivel.get(m.nivel) ?? 0) + 1);
    const asignadas = new Map<number, number>();
    for (const a of this.asignaciones.value())
      asignadas.set(a.paraleloId, (asignadas.get(a.paraleloId) ?? 0) + 1);

    return NIVELES.map((n) => ({
      nivel: n.label,
      paralelos: this.paralelos
        .value()
        .filter((p) => p.nivel === n.id)
        .map((p) => ({
          paralelo: p,
          asignadas: asignadas.get(p.id) ?? 0,
          total: materiasPorNivel.get(p.nivel) ?? 0,
        })),
    })).filter((g) => g.paralelos.length > 0);
  });

  // Materias del paralelo elegido con su docente actual
  readonly filas = computed(() => {
    const p = this.seleccionado();
    if (!p) return [];
    const docentePorMateria = new Map(
      this.asignaciones
        .value()
        .filter((a) => a.paraleloId === p.id)
        .map((a) => [a.materiaId, a.docenteId]),
    );
    return this.materias
      .value()
      .filter((m) => m.nivel === p.nivel)
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((m) => {
        const docenteId = docentePorMateria.get(m.id) ?? 0;
        const candidatos = this.candidatos(m, docenteId);
        // Asignación de antes que no calza con la especialidad del docente: se avisa en la fila
        const fueraDeArea = candidatos.find((c) => c.docente.id === docenteId)?.ajuste === 'no';
        return { materia: m, docenteId, candidatos, fueraDeArea };
      });
  });

  // Docentes para una materia: primero los de su especialidad; los de otra área no se pueden elegir
  private candidatos(materia: { nombre: string; nivel: string }, actual: number) {
    const orden: Record<Ajuste, number> = { si: 0, 'sin-dato': 1, no: 2 };
    const grupo: Record<Ajuste, string> = { si: 'De su especialidad', 'sin-dato': 'Sin especialidad registrada', no: 'De otra especialidad' };
    return this.docentes
      .value()
      .filter((d) => d.activo || d.id === actual)
      .map((d) => {
        const ajuste = ajusteDocente(d.especialidad, materia);
        return {
          docente: d,
          ajuste,
          grupo: grupo[ajuste],
          bloqueado: ajuste === 'no' && d.id !== actual,
          pista: ajuste === 'no' ? `Es de ${d.especialidad}: cambia su especialidad en Docentes si también la dicta` : undefined,
        };
      })
      .sort((a, b) => orden[a.ajuste] - orden[b.ajuste] || a.docente.nombre.localeCompare(b.docente.nombre));
  }

  // Materias del paralelo que el docente elegido no puede dictar por su especialidad (el botón las salta)
  readonly fueraDeEspecialidad = computed(() => {
    const docente = this.docentes.value().find((d) => d.id === +this.docenteParaTodas());
    if (!docente) return [] as string[];
    return this.filas()
      .filter((f) => ajusteDocente(docente.especialidad, f.materia) === 'no')
      .map((f) => f.materia.nombre);
  });

  readonly resumen = computed(() => {
    const total = this.grupos().reduce(
      (s, g) => s + g.paralelos.reduce((t, p) => t + p.total, 0),
      0,
    );
    return { asignadas: this.asignaciones.value().length, total };
  });

  // Horas semanales y paralelos de cada docente según sus asignaciones
  readonly carga = computed(() => {
    const horasMateria = new Map(
      this.materias.value().map((m) => [m.id, m.horasSemanales]),
    );
    return this.docentes
      .value()
      .map((d) => {
        const propias = this.asignaciones
          .value()
          .filter((a) => a.docenteId === d.id);
        return {
          docente: d,
          horas: propias.reduce(
            (s, a) => s + (horasMateria.get(a.materiaId) ?? 0),
            0,
          ),
          paralelos: new Set(propias.map((a) => a.paraleloId)).size,
        };
      })
      .sort((a, b) => b.horas - a.horas);
  });

  async asignar(materiaId: number, docenteId: number): Promise<void> {
    const p = this.seleccionado();
    const gestion = this.gestion.value();
    if (!p || !gestion) return;
    this.guardandoMateria.set(materiaId);
    try {
      await firstValueFrom(
        this.academico.assignTeacher(
          this.espacioId,
          gestion.id,
          p.id,
          materiaId,
          docenteId,
        ),
      );
      const docente = this.docentes.value().find((d) => d.id === docenteId);
      this.avisos.success(
        docente
          ? `${docente.nombre} asignado a ${paraleloLabel(p)}.`
          : 'Docente quitado de la materia.',
      );
      this.asignaciones.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.guardandoMateria.set(0);
    }
  }

  // ---------- Un docente para todas las materias (en primaria, el profesor de aula) ----------
  readonly docenteParaTodas = signal('0');
  readonly reemplazar = signal(false);
  readonly asignandoTodas = signal(false);
  readonly pendientesParaTodas = computed(() => this.materiasDelBoton().length);
  private materiasDelBoton(): number[] {
    const fuera = new Set(this.fueraDeEspecialidad());
    const filas = this.filas().filter((f) => !fuera.has(f.materia.nombre));
    return materiasParaAsignar(filas, +this.docenteParaTodas(), this.reemplazar());
  }

  async asignarTodas(): Promise<void> {
    const p = this.seleccionado();
    const gestion = this.gestion.value();
    const docenteId = +this.docenteParaTodas();
    const docente = this.docentes.value().find((d) => d.id === docenteId);
    if (!p || !gestion || !docente) return;
    const ids = this.materiasDelBoton();
    if (!ids.length) return;
    this.asignandoTodas.set(true);
    let hechas = 0;
    try {
      for (const materiaId of ids) {
        await firstValueFrom(this.academico.assignTeacher(this.espacioId, gestion.id, p.id, materiaId, docenteId));
        hechas++;
      }
      this.avisos.success(`${docente.nombre} quedó en ${hechas} ${hechas === 1 ? 'materia' : 'materias'} de ${paraleloLabel(p)}.`);
      this.docenteParaTodas.set('0');
    } catch (error) {
      this.avisos.error(`${hechas ? `Se asignaron ${hechas} de ${ids.length}. ` : ''}${getErrorMessage(error)}`);
    } finally {
      this.asignandoTodas.set(false);
      this.asignaciones.reload();
    }
  }

  // Choques de horario del paralelo elegido, en palabras, para que la dirección los ajuste
  readonly choques = computed(() => {
    const p = this.seleccionado();
    if (!p) return [];
    const materia = new Map(this.materias.value().map((m) => [m.id, m.nombre]));
    const docente = new Map(this.docentes.value().map((d) => [d.id, d.nombre]));
    const paralelos = this.paralelos.value();
    const paralelo = new Map(paralelos.map((x) => [x.id, x]));
    return choquesDelParalelo(p.id, paralelos, this.clases.value(), this.asignaciones.value()).map((c) => {
      const otro = paralelo.get(c.otroParaleloId);
      return {
        cuando: `${DIAS_SEMANA.find((d) => d.id === c.dia)?.largo ?? 'Día ' + c.dia}, periodo ${c.bloque + 1}`,
        docente: docente.get(c.docenteId) ?? 'Docente',
        materia: materia.get(c.materiaId) ?? 'Materia',
        otro: `${otro ? paraleloLabel(otro) : 'otro paralelo'} · ${materia.get(c.otraMateriaId) ?? 'materia'}`,
      };
    });
  });

  iniciales(nombre: string): string {
    return nombre
      .split(' ')
      .map((p) => p.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
  readonly loadResources = [
    this.years,
    this.gestion,
    this.paralelos,
    this.materias,
    this.docentes,
    this.asignaciones,
  ];
  readonly hasLoadError = computed(() =>
    this.loadResources.some((resource) => !!resource.error()),
  );
}
