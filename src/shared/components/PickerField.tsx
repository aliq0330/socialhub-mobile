import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

interface PickerFieldProps {
  label: string;
  value: string;
  icon?: IconName;
  /** Show a chevron at the end (something opens). */
  chevron?: boolean;
  onPress: () => void;
  flex?: boolean;
}

/** A form field whose value is chosen in a sheet: looks exactly like a `TextField`. */
export function PickerField({ label, value, icon, chevron, onPress, flex }: PickerFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ gap: 6 }, flex && { flex: 1, minWidth: 0 }]}>
      <Text variant="caption" style={{ marginStart: 4, lineHeight: 15, color: colors.textSecondary, fontWeight: '600' }}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        onPress={onPress}
        style={({ pressed }) => ({ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}
      >
        {icon ? <Icon name={icon} size={18} color={colors.textSecondary} /> : null}
        <Text variant="body" numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
          {value}
        </Text>
        {chevron ? <Icon name="chevron-right" size={18} color={colors.textSecondary} /> : null}
      </Pressable>
    </View>
  );
}
