import type { SupabaseClient } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';
import { fail, ok, type ServiceResult } from '@/shared/utils/result';

import { mapRewardError } from '../engine/errors';
import { mapRewardsSummary } from '../engine/mappers';
import type { RewardsSummary } from '../types';

/**
 * Rewards (SocialHub Racing phase 6). The server books every reward when a race completes; the app only reads its own progress
 * (rewards_me) and asks to spend coins (rewards_unlock). Without a backend there is no service: the profile shows a marked demo.
 */
export interface RewardsService {
  getSummary(): Promise<RewardsSummary>;
  unlock(itemId: string): Promise<ServiceResult<{ coins: number }>>;
}

export class SupabaseRewardsService implements RewardsService {
  private readonly client: Pick<SupabaseClient, 'rpc'>;

  constructor(client: Pick<SupabaseClient, 'rpc'>) {
    this.client = client;
  }

  async getSummary(): Promise<RewardsSummary> {
    const { data, error } = await this.client.rpc('rewards_me');
    if (error) throw new Error(mapRewardError(error).message);
    return mapRewardsSummary(data);
  }

  async unlock(itemId: string): Promise<ServiceResult<{ coins: number }>> {
    try {
      const { data, error } = await this.client.rpc('rewards_unlock', { item: itemId });
      if (error) {
        const e = mapRewardError(error);
        return fail(e.code, e.message);
      }
      const coins = (data as { coins?: unknown } | null)?.coins;
      return ok({ coins: typeof coins === 'number' ? coins : 0 });
    } catch (error) {
      const e = mapRewardError(error);
      return fail(e.code, e.message);
    }
  }
}

/** The one place that chooses the backend; null = no backend (demo only). */
export const rewardsService: RewardsService | null =
  isSupabaseConfigured && supabase && supabaseConfig.configured ? new SupabaseRewardsService(supabase) : null;
