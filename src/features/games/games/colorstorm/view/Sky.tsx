import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { GLOW, WEATHERS, type Weather } from '../skins';

import { ElementMark } from './StormCard';

const CLOUD = 'M14 40C2 40 0 26 11 23C10 10 28 6 34 16C42 6 62 8 62 22C76 20 80 40 64 40Z';

/** The land under the sky; also the store's picture of it. Drawn on 390 x 200. */
export function Land({ c }: { c: Weather }) {
  const [a, b] = c.hill;
  switch (c.art) {
    case 'lighthouse': return <><Path d="M0 200V150Q40 142 80 150T160 150T240 150T320 150T400 150V200Z" fill={a} /><Path d="M290 200L300 132C320 118 350 122 372 138L390 200Z" fill={b} /><Path d="M322 126L327 70H343L348 126Z" fill="#F4F0E6" /><Path d="M325 92H345L346 104H324Z" fill="#E0384A" /><Path d="M325 60H345V70H325ZM335 50L347 60H323Z" fill="#E0384A" /><Path d="M325 65L120 30V84Z" fill="#FFF3B0" opacity={0.28} /></>;
    case 'towers': return <><Circle cx={195} cy={150} r={46} fill="#FFD27A" /><Path d="M0 200V120H26V96H58V130H78V84H104V200ZM286 200V100H312V76H334V112H352V90H390V200Z" fill={a} /><Path d="M96 200V136H128V112H150V148H176V200ZM220 200V140H246V118H268V152H300V200Z" fill={b} />{Array.from({ length: 30 }, (_, i) => <Rect key={i} x={[8, 34, 84, 108, 292, 316, 338, 358, 134, 250][i % 10]! + (i % 3) * 5} y={118 + ((i * 17) % 60)} width={3} height={5} fill="#FFD98A" opacity={0.85} />)}</>;
    case 'aurora': return <><Path d="M0 60C80 10 120 110 210 50S340 20 390 60V110C330 80 300 120 220 116S90 80 0 120Z" fill={c.sky[2]} opacity={0.4} /><Path d="M0 30C90 60 150 0 240 34S360 70 390 24V60C340 96 260 60 190 76S70 90 0 70Z" fill={c.cloud} opacity={0.35} /><Path d="M0 200V150L50 112L92 146L150 96L206 150L258 118L310 152L352 122L390 148V200Z" fill={b} /><Path d="M50 112L34 124L50 122L62 126ZM150 96L128 116L148 112L170 118ZM258 118L242 130L260 128L274 130ZM352 122L338 134L352 131L364 134Z" fill={a} /></>;
    case 'volcano': return <><Ellipse cx={195} cy={74} rx={86} ry={24} fill={c.cloud} opacity={0.7} /><Path d="M60 200L166 84H224L330 200Z" fill={a} /><Path d="M166 84C176 92 214 92 224 84L216 78H174Z" fill="#FFCB4A" /><Path d="M190 86C186 116 204 126 196 150C192 170 210 180 206 200H176C186 178 170 168 178 146C184 126 172 110 178 86Z" fill="#FF6A1E" /><Path d="M0 200V166L60 140L120 200ZM280 200L342 144L390 172V200Z" fill={b} />{[[150, 40], [232, 30], [196, 18], [262, 56], [128, 62]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={3.4} fill="#FFB03A" />)}</>;
    case 'islands': return <>{[[70, 120, 1], [320, 96, 0.8], [196, 160, 0.7]].map(([x, y, s]) => <G key={x} transform={`translate(${x} ${y}) scale(${s})`}><Path d="M-56 0C-40 34 -14 56 0 62C14 56 40 34 56 0Z" fill={b} /><Path d="M-60 0C-54 -14 54 -14 60 0C54 10 -54 10 -60 0Z" fill={a} /><Path d="M-22 -8V-24H-16V-8Z" fill={b} /><Circle cx={-19} cy={-32} r={14} fill="#3E9A52" /><Path d="M14 -9V-28H34V-9ZM24 -42L38 -28H10Z" fill="#FFF6E6" /><Path d="M24 -42L38 -28H10Z" fill="#E8604A" /></G>)}</>;
    default: return <><Path d="M0 200V146C50 116 96 126 140 148S250 108 300 136S370 140 390 128V200Z" fill={a} /><Path d="M0 200V172C60 146 120 160 180 172S320 150 390 168V200Z" fill={b} /><Path d="M96 30L74 72H92L80 108L118 58H99L112 30Z" fill="#FFE98A" opacity={0.9} /></>;
  }
}

