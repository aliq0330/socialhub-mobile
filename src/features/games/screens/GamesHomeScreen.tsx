import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Card, Chip, EmptyState, Icon, IconButton, ListItem, LoadingState, NavBar, Notice, Screen, SearchField, SectionHeader, Text, TextField, type IconName } from '@/shared/components';

import { GameCoverCard } from '../components/GameCoverCard';
import { PhoneGamesEntry } from '../components/PhoneGamesEntry';
import { RoomRow } from '../components/RoomRow';
import { EMPTY_FILTER, filterGames, type GameFilter } from '../engine/discovery';
import { GAME_CATEGORIES } from '../engine/types';
import { useFriendsPlaying, useGameAction, useGameCatalog, useGameInvites, useMyRooms, useOpenRooms } from '../hooks/gameQueries';
import { CATEGORY_LABEL, gameName, gameTexts, personName } from '../labels';
import { gamesService } from '../services';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  section: { gap: t.spacing.sm },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const, alignItems: 'center' as const },
  code: { flex: 1, minWidth: 160 },
  bleed: { marginHorizontal: -t.layout.screenPadding, flexGrow: 0 },
  bleedContent: { paddingHorizontal: t.layout.screenPadding, gap: 8 },
  titleRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12 },
  titleActions: { flexDirection: 'row' as const, gap: 8 },
  feature: { borderRadius: 20, padding: 18, gap: 14, backgroundColor: t.colors.feature, overflow: 'hidden' as const },
  ring: { position: 'absolute' as const, right: -30, top: -30, width: 150, height: 150, borderRadius: 75, borderWidth: 22, borderColor: t.colors.primarySoft },
  featureHead: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.success },
  featureRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, flexWrap: 'wrap' as const },
  featureChip: { height: 34, paddingHorizontal: 13, borderRadius: 17, borderWidth: 1, borderColor: t.colors.hudLine, justifyContent: 'center' as const },
  featureChipOn: { backgroundColor: t.colors.onFeature, borderColor: t.colors.onFeature },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12 },
});

type Translate = ReturnType<typeof useT>;

/** Which of the two games on their own servers (Okey, NIGHTFALL: not in the Supabase catalogue) match the search text. */
function extraMatches(search: string, t: Translate): { okey: boolean; nightfall: boolean } {
  const q = search.trim().toLowerCase();
  const has = (text: string) => q === '' || text.toLowerCase().includes(q);
  return { okey: has(`${t('okey.card.title')} ${t('okey.card.subtitle')}`), nightfall: has(`${t('nightfall.card.title')} ${t('nightfall.card.subtitle')}`) };
}

/** Okey and NIGHTFALL sit in the same grid as the catalogue games. */
function ExtraGames({ width, show }: { width: number; show: { okey: boolean; nightfall: boolean } }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <>
      {show.okey ? <GameCoverCard width={width} title={t('okey.card.title')} subtitle={t('okey.card.subtitle')} icon="game-controller-outline" color={colors.lobby} ink={colors.onLobby} onPress={() => router.push(ROUTES.okey)} /> : null}
      {show.nightfall ? <GameCoverCard width={width} title={t('nightfall.card.title')} subtitle={t('nightfall.card.subtitle')} icon="flash-outline" color={colors.slate} ink={colors.slateAccent} onPress={() => router.push(ROUTES.gameSolo('nightfall'))} /> : null}
    </>
  );
}

