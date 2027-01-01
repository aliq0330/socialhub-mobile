import { memo, useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { sparkles } from '../../../kit/fine';

import { BOLT, Paw } from './OkeyIcon.tsx';
import { useOkeyTheme } from './skin.ts';

export interface TrailHandle {
  /** The finger is here now (points of the table). `behind`: the trail begins that far behind it, from under the tile it carries. */
  move(x: number, y: number, behind?: number): void;
  /** It left the screen: the next touch begins a new trail. */
  up(): void;
}
type Stamp = (x: number, y: number, turn: number, long: number) => void;

const RIBBON_MS = 480;
const PAW_MS = 750;
/** Between two paws, and the least way for a new piece of ribbon. */
const STEP = 21;
const PIECE = 5;
const line = { easing: Easing.linear };

/** One piece of the ribbon: bright when it is laid, thin and gone within half a second. */
function Piece({ at, slots, young, old }: { at: number; slots: RefObject<Stamp[]>; young: string; old: string }) {
  const x = useSharedValue(-99); const y = useSharedValue(-99); const turn = useSharedValue(0); const long = useSharedValue(1); const u = useSharedValue(1);
  useEffect(() => { slots.current[at] = (px, py, r, l) => { x.value = px; y.value = py; turn.value = r; long.value = l; u.value = 0; u.value = withTiming(1, { duration: RIBBON_MS, ...line }); }; }, [at, slots, x, y, turn, long, u]);
  const style = useAnimatedStyle(() => ({
    opacity: u.value >= 1 ? 0 : 0.55 * (1 - u.value) ** 1.4, backgroundColor: interpolateColor(u.value, [0, 0.4, 0.6], [young, young, old]),
    transform: [{ translateX: x.value - 5 }, { translateY: y.value - 4 }, { rotate: `${turn.value}rad` }, { scaleX: long.value / 10 }, { scaleY: Math.max(0.1, 1 - u.value) }],
  }));
  return <Animated.View style={[styles.piece, style]} />;
}
/** A paw that stays behind for three quarters of a second, or a small bolt that rises. */
function Mark({ at, slots, color, bolt = false }: { at: number; slots: RefObject<Stamp[]>; color: string; bolt?: boolean }) {
  const x = useSharedValue(-99); const y = useSharedValue(-99); const turn = useSharedValue(0); const u = useSharedValue(1);
  useEffect(() => { slots.current[at] = (px, py, r) => { x.value = px; y.value = py; turn.value = r; u.value = 0; u.value = withTiming(1, { duration: PAW_MS, ...line }); }; }, [at, slots, x, y, turn, u]);
  const style = useAnimatedStyle(() => ({ opacity: u.value >= 1 ? 0 : (1 - u.value) ** 1.3 * 0.9, transform: [{ translateX: x.value - 6 }, { translateY: y.value - 6 - (bolt ? u.value * 14 : 0) }, { rotate: `${turn.value}rad` }] }));
  return <Animated.View style={[styles.mark, style]}>{bolt ? <Svg width={10} height={10} viewBox="0 0 24 24"><Path d={BOLT} fill={color} /></Svg> : <Paw size={12} color={color} />}</Animated.View>;
}

/** The light trail of the finger: a ribbon in the colours of the theme with Catpa's paws walking in it. Nothing is drawn by React while it moves: a few views are used again and again. */
function TrailBase({ ref }: { ref: Ref<TrailHandle> }) {
  const { fx } = useOkeyTheme();
  const [many] = useState(() => ({ pieces: sparkles(18), paws: sparkles(12), bolts: sparkles(4) < 4 ? 0 : 3 }));
  const pieces = useRef<Stamp[]>([]);
  const paws = useRef<Stamp[]>([]);
  const bolts = useRef<Stamp[]>([]);
  const walk = useRef({ on: false, x: 0, y: 0, way: 0, piece: 0, paw: 0 });
  const late = useRef<{ x: number; y: number }[]>([]);
  useImperativeHandle(ref, () => {
    const step = (x: number, y: number) => {
      const w = walk.current;
      if (!w.on) { Object.assign(w, { on: true, x, y, way: 0 }); return; }
      const dx = x - w.x; const dy = y - w.y; const d = Math.hypot(dx, dy);
      if (d < PIECE) return;
      const turn = Math.atan2(dy, dx);
      pieces.current[w.piece % many.pieces]?.((x + w.x) / 2, (y + w.y) / 2, turn, d + 3);
      w.piece += 1;
      w.way += d;
      if (w.way >= STEP) {
        w.way = 0;
        const side = w.paw % 2 ? 6 : -6;
        paws.current[w.paw % many.paws]?.(x - Math.sin(turn) * side, y + Math.cos(turn) * side, turn + Math.PI / 2, 1);
        if (many.bolts && w.paw % 4 === 0) bolts.current[(w.paw / 4) % many.bolts]?.(x + Math.sin(w.paw) * 15, y + Math.cos(w.paw * 7) * 13, w.paw, 1);
        w.paw += 1;
      }
      w.x = x; w.y = y;
    };
    return {
      move(x, y, behind = 0) {
        if (behind <= 0) { step(x, y); return; }
        const q = late.current;
        q.push({ x, y });
        for (let p = q[0]; p && Math.hypot(p.x - x, p.y - y) >= behind; p = q[0]) { step(p.x, p.y); q.shift(); }
      },
      up() { walk.current.on = false; late.current = []; },
    };
  }, [many]);
  const n = (k: number) => Array.from({ length: k }, (_, i) => i);
  return (
    <View style={styles.field} pointerEvents="none">
      {n(many.pieces).map((i) => <Piece key={i} at={i} slots={pieces} young={fx.trail[0]} old={fx.trail[1]} />)}
      {n(many.paws).map((i) => <Mark key={`p${i}`} at={i} slots={paws} color={fx.paws[i % 2 as 0 | 1]} />)}
      {n(many.bolts).map((i) => <Mark key={`b${i}`} at={i} slots={bolts} color={fx.spark} bolt />)}
    </View>
  );
}
export const Trail = memo(TrailBase);

const styles = StyleSheet.create({
  /** Clipped: pieces that wait lie outside the screen, and on an Arabic page the browser would make room for them. */
  field: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  piece: { position: 'absolute', left: 0, top: 0, width: 10, height: 8, borderRadius: 3 },
  mark: { position: 'absolute', left: 0, top: 0, width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
});
