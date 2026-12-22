import { memo, type ReactNode } from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Text } from '@/shared/components';

import { FLEET, SIZE, type SeaView, type Ship } from '../engine/engine';

import type { SeaPaint } from '../skins';
import { FIRE } from './art';
import { ShipArt } from './ShipArt';
import { Mark } from './Shots';
import { Water } from './Water';

const grid = Array.from({ length: SIZE - 1 }, (_, i) => `M${i + 1} 0V${SIZE}M0 ${i + 1}H${SIZE}`).join('');
export const cellName = (cell: number): string => `${'ABCDEFGHIJ'[Math.floor(cell / SIZE)]}${(cell % SIZE) + 1}`;

/** One 10 x 10 sea: water, ships that may be seen, marks, and whatever flies over it (`children`). A tap reports the cell. */
export const Sea = memo(function Sea({ side, paint, sea, hidden, radar, aims, letters, moving, sweep, calm, onCell, label, children }: {
  side: number;
  paint: SeaPaint;
  sea: SeaView;
  /** Cells whose shot is still in the air, and ships sunk by it: not shown yet. */
  hidden: { cells: ReadonlySet<number>; ships: ReadonlySet<number> };
  radar?: Record<string, number>;
  aims?: readonly { cell: number; strong: boolean }[];
  letters: boolean;
  moving: boolean;
  sweep: boolean;
  calm: boolean;
  onCell?: (cell: number) => void;
  label: string;
  children?: ReactNode;
}) {
  const size = side / SIZE;
  const press = (e: GestureResponderEvent) => {
    // The browser reports a click by offset, phones by location; both are measured from this view's corner.
    const n = e.nativeEvent as unknown as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number };
    const x = n.locationX ?? n.offsetX ?? -1;
    const y = n.locationY ?? n.offsetY ?? -1;
    const c = Math.floor(x / size);
    const r = Math.floor(y / size);
    if (c >= 0 && c < SIZE && r >= 0 && r < SIZE) onCell?.(r * SIZE + c);
  };
  const place = (s: Ship, i: number) => ({ position: 'absolute' as const, left: (s.cell % SIZE) * size, top: Math.floor(s.cell / SIZE) * size, zIndex: sea.sunk.includes(i) ? 0 : 1 });
  const small = side < 200;
  return (
    <View style={{ width: side, height: side, borderRadius: small ? 8 : 12, overflow: 'hidden' }}>
      <Water side={side} paint={paint} moving={moving} sweep={sweep} />
      <Svg width={side} height={side} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute' }} pointerEvents="none">
        <Path d={grid} stroke={paint.grid} strokeWidth={0.025} opacity={0.5} />
      </Svg>
      <View style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        {sea.ships.map((s, i) => (s && !hidden.ships.has(i) ? <View key={i} style={place(s, i)}><ShipArt id={i} length={FLEET[i]!} cell={size} vertical={s.vertical} paint={paint} wreck={sea.sunk.includes(i)} /></View> : null))}
        {sea.shots.map((s) => (hidden.cells.has(s.cell) ? null : <Mark key={s.cell} cell={s.cell} size={size} hit={s.hit} calm={calm || small} />))}
        {Object.entries(radar ?? {}).map(([c, n]) => (
          <View key={c} style={{ position: 'absolute', left: ((Number(c) % SIZE) - 1) * size, top: (Math.floor(Number(c) / SIZE) - 1) * size, width: size * 3, height: size * 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: paint.trim, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ minWidth: size * 0.8, height: size * 0.8, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundColor: paint.trim }}><Text variant="captionStrong" style={{ color: '#1A1206' }}>{n}</Text></View>
          </View>
        ))}
      </View>
      {letters && !small ? (
        <View style={{ position: 'absolute', left: 0, top: 0, width: side, height: side }} pointerEvents="none">
          {Array.from({ length: SIZE }, (_, i) => (
            <View key={i}>
              <Text variant="caption" style={{ position: 'absolute', left: 3, top: i * size + 1, fontSize: 9, lineHeight: 12, color: paint.label, opacity: 0.85 }}>{'ABCDEFGHIJ'[i]}</Text>
              {i > 0 ? <Text variant="caption" style={{ position: 'absolute', left: (i + 1) * size - 13, top: 1, width: 12, textAlign: 'right', fontSize: 9, lineHeight: 12, color: paint.label, opacity: 0.85 }}>{i + 1}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {(aims ?? []).length > 0 ? (
        <Svg width={side} height={side} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute' }} pointerEvents="none">
          {(aims ?? []).map(({ cell, strong }) => (
            <G key={cell} transform={`translate(${cell % SIZE} ${Math.floor(cell / SIZE)})`} stroke={strong ? FIRE.hot : paint.crest} strokeWidth={0.09} fill="none">
              <Rect x={0.04} y={0.04} width={0.92} height={0.92} rx={0.14} fill={FIRE.hot} fillOpacity={strong ? 0.22 : 0.12} strokeWidth={0.05} />
              {strong ? <><Circle cx={0.5} cy={0.5} r={0.26} /><Path d="M0.5 0.06V0.34M0.5 0.66V0.94M0.06 0.5H0.34M0.66 0.5H0.94" /></> : null}
            </G>
          ))}
        </Svg>
      ) : null}
      {children}
      <Pressable accessibilityRole={onCell ? 'button' : 'image'} accessibilityLabel={label} disabled={!onCell} onPress={press} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: small ? 8 : 12, borderWidth: small ? 1.5 : 2, borderColor: paint.grid, opacity: 0.8 }} />
    </View>
  );
});
