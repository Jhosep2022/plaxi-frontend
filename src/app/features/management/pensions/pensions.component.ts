import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCheck, faFileExcel, faMoneyBillWave, faPaperclip, faPrint, faXmark } from '@fortawesome/free-solid-svg-icons';
import { Tooltip } from 'primeng/tooltip';
import { SessionService } from '../../../core/auth/session.service';
import { FileUploadService } from '../../../core/api/file-upload.service';
import { AcademicsService } from '../../../services/academics.service';
import { PensionConfigService } from '../../../services/pension-config.service';
import { type FilaEstudiantePension, type ReporteParaCaja, PensionsService } from '../../../services/pensions.service';
import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { DrawerComponent } from '../../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ListSearchComponent } from '../../../shared/ui/list-search.component';
import { NotificationService } from '../../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { PaginationComponent } from '../../../shared/ui/pagination.component';
import { SELECT } from '../../../shared/ui/select.component';
import { downloadFile } from '../people/imports/import-workbook';
import { getErrorMessage } from '../academics/academics.ui';
import { PensionAccountComponent } from './pension-account.component';
import { PensionConfigComponent } from './pension-config.component';
import { bs, escapar, fecha, FORMA_PAGO, hoyEnBolivia, imprimirRecibo, nombreMes, ventanaRecibo } from './pensions.ui';

type Vista = 'resumen' | 'estudiantes' | 'caja' | 'reportados' | 'configuracion';

