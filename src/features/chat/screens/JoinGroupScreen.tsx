import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, FaceStack, IconBox, Notice, Screen, Text } from '@/shared/components';

import { chatKeys, unwrap } from '../hooks/chatQueries';
import { chatServices } from '../services';

/** Opened from a group invite link. The server checks the token (unknown, expired, revoked, used up) and capacity. */
export function JoinGroupScreen({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only a preview: joining is what matters, so the screen still works when this answers nothing.
  const preview = useQuery({ queryKey: [...chatKeys.all, 'invitePreview', token], queryFn: async () => unwrap(await chatServices.chat.previewInvite(token)), retry: false });
  const group = preview.data;
  const first = group?.sample[0];

  const join = async () => {
    setBusy(true);
    setError(null);
    const result = await chatServices.chat.joinByInvite(token);
    setBusy(false);
    if (result.ok) router.replace(ROUTES.chat(result.value));
    else setError(result.error.message);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.messages));

  return (
    <Screen
      footer={
        <View style={{ gap: 6 }}>
          <Button label={t('messages.group.join')} loading={busy} onPress={() => void join()} />
          <Button label={t('common.shared.cancel')} variant="ghost" compact onPress={leave} />
        </View>
      }
    >
      <Stack.Screen options={{ title: '' }} />
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 60, paddingHorizontal: 4 }}>
        <IconBox icon="people" color={colors.accents[2]} size={110} />
        <Text variant="caption" tone="secondary">
          {t('messages.group.invitedToGroup')}
        </Text>
        {group ? (
          <>
            <Text variant="title" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34, fontWeight: '800', textAlign: 'center' }}>
              {group.title}
            </Text>
            <FaceStack size={40} people={group.sample.map((p) => ({ id: p.userId, name: p.name, uri: p.avatarUrl }))} />
            <Text variant="body" tone="secondary" style={{ fontSize: 13 }}>
              {first && group.members > 1 ? t('messages.group.andOthers', { name: first.name, count: group.members - 1 }) : t('messages.room.members', { count: group.members })}
            </Text>
          </>
        ) : (
          <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>
            {t('messages.group.joinText')}
          </Text>
        )}
      </View>
      {preview.error ? <Notice tone="info" message={preview.error.message} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
    </Screen>
  );
}
