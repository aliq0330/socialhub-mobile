import { getEmote, isDance, type PlayerAnimation } from '../../../shared/venue/emotes.ts';
import { animationForMovement } from './protocol.ts';
import type { MovementState } from './types.ts';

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
  private shown: { id: string; until: number } | null = null;

  play(emoteId: string, now: number): PlayerAnimation | null {
    const def = getEmote(emoteId);
    if (!def) return null;
    if (def.kind === 'reaction') {
      this.shown = { id: emoteId, until: now + def.duration };
      return def.animation;
    }
    this.active = { emoteId, animation: def.animation, until: now + def.duration };
    return def.animation;
  }

  cancel(): void {
    this.active = null;
  }

  get currentEmote(): string | null {
    return this.active?.emoteId ?? null;
  }

  /** The reaction picture above the head right now, or null. Moving and sitting leave it there. */
  reaction(now: number): string | null {
    if (this.shown && now >= this.shown.until) this.shown = null;
    return this.shown?.id ?? null;
  }

  resolve(movement: MovementState, now: number): PlayerAnimation {
    if (this.active) {
      if (movement === 'walk' || movement === 'run' || now >= this.active.until) this.active = null;
      else if (movement === 'sit' && isDance(this.active.animation)) this.active = null;
      else return this.active.animation;
    }
    return animationForMovement(movement);
  }
}
