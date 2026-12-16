import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faFileMedical, faPaperclip, faXmark } from '@fortawesome/free-solid-svg-icons';
import { todayIso } from '../../core/utils/attendance';
import { SELECT } from '../../shared/ui/select.component';

export interface OpcionPersona {
  id: number;
  nombre: string;
  detalle?: string; // "Docente" / "Secretaría"
}

export interface FormularioPermiso {
  personaId: number | null;
  desde: string;
  hasta: string;
  horaDesde: string | null;
  horaHasta: string | null;
  motivo: string;
  archivo: File | null;
  reemplazoId: number | null;
}

const TIPOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

// The permission form: whole days or some hours, reason and backing. The direction also picks the person
// and, for a teacher, who replaces them. The parent uploads the file and sends the request.
@Component({
  selector: 'app-staff-leave-form',
  imports: [FaIconComponent, ...SELECT],
  template: `
    <form class="ui-form" id="form-permiso" (submit)="$event.preventDefault(); enviar()" novalidate>
      @if (personas().length) {
        <div class="ui-campo">
          <label for="perm-persona">Para</label>
          <app-select inputId="perm-persona" placeholder="Elige a la persona" [value]="personaId() ? '' + personaId() : ''" (valueChange)="elegirPersona(+$event)">
            @for (p of personas(); track p.id) {
              <app-option [value]="'' + p.id" [label]="p.nombre + (p.detalle ? ' · ' + p.detalle : '')" />
            }
          </app-select>
        </div>
      }

      <div class="tipo" role="radiogroup" aria-label="Tipo de permiso">
        <button type="button" role="radio" [attr.aria-checked]="!porHoras()" [class.activo]="!porHoras()" (click)="porHoras.set(false)">Día completo</button>
        <button type="button" role="radio" [attr.aria-checked]="porHoras()" [class.activo]="porHoras()" (click)="porHoras.set(true)">Por horas</button>
      </div>

      <div class="ui-fila">
        <div class="ui-campo">
          <label for="perm-desde">{{ porHoras() ? 'Día' : 'Desde' }}</label>
          <input id="perm-desde" type="date" class="ui-input" [value]="desde()" (input)="cambiarDesde($any($event.target).value)" />
        </div>
        @if (!porHoras()) {
          <div class="ui-campo">
            <label for="perm-hasta">Hasta</label>
            <input id="perm-hasta" type="date" class="ui-input" [min]="desde()" [value]="hasta()" (input)="hasta.set($any($event.target).value)" />
          </div>
        }
      </div>
      @if (porHoras()) {
        <div class="ui-fila">
          <div class="ui-campo">
            <label for="perm-hdesde">De</label>
            <input id="perm-hdesde" type="time" class="ui-input" [value]="horaDesde()" (input)="horaDesde.set($any($event.target).value)" />
          </div>
          <div class="ui-campo">
            <label for="perm-hhasta">A</label>
            <input id="perm-hhasta" type="time" class="ui-input" [value]="horaHasta()" (input)="horaHasta.set($any($event.target).value)" />
          </div>
        </div>
      }

      <div class="ui-campo">
        <label for="perm-motivo">Motivo</label>
        <textarea id="perm-motivo" class="ui-input area" rows="3" placeholder="Ej. Cita médica, trámite, viaje familiar…" [value]="motivo()" (input)="motivo.set($any($event.target).value)"></textarea>
      </div>

      @if (reemplazos().length && esDocente()) {
        <div class="ui-campo">
          <label for="perm-reemplazo">Reemplazo <span class="ui-ayuda">(opcional: quién cubre sus clases)</span></label>
          <app-select inputId="perm-reemplazo" placeholder="Sin reemplazo" [value]="reemplazoId() ? '' + reemplazoId() : ''" (valueChange)="reemplazoId.set(+$event || null)">
            <app-option value="" label="Sin reemplazo" />
            @for (d of reemplazosDisponibles(); track d.id) {
              <app-option [value]="'' + d.id" [label]="d.nombre" />
            }
          </app-select>
        </div>
      }

      <div class="ui-campo">
        <span class="ui-etiqueta" id="perm-archivo-etiqueta">Respaldo <span class="ui-ayuda">(opcional)</span></span>
        <input #inputArchivo id="perm-archivo" type="file" class="respaldo-input" accept=".pdf,.jpg,.jpeg,.png,.webp" aria-labelledby="perm-archivo-etiqueta" (change)="elegirArchivo($event)" />
        @if (archivo(); as elegido) {
          <div class="respaldo-elegido">
            <span class="respaldo-icono"><fa-icon [icon]="faFileMedical" /></span>
            <span class="respaldo-datos"><strong>{{ elegido.name }}</strong><small>{{ tamano(elegido.size) }} · se sube al enviar</small></span>
            <button type="button" class="respaldo-quitar" (click)="quitarArchivo()" [attr.aria-label]="'Quitar ' + elegido.name"><fa-icon [icon]="faXmark" /></button>
          </div>
        } @else {
          <label for="perm-archivo" class="respaldo-zona">
            <span class="respaldo-icono"><fa-icon [icon]="faPaperclip" /></span>
            <span class="respaldo-datos"><strong>Adjuntar certificado o carta</strong><small>PDF o foto, hasta 5 MB</small></span>
          </label>
        }
      </div>
      @if (error()) { <p class="ui-error" role="alert">{{ error() }}</p> }
    </form>
  `,
  styles: `
    .tipo { display: inline-flex; padding: 4px; gap: 4px; border-radius: 12px; background: var(--page-bg); justify-self: start; }
    .tipo button { border: 0; background: transparent; padding: 8px 14px; border-radius: 9px; font: inherit; font-size: 14px; cursor: pointer; color: var(--muted); }
    .tipo button.activo { background: #fff; color: var(--dark-blue); font-weight: bold; box-shadow: 0 1px 3px rgba(10, 10, 35, 0.12); }
    .respaldo-input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
    .respaldo-zona, .respaldo-elegido { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 12px; }
    .respaldo-zona { border: 1.5px dashed var(--line); background: var(--page-bg); cursor: pointer; }
    .respaldo-zona:hover, .respaldo-input:focus-visible + .respaldo-zona { border-color: var(--lime-green); background: var(--lime-soft); }
    .respaldo-elegido { border: 1px solid var(--lime-green); background: var(--lime-soft); }
    .respaldo-icono { display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: 10px; background: #fff; color: var(--dark-blue); }
    .respaldo-datos { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    .respaldo-datos strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    .respaldo-datos small { color: var(--muted); font-size: 12px; }
    .respaldo-quitar { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; }
    .respaldo-quitar:hover { background: #fff; color: #b42318; }
  `,
})
export class StaffLeaveFormComponent {
  // Only for the direction: the staff to choose from, and the teachers who can replace
  readonly personas = input<OpcionPersona[]>([]);
  readonly reemplazos = input<OpcionPersona[]>([]);
  // Which of the people are teachers (only a teacher gets a replacement)
  readonly docentesIds = input<number[]>([]);
  readonly listo = output<FormularioPermiso>();

