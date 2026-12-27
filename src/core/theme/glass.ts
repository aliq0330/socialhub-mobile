// Liquid Glass: the pure rules (no React Native imports, so they run under `node --test`).
//
// Three looks, chosen once per device and shared by every glass surface:
//   native  iOS 26+: the system's own Liquid Glass (`expo-glass-effect`), drawn by the OS.
//   blur    a real backdrop blur plus a thin translucent fill: older iPhones and the web, or Android when the person turned glass on.
//   flat    a translucent solid surface without any blur: the default on Android, and the answer to "Reduce Transparency" or glass off.

export type GlassSetting = 'auto' | 'on' | 'off';
export type GlassIntensity = 'soft' | 'regular' | 'strong';
export type GlassMode = 'native' | 'blur' | 'flat';
export type GlassRole = 'bar' | 'sheet' | 'control';

export interface GlassEnv {
  os: string;
  /** `isLiquidGlassAvailable()` and `isGlassEffectAPIAvailable()` both true (iOS 26+ with the API present). */
  nativeGlass: boolean;
  /** iOS "Reduce Transparency" accessibility setting. */
  reduceTransparency: boolean;
}

export const GLASS_SETTINGS: readonly GlassSetting[] = ['auto', 'on', 'off'];
export const GLASS_INTENSITIES: readonly GlassIntensity[] = ['soft', 'regular', 'strong'];

export function isGlassSetting(v: unknown): v is GlassSetting {
  return typeof v === 'string' && (GLASS_SETTINGS as readonly string[]).includes(v);
}
export function isGlassIntensity(v: unknown): v is GlassIntensity {
  return typeof v === 'string' && (GLASS_INTENSITIES as readonly string[]).includes(v);
}

/**
 * Which look a device gets. "Reduce Transparency" and `off` always win. Android has no system glass and its blur is experimental and
 * costly on weak phones, so `auto` stays flat there; `on` turns the blur on.
 */
export function resolveGlassMode(env: GlassEnv, setting: GlassSetting): GlassMode {
  if (setting === 'off' || env.reduceTransparency) return 'flat';
  if (env.os === 'ios') return env.nativeGlass ? 'native' : 'blur';
  if (env.os === 'web') return 'blur';
  return setting === 'on' ? 'blur' : 'flat';
}

/**
 * Whether the screen behind a press-and-hold menu can be blurred. That blur is what tells the menu from the screen, not a glass surface, so
 * the glass setting does not turn it off. "Reduce Transparency" does (iOS would paint the blur solid), and Android has no blur across windows.
 */
export function canBlurBehind(env: Pick<GlassEnv, 'os' | 'reduceTransparency'>): boolean {
  return (env.os === 'ios' || env.os === 'web') && !env.reduceTransparency;
}

/** `#RRGGBB` + alpha 0..1 to `rgba(...)`. Anything that is not a 6-digit hex is returned unchanged. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(a * 1000) / 1000})`;
}

export interface GlassSpec {
  /** Backdrop blur 0..100 (`expo-blur` intensity). 0 = none. */
  blur: number;
  /** Alpha of the tint fill laid over the blur (`blur`) or of the solid surface (`flat`). */
  fillAlpha: number;
  /** Alpha of the 1 px edge. */
  edgeAlpha: number;
  /** System glass flavour for `native`. */
  nativeStyle: 'regular' | 'clear';
  /** Extra tint over the native glass so text stays readable on strong intensity (0 = none). */
  nativeTintAlpha: number;
}

const BLUR = { soft: 38, regular: 62, strong: 90 } as const;
// Fill over the blur: light themes need a whiter wash than dark ones to keep dark text readable.
const FILL_BLUR_DARK = { soft: 0.06, regular: 0.1, strong: 0.2 } as const;
const FILL_BLUR_LIGHT = { soft: 0.4, regular: 0.55, strong: 0.7 } as const;
// Flat: nearly opaque on purpose; there is no blur to keep text readable over busy content.
const FILL_FLAT = { soft: 0.88, regular: 0.94, strong: 0.98 } as const;

/** The numbers behind one glass surface. Pure: the same inputs give the same look, which `glass.test.ts` pins. */
export function glassSpec(mode: GlassMode, intensity: GlassIntensity, isDark: boolean, role: GlassRole): GlassSpec {
  // A sheet covers a lot of the screen and carries forms: it is always a little denser than a small control.
  const denser = role === 'sheet' ? 1 : 0;
  const level: GlassIntensity = denser && intensity === 'soft' ? 'regular' : intensity;
  if (mode === 'native') {
    return { blur: 0, fillAlpha: 0, edgeAlpha: 0, nativeStyle: intensity === 'soft' && role !== 'sheet' ? 'clear' : 'regular', nativeTintAlpha: intensity === 'strong' ? 0.25 : role === 'sheet' ? 0.12 : 0 };
  }
  if (mode === 'blur') {
    return { blur: BLUR[level], fillAlpha: (isDark ? FILL_BLUR_DARK : FILL_BLUR_LIGHT)[level], edgeAlpha: isDark ? 0.16 : 0.7, nativeStyle: 'regular', nativeTintAlpha: 0 };
  }
  return { blur: 0, fillAlpha: FILL_FLAT[level], edgeAlpha: isDark ? 0.1 : 0.6, nativeStyle: 'regular', nativeTintAlpha: 0 };
}

export interface LiteGlass {
  /** Alpha of the wash on a small control. */
  fillAlpha: number;
  edgeAlpha: number;
}

/**
 * Small controls (chips, the segmented well) never get a native glass view each (a list can hold dozens): they get only a thin
 * wash and edge that matches the glass around them. `null` = flat look, the control keeps its normal solid style.
 */
export function liteGlass(mode: GlassMode, intensity: GlassIntensity, isDark: boolean): LiteGlass | null {
  if (mode === 'flat') return null;
  const k = intensity === 'soft' ? 0.75 : intensity === 'strong' ? 1.35 : 1;
  return { fillAlpha: Math.min(0.9, (isDark ? 0.08 : 0.5) * k), edgeAlpha: Math.min(1, (isDark ? 0.16 : 0.7) * k) };
}
