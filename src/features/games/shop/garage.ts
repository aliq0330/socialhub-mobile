import { REWARD_ITEMS } from '@/features/rewards/public';

import { PAINTS, VEHICLES } from '../games/racing/engine/vehicles';

/** Racing's cars and paints are chosen in its garage; the store only shows them. Value of the item -> colour of the picture. */
const page = ([r, g, b]: readonly [number, number, number]): string => `#${[r, g, b].map((x) => Math.round(255 * Math.min(1, x) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('')}`;

export const VEHICLE_ART: Readonly<Record<string, string>> = Object.fromEntries(VEHICLES.map((v) => [v.id, page(v.shape.paint)]));
export const PAINT_COLORS: Readonly<Record<string, string>> = Object.fromEntries(REWARD_ITEMS.map((i) => [i.id.replace('racing_paint_', ''), page(PAINTS[i.ref] ?? [0.5, 0.5, 0.5])]));
