import { fail, ok, type ServiceResult } from '../../../shared/utils/result.ts';
import type { AuthService, AuthStateListener, SignUpInput, SignUpOutcome } from '../services/authService.ts';
import type { AuthEvent, AuthSession, OAuthProvider } from '../types/index.ts';

export const session = (id = 'user-1', email = 'a@example.com'): AuthSession => ({
  user: { id, email, emailConfirmed: true },
  expiresAt: 4_000_000_000,
});

/** Scriptable AuthService. Each method returns what the test set up and records calls. */
export class FakeAuthService implements AuthService {
  source: 'supabase' | 'mock' = 'supabase';
  stored: AuthSession | null = null;
  getSessionResult: ServiceResult<AuthSession | null> | null = null;
  signInResult: ServiceResult<AuthSession> | null = null;
  signUpResult: ServiceResult<SignUpOutcome> | null = null;
  exchangeResult: ServiceResult<AuthSession> | null = null;
  updatePasswordResult: ServiceResult<true> = ok(true as const);
  signOutResult: ServiceResult<true> = ok(true as const);
  listeners = new Set<AuthStateListener>();
  subscribeCalls = 0;
  exchangeCalls: string[] = [];
  calls: string[] = [];
  /** Events the service emits while `exchangeCodeForSession` runs, like the real SDK does. */
  eventsDuringExchange: AuthEvent[] = [];

  getSession(): Promise<ServiceResult<AuthSession | null>> {
    return Promise.resolve(this.getSessionResult ?? ok(this.stored));
  }
  onAuthStateChange(listener: AuthStateListener): () => void {
    this.subscribeCalls += 1;
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit(event: AuthEvent, s: AuthSession | null): void {
    for (const l of [...this.listeners]) l(event, s);
  }
  signUp(input: SignUpInput): Promise<ServiceResult<SignUpOutcome>> {
    this.calls.push(`signUp:${input.email}`);
    return Promise.resolve(this.signUpResult ?? ok({ needsEmailVerification: true, session: null }));
  }
  signIn(input: { email: string; password: string }): Promise<ServiceResult<AuthSession>> {
    this.calls.push(`signIn:${input.email}`);
    return Promise.resolve(this.signInResult ?? ok(session()));
  }
  signOut(): Promise<ServiceResult<true>> {
    this.calls.push('signOut');
    return Promise.resolve(this.signOutResult);
  }
  resendVerification(email: string): Promise<ServiceResult<true>> {
    this.calls.push(`resend:${email}`);
    return Promise.resolve(ok(true as const));
  }
  requestPasswordReset(email: string): Promise<ServiceResult<true>> {
    this.calls.push(`reset:${email}`);
    return Promise.resolve(ok(true as const));
  }
  async exchangeCodeForSession(code: string): Promise<ServiceResult<AuthSession>> {
    this.exchangeCalls.push(code);
    await Promise.resolve();
    const s = this.exchangeResult ?? ok(session());
    if (s.ok) for (const e of this.eventsDuringExchange) this.emit(e, s.value);
    return s;
  }
  updatePassword(_p: string): Promise<ServiceResult<true>> {
    this.calls.push('updatePassword');
    return Promise.resolve(this.updatePasswordResult);
  }
  refreshSession(): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(ok(session()));
  }
  signInWithProvider(_p: OAuthProvider): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(fail('provider_not_configured', 'x'));
  }
}

// ---- in-memory Postgres-like client that enforces "owner only" the way RLS does ----

interface Row {
  [key: string]: unknown;
}
interface DbError {
  message: string;
  code?: string;
  details?: string;
}

/**
 * Minimal stand-in for the Supabase query builder. `owner` is the signed-in user. Rows whose
 * ownerColumn differs are invisible to update, which is exactly how Row Level Security behaves.
 * This tests how SERVICES react to such responses; the policies themselves are verified against
 * a real project (see docs/SUPABASE-SETUP.md), not here.
 */
export class FakeDb {
  tables: Record<string, Row[]> = {};
  owner = 'user-1';
  /** When set, the next query resolves with this error. */
  nextError: DbError | null = null;
  rpcResults: Record<string, unknown> = {};
  log: string[] = [];
  throwNetwork = false;

  private readonly ownerColumns: Record<string, string>;

  constructor(ownerColumns: Record<string, string>) {
    this.ownerColumns = ownerColumns;
  }

  seed(table: string, rows: Row[]): void {
    this.tables[table] = rows.map((r) => ({ ...r }));
  }

  from = (table: string) => new Query(this, table);

  rpc = (name: string, args: Record<string, unknown>) => {
    this.log.push(`rpc:${name}`);
    return Promise.resolve(this.consume() ?? { data: this.rpcResults[name] ?? (args ? false : null), error: null });
  };

  ownerColumn(table: string): string {
    return this.ownerColumns[table] ?? 'id';
  }

  consume(): { data: null; error: DbError } | null {
    if (this.throwNetwork) throw new TypeError('Network request failed');
    if (!this.nextError) return null;
    const error = this.nextError;
    this.nextError = null;
    return { data: null, error };
  }
}

class Query {
  private mode: 'select' | 'update' | 'insert' = 'select';
  private patch: Row = {};
  private filters: Array<[string, unknown]> = [];

  private readonly db: FakeDb;
  private readonly table: string;

  constructor(db: FakeDb, table: string) {
    this.db = db;
    this.table = table;
  }

  select(_columns?: string): this {
    return this;
  }
  update(patch: Row): this {
    this.mode = 'update';
    this.patch = patch;
    return this;
  }
  insert(row: Row): this {
    this.mode = 'insert';
    this.patch = row;
    return this;
  }
  eq(column: string, value: unknown): this {
    this.filters.push([column, value]);
    return this;
  }

  maybeSingle(): Promise<{ data: Row | null; error: DbError | null }> {
    this.db.log.push(`${this.mode}:${this.table}`);
    const failed = this.db.consume();
    if (failed) return Promise.resolve(failed);
    const rows = (this.db.tables[this.table] ??= []);
    const matches = rows.filter((r) => this.filters.every(([c, v]) => r[c] === v));
    if (this.mode === 'insert') {
      const row = { ...this.patch };
      rows.push(row);
      return Promise.resolve({ data: row, error: null });
    }
    if (this.mode === 'update') {
      const owned = matches.filter((r) => r[this.db.ownerColumn(this.table)] === this.db.owner);
      for (const row of owned) Object.assign(row, this.patch);
      return Promise.resolve({ data: owned[0] ?? null, error: null });
    }
    return Promise.resolve({ data: matches[0] ?? null, error: null });
  }
}
