import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBan, faGraduationCap, faPaperclip, faPrint, faReceipt } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from 'primeng/tooltip';
import { FileUploadService } from '../../../core/api/file-upload.service';
import type { PensionPaymentMethod } from '../../../services/pension-config.service';
import { type EstadoDeCuenta, type PagoPension, PensionsService } from '../../../services/pensions.service';
import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { FilePickerComponent } from '../../../shared/ui/file-picker.component';
import { NotificationService } from '../../../shared/ui/notification.service';
import { getErrorMessage } from '../academics/academics.ui';
import { aCentavos, bs, ESTADO_CUOTA, fecha, FORMA_PAGO, hoyEnBolivia, imprimirRecibo, ventanaRecibo } from './pensions.ui';

// Account statement of one student for the direction and the secretary: what is owed, the cashier form,
// receipts, annulments (direction) and scholarships (direction)
@Component({
  selector: 'app-pension-account',
  imports: [FaIconComponent, Tooltip, ApiLoadStateComponent, FilePickerComponent],
  styleUrls: ['./pensions.css'],
  template: `
    <app-api-load-state [resources]="[cuenta]" />
    @if (cuenta.value(); as c) {
      <div class="cuenta">
        <p class="chica">
          {{ c.estudiante.curso }}{{ c.estudiante.ci ? ' · CI ' + c.estudiante.ci : '' }}{{ c.estudiante.retirado ? ' · Retirado el ' + fecha(c.estudiante.retiradoEl ?? '') : '' }}
        </p>
        <div class="resumen">
          <div class="tono-rojo" pTooltip="Cuotas cuya fecha de vencimiento ya pasó y no están pagadas por completo." tooltipPosition="top">
            <small>Vencido</small><strong>{{ bs(c.totales.vencidoCents) }}</strong>
          </div>
          <div class="tono-crema" pTooltip="Lo que falta pagar de las cuotas que todavía no vencen." tooltipPosition="top">
            <small>Por vencer</small><strong>{{ bs(c.totales.porVencerCents) }}</strong>
          </div>
          <div class="tono-lima" pTooltip="Todo lo pagado en esta gestión (sin contar pagos anulados)." tooltipPosition="top">
            <small>Pagado</small><strong>{{ bs(c.totales.pagadoCents) }}</strong>
          </div>
          <div class="tono-azul" pTooltip="Dinero pagado de más. Se usa solo en la próxima cuota que se cree o cambie." tooltipPosition="top">
            <small>Saldo a favor</small><strong>{{ bs(c.totales.saldoAFavorCents) }}</strong>
          </div>
        </div>

        @if (c.beca) {
          <div class="beca">
            <span
              ><fa-icon [icon]="faGraduationCap" /> Beca
              {{ c.beca.porcentaje ? c.beca.porcentaje + ' %' : bs(c.beca.montoCents) + ' por cuota' }}
              · {{ c.beca.motivo }}<br /><span class="chica">Aprobada por {{ c.beca.aprobadoPor || '—' }}</span></span
            >
            @if (esDireccion()) {
              <button type="button" class="ui-btn ui-btn--secundario" (click)="abrirBeca(c)">Cambiar</button>
            }
          </div>
        } @else if (esDireccion()) {
          <button type="button" class="ui-btn ui-btn--secundario" (click)="abrirBeca(c)"><fa-icon [icon]="faGraduationCap" /> Dar beca</button>
        }

        @if (editandoBeca()) {
          <form class="ui-card ui-form" (submit)="$event.preventDefault(); guardarBeca()">
            <div class="form-linea">
              <div class="ui-campo">
                <label for="beca-pct">Porcentaje</label>
                <input id="beca-pct" class="ui-input" type="number" min="0" max="100" [value]="becaPct()" (input)="becaPct.set(+$any($event.target).value || 0)" />
              </div>
              <div class="ui-campo">
                <label for="beca-monto">o monto fijo (Bs)</label>
                <input id="beca-monto" class="ui-input" type="number" min="0" step="0.01" [value]="becaMonto()" (input)="becaMonto.set($any($event.target).value)" />
              </div>
            </div>
            <div class="ui-campo">
              <label for="beca-motivo">Motivo</label>
              <input
                id="beca-motivo"
                class="ui-input"
                maxlength="300"
                [value]="becaMotivo()"
                (input)="becaMotivo.set($any($event.target).value)"
                placeholder="Ej. excelencia académica, hijo de docente"
              />
              <span class="ui-ayuda">Para quitar la beca, deja porcentaje y monto en 0.</span>
            </div>
            <div class="form-linea">
              <button type="button" class="ui-btn ui-btn--secundario" (click)="editandoBeca.set(false)">Cancelar</button>
              <button type="submit" class="ui-btn" [disabled]="trabajando()">Guardar beca</button>
            </div>
          </form>
        }

        <p class="conteo-cuotas">
          @if (c.totales.cuotasVencidas) {
            <strong class="debe">Debe {{ c.totales.cuotasVencidas }} {{ c.totales.cuotasVencidas === 1 ? 'cuota vencida' : 'cuotas vencidas' }}</strong>
          } @else {
            <strong class="al-dia">Al día: sin cuotas vencidas</strong>
          }
          <span class="chica"> · {{ c.totales.cuotasPendientes }} por pagar en total</span>
        </p>
        <h4>Cuotas</h4>
        <ul class="cuotas">
          @for (q of c.cuotas; track q.id) {
            <li [class.cancelada]="q.estado === 'cancelada'">
              <div>
                <strong>{{ q.nombre }}</strong>
                <span class="chica">Vence {{ fecha(q.vence) }}{{ q.descuentoCents ? ' · descuento ' + bs(q.descuentoCents) : '' }}</span>
              </div>
              <div class="derecha">
                <span>{{ q.pagadoCents && q.pagadoCents < q.netoCents ? bs(q.pagadoCents) + ' de ' : '' }}{{ bs(q.netoCents) }}</span>
                <span class="ui-badge" [class]="estadoCuota[q.estado].tono">{{ estadoCuota[q.estado].label }}</span>
              </div>
            </li>
          } @empty {
            <li>Sin cuotas en esta gestión.</li>
          }
        </ul>

        @if (puedeCobrar()) {
          <h4>Registrar pago</h4>
          <form class="ui-card ui-form" (submit)="$event.preventDefault(); pagar(c)">
            <div class="form-linea">
              <div class="ui-campo">
                <label for="pago-monto">Monto (Bs)</label>
                <input id="pago-monto" class="ui-input" type="number" min="0.01" step="0.01" required [value]="monto()" (input)="monto.set($any($event.target).value)" />
              </div>
              <div class="ui-campo">
                <label for="pago-fecha">Fecha</label>
                <input id="pago-fecha" class="ui-input" type="date" [max]="hoy" [value]="fechaPago()" (input)="fechaPago.set($any($event.target).value)" />
              </div>
            </div>
            <div class="ui-campo">
              <span class="ui-etiqueta">Forma de pago</span>
              <div class="metodos">
                @for (f of formas; track f) {
                  <label class="check"><input type="radio" name="forma" [checked]="forma() === f" (change)="forma.set(f)" /> {{ formaPago[f] }}</label>
                }
              </div>
            </div>
            @if (descuentoAnual()) {
              <label
                class="check"
                pTooltip="Aplica el descuento por pago anual a todas las cuotas que no tienen pagos. El monto debe cubrir todo lo que falta."
                tooltipPosition="top"
              >
                <input type="checkbox" [checked]="anual()" (change)="anual.set($any($event.target).checked)" />
                Pago anual adelantado ({{ descuentoAnual() }} % de descuento)
              </label>
            }
            <div class="ui-campo">
              <label for="pago-nota">Nota <span class="ui-ayuda">(opcional)</span></label>
              <input id="pago-nota" class="ui-input" maxlength="300" [value]="nota()" (input)="nota.set($any($event.target).value)" />
            </div>
            <div class="ui-campo">
              <span class="ui-etiqueta">Comprobante <span class="ui-ayuda">(opcional: foto o PDF del QR o la transferencia)</span></span>
              <app-file-picker
                inputId="pago-comprobante"
                label="Adjuntar comprobante"
                hint="Foto o PDF, hasta 5 MB"
                accept="image/*,application/pdf"
                [selectedName]="comprobante()?.name ?? ''"
                (filesSelected)="elegir($event[0])"
                (remove)="comprobante.set(null)"
              />
            </div>
            @if (c.totales.vencidoCents) {
              <button type="button" class="ui-btn ui-btn--secundario" (click)="monto.set('' + c.totales.vencidoCents / 100)">
                Cobrar lo vencido: {{ bs(c.totales.vencidoCents) }}
              </button>
            }
            <button type="submit" class="ui-btn" [disabled]="trabajando()">
              <fa-icon [icon]="faReceipt" />
              {{ trabajando() ? 'Registrando…' : 'Registrar y ver recibo' }}
            </button>
          </form>
        }

        <h4>Pagos</h4>
        <ul class="pagos">
          @for (p of c.pagos; track p.id) {
            <li [class.anulado]="p.anulado">
              <div>
                <strong>N.º {{ p.recibo }} · {{ bs(p.montoCents) }}</strong>
                <span class="chica">{{ fecha(p.fecha) }} · {{ formaPago[p.forma] }}{{ p.registradoPor ? ' · ' + p.registradoPor : '' }}</span>
                @if (p.anulado) {
                  <span class="motivo-anulado">Anulado{{ p.anuladoPor ? ' por ' + p.anuladoPor : '' }}: {{ p.motivoAnulacion }}</span>
                }
              </div>
              <div class="derecha">
                @if (p.archivoId) {
                  <button
                    type="button"
                    class="ui-btn ui-btn--secundario ui-btn--icono"
                    aria-label="Ver comprobante"
                    pTooltip="Ver comprobante"
                    (click)="archivos.openInNewTab(p.archivoId)"
                  >
                    <fa-icon [icon]="faPaperclip" />
                  </button>
                }
                <button type="button" class="ui-btn ui-btn--secundario ui-btn--icono" aria-label="Imprimir recibo" pTooltip="Imprimir o guardar en PDF" (click)="recibo(p)">
                  <fa-icon [icon]="faPrint" />
                </button>
                @if (esDireccion() && !p.anulado) {
                  <button type="button" class="ui-btn ui-btn--peligro ui-btn--icono" aria-label="Anular pago" pTooltip="Anular pago" (click)="anular(p)">
                    <fa-icon [icon]="faBan" />
                  </button>
                }
              </div>
            </li>
          } @empty {
            <li>Todavía no hay pagos.</li>
          }
        </ul>
      </div>
    }
  `,
})
export class PensionAccountComponent {
  private readonly pensiones = inject(PensionsService);
  protected readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);

  readonly gestionId = input.required<number>();
  readonly estudianteId = input.required<number>();
  readonly esDireccion = input(false);
  readonly puedeCobrar = input(true);
  readonly descuentoAnual = input(0);
  readonly cambio = output<void>();

  readonly faPrint = faPrint;
  readonly faBan = faBan;
  readonly faPaperclip = faPaperclip;
  readonly faReceipt = faReceipt;
  readonly faGraduationCap = faGraduationCap;
  readonly bs = bs;
  readonly fecha = fecha;
  readonly estadoCuota = ESTADO_CUOTA;
  readonly formaPago = FORMA_PAGO;
  readonly formas: PensionPaymentMethod[] = ['efectivo', 'qr', 'transferencia'];
  readonly hoy = hoyEnBolivia();

  readonly cuenta = rxResource({
    params: () => ({
      gestionId: this.gestionId(),
      estudianteId: this.estudianteId(),
    }),
    stream: ({ params }) => this.pensiones.account(params.gestionId, params.estudianteId),
  });

  readonly monto = signal('');
  readonly fechaPago = signal(this.hoy);
  readonly forma = signal<PensionPaymentMethod>('efectivo');
  readonly nota = signal('');
  readonly anual = signal(false);
  readonly comprobante = signal<File | null>(null);
  readonly trabajando = signal(false);

  readonly editandoBeca = signal(false);
  readonly becaPct = signal(0);
  readonly becaMonto = signal('');
  readonly becaMotivo = signal('');
  readonly montoValido = computed(() => (aCentavos(this.monto()) ?? 0) > 0);

  constructor() {
    // A new student starts with a clean form
    effect(() => {
      this.estudianteId();
      this.monto.set('');
      this.nota.set('');
      this.anual.set(false);
      this.comprobante.set(null);
      this.editandoBeca.set(false);
    });
  }

  elegir(archivo: File): void {
    if (!archivo) return;
    if (archivo.size > 5 * 1024 * 1024) {
      this.avisos.error('El comprobante debe pesar menos de 5 MB.');
      return;
    }
    this.comprobante.set(archivo);
  }

  async pagar(c: EstadoDeCuenta): Promise<void> {
    const montoCents = aCentavos(this.monto());
    if (!montoCents) {
      this.avisos.error('Escribe el monto del pago.');
      return;
    }
    this.trabajando.set(true);
    const ventana = ventanaRecibo();
    try {
      const archivo = this.comprobante();
      const archivoId = archivo ? await firstValueFrom(this.archivos.upload('pension_comprobante', archivo, c.estudiante.id)) : undefined;
      const pago = await firstValueFrom(
        this.pensiones.pay(this.gestionId(), {
          estudianteId: c.estudiante.id,
          montoCents,
          forma: this.forma(),
          fecha: this.fechaPago(),
          nota: this.nota().trim() || undefined,
          archivoId,
          anual: this.anual() || undefined,
        }),
      );
      this.avisos.success(`Pago registrado: recibo N.º ${pago.recibo}.`);
      this.monto.set('');
      this.nota.set('');
      this.anual.set(false);
      this.comprobante.set(null);
      this.cuenta.reload();
      this.cambio.emit();
      await this.recibo(pago, ventana);
    } catch (error) {
      ventana?.close();
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trabajando.set(false);
    }
  }

  async recibo(p: PagoPension, ventana: Window | null = ventanaRecibo()): Promise<void> {
    try {
      imprimirRecibo(await firstValueFrom(this.pensiones.receipt(p.id)), ventana);
    } catch (error) {
      ventana?.close();
      this.avisos.error(getErrorMessage(error));
    }
  }

  async anular(p: PagoPension): Promise<void> {
    const motivo = prompt(`¿Por qué anulas el recibo N.º ${p.recibo} de ${bs(p.montoCents)}? El pago queda tachado en el historial.`);
    if (motivo === null) return;
    if (motivo.trim().length < 3) {
      this.avisos.error('Escribe el motivo de la anulación.');
      return;
    }
    this.trabajando.set(true);
    try {
      this.cuenta.set(await firstValueFrom(this.pensiones.annul(p.id, motivo.trim())));
      this.avisos.success(`Recibo N.º ${p.recibo} anulado.`);
      this.cambio.emit();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trabajando.set(false);
    }
  }

  abrirBeca(c: EstadoDeCuenta): void {
    this.becaPct.set(c.beca?.porcentaje ?? 0);
    this.becaMonto.set(c.beca?.montoCents ? String(c.beca.montoCents / 100) : '');
    this.becaMotivo.set(c.beca?.motivo ?? '');
    this.editandoBeca.set(true);
  }

  async guardarBeca(): Promise<void> {
    this.trabajando.set(true);
    try {
      const cuenta = await firstValueFrom(
        this.pensiones.saveScholarship(this.gestionId(), this.estudianteId(), {
          porcentaje: this.becaPct(),
          montoCents: aCentavos(this.becaMonto()) ?? 0,
          motivo: this.becaMotivo().trim(),
        }),
      );
      this.cuenta.set(cuenta);
      this.editandoBeca.set(false);
      this.avisos.success(cuenta.beca ? 'Beca guardada. Las cuotas se recalcularon.' : 'Beca quitada.');
      this.cambio.emit();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.trabajando.set(false);
    }
  }
}
