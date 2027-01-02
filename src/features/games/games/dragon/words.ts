import type { TKey } from '@/core/i18n';
import type { IconName } from '@/shared/components';

import { EYE, LANE, TAIL, WALL } from './engine/drakes';
import type { MapId } from './engine/maps';
import type { DragonSound } from './kit';
import type { DragonHud } from './view/hud';

/** What the match says and sounds like on each of the four passages; what they share stands in `DragonView.tsx`. */
interface Warning { icon: IconName; text: TKey }
const flame = (text: TKey, icon: IconName = 'flame'): Warning => ({ icon, text });
export const ALARMS: Readonly<Record<MapId, Readonly<Record<number, Warning>>>> = {
  dragon: { [LANE]: flame('arcade.dragon.alarm.lane'), [WALL]: flame('arcade.dragon.alarm.wall'), [TAIL]: flame('arcade.dragon.alarm.tail', 'arrow-up'), [EYE]: flame('arcade.dragon.alarm.nest') },
  kraken: { [LANE]: flame('arcade.dragon.alarms.kraken.lane', 'warning'), [WALL]: flame('arcade.dragon.alarms.kraken.wall', 'warning'), [TAIL]: flame('arcade.dragon.alarms.kraken.tail', 'arrow-up'), [EYE]: flame('arcade.dragon.alarms.kraken.nest', 'warning') },
  clock: { [LANE]: flame('arcade.dragon.alarms.clock.lane', 'cloud'), [WALL]: flame('arcade.dragon.alarms.clock.wall', 'cloud'), [TAIL]: flame('arcade.dragon.alarms.clock.tail', 'arrow-up'), [EYE]: flame('arcade.dragon.alarms.clock.nest', 'refresh') },
  temple: { [LANE]: flame('arcade.dragon.alarms.temple.lane', 'water'), [WALL]: flame('arcade.dragon.alarms.temple.wall', 'warning'), [TAIL]: flame('arcade.dragon.alarms.temple.tail', 'arrow-up') },
};
export const SCENES: Readonly<Record<MapId, TKey>> = { dragon: 'arcade.dragon.sceneLabel', kraken: 'arcade.dragon.scenes.kraken', clock: 'arcade.dragon.scenes.clock', temple: 'arcade.dragon.scenes.temple' };
/** Who burns, who is swept away, and the second guardian of the last minute. */
export const BURNT: Readonly<Record<MapId, TKey>> = { dragon: 'arcade.dragon.burnt', kraken: 'arcade.dragon.calls.hitKraken', clock: 'arcade.dragon.calls.steam', temple: 'arcade.dragon.calls.venom' };
export const SWEPT: Readonly<Record<MapId, TKey>> = { dragon: 'arcade.dragon.swept', kraken: 'arcade.dragon.calls.hitKraken', clock: 'arcade.dragon.calls.sweptOwl', temple: 'arcade.dragon.swept' };
export const SECOND: Readonly<Record<MapId, readonly [TKey, TKey]>> = {
  dragon: ['arcade.dragon.second', 'arcade.dragon.secondLine'], kraken: ['arcade.dragon.last.kraken', 'arcade.dragon.lastLine'], clock: ['arcade.dragon.last.clock', 'arcade.dragon.lastLine'], temple: ['arcade.dragon.last.temple', 'arcade.dragon.lastLine'],
};
/** What counts: icon and heading of the column. */
export const PRIZE: Readonly<Record<MapId, { icon: IconName; col: TKey }>> = {
  dragon: { icon: 'trophy', col: 'arcade.dragon.colPoints' }, kraken: { icon: 'cube', col: 'arcade.dragon.colGold' }, clock: { icon: 'notifications', col: 'arcade.dragon.colBells' }, temple: { icon: 'sunny', col: 'arcade.dragon.colSuns' },
};
type Voice = readonly [DragonSound, number, number];
/** Sound, loudness, pitch: the ground that cracks, breaks and holds, a fall, what the guardian breathes, and the guardian itself. */
export const VOICES: Readonly<Record<MapId, { crack: Voice; gone: Voice; holds: Voice; fell: Voice; burnt: Voice; blow: Voice; roar: Voice }>> = {
  dragon: { crack: ['crack', 1, 1], gone: ['shatter', 0.8, 1], holds: ['chime', 1, 1], fell: ['sizzle', 0.9, 1], burnt: ['sizzle', 1, 1.25], blow: ['fire', 0.8, 1], roar: ['roar', 0.85, 1] },
  kraken: { crack: ['boards', 0.9, 1], gone: ['splash', 0.5, 1.2], holds: ['clack', 0.5, 0.8], fell: ['splash', 1, 1], burnt: ['splash', 1, 0.8], blow: ['splash', 0.8, 0.7], roar: ['howl', 0.75, 0.6] },
  clock: { crack: ['clack', 0.7, 1], gone: ['clack', 0.6, 0.7], holds: ['clack', 0.4, 1.2], fell: ['whoosh', 0.9, 0.7], burnt: ['steam', 1, 1.2], blow: ['steam', 0.9, 1], roar: ['howl', 0.8, 1.2] },
  temple: { crack: ['pebble', 1, 1], gone: ['boards', 0.7, 0.7], holds: ['pebble', 0.6, 1.3], fell: ['whoosh', 0.9, 0.7], burnt: ['sizzle', 1, 0.9], blow: ['steam', 0.8, 0.75], roar: ['roar', 0.7, 1.5] },
};
/** The one line under the display: what to do now. */
export function hint(g: Pick<DragonHud, 'map' | 'ph' | 'place' | 'out' | 'load'>): TKey {
  if (g.map === 'kraken') return g.out ? 'arcade.dragon.tip.krakenOut' : g.load > 0 ? 'arcade.dragon.tip.krakenBack' : 'arcade.dragon.tip.krakenGo';
  if (g.map === 'clock') return g.out ? 'arcade.dragon.tip.clockOut' : 'arcade.dragon.tip.clockGo';
  if (g.map === 'temple') return g.out ? 'arcade.dragon.tip.templeOut' : g.load > 0 ? 'arcade.dragon.tip.templeCarry' : 'arcade.dragon.tip.templeGo';
  return g.ph === 'intro' ? 'arcade.dragon.hintStart' : g.place > 0 ? 'arcade.dragon.hintNest' : g.out ? 'arcade.dragon.hintOut' : 'arcade.dragon.hint';
}
