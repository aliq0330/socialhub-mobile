/**
 * What a game that draws all the time gives up when the phone cannot keep the pace, in small steps that cost nothing to take. The scene is
 * never built again while somebody plays: that alone stood still for seconds. Pure numbers; the game says what a step means.
 *
 * `picture`: fewer pixels in the 3D picture (the display on top stays sharp). `work`: less to work out per frame. Which of the two helps is
 * known on a phone: if the game had to wait for the graphics chip it is the picture, otherwise the work.
 */
export interface Relief {
  picture: number;
  work: number;
}

/** Share of the chosen sharpness (each side) at every picture step: about 78 %, 61 % and 49 % of the pixels. */
export const PICTURE_STEPS = [1, 0.88, 0.78, 0.7] as const;
export const pictureShare = (step: number): number => PICTURE_STEPS[Math.min(PICTURE_STEPS.length - 1, Math.max(0, step))]!;

/** The same on a phone whose picture was already made softer before the game (`fit`): never less than half the chosen sharpness in all. */
export const easedShare = (step: number, fit: number): number => Math.max(pictureShare(step), Math.min(1, 0.5 / Math.max(0.1, fit)));

/**
 * Working out and sending one picture takes so many ms (the quickest of the few behind the loading screen): this phone will not come near 60 a second.
 * Thirty even pictures from the first moment look calmer than forty uneven ones and a minute of small steps on the way down.
 */
export const HEAVY_MS = 21;
export const startsCalm = (times: readonly number[]): boolean => times.length > 1 && Math.min(...times) > HEAVY_MS;

/** Frames are judged this many ms at a time. */
export const WINDOW_MS = 1500;
/** So much slower than wanted (average of a window) counts as slow, so close to it as smooth. */
const SLOW = 1.22;
const SMOOTH = 1.06;
/** Slow windows before a step, smooth windows (half a minute) before one is taken back. */
const PATIENCE = 2;
const RECOVERY = 20;
/** Average ms waited per frame from which the graphics chip is the one that is late. */
const CHIP_LATE_MS = 1.5;
/** A single stop (the app came back, a file arrived) says nothing about the pace. */
const HITCH_MS = 250;

export interface ReliefWatch {
  readonly now: Readonly<Relief>;
  /** True when every step is used up and the game is still slow: the next match should start lower. */
  readonly spent: boolean;
  /** One frame: its length and how long it waited for the graphics chip. Answers the new steps when they changed. */
  frame(ms: number, waited: number): Readonly<Relief> | null;
}

export function createRelief(o: { fps: () => number; workSteps: number; measures: boolean; pictureSteps?: number; /** Steps of work taken before the first picture is seen. */ work?: number }): ReliefWatch {
  const most: Relief = { picture: o.pictureSteps ?? PICTURE_STEPS.length - 1, work: o.workSteps };
  let now: Relief = { picture: 0, work: Math.min(o.work ?? 0, o.workSteps) };
  let time = 0;
  let frames = 0;
  let waits = 0;
  let slow = 0;
  let smooth = 0;
  let spent = false;
  /** The step taken last, to be tried without once; if that was too early it stays for good. */
  let last: keyof Relief | null = null;
  let tried = false;
  const step = (key: keyof Relief, by: number) => {
    now = { ...now, [key]: now[key] + by };
    return now;
  };
  return {
    get now() {
      return now;
    },
    get spent() {
      return spent;
    },
    frame(ms, waited) {
      if (!(ms > 0) || ms > HITCH_MS) return null;
      time += ms;
      waits += waited;
      frames++;
      if (time < WINDOW_MS) return null;
      const want = 1000 / (o.fps() > 0 ? o.fps() : 60);
      const average = time / frames;
      const late = waits / frames;
      time = frames = waits = 0;
      slow = average > want * SLOW ? slow + 1 : 0;
      smooth = average < want * SMOOTH && late < CHIP_LATE_MS ? smooth + 1 : 0;
      if (slow >= PATIENCE) {
        slow = 0;
        const first: keyof Relief = !o.measures || late >= CHIP_LATE_MS ? 'picture' : 'work';
        const other: keyof Relief = first === 'picture' ? 'work' : 'picture';
        const key = now[first] < most[first] ? first : now[other] < most[other] ? other : null;
        if (!key) {
          spent = true;
          return null;
        }
        last = key;
        return step(key, 1);
      }
      // Only a hot moment (loading, a notification): give the last step back, once, so that the picture never pumps.
      if (last && !tried && smooth >= RECOVERY) {
        tried = true;
        smooth = 0;
        const key = last;
        last = null;
        return step(key, -1);
      }
      return null;
    },
  };
}
