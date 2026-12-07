import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { esPantallaCelular } from '../../core/utils/breakpoint';
import { Accion } from './dashboard.models';
import { NotificationBellComponent } from './notification-bell.component';

// Saludo, avisos de la campana y acción principal del rol.
// En celular la campana se va a la barra de arriba (app-mobile-nav) y aquí no se muestra.
@Component({
  selector: 'app-dash-header',
  imports: [RouterLink, FaIconComponent, NotificationBellComponent],
  styles: `
    :host { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 28px; color: var(--dark-blue); }
    p { margin: 6px 0 0; color: var(--muted); font-size: 14px; }
    .herramientas { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .herramientas:empty { display: none; }
    .accion {
      display: inline-flex; align-items: center; gap: 8px; padding: 11px 18px; border-radius: 10px;
      background: var(--lime-green); color: var(--dark-blue); font-weight: bold; text-decoration: none;
    }
    .accion:hover { background: var(--dark-blue); color: var(--lime-green); }
  `,
  template: `
    <div>
      <h1>{{ saludo() }}</h1>
      <p>{{ subtitulo() }}</p>
    </div>
    <div class="herramientas">
      @if (!celular()) { <app-notification-bell /> }
      @if (accion(); as accion) {
        @if (!(celular() && accion.ocultarEnCelular)) {
          <a class="accion" [routerLink]="accion.link">
            {{ accion.label }} <fa-icon [icon]="accion.icono" />
          </a>
        }
      }
    </div>
  `,
})
export class DashHeaderComponent {
  readonly saludo = input.required<string>();
  readonly subtitulo = input('');
  readonly accion = input<Accion>();

  readonly celular = esPantallaCelular();
}
