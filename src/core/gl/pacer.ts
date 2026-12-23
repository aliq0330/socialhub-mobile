import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { Platform } from 'react-native';

import { below, strengthOf, weaker, type Strength } from './device';
import { createGovernor, easeFor, NO_EASE, type Ease, type Governor } from './governor';
import { recall, remember, useGraphicsNow, type GraphicsView, type Remembered } from './memory';
import { gpuName, pictureCost, screenQueueOf } from './pictures';
import type { ScreenQueue } from './screenQueue';

/** A full picture that is done this quickly at the lowest level: the phone is stronger than its name says, and starts higher the next time. */
const EASY_MS = 4.5;

/** The level of one 3D view on this phone and its pace while it is open: `device.ts` guesses, `memory.ts` remembers, `governor.ts` watches. */
export class Pacer {
  governor: Governor;
  private constructor(
    readonly level: Strength,
    private readonly gl: ExpoWebGLRenderingContext,
    private readonly view: GraphicsView,
    private readonly gpu: string,
    /** The level was chosen here, not by the person: only then may it change by itself. */
    private readonly auto: boolean,
    private readonly before: Remembered | null,
    readonly queue: ScreenQueue,
  ) {
    this.governor = this.watch(before?.level === level ? before.ease : NO_EASE);
    useGraphicsNow.setState({ [view]: level });
  }
  static async open(gl: ExpoWebGLRenderingContext, view: GraphicsView, setting: 'auto' | Strength, most: Strength): Promise<Pacer> {
    const gpu = gpuName(gl);
    const before = await recall(view, gpu);
    const level = setting === 'auto' ? weaker(most, before?.level ?? strengthOf(gpu, Platform.OS)) : setting;
    return new Pacer(level, gl, view, gpu, setting === 'auto', before, screenQueueOf(gl));
  }
  private watch(start: Readonly<Ease>): Governor {
    return createGovernor({ start, measures: this.queue.measures, strong: this.level === 'high' });
  }
  private keep(level: Strength, ease: Readonly<Ease>, hurt = this.before?.hurt ?? false): void {
    if (this.auto) void remember(this.view, this.gpu, { level, ease: { ...ease }, hurt });
  }
  private lower(): 'lower' | null {
    if (!this.auto || this.level === 'low') return null;
    this.keep(below(this.level), NO_EASE, true);
    return 'lower';
  }

  /** Behind the loading screen, when everything is built: how long a picture takes decides on the first easing. `lower` = begin again one level down. */
  measure(draw: () => void): 'lower' | null {
    const ms = pictureCost(this.gl, draw, 3);
    if (ms === null) return null;
    const need = easeFor(ms);
    if (!need) {
      const down = this.lower();
      if (down) return down;
    }
    if (ms <= EASY_MS) {
      if (this.level === 'low' && !this.before?.hurt) this.keep('medium', NO_EASE);
      this.governor = this.watch(NO_EASE);
      return null;
    }
    const had = this.governor.ease;
    const ease = need ?? { picture: 3, half: true, work: 1 };
    this.governor = this.watch({ picture: Math.max(had.picture, ease.picture), half: had.half || ease.half, work: Math.max(had.work, ease.work) });
    return null;
  }
  /** After every picture; `lower` = this level is too much, begin again one level down. */
  frame(now: number, sums: number, waited: number, moving: boolean): 'lower' | null {
    if (this.governor.frame(now, sums, waited, moving)) this.keep(this.level, this.governor.ease);
    return this.governor.spent ? this.lower() : null;
  }
}
