import { router } from 'expo-router';

import { EmptyState, Screen } from '@/shared/components';

export function NotFoundScreen() {
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="compass-outline"
        title="Page not found"
        description="This link does not lead anywhere in SocialHub."
        actionLabel="Go home"
        onAction={() => router.replace('/')}
      />
    </Screen>
  );
}
