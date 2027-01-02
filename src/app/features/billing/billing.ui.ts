import type {
  BillingPaymentMethod,
  BillingReportMethod,
  BillingReportStatus,
  BillingService,
  ChargeConcept,
  ChargeStatus,
  LockerStatus,
  PaymentReceipt,
  ReceiptDetailLine,
  SubscriptionStatus,
} from './billing.models';

export const PAGE_SIZE = 20;
export const SHORT_PAGE_SIZE = 8;

export interface StatusTone {
  label: string;
  tone: string;
}

export const SERVICE_LABELS: Record<BillingService, string> = { locker: 'Casillero', transport: 'Bus' };
export const PAYMENT_METHOD_LABELS: Record<BillingPaymentMethod, string> = { cash: 'Efectivo', qr: 'QR', transfer: 'Transferencia' };
export const REPORT_METHODS: BillingReportMethod[] = ['qr', 'transfer'];
export const CONCEPT_LABELS: Record<ChargeConcept, string> = { monthly: 'Mensualidad', deposit: 'Depósito' };

export const LOCKER_STATUS: Record<LockerStatus, StatusTone> = {
  available: { label: 'Disponible', tone: 'tono-lima' },
  assigned: { label: 'Asignado', tone: 'tono-azul' },
  maintenance: { label: 'Mantenimiento', tone: 'tono-crema' },
  retired: { label: 'Retirado', tone: 'tono-gris' },
};

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, StatusTone> = {
  active: { label: 'Activo', tone: 'tono-lima' },
  ended: { label: 'Finalizado', tone: 'tono-gris' },
  cancelled: { label: 'Cancelado', tone: 'tono-rojo' },
};

export const CHARGE_STATUS: Record<ChargeStatus, StatusTone> = {
  pending: { label: 'Pendiente', tone: 'tono-crema' },
  partial: { label: 'Parcial', tone: 'tono-azul' },
  paid: { label: 'Pagado', tone: 'tono-lima' },
  cancelled: { label: 'Cancelado', tone: 'tono-gris' },
};

export const REPORT_STATUS: Record<BillingReportStatus, StatusTone> = {
  pending: { label: 'Por confirmar', tone: 'tono-crema' },
  confirmed: { label: 'Confirmado', tone: 'tono-lima' },
  rejected: { label: 'Rechazado', tone: 'tono-rojo' },
};

