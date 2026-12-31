import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Line, Rect as SvgRect } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';

import { boardOf } from '../client/board.ts';
import { GRID_COLS, GRID_ROWS, PAIR_LANES } from '../client/meldGrid.ts';
import type { TableSeat } from '../client/table.ts';
import type { GridPlan, Rect, Rel } from '../client/tableLayout.ts';
import { turnRgb } from '../client/turnColor.ts';
import type { TableMeld } from '../engine/melds.ts';
import type { Opening } from '../engine/openings.ts';
import type { OnTable } from '../engine/types.ts';
import { TABLE_ART, TILE, TILE_INK } from './art.ts';
import { MeldTiles } from './MeldsView.tsx';

/** The parts only the 101 table has (`layout101`): the long name bars, the clock along the top, the buttons with little tiles, the cloth that grows. */

const abs = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.w, height: r.h });
const clockInk = (left: number, k: number): string => `rgb(${turnRgb(left).map((v) => Math.round(v * k)).join(',')})`;
/** The largest size at which a line fits its room, so that a long language is written smaller and never cut. */
const fit = (text: string, room: number, most: number, least = 6): number => Math.max(least, Math.min(most, room / Math.max(1, text.length * (/[\u0400-\u04FF]/.test(text) ? 0.74 : 0.62))));

/** Small ivory tiles with a word or number on them, fanned out a little. */
function Digits({ text, h }: { text: string; h: number }) {
  const all = [...text];
  return (
    <View style={styles.digits}>
      {all.map((d, i) => (
        <View key={i} style={[styles.digit, { width: h * 0.72, height: h, borderRadius: h * 0.14, transform: [{ rotate: `${(i - (all.length - 1) / 2) * 7}deg` }] }]}>
          <Text variant="caption" maxFontSizeMultiplier={1} style={{ color: TILE_INK[0], fontSize: h * 0.66, lineHeight: h * 0.94, fontWeight: '800' }}>{d}</Text>
        </View>
      ))}
    </View>
  );
}

interface NameProps {
  seat: TableSeat | undefined;
  rel: Rel;
  rect: Rect;
  score: number;
  active: boolean;
  /** 0..1 of the turn clock left (null = no clock). */
  clock: number | null;
  opened: boolean;
  /** What they opened with, when the server says it. */
  with: Opening;
  /** The colour of their groups on the cloth. */
  tint: string;
  onPress: () => void;
}

/** A player: a long bar with the picture, the name and the score. While they play it is filled with their time, which runs out of it. */
function NameBarBase({ seat, rel, rect, score, active, clock, opened, with: total, tint, onPress }: NameProps) {
  const t = useT();
  const name = seat?.name ?? t('okey.table.emptySeat');
  const computer = seat?.computer === true;
  const points = t('okey.seat.score', { score });
  const label = [name, points, computer ? t(seat?.isBot ? 'okey.seat.bot' : 'okey.seat.botTakeover') : null].filter(Boolean).join(', ');
  const upright = rel === 1 || rel === 3;
  const thick = upright ? rect.w : rect.h;
  const long = upright ? rect.h : rect.w;
  const face = thick - 7;
  const words = long - face - 14;
  const size = Math.min(12, thick * 0.42);
  const left = active ? clock ?? 1 : 0;
  const mark = Math.min(18, rect.h * 0.75);
  const line = (
    <>
      <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.name, { fontSize: size, lineHeight: Math.round(size * 1.35) }]}>{name}</Text>
      <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.score, { fontSize: size - 2, lineHeight: Math.round(size * 1.35) }]}>{points}</Text>
      {computer && seat?.isBot !== true ? <Icon name="hardware-chip-outline" size={Math.round(size)} color={TABLE_ART.text} /> : null}
    </>
  );
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[abs(rect), styles.bar, active && styles.barOn]}>
        {active ? (
          <View style={[styles.fill, upright ? { left: 0, right: 0, top: 0, height: `${left * 100}%` } : { top: 0, bottom: 0, left: 0, width: `${left * 100}%` }]}>
            <LinearGradient colors={[clockInk(left, 0.72), clockInk(left, 0.5)]} style={StyleSheet.absoluteFill} />
          </View>
        ) : null}
        <View style={[styles.face, { width: face + 2, height: face + 2, borderColor: tint }]}>
          <Avatar name={name} size={face} uri={seat?.avatar ?? null} userId={seat?.userId ?? undefined} corners={5} />
        </View>
        {upright ? (
          <View style={{ position: 'absolute', left: thick / 2 - words / 2 - 1, top: face + 9 + words / 2 - thick / 2, width: words, height: thick, transform: [{ rotate: '90deg' }] }}><View style={styles.words}>{line}</View></View>
        ) : <View style={[styles.words, { position: 'absolute', left: face + 9, top: -1, width: words, height: thick }]}>{line}</View>}
      </Pressable>
      {opened ? (
        <View pointerEvents="none" style={[styles.mark, rel === 3 ? { left: rect.x + rect.w + 4, top: rect.y + rect.h / 2 - mark / 2 }
          : rel === 1 ? { right: undefined, left: rect.x - 4 - 44, width: 44, alignItems: 'flex-end', top: rect.y + rect.h / 2 - mark / 2 }
            : { left: rect.x - 4 - 60, width: 60, alignItems: 'flex-end', top: rect.y + rect.h / 2 - mark / 2 }]}>
          {total ? <Digits text={total.pairs ? `${total.total}×2` : String(total.total)} h={mark} /> : <View style={styles.check}><Icon name="checkmark" size={11} color={TABLE_ART.onGold} /></View>}
        </View>
      ) : null}
    </>
  );
}
export const NameBar = memo(NameBarBase);

