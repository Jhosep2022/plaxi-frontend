import { computed, linkedSignal, signal, type Signal } from '@angular/core';
import { matchesSearchWords, searchWords } from '../../core/utils/search';

export function createListView<T>(
  items: Signal<readonly T[]>,
  options: { pageSize: number; searchText?: (item: T) => string; showAll?: Signal<boolean> },
) {
  const query = signal('');
  const filtered = computed(() => {
    const rows = items();
    const words = searchWords(query());
    const searchText = options.searchText;
    return words.length && searchText ? rows.filter((item) => matchesSearchWords(searchText(item), words)) : rows;
  });
  const page = linkedSignal<readonly T[], number>({ source: filtered, computation: () => 1 });
  const pageCount = computed(() => Math.ceil(filtered().length / options.pageSize));
  const visible = computed(() => {
    const rows = filtered();
    const start = (page() - 1) * options.pageSize;
    return options.showAll?.() ? rows : rows.slice(start, start + options.pageSize);
  });

  return { query, filtered, page, pageCount, visible };
}
