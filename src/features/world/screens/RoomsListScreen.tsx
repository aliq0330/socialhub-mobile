import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { useVenueTypes } from '@/features/venues';
import { Badge, Button, Chip, EmptyState, ErrorState, FaceStack, IconBox, IconButton, LoadingState, LoadMore, Screen, SearchField, Text, type BadgeTone } from '@/shared/components';
import { useSettled } from '@/shared/paging';

import { roomTone } from '../engine/discoverOrder';
import type { RoomSummary } from '../engine/ports';
import { minutesLeft, roomTitle } from '../engine/roomClock';
import { useRoomFaces, useRooms } from '../hooks';

type Filter = 'open' | 'friends' | 'mine';

const createStyles = (t: Theme) => ({
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  chips: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  card: { padding: 16, borderRadius: 24, backgroundColor: t.colors.surface },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  foot: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginTop: 12, gap: 8 },
});

/** Every open room of one venue: who is inside, how full it is and the way in. */
export function RoomsListScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const venue = useVenueTypes().find((x) => x.definition.id === venueId)?.definition.name ?? '';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const rooms = useRooms(venueId, { search: useSettled(query), only: filter === 'open' ? undefined : filter });
  const shown = rooms.data?.rooms ?? [];
  const faces = useRoomFaces(venueId, shown.map((r) => r.id));

  const inRoom = (id: string) => faces.data?.[id] ?? [];

  const state = (r: RoomSummary): { label: string; tone: BadgeTone } => {
    if (r.members >= r.capacity) return { label: t('common.shared.full'), tone: 'danger' };
    if (r.status === 'locked') return { label: t('common.shared.locked'), tone: 'warning' };
    if (r.access === 'invite') return { label: t('multiplayer.roomsListScreen.invited'), tone: 'neutral' };
    if (r.access === 'password') return { label: t('multiplayer.roomsListScreen.password'), tone: 'neutral' };
    return { label: t('multiplayer.roomsListScreen.open'), tone: 'live' };
  };

  const action = (r: RoomSummary) => {
    if (r.members >= r.capacity) {
      return <Button label={t('multiplayer.roomsListScreen.wait')} variant="secondary" compact onPress={() => router.push({ pathname: ROUTES.worldJoin(r.id), params: { wait: '1' } })} />;
    }
    if (r.status === 'locked') return <Button label={t('common.shared.locked')} variant="secondary" compact disabled />;
    if (r.access === 'invite') return <Button label={t('multiplayer.roomsListScreen.enterCode')} variant="secondary" compact onPress={() => router.push(ROUTES.worldCode)} />;
    const label = r.access === 'password' ? t('multiplayer.roomsListScreen.enterPassword') : t('common.shared.join');
    return <Button label={label} variant={r.access === 'password' ? 'secondary' : 'primary'} compact onPress={() => router.push(ROUTES.worldJoin(r.id))} />;
  };

  const filters: { id: Filter; label: string }[] = [
    { id: 'open', label: t('multiplayer.roomsListScreen.open') },
    { id: 'friends', label: t('common.shared.friends') },
    { id: 'mine', label: t('multiplayer.roomsListScreen.mine') },
  ];

  return (
    <Screen gap={12} refreshing={rooms.isRefetching} onRefresh={() => void rooms.refetch()}>
      <Stack.Screen
        options={{
          title: t('multiplayer.roomsListScreen.title', { venue }),
          headerRight: () => <IconButton icon="plus" variant="solid" label={t('common.shared.createRoom')} onPress={() => router.push(ROUTES.worldCreate(venueId))} />,
        }}
      />
      <SearchField value={query} onChangeText={setQuery} placeholder={t('multiplayer.roomsListScreen.search')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {filters.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>

      {rooms.isPending ? <LoadingState /> : null}
      {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
      {rooms.isSuccess && shown.length === 0 ? <EmptyState icon="globe" title={t('multiplayer.roomsListScreen.activeRooms')} description={t('multiplayer.roomsListScreen.createOneVenuePage')} /> : null}
      {shown.map((r, i) => (
        <View key={r.id} style={styles.card}>
          <View style={styles.head}>
            <IconBox icon="cube-outline" size={48} color={colors.accents[roomTone(i)]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15, fontWeight: '700' }}>
                {roomTitle(r, venue)}
              </Text>
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {[venue, `${r.members} / ${r.capacity}`, r.kind === 'open' ? t('multiplayer.roomTime.openRoom') : null, r.expiresAt ? t('multiplayer.roomTime.minutes', { count: minutesLeft(Date.parse(r.expiresAt), Date.now()) }) : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Badge {...state(r)} />
          </View>
          <View style={styles.foot}>
            <FaceStack people={inRoom(r.id).map((f) => ({ id: f.userId, name: f.name, uri: f.avatarUrl }))} />
            {action(r)}
          </View>
        </View>
      ))}
      <LoadMore query={rooms} />
      <Button label={t('common.shared.joinWithCode')} icon="lock" variant="ghost" compact onPress={() => router.push(ROUTES.worldCode)} />
    </Screen>
  );
}
