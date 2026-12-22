import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { SeaPaint } from '../skins';

/** Crest lines that repeat every 100 units, so a layer can slide by one period for ever. */
function crests(rows: number, seed: number): string {
  let d = '';
  for (let r = 0; r < rows; r += 1) {
    const y = ((r + 0.5) * 400) / rows + Math.sin(r * 7.1 + seed) * 8;
    for (let k = -1; k < 5; k += 1) {
      const x = k * 100 + ((r * 37 + seed * 13) % 100);
      const w = 26 + ((r * 19 + seed * 7) % 30);
      d += `M${x} ${y}q${w / 4} -7 ${w / 2} 0t${w / 2} 0`;
    }
  }
  return d;
}
const A = crests(11, 1);
const B = crests(8, 5);

const Layer = memo(function Layer({ d, side, color, opacity, width }: { d: string; side: number; color: string; opacity: number; width: number }) {
  return (
    <Svg width={side * 1.25} height={side} viewBox="0 0 500 400">
      <Path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none" opacity={opacity} />
    </Svg>
  );
});

/** The painted sea: depth, two sheets of crests that drift against each other, and (radar) a turning sweep. All movement runs on the UI thread. */
export const Water = memo(function Water({ side, paint: p, moving, sweep }: { side: number; paint: SeaPaint; moving: boolean; sweep: boolean }) {
  const drift = useSharedValue(0);
  const turn = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(drift);
    drift.value = 0;
    if (moving) drift.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1);
    return () => cancelAnimation(drift);
  }, [moving, drift]);
  useEffect(() => {
    cancelAnimation(turn);
    turn.value = 0;
    if (sweep) turn.value = withRepeat(withTiming(1, { duration: 4600, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [sweep, turn]);
  const step = side / 4;
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -drift.value * step }, { translateY: Math.sin(drift.value * 6.283) * 3 }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: -step + drift.value * step }, { translateY: Math.cos(drift.value * 6.283) * 4 }] }));
  const arm = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const r = side * 0.75;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: p.deep }]} pointerEvents="none">
      <Svg width={side} height={side} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`sea${p.mid.slice(1)}`} cx="35%" cy="25%" r="85%">
            <Stop offset="0" stopColor={p.light} /><Stop offset="0.55" stopColor={p.mid} /><Stop offset="1" stopColor={p.deep} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#sea${p.mid.slice(1)})`} />
      </Svg>
      {p.lines ? (
        <Svg width={side} height={side} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <G stroke={p.grid} strokeWidth={0.4} fill="none" opacity={0.6}>
            {[14, 28, 42, 56].map((x) => <Path key={x} d={`M${50 - x} 50a${x} ${x} 0 1 0 ${2 * x} 0a${x} ${x} 0 1 0 ${-2 * x} 0`} />)}
          </G>
        </Svg>
      ) : (
        <>
          <Animated.View style={[styles.sheet, a]}><Layer d={A} side={side} color={p.crest} opacity={0.24} width={2.4} /></Animated.View>
          <Animated.View style={[styles.sheet, b]}><Layer d={B} side={side} color={p.light} opacity={0.6} width={4} /></Animated.View>
        </>
      )}
      {sweep ? (
        <Animated.View style={[{ position: 'absolute', left: side / 2 - r, top: side / 2 - r, width: 2 * r, height: 2 * r }, arm]}>
          <Svg width={2 * r} height={2 * r} viewBox="-100 -100 200 200">
            {Array.from({ length: 9 }, (_, i) => {
              const from = (-i * 6 * Math.PI) / 180;
              const to = (-(i + 1) * 6 * Math.PI) / 180;
              return <Path key={i} d={`M0 0L${Math.cos(from) * 100} ${Math.sin(from) * 100}A100 100 0 0 0 ${Math.cos(to) * 100} ${Math.sin(to) * 100}Z`} fill={p.crest} opacity={0.2 * (1 - i / 9)} />;
            })}
            <Path d="M0 0H100" stroke={p.crest} strokeWidth={1.2} opacity={0.65} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({ sheet: { position: 'absolute', left: 0, top: 0 } });
