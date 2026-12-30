import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

/** A card in the middle of an upright screen is read before the hint under it: until when, and who wants to know (`arena/useCoach.tsx`). */
export const cardUp = { until: 0, told: new Set<() => void>() };
const CARD_MS = 900;

/** Springs in when it appears (or when `k` changes); with `hold` it goes away again after that many ms. */
export function Pop({ children, k, hold, delay = 0, still, style }: { children: ReactNode; k?: string | number; hold?: number; delay?: number; still?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (hold === undefined || hold < CARD_MS) return;
    cardUp.until = Date.now() + delay + hold + 220;
    for (const f of cardUp.told) f();
  }, [k, hold, delay]);
  useEffect(() => {
    if (still) {
      s.value = 1;
      if (hold !== undefined) s.value = withDelay(delay + hold, withTiming(0, { duration: 1 }));
      return;
    }
    s.value = 0;
    const show = withSpring(1, { damping: 11, stiffness: 190, mass: 0.7 });
    s.value = withDelay(delay, hold === undefined ? show : withSequence(show, withDelay(hold, withTiming(0, { duration: 220 }))));
  }, [k, hold, delay, still, s]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, s.value * 1.6), transform: [{ scale: 0.55 + s.value * 0.45 }] }));
  return <Animated.View style={[style, anim]} pointerEvents="box-none">{children}</Animated.View>;
}
