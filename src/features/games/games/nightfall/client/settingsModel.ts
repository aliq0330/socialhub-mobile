/**
 * NIGHTFALL settings: the model, the quality presets and the checks applied to anything read back from storage. Pure (no React,
 * no storage) so `node --test` covers it; settingsStore.ts keeps it on the phone.
 */
import { GAMES_URL } from '../../../../../core/relay/addresses.ts';
import { MAP_IDS, type MapChoice } from '../engine/map.ts';
import { BOT_LEVELS, type BotLevel } from '../engine/protocol.ts';
import { LAYOUT_SLOTS, cleanLayouts, type HudLayout } from './layout.ts';

export type QualityPreset = 'ultra' | 'high' | 'medium' | 'low' | 'verylow' | 'custom';
export const QUALITY_PRESETS: Exclude<QualityPreset, 'custom'>[] = ['ultra', 'high', 'medium', 'low', 'verylow'];
export type ShadowQuality = 'off' | 'low' | 'high';
export type TextureQuality = 'low' | 'high';
export type FpsCap = 30 | 45 | 60 | 0;
export const FPS_CAPS: FpsCap[] = [30, 45, 60, 0];

export interface GraphicsSettings {
  preset: QualityPreset;
  /** Nobody chose the picture by hand: it follows the phone (`devicePreset`). */
  byPhone: boolean;
  /** Share of the screen resolution the 3D view renders at (0.3..1). */
  renderScale: number;
  shadows: ShadowQuality;
  textures: TextureQuality;
  /** 0..1: rain drops, splashes and smoke particles. */
  particles: number;
  /** Wet-asphalt and puddle reflections. */
  reflections: boolean;
  /** Real (moving) lights around the player; others stay as glowing lamps. */
  dynamicLights: number;
  /** Glow, colour grade, edge smoothing and damage tint over the finished picture. */
  effects: boolean;
  /** 0..1, 0.5 = as designed. */
  brightness: number;
  /** Metres of view before the fog closes. */
  viewDistance: number;
  antialias: boolean;
  fpsCap: FpsCap;
  /** Drop one quality step when the frame rate stays low. */
  autoQuality: boolean;
  showFps: boolean;
}

export interface GyroSettings {
  enabled: boolean;
  sensitivity: number;
  adsSensitivity: number;
  horizontal: boolean;
  vertical: boolean;
  invertX: boolean;
  invertY: boolean;
}

export interface ControlSettings {
  /** Touch drag / mouse look speed multiplier (0.2..3). */
  lookSensitivity: number;
  adsSensitivity: number;
  invertY: boolean;
  gyro: GyroSettings;
  /** Touch buttons size multiplier (0.75..1.4). */
  buttonScale: number;
  /** Fire button on the left side (and joystick on the right). */
  leftHanded: boolean;
  /** Aim-down-sights by holding the button instead of tapping. */
  holdToAim: boolean;
  /** The player's own arrangements of buttons and panels (layout.ts), and which one is played with. */
  layouts: HudLayout[];
  layout: number;
}

export interface AudioSettings {
  master: number;
  effects: number;
  ambience: number;
  ui: number;
  music: number;
}

export type CrosshairColor = 'white' | 'green' | 'yellow' | 'cyan' | 'red';
export const CROSSHAIR_COLORS: CrosshairColor[] = ['white', 'green', 'yellow', 'cyan', 'red'];

export interface GameplaySettings {
  /** Horizontal field of view in degrees. */
  fov: number;
  crosshairColor: CrosshairColor;
  crosshairSize: number;
  showMinimap: boolean;
  /** Team size asked for quick matches (players per team). */
  teamSize: number;
  /** Difficulty chosen for matches against computer players. */
  botLevel: BotLevel;
  /** Map asked for in matches. */
  map: MapChoice;
  /** Taps in the hand for shots, hits and explosions (phones). */
  haptics: boolean;
}

export interface NightfallSettings {
  version: 1;
  name: string;
  serverUrl: string;
  graphics: GraphicsSettings;
  controls: ControlSettings;
  audio: AudioSettings;
  gameplay: GameplaySettings;
}