// Student pensions for the direction and the secretary: summary, debts per student, the cashier's day close,
// payments reported by parents and (direction) the configuration of the year
@Component({
  selector: 'app-pensions',
  host: { class: 'ui-pagina' },
  imports: [
    FaIconComponent,
    Tooltip,
    PageHeaderComponent,
    ApiLoadStateComponent,
    DrawerComponent,
    EmptyStateComponent,
    ListSearchComponent,
    PaginationComponent,
    PensionAccountComponent,
    PensionConfigComponent,
    ...SELECT,
  ],
  styleUrls: ['./pensions.css'],
  template: `
    <app-page-header
      miga="Administración"
      titulo="Pensiones"
      descripcion="Mensualidades de los estudiantes. La deuda es privada: solo la ven dirección, secretaría y el padre de cada estudiante, y nunca bloquea notas ni acceso."
    />
    <app-api-load-state [resources]="[gestion]" />

    @if (gestionId(); as gid) {
      <div class="ui-tabs pestanas ui-desliza" role="tablist">
        <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'resumen'" (click)="vista.set('resumen')">Resumen</button>
        <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'estudiantes'" (click)="vista.set('estudiantes')">Estudiantes y caja</button>
        <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'caja'" (click)="vista.set('caja')">Cierre de caja</button>
        <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'reportados'" (click)="vista.set('reportados')">
          Pagos reportados{{ resumen.hasValue() && resumen.value()?.reportesPendientes ? ' (' + resumen.value()?.reportesPendientes + ')' : '' }}
        </button>
        @if (esDireccion()) {
          <button type="button" role="tab" class="ui-tab" [class.activa]="vista() === 'configuracion'" (click)="vista.set('configuracion')">Configuración</button>
        }
      </div>

      @if (sinConfigurar() && vista() !== 'configuracion') {
        <div class="ui-card">
          <app-empty-state
            [icono]="faMoneyBillWave"
            titulo="Las pensiones de esta gestión no están configuradas"
            [texto]="esDireccion() ? 'Configura los montos y las cuotas para empezar a cobrar.' : 'La dirección debe configurar los montos y las cuotas.'"
          />
          @if (esDireccion()) {
            <button type="button" class="ui-btn" (click)="vista.set('configuracion')">Configurar pensiones</button>
          }
        </div>
      } @else {
        @switch (vista()) {
          @case ('resumen') {
            <app-api-load-state [resources]="[resumen]" />
            @if (resumen.hasValue() && resumen.value(); as r) {
              <div class="indicadores">
                <div class="indicador tono-lima" pTooltip="Suma de los pagos registrados este mes (sin pagos anulados)." tooltipPosition="top">
                  <small>Cobrado este mes</small><strong>{{ bs(r.cobradoMesCents) }}</strong>
                </div>
                <div class="indicador tono-crema" pTooltip="Todo lo que falta cobrar de la gestión, vencido o no." tooltipPosition="top">
                  <small>Por cobrar</small><strong>{{ bs(r.porCobrarCents) }}</strong>
                </div>
                <div class="indicador tono-rojo" pTooltip="Lo que falta cobrar de cuotas cuya fecha de vencimiento ya pasó." tooltipPosition="top">
                  <small>En mora</small><strong>{{ bs(r.enMoraCents) }}</strong>
                </div>
                <div class="indicador tono-azul" pTooltip="De lo que ya venció, qué parte está pagada. 100 % = nadie debe cuotas vencidas." tooltipPosition="top">
                  <small>Cobranza</small><strong>{{ r.cobranza }} %</strong>
                </div>
                <div class="indicador" pTooltip="Estudiantes con beca esta gestión y el total de descuentos (becas, hermanos y pago anual)." tooltipPosition="top">
                  <small>Becas y descuentos</small><strong>{{ r.becas }} · {{ bs(r.descuentosCents) }}</strong>
                </div>
              </div>
              <div class="bloques">
                <section class="ui-card">
                  <h3 pTooltip="Porcentaje cobrado de lo vencido en cada nivel." tooltipPosition="top">Cobranza por nivel</h3>
                  @for (n of r.niveles; track n.nivel) {
                    <div class="barra-cobranza">
                      <span>{{ n.nombre }}</span>
                      <div class="pista">
                        <div class="relleno" [class.baja]="n.cobranza < 70" [style.width.%]="n.cobranza"></div>
                      </div>
                      <b>{{ n.cobranza }} %</b>
                    </div>
                  }
                </section>
                <section class="ui-card">
                  <h3 pTooltip="Los cursos con menor cobranza aparecen primero." tooltipPosition="top">Cobranza por curso</h3>
                  @for (c of r.cursos.slice(0, 8); track c.paraleloId) {
                    <div class="barra-cobranza">
                      <span>{{ c.nombre }}</span>
                      <div class="pista">
                        <div class="relleno" [class.baja]="c.cobranza < 70" [style.width.%]="c.cobranza"></div>
                      </div>
                      <b>{{ c.cobranza }} %</b>
                    </div>
                  }
                </section>
                <section class="ui-card">
                  <h3>Ingresos por mes</h3>
                  @for (m of r.ingresosPorMes; track m.mes) {
                    <div class="barra-cobranza">
                      <span>{{ nombreMes(m.mes) }}</span>
                      <div class="pista">
                        <div class="relleno" [style.width.%]="maxMes() ? (m.montoCents / maxMes()) * 100 : 0"></div>
                      </div>
                      <b>{{ bs(m.montoCents) }}</b>
                    </div>
                  } @empty {
                    <p class="chica">Todavía no hay pagos.</p>
                  }
                  @if (r.ingresosPorForma.length) {
                    <p class="chica">
                      Por forma de pago:
                      @for (f of r.ingresosPorForma; track f.forma) {
                        {{ formaPago[f.forma] }} {{ bs(f.montoCents) }}{{ $last ? '' : ' · ' }}
                      }
                    </p>
                  }
                </section>
              </div>
            }
          }

          @case ('estudiantes') {
            <div class="filtros">
              <app-list-search
                label="Buscar por nombre o CI"
                [value]="busqueda()"
                (valueChange)="buscar($event)"
                [count]="lista.hasValue() ? (lista.value()?.total ?? null) : null"
              />
              <app-select
                inputId="filtro-curso"
                placeholder="Todos los cursos"
                [value]="paraleloId() ? '' + paraleloId() : ''"
                (valueChange)="paraleloId.set(+$event || null); pagina.set(1)"
              >
                <app-option value="" label="Todos los cursos" />
                @for (c of cursos(); track c.paraleloId) {
                  <app-option [value]="'' + c.paraleloId" [label]="c.nombre" />
                }
              </app-select>
              <app-select inputId="filtro-estado" [value]="estado()" (valueChange)="estado.set($any($event)); pagina.set(1)">
                <app-option value="todos" label="Todos" />
                <app-option value="deudores" label="Con deuda vencida" />
                <app-option value="al_dia" label="Al día" />
              </app-select>
              <app-select inputId="filtro-meses" [value]="'' + minMeses()" (valueChange)="minMeses.set(+$event); pagina.set(1)">
                <app-option value="0" label="Cualquier atraso" />
                <app-option value="2" label="2 meses o más" />
                <app-option value="3" label="3 meses o más" />
              </app-select>
              <button type="button" class="ui-btn ui-btn--secundario" [disabled]="exportando()" (click)="exportar()">
                <fa-icon [icon]="faFileExcel" />
                {{ exportando() ? 'Exportando…' : 'Exportar a Excel' }}
              </button>
            </div>
            <app-api-load-state [resources]="[lista]" />
            @if (lista.hasValue() && lista.value(); as l) {
              <div class="ui-card ui-tabla-contenedor">
                <table class="ui-tabla">
                  <thead>
                    <tr>
                      <th>Estudiante</th>
                      <th>Curso</th>
                      <th class="monto" pTooltip="Cuotas cuya fecha ya pasó y no están pagadas por completo, de todas las que le faltan pagar." tooltipPosition="top">
                        Cuotas vencidas
                      </th>
                      <th class="monto" pTooltip="Lo que falta pagar de las cuotas vencidas." tooltipPosition="top">Vencido</th>
                      <th class="monto" pTooltip="Meses completos desde la cuota impaga más antigua." tooltipPosition="top">Atraso</th>
                      <th class="monto">Pagado</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (f of l.filas; track f.estudianteId) {
                      <tr class="fila-clic" tabindex="0" (click)="abrir(f)" (keydown.enter)="abrir(f)">
                        <td>
                          <strong>{{ f.nombre }}</strong>
                          @if (f.retirado) {
                            <span class="chica"> · retirado</span>
                          }
                          <br /><span class="chica">{{ f.ci ? 'CI ' + f.ci : '' }}</span>
                        </td>
                        <td>{{ f.curso }}</td>
                        <td class="monto" [class.debe]="f.cuotasVencidas > 0">
                          {{ f.cuotasVencidas ? f.cuotasVencidas + ' de ' + f.cuotasPendientes : '—' }}
                        </td>
                        <td class="monto" [class.debe]="f.vencidoCents > 0" [class.al-dia]="!f.vencidoCents">
                          {{ f.vencidoCents ? bs(f.vencidoCents) : 'Al día' }}
                        </td>
                        <td class="monto">
                          {{ f.mesesAtraso ? f.mesesAtraso + (f.mesesAtraso === 1 ? ' mes' : ' meses') : '—' }}
                        </td>
                        <td class="monto">{{ bs(f.pagadoCents) }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6">No hay estudiantes con estos filtros.</td>
                      </tr>
                    }
                  </tbody>
                </table>
                <app-pagination label="Páginas de estudiantes" [pageCount]="paginas()" [(page)]="pagina" />
              </div>
            }
          }

          @case ('caja') {
            <div class="filtros">
              <div class="ui-campo">
                <label for="caja-fecha">Día</label>
                <input id="caja-fecha" class="ui-input" type="date" [max]="hoy" [value]="fechaCaja()" (input)="fechaCaja.set($any($event.target).value || hoy)" />
              </div>
              <button type="button" class="ui-btn ui-btn--secundario" (click)="imprimirCaja()"><fa-icon [icon]="faPrint" /> Imprimir cierre</button>
            </div>
            <app-api-load-state [resources]="[caja]" />
            @if (caja.hasValue() && caja.value(); as k) {
              <div class="caja-totales">
                <div class="indicador tono-lima" pTooltip="Pagos del día, sin contar los anulados." tooltipPosition="top">
                  <small>Total del día</small><strong>{{ bs(k.totalCents) }}</strong>
                </div>
                @for (f of k.porForma; track f.nombre) {
                  <div class="indicador" pTooltip="Lo cobrado en el día con esta forma de pago." tooltipPosition="top">
                    <small>{{ formaPago[f.nombre] }}</small><strong>{{ bs(f.montoCents) }}</strong>
                  </div>
                }
                @for (u of k.porUsuario; track u.nombre) {
                  <div class="indicador tono-azul" pTooltip="Lo que registró esta persona en el día." tooltipPosition="top">
                    <small>{{ u.nombre }}</small><strong>{{ bs(u.montoCents) }}</strong>
                  </div>
                }
              </div>
              <div class="ui-card ui-tabla-contenedor">
                <table class="ui-tabla">
                  <thead>
                    <tr>
                      <th>Recibo</th>
                      <th>Estudiante</th>
                      <th>Forma</th>
                      <th>Registró</th>
                      <th class="monto">Monto</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of k.pagos; track p.id) {
                      <tr>
                        <td>N.º {{ p.recibo }}</td>
                        <td>
                          {{ p.estudiante }}
                          @if (p.anulado) {
                            <br /><span class="debe chica">Anulado: {{ p.motivoAnulacion }}</span>
                          }
                        </td>
                        <td>{{ formaPago[p.forma] }}</td>
                        <td>{{ p.registradoPor }}</td>
                        <td class="monto" [style.text-decoration]="p.anulado ? 'line-through' : null">
                          {{ bs(p.montoCents) }}
                        </td>
                        <td>
                          <button type="button" class="ui-btn ui-btn--secundario ui-btn--icono" aria-label="Imprimir recibo" pTooltip="Imprimir recibo" (click)="recibo(p.id)">
                            <fa-icon [icon]="faPrint" />
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6">No hay pagos registrados este día.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          @case ('reportados') {
            <div class="ui-tabs pestanas" role="tablist">
              <button type="button" role="tab" class="ui-tab" [class.activa]="estadoReportes() === 'pendiente'" (click)="estadoReportes.set('pendiente')">Por confirmar</button>
              <button type="button" role="tab" class="ui-tab" [class.activa]="estadoReportes() === 'todos'" (click)="estadoReportes.set('todos')">Todos</button>
            </div>
            <app-api-load-state [resources]="[reportes]" />
            <div class="reportes">
              @for (r of reportes.hasValue() ? reportes.value() : []; track r.id) {
                <article class="ui-card reporte">
                  <header>
                    <div>
                      <strong>{{ r.estudiante }}</strong><br /><span class="chica">Reportado por {{ r.reportadoPorNombre || 'el padre' }} · {{ fecha(r.creado) }}</span>
                    </div>
                    <span class="ui-badge" [class]="r.estado === 'pendiente' ? 'tono-crema' : r.estado === 'confirmado' ? 'tono-lima' : 'tono-rojo'">{{
                      r.estado === 'pendiente' ? 'Por confirmar' : r.estado === 'confirmado' ? 'Confirmado' : 'Rechazado'
                    }}</span>
                  </header>
                  <p>
                    <strong>{{ bs(r.montoCents) }}</strong> por {{ formaPago[r.forma] }} el {{ fecha(r.fecha) }}{{ r.nota ? ' · ' + r.nota : '' }}
                  </p>
                  @if (r.respuesta) {
                    <p class="chica">Respuesta: {{ r.respuesta }}</p>
                  }
                  @if (r.archivoId) {
                    <button type="button" class="ui-btn ui-btn--secundario" (click)="archivos.openInNewTab(r.archivoId)"><fa-icon [icon]="faPaperclip" /> Ver comprobante</button>
                  }
                  @if (r.estado === 'pendiente') {
                    <div class="acciones">
                      <button type="button" class="ui-btn ui-btn--secundario" [disabled]="respondiendo() === r.id" (click)="responder(r, false)">
                        <fa-icon [icon]="faXmark" /> Rechazar
                      </button>
                      <button
                        type="button"
                        class="ui-btn"
                        [disabled]="respondiendo() === r.id"
                        pTooltip="Revisa que el dinero llegó a la cuenta del colegio. Al confirmar se registra el pago con su recibo."
                        tooltipPosition="top"
                        (click)="responder(r, true)"
                      >
                        <fa-icon [icon]="faCheck" /> Confirmar
                      </button>
                    </div>
                  }
                </article>
              } @empty {
                @if (!reportes.isLoading()) {
                  <div class="ui-card">
                    <app-empty-state
                      [icono]="faMoneyBillWave"
                      titulo="No hay pagos reportados"
                      texto="Cuando un padre pague con QR o transferencia y suba su comprobante, aparecerá aquí para que lo confirmes."
                    />
                  </div>
                }
              }
            </div>
          }

          @case ('configuracion') {
            <app-pension-config [gestionId]="gid" (guardada)="recargar()" />
          }
        }
      }

      <app-drawer [abierto]="!!abierto()" [titulo]="abierto()?.nombre ?? ''" subtitulo="Estado de cuenta" (cerrar)="abierto.set(null)">
        @if (abierto(); as a) {
          <app-pension-account [gestionId]="gid" [estudianteId]="a.estudianteId" [esDireccion]="esDireccion()" [descuentoAnual]="descuentoAnual()" (cambio)="recargar()" />
        }
      </app-drawer>
    } @else if (gestion.hasValue()) {
      <div class="ui-card">
        <app-empty-state [icono]="faMoneyBillWave" titulo="No hay una gestión activa" texto="Activa la gestión del año en Académico para cobrar pensiones." />
      </div>
    }
  `,
})
export class PensionsComponent {
  private readonly session = inject(SessionService);
  private readonly academico = inject(AcademicsService);
  private readonly pensiones = inject(PensionsService);
  private readonly configuracion = inject(PensionConfigService);
  protected readonly archivos = inject(FileUploadService);
  private readonly avisos = inject(NotificationService);
  private readonly espacio = this.session.activeSpace()!;

