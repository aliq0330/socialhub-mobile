/**
 * Who works behind a counter (docs/PLACES.md §10, §11: the café's barista, the night club's bartender): what they do, second by second, without a picture. They wipe glasses and make coffee, greet who comes in, prepare what somebody has
 * ordered and carry it to the table (or put it on the bar), and go back to work. Every phone works this out for itself from the same news (who came, who ordered what), so
 * nothing of it is stored or sent. Metres and headings like the layouts: 0 looks towards +z.
 */
import type { TreatId } from './treats.ts';

export interface Spot2 {
  x: number;
  z: number;
}
export interface Guest extends Spot2 {
  id: string;
  seatId: string | null;
  /** Sits already (and is not on the way to the chair). */
  sits: boolean;
}
export interface Order {
  /** Counts up; the same order twice is one. */
  n: number;
  item: TreatId;
  to: string;
}
export interface Spot3 extends Spot2 {
  y: number;
}
export type BaristaLine = { say: 'hello'; to: string } | { say: 'soon'; item: TreatId } | { say: 'enjoy'; to: string } | { say: 'bar'; to: string } | { say: 'offer' };
export type ThingId = TreatId | 'tray' | 'glass' | 'cloth' | 'pot' | 'shaker' | 'bottle';
export interface Thing {
  /** Stays the same while it goes from hand to hand, so that a picture can lead it there softly. */
  id: string;
  what: ThingId;
  at: 'left' | 'right' | 'tray' | { x: number; y: number; z: number };
}
export type BaristaClip = 'Staff_greet' | 'Staff_thanks' | 'Staff_talk' | 'Staff_wipe' | 'Staff_brew' | 'Staff_carry' | 'Staff_carry_walk' | 'Staff_serve' | 'Staff_shake' | 'Staff_pour' | 'Idle' | 'Walk';
export interface BaristaPose extends Spot2 {
  rot: number;
  clip: BaristaClip;
  /** Metres a second over the floor. */
  speed: number;
  things: readonly Thing[];
  line: BaristaLine | null;
  /** Somebody they look at, if it is not straight ahead. */
  look: Spot2 | null;
}

export const WALK_SPEED = 1.25;
/** Clip times (tools/avatars/build_staff.py): the cup is taken from the tray, stands on the table, the arm is back. */
const TAKE = 0.75;
const LET_GO = 1.6;
const SERVED = 2.6;
/** How far ahead the hand puts something down. */
export const REACH = 0.6;
const BREW: Readonly<Record<TreatId, number>> = { tea: 3.4, coffee: 5, lemonade: 3.4, cake: 2.4, cocktail: 4, popcorn: 3, soda: 2.4 };
const LINE_SECONDS = 3.6;
/** What was served stays this long (seconds), and this long after its guest got up. */
const STAYS = 240;
const LEFT_OVER = 25;
/** One thing done at the counter: where, with which movement, for how long, with what in the hands and what is heard. */
export interface Task {
  at: Spot2;
  clip: BaristaClip;
  for: number;
  hands: readonly Thing[];
  sound?: CounterSound;
}
export type CounterSound = 'cup' | 'steam' | 'shake' | 'ice' | 'pour' | 'pop';
/** The counter somebody works behind. Everything else about them is the same in every venue. */
export interface Counter {
  /** Where they stand at first, and where they look while they work. */
  start: Spot2;
  rot: number;
  /** Metres a second. */
  walk: number;
  /** Is this place behind the counter? */
  behind(p: Spot2): boolean;
  /** From one place behind the counter to another, on the way through the aisle. */
  along(from: Spot2, to: Spot2): Spot2[];
  /** The way from a place behind the counter to the open floor, out of the end that is nearer to `to`. The last point lies on open floor. */
  exit(from: Spot2, to: Spot2): Spot2[];
  /** The end of the counter from where one goes to this table. */
  door(table: Spot2): Spot2;
  /** The work they do when nobody wants anything, one after the other. */
  work: readonly Task[];
  /** What they do for an order, one after the other. */
  make(item: TreatId): readonly Task[];
  /** Where on the table a guest of this chair is served. */
  serve: Readonly<Record<string, Spot3>>;
  /** Where on the counter somebody finds it who does not sit at a table, and where to stand to put it there. */
  top(g: Guest): Spot3;
  edge(at: Spot2): Spot2;
  /** Is this place on the counter itself? */
  onTop(at: Spot3): boolean;
}

