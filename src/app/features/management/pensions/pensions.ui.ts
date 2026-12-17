import type { PensionPaymentMethod } from '../../../services/pension-config.service';
import type { EstadoCuota, Recibo } from '../../../services/pensions.service';

// Shared helpers of the pension screens (direction, secretary and parent)

export const bs = (cents: number): string =>
  `Bs ${(cents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "150,50" or "150.50" → 15050 cents; null when it is not a valid amount
export function aCentavos(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined || texto === '') return null;
  const numero = typeof texto === 'number' ? texto : Number(String(texto).replace(',', '.'));
  if (!Number.isFinite(numero) || numero < 0) return null;
  return Math.round(numero * 100);
}

const diaBolivia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' });

// "2026-03-10" or a timestamp (shown on its Bolivian calendar day) → "10/03/2026"
export const fecha = (iso: string): string => (iso.length > 10 ? diaBolivia.format(new Date(iso)) : iso).slice(0, 10).split('-').reverse().join('/');

export const hoyEnBolivia = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export const FORMA_PAGO: Record<PensionPaymentMethod, string> = { efectivo: 'Efectivo', qr: 'QR', transferencia: 'Transferencia' };

export const ESTADO_CUOTA: Record<EstadoCuota, { label: string; tono: string }> = {
  pagada: { label: 'Pagada', tono: 'tono-lima' },
  parcial: { label: 'Parcial', tono: 'tono-azul' },
  vencida: { label: 'Vencida', tono: 'tono-rojo' },
  por_vencer: { label: 'Por vencer', tono: 'tono-crema' },
  cancelada: { label: 'Cancelada', tono: '' },
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = (yyyyMm: string): string => {
  const [anio, mes] = yyyyMm.split('-').map(Number);
  return `${MESES[mes - 1]} ${anio}`;
};

export const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// A window for the receipt, opened right on the click so the browser does not block it
export const ventanaRecibo = (): Window | null => window.open('', '_blank', 'width=720,height=900');

// Writes the receipt ready to print or save as PDF (the browser's "Guardar como PDF")
export function imprimirRecibo(r: Recibo, ventana: Window | null = ventanaRecibo()): void {
  if (!ventana) return;
  const filas = r.detalle.map((d) => `<tr><td>${escapar(d.concepto)}</td><td class="monto">${bs(d.montoCents)}</td></tr>`).join('');
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Recibo N.º ${r.recibo}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #10102b; margin: 32px; }
  .recibo { max-width: 560px; margin: 0 auto; border: 1px solid #d9d9e3; border-radius: 14px; padding: 28px; position: relative; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #10102b; padding-bottom: 12px; }
  h1 { font-size: 18px; margin: 0; } h2 { font-size: 15px; margin: 0; text-align: right; }
  .meta { display: grid; grid-template-columns: 120px 1fr; gap: 6px 12px; margin: 18px 0; font-size: 14px; }
  .meta dt { color: #6b6b80; } .meta dd { margin: 0; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  td { padding: 8px 0; border-bottom: 1px solid #ececf2; } .monto { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: 700; font-size: 16px; border-bottom: 0; padding-top: 12px; }
  .pie { margin-top: 28px; font-size: 12px; color: #6b6b80; display: flex; justify-content: space-between; }
  .anulado { position: absolute; inset: 40% 0 auto; text-align: center; font-size: 56px; font-weight: 800; color: rgba(192, 57, 43, 0.25); transform: rotate(-18deg); }
  .motivo { color: #c0392b; font-size: 13px; }
  @media print { body { margin: 0; } .recibo { border: 0; } }
</style></head><body><div class="recibo">
  ${r.anulado ? '<div class="anulado">ANULADO</div>' : ''}
  <header><div><h1>${escapar(r.colegio)}</h1><small>Recibo interno de pago (no es factura)</small></div><h2>Recibo N.º ${r.recibo}</h2></header>
  <dl class="meta">
    <dt>Fecha</dt><dd>${fecha(r.fecha)}</dd>
    <dt>Estudiante</dt><dd>${escapar(r.estudiante)}${r.ci ? ` · CI ${escapar(r.ci)}` : ''}</dd>
    <dt>Curso</dt><dd>${escapar(r.curso)}</dd>
    <dt>Forma de pago</dt><dd>${FORMA_PAGO[r.forma]}</dd>
    ${r.nota ? `<dt>Nota</dt><dd>${escapar(r.nota)}</dd>` : ''}
  </dl>
  <table><tbody>${filas}</tbody><tfoot><tr><td>Total</td><td class="monto">${bs(r.montoCents)}</td></tr></tfoot></table>
  ${r.anulado ? `<p class="motivo">Anulado${r.anuladoPor ? ` por ${escapar(r.anuladoPor)}` : ''}: ${escapar(r.motivoAnulacion ?? '')}</p>` : ''}
  <div class="pie"><span>${r.registradoPor ? `Registrado por ${escapar(r.registradoPor)}` : ''}</span><span>Emitido con Aulix</span></div>
</div><script>window.onload = () => window.print();</script></body></html>`);
  ventana.document.close();
}