  readonly faMoneyBillWave = faMoneyBillWave;
  readonly faFileExcel = faFileExcel;
  readonly faPrint = faPrint;
  readonly faPaperclip = faPaperclip;
  readonly faCheck = faCheck;
  readonly faXmark = faXmark;
  readonly bs = bs;
  readonly fecha = fecha;
  readonly nombreMes = nombreMes;
  readonly formaPago = FORMA_PAGO;
  readonly hoy = hoyEnBolivia();

  readonly esDireccion = computed(() => this.session.activeRole() === 'direccion');
  readonly vista = signal<Vista>('resumen');

  readonly gestion = rxResource({
    stream: () => this.academico.getActiveAcademicYear(this.espacio.id),
  });
  readonly gestionId = computed(() => (this.gestion.hasValue() ? (this.gestion.value()?.id ?? null) : null));

  private readonly config = rxResource({
    params: () => this.gestionId() ?? undefined,
    stream: ({ params }) => (params ? this.configuracion.get(params) : of(null)),
  });
  private readonly configurada = computed(() => this.config.hasValue() && this.config.value()?.configured === true);
  readonly sinConfigurar = computed(() => this.config.hasValue() && this.config.value()?.configured === false);
  readonly descuentoAnual = computed(() => (this.config.hasValue() ? (this.config.value()?.annualDiscountPercent ?? 0) : 0));

