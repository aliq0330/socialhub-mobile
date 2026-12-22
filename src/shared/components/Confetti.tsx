import { useEffect, useState } from 'react';
import { View, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const COUNT = 26;

function Paper({ i, color, height, picture }: { i: number; color: string; height: number; picture?: ImageSourcePropType }) {
  const p = useSharedValue(0);
  // Fixed disorder: every piece has its own column, speed and spin, the same on each render.
  const n = Math.imul(i + 3, 2654435761) >>> 0;
  const sway = ((n >> 7) % 40) - 20;
  const spin = 260 + (n % 420);
  useEffect(() => {
    p.value = withDelay((n >> 11) % 700, withTiming(1, { duration: 1900 + (n % 1300), easing: Easing.out(Easing.quad) }));
  }, [p, n]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : p.value < 0.75 ? 1 : (1 - p.value) * 4,
    transform: [{ translateY: -20 + p.value * height }, { translateX: Math.sin(p.value * 7 + i) * sway }, { rotate: `${p.value * spin}deg` }, { rotateX: `${p.value * spin * 1.7}deg` }],
  }));
  if (picture) return <Animated.Image source={picture} accessibilityIgnoresInvertColors style={[{ position: 'absolute', top: 0, left: `${((i * 37) % 92)}%`, width: 30 + (n % 16), height: 30 + (n % 16) }, style]} />;
  return <Animated.View style={[{ position: 'absolute', top: 0, left: `${((i * 37) % 100)}%`, width: 7 + (n % 5), height: 11 + ((n >> 4) % 6), borderRadius: 2, backgroundColor: color }, style]} />;
}

/** Paper (or small copies of `picture`) falling once over its parent when it appears. Nothing with "reduce motion" on. */
export function Confetti({ colors, picture }: { colors: readonly string[]; picture?: ImageSourcePropType }) {
  const reduce = useReducedMotion();
  const [height, setHeight] = useState(0);
  if (reduce) return null;
  return (
    <View pointerEvents="none" onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
      {height > 0 ? Array.from({ length: COUNT }, (_, i) => <Paper key={i} i={i} color={colors[i % colors.length]!} height={height + 20} picture={picture} />) : null}
    </View>
  );
}
