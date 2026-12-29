/**
 * 3D quality profiles for the room view (docs/MOBILE-3D-PERFORMANCE.md, docs/PERFORMANCE_REPORT.md).
 *
 * The knobs are the ones the renderer really has: the frame cap, how many nearby avatars get the full rigged model, how far that
 * reaches, how far a chair can be tapped, how many pixels the view has and how richly the venue is drawn (mirrors, fine bumps, where the light meshes begin:
 * `VENUE_HIGH` ... `VENUE_VERY_LOW` in venue/venueScene.ts). MEDIUM is the default; VERY LOW is for old phones.
 *
 * `auto` starts at MEDIUM and steps DOWN when frames drop for a few seconds in a row; it steps back up only after a long smooth
 * stretch and never above MEDIUM on its own (HIGH is the person's explicit choice). A level chosen by hand is protected the same way: it is where
 * the room starts and the most it gets, and it goes down while the phone cannot carry it (`createPilot`). Pure: no imports, unit-tested.
 */

export type QualityLevel = 'verylow' | 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityLevel;

export interface QualityProfile {
  level: QualityLevel;
  /** Minimum time between drawn frames (ms). */
  frameMs: number;
  /** Nearest avatars drawn as the full rigged model; the rest use the light figure. */
  fullDetailCount: number;
  /** Beyond this distance (m) an avatar is always the light figure. */
  fullDetailRange: number;
  /** Seats can be tapped up to this distance (m). */
  seatTapRange: number;
  /** Pixels drawn per point of the screen, at most. A phone has 3; the venue's light is worked out per pixel, so fewer pixels are the biggest saving. */
  pixelRatio: number;
  /** Pixels of the whole picture, at most: a large or very sharp screen does not make the venue heavier than the level means. */
  maxPixels: number;
  /** Milliseconds between two placings of the name tags and signs over the picture (they are the phone's own views, not part of it). */
  labelMs: number;
  /** Who works in the venue is a full avatar this near (metres), farther off the light figure in their clothes. */
  staffRange: number;
  /** Large pictures in half size (a quarter of the memory), and people farther off move with every second picture. */
  spare: boolean;
}

/** The size of the drawing surface relative to the view (0..1): the picture is drawn smaller and stretched to the screen. */
export function surfaceScale(p: QualityProfile, screenRatio: number): number {
  return screenRatio > 0 ? Math.min(1, p.pixelRatio / screenRatio) : 1;
}

/** The drawing surface for a view of this size: its size in points (whole ones, so rounding never resizes it) and in pixels. `capped`: `maxPixels` counts (phones and tablets). */
export function surfaceSize(p: QualityProfile, width: number, height: number, screenRatio: number, capped = true): { w: number; h: number; pixelW: number; pixelH: number } {
  const all = width * height * screenRatio * screenRatio;
  const k = Math.min(surfaceScale(p, screenRatio), capped && all > 0 ? Math.sqrt(p.maxPixels / all) : 1);
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  return { w, h, pixelW: Math.round(w * screenRatio), pixelH: Math.round(h * screenRatio) };
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  verylow: { level: 'verylow', frameMs: 33, fullDetailCount: 2, fullDetailRange: 6, seatTapRange: 8, pixelRatio: 1.15, maxPixels: 480_000, labelMs: 200, staffRange: 9, spare: true },
  low: { level: 'low', frameMs: 33, fullDetailCount: 3, fullDetailRange: 9, seatTapRange: 12, pixelRatio: 1.5, maxPixels: 900_000, labelMs: 120, staffRange: 11, spare: true },
  medium: { level: 'medium', frameMs: 33, fullDetailCount: 8, fullDetailRange: 14, seatTapRange: 22, pixelRatio: 2, maxPixels: 1_500_000, labelMs: 120, staffRange: 16, spare: false },
  high: { level: 'high', frameMs: 16, fullDetailCount: 12, fullDetailRange: 18, seatTapRange: 26, pixelRatio: 3, maxPixels: 2_000_000, labelMs: 120, staffRange: 40, spare: false },
};

const ORDER: QualityLevel[] = ['verylow', 'low', 'medium', 'high'];

