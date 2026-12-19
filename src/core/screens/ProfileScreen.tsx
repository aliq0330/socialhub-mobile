import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useContext, useState } from 'react';

import { useContributions } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { paddingBottom: t.spacing.xxxl },
  body: { paddingHorizontal: t.layout.screenPadding, paddingTop: 18, gap: t.spacing.xxl },
});

/**
 * The Profile tab is a shell: modules fill it through three slots. `profileHero` is the full-width stage at the top
 * (the 3D avatar), `profileSections` are the cards below it (the account module contributes the name and stats first).
 */
export function ProfileScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const hero = useContributions('profileHero');
  const sections = useContributions('profileSections');
  const [refreshing, setRefreshing] = useState(false);
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} progressViewOffset={48} />}
    >
      {hero.map(({ id, component: Hero }) => (
        <Hero key={id} />
      ))}
      <View style={styles.body}>
        {sections.map(({ id, component: Section }) => (
          <Section key={id} />
        ))}
      </View>
      {/* The floating tab bar covers the bottom of the screen: keep the last section reachable. */}
      <View style={{ height: tabBarHeight }} />
    </ScrollView>
  );
}
