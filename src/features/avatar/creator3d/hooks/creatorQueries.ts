import { useQuery } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import type { AvatarCreatorConfig } from '../engine/types';
import { creatorConfigService } from '../services';
import { unwrapAvatarResult } from '../../hooks/avatarQueries';

export interface CreatorAvatar {
  config: AvatarCreatorConfig;
  name: string;
}

export const creatorKeys = {
  of: (userId: string) => ['avatar', 'creator', userId] as const,
};

/**
 * Anyone's saved 3D avatar (`avatars.creator_config`): null when they have none yet or you may not see it (the database decides,
 * with the same privacy rules as the profile).
 */
export function useCreatorAvatarOf(userId: string | null) {
  return useQuery<CreatorAvatar | null>({
    queryKey: creatorKeys.of(userId ?? 'none'),
    queryFn: () => unwrapAvatarResult(creatorConfigService.load(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useMyCreatorAvatar() {
  return useCreatorAvatarOf(useCurrentUserId());
}
