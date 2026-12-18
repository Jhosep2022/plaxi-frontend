# Specification 002: Billing for lockers and transport (frontend)

Status: implemented locally on `feature/cobros-servicios` (not pushed).
Repository: `plaxi-frontend`.
Working branch: `feature/cobros-servicios` (local only, based on `dev`).

The backend contract is defined in `plaxi-backend/docs/sdd/002-billing/spec.md`. This document covers the Angular side. Visible text is Spanish; code, paths, components, services and identifiers are English.

## Goal

Add the **Cobros** feature for private and agreement schools, covering lockers and school transport without mixing pension data. It provides management screens for dirección and secretaría, a parent screen, receipt printing, service marks (Bus / Casillero) and read-only cash.

## Scope

- New feature folder `src/app/features/billing/`.
- Management routes under `/:space/direccion/billing` and `/:space/secretaria/billing`.
- Parent route `/:space/padre/billing`.
- Sidebar entries visible only for `tipo === 'colegio'` and `schoolType !== 'fiscal'`.
- `billingEnabledGuard` with the same school-type rule as `pensionsEnabledGuard`.
- API client for `/api/espacios/:slug/billing`.
- Screens: summary, settings, lockers, transport, students/subscriptions, charges, payments/receipts, reports, cash, parent portal.
- Receipt print view and Bus/Casillero marks in the payment form and reports.

## Out of scope

- Pension changes, combined pension/service screens, pension reports or pension cash.
- Fiscal schools and academies.
- Expenses, manual cash movements, cash closing.
- Refunds, credit balance, scholarships or proration UI.
- Server-side PDF generation; the receipt is printed from the browser.
- Automatic reminders.

## Navigation and guards

- In `sidebar.navigation.ts`, add a **Cobros** module for dirección and secretaría when the active space is a private/agreement school. Sections:
  - Operación: Resumen, Alumnos, Cuentas por cobrar, Pagos y recibos.
  - Configuración: Casilleros, Transporte, Ajustes.
  - Reportes: Reportes, Caja.
- Hide Ajustes and write actions for secretaría; show them only to dirección.
- For parents, add a **Cobros** item after the existing pension **Pagos** item in private/agreement schools.
- Add `billingEnabledGuard` to `session.guards.ts`. Guard `billing/settings` with `notSecretaryGuard`.
- Do not modify `pensionsEnabledGuard`, existing pension routes or the parent pension screen.

## Routes

Management routes in `src/app/features/billing/billing.routes.ts`:

| Path | Screen | Roles |
| --- | --- | --- |
| `''` | Resumen | dirección, secretaría |
| `settings` | Ajustes | dirección |
| `lockers` | Casilleros | dirección, secretaría |
| `transport` | Transporte | dirección, secretaría |
| `students` | Alumnos y servicios | dirección, secretaría |
| `charges` | Cuentas por cobrar | dirección, secretaría |
| `payments` | Pagos y recibos | dirección, secretaría |
| `reports` | Reportes | dirección, secretaría |
| `cash` | Caja | dirección, secretaría |

Parent route: `/:space/padre/billing`.

All routes use `billingEnabledGuard`. The `settings` route also uses `notSecretaryGuard`.

## Screens

### Resumen

- Cards: collected this month, pending balance, occupied/available lockers, students on transport.
- Quick actions by role: assign locker/bus (secretaría), register payment (secretaría/dirección), configure services (dirección).
- No pension totals.

### Ajustes (dirección only)

- Toggle `lockers_enabled` and `transport_enabled`.
- Due day (1–28) and receipt prefix (1–3 characters, default `S`).
- School year selector.
- Save with success/error feedback.

### Casilleros

- Table with code, location, monthly fee, deposit, status and current student.
- Filters: status, text search.
- Direction actions: create, edit, move to maintenance/retired, return to available.
- Secretaría action: assign to a student (opens the assignment dialog) and end assignment.
- Occupancy summary chips.

### Transporte

- Route list per school year with monthly fee, capacity and occupancy.
- Expand a route to manage stops (name, pickup time, order, active).
- Direction actions: create/edit route, add/edit stops, deactivate route.
- Secretaría actions: assign a student to a route/stop and end assignment.
- Capacity warning when a route is full.

