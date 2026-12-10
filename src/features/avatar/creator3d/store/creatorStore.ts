import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { OrbitState } from '../engine/camera';
import type { AvatarCreatorConfig } from '../engine/types';

import { EMPTY_CREATOR_LOCAL, addFavourite, parseCreatorLocal, removeFavourite, type CreatorLocalState } from './creatorLocal';

interface CreatorStore extends CreatorLocalState {
  setDraft: (config: AvatarCreatorConfig, name: string) => void;
  markSaved: (config: AvatarCreatorConfig, name: string, at: string) => void;
  addFavourite: (config: AvatarCreatorConfig, name: string, at: string) => boolean;
  removeFavourite: (id: string) => void;
  setSavedView: (view: OrbitState | null) => void;
}

/**
 * The creator on this device: the draft (so nothing is lost when the app closes), the last saved look, up to 5 favourites and
 * a saved camera angle. Saving to the account (`avatars.creator_config`) is a separate step, see `creatorService`.
 */
export const useCreatorStore = create<CreatorStore>()(
  persist(
    (set, get) => ({
      ...EMPTY_CREATOR_LOCAL,
      setDraft: (config, name) => set({ draft: config, name }),
      markSaved: (config, name, at) => set({ saved: config, name, savedAt: at, draft: config }),
      addFavourite: (config, name, at) => {
        const next = addFavourite(get(), config, name, at);
        if (!next) return false;
        set(next);
        return true;
      },
      removeFavourite: (id) => set((s) => removeFavourite(s, id)),
      setSavedView: (view) => set({ savedView: view }),
    }),
    {
      name: 'socialhub.avatarCreator.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ draft: s.draft, saved: s.saved, savedAt: s.savedAt, name: s.name, favourites: s.favourites, savedView: s.savedView }),
      merge: (persisted, current) => ({ ...current, ...parseCreatorLocal(persisted) }),
    },
  ),
);
