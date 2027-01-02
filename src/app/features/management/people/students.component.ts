import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { AvatarComponent } from '../../../shared/ui/avatar.component';
import { Tooltip } from 'primeng/tooltip';
import { formatDateWithYear } from '../../../core/utils/attendance';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  FormField,
  form,
  maxLength,
  pattern,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faChild,
  faMagnifyingGlass,
  faPen,
  faStar,
  faPlus,
  faUserClock,
  faUserGraduate,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../core/auth/session.service';
import {
  NIVELES,
  classGroupLabel,
  compararParalelos,
  paraleloLabel,
  type Paralelo,
} from '../../../core/models/academics.model';
import { Estudiante } from '../../../core/models/attendance.model';
import {
  PARENTESCOS,
  edad,
  iniciales,
} from '../../../core/models/people.model';
import { todayIso } from '../../../core/utils/attendance';

import {
  PeopleService,
  personNameFields,
  personFullName,
} from '../../../services/people.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { DrawerComponent } from '../../../shared/ui/drawer.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { getErrorMessage } from '../academics/academics.ui';
import { PATRON_CI, PATRON_RUDE } from './people.ui';
import { SELECT } from '../../../shared/ui/select.component';

const ESTUDIANTE_VACIO = {
  nombre: '',
  givenNames: '',
  firstSurname: '',
  secondSurname: '',
  ci: '',
  rude: '',
  fechaNacimiento: '',
  paraleloId: '0',
};
const SIN_CURSO = 'sin-curso';

// Estudiantes del colegio: datos personales, curso y padres / tutores registrados
@Component({
  selector: 'app-students',
  host: { class: 'ui-pagina' },
  imports: [
    ...SELECT,
    FaIconComponent,
    FormField,
    PageHeaderComponent,
    DrawerComponent,
    RouterLink,
    AvatarComponent,
    Tooltip,
  ],
  templateUrl: './students.component.html',
  styleUrls: ['./people.css'],
})
export class StudentsComponent {
  private personas = inject(PeopleService);

  private avisos = inject(NotificationService);
  private readonly espacioId = inject(SessionService).activeSpace()!.id;

  readonly SIN_CURSO = SIN_CURSO;
  readonly levels = NIVELES;
  readonly classGroupLabel = classGroupLabel;
  readonly iniciales = iniciales;
  readonly paraleloLabel = paraleloLabel;
  readonly fechaLarga = formatDateWithYear;
  readonly faChild = faChild;
  readonly faMagnifyingGlass = faMagnifyingGlass;
  readonly faPen = faPen;
  readonly faStar = faStar;
  readonly faPlus = faPlus;
  readonly faUserClock = faUserClock;
  readonly faUserGraduate = faUserGraduate;
  readonly hoy = todayIso();
  readonly importRoute = inject(SessionService).roleRoute(
    'personas',
    'carga-excel',
  );
  readonly newAccess = signal<{ username: string; password: string } | null>(
    null,
  );

  readonly estudiantes = rxResource({
    stream: () => this.personas.estudiantes(),
    defaultValue: [],
  });
  readonly paralelos = rxResource({
    stream: () => this.personas.classGroups(),
    defaultValue: [],
  });
  readonly padres = rxResource({
    stream: () => this.personas.padres(),
    defaultValue: [],
  });
  readonly vinculos = rxResource({
    stream: () => this.personas.vinculos(),
    defaultValue: [],
  });
  readonly cuentas = rxResource({
    stream: () => this.personas.cuentas(this.espacioId),
    defaultValue: new Set<number>(),
  });

  readonly cursos = computed(() =>
    [...this.paralelos.value()].sort(compararParalelos),
  );
  private readonly coursesById = computed(() => new Map(this.cursos().map((group) => [group.id, group])));

  readonly selectedLevel = signal('todos');
  readonly filteredCourses = computed(() => {
    const level = this.selectedLevel();
    return this.cursos().filter((group) => level === 'todos' || group.nivel === level);
  });

  // Padres / tutores de cada estudiante: "Rosa Quispe (Madre)", each one a link to their record
  readonly tutoresDe = computed(() => {
    const nombres = new Map(this.padres.value().map((p) => [p.id, p.nombre]));
    const mapa = new Map<number, { padreId: number; etiqueta: string }[]>();
    for (const v of this.vinculos.value()) {
      const etiqueta = `${nombres.get(v.padreId) ?? '—'} (${PARENTESCOS.find((p) => p.id === v.parentesco)?.label})`;
      mapa.set(v.estudianteId, [...(mapa.get(v.estudianteId) ?? []), { padreId: v.padreId, etiqueta }]);
    }
    return mapa;
  });

  readonly busqueda = signal('');
  readonly curso = linkedSignal<Paralelo[], string>({
    source: this.filteredCourses,
    computation: (courses, previous) => {
      const selection = previous?.value ?? 'todos';
      if (selection === SIN_CURSO && this.selectedLevel() === 'todos') return selection;
      return courses.some((group) => String(group.id) === selection) ? selection : 'todos';
    },
  });

