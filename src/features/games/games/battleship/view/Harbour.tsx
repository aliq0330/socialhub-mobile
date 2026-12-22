import { useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { useT } from '@/core/i18n';

import { FLEET, SIZE, shipCells, type SeaView, type Ship } from '../engine/engine';

import type { SeaPaint } from '../skins';
import { Sea } from './Sea';
import { ShipArt } from './ShipArt';

const EMPTY: SeaView = { ready: false, ships: [], shots: [], sunk: [] };
const NONE = { cells: new Set<number>(), ships: new Set<number>() };

/** Keeps a ship inside the sea when it is turned or dropped over the edge. */
export function settle(id: number, row: number, col: number, vertical: boolean): Ship {
  const len = FLEET[id]!;
  const r = Math.min(vertical ? SIZE - len : SIZE - 1, Math.max(0, row));
  const c = Math.min(vertical ? SIZE - 1 : SIZE - len, Math.max(0, col));
  return { cell: r * SIZE + c, vertical };
}

/** Ships that lie across another one. */
export function crossing(ships: readonly Ship[]): ReadonlySet<number> {
  const at = new Map<number, number>();
  const bad = new Set<number>();
  ships.forEach((s, i) => {
    for (const c of shipCells(i, s) ?? []) {
      const j = at.get(c);
      if (j !== undefined) { bad.add(i); bad.add(j); }
      at.set(c, i);
    }
  });
  return bad;
}

function Mover({ id, ship, size, paint, bad, name, danger, onMove, onPick }: { id: number; ship: Ship; size: number; paint: SeaPaint; bad: boolean; name: string; danger: string; onMove: (s: Ship) => void; onPick: () => void }) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const live = useRef({ ship, onMove, onPick });
  live.current = { ship, onMove, onPick };
  const row = Math.floor(ship.cell / SIZE);
  const col = ship.cell % SIZE;
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 4,
    onActivate: () => { live.current.onPick(); setDrag({ x: 0, y: 0 }); },
    onUpdate: (e) => setDrag({ x: e.translationX, y: e.translationY }),
    onDeactivate: (e) => {
      const s = live.current.ship;
      live.current.onMove(settle(id, Math.floor(s.cell / SIZE) + Math.round(e.translationY / size), (s.cell % SIZE) + Math.round(e.translationX / size), s.vertical));
    },
    onFinalize: () => setDrag(null),
  });
  const turn = useTapGesture({
    runOnJS: true,
    onActivate: () => {
      const s = live.current.ship;
      live.current.onPick();
      live.current.onMove(settle(id, Math.floor(s.cell / SIZE), s.cell % SIZE, !s.vertical));
    },
  });
  const gesture = useExclusiveGestures(pan, turn);
  const len = FLEET[id]!;
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible accessibilityRole="button" accessibilityLabel={name}
        style={{ position: 'absolute', left: col * size + (drag?.x ?? 0), top: row * size + (drag?.y ?? 0), width: (ship.vertical ? 1 : len) * size, height: (ship.vertical ? len : 1) * size, zIndex: drag ? 9 : 1, transform: [{ scale: drag ? 1.08 : 1 }], opacity: drag ? 0.92 : 1 }}
      >
        <ShipArt id={id} length={len} cell={size} vertical={ship.vertical} paint={paint} tint={bad ? danger : drag ? paint.trim : null} />
      </View>
    </GestureDetector>
  );
}

/** Placing the fleet: drag a ship, tap it to turn it. */
export function Harbour({ side, paint, ships, letters, moving, danger, onChange, onFeel }: { side: number; paint: SeaPaint; ships: readonly Ship[]; letters: boolean; moving: boolean; danger: string; onChange: (ships: Ship[]) => void; onFeel: (dropped: boolean) => void }) {
  const t = useT();
  const bad = crossing(ships);
  const size = side / SIZE;
  return (
    <View style={{ width: side, height: side }}>
      <Sea side={side} paint={paint} sea={EMPTY} hidden={NONE} letters={letters} moving={moving} sweep={false} calm label={t('arcade.battleship.mySea')} />
      <GestureHandlerRootView style={{ position: 'absolute', left: 0, top: 0, width: side, height: side }}>
        {ships.map((s, i) => (
          <Mover
            key={i} id={i} ship={s} size={size} paint={paint} bad={bad.has(i)} danger={danger} name={t(`arcade.battleship.ship${i as 0 | 1 | 2 | 3 | 4}`)}
            onPick={() => onFeel(false)}
            onMove={(next) => { onFeel(true); onChange(ships.map((x, k) => (k === i ? next : x))); }}
          />
        ))}
      </GestureHandlerRootView>
    </View>
  );
}
