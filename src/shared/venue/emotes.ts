import type { AvatarClipId } from '../../features/avatar/public.ts';
import { translate } from '../../core/i18n/translate.ts';

/** The dances of the emote wheel's third page. */
export type DanceAnimation = 'macarena' | 'twist' | 'salsa' | 'robot' | 'samba' | 'belly' | 'shuffle';

/** What a body does (venue rooms and the lobbies of the games). */
export type PlayerAnimation =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'dance'
  | 'sit'
  | 'stand'
  | 'clap'
  | 'laugh'
  | 'cry'
  | 'celebrate'
  | 'handOnHip'
  | 'salute'
  | 'kiss'
  // the wedding ceremony moves people itself (src/features/places/engine/ceremony.ts); no slice of the wheel
  | 'yes'
  | 'kneel'
  | 'sign'
  | 'throw'
  | 'slowDance'
  | 'slowFollow'
  | DanceAnimation;

/** The avatar clip (`assets/avatars/clips.glb`) of each emote; the rest stand. Clip names are file data. */
export const EMOTE_CLIP: Readonly<Partial<Record<PlayerAnimation, AvatarClipId>>> = {
  wave: 'Wave', // i18n-ignore: clip name
  dance: 'Hip_hop', // i18n-ignore: clip name
  clap: 'Clap', // i18n-ignore: clip name
  laugh: 'Laugh', // i18n-ignore: clip name
  cry: 'Cry', // i18n-ignore: clip name
  celebrate: 'Celebrate', // i18n-ignore: clip name
  handOnHip: 'Hands_on_hips', // i18n-ignore: clip name
  salute: 'Salute', // i18n-ignore: clip name
  kiss: 'Kiss', // i18n-ignore: clip name
  macarena: 'Macarena', // i18n-ignore: clip name
  twist: 'Twist', // i18n-ignore: clip name
  salsa: 'Salsa', // i18n-ignore: clip name
  robot: 'Robot', // i18n-ignore: clip name
  samba: 'Samba', // i18n-ignore: clip name
  belly: 'Belly_dance', // i18n-ignore: clip name
  shuffle: 'Shuffle', // i18n-ignore: clip name
  yes: 'Yes', // i18n-ignore: clip name
  kneel: 'Kneel', // i18n-ignore: clip name
  sign: 'Sign', // i18n-ignore: clip name
  throw: 'Throw', // i18n-ignore: clip name
  slowDance: 'Slow_dance', // i18n-ignore: clip name
  slowFollow: 'Slow_follow', // i18n-ignore: clip name
};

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

/** Every emote a client knows. The wheel shows the three pages below; an app that is older than an emote ignores it; `heart` and `magic` have no slice but are still played when an older app sends them. */
export const EMOTES: readonly EmoteDefinition[] = [
  { id: 'heart', get label() { return translate('multiplayer.interactions.heart'); }, icon: '❤️', animation: 'kiss', effect: 'heart', duration: 4500, cooldown: 1 },
  { id: 'laugh', get label() { return translate('multiplayer.interactions.laugh'); }, icon: '😂', animation: 'laugh', duration: 9700, cooldown: 1 },
  { id: 'clap', get label() { return translate('multiplayer.interactions.clap'); }, icon: '👏', animation: 'clap', duration: 3500, cooldown: 1 },
  { id: 'dance', get label() { return translate('multiplayer.interactions.dance'); }, icon: '💃', animation: 'dance', duration: 11000, cooldown: 2, loop: true },
  { id: 'magic', get label() { return translate('multiplayer.interactions.magic'); }, icon: '✨', animation: 'celebrate', duration: 8500, cooldown: 2 },
  { id: 'confetti', get label() { return translate('multiplayer.interactions.confetti'); }, icon: '🎉', animation: 'celebrate', effect: 'confetti', duration: 8500, cooldown: 3 },
  { id: 'wave', get label() { return translate('multiplayer.interactions.wave'); }, icon: '👋', animation: 'wave', duration: 2600, cooldown: 1 },
  { id: 'salute', get label() { return translate('multiplayer.interactions.salute'); }, icon: '🫡', animation: 'salute', duration: 2800, cooldown: 1 },
  { id: 'cry', get label() { return translate('multiplayer.interactions.cry'); }, icon: '😢', animation: 'cry', duration: 6200, cooldown: 1 },
  { id: 'handOnHip', get label() { return translate('multiplayer.interactions.handOnHip'); }, icon: '💁', animation: 'handOnHip', duration: 10000, cooldown: 1, loop: true },
  { id: 'kiss', get label() { return translate('multiplayer.interactions.kiss'); }, icon: '😘', animation: 'kiss', duration: 4500, cooldown: 2 },
  { id: 'macarena', get label() { return translate('multiplayer.interactions.macarena'); }, icon: '💃', animation: 'macarena', duration: 16400, cooldown: 2, loop: true },
  { id: 'twist', get label() { return translate('multiplayer.interactions.twist'); }, icon: '🕺', animation: 'twist', duration: 9400, cooldown: 2, loop: true },
  { id: 'salsa', get label() { return translate('multiplayer.interactions.salsa'); }, icon: '💃', animation: 'salsa', duration: 9000, cooldown: 2, loop: true },
  { id: 'robot', get label() { return translate('multiplayer.interactions.robot'); }, icon: '🤖', animation: 'robot', duration: 15400, cooldown: 2, loop: true },
  { id: 'samba', get label() { return translate('multiplayer.interactions.samba'); }, icon: '💃', animation: 'samba', duration: 11000, cooldown: 2, loop: true },
  { id: 'belly', get label() { return translate('multiplayer.interactions.belly'); }, icon: '💃', animation: 'belly', duration: 11000, cooldown: 2, loop: true },
  { id: 'shuffle', get label() { return translate('multiplayer.interactions.shuffle'); }, icon: '🕺', animation: 'shuffle', duration: 15000, cooldown: 2, loop: true },
  { id: 'eSmile', get label() { return translate('multiplayer.reactions.smile'); }, icon: '🙂', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eLaugh', get label() { return translate('multiplayer.reactions.laugh'); }, icon: '😂', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eLike', get label() { return translate('multiplayer.reactions.like'); }, icon: '👍', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eHeart', get label() { return translate('multiplayer.reactions.heart'); }, icon: '😍', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eStrong', get label() { return translate('multiplayer.reactions.strong'); }, icon: '💪', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eSad', get label() { return translate('multiplayer.reactions.sad'); }, icon: '😢', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eClap', get label() { return translate('multiplayer.reactions.clap'); }, icon: '👏', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
  { id: 'eThanks', get label() { return translate('multiplayer.reactions.thanks'); }, icon: '🙏', animation: 'idle', kind: 'reaction', duration: 3000, cooldown: 1 },
];

/** The three pages of the emote wheel, in slice order (the first slice is at the top, then clockwise). */
export const REACTION_WHEEL = ['eSmile', 'eLaugh', 'eLike', 'eHeart', 'eStrong', 'eSad', 'eClap', 'eThanks'] as const;
export const MOVE_WHEEL = ['wave', 'clap', 'kiss', 'salute', 'laugh', 'cry', 'handOnHip', 'confetti'] as const;
export const DANCE_WHEEL = ['dance', 'macarena', 'twist', 'salsa', 'robot', 'samba', 'belly', 'shuffle'] as const;

const DANCES: ReadonlySet<string> = new Set(DANCE_WHEEL);
/** Sitting down ends a dance. */
export const isDance = (animation: PlayerAnimation): boolean => DANCES.has(animation);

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
