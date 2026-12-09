import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Button, Notice, Screen, Text } from '@/shared/components';

import { chatServices } from '../services';

/** Opened from a group invite link. The server checks the token (unknown, expired, revoked, used up) and capacity. */
export function JoinGroupScreen({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.joinByInvite(token);
    setBusy(false);
    if (result.ok) router.replace(ROUTES.chat(result.value));
    else setError(result.error.message);
  };

  return (
    <Screen>
      <Text>{t('messages.group.joinText')}</Text>
      {error ? <Notice tone="error" message={error} /> : null}
      <Button label={t('messages.group.join')} fullWidth loading={busy} onPress={() => void join()} />
    </Screen>
  );
}