const PRESET_VALUES: Record<Exclude<QualityPreset, 'custom'>, Omit<GraphicsSettings, 'preset' | 'byPhone' | 'fpsCap' | 'autoQuality' | 'showFps' | 'brightness'>> = {
  ultra: { renderScale: 1, shadows: 'high', textures: 'high', particles: 1, reflections: true, dynamicLights: 8, effects: true, viewDistance: 140, antialias: true },
  high: { renderScale: 0.9, shadows: 'low', textures: 'high', particles: 0.8, reflections: true, dynamicLights: 6, effects: true, viewDistance: 120, antialias: false },
  medium: { renderScale: 0.8, shadows: 'off', textures: 'high', particles: 0.55, reflections: true, dynamicLights: 4, effects: true, viewDistance: 100, antialias: false },
  low: { renderScale: 0.7, shadows: 'off', textures: 'low', particles: 0.3, reflections: false, dynamicLights: 2, effects: false, viewDistance: 80, antialias: false },
  verylow: { renderScale: 0.55, shadows: 'off', textures: 'low', particles: 0.12, reflections: false, dynamicLights: 0, effects: false, viewDistance: 60, antialias: false },
};

export function applyPreset(g: GraphicsSettings, preset: Exclude<QualityPreset, 'custom'>): GraphicsSettings {
  return { ...g, ...PRESET_VALUES[preset], preset };
}

/** One step lower (for the automatic quality drop); null when already at the bottom. */
export function lowerPreset(p: QualityPreset): Exclude<QualityPreset, 'custom'> | null {
  const order = QUALITY_PRESETS;
  const i = p === 'custom' ? 1 : order.indexOf(p);
  return i >= 0 && i < order.length - 1 ? (order[i + 1] ?? null) : null;
}

/** Most real pixels of the picture while the automatic quality is on: phones differ a lot in how sharp their screen is. Null: no limit. */
export const PRESET_PIXELS: Readonly<Record<QualityPreset, number | null>> = { ultra: null, high: 2_300_000, medium: 1_300_000, low: 650_000, verylow: 340_000, custom: null };

/** Device-based first choice: desktop browsers get more, phones less, by the class of their graphics chip (`core/gl/phone.ts`). */
export function devicePreset(platform: string, screenPixels: number, phone: 'weak' | 'middle' | 'strong' = 'middle'): Exclude<QualityPreset, 'custom'> {
  if (platform === 'web') return screenPixels > 1_500_000 ? 'high' : 'medium';
  return phone === 'weak' ? 'verylow' : phone === 'middle' ? 'low' : 'medium';
}

export const DEFAULT_SERVER_URL = `${GAMES_URL}/ws`;
/** The default of earlier versions, which is saved on many phones although nobody chose it. */
const OLD_DEFAULT = 'wss://nightfall-server-73fm.onrender.com/ws';

export function defaultSettings(platform = 'ios', screenPixels = 1_000_000): NightfallSettings {
  const preset = devicePreset(platform, screenPixels);
  return {
    version: 1,
    name: '',
    serverUrl: DEFAULT_SERVER_URL,
    graphics: applyPreset({ preset, byPhone: true, ...PRESET_VALUES[preset], brightness: 0.5, fpsCap: 60, autoQuality: true, showFps: false }, preset),
    controls: {
      lookSensitivity: 1,
      adsSensitivity: 0.6,
      invertY: false,
      gyro: { enabled: false, sensitivity: 1, adsSensitivity: 0.7, horizontal: true, vertical: true, invertX: false, invertY: false },
      buttonScale: 1,
      leftHanded: false,
      holdToAim: false,
      layouts: Array.from({ length: LAYOUT_SLOTS }, () => ({})),
      layout: 0,
    },
    audio: { master: 0.9, effects: 1, ambience: 0.7, ui: 0.8, music: 0.6 },
    gameplay: { fov: 80, crosshairColor: 'green', crosshairSize: 1, showMinimap: true, teamSize: 4, botLevel: 'medium', map: 'any', haptics: true },
  };
}

const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
function pick<T extends string>(v: unknown, list: readonly T[], d: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : d;
}
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function isServerUrl(v: string): boolean {
  return /^wss?:\/\/[a-z0-9.-]+(:\d{2,5})?(\/[\w./-]*)?$/i.test(v.trim());
}

