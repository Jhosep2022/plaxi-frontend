import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { of, type Observable } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import type { PaymentReceipt } from './billing.models';
import { BillingService } from './billing.service';
import { formatDate, groupReceiptLines, money, printReceipt, serviceListLabel } from './billing.ui';

@Component({
  selector: 'app-billing-receipt',
  imports: [PageHeaderComponent, ApiLoadStateComponent],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header [titulo]="'Recibo ' + (receipt()?.receipt || '')" descripcion="Recibo interno de pago de casilleros y transporte.">
        <button type="button" class="ui-btn ui-btn--secundario" (click)="back()">Volver</button>
        <button type="button" class="ui-btn" [disabled]="!receipt()" (click)="print()">Imprimir</button>
      </app-page-header>

      <app-api-load-state [resources]="[receiptRes]" />

      @if (receipt(); as r) {
        @if (r.cancelled) {
          <p class="ui-aviso" role="status">
            Este recibo está ANULADO{{ r.cancelledByName ? ' por ' + r.cancelledByName : '' }}: {{ r.cancellationReason }}
          </p>
        }
        <article class="recibo-vista">
          @if (r.cancelled) {
            <div class="recibo-anulado" aria-hidden="true">ANULADO</div>
          }
          <header>
            <div>
              <h1>{{ r.school.name }}</h1>
              <span class="chica">Recibo interno de pago (no es factura)</span>
            </div>
            <h2>Recibo N.º {{ r.receipt }}</h2>
          </header>

          <dl class="recibo-meta">
            <dt>Fecha</dt>
            <dd>{{ formatDate(r.paidOn) }}</dd>
            <dt>Estudiante</dt>
            <dd>
              {{ r.student.name }}
              @if (r.student.ci) {
                · CI {{ r.student.ci }}
              }
            </dd>
            <dt>Curso</dt>
            <dd>{{ r.student.course }}</dd>
            <dt>Servicios</dt>
            <dd>{{ servicesLabel() }}</dd>
            <dt>Forma de pago</dt>
            <dd>{{ r.methodLabel }}</dd>
            @if (r.note) {
              <dt>Nota</dt>
              <dd>{{ r.note }}</dd>
            }
          </dl>

          <table class="ui-tabla">
            <tbody>
              @for (group of groups(); track group.service) {
                <tr>
                  <td colspan="3">
                    <div class="recibo-grupo">{{ group.label }} · {{ money(group.subtotalCents) }}</div>
                  </td>
                </tr>
                @for (line of group.lines; track $index) {
                  <tr>
                    <td>{{ line.conceptLabel }}</td>
                    <td>{{ line.period }}</td>
                    <td class="monto">{{ money(line.amountCents) }}</td>
                  </tr>
                }
              }
            </tbody>
            <tfoot>
              <tr>
                <td><strong>Total</strong></td>
                <td></td>
                <td class="monto"><strong>{{ money(r.amountCents) }}</strong></td>
              </tr>
            </tfoot>
          </table>

          <div class="recibo-pie">
            <span>{{ r.registeredByName ? 'Registrado por ' + r.registeredByName : '' }}</span>
            <span>Emitido con Aulix</span>
          </div>
        </article>
      }
    </section>
  `,
})
export class BillingReceiptComponent {
  private readonly billing = inject(BillingService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly money = money;
  readonly formatDate = formatDate;

  private readonly paymentId = computed(() => {
    const value = Number(this.route.snapshot.paramMap.get('paymentId'));
    return Number.isInteger(value) && value > 0 ? value : null;
  });

  readonly receiptRes = rxResource({
    params: () => {
      const id = this.paymentId();
      return id === null ? undefined : { id };
    },
    stream: ({ params }): Observable<PaymentReceipt | null> =>
      params ? this.billing.receipt(params.id) : of(null),
  });

  readonly receipt = computed<PaymentReceipt | null>(() =>
    this.receiptRes.hasValue() ? (this.receiptRes.value() ?? null) : null,
  );
  readonly groups = computed(() => {
    const receipt = this.receipt();
    return receipt ? groupReceiptLines(receipt.detail) : [];
  });
  readonly servicesLabel = computed(() => {
    const receipt = this.receipt();
    return receipt ? serviceListLabel(receipt.detail.map((line) => line.service)) : '';
  });

  print(): void {
    const receipt = this.receipt();
    if (receipt) printReceipt(receipt);
  }

  back(): void {
    const slug = this.session.activeSpace()?.slug;
    const role = this.session.activeRole();
    if (!slug || !role) return;
    if (role === 'padre') {
      void this.router.navigate(['/', slug, 'padre', 'billing']);
    } else {
      void this.router.navigate(['/', slug, role, 'billing', 'payments']);
    }
  }
}
