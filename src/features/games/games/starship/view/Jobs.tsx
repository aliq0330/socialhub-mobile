import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

import { useT, type TKey } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { CELLS, DIGITS, METEORS, NEEDLE, SAMPLES, SCAN_STEPS, TANK, WIRES, meteors, needleAt, share, type Game } from '../engine/jobs';
import { PLACE_IDS, worldAt, type PlaceId } from '../engine/places';
import { PANEL, SAY, type View as SimView } from '../engine/sim';

import { SIGN_TONES as TONES } from '../skins';

import { kindOf } from './hud';
import { Balance, Count, Leaks, Pairs, Pipes, Wipe } from './JobsMore';

const W = 292;
const H = 196;
export const JOB_ICONS: Readonly<Record<string, IconName>> = { wires: 'flash', code: 'keypad', needle: 'speedometer', order: 'grid', scan: 'body', fuel: 'water', aim: 'locate', sort: 'flask', pairs: 'hardware-chip', pipes: 'git-merge', balance: 'pulse', wipe: 'hand-left', count: 'eye', leaks: 'build', lights: 'bulb', valve: 'sync-circle', monitor: 'videocam' };

const createStyles = (t: Theme) => ({
  card: { width: W + 28, borderRadius: 14, borderWidth: 2, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.96), overflow: 'hidden' as const },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingLeft: 14, paddingRight: 6, paddingVertical: 4, backgroundColor: t.colors.surfaceRaised },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  body: { padding: 14, gap: 10, alignItems: 'center' as const },
  screen: { width: W, height: H, borderRadius: 10, overflow: 'hidden' as const, backgroundColor: t.colors.background, borderWidth: 1.5, borderColor: t.colors.border },
  bar: { width: W, height: 8, borderRadius: 4, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  line: { textAlign: 'center' as const },
  keys: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6, justifyContent: 'center' as const, width: W },
  key: { width: 53, height: 48, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceRaised, borderBottomWidth: 3, borderBottomColor: t.colors.border },
  big: { width: W, height: 62, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 10, backgroundColor: t.colors.primary },
  digits: { flexDirection: 'row' as const, gap: 6, justifyContent: 'center' as const },
  digit: { width: 46, height: 54, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5 },
  cell: { width: 92, height: 57, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5 },
  tray: { width: 66, height: 70, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, backgroundColor: t.colors.surfaceRaised },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** What a job is called, and how it is done; a few have another name in another place. */
export function jobText(place: PlaceId, kind: string, what: 'job' | 'how'): TKey {
  if (kind === 'valve') return what === 'job' ? `arcade.starship.at.${place}.valveJob` : 'arcade.starship.how.valve';
  if (kind === 'aim' && place === 'submarine') return `arcade.starship.${what}.mines`;
  if (place === 'submarine' && (kind === 'count' || kind === 'wipe')) return `arcade.starship.${what}.${kind}Sea`;
  if (kind === 'leaks' && place === 'ship') return `arcade.starship.${what}.sparks`;
  return `arcade.starship.${what}.${kind as 'wires'}`;
}

/** The newest picture of the match, read when it is needed: a job is drawn more often than the words around it. */
export type Live = { current: SimView | null };
/** Draws again `fps` times a second while the panel is open. */
function useBeat(fps: number): void {
  const [, go] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const id = setInterval(go, 1000 / fps); return () => clearInterval(id); }, [fps]);
}

/** Sample `n`: a sign in its colour. */
export function Sign({ n, size, color }: { n: number; size: number; color?: string }) {
  const c = color ?? TONES[n % 4]!;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      {n % 4 === 0 ? <Circle cx={20} cy={20} r={14} fill={c} /> : n % 4 === 1 ? <Polygon points="20,4 36,34 4,34" fill={c} /> : n % 4 === 2 ? <Rect x={7} y={7} width={26} height={26} rx={4} fill={c} />
        : <Polygon points="20,3 24.7,14.5 37,15.5 27.6,23.5 30.6,35.6 20,29 9.4,35.6 12.4,23.5 3,15.5 15.3,14.5" fill={c} />}
    </Svg>
  );
}

