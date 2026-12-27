import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

import { canBlurBehind, resolveGlassMode, type GlassIntensity, type GlassMode } from './glass';
import { BlurViewNative, systemHasLiquidGlass } from './glassModules';

interface GlassState {
  mode: GlassMode;
  intensity: GlassIntensity;
  /** A press-and-hold menu blurs the screen behind it, whatever the glass setting says. */
  blurBehind: boolean;
}

const GlassContext = createContext<GlassState>({ mode: 'flat', intensity: 'regular', blurBehind: false });

/** Decides the glass look once for the whole app (device, setting, "Reduce Transparency") so every surface agrees and no surface listens on its own. */
export function GlassProvider({ children }: { children: ReactNode }) {
  const setting = useSettingsStore((s) => s.glassSetting);
  const intensity = useSettingsStore((s) => s.glassIntensity);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const nativeGlass = useMemo(() => systemHasLiquidGlass(), []);

  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    let live = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((v) => live && setReduceTransparency(v));
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  const value = useMemo<GlassState>(
    () => {
      const mode = resolveGlassMode({ os: Platform.OS, nativeGlass, reduceTransparency }, setting);
      // No blur module in this app build: the look steps down to flat.
      return { mode: mode === 'blur' && !BlurViewNative ? 'flat' : mode, intensity, blurBehind: BlurViewNative !== null && canBlurBehind({ os: Platform.OS, reduceTransparency }) };
    },
    [nativeGlass, reduceTransparency, setting, intensity],
  );
  return <GlassContext.Provider value={value}>{children}</GlassContext.Provider>;
}

const FLAT: GlassState = { mode: 'flat', intensity: 'regular', blurBehind: false };

/** Solid surfaces below this point: a game look paints its own controls (`GameLookProvider`), glass would tint them with the system's colours. */
export function FlatGlassProvider({ children }: { children: ReactNode }) {
  return <GlassContext.Provider value={FLAT}>{children}</GlassContext.Provider>;
}

/** The glass look in use: `native` (iOS 26+), `blur`, or `flat`, and the chosen intensity. */
export function useGlass(): GlassState {
  return useContext(GlassContext);
}
