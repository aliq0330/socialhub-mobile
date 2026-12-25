import { fail, ok, type ServiceError, type ServiceResult } from '../utils/result.ts';
import { offsetPage, type Page } from './pages.ts';

/** How many rows of a list of people (or invites, reports) come at once. */
export const PAGE_SIZE = 30;

interface Client {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}
interface Question<Row, T> {
  /** The paged function; `lim` and `off` are added to `args`. */
  name: string;
  args?: Record<string, unknown>;
  offset: number | null;
  size?: number;
  /** The function from before, which gives everything at once: for a database without the paged one. `keep` stands in for its search. */
  old: { name: string; args?: Record<string, unknown>; keep?: (row: Row) => boolean };
  map: (row: Row) => T;
  mapError: (error: unknown) => ServiceError;
}

/** Paged functions a client's database does not have: the old ones are asked at once from then on. */
const missing = new WeakMap<object, Set<string>>();

/** One page of a list from a database function with `lim` and `off` (docs/DATA-USE.md). */
export async function readPage<Row, T>(client: Client, { name, args, offset, size = PAGE_SIZE, old, map, mapError }: Question<Row, T>): Promise<ServiceResult<Page<T>>> {
  const rows = (data: unknown) => (Array.isArray(data) ? (data as Row[]) : []);
  const failed = (error: unknown): ServiceResult<Page<T>> => {
    const e = mapError(error);
    return fail(e.code, e.message);
  };
  const absent = missing.get(client) ?? new Set<string>();
  missing.set(client, absent);
  try {
    if (!absent.has(name)) {
      const { data, error } = await client.rpc(name, { ...args, lim: size, off: offset ?? 0 });
      if (!error) return ok(offsetPage(rows(data).map(map), offset ?? 0, size));
      const code = (error as { code?: unknown }).code;
      if (code !== 'PGRST202' && code !== '42883') return failed(error);
      absent.add(name);
    }
    const { data, error } = await client.rpc(old.name, old.args);
    if (error) return failed(error);
    return ok({ items: rows(data).filter(old.keep ?? (() => true)).map(map), next: null });
  } catch (error) {
    return failed(error);
  }
}

/** The search of a paged function, for a list that is already here: in the name or the user name. */
export function nameMatches(person: { display_name?: string | null; username?: string | null }, search: string | undefined): boolean {
  const term = search?.trim().toLowerCase() ?? '';
  return !term || (person.display_name ?? '').toLowerCase().includes(term) || (person.username ?? '').toLowerCase().includes(term);
}
