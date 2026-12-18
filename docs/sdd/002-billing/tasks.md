# Tasks 002: Billing for lockers and transport (frontend)

## Design

- [x] Confirm scope and decisions with the user.
- [x] Read the backend specification and align the API contract.
- [x] Write the frontend specification, plan and task list.
- [x] Confirm remaining assumptions: bus assignment by secretaría, full month on mid-month entry, mid-month change as end + new assignment, overpayment rejected, `S-` receipt series.

## Access and navigation

- [x] Add `billingEnabledGuard` to `session.guards.ts` (college, private/agreement, not fiscal).
- [x] Add `billing` routes for dirección and secretaría in `management.routes.ts`.
- [x] Add parent route `billing` in `parent.routes.ts`.
- [x] Add Cobros module to `sidebar.navigation.ts` for dirección and secretaría in private/agreement schools.
- [x] Add parent Cobros item after pension Pagos.
- [x] Verify pension navigation, routes and screens are unchanged.

## Feature

- [x] Create `src/app/features/billing/` with routes and shell.
- [x] Add `billing.service.ts` and `billing.models.ts` using existing HTTP/auth infrastructure.
- [x] Build Resumen screen with service-only cards and role-based quick actions.
- [x] Build Ajustes screen (dirección only).
- [x] Build Casilleros screen with inventory, statuses, occupancy and assignment entry point.
- [x] Build Transporte screen with routes, stops, capacity and assignment entry point.
- [x] Build Alumnos y servicios screen with subscriptions and mid-month warning.
- [x] Build Cuentas por cobrar screen with filters, generation and direction-only cancellation.
- [x] Build Pagos y recibos screen with Bus/Casillero marks, overpayment prevention and annulment.
- [x] Build printable receipt view with grouped lines and ANULADO watermark.
- [x] Build Reportes screen with Bus/Casillero checkboxes, Movimientos/Deudores/Ocupación/Reportes de padres tabs.
- [x] Build Caja read-only screen with totals by method and service.
- [x] Build parent portal: child selector, services, charges, payment history, proof upload, reports and receipts.
- [x] Add loading, empty and error states with Spanish messages.

## Verification and delivery

- [x] Add tests for `billingEnabledGuard`, service request building and payment marks validation.
- [x] Add tests for receipt rendering (active and cancelled, no pension lines).
- [x] Run `npm run build`, `npm run lint` and affected tests; record results.
- [ ] Manual local Docker flow with a private school: configure, assign, charge, pay, receipt, report, cash, parent proof.
- [x] Verify fiscal school redirects to no-autorizado and hides Cobros (guard and sidebar tests).
- [x] Review staged diff for secrets and private data; commit in small slices on `feature/cobros-servicios`.
- [x] Keep branch local until the user approves pushing.

## Verification results

- `ng build --configuration development`: passed.
- `ng build` (production): passed; only pre-existing budget/CommonJS warnings, none for billing.
- Affected tests (`billing`, guards, sidebar): 19 tests passed in ChromeHeadless using the portable Node 24.15.0 binary required by Angular CLI.
- The repository has no frontend lint script or lint configuration; no lint command was available to run.
- Manual Docker walkthrough is still pending.
