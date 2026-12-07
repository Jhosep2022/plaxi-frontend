import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBell, faBullhorn, faCalendarCheck, faCheckDouble, faCircleCheck, faClipboardCheck, faFileLines,
  faGraduationCap, faListCheck, faMoneyBill, faUserCheck, faVideo,
} from '@fortawesome/free-solid-svg-icons';
import { Popover } from 'primeng/popover';
import { firstValueFrom } from 'rxjs';
import { NotificationsApiService, type Aviso } from '../../core/api/notifications-api.service';
import { SessionService } from '../../core/auth/session.service';
import { fechaBolivia, horaBolivia } from '../../core/utils/bolivia-time';
import { formatShortDate, todayIso } from '../../core/utils/attendance';
import { rutaDeAviso } from '../../core/utils/notice-route';

// Kind of notice (prefix of its type) → icon and color
const ICONOS: [string, IconDefinition, string][] = [
  ['comunicado', faBullhorn, 'tono-crema'],
  ['nota', faGraduationCap, 'tono-lima'],
  ['asistencia', faUserCheck, 'tono-azul'],
  ['licencia', faCalendarCheck, 'tono-azul'],
  ['tarea', faListCheck, 'tono-lima'],
  ['entrega', faClipboardCheck, 'tono-lima'],
  ['pago', faMoneyBill, 'tono-crema'],
  ['por_vencer', faMoneyBill, 'tono-crema'],
  ['sesion', faVideo, 'tono-azul'],
  ['resumen', faFileLines, 'tono-azul'],
];

