import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Image, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useVenueTypes } from '@/features/venues';
import { isVenueListed, isVenueOpen } from '@/features/venues/public';
import { Button, Coins, EmptyState, ErrorState, FaceStack, IconBox, IconButton, ListGroup, ListRow, LoadingState, NavBar, Notice, Screen, SectionHeader, StatCell, Text } from '@/shared/components';

import { roomTone } from '../engine/discoverOrder';
import type { RoomSummary } from '../engine/ports';
import { minutesLeft, roomTitle } from '../engine/roomClock';
import { worldLayouts } from '../layouts';
import { placeFor } from '../place';
import { costsNothing, hoursPrice, useFavoriteVenues, useRoomPrices, useRooms, useWorldContext } from '../hooks';
import { useLiveVenues } from '../hooks/useLiveVenues';
import { useWorldSessionStore } from '../store/worldSessionStore';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  picture: { position: 'absolute' as const, left: 0, right: 0, top: 0, width: '100%' as const, height: 320 },
  floating: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  sheet: { flex: 1, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  body: { paddingTop: 20, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  stats: { flexDirection: 'row' as const, gap: 8 },
  friends: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 16, borderRadius: 24, backgroundColor: t.colors.surface },
  bar: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 16, paddingTop: 16 },
  /** What a room of one's own costs, on the edge of its button. */
  price: { position: 'absolute' as const, right: 10, top: -11, height: 24, justifyContent: 'center' as const, paddingHorizontal: 9, borderRadius: 12, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
});

