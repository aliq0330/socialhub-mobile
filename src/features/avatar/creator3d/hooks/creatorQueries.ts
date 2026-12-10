import { useQuery } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import type { ServiceError, ServiceResult } from '@/shared/utils';

import type { AvatarCreatorConfig } from '../engine/types';
import { creatorConfigService } from '../services';

export class AvatarServiceFailure extends Error {
  readonly code: string;
  constructor(error: ServiceError) {
    super(error.message);
    this.name = 'AvatarServiceFailure'; // i18n-ignore: error class name, never shown
    this.code = error.code;
  }
}

async function unwrapAvatarResult<T>(promise: Promise<ServiceResult<T>>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw new AvatarServiceFailure(result.error);
  return result.value;
}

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
