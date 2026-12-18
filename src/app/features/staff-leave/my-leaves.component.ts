import { HttpClient } from '@angular/common/http';
import { Component, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCalendarXmark, faPaperclip, faPlus, faUserGroup } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../environments/environment';
import { SessionService } from '../../core/auth/session.service';
import { FileUploadService } from '../../core/api/file-upload.service';
import { ESTADO_PERMISO, rangoPermiso, StaffLeaveService } from '../../services/staff-leave.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import { type FormularioPermiso, StaffLeaveFormComponent } from './staff-leave-form.component';

// "Mis permisos": a teacher or the secretary asks for a day off or some hours, and follows the answer
@Component({
  selector: 'app-my-leaves',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, PageHeaderComponent, DrawerComponent, EmptyStateComponent, ApiLoadStateComponent, StaffLeaveFormComponent],
  styleUrls: ['./staff-leave.css'],
  template: `
    <app-page-header miga="Asistencia" titulo="Mis permisos" descripcion="Pide permiso por días o por horas. La dirección lo aprueba y, si eres docente, puede asignar quién cubre tus clases.">
      <button type="button" class="ui-btn" (click)="abrir()"><fa-icon [icon]="faPlus" /> Pedir permiso</button>
    </app-page-header>
    <app-api-load-state [resources]="[permisos]" />

    @if (!permisos.error()) {
      <div class="permisos">
        @for (p of permisos.value(); track p.id) {
          <article class="ui-card permiso">
            <header>
              <div>
                <strong>{{ rango(p) }}</strong>
                <small>{{ p.horaDesde ? 'Por horas' : 'Día completo' }}</small>
              </div>
              <span class="ui-badge" [class]="estado[p.estado].tono">{{ estado[p.estado].label }}</span>
            </header>
            <p class="motivo">{{ p.motivo }}</p>
            @if (p.archivoId) {
              <button type="button" class="respaldo-ver" (click)="verRespaldo(p.archivoId)"><fa-icon [icon]="faPaperclip" /> <span class="archivo-nombre" [title]="p.archivo">{{ p.archivo }}</span></button>
            }
            @if (p.reemplazo) {
              <p class="reemplazo"><fa-icon [icon]="faUserGroup" /> Te reemplaza <strong>{{ p.reemplazo.nombre }}</strong></p>
            }
            @if (p.respuesta) { <p class="respuesta">Dirección: {{ p.respuesta }}</p> }
          </article>
        } @empty {
          @if (!permisos.isLoading()) {
            <div class="ui-card"><app-empty-state [icono]="faCalendarXmark" titulo="Todavía no pediste permisos" texto="Cuando necesites faltar o salir unas horas, pídelo aquí: la dirección lo verá al instante." /></div>
          }
        }
      </div>
    }

    <app-drawer [abierto]="abierto()" titulo="Pedir permiso" subtitulo="La dirección lo aprobará o rechazará." (cerrar)="!guardando() && abierto.set(false)">
      <app-staff-leave-form (listo)="enviar($event)" />
      <ng-container pie>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="abierto.set(false)">Cancelar</button>
        <button type="submit" form="form-permiso" class="ui-btn" [disabled]="guardando()">{{ guardando() ? 'Enviando…' : 'Enviar solicitud' }}</button>
      </ng-container>
    </app-drawer>
  `,
})
export class MyLeavesComponent {
  private readonly servicio = inject(StaffLeaveService);
  private readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly espacio = inject(SessionService).activeSpace()!;

  readonly faPlus = faPlus;
  readonly faPaperclip = faPaperclip;
  readonly faUserGroup = faUserGroup;
  readonly faCalendarXmark = faCalendarXmark;
  readonly estado = ESTADO_PERMISO;
  readonly rango = rangoPermiso;

  readonly permisos = rxResource({ stream: () => this.servicio.mine(), defaultValue: [] });
  readonly abierto = signal(false);
  readonly guardando = signal(false);
  private readonly formulario = viewChild(StaffLeaveFormComponent);

  abrir(): void {
    this.formulario()?.reiniciar();
    this.abierto.set(true);
  }

  verRespaldo(archivoId: number): void {
    this.archivos.openInNewTab(archivoId);
  }

  async enviar(datos: FormularioPermiso): Promise<void> {
    this.guardando.set(true);
    try {
      // The backing belongs to the person's own teacher or secretary record
      const yo = await firstValueFrom(
        this.http.get<{ fichas: { id: number; tipo: string }[] }>(`${environment.API_URL}/espacios/${encodeURIComponent(this.espacio.slug)}/yo`),
      );
      const ficha = yo.fichas.find((f) => f.tipo === 'docente') ?? yo.fichas.find((f) => f.tipo === 'secretaria');
      const archivoId = datos.archivo && ficha ? await firstValueFrom(this.archivos.upload('permiso', datos.archivo, ficha.id)) : null;
      await firstValueFrom(
        this.servicio.request({
          personaId: ficha?.id,
          desde: datos.desde,
          hasta: datos.hasta,
          horaDesde: datos.horaDesde,
          horaHasta: datos.horaHasta,
          motivo: datos.motivo,
          archivoId,
        }),
      );
      this.avisos.success('Permiso pedido. La dirección lo revisará.');
      this.abierto.set(false);
      this.permisos.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
