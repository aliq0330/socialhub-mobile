import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import type { Rack } from '../engine/assist.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { RACK_SLOTS, moveTile, slotAt, slotSpot } from '../client/rackModel.ts';
import type { TileMetrics } from '../client/rackModel.ts';
import { RACK_ART } from './art.ts';
import { OkeyTile } from './OkeyTile.tsx';
import { RackWood } from './TableCloth.tsx';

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
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  /** A tile was dragged up out of the rack: throw it. */
  onThrow: (id: TileId) => void;
  onBlocked: () => void;
}

/** The rack: two shelves of dark oak with 15 places each, brass lips and caps. Tap lifts a tile, drag re-orders (drop on a place swaps), drag up and out throws it. */
export function RackView({ rack, okey, metrics, selected, below = 0, islek, canThrow, onSelect, onRack, onThrow, onBlocked }: Props) {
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
          canThrow={canThrow} onSelect={onSelect} rack={rack} onRack={onRack} onThrow={onThrow} onBlocked={onBlocked} />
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
  id: TileId; slot: number; okey: Okey; metrics: TileMetrics; x: number; y: number; selected: boolean; islek: boolean; canThrow: boolean;
  rack: Rack; onSelect: (id: TileId | null) => void; onRack: (next: Rack) => void; onThrow: (id: TileId) => void; onBlocked: () => void;
}

function RackTile({ id, slot, okey, metrics, x, y, selected, islek, canThrow, rack, onSelect, onRack, onThrow, onBlocked }: TileProps) {
  const { tileW, tileH } = metrics;
  const drag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [lifted, setLifted] = useState(false);
  const live = useRef({ rack, slot, id, selected, canThrow, onSelect, onRack, onThrow, onBlocked, metrics });
  live.current = { rack, slot, id, selected, canThrow, onSelect, onRack, onThrow, onBlocked, metrics };
  const moved = useRef(false);
  const last = useRef({ x: 0, y: 0 });
  useEffect(() => { drag.setValue({ x: 0, y: 0 }); }, [slot, drag]);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 3,
    onBegin: () => { moved.current = false; last.current = { x: 0, y: 0 }; },
    onUpdate: (e) => { moved.current = true; last.current = { x: e.translationX, y: e.translationY }; setLifted(true); drag.setValue({ x: e.translationX, y: e.translationY }); },
    onFinalize: () => {
      const c = live.current;
      setLifted(false);
      if (!moved.current) {
        c.onSelect(c.selected ? null : c.id);
        drag.setValue({ x: 0, y: 0 });
        return;
      }
      const m = c.metrics;
      const from = slotSpot(m, c.slot);
      const cx = from.x + m.tileW / 2 + last.current.x;
      const cy = from.y + m.tileH / 2 + last.current.y;
      if (cy < -m.tileH * 0.35) {
        drag.setValue({ x: 0, y: 0 });
        if (c.canThrow) c.onThrow(c.id); else c.onBlocked();
        return;
      }
      const to = slotAt(cx, cy, m.stepX, m.stepY, m.cap + 2, 0);
      drag.setValue({ x: 0, y: 0 });
      if (to >= 0 && to !== c.slot) { c.onRack(moveTile(c.rack, c.slot, to)); c.onSelect(null); }
    },
  });
  const style = useMemo(() => ({ position: 'absolute' as const, left: x, top: y, width: tileW, height: tileH, zIndex: lifted ? 50 : selected ? 5 : 1, transform: [{ translateX: drag.x }, { translateY: drag.y }, { translateY: selected && !lifted ? -Math.round(tileH * 0.2) : 0 }, { scale: lifted ? 1.08 : 1 }] }), [x, y, tileW, tileH, lifted, selected, drag]);
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style} accessibilityRole="button" accessible>
        <OkeyTile id={id} okey={okey} box={{ w: tileW, h: tileH }} selected={selected} islek={islek} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  cap: { position: 'absolute', top: -4, borderRadius: 5 },
  place: { position: 'absolute', borderRadius: 6, backgroundColor: RACK_ART.place },
});
