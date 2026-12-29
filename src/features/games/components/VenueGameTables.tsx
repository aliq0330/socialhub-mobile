import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Icon, ListItem, Notice, Text, type IconName } from '@/shared/components';

import { useOffered } from '../hooks/offered';
import { GAME_MANIFESTS } from '../engine/catalog';
import type { GameRoom } from '../engine/types';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gameName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.md },
  games: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

const venueKey = (venueRoomId: string) => [...gameKeys.all, 'venue', venueRoomId] as const;

/**
 * The game tables of the virtual venue room the user is standing in: open tables (join or go back to one) and buttons to open
 * a new one. Venue and game stay separate: this only lists and joins rooms of the normal game engine that the server linked
 * to this venue room. The server checks on every call that the user is in the venue right now. Refreshes every 5 s while shown
 * (no extra realtime traffic).
 */
export function VenueGameTables({ venueRoomId, onLeaveVenueView, timeUp = false }: { venueRoomId: string; onLeaveVenueView?: () => void; /** The room's time is over: no further table. */ timeUp?: boolean }) {
  const t = useT();
  const offered = useOffered(GAME_MANIFESTS);
  const styles = useStyles(createStyles);
  const me = useCurrentUserId();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tables = useQuery({
    queryKey: venueKey(venueRoomId),
    queryFn: async () => unwrap(await gamesService.venueRooms(venueRoomId)),
    enabled: me !== null && gamesService.source !== 'unavailable',
    refetchInterval: 5_000,
  });

  if (gamesService.source === 'unavailable') return <Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} />;

  const open = (roomId: string) => {
    onLeaveVenueView?.();
    router.push(ROUTES.gameRoom(roomId));
  };

  const join = async (room: GameRoom) => {
    // Already in it (the server only gives the venue link to joined players): just open it.
    if (room.venueRoomId) return open(room.id);
    setBusy(room.id);
    setError(null);
    const r = await gamesService.joinVenueRoom(room.id);
    setBusy(null);
    void client.invalidateQueries({ queryKey: gameKeys.all });
    if (r.ok) open(r.value);
    else setError(r.error.message);
  };

  const list = tables.data ?? [];
  return (
    <View style={styles.wrap}>
      {error ? <Notice tone="error" message={error} /> : null}
      {tables.isError ? <Notice tone="error" message={tables.error instanceof Error ? tables.error.message : t('games.errors.unknown')} /> : null}
      {tables.isSuccess && list.length === 0 ? <Text variant="body" tone="secondary">{t('games.venue.empty')}</Text> : null}
      {list.map((room) => {
        const joined = room.venueRoomId !== null;
        const playing = room.status === 'in_progress';
        return (
          <ListItem
            key={room.id}
            title={room.name}
            subtitle={`${gameName(room.gameId)} · ${t('games.home.roomPlayers', { count: room.players, max: room.maxPlayers })}`}
            leading={<Icon name={(GAME_MANIFESTS.find((m) => m.id === room.gameId)?.icon ?? 'game-controller-outline') as IconName} size={26} tone="primary" />}
            trailing={
              joined ? (
                <Button label={t('games.venue.open')} compact onPress={() => open(room.id)} />
              ) : playing ? (
                <Badge label={t('games.venue.playing')} />
              ) : room.players >= room.maxPlayers ? (
                <Badge label={t('games.venue.full')} />
              ) : (
                <Button label={t('games.venue.join')} compact variant="secondary" loading={busy === room.id} onPress={() => void join(room)} />
              )
            }
          />
        );
      })}
      {timeUp ? <Notice tone="warning" message={t('games.venue.timeUp')} /> : null}
      {timeUp ? null : <Text variant="captionStrong" tone="secondary">{t('games.venue.newTable')}</Text>}
      {timeUp ? null : <View style={styles.games}>
        {offered.map((m) => (
          <Button
            key={m.id}
            label={gameName(m.id)}
            icon={m.icon as IconName}
            compact
            variant="secondary"
            onPress={() => {
              onLeaveVenueView?.();
              router.push(ROUTES.gameNewAtVenue(m.id, venueRoomId));
            }}
          />
        ))}
      </View>}
    </View>
  );
}
