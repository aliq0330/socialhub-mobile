import { fail, type ServiceError, type ServiceResult } from '../../shared/utils/result.ts';

import type { AuthService, SignUpInput, SignUpOutcome } from './services/authService.ts';
import type { AuthEvent, AuthSession } from './types/index.ts';
import { translate } from '../../core/i18n/translate.ts';

/**
 * - `loading`:   session check has not finished. The app must show a loading screen, never a guess.
 * - `signedOut`: no session. Only the sign-in flow is reachable.
 * - `signedIn`:  real account session.
 * - `recovery`:  the user opened a password-reset link and must choose a new password.
 * - `demo`:      explicit, labelled sample mode used only when Supabase is not configured.
 * - `error`:     the session check failed (e.g. offline). The stored session is NOT discarded.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'recovery' | 'demo' | 'error';

export interface AuthState {
  status: AuthStatus;
  session: AuthSession | null;
  error: ServiceError | null;
}

interface PendingEvent {
  event: AuthEvent;
  session: AuthSession | null;
}

const INITIAL: AuthState = { status: 'loading', session: null, error: null };

/** How long signing out waits for the jobs before it. */
const LEAVE_MS = 3000;

/**
 * Single source of truth for "who is signed in". Plain TypeScript so it can be unit-tested
 * without React; `hooks/useAuth.ts` binds it to components.
 *
 * It owns exactly one subscription to the auth service, however many times `start()` is
 * called, and removes it in `stop()`.
 */
export class AuthController {
  private state: AuthState = INITIAL;
  private readonly listeners = new Set<() => void>();
  private unsubscribe: (() => void) | null = null;
  private starting: Promise<void> | null = null;
  private ready = false;
  private holds = 0;
  private pending: PendingEvent[] = [];
  private readonly codeExchanges = new Map<string, Promise<ServiceResult<AuthSession>>>();

  private readonly service: AuthService;

  constructor(service: AuthService) {
    this.service = service;
  }

  /** False when the real backend is missing; the UI then explains and offers demo mode. */
  get isBackendConfigured(): boolean {
    return this.service.source === 'supabase';
  }

  getState = (): AuthState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Idempotent: calling it again returns the same in-flight or finished initialisation. */
  start(): Promise<void> {
    if (!this.starting) this.starting = this.initialise();
    return this.starting;
  }

  /** Re-runs the session check after a failure (the error screen's "Try again"). */
  retry(): Promise<void> {
    this.starting = null;
    this.ready = false;
    return this.start();
  }

