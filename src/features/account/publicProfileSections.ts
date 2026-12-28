import type { ComponentType } from 'react';
import { useMemo } from 'react';

import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';

/** Extension point: other modules add sections to another person's profile page without account importing them. */
export const PUBLIC_PROFILE_EXTENSION = 'account.publicProfile';

export interface PublicProfileSectionProps {
  userId: string;
  username: string;
  isMine: boolean;
}

export interface PublicProfileSection {
  id: string;
  /** Lower renders first. */
  order: number;
  /**
   * Where the page puts it: `hero` stands in front of the name at the top, `actions` are the buttons side by side under
   * the numbers, `badge` stands under the name, `menu` is behind the "more" button. Without it the section follows in the page.
   */
  area?: 'hero' | 'badge' | 'actions' | 'menu';
  component: ComponentType<PublicProfileSectionProps>;
}

export function usePublicProfileSections(): PublicProfileSection[] {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<PublicProfileSection>(PUBLIC_PROFILE_EXTENSION).sort((a, b) => a.order - b.order),
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
}
