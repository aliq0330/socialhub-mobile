import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { HorizontalList, QueryBoundary, SectionHeader } from '@/shared/components';
import { View } from 'react-native';

import { useActiveRooms } from '../hooks/useVoiceRooms';

import { RoomCard } from './RoomCard';
import { useT } from '@/core/i18n';

export function ActiveRoomsSection() {
  const t = useT();
  const query = useActiveRooms();
  return (
    <View>
      <SectionHeader
        title={t('common.shared.activeRooms')}
        subtitle={t('voice.activeRoomsSection.liveRightNow')}
        actionLabel={t('common.shared.seeAll')}
        onActionPress={() => router.push(ROUTES.voiceRooms)}
      />
      <QueryBoundary
        query={query}
        emptyTitle={t('common.shared.liveRooms')}
        emptyDescription={t('voice.activeRoomsSection.checkBackSoonRoomsStart')}
        emptyIcon="mic-off-outline"
      >
        {(rooms) => (
          <HorizontalList data={rooms} keyExtractor={(r) => r.id} renderItem={(room) => <RoomCard room={room} />} />
        )}
      </QueryBoundary>
    </View>
  );
}