function Wires({ g, say }: { g: Game; say(n: number): void }) {
  const { colors } = useTheme();
  const [from, setFrom] = useState<{ a: number; x: number; y: number } | null>(null);
  const y = (i: number) => 26 + i * 48;
  const row = (v: number) => Math.max(0, Math.min(WIRES - 1, Math.round((v - 26) / 48)));
  const at = useRef<number | null>(null);
  const moved = useRef(false);
  const live = useRef({ g, say });
  live.current = { g, say };
  const end = (b: number) => { const a = at.current; at.current = null; setFrom(null); if (a !== null) live.current.say(a * 4 + b); };
  // drag a cable to its socket, or touch one end and then the other
  const pan = usePanGesture({
    runOnJS: true, minDistance: 0, shouldCancelWhenOutside: false,
    onBegin: (e) => {
      moved.current = false;
      if (e.x < W * 0.42) { const a = row(e.y); if (live.current.g.p & (1 << a)) return; at.current = a; setFrom({ a, x: 60, y: y(a) }); } else if (at.current !== null && e.x > W * 0.58) end(row(e.y));
    },
    onUpdate: (e) => { if (at.current === null) return; if (Math.hypot(e.translationX, e.translationY) > 14) moved.current = true; if (moved.current) setFrom({ a: at.current, x: e.x, y: e.y }); },
    onFinalize: (e) => { if (at.current === null || !moved.current) return; if (e.x > W * 0.6) end(row(e.y)); else { at.current = null; setFrom(null); } },
  });
  const cable = (a: number, x: number, ty: number, k: string) => {
    const d = `M34 ${y(a)} C ${(34 + x) / 2} ${y(a)}, ${(34 + x) / 2} ${ty}, ${x} ${ty}`;
    return <G key={k}><Path d={d} stroke={colors.background} strokeWidth={13} fill="none" strokeLinecap="round" /><Path d={d} stroke={TONES[a]} strokeWidth={9} fill="none" strokeLinecap="round" /><Path d={d} stroke={withAlpha(colors.text, 0.55)} strokeWidth={2} fill="none" strokeLinecap="round" transform="translate(0,-2)" /></G>;
  };
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ width: W, height: H }}>
        <Svg width={W} height={H} pointerEvents="none">
          {[0, 1, 2, 3].map((i) => <Rect key={`l${i}`} x={0} y={y(i) - 13} width={36} height={26} rx={4} fill={from?.a === i ? colors.text : colors.borderStrong} />)}
          {[0, 1, 2, 3].map((i) => <Rect key={`r${i}`} x={W - 36} y={y(i) - 13} width={36} height={26} rx={4} fill={colors.borderStrong} />)}
          {[0, 1, 2, 3].map((b) => <Rect key={`s${b}`} x={W - 50} y={y(b) - 7} width={18} height={14} rx={3} fill={TONES[g.d[b]!]} />)}
          {[0, 1, 2, 3].map((a) => (g.p & (1 << a) ? cable(a, W - 44, y(g.d.indexOf(a)), `c${a}`) : from?.a === a ? cable(a, from.x, from.y, `c${a}`) : cable(a, 58, y(a), `c${a}`)))}
        </Svg>
        {[0, 1, 2, 3].map((i) => <View key={`a${i}`} pointerEvents="none" style={{ position: 'absolute', left: 9, top: y(i) - 9 }}><Sign n={i} size={18} /></View>)}
        {[0, 1, 2, 3].map((i) => <View key={`b${i}`} pointerEvents="none" style={{ position: 'absolute', right: 9, top: y(i) - 9 }}><Sign n={g.d[i]!} size={18} /></View>)}
      </View>
    </GestureDetector>
  );
}

