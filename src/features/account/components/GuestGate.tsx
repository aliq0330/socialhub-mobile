import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { EmptyState } from '@/shared/components';

import { useIsGuest } from '../hooks/useAuth';
import { authController } from '../services';

const createStyles = (t: Theme) => ({
  root: { flex: 1, justifyContent: 'center' as const, backgroundColor: t.colors.background },
});

/** What a guest sees instead of a screen that needs an account. */
export function SignInPrompt() {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + 80 }]}>
      <EmptyState
        icon="lock"
        title={t('auth.guestGate.title')}
        description={t('auth.guestGate.description')}
        actionLabel={t('auth.guestGate.action')}
        // Leaving guest browsing shows the welcome screen, with both "sign in" and "create an account".
        onAction={() => void authController.signOut()}
      />
    </View>
  );
}

/** Shows `children` to people with an account (and in the offline demo), the sign-in prompt to guests. */
export function GuestGate({ children }: { children: ReactNode }) {
  return useIsGuest() ? <SignInPrompt /> : <>{children}</>;
}
