import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faFloppyDisk, faTrash } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from 'primeng/tooltip';
import { SessionService } from '../../../core/auth/session.service';
import { FileUploadService } from '../../../core/api/file-upload.service';
import { type Nivel, paraleloLabel } from '../../../core/models/academics.model';
import { AcademicsService } from '../../../services/academics.service';
import { type PensionConfig, PensionConfigService, type PensionPaymentMethod } from '../../../services/pension-config.service';
import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { FilePickerComponent } from '../../../shared/ui/file-picker.component';
import { NotificationService } from '../../../shared/ui/notification.service';
import { SELECT } from '../../../shared/ui/select.component';
import { getErrorMessage } from '../academics/academics.ui';
import { aCentavos, FORMA_PAGO } from './pensions.ui';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const NIVELES: { id: Nivel; nombre: string }[] = [
  { id: 'inicial', nombre: 'Inicial' },
  { id: 'primaria', nombre: 'Primaria' },
  { id: 'secundaria', nombre: 'Secundaria' },
];

// Pension configuration of a year (direction): amounts per level or class group, installments, enrollment fee,
// discounts and how the school accepts payments. Saving recalculates every student's installments.
// RM 01/2026: between 1 and 10 pensions a year
const hastaDiez = (n: number): number => Math.min(10, Math.max(1, Math.trunc(n) || 1));

