import { useEffect, useState } from 'react';
import { cancelAnimation, Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { lowPowerNow } from '@/core/gl';

const HOUR = 3600;

/** Seconds that go on while `run`: everything small that moves on the street reads this one clock on the UI thread, so all of it stops at once. */
export function useStreetClock(run: boolean): SharedValue<number> {
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!run) return undefined;
    clock.value = withTiming(clock.value + HOUR, { duration: HOUR * 1000, easing: Easing.linear });
    return () => cancelAnimation(clock);
  }, [run, clock]);
  return clock;
}

/** Whether the small life of the street may move now: the tab is in front, the street is not scrolled away and the phone does not save power. */
export function useAwake(focused: boolean, still: boolean, seen: { current: boolean }): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!focused || still) return undefined;
    const look = () => setAwake(seen.current && !lowPowerNow());
    look();
    const id = setInterval(look, 500);
    return () => clearInterval(id);
  }, [focused, still, seen]);
  return awake && focused && !still;
}

/** The hour of the phone's clock, looked at every minute while the tab is in front. */
export function useHour(focused: boolean): number {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    if (!focused) return undefined;
    const look = () => setHour(new Date().getHours());
    look();
    const id = setInterval(look, 60_000);
    return () => clearInterval(id);
  }, [focused]);
  return hour;
}
