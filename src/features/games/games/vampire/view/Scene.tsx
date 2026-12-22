import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { MOONS } from '../skins';

type Tone = { sky: [string, string, string]; far: string; mid: string; near: string; window: string; ground: [string, string] };
const NIGHT: Tone = { sky: ['#0B0820', '#241446', '#5A2F63'], far: '#2A1B4C', mid: '#1E1339', near: '#140C28', window: '#FFC868', ground: ['#1C1233', '#0D0719'] };
const DAY: Tone = { sky: ['#5F8FD0', '#A9C5E8', '#FBD9B0'], far: '#8FA9C4', mid: '#6F8A74', near: '#4C6450', window: '#E9F3FF', ground: ['#5D7650', '#3A4C38'] };

const star = (i: number) => { const n = Math.imul(i + 3, 2654435761) >>> 0; return { x: n % 400, y: (n >>> 9) % 230, r: 0.6 + ((n >>> 18) % 10) / 9 }; };

function House({ x, y, s, tone, k }: { x: number; y: number; s: number; tone: Tone; k: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Rect x={0} y={-34} width={52} height={36} fill={tone.near} />
      <Path d="M-6 -32L26 -62L58 -32Z" fill={tone.near} />
      <Rect x={38} y={-62} width={8} height={18} fill={tone.near} />
      <Rect x={9} y={-25} width={11} height={13} rx={1.5} fill={tone.window} opacity={k % 3 === 0 ? 0.35 : 1} />
      <Rect x={32} y={-25} width={11} height={13} rx={1.5} fill={tone.window} opacity={k % 3 === 1 ? 0.35 : 1} />
      <Path d="M14.5 -25V-12M9 -18.5H20M37.5 -25V-12M32 -18.5H43" stroke={tone.near} strokeWidth={1.4} />
    </G>
  );
}
const Fir = ({ x, y, s, fill }: { x: number; y: number; s: number; fill: string }) => <Path transform={`translate(${x} ${y}) scale(${s})`} d="M0 -90L15 -60H8L23 -34H12L30 -4H4V6H-4V-4H-30L-12 -34H-23L-8 -60H-15Z" fill={fill} />;

