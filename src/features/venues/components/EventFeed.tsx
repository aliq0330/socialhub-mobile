import { View } from 'react-native';

import { Card, Text } from '@/shared/components';

import type { RoomView, VenueDefinition, VenueEvent } from '../engine';
import { describeEvent } from '../utils';
import { useT } from '@/core/i18n';

export function EventFeed({ events, room, definition }: { events: VenueEvent[]; room: RoomView; definition: VenueDefinition }) {
  const t = useT();
  const nameOf = (userId?: string) => room.participants.find((p) => p.userId === userId)?.displayName ?? t('venues.eventFeed.someone');
  const recent = [...events].reverse().slice(0, 8);
  return (
    <Card>
      <View style={{ gap: 6 }}>
        <Text variant="overline" tone="secondary">
          {t('venues.eventFeed.roomActivity')}</Text>
        {recent.length === 0 ? (
          <Text variant="caption" tone="secondary">
            {t('venues.eventFeed.nothingHappenedYet')}</Text>
        ) : (
          recent.map((event) => (
            <Text key={event.id} variant="caption" tone="secondary">
              • {describeEvent(event, nameOf, definition)}
            </Text>
          ))
        )}
      </View>
    </Card>
  );
}
