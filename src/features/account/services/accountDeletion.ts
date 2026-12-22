import type { SupabaseClient } from '@supabase/supabase-js';


import { fail, ok, type ServiceResult } from '../../../shared/utils/result.ts';
import { isNetworkError } from '../../../shared/utils/netError.ts';
import { translate } from '../../../core/i18n/translate.ts';

/**
 * Account deletion from the app. The phone only asks: the `account-delete` Edge Function deletes with the service role, which exists
 * only on Supabase (supabase/functions/account-delete/handler.ts). The username typed back is checked by the database.
 */
export interface AccountDeletionService {
  /** Asks Supabase Auth whether this is the signed-in account's password, before anything is deleted. */
  verifyPassword(password: string): Promise<ServiceResult<true>>;
  deleteAccount(confirmUsername: string): Promise<ServiceResult<true>>;
}

export type DeletionErrorCode = 'confirm_mismatch' | 'wrong_password' | 'rate_limited' | 'not_signed_in' | 'network' | 'demo_unavailable' | 'deletion_failed';

/** The code in the function's answer (`{"error": "..."}`), reduced to the ones the screen knows. Pure. */
export function deletionErrorCode(body: unknown, network: boolean): DeletionErrorCode {
  if (network) return 'network';
  const code = (body as { error?: unknown } | null)?.error;
  if (code === 'confirm_mismatch' || code === 'invalid_input') return 'confirm_mismatch';
  if (code === 'rate_limited' || code === 'not_signed_in') return code;
  return 'deletion_failed';
}

export function deletionErrorMessage(code: DeletionErrorCode): string {
  switch (code) {
    case 'confirm_mismatch':
      return translate('profile.deleteAccount.errors.confirmMismatch');
    case 'wrong_password':
      return translate('profile.deleteAccount.errors.wrongPassword');
    case 'rate_limited':
      return translate('profile.deleteAccount.errors.rateLimited');
    case 'not_signed_in':
      return translate('profile.deleteAccount.errors.notSignedIn');
    case 'network':
      return translate('profile.deleteAccount.errors.network');
    case 'demo_unavailable':
      return translate('profile.deleteAccount.errors.demo');
    default:
      return translate('profile.deleteAccount.errors.failed');
  }
}

function failed(code: DeletionErrorCode): ServiceResult<true> {
  return fail(code, deletionErrorMessage(code));
}

interface FunctionErrorLike {
  name?: string;
  context?: { json?: () => Promise<unknown> };
}

export class SupabaseAccountDeletionService implements AccountDeletionService {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async verifyPassword(password: string): Promise<ServiceResult<true>> {
    try {
      const { data } = await this.client.auth.getUser();
      const email = data.user?.email;
      if (!email) return failed('not_signed_in');
      const { error } = await this.client.auth.signInWithPassword({ email, password });
      if (!error) return ok(true as const);
      return failed(isNetworkError(error) ? 'network' : error.status === 429 ? 'rate_limited' : 'wrong_password');
    } catch (error) {
      return failed(isNetworkError(error) ? 'network' : 'deletion_failed');
    }
  }

  async deleteAccount(confirmUsername: string): Promise<ServiceResult<true>> {
    try {
      const { data, error } = await this.client.functions.invoke('account-delete', { body: { confirm: confirmUsername.trim() } });
      if (!error) return (data as { ok?: unknown } | null)?.ok === true ? ok(true as const) : failed('deletion_failed');
      const e = error as FunctionErrorLike;
      if (e.name === 'FunctionsFetchError' || isNetworkError(error)) return failed('network');
      const body = e.context?.json ? await e.context.json().catch(() => null) : null;
      return failed(deletionErrorCode(body, false));
    } catch (error) {
      return failed(deletionErrorCode(null, isNetworkError(error)));
    }
  }
}

/** Demo mode has no account to delete. */
export class MockAccountDeletionService implements AccountDeletionService {
  async verifyPassword(): Promise<ServiceResult<true>> {
    return failed('demo_unavailable');
  }

  async deleteAccount(): Promise<ServiceResult<true>> {
    return failed('demo_unavailable');
  }
}
