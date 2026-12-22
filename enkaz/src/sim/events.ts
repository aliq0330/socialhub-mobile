import type { V3 } from './math.ts';
/** What happened in a step. Pictures, sounds and words are made from these alone; the simulation knows nothing of them. */
export type GameEvent =
  | { t: 'step'; p: V3; power: number } | { t: 'slam'; p: V3; power: number } | { t: 'roar'; p: V3; long: boolean } | { t: 'stagger'; p: V3 }
  | { t: 'tear'; p: V3; big: number } | { t: 'crash'; p: V3; big: number } | { t: 'topple'; p: V3; count: number } | { t: 'landed'; p: V3; big: number }
  | { t: 'beam'; on: boolean } | { t: 'charge' } | { t: 'cut'; p: V3 } | { t: 'throw'; p: V3 } | { t: 'grab'; what: 'crane' | 'clock' | 'train' }
  | { t: 'latched'; who: number; what: 'wall' | 'plate' | 'heart' } | { t: 'miss'; who: number } | { t: 'let'; who: number; speed: number } | { t: 'jump'; who: number } | { t: 'land'; who: number; speed: number }
  | { t: 'ripped'; who: number; plate: number; p: V3; left: number } | { t: 'healed'; plate: number } | { t: 'open' } | { t: 'hurt'; who: number } | { t: 'down'; who: number } | { t: 'back'; who: number }
  | { t: 'hurl'; who: number } | { t: 'struck'; p: V3 } | { t: 'impact'; p: V3 } | { t: 'born' } | { t: 'fight' } | { t: 'won'; who: number } | { t: 'lost' } | { t: 'boom'; p: V3 };
