import type { PaymentReceipt } from './billing.models';
import {
  groupReceiptLines,
  monthsToCharge,
  renderReceiptHtml,
  selectedServices,
  serviceListLabel,
  toCents,
  validatePaymentServices,
} from './billing.ui';

function receipt(overrides: Partial<PaymentReceipt> = {}): PaymentReceipt {
  return {
    id: 10,
    receipt: 'S-000001',
    amountCents: 50000,
    method: 'cash',
    methodLabel: 'Efectivo',
    paidOn: '2026-05-10',
    note: '',
    fileId: null,
    detail: [
      {
        chargeId: 1,
        service: 'locker',
        concept: 'deposit',
        periodYear: null,
        periodMonth: null,
        amountCents: 15000,
        serviceLabel: 'Casillero',
        conceptLabel: 'Depósito',
        period: 'Depósito',
      },
      {
        chargeId: 2,
        service: 'transport',
        concept: 'monthly',
        periodYear: 2026,
        periodMonth: 5,
        amountCents: 35000,
        serviceLabel: 'Bus',
        conceptLabel: 'Mensualidad',
        period: '05/2026',
      },
    ],
    services: ['locker', 'transport'],
    cancelled: false,
    cancellationReason: null,
    cancelledAt: null,
    cancelledByName: '',
    registeredByName: 'Ana Pérez',
    student: { id: 1, name: 'Luis Quispe', ci: '12345678', course: '5to de secundaria' },
    school: { name: 'Colegio de prueba' },
    ...overrides,
  };
}

describe('billing selection and amounts', () => {
  it('keeps the canonical locker, transport order for service checkboxes', () => {
    expect(selectedServices(true, true)).toEqual(['locker', 'transport']);
    expect(selectedServices(false, true)).toEqual(['transport']);
    expect(selectedServices(true, false)).toEqual(['locker']);
    expect(selectedServices(false, false)).toEqual([]);
  });

  it('requires at least one service in a payment', () => {
    expect(validatePaymentServices([])).toBe('Marca al menos un servicio: Bus o Casillero.');
    expect(validatePaymentServices(['locker'])).toBeNull();
    expect(validatePaymentServices(['locker', 'transport'])).toBeNull();
  });

  it('parses decimal amounts and labels only locker and bus services', () => {
    expect(toCents('150.50')).toBe(15050);
    expect(toCents('150,50')).toBe(15050);
    expect(toCents('')).toBeNull();
    expect(serviceListLabel([])).toBe('Sin servicios');
    expect(serviceListLabel(['transport', 'locker'])).toBe('Casillero + Bus');
  });
});

describe('receipt html', () => {
  it('groups locker and bus lines for an active receipt without any pension data', () => {
    const active = receipt();
    const groups = groupReceiptLines(active.detail);
    expect(groups.map((group) => group.label)).toEqual(['Casillero', 'Bus']);
    expect(groups.map((group) => group.subtotalCents)).toEqual([15000, 35000]);

    const html = renderReceiptHtml(active);
    expect(html).toContain('Recibo N.º S-000001');
    expect(html).toContain('Colegio de prueba');
    expect(html).toContain('Luis Quispe');
    expect(html).toContain('Casillero');
    expect(html).toContain('Bus');
    expect(html).toContain('Depósito');
    expect(html).toContain('Mensualidad');
    expect(html).toContain('05/2026');
    expect(html).toContain('Efectivo');
    expect(html).not.toContain('ANULADO');
    expect(html.toLowerCase()).not.toContain('pensión');
    expect(html.toLowerCase()).not.toContain('pension');
  });

  it('marks a cancelled receipt as ANULADO with its reason and still shows no pension data', () => {
    const html = renderReceiptHtml(
      receipt({
        cancelled: true,
        cancellationReason: 'Pago duplicado',
        cancelledByName: 'Ana Pérez',
        cancelledAt: '2026-05-11T15:00:00.000Z',
      }),
    );
    expect(html).toContain('<div class="anulado">ANULADO</div>');
    expect(html).toContain('Anulado por Ana Pérez: Pago duplicado');
    expect(html).not.toContain('Pensión');
    expect(html.toLowerCase()).not.toContain('pension');
  });
});

describe('months charged by an assignment', () => {
  it('counts from a backdated start to today, like the API', () => {
    const active = { anio: 2026, estado: 'activa' };
    expect(monthsToCharge('2026-11-20', '2027-01-02', active)).toBe(3);
    expect(monthsToCharge('2026-11-20', '2027-03-02', { anio: 2026, estado: 'cerrada' })).toBe(2);
    expect(monthsToCharge('2027-03-01', '2027-01-02', active)).toBe(1);
  });
});
