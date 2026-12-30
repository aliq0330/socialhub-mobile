import { Pressable } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

interface ChipProps {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress?: () => void;
}

/** A 44 pt filter pill. Selected = lime, like every other chosen thing (`Segmented`, `Tabs`). */
export function Chip({ label, icon, selected, onPress }: ChipProps) {
  const { colors, radius } = useTheme();
  const fg = selected ? colors.onPrimary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        height: 44,
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text variant="bodyStrong" style={{ color: fg, fontSize: 13 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
