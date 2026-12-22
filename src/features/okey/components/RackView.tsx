import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import type { Rack } from '../engine/assist.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { RACK_COLS, RACK_SLOTS, moveTile, slotAt } from '../client/rackModel.ts';
import type { TileMetrics } from '../client/rackModel.ts';
import { RACK_ART } from './art.ts';
import { OkeyTile } from './OkeyTile.tsx';
import { useOkeySkin } from './skin.ts';

interface Props {
  rack: Rack;
  okey: Okey;
  metrics: TileMetrics;
  selected: TileId | null;
  /** Tiles to draw with a highlight (assistant: groups found). */
  marks?: Record<number, string>;
  /** Tiles that can be added to a meld on the table ("işlek"): drawn with a red bullseye. */
  islek?: ReadonlySet<number>;
  canThrow: boolean;
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  /** A tile was dragged up out of the rack: throw it. */
  onThrow: (id: TileId) => void;
  onBlocked: () => void;
}

/** The wooden tile holder: two rows of 15 slots. Tap lifts a tile, drag re-orders (drop on a slot swaps), drag up and out throws it. */
export function RackView({ rack, okey, metrics, selected, marks, islek, canThrow, onSelect, onRack, onThrow, onBlocked }: Props) {
  const { rack: skin } = useOkeySkin();
  const { tileW, tileH, gap, rackW, rackH } = metrics;
  const pos = (slot: number) => ({ x: gap + (slot % RACK_COLS) * (tileW + gap), y: gap + Math.floor(slot / RACK_COLS) * (tileH + gap) });
  return (
    <View style={{ width: rackW + 28, height: rackH + 12, alignItems: 'center' }}>
      <LinearGradient colors={[skin.woodTop, skin.woodMid, skin.woodBottom]} style={[styles.wood, { borderRadius: 10 }]} />
      <View style={[styles.cap, { left: 0, borderTopLeftRadius: 10, borderBottomLeftRadius: 10 }]} />
      <View style={[styles.cap, { right: 0, borderTopRightRadius: 10, borderBottomRightRadius: 10 }]} />
      <View style={{ position: 'absolute', left: 14, top: 4, width: rackW, height: rackH }}>
        {Array.from({ length: RACK_SLOTS }, (_, i) => (
          <View key={`w${i}`} style={[styles.well, { backgroundColor: skin.well, left: pos(i).x, top: pos(i).y, width: tileW, height: tileH }]} />
        ))}
        {rack.map((id, slot) => (id === null ? null : (
          <RackTile key={id} id={id} slot={slot} okey={okey} metrics={metrics} x={pos(slot).x} y={pos(slot).y} selected={selected === id} mark={marks?.[id] ?? null} islek={islek?.has(id) ?? false}
            canThrow={canThrow} onSelect={onSelect} rack={rack} onRack={onRack} onThrow={onThrow} onBlocked={onBlocked} />
        )))}
        {/* tapping an empty slot moves the selected tile there */}
        {rack.map((id, slot) => (id !== null || selected === null ? null : (
          <Pressable key={`e${slot}`} accessibilityRole="button" style={{ position: 'absolute', left: pos(slot).x, top: pos(slot).y, width: tileW, height: tileH }}
            onPress={() => { const from = rack.indexOf(selected); if (from >= 0) onRack(moveTile(rack, from, slot)); onSelect(null); }} />
        )))}
      </View>
    </View>
  );
}

interface TileProps {
  id: TileId; slot: number; okey: Okey; metrics: TileMetrics; x: number; y: number; selected: boolean; mark: string | null; islek: boolean; canThrow: boolean;
  rack: Rack; onSelect: (id: TileId | null) => void; onRack: (next: Rack) => void; onThrow: (id: TileId) => void; onBlocked: () => void;
}

function RackTile({ id, slot, okey, metrics, x, y, selected, mark, islek, canThrow, rack, onSelect, onRack, onThrow, onBlocked }: TileProps) {
  const { tileW, tileH, gap } = metrics;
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
      const cx = gap + (c.slot % RACK_COLS) * (m.tileW + m.gap) + m.tileW / 2 + last.current.x;
      const cy = gap + Math.floor(c.slot / RACK_COLS) * (m.tileH + m.gap) + m.tileH / 2 + last.current.y;
      if (cy < -m.tileH * 0.35) {
        drag.setValue({ x: 0, y: 0 });
        if (c.canThrow) c.onThrow(c.id); else c.onBlocked();
        return;
      }
      const to = slotAt(cx, cy, m.tileW + m.gap, m.tileH + m.gap, m.gap / 2, m.gap / 2);
      drag.setValue({ x: 0, y: 0 });
      if (to >= 0 && to !== c.slot) { c.onRack(moveTile(c.rack, c.slot, to)); c.onSelect(null); }
    },
  });
  const style = useMemo(() => ({ position: 'absolute' as const, left: x, top: y, width: tileW, height: tileH, zIndex: lifted ? 50 : selected ? 5 : 1, transform: [{ translateX: drag.x }, { translateY: drag.y }, { scale: lifted ? 1.08 : 1 }] }), [x, y, tileW, tileH, lifted, selected, drag]);
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style} accessibilityRole="button" accessible>
        <OkeyTile id={id} okey={okey} box={{ w: tileW, h: tileH }} selected={selected} glow={mark} islek={islek} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wood: { ...StyleSheet.absoluteFill },
  cap: { position: 'absolute', top: 0, bottom: 0, width: 12, backgroundColor: RACK_ART.cap, borderWidth: 1, borderColor: RACK_ART.capDark },
  well: { position: 'absolute', borderRadius: 4, backgroundColor: RACK_ART.well, opacity: 0.55 },
});
