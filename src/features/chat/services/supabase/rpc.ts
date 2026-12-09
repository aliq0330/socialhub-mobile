import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapChatError } from '../../errors.ts';

export type RpcClient = Pick<SupabaseClient, 'rpc'>;

/** Calls a database function and maps both returned and thrown failures to a ServiceResult. */
export async function call<T>(client: RpcClient, name: string, args?: Record<string, unknown>): Promise<ServiceResult<T>> {
  try {
    const { data, error } = await client.rpc(name, args);
    if (error) {
      const mapped = mapChatError(error);
      return fail<T>(mapped.code, mapped.message);
    }
    return ok(data as T);
  } catch (error) {
    const mapped = mapChatError(error);
    return fail<T>(mapped.code, mapped.message);
  }
}

/** For functions that return nothing: `true` on success. */
export async function callVoid(client: RpcClient, name: string, args?: Record<string, unknown>): Promise<ServiceResult<true>> {
  const result = await call<unknown>(client, name, args);
  return result.ok ? ok(true as const) : result;
}

export async function mapResult<T, U>(promise: Promise<ServiceResult<T>>, map: (value: T) => U): Promise<ServiceResult<U>> {
  const result = await promise;
  return result.ok ? ok(map(result.value)) : result;
}
