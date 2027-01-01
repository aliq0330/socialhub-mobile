import { useGlobalSearchParams, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { screenName } from '@/core/analytics';
import { noteStep } from '@/core/diagnostics';

import type { PageNow } from './services/moment';

let now: PageNow = { route: '', before: null, since: Date.now(), id: null };
export const pageNow = (): PageNow => (now.route ? now : { ...now, route: '/' });

/** Follows the pages for a report: route patterns only, and which game or venue a page is about; never whose page it is. */
export function usePageTrail(): void {
  const route = screenName(useSegments());
  const params = useGlobalSearchParams<{ gameId?: string; venueId?: string; id?: string }>();
  const id = params.gameId ?? params.venueId ?? (route.startsWith('/world/venue/') ? params.id : undefined) ?? null;
  useEffect(() => {
    now = { route, id: typeof id === 'string' ? id : null, before: now.route === route ? now.before : now.route || null, since: Date.now() };
    noteStep('page', route, now.id ?? undefined);
  }, [route, id]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') noteStep('away');
      else if (s === 'active') noteStep('back');
    });
    return () => sub.remove();
  }, []);
}
