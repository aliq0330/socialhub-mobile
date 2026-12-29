/**
 * Who works in the arcade, the cinema and the wedding hall (docs/PLACES.md §12): the engines of the café's barista and of the club's doorman, at other counters and other doors.
 * Every phone works them out for itself from the same news; nothing is stored or sent. The places are those of tools/venues/scenes (a test compares what it can).
 */
import type { Counter, Guest, Spot2, Spot3, Task, Thing } from './barista.ts';
import type { TreatId } from './treats.ts';

const GLASS: readonly Thing[] = [{ id: 'glass', what: 'glass', at: 'left' }, { id: 'cloth', what: 'cloth', at: 'right' }];
const BOTTLE: readonly Thing[] = [{ id: 'bottle', what: 'bottle', at: 'right' }, { id: 'glass', what: 'glass', at: 'left' }];
const POT: readonly Thing[] = [{ id: 'pot', what: 'pot', at: 'left' }];
const clamp = (v: number, from: number, to: number) => Math.max(from, Math.min(to, v));

/** What a snack bar does for an order: corn is popped, coffee is made, the rest is poured. */
const make = (corn: Spot2, tap: Spot2) => (item: TreatId): readonly Task[] =>
  item === 'popcorn' ? [{ at: corn, clip: 'Staff_brew', for: 3.6, hands: [], sound: 'pop' }]
    : item === 'coffee' ? [{ at: corn, clip: 'Staff_brew', for: 4.4, hands: POT, sound: 'steam' }]
      : [{ at: tap, clip: 'Staff_pour', for: 3.6, hands: BOTTLE, sound: 'pour' }];

// ---- the arcade: the prize counter in the north-east, 12.65 to 13.35 m from the middle, its one open end at +z ----
const ARCADE = { top: 1.08, x: 12.78, edge: 13.74, aisle: 14.02, from: 5.9, to: 10, end: 10.85 };
const arcadeAt = (z: number): Spot2 => ({ x: ARCADE.edge, z });
/** Heights of the card tables and of the round table in the lounge (tools/venues/models.json). */
const CLOTH = 0.752;
const ROUND = 0.46;
/** Where the guest of each chair with a table finds their order; whoever sits at a machine or on the stage finds it on the counter. */
export const ARCADE_SERVE_AT: Readonly<Record<string, Spot3>> = (() => {
  const out: Record<string, Spot3> = {};
  [[-12.2, -9.2], [-12.2, -5.6], [-8.6, -9.2], [-8.6, -5.6]].forEach(([x, z], t) => {
    // south, east, north, west: at the guest's right hand, beside the cards
    [[0.24, -0.27], [0.27, 0.24], [-0.24, 0.27], [-0.27, -0.24]].forEach(([dx, dz], i) => (out[`table-${t + 1}-${i + 1}`] = { x: x! + dx!, y: CLOTH, z: z! + dz! }));
  });
  [6.4, 7.4, 8.4, 9.4].forEach((z, i) => (out[`bar-${i + 1}`] = { x: ARCADE.x, y: ARCADE.top, z: z - 0.2 }));
  out['l1'] = { x: -10.98, y: ROUND, z: 8.52 };
  out['l2'] = { x: -10.62, y: ROUND, z: 8.52 };
  return out;
})();

export const ARCADE_COUNTER: Counter = {
  start: arcadeAt(7.4),
  rot: -Math.PI / 2,
  walk: 1.75, // the hall is large
  behind: (p) => p.x > 13.35 && p.z > 5.5 && p.z < 10.4,
  along(from, to) {
    const s = Math.sign(to.z - from.z) * 0.35;
    return Math.abs(from.z - to.z) > 1 ? [{ x: ARCADE.aisle, z: from.z + s }, { x: ARCADE.aisle, z: to.z - s }, { ...to }] : [{ ...to }];
  },
  exit: (from) => [{ x: ARCADE.aisle, z: Math.min(from.z + 0.5, ARCADE.end - 0.2) }, { x: ARCADE.aisle, z: ARCADE.end }],
  door: () => ({ x: ARCADE.aisle, z: ARCADE.end }),
  work: [
    { at: arcadeAt(7.4), clip: 'Staff_wipe', for: 14, hands: GLASS },
    { at: arcadeAt(8.9), clip: 'Staff_brew', for: 8, hands: [], sound: 'pop' },
    { at: arcadeAt(6.3), clip: 'Staff_wipe', for: 11, hands: GLASS },
  ],
  make: make(arcadeAt(8.9), arcadeAt(7.9)),
  serve: ARCADE_SERVE_AT,
  top: (g: Guest) => ({ x: ARCADE.x, y: ARCADE.top, z: clamp(g.z, ARCADE.from, ARCADE.to) }),
  edge: (p) => arcadeAt(p.z),
  onTop: (p) => p.y === ARCADE.top,
};

// ---- the cinema: the snack bar on the right of the foyer; nobody carries a tray through the dark hall, so everything is fetched ----
const CINEMA = { top: 1.07, x: 8.32, edge: 9.42, aisle: 9.85, from: -10.35, to: -9.95 };
const cinemaAt = (z: number): Spot2 => ({ x: CINEMA.edge, z });
export const CINEMA_COUNTER: Counter = {
  start: cinemaAt(-10.2),
  rot: -Math.PI / 2,
  walk: 1.25,
  behind: (p) => p.x > 9.25 && p.z < -8,
  along: (from, to) => (Math.abs(from.z - to.z) > 1 ? [{ x: CINEMA.aisle, z: from.z + Math.sign(to.z - from.z) * 0.3 }, { x: CINEMA.aisle, z: to.z - Math.sign(to.z - from.z) * 0.3 }, { ...to }] : [{ ...to }]),
  exit: (from) => [{ ...from }],
  door: () => ({ x: CINEMA.aisle, z: -10.2 }),
  work: [
    { at: cinemaAt(-10.2), clip: 'Staff_wipe', for: 15, hands: GLASS },
    { at: cinemaAt(-11.6), clip: 'Staff_brew', for: 9, hands: [], sound: 'pop' },
    { at: cinemaAt(-9.6), clip: 'Staff_wipe', for: 10, hands: GLASS },
  ],
  make: make(cinemaAt(-11.6), cinemaAt(-9.6)),
  serve: {},
  // between the till and the glass case, where the top is free
  top: (g: Guest) => ({ x: CINEMA.x, y: CINEMA.top, z: clamp(g.z, CINEMA.from, CINEMA.to) }),
  edge: (p) => cinemaAt(p.z),
  onTop: () => true,
};

/** Who has just come within reach of a greeter; `known` remembers them until they have left the room. */
export function arrivals(post: Spot2, reach: number, guests: readonly Guest[], known: Set<string>): string[] {
  for (const id of known) if (!guests.some((g) => g.id === id)) known.delete(id);
  const out = guests.filter((g) => !known.has(g.id) && Math.hypot(g.x - post.x, g.z - post.z) <= reach).map((g) => g.id);
  for (const id of out) known.add(id);
  return out;
}

/** Behind the ticket desk on the left of the foyer, between the two chairs. */
export const TICKETS_AT = { x: -9.2, z: -10.8, rot: Math.PI / 2 } as const;
/** On the edge of the runner, before those who have just come in (they appear at z -8 and look into the hall). */
export const HOST_AT = { x: -1.95, z: -3.7, rot: Math.PI - 0.45 } as const;
