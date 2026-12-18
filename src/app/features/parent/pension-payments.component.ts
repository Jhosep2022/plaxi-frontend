import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faGraduationCap, faMoneyBillWave, faPaperPlane, faPaperclip, faPrint } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from 'primeng/tooltip';
import { FileUploadService } from '../../core/api/file-upload.service';
import type { PensionPaymentMethod } from '../../services/pension-config.service';
import { type PagoPension, PensionsService } from '../../services/pensions.service';
import { SelectedChildService } from '../../services/selected-child.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { FilePickerComponent } from '../../shared/ui/file-picker.component';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { fechaHoraBolivia } from '../../core/utils/bolivia-time';
import { getErrorMessage } from '../management/academics/academics.ui';
import { aCentavos, bs, ESTADO_CUOTA, fecha, FORMA_PAGO, hoyEnBolivia, imprimirRecibo, ventanaRecibo } from '../management/pensions/pensions.ui';

// "Pagos" for the parent: each child's school fees, receipts, how the school accepts payments and
// "Reportar pago" (pay by QR or transfer and upload the voucher; the secretary confirms it)
@Component({
  selector: 'app-pension-payments',
  host: { class: 'ui-pagina' },
  imports: [FaIconComponent, Tooltip, PageHeaderComponent, ApiLoadStateComponent, EmptyStateComponent, DrawerComponent, FilePickerComponent, ListSearchComponent, PaginationComponent],
  styleUrls: ['../management/pensions/pensions.css'],
  template: `
    <app-page-header miga="Familia" titulo="Pagos" descripcion="Las pensiones de tus hijos: lo que vence, lo pagado y tus recibos." />
    <app-api-load-state [resources]="[datos]" />
    @if (datos.hasValue() && datos.value(); as d) {
      @if (!d.configurada || !d.hijos.length) {
        <div class="ui-card">
          <app-empty-state
            [icono]="faMoneyBillWave"
            titulo="Todavía no hay pensiones para mostrar"
            texto="Cuando el colegio configure las pensiones de la gestión, aquí verás las cuotas de tus hijos."
          />
        </div>
      } @else {
        @if (d.hijos.length > 1) {
          <div class="ui-tabs pestanas ui-desliza" role="tablist" aria-label="Elegir hijo">
            @for (h of d.hijos; track h.estudiante.id) {
              <button type="button" role="tab" class="ui-tab" [class.activa]="h.estudiante.id === activo()?.estudiante?.id" (click)="hijos.elegir(h.estudiante.id)">
                {{ h.estudiante.nombre }}
              </button>
            }
          </div>
        }
        @if (activo(); as c) {
          <div class="cuenta">
            <p class="chica">{{ c.estudiante.nombre }} · {{ c.estudiante.curso }}</p>
            <div class="indicadores">
              <div class="indicador tono-rojo" pTooltip="Cuotas cuya fecha ya pasó y falta pagar." tooltipPosition="top">
                <small>Vencido</small><strong>{{ bs(c.totales.vencidoCents) }}</strong>
              </div>
              <div class="indicador tono-crema" pTooltip="Lo que falta de las cuotas que todavía no vencen." tooltipPosition="top">
                <small>Por vencer</small><strong>{{ bs(c.totales.porVencerCents) }}</strong>
              </div>
              <div class="indicador tono-lima" pTooltip="Lo que ya pagaste esta gestión." tooltipPosition="top">
                <small>Pagado</small><strong>{{ bs(c.totales.pagadoCents) }}</strong>
              </div>
              @if (c.totales.saldoAFavorCents) {
                <div class="indicador tono-azul" pTooltip="Pagaste de más. Se usa en tus próximas cuotas." tooltipPosition="top">
                  <small>Saldo a favor</small><strong>{{ bs(c.totales.saldoAFavorCents) }}</strong>
                </div>
              }
            </div>
            <p class="conteo-cuotas">
              @if (c.totales.cuotasVencidas) {
                <strong class="debe">{{ c.totales.cuotasVencidas }} {{ c.totales.cuotasVencidas === 1 ? 'cuota vencida' : 'cuotas vencidas' }}</strong>
              } @else {
                <strong class="al-dia">Estás al día</strong>
              }
            </p>
            @if (c.beca) {
              <div class="beca">
                <span><fa-icon [icon]="faGraduationCap" /> Beca {{ c.beca.porcentaje ? c.beca.porcentaje + ' %' : bs(c.beca.montoCents) + ' por cuota' }}</span>
              </div>
            }

            @if (puedeReportar()) {
              <div>
                <button type="button" class="ui-btn" (click)="abrirReporte()"><fa-icon [icon]="faPaperPlane" /> Reportar un pago</button>
              </div>
            }

            <div class="dos-columnas">
              <!-- Cuotas: qué mes, cuándo vence y cuánto falta, en palabras -->
              <section class="ui-card bloque">
                <header class="bloque-cabeza">
                  <h4>Cuotas</h4>
                  <small>{{ buscarCuota() ? cuotasVisibles().length + ' de ' + cuotasDelHijo().length : cuotasDelHijo().length + ' cuotas' }}</small>
                </header>
                <app-list-search label="Buscar cuota: mes, vencida, pagada…" [(value)]="buscarCuota" />
                <ul class="lista-clara">
                  @for (q of cuotasPagina(); track q.id) {
                    <li [class]="'estado-' + q.estado">
                      <div class="principal">
                        <strong>{{ q.nombre }}</strong>
                        <span class="chica">{{ explicarCuota(q) }}</span>
                      </div>
                      <div class="monto">
                        <strong>{{ bs(q.netoCents) }}</strong>
                        <span class="ui-badge" [class]="estadoCuota[q.estado].tono">{{ estadoCuota[q.estado].label }}</span>
                      </div>
                    </li>
                  } @empty {
                    <li class="vacio">No hay cuotas que coincidan con «{{ buscarCuota() }}».</li>
                  }
                </ul>
                @if (paginasCuotas() > 1) {
                  <app-pagination label="Páginas de cuotas" [pageCount]="paginasCuotas()" [(page)]="paginaCuota" />
                }
              </section>

              <!-- Recibos y pagos reportados -->
              <section class="ui-card bloque">
                @if (c.reportes.length) {
                  <header class="bloque-cabeza">
                    <h4>Pagos que reportaste</h4>
                    <small>La secretaría los revisa</small>
                  </header>
                  <ul class="lista-clara reportes">
                    @for (r of c.reportes; track r.id) {
                      <li>
                        <div class="principal">
                          <strong>{{ bs(r.montoCents) }} por {{ formaPago[r.forma] }}</strong>
                          <span class="chica">Pagaste el {{ diaLegible(r.fecha) }}{{ r.respuesta ? ' · ' + r.respuesta : '' }}</span>
                        </div>
                        <span class="ui-badge" [class]="r.estado === 'pendiente' ? 'tono-crema' : r.estado === 'confirmado' ? 'tono-lima' : 'tono-rojo'">{{
                          r.estado === 'pendiente' ? 'Por confirmar' : r.estado === 'confirmado' ? 'Confirmado' : 'Rechazado'
                        }}</span>
                      </li>
                    }
                  </ul>
                }
                <header class="bloque-cabeza">
                  <h4>Recibos</h4>
                  <small>{{ buscarRecibo() ? recibosVisibles().length + ' de ' + c.pagos.length : c.pagos.length + (c.pagos.length === 1 ? ' recibo' : ' recibos') }}</small>
                </header>
                <app-list-search label="Buscar recibo: número, mes, monto…" [(value)]="buscarRecibo" />
                <ul class="lista-clara">
                  @for (p of recibosPagina(); track p.id) {
                    <li [class.anulado]="p.anulado">
                      <div class="principal">
                        <strong>Recibo N.º {{ p.recibo }}</strong>
                        <span class="chica">Pagado el {{ diaLegible(p.fecha) }} · {{ formaPago[p.forma] }}</span>
                        @if (p.anulado) {
                          <span class="motivo-anulado">Anulado: {{ p.motivoAnulacion }}</span>
                        }
                      </div>
                      <div class="monto">
                        <strong>{{ bs(p.montoCents) }}</strong>
                        <button type="button" class="ui-btn ui-btn--secundario ui-btn--icono" [attr.aria-label]="'Imprimir el recibo ' + p.recibo"
                          pTooltip="Imprimir o guardar en PDF" tooltipPosition="left" (click)="recibo(p)">
                          <fa-icon [icon]="faPrint" />
                        </button>
                      </div>
                    </li>
                  } @empty {
                    <li class="vacio">{{ c.pagos.length ? 'No hay recibos que coincidan con «' + buscarRecibo() + '».' : 'Todavía no hay pagos.' }}</li>
                  }
                </ul>
                @if (paginasRecibos() > 1) {
                  <app-pagination label="Páginas de recibos" [pageCount]="paginasRecibos()" [(page)]="paginaRecibo" />
                }
              </section>
            </div>
          </div>
        }

        <app-drawer
          [abierto]="reportando()"
          titulo="Reportar un pago"
          subtitulo="Paga con el QR o por transferencia y sube el comprobante. La secretaría lo confirma."
          (cerrar)="!enviando() && reportando.set(false)"
        >
          @if (d.metodos; as m) {
            <div class="ui-form">
              @if (m.formas.includes('qr') && m.qrFileId) {
                <div class="datos-pago">
                  @if (qrUrl.hasValue() && qrUrl.value(); as url) {
                    <img class="qr-vista" [src]="url" alt="QR del colegio" />
                  }
                  <p class="chica">Escanea el QR del colegio desde la app de tu banco.</p>
                </div>
              }
              @if (m.formas.includes('transferencia') && m.cuenta) {
                <div class="datos-pago">
                  <dl>
                    <dt>Banco</dt>
                    <dd>{{ m.banco }}</dd>
                    <dt>Titular</dt>
                    <dd>{{ m.titular }}</dd>
                    <dt>Cuenta</dt>
                    <dd>{{ m.cuenta }}</dd>
                  </dl>
                </div>
              }
              <div class="form-linea">
                <div class="ui-campo">
                  <label for="rep-monto">Monto pagado (Bs)</label>
                  <input id="rep-monto" class="ui-input" type="number" min="0.01" step="0.01" [value]="monto()" (input)="monto.set($any($event.target).value)" />
                </div>
                <div class="ui-campo">
                  <label for="rep-fecha">Fecha del pago</label>
                  <input id="rep-fecha" class="ui-input" type="date" [max]="hoy" [value]="fechaPago()" (input)="fechaPago.set($any($event.target).value)" />
                </div>
              </div>
              <div class="ui-campo">
                <span class="ui-etiqueta">¿Cómo pagaste?</span>
                <div class="metodos">
                  @for (f of formasReporte(); track f) {
                    <label class="check"><input type="radio" name="rep-forma" [checked]="forma() === f" (change)="forma.set(f)" /> {{ formaPago[f] }}</label>
                  }
                </div>
              </div>
              <div class="ui-campo">
                <span class="ui-etiqueta">Comprobante <span class="ui-ayuda">(foto o PDF, hasta 5 MB)</span></span>
                <app-file-picker
                  inputId="rep-comprobante"
                  label="Adjuntar comprobante"
                  hint="Foto o PDF, hasta 5 MB"
                  accept="image/*,application/pdf"
                  [selectedName]="comprobante()?.name ?? ''"
                  (filesSelected)="elegir($event[0])"
                  (remove)="comprobante.set(null)"
                />
              </div>
              <div class="ui-campo">
                <label for="rep-nota">Nota <span class="ui-ayuda">(opcional)</span></label>
                <input id="rep-nota" class="ui-input" maxlength="300" placeholder="Ej. pensión de marzo y abril" [value]="nota()" (input)="nota.set($any($event.target).value)" />
              </div>
            </div>
          }
          <ng-container pie>
            <button type="button" class="ui-btn ui-btn--secundario" (click)="reportando.set(false)">Cancelar</button>
            <button type="button" class="ui-btn" [disabled]="enviando()" (click)="reportar()">
              <fa-icon [icon]="faPaperPlane" />
              {{ enviando() ? 'Enviando…' : 'Enviar' }}
            </button>
          </ng-container>
        </app-drawer>
      }
    }
  `,
})
export class PensionPaymentsComponent {
  private readonly pensiones = inject(PensionsService);
  private readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);
  protected readonly hijos = inject(SelectedChildService);

  readonly faMoneyBillWave = faMoneyBillWave;
  readonly faPrint = faPrint;
  readonly faPaperPlane = faPaperPlane;
  readonly faPaperclip = faPaperclip;
  readonly faGraduationCap = faGraduationCap;
  readonly bs = bs;
  readonly fecha = fecha;
  readonly estadoCuota = ESTADO_CUOTA;
  readonly formaPago = FORMA_PAGO;
  readonly hoy = hoyEnBolivia();

  // ---------- Listas con buscador y páginas ----------
  readonly buscarCuota = signal('');
  readonly buscarRecibo = signal('');
  readonly cuotasDelHijo = computed(() => (this.activo()?.cuotas ?? []).filter((q) => q.estado !== 'cancelada'));
  readonly cuotasVisibles = computed(() => {
    const t = comparable(this.buscarCuota());
    return this.cuotasDelHijo().filter((q) => !t || comparable(`${q.nombre} ${ESTADO_CUOTA[q.estado].label} ${this.explicarCuota(q)} ${bs(q.netoCents)}`).includes(t));
  });
  readonly paginaCuota = linkedSignal({ source: () => [this.buscarCuota(), this.activo()?.estudiante.id], computation: () => this.paginaInicialCuotas() });
  readonly paginasCuotas = computed(() => Math.max(1, Math.ceil(this.cuotasVisibles().length / POR_PAGINA)));
  readonly cuotasPagina = computed(() => pagina(this.cuotasVisibles(), Math.min(this.paginaCuota(), this.paginasCuotas())));

  readonly recibosVisibles = computed(() => {
    const t = comparable(this.buscarRecibo());
    return (this.activo()?.pagos ?? []).filter(
      (p) => !t || comparable(`${p.recibo} ${this.diaLegible(p.fecha)} ${FORMA_PAGO[p.forma]} ${bs(p.montoCents)} ${p.anulado ? 'anulado' : ''}`).includes(t),
    );
  });
  readonly paginaRecibo = linkedSignal({ source: () => [this.buscarRecibo(), this.activo()?.estudiante.id], computation: () => 1 });
  readonly paginasRecibos = computed(() => Math.max(1, Math.ceil(this.recibosVisibles().length / POR_PAGINA)));
  readonly recibosPagina = computed(() => pagina(this.recibosVisibles(), Math.min(this.paginaRecibo(), this.paginasRecibos())));

  // Sin buscar, abre en la página de la primera cuota que falta pagar (lo que importa ver primero)
  private paginaInicialCuotas(): number {
    if (this.buscarCuota()) return 1;
    const i = this.cuotasDelHijo().findIndex((q) => q.estado !== 'pagada');
    return i < 0 ? 1 : Math.floor(i / POR_PAGINA) + 1;
  }

  // "mar, 10 feb"
  diaLegible(iso: string): string {
    return fechaHoraBolivia(iso.slice(0, 10));
  }

  // Cada cuota en palabras: cuándo vence o venció y cuánto falta
  explicarCuota(q: { vence: string; estado: string; netoCents: number; pagadoCents: number; descuentoCents: number }): string {
    const falta = Math.max(0, q.netoCents - q.pagadoCents);
    const dias = diasEntre(this.hoy, q.vence);
    const descuento = q.descuentoCents ? ` · con descuento de ${bs(q.descuentoCents)}` : '';
    switch (q.estado) {
      case 'pagada':
        return `Pagada completa · vencía el ${this.diaLegible(q.vence)}${descuento}`;
      case 'vencida':
        return `Venció el ${this.diaLegible(q.vence)} (hace ${-dias} ${-dias === 1 ? 'día' : 'días'}) · falta ${bs(falta)}`;
      case 'parcial':
        return `Pagaste ${bs(q.pagadoCents)} · falta ${bs(falta)} · ${dias < 0 ? 'venció' : 'vence'} el ${this.diaLegible(q.vence)}`;
      default:
        return dias === 0 ? `Vence hoy · ${bs(falta)}` : `Vence el ${this.diaLegible(q.vence)} (en ${dias} ${dias === 1 ? 'día' : 'días'})${descuento}`;
    }
  }

  readonly datos = rxResource({ stream: () => this.pensiones.forParent() });
  readonly activo = computed(() => {
    const d = this.datos.hasValue() ? this.datos.value() : null;
    if (!d) return null;
    return d.hijos.find((h) => h.estudiante.id === this.hijos.elegidoId()) ?? d.hijos[0] ?? null;
  });
  readonly formasReporte = computed<PensionPaymentMethod[]>(() => {
    const d = this.datos.hasValue() ? this.datos.value() : null;
    return (d?.metodos?.formas ?? []).filter((f): f is PensionPaymentMethod => f !== 'efectivo');
  });
  readonly puedeReportar = computed(() => this.formasReporte().length > 0);
  readonly qrUrl = rxResource({
    params: () => (this.reportando() && this.datos.hasValue() ? (this.datos.value()?.metodos?.qrFileId ?? undefined) : undefined),
    stream: ({ params }) => (params ? this.archivos.downloadUrl(params) : of(null)),
  });

  readonly reportando = signal(false);
  readonly enviando = signal(false);
  readonly monto = signal('');
  readonly fechaPago = signal(this.hoy);
  readonly forma = signal<PensionPaymentMethod>('qr');
  readonly nota = signal('');
  readonly comprobante = signal<File | null>(null);

  abrirReporte(): void {
    const c = this.activo();
    this.monto.set(c?.totales.vencidoCents ? String(c.totales.vencidoCents / 100) : '');
    this.fechaPago.set(this.hoy);
    this.forma.set(this.formasReporte()[0] ?? 'qr');
    this.nota.set('');
    this.comprobante.set(null);
    this.reportando.set(true);
  }

  elegir(archivo: File): void {
    if (!archivo) return;
    if (archivo.size > 5 * 1024 * 1024) {
      this.avisos.error('El comprobante debe pesar menos de 5 MB.');
      return;
    }
    this.comprobante.set(archivo);
  }

  async reportar(): Promise<void> {
    const c = this.activo();
    const montoCents = aCentavos(this.monto());
    const archivo = this.comprobante();
    if (!c) return;
    if (!montoCents) {
      this.avisos.error('Escribe el monto que pagaste.');
      return;
    }
    if (!archivo) {
      this.avisos.error('Sube el comprobante del pago.');
      return;
    }
    this.enviando.set(true);
    try {
      const archivoId = await firstValueFrom(this.archivos.upload('pension_comprobante', archivo, c.estudiante.id));
      await firstValueFrom(
        this.pensiones.report({
          estudianteId: c.estudiante.id,
          montoCents,
          forma: this.forma(),
          fecha: this.fechaPago(),
          nota: this.nota().trim() || undefined,
          archivoId,
        }),
      );
      this.avisos.success('Pago enviado. Te avisaremos cuando la secretaría lo confirme.');
      this.reportando.set(false);
      this.datos.reload();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.enviando.set(false);
    }
  }

  async recibo(p: PagoPension): Promise<void> {
    const ventana = ventanaRecibo();
    try {
      imprimirRecibo(await firstValueFrom(this.pensiones.receipt(p.id)), ventana);
    } catch (error) {
      ventana?.close();
      this.avisos.error(getErrorMessage(error));
    }
  }
}

const POR_PAGINA = 6;

function pagina<T>(lista: T[], n: number): T[] {
  return lista.slice((n - 1) * POR_PAGINA, n * POR_PAGINA);
}

// Días de "desde" a "hasta" (fechas AAAA-MM-DD); negativo si "hasta" ya pasó
function diasEntre(desde: string, hasta: string): number {
  const dia = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  return Math.round((dia(hasta.slice(0, 10)) - dia(desde.slice(0, 10))) / 86_400_000);
}

const comparable = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
