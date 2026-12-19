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
  dock: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, height: 66, padding: 5 },
  tab: { flex: 1, height: '100%' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2, borderRadius: 27 },
  pressed: { opacity: 0.7 },
});

/** Floating glass tab bar: the active tab sits in a brass-soft pill, 11 px labels. Tabs come from `tabs.ts`. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);

  return (
    <View
      style={[styles.dock, { paddingBottom: Math.max(insets.bottom - 6, 10) }]}
      pointerEvents="box-none"
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
    >
      <GlassSurface radius={33} role="bar" floating interactive contentStyle={styles.bar}>
        <View style={{ flexDirection: 'row', flex: 1, height: '100%' }} accessibilityRole="tablist">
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
                style={({ pressed }) => [styles.tab, focused && { backgroundColor: colors.primarySoft }, pressed && styles.pressed]}
              >
                <Icon name={focused ? item.iconFocused : item.icon} size={22} color={focused ? colors.primaryInk : color} />
                <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 13, fontWeight: focused ? '700' : '500', color: focused ? colors.primaryInk : color }}>
                  {item.title(t)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}
