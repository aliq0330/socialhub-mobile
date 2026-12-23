import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useLanguage } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Chip, Icon } from '@/shared/components';

import { ARTS, FINISHES, finishesIn, groupsFor, naturalColor, PALETTE, reclad, type FinishGroup, type Purpose } from '../../engine/finishes';
import type { Finish } from '../../engine/types';
import { finishName, groupName } from '../../names';
import { Thumb } from '../Thumb';
import { Tile, TileRow } from './ui';

const createStyles = (t: Theme) => ({
  wrap: { gap: 10 },
  chips: { gap: 6, paddingHorizontal: 14 },
  colors: { gap: 8, paddingHorizontal: 14, paddingVertical: 4 },
  dot: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: t.colors.borderStrong, alignItems: 'center' as const, justifyContent: 'center' as const },
  dotOn: { borderWidth: 3, borderColor: t.colors.primary },
});

/** A surface and a colour laid over it: the same picker for walls, floors, roofs and furniture. */
export function FinishPicker({ purpose, value, onChange, art }: { purpose: Purpose; value: Finish; onChange: (f: Finish) => void; art?: boolean }) {
  useLanguage();
  const styles = useStyles(createStyles);
  const groups = groupsFor(purpose);
  const own = FINISHES[value.s]?.group;
  const [group, setGroup] = useState<FinishGroup>(own && groups.includes(own) ? own : groups[0]!);
  const shown = groups.includes(group) ? group : groups[0]!;
  const keys = useMemo(() => (art ? [...ARTS] : finishesIn(shown)), [art, shown]);
  return (
    <View style={styles.wrap}>
      {art ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {groups.map((g) => (
            <Chip key={g} label={groupName(g)} selected={g === shown} onPress={() => setGroup(g)} />
          ))}
        </ScrollView>
      )}
      <TileRow>
        {keys.map((s) => (
          <Tile key={s} label={finishName(s)} on={s === value.s} onPress={() => onChange(reclad(value, s))}>
            <Thumb id={`s-${s}`} size={76} />
          </Tile>
        ))}
      </TileRow>
      <Swatches value={value.c} own={naturalColor(value.s)} onChange={(c) => onChange({ s: value.s, c })} />
    </View>
  );
}

export function Swatches({ value, own, onChange }: { value: string; own: string; onChange: (c: string) => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
      {[...new Set([own, ...PALETTE])].map((c) => (
        <Pressable key={c} accessibilityRole="button" accessibilityLabel={c} accessibilityState={{ selected: c === value }} onPress={() => onChange(c)} style={[styles.dot, { backgroundColor: c }, c === value && styles.dotOn]}>
          {c === value ? <Icon name="check" size={16} color={dark(c) ? colors.onPhoto : colors.photoStage} /> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}
/** The tick has to be seen on the swatch's own colour, not on the theme's. */
const dark = (c: string): boolean => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 < 140;
