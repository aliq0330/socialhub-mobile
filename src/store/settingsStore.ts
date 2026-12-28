import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isGlassIntensity, isGlassSetting, type GlassIntensity, type GlassSetting } from '@/core/theme/glass';

export type ThemePreference = 'dark' | 'light' | 'system';
/** 3D quality: `auto` starts at medium (very low on an old phone) and steps down when frames drop (src/features/world/rendering/three/quality.ts). */
export type GraphicsQuality = 'auto' | 'verylow' | 'low' | 'medium' | 'high';
const QUALITIES: readonly unknown[] = ['auto', 'verylow', 'low', 'medium', 'high'] satisfies GraphicsQuality[];
/** The same choice for the map and the homes, whose lowest level is "low". */
export const viewQuality = (q: GraphicsQuality): Exclude<GraphicsQuality, 'verylow'> => (q === 'verylow' ? 'low' : q);

interface SettingsState {
  themePreference: ThemePreference;
  /** Explicit user choices that override each module's `defaultEnabled`. */
  moduleOverrides: Record<string, boolean>;
  /** Anonymous usage analytics (docs/ANALYTICS_SPECIFICATION.md). On by default; the person can switch it off in Settings. */
  analyticsEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  /** Liquid Glass: `auto` = the best look the device offers, `on` = also the (experimental) Android blur, `off` = flat surfaces. */
  glassSetting: GlassSetting;
  glassIntensity: GlassIntensity;
  /** iOS only: real UIKit tab bar and sheets (Liquid Glass drawn by the system). Off by default; read once at start (docs/LIQUID-GLASS.md). */
  nativeUi: boolean;
  setThemePreference: (preference: ThemePreference) => void;
  setModuleOverride: (moduleId: string, enabled: boolean) => void;
  clearModuleOverrides: () => void;
  setAnalyticsEnabled: (enabled: boolean) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setGlassSetting: (setting: GlassSetting) => void;
  setGlassIntensity: (intensity: GlassIntensity) => void;
  setNativeUi: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      themePreference: 'dark',
      moduleOverrides: {},
      analyticsEnabled: true,
      graphicsQuality: 'auto',
      glassSetting: 'auto',
      glassIntensity: 'regular',
      nativeUi: false,
      setThemePreference: (themePreference) => set({ themePreference }),
      setModuleOverride: (moduleId, enabled) =>
        set((state) => ({ moduleOverrides: { ...state.moduleOverrides, [moduleId]: enabled } })),
      clearModuleOverrides: () => set({ moduleOverrides: {} }),
      setAnalyticsEnabled: (analyticsEnabled) => set({ analyticsEnabled }),
      setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
      setGlassSetting: (glassSetting) => set({ glassSetting }),
      setGlassIntensity: (glassIntensity) => set({ glassIntensity }),
      setNativeUi: (nativeUi) => set({ nativeUi }),
    }),
    {
      name: 'socialhub.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themePreference: state.themePreference,
        moduleOverrides: state.moduleOverrides,
        analyticsEnabled: state.analyticsEnabled,
        graphicsQuality: state.graphicsQuality,
        glassSetting: state.glassSetting,
        glassIntensity: state.glassIntensity,
        nativeUi: state.nativeUi,
      }),
      // A stored value that is not one of ours (older app, hand-edited) falls back to the default instead of breaking the look.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<SettingsState>;
        return {
          ...current,
          ...saved,
          graphicsQuality: QUALITIES.includes(saved.graphicsQuality) ? saved.graphicsQuality! : current.graphicsQuality,
          glassSetting: isGlassSetting(saved.glassSetting) ? saved.glassSetting : current.glassSetting,
          glassIntensity: isGlassIntensity(saved.glassIntensity) ? saved.glassIntensity : current.glassIntensity,
          nativeUi: saved.nativeUi === true,
        };
      },
    },
  ),
);
