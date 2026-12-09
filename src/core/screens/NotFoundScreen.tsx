import { router } from 'expo-router';

import { EmptyState, Screen } from '@/shared/components';
import { useT } from '@/core/i18n';

export function NotFoundScreen() {
  const t = useT();
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="compass-outline"
        title={t('home.notFoundScreen.pageFound')}
        description={t('home.notFoundScreen.linkDoesLeadAnywhereSocialHub')}
        actionLabel={t('home.notFoundScreen.goHome')}
        onAction={() => router.replace('/')}
      />
    </Screen>
  );
}
