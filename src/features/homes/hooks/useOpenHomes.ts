import { useQuery } from '@tanstack/react-query';

import { useWorldContext } from '@/features/world';

import { homeServiceFor, type OpenHome } from '../services';

/** Homes that let me in: friends' first, then those open to everyone. Empty without an account, and while the server does not know homes. */
export function useOpenHomes() {
  const { live, me } = useWorldContext();
  return useQuery<OpenHome[]>({
    queryKey: ['homes', 'open', me.userId, live],
    enabled: live,
    staleTime: 60_000,
    queryFn: async () => {
      const r = await homeServiceFor(live, { id: me.userId, name: me.displayName }).open();
      if (r.ok) return r.value;
      if (r.code === 'missing') return [];
      throw new Error(r.message);
    },
  });
}