/** What somebody has just written, beside their bar; also while the bar has made room for my turn. */
export function NameBubble({ rect, rel, text }: { rect: Rect; rel: Rel; text: string }) {
  const at = rel === 3 ? { left: rect.x + rect.w + 8, top: rect.y + 4 } : rel === 1 ? { left: rect.x - 168, width: 160, top: rect.y + 4 }
    : rel === 2 ? { left: rect.x + rect.w / 2 - 80, width: 160, top: rect.y + rect.h + 6 } : { left: rect.x + rect.w / 2 - 80, width: 160, top: rect.y - 40 };
  return <View pointerEvents="none" style={[styles.bubble, at]}><Text variant="caption" numberOfLines={2} style={styles.bubbleText}>{text}</Text></View>;
}

/** My turn: what to do now and how much time is left, along the top of the table. A tap opens the helper where there is one. */
export function TurnBar({ rect, title, hint, clock, onPress }: { rect: Rect; title: string; hint: string; clock: number | null; onPress: (() => void) | null }) {
  const left = Math.max(0, Math.min(1, clock ?? 0));
  const ink = clockInk(left, 1);
  const size = Math.min(12, rect.h * 0.42);
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${title}: ${hint}`} disabled={!onPress} onPress={onPress ?? undefined} hitSlop={4} style={[abs(rect), styles.turn]}>
      <Icon name="time-outline" size={Math.round(rect.h * 0.62)} color={TABLE_ART.text} />
      <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.turnTitle, { fontSize: size, lineHeight: Math.round(size * 1.4) }]}>{title}</Text>
      <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.turnHint, { fontSize: size, lineHeight: Math.round(size * 1.4) }]}>{hint}</Text>
      {clock === null ? null : (
        <View style={styles.track}>
          <View style={{ width: `${left * 100}%`, height: 4, borderRadius: 2, backgroundColor: ink }} />
          <View style={[styles.knob, { left: `${left * 100}%`, backgroundColor: ink }]} />
        </View>
      )}
    </Pressable>
  );
}

/** One rule of the table in the middle column; the helper is the green one. A tap opens the score card, which has them all. */
export function RuleChip({ rect, text, on, onPress }: { rect: Rect; text: string; on?: boolean; onPress: () => void }) {
  const words = text.split(' ');
  const one = fit(text, rect.w - 5, Math.min(11, rect.h * 0.5), 0);
  // a long rule goes on two small lines
  const two = one < 7.2 && words.length > 1;
  const size = two ? fit(words.reduce((a, b) => (b.length > a.length ? b : a), ''), rect.w - 5, rect.h * 0.36, 5) : Math.max(5.5, one);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={onPress} style={[abs(rect), styles.chip, on && styles.chipOn]}>
      <Text variant="caption" numberOfLines={two ? 2 : 1} maxFontSizeMultiplier={1} style={{ color: TABLE_ART.text, fontWeight: '700', textAlign: 'center', fontSize: size, lineHeight: two ? size * 1.22 : Math.round(size * 1.4) }}>{text}</Text>
    </Pressable>
  );
}

/** My points over the rack: blue while I am collecting, green when it is enough to open, red for what I still hold after opening. */
export function PointsBalloon({ rect, text, label, kind }: { rect: Rect; text: string; label: string; kind: 'collect' | 'ready' | 'held' }) {
  const [fill, edge] = TABLE_ART.points[kind];
  return (
    <View pointerEvents="none" accessible accessibilityLabel={label} style={abs(rect)}>
      <View style={[styles.balloon, { backgroundColor: fill, borderColor: edge }]}>
        <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={{ color: TABLE_ART.text, fontWeight: '800', fontSize: fit(text, rect.w - 6, rect.h * 0.62), lineHeight: Math.round(rect.h * 0.86) }}>{text}</Text>
      </View>
      <View style={[styles.tail, { borderTopColor: edge, left: rect.w / 2 - 5, top: rect.h - 1 }]} />
    </View>
  );
}

/** A button of the 101 table: little tiles say what it is about. Tall ones beside the rack carry them over the words, the low ones on my turn beside them. */
export function TileKey({ rect, tiles, label, off, go, onPress }: { rect: Rect; tiles?: string; label: string; off?: boolean; go?: boolean; onPress: () => void }) {
  const gold = go === true && off !== true;
  const tall = rect.h > rect.w * 1.2;
  const words = label.split(' ');
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), '');
  const h = tall ? Math.min(22, rect.w * 0.4) : Math.min(16, rect.h * 0.46, rect.w * 0.2);
  const room = tall ? rect.w - 10 : rect.w - 8 - (tiles ? tiles.length * h * 0.72 + 4 : 0);
  const lines = tall ? words.length : fit(label, room, 12, 0) >= 8.5 || words.length === 1 ? 1 : 2;
  const size = fit(lines === 1 ? label : longest, room, tall ? Math.min(14, rect.w * 0.26) : lines === 1 ? 11.5 : Math.min(11.5, rect.h * 0.31));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off === true }} disabled={off} onPress={onPress} hitSlop={tall ? 3 : { top: 1.5, bottom: 1.5, left: 3, right: 6 }}
      style={[abs(rect), styles.key, tall ? styles.keyTall : styles.keyLow, gold && styles.keyGold, off && styles.keyOff]}>
      <LinearGradient colors={gold ? [TABLE_ART.goldHi, TABLE_ART.goldLow] : [...TABLE_ART.button]} style={StyleSheet.absoluteFill} />
      {tiles ? <Digits text={tiles} h={h} /> : null}
      <Text variant="caption" numberOfLines={tall ? 3 : lines} maxFontSizeMultiplier={1} style={[styles.keyText, { color: gold ? TABLE_ART.onGold : TABLE_ART.text, fontSize: size, lineHeight: Math.round(size * 1.25) }]}>{label}</Text>
    </Pressable>
  );
}

/** The two fields of the cloth in this layout: the halves with the brass line between them, and the three places for pairs. */
const halvesOf = (g: GridPlan): Rect => ({ x: g.laneX[0], y: g.y, w: g.cellW * GRID_COLS * 2, h: g.cellH * GRID_ROWS });
const pairsOf = (g: GridPlan): Rect => ({ x: g.pairX[0], y: g.y, w: g.cellW * PAIR_LANES * 2, h: g.cellH * GRID_ROWS });

function Field({ w, h, cols, every, grid: g }: { w: number; h: number; cols: number; every: number; grid: GridPlan }) {
  return (
    <Svg width={w + 6} height={h + 6} style={styles.field}>
      <SvgRect x={1} y={1} width={w + 4} height={h + 4} rx={5} fill={TABLE_ART.field101} stroke={TABLE_ART.fieldEdge} strokeWidth={1} />
      {Array.from({ length: GRID_ROWS - 1 }, (_, i) => <Line key={`r${i}`} x1={3} x2={w + 3} y1={3 + (i + 1) * g.cellH} y2={3 + (i + 1) * g.cellH} stroke={TABLE_ART.gridLine} strokeWidth={1} />)}
      {Array.from({ length: cols - 1 }, (_, i) => { const brass = (i + 1) % every === 0; return <Line key={`c${i}`} x1={3 + (i + 1) * g.cellW} x2={3 + (i + 1) * g.cellW} y1={brass ? 2 : 3} y2={h + (brass ? 4 : 3)} stroke={brass ? TABLE_ART.brass : TABLE_ART.gridLine} strokeWidth={brass ? 1.5 : 1} />; })}
    </Svg>
  );
}

/**
 * The 101 cloth with everything laid on it. When my turn begins or ends the cells are laid out in their new size at once and the picture
 * grows or shrinks into it (only a scale, on the native side), from the edge that stays where it is.
 */
export function GrowingCloth({ grid, melds, aims }: { grid: GridPlan; melds: readonly OnTable[]; aims: readonly { id: number; next: TableMeld }[] }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(() => ({ grid, sx: 1, sy: 1, v: new Animated.Value(1) }));
  if (shown.grid !== grid) {
    const sx = shown.grid.cellW / grid.cellW;
    const sy = shown.grid.cellH / grid.cellH;
    const moves = !still && (sx !== 1 || sy !== 1);
    setShown({ grid, sx, sy, v: new Animated.Value(moves ? 0 : 1) });
  }
  const { v, sx, sy } = shown;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 200, useNativeDriver: true }).start(); }, [v]);
  const board = boardOf(melds, grid, aims);
  const part = (r: Rect, origin: 'top right' | 'top left', cols: number, every: number, pairs: boolean): ReactNode => (
    <Animated.View key={origin} style={[abs(r), { transformOrigin: origin, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [sx, 1] }) }, { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [sy, 1] }) }] }]}>
      <Field w={r.w} h={r.h} cols={cols} every={every} grid={grid} />
      <View style={{ position: 'absolute', left: -r.x, top: -r.y }}><MeldTiles board={board} from={pairs ? r.x - 1 : -1} to={pairs ? Infinity : r.x + r.w - 1} /></View>
    </Animated.View>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {part(halvesOf(grid), 'top right', GRID_COLS * 2, GRID_COLS, false)}
      {part(pairsOf(grid), 'top left', PAIR_LANES * 2, 2, true)}
    </View>
  );
}

const styles = StyleSheet.create({
  digits: { flexDirection: 'row', alignItems: 'center' },
  digit: { alignItems: 'center', justifyContent: 'center', marginHorizontal: -0.6, backgroundColor: TILE.face, borderBottomWidth: 1, borderBottomColor: TILE.edgeDark },
  bar: { borderRadius: 8, overflow: 'hidden', backgroundColor: TABLE_ART.bar, borderWidth: 1, borderColor: TABLE_ART.buttonEdge },
  barOn: { borderColor: TABLE_ART.goldHi },
  fill: { position: 'absolute', overflow: 'hidden' },
  face: { position: 'absolute', left: 1.5, top: 1.5, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: TABLE_ART.text, fontWeight: '700', flexShrink: 1 },
  score: { color: TABLE_ART.textDim, fontWeight: '600' },
  mark: { position: 'absolute' },
  check: { width: 18, height: 18, borderRadius: 9, backgroundColor: TABLE_ART.gold, alignItems: 'center', justifyContent: 'center' },
  bubble: { position: 'absolute', maxWidth: 160, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: TABLE_ART.text, zIndex: 20 },
  bubbleText: { color: TABLE_ART.bg, fontWeight: '600' },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 7, borderRadius: 9, backgroundColor: TABLE_ART.bar, borderWidth: 1, borderColor: TABLE_ART.buttonEdge },
  turnTitle: { color: TABLE_ART.goldHi, fontWeight: '800' },
  turnHint: { color: TABLE_ART.text, fontWeight: '600', flexShrink: 1 },
  track: { flex: 1, minWidth: 90, height: 4, borderRadius: 2, marginHorizontal: 8, backgroundColor: 'rgba(255,255,255,0.16)' },
  knob: { position: 'absolute', top: -3, width: 10, height: 10, borderRadius: 5, marginLeft: -5 },
  chip: { alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: TABLE_ART.plate, borderWidth: 1, borderColor: TABLE_ART.plateEdge },
  chipOn: { backgroundColor: TABLE_ART.points.ready[0], borderColor: TABLE_ART.points.ready[1] },
  balloon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1.5 },
  tail: { position: 'absolute', borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 5, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  key: { borderRadius: 11, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: TABLE_ART.buttonEdge },
  keyTall: { gap: 7, paddingHorizontal: 2 },
  keyLow: { flexDirection: 'row', gap: 4, paddingHorizontal: 3 },
  keyGold: { borderColor: TABLE_ART.goldEdge },
  keyOff: { opacity: 0.55 },
  keyText: { fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  field: { position: 'absolute', left: -3, top: -3 },
});
