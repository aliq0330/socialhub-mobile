import { Pressable, View } from 'react-native';

import { liteGlass, useGlass, useTheme, withAlpha } from '@/core/theme';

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

/** Equal-width choice control: a well with a raised thumb under the selected option. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedProps<T>) {
  const { colors, shadow, isDark } = useTheme();
  const glass = useGlass();
  const lite = liteGlass(glass.mode, glass.intensity, isDark);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: lite ? withAlpha(colors.glassTint, lite.fillAlpha * 0.8) : colors.surfaceSecondary, borderWidth: lite ? 1 : 0, borderColor: lite ? withAlpha(colors.glassEdge, lite.edgeAlpha * 0.6) : 'transparent' }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
              on && { backgroundColor: lite ? withAlpha(colors.glassTint, Math.min(0.9, lite.fillAlpha * 2.2)) : colors.surface, ...shadow.thumb },
            ]}
          >
            <Text variant="caption" numberOfLines={1} style={{ color: on ? colors.text : colors.textSecondary, fontWeight: on ? '700' : '500' }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