const GLASS: readonly Thing[] = [{ id: 'glass', what: 'glass', at: 'left' }, { id: 'cloth', what: 'cloth', at: 'right' }];
const POT: readonly Thing[] = [{ id: 'pot', what: 'pot', at: 'left' }];
/** The aisle behind the café's bar: they work at its edge and walk in its middle. */
const AISLE = 5.62;
const EDGE = 5.36;
const BAR = { y: 1.095, z: 4.36, from: -2.7, to: 2.7 };
const WIPES_AT = 0.62;
const BREWS_AT = -1.75;

const OKEY_TOP = 0.752;
const BISTRO_TOP = 0.618;
const seat = (x: number, y: number, z: number) => ({ x, y, z });
/** Where on the table a guest of this chair is served. Heights are those of the table tops in tools/venues/scenes/cafe.py. */
export const SERVE_AT: Readonly<Record<string, { x: number; y: number; z: number }>> = (() => {
  const out: Record<string, { x: number; y: number; z: number }> = {};
  for (const [id, x, z] of [['okey-a', -2.3, -1.75], ['okey-b', 1.35, -1.95], ['okey-c', -1.75, 1.45], ['okey-d', 2.15, 1.3]] as const) {
    // the four sides in the order of the chairs: south, east, north, west; beside the rack, at the guest's right hand
    [[0.2, -0.17], [0.17, 0.2], [-0.2, 0.17], [-0.17, -0.2]].forEach(([dx, dz], i) => (out[`${id}-${i + 1}`] = seat(x + dx!, OKEY_TOP, z + dz!)));
  }
  for (const [id, x, z] of [['a', -5.35, 0], ['b', -5.35, -3.9], ['c', -5.35, 3.9]] as const) {
    out[`${id}-1`] = seat(x - 0.29, 0.722, z - 0.27);
    out[`${id}-2`] = seat(x + 0.29, 0.722, z + 0.27);
  }
  [-2.1, -0.75, 0.6, 1.95].forEach((x, i) => (out[`stool-${i + 1}`] = seat(x + 0.2, BAR.y, BAR.z)));
  out['sofa-1'] = seat(4.72, 0.353, -3.5);
  out['sofa-2'] = seat(4.72, 0.353, -3.2);
  out['arm-1'] = seat(4.38, 0.353, -3.7);
  out['arm-2'] = seat(4.38, 0.353, -3.0);
  [-3.95, -2.75].forEach((x, i) => {
    out[`bench-${i + 1}`] = seat(x + 0.02, BISTRO_TOP, -5.6);
    out[`bistro-${i + 1}`] = seat(x + 0.02, BISTRO_TOP, -5.2);
  });
  out['nook-1'] = seat(5.68, 0.595, 4.28);
  out['nook-2'] = seat(5.48, 0.595, 4.62);
  return out;
})();

/** Ways and floor of the room, given by the world module. */
export interface Floor {
  path(from: Spot2, to: Spot2): readonly Spot2[] | null;
  open(x: number, z: number): boolean;
}

export const CAFE_COUNTER: Counter = {
  start: { x: WIPES_AT, z: EDGE },
  rot: Math.PI,
  walk: WALK_SPEED,
  behind: (p) => p.z > 5.2 && Math.abs(p.x) < 3.4,
  along(from, to) {
    const s = Math.sign(to.x - from.x) * 0.3;
    return Math.abs(from.x - to.x) > 0.8 ? [{ x: from.x + s, z: AISLE }, { x: to.x - s, z: AISLE }, { ...to }] : [{ ...to }];
  },
  exit: (from) => [{ x: from.x, z: AISLE + 0.06 }],
  door: (table) => ({ x: Math.sign(table.x - 0.2) * 3.6, z: 4.4 }),
  work: [
    { at: { x: BREWS_AT, z: EDGE }, clip: 'Staff_brew', for: 9, hands: POT, sound: 'steam' },
    { at: { x: WIPES_AT, z: EDGE }, clip: 'Staff_wipe', for: 18, hands: GLASS },
  ],
  make: (item) => [{ at: { x: BREWS_AT, z: EDGE }, clip: 'Staff_brew', for: BREW[item], hands: POT, ...(item === 'coffee' || item === 'tea' ? { sound: 'steam' as const } : null) }],
  serve: SERVE_AT,
  top: (g) => ({ x: Math.max(BAR.from, Math.min(BAR.to, g.x)), y: BAR.y, z: BAR.z }),
  edge: (at) => ({ x: at.x, z: EDGE }),
  onTop: (at) => at.y === BAR.y,
};

