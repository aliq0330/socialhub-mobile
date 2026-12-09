// A small in-memory stand-in for the Supabase query builder. It emulates the parts of Row Level
// Security the services rely on (owner-only writes, hidden rows). It tests how SERVICES react to
// such responses. The real policies are verified against a Supabase project, not here.

type Row = Record<string, unknown>;
export interface DbError {
  message: string;
  code?: string;
}
interface TableConfig {
  ownerColumn: string;
  /** Rows of other owners are invisible to select (true) or visible (false). */
  selectOwnerOnly: boolean;
  unique?: string[];
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  owner = 'user-1';
  log: string[] = [];
  nextError: DbError | null = null;
  throwNetwork = false;
  private counter = 0;
  readonly config: Record<string, TableConfig>;

  constructor(config: Record<string, TableConfig>) {
    this.config = config;
  }

  seed(table: string, rows: Row[]): void {
    this.tables[table] = rows.map((r) => ({ ...r }));
  }

  from = (table: string) => new FakeQuery(this, table);

  id(): string {
    this.counter += 1;
    return `row-${this.counter}`;
  }

  take(): DbError | null {
    if (this.throwNetwork) throw new TypeError('Network request failed');
    const e = this.nextError;
    this.nextError = null;
    return e;
  }
}

class FakeQuery implements PromiseLike<{ data: unknown; error: DbError | null }> {
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row = {};
  private filters: Array<[string, unknown]> = [];
  private returning = false;
  private orderBy: { column: string; ascending: boolean } | null = null;
  private singleMode: 'none' | 'maybe' | 'one' = 'none';

  private readonly db: FakeDb;
  private readonly table: string;

  constructor(db: FakeDb, table: string) {
    this.db = db;
    this.table = table;
  }

  select(_columns?: string): this {
    if (this.mode !== 'select') this.returning = true;
    return this;
  }
  insert(row: Row): this {
    this.mode = 'insert';
    this.payload = row;
    return this;
  }
  update(patch: Row): this {
    this.mode = 'update';
    this.payload = patch;
    return this;
  }
  delete(): this {
    this.mode = 'delete';
    return this;
  }
  eq(column: string, value: unknown): this {
    this.filters.push([column, value]);
    return this;
  }
  order(column: string, options?: { ascending?: boolean }): this {
    this.orderBy = { column, ascending: options?.ascending ?? true };
    return this;
  }
  maybeSingle(): this {
    this.singleMode = 'maybe';
    return this;
  }
  /** Like the real client: `single()` is an error when no row comes back. */
  single(): this {
    this.singleMode = 'one';
    return this;
  }

  then<A, B>(onfulfilled?: ((v: { data: unknown; error: DbError | null }) => A | PromiseLike<A>) | null, onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onfulfilled ?? undefined, onrejected ?? undefined) as Promise<A | B>;
  }

  private run(): { data: unknown; error: DbError | null } {
    this.db.log.push(`${this.mode}:${this.table}`);
    const failed = this.db.take();
    if (failed) return { data: null, error: failed };
    const cfg = this.db.config[this.table] ?? { ownerColumn: 'user_id', selectOwnerOnly: true };
    const rows = (this.db.tables[this.table] ??= []);
    const matches = (r: Row) => this.filters.every(([c, v]) => r[c] === v);
    const mine = (r: Row) => r[cfg.ownerColumn] === this.db.owner;
    let out: Row[] = [];

    if (this.mode === 'insert') {
      if (this.payload[cfg.ownerColumn] !== this.db.owner) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };
      for (const key of cfg.unique ?? []) {
        if (rows.some((r) => r[key] === this.payload[key])) return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${this.table}_${key}_key"` } };
      }
      const row: Row = { id: this.db.id(), created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...this.payload };
      rows.push(row);
      out = [row];
    } else if (this.mode === 'update') {
      out = rows.filter((r) => matches(r) && mine(r));
      for (const r of out) Object.assign(r, this.payload, { updated_at: '2026-02-02T00:00:00Z' });
    } else if (this.mode === 'delete') {
      out = rows.filter((r) => matches(r) && mine(r));
      this.db.tables[this.table] = rows.filter((r) => !out.includes(r));
    } else {
      out = rows.filter((r) => matches(r) && (!cfg.selectOwnerOnly || mine(r)));
      const ob = this.orderBy;
      if (ob) out = [...out].sort((a, b) => (String(a[ob.column]) < String(b[ob.column]) ? -1 : 1) * (ob.ascending ? 1 : -1));
    }

    const shape = this.mode === 'select' || this.returning;
    if (!shape) return { data: null, error: null };
    if (this.singleMode === 'none') return { data: out, error: null };
    if (out.length === 0) return this.singleMode === 'one' ? { data: null, error: { code: 'PGRST116', message: 'no rows' } } : { data: null, error: null };
    return { data: out[0], error: null };
  }
}
