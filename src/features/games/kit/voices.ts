import type { AudioPlayer, AudioPlayerOptions } from 'expo-audio';

/**
 * Sounds of a game that draws all the time. Every call to a player waits for the phone's audio system on the game's own thread, so a
 * fire fight could fill whole frames with nothing but sound. The desk takes all wishes, rings the important ones at once and at most a few
 * per frame, and lets go what nobody would hear: the same sound twice within a blink, or one that would come too late.
 */

/**
 * For every player such a game makes. Without the first a playing sound reports its position to the game all the time; without the second
 * the phone's audio session is switched off after a sound ends and on again with the next one, which can take tens of milliseconds.
 */
export const GAME_PLAYER: AudioPlayerOptions = { updateInterval: 60_000, keepAudioSessionActive: true };

export type Voice = Pick<AudioPlayer, 'volume' | 'play' | 'seekTo' | 'setPlaybackRate'>;

export interface VoiceDesk {
  /** `rank`: higher rings first (my own shot before a distant step). `voice` answers a free player, or null when there is none. */
  ask(key: string, voice: () => Voice | null, volume: number, rate: number, rank: number, now: number): void;
  /** Once per frame; answers how many wishes still wait. */
  run(now: number): number;
  clear(): void;
}

interface Wish {
  key: string;
  voice: () => Voice | null;
  volume: number;
  rate: number;
  rank: number;
  at: number;
}

export function createVoiceDesk(perFrame = 2, blinkMs = 50, lateMs = 120): VoiceDesk {
  const wishes: Wish[] = [];
  const rang = new Map<string, number>();
  /** What a player was told last: it is not told the same again. */
  const told = new WeakMap<Voice, { volume: number; rate: number }>();
  const ring = (w: Wish): boolean => {
    const v = w.voice();
    if (!v) return false;
    const before = told.get(v);
    const volume = Math.min(1, w.volume);
    try {
      if (!before || Math.abs(before.volume - volume) > 0.02) v.volume = volume;
      if (w.rate !== (before?.rate ?? 1)) v.setPlaybackRate(w.rate);
      // A player that never rang stands at its start.
      if (before) void Promise.resolve(v.seekTo(0)).catch(() => undefined);
      v.play();
    } catch {
      // audio is a bonus
    }
    told.set(v, { volume, rate: w.rate });
    return true;
  };
  return {
    ask(key, voice, volume, rate, rank, now) {
      if (volume <= 0.01 || now - (rang.get(key) ?? -Infinity) < blinkMs) return;
      const same = wishes.find((w) => w.key === key);
      if (same) {
        same.volume = Math.max(same.volume, volume);
        same.rank = Math.max(same.rank, rank);
        return;
      }
      wishes.push({ key, voice, volume, rate, rank, at: now });
    },
    run(now) {
      let left = perFrame;
      while (wishes.length && left > 0) {
        let best = 0;
        for (let i = 1; i < wishes.length; i++) if (wishes[i]!.rank > wishes[best]!.rank) best = i;
        const [w] = wishes.splice(best, 1);
        if (!w || now - w.at > lateMs) continue;
        if (!ring(w)) continue;
        rang.set(w.key, now);
        left--;
      }
      return wishes.length;
    },
    clear() {
      wishes.length = 0;
    },
  };
}
