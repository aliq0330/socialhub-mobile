import { useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, Card, Text } from '@/shared/components';

import { evaluatePermission, type PhaseId, type Participant, type Result, type RoomView, type VenueDefinition } from '../engine';
import { useT } from '@/core/i18n';

interface PhasePanelProps {
  definition: VenueDefinition;
  room: RoomView;
  me: Participant | undefined;
  onSetPhase: (phaseId: PhaseId) => Promise<Result<unknown>>;
}

/** State machine of the venue: ceremony steps, movie session, court session... */
export function PhasePanel({ definition, room, me, onSetPhase }: PhasePanelProps) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const phases = definition.phases;
  if (!phases || !room.phase) return null;

  const current = phases.phases.find((p) => p.id === room.phase);
  const next = (current?.next ?? [])
    .map((id) => phases.phases.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => !!p);

  return (
    <Card>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="overline" tone="secondary">
            {t('venues.phasePanel.currentState')}</Text>
          <Badge label={current?.label ?? room.phase} tone="primary" icon="radio-button-on-outline" />
        </View>
        {next.length === 0 ? (
          <Text variant="caption" tone="secondary">
            {t('venues.phasePanel.finalState')}</Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {next.map((phase) => {
              const allowed = evaluatePermission(definition, { status: room.status, phase: room.phase }, me, phase.permission ?? 'phase.control');
              return (
                <Button
                  key={phase.id}
                  label={t('venues.phasePanel.go', { label: phase.label })}
                  variant="secondary"
                  compact
                  disabled={!allowed.ok}
                  onPress={async () => {
                    setError(null);
                    const result = await onSetPhase(phase.id);
                    if (!result.ok) setError(result.error.message);
                  }}
                />
              );
            })}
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