function Cloud({ w, y, size, ms, from, tint, still }: { w: number; y: number; size: number; ms: number; from: number; tint: string; still: boolean }) {
  const p = useSharedValue(from);
  useEffect(() => {
    cancelAnimation(p);
    p.value = from;
    if (still) return;
    p.value = withTiming(1, { duration: ms * (1 - from), easing: Easing.linear }, (ok) => { if (ok) { p.value = 0; p.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1); } });
    return () => cancelAnimation(p);
  }, [p, ms, from, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -size + p.value * (w + size * 2) }] }));
  return <Animated.View style={[{ position: 'absolute', top: y, left: 0 }, style]}><Svg width={size} height={size * 0.56} viewBox="0 0 80 45"><Path d={CLOUD} fill={tint} opacity={0.3} /></Svg></Animated.View>;
}

/** Sparks, drops, leaves or light of the element in play, rising over the table. */
function Mote({ i, w, h, color }: { i: number; w: number; h: number; color: number }) {
  const p = useSharedValue(0);
  const ms = 5200 + ((i * 737) % 3600);
  useEffect(() => {
    p.value = 0;
    p.value = withDelay((i * 613) % 5000, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1));
    return () => cancelAnimation(p);
  }, [p, i, ms]);
  const x0 = ((i * 97 + 31) % 100) / 100;
  const down = color === 1 || color === 2;
  const style = useAnimatedStyle(() => ({
    opacity: Math.sin(Math.PI * p.value) * 0.55,
    transform: [{ translateX: x0 * w + Math.sin(p.value * 7 + i) * 20 }, { translateY: h * (down ? 0.04 + p.value * 0.7 : 0.78 - p.value * 0.72) }, { rotate: `${p.value * (i % 2 ? 220 : -180)}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, style]}><ElementMark color={color} size={10 + (i % 4) * 4} /></Animated.View>;
}

const Ground = memo(function Ground({ w, h, weather }: { w: number; h: number; weather: string }) {
  const c = WEATHERS[weather] ?? WEATHERS.storm!;
  const cy = h * 0.47;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="csky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.sky[0]} /><Stop offset="0.55" stopColor={c.sky[1]} /><Stop offset="1" stopColor={c.sky[2]} /></LinearGradient>
        <LinearGradient id="ctab" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.table[0]} /><Stop offset="1" stopColor={c.table[1]} /></LinearGradient>
        <LinearGradient id="cfloor" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.hill[1]} /><Stop offset="1" stopColor={c.table[1]} /></LinearGradient>
        <LinearGradient id="crim" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.rim} /><Stop offset="1" stopColor={c.table[1]} /></LinearGradient>
      </Defs>
      <Rect width={w} height={h * 0.34} fill="url(#csky)" />
      <G transform={`translate(0 ${h * 0.02}) scale(${w / 390} ${(h * 0.31) / 200})`}><Land c={c} /></G>
      <Rect y={h * 0.325} width={w} height={h * 0.7} fill="url(#cfloor)" />
      <Ellipse cx={w / 2} cy={cy + 20} rx={w * 0.55} ry={h * 0.255} fill="#000000" opacity={0.4} />
      <Ellipse cx={w / 2} cy={cy + 9} rx={w * 0.54} ry={h * 0.25} fill="url(#crim)" />
      <Ellipse cx={w / 2} cy={cy} rx={w * 0.54} ry={h * 0.25} fill={c.rim} />
      <Ellipse cx={w / 2} cy={cy} rx={w * 0.525} ry={h * 0.24} fill="url(#ctab)" />
      <G transform={`translate(${w / 2} ${cy}) scale(${w / 118} ${h / 250})`} opacity={0.09}>{[0, 60, 120, 180, 240, 300].map((r) => <Path key={r} d="M0 0C5 -22 26 -36 50 -29C38 -26 29 -17 25 -7C20 7 9 8 0 0Z" fill={c.rim} transform={`rotate(${r})`} />)}</G>
      <Ellipse cx={w / 2} cy={cy} rx={w * 0.49} ry={h * 0.22} fill="none" stroke={c.rim} strokeWidth={1.4} opacity={0.5} strokeDasharray="1 7" strokeLinecap="round" />
    </Svg>
  );
});

/** The glow of one element; four of them lie over each other and only fade, so a change costs no drawing. */
function Glow({ w, h, color, on, still }: { w: number; h: number; color: number; on: boolean; still: boolean }) {
  const o = useSharedValue(on ? 1 : 0);
  useEffect(() => { o.value = withTiming(on ? 1 : 0, { duration: still ? 1 : 520 }); }, [on, still, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: 0.86 + o.value * 0.14 }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs><RadialGradient id={`cg${color}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={GLOW[color]} stopOpacity={0.62} /><Stop offset="0.55" stopColor={GLOW[color]} stopOpacity={0.22} /><Stop offset="1" stopColor={GLOW[color]} stopOpacity={0} /></RadialGradient></Defs>
        <Ellipse cx={w / 2} cy={h * 0.47} rx={w * 0.56} ry={h * 0.28} fill={`url(#cg${color})`} />
      </Svg>
    </Animated.View>
  );
}

/** The table under the open sky. Its light is the colour in play. */
export const Sky = memo(function Sky({ w, h, weather, color, motion, motes }: { w: number; h: number; weather: string; color: number; motion: boolean; motes: boolean }) {
  const c = WEATHERS[weather] ?? WEATHERS.storm!;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Ground w={w} h={h} weather={weather} />
      {[0, 1, 2].map((i) => <Cloud key={i} w={w} y={h * (0.01 + i * 0.05)} size={90 + i * 26} ms={46000 + i * 14000} from={0.16 + i * 0.3} tint={c.cloud} still={!motion} />)}
      {[0, 1, 2, 3].map((i) => <Glow key={i} w={w} h={h} color={i} on={i === color} still={!motion} />)}
      {motion && motes ? Array.from({ length: 11 }, (_, i) => <Mote key={`${color}-${i}`} i={i} w={w} h={h} color={color} />) : null}
    </View>
  );
});

/** Arrows around the pile that turn the way the game goes. */
export function Whirl({ size, dir, color, motion }: { size: number; dir: 1 | -1; color: number; motion: boolean }) {
  const turn = useSharedValue(0);
  const side = useSharedValue(dir);
  useEffect(() => {
    side.value = withTiming(dir, { duration: motion ? 480 : 1 });
    cancelAnimation(turn);
    if (motion) turn.value = withRepeat(withTiming(turn.value - dir * 360, { duration: 15000, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [dir, motion, side, turn]);
  // Mirrored for the other way round, with a flip in between.
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }, { scaleX: side.value }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size} height={size} viewBox="-60 -60 120 120">
        {[0, 120, 240].map((r) => <G key={r} transform={`rotate(${r})`}><Path d="M43 -34A55 55 0 0 0 -20 -51" stroke={GLOW[color]} strokeWidth={2.6} strokeLinecap="round" strokeDasharray="13 5" fill="none" opacity={0.75} /><Path d="M-31 -45L-19 -57L-20.5 -51L-15.5 -45Z" fill={GLOW[color]} /></G>)}
      </Svg>
    </Animated.View>
  );
}
