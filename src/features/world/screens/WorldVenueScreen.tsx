import { Redirect, router } from 'expo-router';
import { Image, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useVenueTypes } from '@/features/venues';
import { isVenueListed, isVenueOpen } from '@/features/venues/public';
import { Button, EmptyState, ErrorState, FaceStack, IconBox, IconButton, ListGroup, ListRow, LoadingState, NavBar, Screen, SectionHeader, StatCell, Text } from '@/shared/components';

import { roomTone } from '../engine/discoverOrder';
import type { RoomSummary } from '../engine/ports';
import { roomTitle } from '../engine/roomClock';
import { watchersAtMost } from '../engine/seats';
import { worldLayouts } from '../layouts';
import { placeFor } from '../place';
import { RoomWay } from '../components/RoomWay';
import { useFavoriteVenues, useRooms } from '../hooks';
import { useLiveVenues } from '../hooks/useLiveVenues';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  picture: { position: 'absolute' as const, left: 0, right: 0, top: 0, width: '100%' as const, height: 320 },
  floating: { position: 'absolute' as const, left: 16, right: 16, flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  sheet: { flex: 1, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' as const, backgroundColor: t.colors.background },
  body: { paddingTop: 20, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  stats: { flexDirection: 'row' as const, gap: 8 },
  friends: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 16, borderRadius: 24, backgroundColor: t.colors.surface },
  bar: { flexDirection: 'row' as const, gap: 10, paddingHorizontal: 16, paddingTop: 16 },
});

/** A venue: its picture, how many are inside, which friends, the rooms people have opened, and the button that opens one. */
export function WorldVenueScreen({ venueId }: { venueId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // a small phone still shows the first rooms
  const picture = Math.min(292, Math.round(useWindowDimensions().height * 0.33));
  const def = useVenueTypes().find((x) => x.definition.id === venueId)?.definition;
  const layout = worldLayouts.get(venueId);
  const rooms = useRooms(venueId);
  const here = useLiveVenues()[venueId];
  const { favorites, toggle } = useFavoriteVenues();

  if (def && !isVenueOpen(venueId)) return <Screen safeTop><NavBar /><EmptyState icon="lock" title={def.name} description={t('multiplayer.errors.venueClosed')} actionLabel={t('multiplayer.worldVenueScreen.otherVenues')} onAction={() => router.replace(ROUTES.world)} /></Screen>;
  // The ready-made home is no longer a place of its own: an old link leads to one's own home.
  if (def && !isVenueListed(venueId)) return <Redirect href={ROUTES.homes} />;
  if (!def || !layout) return <Screen safeTop><NavBar /><ErrorState message={t('multiplayer.worldVenueScreen.placeDoesExist')} /></Screen>;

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

  const Extra = placeFor(venueId).Card;
  const roomLine = (r: RoomSummary) =>
    [
      r.mates ? t('multiplayer.worldVenueScreen.mates', { count: r.mates }) : r.hostName ? t('multiplayer.worldVenueScreen.host', { name: r.hostName }) : null,
      `${r.members} / ${r.capacity}`,
      r.watchers ? t('multiplayer.watch.count', { count: r.watchers }) : null,
    ].filter(Boolean).join(' · ');
  const open = () => router.push(ROUTES.worldCreate(venueId));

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

      <View style={[styles.sheet, { marginTop: picture }]}>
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
            <StatCell value={String(watchersAtMost(venueId))} label={t('multiplayer.worldVenueScreen.watchers')} />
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

          <SectionHeader
            flush
            title={t('multiplayer.worldVenueScreen.rooms')}
            actionLabel={t('multiplayer.worldVenueScreen.all')}
            onActionPress={() => router.push(ROUTES.worldRooms(venueId))}
          />
          {rooms.isPending ? <LoadingState layout="list" count={2} /> : null}
          {rooms.isError ? <ErrorState message={rooms.error.message} onRetry={() => void rooms.refetch()} /> : null}
          {rooms.isSuccess && rooms.data.total === 0 ? <EmptyState icon="globe" title={t('multiplayer.worldVenueScreen.firstRoom')} description={t('multiplayer.worldVenueScreen.firstRoomHint')} actionLabel={t('multiplayer.worldVenueScreen.callFriends')} onAction={open} /> : null}
          {rooms.data?.rooms.length ? (
            <ListGroup>
              {rooms.data.rooms.slice(0, 4).map((r, i) => (
                <ListRow
                  key={r.id}
                  leading={<IconBox icon={r.access === 'invite' || r.access === 'password' ? 'lock' : 'cube-outline'} color={colors.accents[roomTone(i)]} />}
                  title={roomTitle(r, def.name)}
                  subtitle={roomLine(r)}
                  trailing={<RoomWay room={r} />}
                />
              ))}
            </ListGroup>
          ) : null}
        </ScrollView>
      </View>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <IconButton icon="lock" size={60} label={t('common.shared.joinWithCode')} onPress={() => router.push(ROUTES.worldCode)} />
        <Button label={t('multiplayer.worldVenueScreen.openRoom')} icon="plus" height={60} flex onPress={open} />
      </View>
    </View>
  );
}
