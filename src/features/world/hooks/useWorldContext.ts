import { useEffect, useMemo } from 'react';

import { useModuleRegistryVersion } from '@/core/modules';

import { useAuthState } from '@/features/account/public';
import { useCurrentUserStore } from '@/store/currentUserStore';

import type { PlayerInfo } from '../engine/types';
import { syncWorldLayoutExtensions } from '../layouts';
import { canUseLiveWorld, getWorldServices, type WorldServices } from '../services';
import { translate } from '../../../core/i18n/translate.ts';

export interface WorldContext {
  services: WorldServices;
  me: PlayerInfo;
  /** True when the real backend is used. False = simulated demo world. */
  live: boolean;
}

/** Who I am and which backend the world uses (real Supabase for signed-in accounts, demo otherwise). */
export function useWorldContext(): WorldContext {
  const auth = useAuthState();
  const user = useCurrentUserStore((s) => s.user);
  const moduleVersion = useModuleRegistryVersion();
  useEffect(() => {
    syncWorldLayoutExtensions();
  }, [moduleVersion]);
  const userId = user?.id ?? 'anonymous';
  const live = canUseLiveWorld(auth.status === 'signedIn' && user?.source === 'account');
  return useMemo(() => {
    const services = getWorldServices(live ? 'live' : 'demo', userId);
    const me: PlayerInfo = {
      userId,
      username: user?.username ?? 'you',
      displayName: user?.displayName ?? translate('common.shared.you'),
      avatarUrl: user?.avatarUrl ?? null,
      isHost: false,
      isModerator: false,
      muted: false,
    };
    return { services, me, live };
  }, [live, userId, user?.username, user?.displayName, user?.avatarUrl]);
}
