import type { ReactNode } from 'react';
import { Pressable, View, type DimensionValue } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

interface EarthTileProps {
  /** One of `colors.accents`. */
  color: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  width?: DimensionValue;
  height: number;
  onPress?: () => void;
  /** Top-right element, e.g. a live-count Badge. */
  corner?: ReactNode;
}

/** Category tile: a flat tone, a glyph in a light square top-left, the name and one line bottom-left, white text on every tone. */
export function EarthTile({ color, icon, title, subtitle, width, height, onPress, corner }: EarthTileProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: 24,
        backgroundColor: color,
        padding: 14,
        justifyContent: 'space-between',
        overflow: 'hidden',
        opacity: pressed ? 0.88 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onAccent, 0.18) }}>
          <Icon name={icon} size={22} color={colors.onAccent} />
        </View>
        {corner}
      </View>
      <View>
        <Text variant="bodyStrong" numberOfLines={1} style={{ color: colors.onAccent }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" numberOfLines={2} style={{ color: colors.onAccent, opacity: 0.82, fontSize: 12, lineHeight: 16 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
