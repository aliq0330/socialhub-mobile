import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Badge, Button, Card, FaceStack, Text } from '@/shared/components';

import type { VoiceRoom } from '../types';

/** One live room: name and "live" pill, what it is about, the faces on stage and a listen button. */
export function RoomCard({ room }: { room: VoiceRoom }) {
  const t = useT();
  const open = () => router.push(ROUTES.room(room.id));
  return (
    <Card onPress={open} accessibilityLabel={t('voice.roomCard.hosted', { title: room.title, hostName: room.hostName })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1, fontSize: 15, fontWeight: '700' }}>{room.title}</Text>
        {room.isLive ? <Badge label={t('voice.card.live')} tone="live" /> : null}
      </View>
      <Text variant="caption" tone="secondary" style={{ marginTop: 4, marginBottom: 12 }}>{room.topic}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <FaceStack size={36} people={room.speakerNames.map((name, i) => ({ name, sex: i % 2 ? ('male' as const) : ('female' as const), tone: i }))} />
        <Button compact label={t('voice.card.listen')} onPress={open} />
      </View>
    </Card>
  );
}
