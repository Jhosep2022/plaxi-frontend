import { AvatarComponent } from '../../shared/ui/avatar.component';
import { Component, Injector, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Observable, from, of } from 'rxjs';
import { filter, map, switchMap } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faAnglesLeft,
  faAnglesRight,
  faBook,
  faChalkboardTeacher,
  faChevronDown,
  faEdit,
  faPlus,
  faSchool,
  faSignOutAlt,
  faTableCells,
  faUserCircle,
  faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../core/auth/session.service';
import { SPACE_ROLE_LABEL, SPACE_TYPE_LABEL } from '../../core/models/space.model';
import { subjectIcon } from '../../shared/ui/academic-icons';
import { SelectComponent } from '../../shared/ui/select.component';
import { AccountProfileService } from '../../services/account-profile.service';
import { InstitutionService } from '../../services/institution.service';
import type { UserProfile } from '../../core/models/profile.model';
import { NavItem, NavModule, navegacion } from './sidebar.navigation';
import { NotificationBellComponent } from '../../shared/dashboard/notification-bell.component';
import { esPantallaCelular } from '../../core/utils/breakpoint';

const COLLAPSED_KEY = 'sidebarCollapsed';
const esMovil = () => typeof window !== 'undefined' && window.innerWidth <= 768;

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css', './sidebar-space.css', './sidebar-mobile.css'],
  imports: [RouterLink, RouterLinkActive, FaIconComponent, AvatarComponent, SelectComponent, NotificationBellComponent],
})
export class SidebarComponent {
  // Bell of notices at the bottom of the rail, above the photo (on phones it is in the top bar)
  readonly celular = esPantallaCelular();

  private router = inject(Router);
  protected readonly session = inject(SessionService);
  private perfilService = inject(AccountProfileService);
  private injector = inject(Injector);
  private institucion = inject(InstitutionService);

  // Íconos usados directamente en la plantilla
  readonly faAnglesLeft = faAnglesLeft;
  readonly faAnglesRight = faAnglesRight;
  readonly faChevronDown = faChevronDown;
  readonly faPlus = faPlus;
  readonly faUserCircle = faUserCircle;
  readonly faEdit = faEdit;
  readonly faSignOutAlt = faSignOutAlt;
  readonly faTableCells = faTableCells;
  readonly faWandMagicSparkles = faWandMagicSparkles;
  readonly faSchool = faSchool;
  readonly faChalkboardTeacher = faChalkboardTeacher;
  readonly rolLabel = SPACE_ROLE_LABEL;
  readonly tipoLabel = SPACE_TYPE_LABEL;

  // Espacio y rol activos (el layout se recrea al cambiar de espacio)
  readonly membresia = this.session.activeMembership;
  readonly espacio = computed(() => this.membresia()?.espacio ?? null);
  // Logo del colegio en el selector de espacio (en vez del ícono genérico)
  private readonly logoColegio = rxResource({
    params: () => {
      const e = this.espacio();
      return e?.tipo === 'colegio' ? { id: e.id, version: this.institucion.logoVersion() } : undefined;
    },
    stream: ({ params }) => this.institucion.getLogo(params.id),
  });
  readonly logo = computed(() => (this.espacio()?.tipo === 'colegio' ? (this.logoColegio.value() ?? '') : ''));
  readonly logoRoto = linkedSignal({ source: this.logo, computation: () => false }); // vuelve a intentar si cambia la URL
  readonly rol = computed(() => this.membresia()?.rol ?? null);
  private readonly slug = computed(() => this.espacio()?.slug ?? '');

  // Se vuelve a cargar cuando el usuario cambia su nombre o su foto en "Mi perfil"
  private readonly perfilRecurso = rxResource({
    params: () => ({ id: this.session.userId(), version: this.perfilService.version() }),
    stream: ({ params }) => (params.id ? this.perfilService.myProfile() : of(null)),
  });
  readonly profile = computed<UserProfile | null>(() => this.perfilRecurso.value() ?? null);

  readonly fullName = computed(() => {
    const p = this.profile();
    return p ? `${p.nombre} ${p.primerApellido}` : '';
  });

  readonly initials = computed(() => {
    const p = this.profile();
    return p ? `${p.nombre.charAt(0)}${p.primerApellido.charAt(0)}`.toUpperCase() : '';
  });

  // Tarjeta destacada al pie del panel: un atajo útil según el rol
  readonly tarjeta = computed(() => {
    const tipo = this.espacio()?.tipo;
    switch (this.rol()) {
      case 'docente':
        return tipo === 'academia'
          ? { titulo: 'Invita a tus estudiantes', texto: 'Comparte el link o el código de tus cursos para que se unan.', boton: 'Ver invitaciones', ruta: 'docente/invitaciones' }
          : { titulo: 'Entregas por revisar', texto: 'Revisa las tareas que te enviaron tus estudiantes.', boton: 'Ir a tareas', ruta: 'docente/tareas' };
      case 'estudiante':
        return tipo === 'academia'
          ? { titulo: 'Aprende algo nuevo', texto: 'Explora los cursos de la academia y únete con un clic.', boton: 'Ver catálogo', ruta: 'estudiante/catalogo' }
          : { titulo: 'No olvides tus tareas', texto: 'Revisa lo que tienes por entregar esta semana.', boton: 'Mis tareas', ruta: 'estudiante/tareas' };
      default:
        return null;
    }
  });

