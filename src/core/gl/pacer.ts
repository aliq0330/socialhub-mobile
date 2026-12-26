import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { Platform } from 'react-native';

import { below, strengthOf, weaker, type Strength } from './device';
import { createGovernor, easeFor, NO_EASE, type Ease, type Governor } from './governor';
import { recall, remember, useGraphicsNow, type GraphicsView, type Remembered } from './memory';
import { lowPowerNow } from './lowPower';
import { gpuName, pictureCost, screenQueueOf } from './pictures';
import type { ScreenQueue } from './screenQueue';
import { watchView, type ViewWatch } from './watch';

/** A full picture that is done this quickly at the lowest level: the phone is stronger than its name says, and starts higher the next time. */
const EASY_MS = 4.5;

/** The level of one 3D view on this phone and its pace while it is open: `device.ts` guesses, `memory.ts` remembers, `governor.ts` watches. */
export class Pacer {
  governor: Governor;
  private readonly watch: ViewWatch;
  private at = 0;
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
    this.governor = this.pace(before?.level === level ? before.ease : NO_EASE);
    this.watch = watchView(view, () => ({ level, auto, want: this.governor.ease.half || this.saving() ? 30 : 60, eased: this.governor.ease.picture + this.governor.ease.work }));
    useGraphicsNow.setState({ [view]: level });
  }
  static async open(gl: ExpoWebGLRenderingContext, view: GraphicsView, setting: 'auto' | Strength, most: Strength): Promise<Pacer> {
    const gpu = gpuName(gl);
    const before = await recall(view, gpu);
    const level = setting === 'auto' ? weaker(most, before?.level ?? strengthOf(gpu, Platform.OS)) : setting;
    return new Pacer(level, gl, view, gpu, setting === 'auto', before, screenQueueOf(gl));
  }
  /** The phone saves power: half the pictures, unless the level was chosen by hand. */
  private saving(): boolean {
    return this.auto && lowPowerNow();
  }
  private pace(start: Readonly<Ease>): Governor {
    return createGovernor({ start, measures: this.queue.measures, strong: this.level === 'high', saving: () => this.saving() });
  }
  private keep(level: Strength, ease: Readonly<Ease>, hurt = this.before?.hurt ?? false): void {
    // What a phone shows while it saves power says nothing about what it can do.
    if (this.auto && !lowPowerNow()) void remember(this.view, this.gpu, { level, ease: { ...ease }, hurt });
  }
  private lower(): 'lower' | null {
    if (!this.auto || this.level === 'low' || lowPowerNow()) return null;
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
      this.governor = this.pace(NO_EASE);
      return null;
    }
    const had = this.governor.ease;
    const ease = need ?? { picture: 3, half: true, work: 1 };
    this.governor = this.pace({ picture: Math.max(had.picture, ease.picture), half: had.half || ease.half, work: Math.max(had.work, ease.work) });
    return null;
  }
  /** After every picture; `lower` = this level is too much, begin again one level down. */
  frame(now: number, sums: number, waited: number, moving: boolean): 'lower' | null {
    if (moving && this.at > 0) this.watch.frame(now - this.at);
    this.at = moving ? now : 0;
    if (this.governor.frame(now, sums, waited, moving)) this.keep(this.level, this.governor.ease);
    return this.governor.spent ? this.lower() : null;
  }
  /** Everything is there and the first picture shows. */
  ready(): void {
    this.watch.ready();
  }
  close(): void {
    this.watch.close();
  }
}
