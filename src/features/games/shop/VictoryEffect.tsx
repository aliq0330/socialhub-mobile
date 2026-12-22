import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { VICTORY_SHAPES, type VictoryShape } from './victoryShapes';
import type { VictoryMotion, VictoryShow } from './victory';

/** One drawn piece of a show. */
export function Piece({ shape, color, size }: { shape: VictoryShape; color: string; size: number }) {
  const { d, line } = VICTORY_SHAPES[shape];
  return (
    <Svg width={size} height={size} viewBox="-18 -18 36 36" accessibilityElementsHidden importantForAccessibility="no">
      <G transform="translate(0 1.4)"><Path d={d} fill="#000000" opacity={0.28} fillRule="evenodd" /></G>
      <Path d={d} fill={color} stroke={color} strokeWidth={1} strokeLinejoin="round" fillRule="evenodd" />
      {line ? <Path d={line} stroke="#000000" strokeOpacity={0.42} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
    </Svg>
  );
}

const COUNT: Readonly<Record<VictoryMotion, number>> = { rain: 30, rise: 26, burst: 36, orbit: 16 };
/** Even spread without a pattern to see: steps of irrational numbers. */
const spread = (i: number, step: number): number => (i * step + 0.13) % 1;

function Flying({ i, show, w, h, clock }: { i: number; show: VictoryShow; w: number; h: number; clock: SharedValue<number> }) {
  // Fixed disorder: the same show every time, no piece like its neighbour.
  const a = spread(i, 0.6180339);
  const b = spread(i, 0.4142136);
  const size = Math.min(w, 420) * (0.075 + a * 0.07);
  const count = COUNT[show.motion];
  const motion = show.motion;
  // A burst comes in three bangs, a ring at once, everything else as a stream.
  const late = motion === 'burst' ? (i % 3) * 0.14 : motion === 'orbit' ? 0 : b * 0.28;
  const x0 = spread(i, 0.5698403);
  const turn = motion === 'burst' ? i * 2.3999632 : (i / count) * Math.PI * 2;
  const bang = [[0.5, 0.42], [0.26, 0.34], [0.74, 0.32]][i % 3]!;
  const [bx, by] = [bang[0]!, bang[1]!];
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (clock.value - late) / (1 - 0.28)));
    const fade = p <= 0 || p >= 1 ? 0 : Math.min(1, p * 8, (1 - p) * 4);
    if (motion === 'burst') {
      const out = 1 - (1 - p) ** 3;
      const r = out * (0.3 + b * 0.7) * Math.max(w, h) * 0.5;
      return { opacity: fade, transform: [{ translateX: w * bx + Math.cos(turn) * r - size / 2 }, { translateY: h * by + Math.sin(turn) * r + p * p * h * 0.35 - size / 2 }, { rotate: `${(a - 0.5) * 700 * p}deg` }, { scale: 0.4 + out * 0.8 }] };
    }
    if (motion === 'orbit') {
      const angle = turn + p * Math.PI * 2.2;
      const grow = Math.min(1, p * 4);
      const depth = Math.sin(angle);
      return { opacity: fade, transform: [{ translateX: w / 2 + Math.cos(angle) * w * 0.4 * grow - size / 2 }, { translateY: h * 0.44 + depth * h * 0.26 * grow - size / 2 }, { rotate: `${Math.sin(p * 9 + i) * 16}deg` }, { scale: 0.75 + depth * 0.4 }] };
    }
    const up = motion === 'rise';
    const y = up ? h + size - p * (h + size * 2) : -size + p * (h + size * 2);
    return { opacity: fade, transform: [{ translateX: x0 * (w - size) + Math.sin(p * 7 + i) * 16 }, { translateY: y }, { rotate: up ? `${Math.sin(p * 8 + i) * 18}deg` : `${(a - 0.5) * 520 * p}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, style]}><Piece shape={show.shape} color={show.colours[i % show.colours.length]!} size={size} /></Animated.View>;
}

/** The show over its parent, once. With "reduce motion" nothing moves and nothing is drawn. `run` starts it again. */
export function VictoryEffect({ show, run = 0 }: { show: VictoryShow; run?: number }) {
  const reduce = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.value = 0;
    clock.value = withDelay(120, withTiming(1, { duration: show.motion === 'burst' ? 3200 : 4600, easing: Easing.linear }));
  }, [clock, run, show.motion]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
      {box.w > 0 ? Array.from({ length: COUNT[show.motion] }, (_, i) => <Flying key={i} i={i} show={show} w={box.w} h={box.h} clock={clock} />) : null}
    </View>
  );
}
