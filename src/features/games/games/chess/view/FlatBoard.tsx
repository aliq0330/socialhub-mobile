import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { withAlpha } from '@/core/theme';
import { Text } from '@/shared/components';

import { squareName, type Side } from '../engine/board';

import { PieceArt } from './PieceArt';
import { menOf, playMen, sameBoard, type Man, type Played } from './men';

const COLORS: Readonly<Record<string, readonly [string, string]>> = { marble: ['#E9E6DD', '#6F7F86'], wood: ['#EBCFA3', '#A8693F'], green: ['#EEEED2', '#6E9455'] };

const Piece = memo(function Piece({ piece, x, y, size, ms, gone, high }: { piece: string; x: number; y: number; size: number; ms: number; gone: boolean; high: boolean }) {
  const px = useSharedValue(x);
  const py = useSharedValue(y);
  const seen = useSharedValue(1);
  useEffect(() => {
    const how = { duration: ms, easing: Easing.inOut(Easing.cubic) };
    px.value = withTiming(x, how);
    py.value = withTiming(y, how);
    seen.value = gone ? withDelay(ms * 0.7, withTiming(0, { duration: 160 })) : 1;
  }, [x, y, ms, gone, px, py, seen]);
  const style = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateX: px.value }, { translateY: py.value }, { scale: high ? 1.12 : 0.6 + seen.value * 0.4 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center', zIndex: high ? 2 : 1 }, style]}><PieceArt piece={piece} size={size * 0.88} /></Animated.View>;
});

/** The same match on a plain board, for eyes that want every piece from straight above. */
export function FlatBoard({ board, event, eventMs, side, theme, coords, chosen, aim, targets, last, check, onTap }: {
  board: readonly string[]; event: (Played & { key: string }) | null; eventMs: number; side: Side; theme: string; coords: boolean; chosen: number | null; aim: number | null;
  targets: readonly { to: number; takes: boolean }[]; last: readonly number[]; check: number | null; onTap: (sq: number) => void;
}) {
  const t = useT();
  const [box, setBox] = useState(0);
  const men = useRef<Man[]>(menOf(board));
  const done = useRef<string | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!event || done.current === event.key) return;
    done.current = event.key;
    playMen(men.current, event);
    redraw((n) => n + 1);
  }, [event]);
  useEffect(() => {
    if (event || sameBoard(men.current, board)) return;
    men.current = menOf(board);
    redraw((n) => n + 1);
  }, [board, event]);
  const size = Math.floor(box / 8);
  const [light, dark] = COLORS[theme] ?? COLORS.marble!;
  const xy = (sq: number) => ({ x: (side === 'w' ? sq & 7 : 7 - (sq & 7)) * size, y: (side === 'w' ? 7 - (sq >> 3) : sq >> 3) * size });
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10 }} onLayout={(e: LayoutChangeEvent) => setBox(Math.max(0, Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height) - 20))}>
      <View style={{ width: size * 8, height: size * 8, borderRadius: 6, overflow: 'hidden' }}>
        {size > 0 ? Array.from({ length: 64 }, (_, i) => {
          const pale = ((i >> 3) + (i & 7)) % 2 === 1;
          const { x, y } = xy(i);
          const mark = i === check ? '#FF3B2F' : i === aim || i === chosen ? '#57C7E8' : last.includes(i) ? '#E8B84A' : null;
          const goal = targets.find((m) => m.to === i);
          const piece = board[i]!;
          return (
            <Pressable
              key={i} onPress={() => onTap(i)} accessibilityRole="button"
              accessibilityLabel={piece === '.' ? squareName(i) : `${squareName(i)}, ${t(`arcade.chess.piece_${piece.toLowerCase() as 'p'}`)}`}
              style={{ position: 'absolute', left: x, top: y, width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: pale ? light : dark }}
            >
              {mark ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: withAlpha(mark, 0.55) }} /> : null}
              {goal ? <View style={goal.takes ? { width: size * 0.94, height: size * 0.94, borderRadius: size, borderWidth: size * 0.08, borderColor: '#FF6A4D' } : { width: size * 0.3, height: size * 0.3, borderRadius: size, backgroundColor: withAlpha('#17242B', 0.42) }} /> : null}
              {coords && x === 0 ? <Text style={{ position: 'absolute', left: 2, top: 0, fontSize: 9, lineHeight: 12, color: pale ? dark : light, fontWeight: '700' }}>{String((i >> 3) + 1)}</Text> : null}
              {coords && y === size * 7 ? <Text style={{ position: 'absolute', right: 2, bottom: 0, fontSize: 9, lineHeight: 12, color: pale ? dark : light, fontWeight: '700' }}>{squareName(i)[0]}</Text> : null}
            </Pressable>
          );
        }) : null}
        {size > 0 ? men.current.map((m) => {
          // A taken man fades out where it stood.
          const at = m.at >= 0 ? m.at : null;
          const p = at === null ? null : xy(at);
          return <Piece key={m.id} piece={m.piece} x={p?.x ?? -size * 2} y={p?.y ?? -size * 2} size={size} ms={at === null ? 1 : eventMs} gone={at === null} high={at !== null && at === chosen} />;
        }) : null}
      </View>
    </View>
  );
}