  readonly conteo = computed(() => {
    const todos = this.estudiantes.value();
    return {
      total: todos.length,
      inscritos: todos.filter((e) => e.paraleloId).length,
      sinCurso: todos.filter((e) => !e.paraleloId).length,
      sinTutor: todos.filter((e) => !this.tutoresDe().has(e.id)).length,
    };
  });

  readonly visibles = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const curso = this.curso();
    const level = this.selectedLevel();
    return this.estudiantes
      .value()
      .filter((student) => level === 'todos' || this.coursesById().get(student.paraleloId)?.nivel === level)
      .filter(
        (e) =>
          curso === 'todos' ||
          (curso === SIN_CURSO
            ? !e.paraleloId
            : e.paraleloId === Number(curso)),
      )
      .filter(
        (e) =>
          !texto ||
          e.nombre.toLowerCase().includes(texto) ||
          e.ci.includes(texto) ||
          !!e.rude?.toLowerCase().includes(texto),
      );
  });

  cursoDe(e: Estudiante): string {
    const group = this.coursesById().get(e.paraleloId);
    return group ? classGroupLabel(group) : '';
  }

  edadDe(e: Estudiante): number {
    return edad(e.fechaNacimiento, this.hoy);
  }

  // ---------- Formulario ----------
  readonly drawerAbierto = signal(false);
  readonly editando = signal<Estudiante | null>(null);
  readonly guardando = signal(false);
  readonly modelo = signal({ ...ESTUDIANTE_VACIO });
  readonly formulario = form(this.modelo, (s) => {
    required(s.givenNames, { message: 'Escribe los nombres.' });
    maxLength(s.givenNames, 60);
    required(s.firstSurname, { message: 'Escribe el primer apellido.' });
    maxLength(s.firstSurname, 40);
    maxLength(s.secondSurname, 40);
    // A student loaded from the SIE may have only the RUDE: the CI is completed later
    validate(s.ci, ({ value, valueOf }) =>
      !value().trim() && !valueOf(s.rude).replace(/\s/g, '')
        ? { kind: 'required', message: 'Escribe el CI o el RUDE.' }
        : undefined,
    );
    pattern(s.ci, PATRON_CI, {
      message: 'Solo números (con complemento opcional, ej. 9123456-1A).',
    });
    // Copied from the libreta it may come with spaces: they are removed when saving
    validate(s.rude, ({ value }) => {
      const rude = value().replace(/\s/g, '');
      return rude && !PATRON_RUDE.test(rude)
        ? { kind: 'rude', message: 'Son números y a veces una letra al final. Cópialo de la libreta o del SIE.' }
        : undefined;
    });
    required(s.fechaNacimiento, { message: 'Indica la fecha de nacimiento.' });
    validate(s.fechaNacimiento, ({ value }) => {
      if (!value()) return undefined;
      const anios = edad(value(), this.hoy);
      return anios < 3 || anios > 25
        ? { kind: 'edad', message: 'La edad debe estar entre 3 y 25 años.' }
        : undefined;
    });
  });

  // Un paralelo lleno solo se ofrece si es el curso actual del estudiante
  disponible(
    paraleloId: number,
    estudiantes: number,
    capacidad: number,
  ): boolean {
    return (
      estudiantes < capacidad || this.editando()?.paraleloId === paraleloId
    );
  }

  nuevo(): void {
    this.editando.set(null);
    const curso = this.curso();
    this.abrir({
      ...ESTUDIANTE_VACIO,
      paraleloId: curso !== 'todos' && curso !== SIN_CURSO ? curso : '0',
    });
  }

  editar(e: Estudiante): void {
    this.editando.set(e);
    this.abrir({
      nombre: e.nombre,
      ...personNameFields(e),
      ci: e.ci,
      rude: e.rude ?? '',
      fechaNacimiento: e.fechaNacimiento,
      paraleloId: String(e.paraleloId),
    });
  }

  guardar(): void {
    submit(this.formulario, async () => {
      this.guardando.set(true);
      try {
        const m = this.modelo();
        const saved = await firstValueFrom(
          this.personas.guardarEstudiante({
            ...m,
            rude: m.rude.replace(/\s/g, '').toUpperCase(),
            nombre: personFullName(m),
            paraleloId: Number(m.paraleloId),
            id: this.editando()?.id,
          }),
        );
        if (saved.temporaryPassword && saved.usuario)
          this.newAccess.set({
            username: saved.usuario,
            password: saved.temporaryPassword,
          });
        this.avisos.success(
          this.editando()
            ? 'Estudiante actualizado.'
            : `${personFullName(m)} fue registrado.`,
        );
        this.drawerAbierto.set(false);
        this.estudiantes.reload();
        this.paralelos.reload();
      } catch (error) {
        this.avisos.error(getErrorMessage(error));
      } finally {
        this.guardando.set(false);
      }
    });
  }

  private abrir(valores: typeof ESTUDIANTE_VACIO): void {
    this.modelo.set(valores);
    this.formulario().reset();
    this.drawerAbierto.set(true);
  }
}