export const money = (cents: number): string =>
  `Bs ${(cents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "150,50" or "150.50" → 15050 cents; null when it is not a valid amount
export function toCents(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const normalized = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
  if (!Number.isFinite(normalized) || normalized < 0) return null;
  return Math.round(normalized * 100);
}

const boliviaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' });

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const day = value.length > 10 ? boliviaDay.format(new Date(value)) : value.slice(0, 10);
  return day.split('-').reverse().join('/');
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  return new Intl.DateTimeFormat('es-BO', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const todayInBolivia = (): string => boliviaDay.format(new Date());

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTH_OPTIONS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function monthLabel(yyyyMm: string): string {
  const [year, month] = yyyyMm.split('-').map(Number);
  return `${MONTH_NAMES[(month || 1) - 1]} ${year}`;
}

// Months charged when an assignment is saved. Same rule as the API (monthsToCharge in billing-shared.ts).
export function monthsToCharge(startsOn: string, today: string, year?: { anio: number; estado: string }): number {
  const toIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const current = !year || year.estado === 'activa' ? toIndex(today) : Math.min(toIndex(today), year.anio * 12 + 11);
  return Math.max(current - toIndex(startsOn), 0) + 1;
}

export function monthOptionLabel(month: number): string {
  return MONTH_OPTIONS[month - 1] ?? String(month);
}

export function currentPeriod(): { year: number; month: number } {
  const [year, month] = todayInBolivia().split('-').map(Number);
  return { year, month };
}

export function periodLabel(concept: ChargeConcept, year: number | null, month: number | null): string {
  if (concept === 'deposit') return 'Depósito';
  if (!year || !month) return '—';
  return `${String(month).padStart(2, '0')}/${year}`;
}

export function lineLabels(line: ReceiptDetailLine): { serviceLabel: string; conceptLabel: string; period: string } {
  return {
    serviceLabel: line.serviceLabel ?? SERVICE_LABELS[line.service],
    conceptLabel: line.conceptLabel ?? CONCEPT_LABELS[line.concept],
    period: line.period ?? periodLabel(line.concept, line.periodYear, line.periodMonth),
  };
}

export function serviceListLabel(services: readonly BillingService[]): string {
  const labels = (['locker', 'transport'] as const).filter((service) => services.includes(service)).map((service) => SERVICE_LABELS[service]);
  return labels.length ? labels.join(' + ') : 'Sin servicios';
}

// Checkbox selection helper: always keeps the canonical order used by the API.
export function selectedServices(locker: boolean, transport: boolean): BillingService[] {
  return [...(locker ? (['locker'] as const) : []), ...(transport ? (['transport'] as const) : [])];
}

export function validatePaymentServices(services: readonly BillingService[]): string | null {
  return services.length ? null : 'Marca al menos un servicio: Bus o Casillero.';
}

export interface ReceiptGroup {
  service: BillingService;
  label: string;
  lines: Array<{ conceptLabel: string; period: string; amountCents: number }>;
  subtotalCents: number;
}

export function groupReceiptLines(lines: readonly ReceiptDetailLine[]): ReceiptGroup[] {
  const groups: ReceiptGroup[] = [];
  for (const line of lines) {
    const labels = lineLabels(line);
    let group = groups.find((item) => item.service === line.service);
    if (!group) {
      group = { service: line.service, label: labels.serviceLabel, lines: [], subtotalCents: 0 };
      groups.push(group);
    }
    group.lines.push({ conceptLabel: labels.conceptLabel, period: labels.period, amountCents: line.amountCents });
    group.subtotalCents += line.amountCents;
  }
  return groups;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

// Pure HTML of the printable receipt. It only contains locker and transport lines; pension data never enters here.
export function renderReceiptHtml(receipt: PaymentReceipt): string {
  const groups = groupReceiptLines(receipt.detail);
  const body = groups
    .map(
      (group) => `<tr class="grupo"><td colspan="3">${escapeHtml(group.label)} · ${money(group.subtotalCents)}</td></tr>${group.lines
        .map(
          (line) =>
            `<tr><td>${escapeHtml(line.conceptLabel)}</td><td>${escapeHtml(line.period)}</td><td class="monto">${money(line.amountCents)}</td></tr>`,
        )
        .join('')}`,
    )
    .join('');
  const services = serviceListLabel(receipt.detail.map((line) => line.service));
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Recibo N.º ${escapeHtml(receipt.receipt)}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #10102b; margin: 32px; }
  .recibo { position: relative; max-width: 600px; margin: 0 auto; border: 1px solid #d9d9e3; border-radius: 14px; padding: 28px; overflow: hidden; }
  header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; border-bottom: 2px solid #10102b; padding-bottom: 12px; }
  h1 { font-size: 18px; margin: 0; } h2 { font-size: 15px; margin: 0; text-align: right; white-space: nowrap; }
  small { color: #6b6b80; }
  .meta { display: grid; grid-template-columns: 130px 1fr; gap: 6px 12px; margin: 18px 0; font-size: 14px; }
  .meta dt { color: #6b6b80; } .meta dd { margin: 0; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  td { padding: 8px 0; border-bottom: 1px solid #ececf2; } .monto { text-align: right; white-space: nowrap; }
  .grupo td { padding-top: 14px; color: #6b7a1f; font-weight: 700; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; border-bottom: 0; }
  tfoot td { font-weight: 700; font-size: 16px; border-bottom: 0; padding-top: 14px; }
  .pie { margin-top: 28px; font-size: 12px; color: #6b6b80; display: flex; justify-content: space-between; gap: 12px; }
  .anulado { position: absolute; inset: 38% 0 auto; text-align: center; font-size: 58px; font-weight: 800; color: rgba(192, 57, 43, .22); transform: rotate(-18deg); pointer-events: none; letter-spacing: .08em; }
  .motivo { color: #c0392b; font-size: 13px; margin: 12px 0 0; }
  @media print { body { margin: 0; } .recibo { border: 0; } }
</style></head><body><div class="recibo">
  ${receipt.cancelled ? '<div class="anulado">ANULADO</div>' : ''}
  <header><div><h1>${escapeHtml(receipt.school.name)}</h1><small>Recibo interno de pago (no es factura)</small></div><h2>Recibo N.º ${escapeHtml(receipt.receipt)}</h2></header>
  <dl class="meta">
    <dt>Fecha</dt><dd>${formatDate(receipt.paidOn)}</dd>
    <dt>Estudiante</dt><dd>${escapeHtml(receipt.student.name)}${receipt.student.ci ? ` · CI ${escapeHtml(receipt.student.ci)}` : ''}</dd>
    <dt>Curso</dt><dd>${escapeHtml(receipt.student.course)}</dd>
    <dt>Servicios</dt><dd>${escapeHtml(services)}</dd>
    <dt>Forma de pago</dt><dd>${escapeHtml(receipt.methodLabel)}</dd>
    ${receipt.note ? `<dt>Nota</dt><dd>${escapeHtml(receipt.note)}</dd>` : ''}
  </dl>
  <table><tbody>${body}</tbody><tfoot><tr><td>Total</td><td></td><td class="monto">${money(receipt.amountCents)}</td></tr></tfoot></table>
  ${receipt.cancelled ? `<p class="motivo">Anulado${receipt.cancelledByName ? ` por ${escapeHtml(receipt.cancelledByName)}` : ''}: ${escapeHtml(receipt.cancellationReason ?? '')}</p>` : ''}
  <div class="pie"><span>${receipt.registeredByName ? `Registrado por ${escapeHtml(receipt.registeredByName)}` : ''}</span><span>Emitido con Aulix</span></div>
</div><script>window.onload = () => window.print();</script></body></html>`;
}

// Opens the receipt window during the click so the browser does not block it as a pop-up.
export function receiptWindow(): Window | null {
  return window.open('', '_blank', 'width=720,height=900');
}

export function printReceiptHtml(receipt: PaymentReceipt, popup: Window | null = receiptWindow()): void {
  if (!popup) return;
  popup.document.write(renderReceiptHtml(receipt));
  popup.document.close();
}

export function printReceipt(receipt: PaymentReceipt): void {
  printReceiptHtml(receipt);
}

export function exportCsv(filename: string, headers: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]): void {
  const escapeCell = (value: string | number | null | undefined): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const content = [headers, ...rows].map((row) => row.map(escapeCell).join(';')).join('\r\n');
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function amountForInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
