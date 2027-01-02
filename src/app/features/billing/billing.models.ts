export type BillingService = 'locker' | 'transport';
export type BillingPaymentMethod = 'cash' | 'qr' | 'transfer';
export type BillingReportMethod = 'qr' | 'transfer';
export type LockerStatus = 'available' | 'assigned' | 'maintenance' | 'retired';
export type SubscriptionStatus = 'active' | 'ended' | 'cancelled';
export type ChargeConcept = 'monthly' | 'deposit';
export type ChargeStatus = 'pending' | 'partial' | 'paid' | 'cancelled';
export type BillingReportStatus = 'pending' | 'confirmed' | 'rejected';

export interface BillingSettings {
  id?: number;
  spaceId: number;
  schoolYearId: number;
  lockersEnabled: boolean;
  transportEnabled: boolean;
  dueDay: number;
  receiptPrefix: string;
  configured: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BillingSettingsInput {
  lockersEnabled: boolean;
  transportEnabled: boolean;
  dueDay: number;
  receiptPrefix: string;
}

export interface Locker {
  id: number;
  spaceId?: number;
  code: string;
  location: string;
  monthlyFeeCents: number;
  depositCents: number;
  status: LockerStatus;
  notes: string;
  studentId?: number | null;
  studentName?: string | null;
  course?: string | null;
  schoolYearId?: number | null;
  endsOn?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LockerInput {
  code: string;
  location?: string;
  monthlyFeeCents: number;
  depositCents?: number;
  notes?: string;
}

export interface LockerSummary {
  schoolYearId: number;
  total: number;
  available: number;
  assigned: number;
  maintenance: number;
  retired: number;
}

export interface TransportStop {
  id: number;
  spaceId?: number;
  routeId: number;
  name: string;
  pickupTime: string | null;
  sortOrder: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TransportStopInput {
  name: string;
  pickupTime?: string;
  sortOrder?: number;
  active?: boolean;
}

export interface TransportRoute {
  id: number;
  spaceId?: number;
  schoolYearId: number;
  name: string;
  monthlyFeeCents: number;
  capacity: number;
  notes: string;
  active: boolean;
  stops: TransportStop[];
  activeSubscriptions: number;
  availableCapacity: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface TransportRouteInput {
  name: string;
  monthlyFeeCents: number;
  capacity?: number;
  notes?: string;
}

export interface TransportRouteUpdateInput extends TransportRouteInput {
  active?: boolean;
}

export interface TransportSummary {
  schoolYearId: number;
  routes: number;
  totalRoutes: number;
  stops: number;
  activeSubscriptions: number;
  capacity: number | null;
}

export interface BillingStudent {
  studentId: number;
  name: string;
  ci: string;
  course: string;
  enrollmentStatus: 'activo' | 'retirado';
  retiredAt: string | null;
  locker: {
    subscriptionId: number;
    code: string;
    location: string;
    monthlyAmountCents: number;
    startsOn: string;
    endsOn: string | null;
  } | null;
  transport: {
    subscriptionId: number;
    routeId: number;
    routeName: string;
    stopId: number | null;
    stopName: string | null;
    monthlyAmountCents: number;
    startsOn: string;
    endsOn: string | null;
  } | null;
}

export interface ServiceSubscription {
  id: number;
  schoolYearId: number;
  studentId?: number;
  studentName?: string;
  studentCi?: string;
  course?: string;
  enrollmentStatus?: 'activo' | 'retirado';
  service: BillingService;
  lockerUnitId: number | null;
  lockerCode: string | null;
  lockerLocation?: string | null;
  transportRouteId: number | null;
  transportStopId?: number | null;
  routeName: string | null;
  stopName: string | null;
  startsOn: string;
  endsOn: string | null;
  status: SubscriptionStatus;
  monthlyAmountCents: number;
  depositAmountCents: number;
  depositCharged: boolean;
  notes: string;
  createdByName?: string;
  createdAt?: string;
  endedByName?: string;
  endedAt?: string | null;
  endReason?: string | null;
}

export interface CreateSubscriptionInput {
  schoolYearId: number;
  studentId: number;
  service: BillingService;
  lockerUnitId?: number;
  transportRouteId?: number;
  transportStopId?: number;
  startsOn: string;
  notes?: string;
}

export interface EndSubscriptionInput {
  endsOn: string;
  reason: string;
}

export interface BillingCharge {
  id: number;
  schoolYearId?: number;
  subscriptionId: number;
  studentId?: number;
  studentName?: string;
  studentCi?: string;
  course?: string | null;
  service: BillingService;
  concept: ChargeConcept;
  periodYear: number | null;
  periodMonth: number | null;
  period: string;
  dueDate: string;
  amountCents: number;
  paidCents: number;
  balanceCents: number;
  status: ChargeStatus;
  overdue?: boolean;
  cancellationReason: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateChargesInput {
  schoolYearId: number;
  periodYear: number;
  periodMonth: number;
}

export interface GenerateChargesResult {
  schoolYearId: number;
  periodYear: number;
  periodMonth: number;
  created: number;
  existing: number;
  total: number;
}

export interface ReceiptDetailLine {
  chargeId: number;
  service: BillingService;
  concept: ChargeConcept;
  periodYear: number | null;
  periodMonth: number | null;
  amountCents: number;
  serviceLabel?: string;
  conceptLabel?: string;
  period?: string;
}

export interface BillingPayment {
  id: number;
  schoolYearId?: number;
  studentId?: number;
  studentName?: string;
  studentCi?: string;
  course?: string | null;
  receiptPrefix?: string;
  receiptNumber?: number;
  receipt: string;
  amountCents: number;
  method: BillingPaymentMethod;
  methodLabel: string;
  paidOn: string;
  note: string;
  fileId: number | null;
  detail: ReceiptDetailLine[];
  services: BillingService[];
  cancelled: boolean;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledByName: string;
  registeredByName: string;
  createdAt?: string;
  student?: { id: number; name: string; ci: string; course: string };
  school?: { name: string };
}

export interface PaymentReceipt extends BillingPayment {
  student: { id: number; name: string; ci: string; course: string };
  school: { name: string };
}

export interface CreatePaymentInput {
  schoolYearId: number;
  studentId: number;
  amountCents: number;
  method: BillingPaymentMethod;
  paidOn: string;
  services: BillingService[];
  note?: string;
  fileId?: number;
}

export interface CancelPaymentResult {
  id: number;
  receipt: string;
  cancelled: boolean;
  cancelledCharges: number;
}

export interface StudentAccountPayment extends BillingPayment {
  receiptPrefix: string;
  receiptNumber: number;
}

export interface StudentAccountReport {
  id: number;
  amountCents: number;
  method: BillingReportMethod;
  methodLabel: string;
  paidOn: string;
  note: string;
  fileId: number | null;
  status: BillingReportStatus;
  response: string | null;
  respondedByName: string;
  paymentId: number | null;
  receipt: string | null;
  createdAt: string;
}

export interface StudentAccount {
  schoolYearId: number;
  student: {
    id: number;
    name: string;
    ci: string;
    course: string;
    status: 'activo' | 'retirado';
    retiredAt: string | null;
  };
  subscriptions: ServiceSubscription[];
  charges: BillingCharge[];
  payments: StudentAccountPayment[];
  reports: StudentAccountReport[];
  totals: {
    totalCents: number;
    paidCents: number;
    balanceCents: number;
    overdueCents: number;
    pendingCount: number;
    activeServices: BillingService[];
  };
  paymentInstructions: PaymentInstructions;
}

export interface PaymentInstructions {
  qr: string;
  transfer: string;
}

export interface BillingSummary {
  schoolYearId: number;
  month: string;
  collectedThisMonthCents: number;
  pendingBalanceCents: number;
  overdueBalanceCents: number;
  lockers: LockerSummary;
  transport: {
    students: number;
    activeRoutes: number;
    totalRoutes: number;
    capacity: number;
  };
  pendingReports: number;
  services: {
    lockersEnabled: boolean;
    transportEnabled: boolean;
  };
}

export interface PendingReport {
  id: number;
  schoolYearId?: number;
  studentId: number;
  studentName: string;
  studentCi?: string;
  course?: string | null;
  amountCents: number;
  method: BillingReportMethod;
  methodLabel: string;
  paidOn: string;
  note: string;
  fileId: number | null;
  status: BillingReportStatus;
  response: string | null;
  paymentId: number | null;
  receipt: string | null;
  reportedByName?: string;
  respondedByName?: string;
  createdAt?: string;
}

export interface TransactionRow {
  type: 'charge' | 'payment';
  id: number;
  date: string;
  studentId: number;
  studentName: string;
  studentCi: string;
  course: string | null;
  services: BillingService[];
  amountCents: number;
  status: string;
  statusLabel: string;
  description: string;
  createdAt?: string;
  paidCents?: number;
  balanceCents?: number;
  concept?: ChargeConcept;
  period?: string;
  cancellationReason?: string | null;
  receipt?: string;
  method?: BillingPaymentMethod;
  methodLabel?: string;
  detail?: ReceiptDetailLine[];
  cancelled?: boolean;
}

export interface TransactionsReport {
  schoolYearId: number;
  services: BillingService[];
  from: string | null;
  to: string | null;
  rows: TransactionRow[];
  totals: {
    chargesCents: number;
    paymentsCents: number;
    chargesCount: number;
    paymentsCount: number;
  };
}

export interface Debtor {
  studentId: number;
  studentName: string;
  studentCi: string;
  course: string | null;
  balanceCents: number;
  overdueBalanceCents: number;
  monthsOverdue: number;
  services: BillingService[];
  charges: number;
}

export interface OccupancyRoute {
  id: number;
  name: string;
  active: boolean;
  monthlyFeeCents: number;
  capacity: number;
  activeSubscriptions: number;
  availableCapacity: number | null;
  occupancyPercent: number | null;
  stops: number;
}

export interface OccupancyReport {
  schoolYearId: number;
  lockers: LockerSummary;
  routes: OccupancyRoute[];
  transport: {
    activeSubscriptions: number;
    capacity: number;
    unlimitedRoutes: number;
  };
}

export interface CashReport {
  date: string;
  totalCents: number;
  byMethod: { cash: number; qr: number; transfer: number };
  byService: { locker: number; transport: number };
  count: number;
  payments: BillingPayment[];
}

export interface ParentOverview {
  schoolYearId: number | null;
  children: StudentAccount[];
  paymentInstructions: PaymentInstructions;
}

export interface CreateReportInput {
  studentId: number;
  amountCents: number;
  method: BillingReportMethod;
  paidOn: string;
  note?: string;
  fileId: number;
}

export interface BillingListQuery {
  schoolYearId: number;
  q?: string;
  status?: string;
  service?: BillingService;
  method?: BillingPaymentMethod;
  from?: string;
  to?: string;
  active?: boolean;
  minMonths?: number;
  periodYear?: number;
  periodMonth?: number;
  studentId?: number;
}

export interface TransactionFilters {
  schoolYearId: number;
  services?: BillingService[];
  from?: string;
  to?: string;
  status?: string;
  q?: string;
  type?: 'charges' | 'payments';
}

export interface DebtorFilters {
  schoolYearId: number;
  services?: BillingService[];
  minMonths?: number;
}
