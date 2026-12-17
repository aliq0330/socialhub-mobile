import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon } from '@/shared/components/Icon';
import { Text } from '@/shared/components/Text';

import { TAB_ITEMS } from './tabs';

const createStyles = (t: Theme) => ({
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    backgroundColor: t.colors.surface,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  tab: { flex: 1, alignItems: 'center' as const, gap: 4, paddingTop: 6, minHeight: t.layout.minTouchTarget },
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center' as const, justifyContent: 'center' as const },
  pressed: { opacity: 0.7 },
});

/** Bottom tab bar: a 52 × 30 brass-soft pill behind the active icon, 11 px label. Tabs come from `tabs.ts`. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom - 6, 10) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const item = TAB_ITEMS.find((tab) => tab.name === route.name);
        if (!item) return null;
        const focused = state.index === index;
        const color = focused ? colors.text : colors.textMuted;

        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={item.title(t)}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            onLongPress={onLongPress}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <View style={[styles.pill, focused && { backgroundColor: colors.primarySoft }]}>
              <Icon name={focused ? item.iconFocused : item.icon} size={22} color={color} />
            </View>
            <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 13, fontWeight: focused ? '700' : '500', color }}>
              {item.title(t)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
