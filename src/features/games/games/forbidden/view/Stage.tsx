import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Avatar } from '@/shared/components';

import { STAGES } from '../skins';

const STAR = 'M0 -5L1.2 -1.2L5 0L1.2 1.2L0 5L-1.2 1.2L-5 0L-1.2 -1.2Z';

/** Where the speaker stands. Drawn on 390 x 420; also the store's picture. */
export function StageArt({ stage }: { stage: string }) {
  const c = STAGES[stage] ?? STAGES.wall!;
  switch (c.art) {
    case 'studio': return <>{[40, 120, 200, 280, 360].map((x, i) => <G key={x}><Path d={`M${x} 0L${x - 70 + i * 8} 330H${x + 20 + i * 8}Z`} fill={c.light} opacity={0.09} /><Rect x={x - 13} y={0} width={26} height={16} rx={4} fill={c.floor} /><Ellipse cx={x} cy={17} rx={11} ry={4} fill={c.light} /></G>)}<Rect x={30} y={70} width={330} height={210} rx={16} fill={c.floor} opacity={0.35} />{Array.from({ length: 8 }, (_, r) => Array.from({ length: 13 }, (_x, k) => <Circle key={`${r}-${k}`} cx={48 + k * 24.5} cy={88 + r * 25} r={3} fill={(r + k) % 3 === 0 ? c.light : c.line} opacity={0.6} />))}<Path d="M0 340Q195 296 390 340V420H0Z" fill={c.floor} /><Path d="M0 340Q195 296 390 340" stroke={c.light} strokeWidth={3} fill="none" opacity={0.7} /></>;
    case 'roofs': return <><Circle cx={290} cy={150} r={52} fill={c.light} /><Path d="M0 300V210H40V180H84V240H120V160H132V140H168V250H206V196H250V230H286V150H330V214H360V186H390V300Z" fill={c.line} opacity={0.75} />{Array.from({ length: 26 }, (_, i) => <Rect key={i} x={[10, 56, 142, 216, 298, 368][i % 6]! + (i % 2) * 14} y={202 + ((i * 23) % 74)} width={6} height={9} fill={c.light} opacity={0.8} />)}<Path d="M0 330H390V420H0Z" fill={c.floor} /><Path d="M0 322H390V334H0Z" fill={c.line} /><Path d="M36 322V270H92V322M30 270H98L64 244Z" fill={c.floor} /><Path d="M330 322V262M316 276H344M320 266H340" stroke={c.floor} strokeWidth={4} /></>;
    case 'theatre': return <><Ellipse cx={195} cy={330} rx={150} ry={34} fill={c.light} opacity={0.35} /><Path d="M195 -40L70 330H320Z" fill={c.light} opacity={0.1} />{[0, 1].map((s) => <G key={s} transform={s ? 'translate(390 0) scale(-1 1)' : undefined}>{[0, 1, 2, 3].map((i) => <Path key={i} d={`M${i * 24} 0C${i * 24 + 30} 120 ${i * 20 + 8} 220 ${i * 15} 340H${i * 15 + 20}C${i * 20 + 34} 220 ${i * 24 + 52} 120 ${i * 24 + 26} 0Z`} fill={i % 2 ? c.low : c.line} />)}</G>)}<Path d="M0 0H390V34Q365 62 341 34Q316 62 292 34Q268 62 243 34Q219 62 195 34Q170 62 146 34Q122 62 97 34Q73 62 49 34Q24 62 0 34Z" fill={c.line} stroke={c.light} strokeWidth={2} /><Rect y={340} width={390} height={80} fill={c.floor} />{Array.from({ length: 13 }, (_, i) => <Circle key={i} cx={15 + i * 30} cy={348} r={5} fill={c.light} />)}</>;
    case 'beach': return <><Circle cx={80} cy={90} r={38} fill="#FFE46A" /><Path d="M0 230H390V330H0Z" fill={c.line} />{[250, 272, 296].map((y, i) => <Path key={y} d={`M0 ${y}${'q16 -9 32 0t32 0'.repeat(7)}`} stroke="#FFFFFF" strokeWidth={3} fill="none" opacity={0.75 - i * 0.18} />)}<Path d="M0 320Q90 296 195 318T390 310V420H0Z" fill={c.floor} /><Path d="M330 330C334 260 322 200 300 150" stroke="#8A5A2A" strokeWidth={12} fill="none" strokeLinecap="round" />{[-150, -110, -60, -20, 20].map((r) => <Path key={r} d="M0 0C30 -22 62 -18 84 8C56 0 28 2 0 0Z" fill="#2E9A4E" transform={`translate(300 150) rotate(${r})`} />)}<Path d="M40 350A44 44 0 0 1 128 350Z" fill="#E0384A" /><Path d="M68 350A16 44 0 0 1 100 350Z" fill="#FFFFFF" /><Path d="M84 350V392" stroke="#8A5A2A" strokeWidth={4} /></>;
    case 'moon': return <>{Array.from({ length: 46 }, (_, i) => <Circle key={i} cx={(i * 83) % 390} cy={(i * 47) % 290} r={0.9 + (i % 3) * 0.6} fill={c.light} opacity={0.85} />)}{[[50, 60], [330, 110], [190, 40]].map(([x, y]) => <Path key={x} d={STAR} fill={c.light} transform={`translate(${x} ${y}) scale(1.6)`} />)}<Circle cx={300} cy={84} r={44} fill="#3A8CE0" /><Path d="M272 66C290 52 306 70 300 82C288 92 268 88 272 66ZM312 92C330 84 342 96 330 112C316 116 306 104 312 92Z" fill="#4CC47A" /><Path d="M0 336C80 304 300 304 390 336V420H0Z" fill={c.floor} />{[[70, 360, 26], [180, 344, 14], [300, 366, 32], [236, 390, 16]].map(([x, y, r]) => <Ellipse key={x} cx={x} cy={y} rx={r} ry={r! * 0.32} fill={c.line} />)}<Path d="M118 334V270" stroke="#FFFFFF" strokeWidth={3} /><Path d="M118 270H164V298H118Z" fill="#C9202B" /></>;
    default: return <>{Array.from({ length: 11 }, (_, r) => Array.from({ length: 8 }, (_x, k) => <Rect key={`${r}-${k}`} x={k * 56 - (r % 2) * 28 + 2} y={r * 30 + 2} width={52} height={26} rx={3} fill={(r * 5 + k * 3) % 7 === 0 ? c.light : c.line} opacity={(r * 5 + k * 3) % 7 === 0 ? 0.3 : 0.32} />))}<Path d="M195 -60L20 330H370Z" fill={c.light} opacity={0.28} /><Path d="M20 80L70 72L76 128L26 136ZM318 66L366 76L354 134L306 124Z" fill="#FFFFFF" opacity={0.75} /><Path d="M28 92L64 86M30 104L66 98M32 116L56 112M320 82L352 88M318 94L350 100M316 106L338 110" stroke="#1A1510" strokeWidth={3} opacity={0.5} /><Rect y={330} width={390} height={90} fill={c.floor} /><Rect y={324} width={390} height={10} fill={c.line} /></>;
  }
}

