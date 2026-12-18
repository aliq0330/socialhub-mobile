import { useState } from 'react';
import { Alert, View } from 'react-native';

import { track } from '@/core/analytics';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { queryClient } from '@/services/queryClient';
import { Button, Card, Icon, LoadingState, Notice, Screen, Text, TextField, type IconName } from '@/shared/components';

import { useMyProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { accountServices, authController } from '../services';

const createStyles = (t: Theme) => ({
  list: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'flex-start' as const },
  rowText: { flex: 1 },
});

const DELETED = ['profile', 'social', 'messages', 'progress', 'files'] as const;
const KEPT = ['others', 'reports', 'records'] as const;

function Line({ icon, text }: { icon: IconName; text: string }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} tone="secondary" />
      <Text variant="body" style={styles.rowText}>
        {text}
      </Text>
    </View>
  );
}

/** Settings → Privacy → Delete account. The server does the deletion (account-delete Edge Function); nothing is deleted on the phone. */
export function DeleteAccountScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { status } = useAuthState();
  const profile = useMyProfile();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'demo') {
    return (
      <Screen>
        <Notice tone="info" message={t('profile.deleteAccount.errors.demo')} />
      </Screen>
    );
  }
  if (profile.isPending) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  const username = profile.data?.username ?? '';
  const matches = username.length > 0 && typed.trim().toLowerCase() === username.toLowerCase();

  const confirm = () => {
    Alert.alert(t('profile.deleteAccount.alertTitle'), t('profile.deleteAccount.alertBody'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('profile.deleteAccount.submit'), style: 'destructive', onPress: () => void submit() },
    ]);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await accountServices.deletion.deleteAccount(typed);
    track('account_delete', { outcome: result.ok ? 'ok' : result.error.code });
    if (!result.ok) {
      setBusy(false);
      setError(result.error.message);
      return;
    }
    queryClient.clear();
    // The session is dead; the app shell returns to the welcome screen on its own.
    await authController.endDeletedAccount();
  };

  return (
    <Screen gap={16}>
      <Text variant="title" accessibilityRole="header">{t('profile.deleteAccount.title')}</Text>
      <Text variant="body" tone="secondary">{t('profile.deleteAccount.intro')}</Text>
      <Card>
        <View style={styles.list}>
          <Text variant="subheading">{t('profile.deleteAccount.deletedTitle')}</Text>
          {DELETED.map((k) => (
            <Line key={k} icon="trash" text={t(`profile.deleteAccount.deleted.${k}`)} />
          ))}
        </View>
      </Card>
      <Card>
        <View style={styles.list}>
          <Text variant="subheading">{t('profile.deleteAccount.keptTitle')}</Text>
          {KEPT.map((k) => (
            <Line key={k} icon="information-circle" text={t(`profile.deleteAccount.kept.${k}`)} />
          ))}
        </View>
      </Card>
      <Notice tone="warning" message={t('profile.deleteAccount.final')} />
      <TextField
        label={t('profile.deleteAccount.confirmLabel', { username })}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={64}
        editable={!busy}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      <Button
        label={t('profile.deleteAccount.submit')}
        fullWidth
        loading={busy}
        disabled={!matches || busy}
        onPress={confirm}
      />
    </Screen>
  );
}
