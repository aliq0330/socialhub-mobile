import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AvatarConfig } from '../domain/types';

import { EMPTY_DRAFT_STATE, markOnboardingSkipped, parsePersisted, putDraft, removeDraft, type DraftState } from './draftLogic';

interface DraftStore extends DraftState {
  saveDraft: (userId: string, config: AvatarConfig) => void;
  clearDraft: (userId: string) => void;
  skipOnboarding: (userId: string) => void;
}

/** Local draft so an unfinished (or unsent, offline) avatar survives closing the app. */
export const useAvatarDraftStore = create<DraftStore>()(
  persist(
    (set) => ({
      ...EMPTY_DRAFT_STATE,
      saveDraft: (userId, config) => set((s) => putDraft(s, userId, config, new Date().toISOString())),
      clearDraft: (userId) => set((s) => removeDraft(s, userId)),
      skipOnboarding: (userId) => set((s) => markOnboardingSkipped(s, userId)),
    }),
    {
      name: 'socialhub.avatar.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ drafts: s.drafts, onboardingSkipped: s.onboardingSkipped }),
      merge: (persisted, current) => ({ ...current, ...parsePersisted(persisted) }),
    },
  ),
);
