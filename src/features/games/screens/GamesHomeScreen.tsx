import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Chip, ListGroup, ListRow, Notice, Screen, SearchField, SectionHeader, Sheet, Text } from '@/shared/components';

import { NO_ROWS, useOffered } from '../hooks/offered';
import { GameCard } from '../components/Covers';
import { JoinByCode } from '../components/JoinByCode';
import { CrewBar } from '../components/CrewBar';
import { GameShelves, ShelfChips } from '../components/GameShelves';
import { BagRow } from '../shop/ShopHubScreen';
import { StoreBanner } from '../shop/StoreBanner';
import { PlayerBar, QuickMatchCard, RewardShortcuts } from '../components/GamesHeader';
import { RoomRow } from '../components/RoomRow';
import { notChatOnly } from '../chat/engine/kinds';
import { GAME_MANIFESTS } from '../engine/catalog';
import { EMPTY_FILTER, filterGames, homeSections, type GameFilter } from '../engine/discovery';
import type { Shelf } from '../engine/shelves';
import type { CatalogEntry, GameManifest } from '../engine/types';
import { RACING_TRACKS, useSubwayBest } from '../games/clients';
import { useFriendsPlaying, useGameAction, useGameCatalog, useGameInvites, useMatchWait, useMyRooms, useOpenRooms } from '../hooks/gameQueries';
import { gameName, gameTexts, personName } from '../labels';
import { gamesService } from '../services';
import { SOLO_GAMES } from '../solo/catalog';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  block: { gap: 14 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  buttons: { flexDirection: 'row' as const, gap: 8, paddingBottom: 12 },
});

/** Games that have their own tile row ("play on your phone"): quick match and "most played" leave them out. */
const PHONE_GAMES = new Set(['subway', 'racing']);

type Listed = Pick<CatalogEntry, 'id' | 'minPlayers' | 'maxPlayers'> | Pick<GameManifest, 'id' | 'minPlayers' | 'maxPlayers'>;