function Code({ g, say }: { g: Game; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.digits}>
        {g.d.slice(0, DIGITS).map((n, i) => (
          <View key={i} style={[styles.digit, { borderColor: i < g.p ? colors.success : i === g.p ? colors.primary : colors.border, backgroundColor: i < g.p ? withAlpha(colors.success, 0.2) : colors.background }]}>
            <Text variant="title" style={{ color: i < g.p ? colors.success : colors.text, fontVariant: ['tabular-nums'] }}>{n}</Text>
          </View>
        ))}
      </View>
      <View style={styles.keys}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={String(n)} onPressIn={() => say(n)} style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.primary, borderBottomWidth: 0, marginTop: 3, height: 45 }]}>
            <Text variant="heading">{n}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function Needle({ g, k, say }: { g: Game; k: number; say(n: number): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const phase = (((k - g.t) % NEEDLE.turn) + NEEDLE.turn) % NEEDLE.turn;
  const [cx, cy, r] = [W / 2, 148, 118];
  const p = (v: number, q: number): [number, number] => { const a = Math.PI * (1 - (v * 0.86 + 7) / 100); return [cx + Math.cos(a) * q, cy - Math.sin(a) * q]; };
  const arc = (a: number, b: number, q: number) => { const [x0, y0] = p(a, q); const [x1, y1] = p(b, q); return `M${x0} ${y0} A${q} ${q} 0 0 1 ${x1} ${y1}`; };
  const goal = g.d[Math.min(g.p, NEEDLE.hits - 1)]!;
  const at = needleAt(phase);
  const good = Math.abs(at - goal) <= NEEDLE.wide;
  const [nx, ny] = p(at, r - 14);
  return (
    <>
      <View style={[styles.screen, { height: 172 }]}>
        <Svg width={W} height={172}>
          <Path d={arc(0, 100, r)} stroke={colors.borderStrong} strokeWidth={16} fill="none" />
          <Path d={arc(Math.max(0, goal - NEEDLE.wide), Math.min(100, goal + NEEDLE.wide), r)} stroke={colors.success} strokeWidth={16} fill="none" />
          {Array.from({ length: 21 }, (_, i) => { const [x0, y0] = p(i * 5, r - 12); const [x1, y1] = p(i * 5, r - (i % 5 ? 18 : 24)); return <Line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={colors.textMuted} strokeWidth={2} />; })}
          <Line x1={cx} y1={cy} x2={nx} y2={ny} stroke={good ? colors.success : colors.warning} strokeWidth={5} strokeLinecap="round" />
          <Circle cx={cx} cy={cy} r={13} fill={colors.surfaceRaised} stroke={colors.borderStrong} strokeWidth={3} />
          {Array.from({ length: NEEDLE.hits }, (_, i) => <Circle key={i} cx={cx - 26 + i * 26} cy={66} r={8} fill={i < g.p ? colors.success : colors.surfaceRaised} stroke={colors.borderStrong} strokeWidth={2} />)}
        </Svg>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.lock')} onPressIn={() => say(phase)} style={({ pressed }) => [styles.big, { opacity: pressed ? 0.75 : 1 }]}>
        <Icon name="lock-closed" size={22} color={colors.onPrimary} /><Text variant="heading" style={{ color: colors.onPrimary }}>{t('arcade.starship.lock')}</Text>
      </Pressable>
    </>
  );
}

function Order({ g, say }: { g: Game; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.keys, { gap: 8 }]}>
      {Array.from({ length: CELLS }, (_, i) => {
        const n = g.d[i]!;
        const done = n < g.p;
        return (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={String(n + 1)} accessibilityState={{ selected: done }} onPressIn={() => say(i)} style={({ pressed }) => [styles.cell, { borderColor: done ? colors.success : colors.borderStrong, backgroundColor: done ? withAlpha(colors.success, 0.28) : pressed ? colors.primary : colors.surfaceRaised }]}>
            <Text variant="title" style={{ color: done ? colors.success : colors.text }}>{n + 1}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Scan({ g, k }: { g: Game; k: number }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);
  const y = 20 + (0.5 - 0.5 * Math.cos(k * 0.09)) * 150;
  const part = Math.min(1, g.p / SCAN_STEPS);
  return (
    <View style={styles.screen}>
      <Svg width={W} height={H}>
        <Defs><LinearGradient id="scan" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors.primary} stopOpacity="0" /><Stop offset="1" stopColor={colors.primary} stopOpacity="0.55" /></LinearGradient></Defs>
        {Array.from({ length: 12 }, (_, i) => <Line key={i} x1={i * 26} y1={0} x2={i * 26} y2={H} stroke={colors.border} strokeWidth={1} />)}
        <G stroke={colors.primary} strokeWidth={4} fill={withAlpha(colors.primary, 0.14)} strokeLinejoin="round" strokeLinecap="round">
          <Circle cx={96} cy={34} r={15} />
          <Path d="M72 62 Q96 50 120 62 L118 112 L108 112 L106 178 L98 178 L96 124 L94 178 L86 178 L84 112 L74 112 Z" />
          <Path d="M72 64 L56 110" /><Path d="M120 64 L136 110" />
        </G>
        <Rect x={30} y={y - 34} width={132} height={34} fill="url(#scan)" /><Line x1={30} y1={y} x2={162} y2={y} stroke={colors.primary} strokeWidth={3} />
        <Circle cx={226} cy={98} r={42} stroke={colors.border} strokeWidth={10} fill="none" />
        <Circle cx={226} cy={98} r={42} stroke={colors.success} strokeWidth={10} fill="none" strokeDasharray={`${part * 263.9} 400`} strokeLinecap="round" transform="rotate(-90 226 98)" />
      </Svg>
      <View style={{ position: 'absolute', left: 184, top: 82, width: 84, alignItems: 'center' }}><Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{Math.round(part * 100)}</Text></View>
    </View>
  );
}

function Fuel({ g, k, hold }: { g: Game; k: number; hold(down: boolean): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const top = 14; const full = 164;
  const y = (v: number) => top + full * (1 - v / TANK.full);
  const level = y(g.p);
  const wave = Array.from({ length: 15 }, (_, i) => `${i ? 'L' : 'M'}${70 + i * 11} ${level + Math.sin(i * 0.9 + k * 0.22) * 3}`).join(' ');
  return (
    <>
      <View style={styles.screen}>
        <Svg width={W} height={H}>
          <Rect x={66} y={top - 6} width={162} height={full + 14} rx={18} fill={colors.surfaceRaised} stroke={colors.borderStrong} strokeWidth={3} />
          {g.p > 0 ? <Path d={`${wave} L224 ${top + full + 4} L70 ${top + full + 4} Z`} fill={colors.warning} opacity={0.9} /> : null}
          <Rect x={66} y={y(TANK.to)} width={162} height={y(TANK.from) - y(TANK.to)} fill={withAlpha(colors.success, 0.3)} stroke={colors.success} strokeWidth={2.5} strokeDasharray="8 5" />
          {[0.25, 0.5, 0.75].map((q) => <Line key={q} x1={66} y1={y(q * TANK.full)} x2={84} y2={y(q * TANK.full)} stroke={colors.textMuted} strokeWidth={3} />)}
          <Path d="M12 170 L12 40 Q12 22 30 22 L66 22" stroke={colors.borderStrong} strokeWidth={14} fill="none" /><Path d="M12 170 L12 40 Q12 22 30 22 L66 22" stroke={colors.warning} strokeWidth={5} fill="none" strokeDasharray="10 9" strokeDashoffset={-k * 2} />
        </Svg>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.pump')} accessibilityHint={t('arcade.starship.how.fuel')} onPressIn={() => hold(true)} onPressOut={() => hold(false)} style={({ pressed }) => [styles.big, { backgroundColor: pressed ? colors.warning : colors.primary }]}>
        <Icon name="water" size={24} color={colors.onPrimary} /><Text variant="heading" style={{ color: colors.onPrimary }}>{t('arcade.starship.pump')}</Text>
      </Pressable>
    </>
  );
}

function Aim({ g, k, place, say }: { g: Game; k: number; place: PlaceId; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const { colors } = useTheme();
  const list = meteors(g, k);
  const flash = useRef<{ x: number; y: number; k: number } | null>(null);
  const boom = flash.current && k - flash.current.k < 9 ? flash.current : null;
  const stars = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ x: (i * 73.7) % W, y: (i * 41.3) % H, r: 0.6 + (i % 3) * 0.5 })), []);
  return (
    <View style={styles.screen}>
      <Svg width={W} height={H} pointerEvents="none">
        {stars.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={colors.textSecondary} opacity={0.7} />)}
        {list.map((m) => { const [x, y, r] = [m.x * W, m.y * H, 15 * m.size]; if (place === 'submarine') return <G key={m.n} transform={`translate(${x} ${y}) rotate(${Math.sin(k * 0.06 + m.n) * 14})`}>{[0, 45, 90, 135].map((a) => <Line key={a} x1={0} y1={-r * 1.28} x2={0} y2={r * 1.28} stroke={colors.textMuted} strokeWidth={5} strokeLinecap="round" transform={`rotate(${a})`} />)}<Circle r={r * 0.92} fill={colors.borderStrong} stroke={colors.text} strokeWidth={1.5} /><Circle cx={-r * 0.3} cy={-r * 0.3} r={r * 0.25} fill={colors.textMuted} /></G>; return <G key={m.n} transform={`translate(${x} ${y}) rotate(${k * 3 + m.n * 60})`}><Path d={`M${-r} ${-r * 0.3} L${-r * 0.4} ${-r} L${r * 0.5} ${-r * 0.9} L${r} ${-r * 0.1} L${r * 0.7} ${r * 0.8} L${-r * 0.2} ${r} L${-r * 0.9} ${r * 0.5} Z`} fill={colors.textMuted} stroke={colors.text} strokeWidth={1.5} /><Circle cx={-r * 0.25} cy={-r * 0.2} r={r * 0.24} fill={colors.borderStrong} /><Circle cx={r * 0.35} cy={r * 0.25} r={r * 0.16} fill={colors.borderStrong} /></G>; })}
        {boom ? <G><Line x1={W / 2} y1={H} x2={boom.x} y2={boom.y} stroke={colors.primary} strokeWidth={4} opacity={1 - (k - boom.k) / 9} /><Circle cx={boom.x} cy={boom.y} r={8 + (k - boom.k) * 3.5} stroke={colors.warning} strokeWidth={4} fill="none" opacity={1 - (k - boom.k) / 9} /></G> : null}
        <Line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke={withAlpha(colors.primary, 0.25)} strokeWidth={1} /><Line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke={withAlpha(colors.primary, 0.25)} strokeWidth={1} />
      </Svg>
      {list.map((m) => { const s = 58; return <Pressable key={m.n} accessibilityRole="button" accessibilityLabel={t(place === 'submarine' ? 'arcade.starship.mine' : 'arcade.starship.meteor')} onPressIn={() => { flash.current = { x: m.x * W, y: m.y * H, k }; say(m.n); }} style={{ position: 'absolute', left: m.x * W - s / 2, top: m.y * H - s / 2, width: s, height: s }} />; })}
      <View style={{ position: 'absolute', right: 10, top: 6 }} pointerEvents="none"><Text variant="heading" style={{ color: colors.warning }}>{`${g.p}/${METEORS.need}`}</Text></View>
    </View>
  );
}

