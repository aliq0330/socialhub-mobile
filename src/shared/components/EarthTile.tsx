import type { ReactNode } from 'react';
import { Pressable, View, type DimensionValue } from 'react-native';

import { useTheme } from '@/core/theme';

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

/** Venue / category tile: a flat earth tone, a glyph top-left, the name and one line bottom-left, cream text on every tone. */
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
        borderRadius: 20,
        backgroundColor: color,
        padding: 14,
        justifyContent: 'space-between',
        overflow: 'hidden',
        opacity: pressed ? 0.88 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Icon name={icon} size={22} color={colors.onAccent} />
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
