import type { Session, SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapAuthError } from '../../errors.ts';
import type { AuthEvent, AuthSession, OAuthProvider } from '../../types/index.ts';

import type { AuthService, AuthStateListener, SignUpInput, SignUpOutcome } from '../authService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export type AuthClient = Pick<SupabaseClient, 'auth'>;

export interface SupabaseAuthOptions {
  /** Where email links send the user back to. Evaluated per call (it depends on the runtime). */
  redirectTo: () => string;
}

export function toAuthSession(session: Session | null | undefined): AuthSession | null {
  if (!session) return null;
  return {
    user: {
      id: session.user.id,
      email: session.user.email ?? null,
      emailConfirmed: !!session.user.email_confirmed_at,
    },
    expiresAt: session.expires_at ?? null,
  };
}

const KNOWN_EVENTS: readonly string[] = ['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT', 'TOKEN_REFRESHED', 'USER_UPDATED', 'PASSWORD_RECOVERY'];

/** Events we do not model (e.g. MFA) are treated as a user update: the session is unchanged. */
export function toAuthEvent(event: string): AuthEvent {
  return KNOWN_EVENTS.includes(event) ? (event as AuthEvent) : 'USER_UPDATED';
}

/** Real authentication through Supabase Auth. */
export class SupabaseAuthService implements AuthService {
  readonly source = 'supabase' as const;

  private readonly client: AuthClient;
  private readonly options: SupabaseAuthOptions;

  constructor(client: AuthClient, options: SupabaseAuthOptions) {
    this.client = client;
    this.options = options;
  }

  private async run<T>(action: () => Promise<ServiceResult<T>>): Promise<ServiceResult<T>> {
    try {
      return await action();
    } catch (error) {
      const mapped = mapAuthError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  getSession(): Promise<ServiceResult<AuthSession | null>> {
    return this.run(async () => {
      const { data, error } = await this.client.auth.getSession();
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(toAuthSession(data.session));
    });
  }

  onAuthStateChange(listener: AuthStateListener): () => void {
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      listener(toAuthEvent(event), toAuthSession(session));
    });
    return () => data.subscription.unsubscribe();
  }

  signUp(input: SignUpInput): Promise<ServiceResult<SignUpOutcome>> {
    return this.run(async () => {
      const { data, error } = await this.client.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          emailRedirectTo: this.options.redirectTo(),
          // Read by the database trigger that creates the profile in the same transaction.
          data: { username: input.username, display_name: input.displayName ?? input.username, terms_accepted_at: input.acceptedTermsAt ?? null },
        },
      });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      // With email confirmation on, an existing address returns a user with no identities.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return fail('email_taken', translate('auth.supabaseAuthService.accountEmailAlreadyExistsTry'));
      }
      const session = toAuthSession(data.session);
      return ok({ needsEmailVerification: session === null, session });
    });
  }

  signIn(input: { email: string; password: string }): Promise<ServiceResult<AuthSession>> {
    return this.run(async () => {
      const { data, error } = await this.client.auth.signInWithPassword({ email: input.email.trim(), password: input.password });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      const session = toAuthSession(data.session);
      return session ? ok(session) : fail('unknown', translate('common.shared.somethingWentWrongPleaseTry'));
    });
  }

  signOut(): Promise<ServiceResult<true>> {
    return this.run(async () => {
      // "local": end this device's session only; other devices stay signed in.
      const { error } = await this.client.auth.signOut({ scope: 'local' });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(true as const);
    });
  }

  resendVerification(email: string): Promise<ServiceResult<true>> {
    return this.run(async () => {
      const { error } = await this.client.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: this.options.redirectTo() },
      });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(true as const);
    });
  }

  requestPasswordReset(email: string): Promise<ServiceResult<true>> {
    return this.run(async () => {
      const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), { redirectTo: this.options.redirectTo() });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      // Same outcome whether or not the account exists, so this cannot be used to probe emails.
      return ok(true as const);
    });
  }

  exchangeCodeForSession(code: string): Promise<ServiceResult<AuthSession>> {
    return this.run(async () => {
      const { data, error } = await this.client.auth.exchangeCodeForSession(code);
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      const session = toAuthSession(data.session);
      return session ? ok(session) : fail('link_invalid', translate('auth.supabaseAuthService.linkInvalidWasAlreadyUsed'));
    });
  }

  updatePassword(newPassword: string): Promise<ServiceResult<true>> {
    return this.run(async () => {
      const { error } = await this.client.auth.updateUser({ password: newPassword });
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(true as const);
    });
  }

  refreshSession(): Promise<ServiceResult<AuthSession>> {
    return this.run(async () => {
      const { data, error } = await this.client.auth.refreshSession();
      if (error) {
        const mapped = mapAuthError(error);
        return fail(mapped.code, mapped.message);
      }
      const session = toAuthSession(data.session);
      return session ? ok(session) : fail('session_expired', translate('common.shared.sessionExpiredSignAgain'));
    });
  }

  signInWithProvider(_provider: OAuthProvider): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(
      fail('provider_not_configured', translate('auth.supabaseAuthService.googleAppleSignSetUp')),
    );
  }
}