/** Anything read back from storage goes through here: unknown or broken values fall back to the defaults. */
export function sanitizeSettings(raw: unknown, base: NightfallSettings = defaultSettings()): NightfallSettings {
  const r = obj(raw);
  const g = obj(r.graphics);
  const c = obj(r.controls);
  const gy = obj(c.gyro);
  const a = obj(r.audio);
  const p = obj(r.gameplay);
  const bg = base.graphics;
  const bc = base.controls;
  const name = typeof r.name === 'string' ? r.name.slice(0, 16) : base.name;
  const url = typeof r.serverUrl === 'string' && isServerUrl(r.serverUrl) && r.serverUrl.trim() !== OLD_DEFAULT ? r.serverUrl.trim() : base.serverUrl;
  return {
    version: 1,
    name,
    serverUrl: url,
    graphics: {
      preset: pick(g.preset, [...QUALITY_PRESETS, 'custom'] as QualityPreset[], bg.preset),
      // Settings from before this flag: High, Ultra and Custom were chosen by somebody; the others were what every phone got.
      byPhone: bool(g.byPhone, g.preset === undefined ? bg.byPhone : g.preset === 'medium' || g.preset === 'low' || g.preset === 'verylow'),
      renderScale: num(g.renderScale, 0.3, 1, bg.renderScale),
      shadows: pick(g.shadows, ['off', 'low', 'high'] as ShadowQuality[], bg.shadows),
      textures: pick(g.textures, ['low', 'high'] as TextureQuality[], bg.textures),
      particles: num(g.particles, 0, 1, bg.particles),
      reflections: bool(g.reflections, bg.reflections),
      dynamicLights: Math.round(num(g.dynamicLights, 0, 8, bg.dynamicLights)),
      effects: bool(g.effects, bg.effects),
      brightness: num(g.brightness, 0, 1, bg.brightness),
      viewDistance: num(g.viewDistance, 50, 160, bg.viewDistance),
      antialias: bool(g.antialias, bg.antialias),
      fpsCap: FPS_CAPS.includes(g.fpsCap as FpsCap) ? (g.fpsCap as FpsCap) : bg.fpsCap,
      autoQuality: bool(g.autoQuality, bg.autoQuality),
      showFps: bool(g.showFps, bg.showFps),
    },
    controls: {
      lookSensitivity: num(c.lookSensitivity, 0.2, 3, bc.lookSensitivity),
      adsSensitivity: num(c.adsSensitivity, 0.2, 1.5, bc.adsSensitivity),
      invertY: bool(c.invertY, bc.invertY),
      gyro: {
        enabled: bool(gy.enabled, bc.gyro.enabled),
        sensitivity: num(gy.sensitivity, 0.2, 3, bc.gyro.sensitivity),
        adsSensitivity: num(gy.adsSensitivity, 0.2, 2, bc.gyro.adsSensitivity),
        horizontal: bool(gy.horizontal, bc.gyro.horizontal),
        vertical: bool(gy.vertical, bc.gyro.vertical),
        invertX: bool(gy.invertX, bc.gyro.invertX),
        invertY: bool(gy.invertY, bc.gyro.invertY),
      },
      buttonScale: num(c.buttonScale, 0.75, 1.4, bc.buttonScale),
      leftHanded: bool(c.leftHanded, bc.leftHanded),
      holdToAim: bool(c.holdToAim, bc.holdToAim),
      layouts: cleanLayouts(c.layouts, bc.layouts),
      layout: Math.round(num(c.layout, 0, LAYOUT_SLOTS - 1, bc.layout)),
    },
    audio: {
      master: num(a.master, 0, 1, base.audio.master),
      effects: num(a.effects, 0, 1, base.audio.effects),
      ambience: num(a.ambience, 0, 1, base.audio.ambience),
      ui: num(a.ui, 0, 1, base.audio.ui),
      music: num(a.music, 0, 1, base.audio.music),
    },
    gameplay: {
      fov: num(p.fov, 60, 100, base.gameplay.fov),
      crosshairColor: pick(p.crosshairColor, CROSSHAIR_COLORS, base.gameplay.crosshairColor),
      crosshairSize: num(p.crosshairSize, 0.5, 2, base.gameplay.crosshairSize),
      showMinimap: bool(p.showMinimap, base.gameplay.showMinimap),
      teamSize: Math.round(num(p.teamSize, 1, 10, base.gameplay.teamSize)),
      botLevel: pick(p.botLevel, BOT_LEVELS, base.gameplay.botLevel),
      map: pick(p.map, [...MAP_IDS, 'any'] as MapChoice[], base.gameplay.map),
      haptics: bool(p.haptics, base.gameplay.haptics),
    },
  };
}

/** Local career stats (never sent anywhere). */
export interface CareerStats {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  damage: number;
  mvps: number;
  plants: number;
  defuses: number;
}

export const EMPTY_STATS: CareerStats = { matches: 0, wins: 0, losses: 0, draws: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, damage: 0, mvps: 0, plants: 0, defuses: 0 };

export function sanitizeStats(raw: unknown): CareerStats {
  const r = obj(raw);
  const out = { ...EMPTY_STATS };
  for (const k of Object.keys(out) as (keyof CareerStats)[]) out[k] = Math.round(num(r[k], 0, 1e9, 0));
  return out;
}

export function addStats(a: CareerStats, b: Partial<CareerStats>): CareerStats {
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof CareerStats)[]) out[k] += Math.max(0, Math.round(b[k] ?? 0));
  return out;
}
