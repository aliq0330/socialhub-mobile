import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { GlassBackdrop } from './GlassBackdrop';
import { IconButton } from './IconButton';
import { Text } from './Text';

interface ScreenProps {
  children: ReactNode;
  /** In-screen title: large on a tab, the size of every other header behind a `back` button. Omit when a native stack header is shown. */
  title?: string;
  subtitle?: string;
  /** Right-aligned element next to the title (e.g. an icon button). */
  headerRight?: ReactNode;
  /** Round back button in front of the large title: a pushed screen that draws its own title. Leads home when nothing is behind it. */
  back?: boolean;
  /** Wrap content in a ScrollView (default). Set false for screens with their own list. */
  scroll?: boolean;
  /**
   * Apply the top safe-area inset. Use for screens without a native header
   * (the five tabs). Stack screens with a header should leave this false.
   */
  safeTop?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentContainerStyle?: ScrollViewProps['contentContainerStyle'];
  /** Space between the screen's blocks (default 24). */
  gap?: number;
  /** Fixed bar under the scrolling content (the screen's main button). */
  footer?: ReactNode;
}

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  fill: { flex: 1 },
  content: { paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.xxxl, gap: t.spacing.md },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 10,
    paddingTop: t.spacing.xs,
  },
  headerTitles: { flex: 1, gap: t.spacing.xxs },
  footer: { paddingTop: 10, paddingHorizontal: t.layout.screenPadding, gap: 10, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
});

/** Base container for every screen: background, safe areas, scrolling, title. */
export function Screen({
  children,
  title,
  subtitle,
  headerRight,
  back,
  scroll = true,
  safeTop = false,
  refreshing,
  onRefresh,
  contentContainerStyle,
  gap,
  footer,
}: ScreenProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Inside the tab navigator the floating tab bar covers the bottom of the screen: leave room for it.
  const tabBarHeight = useTabBarSpace();
  const bottomPadding = { paddingBottom: footer ? 20 : 32 + tabBarHeight };
  const topPadding = safeTop ? insets.top + 4 : 0;
  const gapStyle = gap === undefined ? null : { gap };

  const header =
    title || headerRight || back ? (
      <View style={[styles.header, safeTop && { paddingTop: 0 }]}>
        {back ? <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
        <View style={styles.headerTitles}>
          {title ? (
            <Text variant={back ? 'heading' : 'display'} numberOfLines={back ? 1 : undefined} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="body" tone="secondary" style={{ fontSize: 13 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {headerRight}
      </View>
    ) : null;

  if (!scroll) {
    return (
      <View style={[styles.root, styles.content, gapStyle, { paddingTop: topPadding }, bottomPadding]}>
        <GlassBackdrop />
        {header}
        {children}
      </View>
    );
  }

  const scroller = (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.content, gapStyle, { paddingTop: topPadding }, bottomPadding, contentContainerStyle]}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // iOS: a field low on the page moves above the keyboard instead of staying under it (Android resizes the window itself)
      automaticallyAdjustKeyboardInsets
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        ) : undefined
      }
    >
      {header}
      {children}
    </ScrollView>
  );

  // The ground lies still behind a transparent scroller.
  return (
    <View style={styles.root}>
      <GlassBackdrop />
      {scroller}
      {footer ? <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + tabBarHeight }]}>{footer}</View> : null}
    </View>
  );
}
