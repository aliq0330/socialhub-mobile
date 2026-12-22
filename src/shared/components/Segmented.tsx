import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Text } from './Text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

/** Equal-width choice control: a pill-shaped well, the selected option filled lime. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedProps<T>) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.buttonSmall, backgroundColor: colors.surface }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: 44, borderRadius: Math.max(2, radius.buttonSmall - 4), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? colors.primary : 'transparent' }}
          >
            <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? colors.onPrimary : colors.textSecondary, fontSize: 13 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
