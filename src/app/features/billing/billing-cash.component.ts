import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { PaginationComponent } from '../../shared/ui/pagination.component';
import { createListView } from '../../shared/ui/list-view';
import { ListSearchComponent } from '../../shared/ui/list-search.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import type { CashReport } from './billing.models';
import { BillingService } from './billing.service';
import { PAGE_SIZE, formatDate, money, serviceListLabel, todayInBolivia } from './billing.ui';

@Component({
  selector: 'app-billing-cash',
  imports: [ListSearchComponent, PaginationComponent, PageHeaderComponent, ApiLoadStateComponent, EmptyStateComponent],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header
        titulo="Caja"
        descripcion="Ingresos del día por casilleros y transporte. Solo lectura: no registra gastos, cierres ni movimientos manuales."
      >
        <div class="ui-campo compacto-campo">
          <label for="cash-date">Fecha</label>
          <input id="cash-date" class="ui-input" type="date" [max]="today" [value]="date()" (input)="date.set($any($event.target).value)" />
        </div>
        <button type="button" class="ui-btn ui-btn--secundario" (click)="date.set(today)">Hoy</button>
      </app-page-header>

      @if (!date()) {
        <p class="ui-aviso">Elige una fecha para consultar la caja del día.</p>
      } @else {
        <app-api-load-state [resources]="[cashRes]" />
      }

      @if (cash(); as report) {
        <div class="indicadores">
          <div class="indicador tono-lima">
            <small>Recaudado el {{ formatDate(report.date) }}</small>
            <strong>{{ money(report.totalCents) }}</strong>
            <span>{{ report.count }} {{ report.count === 1 ? 'pago vigente' : 'pagos vigentes' }}</span>
          </div>
          <div class="indicador tono-azul">
            <small>Efectivo</small>
            <strong>{{ money(report.byMethod.cash) }}</strong>
          </div>
          <div class="indicador tono-azul">
            <small>QR</small>
            <strong>{{ money(report.byMethod.qr) }}</strong>
          </div>
          <div class="indicador tono-azul">
            <small>Transferencia</small>
            <strong>{{ money(report.byMethod.transfer) }}</strong>
          </div>
          <div class="indicador tono-crema">
            <small>Casilleros</small>
            <strong>{{ money(report.byService.locker) }}</strong>
          </div>
          <div class="indicador tono-crema">
            <small>Transporte</small>
            <strong>{{ money(report.byService.transport) }}</strong>
          </div>
        </div>

        <div class="ui-card ui-tabla-contenedor">
          <h3 class="seccion-titulo">Pagos vigentes del día</h3>
          @if (!report.payments.length) {
            <app-empty-state
              titulo="No hay pagos registrados en esta fecha"
              texto="Los pagos anulados no se muestran ni suman en los totales de caja."
            />
          } @else {
            <app-list-search
              label="Buscar por recibo, estudiante o curso"
              [(value)]="view.query"
              [count]="view.filtered().length"
              [total]="report.payments.length"
              units="pagos"
            />
            @if (!view.visible().length) {
              <p class="chica">Nada coincide con la búsqueda.</p>
            }
            <table class="ui-tabla">
              <thead>
                <tr>
                  <th>Recibo</th>
                  <th>Estudiante</th>
                  <th>Servicios</th>
                  <th>Método</th>
                  <th class="monto">Monto</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (payment of view.visible(); track payment.id) {
                  <tr>
                    <td><strong>{{ payment.receipt }}</strong></td>
                    <td>
                      <strong>{{ payment.studentName }}</strong>
                      @if (payment.course) {
                        <div class="chica">{{ payment.course }}</div>
                      }
                    </td>
                    <td>{{ serviceListLabel(payment.services) }}</td>
                    <td>{{ payment.methodLabel }}</td>
                    <td class="monto">{{ money(payment.amountCents) }}</td>
                    <td>
                      <button type="button" class="ui-btn ui-btn--texto" (click)="viewReceipt(payment.id)">Ver recibo</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <app-pagination label="Páginas de pagos del día" [pageCount]="view.pageCount()" [(page)]="view.page" />
          }
        </div>
      }
    </section>
  `,
})
export class BillingCashComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly formatDate = formatDate;
  readonly serviceListLabel = serviceListLabel;
  readonly today = todayInBolivia();
  readonly date = signal(this.today);

  readonly cashRes = rxResource({
    params: () => {
      const date = this.date();
      return date ? { date } : undefined;
    },
    stream: ({ params }) => (params ? this.billing.cash(params.date) : of(null)),
  });
  readonly cash = computed<CashReport | null>(() =>
    this.cashRes.hasValue() ? (this.cashRes.value() ?? null) : null,
  );
  private readonly payments = computed(() => this.cash()?.payments ?? []);
  readonly view = createListView(this.payments, {
    pageSize: PAGE_SIZE,
    searchText: (payment) => `${payment.receipt} ${payment.studentName} ${payment.course ?? ''} ${payment.methodLabel}`,
  });

  viewReceipt(paymentId: number): void {
    const slug = this.session.activeSpace()?.slug;
    const role = this.session.activeRole();
    if (!slug || !role) return;
    void this.router.navigate(['/', slug, role, 'billing', 'payments', 'receipt', paymentId]);
  }
}
