import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';

interface SettingsState {
  themePreference: ThemePreference;
  /** Explicit user choices that override each module's `defaultEnabled`. */
  moduleOverrides: Record<string, boolean>;
  setThemePreference: (preference: ThemePreference) => void;
  setModuleOverride: (moduleId: string, enabled: boolean) => void;
  clearModuleOverrides: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'dark',
      moduleOverrides: {},
      setThemePreference: (themePreference) => set({ themePreference }),
      setModuleOverride: (moduleId, enabled) =>
        set((state) => ({ moduleOverrides: { ...state.moduleOverrides, [moduleId]: enabled } })),
      clearModuleOverrides: () => set({ moduleOverrides: {} }),
    }),
    {
      name: 'socialhub.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themePreference: state.themePreference,
        moduleOverrides: state.moduleOverrides,
      }),
    },
  ),
);
