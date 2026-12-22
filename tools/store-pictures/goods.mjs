/** Every good that is photographed: the ones of a counter that has a place for the camera (shots.mjs), in the order of the catalogue. */
import { SHOPS } from '../../src/features/games/shop/catalog.ts';
import { REWARD_ITEMS } from '../../src/features/rewards/engine/rewards.ts';
import { VEHICLES } from '../../src/features/games/games/racing/engine/vehicles.ts';
import { SHOTS } from './shots.mjs';

const all = Object.entries(SHOPS).flatMap(([game, shop]) => shop.slots.flatMap((s) => Object.keys(s.items).map((value) => ({ game, slot: s.slot, value, id: `${game}_${s.slot}_${value}` }))));
all.push(...VEHICLES.map((v) => ({ game: 'racing', slot: 'vehicle', value: v.id, id: `racing_car_${v.id}` })));
all.push(...REWARD_ITEMS.filter((i) => i.kind === 'racing_paint').map((i) => ({ game: 'racing', slot: 'paint', value: i.id.slice('racing_paint_'.length), id: i.id })));

// Racing's own goods from before the stores (supabase/migrations/20261218000000_economy_phase8.sql), sold on the same counters.
const OLDER = { wheels: ['sport', 'chrome', 'gold'], livery: ['stripes', 'flames', 'carbon', 'launch'], neon: ['blue', 'pink'] };
all.push(...Object.entries(OLDER).flatMap(([slot, values]) => values.map((value) => ({ game: 'racing', slot, value, id: `racing_${slot}_${value}` }))));

export const GOODS = all.filter((g) => SHOTS[`${g.game}_${g.slot}`]);
