import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AvatarCreatorConfig } from '../engine/types';

import { EMPTY_CREATOR_LOCAL, parseCreatorLocal, type CreatorLocalState } from './creatorLocal';

interface CreatorStore extends CreatorLocalState {
  setDraft: (config: AvatarCreatorConfig, name: string, owner: string) => void;
  markSaved: (config: AvatarCreatorConfig, name: string, at: string, owner: string) => void;
}

/**
 * The creator on this device: the draft (so nothing is lost when the app closes) and the last saved avatar. Saving to the
 * account (`avatars.creator_config`) is a separate step, see `creatorService`.
 */
export const useCreatorStore = create<CreatorStore>()(
  persist(
    (set) => ({
      ...EMPTY_CREATOR_LOCAL,
      // another person's saved avatar goes with the first draft of this one
      setDraft: (config, name, owner) => set((s) => ({ draft: config, name, owner, ...(s.owner === owner || s.owner === null ? null : { saved: null, savedAt: null }) })),
      markSaved: (config, name, at, owner) => set({ saved: config, name, savedAt: at, draft: config, owner }),
    }),
    {
      name: 'socialhub.avatarCreator.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ draft: s.draft, saved: s.saved, savedAt: s.savedAt, name: s.name, owner: s.owner }),
      merge: (persisted, current) => ({ ...current, ...parseCreatorLocal(persisted) }),
    },
  ),
);
