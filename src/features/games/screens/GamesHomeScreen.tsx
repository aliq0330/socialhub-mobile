import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Chip, ListGroup, ListRow, Notice, Screen, SearchField, SectionHeader, Sheet, Text, TextField } from '@/shared/components';

import { GameCard } from '../components/Covers';
import { StoreBanner } from '../shop/StoreBanner';
import { PlayerBar, QuickMatchCard, RewardShortcuts } from '../components/GamesHeader';
import { RoomRow } from '../components/RoomRow';
import { GAME_MANIFESTS } from '../engine/catalog';
import { EMPTY_FILTER, filterGames, homeSections, type GameFilter } from '../engine/discovery';
import { formatClock } from '../engine/sync';
import { GAME_CATEGORIES, type CatalogEntry, type GameManifest } from '../engine/types';
import { DEFAULT_TEAM_SIZE, RACING_TRACKS, useSubwayBest } from '../games/clients';
import { useFriendsPlaying, useGameAction, useGameCatalog, useGameInvites, useMatchWait, useMyRooms, useOpenRooms } from '../hooks/gameQueries';
import { CATEGORY_LABEL, gameName, gameTexts, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 12 },
  heading: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12, marginTop: 6 },
  code: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  buttons: { flexDirection: 'row' as const, gap: 8, paddingBottom: 12 },
});

/** Games that have their own tile row ("play on your phone"), not a place in the friends grid. */
const PHONE_GAMES = new Set(['subway', 'racing']);

type Listed = Pick<CatalogEntry, 'id' | 'minPlayers' | 'maxPlayers'> | Pick<GameManifest, 'id' | 'minPlayers' | 'maxPlayers'>;

/**
 * The Games tab (colourful design, docs/design/RENK-ANALIZI.md): who I am and what is waiting for me, quick match, what is going on right now
 * (invitations, rooms to go back to), every game as a bright card, the games that run on the phone, friends playing, open rooms, joining with a code.
 */
