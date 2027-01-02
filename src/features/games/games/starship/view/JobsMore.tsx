import { useRef } from 'react';
import { Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { BALANCE, CARDS, LEAKS, PIPES, WIPE, ends, fieldAt, flow, type Game } from '../engine/jobs';
import type { PlaceId } from '../engine/places';

import { Sign } from './Jobs';

/** The six jobs that came with the polar station and the submarine: pairs of cards, pipes, balance, a window to wipe, animals to count, leaks. */
const W = 292;
const H = 196;
/** Colours of what is seen outside: these are pictures, the same in both themes. */
const SKY = { night: '#0B1D3A', dusk: '#3A6FA8', snow: '#E9F3FB', shade: '#B9D3E8', dark: '#22304A', beak: '#FFB23E', deep: '#04233C', light: '#1C7A9A', fish: '#FFC247', fish2: '#7CE0E8', weed: '#3E7F4A', weed2: '#63B35C', water: '#4FC3F7' } as const;

const createStyles = (t: Theme) => ({
  screen: { width: W, height: H, borderRadius: 10, overflow: 'hidden' as const, backgroundColor: t.colors.background, borderWidth: 1.5, borderColor: t.colors.border },
  keys: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6, justifyContent: 'center' as const, width: W },
  card: { width: 90, height: 88, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2 },
  key: { width: 44, height: 46, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised, borderBottomWidth: 3, borderBottomColor: t.colors.border },
  big: { width: W, height: 62, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 10, backgroundColor: t.colors.primary },
});

