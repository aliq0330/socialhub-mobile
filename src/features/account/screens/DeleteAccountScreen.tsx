import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { track } from '@/core/analytics';
import { useLanguage, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { queryClient } from '@/services/queryClient';
import { Button, Card, Icon, LoadingState, Notice, Screen, Text, TextField } from '@/shared/components';
import { forgetPhotos } from '@/shared/media';

import { useMyProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { accountServices, authController } from '../services';

/** Settings → Delete account. The server does the deletion (account-delete Edge Function); nothing is deleted on the phone. */
export function DeleteAccountScreen() {
  const t = useT();
  const language = useLanguage();
  const { colors } = useTheme();
  const { status } = useAuthState();
  const profile = useMyProfile();
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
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
  const word = t('profile.deleteAccount.word');
  const ready = username.length > 0 && typed.trim().toLocaleUpperCase(language) === word && password.length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const checked = await accountServices.deletion.verifyPassword(password);
    const result = checked.ok ? await accountServices.deletion.deleteAccount(username) : checked;
    if (checked.ok) track('account_delete', { outcome: result.ok ? 'ok' : result.error.code });
    if (!result.ok) {
      setBusy(false);
      setError(result.error.message);
      return;
    }
    queryClient.clear();
    forgetPhotos();
    // The session is dead; the app shell returns to the welcome screen on its own.
    await authController.endDeletedAccount();
  };

  const confirm = () => {
    Alert.alert(t('profile.deleteAccount.alertTitle'), t('profile.deleteAccount.alertBody'), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('profile.deleteAccount.submit'), style: 'destructive', onPress: () => void submit() },
    ]);
  };

  return (
    <Screen
      gap={12}
      footer={
        <View style={{ gap: 10 }}>
          <Button label={t('profile.deleteAccount.forever')} variant="danger" fullWidth loading={busy} disabled={!ready || busy} onPress={confirm} />
          <Button label={t('common.shared.cancel')} variant="secondary" fullWidth disabled={busy} onPress={() => router.back()} />
        </View>
      }
    >
      <View style={{ alignItems: 'center', paddingTop: 20 }}>
        <Icon name="flag" size={48} color={colors.danger} />
        <Text variant="title" accessibilityRole="header" style={{ fontSize: 28, letterSpacing: -1.2, marginTop: 12, marginBottom: 6, textAlign: 'center' }}>
          {t('profile.deleteAccount.heading')}
        </Text>
        <Text variant="caption" tone="secondary" style={{ fontSize: 13, lineHeight: 21, textAlign: 'center' }}>
          {t('profile.deleteAccount.cannotUndo')}
        </Text>
      </View>
      <Card>
        <Text variant="body" style={{ fontSize: 13, lineHeight: 24 }}>
          {t('profile.deleteAccount.willDelete')}
        </Text>
      </Card>
      <TextField label={t('profile.deleteAccount.typeWord', { word })} icon="pen" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} maxLength={12} editable={!busy} />
      <TextField label={t('profile.deleteAccount.password')} icon="lock" secure value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" maxLength={72} editable={!busy} />
      {error ? <Notice tone="error" message={error} /> : null}
    </Screen>
  );
}
