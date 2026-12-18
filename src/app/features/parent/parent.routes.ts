import { Routes } from '@angular/router';
import { billingEnabledGuard, pensionsEnabledGuard } from '../../core/guards/session.guards';

// /:espacio/padre/... (padre o tutor legal, en colegios)
export default [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  { path: 'inicio', title: 'Resumen', loadComponent: () => import('../overview/overview.component').then((m) => m.OverviewComponent) },
  { path: 'hijos', title: 'Mis hijos', loadComponent: () => import('./my-children.component').then((m) => m.MyChildrenComponent) },
  { path: 'calificaciones', title: 'Calificaciones', loadComponent: () => import('../grades/my-grades.component').then((m) => m.MyGradesComponent) },
  { path: 'asistencia', title: 'Asistencia', loadComponent: () => import('../attendance/my-attendance.component').then((m) => m.MyAttendanceComponent) },
  { path: 'tareas', title: 'Tareas', loadComponent: () => import('../assignments/my-assignments.component').then((m) => m.MyAssignmentsComponent) },
  { path: 'horario', title: 'Horario', loadComponent: () => import('../schedule/my-schedule.component').then((m) => m.MyScheduleComponent) },
  { path: 'pagos', title: 'Pagos', canActivate: [pensionsEnabledGuard], loadComponent: () => import('./pension-payments.component').then((m) => m.PensionPaymentsComponent) },
  { path: 'billing/receipt/:paymentId', title: 'Recibo de cobro', canActivate: [billingEnabledGuard], loadComponent: () => import('../billing/billing-receipt.component').then((m) => m.BillingReceiptComponent) },
  { path: 'billing', title: 'Cobros', canActivate: [billingEnabledGuard], loadComponent: () => import('../billing/parent-billing.component').then((m) => m.ParentBillingComponent) },
  { path: 'comunicados', title: 'Comunicados', loadComponent: () => import('../announcements/announcements.component').then((m) => m.AnnouncementsComponent) },
] satisfies Routes;
