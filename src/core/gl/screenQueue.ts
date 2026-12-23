/**
 * Keeps the pictures a 3D view has asked for from piling up. On a phone expo-gl draws on another thread and never makes JavaScript wait: a
 * graphics chip that is a little too slow gets more and more pictures to draw, all of them are drawn, and the thumb is answered later and
 * later until everything stands still for a moment. So the game waits every second picture until the ones before are done. At most two are
 * ever on their way, and a slow chip now shows in the frame clock, where `governor.ts` and the games' `relief.ts` see it. Pure: the phone's part is `screenQueueOf` (pictures.ts).
 */
export interface ScreenQueue {
  /** Whether this device can say how long the graphics chip took (a browser holds back by itself). */
  readonly measures: boolean;
  /** Call once per frame, after the game's own sums and before the first drawing call. Answers the ms it waited (0: nothing to wait for). */
  wait(): number;
}

/** A picture is let go ahead without waiting this many times less one. */
export const PICTURES_AHEAD = 2;

export function createScreenQueue(finish: (() => void) | undefined, active: () => boolean, clock: () => number = () => performance.now()): ScreenQueue {
  let ahead = 0;
  return {
    measures: finish !== undefined,
    wait() {
      if (!finish || ++ahead < PICTURES_AHEAD) return 0;
      // An app that is not in front draws nothing: waiting for it would only end when the app is opened again.
      if (!active()) return 0;
      ahead = 0;
      const from = clock();
      try {
        finish();
      } catch {
        return 0;
      }
      return clock() - from;
    },
  };
}
