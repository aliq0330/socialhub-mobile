import { memo, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Chip, Text } from '@/shared/components';

import { CATEGORIES, PIECES, pieceKeys, type Category } from '../../engine/catalog';
import { categoryName, pieceName } from '../../names';
import { Thumb } from '../Thumb';
import { useLengths } from './lengths';

const createStyles = (t: Theme) => ({
  wrap: { flex: 1, gap: 10 },
  chips: { gap: 6, paddingHorizontal: 14 },
  grid: { paddingHorizontal: 10, paddingBottom: 14, gap: 8 },
  cell: { flex: 1, margin: 4, borderRadius: 20, paddingBottom: 8, gap: 1, overflow: 'hidden' as const, alignItems: 'center' as const, backgroundColor: t.colors.surface },
  pressed: { opacity: 0.6 },
  name: { fontSize: 12, lineHeight: 15, textAlign: 'center' as const, paddingHorizontal: 6, marginTop: 6 },
  size: { fontSize: 10, lineHeight: 13, color: t.colors.textMuted, fontVariant: ['tabular-nums' as const] },
  none: { textAlign: 'center' as const, padding: 24 },
});

const fold = (s: string): string => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

/** The furniture: a picture, a name and the real size of every piece. A tap puts it into the middle of the view. */
function CatalogueBase({ width, words, onPick }: { width: number; words: string; onPick: (k: string) => void }) {
  const t = useT();
  const language = useLanguage();
  const styles = useStyles(createStyles);
  const len = useLengths();
  const [cat, setCat] = useState<Category>('living');
  const keys = useMemo(() => {
    const w = fold(words.trim());
    return w ? Object.keys(PIECES).filter((k) => fold(`${pieceName(k)} ${categoryName(PIECES[k]!.cat)}`).includes(w)) : pieceKeys(cat);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the names follow the language
  }, [words, cat, language]);
  const columns = Math.max(3, Math.floor(width / 122));
  const side = Math.floor((width - 22) / columns) - 8;
  return (
    <View style={styles.wrap}>
      {words.trim() ? null : (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={categoryName(c)} selected={c === cat} onPress={() => setCat(c)} />
            ))}
          </ScrollView>
        </View>
      )}
      <FlatList
        key={columns}
        data={keys}
        numColumns={columns}
        keyExtractor={(k) => k}
        contentContainerStyle={styles.grid}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        ListEmptyComponent={<Text style={styles.none}>{t('homes.furnish.none')}</Text>}
        renderItem={({ item: k }) => {
          const p = PIECES[k]!;
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={pieceName(k)} onPress={() => onPick(k)} style={({ pressed }) => [styles.cell, { maxWidth: `${100 / columns}%` }, pressed && styles.pressed]}>
              <Thumb id={`p-${k}`} size={side} height={Math.round(side * 0.86)} />
              <Text variant="captionStrong" numberOfLines={1} style={styles.name}>
                {pieceName(k)}
              </Text>
              <Text style={styles.size} numberOfLines={1}>{len.size(p.max[0] - p.min[0], p.max[2] - p.min[2], p.max[1] - p.min[1])}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
export const Catalogue = memo(CatalogueBase);