/**
 * The Games tab (colourful design, docs/design/RENK-ANALIZI.md): the games come first. Above them only what waits for me (invitations, my group, rooms to go back to); below
 * them quick match, the games that run on the phone, a group to start, everything one wins (ranking, missions, daily reward, gifts, stores) in one place, friends playing,
 * open rooms and joining with a code. Search is at the top.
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
  const { stars, all } = useSubwayBest();
  const [joining, setJoining] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<GameFilter>(EMPTY_FILTER);

  const rows = useOffered<CatalogEntry>(catalog.data ?? NO_ROWS).filter(notChatOnly);
  const games: readonly Listed[] = useOffered<Listed>(catalog.data?.length ? catalog.data : GAME_MANIFESTS).filter(notChatOnly);
  const together = games.filter((g) => !PHONE_GAMES.has(g.id));
  const alone = useOffered(SOLO_GAMES);
  const quick = together.find((g) => g.maxPlayers > 1);
  // The label is earned: the game played most this week, by the server's numbers.
  const popular = homeSections(rows).popular.find((g) => !PHONE_GAMES.has(g.id))?.id;

  const friendGames = useMemo(() => new Set((friends.data ?? []).map((f) => f.room.gameId)), [friends.data]);
  const found = filterGames(rows, filter, (id) => {
    const x = gameTexts(id);
    return `${x.name} ${x.tagline} ${x.description}`;
  }, friendGames);

  // The sheet forgets the last search when it is closed.
  useEffect(() => {
    if (!searching) setFilter(EMPTY_FILTER);
  }, [searching]);

  const people = (g: Listed) => t('games.home.people', { range: g.minPlayers === g.maxPlayers ? String(g.minPlayers) : `${g.minPlayers}–${g.maxPlayers}` });
  // The two races have their own row, unless their cards are on the screen already.
  const [shelf, setShelf] = useState<Shelf | 'all' | null>(null);

  const join = async (code: string) => {
    setCodeError(null);
    setJoining(true);
    try {
      const roomId = await action.run(() => gamesService.joinByCode(code, false));
      if (roomId) router.push(ROUTES.gameRoom(roomId));
    } catch (e) {
      setCodeError(e instanceof Error ? e.message : t('games.errors.unknown'));
    } finally {
      setJoining(false);
    }
  };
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
      <PlayerBar onSearch={online ? () => setSearching(true) : undefined} />
      {error ? <Notice tone="error" message={error} /> : null}
      {gamesService.source === 'unavailable' ? <Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} /> : null}
      {gamesService.source !== 'unavailable' && !signedIn ? <Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} /> : null}
      {catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}

      <CrewBar part="waiting" />
      {(invites.data ?? []).length > 0 ? (
        <ListGroup title={t('games.home.invites')}>
          {(invites.data ?? []).map((inv) => (
            <View key={inv.id}>
              <ListRow leading={<Avatar name={personName(inv.sender)} userId={inv.sender?.id} uri={inv.sender?.avatarUrl ?? null} size={44} />} title={inv.room.name} subtitle={`${gameName(inv.room.gameId)} · ${t('games.home.inviteFrom', { name: personName(inv.sender) })}`} />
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

      <GameShelves games={games} popular={popular} onShelfChange={setShelf} />

      {quick ? (
        <QuickMatchCard
          game={gameName(quick.id)}
          wait={quickWait ? t('games.home.avgWait', { count: quickWait }) : t('games.home.noWait')}
          onPress={() => router.push(online ? ROUTES.gameMatch(quick.id) : ROUTES.gameDetail(quick.id))}
        />
      ) : null}

      {shelf === 'race' || shelf === 'all' || alone.length === 0 ? null : (
        <>
          <SectionHeader flush title={t('games.home.phone')} actionLabel={t('games.home.all')} onActionPress={() => router.push(ROUTES.gamesSolo)} />
          <View style={styles.row}>
            {alone.some((g) => g.id === 'subway') ? <GameCard gameId="subway" size="small" title={t('games.home.tileSubway')} subtitle={t('games.home.stars', { count: stars, total: all })} onPress={() => router.push(ROUTES.gameSolo('subway'))} /> : null}
            {alone.some((g) => g.id === 'racing') ? <GameCard gameId="racing" size="small" title={t('games.home.tileRacing')} subtitle={t('games.home.tracks', { count: RACING_TRACKS.length })} onPress={() => router.push(ROUTES.gameSolo('racing'))} /> : null}
          </View>
        </>
      )}

      <CrewBar part="start" />

      <View style={styles.block}>
        <SectionHeader flush title={t('games.home.rewards')} />
        <RewardShortcuts />
        <StoreBanner />
      </View>

      {online ? (
        <>
          {(friends.data ?? []).length > 0 ? (
            <ListGroup title={t('games.home.friendsPlaying')}>
              {(friends.data ?? []).map((f) => (
                <ListRow
                  key={`${f.user?.id ?? ''}-${f.room.id}`}
                  leading={<Avatar name={personName(f.user)} userId={f.user?.id} uri={f.user?.avatarUrl ?? null} size={44} online />}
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

          <JoinByCode label={t('games.home.joinByCode')} busy={joining && action.isPending} error={codeError} onJoin={(code) => void join(code)} />

          <ListGroup>
            <BagRow />
            <ListRow icon="chart" iconColor={colors.covers.trivia} title={t('games.home.historyLabel')} onPress={() => router.push(ROUTES.gameHistory)} />
          </ListGroup>
        </>
      ) : null}

      <Sheet scroll visible={searching} title={t('games.home.search')} onClose={() => setSearching(false)}>
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <SearchField value={filter.search} onChangeText={(search) => setFilter((f) => ({ ...f, search }))} placeholder={t('games.home.searchPlaceholder')} />
          <ShelfChips games={games} first={t('games.home.allCategories')} value={filter.shelf} onChange={(x) => setFilter((f) => ({ ...f, shelf: x }))} />
          <View style={styles.chips}>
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
