import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Text } from './Text';

export interface TabOption<T extends string> {
  value: T;
  label: string;
}

interface TabsProps<T extends string> {
  options: ReadonlyArray<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

/** Underlined tabs (creator, community, rewards): selected = full text colour + brass underline. */
export function Tabs<T extends string>({ options, value, onChange }: TabsProps<T>) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="captionStrong" numberOfLines={1} style={{ color: on ? colors.text : colors.textMuted, fontWeight: on ? '700' : '500', fontSize: 14 }}>
              {o.label}
            </Text>
            {on ? <View style={{ position: 'absolute', left: 12, right: 12, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.primary }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
