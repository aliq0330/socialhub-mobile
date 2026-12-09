import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { EVENT_KINDS, eventAction, eventTimeLabel, isFull } from '../engine/worldEvents';
import { useWorldContext, useWorldEvents } from '../hooks';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const } });

/** One event: details, who is going, and the action that fits (RSVP / start / enter / end). */
export function EventDetailScreen({ eventId }: { eventId: string }) {
  const styles = useStyles(createStyles);
  const { services, me } = useWorldContext();
  const events = useWorldEvents(false);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ev = events.data?.find((e) => e.id === eventId);

  if (events.isPending) return <LoadingState />;
  if (!ev) return <ErrorState message="This event is no longer available." />;

  const kind = EVENT_KINDS.find((k) => k.id === ev.kind);
  const action = eventAction(ev, me.userId, Date.now());
  const refresh = () => qc.invalidateQueries({ queryKey: ['world'] });

  const run = async (fn: () => Promise<{ ok: true; value?: unknown } | { ok: false; message: string }>, then?: (value: unknown) => void) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setError(r.message);
    await refresh();
    then?.(r.value);
  };

  const enterRoom = async (roomId: string) => {
    const j = await services.rooms.joinRoom(roomId);
    if (!j.ok) return setError(j.message);
    router.push(ROUTES.worldJoin(roomId));
  };

  return (
    <Screen title={`${kind?.icon ?? ''} ${ev.title}`} subtitle={eventTimeLabel(ev, Date.now())}>
      <View style={styles.gap}>
        <View style={styles.row}>
          <Badge label={kind?.label ?? ev.kind} />
          <Badge label={`${ev.goingCount}/${ev.maxParticipants} going`} />
          <Badge label={ev.access === 'public' ? 'Public' : ev.access === 'friends' ? 'Friends' : 'Invite only'} />
          {ev.status === 'live' ? <Badge label="Live" tone="primary" /> : null}
        </View>
        {ev.description ? <Text>{ev.description}</Text> : null}
        <Text tone="muted">Hosted by @{ev.ownerUsername}</Text>
        <Text tone="muted">
          {new Date(ev.startsAt).toLocaleString()} – {new Date(ev.endsAt).toLocaleTimeString()}
        </Text>
        {error ? <Notice tone="error" title="Could not do that" message={error} /> : null}
        {action === 'rsvp' ? <Button label={isFull(ev) ? 'Event is full' : "I'm going"} disabled={isFull(ev)} loading={busy} onPress={() => void run(() => services.events.rsvp(ev.id, true))} /> : null}
        {action === 'wait' ? <Notice tone="info" title="Not started yet" message={ev.ownerId === me.userId ? 'You can start the event 15 minutes before it begins.' : "You are going. You can enter when the host starts the event."} /> : null}
        {action === 'start' ? (
          <Button
            label="Start the event"
            icon="play-outline"
            loading={busy}
            onPress={() =>
              void run(
                () => services.events.start(ev.id),
                (roomId) => typeof roomId === 'string' && router.push(ROUTES.worldRoom(roomId)),
              )
            }
          />
        ) : null}
        {action === 'enter' && ev.roomId ? <Button label="Enter the event" icon="enter-outline" loading={busy} onPress={() => void run(() => services.events.enter(ev.id), (roomId) => typeof roomId === 'string' && void enterRoom(roomId))} /> : null}
        {ev.ownerId === me.userId && ev.status !== 'ended' ? (
          <Button label={ev.status === 'live' ? 'End the event' : 'Cancel the event'} variant="secondary" loading={busy} onPress={() => void run(() => services.events.end(ev.id, ev.status !== 'live'), () => router.back())} />
        ) : null}
      </View>
    </Screen>
  );
}
