import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useContributions } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { useCurrentUserStore } from '@/store/currentUserStore';
import { EmptyState, IconButton, Screen, Text } from '@/shared/components';
import { useT, translate } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  titles: { flex: 1, minWidth: 0 },
});

function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return translate('home.greeting.stillUp');
  if (hour < 12) return translate('home.greeting.goodMorning');
  if (hour < 18) return translate('home.greeting.goodAfternoon');
  return translate('home.greeting.goodEvening');
}

/**
 * The Home tab is a shell: modules fill it through the `homeSections` slot, and add small
 * round actions (e.g. the notification bell) to the header through `homeHeaderActions`.
 */
export function HomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const user = useCurrentUserStore((s) => s.user);
  const sections = useContributions('homeSections');
  const headerActions = useContributions('homeHeaderActions');
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  return (
    <Screen safeTop refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {greeting()}
          </Text>
          <Text variant="title" numberOfLines={1} accessibilityRole="header">
            {user?.firstName ?? t('home.homeScreen.welcome')}
          </Text>
        </View>
        <IconButton icon="plus" label={t('common.shared.create')} onPress={() => router.push(ROUTES.create)} />
        {headerActions.map(({ id, component: Action }) => (
          <Action key={id} />
        ))}
      </View>

      {sections.length === 0 ? (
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
    </Screen>
  );
}
