import { router } from 'expo-router';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import type { ChatMessageCardProps } from '@/features/chat/public';
import { useVenueTypes } from '@/features/venues';
import { Button, Text } from '@/shared/components';

import { useRooms } from '../hooks/useRooms';

/** A room invite inside a chat: the venue's picture, the room, how full it is, and the way in. `gameId` carries the venue. */
export function RoomInviteCard({ roomId, gameId: venueId }: ChatMessageCardProps) {
  const t = useT();
  const { colors } = useTheme();
  const venues = useVenueTypes();
  const rooms = useRooms(venueId);
  const room = rooms.data?.find((r) => r.id === roomId);
  const venue = venues.find((v) => v.definition.id === venueId)?.definition.name ?? venueId;
  return (
    <View style={{ width: 250, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface }}>
      <Image source={venueCardArt(venueId)} resizeMode="cover" accessibilityLabel={venue} accessible style={{ width: 250, height: 120 }} />
      <View style={{ padding: 12, gap: 10 }}>
        <View>
          <Text variant="bodyStrong" numberOfLines={1}>
            {t('multiplayer.roomInvite.title', { venue })}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>
            {room && room.capacity !== undefined ? t('multiplayer.roomInvite.people', { current: room.members, capacity: room.capacity }) : rooms.isSuccess ? t('multiplayer.roomInvite.closed') : venue}
          </Text>
        </View>
        <Button label={t('multiplayer.roomInvite.join')} compact disabled={rooms.isSuccess && !room} onPress={() => router.push(ROUTES.worldJoin(roomId))} />
      </View>
    </View>
  );
}
