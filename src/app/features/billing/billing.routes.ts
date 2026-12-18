import { Routes } from '@angular/router';
import { billingEnabledGuard, notSecretaryGuard } from '../../core/guards/session.guards';

// /:espacio/direccion/billing/... y /:espacio/secretaria/billing/...
// Cobros is only enabled for private/agreement schools; the guard redirects everyone else.
export default [
  { path: '', pathMatch: 'full', title: 'Cobros', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-summary.component').then((m) => m.BillingSummaryComponent) },
  { path: 'students', title: 'Alumnos y servicios', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-students.component').then((m) => m.BillingStudentsComponent) },
  { path: 'charges', title: 'Cuentas por cobrar', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-charges.component').then((m) => m.BillingChargesComponent) },
  { path: 'payments/receipt/:paymentId', title: 'Recibo de cobro', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-receipt.component').then((m) => m.BillingReceiptComponent) },
  { path: 'payments', title: 'Pagos y recibos', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-payments.component').then((m) => m.BillingPaymentsComponent) },
  { path: 'lockers', title: 'Casilleros', canActivate: [billingEnabledGuard], loadComponent: () => import('./lockers.component').then((m) => m.LockersComponent) },
  { path: 'transport', title: 'Transporte escolar', canActivate: [billingEnabledGuard], loadComponent: () => import('./transport.component').then((m) => m.TransportComponent) },
  { path: 'settings', title: 'Ajustes de cobros', canActivate: [billingEnabledGuard, notSecretaryGuard], loadComponent: () => import('./billing-settings.component').then((m) => m.BillingSettingsComponent) },
  { path: 'reports', title: 'Reportes de cobros', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-reports.component').then((m) => m.BillingReportsComponent) },
  { path: 'cash', title: 'Caja', canActivate: [billingEnabledGuard], loadComponent: () => import('./billing-cash.component').then((m) => m.BillingCashComponent) },
] satisfies Routes;
