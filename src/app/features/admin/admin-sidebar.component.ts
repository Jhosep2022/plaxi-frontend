import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  IconDefinition, faAnglesLeft, faAnglesRight, faChalkboardTeacher, faChartLine, faChevronDown, faClockRotateLeft, faHardDrive,
  faInbox, faLayerGroup, faScrewdriverWrench, faSchool, faShieldHalved, faSignOutAlt, faUsers,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../core/auth/session.service';

interface Grupo {
  id: string;
  label: string;
  icon: IconDefinition;
  links: { path: string; label: string; icon: IconDefinition }[];
}

// Menú de la plataforma (superadmin) con el mismo árbol azul noche que el de los colegios
const GRUPOS: Grupo[] = [
  {
    id: 'espacios', label: 'Espacios', icon: faLayerGroup, links: [
      { path: 'overview', label: 'Resumen', icon: faChartLine },
      { path: 'schools', label: 'Colegios', icon: faSchool },
      { path: 'academies', label: 'Academias', icon: faChalkboardTeacher },
      { path: 'requests', label: 'Solicitudes', icon: faInbox },
    ],
  },
  { id: 'cuentas', label: 'Usuarios', icon: faUsers, links: [{ path: 'users', label: 'Usuarios', icon: faUsers }] },
  {
    id: 'operacion', label: 'Operación', icon: faScrewdriverWrench, links: [
      { path: 'storage', label: 'Almacenamiento', icon: faHardDrive },
      { path: 'audit', label: 'Registro de acciones', icon: faClockRotateLeft },
    ],
  },
];
const CLAVE_CONTRAIDO = 'aulix-admin-sidebar-contraido';

@Component({
  selector: 'app-admin-sidebar',
  imports: [RouterLink, RouterLinkActive, FaIconComponent],
  template: `
    <aside class="sidebar" [class.collapsed]="collapsed()">
      <header class="cabecera">
        <a routerLink="/admin/overview" class="logo" title="Aulix · Plataforma"><img src="assets/aulix-icon-light.svg" alt="Aulix" /></a>
        <button type="button" class="contraer" (click)="alternar()"
          [title]="collapsed() ? 'Expandir menú' : 'Contraer menú'" [attr.aria-label]="collapsed() ? 'Expandir menú' : 'Contraer menú'">
          <fa-icon [icon]="collapsed() ? faAnglesRight : faAnglesLeft" />
        </button>
      </header>

      <div class="espacio-btn plataforma" title="Aulix Plataforma">
        <span class="espacio-icono"><fa-icon [icon]="faShieldHalved" /></span>
        @if (!collapsed()) {
          <span class="espacio-texto"><strong>Aulix Plataforma</strong><small>Equipo Alclick · Superadmin</small></span>
        }
      </div>

      <nav class="arbol" aria-label="Administración de la plataforma">
        <ul class="modulos">
          @for (g of grupos; track g.id) {
            <li class="modulo">
              @if (collapsed()) {
                @for (l of g.links; track l.path) {
                  <a class="fila solo-icono" [routerLink]="['/admin', l.path]" routerLinkActive="activa" [title]="l.label" [attr.aria-label]="l.label">
                    <fa-icon [icon]="l.icon" />
                  </a>
                }
              } @else if (g.links.length === 1) {
                <a class="fila" [routerLink]="['/admin', g.links[0].path]" routerLinkActive="activa" ariaCurrentWhenActive="page">
                  <fa-icon [icon]="g.icon" class="fila-icono" /><span class="fila-texto">{{ g.label }}</span>
                </a>
              } @else {
                <button type="button" class="fila" (click)="alternarGrupo(g.id)" [attr.aria-expanded]="abierto(g.id)">
                  <fa-icon [icon]="g.icon" class="fila-icono" /><span class="fila-texto">{{ g.label }}</span>
                  <fa-icon [icon]="faChevronDown" class="fila-flecha" [class.girada]="!abierto(g.id)" />
                </button>
                @if (abierto(g.id)) {
                  <div class="hijos">
                    <ul>
                      @for (l of g.links; track l.path) {
                        <li><a class="hijo" [routerLink]="['/admin', l.path]" routerLinkActive="activa" ariaCurrentWhenActive="page">{{ l.label }}</a></li>
                      }
                    </ul>
                  </div>
                }
              }
            </li>
          }
        </ul>

        @if (!collapsed()) {
          <div class="panel-card">
            <fa-icon class="card-icon" [icon]="faInbox" />
            <h4>Nuevos colegios</h4>
            <p>Revisa las solicitudes y crea el espacio con su cuenta de dirección.</p>
            <a class="card-btn" routerLink="/admin/requests">Ver solicitudes</a>
          </div>
        }
      </nav>

      <footer class="pie">
        <button type="button" class="usuario" (click)="session.signOut()" title="Cerrar sesión" aria-label="Cerrar sesión">
          <span class="avatar salir"><fa-icon [icon]="faSignOutAlt" /></span>
          @if (!collapsed()) {
            <span class="usuario-texto"><strong>Cerrar sesión</strong><small>Superadmin</small></span>
          }
        </button>
      </footer>
    </aside>
  `,
  styleUrls: ['../../components/sidebar/sidebar.component.css', '../../components/sidebar/sidebar-space.css', './admin-sidebar.css'],
})
export class AdminSidebarComponent {
  protected readonly session = inject(SessionService);
  protected readonly grupos = GRUPOS;
  protected readonly faAnglesLeft = faAnglesLeft;
  protected readonly faAnglesRight = faAnglesRight;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faShieldHalved = faShieldHalved;
  protected readonly faInbox = faInbox;
  protected readonly faSignOutAlt = faSignOutAlt;

  readonly collapsed = signal(leerContraido());
  private readonly abiertos = signal<ReadonlySet<string>>(new Set(GRUPOS.map((g) => g.id))); // son pocos: todos abiertos

  abierto(id: string): boolean {
    return this.abiertos().has(id);
  }

  alternarGrupo(id: string): void {
    this.abiertos.update((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  alternar(): void {
    this.collapsed.update((c) => !c);
    try {
      localStorage.setItem(CLAVE_CONTRAIDO, String(this.collapsed()));
    } catch {
      // sin almacenamiento: solo se pierde la preferencia
    }
  }
}

function leerContraido(): boolean {
  try {
    return localStorage.getItem(CLAVE_CONTRAIDO) === 'true';
  } catch {
    return false;
  }
}
