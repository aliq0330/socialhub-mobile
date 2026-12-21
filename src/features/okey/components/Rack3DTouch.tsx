import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import type { Rack } from '../engine/assist.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { moveTile } from '../client/rackModel.ts';
import type { Rect } from '../render3d/scene.ts';
import { OkeyTile } from './OkeyTile.tsx';

interface Props {
  /** Screen rectangles of the 30 slots of the 3D rack (from the scene). */
  slots: Rect[];
  rackBox: Rect;
  rack: Rack;
  okey: Okey;
  selected: TileId | null;
  islek?: ReadonlySet<number>;
  canThrow: boolean;
  onSelect: (id: TileId | null) => void;
  onRack: (next: Rack) => void;
  onThrow: (id: TileId) => void;
  onBlocked: () => void;
  /** A tile is being dragged (null when let go): the 3D rack leaves its place empty while the finger carries a flat copy. */
  onDrag: (id: TileId | null) => void;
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
export function Rack3DTouch({ slots, rackBox, rack, okey, selected, islek, canThrow, onSelect, onRack, onThrow, onBlocked, onDrag }: Props) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
      {rack.map((id, slot) => {
        const r = slots[slot];
        if (id === null || !r) return null;
        return (
          <TouchTile key={id} id={id} slot={slot} rect={r} slots={slots} rackBox={rackBox} rack={rack} okey={okey} selected={selected === id} islek={islek?.has(id) ?? false}
            canThrow={canThrow} onSelect={onSelect} onRack={onRack} onThrow={onThrow} onBlocked={onBlocked} onDrag={onDrag} />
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
  id: TileId; slot: number; rect: Rect; slots: Rect[]; rackBox: Rect; rack: Rack; okey: Okey; selected: boolean; islek: boolean; canThrow: boolean;
  onSelect: (id: TileId | null) => void; onRack: (next: Rack) => void; onThrow: (id: TileId) => void; onBlocked: () => void; onDrag: (id: TileId | null) => void;
}

function TouchTile({ id, slot, rect, slots, rackBox, rack, okey, selected, islek, canThrow, onSelect, onRack, onThrow, onBlocked, onDrag }: TileProps) {
  const drag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [lifted, setLifted] = useState(false);
  const live = useRef({ rack, slot, id, rect, slots, rackBox, selected, canThrow, onSelect, onRack, onThrow, onBlocked, onDrag });
  live.current = { rack, slot, id, rect, slots, rackBox, selected, canThrow, onSelect, onRack, onThrow, onBlocked, onDrag };
  const moved = useRef(false);
  const last = useRef({ x: 0, y: 0 });
  useEffect(() => { drag.setValue({ x: 0, y: 0 }); }, [slot, drag]);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 3,
    onBegin: () => { moved.current = false; last.current = { x: 0, y: 0 }; },
    onUpdate: (e) => {
      if (!moved.current) { moved.current = true; setLifted(true); live.current.onDrag(live.current.id); }
      last.current = { x: e.translationX, y: e.translationY };
      drag.setValue({ x: e.translationX, y: e.translationY });
    },
    onFinalize: () => {
      const c = live.current;
      setLifted(false);
      drag.setValue({ x: 0, y: 0 });
      if (!moved.current) { c.onSelect(c.selected ? null : c.id); return; }
      c.onDrag(null);
      const cx = c.rect.x + c.rect.w / 2 + last.current.x;
      const cy = c.rect.y + c.rect.h / 2 + last.current.y;
      if (cy < c.rackBox.y - c.rect.h * 0.35) {
        if (c.canThrow) c.onThrow(c.id); else c.onBlocked();
        return;
      }
      const to = nearestSlot(c.slots, c.rackBox, cx, cy);
      if (to >= 0 && to !== c.slot) { c.onRack(moveTile(c.rack, c.slot, to)); c.onSelect(null); }
    },
  });
  const w = Math.round(rect.w * 1.05);
  const h = Math.round(w * 1.42);
  const style = useMemo(() => ({ position: 'absolute' as const, left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: lifted ? 50 : 1, transform: [{ translateX: drag.x }, { translateY: drag.y }] }), [rect.x, rect.y, rect.w, rect.h, lifted, drag]);
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style} accessibilityRole="button" accessible>
        {lifted ? (
          <View style={{ position: 'absolute', left: (rect.w - w) / 2, top: (rect.h - h) / 2 - 6, transform: [{ scale: 1.08 }] }} pointerEvents="none">
            <OkeyTile id={id} okey={okey} box={{ w, h }} islek={islek} />
          </View>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}