function Sort({ g, say }: { g: Game; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const { colors } = useTheme();
  return (
    <>
      <View style={[styles.screen, styles.row, { height: 92 }]}>
        {g.d.slice(0, SAMPLES).map((n, i) => <View key={i} style={{ opacity: i < g.p ? 0.18 : 1, padding: 3, borderRadius: 10, borderWidth: 2.5, borderColor: i === g.p ? colors.text : 'transparent' }}><Sign n={n} size={i === g.p ? 44 : 32} /></View>)}
      </View>
      <View style={styles.row}>
        {[0, 1, 2, 3].map((i) => { const n = g.d[SAMPLES + i]!; return (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={t(`arcade.starship.sign${n as 0 | 1 | 2 | 3}`)} onPressIn={() => say(i)} style={({ pressed }) => [styles.tray, { borderColor: TONES[n], backgroundColor: pressed ? withAlpha(TONES[n]!, 0.5) : colors.surfaceRaised }]}><Sign n={n} size={34} /></Pressable>
        ); })}
      </View>
    </>
  );
}

function Lights({ dark, say }: { dark: number; say(n: number): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, styles.row, { height: 150 }]}>
      {[0, 1, 2, 3, 4].map((i) => { const on = !(dark & (1 << i)); return (
        <Pressable key={i} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={t('arcade.starship.fuse', { n: i + 1 })} onPressIn={() => say(i)} style={{ width: 46, height: 116, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.success : colors.danger, backgroundColor: colors.surfaceRaised, padding: 5, justifyContent: on ? 'flex-start' : 'flex-end' }}>
          <View style={{ height: 48, borderRadius: 7, backgroundColor: on ? colors.success : colors.danger, alignItems: 'center', justifyContent: 'center' }}><Icon name={on ? 'flash' : 'flash-off'} size={20} color={colors.background} /></View>
        </Pressable>
      ); })}
    </View>
  );
}

