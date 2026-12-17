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

/** 34 high pill with a hairline border. Selected = inverse (text colour fill, background colour label). */
export function Chip({ label, icon, selected, onPress }: ChipProps) {
  const { colors } = useTheme();
  const fg = selected ? colors.background : colors.textSecondary;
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
        paddingHorizontal: 13,
        height: 34,
        borderRadius: 999,
        backgroundColor: selected ? colors.text : 'transparent',
        borderWidth: 1,
        borderColor: selected ? colors.text : colors.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      <Text variant="caption" style={{ color: fg, fontWeight: selected ? '600' : '500' }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
