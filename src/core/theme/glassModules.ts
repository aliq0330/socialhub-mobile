import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import type { BlurViewProps } from 'expo-blur';
import type { GlassViewProps } from 'expo-glass-effect';

// The two native modules are loaded defensively: if the installed app (Expo Go or a build) does not contain one of them, the glass
// look falls back (system glass -> blur -> flat) instead of crashing the whole app at import time. The owner tests only on a phone.

function load<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}

/* eslint-disable @typescript-eslint/no-require-imports */
export const BlurViewNative: ComponentType<BlurViewProps> | null = load(() => (require('expo-blur') as typeof import('expo-blur')).BlurView);
export const GlassViewNative: ComponentType<GlassViewProps> | null = Platform.OS === 'ios' ? load(() => (require('expo-glass-effect') as typeof import('expo-glass-effect')).GlassView) : null;

/** iOS 26+ with the system glass API present (some early iOS 26 builds lack it and would crash on use). */
export function systemHasLiquidGlass(): boolean {
  if (Platform.OS !== 'ios' || !GlassViewNative) return false;
  return (
    load(() => {
      const m = require('expo-glass-effect') as typeof import('expo-glass-effect');
      return m.isLiquidGlassAvailable() && m.isGlassEffectAPIAvailable();
    }) === true
  );
}
/* eslint-enable @typescript-eslint/no-require-imports */
