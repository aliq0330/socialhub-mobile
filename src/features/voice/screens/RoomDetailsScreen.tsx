import { View } from 'react-native';

import { Avatar, Badge, Button, Card, EmptyState, ErrorState, GradientCover, ListItem, LoadingState, Screen, SectionHeader, Text } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { formatCount } from '@/shared/utils';

import { useVoiceRoom } from '../hooks/useVoiceRooms';
import type { VoiceRoom } from '../types';

function RoomContent({ room }: { room: VoiceRoom }) {
  const accent = useAccentColor(room.accent);
  return (
    <>
      <Card padded={false}>
        <GradientCover color={accent} icon="mic" height={120}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {room.isLive ? <Badge label="LIVE" tone="danger" icon="radio" /> : null}
            <Badge label={`${formatCount(room.listenerCount)} listening`} icon="headset-outline" />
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
        <SectionHeader title="On stage" subtitle={`Hosted by ${room.hostName}`} />
        <Card>
          {room.speakerNames.map((name) => (
            <ListItem
              key={name}
              title={name}
              subtitle={name === room.hostName ? 'Host' : 'Speaker'}
              leading={<Avatar name={name} size={40} />}
            />
          ))}
        </Card>
      </View>

      <Card elevated>
        <View style={{ gap: 12 }}>
          <Text variant="subheading">Live audio is not available yet</Text>
          <Text variant="body" tone="secondary">
            This build runs in Expo Go, which cannot do real-time voice. Joining rooms arrives in a later phase together
            with a development build.
          </Text>
          <Button label="Join room" icon="mic" disabled fullWidth />
        </View>
      </Card>
    </>
  );
}

export function RoomDetailsScreen({ roomId }: { roomId: string }) {
  const query = useVoiceRoom(roomId);
  return (
    <Screen>
      {query.isPending ? <LoadingState layout="list" count={2} /> : null}
      {query.isError ? <ErrorState onRetry={() => void query.refetch()} /> : null}
      {query.isSuccess && !query.data ? (
        <EmptyState icon="alert-circle-outline" title="Room not found" description="This room may have ended." />
      ) : null}
      {query.data ? <RoomContent room={query.data} /> : null}
    </Screen>
  );
}
