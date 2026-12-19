import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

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
  indicator: { position: 'absolute' as const, top: 0, bottom: 0, left: 0, borderRadius: 27 },
  pressed: { opacity: 0.7 },
});

/** Floating glass tab bar: the active tab sits in a brass-soft pill, 11 px labels. Tabs come from `tabs.ts`. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  const reduce = useReducedMotion();
  const count = state.routes.length;
  const [rowWidth, setRowWidth] = useState(0);
  const slot = count > 0 ? rowWidth / count : 0;
  // The active pill is one shape that slides (a spring with a small stretch) from tab to tab, instead of appearing and disappearing.
  const x = useSharedValue(state.index * slot);
  const stretch = useSharedValue(1);
  useEffect(() => {
    const target = state.index * slot;
    if (reduce || slot === 0) {
      x.value = target;
      return;
    }
    x.value = withSpring(target, { damping: 17, stiffness: 230, mass: 0.8 });
    stretch.value = withSequence(withTiming(1.14, { duration: 110 }), withSpring(1, { damping: 12, stiffness: 220 }));
  }, [state.index, slot, reduce, x, stretch]);
  const indicatorStyle = useAnimatedStyle(() => ({ width: slot, transform: [{ translateX: x.value }, { scaleX: stretch.value }, { scaleY: 2 - stretch.value }] }));

  return (
    <View
      style={[styles.dock, { paddingBottom: Math.max(insets.bottom - 6, 10) }]}
      pointerEvents="box-none"
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
    >
      <GlassSurface radius={33} role="bar" floating interactive contentStyle={styles.bar}>
        <View style={{ flexDirection: 'row', flex: 1, height: '100%' }} accessibilityRole="tablist" onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {slot > 0 ? <Animated.View pointerEvents="none" style={[styles.indicator, { backgroundColor: colors.primarySoft }, indicatorStyle]} /> : null}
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