/** A venue: its picture, how many are inside, which friends, the open rooms, and the two ways in. */
export function WorldVenueScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { services, me } = useWorldContext();
  const def = useVenueTypes().find((x) => x.definition.id === venueId)?.definition;
  const layout = worldLayouts.get(venueId);
  const rooms = useRooms(venueId);
  const here = useLiveVenues()[venueId];
  const { favorites, toggle } = useFavoriteVenues();
  const setJoined = useWorldSessionStore((s) => s.setJoined);
  const { prices } = useRoomPrices();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (def && !isVenueOpen(venueId)) return <Screen safeTop><NavBar /><EmptyState icon="lock" title={def.name} description={t('multiplayer.errors.venueClosed')} actionLabel={t('multiplayer.worldVenueScreen.otherVenues')} onAction={() => router.replace(ROUTES.world)} /></Screen>;
  // The ready-made home is no longer a place of its own: an old link leads to one's own home.
  if (def && !isVenueListed(venueId)) return <Redirect href={ROUTES.homes} />;
  if (!def || !layout) return <Screen safeTop><NavBar /><ErrorState message={t('multiplayer.worldVenueScreen.placeDoesExist')} /></Screen>;

  const quickJoin = async () => {
    setBusy(true);
    setError(null);
    const r = await services.rooms.quickJoin(venueId, layout.capacity.default, t('home.hero.roomName', { name: me.displayName, venue: def.name }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setJoined(r.value);
    router.push(ROUTES.worldRoom(r.value.room.id));
  };

  const inside = rooms.data?.inside ?? 0;
  const favorite = favorites.includes(venueId);
  const friends = here?.friends ?? [];
  const names = friends.map((f) => f.name.split(/\s+/)[0] ?? f.name);
  const who =
    names.length === 1
      ? t('multiplayer.worldVenueScreen.oneHere', { name: names[0]! })
      : names.length === 2
        ? t('multiplayer.worldVenueScreen.twoHere', { first: names[0]!, second: names[1]! })
        : t('multiplayer.worldVenueScreen.manyHere', { name: names[0] ?? '', count: names.length - 1 });

  const price = costsNothing(venueId) ? null : hoursPrice(prices, 1);
  const Extra = placeFor(venueId).Card;
  const roomLine = (r: RoomSummary) =>
    [`${r.members} / ${r.capacity}`, r.kind === 'open' ? t('multiplayer.roomTime.openRoom') : t(`multiplayer.access.${r.access}`), r.expiresAt ? t('multiplayer.roomTime.minutes', { count: minutesLeft(Date.parse(r.expiresAt), Date.now()) }) : null].filter(Boolean).join(' · ');
  const roomAction = (r: RoomSummary) => {
    if (r.members >= r.capacity) return <Button label={t('common.shared.full')} variant="secondary" compact disabled />;
    if (r.access === 'invite') return <Button label={t('multiplayer.worldVenueScreen.code')} variant="secondary" compact onPress={() => router.push(ROUTES.worldCode)} />;
    return <Button label={t('multiplayer.worldVenueScreen.enter')} variant="secondary" compact onPress={() => router.push(ROUTES.worldJoin(r.id))} />;
  };

  return (
    <View style={styles.root}>
      <Image source={venueCardArt(venueId)} resizeMode="cover" style={styles.picture} accessibilityLabel={def.name} accessible />
      <View style={[styles.floating, { top: insets.top + 4 }]}>
        <IconButton icon="chevron-left" variant="glass" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.world))} />
        <IconButton
          icon={favorite ? 'heart' : 'heart-outline'}
          variant="glass"
          color={favorite ? colors.primaryInk : undefined}
          label={favorite ? t('multiplayer.worldVenueScreen.unfavorite') : t('multiplayer.worldVenueScreen.favorite')}
          onPress={() => toggle.mutate({ venueId, on: !favorite })}
        />
      </View>

      <View style={[styles.sheet, { marginTop: 292 }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          refreshControl={<RefreshControl refreshing={rooms.isRefetching} onRefresh={() => void rooms.refetch()} tintColor={colors.primary} />}
        >
          <View>
            <Text variant="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 38, letterSpacing: -1.4 }}>
              {def.name}
            </Text>
            <Text variant="body" tone="secondary" style={{ fontSize: 13 }}>
              {def.description}
            </Text>
          </View>

          <View style={styles.stats}>
            <StatCell value={rooms.data ? String(inside) : '–'} label={t('multiplayer.worldVenueScreen.inside')} />
            <StatCell value={rooms.data ? String(rooms.data.total) : '–'} label={t('multiplayer.worldVenueScreen.openRooms')} />
            <StatCell value={String(layout.capacity.default)} label={t('multiplayer.worldVenueScreen.perRoom')} />
          </View>

          {friends.length > 0 ? (
            <View style={styles.friends}>
              <FaceStack size={40} people={friends.map((f) => ({ id: f.userId, name: f.name, uri: f.avatarUrl }))} />
              <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1, fontSize: 13 }}>
                {who}
              </Text>
            </View>
          ) : null}

          {Extra ? <Extra /> : null}

          {error ? <Notice tone="error" title={t('common.shared.couldJoin')} message={error} /> : null}

          <SectionHeader
            flush
            title={t('multiplayer.worldVenueScreen.rooms')}
            actionLabel={t('multiplayer.worldVenueScreen.all')}
            onActionPress={() => router.push(ROUTES.worldRooms(venueId))}
          />
          {rooms.isPending ? <LoadingState layout="list" count={2} /> : null}
          {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
          {rooms.isSuccess && rooms.data.total === 0 ? <EmptyState icon="globe" title={t('common.shared.roomsYet')} description={t('multiplayer.worldVenueScreen.firstCreateRoomJoinAny')} /> : null}
          {rooms.data?.rooms.length ? (
            <ListGroup>
              {rooms.data.rooms.slice(0, 4).map((r, i) => (
                <ListRow
                  key={r.id}
                  leading={<IconBox icon={r.kind === 'open' ? 'globe' : r.access === 'invite' || r.access === 'password' ? 'lock' : 'cube-outline'} color={colors.accents[roomTone(i)]} />}
                  title={roomTitle(r, def.name)}
                  subtitle={roomLine(r)}
                  trailing={roomAction(r)}
                />
              ))}
            </ListGroup>
          ) : null}
          <Button label={t('common.shared.joinWithCode')} icon="lock" variant="ghost" compact onPress={() => router.push(ROUTES.worldCode)} />
        </ScrollView>
      </View>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={{ flex: 1 }}>
          <Button label={t('multiplayer.worldVenueScreen.withFriends')} variant="secondary" height={60} onPress={() => router.push(ROUTES.worldCreate(venueId))} />
          {price !== null ? <View style={styles.price}><Coins value={price} size={13} /></View> : null}
        </View>
        <Button label={t('home.hero.enter')} icon="arrow-right" height={60} flex loading={busy} onPress={() => void quickJoin()} />
      </View>
    </View>
  );
}
