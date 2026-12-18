# Plan 002: Billing for lockers and transport (frontend)

## Working sequence

1. **Design and approval** — review the shared spec and the assumptions with the user.
2. **Shell and access** — add `billingEnabledGuard`, routes, sidebar entries for dirección, secretaría and parent, and the empty feature shell. Verify pension navigation is unchanged.
3. **API client and models** — add billing service, TypeScript interfaces and error handling using the existing HTTP/auth infrastructure.
4. **Configuration screens** — settings, lockers and transport, with role-based write visibility.
5. **Operations screens** — students/subscriptions, charges, payments/receipts, receipt print view and service marks.
6. **Reports and cash** — service checkboxes, tabs, pending parent reports and read-only cash.
7. **Parent portal** — account view, proof upload, reports and receipts.
8. **Verification** — build, lint, affected tests and manual local Docker flow on `feature/cobros-servicios`.

## File layout

`src/app/features/billing/`:

- `billing.routes.ts`
- `billing.service.ts` and `billing.models.ts`
- `billing-summary.component.ts`
- `billing-settings.component.ts`
- `lockers.component.ts`
- `transport.component.ts`
- `billing-students.component.ts`
- `billing-charges.component.ts`
- `billing-payments.component.ts`
- `billing-receipt.component.ts`
- `billing-reports.component.ts`
- `billing-cash.component.ts`
- `parent-billing.component.ts`
- Dialogs for assignment, end subscription, payment, proof upload and cancellation.

Reuse existing shared table, dialog, toast, currency and date patterns where possible. Do not duplicate the pension feature.

## Alternatives considered

### Add tabs to the pension screen vs. separate Cobros feature

**Chosen: separate feature.** Pension rules and reports are legally distinct. A separate folder and route protects pension code from regressions and keeps the new module removable.

### One giant billing service vs. domain services

**Chosen: one service file initially, split by domain if it grows.** The API surface is moderate; a single file with clear sections avoids premature abstractions. Components stay focused.

### Print PDF on the server vs. browser print view

**Chosen: browser print view.** Matches the existing receipt pattern and avoids new PDF dependencies. A server PDF can be added later if needed.

### Show all reports always vs. Bus/Casillero checkboxes

**Chosen: checkboxes, both selected by default.** This is the user's requested service marking and matches the API `services` parameter.

## Verification

- `billingEnabledGuard` blocks fiscal schools, academies and missing school context.
- Sidebar tests/snapshots for dirección, secretaría, parent and fiscal school.
- Payment form refuses to submit without Bus/Casillero and previews allocation totals.
- Report checkboxes send `services=locker,transport`, `locker` or `transport`.
- Receipt print view hides pension data and marks cancelled payments.
- Manual flow with local Docker and a private school, verifying pension screens remain unchanged.
- `npm run build`, `npm run lint` and affected tests pass; record any blocked check.

## Rollback

- Frontend changes are additive; revert the feature commits and remove the route/sidebar entries if needed.
- The backend can stay deployed while the frontend feature is hidden, because the new endpoints are not referenced by existing screens.
- No remote push or VPS deployment in this phase; work stays local on `feature/cobros-servicios`.
