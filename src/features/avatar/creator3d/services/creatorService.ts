import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapAvatarError } from '../../errors.ts';
import { CREATOR_CONFIG_MAX_BYTES, creatorConfigBytes, normalizeCreatorConfig, serializeCreatorConfig } from '../engine/config.ts';
import type { AvatarCreatorConfig } from '../engine/types.ts';

/**
 * The 3D avatar in the user's account: `public.avatars.creator_config` (JSON settings, never geometry). The row's older 2D
 * columns are no longer used by the app (the 2D avatar was removed on 2026-12-10); they keep their data and their defaults. Row Level Security of `avatars` applies unchanged (only the owner writes).
 *
 * If the database update that adds the column is not live yet, PostgREST answers "column not found": the service reports
 * `not_available` and the screen keeps the look on the device instead (it never fails silently).
 */
export type CreatorDbClient = Pick<SupabaseClient, 'from'>;

export interface CreatorConfigService {
  readonly source: 'supabase' | 'mock';
  load(userId: string): Promise<ServiceResult<{ config: AvatarCreatorConfig; name: string } | null>>;
  save(input: { userId: string; config: AvatarCreatorConfig; name: string }): Promise<ServiceResult<true>>;
}

/** PostgREST / Postgres answers that mean "the creator_config column does not exist (yet)". */
export function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === 'PGRST204' || error.code === '42703' || /creator_config/.test(error.message ?? '');
}

/** The stored document: the creator config plus the character name (both in one jsonb value). */
export function toStoredDocument(config: AvatarCreatorConfig, name: string): Record<string, unknown> {
  return { ...serializeCreatorConfig(config), name: name.slice(0, 40) };
}

export function fromStoredDocument(raw: unknown): { config: AvatarCreatorConfig; name: string } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = typeof (raw as { name?: unknown }).name === 'string' ? (raw as { name: string }).name : '';
  return { config: normalizeCreatorConfig(raw), name };
}

/** Required columns of `public.avatars` from the removed 2D avatar, filled for a new 3D-only row (they pass the table's checks). */
export function creatorRowDefaults(config: AvatarCreatorConfig): { character_type: string; body_model_id: string } {
  return { character_type: 'creator3d', body_model_id: `creator3d.${config.sex}` }; // i18n-ignore: stored codes, never shown
}

const unavailable = <T>() => fail<T>('not_available', 'creator_config column missing'); // i18n-ignore: code only, the screen shows its own text

export class SupabaseCreatorConfigService implements CreatorConfigService {
  readonly source = 'supabase' as const;
  private readonly client: CreatorDbClient;

  constructor(client: CreatorDbClient) {
    this.client = client;
  }

  async load(userId: string): Promise<ServiceResult<{ config: AvatarCreatorConfig; name: string } | null>> {
    try {
      const { data, error } = await this.client.from('avatars').select('creator_config').eq('user_id', userId).maybeSingle();
      if (error) return isMissingColumn(error) ? unavailable() : failure(error);
      return ok(fromStoredDocument((data as { creator_config?: unknown } | null)?.creator_config));
    } catch (error) {
      return failure(error);
    }
  }

  async save({ userId, config, name }: { userId: string; config: AvatarCreatorConfig; name: string }): Promise<ServiceResult<true>> {
    if (creatorConfigBytes(config) > CREATOR_CONFIG_MAX_BYTES) return fail('too_large', 'creator_config too large'); // i18n-ignore: code only
    const doc = toStoredDocument(config, name);
    try {
      const existing = await this.client.from('avatars').select('id').eq('user_id', userId).maybeSingle();
      if (existing.error) return failure(existing.error);
      if (existing.data) {
        const { error } = await this.client.from('avatars').update({ creator_config: doc }).eq('user_id', userId);
        if (error) return isMissingColumn(error) ? unavailable() : failure(error);
        return ok(true);
      }
      // No avatar row yet: create it. The two required legacy columns get fixed values that mark a 3D-only row.
      const { error } = await this.client.from('avatars').insert({ ...creatorRowDefaults(config), user_id: userId, creator_config: doc });
      if (error?.code === '23505') {
        const retry = await this.client.from('avatars').update({ creator_config: doc }).eq('user_id', userId);
        if (retry.error) return isMissingColumn(retry.error) ? unavailable() : failure(retry.error);
        return ok(true);
      }
      if (error) return isMissingColumn(error) ? unavailable() : failure(error);
      return ok(true);
    } catch (error) {
      return failure(error);
    }
  }
}

/** Demo mode (no Supabase configured): kept in memory for the app session. */
export class MockCreatorConfigService implements CreatorConfigService {
  readonly source = 'mock' as const;
  private readonly store = new Map<string, Record<string, unknown>>();

  load(userId: string): Promise<ServiceResult<{ config: AvatarCreatorConfig; name: string } | null>> {
    return Promise.resolve(ok(fromStoredDocument(this.store.get(userId))));
  }

  save({ userId, config, name }: { userId: string; config: AvatarCreatorConfig; name: string }): Promise<ServiceResult<true>> {
    this.store.set(userId, toStoredDocument(config, name));
    return Promise.resolve(ok(true));
  }
}

function failure<T>(error: unknown): ServiceResult<T> {
  const mapped = mapAvatarError(error);
  return fail<T>(mapped.code, mapped.message);
}
