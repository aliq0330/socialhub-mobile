import { Children, Fragment, createContext, isValidElement, useContext, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Text } from './Text';

interface StatCellProps {
  value: string;
  label: string;
  onPress?: () => void;
}

const InStrip = createContext(false);

/** A number over a caption in its own tile (friends, communities, XP); put the tiles in a row with an 8 pt gap, or several in one `StatStrip`. */
export function StatCell({ value, label, onPress }: StatCellProps) {
  const { colors, radius } = useTheme();
  const strip = useContext(InStrip);
  const align = strip ? ('center' as const) : undefined;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${value} ${label}`}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        { flex: 1, minWidth: 0, paddingVertical: strip ? 6 : 12, paddingHorizontal: strip ? 6 : 10, opacity: pressed ? 0.7 : 1 },
        strip ? null : { borderRadius: radius.lg, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge },
      ]}
    >
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 21, lineHeight: 27, letterSpacing: -1, fontVariant: ['tabular-nums'], textAlign: align }}>
        {value}
      </Text>
      <Text variant="caption" tone="secondary" numberOfLines={label.includes(' ') ? 2 : 1} adjustsFontSizeToFit style={{ fontSize: 11, lineHeight: 15, textAlign: align }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Several `StatCell`s on one surface with a line between them (the profile pages). */
export function StatStrip({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  const cells = Children.toArray(children).filter(isValidElement);
  return (
    <InStrip.Provider value>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6, borderRadius: radius.xl, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge }}>
        {cells.map((cell, i) => (
          <Fragment key={cell.key ?? i}>
            {i ? <View style={{ width: 1, height: 28, backgroundColor: colors.borderStrong }} /> : null}
            {cell}
          </Fragment>
        ))}
      </View>
    </InStrip.Provider>
  );
}
