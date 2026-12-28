import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Button } from '@/shared/components';

import type { RoomSummary } from '../engine/ports';

/** The way into a room of a list: through the door, with a code, or as a spectator when it is full. */
export function RoomWay({ room, strong = false }: { room: RoomSummary; strong?: boolean }) {
  const t = useT();
  const go = (watch: boolean) => router.push({ pathname: ROUTES.worldJoin(room.id), params: { v: room.venueId, ...(watch ? { watch: '1' } : {}) } });
  if (room.status === 'locked') return <Button label={t('common.shared.locked')} variant="secondary" compact disabled />;
  if (room.access === 'invite') return <Button label={t('multiplayer.roomsListScreen.enterCode')} variant="secondary" compact onPress={() => router.push(ROUTES.worldCode)} />;
  if (room.members >= room.capacity) {
    const free = (room.watchers ?? 0) < (room.watchMax ?? 0);
    // the page behind "full" offers to say when a place is free
    return <Button label={free ? t('multiplayer.watch.watch') : t('common.shared.full')} icon={free ? 'eye' : undefined} variant="secondary" compact onPress={() => go(free)} />;
  }
  return <Button label={room.access === 'password' ? t('multiplayer.roomsListScreen.enterPassword') : t('multiplayer.worldVenueScreen.enter')} variant={strong && room.access !== 'password' ? 'primary' : 'secondary'} compact onPress={() => go(false)} />;
}