export function Pairs({ g, say }: { g: Game; say(n: number): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.keys, { gap: 10 }]}>
      {Array.from({ length: CARDS }, (_, i) => {
        const done = (g.p & (1 << i)) !== 0;
        const open = done || g.h.includes(i);
        return (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={open ? t(`arcade.starship.sign${g.d[i] as 0 | 1 | 2 | 3}`) : t('arcade.starship.cardShut', { n: i + 1 })} accessibilityState={{ selected: done }} onPressIn={() => say(i)}
            style={({ pressed }) => [styles.card, { borderColor: done ? colors.success : open ? colors.text : colors.borderStrong, backgroundColor: done ? withAlpha(colors.success, 0.22) : pressed ? colors.surface : colors.surfaceRaised }]}>
            {open ? <Sign n={g.d[i]!} size={50} /> : (
              <Svg width={60} height={60} viewBox="0 0 60 60">
                <Rect x={14} y={14} width={32} height={32} rx={5} fill={colors.background} stroke={colors.primary} strokeWidth={2.5} />
                {[20, 30, 40].map((q) => <Path key={q} d={`M${q} 14 V5 M${q} 46 V55 M14 ${q} H5 M46 ${q} H55`} stroke={colors.primary} strokeWidth={2.5} strokeLinecap="round" />)}
                <Circle cx={30} cy={30} r={6} fill={withAlpha(colors.primary, 0.6)} />
              </Svg>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const C = 64;
/** From the middle of a cell to the middle of its sides: up, right, down, left. */
const SIDE: readonly (readonly [number, number])[] = [[C / 2, 0], [C, C / 2], [C / 2, C], [0, C / 2]];
export function Pipes({ g, k, say }: { g: Game; k: number; say(n: number): void }) {
  const t = useT();
  const { colors } = useTheme();
  const wet = flow(g.d);
  const [bw, bh] = [PIPES.w * C, PIPES.h * C];
  const left = (W - bw) / 2;
  const line = (code: number) => { const [a, b] = ends(code); const [p, q] = [SIDE[a]!, SIDE[b]!]; return code < 4 ? `M${p[0]} ${p[1]} L${q[0]} ${q[1]}` : `M${p[0]} ${p[1]} Q${C / 2} ${C / 2} ${q[0]} ${q[1]}`; };
  const through = wet.through ? SKY.water : colors.borderStrong;
  return (
    <View style={{ width: W, height: bh }}>
      <Svg width={W} height={bh} pointerEvents="none">
        <Rect x={left} y={0} width={bw} height={bh} rx={8} fill={colors.background} />
        {Array.from({ length: PIPES.w * PIPES.h }, (_, i) => <Rect key={i} x={left + (i % PIPES.w) * C + 2} y={Math.floor(i / PIPES.w) * C + 2} width={C - 4} height={C - 4} rx={7} fill={colors.surfaceRaised} />)}
        <Path d={`M0 ${C * 1.5} H${left}`} stroke={SKY.water} strokeWidth={15} /><Path d={`M${left + bw} ${C * 1.5} H${W}`} stroke={through} strokeWidth={15} />
        {Array.from({ length: PIPES.w * PIPES.h }, (_, i) => {
          const d = line(g.d[i]!);
          const on = wet.cells.includes(i);
          return (
            <G key={i} transform={`translate(${left + (i % PIPES.w) * C} ${Math.floor(i / PIPES.w) * C})`}>
              <Path d={d} stroke={colors.textMuted} strokeWidth={20} fill="none" /><Path d={d} stroke={on ? SKY.water : colors.background} strokeWidth={11} fill="none" />
              {on ? <Path d={d} stroke={withAlpha(SKY.snow, 0.75)} strokeWidth={3} fill="none" strokeDasharray="7 13" strokeDashoffset={-k * 1.5} /> : null}
            </G>
          );
        })}
      </Svg>
      {Array.from({ length: PIPES.w * PIPES.h }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('arcade.starship.pipe', { n: i + 1 })} accessibilityState={{ selected: wet.cells.includes(i) }} onPressIn={() => say(i)} style={{ position: 'absolute', left: left + (i % PIPES.w) * C, top: Math.floor(i / PIPES.w) * C, width: C, height: C }} />)}
    </View>
  );
}

export function Balance({ g, k, hold }: { g: Game; k: number; hold(down: boolean): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const x = (v: number) => 16 + (v / BALANCE.full) * (W - 32);
  const mid = fieldAt(g.d[0]!, k - g.t);
  const good = Math.abs(g.p - mid) <= BALANCE.half;
  const part = Math.min(1, (g.h[0] ?? 0) / BALANCE.need);
  const c = good ? colors.success : colors.warning;
  return (
    <>
      <View style={[styles.screen, { height: 132 }]}>
        <Svg width={W} height={132}>
          <Rect x={12} y={52} width={W - 24} height={34} rx={17} fill={colors.surfaceRaised} stroke={colors.borderStrong} strokeWidth={2} />
          <Rect x={x(mid - BALANCE.half)} y={52} width={x(mid + BALANCE.half) - x(mid - BALANCE.half)} height={34} rx={8} fill={withAlpha(colors.success, good ? 0.6 : 0.32)} stroke={colors.success} strokeWidth={2.5} />
          {Array.from({ length: 11 }, (_, i) => <Line key={i} x1={x(i * 100)} y1={92} x2={x(i * 100)} y2={i % 5 ? 98 : 104} stroke={colors.textMuted} strokeWidth={2} />)}
          <Path d={`M${x(g.p)} 46 l-11 -17 h22 Z`} fill={c} /><Line x1={x(g.p)} y1={44} x2={x(g.p)} y2={90} stroke={c} strokeWidth={5} strokeLinecap="round" />
          <Rect x={16} y={114} width={W - 32} height={8} rx={4} fill={colors.surfaceRaised} /><Rect x={16} y={114} width={(W - 32) * part} height={8} rx={4} fill={colors.success} />
        </Svg>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.hold')} accessibilityHint={t('arcade.starship.how.balance')} onPressIn={() => hold(true)} onPressOut={() => hold(false)} style={({ pressed }) => [styles.big, { backgroundColor: pressed ? colors.success : colors.primary }]}>
        <Icon name="hand-left" size={24} color={colors.onPrimary} /><Text variant="heading" style={{ color: colors.onPrimary }}>{t('arcade.starship.hold')}</Text>
      </Pressable>
    </>
  );
}

function Penguin({ x, y, s, lean, blue }: { x: number; y: number; s: number; lean: number; blue: boolean }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s}) rotate(${lean})`}>
      <Ellipse cx={0} cy={2} rx={13} ry={4} fill={withAlpha(SKY.dark, 0.25)} />
      <Path d="M-5 2 l-5 3 h8 Z M5 2 l5 3 h-8 Z" fill={SKY.beak} />
      <Ellipse cx={0} cy={-15} rx={11} ry={17} fill={blue ? SKY.dusk : SKY.dark} /><Path d="M-10 -22 Q-17 -12 -13 -4 L-9 -10 Z M10 -22 Q17 -12 13 -4 L9 -10 Z" fill={blue ? SKY.dusk : SKY.dark} />
      <Ellipse cx={0} cy={-12} rx={7.5} ry={12.5} fill={SKY.snow} /><Circle cx={0} cy={-33} r={8.5} fill={blue ? SKY.dusk : SKY.dark} /><Ellipse cx={0} cy={-31} rx={6} ry={5.5} fill={SKY.snow} />
      <Circle cx={-2.6} cy={-33} r={1.4} fill={SKY.dark} /><Circle cx={2.6} cy={-33} r={1.4} fill={SKY.dark} /><Polygon points="-2.4,-30 2.4,-30 0,-25.5" fill={SKY.beak} />
    </G>
  );
}
function Fish({ x, y, s, tail, other }: { x: number; y: number; s: number; tail: number; other: boolean }) {
  const c = other ? SKY.fish2 : SKY.fish;
  return other ? (
    // a jellyfish
    <G transform={`translate(${x} ${y}) scale(${Math.abs(s)})`}><Path d="M-13 0 Q-13 -17 0 -17 Q13 -17 13 0 Z" fill={c} opacity={0.9} />{[-9, -3, 3, 9].map((q) => <Path key={q} d={`M${q} 0 q${tail * 0.3} 8 0 15 q${-tail * 0.3} 6 0 9`} stroke={c} strokeWidth={2.4} fill="none" strokeLinecap="round" />)}</G>
  ) : (
    <G transform={`translate(${x} ${y}) scale(${s} ${Math.abs(s)})`}>
      <Path d={`M-12 0 L-25 ${-9 + tail * 0.4} L-21 0 L-25 ${9 + tail * 0.4} Z`} fill={c} /><Ellipse cx={0} cy={0} rx={16} ry={9} fill={c} /><Path d="M-4 -8 Q2 -16 8 -7 Z" fill={c} /><Path d="M2 -8 Q5 0 2 8" stroke={withAlpha(SKY.deep, 0.35)} strokeWidth={2} fill="none" />
      <Circle cx={9} cy={-2} r={2.6} fill={SKY.snow} /><Circle cx={9.6} cy={-2} r={1.4} fill={SKY.deep} />
    </G>
  );
}
/** The world outside the window of the station or of the submarine. */
function Outside({ place }: { place: PlaceId }) {
  const sea = place === 'submarine';
  return (
    <>
      <Defs><LinearGradient id="out" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={sea ? SKY.light : SKY.night} /><Stop offset="1" stopColor={sea ? SKY.deep : SKY.dusk} /></LinearGradient></Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#out)" />
      {sea
        ? <><Path d="M40 0 L70 0 L30 196 L-20 196 Z M150 0 L190 0 L210 196 L130 196 Z" fill={withAlpha(SKY.snow, 0.07)} /><Path d={`M0 178 Q60 160 120 176 T292 170 V196 H0 Z`} fill={SKY.night} /><Path d="M28 182 q-8 -22 2 -40 q6 22 2 40 Z M44 184 q0 -18 9 -30 q3 18 -3 30 Z M252 178 q-6 -26 5 -48 q7 26 2 48 Z" fill={SKY.weed} /></>
        : <><Path d="M0 54 Q70 20 130 50 T292 34 L292 20 Q200 52 130 26 T0 30 Z" fill={withAlpha('#5CFFB0', 0.35)} /><Path d="M0 96 L46 62 L82 92 L128 54 L176 94 L222 66 L292 100 V130 H0 Z" fill={SKY.shade} opacity={0.7} /><Path d="M0 108 Q80 92 160 106 T292 100 V196 H0 Z" fill={SKY.snow} /></>}
    </>
  );
}

/** Ice on the window of the station, weeds on the porthole of the submarine: rub it away. */
export function Wipe({ g, place, say }: { g: Game; place: PlaceId; say(n: number): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const sea = place === 'submarine';
  const [cw, ch] = [W / WIPE.w, H / WIPE.h];
  const live = useRef({ g, say, last: new Set<number>() });
  live.current.g = g;
  live.current.say = say;
  const rub = (x: number, y: number) => {
    const [a, b] = [Math.floor(x / cw), Math.floor(y / ch)];
    if (a < 0 || b < 0 || a >= WIPE.w || b >= WIPE.h) return;
    const n = b * WIPE.w + a;
    const l = live.current;
    if (l.g.p & (1 << n) || l.last.has(n)) return;
    l.last.add(n);
    l.say(n);
  };
  const pan = usePanGesture({ runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false, onBegin: (e) => { live.current.last.clear(); rub(e.x, e.y); }, onUpdate: (e) => rub(e.x, e.y) });
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={styles.screen} accessible accessibilityLabel={t('arcade.starship.how.wipe')}>
        <Svg width={W} height={H} pointerEvents="none">
          <Outside place={place} />
          {sea ? <><Fish x={90} y={70} s={1.5} tail={3} other={false} /><Fish x={210} y={120} s={-1.2} tail={-2} other={false} /></> : <><Penguin x={110} y={150} s={1.5} lean={0} blue={false} /><Penguin x={176} y={142} s={1.2} lean={4} blue={false} /></>}
          {Array.from({ length: WIPE.w * WIPE.h }, (_, n) => {
            if (g.p & (1 << n)) return null;
            const [x, y] = [(n % WIPE.w) * cw, Math.floor(n / WIPE.w) * ch];
            const q = (i: number) => ((n * 37 + i * 53) % 17) - 8;
            return sea ? (
              <G key={n}><Rect x={x - 3} y={y - 3} width={cw + 6} height={ch + 6} rx={16} fill={SKY.weed} opacity={0.96} />{[0, 1, 2, 3, 4].map((i) => <Path key={i} d={`M${x + 8 + i * 14} ${y + ch} q${q(i)} -20 ${q(i + 3) * 0.6} -${34 + (i % 3) * 10}`} stroke={SKY.weed2} strokeWidth={6} strokeLinecap="round" fill="none" />)}</G>
            ) : (
              <G key={n}><Rect x={x - 2} y={y - 2} width={cw + 4} height={ch + 4} rx={10} fill={SKY.snow} opacity={0.94} /><G transform={`translate(${x + cw / 2 + q(1)} ${y + ch / 2 + q(2)}) rotate(${q(3) * 5})`} stroke={SKY.dusk} strokeWidth={2} strokeLinecap="round" opacity={0.55}>{[0, 60, 120].map((a) => <G key={a} transform={`rotate(${a})`}><Path d="M-21 0 H21 M-14 0 l-5 -5 M-14 0 l-5 5 M14 0 l5 -5 M14 0 l5 5" /></G>)}</G></G>
            );
          })}
          <Rect x={0} y={0} width={W} height={H} rx={10} fill="none" stroke={SKY.dark} strokeWidth={6} />
        </Svg>
      </View>
    </GestureDetector>
  );
}

/** How many penguins (or fish) are there, among others of another kind. */
export function Count({ g, place, k, say }: { g: Game; place: PlaceId; k: number; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const sea = place === 'submarine';
  const round = Math.min(1, g.p);
  const [many, other, seed] = [g.d[round * 2]!, g.d[round * 2 + 1]!, g.d[4]! + round * 977];
  const all = Array.from({ length: many + other }, (_, i) => {
    // a place of its own for everybody on a board of 6 x 3, a little out of line
    const spot = (seed + i * 7) % 18;
    const q = Math.sin(seed + i * 12.9) * 0.5;
    return { i, odd: i >= many, x: 28 + (spot % 6) * 46 + q * 12, row: Math.floor(spot / 6), q };
  }).sort((a, b) => a.row - b.row);
  return (
    <>
      <View style={[styles.screen, { height: 166 }]}>
        <Svg width={W} height={166}>
          <Outside place={place} />
          {all.map((a) => (sea
            ? <Fish key={a.i} x={a.x + Math.sin(k * 0.03 + a.i) * 6} y={38 + a.row * 48 + Math.sin(k * 0.05 + a.i * 2) * 4} s={(a.q > 0 ? 1 : -1) * 0.95} tail={Math.sin(k * 0.3 + a.i) * 8} other={a.odd} />
            : a.odd
              // a seal lies on its belly
              ? <G key={a.i} transform={`translate(${a.x} ${106 + a.row * 26})`}><Path d="M-22 4 Q-24 -6 -12 -8 Q-2 -20 8 -14 Q16 -10 14 -2 Q22 0 24 6 Q6 8 -22 4 Z" fill={SKY.dusk} stroke={SKY.dark} strokeWidth={1.2} /><Circle cx={7} cy={-9} r={1.8} fill={SKY.dark} /><Path d="M12 -6 h7 M12 -4 h6" stroke={SKY.dark} strokeWidth={1} /></G>
              : <Penguin key={a.i} x={a.x} y={106 + a.row * 26 - Math.abs(Math.sin(k * 0.08 + a.i * 1.7)) * 3} s={0.86} lean={Math.sin(k * 0.08 + a.i * 1.7) * 6} blue={false} />))}
        </Svg>
        <View style={{ position: 'absolute', right: 10, top: 5 }} pointerEvents="none"><Text variant="heading" style={{ color: SKY.snow }}>{`${round + 1}/2`}</Text></View>
      </View>
      <View style={styles.keys}>
        {[3, 4, 5, 6, 7, 8].map((n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={String(n)} onPressIn={() => say(n)} style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.primary }]}><Text variant="heading">{n}</Text></Pressable>)}
      </View>
    </>
  );
}

/** Water (or sparks, on the ship) breaks out of one seam after the other. */
export function Leaks({ g, place, k, say }: { g: Game; place: PlaceId; k: number; say(n: number): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const spark = place !== 'submarine';
  const now = g.d[g.p];
  const [cw, ch] = [W / 3, H / 3];
  const tone = spark ? colors.warning : SKY.water;
  return (
    <View style={styles.screen}>
      <Svg width={W} height={H} pointerEvents="none">
        {Array.from({ length: LEAKS.spots }, (_, i) => {
          const [x, y] = [(i % 3) * cw, Math.floor(i / 3) * ch];
          return <G key={i}><Rect x={x + 3} y={y + 3} width={cw - 6} height={ch - 6} rx={6} fill={colors.surfaceRaised} stroke={colors.border} strokeWidth={1.5} />{[[10, 10], [cw - 10, 10], [10, ch - 10], [cw - 10, ch - 10]].map(([a, b], j) => <Circle key={j} cx={x + a!} cy={y + b!} r={3} fill={colors.borderStrong} />)}</G>;
        })}
        {now !== undefined ? (
          <G transform={`translate(${((now % 3) + 0.5) * cw} ${(Math.floor(now / 3) + 0.5) * ch})`}>
            <Path d="M-15 3 L-6 -5 L1 5 L9 -4 L16 3" stroke={colors.background} strokeWidth={6} fill="none" strokeLinejoin="round" />
            {Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * 6.28 + k * 0.05; const r = 12 + ((k * 2.3 + i * 17) % 30); return spark ? <Line key={i} x1={Math.cos(a) * r} y1={Math.sin(a) * r} x2={Math.cos(a) * (r + 9)} y2={Math.sin(a) * (r + 9)} stroke={tone} strokeWidth={3.5} strokeLinecap="round" opacity={1 - r / 46} /> : <Circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r * 0.8 + (r * r) / 90} r={5 - r / 12} fill={tone} opacity={1.1 - r / 50} />; })}
            <Circle r={9 + Math.sin(k * 0.5) * 2} fill={tone} /><Circle r={4} fill={SKY.snow} />
          </G>
        ) : null}
      </Svg>
      {Array.from({ length: LEAKS.spots }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={i === now ? t('arcade.starship.leak') : t('arcade.starship.plate', { n: i + 1 })} onPressIn={() => say(i)} style={({ pressed }) => ({ position: 'absolute', left: (i % 3) * cw, top: Math.floor(i / 3) * ch, width: cw, height: ch, backgroundColor: pressed ? withAlpha(colors.success, 0.25) : 'transparent', borderRadius: 8 })} />)}
      <View style={{ position: 'absolute', right: 10, top: 5 }} pointerEvents="none"><Text variant="heading" style={{ color: colors.warning }}>{`${g.p}/${LEAKS.need}`}</Text></View>
    </View>
  );
}