  // Cursos del usuario: creados (docente) o inscritos (estudiante)
  private readonly misCursos = toSignal(this.cargarMisCursos(), { initialValue: [] as NavItem[] });

  // Módulos del riel según el tipo de espacio y el rol, con la lista de cursos ya completada
  readonly modules = computed<NavModule[]>(() => {
    const espacio = this.espacio();
    const rol = this.rol();
    if (!espacio || !rol) return [];
    return navegacion(espacio.tipo, rol, espacio.tipoGestion).map((modulo) => ({
      ...modulo,
      sections: modulo.sections.map((s) => (s.misCursos ? { ...s, items: this.misCursos() } : s)),
    }));
  });

  // URL actual como signal
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url)
    ),
    { initialValue: this.router.url }
  );

  // Módulo de la ruta actual: queda abierto y marcado en el árbol
  readonly moduloActivo = computed(() => this.moduloParaUrl(this.url()));
  // Grupos abiertos del árbol: el del módulo actual se abre solo; los demás, a mano
  readonly abiertos = linkedSignal<string, ReadonlySet<string>>({
    source: this.moduloActivo,
    computation: (id, previo) => new Set([...(previo?.value ?? []), id]),
  });

  readonly collapsed = signal(this.readCollapsed());

  constructor() {
    // En celular el panel flota sobre el contenido: se cierra después de cada navegación
    effect(() => {
      this.url();
      if (esMovil()) untracked(() => this.collapsed.set(true));
    });
  }

  // Link absoluto dentro del espacio activo
  link(route: string): string {
    return `/${this.slug()}/${route}`;
  }

  // Un módulo con un solo link (Inicio, Pensiones…) se muestra como link directo, sin abrir nada
  esDirecto(modulo: NavModule): boolean {
    const [seccion, ...resto] = modulo.sections;
    return !resto.length && !seccion.title && !seccion.misCursos && seccion.items.length === 1;
  }

  abierto(id: string): boolean {
    return this.abiertos().has(id);
  }

  alternarGrupo(id: string): void {
    this.abiertos.update((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }

  // Desde el menú contraído: lo abre con ese grupo desplegado
  abrirModulo(id: string): void {
    this.abiertos.update((actual) => new Set([...actual, id]));
    this.setCollapsed(false);
  }

  toggleCollapsed(): void {
    this.setCollapsed(!this.collapsed());
  }

  logout(): void {
    this.session.signOut();
  }

  private cargarMisCursos(): Observable<NavItem[]> {
    const usuarioId = this.session.userId();
    const rol = this.rol();
    if (!usuarioId) return of([]);

    const espacioId = this.session.activeSpace()?.id;
    if (!espacioId) return of([]);
    // Loaded on demand: the classrooms service (and its quiz, grades and assignments) stays out of the initial bundle
    const aulas = from(import('../../services/classrooms.service')).pipe(map(({ ClassroomsService }) => this.injector.get(ClassroomsService)));
    if (rol === 'docente') {
      return aulas.pipe(switchMap((servicio) => servicio.aulasDocente(espacioId, usuarioId)),
        map((aulas) => aulas.map((a) => ({ label: a.nombre, icon: subjectIcon(a.icono), route: `docente/clases/${a.id}` })))
      );
    }
    if (rol === 'estudiante') {
      return aulas.pipe(switchMap((servicio) => servicio.aulasEstudiante(espacioId, usuarioId)),
        map((aulas) => aulas.map((a) => ({ label: a.nombre, icon: subjectIcon(a.icono), route: `estudiante/aulas/${a.id}` })))
      );
    }
    return of([]);
  }

  // Elige el módulo con el link que mejor coincide con la ruta actual
  private moduloParaUrl(url: string): string {
    const ruta = url.split('?')[0].replace(`/${this.slug()}/`, '');
    let mejor = { id: this.modules()[0]?.id ?? 'inicio', largo: -1 };
    for (const modulo of this.modules()) {
      for (const section of modulo.sections) {
        for (const item of section.items) {
          const coincide = ruta === item.route || ruta.startsWith(`${item.route}/`);
          if (coincide && item.route.length > mejor.largo) {
            mejor = { id: modulo.id, largo: item.route.length };
          }
        }
      }
    }
    return mejor.id;
  }

  private readCollapsed(): boolean {
    if (esMovil()) return true;
    try {
      return localStorage.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private setCollapsed(value: boolean): void {
    this.collapsed.set(value);
    if (esMovil()) return; // la preferencia guardada es solo para escritorio
    try {
      localStorage.setItem(COLLAPSED_KEY, String(value));
    } catch {
      // Sin almacenamiento disponible: solo se pierde la preferencia
    }
  }
}
