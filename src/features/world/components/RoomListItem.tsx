import { View } from 'react-native';

import { Badge, Card, ListItem, Text } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';
import { translate, useT } from '@/core/i18n';

const ACCESS_LABEL: Record<RoomSummary['access'], string> = { get public() { return translate('common.shared.public'); }, get friends() { return translate('common.shared.friends'); }, get invite() { return translate('common.shared.inviteOnly'); }, get password() { return translate('common.shared.password'); } };

interface Props {
  room: RoomSummary;
  onPress: () => void;
}

/** One row in the active-rooms list: name, occupancy, access, status. */
export function RoomListItem({ room, onPress }: Props) {
  const t = useT();
  const full = room.members >= room.capacity;
  return (
    <Card padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ListItem
          title={room.name}
          subtitle={`${t('multiplayer.roomListItem.people', { count: room.members, members: room.members, capacity: room.capacity })} · ${ACCESS_LABEL[room.access]}${room.eventId ? ` · ${t('multiplayer.roomListItem.event')}` : ''}`}
          trailing={
            full ? <Badge label={t('common.shared.full')} /> : room.status === 'locked' ? <Badge label={t('common.shared.locked')} /> : <Text tone="accent">{t('common.shared.join')}</Text>
          }
          onPress={onPress}
        />
      </View>
    </Card>
  );
}
