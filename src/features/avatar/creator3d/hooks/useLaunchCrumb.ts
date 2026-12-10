import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { LaunchCrumb } from '../engine/launchGuard';
import { readCrumb } from '../services/launchGuardStore';

/** The breadcrumb of a creator launch that never finished (null when the last one was fine). Re-read whenever the screen is shown. */
export function useLaunchCrumb(): LaunchCrumb | null {
  const [crumb, setCrumb] = useState<LaunchCrumb | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void readCrumb().then((c) => {
        if (alive) setCrumb(c);
      });
      return () => {
        alive = false;
      };
    }, []),
  );
  return crumb;
}
