import { View } from 'react-native';

import { DemoDataNotice, QueryBoundary, Screen } from '@/shared/components';

import { RoomCard } from '../components/RoomCard';
import { useActiveRooms } from '../hooks/useVoiceRooms';

export function VoiceRoomsScreen() {
  const query = useActiveRooms();
  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <DemoDataNotice message="Demo rooms. Live audio arrives in a later phase (it needs a development build)." />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle="No live rooms"
        emptyDescription="Rooms will appear here as soon as someone goes live."
        emptyIcon="mic-off-outline"
      >
        {(rooms) => (
          <View style={{ gap: 12 }}>
            {rooms.map((room) => (
              <RoomCard key={room.id} room={room} fullWidth />
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
