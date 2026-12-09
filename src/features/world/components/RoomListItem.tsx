import { View } from 'react-native';

import { Badge, Card, ListItem, Text } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';

const ACCESS_LABEL: Record<RoomSummary['access'], string> = { public: 'Public', friends: 'Friends', invite: 'Invite only', password: 'Password' };

interface Props {
  room: RoomSummary;
  onPress: () => void;
}

/** One row in the active-rooms list: name, occupancy, access, status. */
export function RoomListItem({ room, onPress }: Props) {
  const full = room.members >= room.capacity;
  return (
    <Card padded={false}>
      <View style={{ paddingHorizontal: 16 }}>
        <ListItem
          title={room.name}
          subtitle={`${room.members}/${room.capacity} people · ${ACCESS_LABEL[room.access]}${room.eventId ? ' · Event' : ''}`}
          trailing={
            full ? <Badge label="Full" /> : room.status === 'locked' ? <Badge label="Locked" /> : <Text tone="accent">Join</Text>
          }
          onPress={onPress}
        />
      </View>
    </Card>
  );
}
