/**
 * The settings of a game on THIS phone (docs/GAME-KIT.md): sound, feel, picture and the game's own choices. Pure data. They never change the
 * rules of a match (those are the room's settings, which the server checks).
 */
export type OptionValue = string | number | boolean;

/** `quiet`: kept with the others but chosen in the match itself (the skills of Kafa Topu), so the settings page leaves it out and it needs no texts there. */
export type GameOption =
  | { key: string; kind: 'toggle'; default: boolean; quiet?: true }
  /** The first value is not special; `default` is. Texts: `arcade.<game>.options.<key>` and `arcade.<game>.options.<key>_<value>`. */
  | { key: string; kind: 'choice'; options: readonly string[]; default: string; quiet?: true };

/** `ultra` is offered only by the games in `ULTRA_GAMES`, and never chosen by the game itself. */
export const QUALITIES = ['auto', 'verylow', 'low', 'medium', 'high', 'ultra'] as const;
export type Quality = (typeof QUALITIES)[number];
/** Games whose scene has real shadows and a finishing pass (`stage/ultra.ts`). */
export const ULTRA_GAMES: ReadonlySet<string> = new Set(['copsrobbers', 'giantball']);
/** Levels of a game that is drawn with views (`fine.ts`). */
const FLAT: readonly Quality[] = ['auto', 'low', 'medium', 'high'];
export const qualitiesOf = (gameId: string, is3d = true): readonly Quality[] => (!is3d ? FLAT : ULTRA_GAMES.has(gameId) ? QUALITIES : QUALITIES.filter((q) => q !== 'ultra'));
/** Sharpness of the 3D picture in percent of the screen's own (each side); `auto`: what the quality and the phone allow. */
export const RESOLUTIONS = ['auto', '35', '50', '70', '100'] as const;
export type Resolution = (typeof RESOLUTIONS)[number];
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
  resolution: Resolution;
  fps: FpsLimit;
  showFps: boolean;
  /** A line that says what to do now. */
  hints: boolean;
  /** Ask again before a move that cannot be taken back. */
  confirm: boolean;
  bigText: boolean;
  /** Distance of the camera, 0..1; the middle is the game's own (`arena/zoom.ts`). Only 3D games. */
  zoom: number;
}

export const COMMON_DEFAULTS: CommonOptions = {
  music: 0.6, effects: 0.9, haptics: true, speed: 'normal', calmMotion: false, quality: 'auto', resolution: 'auto', fps: '60', showFps: false, hints: true, confirm: false, bigText: false, zoom: 0.5,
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
  let o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = COMMON_DEFAULTS;
  // three games called the upright phone `tall` until 2026-12-31
  if (o.hold === 'tall') o = { ...o, hold: 'upright' };
  return {
    music: unit(o.music, d.music), effects: unit(o.effects, d.effects), haptics: flag(o.haptics, d.haptics), speed: oneOf(SPEEDS, o.speed, d.speed),
    calmMotion: flag(o.calmMotion, d.calmMotion), quality: oneOf(QUALITIES, o.quality, d.quality), resolution: oneOf(RESOLUTIONS, o.resolution, d.resolution), fps: oneOf(FPS_LIMITS, o.fps, d.fps), showFps: flag(o.showFps, d.showFps),
    hints: flag(o.hints, d.hints), confirm: flag(o.confirm, d.confirm), bigText: flag(o.bigText, d.bigText), zoom: unit(o.zoom, d.zoom),
    ...Object.fromEntries(own.map((x) => [x.key, x.kind === 'toggle' ? flag(o[x.key], x.default) : oneOf(x.options, o[x.key], x.default)])),
  };
}

/** Multiplies the length of animations. */
export const speedFactor = (s: Speed): number => (s === 'fast' ? 0.55 : s === 'calm' ? 1.4 : 1);

/** Time between two pictures (ms); 0 = every picture the screen can show. */
export const frameGap = (f: FpsLimit): number => (f === '30' ? 1000 / 30 : f === '60' ? 1000 / 60 : 0);

/** The view of the picture in whole points, and its drawing buffer in real pixels. Worked out here because expo-gl never updates `gl.drawingBufferWidth` after a turned phone or another scale. */
export function surfaceOf(size: { w: number; h: number }, scale: number, screenRatio: number): { w: number; h: number; pixelW: number; pixelH: number } {
  const w = Math.max(1, Math.round(size.w * scale));
  const h = Math.max(1, Math.round(size.h * scale));
  return { w, h, pixelW: Math.round(w * screenRatio), pixelH: Math.round(h * screenRatio) };
}

/** A loudness that was kept: 0..1; a switch of an older version becomes the usual loudness or none. */
export const loudness = (v: unknown, first: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : v === false ? 0 : first);
