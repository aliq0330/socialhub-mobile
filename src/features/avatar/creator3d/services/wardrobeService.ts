import { supabase } from '@/services/supabase/client';

import { BOUTIQUE } from '../engine/boutique';
import { isClothId } from '../engine/clothes';
import type { ClothId } from '../engine/types';

/** The bought clothes of the account (supabase/migrations/20270217000000_weddings.sql). */
export interface Bought {
  owned: readonly ClothId[];
  prices: Readonly<Partial<Record<ClothId, number>>>;
}

export function readWardrobe(v: unknown): Bought {
  const o = (v ?? {}) as { owned?: unknown; prices?: unknown };
  const prices: Partial<Record<ClothId, number>> = {};
  for (const [id, price] of Object.entries((o.prices ?? {}) as Record<string, unknown>)) if (isClothId(id) && typeof price === 'number') prices[id] = price;
  return { owned: (Array.isArray(o.owned) ? o.owned : []).filter(isClothId), prices };
}

/** Without a server nothing can be bought, and nothing has to be. */
const NO_SHOP: Bought = { owned: Object.keys(BOUTIQUE) as ClothId[], prices: {} };

export const wardrobeService = {
  /** Null: the shop is not there yet (an older database); its clothes are not offered then. */
  async mine(): Promise<Bought | null> {
    if (!supabase) return NO_SHOP;
    const { data, error } = await supabase.rpc('wardrobe_mine');
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') return null;
      throw new Error(error.message);
    }
    return readWardrobe(data);
  },
  async buy(garment: ClothId, request: string, expected: number): Promise<{ bought: Bought } | { code: string }> {
    if (!supabase) return { bought: NO_SHOP };
    try {
      const { data, error } = await supabase.rpc('wardrobe_buy', { garment, request, expected });
      return error ? { code: error.message.trim() } : { bought: readWardrobe(data) };
    } catch {
      return { code: 'network' };
    }
  },
};
