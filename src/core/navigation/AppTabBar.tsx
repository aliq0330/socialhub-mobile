import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useContext } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { GlassSurface } from '@/shared/components/GlassSurface';
import { Icon } from '@/shared/components/Icon';
import { Text } from '@/shared/components/Text';

import { TAB_ITEMS } from './tabs';

/** How far the middle button stands out over the bar. */
const RISE = 26;
const BUTTON = 62;

const createStyles = (t: Theme) => ({
  /** The bar floats over the screens (they scroll under it); `Screen` adds the matching bottom padding. */
  dock: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: RISE },
  fade: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  bar: { height: t.layout.tabBarHeight },
  /** Over the glass, not in it: the glass clips its content and the middle button stands out of it. */
  tabs: { position: 'absolute' as const, left: 14, right: 14, top: RISE, height: t.layout.tabBarHeight, flexDirection: 'row' as const },
  tab: { flex: 1, minWidth: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3 },
  raised: { justifyContent: 'flex-end' as const, paddingBottom: 7 },
  ring: { position: 'absolute' as const, top: -RISE, width: BUTTON + 10, height: BUTTON + 10, borderRadius: (BUTTON + 10) / 2, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.glassFlat },
  button: { width: BUTTON, height: BUTTON, borderRadius: BUTTON / 2, overflow: 'hidden' as const, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary, borderBottomWidth: 5, borderBottomColor: t.colors.buttonEdge },
  badge: { position: 'absolute' as const, start: 14, top: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  label: { fontSize: 11, lineHeight: 14 },
  pressed: { opacity: 0.7 },
});

/** Floating tab bar: every tab with its name, the games as the big lime button in the middle. Tabs come from `tabs.ts`. */
export function AppTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);

  return (
    <View
      style={[styles.dock, { paddingBottom: Math.max(insets.bottom - 12, 14) }]}
      pointerEvents="box-none"
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
    >
      {/* What scrolls under the bar fades out before it, so no line of it is read behind the names of the tabs. Not over the map, which fills the screen. */}
      {state.routes[state.index]?.name === 'world' ? null : (
        <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.86), colors.background]} locations={[0, 0.42, 0.7]} style={styles.fade} />
      )}
      <GlassSurface radius={35} role="bar" flatColor={colors.glassBar} tint={colors.glassFlat} contentStyle={styles.bar} />
      <View style={styles.tabs} accessibilityRole="tablist" pointerEvents="box-none">
        {state.routes.map((route, index) => {
          const item = TAB_ITEMS.find((tab) => tab.name === route.name);
          if (!item) return null;
          const focused = state.index === index;
          const badge = Number(descriptors[route.key]?.options.tabBarBadge ?? 0);

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={badge > 0 ? `${item.title(t)}, ${t('navigation.tabs.unread', { count: badge })}` : item.title(t)}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              onLongPress={onLongPress}
              hitSlop={item.raised ? { top: RISE } : undefined}
              style={({ pressed }) => [styles.tab, item.raised && styles.raised, pressed && !item.raised && styles.pressed]}
            >
              {({ pressed }) => (
                <>
                  {item.raised ? (
                    <View style={styles.ring}>
                      <View style={[styles.button, pressed && { transform: [{ translateY: 2 }], borderBottomWidth: 3 }]}>
                        <LinearGradient pointerEvents="none" colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: BUTTON / 2 }} />
                        <Icon name={focused ? item.iconFocused : item.icon} size={31} color={colors.onPrimary} />
                      </View>
                    </View>
                  ) : (
                    <View>
                      <Icon name={focused ? item.iconFocused : item.icon} size={24} color={focused ? colors.primaryInk : colors.textSecondary} />
                      {badge > 0 ? (
                        <View style={styles.badge}>
                          <Text variant="captionStrong" style={{ color: colors.onPrimary, fontSize: 10, lineHeight: 13, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
                        </View>
                      ) : null}
                    </View>
                  )}
                  <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, { color: focused ? colors.primaryInk : colors.textSecondary, fontWeight: focused ? '800' : '600' }]}>
                    {item.title(t)}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
