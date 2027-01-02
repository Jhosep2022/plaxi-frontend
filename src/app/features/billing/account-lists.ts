import { computed, type Signal } from '@angular/core';
import { createListView } from '../../shared/ui/list-view';
import type { StudentAccount } from './billing.models';
import { CHARGE_STATUS, CONCEPT_LABELS, REPORT_STATUS, SERVICE_LABELS, SHORT_PAGE_SIZE, formatDate, serviceListLabel } from './billing.ui';

// Searchable, paged lists of one student's account. Shared by the school drawer and the parent screen.
export function accountLists(account: Signal<StudentAccount | null>) {
  return {
    subscriptions: createListView(
      computed(() => account()?.subscriptions ?? []),
      { pageSize: SHORT_PAGE_SIZE, searchText: (row) => `${SERVICE_LABELS[row.service]} ${row.lockerCode ?? ''} ${row.routeName ?? ''} ${row.stopName ?? ''}` },
    ),
    charges: createListView(
      computed(() => account()?.charges ?? []),
      {
        pageSize: SHORT_PAGE_SIZE,
        searchText: (row) =>
          `${SERVICE_LABELS[row.service]} ${CONCEPT_LABELS[row.concept]} ${row.period} ${formatDate(row.dueDate)} ${CHARGE_STATUS[row.status].label}`,
      },
    ),
    payments: createListView(
      computed(() => account()?.payments ?? []),
      { pageSize: SHORT_PAGE_SIZE, searchText: (row) => `${row.receipt} ${formatDate(row.paidOn)} ${serviceListLabel(row.services)} ${row.methodLabel}` },
    ),
    reports: createListView(
      computed(() => account()?.reports ?? []),
      { pageSize: SHORT_PAGE_SIZE, searchText: (row) => `${row.methodLabel} ${formatDate(row.paidOn)} ${REPORT_STATUS[row.status].label} ${row.receipt ?? ''} ${row.note}` },
    ),
  };
}
