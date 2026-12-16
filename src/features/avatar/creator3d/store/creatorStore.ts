import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AvatarCreatorConfig } from '../engine/types';

import { EMPTY_CREATOR_LOCAL, parseCreatorLocal, type CreatorLocalState } from './creatorLocal';

interface CreatorStore extends CreatorLocalState {
  setDraft: (config: AvatarCreatorConfig, name: string) => void;
  markSaved: (config: AvatarCreatorConfig, name: string, at: string) => void;
}

/**
 * The creator on this device: the draft (so nothing is lost when the app closes) and the last saved avatar. Saving to the
 * account (`avatars.creator_config`) is a separate step, see `creatorService`.
 */
export const useCreatorStore = create<CreatorStore>()(
  persist(
    (set) => ({
      ...EMPTY_CREATOR_LOCAL,
      setDraft: (config, name) => set({ draft: config, name }),
      markSaved: (config, name, at) => set({ saved: config, name, savedAt: at, draft: config }),
    }),
    {
      name: 'socialhub.avatarCreator.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ draft: s.draft, saved: s.saved, savedAt: s.savedAt, name: s.name }),
      merge: (persisted, current) => ({ ...current, ...parseCreatorLocal(persisted) }),
    },
  ),
);