/** One picture of the village, by day or by night. Drawn once; the two are cross-faded. */
const Land = memo(function Land({ tone, id, scene, stars }: { tone: Tone; id: string; scene: string; stars: boolean }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 640" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}Sky`} x1="0" y1="0" x2="0" y2="1">{tone.sky.map((c, i) => <Stop key={c} offset={String(i / 2)} stopColor={c} />)}</LinearGradient>
        <LinearGradient id={`${id}Ground`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={tone.ground[0]} /><Stop offset="1" stopColor={tone.ground[1]} /></LinearGradient>
      </Defs>
      <Rect width={400} height={330} fill={`url(#${id}Sky)`} />
      {stars ? Array.from({ length: 70 }, (_, i) => { const s = star(i); return <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" opacity={0.35 + (i % 5) * 0.13} />; }) : null}
      <Path d="M0 210Q60 150 130 196T270 176T400 206V340H0Z" fill={tone.far} />
      {scene === 'castle' ? (
        <Path d="M120 214V130H128V120H136V130H146V96L158 70L170 96V120H178V112H188V120H198V112H208V120H218V84L232 54L246 84V130H256V120H264V130H272V214Z" fill={tone.mid} />
      ) : scene === 'forest' ? (
        <>{[14, 52, 96, 138, 186, 232, 276, 318, 360, 394].map((x, i) => <Fir key={x} x={x} y={236 + (i % 3) * 7} s={0.8 + (i % 4) * 0.16} fill={tone.mid} />)}</>
      ) : scene === 'harbor' ? (
        <>
          <Path d="M0 206H400V240H0Z" fill={tone.window} opacity={0.16} />
          {[[70, 1], [300, 0.8]].map(([x, s]) => <G key={x} transform={`translate(${x} 214) scale(${s})`}><Path d="M-44 0H44L32 16H-32Z" fill={tone.mid} /><Path d="M-14 0V-66M16 0V-80" stroke={tone.mid} strokeWidth={3} /><Path d="M-12 -62C8 -50 8 -24 -12 -10ZM18 -76C44 -58 44 -26 18 -10ZM-16 -56C-34 -44 -36 -22 -40 -8L-16 -8Z" fill={tone.mid} opacity={0.85} /></G>)}
          <Path d="M184 226L190 128H210L216 226Z" fill={tone.mid} /><Rect x={186} y={112} width={28} height={16} fill={tone.window} /><Path d="M182 112L200 94L218 112Z" fill={tone.mid} />
          <Path d="M214 116L330 92V136L214 124Z" fill={tone.window} opacity={0.16} />
        </>
      ) : scene === 'graveyard' ? (
        <>
          <Path d="M172 226V150L200 118L228 150V226Z" fill={tone.mid} /><Path d="M200 118V98M192 106H208" stroke={tone.mid} strokeWidth={3.4} />
          <Path d="M192 226V196A8 8 0 0 1 208 196V226Z" fill={tone.window} opacity={0.7} /><Circle cx={200} cy={166} r={7} fill={tone.window} />
          {[24, 62, 104, 142, 262, 300, 338, 376].map((x, i) => (i % 3 === 1
            ? <Path key={x} d={`M${x} 226V186M${x - 11} 200H${x + 11}`} stroke={tone.mid} strokeWidth={6} />
            : <Path key={x} d={`M${x - 11} 226V198A11 11 0 0 1 ${x + 11} 198V226Z`} fill={tone.mid} />))}
          <Path d="M348 226C352 190 340 176 330 160M346 196C356 184 366 180 374 166M344 184C336 172 326 172 318 174" stroke={tone.mid} strokeWidth={5} strokeLinecap="round" fill="none" />
        </>
      ) : scene === 'mountain' ? (
        <>
          <Path d="M-10 226L70 96L120 160L190 62L262 164L312 104L410 226Z" fill={tone.mid} />
          <Path d="M70 96L88 119L74 124L62 116L52 125ZM190 62L214 96L196 104L184 92L168 100L166 96ZM312 104L330 126L314 132L298 121Z" fill={tone.window} opacity={0.75} />
          <Path d="M176 196V170H182V162H190V170H200V148L207 136L214 148V170H224V162H232V170H238V196Z" fill={tone.near} /><Rect x={204} y={156} width={6} height={9} rx={3} fill={tone.window} />
        </>
      ) : (
        <>
          <Path d="M190 226V132L200 92L210 132V226Z" fill={tone.mid} /><Path d="M200 92V74M193 81H207" stroke={tone.mid} strokeWidth={3} />
          <Rect x={172} y={168} width={56} height={60} fill={tone.mid} /><Circle cx={200} cy={148} r={6} fill={tone.window} />
        </>
      )}
      {scene === 'castle' ? <>{[[156, 104], [230, 92], [193, 140], [252, 150]].map(([x, y]) => <Rect key={x} x={x} y={y} width={6} height={10} rx={3} fill={tone.window} />)}</> : null}
      <Path d="M0 232Q90 200 200 226T400 222V360H0Z" fill={tone.mid} />
      {scene === 'forest' ? <><House x={150} y={262} s={1} tone={tone} k={1} /><Fir x={30} y={282} s={1.25} fill={tone.near} /><Fir x={92} y={272} s={0.95} fill={tone.near} /><Fir x={292} y={274} s={1.05} fill={tone.near} /><Fir x={368} y={284} s={1.35} fill={tone.near} /></>
        : <>{([[6, 266, 1.05], [76, 256, 0.85], [138, 262, 0.95], [226, 258, 0.9], [288, 264, 1.05], [352, 260, 0.9]] as const).map(([x, y, s], i) => <House key={x} x={x} y={y} s={s} tone={tone} k={i} />)}</>}
      <Path d="M0 262Q110 244 200 258T400 254V640H0Z" fill={`url(#${id}Ground)`} />
      <Path d="M150 262Q170 330 60 640H340Q230 330 250 262Q200 252 150 262Z" fill={tone.ground[0]} opacity={0.55} />
    </Svg>
  );
});

function Bat({ y, delay, size, length, w }: { y: number; delay: number; size: number; length: number; w: number }) {
  const p = useSharedValue(0);
  const flap = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: length, easing: Easing.linear }), -1));
    flap.value = withRepeat(withTiming(1, { duration: 170 }), -1, true);
    return () => { cancelAnimation(p); cancelAnimation(flap); };
  }, [p, flap, delay, length]);
  const box = useAnimatedStyle(() => ({ transform: [{ translateX: -40 + (w + 80) * p.value }, { translateY: y + Math.sin(p.value * 12) * 22 }, { scaleY: 0.45 + flap.value * 0.55 }] }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, box]}><Svg width={size} height={size * 0.6} viewBox="0 0 50 30"><Path d="M25 12L22 7L20 12C14 2 6 4 0 8C6 10 7 14 8 18C13 14 17 16 20 22L25 28L30 22C33 16 37 14 42 18C43 14 44 10 50 8C44 4 36 2 30 12L28 7Z" fill="#120A22" /></Svg></Animated.View>;
}

/** One still picture of a place (the store): dusk, so that a small picture still shows the place. */
const DUSK: Tone = { sky: ['#2B1E66', '#7A46AE', '#F08A8A'], far: '#6A3F92', mid: '#38206A', near: '#1A0E36', window: '#FFD479', ground: ['#2A1848', '#150B28'] };
export const PlacePicture = ({ scene }: { scene: string }) => <Land tone={DUSK} id={`still-${scene}`} scene={scene} stars />;

