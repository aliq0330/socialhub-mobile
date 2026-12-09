import { View } from 'react-native';

import { Card, Text } from '@/shared/components';

import type { RoomView, VenueDefinition, VenueEvent } from '../engine';
import { describeEvent } from '../utils';

export function EventFeed({ events, room, definition }: { events: VenueEvent[]; room: RoomView; definition: VenueDefinition }) {
  const nameOf = (userId?: string) => room.participants.find((p) => p.userId === userId)?.displayName ?? 'Someone';
  const recent = [...events].reverse().slice(0, 8);
  return (
    <Card>
      <View style={{ gap: 6 }}>
        <Text variant="overline" tone="secondary">
          Room activity
        </Text>
        {recent.length === 0 ? (
          <Text variant="caption" tone="secondary">
            Nothing has happened yet.
          </Text>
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
