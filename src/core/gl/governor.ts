/**
 * The pace of a 3D view that is moved by a finger (the world map, the home builder). It decides on every screen refresh whether a picture is due, watches how long
 * pictures really take, and lets the view ease itself in small steps that cost nothing to take. Steady beats fast: a phone that cannot hold the full rate gets an even
 * half of it instead of a wobble in between. Pure numbers; the view says what a step means.
 */
export interface Ease {
  /** Fewer pixels: a step of `SHARES`. */
  picture: number;
  /** Half the pictures a second. */
  half: boolean;
  /** Less to work out and to look up (shadows, fine things, signs). */
  work: number;
}
export const NO_EASE: Readonly<Ease> = { picture: 0, half: false, work: 0 };

/** Share of the pixels of each side at every picture step. */
export const SHARES = [1, 0.86, 0.74, 0.62] as const;
export const shareOf = (e: Readonly<Ease>): number => SHARES[Math.min(SHARES.length - 1, Math.max(0, e.picture))]!;

/** One picture may take the graphics chip this long (ms) at the full and at the half rate, so that there is room for everything else. */
const FULL_BUDGET = 12.5;
const HALF_BUDGET = 25;
/** The easing a view starts with when one full picture took `ms` behind the loading screen; null = this level is too much for the phone. */
export function easeFor(ms: number): Ease | null {
  for (const picture of [0, 1, 2]) if (ms * SHARES[picture]! ** 2 <= FULL_BUDGET) return { picture, half: false, work: 0 };
  for (const picture of [0, 1, 2, 3]) if (ms * SHARES[picture]! ** 2 <= HALF_BUDGET) return { picture, half: true, work: picture > 1 ? 1 : 0 };
  return ms * SHARES[3] ** 2 < 42 ? { picture: 3, half: true, work: 1 } : null;
}

/** Refresh times (ms) of the screens there are: 120, 90 and 60 Hz. */
const SCREENS = [1000 / 120, 1000 / 90, 1000 / 60] as const;
/** The time between two pictures on a screen of this refresh time: a whole number of refreshes, or the pictures come unevenly. */
export function intervalOf(refresh: number, half: boolean, strong: boolean): number {
  if (half) return 1000 / 30;
  if (Math.abs(refresh - SCREENS[1]) < 1) return strong ? refresh : refresh * 2;
  return 1000 / 60;
}

/** Pictures are judged this many ms at a time, and at least this many of them. */
const WINDOW_MS = 900;
const LEAST = 12;
/** So much slower than wanted counts as slow; so much is slow at once. */
const SLOW = 1.24;
const VERY_SLOW = 1.75;
const SMOOTH = 1.07;
/** Smooth windows before the last step is taken back, once. */
const RECOVERY = 24;
/** ms waited for the graphics chip per picture from which it is the one that is late. */
const CHIP_LATE = 1.5;
/** A single stop (a file arrived, the app came back) says nothing about the pace. */
const HITCH = 260;

export interface Governor {
  readonly ease: Readonly<Ease>;
  /** Every step is taken and it is still slow: the view should start lower. */
  readonly spent: boolean;
  /** Call on every screen refresh: whether a picture is due. */
  due(now: number): boolean;
  /** After a picture: when it was due, how long JavaScript worked on it and waited for the chip, and whether the view is moving. Answers the new easing when it changed. */
  frame(now: number, sums: number, waited: number, moving: boolean): Readonly<Ease> | null;
}

/** `saving`: the phone saves power at the moment; half the pictures are enough then, whatever the easing says. */
export function createGovernor(o: { start?: Readonly<Ease>; measures: boolean; strong?: boolean; workSteps?: number; saving?: () => boolean }): Governor {
  const halved = () => ease.half || (o.saving?.() ?? false);
  const most = o.workSteps ?? 1;
  let ease: Ease = { ...(o.start ?? NO_EASE) };
  let refresh: number = SCREENS[2];
  const ticks: number[] = [];
  let ticked = 0;
  let drawn = 0;
  let time = 0, count = 0, worked = 0, waits = 0, slow = 0, smooth = 0, over = 0;
  let before: Ease | null = null;
  let tried = false;
  const clear = () => void (time = count = worked = waits = 0);
  /** The next step down: what helps depends on who is late. */
  const next = (chip: boolean): Ease | null => {
    const { picture, half, work } = ease;
    if (!chip && work < most) return { picture, half, work: work + 1 };
    if (chip && picture < 2 && !half) return { picture: picture + 1, half, work };
    if (!half) return { picture, half: true, work };
    if (picture < SHARES.length - 1) return { picture: picture + 1, half, work };
    if (work < most) return { picture, half, work: work + 1 };
    return null;
  };
  return {
    get ease() {
      return ease;
    },
    get spent() {
      return over >= 3;
    },
    due(now) {
      const gap = now - ticked;
      ticked = now;
      if (gap > 4 && gap < 40) {
        ticks.push(gap);
        if (ticks.length >= 40) {
          // the quickest refreshes tell what the screen can do; the others waited for our own work
          ticks.sort((a, b) => a - b);
          const quick = ticks[4]!;
          refresh = SCREENS.reduce((a, b) => (Math.abs(b - quick) < Math.abs(a - quick) ? b : a), SCREENS[2] as number);
          ticks.length = 0;
        }
      }
      return drawn === 0 || now - drawn >= intervalOf(refresh, halved(), o.strong ?? false) - refresh * 0.45;
    },
    frame(now, sums, waited, moving) {
      const ms = now - drawn;
      const first = drawn === 0;
      drawn = now;
      if (!moving) {
        clear();
        return null;
      }
      if (first || ms > HITCH) return null;
      time += ms;
      worked += sums;
      waits += waited;
      count++;
      if (time < WINDOW_MS || count < LEAST) return null;
      const want = intervalOf(refresh, halved(), o.strong ?? false);
      const [average, late, own] = [time / count, waits / count, worked / count];
      clear();
      const bad = average > want * VERY_SLOW;
      slow = average > want * SLOW ? slow + 1 : 0;
      smooth = average < want * SMOOTH ? smooth + 1 : 0;
      if (bad || slow >= 2) {
        slow = 0;
        if (before && tried) before = null;
        // JavaScript alone fills the picture's time: fewer pixels would not help
        const chip = o.measures ? late >= CHIP_LATE || own < want * 0.6 : own < want * 0.6;
        let to = next(chip);
        if (to && bad && !to.half && average > 30) to = { ...to, half: true };
        if (!to) {
          if (average > 50) over++;
          return null;
        }
        before = ease;
        return (ease = to);
      }
      if (before && !tried && smooth >= RECOVERY && late < CHIP_LATE && own < want * (halved() ? 0.3 : 0.5)) {
        // only a hot moment (loading, a notification): one step back, once, so the picture never pumps
        tried = true;
        smooth = 0;
        ease = before;
        before = null;
        return ease;
      }
      return null;
    },
  };
}
