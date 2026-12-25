/** A part of a long list and where the next one starts (null: that was all). Pure, so `node --test` can load it. */
export interface Page<T, C = number> {
  items: T[];
  next: C | null;
}

export interface Loaded<P> {
  pages: P[];
  pageParams: unknown[];
}

/** Page by offset: a full page means there may be more. */
export function offsetPage<T>(items: T[], offset: number, size: number): Page<T> {
  return { items, next: items.length >= size ? offset + items.length : null };
}

/**
 * Everything loaded so far, each one once. Between two pages the list may have moved by one (somebody was added at the top), and then the
 * last row of one page comes again as the first of the next.
 */
export function flatten<T>(pages: ReadonlyArray<{ items: readonly T[] }> | undefined, idOf: (item: T) => string): T[] | undefined {
  if (!pages) return undefined;
  const seen = new Set<string>();
  return pages.flatMap((p) => p.items.filter((item) => {
    const id = idOf(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }));
}

/** Only the first page again: a list read to page ten is not read again to page ten every time it is refreshed. */
export function firstPageOnly<P>(data: Loaded<P> | undefined): Loaded<P> | undefined {
  return data && data.pages.length > 1 ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data;
}
