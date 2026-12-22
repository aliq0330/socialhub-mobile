import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { EmptyState, IconButton, Text } from '@/shared/components';

import { HeaderOverPictureContext } from './headerContext';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  sections: { paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md },
  header: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingRight: t.spacing.lg },
  brand: { flex: 1, fontSize: 18, fontWeight: '800' as const, letterSpacing: -0.6 },
});

/**
 * The Home tab is a shell: modules fill it. `homeHero` is the full-screen opening (the venues), `homeSections` follow when
 * you scroll down, and `homeHeaderActions` (the notification bell) sit next to the name of the app, which stays at the top.
 */
export function HomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const { height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const Hero = useContributions('homeHero')[0]?.component;
  const sections = useContributions('homeSections');
  const headerActions = useContributions('homeHeaderActions');
  const [refreshing, setRefreshing] = useState(false);
  const [below, setBelow] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  // Past the picture the header gets the page's background and keeps only what you need while reading.
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => setBelow(event.nativeEvent.contentOffset.y > height - (insets.top + 160));
  const overPicture = !!Hero && !below;
  const headerHeight = insets.top + 54;

  return (
    <View style={styles.root}>
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBar + 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} progressViewOffset={insets.top} />}
      >
        {Hero ? (
          <View style={{ height }}>
            <Hero />
          </View>
        ) : (
          <View style={{ height: headerHeight }} />
        )}
        <View style={styles.sections}>
          {sections.length === 0 && !Hero ? (
            <EmptyState
              icon="apps"
              title={t('home.homeScreen.nothingShow')}
              description={t('home.homeScreen.allContentModulesTurnedOff')}
              actionLabel={t('common.shared.openSettings')}
              onAction={() => router.push(ROUTES.settings)}
            />
          ) : (
            sections.map(({ id, component: Section }) => <Section key={id} />)
          )}
        </View>
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[styles.header, overPicture ? { paddingTop: insets.top + 28, paddingLeft: 20 } : { paddingTop: insets.top, paddingBottom: 10, paddingLeft: 16, backgroundColor: colors.background }]}
      >
        <Text variant="heading" accessibilityRole="header" style={styles.brand}>
          {t('auth.welcomeScreen.brand')}
        </Text>
        <IconButton icon="explore" variant={overPicture ? 'glass' : 'outline'} label={t('common.shared.explore')} onPress={() => router.push(ROUTES.explore)} />
        {overPicture ? <IconButton icon="plus" variant="glass" label={t('common.shared.create')} onPress={() => router.push(ROUTES.create)} /> : null}
        <HeaderOverPictureContext.Provider value={overPicture}>
          {headerActions.map(({ id, component: Action }) => (
            <Action key={id} />
          ))}
        </HeaderOverPictureContext.Provider>
      </View>
    </View>
  );
}
