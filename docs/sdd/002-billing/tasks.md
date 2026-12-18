# Tasks 002: Billing for lockers and transport (frontend)

## Design

- [x] Confirm scope and decisions with the user.
- [x] Read the backend specification and align the API contract.
- [x] Write the frontend specification, plan and task list.
- [ ] Confirm remaining assumptions: bus assignment by secretaría, full month on mid-month entry, mid-month change as end + new assignment, overpayment rejected, `S-` receipt series.

## Access and navigation

- [ ] Add `billingEnabledGuard` to `session.guards.ts` (college, private/agreement, not fiscal).
- [ ] Add `billing` routes for dirección and secretaría in `management.routes.ts`.
- [ ] Add parent route `billing` in `parent.routes.ts`.
- [ ] Add Cobros module to `sidebar.navigation.ts` for dirección and secretaría in private/agreement schools.
- [ ] Add parent Cobros item after pension Pagos.
- [ ] Verify pension navigation, routes and screens are unchanged.

## Feature

- [ ] Create `src/app/features/billing/` with routes and shell.
- [ ] Add `billing.service.ts` and `billing.models.ts` using existing HTTP/auth infrastructure.
- [ ] Build Resumen screen with service-only cards and role-based quick actions.
- [ ] Build Ajustes screen (dirección only).
- [ ] Build Casilleros screen with inventory, statuses, occupancy and assignment entry point.
- [ ] Build Transporte screen with routes, stops, capacity and assignment entry point.
- [ ] Build Alumnos y servicios screen with subscriptions and mid-month warning.
- [ ] Build Cuentas por cobrar screen with filters, generation and direction-only cancellation.
- [ ] Build Pagos y recibos screen with Bus/Casillero marks, overpayment prevention and annulment.
- [ ] Build printable receipt view with grouped lines and ANULADO watermark.
- [ ] Build Reportes screen with Bus/Casillero checkboxes, Movimientos/Deudores/Ocupación/Reportes de padres tabs.
- [ ] Build Caja read-only screen with totals by method and service.
- [ ] Build parent portal: child selector, services, charges, payment history, proof upload, reports and receipts.
- [ ] Add loading, empty and error states with Spanish messages.

## Verification and delivery

- [ ] Add tests for `billingEnabledGuard`, service request building and payment marks validation.
- [ ] Add tests for receipt rendering (active and cancelled, no pension lines).
- [ ] Run `npm run build`, `npm run lint` and affected tests; record results.
- [ ] Manual local Docker flow with a private school: configure, assign, charge, pay, receipt, report, cash, parent proof.
- [ ] Verify fiscal school redirects to no-autorizado and hides Cobros.
- [ ] Review staged diff for secrets and private data; commit in small slices on `feature/cobros-servicios`.
- [ ] Keep branch local until the user approves pushing.
