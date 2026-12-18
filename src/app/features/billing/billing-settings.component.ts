import { Component, computed, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, of } from 'rxjs';
import { ApiLoadStateComponent } from '../../shared/ui/api-load-state.component';
import { NotificationService } from '../../shared/ui/notification.service';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { SELECT } from '../../shared/ui/select.component';
import { getErrorMessage } from '../management/academics/academics.ui';
import type { BillingSettings } from './billing.models';
import { BillingService, BillingYearStore } from './billing.service';

@Component({
  selector: 'app-billing-settings',
  imports: [PageHeaderComponent, ApiLoadStateComponent, ...SELECT],
  styleUrls: ['./billing.css'],
  template: `
    <section class="ui-pagina">
      <app-page-header titulo="Ajustes de cobros" descripcion="Precios, vencimientos y series de recibos para casilleros y transporte.">
        <app-select
          class="compacto"
          inputId="billing-settings-year"
          ariaLabel="Gestión"
          [value]="years.yearId() ? '' + years.yearId() : ''"
          placeholder="Gestión"
          (valueChange)="years.select(+$event)"
        >
          @for (year of years.years(); track year.id) {
            <app-option [value]="'' + year.id" [label]="year.anio + (year.estado === 'activa' ? ' · activa' : '')" />
          }
        </app-select>
      </app-page-header>

      <app-api-load-state [resources]="[settingsRes]" />

      @if (configured() === false) {
        <p class="ui-aviso">Este colegio todavía no configuró Cobros. Los servicios están deshabilitados hasta que guardes los ajustes.</p>
      }

      <form class="ui-card ui-form" (submit)="$event.preventDefault(); save()">
        <div class="ui-campo">
          <label class="check">
            <input type="checkbox" [checked]="lockersEnabled()" (change)="lockersEnabled.set($any($event.target).checked)" />
            Habilitar casilleros
          </label>
          <span class="ui-ayuda">
            Permite configurar casilleros, asignarlos y cobrar mensualidad más un depósito no reembolsable. Las tarifas se definen
            por casillero en la pantalla Casilleros.
          </span>
        </div>

        <div class="ui-campo">
          <label class="check">
            <input type="checkbox" [checked]="transportEnabled()" (change)="transportEnabled.set($any($event.target).checked)" />
            Habilitar transporte escolar
          </label>
          <span class="ui-ayuda">
            Permite crear rutas y paradas, asignar estudiantes y cobrar la tarifa mensual de la ruta. Las paradas son solo
            logísticas y no tienen precio propio.
          </span>
        </div>

        <div class="mitad">
          <div class="ui-campo">
            <label for="billing-due-day">Día de vencimiento mensual</label>
            <input
              id="billing-due-day"
              class="ui-input"
              type="number"
              min="1"
              max="28"
              [value]="dueDay()"
              (input)="dueDay.set(+$any($event.target).value)"
            />
            <span class="ui-ayuda">Entre 1 y 28. Se usa para calcular el vencimiento de los cargos mensuales.</span>
          </div>
          <div class="ui-campo">
            <label for="billing-prefix">Serie de recibos</label>
            <input
              id="billing-prefix"
              class="ui-input"
              maxlength="3"
              [value]="receiptPrefix()"
              (input)="receiptPrefix.set($any($event.target).value.toUpperCase())"
            />
            <span class="ui-ayuda">Se guarda en mayúsculas. Ejemplo de recibo: {{ prefixPreview() }}-000001.</span>
          </div>
        </div>

        <p class="ui-aviso">
          Si deshabilitas un servicio, no se podrán asignar nuevos estudiantes ni generar cargos de ese servicio. Los cargos,
          pagos y suscripciones existentes se conservan.
        </p>

        @if (errorMessage()) {
          <p class="ui-error" role="alert">{{ errorMessage() }}</p>
        }

        <div class="acciones">
          <button type="submit" class="ui-btn" [disabled]="saving() || !yearId()">
            {{ saving() ? 'Guardando…' : 'Guardar ajustes' }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class BillingSettingsComponent {
  private readonly billing = inject(BillingService);
  private readonly notifications = inject(NotificationService);
  protected readonly years = inject(BillingYearStore);

  readonly yearId = computed(() => this.years.yearId());
  readonly lockersEnabled = signal(false);
  readonly transportEnabled = signal(false);
  readonly dueDay = signal(10);
  readonly receiptPrefix = signal('S');
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly configured = signal<boolean | null>(null);

  readonly settingsRes = rxResource({
    params: () => (this.yearId() ? { yearId: this.yearId() } : undefined),
    stream: ({ params }) => (params ? this.billing.settings(params.yearId) : of(null)),
  });

  readonly settings = computed<BillingSettings | null>(() =>
    this.settingsRes.hasValue() ? (this.settingsRes.value() ?? null) : null,
  );
  readonly prefixPreview = computed(() => (this.receiptPrefix().trim().toUpperCase() || 'S'));

  constructor() {
    effect(() => {
      const settings = this.settings();
      if (!settings) return;
      this.lockersEnabled.set(settings.lockersEnabled);
      this.transportEnabled.set(settings.transportEnabled);
      this.dueDay.set(settings.dueDay);
      this.receiptPrefix.set(settings.receiptPrefix);
      this.configured.set(settings.configured);
    });

    effect(() => {
      // A different year loads its own settings; clear any previous validation message.
      this.yearId();
      this.errorMessage.set('');
    });
  }

  async save(): Promise<void> {
    this.errorMessage.set('');
    const yearId = this.yearId();
    if (!yearId) {
      this.errorMessage.set('Elige una gestión.');
      return;
    }
    const dueDay = this.dueDay();
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) {
      this.errorMessage.set('El día de vencimiento debe ser un número entero entre 1 y 28.');
      return;
    }
    const prefix = this.receiptPrefix().trim().toUpperCase();
    if (!prefix) {
      this.errorMessage.set('Escribe la serie de recibos.');
      return;
    }
    if (prefix.length > 3 || !/^[A-Z0-9]+$/.test(prefix)) {
      this.errorMessage.set('La serie de recibos debe tener entre 1 y 3 letras o números.');
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.billing.saveSettings(yearId, {
          lockersEnabled: this.lockersEnabled(),
          transportEnabled: this.transportEnabled(),
          dueDay,
          receiptPrefix: prefix,
        }),
      );
      this.receiptPrefix.set(prefix);
      this.configured.set(true);
      this.settingsRes.reload();
      this.notifications.success('Ajustes de cobros guardados.');
    } catch (error) {
      this.errorMessage.set(getErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
