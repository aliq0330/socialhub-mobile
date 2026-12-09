import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/shared/components';

import { RoomListItem } from '../components/RoomListItem';
import { useRooms } from '../hooks';
import { useT } from '@/core/i18n';

/** Every active room of one venue. */
export function RoomsListScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const rooms = useRooms(venueId);
  return (
    <Screen refreshing={rooms.isRefetching} onRefresh={() => void rooms.refetch()}>
      {rooms.isPending ? <LoadingState /> : null}
      {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
      {rooms.isSuccess && rooms.data.length === 0 ? <EmptyState title={t('multiplayer.roomsListScreen.activeRooms')} description={t('multiplayer.roomsListScreen.createOneVenuePage')} /> : null}
      {rooms.isSuccess ? (
        <View style={{ gap: 12 }}>
          {rooms.data.map((r) => (
            <RoomListItem key={r.id} room={r} onPress={() => router.push(ROUTES.worldJoin(r.id))} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
