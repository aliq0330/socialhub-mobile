import { DeviceMotion } from 'expo-sensors';
import { useEffect, type MutableRefObject } from 'react';
import { Platform } from 'react-native';

import { tiltWheel, type HeldControls } from '../engine/input';

/** Steers with the phone itself: it is held like a wheel. Writes the same `held` the thumbs write; without such a sensor nothing happens. */
export function useTilt(held: MutableRefObject<HeldControls>, enabled: boolean, onMissing: () => void): void {
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let sub: { remove(): void } | null = null;
    void (async () => {
      try {
        if (Platform.OS === 'web' || !(await DeviceMotion.isAvailableAsync())) throw new Error('none');
        // the phone asks once whether the game may feel how it is held
        const asked = await DeviceMotion.requestPermissionsAsync();
        if (!asked.granted) throw new Error('refused');
        if (!alive) return;
        DeviceMotion.setUpdateInterval(33);
        sub = DeviceMotion.addListener((e) => {
          const g = e.accelerationIncludingGravity;
          const wheel = tiltWheel(g.x, g.y);
          if (wheel !== null) held.current.wheel = wheel;
        });
      } catch {
        if (alive) onMissing();
      }
    })();
    const own = held.current;
    return () => {
      alive = false;
      sub?.remove();
      own.wheel = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onMissing` only says that the buttons come back
  }, [held, enabled]);
}
