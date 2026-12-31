import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { sparkles } from './fine';

function Bit({ p, angle, far, spin, children }: { p: SharedValue<number>; angle: number; far: number; spin: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({
    opacity: p.value <= 0 ? 0 : 1 - Math.max(0, p.value - 0.55) / 0.45,
    transform: [{ translateX: Math.cos(angle) * far * p.value }, { translateY: Math.sin(angle) * far * p.value + 70 * p.value * p.value }, { rotate: `${spin * p.value}deg` }, { scale: 0.4 + p.value * 0.8 }],
  }));
  return <Animated.View style={[{ position: 'absolute' }, style]}>{children}</Animated.View>;
}

/** Things flying out of one point when `k` changes: suits, stars, balls. Give it at most a dozen. */
export function Burst({ k, still, far = 150, items }: { k: string | number; still: boolean; far?: number; items: readonly ReactNode[] }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    p.value = 0;
    p.value = withTiming(1, { duration: 950, easing: Easing.out(Easing.quad) });
  }, [k, still, p]);
  if (still) return null;
  const some = items.slice(0, sparkles(items.length));
  return (
    <View style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      {some.map((x, i) => <Bit key={i} p={p} angle={(i / some.length) * Math.PI * 2 + 0.3} far={far * (0.75 + ((i * 7) % 5) * 0.12)} spin={i % 2 ? 260 : -220}>{x}</Bit>)}
    </View>
  );
}
