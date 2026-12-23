import { useQuery } from '@tanstack/react-query';

import { useWorldContext } from '@/features/world';

import { miniOf, type Mini } from '../engine/mini';
import { homeServiceFor } from '../services';

/** My own home seen from far away, made of its saved plan. `version`: ask again when the home has another one. Null: no home yet. */
export function useMyMini(enabled: boolean, version: number | null): { mini: Mini; version: number; name: string } | null | undefined {
  const { live, me } = useWorldContext();
  const q = useQuery({
    queryKey: ['homes', 'mini', me.userId, live, version],
    enabled,
    staleTime: live ? 5 * 60_000 : 0,
    queryFn: async () => {
      const r = await homeServiceFor(live, { id: me.userId, name: me.displayName }).mine();
      if (!r.ok) throw new Error(r.message);
      return r.value ? { mini: miniOf(r.value.doc), version: r.value.version, name: r.value.name } : null;
    },
  });
  return q.data;
}
