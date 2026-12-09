import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Button, Notice, Text } from '@/shared/components';

import { chatServices } from '../services';

/** "Send a message" on someone's profile. The server creates or reuses the one direct conversation and refuses blocked pairs. */
export function MessageUserSection({ userId, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (isMine) return null;

  const open = async () => {
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.startDirect(userId);
    setBusy(false);
    if (result.ok) router.push(ROUTES.chat(result.value));
    else setError(result.error.message);
  };

  return (
    <View style={{ gap: 8 }}>
      <Button label={t('messages.profile.message')} icon="chatbubble-ellipses-outline" variant="secondary" fullWidth loading={busy} onPress={() => void open()} />
      <Text variant="caption" tone="secondary">{t('messages.profile.hint')}</Text>
      {error ? <Notice tone="error" message={error} /> : null}
    </View>
  );
}
