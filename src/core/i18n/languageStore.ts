import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { resolveInitialLanguage, restoreLanguage, type Language } from './languages.ts';
import { setActiveLanguage } from './translate.ts';

/**
 * Where the language choice lives on the device.
 *
 * `chosen` is set ONLY when the user picks a language (or the signed-in account supplies theirs). It stays null when the app is
 * simply following the device language, so a later device-language change is still followed. `language` is what is shown now.
 */
interface LanguageState {
  chosen: Language | null;
  language: Language;
  /** ISO time of the explicit choice; compared with the account's copy when signing in. */
  chosenAt: string | null;
  /** The user picked a language. */
  choose: (language: Language, chosenAt?: string) => void;
}

function deviceLocales(): string[] {
  try {
    return getLocales().map((l) => l.languageTag);
  } catch {
    return [];
  }
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      chosen: null,
      language: resolveInitialLanguage({ chosen: null, deviceLocales: deviceLocales() }),
      chosenAt: null,
      choose: (language, chosenAt) => set({ chosen: language, language, chosenAt: chosenAt ?? new Date().toISOString() }),
    }),
    {
      name: 'socialhub.language.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ chosen: state.chosen, chosenAt: state.chosenAt }),
      // After loading from disk, recompute what to show: the stored choice, else the current device language.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const { choice, language } = restoreLanguage({ chosen: state.chosen, chosenAt: state.chosenAt }, deviceLocales());
        useLanguageStore.setState({ chosen: choice.chosen, chosenAt: choice.chosenAt, language });
      },
    },
  ),
);

// Keep the pure engine in step with the store, including the very first value.
setActiveLanguage(useLanguageStore.getState().language);
useLanguageStore.subscribe((state) => setActiveLanguage(state.language));