const near = (a: Spot2, b: Spot2) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (from: Spot2, to: Spot2) => Math.atan2(to.x - from.x, to.z - from.z);

/** Where to stand to reach the table: open floor an arm away from the place, not on anybody, the shortest way from the bar's end first. */
export function standFor(floor: Floor, at: Spot2, from: Spot2, taken: readonly Spot2[]): Spot2 | null {
  let best: Spot2 | null = null;
  let score = Infinity;
  for (const r of [REACH, REACH + 0.12, REACH + 0.26, REACH + 0.42, REACH + 0.6, REACH + 0.85]) {
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const p = { x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r };
      if (!floor.open(p.x, p.z) || taken.some((t) => near(t, p) < 0.45)) continue;
      const s = near(p, from) + r * 6 + (taken.some((t) => near(t, p) < 0.6) ? 1.5 : 0);
      if (s < score) {
        score = s;
        best = p;
      }
    }
  }
  return best;
}

type Step =
  | { do: 'walk'; way: Spot2[]; tray: Order | null }
  | { do: 'turn'; to: number }
  | { do: 'stand'; clip: BaristaClip; for: number; hands: readonly Thing[]; start?: () => void; look?: Spot2 }
  | { do: 'serve'; order: Order; at: { x: number; y: number; z: number } }
  | { do: 'then'; run: () => void };

export interface Barista {
  /** To this second (any clock that only grows). A long gap is caught up with. */
  step(now: number, guests: readonly Guest[]): BaristaPose;
  order(o: Order): void;
  /** Says hello to somebody, once; `again` when the first hello was said where nobody could see it. */
  greet(id: string, again?: boolean): void;
  /** Says something where they stand, if they are not busy with an order. */
  offer(): void;
  readonly busy: boolean;
}

