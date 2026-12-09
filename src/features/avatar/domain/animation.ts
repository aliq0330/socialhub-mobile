import { translateOr } from '../../../core/i18n/translate.ts';
/**
 * Animation ids and a small, renderer-independent controller.
 *
 * Ids are stable strings stored in avatar configs and used by every renderer. Which ids a
 * renderer can actually play is declared by that renderer (`supported`), so the app never claims
 * an animation works when it does not.
 */

export const ANIMATION_IDS = ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate'] as const;
export type AnimationId = (typeof ANIMATION_IDS)[number];

export interface AnimationDef {
  id: AnimationId;
  label: string;
  /** Loops until replaced (true) or plays once and returns to the base animation (false). */
  loop: boolean;
  /** Length of one play-through in seconds, used for one-shots. */
  duration: number;
  /** Name of the clip in the Universal Base animation set, once that pack is added. Unverified. */
  clipHint: string | null;
}

export const ANIMATIONS: Readonly<Record<AnimationId, AnimationDef>> = {
  idle: { id: 'idle', label: 'Idle', loop: true, duration: 4, clipHint: 'Idle' },
  walk: { id: 'walk', label: 'Walk', loop: true, duration: 1, clipHint: 'Walk' },
  run: { id: 'run', label: 'Run', loop: true, duration: 0.8, clipHint: 'Run' },
  wave: { id: 'wave', label: 'Wave', loop: false, duration: 2, clipHint: null },
  dance: { id: 'dance', label: 'Dance', loop: true, duration: 4, clipHint: null },
  sit: { id: 'sit', label: 'Sit', loop: true, duration: 3, clipHint: 'Sit' },
  stand: { id: 'stand', label: 'Stand', loop: true, duration: 3, clipHint: 'Idle' },
  clap: { id: 'clap', label: 'Clap', loop: false, duration: 2, clipHint: null },
  laugh: { id: 'laugh', label: 'Laugh', loop: false, duration: 2, clipHint: null },
  cry: { id: 'cry', label: 'Cry', loop: false, duration: 3, clipHint: null },
  celebrate: { id: 'celebrate', label: 'Celebrate', loop: false, duration: 3, clipHint: null },
};

/** Display name of an animation in the active language. */
export function animationLabel(id: AnimationId): string {
  return translateOr(`avatar.animations.${id}`, ANIMATIONS[id].label);
}

export function isAnimationId(value: string): value is AnimationId {
  return (ANIMATION_IDS as readonly string[]).includes(value);
}

export interface AnimationState {
  current: AnimationId;
  /** What plays when a one-shot ends. */
  base: AnimationId;
  /** Seconds into the current play-through. */
  time: number;
}

export type PlayResult = { ok: true; state: AnimationState } | { ok: false; reason: 'unsupported' };

/**
 * Plays animations on top of a base pose. Looping animations replace the base; one-shots play
 * once and fall back to the base. A renderer reports which ids it supports; asking for anything
 * else is refused rather than silently ignored.
 */
export class AnimationController {
  private state: AnimationState;
  private readonly supported: ReadonlySet<AnimationId>;
  private readonly listeners = new Set<(state: AnimationState) => void>();

  constructor(supported: readonly AnimationId[], base: AnimationId = 'idle') {
    this.supported = new Set(supported);
    const start = this.supported.has(base) ? base : (supported[0] ?? 'idle');
    this.state = { current: start, base: start, time: 0 };
  }

  getState(): AnimationState {
    return this.state;
  }

  canPlay(id: AnimationId): boolean {
    return this.supported.has(id);
  }

  subscribe(listener: (state: AnimationState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  play(id: AnimationId): PlayResult {
    if (!this.supported.has(id)) return { ok: false, reason: 'unsupported' };
    const def = ANIMATIONS[id];
    this.state = { current: id, base: def.loop ? id : this.state.base, time: 0 };
    this.emit();
    return { ok: true, state: this.state };
  }

  /** Advances time by `dt` seconds. Returns to the base animation when a one-shot finishes. */
  update(dt: number): AnimationState {
    if (!(dt > 0)) return this.state;
    const def = ANIMATIONS[this.state.current];
    const time = this.state.time + dt;
    if (!def.loop && time >= def.duration) {
      this.state = { current: this.state.base, base: this.state.base, time: 0 };
      this.emit();
    } else {
      this.state = { ...this.state, time: def.loop ? time % def.duration : time };
    }
    return this.state;
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}
