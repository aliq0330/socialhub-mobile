import { Pressable, StyleSheet, View } from 'react-native';

import type { OnTable } from '../engine/types.ts';
import type { Okey } from '../engine/tiles.ts';
import { GRID_COLS, GRID_ROWS, PAIR_LANES, placeMelds, placePairs } from '../client/meldGrid.ts';
import type { TableLayout } from '../client/tableLayout.ts';
import { MELD_OWNER } from './art.ts';
import { OkeyTile } from './OkeyTile.tsx';

interface Props {
  melds: readonly OnTable[];
  okey: Okey;
  layout: TableLayout;
  /** felt: sets and runs on the 13 x 13 grid of both halves; pairs: the strip of three lanes of pairs. */
  mode?: 'felt' | 'pairs';
  /** Melds that may take the selected tile (they glow and are tappable). */
  targets?: readonly number[];
  onAdd: (meldId: number) => void;
}

/**
 * The melds laid on the felt. Every half of the felt is 13 columns x 13 rows and column k is tile number k: a run starts under its first number,
 * each meld takes its own row (`client/meldGrid.ts`). A tile fills one cell. The pairs strip has three lanes of 13 rows, one pair per row.
 */
export function MeldsView({ melds, okey, layout, mode = 'felt', targets, onAdd }: Props) {
  const aimed = new Set(targets ?? []);
  const byId = new Map(melds.map((m) => [m.id, m] as const));
  if (mode === 'pairs') {
    const { cellW, cellH, pad, laneX } = layout.pairGrid;
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {placePairs(melds).map((p) => {
          const m = byId.get(p.id);
          if (!m) return null;
          return (
            <View key={p.id} style={[styles.row, { left: (laneX[Math.min(p.lane, PAIR_LANES - 1)] ?? pad), top: pad + p.row * cellH, height: cellH, borderBottomColor: MELD_OWNER[m.owner] ?? MELD_OWNER[0] }]}>
              {m.meld.tiles.map((s) => (<OkeyTile key={s.id} id={s.id} okey={okey} box={{ w: cellW - 1, h: cellH - 1 }} stands={s.wild ? { color: s.color, value: s.value } : null} />))}
            </View>
          );
        })}
      </View>
    );
  }
  const { cellW, cellH, pad, laneX } = layout.grid;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {Array.from({ length: 2 }, (_, lane) => Array.from({ length: GRID_ROWS }, (_, row) => (
        <View key={`g${lane}-${row}`} style={[styles.guide, { left: laneX[lane] as number, top: pad + row * cellH, width: cellW * GRID_COLS, height: cellH }]} pointerEvents="none" />
      )))}
      {placeMelds(melds).map((p) => {
        const m = byId.get(p.id);
        if (!m) return null;
        const hit = aimed.has(p.id);
        return (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            disabled={!hit}
            onPress={() => onAdd(p.id)}
            style={[styles.row, { left: (laneX[p.lane] as number) + (p.col - 1) * cellW, top: pad + p.row * cellH, height: cellH, borderBottomColor: MELD_OWNER[m.owner] ?? MELD_OWNER[0] }, hit && styles.hit]}
          >
            {m.meld.tiles.map((s) => (<OkeyTile key={s.id} id={s.id} okey={okey} box={{ w: cellW - 1, h: cellH - 1 }} stands={s.wild ? { color: s.color, value: s.value } : null} />))}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', flexDirection: 'row', borderBottomWidth: 2, borderRadius: 2 },
  guide: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(214,190,140,0.14)', borderRadius: 2 },
  hit: { backgroundColor: 'rgba(255,213,74,0.35)', borderRadius: 3 },
});
