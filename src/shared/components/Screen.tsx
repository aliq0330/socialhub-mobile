import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Text } from './Text';

interface ScreenProps {
  children: ReactNode;
  /** Large in-screen title. Omit when a native stack header is shown. */
  title?: string;
  subtitle?: string;
  /** Right-aligned element next to the title (e.g. an icon button). */
  headerRight?: ReactNode;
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
}

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.xxxl, gap: t.spacing.xxl },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingTop: t.spacing.sm,
  },
  headerTitles: { flex: 1, gap: t.spacing.xs },
});

/** Base container for every screen: background, safe areas, scrolling, title. */
export function Screen({
  children,
  title,
  subtitle,
  headerRight,
  scroll = true,
  safeTop = false,
  refreshing,
  onRefresh,
  contentContainerStyle,
  gap,
}: ScreenProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const topPadding = safeTop ? insets.top + 12 : 8;
  const gapStyle = gap === undefined ? null : { gap };

  const header =
    title || headerRight ? (
      <View style={styles.header}>
        <View style={styles.headerTitles}>
          {title ? (
            <Text variant="title" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text variant="body" tone="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {headerRight}
      </View>
    ) : null;

  if (!scroll) {
    return (
      <View style={[styles.root, styles.content, gapStyle, { paddingTop: topPadding }]}>
        {header}
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, gapStyle, { paddingTop: topPadding }, contentContainerStyle]}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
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
}
