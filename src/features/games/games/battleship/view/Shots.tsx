import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { SIZE } from '../engine/engine';

import { FIRE } from './art';

const centre = (cell: number, size: number) => ({ x: ((cell % SIZE) + 0.5) * size, y: (Math.floor(cell / SIZE) + 0.5) * size });

/** What stays on the water after a shot: a buoy ring for a miss, a small fire for a hit. */
export const Mark = memo(function Mark({ cell, size, hit, calm }: { cell: number; size: number; hit: boolean; calm: boolean }) {
  const f = useSharedValue(1);
  useEffect(() => {
    if (hit && !calm) f.value = withDelay((cell * 73) % 400, withRepeat(withSequence(withTiming(1.12, { duration: 260 }), withTiming(0.9, { duration: 340 }), withTiming(1, { duration: 200 })), -1));
    return () => cancelAnimation(f);
  }, [hit, calm, cell, f]);
  const flicker = useAnimatedStyle(() => ({ transform: [{ translateY: size * 0.12 }, { scaleY: f.value }, { scaleX: 2 - f.value }, { translateY: -size * 0.12 }] }));
  const c = centre(cell, size);
  return (
    <View style={{ position: 'absolute', left: c.x - size / 2, top: c.y - size / 2, width: size, height: size }} pointerEvents="none">
      {hit ? (
        <>
          <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}><Circle cx={20} cy={21} r={15} fill={FIRE.smoke} opacity={0.75} /><Circle cx={20} cy={21} r={11} fill={FIRE.ember} opacity={0.6} /></Svg>
          <Animated.View style={flicker}>
            <Svg width={size} height={size} viewBox="0 0 40 40">
              <Path d="M20 5C23 12 31 15 29 25A9.5 9.5 0 0 1 11 25C10 19 14 18 15 12C17 14 18 11 20 5Z" fill={FIRE.flame} />
              <Path d="M20 14C22 18 26 20 25 26A5.4 5.4 0 0 1 15 26C14.600 22 18 20 20 14Z" fill={FIRE.hot} />
              <Path d="M20 21C21.500 24 23 25 22.500 27.500A2.700 2.700 0 0 1 17.500 27.500C17 25 19 24 20 21Z" fill={FIRE.core} />
            </Svg>
          </Animated.View>
        </>
      ) : (
        <Svg width={size} height={size} viewBox="0 0 40 40">
          <Circle cx={20} cy={20} r={10.5} stroke={FIRE.foam} strokeWidth={1.6} fill="none" opacity={0.5} />
          <Circle cx={20} cy={20} r={5.4} fill={FIRE.foam} opacity={0.92} />
        </Svg>
      )}
    </View>
  );
});

const BITS = 10;

function Bit({ i, t, size, hit }: { i: number; t: SharedValue<number>; size: number; hit: boolean }) {
  const a = (i / BITS) * Math.PI * 2 + (i % 3) * 0.3;
  const far = size * (0.75 + ((i * 37) % 10) / 12) * (hit ? 1.2 : 0.9);
  const d = size * (hit ? 0.16 + (i % 3) * 0.05 : 0.12 + (i % 2) * 0.05);
  const style = useAnimatedStyle(() => {
    const k = t.value;
    const out = 1 - (1 - k) * (1 - k);
    return { opacity: k <= 0 || k >= 1 ? 0 : 1 - k * k, transform: [{ translateX: Math.cos(a) * far * out }, { translateY: Math.sin(a) * far * out * 0.8 - Math.sin(k * Math.PI) * size * 0.8 }, { scale: 1 - k * 0.5 }] };
  });
  const color = hit ? [FIRE.hot, FIRE.flame, FIRE.core, FIRE.smoke][i % 4]! : FIRE.foam;
  return <Animated.View style={[{ position: 'absolute', left: -d / 2, top: -d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: color }, style]} />;
}

/** One shell: it flies in over the sea, growing and shrinking like something thrown high, then water or fire bursts out. */
export const Shell = memo(function Shell({ cell, size, hit, fromTop, delay, flight, burst }: { cell: number; size: number; hit: boolean; fromTop: boolean; delay: number; flight: number; burst: number }) {
  const fly = useSharedValue(0);
  const t = useSharedValue(0);
  useEffect(() => {
    fly.value = withDelay(delay, withTiming(1, { duration: flight, easing: Easing.in(Easing.quad) }));
    t.value = withDelay(delay + flight, withTiming(1, { duration: burst, easing: Easing.out(Easing.quad) }));
  }, [delay, flight, burst, fly, t]);
  const c = centre(cell, size);
  const side = size * SIZE;
  const from = { x: side / 2, y: fromTop ? -size * 2 : side + size * 2 };
  const shell = useAnimatedStyle(() => {
    const k = fly.value;
    return { opacity: k > 0 && k < 1 ? 1 : 0, transform: [{ translateX: from.x + (c.x - from.x) * k }, { translateY: from.y + (c.y - from.y) * k - Math.sin(k * Math.PI) * side * 0.12 }, { scale: 0.7 + Math.sin(k * Math.PI) * 1.5 }] };
  });
  const shade = useAnimatedStyle(() => {
    const k = fly.value;
    return { opacity: k > 0 && k < 1 ? 0.35 : 0, transform: [{ translateX: from.x + (c.x - from.x) * k }, { translateY: from.y + (c.y - from.y) * k }, { scale: 0.8 }] };
  });
  const ring = useAnimatedStyle(() => ({ opacity: t.value <= 0 || t.value >= 1 ? 0 : 1 - t.value, transform: [{ scale: 0.25 + t.value * (hit ? 1.5 : 1.25) }] }));
  const flash = useAnimatedStyle(() => ({ opacity: t.value <= 0 || t.value > 0.5 ? 0 : 1 - t.value * 2, transform: [{ scale: 0.5 + t.value * 2.4 }] }));
  const b = size * 0.3;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[{ position: 'absolute', left: -b / 2, top: -b / 2, width: b, height: b, borderRadius: b, backgroundColor: '#000000' }, shade]} />
      <View style={{ position: 'absolute', left: c.x, top: c.y }}>
        <Animated.View style={[{ position: 'absolute', left: -size, top: -size, width: size * 2, height: size * 2, borderRadius: size, borderWidth: hit ? 3 : 2.5, borderColor: hit ? FIRE.hot : FIRE.foam }, ring]} />
        {hit ? <Animated.View style={[{ position: 'absolute', left: -size / 2, top: -size / 2, width: size, height: size, borderRadius: size, backgroundColor: FIRE.core }, flash]} /> : null}
        {Array.from({ length: BITS }, (_, i) => <Bit key={i} i={i} t={t} size={size} hit={hit} />)}
      </View>
      <Animated.View style={[{ position: 'absolute', left: -b / 2, top: -b / 2, width: b, height: b, borderRadius: b, backgroundColor: '#15191E', borderWidth: 1.5, borderColor: FIRE.hot }, shell]} />
    </View>
  );
});

/** The radar's answer: a ring that opens, then the number stays in the middle of its square. */
export const RadarPulse = memo(function RadarPulse({ cell, size, color }: { cell: number; size: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 700 }), 2); }, [t]);
  const c = centre(cell, size);
  const s = useAnimatedStyle(() => ({ opacity: t.value >= 1 ? 0 : 1 - t.value * 0.8, transform: [{ scale: 0.2 + t.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: c.x - size * 1.5, top: c.y - size * 1.5, width: size * 3, height: size * 3, borderRadius: size * 1.5, borderWidth: 3, borderColor: color }, s]} />;
});
