import type { PlayerAnimation } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

/** Social actions. `duration` is how long the animation plays before returning to idle/walk. */
export interface EmoteDefinition {
  id: string;
  label: string;
  icon: string;
  animation: PlayerAnimation;
  /** Floating particle shown above the avatar. */
  effect?: 'heart' | 'confetti';
  duration: number;
  /** Seconds before the same emote may be repeated. */
  cooldown: number;
  /** Looping emotes (dance) play until cancelled. */
  loop?: boolean;
  /** A picture above the head instead of a body animation: it does not stop an emote and walking does not remove it. */
  kind?: 'reaction';
}

/** Every emote a client knows. The wheel shows the two pages below; `heart` and `magic` have no slice but are still played when an older app sends them. */
export const EMOTES: readonly EmoteDefinition[] = [
  { id: 'heart', get label() { return translate('multiplayer.interactions.heart'); }, icon: '❤️', animation: 'celebrate', effect: 'heart', duration: 2000, cooldown: 1 },
  { id: 'laugh', get label() { return translate('multiplayer.interactions.laugh'); }, icon: '😂', animation: 'laugh', duration: 2500, cooldown: 1 },
  { id: 'clap', get label() { return translate('multiplayer.interactions.clap'); }, icon: '👏', animation: 'clap', duration: 2500, cooldown: 1 },
  { id: 'dance', get label() { return translate('multiplayer.interactions.dance'); }, icon: '💃', animation: 'dance', duration: 6000, cooldown: 2, loop: true },
  { id: 'magic', get label() { return translate('multiplayer.interactions.magic'); }, icon: '✨', animation: 'celebrate', duration: 2000, cooldown: 2 },
  { id: 'confetti', get label() { return translate('multiplayer.interactions.confetti'); }, icon: '🎉', animation: 'celebrate', effect: 'confetti', duration: 2500, cooldown: 3 },
  { id: 'wave', get label() { return translate('multiplayer.interactions.wave'); }, icon: '👋', animation: 'wave', duration: 2000, cooldown: 1 },
  { id: 'salute', get label() { return translate('multiplayer.interactions.salute'); }, icon: '🫡', animation: 'wave', duration: 1500, cooldown: 1 },
  { id: 'cry', get label() { return translate('multiplayer.interactions.cry'); }, icon: '😢', animation: 'cry', duration: 3000, cooldown: 1 },
  { id: 'handOnHip', get label() { return translate('multiplayer.interactions.handOnHip'); }, icon: '💁', animation: 'handOnHip', duration: 6000, cooldown: 1, loop: true },
  { id: 'eSmile', get label() { return translate('multiplayer.reactions.smile'); }, icon: '🙂', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eLaugh', get label() { return translate('multiplayer.reactions.laugh'); }, icon: '😂', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eLike', get label() { return translate('multiplayer.reactions.like'); }, icon: '👍', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eHeart', get label() { return translate('multiplayer.reactions.heart'); }, icon: '😍', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eStrong', get label() { return translate('multiplayer.reactions.strong'); }, icon: '💪', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eSad', get label() { return translate('multiplayer.reactions.sad'); }, icon: '😢', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eClap', get label() { return translate('multiplayer.reactions.clap'); }, icon: '👏', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eThanks', get label() { return translate('multiplayer.reactions.thanks'); }, icon: '🙏', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
];

/** The two pages of the emote wheel, in slice order (the first slice is at the top, then clockwise). */
export const REACTION_WHEEL = ['eSmile', 'eLaugh', 'eLike', 'eHeart', 'eStrong', 'eSad', 'eClap', 'eThanks'] as const;
export const MOVE_WHEEL = ['wave', 'clap', 'dance', 'salute', 'laugh', 'cry', 'handOnHip', 'confetti'] as const;

const BY_ID = new Map(EMOTES.map((e) => [e.id, e]));

export function getEmote(id: string): EmoteDefinition | undefined {
  return BY_ID.get(id);
}

/**
 * Token bucket: `capacity` actions can be bursted, refilled at `refillPerSecond`.
 * Used on the sender (so the UI refuses spam) and on the receiver (so a modified client cannot flood others).
 */
export class RateLimiter {
  private tokens: number;
  private last = 0;
  private started = false;
  private readonly capacity: number;
  private readonly refillPerSecond: number;

  constructor(capacity: number, refillPerSecond: number) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.tokens = capacity;
  }

  take(nowMs: number): boolean {
    if (!this.started) {
      this.started = true;
      this.last = nowMs;
    }
    const elapsed = Math.max(0, nowMs - this.last) / 1000;
    this.last = nowMs;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** Sender-side emote gate: per-emote cooldown plus a global bucket (3 burst, 1 per 1.5 s). */
export class EmoteGate {
  private readonly bucket = new RateLimiter(3, 1 / 1.5);
  private readonly lastById = new Map<string, number>();

  check(id: string, nowMs: number): 'ok' | 'unknown' | 'cooldown' | 'rate_limited' {
    const def = getEmote(id);
    if (!def) return 'unknown';
    const last = this.lastById.get(id);
    if (last !== undefined && nowMs - last < def.cooldown * 1000) return 'cooldown';
    if (!this.bucket.take(nowMs)) return 'rate_limited';
    this.lastById.set(id, nowMs);
    return 'ok';
  }
}

/** Receiver-side limiter per remote player: stops a modified client from spamming everyone's screen. */
export class RemoteEmoteLimiter {
  private readonly buckets = new Map<string, RateLimiter>();

  allow(userId: string, nowMs: number): boolean {
    let b = this.buckets.get(userId);
    if (!b) {
      b = new RateLimiter(4, 1 / 1.5);
      this.buckets.set(userId, b);
    }
    return b.take(nowMs);
  }

  forget(userId: string): void {
    this.buckets.delete(userId);
  }
}
