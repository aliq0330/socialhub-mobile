import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { GlassSurface } from '@/shared/components/GlassSurface';
import { Icon } from '@/shared/components/Icon';
import { Text } from '@/shared/components/Text';

import { TAB_ITEMS } from './tabs';

const createStyles = (t: Theme) => ({
  /** The bar floats over the screens (they scroll under it); `Screen` adds the matching bottom padding. */
  dock: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, height: t.layout.tabBarHeight, paddingHorizontal: 8 },
  tab: { height: 48, minWidth: 48, borderRadius: 24, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  pressed: { opacity: 0.7 },
});

/** Floating tab bar: the active tab is a lime pill with its name, the others are icons. Tabs come from `tabs.ts`. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);

  return (
    <View
      style={[styles.dock, { paddingBottom: Math.max(insets.bottom - 12, 16) }]}
      pointerEvents="box-none"
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
    >
      <GlassSurface radius={32} role="bar" floating flatColor={colors.glassBar} contentStyle={styles.bar}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} accessibilityRole="tablist">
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
                style={({ pressed }) => [styles.tab, focused && { paddingHorizontal: 16, backgroundColor: colors.primary, flexShrink: 1 }, pressed && styles.pressed]}
              >
                <Icon name={focused ? item.iconFocused : item.icon} size={22} color={focused ? colors.onPrimary : colors.textSecondary} />
                {focused ? (
                  <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onPrimary, flexShrink: 1 }}>
                    {item.title(t)}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}
