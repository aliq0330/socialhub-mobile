import type { ReactElement } from 'react';
import { FlatList } from 'react-native';

import { useTheme } from '@/core/theme';

interface HorizontalListProps<T> {
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T) => ReactElement;
}

/**
 * Edge-to-edge horizontal carousel inside a screen that has horizontal padding.
 * Negative margin lets cards scroll under the screen padding.
 */
export function HorizontalList<T>({ data, keyExtractor, renderItem }: HorizontalListProps<T>) {
  const { layout, spacing } = useTheme();
  return (
    <FlatList
      horizontal
      data={data}
      keyExtractor={keyExtractor}
      renderItem={({ item }) => renderItem(item)}
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -layout.screenPadding, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: layout.screenPadding, gap: spacing.md }}
    />
  );
}
