import { demoUser } from '@/core/mock/currentUser';
import { delay } from '@/shared/utils';

import type { AvatarLoadout } from '../types';

export interface AvatarService {
  getLoadout(): Promise<AvatarLoadout>;
}

export const mockAvatarService: AvatarService = {
  getLoadout: () => delay({ name: demoUser.displayName, ownedItems: 6, totalItems: 48 }, 300),
};

export const avatarService: AvatarService = mockAvatarService;
