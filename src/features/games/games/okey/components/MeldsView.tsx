import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';

import { aroundAims, boardOf, type Aim, type Board, type Drop } from '../client/board.ts';
import type { GridPlan, Rect } from '../client/tableLayout.ts';
import { isWild, printedFace, type Okey, type TileId } from '../engine/tiles.ts';
import type { OnTable } from '../engine/types.ts';
import { MELD_OWNER, SIGN } from './art.ts';
import { Blink } from './Blink.tsx';
import { LaidTile } from './OkeyTile.tsx';

interface Props {
  melds: readonly OnTable[];
  grid: GridPlan;
  /** Where the tile in question fits (or every tile of mine, while none is chosen): the meld and what it would become. The cell it would take glows green. */
  aims?: readonly Aim[];
}

const at = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.w, height: r.h });

/** The groups on the 101 cloth between two columns of the screen: column k is number k, one group a row (`client/meldGrid.ts`), each with a line in its owner's colour. */
export function MeldTiles({ board, from, to, hidden }: { board: Board; from: number; to: number; hidden?: ReadonlySet<number> }) {
  const here = <T extends { rect: Rect }>(list: readonly T[]): T[] => list.filter((x) => x.rect.x >= from && x.rect.x < to);
  return (
    <>
      {here(board.aims).map((a) => <View key={`a${a.rect.x}:${a.rect.y}`} style={[at(a.rect), styles.fit]} />)}
      {here(board.tiles).map((t) => hidden?.has(t.id) ? null : <View key={t.id} style={at(t.rect)}><LaidTile face={t.face} okey={t.okey} w={t.rect.w - 0.8} h={t.rect.h - 1.6} /></View>)}
      {here(board.melds).map((m) => <View key={`l${m.id}`} style={[styles.line, { left: m.rect.x + 1, top: m.rect.y + m.rect.h - 2.4, width: m.rect.w - 3, backgroundColor: MELD_OWNER[m.owner] ?? MELD_OWNER[0] }]} />)}
    </>
  );
}

/** Where tiles can be laid, over the cloth. With a tile chosen (`any`) every group may be tapped (a wrong try costs 101 points on a strict table), and the green cells where it fits or takes an okey.
 * With a tile in the hand (`held`) the whole neighbourhood that counts is green, and the nearest place shows the tile as it would lie. */
export function MeldTargets({ melds, grid, aims, any, held, onAdd }: Props & { any: boolean; held: { tile: TileId; okey: Okey; over: Drop | null } | null; onAdd: (meldId: number, tile?: TileId) => void }) {
  const board = useMemo(() => boardOf(melds, grid, aims), [melds, grid, aims]);
  const t = useT();
  const over = held?.over?.fits ? held.over : null;
  return (
    <>
      {held ? <View style={StyleSheet.absoluteFill} pointerEvents="none">{aroundAims(board).map((r) => <View key={`w${r.x}:${r.y}`} style={[styles.wide, wider(r, 7)]} />)}</View> : null}
      {(any ? board.melds : []).map((m) => <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={t('okey.action.addTiles')} onPress={() => onAdd(m.id)} style={at(m.rect)} />)}
      {board.aims.map((a) => <Pressable key={`a${a.rect.x}:${a.rect.y}`} accessibilityRole="button" accessibilityLabel={t('okey.action.addTiles')} onPress={() => onAdd(a.id, a.tile)} hitSlop={6} style={at(a.rect)}><Blink radius={3} /></Pressable>)}
      {held && over ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.near, wider(over.around, 7)]} />
          <View style={[at(over.rect), { opacity: 0.8 }]}><LaidTile face={printedFace(held.tile)} okey={isWild(held.tile, held.okey)} w={over.rect.w - 0.8} h={over.rect.h - 1.6} /></View>
          <View style={[styles.over, wider(over.rect, 3)]} />
        </View>
      ) : null}
    </>
  );
}
const wider = (r: Rect, by: number) => at({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });

const styles = StyleSheet.create({
  line: { position: 'absolute', height: 2, borderRadius: 1 },
  over: { borderRadius: 5, borderWidth: 2.5, borderColor: SIGN.fit },
  wide: { borderRadius: 11, borderWidth: 1.5, borderStyle: 'dashed', borderColor: SIGN.fit, backgroundColor: SIGN.fitWide },
  near: { borderRadius: 11, borderWidth: 2, borderColor: SIGN.fit, backgroundColor: SIGN.fitWide },
  fit: { borderRadius: 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: SIGN.fit, backgroundColor: SIGN.fitFill },
});