export function profileFor(setting: QualitySetting, autoLevel: QualityLevel): QualityProfile {
  return QUALITY_PROFILES[setting === 'auto' ? autoLevel : setting];
}

/** Frames per second the profile aims for. */
export function targetFps(p: QualityProfile): number {
  return 1000 / p.frameMs;
}

/** A screen's tick never comes on the millisecond: without this a picture due after 33 ms waits for the next tick and 30 a second become 20. */
const EARLY_MS = 4;

/** Is it time for the next picture? */
export function pictureDue(p: QualityProfile, sinceLast: number): boolean {
  return sinceLast >= p.frameMs - EARLY_MS;
}

export interface FrameSample {
  fps: number;
  drawMs: number;
}

/** Windows (≈1 s each) below 80 % of the target before stepping down. */
export const SLOW_WINDOWS = 4;
/** Windows at ≥ 95 % of the target with spare draw time before stepping back up. */
export const SMOOTH_WINDOWS = 30;
/** Windows to wait after any change before judging again (the new level needs time to show its real speed). */
export const SETTLE_WINDOWS = 5;

export function createAutoQuality(start: QualityLevel = 'medium', ceiling: QualityLevel = 'medium') {
  let level = start;
  let slow = 0;
  let smooth = 0;
  let settle = SETTLE_WINDOWS;
  let top = ceiling;
  let rose = false;
  const down = (): QualityLevel | null => {
    const i = ORDER.indexOf(level);
    if (i <= 0) return null;
    level = ORDER[i - 1]!;
    // it was tried higher once and that was too much again: no more going up and down
    if (rose) top = level;
    slow = smooth = 0;
    settle = SETTLE_WINDOWS;
    return level;
  };
  return {
    /** One level lower for the rest of the visit (the phone's memory runs short); null when it is the lowest already. */
    drop(): QualityLevel | null {
      const next = down();
      top = level;
      return next;
    },
    level(): QualityLevel {
      return level;
    },
    /** Feeds one measured window; returns the new level when it changed, else null. */
    sample(s: FrameSample): QualityLevel | null {
      if (!Number.isFinite(s.fps) || s.fps <= 0) return null;
      if (settle > 0) {
        settle--;
        return null;
      }
      const target = targetFps(QUALITY_PROFILES[level]);
      if (s.fps < target * 0.8) {
        slow++;
        smooth = 0;
      } else if (s.fps >= target * 0.95 && s.drawMs < QUALITY_PROFILES[level].frameMs * 0.5) {
        smooth++;
        slow = 0;
      } else {
        slow = 0;
        smooth = 0;
      }
      const i = ORDER.indexOf(level);
      if (slow >= SLOW_WINDOWS) return down();
      if (smooth < SMOOTH_WINDOWS || i >= ORDER.indexOf(top)) return null;
      level = ORDER[i + 1]!;
      rose = true;
      slow = 0;
      smooth = 0;
      settle = SETTLE_WINDOWS;
      return level;
    },
  };
}

/** The level of one visit: what the person chose is where it starts and the most it gets, `auto` begins at LOW, so that a venue never loads heavier than the phone turns out to carry, and rises to MEDIUM when it runs smoothly (VERY LOW on a weak phone). A new choice begins again. */
export function createPilot(first: QualitySetting) {
  let chosen = first;
  let weak = false;
  const begin = () => (chosen === 'auto' ? createAutoQuality(weak ? 'verylow' : 'low') : createAutoQuality(chosen, chosen));
  let auto = begin();
  return {
    profile: (): QualityProfile => QUALITY_PROFILES[auto.level()],
    /** What the settings say now; asked before every picture. */
    choose(setting: QualitySetting): void {
      if (setting === chosen) return;
      chosen = setting;
      auto = begin();
    },
    /** The phone's chip is a weak one: `auto` starts at the lowest level instead of finding out while somebody walks about. */
    weakPhone(): void {
      weak = true;
      if (chosen === 'auto') auto = begin();
    },
    sample: (s: FrameSample): QualityLevel | null => auto.sample(s),
    drop: (): QualityLevel | null => auto.drop(),
  };
}
