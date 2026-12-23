import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, ErrorState, IconBox, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { useCommunityLine } from '../components/CommunityCard';
import { communityService } from '../services';
import type { Community } from '../types';

/** Opened from a community invite link: shows which community, then lets the server check the token and join. */
export function JoinCommunityScreen({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const { colors } = useTheme();
  const line = useCommunityLine();
  const [community, setCommunity] = useState<Community | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void communityService.previewInvite(token).then((r) => {
      if (!live) return;
      if (r.ok) setCommunity(r.value);
      else setLoadError(r.error.message);
    });
    return () => { live = false; };
  }, [token]);

  const join = async () => {
    setBusy(true);
    setError(null);
    const result = await communityService.joinByInvite(token);
    setBusy(false);
    if (result.ok) router.replace(ROUTES.community(result.value));
    else setError(result.error.message);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace(ROUTES.communities));

  if (loadError) return <Screen><Stack.Screen options={{ title: '' }} /><ErrorState message={loadError} /></Screen>;
  if (!community) return <Screen><Stack.Screen options={{ title: '' }} /><LoadingState layout="list" count={2} /></Screen>;
  return (
    <Screen
      footer={
        <View style={{ gap: 6 }}>
          <Button label={t('communities.join.action')} loading={busy} onPress={() => void join()} />
          <Button label={t('common.shared.cancel')} variant="ghost" compact onPress={leave} />
        </View>
      }
    >
      <Stack.Screen options={{ title: '' }} />
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 60, paddingHorizontal: 4 }}>
        <IconBox icon="people" color={colors.accents[2]} size={110} />
        <Text variant="caption" tone="secondary">{t('communities.join.invited')}</Text>
        <Text variant="title" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34, fontWeight: '800', textAlign: 'center' }}>{community.name}</Text>
        <Text variant="body" tone="secondary" style={{ fontSize: 13, textAlign: 'center' }}>{line(community)}</Text>
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
    </Screen>
  );
}