@Component({
  selector: 'app-pension-config',
  imports: [FaIconComponent, Tooltip, ApiLoadStateComponent, FilePickerComponent, ...SELECT],
  styleUrls: ['./pensions.css'],
  template: `
    <app-api-load-state [resources]="[config]" />
    @if (config.value(); as c) {
      <form class="config" (submit)="$event.preventDefault(); guardar()">
        @if (!c.configured) {
          <div class="ui-aviso sin-config">
            <span>Todavía no hay pensiones en esta gestión. Lo normal es seguir con los mismos montos del año anterior: tráelos y cambia solo lo que suba.</span>
            <button type="button" class="ui-btn" [disabled]="trayendo()" (click)="traerDeAnterior()">{{ trayendo() ? 'Trayendo…' : 'Usar la configuración del año anterior' }}</button>
          </div>
        }
        <section class="ui-card">
          <h3>Monto de la pensión mensual</h3>
          <div class="tres">
            @for (n of niveles; track n.id) {
              <div class="ui-campo">
                <label [for]="'monto-' + n.id">{{ n.nombre }} (Bs)</label>
                <input [id]="'monto-' + n.id" class="ui-input" type="number" min="0" step="0.01" [value]="montos()[n.id]" (input)="fijarMonto(n.id, $any($event.target).value)" />
              </div>
            }
          </div>
          <div class="ui-campo">
            <span class="ui-etiqueta">Monto distinto para un curso <span class="ui-ayuda">(opcional)</span></span>
            @for (curso of cursosConMonto(); track curso.id) {
              <div class="form-linea">
                <span>{{ curso.nombre }}</span>
                <div class="filtros">
                  <input class="ui-input" type="number" min="0" step="0.01" [attr.aria-label]="'Monto de ' + curso.nombre" [value]="porCurso()[curso.id]" (input)="fijarCurso(curso.id, $any($event.target).value)" />
                  <button type="button" class="ui-btn ui-btn--secundario ui-btn--icono" [attr.aria-label]="'Quitar ' + curso.nombre" (click)="quitarCurso(curso.id)"><fa-icon [icon]="faTrash" /></button>
                </div>
              </div>
            }
            <app-select inputId="agregar-curso" placeholder="Agregar un curso con otro monto" [value]="''" (valueChange)="agregarCurso(+$event)">
              @for (p of cursosLibres(); track p.id) { <app-option [value]="'' + p.id" [label]="p.nombre" /> }
            </app-select>
          </div>
        </section>

        <section class="ui-card">
          <h3>Cuotas</h3>
          <div class="tres">
            <div class="ui-campo">
              <label for="cuotas-n">Cantidad de pensiones <span class="ui-ayuda">(hasta 10)</span></label>
              <input id="cuotas-n" class="ui-input" type="number" min="1" max="10" [value]="cuotas()" (input)="cuotas.set(hastaDiez(+$any($event.target).value))" />
            </div>
            <div class="ui-campo">
              <label for="primer-mes">Primera cuota</label>
              <app-select inputId="primer-mes" [value]="'' + primerMes()" (valueChange)="primerMes.set(+$event)">
                @for (m of meses; track $index) { <app-option [value]="'' + ($index + 1)" [label]="m" /> }
              </app-select>
            </div>
            <div class="ui-campo">
              <label for="dia-vence">Día de vencimiento</label>
              <input id="dia-vence" class="ui-input" type="number" min="1" max="28" [value]="diaVence()" (input)="diaVence.set(+$any($event.target).value || 1)" />
            </div>
          </div>
          <p class="chica">{{ resumenCuotas() }}</p>
          <p class="ui-aviso">La norma del Ministerio (RM 01/2026) permite cobrar hasta 10 pensiones al año y prohíbe cobrar matrícula, inscripción, reserva de plaza, materiales o gastos administrativos. Por eso Aulix solo registra pensiones.</p>
        </section>

        <section class="ui-card">
          <h3>Descuentos</h3>
          <div class="tres">
            <div class="ui-campo">
              <label for="desc-hermanos" pTooltip="Se aplica desde el segundo hijo del mismo apoderado inscrito en la gestión." tooltipPosition="top">Por hermanos (%)</label>
              <input id="desc-hermanos" class="ui-input" type="number" min="0" max="100" [value]="hermanos()" (input)="hermanos.set(+$any($event.target).value || 0)" />
            </div>
            <div class="ui-campo">
              <label for="desc-anual" pTooltip="La secretaría lo aplica al registrar un pago que cubre todo el año." tooltipPosition="top">Por pago anual adelantado (%)</label>
              <input id="desc-anual" class="ui-input" type="number" min="0" max="100" [value]="anual()" (input)="anual.set(+$any($event.target).value || 0)" />
            </div>
          </div>
          <p class="chica">Las becas se dan a cada estudiante desde su estado de cuenta. No hay recargo por mora.</p>
        </section>

        <section class="ui-card">
          <h3>Formas de pago que acepta el colegio</h3>
          <div class="metodos">
            @for (f of formas; track f) {
              <label class="check"><input type="checkbox" [checked]="metodos().includes(f)" (change)="alternar(f, $any($event.target).checked)" /> {{ formaPago[f] }}</label>
            }
          </div>
          @if (metodos().includes('qr')) {
            <div class="datos-pago">
              @if (qrUrl.hasValue() && qrUrl.value(); as url) { <img class="qr-vista" [src]="url" alt="QR del colegio" /> }
              <div class="ui-campo">
                <span class="ui-etiqueta">QR de cobro del colegio <span class="ui-ayuda">(imagen, hasta 800 KB)</span></span>
                <app-file-picker inputId="qr" label="Subir QR de cobro" hint="PNG, JPG o WEBP, hasta 800 KB" accept="image/png,image/jpeg,image/webp" [selectedName]="qrFileId() ? 'QR cargado' : ''" selectedHint="Elige otra imagen para reemplazarlo" [removable]="false" (filesSelected)="subirQr($event[0])" />
              </div>
            </div>
          }
          @if (metodos().includes('transferencia')) {
            <div class="tres">
              <div class="ui-campo"><label for="banco">Banco</label><input id="banco" class="ui-input" maxlength="120" [value]="banco()" (input)="banco.set($any($event.target).value)" /></div>
              <div class="ui-campo"><label for="titular">Titular</label><input id="titular" class="ui-input" maxlength="120" [value]="titular()" (input)="titular.set($any($event.target).value)" /></div>
              <div class="ui-campo"><label for="cuenta">N.º de cuenta</label><input id="cuenta" class="ui-input" maxlength="120" [value]="cuenta()" (input)="cuenta.set($any($event.target).value)" /></div>
            </div>
          }
          <p class="chica">Los padres ven estos datos en «Pagos» y pueden reportar su pago con el comprobante.</p>
        </section>

        <div>
          <button type="submit" class="ui-btn" [disabled]="guardando()"><fa-icon [icon]="faFloppyDisk" /> {{ guardando() ? 'Guardando…' : 'Guardar configuración' }}</button>
        </div>
      </form>
    }
  `,
})
export class PensionConfigComponent {
  private readonly servicio = inject(PensionConfigService);
  private readonly academico = inject(AcademicsService);
  private readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);
  private readonly espacio = inject(SessionService).activeSpace()!;

  readonly gestionId = input.required<number>();
  readonly guardada = output<void>();

  // Copia la configuración de la gestión anterior (y crea las cuotas de los inscritos)
  readonly trayendo = signal(false);
  async traerDeAnterior(): Promise<void> {
    this.trayendo.set(true);
    try {
      const h = await firstValueFrom(this.academico.inheritAcademicYear(this.gestionId()));
      if (h.pensiones) {
        this.avisos.success(`Listo: las pensiones siguen como en ${h.desde}. Si algo cambió, edítalo y guarda.`);
        this.config.reload();
        this.guardada.emit();
      } else this.avisos.error('La gestión anterior no tiene pensiones configuradas: llénalas aquí una sola vez.');
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trayendo.set(false);
    }
  }

  readonly faFloppyDisk = faFloppyDisk;
  readonly faTrash = faTrash;
  readonly niveles = NIVELES;
  readonly meses = MESES;
  readonly formaPago = FORMA_PAGO;
  readonly formas: PensionPaymentMethod[] = ['efectivo', 'qr', 'transferencia'];

  readonly config = rxResource({ params: () => this.gestionId(), stream: ({ params }) => this.servicio.get(params) });
  private readonly paralelos = rxResource({
    params: () => this.gestionId(),
    stream: ({ params }) => this.academico.getClassGroups(this.espacio.id, params),
    defaultValue: [],
  });

  readonly montos = signal<Record<Nivel, string>>({ inicial: '', primaria: '', secundaria: '' });
  readonly porCurso = signal<Record<string, string>>({});
  readonly cuotas = signal(10);
  readonly hastaDiez = hastaDiez;
  readonly primerMes = signal(2);
  readonly diaVence = signal(10);
  readonly hermanos = signal(0);
  readonly anual = signal(0);
  readonly metodos = signal<PensionPaymentMethod[]>(['efectivo']);
  readonly qrFileId = signal<number | null>(null);
  readonly banco = signal('');
  readonly titular = signal('');
  readonly cuenta = signal('');
  readonly guardando = signal(false);

  readonly qrUrl = rxResource({ params: () => this.qrFileId() ?? undefined, stream: ({ params }) => (params ? this.archivos.downloadUrl(params) : of(null)) });

  private readonly nombres = computed(() => new Map(this.paralelos.value().map((p) => [String(p.id), `${paraleloLabel(p)} · ${p.nivel[0].toUpperCase()}${p.nivel.slice(1)}`])));
  readonly cursosConMonto = computed(() => Object.keys(this.porCurso()).map((id) => ({ id, nombre: this.nombres().get(id) ?? `Curso ${id}` })));
  readonly cursosLibres = computed(() =>
    this.paralelos
      .value()
      .filter((p) => !(String(p.id) in this.porCurso()))
      .map((p) => ({ id: p.id, nombre: this.nombres().get(String(p.id)) ?? '' })),
  );
  readonly resumenCuotas = computed(() => {
    const ultimo = this.primerMes() + this.cuotas() - 1;
    if (ultimo > 12) return 'Las cuotas no pueden pasar de diciembre: baja la cantidad o adelanta la primera.';
    return `${this.cuotas()} cuotas de ${MESES[this.primerMes() - 1].toLowerCase()} a ${MESES[ultimo - 1].toLowerCase()}, cada una vence el día ${this.diaVence()}.`;
  });

  constructor() {
    effect(() => {
      const c = this.config.value();
      if (c) this.cargar(c);
    });
  }

  private cargar(c: PensionConfig): void {
    const aBs = (cents: number) => (cents ? String(cents / 100) : '');
    this.montos.set({ inicial: aBs(c.levelAmountsCents.inicial), primaria: aBs(c.levelAmountsCents.primaria), secundaria: aBs(c.levelAmountsCents.secundaria) });
    this.porCurso.set(Object.fromEntries(Object.entries(c.courseAmountsCents).map(([id, cents]) => [id, String(cents / 100)])));
    this.cuotas.set(hastaDiez(c.installmentCount));
    this.primerMes.set(c.firstMonth);
    this.diaVence.set(c.dueDay);
    this.hermanos.set(c.siblingDiscountPercent);
    this.anual.set(c.annualDiscountPercent);
    this.metodos.set(c.paymentMethods);
    this.qrFileId.set(c.qrFileId);
    this.banco.set(c.bankName);
    this.titular.set(c.accountHolder);
    this.cuenta.set(c.accountNumber);
  }

  fijarMonto(nivel: Nivel, valor: string): void {
    this.montos.update((m) => ({ ...m, [nivel]: valor }));
  }

  fijarCurso(id: string, valor: string): void {
    this.porCurso.update((m) => ({ ...m, [id]: valor }));
  }

  agregarCurso(id: number): void {
    if (id) this.porCurso.update((m) => ({ ...m, [String(id)]: '' }));
  }

  quitarCurso(id: string): void {
    this.porCurso.update((m) => Object.fromEntries(Object.entries(m).filter(([clave]) => clave !== id)));
  }

  alternar(forma: PensionPaymentMethod, activa: boolean): void {
    this.metodos.update((lista) => (activa ? [...new Set([...lista, forma])] : lista.filter((f) => f !== forma)));
  }

  async subirQr(archivo: File): Promise<void> {
    if (!archivo) return;
    if (archivo.size > 800 * 1024) {
      this.avisos.error('El QR debe pesar menos de 800 KB.');
      return;
    }
    try {
      this.qrFileId.set(await firstValueFrom(this.archivos.upload('pension_qr', archivo)));
      this.avisos.success('QR subido. Guarda la configuración para que los padres lo vean.');
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    }
  }

  async guardar(): Promise<void> {
    const montos = this.montos();
    const nivel = (n: Nivel) => aCentavos(montos[n]) ?? 0;
    const porCurso: Record<string, number> = {};
    for (const [id, valor] of Object.entries(this.porCurso())) {
      const cents = aCentavos(valor);
      if (cents === null) {
        this.avisos.error(`Escribe el monto de ${this.nombres().get(id) ?? 'cada curso agregado'} o quítalo.`);
        return;
      }
      porCurso[id] = cents;
    }
    if (!this.metodos().length) {
      this.avisos.error('Elige al menos una forma de pago.');
      return;
    }
    this.guardando.set(true);
    try {
      const guardada = await firstValueFrom(
        this.servicio.save(this.gestionId(), {
          levelAmountsCents: { inicial: nivel('inicial'), primaria: nivel('primaria'), secundaria: nivel('secundaria') },
          courseAmountsCents: porCurso,
          installmentCount: this.cuotas(),
          firstMonth: this.primerMes(),
          dueDay: this.diaVence(),
          enrollmentFeeCents: 0, // RM 01/2026: no enrollment fee
          siblingDiscountPercent: this.hermanos(),
          annualDiscountPercent: this.anual(),
          paymentMethods: this.metodos(),
          qrFileId: this.metodos().includes('qr') ? this.qrFileId() : null,
          bankName: this.banco().trim(),
          accountHolder: this.titular().trim(),
          accountNumber: this.cuenta().trim(),
        }),
      );
      this.config.set(guardada);
      this.avisos.success('Configuración guardada. Las cuotas de los estudiantes se actualizaron.');
      this.guardada.emit();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
