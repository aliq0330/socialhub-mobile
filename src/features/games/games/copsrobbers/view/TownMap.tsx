import { memo } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';

import { BLOCKS, DEN, HOUSES, JAIL, PLACES, ROUNDS } from '../engine/town';
import { SIDES } from '../skins';

/** The part of the neighbourhood the map shows, in metres. */
const [X, Z, W, H] = [-33.6, -18.4, 67, 36.8];

const createStyles = (t: Theme) => ({
  root: { borderRadius: 12, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.background, 0.72), borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.28) },
  dot: { position: 'absolute' as const, left: -5, top: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  own: { position: 'absolute' as const, left: -8, top: -8, width: 16, height: 16, alignItems: 'center' as const, justifyContent: 'center' as const },
});

const Ground = memo(function Ground({ width, places, thief }: { width: number; places: string; thief: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`${X} ${Z} ${W} ${H}`}>
      {HOUSES.map((h) => <Rect key={h.id} x={h.x0} y={h.z0} width={h.x1 - h.x0} height={h.z1 - h.z0} rx={0.6} fill={withAlpha(colors.text, h.top === null ? 0.3 : 0.44)} />)}
      {BLOCKS.map((b, i) => <Rect key={i} x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill={withAlpha(colors.text, 0.2)} />)}
      {ROUNDS.filter((r) => r.kind === 'trunk').map((r, i) => <Circle key={i} cx={r.x} cy={r.z} r={2} fill={withAlpha(colors.success, 0.4)} />)}
      <Path d={`M${DEN.x} ${DEN.z - DEN.r}A${DEN.r} ${DEN.r} 0 0 1 ${DEN.x} ${DEN.z + DEN.r}H${X}V${DEN.z - DEN.r}Z`} fill={withAlpha(SIDES[0], thief ? 0.75 : 0.4)} />
      <Rect x={JAIL.x0 - 1} y={JAIL.z0} width={JAIL.x1 - JAIL.x0 + 1} height={JAIL.z1 - JAIL.z0} rx={0.6} fill={withAlpha(SIDES[1], 0.7)} />
      {PLACES.map((p, i) => { const s = Number(places[i] ?? 0); return <Circle key={p.id} cx={p.x} cy={p.z} r={p.worth > 1 ? 1.75 : 1.35} fill={s & 2 ? colors.danger : s & 1 ? colors.warning : 'none'} stroke={s & 2 ? colors.danger : colors.warning} strokeWidth={0.5} opacity={s ? 1 : 0.4} />; })}
    </Svg>
  );
});

/** Everybody on the map: `live` holds x, z, direction and 0 hidden, 1 shown, 2 a rival, by seat. */
function Dot({ i, live, k, own, color }: { i: number; live: SharedValue<number[]>; k: number; own: boolean; color: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => { const p = live.value; const n = i * 4; const on = (p[n + 3] ?? 0) > 0; return { opacity: on ? 1 : 0, transform: [{ translateX: ((p[n] ?? 0) - X) * k }, { translateY: ((p[n + 1] ?? 0) - Z) * k }, { rotate: own ? `${Math.PI - (p[n + 2] ?? 0)}rad` : '0rad' }] }; });
  if (own) return <Animated.View style={[styles.own, at]}><Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 1L14 14L8 10.8L2 14Z" fill={colors.text} stroke={colors.background} strokeWidth={1.4} /></Svg></Animated.View>;
  return <Animated.View style={[styles.dot, { backgroundColor: color, borderColor: colors.background }, at]} />;
}

/** The gang's truck, seen by everybody. */
function Van({ i, live, k }: { i: number; live: SharedValue<number[]>; k: number }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const at = useAnimatedStyle(() => { const p = live.value; const n = i * 4; return { opacity: (p[n + 3] ?? 0) > 0 ? 1 : 0, transform: [{ translateX: ((p[n] ?? 0) - X) * k }, { translateY: ((p[n + 1] ?? 0) - Z) * k }, { rotate: `${Math.PI - (p[n + 2] ?? 0)}rad` }] }; });
  return <Animated.View style={[styles.own, at]}><Svg width={16} height={16} viewBox="0 0 16 16"><Rect x={4.2} y={0.8} width={7.6} height={14.4} rx={1.6} fill={colors.success} stroke={colors.background} strokeWidth={1.4} /><Rect x={5.6} y={7} width={4.8} height={6.6} rx={0.6} fill={colors.warning} /></Svg></Animated.View>;
}

export function TownMap({ width, places, live, side, me }: { width: number; /** One figure a place: 1 = gold, 2 = the bell rings. */ places: string; live: SharedValue<number[]>; side: readonly (0 | 1)[]; me: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.root, { width, height: (width * H) / W }]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Ground width={width} places={places} thief={side[me] === 0} />
      <Van i={side.length} live={live} k={width / W} />
      {side.map((s, i) => <Dot key={i} i={i} live={live} k={width / W} own={i === me} color={SIDES[s]} />)}
    </View>
  );
}