export const Backdrop = memo(function Backdrop({ stage }: { stage: string }) {
  const c = STAGES[stage] ?? STAGES.wall!;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 390 420" preserveAspectRatio="xMidYMid slice">
      <Defs><LinearGradient id="fback" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.top} /><Stop offset="1" stopColor={c.low} /></LinearGradient></Defs>
      <Rect width={390} height={420} fill="url(#fback)" />
      <StageArt stage={stage} />
    </Svg>
  );
});

/** Who describes the word, behind a desk with a microphone; they move when they say something (`said` changes) and the sound rings go out. */
export function Speaker({ id, name, uri, tone, size, said, motion }: { id: string; name: string; uri: string | null; tone: string; size: number; said: number; motion: boolean }) {
  const hop = useSharedValue(0);
  const wave = useSharedValue(1);
  useEffect(() => {
    if (!motion || said === 0) return;
    hop.value = withRepeat(withSequence(withTiming(1, { duration: 110 }), withTiming(0, { duration: 130 })), 3);
    wave.value = 0;
    wave.value = withTiming(1, { duration: 900 });
  }, [said, motion, hop, wave]);
  const head = useAnimatedStyle(() => ({ transform: [{ translateY: -hop.value * size * 0.05 }, { rotate: `${(hop.value - 0.5) * hop.value * 7}deg` }] }));
  const ring = useAnimatedStyle(() => ({ opacity: (1 - wave.value) * 0.8, transform: [{ scale: 0.8 + wave.value * 1.1 }] }));
  const face = size * 0.56;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }} pointerEvents="none">
      <Animated.View style={[{ position: 'absolute', top: 0, width: face, height: face, borderRadius: face, borderWidth: 5, borderColor: '#FFFFFF' }, ring]} />
      <Animated.View style={[{ borderRadius: face, borderWidth: 5, borderColor: tone, backgroundColor: '#FFFFFF' }, head]}><Avatar name={name} uri={uri} userId={id} size={face - 10} snug /></Animated.View>
      <Svg width={size} height={size * 0.65} viewBox="0 -26 200 130" style={{ position: 'absolute', bottom: 0 }}>
        <Path d="M100 40V6" stroke="#14101C" strokeWidth={6} /><Rect x={88} y={-20} width={24} height={36} rx={12} fill="#DDE2F0" stroke="#14101C" strokeWidth={4} /><Path d="M89 -4H111M89 4H111" stroke="#14101C" strokeWidth={2.4} />
        <Path d="M22 30H178L164 104H36Z" fill="#14101C" /><Path d="M30 36H170L159 98H41Z" fill={tone} /><Path d="M30 36H170L168 47H32Z" fill="#FFFFFF" opacity={0.3} />
        <Rect x={14} y={22} width={172} height={15} rx={6} fill="#FFFDF4" stroke="#14101C" strokeWidth={4} />
        <G transform="translate(100 72)"><Path d="M-24 -7H-13L10 -20V20L-13 7H-24Z" fill="#FFFFFF" /><Path d="M16 -9A12 12 0 0 1 16 9M22 -15A20 20 0 0 1 22 15" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" /></G>
      </Svg>
    </View>
  );
}
