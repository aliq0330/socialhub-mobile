import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Text } from '@/shared/components';

import {
  evaluatePermission,
  listAvailableInteractions,
  type Participant,
  type Result,
  type RoomView,
  type VenueDefinition,
} from '../engine';
import type { IconName } from '@/shared/components';
import { useT } from '@/core/i18n';

interface InteractionPanelProps {
  definition: VenueDefinition;
  room: RoomView;
  me: Participant | undefined;
  onInteract: (interactionId: string, targetId?: string) => Promise<Result<unknown>>;
}

/** Interaction buttons the current role may use in the current zone and phase. */
export function InteractionPanel({ definition, room, me, onInteract }: InteractionPanelProps) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const can = (permission: string) => evaluatePermission(definition, { status: room.status, phase: room.phase }, me, permission);
  const available = listAvailableInteractions(definition, me, can);

  // Participant-targeted interactions pick the first other person (a full target picker comes later).
  const otherId = room.participants.find((p) => p.userId !== me.userId)?.userId;

  return (
    <Card>
      <View style={{ gap: 12 }}>
        <Text variant="overline" tone="secondary">
          {t('common.shared.interactions')}</Text>
        {available.length === 0 ? (
          <Text variant="caption" tone="secondary">
            {t('venues.interactionPanel.nothingDoWhereTryMoving')}</Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {available.map((interaction) => (
              <Button
                key={interaction.id}
                label={interaction.label}
                icon={interaction.icon as IconName}
                variant="secondary"
                compact
                disabled={interaction.target === 'participant' && !otherId}
                onPress={async () => {
                  setError(null);
                  const result = await onInteract(interaction.id, interaction.target === 'participant' ? otherId : undefined);
                  if (!result.ok) setError(result.error.message);
                }}
              />
            ))}
          </View>
        )}
        {error ? (
          <Text variant="caption" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
