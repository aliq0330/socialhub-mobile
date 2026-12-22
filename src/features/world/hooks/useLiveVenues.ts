import { useQuery } from '@tanstack/react-query';

import { useAuthState, useCurrentUserId } from '@/features/account/public';

import { fetchLiveVenues, type LiveVenue } from '../services/liveVenues';

const EMPTY: Record<string, LiveVenue> = {};

/** People and friends per venue, refreshed every half minute while a screen shows them. */
export function useLiveVenues(): Record<string, LiveVenue> {
  const { status } = useAuthState();
  const userId = useCurrentUserId();
  const query = useQuery({
    queryKey: ['world', 'live-venues', userId ?? 'none'],
    queryFn: fetchLiveVenues,
    enabled: status === 'signedIn' && userId !== null,
    refetchInterval: 30_000,
  });
  return query.data ?? EMPTY;
}
