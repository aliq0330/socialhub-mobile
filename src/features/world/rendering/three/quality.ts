/**
 * 3D quality profiles for the room view (docs/MOBILE-3D-PERFORMANCE.md, docs/PERFORMANCE_REPORT.md).
 *
 * The knobs are the ones the renderer really has: the frame cap, how many nearby avatars get the full rigged model, how far that
 * reaches, how far seat rings are drawn, how many pixels the view has and how richly the venue is drawn (mirrors, fine bumps, where the light meshes begin:
 * `VENUE_HIGH` / `VENUE_MEDIUM` / `VENUE_LOW` in venue/venueScene.ts). MEDIUM is the default.
 *
 * `auto` starts at MEDIUM and steps DOWN when frames drop for a few seconds in a row; it steps back up only after a long smooth
 * stretch and never above MEDIUM on its own (HIGH is the person's explicit choice). Pure: no imports, unit-tested.
 */

export type QualityLevel = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityLevel;

export interface QualityProfile {
  level: QualityLevel;
  /** Minimum time between drawn frames (ms). */
  frameMs: number;
  /** Nearest avatars drawn as the full rigged model; the rest use the light figure. */
  fullDetailCount: number;
  /** Beyond this distance (m) an avatar is always the light figure. */
  fullDetailRange: number;
  /** Seats get a tap target and ring up to this distance (m). */
  seatRingRange: number;
  /** Pixels drawn per point of the screen, at most. A phone has 3; the venue's light is worked out per pixel, so fewer pixels are the biggest saving. */
  pixelRatio: number;
}

/** The size of the drawing surface relative to the view (0..1): the picture is drawn smaller and stretched to the screen. */
export function surfaceScale(p: QualityProfile, screenRatio: number): number {
  return screenRatio > 0 ? Math.min(1, p.pixelRatio / screenRatio) : 1;
}

/** The drawing surface for a view of this size: its size in points (whole ones, so rounding never resizes it) and in pixels. */
export function surfaceSize(p: QualityProfile, width: number, height: number, screenRatio: number): { w: number; h: number; pixelW: number; pixelH: number } {
  const k = surfaceScale(p, screenRatio);
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  return { w, h, pixelW: Math.round(w * screenRatio), pixelH: Math.round(h * screenRatio) };
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', frameMs: 40, fullDetailCount: 3, fullDetailRange: 9, seatRingRange: 12, pixelRatio: 1.5 },
  medium: { level: 'medium', frameMs: 33, fullDetailCount: 8, fullDetailRange: 14, seatRingRange: 22, pixelRatio: 2 },
  high: { level: 'high', frameMs: 16, fullDetailCount: 12, fullDetailRange: 18, seatRingRange: 26, pixelRatio: 3 },
};

const ORDER: QualityLevel[] = ['low', 'medium', 'high'];

export function profileFor(setting: QualitySetting, autoLevel: QualityLevel): QualityProfile {
  return QUALITY_PROFILES[setting === 'auto' ? autoLevel : setting];
}

/** Frames per second the profile aims for. */
export function targetFps(p: QualityProfile): number {
  return 1000 / p.frameMs;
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
  return {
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
      if (slow >= SLOW_WINDOWS && i > 0) {
        level = ORDER[i - 1]!;
      } else if (smooth >= SMOOTH_WINDOWS && i < ORDER.indexOf(ceiling)) {
        level = ORDER[i + 1]!;
      } else {
        return null;
      }
      slow = 0;
      smooth = 0;
      settle = SETTLE_WINDOWS;
      return level;
    },
  };
}
