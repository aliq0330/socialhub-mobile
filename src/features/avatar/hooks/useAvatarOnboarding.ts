import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { ROUTES } from '@/core/config';
import { useSafeBoot } from '@/core/diagnostics';
import { isWebGL2KnownUnsupported } from '@/core/gl';
import { useIsModuleAvailable } from '@/core/modules';
import { useAuthState, useCurrentUserId } from '@/features/account/public';

import { useMyCreatorAvatar } from '../creator3d/hooks/creatorQueries';
import { mayAutoOpenCreator } from '../creator3d/engine/launchGuard';
import { readCrumb, writeCrumb } from '../creator3d/services/launchGuardStore';
import { needsCreatorOnboarding } from '../creator3d/services/onboarding';

const promptedThisSession = new Set<string>();

/**
 * Everyone has a 3D avatar: a signed-in account without one is sent to the 3D creator in its required mode (it cannot be left
 * until the avatar is saved). Real accounts only (demo mode is not onboarded), at most once per app session, never after a creator launch that did not finish (crash guard), and only after the
 * saved look was read successfully (a failed check never traps anyone; the next start asks again).
 */
export function useAvatarOnboardingRedirect(): void {
  const router = useRouter();
  const { status } = useAuthState();
  const userId = useCurrentUserId();
  const creator = useMyCreatorAvatar();
  // Safe mode: the previous launch closed by itself during start-up, so the heavy 3D creator is not opened automatically now.
  const safeBoot = useSafeBoot();
  // While the avatar module is off (remotely or in the settings) the creator would only show "unavailable", so nobody is sent there.
  const switchedOff = !useIsModuleAvailable('avatar');
  const needed = needsCreatorOnboarding({
    signedIn: status === 'signedIn' && userId !== null,
    status: creator.isPending ? 'pending' : creator.isError ? 'error' : 'success',
    hasCreator: !!creator.data,
  }) && !switchedOff;
  useEffect(() => {
    if (!needed || userId === null || safeBoot !== false || promptedThisSession.has(userId)) return;
    promptedThisSession.add(userId);
    // A previous creator launch that never finished (the app was killed) must not be repeated automatically: the app would never
    // reach the home screen. The profile then says where it stopped and the user can still open the creator by hand.
    // A phone whose 3D views already found no WebGL 2 (Android drivers that only give OpenGL ES 2) cannot show the creator.
    void Promise.all([readCrumb(), isWebGL2KnownUnsupported()]).then(([previous, noWebGL2]) => {
      if (noWebGL2 || !mayAutoOpenCreator(previous)) return;
      writeCrumb('auto-open', true);
      router.push(`${ROUTES.avatarCreator}?required=1`);
    });
  }, [needed, userId, safeBoot, router]);
}
