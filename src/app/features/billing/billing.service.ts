import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { type Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SessionService } from '../../core/auth/session.service';
import type { Gestion } from '../../core/models/academics.model';
import { AcademicsService } from '../../services/academics.service';
import type {
  BillingCharge,
  BillingListQuery,
  BillingPayment,
  BillingService as BillingServiceKind,
  BillingSettings,
  BillingSettingsInput,
  BillingStudent,
  BillingSummary,
  CancelPaymentResult,
  CashReport,
  CreatePaymentInput,
  CreateReportInput,
  CreateSubscriptionInput,
  Debtor,
  DebtorFilters,
  EndSubscriptionInput,
  GenerateChargesInput,
  GenerateChargesResult,
  Locker,
  LockerInput,
  LockerStatus,
  LockerSummary,
  OccupancyReport,
  ParentOverview,
  PaymentReceipt,
  PendingReport,
  ServiceSubscription,
  StudentAccount,
  TransactionsReport,
  TransactionFilters,
  TransportRoute,
  TransportRouteInput,
  TransportRouteUpdateInput,
  TransportStop,
  TransportStopInput,
  TransportSummary,
} from './billing.models';

type ParamValue = string | number | boolean | null | undefined;

function buildParams(values: Record<string, ParamValue>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue;
    params = params.set(key, String(value));
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  private get url(): string {
    return `${environment.API_URL}/espacios/${encodeURIComponent(this.session.activeSpace()!.slug)}/billing`;
  }

  // ---------- Settings ----------
  settings(schoolYearId: number) {
    return this.http.get<BillingSettings>(`${this.url}/settings/${schoolYearId}`);
  }

  saveSettings(schoolYearId: number, input: BillingSettingsInput) {
    return this.http.put<BillingSettings>(`${this.url}/settings/${schoolYearId}`, input);
  }

  // ---------- Lockers ----------
  lockers(query: { status?: LockerStatus | ''; q?: string; schoolYearId?: number } = {}) {
    return this.http.get<Locker[]>(`${this.url}/lockers`, {
      params: buildParams({ status: query.status || undefined, q: query.q, schoolYearId: query.schoolYearId }),
    });
  }

  lockerSummary(schoolYearId: number) {
    return this.http.get<LockerSummary>(`${this.url}/lockers/summary`, { params: buildParams({ schoolYearId }) });
  }

  createLocker(input: LockerInput) {
    return this.http.post<Locker>(`${this.url}/lockers`, input);
  }

  updateLocker(id: number, input: LockerInput) {
    return this.http.put<Locker>(`${this.url}/lockers/${id}`, input);
  }

  setLockerStatus(id: number, status: Exclude<LockerStatus, 'assigned'>) {
    return this.http.post<Locker>(`${this.url}/lockers/${id}/status`, { status });
  }

  // ---------- Transport ----------
  transportRoutes(schoolYearId: number, active?: boolean) {
    return this.http.get<TransportRoute[]>(`${this.url}/transport/routes`, {
      params: buildParams({ schoolYearId, active }),
    });
  }

  transportSummary(schoolYearId: number) {
    return this.http.get<TransportSummary>(`${this.url}/transport/summary`, { params: buildParams({ schoolYearId }) });
  }

  createRoute(input: TransportRouteInput & { schoolYearId: number }) {
    return this.http.post<TransportRoute>(`${this.url}/transport/routes`, input);
  }

  updateRoute(id: number, input: TransportRouteUpdateInput) {
    return this.http.put<TransportRoute>(`${this.url}/transport/routes/${id}`, input);
  }

  stops(routeId: number) {
    return this.http.get<TransportStop[]>(`${this.url}/transport/routes/${routeId}/stops`);
  }

  createStop(routeId: number, input: TransportStopInput) {
    return this.http.post<TransportStop>(`${this.url}/transport/routes/${routeId}/stops`, input);
  }

  updateStop(stopId: number, input: TransportStopInput) {
    return this.http.put<TransportStop>(`${this.url}/transport/stops/${stopId}`, input);
  }

  // ---------- Students and subscriptions ----------
  students(query: BillingListQuery) {
    return this.http.get<BillingStudent[]>(`${this.url}/students`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        service: query.service,
        status: query.status,
        q: query.q,
      }),
    });
  }

  subscriptions(query: BillingListQuery) {
    return this.http.get<ServiceSubscription[]>(`${this.url}/subscriptions`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        service: query.service,
        status: query.status,
        q: query.q,
      }),
    });
  }

  account(studentId: number, schoolYearId: number) {
    return this.http.get<StudentAccount>(`${this.url}/students/${studentId}/account`, {
      params: buildParams({ schoolYearId }),
    });
  }

  createSubscription(input: CreateSubscriptionInput) {
    return this.http.post<ServiceSubscription & { charges: BillingCharge[] }>(`${this.url}/subscriptions`, input);
  }

  endSubscription(id: number, input: EndSubscriptionInput) {
    return this.http.post<ServiceSubscription & { cancelledCharges: number }>(`${this.url}/subscriptions/${id}/end`, input);
  }

  cancelSubscription(id: number, reason: string) {
    return this.http.post<ServiceSubscription>(`${this.url}/subscriptions/${id}/cancel`, { reason });
  }

  // ---------- Charges ----------
  charges(query: BillingListQuery) {
    return this.http.get<BillingCharge[]>(`${this.url}/charges`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        studentId: query.studentId,
        service: query.service,
        status: query.status === 'all' ? undefined : query.status,
        from: query.from,
        to: query.to,
        q: query.q,
      }),
    });
  }

  generateCharges(input: GenerateChargesInput) {
    return this.http.post<GenerateChargesResult>(`${this.url}/charges/generate`, input);
  }

  cancelCharge(id: number, reason: string) {
    return this.http.post<BillingCharge>(`${this.url}/charges/${id}/cancel`, { reason });
  }

  // ---------- Payments and receipts ----------
  payments(query: BillingListQuery) {
    return this.http.get<BillingPayment[]>(`${this.url}/payments`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        studentId: query.studentId,
        service: query.service,
        method: query.method,
        status: query.status === 'all' ? 'all' : query.status,
        from: query.from,
        to: query.to,
        q: query.q,
      }),
    });
  }

  createPayment(input: CreatePaymentInput) {
    return this.http.post<BillingPayment>(`${this.url}/payments`, input);
  }

  cancelPayment(id: number, reason: string) {
    return this.http.post<CancelPaymentResult>(`${this.url}/payments/${id}/cancel`, { reason });
  }

  receipt(id: number) {
    return this.http.get<PaymentReceipt>(`${this.url}/payments/${id}/receipt`);
  }

  // ---------- Reports and cash ----------
  summary(schoolYearId: number) {
    return this.http.get<BillingSummary>(`${this.url}/summary`, { params: buildParams({ schoolYearId }) });
  }

  pendingReports(schoolYearId: number, status: 'pending' | 'all' = 'pending') {
    return this.http.get<PendingReport[]>(`${this.url}/reports/pending`, {
      params: buildParams({ schoolYearId, status }),
    });
  }

  answerReport(id: number, accept: boolean, response?: string) {
    return this.http.post<PendingReport>(`${this.url}/reports/${id}/answer`, {
      accept,
      ...(response?.trim() ? { response: response.trim() } : {}),
    });
  }

  transactions(query: TransactionFilters) {
    return this.http.get<TransactionsReport>(`${this.url}/reports/transactions`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        services: query.services?.join(','),
        from: query.from,
        to: query.to,
        status: query.status,
        q: query.q,
        type: query.type,
      }),
    });
  }

  debtors(query: DebtorFilters) {
    return this.http.get<Debtor[]>(`${this.url}/reports/debtors`, {
      params: buildParams({
        schoolYearId: query.schoolYearId,
        services: query.services?.join(','),
        minMonths: query.minMonths,
      }),
    });
  }

  occupancy(schoolYearId: number) {
    return this.http.get<OccupancyReport>(`${this.url}/reports/occupancy`, {
      params: buildParams({ schoolYearId }),
    });
  }

  cash(date: string) {
    return this.http.get<CashReport>(`${this.url}/cash`, { params: buildParams({ date }) });
  }

  // ---------- Parent portal ----------
  parentOverview() {
    return this.http.get<ParentOverview>(`${this.url}/parent`);
  }

  parentReports(studentId?: number) {
    return this.http.get<PendingReport[]>(`${this.url}/parent/reports`, {
      params: buildParams({ studentId }),
    });
  }

  createParentReport(input: CreateReportInput) {
    return this.http.post<PendingReport>(`${this.url}/parent/reports`, input);
  }
}

// Shared current-year selection for every management screen of the billing feature.
@Injectable({ providedIn: 'root' })
export class BillingYearStore {
  private readonly academics = inject(AcademicsService);
  private readonly session = inject(SessionService);

  readonly resource = rxResource({
    stream: (): Observable<Gestion[]> => {
      const spaceId = this.session.activeSpace()?.id;
      return spaceId ? this.academics.getAcademicYears(spaceId) : of([]);
    },
  });

  readonly years = computed<Gestion[]>(() => (this.resource.hasValue() ? (this.resource.value() ?? []) : []));
  readonly selectedId = signal<number | null>(null);
  readonly yearId = computed<number>(() => {
    const years = this.years();
    const selected = this.selectedId();
    if (selected !== null && years.some((year) => year.id === selected)) return selected;
    return years.find((year) => year.estado === 'activa')?.id ?? years[0]?.id ?? 0;
  });

  select(id: number): void {
    this.selectedId.set(id);
  }

  reload(): void {
    this.resource.reload();
  }
}

export function toServicesParam(services: readonly BillingServiceKind[]): string {
  return services.join(',');
}
