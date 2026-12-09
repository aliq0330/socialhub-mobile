import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Button, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { communityService } from '../services';
import type { Community } from '../types';

/** Opened from a community invite link: shows who is inviting, then lets the server check the token and join. */
export function JoinCommunityScreen({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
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

  if (loadError) return <ErrorState message={loadError} />;
  if (!community) return <LoadingState layout="list" count={2} />;
  return (
    <Screen>
      <Text variant="heading">{community.name}</Text>
      <Text>{t('communities.join.text', { name: community.name })}</Text>
      {error ? <Notice tone="error" message={error} /> : null}
      <Button label={t('communities.join.action')} fullWidth loading={busy} onPress={() => void join()} />
    </Screen>
  );
}
