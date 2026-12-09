import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { moduleRegistry } from '@/core/modules';
import {
  Badge,
  Button,
  Card,
  DemoDataNotice,
  EmptyState,
  ErrorState,
  GradientCover,
  ListItem,
  LoadingState,
  Screen,
  SectionHeader,
  Text,
  type IconName,
} from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { useStyles, type Theme } from '@/core/theme';
import { useState } from 'react';

import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { CreateRoomForm } from '../components/CreateRoomForm';
import { RoomListItem } from '../components/RoomListItem';
import { computeVenueAvailability, type RoomConfigInput, type VenueDefinition } from '../engine';
import { useAllRooms, useEnterRoom, useVenueActions, useVenueRooms, useVenueType } from '../hooks';
import { venueServices } from '../services';
import { categoryLabel } from '../utils';

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  gap: { gap: t.spacing.md },
});

function mediaLabel(kind: 'none' | 'optional' | 'required', name: string): string | null {
  return kind === 'none' ? null : `${name} ${kind}`;
}

function VenueAbout({ definition }: { definition: VenueDefinition }) {
  const styles = useStyles(createStyles);
  return (
    <>
      <View>
        <SectionHeader title="Roles" subtitle="Who can be in the room" />
        <Card>
          {definition.roles.map((role) => (
            <ListItem
              key={role.id}
              title={role.label}
              subtitle={role.description}
              trailing={
                <Badge
                  label={role.maxCount ? `Max ${role.maxCount}` : role.selectable ? 'Open' : 'Assigned'}
                  tone={role.id === definition.hostRole ? 'primary' : 'neutral'}
                />
              }
            />
          ))}
        </Card>
      </View>
      <View>
        <SectionHeader title="Areas" />
        <View style={styles.chips}>
          {definition.zones.map((zone) => (
            <Badge key={zone.id} label={zone.capacity ? `${zone.label} · ${zone.capacity}` : zone.label} icon={zone.allowedRoles ? 'lock-closed' : undefined} />
          ))}
        </View>
      </View>
      <View>
        <SectionHeader title="Interactions" />
        <View style={styles.chips}>
          {definition.interactions.map((i) => (
            <Badge key={i.id} label={i.label} icon={i.icon as IconName} />
          ))}
        </View>
      </View>
      {definition.phases ? (
        <View>
          <SectionHeader title="Session states" subtitle="Steps the host moves the room through" />
          <View style={styles.chips}>
            {definition.phases.phases.map((p, index) => (
              <Badge key={p.id} label={`${index + 1}. ${p.label}`} />
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}

/** Reusable detail screen: everything shown here comes from the venue's manifest. */
export function VenueDetailScreen({ venueTypeId }: { venueTypeId: string }) {
  const styles = useStyles(createStyles);
  const info = useVenueType(venueTypeId);
  const rooms = useVenueRooms(venueTypeId);
  const allRooms = useAllRooms();
  const actions = useVenueActions();
  const enter = useEnterRoom();
  const accent = useAccentColor(info?.definition.visual.accent ?? 0);
  const [joinError, setJoinError] = useState<string | null>(null);

  if (!info) {
    return (
      <Screen scroll={false}>
        <EmptyState icon="business-outline" title="Venue not found" description="This place is not installed in this build." />
      </Screen>
    );
  }

  const { definition, gate } = info;
  const availability = computeVenueAvailability(definition, rooms.data ?? [], gate, venueServices.dataSource);
  const features = [
    definition.features.textChat ? 'Text chat' : null,
    mediaLabel(definition.features.voice, 'Voice'),
    mediaLabel(definition.features.video, 'Video'),
  ].filter((f): f is string => !!f);

  const open = (roomId: string) => router.push(ROUTES.venueRoom(roomId));

  return (
    <Screen refreshing={rooms.isRefetching} onRefresh={() => { void rooms.refetch(); void allRooms.refetch(); }}>
      <Card padded={false}>
        <GradientCover color={accent} icon={definition.visual.icon as IconName} height={140}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Badge label={categoryLabel(definition.category)} />
            <AvailabilityBadge status={availability.status} />
          </View>
        </GradientCover>
        <View style={{ padding: 16, gap: 12 }}>
          <Text variant="title">{definition.name}</Text>
          <Text variant="body" tone="secondary">
            {definition.description}
          </Text>
          <View style={styles.chips}>
            <Badge label={`${definition.capacity.min}-${definition.capacity.max} people`} icon="people-outline" />
            {features.map((f) => (
              <Badge key={f} label={f} />
            ))}
          </View>
          {!gate.available ? (
            <Text variant="caption" tone="danger">
              {gate.reason}
            </Text>
          ) : (
            <Button
              label={availability.joinableRooms > 0 ? 'Quick join' : 'Open a room'}
              icon="enter-outline"
              fullWidth
              onPress={async () => setJoinError(await enter(() => actions.quickJoin(definition.id)))}
            />
          )}
          {moduleRegistry.isAvailable('world') ? (
            <Button label="Walk around live (beta)" icon="globe-outline" variant="secondary" fullWidth onPress={() => router.push(ROUTES.worldVenue(definition.id))} />
          ) : null}
          {joinError ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {joinError}
            </Text>
          ) : null}
        </View>
      </Card>

      <DemoDataNotice message="Rooms and their participants are simulated in this build. Voice, video and 3D scenes are not implemented yet." />

      <View>
        <SectionHeader title="Rooms" subtitle={`${availability.joinableRooms} open now`} />
        {rooms.isPending ? <LoadingState layout="list" count={2} /> : null}
        {rooms.isError ? <ErrorState onRetry={() => void rooms.refetch()} /> : null}
        {rooms.isSuccess && rooms.data.length === 0 ? (
          <EmptyState icon="business-outline" title="No rooms yet" description="Be the first to open one below." />
        ) : null}
        {rooms.data && rooms.data.length > 0 ? (
          <View style={styles.gap}>
            {rooms.data.map((room) => (
              <RoomListItem
                key={room.id}
                room={room}
                phaseLabel={definition.phases?.phases.find((p) => p.id === room.phase)?.label}
                isMine={room.hostId === actions.identity.userId}
                disabled={!gate.available}
                onOpen={() => open(room.id)}
                onJoin={async () => setJoinError(await enter(() => actions.joinRoom(room.id)))}
              />
            ))}
          </View>
        ) : null}
      </View>

      <View>
        <SectionHeader title="Create a room" subtitle="Settings are specific to this venue" />
        <CreateRoomForm
          definition={definition}
          disabled={!gate.available}
          onCreate={(config: RoomConfigInput) => enter(() => actions.createRoom(definition.id, config))}
        />
      </View>

      <VenueAbout definition={definition} />
    </Screen>
  );
}
