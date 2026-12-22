/**
 * The settings of a game on THIS phone (docs/GAME-KIT.md): sound, feel, picture and the game's own choices. Pure data. They never change the
 * rules of a match (those are the room's settings, which the server checks).
 */
export type OptionValue = string | number | boolean;

export type GameOption =
  | { key: string; kind: 'toggle'; default: boolean }
  /** The first value is not special; `default` is. Texts: `arcade.<game>.options.<key>` and `arcade.<game>.options.<key>_<value>`. */
  | { key: string; kind: 'choice'; options: readonly string[]; default: string };

export const QUALITIES = ['auto', 'low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];
export const SPEEDS = ['calm', 'normal', 'fast'] as const;
export type Speed = (typeof SPEEDS)[number];
export const FPS_LIMITS = ['30', '60', 'max'] as const;
export type FpsLimit = (typeof FPS_LIMITS)[number];

/** What every game has. */
export interface CommonOptions {
  /** 0..1; 0 is off. */
  music: number;
  effects: number;
  haptics: boolean;
  speed: Speed;
  /** Fewer moving things (the phone's own Reduce Motion always counts too). */
  calmMotion: boolean;
  quality: Quality;
  fps: FpsLimit;
  showFps: boolean;
  /** A line that says what to do now. */
  hints: boolean;
  /** Ask again before a move that cannot be taken back. */
  confirm: boolean;
  bigText: boolean;
}

export const COMMON_DEFAULTS: CommonOptions = {
  music: 0.6, effects: 0.9, haptics: true, speed: 'normal', calmMotion: false, quality: 'auto', fps: '60', showFps: false, hints: true, confirm: false, bigText: false,
};

export type GameOptions = CommonOptions & Record<string, OptionValue>;

export function defaultsOf(own: readonly GameOption[]): GameOptions {
  return { ...COMMON_DEFAULTS, ...Object.fromEntries(own.map((o) => [o.key, o.default])) } as GameOptions;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
const unit = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** Whatever is stored (an older version, a broken file) becomes valid options. */
export function readOptions(raw: unknown, own: readonly GameOption[]): GameOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = COMMON_DEFAULTS;
  return {
    music: unit(o.music, d.music), effects: unit(o.effects, d.effects), haptics: flag(o.haptics, d.haptics), speed: oneOf(SPEEDS, o.speed, d.speed),
    calmMotion: flag(o.calmMotion, d.calmMotion), quality: oneOf(QUALITIES, o.quality, d.quality), fps: oneOf(FPS_LIMITS, o.fps, d.fps), showFps: flag(o.showFps, d.showFps),
    hints: flag(o.hints, d.hints), confirm: flag(o.confirm, d.confirm), bigText: flag(o.bigText, d.bigText),
    ...Object.fromEntries(own.map((x) => [x.key, x.kind === 'toggle' ? flag(o[x.key], x.default) : oneOf(x.options, o[x.key], x.default)])),
  };
}

/** Multiplies the length of animations. */
export const speedFactor = (s: Speed): number => (s === 'fast' ? 0.55 : s === 'calm' ? 1.4 : 1);

/** Time between two pictures (ms); 0 = every picture the screen can show. */
export const frameGap = (f: FpsLimit): number => (f === '30' ? 1000 / 30 : f === '60' ? 1000 / 60 : 0);

/** Share of the screen's own resolution the 3D picture is drawn with. `auto` starts sharp and `nextScale` lowers it when the phone cannot keep up. */
export const startScale = (q: Quality): number => (q === 'low' ? 0.55 : q === 'medium' ? 0.75 : 1);

/** One step down for `auto` when the measured rate stays clearly under the wanted one; null = keep. */
export function nextScale(scale: number, fps: number, wanted: number): number | null {
  if (fps >= wanted * 0.8 || scale <= 0.5) return null;
  return Math.max(0.5, Math.round((scale - 0.15) * 100) / 100);
}

/** The view of the picture in whole points, and its drawing buffer in real pixels. Worked out here because expo-gl never updates `gl.drawingBufferWidth` after a turned phone or another scale. */
export function surfaceOf(size: { w: number; h: number }, scale: number, screenRatio: number): { w: number; h: number; pixelW: number; pixelH: number } {
  const w = Math.max(1, Math.round(size.w * scale));
  const h = Math.max(1, Math.round(size.h * scale));
  return { w, h, pixelW: Math.round(w * screenRatio), pixelH: Math.round(h * screenRatio) };
}
