import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { ROUTES } from '@/core/config';
import { useAuthState, useCurrentUserId } from '@/features/account/public';

import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { needsCreatorOnboarding } from '../creator3d/services/onboarding';

const promptedThisSession = new Set<string>();

/**
 * Everyone has a 3D avatar: a signed-in account without one is sent to the 3D creator in its required mode (it cannot be left
 * until the avatar is saved). Real accounts only (demo mode is not onboarded), at most once per app session, and only after the
 * saved look was read successfully (a failed check never traps anyone; the next start asks again).
 */
export function useAvatarOnboardingRedirect(): void {
  const router = useRouter();
  const { status } = useAuthState();
  const userId = useCurrentUserId();
  const creator = useMyCreatorAvatar();
  const needed = needsCreatorOnboarding({
    signedIn: status === 'signedIn' && userId !== null,
    status: creator.isPending ? 'pending' : creator.isError ? 'error' : 'success',
    hasCreator: !!creator.data,
  });
  useEffect(() => {
    if (!needed || userId === null || promptedThisSession.has(userId)) return;
    promptedThisSession.add(userId);
    router.push(`${ROUTES.avatarCreator}?required=1`);
  }, [needed, userId, router]);
}
