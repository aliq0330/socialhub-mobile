import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { Rack } from '../engine/assist.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { RACK_SLOTS, moveTile, slotAt, slotSpot } from '../client/rackModel.ts';
import type { TileMetrics } from '../client/rackModel.ts';
import { RACK_ART } from './art.ts';
import { OkeyTile } from './OkeyTile.tsx';
import { RackWood } from './TableCloth.tsx';
import { useCarry, type Point } from './useCarry.ts';

interface Props {
  rack: Rack;
  okey: Okey;
  metrics: TileMetrics;
  selected: TileId | null;
  /** How far the wood goes on below the rack, to the edge of the screen. */
  below?: number;
  /** Tiles that can be added to a meld on the table ("işlek"): drawn with a red bullseye. */
  islek?: ReadonlySet<number>;
  canThrow: boolean;
  /** Where a thrown tile comes to lie, from the rack's corner: it waits there for the server's answer. */
  throwAt: Point;
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  /** A tile was dragged up out of the rack: throw it. */
  onThrow: (id: TileId) => void;
  /** What letting go of a tile over the table does besides throwing it: it is laid somewhere (`middle`: where it comes to lie, from the rack's corner), or goes home. null = it is thrown. */
  over?: (id: TileId, middle: Point) => { middle: Point; put: () => void } | 'home' | null;
  /** The tile under the finger and its middle, from the rack's corner; null when it is let go. */
  onCarry?: (id: TileId, middle: Point | null) => void;
  onBlocked: () => void;
}

/** The rack: two shelves of dark oak with 15 places each, brass lips and caps. Tap lifts a tile, drag re-orders (drop on a place swaps), drag up and out throws it. */
export function RackView({ rack, okey, metrics, selected, below = 0, islek, canThrow, throwAt, onSelect, onRack, onThrow, over, onCarry, onBlocked }: Props) {
  const { tileW, tileH, stepY, cap, lip, rackW, rackH } = metrics;
  const pos = (slot: number) => slotSpot(metrics, slot);
  const shelf = stepY - lip;
  return (
    <View style={{ width: rackW, height: rackH }}>
      <RackWood rect={{ x: cap / 2, y: 0, w: rackW - cap, h: rackH + below }} />
      {[0, 1].map((row) => (
        <View key={row}>
          <LinearGradient colors={[...RACK_ART.shelf]} locations={[0, 0.4, 0.8, 1]} style={{ position: 'absolute', left: cap / 2, top: row * stepY, width: rackW - cap, height: shelf }} />
          <LinearGradient colors={[...RACK_ART.brass]} style={{ position: 'absolute', left: cap / 2, top: row * stepY + shelf, width: rackW - cap, height: lip }} />
        </View>
      ))}
      {Array.from({ length: RACK_SLOTS }, (_, i) => <View key={`w${i}`} style={[styles.place, { left: pos(i).x + 1, top: pos(i).y + 1, width: tileW - 2, height: tileH }]} />)}
      {[0, rackW - cap].map((left) => <LinearGradient key={left} colors={[...RACK_ART.cap]} locations={[0, 0.4, 0.7, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.cap, { left, width: cap, height: rackH + below + 4 }]} />)}
      {rack.map((id, slot) => (id === null ? null : (
        <RackTile key={id} id={id} slot={slot} okey={okey} metrics={metrics} x={pos(slot).x} y={pos(slot).y} selected={selected === id} islek={islek?.has(id) ?? false}
          canThrow={canThrow} throwAt={throwAt} onSelect={onSelect} rack={rack} onRack={onRack} onThrow={onThrow} over={over} onCarry={onCarry} onBlocked={onBlocked} />
      )))}
      {/* tapping an empty place moves the selected tile there */}
      {rack.map((id, slot) => (id !== null || selected === null ? null : (
        <Pressable key={`e${slot}`} accessibilityRole="button" style={{ position: 'absolute', left: pos(slot).x, top: pos(slot).y, width: tileW, height: tileH }}
          onPress={() => { const from = rack.indexOf(selected); if (from >= 0) onRack(moveTile(rack, from, slot)); onSelect(null); }} />
      )))}
    </View>
  );
}

interface TileProps {
  id: TileId; slot: number; okey: Okey; metrics: TileMetrics; x: number; y: number; selected: boolean; islek: boolean; canThrow: boolean; throwAt: Point;
  rack: Rack; onSelect: (id: TileId | null) => void; onRack: (next: Rack) => void; onThrow: (id: TileId) => void; over: Props['over']; onCarry: Props['onCarry']; onBlocked: () => void;
}

function RackTile({ id, slot, okey, metrics: m, x, y, selected, islek, canThrow, throwAt, rack, onSelect, onRack, onThrow, over, onCarry, onBlocked }: TileProps) {
  const { tileW, tileH } = m;
  const carry = useCarry({ x, y }, {
    onTap: () => onSelect(selected ? null : id),
    track: onCarry ? (by) => onCarry(id, by && { x: x + tileW / 2 + by.x, y: y + tileH / 2 + by.y }) : undefined,
    land: (by) => {
      const cx = x + tileW / 2 + by.x;
      const cy = y + tileH / 2 + by.y;
      if (cy < -tileH * 0.35) {
        const to = canThrow ? over?.(id, { x: cx, y: cy }) : null;
        if (to === 'home') return { to: 'home' };
        if (to) return { to: 'thrown', at: { x: to.middle.x - tileW / 2, y: to.middle.y - tileH / 2 }, put: to.put };
        if (canThrow) return { to: 'thrown', at: throwAt, put: () => onThrow(id) };
        onBlocked();
        return { to: 'home' };
      }
      const to = slotAt(cx, cy, m.stepX, m.stepY, m.cap + 2, 0);
      if (to < 0 || to === slot) return { to: 'home' };
      return { to: 'place', at: slotSpot(m, to), put: () => { onRack(moveTile(rack, slot, to)); onSelect(null); } };
    },
  });
  const rise = selected && !carry.lifted ? Math.round(tileH * 0.2) : 0;
  const { x: px, y: py, held } = carry;
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: px.value }, { translateY: py.value - rise }, { scale: 1 + held.value * 0.08 }] }), [rise]);
  return (
    <GestureDetector gesture={carry.pan}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: tileW, height: tileH, zIndex: carry.lifted ? 50 : selected ? 5 : 1 }, place]} accessibilityRole="button" accessible>
        <OkeyTile id={id} okey={okey} box={{ w: tileW, h: tileH }} selected={selected} islek={islek} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  cap: { position: 'absolute', top: -4, borderRadius: 5 },
  place: { position: 'absolute', borderRadius: 6, backgroundColor: RACK_ART.place },
});
