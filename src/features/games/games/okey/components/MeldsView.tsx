import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';

import { boardOf, type Board } from '../client/board.ts';
import type { GridPlan, Rect } from '../client/tableLayout.ts';
import type { TableMeld } from '../engine/melds.ts';
import type { OnTable } from '../engine/types.ts';
import { MELD_OWNER, TABLE_ART } from './art.ts';
import { Blink } from './Blink.tsx';
import { LaidTile } from './OkeyTile.tsx';

interface Props {
  melds: readonly OnTable[];
  grid: GridPlan;
  /** Where the selected tile fits: the meld and what it would become. The empty cell it would take glows green. */
  aims?: readonly { id: number; next: TableMeld }[];
}

const at = (r: Rect) => ({ position: 'absolute' as const, left: r.x, top: r.y, width: r.w, height: r.h });

/** The groups on the 101 cloth between two columns of the screen: column k is number k, one group a row (`client/meldGrid.ts`), each with a line in its owner's colour. */
export function MeldTiles({ board, from, to }: { board: Board; from: number; to: number }) {
  const here = <T extends { rect: Rect }>(list: readonly T[]): T[] => list.filter((x) => x.rect.x >= from && x.rect.x < to);
  return (
    <>
      {here(board.aims).map((a) => <View key={`a${a.id}`} style={[at(a.rect), styles.fit]} />)}
      {here(board.tiles).map((t) => <View key={t.id} style={at(t.rect)}><LaidTile face={t.face} w={t.rect.w - 0.8} h={t.rect.h - 1.6} /></View>)}
      {here(board.melds).map((m) => <View key={`l${m.id}`} style={[styles.line, { left: m.rect.x + 1, top: m.rect.y + m.rect.h - 2.4, width: m.rect.w - 3, backgroundColor: MELD_OWNER[m.owner] ?? MELD_OWNER[0] }]} />)}
    </>
  );
}

/** Where a chosen tile can be laid, over the flat and the 3D cloth: every group may be tapped (a wrong try costs 101 points), and the green cells where it fits. */
export function MeldTargets({ melds, grid, aims, onAdd }: Props & { onAdd: (meldId: number) => void }) {
  const board = useMemo(() => boardOf(melds, grid, aims), [melds, grid, aims]);
  const t = useT();
  const pairs = new Set(melds.filter((m) => m.meld.kind === 'pair').map((m) => m.id));
  return (
    <>
      {board.melds.map((m) => (pairs.has(m.id) ? null : <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={t('okey.action.addTiles')} onPress={() => onAdd(m.id)} style={at(m.rect)} />))}
      {board.aims.map((a) => <Pressable key={`a${a.id}`} accessibilityRole="button" accessibilityLabel={t('okey.action.addTiles')} onPress={() => onAdd(a.id)} hitSlop={6} style={at(a.rect)}><Blink radius={3} /></Pressable>)}
    </>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', height: 2, borderRadius: 1 },
  fit: { borderRadius: 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: TABLE_ART.fit, backgroundColor: TABLE_ART.fitFill },
});
