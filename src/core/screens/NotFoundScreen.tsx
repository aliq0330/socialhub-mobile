import { router } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, Screen, Text } from '@/shared/components';
import { useT } from '@/core/i18n';

export function NotFoundScreen() {
  const t = useT();
  return (
    <Screen scroll={false} safeTop>
      <Text variant="heading" style={{ fontWeight: '800' }}>{t('auth.welcomeScreen.brand')}</Text>
      <View style={{ paddingTop: 106 }}>
      <EmptyState
        icon="compass-outline"
        title={t('home.notFoundScreen.pageFound')}
        description={t('home.notFoundScreen.linkDoesLeadAnywhereSocialHub')}
        actionLabel={t('home.notFoundScreen.goHome')}
        onAction={() => router.replace('/')}
      />
      </View>
    </Screen>
  );
}