/** `onServed` is told when an order stands before its guest, `onSound` when something can be heard. */
export function createBarista(floor: Floor, on: { served?: (o: Order) => void; sound?: (s: CounterSound) => void } = {}, counter: Counter = CAFE_COUNTER): Barista {
  const pos: Spot2 = { ...counter.start };
  let rot = counter.rot;
  const behindBar = (p: Spot2) => counter.behind(p);
  let now = -1;
  let guests: readonly Guest[] = [];
  let steps: Step[] = [];
  let since = 0;
  let begun = false;
  let turn = 0;
  let speed = 0;
  let line: BaristaLine | null = null;
  let lineEnds = 0;
  let current: Order | null = null;
  let lastOrder = -1;
  const orders: Order[] = [];
  const hellos: string[] = [];
  let greeted = new Set<string>();
  let offered = false;
  let served: { id: string; what: ThingId; at: { x: number; y: number; z: number }; to: string; seat: string | null; ends: number }[] = [];

  const say = (l: BaristaLine) => {
    line = l;
    lineEnds = now + LINE_SECONDS;
  };
  const guest = (id: string) => guests.find((g) => g.id === id);
  /** A way that leaves and enters the bar at its ends. */
  const way = (from: Spot2, to: Spot2): Spot2[] => {
    if (behindBar(from) && behindBar(to)) return counter.along(from, to);
    if (behindBar(from)) {
      const out = counter.exit(from, to);
      return [...out, ...(floor.path(out[out.length - 1]!, to) ?? [to])];
    }
    if (behindBar(to)) {
      const into = counter.exit(to, from).reverse();
      return [...(floor.path(from, into[0]!) ?? [into[0]!]), ...into.slice(1), { ...to }];
    }
    return [...(floor.path(from, to) ?? [to])];
  };
  const go = (to: Spot2, tray: Order | null): Step => ({ do: 'walk', way: way(pos, to), tray });

  /** A piece of work: go there, look over the counter, do it. */
  const task = (w: Task): Step[] => [{ do: 'then', run: () => void steps.unshift(go(w.at, null)) }, { do: 'turn', to: counter.rot }, { do: 'stand', clip: w.clip, for: w.for, hands: w.hands, start: () => w.sound && on.sound?.(w.sound) }];
  const work = () => {
    steps = task(counter.work[turn++ % counter.work.length]!);
  };
  const hello = (id: string) => {
    const g = guest(id);
    if (!g) return;
    steps = [
      { do: 'then', run: () => say({ say: 'hello', to: id }) },
      { do: 'turn', to: counter.rot + Math.max(-1.2, Math.min(1.2, wrap(towards(pos, g) - counter.rot))) },
      { do: 'stand', clip: 'Staff_greet', for: 3.1, hands: [], look: g },
    ];
  };
  const deliver = (o: Order) => {
    const g = guest(o.to);
    if (!g) return done(o);
    const spot = g.sits && g.seatId ? counter.serve[g.seatId] : undefined;
    // whoever stands finds it on the bar, and so does whoever sits at it
    const table = spot && !counter.onTop(spot) ? spot : null;
    const at = spot ?? counter.top(g);
    const stand = table ? standFor(floor, table, counter.door(table), guests.filter((q) => q.id !== o.to || q.sits)) : counter.edge(at);
    if (!stand) return done(o);
    steps = [
      go(stand, o),
      { do: 'turn', to: towards(stand, at) },
      { do: 'then', run: () => say(table || spot ? { say: 'enjoy', to: o.to } : { say: 'bar', to: o.to }) },
      { do: 'serve', order: o, at },
      ...(table ? [{ do: 'stand' as const, clip: 'Staff_thanks' as const, for: 1.9, hands: [] }] : []),
    ];
    return undefined;
  };
  const done = (o: Order) => {
    if (current?.n === o.n) current = null;
  };
  const next = () => {
    current = null;
    const o = orders.shift();
    if (o) {
      current = o;
      steps = [
        { do: 'then', run: () => say({ say: 'soon', item: o.item }) },
        ...counter.make(o.item).flatMap(task),
        { do: 'then', run: () => deliver(o) },
      ];
      return;
    }
    const h = hellos.shift();
    if (h && guest(h) && behindBar(pos)) return hello(h);
    return work();
  };

  /** One small piece of time. */
  const tick = (dt: number) => {
    if (steps.length === 0) next();
    const s = steps[0];
    speed = 0;
    if (!s) return;
    if (!begun) {
      begun = true;
      since = 0;
      if (s.do === 'stand') s.start?.();
    }
    since += dt;
    const over = () => {
      // a step may have put new ones in its place
      if (steps[0] === s) steps.shift();
      begun = false;
    };
    if (s.do === 'then') {
      steps.shift();
      begun = false;
      s.run();
    } else if (s.do === 'turn') {
      if (face(s.to, dt)) over();
    } else if (s.do === 'stand') {
      if (s.look) face(rot, dt);
      if (since >= s.for) over();
    } else if (s.do === 'serve') {
      if (since >= LET_GO && !served.some((v) => v.id === `order-${s.order.n}`)) {
        const g = guest(s.order.to);
        served = [...served.filter((v) => near(v.at, s.at) > 0.12), { id: `order-${s.order.n}`, what: s.order.item, at: s.at, to: s.order.to, seat: g?.seatId ?? null, ends: now + STAYS }];
        on.sound?.('cup');
        on.served?.(s.order);
      }
      if (since >= SERVED) {
        done(s.order);
        over();
      }
    } else {
      const to = s.way[0];
      if (!to) return over();
      const d = near(pos, to);
      const r = towards(pos, to);
      if (d < 0.03) {
        s.way.shift();
        if (s.way.length === 0) over();
        return;
      }
      // turns into the way first, and slows down before the end
      const off = Math.abs(wrap(r - rot));
      if (d > 0.12) face(r, dt);
      const last = s.way.length === 1;
      speed = counter.walk * (off > 1.3 ? 0.25 : off > 0.6 ? 0.6 : 1) * (last ? Math.max(0.3, Math.min(1, d / 0.45)) : 1);
      const step = Math.min(d, speed * dt);
      pos.x += ((to.x - pos.x) / d) * step;
      pos.z += ((to.z - pos.z) / d) * step;
    }
    return undefined;
  };
  const wrap = (a: number) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  const face = (to: number, dt: number): boolean => {
    const d = wrap(to - rot);
    const step = 5.2 * dt;
    if (Math.abs(d) <= step) {
      rot = to;
      return true;
    }
    rot = wrap(rot + Math.sign(d) * step);
    return false;
  };

  const things = (): Thing[] => {
    const out: Thing[] = served.map((v) => ({ id: v.id, what: v.what, at: v.at }));
    const s = steps[0];
    if (s?.do === 'walk' && s.tray) out.push({ id: 'tray', what: 'tray', at: 'left' }, { id: `order-${s.tray.n}`, what: s.tray.item, at: 'tray' });
    // between the bar and the table there is a turn: the tray stays in the hand
    if ((s?.do === 'turn' || s?.do === 'then') && steps.some((q) => q.do === 'serve') && current) out.push({ id: 'tray', what: 'tray', at: 'left' }, { id: `order-${current.n}`, what: current.item, at: 'tray' });
    if (s?.do === 'serve') {
      out.push({ id: 'tray', what: 'tray', at: 'left' });
      if (since < LET_GO) out.push({ id: `order-${s.order.n}`, what: s.order.item, at: since < TAKE ? 'tray' : 'right' });
    }
    if (s?.do === 'stand') out.push(...s.hands);
    return out;
  };
  const clip = (): BaristaClip => {
    const s = steps[0];
    if (!s) return 'Idle';
    if (s.do === 'walk') return s.tray ? 'Staff_carry_walk' : 'Walk';
    if (s.do === 'serve') return 'Staff_serve';
    if (s.do === 'stand') return s.clip;
    return steps.some((q) => q.do === 'serve') ? 'Staff_carry' : 'Idle';
  };

  /** Lets go of the work in hand; a way that has begun is walked to its end. */
  const rest = () => {
    if (steps[0]?.do === 'walk') return void (steps = steps.slice(0, 1));
    steps = [];
    begun = false;
  };

  return {
    get busy() {
      return current !== null || orders.length > 0;
    },
    order(o) {
      if (o.n <= lastOrder) return;
      lastOrder = o.n;
      orders.push(o);
      // work and greetings wait, an order that is being made does not
      if (!current) rest();
    },
    greet(id, again = false) {
      if (hellos.includes(id) || (greeted.has(id) && !again)) return;
      greeted.add(id);
      hellos.push(id);
      if (!current && !(steps[0]?.do === 'stand' && steps[0].clip === 'Staff_greet')) rest();
    },
    offer() {
      if (offered || current || orders.length > 0) return;
      offered = true;
      say({ say: 'offer' });
      if (steps[0]?.do === 'stand') {
        steps = [{ do: 'stand', clip: 'Staff_talk', for: 4, hands: [] }];
        begun = false;
      }
    },
    step(t, list) {
      guests = list;
      if (now < 0) now = t;
      const here = new Set(list.map((g) => g.id));
      greeted = new Set([...greeted].filter((id) => here.has(id) || hellos.includes(id)));
      // the phone was in a pocket: at most a minute is lived through again, in larger steps
      let left = Math.max(0, Math.min(60, t - now));
      now = t - left;
      while (left > 1e-6) {
        const dt = Math.min(left, left > 1 ? 0.1 : 0.05);
        left -= dt;
        now += dt;
        tick(dt);
      }
      now = t;
      served = served.map((v) => {
        const g = list.find((q) => q.id === v.to);
        return v.seat && g?.seatId !== v.seat && v.ends > t + LEFT_OVER ? { ...v, ends: t + LEFT_OVER } : v;
      }).filter((v) => v.ends > t);
      if (line && t > lineEnds) line = null;
      const s = steps[0];
      const target = s?.do === 'stand' && s.look ? s.look : line?.say === 'offer' || line?.say === 'enjoy' || line?.say === 'bar' ? (guest('to' in line ? line.to : (list[0]?.id ?? '')) ?? null) : null;
      return { x: pos.x, z: pos.z, rot, clip: clip(), speed, things: things(), line, look: target ? { x: target.x, z: target.z } : null };
    },
  };
}

/** Before the first step: at the wiping place, with nothing in the hands. */
export const atRest = (c: Counter) => ({ ...c.start, rot: c.rot, clip: 'Idle', speed: 0, things: [], say: null, look: null });
