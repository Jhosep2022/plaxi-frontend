import { Component, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../../shared/ui/avatar.component';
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
} from '@angular/forms/signals';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faChalkboardTeacher,
  faEnvelope,
  faMagnifyingGlass,
  faPen,
  faPhone,
  faPlus,
  faUserSlash,
  faUserTie,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../core/auth/session.service';
import { Docente } from '../../../core/models/academics.model';
import { iniciales } from '../../../core/models/people.model';
import {
  PeopleService,
  personNameFields,
  personFullName,
} from '../../../services/people.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { DrawerComponent } from '../../../shared/ui/drawer.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { getErrorMessage } from '../academics/academics.ui';
import { AcademicsService } from '../../../services/academics.service';
import { SELECT } from '../../../shared/ui/select.component';
import { PATRON_CI, PATRON_EMAIL, PATRON_TELEFONO } from './people.ui';

const DOCENTE_VACIO = {
  nombre: '',
  givenNames: '',
  firstSurname: '',
  secondSurname: '',
  ci: '',
  especialidad: '',
  telefono: '',
  email: '',
  activo: true,
};
type Filtro = 'activos' | 'baja' | 'todos';

// Docentes del colegio: datos personales, materias que dictan y estado (activo / de baja)
@Component({
  selector: 'app-teachers',
  host: { class: 'ui-pagina' },
  imports: [
    FaIconComponent,
    FormField,
    PageHeaderComponent,
    DrawerComponent,
    RouterLink,
    AvatarComponent,
    ...SELECT,
  ],
  templateUrl: './teachers.component.html',
  styleUrls: ['./people.css'],
})
export class TeachersComponent {
  private personas = inject(PeopleService);
  private avisos = inject(NotificationService);
  private academico = inject(AcademicsService);
  private readonly espacioId = inject(SessionService).activeSpace()!.id;

  readonly iniciales = iniciales;
  readonly importRoute = inject(SessionService).roleRoute(
    'personas',
    'carga-excel',
  );
  readonly faChalkboardTeacher = faChalkboardTeacher;
  readonly faEnvelope = faEnvelope;
  readonly faMagnifyingGlass = faMagnifyingGlass;
  readonly faPen = faPen;
  readonly faPhone = faPhone;
  readonly faPlus = faPlus;
  readonly faUserSlash = faUserSlash;
  readonly faUserTie = faUserTie;

  readonly docentes = rxResource({
    stream: () => this.personas.docentes(),
    defaultValue: [],
  });
  readonly carga = rxResource({
    stream: () => this.personas.cargaDocentes(),
    defaultValue: new Map(),
  });
  readonly cuentas = rxResource({
    stream: () => this.personas.cuentas(this.espacioId),
    defaultValue: new Set<number>(),
  });

  readonly busqueda = signal('');
  readonly filtro = signal<Filtro>('activos');

  readonly conteo = computed(() => {
    const activos = this.docentes.value().filter((d) => d.activo);
    return {
      activos: activos.length,
      conMaterias: activos.filter((d) => this.carga.value().has(d.id)).length,
      sinMaterias: activos.filter((d) => !this.carga.value().has(d.id)).length,
      baja: this.docentes.value().length - activos.length,
    };
  });

