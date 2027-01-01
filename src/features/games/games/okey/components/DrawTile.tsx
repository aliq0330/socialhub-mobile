import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { Rect } from '../client/tableLayout.ts';
import type { Okey, TileId } from '../engine/tiles.ts';
import { OkeyTile, TileBack } from './OkeyTile.tsx';
import { useCarry, type Point } from './useCarry.ts';

interface Props {
  rect: Rect;
  /** Size of a tile on my rack, which it has while it is carried. */
  size: { tileW: number; tileH: number };
  /** null: face down, from the pile. */
  tile: TileId | null;
  okey: Okey;
  label: string;
  onTap: () => void;
  /** Its middle on the table when it is let go; null = it goes back to where it lay. */
  land: (middle: Point) => { at: Point; put: () => void } | null;
  onLift?: (lifted: boolean) => void;
}

/** A tile I may draw: a tap takes it, or a finger carries it to the place on the rack where it shall stand. Until it is lifted the table shows it, this is only the handle. */
export function DrawTile({ rect, size, tile, okey, label, onTap, land, onLift }: Props) {
  const { tileW, tileH } = size;
  const home = { x: rect.x + rect.w / 2 - tileW / 2, y: rect.y + rect.h / 2 - tileH / 2 };
  const { pan, x, y, held, lifted } = useCarry(home, {
    onTap,
    land: (by) => {
      const to = land({ x: home.x + tileW / 2 + by.x, y: home.y + tileH / 2 + by.y });
      return to ? { to: 'thrown', ...to } : { to: 'home' };
    },
  });
  useEffect(() => { onLift?.(lifted); return () => onLift?.(false); }, [lifted, onLift]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 1 + held.value * 0.08 }] }));
  return (
    <>
      <GestureDetector gesture={pan}>
        <View accessible accessibilityRole="button" accessibilityLabel={label} onAccessibilityTap={onTap} style={{ position: 'absolute', left: rect.x - 5, top: rect.y - 5, width: rect.w + 10, height: rect.h + 10 }} />
      </GestureDetector>
      {lifted ? <Animated.View pointerEvents="none" style={[styles.tile, { width: tileW, height: tileH }, place]}>{tile === null ? <TileBack box={{ w: tileW, h: tileH }} /> : <OkeyTile id={tile} okey={okey} box={{ w: tileW, h: tileH }} />}</Animated.View> : null}
    </>
  );
}
const styles = StyleSheet.create({ tile: { position: 'absolute', left: 0, top: 0 } });
