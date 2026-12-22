import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { venueCardArt } from '@/core/venueArt';
import { ROUTES } from '@/core/config';
import { useNoSwipeBack } from '@/core/navigation';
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
} from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';

import { EventFeed } from '../components/EventFeed';
import { InteractionPanel } from '../components/InteractionPanel';
import { ParticipantList } from '../components/ParticipantList';
import { PhasePanel } from '../components/PhasePanel';
import { VenueSceneView } from '../components/VenueSceneView';
import { evaluatePermission, getRole, type RoomView, type VenueDefinition } from '../engine';
import { useRoomEvents, useRoomHeartbeat, useVenueActions, useVenueDefinition, useVenueRoom } from '../hooks';
import { useT } from '@/core/i18n';

const MEDIA_KEYS = { none: 'venues.mediaRequirement.none', optional: 'venues.mediaRequirement.optional', required: 'venues.mediaRequirement.required' } as const;

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  gap: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm },
});

function RoomHeader({ definition, room }: { definition: VenueDefinition; room: RoomView }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const accent = useAccentColor(definition.visual.accent);
  const phase = definition.phases?.phases.find((p) => p.id === room.phase);
  const host = room.participants.find((p) => p.userId === room.hostId);
  return (
    <Card padded={false}>
      <GradientCover color={accent} picture={venueCardArt(definition.id)} height={150}>
        <View style={styles.chips}>
          {phase ? <Badge label={phase.label} icon="radio-button-on-outline" tone="primary" /> : null}
          {room.status === 'locked' ? <Badge label={t('common.shared.locked')} icon="lock-closed" tone="warning" /> : null}
        </View>
      </GradientCover>
      <View style={{ padding: 16, gap: 6 }}>
        <Text variant="title">{room.config.title}</Text>
        <Text variant="caption" tone="secondary">
          {definition.name}
          {host ? t('venues.roomHeader.hosted', { displayName: host.displayName }) : ''}
        </Text>
        <View style={styles.row}>
          <Icon name="people-outline" size={14} tone="secondary" />
          <Text variant="captionStrong" tone="secondary">
            {room.participantCount}/{room.capacity}
          </Text>
          {room.dataSource.simulated ? (
            <Badge label={t('venues.roomHeader.simulatedRealUsers', { simulatedCount: room.simulatedCount, participantCount: room.participantCount })} icon="flask-outline" />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/** A room as seen by someone inside it (or previewing it). */
export function VenueRoomScreen({ roomId }: { roomId: string }) {
  const t = useT();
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
  // the room closes with its X button only (no swipe back)
  useNoSwipeBack();
  const closeHeader = (
    <Stack.Screen
      options={{
        headerBackVisible: false,
        headerLeft: () => (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.venues))} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} hitSlop={10}>
            <Icon name="close" size={24} />
          </Pressable>
        ),
      }}
    />
  );

  if (roomQuery.isPending) return <Screen scroll={false}><LoadingState layout="list" count={2} /></Screen>;
  if (roomQuery.isError) return <Screen scroll={false}><ErrorState onRetry={() => void roomQuery.refetch()} /></Screen>;
  if (!room || !definition) {
    return (
      <Screen scroll={false}>
        <EmptyState
          icon="business-outline"
          title={t('venues.venueRoomScreen.roomClosed')}
          description={t('venues.venueRoomScreen.mayEndedWereRemoved')}
          actionLabel={t('venues.venueRoomScreen.browsePlaces')}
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
    if (!result.ok) setError(result.error?.message ?? t('venues.venueRoomScreen.somethingWentWrong'));
    setBusy(false);
  };

  return (
    <Screen refreshing={roomQuery.isRefetching} onRefresh={() => void roomQuery.refetch()}>
      {closeHeader}
      <RoomHeader definition={definition} room={room} />

      {!me ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="subheading">{t('venues.venueRoomScreen.room')}</Text>
            <Text variant="body" tone="secondary">
              {t('venues.venueRoomScreen.joinAppearAvatarTakePart')}</Text>
            <Button
              label={t('common.shared.joinRoom')}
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
        <SectionHeader title={t('venues.venueRoomScreen.room2')} subtitle={myRole ? t('venues.venueRoomScreen.youAre', { label: myRole.label }) : undefined} />
        <Card>
          <VenueSceneView definition={definition} room={room} highlightUserId={me?.userId} />
        </Card>
      </View>

      {me ? (
        <>
          {enterableZones.length > 0 ? (
            <View>
              <SectionHeader title={t('venues.venueRoomScreen.move')} />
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
        <SectionHeader title={t('common.shared.people')} subtitle={t('venues.venueRoomScreen.hereCount', { count: room.participantCount })} />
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
              <Text variant="subheading">{t('common.shared.roomChat')}</Text>
            </View>
            {room.chatChannel ? (
              <Text variant="caption" tone="secondary">
                {t('venues.venueRoomScreen.linkedChannel', { channel: room.chatChannel.channelId })}</Text>
            ) : (
              <Text variant="caption" tone="secondary">
                {t('venues.venueRoomScreen.textChatUnavailableBecauseChat')}</Text>
            )}
          </View>
        </Card>
      ) : null}

      <Card elevated>
        <View style={styles.gap}>
          <Text variant="subheading">{t('venues.venueRoomScreen.audioVideo3D')}</Text>
          <Text variant="caption" tone="secondary">
            {t('venues.venueRoomScreen.mediaSupport', { voice: t(MEDIA_KEYS[definition.features.voice]), video: t(MEDIA_KEYS[definition.features.video]) })} {t('venues.venueRoomScreen.liveAudioVideo3DScene')}
          </Text>
        </View>
      </Card>

      {eventsQuery.data ? <EventFeed events={eventsQuery.data} room={room} definition={definition} /> : null}

      {me ? (
        <View style={styles.gap}>
          {canModerate ? (
            <View style={styles.chips}>
              <Button
                label={room.status === 'locked' ? t('venues.venueRoomScreen.unlockRoom') : t('venues.venueRoomScreen.lockRoom')}
                icon={room.status === 'locked' ? 'lock-open-outline' : 'lock-closed-outline'}
                variant="secondary"
                compact
                onPress={() => void guard(() => actions.moderate(roomId, { type: room.status === 'locked' ? 'unlock' : 'lock' }))}
              />
              {isHost ? (
                <Button
                  label={t('venues.venueRoomScreen.closeRoom')}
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
            label={t('common.shared.leaveRoom')}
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
