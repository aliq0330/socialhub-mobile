import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { OnTable } from '../engine/types.ts';
import type { Okey } from '../engine/tiles.ts';
import { MELD_OWNER } from './art.ts';
import { OkeyTile } from './OkeyTile.tsx';

interface Props {
  melds: readonly OnTable[];
  okey: Okey;
  me: number;
  w: number;
  h: number;
  /** Tile size inside melds. */
  box: { w: number; h: number };
  /** A tile is selected and may be added to a meld. */
  canAdd: boolean;
  onAdd: (meldId: number) => void;
}

/** The melds laid on the felt, one row per meld, each with the colour of the player who opened it. A selected tile can be added to a meld by tapping it. */
export function MeldsView({ melds, okey, w, h, box, canAdd, onAdd }: Props) {
  return (
    <ScrollView style={{ width: w, height: h }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
      {melds.map((m) => (
        <Pressable
          key={m.id}
          accessibilityRole="button"
          disabled={!canAdd || m.meld.kind === 'pair'}
          onPress={() => onAdd(m.id)}
          style={[styles.meld, { borderBottomColor: MELD_OWNER[m.owner] ?? MELD_OWNER[0], opacity: canAdd && m.meld.kind !== 'pair' ? 1 : 0.95 }, canAdd && m.meld.kind !== 'pair' && styles.addable]}
        >
          <View style={styles.row}>
            {m.meld.tiles.map((s) => (
              <OkeyTile key={s.id} id={s.id} okey={okey} box={box} stands={s.wild ? { color: s.color, value: s.value } : null} />
            ))}
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignContent: 'flex-start' },
  meld: { paddingBottom: 3, borderBottomWidth: 3, borderRadius: 3 },
  addable: { backgroundColor: 'rgba(255,213,74,0.14)' },
  row: { flexDirection: 'row', gap: 1 },
});
