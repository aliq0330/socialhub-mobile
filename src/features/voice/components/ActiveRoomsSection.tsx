import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';
import { View } from 'react-native';

import { useActiveRooms } from '../hooks/useVoiceRooms';

import { RoomCard } from './RoomCard';

export function ActiveRoomsSection() {
  const query = useActiveRooms();
  return (
    <View>
      <SectionHeader
        title="Active rooms"
        subtitle="Live right now"
        actionLabel="See all"
        onActionPress={() => router.push(ROUTES.voiceRooms)}
      />
      <QueryBoundary
        query={query}
        emptyTitle="No live rooms"
        emptyDescription="Check back soon, rooms start throughout the day."
        emptyIcon="mic-off-outline"
      >
        {(rooms) => (
          <HorizontalList data={rooms} keyExtractor={(r) => r.id} renderItem={(room) => <RoomCard room={room} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
