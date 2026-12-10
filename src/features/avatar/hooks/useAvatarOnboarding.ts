import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { ROUTES } from '@/core/config';
import { useAuthState, useCurrentUserId } from '@/features/account/public';

import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { needsCreatorOnboarding } from '../creator3d/services/onboarding';

import { useAvatarDraftStore } from '../store/avatarDraftStore';
import { shouldPromptOnboarding } from '../store/draftLogic';

import { useMyAvatar } from './avatarQueries';

/**
 * Whether to send the user to the avatar creator right after their first sign-up.
 * Only when no avatar exists, and never again once skipped.
 * A failed check never traps the user in the flow: it just does not prompt.
 */
export function useAvatarOnboarding(): { shouldPrompt: boolean; skip: () => void } {
  const userId = useCurrentUserId();
  const avatar = useMyAvatar();
  const skipped = useAvatarDraftStore((s) => (userId ? s.onboardingSkipped[userId] === true : true));
  const skipOnboarding = useAvatarDraftStore((s) => s.skipOnboarding);
  const hasAvatar = avatar.isError ? null : avatar.isPending ? null : avatar.data !== null && avatar.data !== undefined;
  return {
    shouldPrompt: userId !== null && shouldPromptOnboarding({ hasAvatar, skipped, loading: avatar.isPending }),
    skip: () => {
      if (userId) skipOnboarding(userId);
    },
  };
}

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
