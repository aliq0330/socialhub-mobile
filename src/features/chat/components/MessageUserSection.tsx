import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Button } from '@/shared/components';

import { chatServices } from '../services';

/** "Send a message" on someone's profile. The server creates or reuses the one direct conversation and refuses blocked pairs. */
export function MessageUserSection({ userId, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (isMine) return null;

  const open = async () => {
    setBusy(true);
    const result = await chatServices.chat.startDirect(userId);
    setBusy(false);
    if (result.ok) router.push(ROUTES.chat(result.value));
    else Alert.alert(result.error.message);
  };

  return <Button label={t('messages.profile.message')} icon="messages" flex loading={busy} onPress={() => void open()} />;
}