function Valve({ mine, valves, melt, k, hold }: { mine: number; valves: number; melt: number; k: number; hold(down: boolean): void }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const { colors } = useTheme();
  const wheel = (i: number) => {
    const on = (valves & (1 << i)) !== 0;
    const c = on ? colors.success : colors.danger;
    return (
      <View key={i} style={{ alignItems: 'center', gap: 4, width: 126 }}>
        <Svg width={92} height={92} viewBox="-50 -50 100 100"><G transform={`rotate(${on ? k * 6 : 20})`}><Circle r={40} stroke={c} strokeWidth={9} fill="none" /><Path d="M-40 0 L40 0 M0 -40 L0 40" stroke={c} strokeWidth={7} /><Circle r={11} fill={c} /></G></Svg>
        <Text variant="captionStrong" style={{ color: c }} numberOfLines={1}>{t(i === mine ? 'arcade.starship.valveMine' : 'arcade.starship.valveOther')}</Text>
      </View>
    );
  };
  return (
    <>
      <View style={[styles.screen, styles.row, { height: 134 }]}>{wheel(mine)}{wheel(1 - mine)}</View>
      <Text variant="heading" style={{ color: colors.danger, fontVariant: ['tabular-nums'] }}>{t('arcade.starship.seconds', { count: Math.ceil(melt / 30) })}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.hold')} onPressIn={() => hold(true)} onPressOut={() => hold(false)} style={({ pressed }) => [styles.big, { backgroundColor: pressed ? colors.success : colors.danger }]}>
        <Icon name="hand-left" size={24} color={colors.background} /><Text variant="heading" style={{ color: colors.background }}>{t('arcade.starship.hold')}</Text>
      </Pressable>
    </>
  );
}