  /** Removes the service listener. Safe to call more than once. */
  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.starting = null;
    this.ready = false;
  }

  private async initialise(): Promise<void> {
    this.set({ status: 'loading', session: null, error: null });
    this.unsubscribe ??= this.service.onAuthStateChange(this.handleEvent);
    const result = await this.service.getSession();
    this.ready = true;
    if (!result.ok) {
      this.set({ status: 'error', session: null, error: result.error });
      return;
    }
    this.set(result.value ? { status: 'signedIn', session: result.value, error: null } : { status: 'signedOut', session: null, error: null });
  }

  private readonly handleEvent = (event: AuthEvent, session: AuthSession | null): void => {
    // Events that fire before the first session check finishes are superseded by its result.
    if (!this.ready) return;
    if (this.holds > 0) {
      this.pending.push({ event, session });
      return;
    }
    this.apply({ event, session });
  };

  /** Pure transition: what the state becomes after one auth event. */
  private next(current: AuthState, { event, session }: PendingEvent): AuthState {
    if (current.status === 'demo') return current;
    if (event === 'PASSWORD_RECOVERY') return { status: 'recovery', session, error: null };
    if (event === 'SIGNED_OUT' || !session) return { status: 'signedOut', session: null, error: null };
    // A refresh or profile update must not pull the user out of the password-reset screen.
    return { status: current.status === 'recovery' ? 'recovery' : 'signedIn', session, error: null };
  }

  /** Applies events in order but publishes only the final state, so no intermediate screen flashes. */
  private apply(...items: PendingEvent[]): void {
    let state = this.state;
    for (const item of items) state = this.next(state, item);
    this.set(state);
  }

  /** Runs `action` while auth events are queued, then applies them in order. Prevents screen flicker. */
  async hold<T>(action: () => Promise<T>): Promise<T> {
    this.holds += 1;
    try {
      return await action();
    } finally {
      this.holds -= 1;
      if (this.holds === 0) {
        const queued = this.pending;
        this.pending = [];
        if (queued.length > 0) this.apply(...queued);
      }
    }
  }

  async signIn(input: { email: string; password: string }): Promise<ServiceResult<AuthSession>> {
    const result = await this.service.signIn(input);
    if (result.ok) this.set({ status: 'signedIn', session: result.value, error: null });
    return result;
  }

  async signUp(input: SignUpInput): Promise<ServiceResult<SignUpOutcome>> {
    const result = await this.service.signUp(input);
    if (result.ok && result.value.session) {
      this.set({ status: 'signedIn', session: result.value.session, error: null });
    }
    return result;
  }

  private readonly leaving = new Set<() => Promise<unknown>>();

  /** Something to do while the session still exists. Returns the way to take it back. */
  beforeSignOut(job: () => Promise<unknown>): () => void {
    this.leaving.add(job);
    return () => void this.leaving.delete(job);
  }

  async signOut(): Promise<ServiceResult<true>> {
    if (this.state.status === 'demo') {
      this.set({ status: 'signedOut', session: null, error: null });
      return { ok: true, value: true };
    }
    // what still needs the session (this phone's notifications); it never holds the person up
    await Promise.race([Promise.allSettled([...this.leaving].map((f) => f())), new Promise((done) => setTimeout(done, LEAVE_MS))]);
    const result = await this.service.signOut();
    if (result.ok) this.set({ status: 'signedOut', session: null, error: null });
    return result;
  }

  /** After the server deleted the account: the stored session is dead, so end it locally whatever the server answers. */
  async endDeletedAccount(): Promise<void> {
    await this.service.signOut().catch(() => undefined);
    this.set({ status: 'signedOut', session: null, error: null });
  }

  /** Opens the clearly labelled demo mode. Refused when a real backend exists. */
  enterDemo(): ServiceResult<true> {
    if (this.isBackendConfigured) return fail('demo_unavailable', translate('auth.authController.demoModeOnlyAvailableWhen'));
    this.set({ status: 'demo', session: null, error: null });
    return { ok: true, value: true };
  }

  /**
   * "Browse without an account". Without a backend this is the demo mode. With one, the person is a guest: no user id, so
   * nothing of any account is read or written, and account screens ask them to sign in (`useIsGuest`, `GuestGate`).
   */
  enterGuest(): void {
    this.set({ status: 'demo', session: null, error: null });
  }

  /** Handles the `code` from a verification or password-reset email link. Each code is exchanged once. */
  handleEmailLink(code: string): Promise<ServiceResult<AuthSession>> {
    const existing = this.codeExchanges.get(code);
    if (existing) return existing;
    const exchange = this.hold(() => this.service.exchangeCodeForSession(code)).then((result) => {
      // Real services also emit events; this keeps state correct if they did not.
      if (result.ok && this.state.status !== 'recovery') {
        this.set({ status: 'signedIn', session: result.value, error: null });
      }
      return result;
    });
    this.codeExchanges.set(code, exchange);
    return exchange;
  }

  /** Sets the new password after a recovery link. Ends in `signedIn`. */
  async completePasswordRecovery(newPassword: string): Promise<ServiceResult<true>> {
    if (this.state.status !== 'recovery') return fail('not_in_recovery', translate('auth.authController.openResetLinkEmailFirst'));
    const result = await this.service.updatePassword(newPassword);
    if (result.ok) this.set({ ...this.state, status: 'signedIn', error: null });
    return result;
  }

  /** Abandons a password-reset session without changing the password. */
  async cancelRecovery(): Promise<void> {
    await this.service.signOut();
    this.set({ status: 'signedOut', session: null, error: null });
  }

  private set(next: AuthState): void {
    const same = next.status === this.state.status && next.session === this.state.session && next.error === this.state.error;
    if (same) return;
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }
}
