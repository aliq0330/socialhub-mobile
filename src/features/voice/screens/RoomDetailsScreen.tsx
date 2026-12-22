import { View } from 'react-native';

import { Avatar, Badge, Button, Card, EmptyState, ErrorState, GradientCover, ListItem, LoadingState, Screen, SectionHeader, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import { useVoiceRoom } from '../hooks/useVoiceRooms';
import type { VoiceRoom } from '../types';
import { useT } from '@/core/i18n';

function RoomContent({ room }: { room: VoiceRoom }) {
  const t = useT();
  const accent = useAccentColor(room.accent);
  return (
    <>
      <Card padded={false}>
        <GradientCover color={accent} icon="mic" height={120}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {room.isLive ? <Badge label={t('voice.card.live')} tone="live" /> : null}
            <Badge label={t('voice.roomDetailsScreen.listening', { formatted: formatCount(room.listenerCount) })} icon="headset-outline" />
          </View>
        </GradientCover>
        <View style={{ padding: 16, gap: 8 }}>
          <Text variant="title">{room.title}</Text>
          <Text variant="body" tone="secondary">
            {room.topic}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {room.tags.map((tag) => (
              <Badge key={tag} label={tag} tone="primary" />
            ))}
          </View>
        </View>
      </Card>

      <View>
        <SectionHeader title={t('voice.roomContent.stage')} subtitle={t('voice.roomContent.hosted', { hostName: room.hostName })} />
        <Card>
          {room.speakerNames.map((name) => (
            <ListItem
              key={name}
              title={name}
              subtitle={name === room.hostName ? t('common.shared.host') : t('voice.roomContent.speaker')}
              leading={<Avatar name={name} size={40} />}
            />
          ))}
        </Card>
      </View>

      <Card elevated>
        <View style={{ gap: 12 }}>
          <Text variant="subheading">{t('voice.roomContent.liveAudioAvailableYet')}</Text>
          <Text variant="body" tone="secondary">
            {t('voice.roomContent.buildRunsExpoGoWhich')}</Text>
          <Button label={t('common.shared.joinRoom')} icon="mic" disabled fullWidth />
        </View>
      </Card>
    </>
  );
}

export function RoomDetailsScreen({ roomId }: { roomId: string }) {
  const t = useT();
  const query = useVoiceRoom(roomId);
  return (
    <Screen>
      {query.isPending ? <LoadingState layout="list" count={2} /> : null}
      {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && !query.data ? (
        <EmptyState icon="alert-circle-outline" title={t('voice.roomDetailsScreen.roomFound')} description={t('voice.roomDetailsScreen.roomMayEnded')} />
      ) : null}
      {query.data ? <RoomContent room={query.data} /> : null}
    </Screen>
  );
}
