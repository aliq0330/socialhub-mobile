import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Badge, Button, EmptyState, ErrorState, LoadingState, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { RoomListItem } from '../components/RoomListItem';
import { worldLayouts } from '../layouts';
import { useRooms, useWorldContext } from '../hooks';
import { useWorldSessionStore } from '../store/worldSessionStore';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md }, row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const } });

/** Venue detail + its active rooms, quick join and create. */
export function WorldVenueScreen({ venueId }: { venueId: string }) {
  const styles = useStyles(createStyles);
  const { services, me } = useWorldContext();
  const types = useVenueTypes();
  const def = types.find((t) => t.definition.id === venueId)?.definition;
  const layout = worldLayouts.get(venueId);
  const rooms = useRooms(venueId);
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!def || !layout) return <ErrorState message="This place does not exist." />;

  const quickJoin = async () => {
    setBusy(true);
    setError(null);
    const r = await services.rooms.quickJoin(venueId, layout.capacity.default, `${me.displayName}'s ${def.name}`);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setJoined(r.value);
    router.push(ROUTES.worldRoom(r.value.room.id));
  };

  return (
    <Screen title={def.name} subtitle={def.visual.tagline} refreshing={rooms.isRefetching} onRefresh={() => void rooms.refetch()}>
      <Text tone="secondary">{def.description}</Text>
      <View style={styles.row}>
        <Badge label={`Default ${layout.capacity.default} · max ${layout.capacity.max}`} />
        <Badge label={`${layout.seats.length} seats`} />
        <Badge label={`${layout.interactionPoints.length} points of interest`} />
      </View>
      {error ? <Notice tone="error" title="Could not join" message={error} /> : null}
      <View style={styles.row}>
        <Button label="Join any room" icon="flash-outline" loading={busy} onPress={() => void quickJoin()} />
        <Button label="Create a room" icon="add-circle-outline" variant="secondary" onPress={() => router.push(ROUTES.worldCreate(venueId))} />
      </View>
      <SectionHeader title="Active rooms" subtitle="Updates every few seconds" actionLabel="All" onActionPress={() => router.push(ROUTES.worldRooms(venueId))} />
      {rooms.isPending ? <LoadingState /> : null}
      {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
      {rooms.isSuccess && rooms.data.length === 0 ? <EmptyState title="No rooms yet" description="Be the first: create a room or join any room." /> : null}
      {rooms.isSuccess ? (
        <View style={styles.gap}>
          {rooms.data.slice(0, 5).map((r) => (
            <RoomListItem key={r.id} room={r} onPress={() => router.push(ROUTES.worldJoin(r.id))} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