  readonly visibles = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    return this.docentes
      .value()
      .filter(
        (d) =>
          this.filtro() === 'todos' ||
          (this.filtro() === 'activos') === d.activo,
      )
      .filter(
        (d) =>
          !texto ||
          [d.nombre, d.ci, d.especialidad, d.email].some((v) =>
            v.toLowerCase().includes(texto),
          ),
      );
  });

  // ---------- Formulario ----------
  readonly drawerAbierto = signal(false);
  readonly editandoId = signal(0);
  readonly guardando = signal(false);
  readonly modelo = signal({ ...DOCENTE_VACIO });
  readonly formulario = form(this.modelo, (s) => {
    required(s.givenNames, { message: 'Escribe los nombres.' });
    maxLength(s.givenNames, 60);
    required(s.firstSurname, { message: 'Escribe el primer apellido.' });
    maxLength(s.firstSurname, 40);
    maxLength(s.secondSurname, 40);
    required(s.ci, { message: 'El CI es obligatorio.' });
    pattern(s.ci, PATRON_CI, {
      message: 'Solo números (con complemento opcional, ej. 4876512-1B).',
    });
    required(s.especialidad, { message: 'Indica su especialidad.' });
    pattern(s.telefono, PATRON_TELEFONO, {
      message: 'Debe tener 7 u 8 dígitos.',
    });
    pattern(s.email, PATRON_EMAIL, { message: 'Correo no válido.' });
  });

  // ---------- Especialidad: las materias que puede dictar ----------
  // Se guarda como texto ("Matemática, Física") para no cambiar la ficha; se elige de las materias del colegio
  private readonly materias = rxResource({
    stream: () => this.academico.getSubjects(this.espacioId),
    defaultValue: [],
  });
  readonly especialidades = computed(() => separarEspecialidades(this.modelo().especialidad));
  readonly opcionesEspecialidad = computed(() => {
    const elegidas = new Set(this.especialidades().map((e) => e.toLowerCase()));
    const nombres = new Set([PROFESOR_DE_AULA, ...this.materias.value().map((m) => m.nombre.trim())]);
    return [...nombres]
      .filter((n) => n && !elegidas.has(n.toLowerCase()))
      .sort((a, b) => (a === PROFESOR_DE_AULA ? -1 : b === PROFESOR_DE_AULA ? 1 : a.localeCompare(b)))
      .map((n) => ({ value: n, label: n }));
  });
  // El desplegable vuelve a «Agregar materia…» después de cada elección
  readonly especialidadNueva = signal('');
  agregarEspecialidad(nombre: string): void {
    this.especialidadNueva.set(nombre);
    setTimeout(() => this.especialidadNueva.set(''));
    const limpio = nombre.trim();
    if (!limpio || this.especialidades().some((e) => e.toLowerCase() === limpio.toLowerCase())) return;
    this.fijarEspecialidades([...this.especialidades(), limpio]);
  }
  quitarEspecialidad(nombre: string): void {
    this.fijarEspecialidades(this.especialidades().filter((e) => e !== nombre));
  }
  private fijarEspecialidades(lista: string[]): void {
    this.modelo.update((m) => ({ ...m, especialidad: lista.join(', ') }));
    this.formulario.especialidad().markAsTouched();
  }

  nuevo(): void {
    this.abrir(0, { ...DOCENTE_VACIO });
  }

  editar(d: Docente): void {
    const { nombre, ci, especialidad, telefono, email, activo } = d;
    this.abrir(d.id, {
      nombre,
      ...personNameFields(d),
      ci,
      especialidad,
      telefono,
      email,
      activo,
    });
  }

  guardar(): void {
    submit(this.formulario, async () => {
      this.guardando.set(true);
      try {
        await firstValueFrom(
          this.personas.guardarDocente({
            ...this.modelo(),
            id: this.editandoId() || undefined,
          }),
        );
        this.avisos.success(
          this.editandoId()
            ? 'Docente actualizado.'
            : `${personFullName(this.modelo())} fue registrado.`,
        );
        this.drawerAbierto.set(false);
        this.docentes.reload();
      } catch (error) {
        this.avisos.error(getErrorMessage(error));
      } finally {
        this.guardando.set(false);
      }
    });
  }

  private abrir(id: number, valores: typeof DOCENTE_VACIO): void {
    this.editandoId.set(id);
    this.modelo.set(valores);
    this.formulario().reset();
    this.drawerAbierto.set(true);
  }
}

const PROFESOR_DE_AULA = 'Profesor de aula (todas las materias)';

// "Matemática, Física" → ["Matemática", "Física"]; también separa con ";" o "/" lo que se escribió a mano
export function separarEspecialidades(texto: string): string[] {
  return texto
    .split(/\s*[,;/]\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
}