export function GamesHomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const me = useCurrentUserId();
  const signedIn = !!me && me !== DEMO_USER_ID;
  const online = gamesService.source !== 'unavailable' && signedIn;
  const catalog = useGameCatalog();
  const invites = useGameInvites();
  const myRooms = useMyRooms();
  const friends = useFriendsPlaying();
  const openRooms = useOpenRooms(null);
  const wait = useMatchWait();
  const action = useGameAction();
  const { best } = useSubwayBest();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<GameFilter>(EMPTY_FILTER);

  const games: readonly Listed[] = catalog.data?.length ? catalog.data : GAME_MANIFESTS;
  const together = games.filter((g) => !PHONE_GAMES.has(g.id));
  const quick = together.find((g) => g.maxPlayers > 1);
  // The label is earned: the game played most this week, by the server's numbers.
  const popular = homeSections(catalog.data ?? []).popular.find((g) => !PHONE_GAMES.has(g.id))?.id;

  const friendGames = useMemo(() => new Set((friends.data ?? []).map((f) => f.room.gameId)), [friends.data]);
  const found = filterGames(catalog.data ?? [], filter, (id) => {
    const x = gameTexts(id);
    return `${x.name} ${x.tagline} ${x.description}`;
  }, friendGames);
  const categories = GAME_CATEGORIES.filter((c) => (catalog.data ?? []).some((g) => g.category === c));

  // The sheet forgets the last search when it is closed.
  useEffect(() => {
    if (!searching) setFilter(EMPTY_FILTER);
  }, [searching]);

  const people = (g: Listed) => t('games.home.people', { range: g.minPlayers === g.maxPlayers ? String(g.minPlayers) : `${g.minPlayers}–${g.maxPlayers}` });
  const tiles = [
    { id: 'okey', title: t('okey.card.title'), subtitle: t('games.home.okeyModes'), onPress: () => router.push(ROUTES.okey) },
    ...together.map((g) => ({ id: g.id, title: gameName(g.id), subtitle: people(g), onPress: () => router.push(ROUTES.gameDetail(g.id)) })),
  ];
  const rows = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, i) => tiles.slice(i * 2, i * 2 + 2));

  const run = async (call: () => ReturnType<typeof gamesService.joinRoom>) => {
    setError(null);
    try {
      const roomId = await action.run(call);
      if (roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };
  const respond = async (id: string, accept: boolean) => {
    setError(null);
    try {
      const roomId = await action.run(() => gamesService.respondInvite(id, accept));
      if (accept && roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('games.errors.unknown'));
    }
  };

  const refresh = () => {
    void catalog.refetch();
    void invites.refetch();
    void myRooms.refetch();
    void friends.refetch();
    void openRooms.refetch();
    void wait.refetch();
  };
  const quickWait = quick ? wait.data?.[quick.id] : undefined;

  return (
    <Screen
      safeTop
      gap={14}
      refreshing={catalog.isRefetching || openRooms.isRefetching}
      onRefresh={refresh}
    >
      <PlayerBar />
      {error ? <Notice tone="error" message={error} /> : null}
      {gamesService.source === 'unavailable' ? <Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /> : null}
      {gamesService.source !== 'unavailable' && !signedIn ? <Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /> : null}
      {catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}

      <RewardShortcuts />
      <StoreBanner />

      {quick ? (
        <QuickMatchCard
          game={gameName(quick.id)}
          wait={quickWait ? t('games.home.avgWait', { count: quickWait }) : t('games.home.noWait')}
          onPress={() => router.push(online ? ROUTES.gameMatch(quick.id) : ROUTES.gameDetail(quick.id))}
        />
      ) : null}

      {(invites.data ?? []).length > 0 ? (
        <ListGroup title={t('games.home.invites')}>
          {(invites.data ?? []).map((inv) => (
            <View key={inv.id}>
              <ListRow leading={<Avatar name={personName(inv.sender)} uri={inv.sender?.avatarUrl ?? null} size={44} />} title={inv.room.name} subtitle={`${gameName(inv.room.gameId)} · ${t('games.home.inviteFrom', { name: personName(inv.sender) })}`} />
              <View style={styles.buttons}>
                <Button label={t('games.home.accept')} compact flex loading={action.isPending} onPress={() => void respond(inv.id, true)} />
                <Button label={t('games.home.decline')} compact flex variant="secondary" disabled={action.isPending} onPress={() => void respond(inv.id, false)} />
              </View>
            </View>
          ))}
        </ListGroup>
      ) : null}

      {(myRooms.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.continue')} />
          {(myRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} onPress={() => router.push(ROUTES.gameRoom(r.id))} />)}
        </View>
      ) : null}

      <View style={styles.heading}>
        <Text variant="heading" accessibilityRole="header">{t('games.home.withFriends')}</Text>
        <Text variant="captionStrong" tone="accent">{t('games.home.gameCount', { count: tiles.length })}</Text>
      </View>
      {rows.map((row) => (
        <View key={row[0]!.id} style={styles.row}>
          {row.map((x) => <GameCard key={x.id} gameId={x.id} title={x.title} subtitle={x.subtitle} tag={x.id === popular ? t('games.home.popular') : undefined} onPress={x.onPress} />)}
        </View>
      ))}

      <SectionHeader flush title={t('games.home.phone')} actionLabel={t('games.home.all')} onActionPress={() => router.push(ROUTES.gamesSolo)} />
      <View style={styles.row}>
        <GameCard gameId="enkaz" title={t('games.enkaz.name')} subtitle={t('games.enkaz.line')} tag={t('games.enkaz.tag')} onPress={() => router.push(ROUTES.gameSolo('enkaz'))} />
      </View>
      <View style={styles.row}>
        <GameCard gameId="subway" size="small" title={t('games.home.tileSubway')} subtitle={best === null ? t('games.home.noTime') : t('games.home.bestTime', { time: formatClock(best).padStart(5, '0') })} onPress={() => router.push(ROUTES.gameSolo('subway'))} />
        <GameCard gameId="racing" size="small" title={t('games.home.tileRacing')} subtitle={t('games.home.tracks', { count: RACING_TRACKS.length })} onPress={() => router.push(ROUTES.gameSolo('racing'))} />
        <GameCard gameId="nightfall" size="small" title={t('games.home.tileNightfall')} subtitle={t('games.home.teams', { size: DEFAULT_TEAM_SIZE })} onPress={() => router.push(ROUTES.gameSolo('nightfall'))} />
      </View>

      {online ? (
        <>
          {(friends.data ?? []).length > 0 ? (
            <ListGroup title={t('games.home.friendsPlaying')}>
              {(friends.data ?? []).map((f) => (
                <ListRow
                  key={`${f.user?.id ?? ''}-${f.room.id}`}
                  leading={<Avatar name={personName(f.user)} uri={f.user?.avatarUrl ?? null} size={44} online />}
                  title={t('games.home.friendIn', { name: personName(f.user), game: gameName(f.room.gameId) })}
                  subtitle={f.room.name}
                  onPress={() => router.push(ROUTES.gameRoom(f.room.id))}
                />
              ))}
            </ListGroup>
          ) : null}

          <View>
            <SectionHeader title={t('games.home.openRooms')} />
            {openRooms.isSuccess && openRooms.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noOpenRooms')}</Text> : null}
            {(openRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} actionLabel={t('games.home.join')} onPress={() => void run(() => gamesService.joinRoom(r.id, false))} />)}
          </View>

          <View style={styles.code}>
            <View style={styles.grow}>
              <TextField label={t('games.home.joinByCode')} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoCorrect={false} />
            </View>
            <Button label={t('games.home.join')} variant="secondary" disabled={code.length !== 6} loading={action.isPending} onPress={() => void run(() => gamesService.joinByCode(code, false))} />
          </View>

          <ListGroup>
            <ListRow icon="search" iconColor={colors.covers.memory} title={t('games.home.search')} onPress={() => setSearching(true)} />
            <ListRow icon="chart" iconColor={colors.covers.trivia} title={t('games.home.historyLabel')} onPress={() => router.push(ROUTES.gameHistory)} />
          </ListGroup>
        </>
      ) : null}

      <Sheet scroll visible={searching} title={t('games.home.search')} onClose={() => setSearching(false)}>
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <SearchField value={filter.search} onChangeText={(search) => setFilter((f) => ({ ...f, search }))} placeholder={t('games.home.searchPlaceholder')} />
          <View style={styles.chips}>
            <Chip label={t('games.home.allCategories')} selected={filter.category === null} onPress={() => setFilter((f) => ({ ...f, category: null }))} />
            {categories.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} selected={filter.category === c} onPress={() => setFilter((f) => ({ ...f, category: f.category === c ? null : c }))} />)}
            <Chip label={t('games.home.filterSolo')} selected={filter.players === 1} onPress={() => setFilter((f) => ({ ...f, players: f.players === 1 ? null : 1 }))} />
            <Chip label={t('games.home.filterGroup')} selected={filter.players === 2} onPress={() => setFilter((f) => ({ ...f, players: f.players === 2 ? null : 2 }))} />
            <Chip label={t('games.home.filterShort')} selected={filter.maxMinutes === 5} onPress={() => setFilter((f) => ({ ...f, maxMinutes: f.maxMinutes === 5 ? null : 5 }))} />
            <Chip label={t('games.home.filterFriends')} selected={filter.friendsOnly} onPress={() => setFilter((f) => ({ ...f, friendsOnly: !f.friendsOnly }))} />
          </View>
          {found.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noMatch')}</Text> : (
            <ListGroup>
              {found.map((g) => (
                <ListRow key={g.id} title={gameName(g.id)} subtitle={people(g)} onPress={() => { setSearching(false); router.push(ROUTES.gameDetail(g.id)); }} />
              ))}
            </ListGroup>
          )}
        </View>
      </Sheet>
    </Screen>
  );
}
