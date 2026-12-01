export function searchWords(value: string): string[] {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function matchesSearchWords(text: string, words: readonly string[]): boolean {
  const normalized = searchWords(text).join(' ');
  return words.every((word) => normalized.includes(word));
}
