import type { AudioPlayer } from 'expo-audio';

/** What this needs of a player (a real one, or a stand-in in the tests). */
type Releasable = Pick<AudioPlayer, 'pause' | 'remove'> & { loop?: boolean; volume?: number; release?: () => void };

/**
 * Lets go of a player made with `createAudioPlayer`, and makes it silent first. On iOS expo-audio's `remove()` only takes the player off
 * its list: the sound itself goes on until the JavaScript object happens to be garbage collected, so a loop kept playing after its game
 * was closed. Every step is guarded on its own: one that fails must not keep the next from running.
 */
export function releasePlayer(player: Releasable | null | undefined): void {
  if (!player) return;
  const steps = [
    () => { player.loop = false; },
    () => { player.volume = 0; },
    () => player.pause(),
    () => player.remove(),
    // Frees the native player now instead of at the next garbage collection.
    () => player.release?.(),
  ];
  for (const step of steps) {
    try {
      step();
    } catch {
      /* audio is a bonus */
    }
  }
}
