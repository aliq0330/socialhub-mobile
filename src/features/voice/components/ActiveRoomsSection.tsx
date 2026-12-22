import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Card, IconBox, QueryBoundary, SectionHeader, Text } from '@/shared/components';

import { useActiveRooms } from '../hooks/useVoiceRooms';

/** Home contribution: the busiest voice room as one row with a join button. */
export function ActiveRoomsSection() {
  const t = useT();
  const { colors } = useTheme();
  const query = useActiveRooms();
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('voice.home.title')} actionLabel={t('home.links.all')} onActionPress={() => router.push(ROUTES.voiceRooms)} />
      <QueryBoundary
        query={query}
        loadingLayout="list"
        loadingCount={1}
        emptyTitle={t('common.shared.liveRooms')}
        emptyDescription={t('voice.activeRoomsSection.checkBackSoonRoomsStart')}
        emptyIcon="mic-off-outline"
      >
        {(rooms) => {
          const room = rooms[0]!;
          return (
            <Card style={{ padding: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 8 }}>
                <IconBox icon="mic" color={colors.accents[0]} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>{room.title}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>{t('voice.home.talking', { count: room.listenerCount })}</Text>
                </View>
                <Button compact label={t('common.shared.join')} onPress={() => router.push(ROUTES.room(room.id))} />
              </View>
            </Card>
          );
        }}
      </QueryBoundary>
    </View>
  );
}
