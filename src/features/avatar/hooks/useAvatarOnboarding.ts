import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useAuthState, useCurrentUserId } from '@/features/account/public';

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
 * Sends a newly signed-up user to the avatar creator once. Real accounts only (demo mode is not
 * onboarded), at most once per app session so the back button can never trap anyone in the flow,
 * and never again after "Skip for now".
 */
export function useAvatarOnboardingRedirect(): void {
  const router = useRouter();
  const { status } = useAuthState();
  const userId = useCurrentUserId();
  const { shouldPrompt } = useAvatarOnboarding();
  useEffect(() => {
    if (status !== 'signedIn' || userId === null || !shouldPrompt || promptedThisSession.has(userId)) return;
    promptedThisSession.add(userId);
    router.push('/avatar');
  }, [status, userId, shouldPrompt, router]);
}
