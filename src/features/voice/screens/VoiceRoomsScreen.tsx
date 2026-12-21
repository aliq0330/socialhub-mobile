import { View } from 'react-native';

import { Notice, QueryBoundary, Screen } from '@/shared/components';

import { RoomCard } from '../components/RoomCard';
import { useActiveRooms } from '../hooks/useVoiceRooms';
import { useT } from '@/core/i18n';

export function VoiceRoomsScreen() {
  const t = useT();
  const query = useActiveRooms();
  return (
    <Screen gap={12} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Notice tone="warning" icon="mic" message={t('voice.voiceRoomsScreen.demoRoomsLiveAudioArrives')} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        emptyTitle={t('common.shared.liveRooms')}
        emptyDescription={t('voice.voiceRoomsScreen.roomsAppearHereSoonSomeone')}
        emptyIcon="mic-off-outline"
      >
        {(rooms) => (
          <View style={{ gap: 12 }}>
            {rooms.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </View>
        )}
      </QueryBoundary>
    </Screen>
  );
}
