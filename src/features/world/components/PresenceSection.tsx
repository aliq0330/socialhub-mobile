import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useProfileStats, type PublicProfileSectionProps } from '@/features/account/public';
import { useVenueTypes } from '@/features/venues';
import { Button, Card, Notice, Text } from '@/shared/components';

import { useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

/** "Where they are now" on a friend's profile, with the way to them. The database only tells it when their privacy allows. */
export function PresenceSection({ userId, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const { colors } = useTheme();
  const stats = useProfileStats(userId).data;
  const td = useTDynamic();
  const types = useVenueTypes();
  const { services } = useWorldContext();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const roomId = stats?.roomId;
  if (isMine || !stats?.venueId || !roomId) return null;
  const venue = types.find((v) => v.definition.id === stats.venueId)?.definition.name ?? stats.venueId;
  // "at the beach" where the venue has its own wording, else the name after a colon
  const here = td(`venues.types.${stats.venueId}.here`, '');

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const result = await services.rooms.joinRoom(roomId);
    setBusy(false);
    if (!result.ok) return setProblem(result.message);
    setJoined(result.value);
    router.push(ROUTES.worldRoom(result.value.room.id));
  };

  return (
    <View style={{ gap: 8 }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success }} />
          <Text variant="captionStrong" style={{ flex: 1, fontSize: 13 }}>
            {here ? t('multiplayer.presence.nowHere', { here }) : t('multiplayer.presence.nowAt', { venue })}
          </Text>
          <Button label={t('multiplayer.presence.join')} compact loading={busy} onPress={() => void go()} />
        </View>
      </Card>
      {problem ? <Notice tone="error" message={problem} /> : null}
    </View>
  );
}