/** The sky and the village behind the players. `night` moves the moon and the sun and changes the light. */
export const Scene = memo(function Scene({ night, moon, scene, bats, motion, w, top }: { night: boolean; moon: string; scene: string; bats: boolean; motion: boolean; w: number; /** Lower edge of the bar at the top. */ top: number }) {
  const n = useSharedValue(night ? 1 : 0);
  useEffect(() => { n.value = withTiming(night ? 1 : 0, { duration: motion ? 1700 : 1, easing: Easing.inOut(Easing.quad) }); }, [night, motion, n]);
  const dark = useAnimatedStyle(() => ({ opacity: n.value }));
  const up = useAnimatedStyle(() => ({ opacity: Math.min(1, n.value * 2), transform: [{ translateY: interpolate(n.value, [0, 1], [190, 0]) }] }));
  const sun = useAnimatedStyle(() => ({ opacity: 1 - n.value, transform: [{ translateY: interpolate(n.value, [0, 1], [0, 190]) }] }));
  const [a, b, glow = a] = MOONS[moon] ?? MOONS.silver!;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Land tone={DAY} id="day" scene={scene} stars={false} />
      <Animated.View style={[StyleSheet.absoluteFill, dark]}><Land tone={NIGHT} id="night" scene={scene} stars /></Animated.View>
      <Animated.View style={[{ position: 'absolute', right: w * 0.03, top }, up]}>
        <Svg width={118} height={118} viewBox="0 0 118 118">
          <Defs><RadialGradient id="moonGlow"><Stop offset="0.45" stopColor={glow} stopOpacity={glow === a ? 0.55 : 0.95} /><Stop offset="1" stopColor={glow} stopOpacity={0} /></RadialGradient></Defs>
          <Circle cx={59} cy={59} r={58} fill="url(#moonGlow)" /><Circle cx={59} cy={59} r={29} fill={a} />
          <Circle cx={50} cy={52} r={6} fill={b} opacity={0.5} /><Circle cx={68} cy={64} r={8} fill={b} opacity={0.45} /><Circle cx={57} cy={74} r={4} fill={b} opacity={0.5} />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: w * 0.03, top }, sun]}>
        <Svg width={110} height={110} viewBox="0 0 110 110"><Defs><RadialGradient id="sunGlow"><Stop offset="0.4" stopColor="#FFF3C4" stopOpacity={0.9} /><Stop offset="1" stopColor="#FFF3C4" stopOpacity={0} /></RadialGradient></Defs><Circle cx={55} cy={55} r={55} fill="url(#sunGlow)" /><Circle cx={55} cy={55} r={22} fill="#FFF0B8" /></Svg>
      </Animated.View>
      {night && bats && motion ? <><Bat y={60} delay={400} size={34} length={9000} w={w} /><Bat y={120} delay={3200} size={24} length={12000} w={w} /><Bat y={30} delay={6100} size={20} length={10500} w={w} /></> : null}
    </View>
  );
});

/** The fire in the middle of the square. */
export function Fire({ motion, size = 74 }: { motion: boolean; size?: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    p.value = withRepeat(withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(p);
  }, [motion, p]);
  const big = useAnimatedStyle(() => ({ transform: [{ translateY: size * 0.3 }, { scaleY: 0.92 + p.value * 0.14 }, { scaleX: 1.03 - p.value * 0.07 }, { translateY: -size * 0.3 }] }));
  const small = useAnimatedStyle(() => ({ opacity: 0.75 + p.value * 0.25, transform: [{ scale: 1.08 - p.value * 0.16 }] }));
  const at = { position: 'absolute' as const, left: 0, top: 0 };
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Animated.View style={[at, small]}><Svg width={size} height={size} viewBox="0 0 80 80"><Defs><RadialGradient id="fireGlow"><Stop offset="0" stopColor="#FFB347" stopOpacity={0.7} /><Stop offset="1" stopColor="#FFB347" stopOpacity={0} /></RadialGradient></Defs><Circle cx={40} cy={46} r={34} fill="url(#fireGlow)" /></Svg></Animated.View>
      <Animated.View style={[at, big]}><Svg width={size} height={size} viewBox="0 0 80 80"><Path d="M40 8C48 24 62 32 60 50C58 64 48 70 40 70C32 70 21 64 20 51C19 41 28 38 28 28C34 32 36 36 36 40C42 32 42 20 40 8Z" fill="#F2692E" /><Path d="M41 30C46 40 52 44 50 55C49 63 44 67 40 67C35 67 30 63 30 56C30 50 35 49 35 43C39 46 40 48 40 51C43 46 43 38 41 30Z" fill="#FFC94D" /></Svg></Animated.View>
      <View style={at}><Svg width={size} height={size} viewBox="0 0 80 80"><Path d="M18 72L62 62M18 62L62 72" stroke="#5A3420" strokeWidth={7} strokeLinecap="round" /></Svg></View>
    </View>
  );
}
