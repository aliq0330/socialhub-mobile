import { getEmote } from './interactions.ts';
import { animationForMovement } from './protocol.ts';
import type { MovementState, PlayerAnimation } from './types.ts';

interface Active {
  emoteId: string;
  animation: PlayerAnimation;
  until: number;
}

/**
 * Chooses which animation a player shows: an emote while it lasts, otherwise the one matching movement.
 * Moving or sitting cancels an emote immediately, so a dancing avatar does not slide across the floor.
 */
export class AnimationController {
  private active: Active | null = null;

  play(emoteId: string, now: number): PlayerAnimation | null {
    const def = getEmote(emoteId);
    if (!def) return null;
    this.active = { emoteId, animation: def.animation, until: now + def.duration };
    return def.animation;
  }

  cancel(): void {
    this.active = null;
  }

  get currentEmote(): string | null {
    return this.active?.emoteId ?? null;
  }

  resolve(movement: MovementState, now: number): PlayerAnimation {
    if (this.active) {
      if (movement === 'walk' || movement === 'run' || now >= this.active.until) this.active = null;
      else if (movement === 'sit' && this.active.animation === 'dance') this.active = null;
      else return this.active.animation;
    }
    return animationForMovement(movement);
  }
}
