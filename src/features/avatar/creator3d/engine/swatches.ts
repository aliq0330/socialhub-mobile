/** The colour of the little square on a garment's tile (data: it describes the garment, not the theme). */
import type { ClothId, WingId } from './types.ts';

export const CLOTH_SWATCHES: Partial<Record<ClothId, string>> = {
  female_top_beige_knit: '#c9b48e',
  male_sweater_taupe_knit: '#8b7d6b',
  female_top_navy_puffer_coat: '#1b2440',
};

export const WING_SWATCHES: Partial<Record<WingId, string>> = {
  celestial: '#cfc6ff',
};
