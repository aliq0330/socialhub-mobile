import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { AuthEvent, AuthSession, OAuthProvider, ServiceSource } from '../types/index.ts';

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  displayName?: string;
  /** When the person accepted the terms of use on the sign-up screen (kept in the account's metadata). */
  acceptedTermsAt?: string;
}

export interface SignUpOutcome {
  /** True when Supabase sent a verification email and no session exists yet. */
  needsEmailVerification: boolean;
  session: AuthSession | null;
}

export type AuthStateListener = (event: AuthEvent, session: AuthSession | null) => void;

/**
 * Everything the app needs from an authentication backend. The Supabase and mock
 * implementations are interchangeable; screens only see this interface.
 */
export interface AuthService {
  readonly source: ServiceSource;
  /** The stored session, refreshed if it expired. `null` when signed out. */
  getSession(): Promise<ServiceResult<AuthSession | null>>;
  /** Returns the function that removes the listener. */
  onAuthStateChange(listener: AuthStateListener): () => void;
  signUp(input: SignUpInput): Promise<ServiceResult<SignUpOutcome>>;
  signIn(input: { email: string; password: string }): Promise<ServiceResult<AuthSession>>;
  signOut(): Promise<ServiceResult<true>>;
  resendVerification(email: string): Promise<ServiceResult<true>>;
  requestPasswordReset(email: string): Promise<ServiceResult<true>>;
  /** Completes an email link (verification or password recovery) opened in the app. */
  exchangeCodeForSession(code: string): Promise<ServiceResult<AuthSession>>;
  updatePassword(newPassword: string): Promise<ServiceResult<true>>;
  refreshSession(): Promise<ServiceResult<AuthSession>>;
  /** Architecture hook for Google/Apple. Not configured yet: always fails with `provider_not_configured`. */
  signInWithProvider(provider: OAuthProvider): Promise<ServiceResult<AuthSession>>;
}
