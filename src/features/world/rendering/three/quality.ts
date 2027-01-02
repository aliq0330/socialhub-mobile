/**
 * 3D quality profiles for the room view (docs/MOBILE-3D-PERFORMANCE.md, docs/PERFORMANCE_REPORT.md).
 *
 * The knobs are the ones the renderer really has: how many nearby avatars get the full rigged model, how far that reaches, how far a chair can be tapped, how many
 * pixels the view has and how richly the venue is drawn (mirrors, fine bumps, where the light meshes begin: `VENUE_HIGH` ... `VENUE_VERY_LOW` in venue/venueScene.ts).
 *
 * How many pictures a second come is NOT a matter of the level (2027-01-02; until then every level but HIGH was held at 30, and a good phone on "automatic" looked
 * jerky): `core/gl/governor.ts` gives every phone 60, then a softer picture, then an even 30. Only when that is not enough does the level go down (`createPilot`).
 * `auto` starts by the class of the phone; it climbs after a long smooth stretch. A level chosen by hand is where the room starts and the most it gets.
 * Pure: only the steps of the governor are imported; unit-tested.
 */
import { SHARES, shareOf, type Ease } from '../../../../core/gl/governor.ts';
import type { PhoneClass } from '../../../../core/gl/phone.ts';

export type QualityLevel = 'verylow' | 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityLevel;

export interface QualityProfile {
  level: QualityLevel;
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

/** The drawing surface for a view of this size: its size in points (whole ones, so rounding never resizes it) and in pixels. `capped`: `maxPixels` counts (phones and tablets). `share`: how much of that sharpness (each side) a late phone gets now. */
export function surfaceSize(p: QualityProfile, width: number, height: number, screenRatio: number, capped = true, share = 1): { w: number; h: number; pixelW: number; pixelH: number } {
  const all = width * height * screenRatio * screenRatio;
  const k = Math.min(surfaceScale(p, screenRatio), capped && all > 0 ? Math.sqrt(p.maxPixels / all) : 1) * share;
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  return { w, h, pixelW: Math.round(w * screenRatio), pixelH: Math.round(h * screenRatio) };
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  verylow: { level: 'verylow', fullDetailCount: 2, fullDetailRange: 6, seatTapRange: 8, pixelRatio: 1.15, maxPixels: 480_000, labelMs: 200, staffRange: 9, spare: true },
  low: { level: 'low', fullDetailCount: 3, fullDetailRange: 9, seatTapRange: 12, pixelRatio: 1.5, maxPixels: 900_000, labelMs: 120, staffRange: 11, spare: true },
  medium: { level: 'medium', fullDetailCount: 8, fullDetailRange: 14, seatTapRange: 22, pixelRatio: 2, maxPixels: 1_500_000, labelMs: 120, staffRange: 16, spare: false },
  high: { level: 'high', fullDetailCount: 12, fullDetailRange: 18, seatTapRange: 26, pixelRatio: 3, maxPixels: 2_000_000, labelMs: 120, staffRange: 40, spare: false },
};

const ORDER: QualityLevel[] = ['verylow', 'low', 'medium', 'high'];

/** The easing a room goes on with at another level: the sharpest picture that has no more pixels than the last one had. The pace stays. */
export function easeAfter(ease: Readonly<Ease>, from: QualityLevel, to: QualityLevel, width: number, height: number, screenRatio: number): Ease {
  const pixels = (level: QualityLevel, share: number) => surfaceSize(QUALITY_PROFILES[level], width, height, screenRatio, true, share).pixelW;
  const had = pixels(from, shareOf(ease));
  const fits = SHARES.findIndex((share) => pixels(to, share) <= had);
  return { picture: fits < 0 ? SHARES.length - 1 : fits, half: ease.half, work: 0 };
}

export function profileFor(setting: QualitySetting, autoLevel: QualityLevel): QualityProfile {
  return QUALITY_PROFILES[setting === 'auto' ? autoLevel : setting];
}

/** The least a room may show: an even 30 pictures a second. */
export const LEAST_FPS = 30;
/** From here on a room counts as running at the full 60. */
const FULL_FPS = 56;
const HALF_FPS = 28.5;
/** JavaScript may take this long for a picture (ms) for the next level to be worth a try. */
const SPARE_MS = 8;

export interface FrameSample {
  fps: number;
  drawMs: number;
  /** The governor had to give up pixels or work: there is nothing left for a higher level. */
  eased?: boolean;
  /** It shows an even 30 a second: that is smooth too, but reason enough not to go above LOW. */
  half?: boolean;
}

/** Windows (≈1 s each) below 80 % of `LEAST_FPS` before stepping down. */
export const SLOW_WINDOWS = 4;
/** Windows at the full pace with time to spare before stepping back up. */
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
      if (s.fps < LEAST_FPS * 0.8) {
        slow++;
        smooth = 0;
      } else if (s.fps >= (s.half ? HALF_FPS : FULL_FPS) && !s.eased && s.drawMs < (s.half ? 2 : 1) * SPARE_MS) {
        smooth++;
        slow = 0;
      } else {
        slow = 0;
        smooth = 0;
      }
      const i = ORDER.indexOf(level);
      if (slow >= SLOW_WINDOWS) return down();
      if (smooth < SMOOTH_WINDOWS || i >= ORDER.indexOf(top) || (s.half && level !== 'verylow')) return null;
      level = ORDER[i + 1]!;
      rose = true;
      slow = 0;
      smooth = 0;
      settle = SETTLE_WINDOWS;
      return level;
    },
  };
}

/** Where `auto` begins and how high it may climb. `short`: the phone ran short of memory lately, so a venue is not loaded at its heaviest. */
function autoFor(phone: PhoneClass | null, short: boolean): [start: QualityLevel, most: QualityLevel] {
  if (phone === 'weak') return ['verylow', 'medium'];
  if (short || phone === null) return ['low', 'medium'];
  return ['medium', phone === 'strong' ? 'high' : 'medium'];
}

/** The level of one visit: what the person chose is where it starts and the most it gets; `auto` goes by the phone (`autoFor`). A new choice begins again. */
export function createPilot(first: QualitySetting, known: PhoneClass | null = null, short = false) {
  let chosen = first;
  let phone = known;
  const begin = () => (chosen === 'auto' ? createAutoQuality(...autoFor(phone, short)) : createAutoQuality(chosen, chosen));
  let auto = begin();
  return {
    profile: (): QualityProfile => QUALITY_PROFILES[auto.level()],
    /** What the settings say now; asked before every picture. */
    choose(setting: QualitySetting): void {
      if (setting === chosen) return;
      chosen = setting;
      auto = begin();
    },
    /** The class of the phone's chip is known now: `auto` starts by it instead of finding out while somebody walks about. */
    phoneIs(is: PhoneClass): void {
      if (is === phone) return;
      phone = is;
      if (chosen === 'auto') auto = begin();
    },
    sample: (s: FrameSample): QualityLevel | null => auto.sample(s),
    drop: (): QualityLevel | null => auto.drop(),
  };
}