  readonly faFileMedical = faFileMedical;
  readonly faPaperclip = faPaperclip;
  readonly faXmark = faXmark;

  readonly personaId = signal<number | null>(null);
  readonly porHoras = signal(false);
  readonly desde = signal(todayIso());
  readonly hasta = signal(todayIso());
  readonly horaDesde = signal('');
  readonly horaHasta = signal('');
  readonly motivo = signal('');
  readonly reemplazoId = signal<number | null>(null);
  readonly archivo = signal<File | null>(null);
  readonly error = signal('');
  private readonly inputArchivo = viewChild<ElementRef<HTMLInputElement>>('inputArchivo');

  readonly esDocente = computed(() => !this.personas().length || this.docentesIds().includes(this.personaId() ?? -1));
  readonly reemplazosDisponibles = computed(() => this.reemplazos().filter((d) => d.id !== this.personaId()));

  // Every new permission starts empty
  reiniciar(): void {
    this.personaId.set(null);
    this.porHoras.set(false);
    this.desde.set(todayIso());
    this.hasta.set(todayIso());
    this.horaDesde.set('');
    this.horaHasta.set('');
    this.motivo.set('');
    this.reemplazoId.set(null);
    this.quitarArchivo();
    this.error.set('');
  }

  elegirPersona(id: number): void {
    this.personaId.set(id || null);
    if (this.reemplazoId() === id) this.reemplazoId.set(null);
  }

  cambiarDesde(valor: string): void {
    this.desde.set(valor);
    if (!this.hasta() || this.hasta() < valor) this.hasta.set(valor);
  }

  elegirArchivo(event: Event): void {
    const elegido = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!elegido) return;
    if (!TIPOS.includes(elegido.type)) return this.rechazarArchivo('Sube un PDF o una foto (JPG, PNG o WEBP).');
    if (elegido.size > MAX_BYTES) return this.rechazarArchivo('El archivo pesa más de 5 MB.');
    this.error.set('');
    this.archivo.set(elegido);
  }

  quitarArchivo(): void {
    this.archivo.set(null);
    const input = this.inputArchivo()?.nativeElement;
    if (input) input.value = '';
  }

  tamano(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  // Checks the form and hands it to the parent
  enviar(): void {
    const porHoras = this.porHoras();
    const hasta = porHoras ? this.desde() : this.hasta();
    if (this.personas().length && !this.personaId()) return this.error.set('Elige para quién es el permiso.');
    if (!this.desde() || !hasta) return this.error.set('Elige las fechas.');
    if (hasta < this.desde()) return this.error.set('La fecha final debe ser igual o posterior a la inicial.');
    if (porHoras && (!this.horaDesde() || !this.horaHasta())) return this.error.set('Indica la hora de inicio y la de fin.');
    if (porHoras && this.horaHasta() <= this.horaDesde()) return this.error.set('La hora de fin debe ser posterior a la de inicio.');
    if (this.motivo().trim().length < 5) return this.error.set('Explica el motivo (al menos 5 caracteres).');
    this.error.set('');
    this.listo.emit({
      personaId: this.personaId(),
      desde: this.desde(),
      hasta,
      horaDesde: porHoras ? this.horaDesde() : null,
      horaHasta: porHoras ? this.horaHasta() : null,
      motivo: this.motivo().trim(),
      archivo: this.archivo(),
      reemplazoId: this.esDocente() ? this.reemplazoId() : null,
    });
  }

  private rechazarArchivo(mensaje: string): void {
    this.error.set(mensaje);
    const input = this.inputArchivo()?.nativeElement;
    if (input) input.value = '';
  }
}
