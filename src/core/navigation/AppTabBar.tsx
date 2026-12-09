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
    alignItems: 'center' as const,
    backgroundColor: t.colors.surface,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    paddingTop: t.spacing.sm,
    paddingHorizontal: t.spacing.sm,
  },
  tab: {
    flex: 1,
    minHeight: t.layout.minTouchTarget + 4,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 3,
  },
  prominent: {
    width: 52,
    height: 40,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  pressed: { opacity: 0.7 },
});

/** Reusable bottom tab bar. Tab definitions come from `tabs.ts`, not from this file. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const item = TAB_ITEMS.find((tab) => tab.name === route.name);
        if (!item) return null;
        const focused = state.index === index;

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
            {item.prominent ? (
              <View style={styles.prominent}>
                <Icon name={item.iconFocused} size={26} color={colors.onPrimary} />
              </View>
            ) : (
              <>
                <Icon
                  name={focused ? item.iconFocused : item.icon}
                  size={24}
                  color={focused ? colors.primary : colors.textMuted}
                />
                <Text
                  variant="caption"
                  style={{
                    fontSize: 11,
                    lineHeight: 14,
                    fontWeight: focused ? '700' : '500',
                    color: focused ? colors.primary : colors.textMuted,
                  }}
                >
                  {item.title(t)}
                </Text>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
