import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { AuthSession, OAuthProvider } from '../../types/index.ts';
import type { AuthService, AuthStateListener, SignUpInput, SignUpOutcome } from '../authService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const NOT_CONFIGURED = () => translate('auth.mockAuthService.supabaseConfiguredSoAccountsUnavailabl');

/**
 * Used when Supabase is not configured. It deliberately cannot create or sign in accounts:
 * pretending to would show a fake success. The only thing that works without a backend is
 * the explicit "demo mode", which is handled by the auth controller, not by this service.
 */
export class MockAuthService implements AuthService {
  readonly source = 'mock' as const;

  getSession(): Promise<ServiceResult<AuthSession | null>> {
    return Promise.resolve(ok(null));
  }

  onAuthStateChange(_listener: AuthStateListener): () => void {
    return () => undefined;
  }

  signUp(_input: SignUpInput): Promise<ServiceResult<SignUpOutcome>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  signIn(_input: { email: string; password: string }): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  signOut(): Promise<ServiceResult<true>> {
    return Promise.resolve(ok(true as const));
  }

  resendVerification(_email: string): Promise<ServiceResult<true>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  requestPasswordReset(_email: string): Promise<ServiceResult<true>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  exchangeCodeForSession(_code: string): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  updatePassword(_newPassword: string): Promise<ServiceResult<true>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  refreshSession(): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }

  signInWithProvider(_provider: OAuthProvider): Promise<ServiceResult<AuthSession>> {
    return Promise.resolve(fail('backend_not_configured', NOT_CONFIGURED()));
  }
}