// Campana de avisos (notas, faltas, tareas y comunicados nuevos). En computadora va junto al saludo;
// en celular, en la barra de arriba (clase "oscuro")
@Component({
  selector: 'app-notification-bell',
  imports: [FaIconComponent, Popover],
  styles: `
    :host { position: relative; display: inline-flex; }
    .icono-btn {
      position: relative; width: 42px; height: 42px; display: grid; place-items: center;
      border: 1px solid var(--line); border-radius: 10px; background: var(--text-light); color: var(--dark-blue); cursor: pointer;
    }
    :host(.oscuro) .icono-btn {
      width: 38px; height: 38px; border-color: rgba(255, 255, 255, 0.18); background: rgba(255, 255, 255, 0.08); color: var(--text-light);
    }
    :host(.oscuro) .icono-btn:hover { background: rgba(255, 255, 255, 0.16); }
    .contador {
      position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px;
      display: grid; place-items: center; background: var(--lime-green); color: var(--dark-blue); font-size: 11px; font-weight: bold;
    }
    .panel { width: min(380px, calc(100vw - 64px)); box-sizing: border-box; }
    .panel-cabecera {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 4px 6px 12px; border-bottom: 1px solid var(--line);
    }
    .panel-titulo { display: flex; align-items: center; gap: 8px; }
    .panel-titulo strong { color: var(--dark-blue); font-size: 16px; }
    .nuevos { padding: 2px 8px; border-radius: 20px; background: var(--lime-soft); color: var(--lime-strong); font-size: 12px; font-weight: bold; }
    .enlace {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px; border: none; border-radius: 8px; background: none;
      color: var(--muted); font: inherit; font-size: 12px; cursor: pointer;
    }
    .enlace:hover { background: var(--page-bg); color: var(--dark-blue); }
    ul { list-style: none; margin: 0; padding: 6px 0 0; max-height: min(420px, 60vh); overflow-y: auto; }
    li + li { margin-top: 2px; }
    .aviso {
      position: relative; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 12px; align-items: start;
      padding: 12px 28px 12px 10px; border: none; border-radius: 12px; background: none;
      text-align: left; font: inherit; color: var(--dark-blue); cursor: pointer;
    }
    .aviso:hover { background: var(--page-bg); }
    .nueva .aviso { background: color-mix(in srgb, var(--lime-green) 10%, transparent); }
    .nueva .aviso:hover { background: color-mix(in srgb, var(--lime-green) 18%, transparent); }
    .icono-aviso {
      width: 38px; height: 38px; display: grid; place-items: center; border-radius: 12px;
      background: var(--tono-bg, var(--blue-soft)); color: var(--tono-fg, var(--dark-blue)); font-size: 15px;
    }
    .icono-aviso.rojo { --tono-bg: #fdf0ee; --tono-fg: #c0392b; }
    .texto { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .titulo {
      display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2;
      font-size: 14px; font-weight: 600; line-height: 1.35;
    }
    .nueva .titulo { font-weight: bold; }
    .mensaje {
      display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2;
      color: var(--muted); font-size: 13px; line-height: 1.4;
    }
    .pie { display: flex; align-items: center; gap: 6px; margin-top: 2px; color: var(--muted); font-size: 12px; }
    .importante { padding: 1px 7px; border-radius: 20px; background: #fdf0ee; color: #c0392b; font-size: 11px; font-weight: bold; }
    .punto { position: absolute; top: 18px; right: 12px; width: 8px; height: 8px; border-radius: 50%; background: var(--lime-strong); }
    .vacio { display: grid; justify-items: center; gap: 8px; padding: 28px 12px; color: var(--muted); font-size: 14px; text-align: center; }
    .vacio fa-icon { font-size: 22px; color: var(--lime-strong); }
  `,
  template: `
    <button type="button" class="icono-btn" [attr.aria-label]="etiquetaCampana()" (click)="abrir(panel, $event)">
      <fa-icon [icon]="faBell" />
      @if (noLeidas()) { <span class="contador">{{ noLeidas() > 99 ? '99+' : noLeidas() }}</span> }
    </button>
    <p-popover #panel>
      <div class="panel">
        <div class="panel-cabecera">
          <span class="panel-titulo">
            <strong>Avisos</strong>
            @if (noLeidas()) { <span class="nuevos">{{ noLeidas() }} {{ noLeidas() === 1 ? 'nuevo' : 'nuevos' }}</span> }
          </span>
          @if (noLeidas()) { <button type="button" class="enlace" (click)="leerTodos()"><fa-icon [icon]="faCheckDouble" /> Marcar como leídos</button> }
        </div>
        @if (avisos.isLoading() && !avisos.hasValue()) {
          <p class="vacio">Cargando avisos…</p>
        } @else if (avisos.error()) {
          <p class="vacio">No se pudieron cargar los avisos. Intenta de nuevo en un momento.</p>
        } @else {
          <ul>
            @for (aviso of avisos.value()?.avisos ?? []; track aviso.id) {
              @let vista = verAviso(aviso);
              <li [class.nueva]="!aviso.leida">
                <button type="button" class="aviso" (click)="ir(aviso, panel)">
                  <span class="icono-aviso" [class]="vista.tono" aria-hidden="true"><fa-icon [icon]="vista.icono" /></span>
                  <span class="texto">
                    <span class="titulo">{{ vista.titulo }}</span>
                    @if (aviso.mensaje) { <span class="mensaje">{{ aviso.mensaje }}</span> }
                    <span class="pie">
                      @if (vista.importante) { <span class="importante">Importante</span> }
                      {{ cuando(aviso.creada) }}
                    </span>
                  </span>
                  @if (!aviso.leida) { <span class="punto" aria-label="Nuevo"></span> }
                </button>
              </li>
            } @empty {
              <li class="vacio"><fa-icon [icon]="faCircleCheck" /> Estás al día. Aquí verás notas, faltas, tareas y comunicados nuevos.</li>
            }
          </ul>
        }
      </div>
    </p-popover>
  `,
})
export class NotificationBellComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly avisos = rxResource({ stream: () => this.api.list() });
  readonly noLeidas = computed(() => (this.avisos.hasValue() ? this.avisos.value().noLeidas : 0));
  readonly etiquetaCampana = computed(() => (this.noLeidas() ? `Avisos: ${this.noLeidas()} sin leer` : 'Avisos'));

  readonly faBell = faBell;
  readonly faCheckDouble = faCheckDouble;
  readonly faCircleCheck = faCircleCheck;

  // Icon and color by kind of notice; "Importante: " leaves the title and becomes a label
  verAviso(aviso: Aviso): { titulo: string; importante: boolean; icono: IconDefinition; tono: string } {
    const importante = aviso.titulo.startsWith('Importante: ');
    const titulo = importante ? aviso.titulo.slice('Importante: '.length) : aviso.titulo;
    const [icono, tono] = ICONOS.find(([prefijo]) => aviso.tipo.startsWith(prefijo))?.slice(1) as [IconDefinition, string] ?? [faBell, 'tono-azul'];
    return { titulo, importante, icono, tono: importante ? 'rojo' : tono };
  }
  abrir(panel: Popover, evento: Event): void {
    this.avisos.reload();
    panel.toggle(evento);
  }

  async ir(aviso: Aviso, panel: Popover): Promise<void> {
    panel.hide();
    if (!aviso.leida) {
      await firstValueFrom(this.api.markRead(aviso.id)).catch(() => undefined);
      this.avisos.reload();
    }
    const slug = aviso.enlace.replace(/^\/+/, '').split('/')[0];
    await this.router.navigateByUrl(rutaDeAviso(aviso.enlace, this.session.membershipBySlug(slug)?.rol ?? null));
  }

  async leerTodos(): Promise<void> {
    await firstValueFrom(this.api.markAllRead()).catch(() => undefined);
    this.avisos.reload();
  }

  // "Hoy, 22:30" o "16 nov, 22:30" en hora de Bolivia
  cuando(iso: string): string {
    const fecha = fechaBolivia(iso);
    return `${fecha === todayIso() ? 'Hoy' : formatShortDate(fecha)}, ${horaBolivia(iso)}`;
  }
}
