import { PIXEL_BUDGET, shareFor, type PhoneClass } from '../../../../core/gl/phone.ts';
import type { Quality, Resolution } from '../options.ts';

/** What a quality means for a scene of the kit (docs/GAME-PERFORMANCE.md). Pure numbers; `Stage3D` and `plain.ts` carry them out. */
export interface PicturePlan {
  /** Most real pixels of the picture; null = the screen's own sharpness. */
  pixels: number | null;
  /** Simple materials: no reflections, no fine relief. Costs a small part of the full ones. */
  plain: boolean;
  /** A second, polished layer over wood, balls and pieces. */
  coat: boolean;
  /** 1 = everything (mirror floors, all the crowd, round shapes); less = fewer things and corners. */
  detail: number;
  /** Edge smoothing (iOS) for a scene that mostly stands still, and for one that always moves. */
  smooth: number;
  smoothLively: number;
  /** Real shadows and the finishing pass, in a game that has them (`ultra.ts`). */
  ultra?: boolean;
}

const PLANS: Readonly<Record<'verylow' | 'low' | 'medium' | 'fine' | 'high' | 'ultra', PicturePlan>> = {
  verylow: { pixels: 300_000, plain: true, coat: false, detail: 0.6, smooth: 0, smoothLively: 0 },
  low: { pixels: PIXEL_BUDGET.weak, plain: true, coat: false, detail: 0.6, smooth: 0, smoothLively: 0 },
  medium: { pixels: PIXEL_BUDGET.middle, plain: false, coat: false, detail: 0.8, smooth: 2, smoothLively: 0 },
  fine: { pixels: PIXEL_BUDGET.strong, plain: false, coat: true, detail: 1, smooth: 4, smoothLively: 0 },
  high: { pixels: null, plain: false, coat: true, detail: 1, smooth: 4, smoothLively: 2 },
  // Its edges are smoothed by the finishing pass.
  ultra: { pixels: null, plain: false, coat: true, detail: 1, smooth: 0, smoothLively: 0, ultra: true },
};

/** `auto` follows the phone. */
export const planName = (quality: Quality, phone: PhoneClass): keyof typeof PLANS => (quality !== 'auto' ? quality : phone === 'weak' ? 'low' : phone === 'middle' ? 'medium' : 'fine');
export const planOf = (quality: Quality, phone: PhoneClass): PicturePlan => PLANS[planName(quality, phone)];

/** Share of the screen's own sharpness (each side) a match starts with: the player's own number, or what the plan allows. */
export const shareOf = (plan: PicturePlan, resolution: Resolution, size: { w: number; h: number }, screenRatio: number): number =>
  resolution !== 'auto' ? Number(resolution) / 100 : plan.pixels === null ? 1 : shareFor(size, screenRatio, plan.pixels);
