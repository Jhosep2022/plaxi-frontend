import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { SessionService } from '../../core/auth/session.service';
import { DEFAULT_GRADING_SCALE } from '../../core/models/space.model';
import { BillingService, toServicesParam } from './billing.service';
import { selectedServices } from './billing.ui';

describe('BillingService', () => {
  let billing: BillingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const session = TestBed.inject(SessionService);
    session.activeSpace.set({
      id: 1,
      slug: 'colegio-prueba',
      nombre: 'Colegio de prueba',
      tipo: 'colegio',
      tipoGestion: 'privado',
      escala: DEFAULT_GRADING_SCALE,
    });
    billing = TestBed.inject(BillingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends canonical services=locker,transport, locker and transport queries', () => {
    const base = `${environment.API_URL}/espacios/colegio-prueba/billing`;
    const cases: Array<[boolean, boolean, string | undefined]> = [
      [true, true, 'locker,transport'],
      [true, false, 'locker'],
      [false, true, 'transport'],
      [false, false, undefined],
    ];
    for (const [locker, transport, expected] of cases) {
      const services = selectedServices(locker, transport);
      expect(toServicesParam(services) || undefined).toBe(expected);
      billing
        .transactions({
          schoolYearId: 7,
          services,
          from: '2026-05-01',
          to: '2026-05-31',
          status: 'all',
          type: 'payments',
          q: 'Luis',
        })
        .subscribe();
      const request = http.expectOne(
        (candidate) =>
          candidate.url === `${base}/reports/transactions` &&
          (candidate.params.get('services') ?? undefined) === expected &&
          candidate.params.get('schoolYearId') === '7' &&
          candidate.params.get('status') === 'all' &&
          candidate.params.get('type') === 'payments' &&
          candidate.params.get('from') === '2026-05-01' &&
          candidate.params.get('to') === '2026-05-31' &&
          candidate.params.get('q') === 'Luis',
      );
      expect(request.request.method).toBe('GET');
      if (expected === undefined) expect(request.request.params.has('services')).toBe(false);
      request.flush({});
    }
  });

  it('sends the service subset and minimum months to the debtors report', () => {
    const base = `${environment.API_URL}/espacios/colegio-prueba/billing`;
    billing.debtors({ schoolYearId: 7, services: selectedServices(true, true), minMonths: 2 }).subscribe();
    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${base}/reports/debtors` &&
        candidate.params.get('schoolYearId') === '7' &&
        candidate.params.get('services') === 'locker,transport' &&
        candidate.params.get('minMonths') === '2',
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('services')).toBe('locker,transport');
    expect(request.request.params.get('minMonths')).toBe('2');
    request.flush([]);
  });

  it('sends filters when listing payments and cash date', () => {
    const base = `${environment.API_URL}/espacios/colegio-prueba/billing`;
    billing
      .payments({
        schoolYearId: 7,
        service: 'locker',
        status: 'all',
        method: 'cash',
        from: '2026-05-01',
        to: '2026-05-31',
        q: 'Luis',
      })
      .subscribe();
    const payments = http.expectOne((candidate) => candidate.url === `${base}/payments`);
    expect(payments.request.params.get('schoolYearId')).toBe('7');
    expect(payments.request.params.get('service')).toBe('locker');
    expect(payments.request.params.get('status')).toBe('all');
    expect(payments.request.params.get('method')).toBe('cash');
    expect(payments.request.params.get('from')).toBe('2026-05-01');
    expect(payments.request.params.get('to')).toBe('2026-05-31');
    expect(payments.request.params.get('q')).toBe('Luis');
    payments.flush([]);

    billing.cash('2026-05-12').subscribe();
    const cash = http.expectOne((candidate) => candidate.url === `${base}/cash` && candidate.params.get('date') === '2026-05-12');
    cash.flush({});
  });
});
