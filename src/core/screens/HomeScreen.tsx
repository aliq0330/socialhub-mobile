import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useFirstStepsOpen } from '@/core/firstSteps';
import { useT } from '@/core/i18n';
import { useContributions } from '@/core/modules';
import { useTabBarSpace } from '@/core/navigation/useTabBarSpace';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { EmptyState, IconButton, Text } from '@/shared/components';

import { HeaderOverPictureContext, HomeInViewContext } from './headerContext';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  sections: { paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md },
  header: { position: 'absolute' as const, left: 0, right: 0, top: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingRight: t.spacing.lg },
  brand: { flex: 1, fontSize: 18, fontWeight: '800' as const, letterSpacing: -0.6 },
});

/**
 * The Home tab is a shell: modules fill it. `homeHero` is the opening (my street; the venues while the map is off; it says itself how tall it is), `homeSections` follow when
 * you scroll down, and `homeHeaderActions` (the notification bell) sit next to the name of the app, which stays at the top.
 */
export function HomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const queryClient = useQueryClient();
  const Hero = useContributions('homeHero')[0]?.component;
  const all = useContributions('homeSections');
  const newcomer = useFirstStepsOpen((s) => s.open);
  const sections = newcomer ? all.filter((s) => !s.later) : all;
  const headerActions = useContributions('homeHeaderActions');
  const [refreshing, setRefreshing] = useState(false);
  const [below, setBelow] = useState(false);
  /** How tall the opening is, and whether any of it is still on the screen. */
  const tall = useRef(0);
  const inView = useRef(true);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  // Once the page moves under the header it gets the page's background and keeps only what you need while reading.
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = event.nativeEvent.contentOffset;
    setBelow(y > 12);
    inView.current = y < tall.current - insets.top;
  };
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
          <HomeInViewContext.Provider value={inView}>
            <View onLayout={(e) => void (tall.current = e.nativeEvent.layout.height)}>
              <Hero />
            </View>
          </HomeInViewContext.Provider>
        ) : (
          <View style={{ height: headerHeight }} />
        )}
        <View style={[styles.sections, Hero ? { paddingTop: 12 } : null]}>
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
        style={[styles.header, overPicture ? { paddingTop: insets.top + 8, paddingLeft: 20 } : { paddingTop: insets.top, paddingBottom: 10, paddingLeft: 16, backgroundColor: colors.background }]}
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