/** The panel a player works at. Everything is sent as a touch; whether it was right the server says (against the computer: this phone). */
export function JobPanel({ at, live, say, hold, onClose, children }: { at: number; live: Live; say(word: number): void; hold(down: boolean): void; onClose(): void; children?: ReactNode }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const n = live.current?.at ?? 0;
  const place = PLACE_IDS[n] ?? 'ship';
  const kind = kindOf(worldAt(n), at);
  useBeat(kind === 'needle' || kind === 'balance' || kind === 'pipes' || kind === 'count' || kind === 'leaks' || kind === 'aim' || kind === 'fuel' || kind === 'scan' || kind === 'valve' ? 30 : 12);
  const v = live.current;
  const g = v?.game ?? null;
  const k = v?.k ?? 0;
  const touch = (n: number) => say(SAY.touch + n);
  const shake = useSharedValue(0);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const bad = g?.bad ?? -99;
  useEffect(() => { if (bad > 0) shake.value = withSequence(withTiming(-9, { duration: 45 }), withTiming(9, { duration: 70 }), withTiming(-5, { duration: 60 }), withTiming(0, { duration: 60 })); }, [bad, shake]);
  useEffect(() => () => hold(false), [hold]);
  const wrong = k - bad < 14;
  // a traitor stands at the same panels and only looks busy
  const act = !g && at < PANEL.lights;
  return (
    <Animated.View style={[styles.card, wrong && { borderColor: colors.danger }, move]} accessibilityViewIsModal>
      <View style={styles.head}>
        <Icon name={JOB_ICONS[kind] ?? 'construct'} size={20} color={colors.primaryInk} />
        <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{t(jobText(place, kind, 'job'))}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.closePanel')} onPress={onClose} style={styles.close}><Icon name="close" size={22} color={colors.text} /></Pressable>
      </View>
      <View style={styles.body}>
        <Text variant="caption" tone="secondary" style={styles.line}>{t(act ? 'arcade.starship.pretend' : jobText(place, kind, 'how'))}</Text>
        {children}
        {act ? <View style={[styles.screen, styles.row, { height: 120 }]}><Icon name={JOB_ICONS[kind] ?? 'construct'} size={54} color={colors.textMuted} /></View> : null}
        {g ? (kind === 'wires' ? <View style={[styles.screen, { borderWidth: 0 }]}><Wires g={g} say={touch} /></View> : kind === 'code' ? <Code g={g} say={touch} /> : kind === 'needle' ? <Needle g={g} k={k} say={touch} /> : kind === 'order' ? <Order g={g} say={touch} />
          : kind === 'scan' ? <Scan g={g} k={k} /> : kind === 'fuel' ? <Fuel g={g} k={k} hold={hold} /> : kind === 'aim' ? <Aim g={g} k={k} place={place} say={touch} /> : kind === 'sort' ? <Sort g={g} say={touch} />
            : kind === 'pairs' ? <Pairs g={g} say={touch} /> : kind === 'pipes' ? <Pipes g={g} k={k} say={touch} /> : kind === 'balance' ? <Balance g={g} k={k} hold={hold} /> : kind === 'wipe' ? <Wipe g={g} place={place} say={touch} /> : kind === 'count' ? <Count g={g} place={place} k={k} say={touch} /> : kind === 'leaks' ? <Leaks g={g} place={place} k={k} say={touch} /> : null) : null}
        {kind === 'lights' && v ? <Lights dark={v.dark} say={touch} /> : null}
        {kind === 'valve' && v ? <Valve mine={at - PANEL.valve} valves={v.valves} melt={v.melt} k={k} hold={hold} /> : null}
        {g && kind !== 'scan' && kind !== 'fuel' && kind !== 'balance' ? <View style={styles.bar}><View style={{ width: `${Math.round(share(g) * 100)}%`, height: '100%', backgroundColor: colors.success }} /></View> : null}
      </View>
    </Animated.View>
  );
}