### Alumnos y servicios

- Searchable roster of enrolled students with chips for active locker and transport.
- Student detail drawer/panel: subscriptions, current charges, payments and balance.
- Secretaría actions: assign locker, assign transport, end subscription.
- Mid-month change/exit warning before confirming.
- Direction sees the same information read-only.

### Cuentas por cobrar

- Table of charges with student, service, concept, period, due date, amount, paid and status.
- Filters: school year, service, status, date range, student search.
- Secretaría/dirección action: generate charges for a month (idempotent, feedback with created/existing counts).
- Direction action: cancel an unpaid charge with a reason; hide/disable when the charge has payments.

### Pagos y recibos

- Payment form:
  - Student selector.
  - Checkboxes **Bus** and **Casillero** (at least one selected).
  - Amount, method (`Efectivo`, `QR`, `Transferencia`), paid date, note and optional proof.
  - Shows outstanding balance for the selected services and prevents overpayment.
- Payment list with filters: student, service, method, date range, active/cancelled.
- Receipt view/print button.
- Direction-only annul action with mandatory reason.
- Cancelled payments remain listed with an **ANULADO** badge.

### Recibo

- Printable view with school header, receipt number (`S-000001`), date, student, payment method, note and lines grouped by service.
- Lines show service, concept, period and amount.
- Total and **ANULADO** watermark when cancelled.
- Print button using browser print styles; no pension lines.

### Reportes

- Checkboxes **Bus** and **Casillero**, both selected by default; changing them reloads the active tab.
- Tabs:
  - Movimientos (charges and payments by selected services, date range, status).
  - Deudores (pending/partial, minimum overdue months).
  - Ocupación (lockers and route capacity).
  - Reportes de padres (pending/answered proofs, confirm/reject).
- Export CSV for the current tab if the shared table component already supports it; otherwise defer.
- Empty states and filters reflected in the URL query params when practical.

### Caja (solo lectura)

- Date picker (default today).
- Totals: collected, by method and by service.
- List of active payments of the day with receipt link.
- No create/edit/delete actions; cancelled payments excluded from totals.

### Portal del padre (`padre/billing`)

- Child selector when there is more than one child.
- Cards for active services, pending balance and next due dates.
- Charges table and payment history.
- Upload proof dialog: amount, method (`QR` / `Transferencia`), paid date, note and file.
- List of submitted reports with status and school response.
- Receipt view/print for confirmed payments.
- No assignment, price or cancellation actions.

## Services and models

- `billing.service.ts` (or split by domain if the file grows): settings, lockers, transport, subscriptions, charges, payments, reports, cash, parent.
- Use the existing HTTP/auth infrastructure and error handling (`code`, `message`, `fields`); do not add a second HTTP stack.
- Shared TypeScript interfaces for service type, statuses, receipt detail and report filters.
- Money formatting consistent with the rest of the app (bolivianos, `Bs`, integer cents in API).
- Date handling consistent with the existing date utilities.

## Acceptance criteria

1. Cobros appears only in private/agreement schools for dirección, secretaría and parents; fiscal schools and academies are redirected by `billingEnabledGuard`.
2. Pension screens, routes, sidebar items and parent pension page remain unchanged.
3. Dirección can configure services, lockers and routes; secretaría sees them read-only and cannot reach `billing/settings`.
4. Secretaría can assign a locker and a bus place, sees the full-month warning and can end an assignment.
5. Payment form requires at least one of Bus/Casillero, shows balances and blocks overpayment; receipt prints with the correct lines and no pension data.
6. Reports reflect the Bus/Casillero checkboxes (both by default) and never include pension data.
7. Cash is read-only and excludes cancelled payments.
8. Parent can only see their children and upload a proof; they cannot assign, pay directly or cancel.
9. Frontend build, lint and affected tests pass; manual flow with local Docker is verified.

## Open assumptions

Same as the backend spec: bus assignment by secretaría, full month on mid-month entry, mid-month service change as end + new assignment, overpayment rejected, `S-` receipt series.
