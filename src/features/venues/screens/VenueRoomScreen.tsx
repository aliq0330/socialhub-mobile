import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  GradientCover,
  Icon,
  LoadingState,
  Screen,
  SectionHeader,
  Text,
  type IconName,
} from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { EventFeed } from '../components/EventFeed';
import { InteractionPanel } from '../components/InteractionPanel';
import { ParticipantList } from '../components/ParticipantList';
import { PhasePanel } from '../components/PhasePanel';
import { VenueSceneView } from '../components/VenueSceneView';
import { evaluatePermission, getRole, type RoomView, type VenueDefinition } from '../engine';
import { useRoomEvents, useRoomHeartbeat, useVenueActions, useVenueDefinition, useVenueRoom } from '../hooks';

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  gap: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
});

function RoomHeader({ definition, room }: { definition: VenueDefinition; room: RoomView }) {
  const styles = useStyles(createStyles);
  const accent = useAccentColor(definition.visual.accent);
  const phase = definition.phases?.phases.find((p) => p.id === room.phase);
  const host = room.participants.find((p) => p.userId === room.hostId);
  return (
    <Card padded={false}>
      <GradientCover color={accent} icon={definition.visual.icon as IconName} height={110}>
        <View style={styles.chips}>
          {phase ? <Badge label={phase.label} icon="radio-button-on-outline" tone="primary" /> : null}
          {room.status === 'locked' ? <Badge label="Locked" icon="lock-closed" tone="warning" /> : null}
        </View>
      </GradientCover>
      <View style={{ padding: 16, gap: 6 }}>
        <Text variant="title">{room.config.title}</Text>
        <Text variant="caption" tone="secondary">
          {definition.name}
          {host ? ` · hosted by ${host.displayName}` : ''}
        </Text>
        <View style={styles.row}>
          <Icon name="people-outline" size={14} tone="secondary" />
          <Text variant="captionStrong" tone="secondary">
            {room.participantCount}/{room.capacity}
          </Text>
          {room.dataSource.simulated ? (
            <Badge label={`Simulated · ${room.simulatedCount} of ${room.participantCount} are not real users`} icon="flask-outline" />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/** A room as seen by someone inside it (or previewing it). */
export function VenueRoomScreen({ roomId }: { roomId: string }) {
  const styles = useStyles(createStyles);
  const roomQuery = useVenueRoom(roomId);
  const eventsQuery = useRoomEvents(roomId);
  const actions = useVenueActions();
  const room = roomQuery.data ?? null;
  const definition = useVenueDefinition(room?.venueTypeId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const me = room?.participants.find((p) => p.userId === actions.identity.userId);
  useRoomHeartbeat(roomId, !!me);

  if (roomQuery.isPending) return <Screen scroll={false}><LoadingState layout="list" count={2} /></Screen>;
  if (roomQuery.isError) return <Screen scroll={false}><ErrorState onRetry={() => void roomQuery.refetch()} /></Screen>;
  if (!room || !definition) {
    return (
      <Screen scroll={false}>
        <EmptyState
          icon="business-outline"
          title="This room is closed"
          description="It may have ended, or you were removed."
          actionLabel="Browse places"
          onAction={() => router.replace(ROUTES.venues)}
        />
      </Screen>
    );
  }

  const state = { status: room.status, phase: room.phase };
  const myRole = me ? getRole(definition, me.roleId) : undefined;
  const canModerate = evaluatePermission(definition, state, me, 'room.moderate').ok;
  const isHost = me?.userId === room.hostId;
  const enterableZones = me
    ? definition.zones.filter(
        (z) =>
          z.id !== me.zoneId &&
          (!z.allowedRoles || z.allowedRoles.includes(me.roleId)) &&
          (z.capacity === undefined || (room.zoneOccupancy[z.id] ?? 0) < z.capacity),
      )
    : [];

  const guard = async (run: () => Promise<{ ok: boolean; error?: { message: string } }>) => {
    setBusy(true);
    setError(null);
    const result = await run();
    if (!result.ok) setError(result.error?.message ?? 'Something went wrong.');
    setBusy(false);
  };

  return (
    <Screen refreshing={roomQuery.isRefetching} onRefresh={() => void roomQuery.refetch()}>
      <RoomHeader definition={definition} room={room} />

      {!me ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="subheading">You are not in this room</Text>
            <Text variant="body" tone="secondary">
              Join to appear with your avatar and take part.
            </Text>
            <Button
              label="Join room"
              icon="enter-outline"
              fullWidth
              loading={busy}
              onPress={() =>
                void guard(async () => {
                  const result = await actions.joinRoom(roomId);
                  return result.ok ? { ok: true } : { ok: false, error: result.error };
                })
              }
            />
            {error ? (
              <Text variant="caption" tone="danger" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}

      <View>
        <SectionHeader title="In the room" subtitle={myRole ? `You are: ${myRole.label}` : undefined} />
        <Card>
          <VenueSceneView definition={definition} room={room} highlightUserId={me?.userId} />
        </Card>
      </View>

      {me ? (
        <>
          {enterableZones.length > 0 ? (
            <View>
              <SectionHeader title="Move to" />
              <View style={styles.chips}>
                {enterableZones.map((zone) => (
                  <Chip key={zone.id} label={zone.label} icon="walk-outline" onPress={() => void guard(() => actions.moveToZone(roomId, zone.id))} />
                ))}
              </View>
            </View>
          ) : null}

          <InteractionPanel
            definition={definition}
            room={room}
            me={me}
            onInteract={(interactionId, targetId) => actions.interact(roomId, interactionId, targetId)}
          />
          <PhasePanel definition={definition} room={room} me={me} onSetPhase={(phaseId) => actions.setPhase(roomId, phaseId)} />
        </>
      ) : null}

      <View>
        <SectionHeader title="People" subtitle={`${room.participantCount} here`} />
        <ParticipantList
          definition={definition}
          room={room}
          meId={actions.identity.userId}
          onAssignRole={(targetId, roleId) => actions.assignRole(roomId, targetId, roleId)}
          onModerate={(action) => actions.moderate(roomId, action)}
        />
      </View>

      {definition.features.textChat ? (
        <Card>
          <View style={styles.gap}>
            <View style={styles.row}>
              <Icon name="chatbubbles-outline" size={18} tone="accent" />
              <Text variant="subheading">Room chat</Text>
            </View>
            {room.chatChannel ? (
              <Text variant="caption" tone="secondary">
                Linked to a channel in the Chat module ({room.chatChannel.channelId}). Sending and reading messages is not
                implemented yet.
              </Text>
            ) : (
              <Text variant="caption" tone="secondary">
                Text chat is unavailable because the Chat module is turned off.
              </Text>
            )}
          </View>
        </Card>
      ) : null}

      <Card elevated>
        <View style={styles.gap}>
          <Text variant="subheading">Audio, video and 3D</Text>
          <Text variant="caption" tone="secondary">
            Voice: {definition.features.voice}. Video: {definition.features.video}. Live audio/video and a 3D scene are planned
            and not part of this build.
          </Text>
        </View>
      </Card>

      {eventsQuery.data ? <EventFeed events={eventsQuery.data} room={room} definition={definition} /> : null}

      {me ? (
        <View style={styles.gap}>
          {canModerate ? (
            <View style={styles.chips}>
              <Button
                label={room.status === 'locked' ? 'Unlock room' : 'Lock room'}
                icon={room.status === 'locked' ? 'lock-open-outline' : 'lock-closed-outline'}
                variant="secondary"
                compact
                onPress={() => void guard(() => actions.moderate(roomId, { type: room.status === 'locked' ? 'unlock' : 'lock' }))}
              />
              {isHost ? (
                <Button
                  label="Close room"
                  icon="close-circle-outline"
                  variant="secondary"
                  compact
                  onPress={() => void guard(() => actions.moderate(roomId, { type: 'close' }))}
                />
              ) : null}
            </View>
          ) : null}
          {error ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label="Leave room"
            icon="exit-outline"
            variant="secondary"
            fullWidth
            loading={busy}
            onPress={() =>
              void guard(async () => {
                const result = await actions.leaveRoom(roomId);
                if (result.ok) router.back();
                return result.ok ? { ok: true } : { ok: false, error: result.error };
              })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}
