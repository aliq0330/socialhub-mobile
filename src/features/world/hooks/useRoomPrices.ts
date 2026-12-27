import { useQuery } from '@tanstack/react-query';

import { useEconomyMe } from '@/features/rewards';

import { useWorldContext } from './useWorldContext';

/** A room in the house is free and has no clock. */
export const costsNothing = (venueId: string): boolean => venueId === 'home';

/** What the venues ask coins for, and how many I have. `prices` is null while nothing costs coins (demo, older database). */
export function useRoomPrices(enabled = true): { prices: Record<string, number> | null; pending: boolean; balance: number } {
  const { services, live, me } = useWorldContext();
  const wallet = useEconomyMe();
  const q = useQuery({
    queryKey: ['world', services.mode, 'prices', me.userId],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const r = await services.extras.prices();
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
  });
  return { prices: q.data ?? null, pending: live && q.isPending, balance: wallet.data?.wallet.balance ?? 0 };
}

/** The price of a room for so many hours. */
export const hoursPrice = (prices: Record<string, number> | null, hours: number): number | null => prices?.[`room_${hours}`] ?? null;
