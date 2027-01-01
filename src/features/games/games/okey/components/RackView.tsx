import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import type { Rack } from '../engine/assist.ts';
import { isWild, type Okey, type TileId } from '../engine/tiles.ts';
import { moveTile, slotAt, slotSpot } from '../client/rackModel.ts';
import type { TileMetrics } from '../client/rackModel.ts';
import { OkeyTile, TileBack, type TileBox } from './OkeyTile.tsx';
import { RackBody } from './TableCloth.tsx';
import { useCarry, type Point } from './useCarry.ts';

/** What letting go of a tile over the table does: it is laid, thrown or given back (`middle`: where it comes to lie, from the rack's corner), or it goes home. */
export type Over = { middle: Point; put: () => void } | 'home';

interface Props {
  rack: Rack;
  okey: Okey;
  metrics: TileMetrics;
  selected: TileId | null;
  /** Tiles that can be added to a meld on the table ("işlek"): drawn with a red bullseye. */
  islek?: ReadonlySet<number>;
  /** The okey is turned over by a movement; without it the back is simply there. */
  moving?: boolean;
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  /** A tile was let go over the table; `middle` from the rack's corner. */
  over?: (id: TileId, middle: Point) => Over;
  /** The tile under the finger and its middle, from the rack's corner; null when it is let go. */
  onCarry?: (id: TileId, middle: Point | null) => void;
}

/** The rack: a closed body with two wells of 16 places. Tap lifts a tile, drag re-orders (drop on a place swaps), drag up and out throws, lays or gives it back. */
export function RackView({ rack, okey, metrics, selected, islek, moving = true, onSelect, onRack, over, onCarry }: Props) {
  const { tileW, tileH, rackW, rackH } = metrics;
  const pos = (slot: number) => slotSpot(metrics, slot);
  return (
    <View style={{ width: rackW, height: rackH }}>
      <RackBody m={metrics} />
      {rack.map((id, i) => (id !== null ? null : <View key={`w${i}`} style={[styles.place, { left: pos(i).x + 1, top: pos(i).y + 1, width: tileW - 2, height: tileH - 2 }]} />))}
      {rack.map((id, slot) => (id === null ? null : (
        <RackTile key={id} id={id} slot={slot} okey={okey} metrics={metrics} x={pos(slot).x} y={pos(slot).y} selected={selected === id} islek={islek?.has(id) ?? false}
          moving={moving} onSelect={onSelect} rack={rack} onRack={onRack} over={over} onCarry={onCarry} />
      )))}
      {/* tapping an empty place moves the selected tile there */}
      {rack.map((id, slot) => (id !== null || selected === null ? null : (
        <Pressable key={`e${slot}`} accessibilityRole="button" style={{ position: 'absolute', left: pos(slot).x, top: pos(slot).y, width: tileW, height: tileH }}
          onPress={() => { const from = rack.indexOf(selected); if (from >= 0) onRack(moveTile(rack, from, slot)); onSelect(null); }} />
      )))}
    </View>
  );
}

interface TileProps extends Pick<Props, 'rack' | 'okey' | 'metrics' | 'onSelect' | 'onRack' | 'over' | 'onCarry'> {
  id: TileId; slot: number; x: number; y: number; selected: boolean; islek: boolean; moving: boolean;
}

function RackTile({ id, slot, okey, metrics: m, x, y, selected, islek, moving, rack, onSelect, onRack, over, onCarry }: TileProps) {
  const { tileW, tileH } = m;
  const carry = useCarry({ x, y }, {
    onTap: () => onSelect(selected ? null : id),
    track: onCarry ? (by) => onCarry(id, by && { x: x + tileW / 2 + by.x, y: y + tileH / 2 + by.y }) : undefined,
    land: (by) => {
      const cx = x + tileW / 2 + by.x;
      const cy = y + tileH / 2 + by.y;
      if (cy < -tileH * 0.1) {
        const to = over?.(id, { x: cx, y: cy }) ?? 'home';
        return to === 'home' ? { to: 'home' } : { to: 'thrown', at: { x: to.middle.x - tileW / 2, y: to.middle.y - tileH / 2 }, put: to.put };
      }
      const to = slotAt(cx, cy, m.stepX, m.stepY, m.cap + 2, 0);
      if (to < 0 || to === slot) return { to: 'home' };
      return { to: 'place', at: slotSpot(m, to), put: () => { onRack(moveTile(rack, slot, to)); onSelect(null); } };
    },
  });
  const rise = selected && !carry.lifted ? Math.round(tileH * 0.2) : 0;
  const { x: px, y: py, held } = carry;
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: px.value }, { translateY: py.value - rise }, { scale: 1 + held.value * 0.08 }] }), [rise]);
  const box = { w: tileW, h: tileH };
  return (
    <GestureDetector gesture={carry.pan}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: tileW, height: tileH, zIndex: carry.lifted ? 50 : selected ? 5 : 1 }, place]} accessibilityRole="button" accessible>
        {isWild(id, okey) ? <TurningOkey id={id} okey={okey} box={box} selected={selected} moving={moving} /> : <OkeyTile id={id} okey={okey} box={box} selected={selected} islek={islek} />}
      </Animated.View>
    </GestureDetector>
  );
}

/** How long the okey lies face up when it comes to my rack, and how long it turns, ms. */
const SHOWN_MS = 1500;
const TURN_OVER_MS = 550;
/** The real okey on my rack: it shows its number for a moment and then turns its golden back, as at a real table. */
function TurningOkey({ id, okey, box, selected, moving }: { id: TileId; okey: Okey; box: TileBox; selected: boolean; moving: boolean }) {
  const u = useSharedValue(0);
  useEffect(() => { u.value = withDelay(SHOWN_MS, withTiming(1, { duration: moving ? TURN_OVER_MS : 0 })); }, [u, moving]);
  const lift = box.h * 0.2;
  const whole = useAnimatedStyle(() => { const s = Math.sin(Math.PI * u.value); return { transform: [{ translateY: -s * lift }, { scale: 1 + s * 0.16 }] }; });
  const front = useAnimatedStyle(() => { const c = Math.cos(Math.PI * u.value); return { opacity: c >= 0 ? 1 : 0, transform: [{ scaleX: Math.max(0.03, c) }] }; });
  const back = useAnimatedStyle(() => { const c = Math.cos(Math.PI * u.value); return { opacity: c < 0 ? 1 : 0, transform: [{ scaleX: Math.max(0.03, -c) }] }; });
  return (
    <Animated.View style={whole}>
      <Animated.View style={front}><OkeyTile id={id} okey={okey} box={box} selected={selected} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, back]}><TileBack box={box} gold selected={selected} /></Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.18)' },
});
