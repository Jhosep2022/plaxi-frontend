import { Component, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Observable, filter, from, map, of, switchMap } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faEllipsis, faSchool, faSignOutAlt, faXmark } from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../core/auth/session.service';
import type { UserProfile } from '../../core/models/profile.model';
import { AccountProfileService } from '../../services/account-profile.service';
import { subjectIcon } from '../../shared/ui/academic-icons';
import { AvatarComponent } from '../../shared/ui/avatar.component';
import { esPantallaCelular } from '../../core/utils/breakpoint';
import { NotificationBellComponent } from '../../shared/dashboard/notification-bell.component';
import { NavItem, NavModule, moduloParaRuta, navegacion } from '../sidebar/sidebar.navigation';

// Cuántos módulos van en la barra; el resto, la cuenta y salir van en «Más»
const EN_BARRA = 4;

type Hoja = { tipo: 'modulo'; modulo: NavModule } | { tipo: 'mas' };

// Navegación de celular (hasta 768 px): barra arriba con el título, la campana de avisos y la foto, y barra abajo con los
// módulos principales, como en las apps. El contenido usa todo el ancho. En tablet y computadora no se muestra.
@Component({
  selector: 'app-mobile-nav',
  imports: [RouterLink, FaIconComponent, AvatarComponent, NotificationBellComponent],
  templateUrl: './mobile-nav.component.html',
  styleUrl: './mobile-nav.component.css',
  host: { '(document:keydown.escape)': 'cerrar()' },
})
export class MobileNavComponent {
  // The bell lives here on phones (and only here, so the notices are asked once)
  readonly celular = esPantallaCelular();

  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly perfilService = inject(AccountProfileService);
  protected readonly session = inject(SessionService);

  readonly faEllipsis = faEllipsis;
  readonly faXmark = faXmark;
  readonly faSignOutAlt = faSignOutAlt;
  readonly faSchool = faSchool;

  readonly espacio = computed(() => this.session.activeMembership()?.espacio ?? null);
  private readonly rol = computed(() => this.session.activeMembership()?.rol ?? null);
  private readonly slug = computed(() => this.espacio()?.slug ?? '');
  readonly variosEspacios = computed(() => this.session.memberships().length > 1);

  private readonly perfilRecurso = rxResource({
    params: () => ({ id: this.session.userId(), version: this.perfilService.version() }),
    stream: ({ params }) => (params.id ? this.perfilService.myProfile() : of(null)),
  });
  readonly perfil = computed<UserProfile | null>(() => this.perfilRecurso.value() ?? null);

  // Los mismos módulos del sidebar (sin «Mi cuenta», que va en «Más»), con los cursos del usuario
  private readonly misCursos = toSignal(this.cargarMisCursos(), { initialValue: [] as NavItem[] });
  private readonly todos = computed<NavModule[]>(() => {
    const espacio = this.espacio();
    const rol = this.rol();
    if (!espacio || !rol) return [];
    return navegacion(espacio.tipo, rol, espacio.tipoGestion).map((m) => ({
      ...m,
      sections: m.sections.map((s) => (s.misCursos ? { ...s, items: this.misCursos() } : s)),
    }));
  });
  private readonly modulos = computed(() => this.todos().filter((m) => m.id !== 'cuenta'));
  readonly cuenta = computed(() => this.todos().find((m) => m.id === 'cuenta') ?? null);
  readonly enBarra = computed(() => this.modulos().slice(0, EN_BARRA));
  readonly enMas = computed(() => this.modulos().slice(EN_BARRA));

  private readonly url = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url },
  );
  readonly activo = computed(() =>
    moduloParaRuta(this.todos(), this.url().split('?')[0].replace(`/${this.slug()}/`, '')),
  );
  readonly titulo = computed(() => this.todos().find((m) => m.id === this.activo())?.label ?? this.espacio()?.nombre ?? 'Aulix');
  // «Más» se marca si la pantalla abierta es de un módulo que no está en la barra
  readonly masActivo = computed(() => !this.enBarra().some((m) => m.id === this.activo()));

  readonly hoja = signal<Hoja | null>(null);

  constructor() {
    // Al cambiar de pantalla, la hoja se cierra
    effect(() => {
      this.url();
      untracked(() => this.hoja.set(null));
    });
  }

  link(route: string): string {
    return `/${this.slug()}/${route}`;
  }

  // Un módulo con una sola pantalla navega directo; con varias, abre su lista desde abajo
  tocar(modulo: NavModule): void {
    const items = this.items(modulo);
    if (items.length === 1) {
      void this.router.navigateByUrl(this.link(items[0].route));
      this.hoja.set(null);
      return;
    }
    this.hoja.set({ tipo: 'modulo', modulo });
  }

  abrirMas(): void {
    this.hoja.set({ tipo: 'mas' });
  }

  cerrar(): void {
    this.hoja.set(null);
  }

  salir(): void {
    this.hoja.set(null);
    this.session.signOut();
  }

  items(modulo: NavModule): NavItem[] {
    return modulo.sections.flatMap((s) => s.items);
  }

  // Lo mismo que el sidebar: cursos creados (docente) o inscritos (estudiante), cargados bajo demanda
  private cargarMisCursos(): Observable<NavItem[]> {
    const usuarioId = this.session.userId();
    const espacioId = this.session.activeSpace()?.id;
    const rol = this.session.activeMembership()?.rol;
    if (!usuarioId || !espacioId) return of([]);
    const aulas = from(import('../../services/classrooms.service')).pipe(
      map(({ ClassroomsService }) => this.injector.get(ClassroomsService)),
    );
    if (rol === 'docente') {
      return aulas.pipe(
        switchMap((s) => s.aulasDocente(espacioId, usuarioId)),
        map((lista) => lista.map((a) => ({ label: a.nombre, icon: subjectIcon(a.icono), route: `docente/clases/${a.id}` }))),
      );
    }
    if (rol === 'estudiante') {
      return aulas.pipe(
        switchMap((s) => s.aulasEstudiante(espacioId, usuarioId)),
        map((lista) => lista.map((a) => ({ label: a.nombre, icon: subjectIcon(a.icono), route: `estudiante/aulas/${a.id}` }))),
      );
    }
    return of([]);
  }
}