  readonly resumen = rxResource({
    params: () => (this.gestionId() && this.configurada() ? this.gestionId()! : undefined),
    stream: ({ params }) => (params ? this.pensiones.summary(params) : of(null)),
  });
  readonly cursos = computed(() => (this.resumen.hasValue() ? (this.resumen.value()?.cursos ?? []) : []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre)));
  readonly maxMes = computed(() => Math.max(0, ...(this.resumen.hasValue() ? (this.resumen.value()?.ingresosPorMes ?? []) : []).map((m) => m.montoCents)));

  readonly busqueda = signal('');
  private readonly q = signal('');
  readonly paraleloId = signal<number | null>(null);
  readonly estado = signal<'todos' | 'deudores' | 'al_dia'>('todos');
  readonly minMeses = signal(0);
  readonly pagina = signal(1);
  private espera?: ReturnType<typeof setTimeout>;

  readonly lista = rxResource({
    params: () =>
      this.vista() === 'estudiantes' && this.gestionId() && this.configurada()
        ? {
            gestionId: this.gestionId()!,
            q: this.q(),
            paraleloId: this.paraleloId(),
            estado: this.estado(),
            minMeses: this.minMeses(),
            pagina: this.pagina(),
          }
        : undefined,
    stream: ({ params }) => {
      if (!params) return of(null);
      const { gestionId, ...filtro } = params;
      return this.pensiones.students(gestionId, { ...filtro, porPagina: 20 });
    },
  });
  readonly paginas = computed(() => {
    const l = this.lista.hasValue() ? this.lista.value() : null;
    return l ? Math.max(1, Math.ceil(l.total / l.porPagina)) : 1;
  });

  readonly fechaCaja = signal(this.hoy);
  readonly caja = rxResource({
    params: () => (this.vista() === 'caja' ? this.fechaCaja() : undefined),
    stream: ({ params }) => (params ? this.pensiones.cashClose(params) : of(null)),
  });

  readonly estadoReportes = signal<'pendiente' | 'todos'>('pendiente');
  readonly reportes = rxResource({
    params: () => (this.vista() === 'reportados' && this.gestionId() ? { gestionId: this.gestionId()!, estado: this.estadoReportes() } : undefined),
    stream: ({ params }) => (params ? this.pensiones.reports(params.gestionId, params.estado) : of([])),
    defaultValue: [],
  });
  readonly respondiendo = signal<number | null>(null);

  readonly abierto = signal<FilaEstudiantePension | null>(null);
  readonly exportando = signal(false);

  constructor() {
    // A school without configuration starts on the configuration (direction)
    effect(() => {
      if (this.sinConfigurar() && this.esDireccion()) this.vista.set('configuracion');
    });
  }

  buscar(texto: string): void {
    this.busqueda.set(texto);
    clearTimeout(this.espera);
    this.espera = setTimeout(() => {
      this.q.set(texto);
      this.pagina.set(1);
    }, 300);
  }

  abrir(f: FilaEstudiantePension): void {
    this.abierto.set(f);
  }

  recargar(): void {
    this.config.reload();
    this.resumen.reload();
    this.lista.reload();
    this.caja.reload();
    this.reportes.reload();
  }

  async recibo(pagoId: number): Promise<void> {
    const ventana = ventanaRecibo();
    try {
      imprimirRecibo(await firstValueFrom(this.pensiones.receipt(pagoId)), ventana);
    } catch (error) {
      ventana?.close();
      this.avisos.error(getErrorMessage(error));
    }
  }

  async responder(r: ReporteParaCaja, aceptar: boolean): Promise<void> {
    let respuesta = '';
    if (!aceptar) {
      const motivo = prompt(`¿Por qué rechazas el pago de ${bs(r.montoCents)}? El padre verá este mensaje.`);
      if (motivo === null) return;
      respuesta = motivo.trim();
      if (respuesta.length < 3) {
        this.avisos.error('Escribe el motivo del rechazo.');
        return;
      }
    } else if (!confirm(`¿Confirmas que llegaron ${bs(r.montoCents)} de ${r.estudiante}? Se registrará el pago con su recibo.`)) return;
    this.respondiendo.set(r.id);
    try {
      await firstValueFrom(this.pensiones.answerReport(r.id, aceptar, respuesta));
      this.avisos.success(aceptar ? 'Pago confirmado y registrado.' : 'Pago rechazado. Avisamos al padre.');
      this.recargar();
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.respondiendo.set(null);
    }
  }

  imprimirCaja(): void {
    const k = this.caja.hasValue() ? this.caja.value() : null;
    if (!k) return;
    const ventana = window.open('', '_blank', 'width=800,height=900');
    if (!ventana) return;
    const filas = k.pagos
      .map(
        (p) =>
          `<tr${p.anulado ? ' style="text-decoration:line-through;color:#c0392b"' : ''}><td>${p.recibo}</td><td>${escapar(p.estudiante)}</td><td>${FORMA_PAGO[p.forma]}</td><td>${escapar(p.registradoPor)}</td><td style="text-align:right">${bs(p.montoCents)}</td></tr>`,
      )
      .join('');
    const resumen = [...k.porForma.map((f) => `${FORMA_PAGO[f.nombre]}: ${bs(f.montoCents)}`), ...k.porUsuario.map((u) => `${escapar(u.nombre)}: ${bs(u.montoCents)}`)].join(' · ');
    ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cierre de caja ${fecha(k.fecha)}</title>
<style>body{font-family:system-ui,sans-serif;color:#10102b;margin:32px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:6px;border-bottom:1px solid #ececf2;text-align:left}</style></head>
<body><h2>${escapar(this.espacio.nombre)} · Cierre de caja del ${fecha(k.fecha)}</h2><p><strong>Total: ${bs(k.totalCents)}</strong></p><p>${resumen}</p>
<table><thead><tr><th>Recibo</th><th>Estudiante</th><th>Forma</th><th>Registró</th><th style="text-align:right">Monto</th></tr></thead><tbody>${filas}</tbody></table>
<script>window.onload = () => window.print();</script></body></html>`);
    ventana.document.close();
  }

  // Every student of the current filters, as an Excel sheet
  async exportar(): Promise<void> {
    const gid = this.gestionId();
    if (!gid || this.exportando()) return;
    this.exportando.set(true);
    try {
      const datos = await firstValueFrom(
        this.pensiones.students(gid, {
          q: this.q(),
          paraleloId: this.paraleloId(),
          estado: this.estado(),
          minMeses: this.minMeses(),
          pagina: 1,
          porPagina: 5000,
        }),
      );
      const Excel = await import('exceljs');
      const libro = new (Excel.Workbook ?? Excel.default.Workbook)();
      libro.creator = 'Aulix';
      const hoja = libro.addWorksheet('Pensiones', {
        views: [{ state: 'frozen', ySplit: 1 }],
      });
      hoja.columns = [
        { header: 'Estudiante', width: 34 },
        { header: 'CI', width: 14 },
        { header: 'Curso', width: 24 },
        { header: 'Cuotas vencidas', width: 16 },
        { header: 'Cuotas por pagar', width: 16 },
        { header: 'Vencido (Bs)', width: 14 },
        { header: 'Meses de atraso', width: 16 },
        { header: 'Por vencer (Bs)', width: 16 },
        { header: 'Pagado (Bs)', width: 14 },
        { header: 'Saldo a favor (Bs)', width: 18 },
        { header: 'Retirado', width: 10 },
      ];
      hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      hoja.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF10102B' },
      };
      hoja.addRows(
        datos.filas.map((f) => [
          f.nombre,
          f.ci,
          f.curso,
          f.cuotasVencidas,
          f.cuotasPendientes,
          f.vencidoCents / 100,
          f.mesesAtraso,
          f.porVencerCents / 100,
          f.pagadoCents / 100,
          f.saldoAFavorCents / 100,
          f.retirado ? 'Sí' : 'No',
        ]),
      );
      for (const col of [6, 8, 9, 10]) hoja.getColumn(col).numFmt = '#,##0.00';
      const bytes = await libro.xlsx.writeBuffer();
      downloadFile(bytes as ArrayBuffer, `Pensiones-${this.espacio.slug}-${this.hoy}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (error) {
      this.avisos.error(error instanceof HttpErrorResponse ? getErrorMessage(error) : 'No pudimos crear el Excel. Intenta de nuevo.');
    } finally {
      this.exportando.set(false);
    }
  }
}