/** Games home: search and filters over the server catalogue, invitations, rooms to continue, friends playing, open rooms. */
export function GamesHomeScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, layout } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.floor((windowWidth - layout.screenPadding * 2 - 12) / 2);
  const me = useCurrentUserId();
  const [quickId, setQuickId] = useState<string | null>(null);
  const catalog = useGameCatalog();
  const invites = useGameInvites();
  const myRooms = useMyRooms();
  const friends = useFriendsPlaying();
  const openRooms = useOpenRooms(null);
  const action = useGameAction();
  const [filter, setFilter] = useState<GameFilter>(EMPTY_FILTER);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const friendGames = useMemo(() => new Set((friends.data ?? []).map((f) => f.room.gameId)), [friends.data]);
  const games = catalog.data ?? [];
  const categories = GAME_CATEGORIES.filter((c) => games.some((g) => g.category === c));
  const shown = filterGames(games, filter, (id) => {
    const x = gameTexts(id);
    return `${x.name} ${x.tagline} ${x.description}`;
  }, friendGames);

  // The games that run on the phone alone (and Okey / NIGHTFALL on their own servers) are offered in every state: no connection, demo mode, signed in.
  const offline = (
    <>
      <PhoneGamesEntry />
      <View style={styles.grid}>
        <ExtraGames width={cardWidth} show={{ okey: true, nightfall: true }} />
      </View>
    </>
  );
  if (gamesService.source === 'unavailable') return <Screen safeTop><NavBar /><Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text><View style={styles.gap}><Notice tone="warning" title={t('games.home.unavailableTitle')} message={t('games.home.unavailableMessage')} />{offline}</View></Screen>;
  if (!me || me === DEMO_USER_ID) return <Screen safeTop><NavBar /><Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text><View style={styles.gap}><Notice tone="info" title={t('games.home.signInTitle')} message={t('games.home.signInMessage')} />{offline}</View></Screen>;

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
  const toggle = (patch: Partial<GameFilter>, on: boolean) => setFilter((f) => ({ ...f, ...(on ? patch : Object.fromEntries(Object.keys(patch).map((k) => [k, EMPTY_FILTER[k as keyof GameFilter]]))) }));

  const refreshing = catalog.isRefetching || openRooms.isRefetching;
  const refresh = () => {
    void catalog.refetch();
    void invites.refetch();
    void myRooms.refetch();
    void friends.refetch();
    void openRooms.refetch();
  };

  const multi = games.filter((g) => g.maxPlayers > 1);
  const quick = multi.find((g) => g.id === quickId) ?? multi[0];

  const filtering = filter.category !== null || filter.players !== null || filter.maxMinutes !== null || filter.friendsOnly;
  const extra = filtering ? { okey: false, nightfall: false } : extraMatches(filter.search, t);
  const gridCount = shown.length + Number(extra.okey) + Number(extra.nightfall);

  return (
    <Screen safeTop gap={22} refreshing={refreshing} onRefresh={refresh}>
      <NavBar />
      <View style={styles.titleRow}>
        <Text variant="title" accessibilityRole="header">{t('common.shared.games')}</Text>
        <View style={styles.titleActions}>
          <IconButton icon="clock" variant="outline" label={t('games.home.history')} onPress={() => router.push(ROUTES.gameHistory)} />
          <IconButton icon="trophy" variant="outline" label={t('games.home.leaderboard')} onPress={() => router.push(ROUTES.gameLeaderboard)} />
        </View>
      </View>
      {error ? <Notice tone="error" message={error} /> : null}

      <View style={{ gap: 12 }}>
        <SearchField value={filter.search} onChangeText={(search) => setFilter((f) => ({ ...f, search }))} placeholder={t('games.home.searchPlaceholder')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.bleedContent}>
          <Chip label={t('games.home.allCategories')} selected={filter.category === null} onPress={() => setFilter((f) => ({ ...f, category: null }))} />
          {categories.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} selected={filter.category === c} onPress={() => setFilter((f) => ({ ...f, category: f.category === c ? null : c }))} />)}
          <Chip label={t('games.home.filterSolo')} icon="profile" selected={filter.players === 1} onPress={() => toggle({ players: 1 }, filter.players !== 1)} />
          <Chip label={t('games.home.filterGroup')} icon="people" selected={filter.players === 2} onPress={() => toggle({ players: 2 }, filter.players !== 2)} />
          <Chip label={t('games.home.filterShort')} icon="clock" selected={filter.maxMinutes === 5} onPress={() => toggle({ maxMinutes: 5 }, filter.maxMinutes !== 5)} />
          <Chip label={t('games.home.filterFriends')} icon="heart" selected={filter.friendsOnly} onPress={() => toggle({ friendsOnly: true }, !filter.friendsOnly)} />
        </ScrollView>
      </View>

      {quick ? (
        <View style={styles.feature}>
          <View style={styles.ring} pointerEvents="none" />
          <View style={styles.featureHead}>
            <View style={styles.liveDot} />
            <Text variant="overline" style={{ color: colors.primary }}>{t('games.home.quickMatch')}</Text>
          </View>
          <View style={{ gap: 4 }}>
            <Text variant="heading" style={{ color: colors.onFeature, maxWidth: 260 }}>{t('games.home.quickMatchTitle')}</Text>
            <Text variant="caption" style={{ color: colors.onFeature, opacity: 0.8 }}>{t('games.home.quickMatchHint')}</Text>
          </View>
          <View style={styles.featureRow}>
            {multi.slice(0, 3).map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                accessibilityState={{ selected: g.id === quick.id }}
                onPress={() => setQuickId(g.id)}
                style={[styles.featureChip, g.id === quick.id && styles.featureChipOn]}
              >
                <Text variant="caption" style={{ color: g.id === quick.id ? colors.feature : colors.onFeature, fontWeight: g.id === quick.id ? '600' : '500' }}>{gameName(g.id)}</Text>
              </Pressable>
            ))}
          </View>
          <Button label={t('games.home.quickMatchSearch')} fullWidth onPress={() => router.push(ROUTES.gameMatch(quick.id))} />
        </View>
      ) : null}

      {(invites.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.invites')} />
          <View style={styles.section}>
            {(invites.data ?? []).map((inv) => (
              <Card key={inv.id}>
                <View style={styles.section}>
                  <Text variant="bodyStrong">{inv.room.name}</Text>
                  <Text variant="caption" tone="secondary">{`${gameName(inv.room.gameId)} · ${t('games.home.inviteFrom', { name: personName(inv.sender) })}`}</Text>
                  <View style={styles.row}>
                    <Button label={t('games.home.accept')} compact loading={action.isPending} onPress={() => void respond(inv.id, true)} />
                    <Button label={t('games.home.decline')} compact variant="secondary" disabled={action.isPending} onPress={() => void respond(inv.id, false)} />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        </View>
      ) : null}

      {(myRooms.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.continue')} />
          {(myRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} onPress={() => router.push(ROUTES.gameRoom(r.id))} />)}
        </View>
      ) : null}

      {(friends.data ?? []).length > 0 ? (
        <View>
          <SectionHeader title={t('games.home.friendsPlaying')} />
          {(friends.data ?? []).map((f) => (
            <ListItem
              key={`${f.user?.id ?? ''}-${f.room.id}`}
              title={t('games.home.friendIn', { name: personName(f.user), game: gameName(f.room.gameId) })}
              subtitle={f.room.name}
              leading={<Avatar name={personName(f.user)} uri={f.user?.avatarUrl ?? null} size={40} online />}
              onPress={() => router.push(ROUTES.gameRoom(f.room.id))}
            />
          ))}
        </View>
      ) : null}

      <View>
        <SectionHeader title={t('games.home.multi')} subtitle={catalog.isSuccess ? t('games.home.gameCount', { count: gridCount }) : undefined} />
        <View style={styles.grid}>
          {catalog.isPending ? <LoadingState layout="list" count={3} /> : null}
          {catalog.isError ? <Notice tone="error" message={catalog.error.message} /> : null}
          {catalog.isSuccess && games.length === 0 ? <EmptyState icon="gamepad" title={t('games.home.catalogEmpty')} /> : null}
          {catalog.isSuccess && games.length > 0 && gridCount === 0 ? <Text variant="body" tone="secondary">{t('games.home.noMatch')}</Text> : null}
          {shown.map((g) => {
            const x = gameTexts(g.id);
            const range = g.minPlayers === g.maxPlayers ? String(g.minPlayers) : `${g.minPlayers}–${g.maxPlayers}`;
            return (
              <GameCoverCard
                key={g.id}
                width={cardWidth}
                title={x.name}
                subtitle={t('games.card.players', { count: g.maxPlayers, range })}
                icon={g.icon as IconName}
                color={colors.accents[Math.max(0, GAME_CATEGORIES.indexOf(g.category)) % colors.accents.length] ?? colors.primary}
                ink={colors.onAccent}
                badge={g.openRooms > 0 ? t('games.card.openRooms', { count: g.openRooms }) : undefined}
                onPress={() => router.push(ROUTES.gameDetail(g.id))}
              />
            );
          })}
          <ExtraGames width={cardWidth} show={extra} />
        </View>
      </View>

      <PhoneGamesEntry />

      <View>
        <SectionHeader title={t('games.home.openRooms')} />
        {openRooms.isSuccess && openRooms.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.home.noOpenRooms')}</Text> : null}
        {(openRooms.data ?? []).map((r) => <RoomRow key={r.id} room={r} actionLabel={t('games.home.join')} onPress={() => void run(() => gamesService.joinRoom(r.id, false))} />)}
      </View>

      <Card>
        <View style={styles.section}>
          <Text variant="subheading">{t('games.home.joinByCode')}</Text>
          <View style={styles.row}>
            <View style={styles.code}>
              <TextField label={t('games.home.codeLabel')} placeholder={t('games.home.codePlaceholder')} value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoCapitalize="characters" autoCorrect={false} />
            </View>
            <Button label={t('games.home.join')} disabled={code.length !== 6} loading={action.isPending} onPress={() => void run(() => gamesService.joinByCode(code, false))} />
          </View>
        </View>
      </Card>

      <Notice tone="info" title={t('games.home.tournaments')} message={t('games.home.tournamentsSoon')} />
    </Screen>
  );
}
