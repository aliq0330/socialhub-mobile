import { Pressable, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { Rack } from '../engine/assist.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { moveTile } from '../client/rackModel.ts';
import type { Rect } from '../render3d/scene.ts';
import { OkeyTile } from './OkeyTile.tsx';
import { useCarry, type Point } from './useCarry.ts';

interface Props {
  /** Screen rectangles of the 30 slots of the 3D rack (from the scene). */
  slots: Rect[];
  rackBox: Rect;
  rack: Rack;
  okey: Okey;
  selected: TileId | null;
  islek?: ReadonlySet<number>;
  canThrow: boolean;
  /** The middle of the place where a thrown tile comes to lie, on the screen. */
  throwAt: Point;
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  onThrow: (id: TileId) => void;
  onBlocked: () => void;
  /** A tile is being dragged: the 3D rack leaves its place empty while the finger carries a flat copy. */
  onDrag: (id: TileId) => void;
  /** The copy lies in its place: the 3D tile takes over. */
  onDrop: (id: TileId) => void;
}

/** The slot whose centre is nearest to a point inside (or just around) the rack; -1 when the point is far from it. */
function nearestSlot(slots: Rect[], box: Rect, x: number, y: number): number {
  if (x < box.x - 20 || x > box.x + box.w + 20 || y < box.y - 10 || y > box.y + box.h + 30) return -1;
  let best = -1;
  let dist = Infinity;
  slots.forEach((r, i) => {
    const d = Math.hypot(r.x + r.w / 2 - x, (r.y + r.h / 2 - y) * 1.2);
    if (d < dist) { dist = d; best = i; }
  });
  return best;
}

/**
 * Touch layer over the 3D rack, same gestures as the 2D rack (`RackView`): tap lifts a tile, drag re-orders (drop on a slot swaps),
 * drag up and out throws it; tapping an empty slot moves the lifted tile there. Invisible except for the tile under the finger.
 */
export function Rack3DTouch({ slots, rackBox, rack, okey, selected, islek, canThrow, throwAt, onSelect, onRack, onThrow, onBlocked, onDrag, onDrop }: Props) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
      {rack.map((id, slot) => {
        const r = slots[slot];
        if (id === null || !r) return null;
        return (
          <TouchTile key={id} id={id} slot={slot} rect={r} slots={slots} rackBox={rackBox} rack={rack} okey={okey} selected={selected === id} islek={islek?.has(id) ?? false}
            canThrow={canThrow} throwAt={throwAt} onSelect={onSelect} onRack={onRack} onThrow={onThrow} onBlocked={onBlocked} onDrag={onDrag} onDrop={onDrop} />
        );
      })}
      {rack.map((id, slot) => {
        const r = slots[slot];
        if (id !== null || selected === null || !r) return null;
        return (
          <Pressable key={`e${slot}`} accessibilityRole="button" style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h }}
            onPress={() => { const from = rack.indexOf(selected); if (from >= 0) onRack(moveTile(rack, from, slot)); onSelect(null); }} />
        );
      })}
    </View>
  );
}

interface TileProps {
  id: TileId; slot: number; rect: Rect; slots: Rect[]; rackBox: Rect; rack: Rack; okey: Okey; selected: boolean; islek: boolean; canThrow: boolean; throwAt: Point;
  onSelect: (id: TileId | null) => void; onRack: (next: Rack) => void; onThrow: (id: TileId) => void; onBlocked: () => void; onDrag: (id: TileId) => void; onDrop: (id: TileId) => void;
}

function TouchTile({ id, slot, rect, slots, rackBox, rack, okey, selected, islek, canThrow, throwAt, onSelect, onRack, onThrow, onBlocked, onDrag, onDrop }: TileProps) {
  const carry = useCarry({ x: rect.x, y: rect.y }, {
    onTap: () => onSelect(selected ? null : id),
    onLift: () => onDrag(id),
    onLand: () => onDrop(id),
    land: (by) => {
      const cx = rect.x + rect.w / 2 + by.x;
      const cy = rect.y + rect.h / 2 + by.y;
      if (cy < rackBox.y - rect.h * 0.35) {
        if (canThrow) return { to: 'thrown', at: { x: throwAt.x - rect.w / 2, y: throwAt.y - rect.h / 2 }, put: () => onThrow(id) };
        onBlocked();
        return { to: 'home' };
      }
      const to = nearestSlot(slots, rackBox, cx, cy);
      const there = slots[to];
      if (!there || to === slot) return { to: 'home' };
      return { to: 'place', at: { x: there.x, y: there.y }, put: () => { onRack(moveTile(rack, slot, to)); onSelect(null); } };
    },
  });
  const { x: px, y: py, held } = carry;
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: px.value }, { translateY: py.value - held.value * 6 }, { scale: 1 + held.value * 0.08 }] }));
  const w = Math.round(rect.w);
  const h = Math.round(w * 1.42);
  return (
    <GestureDetector gesture={carry.pan}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: rect.w, height: rect.h, zIndex: carry.lifted ? 50 : 1 }, place]} accessibilityRole="button" accessible>
        {carry.lifted ? <View style={{ position: 'absolute', left: (rect.w - w) / 2, top: (rect.h - h) / 2 }} pointerEvents="none"><OkeyTile id={id} okey={okey} box={{ w, h }} islek={islek} /></View> : null}
      </Animated.View>
    </GestureDetector>
  );
}
