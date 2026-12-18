import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';
/** 3D quality: `auto` starts at medium and steps down when frames drop (src/features/world/rendering/three/quality.ts). */
export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

interface SettingsState {
  themePreference: ThemePreference;
  /** Explicit user choices that override each module's `defaultEnabled`. */
  moduleOverrides: Record<string, boolean>;
  /** Anonymous usage analytics (docs/ANALYTICS_SPECIFICATION.md). On by default; the person can switch it off in Settings. */
  analyticsEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  setThemePreference: (preference: ThemePreference) => void;
  setModuleOverride: (moduleId: string, enabled: boolean) => void;
  clearModuleOverrides: () => void;
  setAnalyticsEnabled: (enabled: boolean) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'dark',
      moduleOverrides: {},
      analyticsEnabled: true,
      graphicsQuality: 'auto',
      setThemePreference: (themePreference) => set({ themePreference }),
      setModuleOverride: (moduleId, enabled) =>
        set((state) => ({ moduleOverrides: { ...state.moduleOverrides, [moduleId]: enabled } })),
      clearModuleOverrides: () => set({ moduleOverrides: {} }),
      setAnalyticsEnabled: (analyticsEnabled) => set({ analyticsEnabled }),
      setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
    }),
    {
      name: 'socialhub.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themePreference: state.themePreference,
        moduleOverrides: state.moduleOverrides,
        analyticsEnabled: state.analyticsEnabled,
        graphicsQuality: state.graphicsQuality,
      }),
    },
  ),
);
